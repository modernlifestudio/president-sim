import { DYNASTY_EVENT_BY_ID } from '../src/content/dynastyEvents';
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

const UI_FILES = ['App.tsx', 'src/ui/kit.tsx', 'src/ui/growth.ts', 'src/ui/Polish.tsx', 'src/ui/screens/election.tsx', 'src/ui/screens/government.tsx', 'src/ui/screens/meta.tsx', 'src/ui/screens/scenarios.tsx', 'src/ui/EmailUpdates.tsx', 'src/ui/screens/dailyCrisis.tsx'];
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
  it('the English source has 847 keys', () => { expect(Object.keys(dicts.en).length).toBe(847); });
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
  it('fallback pack prices follow the storefront, live StoreKit prices pass through', () => {
    const fb = { a: '$0.99', b: '$1.99' };
    const pf = () => '$0.99';
    expect(localizedPackPrice({}, 'a', fb, pf)).toBe('$0.99');
    expect(localizedPackPrice({ a: '¥300' }, 'a', fb, pf)).toBe('¥300');
    setLocalePreference('de');
    expect(localizedPackPrice({}, 'b', fb, pf)).toBe('$1.99');
    expect(localizedPackPrice({}, 'b', fb, pf, 'GBR')).toBe('£1.99');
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

import * as Engine from '../src/engine';
import { localizedBill, localizedOrder, localizedAchievement, localizedBillTitle, localizedOrderTitle, localizedCategoryLabel } from '../src/i18n/content';
import deBills from '../src/i18n/locales/de/content/bills.json';
import deOrders from '../src/i18n/locales/de/content/orders.json';
import deAchievements from '../src/i18n/locales/de/content/achievements.json';
import deCatalog from '../src/i18n/locales/de/content/catalog.json';

type AnyRec = Record<string, any>;
const ENG = Engine as unknown as { BILLS3: AnyRec[]; ORDERS3: AnyRec[]; ACHIEVEMENTS: AnyRec[]; CATEGORY_LABEL: Record<string, string> };
const AI_WORDS = /\bAI\b|\bKI\b|artificial intelligence|künstliche intelligenz|chatbot|人工知能|인공지능/i;
const FAITH = /catholic|prayer life|pontifex|gospel|housekeeping/i;
const tokensOf = (s: string) => [...s.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((m) => m[0]).sort().join('|');

function checkOverlay(name: string, source: AnyRec[], overlay: AnyRec, fields: string[]) {
  const ids = source.map((x) => x.id);
  it(name + ': every source id has a German entry and there are no extra ids', () => {
    expect(ids.filter((id) => !(id in overlay))).toEqual([]);
    expect(Object.keys(overlay).filter((id) => !ids.includes(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it(name + ': every German text field is present and non-empty', () => {
    const bad: string[] = [];
    for (const item of source) {
      const o = overlay[item.id] ?? {};
      for (const f of fields) {
        const v = o[f];
        if (Array.isArray(item[f])) {
          if (!Array.isArray(v) || v.length !== item[f].length || v.some((x: unknown) => typeof x !== 'string' || !x.trim())) bad.push(item.id + '.' + f);
        } else if (typeof v !== 'string' || !v.trim()) bad.push(item.id + '.' + f);
      }
    }
    expect(bad).toEqual([]);
  });
  it(name + ': placeholder parity between English and German', () => {
    const bad: string[] = [];
    for (const item of source) {
      const o = overlay[item.id] ?? {};
      for (const f of fields) {
        const a = Array.isArray(item[f]) ? item[f].join(' ') : String(item[f] ?? '');
        const b = Array.isArray(o[f]) ? o[f].join(' ') : String(o[f] ?? '');
        if (tokensOf(a) !== tokensOf(b)) bad.push(item.id + '.' + f);
      }
    }
    expect(bad).toEqual([]);
  });
  it(name + ': zero prohibited wording and no faith branding in German', () => {
    const text = JSON.stringify(overlay);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(FAITH);
  });
}

describe('i18n: German core content overlays', () => {
  it('source counts are 180 bills, 72 orders and 41 achievements', () => {
    expect(ENG.BILLS3.length).toBe(180);
    expect(ENG.ORDERS3.length).toBe(72);
    expect(ENG.ACHIEVEMENTS.length).toBe(41);
  });
  checkOverlay('bills', ENG.BILLS3, deBills as AnyRec, ['title', 'summary', 'approvalIssues']);
  checkOverlay('orders', ENG.ORDERS3, deOrders as AnyRec, ['title', 'summary', 'approvalIssues']);
  checkOverlay('achievements', ENG.ACHIEVEMENTS, deAchievements as AnyRec, ['title', 'desc']);

  it('policy category labels are translated for German', () => {
    for (const [c, label] of Object.entries(ENG.CATEGORY_LABEL)) {
      const de = (deCatalog as Record<string, string>)['category.' + c];
      expect(de, c).toBeTypeOf('string');
      expect(localizedCategoryLabel(c, label, 'de')).toBe(de);
      expect(localizedCategoryLabel(c, label, 'en')).toBe(label);
    }
  });

  it('German lookups return translated text and leave ids and logic fields unchanged', () => {
    for (const b of ENG.BILLS3) {
      const l = localizedBill(b as any, 'de') as AnyRec;
      expect(l.id).toBe(b.id);
      expect(l.title).toBe((deBills as AnyRec)[b.id].title);
      expect(l.summary).toBe((deBills as AnyRec)[b.id].summary);
      expect(l.effects).toEqual(b.effects);
      expect(l.category).toBe(b.category);
    }
    for (const o of ENG.ORDERS3) expect((localizedOrder(o as any, 'de') as AnyRec).title).toBe((deOrders as AnyRec)[o.id].title);
    for (const a of ENG.ACHIEVEMENTS) {
      const l = localizedAchievement(a as any, 'de') as AnyRec;
      expect(l.title).toBe((deAchievements as AnyRec)[a.id].title);
      expect(l.desc).toBe((deAchievements as AnyRec)[a.id].desc);
    }
    expect(ENG.BILLS3[0].title).not.toBe((deBills as AnyRec)[ENG.BILLS3[0].id].title);
  });

  it('English and untranslated locales fall back to the English source objects', () => {
    const b = ENG.BILLS3[0];
    expect(localizedBill(b as any, 'en')).toBe(b);
    expect(localizedBill({ ...b, id: 'not-in-any-overlay' } as any, 'ja')).toMatchObject({ id: 'not-in-any-overlay' });
    expect(localizedOrder({ ...ENG.ORDERS3[0], id: 'not-in-any-overlay' } as any, 'ko')).toMatchObject({ id: 'not-in-any-overlay', title: ENG.ORDERS3[0].title });
    expect(localizedAchievement({ ...ENG.ACHIEVEMENTS[0], id: 'not-in-any-overlay' } as any, 'ja')).toMatchObject({ title: ENG.ACHIEVEMENTS[0].title });
  });

  it('saved bills and orders resolve display titles by catalog id, others keep their stored title', () => {
    const b = ENG.BILLS3[3];
    expect(localizedBillTitle({ title: b.title, templateId: b.id }, 'de')).toBe((deBills as AnyRec)[b.id].title);
    expect(localizedBillTitle({ title: b.title, templateId: b.id }, 'en')).toBe(b.title);
    expect(localizedBillTitle({ title: 'Custom bill' }, 'de')).toBe('Custom bill');
    expect(localizedBillTitle({ title: 'Opposition bill', templateId: 'unknown-id' }, 'de')).toBe('Opposition bill');
    const o = ENG.ORDERS3[2];
    expect(localizedOrderTitle({ id: o.id, title: o.title }, 'de')).toBe((deOrders as AnyRec)[o.id].title);
    expect(localizedOrderTitle({ id: 'legacy-order', title: 'Legacy order' }, 'de')).toBe('Legacy order');
  });

  it('repeated lookups are cached and deterministic', () => {
    const b = ENG.BILLS3[5];
    expect(localizedBill(b as any, 'de')).toBe(localizedBill(b as any, 'de'));
    localizedBill(b as any, 'en');
    expect((localizedBill(b as any, 'de') as AnyRec).title).toBe((deBills as AnyRec)[b.id].title);
  });
});

import jaBills from '../src/i18n/locales/ja/content/bills.json';
import jaOrders from '../src/i18n/locales/ja/content/orders.json';
import jaAchievements from '../src/i18n/locales/ja/content/achievements.json';
import jaCatalog from '../src/i18n/locales/ja/content/catalog.json';
import koBills from '../src/i18n/locales/ko/content/bills.json';
import koOrders from '../src/i18n/locales/ko/content/orders.json';
import koAchievements from '../src/i18n/locales/ko/content/achievements.json';
import koCatalog from '../src/i18n/locales/ko/content/catalog.json';

describe.each([
  ['ja', jaBills, jaOrders, jaAchievements, jaCatalog],
  ['ko', koBills, koOrders, koAchievements, koCatalog],
] as const)('i18n: %s core content overlays', (loc, bills, orders, achievements, catalog) => {
  const L = loc as 'ja' | 'ko';
  const B = bills as AnyRec, O = orders as AnyRec, A = achievements as AnyRec, C = catalog as Record<string, string>;
  checkOverlay(loc + ' bills', ENG.BILLS3, B, ['title', 'summary', 'approvalIssues']);
  checkOverlay(loc + ' orders', ENG.ORDERS3, O, ['title', 'summary', 'approvalIssues']);
  checkOverlay(loc + ' achievements', ENG.ACHIEVEMENTS, A, ['title', 'desc']);

  it(loc + ': all 6 policy category labels are translated and non-empty', () => {
    const cats = Object.entries(ENG.CATEGORY_LABEL);
    expect(cats.length).toBe(6);
    for (const [c, label] of cats) {
      const v = C['category.' + c];
      expect(typeof v === 'string' && v.trim().length > 0, c).toBe(true);
      expect(v).not.toBe(label);
      expect(localizedCategoryLabel(c, label, L)).toBe(v);
    }
    expect(JSON.stringify(C)).not.toMatch(AI_WORDS);
    expect(JSON.stringify(C)).not.toMatch(FAITH);
  });

  it(loc + ': lookups return translated text and leave ids and logic fields unchanged', () => {
    for (const b of ENG.BILLS3) {
      const l = localizedBill(b as any, L) as AnyRec;
      expect(l.id).toBe(b.id);
      expect(l.title).toBe(B[b.id].title);
      expect(l.summary).toBe(B[b.id].summary);
      expect(l.approvalIssues).toEqual(B[b.id].approvalIssues);
      expect(l.effects).toEqual(b.effects);
      expect(l.category).toBe(b.category);
      expect(l.title).not.toBe(b.title);
    }
    for (const o of ENG.ORDERS3) {
      const l = localizedOrder(o as any, L) as AnyRec;
      expect(l.title).toBe(O[o.id].title);
      expect(l.summary).toBe(O[o.id].summary);
      expect(l.approvalIssues).toEqual(O[o.id].approvalIssues);
      expect(l.title).not.toBe(o.title);
    }
    for (const a of ENG.ACHIEVEMENTS) {
      const l = localizedAchievement(a as any, L) as AnyRec;
      expect(l.title).toBe(A[a.id].title);
      expect(l.desc).toBe(A[a.id].desc);
    }
  });

  it(loc + ': saved bills and orders resolve display titles by catalog id', () => {
    const b = ENG.BILLS3[3];
    expect(localizedBillTitle({ title: b.title, templateId: b.id }, L)).toBe(B[b.id].title);
    expect(localizedBillTitle({ title: 'Custom bill' }, L)).toBe('Custom bill');
    const o = ENG.ORDERS3[2];
    expect(localizedOrderTitle({ id: o.id, title: o.title }, L)).toBe(O[o.id].title);
  });
});

import { localizeScenario, localizeScenarioStage, localizeEvent, localizeScenarioPack, localizeScenarioCategory, localizedScenarioName } from '../src/i18n/content';
import deScenarioMeta from '../src/i18n/locales/de/content/scenarios-meta.json';
import { loadContent } from '../src/content/loader';

describe('i18n: German scenario metadata, packs, categories and stage templates', () => {
  Engine.ensureScenariosRegistered();
  const scenarios = Engine.getAllScenarios();
  const meta = deScenarioMeta as Record<string, { title?: string; subtitle?: string; summary?: string }>;
  const catalog = deCatalog as Record<string, string>;

  it('covers all 170 scenarios with non-empty German titles, subtitles and summaries', () => {
    expect(scenarios.length).toBe(170);
    expect(Object.keys(meta).length).toBe(170);
    const ids = scenarios.map((s) => s.id);
    expect(ids.filter((id) => !(id in meta))).toEqual([]);
    expect(Object.keys(meta).filter((id) => !ids.includes(id))).toEqual([]);
    const bad: string[] = [];
    for (const s of scenarios) {
      const m = meta[s.id] ?? {};
      for (const f of ['title', 'subtitle', 'summary'] as const) {
        if (typeof m[f] !== 'string' || !m[f]!.trim()) bad.push(s.id + '.' + f);
      }
      if (m.subtitle && !m.subtitle.startsWith('EILMELDUNG: ')) bad.push(s.id + '.subtitle-prefix');
      if (m.title && m.subtitle && m.subtitle !== 'EILMELDUNG: ' + m.title) bad.push(s.id + '.subtitle-mismatch');
    }
    expect(bad).toEqual([]);
  });

  it('German scenario metadata has placeholder parity and zero prohibited or faith wording', () => {
    const bad: string[] = [];
    for (const s of scenarios) {
      const m = meta[s.id] ?? {};
      if (tokensOf(s.name) !== tokensOf(m.title ?? '')) bad.push(s.id + '.title');
      if (tokensOf(s.initialSituation) !== tokensOf(m.summary ?? '')) bad.push(s.id + '.summary');
    }
    expect(bad).toEqual([]);
    const text = JSON.stringify(meta);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(FAITH);
  });

  it('translates all 12 scenario categories and all 3 scenario packs into German', () => {
    const cats = Object.entries(Engine.SCENARIO_CATEGORY_LABEL);
    expect(cats.length).toBe(12);
    for (const [id, english] of cats) {
      const de = catalog['scenarioCategory.' + id];
      expect(de, id).toBeTypeOf('string');
      expect(de.trim().length, id).toBeGreaterThan(0);
      expect(localizeScenarioCategory(id, english, 'de')).toBe(de);
      expect(localizeScenarioCategory(id, english, 'en')).toBe(english);
    }
    const packs = Object.entries(Engine.SCENARIO_PACKS);
    expect(packs.length).toBe(3);
    for (const [id, pack] of packs) {
      for (const f of ['title', 'subtitle', 'blurb'] as const) {
        const de = catalog['pack.' + id + '.' + f];
        expect(de, id + '.' + f).toBeTypeOf('string');
        expect(de.trim().length, id + '.' + f).toBeGreaterThan(0);
        expect(de).not.toBe(pack[f]);
      }
      const loc = localizeScenarioPack(id, pack, 'de');
      expect(loc.title).toBe(catalog['pack.' + id + '.title']);
      expect(loc.subtitle).toBe(catalog['pack.' + id + '.subtitle']);
      expect(loc.blurb).toBe(catalog['pack.' + id + '.blurb']);
      expect(loc.productId).toBe(pack.productId);
      expect(loc.price).toBe(pack.price);
      expect(loc).not.toBe(pack);
      for (const L of ['en'] as const) {
        const fb = localizeScenarioPack(id, pack, L);
        expect(fb.title).toBe(pack.title);
        expect(fb.subtitle).toBe(pack.subtitle);
        expect(fb.blurb).toBe(pack.blurb);
      }
    }
  });

  it('resolves shared stage-2 templates in German and keeps English for untranslated locales', () => {
    const keys = [
      'scenario.stage1.headline',
      'scenario.escalation.headline',
      'scenario.escalation.situation',
      'scenario.resolution.headline',
      'scenario.resolution.situation',
      'scenario.esc.resolve.label',
      'scenario.res.accord.label',
    ];
    for (const k of keys) {
      expect(catalog[k], k).toBeTypeOf('string');
      expect(catalog[k].trim().length, k).toBeGreaterThan(0);
    }
    expect(catalog['scenario.escalation.headline']).toContain('{{p1}}');
    expect(catalog['scenario.escalation.situation']).toContain('{{p1}}');
    expect(catalog['scenario.escalation.situation']).toContain('{{p2}}');
    expect(catalog['scenario.resolution.situation']).toContain('{{p1}}');
    expect(catalog['scenario.resolution.situation']).toContain('{{p2}}');

    const def = scenarios[0];
    const before = JSON.stringify(def);
    const esc = localizeScenarioStage(def, def.escalationStage, 'escalation', 'de');
    const res = localizeScenarioStage(def, def.resolutionStage, 'resolution', 'de');
    expect(esc.headline).toBe(catalog['scenario.escalation.headline'].replace('{{p1}}', meta[def.id].title!));
    expect(res.headline).toBe(catalog['scenario.resolution.headline'].replace('{{p1}}', meta[def.id].title!));
    expect(esc.situation).toContain(meta[def.id].title!);
    expect(esc.situation).not.toContain(def.name + '.');
    expect(esc.headline).not.toContain('Escalation Point');
    expect(res.headline).not.toContain('Settlement Framework');
    expect(esc.options[0].label).toBe(catalog['scenario.esc.resolve.label']);
    const stage1 = Engine.getActiveStage(def, { scenarioId: def.id, startedTurn: 1, stage: 1, branch: 'initial', escalationScore: 0, intelConfidence: 70, intelMisleading: false, intelPlanted: false, turnsInStage: 0, awaitingDecision: true, decisionsMade: [] });
    const loc1 = localizeScenarioStage(def, stage1, 'initial', 'de');
    expect(loc1.headline).toBe(meta[def.id].subtitle);
    expect(loc1.situation).toBe(meta[def.id].summary);
    for (const L of ['en'] as const) {
      expect(localizeScenarioStage(def, def.escalationStage, 'escalation', L).headline).toBe(def.escalationStage.headline);
      expect(localizeScenarioStage(def, stage1, 'initial', L).headline).toBe(stage1.headline);
    }
    expect(JSON.stringify(def)).toBe(before);
  });

  it('localizeScenario returns German titles and summaries without mutating ids, effects or the source', () => {
    for (const def of scenarios) {
      const before = JSON.stringify(def);
      const loc = localizeScenario(def, 'de');
      expect(loc.id).toBe(def.id);
      expect(loc.name).toBe(meta[def.id].title);
      expect(loc.initialSituation).toBe(meta[def.id].summary);
      expect(loc.category).toBe(def.category);
      expect(loc.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(loc.options.map((o) => o.effects)).toEqual(def.options.map((o) => o.effects));
      expect(localizedScenarioName(def.id, def.name, 'de')).toBe(meta[def.id].title);
      expect(JSON.stringify(def)).toBe(before);
      expect(loc).not.toBe(def);
    }
    const again = localizeScenario(scenarios[0], 'de');
    expect(again).toBe(localizeScenario(scenarios[0], 'de'));
  });

  it('falls back to English scenario text for en, and English event text for en only', () => {
    const def = scenarios[4];
    for (const L of ['en'] as const) {
      const loc = localizeScenario(def, L);
      expect(loc.name).toBe(def.name);
      expect(loc.initialSituation).toBe(def.initialSituation);
      expect(loc.id).toBe(def.id);
    }
    const allEvents = Object.values(loadContent().events);
    expect(allEvents.length).toBeGreaterThan(0);
    // Every event now has German and Japanese text, so the English fallback check covers en; German and Japanese must differ.
    const translatedDe = new Set(eventOverlayIds('de'));
    expect(allEvents.every((e) => translatedDe.has(e.id) || (e.id in DYNASTY_EVENT_BY_ID && localizeEvent(e, 'de').title !== e.title))).toBe(true);
    const ev = allEvents[0];
    expect(ev).toBeDefined();
    const before = JSON.stringify(ev);
    expect(localizeEvent(ev, 'de').title).not.toBe(ev.title);
    for (const L of ['en'] as const) {
      const loc = localizeEvent(ev, L);
      expect(loc.id).toBe(ev.id);
      expect(loc.title).toBe(ev.title);
      expect(loc.body).toBe(ev.body);
      expect(loc.options.map((o) => o.label)).toEqual(ev.options.map((o) => o.label));
      expect(loc.options.map((o) => o.effects)).toEqual(ev.options.map((o) => o.effects));
    }
    // Every event now has Japanese and Korean text too, so Japanese and Korean must differ from English.
    const koCovered = new Set(eventOverlayIds('ko'));
    expect(allEvents.every((e) => koCovered.has(e.id))).toBe(true);
    expect(allEvents.filter((e) => !koCovered.has(e.id))).toEqual([]);
    const koLoc = localizeEvent(ev, 'ko');
    expect(koLoc.id).toBe(ev.id);
    expect(koLoc.title).not.toBe(ev.title);
    expect(koLoc.body).not.toBe(ev.body);
    expect(koLoc.options.map((o) => o.effects)).toEqual(ev.options.map((o) => o.effects));
    expect(localizeEvent(ev, 'en').title).toBe(ev.title);
    const translatedJa = new Set(eventOverlayIds('ja'));
    expect(allEvents.every((e) => translatedJa.has(e.id))).toBe(true);
    expect(localizeEvent(ev, 'ja').title).not.toBe(ev.title);
    expect(localizeEvent(ev, 'ja').body).not.toBe(ev.body);
    expect(JSON.stringify(ev)).toBe(before);
  });
});

import { localizedScenarioSubtitle } from '../src/i18n/content';
import jaScenarioMeta from '../src/i18n/locales/ja/content/scenarios-meta.json';
import koScenarioMeta from '../src/i18n/locales/ko/content/scenarios-meta.json';

type MetaRec = Record<string, { title?: string; subtitle?: string; summary?: string }>;
const braceTokens = (s: string) => [...s.matchAll(/\{\{[^{}]*\}\}|\{[^{}]*\}/g)].map((m) => m[0]).sort().join('|');

describe.each([
  ['ja', jaScenarioMeta, jaCatalog, '速報：'],
  ['ko', koScenarioMeta, koCatalog, '속보: '],
] as const)('i18n: %s scenario metadata, packs, categories and stage templates', (loc, metaJson, catalogJson, prefix) => {
  Engine.ensureScenariosRegistered();
  const scenarios = Engine.getAllScenarios();
  const L = loc as 'ja' | 'ko';
  const meta = metaJson as MetaRec;
  const catalog = catalogJson as Record<string, string>;
  const deCat = deCatalog as Record<string, string>;

  it(loc + ': covers all 170 scenarios with non-empty titles, subtitles and summaries', () => {
    expect(scenarios.length).toBe(170);
    expect(Object.keys(meta).length).toBe(170);
    const ids = scenarios.map((s) => s.id);
    expect(ids.filter((id) => !(id in meta))).toEqual([]);
    expect(Object.keys(meta).filter((id) => !ids.includes(id))).toEqual([]);
    const bad: string[] = [];
    for (const s of scenarios) {
      const m = meta[s.id] ?? {};
      for (const f of ['title', 'subtitle', 'summary'] as const) {
        if (typeof m[f] !== 'string' || !m[f]!.trim()) bad.push(s.id + '.' + f);
      }
      if (Object.keys(m).sort().join(',') !== 'subtitle,summary,title') bad.push(s.id + '.keys');
      if (m.subtitle && !m.subtitle.startsWith(prefix)) bad.push(s.id + '.subtitle-prefix');
      if (m.title && m.subtitle && m.subtitle !== prefix + m.title) bad.push(s.id + '.subtitle-mismatch');
      if (m.title === s.name || m.summary === s.initialSituation) bad.push(s.id + '.untranslated');
    }
    expect(bad).toEqual([]);
  });

  it(loc + ': scenario metadata has placeholder parity and zero prohibited or faith wording', () => {
    const bad: string[] = [];
    for (const s of scenarios) {
      const m = meta[s.id] ?? {};
      if (braceTokens(s.name) !== braceTokens(m.title ?? '')) bad.push(s.id + '.title');
      if (braceTokens(s.initialSituation) !== braceTokens(m.summary ?? '')) bad.push(s.id + '.summary');
    }
    expect(bad).toEqual([]);
    const text = JSON.stringify(meta);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(FAITH);
    expect(text).not.toMatch(/modern life/i);
  });

  it(loc + ': translates all 12 scenario categories and all 3 scenario packs', () => {
    const cats = Object.entries(Engine.SCENARIO_CATEGORY_LABEL);
    expect(cats.length).toBe(12);
    for (const [id, english] of cats) {
      const v = catalog['scenarioCategory.' + id];
      expect(v, id).toBeTypeOf('string');
      expect(v.trim().length, id).toBeGreaterThan(0);
      expect(v).not.toBe(english);
      expect(localizeScenarioCategory(id, english, L)).toBe(v);
    }
    const packs = Object.entries(Engine.SCENARIO_PACKS);
    expect(packs.length).toBe(3);
    for (const [id, pack] of packs) {
      for (const f of ['title', 'subtitle', 'blurb'] as const) {
        const v = catalog['pack.' + id + '.' + f];
        expect(v, id + '.' + f).toBeTypeOf('string');
        expect(v.trim().length, id + '.' + f).toBeGreaterThan(0);
        expect(v).not.toBe(pack[f]);
      }
      const lp = localizeScenarioPack(id, pack, L);
      expect(lp.title).toBe(catalog['pack.' + id + '.title']);
      expect(lp.subtitle).toBe(catalog['pack.' + id + '.subtitle']);
      expect(lp.blurb).toBe(catalog['pack.' + id + '.blurb']);
      expect(lp.productId).toBe(pack.productId);
      expect(lp.price).toBe(pack.price);
      expect(lp).not.toBe(pack);
    }
  });

  it(loc + ': shared stage-2 templates match the German key set with placeholder parity', () => {
    const deScenarioKeys = Object.keys(deCat).filter((k) => k.startsWith('scenario.'));
    expect(deScenarioKeys.length).toBe(66);
    const bad: string[] = [];
    for (const k of deScenarioKeys) {
      const v = catalog[k];
      if (typeof v !== 'string' || !v.trim()) { bad.push(k + '.missing'); continue; }
      if (braceTokens(deCat[k]) !== braceTokens(v)) bad.push(k + '.placeholders');
      if (v === deCat[k]) bad.push(k + '.untranslated');
    }
    expect(bad).toEqual([]);
    expect(Object.keys(catalog).filter((k) => !(k in deCat))).toEqual([]);
    expect(Object.keys(deCat).filter((k) => !(k in catalog))).toEqual([]);
    expect(catalog['scenario.stage1.headline']).toBe(prefix + '{{p1}}');
    expect(JSON.stringify(catalog)).not.toMatch(AI_WORDS);
    expect(JSON.stringify(catalog)).not.toMatch(FAITH);
  });

  it(loc + ': resolves stages, subtitles and shared options in the translated language', () => {
    const optionKeys = ['label', 'benefits', 'risks', 'publicReaction', 'internationalReaction'] as const;
    const stems: Record<string, string> = { 'esc-resolve': 'scenario.esc.resolve', 'esc-summit': 'scenario.esc.summit', 'esc-contain': 'scenario.esc.contain', 'res-accord': 'scenario.res.accord', 'res-leverage': 'scenario.res.leverage', 'res-quiet': 'scenario.res.quiet' };
    let checkedOptions = 0;
    for (const def of scenarios) {
      const before = JSON.stringify(def);
      const title = meta[def.id].title!;
      const esc = localizeScenarioStage(def, def.escalationStage, 'escalation', L);
      const res = localizeScenarioStage(def, def.resolutionStage, 'resolution', L);
      expect(esc.headline).toBe(catalog['scenario.escalation.headline'].replace('{{p1}}', title));
      expect(res.headline).toBe(catalog['scenario.resolution.headline'].replace('{{p1}}', title));
      expect(esc.situation).toContain(title);
      expect(res.situation).toContain(title);
      expect(esc.headline).not.toContain('Escalation Point');
      expect(res.headline).not.toContain('Settlement Framework');
      for (const [stage, src] of [[esc, def.escalationStage], [res, def.resolutionStage]] as const) {
        stage.options.forEach((o, i) => {
          const stem = Object.keys(stems).find((st) => src.options[i].id.endsWith('-' + st));
          if (!stem) return;
          checkedOptions++;
          const base = stems[stem];
          expect(o.label).toBe(catalog[base + '.label']);
          expect(o.benefits).toBe(catalog[base + '.benefits']);
          expect(o.risks).toBe(catalog[base + '.risks']);
          expect(o.publicReaction).toBe(catalog[base + '.public']);
          expect(o.internationalReaction).not.toMatch(/\{\{/);
          if (o.delayed && catalog[base + '.delayed']) for (const d of o.delayed) expect(d.summary).toBe(catalog[base + '.delayed'].replace('{{p1}}', title));
          expect(o.id).toBe(src.options[i].id);
          expect(o.effects).toEqual(src.options[i].effects);
        });
        void optionKeys;
      }
      const stage1 = Engine.getActiveStage(def, { scenarioId: def.id, startedTurn: 1, stage: 1, branch: 'initial', escalationScore: 0, intelConfidence: 70, intelMisleading: false, intelPlanted: false, turnsInStage: 0, awaitingDecision: true, decisionsMade: [] });
      const loc1 = localizeScenarioStage(def, stage1, 'initial', L);
      expect(loc1.headline).toBe(meta[def.id].subtitle);
      expect(loc1.situation).toBe(meta[def.id].summary);
      expect(localizedScenarioSubtitle(def, stage1.headline, L)).toBe(meta[def.id].subtitle);
      expect(JSON.stringify(def)).toBe(before);
    }
    expect(checkedOptions).toBeGreaterThan(0);
  });

  it(loc + ': localizeScenario returns translated titles and summaries without mutating ids, effects or the source', () => {
    for (const def of scenarios) {
      const before = JSON.stringify(def);
      const out = localizeScenario(def, L);
      expect(out.id).toBe(def.id);
      expect(out.name).toBe(meta[def.id].title);
      expect(out.initialSituation).toBe(meta[def.id].summary);
      expect(out.category).toBe(def.category);
      expect(out.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(out.options.map((o) => o.effects)).toEqual(def.options.map((o) => o.effects));
      expect(localizedScenarioName(def.id, def.name, L)).toBe(meta[def.id].title);
      expect(JSON.stringify(def)).toBe(before);
      expect(out).not.toBe(def);
    }
  });
});

import { scenarioBodyOverlayIds } from '../src/i18n/content';
import deTaiwanChina from '../src/i18n/locales/de/content/scenarios/taiwan-china.json';
import deIranMideast from '../src/i18n/locales/de/content/scenarios/iran-mideast.json';
import deRussiaEurope from '../src/i18n/locales/de/content/scenarios/russia-europe.json';
import deGlobalConflicts from '../src/i18n/locales/de/content/scenarios/global-conflicts.json';
import deAlliesBetrayal from '../src/i18n/locales/de/content/scenarios/allies-betrayal.json';
import deDomesticPolitics from '../src/i18n/locales/de/content/scenarios/domestic-politics.json';
import deEconomicCrisis from '../src/i18n/locales/de/content/scenarios/economic-crisis.json';
import deTechCyber from '../src/i18n/locales/de/content/scenarios/tech-cyber.json';
import deNaturalDisaster from '../src/i18n/locales/de/content/scenarios/natural-disaster.json';
import deDiplomaticOpportunity from '../src/i18n/locales/de/content/scenarios/diplomatic-opportunity.json';
import deIntelligenceSecurity from '../src/i18n/locales/de/content/scenarios/intelligence-security.json';
import deExtremeRare from '../src/i18n/locales/de/content/scenarios/extreme-rare.json';

type StageLike = { headline: string; situation: string; intelBriefing: string; intelUncertainty: string; intelRecommendation: string; options: { id: string; label: string; benefits: string; risks: string; publicReaction: string; internationalReaction: string; delayed?: { summary: string; headline?: string }[] }[] };

function stage1Of(def: { id: string; name: string; initialSituation: string; intelBriefing: string; intelUncertainty: string; intelRecommendation: string; options: unknown[] }): StageLike {
  return Engine.getActiveStage(def as never, { scenarioId: def.id, startedTurn: 1, stage: 1, branch: 'initial', escalationScore: 0, intelConfidence: 70, intelMisleading: false, intelPlanted: false, turnsInStage: 0, awaitingDecision: true, decisionsMade: [] }) as unknown as StageLike;
}

/** Every user-facing string of a scenario across the definition and all three stage views, keyed by field path. */
function scenarioStrings(def: AnyRec, locale: Locale): Record<string, string> {
  const out: Record<string, string> = {};
  const loc = localizeScenario(def as never, locale) as unknown as AnyRec;
  for (const f of ['name', 'initialSituation', 'background', 'intelBriefing', 'intelUncertainty', 'intelRecommendation']) if (typeof loc[f] === 'string') out['def.' + f] = loc[f];
  (loc.options as AnyRec[]).forEach((o, i) => {
    for (const f of ['label', 'benefits', 'risks', 'publicReaction', 'internationalReaction']) out['def.o' + i + '.' + f] = o[f];
    ((o.delayed ?? []) as AnyRec[]).forEach((d, j) => { out['def.o' + i + '.delayed' + j] = d.summary; });
  });
  const views: [string, StageLike, 'initial' | 'escalation' | 'resolution'][] = [
    ['stage1', stage1Of(def as never), 'initial'],
    ['escalation', def.escalationStage, 'escalation'],
    ['resolution', def.resolutionStage, 'resolution'],
  ];
  for (const [name, stage, branch] of views) {
    const s = localizeScenarioStage(def as never, stage as never, branch, locale) as unknown as StageLike;
    for (const f of ['headline', 'situation', 'intelBriefing', 'intelUncertainty', 'intelRecommendation'] as const) out[name + '.' + f] = s[f];
    s.options.forEach((o, i) => {
      for (const f of ['label', 'benefits', 'risks', 'publicReaction', 'internationalReaction'] as const) out[name + '.o' + i + '.' + f] = o[f];
      (o.delayed ?? []).forEach((d, j) => { out[name + '.o' + i + '.delayed' + j] = d.summary; if (d.headline) out[name + '.o' + i + '.delayedHeadline' + j] = d.headline; });
    });
  }
  return out;
}

describe('i18n: empty actor-tag brackets in shared stage-2 reactions', () => {
  Engine.ensureScenariosRegistered();
  const scenarios = Engine.getAllScenarios();
  const empty = /[(\uFF08][\s\u00A0\u3000]*[)\uFF09]/;

  it('covers all 170 scenarios', () => { expect(scenarios.length).toBe(170); });

  for (const L of ['de', 'ja', 'ko'] as const) {
    it(L + ': no empty () or （） remains and the English actor tag is preserved', () => {
      const bad: string[] = [];
      let tagged = 0;
      for (const def of scenarios) {
        for (const branch of ['escalation', 'resolution'] as const) {
          const stage = branch === 'escalation' ? def.escalationStage : def.resolutionStage;
          const loc = localizeScenarioStage(def, stage, branch, L);
          loc.options.forEach((o, i) => {
            if (empty.test(o.internationalReaction)) bad.push(def.id + '.' + branch + '.' + i + '.empty');
            const tag = stage.options[i].internationalReaction.match(/\(([^()]+)\)[.\s]*$/);
            if (tag) {
              tagged++;
              if (!o.internationalReaction.includes('(' + tag[1] + ')')) bad.push(def.id + '.' + branch + '.' + i + '.tag');
            }
          });
          const viaDef = localizeScenario(def, L);
          const stored = branch === 'escalation' ? viaDef.escalationStage : viaDef.resolutionStage;
          for (const o of stored.options) if (empty.test(o.internationalReaction)) bad.push(def.id + '.' + branch + '.stored.empty');
        }
      }
      expect(bad).toEqual([]);
      expect(tagged).toBe(170);
    });
  }

  it('strips empty brackets even when the source reaction carries no tag', () => {
    const def = scenarios[0];
    const stage = { ...def.escalationStage, options: def.escalationStage.options.map((o, i) => (i === 0 ? { ...o, internationalReaction: 'Rivals take note of American resolve while cautious allies urge restraint.' } : o)) };
    expect(localizeScenarioStage(def, stage, 'escalation', 'de').options[0].internationalReaction).toBe('Rivalen nehmen die amerikanische Entschlossenheit zur Kenntnis, während vorsichtige Verbündete zur Zurückhaltung mahnen.');
    expect(localizeScenarioStage(def, stage, 'escalation', 'ja').options[0].internationalReaction).toBe('ライバル国はアメリカの決意に注目する一方、慎重な同盟国は自制を求めている。');
    expect(localizeScenarioStage(def, stage, 'escalation', 'ko').options[0].internationalReaction).toBe('경쟁국들은 미국의 결의를 주목하고, 신중한 동맹국들은 자제를 권고하고 있다.');
  });
});

describe('i18n: German scenario bodies, sc-001 to sc-170', () => {
  Engine.ensureScenariosRegistered();
  const scenarios = Engine.getAllScenarios();
  const chunks: Record<string, Record<string, AnyRec>> = {
    'taiwan-china': deTaiwanChina as Record<string, AnyRec>,
    'iran-mideast': deIranMideast as Record<string, AnyRec>,
    'russia-europe': deRussiaEurope as Record<string, AnyRec>,
    'global-conflicts': deGlobalConflicts as Record<string, AnyRec>,
    'allies-betrayal': deAlliesBetrayal as Record<string, AnyRec>,
    'domestic-politics': deDomesticPolitics as Record<string, AnyRec>,
    'economic-crisis': deEconomicCrisis as Record<string, AnyRec>,
    'tech-cyber': deTechCyber as Record<string, AnyRec>,
    'natural-disaster': deNaturalDisaster as Record<string, AnyRec>,
    'diplomatic-opportunity': deDiplomaticOpportunity as Record<string, AnyRec>,
    'intelligence-security': deIntelligenceSecurity as Record<string, AnyRec>,
    'extreme-rare': deExtremeRare as Record<string, AnyRec>,
  };
  const coveredCategories = ['taiwan_china', 'iran_mideast', 'russia_europe', 'global_conflicts', 'allies_betrayal', 'domestic_politics', 'economic_crisis', 'tech_cyber', 'natural_disaster', 'diplomatic_opportunity', 'intelligence_security', 'extreme_rare'];
  const covered = scenarios.filter((s) => coveredCategories.includes(s.category));
  const allChunks = Object.assign({}, ...Object.values(chunks)) as Record<string, AnyRec>;
  const meta = deScenarioMeta as Record<string, { title?: string; subtitle?: string; summary?: string }>;

  it('chunk files hold exactly the 8 Taiwan & China, 9 Iran & Middle East, 10 Russia & Eastern Europe, 17 Global Conflicts, 17 Allies & Betrayal, 19 Domestic Politics, 20 Economic Crisis, 12 Tech & Cyber, 18 Natural Disaster, 12 Diplomatic Opportunity, 12 Intelligence & Security and 16 Extreme & Rare scenarios', () => {
    expect(Object.keys(chunks['taiwan-china']).sort()).toEqual(scenarios.filter((s) => s.category === 'taiwan_china').map((s) => s.id).sort());
    expect(Object.keys(chunks['iran-mideast']).sort()).toEqual(scenarios.filter((s) => s.category === 'iran_mideast').map((s) => s.id).sort());
    expect(Object.keys(chunks['russia-europe']).sort()).toEqual(scenarios.filter((s) => s.category === 'russia_europe').map((s) => s.id).sort());
    expect(Object.keys(chunks['global-conflicts']).sort()).toEqual(scenarios.filter((s) => s.category === 'global_conflicts').map((s) => s.id).sort());
    expect(Object.keys(chunks['allies-betrayal']).sort()).toEqual(scenarios.filter((s) => s.category === 'allies_betrayal').map((s) => s.id).sort());
    expect(Object.keys(chunks['domestic-politics']).sort()).toEqual(scenarios.filter((s) => s.category === 'domestic_politics').map((s) => s.id).sort());
    expect(Object.keys(chunks['economic-crisis']).sort()).toEqual(scenarios.filter((s) => s.category === 'economic_crisis').map((s) => s.id).sort());
    expect(Object.keys(chunks['tech-cyber']).sort()).toEqual(scenarios.filter((s) => s.category === 'tech_cyber').map((s) => s.id).sort());
    expect(Object.keys(chunks['natural-disaster']).sort()).toEqual(scenarios.filter((s) => s.category === 'natural_disaster').map((s) => s.id).sort());
    expect(Object.keys(chunks['diplomatic-opportunity']).sort()).toEqual(scenarios.filter((s) => s.category === 'diplomatic_opportunity').map((s) => s.id).sort());
    expect(Object.keys(chunks['intelligence-security']).sort()).toEqual(scenarios.filter((s) => s.category === 'intelligence_security').map((s) => s.id).sort());
    expect(Object.keys(chunks['extreme-rare']).sort()).toEqual(scenarios.filter((s) => s.category === 'extreme_rare').map((s) => s.id).sort());
    expect(Object.keys(chunks['taiwan-china']).length).toBe(8);
    expect(Object.keys(chunks['iran-mideast']).length).toBe(9);
    expect(Object.keys(chunks['russia-europe']).length).toBe(10);
    expect(Object.keys(chunks['global-conflicts']).length).toBe(17);
    expect(Object.keys(chunks['allies-betrayal']).length).toBe(17);
    expect(Object.keys(chunks['domestic-politics']).length).toBe(19);
    expect(Object.keys(chunks['economic-crisis']).length).toBe(20);
    expect(Object.keys(chunks['tech-cyber']).length).toBe(12);
    expect(Object.keys(chunks['natural-disaster']).length).toBe(18);
    expect(Object.keys(chunks['diplomatic-opportunity']).length).toBe(12);
    expect(Object.keys(chunks['intelligence-security']).length).toBe(12);
    expect(Object.keys(chunks['extreme-rare']).length).toBe(16);
    expect(covered.length).toBe(170);
    expect(scenarios.length).toBe(170);
    expect(covered.map((s) => s.id.slice(0, 6)).sort()).toEqual(Array.from({ length: 170 }, (_, i) => 'sc-' + String(i + 1).padStart(3, '0')));
    expect(Object.keys(allChunks).length).toBe(170);
    expect(scenarioBodyOverlayIds('de').sort()).toEqual(covered.map((s) => s.id).sort());
  });

  it('every overlay entry carries background, intel texts and all four stage-1 options', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const o = allChunks[def.id] ?? {};
      for (const f of ['background', 'whyDeveloped', 'intelBriefing', 'intelUncertainty', 'intelRecommendation']) if (typeof o[f] !== 'string' || !o[f].trim()) bad.push(def.id + '.' + f);
      if (!Array.isArray(o.options) || o.options.length !== def.options.length) { bad.push(def.id + '.options'); continue; }
      o.options.forEach((opt: AnyRec, i: number) => {
        for (const f of ['label', 'benefits', 'risks']) if (typeof opt[f] !== 'string' || !opt[f].trim()) bad.push(def.id + '.o' + i + '.' + f);
      });
      if (!o.background.startsWith(meta[def.id].summary!)) bad.push(def.id + '.background-premise');
    }
    expect(bad).toEqual([]);
  });

  it('every covered scenario resolves 100% in German with no untranslated English strings', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const en = scenarioStrings(def as unknown as AnyRec, 'en');
      const de = scenarioStrings(def as unknown as AnyRec, 'de');
      expect(Object.keys(de)).toEqual(Object.keys(en));
      for (const k of Object.keys(en)) {
        if (!de[k] || !de[k].trim()) bad.push(def.id + '.' + k + '.empty');
        // A German title identical to the English one (e.g. sc-084 "Hyperinflation") is a correct translation, not leftover English.
        else if (de[k] === en[k] && !(k === 'def.name' && meta[def.id].title === def.name)) bad.push(def.id + '.' + k + '.english');
        if (de[k] && de[k].includes(def.name) && !meta[def.id].title!.includes(def.name)) bad.push(def.id + '.' + k + '.english-name');
      }
      const loc = localizeScenario(def, 'de');
      if (loc.background !== allChunks[def.id].background) bad.push(def.id + '.background-overlay');
      if (loc.initialSituation !== meta[def.id].summary) bad.push(def.id + '.situation');
    }
    expect(bad).toEqual([]);
  });

  it('placeholder parity, zero prohibited wording and no faith branding in the German bodies', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const en = scenarioStrings(def as unknown as AnyRec, 'en');
      const de = scenarioStrings(def as unknown as AnyRec, 'de');
      for (const k of Object.keys(en)) if (braceTokens(en[k]) !== braceTokens(de[k])) bad.push(def.id + '.' + k);
    }
    expect(bad).toEqual([]);
    const text = JSON.stringify([deTaiwanChina, deIranMideast, deRussiaEurope, deGlobalConflicts, deAlliesBetrayal, deDomesticPolitics, deEconomicCrisis, deTechCyber, deNaturalDisaster, deDiplomaticOpportunity, deIntelligenceSecurity, deExtremeRare]);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(FAITH);
    expect(text).not.toMatch(/\bAI\b/);
  });

  it('all 170 scenarios are covered with 100% German bodies and zero fallback to English, and English stays unchanged', () => {
    expect(scenarios.filter((s) => !coveredCategories.includes(s.category))).toEqual([]);
    expect(scenarios.filter((s) => !scenarioBodyOverlayIds('de').includes(s.id))).toEqual([]);
    for (const def of scenarios) {
      const loc = localizeScenario(def, 'de');
      expect(loc.background).toBe(allChunks[def.id].background);
      expect(loc.background).not.toBe(def.background);
      expect(loc.whyDeveloped).toBe(allChunks[def.id].whyDeveloped);
      expect(loc.options.map((o) => o.label)).toEqual(allChunks[def.id].options.map((o: AnyRec) => o.label));
      expect(loc.name).toBe(meta[def.id].title);
      const en = localizeScenario(def, 'en');
      expect(en.background).toBe(def.background);
      expect(en.options.map((o) => o.label)).toEqual(def.options.map((o) => o.label));
      expect(stage1Of(def).situation).toBe(def.initialSituation);
      expect((localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'en') as unknown as StageLike).options[0].label).toBe(def.options[0].label);
    }
  });

  it('localisation leaves ids, effects and the source objects untouched', () => {
    for (const def of covered) {
      const before = JSON.stringify(def);
      const loc = localizeScenario(def, 'de');
      expect(loc.id).toBe(def.id);
      expect(loc.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(loc.options.map((o) => o.effects)).toEqual(def.options.map((o) => o.effects));
      expect(loc.escalationStage.options.map((o) => o.escalationDelta)).toEqual(def.escalationStage.options.map((o) => o.escalationDelta));
      const s1 = localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'de') as unknown as StageLike;
      expect(s1.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(JSON.stringify(def)).toBe(before);
    }
  });
});

import jaTaiwanChina from '../src/i18n/locales/ja/content/scenarios/taiwan-china.json';
import jaIranMideast from '../src/i18n/locales/ja/content/scenarios/iran-mideast.json';
import jaRussiaEurope from '../src/i18n/locales/ja/content/scenarios/russia-europe.json';
import jaGlobalConflicts from '../src/i18n/locales/ja/content/scenarios/global-conflicts.json';
import jaAlliesBetrayal from '../src/i18n/locales/ja/content/scenarios/allies-betrayal.json';
import jaDomesticPolitics from '../src/i18n/locales/ja/content/scenarios/domestic-politics.json';
import jaEconomicCrisis from '../src/i18n/locales/ja/content/scenarios/economic-crisis.json';
import jaTechCyber from '../src/i18n/locales/ja/content/scenarios/tech-cyber.json';
import jaNaturalDisaster from '../src/i18n/locales/ja/content/scenarios/natural-disaster.json';
import jaDiplomaticOpportunity from '../src/i18n/locales/ja/content/scenarios/diplomatic-opportunity.json';
import jaIntelligenceSecurity from '../src/i18n/locales/ja/content/scenarios/intelligence-security.json';
import jaExtremeRare from '../src/i18n/locales/ja/content/scenarios/extreme-rare.json';

describe('i18n: Japanese scenario bodies, sc-001 to sc-170', () => {
  Engine.ensureScenariosRegistered();
  const scenarios = Engine.getAllScenarios();
  const chunks: Record<string, Record<string, AnyRec>> = {
    'taiwan-china': jaTaiwanChina as Record<string, AnyRec>,
    'iran-mideast': jaIranMideast as Record<string, AnyRec>,
    'russia-europe': jaRussiaEurope as Record<string, AnyRec>,
    'global-conflicts': jaGlobalConflicts as Record<string, AnyRec>,
    'allies-betrayal': jaAlliesBetrayal as Record<string, AnyRec>,
    'domestic-politics': jaDomesticPolitics as Record<string, AnyRec>,
    'economic-crisis': jaEconomicCrisis as Record<string, AnyRec>,
    'tech-cyber': jaTechCyber as Record<string, AnyRec>,
    'natural-disaster': jaNaturalDisaster as Record<string, AnyRec>,
    'diplomatic-opportunity': jaDiplomaticOpportunity as Record<string, AnyRec>,
    'intelligence-security': jaIntelligenceSecurity as Record<string, AnyRec>,
    'extreme-rare': jaExtremeRare as Record<string, AnyRec>,
  };
  const coveredCategories = ['taiwan_china', 'iran_mideast', 'russia_europe', 'global_conflicts', 'allies_betrayal', 'domestic_politics', 'economic_crisis', 'tech_cyber', 'natural_disaster', 'diplomatic_opportunity', 'intelligence_security', 'extreme_rare'];
  const covered = scenarios.filter((s) => coveredCategories.includes(s.category));
  const remaining = scenarios.filter((s) => !coveredCategories.includes(s.category));
  const allChunks = Object.assign({}, ...Object.values(chunks)) as Record<string, AnyRec>;
  const meta = jaScenarioMeta as Record<string, { title?: string; subtitle?: string; summary?: string }>;
  const jaTail = (jaCatalog as Record<string, string>)['scenario.background.tail'];
  const hasJapanese = (s: string) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(s);
  const bodyFields = ['background', 'whyDeveloped', 'intelBriefing', 'intelUncertainty', 'intelRecommendation'];

  it('chunk files hold exactly the 8 Taiwan & China, 9 Iran & Middle East, 10 Russia & Eastern Europe, 17 Global Conflicts, 17 Allies & Betrayal, 19 Domestic Politics, 20 Economic Crisis, 12 Tech & Cyber, 18 Natural Disaster, 12 Diplomatic Opportunity, 12 Intelligence & Security and 16 Extreme & Rare scenarios (sc-001 to sc-170)', () => {
    expect(Object.keys(chunks['taiwan-china']).sort()).toEqual(scenarios.filter((s) => s.category === 'taiwan_china').map((s) => s.id).sort());
    expect(Object.keys(chunks['iran-mideast']).sort()).toEqual(scenarios.filter((s) => s.category === 'iran_mideast').map((s) => s.id).sort());
    expect(Object.keys(chunks['russia-europe']).sort()).toEqual(scenarios.filter((s) => s.category === 'russia_europe').map((s) => s.id).sort());
    expect(Object.keys(chunks['global-conflicts']).sort()).toEqual(scenarios.filter((s) => s.category === 'global_conflicts').map((s) => s.id).sort());
    expect(Object.keys(chunks['allies-betrayal']).sort()).toEqual(scenarios.filter((s) => s.category === 'allies_betrayal').map((s) => s.id).sort());
    expect(Object.keys(chunks['domestic-politics']).sort()).toEqual(scenarios.filter((s) => s.category === 'domestic_politics').map((s) => s.id).sort());
    expect(Object.keys(chunks['economic-crisis']).sort()).toEqual(scenarios.filter((s) => s.category === 'economic_crisis').map((s) => s.id).sort());
    expect(Object.keys(chunks['tech-cyber']).sort()).toEqual(scenarios.filter((s) => s.category === 'tech_cyber').map((s) => s.id).sort());
    expect(Object.keys(chunks['natural-disaster']).sort()).toEqual(scenarios.filter((s) => s.category === 'natural_disaster').map((s) => s.id).sort());
    expect(Object.keys(chunks['diplomatic-opportunity']).sort()).toEqual(scenarios.filter((s) => s.category === 'diplomatic_opportunity').map((s) => s.id).sort());
    expect(Object.keys(chunks['intelligence-security']).sort()).toEqual(scenarios.filter((s) => s.category === 'intelligence_security').map((s) => s.id).sort());
    expect(Object.keys(chunks['extreme-rare']).sort()).toEqual(scenarios.filter((s) => s.category === 'extreme_rare').map((s) => s.id).sort());
    expect(Object.keys(chunks['taiwan-china']).length).toBe(8);
    expect(Object.keys(chunks['iran-mideast']).length).toBe(9);
    expect(Object.keys(chunks['russia-europe']).length).toBe(10);
    expect(Object.keys(chunks['global-conflicts']).length).toBe(17);
    expect(Object.keys(chunks['allies-betrayal']).length).toBe(17);
    expect(Object.keys(chunks['domestic-politics']).length).toBe(19);
    expect(Object.keys(chunks['economic-crisis']).length).toBe(20);
    expect(Object.keys(chunks['tech-cyber']).length).toBe(12);
    expect(Object.keys(chunks['natural-disaster']).length).toBe(18);
    expect(Object.keys(chunks['diplomatic-opportunity']).length).toBe(12);
    expect(Object.keys(chunks['intelligence-security']).length).toBe(12);
    expect(Object.keys(chunks['extreme-rare']).length).toBe(16);
    expect(covered.length).toBe(170);
    expect(scenarios.length).toBe(170);
    expect(covered.map((s) => s.id.slice(0, 6)).sort()).toEqual(Array.from({ length: 170 }, (_, i) => 'sc-' + String(i + 1).padStart(3, '0')));
    expect(Object.keys(allChunks).length).toBe(170);
    expect(scenarioBodyOverlayIds('ja').sort()).toEqual(covered.map((s) => s.id).sort());
  });

  it('every overlay entry carries background, why, intel texts and all four stage-1 options, with the German key set', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const o = allChunks[def.id] ?? {};
      if (Object.keys(o).join(',') !== 'background,whyDeveloped,intelBriefing,intelUncertainty,intelRecommendation,options') bad.push(def.id + '.keys');
      for (const f of bodyFields) if (typeof o[f] !== 'string' || !o[f].trim() || !hasJapanese(o[f])) bad.push(def.id + '.' + f);
      if (!Array.isArray(o.options) || o.options.length !== def.options.length || o.options.length !== 4) { bad.push(def.id + '.options'); continue; }
      o.options.forEach((opt: AnyRec, i: number) => {
        if (Object.keys(opt).join(',') !== 'label,benefits,risks') bad.push(def.id + '.o' + i + '.keys');
        for (const f of ['label', 'benefits', 'risks']) if (typeof opt[f] !== 'string' || !opt[f].trim() || !hasJapanese(opt[f])) bad.push(def.id + '.o' + i + '.' + f);
      });
      if (!o.background.startsWith(meta[def.id].summary!)) bad.push(def.id + '.background-premise');
      if (!o.background.startsWith(meta[def.id].summary! + ' ' + o.whyDeveloped + ' ')) bad.push(def.id + '.background-why');
      if (!o.background.endsWith(jaTail)) bad.push(def.id + '.background-tail');
    }
    expect(bad).toEqual([]);
  });

  it('every covered scenario resolves its body in Japanese, differing from English', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const o = allChunks[def.id];
      const loc = localizeScenario(def, 'ja');
      for (const f of bodyFields) {
        const v = (loc as unknown as AnyRec)[f] as string;
        if (v !== o[f]) bad.push(def.id + '.' + f + '.overlay');
        if (!v || v === (def as unknown as AnyRec)[f]) bad.push(def.id + '.' + f + '.english');
      }
      if (loc.initialSituation !== meta[def.id].summary) bad.push(def.id + '.situation');
      if (loc.name !== meta[def.id].title) bad.push(def.id + '.name');
      loc.options.forEach((opt, i) => {
        for (const f of ['label', 'benefits', 'risks'] as const) {
          if (opt[f] !== o.options[i][f]) bad.push(def.id + '.o' + i + '.' + f + '.overlay');
          if (!opt[f] || opt[f] === def.options[i][f]) bad.push(def.id + '.o' + i + '.' + f + '.english');
        }
      });
      const s1 = localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'ja') as unknown as StageLike;
      s1.options.forEach((opt, i) => { if (opt.label !== o.options[i].label) bad.push(def.id + '.stage1.o' + i + '.label'); });
      const en = scenarioStrings(def as unknown as AnyRec, 'en');
      const ja = scenarioStrings(def as unknown as AnyRec, 'ja');
      expect(Object.keys(ja)).toEqual(Object.keys(en));
      for (const k of Object.keys(en)) {
        if (!ja[k] || !ja[k].trim()) bad.push(def.id + '.' + k + '.empty');
        else if (ja[k] === en[k]) bad.push(def.id + '.' + k + '.english');
        if (ja[k] && ja[k].includes(def.name) && !meta[def.id].title!.includes(def.name)) bad.push(def.id + '.' + k + '.english-name');
      }
    }
    expect(bad).toEqual([]);
  });

  it('placeholder parity, zero prohibited wording and no faith branding in the Japanese bodies', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const en = scenarioStrings(def as unknown as AnyRec, 'en');
      const ja = scenarioStrings(def as unknown as AnyRec, 'ja');
      for (const k of Object.keys(en)) if (braceTokens(en[k]) !== braceTokens(ja[k])) bad.push(def.id + '.' + k);
      const o = allChunks[def.id];
      const texts: string[] = [...bodyFields.map((f) => o[f] as string), ...o.options.flatMap((x: AnyRec) => [x.label, x.benefits, x.risks] as string[])];
      for (const tx of texts) if (braceTokens(tx) !== '') bad.push(def.id + '.unexpected-placeholder');
    }
    expect(bad).toEqual([]);
    const text = JSON.stringify([jaTaiwanChina, jaIranMideast, jaRussiaEurope, jaGlobalConflicts, jaAlliesBetrayal, jaDomesticPolitics, jaEconomicCrisis, jaTechCyber, jaNaturalDisaster, jaDiplomaticOpportunity, jaIntelligenceSecurity, jaExtremeRare]);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(FAITH);
    expect(text).not.toMatch(/\bAI\b/);
    expect(text).not.toMatch(/チャットボット|人工知能|artificial intelligence|chatbot|modern life|catholic|faith|church|bible|jesus|god\b/i);
  });

  it('all 170 scenarios are covered with 100% Japanese bodies and zero fallback to English, and English stays unchanged', () => {
    expect(remaining.length).toBe(0);
    expect(scenarios.filter((s) => !scenarioBodyOverlayIds('ja').includes(s.id))).toEqual([]);
    // Korean scenario bodies are complete (sc-001 to sc-170 after step 39); the Korean coverage is checked in the Korean block below.
    expect(scenarioBodyOverlayIds('ko').length).toBe(170);
    for (const def of scenarios) {
      const loc = localizeScenario(def, 'ja');
      expect(loc.background).toBe(allChunks[def.id].background);
      expect(loc.background).not.toBe(def.background);
      expect(loc.whyDeveloped).toBe(allChunks[def.id].whyDeveloped);
      expect(loc.whyDeveloped).not.toBe(def.whyDeveloped);
      expect(loc.options.map((o) => o.label)).toEqual(allChunks[def.id].options.map((o: AnyRec) => o.label));
      expect(loc.options.map((o) => o.benefits)).toEqual(allChunks[def.id].options.map((o: AnyRec) => o.benefits));
      expect(loc.options.map((o) => o.risks)).toEqual(allChunks[def.id].options.map((o: AnyRec) => o.risks));
      expect(loc.name).toBe(meta[def.id].title);
      const en = localizeScenario(def, 'en');
      expect(en.background).toBe(def.background);
      expect(en.options.map((o) => o.label)).toEqual(def.options.map((o) => o.label));
      const ko = localizeScenario(def, 'ko');
      if (!scenarioBodyOverlayIds('ko').includes(def.id)) {
        expect(ko.background).toBe(def.background);
        expect(ko.options.map((o) => o.label)).toEqual(def.options.map((o) => o.label));
      }
      expect(stage1Of(def).situation).toBe(def.initialSituation);
      expect((localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'en') as unknown as StageLike).options[0].label).toBe(def.options[0].label);
    }
  });

  it('localisation leaves ids, effects and the source objects untouched', () => {
    for (const def of covered) {
      const before = JSON.stringify(def);
      const loc = localizeScenario(def, 'ja');
      expect(loc.id).toBe(def.id);
      expect(loc.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(loc.options.map((o) => o.effects)).toEqual(def.options.map((o) => o.effects));
      expect(loc.escalationStage.options.map((o) => o.escalationDelta)).toEqual(def.escalationStage.options.map((o) => o.escalationDelta));
      const s1 = localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'ja') as unknown as StageLike;
      expect(s1.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(JSON.stringify(def)).toBe(before);
    }
  });
});


