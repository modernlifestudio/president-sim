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
