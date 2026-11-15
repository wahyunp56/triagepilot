const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreReadiness } = require('../src/logic/readiness');
const { readyIssue, thinIssue, staleIssue, blockedIssue, adfIssue, NOW } = require('./fixtures');

test('fully specified issue scores 100 and band Ready', () => {
  const result = scoreReadiness(readyIssue, NOW);
  assert.equal(result.score, 100);
  assert.equal(result.band, 'Ready');
  assert.equal(result.factors.length, 9);
  assert.equal(result.suggestions.length, 0);
  assert.ok(result.factors.every((f) => f.met));
});

test('empty-ish issue scores 10 (only the no-blockers points) and band Not ready', () => {
  const result = scoreReadiness(staleIssue, NOW);
  assert.equal(result.score, 10);
  assert.equal(result.band, 'Not ready');
  assert.ok(result.suggestions.length >= 5);
  assert.match(result.suggestions.join(' '), /description/i);
});

test('thin issue lands in Needs work with acceptance criteria as top gap', () => {
  const result = scoreReadiness(thinIssue, NOW);
  assert.equal(result.band, 'Needs work');
  assert.ok(result.score >= 50 && result.score < 80);
  const ac = result.factors.find((f) => f.key === 'acceptanceCriteria');
  assert.equal(ac.points, 0);
  assert.ok(result.suggestions.some((s) => /Acceptance criteria/i.test(s)));
});

test('blocked issue loses exactly the 10 blocker points', () => {
  // Compare against the same issue with a harmless "Relates" link instead:
  // the link still earns the 5 context points, so only the blocker points differ.
  const blocked = scoreReadiness(blockedIssue, NOW);
  const unblocked = scoreReadiness(
    { ...blockedIssue, fields: { ...blockedIssue.fields, issuelinks: [{ type: { name: 'Relates' }, outwardIssue: { key: 'PROJ-99' } }] } },
    NOW,
  );
  assert.equal(unblocked.score - blocked.score, 10);
  const factor = blocked.factors.find((f) => f.key === 'blockers');
  assert.equal(factor.points, 0);
  assert.match(factor.detail, /PROJ-99/);
});

test('ADF descriptions are read as text (acceptance criteria detected)', () => {
  const result = scoreReadiness(adfIssue, NOW);
  const ac = result.factors.find((f) => f.key === 'acceptanceCriteria');
  assert.equal(ac.points, 20);
  const desc = result.factors.find((f) => f.key === 'description');
  assert.equal(desc.points, 25);
});

test('short description earns partial credit (12, not 25)', () => {
  const result = scoreReadiness(thinIssue, NOW);
  const desc = result.factors.find((f) => f.key === 'description');
  assert.equal(desc.points, 12);
});

test('factor points always sum to the reported score', () => {
  for (const issue of [readyIssue, thinIssue, staleIssue, blockedIssue, adfIssue]) {
    const result = scoreReadiness(issue, NOW);
    const sum = result.factors.reduce((s, f) => s + f.points, 0);
    assert.equal(sum, result.score, issue.key);
    assert.ok(result.factors.every((f) => f.points <= f.maxPoints));
  }
});
