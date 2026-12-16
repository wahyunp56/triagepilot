const test = require('node:test');
const assert = require('node:assert/strict');
const jiraService = require('../src/services/jira');
const graphService = require('../src/services/teamwork-graph');
const { readyIssue, duplicateIssue, thinIssue, NOW } = require('./fixtures');

// --- fakes -----------------------------------------------------------------

function okResponse(data) {
  return { ok: true, status: 200, json: async () => data, text: async () => JSON.stringify(data) };
}
function errResponse(status, data) {
  return { ok: false, status, json: async () => data, text: async () => JSON.stringify(data) };
}

/** Fake @forge/api client: routes requestJira by URL substring.
 * Note: @forge/api `route` returns a Route object { value_: '/path...' },
 * not a plain string — the fake unwraps it like requestJira does. */
function fakeJiraClient(routes) {
  const calls = [];
  return {
    calls,
    asUser() {
      return {
        requestJira: async (url, opts) => {
          const urlStr = url && typeof url === 'object' && 'value_' in url ? url.value_ : String(url);
          calls.push({ url: urlStr, method: (opts && opts.method) || 'GET', body: opts && opts.body });
          for (const [match, response] of routes) {
            if (urlStr.includes(match)) return response;
          }
          return errResponse(404, { errorMessages: ['Not found in fake'] });
        },
        requestTeamworkGraph: async () => {
          throw new Error('graph not stubbed on this fake');
        },
      };
    },
  };
}

function fakeGraphClient(payloadOrError) {
  return {
    asUser() {
      return {
        requestTeamworkGraph: async () => {
          if (payloadOrError instanceof Error) throw payloadOrError;
          return { json: async () => payloadOrError };
        },
      };
    },
  };
}

// --- jira service ----------------------------------------------------------

test('fetchIssue returns the issue and builds a browse URL', async () => {
  const client = fakeJiraClient([['/rest/api/3/issue/PROJ-101', okResponse(readyIssue)]]);
  const fetched = await jiraService.fetchIssue(client, 'PROJ-101');
  assert.equal(fetched.key, 'PROJ-101');
  assert.equal(jiraService.browseUrl(fetched), 'https://whyroc-test.atlassian.net/browse/PROJ-101');
  assert.match(client.calls[0].url, /fields=/);
});

test('fetchIssue throws a readable error on HTTP failure', async () => {
  const client = fakeJiraClient([['/rest/api/3/issue/NOPE-1', errResponse(404, { errorMessages: ['Issue does not exist.'] })]]);
  await assert.rejects(
    () => jiraService.fetchIssue(client, 'NOPE-1'),
    /HTTP 404.*Issue does not exist/,
  );
});

test('searchIssues posts JQL and returns the issue list', async () => {
  const client = fakeJiraClient([['/rest/api/3/search/jql', okResponse({ issues: [readyIssue, duplicateIssue, thinIssue] })]]);
  const issues = await jiraService.searchIssues(client, 'project = PROJ AND statusCategory != Done');
  assert.equal(issues.length, 3);
  const body = JSON.parse(client.calls[0].body);
  assert.equal(body.jql, 'project = PROJ AND statusCategory != Done');
  assert.equal(client.calls[0].method, 'POST');
});

test('addLabel PUTs the label update; addComment POSTs ADF', async () => {
  const client = fakeJiraClient([
    ['/rest/api/3/issue/PROJ-101', okResponse({})],
    ['/rest/api/3/issue/PROJ-101/comment', okResponse({ id: '10001' })],
  ]);
  // addLabel hits the plain issue URL; addComment hits the comment URL.
  await jiraService.addLabel(client, 'PROJ-101', 'triage-ready');
  const labelBody = JSON.parse(client.calls[0].body);
  assert.deepEqual(labelBody.update.labels, [{ add: 'triage-ready' }]);

  await jiraService.addComment(client, 'PROJ-101', 'Hello triage');
  const commentBody = JSON.parse(client.calls[1].body);
  assert.equal(commentBody.body.type, 'doc');
  assert.equal(commentBody.body.content[0].content[0].text, 'Hello triage');
});

// --- teamwork graph service --------------------------------------------------

test('getAssigneeWorkload parses graph edges into items', async () => {
  const payload = {
    data: {
      atlassianUserAssignedJiraWorkItems: {
        edges: [
          { node: { id: '1', key: 'PROJ-101', title: 'Fix login redirect loop', status: { name: 'In Progress' } } },
          { node: { id: '2', key: 'PROJ-102', title: 'Login redirect broken', status: { name: 'To Do' } } },
        ],
        pageInfo: { hasNextPage: false },
      },
    },
  };
  const result = await graphService.getAssigneeWorkload(fakeGraphClient(payload), 'account:alice');
  assert.equal(result.available, true);
  assert.equal(result.openCount, 2);
  assert.equal(result.items[0].key, 'PROJ-101');
  assert.equal(result.hasMore, false);
});

test('graph errors array (HTTP 200 failure) degrades to unavailable, never throws', async () => {
  const payload = { errors: [{ message: 'Field atlassianUserAssignedJiraWorkItems failed' }] };
  const result = await graphService.getAssigneeWorkload(fakeGraphClient(payload), 'account:alice');
  assert.equal(result.available, false);
  assert.match(result.reason, /Teamwork Graph error/);
  assert.equal(result.openCount, null);
});

test('graph request throwing degrades to unavailable, never throws', async () => {
  const result = await graphService.getAssigneeWorkload(fakeGraphClient(new Error('network down')), 'account:alice');
  assert.equal(result.available, false);
  assert.match(result.reason, /network down/);
});

test('empty graph data (scopes not granted) degrades to unavailable', async () => {
  const result = await graphService.getAssigneeWorkload(fakeGraphClient({ data: {} }), 'account:alice');
  assert.equal(result.available, false);
  assert.match(result.reason, /no assignment data/i);
});

test('no assignee short-circuits without calling the graph', async () => {
  let called = false;
  const client = { asUser: () => ({ requestTeamworkGraph: async () => { called = true; return {}; } }) };
  const result = await graphService.getAssigneeWorkload(client, null);
  assert.equal(result.available, false);
  assert.equal(called, false);
});

test('ISSUE_FIELDS includes project (handlers derive project key from it)', () => {
  // Regression: without 'project', getIssueTriage saw projectKey=null and
  // duplicate search silently never ran in production.
  assert.ok(jiraService.ISSUE_FIELDS.split(',').includes('project'));
  assert.ok(jiraService.ISSUE_FIELDS.split(',').includes('description'));
  assert.ok(jiraService.ISSUE_FIELDS.split(',').includes('labels'));
});
