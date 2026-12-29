import type { Bill, Budget, Effect, GameState, Issue } from './types';
import { clamp } from './rng';

export const BLOC_IDS = ['families', 'business', 'young', 'retirees', 'rural', 'moderates'] as const;
export type VoterBlocId = (typeof BLOC_IDS)[number];
type Vec = [number, number, number, number, number, number];
type Deltas = Record<VoterBlocId, number>;

export const VOTER_BLOCS: { id: VoterBlocId; name: string; priority: string; share: number }[] = [
  { id: 'families', name: 'Working Families', priority: 'Affordable housing, childcare, wages and household costs.', share: 0.22 },
  { id: 'business', name: 'Small Business Owners', priority: 'Lower taxes, simpler rules, hiring and business investment.', share: 0.15 },
  { id: 'young', name: 'Young Workers', priority: 'Jobs, education, starter homes and long-term environmental policy.', share: 0.17 },
  { id: 'retirees', name: 'Retirees', priority: 'Health care, stable prices and predictable public finances.', share: 0.18 },
  { id: 'rural', name: 'Rural Communities', priority: 'Local control, energy, agriculture and regional infrastructure.', share: 0.13 },
  { id: 'moderates', name: 'Independent Moderates', priority: 'Compromise, gradual change and balanced budgets.', share: 0.15 },
];

export type PolicyArea = 'housing' | 'taxes' | 'health' | 'energy' | 'work' | 'immigration';
export const POLICY_AREAS: { id: PolicyArea; name: string }[] = [
  { id: 'housing', name: 'Housing' },
  { id: 'taxes', name: 'Taxes' },
  { id: 'health', name: 'Health Care' },
  { id: 'energy', name: 'Energy' },
  { id: 'work', name: 'Work' },
  { id: 'immigration', name: 'Immigration' },
];

export type PolicyEffect =
  | 'growth' | 'inflation' | 'unemployment' | 'housing' | 'business'
  | 'consumers' | 'manufacturing' | 'energy' | 'stability' | 'congress';

export const POLICY_EFFECT_LABELS: Record<PolicyEffect, string> = {
  growth: 'Growth momentum', inflation: 'Inflation', unemployment: 'Unemployment',
  housing: 'Housing affordability', business: 'Business confidence', consumers: 'Consumer confidence',
  manufacturing: 'Manufacturing', energy: 'Oil price', stability: 'Stability', congress: 'Relations with Congress',
};

export interface DeepPolicy {
  id: string; area: PolicyArea; name: string; benefit: string; drawback: string;
  costBn: number; voters: Vec; effects: Partial<Record<PolicyEffect, number>>;
}

