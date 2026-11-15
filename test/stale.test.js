const test = require('node:test');
const assert = require('node:assert/strict');
const { assessStaleness, listStaleIssues, isDone } = require('../src/logic/stale');
const { readyIssue, thinIssue, staleIssue, doneIssue, issue, NOW, daysAgo } = require('./fixtures');

test('done issues are never stale', () => {
  assert.equal(isDone(doneIssue), true);
  const result = assessStaleness(doneIssue, NOW);
  assert.equal(result.stale, false);
  assert.equal(result.severity, 'fresh');
});

test('recently updated issue is fresh', () => {
  const result = assessStaleness(readyIssue, NOW);
  assert.equal(result.stale, false);
  assert.equal(result.daysSinceUpdate, 1);
});

test('severity bands: watch 30-59d, stale 60-89d, abandoned 90d+', () => {
  const at = (days) => issue('PROJ-900', { updated: daysAgo(days) });
  assert.equal(assessStaleness(at(30), NOW).severity, 'watch');
  assert.equal(assessStaleness(at(59), NOW).severity, 'watch');
  assert.equal(assessStaleness(at(60), NOW).severity, 'stale');
  assert.equal(assessStaleness(at(89), NOW).severity, 'stale');
  assert.equal(assessStaleness(at(90), NOW).severity, 'abandoned');
  assert.equal(assessStaleness(at(120), NOW).severity, 'abandoned');
  assert.equal(assessStaleness(at(29), NOW).stale, false);
});

test('120-day-old issue is abandoned with a close-or-revive reason', () => {
  const result = assessStaleness(staleIssue, NOW);
  assert.equal(result.stale, true);
  assert.equal(result.severity, 'abandoned');
  assert.equal(result.daysSinceUpdate, 120);
  assert.match(result.reason, /close it or revive it/i);
});

test('custom threshold is respected', () => {
  const at45 = issue('PROJ-901', { updated: daysAgo(45) });
  assert.equal(assessStaleness(at45, NOW, 30).stale, true);
  assert.equal(assessStaleness(at45, NOW, 60).stale, false);
});

test('listStaleIssues returns only stale ones, most-stale first', () => {
  const list = listStaleIssues([readyIssue, thinIssue, staleIssue, doneIssue], NOW);
  assert.equal(list.length, 1);
  assert.equal(list[0].key, 'PROJ-104');

  const older = issue('PROJ-902', { summary: 'Older stale', updated: daysAgo(200) });
  const sorted = listStaleIssues([staleIssue, older], NOW);
  assert.deepEqual(sorted.map((s) => s.key), ['PROJ-902', 'PROJ-104']);
});
