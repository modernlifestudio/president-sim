import type { GameState } from '../types';
import { clamp, makeRng, next, pick } from '../rng';
import { applyEffects, log } from '../core';
import { addHeadline } from '../retention';
import { b3 } from '../build3';
import { getAllScenarios, getScenario } from './registry'; import { recordLegacyDecision } from '../dynasty';
import type {
  ActiveScenario,
  LeadershipTrait,
  LegacyTitleResult,
  ResolutionKind,
  ScenarioDecisionReport,
  ScenarioDef,
  ScenarioEffect,
  ScenarioExpansionState,
  ScenarioOption,
  ScenarioRarity,
  ScenarioStage,
  SecretIntelBriefing,
  WorldDevelopment,
} from './types';

const RARITY_WEIGHT: Record<ScenarioRarity, number> = {
  common: 10,
  uncommon: 6,
  rare: 3,
  very_rare: 1.5,
  legendary: 0.65,
};

const MAX_ACTIVE_SCENARIOS = 3;

const DEFAULT_EXTRA_ACTORS: ScenarioExpansionState['extraActors'] = {
  taiwan: { name: 'Taiwan', relation: 68, tension: 55, ally: true, stability: 78 },
  iran: { name: 'Iran', relation: -65, tension: 68, ally: false, stability: 48 },
  israel: { name: 'Israel', relation: 72, tension: 58, ally: true, stability: 66 },
  saudi: { name: 'Saudi Arabia', relation: 34, tension: 35, ally: false, stability: 64 },
  ukraine: { name: 'Ukraine', relation: 64, tension: 60, ally: true, stability: 52 },
  pakistan: { name: 'Pakistan', relation: 12, tension: 48, ally: false, stability: 44 },
  turkey: { name: 'Turkey', relation: 25, tension: 42, ally: true, stability: 58 },
  venezuela: { name: 'Venezuela', relation: -45, tension: 40, ally: false, stability: 38 },
  cuba: { name: 'Cuba', relation: -40, tension: 35, ally: false, stability: 46 },
  philippines: { name: 'Philippines', relation: 62, tension: 45, ally: true, stability: 65 },
  egypt: { name: 'Egypt', relation: 35, tension: 38, ally: false, stability: 56 },
  belarus: { name: 'Belarus', relation: -50, tension: 46, ally: false, stability: 48 },
};

/** Lazily initialize or retrieve the Scenario Expansion state on GameState. Preserves older saves. */
export function scx(g: GameState): ScenarioExpansionState {
  const host = g as GameState & { scx?: ScenarioExpansionState };
  if (host.scx) return host.scx;
  const seed = ((g.settings?.seed ?? 1) ^ 0x5c3a91) >>> 0;
  const extraActors: ScenarioExpansionState['extraActors'] = {};
  for (const [k, v] of Object.entries(DEFAULT_EXTRA_ACTORS)) extraActors[k] = { ...v };
  const init: ScenarioExpansionState = {
    v: 1,
    rng: makeRng(seed || 77),
    active: [],
    scheduled: [],
    delayed: [],
    completed: [],
    prevented: [],
    metrics: {
      allianceCohesion: 68,
      intlReputation: 66,
      publicTrust: 58,
      humanitarian: 64,
      environment: 56,
      militaryReadiness: 72,
    },
    personality: {
      diplomacy: 50,
      hawkishness: 50,
      reliability: 70,
      pragmatism: 55,
      unilateralism: 40,
      brokenAgreements: 0,
      mediatedDeals: 0,
      militaryThreats: 0,
      styleLabel: 'Balanced Statesman',
    },
    intel: {
      investmentLevel: 1,
      accuracyBonus: 0,
      briefings: [],
      falseAlertsCaught: 0,
      misinformationSuffered: 0,
    },
    world: {
      developments: [],
      alliances: [],
      wars: [],
      risingPowers: [],
      lastTurn: -1,
    },
    extraActors,
    legacyTags: [],
    lastReport: null,
  };
  host.scx = init;
  return init;
}

function getActorStats(g: GameState, actorId: string): { relation: number; tension: number; ally: boolean; stability: number } {
  const f = g.foreign.find((x) => x.id === actorId);
  const s3 = b3(g);
  if (f) {
    return {
      relation: f.relation,
      tension: s3.security.tension[actorId] ?? 40,
      ally: f.ally,
      stability: f.stability,
    };
  }
  const ex = scx(g).extraActors[actorId];
  if (ex) return ex;
  return { relation: 10, tension: 40, ally: false, stability: 60 };
}