export const DEEP_POLICIES: DeepPolicy[] = [
  { id: 'housing-public', area: 'housing', name: 'Build affordable public housing',
    benefit: 'Adds homes for renters and creates construction work.',
    drawback: 'Raises federal spending and puts pressure on construction costs.',
    costBn: 80, voters: [10, -6, 9, -3, -2, 2], effects: { housing: 1, growth: 0.04, inflation: 0.03 } },
  { id: 'housing-private', area: 'housing', name: 'Cut housing rules and building fees',
    benefit: 'Encourages private builders to add homes more quickly.',
    drawback: 'Neighborhoods can change quickly, with fewer protections for existing residents.',
    costBn: 10, voters: [-4, 10, 7, -5, -2, 3], effects: { housing: 0.7, business: 0.8, growth: 0.04, stability: -0.15 } },
  { id: 'housing-local', area: 'housing', name: 'Match local grants for starter homes',
    benefit: 'Lets cities and towns decide which housing projects to support.',
    drawback: 'Results vary by location, and the program still needs federal funds.',
    costBn: 45, voters: [5, -2, 4, -2, 4, 7], effects: { housing: 0.55, growth: 0.02, congress: 0.15, inflation: 0.01 } },

  { id: 'tax-services', area: 'taxes', name: 'Fund public services with higher taxes',
    benefit: 'Pays for household services while reducing the deficit.',
    drawback: 'Higher taxes reduce investment and slow business activity.',
    costBn: -25, voters: [9, -10, 6, 4, -3, -2], effects: { consumers: 0.7, growth: -0.05, business: -1, stability: 0.25 } },
  { id: 'tax-cuts', area: 'taxes', name: 'Cut income and business taxes',
    benefit: 'Leaves households and businesses with more money to spend and invest.',
    drawback: 'Increases the deficit and can add to inflation.',
    costBn: 90, voters: [4, 11, -4, -6, 3, -4], effects: { growth: 0.1, business: 1.2, inflation: 0.035, unemployment: -0.015 } },
  { id: 'tax-balance', area: 'taxes', name: 'Reduce spending and broaden taxes',
    benefit: 'Makes a substantial reduction to the annual deficit.',
    drawback: 'Households receive fewer services and the economy grows more slowly.',
    costBn: -100, voters: [-6, -3, -5, 5, -3, 10], effects: { growth: -0.08, inflation: -0.04, unemployment: 0.025, consumers: -0.4 } },

  { id: 'health-public', area: 'health', name: 'Expand public health coverage',
    benefit: 'More households gain access to affordable medical care.',
    drawback: 'Adds a large recurring cost and can increase demand for limited services.',
    costBn: 110, voters: [8, -7, 6, 10, 3, -3], effects: { consumers: 0.8, stability: 0.2, inflation: 0.025, business: -0.3 } },
  { id: 'health-market', area: 'health', name: 'Expand health savings and competition',
    benefit: 'Gives people more choice and eases rules for private providers.',
    drawback: 'People with lower incomes may still struggle to afford care.',
    costBn: 20, voters: [-5, 9, 3, -4, 1, 2], effects: { business: 0.7, inflation: -0.015, consumers: -0.3, stability: -0.1 } },
  { id: 'health-prices', area: 'health', name: 'Negotiate drug prices with states',
    benefit: 'Lowers some medical prices and reduces public spending.',
    drawback: 'Drug makers and investors face lower returns, and Congress may resist.',
    costBn: -20, voters: [5, -6, 1, 8, -3, 6], effects: { inflation: -0.035, consumers: 0.4, business: -0.6, congress: -0.1 } },

  { id: 'energy-clean', area: 'energy', name: 'Invest in clean energy and transit',
    benefit: 'Supports new industries and diversifies the energy supply.',
    drawback: 'Requires substantial spending, and the transition disrupts existing energy jobs.',
    costBn: 80, voters: [-3, -4, 11, -3, 2, 4], effects: { growth: 0.04, manufacturing: 0.2, energy: -0.25, inflation: 0.015 } },
  { id: 'energy-domestic', area: 'energy', name: 'Expand domestic oil, gas and nuclear',
    benefit: 'Increases domestic supply and lowers energy prices.',
    drawback: 'Increases emissions and slows the shift to other energy sources.',
    costBn: 20, voters: [4, 10, -10, 2, 9, -3], effects: { energy: -1.2, growth: 0.06, manufacturing: 0.3, inflation: -0.02, congress: -0.15 } },
  { id: 'energy-grid', area: 'energy', name: 'Modernize the national power grid',
    benefit: 'Makes electricity more reliable in both cities and rural areas.',
    drawback: 'Construction raises utility costs in the short term.',
    costBn: 45, voters: [-3, 3, 5, -3, 6, 7], effects: { energy: -0.5, stability: 0.25, inflation: 0.015, manufacturing: 0.1 } },

  { id: 'work-standards', area: 'work', name: 'Raise minimum wages and worker protections',
    benefit: 'Increases pay and protections for lower-paid workers.',
    drawback: 'Higher labor costs can slow hiring and raise prices.',
    costBn: 15, voters: [10, -10, 9, 1, -3, -1], effects: { consumers: 0.9, business: -1, inflation: 0.03, unemployment: 0.015 } },
  { id: 'work-employers', area: 'work', name: 'Ease hiring rules for small employers',
    benefit: 'Makes it cheaper and easier for small businesses to hire.',
    drawback: 'Workers receive fewer protections and may have less bargaining power.',
    costBn: 10, voters: [-6, 11, -3, 1, 6, -1], effects: { business: 1.1, unemployment: -0.025, growth: 0.04, consumers: -0.3 } },
  { id: 'work-training', area: 'work', name: 'Expand apprenticeships and child care',
    benefit: 'Helps parents and young people train for jobs and return to work.',
    drawback: 'Requires public spending, and training takes time to produce results.',
    costBn: 60, voters: [9, 2, 8, -5, 2, 4], effects: { unemployment: -0.025, growth: 0.04, inflation: 0.015, business: 0.2 } },

  { id: 'immigration-expand', area: 'immigration', name: 'Expand legal work visas',
    benefit: 'Helps employers fill vacancies and supports economic growth.',
    drawback: 'Adds demand for housing and local services.',
    costBn: 30, voters: [-5, 10, 7, 2, -7, 1], effects: { growth: 0.08, inflation: -0.025, housing: -0.35 } },
  { id: 'immigration-enforce', area: 'immigration', name: 'Strengthen border and workplace enforcement',
    benefit: 'Increases control over entry and employment verification.',
    drawback: 'Costs more to administer and can increase labor shortages.',
    costBn: 65, voters: [5, -7, -6, 4, 9, -3], effects: { stability: 0.35, growth: -0.04, inflation: 0.025, manufacturing: -0.15 } },
  { id: 'immigration-seasonal', area: 'immigration', name: 'Create a seasonal worker program',
    benefit: 'Supplies seasonal labor to farms and other regional employers.',
    drawback: 'Temporary programs require oversight and divide opinion in Congress.',
    costBn: 40, voters: [-2, 5, -2, 2, 5, 7], effects: { manufacturing: 0.2, growth: 0.035, inflation: -0.01, congress: -0.1 } },
];

