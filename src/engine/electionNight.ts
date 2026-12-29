import { STATES, STATE_BY_CODE } from './data/states';
import { hashStr, makeRng, next } from './rng';

export const PARTY_ROUNDS = 4;
export const PARTY_KEY = 'potus-election-night-v1';
export type PartyPhase = 'handoff' | 'state' | 'ad' | 'debate' | 'scandal' | 'preview' | 'finished';
export interface PartyPlayer { name: string; funds: number; national: number; states: Record<string, number> }
export interface PartyGame {
  version: 1;
  seed: number;
  players: PartyPlayer[];
  round: number;
  turn: number;
  phase: PartyPhase;
  revealed: number;
}
export interface PartyAction { kind: 'start' | 'state' | 'ad' | 'debate' | 'scandal' | 'continue' | 'reveal' | 'revealAll'; state?: string; option?: number }

const BATTLEGROUNDS = ['PA', 'MI', 'WI', 'AZ', 'GA', 'NC', 'NV', 'NH', 'ME', 'MN', 'TX', 'VA', 'FL', 'OH', 'NM', 'NE'];
export const DEBATE_COUNT = 4;
export const SCANDAL_COUNT = 4;

export function seeded(seed: number, salt: string): number {
  return next(makeRng(hashStr(seed + ':' + salt)));
}

export function createParty(names: string[], seed: number): PartyGame {
  if (names.length < 2 || names.length > 4) throw new Error('Election Night needs 2 to 4 players');
  return {
    version: 1, seed: seed >>> 0,
    players: names.map((name) => ({ name: name.trim().slice(0, 16), funds: 20, national: 0, states: {} })),
    round: 0, turn: 0, phase: 'handoff', revealed: 0,
  };
}

export function partyOrder(g: PartyGame): number[] {
  return g.players.map((_, i) => (i + g.round) % g.players.length);
}
export function currentPlayer(g: PartyGame): number { return partyOrder(g)[Math.min(g.turn, g.players.length - 1)]; }

/** Each round offers the same six states to every player. */
export function roundStates(g: PartyGame): string[] {
  const idx = (g.seed + g.round * 6) % BATTLEGROUNDS.length;
  return Array.from({ length: 6 }, (_, i) => BATTLEGROUNDS[(idx + i) % BATTLEGROUNDS.length]);
}
export function debateFor(g: PartyGame): { topic: number; answer: number } {
  const topic = (hashStr(g.seed + ':debate') + g.round) % DEBATE_COUNT;
  return { topic, answer: topic % 3 };
}
export function scandalFor(g: PartyGame): number {
  return (hashStr(g.seed + ':scandal') + g.round) % SCANDAL_COUNT;
}

/** Balanced starting support: every player's base leanings are the same values, rotated by state. */
export function baseSupport(g: PartyGame, player: number, code: string): number {
  const n = g.players.length;
  const group = g.players.map((_, i) => Math.round((seeded(g.seed, 'base:' + code + ':' + i) * 8 - 4) * 10) / 10);
  const offset = hashStr(String(g.seed)) % n;
  return group[(player + offset) % n];
}

export function stateSupport(g: PartyGame, player: number, code: string): number {
  const p = g.players[player];
  return baseSupport(g, player, code) + p.national + (p.states[code] ?? 0);
}
export function stateLeader(g: PartyGame, code: string): number {
  let best = 0;
  let score = -Infinity;
  for (let i = 0; i < g.players.length; i++) {
    const s = stateSupport(g, i, code);
    if (s > score) { score = s; best = i; }
  }
  return best;
}

export const PARTY_COSTS = { state: [4, 2], ad: [5, 3, 0], debate: [0, 0, 0], scandal: [3, 0, 0] } as const;

export function canAfford(g: PartyGame, phase: keyof typeof PARTY_COSTS, option: number): boolean {
  const cost = PARTY_COSTS[phase][option];
  return cost !== undefined && g.players[currentPlayer(g)].funds >= cost;
}

function addRegion(g: PartyGame, player: number, code: string, amount: number) {
  const region = STATE_BY_CODE[code].region;
  g.players[player].states[code] = (g.players[player].states[code] ?? 0) + amount;
  for (const s of STATES) {
    if (s.code !== code && s.region === region) g.players[player].states[s.code] = (g.players[player].states[s.code] ?? 0) + amount * 0.3;
  }
}

export const REVEAL_ORDER = [...STATES].sort((a, b) => a.x - b.x || a.y - b.y || a.code.localeCompare(b.code)).map((s) => s.code);

/** Final results include a seeded Election Day swing, stored only through the original seed. */
export function finalWinner(g: PartyGame, code: string): number {
  let best = 0;
  let score = -Infinity;
  g.players.forEach((_, i) => {
    const s = stateSupport(g, i, code) + (seeded(g.seed, 'final:' + code + ':' + i) * 4 - 2);
    if (s > score) { best = i; score = s; }
  });
  return best;
}

