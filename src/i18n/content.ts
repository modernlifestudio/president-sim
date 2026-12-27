/**
 * Content overlay loader (hooks for Phase 3).
 *
 * Game logic (ids, effects, triggers) stays in TypeScript and the English content stays the master.
 * Phase 3 drops translated text into per-locale JSON overlays keyed by content id:
 *   locales/<locale>/content/events.json        { "<eventId>": { "title": "...", "body": "...", "options": [{ "label": "...", "explanation": "..." }] } }
 *   locales/<locale>/content/scenarios.json     { "<scenarioId>": { ... translated text fields ... } }
 *   locales/<locale>/content/bills.json         { "<billId>": { "title": "...", "summary": "..." } }
 *   locales/<locale>/content/orders.json        { "<orderId>": { "title": "...", "summary": "..." } }
 *   locales/<locale>/content/achievements.json  { "<achievementId>": { "title": "...", "description": "..." } }
 *   locales/<locale>/content/catalog.json       { "<labelKey>": "..." }  (shared labels, source names, generated templates)
 * Any missing id or field falls back to the English object, so partial translations are safe.
 */
import { getLocale, type Locale } from './index';
import enEvents from './locales/en/content/events.json';
import enScenarios from './locales/en/content/scenarios.json';
import enBills from './locales/en/content/bills.json';
import enOrders from './locales/en/content/orders.json';
import enAchievements from './locales/en/content/achievements.json';
import enCatalog from './locales/en/content/catalog.json';
import deEvents from './locales/de/content/events.json';
import deScenarios from './locales/de/content/scenarios.json';
import deBills from './locales/de/content/bills.json';
import deOrders from './locales/de/content/orders.json';
import deAchievements from './locales/de/content/achievements.json';
import deCatalog from './locales/de/content/catalog.json';
import jaEvents from './locales/ja/content/events.json';
import jaScenarios from './locales/ja/content/scenarios.json';
import jaBills from './locales/ja/content/bills.json';
import jaOrders from './locales/ja/content/orders.json';
import jaAchievements from './locales/ja/content/achievements.json';
import jaCatalog from './locales/ja/content/catalog.json';
import koEvents from './locales/ko/content/events.json';
import koScenarios from './locales/ko/content/scenarios.json';
import koBills from './locales/ko/content/bills.json';
import koOrders from './locales/ko/content/orders.json';
import koAchievements from './locales/ko/content/achievements.json';
import koCatalog from './locales/ko/content/catalog.json';

export type ContentBucket = 'events' | 'scenarios' | 'bills' | 'orders' | 'achievements' | 'catalog';
export type ContentOverlay = Record<string, unknown>;

const OVERLAYS: Record<Locale, Record<ContentBucket, ContentOverlay>> = {
  en: { events: enEvents, scenarios: enScenarios, bills: enBills, orders: enOrders, achievements: enAchievements, catalog: enCatalog },
  de: { events: deEvents, scenarios: deScenarios, bills: deBills, orders: deOrders, achievements: deAchievements, catalog: deCatalog },
  ja: { events: jaEvents, scenarios: jaScenarios, bills: jaBills, orders: jaOrders, achievements: jaAchievements, catalog: jaCatalog },
  ko: { events: koEvents, scenarios: koScenarios, bills: koBills, orders: koOrders, achievements: koAchievements, catalog: koCatalog },
};

export function contentOverlay(bucket: ContentBucket, locale: Locale = getLocale()): ContentOverlay {
  return OVERLAYS[locale][bucket] ?? {};
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Deep-merges translated fields over an English value. Empty strings and missing fields keep the English text. */
export function mergeOverlay<T>(english: T, overlay: unknown): T {
  if (overlay === undefined || overlay === null) return english;
  if (typeof english === 'string') return (typeof overlay === 'string' && overlay.trim() ? overlay : english) as T;
  if (Array.isArray(english)) {
    if (!Array.isArray(overlay)) return english;
    return english.map((item, i) => mergeOverlay(item, overlay[i])) as T;
  }
  if (isPlainObject(english)) {
    if (!isPlainObject(overlay)) return english;
    const out: Record<string, unknown> = { ...(english as Record<string, unknown>) };
    for (const k of Object.keys(english as Record<string, unknown>)) if (k in overlay) out[k] = mergeOverlay((english as Record<string, unknown>)[k], overlay[k]);
    return out as T;
  }
  return english;
}

/** Returns the content item with the active locale's translated text fields applied (English when none exist). */
export function localizeContent<T>(bucket: ContentBucket, id: string, english: T, locale: Locale = getLocale()): T {
  if (locale === 'en') {
    const en = OVERLAYS.en[bucket]?.[id];
    return en === undefined ? english : mergeOverlay(english, en);
  }
  const hit = OVERLAYS[locale][bucket]?.[id];
  return hit === undefined ? english : mergeOverlay(english, hit);
}

/** Localizes a list of content items that carry an id. */
export function localizeContentList<T extends { id: string }>(bucket: ContentBucket, items: readonly T[], locale: Locale = getLocale()): T[] {
  return items.map((item) => localizeContent(bucket, item.id, item, locale));
}

/** Shared catalog label (source names, category names, generated templates) with English fallback. */
export function catalogLabel(key: string, english: string, locale: Locale = getLocale()): string {
  const v = OVERLAYS[locale][bucketSafe()]?.[key];
  return typeof v === 'string' && v.trim() ? v : english;
}
function bucketSafe(): ContentBucket { return 'catalog'; }
