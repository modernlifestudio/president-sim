import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine';
import { readFileSync as rf } from 'node:fs';
const gcSrc = rf('src/ui/gameCenter.ts', 'utf8');
const GAME_CENTER_ACHIEVEMENTS = [...gcSrc.matchAll(/id: '(presidentsim_[a-z0-9_]+)',\s*title: '[^']*',\s*points: (\d+)/g)].map((m) => ({ id: m[1], points: Number(m[2]) }));
const GAME_CENTER_LEADERBOARD_ID = /GAME_CENTER_LEADERBOARD_ID = '([^']+)'/.exec(gcSrc)![1];
import { localizedReminderText, localizedLegacyShareCard, localizedPromptCopy, localizedPromptValue } from '../src/i18n/surfaces';
import type { Locale } from '../src/i18n/index';

const DIR = 'appstore/localisations';
const LOCALES = ['ja', 'de-DE', 'ko'] as const;
const readJson = <T,>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;

interface Metadata { locale: string; name: string; subtitle: string; keywords: string; promotional_text: string; description: string; whats_new: string; [k: string]: unknown }
interface Iap { product_id: string; type: string; display_name: string; description: string }
interface GameCenter {
  locale: string;
  achievements: { id: string; points: number; title: string; beforeEarnedDescription: string; afterEarnedDescription: string }[];
  leaderboard: { id: string; name: string; scoreFormat: string; scoreFormatSuffix: string };
}

const enMeta = readJson<Metadata>('appstore/metadata.json');
const enIap = readJson<Iap[]>('appstore/iap-specs.json');
const meta = Object.fromEntries(LOCALES.map((l) => [l, readJson<Metadata>(join(DIR, 'metadata.' + l + '.json'))])) as Record<(typeof LOCALES)[number], Metadata>;
const iap = Object.fromEntries(LOCALES.map((l) => [l, readJson<Iap[]>(join(DIR, 'iap-specs.' + l + '.json'))])) as Record<(typeof LOCALES)[number], Iap[]>;
const gc = Object.fromEntries(LOCALES.map((l) => [l, readJson<GameCenter>(join(DIR, 'game-center.' + l + '.json'))])) as Record<(typeof LOCALES)[number], GameCenter>;

