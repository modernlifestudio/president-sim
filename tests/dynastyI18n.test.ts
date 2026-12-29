import { describe, it, expect } from 'vitest';
import { dt, dynastyDictionary } from '../src/i18n/dynasty';
import { localizeEvent } from '../src/i18n/content';
import { loadContent } from '../src/content/loader';
import { DYNASTY_EVENT_DEFS } from '../src/content/dynastyEvents';

describe('Legacy translations', () => {
  const en = dynastyDictionary('en');
  const tokens = (s: string) => (s.match(/\{\{?\w+\}?\}/g) ?? []).sort();
  for (const locale of ['de', 'ja', 'ko'] as const) {
    it('translates every Legacy string into ' + locale, () => {
      const d = dynastyDictionary(locale);
      expect(Object.keys(d).sort()).toEqual(Object.keys(en).sort());
      for (const k of Object.keys(en)) {
        expect(d[k].trim(), k).not.toBe('');
        expect(tokens(d[k]), k).toEqual(tokens(en[k]));
      }
      for (const e of DYNASTY_EVENT_DEFS) {
        const loc = localizeEvent(loadContent().events[e.id], locale);
        expect(loc.title).toBe(d[e.id + '.title']);
        expect(loc.options).toHaveLength(e.options.length);
        expect(loc.title).not.toBe(e.title);
      }
    });
  }
  it('falls back to English or the supplied fallback', () => {
    expect(dt('title', undefined, 'en')).toBe('Legacy');
    expect(dt('unknown', undefined, 'ja', 'Fallback')).toBe('Fallback');
  });
});
