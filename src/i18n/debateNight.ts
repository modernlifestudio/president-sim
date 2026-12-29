import en from './debateNight-en.json';
import de from './debateNight-de.json';
import ja from './debateNight-ja.json';
import ko from './debateNight-ko.json';
import { getLocale, interpolate, type Locale, type TParams } from './index';

const DICTS: Record<Locale, Record<string, string>> = { en, de, ja, ko };
export function nt(key: string, params?: TParams, locale: Locale = getLocale()): string {
  return interpolate((locale !== 'en' ? DICTS[locale]?.[key] : undefined) || (en as Record<string, string>)[key] || key, params);
}
export function debateDictionary(locale: Locale): Record<string, string> { return DICTS[locale]; }