function adjustActor(g: GameState, actorId: string, relDelta: number, tensionDelta: number): void {
  const f = g.foreign.find((x) => x.id === actorId);
  const s3 = b3(g);
  if (f) {
    if (relDelta) f.relation = clamp(f.relation + relDelta, -100, 100);
    if (tensionDelta) s3.security.tension[actorId] = clamp((s3.security.tension[actorId] ?? 40) + tensionDelta, 0, 100);
    return;
  }
  const ex = scx(g).extraActors[actorId];
  if (ex) {
    if (relDelta) ex.relation = clamp(ex.relation + relDelta, -100, 100);
    if (tensionDelta) ex.tension = clamp(ex.tension + tensionDelta, 0, 100);
  }
}

function updatePersonalityLabel(p: ScenarioExpansionState['personality']): void {
  if (p.brokenAgreements >= 3 || p.reliability < 40) {
    p.styleLabel = 'Unpredictable Disruptor';
  } else if (p.diplomacy >= 68 && p.mediatedDeals >= 2) {
    p.styleLabel = 'Master Diplomat';
  } else if (p.hawkishness >= 68 && p.militaryThreats >= 2) {
    p.styleLabel = 'Iron Hawk';
  } else if (p.unilateralism >= 64) {
    p.styleLabel = 'America-First Unilateralist';
  } else if (p.pragmatism >= 65) {
    p.styleLabel = 'Pragmatic Dealmaker';
  } else {
    p.styleLabel = 'Balanced Statesman';
  }
}

function applyTrait(g: GameState, trait: LeadershipTrait, delta = 1): void {
  const p = scx(g).personality;
  const step = delta * 4;
  switch (trait) {
    case 'diplomat':
      p.diplomacy = clamp(p.diplomacy + step, 0, 100);
      p.reliability = clamp(p.reliability + Math.round(step * 0.6), 0, 100);
      p.unilateralism = clamp(p.unilateralism - Math.round(step * 0.4), 0, 100);
      p.mediatedDeals += 1;
      break;
    case 'hawk':
      p.hawkishness = clamp(p.hawkishness + step, 0, 100);
      p.militaryThreats += 1;
      p.diplomacy = clamp(p.diplomacy - Math.round(step * 0.3), 0, 100);
      break;
    case 'dealmaker':
      p.pragmatism = clamp(p.pragmatism + step, 0, 100);
      p.diplomacy = clamp(p.diplomacy + Math.round(step * 0.3), 0, 100);
      break;
    case 'unilateralist':
      p.unilateralism = clamp(p.unilateralism + step, 0, 100);
      p.reliability = clamp(p.reliability - Math.round(step * 0.7), 0, 100);
      p.brokenAgreements += 1;
      break;
    case 'reformer':
      p.pragmatism = clamp(p.pragmatism + Math.round(step * 0.5), 0, 100);
      p.reliability = clamp(p.reliability + Math.round(step * 0.4), 0, 100);
      break;
    case 'cautious':
      p.pragmatism = clamp(p.pragmatism + Math.round(step * 0.6), 0, 100);
      p.hawkishness = clamp(p.hawkishness - Math.round(step * 0.4), 0, 100);
      break;
  }
  updatePersonalityLabel(p);
}

