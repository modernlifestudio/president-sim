import React from 'react';
import { View, Text } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { STATES, STATE_BY_CODE } from '../engine/data/states';
/** Interactive tile-grid cartogram of the 50 states + DC (one equal tile per jurisdiction, so small states stay tappable on a phone). */
export function ElectoralMap({ margins, onPick, selected, width }: { margins: Record<string, number>; onPick: (code: string) => void; selected?: string; width: number }) {
  const cols = 11, rows = 8; const size = Math.floor(width / cols); const pad = 2;
  const color = (m: number) => (m > 8 ? '#1F5FBF' : m > 3 ? '#5B8FD9' : m > 0 ? '#A9C4EE' : m > -3 ? '#F2B5AE' : m > -8 ? '#E0766A' : '#C0392B');
  return (<View accessibilityLabel="Electoral map of the 50 states and DC">
    <Svg width={size * cols} height={size * rows}>
      {STATES.map((s) => { const m = margins[s.code] ?? 0; return (<React.Fragment key={s.code}>
        <Rect x={s.x * size + pad} y={s.y * size + pad} width={size - pad * 2} height={size - pad * 2} rx={4} fill={color(m)} stroke={selected === s.code ? '#111' : 'transparent'} strokeWidth={2} onPress={() => onPick(s.code)} />
        <SvgText x={s.x * size + size / 2} y={s.y * size + size / 2 - 1} fontSize={Math.max(9, size / 3.6)} fontWeight="700" fill="#fff" textAnchor="middle" onPress={() => onPick(s.code)}>{s.code}</SvgText>
        <SvgText x={s.x * size + size / 2} y={s.y * size + size / 2 + size / 4} fontSize={Math.max(8, size / 4.5)} fill="#fff" textAnchor="middle">{s.ev}</SvgText>
      </React.Fragment>); })}
    </Svg>
    {selected ? <Text style={{ fontSize: 15, marginTop: 6 }}>{STATE_BY_CODE[selected].name}: {STATE_BY_CODE[selected].ev} electoral votes. Your margin {(margins[selected] ?? 0) > 0 ? '+' : ''}{(margins[selected] ?? 0).toFixed(1)} pts.</Text> : null}
  </View>);
}