import koTaiwanChina from '../src/i18n/locales/ko/content/scenarios/taiwan-china.json';
import koIranMideast from '../src/i18n/locales/ko/content/scenarios/iran-mideast.json';
import koRussiaEurope from '../src/i18n/locales/ko/content/scenarios/russia-europe.json';
import koGlobalConflicts from '../src/i18n/locales/ko/content/scenarios/global-conflicts.json';
import koAlliesBetrayal from '../src/i18n/locales/ko/content/scenarios/allies-betrayal.json';
import koDomesticPolitics from '../src/i18n/locales/ko/content/scenarios/domestic-politics.json';
import koEconomicCrisis from '../src/i18n/locales/ko/content/scenarios/economic-crisis.json';
import koTechCyber from '../src/i18n/locales/ko/content/scenarios/tech-cyber.json';
import koNaturalDisaster from '../src/i18n/locales/ko/content/scenarios/natural-disaster.json';
import koDiplomaticOpportunity from '../src/i18n/locales/ko/content/scenarios/diplomatic-opportunity.json';
import koIntelligenceSecurity from '../src/i18n/locales/ko/content/scenarios/intelligence-security.json';
import koExtremeRare from '../src/i18n/locales/ko/content/scenarios/extreme-rare.json';

describe('i18n: Korean scenario bodies, sc-001 to sc-170', () => {
  Engine.ensureScenariosRegistered();
  const scenarios = Engine.getAllScenarios();
  const chunks: Record<string, Record<string, AnyRec>> = {
    'taiwan-china': koTaiwanChina as Record<string, AnyRec>,
    'iran-mideast': koIranMideast as Record<string, AnyRec>,
    'russia-europe': koRussiaEurope as Record<string, AnyRec>,
    'global-conflicts': koGlobalConflicts as Record<string, AnyRec>,
    'allies-betrayal': koAlliesBetrayal as Record<string, AnyRec>,
    'domestic-politics': koDomesticPolitics as Record<string, AnyRec>,
    'economic-crisis': koEconomicCrisis as Record<string, AnyRec>,
    'tech-cyber': koTechCyber as Record<string, AnyRec>,
    'natural-disaster': koNaturalDisaster as Record<string, AnyRec>,
    'diplomatic-opportunity': koDiplomaticOpportunity as Record<string, AnyRec>,
    'intelligence-security': koIntelligenceSecurity as Record<string, AnyRec>,
    'extreme-rare': koExtremeRare as Record<string, AnyRec>,
  };
  const coveredCategories = ['taiwan_china', 'iran_mideast', 'russia_europe', 'global_conflicts', 'allies_betrayal', 'domestic_politics', 'economic_crisis', 'tech_cyber', 'natural_disaster', 'diplomatic_opportunity', 'intelligence_security', 'extreme_rare'];
  const covered = scenarios.filter((s) => coveredCategories.includes(s.category));
  const remaining = scenarios.filter((s) => !coveredCategories.includes(s.category));
  const allChunks = Object.assign({}, ...Object.values(chunks)) as Record<string, AnyRec>;
  const meta = koScenarioMeta as Record<string, { title?: string; subtitle?: string; summary?: string }>;
  const koTail = (koCatalog as Record<string, string>)['scenario.background.tail'];
  const hasKorean = (s: string) => /[\uac00-\ud7a3]/.test(s);
  const bodyFields = ['background', 'whyDeveloped', 'intelBriefing', 'intelUncertainty', 'intelRecommendation'];

  it('chunk files hold exactly the 8 Taiwan & China, 9 Iran & Middle East, 10 Russia & Eastern Europe, 17 Global Conflicts, 17 Allies & Betrayal, 19 Domestic Politics, 20 Economic Crisis, 12 Tech & Cyber, 18 Natural Disaster, 12 Diplomatic Opportunity, 12 Intelligence & Security and 16 Extreme & Rare scenarios (sc-001 to sc-170)', () => {
    expect(Object.keys(chunks['taiwan-china']).sort()).toEqual(scenarios.filter((s) => s.category === 'taiwan_china').map((s) => s.id).sort());
    expect(Object.keys(chunks['iran-mideast']).sort()).toEqual(scenarios.filter((s) => s.category === 'iran_mideast').map((s) => s.id).sort());
    expect(Object.keys(chunks['russia-europe']).sort()).toEqual(scenarios.filter((s) => s.category === 'russia_europe').map((s) => s.id).sort());
    expect(Object.keys(chunks['taiwan-china']).length).toBe(8);
    expect(Object.keys(chunks['iran-mideast']).length).toBe(9);
    expect(Object.keys(chunks['russia-europe']).length).toBe(10);
    expect(Object.keys(chunks['global-conflicts']).sort()).toEqual(scenarios.filter((s) => s.category === 'global_conflicts').map((s) => s.id).sort());
    expect(Object.keys(chunks['allies-betrayal']).sort()).toEqual(scenarios.filter((s) => s.category === 'allies_betrayal').map((s) => s.id).sort());
    expect(Object.keys(chunks['global-conflicts']).length).toBe(17);
    expect(Object.keys(chunks['allies-betrayal']).length).toBe(17);
    expect(Object.keys(chunks['domestic-politics']).sort()).toEqual(scenarios.filter((s) => s.category === 'domestic_politics').map((s) => s.id).sort());
    expect(Object.keys(chunks['economic-crisis']).sort()).toEqual(scenarios.filter((s) => s.category === 'economic_crisis').map((s) => s.id).sort());
    expect(Object.keys(chunks['domestic-politics']).length).toBe(19);
    expect(Object.keys(chunks['economic-crisis']).length).toBe(20);
    expect(Object.keys(chunks['tech-cyber']).sort()).toEqual(scenarios.filter((s) => s.category === 'tech_cyber').map((s) => s.id).sort());
    expect(Object.keys(chunks['natural-disaster']).sort()).toEqual(scenarios.filter((s) => s.category === 'natural_disaster').map((s) => s.id).sort());
    expect(Object.keys(chunks['tech-cyber']).length).toBe(12);
    expect(Object.keys(chunks['natural-disaster']).length).toBe(18);
    expect(Object.keys(chunks['diplomatic-opportunity']).sort()).toEqual(scenarios.filter((s) => s.category === 'diplomatic_opportunity').map((s) => s.id).sort());
    expect(Object.keys(chunks['intelligence-security']).sort()).toEqual(scenarios.filter((s) => s.category === 'intelligence_security').map((s) => s.id).sort());
    expect(Object.keys(chunks['extreme-rare']).sort()).toEqual(scenarios.filter((s) => s.category === 'extreme_rare').map((s) => s.id).sort());
    expect(Object.keys(chunks['diplomatic-opportunity']).length).toBe(12);
    expect(Object.keys(chunks['intelligence-security']).length).toBe(12);
    expect(Object.keys(chunks['extreme-rare']).length).toBe(16);
    expect(covered.length).toBe(170);
    expect(remaining.length).toBe(0);
    expect(scenarios.length).toBe(170);
    expect(covered.map((s) => s.id.slice(0, 6)).sort()).toEqual(Array.from({ length: 170 }, (_, i) => 'sc-' + String(i + 1).padStart(3, '0')));
    expect(Object.keys(allChunks).length).toBe(170);
    expect(scenarioBodyOverlayIds('ko').sort()).toEqual(covered.map((s) => s.id).sort());
  });

  it('every overlay entry carries background, why, intel texts and all four stage-1 options, with the German and Japanese key set', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const o = allChunks[def.id] ?? {};
      if (Object.keys(o).join(',') !== 'background,whyDeveloped,intelBriefing,intelUncertainty,intelRecommendation,options') bad.push(def.id + '.keys');
      for (const f of bodyFields) if (typeof o[f] !== 'string' || !o[f].trim() || !hasKorean(o[f])) bad.push(def.id + '.' + f);
      if (!Array.isArray(o.options) || o.options.length !== def.options.length || o.options.length !== 4) { bad.push(def.id + '.options'); continue; }
      o.options.forEach((opt: AnyRec, i: number) => {
        if (Object.keys(opt).join(',') !== 'label,benefits,risks') bad.push(def.id + '.o' + i + '.keys');
        for (const f of ['label', 'benefits', 'risks']) if (typeof opt[f] !== 'string' || !opt[f].trim() || !hasKorean(opt[f])) bad.push(def.id + '.o' + i + '.' + f);
      });
      if (!o.background.startsWith(meta[def.id].summary!)) bad.push(def.id + '.background-premise');
      if (!o.background.startsWith(meta[def.id].summary! + ' ' + o.whyDeveloped + ' ')) bad.push(def.id + '.background-why');
      if (!o.background.endsWith(koTail)) bad.push(def.id + '.background-tail');
    }
    expect(bad).toEqual([]);
  });

  it('every covered scenario resolves its body in Korean, differing from English', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const o = allChunks[def.id];
      const loc = localizeScenario(def, 'ko');
      for (const f of bodyFields) {
        const v = (loc as unknown as AnyRec)[f] as string;
        if (v !== o[f]) bad.push(def.id + '.' + f + '.overlay');
        if (!v || v === (def as unknown as AnyRec)[f]) bad.push(def.id + '.' + f + '.english');
      }
      if (loc.initialSituation !== meta[def.id].summary) bad.push(def.id + '.situation');
      if (loc.name !== meta[def.id].title) bad.push(def.id + '.name');
      loc.options.forEach((opt, i) => {
        for (const f of ['label', 'benefits', 'risks'] as const) {
          if (opt[f] !== o.options[i][f]) bad.push(def.id + '.o' + i + '.' + f + '.overlay');
          if (!opt[f] || opt[f] === def.options[i][f]) bad.push(def.id + '.o' + i + '.' + f + '.english');
        }
      });
      const s1 = localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'ko') as unknown as StageLike;
      s1.options.forEach((opt, i) => { if (opt.label !== o.options[i].label) bad.push(def.id + '.stage1.o' + i + '.label'); });
      const en = scenarioStrings(def as unknown as AnyRec, 'en');
      const ko = scenarioStrings(def as unknown as AnyRec, 'ko');
      expect(Object.keys(ko)).toEqual(Object.keys(en));
      for (const k of Object.keys(en)) {
        if (!ko[k] || !ko[k].trim()) bad.push(def.id + '.' + k + '.empty');
        else if (ko[k] === en[k]) bad.push(def.id + '.' + k + '.english');
        if (ko[k] && ko[k].includes(def.name) && !meta[def.id].title!.includes(def.name)) bad.push(def.id + '.' + k + '.english-name');
      }
    }
    expect(bad).toEqual([]);
  });

  it('placeholder parity, zero prohibited wording and no faith branding in the Korean bodies', () => {
    const bad: string[] = [];
    for (const def of covered) {
      const en = scenarioStrings(def as unknown as AnyRec, 'en');
      const ko = scenarioStrings(def as unknown as AnyRec, 'ko');
      for (const k of Object.keys(en)) if (braceTokens(en[k]) !== braceTokens(ko[k])) bad.push(def.id + '.' + k);
      const o = allChunks[def.id];
      const texts: string[] = [...bodyFields.map((f) => o[f] as string), ...o.options.flatMap((x: AnyRec) => [x.label, x.benefits, x.risks] as string[])];
      for (const tx of texts) if (braceTokens(tx) !== '') bad.push(def.id + '.unexpected-placeholder');
    }
    expect(bad).toEqual([]);
    const text = JSON.stringify([koTaiwanChina, koIranMideast, koRussiaEurope, koGlobalConflicts, koAlliesBetrayal, koDomesticPolitics, koEconomicCrisis, koTechCyber, koNaturalDisaster, koDiplomaticOpportunity, koIntelligenceSecurity, koExtremeRare]);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(FAITH);
    expect(text).not.toMatch(/\bAI\b/);
    expect(text).not.toMatch(/챗봇|채팅봇|인공지능|artificial intelligence|chatbot|modern life|catholic|faith|church|bible|jesus|god\b/i);
  });

  it('all 170 scenarios are covered with 100% Korean bodies and zero fallback to English, and English stays unchanged', () => {
    expect(remaining.length).toBe(0);
    expect(scenarios.filter((s) => !scenarioBodyOverlayIds('ko').includes(s.id))).toEqual([]);
    expect(scenarioBodyOverlayIds('ko').length).toBe(170);
    for (const def of scenarios) {
      const loc = localizeScenario(def, 'ko');
      expect(loc.background).toBe(allChunks[def.id].background);
      expect(loc.background).not.toBe(def.background);
      expect(loc.whyDeveloped).toBe(allChunks[def.id].whyDeveloped);
      expect(loc.whyDeveloped).not.toBe(def.whyDeveloped);
      expect(loc.intelBriefing).toBe(allChunks[def.id].intelBriefing);
      expect(loc.intelBriefing).not.toBe(def.intelBriefing);
      expect(loc.intelUncertainty).toBe(allChunks[def.id].intelUncertainty);
      expect(loc.intelUncertainty).not.toBe(def.intelUncertainty);
      expect(loc.intelRecommendation).toBe(allChunks[def.id].intelRecommendation);
      expect(loc.intelRecommendation).not.toBe(def.intelRecommendation);
      expect(loc.options.map((o) => o.label)).toEqual(allChunks[def.id].options.map((o: AnyRec) => o.label));
      expect(loc.options.map((o) => o.benefits)).toEqual(allChunks[def.id].options.map((o: AnyRec) => o.benefits));
      expect(loc.options.map((o) => o.risks)).toEqual(allChunks[def.id].options.map((o: AnyRec) => o.risks));
      expect(loc.name).toBe(meta[def.id].title);
      const en = localizeScenario(def, 'en');
      expect(en.background).toBe(def.background);
      expect(en.options.map((o) => o.label)).toEqual(def.options.map((o) => o.label));
      expect(stage1Of(def).situation).toBe(def.initialSituation);
      expect((localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'en') as unknown as StageLike).options[0].label).toBe(def.options[0].label);
    }
  });

  it('localisation leaves ids, effects and the source objects untouched', () => {
    for (const def of covered) {
      const before = JSON.stringify(def);
      const loc = localizeScenario(def, 'ko');
      expect(loc.id).toBe(def.id);
      expect(loc.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(loc.options.map((o) => o.effects)).toEqual(def.options.map((o) => o.effects));
      expect(loc.escalationStage.options.map((o) => o.escalationDelta)).toEqual(def.escalationStage.options.map((o) => o.escalationDelta));
      const s1 = localizeScenarioStage(def, stage1Of(def) as never, 'initial', 'ko') as unknown as StageLike;
      expect(s1.options.map((o) => o.id)).toEqual(def.options.map((o) => o.id));
      expect(JSON.stringify(def)).toBe(before);
    }
  });
});

