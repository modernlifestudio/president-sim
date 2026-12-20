import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
import * as E from '../src/engine';
import {
  GAME_CENTER_ACHIEVEMENTS,
  GAME_CENTER_LEADERBOARD_ID,
  evaluateGameCenterAchievements,
  isEndOfTermApprovalEligible,
  authenticateGameCenter,
  openGameCenterDashboard,
  syncGameCenter,
} from '../src/ui/gameCenter';

describe('President Sim Game Center integration', () => {
  it('enables entitlement and local module and defines 7 achievements <= 1000 pts', () => {
    const j = JSON.parse(readFileSync('app.json', 'utf8'));
    expect(j.expo.ios.entitlements['com.apple.developer.game-center']).toBe(true);
    expect(readFileSync('modules/game-center/expo-module.config.json', 'utf8')).toContain('GameCenterModule');
    expect(GAME_CENTER_ACHIEVEMENTS.length).toBe(7);
    const total = GAME_CENTER_ACHIEVEMENTS.reduce((s, a) => s + a.points, 0);
    expect(total).toBe(575);
    expect(total).toBeLessThanOrEqual(1000);
    for (const a of GAME_CENTER_ACHIEVEMENTS) {
      expect(a.points).toBeGreaterThan(0);
      expect(a.points).toBeLessThanOrEqual(100);
    }
    expect(GAME_CENTER_LEADERBOARD_ID).toBe('presidentsim_end_of_term_approval');
  });

  it('triggers real achievements and end-of-term leaderboard eligibility from GameState', () => {
    const g = E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'OH', difficulty: 'standard', seed: 7, fullGameUnlocked: true });
    expect(evaluateGameCenterAchievements(g).find((x) => x.id === 'presidentsim_sworn_in')?.percent).toBe(100);
    expect(isEndOfTermApprovalEligible(g)).toBe(false);

    g.monthsAsPresident = 48;
    g.stats.crisesResolved = 1;
    g.economy.deficit = -10;
    g.approval = 62;
    g.termsWonPresident = 2;
    expect(isEndOfTermApprovalEligible(g)).toBe(true);

    const map = new Map(evaluateGameCenterAchievements(g).map((x) => [x.id, x.percent]));
    expect(map.get('presidentsim_first_100_days')).toBe(100);
    expect(map.get('presidentsim_crisis_manager')).toBe(100);
    expect(map.get('presidentsim_balanced_books')).toBe(100);
    expect(map.get('presidentsim_steady_approval')).toBe(100);
    expect(map.get('presidentsim_reelected')).toBe(100);
    expect(map.get('presidentsim_two_full_terms')).toBe(50);
  });

  it('degrades to safe no-ops on non-iOS platforms', async () => {
    expect(await authenticateGameCenter()).toBe(false);
    expect(await openGameCenterDashboard('default')).toBe(false);
    const g = E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'OH', difficulty: 'standard', seed: 7, fullGameUnlocked: true });
    await expect(syncGameCenter(g)).resolves.toBeUndefined();
  });
});
