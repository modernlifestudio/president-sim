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
import enScenariosMeta from './locales/en/content/scenarios-meta.json';
import deScenariosMeta from './locales/de/content/scenarios-meta.json';
import jaScenariosMeta from './locales/ja/content/scenarios-meta.json';
import koScenariosMeta from './locales/ko/content/scenarios-meta.json';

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

function cached<T>(bucket: ContentBucket, id: string, english: T, locale: Locale): T {
  if (cacheLocale !== locale) { cache.clear(); cacheLocale = locale; }
  const key = bucket + ':' + id;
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
    const tag = option.internationalReaction.match(/\(([^)]+)\)\s*$/);
    next.internationalReaction = fill(intl, { p1: tag ? tag[1] : '' }).replace(/\s*\(\)\s*$/, '');
  }
  if (option.delayed) {
    const delayedTpl = catalogText(base + '.delayed', locale);
    next.delayed = option.delayed.map((d) => ({ ...d, summary: delayedTpl ? fill(delayedTpl, { p1: localizedName }) : d.summary }));
  }
  void englishName;
  return next;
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

/** Localized copy of one scenario stage. Stage 1 uses the meta tagline; shared stage-2 templates are rewritten in the active language. */
export function localizeScenarioStage<T extends ScenarioStageLike>(
  def: { id: string; name: string; initialSituation: string },
  stage: T,
  branch: 'initial' | 'escalation' | 'resolution',
  locale: Locale = getLocale(),
): T {
  const overlayStage = (() => {
    const hit = OVERLAYS[locale].scenarios?.[def.id];
    if (!hit || typeof hit !== 'object') return undefined;
    const rec = hit as Record<string, unknown>;
    if (branch === 'escalation') return rec.escalationStage;
    if (branch === 'resolution') return rec.resolutionStage;
    return rec.stage1;
  })();
  const merged = overlayStage === undefined ? clonePlain(stage) : mergeOverlay(clonePlain(stage), overlayStage);
  if (locale === 'en') return merged;

  const meta = metaOf(def.id, locale);
  const localizedName = textOr(meta?.title, def.name);
  const localizedSummary = textOr(meta?.summary, def.initialSituation);

  if (branch === 'initial') {
    if (meta?.subtitle) merged.headline = meta.subtitle;
    else {
      const tpl = catalogText('scenario.stage1.headline', locale);
      if (tpl) merged.headline = fill(tpl, { p1: localizedName });
    }
    if (stage.situation === def.initialSituation) merged.situation = localizedSummary;
    return merged;
  }

  const kind = branch === 'escalation' ? 'escalation' : 'resolution';
  const headlineEn = def.name + (kind === 'escalation' ? ': Escalation Point' : ': Settlement Framework');
  if (stage.headline === headlineEn) {
    const tpl = catalogText('scenario.' + kind + '.headline', locale);
    if (tpl) merged.headline = fill(tpl, { p1: localizedName });
  }

  if (kind === 'escalation') {
    const mid = middleOf(stage.situation, ESC_SIT_PREFIX, def.name, ESC_SIT_SUFFIX);
    const tpl = catalogText('scenario.escalation.situation', locale);
    if (mid !== null && tpl) {
      const path = mid === ESC_PATH_FALLBACK ? (catalogText('scenario.escalation.pathFallback', locale) ?? mid) : mid;
      merged.situation = fill(tpl, { p1: localizedName, p2: path });
    }
    const prefix = catalogText('scenario.escalation.intelPrefix', locale);
    if (prefix && stage.intelBriefing.startsWith(ESC_INTEL_PREFIX)) merged.intelBriefing = prefix + stage.intelBriefing.slice(ESC_INTEL_PREFIX.length);
    const unc = catalogText('scenario.escalation.intelUncertainty', locale);
    if (unc && stage.intelUncertainty === 'Backchannel intermediaries are sending mixed signals about whether the other side is preparing for a face-saving exit or testing American resolve.') merged.intelUncertainty = unc;
    const rec = catalogText('scenario.escalation.intelRecommendation', locale);
    if (rec && stage.intelRecommendation === 'Combine credible deterrence or domestic stabilization with a clearly defined diplomatic off-ramp before secondary shocks spread.') merged.intelRecommendation = rec;
  } else {
    const mid = middleOf(stage.situation, RES_SIT_PREFIX, def.name, RES_SIT_SUFFIX);
    const tpl = catalogText('scenario.resolution.situation', locale);
    if (mid !== null && tpl) {
      const path = mid === RES_PATH_FALLBACK ? (catalogText('scenario.resolution.pathFallback', locale) ?? mid) : mid;
      merged.situation = fill(tpl, { p1: localizedName, p2: path });
    }
    const brief = catalogText('scenario.resolution.intelBriefing', locale);
    if (brief && stage.intelBriefing === 'Diplomatic and economic assessments show that the main parties want predictability, provided they can present the outcome favorably to their own audiences.') merged.intelBriefing = brief;
    const unc = catalogText('scenario.resolution.intelUncertainty', locale);
    if (unc && stage.intelUncertainty === 'Compliance mechanisms remain the hardest sticking point; without verification, the arrangement could unravel within two years.') merged.intelUncertainty = unc;
    const rec = catalogText('scenario.resolution.intelRecommendation', locale);
    if (rec && stage.intelRecommendation === 'Lock in measurable verification benchmarks and coordinate public messaging with congressional leaders and key allies.') merged.intelRecommendation = rec;
  }

  merged.options = stage.options.map((o, i) => localizeSharedOption(merged.options[i] ?? o, def.name, localizedName, locale));
  return merged;
}

/** Localized copy of a scenario definition: title and card summary from scenarios-meta, plus any scenarios.json fields. */
export function localizeScenario<T extends ScenarioLike>(def: T, locale: Locale = getLocale()): T {
  if (cacheLocale !== locale) { cache.clear(); cacheLocale = locale; }
  const key = 'scenario:' + def.id;
  const hit = cache.get(key);
  if (hit !== undefined) return hit as T;
  const overlaid = localizeContent('scenarios', def.id, def, locale);
  const copy = (overlaid === def ? clonePlain(def) : overlaid) as T;
  const meta = metaOf(def.id, locale);
  if (locale !== 'en' && meta) {
    copy.name = textOr(meta.title, copy.name);
    copy.initialSituation = textOr(meta.summary, copy.initialSituation);
  }
  if (copy.escalationStage && def.escalationStage) copy.escalationStage = localizeScenarioStage(def, def.escalationStage, 'escalation', locale);
  if (copy.resolutionStage && def.resolutionStage) copy.resolutionStage = localizeScenarioStage(def, def.resolutionStage, 'resolution', locale);
  cache.set(key, copy);
  return copy;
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
