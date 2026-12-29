import React, { useEffect, useRef } from 'react';
import { View, Text, Pressable, Platform, ScrollView, Animated } from 'react-native';
import Svg, { Path, Circle, Line, Rect } from 'react-native-svg';
import { themeFor } from './theme';
import * as FX from './feedback';
import type { GameState } from '../engine';
import { t, formatHeadingLabel, type UiKey, isCjkLocale } from '../i18n';

/**
 * Build 3 "Presidential Daily Brief" UI kit. K is a live palette object: applyTheme() swaps it between the
 * Daylight (ivory/white/slate/crimson) default and the optional dark "Oval Office" theme before each render.
 */
export interface Palette { mode: 'daylight' | 'oval'; bg: string; card: string; card2: string; border: string; text: string; sub: string; faint: string; accent: string; onAccent: string; ink: string; onInk: string; brass: string; green: string; red: string; amber: string; blue: string; purple: string; paper: string; paperInk: string; dangerBg: string; goodBg: string; warnBg: string; selBg: string; tabBg: string; toastBg: string; toastText: string; headBg: string; rule: string; gold: string; goldSoft: string }
function paletteFor(dark: boolean): Palette {
  const loc = themeFor(dark);
  return dark
    ? { mode: 'oval', bg: loc.bg, card: loc.card, card2: loc.pillBg, border: loc.border, text: loc.text, sub: loc.sub, faint: '#7D8896', accent: loc.red, onAccent: '#FFFFFF', ink: '#F3EFE6', onInk: '#101820', brass: loc.brass, green: loc.good, red: loc.bad, amber: loc.warn, blue: '#6E9BE0', purple: '#9C86D6', paper: '#F6F3EC', paperInk: '#162A45', dangerBg: '#3A1E22', goodBg: '#14301F', warnBg: '#3A2E14', selBg: '#22303F', tabBg: '#0B121A', toastBg: '#F3EFE6', toastText: '#101820', headBg: loc.head, rule: loc.brass, gold: loc.red, goldSoft: '#3A2E14' }
    : { mode: 'daylight', bg: loc.bg, card: loc.card, card2: loc.pillBg, border: loc.border, text: loc.text, sub: loc.sub, faint: '#7A8697', accent: loc.red, onAccent: '#FFFFFF', ink: '#162A45', onInk: '#FFFFFF', brass: loc.brass, green: loc.good, red: loc.bad, amber: loc.warn, blue: '#2463B5', purple: '#6B5B95', paper: '#FFFFFF', paperInk: '#162A45', dangerBg: '#F8E7E5', goodBg: '#E5F1EA', warnBg: '#FBF0DC', selBg: '#F3EEE3', tabBg: '#FFFFFF', toastBg: '#162A45', toastText: '#FFFFFF', headBg: '#FFFFFF', rule: '#162A45', gold: loc.red, goldSoft: '#FBF0DC' };
}
export const K: Palette = paletteFor(false);
export function applyTheme(dark: boolean) { Object.assign(K, paletteFor(dark)); }
export const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' });
export const R = 4; // briefing card radius
type PctT = `${number}%`;
export const pct = (n: number) => (n + '%') as PctT;
export const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
export const sgn = (v: number, d = 1) => (v > 0 ? '+' : v < 0 ? '\u2212' : '\u00b1') + Math.abs(v).toFixed(d);

