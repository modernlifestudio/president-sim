import type { GameState, StateGov, PartyId } from './types';
import { STATE_BY_CODE } from './data/states';
import { type Rng, next, clamp, gauss } from './rng';
export const STATE_DEFAULTS = { incomeTax: 5, salesTax: 6, education: 100, health: 100, transport: 100, safety: 100 };
export function initStateGov(g: GameState): StateGov {
  const s = STATE_BY_CODE[g.settings.homeState] ?? STATE_BY_CODE.PA; const legislature: PartyId = s.lean > 0 ? 'D' : 'R';
  const sg: StateGov = { state: s.code, ...STATE_DEFAULTS, revenue: 0, spending: 0, balance: 0, reserve: s.pop * 0.6, surplusMonths: 0, legislature, legSupport: legislature === g.settings.party ? 0.75 : 0.4, approval: 52 };
  recompute(sg, s.pop); return sg;
}
function recompute(sg: StateGov, pop: number) { sg.revenue = pop * (sg.incomeTax * 1.6 + sg.salesTax * 1.2); sg.spending = pop * (sg.education + sg.health + sg.transport + sg.safety) * 0.04; sg.balance = sg.revenue - sg.spending; }
/** Monthly state economy and approval for a Governor. */
export function stepGovernor(g: GameState, rng: Rng) {
  const sg = g.stateGov; if (!sg) return; const pop = STATE_BY_CODE[sg.state]?.pop ?? 5; recompute(sg, pop);
  sg.reserve += sg.balance / 12; sg.surplusMonths = sg.balance >= 0 ? sg.surplusMonths + 1 : 0;
  const services = sg.education * 0.35 + sg.health * 0.3 + sg.transport * 0.15 + sg.safety * 0.2; const taxes = sg.incomeTax + sg.salesTax;
  const target = 50 + (services - 100) * 0.35 - (taxes - 11) * 2.2 + (sg.reserve < 0 ? -6 : 0) + (g.economy.gdpGrowth - 2) * 1.5;
  sg.approval = clamp(sg.approval + (target - sg.approval) * 0.12 + gauss(rng) * 0.6, 10, 90);
  sg.legSupport = clamp(sg.legSupport + (sg.approval - 50) * 0.002 + (next(rng) - 0.5) * 0.02, 0.1, 0.95);
  if (sg.reserve < -pop * 0.5) { sg.salesTax = clamp(sg.salesTax + 0.5, 0, 12); g.approval -= 1; }
}
/** Propose a state budget change; the state legislature must agree. */
export function setStateBudget(g: GameState, patch: Partial<Pick<StateGov, 'incomeTax' | 'salesTax' | 'education' | 'health' | 'transport' | 'safety'>>, rng: Rng): { ok: boolean; text: string } {
  const sg = g.stateGov; if (g.office !== 'governor' || !sg) return { ok: false, text: 'Only a Governor can set the state budget.' }; if (g.capital < 1) return { ok: false, text: 'Not enough political capital.' };
  g.capital -= 1; const bigness = Object.entries(patch).reduce((a, [k, v]) => a + Math.abs((v as number) - (sg as unknown as Record<string, number>)[k]) / (k.endsWith('Tax') ? 2 : 20), 0);
  if (next(rng) > sg.legSupport - bigness * 0.1) return { ok: false, text: 'The ' + (sg.legislature === g.settings.party ? 'friendly' : 'opposition-controlled') + ' state legislature rejected the budget change.' };
  for (const [k, v] of Object.entries(patch)) (sg as unknown as Record<string, number>)[k] = clamp(v as number, 0, k.endsWith('Tax') ? 12 : 180);
  recompute(sg, STATE_BY_CODE[sg.state]?.pop ?? 5); return { ok: true, text: 'The state legislature passed your budget.' };
}
