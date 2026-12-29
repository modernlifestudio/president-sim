import type { GameState, GameSettings, ScenarioId, GameMode, Difficulty } from './types';
import type { StorageAdapter } from './save';
/** One-time, non-consumable Full Game unlock. No subscriptions, no ads. */
export const FULL_UNLOCK_PRODUCT_ID = 'com.modernlifestudio.presidentsim.fullunlock';
/** The free tier is the opening of the Grand Campaign (Ordinary Citizen start, Career Mode) up to the end of a first presidential term. */
/** Build 4: the Career Climb (citizen start, Career Mode) is a paid Full Unlock feature. */
export const FREE_SCENARIOS: ScenarioId[] = ['president'];
export const FREE_MODES: GameMode[] = ['presidential'];
export const FREE_DIFFICULTIES: Difficulty[] = ['accessible', 'standard'];
/** Free players get their first two years as President (24 months, through the Midterms), or 12 years of career climb. */
export const FREE_TURN_LIMIT = 144; export const FREE_PRESIDENT_MONTHS = 24;
export const UNLOCK_VALUE = ['Career Climb: rise from citizen to Congress, the Senate or a governorship, then the White House', 'Your full four-year term: re-election campaign and Election Night', 'A second term, then endorse a successor and keep governing', 'Crisis Mode: start in a bank run and a port shutdown', 'Free updates to the Full Game', 'One payment. No ads, no subscriptions, ever'];
/** 1.1.0: Challenge Pass, a separate non-consumable. Unlocks the 7-day Daily Crisis archive, Hard mode and the pass badge. */
export const CHALLENGE_PASS_PRODUCT_ID = 'com.modernlifestudio.presidentsim.challengepass';
export const ELECTION_NIGHT_PRODUCT_ID = 'com.modernlifestudio.presidentsim.electionnight';
export interface Entitlements { fullUnlock: boolean; challengePass?: boolean; electionNight?: boolean; purchasedAt?: number; source?: 'purchase' | 'restore' | 'promo'; scenarioPacks?: string[] }
export const FREE_ENTITLEMENTS: Entitlements = { fullUnlock: false };
const KEY = 'potus-entitlements';
export async function loadEntitlements(a: StorageAdapter): Promise<Entitlements> { try { const s = await a.getItem(KEY); if (!s) return { ...FREE_ENTITLEMENTS }; const o = JSON.parse(s); return { fullUnlock: o.fullUnlock === true, challengePass: o.challengePass === true, ...(o.electionNight === true ? { electionNight: true } : {}), purchasedAt: o.purchasedAt, source: o.source, scenarioPacks: Array.isArray(o.scenarioPacks) ? o.scenarioPacks.filter((x: unknown) => typeof x === 'string') : [] }; } catch { return { ...FREE_ENTITLEMENTS }; } }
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
export function isCareerLocked(e: Entitlements) { return !e.fullUnlock; }
export const CAREER_BADGE = 'Pro · Full Unlock';
/** Build 7: an owned scenario pack that is still in progress plays on past the free two years (to the end of the first term), so a pack bought without the Full Game is never cut off mid-mission. */
export const SCENARIO_FREE_PRESIDENT_MONTHS = 48;
export function scenarioExtends(g: GameState): boolean { const sc = (g as unknown as { b3?: { scenario?: { completed?: boolean } | null } }).b3?.scenario; return !!sc && sc.completed !== true && g.monthsAsPresident < SCENARIO_FREE_PRESIDENT_MONTHS; }
export function freeLimitReached(g: GameState): boolean { if (g.settings.fullGameUnlocked) return false; if (!FREE_SCENARIOS.includes(g.settings.scenario)) return true; if (g.turn >= FREE_TURN_LIMIT) return true; if (g.monthsAsPresident >= FREE_PRESIDENT_MONTHS) return !scenarioExtends(g); return false; }
export function applyEntitlements(g: GameState, e: Entitlements) { g.settings.fullGameUnlocked = e.fullUnlock; }
export type PurchaseResult = 'purchased' | 'restored' | 'cancelled' | 'unavailable' | 'error' | 'nothing-to-restore';
/** Store bridge. The native StoreKit / Play Billing implementation plugs in here; the game never crashes if it is missing. */
export interface PurchaseAdapter { isAvailable(): Promise<boolean>; priceLabel(): Promise<string | null>; prices?(ids: string[]): Promise<Record<string, string | null>>; purchase(productId: string): Promise<'purchased' | 'cancelled' | 'error'>; restore(): Promise<string[]> }
export const unavailableAdapter: PurchaseAdapter = { isAvailable: async () => false, priceLabel: async () => null, purchase: async () => 'error', restore: async () => [] };
export async function buyFullGame(adapter: PurchaseAdapter, store: StorageAdapter): Promise<{ result: PurchaseResult; ent: Entitlements }> {
  const cur = await loadEntitlements(store); if (cur.fullUnlock) return { result: 'purchased', ent: cur };
  try { if (!(await adapter.isAvailable())) return { result: 'unavailable', ent: cur }; const r = await adapter.purchase(FULL_UNLOCK_PRODUCT_ID);
    if (r === 'purchased') { const ent: Entitlements = { fullUnlock: true, ...(cur.electionNight ? { electionNight: true } : {}), challengePass: cur.challengePass, purchasedAt: Date.now(), source: 'purchase', scenarioPacks: cur.scenarioPacks }; await saveEntitlements(store, ent); return { result: 'purchased', ent }; }
    return { result: r, ent: cur }; } catch { return { result: 'error', ent: cur }; }
}
export async function restorePurchases(adapter: PurchaseAdapter, store: StorageAdapter): Promise<{ result: PurchaseResult; ent: Entitlements }> {
  const cur = await loadEntitlements(store);
  try { if (!(await adapter.isAvailable())) return { result: 'unavailable', ent: cur }; const owned = await adapter.restore();
    const packs = packsFromProducts(owned); if (packs.length) { cur.scenarioPacks = Array.from(new Set([...(cur.scenarioPacks ?? []), ...packs])); await saveEntitlements(store, cur); }
    if (owned.includes(CHALLENGE_PASS_PRODUCT_ID) && !cur.challengePass) { cur.challengePass = true; await saveEntitlements(store, cur); }
    if (owned.includes(ELECTION_NIGHT_PRODUCT_ID) && !cur.electionNight) { cur.electionNight = true; await saveEntitlements(store, cur); }
    if (owned.includes(FULL_UNLOCK_PRODUCT_ID)) { const ent: Entitlements = { fullUnlock: true, ...(cur.electionNight ? { electionNight: true } : {}), challengePass: cur.challengePass, purchasedAt: Date.now(), source: 'restore', scenarioPacks: cur.scenarioPacks }; await saveEntitlements(store, ent); return { result: 'restored', ent }; }
    if (owned.includes(CHALLENGE_PASS_PRODUCT_ID) || owned.includes(ELECTION_NIGHT_PRODUCT_ID)) return { result: 'restored', ent: cur };
    return { result: packs.length ? 'restored' : 'nothing-to-restore', ent: cur }; } catch { return { result: 'error', ent: cur }; }
}
export function mockAdapter(opts: { available?: boolean; outcome?: 'purchased' | 'cancelled' | 'error'; owned?: string[]; throws?: boolean } = {}): PurchaseAdapter {
  return { isAvailable: async () => opts.available ?? true, priceLabel: async () => '£4.99', purchase: async () => { if (opts.throws) throw new Error('store failure'); return opts.outcome ?? 'purchased'; }, restore: async () => { if (opts.throws) throw new Error('store failure'); return opts.owned ?? []; } };
}

