import React, { useEffect, useRef } from 'react';
import { Animated, View, Text } from 'react-native';
import { PALETTE } from './theme';
import { t, isCjkLocale, formatHeadingLabel, type UiKey } from '../i18n';
/** Animated +/- pills after each month. */
export function DeltaPills({ deltas, turn }: { deltas?: Record<string, number>; turn: number }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { a.setValue(0); Animated.sequence([Animated.timing(a, { toValue: 1, duration: 260, useNativeDriver: true }), Animated.delay(2200), Animated.timing(a, { toValue: 0.9, duration: 600, useNativeDriver: true })]).start(); }, [turn, a]);
  if (!deltas) return null; const labels: Record<string, string> = { approval: 'election.approval', capital: 'app.capital', funds: 'app.funds', gdpGrowth: 'app.growth', inflation: 'app.inflation', unemployment: 'app.jobless' };
  const good = (k: string, v: number) => (k === 'inflation' || k === 'unemployment' ? v < 0 : v > 0);
  const items = Object.entries(deltas).filter(([, v]) => Math.abs(v) >= 0.1);
  if (!items.length) return null;
  return (<Animated.View style={{ flexDirection: 'row', flexWrap: 'wrap', opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>
    {items.map(([k, v]) => <View key={k} style={{ backgroundColor: good(k, v) ? PALETTE.ok : PALETTE.danger, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4, margin: 2 }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{labels[k] ? t(labels[k] as UiKey) : k} {v > 0 ? '+' : ''}{v}</Text></View>)}
  </Animated.View>);
}
/** Front-page Gazette banner for crises, scandals and election nights. */
export function Gazette({ text, kind, date }: { text: string; kind: string; date: string }) {
  const tone = kind === 'crisis' || kind === 'scandal' || kind === 'leak' ? PALETTE.danger : kind === 'election' ? PALETTE.battle : PALETTE.gold;
  return (<View style={{ backgroundColor: PALETTE.ivory, borderWidth: 1, borderColor: PALETTE.ink, borderRadius: 4, padding: 10, marginVertical: 6 }}>
    <View style={{ borderBottomWidth: 2, borderColor: PALETTE.ink, paddingBottom: 4, marginBottom: 6, flexDirection: 'row', justifyContent: 'space-between' }}><Text maxFontSizeMultiplier={1.35} style={{ fontFamily: 'Georgia', fontSize: 18, fontWeight: '900', color: PALETTE.ink }}>{t('polish.the_capitol_gazette')}</Text><Text maxFontSizeMultiplier={1.35} style={{ fontSize: 12, color: PALETTE.inkSoft }}>{date}</Text></View>
    <Text maxFontSizeMultiplier={1.35} style={{ color: tone, fontWeight: '900', fontSize: 12, letterSpacing: isCjkLocale() ? 0 : 1 }}>{kind === 'election' ? t('polish.election_night') : kind === 'crisis' ? t('polish.breaking_news') : formatHeadingLabel(kind)}</Text>
    <Text maxFontSizeMultiplier={1.35} style={{ fontFamily: 'Georgia', fontSize: 19, fontWeight: '700', color: PALETTE.ink, marginTop: 2 }}>{text}</Text>
  </View>);
}
