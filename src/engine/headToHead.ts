import type { StorageAdapter } from './save';
import { hashStr } from './rng';

export const H2H_LEADERBOARD_ID = 'presidentsim_head_to_head';
export const H2H_KEY = 'potus-head-to-head-v1';
export const H2H_SCHEME = 'com.modernlifestudio.presidentsim';
export const H2H_ROUNDS = 8;
/** Unambiguous characters for codes shared aloud or typed by hand. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Six characters encode a 25-bit seed plus 5 check bits. */
export function encodeChallenge(seed: number): string {
  const s = seed & 0x1ffffff;
  const check = hashStr('ps-h2h-1:' + s) & 31;
  let v = s * 32 + check;
  let out = '';
  for (let i = 0; i < 6; i++) { out = ALPHABET[v % 32] + out; v = Math.floor(v / 32); }
  return out;
}

/** Accepts a short code, a full share link, or a message containing a share link. */
export function parseChallenge(input: string | null | undefined): string | null {
  if (!input) return null;
  let raw = input.trim();
  const link = /com\.modernlifestudio\.presidentsim:\/\/+challenge\/([^\s/?#]+)\/?(?:\?[^\s#]*)?(?=$|[\s#])/i.exec(raw);
  if (link) raw = link[1];
  else if (raw.includes('://')) return null;
  raw = raw.toUpperCase().replace(/[\s-]/g, '');
  if (raw.length !== 6) return null;
  let v = 0;
  for (const c of raw) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) return null;
    v = v * 32 + i;
  }
  const seed = Math.floor(v / 32);
  return encodeChallenge(seed) === raw ? raw : null;
}

