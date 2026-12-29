import { categoryIssue, reactToBudget, reactToMeasure } from './voters';
import { recordLegacyDecision } from './dynasty';
import type { GameState, Effect, Bill, Legislator, StatKey, ForeignActor } from './types';
import { applyEffects, log, hardness } from './core';
import { partyCentre, control } from './congress';
import { next, clamp, chance, type Rng } from './rng';
import { revenueOf, BASE_BUDGET } from './economy';
import { parseEffects, type ParseIssue } from '../content/loader';
import { BILL_ROWS, ORDER_ROWS, CATEGORIES, CATEGORY_LABEL, type PolicyCategory } from './catalog';
import { addHeadline } from './retention';
import { b4 } from './build4';
export { CATEGORIES, CATEGORY_LABEL, type PolicyCategory };

/* ================================ State ================================ */
export type MetricKey = 'economy' | 'approval' | 'partyUnity' | 'congressSupport' | 'gdpGrowth' | 'jobs' | 'debt' | 'deficit' | 'interestRate' | 'inflation' | 'cyber' | 'stability' | 'intel';
export const METRIC_KEYS: MetricKey[] = ['economy', 'approval', 'partyUnity', 'congressSupport', 'gdpGrowth', 'jobs', 'debt', 'deficit', 'interestRate', 'inflation', 'cyber', 'stability', 'intel'];
export interface FiscalLevers { incomeTax: number; corporateTax: number; tariffs: number; defence: number; healthcare: number; infrastructure: number; education: number; cyberIntel: number; safetyNet: number; energyGreen: number }
export const BASE_LEVERS: FiscalLevers = { incomeTax: 37, corporateTax: 21, tariffs: 3, defence: 850, healthcare: 300, infrastructure: 150, education: 80, cyberIntel: 90, safetyNet: 450, energyGreen: 60 };
export const LEVER_RANGES: Record<keyof FiscalLevers, [number, number, number, string]> = {
  incomeTax: [25, 50, 0.5, 'Income Tax (top rate %)'], corporateTax: [15, 35, 0.5, 'Corporate Tax %'], tariffs: [0, 25, 0.5, 'Tariffs (avg %)'], defence: [600, 1100, 10, 'Defense $bn'], healthcare: [200, 450, 5, 'Healthcare $bn'],
  infrastructure: [80, 320, 5, 'Infrastructure $bn'], education: [40, 160, 5, 'Education $bn'], cyberIntel: [40, 200, 5, 'Cyber & Intel $bn'], safetyNet: [300, 650, 5, 'Social Safety Net $bn'], energyGreen: [10, 180, 5, 'Energy & Green $bn'],
};
export type WarLeverId = 'precision_strikes' | 'surge_deployment' | 'rally_coalition' | 'backchannel_talks' | 'negotiate_peace' | 'unilateral_withdrawal';
export interface War { id: string; enemyId: string; theatre: string; startTurn: number; months: number; intensity: number; morale: number; exhaustion: number; casualties: number; monthlyCasualties: number; leverage: number; coalition: number; ceasefireTalks: number; costBn: number; ended?: boolean; outcome?: string }
export interface IntelFile { militaryReadiness: number; internalVulnerability: number; covertPlots: string[]; turn: number }
export interface B3State {
  v: 1;
  kpi: Record<MetricKey, number[]>; kpiTurns: number[]; drivers: Record<string, { label: string; v: number; turn: number }[]>;
  fiscal: { levers: FiscalLevers; draft: FiscalLevers | null; approvedFy: number; status: 'idle' | 'submitted' | 'rejected' | 'approved'; crUntilTurn: number; crCount: number; shutdownActive: boolean; shutdownMonths: number; shutdownBlame: number;
    mods: { opposition: number; swing: number; party: number; publicPressure: number; vetoThreat: number }; lastVote: { house: [number, number]; senate: [number, number]; passed: boolean; turn: number } | null; attempts: number; extraOther: number; neg?: Record<string, number>; negUses?: Record<string, number>; fatigue?: number; failedVotes?: number };
  security: { tension: Record<string, number>; files: Record<string, IntelFile>; pacts: Record<string, string[]>; wars: War[]; arctic: number; cooldowns: Record<string, number>; retaliation: { enemyId: string; turn: number }[]; covertExposure: number };
  legis: { enacted: string[]; applied: string[]; overloadEvents: number };
  orders: { signedTurns: number[]; fatigue: number };
  ops: { groups: Record<string, number>; cooldowns: Record<string, number>; lobbies: Record<string, number> };
  scenario: ScenarioRun | null;
  meta: { positivePeaks: string[]; pendingRatePrompt: string | null };
}
const MAX_HIST = 48;
export function b3(g: GameState): B3State {
  const x = g as GameState & { b3?: B3State }; if (x.b3) return x.b3;
  ensureForeign(g);
  const tension: Record<string, number> = {}; for (const f of g.foreign) tension[f.id] = baseTension(f);
  const s: B3State = { v: 1, kpi: Object.fromEntries(METRIC_KEYS.map((k) => [k, [] as number[]])) as unknown as Record<MetricKey, number[]>, kpiTurns: [], drivers: {},
    fiscal: { levers: { ...BASE_LEVERS, incomeTax: g.budget.incomeTax, corporateTax: g.budget.corporateTax, tariffs: g.budget.tariffs, defence: g.budget.defence, healthcare: g.budget.healthcare, infrastructure: g.budget.infrastructure, education: g.budget.education, safetyNet: g.budget.welfare },
      draft: null, approvedFy: g.year, status: 'idle', crUntilTurn: -1, crCount: 0, shutdownActive: false, shutdownMonths: 0, shutdownBlame: 0, mods: { opposition: 0, swing: 0, party: 0, publicPressure: 0, vetoThreat: 0 }, lastVote: null, attempts: 0, extraOther: 0 },
    security: { tension, files: {}, pacts: {}, wars: [], arctic: 50, cooldowns: {}, retaliation: [], covertExposure: 0 },
    legis: { enacted: [], applied: [], overloadEvents: 0 }, orders: { signedTurns: [], fatigue: 0 }, ops: { groups: {}, cooldowns: {}, lobbies: {} }, scenario: null, meta: { positivePeaks: [], pendingRatePrompt: null } };
  x.b3 = s; recordKpis(g); return s;
}
const EXTRA_FOREIGN: ForeignActor[] = [
  { id: 'denmark', name: 'Denmark & Greenland', relation: 65, tradeBn: 12, sanctions: false, ally: true, military: 20, nuclear: false, cyberThreat: 5, stability: 88 },
  { id: 'nkorea', name: 'North Korea', relation: -70, tradeBn: 0, sanctions: true, ally: false, military: 55, nuclear: true, cyberThreat: 70, stability: 50 },
];
export function ensureForeign(g: GameState) { for (const f of EXTRA_FOREIGN) if (!g.foreign.some((x) => x.id === f.id)) g.foreign.push({ ...f }); }
function baseTension(f: ForeignActor) { return f.ally ? 5 : clamp(35 - f.relation * 0.45, 5, 75); }
export function noteDriver(g: GameState, metric: MetricKey, label: string, v: number) { const s = b3(g); const a = (s.drivers[metric] ??= []); a.unshift({ label, v: Math.round(v * 100) / 100, turn: g.turn }); if (a.length > 12) a.length = 12; }
function fx(g: GameState, effects: Effect[], label: string, scale = 1) { applyEffects(g, effects, scale); for (const e of effects) { const m = statToMetric(e.s); if (m) noteDriver(g, m, label, e.v * scale); } }
function statToMetric(s?: StatKey): MetricKey | null { switch (s) { case 'approval': return 'approval'; case 'partyUnity': return 'partyUnity'; case 'congressRel': return 'congressSupport'; case 'gdpGrowth': return 'gdpGrowth'; case 'unemployment': return 'jobs'; case 'deficitBn': return 'deficit'; case 'inflation': return 'inflation'; case 'cyber': return 'cyber'; case 'stability': return 'stability'; case 'intel': return 'intel'; default: return null; } }
const tok = (s: string, where: string): Effect[] => { const issues: ParseIssue[] = []; const e = parseEffects(s, where, issues); if (issues.length) throw new Error('Bad catalog effects at ' + where + ': ' + issues.map((i) => i.msg).join(', ')); return e; };
const fin = (x: number) => (Number.isFinite(x) ? x : 0);

/* ================================ Metrics ================================ */
export const METRIC_META: Record<MetricKey, { label: string; unit: string; better: 'up' | 'down' | 'target'; target?: number; min: number; max: number; levers: string[] }> = {
  economy: { label: 'Economy', unit: 'index', better: 'up', min: 0, max: 100, levers: ['budget', 'bills:economy', 'bills:business', 'orders:economy'] },
  approval: { label: 'Approval', unit: '%', better: 'up', min: 5, max: 95, levers: ['approval:visits', 'approval:events', 'approval:press', 'bills:society'] },
  partyUnity: { label: 'Party Unity', unit: '%', better: 'up', min: 0, max: 100, levers: ['approval:party', 'budget.negotiate:whip'] },
  congressSupport: { label: 'Congress', unit: '%', better: 'up', min: 0, max: 100, levers: ['budget.negotiate', 'bills', 'approval:lobby'] },
  gdpGrowth: { label: 'Growth', unit: '%', better: 'up', min: -9, max: 9, levers: ['budget.infrastructure', 'budget.corporateTax', 'diplomacy:trade_deal', 'bills:business'] },
  jobs: { label: 'Jobs', unit: '% unemployed', better: 'down', min: 2.5, max: 18, levers: ['budget.infrastructure', 'bills:economy', 'orders:business'] },
  debt: { label: 'Debt', unit: '% of GDP', better: 'down', min: 0, max: 400, levers: ['budget.incomeTax', 'budget.defence', 'bills:economy'] },
  deficit: { label: 'Deficit', unit: '$bn', better: 'down', min: -3000, max: 8000, levers: ['budget', 'orders:economy'] },
  interestRate: { label: 'Rates', unit: '%', better: 'down', min: 0, max: 14, levers: ['budget', 'scenario:debt_crisis'] },
  inflation: { label: 'Inflation', unit: '%', better: 'target', target: 2, min: -2, max: 15, levers: ['budget.tariffs', 'orders:energy', 'bills:economy'] },
  cyber: { label: 'Cyber', unit: '/100', better: 'up', min: 0, max: 100, levers: ['budget.cyberIntel', 'bills:technology', 'orders:technology'] },
  stability: { label: 'Stability', unit: '/100', better: 'up', min: 0, max: 100, levers: ['diplomacy:trade_deal', 'diplomacy:intel_pact', 'bills:security', 'war'] },
  intel: { label: 'Intel', unit: '/100', better: 'up', min: 0, max: 100, levers: ['budget.cyberIntel', 'diplomacy:intel_pact', 'covert:spy_mission'] },
};
export function economyIndex(g: GameState) { const e = g.economy; return clamp(55 + (e.gdpGrowth - 2) * 8 - (e.unemployment - 4.2) * 6 - Math.abs(e.inflation - 2) * 4 + (e.consumerConf - 100) * 0.3, 0, 100); }
export function congressSupport(g: GameState): number { const pos = partyCentre(g.settings.party) * 0.5; let s = 0; for (const l of g.legislators) s += legProb(g, l, pos, 0); return g.legislators.length ? (s / g.legislators.length) * 100 : 50; }
export function metricValue(g: GameState, k: MetricKey): number {
  const e = g.economy;
  switch (k) { case 'economy': return economyIndex(g); case 'approval': return g.approval; case 'partyUnity': return g.partyUnity; case 'congressSupport': return congressSupport(g); case 'gdpGrowth': return e.gdpGrowth; case 'jobs': return e.unemployment;
    case 'debt': return e.debtToGdp; case 'deficit': return e.deficit; case 'interestRate': return e.fedRate; case 'inflation': return e.inflation; case 'cyber': return g.cyber; case 'stability': return g.stability; case 'intel': return g.intel; }
}
export function recordKpis(g: GameState) { const s = b3(g); for (const k of METRIC_KEYS) { const a = s.kpi[k]; a.push(Math.round(fin(metricValue(g, k)) * 100) / 100); if (a.length > MAX_HIST) a.shift(); } s.kpiTurns.push(g.turn); if (s.kpiTurns.length > MAX_HIST) s.kpiTurns.shift(); }
export function formatMetric(k: MetricKey, v: number): string { switch (k) { case 'deficit': return '$' + (v >= 1000 ? (v / 1000).toFixed(2) + 'T' : Math.round(v) + 'bn'); case 'debt': return v.toFixed(1) + '% GDP'; case 'gdpGrowth': case 'inflation': case 'interestRate': case 'jobs': return v.toFixed(1) + '%'; default: return Math.round(v) + (METRIC_META[k].unit === '%' ? '%' : ''); } }
function slope(a: number[]) { const n = a.length; if (n < 2) return 0; const mx = (n - 1) / 2; const my = a.reduce((x, y) => x + y, 0) / n; let num = 0, den = 0; a.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2; }); return den ? num / den : 0; }
function structuralDrivers(g: GameState, k: MetricKey): { label: string; v: number }[] {
  const e = g.economy; const s = b3(g); const L = s.fiscal.levers; const d: { label: string; v: number }[] = []; const wars = s.security.wars.filter((w) => !w.ended).length;
  const add = (label: string, v: number) => { if (Math.abs(v) > 0.01) d.push({ label, v: Math.round(v * 100) / 100 }); };
  switch (k) {
    case 'inflation': add('Tariff level', Math.max(0, L.tariffs - 3) * 0.12); add('Oil price', (e.energyPrice - 75) * 0.02); add('Fed policy rate', -(e.fedRate - 3.5) * 0.08); add('Deficit spending', (e.deficit - 1800) / 1000 * 0.2); add('Active wars', wars * 0.3); break;
    case 'approval': add('Inflation', -(e.inflation - 2.2) * 2); add('Unemployment', -(e.unemployment - 4.2) * 2.4); add('Growth', (e.gdpGrowth - 2) * 1.4); add('Scandal', -g.scandal * 0.2); add('Government shutdown', s.fiscal.shutdownActive ? -4 : 0); add('War weariness', -s.security.wars.filter((w) => !w.ended).reduce((a, w) => a + w.exhaustion / 30, 0)); break;
    case 'gdpGrowth': add('Infrastructure investment', (L.infrastructure - 150) / 150 * 0.25); add('Tax drag', -((L.corporateTax - 21) * 0.02 + (L.incomeTax - 37) * 0.015)); add('Tariff drag', -Math.max(0, L.tariffs - 3) * 0.06); add('Interest rates', -(e.fedRate - e.inflation - 0.8) * 0.35); add('Shutdown drag', s.fiscal.shutdownActive ? -0.3 : 0); break;
    case 'jobs': add('Output gap', -(e.gdpGrowth - 1.9) * 0.45); add('Shutdown furloughs', s.fiscal.shutdownActive ? 0.2 : 0); break;
    case 'debt': case 'deficit': add('Annual deficit', e.deficit / 1000); add('Interest costs', e.interest / 1000); add('War spending', s.security.wars.reduce((a, w) => a + (w.ended ? 0 : w.costBn), 0) / 1000); add('Revenue vs base', -(e.revenue - 5000) / 1000); break;
    case 'interestRate': add('Inflation vs 2% target', (e.inflation - 2) * 0.5); add('Labor market', (4.2 - e.unemployment) * 0.5); break;
    case 'cyber': case 'intel': case 'stability': { const t = pillarTargets(g); add('Budget & policy target', (t[k] - (g as unknown as Record<string, number>)[k]) / 10); add('Active wars', -wars * 2); add('Shutdown', s.fiscal.shutdownActive ? -1 : 0); break; }
    case 'partyUnity': add('Faction mood', (g.factions.reduce((a, f) => a + f.support, 0) / Math.max(1, g.factions.length) - g.partyUnity) * 0.05); break;
    case 'congressSupport': add('Congress relations', g.congressRel * 0.5); add('Party unity', (g.partyUnity - 60) * 0.2); break;
    case 'economy': add('Growth', (e.gdpGrowth - 2) * 8); add('Unemployment', -(e.unemployment - 4.2) * 6); add('Inflation', -Math.abs(e.inflation - 2) * 4); add('Consumer confidence', (e.consumerConf - 100) * 0.3); break;
  }
  return d;
}
export interface MetricDetail { key: MetricKey; label: string; currentValue: number; formattedValue: string; unit: string; delta: number; history: { turn: number; value: number }[]; forecast: number[]; trend: 'improving' | 'steady' | 'deteriorating'; drivers: { label: string; impact: number; direction: 'up' | 'down' }[]; relatedLevers: string[] }
export function getMetricDetail(g: GameState, k: MetricKey): MetricDetail {
  const s = b3(g); const m = METRIC_META[k]; const cur = fin(metricValue(g, k)); const hist = s.kpi[k]; const prev = hist.length >= 2 ? hist[hist.length - 2] : cur;
  const recent = hist.slice(-6); const sl = slope(recent); const fc: number[] = []; let v = cur, step = sl; for (let i = 0; i < 6; i++) { step *= 0.85; v = clamp(v + step, m.min, m.max); fc.push(Math.round(v * 100) / 100); }
  const goodness = (a: number, b: number) => m.better === 'up' ? b - a : m.better === 'down' ? a - b : Math.abs(a - (m.target ?? 0)) - Math.abs(b - (m.target ?? 0));
  const scale = Math.max(0.05, (m.max - m.min) * 0.004); const gd = goodness(recent[0] ?? cur, fc[2] ?? cur);
  const trend = gd > scale ? 'improving' : gd < -scale ? 'deteriorating' : 'steady';
  const noted = (s.drivers[k] ?? []).filter((x) => g.turn - x.turn <= 6).map((x) => ({ label: x.label, v: x.v }));
  const all = [...structuralDrivers(g, k), ...noted].sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 3).map((x) => ({ label: x.label, impact: x.v, direction: (x.v >= 0 ? 'up' : 'down') as 'up' | 'down' }));
  return { key: k, label: m.label, currentValue: cur, formattedValue: formatMetric(k, cur), unit: m.unit, delta: Math.round((cur - prev) * 100) / 100, history: hist.map((value, i) => ({ turn: s.kpiTurns[i] ?? i, value })), forecast: fc, trend, drivers: all, relatedLevers: m.levers };
}

