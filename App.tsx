import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView, View, Text, Pressable, ScrollView, AppState, useWindowDimensions, Dimensions, TextInput, Linking, Platform, Share, Animated } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import Svg, { Circle, Path, Text as SvgText, Rect, G } from 'react-native-svg';
import * as E from './src/engine';
import type { GameState, Difficulty, PartyId } from './src/engine';
import { loadContent } from './src/content/loader';
import { asyncStorageAdapter } from './src/ui/storage';
import { ElectoralMap, type MapColorMode } from './src/ui/ElectoralMap';
import { getPurchaseAdapter } from './src/ui/purchases';
import * as FX from './src/ui/feedback';
import { Icon, type IconName } from './src/ui/Icon';
import { getCloud } from './src/ui/cloud';
import { K, applyTheme, SERIF, cap, pct, T, Caps, Card, Btn, Pills, Choice, Chip, Bar, Progress, Section, KpiBox, Toast, Banner, Row } from './src/ui/kit';
import { type Ctx, type SheetSpec, metricTone, BudgetPanel, CongressPanel, OrdersPanel, SituationPanel, CabinetPanel, BillSheet, OrderSheet, CountrySheet, NegotiateSheet, ShutdownBanner } from './src/ui/screens/government';
import { TransitionSheet } from './src/ui/screens/election';
import { ActiveScenariosDesk, ScenarioOverlay, ScenarioReportOverlay, WorldIntelPanel } from './src/ui/screens/scenarios';
import { authenticateGameCenterForAchievement, isGameCenterSignedIn, openGameCenterDashboard, setGameCenterAccessPoint, syncGameCenter } from './src/ui/gameCenter';
import * as OB from './src/ui/onboarding';
import { ApprovalPanel, OpsSheet, MetricSheet, ScenarioStore, ScenarioBanner, ScenarioSheet, SettingsPanel, LegalSheet, UpgradePrompt, ScenarioPeek, ReminderOffer } from './src/ui/screens/meta';
import { requestReview, enableDailyReminder, disableDailyReminder, nativeAvailable, notificationPermission, rescheduleDailyReminder, scheduleDailyReminder, openSystemSettings } from './src/ui/native';
import * as GR from './src/ui/growth';
import { asyncStorageAdapter as growthStore } from './src/ui/storage';

const PRIVACY_URL = 'https://modernlife.studio/president-sim-privacy-policy/'; const TERMS_URL = 'https://modernlife.studio/terms/'; const EULA_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const DISCLAIMER = 'A work of fiction. All characters, politicians and events in this game are fictional or simplified for gameplay. Not affiliated with or endorsed by the United States Government, any political party, candidate or official. Not political, legal or financial advice.';
const ACCENTS: Record<E.SealAccent, string> = { navy: '#1E3A6E', crimson: '#8E1F2F', gold: '#8A6A1F', emerald: '#1F6B4A' };
const PARTY_COLOR: Record<string, string> = { D: '#3D7BE0', R: '#E0483D', I: '#9B7BE8', T: '#9B7BE8', C: '#9B7BE8' };
const PARTY_LABEL: Record<string, string> = { D: 'Democratic', R: 'Republican', I: 'Independent', T: 'Third-party', C: 'Custom' };
const STAT_NAME: Record<string, string> = { approval: 'Approval', capital: 'Capital', funds: 'Funds', gdpGrowth: 'Growth', inflation: 'Inflation', unemployment: 'Jobless', deficitBn: 'Deficit', consumerConf: 'Consumers', businessConf: 'Business', stockIndex: 'Stocks', energyPrice: 'Energy', stability: 'Stability', cyber: 'Cyber', intel: 'Intel', partyUnity: 'Unity', integrity: 'Integrity', scandal: 'Scandal', media: 'Media', congressRel: 'Congress', housingAfford: 'Housing', manufacturing: 'Industry' };
const BAD_UP = new Set(['inflation', 'unemployment', 'deficitBn', 'energyPrice', 'scandal']);
const FOREIGN_NAME: Record<string, string> = { uk: 'UK', eu: 'EU', skorea: 'South Korea', mideast: 'Middle East', latam: 'Latin America' };
function effectChips(effects: unknown): [string, boolean][] { const out: [string, boolean][] = []; for (const e of (Array.isArray(effects) ? effects : []) as { s?: string; rel?: string; faction?: string; v: number }[]) { if (!e || typeof e.v !== 'number' || e.v === 0) continue; const name = e.s ? STAT_NAME[e.s] ?? e.s : e.rel ? FOREIGN_NAME[e.rel] ?? cap(e.rel) : e.faction ? cap(e.faction) : ''; if (!name) continue; const good = e.s && BAD_UP.has(e.s) ? e.v < 0 : e.v > 0; out.push([name + ' ' + (e.v > 0 ? '+' : '') + (Math.abs(e.v) >= 1 ? Math.round(e.v) : e.v), good]); } return out.slice(0, 4); }
type Tab = 'desk' | 'gov' | 'america' | 'approval' | 'more';
const TABS: { id: Tab; label: string; icon: IconName }[] = [{ id: 'desk', label: 'Desk', icon: 'inbox' }, { id: 'gov', label: 'Government', icon: 'building' }, { id: 'america', label: 'America', icon: 'map' }, { id: 'approval', label: 'Approval', icon: 'star' }, { id: 'more', label: 'More', icon: 'grid' }];
type GovSeg = 'Budget' | 'Congress' | 'Orders' | 'Situation Room' | 'Cabinet';
const GOV_SEGS: GovSeg[] = ['Budget', 'Congress', 'Orders', 'Situation Room', 'Cabinet'];
type Overlay = null | { kind: 'event'; id: string } | { kind: 'result'; r: E.DecisionReport } | { kind: 'scx'; id: string } | { kind: 'scxReport'; r: E.ScenarioDecisionReport } | { kind: 'election'; n: E.ElectionNight } | { kind: 'briefing' } | { kind: 'paywall' };
/** Build 5: exactly four KPI boxes per screen width (no half-cut box at the edge on any iPhone); swipe for the rest. */
/** Build 7: iPad and wide windows get a centered phone-width column, matching the 560 pt cap used by the KPI strip and map. */
const COLUMN_MAX = 560;
const KPI_W = () => Math.floor((Math.min(Dimensions.get('window').width, 560) - 28 - 18) / 4);
const TOP_KPIS: E.MetricKey[] = ['approval', 'economy', 'partyUnity', 'congressSupport', 'gdpGrowth', 'jobs', 'inflation', 'deficit', 'debt', 'interestRate', 'cyber', 'stability', 'intel'];
const SHORT: Partial<Record<E.MetricKey, string>> = { partyUnity: 'Unity', congressSupport: 'Congress', gdpGrowth: 'Growth', interestRate: 'Rate', jobs: 'Jobless' };
/** Defaults to false: only the CI input scenario_preview=true (TestFlight) unlocks the packs without purchase. */
const SCENARIO_PREVIEW = E.scenarioPreviewFrom(process.env.EXPO_PUBLIC_SCENARIO_PREVIEW);
const APP_VERSION = '1.0.0';
/** App Store page added to shared legacy cards so a share leads straight to the App Store. */
const APP_STORE_LINK = 'https://apps.apple.com/app/id6846552727';
const RATE_KEY = 'potus-rate-store';
const STATE_LIST = E.STATES.filter((s) => s.code !== 'DC').sort((a, b) => a.name.localeCompare(b.name));

export function Seal(p: { profile: E.PresidentProfile; size: number }) {
  const { profile: pr, size } = p; const ac = ACCENTS[pr.accent]; const ini = (pr.firstName[0] ?? '') + (pr.lastName[0] ?? '');
  return <Svg width={size} height={size} viewBox="0 0 100 100"><Circle cx={50} cy={50} r={48} fill={ac} stroke={'#9A7B2C'} strokeWidth={3} /><Circle cx={50} cy={50} r={40} fill="none" stroke={'#9A7B2C'} strokeWidth={1} strokeDasharray="2 3" />
    {pr.seal === 'star' ? <Path d="M50 20l8 18 20 2-15 13 5 20-18-11-18 11 5-20-15-13 20-2z" fill={'#9A7B2C'} /> : null}
    {pr.seal === 'eagle' ? <G><Path d="M18 46c10-2 20 2 26 10l6-8 6 8c6-8 16-12 26-10-6 4-10 10-12 16-6-2-12 0-14 6h-12c-2-6-8-8-14-6-2-6-6-12-12-16z" fill={'#9A7B2C'} /><Circle cx={50} cy={42} r={5} fill={'#9A7B2C'} /></G> : null}
    {pr.seal !== 'star' ? <SvgText x={50} y={pr.seal === 'eagle' ? 86 : 62} fontSize={pr.seal === 'eagle' ? 16 : 34} fontWeight="700" fill="#F6E7BF" textAnchor="middle" fontFamily="Georgia, serif">{ini}</SvgText> : null}</Svg>;
}
/** Original daylight Capitol-at-dawn illustration for the title hook (no night-sky dashboard). */
function CapitolArt({ w }: { w: number }) {
  const h = w * 0.56; return <Svg width={w} height={h} viewBox="0 0 400 224">
    <Rect x={0} y={0} width={400} height={224} fill={K.mode === 'oval' ? '#1B2836' : '#EFE7D6'} /><Circle cx={318} cy={62} r={30} fill={K.mode === 'oval' ? '#C9A24A' : '#F2D9A0'} opacity={0.9} />
    {[0, 1, 2, 3, 4, 5, 6].map((i) => <Rect key={i} x={0} y={168 + i * 8} width={400} height={4} fill={i % 2 ? K.paper : '#B8292F'} opacity={0.12} />)}
    <Rect x={96} y={120} width={208} height={64} fill={K.mode === 'oval' ? '#D8D2C4' : '#FFFFFF'} stroke="#162A45" strokeWidth={2} />
    <Path d="M150 120 Q200 52 250 120 Z" fill={K.mode === 'oval' ? '#D8D2C4' : '#FFFFFF'} stroke="#162A45" strokeWidth={2} /><Rect x={194} y={46} width={12} height={22} fill="#162A45" /><Circle cx={200} cy={42} r={5} fill="#9A7B2C" />
    {[112, 136, 160, 184, 208, 232, 256, 280].map((x) => <Rect key={x} x={x} y={130} width={8} height={50} fill="#162A45" opacity={0.85} />)}
    <Rect x={80} y={182} width={240} height={8} fill="#162A45" /><Rect x={64} y={190} width={272} height={6} fill="#9A7B2C" />
    <Rect x={40} y={96} width={3} height={94} fill="#162A45" /><Path d="M43 98h46v26H43z" fill="#B8292F" /><Path d="M43 98h18v12H43z" fill="#162A45" />
  </Svg>;
}
/** 2-second first-launch hook: the seal stamps down onto the brief. */
function HeroHook({ w, reduce }: { w: number; reduce: boolean }) {
  const a = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (!reduce) Animated.spring(a, { toValue: 1, friction: 6, tension: 60, useNativeDriver: Platform.OS !== 'web' }).start(); }, [a, reduce]);
  return <View><CapitolArt w={w} /><Animated.View style={{ position: 'absolute', left: 14, top: 14, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }, { rotate: '-8deg' }], opacity: a }}><View style={{ borderWidth: 3, borderColor: '#B8292F', paddingHorizontal: 10, paddingVertical: 4, backgroundColor: K.paper }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#B8292F', fontWeight: '900', letterSpacing: 2, fontSize: 13 }}>{'TOP SECRET \u00b7 EYES ONLY'}</Text></View></Animated.View></View>;
}
function Links({ open }: { open: (u: string) => void }) { return (<View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>{([['Privacy Policy', PRIVACY_URL], ['Terms of Use', TERMS_URL], ['Apple EULA', EULA_URL]] as const).map(([l, u]) => <Pressable key={l} accessibilityRole="link" onPress={() => open(u)} style={{ padding: 10, minHeight: 44, justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 13, textDecorationLine: 'underline' }}>{l}</Text></Pressable>)}</View>); }

