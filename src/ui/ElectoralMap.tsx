import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Path, G, Text as SvgText } from 'react-native-svg';
import { STATES, STATE_BY_CODE } from '../engine/data/states';
import { US_PATHS } from './usMapPaths';
import { US_BOXES } from './usMapBoxes';
export type MapColorMode = 'poll' | 'lean' | 'battleground' | 'results';
/** States too small to tap reliably on a phone get callout pills beside the map. */
export const SMALL_STATES = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
export function marginColor(m: number): string { return m > 8 ? '#1F5FBF' : m > 3 ? '#5B8FD9' : m > 0 ? '#A9C4EE' : m > -3 ? '#F2B5AE' : m > -8 ? '#E0766A' : '#C0392B'; }
export function battleColor(m: number): string { const a = Math.abs(m); return a < 3 ? '#C9A227' : a < 7 ? '#8E8E8E' : m > 0 ? '#1F5FBF' : '#C0392B'; }
const UNION = (() => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const k in US_BOXES) { const [x0, y0, x1, y1] = US_BOXES[k]; a = Math.min(a, x0); b = Math.min(b, y0); c = Math.max(c, x1); d = Math.max(d, y1); } return [a - 4, b - 4, c - a + 8, d - b + 8]; })();
/** Geographic, tappable map of the 50 states + DC with Alaska and Hawaii insets and small-state callouts. */
export function ElectoralMap({ margins, onPick, selected, width, mode = 'poll', textColor = '#111' }: { margins: Record<string, number>; onPick: (code: string) => void; selected?: string; width: number; mode?: MapColorMode; textColor?: string }) {
  const [view, setView] = useState<'map' | 'list'>('map');
  const fill = (code: string) => { const m = margins[code] ?? 0; if (mode === 'lean') return marginColor(STATE_BY_CODE[code].lean); if (mode === 'battleground') return battleColor(m); return marginColor(m); };
  const h = width * (UNION[3] / UNION[2]);
  const labels = useMemo(() => STATES.filter((s) => !SMALL_STATES.includes(s.code)).map((s) => { const b = US_BOXES[s.code]; return { code: s.code, ev: s.ev, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, big: b[2] - b[0] > 45 }; }), []);
  const sorted = useMemo(() => [...STATES].sort((a, b) => (margins[a.code] ?? 0) - (margins[b.code] ?? 0)), [margins]);
  return (<View accessibilityLabel="Map of the 50 states and DC">
    <View style={{ flexDirection: 'row', marginBottom: 6 }}>{(['map', 'list'] as const).map((v) => <Pressable key={v} onPress={() => setView(v)} style={{ paddingVertical: 8, paddingHorizontal: 14, marginRight: 6, borderRadius: 16, backgroundColor: view === v ? '#1F4E9C' : '#DDE3EE', minHeight: 40, justifyContent: 'center' }}><Text style={{ color: view === v ? '#fff' : '#111', fontWeight: '700' }}>{v === 'map' ? 'Map' : 'List'}</Text></Pressable>)}</View>
    {view === 'map' ? (<>
      <Svg width={width} height={h} viewBox={UNION.join(' ')}>
        <G>{US_PATHS.map((p) => <Path key={p.code} d={p.path} fill={fill(p.code)} stroke={selected === p.code ? '#111' : '#FFFFFF'} strokeWidth={selected === p.code ? 3 : 1} onPress={() => onPick(p.code)} />)}</G>
        {labels.map((l) => <SvgText key={l.code} x={l.x} y={l.y} fontSize={l.big ? 16 : 11} fontWeight="700" fill="#FFFFFF" textAnchor="middle" onPress={() => onPick(l.code)}>{l.code + (l.big ? ' ' + l.ev : '')}</SvgText>)}
      </Svg>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{SMALL_STATES.map((c) => <Pressable key={c} accessibilityRole="button" accessibilityLabel={STATE_BY_CODE[c].name} onPress={() => onPick(c)} style={{ backgroundColor: fill(c), borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10, margin: 3, minHeight: 40, minWidth: 54, borderWidth: selected === c ? 2 : 0, borderColor: '#111', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>{c} {STATE_BY_CODE[c].ev}</Text></Pressable>)}</View>
    </>) : (<View>{sorted.map((s) => <Pressable key={s.code} onPress={() => onPick(s.code)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, minHeight: 44 }}><View style={{ width: 18, height: 18, borderRadius: 4, backgroundColor: fill(s.code), marginRight: 10 }} /><Text style={{ color: textColor, fontSize: 15, flex: 1 }}>{s.name} ({s.ev})</Text><Text style={{ color: textColor, fontSize: 15 }}>{(margins[s.code] ?? 0) > 0 ? '+' : ''}{(margins[s.code] ?? 0).toFixed(1)}</Text></Pressable>)}</View>)}
    {selected ? <Text style={{ color: textColor, fontSize: 15, marginTop: 6 }}>{STATE_BY_CODE[selected].name}: {STATE_BY_CODE[selected].ev} electoral votes · partisan lean {STATE_BY_CODE[selected].lean > 0 ? 'D+' : 'R+'}{Math.abs(STATE_BY_CODE[selected].lean)} · your margin {(margins[selected] ?? 0) > 0 ? '+' : ''}{(margins[selected] ?? 0).toFixed(1)} pts{Math.abs(margins[selected] ?? 0) < 3 ? ' · battleground' : ''}</Text> : null}
  </View>);
}
