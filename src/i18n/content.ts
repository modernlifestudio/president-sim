/**
 * Content overlay loader (hooks for Phase 3).
 *
 * Game logic (ids, effects, triggers) stays in TypeScript and the English content stays the master.
 * Phase 3 drops translated text into per-locale JSON overlays keyed by content id:
 *   locales/<locale>/content/events.json        { "<eventId>": { "title": "...", "body": "...", "options": [{ "label": "...", "explain": "..." }] } }
 *   locales/<locale>/content/events/<chunk>.json  same shape, split into reviewable chunks and merged over events.json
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
import enScenariosMeta from './locales/en/content/scenarios-meta.json';
import deScenariosMeta from './locales/de/content/scenarios-meta.json';
import jaScenariosMeta from './locales/ja/content/scenarios-meta.json';
import koScenariosMeta from './locales/ko/content/scenarios-meta.json';
// Scenario body overlays, chunked by library group so each file stays reviewable.
// locales/<locale>/content/scenarios/<group>.json  { "<scenarioId>": { "background", "intelBriefing", "intelUncertainty", "intelRecommendation", "options": [{ "label", "benefits", "risks", ... }] } }
import deScenTaiwanChina from './locales/de/content/scenarios/taiwan-china.json';
import deScenIranMideast from './locales/de/content/scenarios/iran-mideast.json';
import deScenRussiaEurope from './locales/de/content/scenarios/russia-europe.json';
import deScenGlobalConflicts from './locales/de/content/scenarios/global-conflicts.json';
import deScenAlliesBetrayal from './locales/de/content/scenarios/allies-betrayal.json';
import deScenDomesticPolitics from './locales/de/content/scenarios/domestic-politics.json';
import deScenEconomicCrisis from './locales/de/content/scenarios/economic-crisis.json';
import deScenTechCyber from './locales/de/content/scenarios/tech-cyber.json';
import deScenNaturalDisaster from './locales/de/content/scenarios/natural-disaster.json';
import deScenDiplomaticOpportunity from './locales/de/content/scenarios/diplomatic-opportunity.json';
import deScenIntelligenceSecurity from './locales/de/content/scenarios/intelligence-security.json';
import deScenExtremeRare from './locales/de/content/scenarios/extreme-rare.json';
// Japanese scenario body overlays (Phase 3 step 21 onward).
import jaScenTaiwanChina from './locales/ja/content/scenarios/taiwan-china.json';
import jaScenIranMideast from './locales/ja/content/scenarios/iran-mideast.json';
import jaScenRussiaEurope from './locales/ja/content/scenarios/russia-europe.json';
import jaScenGlobalConflicts from './locales/ja/content/scenarios/global-conflicts.json';
import jaScenAlliesBetrayal from './locales/ja/content/scenarios/allies-betrayal.json';
import jaScenDomesticPolitics from './locales/ja/content/scenarios/domestic-politics.json';
import jaScenEconomicCrisis from './locales/ja/content/scenarios/economic-crisis.json';
import jaScenTechCyber from './locales/ja/content/scenarios/tech-cyber.json';
import jaScenNaturalDisaster from './locales/ja/content/scenarios/natural-disaster.json';
import jaScenDiplomaticOpportunity from './locales/ja/content/scenarios/diplomatic-opportunity.json';
import jaScenIntelligenceSecurity from './locales/ja/content/scenarios/intelligence-security.json';
import jaScenExtremeRare from './locales/ja/content/scenarios/extreme-rare.json';
// Korean scenario body overlays (Phase 3 step 35 onward).
import koScenTaiwanChina from './locales/ko/content/scenarios/taiwan-china.json';
import koScenIranMideast from './locales/ko/content/scenarios/iran-mideast.json';
import koScenRussiaEurope from './locales/ko/content/scenarios/russia-europe.json';
import koScenGlobalConflicts from './locales/ko/content/scenarios/global-conflicts.json';
import koScenAlliesBetrayal from './locales/ko/content/scenarios/allies-betrayal.json';
import koScenDomesticPolitics from './locales/ko/content/scenarios/domestic-politics.json';
import koScenEconomicCrisis from './locales/ko/content/scenarios/economic-crisis.json';
import koScenTechCyber from './locales/ko/content/scenarios/tech-cyber.json';
import koScenNaturalDisaster from './locales/ko/content/scenarios/natural-disaster.json';
import koScenDiplomaticOpportunity from './locales/ko/content/scenarios/diplomatic-opportunity.json';
import koScenIntelligenceSecurity from './locales/ko/content/scenarios/intelligence-security.json';
import koScenExtremeRare from './locales/ko/content/scenarios/extreme-rare.json';
// Event text overlays, chunked by source library so each file stays reviewable.
// locales/<locale>/content/events/<chunk>.json  { "<eventId>": { "title", "body", "options": [{ "label", "explain" }] } }
import deEventsLibrary from './locales/de/content/events/library.json';
import deEventsPresidencyAnd10 from './locales/de/content/events/presidency-and-10.json';
import deEventsCrises2 from './locales/de/content/events/crises2.json';
import deEventsChains2 from './locales/de/content/events/chains2.json';
import deEventsCrises3 from './locales/de/content/events/crises3.json';
import deEventsChains3 from './locales/de/content/events/chains3.json';
import deEventsEvents2a from './locales/de/content/events/events2a.json';
import deEventsEvents2c from './locales/de/content/events/events2c.json';
import deEventsEvents2b from './locales/de/content/events/events2b.json';
import deEventsEvents2d from './locales/de/content/events/events2d.json';
import deEventsEvents3a from './locales/de/content/events/events3a.json';
import deEventsEvents3b from './locales/de/content/events/events3b.json';
import deEventsEvents3c from './locales/de/content/events/events3c.json';
import deEventsEvents3d from './locales/de/content/events/events3d.json';
import deEventsEvents3e from './locales/de/content/events/events3e.json';
import deEventsEvents3f from './locales/de/content/events/events3f.json';
import deEventsEvents3g from './locales/de/content/events/events3g.json';
import deEventsEvents3h from './locales/de/content/events/events3h.json';
import deEventsEvents3i from './locales/de/content/events/events3i.json';
import deEventsLegacy from './locales/de/content/events/legacy.json';
import jaEventsLibrary from './locales/ja/content/events/library.json';
import jaEventsPresidencyAnd10 from './locales/ja/content/events/presidency-and-10.json';
import jaEventsCrises2 from './locales/ja/content/events/crises2.json';
import jaEventsChains2 from './locales/ja/content/events/chains2.json';
import jaEventsCrises3 from './locales/ja/content/events/crises3.json';
import jaEventsChains3 from './locales/ja/content/events/chains3.json';
import jaEventsEvents2a from './locales/ja/content/events/events2a.json';
import jaEventsEvents2b from './locales/ja/content/events/events2b.json';
import jaEventsEvents2c from './locales/ja/content/events/events2c.json';
import jaEventsEvents2d from './locales/ja/content/events/events2d.json';
import jaEventsEvents3a from './locales/ja/content/events/events3a.json';
import jaEventsEvents3b from './locales/ja/content/events/events3b.json';
import jaEventsEvents3c from './locales/ja/content/events/events3c.json';
import jaEventsEvents3d from './locales/ja/content/events/events3d.json';
import jaEventsEvents3e from './locales/ja/content/events/events3e.json';
import jaEventsEvents3f from './locales/ja/content/events/events3f.json';
import jaEventsEvents3g from './locales/ja/content/events/events3g.json';
import jaEventsEvents3h from './locales/ja/content/events/events3h.json';
import jaEventsEvents3i from './locales/ja/content/events/events3i.json';
import jaEventsLegacy from './locales/ja/content/events/legacy.json';
import koEventsLibrary from './locales/ko/content/events/library.json';
import koEventsPresidencyAnd10 from './locales/ko/content/events/presidency-and-10.json';
import koEventsCrises2 from './locales/ko/content/events/crises2.json';
import koEventsChains2 from './locales/ko/content/events/chains2.json';
import koEventsCrises3 from './locales/ko/content/events/crises3.json';
import koEventsChains3 from './locales/ko/content/events/chains3.json';
import koEventsEvents2a from './locales/ko/content/events/events2a.json';
import koEventsEvents2b from './locales/ko/content/events/events2b.json';
import koEventsEvents2c from './locales/ko/content/events/events2c.json';
import koEventsEvents2d from './locales/ko/content/events/events2d.json';
import koEventsEvents3a from './locales/ko/content/events/events3a.json';
import koEventsEvents3b from './locales/ko/content/events/events3b.json';
import koEventsEvents3c from './locales/ko/content/events/events3c.json';
import koEventsEvents3d from './locales/ko/content/events/events3d.json';
import koEventsEvents3e from './locales/ko/content/events/events3e.json';
import koEventsEvents3f from './locales/ko/content/events/events3f.json';
import koEventsEvents3g from './locales/ko/content/events/events3g.json';
import koEventsEvents3h from './locales/ko/content/events/events3h.json';
import koEventsEvents3i from './locales/ko/content/events/events3i.json';
import koEventsLegacy from './locales/ko/content/events/legacy.json';

export type ContentBucket = 'events' | 'scenarios' | 'bills' | 'orders' | 'achievements' | 'catalog';
export type ContentOverlay = Record<string, unknown>;

const OVERLAYS: Record<Locale, Record<ContentBucket, ContentOverlay>> = {
  en: { events: enEvents, scenarios: enScenarios, bills: enBills, orders: enOrders, achievements: enAchievements, catalog: enCatalog },
  de: { events: deEvents, scenarios: deScenarios, bills: deBills, orders: deOrders, achievements: deAchievements, catalog: deCatalog },
  ja: { events: jaEvents, scenarios: jaScenarios, bills: jaBills, orders: jaOrders, achievements: jaAchievements, catalog: jaCatalog },
  ko: { events: koEvents, scenarios: koScenarios, bills: koBills, orders: koOrders, achievements: koAchievements, catalog: koCatalog },
};

/** Event text overlay: translated title, body and per-option label/explain, matched by option index. */
export type EventOverlay = { title?: string; body?: string; options?: { label?: string; explain?: string }[] };

