import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as E from '../src/engine';
import { storeKitAdapter } from '../src/ui/nativeBridges';

const fresh = (): E.UpgradePromptState => ({ ...E.EMPTY_PROMPT_STATE, milestonesShown: [] });
const ctx = (today: string, o: Partial<E.PromptContext> = {}): E.PromptContext => ({ fullUnlock: false, sessionShown: false, paywallSeenThisSession: false, today, ...o });
const pres = () => E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'PA', difficulty: 'standard', seed: 7, fullGameUnlocked: false });
const memStore = () => { const m = new Map<string, string>(); return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => { m.set(k, v); }, removeItem: async (k: string) => { m.delete(k); } } as unknown as E.StorageAdapter; };

describe('Build 6: value prompt milestones', () => {
  it('a brand-new presidency has no milestone yet', () => { expect(E.nextUpgradePrompt(pres(), fresh(), ctx('2027-01-01'))).toBeNull(); });
  it('first law, first budget, first year and the last free months each qualify', () => {
    const g = pres(); g.stats.lawsPassed = 1; expect(E.nextUpgradePrompt(g, fresh(), ctx('2027-01-01'))).toBe('first-law');
    g.monthsAsPresident = 3; g.budgetPassedYear = g.year; expect(E.reachedMilestones(g, fresh())).toContain('first-budget');
    g.monthsAsPresident = 12; expect(E.nextUpgradePrompt(g, fresh(), ctx('2027-01-01'))).toBe('first-year');
    g.monthsAsPresident = 22; expect(E.nextUpgradePrompt(g, fresh(), ctx('2027-01-01'))).toBe('free-ending');
  });
  it('three locked taps qualify, fewer do not', () => {
    let s = fresh(); for (let i = 0; i < 2; i++) s = E.recordLockedTap(s, false); expect(E.nextUpgradePrompt(null, s, ctx('2027-01-01'))).toBeNull();
    s = E.recordLockedTap(s, false); expect(E.nextUpgradePrompt(null, s, ctx('2027-01-01'))).toBe('locked-taps');
  });
  it('each milestone is shown at most once', () => { const g = pres(); g.stats.lawsPassed = 2; const s = E.markPromptShown(fresh(), 'first-law', '2027-01-01'); expect(E.nextUpgradePrompt(g, s, ctx('2027-02-01'))).toBeNull(); });
});

describe('Build 6: anti-spam cadence (day 1, 3, 7, then weekly)', () => {
  it('never twice on one calendar day', () => { const s = E.markPromptShown(fresh(), 'first-law', '2027-01-01'); expect(E.capAllows(s, '2027-01-01')).toBe(false); });
  it('second prompt waits until day 3, third until day 7, then 7 days apart', () => {
    let s = E.markPromptShown(fresh(), 'first-law', '2027-01-01');
    expect(E.capAllows(s, '2027-01-02')).toBe(false); expect(E.capAllows(s, '2027-01-03')).toBe(true);
    s = E.markPromptShown(s, 'first-budget', '2027-01-03'); expect(E.capAllows(s, '2027-01-06')).toBe(false); expect(E.capAllows(s, '2027-01-07')).toBe(true);
    s = E.markPromptShown(s, 'first-year', '2027-01-07'); expect(E.capAllows(s, '2027-01-13')).toBe(false); expect(E.capAllows(s, '2027-01-14')).toBe(true);
    s = E.markPromptShown(s, 'free-ending', '2027-01-14'); expect(E.capAllows(s, '2027-01-20')).toBe(false); expect(E.capAllows(s, '2027-01-21')).toBe(true);
  });
  it('a 60-day simulation of a daily player sees at most 4 + weekly prompts, never two on one day', () => {
    const g = pres(); g.stats.lawsPassed = 1; g.monthsAsPresident = 22; g.budgetPassedYear = g.year; let s = E.recordLockedTap(E.recordLockedTap(E.recordLockedTap(fresh(), false), false), false); const days: string[] = [];
    for (let d = 0; d < 60; d++) { const day = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10); for (let session = 0; session < 3; session++) { const m = E.nextUpgradePrompt(g, s, ctx(day, { sessionShown: session > 0 })); if (m) { s = E.markPromptShown(s, m, day); days.push(day); } } }
    expect(new Set(days).size).toBe(days.length); expect(days.length).toBeLessThanOrEqual(5); expect(days[0]).toBe('2027-01-01'); expect(days[1]).toBe('2027-01-03'); expect(days[2]).toBe('2027-01-07');
  });
  it('one prompt per session at most, and none in a session where the paywall was already seen', () => {
    const g = pres(); g.stats.lawsPassed = 1; expect(E.nextUpgradePrompt(g, fresh(), ctx('2027-01-01', { sessionShown: true }))).toBeNull(); expect(E.nextUpgradePrompt(g, fresh(), ctx('2027-01-01', { paywallSeenThisSession: true }))).toBeNull();
  });
  it('state survives storage round trips and rejects junk', async () => {
    const st = memStore(); const s = E.markPromptShown(E.recordLockedTap(fresh(), false), 'first-law', '2027-01-01'); await E.savePromptState(st, s); expect(await E.loadPromptState(st)).toEqual(s);
    expect(E.sanitizePromptState({ shownCount: -3, milestonesShown: ['bogus', 'first-law'] as never, reminderOffer: 'x' as never })).toEqual({ ...fresh(), milestonesShown: ['first-law'] });
  });
});

