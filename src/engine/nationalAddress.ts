import type { GameState } from './types';
import { applyEffects, log } from './core';
import { clamp } from './rng';
import { BLOC_IDS, VOTER_BLOCS, enableVoters, type VoterBlocId } from './voters';
import { DEBATE_EVENTS, debateStatus, type DebateEvent } from './debateNight';
import { refreshPolls } from './elections';

/**
 * 1.7.0: players build their own national address.
 * The existing "National Address" operations action (build3) stays as a quick fixed speech.
 * The State of the Union limited event (Debate Night, 1.4.0) stays a separate scored event;
 * while it is live, a State of the Union address built here gets a small reception boost.
 */

export const ADDRESS_OCCASIONS = ['stateOfTheUnion', 'ovalOffice', 'jointSession', 'emergency'] as const;
export type AddressOccasion = (typeof ADDRESS_OCCASIONS)[number];
export const ADDRESS_TONES = ['unifying', 'resolute', 'hopeful', 'candid'] as const;
export type AddressTone = (typeof ADDRESS_TONES)[number];
export const ADDRESS_PRIORITIES = ['jobs', 'costs', 'health', 'energy', 'education', 'safety', 'infrastructure'] as const;
export type AddressPriority = (typeof ADDRESS_PRIORITIES)[number];
export const ADDRESS_SECTIONS = ['opening', 'focus', 'closing'] as const;
export type AddressSection = (typeof ADDRESS_SECTIONS)[number];

export const MAX_PRIORITIES = 2;
export const ADDRESS_CAPITAL = 2;
export const ADDRESS_COOLDOWN = 1;
const HISTORY_LIMIT = 12;

export const OCCASION_TEXT: Record<AddressOccasion, { name: string; sub: string }> = {
  stateOfTheUnion: { name: 'State of the Union', sub: 'The annual address to a joint session of Congress.' },
  ovalOffice: { name: 'Oval Office address', sub: 'A direct address to the nation from the Oval Office.' },
  jointSession: { name: 'Joint session of Congress', sub: 'A special address to lawmakers on a single subject.' },
  emergency: { name: 'National emergency', sub: 'A steady address during a crisis.' },
};
export const TONE_TEXT: Record<AddressTone, string> = {
  unifying: 'Unifying', resolute: 'Resolute', hopeful: 'Hopeful', candid: 'Candid',
};
export const PRIORITY_TEXT: Record<AddressPriority, string> = {
  jobs: 'Jobs and wages', costs: 'Cost of living', health: 'Health care', energy: 'Energy',
  education: 'Education', safety: 'Public safety', infrastructure: 'Infrastructure',
};
export const SECTION_TEXT: Record<AddressSection, string> = { opening: 'Opening', focus: 'Main message', closing: 'Closing' };

export interface AddressLine { id: string; section: AddressSection; tone: AddressTone; text: string }

export const ADDRESS_LINES: AddressLine[] = [
  { id: 'o-unifying', section: 'opening', tone: 'unifying', text: 'My fellow Americans, whatever our differences, we share a love of this country and a stake in its future.' },
  { id: 'o-resolute', section: 'opening', tone: 'resolute', text: 'My fellow Americans, tonight I speak plainly about the work ahead, and I will not shy away from it.' },
  { id: 'o-hopeful', section: 'opening', tone: 'hopeful', text: 'My fellow Americans, I come before you with confidence in what we can build together.' },
  { id: 'o-candid', section: 'opening', tone: 'candid', text: 'My fellow Americans, you deserve a straight account of where we stand, so here it is.' },

  { id: 'f-unifying', section: 'focus', tone: 'unifying', text: 'On {PRIORITIES}, I invite leaders of both parties to meet me halfway, because progress belongs to all of us.' },
  { id: 'f-resolute', section: 'focus', tone: 'resolute', text: 'On {PRIORITIES}, I will act with urgency, and I will hold every agency accountable for results.' },
  { id: 'f-hopeful', section: 'focus', tone: 'hopeful', text: 'On {PRIORITIES}, we have the talent and the determination to do better, and I believe we will.' },
  { id: 'f-candid', section: 'focus', tone: 'candid', text: 'On {PRIORITIES}, there are no easy answers, and I will not pretend otherwise. Here is what I propose.' },

  { id: 'c-unifying', section: 'closing', tone: 'unifying', text: 'Let us disagree with respect, work together where we can, and put the country first. Good night, and may God bless America.' },
  { id: 'c-resolute', section: 'closing', tone: 'resolute', text: 'The work begins tomorrow, and I intend to see it through. Good night, and may God bless America.' },
  { id: 'c-hopeful', section: 'closing', tone: 'hopeful', text: 'Our best days are still ahead of us. Good night, and may God bless America.' },
  { id: 'c-candid', section: 'closing', tone: 'candid', text: 'I will keep telling you the truth as I see it, and I ask for your patience and your judgment. Good night, and may God bless America.' },
];

