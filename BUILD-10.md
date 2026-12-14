# President Sim: Build 10

This build covers Tom's Build 9 playtest feedback (14 Dec 2026).

## Market check
- **Democracy 4.** About 7h for the main game per HowLongToBeat. Steam rates it Very Positive (83% of 4,012 reviews). Complaints: repetitive, slow mid-game, overpriced DLC.
- **Reigns (iOS).** $2.99, rated 4.8 from 7.6K ratings, about 4h for the main game. Complaint: outcomes feel random.
- **Ultimate General: Civil War.** About 44h for the main game.
- **Modern Age 3 (mobile).** Free with ads and in-app purchases, 4.4 from 48K reviews. Complaint: updates chase monetization.
- **Modern Age 1 PRO.** Paid, 4.2. Complaint: currency upsells inside a paid game.
- **Power & Revolution.** Buggy, with yearly re-releases.
- **Takeaway.** A one-time unlock with no ads or currency avoids the most common complaints in this genre.
- **Prices are unchanged:** £1.99/$1.99 to unlock, £1.99 per scenario, £3.99 for the bundle.

## Changes
- **Bills.** There are now 180 (60 new, `src/engine/catalog10.ts`). They are deliberately uneven: security +14, economy +11, society +11, technology +9, business +8, energy +7.
- **Show of Force tab.** Nine postures: naval patrol, air patrols, troop deployment, joint exercises, missile test, cyber warning, targeted sanctions, arming partners and stand down. Each shows pros, cons, cost, cooldown and incident risk.
- **Relations fallout.**
  - Hostile (−40): trade falls and markets dip.
  - Ties cut (−70): embargo, inflation, energy spikes (Russia and the Middle East), and approval drops. China, Russia and North Korea back each other. Non-aligned nations sour.
  - An ally whose relations fall below 0 leaves the alliance.
- **How war starts.** At tension 80 a "brink" decision appears. At 90 or above, war can break out. 18 flashpoint events let rivals provoke you.
- **Losing a war.** Defeat is now an outcome: approval, allies, stocks, scandal, unity and capital all take a hit. Congress can cut off war funding. The War Room warns when defeat or a funding cutoff is close.
- **Pacific fix.** Losing the Pacific war keeps the blockade in place. Previously that was a loophole.
- **Debt Crisis.** Inflation eases once markets trust the dollar again, and containing the crisis earns a small approval lift.
- **Text overflow.** Rows wrap the way they will on the phone. Text scales with Dynamic Type up to 1.35×. Tab labels and stat labels are capped at 1.1×.
- **Screen check.** `scripts/qa-v10.cjs` checks every screen and pop-up at 320, 375 and 430 widths, at 100% and 135% text, mimicking the phone's text layout. Result: 0 issues, 0 console errors.

## Final tuning
- **Wars.** North Korea, China and Russia now have backers that wear down your position, and long wars add attrition. A reckless player loses or is forced into concessions in every scenario (base: concessions 100, withdrawal 23, defeat 17 per 100 runs). A careful hawk still holds, mostly with stalemates.
- **Debt Crisis.** Inflation relief and approval gains once markets trust the dollar again, +6 approval for containing the crisis. Smart play re-elected 35%, sloppy and reckless 0%.

## Numbers
Balance figures are in `scripts/balance-v10.ts` output; see the release report.
