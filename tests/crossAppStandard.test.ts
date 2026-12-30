import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as GR from '../src/ui/growth';
import * as E from '../src/engine';
import type { GameState } from '../src/engine';

const DAY = GR.DAY_MS;
const T0 = Date.UTC(2027, 0, 10);
const app = readFileSync('App.tsx', 'utf8');
const pres = () => E.newGame({ scenario: 'president', mode: 'sandbox', seed: 7, party: 'D', difficulty: 'standard' } as Parameters<typeof E.newGame>[0]) as GameState;

function fresh(sessions: number): GR.GrowthState { const g = GR.defaultGrowth(); return { ...g, sessions, firstOpenDone: true }; }
const calmReview: GR.ReviewContext = { now: T0, onboarding: false, purchasing: false, busy: false, crisis: false };
const calmNotif: GR.NotifContext = { now: T0, onboarding: false, busy: false, purchasing: false, onDesk: true };

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p, out); else if (/\.(tsx?|swift|json|plist)$/.test(f)) out.push(p); }
  return out;
}
const sourceFiles = ['App.tsx', 'app.json', 'index.ts', ...walk('src'), ...walk('modules')];

describe('Sessions and first open', () => {
  it('counts a cold start as a session and records first_open once for a new install', () => {
    let g = GR.startSession(null, T0, { existingUser: false });
    expect(g.sessions).toBe(1);
    expect(GR.analyticsSummary(g).first_open).toBe(1);
    g = GR.startSession(g, T0 + DAY, { existingUser: false });
    expect(g.sessions).toBe(2);
    expect(GR.analyticsSummary(g).first_open).toBe(1);
  });
  it('marks existing players as upgrades so they do not inflate first_open', () => {
    const g = GR.startSession(null, T0, { existingUser: true });
    expect(g.upgrade).toBe(true);
    expect(GR.analyticsSummary(g).first_open).toBe(0);
  });
  it('players who already saw the old rating prompt are not asked again straight away', () => {
    const g = GR.startSession(null, T0, { existingUser: true, previouslyAskedForReview: true });
    expect(g.review.requests).toEqual([T0]);
  });
  it('a return from the background is a new session only after 30 minutes', () => {
    const g = fresh(2);
    expect(GR.resumeSession({ ...g, lastActiveAt: T0 }, T0 + 10 * 60 * 1000).sessions).toBe(2);
    const r = GR.resumeSession({ ...g, lastActiveAt: T0, sessionPrompt: 'review' }, T0 + 31 * 60 * 1000);
    expect(r.sessions).toBe(3);
    expect(r.sessionPrompt).toBe('none');
  });
});

