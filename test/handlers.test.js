const test = require('node:test');
const assert = require('node:assert/strict');
const index = require('../src/index');
const jiraService = require('../src/services/jira');
const graphService = require('../src/services/teamwork-graph');
const { readyIssue, duplicateIssue, thinIssue, staleIssue, doneIssue } = require('./fixtures');

// Patch service functions for one test, restore afterwards.
function patchService(obj, name, fn) {
  const original = obj[name];
  obj[name] = fn;
  return () => { obj[name] = original; };
}

const ALL_OPEN = [readyIssue, duplicateIssue, thinIssue, staleIssue];

test('getIssueTriage returns the full panel DTO', async () => {
  const restores = [
    patchService(jiraService, 'fetchIssue', async () => readyIssue),
    patchService(jiraService, 'fetchDuplicateCandidates', async () => [duplicateIssue, thinIssue, staleIssue]),
    patchService(graphService, 'getAssigneeWorkload', async () => ({
      available: true, openCount: 3, items: [{ key: 'PROJ-101', title: 'Fix login', status: 'In Progress' }], hasMore: false, reason: '',
    })),
  ];
  try {
    const dto = await index.getIssueTriage({ payload: { issueKey: 'PROJ-101' } });
    assert.equal(dto.key, 'PROJ-101');
    assert.equal(dto.readiness.score, 100);
    assert.equal(dto.readiness.band, 'Ready');
    assert.equal(dto.duplicates.length, 1);
    assert.equal(dto.duplicates[0].key, 'PROJ-102');
    assert.match(dto.duplicates[0].browseUrl, /\/browse\/PROJ-102$/);
    assert.equal(dto.staleness.stale, false);
    assert.equal(dto.workload.available, true);
    assert.equal(dto.workload.openCount, 3);
  } finally {
    restores.forEach((r) => r());
  }
});

test('getIssueTriage survives graph + duplicate-search failures', async () => {
  const restores = [
    patchService(jiraService, 'fetchIssue', async () => thinIssue),
    patchService(jiraService, 'fetchDuplicateCandidates', async () => { throw new Error('JQL boom'); }),
    patchService(graphService, 'getAssigneeWorkload', async () => ({
      available: false, openCount: null, items: [], hasMore: false, reason: 'graph down',
    })),
  ];
  try {
    const dto = await index.getIssueTriage({ payload: { issueKey: 'PROJ-103' } });
    assert.equal(dto.key, 'PROJ-103');
    assert.deepEqual(dto.duplicates, []);
    assert.equal(dto.workload.available, false);
    assert.equal(dto.readiness.band, 'Needs work');
  } finally {
    restores.forEach((r) => r());
  }
});

test('getProjectTriage buckets, stale list, and duplicate groups', async () => {
  const restore = patchService(jiraService, 'fetchProjectIssues', async () => ALL_OPEN);
  try {
    const dto = await index.getProjectTriage({ payload: { projectKey: 'PROJ' } });
    assert.equal(dto.totalOpen, 4);
    assert.equal(dto.summary.ready, 1); // PROJ-101
    assert.equal(dto.summary.needsWork, 2); // PROJ-102 + PROJ-103
    assert.equal(dto.summary.notReady, 1); // PROJ-104
    assert.equal(dto.summary.stale, 1); // PROJ-104
    assert.equal(dto.summary.duplicateGroups, 1); // 101+102
    assert.equal(dto.readyForSprint[0].key, 'PROJ-101');
    assert.equal(dto.stale[0].key, 'PROJ-104');
    assert.ok(dto.needsWorkTop[0].topGap.length > 0);
  } finally {
    restore();
  }
});

test('applyTriage adds the label and posts a score comment', async () => {
  const calls = [];
  const restores = [
    patchService(jiraService, 'fetchIssue', async () => readyIssue),
    patchService(jiraService, 'addLabel', async (c, key, label) => { calls.push(['label', key, label]); return true; }),
    patchService(jiraService, 'addComment', async (c, key, text) => { calls.push(['comment', key, text]); return { id: '1' }; }),
  ];
  try {
    const result = await index.applyTriage({ payload: { issueKey: 'proj-101' } });
    assert.equal(result.ok, true);
    assert.equal(result.issueKey, 'PROJ-101'); // normalised to upper case
    assert.equal(result.label, 'triage-ready');
    assert.equal(result.score, 100);
    assert.deepEqual(calls[0], ['label', 'PROJ-101', 'triage-ready']);
    assert.match(calls[1][2], /100\/100 \(Ready\)/);
  } finally {
    restores.forEach((r) => r());
  }
});

test('action handlers return agent-friendly shapes', async () => {
  const restores = [
    patchService(jiraService, 'fetchIssue', async () => readyIssue),
    patchService(jiraService, 'fetchDuplicateCandidates', async () => [duplicateIssue]),
    patchService(jiraService, 'fetchProjectIssues', async () => ALL_OPEN),
  ];
  try {
    const readiness = await index.getIssueReadiness({ payload: { issueKey: 'PROJ-101' } });
    assert.equal(readiness.score, 100);
    assert.equal(readiness.factors.length, 8);
    assert.equal(readiness.factors[0].points, '30/30');

    const dupes = await index.findDuplicates({ payload: { issueKey: 'PROJ-101' } });
    assert.equal(dupes.duplicates.length, 1);

    const stale = await index.listStaleIssues({ payload: { projectKey: 'PROJ' } });
    assert.equal(stale.staleCount, 1);
    assert.equal(stale.stale[0].key, 'PROJ-104');
  } finally {
    restores.forEach((r) => r());
  }
});

test('validation rejects bad keys and labels', async () => {
  await assert.rejects(() => index.getIssueTriage({ payload: { issueKey: 'not-a-key' } }), /valid issueKey/);
  await assert.rejects(() => index.getIssueTriage({ payload: {} }), /valid issueKey/);
  await assert.rejects(() => index.getProjectTriage({ payload: { projectKey: 'PROJ-1' } }), /valid projectKey/);
  await assert.rejects(
    () => index.applyTriage({ payload: { issueKey: 'PROJ-101', label: 'BAD LABEL!' } }),
    /label must be/,
  );
  await assert.rejects(() => index.listStaleIssues({ payload: { projectKey: '' } }), /projectKey/);
});

test('cleanNumber clamps thresholds and day counts', () => {
  const { _cleanNumber } = index;
  assert.equal(_cleanNumber(undefined, 0.45, 0.1, 1), 0.45);
  assert.equal(_cleanNumber(5, 0.45, 0.1, 1), 1);
  assert.equal(_cleanNumber(0.01, 0.45, 0.1, 1), 0.1);
  assert.equal(_cleanNumber('abc', 30, 7, 365), 30);
  assert.equal(_cleanNumber(999, 30, 7, 365), 365);
});