import { eventOverlayIds, localizedEventSource } from '../src/i18n/content';
import deEventsLibrary from '../src/i18n/locales/de/content/events/library.json';
import deEventsPresidencyAnd10 from '../src/i18n/locales/de/content/events/presidency-and-10.json';
import deEventsCrises2 from '../src/i18n/locales/de/content/events/crises2.json';
import deEventsChains2 from '../src/i18n/locales/de/content/events/chains2.json';
import deEventsCrises3 from '../src/i18n/locales/de/content/events/crises3.json';
import deEventsChains3 from '../src/i18n/locales/de/content/events/chains3.json';
import { EVENTS as LIBRARY_EVENTS } from '../src/content/library';
import { EV10 } from '../src/content/events10.txt';
import { PRESIDENCY_EVENTS } from '../src/content/presidency.txt';
import { CRISES2 } from '../src/content/crises2';
import { CHAINS2 } from '../src/content/chains2';
import { CRISES3 } from '../src/content/crises3';
import { CHAINS3 } from '../src/content/chains3';
import deEventsEvents2a from '../src/i18n/locales/de/content/events/events2a.json';
import deEventsEvents2c from '../src/i18n/locales/de/content/events/events2c.json';
import { EV2A } from '../src/content/events2a.txt';
import { EV2C } from '../src/content/events2c.txt';
import deEventsEvents2b from '../src/i18n/locales/de/content/events/events2b.json';
import deEventsEvents2d from '../src/i18n/locales/de/content/events/events2d.json';
import { EV2B } from '../src/content/events2b.txt';
import { EV2D } from '../src/content/events2d.txt';
import { EV3A } from '../src/content/events3a.txt';
import { EV3B } from '../src/content/events3b.txt';
import { EV3C } from '../src/content/events3c.txt';
import { EV3D } from '../src/content/events3d.txt';
import { EV3E } from '../src/content/events3e.txt';
import { EV3F } from '../src/content/events3f.txt';
import { EV3G } from '../src/content/events3g.txt';
import { EV3H } from '../src/content/events3h.txt';
import { EV3I } from '../src/content/events3i.txt';
import deEventsEvents3a from '../src/i18n/locales/de/content/events/events3a.json';
import deEventsEvents3b from '../src/i18n/locales/de/content/events/events3b.json';
import deEventsEvents3c from '../src/i18n/locales/de/content/events/events3c.json';
import deEventsEvents3d from '../src/i18n/locales/de/content/events/events3d.json';
import deEventsEvents3e from '../src/i18n/locales/de/content/events/events3e.json';
import deEventsEvents3f from '../src/i18n/locales/de/content/events/events3f.json';
import deEventsEvents3g from '../src/i18n/locales/de/content/events/events3g.json';
import deEventsEvents3h from '../src/i18n/locales/de/content/events/events3h.json';
import deEventsEvents3i from '../src/i18n/locales/de/content/events/events3i.json';

