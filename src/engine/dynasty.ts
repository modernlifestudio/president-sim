import { canConcludePresidency, migrateEndings, recordFinalEnding, recordTermEnding } from './endings';
import type { GameState, ForeignActor, PartyId } from './types';
import type { B4State } from './build4';
import type { B3State } from './build3';
import { clamp, hashStr } from './rng';
import { makePerson, person } from './people';
import { evaluateAchievements } from './achievements';
import { loadContent } from '../content/loader';
import { DYNASTY_EVENT_BY_ID } from '../content/dynastyEvents';

export const MAX_DYNASTY_TERMS = 4;
export const DYNASTY_LEADERBOARD_ID = 'presidentsim_dynasty_score';

export type DynastyRole = 'founder' | 'vp' | 'heir';
export type LegacyChoice = 'continue' | 'vp' | 'heir' | 'finish';
export type LegacyEnding = 'reelected' | 'transition' | 'defeated' | 'removed' | 'retired' | 'ended';
export interface ApprovalPoint { turn: number; year: number; month: number; approval: number }
export interface LegacyDecision {
  kind: 'event' | 'scenario' | 'law' | 'veto' | 'order' | 'diplomacy';
  title: string; choice: string; eventId?: string; scenarioId?: string;
  turn: number; year: number; month: number; weight: number;
}
export interface InheritedState {
  debt: number; debtToGdp: number;
  allies: { id: string; name: string; relation: number }[];
  allianceStrength: number;
  scandal: number;
}
export interface LegacyTerm {
  term: number; name: string; party: PartyId; role: DynastyRole;
  fromYear: number; toYear: number; startTurn: number; endTurn: number;
  ending: LegacyEnding; libraryScore: number;
  startDebtToGdp: number; approval: ApprovalPoint[]; approvalStart: number; approvalAverage: number; approvalEnd: number;
  decisions: LegacyDecision[];
  laws: number; crises: number; peakScandal: number;
  state: InheritedState;
  pacts: Record<string, string[]>;
}
interface CurrentTerm {
  name: string; role: DynastyRole; fromYear: number; startTurn: number;
  startApproval: number; startDebtToGdp: number;
  approval: ApprovalPoint[]; decisions: LegacyDecision[];
  lawsStart: number; crisesStart: number; lawsCount: number;
  peakScandal: number; recorded: boolean;
}
export interface DynastyState {
  v: 1; interactive: boolean; closed: boolean;
  current: CurrentTerm; terms: LegacyTerm[];
  pending: null | {
    canContinue: boolean;
    vp: string; heir: string;
    midterm: boolean;
  };
  lastTransitionTurn: number | null;
  eventsDone: string[];
  inherited: InheritedState | null;
  predecessor: string | null;
  achievements: string[];
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const r1 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 10) / 10;
const mean = (xs: number[], fallback = 0) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : fallback;
type Ext = GameState & { b4?: B4State; b3?: B3State; successorElect?: boolean; leaving?: string; presElect?: boolean };

export function dynastyName(g: GameState): string {
  const p = g.settings.profile;
  return p ? (p.firstName + ' ' + p.lastName).trim() : g.settings.playerName;
}
export function legacyUnlocked(e: { fullUnlock?: boolean } | null | undefined): boolean { return e?.fullUnlock === true; }
export function allianceStrength(foreign: Pick<ForeignActor, 'ally' | 'relation'>[]): number {
  return r1(mean(foreign.filter((f) => f.ally).map((f) => f.relation)));
}
function snapshot(g: GameState, peak: number): InheritedState {
  const allies = g.foreign.filter((f) => f.ally).map((f) => ({ id: f.id, name: f.name, relation: f.relation }));
  return {
    debt: g.economy.debt, debtToGdp: g.economy.debtToGdp,
    allies, allianceStrength: allianceStrength(g.foreign),
    // Scandals fade month by month; part of the term's worst scandal still follows the next administration.
    scandal: r1(clamp(Math.max(g.scandal, peak * 0.7), 0, 100)),
  };
}
function freshTerm(g: GameState, role: DynastyRole): CurrentTerm {
  return {
    name: dynastyName(g), role, fromYear: g.year, startTurn: g.turn,
    startApproval: r1(g.approval), startDebtToGdp: g.economy.debtToGdp,
    approval: [{ turn: g.turn, year: g.year, month: g.month, approval: r1(g.approval) }],
    decisions: [], lawsStart: g.stats.lawsPassed, crisesStart: g.stats.crisesResolved, lawsCount: g.laws.length,
    peakScandal: Math.max(0, g.scandal), recorded: false,
  };
}
function inaugurationStart(g: GameState): number {
  // Turn index of the most recent presidential inauguration, never before the game began.
  let y = g.year;
  while (y % 4 !== 1) y--;
  const months = (g.year - y) * 12 + (g.month - 1);
  return Math.max(0, g.turn - months);
}

