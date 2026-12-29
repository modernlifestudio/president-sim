import { describe, it, expect, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
import * as E from '../src/engine';
import { loadContent } from '../src/content/loader';
import { DYNASTY_EVENT_DEFS } from '../src/content/dynastyEvents';
import { GAME_CENTER_ACHIEVEMENTS, evaluateGameCenterAchievements } from '../src/ui/gameCenter';

function game(unlocked = true, seed = 42): E.GameState {
  const g = E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'PA', difficulty: 'accessible', seed, fullGameUnlocked: unlocked });
  E.enableLegacyMode(g);
  return g;
}
function clearInbox(g: E.GameState) {
  let guard = 0;
  while (g.inbox.length && guard++ < 100) if (!E.choose(g, g.inbox[0].eventId, 0)) g.inbox.shift();
}
/** Bring the game to the inauguration at the end of the current term through the real month engine. */
function endTerm(g: E.GameState, outcome: 'won' | 'lost' = 'won') {
  let y = g.year + 1; while (y % 4 !== 1) y++;
  g.year = y - 1; g.month = 12;
  const x = g as E.GameState & { leaving?: string };
  if (outcome === 'lost') x.leaving = 'Defeated for re-election';
  else { x.leaving = undefined; }
  g.inbox = []; g.scheduled = [];
  E.advanceTurn(g);
  return g;
}

describe('Legacy: recording a term', () => {
  it('records the outgoing president, library score, approval history and key decisions', () => {
    const g = game();
    const ev = g.inbox[0];
    expect(E.choose(g, ev.eventId, 0)).toBe(true);
    E.diplomacy(g, 'uk', 'visit');
    g.approval = 63;
    endTerm(g);
    expect(g.dynasty!.terms).toHaveLength(1);
    const t = g.dynasty!.terms[0];
    expect(t.name).toBe('Eleanor Whitmore');
    expect(t.term).toBe(1);
    expect(t.libraryScore).toBeGreaterThanOrEqual(0);
    expect(t.libraryScore).toBeLessThanOrEqual(100);
    expect(t.approval.length).toBeGreaterThanOrEqual(2);
    expect(t.approvalEnd).toBe(Math.round(g.approval * 10) / 10);
    expect(t.decisions.some((d) => d.eventId === ev.eventId)).toBe(true);
    expect(t.decisions.some((d) => d.kind === 'diplomacy')).toBe(true);
    expect(E.legacyPending(g)).toBe(true);
  });

  it('plays through a full term and pauses until the player chooses', () => {
    const g = game();
    for (let i = 0; i < 48 && !g.gameOver && !E.legacyPending(g); i++) { clearInbox(g); g.scandal = 0; E.nextMonth(g); }
    expect(g.dynasty!.terms).toHaveLength(1);
    expect(g.dynasty!.terms[0].approval.length).toBe(49);
    const turn = g.turn;
    E.advanceTurn(g);
    expect(g.turn).toBe(turn);
    expect(g.dynasty!.terms).toHaveLength(1);
  });

  it('records an early end and lets an older finished save begin a dynasty', () => {
    const g = game();
    E.advanceTurn(g);
    E.retireToLibrary(g);
    expect(g.dynasty!.terms[0].ending).toBe('retired');
    expect(g.dynasty!.pending!.canContinue).toBe(false);

    const old = E.inaugurate({ profile: E.defaultProfile(), party: 'R', homeState: 'OH', difficulty: 'standard', seed: 3, fullGameUnlocked: true });
    for (let i = 0; i < 5; i++) E.advanceTurn(old);
    old.gameOver = true; old.office = 'retired'; old.endReason = 'Defeated for re-election';
    delete old.dynasty;
    E.prepareLegacy(old);
    expect(old.dynasty!.terms).toHaveLength(1);
    expect(old.dynasty!.terms[0].ending).toBe('defeated');
    expect(E.chooseLegacy(old, 'heir').ok).toBe(true);
    expect(old.gameOver).toBe(false);
    expect(old.office).toBe('president');
  });
});

