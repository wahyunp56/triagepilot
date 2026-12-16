# TriagePilot — Codegeist 2026 submission draft

**Devpost:** https://codegeist2026.devpost.com/
**Deadline:** 22 Dec 2026 12:00 PT (= 23 Dec 2026 03:00 WIB)
**Category:** Apps for Software Teams
**Bonus prizes targeted:** Best Agents (Rovo) · Best Atlassian MCP ·
Best Teamwork Graph integration

> Status: DRAFT — do not submit until the live-verification checklist in
> README.md is complete and the demo video is recorded. The install link
> below is a placeholder until `forge deploy` + `forge install` produce one.

## Installation link

https://developer.atlassian.com/console/install/18579ef9-04b2-4f3f-81f4-7ee0888a02a0?signature=AYABeJPrH%2BXkT36fUfKvRALo31sAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBpJRuhH7cV9hxb47QIuud4AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDH0JKwRueW1YpwguVAIBEIA790k5FOrRH4iZSC5wEfEPYaZ%2F8TdHf%2BIl4X%2B54%2BVm2%2Boy158njrW2blcR4Vweb7WjLwwSASYVK73YVBQAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHNF1AlEmUGA1qBBOEaq8ucAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAz61De4WIgDD7GoQHECARCAO5PYy%2BbyN60ufthftNi%2BvaYBTkcBDQiC2I%2FR6sAcjWV3v3rHnzJdKN9Z2exC1ZnjGLkUaX2aySzldz5eAgAAAAAMAAAQAAAAAAAAAAAAAAAAAN84Q9H3wHRG%2BH2LABhyaQz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJMVnkRhMkARytjqPinTvI24Vtm1peWTCaDod%2FIcuJrqxOE%2F%2FCKujfnTt3H0b7DTBd%2FqlhRtfkytFktIOt8%2FqnZgjY%3D&product=jira

## Description (Devpost)

Backlog triage is the most repetitive job in Jira — and the most skipped.
Every sprint, someone has to open each issue and ask: is this specified
well enough to build? Is it a duplicate of something already in the
backlog? Has it been sitting untouched for months? Is the assignee already
drowning? The answers are scattered across the description, other issues,
and the assignee's queue, so triage eats planning time or doesn't happen
at all — and half-specified work lands in sprints.

**TriagePilot** answers all four questions in one place, with reasons:

- **Readiness score (0–100).** Nine explicit factors — description,
  acceptance criteria, assignee, estimate, priority, labels, blockers,
  recency, context links — each shown with the points it earned and what
  would improve it. No black box: every point is auditable.
- **Duplicate detection.** Lexical similarity across titles and
  descriptions flags likely duplicates with links, and the project board
  clusters them so you can merge with confidence.
- **Stale flags.** Open issues untouched for 30+ days are surfaced as
  watch / stale / abandoned, so dead work gets closed or revived instead
  of lingering.
- **Assignee workload from the Teamwork Graph.** The panel shows what the
  assignee is already carrying — and degrades gracefully if graph scopes
  aren't granted, so the app never breaks on a site without them.

It ships as a Jira issue panel and a project-wide Triage Board, plus a
**Rovo agent** ("Is PROJ-123 ready for the sprint?") and an **MCP server**
with four tools, so any AI agent can triage your backlog in conversation.

## How it meets the technical requirements

- Built with the **Forge** platform (manifest, UI Kit, Forge resolvers).
- Integrates **Jira** (issue panel, project page, REST API v3 — issue
  read, JQL search, label + comment write) and the **Teamwork Graph**
  (`atlassianUserAssignedJiraWorkItems` curated query).
- Uses the **Rovo** agent framework (`rovo:agent` + `rovo:skill` with a
  6-step sprint-readiness procedure) and the **Atlassian MCP** framework
  (`rovo:mcp`, 4 tools).
- All logic is deterministic, dependency-light, and tested: 36 automated
  tests cover scoring, duplicates, staleness, services, and handlers.

## Bonus prize write-ups

**Best Agents (Rovo).** The TriagePilot Agent is a real working agent, not
a wrapper: it has a system prompt with explicit read-only-by-default
boundaries, a `sprint-readiness` skill encoding a 6-step procedure, and
four actions that run the same deterministic logic as the UI. Ask it to
triage an issue, find duplicates, or list stale work — it answers with
scores and reasons, and only writes (label + comment) when you explicitly
ask.

**Best Atlassian MCP.** The app exposes its entire triage engine as an MCP
server: `get-issue-readiness`, `find-duplicates`, `list-stale-issues`,
`apply-triage-label`. Any MCP client can call them; inputs are validated
(issue keys, project keys, labels, thresholds) and every tool returns
structured, agent-friendly JSON.

**Best Teamwork Graph integration.** The assignee-workload panel is a
genuine graph query — it pulls the assignee's open Jira work items from
the Teamwork Graph and shows them in the issue panel. It is also the
honest integration: graph failures (missing scopes, empty graph, GraphQL
errors) degrade to a clear "unavailable" state instead of breaking the app.

## Setup instructions (for judges)

1. Open the installation link above and install TriagePilot on your Jira
   test site (accept the requested scopes; the two `read:graph:*` scopes
   need an org admin — the app works fully without them, the workload
   panel will simply say unavailable).
2. Open any issue — the **TriagePilot** panel shows the readiness score,
   factors, duplicates, staleness, and workload.
3. Open the project and click **Triage Board** for the project-wide view.
4. In Rovo chat, ask: *"Is this issue ready for the sprint?"* or
   *"Find duplicates of PROJ-123"*.
5. Seed data used in the video: a project with ~10 issues in mixed states
   (ready, thin, one duplicate pair, one untouched 60+ days, one Done).

## Demo video

`TODO — YouTube link after recording` (under 5 minutes; script in
`DEMO_VIDEO_SCRIPT.md`).

## License

Apache-2.0.