export function dynasty(g: GameState): DynastyState {
  if (g.dynasty) return g.dynasty;
  const cur = freshTerm(g, 'founder');
  if (g.turn > 0 && g.monthsAsPresident > 0) {
    const start = Math.max(inaugurationStart(g), g.office === 'president' ? g.officeSince : 0);
    cur.startTurn = start;
    const h = g.history.filter((x) => x.turn > start);
    cur.fromYear = calendarYear(g, start);
    cur.approval = h.map((x) => ({ turn: x.turn, year: calendarYear(g, x.turn), month: calendarMonth(g, x.turn), approval: r1(x.approval) }));
    if (cur.approval.length) cur.startApproval = cur.approval[0].approval;
    if (h.length) cur.startDebtToGdp = h[0].debtToGdp;
    cur.peakScandal = Math.max(g.scandal, 0);
    cur.lawsStart = Math.max(0, g.stats.lawsPassed - g.bills.filter((b) => (b.stage === 'law' || b.stage === 'overridden') && b.introducedTurn >= start).length);
    cur.lawsCount = Math.max(0, g.laws.length - (g.stats.lawsPassed - cur.lawsStart));
  }
  g.dynasty = { v: 1, interactive: false, closed: false, current: cur, terms: [], pending: null, lastTransitionTurn: null, eventsDone: [], inherited: null, predecessor: null, achievements: [] };
  return g.dynasty;
}
function calendarYear(g: GameState, turn: number): number {
  const idx = g.year * 12 + g.month - 1 - (g.turn - turn);
  return Math.floor(idx / 12);
}
function calendarMonth(g: GameState, turn: number): number {
  const idx = g.year * 12 + g.month - 1 - (g.turn - turn);
  return ((idx % 12) + 12) % 12 + 1;
}

/** Called by the interactive app. Headless simulations keep the original automatic succession. */
export function enableLegacyMode(g: GameState): void {
  if (g.office === 'president' || g.dynasty || (g.gameOver && g.monthsAsPresident > 0)) {
    const d = dynasty(g);
    d.interactive = true;
    if (g.gameOver && !d.current.recorded && !d.closed && d.terms.length < MAX_DYNASTY_TERMS) {
      finishLegacyTerm(g, endingFor(g));
    }
  }
}

export function recordLegacyDecision(g: GameState, d: Omit<LegacyDecision, 'turn' | 'year' | 'month'>): void {
  if (g.office !== 'president' || g.gameOver) return;
  if (!g.dynasty && g.turn === 0 && g.monthsAsPresident === 0) dynasty(g);
  const s = dynasty(g);
  if (s.closed || s.current.recorded) return;
  const list = s.current.decisions;
  list.push({ ...d, turn: g.turn, year: g.year, month: g.month });
  if (list.length > 20) {
    const top = [...list].sort((a, b) => b.weight - a.weight || b.turn - a.turn).slice(0, 20);
    s.current.decisions = top.sort((a, b) => a.turn - b.turn);
  }
}

