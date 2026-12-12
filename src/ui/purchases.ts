import { NativeModules, Platform } from 'react-native';
import { type PurchaseAdapter, unavailableAdapter, FULL_UNLOCK_PRODUCT_ID } from '../engine/entitlements';
/**
 * StoreKit / Play Billing bridge. When a native in-app purchase module is linked in a development or production build
 * (exposed as NativeModules.PresidentSimStore with isAvailable/getPrice/purchase/restore), it is used. In Expo Go, the
 * simulator, web previews or offline, the game falls back to an adapter that reports "unavailable" instead of crashing.
 */
type NativeStore = { isAvailable(): Promise<boolean>; getPrice(id: string): Promise<string | null>; purchase(id: string): Promise<'purchased' | 'cancelled' | 'error'>; restore(): Promise<string[]> };
export function getPurchaseAdapter(): PurchaseAdapter {
  const native = (NativeModules as Record<string, unknown>).PresidentSimStore as NativeStore | undefined;
  if (!native || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return unavailableAdapter;
  return {
    isAvailable: async () => { try { return await native.isAvailable(); } catch { return false; } },
    priceLabel: async () => { try { return await native.getPrice(FULL_UNLOCK_PRODUCT_ID); } catch { return null; } },
    purchase: async (id) => { try { return await native.purchase(id); } catch { return 'error'; } },
    restore: async () => { try { return await native.restore(); } catch { return []; } },
  };
}
