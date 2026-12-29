import { describe, it, expect } from 'vitest';
import '../src/engine';
import * as P from '../src/engine/electionNight';
import * as H from '../src/engine/headToHead';
import * as E from '../src/engine/entitlements';
import { mergeEntitlements } from '../src/engine/cloudSync';
import { fallbackPrice } from '../src/engine/conversion';
import type { StorageAdapter } from '../src/engine/save';
import { mt, multiplayerDictionary } from '../src/i18n/multiplayer';
import en from '../src/i18n/multiplayer/en.json';

function memory(): StorageAdapter {
  const m = new Map<string, string>();
  return { getItem: async (k) => m.get(k) ?? null, setItem: async (k, v) => { m.set(k, v); }, removeItem: async (k) => { m.delete(k); } };
}
function turn(g: P.PartyGame, unlocked = true): P.PartyGame {
  g = P.partyAct(g, { kind: 'start' }, unlocked);
  g = P.partyAct(g, { kind: 'state', state: P.roundStates(g)[0], option: 0 }, unlocked);
  g = P.partyAct(g, { kind: 'ad', option: g.turn % 3 }, unlocked);
  g = P.partyAct(g, { kind: 'debate', option: P.debateFor(g).answer }, unlocked);
  return P.partyAct(g, { kind: 'scandal', option: 2 }, unlocked);
}