export function libraryScore(x: { approvalAverage: number; approvalEnd: number; laws: number; crises: number; debtChange: number; allianceStrength: number; peakScandal: number; impeached: boolean; removed: boolean; months: number }): number {
  const raw = 12
    + x.approvalAverage * 0.75
    + x.approvalEnd * 0.15
    + Math.min(12, x.laws * 2)
    + Math.min(12, x.crises * 2)
    + clamp((12 - x.debtChange) * 0.4, -10, 10)
    + clamp((x.allianceStrength - 40) * 0.2, -8, 10)
    - Math.min(25, x.peakScandal * 0.25)
    - (x.impeached ? 8 : 0)
    - (x.removed ? 25 : 0);
  const served = x.months >= 48 ? 1 : 0.8 + 0.2 * clamp(x.months / 48, 0, 1);
  return Math.round(clamp((Number.isFinite(raw) ? raw : 0) * served, 0, 100));
}

export function dynastyScore(g: GameState): number {
  const d = g.dynasty;
  if (!d || !d.terms.length) return 0;
  const terms = d.terms.slice(0, MAX_DYNASTY_TERMS);
  const library = terms.reduce((sum, t) => sum + t.libraryScore * 10, 0);
  const handovers = terms.slice(1).filter((t) => t.role !== 'founder').length;
  const last = terms[terms.length - 1];
  const allies = Math.max(0, Math.round(last.state.allianceStrength / 10)) * 5;
  const clean = terms.filter((t) => t.peakScandal < 20 && t.ending !== 'removed').length * 50;
  const complete = terms.length === MAX_DYNASTY_TERMS ? 250 : 0;
  return Math.max(0, Math.round(library + handovers * 100 + allies + clean + complete));
}

export interface LegacyAchievementDef { id: string; gameCenterId: string; title: string; desc: string; points: number; check: (g: GameState) => boolean }
const ach = (id: string, title: string, desc: string, points: number, check: (g: GameState) => boolean): LegacyAchievementDef => ({ id: 'dynasty-' + id, gameCenterId: 'presidentsim_dynasty_' + id.replace(/-/g, '_'), title, desc, points, check });
export const LEGACY_ACHIEVEMENTS: LegacyAchievementDef[] = [
  ach('library', 'The Library Opens', 'Complete a presidential term and open its presidential library record.', 15, (g) => (g.dynasty?.terms.length ?? 0) >= 1),
  ach('handover', 'Passing the Torch', 'Continue your political dynasty with a successor.', 15, (g) => !!g.dynasty && (g.dynasty.lastTransitionTurn !== null)),
  ach('historian', 'Historians\' Hall', 'Earn a presidential library score of 75 or higher.', 20, (g) => !!g.dynasty?.terms.some((t) => t.libraryScore >= 75)),
  ach('both-paths', 'A Broad Coalition', 'Lead as both a former Vice President and a party heir in one dynasty.', 20, (g) => {
    const d = g.dynasty; if (!d) return false;
    const roles = [...d.terms.map((t) => t.role), ...(d.closed || d.current.recorded ? [] : [d.current.role])];
    return roles.includes('vp') && roles.includes('heir');
  }),
  ach('rebuilder', 'Restoring the Nation', 'Finish a successor\'s term with less debt relative to GDP than you inherited.', 20, (g) => !!g.dynasty?.terms.some((t, i, a) => i > 0 && t.role !== 'founder' && t.state.debtToGdp < a[i - 1].state.debtToGdp)),
  ach('four-terms', 'Four Terms, One Dynasty', 'Complete four linked presidential terms.', 30, (g) => (g.dynasty?.terms.length ?? 0) >= MAX_DYNASTY_TERMS),
];

function updateLegacyAchievements(g: GameState) {
  const d = g.dynasty; if (!d) return;
  if (!g.settings.fullGameUnlocked) return;
  for (const a of LEGACY_ACHIEVEMENTS) if (!d.achievements.includes(a.id) && a.check(g)) d.achievements.push(a.id);
  evaluateAchievements(g);
}

