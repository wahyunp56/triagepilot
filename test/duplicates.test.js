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
  assert.ok(found[0].score >= 0.25);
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
  const loose = findDuplicates(readyIssue, CANDIDATES, 0.25);
  const strict = findDuplicates(readyIssue, CANDIDATES, 0.99);
  assert.ok(loose.length >= 1);
  assert.equal(strict.length, 0);
});

test('clusterDuplicates groups the SSO pair and ignores the rest', () => {
  const groups = clusterDuplicates(CANDIDATES);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].members.sort(), ['PROJ-101', 'PROJ-102']);
  assert.ok(groups[0].topScore >= 0.25);
});

test('empty candidate list returns empty results', () => {
  assert.deepEqual(findDuplicates(readyIssue, []), []);
  assert.deepEqual(clusterDuplicates([]), []);
});

test('seed pair TRIAGE-1/TRIAGE-2 is detected, other seed issues are not', () => {
  const adf = (paras) => ({
    type: 'doc',
    version: 1,
    content: paras.map((p) => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })),
  });
  const seed = [
    { key: 'TRIAGE-1', fields: { summary: 'Login page returns 500 after password reset', description: adf([
      'Steps to reproduce: 1) Open /login. 2) Click "Forgot password" and submit a valid email. 3) Open the reset link from the email. 4) Set a new password and submit.',
      'Expected: redirect to dashboard with a success toast.',
      'Actual: HTTP 500, blank page. Server log shows NullPointerException in ResetTokenService.consume().',
      'Acceptance criteria: reset flow completes end-to-end; expired tokens show a friendly error; regression test added. Environment: production, Chrome 131, affects ~40 users/day.',
    ]) } },
    { key: 'TRIAGE-2', fields: { summary: 'Password reset link crashes with server error', description: adf([
      'Users report the password reset flow fails with a 500 error after submitting the new password. Started after the auth refactor deploy. Needs investigation in the reset token handling code.',
    ]) } },
    { key: 'TRIAGE-3', fields: { summary: 'Improve dashboard', description: adf(['Make it better.']) } },
    { key: 'TRIAGE-4', fields: { summary: 'Add CSV export for monthly billing report', description: adf([
      'As a finance admin, I want to export the monthly billing report as CSV so I can reconcile invoices in our accounting tool.',
      'Acceptance criteria: export button on Billing > Reports; columns: invoice id, customer, amount, currency, status, issued date; file downloads within 5s for 10k rows.',
    ]) } },
    { key: 'TRIAGE-6', fields: { summary: 'Fix typo on pricing page', description: adf(['"Subcribe" should be "Subscribe" in the hero CTA.']) } },
    { key: 'TRIAGE-7', fields: { summary: 'Search results sometimes show deleted items', description: adf([
      'Soft-deleted items still appear in search for up to an hour. Likely the index invalidation event is not firing on bulk delete. Repro: bulk-delete 5 items, search immediately.',
    ]) } },
  ];
  const found = findDuplicates(seed[0], seed);
  assert.deepEqual(found.map((d) => d.key), ['TRIAGE-2']);
  const groups = clusterDuplicates(seed);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].members.sort(), ['TRIAGE-1', 'TRIAGE-2']);
});