function mergeEventChunks(...chunks: unknown[]): Record<string, EventOverlay> {
  const out: Record<string, EventOverlay> = {};
  for (const chunk of chunks) if (chunk && typeof chunk === 'object' && !Array.isArray(chunk)) Object.assign(out, chunk);
  return out;
}

// Chunked event overlays merged over the base events.json of each locale. Missing ids fall back to English.
OVERLAYS.de.events = mergeEventChunks(deEvents, deEventsLibrary, deEventsPresidencyAnd10, deEventsCrises2, deEventsChains2, deEventsCrises3, deEventsChains3, deEventsEvents2a, deEventsEvents2c, deEventsEvents2b, deEventsEvents2d, deEventsEvents3a, deEventsEvents3b, deEventsEvents3c, deEventsEvents3d, deEventsEvents3e, deEventsEvents3f, deEventsEvents3g, deEventsEvents3h, deEventsEvents3i, deEventsLegacy);
OVERLAYS.ja.events = mergeEventChunks(jaEvents, jaEventsLibrary, jaEventsPresidencyAnd10, jaEventsCrises2, jaEventsChains2, jaEventsCrises3, jaEventsChains3, jaEventsEvents2a, jaEventsEvents2b, jaEventsEvents2c, jaEventsEvents2d, jaEventsEvents3a, jaEventsEvents3b, jaEventsEvents3c, jaEventsEvents3d, jaEventsEvents3e, jaEventsEvents3f, jaEventsEvents3g, jaEventsEvents3h, jaEventsEvents3i, jaEventsLegacy);
OVERLAYS.ko.events = mergeEventChunks(koEvents, koEventsLibrary, koEventsPresidencyAnd10, koEventsCrises2, koEventsChains2, koEventsCrises3, koEventsChains3, koEventsEvents2a, koEventsEvents2b, koEventsEvents2c, koEventsEvents2d, koEventsEvents3a, koEventsEvents3b, koEventsEvents3c, koEventsEvents3d, koEventsEvents3e, koEventsEvents3f, koEventsEvents3g, koEventsEvents3h, koEventsEvents3i, koEventsLegacy);

