import { NativeModules, Platform } from 'react-native';
import { type CloudKV, noopCloud } from '../engine/cloudSync';
/** iCloud Key-Value Storage bridge (NSUbiquitousKeyValueStore), exposed by a native module named PresidentSimCloud in device builds. Falls back to a no-op in Expo Go, simulators without iCloud, web and tests. */
type NativeCloud = { isAvailable(): Promise<boolean>; getString(k: string): Promise<string | null>; setString(k: string, v: string): Promise<void> };
export function getCloud(): CloudKV {
  const n = (NativeModules as Record<string, unknown>).PresidentSimCloud as NativeCloud | undefined;
  if (!n || Platform.OS !== 'ios') return noopCloud;
  return { isAvailable: async () => { try { return await n.isAvailable(); } catch { return false; } }, getItem: async (k) => { try { return await n.getString(k); } catch { return null; } }, setItem: async (k, v) => { try { await n.setString(k, v); } catch { /* offline: next sync retries */ } } };
}
