import type { GameState, PartyId } from './types';
import { STATES, SPLIT_DISTRICTS, EV_TO_WIN, TOTAL_EV } from './data/states';
import { type Rng, gauss, clamp } from './rng';
/** Player's lean in a state (positive = good for player). */
export function playerLean(party: PartyId, stateLean: number, ideologyAvg: number): number {
  if (party === 'D') return stateLean; if (party === 'R') return -stateLean;
  return -Math.abs(stateLean) * 0.4 - 7 - Math.abs(ideologyAvg) * 4; // independents/third parties start behind but appeal across lines
}
export function avgIdeology(g: GameState): number { const v = Object.values(g.playerIdeology); return v.reduce((a, b) => a + b, 0) / v.length; }
/** National environment for the player: approval, economy, opponent, difficulty. */
export function nationalEnvironment(g: GameState): number {
  const e = g.economy; const misery = e.inflation + e.unemployment;
  let m = (g.approval - 47) * 0.45 - (misery - 7) * 0.8 + (e.gdpGrowth - 2) * 0.6 - g.scandal * 0.08 + g.media * 0.03 - g.opponentStrength;
  const diff = g.settings.difficulty; m += diff === 'accessible' ? 2.6 : diff === 'hardcore' ? -2.5 : 0;
  const b4 = (g as GameState & { b4?: { campaign?: { momentum: number; registration: number; endorsements: number }; transition?: { chosen?: { edge: number } | null } | null } }).b4;
  if (b4?.campaign && g.office === 'president') m += Math.min(3.5, b4.campaign.momentum * 0.35) + b4.campaign.registration * 0.2 + b4.campaign.endorsements * 0.2 + (b4.transition?.chosen?.edge ?? 0);
  return clamp(m, -25, 25);
}
export function statePoll(g: GameState, code: string, lean: number): number { return playerLean(g.settings.party, lean, avgIdeology(g)) + nationalEnvironment(g) + (g.states[code]?.campaign ?? 0) + (g.settings.stateBonus?.[code] ?? 0); }
export function refreshPolls(g: GameState): void { for (const s of STATES) g.states[s.code].poll = Math.round(statePoll(g, s.code, s.lean) * 10) / 10; g.nationalMargin = Math.round(nationalEnvironment(g) * 10) / 10; }
export interface EcResult { evFor: number; evAgainst: number; won: boolean; tie: boolean; states: Record<string, number>; popular: number }
/** Electoral College count. margins: player margin per state. ME/NE split optional. */
export function countElectoralCollege(margins: Record<string, number>, splitMeNe: boolean, splitMargins?: Record<string, number>): EcResult {
  let evFor = 0; const states: Record<string, number> = {};
  for (const s of STATES) {
    const m = margins[s.code] ?? 0; states[s.code] = m;
    if (splitMeNe && SPLIT_DISTRICTS[s.code]) { if (m > 0) evFor += 2; for (const d of SPLIT_DISTRICTS[s.code]) { const dm = splitMargins?.[d.label] ?? m + (d.lean - s.lean); if (dm > 0) evFor += 1; } }
    else if (m > 0) evFor += s.ev;
  }
  let pv = 0, pw = 0; for (const s of STATES) { pv += (margins[s.code] ?? 0) * s.pop; pw += s.pop; }
  return { evFor, evAgainst: TOTAL_EV - evFor, won: evFor >= EV_TO_WIN, tie: evFor === 269, states, popular: pv / pw };
}
export function simulateGeneral(g: GameState, rng: Rng): EcResult {
  const err = g.settings.difficulty === 'hardcore' ? 4 : 2.5; const nat = gauss(rng) * err; const margins: Record<string, number> = {}; const split: Record<string, number> = {};
  for (const s of STATES) { margins[s.code] = statePoll(g, s.code, s.lean) + nat + gauss(rng) * 3; if (SPLIT_DISTRICTS[s.code]) for (const d of SPLIT_DISTRICTS[s.code]) split[d.label] = margins[s.code] + (d.lean - s.lean) + gauss(rng); }
  const r = countElectoralCollege(margins, g.settings.splitMeNe, split);
  if (r.tie) { // 12th Amendment contingent election: one vote per state delegation in the House
    const del: Record<string, number> = {}; for (const l of g.legislators) if (l.chamber === 'house') del[l.state] = (del[l.state] ?? 0) + (l.party === g.settings.party ? 1 : -1);
    const st = Object.values(del).filter((v) => v > 0).length; r.won = st >= 26;
  }
  return r;
}
/** Single race (House/Senate/Governor): returns player margin. */
export function raceMargin(g: GameState, rng: Rng, lean: number, incumbencyBonus: number): number { return playerLean(g.settings.party, lean, avgIdeology(g)) + nationalEnvironment(g) * 0.6 + incumbencyBonus + Math.min(6, g.funds / 2) + gauss(rng) * 5; }
export function swingStates(g: GameState): string[] { return STATES.filter((s) => Math.abs(g.states[s.code].poll) < 5).map((s) => s.code); }
