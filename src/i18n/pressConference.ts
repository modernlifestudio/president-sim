import translations from './pressConference-translations.json';
import { getLocale, interpolate, type TParams } from './index';

const data = translations as Record<'de' | 'ja' | 'ko', Record<string, string>>;
export function pt(text: string, params?: TParams): string {
  const locale = getLocale();
  const value = locale === 'en' ? text : data[locale]?.[text] || text;
  return interpolate(value, params);
}