describe('Election Night', () => {
  it('requires 2 to 4 players', () => {
    expect(() => P.createParty(['A'], 1)).toThrow();
    expect(() => P.createParty(['A', 'B', 'C', 'D', 'E'], 1)).toThrow();
    for (const n of [2, 3, 4]) expect(P.createParty(Array.from({ length: n }, (_, i) => String(i)), 1).players).toHaveLength(n);
  });
  for (const n of [2, 3, 4]) {
    it('plays four rounds with ' + n + ' players and reveals all 538 electoral votes', () => {
      let g = P.createParty(Array.from({ length: n }, (_, i) => 'P' + i), 42);
      for (let round = 0; round < 4; round++) {
        for (let player = 0; player < n; player++) {
          expect(g.round).toBe(round);
          expect(P.currentPlayer(g)).toBe((round + player) % n);
          g = turn(g);
        }
      }
      expect(g.phase).toBe('finished');
      expect(P.partyResult(g).totals.every((v) => v === 0)).toBe(true);
      g = P.partyAct(g, { kind: 'reveal' }, true);
      expect(g.revealed).toBe(1);
      g = P.partyAct(g, { kind: 'revealAll' }, true);
      const result = P.partyResult(g);
      expect(result.complete).toBe(true);
      expect(result.totals.reduce((a, b) => a + b, 0)).toBe(538);
      expect(result.winners.length).toBeGreaterThan(0);
      expect(P.isPartyGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    });
  }
  it('allows one free round and stops before the second until unlocked', () => {
    let g = P.createParty(['A', 'B'], 7);
    g = turn(turn(g, false), false);
    expect(g.phase).toBe('preview');
    expect(() => P.partyAct(g, { kind: 'continue' }, false)).toThrow();
    expect(() => P.partyAct(g, { kind: 'start' }, false)).toThrow();
    g = P.partyAct(g, { kind: 'continue' }, true);
    expect(g.round).toBe(1);
    expect(g.phase).toBe('handoff');
    expect(turn(g, true).turn).toBe(1);
  });
  it('applies state visits, ads, debates and scandals, and rejects invalid actions', () => {
    const start = P.createParty(['A', 'B'], 9);
    expect(() => P.partyAct(start, { kind: 'ad', option: 0 }, true)).toThrow();
    let g = P.partyAct(start, { kind: 'start' }, true);
    const code = P.roundStates(g)[0];
    expect(() => P.partyAct(g, { kind: 'state', state: 'HI', option: 0 }, true)).toThrow();
    g = P.partyAct(g, { kind: 'state', state: code, option: 0 }, true);
    expect(g.players[0].states[code]).toBe(7);
    expect(start.players[0].states[code]).toBeUndefined();
    g = P.partyAct(g, { kind: 'ad', option: 1 }, true);
    expect(g.players[1].national).toBeLessThan(0);
    g = P.partyAct(g, { kind: 'debate', option: P.debateFor(g).answer }, true);
    expect(g.players[0].national).toBe(2);
    const poor = JSON.parse(JSON.stringify(g)) as P.PartyGame;
    poor.players[0].funds = 0;
    expect(() => P.partyAct(poor, { kind: 'scandal', option: 0 }, true)).toThrow();
    g = P.partyAct(g, { kind: 'scandal', option: 2 }, true);
    expect(g.players[0].national).toBeCloseTo(1.2);
    expect(g.phase).toBe('handoff');
  });
  it('purchases, restores, prices and syncs the separate Election Night unlock', async () => {
    const s = memory();
    expect(E.hasElectionNight(await E.loadEntitlements(s))).toBe(false);
    const cancelled = await E.buyElectionNight(E.mockAdapter({ outcome: 'cancelled' }), s);
    expect(cancelled.ent.electionNight).toBeUndefined();
    const bought = await E.buyElectionNight(E.mockAdapter(), s);
    expect(bought.ent.electionNight).toBe(true);
    expect(bought.ent.fullUnlock).toBe(false);
    await E.buyFullGame(E.mockAdapter(), s);
    expect((await E.loadEntitlements(s)).electionNight).toBe(true);
    const restored = memory();
    const r = await E.restorePurchases(E.mockAdapter({ owned: [E.ELECTION_NIGHT_PRODUCT_ID] }), restored);
    expect(r.result).toBe('restored');
    expect((await E.loadEntitlements(restored)).electionNight).toBe(true);
    expect(mergeEntitlements({ fullUnlock: false }, { fullUnlock: false, electionNight: true }).electionNight).toBe(true);
    expect(fallbackPrice(E.ELECTION_NIGHT_PRODUCT_ID, 'USA')).toBe('$0.99');
    expect(fallbackPrice(E.ELECTION_NIGHT_PRODUCT_ID, 'GBR')).toBe('£0.99');
  });
});

describe('Head-to-Head', () => {
  const monday = Date.UTC(2026, 11, 28, 0, 0, 0);
  it('encodes short codes and accepts links offline', () => {
    const seen = new Set<string>();
    for (const seed of [0, 1, 31, 32, 12345, 0x1ffffff]) {
      const code = H.encodeChallenge(seed);
      expect(code).toMatch(/^[2-9A-HJ-NP-Z]{6}$/);
      expect(H.challengeSeed(code)).toBe(seed);
      expect(H.parseChallenge(code.toLowerCase())).toBe(code);
      const link = H.challengeLink(code);
      expect(H.parseChallenge('Play with me\n' + link + '\nhttps://apps.apple.com/app/id6846552727')).toBe(code);
      expect(H.isChallengeLink(link)).toBe(true);
      seen.add(code);
    }
    expect(seen.size).toBe(6);
    expect(H.parseChallenge('')).toBeNull();
    expect(H.parseChallenge('https://example.com/challenge/ABC234')).toBeNull();
    const code = H.encodeChallenge(12);
    expect(H.parseChallenge(code.slice(0, 5) + (code[5] === '2' ? '3' : '2'))).toBeNull();
  });
  it('gives both players the same eight events across four years', () => {
    const a = H.createChallenge(H.emptyH2H(), false, monday, 0.25);
    const b = H.joinChallenge(H.emptyH2H(), H.challengeLink(a.code));
    const events = H.challengeEvents(a.code);
    expect(events).toHaveLength(8);
    expect(new Set(events.map((x) => x.event.id)).size).toBe(8);
    expect(H.challengeEvents(b.active!)).toEqual(events);
    expect(H.challengeEvents(H.encodeChallenge(999))).not.toEqual(events);
    let x = a.state.runs[0], y = b.runs[0];
    for (let i = 0; i < 8; i++) {
      x = H.chooseH2H(x, i % 3 === 2 ? 2 : 1);
      y = H.chooseH2H(y, 2);
    }
    expect(x.finished && y.finished).toBe(true);
    expect(x.score).toBeGreaterThan(y.score);
    expect(x.score).toBeGreaterThanOrEqual(0);
    expect(x.score).toBeLessThanOrEqual(1000);
    expect(() => H.chooseH2H(x, 0)).toThrow();
  });
  it('allows one free code per week, unlimited Challenge Pass codes, and free joining', () => {
    const first = H.createChallenge(H.emptyH2H(), false, monday + 1000, 0.1);
    expect(() => H.createChallenge(first.state, false, monday + 6 * 86400000, 0.2)).toThrow();
    const joined = H.joinChallenge(first.state, H.encodeChallenge(77));
    expect(joined.runs).toHaveLength(2);
    const again = H.joinChallenge(joined, first.code);
    expect(again.runs).toHaveLength(2);
    const pass = H.createChallenge(joined, true, monday + 2000, 0.1);
    expect(pass.code).not.toBe(first.code);
    expect(H.createChallenge(pass.state, true, monday + 3000, 0.3).state.created).toHaveLength(3);
    expect(H.nextChallengeReset(monday).getTime()).toBe(monday + 7 * 86400000);
    expect(H.canCreateChallenge(first.state, false, monday + 7 * 86400000)).toBe(true);
    expect(H.canCreateChallenge(first.state, false, monday - 1000)).toBe(false);
  });
  it('persists challenges, limits and best scores', async () => {
    const store = memory();
    const made = H.createChallenge(H.emptyH2H(), false, monday, 0.5);
    let run = made.state.runs[0];
    for (let i = 0; i < 8; i++) run = H.chooseH2H(run, 1);
    const saved = H.updateH2HRun(made.state, { ...run, friendScore: 500 });
    await H.saveH2H(store, saved);
    expect(await H.loadH2H(store)).toEqual(saved);
    expect(saved.best).toBe(run.score);
  });
});

describe('Multiplayer translations', () => {
  const tokens = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort();
  for (const locale of ['en', 'de', 'ja', 'ko'] as const) {
    it('has complete strings with matching placeholders in ' + locale, () => {
      const d = multiplayerDictionary(locale);
      expect(Object.keys(d).sort()).toEqual(Object.keys(en).sort());
      for (const [k, v] of Object.entries(en)) {
        expect(d[k].trim(), k).not.toBe('');
        expect(tokens(d[k]), k).toEqual(tokens(v));
      }
      for (const e of H.H2H_EVENTS) {
        expect(mt(e.id, undefined, locale)).not.toBe(e.id);
        expect(d[e.id + '_b']).toBeTruthy();
      }
    });
  }
});