const AI_WORDS = /\bAI\b|\bKI\b|artificial intelligence|künstliche intelligenz|kuenstliche intelligenz|chatbot|人工知能|チャットボット|인공지능|챗봇|\bA\.I\.|generative/i;
const FAITH = /catholic|prayer life|pontifex|gospel|housekeeping|modern life(?!studio)|bibel|bible|聖書|성경|教会|교회|kirche/i;
const JP_CN = /[\u3040-\u30ff\u31f0-\u31ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

describe('Phase 4 store localisations: files', () => {
  it('has exactly the nine ja, de-DE and ko files', () => {
    const files = readdirSync(DIR).sort();
    const expected = LOCALES.flatMap((l) => ['metadata.' + l + '.json', 'iap-specs.' + l + '.json', 'game-center.' + l + '.json']).sort();
    expect(files).toEqual(expected);
  });

  it.each(LOCALES)('%s metadata matches the English metadata.json structure and locale', (l) => {
    expect(Object.keys(meta[l]).filter((k) => k !== 'keywords_note').sort()).toEqual(Object.keys(enMeta).sort());
    expect(meta[l].locale).toBe(l);
    for (const k of ['primary_category', 'secondary_category', 'support_url', 'marketing_url', 'privacy_policy_url', 'copyright']) expect(meta[l][k], k).toBe(enMeta[k]);
  });
});

describe('Phase 4 store localisations: App Store Connect limits', () => {
  it.each(LOCALES)('%s name, subtitle, keywords, promotional text, description and what\'s new are within limits', (l) => {
    const m = meta[l];
    expect(m.name.length, 'name').toBeLessThanOrEqual(30);
    expect(m.name).toContain('President Sim');
    expect(m.subtitle.length, 'subtitle').toBeLessThanOrEqual(30);
    expect(m.keywords.length, 'keywords').toBeLessThanOrEqual(100);
    expect(m.keywords).not.toMatch(/,\s|\s,/);
    expect(m.keywords.split(',').every((k) => k.length > 0)).toBe(true);
    expect(new Set(m.keywords.split(',')).size).toBe(m.keywords.split(',').length);
    expect(m.promotional_text.length, 'promotional_text').toBeLessThanOrEqual(170);
    expect(m.description.length, 'description').toBeLessThanOrEqual(4000);
    expect(m.whats_new.length, 'whats_new').toBeLessThanOrEqual(4000);
    for (const k of ['name', 'subtitle', 'keywords', 'promotional_text', 'description', 'whats_new'] as const) {
      expect(m[k].trim().length, k).toBeGreaterThan(0);
      if (k !== 'name') expect(m[k], k + ' differs from English').not.toBe(enMeta[k]);
    }
  });

  it.each(LOCALES)('%s what\'s new mentions the 170-scenario library', (l) => {
    expect(meta[l].whats_new).toMatch(/170/);
  });

  it.each(LOCALES)('%s IAP display names are ≤ 30 and descriptions are ≤ 45', (l) => {
    for (const p of iap[l]) {
      expect(p.display_name.trim().length, p.product_id).toBeGreaterThan(0);
      expect(p.display_name.length, p.product_id + ' display_name').toBeLessThanOrEqual(30);
      expect(p.description.trim().length, p.product_id).toBeGreaterThan(0);
      expect(p.description.length, p.product_id + ' description').toBeLessThanOrEqual(45);
    }
  });

  it.each(LOCALES)('%s Game Center titles and descriptions are within limits', (l) => {
    for (const a of gc[l].achievements) {
      expect(a.title.trim().length).toBeGreaterThan(0);
      expect(a.title.length, a.id + ' title').toBeLessThanOrEqual(30);
      expect(a.beforeEarnedDescription.trim().length).toBeGreaterThan(0);
      expect(a.beforeEarnedDescription.length, a.id + ' before').toBeLessThanOrEqual(200);
      expect(a.afterEarnedDescription.trim().length).toBeGreaterThan(0);
      expect(a.afterEarnedDescription.length, a.id + ' after').toBeLessThanOrEqual(200);
    }
    expect(gc[l].leaderboard.name.trim().length).toBeGreaterThan(0);
    expect(gc[l].leaderboard.name.length).toBeLessThanOrEqual(30);
    expect(gc[l].leaderboard.scoreFormat).toBe('Integer');
  });
});

describe('Phase 4 store localisations: identifiers', () => {
  it.each(LOCALES)('%s lists all 5 non-consumable IAP product IDs from appstore/iap-specs.json', (l) => {
    expect(enIap.length).toBe(5);
    expect(iap[l].map((p) => p.product_id)).toEqual(enIap.map((p) => p.product_id));
    for (const p of iap[l]) expect(p.type).toBe('Non-Consumable');
  });

  it.each(LOCALES)('%s lists all 7 Game Center achievement IDs and the leaderboard ID from src/ui/gameCenter.ts', (l) => {
    expect(GAME_CENTER_ACHIEVEMENTS.length).toBe(7);
    expect(gc[l].achievements.map((a) => a.id)).toEqual(GAME_CENTER_ACHIEVEMENTS.map((a) => a.id));
    expect(gc[l].achievements.map((a) => a.points)).toEqual(GAME_CENTER_ACHIEVEMENTS.map((a) => a.points));
    expect(gc[l].leaderboard.id).toBe(GAME_CENTER_LEADERBOARD_ID);
    expect(gc[l].locale).toBe(l);
  });
});

describe('Phase 4 store localisations: wording, branding and script', () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
  it('zero forbidden AI wording in any Phase 4 localisation file', () => {
    for (const f of files) expect(readFileSync(join(DIR, f), 'utf8'), f).not.toMatch(AI_WORDS);
  });
  it('strictly standalone: no Modern Life faith branding in any Phase 4 localisation file', () => {
    for (const f of files) {
      const text = readFileSync(join(DIR, f), 'utf8').replace(/com\.modernlifestudio\./g, '').replace(/Modern Life Studio/g, '');
      expect(text, f).not.toMatch(FAITH);
    }
  });
  it('Korean files contain no Japanese kana or Chinese characters', () => {
    for (const f of files.filter((x) => x.includes('.ko.'))) expect(readFileSync(join(DIR, f), 'utf8'), f).not.toMatch(JP_CN);
  });
  it('Japanese and German files are written in their own scripts', () => {
    expect(meta.ja.description).toMatch(/[\u3040-\u30ff]/);
    expect(meta['de-DE'].description).toMatch(/[äöüß]/);
    expect(meta.ko.description).toMatch(/[\uac00-\ud7af]/);
  });
});

