# Build 9: budget rebalance and full balance pass

Tom's feedback on Build 8: "still too easy to pass a budget". Measured with scripts/balance-v9.ts (fiscal-year seasons from January to the Oct 1 deadline, 60 seeds each; full-term runs with 30 to 40 seeds).

## Why it was trivial in Build 8
- Unlimited resubmits in the same month at 1 capital each, so every strategy passed 100% of seasons, even status-quo spam in a hostile Congress.
- The status quo needed no action (62% single-vote odds).
- Discretionary cuts were free (a thrift bonus with no penalty).
- A failed vote cost only 1 point of Hill relations.

## What changed
- **Whip count:** four voting blocs each fiscal year: fiscal hawks (a deficit cut), your party's wing (Progressive Caucus, Conservative caucus or centrist coalition), the security bloc (defense) and swing-district members (infrastructure). A met demand adds half the bloc's weight and an ignored one subtracts it, so each bloc swings the odds by 8 to 12 points. Hawks oppose harder the more a plan adds to the deficit. The budget screen shows a Whip count card.
- **Scenario links:**
  - Debt Crisis: hawks want $150bn and their weight is 18; deficit penalties are doubled.
  - Pacific Flashpoint: the security bloc wants defense +$40bn and cyber and intel +$10bn; its weight is 14.
  - Greenland: swing-district members want +$25bn for Arctic ports; a purchase offer raises the hawks' demand.
- **Lower base:** the baseline is friendly 52, split 44 and hostile 37 (was 60, 54 and 48). The approval, unity and Hill relations link is wider (−9 to +5). Accessible gets +5; hardcore gets 0 on the budget base, so it stays playable.
- **Negotiation cap** is +18% (was +24%).
- **Discretionary cuts** to infrastructure, education and energy now count as cuts.
- **Floor votes:**
  - One vote a month.
  - Resubmitting costs 2, then 3, then 4 capital (1 during a shutdown).
  - After 3 defeats, leaders close the floor until Oct 1.
- **Defeat costs:**
  - Approval −1, unity −1 and Hill relations −2.
  - +7 vote fatigue, which fades by 1 a month and clears when a budget passes.
  - Standing deals are halved.
- **Shutdown pressure** on Congress grows each month (+6, rising by 3 a month up to +18), so shutdowns end.
- **Autopilot** drafts the best whip-count budget (draftMeetingDemands). In Greenland it no longer flips between the purchase and referendum paths.

## Budget seasons (standard difficulty), Build 8 → Build 9
Season pass / first-vote pass.

| Congress | Strategy | Build 8 | Build 9 |
|---|---|---|---|
| Friendly | Status-quo spam | 100% / 65% | 62% / 35% |
| Friendly | Reckless + every move | 100% / 73% | 83% / 62% (13 capital) |
| Friendly | Discretionary-cut hack | 100% / 62% | 48% / 25% |
| Friendly | Sloppy | 87% / 55% | 62% / 30% |
| Friendly | Smart (modest + 2 moves) | 100% / 78% | 83% / 63% |
| Friendly | Smart+ (meets demands) | – | 88% / 72% |
| Split | Status-quo spam | 100% / 55% | 52% / 28% |
| Split | Reckless | 100% / 68% | 80% / 52% |
| Split | Discretionary-cut hack | 100% / 58% | 42% / 23% |
| Split | Sloppy | 83% / 45% | 48% / 23% |
| Split | Smart | 100% / 73% | 75% / 57% |
| Split | Smart+ | – | 83% / 67% |
| Hostile | Status-quo spam | 100% / 52% | 42% / 22% |
| Hostile | Reckless | 100% / 63% | 65% / 45% |
| Hostile | Discretionary-cut hack | 100% / 53% | 27% / 13% |
| Hostile | Sloppy | 78% / 42% | 25% / 17% |
| Hostile | Smart | 100% / 68% | 62% / 48% |
| Hostile | Smart+ | – | 80% / 62% |

**Target:** passive play passes roughly 25–60% of seasons. Good play passes 80–90%, and the whip count adds about 8–10 points on top. A smart player in a hostile Congress passes about 60–80%. Shutdowns are a real risk but do not lock you out. The idea is that every budget is a choice about which blocs to buy, not a formality.

**Scenario budget seasons (split Congress)**, Build 8 → Build 9:

| Scenario | Status quo | Smart | Smart+ |
|---|---|---|---|
| Greenland | 100% → 38% | 100% → 68% | – → 85% |
| Debt Crisis | 100% → 38% | 83% → 48% | – → 70% |
| Pacific Flashpoint | 100% → 48% | 100% → 68% | – → 95% |

## Full game: first-term re-election, Build 8 → Build 9

| Difficulty | Sloppy | Autopilot | Smart |
|---|---|---|---|
| Accessible | 68 → 53% | 75 → 85% | 90 → 90% |
| Standard | 30 → 18% | 53 → 53% | 80 → 68% |
| Hardcore | 15 → 10% | 33 → 15% | 48 → 38% |

Budget funded by Oct 1 (including continuing resolutions), standard difficulty: 93–100% → 56–89%. Shutdown months per term, standard difficulty: 0–0.3 → 1.2–2.9.

## Scenarios (standard difficulty, 30 runs)

| Scenario | Build 8 | Build 9 |
|---|---|---|
| Greenland, autopilot | referendum 100% | purchase 83%, referendum 13% |
| Greenland, scenario-focused play | purchase 97% by month 3 | purchase 83% by about month 8 |
| Debt Crisis | "The dollar is safe" was impossible (0% for every strategy); runs ended "Crisis contained" at month 36 | Focused play saves the dollar 53% of the time; autopilot 13%; default 10–30% |
| Pacific Flashpoint, focused play | broken by month 6 | 100% by month 13 (incidents add risk) |
| Pacific Flashpoint, smart | blockade holds 23% | blockade holds 40% |

### Outlier fixes
- **Debt Crisis win path:** the goal was inflation under 3.5%, which was never reached. It is now inflation under 5.5% with the deficit under $3T and confidence above 70 for 3 months. Winning gives approval +4.
- **Greenland talks:**
  - Each round of talks is worth +14 progress, and an offer needs 50 progress.
  - Offer odds are lower.
  - Two rejected offers end purchase talks for good.
  - The cost to Denmark relations per round of talks is −2.
- **Pacific:**
  - The backchannel is worth −6 tension and rallying allies +7 cohesion.
  - There is a 10% chance of an incident each month (+8 tension).
- **Known outlier (not changed):** re-election during the Debt Crisis stays low (10–13%; it was 3–13% in Build 8). It is the hard pack by design. Tom can decide.
