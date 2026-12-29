/**
 * President Sim 1.1.0: Daily Crisis.
 *
 * Every player gets the same Daily Crisis on the same UTC date. The crisis is drawn from the existing
 * scenario library (decisions 1 and 2) and the existing multi-stage national crisis chains (decision 3,
 * the aftermath). The Challenge Pass "Hard mode" variant adds the last two stages of that crisis chain,
 * for five decisions, and hides the hint text under each option.
 *
 * Scoring is deterministic and identical for every player: each option has a fixed quality derived from
 * its own effects, and the final score is 0-100 relative to the best and worst possible play of that day.
 *
 * Streaks use UTC days. Kind miss rule: one missed day per ISO week is frozen automatically.
 */
import type { StorageAdapter } from './save';
import { hashStr, makeRng, next as nextRandom } from './rng';
import { ALL_SCENARIOS } from './scenarios/library';
import type { ScenarioDef, ScenarioOption, ScenarioEffect } from './scenarios/types';
import { loadContent } from '../content/loader';
import type { Effect, GameEvent } from './types';

export type DailyMode = 'standard' | 'hard';

// ------------------------------------------------------------------ dates (UTC)

export function utcDateKey(d: Date = new Date()): string { return d.toISOString().slice(0, 10); }
export function isDateKey(s: unknown): s is string { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')); }
export function addDays(key: string, days: number): string { return new Date(Date.parse(key + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10); }
export function daysBetween(from: string, to: string): number { return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000); }
/** ISO-8601 week key, e.g. 2026-W53, in UTC. */
export function isoWeekKey(key: string): string {
  const d = new Date(key + 'T00:00:00Z');
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
  return d.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}

// ------------------------------------------------------------------ daily selection

let scenarioPoolCache: ScenarioDef[] | null = null;
const scenarioPool = (): ScenarioDef[] => scenarioPoolCache ?? (scenarioPoolCache = [...ALL_SCENARIOS].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
let chainRootsCache: GameEvent[] | null = null;
function chainRoots(): GameEvent[] {
  if (chainRootsCache) return chainRootsCache;
  const db = loadContent();
  chainRootsCache = db.list.filter((e) => e.id.startsWith('cr-') && e.id.endsWith('-1') && e.offices.includes('president')).sort((a, b) => (a.id < b.id ? -1 : 1));
  return chainRootsCache;
}

export interface DailyPick { date: string; scenarioId: string; chainRootId: string }
/** Dates before this UTC day keep the original selection, so previously played crises and archive replays stay the same. */
export const DAILY_CYCLE_START = '2026-12-30';

function legacyPick(date: string): DailyPick {
  const pool = scenarioPool();
  const roots = chainRoots();
  const scenario = pool[hashStr('president-sim-daily-crisis:' + date) % pool.length];
  const root = roots[hashStr('president-sim-daily-aftermath:' + date) % roots.length];
  return { date, scenarioId: scenario.id, chainRootId: root.id };
}

type CycleKind = 'crisis' | 'aftermath';
const cycleCache = new Map<CycleKind, string[][]>();

/**
 * Builds shuffled cycles. Items from the end of one cycle cannot open the next cycle,
 * preventing a near-immediate repeat across the boundary.
 */
function cycleOrder<T extends { id: string }>(kind: CycleKind, pool: readonly T[], cycle: number): string[] {
  let cache = cycleCache.get(kind);
  if (!cache) { cache = []; cycleCache.set(kind, cache); }
  const separation = Math.max(0, Math.min(kind === 'crisis' ? 10 : 5, Math.floor((pool.length - 1) / 3)));
  for (let current = cache.length; current <= cycle; current++) {
    const order = pool.map((x) => x.id);
    const rng = makeRng(hashStr('president-sim-daily-' + kind + '-cycle-v2:' + current));
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(nextRandom(rng) * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (separation > 0) {
      const previous = current === 0
        ? Array.from({ length: separation }, (_, i) => {
            const old = legacyPick(addDays(DAILY_CYCLE_START, -1 - i));
            return kind === 'crisis' ? old.scenarioId : old.chainRootId;
          })
        : cache[current - 1].slice(-separation);
      const recent = new Set(previous);
      for (let i = 0; i < separation; i++) {
        if (!recent.has(order[i])) continue;
        const j = order.findIndex((id, index) => index >= separation && !recent.has(id));
        if (j >= 0) [order[i], order[j]] = [order[j], order[i]];
      }
    }
    cache.push(order);
  }
  return cache[cycle];
}

function pickInCycle<T extends { id: string }>(kind: CycleKind, pool: readonly T[], date: string): string {
  const elapsed = daysBetween(DAILY_CYCLE_START, date);
  const cycle = Math.floor(elapsed / pool.length);
  return cycleOrder(kind, pool, cycle)[elapsed % pool.length];
}

/** The crisis for a UTC date. Depends only on the date, so every player gets the same one. */
export function dailyPick(date: string): DailyPick {
  if (date < DAILY_CYCLE_START) return legacyPick(date);
  return {
    date,
    scenarioId: pickInCycle('crisis', scenarioPool(), date),
    chainRootId: pickInCycle('aftermath', chainRoots(), date),
  };
}

// ------------------------------------------------------------------ steps and options

export interface DailyOption {
  id: string;
  label: string;
  /** Short hint (benefits or explanation). Hidden in Hard mode. */
  hint: string;
  risk: string;
  reaction: string;
  quality: number;
  next?: string;
  escalate?: boolean;
}
export interface DailyStep {
  index: number;
  total: number;
  source: 'scenario' | 'crisis';
  sourceId: string;
  headline: string;
  situation: string;
  briefing: string;
  options: DailyOption[];
}

const BAD_UP = new Set(['inflation', 'unemployment', 'deficitBn', 'scandal', 'energyPrice', 'debt', 'debtToGdp']);
function effectQuality(effects: readonly Effect[]): number {
  let q = 0;
  for (const e of effects) {
    const v = Number(e.v) || 0;
    if (e.s) {
      const scale = e.s === 'stockIndex' ? 1 / 100 : e.s === 'deficitBn' ? 1 / 5 : 1;
      q += (BAD_UP.has(e.s) ? -v : v) * scale;
    } else if (e.rel) q += v * 0.3;
    else if (e.faction) q += v * 0.2;
    else if (e.tension) q -= v * 0.3;
  }
  return q;
}
const EXTRA_GOOD_UP: (keyof ScenarioEffect)[] = ['allianceCohesion', 'intlReputation', 'publicTrust', 'humanitarian', 'environment', 'militaryReadiness'];
function scenarioQuality(o: ScenarioOption): number {
  let q = effectQuality(o.effects) - (Number(o.escalationDelta) || 0) * 4;
  for (const e of o.effects) for (const k of EXTRA_GOOD_UP) { const v = e[k]; if (typeof v === 'number') q += v * 0.5; }
  if (typeof o.effects !== 'undefined') for (const e of o.effects) if (typeof e.defenseSpendBn === 'number') q -= 0;
  if (o.resolves) q += ({ peaceful: 4, victory: 4, concession: 0, stalemate: -1, escalated: -4, disaster: -8 } as Record<string, number>)[o.resolves] ?? 0;
  return Math.round(q * 100) / 100;
}

function scenarioStep(def: ScenarioDef, stage: 1 | 'escalation' | 'resolution', index: number, total: number): DailyStep {
  if (stage === 1) {
    return { index, total, source: 'scenario', sourceId: def.id, headline: def.name, situation: def.initialSituation, briefing: def.intelBriefing, options: def.options.map((o) => ({ id: o.id, label: o.label, hint: o.benefits, risk: o.risks, reaction: o.publicReaction, quality: scenarioQuality(o), escalate: (Number(o.escalationDelta) || 0) >= 1 && !o.resolves })) };
  }
  const st = stage === 'escalation' ? def.escalationStage : def.resolutionStage;
  return { index, total, source: 'scenario', sourceId: def.id, headline: st.headline, situation: st.situation, briefing: st.intelBriefing, options: st.options.map((o) => ({ id: o.id, label: o.label, hint: o.benefits, risk: o.risks, reaction: o.publicReaction, quality: scenarioQuality(o) })) };
}
function crisisStep(ev: GameEvent, index: number, total: number): DailyStep {
  return { index, total, source: 'crisis', sourceId: ev.id, headline: ev.title, situation: ev.body, briefing: '', options: ev.options.map((o, i) => ({ id: ev.id + '#' + i, label: o.label, hint: o.explain, risk: '', reaction: '', quality: Math.round(effectQuality(o.effects) * 100) / 100, next: o.next })) };
}

export const dailyDecisionCount = (mode: DailyMode) => (mode === 'hard' ? 5 : 3);

/**
 * The step the player faces after making the given choices. Returns null when the run is complete.
 * choices[i] is the option id chosen at step i.
 */
export function dailyStep(date: string, mode: DailyMode, choices: readonly string[]): DailyStep | null {
  const total = dailyDecisionCount(mode);
  const i = choices.length;
  if (i >= total) return null;
  const pick = dailyPick(date);
  const def = ALL_SCENARIOS.find((s) => s.id === pick.scenarioId)!;
  if (i === 0) return scenarioStep(def, 1, 0, total);
  if (i === 1) {
    const first = def.options.find((o) => o.id === choices[0]);
    const esc = !!first && (Number(first.escalationDelta) || 0) >= 1 && !first.resolves;
    return scenarioStep(def, esc ? 'escalation' : 'resolution', 1, total);
  }
  const db = loadContent();
  let ev: GameEvent | undefined = db.events[pick.chainRootId];
  for (let k = 2; k < i && ev; k++) {
    const opt: DailyOption | undefined = crisisStep(ev, k, total).options.find((o) => o.id === choices[k]);
    ev = opt?.next ? db.events[opt.next] : undefined;
  }
  if (!ev) return null;
  return crisisStep(ev, i, total);
}

/** Localizes a step's text through the supplied localizers (scenario and event overlays), falling back to English. */
export function localizeDailyStep(step: DailyStep, date: string, mode: DailyMode, choices: readonly string[], locScenario: (d: ScenarioDef) => ScenarioDef, locEvent: (e: GameEvent) => GameEvent): DailyStep {
  if (step.source === 'crisis') {
    const ev = loadContent().events[step.sourceId];
    if (!ev) return step;
    const l = locEvent(ev);
    return { ...step, headline: l.title, situation: l.body, options: step.options.map((o, i) => ({ ...o, label: l.options[i]?.label ?? o.label, hint: l.options[i]?.explain ?? o.hint })) };
  }
  const def = ALL_SCENARIOS.find((s) => s.id === step.sourceId);
  if (!def) return step;
  const l = locScenario(def);
  const rebuilt = dailyStep(date, mode, choices);
  void rebuilt;
  if (step.index === 0) {
    return { ...step, headline: l.name, situation: l.initialSituation, briefing: l.intelBriefing, options: step.options.map((o, i) => ({ ...o, label: l.options[i]?.label ?? o.label, hint: l.options[i]?.benefits ?? o.hint, risk: l.options[i]?.risks ?? o.risk, reaction: l.options[i]?.publicReaction ?? o.reaction })) };
  }
  const first = def.options.find((o) => o.id === choices[0]);
  const esc = !!first && (Number(first.escalationDelta) || 0) >= 1 && !first.resolves;
  const st = esc ? l.escalationStage : l.resolutionStage;
  return { ...step, headline: st.headline, situation: st.situation, briefing: st.intelBriefing, options: step.options.map((o, i) => ({ ...o, label: st.options[i]?.label ?? o.label, hint: st.options[i]?.benefits ?? o.hint, risk: st.options[i]?.risks ?? o.risk, reaction: st.options[i]?.publicReaction ?? o.reaction })) };
}

// ------------------------------------------------------------------ scoring

function enumerate(date: string, mode: DailyMode, choices: string[], raw: number, out: number[]) {
  const step = dailyStep(date, mode, choices);
  if (!step) { out.push(raw); return; }
  for (const o of step.options) enumerate(date, mode, [...choices, o.id], raw + o.quality, out);
}
const rangeCache = new Map<string, { min: number; max: number }>();
export function dailyScoreRange(date: string, mode: DailyMode): { min: number; max: number } {
  const k = date + ':' + mode;
  const hit = rangeCache.get(k);
  if (hit) return hit;
  const out: number[] = [];
  enumerate(date, mode, [], 0, out);
  const r = { min: Math.min(...out), max: Math.max(...out) };
  rangeCache.set(k, r);
  return r;
}
export function rawScore(date: string, mode: DailyMode, choices: readonly string[]): number {
  let raw = 0; const path: string[] = [];
  for (const c of choices) { const s = dailyStep(date, mode, path); const o = s?.options.find((x) => x.id === c); if (!o) break; raw += o.quality; path.push(c); }
  return raw;
}
/** 0-100 score for a completed run. */
export function dailyScore(date: string, mode: DailyMode, choices: readonly string[]): number {
  const { min, max } = dailyScoreRange(date, mode);
  const raw = rawScore(date, mode, choices);
  if (max <= min) return 100;
  return Math.max(0, Math.min(100, Math.round(((raw - min) / (max - min)) * 100)));
}
export type DailyChoiceRating = 'best' | 'good' | 'risky' | 'worst' | 'equal';
/** Rates one choice against the other options available at the same decision. */
export function dailyChoiceRating(step: DailyStep, optionId: string): DailyChoiceRating | null {
  const option = step.options.find((o) => o.id === optionId);
  if (!option) return null;
  const qualities = step.options.map((o) => o.quality);
  const min = Math.min(...qualities), max = Math.max(...qualities);
  if (max === min) return 'equal';
  if (option.quality === max) return 'best';
  if (option.quality === min) return 'worst';
  return (option.quality - min) / (max - min) >= 0.5 ? 'good' : 'risky';
}

export interface DailyBreakdownEntry { step: DailyStep; option: DailyOption; rating: DailyChoiceRating }
export function dailyBreakdown(date: string, mode: DailyMode, choices: readonly string[]): DailyBreakdownEntry[] {
  const entries: DailyBreakdownEntry[] = [];
  for (let i = 0; i < choices.length; i++) {
    const step = dailyStep(date, mode, choices.slice(0, i));
    const option = step?.options.find((o) => o.id === choices[i]);
    if (!step || !option) break;
    entries.push({ step, option, rating: dailyChoiceRating(step, option.id)! });
  }
  return entries;
}

/** Effects of a national crisis choice, whose content has no written public reaction. */
export function dailyCrisisEffects(step: DailyStep, optionId: string): Effect[] {
  if (step.source !== 'crisis') return [];
  const index = step.options.findIndex((o) => o.id === optionId);
  return index < 0 ? [] : loadContent().events[step.sourceId]?.options[index]?.effects ?? [];
}

export type DailyGrade = 'A' | 'B' | 'C' | 'D' | 'F';
export function dailyGrade(score: number): DailyGrade { return score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F'; }

// ------------------------------------------------------------------ saved state, streaks and freezes

export interface DailyRun { score: number; choices: string[]; grade: DailyGrade }
export interface DailyCrisisState {
  v: 1;
  /** Completed runs keyed by UTC date, then mode. */
  runs: Record<string, Partial<Record<DailyMode, DailyRun>>>;
  streak: number;
  bestStreak: number;
  /** UTC date of the last completion that counted for the streak (today's crisis only). */
  lastDate: string | null;
  /** ISO weeks in which the automatic freeze was used. */
  freezeWeeks: string[];
  /** Days that were covered by a freeze (for display). */
  frozenDays: string[];
  played: number;
  reminderAsked: boolean;
  reminderEnabled: boolean;
  reminderHour: number;
}
export const DAILY_KEY = 'potus-daily-crisis-v1';
export const DEFAULT_REMINDER_HOUR = 19;
export function emptyDailyState(): DailyCrisisState {
  return { v: 1, runs: {}, streak: 0, bestStreak: 0, lastDate: null, freezeWeeks: [], frozenDays: [], played: 0, reminderAsked: false, reminderEnabled: false, reminderHour: DEFAULT_REMINDER_HOUR };
}
export async function loadDailyState(a: StorageAdapter): Promise<DailyCrisisState> {
  try {
    const s = await a.getItem(DAILY_KEY);
    if (!s) return emptyDailyState();
    const o = JSON.parse(s) as Partial<DailyCrisisState>;
    const base = emptyDailyState();
    return {
      ...base, ...o, v: 1,
      runs: o.runs && typeof o.runs === 'object' ? o.runs : {},
      freezeWeeks: Array.isArray(o.freezeWeeks) ? o.freezeWeeks.filter((x) => typeof x === 'string') : [],
      frozenDays: Array.isArray(o.frozenDays) ? o.frozenDays.filter((x) => typeof x === 'string') : [],
      lastDate: isDateKey(o.lastDate) ? o.lastDate : null,
      reminderHour: typeof o.reminderHour === 'number' && o.reminderHour >= 0 && o.reminderHour <= 23 ? Math.floor(o.reminderHour) : DEFAULT_REMINDER_HOUR,
    };
  } catch { return emptyDailyState(); }
}
export async function saveDailyState(a: StorageAdapter, s: DailyCrisisState): Promise<void> { try { await a.setItem(DAILY_KEY, JSON.stringify(s)); } catch { /* storage full or unavailable: keep playing */ } }

export interface StreakOutcome { state: DailyCrisisState; counted: boolean; freezeUsed: boolean; continued: boolean }

/**
 * Records a completed run. Only today's crisis (date === today) moves the streak; archive replays are saved
 * but never change it. Replaying a day keeps the best score.
 */
export function recordDailyRun(prev: DailyCrisisState, date: string, mode: DailyMode, choices: readonly string[], today: string): StreakOutcome {
  const score = dailyScore(date, mode, choices);
  const state: DailyCrisisState = { ...prev, runs: { ...prev.runs }, freezeWeeks: [...prev.freezeWeeks], frozenDays: [...prev.frozenDays] };
  const day = { ...(state.runs[date] ?? {}) };
  const old = day[mode];
  day[mode] = !old || score > old.score ? { score, choices: [...choices], grade: dailyGrade(score) } : old;
  state.runs[date] = day;
  state.played = prev.played + 1;
  if (date !== today) return { state, counted: false, freezeUsed: false, continued: false };
  if (state.lastDate === today) return { state, counted: false, freezeUsed: false, continued: false };
  let freezeUsed = false; let continued = false;
  if (!state.lastDate) state.streak = 1;
  else {
    const gap = daysBetween(state.lastDate, today);
    if (gap === 1) { state.streak += 1; continued = true; }
    else if (gap === 2) {
      const missed = addDays(today, -1);
      const week = isoWeekKey(missed);
      if (!state.freezeWeeks.includes(week)) { state.freezeWeeks.push(week); state.frozenDays.push(missed); state.streak += 1; freezeUsed = true; continued = true; }
      else state.streak = 1;
    } else state.streak = 1;
  }
  state.lastDate = today;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  return { state, counted: true, freezeUsed, continued };
}

/** The streak to show today, allowing for a freeze that is still available for a single missed day. */
export function currentStreak(s: DailyCrisisState, today: string): number {
  if (!s.lastDate) return 0;
  const gap = daysBetween(s.lastDate, today);
  if (gap <= 1) return s.streak;
  if (gap === 2 && !s.freezeWeeks.includes(isoWeekKey(addDays(today, -1)))) return s.streak;
  return 0;
}
export function freezeAvailableThisWeek(s: DailyCrisisState, today: string): boolean { return !s.freezeWeeks.includes(isoWeekKey(today)); }
export function completedToday(s: DailyCrisisState, today: string): boolean { return !!s.runs[today] && Object.keys(s.runs[today]).length > 0; }
export function bestScoreFor(s: DailyCrisisState, date: string): number | null {
  const d = s.runs[date]; if (!d) return null;
  const vals = Object.values(d).map((r) => r!.score);
  return vals.length ? Math.max(...vals) : null;
}

// ------------------------------------------------------------------ Challenge Pass gating

export const ARCHIVE_DAYS = 7;
/** The previous 7 UTC dates, newest first. */
export function archiveDates(today: string): string[] { return Array.from({ length: ARCHIVE_DAYS }, (_, i) => addDays(today, -(i + 1))); }
export function canPlayDaily(date: string, today: string, hasPass: boolean): boolean {
  if (date === today) return true;
  return hasPass && archiveDates(today).includes(date);
}
export function canPlayHardMode(hasPass: boolean): boolean { return hasPass; }

// ------------------------------------------------------------------ titles (unlock progression)

export interface DailyTitle { id: string; streak: number; name: string }
export const DAILY_TITLES: DailyTitle[] = [
  { id: 'rookie', streak: 1, name: 'Briefing Rookie' },
  { id: 'aide', streak: 3, name: 'Situation Room Aide' },
  { id: 'advisor', streak: 7, name: 'Crisis Advisor' },
  { id: 'chief', streak: 14, name: 'Chief of Staff' },
  { id: 'cic', streak: 30, name: 'Commander in Chief' },
  { id: 'statesman', streak: 60, name: 'Elder Statesman' },
];
/** Titles stay unlocked once earned: based on the best streak. */
export function unlockedTitle(bestStreak: number): DailyTitle | null { let t: DailyTitle | null = null; for (const x of DAILY_TITLES) if (bestStreak >= x.streak) t = x; return t; }
export function nextTitle(bestStreak: number): DailyTitle | null { return DAILY_TITLES.find((x) => bestStreak < x.streak) ?? null; }

// ------------------------------------------------------------------ Game Center mapping

export const DAILY_LEADERBOARD_ID = 'presidentsim_daily_crisis_score';
export const STREAK_LEADERBOARD_ID = 'presidentsim_daily_crisis_streak';
export const DAILY_ACHIEVEMENTS = {
  first: 'presidentsim_daily_first_crisis',
  streak7: 'presidentsim_daily_streak_7',
  streak30: 'presidentsim_daily_streak_30',
  perfect: 'presidentsim_daily_perfect_score',
} as const;
export function dailyAchievementProgress(s: DailyCrisisState): { id: string; percent: number }[] {
  const anyPerfect = Object.values(s.runs).some((d) => Object.values(d).some((r) => r && r.score >= 100));
  const daysPlayed = Object.keys(s.runs).length;
  return [
    { id: DAILY_ACHIEVEMENTS.first, percent: daysPlayed > 0 ? 100 : 0 },
    { id: DAILY_ACHIEVEMENTS.streak7, percent: Math.min(100, Math.round((s.bestStreak / 7) * 100)) },
    { id: DAILY_ACHIEVEMENTS.streak30, percent: Math.min(100, Math.round((s.bestStreak / 30) * 100)) },
    { id: DAILY_ACHIEVEMENTS.perfect, percent: anyPerfect ? 100 : 0 },
  ];
}