export default function App() {
  const { width } = useWindowDimensions(); const W = Math.min(width, 560);
  const [g, setG] = useState<GameState | null>(null); const [, setTick] = useState(0); const bump = () => setTick((x) => x + 1);
  const [screen, setScreen] = useState<'title' | 'setup'>('title'); const [tab, setTab] = useState<Tab>('desk'); const [seg, setSeg] = useState<GovSeg>('Budget'); const [overlay, setOverlay] = useState<Overlay>(null);
  const [msg, setMsg] = useState(''); const [sel, setSel] = useState<string | undefined>(); const [filter, setFilter] = useState<'All' | 'Urgent' | 'Memos'>('All'); const [mapMode, setMapMode] = useState<MapColorMode>('poll');
  const [profile, setProfile] = useState<E.PresidentProfile>(E.defaultProfile()); const [party, setParty] = useState<PartyId>('D'); const [home, setHome] = useState('PA'); const [diff, setDiff] = useState<Difficulty>('accessible'); const [stateOpen, setStateOpen] = useState(false); const [moreWays, setMoreWays] = useState(false);
  const [slots, setSlots] = useState<(E.SlotMeta | null)[]>([]); const [ent, setEnt] = useState<E.Entitlements>(E.FREE_ENTITLEMENTS); const [price, setPrice] = useState<string | null>(null); const [cloudMsg, setCloudMsg] = useState('Not synced yet'); const [banner, setBanner] = useState(''); const [showAllAch, setShowAllAch] = useState(false); const [showAllBills, setShowAllBills] = useState(false);
  const [sheet, setSheet] = useState<SheetSpec | null>(null); const [morePage, setMorePage] = useState<null | 'scenarios' | 'settings' | 'world'>(null); const [scenarioPick, setScenarioPick] = useState<E.ScenarioPackId | null>(null);
  const [settings, setSettings] = useState<E.AppSettings>(E.DEFAULT_SETTINGS); const [prices, setPrices] = useState<Record<string, string | null>>({});
  const [promptState, setPromptState] = useState<E.UpgradePromptState>(E.EMPTY_PROMPT_STATE); const [upgrade, setUpgrade] = useState<E.UpgradeMilestone | null>(null); const [pwReason, setPwReason] = useState<string | null>(null); const [peek, setPeek] = useState<E.ScenarioPackId | null>(null);
  const [growth, setGrowth] = useState<GR.GrowthState | null>(null); const growthRef = useRef<GR.GrowthState | null>(null);
  const [growthReady, setGrowthReady] = useState(false); const [slotsReady, setSlotsReady] = useState(false); const [offerOpen, setOfferOpen] = useState(false); const [notifDenied, setNotifDenied] = useState(false);
  const [guide, setGuide] = useState<OB.GuideState>(OB.defaultGuide()); const guideRef = useRef<OB.GuideState>(OB.defaultGuide()); const [guideReady, setGuideReady] = useState(false); const guideStartedSent = useRef(false);
  const [customizeOpen, setCustomizeOpen] = useState(false); const [moreScenariosOpen, setMoreScenariosOpen] = useState(false);
  const updateGuide = (fn: (x: OB.GuideState) => OB.GuideState) => { const n = fn(guideRef.current); if (n === guideRef.current) return; guideRef.current = n; setGuide(n); OB.saveGuide(asyncStorageAdapter, n); };
  const pendingLink = useRef<string | null>(null); const linkArrived = useRef(false); const offerCounted = useRef(false);
  const updateGrowth = (fn: (x: GR.GrowthState) => GR.GrowthState) => { const cur = growthRef.current; if (!cur) return; const n = fn(cur); if (n === cur) return; growthRef.current = n; setGrowth(n); GR.saveGrowth(growthStore, n); };
  const trackGrowth = (name: GR.AnalyticsEventName, props?: GR.AnalyticsProps) => updateGrowth((x) => GR.track(x, name, Date.now(), props));
  const promptRef = useRef<E.UpgradePromptState>(E.EMPTY_PROMPT_STATE); promptRef.current = promptState; const session = useRef({ shown: false, paywall: false, loaded: false });
  const setPS = (n: E.UpgradePromptState) => { promptRef.current = n; setPromptState(n); E.savePromptState(asyncStorageAdapter, n); };
  /** Every paywall entry point: a locked tap always shows what it unlocks (and counts toward the gentle 3-tap prompt). */
  const openPaywall = (locked = false, reason: string | null = null) => { trackGrowth('paywall_view', { placement: locked ? 'locked_tap' : 'paywall' }); trackGrowth('paywall_seen'); setPwReason(reason); session.current.paywall = true; if (locked) setPS(E.recordLockedTap(promptRef.current, ent.fullUnlock)); setUpgrade(null); setOverlay({ kind: 'paywall' }); };
  applyTheme(settings.themeMode === 'oval'); FX.setEnabled(settings.haptics);
  const updateSettings = async (p: Partial<E.AppSettings>) => { const n = E.sanitizeSettings({ ...settings, ...p }); setSettings(n); E.saveSettings(asyncStorageAdapter, n);
    if (p.notificationsEnabled !== undefined || p.reminderHour !== undefined) { if (n.notificationsEnabled) { const rt = E.reminderText(gRef.current); const perm = await notificationPermission(); const action = GR.settingsEnableAction(perm);
        if (action === 'open_settings') { setNotifDenied(true); toast('Notifications are off for President Sim in iOS Settings.'); const m = { ...n, notificationsEnabled: false }; setSettings(m); E.saveSettings(asyncStorageAdapter, m); return; }
        const onlyHour = p.notificationsEnabled === undefined && settings.notificationsEnabled;
        const r = onlyHour || action === 'schedule' ? ((await scheduleDailyReminder(n.reminderHour, rt.title, rt.body)) ? 'scheduled' : 'unavailable') : await enableDailyReminder(n.reminderHour, rt.title, rt.body);
        if (!onlyHour && action === 'ask_system' && (r === 'scheduled' || r === 'denied')) updateGrowth((x) => GR.recordNotificationPermission(x, r === 'scheduled', Date.now(), 'settings'));
        if (r === 'scheduled') { setNotifDenied(false); updateGrowth((x) => GR.setRemindersEnabled(x, true)); }
        if (r === 'denied') { toast('Notifications are off for President Sim in iOS Settings.'); const m = { ...n, notificationsEnabled: false }; setSettings(m); E.saveSettings(asyncStorageAdapter, m); } else toast(r === 'scheduled' ? 'Daily briefing reminder set for ' + ((n.reminderHour % 12) || 12) + (n.reminderHour < 12 ? ' a.m.' : ' p.m.') + '.' : 'Reminders work in the iOS app.'); } else { disableDailyReminder(); updateGrowth((x) => GR.setRemindersEnabled(x, false)); } } };
  const doBuyPack = async (id: E.ScenarioPackId | 'bundle') => { const r = await E.buyScenarioPack(store, asyncStorageAdapter, id); if (r.result === 'purchased') trackGrowth('purchase', { product: id === 'bundle' ? 'scenario_bundle' : 'scenario_' + id }); setEnt(r.ent); if (r.result === 'purchased') setPeek(null); toast(r.result === 'purchased' ? 'Scenario unlocked. Enjoy!' : r.result === 'unavailable' ? 'The App Store is not available right now.' : r.result === 'cancelled' ? 'Purchase canceled.' : 'Purchase could not be completed.'); if (r.result === 'purchased') FX.success(); };
  const shareElection = async (n: E.ElectionNight) => { const s = gRef.current; if (!s) return; trackGrowth('share_tap', { placement: 'election' }); try { await Share.share({ message: GR.withShareLink(GR.electionShareText(n, E.profileOf(s).lastName), 'election') }); } catch { toast('Sharing is not available here.'); } };
  const doShare = async () => { const s = gRef.current; if (!s) return; const card = E.legacyShareCard(s); trackGrowth('share_tap', { placement: 'legacy' }); try { await Share.share({ message: GR.withShareLink(card.text + '\n' + APP_STORE_LINK, 'legacy'), title: card.title }); } catch { toast('Sharing is not available here.'); } };
  const doRate = () => openLink('https://apps.apple.com/app/id' + (E.SUPPORT.appStoreId || '6846552727') + '?action=write-review');
  /** Positive peaks only queue the milestone; the guarded effect below decides whether Apple's native prompt may be requested. */
  const maybeRate = async () => { const s = gRef.current; if (s && GR.reviewMilestoneReached(s)) updateGrowth((x) => GR.markReviewMilestone(x)); };
  const doContact = () => { Linking.openURL('mailto:' + E.SUPPORT.email + '?subject=' + encodeURIComponent('President Sim support (1.0.0)')).catch(() => toast('Email us at ' + E.SUPPORT.email)); };
  const doCopy = async () => { try { const nav = (globalThis as { navigator?: { clipboard?: { writeText(t: string): Promise<void> } } }).navigator; if (nav?.clipboard) { await nav.clipboard.writeText(E.SUPPORT.email); toast('Copied ' + E.SUPPORT.email); } else { await Share.share({ message: E.SUPPORT.email }); } } catch { toast(E.SUPPORT.email); } };
  const settingsPanel = (inGame: boolean) => <><Section title="Settings" mt={4} /><SettingsPanel s={settings} set={updateSettings} diff={inGame && gRef.current ? E.DIFFICULTY_LABEL[gRef.current.settings.difficulty] : undefined} preview={SCENARIO_PREVIEW} notifDeniedNote={notifDenied ? 'Notifications are off for President Sim. To allow them, open iOS Settings, tap Notifications, and turn on Allow Notifications.' : null} onOpenSystemSettings={() => { openSystemSettings(); }} notifNote={nativeAvailable() ? 'One local reminder a day at your chosen time. iOS asks permission only when you turn this on.' : 'Available in the iOS app'} onRestore={doRestore} onReset={() => { E.deleteSlot(asyncStorageAdapter, 'autosave'); setG(null); setScreen('title'); toast('Autosave cleared.'); }} onRate={doRate} onShare={inGame ? doShare : undefined} onLegal={(d) => setSheet({ kind: 'legal', doc: d })} onContact={doContact} onCopyEmail={doCopy} onGameCenter={async () => { const ok = await openGameCenterDashboard('default'); if (!ok) toast('Sign in to Game Center in iOS Settings to view achievements and leaderboards.'); }} /></>;

  useEffect(() => { (async () => {
    try {
      const [gs, rateRaw, promptRaw, settingsRaw, slotMetas] = await Promise.all([GR.loadGrowth(growthStore), asyncStorageAdapter.getItem(RATE_KEY), asyncStorageAdapter.getItem('potus-upgrade-prompt').catch(() => null), asyncStorageAdapter.getItem('potus-app-settings').catch(() => null), E.listSlots(asyncStorageAdapter)]);
      let asked = false; try { asked = !!rateRaw && ((JSON.parse(rateRaw) as E.RateStore).promptedVersions ?? []).length > 0; } catch { asked = false; }
      let dismissed = false; try { dismissed = !!promptRaw && (JSON.parse(promptRaw) as { reminderOffer?: string }).reminderOffer === 'dismissed'; } catch { dismissed = false; }
      const existing = slotMetas.some((m) => !!m) || !!settingsRaw || !!promptRaw || !!rateRaw;
      const g0 = GR.startSession(gs, Date.now(), { existingUser: existing, previouslyAskedForReview: asked, previousReminderDismissed: dismissed });
      growthRef.current = g0; setGrowth(g0); GR.saveGrowth(growthStore, g0);
      const perm = await notificationPermission(); if (perm !== 'undetermined') updateGrowth((x) => GR.setPermission(x, perm));
    } catch { if (!growthRef.current) { const g0 = GR.startSession(null, Date.now(), { existingUser: false }); growthRef.current = g0; setGrowth(g0); } }
    setGrowthReady(true);
  })(); }, []);
  useEffect(() => { OB.loadGuide(asyncStorageAdapter).then((x) => { guideRef.current = x; setGuide(x); }).catch(() => undefined).then(() => setGuideReady(true)); }, []);
  const store = useMemo(() => getPurchaseAdapter(), []); const cloud = useMemo(() => getCloud(), []);
  useEffect(() => { E.loadPromptState(asyncStorageAdapter).then((s) => { session.current.loaded = true; promptRef.current = s; setPromptState(s); });
    E.loadSettings(asyncStorageAdapter).then(setSettings); store.prices?.(E.ALL_PRODUCT_IDS).then(setPrices).catch(() => {}); if (isGameCenterSignedIn()) setGameCenterAccessPoint(true); }, [store]);
  useEffect(() => { setGameCenterAccessPoint(screen === 'title' && !overlay && !sheet); }, [screen, overlay, sheet]);
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const scrollRef = useRef<ScrollView>(null); const gRef = useRef<GameState | null>(null); gRef.current = g;
  const toast = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };
  const syncNow = useCallback(async (manual = false) => { setCloudMsg('Syncing\u2026'); const r = await E.syncAll(asyncStorageAdapter, cloud); const t = new Date(r.at).toLocaleTimeString(); const m = r.status === 'synced' ? 'Synced at ' + t + (r.pulled.length ? ' \u00b7 ' + r.pulled.length + ' save(s) downloaded' : '') + (r.skipped.length ? ' \u00b7 ' + r.skipped.length + ' kept on this device only' : '') : r.status === 'unavailable' ? 'iCloud is not available. Sign in to iCloud in Settings; your saves stay safe on this device.' : 'Sync paused. Your saves stay safe on this device.'; setCloudMsg(m); if (r.status === 'synced') { E.loadEntitlements(asyncStorageAdapter).then(setEnt); E.listSlots(asyncStorageAdapter).then(setSlots); } if (manual) toast(m); }, [cloud]);
  useEffect(() => { syncNow(false); E.loadEntitlements(asyncStorageAdapter).then(setEnt); store.priceLabel().then(setPrice).catch(() => setPrice(null)); }, [store, syncNow]);
  useEffect(() => { E.listSlots(asyncStorageAdapter).then((x) => { setSlots(x); setSlotsReady(true); }).catch(() => setSlotsReady(true)); }, [g, tab]);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [tab, seg, overlay]);
  useEffect(() => { const sub = AppState.addEventListener('change', (st) => { if (st !== 'active' && gRef.current) { E.saveSlot(asyncStorageAdapter, 'autosave', gRef.current); if (settingsRef.current.notificationsEnabled) { const rt = E.reminderText(gRef.current); rescheduleDailyReminder(settingsRef.current.reminderHour, rt.title, rt.body); } }
    if (st === 'active') updateGrowth((x) => GR.resumeSession(x, Date.now())); else updateGrowth((x) => GR.touch(x, Date.now()));
    syncNow(false); }); return () => sub.remove(); }, [syncNow]);

  // ---------- Growth standard: timed reminder offer, guarded review prompt, deep links ----------
  const growthCtx = () => {
    const cur = growthRef.current; const s = gRef.current;
    const purchasingNow = overlayRef.current?.kind === 'paywall' || !!peekRef.current;
    const onboarding = !s;
    const offerDue = !!cur && GR.shouldOfferNotifications(cur, { now: Date.now(), onboarding, busy: !!overlayRef.current || !!sheetRef.current || !!banner, purchasing: purchasingNow, onDesk: tabRef.current === 'desk' });
    return { cur, s, purchasingNow, onboarding, offerDue };
  };
  const overlayRef = useRef(overlay); overlayRef.current = overlay;
  const sheetRef = useRef(sheet); sheetRef.current = sheet;
  const peekRef = useRef(peek); peekRef.current = peek;
  const tabRef = useRef(tab); tabRef.current = tab;

  // Milestones: reminders after the first completed month; reviews after a first term, an election win or a positive peak.
  useEffect(() => {
    if (!growthReady || !g) return;
    if (GR.notificationMilestoneReached(g)) updateGrowth((x) => GR.markNotificationMilestone(x));
    if (GR.reviewMilestoneReached(g)) updateGrowth((x) => GR.markReviewMilestone(x));
  }, [growthReady, g, g?.turn, g?.monthsAsPresident, g?.gameOver, overlay]);

  // Offer card: shown on the desk, from the 2nd session, after the first completed month. Never at launch or during setup.
  useEffect(() => {
    if (!growthReady || offerOpen || settings.notificationsEnabled) return;
    const t = setTimeout(() => {
      const { cur, offerDue } = growthCtx();
      if (!cur || !offerDue || offerCounted.current) return;
      offerCounted.current = true; setOfferOpen(true);
      updateGrowth((x) => GR.recordNotificationOffer(x, Date.now()));
    }, 1200);
    return () => clearTimeout(t);
  }, [growthReady, growth, g, tab, overlay, sheet, offerOpen, settings.notificationsEnabled]);
  useEffect(() => { offerCounted.current = false; }, [growth?.sessions]);

  const acceptReminderOffer = async () => {
    setOfferOpen(false);
    const rt = E.reminderText(gRef.current);
    const r = await enableDailyReminder(settings.reminderHour, rt.title, rt.body);
    if (r === 'scheduled' || r === 'denied') updateGrowth((x) => GR.recordNotificationPermission(x, r === 'scheduled', Date.now(), 'card'));
    if (r === 'scheduled') { const m = { ...settingsRef.current, notificationsEnabled: true }; setSettings(m); E.saveSettings(asyncStorageAdapter, m); setNotifDenied(false); toast('Daily briefing reminder set for ' + ((m.reminderHour % 12) || 12) + (m.reminderHour < 12 ? ' a.m.' : ' p.m.') + '.'); }
    else if (r === 'denied') { setNotifDenied(true); toast('Notifications are off for President Sim in iOS Settings.'); }
    else toast('Reminders work in the iOS app.');
  };
  const dismissReminderOffer = () => { setOfferOpen(false); updateGrowth((x) => GR.declineNotificationOffer(x, Date.now())); toast('No problem. You can turn it on anytime in Settings.'); };

  // Native review prompt (Apple decides whether it appears). Never before the 3rd session, during setup, a purchase, a crisis or an open modal.
  useEffect(() => {
    if (!growthReady || !g) return;
    const t = setTimeout(() => {
      const { cur, s, purchasingNow, onboarding, offerDue } = growthCtx();
      if (!cur || !s || offerOpen) return;
      if (!GR.canRequestReview(cur, { now: Date.now(), onboarding, purchasing: purchasingNow || !!upgrade, busy: !!overlayRef.current || !!sheetRef.current || !!upgrade, crisis: GR.reviewCrisisBlock(s), notificationOfferDue: offerDue })) return;
      updateGrowth((x) => GR.recordReviewRequest(x, Date.now()));
      setTimeout(() => { requestReview().catch(() => undefined); }, 600);
    }, 1800);
    return () => clearTimeout(t);
  }, [growthReady, growth, g, g?.turn, tab, overlay, sheet, upgrade, peek, offerOpen]);

  // Incoming links, cold start and warm, applied only after saved slots are known. A link never starts, replaces or overwrites a game.
  const applyLink = async (url: string) => {
    const r = GR.parseDeepLink(url);
    updateGrowth((x) => GR.track(x, 'deep_link_open', Date.now(), { route: GR.routeName(r) }));
    if (r.route === 'home') return;
    const closeAll = () => { setOverlay(null); setSheet(null); setPeek(null); setUpgrade(null); setMorePage(null); };
    if (r.route === 'setup') { closeAll(); if (!gRef.current) { trackGrowth('setup_started'); setScreen('setup'); } else { setTab('desk'); } return; }
    let s = gRef.current;
    if (!s) {
      try { s = await E.loadSlot(asyncStorageAdapter, 'autosave'); } catch { s = null; }
      if (s) { setG(s); gRef.current = s; }
    }
    if (r.route === 'unlock') { closeAll(); if (!s) setScreen('title'); openPaywall(); return; }
    if (!s) { closeAll(); setScreen('setup'); return; } // no saved game: open setup, never start a game automatically
    closeAll();
    switch (r.route) {
      case 'play': case 'desk': setTab('desk'); break;
      case 'congress': case 'budget': case 'orders': case 'cabinet': setTab('gov'); setSeg(r.route === 'congress' ? 'Congress' : r.route === 'budget' ? 'Budget' : r.route === 'orders' ? 'Orders' : 'Cabinet'); break;
      case 'situation-room': setTab('gov'); setSeg('Situation Room'); break;
      case 'america': setTab('america'); break;
      case 'approval': setTab('approval'); break;
      case 'world': setTab('more'); setMorePage('world'); break;
      case 'scenarios': setTab('more'); setMorePage('scenarios'); break; // opens the list only; never starts a scenario or buys a pack
      case 'achievements': setTab('more'); openGameCenterDashboard('achievements').then((ok) => { if (!ok) toast('Sign in to Game Center in iOS Settings to view achievements.'); }).catch(() => undefined); break;
      default: break;
    }
  };
  const queueLink = (url: string | null) => { if (!url) return; linkArrived.current = true; pendingLink.current = url; };
  useEffect(() => {
    Linking.getInitialURL().then((u) => { if (u && !linkArrived.current) queueLink(u); }).catch(() => undefined);
    const sub = Linking.addEventListener('url', (e) => queueLink(e.url));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!growthReady || !slotsReady || pendingLink.current === null) return;
    const u = pendingLink.current; pendingLink.current = null; applyLink(u).catch(() => undefined);
  }, [growthReady, slotsReady, growth]);

  const guideShown = guideReady && growthReady && OB.guideVisible(guide, g) && tab === 'desk' && !overlay && !sheet && !upgrade && !peek;
  // First-month guide: record that it was shown, once.
  useEffect(() => {
    if (!guideShown || guideStartedSent.current) return;
    guideStartedSent.current = true;
    updateGuide(OB.startGuide);
    trackGrowth('guide_started');
  }, [guideShown]);

  const openLink = (u: string) => { Linking.openURL(u).catch(() => toast('Could not open the link. Visit ' + u)); };
  const lazyGameCenterAfterAchievement = () => { (async () => {
    if (isGameCenterSignedIn()) return;
    let tried = false; try { tried = (await asyncStorageAdapter.getItem(OB.GAME_CENTER_TRIED_KEY)) === '1'; } catch { tried = false; }
    if (!OB.shouldAuthenticateGameCenter('achievement', tried)) return;
    try { await asyncStorageAdapter.setItem(OB.GAME_CENTER_TRIED_KEY, '1'); } catch { /* ignore */ }
    const ok = await authenticateGameCenterForAchievement();
    const cur = gRef.current; if (ok && cur) { syncGameCenter(cur).catch(() => undefined); }
  })().catch(() => undefined); };
  const flushAchievements = () => { const s = gRef.current; if (!s?.newAchievements?.length) return; const ids = s.newAchievements.splice(0); lazyGameCenterAfterAchievement(); const titles = ids.map((id) => E.ACHIEVEMENTS.find((a) => a.id === id)?.title).filter(Boolean); setBanner('Achievement unlocked: ' + titles.join(', ')); FX.success(); setTimeout(() => setBanner(''), 2500); E.recordLifetime(asyncStorageAdapter, ids); };
  const doBuy = async () => { const r = await E.buyFullGame(store, asyncStorageAdapter); if (r.result === 'purchased') trackGrowth('purchase', { product: 'full_unlock' }); setEnt(r.ent); if (gRef.current) E.applyEntitlements(gRef.current, r.ent); toast(r.result === 'purchased' ? 'Full Game unlocked. Thank you!' : r.result === 'unavailable' ? 'The App Store is not available right now. Your game is safe; try again later.' : r.result === 'cancelled' ? 'Purchase canceled.' : 'Purchase could not be completed.'); if (r.ent.fullUnlock) { setOverlay(null); setUpgrade(null); syncNow(false); } };
  const doRestore = async () => { const r = await E.restorePurchases(store, asyncStorageAdapter); setEnt(r.ent); if (gRef.current) E.applyEntitlements(gRef.current, r.ent); toast(r.result === 'restored' ? 'Purchase restored.' : r.result === 'unavailable' ? 'The App Store is not available right now.' : r.result === 'nothing-to-restore' ? 'No previous purchase found for this Apple ID.' : 'Restore failed.'); };
  const exportSave = async () => { if (!g) return; try { const uri = (FileSystem.documentDirectory ?? '') + 'president-save-' + g.year + '.json'; await FileSystem.writeAsStringAsync(uri, E.serialize(g)); if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json' }); else toast('Saved to ' + uri); } catch { toast('Export failed'); } };
  const importSave = async () => { try { const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true }); if (r.canceled || !r.assets?.length) return; setG(E.deserialize(await FileSystem.readAsStringAsync(r.assets[0].uri))); setTab('desk'); toast('Save imported'); } catch (e) { toast('Import failed: ' + ((e as Error)?.message ?? '')); } };
  const advance = () => { const s = gRef.current; if (!s) return; if (s.gameOver) { setTab('desk'); return; } E.applyEntitlements(s, ent); if (E.freeLimitReached(s)) { openPaywall(); return; } const rep = E.nextMonth(s); if (s.office === 'president' && s.monthsAsPresident >= 1) trackGrowth('month_1_completed'); if (s.office === 'president' && s.monthsAsPresident >= 3) trackGrowth('month_3_completed'); flushAchievements(); syncGameCenter(s).catch(() => undefined); E.saveSlot(asyncStorageAdapter, 'autosave', s); if (rep.election) { setOverlay({ kind: 'election', n: rep.election }); FX.success(); } else if (E.transitionDue(s) && !E.ensureTransition(s)?.seen) { setTab('desk'); setSheet({ kind: 'transition' }); } else { setTab('desk'); const top = rep.deltas.find((d) => d.key === 'approval'); toast(E.hud(s).dateLabel + (top ? ' \u00b7 Approval ' + (top.delta > 0 ? '+' : '') + top.delta : '') + (s.inbox.length ? ' \u00b7 ' + s.inbox.length + ' on your desk' : '')); } bump(); };
  const startPresidency = (useDefaults = false) => { if (useDefaults) { setProfile(E.defaultProfile()); setParty('D'); setHome('PA'); setDiff('accessible'); setScenarioPick(null); } if (!useDefaults && E.isDifficultyLocked(ent, diff)) { openPaywall(true, 'Hardcore (Crisis Mode) is part of the Full Game.'); return; } const s = useDefaults ? E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'PA', difficulty: 'accessible', seed: Math.floor(Math.random() * 1e9), fullGameUnlocked: ent.fullUnlock }) : E.inaugurate({ profile, party, homeState: home, difficulty: diff, seed: Math.floor(Math.random() * 1e9), fullGameUnlocked: ent.fullUnlock }); if (!useDefaults && scenarioPick && E.isPackUnlocked(ent, scenarioPick, { preview: SCENARIO_PREVIEW })) E.startScenarioPack(s, scenarioPick); trackGrowth('oath_taken'); setG(s); setTab('desk'); setOverlay(null); FX.success(); updateGrowth((x) => GR.markOnboardingComplete(x, Date.now())); syncGameCenter(s).catch(() => undefined); E.saveSlot(asyncStorageAdapter, 'autosave', s); };
  const P = (s: string) => (g ? E.personalize(g, s) : s);

  const Paywall = () => (<View style={{ padding: 16 }}>
    <View style={{ alignItems: 'center', marginTop: 8 }}><Seal profile={g ? E.profileOf(g) : profile} size={84} /></View>
    <T s={30} serif b c={K.gold} center mt={12}>Unlock the Full Game</T>
    <Card bar={K.brass}><Caps c={K.brass}>{'Headline feature \u00b7 ' + E.CAREER_BADGE}</Caps><T s={18} serif b mt={2}>The Career Climb</T><T s={13} c={K.sub} mt={4}>Citizen → Congress → Senate or Governor → the White House. Every campaign, every promotion, your whole political life.</T></Card>
    <T s={15} c={K.sub} center mt={6}>{pwReason ?? (g && E.freeLimitReached(g) ? 'Your first two years are done. The re-election campaign is waiting.' : 'Your first two years in office, through the Midterms, are free.')}</T>
    <Card>{E.UNLOCK_VALUE.map((v) => <View key={v} style={{ flexDirection: 'row', alignItems: 'flex-start', marginVertical: 5 }}><View style={{ marginTop: 2 }}><Icon name="check" size={16} color={K.gold} /></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, marginLeft: 10, flex: 1, lineHeight: 21 }}>{v}</Text></View>)}</Card>
    <Btn testID="buy" label={ent.fullUnlock ? 'Unlocked \u2014 thank you' : 'Unlock Full Game' + (price ? ' \u2014 ' + price : '')} disabled={ent.fullUnlock} onPress={doBuy} />
    <Btn kind="ghost" testID="paywall-restore" label="Restore Purchases" onPress={doRestore} /><Btn kind="quiet" testID="paywall-dismiss" label="Not now" onPress={() => setOverlay(null)} />
    <T s={12} c={K.faint} center mt={10}>{(price ? 'One-time purchase of ' + price + '. ' : 'One-time purchase; the App Store shows the price before you confirm. ') + 'Non-consumable, not a subscription: no recurring charges. Payment is charged to your Apple ID at confirmation. Bought it on another device? Tap Restore Purchases.'}</T>
    <Card bar={K.ink}><Caps>Optional add-on missions</Caps><T s={13} c={K.sub} mt={4}>Three scenario packs with their own objectives, levers and endings. Sold separately from the Full Game; each one plays to its ending, up to your full first term.</T>
      {E.ALL_PACKS.map((id) => { const sp = E.SCENARIO_PACKS[id]; const has = E.isPackUnlocked(ent, id, { preview: SCENARIO_PREVIEW }); return <Pressable key={id} testID={'paywall-pack-' + id} accessibilityRole="button" onPress={() => { if (!has) setPeek(id); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: K.border, minHeight: 48 }}><View style={{ flex: 1, marginRight: 8 }}><T s={15} b>{sp.title}</T><T s={12} c={K.sub}>{sp.subtitle}</T></View><Chip tone={has ? 'green' : 'ink'} label={has ? 'OWNED' : E.priceFor(prices, sp.productId)} /></Pressable>; })}
      {!E.ALL_PACKS.every((x) => (ent.scenarioPacks ?? []).includes(x)) ? <Pressable testID="paywall-bundle" accessibilityRole="button" onPress={() => doBuyPack('bundle')} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, borderWidth: 2, borderColor: K.gold, borderRadius: 12, padding: 12 }}><View style={{ flex: 1, marginRight: 8 }}><View style={{ flexDirection: 'row' }}><Chip tone="gold" label="BEST VALUE" /></View><T s={15} b mt={2}>All three scenarios</T></View><T s={16} b c={K.gold}>{E.priceFor(prices, E.SCENARIO_BUNDLE_PRODUCT)}</T></Pressable> : null}</Card>
    <Links open={openLink} /></View>);
  const modals = <>{upgrade && !ent.fullUnlock ? <UpgradePrompt milestone={upgrade} g={g} price={price} onUnlock={() => { session.current.paywall = true; doBuy(); }} onSeeAll={() => openPaywall()} onDismiss={() => setUpgrade(null)} /> : null}
    {peek ? <ScenarioPeek id={peek} prices={prices} ownedAll={E.ALL_PACKS.every((x) => (ent.scenarioPacks ?? []).includes(x))} buy={doBuyPack} restore={doRestore} onClose={() => setPeek(null)} links={<Links open={openLink} />} /> : null}</>;
  useEffect(() => { if (!g || overlay || sheet || upgrade || peek || ent.fullUnlock) return; const t = setTimeout(() => { if (!session.current.loaded) return; const today = E.dayKey(new Date()); const m = E.nextUpgradePrompt(gRef.current, promptRef.current, { fullUnlock: ent.fullUnlock, sessionShown: session.current.shown, paywallSeenThisSession: session.current.paywall, today }); if (m) { session.current.shown = true; setPS(E.markPromptShown(promptRef.current, m, today)); setUpgrade(m); } }, 900); return () => clearTimeout(t); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, g?.turn, g?.stats?.lawsPassed, g?.budgetPassedYear, overlay, sheet, upgrade, peek, ent.fullUnlock]);

  // ---------- Title ----------
  if (!g && screen === 'title') { const auto = slots.find((m) => m?.slot === 'autosave'); return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
    {overlay?.kind === 'paywall' ? <ScrollView>{Paywall()}</ScrollView> : <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <HeroHook w={W} reduce={settings.reduceMotion} />
      <View style={{ paddingHorizontal: 20 }}>
        <T s={13} b caps c={K.gold} center mt={14}>The Oval Office is yours</T>
        <T s={40} serif b center mt={4}>President Sim</T>
        <T s={16} c={K.sub} center mt={6}>{'You are the President of the United States.\nYour desk is full. Congress is restless. The press smells blood.'}</T>
        <Btn testID="take-oath" label="Take the Oath of Office" onPress={() => { trackGrowth('setup_started'); setScreen('setup'); }} />
        <T s={14} c={K.sub} center mt={8}>{OB.FREE_YEARS_LINE}</T>
        {auto ? <Btn kind="ghost" label={'Continue \u00b7 ' + auto.label + ' \u00b7 ' + auto.year} onPress={async () => { const s = await E.loadSlot(asyncStorageAdapter, 'autosave'); if (s) { setG(s); setTab('desk'); } else toast('That save could not be loaded.'); }} /> : null}
        {slots.filter((m) => m && m.slot !== 'autosave').map((m) => m ? <Btn key={m.slot} kind="ghost" small label={'Load ' + m.slot.replace('slot', 'slot ') + ' \u00b7 ' + m.label + ' \u00b7 ' + m.year} onPress={async () => { const s = await E.loadSlot(asyncStorageAdapter, m.slot); if (s) { setG(s); setTab('desk'); } }} /> : null)}
        <Btn kind="quiet" label={moreWays ? 'Hide other ways to play' : 'More ways to play'} onPress={() => setMoreWays(!moreWays)} />
        {moreWays ? <Card bar={K.brass}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T b flex>Career Climb</T><Chip tone={ent.fullUnlock ? 'green' : 'brass'} label={ent.fullUnlock ? 'UNLOCKED' : E.CAREER_BADGE.toUpperCase()} /></View><T s={13} c={K.sub} mt={4}>Start as an ordinary citizen and climb from Congress to the Senate or a governorship, then the White House.</T><Btn kind="ghost" small testID="career-climb" label={ent.fullUnlock ? 'Start the Career Climb' : '\ud83d\udd12 Unlock the Career Climb'} onPress={() => { if (E.isCareerLocked(ent)) { openPaywall(true, 'The Career Climb is part of the Full Game.'); return; } updateGrowth((x) => GR.markOnboardingComplete(x, Date.now())); setG(E.newGame({ scenario: 'citizen', mode: 'career', difficulty: 'standard', party, playerName: profile.firstName + ' ' + profile.lastName, seed: Math.floor(Math.random() * 1e9), fullGameUnlocked: ent.fullUnlock })); setTab('desk'); }} /><Btn kind="ghost" small label="Import a save file" onPress={importSave} />{!ent.fullUnlock ? <Btn kind="quiet" small testID="title-unlock" label="Unlock Full Game" onPress={() => openPaywall()} /> : null}</Card> : null}
        <Btn kind="quiet" label="Restore Purchases" onPress={doRestore} />
        <T s={11} c={K.faint} center mt={10}>{DISCLAIMER}</T><Links open={openLink} />
      </View></ScrollView>}
    {modals}{msg ? <Toast m={msg} /> : null}</View></SafeAreaView>); }

  // ---------- Setup ----------
  if (!g) { const bg = E.BACKGROUNDS[profile.background]; const hs = E.STATE_BY_CODE[home]; const setP = (o: Partial<E.PresidentProfile>) => setProfile({ ...profile, ...o });
    const inputStyle = { color: K.text, fontSize: 17, backgroundColor: K.card2, borderWidth: 1, borderColor: K.border, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, marginTop: 6 } as const;
    return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
      {overlay?.kind === 'paywall' ? <ScrollView>{Paywall()}</ScrollView> : <><ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
        <Pressable accessibilityRole="button" onPress={() => setScreen('title')} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}><Icon name="back" size={18} color={K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 15, marginLeft: 4 }}>Back</Text></Pressable>
        <Caps c={K.gold}>{'Inauguration Day \u00b7 January 20, 2029'}</Caps><T s={30} serif b mt={4}>Who takes the oath?</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: K.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: K.border }}><Seal profile={profile} size={68} /><View style={{ marginLeft: 14, flex: 1 }}><T s={22} serif b lines={1}>{'President ' + (profile.lastName || '\u2026')}</T><T s={13} c={K.sub} mt={2}>{PARTY_LABEL[party] + ' \u00b7 ' + bg.title + ' \u00b7 ' + hs?.name}</T><T s={13} c={K.gold} mt={2}>{profile.address === 'mr' ? '\u201cMr. President\u201d' : profile.address === 'madam' ? '\u201cMadam President\u201d' : '\u201cPresident ' + profile.lastName + '\u201d'}</T></View></View>
        {!customizeOpen ? <><Btn testID="start-defaults" label={OB.START_WITH_DEFAULTS_LABEL} onPress={() => startPresidency(true)} /><Btn kind="ghost" testID="customize-toggle" label={OB.CUSTOMIZE_LABEL} onPress={() => setCustomizeOpen(true)} /></> : <Pressable testID="customize-toggle" accessibilityRole="button" accessibilityState={{ expanded: true }} onPress={() => setCustomizeOpen(false)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, minHeight: 44 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 17, fontWeight: '700' }}>{OB.CUSTOMIZE_LABEL}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 14 }}>{'▲'}</Text></Pressable>}
        {customizeOpen ? <>
        <Caps mt={12}>Name</Caps>
        <View style={{ flexDirection: 'row' }}><View style={{ flex: 1, marginRight: 6 }}><TextInput maxFontSizeMultiplier={1.35} testID="first-name" value={profile.firstName} onChangeText={(t) => setP({ firstName: t })} placeholder="First name" placeholderTextColor={K.faint} accessibilityLabel="First name" maxLength={24} style={inputStyle} /></View><View style={{ flex: 1, marginLeft: 6 }}><TextInput maxFontSizeMultiplier={1.35} testID="last-name" value={profile.lastName} onChangeText={(t) => setP({ lastName: t })} placeholder="Last name" placeholderTextColor={K.faint} accessibilityLabel="Last name" maxLength={24} style={inputStyle} /></View></View>
        <Pressable testID="randomise" accessibilityRole="button" onPress={() => { FX.tap(); setP(E.randomName()); }} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: K.border, minHeight: 40 }}><Icon name="dice" size={16} color={K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontWeight: '700', marginLeft: 6 }}>Randomize</Text></Pressable>
        <Caps mt={16}>Form of address</Caps><Pills opts={['mr', 'madam', 'name'] as E.Address[]} v={profile.address} set={(v) => setP({ address: v })} label={(v) => v === 'mr' ? 'Mr. President' : v === 'madam' ? 'Madam President' : 'President ' + (profile.lastName || 'Name')} />
        <Caps mt={16}>Party</Caps><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{(['D', 'R', 'I'] as PartyId[]).map((p) => <Choice key={p} half={p !== 'I' && Dimensions.get('window').width >= 360} on={party === p} color={PARTY_COLOR[p]} title={PARTY_LABEL[p]} sub={p === 'D' ? 'Democratic allies in Congress.' : p === 'R' ? 'Republican allies in Congress.' : 'No party machine: court both sides of the aisle.'} onPress={() => setParty(p)} />)}</View>
        <Caps mt={16}>Home state</Caps>
        <Pressable testID="home-state" accessibilityRole="button" onPress={() => setStateOpen(!stateOpen)} style={{ ...inputStyle, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View style={{ flex: 1 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 17 }}>{hs?.name}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13 }}>{hs?.ev + ' electoral votes \u00b7 +4 home-state polling bonus'}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 14 }}>{stateOpen ? '\u25b2' : '\u25bc'}</Text></Pressable>
        {stateOpen ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6, marginHorizontal: -3 }}>{STATE_LIST.map((s) => <Pressable key={s.code} accessibilityRole="button" accessibilityLabel={s.name} onPress={() => { setHome(s.code); setStateOpen(false); }} style={{ width: '20%', padding: 3 }}><View style={{ backgroundColor: home === s.code ? K.gold : K.card2, borderRadius: 10, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: home === s.code ? K.gold : K.border }}><Text maxFontSizeMultiplier={1.35} style={{ color: home === s.code ? K.onAccent : K.text, fontWeight: '700' }}>{s.code}</Text></View></Pressable>)}</View> : null}
        <Caps mt={16}>Background</Caps><View style={{ marginHorizontal: -4 }}>{(Object.keys(E.BACKGROUNDS) as E.Background[]).map((b) => <Choice key={b} on={profile.background === b} title={E.BACKGROUNDS[b].title} sub={E.BACKGROUNDS[b].blurb} perks={profile.background === b ? E.BACKGROUNDS[b].perks : undefined} onPress={() => setP({ background: b })} />)}</View>
        <Caps mt={16}>Vice President</Caps><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{E.VP_OPTIONS.map((v) => <Choice key={v.id} half on={profile.vp === v.id} title={v.name} sub={v.title + ' \u00b7 ' + v.strength} onPress={() => setP({ vp: v.id })} />)}</View>
        <Caps mt={16}>Presidential seal</Caps><Pills opts={['eagle', 'monogram', 'star'] as E.SealStyle[]} v={profile.seal} set={(v) => setP({ seal: v })} label={(v) => cap(v)} />
        <View style={{ flexDirection: 'row', marginTop: 8 }}>{(Object.keys(ACCENTS) as E.SealAccent[]).map((a) => <Pressable key={a} accessibilityRole="button" accessibilityLabel={a + ' seal'} onPress={() => setP({ accent: a })} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: ACCENTS[a], marginRight: 10, borderWidth: profile.accent === a ? 3 : 1, borderColor: profile.accent === a ? K.gold : K.border }} />)}</View>
        <Caps mt={16}>Difficulty</Caps><View style={{ marginHorizontal: -4 }}>{OB.setupDifficulties(ent.fullUnlock).map((d) => <Choice key={d} testID={'diff-' + d} on={diff === d} title={E.DIFFICULTY_LABEL[d]} sub={E.DIFFICULTY_BLURB[d] + (E.isDifficultyLocked(ent, d) ? ' · Full Game' : '')} locked={E.isDifficultyLocked(ent, d)} onPress={() => { if (E.isDifficultyLocked(ent, d)) { openPaywall(true, 'Hardcore (Crisis Mode) is part of the Full Game.'); return; } setDiff(d); }} />)}</View>
        {(() => { const unlockedPack = (id: E.ScenarioPackId) => E.isPackUnlocked(ent, id, { preview: SCENARIO_PREVIEW }); const owned = OB.primarySetupPacks(E.ALL_PACKS, unlockedPack); const locked = OB.lockedSetupPacks(E.ALL_PACKS, unlockedPack);
          const packChoice = (id: E.ScenarioPackId, isLocked: boolean) => <Choice key={id} testID={'scn-' + id} on={scenarioPick === id} locked={isLocked} title={E.SCENARIO_PACKS[id].title} sub={E.SCENARIO_PACKS[id].subtitle + (isLocked ? ' · ' + E.priceFor(prices, E.SCENARIO_PACKS[id].productId) : '')} onPress={() => { if (!isLocked) setScenarioPick(id); else { session.current.paywall = true; trackGrowth('paywall_seen'); setPS(E.recordLockedTap(promptRef.current, ent.fullUnlock)); setPeek(id); } }} />;
          return <>{owned.length ? <><Caps mt={16}>Scenario (optional)</Caps><View style={{ marginHorizontal: -4 }}><Choice testID="scn-none" on={!scenarioPick} title="Classic presidency" sub="Inauguration Day, January 2029. No scripted mission." onPress={() => setScenarioPick(null)} />{owned.map((id) => packChoice(id, false))}</View></> : null}
          {locked.length ? <><Pressable testID="more-scenarios" accessibilityRole="button" accessibilityState={{ expanded: moreScenariosOpen }} onPress={() => setMoreScenariosOpen(!moreScenariosOpen)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, minHeight: 44 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 15, fontWeight: '600' }}>{OB.MORE_SCENARIOS_LABEL}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 14 }}>{moreScenariosOpen ? '▲' : '▼'}</Text></Pressable>{moreScenariosOpen ? <View style={{ marginHorizontal: -4 }}>{locked.map((id) => packChoice(id, true))}</View> : null}</> : null}</>; })()}
        </> : null}
        {!ent.fullUnlock ? <T s={13} c={K.sub} mt={14} center>Free: your first two years in office, through the Midterms. The Full Game is a one-time unlock.</T> : null}
      </ScrollView>
      {customizeOpen ? <View style={{ paddingHorizontal: 16, paddingBottom: 12, borderTopWidth: 1, borderColor: K.border, backgroundColor: K.bg }}><Btn testID="start" label={'Take the Oath \u00b7 President ' + E.cleanName(profile.lastName, 'Whitmore')} onPress={() => startPresidency()} /></View> : null}</>}
      {modals}{msg ? <Toast m={msg} /> : null}</View></SafeAreaView>); }

  // ---------- Game ----------
  const db = loadContent(); const h = E.hud(g); const pr = E.profileOf(g); const pres = g.office === 'president'; const urgent = (id: string) => { const ev = db.events[id]; return !!ev && (ev.category === 'crisis' || ev.category === 'decision' || ev.category === 'chain'); };
  const inbox = g.inbox.filter((p) => db.events[p.eventId] && (filter === 'All' || (filter === 'Urgent' ? urgent(p.eventId) : !urgent(p.eventId))));
  const yrQ = 'Year ' + (Math.floor(g.monthsAsPresident / 12) + 1) + ' Q' + (Math.floor((g.monthsAsPresident % 12) / 3) + 1);
  const hud = (<View style={{ backgroundColor: K.headBg, borderTopWidth: 3, borderTopColor: K.accent, borderBottomWidth: 1, borderColor: K.border, paddingTop: 8, paddingBottom: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}><Seal profile={pr} size={38} />
      <View style={{ marginLeft: 10, flex: 1 }}><Text maxFontSizeMultiplier={1.35} testID="hud-name" style={{ color: K.text, fontSize: 19, fontFamily: SERIF, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>{pres ? h.name : pr.firstName + ' ' + pr.lastName}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 }} numberOfLines={1}>{(pres ? 'President' : cap(g.office)) + ' \u00b7 ' + PARTY_LABEL[g.settings.party] + ' \u00b7 Capital ' + Math.floor(g.capital)}</Text></View>
      <View testID="hud-date" style={{ alignItems: 'flex-end', borderLeftWidth: 1, borderColor: K.border, paddingLeft: 10, marginLeft: 6 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 16, fontWeight: '800' }} numberOfLines={1}>{h.dateLabel}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.accent, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }} numberOfLines={1}>{pres ? yrQ : h.termLabel}</Text></View></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={(KPI_W() + 6) * 4} decelerationRate="fast" style={{ marginTop: 8, marginRight: 14 - 6 }} contentContainerStyle={{ paddingLeft: 14 }}>{TOP_KPIS.map((k) => { const d = E.getMetricDetail(g, k); return <KpiBox key={k} testID={'top-' + k} w={KPI_W()} k={SHORT[k] ?? d.label} v={d.formattedValue} sub={(d.delta >= 0 ? '+' : '') + d.delta} trend={d.trend} c={metricTone(d)} onPress={() => setSheet({ kind: 'metric', key: k })} />; })}</ScrollView></View>);

  const guideCard = guideShown ? (<Card bar={K.gold}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Caps c={K.gold}>Your first month</Caps><T s={12} c={K.sub}>{'Step ' + (guide.step + 1) + ' of ' + OB.GUIDE_STEPS.length}</T></View>
    <T s={16} mt={6}>{OB.GUIDE_STEPS[guide.step]}</T>
    <Row mt={4}><Btn flex small testID="guide-next" label={OB.guideButtonLabel(guide.step)} onPress={() => { const done = guide.step >= OB.GUIDE_STEPS.length - 1; updateGuide(OB.advanceGuide); if (done) trackGrowth('guide_completed'); }} /><Btn flex small kind="quiet" testID="guide-skip" label="Skip" onPress={() => { updateGuide(OB.skipGuide); trackGrowth('guide_skipped'); }} /></Row>
  </Card>) : null;

  const sender = (src: string) => E.senderOf(g, src);
  const eventCard = (id: string) => { const ev = db.events[id]; if (!ev) return null; const s = sender(ev.source); return (<Pressable key={id} testID={'ev-' + id} accessibilityRole="button" onPress={() => { FX.tap(); setOverlay({ kind: 'event', id }); }} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}><View style={{ backgroundColor: K.card, borderRadius: 14, borderWidth: 1, borderColor: ev.category === 'crisis' ? K.red : K.border, padding: 14, marginTop: 10 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}><Chip label={ev.source.toUpperCase()} tone="grey" />{ev.category === 'crisis' ? <Chip label="CRISIS" tone="red" /> : urgent(id) ? <Chip label="DECISION NEEDED" tone="gold" /> : <Chip label="MEMO" tone="grey" />}</View>
    <T s={17} b mt={8}>{P(ev.title)}</T><T s={13} c={K.sub} mt={3} lines={2}>{s.name + ' \u00b7 ' + s.role + ' \u2014 ' + P(ev.body)}</T></View></Pressable>); };

  const deskView = () => { if (g.gameOver) { const rc = E.reportCard(g); return (<><Card tint={K.gold}><Caps c={K.gold}>Presidential Legacy</Caps><View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 64, fontFamily: SERIF, fontWeight: '700' }}>{rc.grade}</Text><View style={{ marginLeft: 16, flex: 1 }}><T s={20} serif b>{rc.archetype}</T><T s={14} c={K.sub} mt={4}>{'History remembers President ' + pr.lastName + ' as \u201c' + rc.nickname + '\u201d'}</T></View></View><T s={14} c={K.sub} mt={8}>{'Legacy ' + rc.legacy + ' \u00b7 ' + rc.achievements + ' achievements'}</T>{rc.highlights.map((x, i) => <T key={i} s={14} mt={4}>{'\u2022 ' + x}</T>)}<T s={14} c={K.red} mt={8}>{g.endReason}</T></Card><Btn label="Start a new presidency" onPress={() => { setG(null); setScreen('setup'); }} /><Btn kind="ghost" label="Main menu" onPress={() => { setG(null); setScreen('title'); }} /></>); }
    const cd = E.countdowns(g).slice(0, 3); const risks = E.riskWarnings(g).slice(0, 2);
    return (<>
      {guideCard}
      <Caps mt={2}>{'In tray \u00b7 ' + g.inbox.length + ' awaiting you'}</Caps>
      <Pills opts={['All', 'Urgent', 'Memos'] as const} v={filter} set={setFilter} label={(v) => v + ' ' + (v === 'All' ? g.inbox.length : v === 'Urgent' ? g.inbox.filter((p) => urgent(p.eventId)).length : g.inbox.filter((p) => !urgent(p.eventId)).length)} />
      {risks.map((r, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: r.level === 'danger' ? K.dangerBg : K.warnBg, borderRadius: 12, padding: 10, marginTop: 10 }}><Icon name="alert" size={16} color={r.level === 'danger' ? K.red : K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: r.level === 'danger' ? K.red : K.gold, fontWeight: '700', fontSize: 13, marginLeft: 8, flex: 1 }}>{r.text}</Text></View>)}
      <ActiveScenariosDesk g={g} onOpen={(id) => { FX.tap(); setOverlay({ kind: 'scx', id }); }} />
      {inbox.map((p) => eventCard(p.eventId))}
      {inbox.length === 0 ? <Card><T s={17} serif b>Your desk is clear.</T><T s={14} c={K.sub} mt={4}>Use Next Month to move the clock forward, or hold a press briefing first.</T></Card> : null}
      {offerOpen && tab === 'desk' && !overlay && !sheet ? <ReminderOffer hour={settings.reminderHour} onAccept={acceptReminderOffer} onDismiss={dismissReminderOffer} /> : null}
      {cd.length ? <Card><Caps>Coming up</Caps>{cd.map((c, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}><View style={{ flex: 1, marginRight: 8 }}><T s={14} lines={1}>{c.label}</T></View><T s={14} b c={c.turns <= 1 ? K.gold : K.sub}>{c.turns <= 0 ? 'Now' : c.turns + ' mo'}</T></View>)}</Card> : null}
    </>); };

  const ctx: Ctx = { g, bump, toast, open: setSheet, close: () => setSheet(null), pres, briefing: () => setOverlay({ kind: 'briefing' }), onPeak: () => maybeRate() };
  const govView = () => (<>
    <Pills scroll testPrefix="seg-" opts={GOV_SEGS} v={seg} set={setSeg} />
    {E.b3(g).fiscal.shutdownActive && seg !== 'Budget' ? <ShutdownBanner c={ctx} /> : null}
    {seg === 'Budget' ? <BudgetPanel c={ctx} /> : seg === 'Congress' ? <CongressPanel c={ctx} /> : seg === 'Orders' ? <OrdersPanel c={ctx} /> : seg === 'Situation Room' ? <SituationPanel c={ctx} /> : <CabinetPanel c={ctx} />}
  </>);

  const americaView = () => { const margins = Object.fromEntries(Object.entries(g.states).map(([k, v]) => [k, v.poll])); const ev = E.projectedEV(g); const sw = E.swingStates(g); const hist = g.history.slice(-24).map((x) => x.approval); const s = sel ? E.STATE_BY_CODE[sel] : null;
    return (<>
      <Card><Caps>Projected Electoral College</Caps><View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 }}><Text maxFontSizeMultiplier={1.35} style={{ color: ev >= 270 ? K.green : K.red, fontSize: 40, fontWeight: '800', fontFamily: SERIF }}>{ev}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 15, marginLeft: 8, marginBottom: 8 }}>{'of 538 \u00b7 270 to win'}</Text></View><Bar v={ev} max={538} color={ev >= 270 ? K.green : K.red} mark={270} /><T s={12} c={K.sub} mt={6}>{'National margin ' + (g.nationalMargin > 0 ? '+' : '') + g.nationalMargin + ' \u00b7 ' + sw.length + ' swing states within 5 points'}</T></Card>
      <Card pad={12}><Pills opts={['poll', 'lean', 'battleground'] as MapColorMode[]} v={mapMode} set={setMapMode} label={(v) => v === 'poll' ? 'Your polling' : v === 'lean' ? 'Party lean' : 'Battlegrounds'} /><View style={{ marginTop: 8 }}><ElectoralMap width={W - 58} margins={margins} selected={sel} onPick={setSel} mode={mapMode} textColor={K.text} /></View>
        {s ? <View style={{ marginTop: 10, borderTopWidth: 1, borderColor: K.border, paddingTop: 10 }}><T s={18} serif b>{s.name + (s.code === g.settings.homeState ? '  \u00b7  Home state' : '')}</T><T s={13} c={K.sub} mt={2}>{s.ev + ' electoral votes \u00b7 population ' + s.pop.toFixed(1) + 'm \u00b7 ' + s.region + ' \u00b7 lean ' + (s.lean > 0 ? 'D+' : 'R+') + Math.abs(s.lean)}</T><T s={15} b mt={4} c={(margins[s.code] ?? 0) > 0 ? K.green : K.red}>{'You ' + ((margins[s.code] ?? 0) > 0 ? 'lead by ' : 'trail by ') + Math.abs(margins[s.code] ?? 0).toFixed(1) + ' pts'}</T><Btn small kind="ghost" label={'Rally in ' + s.name + ' ($1m)'} onPress={() => { toast(E.campaignIn(g, s.code) ? 'Rally held in ' + s.name + '.' : 'Not enough campaign funds.'); bump(); }} /></View> : null}</Card>
      <Card><Caps>Approval trend</Caps>{hist.length > 1 ? <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 60, marginTop: 10 }}>{hist.map((v, i) => <View key={i} style={{ flex: 1, marginHorizontal: 1, height: Math.max(4, Math.min(60, (v - 20) * 1.5)), backgroundColor: v >= 50 ? K.green : v < 40 ? K.red : K.gold, borderRadius: 2 }} />)}</View> : <T s={14} c={K.sub} mt={6}>Your approval history starts after your first month.</T>}<T s={13} c={K.sub} mt={6}>{'Today ' + g.approval.toFixed(0) + '%'}</T></Card>
      <Card><Caps>Swing states</Caps><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{sw.length ? sw.map((c) => <Pressable key={c} accessibilityRole="button" onPress={() => setSel(c)} style={{ borderWidth: 1, borderColor: K.border, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10, margin: 3 }}><Text maxFontSizeMultiplier={1.35} style={{ color: (margins[c] ?? 0) > 0 ? K.green : K.red, fontWeight: '700' }}>{c + ' ' + ((margins[c] ?? 0) > 0 ? '+' : '') + (margins[c] ?? 0).toFixed(1)}</Text></Pressable>) : <T s={14} c={K.sub}>No state is within 5 points.</T>}</View></Card>
      <Card><Caps>Your coalition</Caps>{g.coalitions.map((c) => <View key={c.id} style={{ marginTop: 8 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T s={14}>{c.name}</T><T s={14} b>{c.support.toFixed(0) + '%'}</T></View><Bar v={c.support} max={100} color={c.support >= 50 ? K.green : K.gold} /></View>)}</Card></>); };

  const approvalView = () => (<><ApprovalPanel c={ctx} /><Section title="Front pages" />{((g.headlines ?? []) as (E.Headline & { paper?: string })[]).slice(0, 4).map((x, i) => <View key={i} style={{ borderBottomWidth: 1, borderColor: K.border, paddingVertical: 8 }}><T s={11} b caps c={K.faint}>{x.paper ?? 'Wire report'}</T><T s={15} serif b mt={2}>{x.text}</T></View>)}</>);

  const moreView = () => { const left = Math.max(0, E.FREE_PRESIDENT_MONTHS - g.monthsAsPresident); const rc = E.reportCard(g);
    if (morePage === 'scenarios') return (<><Btn kind="quiet" small label={'\u2039 Back to More'} onPress={() => setMorePage(null)} /><Section title="Scenario packs" mt={4} /><T s={14} c={K.sub} mt={6}>Three premium scenarios with their own missions, levers and endings. Start one from the Inauguration screen, or launch it now in this presidency.</T><ScenarioStore ent={ent} preview={SCENARIO_PREVIEW} prices={prices} buy={doBuyPack} restore={doRestore} start={E.b3(g).scenario ? undefined : (id) => { E.startScenarioPack(g, id); toast('Scenario started: ' + E.SCENARIO_PACKS[id].title); setMorePage(null); setTab('desk'); bump(); }} /><Links open={openLink} /></>);
    if (morePage === 'settings') return (<><Btn kind="quiet" small label={'\u2039 Back to More'} onPress={() => setMorePage(null)} />{settingsPanel(true)}</>);
    if (morePage === 'world') return <WorldIntelPanel g={g} onInvest={() => { const res = E.investIntelligence(g); toast(res.text); bump(); }} onBack={() => setMorePage(null)} />;
    return (<>
    <Pressable testID="open-world" accessibilityRole="button" onPress={() => setMorePage('world')}><Card bar={K.gold}><Caps c={K.gold}>{'World & Intelligence · ' + E.scenarioCount() + ' Scenarios'}</Caps><T s={18} serif b mt={2}>{E.computePresidentialLegacy(g).primaryTitle}</T><T s={13} c={K.sub} mt={2}>{'Style: ' + E.scx(g).personality.styleLabel + ' · Intel briefings & world shifts ›'}</T></Card></Pressable>
    <Pressable testID="open-scenarios" accessibilityRole="button" onPress={() => setMorePage('scenarios')}><Card bar={K.accent}><Caps c={K.accent}>{'New \u00b7 Scenario packs'}</Caps><T s={18} serif b mt={2}>Greenland, Debt Shock, Pacific Flashpoint</T><T s={13} c={K.sub} mt={2}>Three paid missions with unique endings \u203a</T></Card></Pressable>
    <Card bar={ent.fullUnlock ? K.green : K.brass}><Caps>Full Game</Caps><T s={15} mt={6}>{ent.fullUnlock ? 'Unlocked. Thank you for supporting the game.' : 'Free: your first two years in office, through the Midterms. ' + left + ' free month' + (left === 1 ? '' : 's') + ' left.'}</T>{!ent.fullUnlock ? <><Progress label="Free term used" v={g.monthsAsPresident / E.FREE_PRESIDENT_MONTHS} /><Btn testID="unlock" label="Unlock Full Game" onPress={() => openPaywall()} /></> : null}</Card>
    <Card><Caps>Legacy so far</Caps><View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.brass, fontSize: 44, fontFamily: SERIF, fontWeight: '700' }}>{E.gradeFor(E.legacyNow(g))}</Text><View style={{ marginLeft: 14, flex: 1 }}><T s={16} serif b>{rc.archetype}</T><T s={12} c={K.sub} mt={2}>{g.stats.lawsPassed + ' laws \u00b7 ' + g.stats.eos + ' orders \u00b7 ' + (g.achievements ?? []).length + ' achievements'}</T></View></View><Btn small kind="ink" testID="share" label="Share Legacy Card" onPress={doShare} /></Card>
    <Row><Btn flex kind="ghost" testID="open-settings" label="Settings" onPress={() => setMorePage('settings')} /><Btn flex kind="ghost" label="Rate Us" onPress={doRate} /></Row>
    <Card><Caps>Saves</Caps><View style={{ flexDirection: 'row', gap: 6 }}>{(['slot1', 'slot2', 'slot3'] as const).map((s) => <Btn key={s} flex small kind="ghost" label={'Save ' + s.slice(-1)} onPress={() => E.saveSlot(asyncStorageAdapter, s, g).then(() => { toast('Saved to slot ' + s.slice(-1)); syncNow(false); })} />)}</View><Row><Btn flex small kind="ghost" label="Export file" onPress={exportSave} /><Btn flex small kind="ghost" label="Import file" onPress={importSave} /></Row></Card>
    <Card><Caps>iCloud sync</Caps><T s={13} c={K.sub} mt={6}>Saves, achievements and purchases sync between your devices through iCloud.</T><T s={13} mt={6}>{cloudMsg}</T><Btn small kind="ghost" label="Sync now" onPress={() => syncNow(true)} /></Card>
    <Card><View style={{ flexDirection: 'row', alignItems: 'center' }}><Caps>Career Climb</Caps><View style={{ flex: 1 }} /><Chip tone={ent.fullUnlock ? 'green' : 'brass'} label={ent.fullUnlock ? 'UNLOCKED' : E.CAREER_BADGE.toUpperCase()} /></View><T s={13} c={K.sub} mt={4}>Start as a citizen and climb from the House to the White House.</T><Btn small kind="ghost" label="Main menu" onPress={() => { E.saveSlot(asyncStorageAdapter, 'autosave', g); setG(null); setScreen('title'); }} /></Card>
    <Card><Caps>About</Caps><T s={12} c={K.sub} mt={6}>{DISCLAIMER}</T><Row><Btn flex small kind="quiet" label="Privacy Policy" onPress={() => setSheet({ kind: 'legal', doc: 'privacy' })} /><Btn flex small kind="quiet" label="Terms of Use" onPress={() => setSheet({ kind: 'legal', doc: 'terms' })} /></Row><Btn small kind="quiet" label={'Contact Support \u00b7 ' + E.SUPPORT.email} onPress={doContact} /></Card></>); };

  const overlayView = () => { if (!overlay) return null;
    if (overlay.kind === 'paywall') return Paywall();
    if (overlay.kind === 'event') { const ev = db.events[overlay.id]; if (!ev || !g.inbox.some((p) => p.eventId === overlay.id)) return null; const s = sender(ev.source); return (<View style={{ padding: 16 }}>
      <Pressable accessibilityRole="button" onPress={() => setOverlay(null)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}><Icon name="back" size={18} color={K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 15, marginLeft: 4 }}>Desk</Text></Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Chip label={ev.source.toUpperCase()} tone="grey" />{ev.category === 'crisis' ? <Chip label="CRISIS" tone="red" /> : <Chip label="DECISION NEEDED" tone="gold" />}</View>
      <T s={26} serif b mt={10}>{P(ev.title)}</T>
      <View style={{ backgroundColor: K.card, borderLeftWidth: 3, borderLeftColor: K.gold, borderRadius: 12, padding: 14, marginTop: 12 }}><T s={12} c={K.sub}>{'To: President ' + pr.lastName}</T><T s={12} c={K.sub}>{'From: ' + s.name + ', ' + s.role}</T><T s={16} serif mt={8}>{P(ev.body)}</T></View>
      <Caps mt={18}>Your response</Caps>
      {ev.options.map((o, i) => <Pressable key={i} testID={'opt-' + i} accessibilityRole="button" onPress={() => { FX.tap(); const r = E.decide(g, ev.id, i); if (r.ok) trackGrowth('first_decision'); flushAchievements(); if (r.ok) setOverlay({ kind: 'result', r }); bump(); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: 14, borderWidth: 1, borderColor: K.border, padding: 14, marginTop: 10 })}>
        <T s={16} b>{P(o.label)}</T><T s={13} c={K.sub} mt={3}>{P(o.explain)}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }}>{effectChips(o.effects).map(([l, good], j) => <Chip key={j} label={l} good={good} />)}</View></Pressable>)}</View>); }
    if (overlay.kind === 'result') { const r = overlay.r; return (<View style={{ padding: 16 }}>
      <Caps c={K.gold}>Decision made</Caps><T s={24} serif b mt={6}>{P(r.choice)}</T><T s={14} c={K.sub} mt={4}>{P(r.title)}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, marginHorizontal: -4 }}>{r.deltas.slice(0, 6).map((d) => <View key={d.key} style={{ width: '33.33%', padding: 4 }}><View style={{ backgroundColor: K.card, borderRadius: 12, borderWidth: 1, borderColor: d.good ? K.green : K.red, padding: 10, alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: d.good ? K.green : K.red, fontSize: 22, fontWeight: '800' }}>{(d.delta > 0 ? '+' : '') + d.delta}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, fontWeight: '700', textAlign: 'center' }} numberOfLines={1}>{d.label}</Text></View></View>)}{r.deltas.length === 0 ? <T s={14} c={K.sub}>No immediate change. The effects may come later.</T> : null}</View>
      {r.front ? <FrontPageView paper={r.front.paper} kicker={P(r.front.kicker)} headline={r.front.headline} deck={r.front.deck} date={h.dateLabel} /> : null}
      <Btn testID="back-to-desk" label={g.inbox.length ? 'Back to the Desk (' + g.inbox.length + ')' : 'Back to the Desk'} onPress={() => setOverlay(null)} /></View>); }
    if (overlay.kind === 'election') return <ElectionNightView n={overlay.n} name={pr.lastName} party={g.settings.party} width={W - 32} onDone={() => setOverlay(null)} onShare={() => shareElection((overlay as { kind: 'election'; n: E.ElectionNight }).n)} />;
    if (overlay.kind === 'scx') return <ScenarioOverlay g={g} scenarioId={overlay.id} onDecided={(r) => { FX.tap(); setOverlay({ kind: 'scxReport', r }); bump(); }} onClose={() => setOverlay(null)} />;
    if (overlay.kind === 'scxReport') return <ScenarioReportOverlay report={overlay.r} onClose={() => { setOverlay(null); bump(); }} />;
    if (overlay.kind === 'briefing') return <BriefingView g={g} onDone={() => { setOverlay(null); bump(); }} />;
    return null; };

  const ov = overlayView(); const content = ov ?? (tab === 'desk' ? <><ScenarioBanner c={ctx} />{E.b3(g).fiscal.shutdownActive ? <ShutdownBanner c={ctx} /> : null}{E.activeWars(g).length ? <Banner tone="danger" title={'AT WAR \u00b7 ' + E.activeWars(g).length + ' ACTIVE CONFLICT' + (E.activeWars(g).length > 1 ? 'S' : '')} text="Your generals need decisions in the Situation Room." action="Open War Room" onPress={() => { setTab('gov'); setSeg('Situation Room'); }} /> : null}{(() => { const dl = E.budgetDeadlineMonths(g); return pres && dl !== null && dl <= 3 && !E.b3(g).fiscal.shutdownActive ? <Banner tone="warn" title={'BUDGET DEADLINE \u00b7 ' + (dl === 0 ? 'NOW' : dl + ' MONTH' + (dl === 1 ? '' : 'S'))} text={'FY' + (g.year + 1) + ' funding lapses on October 1 without a Congress-approved budget.'} action="Open Budget" onPress={() => { setTab('gov'); setSeg('Budget'); }} /> : null; })()}{(() => { const t = E.transitionDue(g) ? E.b4(g).transition : null; return t || E.transitionDue(g) ? <Banner tone="ink" testID="transition-banner" title={t?.chosen ? 'SUCCESSOR \u00b7 ' + t.chosen.name.toUpperCase() : '22ND AMENDMENT \u00b7 YOUR FINAL YEAR'} text={t?.chosen ? 'Win November to keep governing as ' + t.chosen.name + '.' : 'Endorse a successor to keep playing, or retire to your Presidential Library.'} action="Legacy & Transition" onPress={() => setSheet({ kind: 'transition' })} /> : null; })()}{deskView()}</> : tab === 'gov' ? govView() : tab === 'america' ? americaView() : tab === 'approval' ? approvalView() : moreView());
  const full = !!(overlay && overlay.kind !== 'event' && overlay.kind !== 'result' && overlay.kind !== 'scx' && overlay.kind !== 'scxReport' && ov);
  const sheetView = () => { if (!sheet) return null; switch (sheet.kind) { case 'metric': return <MetricSheet c={ctx} k={sheet.key} />; case 'bill': return <BillSheet c={ctx} id={sheet.id} />; case 'order': return <OrderSheet c={ctx} id={sheet.id} />; case 'country': return <CountrySheet c={ctx} id={sheet.id} />; case 'negotiate': return <NegotiateSheet c={ctx} />; case 'ops': return <OpsSheet c={ctx} id={sheet.id} />; case 'scenario': return <ScenarioSheet c={ctx} />; case 'transition': return <TransitionSheet c={ctx} onRetire={() => { E.retireToLibrary(g); setSheet(null); setTab('desk'); bump(); }} />; case 'legal': return <LegalSheet doc={sheet.doc} onClose={() => setSheet(null)} open={openLink} />; } };
  return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
    {!full ? hud : null}
    <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: ov ? 0 : 14, paddingBottom: 30 }}>{content}</ScrollView>
    {banner ? <View pointerEvents="none" style={{ position: 'absolute', bottom: 132, left: 16, right: 16, backgroundColor: K.brass, padding: 12, borderRadius: 4 }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>{banner}</Text></View> : null}
    {!ov ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 1, borderColor: K.border, backgroundColor: K.bg }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13, flex: 1 }} numberOfLines={2}>{g.gameOver ? 'Your presidency is over.' : g.inbox.length ? g.inbox.length + ' item' + (g.inbox.length === 1 ? '' : 's') + ' on your desk \u00b7 ' + h.dateLabel : 'Desk clear \u00b7 ' + h.dateLabel}</Text><Pressable testID="next-month" accessibilityRole="button" onPress={() => { FX.tap(); advance(); }} style={({ pressed }) => ({ backgroundColor: K.accent, borderRadius: 4, paddingVertical: 11, paddingHorizontal: 18, marginLeft: 10, opacity: pressed ? 0.8 : 1, minHeight: 44, justifyContent: 'center' })}><Text maxFontSizeMultiplier={1.35} style={{ color: K.onAccent, fontWeight: '800', fontSize: 15 }}>{g.gameOver ? 'Legacy' : 'Next Month \u2192'}</Text></Pressable></View> : null}
    {!full ? <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: K.border, backgroundColor: K.tabBg, paddingBottom: 4 }}>{TABS.map((t) => { const on = tab === t.id && !ov; return <Pressable key={t.id} testID={'tab-' + t.id} accessibilityRole="tab" accessibilityLabel={t.label} onPress={() => { setOverlay(null); setMorePage(null); setTab(t.id); }} style={{ flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 4, minHeight: 52 }}><View style={{ height: 3, width: 28, backgroundColor: on ? K.accent : 'transparent', marginBottom: 5, borderRadius: 2 }} /><View><Icon name={t.icon} size={22} color={on ? K.accent : K.faint} />{t.id === 'desk' && g.inbox.length ? <View style={{ position: 'absolute', top: -5, right: -10, backgroundColor: K.accent, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text maxFontSizeMultiplier={1.1} style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{g.inbox.length}</Text></View> : null}</View><Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ color: on ? K.accent : K.faint, fontSize: 10.5, fontWeight: '700', marginTop: 3 }}>{t.label}</Text></Pressable>; })}</View> : null}
    {sheetView()}
    {modals}{msg ? <Toast m={msg} /> : null}
  </View></SafeAreaView>);
}

