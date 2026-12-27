import { useSyncExternalStore } from 'react';
import { getLocale, getLocalePreference, subscribeLocale, type Locale, type LocalePreference } from './index';

/** Subscribes a component to language changes so it re-renders when the locale or preference changes. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, getLocale);
}
export function useLocalePreference(): LocalePreference {
  return useSyncExternalStore(subscribeLocale, getLocalePreference, getLocalePreference);
}
