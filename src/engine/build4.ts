// Build 4: resource economy (Capital & Funds), Election Office, bill suggestions and two-term successor continuation.
import type { GameState } from './types';
import { log, canSeekReelection } from './core';
import { b3, BILLS3, BILL_BY_ID, activePlayerBills, approvalBreakdown, GROUP_LABEL, type GroupId, type CatalogBill, setLawHook, inspectBill, meets } from './build3';
import { control, seatDemProb, districtLean, partyCentre } from './congress';
import { nationalEnvironment, statePoll, GROUNDWORK_CAP } from './elections';
import { STATES, STATE_BY_CODE } from './data/states';
import { next, clamp } from './rng';
import { addHeadline } from './retention';
import { recordLegacyRetirement } from './dynasty';
import { PRES_FIRST, PRES_LAST } from './presidency';

export const FUNDS_CAP = 100;
export interface Successor { id: 'vp' | 'governor' | 'leader'; name: string; title: string; trait: string; perks: string[]; edge: number }
export interface B4State {
  v: 1; wins: { label: string; turn: number }[];
  campaign: { momentum: number; fieldOffices: number; registration: number; candidates: number; endorsements: number; cooldowns: Record<string, number>; debates: number[] };
  transition: { offeredTurn: number; candidates: Successor[]; chosen: Successor | null; seen: boolean } | null;
  presidents: { name: string; from: number; to: number | null }[];
}
export function b4(g: GameState): B4State {
  const x = g as GameState & { b4?: B4State }; if (x.b4) return x.b4;
  const pr = g.settings.profile; const name = pr ? pr.firstName + ' ' + pr.lastName : g.settings.playerName;
  x.b4 = { v: 1, wins: [], campaign: { momentum: 0, fieldOffices: 0, registration: 0, candidates: 0, endorsements: 0, cooldowns: {}, debates: [] }, transition: null, presidents: [{ name, from: g.year, to: null }] };
  return x.b4;
}
const r1 = (x: number) => Math.round(x * 10) / 10;
function recentWins(g: GameState) { return b4(g).wins.filter((w) => g.turn - w.turn < 3).length; }
export interface IncomeLine { label: string; v: number }
/** Monthly Political Capital income, itemized so the player can see exactly how it grows. */
export function capitalIncome(g: GameState): { total: number; lines: IncomeLine[] } {
  const h = g.settings.difficulty === 'accessible' ? 0.7 : g.settings.difficulty === 'hardcore' ? 1.4 : 1; const sc = 1 / Math.sqrt(h); const L: IncomeLine[] = [];
  L.push({ label: 'Office of the President', v: r1(0.8 * sc) });
  L.push({ label: 'Approval ' + Math.round(g.approval) + '%', v: r1(clamp((g.approval - 45) / 12, -0.75, 1.5) * (g.approval >= 45 ? sc : 1)) });
  L.push({ label: 'Party unity ' + Math.round(g.partyUnity), v: r1(clamp((g.partyUnity - 50) / 35, -0.5, 0.75) * (g.partyUnity >= 50 ? sc : 1)) });
  const p = g.settings.party; const maj = (control(g, 'house').majority === p ? 1 : 0) + (control(g, 'senate').majority === p ? 1 : 0); if (maj) L.push({ label: maj === 2 ? 'Your party runs Congress' : 'Your party holds one chamber', v: maj === 2 ? 0.5 : 0.25 });
  const w = recentWins(g); if (w) L.push({ label: 'Recent wins (' + w + ')', v: Math.min(0.75, w * 0.25) });
  if (b3(g).fiscal.shutdownActive) L.push({ label: 'Government shutdown', v: -1 });
  const total = r1(Math.max(0, L.reduce((a, x) => a + x.v, 0))); return { total, lines: L.filter((x) => x.v !== 0) };
}
/** Monthly Campaign Funds income ($m). */
export function fundsIncome(g: GameState): { total: number; lines: IncomeLine[] } {
  const c = b4(g).campaign; const L: IncomeLine[] = [{ label: 'Donor network', v: 0.4 }];
  const donors = g.factions.find((f) => f.id === 'donors')?.support ?? 50; L.push({ label: 'Party donors (' + Math.round(donors) + '% happy)', v: r1(donors / 100 * 0.6) });
  const ab = clamp((g.approval - 45) / 25, 0, 0.5); if (ab > 0) L.push({ label: 'Approval bump', v: r1(ab) });
  const net = Math.min(1, c.registration * 0.15 + c.fieldOffices * 0.05); if (net > 0) L.push({ label: 'Grassroots network', v: r1(net) });
  const lob = Math.min(0.6, Object.values(b3(g).ops.lobbies).reduce((a, v) => a + v, 0) * 0.1); if (lob > 0) L.push({ label: 'Lobby relationships', v: r1(lob) });
  let total = L.reduce((a, x) => a + x.v, 0); if (inCampaignSeason(g)) { L.push({ label: 'Campaign season (x' + SEASON_BOOST + ')', v: r1(total * (SEASON_BOOST - 1)) }); total *= SEASON_BOOST; }
  return { total: r1(total), lines: L };
}
export function nextElection(g: GameState) { const y = g.year % 2 === 0 && g.month <= 11 ? g.year : g.year + (g.year % 2 === 0 ? 2 : 1); const monthsAway = (y * 12 + 11) - (g.year * 12 + g.month); return { year: y, kind: (y % 4 === 0 ? 'president' : 'midterm') as 'president' | 'midterm', monthsAway, label: (y % 4 === 0 ? 'General Election' : 'Midterms') + ' \u00b7 Nov ' + y }; }
export function inCampaignSeason(g: GameState) { return g.office === 'president' && nextElection(g).monthsAway <= 6; }
/** Election groundwork boosts national margin (read by elections.ts via g.b4). */
export function groundworkEdge(g: GameState) { const c = b4(g).campaign; return Math.min(GROUNDWORK_CAP, Math.min(1.5, c.momentum * 0.25) + c.registration * 0.15 + c.endorsements * 0.15); }
export const SEASON_BOOST = 1.25;
export function genericBallot(g: GameState) { const v = clamp(50 + nationalEnvironment(g) * 0.4, 25, 75); return { you: r1(v), them: r1(100 - v) }; }
export function projectedMap(g: GameState) {
  const out = { safeFor: 0, leanFor: 0, swing: 0, leanAgainst: 0, safeAgainst: 0, ev: 0, swingStates: [] as { code: string; margin: number; ev: number }[] };
  for (const s of STATES) { const m = statePoll(g, s.code, s.lean); if (m > 0) out.ev += s.ev; if (m >= 8) out.safeFor += s.ev; else if (m >= 3) out.leanFor += s.ev; else if (m > -3) { out.swing += s.ev; out.swingStates.push({ code: s.code, margin: r1(m), ev: s.ev }); } else if (m > -8) out.leanAgainst += s.ev; else out.safeAgainst += s.ev; }
  out.swingStates.sort((a, b) => b.ev - a.ev); return out;
}
/** Projected House and Senate seats for the player's party at the next November election. */
export function projectedSeats(g: GameState) {
  const p = g.settings.party; const ne = nextElection(g); const env = nationalEnvironment(g); const edge = Math.min(2, b4(g).campaign.candidates * 0.4);
  const forP = env * 0.5 - (ne.kind === 'midterm' ? 2.5 : 0) + edge; const natD = p === 'R' ? -forP : p === 'D' ? forP : 0; const cls = (((ne.year / 2) % 3) + 1);
  const st = Object.fromEntries(STATES.map((s) => [s.code, s.lean])); let hD = 0, sD = 0;
  for (const l of g.legislators) { if (l.chamber === 'house') hD += seatDemProb(districtLean(l.state, l.district, st[l.state]) + (l.party === 'D' ? 3 : -3), natD); else if (l.senateClass === cls) sD += seatDemProb(st[l.state] + (l.party === 'D' ? 2 : -2), natD); else sD += l.party === 'D' ? 1 : 0; }
  const house = Math.round(p === 'R' ? 435 - hD : hD); const senate = Math.round(p === 'R' ? 100 - sD : sD); const now = { house: control(g, 'house'), senate: control(g, 'senate') };
  return { house, senate, houseNow: p === 'R' ? now.house.R : now.house.D, senateNow: p === 'R' ? now.senate.R : now.senate.D, seatsUp: 'All 435 House seats + Senate Class ' + cls, independent: p !== 'D' && p !== 'R' };
}
export interface ElectionAction { id: string; label: string; text: string; capital: number; funds: number; cooldown: number; result: string; seasonOnly?: boolean; risk?: number }
export const ELECTION_ACTIONS: ElectionAction[] = [
  { id: 'grassroots', label: 'Grassroots Digital Drive', text: 'Small-dollar emails, texts and livestreams.', capital: 0, funds: 0, cooldown: 2, result: '+$2m funds \u00b7 Youth +1' },
  { id: 'donor_retreat', label: 'Major Donor Retreat', text: 'A weekend with the party\'s biggest givers.', capital: 1, funds: 0, cooldown: 3, result: '+$4.5m funds \u00b7 integrity \u22121', risk: 0.15 },
  { id: 'field_offices', label: 'Build Swing-State Field Offices', text: 'Staff up in the closest battlegrounds. Lasting: adds polling every month.', capital: 0, funds: 5, cooldown: 3, result: 'Field offices +1 \u00b7 momentum +0.6 \u00b7 Swing States +2' },
  { id: 'registration', label: 'Voter Registration Drive', text: 'Sign up new voters on campuses and in growing suburbs.', capital: 0, funds: 3, cooldown: 3, result: 'Registration +1 \u00b7 momentum +0.3 \u00b7 Youth +2' },
  { id: 'recruit', label: 'Recruit Strong Candidates', text: 'Persuade popular mayors and veterans to run for Congress.', capital: 2, funds: 3, cooldown: 4, result: 'Candidate quality +1 (more House & Senate seats) \u00b7 unity +1' },
  { id: 'ad_blitz', label: 'Launch Issue Ad Blitz', text: 'Saturate swing-state airwaves with your record.', capital: 0, funds: 6, cooldown: 3, result: 'Momentum +0.8 \u00b7 approval +0.3 \u00b7 Swing States +2', risk: 0.2 },
  { id: 'endorsements', label: 'Lock In Key Endorsements', text: 'Unions, sheriffs, governors and local leaders sign on.', capital: 3, funds: 0, cooldown: 4, result: 'Endorsements +1 \u00b7 momentum +0.6 \u00b7 Base +2 \u00b7 unity +1' },
  { id: 'barnstorm', label: 'Barnstorming Tour', text: 'Ten states in ten days. Campaign season only.', capital: 1, funds: 4, cooldown: 2, result: 'Momentum +1 \u00b7 Swing States +2', seasonOnly: true },
];
export function previewElectionAction(g: GameState, id: string) {
  const a = ELECTION_ACTIONS.find((x) => x.id === id); if (!a) return null; const c = b4(g).campaign; const cd = c.cooldowns[id] ?? -99; const ready = cd <= g.turn; const season = inCampaignSeason(g);
  const reason = g.office !== 'president' ? 'President only' : a.seasonOnly && !season ? 'Campaign season only' : !ready ? 'Ready in ' + (cd - g.turn) + ' mo' : g.capital < a.capital ? 'Needs ' + a.capital + ' capital' : !meets(g.funds, a.funds, 1) ? 'Needs $' + a.funds + 'm' : '';
  return { ...a, ready, season, boost: season ? SEASON_BOOST : 1, allowed: !reason, reason };
}
function grp(g: GameState, k: GroupId, v: number) { const o = b3(g).ops.groups; o[k] = clamp((o[k] ?? 0) + v, -25, 25); }
export function performElectionAction(g: GameState, id: string): { ok: boolean; text: string } {
  const pv = previewElectionAction(g, id); if (!pv) return { ok: false, text: 'Unknown action.' }; if (!pv.allowed) return { ok: false, text: pv.reason };
  const c = b4(g).campaign; const k = pv.boost; g.capital -= pv.capital; g.funds = Math.max(0, g.funds - (pv.funds)); c.cooldowns[id] = g.turn + pv.cooldown;
  const mom = (v: number) => { c.momentum = clamp(c.momentum + v * k * Math.max(0.2, 1 - c.momentum / 12), 0, 10); }; // diminishing returns when stacked
  if (pv.risk && next(g.rng) < pv.risk) { if (id === 'donor_retreat') { g.funds = clamp(g.funds + 3, 0, FUNDS_CAP); g.scandal = clamp(g.scandal + 4, 0, 100); } else { g.media = clamp(g.media - 2, -50, 50); mom(0.5); } log(g, pv.label + ' drew bad press.'); return { ok: true, text: pv.label + ' drew bad press, but still helped a little.' }; }
  switch (id) {
    case 'grassroots': g.funds = clamp(g.funds + 2 * k, 0, FUNDS_CAP); grp(g, 'youth', 1); break;
    case 'donor_retreat': g.funds = clamp(g.funds + 4.5 * k, 0, FUNDS_CAP); g.integrity = clamp(g.integrity - 1, 0, 100); break;
    case 'field_offices': c.fieldOffices = Math.min(5, c.fieldOffices + 1); mom(0.6); grp(g, 'swingStates', 2); break;
    case 'registration': c.registration = Math.min(5, c.registration + 1); mom(0.3); grp(g, 'youth', 2); break;
    case 'recruit': c.candidates = Math.min(5, c.candidates + 1); g.partyUnity = clamp(g.partyUnity + 1, 0, 100); break;
    case 'ad_blitz': mom(0.8); g.approval = clamp(g.approval + 0.3, 5, 95); grp(g, 'swingStates', 2); break;
    case 'endorsements': c.endorsements = Math.min(5, c.endorsements + 1); mom(0.6); grp(g, 'base', 2); g.partyUnity = clamp(g.partyUnity + 1, 0, 100); break;
    case 'barnstorm': mom(1); grp(g, 'swingStates', 2); break;
  }
  log(g, 'Election Office: ' + pv.label + '.'); return { ok: true, text: pv.label + ': ' + pv.result + (k > 1 ? ' (campaign season x1.5)' : '') };
}
export type DebateStyle = 'attack' | 'policy' | 'relatable';
export const DEBATE_STYLES: Record<DebateStyle, string> = { attack: 'Go on the attack', policy: 'Stay presidential on policy', relatable: 'Talk to kitchen tables' };
export function debateAvailable(g: GameState) { const ne = nextElection(g); return g.office === 'president' && ne.kind === 'president' && ne.year === g.year && (g.month === 9 || g.month === 10) && !b4(g).campaign.debates.includes(g.turn); }
export function debate(g: GameState, style: DebateStyle): { ok: boolean; text: string } {
  if (!debateAvailable(g)) return { ok: false, text: 'No debate this month.' }; const c = b4(g).campaign; c.debates.push(g.turn);
  const skill = (style === 'attack' ? g.media / 25 : style === 'policy' ? (g.integrity - 50) / 25 : (g.approval - 45) / 10) + (next(g.rng) - 0.45) * 3; const won = skill > 0;
  c.momentum = clamp(c.momentum + (won ? 2 : -1.5), 0, 10); g.approval = clamp(g.approval + (won ? 1 : -1), 5, 95); if (won) b4(g).wins.push({ label: 'Debate win', turn: g.turn });
  addHeadline(g, 'election', won ? 'DEBATE: Snap polls call it for the White House ticket' : 'DEBATE: Rough night for the White House ticket');
  return { ok: won, text: won ? 'Snap polls say you won the debate: momentum +2.' : 'The debate went badly: momentum \u22121.5.' };
}
/** Voter-group affinity of a bill: drives both the suggestions and what happens to those groups when it becomes law. */
export function billGroupAffinity(t: CatalogBill, party: string): Partial<Record<GroupId, number>> {
  const has = (s: string) => t.effects.some((e) => e.s === s && e.v > 0); const a: Partial<Record<GroupId, number>> = {}; const add = (k: GroupId, v: number) => { a[k] = (a[k] ?? 0) + v; };
  if (has('businessConf') || has('stockIndex') || t.category === 'business') add('business', 2);
  if (t.category === 'technology' || has('housingAfford') || /College|Student|Child|Climate|Clean|Internet|Apps/i.test(t.title)) add('youth', 2);
  if (/Medicare|Social Security|Drug|Prescription|Veteran|Hospital|Retirement|Health/i.test(t.title)) add('seniors', 3);
  if (has('manufacturing') || has('consumerConf') || t.effects.some((e) => e.s === 'unemployment' && e.v < 0) || t.effects.some((e) => e.s === 'inflation' && e.v < 0)) add('swingStates', 3);
  if (Math.abs(t.position) < 0.25 || has('integrity')) add('independents', 2);
  const pc = partyCentre(party as 'D'); if (pc !== 0 && Math.sign(t.position) === Math.sign(pc) && Math.abs(t.position) >= 0.3) add('base', 3);
  if (pc !== 0 && Math.sign(t.position) === -Math.sign(pc) && Math.abs(t.position) >= 0.3) add('base', -2);
  return a;
}
/** "Bills That Help Your Chances": targets your weakest voter groups with bills you can still pass. */
export function billSuggestions(g: GameState, n = 4) {
  const ab = approvalBreakdown(g); const groups = (Object.keys(GROUP_LABEL) as GroupId[]).map((k) => ({ k, v: ab[k] })).sort((x, y) => x.v - y.v); const weak = groups.slice(0, 3);
  const enacted = new Set(b3(g).legis.enacted); const moving = new Set(activePlayerBills(g).map((b) => b.templateId));
  const scored = BILLS3.filter((t) => !enacted.has(t.id) && !moving.has(t.id)).map((t) => {
    const aff = billGroupAffinity(t, g.settings.party); const appr = t.effects.find((e) => e.s === 'approval')?.v ?? 0; const odds = inspectBill(g, t.id)?.liveOdds ?? 50;
    let score = appr * 1.5 + odds / 25; const hit: GroupId[] = []; for (const w of weak) { const v = aff[w.k] ?? 0; if (v > 0) { score += v * (1 + (55 - w.v) / 20); hit.push(w.k); } }
    const lift = r1(clamp(appr * 0.6 + hit.length * 1.2 + (aff.swingStates ?? 0) * 0.3, 0.5, 6));
    return { id: t.id, title: t.title, category: t.category, odds, score, hit, lift, reason: (hit.length ? 'Boosts ' + hit.map((k) => GROUP_LABEL[k]).join(' & ') : 'Broad appeal') + ' (+' + lift + '% swing-state polling)' };
  }).filter((x) => x.hit.length > 0 || x.score > 6).sort((a, b) => b.score - a.score);
  const out: typeof scored = []; const cats = new Set<string>(); for (const x of scored) { if (out.length >= n) break; if (cats.has(x.category) && scored.length > n * 2) continue; cats.add(x.category); out.push(x); }
  return { weakest: weak.map((w) => ({ id: w.k, label: GROUP_LABEL[w.k], value: Math.round(w.v) })), bills: out };
}
setLawHook((g, t) => { const aff = billGroupAffinity(t, g.settings.party); for (const [k, v] of Object.entries(aff)) grp(g, k as GroupId, (v ?? 0) * 0.7); const c = b4(g).campaign; c.momentum = clamp(c.momentum + 0.3, 0, 10); b4(g).wins.push({ label: t.title, turn: g.turn }); });

