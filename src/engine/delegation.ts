import type { Effect, GameEvent, GameState, EventOption } from './types';
import { loadContent } from '../content/loader';
import { choose, eventFor } from './core';

export const DELEGATION_CATEGORIES = ['appointments', 'requests', 'ceremonial', 'media', 'local'] as const;
export type DelegationCategory = (typeof DELEGATION_CATEGORIES)[number];
export type DelegationStyle = 'past' | 'cautious' | 'bold';
export const DELEGATION_STYLES: DelegationStyle[] = ['past', 'cautious', 'bold'];

interface Preference { count: number; total: number }
export interface StaffDecision {
  eventId: string; option: number; title: string; choice: string;
  category: DelegationCategory; style: DelegationStyle;
  day: number; date: string;
}
export interface StaffDay { date: string; decisions: StaffDecision[] }
export interface DelegationState {
  v: 1;
  categories: DelegationCategory[];
  style: DelegationStyle;
  history: { category: DelegationCategory | null; boldness: number }[];
  days: StaffDay[];
}

export function initialDelegation(): DelegationState {
  return { v: 1, categories: [], style: 'past', history: [], days: [] };
}

const isCategory = (x: unknown): x is DelegationCategory => DELEGATION_CATEGORIES.includes(x as DelegationCategory);
export function migrateDelegation(g: GameState): void {
  if (!g.delegation) return;
  const d = g.delegation;
  const fresh = initialDelegation();
  fresh.categories = Array.isArray(d.categories) ? [...new Set(d.categories.filter(isCategory))] : [];
  fresh.style = DELEGATION_STYLES.includes(d.style) ? d.style : 'past';
  fresh.history = Array.isArray(d.history)
    ? d.history.filter((h) => h && Number.isFinite(h.boldness) && (h.category === null || isCategory(h.category))).slice(-40)
    : [];
  fresh.days = Array.isArray(d.days)
    ? d.days.filter((x) => x && typeof x.date === 'string' && Array.isArray(x.decisions)).slice(0, 14)
    : [];
  g.delegation = fresh;
}

const ASSIST = /\b(appoint\w*|ambassador\w*|nomine\w*|hiring|hire\w*|staff\w*|reshuffle|personnel|interns?|deputy|advisor\w*|adviser\w*|vacancies)\b/i;
const CEREMONIAL = /\b(ceremon\w*|parade|holiday|thanksgiving|portrait\w*|anniversary|award\w*|medal\w*|championship|champions|county fair|festival|reception|tour\w*|named? a|naming|tribute|memorial|commemorat\w*|opening|state visit|dinner|luncheon|holiday travel)\b/i;
const REQUEST = /\b(request\w*|invit\w*|offer\w*|meeting|meet with|letters?|calendar|schedule|travel|weekend|lunch|visit\w*|petition)\b/i;
const SERIOUS = /\b(crisis|crises|emergenc\w*|shooting|attack\w*|terror\w*|war|nuclear|missile|invasion|scandal|impeach\w*|indict\w*|investigat\w*|leak\w*|ethics|outbreak|collapse|disaster|wildfire|hurricane|earthquake|tornado|flood\w*|shortage|sanction\w*|threat\w*|deploy\w*|strike\w*|shutdown|election interference|court|lawsuit\w*|pardon\w*|abortion|gun\w*|death|died|killed|controvers\w*|pray\w*|papal|military)\b/i;

const SUBSTANTIVE = /\b(first 100 days|national|abroad|overseas|foreign|tariff\w*|treat(?:y|ies)|union\w*|tax\w*|federal funding|sue\w*|legalization|health scare|vandal\w*|pope|church|mosqu\w*|synagogue|religio\w*|faith|9\/11|troops|weapons?|border|immigra\w*|social security|medicaid|medicare)\b/i;
const SCALE: Record<string, number> = {
  approval: 1.5, capital: 1, funds: 0.5, gdpGrowth: 8, inflation: 8, unemployment: 8,
  deficitBn: 0.2, consumerConf: 0.6, businessConf: 0.6, stockIndex: 0.05, energyPrice: 0.6,
  housingAfford: 0.6, manufacturing: 0.6, stability: 1.2, cyber: 0.6, intel: 0.6,
  partyUnity: 0.6, integrity: 1.2, scandal: 1.5, media: 0.6, congressRel: 0.6,
};
function magnitude(e: Effect): number {
  if (!Number.isFinite(e.v)) return Infinity;
  const scale = e.s ? (SCALE[e.s] ?? 1) : e.tension ? 1.5 : 0.5;
  return Math.abs(e.v) * scale;
}
function impact(o: EventOption): number {
  return o.effects.reduce((sum, e) => sum + magnitude(e), 0);
}

