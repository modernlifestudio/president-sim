import { loadContent } from '../src/content/loader';
import { localizedBillTitle } from '../src/i18n/content';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
import * as E from '../src/engine';
import type { CloudKV } from '../src/engine/cloudSync';
import { evaluateGameCenterAchievements } from '../src/ui/gameCenter';
import { setLocalePreference } from '../src/i18n';
import { vt } from '../src/i18n/voters';
import { voterHistoryTitle } from '../src/i18n/voterHistory';
import translations from '../src/i18n/voters-translations.json';

const president = (party: 'D' | 'R' = 'D') => {
  const g = E.newGame({ scenario: 'president', mode: 'presidential', seed: 7, party });
  g.office = 'president';
  g.capital = 30;
  return g;
};
const cloudStore = (): CloudKV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, isAvailable: async () => true, getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); } };
};
const tick = (g: E.GameState, n = 1) => { for (let i = 0; i < n; i++) { g.turn++; E.stepVoters(g); } };
const ended = (won: boolean) => {
  const g = E.newGame({ scenario: 'president', mode: 'campaign', seed: 4 });
  g.elections.push({ kind: 'president', won } as E.GameState['elections'][number]);
  g.gameOver = true;
  g.endReason = won ? 'Campaign won' : 'Defeated in the election';
  E.recordFinalEnding(g);
  return g;
};
const termFor = (g: E.GameState, ending: E.LegacyEnding, patch: Partial<E.LegacyTerm> = {}, debt = 12): E.LegacyTerm => ({
  term: 1, name: 'Alex Morgan', party: g.settings.party, role: 'founder',
  fromYear: g.year, toYear: g.year + 4, startTurn: 0, endTurn: g.turn, ending,
  libraryScore: 50, startDebtToGdp: 100, approval: [], approvalStart: 50, approvalAverage: 50,
  approvalEnd: g.approval, decisions: [], laws: 0, crises: 0, peakScandal: 0,
  state: { debt: 0, debtToGdp: 100 + debt, allies: [], allianceStrength: 0, scandal: 0 }, pacts: {}, ...patch,
});

afterEach(() => setLocalePreference('en'));

