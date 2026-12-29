import { t } from '../i18n';
/**
 * Cross-app growth standard for President Sim: pure, on-device logic.
 * No network, no SDK, no remote storage. Everything here is stored locally on the device
 * and is never synced to iCloud. President Sim stays standalone: no cross-product links.
 */
import type { GameState } from '../engine';
import { b3 } from '../engine';

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export const GROWTH_KEY = 'potus-growth-v1';

// ---------------------------------------------------------------- analytics (on device only)

export type AnalyticsEventName =
  | 'first_open'
  | 'onboarding_complete'
  | 'paywall_view'
  | 'purchase'
  | 'share_tap'
  | 'review_prompt_shown'
  | 'notification_prompt_shown'
  | 'notification_permission_result'
  | 'deep_link_open'
  // Onboarding funnel (v1.0.2), each recorded once per install.
  | 'setup_started'
  | 'oath_taken'
  | 'first_decision'
  | 'month_1_completed'
  | 'month_3_completed'
  | 'paywall_seen'
  | 'guide_started'
  | 'guide_completed'
  | 'guide_skipped'
  // Optional email updates. The email address is never recorded.
  | 'email_signup_shown'
  | 'email_signup_submitted'
  | 'email_signup_browser_opened'
  | 'email_signup_subscribed'
  | 'email_signup_failed'
  | 'email_signup_dismissed'
  | 'ending_reached'
  | 'feature_open';

export const ANALYTICS_EVENTS: AnalyticsEventName[] = [
  'first_open', 'onboarding_complete', 'paywall_view', 'purchase', 'share_tap', 'review_prompt_shown',
  'notification_prompt_shown', 'notification_permission_result', 'deep_link_open',
  'setup_started', 'oath_taken', 'first_decision', 'month_1_completed', 'month_3_completed', 'paywall_seen',
  'guide_started', 'guide_completed', 'guide_skipped',
  'email_signup_shown', 'email_signup_submitted', 'email_signup_browser_opened', 'email_signup_subscribed', 'email_signup_failed', 'email_signup_dismissed',
];

/** Funnel steps are counted once per install so the local funnel stays clean. */
export const ONCE_EVENTS: readonly AnalyticsEventName[] = [
  'setup_started', 'oath_taken', 'first_decision', 'month_1_completed', 'month_3_completed', 'paywall_seen',
  'guide_started', 'guide_completed', 'guide_skipped',
];

export const ANALYTICS_CAP = 500;

/** Fixed enum values only. Never free text, names or player content. */
export interface AnalyticsProps { ending?: string; feature?: string; placement?: string; product?: string; route?: string; result?: string }
export interface AnalyticsEvent { name: AnalyticsEventName; at: number; session: number; props?: AnalyticsProps }

// ---------------------------------------------------------------- state

export type PermissionState = 'unknown' | 'granted' | 'denied';

export interface GrowthState {
  v: 1;
  /** Counted app sessions (a return after 30+ minutes in the background starts a new one). */
  sessions: number;
  lastActiveAt: number;
  /** True when the install predates this update, so it is not counted as a first open. */
  upgrade: boolean;
  firstOpenDone: boolean;
  onboardingDone: boolean;
  review: { milestone: boolean; requests: number[] };
  notif: { milestone: boolean; offers: number; snoozeUntil: number; enabled: boolean; permission: PermissionState };
  /** Which prompt, if any, was shown in the current session (only one per session). */
  sessionPrompt: 'none' | 'notification' | 'review';
  events: AnalyticsEvent[];
}

export function defaultGrowth(): GrowthState {
  return {
    v: 1, sessions: 0, lastActiveAt: 0, upgrade: false, firstOpenDone: false, onboardingDone: false,
    review: { milestone: false, requests: [] },
    notif: { milestone: false, offers: 0, snoozeUntil: 0, enabled: false, permission: 'unknown' },
    sessionPrompt: 'none', events: [],
  };
}

