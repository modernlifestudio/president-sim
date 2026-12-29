import { describe, expect, it, vi } from 'vitest';
import * as E from '../src/engine';
import type { DailyMode, DailyCrisisState, StreakOutcome } from '../src/engine';

import type { StorageAdapter } from '../src/engine/save';
const D = E;
const P = E;
const { mergeEntitlements } = E;

const memStore = (): StorageAdapter => {
  const m = new Map<string, string>();
  return {
    getItem: async (k) => m.get(k) ?? null,
    setItem: async (k, v) => { m.set(k, v); },
    removeItem: async (k) => { m.delete(k); },
  };
};

function path(date: string, mode: DailyMode = 'standard', best = true): string[] {
  const choices: string[] = [];
  for (let s = D.dailyStep(date, mode, choices); s; s = D.dailyStep(date, mode, choices)) {
    const options = [...s.options].sort((a, b) => best ? b.quality - a.quality : a.quality - b.quality);
    expect(options.length).toBeGreaterThan(0);
    choices.push(options[0].id);
    if (choices.length > D.dailyDecisionCount(mode)) throw new Error('Daily Crisis did not finish');
  }
  return choices;
}

function play(s: DailyCrisisState, date: string, mode: DailyMode = 'standard'): StreakOutcome {
  return D.recordDailyRun(s, date, mode, path(date, mode), date);
}

function playDays(dates: string[]): DailyCrisisState {
  return dates.reduce((s, d) => play(s, d).state, D.emptyDailyState());
}

