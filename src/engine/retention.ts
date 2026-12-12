import type { GameState } from './types';
import { ACHIEVEMENTS } from './achievements';
import { control } from './congress';
import { type Rng, next, pick } from './rng';
/** Open loops (Zeigarnik effect): everything that is coming up, with turns remaining. */
export interface Countdown { label: string; turns: number; kind: 'election' | 'crisis' | 'bill' | 'consequence' | 'budget' }
const monthsUntil = (g: GameState, year: number, month: number) => (year - g.year) * 12 + (month - g.month);
export function countdowns(g: GameState): Countdown[] {
  const out: Countdown[] = []; const evenYear = g.year % 2 === 0 ? (g.month <= 11 ? g.year : g.year + 2) : g.year + 1;
  const isPres = evenYear % 4 === 0; out.push({ label: isPres ? 'General Election' : 'Midterm Elections', turns: monthsUntil(g, evenYear, 11), kind: 'election' });
  if (g.office === 'candidate') { const py = g.year % 4 === 0 ? g.year : g.year + (4 - (g.year % 4)); const m = monthsUntil(g, py, Math.max(1, g.year === py ? g.month + 1 : 1)); if (m <= 6 && g.month <= 6) out.push({ label: 'Next primaries', turns: Math.max(1, m), kind: 'election' }); }
  if (g.office === 'president' && g.budgetPassedYear < g.year && g.month <= 9) out.push({ label: 'Budget deadline (shutdown risk)', turns: 9 - g.month + 1, kind: 'budget' });
  for (const s of g.scheduled) out.push({ label: s.eventId.startsWith('cr-') ? 'Crisis escalates' : 'Consequence of a past decision', turns: Math.max(0, s.turn - g.turn), kind: s.eventId.startsWith('cr-') ? 'crisis' : 'consequence' });
  for (const b of g.bills) if (b.sponsor === 'player' && ['drafted', 'committee', 'house', 'senate'].includes(b.stage)) out.push({ label: b.title + ': ' + (b.stage === 'house' ? 'House vote' : b.stage === 'senate' ? 'Senate vote' : 'committee'), turns: 1, kind: 'bill' });
  return out.sort((a, b) => a.turns - b.turns).slice(0, 8);
}
/** Loss aversion: clear warnings when metrics approach danger thresholds. */
export interface Risk { level: 'watch' | 'danger'; text: string }
export function riskWarnings(g: GameState): Risk[] {
  const r: Risk[] = []; const e = g.economy;
  if (g.approval < 35) r.push({ level: 'danger', text: 'Approval below 35%: re-election and your agenda are in danger.' }); else if (g.approval < 42) r.push({ level: 'watch', text: 'Approval is slipping toward the danger zone.' });
  if (g.office === 'president') { const h = control(g, 'house'); const oppHouse = h.majority !== g.settings.party; if (g.scandal >= 60 && oppHouse) r.push({ level: 'danger', text: 'Impeachment risk: scandal is high and the opposition controls the House.' }); else if (g.scandal >= 40) r.push({ level: 'watch', text: 'Scandal pressure is building.' }); }
  if (e.inflation > 5) r.push({ level: 'danger', text: 'Inflation above 5% is eating paychecks.' }); else if (e.inflation > 3.5) r.push({ level: 'watch', text: 'Inflation is running hot.' });
  if (e.unemployment > 7) r.push({ level: 'danger', text: 'Unemployment above 7%: recession territory.' }); else if (e.unemployment > 5.5) r.push({ level: 'watch', text: 'Unemployment is rising.' });
  if (e.debtToGdp > 130) r.push({ level: 'watch', text: 'Debt above 130% of GDP risks a credit downgrade.' });
  if (g.shutdown) r.push({ level: 'danger', text: 'The government is shut down.' });
  return r;
}
/** Near-miss nudges: locked achievements that are at least 60% complete. */
export function nearMisses(g: GameState): { id: string; title: string; done: number; target: number }[] {
  const have = new Set(g.achievements ?? []);
  return ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.progress).map((a) => { const [d, t] = a.progress!(g); return { id: a.id, title: a.title, done: d, target: t }; }).filter((x) => x.target > 0 && x.done / x.target >= 0.6 && x.done < x.target).slice(0, 3);
}
export interface Headline { turn: number; kind: 'crisis' | 'scandal' | 'election' | 'windfall' | 'leak' | 'endorsement'; text: string }
export function addHeadline(g: GameState, kind: Headline['kind'], text: string) { g.headlines = g.headlines ?? []; g.headlines.unshift({ turn: g.turn, kind, text }); if (g.headlines.length > 30) g.headlines.length = 30; }
/** Variable-ratio surprises: occasional windfalls, leaks and endorsements. */
export function surprise(g: GameState, rng: Rng) {
  if (g.office === 'retired' || next(rng) > 0.07) return;
  const roll = pick(rng, ['windfall', 'leak', 'endorsement'] as const);
  if (roll === 'windfall') { g.funds += 2; g.capital += 1; addHeadline(g, 'windfall', 'Surprise windfall: a wave of small-dollar donations and goodwill (+2 funds, +1 capital).'); }
  if (roll === 'leak') { g.approval -= 1.5; g.scandal += 3; addHeadline(g, 'leak', 'Leak: an unflattering internal memo hits the front pages.'); }
  if (roll === 'endorsement') { g.approval += 1.5; g.partyUnity += 2; addHeadline(g, 'endorsement', 'Endorsement: a respected figure from across the aisle praises your leadership.'); }
}
/** End-of-term / career report card. */
export interface ReportCard { grade: 'S' | 'A' | 'B' | 'C' | 'D' | 'F'; archetype: string; nickname: string; highlights: string[]; achievements: number; legacy: number }
export function gradeFor(legacy: number): ReportCard['grade'] { return legacy >= 220 ? 'S' : legacy >= 170 ? 'A' : legacy >= 130 ? 'B' : legacy >= 90 ? 'C' : legacy >= 50 ? 'D' : 'F'; }
export function reportCard(g: GameState): ReportCard {
  const s = g.stats; const e = g.economy; const h = g.history; const avg = (k: 'approval' | 'gdpGrowth') => h.reduce((a, x) => a + x[k], 0) / Math.max(1, h.length);
  const archetype = s.crisesResolved >= 6 ? 'The Crisis Commander' : s.lawsPassed >= 15 ? 'The Legislator-in-Chief' : avg('gdpGrowth') >= 2.4 ? 'The Prosperity President' : s.vetoes >= 5 ? 'The Veto Warrior' : g.integrity >= 75 ? 'The Honest Broker' : g.stability >= 75 ? 'The Statesman' : g.monthsAsPresident === 0 ? 'The Rising Star' : 'The Steady Caretaker';
  const nickname = archetype === 'The Crisis Commander' ? 'Old Steady' : archetype === 'The Legislator-in-Chief' ? 'The Closer' : archetype === 'The Prosperity President' ? 'Boom Times' : archetype === 'The Veto Warrior' ? 'Iron Pen' : archetype === 'The Honest Broker' ? 'Straight Arrow' : archetype === 'The Statesman' ? 'The Diplomat' : archetype === 'The Rising Star' ? 'The Comer' : 'Steady Hand';
  const hl: string[] = [];
  const won = g.elections.filter((x) => x.won); if (won.length) hl.push('Won ' + won.length + ' election' + (won.length > 1 ? 's' : '') + ': ' + won.map((x) => x.year + ' ' + x.kind).join(', '));
  if (g.monthsAsPresident) hl.push('Served ' + (g.monthsAsPresident / 12).toFixed(1) + ' years as President, averaging ' + avg('approval').toFixed(0) + '% approval');
  hl.push(s.lawsPassed + ' laws enacted, ' + s.crisesResolved + ' crises resolved, ' + s.vetoes + ' vetoes');
  hl.push('Left the economy at ' + e.gdpGrowth.toFixed(1) + '% growth, ' + e.unemployment.toFixed(1) + '% unemployment, ' + e.inflation.toFixed(1) + '% inflation');
  if (g.impeached) hl.push(g.endReason.startsWith('Removed') ? 'Removed from office after impeachment' : 'Survived impeachment');
  return { grade: gradeFor(g.legacy), archetype, nickname, highlights: hl, achievements: (g.achievements ?? []).length, legacy: g.legacy };
}
