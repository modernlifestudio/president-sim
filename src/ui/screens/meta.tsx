import React from 'react';
import { View, Text, Pressable, Switch, useWindowDimensions, ScrollView } from 'react-native';
import { Icon } from '../Icon';
import * as E from '../../engine';
import { K, T, Caps, Card, Btn, Chip, Bar, Progress, Sheet, Banner, Impacts, KV, Section, Sparkline, Row, R, sgn, withDeltas } from '../kit';
import { type Ctx, fb, metricTone } from './government';
import { ResourceGuide, ElectionOffice, gainBadges } from './election';
import { Pills } from '../kit';
import * as FX from '../feedback';

/* ================= Approval (replaces Press) ================= */
const SECTIONS: [E.OpsSection, string][] = [['visits', 'Domestic Visits'], ['business', 'Business & Industry'], ['lobby', 'Lobbyists'], ['party', 'Party Unity'], ['events', 'White House Events'], ['press', 'Press & Media']];
export function ApprovalPanel({ c }: { c: Ctx }) {
  const [sub, setSub] = React.useState<'Approval' | 'Election Office'>('Approval');
  const head = <Pills testPrefix="appr-" opts={['Approval', 'Election Office'] as const} v={sub} set={setSub} />;
  if (sub === 'Election Office') return <>{head}<ElectionOffice c={c} /></>;
  return <>{head}<ApprovalMain c={c} /></>;
}
function ApprovalMain({ c }: { c: Ctx }) {
  const { g } = c; const ab = E.approvalBreakdown(g); const groups = Object.keys(E.GROUP_LABEL) as E.GroupId[]; const d = E.getMetricDetail(g, 'approval');
  return <>
    <Pressable testID="approval-hero" accessibilityRole="button" onPress={() => c.open({ kind: 'metric', key: 'approval' })}><Card bar={metricTone(d)}><Caps>Public approval</Caps><View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><Text maxFontSizeMultiplier={1.35} style={{ color: g.approval >= 50 ? K.green : g.approval < 40 ? K.red : K.text, fontSize: 44, fontWeight: '800' }}>{Math.round(g.approval) + '%'}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 14, marginLeft: 8, marginBottom: 10, flexShrink: 1 }}>{sgn(d.delta) + ' this month \u00b7 ' + d.trend + ' \u203a'}</Text></View>
      {groups.map((k) => { const v = ab[k]; return <View key={k} style={{ marginTop: 6 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T s={13}>{E.GROUP_LABEL[k]}</T><T s={13} b c={v >= 50 ? K.green : v < 40 ? K.red : K.text}>{Math.round(v) + '%'}</T></View><Bar v={v} max={100} color={v >= 50 ? K.green : v < 40 ? K.red : K.amber} mark={50} h={6} /></View>; })}</Card></Pressable>
    <ResourceGuide c={c} />
    {SECTIONS.map(([sec, title]) => <View key={sec}><Section title={title} />{E.OPS_ACTIONS.filter((a) => a.section === sec).map((a) => { const pv = E.previewOpsAction(g, a.id)!; return <Pressable key={a.id} testID={'ops-' + a.id} accessibilityRole="button" onPress={() => { FX.tap(); if (a.id === 'press_briefing' && E.canBrief(g) && c.briefing) { c.briefing(); return; } c.open({ kind: 'ops', id: a.id }); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: K.border, padding: 12, marginTop: 8, minHeight: 52, opacity: pv.ready ? 1 : 0.6 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{a.label}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: pv.ready ? K.accent : K.sub, fontSize: 12, fontWeight: '800' }}>{pv.ready ? '\u203a' : 'IN ' + pv.readyInMonths + ' MO'}</Text></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{a.capital ? <Chip tone="ink" label={'\u2212' + a.capital + ' CAP'} /> : null}{a.funds ? <Chip tone="ink" label={'\u2212$' + a.funds + 'm'} /> : null}{!a.capital && !a.funds ? <Chip tone="grey" label="NO COST" /> : null}{(() => { const gb = gainBadges(a.effects); return <>{gb.cap > 0 ? <Chip tone="green" label={'+' + gb.cap + ' CAP'} /> : null}{gb.funds > 0 ? <Chip tone="green" label={'+$' + gb.funds + 'm'} /> : null}</>; })()}</View>
      <T s={12} c={K.sub} mt={2} lines={1}>{a.text + (pv.riskPercent ? ' \u00b7 ' + pv.riskPercent + '% backfire risk' : '')}</T></Pressable>; })}</View>)}
  </>;
}
export function OpsSheet({ c, id }: { c: Ctx; id: string }) {
  const { g } = c; const pv = E.previewOpsAction(g, id); if (!pv) return null; const groups = Object.entries(pv.groups) as [E.GroupId, number][];
  return <Sheet testID="ops-sheet" kicker={'Approval operation \u00b7 ' + Math.floor(g.capital) + ' capital'} title={pv.label} onClose={c.close} footer={<Btn testID="do-ops" label={pv.allowed ? 'Go ahead' + (pv.capital ? ' \u00b7 ' + pv.capital + ' capital' : '') + (pv.funds ? ' \u00b7 $' + pv.funds + 'm' : '') : !pv.ready ? 'Available in ' + pv.readyInMonths + ' months' : 'Not enough capital or funds'} disabled={!pv.allowed} onPress={() => { const r = withDeltas(g, () => E.performOpsAction(g, id)); fb(c, { ...r, text: r.backfired ? 'Backfired! ' + r.text : r.text }); c.close(); }} />}>
    <T s={15} serif>{pv.text}</T>
    <Section title="Projected impacts" /><Impacts items={pv.impacts} />
    {groups.length ? <><Section title="Voter groups" /><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{groups.map(([k, v]) => <Chip key={k} good={v > 0} label={E.GROUP_LABEL[k] + ' ' + (v > 0 ? '+' : '') + v} />)}</View></> : null}
    <Section title="Risk" /><T s={14} mt={6}>{pv.riskPercent ? pv.riskPercent + '% chance it backfires (' + pv.riskEffects.replace(/([a-zA-Z.]+)([+-][\d.]+)/g, '$1 $2') + ').' : 'No backfire risk.'}</T><T s={13} c={K.sub} mt={4}>{'Cooldown ' + pv.cooldown + ' month' + (pv.cooldown === 1 ? '' : 's') + ' after use.'}</T>
  </Sheet>;
}

/* ================= Metric Inspector ================= */
export function MetricSheet({ c, k }: { c: Ctx; k: E.MetricKey }) {
  const { width } = useWindowDimensions(); const d = E.getMetricDetail(c.g, k); const col = metricTone(d); const W = Math.min(width, 560) - 32;
  return <Sheet testID="metric-sheet" kicker="Metric inspector" title={d.label} onClose={c.close}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 38, fontWeight: '800' }}>{d.formattedValue}</Text><View style={{ marginLeft: 10, marginBottom: 8 }}><Chip tone={d.trend === 'improving' ? 'green' : d.trend === 'deteriorating' ? 'red' : 'grey'} label={d.trend.toUpperCase()} /></View></View>
    <T s={14} c={K.sub}>{(d.delta >= 0 ? '+' : '') + d.delta + ' ' + (d.unit || '') + ' since last month'}</T>
    <View style={{ marginTop: 12, borderWidth: 1, borderColor: K.border, borderRadius: R, overflow: 'hidden' }}><Sparkline history={d.history.map((h) => h.value)} forecast={d.forecast} width={W - 2} height={150} color={col === K.text ? K.ink : col} /></View>
    <Row mt={4}><T s={11} c={K.sub} flex>{d.history.length + ' months of history'}</T><T s={11} c={K.sub}>{'Dashed: 6-month forecast'}</T></Row>
    <Section title="6-month trajectory" /><View style={{ flexDirection: 'row', marginTop: 6 }}>{d.forecast.map((v, i) => <View key={i} style={{ flex: 1, alignItems: 'center', borderRightWidth: i < 5 ? 1 : 0, borderColor: K.border }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 10, fontWeight: '700' }}>{'+' + (i + 1) + 'M'}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 12, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>{E.formatMetric(k, v)}</Text></View>)}</View>
    <Section title="Top drivers" />{d.drivers.length ? d.drivers.map((x, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderColor: K.border }}><Text maxFontSizeMultiplier={1.35} style={{ color: x.direction === 'up' ? K.green : K.red, width: 20, fontWeight: '900' }}>{x.direction === 'up' ? '\u25b2' : '\u25bc'}</Text><T s={14} flex>{x.label}</T><T s={13} b c={K.sub}>{sgn(x.impact, 2)}</T></View>) : <T s={14} c={K.sub} mt={6}>No strong drivers this month.</T>}
    <Section title="Related levers" /><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{d.relatedLevers.map((l) => <Chip key={l} tone="ink" label={l.split(':').map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' › ')} />)}</View>
  </Sheet>;
}

