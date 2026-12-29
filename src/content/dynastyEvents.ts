import type { Effect, EventCategory, EventSource, GameEvent } from '../engine/types';

type Text = string;
export interface DynastyEventDef {
  id: string;
  source: EventSource;
  base?: string;
  title: Text;
  body: Text;
  options: { label: Text; explain: Text; effects: Effect[]; debt?: number; allies?: number }[];
}

export const DYNASTY_EVENT_DEFS: DynastyEventDef[] = [
  {
    id: 'lg-debt-high', source: 'Economy', base: 'ev-debt-ceiling',
    title: 'The debts of your predecessor',
    body: 'Investors are reviewing the federal debt left by President {PREV}. Congress wants to know how your administration will pay it down.',
    options: [
      { label: 'Negotiate a deficit pact', explain: 'Reduce the debt ratio, at the cost of party unity.', effects: [{ s: 'partyUnity', v: -4 }, { s: 'congressRel', v: 3 }], debt: -3 },
      { label: 'Invest in growth', explain: 'Borrow more to fund infrastructure and jobs.', effects: [{ s: 'gdpGrowth', v: 0.4 }, { s: 'approval', v: 2 }], debt: 2 },
      { label: 'Leave spending unchanged', explain: 'Business confidence falls as investors grow uneasy.', effects: [{ s: 'businessConf', v: -4 }] },
    ],
  },
  {
    id: 'lg-debt-stable', source: 'Economy', base: 'dc-childcare',
    title: 'Room in the inherited budget',
    body: 'The Treasury says the finances left by President {PREV} leave you some room to act. Lawmakers disagree on the best use of it.',
    options: [
      { label: 'Pay down more debt', explain: 'Lower the debt ratio and reassure investors.', effects: [{ s: 'businessConf', v: 3 }], debt: -2 },
      { label: 'Fund local infrastructure', explain: 'Borrow a little to build support at home.', effects: [{ s: 'approval', v: 3 }, { s: 'gdpGrowth', v: 0.2 }], debt: 1.5 },
      { label: 'Keep the budget as it is', explain: 'Save your political capital for later.', effects: [{ s: 'capital', v: 2 }] },
    ],
  },
  {
    id: 'lg-allies-strong', source: 'Diplomacy', base: 'ev-nato',
    title: 'Allies renew their commitments',
    body: 'The allies President {PREV} worked with want to renew security and trade commitments with your administration.',
    options: [
      { label: 'Renew every alliance', explain: 'Strengthen relations with all allies.', effects: [{ s: 'capital', v: -2 }, { s: 'stability', v: 2 }], allies: 6 },
      { label: 'Ask allies to share costs', explain: 'Reduce spending pressure, but cool allied relations.', effects: [{ s: 'partyUnity', v: 2 }], debt: -1, allies: -5 },
      { label: 'Continue without changes', explain: 'Alliances remain as your predecessor left them.', effects: [] },
    ],
  },
  {
    id: 'lg-allies-weak', source: 'Diplomacy', base: 'ev-nato',
    title: 'Strained alliances await you',
    body: 'Several allies lost confidence during the presidency of {PREV}. Foreign ministers are asking for an early meeting.',
    options: [
      { label: 'Host a reconciliation summit', explain: 'Spend capital to repair relations with allies.', effects: [{ s: 'capital', v: -3 }, { s: 'stability', v: 2 }], allies: 12 },
      { label: 'Offer limited trade concessions', explain: 'Improve allied relations at a moderate fiscal cost.', effects: [{ s: 'businessConf', v: 1 }], debt: 1, allies: 7 },
      { label: 'Focus on domestic affairs', explain: 'Gain some public support while allies drift further away.', effects: [{ s: 'approval', v: 1 }], allies: -5 },
    ],
  },
  {
    id: 'lg-scandal', source: 'Scandals', base: 'ev-leak-memo',
    title: 'Hearings on the previous administration',
    body: 'Congressional investigators have reopened a scandal from the administration of President {PREV}. Your response will shape public trust.',
    options: [
      { label: 'Release all the records', explain: 'Clear much of the inherited scandal, with a temporary political cost.', effects: [{ s: 'scandal', v: -25 }, { s: 'integrity', v: 5 }, { s: 'approval', v: -2 }, { s: 'partyUnity', v: -3 }] },
      { label: 'Appoint an ethics commission', explain: 'Reduce the inherited scandal at the cost of political capital.', effects: [{ s: 'scandal', v: -15 }, { s: 'capital', v: -3 }] },
      { label: 'Decline to comment', explain: 'The story grows and public confidence slips.', effects: [{ s: 'scandal', v: 8 }, { s: 'media', v: -4 }] },
    ],
  },
  {
    id: 'lg-scandal-later', source: 'Scandals', base: 'ev-leak-memo',
    title: 'Archive documents surface',
    body: 'Reporters have obtained documents from the administration of President {PREV}. Unresolved questions about that administration are back in the news.',
    options: [
      { label: 'Hold a public inquiry', explain: 'Resolve lingering questions and restore integrity.', effects: [{ s: 'scandal', v: -15 }, { s: 'integrity', v: 3 }, { s: 'capital', v: -2 }] },
      { label: 'Let the courts decide', explain: 'Avoid interfering, but the controversy continues.', effects: [{ s: 'scandal', v: -5 }, { s: 'media', v: -2 }] },
      { label: 'Seal the documents', explain: 'Protect party unity while risking a larger scandal.', effects: [{ s: 'partyUnity', v: 3 }, { s: 'scandal', v: 10 }] },
    ],
  },
  {
    id: 'lg-vp', source: 'Party Whips', base: 'ib-whip-rebels',
    title: 'Your former running mate's loyalists',
    body: 'Officials who served President {PREV} expect you, as the former Vice President, to carry on the same agenda.',
    options: [
      { label: 'Keep the established agenda', explain: 'Strengthen party unity and honor the previous program.', effects: [{ s: 'partyUnity', v: 5 }, { s: 'capital', v: 2 }] },
      { label: 'Set a new direction', explain: 'Establish your own identity, unsettling some loyalists.', effects: [{ s: 'approval', v: 2 }, { s: 'media', v: 3 }, { s: 'partyUnity', v: -4 }] },
      { label: 'Share leadership with Congress', explain: 'Improve relations with lawmakers.', effects: [{ s: 'congressRel', v: 5 }] },
    ],
  },
  {
    id: 'lg-heir', source: 'Party Whips', base: 'ib-whip-rebels',
    title: 'Uniting the party after the transition',
    body: 'As the party's chosen heir to President {PREV}, you must bring rival factions together behind your presidency.',
    options: [
      { label: 'Give rivals a seat at the table', explain: 'Increase party unity by giving Congress more influence.', effects: [{ s: 'partyUnity', v: 5 }, { s: 'capital', v: -1 }] },
      { label: 'Campaign on a fresh start', explain: 'Win public attention for your own agenda.', effects: [{ s: 'approval', v: 3 }, { s: 'funds', v: -2 }] },
      { label: 'Rely on party leadership', explain: 'Gain political capital while disappointing reformers.', effects: [{ s: 'capital', v: 3 }, { s: 'partyUnity', v: -2 }] },
    ],
  },
  {
    id: 'lg-laws', source: 'Congress', base: 'ev-filibuster',
    title: 'The previous administration's laws',
    body: 'Lawmakers are reviewing the laws and executive orders left by President {PREV}. Supporters and opponents both want a decision.',
    options: [
      { label: 'Defend the inherited laws', explain: 'Build stability and reassure your party.', effects: [{ s: 'stability', v: 3 }, { s: 'partyUnity', v: 3 }] },
      { label: 'Negotiate revisions', explain: 'Spend capital to improve relations with Congress.', effects: [{ s: 'capital', v: -2 }, { s: 'congressRel', v: 7 }] },
      { label: 'Leave the review to Congress', explain: 'Save capital while Congress takes the initiative.', effects: [{ s: 'capital', v: 1 }, { s: 'congressRel', v: -2 }] },
    ],
  },
  {
    id: 'lg-clean', source: 'Media', base: 'ev-leak-memo',
    title: 'A trusted administration opens its library',
    body: 'The previous administration of President {PREV} left office with a clean record. Your party hopes to build on that public trust.',
    options: [
      { label: 'Promise full transparency', explain: 'Increase integrity and improve press relations.', effects: [{ s: 'integrity', v: 3 }, { s: 'media', v: 3 }] },
      { label: 'Use the goodwill to fundraise', explain: 'Raise campaign funds from loyal donors.', effects: [{ s: 'funds', v: 4 }] },
      { label: 'Stay focused on governing', explain: 'Gain a little political capital.', effects: [{ s: 'capital', v: 2 }] },
    ],
  },
];

export const DYNASTY_EVENT_BY_ID: Record<string, DynastyEventDef> = Object.fromEntries(DYNASTY_EVENT_DEFS.map((e) => [e.id, e]));

export function dynastyEvents(): GameEvent[] {
  return DYNASTY_EVENT_DEFS.map((e) => ({
    id: e.id, category: 'decision' as EventCategory, source: e.source, title: e.title, body: e.body,
    offices: ['president'], weight: 0,
    options: e.options.map((o) => ({ label: o.label, explain: o.explain, effects: o.effects.map((x) => ({ ...x })) })),
  }));
}
