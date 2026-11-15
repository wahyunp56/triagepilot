# TriagePilot — demo video script (target 4:30, hard limit 5:00)

Record on the Atlassian dev site after `forge deploy` + `forge install`.
Seed project **TRIAGE** with ~10 issues in mixed states before recording
(see shot 1). No voiceover tricks — screen capture + narration, one take
per shot, captions on. All timings are ceilings; keep it tight.

## Shot 0 — Hook (0:00–0:20)

- Screen: a messy Jira backlog (many issues, no order).
- Narration: *"Every sprint, someone has to open each issue and ask: is this
  ready? Is it a duplicate? Is it dead? TriagePilot answers all three —
  with reasons — right inside Jira."*
- Cut to the TriagePilot issue panel on a Ready issue (score 92).

## Shot 1 — The problem, in 30 seconds (0:20–0:50)

- Scroll the backlog. Point at: a one-line issue with no assignee, a
  near-duplicate pair, an issue untouched since September.
- Narration: *"This is a real backlog. One-liners, duplicates, dead issues.
  Triage is manual, so it gets skipped — and half-specified work lands in
  sprints."*

## Shot 2 — Issue panel: the readiness score (0:50–1:50)

- Open **TRI-101** (fully specified story). Panel shows **92/100 · Ready**.
- Walk the factor table: description 25, acceptance criteria 20, estimate
  10… *"Every point is shown. Nothing is a black box."*
- Open **TRI-103** (thin issue, 52 · Needs work). Point at the
  suggestions: *"Add acceptance criteria — worth 20 points. Add an
  estimate — worth 10."*
- Narration: *"The score tells you what to fix, not just that something
  is wrong."*

## Shot 3 — Duplicates + staleness (1:50–2:40)

- On TRI-101, scroll to duplicates: **TRI-102** flagged, similarity
  shown, link to the issue. *"Same work, different wording — caught."*
- Open the stale issue (untouched 120 days): red banner
  *"Abandoned — untouched for 120 days. Close it or revive it."*
- Narration: *"Duplicates get linked. Dead work gets called out."*

## Shot 4 — Triage Board (2:40–3:20)

- Open the project → **Triage Board**. Show the summary counts.
- Click tabs: *Ready for sprint* (3 issues), *Duplicates* (1 cluster),
  *Stale* (2 issues).
- Point at a near-miss row: *"TRI-103 is 28 points from Ready — its top
  gap is acceptance criteria."*
- Narration: *"One board for the whole backlog. Sprint planning starts
  here."*

## Shot 5 — Rovo agent (3:20–4:00)

- Open Rovo chat. Type: *"Is TRI-103 ready for the sprint?"*
- Agent answers with the score, the band, and the top gaps.
- Type: *"Find duplicates of TRI-101."* Agent returns TRI-102 with the
  similarity reason.
- Narration: *"Same engine, in conversation. The agent reads; it only
  writes when you ask it to."*

## Shot 6 — Mark triage-ready + close (4:00–4:30)

- Back on TRI-101, click **"Mark triage-ready"**. Show the label added
  and the score comment posted.
- Closing card: **TriagePilot — AI backlog triage for Jira.**
  *"Codegeist 2026 · Whyroc AI."*
- Narration: *"TriagePilot. Ready, duplicate, or dead — decided in
  seconds, with reasons."*

## Recording checklist

- [ ] Dev site seeded: TRI-101 (ready, ~92), TRI-102 (duplicate of 101),
      TRI-103 (thin, ~52), one stale 60+ days, one abandoned 120 days,
      one Done, 3–4 more mixed issues
- [ ] Graph scopes granted (workload panel shows items) — or record the
      graceful "unavailable" state and mention it in one line
- [ ] Rovo agent installed and responding on the dev site
- [ ] 1080p capture, system audio off, narration clean
- [ ] Final cut ≤ 5:00, upload to YouTube as **Public** (Devpost requires
      a public video), paste link into SUBMISSION.md