/* ================================ Congress vote model ================================ */
function legProb(g: GameState, l: Legislator, pos: number, mod: number): number {
  const same = l.party === g.settings.party; const dist = Math.abs(l.ideology - pos);
  const indep = g.settings.party !== 'D' && g.settings.party !== 'R'; const party = indep ? 0 + (Math.abs(l.ideology) < 0.4 ? 0.3 : 0) : same ? 0.5 + l.loyalty * 0.4 + (g.partyUnity - 60) / 80 : -0.2;
  const x = 3 * (0.5 - dist) + party + g.congressRel * 0.02 + mod;
  return 1 / (1 + Math.exp(-x * 1.6));
}
function ncdf(z: number) { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
export interface ChamberOutlook { expectedYes: number; needed: number; total: number; passProb: number }
export function chamberOutlook(g: GameState, chamber: 'house' | 'senate', pos: number, modFor: (l: Legislator) => number, needed?: number): ChamberOutlook {
  const ls = g.legislators.filter((l) => l.chamber === chamber); let mu = 0, va = 0; for (const l of ls) { const p = legProb(g, l, pos, modFor(l)); mu += p; va += p * (1 - p); }
  const need = needed ?? (chamber === 'house' ? 218 : g.filibusterActive ? 60 : 51); const sd = Math.sqrt(va + (chamber === 'house' ? 36 : 6));
  return { expectedYes: Math.round(mu), needed: need, total: ls.length, passProb: clamp(ncdf((mu - need + 0.5) / sd), 0.005, 0.995) };
}
function drawVote(g: GameState, o: ChamberOutlook, penalty = 0): { yes: number; no: number; passed: boolean } {
  const passed = next(g.rng) < clamp(o.passProb - penalty, 0, 1); const noise = Math.round((next(g.rng) - 0.5) * 8);
  let yes = clamp(o.expectedYes + noise, 0, o.total); if (passed) yes = Math.max(yes, o.needed); else yes = Math.min(yes, o.needed - 1); return { yes, no: o.total - yes, passed };
}

/* ================================ Constitutional budget ================================ */
export function fiscalYearTarget(g: GameState) { return g.year + 1; }
export function budgetDeadlineMonths(g: GameState) { const f = b3(g).fiscal; if (f.approvedFy >= g.year + 1) return null; if (g.month >= 10) return 0; return 10 - g.month; }
function leverPosition(L: FiscalLevers, pres: number) {
  return clamp(pres * 0.15 - (L.incomeTax - 37) * 0.035 - (L.corporateTax - 21) * 0.03 + (L.defence - 850) / 850 * 0.7 - (L.healthcare - 300) / 300 * 0.45 - (L.safetyNet - 450) / 450 * 0.5 - (L.education - 80) / 80 * 0.25 - (L.energyGreen - 60) / 60 * 0.2 + (L.tariffs - 3) * 0.02, -1, 1);
}
export function leversToBudgetPatch(g: GameState, L: FiscalLevers) { return { incomeTax: L.incomeTax, corporateTax: L.corporateTax, tariffs: L.tariffs, defence: L.defence, healthcare: L.healthcare, infrastructure: L.infrastructure, education: L.education, welfare: L.safetyNet }; }
function annualDeltas(g: GameState, cur: FiscalLevers, d: FiscalLevers) {
  const B = g.budget; const gdp = g.economy.gdp; const nb = { ...B, ...leversToBudgetPatch(g, d) }; const ob = { ...B, ...leversToBudgetPatch(g, cur) };
  const revD = revenueOf(nb, gdp) - revenueOf(ob, gdp);
  const spendD = (d.defence - cur.defence) + (d.healthcare - cur.healthcare) + (d.infrastructure - cur.infrastructure) + (d.education - cur.education) + (d.cyberIntel - cur.cyberIntel) + (d.safetyNet - cur.safetyNet) + (d.energyGreen - cur.energyGreen);
  return { revD, spendD, deficitD: spendD - revD };
}
export interface BudgetPreview {
  deltas: { inflation: number; debtTn: number; deficitBn: number; gdpGrowth: number; unemployment: number; approval: number; cyber: number; intel: number; stability: number };
  approvalProbability: number; house: ChamberOutlook; senate: ChamberOutlook; requirements: string[]; position: number; summary: string; breakdown: { label: string; v: number }[]; blocs: BudgetBloc[]; control: 'friendly' | 'split' | 'hostile';
}
function negotiationMod(g: GameState, l: Legislator) { const m = b3(g).fiscal.mods; const same = l.party === g.settings.party; return (same ? m.party : m.opposition) + (Math.abs(l.ideology) < 0.35 ? m.swing : 0) + m.publicPressure + m.vetoThreat * (same ? 0.3 : 0.6); }
/* ---------- Build 9: whip count by voting bloc. Each fiscal year four blocs make a demand; meeting one costs something elsewhere. ---------- */
export type BlocId = 'hawks' | 'wing' | 'security' | 'swing';
export interface BudgetBloc { id: BlocId; label: string; demand: string; met: boolean; weight: number; v: number }
/** Bloc weights are percentage points of passage odds: a met demand adds half its weight, an ignored one subtracts half. */
export const BLOC_WEIGHTS: Record<BlocId, number> = { hawks: 12, wing: 10, security: 8, swing: 8 };
function fyIndex(g: GameState) { return Math.abs(g.year + 1) % 3; }
/** What each bloc wants this fiscal year, as lever targets relative to current law, adjusted for the active scenario. */
export function blocDemands(g: GameState) {
  const sc = b3(g).scenario; const scen = sc && !sc.completed ? sc.id : null; const i = fyIndex(g); const p = g.settings.party;
  const hawksCut = scen === 'debt_crisis' ? 150 : [40, 60, 50][i] + (scen === 'greenland' && Number(sc?.flags.offerBn ?? 0) > 0 ? 40 : 0);
  const wing: { lever: keyof FiscalLevers; delta: number; label: string } = p === 'D' ? (i % 2 ? { lever: 'safetyNet', delta: 25, label: 'Progressive Caucus wants the safety net raised by $25bn' } : { lever: 'healthcare', delta: 20, label: 'Progressive Caucus wants health care raised by $20bn' })
    : p === 'R' ? (i % 2 ? { lever: 'incomeTax', delta: -1, label: 'Conservative caucus wants the top income tax rate cut by 1 point' } : { lever: 'defence', delta: 25, label: 'Conservative caucus wants defense raised by $25bn' })
    : { lever: 'education', delta: 8, label: 'Your centrist coalition wants education raised by $8bn' };
  const secDelta = scen === 'pacific_flashpoint' ? 40 : 15; const secCyber = scen === 'pacific_flashpoint' ? 10 : 0;
  const swingDelta = scen === 'greenland' ? 25 : 15;
  const weights = { ...BLOC_WEIGHTS }; if (scen === 'debt_crisis') weights.hawks = 18; if (scen === 'pacific_flashpoint') weights.security = 14; if (scen === 'greenland') weights.swing = 11;
  return { hawksCut, wing, secDelta, secCyber, swingDelta, weights, scen };
}
export function budgetBlocs(g: GameState, d: FiscalLevers, deficitD: number): BudgetBloc[] {
  const cur = b3(g).fiscal.levers; const D = blocDemands(g); const w = D.weights;
  const wingMet = D.wing.delta < 0 ? d[D.wing.lever] - cur[D.wing.lever] <= D.wing.delta : d[D.wing.lever] - cur[D.wing.lever] >= D.wing.delta;
  const rows: Omit<BudgetBloc, 'v'>[] = [
    { id: 'hawks', label: 'Fiscal hawks', demand: 'Cut the deficit by $' + D.hawksCut + 'bn' + (D.scen === 'debt_crisis' ? ' to calm the bond market' : D.scen === 'greenland' && D.hawksCut > 60 ? ' to cover the Greenland offer' : ''), met: -deficitD >= D.hawksCut, weight: w.hawks },
    { id: 'wing', label: g.settings.party === 'D' ? 'Progressive Caucus' : g.settings.party === 'R' ? 'Conservative caucus' : 'Centrist coalition', demand: D.wing.label.replace(/^[^w]*wants /, ''), met: wingMet, weight: w.wing },
    { id: 'security', label: 'Security bloc', demand: 'Raise defense by $' + D.secDelta + 'bn' + (D.secCyber ? ' and cyber and intel by $' + D.secCyber + 'bn' : '') + (D.scen === 'pacific_flashpoint' ? ' during the blockade' : ''), met: d.defence - cur.defence >= D.secDelta && d.cyberIntel - cur.cyberIntel >= D.secCyber, weight: w.security },
    { id: 'swing', label: 'Swing-district members', demand: 'Raise infrastructure by $' + D.swingDelta + 'bn' + (D.scen === 'greenland' ? ' for Arctic ports and bases' : ' for projects back home'), met: d.infrastructure - cur.infrastructure >= D.swingDelta, weight: w.swing },
  ];
  // Hawks dig in harder the more a plan adds to the deficit.
  return rows.map((r) => ({ ...r, v: r.met ? r.weight / 2 : -r.weight / 2 - (r.id === 'hawks' ? clamp(Math.max(0, deficitD) / 40, 0, r.weight / 2) : 0) }));
}
/** The best whip-count draft: tries every mix of bloc demands (the hawks' cut paid for with a tax rise) and keeps the one with the best odds. Used by the autopilot and the harness. */
export function draftMeetingDemands(g: GameState): Partial<FiscalLevers> {
  const cur = b3(g).fiscal.levers; const D = blocDemands(g); let best: Partial<FiscalLevers> = {}; let bestP = previewBudgetProposal(g, {}).approvalProbability;
  for (let mask = 1; mask < 16; mask++) {
    const d: Partial<FiscalLevers> = {};
    if (mask & 1) d[D.wing.lever] = cur[D.wing.lever] + D.wing.delta;
    if (mask & 2) { d.defence = Math.max(d.defence ?? cur.defence, cur.defence + D.secDelta); d.cyberIntel = cur.cyberIntel + D.secCyber; }
    if (mask & 4) d.infrastructure = cur.infrastructure + D.swingDelta;
    let cand: Partial<FiscalLevers> = d;
    if (mask & 8) { let lo = 0, hi = 10; const mk = (t: number): Partial<FiscalLevers> => ({ ...d, corporateTax: cur.corporateTax + t, incomeTax: (d.incomeTax ?? cur.incomeTax) + t * 0.5 }); for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (-previewDeficit(g, mk(mid)) >= D.hawksCut) hi = mid; else lo = mid; } const t = Math.ceil(hi * 10) / 10; cand = { ...d, corporateTax: Math.round((cur.corporateTax + t) * 10) / 10, incomeTax: Math.round(((d.incomeTax ?? cur.incomeTax) + t * 0.5) * 10) / 10 }; }
    const pv = previewBudgetProposal(g, cand).approvalProbability; if (pv > bestP) { bestP = pv; best = cand; }
  }
  return best;
}
function previewDeficit(g: GameState, draft: Partial<FiscalLevers>) { const cur = b3(g).fiscal.levers; const d: FiscalLevers = { ...cur, ...draft }; return annualDeltas(g, cur, d).deficitD; }
/** One floor vote a month; each resubmission costs more capital. */
/** Odds lost per defeated vote (decays 1 point a month). A defeat also halves the value of deals already struck. */
export const FAIL_FATIGUE = 7;
/** Floor votes House leaders will schedule before the deadline after a defeat; a shutdown reopens the floor (one vote a month). */
export const MAX_FLOOR_VOTES = 3;
export function resubmitCost(g: GameState) { const f = b3(g).fiscal; const a = f.attempts; return a <= 0 ? 0 : f.shutdownActive ? 1 : Math.min(4, a + 1); }
export function previewBudgetProposal(g: GameState, draft: Partial<FiscalLevers>): BudgetPreview {
  const s = b3(g); const cur = s.fiscal.levers; const d: FiscalLevers = { ...cur, ...draft }; for (const k of Object.keys(LEVER_RANGES) as (keyof FiscalLevers)[]) { const [lo, hi] = LEVER_RANGES[k]; d[k] = clamp(fin(d[k]), lo, hi); }
  const { deficitD } = annualDeltas(g, cur, d); const gdpBn = g.economy.gdp * 1000;
  const taxDrag = (d.corporateTax - cur.corporateTax) * 0.02 + (d.incomeTax - cur.incomeTax) * 0.015; const tariffDrag = (Math.max(0, d.tariffs - 3) - Math.max(0, cur.tariffs - 3)) * 0.06;
  const invest = (d.infrastructure - cur.infrastructure) / 150 * 0.25 + (d.education - cur.education) / 80 * 0.1 + (d.energyGreen - cur.energyGreen) / 60 * 0.05;
  const impulse = clamp(deficitD / gdpBn * 100 * 0.5, -1.5, 1.5);
  const growth = impulse * 0.5 - taxDrag - tariffDrag + invest;
  const inflation = impulse * 0.25 + (Math.max(0, d.tariffs - 3) - Math.max(0, cur.tariffs - 3)) * 0.12 + growth * 0.2;
  const approval = -(d.incomeTax - cur.incomeTax) * 0.6 + (d.corporateTax - cur.corporateTax) * 0.05 - (d.tariffs - cur.tariffs) * 0.15 + (d.healthcare - cur.healthcare) / 30 * 0.6 + (d.safetyNet - cur.safetyNet) / 40 * 0.5 + (d.education - cur.education) / 15 * 0.3 + (d.infrastructure - cur.infrastructure) / 40 * 0.4 - Math.max(0, deficitD - 150) / 300 + growth * 1.2 - inflation * 1.5;
  const cyber = (d.cyberIntel - cur.cyberIntel) / 90 * 25 * 0.6; const intel = (d.cyberIntel - cur.cyberIntel) / 90 * 20 * 0.6 + (d.defence - cur.defence) / 850 * 10;
  const stability = (d.defence - cur.defence) / 850 * 12 + (d.safetyNet - cur.safetyNet) / 450 * 4;
  const pos = leverPosition(d, partyCentre(g.settings.party)); const deficitPenalty = -Math.max(0, deficitD - 100) / 500;
  const taxHike = Math.max(0, d.incomeTax - cur.incomeTax) + Math.max(0, d.corporateTax - cur.corporateTax); const cuts = Math.max(0, cur.healthcare - d.healthcare) / 30 + Math.max(0, cur.safetyNet - d.safetyNet) / 40 + (Math.max(0, cur.infrastructure - d.infrastructure) + Math.max(0, cur.education - d.education) + Math.max(0, cur.energyGreen - d.energyGreen)) / 60;
  const mod = (l: Legislator) => deficitPenalty * (l.ideology > 0.1 ? 1.6 : 0.6) - taxHike * 0.05 * (l.ideology > 0 ? 1 : 0.2) - cuts * 0.12 * (l.ideology < 0 ? 1 : 0.2) - (cur.defence - d.defence > 40 && l.ideology > 0.2 ? 0.4 : 0) + negotiationMod(g, l);
  void mod;
  // Build 4: calibrated, transparent passage model. Must-pass appropriations start from a fair baseline set by who controls Congress.
  const ctl = controlContext(g); const diff = g.settings.difficulty === 'accessible' ? 5 : g.settings.difficulty === 'hardcore' ? 0 : 0;
  const base = BUDGET_BASE[ctl] + diff; const climate = clamp((g.approval - 50) * 0.25 + (g.partyUnity - 65) * 0.1 + g.congressRel * 0.1, -9, 5);
  const opp = oppositionParty(g); const shift = Math.abs(leverPosition(d, 0) - leverPosition(cur, 0));
  const scenNow = s.scenario && !s.scenario.completed ? s.scenario.id : null; const pen = { deficit: Math.max(0, deficitD - 40) / 16 * (scenNow === 'debt_crisis' ? TUNE.debtDeficitPen : 1), tax: taxHike * 3 * (opp === 'R' ? 1.5 : 1), cuts: cuts * 3.5 * (opp === 'D' ? 1.5 : 1), defence: cur.defence - d.defence > 40 ? 7 : 0, shift: Math.max(0, shift - 0.08) * 38, unity: g.partyUnity < 45 ? 6 : 0 };
  const thrift = clamp(-deficitD / 40, 0, 3); const negB = negotiationBonus(g); const shutdownPush = s.fiscal.shutdownActive ? Math.min(18, 6 + 3 * s.fiscal.shutdownMonths) : 0; const blocs = budgetBlocs(g, d, deficitD); const blocV = blocs.reduce((a, b) => a + b.v, 0); const fatigue = s.fiscal.fatigue ?? 0;
  const raw = base + climate + thrift + negB + shutdownPush + blocV - fatigue - pen.deficit - pen.tax - pen.cuts - pen.defence - pen.shift - pen.unity;
  const p = clamp(raw, 5, 95) / 100;
  const sNeed = g.filibusterActive ? 60 : 51; const ph = Math.pow(p, 0.35), ps = Math.pow(p, 0.65);
  const house: ChamberOutlook = { expectedYes: clamp(218 + Math.round(invNorm(ph) * 9), 0, 435), needed: 218, total: 435, passProb: ph };
  const senate: ChamberOutlook = { expectedYes: clamp(sNeed + Math.round(invNorm(ps) * 2.5), 0, 100), needed: sNeed, total: 100, passProb: ps };
  const req: string[] = []; const breakdown: { label: string; v: number }[] = [{ label: CONTROL_LABEL[ctl] + ' baseline', v: base }];
  if (Math.abs(climate) >= 0.5) breakdown.push({ label: 'Approval, unity & Hill relations', v: r1(climate) });
  if (thrift >= 0.5) breakdown.push({ label: 'Deficit reduction wins hawks', v: r1(thrift) });
  for (const b of blocs) breakdown.push({ label: b.label + (b.met ? ' on board' : ' opposed') + ': ' + b.demand, v: r1(b.v) }); if (fatigue >= 0.5) breakdown.push({ label: 'Failed votes this year', v: -r1(fatigue) });
  if (negB) breakdown.push({ label: 'Negotiation deals', v: r1(negB) }); if (shutdownPush) breakdown.push({ label: 'Shutdown pressure to deal', v: shutdownPush });
  const penLabel: Record<string, string> = { deficit: 'Adds $' + Math.round(deficitD) + 'bn/yr to the deficit', tax: 'Tax increases', cuts: 'Spending cuts to health, safety net, infrastructure or education', defence: 'Defense cuts over $40bn', shift: 'Big swing from current law', unity: 'Low party unity' };
  for (const [k, v] of Object.entries(pen)) if (v >= 0.5) { breakdown.push({ label: penLabel[k], v: -r1(v) }); req.push(penLabel[k] + ' (\u2212' + Math.round(v) + '%)'); }
  if (house.expectedYes < house.needed) req.unshift('Needs ' + (house.needed - house.expectedYes) + ' more House votes');
  if (senate.expectedYes < senate.needed) req.unshift('Needs ' + (senate.needed - senate.expectedYes) + ' more Senate votes' + (g.filibusterActive ? ' (60 to beat a filibuster)' : ''));
  for (const b of blocs) if (!b.met) req.push(b.label + ': ' + b.demand + ' (+' + b.weight + '% if met)');
  if (p < 0.7) req.push('Negotiate: each move adds +5% to +11%, up to +' + NEG_CAP + '% in all');
  if (!req.length) req.push('On track to pass as drafted');
  const deltas = { inflation: r2(inflation), debtTn: r2(deficitD / 1000), deficitBn: Math.round(deficitD), gdpGrowth: r2(growth), unemployment: r2(-growth * 0.45), approval: r2(approval), cyber: r2(cyber), intel: r2(intel), stability: r2(stability) };
  return { deltas, approvalProbability: Math.round(p * 100), house, senate, requirements: req, position: r2(pos), breakdown, blocs, control: ctl, summary: (deficitD >= 0 ? 'Adds $' : 'Cuts $') + Math.abs(Math.round(deficitD)) + 'bn a year to the deficit; ' + Math.round(p * 100) + '% chance Congress approves.' };
}
export type ControlContext = 'friendly' | 'split' | 'hostile';
export const BUDGET_BASE: Record<ControlContext, number> = { friendly: 52, split: 44, hostile: 37 };
const CONTROL_LABEL: Record<ControlContext, string> = { friendly: 'Friendly Congress', split: 'Split Congress', hostile: 'Hostile Congress' };
export function oppositionParty(g: GameState): 'D' | 'R' | null { return g.settings.party === 'D' ? 'R' : g.settings.party === 'R' ? 'D' : null; }
export function controlContext(g: GameState): ControlContext { const p = g.settings.party; if (p !== 'D' && p !== 'R') return 'split'; const n = (control(g, 'house').majority === p ? 1 : 0) + (control(g, 'senate').majority === p ? 1 : 0); return n === 2 ? 'friendly' : n === 1 ? 'split' : 'hostile'; }
function invNorm(p: number) { p = clamp(p, 0.001, 0.999); const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924], b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857], c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878], d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
  const q = p < 0.02425 ? Math.sqrt(-2 * Math.log(p)) : p > 1 - 0.02425 ? Math.sqrt(-2 * Math.log(1 - p)) : 0;
  if (p < 0.02425) return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p > 1 - 0.02425) return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  const qq = p - 0.5, r = qq * qq; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * qq / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
