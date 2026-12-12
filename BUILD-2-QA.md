# Build 2 QA (12 Dec 2026)

- `npx tsc --noEmit`: 0 errors
- `npx vitest run`: 185/185 tests pass across 5 files, including the new `tests/presidency.test.ts`. It covers Day 1 as President, name, address, party, home state, background, VP, the Desk loop, State of the Union, Press Briefing, Cabinet/Congress/Budget/Orders, Midterms (2030), a 538-vote re-election (2032), save/load, the 24-month free intro with buy/restore, and a 36-run multi-term autoplay matrix (3 parties x 3 difficulties x 4 seeds, 120 months each) with 0 crashes and only finite stats.
- `npx tsx scripts/audit-content.ts`: 1,363 events (1,360 library + 3 presidency set pieces), 55 crises, 50 chains, 64 bills, 22 EOs, 0 schema errors, duplicates, broken links or unreachable stages
- `npx expo export --platform ios`: exit 0, 2.63 MB Hermes bundle
- `npx expo prebuild --platform ios --clean --no-install`: clean. CFBundleVersion 2, iCloud KVS entitlement, PrivacyInfo.xcprivacy, `use_expo_modules!` (ICloudKVStoreModule) and react-native-iap autolinking
- Visual QA: `node scripts/qa-v2.cjs qa-v2` (Expo web export, headless Chrome at 390x844 @2x). It produced 21 screenshots in `qa-v2/`, and every one was inspected. Fixes made during QA:
  - Congress HUD tile was clipped, so the value is now "222 / 51" and the font scales down
  - Achievement banner covered the HUD, so it moved above the action bar and is shorter
  - Government segments overflowed off-screen, so they are now a fixed 5-way segmented control
  - Map/List toggle had low contrast on the dark theme
  - Result labels were truncated, so the labels are shorter
  - Day 1 desk had only 1 item, so it now has 3
  - Cabinet names could repeat, so every name is now unique
  - New Presidents now start with narrow coattail majorities (except in Crisis Mode)
  - Midterm swings were extreme (-77 seats), so they are now capped at historical bounds
  - Midterm wording was wrong when the House was never held
  - The live midterm count now has a progress line
