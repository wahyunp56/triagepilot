// TriagePilot backend entry point.
//
// Two front doors share this file:
//  1. UI Kit resolvers (called from the issue panel + project page via `invoke`)
//  2. Rovo / MCP action handlers (called by the TriagePilot Agent and by
//     external MCP clients — same logic, plain-JSON in/out)
//
// All business logic lives in src/logic/* (pure, unit-tested). All Atlassian
// calls live in src/services/* (injectable client, unit-tested with fakes).
// This file only validates input, orchestrates, and shapes the response.

const Resolver = require('@forge/resolver').default;
const jira = require('./services/jira');
const graph = require('./services/teamwork-graph');
const { scoreReadiness } = require('./logic/readiness');
const { findDuplicates: findDupes, clusterDuplicates, DEFAULT_THRESHOLD } = require('./logic/duplicates');
const { assessStaleness, listStaleIssues: listStale } = require('./logic/stale');

const TRIAGE_LABEL = 'triage-ready';
const MAX_PROJECT_ISSUES = 100;

// ---------------------------------------------------------------------------
// Input validation (never trust a caller — Rovo agents and MCP clients pass
// free-form input, and a bad key must fail cleanly, not crash the function).
// ---------------------------------------------------------------------------

function cleanIssueKey(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toUpperCase();
  return /^[A-Z][A-Z0-9]+-\d+$/.test(key) ? key : null;
}

function cleanProjectKey(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toUpperCase();
  return /^[A-Z][A-Z0-9]+$/.test(key) ? key : null;
}

function cleanLabel(value) {
  if (value === undefined || value === null || value === '') return TRIAGE_LABEL;
  if (typeof value !== 'string') return null;
  const label = value.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,29}$/.test(label) ? label : null;
}

