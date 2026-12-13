# President Sim 1.0.0 (6): conversion journey, reminders and release polish

## Free to Full Game journey (modeled on Catholic Prayer Life's UpgradePrompt)
- New pure engine module `src/engine/conversion.ts` (persisted in AsyncStorage key `potus-upgrade-prompt`).
- Value prompt (`UpgradePrompt` in `src/ui/screens/meta.tsx`) appears at peak moments for free players only:
  first law signed, first budget passed, first full year in office, the last 3 free months before the Midterms, or after 3 locked taps.
- Leads with Career Climb, the full 8-year presidency + successor dynasty, and Crisis Mode (Hardcore). One-tap "Unlock Full Game · price", "See everything included" (full paywall), and "Not now".
- Anti-spam caps: each milestone at most once; at most one prompt per session; none in a session where the paywall was already seen; never twice on one calendar day; day 1, day 3, day 7 (day 1 = first day shown), then at most weekly. Zero prompts once `fullunlock` is owned (locked taps are not even counted for owners). Shown only when no sheet, event or overlay is open, ~0.9 s after the moment settles.
- Locked taps (Hardcore, Career Climb) always open the paywall with the reason as its subtitle (the old toast covered the Buy button). A locked scenario now opens a Scenario preview (blurb, features, price, BEST VALUE bundle, Restore, Not now, legal links) instead of jumping straight into the App Store sheet.
- Paywall gains an "Optional add-on missions" card: the 3 scenario packs with prices and a BEST VALUE bundle row, clearly sold separately from the Full Game. Restore Purchases, Privacy Policy, Terms of Use and Apple EULA on every paywall (Guideline 3.1.2); the More › Scenario packs page now also carries the legal links.

## Reminders (modules/brief-native, local only)
- One-time "Daily Oval Office Briefing" offer card on the Desk after the 3rd month (Turn on reminder / No thanks). iOS permission is only requested when the player turns it on (here or in Settings). Settings copy explains this.
- Reminder text refreshes with the latest game state each time the app goes to the background. Copy is game news only (desk items, shutdown, war, budget deadline "October 1", election countdown), never a purchase pitch (Guideline 4.5.4).
- Times read "7 p.m." throughout.

## Pricing and IAP
- Product IDs unchanged: fullunlock, scenario.greenland, scenario.debtcrisis, scenario.pacificflashpoint, scenarios.bundle.
- Every card reads live StoreKit prices; fallback (web previews only) is single-currency USD: packs $1.99, bundle $4.99 (cheaper than 3 × $1.99). The Full Game never shows a guessed price: without StoreKit it says the App Store shows the price before you confirm.
- `EXPO_PUBLIC_SCENARIO_PREVIEW` goes through `E.scenarioPreviewFrom()`: only the exact string "true" unlocks; unset/anything else = locked. CI input `scenario_preview` defaults to false.
- Research (13 Dec 2026): closest competitor *Prime Minister UK Politics Sim* (4.6★) is free with a one-time £6.99 Full Game plus a $8.99 Fiction Pack add-on; *Republic: Democracy Simulator* is paid-free with no IAP; *President: Political Simulator* uses $0.99–$14.99 consumables and ads. 2026 guidance: value-moment paywalls convert ~3x better than timed ones. Recommendation: Full Game at the $6.99 / £6.99 tier (parity with the category leader for a deeper game), packs $1.99, bundle $4.99. The live App Store Connect price was not checked from here; App Maker should confirm the tier there.

## American English
- `scripts/americanize.py` converted user-visible British spellings (defense, labor, center, theater, program, -ize/-ization, -or words, canceled, traveler…) across all content, leaving identifiers, event IDs and data keys untouched (content audit: 1,363 events, 0 broken, 0 duplicates). "Randomise" button is now "Randomize".

## QA
- `tests/build6.test.ts` (22 tests): milestones, day 1/3/7/weekly cadence, 60-day simulation, per-session cap, paid-user suppression, state sanitizing, reminder offer and copy, IAP IDs, StoreKit prices and fallbacks, preview default, legal links, build number, zero-overflow report.
- Visual QA: `scripts/qa-v6.cjs` (port 8794) walks fresh install → title → setup → locked Hardcore tap → paywall → locked scenario preview → first months → reminder offer → budget → bill → More → Settings, plus a second fresh session that plays a full year to trigger exactly one value prompt and confirms no second prompt that session. 390×844 and 375×667: 32 screenshots, 0 overflow, 0 console errors.

> Update 13 Dec 2026: Tom set the Full Game at £1.99 / $1.99, each scenario at £1.99 / $1.99 and the bundle at £3.99 / $3.99, with no launch price. Older price recommendations in this file are superseded.