/** Event ids that have a text overlay in the given locale (used by coverage tests). */
export function eventOverlayIds(locale: Locale): string[] {
  return Object.keys(OVERLAYS[locale]?.events ?? {});
}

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
  const v = OVERLAYS[locale].catalog?.[key];
  return typeof v === 'string' && v.trim() ? v : english;
}

// ---------------------------------------------------------------------------
// Display helpers for core game content (bills, executive orders, achievements).
//
// Overlays are static JSON bundled at build time, so a lookup is one property read.
// Localized copies are cached per locale and content id and rebuilt only when the
// locale changes. The English source objects are never mutated, and ids, effects
// and every other logic field are carried over unchanged: only display text differs.
// ---------------------------------------------------------------------------

type BillText = { id: string; title: string; summary: string; approvalIssues: string[] };
type OrderText = { id: string; title: string; summary: string; approvalIssues: string[] };
type AchievementText = { id: string; title: string; desc: string };

const cache = new Map<string, unknown>();
let cacheLocale: Locale | null = null;

/**
 * Catalog rows and the detailed inspection of the same bill or order share an id,
 * but they are different objects: inspection adds live fields such as house, senate
 * and liveJudicialRisk. They must not share a cache entry, or opening a sheet after
 * the catalog has rendered returns the catalog row and the sheet crashes.
 *
 * Detailed inspections also carry values that change during play (passage odds,
 * capital cost, whether the bill can be introduced). Those are localized on each
 * call and are not stored, so a later inspection is not replaced by an earlier one.
 */
function cacheVariant(bucket: ContentBucket, english: unknown): 'catalog' | 'detail' {
  if (!english || typeof english !== 'object') return 'catalog';
  if (bucket === 'bills' && 'house' in english) return 'detail';
  if (bucket === 'orders' && 'liveJudicialRisk' in english) return 'detail';
  return 'catalog';
}

function cached<T>(bucket: ContentBucket, id: string, english: T, locale: Locale): T {
  if (cacheLocale !== locale) { cache.clear(); cacheLocale = locale; }
  if (cacheVariant(bucket, english) === 'detail') return localizeContent(bucket, id, english, locale);
  const key = bucket + ':catalog:' + id;
  const hit = cache.get(key);
  if (hit !== undefined) return hit as T;
  const value = localizeContent(bucket, id, english, locale);
  cache.set(key, value);
  return value;
}

/** Localized copy of a catalog bill (title, summary, approval issues). */
export function localizedBill<T extends BillText>(bill: T, locale: Locale = getLocale()): T {
  return cached('bills', bill.id, bill, locale);
}

/** Localized copy of a catalog executive order (title, summary, approval issues). */
export function localizedOrder<T extends OrderText>(order: T, locale: Locale = getLocale()): T {
  return cached('orders', order.id, order, locale);
}

/** Localized copy of an achievement (title, description). */
export function localizedAchievement<T extends AchievementText>(a: T, locale: Locale = getLocale()): T {
  return cached('achievements', a.id, a, locale);
}

/**
 * Display title for a bill stored in the save. Catalog bills resolve through their templateId,
 * so a language change also updates bills introduced earlier. Other bills keep their stored title.
 */
export function localizedBillTitle(bill: { title: string; templateId?: string }, locale: Locale = getLocale()): string {
  if (!bill.templateId) return bill.title;
  const o = OVERLAYS[locale].bills?.[bill.templateId] as { title?: unknown } | undefined;
  return o && typeof o.title === 'string' && o.title.trim() ? o.title : bill.title;
}

/** Display title for an executive order stored in the save (its id is the catalog id). */
export function localizedOrderTitle(order: { id: string; title: string }, locale: Locale = getLocale()): string {
  const o = OVERLAYS[locale].orders?.[order.id] as { title?: unknown } | undefined;
  return o && typeof o.title === 'string' && o.title.trim() ? o.title : order.title;
}

/** Event source labels (the chip on an inbox card), keyed by the English source name. */
const EVENT_SOURCE_KEYS: Record<string, string> = {
  'Chief of Staff': 'chiefOfStaff', Cabinet: 'cabinet', Intelligence: 'intelligence', Congress: 'congress', Governors: 'governors',
  Diplomacy: 'diplomacy', Scandals: 'scandals', Media: 'media', Economy: 'economy', Lobbyists: 'lobbyists', Emergencies: 'emergencies',
  Campaign: 'campaign', District: 'district', 'Party Whips': 'partyWhips',
};

/** Localized event source label, falling back to the English source name. */
export function localizedEventSource(source: string, locale: Locale = getLocale()): string {
  const slug = EVENT_SOURCE_KEYS[source];
  return slug ? catalogLabel('eventSource.' + slug, source, locale) : source;
}

/** Localized policy category label (economy, security, business, technology, society, energy). */
export function localizedCategoryLabel(category: string, english: string, locale: Locale = getLocale()): string {
  return catalogLabel('category.' + category, english, locale);
}


// ---------------------------------------------------------------------------
// Scenario, event, pack and scenario-category display overlays.
//
// scenarios-meta.json holds titles, stage-1 taglines and card summaries.
// scenarios.json / events.json hold deeper body text as later batches land.
// Missing ids or fields fall back to English. Source objects are never mutated.
// ---------------------------------------------------------------------------

type ScenarioMeta = { title?: string; subtitle?: string; summary?: string };