const r1 = (x: number) => Math.round(x * 10) / 10;
export function negotiationBonus(g: GameState) { const n = b3(g).fiscal.neg ?? {}; return Math.min(NEG_CAP, Object.values(n).reduce((a, v) => a + v, 0)); }
export const NEG_CAP = 18;
const r2 = (x: number) => Math.round(fin(x) * 100) / 100;
export function setBudgetDraft(g: GameState, draft: Partial<FiscalLevers>) { const s = b3(g); s.fiscal.draft = { ...(s.fiscal.draft ?? s.fiscal.levers), ...draft }; return previewBudgetProposal(g, s.fiscal.draft); }
/** President submits the budget; Congress votes (House majority + Senate 60 with filibuster). */
export function submitBudget(g: GameState): { ok: boolean; text: string; preview?: BudgetPreview } {
  if (g.office !== 'president') return { ok: false, text: 'Only the President submits a budget.' }; const s = b3(g); const f = s.fiscal;
  if (f.approvedFy >= g.year + 1 && !f.shutdownActive) return { ok: false, text: 'FY' + (g.year + 1) + ' is already funded.' };
  if (!f.shutdownActive && (f.failedVotes ?? 0) >= MAX_FLOOR_VOTES) return { ok: false, text: 'House leaders refuse to schedule another vote before the October 1 deadline. Pass a continuing resolution or face a shutdown.' };
  if (f.lastVote && f.lastVote.turn === g.turn && !f.lastVote.passed) return { ok: false, text: 'Congress already voted on your budget this month. Win more votes and bring it back next month.' };
  const cost = resubmitCost(g); if (g.capital < cost) return { ok: false, text: 'Resubmitting costs ' + cost + ' political capital.' }; g.capital -= cost; f.attempts++;
  const draft = f.draft ?? f.levers; const pv = previewBudgetProposal(g, draft);
  const h = drawVote(g, pv.house); const sn = h.passed ? drawVote(g, pv.senate) : { yes: 0, no: pv.senate.total, passed: false };
  f.lastVote = { house: [h.yes, h.no], senate: [sn.yes, sn.no], passed: h.passed && sn.passed, turn: g.turn };
  if (h.passed && sn.passed) { enactBudget(g, draft, pv); return { ok: true, text: 'Congress approved your FY' + (g.year + 1) + ' budget: House ' + h.yes + '-' + h.no + ', Senate ' + sn.yes + '-' + sn.no + '.', preview: pv }; }
  f.status = 'rejected'; f.fatigue = clamp((f.fatigue ?? 0) + FAIL_FATIGUE, 0, FAIL_FATIGUE * 2); if (f.neg) for (const k of Object.keys(f.neg)) f.neg[k] = Math.round(f.neg[k] * 0.5 * 10) / 10; f.failedVotes = (f.failedVotes ?? 0) + 1; g.congressRel = clamp(g.congressRel - 2, -50, 50); g.approval = clamp(g.approval - 1, 5, 95); g.partyUnity = clamp(g.partyUnity - 1, 0, 100); noteDriver(g, 'approval', 'Budget defeated in Congress', -1); addHeadline(g, 'crisis', 'BUDGET DEFEATED: ' + (h.passed ? 'the Senate' : 'the House') + ' votes down the President’s plan.'); log(g, 'Congress rejected your budget (House ' + h.yes + '-' + h.no + (h.passed ? ', Senate ' + sn.yes + '-' + sn.no : '') + ').');
  return { ok: false, text: (h.passed ? 'The Senate' : 'The House') + ' rejected your budget (approval −1, unity −1). Win over a bloc or negotiate, then try again next month for ' + resubmitCost(g) + ' capital.', preview: pv };
}
function enactBudget(g: GameState, L: FiscalLevers, pv: BudgetPreview) {
  const budgetBeforeVoters = { ...g.budget };
  const s = b3(g); const f = s.fiscal; const prev = f.levers; f.levers = { ...L }; f.draft = null; f.status = 'approved'; f.approvedFy = g.year + 1; f.crUntilTurn = -1; f.crCount = 0; f.attempts = 0; f.fatigue = 0; f.failedVotes = 0; f.mods = { opposition: 0, swing: 0, party: 0, publicPressure: 0, vetoThreat: 0 }; f.neg = {}; f.negUses = {}; g.capital = clamp(g.capital + 2, 0, 40); b4(g).wins.push({ label: 'Budget passed', turn: g.turn });
  Object.assign(g.budget, leversToBudgetPatch(g, L)); const extra = (L.cyberIntel - BASE_LEVERS.cyberIntel) + (L.energyGreen - BASE_LEVERS.energyGreen); g.budget.other += extra - f.extraOther; f.extraOther = extra;
  g.budgetPassedYear = g.year; g.approval = clamp(g.approval + clamp(pv.deltas.approval, -4, 4) * 0.5, 5, 95); noteDriver(g, 'approval', 'Budget enacted', pv.deltas.approval * 0.5);
  if (f.shutdownActive) endShutdown(g, 'Budget deal'); if (L.cyberIntel !== prev.cyberIntel) noteDriver(g, 'cyber', 'Cyber & Intel budget', (L.cyberIntel - prev.cyberIntel) / 20);
  reactToBudget(g, budgetBeforeVoters); log(g, 'FY' + (g.year + 1) + ' budget signed into law.'); recordPeak(g, 'budget_passed');
}
export type NegotiationId = 'bipartisan_compromise' | 'committee_concessions' | 'whip_caucus' | 'target_swing_senators' | 'executive_compromise' | 'bully_pulpit' | 'threaten_veto' | 'continuing_resolution';
export const NEGOTIATIONS: Record<NegotiationId, { label: string; capital: number; text: string; tradeoff: string }> = {
  bipartisan_compromise: { label: 'Bipartisan Amendments', capital: 2, text: 'Meet the other side halfway: your draft moves 35% back toward current law.', tradeoff: 'Party unity \u22123' },
  committee_concessions: { label: 'Committee Concessions', capital: 2, text: 'Give appropriations chairs the line items they want.', tradeoff: 'Approval \u22120.5 \u00b7 Hill relations +2' },
  whip_caucus: { label: 'Floor Whip Operation', capital: 2, text: 'Count every vote and lean on your own members. Stronger when party unity is high.', tradeoff: 'Unity \u22121 if unity is below 50' },
  target_swing_senators: { label: 'District Riders', capital: 2, text: 'Projects back home for swing members. Effective, but it costs money and looks like pork.', tradeoff: 'Deficit +$20bn/yr \u00b7 integrity \u22122' },
  executive_compromise: { label: 'Executive Compromise', capital: 3, text: 'Drop one of your own priorities in exchange for a deal with leadership.', tradeoff: 'Unity \u22122 \u00b7 approval \u22121 \u00b7 Hill relations +3' },
  bully_pulpit: { label: 'Bully Pulpit Address', capital: 1, text: 'Take your case to the public. Strong when approval is 45%+, backfires below.', tradeoff: 'Media \u00b12' },
  threaten_veto: { label: 'Veto Threat', capital: 2, text: 'Draw a red line. Your side stiffens and shutdown blame shifts to Congress.', tradeoff: 'Hill relations \u22123' },
  continuing_resolution: { label: 'Pass 3-Month Continuing Resolution', capital: 2, text: 'Keep the lights on at current funding for 3 months. Each extra CR is harder.', tradeoff: 'No new priorities funded' },
};
function negGain(g: GameState, id: NegotiationId): number {
  switch (id) { case 'bipartisan_compromise': return 10; case 'committee_concessions': return 7; case 'whip_caucus': return 5 + clamp((g.partyUnity - 50) / 6, 0, 4); case 'target_swing_senators': return 11; case 'executive_compromise': return 9; case 'bully_pulpit': return g.approval >= 45 ? 5 + clamp((g.approval - 45) * 0.4, 0, 5) : -4; case 'threaten_veto': return 6; default: return 0; }
}
/** What a negotiation move will do before you make it: the passage gain (halved on a second use, max two uses) and trade-offs. */
export function previewNegotiation(g: GameState, id: NegotiationId) {
  const f = b3(g).fiscal; const n = NEGOTIATIONS[id]; const uses = (f.negUses ?? {})[id] ?? 0; const cur = previewBudgetProposal(g, f.draft ?? f.levers).approvalProbability;
  if (id === 'continuing_resolution') { const odds = clamp(cur + 20 - f.crCount * 10, 5, 95); return { ...n, id, gain: 0, uses, newOdds: odds, current: cur, allowed: g.capital >= n.capital && g.office === 'president', reason: g.capital < n.capital ? 'Needs ' + n.capital + ' capital' : '' }; }
  const room = NEG_CAP - negotiationBonus(g); let gain = negGain(g, id) * (uses >= 1 ? 0.5 : 1); if (gain > 0) gain = Math.min(gain, room); gain = Math.round(gain);
  const allowed = g.capital >= n.capital && uses < 2 && g.office === 'president';
  return { ...n, id, gain, uses, current: cur, newOdds: clamp(cur + gain, 5, 95), allowed, reason: uses >= 2 ? 'Used twice already' : g.capital < n.capital ? 'Needs ' + n.capital + ' capital' : '' };
}
export function negotiate(g: GameState, id: NegotiationId): { ok: boolean; text: string } {
  const s = b3(g); const f = s.fiscal; const n = NEGOTIATIONS[id]; if (!n || g.office !== 'president') return { ok: false, text: 'Not available.' };
  const pv = previewNegotiation(g, id); if (!pv.allowed) return { ok: false, text: pv.reason || 'Not enough political capital.' }; g.capital -= n.capital;
  if (id === 'continuing_resolution') {
    const pb = previewBudgetProposal(g, f.levers); const odds = clamp(pb.approvalProbability + 20 - f.crCount * 10, 5, 95) / 100; const passed = next(g.rng) < odds;
    const hy = passed ? 218 + Math.floor(next(g.rng) * 40) : 200 + Math.floor(next(g.rng) * 17); const sy = passed ? (g.filibusterActive ? 60 : 51) + Math.floor(next(g.rng) * 12) : 45 + Math.floor(next(g.rng) * 10);
    if (passed) { f.crCount++; f.crUntilTurn = g.turn + 3; if (f.shutdownActive) endShutdown(g, 'Continuing resolution'); log(g, 'Congress passed a 3-month continuing resolution.'); return { ok: true, text: 'Continuing resolution passed (House ' + hy + '-' + (435 - hy) + '): funded for 3 months.' }; }
    return { ok: false, text: 'The continuing resolution failed (House ' + hy + '-' + (435 - hy) + ', Senate ' + sy + '-' + (100 - sy) + ').' };
  }
  const neg = (f.neg ??= {}); const uses = (f.negUses ??= {}); neg[id] = (neg[id] ?? 0) + pv.gain; uses[id] = (uses[id] ?? 0) + 1; const d = f.draft ?? { ...f.levers };
  switch (id) {
    case 'bipartisan_compromise': { const base = f.levers; for (const k of Object.keys(d) as (keyof FiscalLevers)[]) d[k] = d[k] + (base[k] - d[k]) * 0.35; f.draft = d; g.partyUnity = clamp(g.partyUnity - 3, 0, 100); noteDriver(g, 'partyUnity', 'Budget compromise', -3); break; }
    case 'committee_concessions': g.approval = clamp(g.approval - 0.5, 5, 95); g.congressRel = clamp(g.congressRel + 2, -50, 50); break;
    case 'whip_caucus': if (g.partyUnity < 50) g.partyUnity = clamp(g.partyUnity - 1, 0, 100); break;
    case 'target_swing_senators': g.budget.other += 20; g.integrity = clamp(g.integrity - 2, 0, 100); break;
    case 'executive_compromise': g.partyUnity = clamp(g.partyUnity - 2, 0, 100); g.approval = clamp(g.approval - 1, 5, 95); g.congressRel = clamp(g.congressRel + 3, -50, 50); break;
    case 'bully_pulpit': g.media = clamp(g.media + (pv.gain > 0 ? 2 : -2), -50, 50); break;
    case 'threaten_veto': g.congressRel = clamp(g.congressRel - 3, -50, 50); f.shutdownBlame = clamp(f.shutdownBlame - (g.approval > 50 ? 0.15 : -0.1), 0, 1); break;
  }
  return { ok: pv.gain > 0, text: n.label + (pv.gain > 0 ? ': passage odds +' + pv.gain + '%' : ': it backfired (' + pv.gain + '%)') };
}
export function isFunded(g: GameState) { const f = b3(g).fiscal; return f.approvedFy >= g.year + (g.month >= 10 ? 1 : 0) || f.crUntilTurn > g.turn; }
function startShutdown(g: GameState) {
  const f = b3(g).fiscal; if (f.shutdownActive) return; f.shutdownActive = true; f.shutdownMonths = 0; g.shutdown = true; g.stats.shutdowns++;
  f.shutdownBlame = clamp(0.5 + (f.mods.vetoThreat > 0 ? 0.15 : 0) - (g.approval - 45) / 100 - f.mods.publicPressure * 0.1, 0.1, 0.9);
  log(g, 'Funding lapsed: the federal government has shut down.'); addHeadline(g, 'crisis', 'SHUTDOWN: 800,000 federal workers furloughed as funding lapses.');
}
function endShutdown(g: GameState, why: string) { const f = b3(g).fiscal; f.shutdownActive = false; g.shutdown = false; log(g, why + ' ended the ' + f.shutdownMonths + '-month shutdown.'); }
function stepFiscal(g: GameState) {
  const s = b3(g); const f = s.fiscal; const h = hardness(g);
  if (!f.shutdownActive && g.month >= 10 && f.approvedFy < g.year + 1 && f.crUntilTurn <= g.turn) { startShutdown(g); f.failedVotes = 0; f.fatigue = Math.min(f.fatigue ?? 0, FAIL_FATIGUE); }
  if (f.shutdownActive) { f.shutdownMonths++; const hit = (0.6 + f.shutdownBlame) * h * Math.min(2, 0.7 + f.shutdownMonths * 0.3); g.approval = clamp(g.approval - hit, 5, 95); noteDriver(g, 'approval', 'Government shutdown', -hit);
    g.economy.shock -= 0.12; g.stability = clamp(g.stability - 1.2, 0, 100); g.cyber = clamp(g.cyber - 0.8, 0, 100); g.congressRel = clamp(g.congressRel - 1, -50, 50); noteDriver(g, 'gdpGrowth', 'Shutdown drag', -0.12);
    if (f.shutdownMonths >= 2 && f.shutdownMonths % 2 === 0) addHeadline(g, 'crisis', 'Month ' + f.shutdownMonths + ' of the shutdown: airports, parks and benefits offices strain.');
    if (f.shutdownMonths >= 4 && chance(g.rng, 0.35)) { f.crUntilTurn = g.turn + 3; f.crCount++; g.approval = clamp(g.approval - 2, 5, 95); endShutdown(g, 'A veto-proof clean CR forced by Congress'); } }
  if (f.fatigue) f.fatigue = Math.max(0, f.fatigue - 1);
  if (g.month === 1) { f.failedVotes = 0; f.mods = { opposition: f.mods.opposition * 0.5, swing: 0, party: f.mods.party * 0.5, publicPressure: 0, vetoThreat: 0 }; if (f.status === 'approved' && f.approvedFy < g.year + 1) f.status = 'idle'; }
}

