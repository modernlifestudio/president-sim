import { describe, it, expect } from 'vitest';
import * as E from '../src/engine';
import { localizedBill, localizedOrder } from '../src/i18n/content';

const president = () => E.newGame({ scenario: 'president', mode: 'sandbox', seed: 7, party: 'D', difficulty: 'standard' });

describe('bill and order sheets after the catalog has loaded', () => {
  it('keeps House and Senate vote counts when a bill sheet opens after the bill library', () => {
    const g = president();
    const bill = E.BILLS3[0];
    // CongressPanel localizes every catalog bill before any sheet opens.
    for (const b of E.BILLS3) localizedBill(b as any, 'en');
    const raw = E.inspectBill(g, bill.id);
    expect(raw).toBeTruthy();
    expect(raw!.house).toBeTruthy();
    const sheet = localizedBill(raw as any, 'en') as any;
    expect(sheet.house, 'bill sheet lost house vote data').toBeTruthy();
    expect(sheet.senate, 'bill sheet lost senate vote data').toBeTruthy();
    expect(typeof sheet.house.expectedYes).toBe('number');
    expect(typeof sheet.senate.expectedYes).toBe('number');
    expect(sheet.liveOdds).toBe(raw!.liveOdds);
    expect(sheet.id).toBe(bill.id);
  });

  it('keeps the live judicial risk when an order sheet opens after the orders list', () => {
    const g = president();
    const order = E.ORDERS3[0];
    for (const o of E.ORDERS3) localizedOrder(o as any, 'en');
    const raw = E.inspectOrder(g, order.id);
    expect(raw).toBeTruthy();
    const sheet = localizedOrder(raw as any, 'en') as any;
    expect(typeof sheet.liveJudicialRisk, 'order sheet lost live judicial risk').toBe('number');
    expect(sheet.liveJudicialRisk).toBe(raw!.liveJudicialRisk);
    expect(sheet.canSign).toBe(raw!.canSign);
    expect(sheet.id).toBe(order.id);
  });

  it('does not reuse an earlier detailed bill inspection after the game changes', () => {
    const g = president();
    const bill = E.BILLS3[1];
    for (const b of E.BILLS3) localizedBill(b as any, 'en');
    const first = localizedBill(E.inspectBill(g, bill.id) as any, 'en') as any;
    expect(first.house).toBeTruthy();
    g.capital = 0;
    const laterRaw = E.inspectBill(g, bill.id)!;
    const later = localizedBill(laterRaw as any, 'en') as any;
    expect(later.house).toBeTruthy();
    expect(later.canIntroduce).toBe(laterRaw.canIntroduce);
    expect(later.capitalCost).toBe(laterRaw.capitalCost);
  });

  it('still returns the translated catalog bill after a detailed sheet has been opened', () => {
    const bill = E.BILLS3[2];
    const g = president();
    const detail = localizedBill(E.inspectBill(g, bill.id) as any, 'de') as any;
    expect(detail.house).toBeTruthy();
    const catalog = localizedBill(bill as any, 'de') as any;
    expect(catalog.title).toBeTruthy();
    expect(catalog.id).toBe(bill.id);
    expect('house' in catalog).toBe(false);
  });
});