export function isChallengeLink(url: string): boolean {
  return /^com\.modernlifestudio\.presidentsim:\/\/+challenge(?:[/?#]|$)/i.test(url.trim());
}
export function challengeLink(code: string): string {
  const c = parseChallenge(code);
  if (!c) throw new Error('Invalid challenge code');
  return H2H_SCHEME + '://challenge/' + c;
}
export function challengeSeed(code: string): number {
  const c = parseChallenge(code);
  if (!c) throw new Error('Invalid challenge code');
  let v = 0;
  for (const ch of c) v = v * 32 + ALPHABET.indexOf(ch);
  return Math.floor(v / 32);
}

export type H2HMetric = 'approval' | 'economy' | 'security';
export interface H2HEffect { approval: number; economy: number; security: number; cost: number }
export interface H2HEvent { id: string; options: [H2HEffect, H2HEffect, H2HEffect] }
const e = (approval: number, economy: number, security: number, cost: number): H2HEffect => ({ approval, economy, security, cost });
/** Stable version-1 event library. Do not reorder or change effects without a new code version. */
export const H2H_EVENTS: H2HEvent[] = [
  { id: 'factory', options: [e(4, 7, 0, 4), e(2, 4, 1, 2), e(-2, -1, 0, 0)] },
  { id: 'storm', options: [e(7, 2, 5, 4), e(3, 1, 3, 2), e(-5, -3, -4, 0)] },
  { id: 'cyber', options: [e(2, 3, 8, 4), e(1, 1, 4, 2), e(-2, -2, -6, 0)] },
  { id: 'prices', options: [e(7, 4, 0, 4), e(2, 5, 0, 2), e(-4, 1, 0, 0)] },
  { id: 'summit', options: [e(3, 3, 7, 3), e(4, 1, 3, 1), e(-1, -1, 1, 0)] },
  { id: 'transit', options: [e(3, 8, 1, 5), e(2, 4, 1, 2), e(-1, -2, -1, 0)] },
  { id: 'hospital', options: [e(7, 1, 4, 4), e(3, 1, 2, 2), e(-5, 1, -3, 0)] },
  { id: 'trade', options: [e(1, 8, 2, 3), e(4, 3, 1, 1), e(-1, -3, -1, 0)] },
  { id: 'grid', options: [e(2, 5, 6, 4), e(1, 2, 3, 2), e(-3, -4, -3, 0)] },
  { id: 'schools', options: [e(6, 5, 0, 4), e(3, 2, 0, 1), e(-2, -1, 0, 0)] },
  { id: 'border', options: [e(4, 1, 7, 4), e(3, 2, 3, 2), e(-4, -1, -4, 0)] },
  { id: 'defense', options: [e(1, 1, 9, 4), e(2, 0, 5, 2), e(1, 2, -3, 0)] },
  { id: 'housing', options: [e(6, 5, 1, 4), e(2, 3, 0, 2), e(-3, -2, 0, 0)] },
  { id: 'science', options: [e(2, 7, 3, 4), e(1, 3, 1, 1), e(0, -1, 0, 0)] },
  { id: 'labor', options: [e(6, 3, 1, 3), e(2, 4, 0, 1), e(-4, -3, 0, 0)] },
  { id: 'leak', options: [e(6, 1, 3, 3), e(2, 0, 4, 1), e(-5, -1, -2, 0)] },
];

export interface H2HStep { event: H2HEvent; modifier: number }
export function challengeEvents(code: string): H2HStep[] {
  const seed = challengeSeed(code);
  return H2H_EVENTS
    .map((event) => ({ event, order: hashStr('h2h-order:' + seed + ':' + event.id) }))
    .sort((a, b) => a.order - b.order || (a.event.id < b.event.id ? -1 : 1))
    .slice(0, H2H_ROUNDS)
    .map(({ event }) => ({ event, modifier: (hashStr('h2h-mod:' + seed + ':' + event.id) % 3) - 1 }));
}

export interface H2HRun {
  code: string;
  choices: number[];
  approval: number;
  economy: number;
  security: number;
  funds: number;
  finished: boolean;
  score: number;
  friendScore?: number;
  reported?: boolean;
}
export interface H2HState { runs: H2HRun[]; created: string[]; createdWeeks: Record<string, number>; active: string | null; best: number }
export const emptyH2H = (): H2HState => ({ runs: [], created: [], createdWeeks: {}, active: null, best: 0 });

export function startH2H(code: string): H2HRun {
  const c = parseChallenge(code);
  if (!c) throw new Error('Invalid challenge code');
  return { code: c, choices: [], approval: 50, economy: 50, security: 50, funds: 12, finished: false, score: 0 };
}
const bound = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
export function h2hScore(r: H2HRun): number {
  return Math.max(0, Math.min(1000, Math.round(r.approval * 4 + r.economy * 3 + r.security * 3 + r.funds * 2)));
}
export function chooseH2H(run: H2HRun, option: number): H2HRun {
  if (run.finished || !Number.isInteger(option) || option < 0 || option > 2) throw new Error('This decision is not available');
  const step = challengeEvents(run.code)[run.choices.length];
  const effect = step.event.options[option];
  if (effect.cost > run.funds) throw new Error('Not enough funds');
  const balanceBonus = option === 1 ? 1 + step.modifier : 0;
  const r: H2HRun = {
    ...run, choices: [...run.choices, option],
    approval: bound(run.approval + effect.approval + balanceBonus),
    economy: bound(run.economy + effect.economy),
    security: bound(run.security + effect.security),
    funds: run.funds - effect.cost + 2,
  };
  if (r.choices.length === H2H_ROUNDS) { r.finished = true; r.score = h2hScore(r); }
  return r;
}

/** Weeks start on Monday at 00:00 UTC. January 1, 1970 was a Thursday. */
export function challengeWeek(now: number): number {
  return Math.floor((now / 86400000 + 3) / 7);
}
export function freeCodesLeft(s: H2HState, now: number): number {
  return Object.values(s.createdWeeks).some((w) => w >= challengeWeek(now)) ? 0 : 1;
}
export function canCreateChallenge(s: H2HState, hasPass: boolean, now: number): boolean {
  return hasPass || freeCodesLeft(s, now) > 0;
}
export function createChallenge(s: H2HState, hasPass: boolean, now: number, random: number = Math.random()): { state: H2HState; code: string } {
  if (!canCreateChallenge(s, hasPass, now)) throw new Error('Weekly challenge limit reached');
  let seed = Math.floor(Math.max(0, Math.min(0.999999999, random)) * 0x2000000);
  let code = encodeChallenge(seed);
  while (s.created.includes(code) || s.runs.some((r) => r.code === code)) {
    seed = (seed + 1) & 0x1ffffff;
    code = encodeChallenge(seed);
  }
  const run = startH2H(code);
  return {
    code,
    state: { ...s, runs: [run, ...s.runs], created: [code, ...s.created],
      createdWeeks: { ...s.createdWeeks, [code]: challengeWeek(now) }, active: code },
  };
}
export function joinChallenge(s: H2HState, input: string): H2HState {
  const code = parseChallenge(input);
  if (!code) throw new Error('Invalid challenge code');
  if (s.runs.some((r) => r.code === code)) return { ...s, active: code };
  return { ...s, runs: [startH2H(code), ...s.runs], active: code };
}
export function updateH2HRun(s: H2HState, run: H2HRun): H2HState {
  return { ...s, runs: s.runs.map((r) => r.code === run.code ? run : r), best: Math.max(s.best, run.finished ? run.score : 0) };
}
export function nextChallengeReset(now: number): Date {
  return new Date((challengeWeek(now) + 1 - 0) * 7 * 86400000 - 3 * 86400000);
}

export async function loadH2H(store: StorageAdapter): Promise<H2HState> {
  const raw = await store.getItem(H2H_KEY);
  if (!raw) return emptyH2H();
  const s = JSON.parse(raw) as H2HState;
  if (!s || !Array.isArray(s.runs) || !Array.isArray(s.created) || !s.createdWeeks || typeof s.createdWeeks !== 'object') {
    throw new Error('Saved challenges could not be read');
  }
  for (const r of s.runs) {
    if (!r || parseChallenge(r.code) !== r.code || !Array.isArray(r.choices)) throw new Error('Saved challenges could not be read');
  }
  return { ...s, best: typeof s.best === 'number' ? s.best : 0, active: typeof s.active === 'string' ? s.active : null };
}
export async function saveH2H(store: StorageAdapter, s: H2HState): Promise<void> {
  await store.setItem(H2H_KEY, JSON.stringify(s));
}
