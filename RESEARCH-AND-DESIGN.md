# Research and Design Reference

This document separates **established sources** (constitutional text, institutional rules, published research) from **design hypotheses** (our modelling choices, to be tested with players). Numbers in the simulation are simplified and tuned for play; they are not forecasts.

## 1. Constitutional and institutional rules (established)
| Rule | Source | In game |
|---|---|---|
| 435 House seats apportioned by census; 2 senators per state | US Constitution Art. I; Apportionment Act 1929 | 435 + 100 members generated from 2020-census apportionment |
| Electoral College = House + Senate + 3 for DC = 538; 270 wins | Art. II; 12th and 23rd Amendments | `countElectoralCollege`, tested |
| 269-269 tie goes to the House, one vote per state delegation | 12th Amendment | contingent election in `simulateGeneral` |
| Maine and Nebraska allocate by congressional district | State law (ME 1969, NE 1991) | optional split, tested |
| Veto override needs two-thirds of both chambers | Art. I, Sec. 7 | 290 House / 67 Senate |
| Cloture needs 60 votes (Senate Rule XXII) | Senate rules | filibuster on by default, can be abolished |
| Budget reconciliation bypasses the filibuster | Congressional Budget Act 1974 | `reconciliation` bills skip cloture |
| President elected at most twice; at most once if served >2 years of another's term | 22nd Amendment | `canSeekReelection` |
| Impeachment by House majority; removal by two-thirds of the Senate | Art. I, Secs. 2-3 | `impeachmentCheck` |
| Cabinet secretaries and justices need Senate confirmation | Art. II, Sec. 2 | confirmation roll calls |
| Appropriations lapse causes a shutdown | Antideficiency Act | annual Sept appropriations vote |
| Federal Reserve sets rates independently | Federal Reserve Act | rates follow a Taylor-style rule; player cannot set them |

## 2. Economics (established ideas, simplified)
- **Taylor rule** (Taylor 1993): policy rate responds to inflation and the output/employment gap. Used for the Fed reaction function, moving at most 25bp a month.
- **Okun's law**: unemployment falls when growth beats potential (about 1.9%). Used in the unemployment update.
- **Expectations-augmented Phillips curve**: inflation = expected inflation + slack + supply shocks (energy, tariffs).
- **Fiscal multipliers** are positive but below 2 and smaller near full employment (CBO, IMF surveys). Modelled as a capped fiscal impulse.
- **Laffer effects**: revenue rises with rates over normal ranges, with diminishing returns. Revenue functions dampen at higher rates.
- **Debt and yields**: higher debt-to-GDP is associated with a modest term premium; ratings agencies downgrade at high debt. Modelled with a risk premium and rating steps.
- Baseline calibrated loosely to CBO-scale figures (revenue about 17% of GDP, deficit about 6% of GDP, debt held by public about 100% of GDP).
**Design hypothesis:** the exact coefficients are tuned so that a five-year term shows visible but not chaotic cause and effect.

## 3. Elections and voting (established ideas)
- **Partisan lean** (Cook PVI-style) plus a uniform national swing explains most state-level variation in modern US elections.
- **Fundamentals models** (Abramowitz "Time for Change", Hibbs "Bread and Peace"): approval and economy predict national outcomes. Used in `nationalEnvironment`.
- **Midterm penalty** for the President's party is a long-run regularity. Modelled as a swing against the President's party.
- **Spatial voting / ideal points** (DW-NOMINATE, Poole and Rosenthal): legislators vote according to distance from the bill. Each member has an ideal point plus loyalty, district lean and memory.
**Design hypothesis:** state-level campaign spending has a small, decaying effect (consistent with research finding small persuasion effects of ads).

## 4. Behavioural science and ethical retention
| Principle | Status | How it appears |
|---|---|---|
| Self-Determination Theory: autonomy, competence, relatedness (Deci and Ryan) | Established | meaningful choices with explained trade-offs; plain-English indicators; characters who remember you |
| Flow (Csikszentmihalyi) | Established | three difficulty tiers; clear monthly turn rhythm |
| Narrative transportation (Green and Brock) | Established | multi-turn crises and branching chains |
| Goal gradient (Hull; Kivetz et al.) | Established | short / medium / long objectives with visible progress |
| Curiosity gaps | Established, use ethically | delayed chain consequences, not loot boxes |
| No streaks, no punishing loss of progress, no ads, no manipulative paywalls | Product rule | enforced by tests; one-time Full Game unlock after a free year |
**Design hypothesis:** five-minute sessions (one or two months of game time) are satisfying because each turn resolves at least one decision.

## 5. Competitive analysis
| Game | Strengths | Gaps we target |
|---|---|---|
| *Prime Minister UK Politics Sim* | Offline, 650-seat parliament, 152 indicators, three difficulties, remembered choices | UK only; no Electoral College, separation of powers, courts or federalism |
| *The Political Process* (PC) | Deep US campaign and legislative sandbox | Desktop only, steep learning curve, dated UI |
| *270 / Two Seventy* (mobile) | Fast election-map strategy | Campaign only; no governing, economy or Congress |
| *Suzerain* | Superb narrative, ministers with personality | Fictional country, linear story, limited replay sim depth |
| *The President Simulator*, *President: Political Simulator* (App Store) | Big event libraries, presidency focus | Mostly event cards; thin legislative and economic modelling |
**Positioning:** the only mobile title combining a full career path, a vote-by-vote Congress, an independent Fed economy, courts, federalism and a 538-vote map, offline and ad-free.
