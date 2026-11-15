# Scoring rubric (TriagePilot readiness score)

Deterministic, explainable, sums to 100. Bands: **80+ Ready**, **50–79 Needs
work**, **below 50 Not ready**.

| Factor | Points | Rule |
|---|---|---|
| Description explains the work | 25 | Full 25 if ≥40 chars; 12 if present but shorter; 0 if missing |
| Acceptance criteria defined | 20 | "Acceptance criteria" / "acceptance test" / "definition of done" / `AC:` / task checklist present |
| Assignee set | 10 | Issue has an assignee |
| Estimate set | 10 | Story points (`customfield_10016`) or time estimate present |
| Priority set | 5 | Priority field set |
| Labels or components set | 5 | At least one label or component |
| Not blocked | 10 | No "is blocked by" / "blocks" link |
| Updated in last 14 days | 10 | `updated` within 14 days |
| Linked context | 5 | At least one issue link |

Notes for the agent:

- The single biggest lever is usually the description + acceptance criteria
  (45 points together). If an issue scores below 50, start there.
- "Not blocked" costs 10 points when a blocker exists — the fix is to
  resolve or escalate the blocking issue, not to edit this one.
- "Updated in last 14 days" is a freshness signal, not a quality judgement:
  a well-written older issue loses 10 points and lands in "Needs work"
  until someone confirms it is still relevant.
- Story points live in `customfield_10016` on most Jira Cloud sites; if a
  site uses a different field, the estimate factor scores 0 and the panel
  says so — the score stays honest rather than guessing.