export function parseGrowth(raw: string | null): GrowthState | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<GrowthState>;
    if (!p || p.v !== 1) return null;
    const d = defaultGrowth();
    return {
      ...d, ...p,
      review: { ...d.review, ...(p.review ?? {}), requests: Array.isArray(p.review?.requests) ? p.review!.requests.filter((x) => typeof x === 'number') : [] },
      notif: { ...d.notif, ...(p.notif ?? {}) },
      events: Array.isArray(p.events) ? p.events.filter((e) => e && ANALYTICS_EVENTS.includes(e.name)).slice(-ANALYTICS_CAP) : [],
    };
  } catch { return null; }
}

export async function loadGrowth(store: KeyValueStore): Promise<GrowthState | null> {
  try { return parseGrowth(await store.getItem(GROWTH_KEY)); } catch { return null; }
}

export async function saveGrowth(store: KeyValueStore, g: GrowthState): Promise<void> {
  try { await store.setItem(GROWTH_KEY, JSON.stringify(g)); } catch { /* never block play */ }
}

// ---------------------------------------------------------------- sessions

export const NEW_SESSION_GAP_MS = 30 * 60 * 1000;

export interface StartOptions {
  /** Saved progress from before this update exists. */
  existingUser: boolean;
  /** The old once-per-version automatic rating prompt already ran. */
  previouslyAskedForReview?: boolean;
  /** The old one-time reminder offer was already dismissed. */
  previousReminderDismissed?: boolean;
}

/** A cold start always counts as a new session. */
export function startSession(prev: GrowthState | null, now: number, o: StartOptions): GrowthState {
  const g: GrowthState = prev ? { ...prev, review: { ...prev.review }, notif: { ...prev.notif } } : defaultGrowth();
  if (!prev) {
    g.upgrade = o.existingUser;
    if (o.existingUser) g.firstOpenDone = true;
    if (o.previouslyAskedForReview) g.review.requests = [now];
    if (o.previousReminderDismissed) { g.notif.offers = 1; g.notif.snoozeUntil = now + NOTIF_SNOOZE_MS; }
  }
  g.sessions = g.sessions + 1;
  g.lastActiveAt = now;
  g.sessionPrompt = 'none';
  if (!g.firstOpenDone) { g.firstOpenDone = true; record(g, 'first_open', now); }
  return g;
}

/** Returning from the background: a new session only after a long gap. */
export function resumeSession(g: GrowthState, now: number): GrowthState {
  if (g.lastActiveAt && now - g.lastActiveAt >= NEW_SESSION_GAP_MS) {
    return { ...g, sessions: g.sessions + 1, lastActiveAt: now, sessionPrompt: 'none' };
  }
  return { ...g, lastActiveAt: now };
}

export function touch(g: GrowthState, now: number): GrowthState { return { ...g, lastActiveAt: now }; }

// ---------------------------------------------------------------- analytics

function record(g: GrowthState, name: AnalyticsEventName, now: number, props?: AnalyticsProps): void {
  const clean: AnalyticsProps = {};
  if (props) for (const k of ['placement', 'product', 'route', 'result', 'ending', 'feature'] as const) { const v = props[k]; if (typeof v === 'string' && /^[a-z0-9_\-/]{1,40}$/i.test(v)) clean[k] = v; }
  const e: AnalyticsEvent = Object.keys(clean).length ? { name, at: now, session: g.sessions, props: clean } : { name, at: now, session: g.sessions };
  g.events = [...g.events, e].slice(-ANALYTICS_CAP);
}

export function track(g: GrowthState, name: AnalyticsEventName, now: number, props?: AnalyticsProps): GrowthState {
  if (ONCE_EVENTS.includes(name) && g.events.some((e) => e.name === name)) return g;
  const n = { ...g, events: [...g.events] };
  record(n, name, now, props);
  return n;
}

/** Records onboarding completion once (finishing the inauguration setup or starting a career). */
export function markOnboardingComplete(g: GrowthState, now: number): GrowthState {
  if (g.onboardingDone) return g;
  return track({ ...g, onboardingDone: true }, 'onboarding_complete', now);
}

export function analyticsSummary(g: GrowthState): Record<AnalyticsEventName, number> {
  const out = Object.fromEntries(ANALYTICS_EVENTS.map((n) => [n, 0])) as Record<AnalyticsEventName, number>;
  for (const e of g.events) out[e.name] += 1;
  return out;
}