export type PolicyScale = 'pilot' | 'standard' | 'expanded';
export type PolicyFunding = 'federal' | 'offset' | 'shared';
export type PolicyRollout = 'immediate' | 'phased';
export interface PolicyPlan { scale: PolicyScale; funding: PolicyFunding; rollout: PolicyRollout }
export const DEFAULT_PLAN: PolicyPlan = { scale: 'standard', funding: 'federal', rollout: 'immediate' };
export const POLICY_SCALES: Record<PolicyScale, { name: string; factor: number; capital: number }> = {
  pilot: { name: 'Pilot', factor: 0.5, capital: 1 },
  standard: { name: 'Standard', factor: 1, capital: 2 },
  expanded: { name: 'Expanded', factor: 1.5, capital: 3 },
};
export const POLICY_FUNDING: Record<PolicyFunding, { name: string; text: string }> = {
  federal: { name: 'Federal', text: 'The federal government manages the program and bears its full budget impact.' },
  offset: { name: 'Paid for', text: 'Dedicated taxes cover 60% of the cost. Those taxes reduce support among every voter group.' },
  shared: { name: 'Shared with states', text: 'Reduces the federal budget impact by 40% and the effects by 25%. Rural and independent voters value local control.' },
};
export const POLICY_ROLLOUTS: Record<PolicyRollout, { name: string; text: string }> = {
  immediate: { name: 'Immediate', text: 'Starts next month. Supporters respond in full, but a rapid start gives prices a one-time push.' },
  phased: { name: 'Phased', text: 'Starts in three months with no one-time price increase. Initial voter reactions are smaller while people wait.' },
};

export const MAX_ACTIVE_POLICIES = 3;
export const POLICY_MONTHS = 12;

export interface ActivePolicy {
  policyId: string; area: PolicyArea; plan: PolicyPlan;
  adoptedTurn: number; startTurn: number; endTurn: number;
  costBn: number; applied: boolean;
  effects: Partial<Record<PolicyEffect, number>>;
  voters: Deltas;
}
export interface VoterChange { turn: number; title: string; kind: 'policy' | 'law' | 'veto' | 'order' | 'budget' | 'decision' | 'outreach' | 'repeal'; deltas: Deltas }
export interface VoterState {
  v: 1;
  approval: Deltas;
  active: ActivePolicy[];
  history: VoterChange[];
  cooldowns: Partial<Record<PolicyArea, number>>;
  outreach: Partial<Record<VoterBlocId, number>>;
  lastOutreachTurn: number | null;
  adopted: number;
}

const r1 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
function zeros(): Deltas { return { families: 0, business: 0, young: 0, retirees: 0, rural: 0, moderates: 0 }; }
function vec(a: number[]): Deltas { const d = zeros(); BLOC_IDS.forEach((id, i) => { d[id] = a[i] ?? 0; }); return d; }

