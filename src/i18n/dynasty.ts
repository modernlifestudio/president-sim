import en from './dynasty/en.json';
import de from './dynasty/de.json';
import ja from './dynasty/ja.json';
import ko from './dynasty/ko.json';
import { getLocale, interpolate, type Locale, type TParams } from './index';

export type DynastyKey = keyof typeof en;
const DICTS: Record<Locale, Record<string, string>> = { en, de, ja, ko };

export function dt(key: DynastyKey | (string & {}), params?: TParams, locale: Locale = getLocale(), fallback?: string): string {
  const local = locale !== 'en' ? DICTS[locale]?.[key] : undefined;
  const value = local || (en as Record<string, string>)[key] || fallback || key;
  return interpolate(value, params);
}
export function dynastyDictionary(locale: Locale): Record<string, string> { return DICTS[locale]; }

export function localizedDynastyEvent<T extends { id: string; title: string; body: string; options?: { label: string; explain: string }[] }>(ev: T, locale: Locale): T {
  const d = DICTS[locale];
  if (!d) return ev;
  return {
    ...ev,
    title: d[ev.id + '.title'] || ev.title,
    body: d[ev.id + '.body'] || ev.body,
    options: ev.options?.map((o, i) => ({
      ...o,
      label: d[ev.id + '.' + i + '.label'] || o.label,
      explain: d[ev.id + '.' + i + '.explain'] || o.explain,
    })),
  };
}