// ---------------------------------------------------------------- milestones

const REMOVAL = /removed from office|impeach|career ended/i;
const TERM_END = /defeated for re-election|term-limited|presidential library|crisis mode complete|presidency over/i;

/** A finished first term that ended normally (lost re-election, term limit, retirement), never a removal or crisis ending. */
export function completedTermNormally(g: GameState): boolean {
  const reason = g.endReason ?? '';
  if (REMOVAL.test(reason)) return false;
  if (g.elections.some((e) => e.kind === 'president' && e.note !== undefined && !/successor/i.test(e.note))) return true;
  if (g.monthsAsPresident >= 48 && !g.gameOver) return true;
  return g.gameOver && TERM_END.test(reason);
}

export function wonPresidentialElection(g: GameState): boolean {
  return g.termsWonPresident >= 2 || g.elections.some((e) => e.kind === 'president' && e.won && !/successor/i.test(e.note ?? ''));
}

/** Review milestone: first term finished, an election win, or an earlier positive peak (bill, budget, midterms, scenario, war). */
export function reviewMilestoneReached(g: GameState | null): boolean {
  if (!g) return false;
  if (REMOVAL.test(g.endReason ?? '')) return false;
  if (wonPresidentialElection(g) || completedTermNormally(g)) return true;
  return (b3(g).meta.positivePeaks?.length ?? 0) > 0;
}

/** Reminder milestone: the first month in office has been completed. */
export function notificationMilestoneReached(g: GameState | null): boolean {
  return !!g && !g.gameOver && (g.monthsAsPresident >= 1 || g.turn >= 1);
}

/** In a crisis, shutdown, war or scandal the review waits. A normally completed term's summary is allowed. */
export function reviewCrisisBlock(g: GameState | null): boolean {
  if (!g) return true;
  if (REMOVAL.test(g.endReason ?? '')) return true;
  const s = b3(g);
  const crisis = s.fiscal.shutdownActive || g.activeCrises.length > 0 || g.scandal > 50;
  if (g.gameOver) return !(completedTermNormally(g) || wonPresidentialElection(g)) || crisis;
  return crisis || g.approval < 42;
}

export function markReviewMilestone(g: GrowthState): GrowthState {
  if (g.review.milestone) return g;
  return { ...g, review: { ...g.review, milestone: true } };
}

export function markNotificationMilestone(g: GrowthState): GrowthState {
  if (g.notif.milestone) return g;
  return { ...g, notif: { ...g.notif, milestone: true } };
}

// ---------------------------------------------------------------- review prompt

export const REVIEW_MIN_SESSION = 3;
export const REVIEW_MAX_PER_YEAR = 3;
export const REVIEW_YEAR_MS = 365 * DAY_MS;
export const REVIEW_MIN_GAP_MS = 120 * DAY_MS;

export interface ReviewContext {
  now: number;
  onboarding: boolean;
  purchasing: boolean;
  /** A modal, sheet, event, election night or other interruption is open. */
  busy: boolean;
  crisis: boolean;
  notificationOfferDue?: boolean;
}

export type ReviewBlock = 'no_milestone' | 'onboarding' | 'early_session' | 'purchasing' | 'busy' | 'crisis' | 'prompt_this_session' | 'year_cap' | 'too_soon' | 'notification_first';

export function reviewBlockReason(g: GrowthState, c: ReviewContext): ReviewBlock | null {
  if (!g.review.milestone) return 'no_milestone';
  if (c.onboarding) return 'onboarding';
  if (g.sessions < REVIEW_MIN_SESSION) return 'early_session';
  if (c.purchasing) return 'purchasing';
  if (c.busy) return 'busy';
  if (c.crisis) return 'crisis';
  if (g.sessionPrompt !== 'none') return 'prompt_this_session';
  const recent = g.review.requests.filter((loc) => c.now - loc < REVIEW_YEAR_MS && loc <= c.now);
  if (recent.length >= REVIEW_MAX_PER_YEAR) return 'year_cap';
  const last = g.review.requests.length ? Math.max(...g.review.requests) : 0;
  if (last && c.now - last < REVIEW_MIN_GAP_MS) return 'too_soon';
  if (c.notificationOfferDue) return 'notification_first';
  return null;
}

