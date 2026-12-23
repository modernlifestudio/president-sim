import type {
  ChainTrigger,
  ImpactLevel,
  LeadershipTrait,
  PreventionRule,
  ResolutionKind,
  ScenarioCategory,
  ScenarioDef,
  ScenarioEffect,
  ScenarioOption,
  ScenarioRarity,
  ScenarioStage,
  SeverityLevel,
  WeightDrivers,
} from './types';

export interface OptionSpec {
  id: string;
  label: string;
  benefits: string;
  risks: string;
  effects: ScenarioEffect[];
  delayed?: { delayMonths: number; summary: string; effects: ScenarioEffect[]; headline?: string }[];
  publicReaction: string;
  internationalReaction: string;
  escalationDelta: number;
  triggers?: ChainTrigger[];
  resolves?: ResolutionKind;
  legacyTag?: string;
  traitTag?: LeadershipTrait;
}

export interface ScenarioBlueprint {
  id: string;
  number: number;
  name: string;
  category: ScenarioCategory;
  rarity: ScenarioRarity;
  severity: SeverityLevel;
  internationalImpact: ImpactLevel;
  domesticImpact: ImpactLevel;
  actors: string[];
  background: string;
  whyDeveloped: string;
  initialSituation: string;
  intelBriefing: string;
  intelUncertainty: string;
  intelRecommendation: string;
  baseIntelConfidence: number;
  canReturn: boolean;
  preventableBy?: PreventionRule;
  weightDrivers?: WeightDrivers;
  escalationPaths: string[];
  deescalationPaths: string[];
  resolutionConditions: string;
  options: OptionSpec[];
  escalationStage?: ScenarioStage;
  resolutionStage?: ScenarioStage;
}

export function eff(s: ScenarioEffect['s'], v: number): ScenarioEffect {
  return { s, v };
}

export function rel(actor: string, v: number): ScenarioEffect {
  return { rel: actor, v };
}

export function ten(actor: string, v: number): ScenarioEffect {
  return { tension: actor, v };
}

export function metaEff(patch: Omit<ScenarioEffect, 'v'> & { v?: number }): ScenarioEffect {
  return { ...patch, v: patch.v ?? 0 };
}

