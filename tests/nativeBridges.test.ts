import * as E from '../src/engine';
import { storeKitAdapter, iCloudKV, type IapModule, type KVStoreModule } from '../src/ui/nativeBridges';
import { syncAll, CLOUD_BUDGET_BYTES } from '../src/engine/cloudSync';
const ID = E.FULL_UNLOCK_PRODUCT_ID;
function fakeIap(o: { connect?: boolean; price?: string; buy?: 'ok' | 'cancel' | 'fail' | 'wrong'; owned?: string[]; finishThrows?: boolean } = {}) {
  const calls: string[] = [];
  const rn: IapModule = {
    initConnection: async () => { calls.push('init'); if (o.connect === false) throw new Error('no store'); return true; },
    getProducts: async ({ skus }) => { calls.push('products'); return o.price === undefined ? [] : skus.map((productId) => ({ productId, localizedPrice: o.price })); },
    requestPurchase: async ({ sku, andDangerouslyFinishTransactionAutomaticallyIOS }) => { calls.push('buy:' + sku + ':' + andDangerouslyFinishTransactionAutomaticallyIOS); if (o.buy === 'cancel') throw Object.assign(new Error('x'), { code: 'E_USER_CANCELLED' }); if (o.buy === 'fail') throw new Error('boom'); return [{ productId: o.buy === 'wrong' ? 'other' : sku, transactionId: 't1' }]; },
    finishTransaction: async () => { calls.push('finish'); if (o.finishThrows) throw new Error('later'); return true; },
    getAvailablePurchases: async () => (o.owned ?? []).map((productId) => ({ productId })),
  };
  return { rn, calls };
}
describe('StoreKit bridge (react-native-iap)', () => {
  it('uses the aligned product id', () => { expect(ID).toBe('com.modernlifestudio.presidentsim.fullunlock'); });
  it('fetches the localized price, with null fallback', async () => { expect(await storeKitAdapter(fakeIap({ price: '£4.99' }).rn).priceLabel()).toBe('£4.99'); expect(await storeKitAdapter(fakeIap().rn).priceLabel()).toBeNull(); expect(await storeKitAdapter(fakeIap({ connect: false, price: '£4.99' }).rn).priceLabel()).toBeNull(); });
  it('purchases, finishes the transaction and unlocks', async () => { const f = fakeIap({ price: '£4.99' }); const s = E.memoryAdapter(); const r = await E.buyFullGame(storeKitAdapter(f.rn), s); expect(r.result).toBe('purchased'); expect((await E.loadEntitlements(s)).fullUnlock).toBe(true); expect(f.calls).toContain('buy:' + ID + ':false'); expect(f.calls).toContain('finish'); expect(f.calls.filter((c) => c === 'init').length).toBe(1); });
  it('still unlocks if finishing is deferred', async () => { expect((await E.buyFullGame(storeKitAdapter(fakeIap({ finishThrows: true }).rn), E.memoryAdapter())).result).toBe('purchased'); });
  it('maps cancel, failure, wrong product and no store', async () => { for (const [buy, want] of [['cancel', 'cancelled'], ['fail', 'error'], ['wrong', 'error']] as const) { const s = E.memoryAdapter(); const r = await E.buyFullGame(storeKitAdapter(fakeIap({ buy }).rn), s); expect(r.result).toBe(want); expect(r.ent.fullUnlock).toBe(false); } expect((await E.buyFullGame(storeKitAdapter(fakeIap({ connect: false }).rn), E.memoryAdapter())).result).toBe('unavailable'); });
  it('restores a previous purchase', async () => { const s = E.memoryAdapter(); expect((await E.restorePurchases(storeKitAdapter(fakeIap({ owned: ['x', ID] }).rn), s)).result).toBe('restored'); expect((await E.loadEntitlements(s)).fullUnlock).toBe(true); expect((await E.restorePurchases(storeKitAdapter(fakeIap({ owned: [] }).rn), E.memoryAdapter())).result).toBe('nothing-to-restore'); });
});
function fakeKV(available = true, throws = false) { const m = new Map<string, string>(); let syncs = 0; const n: KVStoreModule = { isAvailable: () => { if (throws) throw new Error('x'); return available; }, getString: (k) => { if (throws) throw new Error('x'); return m.get(k) ?? null; }, setString: (k, v) => { if (throws) throw new Error('x'); m.set(k, v); return true; }, synchronize: () => { syncs++; return true; } }; return { n, m, syncs: () => syncs }; }
describe('iCloud KVS bridge (NSUbiquitousKeyValueStore)', () => {
  it('syncs saves, achievements and unlock across two devices', async () => { const kv = fakeKV(); const a = E.memoryAdapter(), b = E.memoryAdapter(); await E.saveSlot(a, 'slot1', E.newGame({ scenario: 'citizen', seed: 9 })); await E.recordLifetime(a, ['first-win']); await E.saveEntitlements(a, { fullUnlock: true, purchasedAt: 1 });
    expect((await syncAll(a, iCloudKV(kv.n))).pushed).toContain('slot1'); expect(kv.syncs()).toBeGreaterThan(0); const r = await syncAll(b, iCloudKV(kv.n)); expect(r.pulled).toContain('slot1'); expect((await E.loadEntitlements(b)).fullUnlock).toBe(true); expect(Object.keys(await E.loadLifetime(b))).toContain('first-win'); const total = [...kv.m.values()].reduce((x, v) => x + v.length, 0); expect(total).toBeLessThanOrEqual(CLOUD_BUDGET_BYTES); });
  it('signed out of iCloud reports unavailable', async () => { expect((await syncAll(E.memoryAdapter(), iCloudKV(fakeKV(false).n))).status).toBe('unavailable'); });
  it('native failures never throw', async () => { const c = iCloudKV(fakeKV(true, true).n); expect(await c.isAvailable()).toBe(false); expect(await c.getItem('k')).toBeNull(); await expect(c.setItem('k', 'v')).resolves.toBeUndefined(); });
});
