import data from '../content/debateNight.json';
import schedule from '../content/debateEventSchedule.json';
import type { StorageAdapter } from './save';

export const DEBATE_NIGHT_LEADERBOARD_ID = 'presidentsim_debate_night_daily';
export const DEBATE_NIGHT_KEY = 'potus-debate-night-v1';
export const BANNER_LEAD_MS = 3 * 86400000;
export interface DebateOption { key: string; points: number }
export interface DebateCrisis { id: string; options: DebateOption[] }
export interface DebateEvent {
  id: string;
  kind: string;
  provisional?: boolean;
  /** Eastern Time date of the speech or debate (yyyy-mm-dd), used by event/debate-<date> links. */
  eventDay: string;
  startUtc: string;
  endUtc: string;
  leaderboardId: string;
  titleKey: string;
  introKey: string;
  crises: DebateCrisis[];
}
export type DebateStatus = 'upcoming' | 'live' | 'ended';

function utc(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) throw new Error('Event times must be UTC');
  const n = Date.parse(value);
  if (!Number.isFinite(n) || new Date(n).toISOString().replace('.000Z', 'Z') !== value) throw new Error('Invalid event time');
  return n;
}

/** All events share one recurring daily leaderboard, so their windows must not overlap. */
export function validateDebateEvents(events: DebateEvent[]): DebateEvent[] {
  const ids = new Set<string>();
  for (const e of events) {
    if (!/^[a-z0-9-]{1,80}$/.test(e.id) || ids.has(e.id)) throw new Error('Invalid or duplicate event id');
    ids.add(e.id);
    if (utc(e.startUtc) >= utc(e.endUtc)) throw new Error('Event end must follow its start');
    if (!e.leaderboardId || !e.crises.length) throw new Error('Event needs a leaderboard and crises');
    let max = 0;
    for (const c of e.crises) {
      if (!c.options.length || c.options.some((o) => !Number.isInteger(o.points) || o.points < 0)) throw new Error('Invalid crisis options');
      max += Math.max(...c.options.map((o) => o.points));
    }
    if (max !== 100) throw new Error('Each event must have a maximum score of 100');
  }
  const sorted = [...events].sort((a, b) => utc(a.startUtc) - utc(b.startUtc));
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      if (sorted[i].leaderboardId === sorted[j].leaderboardId && utc(sorted[j].startUtc) < utc(sorted[i].endUtc)) {
        throw new Error('Events sharing a daily leaderboard cannot overlap');
      }
    }
  }
  return events;
}

export interface DebateEventWindow { id: string; eventDay: string; startUtc: string; endUtc: string }

/** Applies the UTC unlock windows from the single schedule config to the event content. */
export function applyEventSchedule<T extends { id: string }>(events: T[], windows: DebateEventWindow[]): (T & DebateEventWindow)[] {
  const byId = new Map<string, DebateEventWindow>();
  for (const w of windows) {
    if (byId.has(w.id)) throw new Error('Duplicate event window');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(w.eventDay) || !Number.isFinite(Date.parse(w.eventDay + 'T00:00:00Z'))) throw new Error('Invalid event day');
    utc(w.startUtc); utc(w.endUtc);
    byId.set(w.id, w);
  }
  return events.map((e) => {
    const w = byId.get(e.id);
    if (!w) throw new Error('Missing event window for ' + e.id);
    return { ...e, eventDay: w.eventDay, startUtc: w.startUtc, endUtc: w.endUtc };
  });
}

export const DEBATE_EVENT_SCHEDULE: DebateEventWindow[] = schedule.events;
export const DEBATE_EVENTS: DebateEvent[] = validateDebateEvents(applyEventSchedule(data.events, DEBATE_EVENT_SCHEDULE));
export const debateDay = (now: number): string => new Date(now).toISOString().slice(0, 10);
export function debateStatus(e: DebateEvent, now: number): DebateStatus {
  if (now < Date.parse(e.startUtc)) return 'upcoming';
  return now < Date.parse(e.endUtc) ? 'live' : 'ended';
}
export function bannerEvent(now: number, events: DebateEvent[] = DEBATE_EVENTS): DebateEvent | null {
  const live = events.find((e) => debateStatus(e, now) === 'live');
  if (live) return live;
  return [...events].sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc))
    .find((e) => now < Date.parse(e.startUtc) && Date.parse(e.startUtc) - now <= BANNER_LEAD_MS) ?? null;
}
export function countdown(e: DebateEvent, now: number): { d: number; h: number; m: number } {
  const target = Date.parse(now < Date.parse(e.startUtc) ? e.startUtc : e.endUtc);
  const total = Math.max(0, Math.ceil((target - now) / 60000));
  return { d: Math.floor(total / 1440), h: Math.floor((total % 1440) / 60), m: total % 60 };
}

export const EVENT_LINK_SCHEME = 'com.modernlifestudio.presidentsim';
export const DEBATE_HUB_ID = 'debate-night-hub';

/** In-app event link: event/state-of-the-union, or event/debate-<eventDay> for debates. */
export function debateLink(id: string, events: DebateEvent[] = DEBATE_EVENTS): string {
  const e = events.find((x) => x.id === id);
  const target = !e ? 'debate-night' : e.kind === 'state-of-the-union' ? 'state-of-the-union' : 'debate-' + e.eventDay;
  return EVENT_LINK_SCHEME + '://event/' + target;
}

export interface DebateLinkTarget { id: string }

