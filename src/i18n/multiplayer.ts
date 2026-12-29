import en from './multiplayer/en.json';
import de from './multiplayer/de.json';
import ja from './multiplayer/ja.json';
import ko from './multiplayer/ko.json';
import { getLocale, interpolate, type Locale, type TParams } from './index';

export type MultiplayerKey = keyof typeof en;
const DICTS: Record<Locale, Record<string, string>> = { en, de, ja, ko };

export function mt(key: MultiplayerKey | (string & {}), params?: TParams, locale: Locale = getLocale(), fallback?: string): string {
  const local = locale !== 'en' ? DICTS[locale]?.[key] : undefined;
  const value = local || (en as Record<string, string>)[key] || fallback || key;
  return interpolate(value, params);
}
export function multiplayerDictionary(locale: Locale): Record<string, string> { return DICTS[locale]; }