const SCENARIO_META: Record<Locale, Record<string, ScenarioMeta>> = {
  en: enScenariosMeta as Record<string, ScenarioMeta>,
  de: deScenariosMeta as Record<string, ScenarioMeta>,
  ja: jaScenariosMeta as Record<string, ScenarioMeta>,
  ko: koScenariosMeta as Record<string, ScenarioMeta>,
};

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function metaOf(id: string, locale: Locale): ScenarioMeta | undefined {
  const hit = SCENARIO_META[locale]?.[id];
  return hit && typeof hit === 'object' ? hit : undefined;
}

function textOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function fill(template: string, params: Record<string, string>): string {
  return template.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, k: string) => (k in params ? params[k] : ''));
}

function catalogText(key: string, locale: Locale): string | undefined {
  const v = OVERLAYS[locale].catalog?.[key];
  return typeof v === 'string' && v.trim() ? v : undefined;
}

type ScenarioOptionLike = {
  id: string;
  label: string;
  benefits: string;
  risks: string;
  publicReaction: string;
  internationalReaction: string;
  delayed?: { summary: string }[];
};

type ScenarioStageLike = {
  stage: number;
  headline: string;
  situation: string;
  intelBriefing: string;
  intelUncertainty: string;
  intelRecommendation: string;
  options: ScenarioOptionLike[];
};

type ScenarioLike = {
  id: string;
  name: string;
  initialSituation: string;
  options?: ScenarioOptionLike[];
  escalationStage?: ScenarioStageLike;
  resolutionStage?: ScenarioStageLike;
};

const OPTION_KEYS: Record<string, string> = {
  'esc-resolve': 'scenario.esc.resolve',
  'esc-summit': 'scenario.esc.summit',
  'esc-contain': 'scenario.esc.contain',
  'res-accord': 'scenario.res.accord',
  'res-leverage': 'scenario.res.leverage',
  'res-quiet': 'scenario.res.quiet',
};

function optionStem(optionId: string): string | undefined {
  for (const stem of Object.keys(OPTION_KEYS)) if (optionId.endsWith('-' + stem)) return stem;
  return undefined;
}

function localizeSharedOption(option: ScenarioOptionLike, englishName: string, localizedName: string, locale: Locale): ScenarioOptionLike {
  const stem = optionStem(option.id);
  if (!stem || locale === 'en') return option;
  const base = OPTION_KEYS[stem];
  const next = { ...option };
  const label = catalogText(base + '.label', locale);
  const benefits = catalogText(base + '.benefits', locale);
  const risks = catalogText(base + '.risks', locale);
  const pub = catalogText(base + '.public', locale);
  const intl = catalogText(base + '.intl', locale);
  if (label) next.label = label;
  if (benefits) next.benefits = benefits;
  if (risks) next.risks = risks;
  if (pub) next.publicReaction = pub;
  if (intl) {
    const tag = actorTagOf(option.internationalReaction);
    next.internationalReaction = stripEmptyBrackets(fill(intl, { p1: tag }));
  }
  if (option.delayed) {
    const delayedTpl = catalogText(base + '.delayed', locale);
    next.delayed = option.delayed.map((d) => ({ ...d, summary: delayedTpl ? fill(delayedTpl, { p1: localizedName }) : d.summary }));
  }
  void englishName;
  return next;
}

/** Actor tag in a trailing bracket group, e.g. "... restraint (CHINA)." or "...（中国）。"; empty when there is none. */
function actorTagOf(reaction: string): string {
  const m = reaction.match(/[(\uFF08]\s*([^()\uFF08\uFF09]*?)\s*[)\uFF09][\s.\u3002!\uFF01?\uFF1F]*$/);
  return m ? m[1] : '';
}

/** Removes empty bracket pairs such as "()", "( )" or "（）", plus a space left in front of them. */
function stripEmptyBrackets(text: string): string {
  return text.replace(/[ \u00A0\u3000]*[(\uFF08][\s\u00A0\u3000]*[)\uFF09]/g, '');
}

// ---------------------------------------------------------------------------
// Scenario body overlays.
//
// Each locale can ship scenario body text in chunk files under
// locales/<locale>/content/scenarios/<group>.json, keyed by scenario id. Chunks are
// merged over locales/<locale>/content/scenarios.json. Any scenario or field that is
// missing keeps the English source text (or the shared generated templates below).
// ---------------------------------------------------------------------------

type ScenarioOptionOverlay = {
  label?: string;
  benefits?: string;
  risks?: string;
  publicReaction?: string;
  internationalReaction?: string;
  delayed?: { summary?: string; headline?: string }[];
};

type ScenarioStageOverlay = {
  headline?: string;
  situation?: string;
  intelBriefing?: string;
  intelUncertainty?: string;
  intelRecommendation?: string;
  options?: ScenarioOptionOverlay[];
};

export type ScenarioBodyOverlay = {
  name?: string;
  initialSituation?: string;
  background?: string;
  whyDeveloped?: string;
  intelBriefing?: string;
  intelUncertainty?: string;
  intelRecommendation?: string;
  resolutionConditions?: string;
  escalationPaths?: string[];
  deescalationPaths?: string[];
  escalationPath?: string;
  deescalationPath?: string;
  options?: ScenarioOptionOverlay[];
  stage1?: ScenarioStageOverlay;
  escalationStage?: ScenarioStageOverlay;
  resolutionStage?: ScenarioStageOverlay;
};

function mergeChunks(...chunks: unknown[]): Record<string, ScenarioBodyOverlay> {
  const out: Record<string, ScenarioBodyOverlay> = {};
  for (const chunk of chunks) if (isPlainObject(chunk)) Object.assign(out, chunk);
  return out;
}

