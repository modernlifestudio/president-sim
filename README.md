# President Sim (Build 2): you are the President of the United States

Build 2 (1.0.0, buildNumber 2) starts you on Inauguration Day in the Oval Office with full presidential customisation, a Prime Minister-style Desk/Government/America/Press/More UI, Press Briefings, State of the Union, and Election Nights. See PM-ANALYSIS.md and BUILD-2-QA.md.

## Original design notes

Original, offline, turn-based American political career and presidency simulator. Expo 52 / React Native 0.76 / TypeScript / Vitest. One turn = one month.

## Architecture
- `src/engine/` — pure TypeScript simulation, no React: `rng.ts` (seeded mulberry32 PRNG stored in the save, so campaigns reproduce exactly), `economy.ts` (22 metrics, budget levers, independent Fed), `congress.ts` (535 members, committee, roll calls, filibuster, reconciliation, vetoes and overrides, lobbying, amendments, seat elections), `elections.ts` (state polling, Electoral College with ME/NE split and 12th-Amendment tie rule), `people.ts` (20-role cabinet, characters with memory), `core.ts` (scenarios, modes, turn loop, courts, impeachment, shutdowns, 22nd Amendment, primaries, objectives, legacy), `save.ts` (checksummed save/export/import, 4 slots), `autoplay.ts` (headless policy for playtests).
- `src/content/` — event, crisis, chain, bill and executive-order library plus validating loader.
- `src/ui/` + `App.tsx` — mobile-first UI: White House (dashboard, objectives, inbox), Economy and Budget, Congress and Bills, Cabinet and Court, Elections (interactive tile-grid SVG map of 50 states + DC), Foreign Affairs, Career and Saves. Light and dark themes, 44pt touch targets.

## What is in Phase 1
- 7 starting scenarios, 8 modes, 3 difficulties; Democratic, Republican, Independent, Third-party and Custom parties; 16 issue axes; party factions and 8 voter coalitions.
- 51 jurisdictions with 2020-census EVs (538 total), 435 House + 100 Senate members generated from state and district lean.
- 20 cabinet roles, 9 justices, journalists, donors, rivals and 12 foreign leaders, all with memory.
- 12 foreign actors, summits (UN, G7, NATO, G20), sanctions, trade deals, aid.
- Content: 1,360 unique hand-written events (459 inbox, 603 decision, 166 crisis stages across 55 multi-stage national crises, 132 chain stages across 50 branching story chains), 64 bill templates, 22 executive orders, 2,739 decision options. Covers the White House and Cabinet, House and Senate careers, Governor careers, primary and general election campaigns, foreign policy, trade, defence, the economy, the Supreme Court and constitutional milestones, and tech, energy, media and culture.
- Free introductory year gate in the UI; one-time unlock purchase flow is Phase 2.

## Verification (12 Dec 2026)
See the VERIFY section at the bottom.

## Commands
`npm test` · `npx tsc --noEmit` · `npx tsx scripts/playtest.ts` · `npx tsx scripts/audit-content.ts` · `npx expo export --platform ios`

## Honest limits
Simplified models tuned for play, not forecasting. Native StoreKit (react-native-iap) and iCloud Key-Value sync (modules/icloud-kvstore) are wired; the iOS release workflow is in .github/workflows/ios-release.yml. Not yet on GitHub or TestFlight. See ROADMAP.md.
## VERIFY (gate runs, 12 Dec 2026)
- `npx tsc --noEmit`: 0 errors
- `npx vitest run`: 73/73 tests pass (economy, independent Fed, 538 EV math incl. ME/NE split and tie, roll calls, filibuster/reconciliation, veto override thresholds, 22nd Amendment, courts, character memory, save/load/export/import, determinism, all 7 scenarios, banned-terms text scan)
- scripts/playtest.ts: 168 runs (7 scenarios x 3 difficulties x 8 seeds, up to 16 years), 0 crashes, 0 non-finite values, avg legacy Accessible 149.3 > Standard 126.8 > Hardcore 96.5, election win rate 55.1% overall (Accessible 71.1% / Standard 49.1% / Hardcore 26.3%), avg inflation ~2.6%, unemployment ~4.2% (PLAYTEST-RESULTS.md)
- scripts/audit-content.ts: 1,360 events, 55 crises, 50 chains, 64 bills, 22 EOs, 0 schema errors, 0 duplicate IDs, 0 duplicate titles, 0 broken links, 0 unreachable stages (CONTENT-AUDIT.md)
- `npx expo export --platform ios`: exit 0, 693 modules, 1.99 MB Hermes bundle
