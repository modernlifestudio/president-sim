import { requireOptionalNativeModule } from 'expo-modules-core';
export interface ICloudKVStoreNative { isAvailable(): boolean; getString(key: string): string | null; setString(key: string, value: string): boolean; synchronize(): boolean; }
/** Null on web, in tests, or in any build without the native module. */
export const ICloudKVStore = requireOptionalNativeModule<ICloudKVStoreNative>('ICloudKVStore');
