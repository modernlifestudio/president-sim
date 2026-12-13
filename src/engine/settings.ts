import type { StorageAdapter } from './save';
import type { Difficulty, GameState } from './types';
/** App-level settings (separate from save games). */
export type ThemeMode = 'daylight' | 'oval' | 'system';
export interface AppSettings { haptics: boolean; sound: boolean; themeMode: ThemeMode; notificationsEnabled: boolean; reminderHour: number; defaultDifficulty: Difficulty; reduceMotion: boolean }
export const DEFAULT_SETTINGS: AppSettings = { haptics: true, sound: true, themeMode: 'daylight', notificationsEnabled: false, reminderHour: 19, defaultDifficulty: 'standard', reduceMotion: false };
const KEY = 'potus-app-settings';
export async function loadSettings(a: StorageAdapter): Promise<AppSettings> { try { const s = await a.getItem(KEY); if (!s) return { ...DEFAULT_SETTINGS }; return sanitizeSettings(JSON.parse(s)); } catch { return { ...DEFAULT_SETTINGS }; } }
export function sanitizeSettings(o: Partial<AppSettings>): AppSettings { const d = DEFAULT_SETTINGS; return { haptics: typeof o.haptics === 'boolean' ? o.haptics : d.haptics, sound: typeof o.sound === 'boolean' ? o.sound : d.sound, themeMode: o.themeMode === 'oval' || o.themeMode === 'system' || o.themeMode === 'daylight' ? o.themeMode : d.themeMode, notificationsEnabled: o.notificationsEnabled === true, reminderHour: Number.isInteger(o.reminderHour) && o.reminderHour! >= 0 && o.reminderHour! <= 23 ? o.reminderHour! : d.reminderHour, defaultDifficulty: o.defaultDifficulty === 'accessible' || o.defaultDifficulty === 'hardcore' ? o.defaultDifficulty : 'standard', reduceMotion: o.reduceMotion === true }; }
export async function saveSettings(a: StorageAdapter, s: AppSettings) { await a.setItem(KEY, JSON.stringify(sanitizeSettings(s))); }
/** Reminder copy for local notifications: a concrete open loop, never guilt. */
export function reminderText(g: GameState | null): { title: string; body: string } {
  if (!g) return { title: 'The Oval Office is waiting', body: 'Your administration is ready for its next month.' };
  const x = g as GameState & { b3?: { fiscal?: { shutdownActive?: boolean; approvedFy?: number }; security?: { wars?: { ended?: boolean }[] } } };
  if (x.b3?.fiscal?.shutdownActive) return { title: 'The government is shut down', body: 'Federal workers are furloughed. Get a deal through Congress.' };
  if (x.b3?.security?.wars?.some((w) => !w.ended)) return { title: 'Situation Room update', body: 'Your generals need a decision on the war.' };
  if (g.inbox.length) return { title: g.inbox.length + ' decisions on your desk', body: 'Your Chief of Staff has items waiting for your signature.' };
  if (x.b3?.fiscal?.approvedFy !== undefined && x.b3.fiscal.approvedFy < g.year + 1 && g.month >= 6) return { title: 'Budget deadline approaching', body: 'FY' + (g.year + 1) + ' funding runs out on October 1. Get a budget through Congress.' };
  const toElection = g.month <= 11 && g.year % 2 === 0 ? 11 - g.month : -1;
  if (toElection >= 0 && toElection <= 3) return { title: toElection === 0 ? 'Election month' : 'Election Day in ' + toElection + ' month' + (toElection === 1 ? '' : 's'), body: 'Check your swing states and the Election Office before voters decide.' };
  return { title: 'A new month in Washington', body: 'Approval is ' + Math.round(g.approval) + '%. See what your next move does.' };
}
export const SUPPORT = { email: 'hello@modernlife.studio', privacyUrl: 'https://modernlife.studio/president-sim-privacy-policy/', termsUrl: 'https://modernlife.studio/terms/', appStoreId: '6846552727' };