export function T(p: { children: React.ReactNode; s?: number; b?: boolean; c?: string; serif?: boolean; caps?: boolean; center?: boolean; lines?: number; mt?: number; flex?: boolean }) {
  return <Text maxFontSizeMultiplier={1.35} numberOfLines={p.lines} style={{ color: p.c ?? K.text, fontSize: p.s ?? 15, fontWeight: p.b ? '700' : '400', fontFamily: p.serif ? SERIF : undefined, letterSpacing: p.caps && !isCjkLocale() ? 1.3 : 0, textAlign: p.center ? 'center' : 'left', marginTop: p.mt ?? 0, lineHeight: Math.round((p.s ?? 15) * (isCjkLocale() ? (p.serif ? 1.45 : 1.5) : p.serif ? 1.24 : 1.38)), flex: p.flex ? 1 : undefined }}>{p.children}</Text>;
}
export const Caps = (p: { children: React.ReactNode; c?: string; mt?: number }) => <T s={11} b caps c={p.c ?? K.sub} mt={p.mt}>{p.children}</T>;
/** Section heading: kicker with a slate rule, the editorial signature of the Daily Brief. */
export const Section = (p: { title: string; right?: string; mt?: number }) => <View style={{ flexDirection: 'row', alignItems: 'flex-end', borderBottomWidth: 2, borderColor: K.rule, paddingBottom: 4, marginTop: p.mt ?? 18 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 12, fontWeight: '800', letterSpacing: isCjkLocale() ? 0 : 1.4, flex: 1 }}>{formatHeadingLabel(p.title)}</Text>{p.right ? <Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 12, fontWeight: '600' }}>{p.right}</Text> : null}</View>;
export const Card = (p: { children: React.ReactNode; tint?: string; pad?: number; mt?: number; bar?: string }) => <View style={{ backgroundColor: K.card, borderRadius: R, padding: p.pad ?? 14, marginTop: p.mt ?? 10, borderWidth: 1, borderColor: p.tint ?? K.border, borderLeftWidth: p.bar ? 4 : 1, borderLeftColor: p.bar ?? p.tint ?? K.border }}>{p.children}</View>;
export function Btn(p: { label: string; onPress: () => void; kind?: 'primary' | 'ink' | 'ghost' | 'quiet' | 'danger'; disabled?: boolean; small?: boolean; testID?: string; flex?: boolean }) {
  const k = p.kind ?? 'primary'; const bg = k === 'primary' ? K.accent : k === 'ink' ? K.ink : k === 'danger' ? K.dangerBg : 'transparent'; const fg = k === 'primary' ? K.onAccent : k === 'ink' ? K.onInk : k === 'danger' ? K.red : k === 'quiet' ? K.sub : K.text;
  return <Pressable testID={p.testID} accessibilityRole="button" accessibilityState={{ disabled: !!p.disabled }} disabled={p.disabled} onPress={() => { FX.tap(); p.onPress(); }} style={({ pressed }) => ({ flex: p.flex ? 1 : undefined, backgroundColor: bg, borderWidth: k === 'quiet' ? 0 : 1, borderColor: k === 'primary' ? K.accent : k === 'ink' ? K.ink : k === 'danger' ? K.red : K.border, opacity: p.disabled ? 0.4 : pressed ? 0.82 : 1, borderRadius: R, paddingVertical: p.small ? 10 : 14, paddingHorizontal: p.small ? 12 : 16, marginTop: 8, minHeight: 44, justifyContent: 'center', alignItems: 'center' })}><Text maxFontSizeMultiplier={1.35} style={{ color: fg, fontWeight: '700', fontSize: p.small ? 14 : 16, textAlign: 'center', letterSpacing: 0.2 }}>{p.label}</Text></Pressable>;
}
export const Row = (p: { children: React.ReactNode; mt?: number; gap?: number }) => <View style={{ flexDirection: 'row', marginTop: p.mt ?? 0, gap: p.gap ?? 8 }}>{p.children}</View>;
export function Pills<V extends string>(p: { opts: readonly V[]; v: V; set: (v: V) => void; label?: (v: V) => string; scroll?: boolean; testPrefix?: string }) {
  const items = p.opts.map((o) => { const on = p.v === o; return <Pressable key={o} testID={p.testPrefix ? p.testPrefix + o : undefined} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { FX.tap(); p.set(o); }} style={{ paddingVertical: p.scroll ? 7 : 9, paddingHorizontal: p.scroll ? 10 : 13, margin: 3, maxWidth: '100%', flexGrow: p.scroll ? 1 : 0, alignItems: 'center', borderRadius: 3, backgroundColor: on ? K.ink : K.card, borderWidth: 1, borderColor: on ? K.ink : K.border, minHeight: 40, justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: on ? K.onInk : K.text, fontSize: p.scroll ? 13 : 14, fontWeight: on ? '700' : '500' }} numberOfLines={1}>{p.label ? p.label(o) : o}</Text></Pressable>; });
  // Build 5: compact chips wrap onto a second line instead of running off the screen edge.
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6, marginHorizontal: -3 }}>{items}</View>;
}
export function Choice(p: { on: boolean; title: string; sub?: string; perks?: string[]; onPress: () => void; locked?: boolean; color?: string; half?: boolean; testID?: string }) {
  return <Pressable testID={p.testID} accessibilityRole="button" onPress={() => { FX.tap(); p.onPress(); }} style={{ width: p.half ? '50%' : '100%', padding: 4 }}><View style={{ backgroundColor: p.on ? K.selBg : K.card, borderWidth: p.on ? 2 : 1, borderColor: p.on ? K.accent : K.border, borderRadius: R, padding: 12, minHeight: p.half ? 84 : undefined }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>{p.color ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: p.color, marginRight: 8 }} /> : null}<Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontWeight: '700', fontSize: 15, flex: 1 }}>{p.title}</Text>{p.locked ? <LockGlyph /> : p.on ? <CheckGlyph /> : null}</View>
    {p.sub ? <T s={13} c={K.sub} mt={3}>{p.sub}</T> : null}{p.perks ? p.perks.map((x) => <T key={x} s={12} c={K.brass} mt={2}>{'\u2022 ' + x}</T>) : null}</View></Pressable>;
}
const LockGlyph = () => <Svg width={14} height={14} viewBox="0 0 24 24"><Rect x={5} y={11} width={14} height={10} rx={2} fill={K.sub} /><Path d="M8 11V8a4 4 0 0 1 8 0v3" stroke={K.sub} strokeWidth={2.2} fill="none" /></Svg>;
const CheckGlyph = () => <Svg width={16} height={16} viewBox="0 0 24 24"><Path d="M4 12.5l5 5L20 6.5" stroke={K.accent} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
export function Chip(p: { label: string; good?: boolean; tone?: 'gold' | 'red' | 'grey' | 'ink' | 'green' | 'amber' | 'brass' }) {
  const fg = p.tone === 'gold' || p.tone === 'brass' ? K.brass : p.tone === 'red' ? K.red : p.tone === 'grey' ? K.sub : p.tone === 'ink' ? K.text : p.tone === 'amber' ? K.amber : p.tone === 'green' ? K.green : p.good ? K.green : K.red;
  return <View style={{ borderWidth: 1, borderColor: fg, borderRadius: 3, paddingHorizontal: 6, paddingVertical: 2, marginRight: 5, marginTop: 5 }}><Text maxFontSizeMultiplier={1.35} style={{ color: fg, fontSize: 11, fontWeight: '700', letterSpacing: 0.5 }}>{p.label}</Text></View>;
}
export function Bar(p: { v: number; max: number; color: string; mark?: number; h?: number }) { const h = p.h ?? 8; return <View style={{ height: h, backgroundColor: K.card2, borderRadius: 2, marginTop: 6, overflow: 'hidden' }}><View style={{ height: h, width: pct(Math.max(0, Math.min(100, (p.v / p.max) * 100))), backgroundColor: p.color, borderRadius: 2 }} />{p.mark ? <View style={{ position: 'absolute', left: pct((p.mark / p.max) * 100), top: 0, bottom: 0, width: 2, backgroundColor: K.text }} /> : null}</View>; }
/** Goal-gradient bar with a label and percentage. */
export function Progress(p: { label: string; v: number; color?: string; right?: string }) { const v = Math.max(0, Math.min(1, p.v)); return <View style={{ marginTop: 8 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><View style={{ flex: 1, flexShrink: 1, marginRight: 8 }}><T s={13} b>{p.label}</T></View><View style={{ flexShrink: 0 }}><T s={13} b c={p.color ?? K.accent}>{p.right ?? Math.round(v * 100) + '%'}</T></View></View><Bar v={v * 100} max={100} color={p.color ?? K.accent} /></View>; }
export function Stepper(p: { label: string; value: string; delta?: string; deltaGood?: boolean; onMinus: () => void; onPlus: () => void; disabled?: boolean; minusDisabled?: boolean; plusDisabled?: boolean; testID?: string }) {
  const btn = (s: string, fn: () => void, dis?: boolean, id?: string) => <Pressable testID={id} accessibilityRole="button" accessibilityLabel={(s === '+' ? t('kit.raise') : t('kit.lower')) + p.label} disabled={p.disabled || dis} onPress={() => { FX.tap(); fn(); }} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: R, borderWidth: 1, borderColor: K.border, backgroundColor: pressed ? K.card2 : K.card, alignItems: 'center', justifyContent: 'center', marginLeft: 8, opacity: p.disabled || dis ? 0.35 : 1 })}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 22, fontWeight: '700' }}>{s === '+' ? '+' : '\u2212'}</Text></Pressable>;
  return <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderColor: K.border }}><View style={{ flex: 1, flexShrink: 1 }}><T s={14} b>{p.label}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 1 }}><T s={13} c={K.sub}>{p.value}</T>{p.delta ? <Text maxFontSizeMultiplier={1.35} style={{ color: p.deltaGood ? K.green : K.red, fontSize: 12, fontWeight: '700', marginLeft: 8 }}>{p.delta}</Text> : null}</View></View>{btn('-', p.onMinus, p.minusDisabled, p.testID ? p.testID + '-minus' : undefined)}{btn('+', p.onPlus, p.plusDisabled, p.testID ? p.testID + '-plus' : undefined)}</View>;
}
/** Small tappable KPI box (top bar and overview strips). */
export function KpiBox(p: { k: string; v: string; sub?: string; c?: string; onPress: () => void; w?: number; testID?: string; trend?: 'improving' | 'steady' | 'deteriorating' }) {
  const arrow = p.trend === 'improving' ? '\u25b2' : p.trend === 'deteriorating' ? '\u25bc' : '';
  return <Pressable testID={p.testID} accessibilityRole="button" accessibilityLabel={t('kit.tap_for_history_and_forecast', { p1: p.k, p2: p.v })} onPress={() => { FX.tap(); p.onPress(); }} style={({ pressed }) => ({ width: p.w, flex: p.w ? undefined : 1, backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: K.border, borderTopWidth: 3, borderTopColor: p.c ?? K.ink, paddingVertical: 7, paddingHorizontal: 8, marginRight: 6, minHeight: 58, justifyContent: 'flex-start' })}>
    <Text maxFontSizeMultiplier={1.1} style={{ color: K.sub, fontSize: 10, fontWeight: '800', letterSpacing: isCjkLocale() ? 0 : 0.6 }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{formatHeadingLabel(p.k)}</Text>
    <Text maxFontSizeMultiplier={1.35} style={{ color: p.c ?? K.text, fontSize: p.v.length > 7 ? 15 : 18, fontWeight: '800', marginTop: 2 }} numberOfLines={1} adjustsFontSizeToFit>{p.v}</Text>
    {p.sub ? <Text maxFontSizeMultiplier={1.35} style={{ color: K.faint, fontSize: 10 }} numberOfLines={1}>{arrow ? arrow + ' ' : ''}{p.sub}</Text> : null}
  </Pressable>;
}
/** History line plus dashed forecast. */
export function Sparkline(p: { history: number[]; forecast?: number[]; width: number; height: number; color: string; goodUp?: boolean }) {
  const all = [...p.history, ...(p.forecast ?? [])]; if (all.length < 2) return <View style={{ height: p.height, justifyContent: 'center' }}><T s={13} c={K.sub}>{t('kit.history_builds_from_your_first_month')}</T></View>;
  const lo = Math.min(...all), hi = Math.max(...all); const span = hi - lo || 1; const n = all.length; const W = p.width, H = p.height; const pad = 6;
  const x = (i: number) => pad + (i / (n - 1)) * (W - pad * 2); const y = (v: number) => pad + (1 - (v - lo) / span) * (H - pad * 2);
  const hist = p.history.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
  const hi0 = p.history.length - 1; const fc = p.forecast && p.forecast.length ? 'M' + x(hi0).toFixed(1) + ' ' + y(p.history[hi0] ?? all[0]).toFixed(1) + ' ' + p.forecast.map((v, i) => 'L' + x(hi0 + 1 + i).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ') : '';
  return <Svg width={W} height={H}>
    <Rect x={0} y={0} width={W} height={H} fill={K.card} />
    {[0.25, 0.5, 0.75].map((f) => <Line key={f} x1={pad} x2={W - pad} y1={pad + f * (H - pad * 2)} y2={pad + f * (H - pad * 2)} stroke={K.border} strokeWidth={1} />)}
    {p.forecast && p.forecast.length ? <Rect x={x(hi0)} y={0} width={W - x(hi0)} height={H} fill={K.card2} opacity={0.6} /> : null}
    <Path d={hist} stroke={p.color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    {fc ? <Path d={fc} stroke={p.color} strokeWidth={2} strokeDasharray="5 4" fill="none" /> : null}
    {p.history.length ? <Circle cx={x(hi0)} cy={y(p.history[hi0])} r={4} fill={p.color} /> : null}
  </Svg>;
}
/** Bottom sheet over the whole app (works on iOS and the web QA export). */
export function Sheet(p: { title: string; kicker?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; testID?: string }) {
  const a = useRef(new Animated.Value(0)).current; useEffect(() => { Animated.timing(a, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' }).start(); }, [a]);
  return <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(16,24,32,0.45)', justifyContent: 'flex-end' }}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('kit.close')} onPress={p.onClose} style={{ flex: 1 }} />
    <Animated.View testID={p.testID} style={{ backgroundColor: K.bg, borderTopLeftRadius: 8, borderTopRightRadius: 8, maxHeight: '88%', borderTopWidth: 3, borderColor: K.accent, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }], opacity: a }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderBottomWidth: 1, borderColor: K.border }}>
        <View style={{ flex: 1, marginRight: 8 }}>{p.kicker ? <Caps c={K.accent}>{p.kicker}</Caps> : null}<T s={21} serif b mt={2}>{p.title}</T></View>
        <Pressable testID="sheet-close" accessibilityRole="button" accessibilityLabel={t('kit.close')} onPress={() => { FX.tap(); p.onClose(); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: R, borderWidth: 1, borderColor: K.border, backgroundColor: K.card }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 18, fontWeight: '700' }}>{'\u2715'}</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: p.footer ? 8 : 30 }}>{p.children}</ScrollView>
      {p.footer ? <View style={{ paddingHorizontal: 16, paddingBottom: 18, paddingTop: 4, borderTopWidth: 1, borderColor: K.border, backgroundColor: K.bg }}>{p.footer}</View> : null}
    </Animated.View>
  </View>;
}
export function Toast({ m }: { m: string }) { return <View pointerEvents="none" style={{ position: 'absolute', bottom: 132, left: 16, right: 16, backgroundColor: K.toastBg, padding: 12, borderRadius: R, borderLeftWidth: 4, borderLeftColor: K.accent }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.toastText, fontSize: 14, textAlign: 'center', fontWeight: '600' }}>{m}</Text></View>; }
export function Banner(p: { tone: 'danger' | 'warn' | 'good' | 'ink'; title: string; text?: string; action?: string; onPress?: () => void; testID?: string }) {
  const fg = p.tone === 'danger' ? K.red : p.tone === 'warn' ? K.amber : p.tone === 'good' ? K.green : K.text; const bg = p.tone === 'danger' ? K.dangerBg : p.tone === 'warn' ? K.warnBg : p.tone === 'good' ? K.goodBg : K.card;
  return <Pressable testID={p.testID} accessibilityRole={p.onPress ? 'button' : undefined} disabled={!p.onPress} onPress={() => { if (p.onPress) { FX.tap(); p.onPress(); } }} style={{ backgroundColor: bg, borderRadius: R, borderLeftWidth: 4, borderLeftColor: fg, padding: 12, marginTop: 10, minHeight: 44 }}>
    <Text maxFontSizeMultiplier={1.35} style={{ color: fg, fontWeight: '800', fontSize: 14, letterSpacing: 0.3 }}>{p.title}</Text>{p.text ? <Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 13, marginTop: 3, lineHeight: 18 }}>{p.text}</Text> : null}{p.action ? <Text maxFontSizeMultiplier={1.35} style={{ color: fg, fontWeight: '800', fontSize: 13, marginTop: 6 }}>{p.action + ' \u2192'}</Text> : null}
  </Pressable>;
}
/** Impact line list used by briefing sheets. */
export function Impacts(p: { items: { text: string; good: boolean }[] }) { return <View>{p.items.map((x, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 6 }}><Text maxFontSizeMultiplier={1.35} style={{ color: x.good ? K.green : K.red, fontWeight: '900', width: 18, fontSize: 14 }}>{x.good ? '\u25b2' : '\u25bc'}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 14, flex: 1, lineHeight: 19 }}>{x.text}</Text></View>)}</View>; }
export function KV(p: { k: string; v: string; c?: string }) { return <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 6, borderBottomWidth: 1, borderColor: K.border }}><View style={{ flex: 1, flexShrink: 1, paddingRight: 10 }}><T s={14} c={K.sub}>{p.k}</T></View><View style={{ flexShrink: 0, maxWidth: '45%' }}><Text maxFontSizeMultiplier={1.35} style={{ color: p.c ?? K.text, fontSize: 14, fontWeight: '700', textAlign: 'right', lineHeight: 19 }}>{p.v}</Text></View></View>; }

/** Snapshot key numbers before an action so every decision gets an instant delta readout. */
const SNAP: [keyof GameState, string, boolean][] = [['approval', 'election.approval', true], ['capital', 'app.capital', true], ['funds', 'app.funds', true], ['partyUnity', 'app.unity', true], ['congressRel', 'app.congress', true], ['stability', 'app.stability', true], ['cyber', 'app.cyber', true], ['intel', 'app.intel', true], ['scandal', 'app.scandal', false], ['media', 'app.media', true]];
export function withDeltas<R extends { text: string }>(g: GameState, fn: () => R): R & { deltaText: string; deltas: { label: string; v: number; good: boolean }[] } {
  const before = SNAP.map(([k]) => Number(g[k]) || 0); const r = fn(); const deltas = SNAP.map(([k, label, up], i) => { const v = Math.round(((Number(g[k]) || 0) - before[i]) * 10) / 10; return { label: t(label as UiKey), v, good: up ? v > 0 : v < 0 }; }).filter((d) => Math.abs(d.v) >= 0.1);
  return { ...r, deltas, deltaText: deltas.slice(0, 4).map((d) => d.label + ' ' + sgn(d.v, Math.abs(d.v) >= 10 ? 0 : 1)).join(' \u00b7 ') };
}
