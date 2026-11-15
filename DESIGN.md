# TriagePilot — design notes

## Problem

Backlog triage in Jira is manual and repetitive. A team lead opening a
backlog faces three questions per issue — *is it specified well enough to
sprint? is it a duplicate? is it dead?* — and the answers live in different
places: the description, the comments, other issues, the assignee's queue.
Nothing in Jira answers all three at once, and nothing explains *why* an
issue is or isn't ready. The result is sprint planning spent re-reading
issues instead of deciding.

## Idea

One panel per issue that answers all three questions with reasons, one board
per project that aggregates them, and the same logic exposed to AI agents
(Rovo + MCP) so triage can happen in conversation, not just in the UI.

## Design decisions

### 1. Explainable scoring, not a black box

The 0–100 readiness score is nine explicit factors with fixed weights
(see `skills/sprint-readiness/references/scoring-rubric.md`). The panel
shows every factor with points earned and a one-line reason, plus concrete
suggestions ("Add acceptance criteria — worth 20 points"). A judge or a
user can audit the score by reading the table. An LLM-based scorer was
rejected: it would be non-deterministic, unexplainable, and would need a
paid model — against the free-only constraint.

### 2. Deterministic duplicate detection

Token Jaccard over stemmed tokens, 0.6 title / 0.4 description, threshold
0.45. Chosen over embeddings because it runs in-process with zero
dependencies, zero cost, and its behaviour is testable (see
`test/duplicates.test.js`). The trade-off is real: it misses paraphrases
with no shared vocabulary. The threshold and weights are constants in
`src/logic/duplicates.js`, easy to tune once real backlog data is available.

### 3. Teamwork Graph is best-effort, never a dependency

Graph scopes (`read:graph:*`) need an org admin to grant them at install,
and a free dev site may not have the graph populated. So the workload
lookup **never throws**: any failure (HTTP error, GraphQL `errors` array,
empty data, missing scopes) returns `{ available: false, reason }` and the
UI renders an honest "unavailable" state. The scoring, duplicates, and
staleness paths use only Jira REST and work with or without the graph.
This is the difference between a demo that breaks on a judge's site and
one that degrades gracefully.

### 4. One write path

The only mutation in the app is `applyTriage`: add the `triage-ready`
label + post a score comment. Both the UI button and the Rovo/MCP action
call the same handler. Everything else is read-only, and the Rovo agent
prompt says so explicitly — the agent must not write unless the user asks.

### 5. `asUser()` everywhere

All Jira and graph calls run as the viewing user, so permissions are
respected: a user only ever sees triage for issues they can already see.
No service account, no elevated reads.

### 6. UI Kit (native) over Custom UI

Native UI Kit keeps the app light (no bundler, no hosted frontend) and
renders inside Jira's own components. The trade-off is a simpler visual
design than a Custom UI React app — accepted, because the value here is
the logic and the agent surfaces, not pixel polish.

## Trade-offs & known limitations

- **Story-points field is a heuristic.** `customfield_10016` is the common
  default, but every Jira site can map story points to a different custom
  field. The code falls back to `timeoriginalestimate`; a per-site field
  mapping in app storage is the obvious follow-up.
- **Duplicate detection is lexical, not semantic.** Paraphrases with no
  shared words will be missed (see §2).
- **Project scan caps at 100 open issues** (`MAX_PROJECT_ISSUES`). Fine for
  a demo and most teams; pagination for very large backlogs is a follow-up.
- **Graph `first` is capped at 25** by the curated query; `hasMore` is
  surfaced so the UI can say so honestly.
- **Rovo is a paid feature** on real sites — a free dev site may not have
  agent chat. The MCP tools and the UI work regardless; the Rovo agent is
  the bonus surface, not the core.
- **No persistence.** Triage results are computed on demand from live Jira
  data. No storage, no sync jobs, no stale cache to explain.

## What was verified without a live site

- 36 unit/integration tests (node:test, zero deps): scoring arithmetic
  (including the exact 100-point and 10-point edge cases), duplicate
  thresholds, staleness bands, Jira service calls against a fake client,
  graph degradation paths, resolver + action handlers with patched services.
- JSX syntax validated with esbuild (both frontend files transform clean).
- Manifest cross-references validated offline
  (`npm run check`): every module → function/resource/action resolves,
  every handler export exists, skill frontmatter rules hold (name = dir,
  description ≥50 chars, allowed-tools ⊇ dependencies).
- `forge lint` could **not** run: it requires login, which requires the
  Atlassian account (parent's step). The handler-path bug it would have
  caught (`index.*` vs `src/index.*`) was caught by `npm run check` instead.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| LLM-scored readiness (Rovo only) | Non-deterministic, unexplainable, needs a paid model |
| Embeddings for duplicates | Needs a vector store / paid API; overkill for the demo |
| Custom UI React frontend | Heavier; UI Kit covers the tables/lozenges/buttons needed |
| Storing triage results in app storage | Stale data problem; live compute is always fresh |
| Confluence-only app | Jira is where the triage pain lives; Confluence adds nothing here |
