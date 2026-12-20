import { requireOptionalNativeModule } from 'expo-modules-core';

export type GameCenterDashboardState = 'default' | 'leaderboards' | 'achievements';

export interface GameCenterNative {
  authenticate(): Promise<boolean>;
  isAuthenticated(): boolean;
  setAccessPointVisible(visible: boolean): void;
  reportAchievement(identifier: string, percentComplete: number): Promise<boolean>;
  submitScore(leaderboardId: string, score: number): Promise<boolean>;
  showDashboard(state: GameCenterDashboardState): Promise<boolean>;
}

/** Null on Android, web, in tests, or in any build without the iOS GameCenter native module. */
export const GameCenterNativeModule = requireOptionalNativeModule<GameCenterNative>('GameCenter');