/* ================================ National security ================================ */
const pillarTok = (s: string): Record<string, number> => { const o: Record<string, number> = {}; for (const t of s.split(/\s+/).filter(Boolean)) { const m = /^(cyber|intel|stability)([+-]\d+(?:\.\d+)?)$/.exec(t); if (m) o[m[1]] = (o[m[1]] ?? 0) + parseFloat(m[2]); } return o; };
export function pillarTargets(g: GameState): Record<'cyber' | 'intel' | 'stability', number> {
  const s = b3(g); const L = s.fiscal.levers; const mods = { cyber: 0, intel: 0, stability: 0 } as Record<string, number>;
  for (const id of s.legis.enacted) { const b = BILL_BY_ID[id]; if (b) for (const [k, v] of Object.entries(b.pillar)) mods[k] += v; }
  for (const eo of g.executiveOrders) if (eo.active) { const o = ORDER_BY_ID[eo.id]; if (o) for (const [k, v] of Object.entries(o.pillar)) mods[k] += v; }
  let intelPacts = 0, trade = 0, alliance = 0; for (const p of Object.values(s.security.pacts)) { if (p.includes('intel_pact')) intelPacts++; if (p.includes('trade_deal')) trade++; if (p.includes('defence_alliance')) alliance++; }
  const wars = s.security.wars.filter((w) => !w.ended); const rivalT = g.foreign.filter((f) => !f.ally).map((f) => s.security.tension[f.id] ?? 0); const avgT = rivalT.length ? rivalT.reduce((a, b) => a + b, 0) / rivalT.length : 30;
  const avgForeign = g.foreign.reduce((a, f) => a + f.stability, 0) / Math.max(1, g.foreign.length);
  return {
    cyber: clamp(48 + (L.cyberIntel - 90) / 90 * 25 + Math.min(20, mods.cyber) + intelPacts * 0.8 - (s.fiscal.shutdownActive ? 6 : 0) - wars.length * 4, 5, 98),
    intel: clamp(52 + (L.cyberIntel - 90) / 90 * 20 + (L.defence - 850) / 850 * 10 + Math.min(20, mods.intel) + Math.min(12, intelPacts * 3) + Object.keys(s.security.files).length * 0.5, 5, 98),
    stability: clamp(avgForeign * 0.45 + 28 + Math.min(20, mods.stability) + Math.min(10, trade * 1.5 + alliance * 1.5) - wars.reduce((a, w) => a + 4 + w.intensity / 15, 0) - Math.max(0, avgT - 40) * 0.25 + (s.security.arctic - 50) * 0.05, 5, 98),
  };
}
export type DiplomacyId = 'trade_deal' | 'intel_pact' | 'defence_alliance' | 'sanctions' | 'summit' | 'foreign_aid' | 'show_of_force';
export const DIPLOMACY: Record<DiplomacyId, { label: string; capital: number; minRelation: number; text: string }> = {
  trade_deal: { label: 'Trade Deal', capital: 2, minRelation: 15, text: 'Lowers barriers: growth and stability up, tension down.' },
  intel_pact: { label: 'Intelligence Sharing Pact', capital: 2, minRelation: 35, text: 'Pooled intelligence: Intel and Stability up.' },
  defence_alliance: { label: 'Defense Alliance', capital: 3, minRelation: 45, text: 'Mutual defense: stability and deterrence up; rivals of your ally grow tense.' },
  sanctions: { label: 'Economic Sanctions', capital: 1, minRelation: -100, text: 'Pressure a rival economy. Raises tension and trims trade.' },
  summit: { label: 'Diplomatic Summit', capital: 1, minRelation: -100, text: 'Talks lower tension and lift relations.' },
  foreign_aid: { label: 'Foreign Aid', capital: 1, minRelation: -20, text: 'Aid package: target stability and relations up, costs $8bn.' },
  show_of_force: { label: 'Naval Show of Force', capital: 1, minRelation: -100, text: 'Signals resolve: deterrence up, tension sharply up.' },
};
/** True when a stat meets a requirement as the player sees it (stats are shown rounded). */
export function meets(v: number, need: number, dp = 0) { const k = 10 ** dp; return Math.round(v * k) >= Math.round(need * k); }
/** Build 11: what each diplomatic action does for the United States, in plain numbers, shown on every action card. */
export function diplomacyEffects(g: GameState, id: DiplomacyId, targetId: string): { pros: string[]; cons: string[] } {
  const f = g.foreign.find((x) => x.id === targetId); if (!f) return { pros: [], cons: [] }; const bn = (v: number) => '$' + (Math.round(v * 10) / 10) + 'bn';
  const rivals = g.foreign.filter((r) => !r.ally && r.relation < -20 && r.id !== f.id).length;
  switch (id) {
    case 'trade_deal': return { pros: ['Trade +' + bn(f.tradeBn * 0.12) + ' a year', 'GDP growth +0.12 pts', 'Stability +2', 'Relations +6', 'Tension −8'], cons: ['Costs ' + DIPLOMACY[id].capital + ' Political Capital'] };
    case 'intel_pact': return { pros: ['Intel +4', 'Stability +2', 'Relations +4'], cons: ['Costs ' + DIPLOMACY[id].capital + ' Political Capital'] };
    case 'defence_alliance': return { pros: ['Deterrence +4', 'Stability +3', 'Relations +8', 'They fight beside you in a war'], cons: ['Costs ' + DIPLOMACY[id].capital + ' Political Capital', rivals ? 'Tension +4 with ' + rivals + ' hostile ' + (rivals === 1 ? 'nation' : 'nations') : 'Hostile nations grow tense'] };
    case 'sanctions': return f.sanctions ? { pros: ['Relations +8', 'Trade +10% (' + bn(f.tradeBn * 0.1) + ')', 'Tension −6'], cons: ['Hawks call it weak'] } : { pros: ['Their stability −4', 'Pressure without firing a shot'], cons: ['Our trade with them −20% (' + bn(f.tradeBn * 0.2) + ')', 'Inflation +0.05 pts', 'Relations −14', 'Tension +10'] };
    case 'summit': return { pros: ['Tension −12', 'Relations +7', 'Stability +1', 'Approval +0.5'], cons: ['Costs ' + DIPLOMACY[id].capital + ' Political Capital'] };
    case 'foreign_aid': return { pros: ['Relations +5', 'Tension −4', 'Their stability +6'], cons: ['Costs $8bn from the budget', 'Costs ' + DIPLOMACY[id].capital + ' Political Capital'] };
    case 'show_of_force': return { pros: ['Deterrence +3', 'Approval +0.5'], cons: ['Tension +14', 'Relations −6'] };
  }
}
export function previewDiplomacy(g: GameState, id: DiplomacyId, targetId: string) { const f = g.foreign.find((x) => x.id === targetId); const d = DIPLOMACY[id]; const has = (b3(g).security.pacts[targetId] ?? []).includes(id); return { allowed: !!f && meets(f.relation, d.minRelation) && g.capital >= d.capital && !has && g.office === 'president', reason: !f ? 'Unknown country' : has ? 'Already in force' : !meets(f.relation, d.minRelation) ? 'Relations too poor (need ' + d.minRelation + ')' : g.capital < d.capital ? 'Not enough capital' : '', ...d }; }
export function diplomaticLever(g: GameState, id: DiplomacyId, targetId: string): { ok: boolean; text: string } {
  const pv = previewDiplomacy(g, id, targetId); if (!pv.allowed) return { ok: false, text: pv.reason || 'Not available.' }; const s = b3(g); const f = g.foreign.find((x) => x.id === targetId)!; g.capital -= pv.capital;
  const T = s.security.tension; const pacts = (s.security.pacts[targetId] ??= []); const t = (v: number) => { T[targetId] = clamp((T[targetId] ?? 20) + v, 0, 100); };
  switch (id) {
    case 'trade_deal': pacts.push(id); f.tradeBn *= 1.12; f.relation = clamp(f.relation + 6, -100, 100); g.economy.shock += 0.12; g.stability = clamp(g.stability + 2, 0, 100); t(-8); noteDriver(g, 'gdpGrowth', 'Trade deal with ' + f.name, 0.12); noteDriver(g, 'stability', 'Trade deal with ' + f.name, 2); break;
    case 'intel_pact': pacts.push(id); g.intel = clamp(g.intel + 4, 0, 100); g.stability = clamp(g.stability + 2, 0, 100); f.relation = clamp(f.relation + 4, -100, 100); noteDriver(g, 'intel', 'Intel pact with ' + f.name, 4); break;
    case 'defence_alliance': pacts.push(id); f.ally = true; g.deterrence = clamp(g.deterrence + 4, 0, 100); g.stability = clamp(g.stability + 3, 0, 100); f.relation = clamp(f.relation + 8, -100, 100); for (const r of g.foreign) if (!r.ally && r.relation < -20) T[r.id] = clamp((T[r.id] ?? 30) + 4, 0, 100); break;
    case 'sanctions': f.sanctions = !f.sanctions; f.relation = clamp(f.relation + (f.sanctions ? -14 : 8), -100, 100); f.tradeBn *= f.sanctions ? 0.8 : 1.1; f.stability = clamp(f.stability - (f.sanctions ? 4 : 0), 0, 100); t(f.sanctions ? 10 : -6); if (f.sanctions) g.economy.inflation = clamp(g.economy.inflation + 0.05, -2, 15); break;
    case 'summit': f.relation = clamp(f.relation + 7, -100, 100); t(-12); g.stability = clamp(g.stability + 1, 0, 100); g.approval = clamp(g.approval + 0.5, 5, 95); break;
    case 'foreign_aid': f.stability = clamp(f.stability + 6, 0, 100); f.relation = clamp(f.relation + 5, -100, 100); g.budget.other += 8; t(-4); break;
    case 'show_of_force': g.deterrence = clamp(g.deterrence + 3, 0, 100); t(14); f.relation = clamp(f.relation - 6, -100, 100); g.approval = clamp(g.approval + 0.5, 5, 95); break;
  }
  log(g, pv.label + ': ' + f.name + '.'); return { ok: true, text: pv.label + ' with ' + f.name + ' done.' };
}
export type CovertId = 'spy_mission' | 'cyber_attack' | 'sabotage' | 'political_undermining';
export const COVERT: Record<CovertId, { label: string; intelReq: number; capital: number; detection: number; blowback: number; text: string }> = {
  spy_mission: { label: 'Spy Mission / Asset Recruitment', intelReq: 35, capital: 1, detection: 0.18, blowback: 8, text: 'Reveals military readiness, internal vulnerability and covert plots. Raises Intel.' },
  cyber_attack: { label: 'Cyber Attack', intelReq: 50, capital: 2, detection: 0.3, blowback: 14, text: 'Disrupts the rival economy and capability. Raises tension; risks cyber retaliation.' },
  sabotage: { label: 'Infrastructure / Supply Sabotage', intelReq: 60, capital: 3, detection: 0.4, blowback: 22, text: 'Degrades rival military and economic power. High escalation risk.' },
  political_undermining: { label: 'Political / Media Undermining', intelReq: 45, capital: 2, detection: 0.32, blowback: 16, text: 'Destabilizes the target government. Feeds the Greenland referendum path.' },
};
export function previewCovertOp(g: GameState, id: CovertId, targetId: string) {
  const op = COVERT[id]; const f = g.foreign.find((x) => x.id === targetId); const s = b3(g); if (!f || !op) return { ...COVERT.spy_mission, allowed: false, reason: 'Unknown target', success: 0, detection: 0 };
  const file = s.security.files[targetId]; const known = file && g.turn - file.turn < 24 ? 0.12 : 0;
  const success = clamp(0.45 + (g.intel - op.intelReq) / 80 + known - f.cyberThreat / 400 + (id === 'cyber_attack' ? (g.cyber - 50) / 150 : 0), 0.08, 0.95);
  const detection = clamp(op.detection * (1.2 - g.intel / 120) + f.cyberThreat / 600 - known * 0.5, 0.03, 0.9); const cd = (s.security.cooldowns[id + ':' + targetId] ?? -99) > g.turn;
  const reason = g.office !== 'president' ? 'Only the President can order covert action' : !meets(g.intel, op.intelReq) ? 'Needs Intel ' + op.intelReq + ' (you have ' + Math.round(g.intel) + ')' : g.capital < op.capital ? 'Not enough capital' : cd ? 'Assets still exposed: wait a few months' : f.ally && id !== 'spy_mission' && targetId !== 'denmark' ? 'Will not target a treaty ally' : '';
  return { ...op, allowed: !reason, reason, success: Math.round(success * 100), detection: Math.round(detection * 100) };
}
export function covertOp(g: GameState, id: CovertId, targetId: string): { ok: boolean; success: boolean; detected: boolean; text: string; revealed?: IntelFile } {
  const pv = previewCovertOp(g, id, targetId); if (!pv.allowed) return { ok: false, success: false, detected: false, text: pv.reason }; const s = b3(g); const f = g.foreign.find((x) => x.id === targetId)!; g.capital -= pv.capital;
  s.security.cooldowns[id + ':' + targetId] = g.turn + 2; const success = next(g.rng) < pv.success / 100; const detected = next(g.rng) < pv.detection / 100; const T = s.security.tension; const t = (v: number) => { T[targetId] = clamp((T[targetId] ?? 20) + v, 0, 100); };
  let text = ''; let revealed: IntelFile | undefined;
  if (success) switch (id) {
    case 'spy_mission': { revealed = { militaryReadiness: Math.round(clamp(f.military + (next(g.rng) - 0.5) * 10, 0, 100)), internalVulnerability: Math.round(100 - f.stability), covertPlots: plotsFor(f, g), turn: g.turn }; s.security.files[targetId] = revealed; g.intel = clamp(g.intel + 3, 0, 100); noteDriver(g, 'intel', 'Spy mission: ' + f.name, 3); text = 'Assets in place: intelligence file on ' + f.name + ' updated.'; break; }
    case 'cyber_attack': f.military = clamp(f.military - 3, 0, 100); f.tradeBn *= 0.97; f.cyberThreat = clamp(f.cyberThreat - 4, 0, 100); t(8); if (chance(g.rng, 0.35)) s.security.retaliation.push({ enemyId: targetId, turn: g.turn + 2 }); text = 'Cyber operation degraded ' + f.name + ' networks.'; break;
    case 'sabotage': f.military = clamp(f.military - 7, 0, 100); f.stability = clamp(f.stability - 4, 0, 100); t(14); text = 'Sabotage crippled key ' + f.name + ' supply lines.'; break;
    case 'political_undermining': f.stability = clamp(f.stability - 8, 0, 100); t(5); if (s.scenario?.id === 'greenland' && targetId === 'denmark') { s.scenario.flags.sentiment = clamp(Number(s.scenario.flags.sentiment) + 9, 0, 100); s.scenario.flags.nuukGov = clamp(Number(s.scenario.flags.nuukGov) - 12, 0, 100); } text = 'Influence campaign is shifting opinion in ' + f.name + '.'; break;
  } else text = 'The operation failed to achieve its objective.';
  if (detected) { f.relation = clamp(f.relation - pv.blowback, -100, 100); t(pv.blowback * 0.8); s.security.covertExposure = clamp(s.security.covertExposure + 15, 0, 100); g.scandal = clamp(g.scandal + 4, 0, 100); g.approval = clamp(g.approval - 1, 5, 95); for (const a of g.foreign) if (a.ally && a.id !== targetId) a.relation = clamp(a.relation - 2, -100, 100);
    if (s.scenario?.id === 'greenland' && targetId === 'denmark') { s.scenario.flags.exposure = clamp(Number(s.scenario.flags.exposure) + 25, 0, 100); s.scenario.flags.natoStrain = clamp(Number(s.scenario.flags.natoStrain) + 12, 0, 100); }
    text += ' The operation was exposed: ' + f.name + ' is furious.'; addHeadline(g, 'leak', 'EXPOSED: US covert operation against ' + f.name + ' revealed.'); }
  log(g, pv.label + ' vs ' + f.name + ': ' + (success ? 'success' : 'failure') + (detected ? ', exposed' : ''));
  return { ok: true, success, detected, text, revealed };
}
function plotsFor(f: ForeignActor, g: GameState): string[] { const t = b3(g).security.tension[f.id] ?? 0; const p: string[] = []; if (f.cyberThreat > 50) p.push('Pre-positioned malware in US utilities'); if (t > 55) p.push('Contingency mobilization plans'); if (f.stability < 50) p.push('Elite infighting in the leadership'); if (f.relation < -30) p.push('Disinformation campaign targeting US voters'); return p.length ? p : ['No active plots detected']; }
const THEATRE: Record<string, string> = { china: 'Taiwan Strait & South China Sea', russia: 'Baltic & Eastern Europe', nkorea: 'Korean Peninsula', mideast: 'Persian Gulf', denmark: 'North Atlantic' };
function warEligible(f: ForeignActor) { return !f.ally && f.military >= 40; }
function startWar(g: GameState, f: ForeignActor) {
  const s = b3(g); if (s.security.wars.some((w) => !w.ended && w.enemyId === f.id)) return; const w: War = { id: 'war-' + f.id + '-' + g.turn, enemyId: f.id, theatre: THEATRE[f.id] ?? f.name + ' theater', startTurn: g.turn, months: 0, intensity: 45, morale: 70, exhaustion: 0, casualties: 0, monthlyCasualties: 0, leverage: clamp(50 + (g.deterrence - f.military) * 0.4 + (g.intel - 50) * 0.2, 15, 85), coalition: clamp(30 + g.foreign.filter((x) => x.ally && x.relation > 50).length * 6, 0, 100), ceasefireTalks: 0, costBn: 0 };
  const sx = secX(g); if ((sx.exercises![f.id] ?? -99) >= g.turn - 12) w.coalition = clamp(w.coalition + 10, 0, 100); if (sx.troops![f.id]) w.leverage = clamp(w.leverage + 6, 0, 100); f.tradeBn = (sx.tradeBase![f.id] ?? f.tradeBn) * 0.05; for (const a of g.foreign) if (NONALIGNED.includes(a.id) && a.id !== f.id) a.relation = clamp(a.relation - 2, -100, 100);
  s.security.wars.push(w); g.economy.stockIndex *= 0.9; g.economy.energyPrice = clamp(g.economy.energyPrice + 18, 20, 200); g.approval = clamp(g.approval + 4, 5, 95); noteDriver(g, 'approval', 'Rally round the flag', 4);
  log(g, 'WAR: conflict with ' + f.name + ' has broken out in the ' + w.theatre + '.'); addHeadline(g, 'crisis', 'WAR: US forces engaged in the ' + w.theatre + '.');
}
function stepSecurity(g: GameState) {
  const s = b3(g); const T = s.security.tension; const tg = pillarTargets(g);
  g.cyber = clamp(g.cyber + (tg.cyber - g.cyber) * 0.06, 0, 100); g.intel = clamp(g.intel + (tg.intel - g.intel) * 0.06, 0, 100); g.stability = clamp(g.stability + (tg.stability - g.stability) * 0.06, 0, 100);
  for (const f of g.foreign) { const base = baseTension(f); T[f.id] = clamp((T[f.id] ?? base) + (base - (T[f.id] ?? base)) * 0.04 + (next(g.rng) - 0.5) * 2, 0, 100);
    if (warEligible(f) && !s.security.wars.some((w) => !w.ended && w.enemyId === f.id)) { const t = T[f.id]; if (t >= 96 || (t >= 90 && chance(g.rng, 0.5))) startWar(g, f); } }
  for (const r of s.security.retaliation.filter((x) => x.turn <= g.turn)) { const def = g.cyber / 100; if (!chance(g.rng, def * 0.7)) { g.cyber = clamp(g.cyber - 6, 0, 100); g.economy.shock -= 0.1; noteDriver(g, 'cyber', 'Cyber retaliation', -6); addHeadline(g, 'crisis', 'Cyber retaliation hits US banks and pipelines.'); } }
  s.security.retaliation = s.security.retaliation.filter((x) => x.turn > g.turn); s.security.covertExposure *= 0.95; stepRelations(g); rivalProvocation(g);
  let warCost = 0;
  for (const w of s.security.wars.filter((x) => !x.ended)) { const f = g.foreign.find((x) => x.id === w.enemyId)!; w.months++;
    w.monthlyCasualties = Math.round(w.intensity * (f.military / 100) * 30 * (1.2 - w.leverage / 120)); w.casualties += w.monthlyCasualties; w.exhaustion = clamp(w.exhaustion + 2 + w.intensity / 25 + w.monthlyCasualties / 400, 0, 100);
    w.leverage = clamp(w.leverage + (g.deterrence - f.military) * 0.03 + (w.coalition - 50) * 0.02 + (g.intel - 55) * 0.02 - (w.exhaustion - 40) * 0.02, 0, 100); w.leverage = clamp(w.leverage - (f.military / 100) * (w.intensity / 50) * TUNE.enemyPressure * (f.military / Math.max(40, g.deterrence)) - (AXIS.includes(f.id) ? TUNE.backers * (w.intensity / 50) : TUNE.backers / 3) - Math.max(0, w.months - 6) * TUNE.attrition, 0, 100); w.costBn = 80 + w.intensity * 3; warCost += w.costBn;
    g.economy.inflation = clamp(g.economy.inflation + 0.025 * w.intensity / 50, -2, 15); g.economy.shock -= 0.04 * w.intensity / 50; f.military = clamp(f.military - w.intensity * 0.02, 0, 100);
    const ap = w.months <= 3 ? 0.4 : -(w.exhaustion / 40); g.approval = clamp(g.approval + ap, 5, 95); noteDriver(g, 'approval', w.months <= 3 ? 'Rally round the flag' : 'War weariness', ap);
    if (chance(g.rng, 0.15)) { g.cyber = clamp(g.cyber - 3, 0, 100); } T[f.id] = clamp(Math.max(T[f.id], 80), 0, 100);
    if (TUNE.debug) console.log('WAR', w.enemyId, 'm', w.months, 'lev', w.leverage.toFixed(1), 'exh', w.exhaustion.toFixed(1), 'int', w.intensity.toFixed(1), 'coal', w.coalition.toFixed(0), 'det', g.deterrence.toFixed(0));
    if (w.leverage >= 88 && chance(g.rng, 0.3)) endWar(g, w, 'victory');
    else if (w.leverage <= TUNE.defeatLeverage && w.months >= 3 && chance(g.rng, 0.35)) endWar(g, w, 'defeat');
    else if (w.exhaustion >= 85 && g.approval < 40 && w.months >= 6 && chance(g.rng, 0.2)) { addHeadline(g, 'crisis', 'CONGRESS CUTS OFF WAR FUNDING under the War Powers Resolution.'); endWar(g, w, w.leverage >= 45 ? 'concessions' : 'withdrawal'); }
    else if (w.exhaustion >= 90 && w.leverage < 45 && chance(g.rng, 0.25)) endWar(g, w, 'defeat');
    else if (w.exhaustion >= 100 && chance(g.rng, 0.3)) endWar(g, w, w.leverage >= 65 ? 'stalemate' : w.leverage >= 40 ? 'concessions' : 'defeat'); }
  const sw = s as B3State & { warOther?: number }; g.budget.other += warCost - (sw.warOther ?? 0); sw.warOther = warCost;
}
export type WarOutcome = 'victory' | 'favorable' | 'stalemate' | 'concessions' | 'withdrawal' | 'defeat';
function endWar(g: GameState, w: War, outcome: WarOutcome) {
  const s = b3(g); w.ended = true; w.outcome = outcome; const f = g.foreign.find((x) => x.id === w.enemyId)!; s.security.tension[f.id] = outcome === 'defeat' ? 65 : outcome === 'withdrawal' || outcome === 'concessions' ? 58 : 45; const sx = secX(g); f.tradeBn = Math.max(f.tradeBn, (sx.tradeBase![f.id] ?? 0) * 0.5);
  const A = { victory: [6, 6, 8], favorable: [4, 4, 5], stalemate: [0, 1, 0], concessions: [-3, -2, -4], withdrawal: [-6, -8, -12], defeat: [-12, -12, -20] }[outcome];
  g.approval = clamp(g.approval + A[0], 5, 95); g.stability = clamp(g.stability + A[1], 0, 100); g.deterrence = clamp(g.deterrence + A[2], 0, 100); f.relation = clamp(f.relation + (outcome === 'withdrawal' ? 10 : 15), -100, 100);
  if (outcome === 'withdrawal') for (const a of g.foreign) if (a.ally) a.relation = clamp(a.relation - 10, -100, 100);
  if (outcome === 'defeat') { sx.defeats = (sx.defeats ?? 0) + 1; for (const a of g.foreign) { if (a.ally) a.relation = clamp(a.relation - 12, -100, 100); else if (a.id !== f.id && AXIS.includes(a.id)) s.security.tension[a.id] = clamp((s.security.tension[a.id] ?? 30) + 6, 0, 100); } g.economy.stockIndex *= 0.9; g.scandal = clamp(g.scandal + 6, 0, 100); g.partyUnity = clamp(g.partyUnity - 8, 0, 100); g.capital = Math.max(0, g.capital - 3); noteDriver(g, 'approval', 'Lost the war', -12); addHeadline(g, 'crisis', 'DEFEAT: US forces forced to accept ' + f.name + '’s terms in the ' + w.theatre + '.'); }
  log(g, 'The war with ' + f.name + ' is over: ' + outcome + '.'); if (outcome !== 'defeat') addHeadline(g, outcome === 'victory' || outcome === 'favorable' ? 'windfall' : 'crisis', 'PEACE: war with ' + f.name + ' ends in ' + outcome + '.'); if (outcome === 'victory' || outcome === 'favorable') recordPeak(g, 'war_won');
}
export const WAR_LEVERS: Record<WarLeverId, { label: string; capital: number; text: string }> = {
  precision_strikes: { label: 'Precision Cyber/Drone Strikes', capital: 1, text: 'Low-casualty strikes: leverage up, intensity up a little. Needs Cyber & Intel.' },
  surge_deployment: { label: 'Surge Deployment', capital: 2, text: 'Big leverage gain; costlier, bloodier, faster war weariness.' },
  rally_coalition: { label: 'Rally Allied Coalition', capital: 2, text: 'Bring allies in: coalition and leverage up.' },
  backchannel_talks: { label: 'Backchannel Ceasefire Talks', capital: 1, text: 'Quiet talks: intensity down, ceasefire progress up.' },
  negotiate_peace: { label: 'Negotiate Peace Treaty', capital: 2, text: 'Terms depend on leverage, intel, coalition and ceasefire progress.' },
  unilateral_withdrawal: { label: 'Unilateral Withdrawal', capital: 0, text: 'Ends it now. Allies and deterrence suffer.' },
};
export function peaceOutlook(g: GameState, w: War) { const score = w.leverage * 0.5 + g.intel * 0.15 + w.coalition * 0.15 + w.ceasefireTalks * 0.2; const accept = clamp((score - 25) / 50 + (w.exhaustion > 60 ? 0.1 : 0), 0.05, 0.95); const terms = score >= 70 ? 'favorable' : score >= 50 ? 'stalemate' : 'concessions'; return { acceptance: Math.round(accept * 100), terms }; }
export function warLever(g: GameState, warId: string, id: WarLeverId): { ok: boolean; text: string } {
  const s = b3(g); const w = s.security.wars.find((x) => x.id === warId && !x.ended); const L = WAR_LEVERS[id]; if (!w || !L) return { ok: false, text: 'No such active war.' }; if (g.capital < L.capital) return { ok: false, text: 'Not enough capital.' }; g.capital -= L.capital;
  switch (id) {
    case 'precision_strikes': { const q = (g.cyber + g.intel) / 200; w.leverage = clamp(w.leverage + 4 + q * 8, 0, 100); w.intensity = clamp(w.intensity + 4, 0, 100); return { ok: true, text: 'Strikes hit command and logistics targets.' }; }
    case 'surge_deployment': w.leverage = clamp(w.leverage + 12, 0, 100); w.intensity = clamp(w.intensity + 15, 0, 100); w.exhaustion = clamp(w.exhaustion + 6, 0, 100); g.budget.other += 40; return { ok: true, text: 'Additional brigades and carrier groups surge to the theater.' };
    case 'rally_coalition': { const allies = g.foreign.filter((a) => a.ally && a.relation > 40).length; w.coalition = clamp(w.coalition + 5 + allies * 3, 0, 100); w.leverage = clamp(w.leverage + allies, 0, 100); return { ok: true, text: allies + ' allies commit forces and funding.' }; }
    case 'backchannel_talks': w.intensity = clamp(w.intensity - 10, 5, 100); w.ceasefireTalks = clamp(w.ceasefireTalks + 12 + g.intel / 8, 0, 100); return { ok: true, text: 'Envoys open a quiet channel.' };
    case 'negotiate_peace': { const p = peaceOutlook(g, w); if (next(g.rng) < p.acceptance / 100) { endWar(g, w, p.terms as 'favorable' | 'stalemate' | 'concessions'); return { ok: true, text: 'Peace treaty signed on ' + p.terms + ' terms.' }; } w.ceasefireTalks = clamp(w.ceasefireTalks + 8, 0, 100); return { ok: false, text: 'Talks collapsed, but channels remain open.' }; }
    case 'unilateral_withdrawal': endWar(g, w, 'withdrawal'); return { ok: true, text: 'US forces withdraw.' };
  }
}
export function activeWars(g: GameState) { return b3(g).security.wars.filter((w) => !w.ended); }

