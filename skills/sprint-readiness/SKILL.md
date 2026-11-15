---
name: sprint-readiness
description: Run a full sprint-readiness pass over a Jira project — score every open issue, surface duplicates and stale work, and produce a ranked ready-list for sprint planning. Use when the user asks what is ready for the sprint, for a backlog health check, or for a sprint-planning review.
allowed-tools: get-issue-readiness find-duplicates list-stale-issues
---

# Sprint readiness

Run a structured triage pass over a Jira project so the team walks into
sprint planning with a ranked list instead of a raw backlog.

## When to use

- The user asks "what is ready for the sprint?", "review the backlog", or
  "run triage / a readiness pass" for a project.
- The user wants a sprint-planning shortlist, not a single-issue answer.

## Procedure

1. **Confirm the project.** If the user did not name a project key, ask for
   it. Never guess a project key.
2. **List stale work first** with `list-stale-issues` (default 30 days).
   Stale issues rot the backlog and must be dispositioned before planning:
   confirm, revive, or close. Report them grouped by severity
   (watch / stale / abandoned) with the days untouched.
3. **Score the open work.** For the issues the user cares about (or, if they
   ask for the whole project, the top candidates by recency), call
   `get-issue-readiness` per issue. Rank them:
   - 80+ Ready — sprint candidates, lead with these.
   - 50-79 Needs work — list each issue's single biggest gap (the factor
     that cost the most points) so the team can fix it in minutes.
   - Below 50 Not ready — keep out of the sprint; one line each.
4. **Check for duplicates** with `find-duplicates` on the Ready candidates
   and on any issue the user flags. A sprint must not contain the same work
   twice: recommend keeping one issue and closing the other as a duplicate.
   Never close anything yourself.
5. **Deliver the verdict** as a short structured summary:
   - Ready list (keys + scores, ranked).
   - Near-misses with their one biggest gap each.
   - Stale list with a recommended action per severity group.
   - Duplicate pairs with match percentages.
   - One-line recommendation: how many issues the sprint can take.
6. **Only on explicit instruction**, use `apply-triage-label` to mark the
   Ready issues. Labelling is a write action — never do it unprompted.

## Interpreting results

- The readiness score is deterministic and explainable; see
  `references/scoring-rubric.md` for the exact factor weights. Quote the
  factors, not just the number.
- A duplicate match of 75%+ is almost certainly the same work; 45-60% is
  "possibly the same" and needs a human read of both issues.
- If any tool reports Teamwork Graph unavailable, continue with Jira data
  only and say so — do not invent workload numbers.

## Edge cases

- Empty project / no open issues: say so, do not pad the answer.
- Tool errors on a single issue: skip that issue, note it in one line, and
  continue with the rest.
- The user names an issue key instead of a project: score that issue with
  `get-issue-readiness`, check its duplicates, and stop — do not expand to
  the whole project unprompted.
