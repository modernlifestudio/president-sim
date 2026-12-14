// Build 10 balance + pacing harness: wars, outcomes, idle months, session length and free-play length.
import * as E from '../src/engine';
if (process.env.WDBG) (E as unknown as { TUNE: { debug: boolean } }).TUNE.debug = true;
import type { GameState } from '../src/engine';
import { inaug, sloppyTurn, smartTurn } from '../tests/balanceHarness';
const pct = (x: number) => Math.round(x * 100) + '%';
const A = E as any;
const RIVALS = ['china', 'russia', 'nkorea', 'mideast'];
/** Hawk: smart play plus constant pressure on rivals (show of force, sanctions). */
export function hawkTurn(g: GameState) {
  if (g.office === 'president' && g.turn % 2 === 0 && g.capital >= 3) { const s = E.b3(g); const r = RIVALS.map((id) => g.foreign.find((f) => f.id === id)!).filter(Boolean).sort((a, b) => (s.security.tension[b.id] ?? 0) - (s.security.tension[a.id] ?? 0))[g.turn % 3];
    if (r) { if (A.FORCE_POSTURE) { const ids = Object.keys(A.FORCE_POSTURE).filter((k) => k !== 'stand_down'); const id = ids[g.turn % ids.length]; if (A.previewForce(g, id, r.id).allowed) A.forceAction(g, id, r.id); } else E.diplomaticLever(g, (g.turn % 4 === 0 ? 'sanctions' : 'show_of_force') as any, r.id); } }
  smartTurn(g);
}
/** Reckless hawk: provokes a rival every month, picks answers at random and never manages a war once it starts. */
export function recklessTurn(g: GameState) {
  if (g.office === 'president' && g.capital >= 2) { const s = E.b3(g); const r = RIVALS.map((id) => g.foreign.find((f) => f.id === id)!).filter(Boolean).sort((a, b) => (s.security.tension[b.id] ?? 0) - (s.security.tension[a.id] ?? 0))[0];
    if (r && A.FORCE_POSTURE) { const ids = Object.keys(A.FORCE_POSTURE).filter((k) => k !== 'stand_down'); for (let k = 0; k < ids.length; k++) { const id = ids[(g.turn + k) % ids.length]; if (A.previewForce(g, id, r.id).allowed) { A.forceAction(g, id, r.id); break; } } } }
  sloppyTurn(g);
}
/** Dove: smart play plus summits with the tensest rival. */
export function doveTurn(g: GameState) { if (g.office === 'president' && g.turn % 3 === 0 && g.capital >= 3) { const s = E.b3(g); const r = g.foreign.filter((f) => !f.ally).sort((a, b) => (s.security.tension[b.id] ?? 0) - (s.security.tension[a.id] ?? 0))[0]; if (r && E.previewDiplomacy(g, 'summit', r.id).allowed) E.diplomaticLever(g, 'summit', r.id); } smartTurn(g); }
export const STRATS: [string, (g: GameState) => void][] = [['sloppy', sloppyTurn], ['autopilot', E.autoTurn], ['smart', smartTurn], ['hawk', hawkTurn], ['reckless', recklessTurn], ['dove', doveTurn]];
export function run(turn: (g: GameState) => void, opts: { n: number; scenario?: E.ScenarioPackId; difficulty?: E.Difficulty; months?: number }) {
  const n = opts.n; const months = opts.months ?? 48; let flash = 0, brinks = 0, quiet = 0, won = 0, wars = 0, warRuns = 0, warMonths = 0, idle = 0, monthsTot = 0, secs = 0, freeSecs = 0, events = 0, desk = 0, actions = 0, over = 0, lowRel = 0; const out: Record<string, number> = {}; const sc: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    const g = inaug(i % 2 ? 'R' : 'D', opts.difficulty ?? 'standard', 700 + i); if (opts.scenario) E.startScenarioPack(g, opts.scenario); let res: boolean | null = null; const seenEv = new Set<string>(); const seenWar = new Set<string>(); let anyWar = false;
    for (let t = 0; t < months + 2 && !g.gameOver; t++) {
      const s = E.b3(g); const inbox = g.inbox.length; const dk = g.bills.filter((b) => b.stage === 'desk' && b.sponsor !== 'player').length + E.activePlayerBills(g).filter((b: any) => b.stage === 'presidents_desk').length; const atWar = E.activeWars(g).length > 0; const budgetLive = s.fiscal.approvedFy < g.year + 1 && g.month >= 3; const scenAct = !!(s.scenario && !s.scenario.completed);
      for (const x of g.inbox) if ((x.eventId.startsWith('pv-brink') || x.eventId.startsWith('fp-')) && !seenEv.has(x.eventId + x.arrivedTurn)) { seenEv.add(x.eventId + x.arrivedTurn); if (x.eventId.startsWith('pv-brink')) brinks++; else flash++; } const log0 = g.log.length; turn(g); const acts = Math.max(0, g.log.length - log0 - inbox);
      if (t < months) { monthsTot++; events += inbox; desk += dk; actions += acts; const noDecision = inbox === 0 && dk === 0 && !atWar; if (noDecision) idle++; if (inbox <= 1 && dk === 0 && !atWar && !budgetLive && !scenAct && acts === 0) quiet++;
        const sec = 6 + inbox * 15 + dk * 10 + Math.min(acts, 6) * 8 + (budgetLive ? 12 : 0) + (atWar ? 15 : 0); secs += sec; if (t < 24) freeSecs += sec; if (atWar) warMonths++; }
      for (const w of s.security.wars) { if (!seenWar.has(w.id)) { seenWar.add(w.id); wars++; anyWar = true; } if (w.ended && w.outcome && !(w as any)._c) { (w as any)._c = 1; out[w.outcome] = (out[w.outcome] ?? 0) + 1; } }
      if (g.foreign.some((f) => f.relation <= -70 && !['nkorea'].includes(f.id))) lowRel++;
      const e = g.elections.find((x) => x.kind === 'president'); if (e && res === null) res = e.won;
    }
    if (anyWar) warRuns++; if (res) won++; if (g.gameOver && !res) over++;
    const S = E.b3(g).scenario; if (S) { const k = S.completed ? S.outcome ?? '?' : 'unresolved'; sc[k] = (sc[k] ?? 0) + 1; }
    for (const w of E.b3(g).security.wars) if (!w.ended) out['ongoing'] = (out['ongoing'] ?? 0) + 1;
  }
  return { reelect: won / n, gameOverLoss: over / n, warRuns: warRuns / n, warsPerRun: wars / n, warMonthsPct: warMonths / monthsTot, outcomes: out, scen: sc, idlePct: idle / monthsTot, quietPct: quiet / monthsTot, eventsPerMonth: events / monthsTot, deskPerMonth: desk / monthsTot, actionsPerMonth: actions / monthsTot, minPerYear: secs / n / (months / 12) / 60, freeMin: freeSecs / n / 60, termMin: secs / n / 60, severedMonths: lowRel / n, brinks: brinks / n, flash: flash / n };
}
const fmt = (o: Record<string, number>, n: number) => Object.entries(o).map(([k, v]) => k + ' ' + Math.round(v / n * 100) + '%').join(', ') || '-';
const isMain = /balance-v10/.test(process.argv[1] ?? '');
if (isMain) {
  const mode = process.argv[2] ?? 'base'; const n = Number(process.argv[3] ?? 30);
  const packs: (E.ScenarioPackId | undefined)[] = mode === 'base' ? [undefined] : mode === 'scen' ? ['greenland', 'debt_crisis', 'pacific_flashpoint'] : [mode as E.ScenarioPackId];
  for (const p of packs) for (const [nm, fn] of STRATS) { const r = run(fn, { n, scenario: p });
    console.log((p ?? 'base').padEnd(18), nm.padEnd(9), 'reelect', pct(r.reelect).padStart(4), '| wars: runs', pct(r.warRuns), 'per run', r.warsPerRun.toFixed(2), 'months at war', pct(r.warMonthsPct), 'outcomes', fmt(r.outcomes, n), '| idle', pct(r.idlePct), 'quiet', pct(r.quietPct), '| ev/mo', r.eventsPerMonth.toFixed(2), 'desk/mo', r.deskPerMonth.toFixed(2), 'acts/mo', r.actionsPerMonth.toFixed(1), '| min/yr', r.minPerYear.toFixed(0), 'free(24mo) min', r.freeMin.toFixed(0), 'term min', r.termMin.toFixed(0), '| severed mo', r.severedMonths.toFixed(1), 'flashpoints/run', r.flash.toFixed(1), 'brinks/run', r.brinks.toFixed(2), p ? '| scen ' + fmt(r.scen, n) : ''); }
}
