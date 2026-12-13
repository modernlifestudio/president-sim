# President Sim 1.0.0 (4): Build 4 playtest upgrades

- Capital & Funds: itemized monthly income (capitalIncome/fundsIncome) shown in an Approval-tab "How Capital & Funds grow" strip with +X/mo, an expandable "How it works", and -CAP/-$ cost and +CAP/+$ gain badges on every action. New earners: Congressional Picnic, Bipartisan Leadership Breakfast, Business Council Dinner, Rose Garden (+1 capital). Laws signed +2 capital, budget passed +2 capital.
- Budget: calibrated passage model. Baseline by Congress control (friendly 72, split 63, hostile 55; accessible +1, hardcore -3) plus approval/unity/Hill climate (±6) minus itemized penalties (deficit, tax rises, cuts, defense cuts, big swings). A "Why X%" breakdown is shown. 7 negotiation moves each preview +8% to +18% with an explicit trade-off (half on the second use, max twice, deals stack up to +40%), plus the continuing resolution.
- Congress: hard cap of 4 active bills with an Active Docket X / 4 meter, "Docket Full (4/4)" CTA, and Withdraw to free a slot. Filling the 4th slot costs -6% passage, +1 capital and -2 unity.
- Bills: 120 bills (20 per category), American English.
- Career Climb: paid Full Unlock only, with a Pro · Full Unlock badge and a paywall headline.
- Election Office (sub-tab of Approval): countdown, approval vs. generic ballot, projected Electoral College (safe/lean/swing), projected House/Senate seats, 8 groundwork and fundraising actions (1.5x in campaign season), debates in Sep/Oct, and "Bills that help your chances".
- 22nd Amendment: in the final year a Legacy & Transition sheet offers 3 successors or retirement. An endorsed successor who wins in November is sworn in with the same nation and a fresh two-term clock. If no one is chosen, the VP is nominated automatically in October.
- QA: tsc 0 errors · vitest 266/266 · iOS Hermes bundle 2.96 MB · qa-v4/ 21 screenshots at 390x844 (scripts/qa-v4.cjs + qa-v4b.cjs, port 8781).
