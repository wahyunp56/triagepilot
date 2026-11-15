// Teamwork Graph integration for TriagePilot (best-effort, never fatal).
//
// The app consumes ONE curated query — `atlassianUserAssignedJiraWorkItems` —
// to answer "how loaded is this issue's assignee right now?" That is context
// Jira REST cannot give in one call: all open work assigned to a person,
// across projects, permission-filtered for the viewing user.
//
// Rules that shape this module (from Atlassian docs + community reports):
//  - Call via `api.asUser().requestTeamworkGraph(query, variables, operationName)`.
//    There is NO asApp() variant — graph calls always run as the current user.
//  - Raw Cypher is unavailable to new apps: only curated queries (no
//    registration step) or persisted queries (registered via Query Builder).
//    This module uses curated queries only.
//  - Operation names must look like `[company]_[operation]`.
//  - Curated queries cap `first` at 25.
//  - Failures arrive as HTTP 200 with a GraphQL `errors` array, as thrown
//    errors, or as empty data when graph scopes were not granted. ALL of
//    those are treated as "graph unavailable" — the caller degrades to
//    Jira-only data. The graph must never break the panel.

const apiModule = require('@forge/api');

const api = apiModule.default || apiModule;

// Curated query: open Jira work items assigned to one user.
// userId is an ARI: ari:cloud:identity::user/<accountId>
const ASSIGNED_WORK_QUERY = `
query whyroc_assignedWork($userId: ID!) {
  atlassianUserAssignedJiraWorkItems(userId: $userId, first: 25) {
    edges {
      node {
        ... on JiraWorkItem {
          id
          key
          title
          status {
            name
          }
        }
      }
    }
    pageInfo {
      hasNextPage
    }
  }
}
`;

/**
 * Assignee workload from Teamwork Graph.
 * @param {object} [client=api] - @forge/api-compatible client
 * @param {string} accountId - Jira accountId of the assignee
 * @returns {Promise<{ available: boolean, openCount: number|null, items: Array, hasMore: boolean, reason: string }>}
 *   `available: false` whenever the graph cannot answer (no scopes, no
 *   data, API error, malformed response) — callers MUST NOT throw on it.
 */
async function getAssigneeWorkload(client, accountId) {
  const unavailable = (reason) => ({
    available: false, openCount: null, items: [], hasMore: false, reason,
  });
  if (!accountId) return unavailable('No assignee — nothing to look up.');

  const userId = `ari:cloud:identity::user/${accountId}`;
  let response;
  try {
    const c = client || api;
    response = await c.asUser().requestTeamworkGraph(
      ASSIGNED_WORK_QUERY,
      { userId },
      'whyroc_assignedWork',
    );
  } catch (err) {
    return unavailable(`Teamwork Graph request failed: ${err && err.message ? err.message : String(err)}`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch (err) {
    return unavailable('Teamwork Graph returned an unreadable response.');
  }

  // GraphQL failures arrive as HTTP 200 with an errors array.
  if (payload && Array.isArray(payload.errors) && payload.errors.length > 0) {
    const first = payload.errors[0];
    return unavailable(`Teamwork Graph error: ${first && first.message ? first.message : 'unknown GraphQL error'}`);
  }

  const connection = payload && payload.data && payload.data.atlassianUserAssignedJiraWorkItems;
  if (!connection || !Array.isArray(connection.edges)) {
    return unavailable('Teamwork Graph returned no assignment data (scopes may not be granted).');
  }

  const items = connection.edges
    .map((edge) => edge && edge.node)
    .filter((node) => node && node.key)
    .map((node) => ({
      key: node.key,
      title: node.title || '',
      status: (node.status && node.status.name) || '',
    }));

  return {
    available: true,
    openCount: items.length,
    items: items.slice(0, 10),
    hasMore: Boolean(connection.pageInfo && connection.pageInfo.hasNextPage) || items.length >= 25,
    reason: '',
  };
}

module.exports = { ASSIGNED_WORK_QUERY, getAssigneeWorkload };