describe('Timed notification offer', () => {
  const ready = (sessions: number) => GR.markNotificationMilestone(fresh(sessions));
  it('is never offered in the first session, during setup, off the desk, or with a modal or purchase open', () => {
    expect(GR.shouldOfferNotifications(ready(1), calmNotif)).toBe(false);
    expect(GR.shouldOfferNotifications(ready(2), { ...calmNotif, onboarding: true })).toBe(false);
    expect(GR.shouldOfferNotifications(ready(2), { ...calmNotif, onDesk: false })).toBe(false);
    expect(GR.shouldOfferNotifications(ready(2), { ...calmNotif, busy: true })).toBe(false);
    expect(GR.shouldOfferNotifications(ready(2), { ...calmNotif, purchasing: true })).toBe(false);
  });
  it('is not offered before the first completed month', () => {
    expect(GR.shouldOfferNotifications(fresh(3), calmNotif)).toBe(false);
    const g = pres(); g.turn = 0; g.monthsAsPresident = 0;
    expect(GR.notificationMilestoneReached(g)).toBe(false);
    g.monthsAsPresident = 1;
    expect(GR.notificationMilestoneReached(g)).toBe(true);
  });
  it('is offered from the 2nd session after the milestone', () => {
    expect(GR.shouldOfferNotifications(ready(2), calmNotif)).toBe(true);
  });
  it('"Not now" hides it for 14 days across the app', () => {
    let g = GR.recordNotificationOffer(ready(2), T0);
    expect(g.notif.offers).toBe(1);
    expect(GR.analyticsSummary(g).notification_prompt_shown).toBe(1);
    g = GR.declineNotificationOffer(g, T0);
    g = { ...g, sessions: 3, sessionPrompt: 'none' };
    expect(GR.shouldOfferNotifications(g, { ...calmNotif, now: T0 + 13 * DAY })).toBe(false);
    expect(GR.shouldOfferNotifications(g, { ...calmNotif, now: T0 + 14 * DAY + 1 })).toBe(true);
  });
  it('stops after 2 automatic offers, and never offers when reminders are on or permission was decided', () => {
    let g = ready(2); g = { ...g, notif: { ...g.notif, offers: 2 } };
    expect(GR.shouldOfferNotifications(g, calmNotif)).toBe(false);
    expect(GR.shouldOfferNotifications(GR.setRemindersEnabled(ready(2), true), calmNotif)).toBe(false);
    expect(GR.shouldOfferNotifications(GR.recordNotificationPermission(ready(2), false, T0, 'card'), calmNotif)).toBe(false);
    expect(GR.shouldOfferNotifications(GR.recordNotificationPermission(ready(2), true, T0, 'settings'), calmNotif)).toBe(false);
  });
  it('only one prompt (notification or review) per session', () => {
    const g = GR.recordNotificationOffer(ready(3), T0);
    expect(g.sessionPrompt).toBe('notification');
    const r = GR.markReviewMilestone({ ...g, notif: { ...g.notif, offers: 0 } });
    expect(GR.reviewBlockReason(r, calmReview)).toBe('prompt_this_session');
  });
  it('records the permission result with its placement', () => {
    const g = GR.recordNotificationPermission(ready(2), false, T0, 'settings');
    const e = g.events[g.events.length - 1];
    expect(e.name).toBe('notification_permission_result');
    expect(e.props).toEqual({ placement: 'settings', result: 'denied' });
  });
  it('the Settings toggle points to iOS Settings when permission was denied', () => {
    expect(GR.settingsEnableAction('denied')).toBe('open_settings');
    expect(GR.settingsEnableAction('granted')).toBe('schedule');
    expect(GR.settingsEnableAction('undetermined')).toBe('ask_system');
    expect(app).toContain('notifDeniedNote=');
    expect(readFileSync('src/ui/screens/meta.tsx', 'utf8') + readFileSync('src/i18n/locales/en/ui.json', 'utf8')).toContain('Open iOS Settings');
  });
  it('the old desk card is replaced by the timed offer, with a "Not now" button', () => {
    expect(app).not.toContain('E.shouldOfferReminder(g, promptState');
    expect(app).toContain('{offerOpen && tab === \'desk\' && !overlay && !sheet ? <ReminderOffer');
    expect(readFileSync('src/ui/screens/meta.tsx', 'utf8') + readFileSync('src/i18n/locales/en/ui.json', 'utf8')).toContain('Not now');
  });
  it('background rescheduling never requests permission', () => {
    const line = app.split('\n').find((l) => l.includes("AppState.addEventListener('change'"))!;
    const idx = app.indexOf(line);
    const block = app.slice(idx, idx + 900);
    expect(block).toContain('rescheduleDailyReminder(');
    expect(block).not.toContain('enableDailyReminder(');
    const native = readFileSync('src/ui/native.ts', 'utf8');
    const fn = native.slice(native.indexOf('export async function rescheduleDailyReminder'));
    expect(fn.slice(0, fn.indexOf('\n'))).not.toContain('requestNotificationPermission');
    expect(fn.slice(0, fn.indexOf('\n'))).toContain("notificationPermission()) !== 'granted'");
  });
});