/** Apply ScenarioEffects onto both core GameState and ScenarioExpansionState, factoring in presidential personality. */
export function applyScenarioEffects(g: GameState, effects: ScenarioEffect[]): { label: string; delta: number; good: boolean }[] {
  const st = scx(g);
  const p = st.personality;
  const changes: { label: string; delta: number; good: boolean }[] = [];
  const coreEffects: ScenarioEffect[] = [];

  for (const e of effects) {
    // Personality modifier on diplomatic / alliance effects
    let relMod = 1;
    if (e.rel && e.v > 0) {
      if (p.reliability < 45) relMod = 0.65;
      else if (p.diplomacy >= 65) relMod = 1.25;
    }
    if (e.rel && e.v < 0 && p.hawkishness >= 68) {
      relMod = 1.15;
    }

    if (e.s) {
      coreEffects.push(e);
      const badUp = e.s === 'inflation' || e.s === 'unemployment' || e.s === 'scandal' || e.s === 'deficitBn' || e.s === 'energyPrice';
      changes.push({ label: statLabel(e.s), delta: Math.round(e.v * 10) / 10, good: badUp ? e.v < 0 : e.v > 0 });
    }
    if (e.rel) {
      const scaled = Math.round(e.v * relMod);
      if (g.foreign.some((f) => f.id === e.rel)) {
        coreEffects.push({ rel: e.rel, v: scaled });
      } else {
        adjustActor(g, e.rel, scaled, 0);
      }
      changes.push({ label: actorLabel(g, e.rel) + ' relations', delta: scaled, good: scaled > 0 });
    }
    if (e.tension) {
      if (g.foreign.some((f) => f.id === e.tension)) {
        coreEffects.push({ tension: e.tension, v: e.v });
      } else {
        adjustActor(g, e.tension, 0, e.v);
      }
      changes.push({ label: actorLabel(g, e.tension) + ' tension', delta: e.v, good: e.v < 0 });
    }
    if (e.faction) {
      coreEffects.push({ faction: e.faction, v: e.v });
    }
    if (e.allianceCohesion) {
      let ac = e.allianceCohesion;
      if (ac > 0 && p.reliability < 45) ac = Math.round(ac * 0.7);
      if (ac < 0 && p.unilateralism > 65) ac = Math.round(ac * 1.2);
      st.metrics.allianceCohesion = clamp(st.metrics.allianceCohesion + ac, 0, 100);
      changes.push({ label: 'Alliance cohesion', delta: ac, good: ac > 0 });
    }
    if (e.intlReputation) {
      st.metrics.intlReputation = clamp(st.metrics.intlReputation + e.intlReputation, 0, 100);
      changes.push({ label: 'International reputation', delta: e.intlReputation, good: e.intlReputation > 0 });
    }
    if (e.publicTrust) {
      st.metrics.publicTrust = clamp(st.metrics.publicTrust + e.publicTrust, 0, 100);
      changes.push({ label: 'Public trust', delta: e.publicTrust, good: e.publicTrust > 0 });
    }
    if (e.humanitarian) {
      st.metrics.humanitarian = clamp(st.metrics.humanitarian + e.humanitarian, 0, 100);
      changes.push({ label: 'Humanitarian standing', delta: e.humanitarian, good: e.humanitarian > 0 });
    }
    if (e.environment) {
      st.metrics.environment = clamp(st.metrics.environment + e.environment, 0, 100);
      changes.push({ label: 'Environmental outlook', delta: e.environment, good: e.environment > 0 });
    }
    if (e.militaryReadiness) {
      st.metrics.militaryReadiness = clamp(st.metrics.militaryReadiness + e.militaryReadiness, 0, 100);
      changes.push({ label: 'Military readiness', delta: e.militaryReadiness, good: e.militaryReadiness > 0 });
    }
    if (e.defenseSpendBn) {
      g.budget.defence = clamp(g.budget.defence + e.defenseSpendBn, 300, 1600);
      changes.push({ label: 'Defense spending ($bn)', delta: e.defenseSpendBn, good: e.defenseSpendBn <= 0 });
    }
    if (e.trait) {
      applyTrait(g, e.trait, e.traitDelta ?? 1);
    }
  }

  if (coreEffects.length) applyEffects(g, coreEffects);
  return changes;
}

function statLabel(s: string): string {
  const map: Record<string, string> = {
    approval: 'Approval',
    capital: 'Political capital',
    funds: 'Campaign funds',
    gdpGrowth: 'GDP growth',
    inflation: 'Inflation',
    unemployment: 'Unemployment',
    deficitBn: 'Deficit ($bn)',
    consumerConf: 'Consumer confidence',
    businessConf: 'Business confidence',
    stockIndex: 'Markets',
    energyPrice: 'Energy costs',
    stability: 'Stability',
    cyber: 'Cyber defense',
    intel: 'Intelligence',
    partyUnity: 'Party unity',
    integrity: 'Integrity',
    scandal: 'Scandal',
    media: 'Media standing',
    congressRel: 'Congressional support',
    housingAfford: 'Housing affordability',
    manufacturing: 'Manufacturing',
  };
  return map[s] ?? s;
}

function actorLabel(g: GameState, id: string): string {
  const f = g.foreign.find((x) => x.id === id);
  if (f) return f.name;
  return scx(g).extraActors[id]?.name ?? id;
}

