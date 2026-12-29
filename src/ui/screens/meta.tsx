import React from 'react';
import { View, Text, Pressable, Switch, useWindowDimensions, ScrollView } from 'react-native';
import { Icon } from '../Icon';
import * as E from '../../engine';
import { K, T, Caps, Card, Btn, Chip, Bar, Progress, Sheet, Banner, Impacts, KV, Section, Sparkline, Row, R, sgn, withDeltas } from '../kit';
import { type Ctx, fb, metricTone } from './government';
import { ResourceGuide, ElectionOffice, gainBadges } from './election';
import { Pills } from '../kit';
import * as FX from '../feedback';
import { t, formatHeadingLabel, type UiKey, saveLocalePreference, type LocalePreference } from '../../i18n';
import { localizedPackPrice } from '../../i18n/format';
import { localizedPromptCopy, localizedPromptValue } from '../../i18n/surfaces';
import { localizeScenarioPack } from '../../i18n/content';
import { useLocalePreference } from '../../i18n/react';
import { asyncStorageAdapter } from '../storage';

/* ================= Approval (replaces Press) ================= */
const SECTIONS: [E.OpsSection, string][] = [['visits', 'meta.domestic_visits'], ['business', 'meta.business_industry'], ['lobby', 'meta.lobbyists'], ['party', 'meta.party_unity'], ['events', 'meta.white_house_events'], ['press', 'meta.press_media']];
export function ApprovalPanel({ c }: { c: Ctx }) {
  const [sub, setSub] = React.useState<'Approval' | 'Election Office'>('Approval');
  const head = <Pills testPrefix="appr-" opts={['Approval', 'Election Office'] as const} v={sub} set={setSub} label={(v) => t(({"Approval": "election.approval", "Election Office": "meta.election_office"} as Record<string, string>)[v] as UiKey)} />;
  if (sub === 'Election Office') return <>{head}<ElectionOffice c={c} /></>;
  return <>{head}<ApprovalMain c={c} /></>;
}
function ApprovalMain({ c }: { c: Ctx }) {
  const { g } = c; const ab = E.approvalBreakdown(g); const groups = Object.keys(E.GROUP_LABEL) as E.GroupId[]; const d = E.getMetricDetail(g, 'approval');
  return <>
    <Pressable testID="approval-hero" accessibilityRole="button" onPress={() => c.open({ kind: 'metric', key: 'approval' })}><Card bar={metricTone(d)}><Caps>{t('meta.public_approval')}</Caps><View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><Text maxFontSizeMultiplier={1.35} style={{ color: g.approval >= 50 ? K.green : g.approval < 40 ? K.red : K.text, fontSize: 44, fontWeight: '800' }}>{Math.round(g.approval) + '%'}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 14, marginLeft: 8, marginBottom: 10, flexShrink: 1 }}>{t('meta.this_month', { p1: sgn(d.delta), p2: d.trend })}</Text></View>
      {groups.map((k) => { const v = ab[k]; return <View key={k} style={{ marginTop: 6 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T s={13}>{E.GROUP_LABEL[k]}</T><T s={13} b c={v >= 50 ? K.green : v < 40 ? K.red : K.text}>{Math.round(v) + '%'}</T></View><Bar v={v} max={100} color={v >= 50 ? K.green : v < 40 ? K.red : K.amber} mark={50} h={6} /></View>; })}</Card></Pressable>
    <ResourceGuide c={c} />
    {SECTIONS.map(([sec, title]) => <View key={sec}><Section title={t(title as UiKey)} />{E.OPS_ACTIONS.filter((a) => a.section === sec).map((a) => { const pv = E.previewOpsAction(g, a.id)!; return <Pressable key={a.id} testID={'ops-' + a.id} accessibilityRole="button" onPress={() => { FX.tap(); if (a.id === 'press_briefing' && E.canBrief(g) && c.briefing) { c.briefing(); return; } c.open({ kind: 'ops', id: a.id }); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: K.border, padding: 12, marginTop: 8, minHeight: 52, opacity: pv.ready ? 1 : 0.6 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{a.label}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: pv.ready ? K.accent : K.sub, fontSize: 12, fontWeight: '800' }}>{pv.ready ? '\u203a' : t('meta.in_mo', { p1: pv.readyInMonths })}</Text></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{a.capital ? <Chip tone="ink" label={t('election.cap', { p1: a.capital })} /> : null}{a.funds ? <Chip tone="ink" label={t('election.m_2', { p1: a.funds })} /> : null}{!a.capital && !a.funds ? <Chip tone="grey" label={t('meta.no_cost')} /> : null}{(() => { const gb = gainBadges(a.effects); return <>{gb.cap > 0 ? <Chip tone="green" label={t('meta.cap', { p1: gb.cap })} /> : null}{gb.funds > 0 ? <Chip tone="green" label={t('meta.m', { p1: gb.funds })} /> : null}</>; })()}</View>
      <T s={12} c={K.sub} mt={2} lines={1}>{a.text + (pv.riskPercent ? t('meta.backfire_risk', { p1: pv.riskPercent }) : '')}</T></Pressable>; })}</View>)}
  </>;
}
export function OpsSheet({ c, id }: { c: Ctx; id: string }) {
  const { g } = c; const pv = E.previewOpsAction(g, id); if (!pv) return null; const groups = Object.entries(pv.groups) as [E.GroupId, number][];
  return <Sheet testID="ops-sheet" kicker={t('meta.approval_operation_capital', { p1: Math.floor(g.capital) })} title={pv.label} onClose={c.close} footer={<Btn testID="do-ops" label={pv.allowed ? ((pv.capital) && (pv.funds) ? t('meta.go_ahead_capital_m', { p1: pv.capital, p2: pv.funds }) : (pv.capital) && !(pv.funds) ? t('meta.go_ahead_capital', { p1: pv.capital }) : !(pv.capital) && (pv.funds) ? t('meta.go_ahead_m', { p1: pv.funds }) : t('meta.go_ahead')) : !pv.ready ? t('meta.available_in_months', { p1: pv.readyInMonths }) : t('meta.not_enough_capital_or_funds')} disabled={!pv.allowed} onPress={() => { const r = withDeltas(g, () => E.performOpsAction(g, id)); fb(c, { ...r, text: r.backfired ? t('meta.backfired', { p1: r.text }) : r.text }); c.close(); }} />}>
    <T s={15} serif>{pv.text}</T>
    <Section title={t('government.projected_impacts')} /><Impacts items={pv.impacts} />
    {groups.length ? <><Section title={t('meta.voter_groups')} /><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{groups.map(([k, v]) => <Chip key={k} good={v > 0} label={E.GROUP_LABEL[k] + ' ' + (v > 0 ? '+' : '') + v} />)}</View></> : null}
    <Section title={t('meta.risk')} /><T s={14} mt={6}>{pv.riskPercent ? t('meta.chance_it_backfires', { p1: pv.riskPercent, p2: pv.riskEffects.replace(/([a-zA-Z.]+)([+-][\d.]+)/g, '$1 $2') }) : t('meta.no_backfire_risk')}</T><T s={13} c={K.sub} mt={4}>{t('meta.cooldown_months_after_use', { p1: pv.cooldown, count: pv.cooldown })}</T>
  </Sheet>;
}

/* ================= Metric Inspector ================= */
export function MetricSheet({ c, k }: { c: Ctx; k: E.MetricKey }) {
  const { width } = useWindowDimensions(); const d = E.getMetricDetail(c.g, k); const col = metricTone(d); const W = Math.min(width, 560) - 32;
  return <Sheet testID="metric-sheet" kicker={t('meta.metric_inspector')} title={d.label} onClose={c.close}>
    <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 38, fontWeight: '800' }}>{d.formattedValue}</Text><View style={{ marginLeft: 10, marginBottom: 8 }}><Chip tone={d.trend === 'improving' ? 'green' : d.trend === 'deteriorating' ? 'red' : 'grey'} label={formatHeadingLabel(d.trend)} /></View></View>
    <T s={14} c={K.sub}>{((d.delta >= 0) ? t('meta.since_last_month', { p1: d.delta, p2: (d.unit || '') }) : t('meta.since_last_month_2', { p1: d.delta, p2: (d.unit || '') }))}</T>
    <View style={{ marginTop: 12, borderWidth: 1, borderColor: K.border, borderRadius: R, overflow: 'hidden' }}><Sparkline history={d.history.map((h) => h.value)} forecast={d.forecast} width={W - 2} height={150} color={col === K.text ? K.ink : col} /></View>
    <Row mt={4}><T s={11} c={K.sub} flex>{t('meta.months_of_history', { p1: d.history.length })}</T><T s={11} c={K.sub}>{t('meta.dashed_6_month_forecast')}</T></Row>
    <Section title={t('meta.6_month_trajectory')} /><View style={{ flexDirection: 'row', marginTop: 6 }}>{d.forecast.map((v, i) => <View key={i} style={{ flex: 1, alignItems: 'center', borderRightWidth: i < 5 ? 1 : 0, borderColor: K.border }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 10, fontWeight: '700' }}>{t('meta.m_2', { p1: (i + 1) })}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 12, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>{E.formatMetric(k, v)}</Text></View>)}</View>
    <Section title={t('meta.top_drivers')} />{d.drivers.length ? d.drivers.map((x, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderColor: K.border }}><Text maxFontSizeMultiplier={1.35} style={{ color: x.direction === 'up' ? K.green : K.red, width: 20, fontWeight: '900' }}>{x.direction === 'up' ? '\u25b2' : '\u25bc'}</Text><T s={14} flex>{x.label}</T><T s={13} b c={K.sub}>{sgn(x.impact, 2)}</T></View>) : <T s={14} c={K.sub} mt={6}>{t('meta.no_strong_drivers_this_month')}</T>}
    <Section title={t('meta.related_levers')} /><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{d.relatedLevers.map((l) => <Chip key={l} tone="ink" label={l.split(':').map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join(' › ')} />)}</View>
  </Sheet>;
}

