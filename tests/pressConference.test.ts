import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import * as E from '../src/engine';
import { voterHistoryTitle } from '../src/i18n/voterHistory';

const game = (unlocked = true) => {
  const g = E.newGame({ scenario: 'president', mode: 'presidential', seed: 7, fullGameUnlocked: unlocked });
  g.office = 'president';
  g.approval = 50;
  return g;
};

function play(g: E.GameState, answer: E.PressAnswer) {
  expect(E.startPressConference(g).ok).toBe(true);
  for (let i = 0; i < E.PRESS_QUESTIONS; i++) {
    const r = E.answerPressQuestion(g, answer);
    expect(r.ok).toBe(true);
    expect(r.finished).toBe(i === E.PRESS_QUESTIONS - 1);
  }
  const f = E.finishPressConference(g);
  expect(f.ok).toBe(true);
  return f.result!;
}

describe('Press Conference mode', () => {
  it('asks six distinct questions and puts the most pressing current issue first', () => {
    const g = game();
    const first = E.buildQuestions(g);
    expect(first).toHaveLength(6);
    expect(new Set(first.map((q) => q.topic)).size).toBe(6);
    expect(E.buildQuestions(g)).toEqual(first);
    g.scandal = 100;
    expect(E.buildQuestions(g)[0].topic).toBe('ethics');
    g.scandal = 0;
    g.economy.inflation = 15;
    expect(E.buildQuestions(g)[0].topic).toBe('costs');
    for (const q of first) {
      expect(q.question.length).toBeGreaterThan(0);
      expect(q.reporter).toBeTruthy();
      expect(q.outlet).toBeTruthy();
    }
  });

  it('is available to free players, only for a sitting president', () => {
    expect(E.startPressConference(game(false)).ok).toBe(true);
    const g = game();
    g.office = 'senator';
    expect(E.startPressConference(g).ok).toBe(false);
    g.office = 'president';
    g.gameOver = true;
    expect(E.startPressConference(g).ok).toBe(false);
    expect(g.pressConference).toBeUndefined();
  });

  it('scores answers against current conditions', () => {
    const g = game();
    g.economy.inflation = 2;
    const good = E.scoreAnswer(g, 'costs', 'figures').score;
    g.economy.inflation = 8;
    const bad = E.scoreAnswer(g, 'costs', 'figures').score;
    expect(good).toBeGreaterThan(bad);
    expect(E.scoreAnswer(g, 'costs', 'pivot').score).toBeGreaterThan(E.scoreAnswer(g, 'costs', 'direct').score);
    for (const topic of E.PRESS_TOPICS) {
      expect(E.scoreAnswer(g, topic, 'direct').score).toBeGreaterThan(E.scoreAnswer(g, topic, 'deflect').score);
      for (const a of [...E.PRESS_STYLES, 'timeout'] as E.PressAnswer[]) {
        const s = E.scoreAnswer(g, topic, a).score;
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(100);
      }
    }
  });

  it('good answers raise approval and voter support through existing systems', () => {
    const g = game();
    const v = E.enableVoters(g);
    for (const id of E.BLOC_IDS) v.approval[id] = 50;
    const result = play(g, 'direct');
    expect(result.approval).toBeGreaterThan(0);
    expect(g.approval).toBeCloseTo(50 + result.approval, 5);
    expect(E.BLOC_IDS.some((id) => result.voters[id] > 0)).toBe(true);
    for (const id of E.BLOC_IDS) expect(g.voters!.approval[id]).toBeCloseTo(50 + result.voters[id], 5);
    expect(g.voters!.history[0].title).toBe('Press conference');
    expect(voterHistoryTitle(g, g.voters!.history[0])).toBe('Press conference');
    expect(g.pressConference?.held).toBe(1);
    expect(g.pressConference?.active).toBeNull();
    expect(g.pressConference?.best).toBe(result.score);
  });

  it('timeouts lower approval and voter support', () => {
    const g = game();
    const v = E.enableVoters(g);
    for (const id of E.BLOC_IDS) v.approval[id] = 50;
    const result = play(g, 'timeout');
    expect(result.approval).toBeLessThan(0);
    expect(g.approval).toBeLessThan(50);
    expect(E.BLOC_IDS.some((id) => result.voters[id] < 0)).toBe(true);
  });

  it('rejects invalid, early and duplicate actions and enforces one conference per month', () => {
    const g = game();
    expect(E.answerPressQuestion(g, 'direct').ok).toBe(false);
    expect(E.finishPressConference(g).ok).toBe(false);
    E.startPressConference(g);
    expect(E.answerPressQuestion(g, 'nope' as E.PressAnswer).ok).toBe(false);
    expect(E.finishPressConference(g).ok).toBe(false);
    for (let i = 0; i < E.PRESS_QUESTIONS; i++) E.answerPressQuestion(g, 'direct');
    expect(E.answerPressQuestion(g, 'direct').ok).toBe(false);
    expect(E.finishPressConference(g).ok).toBe(true);
    const approval = g.approval;
    expect(E.finishPressConference(g).ok).toBe(false);
    expect(g.approval).toBe(approval);
    expect(E.startPressConference(g).ok).toBe(false);
    g.turn += 1;
    expect(E.startPressConference(g).ok).toBe(true);
  });

  it('resumes an unfinished conference and abandoning applies no effects', () => {
    const g = game();
    E.startPressConference(g);
    E.answerPressQuestion(g, 'direct');
    const resumed = E.startPressConference(g);
    expect(resumed.run?.answers).toHaveLength(1);
    const approval = g.approval;
    E.abandonPressConference(g);
    expect(g.approval).toBe(approval);
    expect(g.pressConference?.active).toBeNull();
    expect(E.startPressConference(g).run?.answers).toHaveLength(0);
  });

  it('survives saving and loading, supports old saves and drops corrupt data', () => {
    const old = E.deserialize(E.serialize(game()));
    expect(old.pressConference).toBeUndefined();

    const g = game();
    E.startPressConference(g);
    E.answerPressQuestion(g, 'pivot');
    const active = E.deserialize(E.serialize(g));
    expect(active.pressConference?.active?.answers).toHaveLength(1);

    const stale = E.deserialize(E.serialize(g));
    stale.turn += 1;
    expect(E.deserialize(E.serialize(stale)).pressConference?.active).toBeNull();

    const done = game();
    const result = play(done, 'direct');
    const loaded = E.deserialize(E.serialize(done));
    expect(loaded.pressConference?.history[0]).toEqual(result);
    expect(E.startPressConference(loaded).ok).toBe(false);

    (loaded as unknown as { pressConference: unknown }).pressConference = 'bad';
    E.migratePressConference(loaded);
    expect(loaded.pressConference).toBeUndefined();
  });

  it('keeps content politically neutral and free of other brands', () => {
    const all = readFileSync('src/engine/pressConference.ts', 'utf8') + readFileSync('src/ui/screens/pressConference.tsx', 'utf8');
    expect(all).not.toMatch(/Modern Life|Catholic|Prayer|Housekeeping|Fiorella|Democrat|Republican|Biden|Trump|\bAI\b/i);
    expect(all).not.toMatch(/colour|favour|organis/);
  });

  it('is reachable from the desk and wired into the app', () => {
    const app = readFileSync('App.tsx', 'utf8');
    expect(app).toContain('testID="open-press-conference"');
    expect(app).toContain("openMandate('press')");
    expect(app).toContain('<PressConferenceScreen');
    expect(app).toMatch(/const openMandate = \(which:[^)]*'press'/);
    const screen = readFileSync('src/ui/screens/pressConference.tsx', 'utf8');
    expect(screen).toContain("answer('timeout')");
    expect(screen).toContain('E.PRESS_SECONDS');
  });
});