/** Calculate dynamic scenario probability weight based on rarity, world state, difficulty, and personality. */
export function scenarioWeight(g: GameState, def: ScenarioDef): number {
  const st = scx(g);
  if (st.active.some((a) => a.scenarioId === def.id)) return 0;

  const prev = st.completed.find((c) => c.scenarioId === def.id);
  if (prev) {
    if (!def.canReturn) return 0;
    if (prev.canReturnAfterTurn && g.turn < prev.canReturnAfterTurn) return 0;
  }

  let w = RARITY_WEIGHT[def.rarity];
  const d = def.weightDrivers;
  const s3 = b3(g);
  const atWar = s3.security.wars.some((war) => !war.ended);

  if (d) {
    if (d.requiresWar && !atWar) w *= 0.25;
    if (d.requiresWar && atWar) w *= 2.4;

    if (d.highTensionActors?.length) {
      let maxT = 0;
      for (const a of d.highTensionActors) maxT = Math.max(maxT, getActorStats(g, a).tension);
      if (maxT >= 75) w *= 2.3;
      else if (maxT >= 55) w *= 1.45;
      else if (maxT < 30) w *= 0.55;
    }

    if (d.lowRelationActors?.length) {
      let minR = 100;
      for (const a of d.lowRelationActors) minR = Math.min(minR, getActorStats(g, a).relation);
      if (minR <= -30) w *= 2.0;
      else if (minR <= 10) w *= 1.3;
      else if (minR >= 60) w *= 0.45; // Good relations lower betrayal risk, though never 0
    }

    if (d.economicStress) {
      const stress = g.economy.inflation > 4.2 || g.economy.unemployment > 5.8 || g.economy.gdpGrowth < 0.8 || g.economy.debtToGdp > 120;
      w *= stress ? 2.1 : 0.65;
    }

    if (d.lowApproval) {
      w *= g.approval < 42 ? 2.0 : g.approval > 58 ? 0.55 : 1.0;
    }

    if (d.domesticInstability) {
      w *= g.stability < 50 || g.scandal > 35 ? 2.1 : 0.7;
    }

    if (d.highRelationsBonus) {
      w *= st.metrics.intlReputation >= 65 && st.personality.diplomacy >= 55 ? 1.85 : 0.85;
    }
  }

  // Personality influence: breaking agreements raises alliance betrayal risk; diplomat gets more mediation opportunities
  if (def.category === 'allies_betrayal' && st.personality.brokenAgreements >= 2) {
    w *= 1.6;
  }
  if (def.category === 'diplomatic_opportunity' && st.personality.diplomacy >= 65) {
    w *= 1.5;
  }
  if (def.category === 'extreme_rare' && g.turn < 12) {
    w *= 0.35; // Keep legendary/extreme crises rarer in the opening year
  }

  // Difficulty scaling
  const diffMul = g.settings.difficulty === 'hardcore' ? 1.25 : g.settings.difficulty === 'accessible' ? 0.85 : 1.0;
  return Math.max(0.05, w * diffMul);
}

function checkPrevented(g: GameState, def: ScenarioDef): boolean {
  const rule = def.preventableBy;
  if (!rule) return false;
  const st = scx(g);
  let val = 0;
  switch (rule.metric) {
    case 'intel': val = g.intel + st.intel.accuracyBonus; break;
    case 'diplomacy': val = (st.metrics.intlReputation + st.metrics.allianceCohesion) / 2; break;
    case 'readiness': val = st.metrics.militaryReadiness; break;
    case 'economy': val = clamp(60 + g.economy.gdpGrowth * 8 - g.economy.inflation * 3, 0, 100); break;
    case 'cyber': val = g.cyber; break;
    case 'stability': val = g.stability; break;
  }
  if (val < rule.threshold) return false;
  const preventChance = clamp(0.18 + (val - rule.threshold) * 0.012, 0.18, 0.45);
  return next(st.rng) < preventChance;
}

/** Manually or automatically activate a scenario by ID. */
export function triggerScenario(g: GameState, scenarioId: string, sourceChain?: string): ActiveScenario | null {
  const def = getScenario(scenarioId);
  if (!def) return null;
  const st = scx(g);
  if (st.active.some((a) => a.scenarioId === scenarioId)) return null;

  // Check prevention (only for organic non-forced triggers when no chain forced it)
  if (!sourceChain && checkPrevented(g, def)) {
    st.prevented.unshift({
      scenarioId: def.id,
      name: def.name,
      turn: g.turn,
      reason: def.preventableBy!.description,
    });
    if (st.prevented.length > 30) st.prevented.length = 30;
    log(g, 'Crisis prevented before escalation: ' + def.name + ' (' + def.preventableBy!.description + ').');
    return null;
  }

  // Secret intelligence confidence calculation
  const intelFactor = (g.intel - 55) * 0.25 + st.intel.accuracyBonus;
  const jitter = Math.round((next(st.rng) - 0.5) * 16);
  const confidence = Math.round(clamp(def.baseIntelConfidence + intelFactor + jitter, 25, 96));
  const errorProb = clamp((100 - confidence) / 210, 0.03, 0.38);
  const intelMisleading = next(st.rng) < errorProb;
  const intelPlanted = intelMisleading && next(st.rng) < 0.45;

  const active: ActiveScenario = {
    scenarioId: def.id,
    startedTurn: g.turn,
    stage: 1,
    branch: 'initial',
    escalationScore: 0,
    intelConfidence: confidence,
    intelMisleading,
    intelPlanted,
    turnsInStage: 0,
    awaitingDecision: true,
    sourceChain,
    decisionsMade: [],
  };

  st.active.push(active);
  addHeadline(g, def.category === 'diplomatic_opportunity' ? 'windfall' : 'crisis', 'BREAKING: ' + def.name.toUpperCase());
  log(g, 'Scenario briefing received: ' + def.name + ' (Confidence ' + confidence + '%).');
  return active;
}