/* ================= Scenarios ================= */
export interface StoreProps { ent: E.Entitlements; preview: boolean; prices: Record<string, string | null>; buy: (id: E.ScenarioPackId | 'bundle') => void; restore: () => void; start?: (id: E.ScenarioPackId) => void; selected?: E.ScenarioPackId | null; testPrefix?: string }
export const FEATURES: Record<E.ScenarioPackId, string[]> = { greenland: ['meta.purchase_offer_path_talks_700bn_or', 'meta.covert_path_undermine_nuuk_then_win', 'meta.arctic_security_rare_earths_vs_debt'], debt_crisis: ['meta.failed_auctions_7_inflation_a_looming', 'meta.respect_or_pressure_the_fed_austerity', 'meta.win_confidence_above_70_for_3'], pacific_flashpoint: ['meta.a_blockade_chokes_chip_supplies', 'meta.convoys_chip_airlifts_allied_coalition_cyber', 'meta.deterrence_backchannel_or_war'] };
export function ScenarioStore(p: StoreProps) {
  const owned = (id: E.ScenarioPackId) => E.isPackUnlocked(p.ent, id, { preview: p.preview }); const all = E.ALL_PACKS.every((x) => (p.ent.scenarioPacks ?? []).includes(x));
  return <>
    {p.preview ? <Banner tone="warn" title={t('meta.testflight_preview')} text={t('meta.all_scenario_packs_are_unlocked_for')} /> : null}
    {E.ALL_PACKS.map((id) => { const s = localizeScenarioPack(id, E.SCENARIO_PACKS[id]); const has = owned(id); const sel = p.selected === id; return <Card key={id} bar={id === 'greenland' ? K.blue : id === 'debt_crisis' ? K.brass : K.accent} tint={sel ? K.accent : undefined}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Caps c={K.sub}>{s.subtitle}</Caps><T s={19} serif b mt={2}>{s.title}</T></View>{has ? <Chip tone="green" label={p.preview && !(p.ent.scenarioPacks ?? []).includes(id) ? t('meta.preview') : t('app.owned')} /> : <Chip tone="ink" label={localizedPackPrice(p.prices, s.productId, E.FALLBACK_PRICES, E.priceFor)} />}</View>
      <T s={14} c={K.sub} mt={6}>{s.blurb}</T>{FEATURES[id].map((f) => <T key={f} s={13} mt={3}>{'\u2022 ' + t(f as UiKey)}</T>)}
      {has ? (p.start ? <Btn small testID={(p.testPrefix ?? 'play-') + id} kind={sel ? 'primary' : 'ink'} label={sel ? t('meta.selected_for_this_presidency') : t('meta.play_this_scenario')} onPress={() => p.start!(id)} /> : null) : <Btn small testID={'buy-' + id} label={t('meta.unlock', { p1: localizedPackPrice(p.prices, s.productId, E.FALLBACK_PRICES, E.priceFor) })} onPress={() => p.buy(id)} />}
    </Card>; })}
    <Card bar={K.gold}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><View style={{ flexDirection: 'row' }}><Chip tone="gold" label={t('app.best_value')} /></View><T s={19} serif b mt={2}>{t('meta.scenario_pack_bundle')}</T></View><Chip tone="ink" label={localizedPackPrice(p.prices, E.SCENARIO_BUNDLE_PRODUCT, E.FALLBACK_PRICES, E.priceFor)} /></View><T s={14} c={K.sub} mt={6}>{t('meta.all_three_missions_in_one_purchase', { p1: localizedPackPrice(p.prices, E.SCENARIO_PRODUCTS.greenland, E.FALLBACK_PRICES, E.priceFor) })}</T><Btn small testID="buy-bundle" label={all ? t('meta.bundle_owned') : t('meta.unlock_all_three', { p1: localizedPackPrice(p.prices, E.SCENARIO_BUNDLE_PRODUCT, E.FALLBACK_PRICES, E.priceFor) })} disabled={all} onPress={() => p.buy('bundle')} /></Card>
    <Btn kind="ghost" small label={t('app.restore_purchases')} onPress={p.restore} />
    <T s={11} c={K.faint} center mt={6}>{t('meta.one_time_non_consumable_purchases_charged')}</T>
  </>;
}
export function ScenarioBanner({ c }: { c: Ctx }) {
  const sc = E.b3(c.g).scenario; if (!sc) return null; const s = localizeScenarioPack(sc.id, E.SCENARIO_PACKS[sc.id]);
  return <Banner testID="scenario-banner" tone={sc.completed ? 'good' : 'ink'} title={sc.completed ? t('meta.scenario_complete_p1', { p1: formatHeadingLabel(s.title) }) : t('meta.mission_p1', { p1: formatHeadingLabel(s.title) })} text={sc.completed ? sc.outcome ?? '' : sc.objectives[0]} action={sc.completed ? undefined : t('meta.open_mission_drawer')} onPress={sc.completed ? undefined : () => c.open({ kind: 'scenario' })} />;
}
export function ScenarioSheet({ c }: { c: Ctx }) {
  const { g } = c; const sc = E.b3(g).scenario; if (!sc) return null; const s = localizeScenarioPack(sc.id, E.SCENARIO_PACKS[sc.id]); const F = sc.flags; const acts = E.scenarioActions(g);
  const gauges: [string, number, string][] = sc.id === 'greenland' ? [[t('meta.greenland_sentiment'), Number(F.sentiment), K.green], [t('meta.purchase_talks'), Number(F.talks), K.blue], [t('meta.nato_strain'), Number(F.natoStrain), K.red], [t('meta.covert_exposure'), Number(F.exposure), K.amber]] : sc.id === 'debt_crisis' ? [[t('meta.reserve_currency_confidence'), Number(F.confidence), K.green], [t('meta.auction_stress'), Number(F.auctionStress), K.red], [t('meta.fed_independence'), Number(F.fedIndependence), K.blue]] : [[t('meta.chip_shock'), Number(F.chipShock), K.red], [t('meta.allied_cohesion'), Number(F.cohesion), K.green], [t('meta.blockade_months_of_30'), Number(F.blockadeMonths) / 30 * 100, K.amber]];
  return <Sheet testID="scenario-sheet" kicker={t('meta.mission_drawer', { p1: s.subtitle })} title={s.title} onClose={c.close}>
    {sc.objectives.map((o, i) => <T key={i} s={14} mt={4}>{(i + 1) + '. ' + o}</T>)}
    {sc.id === 'greenland' ? <T s={13} c={K.sub} mt={6}>{t('meta.path_p1_p2', { p1: F.path === 'none' ? t('meta.not_chosen_purchase_offer_or_covert') : String(F.path), p2: Number(F.referendumTurn) >= 0 ? t('meta.referendum_in_months', { p1: (Number(F.referendumTurn) - g.turn) }) : '' })}</T> : null}
    {gauges.map(([l, v, col]) => <Progress key={l} label={l} v={v / 100} color={col} right={Math.round(v) + ''} />)}
    <Section title={t('meta.actions')} />{acts.map((a) => <Card key={a.id}><View style={{ flexDirection: 'row' }}><T b flex>{a.label}</T><Chip tone="ink" label={t('government.cap', { p1: a.capital })} />{a.odds !== undefined ? <Chip tone={a.odds >= 50 ? 'green' : 'amber'} label={a.odds + '%'} /> : null}</View><T s={13} c={K.sub} mt={3}>{a.text}</T><Btn small kind="ink" testID={'sa-' + a.id} label={a.available ? t('meta.execute') : a.reason || t('government.unavailable')} disabled={!a.available} onPress={() => fb(c, withDeltas(g, () => E.performScenarioAction(g, a.id)))} /></Card>)}
  </Sheet>;
}

