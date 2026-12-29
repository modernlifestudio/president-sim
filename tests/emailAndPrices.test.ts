import { afterEach, describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { DAY_MS, ANALYTICS_EVENTS, parseGrowth, startSession, track, type GrowthState } from '../src/ui/growth';
import { createEmailUpdates, defaultEmailState, EMAIL_UPDATES_KEY, shouldOfferEmail, subscribeFallbackUrl, type EmailState } from '../src/ui/emailUpdates';
import * as E from '../src/engine';
import { fallbackPrice, displayPrice, readStorefrontSafely, setFallbackStorefront } from '../src/engine/conversion';
import { localizedPackPrice } from '../src/i18n/format';

const NOW = Date.UTC(2026, 11, 29);
function growth(sessions: number): GrowthState { return { ...startSession(null, NOW, { existingUser: false }), sessions }; }
function harness(open = true) {
  const m = new Map<string, string>();
  const store = { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => { m.set(k, v); } };
  const openBrowser = vi.fn(async (_url: string) => open);
  return { m, store, openBrowser, email: createEmailUpdates({ store, openBrowser }) };
}
afterEach(() => { setFallbackStorefront(null); vi.unstubAllGlobals(); });

describe('Email updates eligibility', () => {
  it('offers email updates from the third session only', () => {
    const e = defaultEmailState();
    expect(shouldOfferEmail(null, e, NOW)).toBe(false);
    expect(shouldOfferEmail(growth(3), null, NOW)).toBe(false);
    for (const n of [0, 1, 2]) expect(shouldOfferEmail(growth(n), e, NOW)).toBe(false);
    for (const n of [3, 4, 20]) expect(shouldOfferEmail(growth(n), e, NOW)).toBe(true);
  });

  it('snoozes for 30 days after dismissal and persists the snooze', async () => {
    const h = harness();
    await h.email.load();
    await h.email.dismiss(NOW);
    const reloaded = await createEmailUpdates({ store: h.store, openBrowser: h.openBrowser }).load();
    expect(reloaded?.snoozeUntil).toBe(NOW + 30 * DAY_MS);
    expect(shouldOfferEmail(growth(3), reloaded, NOW)).toBe(false);
    expect(shouldOfferEmail(growth(5), reloaded, NOW + 30 * DAY_MS - 1)).toBe(false);
    expect(shouldOfferEmail(growth(5), reloaded, NOW + 30 * DAY_MS)).toBe(true);
  });

  it('never offers again after the player subscribes', async () => {
    const h = harness();
    expect(await h.email.subscribe('player@example.com')).toBe('browser');
    expect(h.email.get()?.subscribed).toBe(false);
    expect(await h.email.confirmFallback()).toBe(true);
    const saved = h.m.get(EMAIL_UPDATES_KEY) ?? '';
    expect(saved).not.toContain('player@example.com');
    const reloaded = await createEmailUpdates({ store: h.store, openBrowser: h.openBrowser }).load() as EmailState;
    expect(reloaded.subscribed).toBe(true);
    expect(shouldOfferEmail(growth(3), reloaded, NOW)).toBe(false);
    expect(shouldOfferEmail(growth(99), reloaded, NOW + 3650 * DAY_MS)).toBe(false);
    await h.email.dismiss(NOW);
    expect(h.email.get()?.subscribed).toBe(true);
    expect(await h.email.subscribe('player@example.com')).toBe('already_subscribed');
  });

  it('opens the President Sim Substack page directly with an encoded email', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const h = harness();
    const address = 'player+news@example.com';
    expect(await h.email.subscribe('  ' + address + '  ')).toBe('browser');
    expect(h.openBrowser).toHaveBeenCalledTimes(1);
    expect(h.openBrowser).toHaveBeenCalledWith('https://presidentsimgame.substack.com/subscribe?email=player%2Bnews%40example.com');
    expect(subscribeFallbackUrl(address)).toBe('https://presidentsimgame.substack.com/subscribe?email=' + encodeURIComponent(address));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('does not subscribe when the address is invalid or the browser fails', async () => {
    const h = harness(false);
    expect(await h.email.subscribe('not-an-email')).toBe('invalid');
    expect(h.openBrowser).not.toHaveBeenCalled();
    expect(await h.email.subscribe('player@example.com')).toBe('error');
    expect(await h.email.confirmFallback()).toBe(false);
    expect(h.email.get()?.subscribed).toBe(false);
  });

  it('keeps email analytics events when saved growth data is reloaded', () => {
    const events = ['email_signup_shown', 'email_signup_submitted', 'email_signup_browser_opened', 'email_signup_subscribed', 'email_signup_failed', 'email_signup_dismissed'] as const;
    let g = growth(3);
    for (const e of events) { expect(ANALYTICS_EVENTS).toContain(e); g = track(g, e, NOW, { placement: 'card' }); }
    expect(parseGrowth(JSON.stringify(g))?.events.map((e) => e.name)).toEqual(expect.arrayContaining([...events]));
  });

  it('provides translated email copy and a permanent settings entry', () => {
    const app = readFileSync('App.tsx', 'utf8');
    expect(app).toContain('<EmailUpdatesSettings track={trackGrowth} />');
    expect(app).toContain('shouldOfferEmail(growth, emailState');
    const en = JSON.parse(readFileSync('src/i18n/locales/en/ui.json', 'utf8')) as Record<string, string>;
    for (const l of ['en', 'ja', 'de', 'ko']) {
      const d = JSON.parse(readFileSync('src/i18n/locales/' + l + '/ui.json', 'utf8')) as Record<string, string>;
      for (const k of Object.keys(en).filter((key) => key.startsWith('email.') || key === 'privacy.email_updates')) {
        expect(d[k], l + ' ' + k).toBeTruthy();
        expect(d[k]).not.toMatch(/\bAI\b|catholic|church|prayer|pope/i);
      }
    }
  });
});

describe('Fallback prices when StoreKit fails', () => {
  const pack = 'com.modernlifestudio.presidentsim.scenario.greenland';
  const bundle = E.SCENARIO_BUNDLE_PRODUCT;
  const full = E.FULL_UNLOCK_PRODUCT_ID;

  it('uses pounds for the UK storefront', async () => {
    expect(await readStorefrontSafely(async () => 'GBR')).toBe('GBR');
    for (const id of E.ALL_PACKS.map((p) => E.SCENARIO_PRODUCTS[p])) {
      expect(E.priceFor({}, id)).toBe('£0.99');
      expect(localizedPackPrice({}, id, E.FALLBACK_PRICES, E.priceFor)).toBe('£0.99');
    }
    expect(localizedPackPrice({}, bundle, E.FALLBACK_PRICES, E.priceFor)).toBe('£1.99');
    expect(E.priceFor({}, bundle)).toBe('£1.99');
    expect(displayPrice(null, full)).toBe('£1.99');
    expect(fallbackPrice(full)).toBe('£1.99');
  });

  it('uses dollars for every other or unknown storefront', () => {
    for (const code of ['USA', 'DEU', 'JPN', 'KOR', 'CAN', '', null]) {
      setFallbackStorefront(code);
      expect(localizedPackPrice({}, pack, E.FALLBACK_PRICES, E.priceFor)).toBe('$0.99');
      expect(localizedPackPrice({}, bundle, E.FALLBACK_PRICES, E.priceFor)).toBe('$1.99');
      expect(displayPrice(null, full)).toBe('$1.99');
    }
  });

  it('resets to dollars if reading the storefront fails', async () => {
    setFallbackStorefront('GBR');
    expect(await readStorefrontSafely(async () => { throw new Error('unavailable'); })).toBeNull();
    expect(fallbackPrice(pack)).toBe('$0.99');
  });

  it('always prefers live App Store prices', () => {
    for (const code of ['GBR', 'USA', 'JPN']) {
      setFallbackStorefront(code);
      const live = { [pack]: '¥160', [bundle]: '¥300', [full]: '¥300' };
      expect(localizedPackPrice(live, pack, E.FALLBACK_PRICES, E.priceFor)).toBe('¥160');
      expect(localizedPackPrice(live, bundle, E.FALLBACK_PRICES, E.priceFor)).toBe('¥300');
      expect(displayPrice(live[full], full)).toBe('¥300');
      expect(localizedPackPrice({ [pack]: '  ' }, pack, E.FALLBACK_PRICES, E.priceFor)).toBe(code === 'GBR' ? '£0.99' : '$0.99');
    }
  });
});