type EventOverlayRec = { title?: string; body?: string; options?: { label?: string; explain?: string }[] };

describe('i18n: German events, library, presidency/Build 10, crises2, chains2, crises3, chains3, events2a, events2c, events2b, events2d, events3a, events3b, events3c, events3d, events3e, events3f, events3g, events3h and events3i chunks', () => {
  // Legacy events (1.2.0) are translated in src/i18n/dynasty; tests/dynastyI18n.test.ts covers them.
  const allContent = loadContent();
  const db = { ...allContent, list: allContent.list.filter((e) => !(e.id in DYNASTY_EVENT_BY_ID)) };
  expect(allContent.list.length).toBe(db.list.length + Object.keys(DYNASTY_EVENT_BY_ID).length);
  const libraryIds = (LIBRARY_EVENTS as unknown as [string][]).map((e) => e[0]);
  const pipeIds = (block: string) => block.split('\n').filter((l) => l.trim()).map((l) => l.split('|')[0]);
  const presidencyIds = pipeIds(PRESIDENCY_EVENTS);
  const events10Ids = pipeIds(EV10);
  const lib = deEventsLibrary as Record<string, EventOverlayRec>;
  const p10 = deEventsPresidencyAnd10 as Record<string, EventOverlayRec>;
  const cr2 = deEventsCrises2 as Record<string, EventOverlayRec>;
  const ch2 = deEventsChains2 as Record<string, EventOverlayRec>;
  const crises2Ids = (CRISES2 as unknown as [string][]).map((e) => e[0]);
  const chains2Ids = (CHAINS2 as unknown as [string][]).map((e) => e[0]);
  const cr3 = deEventsCrises3 as Record<string, EventOverlayRec>;
  const ch3 = deEventsChains3 as Record<string, EventOverlayRec>;
  const crises3Ids = (CRISES3 as unknown as [string][]).map((e) => e[0]);
  const chains3Ids = (CHAINS3 as unknown as [string][]).map((e) => e[0]);
  const e2a = deEventsEvents2a as Record<string, EventOverlayRec>;
  const e2c = deEventsEvents2c as Record<string, EventOverlayRec>;
  const events2aIds = pipeIds(EV2A);
  const events2cIds = pipeIds(EV2C);
  const e2b = deEventsEvents2b as Record<string, EventOverlayRec>;
  const e2d = deEventsEvents2d as Record<string, EventOverlayRec>;
  const events2bIds = pipeIds(EV2B);
  const events2dIds = pipeIds(EV2D);
  const e3a = deEventsEvents3a as Record<string, EventOverlayRec>;
  const e3b = deEventsEvents3b as Record<string, EventOverlayRec>;
  const events3aIds = pipeIds(EV3A);
  const events3bIds = pipeIds(EV3B);
  const e3c = deEventsEvents3c as Record<string, EventOverlayRec>;
  const e3d = deEventsEvents3d as Record<string, EventOverlayRec>;
  const e3e = deEventsEvents3e as Record<string, EventOverlayRec>;
  const events3cIds = pipeIds(EV3C);
  const events3dIds = pipeIds(EV3D);
  const events3eIds = pipeIds(EV3E);
  const e3f = deEventsEvents3f as Record<string, EventOverlayRec>;
  const e3g = deEventsEvents3g as Record<string, EventOverlayRec>;
  const events3fIds = pipeIds(EV3F);
  const events3gIds = pipeIds(EV3G);
  const e3h = deEventsEvents3h as Record<string, EventOverlayRec>;
  const e3i = deEventsEvents3i as Record<string, EventOverlayRec>;
  const events3hIds = pipeIds(EV3H);
  const events3iIds = pipeIds(EV3I);
  const chunks = { ...lib, ...p10, ...cr2, ...ch2, ...cr3, ...ch3, ...e2a, ...e2c, ...e2b, ...e2d, ...e3a, ...e3b, ...e3c, ...e3d, ...e3e, ...e3f, ...e3g, ...e3h, ...e3i };
  const coveredIds = [...libraryIds, ...presidencyIds, ...events10Ids, ...crises2Ids, ...chains2Ids, ...crises3Ids, ...chains3Ids, ...events2aIds, ...events2cIds, ...events2bIds, ...events2dIds, ...events3aIds, ...events3bIds, ...events3cIds, ...events3dIds, ...events3eIds, ...events3fIds, ...events3gIds, ...events3hIds, ...events3iIds];
  const eventTokens = (s: string) => [...s.matchAll(/\{\{[^{}]*\}\}|\{[^{}]*\}/g)].map((m) => m[0]).sort().join('|');

  it('chunk files hold exactly the 89 library, 25 presidency and Build 10, 66 crises2, 47 chains2, 69 crises3, 72 chains3, 66 events2a, 61 events2c, 108 events2b, 68 events2d, 113 events3a, 80 events3b, 66 events3c, 65 events3d, 70 events3e, 69 events3f, 70 events3g, 67 events3h and 114 events3i events (1,385 in total, 100%)', () => {
    expect(libraryIds.length).toBe(89);
    expect(presidencyIds).toEqual(['pv-day-one', 'pv-100-days', 'pv-sotu']);
    expect(events10Ids.length).toBe(22);
    expect(Object.keys(lib).sort()).toEqual([...libraryIds].sort());
    expect(Object.keys(p10).sort()).toEqual([...presidencyIds, ...events10Ids].sort());
    expect(Object.keys(lib).length).toBe(89);
    expect(Object.keys(p10).length).toBe(25);
    expect(crises2Ids.length).toBe(66);
    expect(chains2Ids.length).toBe(47);
    expect(Object.keys(cr2).sort()).toEqual([...crises2Ids].sort());
    expect(Object.keys(ch2).sort()).toEqual([...chains2Ids].sort());
    expect(Object.keys(cr2).length).toBe(66);
    expect(Object.keys(ch2).length).toBe(47);
    expect(crises3Ids.length).toBe(69);
    expect(chains3Ids.length).toBe(72);
    expect(Object.keys(cr3).sort()).toEqual([...crises3Ids].sort());
    expect(Object.keys(ch3).sort()).toEqual([...chains3Ids].sort());
    expect(Object.keys(cr3).length).toBe(69);
    expect(Object.keys(ch3).length).toBe(72);
    expect(events2aIds.length).toBe(66);
    expect(events2cIds.length).toBe(61);
    expect(Object.keys(e2a).sort()).toEqual([...events2aIds].sort());
    expect(Object.keys(e2c).sort()).toEqual([...events2cIds].sort());
    expect(Object.keys(e2a).length).toBe(66);
    expect(Object.keys(e2c).length).toBe(61);
    expect(events2bIds.length).toBe(108);
    expect(events2dIds.length).toBe(68);
    expect(Object.keys(e2b).sort()).toEqual([...events2bIds].sort());
    expect(Object.keys(e2d).sort()).toEqual([...events2dIds].sort());
    expect(Object.keys(e2b).length).toBe(108);
    expect(Object.keys(e2d).length).toBe(68);
    expect(events3aIds.length).toBe(113);
    expect(events3bIds.length).toBe(80);
    expect(Object.keys(e3a).sort()).toEqual([...events3aIds].sort());
    expect(Object.keys(e3b).sort()).toEqual([...events3bIds].sort());
    expect(Object.keys(e3a).length).toBe(113);
    expect(Object.keys(e3b).length).toBe(80);
    expect(events3cIds.length).toBe(66);
    expect(events3dIds.length).toBe(65);
    expect(events3eIds.length).toBe(70);
    expect(Object.keys(e3c).sort()).toEqual([...events3cIds].sort());
    expect(Object.keys(e3d).sort()).toEqual([...events3dIds].sort());
    expect(Object.keys(e3e).sort()).toEqual([...events3eIds].sort());
    expect(Object.keys(e3c).length).toBe(66);
    expect(Object.keys(e3d).length).toBe(65);
    expect(Object.keys(e3e).length).toBe(70);
    const allChunkIds = [...Object.keys(lib), ...Object.keys(p10), ...Object.keys(cr2), ...Object.keys(ch2), ...Object.keys(cr3), ...Object.keys(ch3), ...Object.keys(e2a), ...Object.keys(e2c), ...Object.keys(e2b), ...Object.keys(e2d), ...Object.keys(e3a), ...Object.keys(e3b), ...Object.keys(e3c), ...Object.keys(e3d), ...Object.keys(e3e), ...Object.keys(e3f), ...Object.keys(e3g), ...Object.keys(e3h), ...Object.keys(e3i)];
    expect(new Set(allChunkIds).size).toBe(allChunkIds.length);
    expect(new Set(coveredIds).size).toBe(coveredIds.length);
    expect(events3fIds.length).toBe(69);
    expect(events3gIds.length).toBe(70);
    expect(Object.keys(e3f).sort()).toEqual([...events3fIds].sort());
    expect(Object.keys(e3g).sort()).toEqual([...events3gIds].sort());
    expect(Object.keys(e3f).length).toBe(69);
    expect(Object.keys(e3g).length).toBe(70);
    expect(events3hIds.length).toBe(67);
    expect(events3iIds.length).toBe(114);
    expect(Object.keys(e3h).sort()).toEqual([...events3hIds].sort());
    expect(Object.keys(e3i).sort()).toEqual([...events3iIds].sort());
    expect(Object.keys(e3h)).toEqual(events3hIds);
    expect(Object.keys(e3i)).toEqual(events3iIds);
    expect(Object.keys(e3h).length).toBe(67);
    expect(Object.keys(e3i).length).toBe(114);
    expect(coveredIds.length).toBe(89 + 25 + 66 + 47 + 69 + 72 + 66 + 61 + 108 + 68 + 113 + 80 + 66 + 65 + 70 + 69 + 70 + 67 + 114);
    expect(coveredIds.length).toBe(1385);
    expect([...coveredIds].sort()).toEqual(db.list.map((e) => e.id).sort());
    expect(db.list.length).toBe(1385);
    expect(eventOverlayIds('de').sort()).toEqual([...coveredIds].sort());
    expect(eventOverlayIds('en')).toEqual([]);
    expect(eventOverlayIds('ko').length).toBe(1385);
  });

  it('every translated event resolves via localizeEvent with German title, body and option texts', () => {
    const bad: string[] = [];
    for (const id of coveredIds) {
      const ev = db.events[id];
      const o = chunks[id];
      if (!ev || !o) { bad.push(id + '.missing'); continue; }
      const before = JSON.stringify(ev);
      const de = localizeEvent(ev, 'de');
      if (!de.title.trim() || de.title !== o.title || de.title === ev.title) bad.push(id + '.title');
      if (!de.body.trim() || de.body !== o.body || de.body === ev.body) bad.push(id + '.body');
      if (!Array.isArray(o.options) || o.options.length !== ev.options.length || de.options.length !== ev.options.length) { bad.push(id + '.option-count'); continue; }
      ev.options.forEach((opt, i) => {
        const t = o.options![i];
        if (!de.options[i].label.trim() || de.options[i].label !== t.label || de.options[i].label === opt.label) bad.push(id + '.o' + i + '.label');
        if (!de.options[i].explain.trim() || de.options[i].explain !== t.explain || de.options[i].explain === opt.explain) bad.push(id + '.o' + i + '.explain');
        if (Object.keys(t).sort().join(',') !== 'explain,label') bad.push(id + '.o' + i + '.keys');
      });
      if (Object.keys(o).sort().join(',') !== 'body,options,title') bad.push(id + '.keys');
      if (de.id !== ev.id || de.source !== ev.source || de.category !== ev.category) bad.push(id + '.logic');
      if (JSON.stringify(de.options.map((x) => x.effects)) !== JSON.stringify(ev.options.map((x) => x.effects))) bad.push(id + '.effects');
      if (JSON.stringify(ev) !== before) bad.push(id + '.mutated');
      const en = localizeEvent(ev, 'en');
      if (en.title !== ev.title || en.body !== ev.body) bad.push(id + '.en-changed');
      if (!new Set(eventOverlayIds('ko')).has(id) && localizeEvent(ev, 'ko').title !== ev.title) bad.push(id + '.ko-changed');
      if (!new Set(eventOverlayIds('ja')).has(id) && localizeEvent(ev, 'ja').title !== ev.title) bad.push(id + '.ja-changed');
    }
    expect(bad).toEqual([]);
  });

  it('keeps every placeholder token identical, including the presidency set pieces', () => {
    const bad: string[] = [];
    for (const id of coveredIds) {
      const ev = db.events[id];
      const de = localizeEvent(ev, 'de');
      if (eventTokens(ev.title) !== eventTokens(de.title)) bad.push(id + '.title');
      if (eventTokens(ev.body) !== eventTokens(de.body)) bad.push(id + '.body');
      ev.options.forEach((opt, i) => {
        if (eventTokens(opt.label) !== eventTokens(de.options[i].label)) bad.push(id + '.o' + i + '.label');
        if (eventTokens(opt.explain) !== eventTokens(de.options[i].explain)) bad.push(id + '.o' + i + '.explain');
      });
    }
    expect(bad).toEqual([]);
    expect(eventTokens(localizeEvent(db.events['pv-day-one'], 'de').body)).toBe('{ADDRESS}|{LAST}');
    expect(eventTokens(localizeEvent(db.events['pv-day-one'], 'de').options[2].label)).toBe('{STATE}');
    expect(eventTokens(localizeEvent(db.events['pv-100-days'], 'de').body)).toBe('{LAST}');
    expect(eventTokens(localizeEvent(db.events['pv-sotu'], 'de').body)).toBe('{ADDRESS}');
  });

  it('has zero prohibited or faith wording in the German events', () => {
    const text = JSON.stringify([deEventsLibrary, deEventsPresidencyAnd10, deEventsCrises2, deEventsChains2, deEventsCrises3, deEventsChains3, deEventsEvents2a, deEventsEvents2c, deEventsEvents2b, deEventsEvents2d, deEventsEvents3a, deEventsEvents3b, deEventsEvents3c, deEventsEvents3d, deEventsEvents3e, deEventsEvents3f, deEventsEvents3g, deEventsEvents3h, deEventsEvents3i]);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(/\bAI\b/);
    expect(text).not.toMatch(/künstliche/i);
    expect(text).not.toMatch(FAITH);
    expect(text).not.toMatch(/modern life/i);
  });

  it('covers all 1,385 events with 100% German text and zero fallback to English', () => {
    expect(db.list.length).toBe(1385);
    expect(coveredIds.length).toBe(1385);
    expect(eventOverlayIds('de').length).toBe(1385);
    const covered = new Set(coveredIds);
    const rest = db.list.filter((e) => !covered.has(e.id));
    expect(rest.map((e) => e.id)).toEqual([]);
    const events3Ids = [EV3H, EV3I].flatMap(pipeIds);
    expect(events3Ids.length).toBe(181);
    expect([...events3hIds, ...events3iIds]).toEqual(events3Ids);
    const bad: string[] = [];
    for (const ev of db.list) {
      const de = localizeEvent(ev, 'de');
      if (!de.title.trim() || de.title === ev.title || !de.body.trim() || de.body === ev.body) bad.push(ev.id);
      if (de.options.length !== ev.options.length) bad.push(ev.id + '.option-count');
      if (de.options.some((o, i) => !o.label.trim() || !o.explain.trim() || o.label === ev.options[i].label || o.explain === ev.options[i].explain)) bad.push(ev.id + '.options');
    }
    expect(bad).toEqual([]);
  });

  it('translates all 14 event source labels into German, Japanese and Korean and leaves English unchanged', () => {
    const sources = Array.from(new Set(db.list.map((e) => e.source)));
    expect(sources.length).toBe(14);
    for (const src of sources) {
      const de = localizedEventSource(src, 'de');
      expect(de.trim()).not.toBe('');
      expect(de).not.toBe(src);
      expect(localizedEventSource(src, 'en')).toBe(src);
    }
    for (const L of ['ja', 'ko'] as const) {
      for (const src of sources) {
        const t = localizedEventSource(src, L);
        expect(t.trim()).not.toBe('');
        expect(t).not.toBe(src);
        expect(t).not.toMatch(/[A-Za-z]/);
      }
    }
    expect(localizedEventSource('Chief of Staff', 'ja')).toBe('首席補佐官');
    expect(localizedEventSource('Chief of Staff', 'ko')).toBe('비서실장');
    expect(localizedEventSource('Chief of Staff', 'de')).toBe('Stabschef');
    expect(localizedEventSource('Unknown source', 'de')).toBe('Unknown source');
  });
});