function defaultEscalationStage(bp: ScenarioBlueprint): ScenarioStage {
  const leadActor = bp.actors[0];
  const actorTag = leadActor ? leadActor.toUpperCase() : 'GLOBAL';
  return {
    stage: 2,
    headline: bp.name + ': Escalation Point',
    situation:
      'The initial response failed to contain the fallout from ' +
      bp.name +
      '. ' +
      (bp.escalationPaths[0] ?? 'Competing capitals are hardening their positions and demanding emergency action.') +
      ' Senior advisers warn that the next decision will determine whether this becomes a prolonged strategic crisis.',
    intelBriefing:
      'Fresh situation reports indicate that opposing decision-makers view Washington as either overextended or hesitant. ' +
      bp.intelBriefing,
    intelUncertainty:
      'Backchannel intermediaries are sending mixed signals about whether the other side is preparing for a face-saving exit or testing American resolve.',
    intelRecommendation:
      'Combine credible deterrence or domestic stabilization with a clearly defined diplomatic off-ramp before secondary shocks spread.',
    options: [
      {
        id: bp.id + '-esc-resolve',
        label: 'Commit decisive strategic resources to force a settlement',
        benefits: 'Demonstrates unmistakable resolve, strengthens deterrence, and can compel an end to the crisis.',
        risks: 'Heavy fiscal burden, domestic political backlash if costs mount, and risk of triggering secondary shocks.',
        effects: [
          eff('capital', -3),
          eff('deficitBn', 45),
          eff('stability', -2),
          metaEff({ militaryReadiness: -3, intlReputation: 4, trait: 'hawk', traitDelta: 2 }),
          ...(leadActor ? [ten(leadActor, 8), rel(leadActor, -8)] : []),
        ],
        delayed: [
          {
            delayMonths: 4,
            summary: 'Decisive intervention during ' + bp.name + ' restored deterrence, though budget hawks and war-weary voters still debate the cost.',
            effects: [eff('approval', 2), eff('stability', 3), metaEff({ intlReputation: 3 })],
          },
        ],
        publicReaction: 'Voters are split between admiration for strong leadership and anxiety over escalating commitments.',
        internationalReaction: 'Rivals take note of American resolve while cautious allies urge restraint (' + actorTag + ').',
        escalationDelta: 1,
        resolves: 'victory',
        traitTag: 'hawk',
      },
      {
        id: bp.id + '-esc-summit',
        label: 'Convene an emergency international summit for a structured off-ramp',
        benefits: 'Reduces immediate escalation risk, reassures allies, and shares the diplomatic burden.',
        risks: 'Requires visible concessions that domestic opponents will attack as weakness.',
        effects: [
          eff('capital', -2),
          eff('approval', -1),
          eff('stability', 3),
          metaEff({ allianceCohesion: 5, intlReputation: 4, trait: 'diplomat', traitDelta: 2 }),
          ...(leadActor ? [ten(leadActor, -10), rel(leadActor, 6)] : []),
        ],
        delayed: [
          {
            delayMonths: 3,
            summary: 'The emergency summit on ' + bp.name + ' held together long enough to calm markets and stabilize allied capitals.',
            effects: [eff('businessConf', 2), eff('approval', 1), metaEff({ allianceCohesion: 3 })],
          },
        ],
        publicReaction: 'Moderates welcome the diplomatic push while hardliners accuse the White House of blinking.',
        internationalReaction: 'Allied capitals strongly endorse the multilateral off-ramp and step up coordination.',
        escalationDelta: -2,
        resolves: 'peaceful',
        traitTag: 'diplomat',
      },
      {
        id: bp.id + '-esc-contain',
        label: 'Shift to long-term containment and domestic shielding',
        benefits: 'Protects the U.S. economy and avoids overcommitting forces or diplomatic capital.',
        risks: 'Leaves the underlying flashpoint unresolved and allows rivals to claim a tactical gain.',
        effects: [
          eff('approval', 1),
          eff('businessConf', 2),
          eff('stability', 1),
          metaEff({ allianceCohesion: -3, intlReputation: -3, trait: 'cautious', traitDelta: 2 }),
          ...(leadActor ? [ten(leadActor, -3)] : []),
        ],
        delayed: [
          {
            delayMonths: 6,
            summary: 'Containment of ' + bp.name + ' shielded domestic voters, though foreign partners question American staying power.',
            effects: [metaEff({ intlReputation: -2, publicTrust: 1 })],
          },
        ],
        publicReaction: 'Households appreciate the focus on domestic stability, though foreign-policy commentators warn of drift.',
        internationalReaction: 'Partners adjust their own strategies as Washington signals limits on its intervention.',
        escalationDelta: -1,
        resolves: 'stalemate',
        traitTag: 'cautious',
      },
    ],
  };
}