export interface AddressDraft {
  occasion: AddressOccasion;
  tone: AddressTone;
  priorities: AddressPriority[];
  lines: Partial<Record<AddressSection, string>>;
}
export interface AddressResult {
  turn: number; year: number; month: number;
  occasion: AddressOccasion; tone: AddressTone; priorities: AddressPriority[];
  lines: Record<AddressSection, string>;
  reception: number;
  approval: number; congress: number; media: number;
  voters: Record<VoterBlocId, number>;
  notes: string[];
  sotuBoost: boolean;
}
export interface NationalAddressState { v: 1; lastTurn: number | null; delivered: number; history: AddressResult[] }

export const initialNationalAddress = (): NationalAddressState => ({ v: 1, lastTurn: null, delivered: 0, history: [] });

const isOccasion = (x: unknown): x is AddressOccasion => ADDRESS_OCCASIONS.includes(x as AddressOccasion);
const isTone = (x: unknown): x is AddressTone => ADDRESS_TONES.includes(x as AddressTone);
const isPriority = (x: unknown): x is AddressPriority => ADDRESS_PRIORITIES.includes(x as AddressPriority);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function migrateNationalAddress(g: GameState): void {
  const raw = g.nationalAddress as unknown;
  if (!raw || typeof raw !== 'object') { if (raw !== undefined) delete g.nationalAddress; return; }
  const s = raw as Partial<NationalAddressState>;
  const fresh = initialNationalAddress();
  fresh.lastTurn = typeof s.lastTurn === 'number' && Number.isFinite(s.lastTurn) ? s.lastTurn : null;
  fresh.delivered = typeof s.delivered === 'number' && Number.isFinite(s.delivered) ? Math.max(0, Math.floor(s.delivered)) : 0;
  if (Array.isArray(s.history)) {
    fresh.history = s.history.filter((h) => h && isOccasion(h.occasion) && isTone(h.tone) && Array.isArray(h.priorities)
      && h.priorities.every(isPriority) && h.lines && ADDRESS_SECTIONS.every((k) => typeof h.lines[k] === 'string')
      && h.voters && typeof h.voters === 'object' && Number.isFinite(h.reception)).slice(0, HISTORY_LIMIT);
  }
  g.nationalAddress = fresh;
}

export function nationalAddressUnlocked(g: GameState): boolean { return g.settings.fullGameUnlocked === true; }

export function defaultDraft(now = Date.now()): AddressDraft {
  const sotu = stateOfTheUnionEvent(now);
  return { occasion: sotu && debateStatus(sotu, now) === 'live' ? 'stateOfTheUnion' : 'ovalOffice', tone: 'unifying', priorities: [], lines: {} };
}

/** The State of the Union limited event, if it is live or coming up. */
export function stateOfTheUnionEvent(now: number): DebateEvent | null {
  return DEBATE_EVENTS.find((e) => e.kind === 'state-of-the-union' && debateStatus(e, now) !== 'ended') ?? null;
}
export function stateOfTheUnionLive(now: number): boolean {
  const e = stateOfTheUnionEvent(now);
  return !!e && debateStatus(e, now) === 'live';
}

export function linesFor(section: AddressSection): AddressLine[] { return ADDRESS_LINES.filter((l) => l.section === section); }
export function lineById(id: string | undefined): AddressLine | null { return ADDRESS_LINES.find((l) => l.id === id) ?? null; }

export function draftProblem(d: AddressDraft): string | null {
  if (!isOccasion(d.occasion)) return 'Choose an occasion.';
  if (!isTone(d.tone)) return 'Choose a tone.';
  if (!d.priorities.length) return 'Choose at least one policy priority.';
  if (d.priorities.length > MAX_PRIORITIES) return 'Choose up to two policy priorities.';
  if (new Set(d.priorities).size !== d.priorities.length || !d.priorities.every(isPriority)) return 'Choose valid policy priorities.';
  for (const s of ADDRESS_SECTIONS) {
    const l = lineById(d.lines[s]);
    if (!l || l.section !== s) return 'Choose a line for every section.';
  }
  return null;
}