import jaEventsLibrary from '../src/i18n/locales/ja/content/events/library.json';
import jaEventsPresidencyAnd10 from '../src/i18n/locales/ja/content/events/presidency-and-10.json';
import jaEventsCrises2 from '../src/i18n/locales/ja/content/events/crises2.json';
import jaEventsChains2 from '../src/i18n/locales/ja/content/events/chains2.json';
import jaEventsCrises3 from '../src/i18n/locales/ja/content/events/crises3.json';
import jaEventsChains3 from '../src/i18n/locales/ja/content/events/chains3.json';
import jaEventsEvents2a from '../src/i18n/locales/ja/content/events/events2a.json';
import jaEventsEvents2b from '../src/i18n/locales/ja/content/events/events2b.json';
import jaEventsEvents2c from '../src/i18n/locales/ja/content/events/events2c.json';
import jaEventsEvents2d from '../src/i18n/locales/ja/content/events/events2d.json';
import jaEventsEvents3a from '../src/i18n/locales/ja/content/events/events3a.json';
import jaEventsEvents3b from '../src/i18n/locales/ja/content/events/events3b.json';
import jaEventsEvents3c from '../src/i18n/locales/ja/content/events/events3c.json';
import jaEventsEvents3d from '../src/i18n/locales/ja/content/events/events3d.json';
import jaEventsEvents3e from '../src/i18n/locales/ja/content/events/events3e.json';
import jaEventsEvents3f from '../src/i18n/locales/ja/content/events/events3f.json';
import jaEventsEvents3g from '../src/i18n/locales/ja/content/events/events3g.json';
import jaEventsEvents3h from '../src/i18n/locales/ja/content/events/events3h.json';
import jaEventsEvents3i from '../src/i18n/locales/ja/content/events/events3i.json';

