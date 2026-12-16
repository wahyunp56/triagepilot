# TriagePilot Privacy Policy

TriagePilot is a Forge app for Jira built for Atlassian Codegeist 2026.

- The app runs entirely on Atlassian's Forge platform ("Runs on Atlassian").
- It reads Jira issue data (summary, description, status, labels, assignee)
  only to compute triage readiness scores, duplicate candidates, and
  staleness lists, at the moment a user opens the panel or an agent calls
  one of its actions.
- It does **not** store personal data. It has no external servers, no
  database, and no analytics. Issue data is processed in memory per request
  and never leaves the Atlassian platform.
- The only write it performs is adding a `triage-ready` label to an issue
  when a user explicitly clicks "Mark triage-ready".

Contact: wahyunp56@gmail.com
