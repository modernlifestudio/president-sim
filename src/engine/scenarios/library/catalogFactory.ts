import { defineScenario, eff, metaEff, rel, ten, type OptionSpec } from '../builder';
import type {
  ChainTrigger,
  ImpactLevel,
  LeadershipTrait,
  PreventionRule,
  ResolutionKind,
  ScenarioCategory,
  ScenarioDef,
  ScenarioEffect,
  ScenarioRarity,
  SeverityLevel,
  WeightDrivers,
} from '../types';

export type Archetype =
  | 'military_crisis'
  | 'diplomatic_betrayal'
  | 'domestic_crisis'
  | 'economic_shock'
  | 'tech_cyber'
  | 'natural_disaster'
  | 'opportunity'
  | 'intel_security'
  | 'extreme_global';

export interface CompactOption {
  label: string;
  benefits: string;
  risks: string;
  stance: 'firm' | 'diplomatic' | 'domestic' | 'cautious' | 'bold';
  escalationDelta: number;
  triggers?: ChainTrigger[];
  resolves?: ResolutionKind;
  legacyTag?: string;
  traitTag?: LeadershipTrait;
  extraEffects?: ScenarioEffect[];
}

export interface CompactScenario {
  number: number;
  id: string;
  name: string;
  category: ScenarioCategory;
  archetype: Archetype;
  rarity: ScenarioRarity;
  severity: SeverityLevel;
  intlImpact: ImpactLevel;
  domImpact: ImpactLevel;
  actors: string[];
  premise: string;
  why: string;
  stakes: string;
  intelKnown: string;
  intelUncertain: string;
  intelRec: string;
  baseConf: number;
  canReturn?: boolean;
  prevent?: PreventionRule;
  drivers?: WeightDrivers;
  opts: CompactOption[];
}

function buildEffects(cs: CompactScenario, o: CompactOption): {
  immediate: ScenarioEffect[];
  delayed: { delayMonths: number; summary: string; effects: ScenarioEffect[]; headline?: string }[];
  pub: string;
  intl: string;
  trait: LeadershipTrait;
} {
  const lead = cs.actors[0];
  const second = cs.actors[1];
  const immediate: ScenarioEffect[] = [...(o.extraEffects ?? [])];
  const delayed: { delayMonths: number; summary: string; effects: ScenarioEffect[]; headline?: string }[] = [];
  let pub = '';
  let intl = '';
  let trait: LeadershipTrait = o.traitTag ?? 'cautious';

  const isOpp = cs.archetype === 'opportunity';
  const isEcon = cs.archetype === 'economic_shock';
  const isDom = cs.archetype === 'domestic_crisis';
  const isDis = cs.archetype === 'natural_disaster';
  const isTech = cs.archetype === 'tech_cyber';

  if (o.stance === 'firm') {
    trait = o.traitTag ?? 'hawk';
    immediate.push(
      eff('capital', -2),
      eff('approval', isDom ? -1 : 1),
      eff('deficitBn', isEcon ? 35 : 22),
      metaEff({ intlReputation: isDom ? 0 : 2, militaryReadiness: isDom || isEcon ? 0 : -2, trait, traitDelta: 1 }),
    );
    if (lead) immediate.push(ten(lead, isOpp ? -2 : 7), rel(lead, isOpp ? 3 : -7));
    if (second) immediate.push(rel(second, isOpp ? 2 : 3));
    delayed.push({
      delayMonths: 4,
      summary: 'Your firm posture during ' + cs.name + ' set a clear precedent, though critics still point to the financial and diplomatic strain.',
      effects: [eff('stability', 2), metaEff({ intlReputation: 2 }), ...(lead ? [ten(lead, -2)] : [])],
    });
    pub = 'Supporters praise decisive presidential leadership in ' + cs.name + ', while skeptics warn the response carries steep long-term costs.';
    intl = 'Foreign ministries take immediate notice of Washington’s assertive line, with rivals testing for overreach and allies gauging endurance.';
  } else if (o.stance === 'diplomatic') {
    trait = o.traitTag ?? 'diplomat';
    immediate.push(
      eff('capital', -1),
      eff('approval', isOpp ? 2 : -1),
      eff('stability', 2),
      metaEff({ allianceCohesion: 4, intlReputation: 4, publicTrust: 1, trait, traitDelta: 1 }),
    );
    if (lead) immediate.push(ten(lead, -6), rel(lead, isOpp ? 8 : 5));
    if (second) immediate.push(rel(second, 4));
    delayed.push({
      delayMonths: 5,
      summary: 'Multilateral diplomacy from ' + cs.name + ' strengthened allied coordination and eased secondary market jitters.',
      effects: [eff('approval', 1), eff('businessConf', 2), metaEff({ allianceCohesion: 3 })],
    });
    pub = 'Moderates and editorial boards welcome coalition diplomacy on ' + cs.name + ', though hawks argue Washington gave up leverage too early.';
    intl = 'Allied capitals strongly endorse the coordinated diplomatic track and commit envoys to sustain the effort.';
  } else if (o.stance === 'domestic') {
    trait = o.traitTag ?? (isEcon || isDis ? 'reformer' : 'dealmaker');
    immediate.push(
      eff('capital', -2),
      eff('approval', 2),
      eff('deficitBn', isDis ? 40 : 28),
      eff('consumerConf', isEcon ? 3 : 1),
      metaEff({ publicTrust: 3, humanitarian: isDis ? 4 : 1, trait, traitDelta: 1 }),
    );
    if (isTech) immediate.push(eff('cyber', 4));
    if (lead) immediate.push(rel(lead, -2));
    delayed.push({
      delayMonths: 4,
      summary: 'Domestic relief and institutional reforms launched during ' + cs.name + ' cushioned households, while adding pressure to the federal deficit.',
      effects: [eff('inflation', 0.2), eff('approval', 1), metaEff({ publicTrust: 2 })],
    });
    pub = 'Families and local officials welcome the tangible domestic focus during ' + cs.name + ', even as fiscal conservatives question the price tag.';
    intl = 'Overseas observers read the move as Washington prioritizing home-front resilience over immediate foreign entanglement.';
  } else if (o.stance === 'bold') {
    trait = o.traitTag ?? (isOpp ? 'diplomat' : 'dealmaker');
    immediate.push(
      eff('capital', -3),
      eff('approval', isOpp ? 3 : 1),
      eff('businessConf', isEcon || isOpp ? 3 : -1),
      metaEff({ intlReputation: isOpp ? 5 : 2, allianceCohesion: isOpp ? 4 : -2, trait, traitDelta: 2 }),
    );
    if (lead) immediate.push(rel(lead, isOpp ? 10 : -4), ten(lead, isOpp ? -8 : 4));
    delayed.push({
      delayMonths: 6,
      summary: 'The bold gamble in ' + cs.name + ' reshaped expectations in Washington and abroad, producing lasting strategic shifts.',
      effects: [eff('gdpGrowth', isOpp || isEcon ? 0.2 : -0.1), metaEff({ intlReputation: isOpp ? 4 : 1 })],
    });
    pub = 'The high-stakes initiative in ' + cs.name + ' dominates national coverage, drawing sharp praise from backers and fierce scrutiny from opponents.';
    intl = 'Foreign leaders scramble to recalibrate around an unexpectedly ambitious White House play.';
  } else {
    // cautious
    trait = o.traitTag ?? 'cautious';
    immediate.push(
      eff('capital', 1),
      eff('approval', -1),
      eff('stability', 1),
      metaEff({ allianceCohesion: -2, intlReputation: -2, publicTrust: -1, trait, traitDelta: 1 }),
    );
    if (lead) immediate.push(ten(lead, -3));
    delayed.push({
      delayMonths: 5,
      summary: 'Restraint during ' + cs.name + ' spared immediate federal resources, though opponents argue hesitation emboldened challengers.',
      effects: [eff('deficitBn', -10), metaEff({ intlReputation: -1 })],
    });
    pub = 'Cautious voters appreciate avoiding a rushed entanglement over ' + cs.name + ', while critics accuse the administration of drifting.';
    intl = 'Partners note Washington’s restrained posture and quietly begin preparing contingency plans of their own.';
  }

  return { immediate, delayed, pub, intl, trait };
}

