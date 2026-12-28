/**
 * President Sim v1.0.2 onboarding fixes: pure, on-device logic.
 * First-month guide state, deferred Game Center sign-in, defaults-first setup and the
 * on-device onboarding funnel. No network, no SDK. Everything is stored locally.
 */
import type { Difficulty, GameState, ScenarioPackId } from '../engine';

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

// ---------------------------------------------------------------- first-month guide

export const GUIDE_KEY = 'potus-first-month-guide-v1';

export const GUIDE_STEPS: readonly string[] = [
  'Open Day One in the Oval Office and make your first decision.',
  'Check your approval rating and the budget deadline.',
  'Tap Next Month to move forward.',
];

export type GuideOutcome = 'completed' | 'skipped';

export interface GuideState {
  v: 1;
  /** Current step, 0-based. */
  step: number;
  /** Set once the player finishes or skips the guide; it never shows again after that. */
  outcome: GuideOutcome | null;
  /** True once the guide has been shown at least once. */
  started: boolean;
}

export function defaultGuide(): GuideState { return { v: 1, step: 0, outcome: null, started: false }; }

export function parseGuide(raw: string | null): GuideState {
  if (!raw) return defaultGuide();
  try {
    const p = JSON.parse(raw) as Partial<GuideState>;
    if (!p || p.v !== 1) return defaultGuide();
    const step = typeof p.step === 'number' && Number.isInteger(p.step) ? Math.max(0, Math.min(GUIDE_STEPS.length - 1, p.step)) : 0;
    const outcome = p.outcome === 'completed' || p.outcome === 'skipped' ? p.outcome : null;
    return { v: 1, step, outcome, started: p.started === true };
  } catch { return defaultGuide(); }
}

export async function loadGuide(store: KeyValueStore): Promise<GuideState> {
  try { return parseGuide(await store.getItem(GUIDE_KEY)); } catch { return defaultGuide(); }
}

export async function saveGuide(store: KeyValueStore, g: GuideState): Promise<void> {
  try { await store.setItem(GUIDE_KEY, JSON.stringify(g)); } catch { /* never block play */ }
}

/** Only new players in their first month in the Oval Office see the guide. */
export function guideEligible(s: Pick<GameState, 'office' | 'monthsAsPresident' | 'gameOver'> | null): boolean {
  return !!s && s.office === 'president' && s.monthsAsPresident === 0 && !s.gameOver;
}

export function guideVisible(g: GuideState, s: Pick<GameState, 'office' | 'monthsAsPresident' | 'gameOver'> | null): boolean {
  return g.outcome === null && guideEligible(s);
}

export function startGuide(g: GuideState): GuideState { return g.started ? g : { ...g, started: true }; }

/** Next / Got it. Advancing past the last step completes the guide. */
export function advanceGuide(g: GuideState): GuideState {
  if (g.outcome !== null) return g;
  if (g.step >= GUIDE_STEPS.length - 1) return { ...g, started: true, outcome: 'completed' };
  return { ...g, started: true, step: g.step + 1 };
}

export function skipGuide(g: GuideState): GuideState {
  return g.outcome !== null ? g : { ...g, started: true, outcome: 'skipped' };
}

export function guideButtonLabel(step: number): 'Next' | 'Got it' { return step >= GUIDE_STEPS.length - 1 ? 'Got it' : 'Next'; }

// ---------------------------------------------------------------- deferred Game Center sign-in

export type GameCenterTrigger = 'launch' | 'achievement' | 'player';

/**
 * Game Center sign-in never runs at launch, so Apple's sheet cannot appear on first open.
 * It runs on the first achievement unlock (once per install) or when the player taps Game Center.
 */
export function shouldAuthenticateGameCenter(trigger: GameCenterTrigger, alreadyTriedForAchievement: boolean): boolean {
  if (trigger === 'launch') return false;
  if (trigger === 'achievement') return !alreadyTriedForAchievement;
  return true;
}

export const GAME_CENTER_TRIED_KEY = 'potus-gc-achievement-auth-tried-v1';

// ---------------------------------------------------------------- defaults-first setup

export const START_WITH_DEFAULTS_LABEL = 'Start as President Whitmore';
export const CUSTOMIZE_LABEL = 'Customize your President';
export const MORE_SCENARIOS_LABEL = 'More scenarios (optional)';
export const FREE_YEARS_LINE = 'Your first two years in office are free.';

/** Locked Crisis Mode is kept off setup unless the Full Game is owned. */
export function setupDifficulties(fullUnlock: boolean): Difficulty[] {
  return fullUnlock ? ['accessible', 'standard', 'hardcore'] : ['accessible', 'standard'];
}

/** Primary setup shows only the classic presidency and packs the player already owns. */
export function primarySetupPacks(all: readonly ScenarioPackId[], unlocked: (id: ScenarioPackId) => boolean): ScenarioPackId[] {
  return all.filter((id) => unlocked(id));
}

/** Locked paid packs sit behind the optional "More scenarios" section. */
export function lockedSetupPacks(all: readonly ScenarioPackId[], unlocked: (id: ScenarioPackId) => boolean): ScenarioPackId[] {
  return all.filter((id) => !unlocked(id));
}

// ---------------------------------------------------------------- on-device onboarding funnel

export const FUNNEL_STEPS = [
  'setup_started',
  'oath_taken',
  'first_decision',
  'month_1_completed',
  'month_3_completed',
  'paywall_seen',
  'guide_started',
  'guide_completed',
  'guide_skipped',
] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];

/** Counts each funnel step once per install, from the on-device event log. */
export function funnelCounts(events: readonly { name: string }[]): Record<FunnelStep, number> {
  const out = Object.fromEntries(FUNNEL_STEPS.map((n) => [n, 0])) as Record<FunnelStep, number>;
  for (const e of events) if ((FUNNEL_STEPS as readonly string[]).includes(e.name)) out[e.name as FunnelStep] += 1;
  return out;
}

export function funnelReached(events: readonly { name: string }[], step: FunnelStep): boolean {
  return events.some((e) => e.name === step);
}