describe('i18n: Japanese events, library, presidency/Build 10, crises2, chains2, crises3, chains3, events2a, events2b, events2c, events2d, events3a, events3b, events3c, events3d, events3e, events3f, events3g, events3h and events3i chunks', () => {
  // Legacy events (1.2.0) are translated in src/i18n/dynasty; tests/dynastyI18n.test.ts covers them.
  const allContent = loadContent();
  const db = { ...allContent, list: allContent.list.filter((e) => !(e.id in DYNASTY_EVENT_BY_ID)) };
  expect(allContent.list.length).toBe(db.list.length + Object.keys(DYNASTY_EVENT_BY_ID).length);
  const libraryIds = (LIBRARY_EVENTS as unknown as [string][]).map((e) => e[0]);
  const pipeIds = (block: string) => block.split('\n').filter((l) => l.trim()).map((l) => l.split('|')[0]);
  const presidencyIds = pipeIds(PRESIDENCY_EVENTS);
  const events10Ids = pipeIds(EV10);
  const lib = jaEventsLibrary as Record<string, EventOverlayRec>;
  const p10 = jaEventsPresidencyAnd10 as Record<string, EventOverlayRec>;
  const crises2Ids = (CRISES2 as unknown as [string][]).map((e) => e[0]);
  const c2 = jaEventsCrises2 as Record<string, EventOverlayRec>;
  const k2 = jaEventsChains2 as Record<string, EventOverlayRec>;
  const c3 = jaEventsCrises3 as Record<string, EventOverlayRec>;
  const k3 = jaEventsChains3 as Record<string, EventOverlayRec>;
  const e2a = jaEventsEvents2a as Record<string, EventOverlayRec>;
  const e2b = jaEventsEvents2b as Record<string, EventOverlayRec>;
  const e2c = jaEventsEvents2c as Record<string, EventOverlayRec>;
  const e2d = jaEventsEvents2d as Record<string, EventOverlayRec>;
  const e3a = jaEventsEvents3a as Record<string, EventOverlayRec>;
  const e3b = jaEventsEvents3b as Record<string, EventOverlayRec>;
  const e3c = jaEventsEvents3c as Record<string, EventOverlayRec>;
  const e3d = jaEventsEvents3d as Record<string, EventOverlayRec>;
  const e3e = jaEventsEvents3e as Record<string, EventOverlayRec>;
  const e3f = jaEventsEvents3f as Record<string, EventOverlayRec>;
  const e3g = jaEventsEvents3g as Record<string, EventOverlayRec>;
  const e3h = jaEventsEvents3h as Record<string, EventOverlayRec>;
  const e3i = jaEventsEvents3i as Record<string, EventOverlayRec>;
  const events3hIds = pipeIds(EV3H);
  const events3iIds = pipeIds(EV3I);
  const chunks = { ...lib, ...p10, ...c2, ...k2, ...c3, ...k3, ...e2a, ...e2b, ...e2c, ...e2d, ...e3a, ...e3b, ...e3c, ...e3d, ...e3e, ...e3f, ...e3g, ...e3h, ...e3i };
  const coveredIds = [...libraryIds, ...presidencyIds, ...events10Ids, ...crises2Ids, ...Object.keys(deEventsChains2), ...Object.keys(deEventsCrises3), ...Object.keys(deEventsChains3), ...Object.keys(deEventsEvents2a), ...Object.keys(deEventsEvents2b), ...Object.keys(deEventsEvents2c), ...Object.keys(deEventsEvents2d), ...Object.keys(deEventsEvents3a), ...Object.keys(deEventsEvents3b), ...Object.keys(deEventsEvents3c), ...Object.keys(deEventsEvents3d), ...Object.keys(deEventsEvents3e), ...Object.keys(deEventsEvents3f), ...Object.keys(deEventsEvents3g), ...Object.keys(deEventsEvents3h), ...Object.keys(deEventsEvents3i)];
  const eventTokens = (s: string) => [...s.matchAll(/\{\{[^{}]*\}\}|\{[^{}]*\}/g)].map((m) => m[0]).sort().join('|');
  const hasJapanese = (s: string) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(s);

  it('chunk files hold exactly the 89 library, 25 presidency and Build 10, 66 crises2, 47 chains2, 69 crises3, 72 chains3, 66 events2a, 108 events2b, 61 events2c, 68 events2d, 113 events3a, 80 events3b, 66 events3c, 65 events3d, 70 events3e, 69 events3f, 70 events3g, 67 events3h and 114 events3i events, matching the German chunk ids (1,385 in total, 100%)', () => {
    expect(libraryIds.length).toBe(89);
    expect(presidencyIds).toEqual(['pv-day-one', 'pv-100-days', 'pv-sotu']);
    expect(events10Ids.length).toBe(22);
    expect(Object.keys(lib)).toEqual(Object.keys(deEventsLibrary));
    expect(Object.keys(p10)).toEqual(Object.keys(deEventsPresidencyAnd10));
    expect(Object.keys(lib).sort()).toEqual([...libraryIds].sort());
    expect(Object.keys(p10).sort()).toEqual([...presidencyIds, ...events10Ids].sort());
    expect(Object.keys(lib).length).toBe(89);
    expect(Object.keys(p10).length).toBe(25);
    expect(crises2Ids.length).toBe(66);
    expect(Object.keys(c2)).toEqual(Object.keys(deEventsCrises2));
    expect(Object.keys(c2).sort()).toEqual([...crises2Ids].sort());
    expect(Object.keys(c2).length).toBe(66);
    expect(Object.keys(k2)).toEqual(Object.keys(deEventsChains2));
    expect(Object.keys(k2).length).toBe(47);
    expect(Object.keys(c3)).toEqual(Object.keys(deEventsCrises3));
    expect(Object.keys(c3).length).toBe(69);
    expect(Object.keys(k3)).toEqual(Object.keys(deEventsChains3));
    expect(Object.keys(k3).length).toBe(72);
    expect(Object.keys(e2a)).toEqual(Object.keys(deEventsEvents2a));
    expect(Object.keys(e2a).length).toBe(66);
    expect(Object.keys(e2b)).toEqual(Object.keys(deEventsEvents2b));
    expect(Object.keys(e2b).length).toBe(108);
    expect(Object.keys(e2c)).toEqual(Object.keys(deEventsEvents2c));
    expect(Object.keys(e2c).length).toBe(61);
    expect(Object.keys(e2d)).toEqual(Object.keys(deEventsEvents2d));
    expect(Object.keys(e2d).length).toBe(68);
    expect(Object.keys(e3a)).toEqual(Object.keys(deEventsEvents3a));
    expect(Object.keys(e3a).length).toBe(113);
    expect(Object.keys(e3b)).toEqual(Object.keys(deEventsEvents3b));
    expect(Object.keys(e3b).length).toBe(80);
    expect(new Set(coveredIds).size).toBe(coveredIds.length);
    expect(Object.keys(e3c)).toEqual(Object.keys(deEventsEvents3c));
    expect(Object.keys(e3c).length).toBe(66);
    expect(Object.keys(e3d)).toEqual(Object.keys(deEventsEvents3d));
    expect(Object.keys(e3d).length).toBe(65);
    expect(Object.keys(e3e)).toEqual(Object.keys(deEventsEvents3e));
    expect(Object.keys(e3e).length).toBe(70);
    expect(Object.keys(e3f)).toEqual(Object.keys(deEventsEvents3f));
    expect(Object.keys(e3f).length).toBe(69);
    expect(Object.keys(e3g)).toEqual(Object.keys(deEventsEvents3g));
    expect(Object.keys(e3g).length).toBe(70);
    expect(events3hIds.length).toBe(67);
    expect(events3iIds.length).toBe(114);
    expect(Object.keys(e3h)).toEqual(Object.keys(deEventsEvents3h));
    expect(Object.keys(e3h)).toEqual(events3hIds);
    expect(Object.keys(e3h).length).toBe(67);
    expect(Object.keys(e3i)).toEqual(Object.keys(deEventsEvents3i));
    expect(Object.keys(e3i)).toEqual(events3iIds);
    expect(Object.keys(e3i).length).toBe(114);
    expect(coveredIds.length).toBe(89 + 25 + 66 + 47 + 69 + 72 + 66 + 108 + 61 + 68 + 113 + 80 + 66 + 65 + 70 + 69 + 70 + 67 + 114);
    expect(db.list.length).toBe(1385);
    expect(eventOverlayIds('ja').sort()).toEqual([...coveredIds].sort());
    expect(eventOverlayIds('ja').length).toBe(1385);
    expect(eventOverlayIds('ko').length).toBe(1385);
    expect(eventOverlayIds('en')).toEqual([]);
  });

  it('every translated event resolves via localizeEvent with non-empty Japanese title, body and option texts differing from English', () => {
    const bad: string[] = [];
    for (const id of coveredIds) {
      const ev = db.events[id];
      const o = chunks[id];
      if (!ev || !o) { bad.push(id + '.missing'); continue; }
      const before = JSON.stringify(ev);
      const ja = localizeEvent(ev, 'ja');
      if (!ja.title.trim() || ja.title !== o.title || ja.title === ev.title || !hasJapanese(ja.title)) bad.push(id + '.title');
      if (!ja.body.trim() || ja.body !== o.body || ja.body === ev.body || !hasJapanese(ja.body)) bad.push(id + '.body');
      if (!Array.isArray(o.options) || o.options.length !== ev.options.length || ja.options.length !== ev.options.length) { bad.push(id + '.option-count'); continue; }
      ev.options.forEach((opt, i) => {
        const t = o.options![i];
        if (!ja.options[i].label.trim() || ja.options[i].label !== t.label || ja.options[i].label === opt.label || !hasJapanese(ja.options[i].label)) bad.push(id + '.o' + i + '.label');
        if (!ja.options[i].explain.trim() || ja.options[i].explain !== t.explain || ja.options[i].explain === opt.explain || !hasJapanese(ja.options[i].explain)) bad.push(id + '.o' + i + '.explain');
        if (Object.keys(t).sort().join(',') !== 'explain,label') bad.push(id + '.o' + i + '.keys');
      });
      if (Object.keys(o).sort().join(',') !== 'body,options,title') bad.push(id + '.keys');
      if (ja.id !== ev.id || ja.source !== ev.source || ja.category !== ev.category) bad.push(id + '.logic');
      if (JSON.stringify(ja.options.map((x) => x.effects)) !== JSON.stringify(ev.options.map((x) => x.effects))) bad.push(id + '.effects');
      if (JSON.stringify(ev) !== before) bad.push(id + '.mutated');
      const en = localizeEvent(ev, 'en');
      if (en.title !== ev.title || en.body !== ev.body) bad.push(id + '.en-changed');
      if (!new Set(eventOverlayIds('ko')).has(id) && localizeEvent(ev, 'ko').title !== ev.title) bad.push(id + '.ko-changed');
      const de = localizeEvent(ev, 'de');
      if (!de.title.trim() || de.title === ev.title) bad.push(id + '.de-changed');
    }
    expect(bad).toEqual([]);
  });

  it('keeps every placeholder token identical, including the presidency set pieces', () => {
    const bad: string[] = [];
    for (const id of coveredIds) {
      const ev = db.events[id];
      const ja = localizeEvent(ev, 'ja');
      if (eventTokens(ev.title) !== eventTokens(ja.title)) bad.push(id + '.title');
      if (eventTokens(ev.body) !== eventTokens(ja.body)) bad.push(id + '.body');
      ev.options.forEach((opt, i) => {
        if (eventTokens(opt.label) !== eventTokens(ja.options[i].label)) bad.push(id + '.o' + i + '.label');
        if (eventTokens(opt.explain) !== eventTokens(ja.options[i].explain)) bad.push(id + '.o' + i + '.explain');
      });
    }
    expect(bad).toEqual([]);
    expect(eventTokens(localizeEvent(db.events['pv-day-one'], 'ja').body)).toBe('{ADDRESS}|{LAST}');
    expect(eventTokens(localizeEvent(db.events['pv-day-one'], 'ja').options[2].label)).toBe('{STATE}');
    expect(eventTokens(localizeEvent(db.events['pv-100-days'], 'ja').body)).toBe('{LAST}');
    expect(eventTokens(localizeEvent(db.events['pv-sotu'], 'ja').body)).toBe('{ADDRESS}');
  });

  it('has zero prohibited or faith wording in the Japanese events', () => {
    const text = JSON.stringify([jaEventsLibrary, jaEventsPresidencyAnd10, jaEventsCrises2, jaEventsChains2, jaEventsCrises3, jaEventsChains3, jaEventsEvents2a, jaEventsEvents2b, jaEventsEvents2c, jaEventsEvents2d, jaEventsEvents3a, jaEventsEvents3b, jaEventsEvents3c, jaEventsEvents3d, jaEventsEvents3e, jaEventsEvents3f, jaEventsEvents3g, jaEventsEvents3h, jaEventsEvents3i]);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(/\bAI\b/);
    expect(text).not.toMatch(/人工知能|チャットボット|artificial intelligence|chatbot/i);
    expect(text).not.toMatch(FAITH);
    expect(text).not.toMatch(/modern life/i);
  });

  it('covers all 1,385 events with 100% Japanese text and zero fallback to English', () => {
    expect(db.list.length).toBe(1385);
    expect(coveredIds.length).toBe(1385);
    expect(eventOverlayIds('ja').length).toBe(1385);
    const covered = new Set(coveredIds);
    const rest = db.list.filter((e) => !covered.has(e.id));
    expect(rest.map((e) => e.id)).toEqual([]);
    const events3Ids = [EV3H, EV3I].flatMap(pipeIds);
    expect(events3Ids.length).toBe(181);
    expect([...events3hIds, ...events3iIds]).toEqual(events3Ids);
    const bad: string[] = [];
    for (const ev of db.list) {
      const ja = localizeEvent(ev, 'ja');
      if (!ja.title.trim() || ja.title === ev.title || !hasJapanese(ja.title) || !ja.body.trim() || ja.body === ev.body || !hasJapanese(ja.body)) bad.push(ev.id);
      if (ja.options.length !== ev.options.length) bad.push(ev.id + '.option-count');
      if (ja.options.some((o, i) => !o.label.trim() || !o.explain.trim() || o.label === ev.options[i].label || o.explain === ev.options[i].explain || !hasJapanese(o.label) || !hasJapanese(o.explain))) bad.push(ev.id + '.options');
    }
    expect(bad).toEqual([]);
  });
});

