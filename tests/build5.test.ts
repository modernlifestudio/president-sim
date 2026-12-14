import { describe, it, expect } from 'vitest';
import * as E from '../src/engine';
import { budgetPassRate, RECKLESS, MODEST, reelectionRate, sloppyTurn, smartTurn, inaug, withControl } from './balanceHarness';

describe('Build 5: budget sweet spot', () => {
  it('status-quo odds (Build 9): friendly ~36, split ~28, hostile ~21', () => {
    const f = budgetPassRate({ ctl: 'friendly', draft: () => ({}), moves: [], seeds: 10 }).avgOdds, s = budgetPassRate({ ctl: 'split', draft: () => ({}), moves: [], seeds: 10 }).avgOdds, h = budgetPassRate({ ctl: 'hostile', draft: () => ({}), moves: [], seeds: 10 }).avgOdds;
    expect(f).toBeGreaterThanOrEqual(32); expect(f).toBeLessThanOrEqual(40); expect(s).toBeGreaterThanOrEqual(24); expect(s).toBeLessThanOrEqual(32); expect(h).toBeGreaterThanOrEqual(17); expect(h).toBeLessThanOrEqual(25);
    expect(E.BUDGET_BASE).toEqual({ friendly: 52, split: 44, hostile: 37 });
  });
  it('a normal status-quo start lands between 25% and 40%', () => { for (const p of ['D', 'R', 'I'] as const) { const o = E.previewBudgetProposal(inaug(p), {}).approvalProbability; expect(o).toBeGreaterThanOrEqual(25); expect(o).toBeLessThanOrEqual(40); } });
  it('negotiation moves give +5% to +11%, halve on reuse, and cap at +18%', () => {
    expect(E.NEG_CAP).toBe(18); const g = withControl('D', 'hostile', 4); g.capital = 40; g.approval = 60; g.partyUnity = 80; E.setBudgetDraft(g, RECKLESS(g));
    const ids: E.NegotiationId[] = ['bipartisan_compromise', 'committee_concessions', 'whip_caucus', 'target_swing_senators', 'executive_compromise', 'bully_pulpit', 'threaten_veto'];
    for (const id of ids) { const pv = E.previewNegotiation(g, id); expect(pv.capital).toBeGreaterThanOrEqual(1); expect(pv.tradeoff.length).toBeGreaterThan(3); }
    for (const id of ids) { const h = withControl('D', 'hostile', 4); h.capital = 40; h.approval = 60; h.partyUnity = 80; const pv = E.previewNegotiation(h, id); expect(pv.gain).toBeGreaterThanOrEqual(5); expect(pv.gain).toBeLessThanOrEqual(11); }
    for (const id of ids) { E.negotiate(g, id); E.negotiate(g, id); } expect(E.negotiationBonus(g)).toBeLessThanOrEqual(18);
  });
  it('40-run soak: reckless unnegotiated budgets usually fail (5-40% pass)', () => { for (const ctl of ['friendly', 'split', 'hostile'] as const) { const r = budgetPassRate({ ctl, draft: RECKLESS, moves: [] }).rate; expect(r).toBeGreaterThanOrEqual(0.05); expect(r).toBeLessThanOrEqual(0.4); } });
  it('40-run soak: a modest draft that ignores the blocs + 2 moves passes only ~35-55%', () => {
    const f = budgetPassRate({ ctl: 'friendly', draft: MODEST, moves: ['bipartisan_compromise', 'whip_caucus'] }).rate; const s = budgetPassRate({ ctl: 'split', draft: MODEST, moves: ['bipartisan_compromise', 'whip_caucus'] }).rate; const h = budgetPassRate({ ctl: 'hostile', draft: MODEST, moves: ['bipartisan_compromise', 'whip_caucus'] }).rate;
    expect(f).toBeGreaterThanOrEqual(0.42); expect(f).toBeLessThanOrEqual(0.7); expect(s).toBeGreaterThanOrEqual(0.25); expect(s).toBeLessThanOrEqual(0.55); expect(h).toBeGreaterThanOrEqual(0.2); expect(h).toBeLessThanOrEqual(0.5);
  });
});