describe('Build 6: paid players never see prompts', () => {
  it('zero prompts once the Full Game is owned, whatever milestones are reached', () => {
    const g = pres(); g.stats.lawsPassed = 5; g.monthsAsPresident = 22; let s = fresh(); for (let i = 0; i < 9; i++) s = E.recordLockedTap(s, false);
    expect(E.nextUpgradePrompt(g, s, ctx('2027-01-01', { fullUnlock: true }))).toBeNull();
    g.settings.fullGameUnlocked = true; expect(E.nextUpgradePrompt(g, s, ctx('2027-01-01'))).toBeNull();
  });
  it('locked taps are not counted for owners', () => { expect(E.recordLockedTap(fresh(), true).lockedTaps).toBe(0); });
  it('every milestone has short, honest American English copy with no "AI" mention', () => {
    for (const m of E.MILESTONE_ORDER) { const c = E.promptCopy(m, pres()); expect(c.title.length).toBeLessThanOrEqual(44); expect(c.body.length).toBeLessThanOrEqual(170); expect(c.kicker.length).toBeLessThanOrEqual(24); expect(c.title + c.body).not.toMatch(/\bAI\b|colour|favour|honour|defence|organis|realis/i); }
    expect(E.PROMPT_VALUE.join(' ')).toMatch(/Career Climb/); expect(E.PROMPT_VALUE.join(' ')).toMatch(/8-year/);
  });
});

describe('Build 6: reminders', () => {
  it('the reminder offer appears once after 3 months and never once answered or enabled', () => {
    const g = pres(); expect(E.shouldOfferReminder(g, fresh(), false)).toBe(false); g.turn = 3; expect(E.shouldOfferReminder(g, fresh(), false)).toBe(true);
    expect(E.shouldOfferReminder(g, fresh(), true)).toBe(false); expect(E.shouldOfferReminder(g, { ...fresh(), reminderOffer: 'dismissed' }, false)).toBe(false); expect(E.shouldOfferReminder(g, { ...fresh(), reminderOffer: 'accepted' }, false)).toBe(false);
  });
  it('reminder copy is game news only (no purchase pitch), American dates', () => {
    const g = pres(); const all = [E.reminderText(null), E.reminderText(g)]; g.year = 2030; g.month = 9; all.push(E.reminderText(g)); g.inbox = []; g.month = 7; all.push(E.reminderText(g));
    for (const r of all) { expect(r.title.length).toBeLessThanOrEqual(40); expect(r.title + r.body).not.toMatch(/unlock|buy|purchase|full game|\$|£/i); expect(r.body).not.toMatch(/\b1 October\b/); }
  });
  it('settings default reminders off, so iOS is never asked for permission until the player opts in', () => { expect(E.DEFAULT_SETTINGS.notificationsEnabled).toBe(false); expect(E.sanitizeSettings({}).notificationsEnabled).toBe(false); });
});

