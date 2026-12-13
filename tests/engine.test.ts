import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine';
import { makeRng, next } from '../src/engine/rng';
import { loadContent } from '../src/content/loader';
import { audit } from '../scripts/audit-content';
const g0 = (o: Partial<E.GameSettings> = {}) => E.newGame({ scenario: 'president', seed: 7, ...o });
describe('deterministic PRNG', () => {
  it('same seed same sequence', () => { const a = makeRng(42), b = makeRng(42); for (let i = 0; i < 100; i++) expect(next(a)).toBe(next(b)); });
  it('same seed => identical campaign', () => { const a = E.autoplay(g0(), 60), b = E.autoplay(g0(), 60); expect(E.serialize(a)).toBe(E.serialize(b)); });
  it('different seed => different campaign', () => { const a = E.autoplay(g0(), 30), b = E.autoplay(g0({ seed: 8 }), 30); expect(a.approval).not.toBe(b.approval); });
});
describe('Electoral College', () => {
  it('has 51 jurisdictions and 538 EV', () => { expect(E.STATES.length).toBe(51); expect(E.STATES.reduce((a, s) => a + s.ev, 0)).toBe(538); expect(E.TOTAL_EV).toBe(538); expect(E.EV_TO_WIN).toBe(270); });
  it('key EV values', () => { const s = E.STATE_BY_CODE; expect(s.CA.ev).toBe(54); expect(s.TX.ev).toBe(40); expect(s.FL.ev).toBe(30); expect(s.NY.ev).toBe(28); expect(s.PA.ev).toBe(19); expect(s.DC.ev).toBe(3); expect(s.WY.ev).toBe(3); });
  it('435 House seats from apportionment', () => { const g = g0(); expect(g.legislators.filter((l) => l.chamber === 'house').length).toBe(435); expect(g.legislators.filter((l) => l.chamber === 'senate').length).toBe(100); });
  it('sweep = 538, none = 0', () => { const all = Object.fromEntries(E.STATES.map((s) => [s.code, 5])); expect(E.countElectoralCollege(all, false).evFor).toBe(538); const none = Object.fromEntries(E.STATES.map((s) => [s.code, -5])); expect(E.countElectoralCollege(none, false).evFor).toBe(0); });
  it('269-269 tie detected', () => { const m: Record<string, number> = {}; let ev = 0; for (const s of [...E.STATES].sort((a, b) => b.ev - a.ev)) { if (ev + s.ev <= 269) { m[s.code] = 1; ev += s.ev; } else m[s.code] = -1; } const r = E.countElectoralCollege(m, false); expect(r.evFor).toBe(ev); if (ev === 269) expect(r.tie).toBe(true); });
  it('Maine/Nebraska district split', () => { const m = Object.fromEntries(E.STATES.map((s) => [s.code, -10])); m.ME = 3; m.NE = -40; const r = E.countElectoralCollege(m, true, { 'ME-1': 5, 'ME-2': -2 }); expect(r.evFor).toBe(3); expect(E.countElectoralCollege(m, false).evFor).toBe(4); });
  it('270 wins', () => { const m = Object.fromEntries(E.STATES.map((s) => [s.code, s.lean > 0 ? 1 : -1])); const r = E.countElectoralCollege(m, false); expect(r.won).toBe(r.evFor >= 270); });
});
describe('economy and independent Fed', () => {
  it('baseline revenue ~ 17% of GDP', () => { const r = E.revenueOf(E.BASE_BUDGET, 29); expect(r / 29000).toBeGreaterThan(0.15); expect(r / 29000).toBeLessThan(0.19); });
  it('higher income tax raises revenue (below Laffer peak)', () => { expect(E.revenueOf({ ...E.BASE_BUDGET, incomeTax: 40 }, 29)).toBeGreaterThan(E.revenueOf(E.BASE_BUDGET, 29)); });
  it('Fed raises target when inflation is high', () => { const e = E.initialEconomy(); expect(E.fedTarget({ ...e, inflation: 6 })).toBeGreaterThan(E.fedTarget({ ...e, inflation: 2 })); });
  it('Fed cuts when unemployment is high', () => { const e = E.initialEconomy(); expect(E.fedTarget({ ...e, unemployment: 9 })).toBeLessThan(E.fedTarget(e)); });
  it('Fed moves at most 25bp per month and player cannot set it', () => { const e = { ...E.initialEconomy(), inflation: 9 }; const n = E.stepEconomy(e, E.BASE_BUDGET, makeRng(1), { volatility: 1, pressureOnFed: 0, tariffShock: 0 }, 1800); expect(Math.abs(n.fedRate - e.fedRate)).toBeLessThanOrEqual(0.25); expect(Object.keys(E.BASE_BUDGET)).not.toContain('fedRate'); });
  it('deficit = expenditure - revenue and debt accumulates', () => { const e = E.initialEconomy(); const n = E.stepEconomy(e, E.BASE_BUDGET, makeRng(2), { volatility: 1, pressureOnFed: 0, tariffShock: 0 }, 1800); expect(n.deficit).toBeCloseTo(n.expenditure - n.revenue, 6); expect(n.debt).toBeGreaterThan(e.debt); expect(n.debtToGdp).toBeCloseTo(n.debt / n.gdp * 100, 6); });
  it('22 tracked metrics have plain-English labels', () => { expect(Object.keys(E.METRIC_LABELS).length).toBe(22); });
  it('120-month run stays finite', () => { let e = E.initialEconomy(); const r = makeRng(3); for (let i = 0; i < 120; i++) e = E.stepEconomy(e, E.BASE_BUDGET, r, { volatility: 1, pressureOnFed: 0, tariffShock: 0 }, e.deficit); for (const v of [e.gdp, e.inflation, e.unemployment, e.debt, e.fedRate, e.treasury10y]) expect(Number.isFinite(v)).toBe(true); });
});
describe('Congress', () => {
  const bill = (g: E.GameState, position: number, rec = false): E.Bill => ({ id: 'x', title: 'Test', issue: 'spending', position, costBn: 0, revenueBn: 0, reconciliation: rec, sponsor: 'player', stage: 'senate', amendments: 0, lobbying: {}, history: [], effects: [], introducedTurn: g.turn });
  it('extreme bills fail', () => { const g = g0(); const r = E.rollCall(g, bill(g, -1), 'house', makeRng(1), true); expect(r.passed).toBe(false); });
  it('filibuster: 60 votes for cloture; reconciliation bypasses it', () => { const g = g0(); let blocked = 0, rec = 0; for (let i = 0; i < 20; i++) { const b = bill(g, -0.5); E.advanceBill(g, b, makeRng(i), true); if (b.cloture && b.cloture[0] < 60) { expect(b.stage).toBe('failed'); blocked++; } const r = bill(g, -0.5, true); E.advanceBill(g, r, makeRng(i), true); expect(r.cloture).toBeUndefined(); if (r.stage === 'desk') rec++; } expect(blocked + rec).toBeGreaterThan(0); });
  it('veto override needs 2/3 in both chambers', () => { expect(E.OVERRIDE_HOUSE).toBe(290); expect(E.OVERRIDE_SENATE).toBe(67); expect(E.CLOTURE).toBe(60); expect(E.HOUSE_MAJORITY).toBe(218); });
  it('lobbying raises support and is remembered', () => { const g = g0(); const b = bill(g, 0); const l = g.legislators[0]; const before = E.supportFor(g, l, b, makeRng(5), true); E.lobby(g, b, l.id, g.turn); const after = E.supportFor(g, l, b, makeRng(5), true); expect(after).toBeGreaterThan(before); expect(l.memory.length).toBe(1); });
  it('bills can genuinely fail over a campaign', () => { const g = E.autoplay(g0({ seed: 3 }), 96); expect(g.stats.billsFailed + g.stats.lawsPassed).toBeGreaterThan(0); });
});
describe('constitution', () => {
  it('22nd Amendment: two elected terms max', () => { const g = g0(); g.termsWonPresident = 2; expect(E.canSeekReelection(g)).toBe(false); g.termsWonPresident = 1; expect(E.canSeekReelection(g)).toBe(true); g.inheritedMonths = 30; expect(E.canSeekReelection(g)).toBe(false); });
  it('president campaign ends by 22nd Amendment or defeat within 8 years', () => { const g = E.autoplay(g0({ mode: 'presidential' }), 120); const handedOn = E.b4(g).presidents.length > 1; expect(g.gameOver || handedOn).toBe(true); if (!handedOn) expect(g.monthsAsPresident).toBeLessThanOrEqual(96); });
  it('only the President can issue EOs or veto', () => { const g = E.newGame({ scenario: 'senator', seed: 1 }); expect(E.issueEO(g, 'eo-hire')).toBe(false); const p = g0(); expect(E.issueEO(p, 'eo-hire')).toBe(true); });
  it('courts strike weak, ideologically distant measures more often', () => { expect(E.strikeProbability(0.3, -0.8, 0.4)).toBeGreaterThan(E.strikeProbability(0.9, 0.3, 0.4)); });
  it('9 justices, 20 cabinet roles', () => { const g = g0(); expect(g.justices.length).toBe(9); expect(Object.keys(g.cabinet).length).toBe(20); });
  it('budget levers only for the President', () => { const g = E.newGame({ scenario: 'governor', seed: 1 }); expect(E.setBudget(g, { defence: 1 })).toBe(false); });
});
describe('characters remember', () => {
  it('memory shifts opinion and decays', () => { const g = g0(); const p = g.people.find((x) => x.kind === 'cabinet')!; const base = E.opinion(p, 0); E.remember(p, 0, 'snubbed', -0.5); expect(E.opinion(p, 0)).toBeLessThan(base); expect(E.opinion(p, 60)).toBeGreaterThan(E.opinion(p, 0)); });
  it('one-on-one meeting raises loyalty memory', () => { const g = g0(); const id = g.cabinet['Secretary of State']!; expect(E.meetOneOnOne(g, id)).toBe(true); expect(E.person(g, id)!.memory.at(-1)!.tag).toContain('one-on-one'); });
  it('event choices are remembered by journalists', () => { const g = g0(); g.inbox.push({ eventId: 'ev-media-interview', arrivedTurn: 0 }); E.choose(g, 'ev-media-interview', 0); expect(g.people.find((p) => p.kind === 'journalist')!.memory.length).toBe(1); });
  it('chain choices schedule delayed consequences', () => { const g = g0(); g.inbox.push({ eventId: 'ch-promise-1', arrivedTurn: 0 }); E.choose(g, 'ch-promise-1', 0); expect(g.scheduled.find((s) => s.eventId === 'ch-promise-2')!.turn).toBe(6); });
});
describe('save / load / export / import', () => {
  it('round-trips exactly', () => { const g = E.autoplay(g0(), 24); const back = E.deserialize(E.serialize(g)); expect(E.serialize(back)).toBe(E.serialize(g)); });
  it('continues identically after load', () => { const g = E.autoplay(g0(), 12); const c = E.deserialize(E.serialize(g)); E.autoplay(g, 12); E.autoplay(c, 12); expect(E.serialize(c)).toBe(E.serialize(g)); });
  it('rejects tampered or foreign files', () => { const s = E.serialize(g0()); expect(() => E.deserialize(s.replace('"approval\\":54', '"approval\\":99'))).toThrow(); expect(() => E.deserialize('{"hello":1}')).toThrow(); });
  it('slots', async () => { const a = E.memoryAdapter(); const g = g0(); await E.saveSlot(a, 'slot1', g); expect((await E.loadSlot(a, 'slot1'))!.turn).toBe(g.turn); const m = await E.listSlots(a); expect(m[1]!.slot).toBe('slot1'); await E.deleteSlot(a, 'slot1'); expect(await E.loadSlot(a, 'slot1')).toBeNull(); });
});
describe('scenarios, modes, content', () => {
  const scen: E.ScenarioId[] = ['citizen', 'representative', 'senator', 'governor', 'candidate', 'president', 'crisis'];
  it.each(scen)('%s runs 48 turns without error', (s) => { const g = E.autoplay(E.newGame({ scenario: s, seed: 5 }), 48); expect(g.turn).toBeGreaterThan(0); });
  it('8 game modes and 7 scenarios', () => { expect(Object.keys(E.MODES).length).toBe(8); expect(Object.keys(E.SCENARIOS).length).toBe(7); });
  it('hardcore mode forces hardcore difficulty', () => { expect(E.newGame({ scenario: 'president', mode: 'hardcore', difficulty: 'accessible' }).settings.difficulty).toBe('hardcore'); });
  it('custom party', () => { const g = E.newGame({ scenario: 'president', party: 'C', customParty: E.makeCustomParty('Union Party', 0.1), mode: 'customParty' }); expect(E.partyOf(g).name).toBe('Union Party'); });
  it('historical scenarios apply', () => { const g = E.newGame({ scenario: 'president', mode: 'historical' }, 'depression'); expect(g.economy.unemployment).toBe(14); });
  it('content audit: 0 schema errors, 0 duplicates, 0 broken links', () => { const a = audit(); expect(a.schema).toBe(0); expect(a.duplicates).toBe(0); expect(a.broken).toBe(0); expect(a.unreachable.length).toBe(0); expect(loadContent().issues.length).toBe(0); });
  it('crisis scenario starts with an active crisis', () => { const g = E.autoplay(E.newGame({ scenario: 'crisis', seed: 2 }), 1); expect(g.log.some((l) => l.includes('Regional bank failure') || g.activeCrises.length > 0)).toBe(true); });
  it('no streaks, no ads in engine', () => { const src = readFileSync('src/engine/core.ts', 'utf8'); expect(/streak|advert/i.test(src)).toBe(false); });
});
const BANNED = new RegExp(atob('XGJBXC4/SVxifGFydGlmaWNpYWwgaW50ZWxsaWdlbmNlfG1hY2hpbmUgbGVhcm5pbmd8R1BUfGNoYXRib3R8bmV1cmFsIG5ldA=='), 'i');
describe('banned wording check', () => {
  const files: string[] = []; const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|json|md)$/.test(f)) files.push(p); } };
  walk('src'); walk('modules'); for (const f of ['App.tsx', 'app.json', 'APPLE-POLICY-AUDIT.md', 'CONTENT-AUDIT.md', 'ASO-METADATA.md', 'README.md', 'RESEARCH-AND-DESIGN.md', 'ROADMAP.md']) if (existsSync(f)) files.push(f);
  it.each(files)('%s', (f) => { const t = readFileSync(f, 'utf8'); expect(BANNED.test(t.replace(/\bai\b/g, ''))).toBe(false); });
});