describe('Voter groups and policy programs', () => {
  it('starts every voter group undecided regardless of party', () => {
    for (const party of ['D', 'R'] as const) {
      const g = president(party);
      expect(Object.keys(g.voters!.approval)).toHaveLength(6);
      expect(new Set(Object.values(g.voters!.approval))).toEqual(new Set([50]));
    }
    expect(E.VOTER_BLOCS.reduce((s, b) => s + b.share, 0)).toBeCloseTo(1);
  });

  it('gives every policy a benefit, a drawback, supporters and opponents', () => {
    expect(E.DEEP_POLICIES).toHaveLength(18);
    expect(new Set(E.DEEP_POLICIES.map((p) => p.id)).size).toBe(18);
    for (const a of E.POLICY_AREAS) expect(E.DEEP_POLICIES.filter((p) => p.area === a.id)).toHaveLength(3);
    for (const p of E.DEEP_POLICIES) {
      expect(p.benefit.length).toBeGreaterThan(0);
      expect(p.drawback.length).toBeGreaterThan(0);
      expect(p.voters.some((v) => v > 0)).toBe(true);
      expect(p.voters.some((v) => v < 0)).toBe(true);
      const d = president('D'), r = president('R');
      expect(E.previewPolicy(d, p.id)).toEqual(E.previewPolicy(r, p.id));
    }
  });

  it('previews without changing the game and adopts the previewed policy', () => {
    const g = president();
    const before = JSON.stringify(g);
    const p = E.previewPolicy(g, 'housing-public')!;
    expect(JSON.stringify(g)).toBe(before);
    const other = g.budget.other, capital = g.capital;
    expect(E.adoptPolicy(g, 'housing-public').ok).toBe(true);
    expect(g.capital).toBe(capital - p.capital);
    expect(g.budget.other).toBeCloseTo(other + p.costBn);
    for (const id of E.BLOC_IDS) expect(g.voters!.approval[id]).toBeCloseTo(50 + p.voters[id]);
  });

  it('trades budget impact against reach, voter support and timing', () => {
    const g = president();
    const base = E.previewPolicy(g, 'health-public')!;
    const pilot = E.previewPolicy(g, 'health-public', { scale: 'pilot', funding: 'federal', rollout: 'immediate' })!;
    const expanded = E.previewPolicy(g, 'health-public', { scale: 'expanded', funding: 'federal', rollout: 'immediate' })!;
    const offset = E.previewPolicy(g, 'health-public', { scale: 'standard', funding: 'offset', rollout: 'immediate' })!;
    const shared = E.previewPolicy(g, 'health-public', { scale: 'standard', funding: 'shared', rollout: 'immediate' })!;
    const phased = E.previewPolicy(g, 'health-public', { scale: 'standard', funding: 'federal', rollout: 'phased' })!;
    expect(pilot.costBn).toBeLessThan(base.costBn);
    expect(expanded.capital).toBeGreaterThan(base.capital);
    expect(offset.costBn).toBeLessThan(base.costBn);
    expect(offset.voters.retirees).toBeLessThan(base.voters.retirees);
    expect(shared.costBn).toBeLessThan(base.costBn);
    expect(shared.voters.rural).toBeGreaterThan(base.voters.rural);
    expect(phased.delay).toBe(3);
    expect(phased.initialInflation).toBe(0);
    expect(E.previewPolicy(g, 'tax-balance', { scale: 'standard', funding: 'offset', rollout: 'immediate' })!.blocker).toBeTruthy();
  });

  it('delays phased programs and removes their budget impact when they expire', () => {
    const g = president();
    const other = g.budget.other;
    expect(E.adoptPolicy(g, 'energy-grid', { scale: 'standard', funding: 'federal', rollout: 'phased' }).ok).toBe(true);
    tick(g, 2);
    expect(g.budget.other).toBe(other);
    tick(g);
    expect(g.budget.other).toBe(other + 45);
    tick(g, 11);
    expect(g.voters!.active).toHaveLength(1);
    tick(g);
    expect(g.voters!.active).toHaveLength(0);
    expect(g.budget.other).toBe(other);
  });

  it('enforces limits and cooldown periods and reverses early endings', () => {
    const g = president();
    const other = g.budget.other;
    expect(E.adoptPolicy(g, 'housing-public').ok).toBe(true);
    expect(E.adoptPolicy(g, 'housing-private').ok).toBe(false);
    expect(E.adoptPolicy(g, 'energy-clean').ok).toBe(true);
    expect(E.adoptPolicy(g, 'tax-cuts').ok).toBe(true);
    expect(E.adoptPolicy(g, 'work-training').ok).toBe(false);
    expect(E.policyInteractions(g).map((x) => x.id)).toEqual(expect.arrayContaining(['construction', 'stimulus']));
    const families = g.voters!.approval.families;
    expect(E.repealPolicy(g, 'housing-public').ok).toBe(true);
    expect(g.voters!.approval.families).toBeCloseTo(families - 5);
    expect(g.budget.other).toBeCloseTo(other + 80 + 90);
    expect(E.adoptPolicy(g, 'housing-private').ok).toBe(false);
    tick(g, 2);
    expect(E.adoptPolicy(g, 'housing-private').ok).toBe(true);
  });

  it('blocks policies without the presidency or enough political capital', () => {
    const g = president();
    g.capital = 0;
    expect(E.adoptPolicy(g, 'tax-cuts').ok).toBe(false);
    g.capital = 10; g.office = 'senator';
    expect(E.adoptPolicy(g, 'tax-cuts').ok).toBe(false);
    expect(g.voters!.active).toHaveLength(0);
  });

  it('reacts to legislation, budgets and town halls and influences elections', () => {
    const g = president();
    E.reactToMeasure(g, 'Test measure', 'healthcare', -1, 1, 'law');
    expect(g.voters!.approval.retirees).toBeGreaterThan(g.voters!.approval.business);
    const before = { ...g.budget };
    expect(E.setBudget(g, { healthcare: before.healthcare + 200 })).toBe(true);
    expect(g.voters!.history[0].kind).toBe('budget');
    const capital = g.capital;
    expect(E.holdTownHall(g, 'young').ok).toBe(true);
    expect(g.capital).toBe(capital - 1);
    expect(E.holdTownHall(g, 'rural').ok).toBe(false);
    g.turn += 1;
    expect(E.holdTownHall(g, 'young').ok).toBe(false);
    g.turn += 3;
    expect(E.holdTownHall(g, 'young').ok).toBe(true);
    for (const id of E.BLOC_IDS) g.voters!.approval[id] = 90;
    expect(E.voterElectionEffect(g)).toBe(2);
    for (const id of E.BLOC_IDS) g.voters!.approval[id] = 10;
    expect(E.voterElectionEffect(g)).toBe(-2);
  });

  it('advances programs through the normal monthly turn', () => {
    const g = president();
    E.adoptPolicy(g, 'work-training', { scale: 'standard', funding: 'federal', rollout: 'phased' });
    for (let i = 0; i < 3; i++) E.advanceTurn(g);
    expect(g.voters!.active[0]?.applied).toBe(true);
  });
});