function uniqueName(g: GameState, salt: number, extra: string[] = []): string {
  const first = ['James', 'Margaret', 'Daniel', 'Laura', 'Marcus', 'Elena', 'Samuel', 'Rebecca', 'Andrew', 'Grace', 'Theodore', 'Julia'];
  const last = ['Hayes', 'Caldwell', 'Monroe', 'Lawson', 'Brooks', 'Delgado', 'Mercer', 'Okafor', 'Ashford', 'Bennett', 'Sinclair', 'Ramirez'];
  const used = new Set<string>([dynastyName(g), g.settings.playerName, ...g.people.map((p) => p.name), ...(g.dynasty?.terms.map((t) => t.name) ?? []), ...extra]);
  const h = hashStr(g.settings.seed + ':' + g.turn + ':' + salt);
  for (let i = 0; i < first.length * last.length; i++) {
    const k = (h + i) % (first.length * last.length);
    const n = first[k % first.length] + ' ' + last[Math.floor(k / first.length)];
    if (!used.has(n)) return n;
  }
  return 'Jordan Ellis';
}

function endingFor(g: GameState): LegacyEnding {
  if (g.endReason.startsWith('Removed')) return 'removed';
  if (g.endReason.startsWith('Retired')) return 'retired';
  if (/defeat/i.test(g.endReason) || g.endReason.includes('lost the election')) return 'defeated';
  return 'ended';
}

function finishLegacyTerm(g: GameState, ending: LegacyEnding): LegacyTerm | null {
  const d = dynasty(g); const c = d.current;
  if (d.closed || c.recorded || d.terms.length >= MAX_DYNASTY_TERMS) return null;
  const approval = clone(c.approval);
  const point = { turn: g.turn, year: g.year, month: g.month, approval: r1(g.approval) };
  if (approval.length && approval[approval.length - 1].turn === g.turn) approval[approval.length - 1] = point;
  else approval.push(point);
  c.peakScandal = Math.max(c.peakScandal, g.scandal);
  const decisions = [...c.decisions];
  for (const title of g.laws.slice(c.lawsCount)) {
    if (!decisions.some((x) => x.kind === 'law' && x.title === title)) decisions.push({ kind: 'law', title, choice: '', turn: g.turn, year: g.year, month: g.month, weight: 6 });
  }
  const key = decisions.sort((a, b) => b.weight - a.weight || b.turn - a.turn).slice(0, 5).sort((a, b) => a.turn - b.turn);
  const laws = Math.max(0, g.stats.lawsPassed - c.lawsStart);
  const crises = Math.max(0, g.stats.crisesResolved - c.crisesStart);
  const avg = r1(mean(approval.map((p) => p.approval), g.approval));
  const state = snapshot(g, c.peakScandal);
  const term: LegacyTerm = {
    term: d.terms.length + 1, name: c.name, party: g.settings.party, role: c.role,
    fromYear: c.fromYear, toYear: g.year, startTurn: c.startTurn, endTurn: g.turn, ending,
    libraryScore: libraryScore({ approvalAverage: avg, approvalEnd: g.approval, laws, crises, debtChange: g.economy.debtToGdp - c.startDebtToGdp, allianceStrength: state.allianceStrength, peakScandal: c.peakScandal, impeached: g.impeached, removed: ending === 'removed', months: g.turn - c.startTurn }),
    startDebtToGdp: c.startDebtToGdp, approval, approvalStart: approval[0]?.approval ?? r1(g.approval), approvalAverage: avg, approvalEnd: r1(g.approval),
    decisions: key, laws, crises, peakScandal: r1(c.peakScandal), state,
    pacts: clone((g as Ext).b3?.security.pacts ?? {}),
  };
  c.recorded = true;
  d.terms.push(term);
  if (!g.endings) {
    // Existing terms from an older save are collected before this new one.
    d.terms.pop();
    const wasOver = g.gameOver;
    g.gameOver = false;
    c.recorded = false;
    migrateEndings(g);
    c.recorded = true;
    g.gameOver = wasOver;
    d.terms.push(term);
  }
  recordTermEnding(g, term);
  return term;
}

function setPending(g: GameState, canContinue: boolean, midterm: boolean) {
  const d = dynasty(g); const x = g as Ext;
  const vpP = person(g, g.cabinet['Vice President']);
  const previous = new Set([d.current.name, ...d.terms.slice(0, -1).map((t) => t.name)]);
  let vp = vpP?.name ?? '';
  if (!vp || previous.has(vp)) vp = uniqueName(g, 1);
  const endorsed = x.b4?.transition?.chosen;
  let heir = endorsed && endorsed.id !== 'vp' && endorsed.name !== vp && !previous.has(endorsed.name) ? endorsed.name : '';
  if (!heir) heir = uniqueName(g, 2, [vp]);
  d.pending = { canContinue, vp, heir, midterm };
}

