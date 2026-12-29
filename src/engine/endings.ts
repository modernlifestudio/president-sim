import type { GameState } from './types';
import type { LegacyTerm } from './dynasty';
import { BLOC_IDS } from './voters';

export type EndingId =
  | 'coalition' | 'prosperity' | 'fiscal' | 'lawmaker' | 'crisis' | 'renewed'
  | 'handover' | 'retired' | 'divided' | 'defeated' | 'removed' | 'campaign_win';

export interface EndingDef {
  id: EndingId; title: string; description: string; hint: string;
  gameCenterId: string; points: number; symbol: 'capitol' | 'seal' | 'ballot' | 'home' | 'book';
}
const def = (id: EndingId, title: string, description: string, hint: string, symbol: EndingDef['symbol']): EndingDef => ({
  id, title, description, hint, symbol, gameCenterId: 'presidentsim_ending_' + id, points: 5,
});

export const ENDINGS: EndingDef[] = [
  def('campaign_win', 'A New Administration', 'You won the election in Campaign Mode and prepared to take office.', 'Win the presidential election in Campaign Mode.', 'ballot'),
  def('coalition', 'A Wider Coalition', 'You finished your presidency chapter with support from at least five voter groups.', 'Finish a presidential term or chapter with at least five voter groups at 60% approval or higher.', 'capitol'),
  def('lawmaker', 'Written into Law', 'Your administration made its mark through legislation and policy programs.', 'Finish a presidential term or chapter after passing at least five laws and adopting at least two policy programs.', 'book'),
  def('fiscal', 'The Long Ledger', 'You kept the growth of federal debt in check relative to the size of the economy.', 'Finish a presidential term or chapter after limiting the rise in debt-to-GDP to 5 percentage points or less.', 'book'),
  def('crisis', 'After the Storm', 'You guided the country through repeated crises.', 'Complete Crisis Mode, or finish a presidential term or chapter after resolving at least three crises.', 'seal'),
  def('prosperity', 'Years of Prosperity', 'You ended this chapter with strong growth, low inflation and low unemployment.', 'Finish a presidential term or chapter with growth of at least 2.5%, inflation of 3% or less and unemployment of 4.5% or less.', 'capitol'),
  def('renewed', 'A Renewed Mandate', 'Voters chose to give you another term in office.', 'Win reelection and begin a new term.', 'ballot'),
  def('handover', 'Transfer of Power', 'Your time in office ended with a peaceful transfer of power.', 'Leave office at the end of your term limits or hand over to a successor.', 'capitol'),
  def('retired', 'A New Chapter', 'You chose to step away from the presidency and begin a new chapter.', 'Voluntarily retire from the presidency.', 'home'),
  def('divided', 'A Divided Country', 'You ended this chapter with a country still divided over your leadership.', 'Finish a presidential term or chapter with national approval below 38%.', 'seal'),
  def('defeated', 'The Voters Decide', 'Voters chose a different course, and you conceded the result.', 'Lose an election that ends your campaign, presidency or political career.', 'ballot'),
  def('removed', 'Removed from Office', 'The Senate convicted you after impeachment, ending your presidency.', 'Be removed from office by the Senate.', 'seal'),
];

export const ALL_ENDINGS_ACHIEVEMENT = {
  id: 'presidentsim_ending_all', title: 'The Complete Gallery',
  description: 'Collect every ending in the Endings Gallery.', points: 20,
};

export interface ReachedEnding { id: EndingId; turn: number; year: number; name: string }
export interface EndingsState { v: 1; reached: ReachedEnding[]; migrated: boolean }
export type EndingsCollection = Partial<Record<EndingId, { firstAt: number; year: number; name: string }>>;

export const ENDINGS_KEY = 'potus-achievements';

export function isEndingId(x: unknown): x is EndingId {
  return typeof x === 'string' && ENDINGS.some((e) => e.id === x);
}
function state(g: GameState): EndingsState {
  if (!g.endings) g.endings = { v: 1, reached: [], migrated: true };
  return g.endings;
}
function player(g: GameState): string {
  const p = g.settings.profile;
  return p ? (p.firstName + ' ' + p.lastName).trim() : g.settings.playerName;
}

interface Context {
  kind: 'reelected' | 'transition' | 'defeated' | 'removed' | 'retired' | 'ended';
  approval: number; debtChange: number; laws: number; crises: number;
}

function campaignEnding(g: GameState): EndingId {
  const final = [...g.elections].reverse().find((e) => e.kind === 'president');
  return final?.won ? 'campaign_win' : 'defeated';
}

function classify(g: GameState, c: Context, historical = false): EndingId {
  if (c.kind === 'removed' || g.endReason.startsWith('Removed')) return 'removed';
  if (g.settings.mode === 'campaign') return campaignEnding(g);
  if (g.settings.mode === 'crisis' && g.endReason === 'Crisis Mode complete') return 'crisis';
  if (c.kind === 'defeated') return c.approval < 38 ? 'divided' : 'defeated';
  if (c.approval < 38) return 'divided';
  if (c.kind === 'retired') return 'retired';

  if (!historical && g.voters && BLOC_IDS.filter((id) => g.voters!.approval[id] >= 60).length >= 5) return 'coalition';
  if (!historical && g.voters && c.laws >= 5 && g.voters.adopted >= 2) return 'lawmaker';

  // Pick the condition that best distinguishes this chapter, without using party affiliation.
  const candidates: { id: EndingId; score: number }[] = [];
  if (c.debtChange <= 5) candidates.push({ id: 'fiscal', score: 0.8 + (5 - c.debtChange) / 10 });
  if (c.crises >= 3) candidates.push({ id: 'crisis', score: 1 + (c.crises - 3) / 3 });
  const e = g.economy;
  if (!historical && e.gdpGrowth >= 2.5 && e.inflation <= 3 && e.unemployment <= 4.5) {
    candidates.push({ id: 'prosperity', score: 1 + (e.gdpGrowth - 2.5) / 2 });
  }
  if (candidates.length) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].id;
  }
  if (c.kind === 'reelected') return 'renewed';
  return 'handover';
}
function add(g: GameState, id: EndingId, turn = g.turn, year = g.year, name = player(g)): void {
  const s = state(g);
  const last = s.reached[s.reached.length - 1];
  if (last && last.id === id && last.turn === turn) return;
  s.reached.push({ id, turn, year, name });
  if (s.reached.length > 100) s.reached.splice(0, s.reached.length - 100);
}

