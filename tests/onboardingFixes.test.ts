import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
import * as E from '../src/engine';
import * as GR from '../src/ui/growth';
import * as OB from '../src/ui/onboarding';
import { authenticateGameCenterForAchievement, isGameCenterSignedIn, syncGameCenter } from '../src/ui/gameCenter';

const app = readFileSync('App.tsx', 'utf8');
const onboarding = readFileSync('src/ui/onboarding.ts', 'utf8');

function memStore() {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => { m.set(k, v); }, m };
}
const newPresident = () => E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'PA', difficulty: 'accessible', seed: 3, fullGameUnlocked: false });

describe('1. Skippable 3-step first-month guide', () => {
  it('has the three approved steps in order', () => {
    expect(OB.GUIDE_STEPS).toEqual([
      'Open Day One in the Oval Office and make your first decision.',
      'Check your approval rating and the budget deadline.',
      'Tap Next Month to move forward.',
    ]);
  });

  it('progresses Next, Next, Got it and completes', () => {
    let g = OB.startGuide(OB.defaultGuide());
    expect(g.started).toBe(true);
    expect(OB.guideButtonLabel(g.step)).toBe('Next');
    g = OB.advanceGuide(g); expect(g.step).toBe(1);
    g = OB.advanceGuide(g); expect(g.step).toBe(2);
    expect(OB.guideButtonLabel(g.step)).toBe('Got it');
    g = OB.advanceGuide(g); expect(g.outcome).toBe('completed');
  });

  it('can be skipped at any step and never shows again', async () => {
    const store = memStore();
    for (const at of [0, 1, 2]) {
      let g = OB.defaultGuide();
      for (let i = 0; i < at; i++) g = OB.advanceGuide(g);
      g = OB.skipGuide(g);
      expect(g.outcome).toBe('skipped');
      await OB.saveGuide(store, g);
      const back = await OB.loadGuide(store);
      expect(OB.guideVisible(back, newPresident())).toBe(false);
    }
  });

  it('persists the current step across launches and survives bad data', async () => {
    const store = memStore();
    await OB.saveGuide(store, OB.advanceGuide(OB.startGuide(OB.defaultGuide())));
    expect((await OB.loadGuide(store)).step).toBe(1);
    expect(OB.parseGuide('not json')).toEqual(OB.defaultGuide());
    expect(OB.parseGuide('{"v":1,"step":99}').step).toBe(2);
  });

  it('only shows to new players in their first month as President', () => {
    const s = newPresident();
    expect(OB.guideVisible(OB.defaultGuide(), s)).toBe(true);
    expect(OB.guideVisible(OB.defaultGuide(), { ...s, monthsAsPresident: 1 })).toBe(false);
    expect(OB.guideVisible(OB.defaultGuide(), null)).toBe(false);
    expect(OB.guideVisible({ ...OB.defaultGuide(), outcome: 'completed' }, s)).toBe(false);
  });

  it('renders an inline, non-blocking card on the Desk with Skip and Next / Got it', () => {
    expect(app).toContain('{guideCard}');
    expect(app).toContain("testID=\"guide-skip\" label={t('onboarding.guide_skip')}");
    expect(app).toContain('testID="guide-next"');
    expect(app).toContain('OB.saveGuide(asyncStorageAdapter, n)');
    expect(app).not.toMatch(/<Modal[^>]*guide/);
  });
});

describe('2. Game Center sign-in deferred off first launch', () => {
  it('never authenticates at launch', () => {
    expect(app).not.toContain('authenticateGameCenter()');
    expect(app).not.toMatch(/authenticateGameCenter\b/);
    expect(OB.shouldAuthenticateGameCenter('launch', false)).toBe(false);
    expect(app).toContain('if (isGameCenterSignedIn()) setGameCenterAccessPoint(true);');
  });

  it('authenticates once on the first achievement unlock, and on an explicit Game Center tap', () => {
    expect(OB.shouldAuthenticateGameCenter('achievement', false)).toBe(true);
    expect(OB.shouldAuthenticateGameCenter('achievement', true)).toBe(false);
    expect(OB.shouldAuthenticateGameCenter('player', true)).toBe(true);
    expect(app).toContain('lazyGameCenterAfterAchievement();');
    expect(app).toContain('OB.GAME_CENTER_TRIED_KEY');
    expect(app).toContain('onGameCenter={async () => { const ok = await openGameCenterDashboard');
  });

  it('is a silent no-op when Game Center is unavailable', async () => {
    expect(isGameCenterSignedIn()).toBe(false);
    await expect(authenticateGameCenterForAchievement()).resolves.toBe(false);
    await expect(authenticateGameCenterForAchievement()).resolves.toBe(false);
    await expect(syncGameCenter(newPresident())).resolves.toBeUndefined();
  });
});