function closeDynasty(g: GameState, reason: string) {
  const d = dynasty(g); const x = g as Ext;
  d.closed = true; d.pending = null;
  g.gameOver = true; g.endReason = reason; g.office = 'retired';
  x.successorElect = false; x.leaving = undefined;
  if (x.b4) x.b4.transition = null;
}

export interface DynastyTurnStart { wasPresident: boolean; recordedAtInauguration: boolean }

/** Called once at the beginning of a monthly turn. Returns false if a Legacy decision is waiting. */
export function beginDynastyTurn(g: GameState): DynastyTurnStart | null {
  if (g.dynasty?.pending) return null;
  const wasPresident = g.office === 'president';
  if (wasPresident) {
    const d = dynasty(g);
    // Continue tracking after a noninteractive or free administration moved on automatically.
    if (d.current.recorded && !d.closed && d.terms.length < MAX_DYNASTY_TERMS) d.current = freshTerm(g, d.current.role);
  }
  return { wasPresident, recordedAtInauguration: false };
}

/**
 * Called on Inauguration Day. Records the completed term under the outgoing president.
 * Returns true when Legacy mode takes over the transition.
 */
export function dynastyInauguration(g: GameState, start: DynastyTurnStart): boolean {
  if (!start.wasPresident) return false;
  const d = dynasty(g); const x = g as Ext;
  if (d.closed || d.terms.length >= MAX_DYNASTY_TERMS) return false;
  const electedSuccessor = !!x.successorElect;
  const leaving = x.leaving;
  const canContinue = !electedSuccessor && !leaving;
  const ending: LegacyEnding = electedSuccessor ? 'transition'
    : leaving ? (/defeat/i.test(leaving) || leaving.includes('lost the election') ? 'defeated' : 'ended')
    : 'reelected';
  if (d.current.recorded) return false;
  finishLegacyTerm(g, ending);
  start.recordedAtInauguration = true;

  if (!d.interactive || !g.settings.fullGameUnlocked) {
    // Preserve the existing flow for simulations and players without the Full Game.
    return false;
  }
  if (d.terms.length >= MAX_DYNASTY_TERMS) {
    closeDynasty(g, 'Your political dynasty completed four linked terms');
    return true;
  }
  setPending(g, canContinue, false);
  x.successorElect = false; x.leaving = undefined;
  // Keep the outgoing president visible until the player chooses; the pending choice blocks time.
  return true;
}

/** Called at the end of a monthly turn, after history is written. */
export function endDynastyTurn(g: GameState, start: DynastyTurnStart): void {
  let d = g.dynasty;
  if (!d && g.office === 'president') d = dynasty(g);
  if (!d || (d.closed && !start.recordedAtInauguration)) return;

  if (start.wasPresident && !start.recordedAtInauguration && !d.current.recorded) {
    appendApproval(g);
    if (g.gameOver || g.office !== 'president') {
      finishLegacyTerm(g, endingFor(g));
      if (d.interactive && g.settings.fullGameUnlocked && g.settings.mode !== 'campaign') {
        if (d.terms.length >= MAX_DYNASTY_TERMS) closeDynasty(g, 'Your political dynasty completed four linked terms');
        else setPending(g, false, !(g.month === 1 && g.year % 4 === 1));
      }
    }
  } else if (start.recordedAtInauguration) {
    // The inauguration month belongs to the term that just ended.
    const last = d.terms[d.terms.length - 1];
    if (last && last.endTurn === g.turn) {
      const p = last.approval[last.approval.length - 1];
      const point = { turn: g.turn, year: g.year, month: g.month, approval: r1(g.approval) };
      if (p && p.turn === g.turn) last.approval[last.approval.length - 1] = point;
      last.approvalAverage = r1(mean(last.approval.map((a) => a.approval), g.approval));
      last.approvalEnd = r1(g.approval);
      const c = d.current;
      last.peakScandal = r1(Math.max(last.peakScandal, g.scandal));
      last.state = snapshot(g, last.peakScandal);
      last.libraryScore = libraryScore({
        approvalAverage: last.approvalAverage, approvalEnd: g.approval, laws: last.laws, crises: last.crises,
        debtChange: g.economy.debtToGdp - last.startDebtToGdp, allianceStrength: last.state.allianceStrength,
        peakScandal: last.peakScandal, impeached: g.impeached, removed: last.ending === 'removed', months: g.turn - c.startTurn,
      });
      c.peakScandal = Math.max(c.peakScandal, g.scandal);
    }
  }

  deliverDynastyEvents(g);
  if (d.terms.length) updateLegacyAchievements(g);
}

