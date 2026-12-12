import type { GameState, Effect } from './types';
import { advanceTurn, choose, proposeBill, signBill, vetoBill, issueEO, declareCandidacy, setBudget, fundraise, campaignIn, eventFor } from './core';
import { loadContent } from '../content/loader';
import { swingStates } from './elections';
import { lobby, partyCentre } from './congress';
import { setStateBudget } from './governor';
/** Heuristic score of an option's effects for headless playtests. */
export function scoreEffects(effects: Effect[]): number { let s = 0; for (const e of effects) { const w = e.s === 'approval' ? 3 : e.s === 'scandal' ? -0.6 : e.s === 'integrity' ? 0.6 : e.s === 'gdpGrowth' ? 6 : e.s === 'inflation' ? -6 : e.s === 'unemployment' ? -6 : e.s === 'deficitBn' ? -0.03 : e.s === 'capital' ? 1 : e.s === 'stockIndex' ? 0.005 : e.rel ? 0.1 : e.faction ? 0.15 : 0.3; s += e.v * w; } return s; }
/** One autopilot decision pass + advance. Same policy for every difficulty, so difficulty separation comes from the rules. */
export function autoTurn(g: GameState): void {
  for (const p of [...g.inbox]) { const ev = eventFor(p.eventId); if (!ev) continue; let best = 0, bs = -1e9; ev.options.forEach((o, i) => { const s = scoreEffects(o.effects) + (((g.rng.s >>> (i * 3)) & 7) - 3.5) * 0.15; if (s > bs) { bs = s; best = i; } }); choose(g, p.eventId, best); }
  if (g.office === 'president') {
    const pc = partyCentre(g.settings.party);
    for (const b of g.bills.filter((x) => x.stage === 'desk' && x.sponsor !== 'player')) { if (Math.abs(b.position - pc) > 0.6 && g.turn % 3 !== 0) vetoBill(g, b.id); else signBill(g, b.id); }
    const db = loadContent(); const fits = db.bills.filter((t) => pc === 0 ? Math.abs(t.position) < 0.3 : Math.sign(t.position) === Math.sign(pc) || Math.abs(t.position) < 0.2);
    if (g.capital >= 6 && g.turn % 2 === 0 && fits.length) proposeBill(g, fits[(g.turn / 2) % fits.length | 0].id);
    for (const b of g.bills.filter((x) => x.sponsor === 'player' && (x.stage === 'house' || x.stage === 'senate'))) { if (g.capital < 4) break; const swing = g.legislators.filter((l) => l.chamber === b.stage && Math.abs(Math.abs(l.ideology - b.position) - 0.45) < 0.1).slice(0, 2); for (const l of swing) lobby(g, b, l.id, g.turn); }
    if (g.capital >= 5 && g.turn % 9 === 0) { const eos = db.eos.filter((e) => pc === 0 || Math.sign(e.position) === Math.sign(pc) || e.position === 0); if (eos.length) issueEO(g, eos[g.turn % eos.length].id); }
    const e = g.economy; if (g.month === 2) { if (e.debtToGdp > 115 && e.unemployment < 6) setBudget(g, { other: g.budget.other - 40, incomeTax: Math.min(42, g.budget.incomeTax + 0.5) }); else if (e.unemployment > 6.5) setBudget(g, { infrastructure: g.budget.infrastructure + 30 }); }
  }
  if (g.office === 'citizen' && g.year % 2 === 0 && g.month === 3) declareCandidacy(g, 'house');
  // Career strategies diverge: House members climb to the Senate first; senators use their national profile to run early; governors win re-election on their record, then run.
  if (g.office === 'representative' && g.year % 4 === 2 && g.month === 3 && g.turn - g.officeSince >= 12) declareCandidacy(g, 'senate');
  if (g.office === 'senator' && g.year % 4 === 3 && g.month === 11 && g.approval > 40) declareCandidacy(g, 'president');
  if (g.office === 'governor' && g.year % 4 === 3 && g.month === 11 && g.elections.filter((e) => e.kind === 'governor' && e.won).length >= 1 && g.approval > 40) declareCandidacy(g, 'president');
  if (g.office === 'governor' && g.month === 1 && g.stateGov) { const sg = g.stateGov; if (sg.balance < 0) setStateBudget(g, { salesTax: sg.salesTax + 0.3, transport: sg.transport - 4 }, g.rng); else if (sg.approval < 50) setStateBudget(g, { education: sg.education + 6 }, g.rng); }
  if (g.office === 'citizen' && g.year % 4 === 3 && g.month === 11 && g.elections.some((x) => x.won) && g.approval > 45) declareCandidacy(g, 'president');
  if ((g.office === 'nominee' || g.office === 'candidate') && g.funds < 4) fundraise(g);
  if (g.office === 'nominee') for (const s of swingStates(g).slice(0, 2)) campaignIn(g, s);
  advanceTurn(g);
}
export function autoplay(g: GameState, turns: number): GameState { for (let i = 0; i < turns && !g.gameOver; i++) autoTurn(g); return g; }
