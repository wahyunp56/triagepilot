// Jira REST API wrappers for TriagePilot.
// Every function takes an `api` client (default: the real @forge/api) so tests
// can inject a fake client. All calls run as the current user (asUser), so
// TriagePilot only ever sees — and changes — what the user themself can see.
//
// Endpoints used (Jira Cloud REST API v3):
//   GET  /rest/api/3/issue/{key}          — single issue
//   POST /rest/api/3/search/jql           — JQL search (current endpoint;
//                                            GET /rest/api/3/search is deprecated)
//   PUT  /rest/api/3/issue/{key}          — update (add label)
//   POST /rest/api/3/issue/{key}/comment  — add comment (ADF body)

const apiModule = require('@forge/api');

const api = apiModule.default || apiModule;
const route = apiModule.route;

// Fields TriagePilot needs for scoring, duplicates, and staleness.
const ISSUE_FIELDS = [
  'summary',
  'project', // handlers derive the project key from the fetched issue;
             // without this field duplicate search silently never ran
  'description',
  'status',
  'assignee',
  'priority',
  'labels',
  'components',
  'issuelinks',
  'updated',
  'created',
  'customfield_10016', // story points on most Jira Cloud sites
  'timeoriginalestimate',
].join(',');

/** Throw a readable error when a Jira call fails. */
async function assertOk(response, what) {
  if (response.ok) return response;
  let detail = '';
  try {
    const body = await response.json();
    detail = (body && (body.errorMessages || []).join('; ')) || JSON.stringify(body).slice(0, 300);
  } catch (_) {
    try { detail = await response.text(); } catch (_) { /* ignore */ }
  }
  throw new Error(`Jira ${what} failed (HTTP ${response.status})${detail ? `: ${detail}` : ''}`);
}

/** Derive the human browse URL from the API `self` URL. */
function browseUrl(issue) {
  if (!issue || !issue.self) return '';
  try {
    const base = new URL(issue.self).origin;
    return `${base}/browse/${issue.key}`;
  } catch (_) {
    return '';
  }
}

/**
 * Fetch one issue by key.
 * @param {object} [client=api] - @forge/api-compatible client
 * @param {string} issueKey - e.g. "PROJ-123"
 * @returns {Promise<object>} raw Jira issue JSON
 */
async function fetchIssue(client, issueKey) {
  const c = client || api;
  const response = await c.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS}`,
    { headers: { Accept: 'application/json' } },
  );
  await assertOk(response, `fetch issue ${issueKey}`);
  return response.json();
}

/**
 * Run a JQL search.
 * @param {object} [client=api]
 * @param {string} jql
 * @param {number} [maxResults=100] - Jira caps a page at 100
 * @returns {Promise<object[]>} issues (raw Jira JSON)
 */
async function searchIssues(client, jql, maxResults = 100) {
  const c = client || api;
  const response = await c.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql, fields: ISSUE_FIELDS.split(','), maxResults }),
  });
  await assertOk(response, 'JQL search');
  const data = await response.json();
  return Array.isArray(data.issues) ? data.issues : [];
}

/** All open (non-Done) issues in a project, newest activity first. */
function fetchProjectIssues(client, projectKey, maxResults = 100) {
  const jql = `project = ${projectKey} AND statusCategory != Done ORDER BY updated DESC`;
  return searchIssues(client, jql, maxResults);
}

/** Open issues in a project excluding one key (duplicate candidates). */
function fetchDuplicateCandidates(client, projectKey, excludeKey, maxResults = 100) {
  const jql = `project = ${projectKey} AND statusCategory != Done AND key != ${excludeKey} ORDER BY updated DESC`;
  return searchIssues(client, jql, maxResults);
}

/** Add a label to an issue (idempotent — Jira dedupes labels). */
async function addLabel(client, issueKey, label) {
  const c = client || api;
  const response = await c.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ update: { labels: [{ add: label }] } }),
  });
  await assertOk(response, `add label ${label} to ${issueKey}`);
  return true;
}

/** Post a plain-text comment (converted to ADF) on an issue. */
async function addComment(client, issueKey, text) {
  const c = client || api;
  const adf = {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text }],
      },
    ],
  };
  const response = await c.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: adf }),
  });
  await assertOk(response, `comment on ${issueKey}`);
  return response.json();
}

module.exports = {
  ISSUE_FIELDS,
  browseUrl,
  fetchIssue,
  searchIssues,
  fetchProjectIssues,
  fetchDuplicateCandidates,
  addLabel,
  addComment,
};
