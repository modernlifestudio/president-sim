import { describe, it, expect } from 'vitest';
import {
  newGame,
  advanceTurn,
  ensureScenariosRegistered,
  scenarioCount,
  getAllScenarios,
  getScenario,
  getScenariosByCategory,
  validateScenarioRegistry,
  scx,
  scenarioWeight,
  triggerScenario,
  getActiveStage,
  decideScenario,
  investIntelligence,
  computePresidentialLegacy,
  type ScenarioCategory,
} from '../src/engine';

ensureScenariosRegistered();

function presidentGame(seed = 42) {
  return newGame({
    party: 'D',
    difficulty: 'standard',
    mode: 'presidential',
    scenario: 'president',
    seed,
  });
}

describe('President Sim 170-Scenario Library', () => {
  it('registers all 170 scenarios with unique sequential numbers 1..170 and unique IDs', () => {
    expect(scenarioCount()).toBe(170);
    const all = getAllScenarios();
    expect(all.length).toBe(170);

    const ids = new Set<string>();
    const nums = new Set<number>();
    const names = new Set<string>();
    for (const s of all) {
      expect(ids.has(s.id)).toBe(false);
      expect(nums.has(s.number)).toBe(false);
      expect(names.has(s.name)).toBe(false);
      ids.add(s.id);
      nums.add(s.number);
      names.add(s.name);
    }

    for (let n = 1; n <= 170; n++) {
      expect(nums.has(n)).toBe(true);
    }
  });

  it('populates all 12 categories with expected scenario counts', () => {
    const expected: Record<ScenarioCategory, number> = {
      taiwan_china: 8,
      iran_mideast: 9,
      russia_europe: 10,
      global_conflicts: 17,
      allies_betrayal: 17,
      domestic_politics: 19,
      economic_crisis: 20,
      tech_cyber: 12,
      natural_disaster: 18,
      diplomatic_opportunity: 12,
      intelligence_security: 12,
      extreme_rare: 16,
    };
    let total = 0;
    for (const [cat, count] of Object.entries(expected)) {
      const list = getScenariosByCategory(cat as ScenarioCategory);
      expect(list.length).toBe(count);
      total += list.length;
    }
    expect(total).toBe(170);
  });

  it('passes full registry validation (options, chain targets, American English, no banned wording, no Modern Life branding)', () => {
    const issues = validateScenarioRegistry();
    expect(issues).toEqual([]);

    const all = getAllScenarios();
    for (const s of all) {
      expect(s.options.length).toBeGreaterThanOrEqual(3);
      expect(s.options.length).toBeLessThanOrEqual(5);
      expect(s.escalationStage.options.length).toBeGreaterThanOrEqual(3);
      expect(s.resolutionStage.options.length).toBeGreaterThanOrEqual(3);

      const combined = [s.name, s.background, s.initialSituation, s.whyDeveloped].join(' ');
      expect(combined).not.toMatch(/modern life/i);

      for (const opt of [...s.options, ...s.escalationStage.options, ...s.resolutionStage.options]) {
        expect(opt.id.length).toBeGreaterThan(0);
        expect(opt.label.length).toBeGreaterThan(5);
        expect(opt.benefits.length).toBeGreaterThan(5);
        expect(opt.risks.length).toBeGreaterThan(5);
        for (const tr of opt.triggers ?? []) {
          expect(getScenario(tr.scenarioId)).toBeDefined();
          expect(tr.probability).toBeGreaterThan(0);
          expect(tr.probability).toBeLessThanOrEqual(1);
          expect(tr.delayMonths).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('Scenario Gameplay Integration', () => {
  it('starts a scenario, plays Stage 1 -> Stage 2, and resolves it cleanly', () => {
    const g = presidentGame(101);
    const active = triggerScenario(g, 'sc-062-government-shutdown');
    expect(active).not.toBeNull();
    expect(active!.stage).toBe(1);
    expect(active!.awaitingDecision).toBe(true);

    const def = getScenario('sc-062-government-shutdown')!;
    const stage1 = getActiveStage(def, active!);
    expect(stage1.options.length).toBeGreaterThanOrEqual(3);

    // Stage 1 decision
    const rep1 = decideScenario(g, def.id, stage1.options[0].id);
    expect(rep1).not.toBeNull();
    expect(rep1!.scenarioId).toBe(def.id);
    expect(rep1!.publicReaction.length).toBeGreaterThan(10);
    expect(rep1!.internationalReaction.length).toBeGreaterThan(10);

    // Advance until Stage 2 awaits decision (if not already resolved)
    if (!rep1!.resolved) {
      let guard = 0;
      while (guard < 8) {
        const a = scx(g).active.find((x) => x.scenarioId === def.id);
        if (a && a.awaitingDecision) break;
        advanceTurn(g);
        guard++;
      }
      const a2 = scx(g).active.find((x) => x.scenarioId === def.id);
      expect(a2).toBeDefined();
      expect(a2!.stage).toBe(2);
      expect(a2!.awaitingDecision).toBe(true);

      const stage2 = getActiveStage(def, a2!);
      const rep2 = decideScenario(g, def.id, stage2.options[0].id);
      expect(rep2).not.toBeNull();
      expect(rep2!.resolved).toBe(true);
    }

    expect(scx(g).completed.some((c) => c.scenarioId === def.id)).toBe(true);
  });

  it('supports weighting based on game state and prevention when capability exceeds threshold', () => {
    const g = presidentGame(202);
    const shutdownDef = getScenario('sc-062-government-shutdown')!;

    // Normal state has positive weight
    g.stability = 50;
    const baseWeight = scenarioWeight(g, shutdownDef);
    expect(baseWeight).toBeGreaterThan(0);

    // Low approval increases weight for lowApproval-driven scenarios
    g.approval = 30;
    const stressedWeight = scenarioWeight(g, shutdownDef);
    expect(stressedWeight).toBeGreaterThan(baseWeight);

    // High stability meets prevention threshold (>= 78) and can prevent triggering
    g.stability = 95;
    let preventedCount = 0;
    for (let i = 0; i < 30; i++) {
      const g2 = presidentGame(300 + i);
      g2.stability = 95;
      const res = triggerScenario(g2, 'sc-062-government-shutdown');
      if (res === null && scx(g2).prevented.length > 0) preventedCount++;
    }
    expect(preventedCount).toBeGreaterThan(0);
  });

  it('supports chaining, intelligence investment, personality evolution, independent world, and legacy titles during turns', () => {
    const g = presidentGame(505);

    // Invest in intelligence
    g.capital = 20;
    const inv = investIntelligence(g);
    expect(inv.ok).toBe(true);
    expect(scx(g).intel.investmentLevel).toBe(2);
    expect(scx(g).intel.accuracyBonus).toBeGreaterThan(0);

    // Trigger World War Risk and choose peaceful de-escalation to earn legacy tag & diplomatic personality
    const ww = triggerScenario(g, 'sc-170-world-war-risk');
    expect(ww).not.toBeNull();
    const wwDef = getScenario('sc-170-world-war-risk')!;
    const wwRep = decideScenario(g, wwDef.id, wwDef.options[0].id);
    expect(wwRep).not.toBeNull();
    expect(wwRep!.resolved).toBe(true);
    expect(scx(g).legacyTags).toContain('Prevented World War III');

    const legacy = computePresidentialLegacy(g);
    expect(legacy.primaryTitle.length).toBeGreaterThan(5);
    expect(legacy.summary.length).toBeGreaterThan(10);

    // Advance 18 months organically and verify scenarios, intel briefings, and world developments fire
    for (let m = 0; m < 18; m++) {
      advanceTurn(g);
      // Resolve any awaiting scenarios along the way
      for (const a of [...scx(g).active]) {
        if (a.awaitingDecision) {
          const d = getScenario(a.scenarioId)!;
          const stg = getActiveStage(d, a);
          decideScenario(g, a.scenarioId, stg.options[0].id);
        }
      }
    }

    const st = scx(g);
    expect(st.completed.length + st.active.length).toBeGreaterThan(1);
    expect(st.world.developments.length).toBeGreaterThan(0);
    expect(st.intel.briefings.length).toBeGreaterThan(0);
    expect(st.personality.styleLabel.length).toBeGreaterThan(3);
  });
});