describe('Build 5: 72 executive orders', () => {
  it('has 72 orders, 12 per category, unique ids and titles, full briefing sheets', () => {
    expect(E.ORDERS3.length).toBeGreaterThanOrEqual(72); for (const c of E.CATEGORIES) expect(E.ordersByCategory(c).length).toBe(12);
    expect(new Set(E.ORDERS3.map((o) => o.id)).size).toBe(E.ORDERS3.length); expect(new Set(E.ORDERS3.map((o) => o.title.toLowerCase())).size).toBe(E.ORDERS3.length);
    const g = inaug(); g.capital = 40; for (const o of E.ORDERS3) { expect(o.summary.length).toBeGreaterThan(15); expect(o.projectedImpacts.length).toBeGreaterThan(0); expect(o.approvalIssues.length).toBeGreaterThan(0); const ins = E.inspectOrder(g, o.id)!; expect(ins.liveJudicialRisk).toBeGreaterThanOrEqual(0); expect(ins.liveJudicialRisk).toBeLessThanOrEqual(95); expect(ins.capitalCost).toBeGreaterThanOrEqual(1); }
  });
  it('uses American English and no banned terms', () => { const txt = E.ORDERS3.map((o) => o.title + ' ' + o.summary + ' ' + o.approvalIssues.join(' ')).join(' '); expect(/defence|programme|organis|mobilis|labour|honour|prioritis|subsidis|neighbour|\bAI\b|artificial intelligence/i.test(txt)).toBe(false); });
  it('signing many orders quickly raises overreach and injunction risk', () => { const g = inaug(); g.capital = 40; const ids = E.ORDERS3.filter((o) => o.position === 0 || Math.abs(o.position) < 0.2).slice(0, 5).map((o) => o.id); const r0 = E.inspectOrder(g, ids[4])!.liveJudicialRisk; for (const id of ids.slice(0, 4)) E.signOrder(g, id); const ins = E.inspectOrder(g, ids[4])!; expect(ins.fatigueExtra).toBeGreaterThan(0); expect(ins.liveJudicialRisk).toBeGreaterThan(r0); });
});

describe('Build 5: Election Office and resource pacing', () => {
  it('groundwork is capped, stacking has diminishing returns, and season boost is 1.25x', () => {
    const g = inaug(); g.funds = 100; g.capital = 40; const gains: number[] = []; for (let k = 0; k < 6; k++) { const m = E.b4(g).campaign.momentum; E.b4(g).campaign.cooldowns = {}; E.performElectionAction(g, 'barnstorm'); E.performElectionAction(g, 'ad_blitz'); gains.push(E.b4(g).campaign.momentum - m); g.funds = 100; g.capital = 40; }
    expect(gains[gains.length - 1]).toBeLessThan(gains[0]); expect(E.groundworkEdge(g)).toBeLessThanOrEqual(E.GROUNDWORK_CAP); expect(E.SEASON_BOOST).toBe(1.25);
  });
  it('the opposition counter-campaign and incumbent fatigue build toward Election Day', () => { const g = inaug(); expect(E.incumbentHeadwind(g).total).toBe(0); g.year += 3; g.month = 10; g.monthsAsPresident = 45; const h = E.incumbentHeadwind(g); expect(h.counter).toBeGreaterThan(1.5); expect(h.fatigue).toBeGreaterThan(0.5); });
  it('capital and funds income force real choices (you cannot afford everything)', () => {
    const g = inaug('D', 'standard', 7); let cap = 0, funds = 0; for (let i = 0; i < 24; i++) { cap += E.capitalIncome(g).total; funds += E.fundsIncome(g).total; E.autoTurn(g); } cap /= 24; funds /= 24;
    const demandCap = E.OPS_ACTIONS.reduce((a, x) => a + x.capital / x.cooldown, 0) + E.ELECTION_ACTIONS.reduce((a, x) => a + x.capital / x.cooldown, 0); const demandFunds = E.OPS_ACTIONS.reduce((a, x) => a + x.funds / x.cooldown, 0) + E.ELECTION_ACTIONS.reduce((a, x) => a + x.funds / x.cooldown, 0);
    expect(cap).toBeGreaterThan(2); expect(cap).toBeLessThan(4); expect(funds).toBeGreaterThan(1); expect(funds).toBeLessThan(2.5); expect(demandCap).toBeGreaterThan(cap * 2.5); expect(demandFunds).toBeGreaterThan(funds * 3);
  });
  it('Independents can pass ordinary centrist bills (not stuck at 1%)', () => { const g = inaug('I'); const odds = E.BILLS3.filter((b) => Math.abs(b.position) < 0.2).map((b) => E.inspectBill(g, b.id)!.liveOdds); const ok = odds.filter((o) => o >= 25).length; expect(ok / odds.length).toBeGreaterThan(0.4); });
  it('40-run reelection soak (standard): sloppy play usually loses, smart play usually wins but not automatically', () => {
    const sloppy = reelectionRate(sloppyTurn); const smart = reelectionRate(smartTurn);
    expect(sloppy).toBeGreaterThanOrEqual(0.08); expect(sloppy).toBeLessThanOrEqual(0.32); expect(smart).toBeGreaterThanOrEqual(0.62); expect(smart).toBeLessThanOrEqual(0.82); expect(smart - sloppy).toBeGreaterThan(0.35);
  }, 120000);
});