export function noteAutomaticSuccessor(g: GameState, role: 'vp' | 'heir'): void {
  const d = g.dynasty; if (!d || d.closed || d.terms.length >= MAX_DYNASTY_TERMS) return;
  d.predecessor = d.terms[d.terms.length - 1]?.name ?? null;
  d.current = freshTerm(g, role);
  d.current.recorded = false;
  d.inherited = inheritedStateFor(g, role);
  d.lastTransitionTurn = g.turn;
  d.eventsDone = [];
}

function appendApproval(g: GameState) {
  const c = dynasty(g).current;
  c.peakScandal = Math.max(c.peakScandal, g.scandal);
  const p = { turn: g.turn, year: g.year, month: g.month, approval: r1(g.approval) };
  if (c.approval.length && c.approval[c.approval.length - 1].turn === g.turn) c.approval[c.approval.length - 1] = p;
  else c.approval.push(p);
  if (c.approval.length > 60) c.approval.splice(1, c.approval.length - 60);
}

/** Retirement from the existing transition screen also leaves a legacy record. */
export function recordLegacyRetirement(g: GameState): void {
  if (g.monthsAsPresident <= 0) return;
  const d = dynasty(g);
  if (d.closed || d.current.recorded || d.terms.length >= MAX_DYNASTY_TERMS) return;
  finishLegacyTerm(g, 'retired');
  if (d.interactive && g.settings.fullGameUnlocked) {
    if (d.terms.length >= MAX_DYNASTY_TERMS) closeDynasty(g, 'Your political dynasty completed four linked terms');
    else setPending(g, false, !(g.month === 1 && g.year % 4 === 1));
  }
  updateLegacyAchievements(g);
}

export function legacyPending(g: GameState): boolean { return !!g.dynasty?.pending; }

/** Existing saves that ended before 1.2.0, and saves unlocked later, can still begin a dynasty. */
export function prepareLegacy(g: GameState): void {
  if (!g.settings.fullGameUnlocked) return;
  if (g.office !== 'president' && !(g.gameOver && g.monthsAsPresident > 0) && !g.dynasty) return;
  enableLegacyMode(g);
  const d = g.dynasty; if (!d) return;
  if (!d.closed && !d.pending && d.current.recorded && g.gameOver && d.terms.length < MAX_DYNASTY_TERMS && g.settings.mode !== 'campaign') {
    setPending(g, false, !(g.month === 1 && g.year % 4 === 1));
  }
  if (d.terms.length) updateLegacyAchievements(g);
}

export function inheritedStateFor(g: GameState, role: 'vp' | 'heir'): InheritedState | null {
  const last = g.dynasty?.terms[g.dynasty.terms.length - 1];
  if (!last) return null;
  const s = clone(last.state);
  s.scandal = r1(role === 'vp' ? s.scandal : s.scandal * 0.6);
  return s;
}

function applyDebtChange(g: GameState, points: number) {
  const e = g.economy;
  e.debt = Math.max(0, e.debt + e.gdp * points / 100);
  e.debtToGdp = e.gdp > 0 ? e.debt / e.gdp * 100 : e.debtToGdp;
}

