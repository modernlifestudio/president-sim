// Headless playtest: full multi-term campaigns across all 7 scenarios x 3 difficulties x seeds.
import { writeFileSync } from 'node:fs';
import { newGame, autoTurn, type ScenarioId, type Difficulty, type GameState } from '../src/engine';
const SCEN: ScenarioId[] = ['citizen', 'representative', 'senator', 'governor', 'candidate', 'president', 'crisis'];
const DIFF: Difficulty[] = ['accessible', 'standard', 'hardcore']; const SEEDS = [11, 23, 37, 41, 59, 67, 73, 89]; const TURNS = 192; // 16 years
export interface RunRow { scen: string; diff: string; seed: number; crashed: boolean; err?: string; turns: number; legacy: number; approval: number; growth: number; infl: number; unemp: number; debt: number; presMonths: number; elWon: number; elLost: number; pres: boolean; laws: number; end: string; nanFree: boolean; path: string; firstPres: number; ach: number }
export function runAll(): RunRow[] {
  const rows: RunRow[] = [];
  for (const scen of SCEN) for (const diff of DIFF) for (const seed of SEEDS) {
    let g: GameState | null = null; let firstPres = -1; const party = seed % 2 ? 'D' : 'R';
    try { g = newGame({ scenario: scen, difficulty: diff, seed, party, mode: 'career', homeState: ['PA', 'GA', 'AZ', 'WI', 'MI', 'NC', 'NV', 'OH'][seed % 8] }); for (let t = 0; t < TURNS && !g.gameOver; t++) { autoTurn(g); if (firstPres < 0 && g.office === 'president') firstPres = g.turn; }
      const h = g.history; const avg = (k: 'approval' | 'gdpGrowth' | 'inflation' | 'unemployment') => h.reduce((a, x) => a + x[k], 0) / Math.max(1, h.length);
      const vals = [g.approval, g.economy.gdp, g.economy.inflation, g.economy.debt, g.economy.fedRate, g.legacy]; const nanFree = vals.every((v) => Number.isFinite(v));
      rows.push({ scen, diff, seed, crashed: false, turns: g.turn, legacy: g.legacy, approval: avg('approval'), growth: avg('gdpGrowth'), infl: avg('inflation'), unemp: avg('unemployment'), debt: g.economy.debtToGdp, presMonths: g.monthsAsPresident, elWon: g.elections.filter((e) => e.won).length, elLost: g.elections.filter((e) => !e.won).length, pres: g.monthsAsPresident > 0, laws: g.stats.lawsPassed, end: g.endReason || 'ongoing (16-year horizon)', nanFree, path: g.elections.map((e) => e.kind[0].toUpperCase() + (e.won ? '+' : '-')).join(' '), firstPres, ach: (g.achievements ?? []).length });
    } catch (e) { rows.push({ scen, diff, seed, crashed: true, err: String((e as Error)?.stack ?? e).slice(0, 300), turns: g?.turn ?? 0, legacy: 0, approval: 0, growth: 0, infl: 0, unemp: 0, debt: 0, presMonths: 0, elWon: 0, elLost: 0, pres: false, laws: 0, end: 'crash', nanFree: false, path: '', firstPres: -1, ach: 0 }); }
  }
  return rows;
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
export function summarise(rows: RunRow[]) {
  const byDiff = Object.fromEntries(DIFF.map((d) => { const r = rows.filter((x) => x.diff === d); return [d, { legacy: mean(r.map((x) => x.legacy)), approval: mean(r.map((x) => x.approval)), growth: mean(r.map((x) => x.growth)), infl: mean(r.map((x) => x.infl)), unemp: mean(r.map((x) => x.unemp)), winRate: mean(r.map((x) => x.elWon / Math.max(1, x.elWon + x.elLost))), presRate: mean(r.map((x) => (x.pres ? 1 : 0))) }]; }));
  const crashes = rows.filter((r) => r.crashed).length; const nan = rows.filter((r) => !r.nanFree).length;
  const totalWon = rows.reduce((a, r) => a + r.elWon, 0); const totalLost = rows.reduce((a, r) => a + r.elLost, 0); const winRate = totalWon / Math.max(1, totalWon + totalLost);
  const econOk = rows.every((r) => r.crashed || (r.infl > -1 && r.infl < 9 && r.unemp > 2.5 && r.unemp < 12 && r.growth > -3 && r.growth < 6));
  const diffOk = byDiff.accessible.legacy > byDiff.standard.legacy && byDiff.standard.legacy > byDiff.hardcore.legacy;
  const electionsBalanced = winRate > 0.2 && winRate < 0.85;
  const sig = (sc: string) => { const r = rows.filter((x) => x.scen === sc); const kinds = (k: string) => mean(r.map((x) => x.path.split(' ').filter((p) => p.startsWith(k)).length)); return { house: kinds('H'), senate: kinds('S'), governor: kinds('G'), firstPres: mean(r.filter((x) => x.firstPres >= 0).map((x) => x.firstPres)) }; };
  const careers = { representative: sig('representative'), senator: sig('senator'), governor: sig('governor') };
  const careersDiverge = careers.representative.house > careers.senator.house && careers.governor.governor > careers.senator.governor && careers.representative.senate > 0 && Math.abs(careers.senator.firstPres - careers.governor.firstPres) > 6;
  return { careers, careersDiverge, runs: rows.length, crashes, nan, winRate, econOk, diffOk, electionsBalanced, byDiff, pass: crashes === 0 && nan === 0 && econOk && diffOk && electionsBalanced && careersDiverge };
}
const isMain = typeof process !== 'undefined' && process.argv[1] && process.argv[1].includes('playtest');
if (isMain) {
  const t0 = Date.now(); const rows = runAll(); const s = summarise(rows); const f = (n: number, d = 2) => n.toFixed(d);
  let md = '# Playtest Results\n\nGenerated by `npx tsx scripts/playtest.ts` on ' + new Date().toISOString().slice(0, 10) + '. Autopilot uses the same decision policy on every difficulty, so differences come from the rules.\n\n';
  md += '- Runs: **' + s.runs + '** (7 scenarios x 3 difficulties x 8 seeds, up to 192 monthly turns = 16 years each, Career Mode)\n- Crashes: **' + s.crashes + '**, non-finite values: **' + s.nan + '**\n- Economy within sane bands in every run: **' + s.econOk + '**\n- Overall election win rate: **' + f(s.winRate * 100, 1) + '%** (balanced band 20-85%: ' + s.electionsBalanced + ')\n- Difficulty separation (legacy Accessible > Standard > Hardcore): **' + s.diffOk + '**\n- Runtime: ' + ((Date.now() - t0) / 1000).toFixed(1) + 's\n- **Overall: ' + (s.pass ? 'PASS' : 'FAIL') + '**\n\n';
  md += '## Career divergence (Representative vs Senator vs Governor)\n\n| Start | Avg House races | Avg Senate races | Avg Governor races | Avg month first inaugurated |\n|---|---|---|---|---|\n'; for (const [k, v] of Object.entries(s.careers)) md += '| ' + k + ' | ' + f(v.house) + ' | ' + f(v.senate) + ' | ' + f(v.governor) + ' | ' + f(v.firstPres, 0) + ' |\n'; md += '\nPaths diverge: **' + s.careersDiverge + '**\n\n';
  md += '| Difficulty | Avg legacy | Avg approval | Avg growth % | Avg inflation % | Avg unemployment % | Election win rate | Reached presidency |\n|---|---|---|---|---|---|---|---|\n';
  for (const [d, v] of Object.entries(s.byDiff)) md += '| ' + d + ' | ' + f(v.legacy, 1) + ' | ' + f(v.approval, 1) + ' | ' + f(v.growth) + ' | ' + f(v.infl) + ' | ' + f(v.unemp) + ' | ' + f(v.winRate * 100, 1) + '% | ' + f(v.presRate * 100, 0) + '% |\n';
  md += '\n## Per scenario (all difficulties)\n\n| Scenario | Runs | Avg legacy | Reached presidency | Avg months as President | Avg laws | Common end |\n|---|---|---|---|---|---|---|\n';
  for (const sc of SCEN) { const r = rows.filter((x) => x.scen === sc); const ends: Record<string, number> = {}; r.forEach((x) => (ends[x.end] = (ends[x.end] ?? 0) + 1)); const top = Object.entries(ends).sort((a, b) => b[1] - a[1])[0][0]; md += '| ' + sc + ' | ' + r.length + ' | ' + f(mean(r.map((x) => x.legacy)), 1) + ' | ' + f(mean(r.map((x) => (x.pres ? 1 : 0))) * 100, 0) + '% | ' + f(mean(r.map((x) => x.presMonths)), 1) + ' | ' + f(mean(r.map((x) => x.laws)), 1) + ' | ' + top + ' |\n'; }
  const crashed = rows.filter((r) => r.crashed); if (crashed.length) md += '\n## Crashes\n' + crashed.map((c) => '- ' + c.scen + '/' + c.diff + '/' + c.seed + ': ' + c.err).join('\n') + '\n';
  writeFileSync('PLAYTEST-RESULTS.md', md); console.log(JSON.stringify({ ...s, byDiff: undefined, careers: undefined }), JSON.stringify(s.byDiff), JSON.stringify(s.careers), 'achievements avg', mean(rows.map((x) => x.ach)).toFixed(1)); if (!s.pass) process.exitCode = 1;
}
