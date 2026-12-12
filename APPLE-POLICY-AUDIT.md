# Apple App Store Review Guidelines: compliance audit

President of the United States: The Ultimate Political Simulator. Audited 12 Dec 2026 against the current guidelines.
Status key: PASS = met in the code · ACTION = must be done before submission (outside this repo's JS code)

## 3.1.1 In-App Purchase
- PASS: Full Unlock is one non-consumable product, `com.modernlifestudio.presidentsim.fullunlock`, bought only through the StoreKit bridge (`src/ui/purchases.ts`). There are no external payment links, web checkouts or other payment methods anywhere in the app (grep found no paypal, stripe or website purchase text).
- PASS: The paywall shows the StoreKit-localised price when the store returns one. Otherwise it says "The App Store shows the price before you confirm." It also says: non-consumable, not a subscription, no recurring charges, charged to your Apple ID at confirmation. It links to the Privacy Policy, the Terms of Use and Apple's standard EULA.
- PASS: A visible **Restore Purchases** button appears on the paywall, on the main menu, and in Career > Full Game (the settings area).
- PASS: If StoreKit is unavailable (simulator, Expo Go, offline), the buttons report "App Store not available" and the free game carries on. Nothing crashes.
- PASS: The free tier is a real playable game: the opening chapters of the Grand Campaign, up to 12 in-game years including a first presidential term, on Accessible and Standard difficulty. It is not a demo or a trial timer.
- PASS: Native StoreKit is wired through `react-native-iap` 12.16.4 (the same library and version as the Pontifex TestFlight builds). `src/ui/purchases.ts` loads it only when its native module is linked; `src/ui/nativeBridges.ts` handles connect, localized price, purchase (transaction finished manually, cancel mapped to "Purchase cancelled") and Restore via `getAvailablePurchases`, covered by unit tests.
- ACTION: Create the non-consumable IAP `com.modernlifestudio.presidentsim.fullunlock` in App Store Connect, attach it to the version, and include a review screenshot.

## 5.1.1 Privacy and 5.1.2, Required Reason APIs
- PASS: `app.json > ios.privacyManifests` sets `NSPrivacyTracking: false`, `NSPrivacyTrackingDomains: []` and `NSPrivacyCollectedDataTypes: []`. It declares the Accessed API types `UserDefaults` (CA92.1), `FileTimestamp` (C617.1, 0A2A.1, 3B52.1), `SystemBootTime` (35F9.1) and `DiskSpace` (E174.1, 85F4.1), matching the Pontifex manifest that passed TestFlight processing.
- PASS: `ios.infoPlist.ITSAppUsesNonExemptEncryption: false`.
- PASS: In-app links to the Privacy Policy (https://modernlife.studio/privacy-policy/) and Terms of Use (https://modernlife.studio/terms/), both returning HTTP 200 on 12 Dec 2026. They appear on the main menu, the paywall, and Career > About.
- PASS: No accounts, analytics, ads, tracking or network calls beyond Apple's StoreKit and iCloud.
- ACTION: The App Privacy questionnaire in App Store Connect should say "Data Not Collected". Also check that the privacy policy page mentions this app or covers apps generally.

## 2.1 App Completeness / 4.0 Design
- PASS: Zero placeholder, TODO, lorem or "coming soon" text in App.tsx, src, app.json or the metadata (grep-verified).
- PASS: No dead buttons. Every control gives a result or a clear message, for example "You cannot file for that race right now…". The State tab only appears while you are a Governor.
- PASS: The layout uses `SafeAreaView`. The primary CTA (Open Briefing (n), then Advance Month) now sits in normal layout flow in a footer, not absolutely positioned, so it cannot be clipped by the home indicator or overlap content. ScrollViews have bottom padding. Every touch target is at least 44 pt. The KPI cards use `adjustsFontSizeToFit` for small iPhones. The header is limited to one line.
- PASS: No raw emoji in the interface chrome. Lock, check, medal, alert, star and dot icons are vector SVG (`src/ui/Icon.tsx`).
- PASS: A fictional-simulation disclaimer appears on the main menu and in About: not affiliated with or endorsed by the US Government, any party, candidate or official, and not advice.
- PASS: The banned-wording grep over the interface, content, docs and metadata found nothing.
- ACTION: Before submission, check on a physical small iPhone (SE) and a large one (Pro Max) in TestFlight.

## 2.23 / iCloud
- PASS: Only user-generated data is synced: save slots 1 to 3, the achievements list and the Full Unlock flag (`src/engine/cloudSync.ts`). The autosave stays on the device.
- PASS: The 1 MB iCloud Key-Value limit is respected with a 900 KB budget. The most recent saves sync first, and any that don't fit stay on the device and are reported as such. This is covered by a unit test.
- PASS: Merging works as follows: save slots use timestamped last-write-wins, achievements are merged as a union keeping the earliest time, and the unlock flag can be granted by sync but never removed. StoreKit restore remains the source of truth.
- PASS: Offline, signed out of iCloud, in the simulator or in tests, sync does nothing safely with a clear status line. Errors are caught and saves stay local.
- PASS: The entitlement `com.apple.developer.ubiquity-kvstore-identifier = $(TeamIdentifierPrefix)$(CFBundleIdentifier)` is set in `app.json`.
- PASS: Native iCloud sync is wired through the local Expo module `modules/icloud-kvstore` (Swift `ICloudKVStoreModule` over `NSUbiquitousKeyValueStore`, autolinked by Expo, same pattern as Pontifex). Sync runs on launch, when the app returns to the foreground, when it goes to the background, after saving and after a purchase, plus a manual **Sync now** button.
- ACTION: Turn on the iCloud capability (Key-value storage) for the App ID `com.modernlifestudio.presidentsim` and use an App Store profile that includes it.

## Other checks
- 1.1 Objectionable content: political satire with fictional characters, no real living politicians as playable characters, and no defamation. Age rating: 12+ (infrequent mild mature themes).
- 3.1.2: no subscriptions. 3.2.2: no incentivised reviews and no artificial streak or energy timers.
- 4.2 Minimum functionality: full offline simulation, 505 events, 64 bills and 22 executive orders.

## Verification (12 Dec 2026)
See the latest commit message for the current gate results (tsc, vitest, content audit, expo export, expo prebuild).
