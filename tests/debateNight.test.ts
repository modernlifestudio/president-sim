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
    // Windows start at 00:00 Eastern Time, so the next midnight UTC is the daily reset.
    const midnight = Date.parse(D.debateDay(start) + 'T00:00:00Z');
    const tomorrow = midnight + 86400000;
    expect(tomorrow).toBeLessThan(end);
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
      const link = D.debateLink(event.id);
      expect(link.startsWith('com.modernlifestudio.presidentsim://event/')).toBe(true);
      const parsed = D.parseDebateLink(link);
      expect(parsed).not.toBeNull();
      expect(D.resolveDebateLink(parsed!, Date.parse(event.startUtc))).toBe(event.id);
      // Older links that carry the content id keep working on both schemes.
      for (const scheme of ['presidentsim', 'com.modernlifestudio.presidentsim']) {
        const legacy = D.parseDebateLink(scheme + '://event/' + event.id);
        expect(legacy).toEqual({ id: event.id });
        expect(D.resolveDebateLink(legacy!, start)).toBe(event.id);
      }
    }
    expect(D.debateLink(e.id)).toBe('com.modernlifestudio.presidentsim://event/state-of-the-union');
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
    expect(source).toContain('resolveDebateLink(');
    expect(source.split('{limitedEventBanner}').length - 1).toBe(3);
  });

  it('routes the in-app event links to the right event and falls back to the Debate Night hub', () => {
    const debates = D.DEBATE_EVENTS.filter((x) => x.kind !== 'state-of-the-union');
    expect(debates.length).toBeGreaterThan(0);
    for (const d of debates) {
      expect(D.debateLink(d.id)).toBe('com.modernlifestudio.presidentsim://event/debate-' + d.eventDay);
      for (const scheme of ['presidentsim', 'com.modernlifestudio.presidentsim']) {
        const parsed = D.parseDebateLink(scheme + '://event/debate-' + d.eventDay);
        expect(D.resolveDebateLink(parsed!, Date.parse(d.startUtc))).toBe(d.id);
      }
    }
    // State of the Union: the current set, on both schemes, including a trailing slash and query.
    expect(D.resolveDebateLink(D.parseDebateLink('presidentsim://event/state-of-the-union')!, start)).toBe(e.id);
    expect(D.resolveDebateLink(D.parseDebateLink('com.modernlifestudio.presidentsim:///event/State-Of-The-Union/?src=event')!, start)).toBe(e.id);
    // No match: the Debate Night hub.
    for (const url of [
      'com.modernlifestudio.presidentsim://event/debate-2030-01-01',
      'presidentsim://event/debate-2028-02-30'.replace('02-30', '13-01'),
      'com.modernlifestudio.presidentsim://event/debate-tomorrow',
      'presidentsim://event/unknown-event',
      'presidentsim://event',
      'presidentsim://event/a/b',
    ]) {
      const parsed = D.parseDebateLink(url);
      expect(parsed, url).not.toBeNull();
      expect(D.resolveDebateLink(parsed!, start), url).toBe(D.DEBATE_HUB_ID);
    }
    expect(D.DEBATE_EVENTS.some((x) => x.id === D.DEBATE_HUB_ID)).toBe(false);
  });

  it('picks the current State of the Union set when there are several', () => {
    const mk = (id: string, startUtc: string, endUtc: string): D.DebateEvent => ({ ...e, id, startUtc, endUtc });
    const events = [
      mk('state-of-the-union-2027', '2027-02-02T05:00:00Z', '2027-02-04T05:00:00Z'),
      mk('state-of-the-union-2028', '2028-01-25T05:00:00Z', '2028-01-27T05:00:00Z'),
    ];
    const at = (iso: string) => D.resolveDebateLink('state-of-the-union', Date.parse(iso), events);
    expect(at('2026-12-01T00:00:00Z')).toBe('state-of-the-union-2027'); // next upcoming
    expect(at('2027-02-03T12:00:00Z')).toBe('state-of-the-union-2027'); // live
    expect(at('2027-06-01T00:00:00Z')).toBe('state-of-the-union-2028'); // next upcoming
    expect(at('2028-01-26T00:00:00Z')).toBe('state-of-the-union-2028'); // live
    expect(at('2029-01-01T00:00:00Z')).toBe('state-of-the-union-2028'); // most recent ended
    expect(D.resolveDebateLink('state-of-the-union', start, [])).toBe(D.DEBATE_HUB_ID);
  });

  it('drives unlock windows from the single UTC schedule config', () => {
    const config = JSON.parse(readFileSync('src/content/debateEventSchedule.json', 'utf8'));
    const content = JSON.parse(readFileSync('src/content/debateNight.json', 'utf8'));
    for (const c of content.events) {
      expect(c.startUtc).toBeUndefined();
      expect(c.endUtc).toBeUndefined();
    }
    expect(config.events.map((w: { id: string }) => w.id).sort()).toEqual(D.DEBATE_EVENTS.map((x) => x.id).sort());
    for (const w of config.events) {
      const event = D.DEBATE_EVENTS.find((x) => x.id === w.id)!;
      expect(event.startUtc).toBe(w.startUtc);
      expect(event.endUtc).toBe(w.endUtc);
      expect(event.eventDay).toBe(w.eventDay);
      expect(w.startUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      expect(w.endUtc).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    }
    // Placeholder windows follow the rule: 00:00 ET on the event day until 23:59 ET the next day.
    const eastern = (ms: number) => new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(ms)).reduce<Record<string, string>>((o, p) => ({ ...o, [p.type]: p.value }), {});
    for (const event of D.DEBATE_EVENTS.filter((x) => x.provisional)) {
      const s = eastern(Date.parse(event.startUtc));
      expect(`${s.year}-${s.month}-${s.day} ${s.hour}:${s.minute}`).toBe(event.eventDay + ' 00:00');
      const last = eastern(Date.parse(event.endUtc) - 60000);
      const nextDay = new Date(Date.parse(event.eventDay + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
      expect(`${last.year}-${last.month}-${last.day} ${last.hour}:${last.minute}`).toBe(nextDay + ' 23:59');
    }
    // A changed config value flows straight into the event.
    const changed = D.applyEventSchedule(content.events, config.events.map((w: { id: string }) => ({ ...w, startUtc: '2030-01-01T05:00:00Z', endUtc: '2030-01-03T05:00:00Z' })));
    expect(changed.every((x: { startUtc: string }) => x.startUtc === '2030-01-01T05:00:00Z')).toBe(true);
    expect(() => D.applyEventSchedule(content.events, [])).toThrow();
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
