# TriagePilot — Codegeist 2026 submit checklist (updated 16 Dec 2026)

**Event:** Codegeist 2026 (Atlassian, Devpost) — $120,000, free entry
**Deadline:** 22 Dec 2026 12:00 PT = **23 Dec 2026 03:00 WIB**
**Devpost:** https://codegeist2026.devpost.com/ — account `whyroc`
(wahyunp56@gmail.com, email verified 15 Nov 2026)
**Category:** Apps for Software Teams · Bonus: Best Agents (Rovo),
Best Atlassian MCP, Best Teamwork Graph

## Done (16 Dec 2026)
- [x] App built, tests **36/36 pass** (date-rotted fixtures fixed, commit bd1718b)
- [x] Manifest checks pass (`npm run check`)
- [x] Public repo: https://github.com/wahyunp56/triagepilot (master)
- [x] Forge CLI 16.2.0 installed locally:
      `XDG_CONFIG_HOME=../.forge-config ./node_modules/.bin/forge`
- [x] Submission text drafted (`SUBMISSION.md`), video script ready
      (`DEMO_VIDEO_SCRIPT.md`, target 4:30)

## Remaining — all need the live browser / account creation (free only)
1. **Atlassian account + free Cloud Developer License site**
   (developer.atlassian.com → get a free dev site with Jira).
   No Atlassian account on record yet. Free, no payment/KYC to enter.
2. **Atlassian API token** for wahyunp56@gmail.com → `forge login`
   (token via secure entry, never in chat).
3. In this folder: `forge register` → `forge deploy` → `forge install`
   on the dev Jira site (accept scopes; graph scopes need org admin —
   app degrades gracefully without them).
4. **Sharing / installation link:** developer console → Distribution →
   enable Sharing, Jira as product → copy install link into
   `SUBMISSION.md` (replaces TODO).
5. **Seed dev site:** project TRIAGE, ~10 issues mixed states
   (ready / thin / duplicate pair / untouched 60d+ / Done) per script.
6. **Demo video <5 min** showing the app working in Jira, upload
   **public** to YouTube (channel Wahyu Np exists). Put link in SUBMISSION.md.
7. **Devpost submit** as whyroc: join hackathon, create project
   TriagePilot, paste description + install link + setup instructions
   + video + category/bonus selections from SUBMISSION.md.
   Verify status = submitted before 23 Dec 03:00 WIB.

## Rules verified 16 Dec 2026 (Devpost page)
- Forge app + ≥1 Atlassian product integration (Jira ✓)
- Installation link for judges + setup instructions
- Public YouTube demo video under 5 minutes
- Category + bonus prizes identified; tech-requirement explanation
- Indonesia eligible (excluded: Brazil, Quebec, Russia, Belarus, Crimea,
  Cuba, Iran, North Korea, Syria, Sudan, Myanmar + OFAC)