export function chooseLegacy(g: GameState, choice: LegacyChoice): { ok: boolean; reason?: 'locked' | 'unavailable' } {
  const d = g.dynasty;
  if (!d || !d.pending || d.closed) return { ok: false, reason: 'unavailable' };
  if (choice === 'finish') {
    const last = d.terms[d.terms.length - 1];
    if (last) { d.current.name = last.name; }
    closeDynasty(g, 'Retired to the Presidential Library');
    return { ok: true };
  }
  if (!g.settings.fullGameUnlocked) return { ok: false, reason: 'locked' };
  if (d.terms.length >= MAX_DYNASTY_TERMS) return { ok: false, reason: 'unavailable' };
  const p = d.pending; const x = g as Ext;
  const last = d.terms[d.terms.length - 1];

  if (choice === 'continue') {
    if (!p.canContinue) return { ok: false, reason: 'unavailable' };
    d.pending = null;
    d.current = freshTerm(g, d.current.role);
    d.eventsDone = [];
    d.inherited = null;
    return { ok: true };
  }

  const name = choice === 'vp' ? p.vp : p.heir;
  const inherited = inheritedStateFor(g, choice)!;
  // Restore the nation exactly as the outgoing administration left it.
  g.economy.debt = inherited.debt;
  g.economy.debtToGdp = inherited.debtToGdp;
  for (const a of inherited.allies) {
    const f = g.foreign.find((q) => q.id === a.id);
    if (f) { f.ally = true; f.relation = a.relation; }
  }
  if (x.b3) x.b3.security.pacts = clone(last.pacts);
  g.scandal = inherited.scandal;

  const currentVp = person(g, g.cabinet['Vice President']);
  const lean = g.settings.party === 'D' ? -0.45 : g.settings.party === 'R' ? 0.45 : 0;
  if (choice === 'vp') {
    if (currentVp && currentVp.name === name) currentVp.active = false;
    const replacement = makePerson(g.rng, 'cabinet', lean, 'Vice President');
    replacement.name = uniqueName(g, 3, [name]);
    g.people.push(replacement);
    g.cabinet['Vice President'] = replacement.id;
    g.runningMate = replacement.id;
    g.partyUnity = clamp(g.partyUnity + 5, 0, 100);
    g.approval = clamp(g.approval + 2, 5, 95);
  } else {
    g.congressRel = clamp(g.congressRel + 8, -50, 50);
    g.approval = clamp(g.approval + (50 - g.approval) * 0.35, 5, 95);
    if (currentVp && currentVp.name === name) {
      currentVp.active = false;
      const replacement = makePerson(g.rng, 'cabinet', lean, 'Vice President');
      replacement.name = uniqueName(g, 4, [name]);
      g.people.push(replacement); g.cabinet['Vice President'] = replacement.id; g.runningMate = replacement.id;
    }
  }

  const [first, ...rest] = name.split(' ');
  g.settings = { ...g.settings, playerName: name };
  if (g.settings.profile) g.settings.profile = { ...g.settings.profile, firstName: first, lastName: rest.join(' ') || first, address: 'name' };
  g.office = 'president'; g.officeSince = g.turn;
  g.gameOver = false; g.endReason = ''; g.impeached = false;
  if (p.midterm) {
    // A successor who takes over mid-term serves out the remainder and then faces the voters.
    g.termsWonPresident = 0;
    g.inheritedMonths = Math.max(0, g.turn - inaugurationStart(g));
  } else {
    g.termsWonPresident = 1; g.inheritedMonths = 0;
  }
  if (g.settings.mode === 'crisis') g.settings.mode = 'presidential';
  x.successorElect = false; x.leaving = undefined; x.presElect = false;

  if (x.b4) {
    const prev = x.b4.presidents[x.b4.presidents.length - 1];
    if (prev && prev.to === null) prev.to = g.year;
    x.b4.presidents.push({ name, from: g.year, to: null });
    x.b4.transition = null;
    x.b4.campaign.momentum *= 0.3;
  }

  d.pending = null;
  d.lastTransitionTurn = g.turn;
  d.inherited = clone(inherited);
  d.predecessor = last.name;
  d.eventsDone = [];
  d.current = freshTerm(g, choice);

  // Replace one routine memo so inherited business is not lost behind a full inbox.
  const queue = inheritedEventQueue(g, inherited, choice);
  if (queue.length) {

    g.inbox.unshift({ eventId: queue[0], arrivedTurn: g.turn });
    g.seen[queue[0]] = g.turn;
    d.eventsDone.push(queue[0]);
  }
  g.promotion = { title: 'President ' + (rest.join(' ') || first), text: name + ' took the oath of office.', turn: g.turn, chapter: '' };
  g.log.unshift(g.year + '-' + String(g.month).padStart(2, '0') + ': ' + name + ' took the oath of office as President.');
  if (g.log.length > 200) g.log.length = 200;
  updateLegacyAchievements(g);
  return { ok: true };
}

