import type { GameState } from '../engine/types';
import type { VoterChange } from '../engine/voters';
import { BILL_BY_ID, ORDERS3 } from '../engine/build3';
import { loadContent } from '../content/loader';
import { getLocale } from './index';
import { localizedBillTitle, localizedOrderTitle, localizeEvent } from './content';
import { vt } from './voters';
import { pt } from './pressConference';

/** Display a stored voter reaction in the current language without changing the save. */
export function voterHistoryTitle(g: GameState, h: VoterChange): string {
  if (h.kind === 'outreach' && h.title === 'Press conference') return pt('Press conference');
  const direct = vt(h.title);
  if (direct !== h.title) return direct;
  const locale = getLocale();

  const bill = (title: string): string => {
    const b = (g.bills ?? []).find((x) => x.title === title && x.templateId);
    if (b) {
      const v = localizedBillTitle(b, locale);
      if (v !== title) return v;
    }
    const found = Object.values(BILL_BY_ID).find((x) => x.title === title);
    return found ? localizedBillTitle({ title, templateId: found.id }, locale) : vt(title);
  };
  const order = (title: string): string => {
    const o = [...(g.executiveOrders ?? []), ...loadContent().eos, ...ORDERS3].find((x) => x.title === title);
    return o ? localizedOrderTitle(o, locale) : vt(title);
  };

  if (h.kind === 'repeal') return vt('Ended early: {{name}}', { name: vt(h.title) });
  if (h.kind === 'outreach') return vt('Town hall: {{name}}', { name: vt(h.title) });
  if (h.kind === 'law') return bill(h.title);
  if (h.kind === 'veto') {
    const title = h.title.startsWith('Veto: ') ? h.title.slice(6) : h.title;
    return vt('Veto: {{name}}', { name: bill(title) });
  }
  if (h.kind === 'order') {
    if (h.title.startsWith('Revoked: ')) return vt('Revoked: {{name}}', { name: order(h.title.slice(9)) });
    return order(h.title);
  }
  if (h.kind === 'decision') {
    for (const ev of Object.values(loadContent().events)) {
      const prefix = ev.title + ': ';
      if (!h.title.startsWith(prefix)) continue;
      const idx = ev.options.findIndex((o) => o.label === h.title.slice(prefix.length));
      if (idx >= 0) {
        const loc = localizeEvent(ev, locale);
        return loc.title + ': ' + (loc.options?.[idx]?.label ?? h.title.slice(prefix.length));
      }
    }
  }
  return direct;
}