export function initialVoters(): VoterState {
  return { v: 1, approval: vec([50, 50, 50, 50, 50, 50]), active: [], history: [], cooldowns: {}, outreach: {}, lastOutreachTurn: null, adopted: 0 };
}
export function enableVoters(g: GameState): VoterState {
  if (!g.voters) g.voters = initialVoters();
  return g.voters;
}
export function viewVoters(g: GameState): VoterState { return g.voters ?? initialVoters(); }

export function voterAverage(g: GameState): number {
  const s = viewVoters(g);
  return VOTER_BLOCS.reduce((sum, b) => sum + b.share * s.approval[b.id], 0);
}
export function voterElectionEffect(g: GameState): number {
  return g.voters ? clamp((voterAverage(g) - 50) * 0.15, -2, 2) : 0;
}
export function voterApprovalEffect(g: GameState): number {
  return g.voters ? clamp((voterAverage(g) - 50) * 0.15, -2, 2) : 0;
}

function recordChange(g: GameState, title: string, kind: VoterChange['kind'], d: Deltas): void {
  const s = g.voters;
  if (!s) return;
  const actual = zeros();
  if (kind === 'law' || kind === 'veto' || kind === 'order' || kind === 'budget') {
    // Existing decisions already change national approval. Keep each group's relative reaction
    // while avoiding a second, uniform shift in national support.
    const avg = VOTER_BLOCS.reduce((sum, b) => sum + b.share * d[b.id], 0);
    d = { ...d };
    for (const id of BLOC_IDS) d[id] = r1(d[id] - avg);
  }
  for (const id of BLOC_IDS) {
    const before = s.approval[id];
    s.approval[id] = r1(clamp(before + d[id], 0, 100));
    actual[id] = r1(s.approval[id] - before);
  }
  if (BLOC_IDS.some((id) => actual[id] !== 0)) {
    s.history.unshift({ turn: g.turn, title, kind, deltas: actual });
    s.history = s.history.slice(0, 12);
  }
}

/** Reaction of each voter group to a measure when its direction is public action or expanded services. */
const ISSUE_DIRECTIONS: Record<Issue, Vec> = {
  taxation: [4, -5, 2, 1, -1, 0],
  spending: [4, -3, 3, 2, 0, -2],
  healthcare: [3, -4, 2, 5, 1, -1],
  immigration: [1, -2, 1, -1, 2, 0],
  abortion: [2, -1, 5, -4, -4, 2],
  education: [4, -3, 5, -2, 1, -1],
  guns: [2, -1, 2, 1, -6, 2],
  climate: [-2, -4, 6, -2, -1, 2],
  intervention: [-2, -1, 3, -1, 3, 3],
  defence: [1, -2, 4, -1, -2, 0],
  trade: [2, -4, -1, -1, 4, -1],
  labour: [5, -6, 5, 0, -2, 0],
  welfare: [5, -5, 3, 3, 1, -2],
  justice: [1, -1, 3, -2, -2, 2],
  federalism: [2, -1, 2, 1, -5, -2],
  tech: [1, -4, 3, 1, 0, 1],
};

export function legislativeReaction(issue: Issue, position: number, scale = 1): Deltas {
  const p = clamp(Number.isFinite(position) ? position : 0, -1, 1);
  const dir = ISSUE_DIRECTIONS[issue] ?? ISSUE_DIRECTIONS.spending;
  return vec(dir.map((v, i) => {
    if (Math.abs(p) < 0.15) return i === 5 ? r1(1.5 * scale) : 0;
    return r1(-Math.sign(p) * Math.max(0.5, Math.abs(p)) * v * 0.8 * scale);
  }));
}

export function categoryIssue(category: string): Issue {
  switch (category) {
    case 'economy': return 'spending';
    case 'security': return 'defence';
    case 'business': return 'taxation';
    case 'technology': return 'tech';
    case 'energy': return 'climate';
    default: return 'welfare';
  }
}

export function reactToBill(g: GameState, b: Bill, veto = false, issue?: Issue): void {
  if (!g.voters) return;
  if (!veto && b.title.startsWith('Confirmation of ')) return;
  reactToMeasure(g, veto ? 'Veto: ' + b.title : b.title, issue ?? b.issue, b.position, veto ? -0.6 : b.sponsor === 'player' ? 1 : 0.5, veto ? 'veto' : 'law');
}