/* ================================ Build 10: show of force, relations fallout, brink events ================================ */
export type ForceId = 'naval_patrol' | 'air_patrols' | 'troop_deployment' | 'joint_exercises' | 'missile_test' | 'cyber_warning' | 'targeted_sanctions' | 'arm_partners' | 'stand_down';
export interface ForceDef { label: string; capital: number; costBn: number; cooldown: number; incident: number; pros: string; cons: string }
export const FORCE_POSTURE: Record<ForceId, ForceDef> = {
  naval_patrol: { label: 'Carrier Group Patrol', capital: 1, costBn: 2, cooldown: 2, incident: 0.08, pros: 'Deterrence +3, approval +0.5', cons: 'Tension +12, relations \u22125' },
  air_patrols: { label: 'Bomber & Air Patrols', capital: 1, costBn: 1, cooldown: 2, incident: 0.15, pros: 'Deterrence +2, cheap and fast', cons: 'Tension +8, relations \u22124; intercepts can go wrong' },
  troop_deployment: { label: 'Forward Troop Deployment', capital: 2, costBn: 15, cooldown: 3, incident: 0.05, pros: 'Deterrence +6; nearby allies +4; leverage if war comes', cons: 'Tension +14, relations \u22128, $15bn a year while deployed, approval \u22120.5' },
  joint_exercises: { label: 'Joint Exercises with Allies', capital: 2, costBn: 3, cooldown: 3, incident: 0.04, pros: 'Deterrence +3, every ally +2, bigger coalition if war comes', cons: 'Tension +7, relations \u22123; needs a treaty ally' },
  missile_test: { label: 'Missile Defense Test', capital: 1, costBn: 2, cooldown: 4, incident: 0, pros: 'Deterrence +4', cons: 'Tension +10, relations \u22125; Europe and neutral nations object; stability \u22121' },
  cyber_warning: { label: 'Cyber Warning Shot', capital: 1, costBn: 0, cooldown: 3, incident: 0.3, pros: 'Their cyber threat \u22124; no troops at risk', cons: 'Tension +6; 30% chance they hit back at US networks. Needs Cyber 50' },
  targeted_sanctions: { label: 'Sanctions on Leaders & Elites', capital: 1, costBn: 0, cooldown: 6, incident: 0, pros: 'Their stability \u22123 without hurting US trade', cons: 'Relations \u22126, tension +5' },
  arm_partners: { label: 'Arm Regional Partners', capital: 2, costBn: 10, cooldown: 6, incident: 0, pros: 'Deterrence +2; frontline partners +5', cons: 'Tension +9, relations \u22126, $10bn' },
  stand_down: { label: 'Stand Down Forces', capital: 1, costBn: 0, cooldown: 3, incident: 0, pros: 'Tension \u221210, relations +4; brings troops home', cons: 'Deterrence \u22123, approval \u22120.5; hawks call it weakness' },
};
const PARTNERS: Record<string, string[]> = { china: ['japan', 'skorea', 'india'], russia: ['eu', 'uk', 'denmark'], nkorea: ['skorea', 'japan'], mideast: ['uk', 'eu'], india: ['japan'], mexico: ['canada'] };
const AXIS = ['china', 'russia', 'nkorea'];
const NONALIGNED = ['india', 'mideast', 'africa', 'latam', 'mexico'];
type SecX = B3State['security'] & { tradeBase?: Record<string, number>; relTier?: Record<string, number>; troops?: Record<string, number>; exercises?: Record<string, number>; defeats?: number };
export function secX(g: GameState): SecX { const s = b3(g).security as SecX; s.tradeBase ??= {}; if (!s.relTier) { s.relTier = {}; for (const f of g.foreign) s.relTier[f.id] = f.relation <= -70 ? 2 : f.relation <= -40 ? 1 : 0; } s.troops ??= {}; s.exercises ??= {}; for (const f of g.foreign) if (s.tradeBase[f.id] === undefined) s.tradeBase[f.id] = Math.max(f.tradeBn, 0); return s; }
/** 0 = normal, 1 = hostile (relations at or below \u221240), 2 = ties cut (\u221270 or below). */
export function relationTier(g: GameState, id: string) { return secX(g).relTier![id] ?? 0; }
export const TIER_LABEL = ['Normal', 'Hostile', 'Ties cut'];
export function relationFallout(g: GameState, id: string): string { const t = relationTier(g, id); return t === 2 ? 'Ties cut: embassy closed, trade embargo, tension spikes. Allies and neutral nations are uneasy.' : t === 1 ? 'Hostile: trade is shrinking and tension rises each month. Below \u221270 they cut ties.' : 'Below \u221240 relations turn hostile: trade shrinks and tension rises toward war.'; }
export function previewForce(g: GameState, id: ForceId, targetId: string) {
  const d = FORCE_POSTURE[id]; const f = g.foreign.find((x) => x.id === targetId); const s = secX(g); const cd = (s.cooldowns['force:' + id + ':' + targetId] ?? -99) > g.turn; const atWar = activeWars(g).some((w) => w.enemyId === targetId);
  const T = s.tension[targetId] ?? 0; const incident = Math.round(Math.min(0.6, d.incident * (T >= 75 ? 2 : 1)) * 100);
  const reason = !f ? 'Unknown country' : g.office !== 'president' ? 'Only the President commands the military' : f.ally ? 'Not against a treaty ally' : atWar && id !== 'stand_down' ? 'Already at war: use the War Room' : g.capital < d.capital ? 'Not enough capital' : cd ? 'Forces still repositioning' : id === 'joint_exercises' && !g.foreign.some((a) => a.ally && a.relation > 40) ? 'Needs a treaty ally' : id === 'cyber_warning' && !meets(g.cyber, 50) ? 'Needs Cyber 50 (you have ' + Math.round(g.cyber) + ')' : id === 'troop_deployment' && s.troops![targetId] ? 'Troops already deployed' : id === 'stand_down' && T < 25 && !s.troops![targetId] ? 'Nothing to stand down' : '';
  return { ...d, id, allowed: !reason, reason, incidentRisk: incident, tension: Math.round(T) };
}
export function forceAction(g: GameState, id: ForceId, targetId: string): { ok: boolean; text: string; incident?: boolean } {
  const pv = previewForce(g, id, targetId); if (!pv.allowed) return { ok: false, text: pv.reason }; const s = secX(g); const f = g.foreign.find((x) => x.id === targetId)!; g.capital -= pv.capital; s.cooldowns['force:' + id + ':' + targetId] = g.turn + pv.cooldown;
  const T = s.tension; const t = (v: number) => { T[targetId] = clamp((T[targetId] ?? 20) + v, 0, 100); }; const rel = (v: number, who = f) => { who.relation = clamp(who.relation + v, -100, 100); }; const det = (v: number) => { g.deterrence = clamp(g.deterrence + v, 0, 100); };
  if (pv.costBn && id !== 'troop_deployment') { g.economy.debt += pv.costBn / 1000; }
  let text = '';
  switch (id) {
    case 'naval_patrol': det(3); t(12); rel(-5); g.approval = clamp(g.approval + 0.5, 5, 95); text = 'A carrier strike group sails near ' + f.name + '.'; break;
    case 'air_patrols': det(2); t(8); rel(-4); text = 'Bombers and fighters fly patrols along ' + f.name + '\u2019s airspace.'; break;
    case 'troop_deployment': det(6); t(14); rel(-8); s.troops![targetId] = g.turn; g.budget.other += 15; g.approval = clamp(g.approval - 0.5, 5, 95); for (const pid of PARTNERS[targetId] ?? []) { const p = g.foreign.find((x) => x.id === pid); if (p) rel(4, p); } text = 'US troops deploy to the front line facing ' + f.name + '.'; break;
    case 'joint_exercises': det(3); t(7); rel(-3); s.exercises![targetId] = g.turn; for (const a of g.foreign) if (a.ally) rel(2, a); text = 'Allied forces drill together, a clear message to ' + f.name + '.'; break;
    case 'missile_test': det(4); t(10 + (f.nuclear ? 4 : 0)); rel(-5); g.stability = clamp(g.stability - 1, 0, 100); for (const x of g.foreign) if (x.id === 'eu' || (NONALIGNED.includes(x.id) && x.id !== targetId)) rel(x.id === 'eu' ? -2 : -1, x); text = 'A successful missile-defense test, aimed squarely at ' + f.name + '.'; break;
    case 'cyber_warning': f.cyberThreat = clamp(f.cyberThreat - 4, 0, 100); t(6); rel(-3); if (chance(g.rng, 0.3)) s.retaliation.push({ enemyId: targetId, turn: g.turn + 1 }); text = 'US Cyber Command briefly takes down ' + f.name + ' state networks as a warning.'; break;
    case 'targeted_sanctions': f.stability = clamp(f.stability - 3, 0, 100); rel(-6); t(5); text = 'Asset freezes and travel bans hit ' + f.name + '\u2019s leaders.'; break;
    case 'arm_partners': det(2); t(9); rel(-6); for (const pid of PARTNERS[targetId] ?? g.foreign.filter((a) => a.ally).map((a) => a.id).slice(0, 2)) { const p = g.foreign.find((x) => x.id === pid); if (p) rel(5, p); } text = 'Weapons packages go to ' + f.name + '\u2019s neighbors.'; break;
    case 'stand_down': t(-10); det(-3); rel(4); g.approval = clamp(g.approval - 0.5, 5, 95); if (s.troops![targetId]) { delete s.troops![targetId]; g.budget.other -= 15; } text = 'US forces near ' + f.name + ' stand down.'; break;
  }
  let incident = false; if (pv.incidentRisk && next(g.rng) < pv.incidentRisk / 100) { incident = true; t(8); rel(-4); addHeadline(g, 'crisis', 'INCIDENT: a ' + (id === 'cyber_warning' ? 'cyber counterstrike' : 'near-collision') + ' with ' + f.name + ' forces raises fears of war.'); text += ' It went wrong: an incident with ' + f.name + ' forces pushed tension higher.'; }
  log(g, pv.label + ' vs ' + f.name + (incident ? ' (incident)' : '') + '.'); return { ok: true, text, incident };
}
function setTier(g: GameState, f: ForeignActor, tier: number) {
  const s = secX(g); const old = s.relTier![f.id] ?? 0; if (old === tier) return; s.relTier![f.id] = tier; const base = s.tradeBase![f.id] ?? f.tradeBn; const e = g.economy;
  if (tier > old) { s.tension[f.id] = clamp((s.tension[f.id] ?? 30) + (tier === 2 ? 12 : 8), 0, 100);
    if (tier === 1) { e.shock -= base / 4000; e.stockIndex *= 1 - base / 40000; noteDriver(g, 'gdpGrowth', 'Hostile relations with ' + f.name, -base / 4000); addHeadline(g, 'crisis', 'Relations with ' + f.name + ' turn hostile; trade is drying up.'); }
    if (tier === 2) { e.shock -= base / 2000; e.stockIndex *= 1 - base / 12000; e.inflation = clamp(e.inflation + base / 5000, -2, 15); if (f.id === 'russia' || f.id === 'mideast') e.energyPrice = clamp(e.energyPrice + 8, 20, 200); g.approval = clamp(g.approval - TUNE.tierApproval, 5, 95); noteDriver(g, 'approval', f.name + ' cuts ties', -TUNE.tierApproval);
      for (const a of g.foreign) { if (a.id === f.id) continue; if (a.ally && (s.tradeBase![a.id] ?? 0) > 100 && f.id !== 'nkorea') a.relation = clamp(a.relation - 3, -100, 100); if (AXIS.includes(f.id) && AXIS.includes(a.id)) { a.relation = clamp(a.relation - 4, -100, 100); s.tension[a.id] = clamp((s.tension[a.id] ?? 30) + 4, 0, 100); } if (NONALIGNED.includes(a.id)) a.relation = clamp(a.relation - 2, -100, 100); }
      addHeadline(g, 'crisis', f.name.toUpperCase() + ' CUTS TIES: embassy closed, trade embargo declared. Markets slide.'); log(g, f.name + ' cut diplomatic ties.'); }
  } else addHeadline(g, 'windfall', tier === 0 ? 'Relations with ' + f.name + ' are back to normal.' : f.name + ' restores diplomatic ties; the embargo eases.');
}
function stepRelations(g: GameState) {
  const s = secX(g); const wars = activeWars(g);
  for (const f of g.foreign) { const base = s.tradeBase![f.id] ?? f.tradeBn; const atWar = wars.some((w) => w.enemyId === f.id); const tier = relationTier(g, f.id);
    const want = f.relation <= -70 ? 2 : f.relation <= -40 ? 1 : 0; const nt = want > tier ? want : (tier === 2 && f.relation > -60) ? 1 : (tier === 1 && f.relation > -30) ? 0 : tier; setTier(g, f, nt);
    const floor = atWar ? 0.05 : nt === 2 ? 0.1 : nt === 1 ? 0.5 : 1; if (f.tradeBn > base * floor) f.tradeBn = Math.max(base * floor, f.tradeBn * (nt ? 0.97 : 1)); else if (nt === 0 && !atWar && f.tradeBn < base) f.tradeBn = Math.min(base, f.tradeBn * 1.03 + 0.5);
    if (f.ally && f.relation < 0 && f.id !== 'denmark') { f.ally = false; const p = s.pacts[f.id]; if (p) s.pacts[f.id] = p.filter((x) => x !== 'defence_alliance'); g.deterrence = clamp(g.deterrence - 4, 0, 100); addHeadline(g, 'crisis', f.name + ' walks away from its alliance with the United States.'); log(g, f.name + ' left the alliance.'); }
    if (!f.ally && !atWar && warEligibleX(f) && (s.tension[f.id] ?? 0) >= 80 && (s.cooldowns['brink:' + f.id] ?? -99) <= g.turn && ['china', 'russia', 'nkorea', 'mideast'].includes(f.id) && !g.inbox.some((x) => x.eventId === 'pv-brink-' + f.id)) { s.cooldowns['brink:' + f.id] = g.turn + 12; g.inbox.push({ eventId: 'pv-brink-' + f.id, arrivedTurn: g.turn }); addHeadline(g, 'crisis', 'ON THE BRINK: the Joint Chiefs warn of imminent war with ' + f.name + '.'); }
  }
}
const PROVOCATIONS: Record<string, string[]> = { china: ['fp-jets-buzz', 'fp-strait-collision', 'fp-balloon', 'fp-journalist', 'fp-spy-ring', 'fp-border-clash'], russia: ['fp-baltic-buildup', 'fp-pipeline-hack', 'fp-sub-sighting', 'fp-grain-blockade', 'fp-arms-race'], nkorea: ['fp-nk-missile', 'fp-ally-troops'], mideast: ['fp-gulf-drone', 'fp-embassy-protest', 'fp-hostage-video'] };
/** Rivals under strain provoke: tense relations bring flashpoint events, which can lead to the brink and to war. */
function rivalProvocation(g: GameState) {
  const s = b3(g); if (g.inbox.length >= 4) return;
  for (const id of Object.keys(PROVOCATIONS)) { const T = s.security.tension[id] ?? 0; if (T < 62 || activeWars(g).some((w) => w.enemyId === id)) continue; if (!chance(g.rng, (0.04 + (T - 62) / 400) * TUNE.provocation)) continue;
    const pool = PROVOCATIONS[id].filter((e) => (g.turn - (g.seen[e] ?? -99)) > 12 && !g.inbox.some((x) => x.eventId === e)); if (!pool.length) continue; const e = pool[Math.floor(next(g.rng) * pool.length)]; g.inbox.push({ eventId: e, arrivedTurn: g.turn }); g.seen[e] = g.turn; return; }
}
function warEligibleX(f: ForeignActor) { return !f.ally && f.military >= 40; }
export function warCount(g: GameState) { return { active: activeWars(g).length, fought: b3(g).security.wars.length, defeats: secX(g).defeats ?? 0 }; }