/* ---------------- 22nd Amendment: successor continuation ---------------- */
export function transitionDue(g: GameState) { if (g.dynasty?.interactive && g.settings.fullGameUnlocked && (g.dynasty.pending || g.dynasty.closed || g.dynasty.terms.length >= 3)) return false; return g.office === 'president' && !g.gameOver && !canSeekReelection(g) && g.year % 4 === 0 && g.month <= 10; }
function rname(g: GameState, used: Set<string>) { for (let i = 0; i < 20; i++) { const n = PRES_FIRST[Math.floor(next(g.rng) * PRES_FIRST.length)] + ' ' + PRES_LAST[Math.floor(next(g.rng) * PRES_LAST.length)]; if (!used.has(n)) { used.add(n); return n; } } return 'Jordan Ellis'; }
export function successorCandidates(g: GameState): Successor[] {
  const used = new Set<string>([g.settings.playerName]); const vpP = g.people.find((p) => p.id === g.cabinet['Vice President']); const vp = vpP?.name ?? rname(g, used); used.add(vp);
  const home = STATES.filter((s) => (g.settings.party === 'R' ? s.lean < -3 : s.lean > 3)); const st = home.length ? home[Math.floor(next(g.rng) * home.length)] : STATE_BY_CODE.PA;
  return [
    { id: 'vp', name: vp, title: 'Vice President', trait: 'Continuity', perks: ['Inherits your coalition: unity +5', 'Approval carries over +2', 'Election edge +1.5'], edge: 1.5 },
    { id: 'governor', name: rname(g, used), title: 'Governor of ' + st.name, trait: 'Fresh face', perks: ['Fresh start: approval at least 52%', 'Strong if you are unpopular: edge up to +3', 'Washington outsider: Hill relations \u22125'], edge: g.approval < 45 ? 3 : 1 },
    { id: 'leader', name: rname(g, used), title: 'Senate Majority Leader', trait: 'Dealmaker', perks: ['Hill relations +12', '+6 political capital on day one', 'Election edge +0.5'], edge: 0.5 },
  ];
}
export function ensureTransition(g: GameState) { if (!transitionDue(g)) return null; const s = b4(g); if (!s.transition || g.turn - s.transition.offeredTurn > 14) s.transition = { offeredTurn: g.turn, candidates: successorCandidates(g), chosen: null, seen: false }; return s.transition; }
export function endorseSuccessor(g: GameState, id: Successor['id']): { ok: boolean; text: string } {
  const t = ensureTransition(g) ?? b4(g).transition; if (!t) return { ok: false, text: 'No transition is underway.' }; const c = t.candidates.find((x) => x.id === id); if (!c) return { ok: false, text: 'Unknown candidate.' };
  t.chosen = c; t.seen = true; log(g, 'You endorsed ' + c.title + ' ' + c.name + ' to succeed you.'); addHeadline(g, 'election', 'PRESIDENT ENDORSES ' + c.name.toUpperCase() + ' AS SUCCESSOR'); return { ok: true, text: 'You endorsed ' + c.name + '. Win the November election to keep governing.' };
}
export function retireToLibrary(g: GameState): { ok: boolean; text: string } { g.gameOver = true; g.endReason = 'Retired to the Presidential Library after two terms'; const s = b4(g); const cur = s.presidents[s.presidents.length - 1]; if (cur) cur.to = g.year; log(g, 'You chose to retire to your Presidential Library.'); recordLegacyRetirement(g); return { ok: true, text: 'Your presidency is complete. Your library awaits.' }; }
export function successorEdge(g: GameState) { const t = b4(g).transition; return t?.chosen ? t.chosen.edge : 0; }
/** Called on Inauguration Day when your endorsed successor won: the nation carries on with a new President. */
export function swearInSuccessor(g: GameState) {
  const s = b4(g); const t = s.transition; if (!t?.chosen) return false; const c = t.chosen; const [first, ...rest] = c.name.split(' ');
  const prev = s.presidents[s.presidents.length - 1]; if (prev) prev.to = g.year; s.presidents.push({ name: c.name, from: g.year, to: null });
  const pr = g.settings.profile; if (pr) g.settings.profile = { ...pr, firstName: first, lastName: rest.join(' ') || first, address: 'name' }; g.settings.playerName = c.name;
  g.termsWonPresident = 1; g.inheritedMonths = 0; g.approval = clamp(Math.max(g.approval, 50) + (c.id === 'vp' ? 2 : 0), 5, 95); if (c.id === 'governor') { g.approval = Math.max(g.approval, 52); g.congressRel = clamp(g.congressRel - 5, -50, 50); }
  if (c.id === 'vp') g.partyUnity = clamp(g.partyUnity + 5, 0, 100); if (c.id === 'leader') { g.congressRel = clamp(g.congressRel + 12, -50, 50); g.capital = clamp(g.capital + 6, 0, 40); }
  s.transition = null; s.campaign.momentum *= 0.3; g.promotion = { title: 'President ' + (rest.join(' ') || first), text: c.name + ' took the oath of office. Same nation, same Congress, a fresh two-term clock.', turn: g.turn, chapter: 'Chapter ' + (s.presidents.length + 4) + ': A New Administration' };
  addHeadline(g, 'election', 'PRESIDENT ' + c.name.toUpperCase() + ' SWORN IN'); log(g, c.name + ' was sworn in as President.'); return true;
}
/** Monthly Build 4 step: decay, field offices, auto-endorse if a term-limited President never chose. */
export function stepBuild4(g: GameState) {
  if (g.office !== 'president') return; const s = b4(g); const c = s.campaign; c.momentum = clamp(c.momentum * 0.92, 0, 10);
  if (c.fieldOffices) { const sw = projectedMap(g).swingStates.slice(0, 6); for (const x of sw) g.states[x.code].campaign += 0.04 * c.fieldOffices; }
  s.wins = s.wins.filter((w) => g.turn - w.turn < 12);
  const t = ensureTransition(g); if (t && !t.chosen && g.month >= 10) { endorseSuccessor(g, 'vp'); log(g, 'With no endorsement from you, the party nominated the Vice President.'); }
}
export function afterElection(g: GameState) { const c = b4(g).campaign; c.momentum *= 0.4; c.candidates = Math.floor(c.candidates / 2); }
