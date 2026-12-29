import { readStorefrontSafely } from '../engine/conversion';
import { NativeModules, Platform } from 'react-native';
import { type PurchaseAdapter, unavailableAdapter } from '../engine/entitlements';
import { storeKitAdapter, type IapModule } from './nativeBridges';
/**
 * Native StoreKit bridge through react-native-iap. It is loaded only when its native module is linked (device and
 * TestFlight builds). In Expo Go, the simulator without StoreKit, web previews and tests, the game falls back to an
 * adapter that reports "unavailable" instead of crashing.
 */
function storeKit(): IapModule | null {
  try {
    if (Platform.OS !== 'ios') return null;
    if (!NativeModules.RNIapIos && !NativeModules.RNIapIosSk2) return null;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('react-native-iap') as IapModule;
  } catch { return null; }
}
export function getPurchaseAdapter(): PurchaseAdapter { const rn = storeKit(); return rn ? storeKitAdapter(rn) : unavailableAdapter; }

export async function loadStorefront(): Promise<string | null> {
  return readStorefrontSafely(async () => {
    if (Platform.OS !== 'ios') return null;
    const rn = storeKit() as (IapModule & { getStorefront?: () => Promise<string> }) | null;
    if (!rn?.getStorefront) return null;
    return await rn.getStorefront();
  });
}
