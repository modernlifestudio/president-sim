import * as E from '../src/engine';
import { budgetPassRate, RECKLESS, MODEST, reelectionRate, sloppyTurn, smartTurn, inaug } from '../tests/balanceHarness';
const pct = (x: number) => Math.round(x * 100) + '%';
const mode = process.argv[2] ?? 'all';
if (mode === 'all' || mode === 'budget') {
  for (const ctl of ['friendly', 'split', 'hostile'] as const) {
    const sq = budgetPassRate({ ctl, draft: () => ({}), moves: [] });
    const rk = budgetPassRate({ ctl, draft: RECKLESS, moves: [] });
    const sm = budgetPassRate({ ctl, draft: MODEST, moves: ['bipartisan_compromise', 'whip_caucus'] });
    const sm1 = budgetPassRate({ ctl, draft: MODEST, moves: ['committee_concessions'] });
    const all = budgetPassRate({ ctl, draft: RECKLESS, moves: ['bipartisan_compromise', 'committee_concessions', 'whip_caucus', 'target_swing_senators', 'executive_compromise', 'bully_pulpit', 'threaten_veto'] });
    console.log(ctl, 'status quo odds', Math.round(sq.avgOdds), 'pass', pct(sq.rate), '| reckless odds', Math.round(rk.avgOdds), 'pass', pct(rk.rate), '| smart 2 moves odds', Math.round(sm.avgOdds), 'pass', pct(sm.rate), '| smart 1 move', pct(sm1.rate), '| reckless+all moves', Math.round(all.avgOdds), pct(all.rate));
  }
  for (const p of ['D', 'R', 'I'] as const) console.log('start odds', p, E.previewBudgetProposal(inaug(p), {}).approvalProbability, E.controlContext(inaug(p)));
}
if (mode === 'all' || mode === 'elect') {
  const diffs = (process.argv[3] ?? 'standard').split(',') as E.Difficulty[];
  for (const d of diffs) console.log(d, 'reelection sloppy', pct(reelectionRate(sloppyTurn, { difficulty: d })), 'autopilot', pct(reelectionRate(E.autoTurn, { difficulty: d })), 'smart', pct(reelectionRate(smartTurn, { difficulty: d })));
}
if (mode === 'all' || mode === 'pace') {
  for (const p of ['D', 'R'] as const) { const g = inaug(p, 'standard', 7); const cap: number[] = []; const fun: number[] = []; for (let i = 0; i < 24; i++) { cap.push(E.capitalIncome(g).total); fun.push(E.fundsIncome(g).total); E.autoTurn(g); } const av = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2); console.log(p, 'avg capital/mo', av(cap), 'avg funds/mo', av(fun), 'start capital', inaug(p).capital, 'start funds', inaug(p).funds); }
  const opsCap = E.OPS_ACTIONS.reduce((a, x) => a + x.capital / x.cooldown, 0); const opsFunds = E.OPS_ACTIONS.reduce((a, x) => a + x.funds / x.cooldown, 0); const eoCap = E.ELECTION_ACTIONS.reduce((a, x) => a + x.capital / x.cooldown, 0); const eoF = E.ELECTION_ACTIONS.reduce((a, x) => a + x.funds / x.cooldown, 0);
  console.log('demand if you do everything: capital/mo ops', opsCap.toFixed(1), 'election', eoCap.toFixed(1), '| funds/mo ops', opsFunds.toFixed(1), 'election', eoF.toFixed(1));
  console.log('orders', E.ORDERS3.length);
}