export function canRequestReview(g: GrowthState, c: ReviewContext): boolean { return reviewBlockReason(g, c) === null; }

/** Call right before asking Apple for the native prompt. Records the request (Apple does not report whether it was shown). */
export function recordReviewRequest(g: GrowthState, now: number): GrowthState {
  const n: GrowthState = { ...g, review: { ...g.review, requests: [...g.review.requests, now].slice(-10) }, sessionPrompt: 'review' };
  record(n, 'review_prompt_shown', now, { placement: 'milestone' });
  return n;
}

// ---------------------------------------------------------------- notification pre-prompt

export const NOTIF_SNOOZE_MS = 14 * DAY_MS;
export const NOTIF_MAX_OFFERS = 2;
export const NOTIF_MIN_SESSION = 2;

export interface NotifContext { now: number; onboarding: boolean; busy: boolean; purchasing: boolean; onDesk: boolean }

export function shouldOfferNotifications(g: GrowthState, c: NotifContext): boolean {
  if (!g.notif.milestone) return false;
  if (c.onboarding || c.busy || c.purchasing || !c.onDesk) return false;
  if (g.sessions < NOTIF_MIN_SESSION) return false;
  if (g.notif.enabled || g.notif.permission === 'granted' || g.notif.permission === 'denied') return false;
  if (g.notif.offers >= NOTIF_MAX_OFFERS) return false;
  if (c.now < g.notif.snoozeUntil) return false;
  if (g.sessionPrompt !== 'none') return false;
  return true;
}

export function recordNotificationOffer(g: GrowthState, now: number): GrowthState {
  const n: GrowthState = { ...g, notif: { ...g.notif, offers: g.notif.offers + 1 }, sessionPrompt: 'notification' };
  record(n, 'notification_prompt_shown', now, { placement: 'card' });
  return n;
}

/** "Not now": hide the offer for 14 days across the whole app. */
export function declineNotificationOffer(g: GrowthState, now: number): GrowthState {
  return { ...g, notif: { ...g.notif, snoozeUntil: now + NOTIF_SNOOZE_MS } };
}

export function recordNotificationPermission(g: GrowthState, granted: boolean, now: number, placement: 'card' | 'settings'): GrowthState {
  const n: GrowthState = { ...g, notif: { ...g.notif, permission: granted ? 'granted' : 'denied', enabled: granted } };
  record(n, 'notification_permission_result', now, { placement, result: granted ? 'granted' : 'denied' });
  return n;
}

export function setRemindersEnabled(g: GrowthState, enabled: boolean): GrowthState {
  return { ...g, notif: { ...g.notif, enabled } };
}

export function setPermission(g: GrowthState, permission: PermissionState): GrowthState {
  return g.notif.permission === permission ? g : { ...g, notif: { ...g.notif, permission } };
}

/** Settings toggle: what happens when the player switches reminders on. */
export function settingsEnableAction(permission: 'unknown' | 'granted' | 'denied' | 'undetermined'): 'schedule' | 'ask_system' | 'open_settings' {
  if (permission === 'granted') return 'schedule';
  if (permission === 'denied') return 'open_settings';
  return 'ask_system';
}

// ---------------------------------------------------------------- share links (CPP-ready)

export const APP_STORE_ID = '6846552727';
export const WRITE_REVIEW_LINK = 'https://apps.apple.com/app/id' + APP_STORE_ID + '?action=write-review';

/** Plain App Store link, or the matching Custom Product Page link when an approved ppid is supplied. */
export function storeLink(ppid?: string | null, campaign?: string | null): string {
  const base = 'https://apps.apple.com/app/id' + APP_STORE_ID;
  const q: string[] = [];
  if (ppid && /^[A-Za-z0-9-]{8,64}$/.test(ppid)) q.push('ppid=' + ppid);
  if (campaign && /^[A-Za-z0-9_-]{1,40}$/.test(campaign)) q.push('ct=' + campaign);
  return q.length ? base + '?' + q.join('&') : base;
}

