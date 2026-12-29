import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import * as D from '../src/engine/debateNight';
import { debateDictionary, nt } from '../src/i18n/debateNight';
import type { Locale } from '../src/i18n';
import { parseDeepLink } from '../src/ui/growth';

const e = D.DEBATE_EVENTS[0];
const start = Date.parse(e.startUtc);
const end = Date.parse(e.endUtc);
const locales: Locale[] = ['en', 'de', 'ja', 'ko'];

function finish(s: D.DebateSave, now: number, best = true): D.DebateSave {
  let next = D.startDebate(s, e, now);
  for (const c of e.crises) {
    const points = c.options.map((o) => o.points);
    const target = best ? Math.max(...points) : Math.min(...points);
    next = D.chooseDebate(next, e, points.indexOf(target), now);
  }
  return next;
}

describe('Debate Night events', () => {
  it('unlocks at the UTC start and closes at the UTC end', () => {
    for (const event of D.DEBATE_EVENTS) {
      const a = Date.parse(event.startUtc), b = Date.parse(event.endUtc);
      expect(event.startUtc).toMatch(/Z$/);
      expect(D.debateStatus(event, a - 1)).toBe('upcoming');
      expect(D.debateStatus(event, a)).toBe('live');
      expect(D.debateStatus(event, b - 1)).toBe('live');
      expect(D.debateStatus(event, b)).toBe('ended');
      expect(() => D.startDebate(D.emptyDebateSave(), event, a - 1)).toThrow();
      expect(() => D.startDebate(D.emptyDebateSave(), event, b)).toThrow();
    }
    expect(e.id).toBe('state-of-the-union-2027');
  });

  it('shows one banner only within three days or while live', () => {
    expect(D.bannerEvent(start - D.BANNER_LEAD_MS - 1)).toBeNull();
    expect(D.bannerEvent(start - D.BANNER_LEAD_MS)?.id).toBe(e.id);
    expect(D.bannerEvent(start)?.id).toBe(e.id);
    expect(D.bannerEvent(end - 1)?.id).toBe(e.id);
    expect(D.bannerEvent(end)).toBeNull();
    expect(D.countdown(e, start - 90000000)).toEqual({ d: 1, h: 1, m: 0 });
    expect(D.countdown(e, end)).toEqual({ d: 0, h: 0, m: 0 });
  });

  it('rejects invalid dates, duplicate ids and overlapping events', () => {
    expect(() => D.validateDebateEvents([{ ...e, startUtc: '2027-02-02T00:00:00' }])).toThrow();
    expect(() => D.validateDebateEvents([{ ...e, startUtc: '2027-02-30T00:00:00Z' }])).toThrow();
    expect(() => D.validateDebateEvents([{ ...e, endUtc: e.startUtc }])).toThrow();
    expect(() => D.validateDebateEvents([e, e])).toThrow();
    expect(() => D.validateDebateEvents([e, { ...e, id: 'another' }])).toThrow();
    expect(D.validateDebateEvents([...D.DEBATE_EVENTS])).toHaveLength(D.DEBATE_EVENTS.length);
  });

  it('scores free crisis sets and keeps the best daily score', async () => {
    let s = finish(D.emptyDebateSave(), start, false);
    const key = D.debateRunKey(e.id, D.debateDay(start));
    expect(D.canReportDebate(s, start)?.id).toBe(e.id);
    s = finish(s, start, true);
    expect(s.best[key]).toBe(100);
    s = finish(s, start, false);
    expect(s.best[key]).toBe(100);
    expect(D.runScore(e, s.pending!)).toBe(100);
    const data = new Map<string, string>();
    const store = { getItem: async (k: string) => data.get(k) ?? null, setItem: async (k: string, v: string) => { data.set(k, v); }, removeItem: async (k: string) => { data.delete(k); } };
    expect(await D.loadDebate(store)).toEqual(D.emptyDebateSave());
    await store.setItem(D.DEBATE_NIGHT_KEY, JSON.stringify(s));
    expect(await D.loadDebate(store)).toEqual(s);
  });

  it('resets at midnight UTC and never reports expired scores', () => {
    const s = finish(D.emptyDebateSave(), start);
    const tomorrow = start + 86400000;
    expect(D.canReportDebate(s, tomorrow - 1)).not.toBeNull();
    expect(D.canReportDebate(s, tomorrow)).toBeNull();
    expect(D.canReportDebate(s, end)).toBeNull();
    const lower = finish(s, tomorrow, false);
    const key = D.debateRunKey(e.id, D.debateDay(tomorrow));
    expect(lower.best[key]).toBeLessThan(100);
    expect(D.canReportDebate(lower, tomorrow)?.id).toBe(e.id);
    const running = D.startDebate(D.emptyDebateSave(), e, end - 1000);
    expect(() => D.chooseDebate(running, e, 0, end)).toThrow();
    expect(() => D.chooseDebate(s, e, 0, start)).toThrow();
    expect(() => D.chooseDebate(D.startDebate(D.emptyDebateSave(), e, start), e, 99, start)).toThrow();
  });

  it('opens events through both registered custom schemes', () => {
    const app = JSON.parse(readFileSync('app.json', 'utf8')).expo;
    expect(app.scheme).toEqual(['com.modernlifestudio.presidentsim', 'presidentsim']);
    for (const event of D.DEBATE_EVENTS) {
      expect(D.parseDebateLink(D.debateLink(event.id))).toEqual({ id: event.id });
      expect(D.parseDebateLink('com.modernlifestudio.presidentsim://event/' + event.id)).toEqual({ id: event.id });
    }
    expect(D.parseDebateLink('presidentsim:///event/' + e.id + '/?source=appstore')).toEqual({ id: e.id });
    expect(D.parseDebateLink('presidentsim://event')).toEqual({ id: '' });
    expect(D.parseDebateLink('presidentsim://event/a/b')).toEqual({ id: '' });
    expect(D.parseDebateLink('presidentsim://event/%ZZ')).toEqual({ id: '' });
    expect(D.parseDebateLink('https://example.com/event/' + e.id)).toBeNull();
    expect(D.parseDebateLink('other://event/' + e.id)).toBeNull();
    expect(D.parseDebateLink(null)).toBeNull();
    expect(parseDeepLink('com.modernlifestudio.presidentsim://desk')).toEqual({ route: 'desk' });
    const source = readFileSync('App.tsx', 'utf8');
    expect(source).toContain('parseDebateLink(url)');
    expect(source.split('{limitedEventBanner}').length - 1).toBe(3);
  });

  it('provides matching neutral content in every language without a purchase', () => {
    const en = debateDictionary('en');
    for (const locale of locales) {
      const dict = debateDictionary(locale);
      expect(Object.keys(dict).sort()).toEqual(Object.keys(en).sort());
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim().length, locale + ':' + key).toBeGreaterThan(0);
        expect(value.match(/{{\s*\w+\s*}}/g)?.sort() ?? []).toEqual(en[key].match(/{{\s*\w+\s*}}/g)?.sort() ?? []);
        expect(value).not.toMatch(/\bAI\b|Trump|Biden|Harris|Obama|Catholic|Modern Life|https?:/i);
      }
      for (const event of D.DEBATE_EVENTS) {
        for (const key of [event.titleKey, event.introKey, ...event.crises.flatMap((c) => [c.id + '.t', c.id + '.b', ...c.options.map((o) => o.key)])]) {
          expect(dict[key], locale + ':' + key).toBeTruthy();
        }
        expect(locale === 'en' || dict[event.titleKey] !== en[event.titleKey]).toBe(true);
      }
    }
    expect(nt('result', { n: 80 }, 'en')).toContain('80');
    const screen = readFileSync('src/ui/screens/debateNight.tsx', 'utf8');
    expect(screen).not.toMatch(/entitlements|fullUnlock|paywall|fetch\(/);
    expect(new Set(D.DEBATE_EVENTS.map((x) => x.leaderboardId))).toEqual(new Set([D.DEBATE_NIGHT_LEADERBOARD_ID]));
  });
});
