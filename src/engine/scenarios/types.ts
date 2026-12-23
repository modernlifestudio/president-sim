import type { Effect } from '../types';
import type { Rng } from '../rng';

export type ScenarioCategory =
  | 'taiwan_china'
  | 'iran_mideast'
  | 'russia_europe'
  | 'global_conflicts'
  | 'allies_betrayal'
  | 'domestic_politics'
  | 'economic_crisis'
  | 'tech_cyber'
  | 'natural_disaster'
  | 'diplomatic_opportunity'
  | 'intelligence_security'
  | 'extreme_rare';

export const SCENARIO_CATEGORY_LABEL: Record<ScenarioCategory, string> = {
  taiwan_china: 'Taiwan & China',
  iran_mideast: 'Iran & Middle East',
  russia_europe: 'Russia & Eastern Europe',
  global_conflicts: 'Global Conflicts',
  allies_betrayal: 'Alliances & Diplomacy',
  domestic_politics: 'Domestic Politics',
  economic_crisis: 'Economic Crisis',
  tech_cyber: 'Technology & Cyber',
  natural_disaster: 'National Emergencies',
  diplomatic_opportunity: 'Diplomatic Opportunities',
  intelligence_security: 'Intelligence & Security',
  extreme_rare: 'Extreme & Rare Events',
};

export type ScenarioRarity = 'common' | 'uncommon' | 'rare' | 'very_rare' | 'legendary';
export type SeverityLevel = 'Elevated' | 'High' | 'Severe' | 'Critical';
export type ImpactLevel = 'Low' | 'Moderate' | 'High' | 'Extreme';
export type LeadershipTrait = 'diplomat' | 'hawk' | 'dealmaker' | 'unilateralist' | 'reformer' | 'cautious';
export type ResolutionKind = 'peaceful' | 'victory' | 'concession' | 'stalemate' | 'escalated' | 'disaster';

export interface ScenarioEffect extends Effect {
  allianceCohesion?: number;
  intlReputation?: number;
  publicTrust?: number;
  humanitarian?: number;
  environment?: number;
  militaryReadiness?: number;
  defenseSpendBn?: number;
  trait?: LeadershipTrait;
  traitDelta?: number;
}

export interface DelayedSpec {
  delayMonths: number;
  summary: string;
  effects: ScenarioEffect[];
  headline?: string;
}

export interface ChainTrigger {
  scenarioId: string;
  delayMonths: number;
  probability: number;
  reason?: string;
}

export interface ScenarioOption {
  id: string;
  label: string;
  benefits: string;
  risks: string;
  effects: ScenarioEffect[];
  delayed?: DelayedSpec[];
  publicReaction: string;
  internationalReaction: string;
  escalationDelta: number;
  triggers?: ChainTrigger[];
  resolves?: ResolutionKind;
  legacyTag?: string;
  traitTag?: LeadershipTrait;
}

export interface ScenarioStage {
  stage: number;
  headline: string;
  situation: string;
  intelBriefing: string;
  intelUncertainty: string;
  intelRecommendation: string;
  options: ScenarioOption[];
}

export interface PreventionRule {
  metric: 'intel' | 'diplomacy' | 'readiness' | 'economy' | 'cyber' | 'stability';
  threshold: number;
  description: string;
}

export interface WeightDrivers {
  highTensionActors?: string[];
  lowRelationActors?: string[];
  requiresWar?: boolean;
  economicStress?: boolean;
  lowApproval?: boolean;
  domesticInstability?: boolean;
  highRelationsBonus?: boolean;
}

export interface ScenarioDef {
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
  options: ScenarioOption[];
  escalationStage: ScenarioStage;
  resolutionStage: ScenarioStage;
}

export interface ActiveScenario {
  scenarioId: string;
  startedTurn: number;
  stage: number; // 1 = initial, 2 = escalation or resolution branch
  branch: 'initial' | 'escalation' | 'resolution';
  escalationScore: number;
  intelConfidence: number;
  intelMisleading: boolean;
  intelPlanted: boolean;
  turnsInStage: number;
  awaitingDecision: boolean;
  nextStageTurn?: number;
  sourceChain?: string;
  decisionsMade: string[];
}

export interface ScheduledScenario {
  scenarioId: string;
  dueTurn: number;
  sourceId: string;
  reason: string;
}

export interface DelayedConsequence {
  dueTurn: number;
  sourceId: string;
  label: string;
  summary: string;
  effects: ScenarioEffect[];
  headline?: string;
}

export interface CompletedScenario {
  scenarioId: string;
  name: string;
  category: ScenarioCategory;
  startedTurn: number;
  resolvedTurn: number;
  outcome: ResolutionKind;
  summary: string;
  timesOccurred: number;
  canReturnAfterTurn?: number;
}

export interface PreventedScenario {
  scenarioId: string;
  name: string;
  turn: number;
  reason: string;
}

export interface ScenarioMetrics {
  allianceCohesion: number;
  intlReputation: number;
  publicTrust: number;
  humanitarian: number;
  environment: number;
  militaryReadiness: number;
}

export interface PresidentialPersonality {
  diplomacy: number;
  hawkishness: number;
  reliability: number;
  pragmatism: number;
  unilateralism: number;
  brokenAgreements: number;
  mediatedDeals: number;
  militaryThreats: number;
  styleLabel: string;
}

export interface SecretIntelBriefing {
  id: string;
  turn: number;
  headline: string;
  detail: string;
  confidence: number;
  actuallyTrue: boolean;
  plantedMisinformation: boolean;
  verified: boolean;
  actorId?: string;
  relatedScenarioId?: string;
}

export interface IntelligenceState {
  investmentLevel: number;
  accuracyBonus: number;
  briefings: SecretIntelBriefing[];
  falseAlertsCaught: number;
  misinformationSuffered: number;
}

export interface WorldDevelopment {
  id: string;
  turn: number;
  headline: string;
  detail: string;
  kind: 'alliance' | 'war' | 'trade' | 'regime' | 'institution' | 'power';
  actors: string[];
}

export interface IndependentWorldState {
  developments: WorldDevelopment[];
  alliances: string[];
  wars: string[];
  risingPowers: string[];
  lastTurn: number;
}

export interface ScenarioDecisionReport {
  scenarioId: string;
  scenarioName: string;
  optionId: string;
  optionLabel: string;
  immediateSummary: string;
  statChanges: { label: string; delta: number; good: boolean }[];
  internationalReaction: string;
  publicReaction: string;
  newDevelopments: string;
  possibleFollowUps: string[];
  resolved: boolean;
  outcome?: ResolutionKind;
  intelRevealed?: string;
}

export interface ScenarioExpansionState {
  v: 1;
  rng: Rng;
  active: ActiveScenario[];
  scheduled: ScheduledScenario[];
  delayed: DelayedConsequence[];
  completed: CompletedScenario[];
  prevented: PreventedScenario[];
  metrics: ScenarioMetrics;
  personality: PresidentialPersonality;
  intel: IntelligenceState;
  world: IndependentWorldState;
  extraActors: Record<string, { name: string; relation: number; tension: number; ally: boolean; stability: number }>;
  legacyTags: string[];
  lastReport: ScenarioDecisionReport | null;
}

export interface LegacyTitleResult {
  primaryTitle: string;
  titles: string[];
  summary: string;
}