/** Return the active stage definition (Stage 1 initial, or Stage 2 escalation/resolution) for an active scenario. */
export function getActiveStage(def: ScenarioDef, active: ActiveScenario): ScenarioStage {
  if (active.branch === 'escalation') return def.escalationStage;
  if (active.branch === 'resolution') return def.resolutionStage;
  return {
    stage: 1,
    headline: 'BREAKING: ' + def.name.toUpperCase(),
    situation: def.initialSituation,
    intelBriefing: def.intelBriefing,
    intelUncertainty: def.intelUncertainty,
    intelRecommendation: def.intelRecommendation,
    options: def.options,
  };
}

/** Choose an option on an active scenario briefing. */
export function decideScenario(g: GameState, scenarioId: string, optionId: string): ScenarioDecisionReport | null {
  const st = scx(g);
  const idx = st.active.findIndex((a) => a.scenarioId === scenarioId);
  if (idx < 0) return null;
  const active = st.active[idx];
  const def = getScenario(scenarioId);
  if (!def) return null;

  const stage = getActiveStage(def, active);
  const opt: ScenarioOption | undefined = stage.options.find((o) => o.id === optionId);
  if (!opt) return null;

  active.decisionsMade.push(opt.id);
  active.awaitingDecision = false;
  active.escalationScore += opt.escalationDelta;

  const statChanges = applyScenarioEffects(g, opt.effects);
  if (opt.traitTag && !opt.effects.some((e) => e.trait === opt.traitTag)) {
    applyTrait(g, opt.traitTag, 1);
  }

  // Reveal whether intelligence was misleading or planted
  let intelRevealed: string | undefined;
  if (active.intelMisleading) {
    if (st.intel.investmentLevel >= 3 && next(st.rng) < 0.45) {
      st.intel.falseAlertsCaught += 1;
      intelRevealed = 'Counterintelligence flagged flaws in the earlier report in time, blunting the worst of the intelligence error.';
    } else {
      st.intel.misinformationSuffered += 1;
      intelRevealed = active.intelPlanted
        ? 'Later review reveals parts of the initial intelligence were deliberately planted by a foreign service, complicating execution.'
        : 'Subsequent reporting shows the initial intelligence estimate was off the mark, adding friction to the response.';
      g.approval = clamp(g.approval - 1, 5, 95);
      st.metrics.publicTrust = clamp(st.metrics.publicTrust - 2, 0, 100);
    }
    active.intelMisleading = false;
  }

  // Queue delayed consequences
  for (const d of opt.delayed ?? []) {
    st.delayed.push({
      dueTurn: g.turn + Math.max(1, d.delayMonths),
      sourceId: def.id,
      label: def.name,
      summary: d.summary,
      effects: d.effects,
      headline: d.headline,
    });
  }

  // Schedule chained scenarios
  const possibleFollowUps: string[] = [];
  for (const tr of opt.triggers ?? []) {
    const targetDef = getScenario(tr.scenarioId);
    if (!targetDef) continue;
    possibleFollowUps.push(targetDef.name);
    if (next(st.rng) <= tr.probability) {
      st.scheduled.push({
        scenarioId: tr.scenarioId,
        dueTurn: g.turn + Math.max(1, tr.delayMonths),
        sourceId: def.id,
        reason: tr.reason ?? 'Triggered by decision during ' + def.name,
      });
    }
  }

  if (opt.legacyTag && !st.legacyTags.includes(opt.legacyTag)) {
    st.legacyTags.push(opt.legacyTag);
  }

  // Determine whether scenario resolves now or advances to stage 2
  let resolved = false;
  let outcome: ResolutionKind | undefined = opt.resolves;
  let newDevelopments = '';

  if (active.stage >= 2 || opt.resolves) {
    resolved = true;
    outcome = opt.resolves ?? (active.escalationScore >= 1 ? 'stalemate' : 'peaceful');
    st.active.splice(idx, 1);
    const existing = st.completed.find((c) => c.scenarioId === def.id);
    const returnTurn = def.canReturn ? g.turn + 18 + Math.floor(next(st.rng) * 18) : undefined;
    if (existing) {
      existing.resolvedTurn = g.turn;
      existing.outcome = outcome;
      existing.summary = opt.label;
      existing.timesOccurred += 1;
      existing.canReturnAfterTurn = returnTurn;
    } else {
      st.completed.unshift({
        scenarioId: def.id,
        name: def.name,
        category: def.category,
        startedTurn: active.startedTurn,
        resolvedTurn: g.turn,
        outcome,
        summary: opt.label,
        timesOccurred: 1,
        canReturnAfterTurn: returnTurn,
      });
    }
    g.stats.crisesResolved += 1;
    newDevelopments = 'Scenario resolved (' + outcome + '). ' + (def.canReturn ? 'Underlying tensions could resurface later in your presidency.' : 'This chapter is closed.');
    log(g, def.name + ' resolved (' + outcome + '): ' + opt.label);
  } else {
    // Advance to Stage 2 next month
    active.stage = 2;
    active.branch = opt.escalationDelta >= 1 ? 'escalation' : 'resolution';
    active.nextStageTurn = g.turn + 1;
    active.turnsInStage = 0;
    newDevelopments =
      active.branch === 'escalation'
        ? 'The situation is escalating. Expect an urgent Stage 2 briefing next month.'
        : 'An opening for settlement is forming. Expect a Stage 2 briefing next month.';
    log(g, def.name + ' — Stage 1 decision: ' + opt.label);
  }

  recordLegacyDecision(g, { kind: 'scenario', scenarioId: def.id, title: def.name, choice: opt.label, weight: 9 });
  const report: ScenarioDecisionReport = {
    scenarioId: def.id,
    scenarioName: def.name,
    optionId: opt.id,
    optionLabel: opt.label,
    immediateSummary: opt.benefits,
    statChanges,
    internationalReaction: opt.internationalReaction,
    publicReaction: opt.publicReaction,
    newDevelopments,
    possibleFollowUps,
    resolved,
    outcome,
    intelRevealed,
  };
  st.lastReport = report;
  return report;
}

