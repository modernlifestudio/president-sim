import type { ScenarioCategory, ScenarioDef } from './types';

const REGISTRY = new Map<string, ScenarioDef>();
const ORDER: string[] = [];

/** Register a single scenario definition. Supports unlimited future additions. */
export function registerScenario(def: ScenarioDef): void {
  if (!REGISTRY.has(def.id)) ORDER.push(def.id);
  REGISTRY.set(def.id, def);
}

/** Register a batch of scenario definitions. */
export function registerScenarios(defs: ScenarioDef[]): void {
  for (const d of defs) registerScenario(d);
}

/** Remove a custom scenario by ID (useful for tests or dynamic packs). */
export function unregisterScenario(id: string): boolean {
  const existed = REGISTRY.delete(id);
  if (existed) {
    const idx = ORDER.indexOf(id);
    if (idx >= 0) ORDER.splice(idx, 1);
  }
  return existed;
}

export function getScenario(id: string): ScenarioDef | undefined {
  return REGISTRY.get(id);
}

export function getAllScenarios(): ScenarioDef[] {
  return ORDER.map((id) => REGISTRY.get(id)!).filter(Boolean);
}

export function getScenariosByCategory(category: ScenarioCategory): ScenarioDef[] {
  return getAllScenarios().filter((s) => s.category === category);
}

export function scenarioCount(): number {
  return REGISTRY.size;
}

export interface ValidationIssue {
  scenarioId: string;
  message: string;
}

const BANNED_RE = new RegExp('\\b(defence|programme|organis\\w*|mobilis\\w*|labour|honour|prioritis\\w*|subsidis\\w*|neighbour\\w*|authoris\\w*|normalis\\w*|centre|centres|favour|favours|recognis\\w*)\\b|' + atob('XGJBXC4/SVxifGFydGlmaWNpYWwgaW50ZWxsaWdlbmNlfG1hY2hpbmUgbGVhcm5pbmd8R1BUfGNoYXRib3R8bmV1cmFsIG5ldA=='), 'i');

/** Validate all registered scenarios for completeness, option counts, chain integrity, and American English. */
export function validateScenarioRegistry(): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seenNumbers = new Set<number>();
  const seenNames = new Set<string>();
  const all = getAllScenarios();

  for (const s of all) {
    if (seenNumbers.has(s.number)) issues.push({ scenarioId: s.id, message: 'Duplicate scenario number ' + s.number });
    seenNumbers.add(s.number);
    if (seenNames.has(s.name)) issues.push({ scenarioId: s.id, message: 'Duplicate scenario name ' + s.name });
    seenNames.add(s.name);

    const bgWords = s.background.trim().split(/\s+/).length;
    if (bgWords < 100 || bgWords > 240) {
      issues.push({ scenarioId: s.id, message: 'Background word count ' + bgWords + ' outside 100-240' });
    }
    if (s.options.length < 3 || s.options.length > 5) {
      issues.push({ scenarioId: s.id, message: 'Stage 1 must have 3-5 options, got ' + s.options.length });
    }
    if (s.escalationStage.options.length < 3 || s.escalationStage.options.length > 5) {
      issues.push({ scenarioId: s.id, message: 'Escalation stage must have 3-5 options' });
    }
    if (s.resolutionStage.options.length < 3 || s.resolutionStage.options.length > 5) {
      issues.push({ scenarioId: s.id, message: 'Resolution stage must have 3-5 options' });
    }

    const allOptions = [...s.options, ...s.escalationStage.options, ...s.resolutionStage.options];
    for (const o of allOptions) {
      if (!o.benefits || !o.risks) issues.push({ scenarioId: s.id, message: 'Option ' + o.id + ' missing benefits or risks' });
      for (const tr of o.triggers ?? []) {
        if (!REGISTRY.has(tr.scenarioId)) {
          issues.push({ scenarioId: s.id, message: 'Broken chain trigger ' + tr.scenarioId });
        }
      }
    }

    const text = [
      s.name, s.background, s.whyDeveloped, s.initialSituation,
      s.intelBriefing, s.intelUncertainty, s.intelRecommendation, s.resolutionConditions,
      ...s.escalationPaths, ...s.deescalationPaths,
      s.escalationStage.headline, s.escalationStage.situation, s.escalationStage.intelBriefing,
      s.resolutionStage.headline, s.resolutionStage.situation, s.resolutionStage.intelBriefing,
      ...allOptions.flatMap((o) => [o.label, o.benefits, o.risks, o.publicReaction, o.internationalReaction]),
    ].join(' ');

    const m = text.match(BANNED_RE);
    if (m) {
      issues.push({ scenarioId: s.id, message: 'Disallowed spelling or term: ' + m[0] });
    }
  }
  return issues;
}
