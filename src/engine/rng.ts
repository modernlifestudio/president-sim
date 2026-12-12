// Deterministic, serialisable PRNG (mulberry32). Same seed => same campaign.
export interface Rng { s: number }
export function makeRng(seed: number): Rng { return { s: (seed >>> 0) || 0x9e3779b9 }; }
export function next(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0; let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (r: Rng, a: number, b: number) => a + (b - a) * next(r);
export const int = (r: Rng, a: number, b: number) => Math.floor(range(r, a, b + 1));
export const chance = (r: Rng, p: number) => next(r) < p;
export function pick<T>(r: Rng, arr: readonly T[]): T { return arr[Math.floor(next(r) * arr.length)]; }
export function gauss(r: Rng): number { const u = Math.max(1e-9, next(r)); const v = next(r); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
export function hashStr(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