describe('Phase 4 config: app.json locales', () => {
  const app = readJson<{ expo: { ios: { infoPlist: { CFBundleLocalizations?: string[] } }; locales?: Record<string, string> } }>('app.json');
  it('CFBundleLocalizations includes en, de, ja and ko', () => {
    const list = app.expo.ios.infoPlist.CFBundleLocalizations ?? [];
    for (const l of ['en', 'de', 'ja', 'ko']) expect(list).toContain(l);
  });
  it('expo.locales maps en, de, ja and ko to native locale files that exist', () => {
    for (const l of ['en', 'de', 'ja', 'ko']) {
      const p = app.expo.locales?.[l];
      expect(p, l).toBe('./locales/' + l + '.json');
      expect(readJson<{ ios: { CFBundleDisplayName: string } }>(p!.replace('./', '')).ios.CFBundleDisplayName).toBe('President Sim');
    }
  });
});

describe('Phase 4 checklist: reminders, share card and paywall prompt are localised', () => {
  const pres = () => E.newGame({ scenario: 'president', mode: 'sandbox', seed: 7, party: 'D', difficulty: 'standard' });
  const translated: Locale[] = ['de', 'ja', 'ko'];

  it('English output stays identical to the engine master copy', () => {
    const g = pres();
    expect(localizedReminderText(null, 'en')).toEqual(E.reminderText(null));
    expect(localizedReminderText(g, 'en')).toEqual(E.reminderText(g));
    expect(localizedLegacyShareCard(g, 'en')).toEqual(E.legacyShareCard(g));
    for (const m of E.MILESTONE_ORDER) expect(localizedPromptCopy(m, g, 'en')).toEqual(E.promptCopy(m, g));
    expect(localizedPromptValue('en')).toEqual(E.PROMPT_VALUE);
  });

  it.each(translated)('%s reminders are translated for every reminder branch and never pitch a purchase', (loc) => {
    const variants: (E.GameState | null)[] = [null];
    const base = pres();
    variants.push(base);
    const inbox = pres(); inbox.inbox = [{ id: 'x' } as unknown as E.GameState['inbox'][number]]; variants.push(inbox);
    const shutdown = pres(); E.b3(shutdown).fiscal.shutdownActive = true; variants.push(shutdown);
    for (const g of variants) {
      const got = localizedReminderText(g, loc);
      const src = E.reminderText(g);
      expect(got.title.length).toBeGreaterThan(0);
      expect(got.body.length).toBeGreaterThan(0);
      expect(got.title).not.toBe(src.title);
      expect(got.title + got.body).not.toMatch(/unlock|buy|purchase|full game|\$|£/i);
    }
  });

  it.each(translated)('%s legacy share card is translated and keeps the #PresidentSim tag', (loc) => {
    const g = pres();
    const card = localizedLegacyShareCard(g, loc);
    expect(card.text).toContain('#PresidentSim');
    expect(card.text).not.toBe(E.legacyShareCard(g).text);
    expect(card.text).not.toMatch(/Approval|Laws signed|years in the Oval Office/);
    expect(card.grade).toBe(E.legacyShareCard(g).grade);
  });

  it.each(translated)('%s Full Game value prompt copy is translated for every milestone', (loc) => {
    const g = pres();
    for (const m of E.MILESTONE_ORDER) {
      const c = localizedPromptCopy(m, g, loc);
      const src = E.promptCopy(m, g);
      expect(c.title).not.toBe(src.title);
      expect(c.body).not.toBe(src.body);
      expect(c.kicker.length).toBeGreaterThan(0);
    }
    expect(localizedPromptValue(loc)).toHaveLength(3);
    for (const v of localizedPromptValue(loc)) expect(E.PROMPT_VALUE).not.toContain(v);
  });

  it('UI call sites use the localised reminder, share card and prompt helpers', () => {
    const app = readFileSync('App.tsx', 'utf8');
    expect(app).not.toContain('E.reminderText(');
    expect(app).not.toContain('E.legacyShareCard(');
    expect(app.match(/localizedReminderText\(gRef\.current\)/g)?.length).toBe(3);
    const meta = readFileSync('src/ui/screens/meta.tsx', 'utf8');
    expect(meta).toContain('localizedPromptCopy(p.milestone, p.g)');
    expect(meta).toContain('localizedPromptValue()');
  });

  it('paywall and scenario prices prefer the StoreKit localised price', () => {
    for (const f of ['App.tsx', 'src/ui/screens/meta.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/£1\.99|\$1\.99|\$3\.99/);
    }
  });
});
