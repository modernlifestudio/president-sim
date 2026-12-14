import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Svg, { Path, G, Text as SvgText } from 'react-native-svg';
import { STATES, STATE_BY_CODE } from '../engine/data/states';
import { US_PATHS } from './usMapPaths';
import { US_BOXES } from './usMapBoxes';
export type MapColorMode = 'poll' | 'lean' | 'battleground' | 'results';
/** States too small to tap reliably on a phone get callout pills beside the map. */
/** Label anchors (fraction of bounding box) for states whose box center falls outside the state. */
const LABEL_POS: Record<string, [number, number]> = { FL: [0.8, 0.5], MI: [0.68, 0.68], LA: [0.38, 0.45], ID: [0.4, 0.62], KY: [0.6, 0.55], VA: [0.62, 0.55], OK: [0.6, 0.45], TX: [0.55, 0.42], CA: [0.38, 0.5], MN: [0.45, 0.6] };
export const SMALL_STATES = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
/** Dem-style blue / GOP-style red with a purple toss-up band (player perspective in poll mode). */
export function marginColor(m: number): string { return m > 10 ? '#1F4FA8' : m > 3 ? '#4F86D6' : m >= -3 ? '#7B4FA0' : m >= -10 ? '#D9675B' : '#B03A2E'; }
export function battleColor(m: number): string { const a = Math.abs(m); return a <= 3 ? '#7B4FA0' : a < 7 ? '#9AA3B5' : m > 0 ? '#1F4FA8' : '#B03A2E'; }
const UNION = (() => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const k in US_BOXES) { const [x0, y0, x1, y1] = US_BOXES[k]; a = Math.min(a, x0); b = Math.min(b, y0); c = Math.max(c, x1); d = Math.max(d, y1); } return [a - 4, b - 4, c - a + 8, d - b + 8]; })();
/** Geographic, tappable map of the 50 states + DC with Alaska and Hawaii insets and small-state callouts. */
export function ElectoralMap({ margins, onPick, selected, width, mode = 'poll', textColor = '#111', hidden, compact }: { hidden?: Set<string>; compact?: boolean; margins: Record<string, number>; onPick: (code: string) => void; selected?: string; width: number; mode?: MapColorMode; textColor?: string }) {
  const [view, setView] = useState<'map' | 'list'>('map');
  const fill = (code: string) => { if (hidden?.has(code)) return '#3A4358'; const m = margins[code] ?? 0; if (mode === 'lean') return marginColor(STATE_BY_CODE[code].lean); if (mode === 'battleground') return battleColor(m); return marginColor(m); };
  const h = width * (UNION[3] / UNION[2]);
  const labels = useMemo(() => STATES.filter((s) => !SMALL_STATES.includes(s.code) && US_BOXES[s.code][2] - US_BOXES[s.code][0] > 62 && US_BOXES[s.code][3] - US_BOXES[s.code][1] > 40).map((s) => { const b = US_BOXES[s.code]; const o = LABEL_POS[s.code] ?? [0.5, 0.5]; return { code: s.code, ev: s.ev, x: b[0] + (b[2] - b[0]) * o[0], y: b[1] + (b[3] - b[1]) * o[1] + 10, big: b[2] - b[0] > 120 && s.code !== 'FL' }; }), []);
  const sorted = useMemo(() => [...STATES].sort((a, b) => (margins[a.code] ?? 0) - (margins[b.code] ?? 0)), [margins]);
  if (compact) return (<View accessibilityLabel="Election night map">
      <Svg width={width} height={h} viewBox={UNION.join(' ')} preserveAspectRatio="xMidYMid meet">
        <G>{US_PATHS.map((p) => <Path key={p.code} d={p.path} fill={fill(p.code)} stroke={selected === p.code ? '#111' : '#FFFFFF'} strokeWidth={selected === p.code ? 3 : 1} onPress={() => onPick(p.code)} />)}</G>
        {labels.map((l) => <SvgText key={l.code} x={l.x} y={l.y} fontSize={28} fontWeight="800" fontFamily="Helvetica, Arial, sans-serif" fill="#FFFFFF" stroke="rgba(0,0,0,0.25)" strokeWidth={0.6} textAnchor="middle" onPress={() => onPick(l.code)}>{l.code + (l.big ? ' ' + l.ev : '')}</SvgText>)}
      </Svg>
</View>);
  return (<View accessibilityLabel="Map of the 50 states and DC">
    <View style={{ flexDirection: 'row', marginBottom: 6 }}>{(['map', 'list'] as const).map((v) => <Pressable key={v} onPress={() => setView(v)} style={{ paddingVertical: 8, paddingHorizontal: 14, marginRight: 6, borderRadius: 16, backgroundColor: view === v ? '#D9B45A' : '#1A2336', borderWidth: 1, borderColor: view === v ? '#D9B45A' : '#26324A', minHeight: 40, justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: view === v ? '#1A1405' : '#F3EFE4', fontWeight: '700' }}>{v === 'map' ? 'Map' : 'List'}</Text></Pressable>)}</View>
    {view === 'map' ? (<>
      <Svg width={width} height={h} viewBox={UNION.join(' ')} preserveAspectRatio="xMidYMid meet">
        <G>{US_PATHS.map((p) => <Path key={p.code} d={p.path} fill={fill(p.code)} stroke={selected === p.code ? '#111' : '#FFFFFF'} strokeWidth={selected === p.code ? 3 : 1} onPress={() => onPick(p.code)} />)}</G>
        {labels.map((l) => <SvgText key={l.code} x={l.x} y={l.y} fontSize={28} fontWeight="800" fontFamily="Helvetica, Arial, sans-serif" fill="#FFFFFF" stroke="rgba(0,0,0,0.25)" strokeWidth={0.6} textAnchor="middle" onPress={() => onPick(l.code)}>{l.code + (l.big ? ' ' + l.ev : '')}</SvgText>)}
      </Svg>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>{(mode === 'battleground' ? [['#7B4FA0', 'Toss-up (within 3)'], ['#9AA3B5', 'Competitive'], ['#1F4FA8', 'Safe for you'], ['#B03A2E', 'Safe for opponent']] : [['#1F4FA8', mode === 'lean' ? 'Solid D' : 'Safe you'], ['#4F86D6', mode === 'lean' ? 'Lean D' : 'Lean you'], ['#7B4FA0', 'Toss-up'], ['#D9675B', mode === 'lean' ? 'Lean R' : 'Lean opponent'], ['#B03A2E', mode === 'lean' ? 'Solid R' : 'Safe opponent']]).map(([c, l]) => <View key={l} style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 6, marginVertical: 3 }}><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: c, marginRight: 5 }} /><Text maxFontSizeMultiplier={1.35} style={{ color: textColor, fontSize: 12 }}>{l}</Text></View>)}</View>
      <Text maxFontSizeMultiplier={1.35} style={{ color: textColor, fontSize: 12, opacity: 0.7, textAlign: 'center', marginTop: 2 }}>Tap any state, or use the quick picks below. Alaska and Hawaii are shown as insets.</Text>
      {selected ? <View style={{ borderWidth: 1, borderColor: '#B08D3C', borderRadius: 10, padding: 10, marginTop: 8 }}><Text maxFontSizeMultiplier={1.35} style={{ color: textColor, fontSize: 15, fontWeight: '600' }}>{STATE_BY_CODE[selected].name}: {STATE_BY_CODE[selected].ev} electoral votes · partisan lean {STATE_BY_CODE[selected].lean > 0 ? 'D+' : 'R+'}{Math.abs(STATE_BY_CODE[selected].lean)} · your margin {(margins[selected] ?? 0) > 0 ? '+' : ''}{(margins[selected] ?? 0).toFixed(1)} pts{Math.abs(margins[selected] ?? 0) < 3 ? ' · battleground' : ''}</Text></View> : null}
      <Text maxFontSizeMultiplier={1.35} style={{ color: textColor, fontWeight: '700', marginTop: 8 }}>Small states and DC</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{SMALL_STATES.map((c) => <Pressable key={c} accessibilityRole="button" accessibilityLabel={STATE_BY_CODE[c].name} onPress={() => onPick(c)} style={{ backgroundColor: fill(c), borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10, margin: 3, minHeight: 40, minWidth: 54, borderWidth: selected === c ? 2 : 0, borderColor: '#111', justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#fff', fontWeight: '700', textAlign: 'center' }}>{c} {STATE_BY_CODE[c].ev}</Text></Pressable>)}</View>
      <Text maxFontSizeMultiplier={1.35} style={{ color: textColor, fontWeight: '700', marginTop: 8 }}>Battlegrounds</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{STATES.filter((s) => Math.abs(margins[s.code] ?? 0) <= 5).sort((a, b) => b.ev - a.ev).slice(0, 12).map((s) => <Pressable key={s.code} onPress={() => onPick(s.code)} style={{ borderWidth: 1.5, borderColor: '#7B4FA0', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 10, margin: 3, minHeight: 40, justifyContent: 'center', backgroundColor: selected === s.code ? '#7B4FA0' : 'transparent' }}><Text maxFontSizeMultiplier={1.35} style={{ color: selected === s.code ? '#fff' : textColor, fontWeight: '700' }}>{s.code} {s.ev} · {(margins[s.code] ?? 0) > 0 ? '+' : ''}{(margins[s.code] ?? 0).toFixed(1)}</Text></Pressable>)}</View>
    </>) : (<View>{sorted.map((s) => <Pressable key={s.code} onPress={() => onPick(s.code)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, minHeight: 44 }}><View style={{ width: 18, height: 18, borderRadius: 4, backgroundColor: fill(s.code), marginRight: 10 }} /><Text maxFontSizeMultiplier={1.35} style={{ color: textColor, fontSize: 15, flex: 1 }}>{s.name} ({s.ev})</Text><Text maxFontSizeMultiplier={1.35} style={{ color: textColor, fontSize: 15 }}>{(margins[s.code] ?? 0) > 0 ? '+' : ''}{(margins[s.code] ?? 0).toFixed(1)}</Text></Pressable>)}</View>)}

  </View>);
}
