# PM-ANALYSIS: *Prime Minister: UK Politics Sim* → *President Sim* (Build 2)

Research date: 12 Dec 2026. Sources: Apple iTunes Lookup API (\`id6762808324\`, GB storefront), the App Store listing text and v2.8.3 release notes, the 10 iPhone 16 Pro Max store screenshots (downloaded to \`pm-research/s0–s9.png\` and inspected), and the 50 most recent GB customer reviews from Apple's public review RSS feed.

## 0. Facts at a glance

| | |
|---|---|
| Developer | Innovate Apps LTD (bundle \`io.innovateapps.pmsim\`) |
| Released / current | 1 May 2026 / v2.8.3 (10 Dec 2026), ~weekly updates |
| Rating | **4.59★ from 571 GB ratings**, age 9+, Game Center, Universal |
| Model | Free download, **first 8 in-game weeks free**, then a one-time £6.99 Full Game. Paid add-ons: "Your Spad" (shows likely impact before you commit) and "The Fiction Pack". No ads, no account, offline. |
| Turn length | **One week per turn** (5-year Parliament ≈ 260 turns) |

## 1. Why it is so addictive and well reviewed

### 1.1 The core loop (one week)
1. **Open the inbox.** Every week the in-tray fills with 3–6 items from *named people*: "Chief Whip, Victoria Sadiq", "Cabinet Secretary", "Foreign Office", journalists, lobbyists, world-leader calls. Each item has a coloured tag (DOMESTIC, WORLD, WHIP_EMAIL) and a **REPLY NEEDED** badge; the tab-bar icon carries an unread count.
2. **Decide.** Opening an item shows a short, in-character message and 2–5 clearly worded responses (e.g. *Unconditional yes / Yes, with Parliamentary process / Proportionate response / Seek more information*). Each option has a one-line explanation of its trade-off.
3. **See the consequence immediately.** The papers react (six fictional-looking mastheads, "headlines for every decision you make"), the HUD numbers tick, ministers remember.
4. **Set pieces punctuate the week:** Prime Minister's Questions (6 rounds, a chamber-mood bar, opposition leader portrait, answer styles like *Attack their record / Cite the figures / Acknowledge and pivot / Land a joke* — the joke is "charisma-gated"), press conferences, the morning papers.
5. **End the week.** Numbers move, events schedule follow-ups, the run-up to the next set piece begins.

The loop is short (a week takes 1–3 minutes), every tap has a visible result, and there is always an *open loop* (a bill mid-stage, a crisis escalating, PMQs "in five minutes", a leadership-challenge risk meter) pulling you into the next week.

### 1.2 Screen structure (from the screenshots)
- **Title:** full-bleed painted art of No. 10's door at night with a policeman, gold serif "PM SIMULATOR".
- **Home / Inbox (primary screen):** small caps context line "PRIME MINISTER · CONSERVATIVE · WEEK 6", big name "John Smith ▾", then a **2×4 grid of metric tiles** (Approval with sparkline, Debt/GDP, Loyal MPs, Inflation, Sleaze, Rating, Growth, Unemployment), an "In flight" collapsible (bills/projects running), then "IN TRAY · 3 unread" with filter pills (All / Unread / Urgent / Archived) and message cards.
- **Bottom tab bar, 5 icons:** Inbox (with badge), People/Cabinet, Papers, World, More (grid).
- **Cabinet:** advice banner from the Chief of Staff, then portrait cards for each of 22 ministers with **LOY** and **COMP** numbers, CALL buttons, departments list.
- **Country Statistics:** 152 indicators in 11 collapsible domains, each with a value, delta and a short "why it moved" note.
- **Polling tracker:** poll-of-polls %, change, projected seats, what is driving the result (+/- contributions), vote-share trend.
- **Election night:** live hex map of 650 seats filling in, a counter "175 / 326", "341 of 650 called", party legend, seat-by-seat feed with HOLD/GAIN, a clock, *Skip to end*.
- **Morning Papers:** swipeable front pages (a tabloid masthead in red, big all-caps headline, photo of Downing Street, sub-deck).
- **Incoming call (world leader):** portrait, quote in italics, URGENT tag, response list.

### 1.3 HUD / metrics design
- Dark near-black background, charcoal cards with thin borders, **gold serif display font** for titles, clean sans for body, **green for good / red for bad / white for neutral** values, small-caps grey labels. Nothing cramped: 4 tiles per row, generous radius and padding.
- The numbers players care about are always one glance away; the deep stats live one tab further in.

### 1.4 Decision cards
- Sender + role + department, tag chips, title, a 1–2 line teaser in the list; full text on open.
- Options are full-width dark cards: bold label + muted 1–2 line explanation. Stakes are readable without numbers (numbers are an optional paid "Spad" add-on in PM; we show effect chips for free, which reviews ask for).

### 1.5 Pacing and progression
- Weekly turns, a set piece every ~2 weeks (PMQs), a Budget each year, a general election at the end of the term with a full campaign and a dramatic results night, then a multi-term career judged on what you changed.
- "Every game is different": randomised country, opposition, MPs and papers.
- "Start in a crisis" scenarios for experienced players.

### 1.6 What reviewers love / complain about (50 latest GB reviews)
**Love:** depth and realism ("best politics sim on mobile and beyond"), immersion, frequent meaningful updates, offline and no ads, election night, PMQs.
**Complain (and how we answer it):**
| Complaint | President Sim Build 2 answer |
|---|---|
| Paywall after 8 weeks is a surprise ("didn't make it obvious before spending hours") | The setup screen and the paywall both state exactly what is free: **your first two years in office, through the Midterms**. The counter is visible in More. |
| "It takes ages to get through a term" | One turn = **one month** (48 turns per term), plus a *Next Month* button always in reach. |
| "Everything just blends into one" (UX) | Strong hierarchy: one gold title per screen, 5 tabs, filter pills, colour-coded effect chips, a dedicated result screen after every decision. |
| "Would love more options to customise the PM's backstory" | Name, form of address, party, home state, background archetype with perks, running mate, seal style and colour. |
| PMQs too easy | Press Briefing answers are risk-weighted: the bold answer can backfire, the joke depends on approval and media standing. |
| Unrealistic elections | Elections are a 538-vote, state-by-state Electoral College model with home-state and VP effects, and the Midterms move real House/Senate seats. |

## 2. UK → US mapping (1-to-1)

| *Prime Minister* (UK) | *President Sim* (US) |
|---|---|
| Prime Minister of the United Kingdom | **President of the United States** |
| "Welcome, Prime Minister" door art, No. 10 | Title screen: the White House at night; Day 1 in the **Oval Office** |
| John Smith ▾ (editable PM name) | **President [Last Name]**: first and last name, *Mr. President / Madam President / President [Name]* |
| Party choice (Lab / Con / LD / SNP / Reform / Green) | **Democratic / Republican / Independent** (changes Congress, factions, coalitions, map lean) |
| PM's constituency | **Home state** (any of the 50): home-state polling bonus and flavour |
| PM's backstory / old job | **Background archetype**: Governor, U.S. Senator, Business Outsider, Four-Star General, Attorney General, each with stated perks |
| Deputy PM | **Vice President** running mate with a distinct strength |
| Week N | **Month N**: \`Year 1 · Q1 · Jan 2029\` |
| In tray, Chief Whip email, Cabinet Secretary | **Desk**: memos from the named Chief of Staff, Cabinet secretaries, Intelligence, Congress, Governors, Lobbyists, Press |
| Cabinet (22 ministers, LOY/COMP) | **Cabinet** (20 roles incl. VP, Chief of Staff, NSA) with Loyalty / Competence, meet or replace |
| House of Commons (650 seats, whips, divisions) | **House (435) & Senate (100)**: roll calls, filibuster / cloture 60, reconciliation 51, veto and two-thirds override |
| Commons stages of a bill | Committee → House → Senate → **your desk: Sign or Veto** |
| Statutory instruments / PM powers | **Executive Orders** (can be struck down by federal courts) |
| Chancellor, the Budget (income tax, VAT, fuel duty…) | **Treasury & Federal Budget**: income, corporate, capital gains, payroll, tariffs, excise; defense, health, Social Security, Medicare, Medicaid… with a live forecast; appropriations deadline → **shutdown risk** |
| Gilt yields, credit rating, Bank Rate | 10-year Treasury, credit rating, independent **Fed** rate |
| PMQs (6 rounds, chamber bar) | **White House Press Briefing** (3 questions, press-room mood bar, answer styles: Facts / Deflect / Go on offense / Crack a joke) |
| King's Speech | **State of the Union** each January from Year 2 |
| Morning Papers (six mastheads) | **Press**: front pages from fictional mastheads (*The Capitol Ledger, National Courier, Liberty Tribune, Washington Sentinel, Daily Republic, Heartland Herald*) reacting to President [Last Name] |
| Nations & regions, 650 constituencies | **50 states + DC, 538 electoral votes**, interactive geographic map, swing states |
| Polling tracker / seat forecast | **America**: approval trend, projected electoral votes vs 270, swing states, coalitions |
| Leadership challenge / no confidence | **Impeachment** risk (scandal + opposition House), 22nd Amendment two-term limit |
| General election + election night (650 seats) | **Midterms (Year 2)** with House/Senate seat swing, **re-election (Year 4)** with a state-by-state **270 count** election night |
| World calls, NATO, summits | Foreign actors (China, Russia, UK, EU…), summits, state visits, sanctions, trade deals |
| Career over several terms, judged on change | **Presidential Legacy**: grade, archetype, nickname, achievements |
| Start in a crisis | **Crisis Mode**: inaugurated into a bank run and a port shutdown (Full Game) |
| 8 weeks free → £6.99 | **First two years free (through the Midterms)** → £4.99 Full Game (\`com.modernlifestudio.presidentsim.fullunlock\`) |

## 3. What felt wrong in President Sim Build 1
1. **You did not start as President.** The default "Grand Campaign" began as an ordinary citizen and forced a House → Senate/Governor → primaries slog before the Oval Office. The President start was a Full Game-locked quick start.
2. **Almost no customisation:** one name field and a party pill row.
3. **UI clutter:** 9 horizontally scrolling text tabs (White House, State, Economy, Congress, Cabinet, Elections, Foreign, Awards, Career), long walls of stacked ghost buttons, a light parchment theme that "blended into one", option buttons stacked with tiny explanation text.
4. **Weak feedback:** a 3-second toast after choices; no dedicated consequence screen; headlines only appeared on some months.
5. **Elections were a log line**, not an event; no election night.
6. **No name in the world:** memos came from "Cabinet" or "Media" rather than people, and nothing addressed the player by name.

## 4. Redesign plan (implemented in Build 2)
1. **Flow:** Title → *Inauguration* customisation → **Day 1 in the Oval Office** (Jan 2029). The old career climb stays available as an option under "More ways to play", never forced.
2. **Customisation:** first/last name with Randomise, form of address, party, home state (50), background (5 archetypes, stated perks), Vice President (4 running mates with strengths), seal style and colour, difficulty *Standard / Realistic / Crisis Mode*.
3. **Engine layer \`src/engine/presidency.ts\`:** builds the President-start game from the profile, applies background/VP perks, home-state polling, personalises text (\`{LAST}\`, \`{ADDRESS}\`…), names memo senders from the real Cabinet, decides with a consequence report (stat deltas + newspaper headline), runs the monthly turn with State of the Union and an election-night payload, and the Press Briefing.
4. **UI (dark, gold serif, PM-style):** top HUD (President name, \`Year 1 · Q1 · Jan 2029\`, Approval, Economy, Congress, Party Unity); 5 tabs **Desk / Government / America / Press / More**; Desk = filterable in-tray → full decision card → result screen with deltas and a front page; Government = Cabinet / Congress / Budget / Orders / World segments; America = geographic 50-state map, projected EVs, approval trend, swing states; Press = front page, Press Briefing, headline archive, Legacy and achievements; More = saves, iCloud, Full Game, legal.
5. **Elections:** full-screen Election Night overlay — states called east-to-west with a running count to 270 (re-election) or seat changes (Midterms).
6. **Monetisation clarity:** free through the Midterms (24 months as President), stated up front; Full Game £4.99 one-time; Restore always available.
7. **Keep all plumbing:** 1,360-event library, bills, EOs, crises, chains; StoreKit, iCloud KVS, privacy manifest, icon, splash, CI workflow; \`buildNumber\` → 2.

> Update 13 Dec 2026: Tom set the Full Game at £1.99 / $1.99, each scenario at £1.99 / $1.99 and the bundle at £3.99 / $3.99, with no launch price. Older price recommendations in this file are superseded.
