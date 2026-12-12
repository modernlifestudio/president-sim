import type { GameState } from './types';
import { SAVE_VERSION } from './core';
export interface StorageAdapter { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void> }
export interface SlotMeta { slot: string; label: string; year: number; month: number; office: string; savedAt: number }
export const SLOTS = ['autosave', 'slot1', 'slot2', 'slot3'] as const;
function checksum(s: string): string { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16); }
export function serialize(g: GameState): string { const body = JSON.stringify(g); return JSON.stringify({ format: 'potus-sim-save', version: SAVE_VERSION, checksum: checksum(body), body }); }
export function deserialize(json: string): GameState {
  const o = JSON.parse(json); if (o?.format !== 'potus-sim-save') throw new Error('Not a save file'); if (typeof o.body !== 'string' || checksum(o.body) !== o.checksum) throw new Error('Save file is corrupted');
  if (o.version > SAVE_VERSION) throw new Error('Save is from a newer version'); const g = JSON.parse(o.body) as GameState;
  if (!g.settings || !Array.isArray(g.legislators) || typeof g.turn !== 'number') throw new Error('Save file is incomplete'); return g;
}
export async function saveSlot(a: StorageAdapter, slot: string, g: GameState) { await a.setItem('potus:' + slot, serialize(g)); const meta: SlotMeta = { slot, label: g.settings.playerName, year: g.year, month: g.month, office: g.office, savedAt: Date.now() }; await a.setItem('potus-meta:' + slot, JSON.stringify(meta)); }
export async function loadSlot(a: StorageAdapter, slot: string): Promise<GameState | null> { const s = await a.getItem('potus:' + slot); return s ? deserialize(s) : null; }
export async function deleteSlot(a: StorageAdapter, slot: string) { await a.removeItem('potus:' + slot); await a.removeItem('potus-meta:' + slot); }
export async function listSlots(a: StorageAdapter): Promise<(SlotMeta | null)[]> { return Promise.all(SLOTS.map(async (s) => { const m = await a.getItem('potus-meta:' + s); return m ? (JSON.parse(m) as SlotMeta) : null; })); }
export function memoryAdapter(): StorageAdapter { const m = new Map<string, string>(); return { getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async (k) => { m.delete(k); } }; }