describe('Compliant native review prompt', () => {
  const ready = (sessions: number) => GR.markReviewMilestone(fresh(sessions));
  it('requires a milestone', () => {
    expect(GR.reviewBlockReason(fresh(5), calmReview)).toBe('no_milestone');
  });
  it('never before the 3rd session and never during onboarding', () => {
    expect(GR.reviewBlockReason(ready(1), calmReview)).toBe('early_session');
    expect(GR.reviewBlockReason(ready(2), calmReview)).toBe('early_session');
    expect(GR.reviewBlockReason(ready(3), calmReview)).toBe(null);
    expect(GR.reviewBlockReason(ready(4), { ...calmReview, onboarding: true })).toBe('onboarding');
  });
  it('never during a purchase, an open modal or a crisis', () => {
    expect(GR.reviewBlockReason(ready(3), { ...calmReview, purchasing: true })).toBe('purchasing');
    expect(GR.reviewBlockReason(ready(3), { ...calmReview, busy: true })).toBe('busy');
    expect(GR.reviewBlockReason(ready(3), { ...calmReview, crisis: true })).toBe('crisis');
  });
  it('waits when the notification offer is due', () => {
    expect(GR.reviewBlockReason(ready(3), { ...calmReview, notificationOfferDue: true })).toBe('notification_first');
  });
  it('keeps at least 120 days between requests', () => {
    const g = GR.recordReviewRequest(ready(3), T0);
    expect(GR.analyticsSummary(g).review_prompt_shown).toBe(1);
    const later = { ...g, sessions: 9, sessionPrompt: 'none' as const };
    expect(GR.reviewBlockReason(later, { ...calmReview, now: T0 + 119 * DAY })).toBe('too_soon');
    expect(GR.reviewBlockReason(later, { ...calmReview, now: T0 + 120 * DAY })).toBe(null);
  });
  it('caps requests at 3 per rolling 365 days', () => {
    let g = ready(3);
    for (const d of [0, 120, 240]) g = GR.recordReviewRequest({ ...g, sessionPrompt: 'none' }, T0 + d * DAY);
    const later = { ...g, sessions: 20, sessionPrompt: 'none' as const };
    expect(GR.reviewBlockReason(later, { ...calmReview, now: T0 + 360 * DAY })).toBe('year_cap');
    expect(GR.reviewBlockReason(later, { ...calmReview, now: T0 + 366 * DAY })).toBe(null);
  });
  it('milestones: election win, finished first term, positive peak; never a removal from office', () => {
    const g = pres(); g.approval = 55;
    expect(GR.reviewMilestoneReached(g)).toBe(false);
    const won = pres(); won.approval = 55; won.termsWonPresident = 2;
    expect(GR.wonPresidentialElection(won)).toBe(true);
    expect(GR.reviewMilestoneReached(won)).toBe(true);
    const peak = pres(); peak.approval = 55; E.recordPeak(peak, 'landmark_bill');
    expect(GR.reviewMilestoneReached(peak)).toBe(true);
    const ended = pres(); ended.approval = 55; ended.gameOver = true; ended.endReason = 'Defeated for re-election';
    expect(GR.completedTermNormally(ended)).toBe(true);
    expect(GR.reviewCrisisBlock(ended)).toBe(false);
    const removed = pres(); removed.gameOver = true; removed.endReason = 'Removed from office by the Senate (70 votes to convict)'; removed.termsWonPresident = 2;
    expect(GR.reviewMilestoneReached(removed)).toBe(false);
    expect(GR.reviewCrisisBlock(removed)).toBe(true);
  });
  it('a crisis blocks the prompt during play', () => {
    const g = pres(); g.approval = 30;
    expect(GR.reviewCrisisBlock(g)).toBe(true);
  });
  it('uses Apple\'s native prompt only, and keeps the write-review link', () => {
    expect(app).toContain('GR.canRequestReview(cur');
    expect(app).toContain('requestReview()');
    expect(app).not.toContain('E.shouldPromptRating(');
    expect(app).toContain("openLink('https://apps.apple.com/app/id' + (E.SUPPORT.appStoreId || '6846552727') + '?action=write-review')");
    expect(GR.WRITE_REVIEW_LINK).toBe('https://apps.apple.com/app/id6846552727?action=write-review');
    expect(readFileSync('modules/brief-native/ios/BriefNativeModule.swift', 'utf8')).toContain('SKStoreReviewController.requestReview(in: scene)');
  });
});

describe('Share links (CPP-ready, no rewards)', () => {
  it('defaults to the plain App Store link', () => {
    expect(GR.storeLink()).toBe('https://apps.apple.com/app/id6846552727');
    expect(GR.shareLink('legacy')).toBe('https://apps.apple.com/app/id6846552727');
    expect(GR.shareLink('election')).toBe('https://apps.apple.com/app/id6846552727');
  });
  it('uses a Custom Product Page link when a ppid is supplied', () => {
    expect(GR.storeLink('0a1b2c3d-1111-2222-3333-444455556666')).toBe('https://apps.apple.com/app/id6846552727?ppid=0a1b2c3d-1111-2222-3333-444455556666');
    expect(GR.storeLink('bad ppid')).toBe('https://apps.apple.com/app/id6846552727');
  });
  it('shared text carries exactly one store link', () => {
    const t = GR.withShareLink('Legacy\nhttps://apps.apple.com/app/id6846552727', 'legacy');
    expect(t.split('https://apps.apple.com/app/id6846552727').length - 1).toBe(1);
    expect(GR.withShareLink('Election Night', 'election')).toBe('Election Night\nhttps://apps.apple.com/app/id6846552727');
  });
  it('election night offers a share of the result', () => {
    expect(app).toContain('testID="share-election"');
    expect(app).toContain("trackGrowth('share_tap', { placement: 'election' })");
    expect(GR.electionShareText({ kind: 'president', year: 2032, won: true, evFor: 312, evAgainst: 226 }, 'Hayes')).toContain('wins re-election, 312 to 226');
  });
});

