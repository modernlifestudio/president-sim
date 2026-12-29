/**
 * President Sim i18n core (Phase 1 of the JP / DE / KR localisation plan).
 *
 * - Supported locales: 'en' | 'de' | 'ja' | 'ko'. Device tags map de-* -> de, ja-* -> ja, ko-* -> ko, anything else -> en.
 * - Device locale comes from expo-localization when available, otherwise from Intl (zero paid dependencies).
 * - Optional persisted user override ('system' | 'en' | 'de' | 'ja' | 'ko') set from the Settings language picker.
 * - t(key, params) interpolates {{placeholders}}, picks plural forms through Intl.PluralRules when params.count is given,
 *   and falls back to English per key, then to the key itself, so a missing translation never blanks the UI.
 * - English is the source of truth; UiKey is derived from locales/en/ui.json.
 */
import enUi from './locales/en/ui.json';
import deUi from './locales/de/ui.json';
import jaUi from './locales/ja/ui.json';
import koUi from './locales/ko/ui.json';

export type Locale = 'en' | 'de' | 'ja' | 'ko';
export type LocalePreference = 'system' | Locale;
export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'de', 'ja', 'ko'];
export const LOCALE_PREFERENCES: readonly LocalePreference[] = ['system', 'en', 'de', 'ja', 'ko'];

type Dict = Record<string, string>;
export type UiKey = keyof typeof enUi;
const DICTS: Record<Locale, Dict> = { en: enUi as Dict, de: deUi as Dict, ja: jaUi as Dict, ko: koUi as Dict };

/** BCP 47 tag used for Intl formatting in each supported locale. */
export const INTL_TAG: Record<Locale, string> = { en: 'en-US', de: 'de-DE', ja: 'ja-JP', ko: 'ko-KR' };

/** Maps any BCP 47 / POSIX tag (de-DE, de_AT, ja-JP, ko-KR, en-US, ...) to a supported locale; unknown -> 'en'. */
export function resolveLocale(tag: string | null | undefined): Locale {
  if (!tag) return 'en';
  const lang = String(tag).trim().toLowerCase().replace(/_/g, '-').split('-')[0];
  return lang === 'de' || lang === 'ja' || lang === 'ko' ? lang : 'en';
}

export function isLocalePreference(v: unknown): v is LocalePreference {
  return typeof v === 'string' && (LOCALE_PREFERENCES as readonly string[]).includes(v);
}

// ---------------------------------------------------------------- device locale detection

let deviceTagsOverride: string[] | null = null;
/** Test hook: pretend the device reports these preferred language tags (null restores real detection). */
export function setDeviceLocalesForTest(tags: string[] | null) { deviceTagsOverride = tags; cachedDevice = null; }
let cachedDevice: Locale | null = null;

function readDeviceTags(): string[] {
  if (deviceTagsOverride) return deviceTagsOverride;
  try {
    // Lazy require keeps this module importable in plain Node (vitest) and on web.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const L = require('expo-localization') as { getLocales?: () => { languageTag?: string; languageCode?: string | null }[] };
    const list = L.getLocales?.() ?? [];
    const tags = list.map((l) => l.languageTag || l.languageCode || '').filter(Boolean);
    if (tags.length) return tags;
  } catch { /* fall through to Intl */ }
  try {
    const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator;
    if (nav?.languages?.length) return [...nav.languages];
    if (nav?.language) return [nav.language];
    const t = Intl.DateTimeFormat().resolvedOptions().locale;
    return t ? [t] : [];
  } catch { return []; }
}

/** First supported locale in the device's preference list, else 'en'. */
export function detectDeviceLocale(): Locale {
  if (cachedDevice) return cachedDevice;
  let found: Locale = 'en';
  for (const tag of readDeviceTags()) {
    const lang = String(tag).trim().toLowerCase().replace(/_/g, '-').split('-')[0];
    if (lang === 'de' || lang === 'ja' || lang === 'ko' || lang === 'en') { found = lang; break; }
  }
  cachedDevice = found;
  return found;
}

