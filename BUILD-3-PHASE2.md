# President Sim Build 3, Phase 2 (UI): 1.0.0 (3)

## What changed
- **New look.** The Presidential Daily Brief theme (src/ui/kit.tsx and theme.ts) is the default: an ivory background, white 4px cards, slate ink, crimson accents and brass highlights. A dark Oval Office theme is available in Settings. None of the old dark navy and gold styling is left. The title screen has a new daylight Capitol illustration and a stamp animation that plays in the first 2 seconds.
- **Top bar.** The President's name, the month and year (for example "Apr 2029") and "Year 1 Q2" are always visible. Below them is a scrolling strip of 13 KPI boxes. Tapping any box opens the Metric Inspector (getMetricDetail), which shows a history line, a dashed 6-month forecast, the trend, the top 3 drivers and related levers.
- **Tabs.** The five tabs are Desk, Government, America, Approval (replacing Press) and More.
- **Government: Budget.** 10 lever steppers with a live projection: 9 metric deltas, passage odds, expected House and Senate votes, and what it would take to pass. There are buttons to submit to Congress and to negotiate (6 moves, including a continuing resolution). A shutdown banner appears during a shutdown.
- **Government: Congress.** The 6 category chips, the 54-bill library, and a briefing sheet that has to be opened before a bill can be introduced. Active bills show a pipeline (Drafting, Committee, House, Senate, Desk). Overload and sweet-spot warnings appear, and you can sign or veto bills on your desk.
- **Government: Orders.** Same category chips. You inspect an order before signing it, see an overreach gauge, and can revoke orders that are in force.
- **Government: Situation Room.** Cyber, Stability and Intel KPI cards, plus a country list with relations, tension (war at 90) and intel status. Each country opens a desk with 7 diplomacy options and 4 covert ops, showing success, detection, intel required and the retaliation preview. A War Room with all 6 war levers and peace odds appears during a war. The Cabinet is kept as a fifth section.
- **Approval.** A breakdown by 6 voter groups, then 25 actions in 6 sections. Each action has a preview sheet showing impacts, effects on voter groups, backfire risk and cooldown. The Press Briefing still opens the existing Q&A.
- **Scenarios.** A store reachable from More, plus a picker on the Inauguration screen. The 3 packs and the bundle use localized StoreKit prices (prices() on the adapter, using ALL_PRODUCT_IDS). When a scenario is running, a mission banner and an action drawer appear.
- **Settings.** Theme, reduce motion, haptics (now respected), and a daily briefing reminder at a chosen hour. The reminder uses local notifications through a new local Expo module, modules/brief-native, which needs no push entitlement. Also: difficulty, restore purchases, reset save, rate us (SKStoreReviewController through the same module, with the automatic prompt from shouldPromptRating after a landmark bill or budget), the share legacy card (Share.share), in-app Privacy and Terms, and Contact Support (mailto plus copy email).
- **Instant feedback.** Every action shows a toast with the changes it caused (withDeltas). All tap targets are at least 44pt.
- **CI.** ios-release.yml has a new `scenario_preview` input, default false, which sets EXPO_PUBLIC_SCENARIO_PREVIEW. Use true only for TestFlight builds.

## QA
- tsc: 0 errors.
- vitest: 234/234 passing.
- iOS export: 2.87 MB Hermes bundle.
- `expo prebuild --platform ios --clean --no-install` succeeds.
- 24 screenshots at 390×844 are in qa-v3/, produced by scripts/qa-v3.cjs.