/** Invest political capital and funding into Secret Intelligence capabilities to improve briefing accuracy. */
export function investIntelligence(g: GameState): { ok: boolean; text: string } {
  const st = scx(g);
  if (st.intel.investmentLevel >= 5) return { ok: false, text: 'Intelligence capabilities are already at maximum modernization.' };
  const capCost = 2;
  if (g.capital < capCost) return { ok: false, text: 'Requires ' + capCost + ' Political Capital.' };
  g.capital = clamp(g.capital - capCost, 0, 40);
  g.budget.other += 12;
  g.intel = clamp(g.intel + 4, 0, 100);
  st.intel.investmentLevel += 1;
  st.intel.accuracyBonus += 6;
  log(g, 'Expanded secret intelligence capabilities (Level ' + st.intel.investmentLevel + ', +' + st.intel.accuracyBonus + '% accuracy).');
  return { ok: true, text: 'Intelligence capabilities upgraded to Level ' + st.intel.investmentLevel + '. Confidence and disinformation detection improved.' };
}

const WORLD_EVENTS: Omit<WorldDevelopment, 'id' | 'turn'>[] = [
  {
    headline: 'China and India sign sweeping regional trade framework',
    detail: 'Beijing and New Delhi unexpectedly lower bilateral tariffs across manufacturing and energy, shifting Asian supply chains without Washington at the table.',
    kind: 'trade',
    actors: ['china', 'india'],
  },
  {
    headline: 'Russia and Iran formalize strategic defense and energy pact',
    detail: 'Moscow and Tehran announce joint maritime patrols, arms coproduction, and sanctions-evading banking corridors.',
    kind: 'alliance',
    actors: ['russia', 'iran'],
  },
  {
    headline: 'Border conflict erupts between rival regional powers',
    detail: 'Two regional militaries clash over disputed territory without requesting American mediation, rattling global energy and shipping markets.',
    kind: 'war',
    actors: ['mideast', 'africa'],
  },
  {
    headline: 'Key European ally elects a sharp foreign-policy realignment government',
    detail: 'A new coalition takes power promising greater strategic autonomy and a cooler posture toward Washington.',
    kind: 'regime',
    actors: ['eu'],
  },
  {
    headline: 'Major international bloc suffers high-profile member withdrawals',
    detail: 'Three member states suspend participation in a longstanding multilateral organization, weakening global coordination.',
    kind: 'institution',
    actors: ['eu', 'latam'],
  },
  {
    headline: 'Emerging economy surges into global industrial powerhouse',
    detail: 'Rapid infrastructure, semiconductor assembly, and capital inflows lift an underestimated nation into the top tier of world trade.',
    kind: 'power',
    actors: ['india', 'latam'],
  },
  {
    headline: 'Gulf powers launch independent sovereign investment corridor',
    detail: 'Middle Eastern wealth funds redirect hundreds of billions into Asian and African ports, diluting Western financial leverage.',
    kind: 'trade',
    actors: ['saudi', 'mideast'],
  },
  {
    headline: 'East Asian neighbors negotiate trilateral maritime hotline',
    detail: 'Regional capitals build their own de-escalation channel independently of U.S. diplomatic initiatives.',
    kind: 'alliance',
    actors: ['japan', 'skorea', 'china'],
  },
];