function FrontPageView(p: { paper: string; kicker: string; headline: string; deck: string; date: string }) {
  return (<View style={{ backgroundColor: K.paper, borderRadius: 6, padding: 14, marginTop: 14 }}><View style={{ borderBottomWidth: 2, borderColor: K.paperInk, paddingBottom: 6, alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontFamily: SERIF, fontSize: 24, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>{p.paper}</Text></View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: K.paperInk, paddingVertical: 3 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontSize: 10, fontWeight: '700', letterSpacing: 1 }}>{p.date.toUpperCase()}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontSize: 10, fontWeight: '700', letterSpacing: 1 }}>WASHINGTON, D.C.</Text></View>
    <View style={{ backgroundColor: '#B23A48', alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, marginTop: 10, maxWidth: '100%' }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 1 }} numberOfLines={1}>{p.kicker.toUpperCase()}</Text></View>
    <Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontFamily: SERIF, fontSize: 24, fontWeight: '800', marginTop: 6, lineHeight: 28 }}>{p.headline}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: '#3B3D44', fontSize: 14, marginTop: 6, lineHeight: 19 }}>{p.deck}</Text></View>);
}
function BriefingView({ g, onDone }: { g: GameState; onDone: () => void }) {
  const qs = useMemo(() => E.briefingQuestions(g), [g]); const [i, setI] = useState(0); const [mood, setMood] = useState(0); const [last, setLast] = useState<string | null>(null); const done = i >= qs.length;
  const q = qs[Math.min(i, qs.length - 1)];
  return (<View style={{ padding: 16 }}><Caps c={K.gold}>{'Press Briefing \u00b7 Question ' + Math.min(i + 1, qs.length) + ' / ' + qs.length}</Caps><T s={28} serif b mt={4}>The Briefing Room</T>
    <View style={{ flexDirection: 'row', marginTop: 12 }}>{qs.map((_, k) => <View key={k} style={{ flex: 1, height: 5, borderRadius: 3, marginRight: 4, backgroundColor: k < i ? K.gold : K.card2 }} />)}</View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}><Caps>Press-room mood</Caps><T s={13} b c={mood >= 0 ? K.green : K.red}>{(mood > 0 ? '+' : '') + mood}</T></View><Bar v={mood + 15} max={30} color={mood >= 0 ? K.green : K.red} />
    {last ? <Card tint={K.warnBg}><T s={14}>{last}</T></Card> : null}
    {!done ? <><Card tint="#5A2A33"><Caps c={K.red}>{q.outlet}</Caps><T s={15} b mt={4}>{q.reporter}</T><T s={17} serif mt={8}>{'\u201c' + q.question + '\u201d'}</T></Card>
      {(Object.keys(E.ANSWERS) as E.AnswerStyle[]).map((st) => <Pressable key={st} testID={'ans-' + st} accessibilityRole="button" onPress={() => { const r = E.answerBriefing(g, st, Math.random); setMood(mood + r.mood); setLast(r.text); FX.tap(); setI(i + 1); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: 14, borderWidth: 1, borderColor: K.border, padding: 14, marginTop: 10 })}><T s={16} b>{E.ANSWERS[st].label}</T><T s={13} c={K.sub} mt={3}>{E.ANSWERS[st].explain}</T></Pressable>)}</>
      : <><Card tint={mood >= 0 ? K.green : K.red}><T s={20} serif b>{mood >= 4 ? 'You owned the room.' : mood >= 0 ? 'You held your ground.' : 'A bruising afternoon.'}</T><T s={14} c={K.sub} mt={4}>The papers will run with it tomorrow.</T></Card><Btn label="Leave the podium" onPress={() => { E.finishBriefing(g, mood); onDone(); }} /></>}</View>);
}
function ElectionNightView({ n, name, party, width, onDone, onShare }: { n: E.ElectionNight; name: string; party: string; width: number; onDone: () => void; onShare?: () => void }) {
  const total = n.kind === 'president' ? n.order.length : 20; const [k, setK] = useState(0); const done = k >= total;
  useEffect(() => { if (done) return; const t = setTimeout(() => setK((x) => x + 1), n.kind === 'president' ? 260 : 120); return () => clearTimeout(t); }, [k, done, n.kind]);
  if (n.kind === 'midterm') { const f = Math.min(1, k / total); const hs = Math.round(n.houseBefore + (n.houseAfter - n.houseBefore) * f); const ss = Math.round(n.senateBefore + (n.senateAfter - n.senateBefore) * f); const dh = n.houseAfter - n.houseBefore; const ds = n.senateAfter - n.senateBefore;
    return (<View style={{ padding: 16 }}><Caps c={K.gold}>{'Election Night \u00b7 Midterms ' + n.year}</Caps><T s={30} serif b mt={4}>{'The verdict on President ' + name}</T>
      <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T b>House</T><T s={22} b c={hs >= 218 ? K.green : K.red}>{String(hs)}</T></View><Bar v={hs} max={435} color={PARTY_COLOR[party]} mark={218} /><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}><T b>Senate</T><T s={22} b c={ss >= 50 ? K.green : K.red}>{String(ss)}</T></View><Bar v={ss} max={100} color={PARTY_COLOR[party]} mark={51} /></Card>
      {!done ? <T s={14} c={K.sub} mt={12} center>{'Polls are closing. ' + Math.round((k / total) * 435) + ' of 435 House races called\u2026'}</T> : null}{done ? <><Card tint={n.won ? K.green : K.red}><T s={22} serif b c={n.won ? K.green : K.red}>{n.won ? (n.houseBefore >= 218 ? 'Your party holds the House' : 'You flipped the House') : n.houseBefore >= 218 ? 'You lost the House' : 'The House stays out of reach'}</T><T s={14} c={K.sub} mt={4}>{(dh >= 0 ? 'Gained ' : 'Lost ') + Math.abs(dh) + ' House seats and ' + (ds >= 0 ? 'gained ' : 'lost ') + Math.abs(ds) + ' Senate seats. ' + n.note + '.'}</T></Card><Btn label="Back to the Oval Office" onPress={onDone} />{onShare ? <Btn kind="ghost" testID="share-election" label="Share Election Result" onPress={onShare} /> : null}</> : <Btn kind="quiet" label="Skip to results" onPress={() => setK(total)} />}</View>); }
  const called = n.order.slice(0, k); const hidden = new Set(n.order.slice(k)); let us = 0, them = 0; for (const c of called) { const s = E.STATE_BY_CODE[c]; if ((n.states?.[c] ?? 0) > 0) us += s.ev; else them += s.ev; }
  if (done) { us = n.evFor ?? us; them = n.evAgainst ?? them; } const lastCalls = called.slice(-3).reverse();
  return (<View style={{ padding: 16 }}><Caps c={K.gold}>{'Election Night \u00b7 ' + n.year}</Caps><T s={28} serif b mt={4}>{done ? (n.won ? 'Four more years' : 'The people have spoken') : 'The country is voting'}</T>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 }}><View><Caps>{'President ' + name}</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: K.green, fontSize: 40, fontWeight: '800', fontFamily: SERIF }}>{us}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13, marginBottom: 12 }}>270 to win</Text><View style={{ alignItems: 'flex-end' }}><Caps>Challenger</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: K.red, fontSize: 40, fontWeight: '800', fontFamily: SERIF }}>{them}</Text></View></View>
    <View style={{ height: 12, flexDirection: 'row', backgroundColor: K.card2, borderRadius: 6, overflow: 'hidden', marginTop: 6 }}><View style={{ width: pct((us / 538) * 100), backgroundColor: K.green }} /><View style={{ flex: 1 }} /><View style={{ width: pct((them / 538) * 100), backgroundColor: K.red }} /><View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, backgroundColor: K.text }} /></View>
    <View style={{ marginTop: 12 }}><ElectoralMap width={width} margins={n.states ?? {}} onPick={() => {}} mode="results" textColor={K.text} hidden={done ? undefined : hidden} compact /></View>
    {!done ? lastCalls.map((c) => <T key={c} s={14} mt={4} c={(n.states?.[c] ?? 0) > 0 ? K.green : K.red}>{E.STATE_BY_CODE[c].name + ' (' + E.STATE_BY_CODE[c].ev + ') called for ' + ((n.states?.[c] ?? 0) > 0 ? 'President ' + name : 'the challenger')}</T>) : <Card tint={n.won ? K.green : K.red}><T s={20} serif b c={n.won ? K.green : K.red}>{n.won ? 'President ' + name + ' wins re-election' : 'President ' + name + ' is defeated'}</T><T s={14} c={K.sub} mt={4}>{(n.evFor ?? 0) + ' to ' + (n.evAgainst ?? 0) + ' in the Electoral College.'}</T></Card>}
    {done ? <><Btn label="Continue" onPress={onDone} />{onShare ? <Btn kind="ghost" testID="share-election" label="Share Election Result" onPress={onShare} /> : null}</> : <Btn kind="quiet" label="Skip to the result" onPress={() => setK(total)} />}</View>);
}