export function reactToMeasure(g: GameState, title: string, issue: Issue, position: number, scale: number, kind: 'law' | 'veto' | 'order'): void {
  if (!g.voters) return;
  const d = legislativeReaction(issue, position, Math.abs(scale));
  if (scale < 0) for (const id of BLOC_IDS) d[id] = -d[id];
  recordChange(g, title, kind, d);
}

export function effectReaction(effects: Effect[], scale = 0.5): Deltas {
  const d = zeros();
  const weights: Partial<Record<string, Vec>> = {
    gdpGrowth: [1, 3, 2, 0, 1, 1],
    inflation: [-3, -1, -1, -3, -1, -1],
    unemployment: [-3, -1, -3, 0, -2, -1],
    consumerConf: [0.3, 0, 0.2, 0.1, 0.1, 0.1],
    businessConf: [-0.1, 0.5, 0, 0.1, 0, 0.1],
    housingAfford: [0.6, 0, 0.6, -0.1, 0, 0.2],
    manufacturing: [0.4, 0.3, 0.1, 0, 0.5, 0],
    energyPrice: [-0.3, -0.2, -0.1, -0.2, -0.4, -0.1],
    stability: [0.1, 0.2, 0.1, 0.3, 0.1, 0.3],
    congressRel: [0, 0, 0, 0, 0, 0.3],
    integrity: [0.1, 0.1, 0.1, 0.1, 0.1, 0.3],
    scandal: [-0.2, -0.1, -0.2, -0.2, -0.2, -0.3],
    approval: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3],
    deficitBn: [-0.01, 0, 0, -0.03, 0, -0.03],
  };
  for (const e of effects) {
    if (!e.s) continue;
    const w = weights[e.s];
    if (!w) continue;
    BLOC_IDS.forEach((id, i) => { d[id] += w[i] * e.v * scale; });
  }
  for (const id of BLOC_IDS) d[id] = r1(clamp(d[id], -4, 4));
  return d;
}
export function reactToEffects(g: GameState, title: string, effects: Effect[], scale = 0.5): void {
  if (!g.voters) return;
  const d = effectReaction(effects, scale);
  // Routine decisions are already reflected in national approval; voter groups respond to how those decisions affect them differently.
  const avg = VOTER_BLOCS.reduce((sum, b) => sum + b.share * d[b.id], 0);
  for (const id of BLOC_IDS) d[id] = r1(d[id] - avg);
  recordChange(g, title, 'decision', d);
}

export function budgetReaction(before: Budget, after: Budget): Deltas {
  const d = zeros();
  const add = (amount: number, weights: Vec) => BLOC_IDS.forEach((id, i) => { d[id] += amount * weights[i]; });
  add((after.incomeTax - before.incomeTax) / 2, ISSUE_DIRECTIONS.taxation);
  add((after.corporateTax - before.corporateTax) / 2, [3, -5, 1, 0, -1, 0]);
  add((after.capitalGainsTax - before.capitalGainsTax) / 2, [1, -3, 0, -2, 0, 0]);
  add((after.payrollTax - before.payrollTax) / 2, [-4, -4, -3, 2, -1, 1]);
  add((after.tariffs - before.tariffs) / 3, [2, -4, -1, -1, 3, -1]);
  add((after.excise - before.excise) / 2, [-2, -1, -1, 0, -2, 1]);
  add((after.healthcare + after.medicare + after.medicaid - before.healthcare - before.medicare - before.medicaid) / 50, ISSUE_DIRECTIONS.healthcare);
  add((after.education - before.education) / 30, ISSUE_DIRECTIONS.education);
  add((after.infrastructure - before.infrastructure) / 50, [2, 2, 1, -1, 4, 0]);
  add((after.welfare + after.socialSecurity - before.welfare - before.socialSecurity) / 50, [4, -3, 2, 4, 1, -2]);
  add((after.defence - before.defence) / 100, [-1, 2, -3, 1, 2, 0]);
  for (const id of BLOC_IDS) d[id] = r1(clamp(d[id], -8, 8));
  return d;
}
export function reactToBudget(g: GameState, before: Budget): void {
  if (g.voters) recordChange(g, 'Federal budget changes', 'budget', budgetReaction(before, g.budget));
}

export interface PolicyPreview {
  policy: DeepPolicy; plan: PolicyPlan; capital: number; costBn: number;
  delay: number; initialInflation: number; voters: Deltas;
  effects: Partial<Record<PolicyEffect, number>>; blocker: string | null;
}