export function inheritedEventQueue(g: GameState, s: InheritedState, role: 'vp' | 'heir'): string[] {
  const q: string[] = [];
  const last = g.dynasty?.terms[g.dynasty.terms.length - 1];
  const highDebt = s.debtToGdp >= 115;
  const scandal = s.scandal >= 8;
  if (scandal) q.push('lg-scandal');
  q.push(highDebt ? 'lg-debt-high' : 'lg-debt-stable');
  q.push(s.allies.length === 0 || s.allianceStrength < 60 ? 'lg-allies-weak' : 'lg-allies-strong');
  q.push(role === 'vp' ? 'lg-vp' : 'lg-heir');
  if (scandal && s.scandal >= 20) q.push('lg-scandal-later');
  else if (!scandal) q.push('lg-clean');
  if (last && (last.laws > 0 || g.executiveOrders.some((o) => o.active))) q.push('lg-laws');
  return q;
}

function deliverDynastyEvents(g: GameState) {
  const d = g.dynasty;
  if (!d || d.closed || d.pending || !d.inherited || d.lastTransitionTurn === null || g.office !== 'president' || g.gameOver) return;
  if (!g.settings.fullGameUnlocked) return;
  const elapsed = g.turn - d.lastTransitionTurn;
  if (elapsed <= 0 || elapsed % 3 !== 0) return;
  const role = d.current.role;
  if (role !== 'vp' && role !== 'heir') return;
  const nextId = inheritedEventQueue(g, d.inherited, role).find((id) => !d.eventsDone.includes(id));
  if (nextId) {
    if (!g.inbox.some((p) => p.eventId === nextId)) g.inbox.unshift({ eventId: nextId, arrivedTurn: g.turn });
    g.seen[nextId] = g.turn; d.eventsDone.push(nextId);
    return;
  }
  // Revisit an existing library event when the inherited conditions remain unresolved.
  if (elapsed === 24) {
    const id = d.inherited.debtToGdp >= 115 ? 'ev-debt-ceiling' : 'ev-nato';
    if (loadContent().events[id] && !g.inbox.some((p) => p.eventId === id)) {
      g.inbox.push({ eventId: id, arrivedTurn: g.turn }); g.seen[id] = g.turn;
    }
  }
}

/** Extra fiscal and alliance effects of inherited-state decisions. */
export function resolveDynastyEvent(g: GameState, eventId: string, idx: number): void {
  const o = DYNASTY_EVENT_BY_ID[eventId]?.options[idx];
  if (!o) return;
  if (o.debt) applyDebtChange(g, o.debt);
  if (o.allies) for (const f of g.foreign) if (f.ally) f.relation = clamp(f.relation + o.allies, -100, 100);
}

/** Events from an earlier administration should not appear twice; reset them for the next successor. */
export function predecessorText(g: GameState, text: string): string {
  if (!text.includes('{PREV}')) return text;
  return text.replace(/\{PREV\}/g, g.dynasty?.predecessor ?? '');
}

/** Voluntary retirement after at least a year, available to free and full-game players. */
export function concludePresidency(g: GameState): boolean {
  if (!canConcludePresidency(g)) return false;
  if (!g.endings) migrateEndings(g);
  const d = dynasty(g);
  if (!d.current.recorded && !d.closed && d.terms.length < MAX_DYNASTY_TERMS) {
    g.endReason = 'Retired to the Presidential Library';
    finishLegacyTerm(g, 'retired');
  }
  closeDynasty(g, 'Retired to the Presidential Library');
  recordFinalEnding(g);
  return true;
}
