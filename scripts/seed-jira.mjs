// Seed the dev Jira site with project TRIAGE + demo issues.
// Usage: FORGE_EMAIL=... FORGE_API_TOKEN=... node scripts/seed-jira.mjs
const base = 'https://wahyunp56.atlassian.net/rest/api/3';
const auth = 'Basic ' + Buffer.from(`${process.env.FORGE_EMAIL}:${process.env.FORGE_API_TOKEN}`).toString('base64');
const headers = { Authorization: auth, 'Content-Type': 'application/json', Accept: 'application/json' };

async function call(method, path, body) {
  const r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}: ${text.slice(0, 400)}`);
  return json;
}

const me = await call('GET', '/myself');
console.log('me:', me.displayName, me.accountId);

let project;
try {
  project = await call('GET', '/project/TRIAGE');
  console.log('project exists:', project.key, project.id);
} catch {
  project = await call('POST', '/project', {
    key: 'TRIAGE', name: 'TriagePilot Demo', projectTypeKey: 'software',
    projectTemplateKey: 'com.pyxis.greenhopper.jira:gh-simplified-agility-kanban',
    leadAccountId: me.accountId, assigneeType: 'PROJECT_LEAD',
  });
  console.log('project created:', project.key, project.id);
}

const adf = (paras) => ({ type: 'doc', version: 1, content: paras.map(p => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })) });

const issues = [
  { summary: 'Login page returns 500 after password reset', type: 'Bug', priority: 'High',
    desc: ['Steps to reproduce: 1) Open /login. 2) Click "Forgot password" and submit a valid email. 3) Open the reset link from the email. 4) Set a new password and submit.', 'Expected: redirect to dashboard with a success toast.', 'Actual: HTTP 500, blank page. Server log shows NullPointerException in ResetTokenService.consume().', 'Acceptance criteria: reset flow completes end-to-end; expired tokens show a friendly error; regression test added. Environment: production, Chrome 131, affects ~40 users/day.'] },
  { summary: 'Password reset link crashes with server error', type: 'Bug', priority: 'High',
    desc: ['Users report the password reset flow fails with a 500 error after submitting the new password. Started after the auth refactor deploy. Needs investigation in the reset token handling code.'] },
  { summary: 'Improve dashboard', type: 'Task', priority: 'Medium', desc: ['Make it better.'] },
  { summary: 'Add CSV export for monthly billing report', type: 'Story', priority: 'Medium',
    desc: ['As a finance admin, I want to export the monthly billing report as CSV so I can reconcile invoices in our accounting tool.', 'Acceptance criteria: export button on Billing > Reports; columns: invoice id, customer, amount, currency, status, issued date; file downloads within 5s for 10k rows.'] },
  { summary: 'Migrate legacy webhook retries to queue', type: 'Task', priority: 'Low',
    desc: ['Old synchronous retry loop blocks request threads. Move to the job queue with exponential backoff (max 5 attempts) and dead-letter queue.'] },
  { summary: 'Fix typo on pricing page', type: 'Task', priority: 'Lowest', desc: ['"Subcribe" should be "Subscribe" in the hero CTA.'] },
  { summary: 'Search results sometimes show deleted items', type: 'Bug', priority: 'Medium',
    desc: ['Soft-deleted items still appear in search for up to an hour. Likely the index invalidation event is not firing on bulk delete. Repro: bulk-delete 5 items, search immediately.'] },
  { summary: 'Onboarding email sequence A/B test', type: 'Story', priority: 'Low',
    desc: ['Test two subject lines for the day-3 onboarding email. Success metric: open rate +5% over 2 weeks, min sample 2,000 sends per variant.'] },
  { summary: 'Upgrade Node runtime to 24 LTS', type: 'Task', priority: 'Medium',
    desc: ['Node 20 reaches EOL soon. Upgrade services to Node 24 LTS, run full test suite, check native dependencies.'] },
  { summary: 'Dark mode for settings pages', type: 'Story', priority: 'Low',
    desc: ['Settings pages ignore the dark theme. Apply design tokens to all settings screens and verify contrast ratios meet WCAG AA.'] },
];

const created = [];
for (const i of issues) {
  const res = await call('POST', '/issue', { fields: {
    project: { key: 'TRIAGE' }, summary: i.summary, description: adf(i.desc),
    issuetype: { name: i.type }, priority: { name: i.priority },
  }});
  created.push(res.key);
  console.log('created', res.key, '-', i.summary);
}
console.log('ALL:', created.join(', '));
