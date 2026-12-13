import * as E from '../src/engine';
import { loadContent } from '../src/content/loader';
import { audit } from '../scripts/audit-content';
import { US_PATHS } from '../src/ui/usMapPaths';
import { US_BOXES } from '../src/ui/usMapBoxes';
const pg = (o: Partial<E.GameSettings> = {}) => E.newGame({ scenario: 'president', seed: 9, ...o });
describe('content volume and integrity', () => {
  const a = audit(); const db = loadContent();
  it('large unique library', () => { expect(a.events).toBeGreaterThanOrEqual(370); expect(a.crises).toBeGreaterThanOrEqual(30); expect(a.chains).toBeGreaterThanOrEqual(25); expect(a.bills).toBeGreaterThanOrEqual(50); expect(a.eos).toBeGreaterThanOrEqual(20); });
  it('0 schema errors, duplicates, broken links', () => { expect(a.schema).toBe(0); expect(a.duplicates).toBe(0); expect(a.broken).toBe(0); expect(a.unreachable).toEqual([]); });
  it('unique titles', () => { const t = db.list.map((e) => e.title); expect(new Set(t).size).toBe(t.length); });
  it('every crisis has 3 stages', () => { const by: Record<string, number> = {}; for (const e of db.list) if (e.crisis) by[e.crisis] = (by[e.crisis] ?? 0) + 1; for (const n of Object.values(by)) expect(n).toBeGreaterThanOrEqual(3); });
  it('every office has events', () => { for (const o of ['president', 'representative', 'senator', 'governor', 'candidate', 'citizen'] as E.Office[]) expect(db.list.filter((e) => e.offices.includes(o)).length).toBeGreaterThan(15); });
});
describe('geographic map data', () => {
  it('51 outlines matching the 51 jurisdictions', () => { expect(US_PATHS.length).toBe(51); expect(new Set(US_PATHS.map((p) => p.code))).toEqual(new Set(E.STATES.map((s) => s.code))); });
  it('every outline has a sane bounding box', () => { for (const s of E.STATES) { const b = US_BOXES[s.code]; expect(b).toBeDefined(); expect(b[2]).toBeGreaterThan(b[0]); expect(b[3]).toBeGreaterThan(b[1]); } });
  it('DC and Rhode Island are tiny (so they get callout pills)', () => { const w = (c: string) => US_BOXES[c][2] - US_BOXES[c][0]; expect(w('DC')).toBeLessThan(10); expect(w('RI')).toBeLessThan(w('TX')); });
});
describe('career divergence', () => {
  const run = (s: E.ScenarioId) => E.autoplay(E.newGame({ scenario: s, seed: 21 }), 120);
  it('governor gets a state budget and state legislature', () => { const g = E.newGame({ scenario: 'governor', seed: 1 }); expect(g.stateGov).toBeDefined(); expect(g.stateGov!.legislature).toMatch(/D|R/); });
  it('state budget changes need the legislature and capital', () => { const g = E.newGame({ scenario: 'governor', seed: 1 }); g.capital = 0; expect(E.setStateBudget(g, { salesTax: 7 }, g.rng).ok).toBe(false); const s = E.newGame({ scenario: 'senator', seed: 1 }); expect(E.setStateBudget(s, { salesTax: 7 }, s.rng).ok).toBe(false); });
  it('senators build national profile; representatives sit on a committee', () => { const s = E.autoplay(E.newGame({ scenario: 'senator', seed: 2 }), 6); expect(s.profile!).toBeGreaterThan(10); expect(E.newGame({ scenario: 'representative' }).committee).toBeTruthy(); });
  it('Rep, Senator and Governor paths differ', () => { const r = run('representative'), s = run('senator'), g = run('governor'); const kinds = (x: E.GameState) => x.elections.map((e) => e.kind).join(','); expect(new Set([kinds(r), kinds(s), kinds(g)]).size).toBe(3); expect(g.elections.some((e) => e.kind === 'governor')).toBe(true); });
  it('Rep/Sen/Gov event pools differ', () => { const db = loadContent(); const ids = (o: E.Office) => new Set(db.list.filter((e) => e.offices.includes(o)).map((e) => e.id)); const r = ids('representative'), s = ids('senator'); expect([...r].some((i) => !s.has(i))).toBe(true); expect([...s].some((i) => !r.has(i))).toBe(true); });
});
describe('entitlements and free vs paid', () => {
  const free = E.FREE_ENTITLEMENTS; const paid: E.Entitlements = { fullUnlock: true };
  it('product id', () => { expect(E.FULL_UNLOCK_PRODUCT_ID).toBe('com.modernlifestudio.presidentsim.fullunlock'); });
  it('free tier: starter scenarios, core modes, no hardcore', () => { expect(E.lockReason(free, { scenario: 'citizen', mode: 'career', difficulty: 'standard' })).not.toBeNull(); expect(E.lockReason(paid, { scenario: 'citizen', mode: 'career', difficulty: 'standard' })).toBeNull(); expect(E.lockReason(free, { scenario: 'governor' })).not.toBeNull(); expect(E.lockReason(free, { scenario: 'president', mode: 'presidential', difficulty: 'accessible' })).toBeNull(); expect(E.lockReason(free, { scenario: 'crisis' })).not.toBeNull(); expect(E.lockReason(free, { scenario: 'president', mode: 'sandbox' })).not.toBeNull(); expect(E.lockReason(free, { scenario: 'president', difficulty: 'hardcore' })).not.toBeNull(); });
  it('paid unlocks everything', () => { for (const s of Object.keys(E.SCENARIOS) as E.ScenarioId[]) for (const m of Object.keys(E.MODES) as E.GameMode[]) expect(E.lockReason(paid, { scenario: s, mode: m, difficulty: 'hardcore' })).toBeNull(); });
  it('free presidencies stop after two years (through the Midterms)', () => { const g = pg({ fullGameUnlocked: false }); g.monthsAsPresident = 23; expect(E.freeLimitReached(g)).toBe(false); g.monthsAsPresident = 24; expect(E.freeLimitReached(g)).toBe(true); E.applyEntitlements(g, paid); expect(E.freeLimitReached(g)).toBe(false); });
  it('purchase persists; restore works; unavailable store never crashes', async () => { const st = E.memoryAdapter(); expect((await E.buyFullGame(E.unavailableAdapter, st)).result).toBe('unavailable'); expect((await E.loadEntitlements(st)).fullUnlock).toBe(false); expect((await E.buyFullGame(E.mockAdapter({ outcome: 'cancelled' }), st)).result).toBe('cancelled'); expect((await E.buyFullGame(E.mockAdapter({ throws: true }), st)).result).toBe('error'); const ok = await E.buyFullGame(E.mockAdapter(), st); expect(ok.ent.fullUnlock).toBe(true); expect((await E.loadEntitlements(st)).fullUnlock).toBe(true);
    const st2 = E.memoryAdapter(); expect((await E.restorePurchases(E.mockAdapter({ owned: [] }), st2)).result).toBe('nothing-to-restore'); expect((await E.restorePurchases(E.mockAdapter({ owned: [E.FULL_UNLOCK_PRODUCT_ID] }), st2)).result).toBe('restored'); expect((await E.loadEntitlements(st2)).fullUnlock).toBe(true); });
  it('corrupt entitlement storage falls back to free', async () => { const st = E.memoryAdapter(); await st.setItem('potus-entitlements', '{bad'); expect((await E.loadEntitlements(st)).fullUnlock).toBe(false); });
});
describe('achievements', () => {
  it('30+ unique achievements with points and rarity', () => { expect(E.ACHIEVEMENTS.length).toBeGreaterThanOrEqual(30); expect(new Set(E.ACHIEVEMENTS.map((a) => a.id)).size).toBe(E.ACHIEVEMENTS.length); expect(E.TOTAL_POINTS).toBeGreaterThan(500); expect(new Set(E.ACHIEVEMENTS.map((a) => a.category)).size).toBeGreaterThanOrEqual(9); });
  it('oath unlocks for a president and only once', () => { const g = pg(); const a = E.evaluateAchievements(g); expect(a.map((x) => x.id)).toContain('oath'); expect(E.evaluateAchievements(g).map((x) => x.id)).not.toContain('oath'); });
  it('landslide and flip Texas', () => { const g = pg({ party: 'D' }); g.elections.push({ year: 2032, kind: 'president', won: true, evFor: 412, evAgainst: 126, popular: 9, states: { TX: 2, CA: 20 }, note: '' }); const ids = E.evaluateAchievements(g).map((x) => x.id); expect(ids).toEqual(expect.arrayContaining(['landslide', 'flip-texas', 'popular-mandate'])); expect(ids).not.toContain('flip-california'); });
  it('comeback kid', () => { const g = pg(); g.elections.push({ year: 2028, kind: 'house', won: false, note: '' }, { year: 2030, kind: 'house', won: true, note: '' }); expect(E.evaluateAchievements(g).map((x) => x.id)).toContain('comeback'); });
  it('lifetime achievements persist', async () => { const st = E.memoryAdapter(); await E.recordLifetime(st, ['oath']); expect(Object.keys(await E.loadLifetime(st))).toEqual(['oath']); });
  it('campaign unlocks achievements live and queues banners', () => { const g = E.autoplay(pg(), 60); expect((g.achievements ?? []).length).toBeGreaterThan(2); expect((g.newAchievements ?? []).length).toBeGreaterThan(0); });
});
describe('grand campaign', () => {
  it('promotions are celebrated with a chapter', () => { const g = E.autoplay(E.newGame({ scenario: 'citizen', seed: 4 }), 60); const won = g.elections.some((e) => e.won); if (won) { expect(g.promotion).toBeDefined(); expect(g.promotion!.chapter).toMatch(/Chapter/); } expect(E.careerChapter(g)).toMatch(/Chapter|Epilogue/); });
  it('chapters progress', () => { const g = E.newGame({ scenario: 'citizen' }); expect(E.careerChapter(g)).toBe('Chapter 1: The Newcomer'); g.office = 'president'; expect(E.careerChapter(g)).toBe('Chapter 5: The White House'); });
});
describe('retention hooks', () => {
  it('countdowns always show the next election', () => { const g = pg(); const c = E.countdowns(g); expect(c.some((x) => x.kind === 'election' && x.turns > 0)).toBe(true); });
  it('scheduled consequences appear as open loops', () => { const g = pg(); g.scheduled.push({ eventId: 'ch-promise-2', turn: 5 }); expect(E.countdowns(g).some((x) => x.kind === 'consequence' && x.turns === 5)).toBe(true); });
  it('risk warnings near danger thresholds', () => { const g = pg(); g.approval = 30; g.economy.inflation = 6; expect(E.riskWarnings(g).filter((r) => r.level === 'danger').length).toBeGreaterThanOrEqual(2); });
  it('near-miss nudges', () => { const g = pg(); g.monthsAsPresident = 40; expect(E.nearMisses(g).some((n) => n.id === 'full-term')).toBe(true); });
  it('report card grades and archetypes', () => { expect(E.gradeFor(230)).toBe('S'); expect(E.gradeFor(10)).toBe('F'); const g = E.autoplay(pg(), 48); const r = E.reportCard(g); expect(['S', 'A', 'B', 'C', 'D', 'F']).toContain(r.grade); expect(r.archetype.length).toBeGreaterThan(3); expect(r.highlights.length).toBeGreaterThan(1); });
  it('stat deltas and headlines are recorded', () => { const g = E.autoplay(pg(), 36); expect(g.lastDeltas).toBeDefined(); expect(Object.keys(g.lastDeltas!)).toContain('approval'); });
  it('accessible campaigns are still deterministic with surprises', () => { const a = E.autoplay(pg({ difficulty: 'accessible' }), 40), b = E.autoplay(pg({ difficulty: 'accessible' }), 40); expect(E.serialize(a)).toBe(E.serialize(b)); });
});