/** Return a routine category only when the item is safe to delegate. Everything else stays with the player. */
export function routineCategory(ev: GameEvent | undefined): DelegationCategory | null {
  if (!ev || (ev.category !== 'inbox' && ev.category !== 'decision') || ev.crisis || ev.stage !== undefined) return null;
  if (/^(cr-|pv-|lg-|sc-|brink)/.test(ev.id)) return null;
  if (['Emergencies', 'Intelligence', 'Scandals', 'Campaign', 'Lobbyists'].includes(ev.source)) return null;
  if (!ev.options?.length) return null;
  if (ev.options.some((o) => o.next || o.remember)) return null;
  const text = ev.title + ' ' + ev.body;
  // The annual turkey pardon is ceremonial despite the word "pardon".
  const safeText = ev.id === 'w3-oval-pardon-turkey' ? ev.title.replace(/pardon/i, 'ceremony') : text;
  if (SERIOUS.test(safeText) || SUBSTANTIVE.test(ev.title)) return null;
  for (const o of ev.options) {
    if (impact(o) > 8) return null;
    for (const e of o.effects) {
      if (magnitude(e) > 4.5) return null;
      if (e.tension || (e.s === 'scandal' && e.v !== 0) || (e.s === 'integrity' && e.v < 0)) return null;
      if (e.s === 'deficitBn' && Math.abs(e.v) > 5) return null;
    }
  }
  // Follow-ups marked as another event's continuation are never routine.
  if (continuations().has(ev.id)) return null;

  const title = ev.title;
  const political = /\b(budget|bill|veto|reform|policy|policies|mandate\w*|protest\w*|vote|voting|ballot|police|prison\w*|cannabis|fentanyl|deaths?|federal|state of the union|judicial|recess|tie-breaker|transition|force|tariffs?|counts?|brink|closure\w*|closing)\b/i;
  if (political.test(title) && !( /^(Naming a post office|State of the Union guests)$/.test(title))) return null;
  if (CEREMONIAL.test(title)) return 'ceremonial';
  if (ASSIST.test(title)) return 'appointments';
  const local = ev.source === 'Governors' || ev.source === 'District';
  if (REQUEST.test(title)) {
    if (ev.source === 'Media' && /\b(interview|podcast|tv|broadcast|press|interview\w*)\b/i.test(title)) return 'media';
    return local ? 'local' : 'requests';
  }
  if (ev.category === 'decision') return null;
  if (ev.source === 'Media' && /\b(interview|podcast|show|press|tv|video|viral|clip|poll\w*|op-ed|impression|broadcast|photo\w*)\b/i.test(title)) return 'media';
  if (local && /\b(mail|letters?|town hall|library|school|teacher\w*|students?|team|veterans|community|charity|park|snow|dmv|reading)\b/i.test(title)) return 'local';
  if (ASSIST.test(ev.body)) return 'appointments';
  if (CEREMONIAL.test(ev.body)) return 'ceremonial';
  if (REQUEST.test(ev.body)) return 'requests';
  return null;
}

const PLAYER_ONLY = new Set([
  'First 100 days', 'Oval Office address', 'Place a hold on a nominee', 'Automation in call centers',
  'Deputy Chief of Staff resigns', 'Critical minerals deal', 'Secretary of State travel plan',
  'State visit from the King', 'Union', 'Nurse staffing ratios', 'Haiti requests an international force',
]);

let continuationCache: Set<string> | null = null;
function continuations(): Set<string> {
  if (!continuationCache) {
    continuationCache = new Set();
    for (const e of loadContent().list) for (const o of e.options) if (o.next) continuationCache.add(o.next);
  }
  return continuationCache;
}

/** Relative boldness of each option, independent of party or ideology. */
export function optionBoldness(ev: GameEvent): number[] {
  const raw = ev.options.map((o) => {
    let score = impact(o);
    if (/\b(decline|refuse|wait|delay|monitor|review|postpone|ignore|stay|keep|maintain|limited|quiet|quietly|partial|send a deputy|send deputy|delegate|cancel|no action|do nothing|hold off)\b/i.test(o.label)) score -= 2;
    if (/\b(accept|attend|launch|expand|increase|full|all|personal|personally|host|approve|publicly|major|lead)\b/i.test(o.label)) score += 2;
    return score;
  });
  const min = Math.min(...raw), max = Math.max(...raw);
  return raw.map((v) => max === min ? 0.5 : (v - min) / (max - min));
}

/** Record only decisions the player makes; staff and expired items do not teach staff. */
export function recordPlayerDecision(g: GameState, eventId: string, idx: number): void {
  const ev = eventFor(eventId);
  if (!ev || !ev.options[idx]) return;
  const d = g.delegation ?? (g.delegation = initialDelegation());
  d.history.push({ category: routineCategory(ev), boldness: optionBoldness(ev)[idx] });
  if (d.history.length > 40) d.history.splice(0, d.history.length - 40);
}