/* ================================ Bills & Orders ================================ */
export type PipelineStage = 'drafting' | 'committee' | 'house_floor' | 'senate_floor' | 'presidents_desk' | 'signed' | 'vetoed' | 'failed';
export interface ImpactLine { metric: string; direction: 'up' | 'down'; size: 'small' | 'moderate' | 'large'; text: string; good: boolean }
export interface CatalogBill { id: string; title: string; category: PolicyCategory; secondaryTags: PolicyCategory[]; position: number; costBn: number; revenueBn: number; effects: Effect[]; pillar: Record<string, number>; summary: string; approvalIssues: string[]; likelyReactions: string[]; projectedImpacts: ImpactLine[]; basePassageOdds: number; politicalCapitalCost: number; reconciliation: boolean }
export interface CatalogOrder { id: string; title: string; category: PolicyCategory; secondaryTags: PolicyCategory[]; position: number; effects: Effect[]; pillar: Record<string, number>; strength: number; summary: string; approvalIssues: string[]; projectedImpacts: ImpactLine[]; judicialChallengeRisk: number; overreachCost: number; capitalCost: number }
const NICE: Record<string, [string, boolean]> = { approval: ['approval', true], funds: ['campaign funds', true], capital: ['political capital', true], gdpGrowth: ['growth', true], inflation: ['inflation', false], unemployment: ['unemployment', false], deficitBn: ['the deficit', false], consumerConf: ['consumer confidence', true], businessConf: ['business confidence', true], stockIndex: ['stocks', true], energyPrice: ['energy prices', false], stability: ['stability', true], cyber: ['cyber readiness', true], intel: ['intelligence', true], partyUnity: ['party unity', true], integrity: ['integrity', true], scandal: ['scandal', false], media: ['media standing', true], congressRel: ['Congress relations', true], housingAfford: ['housing affordability', true], manufacturing: ['manufacturing', true] };
function impactsOf(effects: Effect[], pillar: Record<string, number>, cost: number, revenue: number): ImpactLine[] {
  const out: ImpactLine[] = []; const net = revenue - cost;
  if (Math.abs(net) >= 1) out.push({ metric: 'deficit', direction: net > 0 ? 'down' : 'up', size: Math.abs(net) > 80 ? 'large' : Math.abs(net) > 25 ? 'moderate' : 'small', text: net > 0 ? 'Likely to raise funds (~$' + Math.round(net) + 'bn/yr)' : 'Adds ~$' + Math.round(-net) + 'bn/yr to the deficit', good: net > 0 });
  for (const e of effects) { if (e.rel) { out.push({ metric: 'rel.' + e.rel, direction: e.v > 0 ? 'up' : 'down', size: Math.abs(e.v) > 6 ? 'large' : 'moderate', text: (e.v > 0 ? 'Warms' : 'Strains') + ' relations with ' + e.rel, good: e.v > 0 }); continue; } if (e.faction) { out.push({ metric: 'faction.' + e.faction, direction: e.v > 0 ? 'up' : 'down', size: 'small', text: (e.v > 0 ? 'Pleases ' : 'Angers ') + e.faction, good: e.v > 0 }); continue; }
    const n = NICE[e.s ?? '']; if (!n) continue; const up = e.v > 0; const big = Math.abs(e.v) >= (e.s === 'gdpGrowth' || e.s === 'inflation' || e.s === 'unemployment' ? 0.15 : e.s === 'stockIndex' ? 60 : 4); const med = Math.abs(e.v) >= (e.s === 'gdpGrowth' || e.s === 'inflation' || e.s === 'unemployment' ? 0.07 : e.s === 'stockIndex' ? 30 : 2);
    out.push({ metric: e.s!, direction: up ? 'up' : 'down', size: big ? 'large' : med ? 'moderate' : 'small', text: 'Likely to ' + (up ? 'raise ' : 'lower ') + n[0], good: up === n[1] }); }
  for (const [k, v] of Object.entries(pillar)) out.push({ metric: k + '.lasting', direction: v > 0 ? 'up' : 'down', size: 'moderate', text: 'Lasting ' + (v > 0 ? 'boost' : 'drag') + ' to ' + NICE[k][0], good: v > 0 });
  return out;
}
export const BILLS3: CatalogBill[] = BILL_ROWS.map(([id, title, category, secondaryTags, position, costBn, revenueBn, eff, pil, summary, iss]) => {
  const effects = tok(eff, id); const pillar = pillarTok(pil); const size = Math.abs(costBn) + Math.abs(revenueBn);
  const reactions = [(position < -0.2 ? 'Progressives: champion it' : position > 0.2 ? 'Conservatives: champion it' : 'Moderates: open to it'), (position < -0.3 ? 'Opposition: fierce resistance' : position > 0.3 ? 'Opposition: fierce resistance' : 'Opposition: could be won over'), ...(effects.some((e) => e.s === 'businessConf' && e.v < 0) ? ['Business lobby: opposes'] : effects.some((e) => e.s === 'businessConf' && e.v > 0) ? ['Business lobby: supports'] : [])];
  return { id, title, category, secondaryTags, position, costBn, revenueBn, effects, pillar, summary, approvalIssues: iss.split(';').filter(Boolean), likelyReactions: reactions, projectedImpacts: impactsOf(effects, pillar, costBn, revenueBn), basePassageOdds: Math.round(clamp(0.75 - Math.abs(position) * 0.6, 0.15, 0.8) * 100), politicalCapitalCost: size > 100 ? 4 : size > 30 ? 3 : 2, reconciliation: category === 'economy' && (costBn !== 0 || revenueBn !== 0) && Math.abs(position) > 0.2 };
});
export const ORDERS3: CatalogOrder[] = ORDER_ROWS.map(([id, title, category, secondaryTags, position, eff, pil, strength, summary, iss]) => { const effects = tok(eff, id); const pillar = pillarTok(pil); return { id, title, category, secondaryTags, position, effects, pillar, strength, summary, approvalIssues: iss.split(';').filter(Boolean), projectedImpacts: impactsOf(effects, pillar, 0, 0), judicialChallengeRisk: Math.round(clamp(0.3 + Math.abs(position) * 0.5, 0.05, 0.9) * (1.3 - strength) * 100), overreachCost: Math.round(Math.abs(position) * 4 + (1 - strength) * 4), capitalCost: Math.abs(position) > 0.45 ? 2 : 1 }; });
export const BILL_BY_ID: Record<string, CatalogBill> = Object.fromEntries(BILLS3.map((b) => [b.id, b])); export const ORDER_BY_ID: Record<string, CatalogOrder> = Object.fromEntries(ORDERS3.map((o) => [o.id, o]));
export function billsByCategory(c: PolicyCategory) { return BILLS3.filter((b) => b.category === c); } export function ordersByCategory(c: PolicyCategory) { return ORDERS3.filter((o) => o.category === c); }
const ACTIVE: Bill['stage'][] = ['drafted', 'committee', 'house', 'senate', 'desk'];
export function activePlayerBills(g: GameState) { return g.bills.filter((b) => b.sponsor === 'player' && b.templateId && BILL_BY_ID[b.templateId] && ACTIVE.includes(b.stage)); }
/** Build 4: hard docket cap. Congress debates at most 4 of your bills at once; 3 is the sweet spot and the 4th slot strains leadership. */
export const DOCKET_CAP = 4; export const DOCKET_SWEET_SPOT = 3;
export function docket(g: GameState) { const n = activePlayerBills(g).length; return { active: n, cap: DOCKET_CAP, full: n >= DOCKET_CAP, open: Math.max(0, DOCKET_CAP - n) }; }
export function overloadPenalty(g: GameState, extraIncoming = 0) { const n = activePlayerBills(g).length + extraIncoming; const extra = Math.max(0, n - DOCKET_SWEET_SPOT); return { activeBills: n, extra, passagePenalty: extra * 0.06, capitalPenalty: extra, unityPenalty: extra * 2 }; }
export function withdrawBill(g: GameState, billId: string): { ok: boolean; text: string } { const b = activePlayerBills(g).find((x) => x.id === billId); if (!b || b.stage === 'desk') return { ok: false, text: 'That bill cannot be withdrawn now.' }; b.stage = 'failed'; b.history.push('Withdrawn by the White House'); g.congressRel = clamp(g.congressRel - 1, -50, 50); log(g, 'Withdrew: ' + b.title); return { ok: true, text: 'Withdrawn: ' + b.title + '. A docket slot is open.' }; }
export function pipelineStage(b: Bill): PipelineStage { return ({ drafted: 'drafting', committee: 'committee', house: 'house_floor', senate: 'senate_floor', desk: 'presidents_desk', law: 'signed', overridden: 'signed', vetoed: 'vetoed', failed: 'failed' } as const)[b.stage]; }
export const PIPELINE: PipelineStage[] = ['drafting', 'committee', 'house_floor', 'senate_floor', 'presidents_desk', 'signed'];
export function pipelineProgress(b: Bill) { const st = pipelineStage(b); const i = PIPELINE.indexOf(st); return { stage: st, progress: i < 0 ? 1 : i / (PIPELINE.length - 1), houseVote: b.houseVote ?? null, senateVote: b.senateVote ?? null, cloture: b.cloture ?? null }; }
function billMod(g: GameState, b: Bill) { return (l: Legislator) => (b.lobbying[l.id] ?? 0) * 0.6 + b.amendments * 0.1; }
export function inspectBill(g: GameState, id: string) {
  const t = BILL_BY_ID[id]; if (!t) return null; const ov = overloadPenalty(g, 1); const fake = { lobbying: {}, amendments: 0 } as unknown as Bill;
  const h = chamberOutlook(g, 'house', t.position, billMod(g, fake)); const s = chamberOutlook(g, 'senate', t.position, billMod(g, fake), t.reconciliation || !g.filibusterActive ? 51 : 60);
  const odds = clamp(h.passProb * s.passProb - ov.passagePenalty, 0.01, 0.99); const already = g.bills.some((b) => b.templateId === id && ACTIVE.includes(b.stage));
  const enacted = b3(g).legis.enacted.includes(id); const cost = t.politicalCapitalCost + ov.capitalPenalty; const dk = docket(g);
  return { ...t, liveOdds: Math.round(odds * 100), house: h, senate: s, overload: ov, capitalCost: cost, docket: dk, canIntroduce: g.office === 'president' && !already && !enacted && !dk.full && g.capital >= cost, blocker: already ? 'Already moving through Congress' : enacted ? 'Already law' : dk.full ? 'Docket Full (' + dk.active + '/' + DOCKET_CAP + ')' : g.capital < cost ? 'Needs ' + cost + ' political capital' : g.office !== 'president' ? 'Only the President can send bills to Congress here' : null, overloadWarning: ov.extra > 0 && !dk.full ? 'Filling the 4th docket slot strains Congress: −' + Math.round(ov.passagePenalty * 100) + '% passage on all your bills, +' + ov.capitalPenalty + ' capital, −' + ov.unityPenalty + ' party unity.' : null };
}
export function introduceBill(g: GameState, id: string): { ok: boolean; text: string; bill?: Bill } {
  const ins = inspectBill(g, id); if (!ins) return { ok: false, text: 'Unknown bill.' }; if (!ins.canIntroduce) return { ok: false, text: ins.blocker ?? 'Cannot introduce.' }; const t = BILL_BY_ID[id]; const ov = ins.overload;
  g.capital -= ins.capitalCost; const b: Bill = { id: 'bill-' + g.turn + '-' + g.bills.length + '-' + Math.floor(next(g.rng) * 900 + 100), title: t.title, issue: 'spending', position: t.position, costBn: t.costBn, revenueBn: t.revenueBn, reconciliation: t.reconciliation, sponsor: 'player', stage: 'drafted', amendments: 0, lobbying: {}, history: ['Introduced'], effects: t.effects, introducedTurn: g.turn, templateId: id };
  g.bills.push(b); if (ov.extra > 0) { g.partyUnity = clamp(g.partyUnity - ov.unityPenalty, 0, 100); g.congressRel = clamp(g.congressRel - ov.extra * 2, -50, 50); b3(g).legis.overloadEvents++; noteDriver(g, 'partyUnity', 'Agenda overload', -ov.unityPenalty); log(g, 'Congressional leaders complain your agenda is overloaded.'); }
  log(g, 'Introduced: ' + t.title); return { ok: true, text: 'Introduced: ' + t.title + (ov.extra ? ' (agenda overload penalty applied)' : ''), bill: b };
}
/** Moves catalog bills one stage per month with the live vote model (overload penalty applies to every floor vote). */
function stepCatalogBills(g: GameState) {
  const pen = overloadPenalty(g).passagePenalty;
  for (const b of activePlayerBills(g)) { const t = BILL_BY_ID[b.templateId!];
    if (b.stage === 'drafted') { b.stage = 'committee'; b.history.push('Referred to committee'); continue; }
    if (b.stage === 'committee') { b.stage = 'house'; b.history.push('Cleared committee'); continue; }
    if (b.stage === 'house') { const v = drawVote(g, chamberOutlook(g, 'house', t.position, billMod(g, b)), pen); b.houseVote = [v.yes, v.no]; b.stage = v.passed ? 'senate' : 'failed'; b.history.push('House ' + v.yes + '-' + v.no); log(g, t.title + ' House vote ' + v.yes + '-' + v.no + (v.passed ? ' (passed)' : ' (failed)')); if (!v.passed) g.stats.billsFailed++; continue; }
    if (b.stage === 'senate') { const v = drawVote(g, chamberOutlook(g, 'senate', t.position, billMod(g, b), t.reconciliation || !g.filibusterActive ? 51 : 60), pen); b.senateVote = [v.yes, v.no]; b.stage = v.passed ? 'desk' : 'failed'; (b as Bill & { deskTurn?: number }).deskTurn = g.turn; b.history.push('Senate ' + v.yes + '-' + v.no); log(g, t.title + ' Senate vote ' + v.yes + '-' + v.no + (v.passed ? ' (passed)' : ' (failed)')); if (!v.passed) g.stats.billsFailed++; continue; }
  }
  const s = b3(g); for (const b of g.bills) if (b.templateId && BILL_BY_ID[b.templateId] && (b.stage === 'law' || b.stage === 'overridden') && !s.legis.applied.includes(b.id)) { s.legis.applied.push(b.id); if (!s.legis.enacted.includes(b.templateId)) s.legis.enacted.push(b.templateId); const t = BILL_BY_ID[b.templateId]; for (const e of t.effects) { const m = statToMetric(e.s); if (m) noteDriver(g, m, t.title, e.v); } if (b.sponsor === 'player') { recordPeak(g, 'landmark_bill'); g.capital = clamp(g.capital + 2, 0, 40); onLawEnacted?.(g, t); } }
}
/** Build 4 hook: election groups and momentum react when one of your bills becomes law. */
export let onLawEnacted: ((g: GameState, t: CatalogBill) => void) | null = null; export function setLawHook(f: (g: GameState, t: CatalogBill) => void) { onLawEnacted = f; }
export function recentOrderCount(g: GameState, months = 6) { return b3(g).orders.signedTurns.filter((t) => g.turn - t < months).length; }
export function inspectOrder(g: GameState, id: string) {
  const o = ORDER_BY_ID[id]; if (!o) return null; const n = recentOrderCount(g) + 1; const extra = Math.max(0, n - 3); const active = g.executiveOrders.some((e) => e.id === id && e.active);
  const risk = clamp(o.judicialChallengeRisk + extra * 8, 0, 95); const cost = o.capitalCost;
  return { ...o, liveJudicialRisk: Math.round(risk), fatigueExtra: extra, fatigueWarning: extra > 0 ? 'Executive overreach: ' + n + ' orders in 6 months. +' + extra * 8 + '% injunction risk, Congress relations -' + extra * 2 + ', approval -' + (extra * 0.5).toFixed(1) : null, canSign: g.office === 'president' && !active && g.capital >= cost, blocker: active ? 'Already in force' : g.capital < cost ? 'Needs ' + cost + ' capital' : g.office !== 'president' ? 'President only' : null };
}
export function signOrder(g: GameState, id: string): { ok: boolean; text: string } {
  const ins = inspectOrder(g, id); if (!ins) return { ok: false, text: 'Unknown order.' }; if (!ins.canSign) return { ok: false, text: ins.blocker ?? 'Cannot sign.' }; const s = b3(g);
  g.capital -= ins.capitalCost; g.executiveOrders.push({ id, title: ins.title, position: ins.position, turn: g.turn, active: true }); g.stats.eos++; fx(g, ins.effects, ins.title); s.orders.signedTurns.push(g.turn); if (s.orders.signedTurns.length > 30) s.orders.signedTurns.shift();
  if (ins.fatigueExtra > 0) { s.orders.fatigue++; g.congressRel = clamp(g.congressRel - ins.fatigueExtra * 2, -50, 50); g.approval = clamp(g.approval - ins.fatigueExtra * 0.5, 5, 95); noteDriver(g, 'approval', 'Executive overreach', -ins.fatigueExtra * 0.5); }
  if (next(g.rng) < ins.liveJudicialRisk / 100) g.cases.push({ id: 'case-' + id + '-' + g.turn, subject: ins.title, position: ins.position, strength: clamp(ins.strength - ins.fatigueExtra * 0.08, 0.05, 1), filedTurn: g.turn, resolveTurn: g.turn + 3 + Math.floor(next(g.rng) * 4), kind: 'eo', refId: id });
  reactToMeasure(g, ins.title, categoryIssue(ins.category), ins.position, 0.6, 'order'); log(g, 'Executive order signed: ' + ins.title); recordLegacyDecision(g, { kind: 'order', title: ins.title, choice: '', weight: 4 }); return { ok: true, text: 'Signed: ' + ins.title };
}
export function revokeOrder(g: GameState, id: string) { const eo = g.executiveOrders.find((e) => e.id === id && e.active); if (!eo) return false; eo.active = false; reactToMeasure(g, 'Revoked: ' + eo.title, categoryIssue(ORDER_BY_ID[id]?.category ?? 'society'), eo.position, -0.3, 'order'); log(g, 'Revoked executive order: ' + eo.title); return true; }