export function monthsUntilAddress(g: GameState): number {
  const last = g.nationalAddress?.lastTurn;
  if (last === null || last === undefined) return 0;
  return Math.max(0, last + ADDRESS_COOLDOWN - g.turn);
}

/** Why an address cannot be delivered right now, or null. */
export function addressBlocked(g: GameState): string | null {
  if (!nationalAddressUnlocked(g)) return 'Included in the Full Game Unlock.';
  if (g.gameOver) return 'This presidency has ended.';
  if (g.dynasty?.pending) return 'Finish the handover before giving an address.';
  if (g.office !== 'president') return 'Only the President can give a national address.';
  const wait = monthsUntilAddress(g);
  if (wait > 0) return 'You can give another national address next month.';
  if (g.capital < ADDRESS_CAPITAL) return 'You need 2 political capital to give a national address.';
  return null;
}

function priorityList(ps: AddressPriority[]): string {
  const names = ps.map((p) => PRIORITY_TEXT[p].toLowerCase());
  return names.length === 2 ? names[0] + ' and ' + names[1] : names[0] ?? '';
}

export function speechLines(d: Pick<AddressDraft, 'priorities' | 'lines'>): { text: string; priorities: string }[] {
  return ADDRESS_SECTIONS.map((s) => ({ text: lineById(d.lines[s])?.text ?? '', priorities: priorityList(d.priorities) }));
}
export function speechText(d: Pick<AddressDraft, 'priorities' | 'lines'>): string[] {
  return speechLines(d).map((l) => l.text.replace('{PRIORITIES}', l.priorities));
}

type Deltas = Record<VoterBlocId, number>;
const PRIORITY_VOTERS: Record<AddressPriority, [number, number, number, number, number, number]> = {
  // families, business, young, retirees, rural, moderates
  jobs: [1.5, 0.5, 1.5, 0, 0.5, 0.5],
  costs: [2, 0, 0.5, 1.5, 0.5, 0.5],
  health: [1, -0.5, 0.5, 2, 0.5, 0.5],
  energy: [0, 1, 0.5, 0, 1.5, 0],
  education: [1, 0, 2, -0.5, 0.5, 0.5],
  safety: [0.5, 0.5, 0, 1, 1, 1],
  infrastructure: [0.5, 1, 0.5, 0, 1.5, 1],
};
const TONE_VOTERS: Record<AddressTone, Partial<Deltas>> = {
  unifying: { moderates: 1 }, resolute: { rural: 0.5 }, hopeful: { young: 0.5 }, candid: { moderates: 0.5 },
};
const OCCASION_TONES: Record<AddressOccasion, AddressTone[]> = {
  stateOfTheUnion: ['unifying', 'hopeful'],
  ovalOffice: ['candid', 'resolute'],
  jointSession: ['unifying', 'resolute'],
  emergency: ['resolute', 'candid'],
};

function conditionFit(g: GameState, p: AddressPriority): boolean {
  const e = g.economy;
  switch (p) {
    case 'costs': return e.inflation > 3.5;
    case 'jobs': return e.unemployment > 5;
    case 'energy': return e.energyPrice > 90;
    case 'health': return e.inflation > 3 || g.approval < 45;
    case 'infrastructure': return e.gdpGrowth < 2;
    case 'education': return e.unemployment > 4.5;
    case 'safety': return g.stability < 60;
  }
}

export interface AddressPreview {
  reception: number;
  approval: number; congress: number; media: number;
  voters: Deltas;
  notes: string[];
  sotuBoost: boolean;
}

