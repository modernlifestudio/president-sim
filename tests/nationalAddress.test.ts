import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import * as E from '../src/engine';
import { debateStatus, DEBATE_EVENTS } from '../src/engine/debateNight';

const game = (unlocked = true) => {
  const g = E.newGame({ scenario: 'president', mode: 'presidential', seed: 7, fullGameUnlocked: unlocked });
  g.office = 'president';
  g.capital = 10;
  return g;
};
const full = (over: Partial<E.AddressDraft> = {}): E.AddressDraft => ({
  occasion: 'ovalOffice', tone: 'candid', priorities: ['jobs'],
  lines: { opening: 'o-candid', focus: 'f-candid', closing: 'c-candid' }, ...over,
});
const BEFORE_SOTU = Date.parse('2026-06-01T00:00:00Z');

describe('National address builder', () => {
  it('requires the existing Full Game Unlock and adds no new product', () => {
    const g = game(false);
    expect(E.deliverAddress(g, full(), BEFORE_SOTU).ok).toBe(false);
    expect(g.nationalAddress).toBeUndefined();
    g.settings.fullGameUnlocked = true;
    expect(E.deliverAddress(g, full(), BEFORE_SOTU).ok).toBe(true);
  });

  it('only the sitting president can deliver, and not after the game ends', () => {
    const g = game();
    g.office = 'senator';
    expect(E.addressBlocked(g)).toMatch(/President/);
    g.office = 'president';
    g.gameOver = true;
    expect(E.deliverAddress(g, full(), BEFORE_SOTU).ok).toBe(false);
  });

  it('validates occasion, tone, priorities and every section', () => {
    expect(E.draftProblem(full())).toBeNull();
    expect(E.draftProblem(full({ priorities: [] }))).toMatch(/at least one/);
    expect(E.draftProblem(full({ priorities: ['jobs', 'costs', 'health'] }))).toMatch(/two/);
    expect(E.draftProblem(full({ priorities: ['jobs', 'jobs'] }))).toMatch(/valid/);
    expect(E.draftProblem(full({ lines: { opening: 'o-candid', focus: 'f-candid' } }))).toMatch(/every section/);
    expect(E.draftProblem(full({ lines: { opening: 'c-candid', focus: 'f-candid', closing: 'c-candid' } }))).toMatch(/every section/);
    const g = game();
    expect(E.previewAddress(g, full({ priorities: [] }), BEFORE_SOTU)).toBeNull();
    expect(E.deliverAddress(g, full({ priorities: [] }), BEFORE_SOTU).ok).toBe(false);
    expect(g.capital).toBe(10);
  });

  it('changes approval, Congress, media and voter groups, and spends capital', () => {
    const g = game();
    const before = { approval: g.approval, congress: g.congressRel, capital: g.capital };
    const r = E.deliverAddress(g, full({ occasion: 'jointSession', tone: 'unifying', priorities: ['jobs', 'costs'],
      lines: { opening: 'o-unifying', focus: 'f-unifying', closing: 'c-unifying' } }), BEFORE_SOTU);
    expect(r.ok).toBe(true);
    const res = r.result!;
    expect(res.reception).toBeGreaterThanOrEqual(0);
    expect(res.reception).toBeLessThanOrEqual(100);
    expect(g.capital).toBe(before.capital - E.ADDRESS_CAPITAL);
    expect(Math.round((g.approval - before.approval) * 10) / 10).toBe(res.approval);
    expect(Math.round((g.congressRel - before.congress) * 10) / 10).toBe(res.congress);
    expect(res.congress).toBeGreaterThan(0);
    expect(g.voters).toBeTruthy();
    expect(E.BLOC_IDS.some((id) => res.voters[id] !== 0)).toBe(true);
    expect(g.voters!.history[0].title).toMatch(/National address/);
    expect(g.nationalAddress!.delivered).toBe(1);
    expect(g.nationalAddress!.history[0]).toEqual(res);
  });

  it('rewards lines that match the chosen tone', () => {
    const g = game();
    const matched = E.previewAddress(g, full(), BEFORE_SOTU)!;
    const mixed = E.previewAddress(g, full({ lines: { opening: 'o-hopeful', focus: 'f-resolute', closing: 'c-unifying' } }), BEFORE_SOTU)!;
    expect(matched.reception).toBeGreaterThan(mixed.reception);
    expect(matched.notes).toContain('Every section matched your tone.');
    expect(mixed.notes).toContain('None of the lines matched your tone.');
  });

  it('limits addresses to one per month and needs capital', () => {
    const g = game();
    expect(E.deliverAddress(g, full(), BEFORE_SOTU).ok).toBe(true);
    expect(E.monthsUntilAddress(g)).toBe(1);
    expect(E.deliverAddress(g, full(), BEFORE_SOTU).ok).toBe(false);
    g.turn += 1;
    expect(E.monthsUntilAddress(g)).toBe(0);
    g.capital = 1;
    expect(E.addressBlocked(g)).toMatch(/capital/);
  });

  it('penalizes repeating the last address', () => {
    const g = game();
    const first = E.previewAddress(g, full(), BEFORE_SOTU)!;
    E.deliverAddress(g, full(), BEFORE_SOTU);
    g.turn += 1;
    const again = E.previewAddress(g, full(), BEFORE_SOTU)!;
    expect(again.reception).toBeLessThan(first.reception);
    expect(again.notes.some((n) => /repeated/.test(n))).toBe(true);
  });

  it('composes with the State of the Union limited event without changing it', () => {
    const sotu = DEBATE_EVENTS.find((e) => e.kind === 'state-of-the-union')!;
    expect(sotu).toBeTruthy();
    const live = Date.parse(sotu.startUtc) + 3600000;
    expect(debateStatus(sotu, live)).toBe('live');
    const g = game();
    const d = full({ occasion: 'stateOfTheUnion', tone: 'unifying', lines: { opening: 'o-unifying', focus: 'f-unifying', closing: 'c-unifying' } });
    const boosted = E.previewAddress(g, d, live)!;
    const plain = E.previewAddress(g, d, BEFORE_SOTU)!;
    expect(boosted.sotuBoost).toBe(true);
    expect(plain.sotuBoost).toBe(false);
    expect(boosted.reception).toBe(Math.min(100, plain.reception + 4));
    expect(E.previewAddress(g, full(), live)!.sotuBoost).toBe(false);
    expect(E.defaultDraft(live).occasion).toBe('stateOfTheUnion');
    expect(E.defaultDraft(BEFORE_SOTU).occasion).toBe('ovalOffice');
    // Debate Night data is untouched.
    expect(DEBATE_EVENTS.map((e) => e.kind)).toContain('state-of-the-union');
  });

  it('builds the speech text with the chosen priorities', () => {
    const text = E.speechText(full({ priorities: ['jobs', 'health'] }));
    expect(text).toHaveLength(3);
    expect(text[1]).toContain('jobs and wages and health care');
    expect(text.join(' ')).not.toContain('{PRIORITIES}');
  });

  it('survives saving and loading, and repairs damaged data', () => {
    const g = game();
    E.deliverAddress(g, full(), BEFORE_SOTU);
    const loaded = E.deserialize(E.serialize(g));
    expect(loaded.nationalAddress).toEqual(g.nationalAddress);
    const old = E.deserialize(E.serialize(game()));
    expect(old.nationalAddress).toBeUndefined();
    const bad = game();
    (bad as unknown as { nationalAddress: unknown }).nationalAddress = { lastTurn: 'x', delivered: -3, history: [{ occasion: 'nope' }, null] };
    E.migrateNationalAddress(bad);
    expect(bad.nationalAddress).toEqual({ v: 1, lastTurn: null, delivered: 0, history: [] });
  });

  it('keeps content politically neutral and free of other brands', () => {
    const all = E.ADDRESS_LINES.map((l) => l.text).join(' ') + JSON.stringify(E.OCCASION_TEXT) + readFileSync('src/ui/screens/nationalAddress.tsx', 'utf8');
    expect(all).not.toMatch(/Modern Life|Catholic|Prayer|Housekeeping|Fiorella|Democrat|Republican|Biden|Trump|\bAI\b/i);
    expect(all).not.toMatch(/colour|favour|organis/);
  });

  it('is reachable from the desk and wired into the app', () => {
    const app = readFileSync('App.tsx', 'utf8');
    expect(app).toContain('open-address');
    expect(app).toContain('<NationalAddressScreen');
    expect(app).toContain("placement: 'national_address'");
  });
});