/* ================= Settings & legal ================= */
export interface SettingsProps { s: E.AppSettings; set: (p: Partial<E.AppSettings>) => void; diff?: string; onRestore: () => void; onReset: () => void; onRate: () => void; onShare?: () => void; onLegal: (d: 'privacy' | 'terms') => void; onContact: () => void; onCopyEmail: () => void; onGameCenter?: () => void; notifNote: string; preview: boolean; notifDeniedNote?: string | null; onOpenSystemSettings?: () => void }
const Toggle = (p: { label: string; sub?: string; v: boolean; set: (v: boolean) => void; testID?: string }) => <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: K.border, minHeight: 52 }}><View style={{ flex: 1, marginRight: 8 }}><T s={15} b>{p.label}</T>{p.sub ? <T s={12} c={K.sub} mt={1}>{p.sub}</T> : null}</View><Switch testID={p.testID} value={p.v} onValueChange={(v) => { FX.tap(); p.set(v); }} trackColor={{ true: K.accent, false: K.border }} thumbColor="#FFFFFF" /></View>;
/** In-app language choice: System default, English, Deutsch, Japanese, Korean. Persisted by the i18n core. */
export function LanguagePicker() {
  const pref = useLocalePreference();
  const opts: LocalePreference[] = ['system', 'en', 'de', 'ja', 'ko'];
  const label = (v: LocalePreference) => t(('settings.language_' + v) as UiKey);
  return <><Section title={t('settings.language')} /><Pills scroll testPrefix="lang-" opts={opts} v={pref} set={(v) => { void saveLocalePreference(asyncStorageAdapter, v); }} label={label} /></>;
}
export function SettingsPanel(p: SettingsProps) {
  const s = p.s; const hours = [7, 9, 12, 18, 19, 21];
  return <>
    <LanguagePicker /><Section title={t('meta.appearance')} mt={6} /><Toggle testID="toggle-theme" label={t('meta.dark_oval_office_theme')} sub={t('meta.off_presidential_daily_brief_daylight_theme')} v={s.themeMode === 'oval'} set={(v) => p.set({ themeMode: v ? 'oval' : 'daylight' })} />
    <Toggle label={t('meta.reduce_motion')} sub={t('meta.calmer_animations')} v={s.reduceMotion} set={(v) => p.set({ reduceMotion: v })} />
    <Section title={t('meta.feedback')} /><Toggle label={t('meta.haptics')} sub={t('meta.taps_and_success_buzzes')} v={s.haptics} set={(v) => p.set({ haptics: v })} />
    <Section title={t('meta.daily_briefing_reminder')} /><Toggle testID="toggle-notif" label={t('meta.daily_oval_office_briefing')} sub={p.notifNote} v={s.notificationsEnabled} set={(v) => p.set({ notificationsEnabled: v })} />
    {p.notifDeniedNote ? <View testID="notif-denied-note" style={{ marginTop: 6 }}><T s={13} c={K.sub}>{p.notifDeniedNote}</T>{p.onOpenSystemSettings ? <Btn small kind="ghost" testID="open-ios-settings" label={t('meta.open_ios_settings')} onPress={p.onOpenSystemSettings} /> : null}</View> : null}
    {s.notificationsEnabled ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>{hours.map((h) => <Pressable key={h} accessibilityRole="button" onPress={() => p.set({ reminderHour: h })} style={{ paddingVertical: 9, paddingHorizontal: 12, margin: 3, borderRadius: 3, borderWidth: 1, borderColor: s.reminderHour === h ? K.ink : K.border, backgroundColor: s.reminderHour === h ? K.ink : K.card, minHeight: 40 }}><Text maxFontSizeMultiplier={1.35} style={{ color: s.reminderHour === h ? K.onInk : K.text, fontWeight: '700' }}>{(h % 12 || 12) + (h < 12 ? ' a.m.' : ' p.m.')}</Text></Pressable>)}</View> : null}
    <Section title={t('meta.game')} />{p.diff ? <KV k={t('meta.difficulty_this_presidency')} v={p.diff} /> : null}<KV k={t('app.scenario_packs')} v={p.preview ? t('meta.testflight_preview_2') : t('meta.store')} />
    {p.onGameCenter ? <Row><Btn flex small kind="ghost" testID="game-center" label={t('meta.game_center')} onPress={p.onGameCenter} /></Row> : null}
    <Row><Btn flex small kind="ghost" label={t('app.restore_purchases')} onPress={p.onRestore} /><Btn flex small kind="danger" label={t('meta.reset_save')} onPress={p.onReset} /></Row>
    <Section title={t('meta.support_us')} /><Row><Btn flex small testID="rate-us" label={t('meta.rate_president_sim')} onPress={p.onRate} />{p.onShare ? <Btn flex small kind="ink" testID="share-legacy" label={t('app.share_legacy_card')} onPress={p.onShare} /> : null}</Row>
    <Section title={t('meta.legal_support')} /><Row><Btn flex small kind="ghost" testID="privacy" label={t('app.privacy_policy')} onPress={() => p.onLegal('privacy')} /><Btn flex small kind="ghost" label={t('app.terms_of_use')} onPress={() => p.onLegal('terms')} /></Row>
    <Row><Btn flex small kind="ghost" testID="contact" label={t('meta.contact_support')} onPress={p.onContact} /><Btn flex small kind="quiet" label={t('meta.copy_email')} onPress={p.onCopyEmail} /></Row><T s={12} c={K.sub} center mt={4}>{E.SUPPORT.email}</T>
  </>;
}
export const LEGAL: Record<'privacy' | 'terms', { title: string; body: (string | (() => string))[] }>  = {
  privacy: { title: 'app.privacy_policy', body: ['meta.president_sim_is_made_by_modern', 'meta.your_saves_settings_and_achievements_are', 'meta.purchases_are_processed_by_apple_we', 'meta.optional_daily_reminders_are_local_notifications', 'privacy.email_updates', () => t('meta.questions_full_policy', { p1: E.SUPPORT.email, p2: E.SUPPORT.privacyUrl })] },
  terms: { title: 'app.terms_of_use', body: ['meta.president_sim_is_a_work_of', 'meta.purchases_full_game_and_scenario_packs', 'meta.do_not_reverse_engineer_or_redistribute', () => t('meta.contact_full_terms', { p1: E.SUPPORT.email, p2: E.SUPPORT.termsUrl })] },
};
export function LegalSheet({ doc, onClose, open }: { doc: 'privacy' | 'terms'; onClose: () => void; open: (u: string) => void }) { const L = LEGAL[doc]; return <Sheet testID="legal-sheet" kicker={t('meta.legal')} title={t(L.title as UiKey)} onClose={onClose}>{L.body.map((b, i) => <T key={i} s={14} mt={i ? 10 : 0}>{typeof b === 'function' ? b() : t(b as UiKey)}</T>)}<Btn small kind="ghost" label={t('meta.open_full_version_online')} onPress={() => open(doc === 'privacy' ? E.SUPPORT.privacyUrl : E.SUPPORT.termsUrl)} /></Sheet>; }