function blocked(g: GameState): string | null {
  if (g.gameOver) return 'This game has ended.';
  if (g.office !== 'president') return 'Only the President can adopt these policies.';
  if (g.dynasty?.pending) return 'Choose how to continue your presidency first.';
  return null;
}

export function previewPolicy(g: GameState, id: string, plan: PolicyPlan = DEFAULT_PLAN): PolicyPreview | null {
  const policy = DEEP_POLICIES.find((p) => p.id === id);
  if (!policy || !POLICY_SCALES[plan.scale] || !POLICY_FUNDING[plan.funding] || !POLICY_ROLLOUTS[plan.rollout]) return null;
  const scale = POLICY_SCALES[plan.scale];
  let cost = policy.costBn * scale.factor;
  let strength = scale.factor;
  const raw = vec(policy.voters.map((v) => v * scale.factor));
  if (plan.funding === 'offset' && cost > 0) {
    cost *= 0.4;
    for (const b of BLOC_IDS) raw[b] -= 2 * scale.factor;
  } else if (plan.funding === 'shared') {
    cost *= 0.6;
    strength *= 0.75;
    for (const b of BLOC_IDS) raw[b] *= 0.75;
    raw.rural += 3 * scale.factor;
    raw.moderates += 2 * scale.factor;
  }
  const delay = plan.rollout === 'phased' ? 3 : 0;
  if (delay) for (const b of BLOC_IDS) raw[b] *= 0.75;
  const effects: Partial<Record<PolicyEffect, number>> = {};
  for (const k of Object.keys(policy.effects) as PolicyEffect[]) effects[k] = r3((policy.effects[k] ?? 0) * strength);
  const voters = zeros();
  const s = viewVoters(g);
  for (const b of BLOC_IDS) voters[b] = r1(clamp(s.approval[b] + r1(raw[b]), 0, 100) - s.approval[b]);

  let blocker = blocked(g);
  if (!blocker && plan.funding === 'offset' && policy.costBn <= 0) blocker = 'This policy already reduces the deficit; choose another funding option.';
  if (!blocker && s.active.some((a) => a.area === policy.area)) blocker = 'A program is already active in this area. End it or wait for it to finish.';
  if (!blocker && s.active.length >= MAX_ACTIVE_POLICIES) blocker = 'You can run up to three policy programs at once.';
  if (!blocker && (s.cooldowns[policy.area] ?? 0) > g.turn) blocker = 'Wait until this policy area is available again.';
  if (!blocker && g.capital < scale.capital) blocker = 'Not enough political capital.';
  return {
    policy, plan: { ...plan }, capital: scale.capital, costBn: r1(cost), delay,
    initialInflation: delay ? 0 : r3(0.06 * strength), voters, effects, blocker,
  };
}

function addLog(g: GameState, text: string) {
  g.log.unshift(g.year + '-' + String(g.month).padStart(2, '0') + ': ' + text);
  if (g.log.length > 200) g.log.length = 200;
}

export function adoptPolicy(g: GameState, id: string, plan: PolicyPlan = DEFAULT_PLAN): { ok: boolean; text: string } {
  const p = previewPolicy(g, id, plan);
  if (!p) return { ok: false, text: 'Unknown policy.' };
  if (p.blocker) return { ok: false, text: p.blocker };
  const s = enableVoters(g);
  g.capital -= p.capital;
  const startTurn = g.turn + p.delay;
  const a: ActivePolicy = {
    policyId: id, area: p.policy.area, plan: { ...plan }, adoptedTurn: g.turn,
    startTurn, endTurn: startTurn + POLICY_MONTHS, costBn: p.costBn, applied: false,
    effects: p.effects, voters: { ...p.voters },
  };
  s.active.push(a);
  s.adopted++;
  recordChange(g, p.policy.name, 'policy', p.voters);
  startPolicy(g, a);
  addLog(g, 'Policy adopted: ' + p.policy.name + '.');
  return { ok: true, text: p.policy.name };
}