describe('Legacy: inheritance', () => {
  it('passes debt, alliances and scandals to the Vice President', () => {
    const g = endTerm(game());
    const last = g.dynasty!.terms[0];
    g.economy.debt = 55; g.economy.debtToGdp = 160;
    last.state = { ...last.state, debt: 55, debtToGdp: 160, scandal: 40, allianceStrength: 35,
      allies: g.foreign.filter((f) => f.ally).map((f) => ({ id: f.id, name: f.name, relation: 35 })) };
    const vp = g.dynasty!.pending!.vp;
    expect(E.chooseLegacy(g, 'vp').ok).toBe(true);
    expect(g.settings.playerName).toBe(vp);
    expect(g.economy.debt).toBe(55);
    expect(g.economy.debtToGdp).toBe(160);
    for (const f of g.foreign.filter((x) => x.ally)) expect(f.relation).toBe(35);
    expect(g.scandal).toBe(40);
    expect(g.people.find((p) => p.id === g.cabinet['Vice President'])!.name).not.toBe(vp);
    expect(g.dynasty!.current.role).toBe('vp');
    const s = E.deserialize(E.serialize(g));
    expect(s.dynasty).toEqual(g.dynasty);
  });

  it('lets a party heir carry less of the inherited scandal while keeping debt and alliances', () => {
    const g = game();
    g.scandal = 50;
    endTerm(g, 'lost');
    const last = g.dynasty!.terms[0];
    expect(last.ending).toBe('defeated');
    expect(E.chooseLegacy(g, 'continue').ok).toBe(false);
    const heir = g.dynasty!.pending!.heir;
    expect(E.chooseLegacy(g, 'heir').ok).toBe(true);
    expect(g.settings.playerName).toBe(heir);
    expect(g.settings.party).toBe('D');
    expect(g.economy.debt).toBe(last.state.debt);
    expect(g.scandal).toBeCloseTo(last.state.scandal * 0.6, 0);
    expect(g.scandal).toBeLessThan(last.state.scandal);
    expect(g.scandal).toBeGreaterThan(0);
    expect(E.chooseLegacy(g, 'vp').ok).toBe(false);
  });

  it('allows a re-elected president to serve a second linked term', () => {
    const g = endTerm(game());
    expect(g.dynasty!.pending!.canContinue).toBe(true);
    expect(E.chooseLegacy(g, 'continue').ok).toBe(true);
    expect(g.settings.playerName).toBe('Eleanor Whitmore');
    endTerm(g);
    expect(g.dynasty!.terms.map((t) => t.term)).toEqual([1, 2]);
  });

  it('stops after four linked terms', () => {
    const g = game();
    const choices = ['vp', 'heir', 'vp'] as const;
    for (let i = 0; i < 4; i++) {
      endTerm(g);
      expect(g.dynasty!.terms).toHaveLength(i + 1);
      if (i < 3) expect(E.chooseLegacy(g, choices[i]).ok).toBe(true);
    }
    expect(g.gameOver).toBe(true);
    expect(g.dynasty!.closed).toBe(true);
    expect(g.dynasty!.pending).toBeNull();
    expect(E.chooseLegacy(g, 'heir').ok).toBe(false);
    expect(g.dynasty!.achievements).toContain('dynasty-four-terms');
    expect(g.dynasty!.achievements).toContain('dynasty-both-paths');
    expect(g.dynasty!.terms.map((t) => t.name).filter((n, i, a) => a.indexOf(n) === i)).toHaveLength(4);
  });

  it('can end the dynasty voluntarily', () => {
    const g = endTerm(game());
    expect(E.chooseLegacy(g, 'finish').ok).toBe(true);
    expect(g.gameOver).toBe(true);
    E.prepareLegacy(g);
    expect(g.dynasty!.pending).toBeNull();
    expect(E.chooseLegacy(g, 'vp').ok).toBe(false);
  });
});

describe('Legacy: inherited events', () => {
  it('registers every inherited event without adding it to the random pool', () => {
    const db = loadContent();
    expect(db.issues).toEqual([]);
    for (const e of DYNASTY_EVENT_DEFS) {
      expect(db.events[e.id]).toBeDefined();
      expect(db.events[e.id].weight).toBe(0);
      if (e.base) expect(db.events[e.base]).toBeDefined();
    }
  });

  it('selects events from inherited debt, alliances, scandals and successor type', () => {
    const g = endTerm(game());
    const base: E.InheritedState = { debt: 30, debtToGdp: 90, allies: [{ id: 'uk', name: 'United Kingdom', relation: 80 }], allianceStrength: 80, scandal: 0 };
    expect(E.inheritedEventQueue(g, base, 'vp')).toEqual(expect.arrayContaining(['lg-debt-stable', 'lg-allies-strong', 'lg-clean', 'lg-vp']));
    const bad = { ...base, debtToGdp: 140, allianceStrength: 20, scandal: 30 };
    const q = E.inheritedEventQueue(g, bad, 'heir');
    expect(q).toEqual(expect.arrayContaining(['lg-debt-high', 'lg-allies-weak', 'lg-scandal', 'lg-scandal-later', 'lg-heir']));
    expect(q).not.toContain('lg-vp');
  });

  it('delivers inherited events over the successor term and applies their effects', () => {
    const g = endTerm(game());
    g.dynasty!.terms[0].state.scandal = 30;
    g.dynasty!.terms[0].state.debtToGdp = 140;
    expect(E.chooseLegacy(g, 'vp').ok).toBe(true);
    expect(g.inbox[0].eventId).toBe('lg-scandal');
    const body = E.eventFor('lg-scandal').body;
    expect(E.personalize(g, body)).toContain('Eleanor Whitmore');
    const before = g.scandal;
    expect(E.choose(g, 'lg-scandal', 0)).toBe(true);
    expect(g.scandal).toBeLessThan(before);
    const debt = g.economy.debt;
    g.inbox.push({ eventId: 'lg-debt-high', arrivedTurn: g.turn });
    E.choose(g, 'lg-debt-high', 0);
    expect(g.economy.debt).toBeLessThan(debt);
    for (let i = 0; i < 20; i++) { clearInbox(g); E.advanceTurn(g); }
    expect(g.dynasty!.eventsDone).toContain('lg-allies-strong');
    expect(new Set(g.dynasty!.eventsDone).size).toBe(g.dynasty!.eventsDone.length);
  });
});