const SCENARIO_BODIES: Record<Locale, Record<string, ScenarioBodyOverlay>> = {
  en: mergeChunks(enScenarios),
  de: mergeChunks(deScenarios, deScenTaiwanChina, deScenIranMideast, deScenRussiaEurope, deScenGlobalConflicts, deScenAlliesBetrayal, deScenDomesticPolitics, deScenEconomicCrisis, deScenTechCyber, deScenNaturalDisaster, deScenDiplomaticOpportunity, deScenIntelligenceSecurity, deScenExtremeRare),
  ja: mergeChunks(jaScenarios, jaScenTaiwanChina, jaScenIranMideast, jaScenRussiaEurope, jaScenGlobalConflicts, jaScenAlliesBetrayal, jaScenDomesticPolitics, jaScenEconomicCrisis, jaScenTechCyber, jaScenNaturalDisaster, jaScenDiplomaticOpportunity, jaScenIntelligenceSecurity, jaScenExtremeRare),
  ko: mergeChunks(koScenarios, koScenTaiwanChina, koScenIranMideast, koScenRussiaEurope, koScenGlobalConflicts, koScenAlliesBetrayal, koScenDomesticPolitics, koScenEconomicCrisis, koScenTechCyber, koScenNaturalDisaster, koScenDiplomaticOpportunity, koScenIntelligenceSecurity, koScenExtremeRare),
};

/** Scenario ids that have a body overlay in the given locale (used by coverage tests). */
export function scenarioBodyOverlayIds(locale: Locale): string[] {
  return Object.keys(SCENARIO_BODIES[locale] ?? {});
}

function bodyOf(id: string, locale: Locale): ScenarioBodyOverlay | undefined {
  const hit = SCENARIO_BODIES[locale]?.[id];
  return hit && typeof hit === 'object' ? hit : undefined;
}

function overlayText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

const BG_TAIL =
  ' Senior national security, economic, and legislative advisers have convened in the Situation Room to present options that balance domestic political survival against long-term strategic credibility. ' +
  'No single course eliminates every risk: acting forcefully could trigger costly retaliation or fiscal strain, while delaying or conceding could weaken deterrence, rattle markets, and invite further challenges later in your term.';

const ESC_PATH_PREFIX = 'Escalation could broaden ';
const ESC_PATH_SUFFIX = ' into allied disputes, market shocks, or follow-on crises.';
const DE_PATH_PREFIX = 'Sustained backchannel diplomacy or targeted domestic stabilization can contain ';
const DE_PATH_SUFFIX = ' before secondary shocks spread.';

type Stage1Pattern = { stance: string; pubPrefix: string; pubSuffix: string; delPrefix: string; delSuffix: string; intl: string };

const STAGE1_PATTERNS: Stage1Pattern[] = [
  {
    stance: 'firm',
    pubPrefix: 'Supporters praise decisive presidential leadership in ',
    pubSuffix: ', while skeptics warn the response carries steep long-term costs.',
    delPrefix: 'Your firm posture during ',
    delSuffix: ' set a clear precedent, though critics still point to the financial and diplomatic strain.',
    intl: 'Foreign ministries take immediate notice of Washington\u2019s assertive line, with rivals testing for overreach and allies gauging endurance.',
  },
  {
    stance: 'diplomatic',
    pubPrefix: 'Moderates and editorial boards welcome coalition diplomacy on ',
    pubSuffix: ', though hawks argue Washington gave up leverage too early.',
    delPrefix: 'Multilateral diplomacy from ',
    delSuffix: ' strengthened allied coordination and eased secondary market jitters.',
    intl: 'Allied capitals strongly endorse the coordinated diplomatic track and commit envoys to sustain the effort.',
  },
  {
    stance: 'domestic',
    pubPrefix: 'Families and local officials welcome the tangible domestic focus during ',
    pubSuffix: ', even as fiscal conservatives question the price tag.',
    delPrefix: 'Domestic relief and institutional reforms launched during ',
    delSuffix: ' cushioned households, while adding pressure to the federal deficit.',
    intl: 'Overseas observers read the move as Washington prioritizing home-front resilience over immediate foreign entanglement.',
  },
  {
    stance: 'bold',
    pubPrefix: 'The high-stakes initiative in ',
    pubSuffix: ' dominates national coverage, drawing sharp praise from backers and fierce scrutiny from opponents.',
    delPrefix: 'The bold gamble in ',
    delSuffix: ' reshaped expectations in Washington and abroad, producing lasting strategic shifts.',
    intl: 'Foreign leaders scramble to recalibrate around an unexpectedly ambitious White House play.',
  },
  {
    stance: 'cautious',
    pubPrefix: 'Cautious voters appreciate avoiding a rushed entanglement over ',
    pubSuffix: ', while critics accuse the administration of drifting.',
    delPrefix: 'Restraint during ',
    delSuffix: ' spared immediate federal resources, though opponents argue hesitation emboldened challengers.',
    intl: 'Partners note Washington\u2019s restrained posture and quietly begin preparing contingency plans of their own.',
  },
];

function wrapped(text: string, prefix: string, suffix: string): boolean {
  return text.length >= prefix.length + suffix.length && text.startsWith(prefix) && text.endsWith(suffix);
}

function mergeDelayed<D extends { summary: string; headline?: string }>(english: D[] | undefined, overlay: ScenarioOptionOverlay['delayed']): D[] | undefined {
  if (!english || !Array.isArray(overlay)) return english;
  return english.map((d, i) => {
    const o = overlay[i];
    if (!o) return d;
    const next = { ...d };
    const summary = overlayText(o.summary);
    if (summary) next.summary = summary;
    const headline = overlayText(o.headline);
    if (headline && 'headline' in d) next.headline = headline;
    return next;
  });
}

/** Applies translated option text (by index) over an option, keeping ids, effects and logic fields. */
function applyOptionOverlay<O extends ScenarioOptionLike>(option: O, overlay: ScenarioOptionOverlay | undefined): O {
  if (!overlay || typeof overlay !== 'object') return option;
  const next = { ...option };
  for (const f of ['label', 'benefits', 'risks', 'publicReaction', 'internationalReaction'] as const) {
    const v = overlayText(overlay[f]);
    if (v) next[f] = v;
  }
  const delayed = mergeDelayed(option.delayed as ({ summary: string; headline?: string }[] | undefined), overlay.delayed);
  if (delayed) next.delayed = delayed as O['delayed'];
  return next;
}

