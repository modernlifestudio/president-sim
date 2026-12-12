import { Platform } from 'react-native';
import { type CloudKV, noopCloud } from '../engine/cloudSync';
import { iCloudKV, type KVStoreModule } from './nativeBridges';
/** iCloud Key-Value Storage (NSUbiquitousKeyValueStore) through the local Expo module in modules/icloud-kvstore. Falls back to a no-op in Expo Go, web and tests. */
export function getCloud(): CloudKV {
  if (Platform.OS !== 'ios') return noopCloud;
  try { const n = require('../../modules/icloud-kvstore').ICloudKVStore as KVStoreModule | null; return n ? iCloudKV(n) : noopCloud; } catch { return noopCloud; }
}
