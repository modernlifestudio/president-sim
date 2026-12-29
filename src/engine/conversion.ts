import type { GameState } from './types';
import type { StorageAdapter } from './save';
/**
 * Build 6: tasteful Free -> Full Game value prompts, modelled on Catholic Prayer Life's UpgradePrompt.
 * - Only unsolicited prompts are capped here. A player who taps a locked feature always sees what it unlocks.
 * - Never shown once the Full Game is owned, never twice in one session, never twice on one calendar day,
 *   each milestone at most once, and overall on day 1, day 3 and day 7 (day 1 = first day shown), then at most weekly.
 * - Always dismissible with "Not now".
 */
export type UpgradeMilestone = 'first-budget' | 'first-law' | 'first-year' | 'locked-taps' | 'free-ending';
export const MILESTONE_ORDER: UpgradeMilestone[] = ['free-ending', 'first-year', 'first-budget', 'first-law', 'locked-taps'];
export const LOCKED_TAP_THRESHOLD = 3;
export const FREE_ENDING_MONTHS_LEFT = 3;
export interface UpgradePromptState { shownCount: number; firstShownDay: string | null; lastShownDay: string | null; milestonesShown: UpgradeMilestone[]; lockedTaps: number; reminderOffer: 'pending' | 'accepted' | 'dismissed' }
export const EMPTY_PROMPT_STATE: UpgradePromptState = { shownCount: 0, firstShownDay: null, lastShownDay: null, milestonesShown: [], lockedTaps: 0, reminderOffer: 'pending' };
const KEY = 'potus-upgrade-prompt';
export function dayKey(d: Date): string { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const toDay = (k: string | null) => { if (!k) return null; const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; };
const daysBetween = (a: string | null, b: string) => { const x = toDay(a), y = toDay(b); return x === null || y === null ? null : Math.round((y - x) / 86400000); };
export function sanitizePromptState(o: Partial<UpgradePromptState> | null | undefined): UpgradePromptState {
  const s = o ?? {}; const ms = Array.isArray(s.milestonesShown) ? s.milestonesShown.filter((m): m is UpgradeMilestone => MILESTONE_ORDER.includes(m as UpgradeMilestone)) : [];
  return { shownCount: Number.isInteger(s.shownCount) && s.shownCount! > 0 ? s.shownCount! : 0, firstShownDay: typeof s.firstShownDay === 'string' ? s.firstShownDay : null, lastShownDay: typeof s.lastShownDay === 'string' ? s.lastShownDay : null, milestonesShown: Array.from(new Set(ms)), lockedTaps: Number.isInteger(s.lockedTaps) && s.lockedTaps! > 0 ? s.lockedTaps! : 0, reminderOffer: s.reminderOffer === 'accepted' || s.reminderOffer === 'dismissed' ? s.reminderOffer : 'pending' };
}
export async function loadPromptState(a: StorageAdapter): Promise<UpgradePromptState> { try { const s = await a.getItem(KEY); return s ? sanitizePromptState(JSON.parse(s)) : { ...EMPTY_PROMPT_STATE, milestonesShown: [] }; } catch { return { ...EMPTY_PROMPT_STATE, milestonesShown: [] }; } }
export async function savePromptState(a: StorageAdapter, s: UpgradePromptState) { try { await a.setItem(KEY, JSON.stringify(sanitizePromptState(s))); } catch { /* never block play */ } }
/** Day 1, day 3, day 7 (counting the first day shown as day 1), then at least 7 days after the last one. */
export function capAllows(s: UpgradePromptState, today: string): boolean {
  if (s.shownCount <= 0) return true; if (s.lastShownDay === today) return false;
  const sinceFirst = daysBetween(s.firstShownDay ?? s.lastShownDay, today); if (sinceFirst === null) return true; const dayNumber = sinceFirst + 1;
  if (s.shownCount === 1) return dayNumber >= 3; if (s.shownCount === 2) return dayNumber >= 7;
  const sinceLast = daysBetween(s.lastShownDay, today); return sinceLast === null || sinceLast >= 7;
}
/** The milestones a free player has reached in this game, in priority order. */
export function reachedMilestones(g: GameState | null, s: UpgradePromptState): UpgradeMilestone[] {
  const out: UpgradeMilestone[] = []; if (s.lockedTaps >= LOCKED_TAP_THRESHOLD) out.push('locked-taps'); if (!g || g.office !== 'president') return MILESTONE_ORDER.filter((m) => out.includes(m));
  if (g.monthsAsPresident >= 24 - FREE_ENDING_MONTHS_LEFT && g.monthsAsPresident < 24) out.push('free-ending');
  if (g.monthsAsPresident >= 12) out.push('first-year');
  if (g.budgetPassedYear >= g.year && g.monthsAsPresident > 0) out.push('first-budget');
  if ((g.stats?.lawsPassed ?? 0) >= 1) out.push('first-law');
  return MILESTONE_ORDER.filter((m) => out.includes(m));
}
export interface PromptContext { fullUnlock: boolean; sessionShown: boolean; paywallSeenThisSession: boolean; today: string }
/** The milestone to celebrate now, or null. Pure: the caller records it with markPromptShown. */
export function nextUpgradePrompt(g: GameState | null, s: UpgradePromptState, c: PromptContext, extra: UpgradeMilestone[] = []): UpgradeMilestone | null {
  if (c.fullUnlock || g?.settings.fullGameUnlocked) return null; if (c.sessionShown || c.paywallSeenThisSession) return null; if (!capAllows(s, c.today)) return null;
  const all = MILESTONE_ORDER.filter((m) => reachedMilestones(g, s).includes(m) || extra.includes(m));
  return all.find((m) => !s.milestonesShown.includes(m)) ?? null;
}
export function markPromptShown(s: UpgradePromptState, m: UpgradeMilestone, today: string): UpgradePromptState {
  return { ...s, shownCount: s.shownCount + 1, firstShownDay: s.firstShownDay ?? today, lastShownDay: today, milestonesShown: Array.from(new Set([...s.milestonesShown, m])) };
}
export function recordLockedTap(s: UpgradePromptState, fullUnlock: boolean): UpgradePromptState { return fullUnlock ? s : { ...s, lockedTaps: s.lockedTaps + 1 }; }
export interface PromptCopy { kicker: string; title: string; body: string }
export function promptCopy(m: UpgradeMilestone, g: GameState | null): PromptCopy {
  const left = g ? Math.max(0, 24 - g.monthsAsPresident) : 0;
  switch (m) {
    case 'first-budget': return { kicker: 'Budget passed', title: 'You got a budget through Congress.', body: 'That was the hard part. The Full Game gives you the whole presidency to build on it: re-election, a second term and the successor you choose.' };
    case 'first-law': return { kicker: 'Signed into law', title: 'Your first law is on the books.', body: 'Keep the agenda going past the Midterms. Unlock your full term, Election Night and a second term with one payment.' };
    case 'first-year': return { kicker: 'Year one complete', title: 'One year in the Oval Office.', body: 'Your free presidency runs through the Midterms. Unlock the Full Game to fight for re-election and keep governing for eight years and beyond.' };
    case 'free-ending': return { kicker: left + ' free month' + (left === 1 ? '' : 's') + ' left', title: 'The Midterms are coming.', body: 'Your free term ends after the Midterms. Unlock the Full Game now and your presidency carries straight on, with nothing lost.' };
    default: return { kicker: 'More to play', title: 'There is a lot more to this job.', body: 'The Career Climb, a full eight-year presidency and Crisis Mode are all in the Full Game. One payment, no ads, no subscriptions.' };
  }
}
/** The three things the value prompt leads with. Scenario packs are listed separately as optional add-ons. */
export const PROMPT_VALUE = ['Career Climb: rise from citizen to the White House', 'Full 8-year presidency, re-election and a successor dynasty', 'Crisis Mode on Hardcore, plus free updates to the Full Game'];
/** Offer the daily briefing reminder once, after the player has a few months under their belt. Never asks iOS for permission by itself. */
export function shouldOfferReminder(g: GameState | null, s: UpgradePromptState, notificationsEnabled: boolean): boolean { return !!g && !g.gameOver && !notificationsEnabled && s.reminderOffer === 'pending' && g.turn >= 3; }
/** App Store builds stay locked: only the exact string "true" turns on the TestFlight scenario preview. */
export function scenarioPreviewFrom(v: string | undefined | null): boolean { return v === 'true'; }
/** Fallback prices (USD) for the add-on packs, shown only when the App Store has not returned localized prices (web previews).
 *  The Full Game never shows a guessed price: without StoreKit it says the App Store shows the price before you confirm. */
export const FALLBACK_PRICES: Record<string, string> = { 'com.modernlifestudio.presidentsim.electionnight': '$0.99', 'com.modernlifestudio.presidentsim.challengepass': '$0.99', 'com.modernlifestudio.presidentsim.scenario.greenland': '$0.99', 'com.modernlifestudio.presidentsim.scenario.debtcrisis': '$0.99', 'com.modernlifestudio.presidentsim.scenario.pacificflashpoint': '$0.99', 'com.modernlifestudio.presidentsim.scenarios.bundle': '$1.99' };
/** Current App Store storefront (ISO 3166-1 alpha-3). Independent of the app's display language. */
let currentStorefront: string | null = null;
export function setFallbackStorefront(countryCode: string | null | undefined): void {
  currentStorefront = typeof countryCode === 'string' && countryCode.trim() ? countryCode.trim().toUpperCase() : null;
}
export function getFallbackStorefront(): string | null { return currentStorefront; }

export function readStorefrontSafely(read: () => Promise<string | null | undefined>): Promise<string | null> {
  return Promise.resolve().then(read).then((code) => {
    setFallbackStorefront(code);
    return currentStorefront;
  }).catch(() => {
    setFallbackStorefront(null);
    return null;
  });
}

/** Fallback only: GBR uses pounds; every other or unknown storefront uses US dollars. */
export function fallbackPrice(productId: string, storefront: string | null | undefined = currentStorefront): string {
  const usd = productId === 'com.modernlifestudio.presidentsim.fullunlock' ? '$1.99' : FALLBACK_PRICES[productId];
  if (!usd) return '';
  return (storefront ?? '').trim().toUpperCase() === 'GBR' ? '£' + usd.slice(1) : usd;
}

export function displayPrice(live: string | null | undefined, productId: string, storefront: string | null | undefined = currentStorefront): string {
  return typeof live === 'string' && live.trim() ? live : fallbackPrice(productId, storefront);
}

export function priceFor(prices: Record<string, string | null | undefined>, productId: string): string { return displayPrice(prices[productId], productId); }
