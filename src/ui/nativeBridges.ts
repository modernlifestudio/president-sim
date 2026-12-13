import { type PurchaseAdapter, FULL_UNLOCK_PRODUCT_ID } from '../engine/entitlements';
import type { CloudKV } from '../engine/cloudSync';
/**
 * Pure adapters over the native StoreKit (react-native-iap) and iCloud KVS (NSUbiquitousKeyValueStore) modules.
 * They take the native module as an argument so they can be tested without a device, and they never throw.
 */
export interface IapModule {
  initConnection(): Promise<unknown>;
  getProducts(o: { skus: string[] }): Promise<{ productId: string; localizedPrice?: string }[]>;
  requestPurchase(o: { sku: string; andDangerouslyFinishTransactionAutomaticallyIOS?: boolean }): Promise<unknown>;
  finishTransaction(o: { purchase: unknown; isConsumable?: boolean }): Promise<unknown>;
  getAvailablePurchases(): Promise<{ productId: string }[]>;
}
export function storeKitAdapter(rn: IapModule, productId = FULL_UNLOCK_PRODUCT_ID): PurchaseAdapter {
  let connected = false;
  const connect = async () => { if (connected) return true; try { await rn.initConnection(); connected = true; return true; } catch { return false; } };
  return {
    isAvailable: connect,
    priceLabel: async () => { if (!(await connect())) return null; try { const p = (await rn.getProducts({ skus: [productId] }))?.find((x) => x.productId === productId); return p?.localizedPrice || null; } catch { return null; } },
    prices: async (ids) => { const out: Record<string, string | null> = {}; if (!(await connect())) return out; try { for (const p of (await rn.getProducts({ skus: ids })) ?? []) out[p.productId] = p.localizedPrice || null; } catch { /* keep fallbacks */ } return out; },
    purchase: async (id) => {
      if (!(await connect())) return 'error';
      try {
        await rn.getProducts({ skus: [id] });
        const res = await rn.requestPurchase({ sku: id, andDangerouslyFinishTransactionAutomaticallyIOS: false });
        const p = (Array.isArray(res) ? res[0] : res) as { productId?: string } | undefined;
        if (!p || p.productId !== id) return 'error';
        try { await rn.finishTransaction({ purchase: p, isConsumable: false }); } catch { /* StoreKit re-delivers unfinished transactions on next launch */ }
        return 'purchased';
      } catch (err) { const code = (err as { code?: string })?.code; return code === 'E_USER_CANCELLED' ? 'cancelled' : 'error'; }
    },
    restore: async () => { if (!(await connect())) return []; try { return ((await rn.getAvailablePurchases()) ?? []).map((p) => p.productId).filter((x): x is string => typeof x === 'string'); } catch { return []; } },
  };
}
export interface KVStoreModule { isAvailable(): boolean; getString(key: string): string | null; setString(key: string, value: string): boolean; synchronize(): boolean }
export function iCloudKV(n: KVStoreModule): CloudKV {
  return {
    isAvailable: async () => { try { const ok = n.isAvailable(); if (ok) n.synchronize(); return ok; } catch { return false; } },
    getItem: async (k) => { try { return n.getString(k) ?? null; } catch { return null; } },
    setItem: async (k, v) => { try { n.setString(k, v); } catch { /* offline: next sync retries */ } },
  };
}
export { FULL_UNLOCK_PRODUCT_ID };
