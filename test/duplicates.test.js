const test = require('node:test');
const assert = require('node:assert/strict');
const { similarity, findDuplicates, clusterDuplicates } = require('../src/logic/duplicates');
const { readyIssue, duplicateIssue, thinIssue, staleIssue, doneIssue } = require('./fixtures');

const CANDIDATES = [readyIssue, duplicateIssue, thinIssue, staleIssue, doneIssue];

test('identical titles score 1.0 regardless of body', () => {
  const a = { key: 'X-1', fields: { summary: 'Fix login redirect loop', description: 'aaa bbb' } };
  const b = { key: 'X-2', fields: { summary: 'Fix login redirect loop!', description: 'zzz yyy' } };
  assert.equal(similarity(a, b).score, 1);
  assert.equal(similarity(a, b).exactTitle, true);
});

test('SSO redirect pair is flagged as a duplicate', () => {
  const found = findDuplicates(readyIssue, CANDIDATES);
  assert.equal(found.length, 1);
  assert.equal(found[0].key, 'PROJ-102');
  assert.ok(found[0].score >= 0.45);
  assert.match(found[0].reason, /similar/i);
});

test('target itself is never returned', () => {
  const found = findDuplicates(readyIssue, CANDIDATES);
  assert.ok(!found.some((d) => d.key === 'PROJ-101'));
});

test('unrelated issues score below threshold and are not returned', () => {
  const found = findDuplicates(thinIssue, CANDIDATES);
  assert.equal(found.length, 0);
});

test('higher threshold filters weak matches', () => {
  const loose = findDuplicates(readyIssue, CANDIDATES, 0.45);
  const strict = findDuplicates(readyIssue, CANDIDATES, 0.99);
  assert.ok(loose.length >= 1);
  assert.equal(strict.length, 0);
});

test('clusterDuplicates groups the SSO pair and ignores the rest', () => {
  const groups = clusterDuplicates(CANDIDATES);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].members.sort(), ['PROJ-101', 'PROJ-102']);
  assert.ok(groups[0].topScore >= 0.45);
});

test('empty candidate list returns empty results', () => {
  assert.deepEqual(findDuplicates(readyIssue, []), []);
  assert.deepEqual(clusterDuplicates([]), []);
});
