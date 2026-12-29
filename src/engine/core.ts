import { migrateEndings, recordFinalEnding } from './endings';
import { capitalIncome, fundsIncome, stepBuild4, swearInSuccessor, afterElection, b4 } from './build4';
import type { GameState, GameSettings, Effect, Bill, Office, PartyId, Objective, Person, Ideology } from './types';
import { delegateCurrentInbox, deliverRoutineMail } from './delegation';
import { ISSUES } from './types';
import { makeRng, next, pick, gauss, clamp, chance, int, type Rng } from './rng';
import { initialEconomy, stepEconomy, BASE_BUDGET } from './economy';
import { generateCongress, advanceBill, overrideVeto, control, reelect, rollCall, partyCentre, districtLean } from './congress';
import { refreshPolls, simulateGeneral, raceMargin, nationalEnvironment } from './elections';
import { buildCabinet, makePerson, stepCabinet, remember, person, needsConfirmation } from './people';
import { STATES, STATE_BY_CODE } from './data/states';
import { PARTIES, FOREIGN, FACTIONS, COALITIONS, SUMMITS, CABINET_ROLES } from './data/static';
import { loadContent } from '../content/loader';
import { initStateGov, stepGovernor } from './governor';
import { evaluateAchievements } from './achievements';
import { surprise, addHeadline } from './retention';
import { stepBuild3, b3 } from './build3';
import { ensureScenariosRegistered } from './scenarios/library';
import { beginDynastyTurn, dynastyInauguration, endDynastyTurn, recordLegacyDecision, resolveDynastyEvent, noteAutomaticSuccessor } from './dynasty';
import { stepScenarioExpansion } from './scenarios/engine';
import { enableVoters, reactToBill, reactToBudget, reactToEffects, reactToMeasure, stepVoters, voterApprovalEffect } from './voters';
import { BILL_BY_ID as CATALOG_BILLS } from './build3';
import { categoryIssue } from './voters';
ensureScenariosRegistered();
export const SAVE_VERSION = 2;
export const HARDNESS = { accessible: 0.7, standard: 1, hardcore: 1.4 } as const;
export const SCENARIOS: Record<GameSettings['scenario'], { title: string; blurb: string; office: Office; year: number; month: number }> = {
  citizen: { title: 'Ordinary Citizen', blurb: 'Enter politics from nothing and run for the House.', office: 'citizen', year: 2027, month: 1 },
  representative: { title: 'New US Representative', blurb: 'Freshly elected to the House. Build a record.', office: 'representative', year: 2027, month: 1 },
  senator: { title: 'US Senator', blurb: 'A Senate seat and national ambitions.', office: 'senator', year: 2027, month: 1 },
  governor: { title: 'State Governor', blurb: 'Run a state, then aim higher.', office: 'governor', year: 2027, month: 1 },
  candidate: { title: 'Presidential Candidate', blurb: 'Primaries start next month. Win 270.', office: 'candidate', year: 2027, month: 12 },
  president: { title: 'Newly Inaugurated President', blurb: 'Day one in the Oval Office.', office: 'president', year: 2029, month: 1 },
  crisis: { title: 'National Crisis', blurb: 'Inaugurated as a bank run and port shutdown hit at once.', office: 'president', year: 2029, month: 1 },
};
export const MODES: Record<GameSettings['mode'], string> = { career: 'Career Mode', presidential: 'Presidential Mode', campaign: 'Election Campaign Mode', crisis: 'Crisis Mode', historical: 'Historical Scenario Mode', sandbox: 'Sandbox Mode', customParty: 'Custom Party Mode', hardcore: 'Hardcore Realism Mode' };
export const HISTORICAL: Record<string, { title: string; apply: (g: GameState) => void }> = {
  depression: { title: 'Great Depression-style collapse (fictionalized)', apply: (g) => { g.economy.unemployment = 14; g.economy.gdpGrowth = -4; g.economy.stockIndex = 2500; g.economy.consumerConf = 60; g.economy.cycle = -2.5; } },
  stagflation: { title: '1970s-style stagflation (fictionalized)', apply: (g) => { g.economy.inflation = 9; g.economy.expectedInflation = 7; g.economy.energyPrice = 140; g.economy.unemployment = 7; } },
  crash2008: { title: '2008-style financial crash (fictionalized)', apply: (g) => { g.economy.gdpGrowth = -3; g.economy.unemployment = 8; g.economy.stockIndex = 3500; g.economy.cycle = -2; g.scheduled.push({ eventId: 'cr-bank-1', turn: 0 }); } },
  standoff: { title: '1962-style superpower standoff (fictionalized)', apply: (g) => { g.stability = 35; const r = g.foreign.find((f) => f.id === 'russia'); if (r) r.relation = -85; } },
};
export function blankIdeology(v: number): Ideology { const r = {} as Ideology; for (const i of ISSUES) r[i] = v; return r; }
export function partyOf(g: GameState) { return g.settings.party === 'C' && g.settings.customParty ? g.settings.customParty : PARTIES[g.settings.party as Exclude<PartyId, 'C'>]; }
const rngOf = (g: GameState): Rng => g.rng;
export function newGame(input: Partial<GameSettings> & { scenario: GameSettings['scenario'] }, historical?: string): GameState {
  const settings: GameSettings = { mode: 'career', difficulty: 'standard', seed: 1, splitMeNe: true, homeState: 'PA', playerName: 'Alex Morgan', party: 'D', fullGameUnlocked: true, ...input };
  if (settings.mode === 'hardcore') settings.difficulty = 'hardcore';
  if (settings.mode === 'customParty' && !settings.customParty) settings.party = 'T';
  const rng = makeRng(settings.seed); const sc = SCENARIOS[settings.scenario];
  const pc = settings.party === 'C' && settings.customParty ? settings.customParty : PARTIES[settings.party as Exclude<PartyId, 'C'>];
  const g = {
    version: SAVE_VERSION, settings, rng, turn: 0, year: sc.year, month: sc.month, office: sc.office, officeSince: 0, termsWonPresident: sc.office === 'president' ? 1 : 0, monthsAsPresident: 0, inheritedMonths: 0,
    playerIdeology: { ...pc.ideology }, approval: sc.office === 'president' ? 54 : 45, capital: settings.difficulty === 'accessible' ? 14 : settings.difficulty === 'hardcore' ? 6 : 10, funds: sc.office === 'citizen' ? 1 : 4,
    integrity: 60, scandal: 0, media: 0, partyUnity: 65, congressRel: 0, economy: initialEconomy(), budget: { ...BASE_BUDGET }, budgetPassedYear: sc.year - 1, shutdown: false, filibusterActive: true,
    legislators: [], people: [], cabinet: {}, justices: [], bills: [], laws: [], executiveOrders: [], cases: [],
    foreign: FOREIGN.map(([id, name, relation, tradeBn, sanctions, ally, military, nuclear, cyberThreat, stability]) => ({ id, name, relation, tradeBn, sanctions, ally, military, nuclear, cyberThreat, stability })),
    stability: 65, cyber: 55, intel: 60, deterrence: 80, factions: (FACTIONS[settings.party === 'D' || settings.party === 'R' ? settings.party : 'X']).map(([id, name, ideology]) => ({ id, name, ideology, support: 60 })),
    coalitions: COALITIONS.map(([id, name, share, lean]) => ({ id, name, share, lean, support: 50 })), states: Object.fromEntries(STATES.map((s) => [s.code, { code: s.code, govParty: (s.lean > 0 ? 'D' : 'R') as PartyId, poll: 0, campaign: 0 }])),
    nationalMargin: 0, opponentStrength: gauss(rng) * 1.5, inbox: [], scheduled: [], seen: {}, activeCrises: [], elections: [], primaryDelegates: 0, runningMate: null, objectives: [], log: [], history: [],
    impeached: false, gameOver: false, endReason: '', legacy: 0, stats: { lawsPassed: 0, billsFailed: 0, vetoes: 0, overrides: 0, eos: 0, eosStruck: 0, crisesResolved: 0, leaks: 0, resignations: 0, shutdowns: 0, nominationsConfirmed: 0, nominationsRejected: 0 },
  } as GameState;
  const natD = settings.party === 'D' ? 0.5 : settings.party === 'R' ? -0.5 : 0; g.legislators = generateCongress(rng, natD);
  const lean = partyCentre(settings.party);
  buildCabinet(g, rng, sc.office === 'president' ? lean : -lean);
  for (let i = 0; i < 9; i++) { const p = makePerson(rng, 'justice', i < 6 ? 0.5 : -0.5); g.people.push(p); g.justices.push(p.id); }
  for (const k of ['journalist', 'journalist', 'journalist', 'donor', 'donor', 'rival', 'rival', 'rival'] as const) g.people.push(makePerson(rng, k, k === 'rival' ? lean : 0));
  for (const f of g.foreign) g.people.push({ ...makePerson(rng, 'foreignLeader', 0, f.name), role: 'Leader of ' + f.name });
  if (settings.scenario === 'crisis') { g.scheduled.push({ eventId: 'cr-bank-1', turn: 0 }, { eventId: 'cr-supply-1', turn: 1 }); g.economy.gdpGrowth = 0.4; g.economy.consumerConf = 82; }
  if (historical && HISTORICAL[historical]) HISTORICAL[historical].apply(g);
  g.achievements = []; g.newAchievements = []; if (g.office === 'governor') g.stateGov = initStateGov(g); if (g.office === 'senator') g.profile = 10; if (g.office === 'representative') g.committee = 'Energy and Commerce';
  b3(g); enableVoters(g); migrateEndings(g); g.objectives = makeObjectives(g); refreshPolls(g); log(g, 'Welcome, ' + settings.playerName + '. ' + sc.blurb); return g;
}
export function log(g: GameState, s: string) { g.log.unshift(g.year + '-' + String(g.month).padStart(2, '0') + ': ' + s); if (g.log.length > 200) g.log.length = 200; }
export function hardness(g: GameState) { return HARDNESS[g.settings.difficulty]; }
export function applyEffects(g: GameState, effects: Effect[], scale = 1) {
  const h = hardness(g);
  for (const e of effects) {
    const v = e.v * scale * (e.v < 0 ? h : 1 / Math.sqrt(h));
    if (e.rel) { const f = g.foreign.find((x) => x.id === e.rel); if (f) f.relation = clamp(f.relation + v, -100, 100); continue; }
    if (e.tension) { const T = (g as GameState & { b3?: { security: { tension: Record<string, number> } } }).b3?.security.tension; if (T) T[e.tension] = clamp((T[e.tension] ?? 30) + e.v * scale, 0, 100); continue; }
    if (e.faction) { const f = g.factions.find((x) => x.id === e.faction); if (f) f.support = clamp(f.support + v, 0, 100); else g.partyUnity = clamp(g.partyUnity + v * 0.3, 0, 100); continue; }
    const ec = g.economy;
    switch (e.s) {
      case 'approval': g.approval = clamp(g.approval + v, 5, 95); break; case 'capital': g.capital = clamp(g.capital + v, 0, 40); break; case 'funds': g.funds = clamp(g.funds + v, 0, 100); break;
      case 'gdpGrowth': ec.shock += v; break; case 'inflation': ec.inflation = clamp(ec.inflation + v, -2, 15); break; case 'unemployment': ec.unemployment = clamp(ec.unemployment + v, 2.5, 18); break;
      case 'deficitBn': g.budget.other += v / 2; break; case 'consumerConf': ec.consumerConf = clamp(ec.consumerConf + v, 40, 140); break; case 'businessConf': ec.businessConf = clamp(ec.businessConf + v, 40, 140); break;
      case 'stockIndex': ec.stockIndex = Math.max(500, ec.stockIndex + v); break; case 'energyPrice': ec.energyPrice = clamp(ec.energyPrice + v, 20, 200); break;
      case 'housingAfford': ec.housingAfford = clamp(ec.housingAfford + v, 30, 140); break; case 'manufacturing': ec.manufacturing = clamp(ec.manufacturing + v, 35, 65); break;
      case 'stability': g.stability = clamp(g.stability + v, 0, 100); break; case 'cyber': g.cyber = clamp(g.cyber + v, 0, 100); break; case 'intel': g.intel = clamp(g.intel + v, 0, 100); break;
      case 'partyUnity': g.partyUnity = clamp(g.partyUnity + v, 0, 100); break; case 'integrity': g.integrity = clamp(g.integrity + v, 0, 100); break; case 'scandal': g.scandal = clamp(g.scandal + v, 0, 100); break;
      case 'media': g.media = clamp(g.media + v, -50, 50); break; case 'congressRel': g.congressRel = clamp(g.congressRel + v, -50, 50); break;
    }
  }
}
export function eventFor(id: string) { return loadContent().events[id]; }
/** Resolve an inbox event with option index. */
export function choose(g: GameState, eventId: string, idx: number): boolean {
  const i = g.inbox.findIndex((p) => p.eventId === eventId); if (i < 0) return false; const ev = eventFor(eventId); const opt = ev?.options[idx]; if (!ev || !opt) return false;
  g.inbox.splice(i, 1); applyEffects(g, opt.effects); resolveDynastyEvent(g, eventId, idx); reactToEffects(g, ev.title + ': ' + opt.label, opt.effects); log(g, ev.title + ': ' + opt.label);
  const impact = opt.effects.reduce((a, e) => a + Math.abs(e.v), 0);
  recordLegacyDecision(g, { kind: 'event', eventId, title: ev.title, choice: opt.label, weight: Math.min(12, 1 + impact / 3) + (ev.category === 'crisis' ? 4 : 0) + (eventId.startsWith('lg-') ? 3 : 0) });
  const rng = rngOf(g);
  if (ev.source === 'Cabinet' || ev.source === 'Chief of Staff') { const ids = Object.values(g.cabinet).filter(Boolean) as string[]; const p = person(g, pick(rng, ids)); if (p) remember(p, g.turn, ev.title + ': ' + opt.label, idx === 0 ? 0.1 : -0.05); }
  if (ev.source === 'Media') { const j = g.people.find((p) => p.kind === 'journalist'); if (j) remember(j, g.turn, opt.label, opt.effects.some((e) => e.s === 'media' && e.v > 0) ? 0.2 : -0.2); }
  if (ev.source === 'Lobbyists') { const d = g.people.find((p) => p.kind === 'donor'); if (d) remember(d, g.turn, opt.label, opt.effects.some((e) => e.s === 'integrity' && e.v > 0) ? -0.3 : 0.3); }
  if (eventId === 'cr-scotus-2') confirmJustice(g, idx === 0 ? 1.4 : 0.7);
  if (opt.next) g.scheduled.push({ eventId: opt.next, turn: g.turn + (opt.delay ?? 1) });
  else if (ev.category === 'crisis') { g.stats.crisesResolved++; g.activeCrises = g.activeCrises.filter((c) => c.id !== ev.crisis); }
  evaluateAchievements(g); return true;
}
function confirmJustice(g: GameState, ideoMul: number) {
  const rng = rngOf(g); const nominee = makePerson(rng, 'justice', clamp(partyCentre(g.settings.party) * ideoMul, -1, 1));
  const b = mkBill(g, 'Confirmation of Justice ' + nominee.name, 'justice', nominee.ideology * 0.6, 0, 0); const r = rollCall(g, b, 'senate', rng, true);
  if (r.passed) { const out = pick(rng, g.justices); g.justices = g.justices.map((j) => (j === out ? nominee.id : j)); g.people.push(nominee); g.stats.nominationsConfirmed++; g.stats.justicesConfirmed = (g.stats.justicesConfirmed ?? 0) + 1; log(g, 'Senate confirmed ' + nominee.name + ' to the Supreme Court ' + r.yes + '-' + r.no + '.'); }
  else { g.stats.nominationsRejected++; g.approval -= 2; log(g, 'Senate rejected the Supreme Court nominee ' + r.yes + '-' + r.no + '.'); }
}
export function courtLean(g: GameState): number { const js = g.justices.map((id) => person(g, id)).filter(Boolean) as Person[]; return js.reduce((a, p) => a + p.ideology, 0) / Math.max(1, js.length); }
function mkBill(g: GameState, title: string, issue: Bill['issue'], position: number, costBn: number, revenueBn: number, reconciliation = false, sponsor: Bill['sponsor'] = 'player'): Bill {
  return { id: 'bill-' + g.turn + '-' + g.bills.length + '-' + int(rngOf(g), 100, 999), title, issue, position, costBn, revenueBn, reconciliation, sponsor, stage: 'drafted', amendments: 0, lobbying: {}, history: [], effects: [], introducedTurn: g.turn };
}
export function canLegislate(g: GameState) { return g.office === 'president' || g.office === 'representative' || g.office === 'senator'; }
export function proposeBill(g: GameState, templateId: string): Bill | null {
  if (!canLegislate(g) || g.capital < 2) return null; const t = loadContent().bills.find((b) => b.id === templateId); if (!t) return null;
  if (g.bills.some((b) => b.templateId === templateId && !['law', 'failed', 'vetoed'].includes(b.stage))) return null;
  const pc = partyCentre(g.settings.party); const pos = Math.sign(t.position) === Math.sign(pc) || pc === 0 ? t.position : t.position;
  const b = mkBill(g, t.title, t.issue, pos, t.costBn, t.revenueBn, t.reconciliation); b.templateId = t.id; b.effects = t.effects; g.capital -= 2; g.bills.push(b); log(g, 'Introduced: ' + b.title); return b;
}
export function draftCustomBill(g: GameState, title: string, issue: Bill['issue'], position: number, costBn: number): Bill | null { if (!canLegislate(g) || g.capital < 3) return null; g.capital -= 3; const b = mkBill(g, title, issue, clamp(position, -1, 1), costBn, 0); b.effects = [{ s: 'approval', v: 1 }]; g.bills.push(b); return b; }
function enact(g: GameState, b: Bill) {
  recordLegacyDecision(g, { kind: 'law', title: b.title, choice: '', weight: b.sponsor === 'player' ? 8 : 4 });
  b.stage = b.stage === 'vetoed' ? 'overridden' : 'law'; g.laws.push(b.title); reactToBill(g, b, false, b.templateId && CATALOG_BILLS[b.templateId] ? categoryIssue(CATALOG_BILLS[b.templateId].category) : b.issue); g.stats.lawsPassed++; applyEffects(g, b.effects); g.budget.other += (b.costBn - b.revenueBn) * 0.5;
  if (b.sponsor === 'player') g.playerIdeology[b.issue] = clamp(g.playerIdeology[b.issue] * 0.9 + b.position * 0.1, -1, 1);
  if (b.sponsor !== 'player' && chance(rngOf(g), 0.4)) g.cases.push({ id: 'case-' + b.id, subject: b.title, position: b.position, strength: 0.7, filedTurn: g.turn, resolveTurn: g.turn + 6, kind: 'law', refId: b.id });
  log(g, 'Signed into law: ' + b.title);
}
export function signBill(g: GameState, id: string): boolean { const b = g.bills.find((x) => x.id === id && x.stage === 'desk'); if (!b) return false; enact(g, b); return true; }
export function vetoBill(g: GameState, id: string): boolean {
  const b = g.bills.find((x) => x.id === id && x.stage === 'desk'); if (!b || g.office !== 'president') return false; b.stage = 'vetoed'; g.stats.vetoes++; reactToBill(g, b, true); log(g, 'Vetoed: ' + b.title); recordLegacyDecision(g, { kind: 'veto', title: b.title, choice: '', weight: 5 });
  if (overrideVeto(g, b, rngOf(g))) { g.stats.overrides++; g.approval -= 2; enact(g, b); log(g, 'Congress overrode your veto of ' + b.title + ' (2/3 in both chambers).'); } return true;
}
export function issueEO(g: GameState, id: string): boolean {
  if (g.office !== 'president' || g.capital < 1) return false; const t = loadContent().eos.find((e) => e.id === id); if (!t || g.executiveOrders.some((e) => e.id === id && e.active)) return false;
  g.capital -= 1; g.executiveOrders.push({ id, title: t.title, position: t.position, turn: g.turn, active: true }); applyEffects(g, t.effects); g.stats.eos++; reactToMeasure(g, t.title, t.issue, t.position, 0.6, 'order'); log(g, 'Executive order signed: ' + t.title); recordLegacyDecision(g, { kind: 'order', title: t.title, choice: '', weight: 4 });
  if (chance(rngOf(g), 0.3 + Math.abs(t.position) * 0.5)) g.cases.push({ id: 'case-' + id + '-' + g.turn, subject: t.title, position: t.position, strength: t.strength, filedTurn: g.turn, resolveTurn: g.turn + int(rngOf(g), 3, 6), kind: 'eo', refId: id });
  return true;
}
/** Probability a court strikes down a measure: weaker legal footing and ideological distance from the Court raise it. */
export function strikeProbability(strength: number, position: number, lean: number): number { return clamp(0.55 - strength * 0.55 + Math.abs(position - lean) * 0.35, 0.02, 0.95); }
export function setBudget(g: GameState, patch: Partial<GameState['budget']>) { if (g.office !== 'president') return false; const before = { ...g.budget }; Object.assign(g.budget, patch); reactToBudget(g, before); return true; }
export function replaceCabinet(g: GameState, role: string): { ok: boolean; text: string } {
  if (g.office !== 'president' || g.capital < 2) return { ok: false, text: 'Not enough political capital.' }; const rng = rngOf(g); const old = person(g, g.cabinet[role]); if (old) { old.active = false; remember(old, g.turn, 'fired', -1); }
  g.capital -= 2; const p = makePerson(rng, 'cabinet', partyCentre(g.settings.party), role); g.people.push(p);
  if (needsConfirmation(role)) { const b = mkBill(g, 'Confirm ' + p.name, 'federalism', p.ideology * 0.5, 0, 0); const r = rollCall(g, b, 'senate', rng, true); if (!r.passed) { g.stats.nominationsRejected++; g.cabinet[role] = null; return { ok: false, text: 'Senate rejected ' + p.name + ' ' + r.yes + '-' + r.no + '. The post is vacant.' }; } g.stats.nominationsConfirmed++; }
  g.cabinet[role] = p.id; log(g, p.name + ' is the new ' + role + '.'); return { ok: true, text: p.name + ' confirmed as ' + role + '.' };
}
export function diplomacy(g: GameState, id: string, action: 'visit' | 'sanction' | 'trade' | 'aid'): boolean {
  const f = g.foreign.find((x) => x.id === id); if (!f || g.office !== 'president' || g.capital < 1) return false; g.capital -= 1; const lead = g.people.find((p) => p.kind === 'foreignLeader' && p.role === 'Leader of ' + f.name);
  if (action === 'visit') { f.relation = clamp(f.relation + 6, -100, 100); g.stability = clamp(g.stability + 1, 0, 100); }
  if (action === 'sanction') { f.sanctions = !f.sanctions; f.relation = clamp(f.relation + (f.sanctions ? -15 : 8), -100, 100); f.tradeBn *= f.sanctions ? 0.8 : 1.1; }
  if (action === 'trade') { if (f.relation < 20) return false; f.tradeBn *= 1.08; g.economy.shock += 0.1; f.relation += 3; }
  if (action === 'aid') { f.stability = clamp(f.stability + 6, 0, 100); f.relation += 4; g.budget.other += 5; }
  if (lead) remember(lead, g.turn, action, action === 'sanction' ? -0.5 : 0.3); log(g, 'Diplomacy with ' + f.name + ': ' + action); recordLegacyDecision(g, { kind: 'diplomacy', title: f.name, choice: action, weight: 2 }); return true;
}
export function campaignIn(g: GameState, code: string): boolean { if (Math.round(g.funds * 10) < 10 || !g.states[code]) return false; g.funds = Math.max(0, g.funds - (1)); g.states[code].campaign += 1.5; return true; }
export function fundraise(g: GameState) { g.funds = clamp(g.funds + 2 + g.factions.find((f) => f.id === 'donors')!.support / 50, 0, 60); g.approval -= 0.5; }
export function chooseRunningMate(g: GameState, id: string) { const p = person(g, id); if (!p) return false; g.runningMate = id; g.approval += p.popularity * 2; return true; }
export function declareCandidacy(g: GameState, target: 'house' | 'senate' | 'governor' | 'president'): boolean {
  if (target === 'president') { if (g.office === 'president' || g.office === 'candidate' || g.office === 'nominee') return false; (g as GameState & { prevOffice?: Office }).prevOffice = g.office; g.office = 'candidate'; g.primaryDelegates = 0; log(g, 'You declared for President.'); return true; }
  (g as GameState & { target?: string }).target = target; log(g, 'You filed to run for ' + target + '.'); return true;
}
export function canSeekReelection(g: GameState): boolean { return g.termsWonPresident < 2 && !(g.inheritedMonths > 24 && g.termsWonPresident >= 1); }
function makeObjectives(g: GameState): Objective[] {
  const o: Objective[] = [];
  if (g.office === 'president') { o.push({ id: 'o-appr', horizon: 'short', text: 'Hold approval at 45% or higher for three months', target: 3, progress: 0, done: false, metric: 'approval45' }); o.push({ id: 'o-laws', horizon: 'medium', text: 'Sign 3 laws', target: 3 + g.stats.lawsPassed, progress: g.stats.lawsPassed, done: false, metric: 'laws' }); o.push({ id: 'o-legacy', horizon: 'long', text: 'Win re-election or leave office with growth above 2%', target: 1, progress: 0, done: false, metric: 'legacy' }); }
  else { o.push({ id: 'o-funds', horizon: 'short', text: 'Build a war chest of $10m', target: 10, progress: g.funds, done: false, metric: 'funds' }); o.push({ id: 'o-win', horizon: 'medium', text: 'Win your next election', target: 1, progress: 0, done: false, metric: 'win' }); o.push({ id: 'o-wh', horizon: 'long', text: 'Reach the White House', target: 1, progress: 0, done: false, metric: 'wh' }); }
  return o;
}
function updateObjectives(g: GameState) {
  for (const o of g.objectives) { if (o.done) continue;
    if (o.metric === 'approval45') o.progress = g.approval >= 45 ? o.progress + 1 : 0; if (o.metric === 'laws') o.progress = g.stats.lawsPassed; if (o.metric === 'funds') o.progress = g.funds; if (o.metric === 'wh') o.progress = g.office === 'president' ? 1 : 0;
    if (o.progress >= o.target) { o.done = true; g.capital += 2; log(g, 'Objective complete: ' + o.text); } }
  if (g.objectives.every((o) => o.done) || g.objectives.length === 0) g.objectives = makeObjectives(g);
}
const PROMO: Partial<Record<Office, [string, string]>> = { representative: ['Welcome to Congress', 'You have been sworn in as a Member of the US House of Representatives.'], senator: ['Senator-elect', 'You won a seat in the United States Senate.'], governor: ['Governor-elect', 'You will lead your state as Governor.'], nominee: ['You are the nominee', 'You clinched your party\'s presidential nomination.'], president: ['Mr. or Madam President', 'You took the oath of office as President of the United States.'] };
/** Grand Campaign chapter for the current stage of a career. */
export function careerChapter(g: GameState): string { if (g.office === 'president') return g.termsWonPresident >= 2 ? 'Chapter 6: The Second Term' : 'Chapter 5: The White House'; if (g.office === 'nominee') return 'Chapter 4: The General Election'; if (g.office === 'candidate') return 'Chapter 4: The Primaries'; if (g.office === 'senator' || g.office === 'governor') return 'Chapter 3: ' + (g.office === 'senator' ? 'The Senate' : 'The Governor\'s Mansion'); if (g.office === 'representative') return 'Chapter 2: The House'; if (g.office === 'retired') return 'Epilogue: The Legacy'; return 'Chapter 1: The Newcomer'; }
function setOffice(g: GameState, o: Office) { if (g.office !== o) { const pr = PROMO[o]; if (pr && g.turn > 0) { g.promotion = { title: pr[0], text: pr[1], turn: g.turn, chapter: '' }; } g.office = o; g.officeSince = g.turn; g.objectives = makeObjectives(g); if (o === 'governor') g.stateGov = initStateGov(g); if (o === 'senator') g.profile = Math.max(g.profile ?? 0, 10); if (o === 'representative' && !g.committee) g.committee = 'Energy and Commerce'; if (g.promotion && g.promotion.turn === g.turn) { g.promotion.chapter = careerChapter(g); addHeadline(g, 'election', g.promotion.title.toUpperCase() + ': ' + g.promotion.text); } } }
function drawEvents(g: GameState) {
  const rng = rngOf(g); const db = loadContent(); const h = hardness(g);
  for (const s of g.scheduled.filter((x) => x.turn <= g.turn)) { if (db.events[s.eventId]) g.inbox.push({ eventId: s.eventId, arrivedTurn: g.turn }); const ev = db.events[s.eventId]; if (ev?.crisis && !g.activeCrises.some((c) => c.id === ev.crisis)) g.activeCrises.push({ id: ev.crisis, stage: 1, startTurn: g.turn }); }
  g.scheduled = g.scheduled.filter((x) => x.turn > g.turn);
  if (g.office === 'retired') return;
  if (g.activeCrises.length === 0 && chance(rng, 0.035 * h)) { const starts = db.list.filter((e) => e.category === 'crisis' && e.id.endsWith('-1') && e.offices.includes(g.office) && (g.turn - (g.seen[e.id] ?? -99)) > 36); if (starts.length) { const e = pick(rng, starts); g.inbox.push({ eventId: e.id, arrivedTurn: g.turn }); g.seen[e.id] = g.turn; g.activeCrises.push({ id: e.crisis!, stage: 1, startTurn: g.turn }); addHeadline(g, 'crisis', 'BREAKING: ' + e.title); } }
  const n = g.inbox.length >= 4 ? 0 : 1 + (chance(rng, 0.4) ? 1 : 0);
  for (let k = 0; k < n; k++) {
    const pool = db.list.filter((e) => (e.category === 'inbox' || e.category === 'decision' || (e.category === 'chain' && e.id.endsWith('-1'))) && e.offices.includes(g.office) && (g.turn - (g.seen[e.id] ?? -99)) > 18 && !g.inbox.some((p) => p.eventId === e.id) && e.weight > 0);
    if (!pool.length) break; const tot = pool.reduce((a, e) => a + e.weight, 0); let r = next(rng) * tot; let pickEv = pool[0]; for (const e of pool) { r -= e.weight; if (r <= 0) { pickEv = e; break; } }
    g.inbox.push({ eventId: pickEv.id, arrivedTurn: g.turn }); g.seen[pickEv.id] = g.turn;
  }
}
function natDFor(g: GameState, rng: Rng, midtermPenalty: boolean): number {
  const env = nationalEnvironment(g); const pres = g.office === 'president'; let forPlayer = env * 0.5 - (midtermPenalty && pres ? 2.5 : 0) + gauss(rng) * 2 + (pres ? Math.min(2, b4(g).campaign.candidates * 0.4) : 0);
  if (!pres) forPlayer = gauss(rng) * 3 + (midtermPenalty ? 2 : 0) + env * 0.2;
  return g.settings.party === 'R' ? -forPlayer : g.settings.party === 'D' ? forPlayer : gauss(rng) * 3;
}
function runElections(g: GameState) {
  const rng = rngOf(g); const y = g.year; const presYear = y % 4 === 0; const t = (g as GameState & { target?: string }).target;
  const home = STATE_BY_CODE[g.settings.homeState] ?? STATE_BY_CODE.PA; const yrs = (g.turn - g.officeSince) / 12;
  // Congress-wide elections (House every 2 years; one Senate class)
  const cls = (((y / 2) % 3) + 1) as 1 | 2 | 3; reelect(g, rng, natDFor(g, rng, !presYear), cls);
  // Player race
  if (g.office === 'nominee') {
    const r = simulateGeneral(g, rng); g.elections.push({ year: y, kind: 'president', won: r.won, evFor: r.evFor, evAgainst: r.evAgainst, popular: r.popular, states: r.states, note: r.won ? 'Won the presidency' : 'Lost the presidency' });
    log(g, 'Election night: ' + r.evFor + ' to ' + r.evAgainst + ' electoral votes. ' + (r.won ? 'You won!' : 'You lost.')); addHeadline(g, 'election', (r.won ? 'VICTORY' : 'DEFEAT') + ': ' + r.evFor + '-' + r.evAgainst + ' in the Electoral College'); (g as GameState & { presElect?: boolean }).presElect = r.won; if (!r.won) setOffice(g, 'citizen');
  } else if (g.office === 'president' && presYear) {
    if (canSeekReelection(g)) { const r = simulateGeneral(g, rng); g.elections.push({ year: y, kind: 'president', won: r.won, evFor: r.evFor, evAgainst: r.evAgainst, popular: r.popular, states: r.states, note: r.won ? 'Re-elected' : 'Defeated for re-election' }); log(g, 'Re-election: ' + r.evFor + '-' + r.evAgainst + (r.won ? ' — four more years.' : ' — defeated.')); addHeadline(g, 'election', (r.won ? 'FOUR MORE YEARS' : 'ONE-TERM PRESIDENT') + ': ' + r.evFor + '-' + r.evAgainst); if (r.won) g.termsWonPresident++; else (g as GameState & { leaving?: string }).leaving = 'Defeated for re-election'; }
    else { const t = b4(g).transition; if (t?.chosen) { const r = simulateGeneral(g, rng); const nm = t.chosen.name; g.elections.push({ year: y, kind: 'president', won: r.won, evFor: r.evFor, evAgainst: r.evAgainst, popular: r.popular, states: r.states, note: r.won ? 'Your successor ' + nm + ' was elected' : 'Your successor ' + nm + ' was defeated' }); log(g, 'Election: ' + nm + ' ' + r.evFor + '-' + r.evAgainst + (r.won ? ' — your party keeps the White House.' : ' — defeated.')); addHeadline(g, 'election', (r.won ? 'SUCCESSION: ' + nm.toUpperCase() + ' WINS' : 'WHITE HOUSE FLIPS: ' + nm.toUpperCase() + ' DEFEATED') + ', ' + r.evFor + '-' + r.evAgainst); if (r.won) (g as GameState & { successorElect?: boolean }).successorElect = true; else (g as GameState & { leaving?: string }).leaving = 'Term-limited; your successor lost the election'; } else (g as GameState & { leaving?: string }).leaving = 'Term-limited by the 22nd Amendment'; }
  } else if (g.office === 'president') { g.elections.push({ year: y, kind: 'midterm', won: control(g, 'house').majority === g.settings.party, note: 'Midterms: House ' + control(g, 'house').D + 'D-' + control(g, 'house').R + 'R, Senate ' + control(g, 'senate').D + 'D-' + control(g, 'senate').R + 'R' }); }
  else if (g.office === 'citizen' || (g.office === 'representative' && t !== 'senate')) {
    const m = raceMargin(g, rng, districtLean(home.code, 1, home.lean), g.office === 'representative' ? 4 : 0); const won = m > 0; g.elections.push({ year: y, kind: 'house', won, note: (won ? 'Won' : 'Lost') + ' House race in ' + home.code + '-1 by ' + Math.abs(m).toFixed(1) + ' pts' });
    if (won) setOffice(g, 'representative'); else if (g.office === 'representative') setOffice(g, 'citizen');
  } else if (t === 'senate' || (g.office === 'senator' && yrs >= 5.5)) {
    const m = raceMargin(g, rng, home.lean, g.office === 'senator' ? 4 : 0); const won = m > 0; g.elections.push({ year: y, kind: 'senate', won, note: (won ? 'Won' : 'Lost') + ' Senate race in ' + home.name }); setOffice(g, won ? 'senator' : 'citizen'); if (won) g.officeSince = g.turn;
  } else if ((t === 'governor' || g.office === 'governor') && y % 4 === 2 && (g.office !== 'governor' || yrs >= 3.5)) {
    const m = raceMargin(g, rng, home.lean * 0.6, g.office === 'governor' ? 5 : 0); const won = m > 0; g.elections.push({ year: y, kind: 'governor', won, note: (won ? 'Won' : 'Lost') + ' race for Governor of ' + home.name }); setOffice(g, won ? 'governor' : 'citizen'); if (won) g.officeSince = g.turn;
  }
  (g as GameState & { target?: string }).target = undefined; if (g.office === 'president') afterElection(g);
}
function primaries(g: GameState) {
  const rng = rngOf(g); if (g.settings.party !== 'D' && g.settings.party !== 'R') { if (g.month === 6) { if (Math.round(g.funds * 10) >= 30) { g.funds = Math.max(0, g.funds - (3)); setOffice(g, 'nominee'); log(g, 'Ballot access secured in all 50 states + DC.'); } else { g.approval -= 3; setOffice(g, 'nominee'); log(g, 'Ballot access is patchy: you are missing from several state ballots.'); } } return; }
  const contests = STATES.filter((s) => s.primary === g.month); const dz = (g.settings.difficulty === 'accessible' ? 0.015 : g.settings.difficulty === 'hardcore' ? -0.04 : 0) + officeBonus(g);
  for (const s of contests) { const share = clamp(0.47 + (g.approval - 45) / 120 + (g.partyUnity - 60) / 300 + g.funds / 80 + g.media / 300 + dz + gauss(rng) * 0.08, 0.05, 0.95); g.primaryDelegates += s.ev * share; }
  if (contests.length) log(g, 'Primary results: you hold about ' + Math.round(g.primaryDelegates / 538 * 100) + '% of delegates.');
  if (g.month === 6) { if (g.primaryDelegates >= 269) { setOffice(g, 'nominee'); log(g, 'You clinched the nomination.'); } else { g.elections.push({ year: g.year, kind: 'primary', won: false, note: 'Lost the nomination' }); setOffice(g, (g as GameState & { prevOffice?: Office }).prevOffice ?? 'citizen'); log(g, 'You fell short of the nomination.'); } }
}
/** Career background matters in primaries: senators have national profile, governors run on their record, House members start less known. */
export function officeBonus(g: GameState): number { const prev = (g as GameState & { prevOffice?: Office }).prevOffice; const o = prev ?? 'citizen'; if (o === 'senator') return 0.02 + (g.profile ?? 10) / 1000; if (o === 'governor') return ((g.stateGov?.approval ?? 50) - 50) / 250; if (o === 'representative') return -0.03; return -0.05; }
function impeachmentCheck(g: GameState) {
  if (g.office !== 'president' || g.scandal < 70 || g.settings.mode === 'sandbox') return; const rng = rngOf(g); if (!chance(rng, 0.08 * hardness(g))) return;
  const h = control(g, 'house'); const opp = g.settings.party === 'D' ? h.R : g.settings.party === 'R' ? h.D : Math.max(h.D, h.R); const defect = Math.round((g.scandal - 60) / 40 * (435 - opp) * 0.2);
  if (opp + defect < 218) return; g.impeached = true; log(g, 'The House impeached you, ' + (opp + defect) + ' votes.');
  const s = control(g, 'senate'); const sOpp = g.settings.party === 'D' ? s.R : g.settings.party === 'R' ? s.D : Math.max(s.D, s.R); const conv = sOpp + Math.round((g.scandal - 60) / 40 * (100 - sOpp) * 0.35);
  if (conv >= 67) { g.gameOver = true; g.endReason = 'Removed from office by the Senate (' + conv + ' votes to convict)'; setOffice(g, 'retired'); } else { log(g, 'The Senate acquitted you: ' + conv + ' votes to convict, 67 needed.'); g.scandal -= 20; g.approval -= 3; }
}
/** Advance one month. */
export function advanceTurn(g: GameState): void {
  if (g.gameOver) return; const dynastyStart = beginDynastyTurn(g);
  if (dynastyStart) enableVoters(g); if (!dynastyStart) return; const rng = rngOf(g); const h = hardness(g); const db = loadContent();
  const before = { approval: g.approval, capital: g.capital, funds: g.funds, gdpGrowth: g.economy.gdpGrowth, inflation: g.economy.inflation, unemployment: g.economy.unemployment };
  for (const p of [...g.inbox]) if (g.turn - p.arrivedTurn >= 2) { const ev = db.events[p.eventId]; if (ev) { choose(g, p.eventId, ev.options.length - 1); g.approval -= 0.3; } else g.inbox = g.inbox.filter((x) => x !== p); }
  g.turn++; g.month++; if (g.month > 12) { g.month = 1; g.year++; }
  const prevDef = g.economy.deficit; const pressure = g.integrity < 30 ? 1 : 0; g.economy = stepEconomy(g.economy, g.budget, rng, { volatility: h, pressureOnFed: pressure, tariffShock: g.shutdown ? 0.3 : 0 }, prevDef);
  if (g.office === 'president') { g.monthsAsPresident++;
    for (const ce of stepCabinet(g, rng, h)) { log(g, ce.text); const p = person(g, ce.personId);
      if (ce.kind === 'leak') { g.stats.leaks++; g.media -= 2; } if (ce.kind === 'scandal') { g.scandal += 6; g.approval -= 1; } if (ce.kind === 'clash') g.partyUnity -= 1;
      if (ce.kind === 'resign') { g.stats.resignations++; g.approval -= 1; if (p) p.active = false; g.cabinet[ce.role] = null; replaceCabinet(g, ce.role); } }
  }
  if (g.office === 'governor') { if (!g.stateGov) g.stateGov = initStateGov(g); stepGovernor(g, rng); }
  if (g.office === 'senator') g.profile = Math.min(40, (g.profile ?? 10) + 0.15);
  for (const b of g.bills) { if (['drafted', 'committee', 'house', 'senate'].includes(b.stage)) { if (b.templateId?.startsWith('cb-')) continue; const l = advanceBill(g, b, rng, b.sponsor === 'player'); if (l) { b.history.push(l); log(g, l); } if (b.stage === 'failed') g.stats.billsFailed++; if (b.sponsor === 'player' && b.cloture && b.cloture[0] >= 60 && b.stage === 'desk') g.stats.clotureWins = (g.stats.clotureWins ?? 0) + 1; if (b.stage === 'desk' && b.senateVote && b.senateVote[0] >= 70) g.stats.bipartisanLaws = (g.stats.bipartisanLaws ?? 0) + 1; }
    else if (b.stage === 'desk' && g.turn - b.introducedTurn > 0) { if (g.office !== 'president' || b.sponsor === 'player') enact(g, b); else if ((b as Bill & { deskTurn?: number }).deskTurn !== undefined && g.turn - (b as Bill & { deskTurn?: number }).deskTurn! >= 1) enact(g, b); else (b as Bill & { deskTurn?: number }).deskTurn = g.turn; } }
  if (g.office === 'president' && chance(rng, 0.12)) { const t = pick(rng, db.bills); const oppC = -partyCentre(g.settings.party) || 0.4; const b = mkBill(g, t.title, t.issue, Math.abs(t.position) * Math.sign(oppC), t.costBn, t.revenueBn, false, 'congress'); b.effects = t.effects; g.bills.push(b); }
  g.bills = g.bills.filter((b) => !(['law', 'failed', 'vetoed', 'overridden'].includes(b.stage) && g.turn - b.introducedTurn > 24));
  const lean = courtLean(g);
  for (const c of g.cases) if (!c.outcome && c.resolveTurn <= g.turn) { c.outcome = next(rng) < strikeProbability(c.strength, c.position, lean) ? 'struck' : 'upheld'; log(g, 'Court ruling: ' + c.subject + ' ' + c.outcome + '.'); if (c.outcome === 'struck' && c.kind === 'eo') { g.stats.eosStruck++; const eo = g.executiveOrders.find((e) => e.id === c.refId && e.active); if (eo) eo.active = false; g.approval -= 1; } }
  g.cases = g.cases.filter((c) => !c.outcome || g.turn - c.resolveTurn < 24);
  for (const f of g.foreign) { f.relation = clamp(f.relation + (0 - f.relation) * 0.01 + gauss(rng) * 1.5, -100, 100); f.stability = clamp(f.stability + gauss(rng), 0, 100); }
  g.stability = clamp(g.stability * 0.98 + (g.foreign.reduce((a, f) => a + f.stability, 0) / g.foreign.length) * 0.02, 0, 100); g.cyber = clamp(g.cyber - 0.2 * h + 0.2, 0, 100);
  if (g.office === 'president' && SUMMITS[g.month]) { log(g, SUMMITS[g.month] + ' held.'); for (const f of g.foreign) if (f.ally) f.relation = clamp(f.relation + 1, -100, 100); }
  if (g.office === 'president') { /* Build 3: constitutional budget, deadlines and shutdowns run in stepBuild3 */ }
  else if (g.month === 9 && g.budgetPassedYear < g.year && g.legislators.length < 0) { const b = mkBill(g, 'Appropriations Act FY' + (g.year + 1), 'spending', partyCentre(g.settings.party) * 0.15, 0, 0, false); b.amendments = 2; const hr = rollCall(g, b, 'house', rng, true); const sr = rollCall(g, b, 'senate', rng, true, g.filibusterActive ? 60 : 51); if (hr.passed && sr.passed) { g.budgetPassedYear = g.year; log(g, 'Congress passed the annual appropriations on time.'); } else { g.shutdown = true; g.stats.shutdowns++; log(g, 'Funding lapsed: the federal government has shut down.'); } }
  else if (g.shutdown) { g.approval -= 1.2 * h; if (chance(rng, 0.45)) { g.shutdown = false; g.budgetPassedYear = g.year; log(g, 'A deal ended the shutdown.'); } }
  for (const s of Object.values(g.states)) s.campaign *= 0.9;
  if (g.office === 'candidate' && g.year % 4 === 0 && g.month <= 6) primaries(g);
  if (g.office === 'nominee' && g.month === 8 && !g.runningMate) { const rivals = g.people.filter((p) => p.kind === 'rival'); const best = rivals.sort((a, b) => b.popularity - a.popularity)[0]; if (best) chooseRunningMate(g, best.id); log(g, 'Convention: you accepted the nomination.'); }
  if (g.office === 'nominee' && (g.month === 9 || g.month === 10)) g.inbox.push({ eventId: 'ev-camp-debate', arrivedTurn: g.turn });
  if (g.month === 11 && g.year % 2 === 0) runElections(g);
  if (g.month === 1 && g.year % 4 === 1) { const ext = g as GameState & { presElect?: boolean; leaving?: string };
    const sx = g as GameState & { successorElect?: boolean }; if (dynastyInauguration(g, dynastyStart)) { /* Legacy mode: the player chooses how to continue. */ }
    else if (sx.successorElect && g.office === 'president') { sx.successorElect = false; ext.leaving = undefined; const chosen = b4(g).transition?.chosen; swearInSuccessor(g); noteAutomaticSuccessor(g, chosen?.id === 'vp' ? 'vp' : 'heir'); }
    else if (ext.presElect) { ext.presElect = false; setOffice(g, 'president'); g.termsWonPresident++; if (g.promotion) g.promotion.chapter = careerChapter(g); g.approval = Math.max(g.approval, 52); g.cabinet = {}; buildCabinet(g, rng, partyCentre(g.settings.party)); log(g, 'You took the oath of office as President of the United States.'); }
    else if (ext.leaving) { g.gameOver = g.settings.mode !== 'sandbox'; g.endReason = ext.leaving; ext.leaving = undefined; setOffice(g, 'retired'); if (!g.gameOver) setOffice(g, 'citizen'); }
  }
  if (g.office === 'president' && g.month === 1 && g.year % 4 === 1 && g.settings.mode === 'sandbox' && (g as GameState & { leaving?: string }).leaving) setOffice(g, 'citizen');
  impeachmentCheck(g);
  // approval drift & resources
  const e = g.economy; const dPen = g.settings.difficulty === 'accessible' ? 3.5 : g.settings.difficulty === 'hardcore' ? -4 : 1.2;
  const target = voterApprovalEffect(g) + 47 + dPen - (e.inflation - 2.2) * 2 - (e.unemployment - 4.2) * 2.4 + (e.gdpGrowth - 2) * 1.4 - g.scandal * 0.2 + (g.integrity - 55) * 0.1 + g.media * 0.1 + (g.shutdown ? -4 : 0) + (g.stability - 60) * 0.05;
  const tgt = g.office === 'governor' && g.stateGov ? target * 0.4 + g.stateGov.approval * 0.6 : target; g.approval = clamp(g.approval + (tgt - g.approval) * 0.1 + gauss(rng) * 0.8, 5, 95); g.stats.maxScandal = Math.max(g.stats.maxScandal ?? 0, g.scandal); g.scandal = clamp(g.scandal * 0.95, 0, 100);
  if (g.office === 'president') { g.capital = clamp(g.capital + capitalIncome(g).total, 0, 40); g.funds = clamp(g.funds + fundsIncome(g).total, 0, 100); }
  else { g.capital = clamp(g.capital + clamp((g.approval - 35) / 10, 0, 3) / Math.sqrt(h), 0, 40); g.funds = clamp(g.funds + 0.25 + (g.office === 'nominee' ? 0.5 : 0), 0, 60); }
  g.partyUnity = clamp(g.partyUnity * 0.95 + (g.factions.reduce((a, f) => a + f.support, 0) / g.factions.length) * 0.05, 0, 100);
  const avgI = Object.values(g.playerIdeology).reduce((a, b) => a + b, 0) / ISSUES.length; for (const c of g.coalitions) c.support = clamp(50 - Math.abs(c.lean - avgI) * 30 + (g.approval - 45) * 0.5, 0, 100);
  stepBuild3(g); stepBuild4(g); stepScenarioExpansion(g); stepVoters(g);
  drawEvents(g); updateObjectives(g); refreshPolls(g);
  g.history.push({ turn: g.turn, approval: Math.round(g.approval * 10) / 10, gdpGrowth: Math.round(e.gdpGrowth * 100) / 100, inflation: Math.round(e.inflation * 100) / 100, unemployment: Math.round(e.unemployment * 100) / 100, debtToGdp: Math.round(e.debtToGdp * 10) / 10, fedRate: Math.round(e.fedRate * 100) / 100 }); if (g.history.length > 600) g.history.shift();
  if (g.settings.mode === 'crisis' && g.turn >= 24) { g.gameOver = true; g.endReason = 'Crisis Mode complete'; }
  if (g.settings.mode === 'campaign' && g.elections.some((x) => x.kind === 'president' || (x.kind === 'primary' && !x.won))) { g.gameOver = true; g.endReason = 'Campaign over'; }
  if (g.settings.mode === 'presidential' && g.office !== 'president' && g.monthsAsPresident > 0) { g.gameOver = true; g.endReason = g.endReason || 'Presidency over'; }
  if (g.office === 'citizen' && g.elections.filter((x) => !x.won).length >= 4 && g.settings.mode !== 'sandbox') { g.gameOver = true; g.endReason = 'Career ended after repeated defeats'; }
  surprise(g, rng);
  endDynastyTurn(g, dynastyStart);
  if (g.gameOver) {
    if (!g.endings) migrateEndings(g);
    else recordFinalEnding(g);
  }
  const after = { approval: g.approval, capital: g.capital, funds: g.funds, gdpGrowth: g.economy.gdpGrowth, inflation: g.economy.inflation, unemployment: g.economy.unemployment };
  g.lastDeltas = Object.fromEntries(Object.entries(after).map(([k, v]) => [k, Math.round((v - before[k as keyof typeof before]) * 10) / 10]));
  if (g.scandal >= 60 && (g.headlines?.[0]?.kind !== 'scandal')) addHeadline(g, 'scandal', 'SCANDAL: Washington is consumed by questions about the ' + (g.office === 'president' ? 'White House' : 'campaign') + '.');
  deliverRoutineMail(g);
  delegateCurrentInbox(g);
  g.legacy = computeLegacy(g); evaluateAchievements(g);
}
export function computeLegacy(g: GameState): number {
  const h = g.history; if (!h.length) return 0; const avg = (k: 'approval' | 'gdpGrowth' | 'inflation' | 'unemployment') => h.reduce((a, x) => a + x[k], 0) / h.length;
  const wins = g.elections.filter((e) => e.won).length; const debtChange = g.economy.debtToGdp - 103;
  return Math.round(avg('approval') * 1.2 + avg('gdpGrowth') * 6 - Math.max(0, avg('inflation') - 2) * 5 - Math.max(0, avg('unemployment') - 4.5) * 4 + g.monthsAsPresident * 0.35 + g.stats.lawsPassed * 2 + g.stats.crisesResolved * 3 + wins * 8 - Math.max(0, debtChange) * 0.3 - (g.impeached ? 15 : 0) - (g.endReason.startsWith('Removed') ? 40 : 0));
}
export { CABINET_ROLES };