/**
 * Localizes one stage-1 option. Overlay text wins; otherwise the generated reaction and
 * delayed-summary templates (which embed the scenario name) are rewritten in the active language.
 */
function localizeStage1Option<O extends ScenarioOptionLike>(english: O, current: O, overlay: ScenarioOptionOverlay | undefined, localizedName: string, locale: Locale): O {
  let next = applyOptionOverlay({ ...current }, overlay);
  if (locale === 'en') return next;
  const pattern = STAGE1_PATTERNS.find((p) => wrapped(english.publicReaction, p.pubPrefix, p.pubSuffix));
  if (!pattern) return next;
  const base = 'scenario.stage1.' + pattern.stance;
  if (!overlayText(overlay?.publicReaction)) {
    const tpl = catalogText(base + '.public', locale);
    if (tpl) next.publicReaction = fill(tpl, { p1: localizedName });
  }
  if (!overlayText(overlay?.internationalReaction) && english.internationalReaction === pattern.intl) {
    const tpl = catalogText(base + '.intl', locale);
    if (tpl) next.internationalReaction = tpl;
  }
  if (english.delayed && next.delayed) {
    const tpl = catalogText(base + '.delayed', locale);
    next.delayed = next.delayed.map((d, i) => {
      const src = english.delayed?.[i];
      if (!tpl || !src || overlayText(overlay?.delayed?.[i]?.summary)) return d;
      return wrapped(src.summary, pattern.delPrefix, pattern.delSuffix) ? { ...d, summary: fill(tpl, { p1: localizedName }) } : d;
    }) as O['delayed'];
  }
  return next;
}

function stageOverlayOf(body: ScenarioBodyOverlay | undefined, branch: 'initial' | 'escalation' | 'resolution'): ScenarioStageOverlay | undefined {
  if (!body) return undefined;
  const hit = branch === 'initial' ? body.stage1 : branch === 'escalation' ? body.escalationStage : body.resolutionStage;
  return hit && typeof hit === 'object' ? hit : undefined;
}

const ESC_SIT_PREFIX = 'The initial response failed to contain the fallout from ';
const ESC_SIT_SUFFIX = ' Senior advisers warn that the next decision will determine whether this becomes a prolonged strategic crisis.';
const ESC_PATH_FALLBACK = 'Competing capitals are hardening their positions and demanding emergency action.';
const RES_SIT_PREFIX = 'Your initial posture created an opening to resolve ';
const RES_SIT_SUFFIX = ' How you close the deal will shape your long-term credibility at home and abroad.';
const RES_PATH_FALLBACK = 'Key stakeholders are now ready to negotiate terms.';
const ESC_INTEL_PREFIX = 'Fresh situation reports indicate that opposing decision-makers view Washington as either overextended or hesitant. ';

function middleOf(situation: string, prefix: string, name: string, suffix: string): string | null {
  const head = prefix + name + '. ';
  if (!situation.startsWith(head) || !situation.endsWith(suffix)) return null;
  return situation.slice(head.length, situation.length - suffix.length);
}

/**
 * Localized copy of one scenario stage.
 * Stage 1 uses the meta tagline and summary, body-overlay text for options, and shared templates for generated reactions.
 * Stage 2 uses shared templates; the scenario-specific path sentence comes from the body overlay or a shared path template.
 * `source` is the untranslated English scenario definition.
 */
