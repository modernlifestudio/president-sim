import { updateLifetime } from './achievements';
import type { StorageAdapter, SlotMeta } from './save';
import { SLOTS, collectGameEndings, deserialize, updateEndingsCollection } from './save';
import { loadLifetime } from './achievements';
/** Cloud key-value store (iCloud NSUbiquitousKeyValueStore on iOS). Only user-generated saves, achievements and unlock state are synced. */
export interface CloudKV { isAvailable(): Promise<boolean>; getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> }
export const noopCloud: CloudKV = { isAvailable: async () => false, getItem: async () => null, setItem: async () => {} };
/** iCloud KVS allows 1 MB in total; we keep a safety margin. */
export const CLOUD_BUDGET_BYTES = 900_000;
export const SYNC_SLOTS = SLOTS.filter((s) => s !== 'autosave');
export interface SyncReport { status: 'synced' | 'unavailable' | 'error'; pushed: string[]; pulled: string[]; skipped: string[]; bytes: number; at: number }
const byteLen = (s: string) => { let b = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b += c < 0x80 ? 1 : c < 0x800 ? 2 : 3; } return b; };
const parse = <T>(s: string | null): T | null => { if (!s) return null; try { return JSON.parse(s) as T; } catch { return null; } };
/** Achievement union: keep every unlock, earliest timestamp wins. */
export function mergeAchievements(a: Record<string, number>, b: Record<string, number>): Record<string, number> { const out: Record<string, number> = { ...a }; for (const [k, t] of Object.entries(b)) out[k] = out[k] ? Math.min(out[k], t) : t; return out; }
/** Unlock state can only be granted by sync, never revoked. */
type EntLike = { fullUnlock: boolean; purchasedAt?: number; scenarioPacks?: string[]; challengePass?: boolean; electionNight?: boolean };
/** Union merge: purchases on either side are never lost (Full Game and every Scenario Pack). */
export function mergeEntitlements(a: EntLike | null, b: EntLike | null): ReturnType<typeof mergeFull> & { scenarioPacks?: string[]; challengePass?: boolean; electionNight?: boolean } { const base = mergeFull(a, b); const packs = Array.from(new Set([...(a?.scenarioPacks ?? []), ...(b?.scenarioPacks ?? [])])).sort(); const pass = !!(a?.challengePass || b?.challengePass); const merged = packs.length ? { ...base, scenarioPacks: packs } : base; const result = pass ? { ...merged, challengePass: true } : merged; return a?.electionNight || b?.electionNight ? { ...result, electionNight: true } : result; }
function mergeFull(a: EntLike | null, b: EntLike | null) { const unlocked = !!(a?.fullUnlock || b?.fullUnlock); const at = [a, b].filter((x) => x?.fullUnlock).map((x) => x!.purchasedAt ?? 0); return { fullUnlock: unlocked, purchasedAt: unlocked ? Math.min(...at) : undefined, source: unlocked ? ('restore' as const) : undefined }; }
/** Last-write-wins on save slots by savedAt timestamp. */
export function newerSide(local: SlotMeta | null, cloud: SlotMeta | null): 'local' | 'cloud' | 'same' | 'none' { if (!local && !cloud) return 'none'; if (!cloud) return 'local'; if (!local) return 'cloud'; return local.savedAt > cloud.savedAt ? 'local' : cloud.savedAt > local.savedAt ? 'cloud' : 'same'; }
export async function syncAll(local: StorageAdapter, cloud: CloudKV, now = Date.now()): Promise<SyncReport> {
  const rep: SyncReport = { status: 'synced', pushed: [], pulled: [], skipped: [], bytes: 0, at: now };
  try {
    if (!(await cloud.isAvailable())) return { ...rep, status: 'unavailable' };
    // achievements and entitlements first (tiny)
    const ach = await updateLifetime(local, parse<Record<string, number>>(await cloud.getItem('potus-achievements')) ?? {});
    const achS = JSON.stringify(ach); await cloud.setItem('potus-achievements', achS); rep.bytes += byteLen(achS);
    const ent = mergeEntitlements(parse(await local.getItem('potus-entitlements')), parse(await cloud.getItem('potus-entitlements')));
    const entS = JSON.stringify(ent); await local.setItem('potus-entitlements', entS); await cloud.setItem('potus-entitlements', entS); rep.bytes += byteLen(entS);
    // save slots, most recent first, within the iCloud budget
    const metas = await Promise.all(SYNC_SLOTS.map(async (s) => ({ s, l: parse<SlotMeta>(await local.getItem('potus-meta:' + s)), c: parse<SlotMeta>(await cloud.getItem('potus-meta:' + s)) })));
    metas.sort((a, b) => Math.max(b.l?.savedAt ?? 0, b.c?.savedAt ?? 0) - Math.max(a.l?.savedAt ?? 0, a.c?.savedAt ?? 0));
    for (const { s, l, c } of metas) {
      const side = newerSide(l, c); if (side === 'none') continue;
      if (side === 'cloud') { const body = await cloud.getItem('potus:' + s); if (body) { await local.setItem('potus:' + s, body); await local.setItem('potus-meta:' + s, JSON.stringify(c)); rep.pulled.push(s); rep.bytes += byteLen(body); try { const pulled = deserialize(body); if (pulled.endings?.reached.length) await collectGameEndings(local, pulled); } catch { /* The save remains available. */ } } continue; }
      const body = await local.getItem('potus:' + s); if (!body) continue; const size = byteLen(body);
      if (side === 'same') { rep.bytes += size; continue; }
      if (rep.bytes + size > CLOUD_BUDGET_BYTES) { rep.skipped.push(s); continue; }
      await cloud.setItem('potus:' + s, body); await cloud.setItem('potus-meta:' + s, JSON.stringify(l)); rep.pushed.push(s); rep.bytes += size;
    }
    if (rep.pulled.length) {
      const latest = await loadLifetime(local);
      if (Object.keys(latest).length > Object.keys(ach).length) await cloud.setItem('potus-achievements', JSON.stringify(latest));
    }
    await updateEndingsCollection(local);
    return rep;
  } catch { return { ...rep, status: 'error' }; }
}
