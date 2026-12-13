import { Platform } from 'react-native';
import type { BriefNativeModule } from '../../modules/brief-native';
/** Native-safe wrappers: no-ops on web, Expo Go and tests. */
function mod(): BriefNativeModule | null { if (Platform.OS !== 'ios') return null; try { return (require('../../modules/brief-native').BriefNative as BriefNativeModule | null) ?? null; } catch { return null; } }
export const nativeAvailable = () => !!mod();
export async function requestReview(): Promise<boolean> { const m = mod(); if (!m) return false; try { return await m.requestReview(); } catch { return false; } }
export async function enableDailyReminder(hour: number, title: string, body: string): Promise<'scheduled' | 'denied' | 'unavailable'> { const m = mod(); if (!m) return 'unavailable'; try { const ok = await m.requestNotificationPermission(); if (!ok) return 'denied'; await m.scheduleDaily(hour, 0, title, body); return 'scheduled'; } catch { return 'unavailable'; } }
export function disableDailyReminder() { const m = mod(); if (!m) return; try { m.cancelReminders(); } catch { /* ignore */ } }