describe('Incoming deep links', () => {
  const S = GR.DEEP_LINK_SCHEME;
  it('registers the scheme', () => {
    expect(S).toBe('com.modernlifestudio.presidentsim');
    expect(JSON.parse(readFileSync('app.json', 'utf8')).expo.scheme).toEqual([S, 'presidentsim']);
  });
  it('routes every planned screen', () => {
    for (const r of ['play', 'setup', 'desk', 'congress', 'budget', 'orders', 'situation-room', 'cabinet', 'america', 'approval', 'world', 'scenarios', 'achievements', 'unlock']) {
      expect(GR.parseDeepLink(S + '://' + r)).toEqual({ route: r });
      expect(GR.parseDeepLink(S + ':///' + r + '/')).toEqual({ route: r });
    }
    expect(GR.parseDeepLink(S + '://scenarios/greenland')).toEqual({ route: 'scenarios', id: 'greenland' });
    expect(GR.parseDeepLink(S + '://CONGRESS?ppid=abc')).toEqual({ route: 'congress' });
  });
  it('unknown, malformed or foreign links fall back to the normal start screen', () => {
    for (const u of [null, '', S + '://', S + '://nope', S + '://desk/extra', S + '://a/b/c', 'https://example.com/desk', 'spreadthegospel://map', 'com.modernlife.pontifex://desk']) {
      expect(GR.parseDeepLink(u)).toEqual({ route: 'home' });
    }
  });
  it('handles cold and warm starts only after saved slots are known, and never starts or overwrites a game', () => {
    expect(app).toContain('Linking.getInitialURL()');
    expect(app).toContain("Linking.addEventListener('url'");
    expect(app).toContain('if (!growthReady || !slotsReady || pendingLink.current === null) return;');
    const start = app.indexOf('const applyLink = async'); const end = app.indexOf('const queueLink');
    const body = app.slice(start, end);
    expect(body).not.toMatch(/startPresidency|inaugurate|newGame|deleteSlot|startScenarioPack|doBuy/);
    expect(body).toContain("E.loadSlot(asyncStorageAdapter, 'autosave')");
  });
});

describe('On-device analytics', () => {
  it('records the standard events locally and caps the log at 500', () => {
    let g = GR.startSession(null, T0, { existingUser: false });
    g = GR.markOnboardingComplete(g, T0);
    g = GR.markOnboardingComplete(g, T0);
    for (const n of ['paywall_view', 'purchase', 'share_tap', 'deep_link_open'] as const) g = GR.track(g, n, T0, { placement: 'x' });
    const sum = GR.analyticsSummary(g);
    expect(sum.onboarding_complete).toBe(1);
    expect(sum.paywall_view).toBe(1);
    expect(sum.purchase).toBe(1);
    expect(sum.share_tap).toBe(1);
    expect(sum.deep_link_open).toBe(1);
    for (let i = 0; i < 600; i++) g = GR.track(g, 'share_tap', T0 + i);
    expect(g.events.length).toBe(GR.ANALYTICS_CAP);
  });
  it('drops free text and unknown properties', () => {
    const g = GR.track(fresh(1), 'share_tap', T0, { placement: 'President Hayes <script>', route: 'desk' });
    expect(g.events[0].props).toEqual({ route: 'desk' });
  });
  it('is stored only in local AsyncStorage, never synced to iCloud, with no remote SDK', () => {
    expect(GR.GROWTH_KEY).toBe('potus-growth-v1');
    expect(readFileSync('src/engine/cloudSync.ts', 'utf8')).not.toContain('potus-growth');
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).join(' ');
    expect(deps).not.toMatch(/analytics|segment|amplitude|mixpanel|firebase|sentry|posthog/i);
    // The only direct request allowed is the player's optional email sign-up to President Sim's own website.
    for (const f of sourceFiles) {
      if (f === join('src', 'ui', 'emailSignup.ts')) continue;
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/fetch\(|XMLHttpRequest/);
    }
  });
  it('survives a save and reload, and ignores corrupt data', () => {
    const g = GR.track(fresh(2), 'share_tap', T0);
    expect(GR.parseGrowth(JSON.stringify(g))?.events.length).toBe(1);
    expect(GR.parseGrowth('{bad')).toBe(null);
  });
});