describe('Endings, saves and achievements', () => {
  it('classifies presidential chapters without regard to party', () => {
    const cases: { id: E.EndingId; kind: E.LegacyEnding; setup?: (g: E.GameState) => void; patch?: Partial<E.LegacyTerm>; debt?: number }[] = [
      { id: 'removed', kind: 'removed' },
      { id: 'defeated', kind: 'defeated' },
      { id: 'divided', kind: 'transition', setup: (g) => { g.approval = 20; } },
      { id: 'retired', kind: 'retired' },
      { id: 'coalition', kind: 'transition', setup: (g) => { for (const id of E.BLOC_IDS) g.voters!.approval[id] = 65; } },
      { id: 'lawmaker', kind: 'transition', patch: { laws: 5 }, setup: (g) => { g.voters!.adopted = 2; } },
      { id: 'fiscal', kind: 'transition', debt: 2 },
      { id: 'crisis', kind: 'transition', patch: { crises: 3 } },
      { id: 'prosperity', kind: 'transition', setup: (g) => { g.economy.gdpGrowth = 3; g.economy.inflation = 2; g.economy.unemployment = 4; } },
      { id: 'renewed', kind: 'reelected' },
      { id: 'handover', kind: 'transition' },
    ];
    for (const c of cases) for (const party of ['D', 'R'] as const) {
      const g = president(party);
      g.approval = 55;
      Object.assign(g.economy, { gdpGrowth: 1, inflation: 4, unemployment: 6 });
      c.setup?.(g);
      E.recordTermEnding(g, termFor(g, c.kind, c.patch, c.debt));
      expect(g.endings!.reached.map((e) => e.id)).toEqual([c.id]);
    }
    expect(ended(true).endings!.reached.map((e) => e.id)).toEqual(['campaign_win']);
    expect(ended(false).endings!.reached.map((e) => e.id)).toEqual(['defeated']);
  });

  it('allows a free player to retire after one year and records only one ending', () => {
    const g = president();
    g.settings.fullGameUnlocked = false;
    g.monthsAsPresident = 11;
    expect(E.concludePresidency(g)).toBe(false);
    g.monthsAsPresident = 12;
    expect(E.concludePresidency(g)).toBe(true);
    expect(g.gameOver).toBe(true);
    expect(g.endings!.reached.map((e) => e.id)).toEqual(['retired']);
    expect(E.concludePresidency(g)).toBe(false);
    expect(E.deserialize(E.serialize(g)).endings!.reached).toHaveLength(1);
  });

  it('migrates older saves and preserves current voter and ending data', () => {
    const g = president();
    g.monthsAsPresident = 12;
    E.adoptPolicy(g, 'work-training');
    expect(E.concludePresidency(g)).toBe(true);
    expect(E.deserialize(E.serialize(g))).toEqual(g);
    const old = JSON.parse(JSON.stringify(g)) as E.GameState;
    delete old.voters; delete old.endings;
    const migrated = E.deserialize(E.serialize(old));
    expect(migrated.voters).toEqual(E.initialVoters());
    expect(migrated.endings!.reached.map((e) => e.id)).toEqual(['retired']);
    expect(E.deserialize(E.serialize(migrated))).toEqual(migrated);
  });

  it('keeps endings in the existing lifetime record across separate games', async () => {
    const a = E.memoryAdapter();
    await E.recordLifetime(a, ['existing']);
    const listener = vi.fn();
    const unsub = E.subscribeEndings(listener);
    await Promise.all([
      E.saveSlot(a, 'slot1', ended(true)),
      E.saveSlot(a, 'slot2', ended(false)),
      E.recordLifetime(a, ['another']),
    ]);
    unsub();
    expect(listener).toHaveBeenCalled();
    await E.deleteSlot(a, 'slot1');
    await E.saveSlot(a, 'autosave', president());
    const life = await E.loadLifetime(a);
    expect(Object.keys(life).sort()).toEqual(['another', 'existing', 'presidentsim_ending_campaign_win', 'presidentsim_ending_defeated']);
    expect(JSON.parse((await a.getItem('potus-achievements'))!)).toEqual(life);
  });

  it('restores old local saves and syncs the collection through existing iCloud sync', async () => {
    const a = E.memoryAdapter(), b = E.memoryAdapter(), cloud = cloudStore();
    const old = ended(true);
    delete old.endings; delete old.voters;
    await a.setItem('potus:slot1', E.serialize(old));
    expect(Object.keys(await E.restoreEndingsCollection(a))).toEqual(['campaign_win']);
    await E.saveSlot(b, 'slot2', ended(false));
    const listener = vi.fn();
    const unsub = E.subscribeEndings(listener);
    expect((await E.syncAll(a, cloud)).status).toBe('synced');
    expect((await E.syncAll(b, cloud)).status).toBe('synced');
    expect((await E.syncAll(a, cloud)).status).toBe('synced');
    unsub();
    for (const store of [a, b]) {
      expect(Object.keys(await E.updateEndingsCollection(store)).sort()).toEqual(['campaign_win', 'defeated']);
    }
    expect(listener).toHaveBeenCalled();
  });

  it('collects endings from a pulled cloud save', async () => {
    const a = E.memoryAdapter(), b = E.memoryAdapter(), cloud = cloudStore();
    await E.saveSlot(a, 'slot1', ended(true));
    await E.syncAll(a, cloud);
    cloud.m.delete('potus-achievements');
    expect((await E.syncAll(b, cloud)).pulled).toContain('slot1');
    expect((await E.loadLifetime(b)).presidentsim_ending_campaign_win).toBeGreaterThan(0);
    expect(JSON.parse(cloud.m.get('potus-achievements')!).presidentsim_ending_campaign_win).toBeGreaterThan(0);
  });

  it('uses 80 points and reports the completion achievement only for every ending', async () => {
    const points = E.ENDINGS.reduce((s, e) => s + e.points, 0) + E.ALL_ENDINGS_ACHIEVEMENT.points;
    expect(E.ENDINGS).toHaveLength(12);
    expect(points).toBe(80);
    const ids = E.ENDINGS.map((e) => e.gameCenterId);
    expect(new Set(ids).size).toBe(12);
    expect(evaluateGameCenterAchievements(ended(true))).toContainEqual({ id: 'presidentsim_ending_campaign_win', percent: 100 });
    const a = E.memoryAdapter();
    const partial = Object.fromEntries(E.ENDINGS.slice(0, -1).map((e) => [e.id, { firstAt: 1, year: 2027, name: '' }]));
    let c = await E.updateEndingsCollection(a, partial);
    expect(E.endingAchievementProgress(c).map((x) => x.id)).not.toContain('presidentsim_ending_all');
    const last = E.ENDINGS[E.ENDINGS.length - 1];
    c = await E.updateEndingsCollection(a, { [last.id]: { firstAt: 2, year: 2027, name: '' } });
    expect(E.endingAchievementProgress(c)).toContainEqual({ id: 'presidentsim_ending_all', percent: 100 });
    expect((await E.loadLifetime(a)).presidentsim_ending_all).toBeGreaterThan(0);
    const script = readFileSync('asc_endings.py', 'utf8');
    for (const e of E.ENDINGS) expect(script).toContain('"' + e.id + '": (');
  });
});

