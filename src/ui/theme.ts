/** Presidential palette: deep navy, ivory parchment cards, muted gold, party colours. */
export const PALETTE = { navy: '#0E1B33', navy2: '#1A2B4C', ivory: '#FFFDF7', parchment: '#F3EDE0', gold: '#B08D3C', goldSoft: '#E9DDBA', ink: '#14213D', inkSoft: '#5A6478', dem: '#1F5FBF', gop: '#C0392B', battle: '#7B4FA0', danger: '#B03A2E', ok: '#2E7D4F' };
export function themeFor(dark: boolean) {
  return dark ? { bg: '#0B1426', card: '#16233F', text: '#F4EFE3', sub: '#B9C1D3', accent: PALETTE.gold, red: '#E0766A', head: PALETTE.navy, headText: '#F4EFE3', border: '#2A3A5E' }
    : { bg: PALETTE.parchment, card: PALETTE.ivory, text: PALETTE.ink, sub: PALETTE.inkSoft, accent: PALETTE.navy2, red: PALETTE.danger, head: PALETTE.navy, headText: '#F4EFE3', border: PALETTE.goldSoft };
}
