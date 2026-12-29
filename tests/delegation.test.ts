
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import * as E from '../src/engine';
import { loadContent } from '../src/content/loader';

const game = (unlocked = true) => E.newGame({ scenario: 'president', mode: 'presidential', seed: 12, fullGameUnlocked: unlocked });
const events = () => loadContent().list;
const routine = (category: E.DelegationCategory) => events().find((e) => E.routineCategory(e) === category && e.offices.includes('president'))!;
const put = (g: E.GameState, ...ids: string[]) => { g.inbox = ids.map((eventId) => ({ eventId, arrivedTurn: g.turn })); };

describe('Staff delegation', () => {
  it('starts off and leaves decisions with the player by default', () => {
    const g = game();
    const e = routine('ceremonial');
    put(g, e.id);
    expect(E.delegateCurrentInbox(g)).toBe(0);
    expect(g.inbox).toHaveLength(1);
    expect(E.configureDelegation(g, { style: 'bold' })).toBe(true);
    E.deliverRoutineMail(g);
    expect(g.inbox).toHaveLength(1);
  });

  it('requires the existing Full Game Unlock', () => {
    const g = game(false);
    const e = routine('ceremonial');
    put(g, e.id);
    expect(E.configureDelegation(g, { categories: ['ceremonial'] })).toBe(false);
    g.delegation = { ...E.initialDelegation(), categories: [...E.DELEGATION_CATEGORIES] };
    expect(E.delegateCurrentInbox(g)).toBe(0);
    E.deliverRoutineMail(g);
    expect(g.inbox.map((p) => p.eventId)).toEqual([e.id]);
    E.applyEntitlements(g, { ...E.FREE_ENTITLEMENTS, fullUnlock: true });
    expect(E.delegateCurrentInbox(g)).toBe(1);
  });

  it('handles only selected categories through the normal decision effects', () => {
    for (const c of E.DELEGATION_CATEGORIES) expect(routine(c), c).toBeTruthy();
    const g = game();
    const selected = routine('ceremonial'), other = routine('appointments');
    put(g, selected.id, other.id);
    expect(E.configureDelegation(g, { categories: ['ceremonial'], style: 'bold' })).toBe(true);
    expect(g.inbox.map((p) => p.eventId)).toEqual([other.id]);
    const decision = g.delegation!.days[0].decisions[0];
    expect(decision.eventId).toBe(selected.id);
    expect(g.log[0]).toContain(selected.title);
    expect(g.delegation!.history).toHaveLength(0);
    expect(E.configureDelegation(g, { categories: [] })).toBe(true);
    expect(E.delegateCurrentInbox(g)).toBe(0);
  });

  it('never delegates crises, chains or sensitive items, even when every category is enabled', () => {
    const g = game();
    g.capital = 30; g.funds = 50;
    const crises = events().filter((e) => e.category === 'crisis' || e.category === 'chain' || !!e.crisis
      || ['Emergencies', 'Intelligence', 'Scandals'].includes(e.source) || e.id.startsWith('cr-'));
    expect(crises.length).toBeGreaterThan(100);
    for (const e of crises) expect(E.routineCategory(e), e.id).toBeNull();
    const sample = crises.slice(0, 12);
    put(g, ...sample.map((e) => e.id));
    E.configureDelegation(g, { categories: [...E.DELEGATION_CATEGORIES], style: 'bold' });
    expect(g.inbox.map((p) => p.eventId)).toEqual(sample.map((e) => e.id));
    const base = routine('ceremonial');
    expect(E.routineCategory({ ...base, crisis: 'test-crisis' })).toBeNull();
    expect(E.routineCategory({ ...base, id: 'test-large', options: [
      { label: 'Act', explain: '', effects: [{ s: 'approval', v: 20 }] },
      { label: 'Wait', explain: '', effects: [] },
    ] })).toBeNull();
    expect(E.routineCategory({ ...base, id: 'test-chain', options: [
      { label: 'Continue', explain: '', effects: [], next: sample[0].id },
    ] })).toBeNull();
  });

  it('follows the player’s past choices or uses the selected cautious or bold style', () => {
    const candidates = events().filter((e) => E.routineCategory(e) && new Set(E.optionBoldness(e)).size > 1);
    const e = candidates[0];
    const scores = E.optionBoldness(e);
    const low = scores.indexOf(0), high = scores.indexOf(1);
    const g = game();
    g.capital = 30; g.funds = 50;
    g.delegation = { ...E.initialDelegation(), style: 'cautious' };
    expect(E.staffChoice(g, e).index).toBe(low);
    g.delegation.style = 'bold';
    expect(E.staffChoice(g, e).index).toBe(high);

    const category = E.routineCategory(e)!;
    const teacher = candidates.find((x) => x.id !== e.id && E.routineCategory(x) === category)!;
    g.delegation.style = 'past';
    put(g, teacher.id);
    expect(E.decide(g, teacher.id, E.optionBoldness(teacher).indexOf(1)).ok).toBe(true);
    expect(E.staffChoice(g, e).index).toBe(high);
    put(g, teacher.id);
    g.delegation!.history = [];
    expect(E.decide(g, teacher.id, E.optionBoldness(teacher).indexOf(0)).ok).toBe(true);
    expect(E.staffChoice(g, e).index).toBe(low);
  });

  it('handles new monthly mail and groups decisions into daily summaries', () => {
    const g = game();
    put(g);
    E.configureDelegation(g, { categories: [...E.DELEGATION_CATEGORIES], style: 'cautious' });
    E.nextMonth(g);
    expect(g.delegation!.days.length).toBeGreaterThan(0);
    const days = g.delegation!.days;
    for (const day of days) {
      expect(day.date.startsWith(g.year + '-' + String(g.month).padStart(2, '0'))).toBe(true);
      expect(day.decisions.every((d) => d.date === day.date)).toBe(true);
    }
    for (const p of g.inbox) {
      const c = E.routineCategory(E.eventFor(p.eventId));
      if (c) {
        // Only an item the administration cannot afford should remain.
        expect(E.staffChoice(g, E.eventFor(p.eventId)).affordable).toBe(false);
      }
    }
    const saved = E.deserialize(E.serialize(g));
    expect(saved.delegation).toEqual(g.delegation);
  });

  it('keeps old saves unchanged until the player uses delegation', () => {
    const g = game();
    const loaded = E.deserialize(E.serialize(g));
    expect(loaded.delegation).toBeUndefined();
    g.delegation = { v: 1, categories: ['ceremonial', 'bad' as E.DelegationCategory], style: 'bad' as E.DelegationStyle, history: [], days: [] };
    const fixed = E.deserialize(E.serialize(g));
    expect(fixed.delegation!.categories).toEqual(['ceremonial']);
    expect(fixed.delegation!.style).toBe('past');
  });

  it('translates every delegation interface string into German, Japanese and Korean', () => {
    const data = JSON.parse(readFileSync('src/i18n/delegation-translations.json', 'utf8')) as Record<string, Record<string, string>>;
    const source = readFileSync('src/ui/screens/delegation.tsx', 'utf8');
    const keys = new Set<string>();
    for (const m of source.matchAll(/\bt\('([^']+)'/g)) keys.add(m[1]);
    for (const m of source.matchAll(/(?:name|sub): '([^']+)'/g)) keys.add(m[1]);
    expect(keys.size).toBeGreaterThan(15);
    for (const locale of ['de', 'ja', 'ko']) {
      for (const key of keys) expect(data[locale][key], locale + ': ' + key).toBeTruthy();
      expect(data[locale]['Staff handled {{n}} routine items on the latest day']).toContain('{{n}}');
    }
  });
});