/** Record the collectible ending for a completed presidential term. */
export function recordTermEnding(g: GameState, term: LegacyTerm): void {
  const c: Context = {
    kind: term.ending, approval: g.approval,
    debtChange: term.state.debtToGdp - term.startDebtToGdp,
    laws: term.laws, crises: term.crises,
  };
  add(g, classify(g, c), term.endTurn, term.toYear, term.name);
}

function finalKind(g: GameState): Context['kind'] {
  const r = g.endReason || '';
  if (r.startsWith('Removed')) return 'removed';
  if (r.startsWith('Retired')) return 'retired';
  if (/defeat/i.test(r) || r.includes('lost the election')) return 'defeated';
  return 'ended';
}

/** Cover endings that do not create a presidential library term. */
export function recordFinalEnding(g: GameState): void {
  if (!g.gameOver) return;
  const s = state(g);
  const last = s.reached[s.reached.length - 1];
  if (last && (last.turn === g.turn || g.dynasty?.current.recorded)) return;

  if (g.settings.mode === 'campaign') { add(g, campaignEnding(g)); return; }
  if (g.monthsAsPresident <= 0 && g.office !== 'president') {
    add(g, finalKind(g) === 'retired' ? 'retired' : 'defeated');
    return;
  }
  const d = g.dynasty;
  const h = d?.current;
  add(g, classify(g, {
    kind: finalKind(g), approval: g.approval,
    debtChange: g.economy.debtToGdp - (h?.startDebtToGdp ?? g.history[0]?.debtToGdp ?? g.economy.debtToGdp),
    laws: Math.max(0, g.stats.lawsPassed - (h && !h.recorded ? h.lawsStart : 0)),
    crises: Math.max(0, g.stats.crisesResolved - (h && !h.recorded ? h.crisesStart : 0)),
  }));
}

/** Restore collectible endings from saves made before 1.5.0. Safe to call repeatedly. */
export function migrateEndings(g: GameState): void {
  if (g.endings && g.endings.migrated && Array.isArray(g.endings.reached)) {
    g.endings.reached = g.endings.reached.filter((e) => e && isEndingId(e.id));
    recordFinalEnding(g);
    return;
  }
  g.endings = { v: 1, reached: [], migrated: true };
  for (const t of g.dynasty?.terms ?? []) {
    const original = g.endReason;
    if (t.ending !== 'removed' && g.endReason.startsWith('Removed')) g.endReason = '';
    const id = g.settings.mode === 'campaign' ? campaignEnding(g) : classify(g, {
      kind: t.ending, approval: t.approvalEnd,
      debtChange: t.state.debtToGdp - t.startDebtToGdp,
      laws: t.laws, crises: t.crises,
    }, true);
    g.endReason = original;
    add(g, id, t.endTurn, t.toYear, t.name);
  }
  recordFinalEnding(g);
}

export function canConcludePresidency(g: GameState): boolean {
  return !g.gameOver && g.office === 'president' && !g.dynasty?.pending && g.monthsAsPresident >= 12;
}

/** Endings share the existing lifetime achievement record, which iCloud already syncs. */
export function parseEndingsCollection(raw: string | null): EndingsCollection {
  if (!raw) return {};
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const out: EndingsCollection = {};
    for (const e of ENDINGS) {
      const at = o[e.gameCenterId];
      if (typeof at === 'number' && Number.isFinite(at)) out[e.id] = { firstAt: at, year: 0, name: '' };
    }
    return out;
  } catch { return {}; }
}

export function mergeEndings(a: EndingsCollection, b: EndingsCollection): EndingsCollection {
  const out: EndingsCollection = { ...a };
  for (const e of ENDINGS) {
    const x = out[e.id], y = b[e.id];
    if (y && (!x || y.firstAt < x.firstAt)) out[e.id] = y;
  }
  return out;
}

export function endingsFromGame(g: GameState, now = Date.now()): EndingsCollection {
  const out: EndingsCollection = {};
  for (const e of g.endings?.reached ?? []) {
    if (isEndingId(e.id) && !out[e.id]) out[e.id] = { firstAt: now, year: e.year, name: e.name };
  }
  return out;
}

export function endingAchievementProgress(c: EndingsCollection): { id: string; percent: number }[] {
  const out: { id: string; percent: number }[] = [];
  for (const e of ENDINGS) if (c[e.id]) out.push({ id: e.gameCenterId, percent: 100 });
  if (ENDINGS.every((e) => c[e.id])) out.push({ id: ALL_ENDINGS_ACHIEVEMENT.id, percent: 100 });
  return out;
}
