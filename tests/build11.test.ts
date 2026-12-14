import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import * as E from '../src/engine';
import { inaug } from './balanceHarness';

describe('Build 11: requirement checks match what the player sees', () => {
  it('meets() compares against the shown (rounded) value', () => { expect(E.meets(59.6, 60)).toBe(true); expect(E.meets(59.4, 60)).toBe(false); expect(E.meets(60, 60)).toBe(true); expect(E.meets(2.96, 3, 1)).toBe(true); });
  it('Intel shown as 60 unlocks a 60-Intel covert op', () => { const g = inaug('D'); g.capital = 40; g.intel = 59.6; const pv = E.previewCovertOp(g, 'sabotage', 'russia'); expect(pv.reason).not.toMatch(/Needs Intel/); g.intel = 59.4; expect(E.previewCovertOp(g, 'sabotage', 'russia').reason).toMatch(/Needs Intel 60 \(you have 59\)/); });
  it('Cyber shown as 50 allows a cyber warning; relations shown at the minimum allow the deal', () => { const g = inaug('D'); g.capital = 40; g.cyber = 49.7; expect(E.previewForce(g, 'cyber_warning', 'russia').reason).not.toMatch(/Needs Cyber/); const f = g.foreign.find((x) => !x.ally && x.id !== 'russia' && x.id !== 'china' && x.id !== 'nkorea')!; f.relation = 14.6; expect(E.previewDiplomacy(g, 'trade_deal', f.id).reason).not.toMatch(/Relations too poor/); });
});
describe('Build 11: diplomacy shows what America gains', () => {
  it('every diplomatic action lists benefits and costs in numbers', () => { const g = inaug('D'); for (const d of Object.keys(E.DIPLOMACY) as E.DiplomacyId[]) for (const id of ['china', 'uk', 'india']) { if (!g.foreign.some((f) => f.id === id)) continue; const fx = E.diplomacyEffects(g, d, id); expect(fx.pros.length).toBeGreaterThan(0); expect(fx.cons.length).toBeGreaterThan(0); expect(fx.pros.join(' ')).toMatch(/[0-9]/); } });
  it('ships as build 11', () => { expect(JSON.parse(fs.readFileSync('app.json', 'utf8')).expo.ios.buildNumber).toBe('11'); });
});
