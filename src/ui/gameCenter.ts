import { Platform } from 'react-native';
import { DYNASTY_LEADERBOARD_ID, LEGACY_ACHIEVEMENTS, dynastyScore } from '../engine/dynasty';
import type { GameState } from '../engine/types';
import { endingAchievementProgress, endingsFromGame, type EndingsCollection } from '../engine/endings';
import type { GameCenterDashboardState, GameCenterNative } from '../../modules/game-center';

export const GAME_CENTER_LEADERBOARD_ID = 'presidentsim_end_of_term_approval';
export const GAME_CENTER_CHALLENGE_ID = 'presidentsim_crisis_term_challenge';

export interface GameCenterAchievementDef {
  id: string;
  title: string;
  points: number;
  progress: (g: GameState) => number;
}

/** Seven Game Center achievements mapped to real President Sim triggers (575 points total, max 100 each). */
export const GAME_CENTER_ACHIEVEMENTS: GameCenterAchievementDef[] = [
  {
    id: 'presidentsim_sworn_in',
    title: 'Sworn In',
    points: 50,
    progress: (g) => (g.office === 'president' || g.monthsAsPresident > 0 ? 100 : 0),
  },
  {
    id: 'presidentsim_first_100_days',
    title: 'First 100 Days',
    points: 75,
    progress: (g) => Math.min(100, Math.round((g.monthsAsPresident / 4) * 100)),
  },
  {
    id: 'presidentsim_crisis_manager',
    title: 'Crisis Manager',
    points: 100,
    progress: (g) => (g.stats.crisesResolved >= 1 ? 100 : 0),
  },
  {
    id: 'presidentsim_balanced_books',
    title: 'Balanced Books',
    points: 75,
    progress: (g) => (g.office === 'president' && g.economy.deficit <= 0 ? 100 : 0),
  },
  {
    id: 'presidentsim_steady_approval',
    title: 'Steady Approval',
    points: 100,
    progress: (g) => ((g.office === 'president' && g.approval >= 70) || (g.monthsAsPresident >= 48 && g.approval >= 50) ? 100 : 0),
  },
  {
    id: 'presidentsim_reelected',
    title: 'Re-elected',
    points: 75,
    progress: (g) => (g.termsWonPresident >= 2 ? 100 : 0),
  },
  {
    id: 'presidentsim_two_full_terms',
    title: 'Two Full Terms',
    points: 100,
    progress: (g) => Math.min(100, Math.round((g.monthsAsPresident / 96) * 100)),
  },
];

let cachedNative: GameCenterNative | null | undefined;
function getNative(): GameCenterNative | null {
  if (Platform.OS !== 'ios') return null;
  if (cachedNative !== undefined) return cachedNative;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../../modules/game-center') as { GameCenterNativeModule?: GameCenterNative | null };
    cachedNative = mod.GameCenterNativeModule ?? null;
  } catch {
    cachedNative = null;
  }
  return cachedNative;
}

const reportedProgress = new Map<string, number>();
let lastEndOfTermKey = '';
let lastDynastyKey = '';

export function evaluateGameCenterAchievements(g: GameState): { id: string; percent: number }[] {
  return [
    ...GAME_CENTER_ACHIEVEMENTS.map((a) => ({ id: a.id, percent: Math.max(0, Math.min(100, a.progress(g))) })),
    ...LEGACY_ACHIEVEMENTS.filter((a) => g.dynasty?.achievements.includes(a.id)).map((a) => ({ id: a.gameCenterId, percent: 100 })),
    ...endingAchievementProgress(endingsFromGame(g, 0)),
  ].filter((x) => x.percent > 0);
}

export function isEndOfTermApprovalEligible(g: GameState): boolean {
  return g.monthsAsPresident > 0 && (g.monthsAsPresident % 48 === 0 || g.gameOver || g.office === 'retired');
}

export async function authenticateGameCenter(): Promise<boolean> {
  const n = getNative();
  if (!n) return false;
  try {
    return await n.authenticate();
  } catch {
    return false;
  }
}

/** True only if the player is already signed in. Never presents the sign-in sheet. */
export function isGameCenterSignedIn(): boolean {
  const n = getNative();
  if (!n) return false;
  try {
    return n.isAuthenticated();
  } catch {
    return false;
  }
}

let achievementAuthTried = false;

/**
 * Deferred sign-in: called on the first achievement unlock. Tries at most once per app run
 * (the caller also persists the attempt), and never throws, so a decline or offline state is silent.
 */
export async function authenticateGameCenterForAchievement(): Promise<boolean> {
  const n = getNative();
  if (!n) return false;
  try {
    if (n.isAuthenticated()) return true;
    if (achievementAuthTried) return false;
    achievementAuthTried = true;
    return await n.authenticate();
  } catch {
    return false;
  }
}

export function setGameCenterAccessPoint(visible: boolean): void {
  const n = getNative();
  if (!n) return;
  try {
    n.setAccessPointVisible(visible);
  } catch {
    /* ignore */
  }
}

export async function openGameCenterDashboard(state: GameCenterDashboardState = 'default'): Promise<boolean> {
  const n = getNative();
  if (!n) return false;
  try {
    if (!n.isAuthenticated()) {
      const ok = await n.authenticate();
      if (!ok) return false;
    }
    return await n.showDashboard(state);
  } catch {
    return false;
  }
}