function defaultResolutionStage(bp: ScenarioBlueprint): ScenarioStage {
  const leadActor = bp.actors[0];
  return {
    stage: 2,
    headline: bp.name + ': Settlement Framework',
    situation:
      'Your initial posture created an opening to resolve ' +
      bp.name +
      '. ' +
      (bp.deescalationPaths[0] ?? 'Key stakeholders are now ready to negotiate terms.') +
      ' How you close the deal will shape your long-term credibility at home and abroad.',
    intelBriefing:
      'Diplomatic and economic assessments show that the main parties want predictability, provided they can present the outcome favorably to their own audiences.',
    intelUncertainty:
      'Compliance mechanisms remain the hardest sticking point; without verification, the arrangement could unravel within two years.',
    intelRecommendation:
      'Lock in measurable verification benchmarks and coordinate public messaging with congressional leaders and key allies.',
    options: [
      {
        id: bp.id + '-res-accord',
        label: 'Sign a comprehensive verified accord with clear enforcement',
        benefits: 'Delivers a durable settlement, lifts international reputation, and calms markets.',
        risks: 'Takes political capital to sell to skeptics in Congress and requires sustained oversight.',
        effects: [
          eff('capital', -2),
          eff('approval', 2),
          eff('stability', 4),
          metaEff({ allianceCohesion: 4, intlReputation: 5, publicTrust: 3, trait: 'diplomat', traitDelta: 2 }),
          ...(leadActor ? [ten(leadActor, -12), rel(leadActor, 8)] : []),
        ],
        delayed: [
          {
            delayMonths: 5,
            summary: 'Verification benchmarks from the ' + bp.name + ' accord continue to hold, boosting confidence in White House statecraft.',
            effects: [eff('approval', 2), metaEff({ intlReputation: 3 })],
          },
        ],
        publicReaction: 'Voters reward a clear, orderly finish to a tense chapter.',
        internationalReaction: 'Foreign ministries praise the disciplined diplomatic settlement.',
        escalationDelta: -2,
        resolves: 'peaceful',
        traitTag: 'diplomat',
      },
      {
        id: bp.id + '-res-leverage',
        label: 'Press for tougher concessions while holding leverage',
        benefits: 'Secures more favorable terms for the United States and energizes domestic hawks.',
        risks: 'Could sour the final agreement or leave resentment that brings the crisis back later.',
        effects: [
          eff('approval', 2),
          eff('partyUnity', 2),
          metaEff({ intlReputation: -1, allianceCohesion: -2, trait: 'dealmaker', traitDelta: 2 }),
          ...(leadActor ? [ten(leadActor, 4), rel(leadActor, -5)] : []),
        ],
        delayed: [
          {
            delayMonths: 6,
            summary: 'Hard-edged terms from ' + bp.name + ' played well domestically, though foreign counterparts remain wary.',
            effects: [eff('approval', 1), metaEff({ intlReputation: -2 })],
          },
        ],
        publicReaction: 'Supporters celebrate a tough bargain; critics warn it could prove brittle.',
        internationalReaction: 'Counterparts accept the terms reluctantly and begin hedging for future disputes.',
        escalationDelta: 0,
        resolves: 'victory',
        traitTag: 'dealmaker',
      },
      {
        id: bp.id + '-res-quiet',
        label: 'Close with a quiet, pragmatic working arrangement',
        benefits: 'Preserves flexibility, avoids a bruising congressional fight, and lowers tensions quickly.',
        risks: 'Delivers less public credit and leaves room for opponents to claim nothing was solved.',
        effects: [
          eff('capital', 1),
          eff('stability', 2),
          metaEff({ intlReputation: 2, publicTrust: -1, trait: 'cautious', traitDelta: 1 }),
          ...(leadActor ? [ten(leadActor, -6), rel(leadActor, 3)] : []),
        ],
        publicReaction: 'The story fades quickly from the headlines, drawing neither major applause nor backlash.',
        internationalReaction: 'Working-level diplomats welcome the quiet off-ramp.',
        escalationDelta: -1,
        resolves: 'concession',
        traitTag: 'cautious',
      },
    ],
  };
}

/** Build a complete ScenarioDef from a structured blueprint. */
export function defineScenario(bp: ScenarioBlueprint): ScenarioDef {
  return {
    id: bp.id,
    number: bp.number,
    name: bp.name,
    category: bp.category,
    rarity: bp.rarity,
    severity: bp.severity,
    internationalImpact: bp.internationalImpact,
    domesticImpact: bp.domesticImpact,
    actors: bp.actors,
    background: bp.background,
    whyDeveloped: bp.whyDeveloped,
    initialSituation: bp.initialSituation,
    intelBriefing: bp.intelBriefing,
    intelUncertainty: bp.intelUncertainty,
    intelRecommendation: bp.intelRecommendation,
    baseIntelConfidence: bp.baseIntelConfidence,
    canReturn: bp.canReturn,
    preventableBy: bp.preventableBy,
    weightDrivers: bp.weightDrivers,
    escalationPaths: bp.escalationPaths,
    deescalationPaths: bp.deescalationPaths,
    resolutionConditions: bp.resolutionConditions,
    options: bp.options,
    escalationStage: bp.escalationStage ?? defaultEscalationStage(bp),
    resolutionStage: bp.resolutionStage ?? defaultResolutionStage(bp),
  };
}