describe('3. Defaults-first setup, locked paid items off the main setup', () => {
  it('offers Start as President Whitmore as the primary action with Customize as secondary', () => {
    expect(OB.START_WITH_DEFAULTS_LABEL).toBe('Start as President Whitmore');
    expect(OB.CUSTOMIZE_LABEL).toBe('Customize your President');
    expect(app).toContain("testID=\"start-defaults\" label={t('onboarding.start_with_defaults')} onPress={() => startPresidency(true)}");
    expect(app).toContain("label={t('onboarding.customize')} onPress={() => setCustomizeOpen(true)}");
    expect(app).toContain('{customizeOpen ? <>');
    expect(app).toContain("useState(false); const [moreScenariosOpen");
    const d = E.defaultProfile();
    expect(d.lastName).toBe('Whitmore');
  });

  it('starts the defaults even if earlier choices were changed', () => {
    expect(app).toContain("useDefaults ? E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'PA', difficulty: 'accessible'");
    expect(app).toContain('onPress={() => startPresidency()}');
  });

  it('hides locked Crisis Mode and keeps locked packs behind More scenarios (optional)', () => {
    expect(OB.setupDifficulties(false)).toEqual(['accessible', 'standard']);
    expect(OB.setupDifficulties(true)).toContain('hardcore');
    const all = E.ALL_PACKS;
    expect(OB.primarySetupPacks(all, () => false)).toEqual([]);
    expect(OB.lockedSetupPacks(all, () => false)).toEqual([...all]);
    expect(OB.primarySetupPacks(all, (id) => id === all[0])).toEqual([all[0]]);
    expect(OB.MORE_SCENARIOS_LABEL).toBe('More scenarios (optional)');
    expect(app).toContain('testID="more-scenarios"');
    expect(app).toContain("{t('onboarding.more_scenarios')}");
    expect(app).toContain('{moreScenariosOpen ? <View');
  });
});

describe('4. Title screen copy', () => {
  it('shows the free-years line under the main button', () => {
    expect(OB.FREE_YEARS_LINE).toBe('Your first two years in office are free.');
    const i = app.indexOf('testID="take-oath"');
    const j = app.indexOf("t('onboarding.free_years_line')");
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    expect(j - i).toBeLessThan(200);
  });

  it('moves Unlock Full Game off the first title screen into More ways to play', () => {
    const title = app.slice(app.indexOf('// ---------- Title ----------'), app.indexOf('// ---------- Setup ----------'));
    expect(title).not.toContain('<Btn kind="quiet" label="Unlock Full Game"');
    expect(title).toContain("testID=\"title-unlock\" label={t('app.unlock_full_game')}");
    expect(title.indexOf('title-unlock')).toBeGreaterThan(title.indexOf('moreWays ? <Card'));
    expect(title).toContain("t('app.restore_purchases')");
  });
});

describe('5. On-device onboarding funnel', () => {
  it('records each funnel step once, and keeps it after reload', async () => {
    let g = GR.startSession(null, 1000, { existingUser: false });
    for (const step of OB.FUNNEL_STEPS) { g = GR.track(g, step, 1001); g = GR.track(g, step, 1002); }
    const store = memStore();
    await GR.saveGrowth(store, g);
    const back = (await GR.loadGrowth(store))!;
    const counts = OB.funnelCounts(back.events);
    for (const step of OB.FUNNEL_STEPS) expect(counts[step], step).toBe(1);
    expect(OB.funnelReached(back.events, 'paywall_seen')).toBe(true);
  });

  it('wires the funnel into setup, oath, first decision, months and paywall', () => {
    expect(app).toContain("trackGrowth('setup_started')");
    expect(app).toContain("trackGrowth('oath_taken')");
    expect(app).toContain("if (r.ok) trackGrowth('first_decision')");
    expect(app).toContain("trackGrowth('month_1_completed')");
    expect(app).toContain("trackGrowth('month_3_completed')");
    expect(app).toContain("trackGrowth('paywall_seen')");
    expect(app).toContain("trackGrowth('guide_started')");
    expect(app).toContain("trackGrowth('guide_completed')");
    expect(app).toContain("trackGrowth('guide_skipped')");
  });

  it('month counters follow real play', () => {
    const s = newPresident();
    expect(s.monthsAsPresident).toBe(0);
    E.nextMonth(s); expect(s.monthsAsPresident).toBe(1);
    E.nextMonth(s); E.nextMonth(s); expect(s.monthsAsPresident).toBe(3);
  });
});

describe('Copy guardrails', () => {
  const files = [app, onboarding, readFileSync('src/ui/gameCenter.ts', 'utf8')];
  it('uses American English', () => {
    for (const f of files) expect(f).not.toMatch(/\b(customis|colour|favourite|optimis|organis)/i);
    expect(onboarding).toContain('Customize your President');
  });
  it('has zero AI wording and no Modern Life or Catholic references in the new onboarding copy', () => {
    const copy = [OB.GUIDE_STEPS.join(' '), OB.START_WITH_DEFAULTS_LABEL, OB.CUSTOMIZE_LABEL, OB.MORE_SCENARIOS_LABEL, OB.FREE_YEARS_LINE, 'Your first month', 'Skip', 'Next', 'Got it'].join(' ');
    expect(copy).not.toMatch(/\bAI\b|artificial intelligence|chatbot|machine learning/i);
    expect(copy).not.toMatch(/modern life|catholic|church|pope|prayer|vatican/i);
    const card = app.slice(app.indexOf('const guideCard'), app.indexOf('const sender ='));
    expect(card).not.toMatch(/\bAI\b|artificial intelligence|chatbot|modern life|catholic/i);
  });
});
