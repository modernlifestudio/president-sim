import * as E from '../src/engine';
import type { GameState } from '../src/engine';
import { withControl, RECKLESS, MODEST, reelectionRate, sloppyTurn, smartTurn, inaug } from '../tests/balanceHarness';
const pct = (x: number) => Math.round(x * 100) + '%';
type Strat = { name: string; draft: (g: GameState) => Partial<E.FiscalLevers>; moves: E.NegotiationId[]; perMonth: number; from: number; movesAt?: number };
const L = (g: GameState) => E.b3(g).fiscal.levers;
export const AUSTERITY_HACK = (g: GameState) => ({ infrastructure: L(g).infrastructure - 60, education: L(g).education - 30, energyGreen: L(g).energyGreen - 30, tariffs: L(g).tariffs + 2 });
export const STRATS: Strat[] = [
  { name: 'status-quo spam', draft: () => ({}), moves: [], perMonth: 6, from: 1 },
  { name: 'reckless + every move + spam', draft: RECKLESS, moves: ['bipartisan_compromise', 'committee_concessions', 'whip_caucus', 'target_swing_senators', 'executive_compromise', 'bully_pulpit', 'threaten_veto'], perMonth: 6, from: 1 },
  { name: 'discretionary-cut hack, 1/mo', draft: AUSTERITY_HACK, moves: [], perMonth: 1, from: 2 },
  { name: 'sloppy: status quo, 1/mo from Jul', draft: () => ({}), moves: [], perMonth: 1, from: 7 },
  { name: 'smart: modest + 2 moves, 1/mo', draft: MODEST, moves: ['whip_caucus', 'committee_concessions'], perMonth: 1, from: 4, movesAt: 3 },
  { name: 'smart+: meet demands + 2 moves', draft: (g) => ({ ...MODEST(g), ...((E as any).draftMeetingDemands ? (E as any).draftMeetingDemands(g) : {}) }), moves: ['whip_caucus', 'committee_concessions'], perMonth: 1, from: 4, movesAt: 3 },
];
export function season(s: Strat, ctl: 'friendly' | 'split' | 'hostile', seeds = 60, scenario?: E.ScenarioPackId) {
  let passed = 0, attempts = 0, margin = 0, nm = 0, capSpent = 0, singleWins = 0, singleTries = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const g = withControl(seed % 2 ? 'D' : 'R', ctl, 500 + seed); if (scenario) E.startScenarioPack(g, scenario); const f = E.b3(g).fiscal; const fy = g.year + 1; let cap0 = g.capital; let spent = 0; let ok = false; let first = true;
    for (let m = 0; m < 12 && !ok && g.year + 1 === fy && g.month < 10; m++) {
      if (g.month === (s.movesAt ?? s.from)) { E.setBudgetDraft(g, s.draft(g)); for (const mv of s.moves) { const c = g.capital; E.negotiate(g, mv); spent += c - g.capital; } }
      if (g.month >= s.from) { if (!f.draft) E.setBudgetDraft(g, s.draft(g)); for (let k = 0; k < s.perMonth && !ok; k++) { const c = g.capital; const r = E.submitBudget(g); spent += Math.max(0, c - g.capital); if (r.preview || r.ok) { attempts++; if (first) { singleTries++; if (r.ok) singleWins++; first = false; } } if (r.ok) { ok = true; const v = f.lastVote; if (v) { margin += v.house[0] - 218; nm++; } } if (!r.ok && !r.preview) break; } }
      if (!ok) { g.capital = Math.max(g.capital, 0); E.advanceTurn(g); }
    }
    if (ok || f.approvedFy >= fy) passed++; capSpent += spent;
  }
  return { season: passed / seeds, firstVote: singleTries ? singleWins / singleTries : 0, attempts: attempts / seeds, margin: nm ? margin / nm : 0, cap: capSpent / seeds };
}
/** Smart President who also plays the scenario on purpose (picks the actions that serve the win condition). */
export function scenarioSmartTurn(g: GameState) {
  const sc = E.b3(g).scenario; if (sc && !sc.completed && g.office === 'president') {
    const acts = E.scenarioActions(g).filter((a) => a.available); const has = (id: string) => acts.find((a) => a.id === id); const F = sc.flags; let pick: string | undefined;
    if (sc.id === 'debt_crisis') pick = (g.economy.deficit > 2900 && g.approval > 42 && has('dc_austerity') && g.capital >= 4 ? 'dc_austerity' : undefined) ?? ['dc_swap_lines', 'dc_respect_fed', 'dc_reassure'].find((id) => has(id) && g.capital >= 3) ?? ((Number(F.confidence) < 35 || g.economy.deficit > 2900) && g.approval > 42 && has('dc_austerity') && g.capital >= 4 ? 'dc_austerity' : undefined);
    if (sc.id === 'greenland') { const o = has('gl_offer_1200'); pick = Number(F.natoStrain) > 60 && has('gl_nato_reassure') ? 'gl_nato_reassure' : o && (o.odds ?? 0) >= 35 ? 'gl_offer_1200' : Number(F.talks) < 40 && has('gl_open_talks') ? 'gl_open_talks' : has('gl_investment_pledge') ? 'gl_investment_pledge' : undefined; }
    if (sc.id === 'pacific_flashpoint') pick = Number(F.cohesion) <= 62 && has('pf_rally_allies') ? 'pf_rally_allies' : (E.b3(g).security.tension.china ?? 50) >= 50 && has('pf_backchannel') ? 'pf_backchannel' : !F.onshore && has('pf_onshore') ? 'pf_onshore' : undefined;
    if (pick && g.capital >= 2) E.performScenarioAction(g, pick);
  }
  smartTurn(g);
}
const mode = /balance-v9/.test(process.argv[1] ?? '') ? (process.argv[2] ?? 'budget') : '';
if (mode === 'budget') {
  for (const ctl of ['friendly', 'split', 'hostile'] as const) for (const s of STRATS) { const r = season(s, ctl); console.log(ctl.padEnd(8), s.name.padEnd(36), 'season', pct(r.season).padStart(4), 'firstVote', pct(r.firstVote).padStart(4), 'tries', r.attempts.toFixed(1), 'margin', r.margin.toFixed(0), 'capital', r.cap.toFixed(1)); }
  const g = inaug('D'); console.log('odds: status quo', E.previewBudgetProposal(g, {}).approvalProbability, '| discretionary-cut hack', E.previewBudgetProposal(g, AUSTERITY_HACK(g)).approvalProbability, '| reckless', E.previewBudgetProposal(g, RECKLESS(g)).approvalProbability);
}
if (mode === 'scen-budget') { for (const sc of ['greenland', 'debt_crisis', 'pacific_flashpoint'] as E.ScenarioPackId[]) for (const s of [STRATS[0], STRATS[4], STRATS[5]]) { const r = season(s, 'split', 40, sc); console.log(sc.padEnd(18), s.name.padEnd(36), 'season', pct(r.season), 'firstVote', pct(r.firstVote), 'tries', r.attempts.toFixed(1)); } }


