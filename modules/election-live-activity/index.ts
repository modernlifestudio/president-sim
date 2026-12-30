import { requireOptionalNativeModule } from 'expo-modules-core';

export interface ElectionLiveActivityNative {
  isAvailable(): boolean;
  start(state: Record<string, unknown>): Promise<boolean>;
  update(state: Record<string, unknown>): Promise<boolean>;
  end(state: Record<string, unknown> | null, keepResult: boolean): Promise<boolean>;
}

/** Null on web, Android, in tests, or in any build without the native module. */
export const ElectionLiveActivityNativeModule = requireOptionalNativeModule<ElectionLiveActivityNative>('ElectionLiveActivity');
