import { requireOptionalNativeModule } from 'expo-modules-core';
export type NotificationPermission = 'granted' | 'denied' | 'undetermined';
export interface BriefNativeModule { requestReview(): Promise<boolean>; notificationPermission?(): Promise<NotificationPermission>; openSystemSettings?(): Promise<boolean>; openInAppBrowser?(url: string): Promise<boolean>; requestNotificationPermission(): Promise<boolean>; scheduleDaily(hour: number, minute: number, title: string, body: string): Promise<boolean>; cancelReminders(): boolean; scheduleDailyCrisis?(hour: number, minute: number, title: string, body: string): Promise<boolean>; cancelDailyCrisis?(): boolean; }
/** Null on web, in tests, or in any build without the native module. */
export const BriefNative = requireOptionalNativeModule<BriefNativeModule>('BriefNative');