export function localizeScenarioStage<T extends ScenarioStageLike>(
  source: { id: string; name: string; initialSituation: string },
  stage: T,
  branch: 'initial' | 'escalation' | 'resolution',
  locale: Locale = getLocale(),
): T {
  const body = bodyOf(source.id, locale);
  const overlayStage = stageOverlayOf(body, branch);
  const merged = overlayStage === undefined ? clonePlain(stage) : mergeOverlay(clonePlain(stage), overlayStage);
  if (locale === 'en') return merged;

  const meta = metaOf(source.id, locale);
  const localizedName = textOr(meta?.title, source.name);
  const localizedSummary = textOr(meta?.summary, source.initialSituation);

  if (branch === 'initial') {
    if (!overlayText(overlayStage?.headline)) {
      if (meta?.subtitle) merged.headline = meta.subtitle;
      else {
        const tpl = catalogText('scenario.stage1.headline', locale);
        if (tpl) merged.headline = fill(tpl, { p1: localizedName });
      }
    }
    if (!overlayText(overlayStage?.situation) && stage.situation === source.initialSituation) merged.situation = localizedSummary;
    if (!overlayText(overlayStage?.intelBriefing)) merged.intelBriefing = textOr(body?.intelBriefing, merged.intelBriefing);
    if (!overlayText(overlayStage?.intelUncertainty)) merged.intelUncertainty = textOr(body?.intelUncertainty, merged.intelUncertainty);
    if (!overlayText(overlayStage?.intelRecommendation)) merged.intelRecommendation = textOr(body?.intelRecommendation, merged.intelRecommendation);
    const optionOverlays = overlayStage?.options ?? body?.options;
    merged.options = stage.options.map((o, i) => localizeStage1Option(o, merged.options[i] ?? clonePlain(o), optionOverlays?.[i], localizedName, locale));
    return merged;
  }

  const kind = branch === 'escalation' ? 'escalation' : 'resolution';
  const headlineEn = source.name + (kind === 'escalation' ? ': Escalation Point' : ': Settlement Framework');
  if (!overlayText(overlayStage?.headline) && stage.headline === headlineEn) {
    const tpl = catalogText('scenario.' + kind + '.headline', locale);
    if (tpl) merged.headline = fill(tpl, { p1: localizedName });
  }

  if (kind === 'escalation') {
    const mid = middleOf(stage.situation, ESC_SIT_PREFIX, source.name, ESC_SIT_SUFFIX);
    const tpl = catalogText('scenario.escalation.situation', locale);
    if (!overlayText(overlayStage?.situation) && mid !== null && tpl) {
      let path = mid;
      const overlayPath = overlayText(body?.escalationPath) ?? overlayText(body?.escalationPaths?.[0]);
      const pathTpl = catalogText('scenario.escalation.path', locale);
      if (overlayPath) path = overlayPath;
      else if (mid === ESC_PATH_FALLBACK) path = catalogText('scenario.escalation.pathFallback', locale) ?? mid;
      else if (pathTpl && mid === ESC_PATH_PREFIX + source.name + ESC_PATH_SUFFIX) path = fill(pathTpl, { p1: localizedName });
      merged.situation = fill(tpl, { p1: localizedName, p2: path });
    }
    const prefix = catalogText('scenario.escalation.intelPrefix', locale);
    if (!overlayText(overlayStage?.intelBriefing) && prefix && stage.intelBriefing.startsWith(ESC_INTEL_PREFIX)) {
      const rest = stage.intelBriefing.slice(ESC_INTEL_PREFIX.length);
      merged.intelBriefing = prefix + textOr(body?.intelBriefing, rest);
    }
    const unc = catalogText('scenario.escalation.intelUncertainty', locale);
    if (!overlayText(overlayStage?.intelUncertainty) && unc && stage.intelUncertainty === 'Backchannel intermediaries are sending mixed signals about whether the other side is preparing for a face-saving exit or testing American resolve.') merged.intelUncertainty = unc;
    const rec = catalogText('scenario.escalation.intelRecommendation', locale);
    if (!overlayText(overlayStage?.intelRecommendation) && rec && stage.intelRecommendation === 'Combine credible deterrence or domestic stabilization with a clearly defined diplomatic off-ramp before secondary shocks spread.') merged.intelRecommendation = rec;
  } else {
    const mid = middleOf(stage.situation, RES_SIT_PREFIX, source.name, RES_SIT_SUFFIX);
    const tpl = catalogText('scenario.resolution.situation', locale);
    if (!overlayText(overlayStage?.situation) && mid !== null && tpl) {
      let path = mid;
      const overlayPath = overlayText(body?.deescalationPath) ?? overlayText(body?.deescalationPaths?.[0]);
      const pathTpl = catalogText('scenario.resolution.path', locale);
      if (overlayPath) path = overlayPath;
      else if (mid === RES_PATH_FALLBACK) path = catalogText('scenario.resolution.pathFallback', locale) ?? mid;
      else if (pathTpl && mid === DE_PATH_PREFIX + source.name + DE_PATH_SUFFIX) path = fill(pathTpl, { p1: localizedName });
      merged.situation = fill(tpl, { p1: localizedName, p2: path });
    }
    const brief = catalogText('scenario.resolution.intelBriefing', locale);
    if (!overlayText(overlayStage?.intelBriefing) && brief && stage.intelBriefing === 'Diplomatic and economic assessments show that the main parties want predictability, provided they can present the outcome favorably to their own audiences.') merged.intelBriefing = brief;
    const unc = catalogText('scenario.resolution.intelUncertainty', locale);
    if (!overlayText(overlayStage?.intelUncertainty) && unc && stage.intelUncertainty === 'Compliance mechanisms remain the hardest sticking point; without verification, the arrangement could unravel within two years.') merged.intelUncertainty = unc;
    const rec = catalogText('scenario.resolution.intelRecommendation', locale);
    if (!overlayText(overlayStage?.intelRecommendation) && rec && stage.intelRecommendation === 'Lock in measurable verification benchmarks and coordinate public messaging with congressional leaders and key allies.') merged.intelRecommendation = rec;
  }

  const optionOverlays = overlayStage?.options;
  merged.options = stage.options.map((o, i) => {
    const shared = localizeSharedOption(merged.options[i] ?? o, source.name, localizedName, locale);
    return optionOverlays?.[i] ? applyOptionOverlay(shared, optionOverlays[i]) : shared;
  });
  return merged;
}

type ScenarioDefLike = ScenarioLike & {
  background?: string;
  whyDeveloped?: string;
  intelBriefing?: string;
  intelUncertainty?: string;
  intelRecommendation?: string;
  resolutionConditions?: string;
  escalationPaths?: string[];
  deescalationPaths?: string[];
};

