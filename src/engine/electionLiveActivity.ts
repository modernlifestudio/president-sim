import { STATE_BY_CODE, TOTAL_EV } from './data/states';

/**
 * 1.7.1: Election Night Live Activity.
 * Builds the Lock Screen / Dynamic Island snapshot from the same election-night data the in-game
 * election night screen shows, so the counts always match. Pure data; the native side renders it.
 */

export interface ElectionNightLike {
  kind: 'president' | 'midterm';
  year: number;
  won: boolean;
  evFor?: number;
  evAgainst?: number;
  states?: Record<string, number>;
  order: string[];
  houseBefore: number;
  houseAfter: number;
  senateBefore: number;
  senateAfter: number;
}

export interface ElectionLiveState {
  /** Short title, e.g. "Election Night 2032". */
  title: string;
  /** Left-hand label and count (President / House). */
  leftLabel: string;
  leftValue: number;
  /** Right-hand label and count (Challenger / Senate). */
  rightLabel: string;
  rightValue: number;
  /** 0...1 share of the left side in the progress bar. */
  leftShare: number;
  /** 0...1 share of the right side in the progress bar. */
  rightShare: number;
  called: number;
  total: number;
  status: string;
  finished: boolean;
  won: boolean;
}

export const ELECTION_LIVE_ACTIVITY_URL = 'com.modernlifestudio.presidentsim://play';

export function electionNightSteps(n: ElectionNightLike): number {
  return n.kind === 'president' ? n.order.length : 20;
}

/** Mirrors ElectionNightView: k is the number of reveal steps completed. */
export function electionLiveState(n: ElectionNightLike, k: number, name: string): ElectionLiveState {
  const total = electionNightSteps(n);
  const step = Math.max(0, Math.min(total, Math.floor(k)));
  const done = step >= total;
  if (n.kind === 'midterm') {
    const f = Math.min(1, step / total);
    const house = Math.round(n.houseBefore + (n.houseAfter - n.houseBefore) * f);
    const senate = Math.round(n.senateBefore + (n.senateAfter - n.senateBefore) * f);
    return {
      title: 'Midterms ' + n.year,
      leftLabel: 'House', leftValue: house,
      rightLabel: 'Senate', rightValue: senate,
      leftShare: house / 435, rightShare: senate / 100,
      called: Math.round(f * 435), total: 435,
      status: done ? (n.won ? 'Your party holds the House' : 'The House is decided') : 'Polls are closing',
      finished: done, won: n.won,
    };
  }
  const called = n.order.slice(0, step);
  let us = 0, them = 0;
  for (const c of called) {
    const s = STATE_BY_CODE[c];
    if (!s) continue;
    if ((n.states?.[c] ?? 0) > 0) us += s.ev; else them += s.ev;
  }
  if (done) { us = n.evFor ?? us; them = n.evAgainst ?? them; }
  const last = called[called.length - 1];
  const lastName = last ? STATE_BY_CODE[last]?.name : undefined;
  return {
    title: 'Election Night ' + n.year,
    leftLabel: 'President ' + name, leftValue: us,
    rightLabel: 'Challenger', rightValue: them,
    leftShare: us / TOTAL_EV, rightShare: them / TOTAL_EV,
    called: step, total,
    status: done
      ? (n.won ? 'President ' + name + ' wins re-election' : 'President ' + name + ' is defeated')
      : lastName ? lastName + ' called' : 'The country is voting',
    finished: done, won: n.won,
  };
}