function startPolicy(g: GameState, a: ActivePolicy): void {
  if (a.applied || g.turn < a.startTurn) return;
  a.applied = true;
  g.budget.other += a.costBn;
  if (a.plan.rollout === 'immediate') {
    g.economy.inflation = clamp(g.economy.inflation + 0.06 * POLICY_SCALES[a.plan.scale].factor * (a.plan.funding === 'shared' ? 0.75 : 1), -2, 15);
  }
}

function removePolicy(g: GameState, a: ActivePolicy): void {
  if (a.applied) g.budget.other -= a.costBn;
  const s = enableVoters(g);
  s.active = s.active.filter((x) => x !== a);
  s.cooldowns[a.area] = g.turn + 2;
}

export function repealPolicy(g: GameState, id: string): { ok: boolean; text: string } {
  const b = blocked(g);
  if (b) return { ok: false, text: b };
  const s = g.voters;
  const a = s?.active.find((x) => x.policyId === id);
  if (!s || !a) return { ok: false, text: 'This policy is not active.' };
  if (g.capital < 1) return { ok: false, text: 'Not enough political capital.' };
  const p = DEEP_POLICIES.find((x) => x.id === id);
  const d = zeros();
  for (const id2 of BLOC_IDS) d[id2] = -a.voters[id2] * 0.5;
  g.capital -= 1;
  removePolicy(g, a);
  recordChange(g, p?.name ?? id, 'repeal', d);
  addLog(g, 'Policy ended early: ' + (p?.name ?? id) + '.');
  return { ok: true, text: 'Policy ended.' };
}

export function outreachBlocker(g: GameState, id: VoterBlocId): string | null {
  if (g.gameOver) return 'This game has ended.';
  if (g.dynasty?.pending) return 'Choose how to continue your presidency first.';
  const s = viewVoters(g);
  if (s.lastOutreachTurn === g.turn) return 'You have already held a town hall this month.';
  if (s.outreach[id] !== undefined && g.turn - s.outreach[id]! < 4) return 'This group needs time before another town hall.';
  if (g.capital < 1) return 'Not enough political capital.';
  return null;
}

export function holdTownHall(g: GameState, id: VoterBlocId): { ok: boolean; text: string } {
  if (!BLOC_IDS.includes(id)) return { ok: false, text: 'Unknown voter group.' };
  const b = outreachBlocker(g, id);
  if (b) return { ok: false, text: b };
  const s = enableVoters(g);
  const d = zeros();
  d[id] = s.approval[id] >= 70 ? 3 : 6;
  g.capital -= 1;
  s.lastOutreachTurn = g.turn;
  s.outreach[id] = g.turn;
  recordChange(g, VOTER_BLOCS.find((x) => x.id === id)!.name, 'outreach', d);
  return { ok: true, text: 'Town hall held.' };
}

export interface PolicyInteraction { id: string; name: string; text: string; effects: Partial<Record<PolicyEffect, number>> }
export function policyInteractions(g: GameState): PolicyInteraction[] {
  return interactionsFor(viewVoters(g).active.filter((a) => a.applied));
}
function interactionsFor(active: ActivePolicy[]): PolicyInteraction[] {
  const out: PolicyInteraction[] = [];
  const has = (area: PolicyArea) => active.some((a) => a.area === area);
  if (has('energy') && (has('work') || has('housing'))) {
    out.push({ id: 'construction', name: 'Shared workforce and investment', text: 'Energy and construction or training programs reinforce each other.', effects: { growth: 0.03, manufacturing: 0.1 } });
  }
  if (active.filter((a) => a.costBn >= 60).length >= 2) {
    out.push({ id: 'stimulus', name: 'Combined spending pressure', text: 'Several costly programs add demand at the same time and increase inflation.', effects: { inflation: 0.03 } });
  }
  if (active.filter((a) => a.costBn < 0).length >= 2 || (active.some((a) => a.policyId === 'tax-balance') && active.some((a) => a.costBn < 0 && a.policyId !== 'tax-balance'))) {
    out.push({ id: 'tightening', name: 'Combined budget restraint', text: 'Savings reinforce each other, but also reduce consumer spending.', effects: { consumers: -0.3, inflation: -0.015 } });
  }
  if (active.some((a) => a.policyId === 'immigration-expand') && active.some((a) => a.area === 'work' && a.policyId !== 'work-standards')) {
    out.push({ id: 'labor-supply', name: 'Broader labor supply', text: 'Work programs and additional legal workers ease hiring pressures.', effects: { unemployment: -0.01, business: 0.2 } });
  }
  if (active.some((a) => a.policyId === 'immigration-enforce') && active.some((a) => a.policyId === 'work-standards')) {
    out.push({ id: 'labor-cost', name: 'Combined labor costs', text: 'Stricter hiring enforcement and higher wages raise costs for employers together.', effects: { business: -0.4, inflation: 0.01 } });
  }
  return out;
}

