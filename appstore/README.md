# President Sim 1.0.0 (8) — App Store package

Prepared 13 Dec 2026 (UK time). Nothing here has been entered in App Store Connect or submitted.

## Files
- metadata.json — name, subtitle, keywords, promo text, description, What's New, categories, URLs (limits checked in verification.json: all PASS, 0 uses of the banned word, 0 British spellings)
- iap-specs.json — the 5 in-app purchases
- review-notes.md, age-rating.md, app-privacy.md, featuring-nomination.md
- privacy-policy-draft.md and privacy-page/index.html — published 13 Dec 2026 at https://modernlife.studio/president-sim-privacy-policy/
- screenshots-6.9/ (1320×2868) and screenshots-6.5/ (1284×2778): 7 each, real gameplay from the Build 7 web export, captions 2–4 words
- app-preview/president-sim-preview-886x1920.mp4 — 25.8 s, H.264 30 fps, silent stereo AAC, captured gameplay, end card discloses in-app purchases, no prices
- raw-69/, raw-65/ — uncaptioned captures. Scripts: scripts/capture-appstore.cjs, scripts/compose-screenshots.py, scripts/record-preview.cjs

## Metadata (en-US; paste the same into en-GB)
- Name: President Sim: US Politics (26/30)
- Subtitle: Election Campaign & Congress (28/30)
- Keywords: simulator,political,white,house,potus,270,electoral,map,vote,senate,governor,oval,america,usa,veto (98/100)
- Promo: see metadata.json (156/170)
- Categories: Games > Simulation, then Games > Strategy

## In-app purchases (all Non-Consumable, Family Sharing on)
| Product ID | Reference name | Display name | Description (≤55) | US | UK |
|---|---|---|---|---|---|
| com.modernlifestudio.presidentsim.fullunlock | Full Game Unlock | Full Game | Full term, re-election, Career Climb and Hardcore | $1.99 | £1.99 |
| com.modernlifestudio.presidentsim.scenario.greenland | Scenario - Operation Arctic Dawn | Operation Arctic Dawn | Scenario: win Greenland by treaty or referendum | $0.99 | £0.99 |
| com.modernlifestudio.presidentsim.scenario.debtcrisis | Scenario - Dollar on the Brink | Dollar on the Brink | Scenario: defend the dollar after a failed auction | $0.99 | £0.99 |
| com.modernlifestudio.presidentsim.scenario.pacificflashpoint | Scenario - Red Horizon | Red Horizon | Scenario: break a Pacific blockade, hold your allies | $0.99 | £0.99 |
| com.modernlifestudio.presidentsim.scenarios.bundle | Scenario Bundle - All Three | All Three Scenarios | Arctic Dawn, Dollar on the Brink and Red Horizon | $1.99 | £1.99 |

Full Game price set by Tom on 13 Dec 2026: $1.99/£1.99. Scenario prices set by Tom on 28 Dec 2026: each scenario $0.99/£0.99, bundle $1.99/£1.99. No 14-day launch price.

## Submission audit (App Review Guidelines)
| Area | Result |
|---|---|
| 2.3 Metadata accuracy | Copy rewritten to match Build 7 (24 free months, Hardcore Crisis Mode, packs play to their ending). Counts checked in code: 13 indicators, 10 levers, 41 achievements, 20 cabinet roles, 1,363 events / 55 crises / 50 chains (content audit), 120-bill library (on screen), 7 diplomacy / 4 covert / 6 war levers. The 72-orders figure comes from the Build 5 commit. |
| 5.1.1 Privacy manifest | PASS (verified by local prebuild). Privacy policy URL fixed in Build 8: the app now links to https://modernlife.studio/president-sim-privacy-policy/ (live, HTTP 200). |
| Export compliance | ITSAppUsesNonExemptEncryption = false, confirmed in prebuilt Info.plist. Answer "No" to non-exempt encryption. |
| 3.1.1 Restore | Restore on title, paywall, scenario preview, scenario store. |
| 3.1.1 IAP value | FIXED: a scenario pack bought without the Full Game used to be cut off at month 24. It now plays to its ending, up to month 48. |
| 3.1.2 links | Privacy, Terms, Apple EULA on every purchase screen. FIXED: the rate-us fallback link had an empty App Store ID. |
| iPad (supportsTablet) | FIXED: the layout stretched full width on iPad. It's now a centered 560 pt column. All 4 iPad orientations kept for multitasking; iPhone locked to portrait. Checked at 820×1180. |
| 4.5.4 notifications | Permission asked only after an opt-in tap (month 3 offer or Settings). Reminders are game news only. |
| 1.1 / 5.2 real people | No real living politicians in names or content. FIXED: removed the surname "Vance" from the random name pool so no generated official shares the current Vice President's surname. Real parties and countries are used only as the setting. Recommend excluding mainland China (Taiwan/China conflict content and game licence rules). |
| American English | FIXED "1 October" → "October 1" (2 UI strings) and "Purchase cancelled" → "canceled". |

## Still to do in App Store Connect (needs Tom's go-ahead)
1. Privacy policy is published. Set the ASC Privacy Policy URL to https://modernlife.studio/president-sim-privacy-policy/.
2. Create the 4 scenario/bundle IAPs, confirm the Full Game IAP, set prices, add review screenshots, attach all 5 to version 1.0.
3. Paste metadata, categories, age rating, App Privacy ("Data Not Collected"), review notes, screenshots and preview. Set the primary language to English (U.S.) if allowed.
4. Turn on iCloud (key-value storage) for the App ID if it isn't already, so the entitlement signs.
5. Availability: all territories except mainland China.
6. Featuring nomination at least 3 weeks before release.
7. Test Build 8 (includes the new privacy link) on a real iPhone (sandbox purchase + restore), then submit.

## Caveats
Screenshots and the preview come from the React Native web export in Chrome at iPhone sizes, not from the iOS simulator. The UI is the same, but fonts render slightly differently. If Apple pushes back, recapture on a device or simulator. The app icon still needs the redraw from the ASO pack (section 6).