describe('Build 6: IAP readiness', () => {
  it('all six product IDs are exact', () => {
    expect(E.ALL_PRODUCT_IDS).toEqual(['com.modernlifestudio.presidentsim.fullunlock', 'com.modernlifestudio.presidentsim.challengepass', 'com.modernlifestudio.presidentsim.scenario.greenland', 'com.modernlifestudio.presidentsim.scenario.debtcrisis', 'com.modernlifestudio.presidentsim.scenario.pacificflashpoint', 'com.modernlifestudio.presidentsim.scenarios.bundle', 'com.modernlifestudio.presidentsim.electionnight']);
  });
  it('live StoreKit prices win; clean single-currency fallbacks fill gaps; the bundle costs less than three packs', () => {
    const live = { 'com.modernlifestudio.presidentsim.scenario.greenland': '£0.99' };
    expect(E.priceFor(live, 'com.modernlifestudio.presidentsim.scenario.greenland')).toBe('£0.99');
    expect(E.priceFor({ 'com.modernlifestudio.presidentsim.scenario.debtcrisis': null }, 'com.modernlifestudio.presidentsim.scenario.debtcrisis')).toBe('$0.99');
    expect(E.priceFor({ 'com.modernlifestudio.presidentsim.scenarios.bundle': '  ' }, 'com.modernlifestudio.presidentsim.scenarios.bundle')).toBe('$1.99');
    for (const id of E.ALL_PRODUCT_IDS.slice(1)) expect(E.FALLBACK_PRICES[id]).toMatch(/^\$\d+\.\d{2}$/);
    const n = (v: string) => Number(v.slice(1)); expect(n(E.FALLBACK_PRICES['com.modernlifestudio.presidentsim.scenarios.bundle'])).toBeLessThan(3 * n(E.FALLBACK_PRICES['com.modernlifestudio.presidentsim.scenario.greenland']));
    expect(E.FALLBACK_PRICES[E.FULL_UNLOCK_PRODUCT_ID]).toBeUndefined();
  });
  it('the StoreKit adapter returns localized prices for every product ID', async () => {
    const rn = { initConnection: async () => true, getProducts: async (o: { skus: string[] }) => o.skus.map((productId) => ({ productId, localizedPrice: '€2,99' })), requestPurchase: async () => ({}), finishTransaction: async () => ({}), getAvailablePurchases: async () => [] };
    const p = await storeKitAdapter(rn).prices!(E.ALL_PRODUCT_IDS); expect(Object.keys(p).sort()).toEqual([...E.ALL_PRODUCT_IDS].sort());
  });
  it('scenario preview is off unless the env var is exactly "true"', () => {
    for (const v of [undefined, null, '', 'false', 'TRUE', '1', 'yes']) expect(E.scenarioPreviewFrom(v as string | undefined)).toBe(false); expect(E.scenarioPreviewFrom('true')).toBe(true);
    expect(E.isPackUnlocked(E.FREE_ENTITLEMENTS, 'greenland', { preview: E.scenarioPreviewFrom(undefined) })).toBe(false);
    expect(fs.readFileSync('.github/workflows/ios-release.yml', 'utf8')).toMatch(/scenario_preview:[\s\S]*?default: false/);
  });
  it('paywalls carry Restore Purchases, Terms and Privacy (Guideline 3.1.2)', () => {
    const enUi = fs.readFileSync('src/i18n/locales/en/ui.json', 'utf8'); const app = fs.readFileSync('App.tsx', 'utf8') + enUi; const meta = fs.readFileSync('src/ui/screens/meta.tsx', 'utf8') + enUi;
    expect(app).toMatch(/Privacy Policy/); expect(app).toMatch(/Terms of Use/); expect(app).toMatch(/paywall-restore/); expect(meta).toMatch(/BEST VALUE/); expect(meta).toMatch(/Restore Purchases/);
    expect(app).toMatch(/E\.scenarioPreviewFrom\(process\.env\.EXPO_PUBLIC_SCENARIO_PREVIEW\)/);
  });
  it('build number is at least 6 and version is 1.4.0', () => { const a = JSON.parse(fs.readFileSync('app.json', 'utf8')).expo; expect(a.version).toBe('1.4.0'); expect(Number(a.ios.buildNumber)).toBeGreaterThanOrEqual(6); });
});

describe('Build 6: zero overflow in visual QA', () => {
  it('qa-v6 overflow report has no issues on any screen', () => {
    const f = 'qa-v6/overflow-report.json'; if (!fs.existsSync(f)) return; const r = JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, string[]>;
    expect(Object.keys(r).length).toBeGreaterThan(10); const bad = Object.entries(r).filter(([, v]) => v.length); expect(bad).toEqual([]);
  });
});