describe('Daily Crisis seeding', () => {
  it('selects the same crisis, decisions and scores for the same date', () => {
    for (let i = 0; i < 30; i++) {
      const date = D.addDays('2026-12-20', i);
      expect(D.dailyPick(date)).toEqual(D.dailyPick(String(date)));
      for (const mode of ['standard', 'hard'] as const) {
        const choices = path(date, mode);
        expect(choices).toHaveLength(D.dailyDecisionCount(mode));
        expect(path(date, mode)).toEqual(choices);
        for (let n = 0; n < choices.length; n++) {
          expect(D.dailyStep(date, mode, choices.slice(0, n))).toEqual(D.dailyStep(date, mode, choices.slice(0, n)));
        }
        expect(D.dailyStep(date, mode, choices)).toBeNull();
        const score = D.dailyScore(date, mode, choices);
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
        expect(D.dailyScore(date, mode, choices)).toBe(score);
      }
    }
  });

  it('keeps a stable selection for a known date and varies crises across days', () => {
    expect(D.dailyPick('2026-12-29')).toMatchInlineSnapshot(`
      {
        "chainRootId": "cr-heat-1",
        "date": "2026-12-29",
        "scenarioId": "sc-110-global-internet-outage",
      }
    `);
    const picks = new Set(Array.from({ length: 14 }, (_, i) => JSON.stringify({ ...D.dailyPick(D.addDays('2026-12-29', i)), date: undefined })));
    expect(picks.size).toBeGreaterThan(1);
  });

  it('changes days at midnight UTC', () => {
    expect(D.utcDateKey(new Date('2026-12-29T23:59:59Z'))).toBe('2026-12-29');
    expect(D.utcDateKey(new Date('2026-12-30T00:00:00Z'))).toBe('2026-12-30');
    expect(D.utcDateKey(new Date('2026-12-29T19:30:00-05:00'))).toBe('2026-12-30');
    expect(D.addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('Daily Crisis streaks and freezes', () => {
  it('starts at one and increases once per consecutive day', () => {
    let s = D.emptyDailyState();
    expect(D.currentStreak(s, '2026-12-28')).toBe(0);
    s = play(s, '2026-12-28').state;
    expect(s.streak).toBe(1);
    const next = play(s, '2026-12-29');
    expect(next).toMatchObject({ counted: true, continued: true, freezeUsed: false });
    s = next.state;
    expect(s.streak).toBe(2);
    const replay = play(s, '2026-12-29');
    expect(replay.counted).toBe(false);
    const hard = play(replay.state, '2026-12-29', 'hard');
    expect(hard.counted).toBe(false);
    expect(hard.state.streak).toBe(2);
    expect(D.completedToday(hard.state, '2026-12-29')).toBe(true);
  });

  it('automatically freezes one missed day per week', () => {
    const initial = playDays(['2026-12-28']);
    expect(D.currentStreak(initial, '2026-12-30')).toBe(1);
    const frozen = play(initial, '2026-12-30');
    expect(frozen).toMatchObject({ counted: true, freezeUsed: true, continued: true });
    expect(frozen.state.streak).toBe(2);
    expect(frozen.state.frozenDays).toEqual(['2026-12-29']);
    expect(D.freezeAvailableThisWeek(frozen.state, '2026-12-30')).toBe(false);
    expect(initial.frozenDays).toEqual([]);

    expect(D.currentStreak(frozen.state, '2027-01-01')).toBe(0);
    const reset = play(frozen.state, '2027-01-01');
    expect(reset.freezeUsed).toBe(false);
    expect(reset.state.streak).toBe(1);
    expect(reset.state.bestStreak).toBe(2);
    expect(D.unlockedTitle(reset.state.bestStreak)?.id).toBe('rookie');
  });

  it('makes a new freeze available in the following ISO week', () => {
    const continuing = playDays(['2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(continuing.streak).toBe(6);
    expect(D.freezeAvailableThisWeek(continuing, '2027-01-04')).toBe(true);
    const nextWeek = play(continuing, '2027-01-05');
    expect(nextWeek.freezeUsed).toBe(true);
    expect(nextWeek.state.streak).toBe(7);
    expect(nextWeek.state.frozenDays).toEqual(['2026-12-29', '2027-01-04']);
    expect(nextWeek.state.freezeWeeks).toEqual(['2026-W53', '2027-W01']);
  });

  it('resets after two or more missed days without consuming a freeze', () => {
    const s = playDays(['2026-12-28', '2026-12-29']);
    expect(D.currentStreak(s, '2027-01-01')).toBe(0);
    const out = play(s, '2027-01-01');
    expect(out.state.streak).toBe(1);
    expect(out.state.bestStreak).toBe(2);
    expect(out.freezeUsed).toBe(false);
    expect(out.state.frozenDays).toEqual([]);
  });

  it('saves archive runs without changing the streak and keeps the best score', async () => {
    const store = memStore();
    const today = '2026-12-29';
    const s = play(D.emptyDailyState(), today).state;
    const yesterday = '2026-12-28';
    const archive = D.recordDailyRun(s, yesterday, 'standard', path(yesterday), today);
    expect(archive.counted).toBe(false);
    expect(archive.state.streak).toBe(s.streak);
    expect(archive.state.lastDate).toBe(today);
    const worse = D.recordDailyRun(archive.state, today, 'standard', path(today, 'standard', false), today);
    expect(worse.state.runs[today]?.standard).toEqual(s.runs[today]?.standard);

    const saved = { ...worse.state, reminderAsked: true, reminderEnabled: true, reminderHour: 8 };
    await D.saveDailyState(store, saved);
    expect(await D.loadDailyState(store)).toEqual(saved);
    await store.setItem(D.DAILY_KEY, 'not json');
    expect(await D.loadDailyState(store)).toEqual(D.emptyDailyState());
  });

  it('maps completed daily crises to Game Center achievements', () => {
    const empty = D.dailyAchievementProgress(D.emptyDailyState());
    expect(empty.every((a) => a.percent === 0)).toBe(true);
    const first = D.dailyAchievementProgress(playDays(['2026-12-29']));
    expect(first.find((a) => a.id === D.DAILY_ACHIEVEMENTS.first)?.percent).toBe(100);
    const week = playDays(Array.from({ length: 7 }, (_, i) => D.addDays('2026-12-28', i)));
    expect(D.dailyAchievementProgress(week).find((a) => a.id === D.DAILY_ACHIEVEMENTS.streak7)?.percent).toBe(100);
  });
});

describe('Challenge Pass gating', () => {
  const today = '2026-12-29';
  it('allows today for free players and locks Hard mode and the archive', () => {
    expect(D.canPlayDaily(today, today, false)).toBe(true);
    expect(D.canPlayHardMode(false)).toBe(false);
    expect(D.canPlayHardMode(P.hasChallengePass({ fullUnlock: true }))).toBe(false);
    expect(D.archiveDates(today)).toEqual(['2026-12-28', '2026-12-27', '2026-12-26', '2026-12-25', '2026-12-24', '2026-12-23', '2026-12-22']);
    for (const d of D.archiveDates(today)) expect(D.canPlayDaily(d, today, false)).toBe(false);
  });

  it('purchases only the Challenge Pass and persists access', async () => {
    const store = memStore();
    const adapter = P.mockAdapter();
    const purchase = vi.spyOn(adapter, 'purchase');
    const out = await P.buyChallengePass(adapter, store);
    expect(out.result).toBe('purchased');
    expect(purchase).toHaveBeenCalledWith('com.modernlifestudio.presidentsim.challengepass');
    const ent = await P.loadEntitlements(store);
    const has = P.hasChallengePass(ent);
    expect(has).toBe(true);
    expect(ent.fullUnlock).toBe(false);
    expect(ent.scenarioPacks ?? []).toEqual([]);
    expect(D.canPlayHardMode(has)).toBe(true);
    expect(D.canPlayDaily(today, today, has)).toBe(true);
    for (const d of D.archiveDates(today)) expect(D.canPlayDaily(d, today, has)).toBe(true);
    expect(D.canPlayDaily('2026-12-21', today, has)).toBe(false);
    expect(D.canPlayDaily('2026-12-30', today, has)).toBe(false);
    await P.buyChallengePass(adapter, store);
    expect(purchase).toHaveBeenCalledTimes(1);
  });

  it.each(['cancelled', 'error'] as const)('does not unlock after a %s purchase', async (outcome) => {
    const store = memStore();
    const out = await P.buyChallengePass(P.mockAdapter({ outcome }), store);
    expect(out.result).toBe(outcome);
    expect(P.hasChallengePass(await P.loadEntitlements(store))).toBe(false);
  });

  it('does not unlock when the store is unavailable or throws', async () => {
    const store = memStore();
    expect((await P.buyChallengePass(P.mockAdapter({ available: false }), store)).result).toBe('unavailable');
    expect((await P.buyChallengePass(P.mockAdapter({ throws: true }), store)).result).toBe('error');
    expect(P.hasChallengePass(await P.loadEntitlements(store))).toBe(false);
  });

  it('restores the Challenge Pass and ignores unrelated products', async () => {
    const none = memStore();
    expect((await P.restorePurchases(P.mockAdapter({ owned: [P.ALL_PRODUCT_IDS[2]] }), none)).result).toBe('restored');
    expect(P.hasChallengePass(await P.loadEntitlements(none))).toBe(false);
    const empty = memStore();
    expect((await P.restorePurchases(P.mockAdapter({ owned: [] }), empty)).result).toBe('nothing-to-restore');
    const store = memStore();
    const out = await P.restorePurchases(P.mockAdapter({ owned: [P.CHALLENGE_PASS_PRODUCT_ID] }), store);
    expect(out.result).toBe('restored');
    expect(P.hasChallengePass(await P.loadEntitlements(store))).toBe(true);
  });

  it('preserves the Challenge Pass when other products are bought or restored and through cloud sync', async () => {
    const store = memStore();
    await P.buyChallengePass(P.mockAdapter(), store);
    await P.buyScenarioPack(P.mockAdapter(), store, 'greenland');
    expect(P.hasChallengePass(await P.loadEntitlements(store))).toBe(true);
    await P.buyFullGame(P.mockAdapter(), store);
    expect(P.hasChallengePass(await P.loadEntitlements(store))).toBe(true);
    await P.restorePurchases(P.mockAdapter({ owned: [P.FULL_UNLOCK_PRODUCT_ID] }), store);
    const ent = await P.loadEntitlements(store);
    expect(ent).toMatchObject({ fullUnlock: true, challengePass: true, scenarioPacks: ['greenland'] });
    expect(mergeEntitlements({ fullUnlock: false }, ent).challengePass).toBe(true);
    expect(mergeEntitlements(ent, { fullUnlock: false }).challengePass).toBe(true);
  });
});

import { ALL_SCENARIOS } from '../src/engine/scenarios/library';
import { loadContent } from '../src/content/loader';
import { hashStr } from '../src/engine/rng';

describe('Daily Crisis non-repeating cycles', () => {
  const chains = () => loadContent().list.filter((e) => e.id.startsWith('cr-') && e.id.endsWith('-1') && e.offices.includes('president')).sort((a, b) => (a.id < b.id ? -1 : 1));
  const scenarios = () => [...ALL_SCENARIOS].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  it('shows every opening crisis and every aftermath chain once in each cycle', () => {
    expect(scenarios()).toHaveLength(170);
    expect(chains()).toHaveLength(31);
    for (let cycle = 0; cycle < 3; cycle++) {
      const picked = Array.from({ length: 170 }, (_, i) => D.dailyPick(D.addDays(D.DAILY_CYCLE_START, cycle * 170 + i)).scenarioId);
      expect(new Set(picked)).toEqual(new Set(scenarios().map((s) => s.id)));
      const aftermath = Array.from({ length: 31 }, (_, i) => D.dailyPick(D.addDays(D.DAILY_CYCLE_START, cycle * 31 + i)).chainRootId);
      expect(new Set(aftermath)).toEqual(new Set(chains().map((e) => e.id)));
    }
    const first = Array.from({ length: 170 }, (_, i) => D.dailyPick(D.addDays(D.DAILY_CYCLE_START, i)).scenarioId);
    const second = Array.from({ length: 170 }, (_, i) => D.dailyPick(D.addDays(D.DAILY_CYCLE_START, 170 + i)).scenarioId);
    expect(second).not.toEqual(first);
  });

  it('avoids close repeats across the transition and cycle boundaries', () => {
    const dates = Array.from({ length: 800 }, (_, i) => D.addDays(D.DAILY_CYCLE_START, i - 10));
    const picks = dates.map((d) => D.dailyPick(d));
    for (let i = 10; i < picks.length; i++) {
      for (let gap = 1; gap <= 10; gap++) expect(picks[i].scenarioId).not.toBe(picks[i - gap].scenarioId);
      for (let gap = 1; gap <= 5; gap++) expect(picks[i].chainRootId).not.toBe(picks[i - gap].chainRootId);
    }
  });

  it('keeps the same selection when dates are requested in a different order', () => {
    const dates = Array.from({ length: 400 }, (_, i) => D.addDays(D.DAILY_CYCLE_START, i));
    const forward = dates.map((d) => D.dailyPick(d));
    expect([...dates].reverse().map((d) => D.dailyPick(d)).reverse()).toEqual(forward);
    const pick = D.dailyPick('2027-01-01');
    expect(pick).toEqual(D.dailyPick(D.utcDateKey(new Date('2027-01-01T23:59:59Z'))));
    expect(pick).toEqual(D.dailyPick(D.utcDateKey(new Date('2026-12-31T19:00:00-05:00'))));
  });

  it('preserves earlier dates and resolves saved runs from before the cycle', async () => {
    const pool = scenarios(), roots = chains();
    let state = D.emptyDailyState();
    for (let i = 30; i >= 1; i--) {
      const date = D.addDays(D.DAILY_CYCLE_START, -i);
      expect(D.dailyPick(date)).toEqual({
        date,
        scenarioId: pool[hashStr('president-sim-daily-crisis:' + date) % pool.length].id,
        chainRootId: roots[hashStr('president-sim-daily-aftermath:' + date) % roots.length].id,
      });
      if (i <= 7) state = play(state, date).state;
    }
    const store = memStore();
    await D.saveDailyState(store, state);
    const loaded = await D.loadDailyState(store);
    expect(loaded).toEqual(state);
    for (const [date, runs] of Object.entries(loaded.runs)) {
      const run = runs.standard!;
      const entries = D.dailyBreakdown(date, 'standard', run.choices);
      expect(entries).toHaveLength(3);
      expect(D.dailyScore(date, 'standard', run.choices)).toBe(run.score);
      expect(D.dailyGrade(run.score)).toBe(run.grade);
    }
    expect(D.currentStreak(loaded, D.DAILY_CYCLE_START)).toBe(state.streak);
  });

  it('gives playable standard and Hard mode crises through every new cycle', () => {
    for (let i = 0; i < 170; i++) {
      const date = D.addDays(D.DAILY_CYCLE_START, i);
      for (const mode of ['standard', 'hard'] as const) {
        const choices = path(date, mode, i % 2 === 0);
        expect(choices).toHaveLength(D.dailyDecisionCount(mode));
        expect(D.dailyBreakdown(date, mode, choices)).toHaveLength(choices.length);
      }
    }
  });
});

describe('Daily Crisis score breakdown', () => {
  it('lists each decision and rates the chosen option against its alternatives', () => {
    const date = '2026-12-29';
    const choices = path(date);
    const entries = D.dailyBreakdown(date, 'standard', choices);
    expect(entries.map((e) => e.option.id)).toEqual(choices);
    expect(entries.every((e) => e.rating === 'best' || e.rating === 'equal')).toBe(true);
    const worst = D.dailyBreakdown(date, 'standard', path(date, 'standard', false));
    expect(worst.every((e) => e.rating === 'worst' || e.rating === 'equal')).toBe(true);
    expect(D.dailyScore(date, 'standard', choices)).toBe(100);
    expect(D.dailyScore(date, 'standard', path(date, 'standard', false))).toBe(0);

    const base = entries[0].step;
    const opt = base.options[0];
    const step = { ...base, options: [10, 7, 2, 0].map((quality, i) => ({ ...opt, id: String(i), quality })) };
    expect([0, 1, 2, 3].map((i) => D.dailyChoiceRating(step, String(i)))).toEqual(['best', 'good', 'risky', 'worst']);
    expect(D.dailyChoiceRating(step, 'missing')).toBeNull();
    expect(D.dailyChoiceRating({ ...base, options: [opt, { ...opt, id: 'tie' }] }, 'tie')).toBe('equal');
    expect(D.dailyBreakdown(date, 'standard', ['missing'])).toEqual([]);
  });

  it('assigns letter grades at the displayed boundaries', () => {
    expect([100, 90, 89, 75, 74, 60, 59, 40, 39, 0].map(D.dailyGrade)).toEqual(['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D', 'F', 'F']);
  });

  it('has the effects used to describe Hard mode crisis outcomes', () => {
    const date = '2026-12-29';
    const choices = path(date, 'hard');
    const step = D.dailyStep(date, 'hard', choices.slice(0, 2))!;
    expect(step.source).toBe('crisis');
    expect(D.dailyCrisisEffects(step, choices[2]).length).toBeGreaterThan(0);
    expect(D.dailyCrisisEffects(step, 'missing')).toEqual([]);
  });
});