export async function syncGameCenter(g: GameState): Promise<void> {
  const n = getNative();
  if (!n || !n.isAuthenticated()) return;
  const items = evaluateGameCenterAchievements(g);
  for (const item of items) {
    const prev = reportedProgress.get(item.id) ?? 0;
    if (item.percent > prev) {
      reportedProgress.set(item.id, item.percent);
      n.reportAchievement(item.id, item.percent).catch(() => undefined);
    }
  }
  if (isEndOfTermApprovalEligible(g)) {
    const score = Math.max(0, Math.min(100, Math.round(g.approval)));
    const key = g.monthsAsPresident + ':' + score + ':' + (g.gameOver ? '1' : '0');
    if (key !== lastEndOfTermKey) {
      lastEndOfTermKey = key;
      n.submitScore(GAME_CENTER_LEADERBOARD_ID, score).catch(() => undefined);
    }
  }
  if (g.settings.fullGameUnlocked && g.dynasty?.terms.length) {
    const dynastyScoreValue = dynastyScore(g);
    if (dynastyScoreValue > 0) {
      const key = g.settings.seed + ':' + g.dynasty.terms.length + ':' + g.dynasty.terms[0].endTurn + ':' + dynastyScoreValue;
      if (key !== lastDynastyKey) {
        lastDynastyKey = key;
        n.submitScore(DYNASTY_LEADERBOARD_ID, Math.round(dynastyScoreValue)).then((ok) => {
          if (!ok && lastDynastyKey === key) lastDynastyKey = '';
        }).catch(() => {
          if (lastDynastyKey === key) lastDynastyKey = '';
        });
      }
    }
  }
}

// ---------------------------------------------------------------- 1.1.0 Daily Crisis
import { DAILY_LEADERBOARD_ID, STREAK_LEADERBOARD_ID, dailyAchievementProgress, type DailyCrisisState } from '../engine/dailyCrisis';
export { DAILY_LEADERBOARD_ID, STREAK_LEADERBOARD_ID };

/**
 * Reports Daily Crisis progress: achievements (first crisis, 7-day streak, 30-day streak, perfect score),
 * today's best daily score and the all-time best streak. Silent when Game Center is unavailable or signed out;
 * tries the deferred sign-in at most once per app run, like the existing achievement flow.
 */
export async function syncDailyCrisisGameCenter(s: DailyCrisisState, todayScore: number | null, allowAuthentication = true): Promise<void> {
  const n = getNative();
  if (!n) return;
  try {
    const progress = dailyAchievementProgress(s).filter((x) => x.percent > 0);
    if (!progress.length) return;
    if (!n.isAuthenticated()) {
      if (!allowAuthentication) return;
      const ok = await authenticateGameCenterForAchievement();
      if (!ok) return;
    }
    for (const item of progress) {
      const prev = reportedProgress.get(item.id) ?? 0;
      if (item.percent > prev) {
        reportedProgress.set(item.id, item.percent);
        n.reportAchievement(item.id, item.percent).catch(() => undefined);
      }
    }
    if (todayScore !== null) n.submitScore(DAILY_LEADERBOARD_ID, Math.max(0, Math.min(100, Math.round(todayScore)))).catch(() => undefined);
    if (s.bestStreak > 0) n.submitScore(STREAK_LEADERBOARD_ID, Math.round(s.bestStreak)).catch(() => undefined);
  } catch { /* never interrupt play */ }
}

export async function submitHeadToHeadScore(score: number, interactive = false): Promise<boolean> {
  const n = getNative();
  if (!n) return false;
  try {
    if (!n.isAuthenticated()) {
      if (!interactive || !(await authenticateGameCenter())) return false;
    }
    return await n.submitScore(H2H_LEADERBOARD_ID, Math.max(0, Math.min(1000, Math.round(score))));
  } catch { return false; }
}
import { H2H_LEADERBOARD_ID } from '../engine/headToHead';

export async function submitDebateNightScore(leaderboardId: string, score: number, interactive: boolean, day: string, endUtc: number): Promise<boolean> {
  const n = getNative();
  if (!n || !Number.isFinite(score)) return false;
  try {
    if (!n.isAuthenticated()) {
      if (!interactive || !(await authenticateGameCenter())) return false;
    }
    const now = Date.now();
    // Do not carry a score into a new daily leaderboard or past the end of its event.
    if (new Date(now).toISOString().slice(0, 10) !== day || now >= endUtc) return false;
    return await n.submitScore(leaderboardId, Math.max(0, Math.min(100, Math.round(score))));
  } catch { return false; }
}

/** Report endings collected across all games, retrying reports that fail. */
export async function syncEndingAchievements(c: EndingsCollection, allowAuthentication = false): Promise<void> {
  const n = getNative();
  if (!n) return;
  try {
    const progress = endingAchievementProgress(c);
    if (!progress.length) return;
    if (!n.isAuthenticated()) {
      if (!allowAuthentication || !(await authenticateGameCenterForAchievement())) return;
    }
    for (const item of progress) {
      if ((reportedProgress.get(item.id) ?? 0) >= item.percent) continue;
      reportedProgress.set(item.id, item.percent);
      try {
        const ok = await n.reportAchievement(item.id, item.percent);
        if (!ok) reportedProgress.delete(item.id);
      } catch {
        reportedProgress.delete(item.id);
      }
    }
  } catch { /* Never interrupt play. */ }
}