import koEventsLibrary from '../src/i18n/locales/ko/content/events/library.json';
import koEventsPresidencyAnd10 from '../src/i18n/locales/ko/content/events/presidency-and-10.json';
import koEventsCrises2 from '../src/i18n/locales/ko/content/events/crises2.json';
import koEventsChains2 from '../src/i18n/locales/ko/content/events/chains2.json';
import koEventsCrises3 from '../src/i18n/locales/ko/content/events/crises3.json';
import koEventsChains3 from '../src/i18n/locales/ko/content/events/chains3.json';
import koEventsEvents2a from '../src/i18n/locales/ko/content/events/events2a.json';
import koEventsEvents2b from '../src/i18n/locales/ko/content/events/events2b.json';
import koEventsEvents2c from '../src/i18n/locales/ko/content/events/events2c.json';
import koEventsEvents2d from '../src/i18n/locales/ko/content/events/events2d.json';
import koEventsEvents3a from '../src/i18n/locales/ko/content/events/events3a.json';
import koEventsEvents3b from '../src/i18n/locales/ko/content/events/events3b.json';
import koEventsEvents3c from '../src/i18n/locales/ko/content/events/events3c.json';
import koEventsEvents3d from '../src/i18n/locales/ko/content/events/events3d.json';
import koEventsEvents3e from '../src/i18n/locales/ko/content/events/events3e.json';
import koEventsEvents3f from '../src/i18n/locales/ko/content/events/events3f.json';
import koEventsEvents3g from '../src/i18n/locales/ko/content/events/events3g.json';
import koEventsEvents3h from '../src/i18n/locales/ko/content/events/events3h.json';
import koEventsEvents3i from '../src/i18n/locales/ko/content/events/events3i.json';

