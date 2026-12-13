import { requireOptionalNativeModule } from 'expo-modules-core';
export interface BriefNativeModule { requestReview(): Promise<boolean>; requestNotificationPermission(): Promise<boolean>; scheduleDaily(hour: number, minute: number, title: string, body: string): Promise<boolean>; cancelReminders(): boolean; }
/** Null on web, in tests, or in any build without the native module. */
export const BriefNative = requireOptionalNativeModule<BriefNativeModule>('BriefNative');
