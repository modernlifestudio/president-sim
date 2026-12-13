/**
 * Build 3 "Presidential Daily Brief" design system: an original editorial look (ivory parchment, white briefing paper,
 * Capitol slate ink, Patriot crimson, Heritage brass). Deliberately not a dark-navy-and-gold dashboard.
 */
export const BRIEF = {
  ivory: '#F6F3EC', paper: '#FFFFFF', hairline: '#DED7C8', slate: '#162A45', slateSoft: '#4A5A70', crimson: '#B8292F', brass: '#9A7B2C', forest: '#1F6E4A', amber: '#C47A12',
  // party colours (data only)
  dem: '#2463B5', gop: '#B8292F', ind: '#6B5B95', battle: '#7A5BA6',
} as const;
export const FONTS = { headline: 'Georgia', headlineBold: 'Georgia-Bold', data: 'System', mono: 'Menlo' } as const;
export const SHAPE = { cardRadius: 4, pillRadius: 3, hairline: 1, ruleThick: 3, gap: 12, pad: 16 } as const;
export const TYPE = { kicker: { size: 11, letterSpacing: 1.4, weight: '700' as const, upper: true }, headline: { size: 22, family: FONTS.headline }, deck: { size: 15, family: FONTS.headline }, data: { size: 15, weight: '600' as const }, small: { size: 12 } };
export interface Theme { mode: 'daylight' | 'oval'; bg: string; card: string; text: string; sub: string; accent: string; red: string; head: string; headText: string; border: string; brass: string; good: string; warn: string; bad: string; rule: string; pillBg: string; tabActive: string; tabInactive: string }
export function themeFor(dark: boolean): Theme {
  return dark
    ? { mode: 'oval', bg: '#101820', card: '#18232F', text: '#F3EFE6', sub: '#A9B4C2', accent: '#E0B85A', red: '#E2575C', head: '#0B121A', headText: '#F3EFE6', border: '#2B3846', brass: '#C9A24A', good: '#3FA672', warn: '#E09A2B', bad: '#E2575C', rule: '#C9A24A', pillBg: '#22303F', tabActive: '#F3EFE6', tabInactive: '#7D8896' }
    : { mode: 'daylight', bg: BRIEF.ivory, card: BRIEF.paper, text: BRIEF.slate, sub: BRIEF.slateSoft, accent: BRIEF.crimson, red: BRIEF.crimson, head: BRIEF.paper, headText: BRIEF.slate, border: BRIEF.hairline, brass: BRIEF.brass, good: BRIEF.forest, warn: BRIEF.amber, bad: BRIEF.crimson, rule: BRIEF.slate, pillBg: '#EFEAE0', tabActive: BRIEF.crimson, tabInactive: BRIEF.slateSoft };
}
/** Legacy alias kept so Build 2 screens compile until the Phase 2 UI overhaul; values now map to the new palette. */
export const PALETTE = { navy: BRIEF.slate, navy2: BRIEF.slateSoft, ivory: BRIEF.paper, parchment: BRIEF.ivory, gold: BRIEF.brass, goldSoft: BRIEF.hairline, ink: BRIEF.slate, inkSoft: BRIEF.slateSoft, dem: BRIEF.dem, gop: BRIEF.gop, battle: BRIEF.battle, danger: BRIEF.crimson, ok: BRIEF.forest };