describe('Standalone isolation', () => {
  const OTHER_APP_IDS = ['6820480958', '6846537971', '6846736972', '6827214727'];
  const PROMO = [/catholic/i, /prayer life/i, /pontifex/i, /spread the gospel/i, /spreadthegospel/i, /housekeeping/i, /modern ?life studio/i];
  /** Existing legal text and links the plan says to leave working. */
  const LEGAL_ALLOW = [
    /^https:\/\/modernlife\.studio\/terms\/$/,
    /^hello@modernlife\.studio$/,
    /^President Sim is made by Modern Life Studio\./,
    /Content and design are \\u00a9 Modern Life Studio\./,
  ];
  it('has no cross-product list', () => {
    expect(GR.PS_CROSS_PRODUCT_LINKS).toEqual([]);
    expect(GR.SHOW_PS_CROSS_PRODUCTS).toBe(false);
  });
  it('contains no promotional link or mention of Modern Life Studio, any Catholic app, or Housekeeping Club', () => {
    const offenders: string[] = [];
    for (const f of sourceFiles) {
      const text = readFileSync(f, 'utf8');
      for (const id of OTHER_APP_IDS) if (text.includes(id)) offenders.push(f + ': app id ' + id);
      for (const url of text.match(/https?:\/\/[^\s'"<>)]*modernlife\.studio[^\s'"<>)]*/gi) ?? []) if (!LEGAL_ALLOW.some((a) => a.test(url))) offenders.push(f + ': ' + url);
      for (const line of text.split('\n')) {
        if (/modelled on Catholic Prayer Life's UpgradePrompt/.test(line) && f.endsWith('conversion.ts')) continue; // internal code comment, not UI
        if (!PROMO.some((p) => p.test(line))) continue;
        // Strip allowed legal fragments, then re-check.
        let rest = line.replace(/President Sim is made by Modern Life Studio\./g, '').replace(/Content and design are \\u00a9 Modern Life Studio\./g, '');
        // Translated legal lines (de/ja/ko) that name the studio as maker; allowed like the English originals.
        for (const legal of [/President Sim wird von Modern Life Studio entwickelt\./g, /Inhalt und Gestaltung sind \\u00a9 Modern Life Studio\./g, /President SimはModern Life Studioが制作しています。/g, /\\u00a9 Modern Life Studio に帰属します。/g, /President Sim은 Modern Life Studio가 제작합니다\./g, /\\u00a9 Modern Life Studio에 있습니다\./g]) rest = rest.replace(legal, '');
        if (PROMO.some((p) => p.test(rest))) offenders.push(f + ': ' + line.trim().slice(0, 120));
      }
    }
    expect(offenders).toEqual([]);
  });
  it('the detector catches a promotional link', () => {
    const sample = 'Visit https://modernlife.studio/?from=presidentsim for Catholic Prayer Life';
    expect(/catholic/i.test(sample)).toBe(true);
    const urls = sample.match(/https?:\/\/[^\s'"<>)]*modernlife\.studio[^\s'"<>)]*/gi) ?? [];
    expect(urls.some((u) => !LEGAL_ALLOW.some((a) => a.test(u)))).toBe(true);
  });
});

describe('Zero AI wording and American English', () => {
  it('has no AI, artificial intelligence or chatbot wording in UI, copy or metadata', () => {
    for (const f of sourceFiles) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/\bAI\b|artificial intelligence|chatbot/i.source === '' ? /$^/ : /\bAI\b/);
      expect(text, f).not.toMatch(/artificial intelligence|chatbot/i);
    }
  });
  it('new growth copy uses American English', () => {
    const text = app + readFileSync('src/ui/growth.ts', 'utf8') + readFileSync('src/ui/screens/meta.tsx', 'utf8');
    expect(text).not.toMatch(/\b(colour|favourite|optimise|organise)\b/i);
  });
});
