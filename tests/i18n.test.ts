import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { resolveLocale, t, setLocalePreference, setDeviceLocalesForTest, formatHeadingLabel, getLocale, detectDeviceLocale, SUPPORTED_LOCALES, type Locale } from '../src/i18n';
import { formatCurrency, formatPercent, formatNumber, localizedPackPrice } from '../src/i18n/format';
import { localizeContent, mergeOverlay } from '../src/i18n/content';
import en from '../src/i18n/locales/en/ui.json';
import de from '../src/i18n/locales/de/ui.json';
import ja from '../src/i18n/locales/ja/ui.json';
import ko from '../src/i18n/locales/ko/ui.json';

const UI_FILES = ['App.tsx', 'src/ui/kit.tsx', 'src/ui/growth.ts', 'src/ui/Polish.tsx', 'src/ui/screens/election.tsx', 'src/ui/screens/government.tsx', 'src/ui/screens/meta.tsx', 'src/ui/screens/scenarios.tsx'];
const dicts: Record<Locale, Record<string, string>> = { en: en as Record<string, string>, de: de as Record<string, string>, ja: ja as Record<string, string>, ko: ko as Record<string, string> };
const placeholders = (s: string) => new Set([...s.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((m) => m[1]));

function walk(d: string): string[] { const out: string[] = []; for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p); } return out; }

beforeEach(() => { setDeviceLocalesForTest(['en-US']); setLocalePreference('en'); });

describe('i18n: key coverage', () => {
  it('every literal t(...) key used in UI code exists in en/ui.json', () => {
    const missing: string[] = [];
    let refs = 0;
    for (const f of UI_FILES) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\bt\(\s*'([^']+)'/g)) { refs++; if (!m[1].endsWith('_') && !(m[1] in dicts.en)) missing.push(f + ': ' + m[1]); }
    }
    expect(refs).toBeGreaterThan(300);
    expect(missing).toEqual([]);
  });
  it('every key stored in UI label maps exists in en/ui.json', () => {
    const missing: string[] = [];
    for (const f of UI_FILES) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/'((?:app|kit|meta|government|election|scenarios|polish|growth|settings)\.[a-z0-9_]+)'/g)) if (!m[1].endsWith('_') && !(m[1] in dicts.en)) missing.push(f + ': ' + m[1]);
    }
    expect(missing).toEqual([]);
  });
  it('plural keys always ship both _one and _other forms', () => {
    for (const k of Object.keys(dicts.en)) {
      if (k.endsWith('_one')) expect(dicts.en[k.slice(0, -4) + '_other'], k).toBeTypeOf('string');
      if (k.endsWith('_other')) expect(dicts.en[k.slice(0, -6) + '_one'], k).toBeTypeOf('string');
    }
  });
  it('no English UI value is empty', () => {
    for (const [k, v] of Object.entries(dicts.en)) expect(v.trim().length, k).toBeGreaterThan(0);
  });
});

describe('i18n: locale dictionaries', () => {
  it('placeholder parity between en and every locale', () => {
    const bad: string[] = [];
    for (const loc of SUPPORTED_LOCALES) {
      for (const [k, v] of Object.entries(dicts[loc])) {
        const base = dicts.en[k];
        if (base === undefined) { bad.push(loc + ': extra key ' + k); continue; }
        const a = [...placeholders(base)].sort().join(','), b = [...placeholders(v)].sort().join(',');
        if (a !== b) bad.push(loc + ': ' + k + ' (' + a + ' vs ' + b + ')');
      }
    }
    expect(bad).toEqual([]);
  });
  it('missing translations fall back to English', () => {
    setLocalePreference('ja');
    const k = Object.keys(dicts.en)[0] as keyof typeof en;
    if (!(k in dicts.ja)) expect(t(k)).toBe(dicts.en[k]);
  });
});


describe('i18n: Phase 3 UI translation coverage', () => {
  const translated: Locale[] = ['de', 'ja', 'ko'];
  const tokens = (s: string) => [...s.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((m) => m[0]).sort();
  it('the English source has 708 keys', () => { expect(Object.keys(dicts.en).length).toBe(708); });
  it.each(translated)('%s/ui.json contains every English key, non-empty, and no extra keys', (loc) => {
    const d = dicts[loc];
    const missing = Object.keys(dicts.en).filter((k) => !(k in d));
    const empty = Object.keys(dicts.en).filter((k) => k in d && (typeof d[k] !== 'string' || d[k].trim().length === 0));
    const extra = Object.keys(d).filter((k) => !(k in dicts.en));
    expect(missing, loc + ' missing').toEqual([]);
    expect(empty, loc + ' empty').toEqual([]);
    expect(extra, loc + ' extra').toEqual([]);
    expect(Object.keys(d).length).toBe(Object.keys(dicts.en).length);
  });
  it.each(translated)('%s/ui.json keeps every {{placeholder}} verbatim, with the same count', (loc) => {
    const bad: string[] = [];
    for (const [k, v] of Object.entries(dicts.en)) {
      const a = tokens(v).join('|'), b = tokens(dicts[loc][k] ?? '').join('|');
      if (a !== b) bad.push(k + ': ' + a + ' vs ' + b);
    }
    expect(bad).toEqual([]);
  });
  it.each(translated)('%s keeps the app name President Sim and the legal copyright escape', (loc) => {
    expect(dicts[loc]['app.president_sim']).toBe('President Sim');
    const raw = readFileSync('src/i18n/locales/' + loc + '/ui.json', 'utf8');
    expect(raw).toContain('\\u00a9 Modern Life Studio');
    expect(raw).not.toContain('©');
  });
  it.each(translated)('%s actually translates the UI (almost no strings left in English)', (loc) => {
    const same = Object.keys(dicts.en).filter((k) => dicts[loc][k] === dicts.en[k]);
    expect(same.length).toBeLessThan(30);
  });
});

describe('i18n: wording and branding', () => {
  const files = [...walk('src/i18n'), ...walk('locales'), 'app.json'];
  it('zero prohibited wording in locale files and native locales', () => {
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/\bAI\b/);
      expect(text, f).not.toMatch(/artificial intelligence|chatbot/i);
    }
  });
  it('no Modern Life faith branding in locale files', () => {
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/catholic|prayer life|pontifex|housekeeping|gospel/i);
  });
  it('native locales declare President Sim for en, de, ja and ko', () => {
    const app = JSON.parse(readFileSync('app.json', 'utf8')).expo;
    for (const l of ['en', 'de', 'ja', 'ko']) {
      expect(app.locales[l]).toBe('./locales/' + l + '.json');
      expect(JSON.parse(readFileSync('locales/' + l + '.json', 'utf8')).ios.CFBundleDisplayName).toBe('President Sim');
    }
    expect(app.ios.infoPlist.CFBundleLocalizations).toEqual(['en', 'de', 'ja', 'ko']);
  });
});

