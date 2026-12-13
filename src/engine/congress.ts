import type { Bill, GameState, Legislator, PartyId } from './types';
import { STATES, houseSeats } from './data/states';
import { type Rng, gauss, next, clamp } from './rng';
export const HOUSE_MAJORITY = 218; export const CLOTURE = 60; export const OVERRIDE_HOUSE = 290; export const OVERRIDE_SENATE = 67;
export function partyCentre(p: PartyId): number { return p === 'D' ? -0.45 : p === 'R' ? 0.45 : 0; }
/** Probability the Democratic-aligned candidate wins a seat with given lean (D positive) and national D margin. */
export function seatDemProb(lean: number, natD: number): number { return 1 / (1 + Math.exp(-(lean + natD) / 4)); }
export function makeLegislator(rng: Rng, chamber: 'house' | 'senate', state: string, district: number, lean: number, natD: number, cls?: 1 | 2 | 3): Legislator {
  const party: PartyId = next(rng) < seatDemProb(lean, natD) ? 'D' : 'R';
  return { id: chamber[0] + '-' + state + '-' + district, chamber, state, district, party, ideology: clamp(partyCentre(party) - lean * 0.008 + gauss(rng) * 0.13, -1, 1), loyalty: clamp(0.65 + gauss(rng) * 0.15, 0.1, 1), ambition: next(rng), seniority: Math.floor(next(rng) * 20), lobbied: 0, votesWithPres: 0, votesAgainstPres: 0, memory: [], senateClass: cls };
}
export function districtLean(state: string, d: number, stateLean: number): number { let h = 0; const s = state + d; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; const off = ((Math.abs(h) % 1000) / 1000 - 0.5) * 34; return stateLean + off; }
export function generateCongress(rng: Rng, natD: number): Legislator[] {
  const out: Legislator[] = [];
  for (const s of STATES) {
    const n = houseSeats(s); for (let d = 1; d <= n; d++) out.push(makeLegislator(rng, 'house', s.code, d, districtLean(s.code, d, s.lean), natD));
    if (s.code !== 'DC') { const c1 = ((s.code.charCodeAt(0) + s.code.charCodeAt(1)) % 3 + 1) as 1 | 2 | 3; const c2 = ((c1 % 3) + 1) as 1 | 2 | 3; out.push(makeLegislator(rng, 'senate', s.code, 1, s.lean, natD, c1)); out.push(makeLegislator(rng, 'senate', s.code, 2, s.lean, natD, c2)); }
  }
  return out;
}
export const chamberOf = (g: GameState, c: 'house' | 'senate') => g.legislators.filter((l) => l.chamber === c);
export function control(g: GameState, c: 'house' | 'senate'): { D: number; R: number; majority: PartyId } { const m = chamberOf(g, c); const D = m.filter((l) => l.party === 'D').length; const R = m.length - D; return { D, R, majority: D > R ? 'D' : R > D ? 'R' : (c === 'senate' ? (presidentParty(g) === 'R' ? 'R' : 'D') : 'D') }; }
export function presidentParty(g: GameState): PartyId { return g.office === 'president' ? g.settings.party : (g.settings.party === 'D' ? 'R' : 'D'); }
export function memoryScore(l: Legislator): number { return l.memory.reduce((a, m) => a + m.delta, 0); }
/** Support of one legislator for a bill (0..1). Deterministic given rng. */
export function supportFor(g: GameState, l: Legislator, b: Bill, rng: Rng, presidentBacks: boolean): number {
  const dist = Math.abs(l.ideology - b.position); let s = 1 - dist * 1.1;
  const pp = presidentParty(g);
  if (presidentBacks) { if (l.party === pp) s += 0.25 * l.loyalty + g.partyUnity / 400; else s -= 0.12 + (1 - g.approval / 100) * 0.1; }
  s += (b.lobbying[l.id] ?? 0) * 0.22 + clamp(memoryScore(l), -2, 2) * 0.08 + (presidentBacks && l.party !== pp ? (g.approval - 45) / 250 : 0) + b.amendments * 0.04 * (1 - Math.abs(l.ideology));
  const cost = (b.costBn - b.revenueBn) / 1000; if (l.ideology > 0.3) s -= cost * 0.3;
  s += g.congressRel / 500 + gauss(rng) * 0.06;
  return s;
}
export interface Roll { yes: number; no: number; passed: boolean; byId: Record<string, boolean> }
export function rollCall(g: GameState, b: Bill, chamber: 'house' | 'senate', rng: Rng, presidentBacks: boolean, threshold?: number): Roll {
  const m = chamberOf(g, chamber); const byId: Record<string, boolean> = {}; let yes = 0;
  for (const l of m) { const v = supportFor(g, l, b, rng, presidentBacks) > 0.5; byId[l.id] = v; if (v) yes++; }
  const no = m.length - yes; const need = threshold ?? (chamber === 'house' ? HOUSE_MAJORITY : 51);
  return { yes, no, passed: yes >= need || (chamber === 'senate' && !threshold && yes === 50 && presidentParty(g) === g.settings.party && g.office === 'president'), byId };
}
/** Advances a bill one stage. Returns log line. */
export function advanceBill(g: GameState, b: Bill, rng: Rng, presidentBacks: boolean): string {
  switch (b.stage) {
    case 'drafted': b.stage = 'committee'; return b.title + ' referred to committee.';
    case 'committee': { const chair = control(g, 'house').majority; const ok = Math.abs(b.position - partyCentre(chair)) < 0.85 || b.lobbying['committee'] || b.amendments > 0; b.stage = ok ? 'house' : 'failed'; return ok ? b.title + ' cleared committee.' : b.title + ' died in committee.'; }
    case 'house': { const r = rollCall(g, b, 'house', rng, presidentBacks); b.houseVote = [r.yes, r.no]; recordVotes(g, r, presidentBacks); b.stage = r.passed ? 'senate' : 'failed'; return b.title + ' House vote ' + r.yes + '-' + r.no + (r.passed ? ' (passed)' : ' (failed)'); }
    case 'senate': {
      if (!b.reconciliation && g.filibusterActive) { const c = rollCall(g, b, 'senate', rng, presidentBacks, CLOTURE); b.cloture = [c.yes, c.no]; if (!c.passed) { b.stage = 'failed'; return b.title + ' filibustered: cloture ' + c.yes + '-' + c.no + ' (60 needed).'; } }
      const r = rollCall(g, b, 'senate', rng, presidentBacks); b.senateVote = [r.yes, r.no]; recordVotes(g, r, presidentBacks); b.stage = r.passed ? 'desk' : 'failed'; return b.title + ' Senate vote ' + r.yes + '-' + r.no + (r.passed ? ' (passed)' : ' (failed)');
    }
    default: return '';
  }
}
export function overrideVeto(g: GameState, b: Bill, rng: Rng): boolean {
  const h = rollCall(g, b, 'house', rng, false, OVERRIDE_HOUSE); if (!h.passed) return false; const s = rollCall(g, b, 'senate', rng, false, OVERRIDE_SENATE); return s.passed;
}
function recordVotes(g: GameState, r: Roll, presBacks: boolean) { if (!presBacks || g.office !== 'president') return; for (const l of g.legislators) { const v = r.byId[l.id]; if (v === undefined) continue; if (v) l.votesWithPres++; else l.votesAgainstPres++; } }
export function lobby(g: GameState, b: Bill, legislatorId: string, turn: number): boolean {
  if (g.capital < 2) return false; const l = g.legislators.find((x) => x.id === legislatorId); if (!l) return false;
  g.capital -= 2; b.lobbying[l.id] = (b.lobbying[l.id] ?? 0) + 1; l.lobbied++; l.memory.push({ turn, tag: 'lobbied on ' + b.title, delta: 0.3 }); if (l.memory.length > 10) l.memory.shift(); return true;
}
/** Negotiated amendment: pulls bill to the center and trims cost; base allies cool slightly. */
export function amend(g: GameState, b: Bill): void { b.position *= 0.8; b.costBn *= 0.85; b.amendments++; g.partyUnity = Math.max(0, g.partyUnity - 2); b.history.push('Amended (moderated)'); }
/** Simulate every seat election with a national D margin. Senate: only the given class. */
export function reelect(g: GameState, rng: Rng, natD: number, senateClass: 1 | 2 | 3 | null): void {
  const st = Object.fromEntries(STATES.map((s) => [s.code, s.lean]));
  g.legislators = g.legislators.map((l) => {
    if (l.chamber === 'house') { const nl = makeLegislator(rng, 'house', l.state, l.district, districtLean(l.state, l.district, st[l.state]) + (l.party === 'D' ? 3 : -3), natD); return nl.party === l.party ? { ...l, seniority: l.seniority + 2, memory: l.memory } : nl; }
    if (senateClass && l.senateClass === senateClass) { const nl = makeLegislator(rng, 'senate', l.state, l.district, st[l.state] + (l.party === 'D' ? 2 : -2), natD, l.senateClass); return nl.party === l.party ? { ...l, seniority: l.seniority + 6 } : nl; }
    return l;
  });
}