export function staffChoice(g: GameState, ev: GameEvent): { index: number; affordable: boolean } {
  const d = g.delegation ?? initialDelegation();
  const bold = optionBoldness(ev);
  const category = routineCategory(ev);
  let target = 0;
  if (d.style === 'bold') target = 1;
  else if (d.style === 'past') {
    const same: Preference = { count: 0, total: 0 };
    const all: Preference = { count: 0, total: 0 };
    for (const h of d.history) {
      all.count++; all.total += h.boldness;
      if (h.category === category) { same.count++; same.total += h.boldness; }
    }
    if (same.count) target = same.total / same.count;
    else if (all.count) target = all.total / all.count;
    else target = 0;
  }
  let best = -1;
  let bestScore = Infinity;
  ev.options.forEach((o, i) => {
    const capital = o.effects.filter((e) => e.s === 'capital').reduce((s, e) => s + e.v, 0);
    const funds = o.effects.filter((e) => e.s === 'funds').reduce((s, e) => s + e.v, 0);
    if (-capital > g.capital || -funds > g.funds) return;
    const harm = o.effects.reduce((s, e) => {
      if (e.s === 'approval' && e.v < 0) return s - e.v;
      if (e.s === 'stability' && e.v < 0) return s - e.v;
      return s;
    }, 0);
    const score = Math.abs(bold[i] - target) + (d.style === 'cautious' ? harm * 0.3 : 0);
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return { index: best, affordable: best >= 0 };
}

export function delegationUnlocked(g: GameState): boolean {
  return g.settings.fullGameUnlocked === true;
}

function unavailable(g: GameState): boolean {
  return g.gameOver || !!g.dynasty?.pending;
}

export function delegateCurrentInbox(g: GameState): number {
  const d = g.delegation;
  if (!d || !delegationUnlocked(g) || unavailable(g) || !d.categories.length) return 0;
  let count = 0;
  const monthDays = d.days.filter((x) => x.date.startsWith(monthKey(g)));
  let day = monthDays.length ? Math.min(28, Math.max(...monthDays.map((x) => Number(x.date.slice(-2)))) + 1) : 1;
  while (isWeekend(g.year, g.month, day)) day = day >= 28 ? day - 1 : day + 1;
  while (isWeekend(g.year, g.month, day)) day--;
  for (const p of [...g.inbox]) {
    if (g.gameOver) break;
    const ev = eventFor(p.eventId);
    const category = routineCategory(ev);
    if (!category || !d.categories.includes(category)) continue;
    const { index, affordable } = staffChoice(g, ev);
    if (!affordable) continue;
    const opt = ev.options[index];
    if (!choose(g, ev.id, index)) continue;
    // The game advances by month. Give each staff decision a weekday within that simulated month.
    const date = monthKey(g) + '-' + String(day).padStart(2, '0');
    const decision: StaffDecision = {
      eventId: ev.id, option: index, title: ev.title, choice: opt.label,
      category, style: d.style, day, date,
    };
    let report = d.days.find((x) => x.date === date);
    if (!report) {
      report = { date, decisions: [] };
      d.days.unshift(report);
      d.days.sort((a, b) => b.date.localeCompare(a.date));
    }
    report.decisions.push(decision);
    d.days = d.days.slice(0, 14);
    count++;
  }
  return count;
}

function monthKey(g: GameState): string {
  return g.year + '-' + String(g.month).padStart(2, '0');
}
function isWeekend(year: number, month: number, day: number): boolean {
  const w = new Date(Date.UTC(year, month, day)).getUTCDay();
  return w === 0 || w === 6;
}

/** Each month, staff collect additional routine mail in the kinds of work delegated to them. */
export function deliverRoutineMail(g: GameState): void {
  const d = g.delegation;
  if (!d || !delegationUnlocked(g) || unavailable(g) || !d.categories.length) return;
  let seed = (g.turn * 2654435761 + (g.settings.seed ?? 1) * 40503) >>> 0;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const count = 1 + (random() < 0.5 ? 1 : 0);
  for (let n = 0; n < count; n++) {
    const eligible = loadContent().list.filter((e) => {
      const c = routineCategory(e);
      return c !== null && d.categories.includes(c) && e.weight > 0 && e.offices.includes(g.office)
        && !g.inbox.some((p) => p.eventId === e.id);
    });
    if (!eligible.length) return;
    const fresh = eligible.filter((e) => g.turn - (g.seen[e.id] ?? -99) >= 12);
    const pool = fresh.length ? fresh : eligible;
    const e = pool[Math.floor(random() * pool.length)];
    g.inbox.push({ eventId: e.id, arrivedTurn: g.turn });
    g.seen[e.id] = g.turn;
  }
}

export function configureDelegation(g: GameState, change: { categories?: DelegationCategory[]; style?: DelegationStyle }): boolean {
  if (unavailable(g)) return false;
  const d = g.delegation ?? initialDelegation();
  const disabling = change.style === undefined && change.categories?.every((c) => d.categories.includes(c));
  if (!delegationUnlocked(g) && !disabling) return false;
  if (change.categories) {
    if (!change.categories.every(isCategory)) return false;
    d.categories = [...new Set(change.categories)];
  }
  if (change.style) {
    if (!DELEGATION_STYLES.includes(change.style)) return false;
    d.style = change.style;
  }
  g.delegation = d;
  delegateCurrentInbox(g);
  return true;
}
