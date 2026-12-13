// Build 5 balance harness: shared by tests/build5.test.ts and scripts/balance-v5.ts.
import * as E from '../src/engine';
import type { GameState } from '../src/engine';
import { next } from '../src/engine/rng';
export const inaug = (party: E.PartyId = 'D', difficulty: E.Difficulty = 'standard', seed = 3) => E.inaugurate({ profile: E.defaultProfile(), party, homeState: 'PA', difficulty, seed, fullGameUnlocked: true });
export const setControl = (g: GameState, house: boolean, senate: boolean) => { const p = g.settings.party, o = p === 'D' ? 'R' : 'D'; for (const ch of ['house', 'senate'] as const) { const want = ch === 'house' ? house : senate; const ls = g.legislators.filter((l) => l.chamber === ch); ls.forEach((l, i) => { l.party = (want ? i < ls.length * 0.56 : i >= ls.length * 0.56) ? p : o; }); } };
export type Ctl = 'friendly' | 'split' | 'hostile';
export function withControl(party: E.PartyId, ctl: Ctl, seed: number, difficulty: E.Difficulty = 'standard') { const g = inaug(party, difficulty, seed); if (party === 'D' || party === 'R') setControl(g, ctl !== 'hostile', ctl === 'friendly'); return g; }
/** A reckless, deficit-financed budget: tax cuts plus big spending increases. */
export const RECKLESS = (g: GameState) => { const L = E.b3(g).fiscal.levers; return { incomeTax: L.incomeTax - 3, healthcare: L.healthcare + 60, safetyNet: L.safetyNet + 60, defence: L.defence + 50, infrastructure: L.infrastructure + 40 }; };
/** A modest priority budget a sensible player would draft. */
export const MODEST = (g: GameState) => { const L = E.b3(g).fiscal.levers; return { infrastructure: L.infrastructure + 15, education: L.education + 5, cyberIntel: L.cyberIntel + 5 }; };
/** Budget pass rate over seeds: draft, optional negotiation moves, then ONE floor vote. */
export function budgetPassRate(opts: { ctl: Ctl; draft: (g: GameState) => Partial<E.FiscalLevers>; moves: E.NegotiationId[]; seeds?: number; party?: E.PartyId; difficulty?: E.Difficulty; attempts?: number }) {
  const n = opts.seeds ?? 40; let passed = 0; let odds = 0;
  for (let seed = 1; seed <= n; seed++) { const g = withControl(opts.party ?? 'D', opts.ctl, seed, opts.difficulty); g.capital = 12; E.setBudgetDraft(g, opts.draft(g)); for (const m of opts.moves) E.negotiate(g, m); const f = E.b3(g).fiscal; odds += E.previewBudgetProposal(g, f.draft ?? {}).approvalProbability; let ok = false; for (let k = 0; k < (opts.attempts ?? 1) && !ok; k++) { g.capital = Math.max(2, g.capital); ok = E.submitBudget(g).ok; } if (ok) passed++; }
  return { rate: passed / n, avgOdds: odds / n };
}
function rnd(g: GameState) { return next(g.rng); }
/** Passive / sloppy President: picks event options at random, sends a status-quo budget late, never campaigns. */
export function sloppyTurn(g: GameState) {
  for (const p of [...g.inbox]) { const ev = E.eventFor(p.eventId); if (!ev) continue; E.choose(g, p.eventId, Math.floor(rnd(g) * ev.options.length)); }
  if (g.office === 'president') { for (const b of g.bills.filter((x) => x.stage === 'desk' && x.sponsor !== 'player')) E.signBill(g, b.id); const f = E.b3(g).fiscal; if (f.approvedFy < g.year + 1 && g.month >= 7) { E.submitBudget(g); if (g.month >= 9 && !E.isFunded(g)) E.negotiate(g, 'continuing_resolution'); } }
  E.advanceTurn(g);
}
/** Smart, active President: the autopilot plus the Election Office, suggested bills and debates. */
export function smartTurn(g: GameState) {
  if (g.office === 'president') {
    const order = ['field_offices', 'registration', 'ad_blitz', 'endorsements', 'barnstorm', 'recruit', 'grassroots', 'donor_retreat'];
    for (const id of order) { const pv = E.previewElectionAction(g, id); if (pv?.allowed && (id === 'grassroots' || id === 'donor_retreat' || g.capital >= pv.capital + 3)) E.performElectionAction(g, id); }
    if (E.debateAvailable(g)) E.debate(g, g.approval >= 47 ? 'relatable' : 'policy');
    if (E.docket(g).open > 1 && g.capital >= 6) { const s = E.billSuggestions(g, 3).bills.filter((b) => b.odds >= 35)[0]; if (s) E.introduceBill(g, s.id); }
  }
  E.autoTurn(g);
}
export function firstReelection(g: GameState, turn: (g: GameState) => void) { for (let i = 0; i < 60 && !g.gameOver; i++) { turn(g); const e = g.elections.find((x) => x.kind === 'president'); if (e) return e.won; } return false; }
export function reelectionRate(turn: (g: GameState) => void, opts: { seeds?: number; parties?: E.PartyId[]; difficulty?: E.Difficulty; seedBase?: number } = {}) {
  const n = opts.seeds ?? 40; const parties = opts.parties ?? ['D', 'R']; let won = 0, tot = 0;
  for (let i = 0; i < n; i++) { const g = inaug(parties[i % parties.length], opts.difficulty ?? 'standard', (opts.seedBase ?? 100) + i); if (firstReelection(g, turn)) won++; tot++; }
  return won / tot;
}