/* ================= Scenarios ================= */
export interface StoreProps { ent: E.Entitlements; preview: boolean; prices: Record<string, string | null>; buy: (id: E.ScenarioPackId | 'bundle') => void; restore: () => void; start?: (id: E.ScenarioPackId) => void; selected?: E.ScenarioPackId | null; testPrefix?: string }
export const FEATURES: Record<E.ScenarioPackId, string[]> = { greenland: ['Purchase offer path: talks, $700bn or $1.2T offers, Senate treaty (67)', 'Covert path: undermine Nuuk, then win a referendum', 'Arctic security & rare earths vs debt, inflation and NATO strain'], debt_crisis: ['Failed auctions, 7% inflation, a looming shutdown', 'Respect or pressure the Fed; austerity vs stimulus', 'Win: confidence above 70 for 3 months'], pacific_flashpoint: ['A blockade chokes chip supplies', 'Convoys, chip airlifts, allied coalition, cyber ops', 'Deterrence, backchannel or war'] };
export function ScenarioStore(p: StoreProps) {
  const owned = (id: E.ScenarioPackId) => E.isPackUnlocked(p.ent, id, { preview: p.preview }); const all = E.ALL_PACKS.every((x) => (p.ent.scenarioPacks ?? []).includes(x));
  return <>
    {p.preview ? <Banner tone="warn" title="TESTFLIGHT PREVIEW" text="All scenario packs are unlocked for testing in this build. App Store builds require purchase." /> : null}
    {E.ALL_PACKS.map((id) => { const s = E.SCENARIO_PACKS[id]; const has = owned(id); const sel = p.selected === id; return <Card key={id} bar={id === 'greenland' ? K.blue : id === 'debt_crisis' ? K.brass : K.accent} tint={sel ? K.accent : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Caps c={K.sub}>{s.subtitle}</Caps><T s={19} serif b mt={2}>{s.title}</T></View>{has ? <Chip tone="green" label={p.preview && !(p.ent.scenarioPacks ?? []).includes(id) ? 'PREVIEW' : 'OWNED'} /> : <Chip tone="ink" label={E.priceFor(p.prices, s.productId)} />}</View>
      <T s={14} c={K.sub} mt={6}>{s.blurb}</T>{FEATURES[id].map((f) => <T key={f} s={13} mt={3}>{'\u2022 ' + f}</T>)}
      {has ? (p.start ? <Btn small testID={(p.testPrefix ?? 'play-') + id} kind={sel ? 'primary' : 'ink'} label={sel ? 'Selected for this presidency' : 'Play this scenario'} onPress={() => p.start!(id)} /> : null) : <Btn small testID={'buy-' + id} label={'Unlock \u00b7 ' + E.priceFor(p.prices, s.productId)} onPress={() => p.buy(id)} />}
    </Card>; })}
    <Card bar={K.gold}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><View style={{ flexDirection: 'row' }}><Chip tone="gold" label="BEST VALUE" /></View><T s={19} serif b mt={2}>Scenario Pack Bundle</T></View><Chip tone="ink" label={E.priceFor(p.prices, E.SCENARIO_BUNDLE_PRODUCT)} /></View><T s={14} c={K.sub} mt={6}>{'All three missions in one purchase. Costs less than buying them one by one (' + E.priceFor(p.prices, E.SCENARIO_PRODUCTS.greenland) + ' each).'}</T><Btn small testID="buy-bundle" label={all ? 'Bundle owned' : 'Unlock all three \u00b7 ' + E.priceFor(p.prices, E.SCENARIO_BUNDLE_PRODUCT)} disabled={all} onPress={() => p.buy('bundle')} /></Card>
    <Btn kind="ghost" small label="Restore Purchases" onPress={p.restore} />
    <T s={11} c={K.faint} center mt={6}>One-time, non-consumable purchases charged to your Apple ID at confirmation. No subscriptions, no recurring charges. The App Store shows the final price before you confirm.</T>
  </>;
}
export function ScenarioBanner({ c }: { c: Ctx }) {
  const sc = E.b3(c.g).scenario; if (!sc) return null; const s = E.SCENARIO_PACKS[sc.id];
  return <Banner testID="scenario-banner" tone={sc.completed ? 'good' : 'ink'} title={(sc.completed ? 'SCENARIO COMPLETE \u00b7 ' : 'MISSION \u00b7 ') + s.title.toUpperCase()} text={sc.completed ? sc.outcome ?? '' : sc.objectives[0]} action={sc.completed ? undefined : 'Open mission drawer'} onPress={sc.completed ? undefined : () => c.open({ kind: 'scenario' })} />;
}
export function ScenarioSheet({ c }: { c: Ctx }) {
  const { g } = c; const sc = E.b3(g).scenario; if (!sc) return null; const s = E.SCENARIO_PACKS[sc.id]; const F = sc.flags; const acts = E.scenarioActions(g);
  const gauges: [string, number, string][] = sc.id === 'greenland' ? [['Greenland sentiment', Number(F.sentiment), K.green], ['Purchase talks', Number(F.talks), K.blue], ['NATO strain', Number(F.natoStrain), K.red], ['Covert exposure', Number(F.exposure), K.amber]] : sc.id === 'debt_crisis' ? [['Reserve-currency confidence', Number(F.confidence), K.green], ['Auction stress', Number(F.auctionStress), K.red], ['Fed independence', Number(F.fedIndependence), K.blue]] : [['Chip shock', Number(F.chipShock), K.red], ['Allied cohesion', Number(F.cohesion), K.green], ['Blockade months (of 30)', Number(F.blockadeMonths) / 30 * 100, K.amber]];
  return <Sheet testID="scenario-sheet" kicker={'Mission drawer \u00b7 ' + s.subtitle} title={s.title} onClose={c.close}>
    {sc.objectives.map((o, i) => <T key={i} s={14} mt={4}>{(i + 1) + '. ' + o}</T>)}
    {sc.id === 'greenland' ? <T s={13} c={K.sub} mt={6}>{'Path: ' + (F.path === 'none' ? 'not chosen \u2014 purchase offer or covert undermining + referendum' : F.path) + (Number(F.referendumTurn) >= 0 ? ' \u00b7 referendum in ' + (Number(F.referendumTurn) - g.turn) + ' months' : '')}</T> : null}
    {gauges.map(([l, v, col]) => <Progress key={l} label={l} v={v / 100} color={col} right={Math.round(v) + ''} />)}
    <Section title="Actions" />{acts.map((a) => <Card key={a.id}><View style={{ flexDirection: 'row' }}><T b flex>{a.label}</T><Chip tone="ink" label={a.capital + ' CAP'} />{a.odds !== undefined ? <Chip tone={a.odds >= 50 ? 'green' : 'amber'} label={a.odds + '%'} /> : null}</View><T s={13} c={K.sub} mt={3}>{a.text}</T><Btn small kind="ink" testID={'sa-' + a.id} label={a.available ? 'Execute' : a.reason || 'Unavailable'} disabled={!a.available} onPress={() => fb(c, withDeltas(g, () => E.performScenarioAction(g, a.id)))} /></Card>)}
  </Sheet>;
}

/* ================= Settings & legal ================= */
export interface SettingsProps { s: E.AppSettings; set: (p: Partial<E.AppSettings>) => void; diff?: string; onRestore: () => void; onReset: () => void; onRate: () => void; onShare?: () => void; onLegal: (d: 'privacy' | 'terms') => void; onContact: () => void; onCopyEmail: () => void; onGameCenter?: () => void; notifNote: string; preview: boolean; notifDeniedNote?: string | null; onOpenSystemSettings?: () => void }
const Toggle = (p: { label: string; sub?: string; v: boolean; set: (v: boolean) => void; testID?: string }) => <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: K.border, minHeight: 52 }}><View style={{ flex: 1, marginRight: 8 }}><T s={15} b>{p.label}</T>{p.sub ? <T s={12} c={K.sub} mt={1}>{p.sub}</T> : null}</View><Switch testID={p.testID} value={p.v} onValueChange={(v) => { FX.tap(); p.set(v); }} trackColor={{ true: K.accent, false: K.border }} thumbColor="#FFFFFF" /></View>;
export function SettingsPanel(p: SettingsProps) {
  const s = p.s; const hours = [7, 9, 12, 18, 19, 21];
  return <>
    <Section title="Appearance" mt={6} /><Toggle testID="toggle-theme" label="Dark Oval Office theme" sub="Off: Presidential Daily Brief daylight theme" v={s.themeMode === 'oval'} set={(v) => p.set({ themeMode: v ? 'oval' : 'daylight' })} />
    <Toggle label="Reduce motion" sub="Calmer animations" v={s.reduceMotion} set={(v) => p.set({ reduceMotion: v })} />
    <Section title="Feedback" /><Toggle label="Haptics" sub="Taps and success buzzes" v={s.haptics} set={(v) => p.set({ haptics: v })} />
    <Section title="Daily briefing reminder" /><Toggle testID="toggle-notif" label="Daily Oval Office Briefing" sub={p.notifNote} v={s.notificationsEnabled} set={(v) => p.set({ notificationsEnabled: v })} />
    {p.notifDeniedNote ? <View testID="notif-denied-note" style={{ marginTop: 6 }}><T s={13} c={K.sub}>{p.notifDeniedNote}</T>{p.onOpenSystemSettings ? <Btn small kind="ghost" testID="open-ios-settings" label="Open iOS Settings" onPress={p.onOpenSystemSettings} /> : null}</View> : null}
    {s.notificationsEnabled ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>{hours.map((h) => <Pressable key={h} accessibilityRole="button" onPress={() => p.set({ reminderHour: h })} style={{ paddingVertical: 9, paddingHorizontal: 12, margin: 3, borderRadius: 3, borderWidth: 1, borderColor: s.reminderHour === h ? K.ink : K.border, backgroundColor: s.reminderHour === h ? K.ink : K.card, minHeight: 40 }}><Text maxFontSizeMultiplier={1.35} style={{ color: s.reminderHour === h ? K.onInk : K.text, fontWeight: '700' }}>{(h % 12 || 12) + (h < 12 ? ' a.m.' : ' p.m.')}</Text></Pressable>)}</View> : null}
    <Section title="Game" />{p.diff ? <KV k="Difficulty (this presidency)" v={p.diff} /> : null}<KV k="Scenario packs" v={p.preview ? 'TestFlight preview' : 'Store'} />
    {p.onGameCenter ? <Row><Btn flex small kind="ghost" testID="game-center" label="Game Center" onPress={p.onGameCenter} /></Row> : null}
    <Row><Btn flex small kind="ghost" label="Restore Purchases" onPress={p.onRestore} /><Btn flex small kind="danger" label="Reset save" onPress={p.onReset} /></Row>
    <Section title="Support us" /><Row><Btn flex small testID="rate-us" label="Rate President Sim" onPress={p.onRate} />{p.onShare ? <Btn flex small kind="ink" testID="share-legacy" label="Share Legacy Card" onPress={p.onShare} /> : null}</Row>
    <Section title="Legal & support" /><Row><Btn flex small kind="ghost" testID="privacy" label="Privacy Policy" onPress={() => p.onLegal('privacy')} /><Btn flex small kind="ghost" label="Terms of Use" onPress={() => p.onLegal('terms')} /></Row>
    <Row><Btn flex small kind="ghost" testID="contact" label="Contact Support" onPress={p.onContact} /><Btn flex small kind="quiet" label="Copy email" onPress={p.onCopyEmail} /></Row><T s={12} c={K.sub} center mt={4}>{E.SUPPORT.email}</T>
  </>;
}
export const LEGAL: Record<'privacy' | 'terms', { title: string; body: string[] }> = {
  privacy: { title: 'Privacy Policy', body: ['President Sim is made by Modern Life Studio. We do not collect, sell or share personal data. There are no accounts, no ads and no third-party analytics or tracking.', 'Your saves, settings and achievements are stored on your device. If you are signed in to iCloud, saves and purchases sync between your own devices through Apple iCloud Key-Value Storage; we cannot see them.', 'Purchases are processed by Apple. We receive no payment details.', 'Optional daily reminders are local notifications scheduled on your device. You can turn them off in Settings at any time.', 'Questions: ' + E.SUPPORT.email + '. Full policy: ' + E.SUPPORT.privacyUrl] },
  terms: { title: 'Terms of Use', body: ['President Sim is a work of fiction for entertainment. Characters, politicians and events are fictional or simplified. It is not political, legal or financial advice, and is not affiliated with any government, party or official.', 'Purchases (Full Game and Scenario Packs) are one-time, non-consumable unlocks for your Apple ID, governed by the Apple Media Services Terms and the Apple Standard EULA. Use Restore Purchases on a new device.', 'Do not reverse engineer or redistribute the game. Content and design are \u00a9 Modern Life Studio.', 'Contact: ' + E.SUPPORT.email + '. Full terms: ' + E.SUPPORT.termsUrl] },
};
export function LegalSheet({ doc, onClose, open }: { doc: 'privacy' | 'terms'; onClose: () => void; open: (u: string) => void }) { const L = LEGAL[doc]; return <Sheet testID="legal-sheet" kicker="Legal" title={L.title} onClose={onClose}>{L.body.map((b, i) => <T key={i} s={14} mt={i ? 10 : 0}>{b}</T>)}<Btn small kind="ghost" label="Open full version online" onPress={() => open(doc === 'privacy' ? E.SUPPORT.privacyUrl : E.SUPPORT.termsUrl)} /></Sheet>; }