/* ================= Build 6: value prompt, scenario preview and reminder offer ================= */
const Backdrop = ({ children, testID }: { children: React.ReactNode; testID?: string }) => <View testID={testID} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(10,16,28,0.62)', justifyContent: 'center', padding: 16 }}><View style={{ backgroundColor: K.bg, borderRadius: 16, borderWidth: 1, borderColor: K.border, maxHeight: '92%', overflow: 'hidden', width: '100%', maxWidth: 520, alignSelf: 'center' }}><ScrollView contentContainerStyle={{ padding: 18 }}>{children}</ScrollView></View></View>;
const Check = ({ t }: { t: string }) => <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 8 }}><View style={{ marginTop: 2 }}><Icon name="check" size={16} color={K.gold} /></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, marginLeft: 10, flex: 1, lineHeight: 21 }}>{t}</Text></View>;
/** Soft, dismissible Full Game prompt shown at a peak moment (capped by E.nextUpgradePrompt). */
export function UpgradePrompt(p: { milestone: E.UpgradeMilestone; g: E.GameState | null; price: string | null; onUnlock: () => void; onSeeAll: () => void; onDismiss: () => void }) {
  const c = localizedPromptCopy(p.milestone, p.g);
  return <Backdrop testID="upgrade-prompt">
    <Caps c={K.gold}>{c.kicker}</Caps><T s={24} serif b mt={4}>{c.title}</T><T s={15} c={K.sub} mt={8}>{c.body}</T>
    <View style={{ marginTop: 6 }}>{localizedPromptValue().map((v) => <Check key={v} t={v} />)}</View>
    <Btn testID="upgrade-unlock" label={((p.price) ? t('meta.unlock_full_game', { p1: p.price }) : t('app.unlock_full_game'))} onPress={p.onUnlock} />
    <Btn kind="ghost" testID="upgrade-see-all" label={t('meta.see_everything_included')} onPress={p.onSeeAll} />
    <Btn kind="quiet" testID="upgrade-dismiss" label={t('app.not_now')} onPress={p.onDismiss} />
    <T s={11} c={K.faint} center mt={6}>{t('meta.one_time_purchase_no_ads_no')}</T>
  </Backdrop>;
}
/** A locked scenario explains itself before any App Store sheet appears. */
export function ScenarioPeek(p: { id: E.ScenarioPackId; prices: Record<string, string | null>; ownedAll: boolean; buy: (id: E.ScenarioPackId | 'bundle') => void; restore: () => void; onClose: () => void; links: React.ReactNode }) {
  const s = localizeScenarioPack(p.id, E.SCENARIO_PACKS[p.id]);
  return <Backdrop testID="scenario-peek">
    <Caps c={K.gold}>{t('meta.scenario_pack', { p1: s.subtitle })}</Caps><T s={24} serif b mt={4}>{s.title}</T><T s={15} c={K.sub} mt={8}>{s.blurb}</T>
    <View style={{ marginTop: 4 }}>{FEATURES[p.id].map((f) => <Check key={f} t={t(f as UiKey)} />)}</View>
    <T s={12} c={K.sub} mt={8}>{t('meta.one_time_purchase_plays_inside_your')}</T>
    <Btn testID={'peek-buy-' + p.id} label={t('meta.unlock_this_scenario', { p1: localizedPackPrice(p.prices, s.productId, E.FALLBACK_PRICES, E.priceFor) })} onPress={() => p.buy(p.id)} />
    {!p.ownedAll ? <Pressable testID="peek-bundle" accessibilityRole="button" onPress={() => p.buy('bundle')} style={{ marginTop: 10, borderWidth: 2, borderColor: K.gold, borderRadius: 12, padding: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><View style={{ flexDirection: 'row' }}><Chip tone="gold" label={t('app.best_value')} /></View><T s={16} b mt={2}>{t('app.all_three_scenarios')}</T><T s={12} c={K.sub} mt={2}>{t('meta.greenland_debt_crisis_and_pacific_flashpoint')}</T></View><T s={16} b c={K.gold}>{localizedPackPrice(p.prices, E.SCENARIO_BUNDLE_PRODUCT, E.FALLBACK_PRICES, E.priceFor)}</T></View></Pressable> : null}
    <Btn kind="ghost" small label={t('app.restore_purchases')} onPress={p.restore} /><Btn kind="quiet" testID="peek-dismiss" label={t('app.not_now')} onPress={p.onClose} />
    <T s={11} c={K.faint} center mt={6}>{t('meta.one_time_non_consumable_purchase_charged')}</T>{p.links}
  </Backdrop>;
}
/** One-time, opt-in offer for the daily reminder. iOS only asks for permission after "Turn on". */
export function ReminderOffer(p: { hour: number; onAccept: () => void; onDismiss: () => void }) {
  const h = (p.hour % 12 || 12) + (p.hour < 12 ? ' a.m.' : ' p.m.');
  return <Card bar={K.gold}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Icon name="inbox" size={18} color={K.gold} /><Caps c={K.gold}>{t('meta.daily_oval_office_briefing_2')}</Caps></View>
    <T s={15} mt={6}>{t('meta.want_a_short_reminder_at_with', { p1: h })}</T><T s={12} c={K.sub} mt={4}>{t('meta.one_local_notification_a_day_change')}</T>
    <Row><Btn flex small testID="reminder-accept" label={t('meta.turn_on_reminder')} onPress={p.onAccept} /><Btn flex small kind="quiet" testID="reminder-dismiss" label={t('app.not_now')} onPress={p.onDismiss} /></Row></Card>;
}