describe('Translations for voters and endings', () => {
  it('translates all policies, voter groups and endings with matching placeholders', () => {
    const source = [
      ...E.VOTER_BLOCS.flatMap((b) => [b.name, b.priority]),
      ...E.POLICY_AREAS.map((a) => a.name),
      ...E.DEEP_POLICIES.flatMap((p) => [p.name, p.benefit, p.drawback]),
      ...Object.values(E.POLICY_EFFECT_LABELS),
      ...E.ENDINGS.flatMap((e) => [e.title, e.description, e.hint]),
    ];
    const data = translations as Record<string, Record<string, string>>;
    for (const locale of ['de', 'ja', 'ko'] as const) {
      setLocalePreference(locale);
      for (const s of source) expect(vt(s).length > 0 && Boolean(data[locale][s])).toBe(true);
      for (const [k, v] of Object.entries(data[locale])) {
        expect((v.match(/\{\{\w+\}\}/g) ?? []).sort()).toEqual((k.match(/\{\{\w+\}\}/g) ?? []).sort());
      }
      expect(vt('{{n}} of {{total}} endings collected', { n: 2, total: 12 })).not.toContain('{{');
    }
  });

  it('localizes stored decisions and laws in the recent reactions list', () => {
    const g = president();
    setLocalePreference('de');
    const deltas = E.initialVoters().approval;
    const changedEvents = Object.values(loadContent().events).filter((e) => e.options.length > 0).filter((e) => {
      const title = e.title + ': ' + e.options[0].label;
      return voterHistoryTitle(g, { turn: 0, title, kind: 'decision', deltas }) !== title;
    });
    expect(changedEvents.length).toBeGreaterThan(0);
    const [id, bill] = Object.entries(E.BILL_BY_ID).find(([key, b]) => localizedBillTitle({ title: b.title, templateId: key }) !== b.title)!;
    const g2 = president();
    g2.bills.push({ ...({ id: 'b', title: bill.title, templateId: id } as E.Bill) });
    expect(voterHistoryTitle(g2, { turn: 0, title: 'Veto: ' + bill.title, kind: 'veto', deltas }))
      .toBe('Veto: ' + localizedBillTitle({ title: bill.title, templateId: id }));
  });
});