/* ---------- Build 3: paid Scenario Packs (separate non-consumables on top of the Full Game) ---------- */
import { SCENARIO_PRODUCTS, SCENARIO_BUNDLE_PRODUCT, type ScenarioPackId } from './build3';
export const ALL_PACKS: ScenarioPackId[] = ['greenland', 'debt_crisis', 'pacific_flashpoint'];
export const ALL_PRODUCT_IDS = [FULL_UNLOCK_PRODUCT_ID, CHALLENGE_PASS_PRODUCT_ID, ...ALL_PACKS.map((p) => SCENARIO_PRODUCTS[p]), SCENARIO_BUNDLE_PRODUCT, ELECTION_NIGHT_PRODUCT_ID];
export function packsFromProducts(ids: string[]): ScenarioPackId[] { if (ids.includes(SCENARIO_BUNDLE_PRODUCT)) return [...ALL_PACKS]; return ALL_PACKS.filter((p) => ids.includes(SCENARIO_PRODUCTS[p])); }
/** preview: dev/TestFlight-only unlock so all three packs can be tested before Sandbox purchase. Must be false in App Store builds. */
export function isPackUnlocked(e: Entitlements, id: ScenarioPackId, opts: { preview?: boolean } = {}) { return opts.preview === true || (e.scenarioPacks ?? []).includes(id); }
export async function buyScenarioPack(adapter: PurchaseAdapter, store: StorageAdapter, pack: ScenarioPackId | 'bundle'): Promise<{ result: PurchaseResult; ent: Entitlements }> {
  const cur = await loadEntitlements(store); const productId = pack === 'bundle' ? SCENARIO_BUNDLE_PRODUCT : SCENARIO_PRODUCTS[pack];
  try { if (!(await adapter.isAvailable())) return { result: 'unavailable', ent: cur }; const r = await adapter.purchase(productId);
    if (r === 'purchased') { const ent: Entitlements = { ...cur, scenarioPacks: Array.from(new Set([...(cur.scenarioPacks ?? []), ...packsFromProducts([productId])])) }; await saveEntitlements(store, ent); return { result: 'purchased', ent }; }
    return { result: r, ent: cur }; } catch { return { result: 'error', ent: cur }; }
}

