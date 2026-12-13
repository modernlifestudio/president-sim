# President Sim 1.0.0 (5): Build 5 balance, orders and overflow polish

- Budget: baselines friendly 60 / split 54 / hostile 48 (+ approval/unity/Hill climate capped at +4), so a status-quo budget shows ~62 / ~56 / ~50% and a normal start lands at 56-62%. Sharper pushback on deficits, tax rises, cuts and big swings; deficit reduction earns up to +5. Negotiation moves +5% to +11% each (half on reuse, max twice), cap +24% (was +40%), higher capital costs (2 for Committee Concessions, District Riders, Veto Threat).
- Executive Orders: 72 (12 per category), 40 new in src/engine/catalog5.ts.
- Election Office: groundwork polling capped at +1.6 pts with diminishing momentum when stacked, momentum decays faster, field-office state bonus cut from 0.25 to 0.04 per office per month, campaign-season boost 1.25x (was 1.5x), action costs raised. New opposition counter-campaign (final 12 months) and incumbent fatigue (years 3-4) headwinds shown in the Election Office. Approval above 54% now adds less to the national margin (a ceiling from a polarized electorate).
- Capital/Funds: capital ~3.1-3.4/mo (was ~4.1), funds ~1.7/mo (was ~2.4); fundraisers trimmed.
- Independents: ordinary centrist bills are now passable (median bill odds 21% and rising for centrist bills, was 1%).
- UI overflow: segment and category chips wrap instead of running off the screen; the KPI strip shows exactly four boxes at any width; the Capital/Funds strip wraps on iPhone SE; bill briefing shows net "Costs/Saves $Xbn/yr".
- Balance harness: tests/balanceHarness.ts, scripts/balance-v5.ts. Visual QA: scripts/qa-v5.cjs (port 8785) into qa-v5/ (390x844 and 375x667, DOM overflow report in qa-v5/overflow-report.json).