/* ================================ Approval & political operations ================================ */
export type GroupId = 'swingStates' | 'base' | 'independents' | 'business' | 'youth' | 'seniors';
export const GROUP_LABEL: Record<GroupId, string> = { swingStates: 'Swing States', base: 'Party Base', independents: 'Independents', business: 'Business', youth: 'Youth', seniors: 'Seniors' };
export function approvalBreakdown(g: GameState): Record<'overall' | GroupId, number> {
  const o = b3(g).ops.groups; const co = (id: string) => g.coalitions.find((c) => c.id === id)?.support ?? 50; const a = g.approval;
  return { overall: a, swingStates: clamp(a - 2 + (o.swingStates ?? 0), 2, 98), base: clamp(a + 22 + (g.partyUnity - 65) * 0.3 + (o.base ?? 0), 2, 98), independents: clamp(a - 5 + (o.independents ?? 0), 2, 98), business: clamp(a + (g.economy.businessConf - 100) * 0.5 + (o.business ?? 0), 2, 98), youth: clamp(a * 0.7 + co('young') * 0.3 - 3 + (o.youth ?? 0), 2, 98), seniors: clamp(a * 0.7 + co('seniors') * 0.3 + (o.seniors ?? 0), 2, 98) };
}
export type OpsSection = 'visits' | 'business' | 'lobby' | 'party' | 'events' | 'press';
export interface OpsAction { id: string; section: OpsSection; label: string; capital: number; funds: number; cooldown: number; text: string; effects: string; groups: Partial<Record<GroupId, number>>; risk: number; riskEffects: string }
const A = (id: string, section: OpsSection, label: string, capital: number, funds: number, cooldown: number, text: string, effects: string, groups: Partial<Record<GroupId, number>>, risk = 0, riskEffects = ''): OpsAction => ({ id, section, label, capital, funds, cooldown, text, effects, groups, risk, riskEffects });
export const OPS_ACTIONS: OpsAction[] = [
  A('swing_rally', 'visits', 'Swing-State Rally', 1, 1, 2, 'Pack an arena in a battleground.', 'approval+1 partyUnity+1', { swingStates: 4, base: 2 }, 0.1, 'approval-1 media-2'),
  A('town_hall', 'visits', 'Factory & Town Hall Tour', 1, 0.5, 2, 'Take questions from workers.', 'approval+1', { independents: 3, swingStates: 2 }, 0.15, 'approval-1'),
  A('disaster_visit', 'visits', 'Disaster Relief Visit', 1, 0, 3, 'Comfort a stricken community.', 'approval+1.5 stability+1', { independents: 2, seniors: 2 }, 0.05, 'approval-2'),
  A('tech_hub', 'visits', 'Tech Hub Visit', 1, 0.5, 3, 'Showcase innovation and jobs.', 'businessConf+2', { youth: 4, business: 2 }),
  A('ceo_roundtable', 'business', 'CEO Roundtable', 1, 0, 2, 'Hear out the Fortune 100.', 'businessConf+3 stockIndex+40', { business: 5, base: -1 }),
  A('small_biz_summit', 'business', 'Small Business Summit', 1, 0, 2, 'Main Street gets the spotlight.', 'businessConf+2 approval+0.5', { business: 3, independents: 1 }),
  A('business_council', 'business', 'Business Council Dinner', 1, 0, 3, 'Court executives over dinner and open checkbooks.', 'funds+3 businessConf+1', { business: 2, independents: -1 }, 0.1, 'scandal+2'),
  A('dereg_signal', 'business', 'Deregulation Signal', 1, 0, 3, 'Tell agencies to ease off.', 'businessConf+4 integrity-1', { business: 5, youth: -2 }, 0.1, 'scandal+3'),
  A('wall_st_reassure', 'business', 'Wall Street Reassurance', 1, 0, 3, 'Calm the markets.', 'stockIndex+80 businessConf+2', { business: 3, base: -1 }),
  A('lobby_energy', 'lobby', 'Energy Lobby', 1, 0, 3, 'Align with oil, gas and utilities.', 'energyPrice-1 funds+1 fac.activists-2', { business: 2, youth: -2 }, 0.1, 'scandal+2'),
  A('lobby_tech', 'lobby', 'Tech Lobby', 1, 0, 3, 'Align with big tech.', 'funds+1.5 cyber+1', { business: 2, independents: -1 }, 0.1, 'scandal+2'),
  A('lobby_defense', 'lobby', 'Defense Lobby', 1, 0, 3, 'Align with defense contractors.', 'funds+1 stability+1', { base: 1 }, 0.1, 'scandal+2'),
  A('lobby_unions', 'lobby', 'Labor Unions', 1, 0, 3, 'Stand with organized labor.', 'fac.labor+4 businessConf-1', { swingStates: 2, business: -2 }),
  A('lobby_health', 'lobby', 'Healthcare Lobby', 1, 0, 3, 'Deal with hospitals and insurers.', 'funds+1', { seniors: 2 }, 0.1, 'scandal+2'),
  A('lobby_agri', 'lobby', 'Agriculture Lobby', 1, 0, 3, 'Stand with farmers.', 'fac.populists+2', { swingStates: 2, seniors: 1 }),
  A('caucus_whip', 'party', 'Caucus Whip Session', 1, 0, 2, 'Lay down the law with your members.', 'partyUnity+3 congressRel+1', { base: 1 }),
  A('primary_endorse', 'party', 'Primary Endorsements', 1, 1, 4, 'Back loyal members in their primaries.', 'partyUnity+4', { base: 2, independents: -1 }),
  A('donor_gala', 'party', 'Donor Gala', 0, 0, 3, 'Black-tie fundraising.', 'funds+4 partyUnity+1', { base: 1, independents: -1 }, 0.1, 'scandal+3'),
  A('bipartisan_breakfast', 'party', 'Bipartisan Leadership Breakfast', 0, 0.5, 3, 'Coffee with leaders from both parties builds goodwill you can spend.', 'capital+2 congressRel+2', { independents: 1 }),
  A('unity_compromise', 'party', 'Unity Compromise', 2, 0, 4, 'Give each faction a win.', 'partyUnity+6', { base: 2 }),
  A('state_dinner', 'events', 'State Dinner', 1, 1, 4, 'Host a foreign leader.', 'stability+1 media+2', { independents: 1, seniors: 1 }),
  A('rose_garden', 'events', 'Rose Garden Ceremony', 0, 0.5, 2, 'Celebrate a win in the sun and bank the momentum.', 'approval+1 media+1 capital+1', { independents: 1 }),
  A('congress_picnic', 'events', 'Congressional Picnic', 0, 1, 4, 'Host members and their families on the South Lawn.', 'capital+3 congressRel+3 partyUnity+1', { base: 1 }),
  A('medal_freedom', 'events', 'Medal of Freedom', 1, 0, 6, 'Honor American heroes.', 'approval+1.5 integrity+1', { seniors: 2, independents: 1 }),
  A('national_address', 'events', 'National Address', 2, 0, 4, 'Speak to the nation from the Oval Office.', 'approval+2 media+2', { independents: 3, swingStates: 2 }, 0.15, 'approval-2'),
  A('press_briefing', 'press', 'Press Briefing', 0, 0, 1, 'Face the briefing room (opens the full Q&A).', 'media+1', {}, 0.15, 'media-2'),
  A('exclusive_interview', 'press', 'Exclusive Interview', 1, 0, 3, 'Sit down with a top anchor.', 'approval+1 media+3', { independents: 2, youth: 1 }, 0.2, 'approval-1.5 media-3'),
  A('crisis_spin', 'press', 'Crisis Spin', 1, 0, 2, 'Reframe bad news.', 'scandal-5 media+1 integrity-1', {}, 0.2, 'scandal+4'),
];
export function previewOpsAction(g: GameState, id: string) { const a = OPS_ACTIONS.find((x) => x.id === id); if (!a) return null; const cd = b3(g).ops.cooldowns[id] ?? -99; const ready = cd <= g.turn; return { ...a, impacts: impactsOf(tok(a.effects, a.id), {}, 0, 0), ready, readyInMonths: ready ? 0 : cd - g.turn, allowed: ready && g.capital >= a.capital && meets(g.funds, a.funds, 1) && g.office === 'president', riskPercent: Math.round(a.risk * 100) }; }
export function performOpsAction(g: GameState, id: string): { ok: boolean; text: string; backfired?: boolean } {
  const pv = previewOpsAction(g, id); if (!pv) return { ok: false, text: 'Unknown action.' }; if (!pv.allowed) return { ok: false, text: !pv.ready ? 'Available again in ' + pv.readyInMonths + ' months.' : 'Not enough capital or funds.' }; const s = b3(g);
  g.capital -= pv.capital; g.funds = Math.max(0, g.funds - (pv.funds)); s.ops.cooldowns[id] = g.turn + pv.cooldown; const back = pv.risk > 0 && next(g.rng) < pv.risk * (g.scandal > 40 ? 1.5 : 1);
  if (back) { fx(g, tok(pv.riskEffects, id), pv.label + ' backfired'); log(g, pv.label + ' backfired.'); return { ok: true, backfired: true, text: pv.label + ' backfired.' }; }
  fx(g, tok(pv.effects, id), pv.label); for (const [k, v] of Object.entries(pv.groups)) s.ops.groups[k] = clamp((s.ops.groups[k] ?? 0) + (v ?? 0), -25, 25); if (pv.section === 'lobby') s.ops.lobbies[id] = (s.ops.lobbies[id] ?? 0) + 1;
  log(g, pv.label + '.'); return { ok: true, text: pv.label + ' went well.' };
}