/* ================= Build 6: value prompt, scenario preview and reminder offer ================= */
const Backdrop = ({ children, testID }: { children: React.ReactNode; testID?: string }) => <View testID={testID} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(10,16,28,0.62)', justifyContent: 'center', padding: 16 }}><View style={{ backgroundColor: K.bg, borderRadius: 16, borderWidth: 1, borderColor: K.border, maxHeight: '92%', overflow: 'hidden', width: '100%', maxWidth: 520, alignSelf: 'center' }}><ScrollView contentContainerStyle={{ padding: 18 }}>{children}</ScrollView></View></View>;
const Check = ({ t }: { t: string }) => <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 8 }}><View style={{ marginTop: 2 }}><Icon name="check" size={16} color={K.gold} /></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, marginLeft: 10, flex: 1, lineHeight: 21 }}>{t}</Text></View>;
/** Soft, dismissible Full Game prompt shown at a peak moment (capped by E.nextUpgradePrompt). */
export function UpgradePrompt(p: { milestone: E.UpgradeMilestone; g: E.GameState | null; price: string | null; onUnlock: () => void; onSeeAll: () => void; onDismiss: () => void }) {
  const c = E.promptCopy(p.milestone, p.g);
  return <Backdrop testID="upgrade-prompt">
    <Caps c={K.gold}>{c.kicker}</Caps><T s={24} serif b mt={4}>{c.title}</T><T s={15} c={K.sub} mt={8}>{c.body}</T>
    <View style={{ marginTop: 6 }}>{E.PROMPT_VALUE.map((v) => <Check key={v} t={v} />)}</View>
    <Btn testID="upgrade-unlock" label={'Unlock Full Game' + (p.price ? ' \u00b7 ' + p.price : '')} onPress={p.onUnlock} />
    <Btn kind="ghost" testID="upgrade-see-all" label="See everything included" onPress={p.onSeeAll} />
    <Btn kind="quiet" testID="upgrade-dismiss" label="Not now" onPress={p.onDismiss} />
    <T s={11} c={K.faint} center mt={6}>One-time purchase. No ads, no subscriptions.</T>
  </Backdrop>;
}
/** A locked scenario explains itself before any App Store sheet appears. */
export function ScenarioPeek(p: { id: E.ScenarioPackId; prices: Record<string, string | null>; ownedAll: boolean; buy: (id: E.ScenarioPackId | 'bundle') => void; restore: () => void; onClose: () => void; links: React.ReactNode }) {
  const s = E.SCENARIO_PACKS[p.id];
  return <Backdrop testID="scenario-peek">
    <Caps c={K.gold}>{'Scenario pack \u00b7 ' + s.subtitle}</Caps><T s={24} serif b mt={4}>{s.title}</T><T s={15} c={K.sub} mt={8}>{s.blurb}</T>
    <View style={{ marginTop: 4 }}>{FEATURES[p.id].map((f) => <Check key={f} t={f} />)}</View>
    <T s={12} c={K.sub} mt={8}>One-time purchase. Plays inside your presidency and runs until the mission ends, up to your full first term, even without the Full Game.</T>
    <Btn testID={'peek-buy-' + p.id} label={'Unlock this scenario \u00b7 ' + E.priceFor(p.prices, s.productId)} onPress={() => p.buy(p.id)} />
    {!p.ownedAll ? <Pressable testID="peek-bundle" accessibilityRole="button" onPress={() => p.buy('bundle')} style={{ marginTop: 10, borderWidth: 2, borderColor: K.gold, borderRadius: 12, padding: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><View style={{ flexDirection: 'row' }}><Chip tone="gold" label="BEST VALUE" /></View><T s={16} b mt={2}>All three scenarios</T><T s={12} c={K.sub} mt={2}>Greenland, Debt Crisis and Pacific Flashpoint</T></View><T s={16} b c={K.gold}>{E.priceFor(p.prices, E.SCENARIO_BUNDLE_PRODUCT)}</T></View></Pressable> : null}
    <Btn kind="ghost" small label="Restore Purchases" onPress={p.restore} /><Btn kind="quiet" testID="peek-dismiss" label="Not now" onPress={p.onClose} />
    <T s={11} c={K.faint} center mt={6}>One-time, non-consumable purchase charged to your Apple ID at confirmation. Not a subscription.</T>{p.links}
  </Backdrop>;
}
/** One-time, opt-in offer for the daily reminder. iOS only asks for permission after "Turn on". */
export function ReminderOffer(p: { hour: number; onAccept: () => void; onDismiss: () => void }) {
  const h = (p.hour % 12 || 12) + (p.hour < 12 ? ' a.m.' : ' p.m.');
  return <Card bar={K.gold}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="inbox" size={18} color={K.gold} /><Caps c={K.gold}>{'  Daily Oval Office Briefing'}</Caps></View>
    <T s={15} mt={6}>{'Want a short reminder at ' + h + ' with what is waiting on your desk?'}</T><T s={12} c={K.sub} mt={4}>One local notification a day. Change the time or turn it off anytime in Settings.</T>
    <Row><Btn flex small testID="reminder-accept" label="Turn on reminder" onPress={p.onAccept} /><Btn flex small kind="quiet" testID="reminder-dismiss" label="Not now" onPress={p.onDismiss} /></Row></Card>;
}