if (mode === 'full') {
  const diffs = (process.argv[3] ?? 'accessible,standard,hardcore').split(',') as E.Difficulty[];
  const n = Number(process.argv[4] ?? 40);
  const termStats = (turn: (g: GameState) => void, d: E.Difficulty, scenario?: E.ScenarioPackId) => {
    let won = 0, fyOnTime = 0, fyTot = 0, shutM = 0, gameOver = 0; const outcomes: Record<string, number> = {}; let endMonths = 0, ended = 0;
    for (let i = 0; i < n; i++) {
      const g = inaug(i % 2 ? 'R' : 'D', d, 300 + i); if (scenario) E.startScenarioPack(g, scenario);
      let res: boolean | null = null; const seen = new Set<number>();
      for (let t = 0; t < 60 && !g.gameOver; t++) {
        turn(g); const f = E.b3(g).fiscal; if (f.shutdownActive) shutM++;
        if (g.month === 10 && !seen.has(g.year)) { seen.add(g.year); fyTot++; if (f.approvedFy >= g.year + 1 || E.isFunded(g)) fyOnTime++; }
        const sc = E.b3(g).scenario; if (sc && sc.completed && !(('_r' as any) in sc)) { (sc as any)._r = 1; outcomes[sc.outcome ?? '?'] = (outcomes[sc.outcome ?? '?'] ?? 0) + 1; endMonths += g.turn - sc.startTurn; ended++; }
        const e = g.elections.find((x) => x.kind === 'president'); if (e && res === null) { res = e.won; if (!scenario) break; }
        if (scenario && res !== null && (sc?.completed)) break;
      }
      if (res) won++; if (g.gameOver && !res) gameOver++;
      if (scenario && !E.b3(g).scenario?.completed) outcomes['unresolved'] = (outcomes['unresolved'] ?? 0) + 1;
    }
    return { reelect: won / n, budgetOnTime: fyTot ? fyOnTime / fyTot : 0, shutdownMonthsPerRun: shutM / n, outcomes, avgEndMonth: ended ? endMonths / ended : 0 };
  };
  const show = (label: string, r: ReturnType<typeof termStats>) => console.log(label.padEnd(34), 'reelect', pct(r.reelect).padStart(4), '| budget funded by Oct', pct(r.budgetOnTime).padStart(4), '| shutdown months/run', r.shutdownMonthsPerRun.toFixed(1), Object.keys(r.outcomes).length ? '| ' + Object.entries(r.outcomes).map(([k, v]) => k + ' ' + Math.round(v / n * 100) + '%').join(', ') + ' (avg month ' + r.avgEndMonth.toFixed(0) + ')' : '');
  const which = process.argv[5] ?? 'base,scen';
  if (which.includes('base')) for (const d of diffs) for (const [nm, fn] of [['sloppy', sloppyTurn], ['autopilot', E.autoTurn], ['smart', smartTurn]] as const) show(d + ' base ' + nm, termStats(fn, d));
  if (which.includes('scen')) for (const sc of ['greenland', 'debt_crisis', 'pacific_flashpoint'] as E.ScenarioPackId[]) for (const d of diffs) for (const [nm, fn] of [['autopilot', E.autoTurn], ['smart', smartTurn], ['scenario-smart', scenarioSmartTurn]] as const) show(d + ' ' + sc + ' ' + nm, termStats(fn, d, sc));
}