export function buildCompactScenario(cs: CompactScenario): ScenarioDef {
  const background =
    cs.premise +
    ' ' +
    cs.why +
    ' ' +
    cs.stakes +
    ' Senior national security, economic, and legislative advisers have convened in the Situation Room to present options that balance domestic political survival against long-term strategic credibility. ' +
    'No single course eliminates every risk: acting forcefully could trigger costly retaliation or fiscal strain, while delaying or conceding could weaken deterrence, rattle markets, and invite further challenges later in your term.';

  const options: OptionSpec[] = cs.opts.map((o, idx) => {
    const built = buildEffects(cs, o);
    return {
      id: cs.id + '-opt-' + (idx + 1),
      label: o.label,
      benefits: o.benefits,
      risks: o.risks,
      effects: built.immediate,
      delayed: built.delayed,
      publicReaction: built.pub,
      internationalReaction: built.intl,
      escalationDelta: o.escalationDelta,
      triggers: o.triggers,
      resolves: o.resolves,
      legacyTag: o.legacyTag,
      traitTag: built.trait,
    };
  });

  const escalationPaths = [
    'Escalation could broaden ' + cs.name + ' into allied disputes, market shocks, or follow-on crises.',
    'If domestic pressure spikes, Congress and opposition leaders will demand emergency hearings or binding restrictions.',
  ];
  const deescalationPaths = [
    'Sustained backchannel diplomacy or targeted domestic stabilization can contain ' + cs.name + ' before secondary shocks spread.',
    'Coordinated allied action can share the burden and create a credible off-ramp.',
  ];

  return defineScenario({
    id: cs.id,
    number: cs.number,
    name: cs.name,
    category: cs.category,
    rarity: cs.rarity,
    severity: cs.severity,
    internationalImpact: cs.intlImpact,
    domesticImpact: cs.domImpact,
    actors: cs.actors,
    background,
    whyDeveloped: cs.why,
    initialSituation: cs.premise,
    intelBriefing: cs.intelKnown,
    intelUncertainty: cs.intelUncertain,
    intelRecommendation: cs.intelRec,
    baseIntelConfidence: cs.baseConf,
    canReturn: cs.canReturn ?? true,
    preventableBy: cs.prevent,
    weightDrivers: cs.drivers,
    escalationPaths,
    deescalationPaths,
    resolutionConditions: 'Resolve through verified diplomatic settlement, decisive containment, or domestic stabilization across Stages 1 and 2.',
    options,
  });
}
