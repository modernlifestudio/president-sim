import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import * as E from '../src/engine';
import { inaug, reelectionRate, sloppyTurn, smartTurn } from './balanceHarness';
import { EV10 } from '../src/content/events10.txt';

const pres = () => { const g = inaug('D'); g.capital = 40; return g; };
const war = (g: ReturnType<typeof inaug>, id: string) => E.b3(g).security.wars.find((w) => w.enemyId === id);
const forceWar = (g: ReturnType<typeof inaug>, id: string) => { for (let i = 0; i < 60 && !war(g, id); i++) { E.b3(g).security.tension[id] = 100; g.inbox = []; E.advanceTurn(g); } return war(g, id); };

describe('Build 10: more bills for Congress', () => {
  it('has 180 bills with unique ids and titles, deliberately not spread evenly', () => {
    const bills = E.BILLS3; expect(bills.length).toBeGreaterThanOrEqual(180);
    expect(new Set(bills.map((b) => b.id)).size).toBe(bills.length); expect(new Set(bills.map((b) => b.title.toLowerCase())).size).toBe(bills.length);
    const per: Record<string, number> = {}; for (const b of bills) per[b.category] = (per[b.category] ?? 0) + 1; const counts = Object.values(per);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(20); expect(Math.max(...counts) - Math.min(...counts)).toBeGreaterThan(3);
  });
});

describe('Build 10: show of force', () => {
  it('offers nine postures, each with pros, cons, cost and cooldown', () => {
    const ids = Object.keys(E.FORCE_POSTURE); expect(ids.length).toBe(9);
    for (const k of ['naval_patrol', 'air_patrols', 'troop_deployment', 'joint_exercises', 'missile_test', 'cyber_warning', 'targeted_sanctions', 'arm_partners', 'stand_down']) expect(ids).toContain(k);
    for (const d of Object.values(E.FORCE_POSTURE)) { expect(d.pros.length).toBeGreaterThan(8); expect(d.cons.length).toBeGreaterThan(8); expect(d.cooldown).toBeGreaterThanOrEqual(1); }
  });
  it('an air patrol raises tension and goes on cooldown; standing down lowers it', () => {
    const g = pres(); const T = E.b3(g).security.tension; const t0 = T.china ?? 0;
    expect(E.previewForce(g, 'air_patrols', 'china').allowed).toBe(true); expect(E.forceAction(g, 'air_patrols', 'china').ok).toBe(true);
    expect(T.china).toBeGreaterThan(t0); expect(E.previewForce(g, 'air_patrols', 'china').allowed).toBe(false);
    const t1 = T.china; E.forceAction(g, 'stand_down', 'china'); expect(T.china).toBeLessThan(t1);
  });
});

describe('Build 10: when relations collapse', () => {
  it('ties cut hurts trade and markets, and an ally that sours leaves the alliance', () => {
    const g = pres(); const cn = g.foreign.find((f) => f.id === 'china')!; const trade0 = cn.tradeBn; const stocks0 = g.economy.stockIndex;
    cn.relation = -90; E.advanceTurn(g); expect(E.relationTier(g, 'china')).toBe(2); for (let i = 0; i < 6; i++) { cn.relation = -90; g.inbox = []; E.advanceTurn(g); }
    expect(cn.tradeBn).toBeLessThan(trade0 * 0.95); expect(g.economy.stockIndex).toBeLessThan(stocks0 * 1.05); expect(E.relationFallout(g, 'china')).toMatch(/Ties cut/);
    const ally = g.foreign.find((f) => f.ally && f.id !== 'denmark')!; ally.relation = -20; g.inbox = []; E.advanceTurn(g); expect(ally.ally).toBe(false);
  });
  it('rivals near the brink bring a brink decision into the inbox', () => {
    const g = pres(); let seen = false; for (let i = 0; i < 4 && !seen; i++) { E.b3(g).security.tension.russia = 84; E.advanceTurn(g); seen = g.inbox.some((x) => x.eventId === 'pv-brink-russia') || !!war(g, 'russia'); }
    expect(seen).toBe(true);
  });
  it('the new tension token parses and applies', () => {
    const ev = E.eventFor('fp-jets-buzz')!; expect(ev.options[0].effects.some((e) => (e as { tension?: string }).tension === 'china')).toBe(true);
    const g = pres(); const t0 = E.b3(g).security.tension.china ?? 0; E.applyEffects(g, [{ tension: 'china', v: 10 } as never]); expect(E.b3(g).security.tension.china).toBeCloseTo(Math.min(100, t0 + 10), 5);
  });
});

describe('Build 10: wars can be lost', () => {
  it('a neglected war with no leverage ends in defeat with real consequences', () => {
    let defeats = 0;
    for (let seed = 0; seed < 6; seed++) { const g = inaug('D', 'standard', 500 + seed); g.capital = 40; const w = forceWar(g, 'china'); expect(w).toBeTruthy(); const a0 = g.approval; const allies0 = g.foreign.filter((f) => f.ally).reduce((s, f) => s + f.relation, 0);
      for (let i = 0; i < 40 && !w!.ended; i++) { w!.leverage = 5; g.inbox = []; E.advanceTurn(g); }
      if (w!.outcome === 'defeat') { defeats++; expect(E.warCount(g).defeats).toBe(1); expect(g.approval).toBeLessThan(a0); expect(g.foreign.filter((f) => f.ally).reduce((s, f) => s + f.relation, 0)).toBeLessThan(allies0); } }
    expect(defeats).toBeGreaterThanOrEqual(4);
  }, 60000);
});

describe('Build 10: house rules', () => {
  it('new content is American English with no banned terms', () => {
    const txt = EV10 + JSON.stringify(Object.values(E.FORCE_POSTURE)) + fs.readFileSync('src/engine/catalog10.ts', 'utf8');
    expect(/defence|programme|organis|mobilis|labour|honour|prioritis|subsidis|neighbour|\bAI\b|artificial intelligence/i.test(txt)).toBe(false);
  });
  it('ships as build 10 with unchanged prices', () => {
    const app = JSON.parse(fs.readFileSync('app.json', 'utf8')); expect(Number(app.expo.ios.buildNumber)).toBeGreaterThanOrEqual(10);
    for (const s of Object.values(E.SCENARIO_PACKS)) expect(s.price).toBe('\u00a31.99 / $1.99');
  });
  it('the standard soak stays in band after the Build 10 security changes', () => { const sl = reelectionRate(sloppyTurn); const sm = reelectionRate(smartTurn); expect(sl).toBeLessThanOrEqual(0.32); expect(sm).toBeGreaterThanOrEqual(0.6); }, 120000);
});