/* ================================ Scenario packs ================================ */
/** Build 10 balance knobs (tuned with scripts/balance-v10.ts). */
export const TUNE = { enemyPressure: 1.7, defeatLeverage: 25, provocation: 1, tierApproval: 1.5, debtDeficitPen: 2, backers: 1.3, attrition: 0.08, debug: false };
export type ScenarioPackId = 'greenland' | 'debt_crisis' | 'pacific_flashpoint';
export const SCENARIO_PRODUCTS: Record<ScenarioPackId, string> = { greenland: 'com.modernlifestudio.presidentsim.scenario.greenland', debt_crisis: 'com.modernlifestudio.presidentsim.scenario.debtcrisis', pacific_flashpoint: 'com.modernlifestudio.presidentsim.scenario.pacificflashpoint' };
export const SCENARIO_BUNDLE_PRODUCT = 'com.modernlifestudio.presidentsim.scenarios.bundle';
export const SCENARIO_PACKS: Record<ScenarioPackId, { title: string; subtitle: string; price: string; blurb: string; productId: string }> = {
  greenland: { title: 'Operation Arctic Dawn', subtitle: 'The Greenland Acquisition', price: '\u00a30.99 / $0.99', productId: SCENARIO_PRODUCTS.greenland, blurb: 'Buy Greenland outright from Denmark, or shift Greenlandic opinion covertly and win an independence-and-association referendum. Arctic security and rare earths, at a price.' },
  debt_crisis: { title: 'Dollar on the Brink', subtitle: 'Sovereign Debt Shock', price: '\u00a30.99 / $0.99', productId: SCENARIO_PRODUCTS.debt_crisis, blurb: 'A failed Treasury auction, 7% inflation and a looming shutdown. Defend the dollar without breaking the Fed or the country.' },
  pacific_flashpoint: { title: 'Red Horizon', subtitle: 'Pacific Flashpoint', price: '\u00a30.99 / $0.99', productId: SCENARIO_PRODUCTS.pacific_flashpoint, blurb: 'A blockade in the Pacific chokes chip supplies. Hold the coalition together and choose deterrence or war.' },
};
export interface ScenarioRun { id: ScenarioPackId; startTurn: number; stage: number; flags: Record<string, number | string | boolean>; completed: boolean; outcome: string | null; objectives: string[] }
export interface ScenarioAction { id: string; label: string; text: string; capital: number; available: boolean; reason: string; odds?: number }
export function startScenarioPack(g: GameState, id: ScenarioPackId) {
  const s = b3(g); const e = g.economy;
  if (id === 'greenland') { s.scenario = { id, startTurn: g.turn, stage: 0, completed: false, outcome: null, flags: { path: 'none', sentiment: 24, nuukGov: 70, talks: 0, natoStrain: 10, exposure: 0, referendumTurn: -1, offerBn: 0, mineralsBoost: false }, objectives: ['Bring Greenland under US sovereignty or free association', 'Keep NATO strain below 70', 'Avoid exposure of covert operations'] }; s.security.arctic = 45; }
  if (id === 'debt_crisis') { Object.assign(e, { inflation: 7.3, expectedInflation: 5.8, fedRate: 6.5, treasury10y: 7.4, debtToGdp: 128, debt: e.gdp * 1.28, creditRating: 'AA-', consumerConf: 72, businessConf: 78, deficit: 2600 }); s.fiscal.approvedFy = g.year; if (g.month < 7) g.month = 7; s.scenario = { id, startTurn: g.turn, stage: 0, completed: false, outcome: null, flags: { confidence: 42, auctionStress: 70, fedIndependence: 80, goodMonths: 0 }, objectives: ['Restore reserve-currency confidence above 70', 'Bring inflation under 5.5% and the deficit under $3T', 'Avoid default and a credit downgrade below A'] }; addHeadline(g, 'crisis', 'TREASURY AUCTION FAILS: yields spike as buyers balk.'); }
  if (id === 'pacific_flashpoint') { s.security.tension.china = 80; const c = g.foreign.find((f) => f.id === 'china'); if (c) c.relation = -60; e.shock -= 0.4; e.manufacturing = 44; e.inflation += 1.2; s.scenario = { id, startTurn: g.turn, stage: 0, completed: false, outcome: null, flags: { blockade: true, cohesion: 55, chipShock: 70, blockadeMonths: 0 }, objectives: ['Lift the blockade', 'Keep allied cohesion above 60', 'Restore chip supply'] }; addHeadline(g, 'crisis', 'BLOCKADE: shipping halted around a key Pacific chipmaking hub.'); }
  log(g, 'Scenario started: ' + SCENARIO_PACKS[id].title + '.'); return s.scenario!;
}
function senateTreatyOdds(g: GameState) { return chamberOutlook(g, 'senate', partyCentre(g.settings.party) * 0.2 + 0.15, () => 0.3, 67).passProb; }
export function scenarioActions(g: GameState): ScenarioAction[] {
  const s = b3(g); const sc = s.scenario; if (!sc || sc.completed) return []; const F = sc.flags; const cap = g.capital; const mk = (id: string, label: string, text: string, capital: number, ok: boolean, reason = '', odds?: number): ScenarioAction => ({ id, label, text, capital, available: ok && cap >= capital, reason: !ok ? reason : cap < capital ? 'Not enough capital' : '', odds });
  const den = g.foreign.find((f) => f.id === 'denmark');
  if (sc.id === 'greenland') return [
    mk('gl_open_talks', 'Open Talks with Copenhagen & Nuuk', 'Formal purchase talks. Talks progress up, NATO strain up a little. Two rejected offers end talks for good.', 2, F.path !== 'referendum' && (den?.relation ?? 0) > -10 && Number(F.rejections ?? 0) < 2, Number(F.rejections ?? 0) >= 2 ? 'Denmark ended purchase talks' : 'Denmark refuses to talk'),
    mk('gl_offer_700', 'Offer $700bn', 'Sovereign purchase offer. Needs Danish and Greenlandic consent and a 67-vote Senate treaty.', 3, Number(F.talks) >= 50 && F.path !== 'referendum' && Number(F.rejections ?? 0) < 2, 'Talks not far enough (50 needed)', offerOdds(g, 700)),
    mk('gl_offer_1200', 'Offer $1.2T', 'A historic offer. Much likelier to be accepted.', 3, Number(F.talks) >= 50 && F.path !== 'referendum' && Number(F.rejections ?? 0) < 2, 'Talks not far enough (50 needed)', offerOdds(g, 1200)),
    mk('gl_investment_pledge', 'Arctic Investment Pledge', '$50bn for Greenlandic ports, schools and clinics. Sentiment up.', 1, true),
    mk('gl_influence', 'Covert Influence Campaign', 'Runs a Political Undermining op on Denmark/Greenland: sentiment up, Nuuk government weakens. Risk of exposure.', 2, previewCovertOp(g, 'political_undermining', 'denmark').allowed, previewCovertOp(g, 'political_undermining', 'denmark').reason),
    mk('gl_call_referendum', 'Back an Independence & US Association Referendum', 'Needs sentiment 40+ and a weakened Nuuk government (below 55). Vote in 3 months.', 3, Number(F.sentiment) >= 40 && Number(F.nuukGov) < 55 && Number(F.referendumTurn) < 0, 'Needs sentiment 40+ and Nuuk government below 55'),
    mk('gl_nato_reassure', 'NATO Reassurance Tour', 'Recovery diplomacy: NATO strain down, EU and Denmark relations up.', 2, true),
  ];
  if (sc.id === 'debt_crisis') return [
    mk('dc_reassure', 'Treasury Market Reassurance', 'Joint statement with the Treasury Secretary. Auction stress down.', 1, true),
    mk('dc_respect_fed', 'Publicly Back Fed Independence', 'Credibility up; inflation expectations fall, but rates stay high.', 1, true),
    mk('dc_pressure_fed', 'Pressure the Fed to Cut', 'Short-term relief, long-term credibility damage.', 1, true),
    mk('dc_austerity', 'Emergency Austerity Package', 'Cuts $200bn: confidence up, growth and approval down.', 3, true),
    mk('dc_stimulus', 'Targeted Stimulus', '$150bn for jobs: growth up, confidence down.', 2, true),
    mk('dc_swap_lines', 'Allied Central Bank Swap Lines', 'Allies backstop dollar liquidity. Needs good allied relations.', 2, g.foreign.filter((f) => f.ally && f.relation > 50).length >= 3, 'Needs 3 close allies'),
  ];
  return [
    mk('pf_convoy', 'Allied Convoy Escort', 'Escort shipping through the blockade: chip shock down, tension up.', 2, true),
    mk('pf_chip_airlift', 'Emergency Chip Airlift', 'Airlift critical chips: shock down, $30bn.', 1, true),
    mk('pf_rally_allies', 'Rally Indo-Pacific Allies', 'Cohesion up; Japan, South Korea, India relations up.', 2, true),
    mk('pf_cyber', 'Covert Cyber Operation vs Blockade Command', 'Runs a Cyber Attack on China.', 2, previewCovertOp(g, 'cyber_attack', 'china').allowed, previewCovertOp(g, 'cyber_attack', 'china').reason),
    mk('pf_backchannel', 'Backchannel to Beijing', 'Tension down; hawks call it weakness.', 1, true),
    mk('pf_onshore', 'Onshore Chip Emergency Act', 'Long-term fix: chip shock falls steadily; $60bn.', 3, true),
  ];
}
function offerOdds(g: GameState, bn: number) { const F = b3(g).scenario?.flags ?? {}; const den = g.foreign.find((f) => f.id === 'denmark')?.relation ?? 0; return Math.round(clamp((bn - 600) / 2600 + Number(F.talks ?? 0) / 400 + Number(F.sentiment ?? 0) / 200 + den / 400 - Number(F.exposure ?? 0) / 150, 0.02, 0.75) * senateTreatyOdds(g) * 100); }
function acquireGreenland(g: GameState, via: 'purchase' | 'referendum', costBn: number) {
  const s = b3(g); const sc = s.scenario!; const e = g.economy; e.debt += costBn / 1000; e.debtToGdp = e.debt / e.gdp * 100; e.inflation = clamp(e.inflation + 0.4, -2, 15); e.expectedInflation = clamp(e.expectedInflation + 0.2, 0, 10);
  s.security.arctic = clamp(s.security.arctic + 18, 0, 100); g.stability = clamp(g.stability + 4, 0, 100); g.deterrence = clamp(g.deterrence + 4, 0, 100); sc.flags.mineralsBoost = true; noteDriver(g, 'debt', 'Greenland acquisition', costBn / 1000);
  for (const [id, v] of [['denmark', via === 'referendum' ? -35 : -15], ['eu', via === 'referendum' ? -22 : -8], ['uk', -5], ['russia', -10], ['china', -6]] as const) { const f = g.foreign.find((x) => x.id === id); if (f) f.relation = clamp(f.relation + v, -100, 100); }
  sc.flags.natoStrain = clamp(Number(sc.flags.natoStrain) + (via === 'referendum' ? 25 : 10), 0, 100); sc.completed = true; sc.outcome = via === 'purchase' ? 'Greenland purchased' : 'Greenland joins via referendum';
  g.approval = clamp(g.approval + 3, 5, 95); log(g, sc.outcome + ' ($' + costBn + 'bn).'); addHeadline(g, 'windfall', 'HISTORIC: ' + sc.outcome.toUpperCase() + '.'); recordPeak(g, 'scenario_complete');
}
export function performScenarioAction(g: GameState, id: string): { ok: boolean; text: string } {
  const s = b3(g); const sc = s.scenario; if (!sc || sc.completed) return { ok: false, text: 'No active scenario.' }; const a = scenarioActions(g).find((x) => x.id === id); if (!a) return { ok: false, text: 'Unknown action.' }; if (!a.available) return { ok: false, text: a.reason }; const F = sc.flags; const e = g.economy;
  if (id === 'gl_influence') { const r = covertOp(g, 'political_undermining', 'denmark'); F.path = 'referendum'; return { ok: r.ok, text: r.text }; }
  if (id === 'pf_cyber') { const r = covertOp(g, 'cyber_attack', 'china'); if (r.success) F.chipShock = clamp(Number(F.chipShock) - 8, 0, 100); return { ok: r.ok, text: r.text }; }
  g.capital -= a.capital; const den = g.foreign.find((f) => f.id === 'denmark');
  switch (id) {
    case 'gl_open_talks': F.path = 'purchase'; F.talks = clamp(Number(F.talks) + 14, 0, 100); F.natoStrain = clamp(Number(F.natoStrain) + 4, 0, 100); if (den) den.relation = clamp(den.relation - 2, -100, 100); return { ok: true, text: 'Talks advance (progress ' + F.talks + ').' };
    case 'gl_offer_700': case 'gl_offer_1200': { const bn = id === 'gl_offer_700' ? 700 : 1200; if (next(g.rng) < (a.odds ?? 0) / 100) { acquireGreenland(g, 'purchase', bn); return { ok: true, text: 'Denmark and Nuuk accepted and the Senate ratified the treaty.' }; } F.rejections = Number(F.rejections ?? 0) + 1; F.talks = clamp(Number(F.talks) - 20, 0, 100); F.natoStrain = clamp(Number(F.natoStrain) + 8, 0, 100); if (den) den.relation = clamp(den.relation - 10, -100, 100); if (Number(F.rejections) >= 2) { F.path = 'none'; log(g, 'Copenhagen ends purchase talks after a second rejected offer.'); } return { ok: false, text: (Number(F.rejections) >= 2 ? 'Second rejection: Denmark ends purchase talks for good. ' : '') + 'The offer was rejected (or the Senate fell short of 67).' }; }
    case 'gl_investment_pledge': F.sentiment = clamp(Number(F.sentiment) + 5, 0, 100); g.budget.other += 50 / 3; return { ok: true, text: 'Investment pledge lands well in Nuuk.' };
    case 'gl_call_referendum': F.referendumTurn = g.turn + 3; F.path = 'referendum'; F.natoStrain = clamp(Number(F.natoStrain) + 10, 0, 100); return { ok: true, text: 'Referendum set for 3 months from now.' };
    case 'gl_nato_reassure': F.natoStrain = clamp(Number(F.natoStrain) - 12, 0, 100); for (const id2 of ['denmark', 'eu', 'uk']) { const f = g.foreign.find((x) => x.id === id2); if (f) f.relation = clamp(f.relation + 5, -100, 100); } return { ok: true, text: 'Allies reassured.' };
    case 'dc_reassure': F.auctionStress = clamp(Number(F.auctionStress) - 10, 0, 100); F.confidence = clamp(Number(F.confidence) + 3, 0, 100); return { ok: true, text: 'Markets steady a little.' };
    case 'dc_respect_fed': F.fedIndependence = clamp(Number(F.fedIndependence) + 10, 0, 100); e.expectedInflation = clamp(e.expectedInflation - 0.4, 0, 10); F.confidence = clamp(Number(F.confidence) + 4, 0, 100); return { ok: true, text: 'Credibility restored; rates stay high for now.' };
    case 'dc_pressure_fed': F.fedIndependence = clamp(Number(F.fedIndependence) - 20, 0, 100); e.fedRate = clamp(e.fedRate - 0.5, 0, 12); e.expectedInflation = clamp(e.expectedInflation + 0.6, 0, 10); F.confidence = clamp(Number(F.confidence) - 8, 0, 100); return { ok: true, text: 'The Fed cuts under pressure; bond markets flinch.' };
    case 'dc_austerity': g.budget.other -= 200; F.confidence = clamp(Number(F.confidence) + 10, 0, 100); e.shock -= 0.3; g.approval = clamp(g.approval - 3, 5, 95); return { ok: true, text: 'Austerity package announced.' };
    case 'dc_stimulus': g.budget.other += 150; e.shock += 0.3; F.confidence = clamp(Number(F.confidence) - 6, 0, 100); g.approval = clamp(g.approval + 1.5, 5, 95); return { ok: true, text: 'Stimulus approved.' };
    case 'dc_swap_lines': F.auctionStress = clamp(Number(F.auctionStress) - 20, 0, 100); F.confidence = clamp(Number(F.confidence) + 8, 0, 100); return { ok: true, text: 'Swap lines open with allied central banks.' };
    case 'pf_convoy': F.chipShock = clamp(Number(F.chipShock) - 10, 0, 100); s.security.tension.china = clamp((s.security.tension.china ?? 50) + 6, 0, 100); g.deterrence = clamp(g.deterrence + 2, 0, 100); return { ok: true, text: 'Convoys get through.' };
    case 'pf_chip_airlift': F.chipShock = clamp(Number(F.chipShock) - 7, 0, 100); g.budget.other += 10; return { ok: true, text: 'Airlift eases shortages.' };
    case 'pf_rally_allies': F.cohesion = clamp(Number(F.cohesion) + 7, 0, 100); for (const id2 of ['japan', 'skorea', 'india']) { const f = g.foreign.find((x) => x.id === id2); if (f) f.relation = clamp(f.relation + 4, -100, 100); } return { ok: true, text: 'Allies close ranks.' };
    case 'pf_backchannel': s.security.tension.china = clamp((s.security.tension.china ?? 50) - 6, 0, 100); F.cohesion = clamp(Number(F.cohesion) - 3, 0, 100); return { ok: true, text: 'Quiet talks lower the temperature.' };
    case 'pf_onshore': F.onshore = true; g.budget.other += 20; return { ok: true, text: 'Onshoring program launched.' };
  }
  return { ok: false, text: 'Unknown action.' };
}
function stepScenario(g: GameState) {
  const s = b3(g); const sc = s.scenario; if (!sc) return; const F = sc.flags; const e = g.economy;
  if (sc.id === 'greenland' && F.mineralsBoost) { e.shock += 0.03; s.security.arctic = clamp(s.security.arctic, 0, 100); }
  if (sc.completed) return; const months = g.turn - sc.startTurn;
  if (sc.id === 'greenland') { F.nuukGov = clamp(Number(F.nuukGov) + 0.8, 0, 100); F.natoStrain = clamp(Number(F.natoStrain) - 0.5, 0, 100);
    if (Number(F.referendumTurn) >= 0 && g.turn >= Number(F.referendumTurn)) { const yes = Number(F.sentiment) + (next(g.rng) - 0.5) * 12 - Number(F.exposure) * 0.2; F.referendumTurn = -1; if (yes > 50) acquireGreenland(g, 'referendum', 700 + Math.round(Number(F.exposure) * 5)); else { F.sentiment = clamp(Number(F.sentiment) - 10, 0, 100); F.natoStrain = clamp(Number(F.natoStrain) + 15, 0, 100); const d = g.foreign.find((x) => x.id === 'denmark'); if (d) d.relation = clamp(d.relation - 20, -100, 100); log(g, 'Greenland voted no (' + Math.round(yes) + '% yes).'); } }
    if (!sc.completed && (Number(F.natoStrain) >= 95 || months >= 48)) { sc.completed = true; sc.outcome = Number(F.natoStrain) >= 95 ? 'NATO crisis: the bid collapsed' : 'Time ran out'; } }
  if (sc.id === 'debt_crisis') { const c = Number(F.confidence); const drift = (e.deficit < 2000 ? 1 : -1) + (e.inflation < 4 ? 1 : -1) + (Number(F.fedIndependence) - 60) / 40 - (Number(F.auctionStress) - 40) / 40 + (s.fiscal.shutdownActive ? -3 : 0);
    F.confidence = clamp(c + drift, 0, 100); F.auctionStress = clamp(Number(F.auctionStress) - 1.5 + (c < 30 ? 3 : 0), 0, 100); e.treasury10y = clamp(e.treasury10y + (50 - Number(F.confidence)) * 0.004, 0.3, 14); noteDriver(g, 'interestRate', 'Reserve-currency confidence', (50 - Number(F.confidence)) * 0.004);
    if (Number(F.confidence) >= 50) { e.inflation = clamp(e.inflation - 0.2, -2, 15); e.expectedInflation = clamp(e.expectedInflation - 0.16, -2, 15); g.approval = clamp(g.approval + 0.5, 5, 95); noteDriver(g, 'inflation', 'Markets trust the dollar again', -0.2); noteDriver(g, 'approval', 'Steady hand on the dollar', 0.5); }
    F.goodMonths = Number(F.confidence) > 65 && e.inflation < 6 && e.deficit < 3000 ? Number(F.goodMonths) + 1 : 0;
    if (Number(F.goodMonths) >= 3) { sc.completed = true; sc.outcome = 'The dollar is safe'; g.approval = clamp(g.approval + 4, 5, 95); e.treasury10y = clamp(e.treasury10y - 0.6, 0.3, 14); recordPeak(g, 'scenario_complete'); } else if (Number(F.confidence) <= 5) { sc.completed = true; sc.outcome = 'Technical default'; g.approval = clamp(g.approval - 10, 5, 95); e.shock -= 1.5; } else if (months >= 36) { sc.completed = true; sc.outcome = 'Crisis contained'; g.approval = clamp(g.approval + 6, 5, 95); recordPeak(g, 'scenario_complete'); } }
  if (sc.id === 'pacific_flashpoint') { const t = s.security.tension.china ?? 50; F.chipShock = clamp(Number(F.chipShock) - (F.onshore ? 2 : 0.5) + (F.blockade ? 0.5 : -3), 0, 100); e.manufacturing = clamp(e.manufacturing - Number(F.chipShock) * 0.004, 35, 65); e.inflation = clamp(e.inflation + Number(F.chipShock) * 0.0008, -2, 15); F.cohesion = clamp(Number(F.cohesion) - 0.5, 0, 100);
    if (F.blockade) { F.blockadeMonths = Number(F.blockadeMonths) + 1; const incident = chance(g.rng, 0.1); s.security.tension.china = clamp(t + 0.5 + (incident ? 8 : 0), 0, 100); if (incident) addHeadline(g, 'crisis', 'INCIDENT: a Chinese patrol and an allied convoy collide near the blockade line.'); if (t < 50 && Number(F.cohesion) > 60) { F.blockade = false; log(g, 'The blockade has been lifted.'); } }
    const war = s.security.wars.find((w) => w.enemyId === 'china'); if (!F.blockade || (war?.ended && (war.outcome === 'victory' || war.outcome === 'favorable'))) { sc.completed = true; sc.outcome = 'Blockade broken'; recordPeak(g, 'scenario_complete'); } else if (Number(F.blockadeMonths) >= 30 || (war?.ended && (war.outcome === 'withdrawal' || war.outcome === 'concessions' || war.outcome === 'defeat'))) { sc.completed = true; sc.outcome = 'The blockade holds'; } }
}

/* ================================ Retention: rate-us & share ================================ */
export type PeakKind = 'landmark_bill' | 'budget_passed' | 'midterm_win' | 'reelection' | 'scenario_complete' | 'war_won';
export function recordPeak(g: GameState, k: PeakKind) { const s = b3(g); s.meta.positivePeaks.push(k + '@' + g.turn); if (s.meta.positivePeaks.length > 20) s.meta.positivePeaks.shift(); if (inCrisis(g)) return; s.meta.pendingRatePrompt = k; }
export function inCrisis(g: GameState) { const s = b3(g); return s.fiscal.shutdownActive || activeWars(g).length > 0 || g.activeCrises.length > 0 || g.approval < 42 || g.scandal > 50 || g.gameOver; }
export interface RateStore { promptedVersions: string[] }
/** Ask for a rating only at a genuine positive peak, never during a loss or crisis, at most once per app version. */
export function shouldPromptRating(g: GameState, store: RateStore, appVersion: string): boolean { const s = b3(g); if (!s.meta.pendingRatePrompt) return false; if (store.promptedVersions.includes(appVersion)) { s.meta.pendingRatePrompt = null; return false; } if (inCrisis(g)) { s.meta.pendingRatePrompt = null; return false; } return true; }
export function markRatingPrompted(g: GameState, store: RateStore, appVersion: string): RateStore { b3(g).meta.pendingRatePrompt = null; return { promptedVersions: [...store.promptedVersions, appVersion] }; }
export function legacyShareCard(g: GameState) {
  const e = g.economy; const s = b3(g); const yrs = (g.monthsAsPresident / 12).toFixed(1); const grade = g.legacy >= 120 ? 'A' : g.legacy >= 90 ? 'B' : g.legacy >= 60 ? 'C' : g.legacy >= 30 ? 'D' : 'F';
  const lines = ['Approval ' + Math.round(g.approval) + '%', 'Growth ' + e.gdpGrowth.toFixed(1) + '% | Inflation ' + e.inflation.toFixed(1) + '%', 'Laws signed: ' + g.stats.lawsPassed + ' | Orders: ' + g.stats.eos, 'Wars: ' + s.security.wars.length + ' | Shutdowns: ' + g.stats.shutdowns, ...(s.scenario?.outcome ? ['Scenario: ' + s.scenario.outcome] : [])];
  const title = (g.settings.playerName || 'The President') + ' \u2014 Presidential Scorecard: ' + grade;
  return { title, grade, lines, text: title + '\n' + lines.join('\n') + '\n' + yrs + ' years in the Oval Office. Can you beat it? #PresidentSim' };
}

/* ================================ Monthly step ================================ */
export function stepBuild3(g: GameState) { b3(g); if (g.office === 'president') { stepFiscal(g); stepSecurity(g); stepCatalogBills(g); stepScenario(g); const o = b3(g).ops.groups; for (const k of Object.keys(o)) o[k] *= 0.93; } recordKpis(g); }
export type { Rng };