function stepIndependentWorld(g: GameState): void {
  const st = scx(g);
  if (st.world.lastTurn === g.turn) return;
  st.world.lastTurn = g.turn;

  // ~22% chance each month that an autonomous world event happens even when the president does nothing
  if (next(st.rng) > 0.22) return;

  const tpl = pick(st.rng, WORLD_EVENTS);
  const dev: WorldDevelopment = {
    ...tpl,
    id: 'wd-' + g.turn + '-' + st.world.developments.length,
    turn: g.turn,
  };
  st.world.developments.unshift(dev);
  if (st.world.developments.length > 16) st.world.developments.length = 16;

  if (dev.kind === 'alliance' && !st.world.alliances.includes(dev.headline)) st.world.alliances.push(dev.headline);
  if (dev.kind === 'war' && !st.world.wars.includes(dev.headline)) st.world.wars.push(dev.headline);
  if (dev.kind === 'power' && !st.world.risingPowers.includes(dev.headline)) st.world.risingPowers.push(dev.headline);

  for (const a of dev.actors) {
    if (dev.kind === 'war') adjustActor(g, a, 0, 5);
    if (dev.kind === 'regime') adjustActor(g, a, -4, 3);
    if (dev.kind === 'alliance') adjustActor(g, a, -2, 3);
  }
  log(g, 'World development: ' + dev.headline + '.');
}

const INTEL_TEMPLATES: { headline: string; detail: string; baseConf: number; actorId: string; relatedScenarioId?: string }[] = [
  {
    headline: 'Foreign ministry preparing major diplomatic announcement',
    detail: 'Signals intercepts suggest a rival capital is drafting a surprise diplomatic initiative that could reshape regional alignments.',
    baseConf: 86,
    actorId: 'china',
    relatedScenarioId: 'sc-007-china-russia-alliance',
  },
  {
    headline: 'Adversary weighing military escalation along contested corridor',
    detail: 'Satellite imagery shows logistics staging and reserve call-ups, though analysts disagree on whether this is an exercise or preparation for action.',
    baseConf: 65,
    actorId: 'russia',
    relatedScenarioId: 'sc-018-russia-nato-war',
  },
  {
    headline: 'Close ally may be negotiating a secret bilateral agreement',
    detail: 'A single human source reports backchannel talks that could undercut U.S. trade and defense leverage.',
    baseConf: 34,
    actorId: 'eu',
    relatedScenarioId: 'sc-048-secret-alliance',
  },
  {
    headline: 'Covert cyber unit probing critical U.S. payment networks',
    detail: 'Network sensors detected unusual reconnaissance traffic routed through third-country servers.',
    baseConf: 74,
    actorId: 'china',
    relatedScenarioId: 'sc-004-chinese-cyberattack',
  },
  {
    headline: 'Regional power accelerating sensitive nuclear work',
    detail: 'Overhead imagery and procurement tracking indicate undeclared centrifuge activity, though ground confirmation is lacking.',
    baseConf: 60,
    actorId: 'iran',
    relatedScenarioId: 'sc-010-iranian-nuclear-crisis',
  },
];

function stepSecretIntelligence(g: GameState): void {
  const st = scx(g);
  // Verify older briefings after 3 months
  for (const b of st.intel.briefings) {
    if (!b.verified && g.turn - b.turn >= 3) {
      b.verified = true;
      if (!b.actuallyTrue) {
        if (b.plantedMisinformation) st.intel.misinformationSuffered += 1;
        else st.intel.falseAlertsCaught += 1;
      }
    }
  }

  // Generate a new secret intelligence briefing ~28% of months
  if (next(st.rng) > 0.28) return;
  const tpl = pick(st.rng, INTEL_TEMPLATES);
  const conf = Math.round(clamp(tpl.baseConf + st.intel.accuracyBonus + (next(st.rng) - 0.5) * 14, 20, 96));
  const actuallyTrue = next(st.rng) < conf / 100;
  const planted = !actuallyTrue && next(st.rng) < 0.5;
  const briefing: SecretIntelBriefing = {
    id: 'int-' + g.turn + '-' + st.intel.briefings.length,
    turn: g.turn,
    headline: tpl.headline,
    detail: tpl.detail,
    confidence: conf,
    actuallyTrue,
    plantedMisinformation: planted,
    verified: false,
    actorId: tpl.actorId,
    relatedScenarioId: tpl.relatedScenarioId,
  };
  st.intel.briefings.unshift(briefing);
  if (st.intel.briefings.length > 10) st.intel.briefings.length = 10;
}