function cleanNumber(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// ---------------------------------------------------------------------------
// Shared builders (used by both resolvers and actions)
// ---------------------------------------------------------------------------

function triageIssueDto(issue, now) {
  const readiness = scoreReadiness(issue, now);
  const staleness = assessStaleness(issue, now);
  return {
    key: issue.key,
    summary: (issue.fields && issue.fields.summary) || '',
    status: (issue.fields && issue.fields.status && issue.fields.status.name) || '',
    assignee: (issue.fields && issue.fields.assignee && issue.fields.assignee.displayName) || null,
    browseUrl: jira.browseUrl(issue),
    readiness,
    staleness,
  };
}

// ---------------------------------------------------------------------------
// UI Kit resolvers
// ---------------------------------------------------------------------------

/** Full triage work-up for one issue (issue panel). */
async function getIssueTriage(req) {
  const issueKey = cleanIssueKey(req.payload && req.payload.issueKey);
  if (!issueKey) throw new Error('getIssueTriage: a valid issueKey like PROJ-123 is required.');
  const now = new Date();

  const issue = await jira.fetchIssue(undefined, issueKey);
  const projectKey = (issue.fields && issue.fields.project && issue.fields.project.key) || null;
  const dto = triageIssueDto(issue, now);

  // Duplicates: same project, open issues, excluding this one.
  let duplicates = [];
  if (projectKey) {
    try {
      const candidates = await jira.fetchDuplicateCandidates(undefined, projectKey, issueKey);
      const origin = dto.browseUrl ? dto.browseUrl.replace(/\/browse\/[^/]+$/, '') : '';
      duplicates = findDupes(issue, candidates).map((d) => ({
        ...d,
        browseUrl: origin ? `${origin}/browse/${d.key}` : '',
      }));
    } catch (err) {
      // Duplicates are advisory — a search failure must not blank the panel.
      duplicates = [];
    }
  }
  dto.duplicates = duplicates;

  // Assignee workload from Teamwork Graph (best-effort, never fatal).
  const accountId = issue.fields && issue.fields.assignee && issue.fields.assignee.accountId;
  dto.workload = await graph.getAssigneeWorkload(undefined, accountId || null);

  return dto;
}

/** Backlog health for a whole project (project page). */
async function getProjectTriage(req) {
  const projectKey = cleanProjectKey(req.payload && req.payload.projectKey);
  if (!projectKey) throw new Error('getProjectTriage: a valid projectKey like PROJ is required.');
  const now = new Date();

  const issues = await jira.fetchProjectIssues(undefined, projectKey, MAX_PROJECT_ISSUES);
  const scored = issues.map((issue) => triageIssueDto(issue, now));

  const ready = scored.filter((s) => s.readiness.band === 'Ready');
  const needsWork = scored.filter((s) => s.readiness.band === 'Needs work');
  const notReady = scored.filter((s) => s.readiness.band === 'Not ready');
  const stale = listStale(issues, now);
  const duplicateGroups = clusterDuplicates(issues);

  return {
    projectKey,
    fetchedAt: now.toISOString(),
    totalOpen: issues.length,
    capped: issues.length >= MAX_PROJECT_ISSUES,
    summary: {
      ready: ready.length,
      needsWork: needsWork.length,
      notReady: notReady.length,
      stale: stale.length,
      duplicateGroups: duplicateGroups.length,
    },
    readyForSprint: ready
      .sort((a, b) => b.readiness.score - a.readiness.score)
      .slice(0, 10)
      .map((s) => ({ key: s.key, summary: s.summary, score: s.readiness.score, browseUrl: s.browseUrl })),
    needsWorkTop: needsWork
      .sort((a, b) => b.readiness.score - a.readiness.score)
      .slice(0, 10)
      .map((s) => ({
        key: s.key,
        summary: s.summary,
        score: s.readiness.score,
        topGap: (s.readiness.suggestions && s.readiness.suggestions[0]) || '',
        browseUrl: s.browseUrl,
      })),
    stale: stale.slice(0, 10),
    duplicateGroups: duplicateGroups.slice(0, 10),
  };
}

/** Mark an issue triage-ready: add the label + post the triage summary. */
async function applyTriage(req) {
  const payload = req.payload || {};
  const issueKey = cleanIssueKey(payload.issueKey);
  const label = cleanLabel(payload.label);
  if (!issueKey) throw new Error('applyTriage: a valid issueKey like PROJ-123 is required.');
  if (!label) throw new Error('applyTriage: label must be lowercase letters, digits and hyphens (max 30 chars).');

  const issue = await jira.fetchIssue(undefined, issueKey);
  const { score, band, suggestions } = scoreReadiness(issue, new Date());
  await jira.addLabel(undefined, issueKey, label);
  const comment = [
    `TriagePilot: scored ${score}/100 (${band}) for sprint readiness.`,
    suggestions.length > 0 ? `Top gaps: ${suggestions.slice(0, 3).join(' ')}` : 'No gaps — ready for sprint planning.',
    `Labelled \`${label}\`.`,
  ].join('\n');
  await jira.addComment(undefined, issueKey, comment);
  return { ok: true, issueKey, label, score, band };
}

// ---------------------------------------------------------------------------
// Rovo / MCP action handlers (same logic, agent-friendly shapes)
// ---------------------------------------------------------------------------

async function getIssueReadiness(req) {
  const issueKey = cleanIssueKey(req.payload && req.payload.issueKey);
  if (!issueKey) throw new Error('getIssueReadiness: issueKey (e.g. PROJ-123) is required.');
  const issue = await jira.fetchIssue(undefined, issueKey);
  const { score, band, factors, suggestions } = scoreReadiness(issue, new Date());
  return {
    issueKey,
    summary: (issue.fields && issue.fields.summary) || '',
    status: (issue.fields && issue.fields.status && issue.fields.status.name) || '',
    score,
    band,
    factors: factors.map((f) => ({ label: f.label, points: `${f.points}/${f.maxPoints}`, detail: f.detail })),
    suggestions,
    browseUrl: jira.browseUrl(issue),
  };
}

async function findDuplicatesAction(req) {
  const payload = req.payload || {};
  const issueKey = cleanIssueKey(payload.issueKey);
  if (!issueKey) throw new Error('findDuplicates: issueKey (e.g. PROJ-123) is required.');
  const threshold = cleanNumber(payload.threshold, DEFAULT_THRESHOLD, 0.1, 1);
  const issue = await jira.fetchIssue(undefined, issueKey);
  const projectKey = (issue.fields && issue.fields.project && issue.fields.project.key) || null;
  if (!projectKey) return { issueKey, duplicates: [], note: 'Issue has no project — cannot search for duplicates.' };
  const candidates = await jira.fetchDuplicateCandidates(undefined, projectKey, issueKey);
  return { issueKey, duplicates: findDupes(issue, candidates, threshold) };
}

async function listStaleIssuesAction(req) {
  const payload = req.payload || {};
  const projectKey = cleanProjectKey(payload.projectKey);
  if (!projectKey) throw new Error('listStaleIssues: projectKey (e.g. PROJ) is required.');
  const staleAfterDays = cleanNumber(payload.staleAfterDays, 30, 7, 365);
  const issues = await jira.fetchProjectIssues(undefined, projectKey, MAX_PROJECT_ISSUES);
  const stale = listStale(issues, new Date(), staleAfterDays);
  return { projectKey, staleAfterDays, totalOpen: issues.length, staleCount: stale.length, stale: stale.slice(0, 25) };
}

async function applyTriageLabel(req) {
  // Same implementation as the UI resolver — one code path for both doors.
  return applyTriage(req);
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

const resolver = new Resolver();
resolver.define('getIssueTriage', getIssueTriage);
resolver.define('getProjectTriage', getProjectTriage);
resolver.define('applyTriage', applyTriage);

const handler = resolver.getDefinitions();

module.exports = {
  handler,
  getIssueTriage,
  getProjectTriage,
  applyTriage,
  getIssueReadiness,
  findDuplicates: findDuplicatesAction,
  listStaleIssues: listStaleIssuesAction,
  applyTriageLabel,
  // exported for tests
  _cleanIssueKey: cleanIssueKey,
  _cleanProjectKey: cleanProjectKey,
  _cleanLabel: cleanLabel,
  _cleanNumber: cleanNumber,
};