/** Deterministic reception and effects for a complete draft. Returns null for an incomplete draft. */
export function previewAddress(g: GameState, d: AddressDraft, now = Date.now()): AddressPreview | null {
  if (draftProblem(d)) return null;
  const notes: string[] = [];
  let score = 50;
  const matched = ADDRESS_SECTIONS.filter((s) => lineById(d.lines[s])!.tone === d.tone).length;
  score += matched * 7;
  if (matched === 3) notes.push('Every section matched your tone.');
  else if (matched === 0) notes.push('None of the lines matched your tone.');
  if (OCCASION_TONES[d.occasion].includes(d.tone)) { score += 6; notes.push('The tone suited the occasion.'); }
  if (d.priorities.length === 2) score += 3;
  const fits = d.priorities.filter((p) => conditionFit(g, p));
  if (fits.length) { score += fits.length * 4; notes.push('Your priorities matched what the country is worried about.'); }
  const last = g.nationalAddress?.history[0];
  if (last && last.occasion === d.occasion && last.tone === d.tone
    && last.priorities.length === d.priorities.length && last.priorities.every((p) => d.priorities.includes(p))) {
    score -= 10; notes.push('The speech repeated your last address, and viewers noticed.');
  }
  if (g.scandal > 40 && d.tone !== 'candid') { score -= 4; notes.push('With questions about your administration in the news, viewers wanted more candor.'); }
  const sotuBoost = d.occasion === 'stateOfTheUnion' && stateOfTheUnionLive(now);
  if (sotuBoost) { score += 4; notes.push('The State of the Union event is live, and attention is high.'); }
  const reception = Math.round(clamp(score, 0, 100));

  const approval = r1(clamp((reception - 55) / 9, -2.5, 4));
  let congress = d.occasion === 'jointSession' || d.occasion === 'stateOfTheUnion' ? 1 : 0;
  if (d.tone === 'unifying') congress += 1.5;
  if (d.tone === 'resolute' && d.occasion === 'emergency') congress += 0.5;
  congress = r1(congress * (reception >= 55 ? 1 : 0.5));
  const media = reception >= 75 ? 2 : reception >= 60 ? 1 : reception < 45 ? -1 : 0;

  const scale = clamp(reception / 70, 0.3, 1.3);
  const voters = Object.fromEntries(BLOC_IDS.map((id) => [id, 0])) as Deltas;
  for (const p of d.priorities) BLOC_IDS.forEach((id, i) => { voters[id] += PRIORITY_VOTERS[p][i]; });
  for (const [id, v] of Object.entries(TONE_VOTERS[d.tone])) voters[id as VoterBlocId] += v ?? 0;
  if (reception < 45) for (const id of BLOC_IDS) voters[id] -= 1;
  for (const id of BLOC_IDS) voters[id] = r1(clamp(voters[id] * scale, -4, 4));
  return { reception, approval, congress, media, voters, notes, sotuBoost };
}

export function deliverAddress(g: GameState, d: AddressDraft, now = Date.now()): { ok: boolean; text: string; result?: AddressResult } {
  const blocked = addressBlocked(g);
  if (blocked) return { ok: false, text: blocked };
  const problem = draftProblem(d);
  if (problem) return { ok: false, text: problem };
  const p = previewAddress(g, d, now)!;
  g.capital = clamp(g.capital - ADDRESS_CAPITAL, 0, 40);
  const before = { approval: g.approval, congress: g.congressRel, media: g.media };
  applyEffects(g, [{ s: 'approval', v: p.approval }, { s: 'congressRel', v: p.congress }, { s: 'media', v: p.media }]);
  const voters = enableVoters(g);
  const actualVoters = Object.fromEntries(BLOC_IDS.map((id) => [id, 0])) as Deltas;
  for (const id of BLOC_IDS) {
    const b = voters.approval[id];
    voters.approval[id] = r1(clamp(b + p.voters[id], 0, 100));
    actualVoters[id] = r1(voters.approval[id] - b);
  }
  if (BLOC_IDS.some((id) => actualVoters[id] !== 0)) {
    voters.history.unshift({ turn: g.turn, title: 'National address: ' + OCCASION_TEXT[d.occasion].name, kind: 'outreach', deltas: actualVoters });
    voters.history = voters.history.slice(0, 12);
  }
  refreshPolls(g);
  const lines = Object.fromEntries(ADDRESS_SECTIONS.map((s) => [s, d.lines[s]!])) as Record<AddressSection, string>;
  const result: AddressResult = {
    turn: g.turn, year: g.year, month: g.month,
    occasion: d.occasion, tone: d.tone, priorities: [...d.priorities], lines,
    reception: p.reception,
    approval: r1(g.approval - before.approval), congress: r1(g.congressRel - before.congress), media: r1(g.media - before.media),
    voters: actualVoters, notes: p.notes, sotuBoost: p.sotuBoost,
  };
  const s = g.nationalAddress ?? initialNationalAddress();
  s.lastTurn = g.turn;
  s.delivered += 1;
  s.history = [result, ...s.history].slice(0, HISTORY_LIMIT);
  g.nationalAddress = s;
  log(g, 'National address (' + OCCASION_TEXT[d.occasion].name + '): reception ' + p.reception + '/100.');
  return { ok: true, text: 'Address delivered.', result };
}

export function receptionLabel(reception: number): string {
  if (reception >= 80) return 'Very well received';
  if (reception >= 65) return 'Well received';
  if (reception >= 50) return 'Mixed reception';
  return 'Poorly received';
}

export const voterBlocName = (id: VoterBlocId): string => VOTER_BLOCS.find((b) => b.id === id)?.name ?? id;
