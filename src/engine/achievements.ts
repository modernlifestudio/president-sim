import type { GameState } from './types';
import type { StorageAdapter } from './save';
export type AchCategory = 'Presidency' | 'Elections' | 'Congress' | 'Governor' | 'Crises' | 'Scandals' | 'Supreme Court' | 'Economy' | 'Foreign' | 'Legacy';
export interface Achievement { id: string; title: string; desc: string; category: AchCategory; points: number; rarity: 'Common' | 'Uncommon' | 'Rare' | 'Epic' | 'Legendary'; check: (g: GameState) => boolean; progress?: (g: GameState) => [number, number] }
const pres = (g: GameState) => g.office === 'president';
const presWins = (g: GameState) => g.elections.filter((e) => e.kind === 'president' && e.won);
const ach = (id: string, title: string, desc: string, category: AchCategory, points: number, rarity: Achievement['rarity'], check: Achievement['check'], progress?: Achievement['progress']): Achievement => ({ id, title, desc, category, points, rarity, check, progress });
export const ACHIEVEMENTS: Achievement[] = [
  ach('first-win', 'On the Ballot, In the Door', 'Win your first election.', 'Elections', 10, 'Common', (g) => g.elections.some((e) => e.won)),
  ach('oath', 'So Help Me God', 'Take the oath of office as President.', 'Presidency', 20, 'Common', (g) => pres(g) || g.monthsAsPresident > 0),
  ach('hundred-days', 'First Hundred Days', 'Serve your first hundred days as President.', 'Presidency', 10, 'Common', (g) => g.monthsAsPresident >= 4, (g) => [Math.min(4, g.monthsAsPresident), 4]),
  ach('full-term', 'Four Years', 'Complete a full presidential term.', 'Presidency', 25, 'Uncommon', (g) => g.monthsAsPresident >= 48, (g) => [Math.min(48, g.monthsAsPresident), 48]),
  ach('two-terms', 'Four More Years', 'Win a second presidential term.', 'Presidency', 40, 'Rare', (g) => g.termsWonPresident >= 2),
  ach('approval-70', 'Rally Round the Flag', 'Reach 70% approval as President.', 'Presidency', 30, 'Rare', (g) => pres(g) && g.approval >= 70),
  ach('citizen-to-pres', 'Log Cabin to White House', 'Start as an ordinary citizen and become President.', 'Legacy', 60, 'Epic', (g) => g.settings.scenario === 'citizen' && g.monthsAsPresident > 0),
  ach('landslide', 'Landslide', 'Win a presidential election with 400+ electoral votes.', 'Elections', 50, 'Epic', (g) => presWins(g).some((e) => (e.evFor ?? 0) >= 400)),
  ach('nail-biter', 'Nail-Biter', 'Win the presidency with 285 electoral votes or fewer.', 'Elections', 25, 'Uncommon', (g) => presWins(g).some((e) => (e.evFor ?? 0) <= 285)),
  ach('flip-texas', 'Flip Texas', 'Carry Texas as a non-Republican nominee.', 'Elections', 40, 'Rare', (g) => g.settings.party !== 'R' && presWins(g).some((e) => (e.states?.TX ?? -1) > 0)),
  ach('flip-california', 'Flip California', 'Carry California as a non-Democratic nominee.', 'Elections', 50, 'Epic', (g) => g.settings.party !== 'D' && presWins(g).some((e) => (e.states?.CA ?? -1) > 0)),
  ach('popular-mandate', 'Mandate', 'Win the national popular vote by 5+ points.', 'Elections', 30, 'Rare', (g) => presWins(g).some((e) => (e.popular ?? 0) >= 5)),
  ach('comeback', 'Comeback Kid', 'Win an election after losing one.', 'Elections', 30, 'Uncommon', (g) => { const i = g.elections.findIndex((e) => !e.won); return i >= 0 && g.elections.slice(i + 1).some((e) => e.won); }),
  ach('third-way', 'Third Way', 'Win the presidency outside the two major parties.', 'Elections', 80, 'Legendary', (g) => g.settings.party !== 'D' && g.settings.party !== 'R' && presWins(g).length > 0),
  ach('senator', 'The World\'s Greatest Deliberative Body', 'Win a Senate race.', 'Elections', 15, 'Common', (g) => g.elections.some((e) => e.kind === 'senate' && e.won)),
  ach('law-1', 'Schoolhouse Rock', 'Sign or pass your first law.', 'Congress', 10, 'Common', (g) => g.stats.lawsPassed >= 1),
  ach('law-10', 'Legislator-in-Chief', 'See 10 laws enacted.', 'Congress', 25, 'Uncommon', (g) => g.stats.lawsPassed >= 10, (g) => [Math.min(10, g.stats.lawsPassed), 10]),
  ach('law-25', 'Great Society', 'See 25 laws enacted.', 'Congress', 50, 'Epic', (g) => g.stats.lawsPassed >= 25, (g) => [Math.min(25, g.stats.lawsPassed), 25]),
  ach('supermajority', 'Supermajority', 'Hold 60+ Senate seats for your party as President.', 'Congress', 40, 'Rare', (g) => pres(g) && g.legislators.filter((l) => l.chamber === 'senate' && l.party === g.settings.party).length >= 60),
  ach('bipartisan', 'Bipartisan Deal', 'Enact a bill with 70+ Senate votes.', 'Congress', 25, 'Uncommon', (g) => (g.stats.bipartisanLaws ?? 0) >= 1),
  ach('cloture', 'Sixty Votes', 'Break a filibuster on your own bill.', 'Congress', 25, 'Uncommon', (g) => (g.stats.clotureWins ?? 0) >= 1),
  ach('veto-pen', 'Veto Pen', 'Veto 3 bills.', 'Congress', 15, 'Uncommon', (g) => g.stats.vetoes >= 3, (g) => [Math.min(3, g.stats.vetoes), 3]),
  ach('overridden', 'Checks and Balances', 'Have Congress override one of your vetoes.', 'Congress', 10, 'Uncommon', (g) => g.stats.overrides >= 1),
  ach('gov-elected', 'Mr. or Madam Governor', 'Win a governor\'s race.', 'Governor', 15, 'Common', (g) => g.elections.some((e) => e.kind === 'governor' && e.won)),
  ach('gov-balanced', 'Balanced Books', 'Run a state budget surplus for 12 straight months.', 'Governor', 25, 'Uncommon', (g) => (g.stateGov?.surplusMonths ?? 0) >= 12, (g) => [Math.min(12, g.stateGov?.surplusMonths ?? 0), 12]),
  ach('gov-popular', 'Most Popular Governor', 'Reach 65% approval as Governor.', 'Governor', 25, 'Rare', (g) => g.office === 'governor' && g.approval >= 65),
  ach('crisis-1', 'Steady Hand', 'Resolve a national crisis.', 'Crises', 15, 'Common', (g) => g.stats.crisesResolved >= 1),
  ach('crisis-5', 'Crisis Manager', 'Resolve 5 crises.', 'Crises', 30, 'Rare', (g) => g.stats.crisesResolved >= 5, (g) => [Math.min(5, g.stats.crisesResolved), 5]),
  ach('crisis-10', 'Profiles in Courage', 'Resolve 10 crises.', 'Crises', 50, 'Epic', (g) => g.stats.crisesResolved >= 10, (g) => [Math.min(10, g.stats.crisesResolved), 10]),
  ach('scandal-survivor', 'Teflon', 'Survive a major scandal (50+) and bring it below 15 while in office.', 'Scandals', 30, 'Rare', (g) => (g.stats.maxScandal ?? 0) >= 50 && g.scandal < 15 && g.office !== 'retired'),
  ach('acquitted', 'Acquitted', 'Survive an impeachment trial.', 'Scandals', 40, 'Epic', (g) => g.impeached && !g.endReason.startsWith('Removed')),
  ach('clean', 'Clean Hands', 'Keep integrity at 80+ as President.', 'Scandals', 25, 'Rare', (g) => pres(g) && g.integrity >= 80),
  ach('justice-1', 'Lifetime Appointment', 'Have a Supreme Court nominee confirmed.', 'Supreme Court', 25, 'Uncommon', (g) => (g.stats.justicesConfirmed ?? 0) >= 1),
  ach('justice-3', 'Remaking the Court', 'Have 3 justices confirmed.', 'Supreme Court', 50, 'Epic', (g) => (g.stats.justicesConfirmed ?? 0) >= 3, (g) => [Math.min(3, g.stats.justicesConfirmed ?? 0), 3]),
  ach('boom', 'Boom Times', 'Reach 3.5% GDP growth as President.', 'Economy', 25, 'Uncommon', (g) => pres(g) && g.economy.gdpGrowth >= 3.5),
  ach('full-employment', 'Full Employment', 'Get unemployment to 3.8% or lower as President.', 'Economy', 25, 'Uncommon', (g) => pres(g) && g.economy.unemployment <= 3.8),
  ach('surplus', 'Balanced Federal Budget', 'Run a federal surplus.', 'Economy', 60, 'Legendary', (g) => pres(g) && g.economy.deficit <= 0),
  ach('peacemaker', 'Peacemaker', 'Raise global stability to 80+.', 'Foreign', 30, 'Rare', (g) => pres(g) && g.stability >= 80),
  ach('alliances', 'Leader of the Free World', 'Have every treaty ally at 85+ relations.', 'Foreign', 30, 'Rare', (g) => pres(g) && g.foreign.filter((f) => f.ally).every((f) => f.relation >= 85)),
  ach('legacy-150', 'Historians Approve', 'Reach a legacy score of 150.', 'Legacy', 30, 'Rare', (g) => g.legacy >= 150, (g) => [Math.min(150, Math.max(0, g.legacy)), 150]),
  ach('legacy-250', 'Mount Rushmore', 'Reach a legacy score of 250.', 'Legacy', 80, 'Legendary', (g) => g.legacy >= 250, (g) => [Math.min(250, Math.max(0, g.legacy)), 250]),
];
export const TOTAL_POINTS = ACHIEVEMENTS.reduce((a, x) => a + x.points, 0);
/** Checks all achievements, records new unlocks on the game, and returns them for banners. */
export function evaluateAchievements(g: GameState): Achievement[] {
  g.achievements = g.achievements ?? []; g.newAchievements = g.newAchievements ?? []; const out: Achievement[] = [];
  for (const a of ACHIEVEMENTS) if (!g.achievements.includes(a.id)) { let ok = false; try { ok = a.check(g); } catch { ok = false; } if (ok) { g.achievements.push(a.id); g.newAchievements.push(a.id); out.push(a); } }
  return out;
}
const KEY = 'potus-achievements';
/** Lifetime achievements persist across campaigns. */
export async function loadLifetime(a: StorageAdapter): Promise<Record<string, number>> { try { const s = await a.getItem(KEY); return s ? JSON.parse(s) : {}; } catch { return {}; } }
let lifetimeChain: Promise<unknown> = Promise.resolve();
export function updateLifetime(a: StorageAdapter, incoming: Record<string, number>): Promise<Record<string, number>> {
  const task = lifetimeChain.catch(() => undefined).then(async () => {
    const cur = await loadLifetime(a); let changed = false;
    for (const [id, at] of Object.entries(incoming)) {
      if (!cur[id]) { cur[id] = at; changed = true; }
      else if (at && at < cur[id]) { cur[id] = at; changed = true; }
    }
    if (changed) await a.setItem(KEY, JSON.stringify(cur));
    return cur;
  });
  lifetimeChain = task;
  return task;
}
export async function recordLifetime(a: StorageAdapter, ids: string[]): Promise<Record<string, number>> {
  const now = Date.now();
  return updateLifetime(a, Object.fromEntries(ids.map((id) => [id, now])));
}