/** Approved CPP ids per share placement. Empty until IOS Optimisation supplies approved ids; the plain link is used meanwhile. */
export const SHARE_CPP: Partial<Record<'legacy' | 'election' | 'settings', string>> = {};

export function shareLink(placement: 'legacy' | 'election' | 'settings'): string {
  return storeLink(SHARE_CPP[placement] ?? null);
}

/** Keeps shared text ending in the App Store link, using the placement's CPP link when one is approved. */
export function withShareLink(text: string, placement: 'legacy' | 'election' | 'settings'): string {
  const link = shareLink(placement);
  const plain = storeLink();
  if (text.includes(link)) return text;
  return text.includes(plain) ? text.split(plain).join(link) : text + '\n' + link;
}

/** Neutral election-night share text. No rewards for sharing. */
export function electionShareText(n: { kind: 'president' | 'midterm'; year: number; won: boolean; evFor?: number; evAgainst?: number }, lastName: string): string {
  if (n.kind === 'midterm') return t('growth.election_night_the_midterm_results_are', { p1: n.year, p2: lastName });
  return n.won
    ? t('growth.election_night_president_wins_re_election', { p1: n.year, p2: lastName, p3: (n.evFor ?? 0), p4: (n.evAgainst ?? 0) })
    : t('growth.election_night_president_loses_re_election', { p1: n.year, p2: lastName, p3: (n.evFor ?? 0), p4: (n.evAgainst ?? 0) });
}

// ---------------------------------------------------------------- standalone cross-links

/**
 * President Sim is standalone. There is no separate secular product to link to, so the
 * cross-product list stays empty and hidden. Only the game's own scenarios and Game Center are offered.
 */
export const PS_CROSS_PRODUCT_LINKS: readonly { id: string; url: string }[] = [];
export const SHOW_PS_CROSS_PRODUCTS = false;

// ---------------------------------------------------------------- deep links

export type DeepLinkRoute =
  | { route: 'play' }
  | { route: 'setup' }
  | { route: 'desk' }
  | { route: 'congress' }
  | { route: 'budget' }
  | { route: 'orders' }
  | { route: 'situation-room' }
  | { route: 'cabinet' }
  | { route: 'america' }
  | { route: 'approval' }
  | { route: 'world' }
  | { route: 'scenarios'; id?: string }
  | { route: 'achievements' }
  | { route: 'unlock' }
  | { route: 'home' };

export const DEEP_LINK_SCHEME = 'com.modernlifestudio.presidentsim';

const SIMPLE = ['play', 'setup', 'desk', 'congress', 'budget', 'orders', 'situation-room', 'cabinet', 'america', 'approval', 'world', 'achievements', 'unlock'] as const;

/** Splits scheme://a/b?x into [a, b]; null when the scheme is not ours. Also accepts scheme:///a. */
export function linkSegments(url: string | null | undefined, scheme: string): string[] | null {
  if (!url) return null;
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^?#]*)/i.exec(url.trim());
  if (!m || m[1].toLowerCase() !== scheme.toLowerCase()) return null;
  return m[2].split('/').map((s) => { try { return decodeURIComponent(s); } catch { return s; } }).filter((s) => s.length > 0);
}

/** Parses an incoming link. Unknown or foreign links fall back to the normal start screen ('home'). */
export function parseDeepLink(url: string | null | undefined): DeepLinkRoute {
  const seg = linkSegments(url, DEEP_LINK_SCHEME);
  if (!seg || seg.length === 0 || seg.length > 2) return { route: 'home' };
  const head = seg[0].toLowerCase();
  if (head === 'scenarios') {
    if (seg.length === 1) return { route: 'scenarios' };
    const id = seg[1];
    return /^[a-z0-9_-]{1,80}$/i.test(id) ? { route: 'scenarios', id } : { route: 'scenarios' };
  }
  if (seg.length !== 1) return { route: 'home' };
  const hit = SIMPLE.find((r) => r === head);
  return hit ? ({ route: hit } as DeepLinkRoute) : { route: 'home' };
}

export function routeName(r: DeepLinkRoute): string { return r.route === 'scenarios' && r.id ? 'scenarios/id' : r.route; }