describe('i18n: Korean events, library, presidency/Build 10, crises2, chains2, crises3, chains3, events2a, events2b, events2c, events2d, events3a, events3b, events3c, events3d, events3e, events3f, events3g, events3h and events3i chunks', () => {
  // Legacy events (1.2.0) are translated in src/i18n/dynasty; tests/dynastyI18n.test.ts covers them.
  const allContent = loadContent();
  const db = { ...allContent, list: allContent.list.filter((e) => !(e.id in DYNASTY_EVENT_BY_ID)) };
  expect(allContent.list.length).toBe(db.list.length + Object.keys(DYNASTY_EVENT_BY_ID).length);
  const libraryIds = (LIBRARY_EVENTS as unknown as [string][]).map((e) => e[0]);
  const pipeIds = (block: string) => block.split('\n').filter((l) => l.trim()).map((l) => l.split('|')[0]);
  const presidencyIds = pipeIds(PRESIDENCY_EVENTS);
  const events10Ids = pipeIds(EV10);
  const lib = koEventsLibrary as Record<string, EventOverlayRec>;
  const p10 = koEventsPresidencyAnd10 as Record<string, EventOverlayRec>;
  const cr2 = koEventsCrises2 as Record<string, EventOverlayRec>;
  const ch2 = koEventsChains2 as Record<string, EventOverlayRec>;
  const cr3 = koEventsCrises3 as Record<string, EventOverlayRec>;
  const ch3 = koEventsChains3 as Record<string, EventOverlayRec>;
  const e2a = koEventsEvents2a as Record<string, EventOverlayRec>;
  const e2b = koEventsEvents2b as Record<string, EventOverlayRec>;
  const e2c = koEventsEvents2c as Record<string, EventOverlayRec>;
  const e2d = koEventsEvents2d as Record<string, EventOverlayRec>;
  const e3a = koEventsEvents3a as Record<string, EventOverlayRec>;
  const e3b = koEventsEvents3b as Record<string, EventOverlayRec>;
  const e3c = koEventsEvents3c as Record<string, EventOverlayRec>;
  const e3d = koEventsEvents3d as Record<string, EventOverlayRec>;
  const e3e = koEventsEvents3e as Record<string, EventOverlayRec>;
  const e3f = koEventsEvents3f as Record<string, EventOverlayRec>;
  const e3g = koEventsEvents3g as Record<string, EventOverlayRec>;
  const e3h = koEventsEvents3h as Record<string, EventOverlayRec>;
  const e3i = koEventsEvents3i as Record<string, EventOverlayRec>;
  const chunks = { ...lib, ...p10, ...cr2, ...ch2, ...cr3, ...ch3, ...e2a, ...e2b, ...e2c, ...e2d, ...e3a, ...e3b, ...e3c, ...e3d, ...e3e, ...e3f, ...e3g, ...e3h, ...e3i };
  const crises2Ids = Object.keys(deEventsCrises2);
  const chains2Ids = Object.keys(deEventsChains2);
  const crises3Ids = Object.keys(deEventsCrises3);
  const chains3Ids = Object.keys(deEventsChains3);
  const events2aIds = Object.keys(deEventsEvents2a);
  const events2bIds = Object.keys(deEventsEvents2b);
  const events2cIds = Object.keys(deEventsEvents2c);
  const events2dIds = Object.keys(deEventsEvents2d);
  const events3aIds = Object.keys(deEventsEvents3a);
  const events3bIds = Object.keys(deEventsEvents3b);
  const events3cIds = Object.keys(deEventsEvents3c);
  const events3dIds = Object.keys(deEventsEvents3d);
  const events3eIds = Object.keys(deEventsEvents3e);
  const events3fIds = Object.keys(deEventsEvents3f);
  const events3gIds = Object.keys(deEventsEvents3g);
  const events3hIds = Object.keys(deEventsEvents3h);
  const events3iIds = Object.keys(deEventsEvents3i);
  const coveredIds = [...libraryIds, ...presidencyIds, ...events10Ids, ...crises2Ids, ...chains2Ids, ...crises3Ids, ...chains3Ids, ...events2aIds, ...events2bIds, ...events2cIds, ...events2dIds, ...events3aIds, ...events3bIds, ...events3cIds, ...events3dIds, ...events3eIds, ...events3fIds, ...events3gIds, ...events3hIds, ...events3iIds];
  const eventTokens = (s: string) => [...s.matchAll(/\{\{[^{}]*\}\}|\{[^{}]*\}/g)].map((m) => m[0]).sort().join('|');
  const hasKorean = (s: string) => /[\uac00-\ud7af]/.test(s);

  it('chunk files hold exactly the 89 library, 25 presidency and Build 10, 66 crises2, 47 chains2, 69 crises3, 72 chains3, 66 events2a, 108 events2b, 61 events2c, 68 events2d, 113 events3a, 80 events3b, 66 events3c, 65 events3d, 70 events3e, 69 events3f, 70 events3g, 67 events3h and 114 events3i events, matching the German chunk ids and order (1,385 in total, 100%)', () => {
    expect(libraryIds.length).toBe(89);
    expect(presidencyIds).toEqual(['pv-day-one', 'pv-100-days', 'pv-sotu']);
    expect(events10Ids.length).toBe(22);
    expect(Object.keys(lib)).toEqual(Object.keys(deEventsLibrary));
    expect(Object.keys(p10)).toEqual(Object.keys(deEventsPresidencyAnd10));
    expect(Object.keys(lib)).toEqual(Object.keys(jaEventsLibrary));
    expect(Object.keys(p10)).toEqual(Object.keys(jaEventsPresidencyAnd10));
    expect(Object.keys(lib).sort()).toEqual([...libraryIds].sort());
    expect(Object.keys(p10).sort()).toEqual([...presidencyIds, ...events10Ids].sort());
    expect(Object.keys(lib).length).toBe(89);
    expect(Object.keys(p10).length).toBe(25);
    expect(crises2Ids.length).toBe(66);
    expect(chains2Ids.length).toBe(47);
    expect(Object.keys(cr2)).toEqual(crises2Ids);
    expect(Object.keys(ch2)).toEqual(chains2Ids);
    expect(Object.keys(cr2)).toEqual(Object.keys(jaEventsCrises2));
    expect(Object.keys(ch2)).toEqual(Object.keys(jaEventsChains2));
    expect(Object.keys(cr2).length).toBe(66);
    expect(Object.keys(ch2).length).toBe(47);
    expect(crises3Ids.length).toBe(69);
    expect(chains3Ids.length).toBe(72);
    expect(Object.keys(cr3)).toEqual(crises3Ids);
    expect(Object.keys(ch3)).toEqual(chains3Ids);
    expect(Object.keys(cr3)).toEqual(Object.keys(jaEventsCrises3));
    expect(Object.keys(ch3)).toEqual(Object.keys(jaEventsChains3));
    expect(Object.keys(cr3).length).toBe(69);
    expect(Object.keys(ch3).length).toBe(72);
    expect(events2aIds.length).toBe(66);
    expect(events2bIds.length).toBe(108);
    expect(Object.keys(e2a)).toEqual(events2aIds);
    expect(Object.keys(e2b)).toEqual(events2bIds);
    expect(Object.keys(e2a)).toEqual(Object.keys(jaEventsEvents2a));
    expect(Object.keys(e2b)).toEqual(Object.keys(jaEventsEvents2b));
    expect(Object.keys(e2a).length).toBe(66);
    expect(Object.keys(e2b).length).toBe(108);
    expect(events2cIds.length).toBe(61);
    expect(events2dIds.length).toBe(68);
    expect(Object.keys(e2c)).toEqual(events2cIds);
    expect(Object.keys(e2d)).toEqual(events2dIds);
    expect(Object.keys(e2c)).toEqual(Object.keys(jaEventsEvents2c));
    expect(Object.keys(e2d)).toEqual(Object.keys(jaEventsEvents2d));
    expect(Object.keys(e2c).length).toBe(61);
    expect(Object.keys(e2d).length).toBe(68);
    expect(events3aIds.length).toBe(113);
    expect(events3bIds.length).toBe(80);
    expect(Object.keys(e3a)).toEqual(events3aIds);
    expect(Object.keys(e3b)).toEqual(events3bIds);
    expect(Object.keys(e3a)).toEqual(Object.keys(jaEventsEvents3a));
    expect(Object.keys(e3b)).toEqual(Object.keys(jaEventsEvents3b));
    expect(Object.keys(e3a).length).toBe(113);
    expect(Object.keys(e3b).length).toBe(80);
    expect(events3cIds.length).toBe(66);
    expect(events3dIds.length).toBe(65);
    expect(Object.keys(e3c)).toEqual(events3cIds);
    expect(Object.keys(e3d)).toEqual(events3dIds);
    expect(Object.keys(e3c)).toEqual(Object.keys(jaEventsEvents3c));
    expect(Object.keys(e3d)).toEqual(Object.keys(jaEventsEvents3d));
    expect(Object.keys(e3c).length).toBe(66);
    expect(Object.keys(e3d).length).toBe(65);
    expect(events3eIds.length).toBe(70);
    expect(events3fIds.length).toBe(69);
    expect(Object.keys(e3e)).toEqual(events3eIds);
    expect(Object.keys(e3f)).toEqual(events3fIds);
    expect(Object.keys(e3e)).toEqual(Object.keys(jaEventsEvents3e));
    expect(Object.keys(e3f)).toEqual(Object.keys(jaEventsEvents3f));
    expect(Object.keys(e3e).length).toBe(70);
    expect(Object.keys(e3f).length).toBe(69);
    expect(events3gIds.length).toBe(70);
    expect(events3hIds.length).toBe(67);
    expect(Object.keys(e3g)).toEqual(events3gIds);
    expect(Object.keys(e3h)).toEqual(events3hIds);
    expect(Object.keys(e3g)).toEqual(Object.keys(jaEventsEvents3g));
    expect(Object.keys(e3h)).toEqual(Object.keys(jaEventsEvents3h));
    expect(Object.keys(e3g).length).toBe(70);
    expect(Object.keys(e3h).length).toBe(67);
    expect(events3iIds.length).toBe(114);
    expect(Object.keys(e3i)).toEqual(events3iIds);
    expect(Object.keys(e3i)).toEqual(Object.keys(jaEventsEvents3i));
    expect(Object.keys(e3i).length).toBe(114);
    expect(new Set(coveredIds).size).toBe(coveredIds.length);
    expect(coveredIds.length).toBe(1385);
    expect([...coveredIds].sort()).toEqual(db.list.map((e) => e.id).sort());
    expect(db.list.length).toBe(1385);
    expect(eventOverlayIds('ko').sort()).toEqual([...coveredIds].sort());
    expect(eventOverlayIds('ko').length).toBe(1385);
    expect(eventOverlayIds('en')).toEqual([]);
  });

  it('every translated event resolves via localizeEvent with non-empty Korean title, body and option texts differing from English', () => {
    const bad: string[] = [];
    for (const id of coveredIds) {
      const ev = db.events[id];
      const o = chunks[id];
      if (!ev || !o) { bad.push(id + '.missing'); continue; }
      const before = JSON.stringify(ev);
      const ko = localizeEvent(ev, 'ko');
      if (!ko.title.trim() || ko.title !== o.title || ko.title === ev.title || !hasKorean(ko.title)) bad.push(id + '.title');
      if (!ko.body.trim() || ko.body !== o.body || ko.body === ev.body || !hasKorean(ko.body)) bad.push(id + '.body');
      if (!Array.isArray(o.options) || o.options.length !== ev.options.length || ko.options.length !== ev.options.length) { bad.push(id + '.option-count'); continue; }
      ev.options.forEach((opt, i) => {
        const t = o.options![i];
        if (!ko.options[i].label.trim() || ko.options[i].label !== t.label || ko.options[i].label === opt.label || !hasKorean(ko.options[i].label)) bad.push(id + '.o' + i + '.label');
        if (!ko.options[i].explain.trim() || ko.options[i].explain !== t.explain || ko.options[i].explain === opt.explain || !hasKorean(ko.options[i].explain)) bad.push(id + '.o' + i + '.explain');
        if (Object.keys(t).sort().join(',') !== 'explain,label') bad.push(id + '.o' + i + '.keys');
      });
      if (Object.keys(o).sort().join(',') !== 'body,options,title') bad.push(id + '.keys');
      if (ko.id !== ev.id || ko.source !== ev.source || ko.category !== ev.category) bad.push(id + '.logic');
      if (JSON.stringify(ko.options.map((x) => x.effects)) !== JSON.stringify(ev.options.map((x) => x.effects))) bad.push(id + '.effects');
      if (JSON.stringify(ev) !== before) bad.push(id + '.mutated');
      const en = localizeEvent(ev, 'en');
      if (en.title !== ev.title || en.body !== ev.body) bad.push(id + '.en-changed');
      const de = localizeEvent(ev, 'de');
      if (!de.title.trim() || de.title === ev.title) bad.push(id + '.de-changed');
      const ja = localizeEvent(ev, 'ja');
      if (!ja.title.trim() || ja.title === ev.title) bad.push(id + '.ja-changed');
    }
    expect(bad).toEqual([]);
  });

  it('keeps every placeholder token identical, including the presidency set pieces', () => {
    const bad: string[] = [];
    for (const id of coveredIds) {
      const ev = db.events[id];
      const ko = localizeEvent(ev, 'ko');
      if (eventTokens(ev.title) !== eventTokens(ko.title)) bad.push(id + '.title');
      if (eventTokens(ev.body) !== eventTokens(ko.body)) bad.push(id + '.body');
      ev.options.forEach((opt, i) => {
        if (eventTokens(opt.label) !== eventTokens(ko.options[i].label)) bad.push(id + '.o' + i + '.label');
        if (eventTokens(opt.explain) !== eventTokens(ko.options[i].explain)) bad.push(id + '.o' + i + '.explain');
      });
    }
    expect(bad).toEqual([]);
    expect(eventTokens(localizeEvent(db.events['pv-day-one'], 'ko').body)).toBe('{ADDRESS}|{LAST}');
    expect(eventTokens(localizeEvent(db.events['pv-day-one'], 'ko').options[2].label)).toBe('{STATE}');
    expect(eventTokens(localizeEvent(db.events['pv-100-days'], 'ko').body)).toBe('{LAST}');
    expect(eventTokens(localizeEvent(db.events['pv-sotu'], 'ko').body)).toBe('{ADDRESS}');
  });

  it('has zero prohibited or faith wording in the Korean events', () => {
    const text = JSON.stringify([koEventsLibrary, koEventsPresidencyAnd10, koEventsCrises2, koEventsChains2, koEventsCrises3, koEventsChains3, koEventsEvents2a, koEventsEvents2b, koEventsEvents2c, koEventsEvents2d, koEventsEvents3a, koEventsEvents3b, koEventsEvents3c, koEventsEvents3d, koEventsEvents3e, koEventsEvents3f, koEventsEvents3g, koEventsEvents3h, koEventsEvents3i]);
    expect(text).not.toMatch(AI_WORDS);
    expect(text).not.toMatch(/\bAI\b/);
    expect(text).not.toMatch(/인공지능|챗봇|チャットボット|artificial intelligence|chatbot/i);
    expect(text).not.toMatch(FAITH);
    expect(text).not.toMatch(/modern life/i);
  });

  it('covers all 1,385 events with 100% Korean text and zero fallback to English, completing German, Japanese and Korean', () => {
    expect(db.list.length).toBe(1385);
    expect(coveredIds.length).toBe(1385);
    expect(eventOverlayIds('ko').length).toBe(1385);
    expect(eventOverlayIds('de').length).toBe(1385);
    expect(eventOverlayIds('ja').length).toBe(1385);
    const covered = new Set(coveredIds);
    const rest = db.list.filter((e) => !covered.has(e.id));
    expect(rest.map((e) => e.id)).toEqual([]);
    expect(events3iIds).toEqual(pipeIds(EV3I));
    const bad: string[] = [];
    for (const ev of db.list) {
      const ko = localizeEvent(ev, 'ko');
      if (!ko.title.trim() || ko.title === ev.title || !hasKorean(ko.title) || !ko.body.trim() || ko.body === ev.body || !hasKorean(ko.body)) bad.push(ev.id);
      if (ko.options.length !== ev.options.length) bad.push(ev.id + '.option-count');
      if (ko.options.some((o, i) => !o.label.trim() || !o.explain.trim() || o.label === ev.options[i].label || o.explain === ev.options[i].explain || !hasKorean(o.label) || !hasKorean(o.explain))) bad.push(ev.id + '.options');
      for (const L of ['de', 'ja'] as const) {
        const loc = localizeEvent(ev, L);
        if (!loc.title.trim() || loc.title === ev.title || !loc.body.trim() || loc.body === ev.body) bad.push(ev.id + '.' + L);
      }
    }
    expect(bad).toEqual([]);
  });
});
