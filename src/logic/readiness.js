// Sprint-readiness scoring for a Jira issue — pure functions, no Forge imports.
//
// An issue is "ready for sprint planning" when a developer can pick it up
// without going back to the reporter for missing context. The score is
// deterministic and explainable: every factor lists its points, so the panel
// can show *why* an issue scored what it did (and what would raise it).
//
// Weights sum to 100, dominated by the two things that actually make an
// issue pick-up-able — a real description (30) and acceptance criteria (30).
// Metadata freebies (assignee/priority/not-blocked/recent) are deliberately
// small so a bare seeded issue cannot coast to a uniform mid score.
// Bands: >=80 Ready, 50-79 Needs work, <50 Not ready.

const { descriptionToText } = require('./text');

// Fields that commonly hold an estimate. Jira Cloud's built-in story-points
// field is customfield_10016 on most sites; timeoriginalestimate is the
// Jira-native time estimate. Both are checked; either one counts.
const ESTIMATE_FIELDS = ['customfield_10016', 'timeoriginalestimate'];

/** Detects an acceptance-criteria section in free text. */
const ACCEPTANCE_RE = /acceptance\s*criteria|acceptance\s*tests?|definition\s+of\s+done|\bAC\s*[:\-]|-\s*\[\s*\]|\bdone\s+when\b/i;

/** Collapse smart punctuation / stray whitespace so phrase checks are stable. */
function normaliseForChecks(text) {
  return (text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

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

  // 1. Description depth — 30 pts, proportional to length (full at ~200
  // chars). A one-liner earns almost nothing; a detailed report earns all.
  const description = normaliseForChecks(descriptionToText(fields.description));
  const descLen = description.trim().length;
  const descPoints = descLen === 0 ? 0 : Math.max(2, Math.round(30 * Math.min(1, descLen / 200)));
  add('description', 'Description explains the work', descPoints, 30, descPoints >= 24,
    descLen === 0 ? 'missing' : `${descLen} characters${descPoints >= 24 ? '' : ' — expand it'}`);

  // 2. Acceptance criteria — 30 pts
  const hasAc = ACCEPTANCE_RE.test(description);
  add(
    'acceptanceCriteria',
    'Acceptance criteria defined',
    hasAc ? 30 : 0,
    30,
    hasAc,
    hasAc ? 'acceptance criteria found' : 'no acceptance criteria section',
  );

  // 3. Assignee — 10 pts
  const hasAssignee = Boolean(fields.assignee && fields.assignee.accountId);
  add('assignee', 'Assignee set', hasAssignee ? 10 : 0, 10, hasAssignee,
    hasAssignee ? fields.assignee.displayName || 'assigned' : 'unassigned');

  // 4. Estimate — 5 pts (story points or time estimate)
  const estimate = ESTIMATE_FIELDS.map((f) => fields[f]).find((v) => v !== undefined && v !== null);
  const hasEstimate = estimate !== undefined && estimate !== null && estimate !== '';
  add('estimate', 'Estimate set (story points or time)', hasEstimate ? 5 : 0, 5, hasEstimate,
    hasEstimate ? `estimate: ${estimate}` : 'no estimate');

  // 5. Priority — 5 pts
  const hasPriority = Boolean(fields.priority && fields.priority.name);
  add('priority', 'Priority set', hasPriority ? 5 : 0, 5, hasPriority,
    hasPriority ? fields.priority.name : 'no priority');

  // 6. Labels — 5 pts, ONLY when a label is actually present. (Components
  // alone do not earn this: the panel must never claim label points for an
  // issue that has no labels.)
  const labels = Array.isArray(fields.labels) ? fields.labels.filter(Boolean) : [];
  const hasLabels = labels.length > 0;
  add('labels', 'Labels set', hasLabels ? 5 : 0, 5, hasLabels,
    hasLabels ? labels.join(', ') : 'no labels');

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

  // 8. Recent activity — 5 pts (updated in the last 14 days)
  const updated = fields.updated ? new Date(fields.updated) : null;
  const daysSinceUpdate = updated && !Number.isNaN(updated.getTime())
    ? Math.floor((now.getTime() - updated.getTime()) / 86_400_000)
    : null;
  const fresh = daysSinceUpdate !== null && daysSinceUpdate <= 14;
  add('activity', 'Updated in the last 14 days', fresh ? 5 : 0, 5, fresh,
    daysSinceUpdate === null ? 'no updated date' : `last updated ${daysSinceUpdate} day(s) ago`);

  const score = factors.reduce((sum, f) => sum + f.points, 0);
  const band = score >= 80 ? 'Ready' : score >= 50 ? 'Needs work' : 'Not ready';

  // Biggest missing-points first, so suggestions[0] is the true top gap.
  const suggestions = factors
    .filter((f) => !f.met)
    .sort((a, b) => (b.maxPoints - b.points) - (a.maxPoints - a.points))
    .map((f) => {
      switch (f.key) {
        case 'description': return 'Add a description that explains what needs to change and why.';
        case 'acceptanceCriteria': return 'Add an "Acceptance criteria" section so anyone can verify the work is done.';
        case 'assignee': return 'Assign an owner — unassigned issues stall in planning.';
        case 'estimate': return 'Add story points or a time estimate so the sprint can be sized.';
        case 'priority': return 'Set a priority so the team knows where this ranks.';
        case 'labels': return 'Add a label so the issue is findable and routable.';
        case 'blockers': return 'Resolve or escalate the blocking issue first.';
        case 'activity': return 'Confirm the issue is still relevant — it has not been touched in over 14 days.';
        default: return '';
      }
    })
    .filter(Boolean);

  return { score, band, factors, suggestions };
}

module.exports = { scoreReadiness, ESTIMATE_FIELDS, ACCEPTANCE_RE };
