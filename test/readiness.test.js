const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreReadiness } = require('../src/logic/readiness');
const { readyIssue, thinIssue, staleIssue, blockedIssue, adfIssue, NOW } = require('./fixtures');

test('fully specified issue scores 100 and band Ready', () => {
  const result = scoreReadiness(readyIssue, NOW);
  assert.equal(result.score, 100);
  assert.equal(result.band, 'Ready');
  assert.equal(result.factors.length, 8);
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
  // Compare against the same issue with a harmless "Relates" link instead,
  // so only the blocker points differ.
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
  assert.equal(ac.points, 30);
  const desc = result.factors.find((f) => f.key === 'description');
  assert.ok(desc.points > 0 && desc.points < 30); // ~110 chars: partial depth credit
});

test('description depth is proportional, not all-or-nothing', () => {
  const result = scoreReadiness(thinIssue, NOW);
  const desc = result.factors.find((f) => f.key === 'description');
  assert.ok(desc.points > 0 && desc.points < 30);
  const oneLiner = scoreReadiness(
    { ...thinIssue, fields: { ...thinIssue.fields, description: 'Make it better.' } }, NOW,
  );
  assert.ok(oneLiner.factors.find((f) => f.key === 'description').points <= 3);
});

test('factor points always sum to the reported score', () => {
  for (const issue of [readyIssue, thinIssue, staleIssue, blockedIssue, adfIssue]) {
    const result = scoreReadiness(issue, NOW);
    const sum = result.factors.reduce((s, f) => s + f.points, 0);
    assert.equal(sum, result.score, issue.key);
    assert.ok(result.factors.every((f) => f.points <= f.maxPoints));
  }
});

test('ADF multi-paragraph: trailing acceptance-criteria paragraph is detected', () => {
  // Mirrors the live TRIAGE-1 seed: several paragraphs, AC in the last one,
  // and the phrase split across formatted text nodes mid-word.
  const para = (nodes) => ({
    type: 'paragraph',
    content: nodes.map((text) => ({ type: 'text', text })),
  });
  const issue = {
    key: 'TRIAGE-1',
    fields: {
      summary: 'Login page returns 500 after password reset',
      description: {
        type: 'doc',
        version: 1,
        content: [
          para(['Steps to reproduce: open /login, request a reset link, set a new password.']),
          para(['Expected: redirect to dashboard.']),
          para(['Actual: HTTP 500, blank page.']),
          para(['Acceptance crit', 'eria: reset flow completes end-to-end; expired tokens show a friendly error.']),
        ],
      },
      assignee: { accountId: 'a1', displayName: 'Wahyu' },
      priority: { name: 'High' },
      labels: [],
      components: [],
      issuelinks: [],
      updated: new Date().toISOString(),
    },
  };
  const result = scoreReadiness(issue, NOW);
  const ac = result.factors.find((f) => f.key === 'acceptanceCriteria');
  assert.equal(ac.points, 30);
  assert.ok(!result.suggestions.some((s) => /Acceptance criteria/i.test(s)));
  assert.ok(result.score >= 85, `expected >=85, got ${result.score}`);
});

test('no labels = 0 label points, even with components set', () => {
  const noLabel = scoreReadiness(
    { ...readyIssue, fields: { ...readyIssue.fields, labels: [], components: [{ name: 'Login' }] } },
    NOW,
  );
  const factor = noLabel.factors.find((f) => f.key === 'labels');
  assert.equal(factor.points, 0);
  assert.equal(factor.met, false);
  assert.match(factor.detail, /no labels/i);
  assert.ok(noLabel.suggestions.some((s) => /label/i.test(s)));

  const labelled = scoreReadiness(
    { ...readyIssue, fields: { ...readyIssue.fields, labels: ['triage-ready'] } },
    NOW,
  );
  assert.equal(labelled.factors.find((f) => f.key === 'labels').points, 5);
});