// ---------------------------------------------------------------- active locale state

let preference: LocalePreference = 'system';
let active: Locale = 'en';
let initialised = false;
const listeners = new Set<() => void>();

function recompute() {
  const next = preference === 'system' ? detectDeviceLocale() : preference;
  const changed = next !== active || !initialised;
  active = next;
  initialised = true;
  if (changed) listeners.forEach((fn) => fn());
}

export function getLocale(): Locale { if (!initialised) recompute(); return active; }
export function getLocalePreference(): LocalePreference { return preference; }

/** Sets the in-app language choice. 'system' follows the device. Notifies subscribers so the UI re-renders. */
export function setLocalePreference(p: LocalePreference) { preference = isLocalePreference(p) ? p : 'system'; recompute(); }

/** Re-reads the device locale (e.g. when the app returns to the foreground). */
export function refreshDeviceLocale() { cachedDevice = null; recompute(); }

export function subscribeLocale(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

export const LOCALE_STORAGE_KEY = 'potus-app-locale';
export interface LocaleStorage { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> }

export async function loadLocalePreference(store: LocaleStorage): Promise<LocalePreference> {
  try { const v = await store.getItem(LOCALE_STORAGE_KEY); setLocalePreference(isLocalePreference(v) ? v : 'system'); } catch { setLocalePreference('system'); }
  return preference;
}
export async function saveLocalePreference(store: LocaleStorage, p: LocalePreference): Promise<void> {
  setLocalePreference(p);
  try { await store.setItem(LOCALE_STORAGE_KEY, preference); } catch { /* preference still applies for this session */ }
}

export const isCjkLocale = (l: Locale = getLocale()) => l === 'ja' || l === 'ko';
export const isGermanLocale = (l: Locale = getLocale()) => l === 'de';

/**
 * Locale-aware heading case. English labels keep their existing upper-case styling; German, Japanese and Korean
 * are left as written, so German ß never becomes SS and CJK text is untouched.
 */
export function formatHeadingLabel(text: string, locale: Locale = getLocale()): string {
  return locale === 'en' ? text.toUpperCase() : text;
}

// ---------------------------------------------------------------- lookup and interpolation

export type TParams = Record<string, string | number>;

function lookup(locale: Locale, key: string, count?: number): string | undefined {
  const dict = DICTS[locale];
  if (count !== undefined) {
    let cat = 'other';
    try { cat = new Intl.PluralRules(INTL_TAG[locale]).select(count); } catch { cat = count === 1 ? 'one' : 'other'; }
    const plural = dict[key + '_' + cat] ?? dict[key + '_other'];
    if (typeof plural === 'string') return plural;
  }
  const v = dict[key];
  return typeof v === 'string' ? v : undefined;
}

export function interpolate(template: string, params?: TParams): string {
  if (!params) return template;
  return template.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

/** Translates a UI key in the active locale (or an explicit locale), falling back to English. */
export function t(key: UiKey, params?: TParams, locale: Locale = getLocale()): string {
  const count = params && typeof params.count === 'number' ? params.count : undefined;
  const raw = (locale !== 'en' ? lookup(locale, key, count) : undefined) ?? lookup('en', key, count) ?? String(key);
  return interpolate(raw, params);
}

/** True when the key exists in the English source dictionary. */
export function hasKey(key: string): key is UiKey { return Object.prototype.hasOwnProperty.call(DICTS.en, key); }

/** Looks up a dynamic key (e.g. built from an id). Returns the fallback when no dictionary has it. */
export function tx(key: string, fallback: string, params?: TParams): string {
  const locale = getLocale();
  const count = params && typeof params.count === 'number' ? params.count : undefined;
  const raw = (locale !== 'en' ? lookup(locale, key, count) : undefined) ?? lookup('en', key, count);
  return raw === undefined ? interpolate(fallback, params) : interpolate(raw, params);
}

export function dictionaryFor(locale: Locale): Readonly<Dict> { return DICTS[locale]; }
