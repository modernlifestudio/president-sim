import type { GameState, GameSettings, ScenarioId, GameMode, Difficulty } from './types';
import type { StorageAdapter } from './save';
/** One-time, non-consumable Full Game unlock. No subscriptions, no ads. */
export const FULL_UNLOCK_PRODUCT_ID = 'com.modernlifestudio.presidentsim.fullunlock';
/** The free tier is the opening of the Grand Campaign (Ordinary Citizen start, Career Mode) up to the end of a first presidential term. */
export const FREE_SCENARIOS: ScenarioId[] = ['citizen'];
export const FREE_MODES: GameMode[] = ['career'];
export const FREE_DIFFICULTIES: Difficulty[] = ['accessible', 'standard'];
/** Free players get the Grand Campaign up to the end of a first presidential term (48 months as President), or 12 years of career climb. */
export const FREE_TURN_LIMIT = 144; export const FREE_PRESIDENT_MONTHS = 48;
export const UNLOCK_VALUE = ['The complete Grand Campaign: second terms and your full Presidential Legacy', 'All 7 Quick-Start Scenarios, including Senator, Governor, Candidate and National Crisis', 'All 8 modes, including Hardcore Realism, Sandbox, Historical and Custom Party', 'Unlimited multi-term careers and second terms', 'Every future content update, free', 'One payment. No ads, no subscriptions, ever'];
export interface Entitlements { fullUnlock: boolean; purchasedAt?: number; source?: 'purchase' | 'restore' | 'promo' }
export const FREE_ENTITLEMENTS: Entitlements = { fullUnlock: false };
const KEY = 'potus-entitlements';
export async function loadEntitlements(a: StorageAdapter): Promise<Entitlements> { try { const s = await a.getItem(KEY); if (!s) return { ...FREE_ENTITLEMENTS }; const o = JSON.parse(s); return { fullUnlock: o.fullUnlock === true, purchasedAt: o.purchasedAt, source: o.source }; } catch { return { ...FREE_ENTITLEMENTS }; } }
export async function saveEntitlements(a: StorageAdapter, e: Entitlements) { await a.setItem(KEY, JSON.stringify(e)); }
export function isScenarioLocked(e: Entitlements, s: ScenarioId) { return !e.fullUnlock && !FREE_SCENARIOS.includes(s); }
export function isModeLocked(e: Entitlements, m: GameMode) { return !e.fullUnlock && !FREE_MODES.includes(m); }
export function isDifficultyLocked(e: Entitlements, d: Difficulty) { return !e.fullUnlock && !FREE_DIFFICULTIES.includes(d); }
/** Validates a new-game request against entitlements; returns null if allowed, or the reason it is locked. */
export function lockReason(e: Entitlements, s: Partial<GameSettings> & { scenario: ScenarioId }): string | null {
  if (isScenarioLocked(e, s.scenario)) return 'This starting scenario is part of the Full Game.';
  if (s.mode && isModeLocked(e, s.mode)) return 'This mode is part of the Full Game.';
  if (s.difficulty && isDifficultyLocked(e, s.difficulty)) return 'Hardcore difficulty is part of the Full Game.';
  return null;
}
/** True when a free campaign has reached the end of the free tier. */
export function freeLimitReached(g: GameState): boolean { if (g.settings.fullGameUnlocked) return false; return g.turn >= FREE_TURN_LIMIT || g.monthsAsPresident >= FREE_PRESIDENT_MONTHS; }
export function applyEntitlements(g: GameState, e: Entitlements) { g.settings.fullGameUnlocked = e.fullUnlock; }
export type PurchaseResult = 'purchased' | 'restored' | 'cancelled' | 'unavailable' | 'error' | 'nothing-to-restore';
/** Store bridge. The native StoreKit / Play Billing implementation plugs in here; the game never crashes if it is missing. */
export interface PurchaseAdapter { isAvailable(): Promise<boolean>; priceLabel(): Promise<string | null>; purchase(productId: string): Promise<'purchased' | 'cancelled' | 'error'>; restore(): Promise<string[]> }
export const unavailableAdapter: PurchaseAdapter = { isAvailable: async () => false, priceLabel: async () => null, purchase: async () => 'error', restore: async () => [] };
export async function buyFullGame(adapter: PurchaseAdapter, store: StorageAdapter): Promise<{ result: PurchaseResult; ent: Entitlements }> {
  const cur = await loadEntitlements(store); if (cur.fullUnlock) return { result: 'purchased', ent: cur };
  try { if (!(await adapter.isAvailable())) return { result: 'unavailable', ent: cur }; const r = await adapter.purchase(FULL_UNLOCK_PRODUCT_ID);
    if (r === 'purchased') { const ent: Entitlements = { fullUnlock: true, purchasedAt: Date.now(), source: 'purchase' }; await saveEntitlements(store, ent); return { result: 'purchased', ent }; }
    return { result: r, ent: cur }; } catch { return { result: 'error', ent: cur }; }
}
export async function restorePurchases(adapter: PurchaseAdapter, store: StorageAdapter): Promise<{ result: PurchaseResult; ent: Entitlements }> {
  const cur = await loadEntitlements(store);
  try { if (!(await adapter.isAvailable())) return { result: 'unavailable', ent: cur }; const owned = await adapter.restore();
    if (owned.includes(FULL_UNLOCK_PRODUCT_ID)) { const ent: Entitlements = { fullUnlock: true, purchasedAt: Date.now(), source: 'restore' }; await saveEntitlements(store, ent); return { result: 'restored', ent }; }
    return { result: 'nothing-to-restore', ent: cur }; } catch { return { result: 'error', ent: cur }; }
}
export function mockAdapter(opts: { available?: boolean; outcome?: 'purchased' | 'cancelled' | 'error'; owned?: string[]; throws?: boolean } = {}): PurchaseAdapter {
  return { isAvailable: async () => opts.available ?? true, priceLabel: async () => '£4.99', purchase: async () => { if (opts.throws) throw new Error('store failure'); return opts.outcome ?? 'purchased'; }, restore: async () => { if (opts.throws) throw new Error('store failure'); return opts.owned ?? []; } };
}