export interface PartyResult { totals: number[]; winners: number[]; complete: boolean }
export function partyResult(g: PartyGame): PartyResult {
  const totals = g.players.map(() => 0);
  REVEAL_ORDER.slice(0, g.revealed).forEach((code) => { totals[finalWinner(g, code)] += STATE_BY_CODE[code].ev; });
  const max = Math.max(...totals);
  return { totals, winners: totals.map((v, i) => v === max ? i : -1).filter((i) => i >= 0), complete: g.revealed >= REVEAL_ORDER.length };
}

/** Pure transition. Rejects out-of-order actions and enforces the preview limit. */
export function partyAct(original: PartyGame, a: PartyAction, unlocked: boolean): PartyGame {
  const g: PartyGame = JSON.parse(JSON.stringify(original));
  const fail = () => { throw new Error('This action is not available'); };
  const who = currentPlayer(g);
  const p = g.players[who];
  const option = a.option ?? -1;

  if (a.kind === 'continue') {
    if (g.phase !== 'preview' || !unlocked) return fail() as never;
    g.phase = 'handoff';
    return g;
  }
  if (g.phase === 'preview') return fail() as never;
  if (g.round > 0 && g.phase !== 'finished' && !unlocked) return fail() as never;

  if (a.kind === 'reveal' || a.kind === 'revealAll') {
    if (g.phase !== 'finished') return fail() as never;
    g.revealed = a.kind === 'revealAll' ? REVEAL_ORDER.length : Math.min(REVEAL_ORDER.length, g.revealed + 1);
    return g;
  }
  if (a.kind === 'start') {
    if (g.phase !== 'handoff') return fail() as never;
    g.phase = 'state';
    return g;
  }
  if (a.kind !== g.phase) return fail() as never;
  const phase = a.kind as keyof typeof PARTY_COSTS;
  if (!Number.isInteger(option) || !canAfford(g, phase, option)) return fail() as never;
  p.funds -= PARTY_COSTS[phase][option];

  if (phase === 'state') {
    if (!a.state || !roundStates(g).includes(a.state)) return fail() as never;
    if (option === 0) addRegion(g, who, a.state, 7);
    else addRegion(g, who, a.state, 4);
  } else if (phase === 'ad') {
    if (option === 0) p.national += 1.6;
    else if (option === 1) {
      let opponent = -1;
      let best = -Infinity;
      g.players.forEach((_, i) => {
        if (i === who) return;
        const total = STATES.reduce((sum, s) => sum + stateSupport(g, i, s.code) * s.ev, 0);
        if (total > best) { best = total; opponent = i; }
      });
      g.players[opponent].national -= 1.1;
    } else p.funds += 5;
  } else if (phase === 'debate') {
    const d = debateFor(g);
    if (option === d.answer) p.national += 2;
    else {
      p.national += 0.5;
      p.funds += 1;
    }
  } else if (phase === 'scandal') {
    if (option === 0) p.national += 0.3;
    else if (option === 1) {
      const caught = seeded(g.seed, 'scandal:' + g.round + ':' + who) < 0.55;
      p.national += caught ? -3 : 1;
    } else p.national -= 0.8;
    p.funds += 8;
    if (g.turn + 1 < g.players.length) {
      g.turn += 1;
      g.phase = 'handoff';
    } else if (g.round + 1 >= PARTY_ROUNDS) {
      g.phase = 'finished';
      g.revealed = 0;
    } else {
      g.round += 1;
      g.turn = 0;
      g.phase = unlocked ? 'handoff' : 'preview';
    }
    return g;
  }
  g.phase = phase === 'state' ? 'ad' : phase === 'ad' ? 'debate' : 'scandal';
  return g;
}

export function isPartyGame(x: unknown): x is PartyGame {
  if (!x || typeof x !== 'object') return false;
  const g = x as PartyGame;
  return g.version === 1 && Number.isFinite(g.seed) && Array.isArray(g.players) && g.players.length >= 2 && g.players.length <= 4
    && g.players.every((p) => p && typeof p.name === 'string' && Number.isFinite(p.funds) && Number.isFinite(p.national) && p.states && typeof p.states === 'object')
    && Number.isInteger(g.round) && g.round >= 0 && g.round < PARTY_ROUNDS
    && Number.isInteger(g.turn) && g.turn >= 0 && g.turn < g.players.length
    && ['handoff', 'state', 'ad', 'debate', 'scandal', 'preview', 'finished'].includes(g.phase)
    && Number.isInteger(g.revealed) && g.revealed >= 0 && g.revealed <= REVEAL_ORDER.length;
}
