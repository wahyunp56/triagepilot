// Shared fixtures for TriagePilot tests — realistic Jira REST API v3 shapes.
// Dates are relative to NOW (real clock — handlers score against new Date(),
// so a fixed NOW would rot as calendar time passes).

const NOW = new Date();
const daysAgo = (n) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

function issue(key, fields) {
  return {
    key,
    self: `https://whyroc-test.atlassian.net/rest/api/3/issue/100${key.slice(-3)}`,
    fields: {
      summary: '',
      description: null,
      status: { name: 'To Do', statusCategory: { key: 'new', name: 'To Do' } },
      assignee: null,
      priority: null,
      labels: [],
      components: [],
      issuelinks: [],
      updated: daysAgo(2),
      created: daysAgo(20),
      customfield_10016: null,
      timeoriginalestimate: null,
      project: { key: 'PROJ' },
      ...fields,
    },
  };
}

// Fully specified story — should score 100.
const readyIssue = issue('PROJ-101', {
  summary: 'Fix login redirect loop on SSO sign-in',
  description:
    'Users signing in with SSO get stuck in a redirect loop between /login and /dashboard. ' +
    'Acceptance criteria:\n- SSO sign-in lands on /dashboard within 2s\n- No redirect loop for any IdP\n' +
    '- Existing sessions are not invalidated\n' +
    'Reported by three enterprise customers this week; affects every IdP we support.',
  status: { name: 'To Do', statusCategory: { key: 'new', name: 'To Do' } },
  assignee: { accountId: 'account:alice', displayName: 'Alice' },
  priority: { name: 'High' },
  labels: ['auth', 'sso'],
  components: [{ name: 'Login' }],
  customfield_10016: 5,
  issuelinks: [{ type: { name: 'Relates' }, outwardIssue: { key: 'PROJ-90' } }],
  updated: daysAgo(1),
});

// Same work, different wording — duplicate of PROJ-101.
const duplicateIssue = issue('PROJ-102', {
  summary: 'Login redirect loop on SSO sign-in',
  description:
    'SSO sign-in gets stuck in a redirect loop between login and dashboard. ' +
    'Started after the IdP metadata refresh; every SSO user is affected.',
  assignee: { accountId: 'account:bob', displayName: 'Bob' },
  priority: { name: 'Medium' },
  updated: daysAgo(3),
});

// Bare-bones feature request — mid score (missing AC, estimate, context).
const thinIssue = issue('PROJ-103', {
  summary: 'Add dark mode toggle',
  description:
    'Users keep asking for a dark mode option for late-night work. The settings page ' +
    'already has a theme section where the toggle would naturally live.',
  assignee: { accountId: 'account:bob', displayName: 'Bob' },
  priority: { name: 'Low' },
  labels: ['ux'],
  updated: daysAgo(5),
});

// Minimal, untouched for 120 days — stale + low score.
const staleIssue = issue('PROJ-104', {
  summary: 'Update footer copyright year',
  description: '',
  updated: daysAgo(120),
  created: daysAgo(200),
});

// Done work — never stale, never in triage lists.
const doneIssue = issue('PROJ-105', {
  summary: 'Migrate CI to new runners',
  description: 'Done. Migrated all pipelines to the new runners in October.',
  status: { name: 'Done', statusCategory: { key: 'done', name: 'Done' } },
  assignee: { accountId: 'account:alice', displayName: 'Alice' },
  updated: daysAgo(40),
});

// Blocked issue — loses the 10 blocker points.
const blockedIssue = issue('PROJ-106', {
  summary: 'Ship new billing page',
  description: 'New billing page designs are ready. Acceptance criteria: page renders for all plans.',
  assignee: { accountId: 'account:carol', displayName: 'Carol' },
  priority: { name: 'High' },
  customfield_10016: 8,
  issuelinks: [{ type: { name: 'is blocked by' }, outwardIssue: { key: 'PROJ-99' } }],
  updated: daysAgo(2),
});

// ADF (Atlassian Document Format) description variant.
const adfIssue = issue('PROJ-107', {
  summary: 'ADF description test',
  description: {
    type: 'doc',
    version: 1,
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'This description is stored as ADF, not a plain string. ' },
          { type: 'text', text: 'Acceptance criteria: the panel must read ADF correctly.' },
        ],
      },
    ],
  },
  updated: daysAgo(1),
});

module.exports = {
  NOW,
  daysAgo,
  issue,
  readyIssue,
  duplicateIssue,
  thinIssue,
  staleIssue,
  doneIssue,
  blockedIssue,
  adfIssue,
};