export function previewInteractions(g: GameState, preview: PolicyPreview): PolicyInteraction[] {
  const a: ActivePolicy = {
    policyId: preview.policy.id, area: preview.policy.area, plan: preview.plan,
    adoptedTurn: g.turn, startTurn: g.turn, endTurn: g.turn + POLICY_MONTHS,
    costBn: preview.costBn, applied: true, effects: preview.effects, voters: preview.voters,
  };
  return interactionsFor([...viewVoters(g).active, a]);
}

function applyPolicyEffects(g: GameState, e: Partial<Record<PolicyEffect, number>>) {
  const ec = g.economy;
  ec.shock += e.growth ?? 0;
  ec.inflation = clamp(ec.inflation + (e.inflation ?? 0), -2, 15);
  ec.unemployment = clamp(ec.unemployment + (e.unemployment ?? 0), 2.5, 18);
  ec.housingAfford = clamp(ec.housingAfford + (e.housing ?? 0), 30, 140);
  ec.businessConf = clamp(ec.businessConf + (e.business ?? 0), 40, 140);
  ec.consumerConf = clamp(ec.consumerConf + (e.consumers ?? 0), 40, 140);
  ec.manufacturing = clamp(ec.manufacturing + (e.manufacturing ?? 0), 35, 65);
  ec.energyPrice = clamp(ec.energyPrice + (e.energy ?? 0), 20, 200);
  g.stability = clamp(g.stability + (e.stability ?? 0), 0, 100);
  g.congressRel = clamp(g.congressRel + (e.congress ?? 0), -50, 50);
}

export function stepVoters(g: GameState): void {
  const s = g.voters;
  if (!s) return;
  for (const a of [...s.active]) {
    startPolicy(g, a);
    if (g.turn >= a.endTurn) {
      removePolicy(g, a);
      addLog(g, 'Policy completed: ' + (DEEP_POLICIES.find((p) => p.id === a.policyId)?.name ?? a.policyId) + '.');
    }
  }
  for (const id of BLOC_IDS) {
    let v = s.approval[id];
    v += (50 - v) * 0.04;
    for (const a of s.active) if (a.applied) v += a.voters[id] * 0.04;
    if (g.shutdown) v -= 0.3;
    s.approval[id] = r1(clamp(v, 0, 100));
  }
  for (const a of s.active) if (a.applied) applyPolicyEffects(g, a.effects);
  for (const x of policyInteractions(g)) applyPolicyEffects(g, x.effects);
}

/** Migrate older saves and repair incomplete voter data without changing an existing valid game. */
export function migrateVoters(g: GameState): void {
  const raw = g.voters as unknown;
  if (!raw || typeof raw !== 'object') { g.voters = initialVoters(); return; }
  const s = raw as Partial<VoterState>;
  const fresh = initialVoters();
  for (const id of BLOC_IDS) {
    const v = s.approval?.[id];
    if (typeof v === 'number' && Number.isFinite(v)) fresh.approval[id] = r1(clamp(v, 0, 100));
  }
  if (Array.isArray(s.active)) {
    fresh.active = s.active.filter((a) => a && DEEP_POLICIES.some((p) => p.id === a.policyId) && a.plan && a.effects && a.voters && Number.isFinite(a.costBn));
  }
  if (Array.isArray(s.history)) fresh.history = s.history.filter((h) => h && h.deltas && typeof h.title === 'string').slice(0, 12);
  if (s.cooldowns && typeof s.cooldowns === 'object') fresh.cooldowns = s.cooldowns;
  if (s.outreach && typeof s.outreach === 'object') fresh.outreach = s.outreach;
  if (typeof s.lastOutreachTurn === 'number') fresh.lastOutreachTurn = s.lastOutreachTurn;
  if (typeof s.adopted === 'number' && Number.isFinite(s.adopted)) fresh.adopted = s.adopted;
  g.voters = fresh;
}