/** Localized copy of a scenario definition: title and card summary from scenarios-meta, body text from the scenario body overlays. */
export function localizeScenario<T extends ScenarioLike>(source: T, locale: Locale = getLocale()): T {
  if (cacheLocale !== locale) { cache.clear(); cacheLocale = locale; }
  const key = 'scenario:' + source.id;
  const hit = cache.get(key);
  if (hit !== undefined) return hit as T;
  const def = source as T & ScenarioDefLike;
  const copy = clonePlain(def) as T & ScenarioDefLike;
  const body = bodyOf(def.id, locale);
  const meta = metaOf(def.id, locale);
  if (locale !== 'en') {
    if (meta) {
      copy.name = textOr(meta.title, copy.name);
      copy.initialSituation = textOr(meta.summary, copy.initialSituation);
    }
    copy.name = textOr(body?.name, copy.name);
    copy.initialSituation = textOr(body?.initialSituation, copy.initialSituation);
    if (typeof copy.background === 'string') {
      copy.background = textOr(body?.background, copy.background);
    }
    if (typeof copy.whyDeveloped === 'string') copy.whyDeveloped = textOr(body?.whyDeveloped, copy.whyDeveloped);
    if (typeof copy.intelBriefing === 'string') copy.intelBriefing = textOr(body?.intelBriefing, copy.intelBriefing);
    if (typeof copy.intelUncertainty === 'string') copy.intelUncertainty = textOr(body?.intelUncertainty, copy.intelUncertainty);
    if (typeof copy.intelRecommendation === 'string') copy.intelRecommendation = textOr(body?.intelRecommendation, copy.intelRecommendation);
    if (typeof copy.resolutionConditions === 'string') copy.resolutionConditions = textOr(body?.resolutionConditions, copy.resolutionConditions);
    if (Array.isArray(copy.escalationPaths) && Array.isArray(body?.escalationPaths)) copy.escalationPaths = copy.escalationPaths.map((p, i) => textOr(body!.escalationPaths![i], p));
    if (Array.isArray(copy.deescalationPaths) && Array.isArray(body?.deescalationPaths)) copy.deescalationPaths = copy.deescalationPaths.map((p, i) => textOr(body!.deescalationPaths![i], p));
  } else if (body) {
    for (const f of ['background', 'whyDeveloped', 'intelBriefing', 'intelUncertainty', 'intelRecommendation', 'resolutionConditions'] as const) {
      if (typeof copy[f] === 'string') (copy as Record<string, unknown>)[f] = textOr(body[f], copy[f] as string);
    }
  }
  const localizedName = locale === 'en' ? def.name : copy.name;
  const stage1Overlays = body?.stage1?.options ?? body?.options;
  if (Array.isArray(copy.options)) {
    copy.options = def.options!.map((o, i) => localizeStage1Option(o, o, stage1Overlays?.[i], localizedName, locale));
  }
  if (copy.escalationStage && def.escalationStage) copy.escalationStage = localizeScenarioStage(def, def.escalationStage, 'escalation', locale);
  if (copy.resolutionStage && def.resolutionStage) copy.resolutionStage = localizeScenarioStage(def, def.resolutionStage, 'resolution', locale);
  cache.set(key, copy);
  return copy as T;
}

/** Localized stage-1 tagline, or the supplied English headline when none exists. */
export function localizedScenarioSubtitle(def: { id: string; name: string }, englishHeadline: string, locale: Locale = getLocale()): string {
  if (locale === 'en') return englishHeadline;
  const meta = metaOf(def.id, locale);
  if (meta?.subtitle) return meta.subtitle;
  const tpl = catalogText('scenario.stage1.headline', locale);
  if (tpl) return fill(tpl, { p1: textOr(meta?.title, def.name) });
  return englishHeadline;
}

type EventLike = { id: string; title: string; body: string; options?: { label: string; explain: string }[] };

/** Localized copy of an inbox, crisis or decision event. */
export function localizeEvent<T extends EventLike>(ev: T, locale: Locale = getLocale()): T {
  if (cacheLocale !== locale) { cache.clear(); cacheLocale = locale; }
  const key = 'event:' + ev.id;
  const hit = cache.get(key);
  if (hit !== undefined) return hit as T;
  const overlaid = localizeContent('events', ev.id, ev, locale);
  const copy = overlaid === ev ? clonePlain(ev) : overlaid;
  cache.set(key, copy);
  return copy;
}

/** Display title for a stored event title, matched back to its event id when the report did not keep the id. */
export function localizedEventTitleByEnglish(englishTitle: string, events: Record<string, EventLike> | readonly EventLike[], locale: Locale = getLocale()): string {
  const list: readonly EventLike[] = Array.isArray(events) ? events : Object.values(events);
  const found = list.find((e) => e.title === englishTitle);
  return found ? localizeEvent(found, locale).title : englishTitle;
}

export function localizedEventChoiceByEnglish(englishTitle: string, englishChoice: string, events: Record<string, EventLike> | readonly EventLike[], locale: Locale = getLocale()): string {
  const list: readonly EventLike[] = Array.isArray(events) ? events : Object.values(events);
  const found = list.find((e) => e.title === englishTitle);
  if (!found) return englishChoice;
  const loc = localizeEvent(found, locale);
  const idx = (found.options ?? []).findIndex((o) => o.label === englishChoice);
  if (idx < 0) return englishChoice;
  return loc.options?.[idx]?.label ?? englishChoice;
}

type PackLike = { title: string; subtitle: string; blurb: string };

/** Localized scenario-pack title, subtitle and blurb. Price and product id stay unchanged. */
export function localizeScenarioPack<T extends PackLike>(id: string, pack: T, locale: Locale = getLocale()): T {
  if (cacheLocale !== locale) { cache.clear(); cacheLocale = locale; }
  const key = 'pack:' + id;
  const hit = cache.get(key);
  if (hit !== undefined) return hit as T;
  const copy = clonePlain(pack);
  if (locale !== 'en') {
    copy.title = textOr(catalogText('pack.' + id + '.title', locale), pack.title);
    copy.subtitle = textOr(catalogText('pack.' + id + '.subtitle', locale), pack.subtitle);
    copy.blurb = textOr(catalogText('pack.' + id + '.blurb', locale), pack.blurb);
  }
  cache.set(key, copy);
  return copy;
}

/** Localized scenario-library category label. */
export function localizeScenarioCategory(category: string, english: string, locale: Locale = getLocale()): string {
  return catalogLabel('scenarioCategory.' + category, english, locale);
}

/** Localized scenario name by id, falling back to the supplied English name. */
export function localizedScenarioName(scenarioId: string, englishName: string, locale: Locale = getLocale()): string {
  if (locale === 'en') return englishName;
  return textOr(metaOf(scenarioId, locale)?.title, englishName);
}

/** Rewrites a stored BREAKING headline when the scenario title has a translation. */
export function localizedScenarioHeadlineText(text: string, scenarios: readonly { id: string; name: string }[], locale: Locale = getLocale()): string {
  if (locale === 'en' || !text.startsWith('BREAKING: ')) return text;
  const rest = text.slice('BREAKING: '.length);
  const found = scenarios.find((s) => s.name.toUpperCase() === rest);
  if (!found) return text;
  return localizedScenarioSubtitle(found, text, locale);
}
