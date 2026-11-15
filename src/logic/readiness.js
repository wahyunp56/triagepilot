// Sprint-readiness scoring for a Jira issue — pure functions, no Forge imports.
//
// An issue is "ready for sprint planning" when a developer can pick it up
// without going back to the reporter for missing context. The score is
// deterministic and explainable: every factor lists its points, so the panel
// can show *why* an issue scored what it did (and what would raise it).
//
// Weights sum to 100. Bands: >=80 Ready, 50-79 Needs work, <50 Not ready.

const { descriptionToText } = require('./text');

// Fields that commonly hold an estimate. Jira Cloud's built-in story-points
// field is customfield_10016 on most sites; timeoriginalestimate is the
// Jira-native time estimate. Both are checked; either one counts.
const ESTIMATE_FIELDS = ['customfield_10016', 'timeoriginalestimate'];

/** Detects an acceptance-criteria section in free text. */
const ACCEPTANCE_RE = /acceptance\s+criteria|acceptance\s+test|definition\s+of\s+done|\bAC\s*[:\-]|-\s*\[\s*\]/i;

/**
 * Score one Jira issue (REST API v3 shape: { key, fields: {...} }).
 * @param {object} issue - Jira issue object
 * @param {Date} [now=new Date()] - reference time (injectable for tests)
 * @returns {{ score: number, band: string, factors: Array, suggestions: string[] }}
 */
function scoreReadiness(issue, now = new Date()) {
  const fields = (issue && issue.fields) || {};
  const factors = [];

  const add = (key, label, points, maxPoints, met, detail) => {
    factors.push({ key, label, points, maxPoints, met, detail: detail || '' });
  };

  // 1. Description — 25 pts (12 if present but too short to act on)
  const description = descriptionToText(fields.description);
  const descLen = description.trim().length;
  if (descLen >= 40) {
    add('description', 'Description explains the work', 25, 25, true, `${descLen} characters`);
  } else if (descLen > 0) {
    add('description', 'Description explains the work', 12, 25, false, `only ${descLen} characters — expand it`);
  } else {
    add('description', 'Description explains the work', 0, 25, false, 'missing');
  }

  // 2. Acceptance criteria — 20 pts
  const hasAc = ACCEPTANCE_RE.test(description);
  add(
    'acceptanceCriteria',
    'Acceptance criteria defined',
    hasAc ? 20 : 0,
    20,
    hasAc,
    hasAc ? 'acceptance criteria found' : 'no acceptance criteria section',
  );

  // 3. Assignee — 10 pts
  const hasAssignee = Boolean(fields.assignee && fields.assignee.accountId);
  add('assignee', 'Assignee set', hasAssignee ? 10 : 0, 10, hasAssignee,
    hasAssignee ? fields.assignee.displayName || 'assigned' : 'unassigned');

  // 4. Estimate — 10 pts (story points or time estimate)
  const estimate = ESTIMATE_FIELDS.map((f) => fields[f]).find((v) => v !== undefined && v !== null);
  const hasEstimate = estimate !== undefined && estimate !== null && estimate !== '';
  add('estimate', 'Estimate set (story points or time)', hasEstimate ? 10 : 0, 10, hasEstimate,
    hasEstimate ? `estimate: ${estimate}` : 'no estimate');

  // 5. Priority — 5 pts
  const hasPriority = Boolean(fields.priority && fields.priority.name);
  add('priority', 'Priority set', hasPriority ? 5 : 0, 5, hasPriority,
    hasPriority ? fields.priority.name : 'no priority');

  // 6. Labels or components — 5 pts (triage metadata exists)
  const labels = Array.isArray(fields.labels) ? fields.labels : [];
  const components = Array.isArray(fields.components) ? fields.components : [];
  const hasMeta = labels.length > 0 || components.length > 0;
  add('labels', 'Labels or components set', hasMeta ? 5 : 0, 5, hasMeta,
    hasMeta ? [...labels, ...components.map((c) => c.name)].join(', ') : 'none');

  // 7. No blockers — 10 pts
  const links = Array.isArray(fields.issuelinks) ? fields.issuelinks : [];
  const blockers = links.filter((l) => {
    const type = (l.type && (l.type.name || '')) || '';
    // "is blocked by" outward link, or "blocks" inward link, both mean blocked.
    return (l.outwardIssue && /is blocked by/i.test(type)) ||
      (l.inwardIssue && /^blocks$/i.test(type));
  });
  const blocked = blockers.length > 0;
  add('blockers', 'Not blocked by another issue', blocked ? 0 : 10, 10, !blocked,
    blocked ? `blocked by ${blockers.map((b) => (b.outwardIssue || b.inwardIssue || {}).key).filter(Boolean).join(', ')}` : 'no blockers');

  // 8. Recent activity — 10 pts (updated in the last 14 days)
  const updated = fields.updated ? new Date(fields.updated) : null;
  const daysSinceUpdate = updated && !Number.isNaN(updated.getTime())
    ? Math.floor((now.getTime() - updated.getTime()) / 86_400_000)
    : null;
  const fresh = daysSinceUpdate !== null && daysSinceUpdate <= 14;
  add('activity', 'Updated in the last 14 days', fresh ? 10 : 0, 10, fresh,
    daysSinceUpdate === null ? 'no updated date' : `last updated ${daysSinceUpdate} day(s) ago`);

  // 9. Context links — 5 pts (linked issue / Confluence page).
  // Any issue link counts: it proves the work is connected to its context
  // (requirements, design doc, parent epic, or a related bug).
  const hasContext = links.length > 0;
  add('context', 'Linked context (issue or page)', hasContext ? 5 : 0, 5, hasContext,
    hasContext ? `${links.length} issue link(s)` : 'no linked issues');

  const score = factors.reduce((sum, f) => sum + f.points, 0);
  const band = score >= 80 ? 'Ready' : score >= 50 ? 'Needs work' : 'Not ready';

  const suggestions = factors
    .filter((f) => !f.met)
    .map((f) => {
      switch (f.key) {
        case 'description': return 'Add a description that explains what needs to change and why.';
        case 'acceptanceCriteria': return 'Add an "Acceptance criteria" section so anyone can verify the work is done.';
        case 'assignee': return 'Assign an owner — unassigned issues stall in planning.';
        case 'estimate': return 'Add story points or a time estimate so the sprint can be sized.';
        case 'priority': return 'Set a priority so the team knows where this ranks.';
        case 'labels': return 'Add a label or component so the issue is findable and routable.';
        case 'blockers': return 'Resolve or escalate the blocking issue first.';
        case 'activity': return 'Confirm the issue is still relevant — it has not been touched in over 14 days.';
        case 'context': return 'Link the related Confluence page or issue for background context.';
        default: return '';
      }
    })
    .filter(Boolean);

  return { score, band, factors, suggestions };
}

module.exports = { scoreReadiness, ESTIMATE_FIELDS, ACCEPTANCE_RE };
