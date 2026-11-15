// Stale-issue detection — pure functions, no Forge imports.
//
// A stale issue is open work nobody has touched in a long time. Stale issues
// rot the backlog: they get re-read every planning meeting, inflate scope
// estimates, and hide the work that actually matters. TriagePilot flags them
// so the team can close, re-prioritise, or revive them deliberately.

const MS_PER_DAY = 86_400_000;

/** Days between `date` and `now` (whole days, floor). Null when unparseable. */
function daysSince(dateValue, now = new Date()) {
  if (!dateValue) return null;
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  return Math.floor((now.getTime() - date.getTime()) / MS_PER_DAY);
}

/** True when the issue's status category is Done. */
function isDone(issue) {
  const status = (issue.fields || {}).status || {};
  const category = status.statusCategory || {};
  return category.key === 'done' || category.name === 'Done';
}

/**
 * Assess staleness for one issue.
 * @param {object} issue - Jira issue ({ key, fields: { status, updated, created } })
 * @param {Date} [now=new Date()]
 * @param {number} [staleAfterDays=30] - untouched-for threshold
 * @returns {{ stale: boolean, daysSinceUpdate: number|null, severity: string, reason: string }}
 *   severity: 'fresh' | 'watch' (30-59d) | 'stale' (60-89d) | 'abandoned' (90d+)
 */
function assessStaleness(issue, now = new Date(), staleAfterDays = 30) {
  const fields = (issue && issue.fields) || {};
  if (isDone(issue)) {
    return { stale: false, daysSinceUpdate: daysSince(fields.updated, now), severity: 'fresh', reason: 'Done — closed work is never stale.' };
  }
  const days = daysSince(fields.updated, now);
  if (days === null) {
    return { stale: false, daysSinceUpdate: null, severity: 'fresh', reason: 'No updated date — cannot judge staleness.' };
  }
  if (days < staleAfterDays) {
    return { stale: false, daysSinceUpdate: days, severity: 'fresh', reason: `Updated ${days} day(s) ago.` };
  }
  if (days < 60) {
    return { stale: true, daysSinceUpdate: days, severity: 'watch', reason: `Untouched for ${days} days — confirm it is still wanted.` };
  }
  if (days < 90) {
    return { stale: true, daysSinceUpdate: days, severity: 'stale', reason: `Untouched for ${days} days — likely dead weight in the backlog.` };
  }
  return { stale: true, daysSinceUpdate: days, severity: 'abandoned', reason: `Untouched for ${days} days — close it or revive it deliberately.` };
}

/**
 * Filter + sort the stale issues out of a project issue list.
 * @param {object[]} issues
 * @param {Date} [now=new Date()]
 * @param {number} [staleAfterDays=30]
 * @returns {Array<{ key: string, summary: string, daysSinceUpdate: number, severity: string, reason: string }>}
 *   sorted most-stale first
 */
function listStaleIssues(issues, now = new Date(), staleAfterDays = 30) {
  const out = [];
  for (const issue of issues || []) {
    if (!issue) continue;
    const result = assessStaleness(issue, now, staleAfterDays);
    if (!result.stale) continue;
    out.push({
      key: issue.key,
      summary: (issue.fields && issue.fields.summary) || '',
      daysSinceUpdate: result.daysSinceUpdate,
      severity: result.severity,
      reason: result.reason,
    });
  }
  out.sort((a, b) => b.daysSinceUpdate - a.daysSinceUpdate);
  return out;
}

module.exports = { daysSince, isDone, assessStaleness, listStaleIssues, MS_PER_DAY };
