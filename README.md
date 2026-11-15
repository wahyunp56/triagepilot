# TriagePilot — AI backlog triage copilot for Jira

> **Codegeist 2026 entry** · Category: **Apps for Software Teams** ·
> Bonus targets: **Best Agents (Rovo)** · **Best Atlassian MCP** · **Best Teamwork Graph integration**

Jira backlogs drown in stale, duplicate, and under-specified issues — and triage
is manual, repetitive, and scattered across tabs. **TriagePilot** gives every
issue an explainable **readiness score (0–100)**, finds **duplicates**,
flags **stale** work, and shows the assignee's **current workload from the
Teamwork Graph** — in the issue panel, on a project-wide Triage Board, and
through a Rovo agent + MCP tools so any AI agent can triage too.

Built by **Whyroc AI** for Codegeist 2026. Free to build, free to run.

## What it does

| Surface | What you get |
| --- | --- |
| **Issue panel** (`jira:issuePanel`) | Readiness score + band, per-factor breakdown, fix suggestions, duplicate candidates with links, staleness flag, assignee workload, one-click **"Mark triage-ready"** (adds label + comment) |
| **Triage Board** (`jira:projectPage`) | Project-wide counts, tabs: *Ready for sprint* / *Duplicates* / *Stale*, near-miss issues with their top gap |
| **Rovo agent** (`rovo:agent` + `rovo:skill`) | "TriagePilot Agent" with the `sprint-readiness` skill — ask it to triage an issue, find duplicates, or list stale work in plain language |
| **MCP server** (`rovo:mcp`) | 4 tools (`get-issue-readiness`, `find-duplicates`, `list-stale-issues`, `apply-triage-label`) any MCP client / agent can call |

### The readiness score (100 points, explainable)

| Factor | Points | Rule |
| --- | --- | --- |
| Description | 25 | ≥40 chars full, 1–39 chars partial (12), empty 0 |
| Acceptance criteria | 20 | "acceptance criteria" / "definition of done" / `AC:` / checklist |
| Assignee | 10 | Someone owns it |
| Estimate | 10 | Story points (`customfield_10016`) or time estimate |
| Priority | 5 | Priority set |
| Labels / components | 5 | At least one label or component |
| No blockers | 10 | No "is blocked by" link |
| Recently updated | 10 | Updated within 14 days |
| Context links | 5 | At least one issue link |

Bands: **≥80 Ready** · **50–79 Needs work** · **<50 Not ready**. Every point is
shown with its reason — no black-box score.

### Duplicates & staleness

- **Duplicates:** 0.6·title Jaccard + 0.4·description Jaccard over stemmed
  tokens (threshold 0.45, exact normalised title = 1.0); project board also
  clusters duplicates pairwise.
- **Stale:** open issues untouched 30+ days (watch 30–59d, stale 60–89d,
  abandoned 90d+). Done issues are never stale. Threshold is configurable
  per call.

### Teamwork Graph (best-effort, graceful)

The assignee-workload panel queries the Teamwork Graph
(`atlassianUserAssignedJiraWorkItems`, first 25). Graph scopes need an org
admin to grant them at install; **if they are not granted — or the graph
errors — the panel shows "workload unavailable" and everything else keeps
working.** The app never fails because the graph is missing.

## Project layout

```
manifest.yml                  Forge app definition (modules, scopes, resources)
src/
  index.js                    Resolver + Rovo/MCP action handlers + validators
  logic/
    text.js                   Tokenise / stem / Jaccard / ADF text extraction
    readiness.js              The 0–100 scoring rubric
    duplicates.js             Similarity, duplicate search, clustering
    stale.js                  Staleness assessment
  services/
    jira.js                   Jira REST v3 client (asUser, POST /search/jql)
    teamwork-graph.js         Teamwork Graph client (never throws)
  frontend/
    issue-panel.jsx           UI Kit issue panel
    project-page.jsx          UI Kit Triage Board
resources/agent/
  prompts/agent-prompt.txt    Rovo agent system prompt
  icons/triagepilot-icon.svg  App icon
skills/sprint-readiness/
  SKILL.md                    Rovo skill (6-step sprint-readiness procedure)
  references/scoring-rubric.md
test/                         node:test suite (36 tests, zero dependencies)
scripts/check-manifest.mjs    Offline manifest cross-reference checker
```

## Run & test (no Atlassian account needed)

```bash
npm install          # @forge/* SDKs only
npm test             # 36 tests — logic, services (mocked clients), handlers
npm run check        # manifest cross-references (modules ↔ functions ↔ actions ↔ skills)
```

Frontend JSX syntax is validated with esbuild (downloaded on demand via npx):

```bash
npx -y esbuild src/frontend/issue-panel.jsx --loader:.jsx=jsx --outfile=/dev/null
npx -y esbuild src/frontend/project-page.jsx --loader:.jsx=jsx --outfile=/dev/null
```

## Deploy (needs the free Atlassian Cloud Developer License)

1. Get a free developer site at
   https://developer.atlassian.com/platform/forge/getting-started/ (no payment,
   no KYC to enter Codegeist).
2. Install the Forge CLI (`npm install -g @forge/cli`) and log in
   (`forge login` — needs an Atlassian API token from your account).
3. In this directory:
   ```bash
   forge register        # replaces the placeholder app id in manifest.yml
   forge deploy          # deploys to the development environment
   forge install         # install on your dev Jira site (accept the scopes)
   forge tunnel          # optional: live-reload while developing
   ```
4. Seed the dev site: create a project with ~10 issues in mixed states
   (a few Ready, a few thin, one duplicate pair, one untouched for 60+ days,
   one Done) — the demo script in `DEMO_VIDEO_SCRIPT.md` walks through it.

> **Environment note (this VM):** the filesystem blocks `chown`, so the
> global CLI install fails at postinstall and `forge lint` fails writing its
> config under `~/.config`. Workarounds that work here: install the CLI
> locally with `--ignore-scripts`, and point it at a workspace config dir:
> `XDG_CONFIG_HOME=../.forge-config` (analytics already set to `false`
> there). `npm run lint` is wired for this. `forge lint` also requires
> login — it cannot run until step 2 above is done.

## Verify live (acceptance checklist)

- [ ] Issue panel renders on an issue: score, factors, suggestions, duplicates
- [ ] "Mark triage-ready" adds the `triage-ready` label + a score comment
- [ ] Triage Board lists Ready / Duplicates / Stale correctly
- [ ] Rovo agent answers "Is PROJ-123 ready for the sprint?" with the score
- [ ] MCP tools callable from an MCP client (4 tools listed)
- [ ] Workload panel shows assignee's open items — or degrades gracefully
      when graph scopes are not granted
- [ ] `forge lint` clean (needs login)

## Submission

See `SUBMISSION.md` (Devpost draft) and `DEMO_VIDEO_SCRIPT.md` (under 5 min).

## License

Apache-2.0 — see `LICENSE`.