/** Monthly step for the Scenario Expansion engine, called inside advanceTurn. */
export function stepScenarioExpansion(g: GameState): void {
  if (g.office !== 'president') return;
  const st = scx(g);

  // 1. Fire due delayed consequences
  const dueDelayed = st.delayed.filter((d) => d.dueTurn <= g.turn);
  st.delayed = st.delayed.filter((d) => d.dueTurn > g.turn);
  for (const d of dueDelayed) {
    applyScenarioEffects(g, d.effects);
    if (d.headline) addHeadline(g, 'leak', d.headline);
    log(g, 'Delayed consequence (' + d.label + '): ' + d.summary);
  }

  // 2. Advance active scenarios awaiting Stage 2
  for (const a of st.active) {
    a.turnsInStage += 1;
    if (!a.awaitingDecision && a.nextStageTurn !== undefined && g.turn >= a.nextStageTurn) {
      a.awaitingDecision = true;
      a.nextStageTurn = undefined;
      const def = getScenario(a.scenarioId);
      if (def) {
        addHeadline(g, 'crisis', 'UPDATE: ' + def.name.toUpperCase() + ' — STAGE 2');
      }
    }
  }

  // 3. Fire scheduled chained scenarios
  const dueSched = st.scheduled.filter((s) => s.dueTurn <= g.turn);
  st.scheduled = st.scheduled.filter((s) => s.dueTurn > g.turn);
  for (const s of dueSched) {
    if (st.active.length < MAX_ACTIVE_SCENARIOS) {
      triggerScenario(g, s.scenarioId, s.sourceId);
    } else {
      // Defer by 1 month if 3 scenarios are already active
      st.scheduled.push({ ...s, dueTurn: g.turn + 1 });
    }
  }

  // 4. Organic weighted scenario draw (allows multiple simultaneous scenarios up to MAX_ACTIVE_SCENARIOS)
  const all = getAllScenarios();
  if (all.length > 0 && st.active.length < MAX_ACTIVE_SCENARIOS) {
    const drawProb = st.active.length === 0 ? 0.42 : st.active.length === 1 ? 0.24 : 0.12;
    if (next(st.rng) < drawProb) {
      const weighted = all.map((def) => ({ def, w: scenarioWeight(g, def) })).filter((x) => x.w > 0);
      const total = weighted.reduce((sum, x) => sum + x.w, 0);
      if (total > 0) {
        let roll = next(st.rng) * total;
        let chosen = weighted[0].def;
        for (const item of weighted) {
          roll -= item.w;
          if (roll <= 0) {
            chosen = item.def;
            break;
          }
        }
        triggerScenario(g, chosen.id);
      }
    }
  }

  // 5. Independent World and Secret Intelligence
  stepIndependentWorld(g);
  stepSecretIntelligence(g);
}

/** Compute Presidential Legacy titles reflecting major decisions, wars, economy, alliances, and scenario outcomes. */
export function computePresidentialLegacy(g: GameState): LegacyTitleResult {
  const st = scx(g);
  const s3 = b3(g);
  const titles: string[] = [];

  const lostMajorWar = s3.security.wars.some((w) => w.ended && (w.outcome === 'defeat' || w.outcome === 'withdrawal'));
  const avgGrowth = g.history.length ? g.history.reduce((a, h) => a + h.gdpGrowth, 0) / g.history.length : g.economy.gdpGrowth;
  const avgInflation = g.history.length ? g.history.reduce((a, h) => a + h.inflation, 0) / g.history.length : g.economy.inflation;

  if (st.legacyTags.includes('prevented_ww3')) {
    titles.push('The President Who Prevented World War III');
  }
  if (st.legacyTags.includes('historic_peace') || st.personality.mediatedDeals >= 4) {
    titles.push('The President Who Negotiated Historic Peace');
  }
  if (st.legacyTags.includes('destroyed_alliance') || st.metrics.allianceCohesion < 30) {
    titles.push('The President Who Destroyed an International Alliance');
  }
  if (lostMajorWar || st.legacyTags.includes('lost_major_war')) {
    titles.push('The President Who Lost a Major War');
  }
  if (st.legacyTags.includes('economic_boom') || (avgGrowth >= 3.2 && avgInflation <= 3.0 && g.economy.unemployment <= 4.2)) {
    titles.push('The President Who Created a Global Economic Boom');
  }
  if (st.legacyTags.includes('economic_collapse') || avgGrowth < 0.2 || avgInflation > 7.5 || g.economy.unemployment > 8.5) {
    titles.push('The President Who Presided Over Economic Collapse');
  }
  if (st.legacyTags.includes('transformed_intl') || (st.metrics.intlReputation >= 80 && st.metrics.allianceCohesion >= 78)) {
    titles.push('The President Who Transformed International Relations');
  }

  if (titles.length === 0) {
    if (st.completed.length >= 6 && st.metrics.intlReputation >= 65) {
      titles.push('The Crisis-Tested Statesman');
    } else if (st.personality.hawkishness >= 68) {
      titles.push('The Commander of Hard Power');
    } else if (st.personality.diplomacy >= 68) {
      titles.push('The Architect of Diplomacy');
    } else {
      titles.push('The Pragmatic Steward');
    }
  }

  const primaryTitle = titles[0];
  const summary =
    primaryTitle +
    ' · Leadership style: ' +
    st.personality.styleLabel +
    ' · ' +
    st.completed.length +
    ' global scenarios resolved, ' +
    st.prevented.length +
    ' prevented.';

  return { primaryTitle, titles, summary };
}
