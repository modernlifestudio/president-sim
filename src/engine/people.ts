import type { GameState, Person, MemoryEntry } from './types';
import { CABINET_ROLES, FIRST, LAST, PERSONALITIES, VULNERABILITIES, SENATE_CONFIRMED } from './data/static';
import { type Rng, next, pick, gauss, clamp, int } from './rng';

export function makePerson(rng: Rng, kind: Person['kind'], partyLean: number, role?: string): Person {
  return { id: kind + '-' + int(rng, 1000000, 999999999), name: pick(rng, FIRST) + ' ' + pick(rng, LAST), kind, role, personality: pick(rng, PERSONALITIES), competence: clamp(0.55 + gauss(rng) * 0.18, 0.1, 1),
    ideology: clamp(partyLean + gauss(rng) * 0.2, -1, 1), loyalty: clamp(0.6 + gauss(rng) * 0.15, 0.05, 1), ambition: next(rng), popularity: clamp(0.5 + gauss(rng) * 0.15, 0, 1), relationships: {},
    vulnerabilities: next(rng) < 0.5 ? [pick(rng, VULNERABILITIES)] : [], memory: [], active: true };
}
export function remember(p: { memory: MemoryEntry[] }, turn: number, tag: string, delta: number) { p.memory.push({ turn, tag, delta }); if (p.memory.length > 12) p.memory.shift(); }
/** Opinion of the player: loyalty + memories, older memories fade. */
export function opinion(p: Person, turn: number): number { return clamp(p.loyalty + p.memory.reduce((a, m) => a + m.delta * Math.pow(0.97, Math.max(0, turn - m.turn)), 0), -1, 2); }
export function buildCabinet(g: GameState, rng: Rng, lean: number) {
  for (const role of CABINET_ROLES) { const p = makePerson(rng, 'cabinet', lean, role); g.people.push(p); g.cabinet[role] = p.id; }
  const ids = Object.values(g.cabinet).filter(Boolean) as string[];
  for (const a of ids) for (let k = 0; k < 3; k++) { const b = pick(rng, ids); if (b !== a) g.people.find((p) => p.id === a)!.relationships[b] = Math.round(gauss(rng) * 40); }
}
export const person = (g: GameState, id: string | null | undefined) => (id ? g.people.find((p) => p.id === id) : undefined);
export const needsConfirmation = (role: string) => SENATE_CONFIRMED.has(role);
export interface CabinetEvent { kind: 'leak' | 'scandal' | 'resign' | 'clash'; personId: string; role: string; text: string }
/** Monthly cabinet dynamics: leaks, scandals, resignations, clashes. */
export function stepCabinet(g: GameState, rng: Rng, hardness: number): CabinetEvent[] {
  const out: CabinetEvent[] = [];
  for (const [role, id] of Object.entries(g.cabinet)) {
    const p = person(g, id); if (!p) continue; const op = opinion(p, g.turn);
    if (op < 0.35 && p.ambition > 0.6 && next(rng) < 0.04 * hardness) { out.push({ kind: 'leak', personId: p.id, role, text: p.name + ' (' + role + ') is suspected of leaking internal deliberations.' }); }
    else if (p.vulnerabilities.length && next(rng) < 0.006 * hardness) { out.push({ kind: 'scandal', personId: p.id, role, text: 'Reporters are digging into ' + p.name + "'s " + p.vulnerabilities[0] + '.' }); }
    else if (op < 0.15 && next(rng) < 0.08 * hardness && role !== 'Vice President') { out.push({ kind: 'resign', personId: p.id, role, text: p.name + ' resigned as ' + role + ', citing policy differences.' }); }
    else if (next(rng) < 0.01 * hardness) { const other = Object.keys(p.relationships).find((k) => p.relationships[k] < -20); if (other) out.push({ kind: 'clash', personId: p.id, role, text: p.name + ' clashed publicly with a colleague over strategy.' }); }
  }
  return out;
}
export function meetOneOnOne(g: GameState, id: string): boolean { const p = person(g, id); if (!p || g.capital < 1) return false; g.capital -= 1; remember(p, g.turn, 'one-on-one meeting', 0.15); return true; }
export function cabinetCompetence(g: GameState): number { const ps = Object.values(g.cabinet).map((id) => person(g, id)).filter(Boolean) as Person[]; return ps.length ? ps.reduce((a, p) => a + p.competence, 0) / ps.length : 0.5; }