describe('Legacy: dynasty score', () => {
  it('is zero before any term and grows with completed terms', () => {
    const g = game();
    expect(E.dynastyScore(g)).toBe(0);
    endTerm(g);
    const first = E.dynastyScore(g);
    expect(first).toBeGreaterThan(0);
    E.chooseLegacy(g, 'vp');
    expect(E.dynastyScore(g)).toBe(first);
    endTerm(g);
    expect(E.dynastyScore(g)).toBeGreaterThan(0);
    expect(E.dynastyScore(g)).not.toBe(first);
  });

  it('adds library scores, handover, alliance, integrity and completion bonuses', () => {
    const g = endTerm(game());
    const d = g.dynasty!;
    const t = d.terms[0];
    t.libraryScore = 60; t.peakScandal = 0; t.state.allianceStrength = 70;
    expect(E.dynastyScore(g)).toBe(600 + 35 + 50);
    for (let i = 1; i < 4; i++) d.terms.push({ ...t, term: i + 1, role: 'heir', libraryScore: 40, peakScandal: 30 });
    expect(E.dynastyScore(g)).toBe(600 + 35 + 50 + 3 * 400 + 3 * 100 + 250);
  });

  it('rewards approval and good governance and penalizes scandals and removal', () => {
    const base = { approvalAverage: 50, approvalEnd: 50, laws: 2, crises: 1, debtChange: 10, allianceStrength: 60, peakScandal: 0, impeached: false, removed: false, months: 48 };
    const s = E.libraryScore(base);
    expect(E.libraryScore({ ...base, approvalAverage: 70 })).toBeGreaterThan(s);
    expect(E.libraryScore({ ...base, laws: 5 })).toBeGreaterThan(s);
    expect(E.libraryScore({ ...base, peakScandal: 60 })).toBeLessThan(s);
    expect(E.libraryScore({ ...base, removed: true })).toBeLessThan(s);
    expect(E.libraryScore({ ...base, debtChange: 40 })).toBeLessThan(s);
  });
});

describe('Legacy: Full Game gating', () => {
  it('unlocks only with the Full Game, not the Challenge Pass', () => {
    expect(E.legacyUnlocked(E.FREE_ENTITLEMENTS)).toBe(false);
    expect(E.legacyUnlocked({ fullUnlock: false, challengePass: true } as E.Entitlements)).toBe(false);
    expect(E.legacyUnlocked(null)).toBe(false);
    expect(E.legacyUnlocked({ fullUnlock: true })).toBe(true);
  });

  it('blocks successor choices for free players and allows them after unlocking', () => {
    const g = game();
    endTerm(g, 'lost');
    E.applyEntitlements(g, E.FREE_ENTITLEMENTS);
    const before = JSON.stringify(g);
    expect(E.chooseLegacy(g, 'vp')).toEqual({ ok: false, reason: 'locked' });
    expect(E.chooseLegacy(g, 'heir')).toEqual({ ok: false, reason: 'locked' });
    expect(JSON.stringify(g)).toBe(before);
    E.applyEntitlements(g, { fullUnlock: true });
    expect(E.chooseLegacy(g, 'vp').ok).toBe(true);
  });

  it('records free players terms without awarding paid achievements, then opens Legacy after purchase', () => {
    const g = game(false);
    endTerm(g, 'lost');
    expect(g.gameOver).toBe(true);
    expect(g.dynasty!.pending).toBeNull();
    expect(g.dynasty!.achievements).toEqual([]);
    E.prepareLegacy(g);
    expect(g.dynasty!.pending).toBeNull();
    E.applyEntitlements(g, { fullUnlock: true, challengePass: true });
    E.prepareLegacy(g);
    expect(g.dynasty!.pending).not.toBeNull();
    expect(g.dynasty!.achievements).toContain('dynasty-library');
  });

  it('reports legacy achievements to Game Center with distinct identifiers', () => {
    const g = endTerm(game());
    const ids = evaluateGameCenterAchievements(g).map((a) => a.id);
    expect(ids).toContain('presidentsim_dynasty_library');
    const all = [...GAME_CENTER_ACHIEVEMENTS.map((a) => a.id), ...E.LEGACY_ACHIEVEMENTS.map((a) => a.gameCenterId)];
    expect(new Set(all).size).toBe(all.length);
    expect(E.DYNASTY_LEADERBOARD_ID).toBe('presidentsim_dynasty_score');
  });
});