describe('i18n: locale resolution', () => {
  it.each([['en-US', 'en'], ['en-GB', 'en'], ['de-DE', 'de'], ['de-AT', 'de'], ['de_CH', 'de'], ['ja-JP', 'ja'], ['ko-KR', 'ko'], ['fr-FR', 'en'], ['zh-Hans', 'en'], ['', 'en']])('%s -> %s', (tag, want) => {
    expect(resolveLocale(tag)).toBe(want);
  });
  it('unknown and null tags fall back to en', () => { expect(resolveLocale(null)).toBe('en'); expect(resolveLocale(undefined)).toBe('en'); });
  it('device detection picks the first supported language', () => {
    setDeviceLocalesForTest(['fr-FR', 'de-AT']); setLocalePreference('system');
    expect(detectDeviceLocale()).toBe('de');
    expect(getLocale()).toBe('de');
    setDeviceLocalesForTest(['ko-KR']); setLocalePreference('system');
    expect(getLocale()).toBe('ko');
  });
  it('user override wins over the device locale', () => {
    setDeviceLocalesForTest(['ja-JP']); setLocalePreference('de');
    expect(getLocale()).toBe('de');
    setLocalePreference('system');
    expect(getLocale()).toBe('ja');
  });
});

describe('i18n: formatting', () => {
  it('formatHeadingLabel keeps English upper case and preserves German ß and CJK', () => {
    expect(formatHeadingLabel('Approval', 'en')).toBe('APPROVAL');
    expect(formatHeadingLabel('Straße', 'de')).toBe('Straße');
    expect(formatHeadingLabel('Größe', 'de')).not.toContain('SS');
    expect(formatHeadingLabel('承認', 'ja')).toBe('承認');
    expect(formatHeadingLabel('승인', 'ko')).toBe('승인');
  });
  it('interpolates placeholders and chooses plural forms', () => {
    expect(t('app.items_on_your_desk', { p1: 1, p2: 'Jan', count: 1 })).toBe('1 item on your desk · Jan');
    expect(t('app.items_on_your_desk', { p1: 3, p2: 'Jan', count: 3 })).toBe('3 items on your desk · Jan');
  });
  it('formats numbers, currency and percentages by locale', () => {
    expect(formatNumber(1234567, undefined, 'de')).toBe('1.234.567');
    expect(formatCurrency(1.99, 'USD', undefined, 'en')).toBe('$1.99');
    expect(formatCurrency(1.99, 'USD', undefined, 'de')).toMatch(/1,99/);
    expect(formatPercent(45, 0, 'de')).toMatch(/45\s%/);
    expect(formatPercent(45, 0, 'ja')).toBe('45%');
  });
  it('fallback pack prices are locale formatted, live StoreKit prices pass through', () => {
    const fb = { a: '$1.99', b: '$3.99' };
    const pf = () => '$1.99';
    expect(localizedPackPrice({}, 'a', fb, pf)).toBe('$1.99');
    expect(localizedPackPrice({ a: '¥300' }, 'a', fb, pf)).toBe('¥300');
    setLocalePreference('de');
    expect(localizedPackPrice({}, 'b', fb, pf)).toMatch(/3,99/);
  });
});

describe('i18n: content overlay hooks', () => {
  it('falls back to English content when no overlay exists', () => {
    const item = { id: 'x', title: 'Hello', options: [{ label: 'Yes' }] };
    expect(localizeContent('events', 'x', item, 'ja')).toEqual(item);
  });
  it('merges translated fields and keeps English for empty ones', () => {
    const item = { title: 'Hello', body: 'World', options: [{ label: 'Yes' }, { label: 'No' }] };
    expect(mergeOverlay(item, { title: 'Hallo', body: '', options: [{ label: 'Ja' }] })).toEqual({ title: 'Hallo', body: 'World', options: [{ label: 'Ja' }, { label: 'No' }] });
  });
});

describe('i18n: extraction hygiene', () => {
  it('no English plural suffix tricks remain in UI files', () => {
    for (const f of UI_FILES) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/save\(s\)/);
      expect(src, f).not.toMatch(/=== 1 \? '' : '[sS]'/);
    }
  });
  it('user-facing upper-casing goes through formatHeadingLabel', () => {
    for (const f of UI_FILES) {
      const src = readFileSync(f, 'utf8');
      const hits = [...src.matchAll(/\.toUpperCase\(\)/g)].length;
      const allowed = f === 'src/ui/kit.tsx' || f === 'src/ui/screens/meta.tsx' ? 1 : 0; // charAt(0) capitalisation only
      expect(hits, f).toBeLessThanOrEqual(allowed);
    }
  });
});
