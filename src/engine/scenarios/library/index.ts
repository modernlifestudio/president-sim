import { registerScenarios } from '../registry';
import type { ScenarioDef } from '../types';
import { TAIWAN_CHINA_SCENARIOS } from './taiwanChina';
import { IRAN_MIDEAST_SCENARIOS } from './iranMideast';
import { RUSSIA_EUROPE_SCENARIOS } from './russiaEurope';
import { GLOBAL_CONFLICTS_SCENARIOS } from './globalConflicts';
import { ALLIES_BETRAYAL_SCENARIOS } from './alliesBetrayal';
import { DOMESTIC_POLITICS_SCENARIOS } from './domesticPolitics';
import { ECONOMIC_CRISIS_SCENARIOS } from './economicCrisis';
import { TECH_CYBER_SCENARIOS } from './techCyber';
import { NATURAL_DISASTER_SCENARIOS } from './naturalDisaster';
import { DIPLOMATIC_OPPORTUNITY_SCENARIOS } from './diplomaticOpportunity';
import { INTELLIGENCE_SECURITY_SCENARIOS } from './intelligenceSecurity';
import { EXTREME_RARE_SCENARIOS } from './extremeRare';

export const ALL_SCENARIOS: ScenarioDef[] = [
  ...TAIWAN_CHINA_SCENARIOS,
  ...IRAN_MIDEAST_SCENARIOS,
  ...RUSSIA_EUROPE_SCENARIOS,
  ...GLOBAL_CONFLICTS_SCENARIOS,
  ...ALLIES_BETRAYAL_SCENARIOS,
  ...DOMESTIC_POLITICS_SCENARIOS,
  ...ECONOMIC_CRISIS_SCENARIOS,
  ...TECH_CYBER_SCENARIOS,
  ...NATURAL_DISASTER_SCENARIOS,
  ...DIPLOMATIC_OPPORTUNITY_SCENARIOS,
  ...INTELLIGENCE_SECURITY_SCENARIOS,
  ...EXTREME_RARE_SCENARIOS,
];

let initialized = false;

export function ensureScenariosRegistered(): void {
  if (initialized) return;
  registerScenarios(ALL_SCENARIOS);
  initialized = true;
}

ensureScenariosRegistered();
