import { recordPlayerDecision } from './delegation';
import { recordPeak } from './build3';
import type { GameState, PartyId, Difficulty, ElectionResult, StatKey } from './types';
import { newGame, choose, eventFor, advanceTurn, computeLegacy } from './core';
import { control } from './congress';
import { refreshPolls } from './elections';
import { STATES, STATE_BY_CODE } from './data/states';
import { person } from './people';
import { addHeadline } from './retention';
import { loadContent } from '../content/loader';
import { type Rng, next, pick } from './rng';

export type Background = 'governor' | 'senator' | 'outsider' | 'general' | 'prosecutor';
export type Address = 'mr' | 'madam' | 'name';
export type SealStyle = 'eagle' | 'monogram' | 'star';
export type SealAccent = 'navy' | 'crimson' | 'gold' | 'emerald';
export interface PresidentProfile { firstName: string; lastName: string; address: Address; background: Background; vp: string; seal: SealStyle; accent: SealAccent }

export const BACKGROUNDS: Record<Background, { title: string; blurb: string; perks: string[]; apply: (g: GameState) => void }> = {
  governor: { title: 'Governor', blurb: 'You ran a state and balanced its books.', perks: ['+3 political capital', '+5 party unity', 'Cabinet competence +5'], apply: (g) => { g.capital += 3; g.partyUnity += 5; for (const id of Object.values(g.cabinet)) { const p = person(g, id); if (p) p.competence = Math.min(1, p.competence + 0.05); } } },
  senator: { title: 'U.S. Senator', blurb: 'Years on the Hill. You know where the votes are.', perks: ['+15 relations with Congress', 'Members of Congress start more loyal', '+2 political capital'], apply: (g) => { g.congressRel += 15; g.capital += 2; for (const l of g.legislators) l.loyalty = Math.min(1, l.loyalty + 0.05); } },
  outsider: { title: 'Business Outsider', blurb: 'You built a company, not a career in politics.', perks: ['+6 business confidence', '+6 campaign funds', '-6 party unity (the establishment is wary)'], apply: (g) => { g.economy.businessConf += 6; g.funds += 6; g.partyUnity -= 6; } },
  general: { title: 'Four-Star General', blurb: 'You commanded troops before you commanded votes.', perks: ['+10 national security stability', '+8 intelligence and cyber', '+3 integrity'], apply: (g) => { g.stability += 10; g.intel += 8; g.cyber += 8; g.integrity += 3; } },
  prosecutor: { title: 'Attorney General', blurb: 'The nation\u2019s top lawyer, known for playing it straight.', perks: ['+15 integrity', 'Scandals hit softer at the start', '+4 media standing'], apply: (g) => { g.integrity += 15; g.media += 4; } },
};
export interface VpOption { id: string; name: string; title: string; home: string; strength: string; apply: (g: GameState) => void }
export const VP_OPTIONS: VpOption[] = [
  { id: 'dealmaker', name: 'Senator Ruth Calloway', title: 'Senate Dealmaker', home: 'OH', strength: '+10 relations with Congress, +2 in Ohio', apply: (g) => { g.congressRel += 10; } },
  { id: 'swing', name: 'Governor Mateo Reyes', title: 'Swing-State Governor', home: 'AZ', strength: '+3 in Arizona, +1.5 in Nevada and New Mexico', apply: () => {} },
  { id: 'wonk', name: 'Dr. Evelyn Park', title: 'Policy Heavyweight', home: 'MI', strength: '+3 political capital, +2 in Michigan', apply: (g) => { g.capital += 3; } },
  { id: 'statesman', name: 'Ambassador James Whitfield', title: 'Foreign-Policy Hand', home: 'VA', strength: '+5 global stability, allies warmer, +2 in Virginia', apply: (g) => { g.stability += 5; for (const f of g.foreign) if (f.ally) f.relation = Math.min(100, f.relation + 6); } },
];
const VP_STATE_BONUS: Record<string, Record<string, number>> = { dealmaker: { OH: 2 }, swing: { AZ: 3, NV: 1.5, NM: 1.5 }, wonk: { MI: 2 }, statesman: { VA: 2 } };
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { accessible: 'Standard', standard: 'Realistic', hardcore: 'Crisis Mode' };
export const DIFFICULTY_BLURB: Record<Difficulty, string> = { accessible: 'A forgiving first term. Recommended.', standard: 'Real political gravity. Congress pushes back.', hardcore: 'Inaugurated into a bank run and a port shutdown, with harsh odds. Full Game.' };
export const PRES_FIRST = ['James', 'Michael', 'Robert', 'David', 'William', 'Thomas', 'Daniel', 'Matthew', 'Andrew', 'Christopher', 'Elizabeth', 'Catherine', 'Margaret', 'Sarah', 'Jennifer', 'Rebecca', 'Laura', 'Abigail', 'Eleanor', 'Caroline', 'Marcus', 'Elena', 'Grace', 'Samuel', 'Theodore', 'Diana', 'Franklin', 'Julia'];
export const PRES_LAST = ['Whitmore', 'Hayes', 'Caldwell', 'Monroe', 'Sullivan', 'Bennett', 'Harrington', 'Garrison', 'Ramirez', 'Lawson', 'Prescott', 'Brooks', 'Delgado', 'Kensington', 'Fairbanks', 'Holloway', 'Mercer', 'Calhoun', 'Okafor', 'Sinclair', 'Whitaker', 'Ashford', 'Montgomery', 'Rutherford'];
export function randomName(rand: () => number = Math.random): { firstName: string; lastName: string } { return { firstName: PRES_FIRST[Math.floor(rand() * PRES_FIRST.length)], lastName: PRES_LAST[Math.floor(rand() * PRES_LAST.length)] }; }
export function defaultProfile(): PresidentProfile { return { firstName: 'Eleanor', lastName: 'Whitmore', address: 'madam', background: 'governor', vp: 'dealmaker', seal: 'eagle', accent: 'navy' }; }
export function cleanName(s: string, fallback: string) { const t = s.replace(/[^\p{L}\p{M}' .-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24); return t || fallback; }

/** A newly elected President carries narrow majorities in on their coattails (except in Crisis Mode). */
function coattails(g: GameState, p: 'D' | 'R') { for (const [c, need] of [['house', 222], ['senate', 51]] as const) { const opp = g.legislators.filter((l) => l.chamber === c && l.party !== p).sort((a, b) => Math.abs(a.ideology) - Math.abs(b.ideology)); let have = g.legislators.filter((l) => l.chamber === c && l.party === p).length; for (const l of opp) { if (have >= need) break; l.party = p; l.ideology = (p === 'D' ? -1 : 1) * Math.abs(l.ideology) * 0.5; have++; } } }
/** No two people in Washington share a name. */
export function uniqueNames(g: GameState) { const seen = new Set<string>(); let k = 0; for (const p of g.people) { while (seen.has(p.name)) { p.name = PRES_FIRST[(k * 7 + 3) % PRES_FIRST.length] + ' ' + PRES_LAST[(k * 5 + 11) % PRES_LAST.length]; k++; } seen.add(p.name); } }
/** Midterm swings stay within historical bounds (a bad night costs ~40 House seats, not 80). */
function boundMidterm(g: GameState, hb: number, sb: number) { const p = g.settings.party; if (p !== 'D' && p !== 'R') return; const maxH = Math.round(Math.max(5, Math.min(42, 12 + (50 - g.approval) * 1.4))); const maxS = Math.round(Math.max(1, Math.min(7, 2 + (50 - g.approval) / 6)));
  for (const [c, before, max] of [['house', hb, maxH], ['senate', sb, maxS]] as const) { let have = ourSeats(g, c); if (before - have <= max) continue; const opp = g.legislators.filter((l) => l.chamber === c && l.party !== p).sort((a, b) => Math.abs(a.ideology) - Math.abs(b.ideology)); for (const l of opp) { if (before - have <= max) break; l.party = p; l.ideology = (p === 'D' ? -1 : 1) * Math.abs(l.ideology) * 0.5; have++; } } }
export interface InaugurationInput { profile: PresidentProfile; party: PartyId; homeState: string; difficulty: Difficulty; seed: number; fullGameUnlocked: boolean }
/** Day 1 in the Oval Office: a newly inaugurated President with the chosen profile. */
export function inaugurate(i: InaugurationInput): GameState {
  const profile: PresidentProfile = { ...i.profile, firstName: cleanName(i.profile.firstName, 'Eleanor'), lastName: cleanName(i.profile.lastName, 'Whitmore') };
  const home = STATE_BY_CODE[i.homeState] ? i.homeState : 'PA';
  const crisis = i.difficulty === 'hardcore';
  const g = newGame({ scenario: crisis ? 'crisis' : 'president', mode: crisis ? 'hardcore' : 'presidential', difficulty: i.difficulty, party: i.party, homeState: home, playerName: profile.firstName + ' ' + profile.lastName, seed: i.seed, fullGameUnlocked: i.fullGameUnlocked });
  g.settings.profile = profile;
  const bonus: Record<string, number> = { [home]: 4 }; for (const [k, v] of Object.entries(VP_STATE_BONUS[profile.vp] ?? {})) bonus[k] = (bonus[k] ?? 0) + v; g.settings.stateBonus = bonus;
  if (!crisis && (i.party === 'D' || i.party === 'R')) coattails(g, i.party);
  BACKGROUNDS[profile.background].apply(g); const vp = VP_OPTIONS.find((v) => v.id === profile.vp) ?? VP_OPTIONS[0]; vp.apply(g);
  const vpId = g.cabinet['Vice President']; const vpp = person(g, vpId); if (vpp) { vpp.name = vp.name.replace(/^(Senator|Governor|Dr\.|Ambassador) /, ''); vpp.loyalty = Math.max(vpp.loyalty, 0.8); vpp.competence = Math.max(vpp.competence, 0.7); g.runningMate = vpp.id; }
  uniqueNames(g);
  g.partyUnity = Math.min(100, Math.max(0, g.partyUnity)); g.capital = Math.min(40, g.capital);
  refreshPolls(g); g.log = []; g.headlines = [];
  addHeadline(g, 'election', personalize(g, 'PRESIDENT {LASTUP} SWORN IN: \u201cTODAY, WE GET TO WORK\u201d')); (g.headlines![0] as { paper?: string }).paper = PAPERS[3];
  g.log.unshift(g.year + '-01: ' + profile.firstName + ' ' + profile.lastName + ' took the oath of office as the President of the United States.');
  const db = loadContent(); const pool = db.list.filter((e) => (e.category === 'inbox' || e.category === 'decision') && e.offices.includes('president') && e.weight > 0); const r = g.rng as unknown as Rng;
  for (let k = 0; k < 2 && pool.length; k++) { const e = pool.splice(Math.floor(next(r) * pool.length), 1)[0]; g.inbox.push({ eventId: e.id, arrivedTurn: 0 }); g.seen[e.id] = 0; }
  const welcome = eventFor('pv-day-one'); if (welcome) g.inbox.unshift({ eventId: 'pv-day-one', arrivedTurn: 0 });
  return g;
}
export const profileOf = (g: GameState): PresidentProfile => g.settings.profile ?? { ...defaultProfile(), firstName: g.settings.playerName.split(' ')[0] || 'Alex', lastName: g.settings.playerName.split(' ').slice(1).join(' ') || g.settings.playerName, address: 'name' };
export const lastName = (g: GameState) => profileOf(g).lastName;
export const presidentTitle = (g: GameState) => 'President ' + lastName(g);
export const salutation = (g: GameState) => { const p = profileOf(g); return p.address === 'mr' ? 'Mr. President' : p.address === 'madam' ? 'Madam President' : 'President ' + p.lastName; };
const PARTY_NAME: Record<string, string> = { D: 'Democratic', R: 'Republican', I: 'Independent', T: 'Third-party', C: 'Custom' };
/** Replaces {FIRST} {LAST} {FULL} {ADDRESS} {PARTY} {STATE} {VP} tokens. */
export function personalize(g: GameState, text: string): string {
  const p = profileOf(g); const vp = person(g, g.cabinet['Vice President']);
  return text.replace(/\{PREV\}/g, () => g.dynasty?.predecessor ?? '').replace(/\{FIRST\}/g, p.firstName).replace(/\{LAST\}/g, p.lastName).replace(/\{LASTUP\}/g, p.lastName.toUpperCase()).replace(/\{FULL\}/g, p.firstName + ' ' + p.lastName).replace(/\{ADDRESS\}/g, salutation(g))
    .replace(/\{PARTY\}/g, PARTY_NAME[g.settings.party] ?? 'Independent').replace(/\{STATE\}/g, STATE_BY_CODE[g.settings.homeState]?.name ?? 'your home state').replace(/\{VP\}/g, vp?.name ?? 'the Vice President');
}
const SENDER_ROLE: Record<string, string> = { 'Chief of Staff': 'White House Chief of Staff', Cabinet: 'Secretary of Commerce', Intelligence: 'Director of National Intelligence', Congress: 'Vice President', Diplomacy: 'Secretary of State', Economy: 'Secretary of the Treasury', Emergencies: 'Secretary of Homeland Security', 'Party Whips': 'White House Chief of Staff' };
const SENDER_DESK: Record<string, string> = { Governors: 'Intergovernmental Affairs', Scandals: 'White House Counsel', Media: 'Press Office', Lobbyists: 'Office of Public Engagement', Campaign: 'Campaign HQ', District: 'Constituent Mail' };
/** Who the memo is from: a real member of the player's Cabinet where one fits. */
export function senderOf(g: GameState, source: string): { name: string; role: string } {
  const role = SENDER_ROLE[source]; if (role) { const p = person(g, g.cabinet[role]); if (p) return { name: p.name, role }; return { name: role, role: 'Acting' }; }
  return { name: SENDER_DESK[source] ?? source, role: 'The White House' };
}
export const PAPERS = ['The Capitol Ledger', 'National Courier', 'Liberty Tribune', 'The Washington Sentinel', 'The Daily Republic', 'Heartland Herald'];
const KEY_STATS: StatKey[] = ['approval', 'capital', 'partyUnity', 'integrity', 'scandal', 'media', 'congressRel', 'stability'];
const BAD_UP = new Set(['inflation', 'unemployment', 'scandal']);
export interface Delta { key: string; label: string; delta: number; good: boolean }
export interface FrontPage { paper: string; kicker: string; headline: string; deck: string; tone: 'good' | 'bad' | 'mixed' }
export interface DecisionReport { ok: boolean; title: string; choice: string; deltas: Delta[]; front: FrontPage | null }
const LABEL: Record<string, string> = { approval: 'Approval', capital: 'Capital', partyUnity: 'Party unity', integrity: 'Integrity', scandal: 'Scandal', media: 'Media', congressRel: 'Congress', stability: 'Stability', gdpGrowth: 'Growth', inflation: 'Inflation', unemployment: 'Jobless', businessConf: 'Business', consumerConf: 'Consumers' };
function snap(g: GameState): Record<string, number> { const s: Record<string, number> = {}; for (const k of KEY_STATS) s[k] = (g as unknown as Record<string, number>)[k]; s.businessConf = g.economy.businessConf; s.consumerConf = g.economy.consumerConf; s.inflation = g.economy.inflation; s.unemployment = g.economy.unemployment; s.gdpGrowth = g.economy.gdpGrowth + g.economy.shock; return s; }
function diff(a: Record<string, number>, b: Record<string, number>): Delta[] { return Object.keys(a).map((k) => ({ key: k, label: LABEL[k] ?? k, delta: Math.round((b[k] - a[k]) * 10) / 10, good: BAD_UP.has(k) ? b[k] < a[k] : b[k] > a[k] })).filter((d) => Math.abs(d.delta) >= 0.1).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)); }
function hash(s: string) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
/** A front page reacting to the President's decision. */
export function frontPageFor(g: GameState, title: string, choice: string, deltas: Delta[]): FrontPage {
  const score = deltas.reduce((a, d) => a + (d.good ? 1 : -1) * Math.min(4, Math.abs(d.delta)), 0); const tone: FrontPage['tone'] = score > 1 ? 'good' : score < -1 ? 'bad' : 'mixed'; const h = hash(title + choice + g.turn);
  const L = lastName(g).toUpperCase(); const c = choice.replace(/[.!]$/, '');
  const good = [L + ' DELIVERS: \u201c' + c.toUpperCase() + '\u201d', 'BOLD MOVE: ' + L + ' CHOOSES TO ' + c.toUpperCase(), L + ' WINS PRAISE ON ' + title.toUpperCase()];
  const bad = ['BACKLASH AS ' + L + ' MOVES TO ' + c.toUpperCase(), L + ' UNDER FIRE OVER ' + title.toUpperCase(), 'CRITICS PILE ON ' + L + ': \u201c' + c.toUpperCase() + '\u201d'];
  const mixed = [L + ' PICKS A SIDE: ' + c.toUpperCase(), 'WASHINGTON DIVIDED AS ' + L + ' DECIDES ON ' + title.toUpperCase(), L + ': \u201c' + c.toUpperCase() + '\u201d'];
  const list = tone === 'good' ? good : tone === 'bad' ? bad : mixed; const top = deltas[0];
  return { paper: PAPERS[h % PAPERS.length], kicker: title, headline: list[h % list.length], deck: top ? (tone === 'bad' ? 'Allies worry about the fallout. ' : tone === 'good' ? 'Supporters cheer the decision. ' : 'Reaction is split along familiar lines. ') + top.label + ' ' + (top.delta > 0 ? '+' : '') + top.delta + '.' : 'Reaction in Washington was muted.', tone };
}
/** Choose an option on a Desk item and get the consequence report. */
export function decide(g: GameState, eventId: string, idx: number): DecisionReport {
  const ev = eventFor(eventId); const opt = ev?.options[idx]; const before = snap(g);
  const ok = choose(g, eventId, idx); if (ok) recordPlayerDecision(g, eventId, idx); if (!ok || !ev || !opt) return { ok: false, title: '', choice: '', deltas: [], front: null };
  const deltas = diff(before, snap(g)); const front = frontPageFor(g, ev.title, opt.label, deltas);
  addHeadline(g, front.tone === 'bad' ? 'scandal' : front.tone === 'good' ? 'endorsement' : 'leak', front.headline);
  (g.headlines![0] as { paper?: string }).paper = front.paper;
  return { ok: true, title: ev.title, choice: opt.label, deltas, front };
}
export interface ElectionNight { kind: 'president' | 'midterm'; year: number; won: boolean; evFor?: number; evAgainst?: number; states?: Record<string, number>; order: string[]; houseBefore: number; houseAfter: number; senateBefore: number; senateAfter: number; note: string }
/** East-to-west order for calling states on election night. */
export const CALL_ORDER = ['VT', 'NH', 'ME', 'MA', 'CT', 'RI', 'NY', 'NJ', 'DE', 'MD', 'DC', 'VA', 'WV', 'PA', 'SC', 'GA', 'FL', 'NC', 'OH', 'KY', 'IN', 'MI', 'TN', 'AL', 'MS', 'IL', 'WI', 'MN', 'IA', 'MO', 'AR', 'LA', 'TX', 'OK', 'KS', 'NE', 'SD', 'ND', 'CO', 'NM', 'AZ', 'WY', 'MT', 'UT', 'ID', 'NV', 'CA', 'OR', 'WA', 'AK', 'HI'];
export function ourSeats(g: GameState, c: 'house' | 'senate') { const k = control(g, c); const p = g.settings.party; return p === 'D' ? k.D : p === 'R' ? k.R : g.legislators.filter((l) => l.chamber === c && l.party === p).length; }
export interface MonthReport { election: ElectionNight | null; sotu: boolean; deltas: Delta[] }
/** One month in office: the engine turn plus State of the Union and election-night payloads. */
export function nextMonth(g: GameState): MonthReport {
  const n = g.elections.length; const hb = ourSeats(g, 'house'), sb = ourSeats(g, 'senate'); const before = snap(g);
  advanceTurn(g); let election: ElectionNight | null = null;
  const ne = g.elections.slice(n).find((e) => e.kind === 'president' || e.kind === 'midterm') as ElectionResult | undefined;
  if (ne?.kind === 'midterm') { boundMidterm(g, hb, sb); const hc = control(g, 'house'), sc = control(g, 'senate'); ne.won = hc.majority === g.settings.party; ne.note = 'Midterms: House ' + hc.D + 'D-' + hc.R + 'R, Senate ' + sc.D + 'D-' + sc.R + 'R'; }
  if (ne?.won && g.office === 'president') recordPeak(g, ne.kind === 'midterm' ? 'midterm_win' : 'reelection');
  if (ne) election = { kind: ne.kind as 'president' | 'midterm', year: ne.year, won: ne.won, evFor: ne.evFor, evAgainst: ne.evAgainst, states: ne.states, order: CALL_ORDER.filter((c) => STATE_BY_CODE[c]), houseBefore: hb, houseAfter: ourSeats(g, 'house'), senateBefore: sb, senateAfter: ourSeats(g, 'senate'), note: ne.note };
  let sotu = false; if (g.office === 'president' && g.month === 2 && g.monthsAsPresident >= 12 && eventFor('pv-sotu') && !g.inbox.some((p) => p.eventId === 'pv-sotu')) { g.inbox.unshift({ eventId: 'pv-sotu', arrivedTurn: g.turn }); sotu = true; }
  if (g.office === 'president' && g.monthsAsPresident === 3 && eventFor('pv-100-days')) g.inbox.unshift({ eventId: 'pv-100-days', arrivedTurn: g.turn });
  return { election, sotu, deltas: diff(before, snap(g)) };
}
export interface Hud { name: string; dateLabel: string; termLabel: string; approval: number; growth: number; house: [number, number]; senate: [number, number]; unity: number; capital: number }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function hud(g: GameState): Hud {
  const yr = Math.floor(g.monthsAsPresident / 12) + 1; const q = Math.floor(((g.month - 1) % 12) / 3) + 1; const unity = g.factions.length ? g.factions.reduce((a, f) => a + f.support, 0) / g.factions.length : g.partyUnity;
  return { name: presidentTitle(g), dateLabel: MON[g.month - 1] + ' ' + g.year, termLabel: 'Year ' + yr + ' \u00b7 Q' + q, approval: g.approval, growth: g.economy.gdpGrowth, house: [ourSeats(g, 'house'), 435], senate: [ourSeats(g, 'senate'), 100], unity, capital: g.capital };
}
/** White House Press Briefing (the PMQs equivalent). */
export interface BriefingQ { id: string; reporter: string; outlet: string; question: string }
export type AnswerStyle = 'facts' | 'deflect' | 'offense' | 'joke';
export const ANSWERS: Record<AnswerStyle, { label: string; explain: string }> = {
  facts: { label: 'Stick to the facts', explain: 'Safe and steady. Small gain, rarely backfires.' },
  deflect: { label: 'Deflect and pivot', explain: 'Buys time. The press room notices.' },
  offense: { label: 'Go on offense', explain: 'Fires up your base. Can blow up in your face.' },
  joke: { label: 'Crack a joke', explain: 'Lands better when you are popular. If it misfires, the late shows will not be kind.' },
};
export function briefingQuestions(g: GameState): BriefingQ[] {
  const e = g.economy; const L = lastName(g); const pool: [number, string][] = [
    [e.inflation - 2, 'Prices are up ' + e.inflation.toFixed(1) + '% on the year. What do you say to families who can\u2019t afford groceries, President ' + L + '?'],
    [e.unemployment - 3.5, 'Unemployment is at ' + e.unemployment.toFixed(1) + '%. Where are the jobs you promised?'],
    [g.scandal / 10, 'There are new questions about your administration\u2019s ethics. Will you cooperate with investigators?'],
    [(218 - ourSeats(g, 'house')) / 20 + 1, 'Your agenda is stuck on Capitol Hill. Are you losing Congress?'],
    [g.economy.debtToGdp / 60, 'The deficit is $' + Math.abs(e.deficit).toFixed(0) + ' billion. Is this administration serious about debt?'],
    [(70 - g.stability) / 10, 'Our allies say the world is getting more dangerous on your watch. Are they wrong?'],
    [(50 - g.approval) / 5 + 1, 'Your approval is ' + g.approval.toFixed(0) + '%. Why are Americans losing faith in you?'],
    [1, 'What does ' + (STATE_BY_CODE[g.settings.homeState]?.name ?? 'your home state') + ' think of you now that you are in Washington?'],
  ];
  const reporters = g.people.filter((p) => p.kind === 'journalist'); const qs = pool.sort((a, b) => b[0] - a[0]).slice(0, 3);
  return qs.map(([, q], i) => ({ id: 'q' + g.turn + '-' + i, reporter: reporters[i % Math.max(1, reporters.length)]?.name ?? 'Reporter', outlet: PAPERS[(g.turn + i) % PAPERS.length], question: q }));
}
export function canBrief(g: GameState) { return g.office === 'president' && !g.gameOver && ((g as GameState & { lastBriefing?: number }).lastBriefing ?? -1) < g.turn; }
/** Answer one briefing question. Returns press-room mood change and stat deltas. */
export function answerBriefing(g: GameState, style: AnswerStyle, rand: () => number = () => next(g.rng as unknown as Rng)): { mood: number; text: string } {
  const r = rand(); let mood = 0; let text = '';
  if (style === 'facts') { mood = r < 0.85 ? 2 : -1; g.media += mood > 0 ? 1 : -0.5; g.approval += mood > 0 ? 0.3 : -0.2; text = mood > 0 ? 'Measured and on top of the detail. The room settles.' : 'Accurate, but it sounded rehearsed.'; }
  else if (style === 'deflect') { mood = r < 0.6 ? 1 : -2; g.media += mood > 0 ? 0 : -1.5; text = mood > 0 ? 'You moved the story on.' : 'The follow-up was brutal: "You didn\u2019t answer the question."'; }
  else if (style === 'offense') { mood = r < 0.55 ? 4 : -4; g.partyUnity += mood > 0 ? 2 : 0; g.media += mood > 0 ? -0.5 : -2.5; g.approval += mood > 0 ? 0.6 : -0.8; text = mood > 0 ? 'Your base loved it. The clip is everywhere.' : 'It came across as thin-skinned. Cable news ran it on a loop.'; }
  else { const p = 0.3 + Math.max(0, (g.approval - 40) / 100) + Math.max(0, g.media / 100); mood = r < p ? 5 : -5; g.approval += mood > 0 ? 0.8 : -1; g.media += mood > 0 ? 2 : -2; text = mood > 0 ? 'The room laughed with you. A rare good day.' : 'Silence. The late-night hosts have their opening monologue.'; }
  return { mood, text };
}
export function finishBriefing(g: GameState, total: number) { (g as GameState & { lastBriefing?: number }).lastBriefing = g.turn; g.approval = Math.max(5, Math.min(95, g.approval)); addHeadline(g, total >= 0 ? 'endorsement' : 'scandal', total >= 4 ? lastName(g).toUpperCase() + ' OWNS THE BRIEFING ROOM' : total >= 0 ? lastName(g).toUpperCase() + ' HOLDS FIRM AT TESTY BRIEFING' : 'BRUISING BRIEFING FOR ' + lastName(g).toUpperCase()); }
export function legacyNow(g: GameState) { return g.gameOver ? g.legacy : computeLegacy(g); }
export function projectedEV(g: GameState) { let ev = 0; for (const s of STATES) if ((g.states[s.code]?.poll ?? 0) > 0) ev += s.ev; return ev; }
export function pickRandom<T>(rng: Rng, a: T[]) { return pick(rng, a); }