/** Returns null for unrelated links and an empty id for malformed event links. */
export function parseDebateLink(url: string | null | undefined): DebateLinkTarget | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^(presidentsim|com\.modernlifestudio\.presidentsim):\/\/(?:\/)?event(?:[/?#].*)?$/i.test(trimmed)) return null;
  let rest = trimmed.replace(/^(presidentsim|com\.modernlifestudio\.presidentsim):\/\//i, '');
  rest = rest.replace(/^\/+/, '').split(/[?#]/)[0];
  const parts = rest.split('/');
  if (parts.length === 3 && parts[2] === '') parts.pop();
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'event') return { id: '' };
  try {
    const id = decodeURIComponent(parts[1]).toLowerCase();
    return { id: /^[a-z0-9-]{1,80}$/.test(id) ? id : '' };
  } catch { return { id: '' }; }
}

/**
 * Maps a parsed event link to an event id, or to the Debate Night hub when nothing matches.
 * event/state-of-the-union opens the current State of the Union set (live, otherwise the next
 * upcoming one, otherwise the most recent). event/debate-yyyy-mm-dd opens the debate on that
 * Eastern Time date. Older links that carry a content id still open that event.
 */
export function resolveDebateLink(target: DebateLinkTarget | string, now: number, events: DebateEvent[] = DEBATE_EVENTS): string {
  const id = (typeof target === 'string' ? target : target.id).toLowerCase();
  if (!id) return DEBATE_HUB_ID;
  const byStart = (a: DebateEvent, b: DebateEvent) => Date.parse(a.startUtc) - Date.parse(b.startUtc);
  if (id === 'state-of-the-union' || id.startsWith('state-of-the-union-')) {
    const exact = events.find((e) => e.id === id);
    if (exact) return exact.id;
    if (id !== 'state-of-the-union') return DEBATE_HUB_ID;
    const sotu = events.filter((e) => e.kind === 'state-of-the-union').sort(byStart);
    if (!sotu.length) return DEBATE_HUB_ID;
    return (sotu.find((e) => debateStatus(e, now) === 'live')
      ?? sotu.find((e) => debateStatus(e, now) === 'upcoming')
      ?? sotu[sotu.length - 1]).id;
  }
  const dated = /^debate-(\d{4}-\d{2}-\d{2})$/.exec(id);
  if (dated) {
    const matches = events.filter((e) => e.kind !== 'state-of-the-union' && e.eventDay === dated[1]).sort(byStart);
    return (matches.find((e) => debateStatus(e, now) === 'live') ?? matches[0])?.id ?? DEBATE_HUB_ID;
  }
  return events.some((e) => e.id === id) ? id : DEBATE_HUB_ID;
}

export interface DebateRun { eventId: string; day: string; choices: number[]; reported: boolean }
export interface DebateSave { runs: Record<string, DebateRun>; best: Record<string, number>; pending: DebateRun | null }
export const emptyDebateSave = (): DebateSave => ({ runs: {}, best: {}, pending: null });
export const debateRunKey = (id: string, day: string) => id + ':' + day;

export function runScore(e: DebateEvent, run: DebateRun): number {
  return run.choices.reduce((sum, c, i) => sum + (e.crises[i]?.options[c]?.points ?? 0), 0);
}
export function runFinished(e: DebateEvent, run: DebateRun): boolean { return run.choices.length === e.crises.length; }

export function startDebate(s: DebateSave, e: DebateEvent, now: number): DebateSave {
  if (debateStatus(e, now) !== 'live') throw new Error('This event is not live');
  return { ...s, runs: { ...s.runs, [debateRunKey(e.id, debateDay(now))]: { eventId: e.id, day: debateDay(now), choices: [], reported: false } } };
}
export function chooseDebate(s: DebateSave, e: DebateEvent, choice: number, now: number): DebateSave {
  if (debateStatus(e, now) !== 'live') throw new Error('This event is not live');
  const day = debateDay(now);
  const key = debateRunKey(e.id, day);
  const run = s.runs[key];
  if (!run || runFinished(e, run) || !Number.isInteger(choice) || !e.crises[run.choices.length]?.options[choice]) {
    throw new Error('This decision is not available');
  }
  const next = { ...run, choices: [...run.choices, choice] };
  if (!runFinished(e, next)) return { ...s, runs: { ...s.runs, [key]: next } };
  const score = runScore(e, next);
  const previous = s.best[key];
  const best = Math.max(previous ?? 0, score);
  const pending = s.pending && s.pending.day === day ? s.pending : null;
  const shouldReport = previous === undefined || score > previous;
  return {
    runs: { ...s.runs, [key]: next },
    best: { ...s.best, [key]: best },
    pending: shouldReport ? next : pending,
  };
}

export async function loadDebate(store: StorageAdapter): Promise<DebateSave> {
  const raw = await store.getItem(DEBATE_NIGHT_KEY);
  if (!raw) return emptyDebateSave();
  const s = JSON.parse(raw) as DebateSave;
  if (!s || !s.runs || typeof s.runs !== 'object' || !s.best || typeof s.best !== 'object') throw new Error('Saved event could not be read');
  return { runs: s.runs, best: s.best, pending: s.pending ?? null };
}

export function canReportDebate(s: DebateSave, now: number, events: DebateEvent[] = DEBATE_EVENTS): DebateEvent | null {
  const p = s.pending;
  if (!p || p.reported || p.day !== debateDay(now)) return null;
  const e = events.find((x) => x.id === p.eventId);
  return e && debateStatus(e, now) === 'live' && runFinished(e, p) ? e : null;
}