/** 1.1.0: buy the Challenge Pass. Does not change the Full Game unlock or scenario packs. */
export function hasChallengePass(e: Entitlements): boolean { return e.challengePass === true; }
export async function buyChallengePass(adapter: PurchaseAdapter, store: StorageAdapter): Promise<{ result: PurchaseResult; ent: Entitlements }> {
  const cur = await loadEntitlements(store); if (cur.challengePass) return { result: 'purchased', ent: cur };
  try { if (!(await adapter.isAvailable())) return { result: 'unavailable', ent: cur }; const r = await adapter.purchase(CHALLENGE_PASS_PRODUCT_ID);
    if (r === 'purchased') { const ent: Entitlements = { ...cur, challengePass: true }; await saveEntitlements(store, ent); return { result: 'purchased', ent }; }
    return { result: r, ent: cur }; } catch { return { result: 'error', ent: cur }; }
}

/** 1.3.0: Election Night party mode is a separate non-consumable. */
export function hasElectionNight(e: Pick<Entitlements, 'electionNight'> | null | undefined): boolean { return e?.electionNight === true; }
export async function buyElectionNight(adapter: PurchaseAdapter, store: StorageAdapter): Promise<{ result: PurchaseResult; ent: Entitlements }> {
  const cur = await loadEntitlements(store); if (cur.electionNight) return { result: 'purchased', ent: cur };
  try {
    if (!(await adapter.isAvailable())) return { result: 'unavailable', ent: cur };
    const r = await adapter.purchase(ELECTION_NIGHT_PRODUCT_ID);
    if (r === 'purchased') {
      const latest = await loadEntitlements(store);
      const ent: Entitlements = { ...latest, electionNight: true };
      await saveEntitlements(store, ent); return { result: 'purchased', ent };
    }
    return { result: r, ent: cur };
  } catch { return { result: 'error', ent: cur }; }
}
