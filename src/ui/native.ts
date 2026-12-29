import { Linking, Platform } from 'react-native';
import type { BriefNativeModule } from '../../modules/brief-native';
/** Native-safe wrappers: no-ops on web, Expo Go and tests. */
function mod(): BriefNativeModule | null { if (Platform.OS !== 'ios') return null; try { return (require('../../modules/brief-native').BriefNative as BriefNativeModule | null) ?? null; } catch { return null; } }
export const nativeAvailable = () => !!mod();
export async function requestReview(): Promise<boolean> { const m = mod(); if (!m) return false; try { return await m.requestReview(); } catch { return false; } }
export async function enableDailyReminder(hour: number, title: string, body: string): Promise<'scheduled' | 'denied' | 'unavailable'> { const m = mod(); if (!m) return 'unavailable'; try { const ok = await m.requestNotificationPermission(); if (!ok) return 'denied'; await m.scheduleDaily(hour, 0, title, body); return 'scheduled'; } catch { return 'unavailable'; } }
export function disableDailyReminder() { const m = mod(); if (!m) return; try { m.cancelReminders(); } catch { /* ignore */ } }

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';
/** Reads the current permission without ever asking. */
export async function notificationPermission(): Promise<NotificationPermission> { const m = mod(); if (!m?.notificationPermission) return 'undetermined'; try { return await m.notificationPermission(); } catch { return 'undetermined'; } }
/** Background or hour-change rescheduling: schedules only when permission is already granted. Never shows the iOS dialog. */
export async function rescheduleDailyReminder(hour: number, title: string, body: string): Promise<'scheduled' | 'skipped' | 'unavailable'> { const m = mod(); if (!m) return 'unavailable'; try { if ((await notificationPermission()) !== 'granted') return 'skipped'; await m.scheduleDaily(hour, 0, title, body); return 'scheduled'; } catch { return 'unavailable'; } }
/** Schedules without asking (permission already granted). */
export async function scheduleDailyReminder(hour: number, title: string, body: string): Promise<boolean> { const m = mod(); if (!m) return false; try { await m.scheduleDaily(hour, 0, title, body); return true; } catch { return false; } }
export async function openSystemSettings(): Promise<void> { const m = mod(); try { if (m?.openSystemSettings) { await m.openSystemSettings(); return; } await Linking.openSettings(); } catch { /* ignore */ } }

/** Opens a secure web page in SFSafariViewController inside the iOS app. */
export async function openInAppBrowser(url: string): Promise<boolean> {
  try {
    if (!/^https:\/\//i.test(url)) return false;
    const m = mod();
    if (m?.openInAppBrowser) return await m.openInAppBrowser(url);
    // Web previews, or an older binary without the in-app browser.
    await Linking.openURL(url);
    return true;
  } catch { return false; }
}

/** 1.1.0 Daily Crisis reminder: a separate local notification (identifier daily-crisis) so it never replaces the daily briefing reminder. */
export async function enableDailyCrisisReminder(hour: number, title: string, body: string): Promise<'scheduled' | 'denied' | 'unavailable'> { const m = mod(); if (!m?.scheduleDailyCrisis) return 'unavailable'; try { const perm = await notificationPermission(); if (perm === 'denied') return 'denied'; if (perm !== 'granted') { const ok = await m.requestNotificationPermission(); if (!ok) return 'denied'; } await m.scheduleDailyCrisis(hour, 0, title, body); return 'scheduled'; } catch { return 'unavailable'; } }
/** Reschedules only if permission is already granted. Never shows the iOS dialog. */
export async function rescheduleDailyCrisisReminder(hour: number, title: string, body: string): Promise<boolean> { const m = mod(); if (!m?.scheduleDailyCrisis) return false; try { if ((await notificationPermission()) !== 'granted') return false; return await m.scheduleDailyCrisis(hour, 0, title, body); } catch { return false; } }
export function disableDailyCrisisReminder() { const m = mod(); try { m?.cancelDailyCrisis?.(); } catch { /* ignore */ } }
