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
import { getPurchaseAdapter, loadStorefront } from './src/ui/purchases';
import * as FX from './src/ui/feedback';
import { Icon, type IconName } from './src/ui/Icon';
import { getCloud } from './src/ui/cloud';
import { K, applyTheme, SERIF, cap, pct, T, Caps, Card, Btn, Pills, Choice, Chip, Bar, Progress, Section, KpiBox, Toast, Banner, Row } from './src/ui/kit';
import { type Ctx, type SheetSpec, metricTone, BudgetPanel, CongressPanel, OrdersPanel, SituationPanel, CabinetPanel, BillSheet, OrderSheet, CountrySheet, NegotiateSheet, ShutdownBanner } from './src/ui/screens/government';
import { TransitionSheet } from './src/ui/screens/election';
import { ActiveScenariosDesk, ScenarioOverlay, ScenarioReportOverlay, WorldIntelPanel } from './src/ui/screens/scenarios';
import { authenticateGameCenterForAchievement, isGameCenterSignedIn, openGameCenterDashboard, setGameCenterAccessPoint, syncGameCenter } from './src/ui/gameCenter';
import * as OB from './src/ui/onboarding';
import { DailyCrisisScreen, DailyGoalCard } from './src/ui/screens/dailyCrisis';
import { DynastyScreen } from './src/ui/screens/dynasty';
import { dt } from './src/i18n/dynasty';
import { MultiplayerScreen, type MultiplayerMode } from './src/ui/screens/multiplayer';
import { mt } from './src/i18n/multiplayer';
import { DebateNightBanner, DebateNightScreen } from './src/ui/screens/debateNight';
import { VotersScreen } from './src/ui/screens/voters';
import { EndingsScreen, useEndingsCollection } from './src/ui/screens/endings';
import { vt } from './src/i18n/voters';
import { DelegationScreen } from './src/ui/screens/delegation';
import { dtg } from './src/i18n/delegation';
import { NationalAddressScreen } from './src/ui/screens/nationalAddress';
import { PressConferenceScreen } from './src/ui/screens/pressConference';
import { pt as press } from './src/i18n/pressConference';
import { electionLiveState } from './src/engine/electionLiveActivity';
import * as LiveActivity from './src/ui/electionLiveActivity';
import { nt as nat } from './src/i18n/nationalAddress';
import { syncEndingAchievements } from './src/ui/gameCenter';
import { ENDINGS as ENDING_DEFS } from './src/engine/endings';
import { parseDebateLink, resolveDebateLink } from './src/engine/debateNight';
import { isChallengeLink } from './src/engine/headToHead';
import { enableDailyCrisisReminder, disableDailyCrisisReminder, rescheduleDailyCrisisReminder } from './src/ui/native';
import { syncDailyCrisisGameCenter } from './src/ui/gameCenter';
import { EmailUpdatesCard, EmailUpdatesSettings, emailUpdates, useEmailUpdates } from './src/ui/EmailUpdates';
import { shouldOfferEmail } from './src/ui/emailUpdates';
import { ApprovalPanel, OpsSheet, MetricSheet, ScenarioStore, ScenarioBanner, ScenarioSheet, SettingsPanel, LegalSheet, UpgradePrompt, ScenarioPeek, ReminderOffer } from './src/ui/screens/meta';
import { requestReview, enableDailyReminder, disableDailyReminder, nativeAvailable, notificationPermission, rescheduleDailyReminder, scheduleDailyReminder, openSystemSettings } from './src/ui/native';
import * as GR from './src/ui/growth';
import { asyncStorageAdapter as growthStore } from './src/ui/storage';
import { t, isCjkLocale, formatHeadingLabel, type UiKey, loadLocalePreference } from './src/i18n';
import { localizedPackPrice } from './src/i18n/format';
import { localizedLegacyShareCard, localizedReminderText } from './src/i18n/surfaces';
import { useLocale } from './src/i18n/react';
import { localizedAchievement, localizedEventSource, localizeEvent, localizeScenarioPack, localizedEventTitleByEnglish, localizedEventChoiceByEnglish, localizedScenarioHeadlineText } from './src/i18n/content';

const PRIVACY_URL = 'https://presidentsim.com/privacy/'; const TERMS_URL = 'https://modernlife.studio/terms/'; const EULA_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const disclaimer = () => t('app.a_work_of_fiction_all_characters');
const ACCENTS: Record<E.SealAccent, string> = { navy: '#1E3A6E', crimson: '#8E1F2F', gold: '#8A6A1F', emerald: '#1F6B4A' };
const PARTY_COLOR: Record<string, string> = { D: '#3D7BE0', R: '#E0483D', I: '#9B7BE8', T: '#9B7BE8', C: '#9B7BE8' };
const partyLabel = (p: string) => t((PARTY_LABEL[p] ?? 'app.custom') as UiKey);
const PARTY_LABEL: Record<string, string> = { D: 'app.democratic', R: 'app.republican', I: 'app.independent', T: 'app.third_party', C: 'app.custom' };
const STAT_NAME: Record<string, string> = { approval: 'election.approval', capital: 'app.capital', funds: 'app.funds', gdpGrowth: 'app.growth', inflation: 'app.inflation', unemployment: 'app.jobless', deficitBn: 'app.deficit', consumerConf: 'app.consumers', businessConf: 'app.business', stockIndex: 'app.stocks', energyPrice: 'app.energy', stability: 'app.stability', cyber: 'app.cyber', intel: 'app.intel', partyUnity: 'app.unity', integrity: 'app.integrity', scandal: 'app.scandal', media: 'app.media', congressRel: 'app.congress', housingAfford: 'app.housing', manufacturing: 'app.industry' };
const BAD_UP = new Set(['inflation', 'unemployment', 'deficitBn', 'energyPrice', 'scandal']);
const FOREIGN_NAME: Record<string, string> = { uk: 'app.uk', eu: 'app.eu', skorea: 'app.south_korea', mideast: 'app.middle_east', latam: 'app.latin_america' };
function effectChips(effects: unknown): [string, boolean][] { const out: [string, boolean][] = []; for (const e of (Array.isArray(effects) ? effects : []) as { s?: string; rel?: string; faction?: string; v: number }[]) { if (!e || typeof e.v !== 'number' || e.v === 0) continue; const name = e.s ? (STAT_NAME[e.s] ? t(STAT_NAME[e.s] as UiKey) : e.s) : e.rel ? (FOREIGN_NAME[e.rel] ? t(FOREIGN_NAME[e.rel] as UiKey) : cap(e.rel)) : e.faction ? cap(e.faction) : ''; if (!name) continue; const good = e.s && BAD_UP.has(e.s) ? e.v < 0 : e.v > 0; out.push([name + ' ' + (e.v > 0 ? '+' : '') + (Math.abs(e.v) >= 1 ? Math.round(e.v) : e.v), good]); } return out.slice(0, 4); }
type Tab = 'desk' | 'gov' | 'america' | 'approval' | 'more';
const TABS: { id: Tab; label: string; icon: IconName }[] = [{ id: 'desk', label: 'app.desk', icon: 'inbox' }, { id: 'gov', label: 'app.government', icon: 'building' }, { id: 'america', label: 'app.america', icon: 'map' }, { id: 'approval', label: 'election.approval', icon: 'star' }, { id: 'more', label: 'app.more', icon: 'grid' }];
type GovSeg = 'Budget' | 'Congress' | 'Orders' | 'Situation Room' | 'Cabinet';
const GOV_SEGS: GovSeg[] = ['Budget', 'Congress', 'Orders', 'Situation Room', 'Cabinet'];
type Overlay = null | { kind: 'event'; id: string } | { kind: 'result'; r: E.DecisionReport } | { kind: 'scx'; id: string } | { kind: 'scxReport'; r: E.ScenarioDecisionReport } | { kind: 'election'; n: E.ElectionNight } | { kind: 'briefing' } | { kind: 'paywall' };
/** Build 5: exactly four KPI boxes per screen width (no half-cut box at the edge on any iPhone); swipe for the rest. */
/** Build 7: iPad and wide windows get a centered phone-width column, matching the 560 pt cap used by the KPI strip and map. */
const COLUMN_MAX = 560;
const KPI_W = () => Math.floor((Math.min(Dimensions.get('window').width, 560) - 28 - 18) / 4);
const TOP_KPIS: E.MetricKey[] = ['approval', 'economy', 'partyUnity', 'congressSupport', 'gdpGrowth', 'jobs', 'inflation', 'deficit', 'debt', 'interestRate', 'cyber', 'stability', 'intel'];
const SHORT: Partial<Record<E.MetricKey, string>> = { partyUnity: 'app.unity', congressSupport: 'app.congress', gdpGrowth: 'app.growth', interestRate: 'app.rate', jobs: 'app.jobless' };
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
  return <View><CapitolArt w={w} /><Animated.View style={{ position: 'absolute', left: 14, top: 14, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }, { rotate: '-8deg' }], opacity: a }}><View style={{ borderWidth: 3, borderColor: '#B8292F', paddingHorizontal: 10, paddingVertical: 4, backgroundColor: K.paper }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#B8292F', fontWeight: '900', letterSpacing: isCjkLocale() ? 0 : 2, fontSize: 13 }}>{t('app.top_secret_eyes_only')}</Text></View></Animated.View></View>;
}
function Links({ open }: { open: (u: string) => void }) { return (<View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>{([[t('app.privacy_policy'), PRIVACY_URL], [t('app.terms_of_use'), TERMS_URL], [t('app.apple_eula'), EULA_URL]] as const).map(([l, u]) => <Pressable key={l} accessibilityRole="link" onPress={() => open(u)} style={{ padding: 10, minHeight: 44, justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 13, textDecorationLine: 'underline' }}>{l}</Text></Pressable>)}</View>); }

export default function App() {
  useLocale(); // re-render the whole tree when the language changes
  const { width } = useWindowDimensions(); const W = Math.min(width, 560);
  const [g, setG] = useState<GameState | null>(null); const [, setTick] = useState(0); const bump = () => setTick((x) => x + 1);
  const [screen, setScreen] = useState<'title' | 'setup'>('title'); const [tab, setTab] = useState<Tab>('desk'); const [seg, setSeg] = useState<GovSeg>('Budget'); const [overlay, setOverlay] = useState<Overlay>(null);
  const [msg, setMsg] = useState(''); const [sel, setSel] = useState<string | undefined>(); const [filter, setFilter] = useState<'All' | 'Urgent' | 'Memos'>('All'); const [mapMode, setMapMode] = useState<MapColorMode>('poll');
  const [profile, setProfile] = useState<E.PresidentProfile>(E.defaultProfile()); const [party, setParty] = useState<PartyId>('D'); const [home, setHome] = useState('PA'); const [diff, setDiff] = useState<Difficulty>('accessible'); const [stateOpen, setStateOpen] = useState(false); const [moreWays, setMoreWays] = useState(false);
  const [slots, setSlots] = useState<(E.SlotMeta | null)[]>([]); const [ent, setEnt] = useState<E.Entitlements>(E.FREE_ENTITLEMENTS); const [price, setPrice] = useState<string | null>(null); const [cloudMsg, setCloudMsg] = useState(t('app.not_synced_yet')); const [banner, setBanner] = useState(''); const [showAllAch, setShowAllAch] = useState(false); const [showAllBills, setShowAllBills] = useState(false);
  const [sheet, setSheet] = useState<SheetSpec | null>(null); const [morePage, setMorePage] = useState<null | 'scenarios' | 'settings' | 'world'>(null); const [scenarioPick, setScenarioPick] = useState<E.ScenarioPackId | null>(null);
  const [settings, setSettings] = useState<E.AppSettings>(E.DEFAULT_SETTINGS); const [prices, setPrices] = useState<Record<string, string | null>>({});
  const [promptState, setPromptState] = useState<E.UpgradePromptState>(E.EMPTY_PROMPT_STATE); const [upgrade, setUpgrade] = useState<E.UpgradeMilestone | null>(null); const [pwReason, setPwReason] = useState<string | null>(null); const [peek, setPeek] = useState<E.ScenarioPackId | null>(null);
  const [growth, setGrowth] = useState<GR.GrowthState | null>(null); const growthRef = useRef<GR.GrowthState | null>(null);
  const [growthReady, setGrowthReady] = useState(false); const [slotsReady, setSlotsReady] = useState(false); const [offerOpen, setOfferOpen] = useState(false); const [notifDenied, setNotifDenied] = useState(false);
  const [guide, setGuide] = useState<OB.GuideState>(OB.defaultGuide()); const guideRef = useRef<OB.GuideState>(OB.defaultGuide()); const [guideReady, setGuideReady] = useState(false); const guideStartedSent = useRef(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [mandateOpen, setMandateOpen] = useState<null | 'voters' | 'endings' | 'delegation' | 'address' | 'press'>(null);
  const mandateOpenRef = useRef(false); mandateOpenRef.current = mandateOpen !== null;
  const [multiplayer, setMultiplayer] = useState<{ mode: MultiplayerMode; incoming?: string; key: number } | null>(null);
  const multiplayerRef = useRef(false); multiplayerRef.current = multiplayer !== null;
  const [limitedEvent, setLimitedEvent] = useState<{ id: string; key: number } | null>(null);
  const limitedEventRef = useRef(false); limitedEventRef.current = limitedEvent !== null;
  const legacyOpenRef = useRef(false); legacyOpenRef.current = legacyOpen;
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
    if (p.notificationsEnabled !== undefined || p.reminderHour !== undefined) { if (n.notificationsEnabled) { const rt = localizedReminderText(gRef.current); const perm = await notificationPermission(); const action = GR.settingsEnableAction(perm);
        if (action === 'open_settings') { setNotifDenied(true); toast(t('app.notifications_are_off_for_president_sim')); const m = { ...n, notificationsEnabled: false }; setSettings(m); E.saveSettings(asyncStorageAdapter, m); return; }
        const onlyHour = p.notificationsEnabled === undefined && settings.notificationsEnabled;
        const r = onlyHour || action === 'schedule' ? ((await scheduleDailyReminder(n.reminderHour, rt.title, rt.body)) ? 'scheduled' : 'unavailable') : await enableDailyReminder(n.reminderHour, rt.title, rt.body);
        if (!onlyHour && action === 'ask_system' && (r === 'scheduled' || r === 'denied')) updateGrowth((x) => GR.recordNotificationPermission(x, r === 'scheduled', Date.now(), 'settings'));
        if (r === 'scheduled') { setNotifDenied(false); updateGrowth((x) => GR.setRemindersEnabled(x, true)); }
        if (r === 'denied') { toast(t('app.notifications_are_off_for_president_sim')); const m = { ...n, notificationsEnabled: false }; setSettings(m); E.saveSettings(asyncStorageAdapter, m); } else toast(r === 'scheduled' ? ((n.reminderHour < 12) ? t('app.daily_briefing_reminder_set_for_a', { p1: ((n.reminderHour % 12) || 12) }) : t('app.daily_briefing_reminder_set_for_p', { p1: ((n.reminderHour % 12) || 12) })) : t('app.reminders_work_in_the_ios_app')); } else { disableDailyReminder(); updateGrowth((x) => GR.setRemindersEnabled(x, false)); } } };
  const doBuyPack = async (id: E.ScenarioPackId | 'bundle') => { const r = await E.buyScenarioPack(store, asyncStorageAdapter, id); if (r.result === 'purchased') trackGrowth('purchase', { product: id === 'bundle' ? 'scenario_bundle' : 'scenario_' + id }); setEnt(r.ent); if (r.result === 'purchased') setPeek(null); toast(r.result === 'purchased' ? t('app.scenario_unlocked_enjoy') : r.result === 'unavailable' ? t('app.the_app_store_is_not_available') : r.result === 'cancelled' ? t('app.purchase_canceled') : t('app.purchase_could_not_be_completed')); if (r.result === 'purchased') FX.success(); };
  const shareElection = async (n: E.ElectionNight) => { const s = gRef.current; if (!s) return; trackGrowth('share_tap', { placement: 'election' }); try { await Share.share({ message: GR.withShareLink(GR.electionShareText(n, E.profileOf(s).lastName), 'election') }); } catch { toast(t('app.sharing_is_not_available_here')); } };
  const doShare = async () => { const s = gRef.current; if (!s) return; const card = localizedLegacyShareCard(s); trackGrowth('share_tap', { placement: 'legacy' }); try { await Share.share({ message: GR.withShareLink(card.text + '\n' + APP_STORE_LINK, 'legacy'), title: card.title }); } catch { toast(t('app.sharing_is_not_available_here')); } };
  const doRate = () => openLink('https://apps.apple.com/app/id' + (E.SUPPORT.appStoreId || '6846552727') + '?action=write-review');
  /** Positive peaks only queue the milestone; the guarded effect below decides whether Apple's native prompt may be requested. */
  const maybeRate = async () => { const s = gRef.current; if (s && GR.reviewMilestoneReached(s)) updateGrowth((x) => GR.markReviewMilestone(x)); };
  const doContact = () => { Linking.openURL('mailto:' + E.SUPPORT.email + '?subject=' + encodeURIComponent(t('app.president_sim_support_1_0_0'))).catch(() => toast(t('app.email_us_at', { p1: E.SUPPORT.email }))); };
  const doCopy = async () => { try { const nav = (globalThis as { navigator?: { clipboard?: { writeText(loc: string): Promise<void> } } }).navigator; if (nav?.clipboard) { await nav.clipboard.writeText(E.SUPPORT.email); toast(t('app.copied', { p1: E.SUPPORT.email })); } else { await Share.share({ message: E.SUPPORT.email }); } } catch { toast(E.SUPPORT.email); } };
  const settingsPanel = (inGame: boolean) => <><Section title={t('app.settings')} mt={4} /><SettingsPanel s={settings} set={updateSettings} diff={inGame && gRef.current ? E.DIFFICULTY_LABEL[gRef.current.settings.difficulty] : undefined} preview={SCENARIO_PREVIEW} notifDeniedNote={notifDenied ? t('app.notifications_are_off_for_president_sim_2') : null} onOpenSystemSettings={() => { openSystemSettings(); }} notifNote={nativeAvailable() ? t('app.one_local_reminder_a_day_at') : t('app.available_in_the_ios_app')} onRestore={doRestore} onReset={() => { E.deleteSlot(asyncStorageAdapter, 'autosave'); setG(null); setScreen('title'); toast(t('app.autosave_cleared')); }} onRate={doRate} onShare={inGame ? doShare : undefined} onLegal={(d) => setSheet({ kind: 'legal', doc: d })} onContact={doContact} onCopyEmail={doCopy} onGameCenter={async () => { const ok = await openGameCenterDashboard('default'); if (!ok) toast(t('app.sign_in_to_game_center_in')); }} /><EmailUpdatesSettings track={trackGrowth} /></>;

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
  const store = useMemo(() => getPurchaseAdapter(), []);
  const [storefront, setStorefront] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const refresh = () => { void loadStorefront().then((code) => { if (active) setStorefront(code); }).catch(() => { if (active) setStorefront(null); }); };
    refresh();
    return () => { active = false; };
  }, []);
  const cloud = useMemo(() => getCloud(), []);
  useEffect(() => { E.loadPromptState(asyncStorageAdapter).then((s) => { session.current.loaded = true; promptRef.current = s; setPromptState(s); });
    E.loadSettings(asyncStorageAdapter).then(setSettings); void loadLocalePreference(asyncStorageAdapter); store.prices?.(E.ALL_PRODUCT_IDS).then(setPrices).catch(() => {}); if (isGameCenterSignedIn()) setGameCenterAccessPoint(true); }, [store]);
  useEffect(() => { setGameCenterAccessPoint(screen === 'title' && !overlay && !sheet); }, [screen, overlay, sheet]);
  const fullPrice = E.displayPrice(price || prices[E.FULL_UNLOCK_PRODUCT_ID], E.FULL_UNLOCK_PRODUCT_ID, storefront);
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const scrollRef = useRef<ScrollView>(null); const gRef = useRef<GameState | null>(null); gRef.current = g;
  const toast = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 3000); };
  const syncNow = useCallback(async (manual = false) => { setCloudMsg(t('app.syncing')); const r = await E.syncAll(asyncStorageAdapter, cloud); if (r.status === 'synced') void E.updateEndingsCollection(asyncStorageAdapter).then((c) => syncEndingAchievements(c, false)).catch(() => undefined); const loc = new Date(r.at).toLocaleTimeString(); const m = r.status === 'synced' ? ((r.pulled.length) && (r.skipped.length) ? t('app.synced_at_save_s_downloaded_kept', { p1: loc, p2: r.pulled.length, count: r.pulled.length, p3: r.skipped.length }) : (r.pulled.length) && !(r.skipped.length) ? t('app.synced_at_save_s_downloaded', { p1: loc, p2: r.pulled.length, count: r.pulled.length }) : !(r.pulled.length) && (r.skipped.length) ? t('app.synced_at_kept_on_this_device', { p1: loc, p2: r.skipped.length }) : t('app.synced_at', { p1: loc })) : r.status === 'unavailable' ? t('app.icloud_is_not_available_sign_in') : t('app.sync_paused_your_saves_stay_safe'); setCloudMsg(m); if (r.status === 'synced') { E.loadEntitlements(asyncStorageAdapter).then(setEnt); E.listSlots(asyncStorageAdapter).then(setSlots); } if (manual) toast(m); }, [cloud]);
  useEffect(() => { syncNow(false); E.loadEntitlements(asyncStorageAdapter).then(setEnt); store.priceLabel().then(setPrice).catch(() => setPrice(null)); }, [store, syncNow]);
  useEffect(() => { E.listSlots(asyncStorageAdapter).then((x) => { setSlots(x); setSlotsReady(true); }).catch(() => setSlotsReady(true)); }, [g, tab]);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [tab, seg, overlay]);
  useEffect(() => { const sub = AppState.addEventListener('change', (st) => { if (st !== 'active' && gRef.current) { E.saveSlot(asyncStorageAdapter, 'autosave', gRef.current); if (settingsRef.current.notificationsEnabled) { const rt = localizedReminderText(gRef.current); rescheduleDailyReminder(settingsRef.current.reminderHour, rt.title, rt.body); } }
    if (st === 'active') updateGrowth((x) => GR.resumeSession(x, Date.now())); else updateGrowth((x) => GR.touch(x, Date.now()));
    syncNow(false); }); return () => sub.remove(); }, [syncNow]);

  // ---------- Growth standard: timed reminder offer, guarded review prompt, deep links ----------
  const growthCtx = () => {
    const cur = growthRef.current; const s = gRef.current;
    const purchasingNow = overlayRef.current?.kind === 'paywall' || !!peekRef.current;
    const onboarding = !s;
    const offerDue = !!cur && GR.shouldOfferNotifications(cur, { now: Date.now(), onboarding, busy: mandateOpenRef.current || limitedEventRef.current || multiplayerRef.current || dailyOpenRef.current || legacyOpenRef.current || !!overlayRef.current || !!sheetRef.current || !!banner, purchasing: purchasingNow, onDesk: tabRef.current === 'desk' });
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
    const loc = setTimeout(() => {
      const { cur, offerDue } = growthCtx();
      if (!cur || !offerDue || offerCounted.current) return;
      offerCounted.current = true; setOfferOpen(true);
      updateGrowth((x) => GR.recordNotificationOffer(x, Date.now()));
    }, 1200);
    return () => clearTimeout(loc);
  }, [growthReady, growth, g, tab, overlay, sheet, offerOpen, settings.notificationsEnabled]);
  useEffect(() => { offerCounted.current = false; }, [growth?.sessions]);

  const acceptReminderOffer = async () => {
    setOfferOpen(false);
    const rt = localizedReminderText(gRef.current);
    const r = await enableDailyReminder(settings.reminderHour, rt.title, rt.body);
    if (r === 'scheduled' || r === 'denied') updateGrowth((x) => GR.recordNotificationPermission(x, r === 'scheduled', Date.now(), 'card'));
    if (r === 'scheduled') { const m = { ...settingsRef.current, notificationsEnabled: true }; setSettings(m); E.saveSettings(asyncStorageAdapter, m); setNotifDenied(false); toast(((m.reminderHour < 12) ? t('app.daily_briefing_reminder_set_for_a', { p1: ((m.reminderHour % 12) || 12) }) : t('app.daily_briefing_reminder_set_for_p', { p1: ((m.reminderHour % 12) || 12) }))); }
    else if (r === 'denied') { setNotifDenied(true); toast(t('app.notifications_are_off_for_president_sim')); }
    else toast(t('app.reminders_work_in_the_ios_app'));
  };
  const dismissReminderOffer = () => { setOfferOpen(false); updateGrowth((x) => GR.declineNotificationOffer(x, Date.now())); toast(t('app.no_problem_you_can_turn_it')); };

  // Native review prompt (Apple decides whether it appears). Never before the 3rd session, during setup, a purchase, a crisis or an open modal.
  useEffect(() => {
    if (!growthReady || !g) return;
    const loc = setTimeout(() => {
      const { cur, s, purchasingNow, onboarding, offerDue } = growthCtx();
      if (!cur || !s || offerOpen) return;
      if (!GR.canRequestReview(cur, { now: Date.now(), onboarding, purchasing: purchasingNow || !!upgrade, busy: mandateOpenRef.current || limitedEventRef.current || multiplayerRef.current || dailyOpenRef.current || legacyOpenRef.current || !!overlayRef.current || !!sheetRef.current || !!upgrade, crisis: GR.reviewCrisisBlock(s), notificationOfferDue: offerDue })) return;
      updateGrowth((x) => GR.recordReviewRequest(x, Date.now()));
      setTimeout(() => { requestReview().catch(() => undefined); }, 600);
    }, 1800);
    return () => clearTimeout(loc);
  }, [growthReady, growth, g, g?.turn, tab, overlay, sheet, upgrade, peek, offerOpen]);

  // Incoming links, cold start and warm, applied only after saved slots are known. A link never starts, replaces or overwrites a game.
  const applyLink = async (url: string) => {
    const limited = parseDebateLink(url);
    if (mandateOpen === 'press' && (limited || isChallengeLink(url) || GR.parseDeepLink(url).route !== 'home')) {
      mandateOpenRef.current = false;
      setMandateOpen(null);
    }
    if (limited) {
      updateGrowth((x) => GR.track(x, 'deep_link_open', Date.now(), { route: 'limited-event' }));
      dailyOpenRef.current = false; setDailyOpen(false); setLegacyOpen(false);
      setOverlay(null); setSheet(null); setPeek(null); setUpgrade(null);
      multiplayerRef.current = false; setMultiplayer(null);
      limitedEventRef.current = true;
      // event/state-of-the-union and event/debate-<date>; unmatched links open the Debate Night hub.
      setLimitedEvent({ id: resolveDebateLink(limited, Date.now()), key: Date.now() });
      setGameCenterAccessPoint(false);
      return;
    }
    limitedEventRef.current = false; setLimitedEvent(null);
    if (isChallengeLink(url)) {
      updateGrowth((x) => GR.track(x, 'deep_link_open', Date.now(), { route: 'head-to-head' }));
      dailyOpenRef.current = false; setDailyOpen(false); setLegacyOpen(false);
      setOverlay(null); setSheet(null); setPeek(null); setUpgrade(null);
      multiplayerRef.current = true;
      setMultiplayer({ mode: 'h2h', incoming: url, key: Date.now() });
      setGameCenterAccessPoint(false);
      return;
    }
    const r = GR.parseDeepLink(url);
    updateGrowth((x) => GR.track(x, 'deep_link_open', Date.now(), { route: GR.routeName(r) }));
    if (r.route === 'home') return;
    const closeAll = () => { multiplayerRef.current = false; setMultiplayer(null); dailyOpenRef.current = false; setDailyOpen(false); setLegacyOpen(false); setOverlay(null); setSheet(null); setPeek(null); setUpgrade(null); setMorePage(null); };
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
      case 'achievements': setTab('more'); openGameCenterDashboard('achievements').then((ok) => { if (!ok) toast(t('app.sign_in_to_game_center_in_2')); }).catch(() => undefined); break;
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

  const emailState = useEmailUpdates();
  useEffect(() => { void emailUpdates.retryOnLaunch(); }, []);
  const emailShownSession = useRef(0);
  const [emailNow, setEmailNow] = useState(() => Date.now());
  useEffect(() => {
    if (!emailState || emailState.subscribed || emailState.snoozeUntil <= Date.now()) { setEmailNow(Date.now()); return; }
    const refresh = () => setEmailNow(Date.now());
    refresh();
    const timer = setTimeout(refresh, Math.min(emailState.snoozeUntil - Date.now() + 50, 2147483647));
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refresh(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [emailState]);
  const emailCardVisible = growthReady && !!g && tab === 'desk' && !overlay && !sheet && !upgrade && !peek && !offerOpen && !guideShown
    && (shouldOfferEmail(growth, emailState, Math.max(emailNow, Date.now())) || emailUpdates.showCompletion());
  useEffect(() => {
    if (!emailCardVisible || !growth || emailShownSession.current === growth.sessions) return;
    emailShownSession.current = growth.sessions;
    trackGrowth('email_signup_shown', { placement: 'card' });
  }, [emailCardVisible, growth?.sessions]);
  const dismissEmailCard = () => {
    if (emailUpdates.showCompletion()) { void emailUpdates.closeCompletion(); return; }
    trackGrowth('email_signup_dismissed', { placement: 'card' });
    void emailUpdates.dismiss();
  };

  const openLink = (u: string) => { Linking.openURL(u).catch(() => toast(t('app.could_not_open_the_link_visit', { p1: u }))); };
  const lazyGameCenterAfterAchievement = () => { (async () => {
    if (isGameCenterSignedIn()) return;
    let tried = false; try { tried = (await asyncStorageAdapter.getItem(OB.GAME_CENTER_TRIED_KEY)) === '1'; } catch { tried = false; }
    if (!OB.shouldAuthenticateGameCenter('achievement', tried)) return;
    try { await asyncStorageAdapter.setItem(OB.GAME_CENTER_TRIED_KEY, '1'); } catch { /* ignore */ }
    const ok = await authenticateGameCenterForAchievement();
    const cur = gRef.current; if (ok && cur) { syncGameCenter(cur).catch(() => undefined); }
    if (ok) await E.updateEndingsCollection(asyncStorageAdapter).then((c) => syncEndingAchievements(c, false)).catch(() => undefined);
  })().catch(() => undefined); };
  const flushAchievements = () => { const s = gRef.current; if (!s?.newAchievements?.length) return; const ids = s.newAchievements.splice(0); lazyGameCenterAfterAchievement(); const titles = ids.map((id) => (() => { const a = E.ACHIEVEMENTS.find((a) => a.id === id); return a ? localizedAchievement(a).title : undefined; })()).filter(Boolean); setBanner(t('app.achievement_unlocked', { p1: titles.join(', ') })); FX.success(); setTimeout(() => setBanner(''), 2500); E.recordLifetime(asyncStorageAdapter, ids); };
  const doBuy = async () => { const r = await E.buyFullGame(store, asyncStorageAdapter); if (r.result === 'purchased') trackGrowth('purchase', { product: 'full_unlock' }); setEnt(r.ent); if (gRef.current) E.applyEntitlements(gRef.current, r.ent); toast(r.result === 'purchased' ? t('app.full_game_unlocked_thank_you') : r.result === 'unavailable' ? t('app.the_app_store_is_not_available_2') : r.result === 'cancelled' ? t('app.purchase_canceled') : t('app.purchase_could_not_be_completed')); if (r.ent.fullUnlock) { setOverlay(null); setUpgrade(null); syncNow(false); } };
  const doRestore = async () => { const r = await E.restorePurchases(store, asyncStorageAdapter); setEnt(r.ent); if (gRef.current) E.applyEntitlements(gRef.current, r.ent); toast(r.result === 'restored' ? t('app.purchase_restored') : r.result === 'unavailable' ? t('app.the_app_store_is_not_available') : r.result === 'nothing-to-restore' ? t('app.no_previous_purchase_found_for_this') : t('app.restore_failed')); };
  const exportSave = async () => { if (!g) return; try { const uri = (FileSystem.documentDirectory ?? '') + 'president-save-' + g.year + '.json'; await FileSystem.writeAsStringAsync(uri, E.serialize(g)); if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/json' }); else toast(t('app.saved_to', { p1: uri })); } catch { toast(t('app.export_failed')); } };
  const importSave = async () => { try { const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true }); if (r.canceled || !r.assets?.length) return; setG(E.deserialize(await FileSystem.readAsStringAsync(r.assets[0].uri))); setTab('desk'); toast(t('app.save_imported')); } catch (e) { toast(t('app.import_failed', { p1: ((e as Error)?.message ?? '') })); } };
  const advance = () => { const s = gRef.current; if (!s) return; if (E.legacyPending(s)) { openLegacy(); return; } if (s.gameOver) { setTab('desk'); return; } E.applyEntitlements(s, ent); if (E.freeLimitReached(s)) { openPaywall(); return; } const legacyBefore = s.dynasty?.terms.length ?? 0; E.enableLegacyMode(s); const rep = E.nextMonth(s); const legacyEnded = (s.dynasty?.terms.length ?? 0) > legacyBefore; if (legacyEnded && (ent.fullUnlock || s.gameOver)) setLegacyOpen(true); if (s.office === 'president' && s.monthsAsPresident >= 1) trackGrowth('month_1_completed'); if (s.office === 'president' && s.monthsAsPresident >= 3) trackGrowth('month_3_completed'); flushAchievements(); syncGameCenter(s).catch(() => undefined); E.saveSlot(asyncStorageAdapter, 'autosave', s); if (rep.election) { setOverlay({ kind: 'election', n: rep.election }); FX.success(); } else if (E.transitionDue(s) && !E.ensureTransition(s)?.seen) { setTab('desk'); setSheet({ kind: 'transition' }); } else { setTab('desk'); const top = rep.deltas.find((d) => d.key === 'approval'); toast(E.hud(s).dateLabel + (top ? ((top.delta > 0) ? t('app.approval', { p1: top.delta }) : t('app.approval_2', { p1: top.delta })) : '') + (s.inbox.length ? t('app.on_your_desk', { p1: s.inbox.length }) : '')); } bump(); };
  const startPresidency = (useDefaults = false) => { if (useDefaults) { setProfile(E.defaultProfile()); setParty('D'); setHome('PA'); setDiff('accessible'); setScenarioPick(null); } if (!useDefaults && E.isDifficultyLocked(ent, diff)) { openPaywall(true, t('app.hardcore_crisis_mode_is_part_of')); return; } const s = useDefaults ? E.inaugurate({ profile: E.defaultProfile(), party: 'D', homeState: 'PA', difficulty: 'accessible', seed: Math.floor(Math.random() * 1e9), fullGameUnlocked: ent.fullUnlock }) : E.inaugurate({ profile, party, homeState: home, difficulty: diff, seed: Math.floor(Math.random() * 1e9), fullGameUnlocked: ent.fullUnlock }); if (!useDefaults && scenarioPick && E.isPackUnlocked(ent, scenarioPick, { preview: SCENARIO_PREVIEW })) E.startScenarioPack(s, scenarioPick); trackGrowth('oath_taken'); setG(s); setTab('desk'); setOverlay(null); FX.success(); updateGrowth((x) => GR.markOnboardingComplete(x, Date.now())); syncGameCenter(s).catch(() => undefined); E.saveSlot(asyncStorageAdapter, 'autosave', s); };
  const P = (s: string) => (g ? E.personalize(g, s) : s);

  const Paywall = () => (<View style={{ padding: 16 }}>
    <View style={{ alignItems: 'center', marginTop: 8 }}><Seal profile={g ? E.profileOf(g) : profile} size={84} /></View>
    <T s={30} serif b c={K.gold} center mt={12}>{t('app.unlock_the_full_game')}</T>
    <Card bar={K.brass}><Caps c={K.brass}>{t('app.headline_feature', { p1: E.CAREER_BADGE })}</Caps><T s={18} serif b mt={2}>{t('app.the_career_climb')}</T><T s={13} c={K.sub} mt={4}>{t('app.citizen_congress_senate_or_governor_the')}</T></Card>
    <T s={15} c={K.sub} center mt={6}>{pwReason ?? (g && E.freeLimitReached(g) ? t('app.your_first_two_years_are_done') : t('app.your_first_two_years_in_office'))}</T>
    <Card>{E.UNLOCK_VALUE.map((v) => <View key={v} style={{ flexDirection: 'row', alignItems: 'flex-start', marginVertical: 5 }}><View style={{ marginTop: 2 }}><Icon name="check" size={16} color={K.gold} /></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, marginLeft: 10, flex: 1, lineHeight: 21 }}>{v}</Text></View>)}</Card>
    <Btn testID="buy" label={ent.fullUnlock ? t('app.unlocked_thank_you') : ((fullPrice) ? t('app.unlock_full_game_2', { p1: fullPrice }) : t('app.unlock_full_game'))} disabled={ent.fullUnlock} onPress={doBuy} />
    <Btn kind="ghost" testID="paywall-restore" label={t('app.restore_purchases')} onPress={doRestore} /><Btn kind="quiet" testID="paywall-dismiss" label={t('app.not_now')} onPress={() => setOverlay(null)} />
    <T s={12} c={K.faint} center mt={10}>{((fullPrice) ? t('app.one_time_purchase_of_non_consumable', { p1: fullPrice }) : t('app.one_time_purchase_the_app_store'))}</T>
    <Card bar={K.ink}><Caps>{t('app.optional_add_on_missions')}</Caps><T s={13} c={K.sub} mt={4}>{t('app.three_scenario_packs_with_their_own')}</T>
      {E.ALL_PACKS.map((id) => { const sp = localizeScenarioPack(id, E.SCENARIO_PACKS[id]); const has = E.isPackUnlocked(ent, id, { preview: SCENARIO_PREVIEW }); return <Pressable key={id} testID={'paywall-pack-' + id} accessibilityRole="button" onPress={() => { if (!has) setPeek(id); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderColor: K.border, minHeight: 48 }}><View style={{ flex: 1, marginRight: 8 }}><T s={15} b>{sp.title}</T><T s={12} c={K.sub}>{sp.subtitle}</T></View><Chip tone={has ? 'green' : 'ink'} label={has ? t('app.owned') : localizedPackPrice(prices, sp.productId, E.FALLBACK_PRICES, E.priceFor)} /></Pressable>; })}
      {!E.ALL_PACKS.every((x) => (ent.scenarioPacks ?? []).includes(x)) ? <Pressable testID="paywall-bundle" accessibilityRole="button" onPress={() => doBuyPack('bundle')} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, borderWidth: 2, borderColor: K.gold, borderRadius: 12, padding: 12 }}><View style={{ flex: 1, marginRight: 8 }}><View style={{ flexDirection: 'row' }}><Chip tone="gold" label={t('app.best_value')} /></View><T s={15} b mt={2}>{t('app.all_three_scenarios')}</T></View><T s={16} b c={K.gold}>{localizedPackPrice(prices, E.SCENARIO_BUNDLE_PRODUCT, E.FALLBACK_PRICES, E.priceFor)}</T></Pressable> : null}</Card>
    <Links open={openLink} /></View>);
  const modals = <>{upgrade && !ent.fullUnlock ? <UpgradePrompt milestone={upgrade} g={g} price={fullPrice} onUnlock={() => { session.current.paywall = true; doBuy(); }} onSeeAll={() => openPaywall()} onDismiss={() => setUpgrade(null)} /> : null}
    {peek ? <ScenarioPeek id={peek} prices={prices} ownedAll={E.ALL_PACKS.every((x) => (ent.scenarioPacks ?? []).includes(x))} buy={doBuyPack} restore={doRestore} onClose={() => setPeek(null)} links={<Links open={openLink} />} /> : null}</>;
  useEffect(() => { if (!g || limitedEvent || multiplayer || dailyOpen || legacyOpen || overlay || sheet || upgrade || peek || ent.fullUnlock) return; const loc = setTimeout(() => { if (!session.current.loaded) return; const today = E.dayKey(new Date()); const m = E.nextUpgradePrompt(gRef.current, promptRef.current, { fullUnlock: ent.fullUnlock, sessionShown: session.current.shown, paywallSeenThisSession: session.current.paywall, today }); if (m) { session.current.shown = true; setPS(E.markPromptShown(promptRef.current, m, today)); setUpgrade(m); } }, 900); return () => clearTimeout(loc); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, g?.turn, g?.stats?.lawsPassed, g?.budgetPassedYear, overlay, sheet, upgrade, peek, ent.fullUnlock, dailyOpen, limitedEvent]);

  // ---------- 1.1.0 Daily Crisis ----------
  const [daily, setDaily] = useState<E.DailyCrisisState | null>(null);
  const dailyRef = useRef<E.DailyCrisisState | null>(null);
  const dailyOpenRef = useRef(false);
  const [dailyToday, setDailyToday] = useState(() => E.utcDateKey());
  const dailySaves = useRef<Promise<void>>(Promise.resolve());
  const dailyPurchaseBusy = useRef(false);
  const dailyGameCenterPending = useRef(false);
  const dailyAuthBusy = useRef(false);
  const dailyLocale = useLocale();
  const changeDaily = (next: E.DailyCrisisState) => {
    dailyRef.current = next; setDaily(next);
    dailySaves.current = dailySaves.current.then(() => E.saveDailyState(asyncStorageAdapter, next)).catch(() => undefined);
  };
  const patchDaily = (patch: Partial<E.DailyCrisisState>) => {
    if (dailyRef.current) changeDaily({ ...dailyRef.current, ...patch });
  };
  const reportDaily = async (allowSignIn = false) => {
    try {
      if (!dailyRef.current?.played) return;
      if (!isGameCenterSignedIn() && allowSignIn && Platform.OS === 'ios' && !dailyAuthBusy.current) {
        dailyAuthBusy.current = true;
        try {
          const tried = (await asyncStorageAdapter.getItem(OB.GAME_CENTER_TRIED_KEY).catch(() => null)) === '1';
          if (OB.shouldAuthenticateGameCenter('achievement', tried)) {
            await asyncStorageAdapter.setItem(OB.GAME_CENTER_TRIED_KEY, '1').catch(() => undefined);
            await authenticateGameCenterForAchievement();
          }
        } finally { dailyAuthBusy.current = false; }
      }
      if (isGameCenterSignedIn() && dailyRef.current) {
        const latest = dailyRef.current;
        await syncDailyCrisisGameCenter(latest, E.bestScoreFor(latest, E.utcDateKey()), false);
      }
    } catch { /* Game Center never interrupts play. */ }
  };
  useEffect(() => {
    let active = true;
    void E.loadDailyState(asyncStorageAdapter).then((s) => {
      if (!active) return;
      dailyRef.current = s; setDaily(s);
      void reportDaily(false);
    });
    const refresh = () => setDailyToday(E.utcDateKey());
    const timer = setInterval(refresh, 30000);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') { refresh(); void reportDaily(false); }
    });
    return () => { active = false; clearInterval(timer); sub.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dailyLoaded = daily !== null;
  useEffect(() => {
    const s = dailyRef.current;
    if (!dailyLoaded || !s?.reminderEnabled) return;
    void rescheduleDailyCrisisReminder(s.reminderHour, t('daily.notification_title'), t('daily.notification_body'));
  }, [dailyLoaded, dailyLocale]);
  const openDaily = () => {
    if (!dailyRef.current) return;
    setDailyToday(E.utcDateKey());
    dailyOpenRef.current = true; setDailyOpen(true); setGameCenterAccessPoint(false);
    if (!prices[E.CHALLENGE_PASS_PRODUCT_ID]) void store.prices?.([E.CHALLENGE_PASS_PRODUCT_ID]).then((p) => setPrices((old) => ({ ...old, ...p }))).catch(() => undefined);
  };
  const closeDaily = () => {
    dailyOpenRef.current = false; setDailyOpen(false);
    setGameCenterAccessPoint(screen === 'title' && !overlay && !sheet);
    const pending = dailyGameCenterPending.current;
    dailyGameCenterPending.current = false;
    void reportDaily(pending);
  };
  const dailyPass = E.hasChallengePass(ent);
  const dailyCard = daily ? <DailyGoalCard state={daily} today={dailyToday} hasPass={dailyPass} onOpen={openDaily} /> : null;
  const doBuyChallengePass = async () => {
    if (dailyPurchaseBusy.current) return;
    dailyPurchaseBusy.current = true;
    try {
      const r = await E.buyChallengePass(store, asyncStorageAdapter);
      setEnt(r.ent);
      if (r.result === 'purchased') { trackGrowth('purchase', { product: 'challenge_pass' }); FX.success(); void syncNow(false); }
      toast(r.result === 'purchased' ? t('daily.purchased') : r.result === 'unavailable' ? t('app.the_app_store_is_not_available') : r.result === 'cancelled' ? t('app.purchase_canceled') : t('app.purchase_could_not_be_completed'));
    } catch { toast(t('app.purchase_could_not_be_completed')); }
    finally { dailyPurchaseBusy.current = false; }
  };
  const doRestoreDaily = async () => {
    if (dailyPurchaseBusy.current) return;
    dailyPurchaseBusy.current = true;
    try { await doRestore(); }
    finally { dailyPurchaseBusy.current = false; }
  };
  const shareDaily = async (text: string) => {
    trackGrowth('share_tap', { placement: 'daily_crisis' });
    try { await Share.share({ title: t('daily.title'), message: text.includes(APP_STORE_LINK) ? text : text + '\n' + APP_STORE_LINK }); }
    catch { toast(t('app.sharing_is_not_available_here')); }
  };
  const completeDaily = (outcome: E.StreakOutcome) => {
    setDailyToday(E.utcDateKey());
    FX.success();
    if (outcome.state.played === 1 && !outcome.state.reminderAsked) updateGrowth((x) => GR.recordNotificationOffer(x, Date.now()));
    if (isGameCenterSignedIn()) void reportDaily(false);
    else if (!outcome.state.reminderAsked && outcome.state.played === 1) dailyGameCenterPending.current = true;
    else void reportDaily(true);
  };
  const enableDailyCrisis = async (hour: number) => {
    const s = dailyRef.current;
    if (!s || s.played === 0) return 'unavailable' as const;
    const before = await notificationPermission();
    const r = await enableDailyCrisisReminder(hour, t('daily.notification_title'), t('daily.notification_body'));
    const current = dailyRef.current ?? s;
    if (r === 'scheduled') patchDaily({ reminderAsked: true, reminderEnabled: true, reminderHour: hour });
    else patchDaily({ reminderAsked: true, reminderEnabled: r === 'denied' ? false : current.reminderEnabled });
    if (r === 'scheduled' || r === 'denied') {
      if (before === 'undetermined') updateGrowth((x) => GR.recordNotificationPermission(x, r === 'scheduled', Date.now(), 'card'));
      else updateGrowth((x) => GR.setPermission(x, r === 'scheduled' ? 'granted' : 'denied'));
    }
    return r;
  };
  const dismissDailyReminder = () => {
    patchDaily({ reminderAsked: true });
    updateGrowth((x) => GR.declineNotificationOffer(x, Date.now()));
  };

  // ---------- 1.3.0: Election Night and Head-to-Head ----------
  const openMultiplayer = () => {
    multiplayerRef.current = true;
    setMultiplayer({ mode: 'hub', key: Date.now() });
    setGameCenterAccessPoint(false);
    void store.prices?.([E.ELECTION_NIGHT_PRODUCT_ID, E.CHALLENGE_PASS_PRODUCT_ID]).then((p) => setPrices((old) => ({ ...old, ...p }))).catch(() => undefined);
  };
  const multiplayerCard = <Btn kind="ghost" testID="open-multiplayer" label={mt('hub')} onPress={openMultiplayer} />;
  const limitedEventBanner = <DebateNightBanner onOpen={(id) => { limitedEventRef.current = true; setLimitedEvent({ id, key: Date.now() }); setGameCenterAccessPoint(false); }} />;
  const endingSeen = useRef<WeakMap<GameState, number>>(new WeakMap());
  const endingSignature = g?.endings?.reached.map((e) => e.id + ':' + e.turn).join('|') ?? '';
  const endingsCollection = useEndingsCollection(null);
  const endingCount = ENDING_DEFS.filter((e) => endingsCollection[e.id]).length;

  useEffect(() => {
    void E.restoreEndingsCollection(asyncStorageAdapter).then((c) => syncEndingAchievements(c, false)).catch(() => undefined);
  }, []);

  useEffect(() => {
    const cur = gRef.current;
    if (!cur) return;
    const n = cur.endings?.reached.length ?? 0;
    const prev = endingSeen.current.get(cur);
    endingSeen.current.set(cur, n);
    if (!n) return;
    void E.collectGameEndings(asyncStorageAdapter, cur).then(async (c) => {
      const added = prev !== undefined && n > prev;
      if (added) {
        const last = cur.endings!.reached[n - 1];
        const e = ENDING_DEFS.find((x) => x.id === last.id);
        if (e) toast(vt('New ending collected: {{title}}', { title: vt(e.title) }));
        trackGrowth('ending_reached', { ending: last.id });
      }
      await syncEndingAchievements(c, false);
      if (added && !isGameCenterSignedIn()) lazyGameCenterAfterAchievement();
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, endingSignature]);

  const openMandate = (which: 'voters' | 'endings' | 'delegation' | 'address' | 'press') => {
    if (which !== 'endings' && !gRef.current) return;
    if ((which === 'delegation' || which === 'address') && gRef.current) E.applyEntitlements(gRef.current, ent);
    mandateOpenRef.current = true;
    setMandateOpen(which);
    setGameCenterAccessPoint(false);
    trackGrowth('feature_open', { feature: which });
  };
  const closeMandate = useCallback(() => {
    mandateOpenRef.current = false;
    setMandateOpen(null);
    setGameCenterAccessPoint(screen === 'title' && !overlay && !sheet);
  }, [screen, overlay, sheet]);

  if (mandateOpen) {
    return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
      {mandateOpen === 'address' && g ? <NationalAddressScreen g={g} unlocked={!!ent.fullUnlock}
        onChanged={() => { flushAchievements(); void E.saveSlot(asyncStorageAdapter, 'autosave', g); bump(); }}
        onClose={closeMandate}
        onShare={() => trackGrowth('share_tap', { placement: 'national_address' })}
        onUnlock={() => { closeMandate(); openPaywall(true, nat('Included in the Full Game Unlock. Build and deliver your own national addresses.')); }} />
      : mandateOpen === 'press' && g ? <PressConferenceScreen g={g}
        onChanged={() => { void E.saveSlot(asyncStorageAdapter, 'autosave', g); bump(); }}
        onClose={closeMandate} />
      : mandateOpen === 'delegation' && g ? <DelegationScreen g={g} unlocked={!!ent.fullUnlock}
        onChanged={() => { flushAchievements(); void E.saveSlot(asyncStorageAdapter, 'autosave', g); bump(); }}
        onClose={closeMandate}
        onUnlock={() => { closeMandate(); openPaywall(true, dtg('Included in the Full Game Unlock. Choose which routine items your chief of staff handles automatically.')); }} />
      : mandateOpen === 'voters' && g ? <VotersScreen g={g}
        onChanged={() => { void E.saveSlot(asyncStorageAdapter, 'autosave', g); bump(); }}
        onClose={closeMandate} />
        : <EndingsScreen g={g} onClose={closeMandate}
          onShare={() => trackGrowth('share_tap', { placement: 'endings' })}
          onRetire={() => {
            const cur = gRef.current;
            if (!cur || !E.concludePresidency(cur)) return;
            setOverlay(null); setSheet(null); setTab('desk');
            void E.saveSlot(asyncStorageAdapter, 'autosave', cur);
            bump();
          }} />}
      {msg ? <Toast m={msg} /> : null}
    </View></SafeAreaView>);
  }

  if (limitedEvent) {
    return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
      <DebateNightScreen key={limitedEvent.key} id={limitedEvent.id}
        onShare={() => trackGrowth('share_tap', { placement: 'limited-event' })}
        onClose={() => { limitedEventRef.current = false; setLimitedEvent(null); setGameCenterAccessPoint(screen === 'title' && !overlay && !sheet); }} />
      {msg ? <Toast m={msg} /> : null}
    </View></SafeAreaView>);
  }

  if (multiplayer) {
    return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
      <MultiplayerScreen
        key={multiplayer.key}
        initial={multiplayer.mode}
        incoming={multiplayer.incoming}
        ent={ent}
        electionPrice={E.priceFor(prices, E.ELECTION_NIGHT_PRODUCT_ID)}
        passPrice={E.priceFor(prices, E.CHALLENGE_PASS_PRODUCT_ID)}
        onBuyElection={async () => { const r = await E.buyElectionNight(store, asyncStorageAdapter); setEnt(r.ent); if (r.result === 'purchased') trackGrowth('purchase', { product: 'election_night' }); return r.result; }}
        onBuyPass={async () => { const r = await E.buyChallengePass(store, asyncStorageAdapter); setEnt(r.ent); if (r.result === 'purchased') trackGrowth('purchase', { product: 'challenge_pass' }); return r.result; }}
        onRestore={doRestore}
        onShare={() => trackGrowth('share_tap', { placement: 'multiplayer' })}
        onClose={() => { multiplayerRef.current = false; setMultiplayer(null); setGameCenterAccessPoint(screen === 'title' && !overlay && !sheet); }}
      />
      {msg ? <Toast m={msg} /> : null}
    </View></SafeAreaView>);
  }

  // ---------- Daily Crisis screen (available from the title screen and the desk) ----------
  if (dailyOpen && daily) {
    return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
      <DailyCrisisScreen
        state={daily}
        today={dailyToday}
        hasPass={dailyPass}
        passPrice={localizedPackPrice(prices, E.CHALLENGE_PASS_PRODUCT_ID, E.FALLBACK_PRICES, E.priceFor, storefront)}
        onChange={changeDaily}
        onCompleted={completeDaily}
        onShare={shareDaily}
        onBuyPass={() => { void doBuyChallengePass(); }}
        onRestore={() => { void doRestoreDaily(); }}
        onEnableReminder={enableDailyCrisis}
        onDismissReminder={dismissDailyReminder}
        onDisableReminder={() => { disableDailyCrisisReminder(); patchDaily({ reminderEnabled: false }); }}
        onLeaderboards={() => { void (async () => { const ok = await openGameCenterDashboard('leaderboards'); if (!ok) toast(t('daily.game_center_unavailable')); else { dailyGameCenterPending.current = false; await reportDaily(false); } })().catch(() => toast(t('daily.game_center_unavailable'))); }}
        onClose={closeDaily}
      />
      {msg ? <Toast m={msg} /> : null}
    </View></SafeAreaView>);
  }


  // ---------- Legacy: presidential library, succession and dynasty history ----------
  const openLegacy = () => {
    const s = gRef.current; if (!s) return;
    E.applyEntitlements(s, ent);
    if (ent.fullUnlock) E.prepareLegacy(s);
    setSheet(null); setOverlay(null);
    setLegacyOpen(true); setGameCenterAccessPoint(false);
    void E.saveSlot(asyncStorageAdapter, 'autosave', s);
  };
  const closeLegacy = () => { setLegacyOpen(false); };
  const chooseLegacyInApp = (choice: E.LegacyChoice) => {
    const s = gRef.current; if (!s) return;
    E.applyEntitlements(s, ent);
    const result = E.chooseLegacy(s, choice);
    if (!result.ok) {
      if (result.reason === 'locked') { setLegacyOpen(false); openPaywall(true, dt('locked')); }
      return;
    }
    setOverlay(null); setSheet(null); setTab('desk');
    if (choice !== 'finish') setLegacyOpen(false);
    flushAchievements();
    void syncGameCenter(s).catch(() => undefined);
    E.saveSlot(asyncStorageAdapter, 'autosave', s);
    FX.success(); bump();
  };
  const shareDynasty = async (text: string) => {
    trackGrowth('share_tap', { placement: 'legacy' });
    try { await Share.share({ title: dt('shareTitle'), message: GR.withShareLink(text + '\n' + APP_STORE_LINK, 'legacy') }); }
    catch { toast(t('app.sharing_is_not_available_here')); }
  };
  const legacyCard = g && (g.dynasty?.pending || g.dynasty?.closed || (g.gameOver && g.monthsAsPresident > 0)) ? (
    <Card bar={K.brass}>
      <Caps c={K.brass}>{dt('title')}</Caps>
      {g.dynasty?.pending ? <T s={15} mt={6}>{dt('pending')}</T>
        : g.dynasty?.closed ? <T s={15} mt={6}>{dt('closed')}</T>
        : ent.fullUnlock ? <T s={15} mt={6}>{dt('dynastyScore') + ': ' + E.dynastyScore(g)}</T>
        : <T s={15} mt={6}>{dt('intro')}</T>}
      {g.dynasty?.pending && g.endings?.reached.length ? <Btn small kind="quiet" testID="legacy-endings" label={vt('Endings Gallery')} onPress={() => openMandate('endings')} /> : null}
      <Btn small kind={g.dynasty?.pending ? 'primary' : 'ghost'} testID="open-dynasty" label={dt('open')} onPress={openLegacy} />
    </Card>
  ) : null;

  if (legacyOpen && g) {
    return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
      <DynastyScreen
        g={g}
        unlocked={E.legacyUnlocked(ent)}
        onChoose={chooseLegacyInApp}
        onUnlock={() => { setLegacyOpen(false); openPaywall(true, dt('locked')); }}
        onShare={(text) => { void shareDynasty(text); }}
        onGameCenter={() => { void (async () => { const ok = await openGameCenterDashboard('leaderboards'); if (!ok) toast(t('daily.game_center_unavailable')); else await syncGameCenter(g); })().catch(() => toast(t('daily.game_center_unavailable'))); }}
        onClose={closeLegacy}
      />
      {msg ? <Toast m={msg} /> : null}
    </View></SafeAreaView>);
  }

  // ---------- Title ----------
  if (!g && screen === 'title') { const auto = slots.find((m) => m?.slot === 'autosave'); return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
    {overlay?.kind === 'paywall' ? <ScrollView>{Paywall()}</ScrollView> : <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <HeroHook w={W} reduce={settings.reduceMotion} />
      <View style={{ paddingHorizontal: 20 }}>
        <T s={13} b caps c={K.gold} center mt={14}>{t('app.the_oval_office_is_yours')}</T>
        <T s={40} serif b center mt={4}>{t('app.president_sim')}</T>
        <T s={16} c={K.sub} center mt={6}>{t('app.you_are_the_president_of_the')}</T>
        <Btn testID="take-oath" label={t('app.take_the_oath_of_office')} onPress={() => { trackGrowth('setup_started'); setScreen('setup'); }} />
        <T s={14} c={K.sub} center mt={8}>{t('onboarding.free_years_line')}</T>
        {auto ? <Btn kind="ghost" label={t('app.continue_2', { p1: auto.label, p2: auto.year })} onPress={async () => { const s = await E.loadSlot(asyncStorageAdapter, 'autosave'); if (s) { setG(s); setTab('desk'); } else toast(t('app.that_save_could_not_be_loaded')); }} /> : null}
        {slots.filter((m) => m && m.slot !== 'autosave').map((m) => m ? <Btn key={m.slot} kind="ghost" small label={t('app.load', { p1: m.slot.replace('slot', 'slot '), p2: m.label, p3: m.year })} onPress={async () => { const s = await E.loadSlot(asyncStorageAdapter, m.slot); if (s) { setG(s); setTab('desk'); } }} /> : null)}
        {limitedEventBanner}{dailyCard}{multiplayerCard}
        <Btn kind="ghost" testID="title-endings" label={vt('Endings Gallery') + ' (' + endingCount + '/' + ENDING_DEFS.length + ')'} onPress={() => openMandate('endings')} />
        <Btn kind="quiet" label={moreWays ? t('app.hide_other_ways_to_play') : t('app.more_ways_to_play')} onPress={() => setMoreWays(!moreWays)} />
        {moreWays ? <Card bar={K.brass}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T b flex>{t('app.career_climb')}</T><Chip tone={ent.fullUnlock ? 'green' : 'brass'} label={ent.fullUnlock ? t('app.unlocked') : formatHeadingLabel(E.CAREER_BADGE)} /></View><T s={13} c={K.sub} mt={4}>{t('app.start_as_an_ordinary_citizen_and')}</T><Btn kind="ghost" small testID="career-climb" label={ent.fullUnlock ? t('app.start_the_career_climb') : t('app.unlock_the_career_climb')} onPress={() => { if (E.isCareerLocked(ent)) { openPaywall(true, t('app.the_career_climb_is_part_of')); return; } updateGrowth((x) => GR.markOnboardingComplete(x, Date.now())); setG(E.newGame({ scenario: 'citizen', mode: 'career', difficulty: 'standard', party, playerName: profile.firstName + ' ' + profile.lastName, seed: Math.floor(Math.random() * 1e9), fullGameUnlocked: ent.fullUnlock })); setTab('desk'); }} /><Btn kind="ghost" small label={t('app.import_a_save_file')} onPress={importSave} />{!ent.fullUnlock ? <Btn kind="quiet" small testID="title-unlock" label={t('app.unlock_full_game')} onPress={() => openPaywall()} /> : null}</Card> : null}
        <Btn kind="quiet" label={t('app.restore_purchases')} onPress={doRestore} />
        <T s={11} c={K.faint} center mt={10}>{disclaimer()}</T><Links open={openLink} />
      </View></ScrollView>}
    {modals}{msg ? <Toast m={msg} /> : null}</View></SafeAreaView>); }

  // ---------- Setup ----------
  if (!g) { const bg = E.BACKGROUNDS[profile.background]; const hs = E.STATE_BY_CODE[home]; const setP = (o: Partial<E.PresidentProfile>) => setProfile({ ...profile, ...o });
    const inputStyle = { color: K.text, fontSize: 17, backgroundColor: K.card2, borderWidth: 1, borderColor: K.border, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 12, marginTop: 6 } as const;
    return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
      {overlay?.kind === 'paywall' ? <ScrollView>{Paywall()}</ScrollView> : <><ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 30 }}>
        <Pressable accessibilityRole="button" onPress={() => setScreen('title')} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}><Icon name="back" size={18} color={K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 15, marginLeft: 4 }}>{t('app.back')}</Text></Pressable>
        <Caps c={K.gold}>{t('app.inauguration_day_january_20_2029')}</Caps><T s={30} serif b mt={4}>{t('app.who_takes_the_oath')}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: K.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: K.border }}><Seal profile={profile} size={68} /><View style={{ marginLeft: 14, flex: 1 }}><T s={22} serif b lines={1}>{t('app.president', { p1: (profile.lastName || '\u2026') })}</T><T s={13} c={K.sub} mt={2}>{partyLabel(party) + ' \u00b7 ' + bg.title + ' \u00b7 ' + hs?.name}</T><T s={13} c={K.gold} mt={2}>{profile.address === 'mr' ? t('app.mr_president') : profile.address === 'madam' ? t('app.madam_president') : t('app.president_2', { p1: profile.lastName })}</T></View></View>
        {!customizeOpen ? <><Btn testID="start-defaults" label={t('onboarding.start_with_defaults')} onPress={() => startPresidency(true)} /><Btn kind="ghost" testID="customize-toggle" label={t('onboarding.customize')} onPress={() => setCustomizeOpen(true)} /></> : <Pressable testID="customize-toggle" accessibilityRole="button" accessibilityState={{ expanded: true }} onPress={() => setCustomizeOpen(false)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, minHeight: 44 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 17, fontWeight: '700' }}>{t('onboarding.customize')}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 14 }}>{'▲'}</Text></Pressable>}
        {customizeOpen ? <>
        <Caps mt={12}>{t('app.name')}</Caps>
        <View style={{ flexDirection: 'row' }}><View style={{ flex: 1, marginRight: 6 }}><TextInput maxFontSizeMultiplier={1.35} testID="first-name" value={profile.firstName} onChangeText={(loc) => setP({ firstName: loc })} placeholder={t('app.first_name')} placeholderTextColor={K.faint} accessibilityLabel={t('app.first_name')} maxLength={24} style={inputStyle} /></View><View style={{ flex: 1, marginLeft: 6 }}><TextInput maxFontSizeMultiplier={1.35} testID="last-name" value={profile.lastName} onChangeText={(loc) => setP({ lastName: loc })} placeholder={t('app.last_name')} placeholderTextColor={K.faint} accessibilityLabel={t('app.last_name')} maxLength={24} style={inputStyle} /></View></View>
        <Pressable testID="randomise" accessibilityRole="button" onPress={() => { FX.tap(); setP(E.randomName()); }} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginTop: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: K.border, minHeight: 40 }}><Icon name="dice" size={16} color={K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontWeight: '700', marginLeft: 6 }}>{t('app.randomize')}</Text></Pressable>
        <Caps mt={16}>{t('app.form_of_address')}</Caps><Pills opts={['mr', 'madam', 'name'] as E.Address[]} v={profile.address} set={(v) => setP({ address: v })} label={(v) => v === 'mr' ? t('app.mr_president_2') : v === 'madam' ? t('app.madam_president_2') : t('app.president', { p1: (profile.lastName || t('app.name')) })} />
        <Caps mt={16}>{t('app.party')}</Caps><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{(['D', 'R', 'I'] as PartyId[]).map((p) => <Choice key={p} half={p !== 'I' && Dimensions.get('window').width >= 360} on={party === p} color={PARTY_COLOR[p]} title={partyLabel(p)} sub={p === 'D' ? t('app.democratic_allies_in_congress') : p === 'R' ? t('app.republican_allies_in_congress') : t('app.no_party_machine_court_both_sides')} onPress={() => setParty(p)} />)}</View>
        <Caps mt={16}>{t('app.home_state')}</Caps>
        <Pressable testID="home-state" accessibilityRole="button" onPress={() => setStateOpen(!stateOpen)} style={{ ...inputStyle, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View style={{ flex: 1 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 17 }}>{hs?.name}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13 }}>{t('app.electoral_votes_4_home_state_polling', { p1: hs?.ev })}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 14 }}>{stateOpen ? '\u25b2' : '\u25bc'}</Text></Pressable>
        {stateOpen ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6, marginHorizontal: -3 }}>{STATE_LIST.map((s) => <Pressable key={s.code} accessibilityRole="button" accessibilityLabel={s.name} onPress={() => { setHome(s.code); setStateOpen(false); }} style={{ width: '20%', padding: 3 }}><View style={{ backgroundColor: home === s.code ? K.gold : K.card2, borderRadius: 10, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: home === s.code ? K.gold : K.border }}><Text maxFontSizeMultiplier={1.35} style={{ color: home === s.code ? K.onAccent : K.text, fontWeight: '700' }}>{s.code}</Text></View></Pressable>)}</View> : null}
        <Caps mt={16}>{t('app.background')}</Caps><View style={{ marginHorizontal: -4 }}>{(Object.keys(E.BACKGROUNDS) as E.Background[]).map((b) => <Choice key={b} on={profile.background === b} title={E.BACKGROUNDS[b].title} sub={E.BACKGROUNDS[b].blurb} perks={profile.background === b ? E.BACKGROUNDS[b].perks : undefined} onPress={() => setP({ background: b })} />)}</View>
        <Caps mt={16}>{t('app.vice_president')}</Caps><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>{E.VP_OPTIONS.map((v) => <Choice key={v.id} half on={profile.vp === v.id} title={v.name} sub={v.title + ' \u00b7 ' + v.strength} onPress={() => setP({ vp: v.id })} />)}</View>
        <Caps mt={16}>{t('app.presidential_seal')}</Caps><Pills opts={['eagle', 'monogram', 'star'] as E.SealStyle[]} v={profile.seal} set={(v) => setP({ seal: v })} label={(v) => cap(v)} />
        <View style={{ flexDirection: 'row', marginTop: 8 }}>{(Object.keys(ACCENTS) as E.SealAccent[]).map((a) => <Pressable key={a} accessibilityRole="button" accessibilityLabel={t('app.seal', { p1: a })} onPress={() => setP({ accent: a })} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: ACCENTS[a], marginRight: 10, borderWidth: profile.accent === a ? 3 : 1, borderColor: profile.accent === a ? K.gold : K.border }} />)}</View>
        <Caps mt={16}>{t('app.difficulty')}</Caps><View style={{ marginHorizontal: -4 }}>{OB.setupDifficulties(ent.fullUnlock).map((d) => <Choice key={d} testID={'diff-' + d} on={diff === d} title={E.DIFFICULTY_LABEL[d]} sub={E.DIFFICULTY_BLURB[d] + (E.isDifficultyLocked(ent, d) ? t('app.full_game_2') : '')} locked={E.isDifficultyLocked(ent, d)} onPress={() => { if (E.isDifficultyLocked(ent, d)) { openPaywall(true, t('app.hardcore_crisis_mode_is_part_of')); return; } setDiff(d); }} />)}</View>
        {(() => { const unlockedPack = (id: E.ScenarioPackId) => E.isPackUnlocked(ent, id, { preview: SCENARIO_PREVIEW }); const owned = OB.primarySetupPacks(E.ALL_PACKS, unlockedPack); const locked = OB.lockedSetupPacks(E.ALL_PACKS, unlockedPack);
          const packChoice = (id: E.ScenarioPackId, isLocked: boolean) => <Choice key={id} testID={'scn-' + id} on={scenarioPick === id} locked={isLocked} title={localizeScenarioPack(id, E.SCENARIO_PACKS[id]).title} sub={localizeScenarioPack(id, E.SCENARIO_PACKS[id]).subtitle + (isLocked ? ' · ' + localizedPackPrice(prices, E.SCENARIO_PACKS[id].productId, E.FALLBACK_PRICES, E.priceFor) : '')} onPress={() => { if (!isLocked) setScenarioPick(id); else { session.current.paywall = true; trackGrowth('paywall_seen'); setPS(E.recordLockedTap(promptRef.current, ent.fullUnlock)); setPeek(id); } }} />;
          return <>{owned.length ? <><Caps mt={16}>{t('app.scenario_optional')}</Caps><View style={{ marginHorizontal: -4 }}><Choice testID="scn-none" on={!scenarioPick} title={t('app.classic_presidency')} sub={t('app.inauguration_day_january_2029_no_scripted')} onPress={() => setScenarioPick(null)} />{owned.map((id) => packChoice(id, false))}</View></> : null}
          {locked.length ? <><Pressable testID="more-scenarios" accessibilityRole="button" accessibilityState={{ expanded: moreScenariosOpen }} onPress={() => setMoreScenariosOpen(!moreScenariosOpen)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, minHeight: 44 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 15, fontWeight: '600' }}>{t('onboarding.more_scenarios')}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 14 }}>{moreScenariosOpen ? '▲' : '▼'}</Text></Pressable>{moreScenariosOpen ? <View style={{ marginHorizontal: -4 }}>{locked.map((id) => packChoice(id, true))}</View> : null}</> : null}</>; })()}
        </> : null}
        {!ent.fullUnlock ? <T s={13} c={K.sub} mt={14} center>{t('app.free_your_first_two_years_in')}</T> : null}
      </ScrollView>
      {customizeOpen ? <View style={{ paddingHorizontal: 16, paddingBottom: 12, borderTopWidth: 1, borderColor: K.border, backgroundColor: K.bg }}><Btn testID="start" label={t('app.take_the_oath_president', { p1: E.cleanName(profile.lastName, 'Whitmore') })} onPress={() => startPresidency()} /></View> : null}</>}
      {modals}{msg ? <Toast m={msg} /> : null}</View></SafeAreaView>); }

  // ---------- Game ----------
  const db = loadContent(); const h = E.hud(g); const pr = E.profileOf(g); const pres = g.office === 'president'; const urgent = (id: string) => { const ev = db.events[id]; return !!ev && (ev.category === 'crisis' || ev.category === 'decision' || ev.category === 'chain'); };
  const inbox = g.inbox.filter((p) => db.events[p.eventId] && (filter === 'All' || (filter === 'Urgent' ? urgent(p.eventId) : !urgent(p.eventId))));
  const yrQ = t('app.year_q', { p1: (Math.floor(g.monthsAsPresident / 12) + 1), p2: (Math.floor((g.monthsAsPresident % 12) / 3) + 1) });
  const hud = (<View style={{ backgroundColor: K.headBg, borderTopWidth: 3, borderTopColor: K.accent, borderBottomWidth: 1, borderColor: K.border, paddingTop: 8, paddingBottom: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}><Seal profile={pr} size={38} />
      <View style={{ marginLeft: 10, flex: 1 }}><Text maxFontSizeMultiplier={1.35} testID="hud-name" style={{ color: K.text, fontSize: 19, fontFamily: SERIF, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>{pres ? h.name : pr.firstName + ' ' + pr.lastName}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, fontWeight: '700', letterSpacing: isCjkLocale() ? 0 : 0.6 }} numberOfLines={1}>{t('app.p1_p2_capital_p3', { p1: pres ? t('app.president_3') : cap(g.office), p2: partyLabel(g.settings.party), p3: Math.floor(g.capital) })}</Text></View>
      <View testID="hud-date" style={{ alignItems: 'flex-end', borderLeftWidth: 1, borderColor: K.border, paddingLeft: 10, marginLeft: 6 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 16, fontWeight: '800' }} numberOfLines={1}>{h.dateLabel}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.accent, fontSize: 11, fontWeight: '800', letterSpacing: isCjkLocale() ? 0 : 0.6 }} numberOfLines={1}>{pres ? yrQ : h.termLabel}</Text></View></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={(KPI_W() + 6) * 4} decelerationRate="fast" style={{ marginTop: 8, marginRight: 14 - 6 }} contentContainerStyle={{ paddingLeft: 14 }}>{TOP_KPIS.map((k) => { const d = E.getMetricDetail(g, k); return <KpiBox key={k} testID={'top-' + k} w={KPI_W()} k={SHORT[k] ? t(SHORT[k] as UiKey) : d.label} v={d.formattedValue} sub={(d.delta >= 0 ? '+' : '') + d.delta} trend={d.trend} c={metricTone(d)} onPress={() => setSheet({ kind: 'metric', key: k })} />; })}</ScrollView></View>);

  const guideCard = guideShown ? (<Card bar={K.gold}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Caps c={K.gold}>{t('onboarding.guide_title')}</Caps><T s={12} c={K.sub}>{t('onboarding.guide_step', { step: guide.step + 1, total: OB.GUIDE_STEPS.length })}</T></View>
    <T s={16} mt={6}>{t((['onboarding.guide_1', 'onboarding.guide_2', 'onboarding.guide_3'] as const)[guide.step] ?? 'onboarding.guide_1')}</T>
    <Row mt={4}><Btn flex small testID="guide-next" label={t(guide.step >= OB.GUIDE_STEPS.length - 1 ? 'onboarding.guide_done' : 'onboarding.guide_next')} onPress={() => { const done = guide.step >= OB.GUIDE_STEPS.length - 1; updateGuide(OB.advanceGuide); if (done) trackGrowth('guide_completed'); }} /><Btn flex small kind="quiet" testID="guide-skip" label={t('onboarding.guide_skip')} onPress={() => { updateGuide(OB.skipGuide); trackGrowth('guide_skipped'); }} /></Row>
  </Card>) : null;

  const sender = (src: string) => E.senderOf(g, src);
  const eventCard = (id: string) => { const rawEv = db.events[id]; if (!rawEv) return null; const ev = localizeEvent(rawEv); const s = sender(ev.source); return (<Pressable key={id} testID={'ev-' + id} accessibilityRole="button" onPress={() => { FX.tap(); setOverlay({ kind: 'event', id }); }} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}><View style={{ backgroundColor: K.card, borderRadius: 14, borderWidth: 1, borderColor: ev.category === 'crisis' ? K.red : K.border, padding: 14, marginTop: 10 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}><Chip label={formatHeadingLabel(localizedEventSource(ev.source))} tone="grey" />{ev.category === 'crisis' ? <Chip label={t('app.crisis')} tone="red" /> : urgent(id) ? <Chip label={t('app.decision_needed')} tone="gold" /> : <Chip label={t('app.memo')} tone="grey" />}</View>
    <T s={17} b mt={8}>{P(ev.title)}</T><T s={13} c={K.sub} mt={3} lines={2}>{s.name + ' \u00b7 ' + s.role + ' \u2014 ' + P(ev.body)}</T></View></Pressable>); };

  const deskView = () => { if (g.gameOver) { const rc = E.reportCard(g); return (<>{legacyCard}<Card tint={K.gold}><Caps c={K.gold}>{t('app.presidential_legacy')}</Caps><View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 64, fontFamily: SERIF, fontWeight: '700' }}>{rc.grade}</Text><View style={{ marginLeft: 16, flex: 1 }}><T s={20} serif b>{rc.archetype}</T><T s={14} c={K.sub} mt={4}>{t('app.history_remembers_president_as', { p1: pr.lastName, p2: rc.nickname })}</T></View></View><T s={14} c={K.sub} mt={8}>{t('app.legacy_achievements', { p1: rc.legacy, p2: rc.achievements })}</T>{rc.highlights.map((x, i) => <T key={i} s={14} mt={4}>{'\u2022 ' + x}</T>)}<T s={14} c={K.red} mt={8}>{g.endReason === 'Your political dynasty completed four linked terms' ? dt('termsLimitDone') : g.endReason === 'Retired to the Presidential Library' ? dt('retired') : g.endReason}</T></Card>{g.delegation?.days.length ? <Btn kind="quiet" testID="end-delegation" label={dtg('Staff delegation and daily summaries')} onPress={() => openMandate('delegation')} /> : null}<Btn testID="end-endings" kind="ink" label={g.endings?.reached.length ? vt('Ending: {{title}}', { title: vt(ENDING_DEFS.find((e) => e.id === g.endings!.reached[g.endings!.reached.length - 1].id)!.title) }) : vt('Endings Gallery')} onPress={() => openMandate('endings')} /><Btn label={t('app.start_a_new_presidency')} onPress={() => { setG(null); setScreen('setup'); }} /><Btn kind="ghost" label={t('app.main_menu')} onPress={() => { setG(null); setScreen('title'); }} />{limitedEventBanner}{dailyCard}{multiplayerCard}</>); }
    const cd = E.countdowns(g).slice(0, 3); const risks = E.riskWarnings(g).slice(0, 2);
    return (<>
      {legacyCard}
      {guideCard}
      {limitedEventBanner}{dailyCard}{multiplayerCard}
      <Btn small kind="quiet" testID="open-delegation"
        label={g.delegation?.days.length
          ? dtg('Staff handled {{n}} routine items on the latest day', { n: g.delegation.days[0].decisions.length })
          : dtg('Staff delegation and daily summaries')}
        onPress={() => openMandate('delegation')} />
      {g.office === 'president' ? <Btn small kind="quiet" testID="open-address" label={nat('National address')} onPress={() => openMandate('address')} /> : null}
      {g.office === 'president' ? <Btn small kind="quiet" testID="open-press-conference" label={press('Press conference')} onPress={() => openMandate('press')} /> : null}
      <Caps mt={2}>{t('app.in_tray_awaiting_you', { p1: g.inbox.length })}</Caps>
      <Pills opts={['All', 'Urgent', 'Memos'] as const} v={filter} set={setFilter} label={(v) => (v === 'All' ? t('government.all') : v === 'Urgent' ? t('app.urgent') : t('app.memos')) + ' ' + (v === 'All' ? g.inbox.length : v === 'Urgent' ? g.inbox.filter((p) => urgent(p.eventId)).length : g.inbox.filter((p) => !urgent(p.eventId)).length)} />
      {risks.map((r, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: r.level === 'danger' ? K.dangerBg : K.warnBg, borderRadius: 12, padding: 10, marginTop: 10 }}><Icon name="alert" size={16} color={r.level === 'danger' ? K.red : K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: r.level === 'danger' ? K.red : K.gold, fontWeight: '700', fontSize: 13, marginLeft: 8, flex: 1 }}>{r.text}</Text></View>)}
      <ActiveScenariosDesk g={g} onOpen={(id) => { FX.tap(); setOverlay({ kind: 'scx', id }); }} />
      {inbox.map((p) => eventCard(p.eventId))}
      {inbox.length === 0 ? <Card><T s={17} serif b>{t('app.your_desk_is_clear')}</T><T s={14} c={K.sub} mt={4}>{t('app.use_next_month_to_move_the')}</T></Card> : null}
      {emailCardVisible ? <EmailUpdatesCard track={trackGrowth} onDismiss={dismissEmailCard} /> : null}
      {offerOpen && tab === 'desk' && !overlay && !sheet ? <ReminderOffer hour={settings.reminderHour} onAccept={acceptReminderOffer} onDismiss={dismissReminderOffer} /> : null}
      {cd.length ? <Card><Caps>{t('app.coming_up')}</Caps>{cd.map((c, i) => <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}><View style={{ flex: 1, marginRight: 8 }}><T s={14} lines={1}>{c.label}</T></View><T s={14} b c={c.turns <= 1 ? K.gold : K.sub}>{c.turns <= 0 ? t('app.now') : t('app.mo', { p1: c.turns })}</T></View>)}</Card> : null}
    </>); };

  const ctx: Ctx = { g, bump, toast, open: setSheet, close: () => setSheet(null), pres, briefing: () => setOverlay({ kind: 'briefing' }), onPeak: () => maybeRate() };
  const govView = () => (<>
    <Btn small kind="ghost" testID="open-voters" label={vt('Voters and policies')} onPress={() => openMandate('voters')} />
    <Pills scroll testPrefix="seg-" opts={GOV_SEGS} v={seg} set={setSeg} label={(v) => t(({"Budget": "app.budget", "Congress": "app.congress", "Orders": "app.orders", "Situation Room": "app.situation_room", "Cabinet": "app.cabinet"} as Record<string, string>)[v] as UiKey)} />
    {E.b3(g).fiscal.shutdownActive && seg !== 'Budget' ? <ShutdownBanner c={ctx} /> : null}
    {seg === 'Budget' ? <BudgetPanel c={ctx} /> : seg === 'Congress' ? <CongressPanel c={ctx} /> : seg === 'Orders' ? <OrdersPanel c={ctx} /> : seg === 'Situation Room' ? <SituationPanel c={ctx} /> : <CabinetPanel c={ctx} />}
  </>);

  const americaView = () => { const margins = Object.fromEntries(Object.entries(g.states).map(([k, v]) => [k, v.poll])); const ev = E.projectedEV(g); const sw = E.swingStates(g); const hist = g.history.slice(-24).map((x) => x.approval); const s = sel ? E.STATE_BY_CODE[sel] : null;
    return (<>
      <Card><Caps>{t('app.projected_electoral_college')}</Caps><View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 }}><Text maxFontSizeMultiplier={1.35} style={{ color: ev >= 270 ? K.green : K.red, fontSize: 40, fontWeight: '800', fontFamily: SERIF }}>{ev}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 15, marginLeft: 8, marginBottom: 8 }}>{t('app.of_538_270_to_win')}</Text></View><Bar v={ev} max={538} color={ev >= 270 ? K.green : K.red} mark={270} /><T s={12} c={K.sub} mt={6}>{((g.nationalMargin > 0) ? t('app.national_margin_swing_states_within_5', { p1: g.nationalMargin, p2: sw.length }) : t('app.national_margin_swing_states_within_5_2', { p1: g.nationalMargin, p2: sw.length }))}</T></Card>
      <Card pad={12}><Pills opts={['poll', 'lean', 'battleground'] as MapColorMode[]} v={mapMode} set={setMapMode} label={(v) => v === 'poll' ? t('app.your_polling') : v === 'lean' ? t('app.party_lean') : t('app.battlegrounds')} /><View style={{ marginTop: 8 }}><ElectoralMap width={W - 58} margins={margins} selected={sel} onPick={setSel} mode={mapMode} textColor={K.text} /></View>
        {s ? <View style={{ marginTop: 10, borderTopWidth: 1, borderColor: K.border, paddingTop: 10 }}><T s={18} serif b>{s.name + (s.code === g.settings.homeState ? t('app.home_state_2') : '')}</T><T s={13} c={K.sub} mt={2}>{((s.lean > 0) ? t('app.electoral_votes_population_m_lean_d', { p1: s.ev, p2: s.pop.toFixed(1), p3: s.region, p4: Math.abs(s.lean) }) : t('app.electoral_votes_population_m_lean_r', { p1: s.ev, p2: s.pop.toFixed(1), p3: s.region, p4: Math.abs(s.lean) }))}</T><T s={15} b mt={4} c={(margins[s.code] ?? 0) > 0 ? K.green : K.red}>{(((margins[s.code] ?? 0) > 0) ? t('app.you_lead_by_pts', { p1: Math.abs(margins[s.code] ?? 0).toFixed(1) }) : t('app.you_trail_by_pts', { p1: Math.abs(margins[s.code] ?? 0).toFixed(1) }))}</T><Btn small kind="ghost" label={t('app.rally_in_1m', { p1: s.name })} onPress={() => { toast(E.campaignIn(g, s.code) ? t('app.rally_held_in', { p1: s.name }) : t('app.not_enough_campaign_funds')); bump(); }} /></View> : null}</Card>
      <Card><Caps>{t('app.approval_trend')}</Caps>{hist.length > 1 ? <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 60, marginTop: 10 }}>{hist.map((v, i) => <View key={i} style={{ flex: 1, marginHorizontal: 1, height: Math.max(4, Math.min(60, (v - 20) * 1.5)), backgroundColor: v >= 50 ? K.green : v < 40 ? K.red : K.gold, borderRadius: 2 }} />)}</View> : <T s={14} c={K.sub} mt={6}>{t('app.your_approval_history_starts_after_your')}</T>}<T s={13} c={K.sub} mt={6}>{t('app.today', { p1: g.approval.toFixed(0) })}</T></Card>
      <Card><Caps>{t('app.swing_states')}</Caps><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{sw.length ? sw.map((c) => <Pressable key={c} accessibilityRole="button" onPress={() => setSel(c)} style={{ borderWidth: 1, borderColor: K.border, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10, margin: 3 }}><Text maxFontSizeMultiplier={1.35} style={{ color: (margins[c] ?? 0) > 0 ? K.green : K.red, fontWeight: '700' }}>{c + ' ' + ((margins[c] ?? 0) > 0 ? '+' : '') + (margins[c] ?? 0).toFixed(1)}</Text></Pressable>) : <T s={14} c={K.sub}>{t('app.no_state_is_within_5_points')}</T>}</View></Card>
      <Card><Caps>{t('app.your_coalition')}</Caps>{g.coalitions.map((c) => <View key={c.id} style={{ marginTop: 8 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T s={14}>{c.name}</T><T s={14} b>{c.support.toFixed(0) + '%'}</T></View><Bar v={c.support} max={100} color={c.support >= 50 ? K.green : K.gold} /></View>)}</Card></>); };

  const approvalView = () => (<><ApprovalPanel c={ctx} /><Section title={t('app.front_pages')} />{((g.headlines ?? []) as (E.Headline & { paper?: string })[]).slice(0, 4).map((x, i) => <View key={i} style={{ borderBottomWidth: 1, borderColor: K.border, paddingVertical: 8 }}><T s={11} b caps c={K.faint}>{x.paper ?? t('app.wire_report')}</T><T s={15} serif b mt={2}>{localizedScenarioHeadlineText(x.text, E.getAllScenarios())}</T></View>)}</>);

  const moreView = () => { const left = Math.max(0, E.FREE_PRESIDENT_MONTHS - g.monthsAsPresident); const rc = E.reportCard(g);
    if (morePage === 'scenarios') return (<><Btn kind="quiet" small label={t('app.back_to_more')} onPress={() => setMorePage(null)} /><Section title={t('app.scenario_packs')} mt={4} /><T s={14} c={K.sub} mt={6}>{t('app.three_premium_scenarios_with_their_own')}</T><ScenarioStore ent={ent} preview={SCENARIO_PREVIEW} prices={prices} buy={doBuyPack} restore={doRestore} start={E.b3(g).scenario ? undefined : (id) => { E.startScenarioPack(g, id); toast(t('app.scenario_started', { p1: localizeScenarioPack(id, E.SCENARIO_PACKS[id]).title })); setMorePage(null); setTab('desk'); bump(); }} /><Links open={openLink} /></>);
    if (morePage === 'settings') return (<><Btn kind="quiet" small label={t('app.back_to_more')} onPress={() => setMorePage(null)} />{settingsPanel(true)}</>);
    if (morePage === 'world') return <WorldIntelPanel g={g} onInvest={() => { const res = E.investIntelligence(g); toast(res.text); bump(); }} onBack={() => setMorePage(null)} />;
    return (<>
    <Pressable testID="open-world" accessibilityRole="button" onPress={() => setMorePage('world')}><Card bar={K.gold}><Caps c={K.gold}>{t('app.world_intelligence_scenarios', { p1: E.scenarioCount() })}</Caps><T s={18} serif b mt={2}>{E.computePresidentialLegacy(g).primaryTitle}</T><T s={13} c={K.sub} mt={2}>{t('app.style_intel_briefings_world_shifts', { p1: E.scx(g).personality.styleLabel })}</T></Card></Pressable>
    <Pressable testID="open-scenarios" accessibilityRole="button" onPress={() => setMorePage('scenarios')}><Card bar={K.accent}><Caps c={K.accent}>{t('app.new_scenario_packs')}</Caps><T s={18} serif b mt={2}>{t('app.greenland_debt_shock_pacific_flashpoint')}</T><T s={13} c={K.sub} mt={2}>{t('app.three_paid_missions_with_unique_endings')}</T></Card></Pressable>
    <Card bar={ent.fullUnlock ? K.green : K.brass}><Caps>{t('app.full_game')}</Caps><T s={15} mt={6}>{ent.fullUnlock ? t('app.unlocked_thank_you_for_supporting_the') : t('app.free_your_first_two_years_in_2', { p1: left, count: left })}</T>{!ent.fullUnlock ? <><Progress label={t('app.free_term_used')} v={g.monthsAsPresident / E.FREE_PRESIDENT_MONTHS} /><Btn testID="unlock" label={t('app.unlock_full_game')} onPress={() => openPaywall()} /></> : null}</Card>
    {g.office !== 'president' ? <Btn kind="ghost" testID="more-voters" label={vt('Voters and policies')} onPress={() => openMandate('voters')} /> : null}
    <Btn kind="ghost" testID="more-endings" label={vt('Endings Gallery') + ' (' + endingCount + '/' + ENDING_DEFS.length + ')'} onPress={() => openMandate('endings')} />
    {g.monthsAsPresident > 0 || g.office === 'president' ? <Btn kind="ghost" testID="more-dynasty" label={dt('history')} onPress={openLegacy} /> : null}
    <Card><Caps>{t('app.legacy_so_far')}</Caps><View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.brass, fontSize: 44, fontFamily: SERIF, fontWeight: '700' }}>{E.gradeFor(E.legacyNow(g))}</Text><View style={{ marginLeft: 14, flex: 1 }}><T s={16} serif b>{rc.archetype}</T><T s={12} c={K.sub} mt={2}>{t('app.laws_orders_achievements', { p1: g.stats.lawsPassed, p2: g.stats.eos, p3: (g.achievements ?? []).length })}</T></View></View><Btn small kind="ink" testID="share" label={t('app.share_legacy_card')} onPress={doShare} /></Card>
    <Row><Btn flex kind="ghost" testID="open-settings" label={t('app.settings')} onPress={() => setMorePage('settings')} /><Btn flex kind="ghost" label={t('app.rate_us')} onPress={doRate} /></Row>
    <Card><Caps>{t('app.saves')}</Caps><View style={{ flexDirection: 'row', gap: 6 }}>{(['slot1', 'slot2', 'slot3'] as const).map((s) => <Btn key={s} flex small kind="ghost" label={t('app.save', { p1: s.slice(-1) })} onPress={() => E.saveSlot(asyncStorageAdapter, s, g).then(() => { toast(t('app.saved_to_slot', { p1: s.slice(-1) })); syncNow(false); })} />)}</View><Row><Btn flex small kind="ghost" label={t('app.export_file')} onPress={exportSave} /><Btn flex small kind="ghost" label={t('app.import_file')} onPress={importSave} /></Row></Card>
    <Card><Caps>{t('app.icloud_sync')}</Caps><T s={13} c={K.sub} mt={6}>{t('app.saves_achievements_and_purchases_sync_between')}</T><T s={13} mt={6}>{cloudMsg}</T><Btn small kind="ghost" label={t('app.sync_now')} onPress={() => syncNow(true)} /></Card>
    <Card><View style={{ flexDirection: 'row', alignItems: 'center' }}><Caps>{t('app.career_climb')}</Caps><View style={{ flex: 1 }} /><Chip tone={ent.fullUnlock ? 'green' : 'brass'} label={ent.fullUnlock ? t('app.unlocked') : formatHeadingLabel(E.CAREER_BADGE)} /></View><T s={13} c={K.sub} mt={4}>{t('app.start_as_a_citizen_and_climb')}</T><Btn small kind="ghost" label={t('app.main_menu')} onPress={() => { E.saveSlot(asyncStorageAdapter, 'autosave', g); setG(null); setScreen('title'); }} /></Card>
    <Card><Caps>{t('app.about')}</Caps><T s={12} c={K.sub} mt={6}>{disclaimer()}</T><Row><Btn flex small kind="quiet" label={t('app.privacy_policy')} onPress={() => setSheet({ kind: 'legal', doc: 'privacy' })} /><Btn flex small kind="quiet" label={t('app.terms_of_use')} onPress={() => setSheet({ kind: 'legal', doc: 'terms' })} /></Row><Btn small kind="quiet" label={t('app.contact_support', { p1: E.SUPPORT.email })} onPress={doContact} /></Card></>); };

  const overlayView = () => { if (!overlay) return null;
    if (overlay.kind === 'paywall') return Paywall();
    if (overlay.kind === 'event') { const rawEv = db.events[overlay.id]; if (!rawEv || !g.inbox.some((p) => p.eventId === overlay.id)) return null; const ev = localizeEvent(rawEv); const s = sender(ev.source); return (<View style={{ padding: 16 }}>
      <Pressable accessibilityRole="button" onPress={() => setOverlay(null)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}><Icon name="back" size={18} color={K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 15, marginLeft: 4 }}>{t('app.desk')}</Text></Pressable>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Chip label={formatHeadingLabel(localizedEventSource(ev.source))} tone="grey" />{ev.category === 'crisis' ? <Chip label={t('app.crisis')} tone="red" /> : <Chip label={t('app.decision_needed')} tone="gold" />}</View>
      <T s={26} serif b mt={10}>{P(ev.title)}</T>
      <View style={{ backgroundColor: K.card, borderLeftWidth: 3, borderLeftColor: K.gold, borderRadius: 12, padding: 14, marginTop: 12 }}><T s={12} c={K.sub}>{t('app.to_president', { p1: pr.lastName })}</T><T s={12} c={K.sub}>{t('app.from', { p1: s.name, p2: s.role })}</T><T s={16} serif mt={8}>{P(ev.body)}</T></View>
      <Caps mt={18}>{t('app.your_response')}</Caps>
      {ev.options.map((o, i) => <Pressable key={i} testID={'opt-' + i} accessibilityRole="button" onPress={() => { FX.tap(); const r = E.decide(g, ev.id, i); if (r.ok) trackGrowth('first_decision'); flushAchievements(); if (r.ok) setOverlay({ kind: 'result', r }); bump(); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: 14, borderWidth: 1, borderColor: K.border, padding: 14, marginTop: 10 })}>
        <T s={16} b>{P(o.label)}</T><T s={13} c={K.sub} mt={3}>{P(o.explain)}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 2 }}>{effectChips(o.effects).map(([l, good], j) => <Chip key={j} label={l} good={good} />)}</View></Pressable>)}</View>); }
    if (overlay.kind === 'result') { const r = overlay.r; return (<View style={{ padding: 16 }}>
      <Caps c={K.gold}>{t('app.decision_made')}</Caps><T s={24} serif b mt={6}>{P(localizedEventChoiceByEnglish(r.title, r.choice, db.events))}</T><T s={14} c={K.sub} mt={4}>{P(localizedEventTitleByEnglish(r.title, db.events))}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, marginHorizontal: -4 }}>{r.deltas.slice(0, 6).map((d) => <View key={d.key} style={{ width: '33.33%', padding: 4 }}><View style={{ backgroundColor: K.card, borderRadius: 12, borderWidth: 1, borderColor: d.good ? K.green : K.red, padding: 10, alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: d.good ? K.green : K.red, fontSize: 22, fontWeight: '800' }}>{(d.delta > 0 ? '+' : '') + d.delta}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, fontWeight: '700', textAlign: 'center' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>{d.label}</Text></View></View>)}{r.deltas.length === 0 ? <T s={14} c={K.sub}>{t('app.no_immediate_change_the_effects_may')}</T> : null}</View>
      {r.front ? <FrontPageView paper={r.front.paper} kicker={P(r.front.kicker)} headline={r.front.headline} deck={r.front.deck} date={h.dateLabel} /> : null}
      <Btn testID="back-to-desk" label={g.inbox.length ? t('app.back_to_the_desk', { p1: g.inbox.length }) : t('scenarios.back_to_the_desk')} onPress={() => setOverlay(null)} /></View>); }
    if (overlay.kind === 'election') return <ElectionNightView n={overlay.n} name={pr.lastName} party={g.settings.party} width={W - 32} onDone={() => setOverlay(null)} onShare={() => shareElection((overlay as { kind: 'election'; n: E.ElectionNight }).n)} />;
    if (overlay.kind === 'scx') return <ScenarioOverlay g={g} scenarioId={overlay.id} onDecided={(r) => { FX.tap(); setOverlay({ kind: 'scxReport', r }); bump(); }} onClose={() => setOverlay(null)} />;
    if (overlay.kind === 'scxReport') return <ScenarioReportOverlay report={overlay.r} onClose={() => { setOverlay(null); bump(); }} />;
    if (overlay.kind === 'briefing') return <BriefingView g={g} onDone={() => { setOverlay(null); bump(); }} />;
    return null; };

  const ov = overlayView(); const content = ov ?? (tab === 'desk' ? <><ScenarioBanner c={ctx} />{E.b3(g).fiscal.shutdownActive ? <ShutdownBanner c={ctx} /> : null}{E.activeWars(g).length ? <Banner tone="danger" title={t('app.at_war_active_conflicts', { p1: E.activeWars(g).length, count: E.activeWars(g).length })} text={t('app.your_generals_need_decisions_in_the')} action={t('app.open_war_room')} onPress={() => { setTab('gov'); setSeg('Situation Room'); }} /> : null}{(() => { const dl = E.budgetDeadlineMonths(g); return pres && dl !== null && dl <= 3 && !E.b3(g).fiscal.shutdownActive ? <Banner tone="warn" title={((dl === 0) ? t('app.budget_deadline_now') : t('app.budget_deadline_months', { p1: dl, count: dl }))} text={t('app.fy_funding_lapses_on_october_1', { p1: (g.year + 1) })} action={t('app.open_budget')} onPress={() => { setTab('gov'); setSeg('Budget'); }} /> : null; })()}{(() => { const loc = E.transitionDue(g) ? E.b4(g).transition : null; return loc || E.transitionDue(g) ? <Banner tone="ink" testID="transition-banner" title={loc?.chosen ? t('app.successor', { p1: formatHeadingLabel(loc.chosen.name) }) : t('app.22nd_amendment_your_final_year')} text={loc?.chosen ? t('app.win_november_to_keep_governing_as', { p1: loc.chosen.name }) : t('app.endorse_a_successor_to_keep_playing')} action={t('app.legacy_transition')} onPress={() => setSheet({ kind: 'transition' })} /> : null; })()}{deskView()}</> : tab === 'gov' ? govView() : tab === 'america' ? americaView() : tab === 'approval' ? approvalView() : moreView());
  const full = !!(overlay && overlay.kind !== 'event' && overlay.kind !== 'result' && overlay.kind !== 'scx' && overlay.kind !== 'scxReport' && ov);
  const sheetView = () => { if (!sheet) return null; switch (sheet.kind) { case 'metric': return <MetricSheet c={ctx} k={sheet.key} />; case 'bill': return <BillSheet c={ctx} id={sheet.id} />; case 'order': return <OrderSheet c={ctx} id={sheet.id} />; case 'country': return <CountrySheet c={ctx} id={sheet.id} />; case 'negotiate': return <NegotiateSheet c={ctx} />; case 'ops': return <OpsSheet c={ctx} id={sheet.id} />; case 'scenario': return <ScenarioSheet c={ctx} />; case 'transition': return <TransitionSheet c={ctx} onRetire={() => { E.applyEntitlements(g, ent); E.enableLegacyMode(g); E.retireToLibrary(g); setSheet(null); setTab('desk'); if (g.dynasty?.terms.length) openLegacy(); bump(); }} />; case 'legal': return <LegalSheet doc={sheet.doc} onClose={() => setSheet(null)} open={openLink} />; } };
  return (<SafeAreaView style={{ flex: 1, backgroundColor: K.bg }}><View testID="app-column" style={{ flex: 1, width: '100%', maxWidth: COLUMN_MAX, alignSelf: 'center' }}><StatusBar style={K.mode === 'oval' ? 'light' : 'dark'} />
    {!full ? hud : null}
    <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ padding: ov ? 0 : 14, paddingBottom: 30 }}>{content}</ScrollView>
    {banner ? <View pointerEvents="none" style={{ position: 'absolute', bottom: 132, left: 16, right: 16, backgroundColor: K.brass, padding: 12, borderRadius: 4 }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>{banner}</Text></View> : null}
    {!ov ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: 1, borderColor: K.border, backgroundColor: K.bg }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13, flex: 1 }} numberOfLines={2}>{g.gameOver ? t('app.your_presidency_is_over') : g.inbox.length ? t('app.items_on_your_desk', { p1: g.inbox.length, p2: h.dateLabel, count: g.inbox.length }) : t('app.desk_clear', { p1: h.dateLabel })}</Text><Pressable testID="next-month" accessibilityRole="button" onPress={() => { FX.tap(); advance(); }} style={({ pressed }) => ({ backgroundColor: K.accent, borderRadius: 4, paddingVertical: 11, paddingHorizontal: 18, marginLeft: 10, opacity: pressed ? 0.8 : 1, minHeight: 44, justifyContent: 'center' })}><Text maxFontSizeMultiplier={1.35} style={{ color: K.onAccent, fontWeight: '800', fontSize: 15 }}>{g.gameOver ? t('app.legacy') : t('app.next_month')}</Text></Pressable></View> : null}
    {!full ? <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: K.border, backgroundColor: K.tabBg, paddingBottom: 4 }}>{TABS.map((loc) => { const on = tab === loc.id && !ov; return <Pressable key={loc.id} testID={'tab-' + loc.id} accessibilityRole="tab" accessibilityLabel={t(loc.label as UiKey)} onPress={() => { setOverlay(null); setMorePage(null); setTab(loc.id); }} style={{ flex: 1, alignItems: 'center', paddingTop: 6, paddingBottom: 4, minHeight: 52 }}><View style={{ height: 3, width: 28, backgroundColor: on ? K.accent : 'transparent', marginBottom: 5, borderRadius: 2 }} /><View><Icon name={loc.icon} size={22} color={on ? K.accent : K.faint} />{loc.id === 'desk' && g.inbox.length ? <View style={{ position: 'absolute', top: -5, right: -10, backgroundColor: K.accent, borderRadius: 9, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text maxFontSizeMultiplier={1.1} style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{g.inbox.length}</Text></View> : null}</View><Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on ? K.accent : K.faint, fontSize: 10.5, fontWeight: '700', marginTop: 3, alignSelf: 'stretch', textAlign: 'center', paddingHorizontal: 2 }}>{t(loc.label as UiKey)}</Text></Pressable>; })}</View> : null}
    {sheetView()}
    {modals}{msg ? <Toast m={msg} /> : null}
  </View></SafeAreaView>);
}

function FrontPageView(p: { paper: string; kicker: string; headline: string; deck: string; date: string }) {
  return (<View style={{ backgroundColor: K.paper, borderRadius: 6, padding: 14, marginTop: 14 }}><View style={{ borderBottomWidth: 2, borderColor: K.paperInk, paddingBottom: 6, alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontFamily: SERIF, fontSize: 24, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>{p.paper}</Text></View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: K.paperInk, paddingVertical: 3 }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontSize: 10, fontWeight: '700', letterSpacing: isCjkLocale() ? 0 : 1 }}>{formatHeadingLabel(p.date)}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontSize: 10, fontWeight: '700', letterSpacing: isCjkLocale() ? 0 : 1 }}>{t('app.washington_d_c')}</Text></View>
    <View style={{ backgroundColor: '#B23A48', alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, marginTop: 10, maxWidth: '100%' }}><Text maxFontSizeMultiplier={1.35} style={{ color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: isCjkLocale() ? 0 : 1 }} numberOfLines={1}>{formatHeadingLabel(p.kicker)}</Text></View>
    <Text maxFontSizeMultiplier={1.35} style={{ color: K.paperInk, fontFamily: SERIF, fontSize: 24, fontWeight: '800', marginTop: 6, lineHeight: 28 }}>{p.headline}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: '#3B3D44', fontSize: 14, marginTop: 6, lineHeight: 19 }}>{p.deck}</Text></View>);
}
function BriefingView({ g, onDone }: { g: GameState; onDone: () => void }) {
  const qs = useMemo(() => E.briefingQuestions(g), [g]); const [i, setI] = useState(0); const [mood, setMood] = useState(0); const [last, setLast] = useState<string | null>(null); const done = i >= qs.length;
  const q = qs[Math.min(i, qs.length - 1)];
  return (<View style={{ padding: 16 }}><Caps c={K.gold}>{t('app.press_briefing_question', { p1: Math.min(i + 1, qs.length), p2: qs.length })}</Caps><T s={28} serif b mt={4}>{t('app.the_briefing_room')}</T>
    <View style={{ flexDirection: 'row', marginTop: 12 }}>{qs.map((_, k) => <View key={k} style={{ flex: 1, height: 5, borderRadius: 3, marginRight: 4, backgroundColor: k < i ? K.gold : K.card2 }} />)}</View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 }}><Caps>{t('app.press_room_mood')}</Caps><T s={13} b c={mood >= 0 ? K.green : K.red}>{(mood > 0 ? '+' : '') + mood}</T></View><Bar v={mood + 15} max={30} color={mood >= 0 ? K.green : K.red} />
    {last ? <Card tint={K.warnBg}><T s={14}>{last}</T></Card> : null}
    {!done ? <><Card tint="#5A2A33"><Caps c={K.red}>{q.outlet}</Caps><T s={15} b mt={4}>{q.reporter}</T><T s={17} serif mt={8}>{'\u201c' + q.question + '\u201d'}</T></Card>
      {(Object.keys(E.ANSWERS) as E.AnswerStyle[]).map((st) => <Pressable key={st} testID={'ans-' + st} accessibilityRole="button" onPress={() => { const r = E.answerBriefing(g, st, Math.random); setMood(mood + r.mood); setLast(r.text); FX.tap(); setI(i + 1); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: 14, borderWidth: 1, borderColor: K.border, padding: 14, marginTop: 10 })}><T s={16} b>{E.ANSWERS[st].label}</T><T s={13} c={K.sub} mt={3}>{E.ANSWERS[st].explain}</T></Pressable>)}</>
      : <><Card tint={mood >= 0 ? K.green : K.red}><T s={20} serif b>{mood >= 4 ? t('app.you_owned_the_room') : mood >= 0 ? t('app.you_held_your_ground') : t('app.a_bruising_afternoon')}</T><T s={14} c={K.sub} mt={4}>{t('app.the_papers_will_run_with_it')}</T></Card><Btn label={t('app.leave_the_podium')} onPress={() => { E.finishBriefing(g, mood); onDone(); }} /></>}</View>);
}
function ElectionNightView({ n, name, party, width, onDone, onShare }: { n: E.ElectionNight; name: string; party: string; width: number; onDone: () => void; onShare?: () => void }) {
  const total = n.kind === 'president' ? n.order.length : 20; const [k, setK] = useState(0); const done = k >= total;
  useEffect(() => { if (done) return; const loc = setTimeout(() => setK((x) => x + 1), n.kind === 'president' ? 260 : 120); return () => clearTimeout(loc); }, [k, done, n.kind]);
  // Election Night Live Activity: mirror the on-screen count on the Lock Screen and Dynamic Island.
  const liveStarted = useRef(false); const liveDone = useRef(false); liveDone.current = done;
  useEffect(() => {
    const state = electionLiveState(n, k, name);
    if (!liveStarted.current) { liveStarted.current = true; void LiveActivity.startElectionLiveActivity(n.kind, state); }
    else void LiveActivity.updateElectionLiveActivity(n.kind, state);
  }, [k, n, name]);
  useEffect(() => () => {
    // Leaving after the result keeps it on the Lock Screen for a while; leaving early removes it.
    void LiveActivity.endElectionLiveActivity(n.kind, liveDone.current ? electionLiveState(n, Number.MAX_SAFE_INTEGER, name) : null, liveDone.current);
  }, [n, name]);
  if (n.kind === 'midterm') { const f = Math.min(1, k / total); const hs = Math.round(n.houseBefore + (n.houseAfter - n.houseBefore) * f); const ss = Math.round(n.senateBefore + (n.senateAfter - n.senateBefore) * f); const dh = n.houseAfter - n.houseBefore; const ds = n.senateAfter - n.senateBefore;
    return (<View style={{ padding: 16 }}><Caps c={K.gold}>{t('app.election_night_midterms', { p1: n.year })}</Caps><T s={30} serif b mt={4}>{t('app.the_verdict_on_president', { p1: name })}</T>
      <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T b>{t('app.house')}</T><T s={22} b c={hs >= 218 ? K.green : K.red}>{String(hs)}</T></View><Bar v={hs} max={435} color={PARTY_COLOR[party]} mark={218} /><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}><T b>{t('app.senate')}</T><T s={22} b c={ss >= 50 ? K.green : K.red}>{String(ss)}</T></View><Bar v={ss} max={100} color={PARTY_COLOR[party]} mark={51} /></Card>
      {!done ? <T s={14} c={K.sub} mt={12} center>{t('app.polls_are_closing_of_435_house', { p1: Math.round((k / total) * 435) })}</T> : null}{done ? <><Card tint={n.won ? K.green : K.red}><T s={22} serif b c={n.won ? K.green : K.red}>{n.won ? (n.houseBefore >= 218 ? t('app.your_party_holds_the_house') : t('app.you_flipped_the_house')) : n.houseBefore >= 218 ? t('app.you_lost_the_house') : t('app.the_house_stays_out_of_reach')}</T><T s={14} c={K.sub} mt={4}>{((dh >= 0) && (ds >= 0) ? t('app.gained_house_seats_and_gained_senate', { p1: Math.abs(dh), p2: Math.abs(ds), p3: n.note }) : (dh >= 0) && !(ds >= 0) ? t('app.gained_house_seats_and_lost_senate', { p1: Math.abs(dh), p2: Math.abs(ds), p3: n.note }) : !(dh >= 0) && (ds >= 0) ? t('app.lost_house_seats_and_gained_senate', { p1: Math.abs(dh), p2: Math.abs(ds), p3: n.note }) : t('app.lost_house_seats_and_lost_senate', { p1: Math.abs(dh), p2: Math.abs(ds), p3: n.note }))}</T></Card><Btn label={t('app.back_to_the_oval_office')} onPress={onDone} />{onShare ? <Btn kind="ghost" testID="share-election" label={t('app.share_election_result')} onPress={onShare} /> : null}</> : <Btn kind="quiet" label={t('app.skip_to_results')} onPress={() => setK(total)} />}</View>); }
  const called = n.order.slice(0, k); const hidden = new Set(n.order.slice(k)); let us = 0, them = 0; for (const c of called) { const s = E.STATE_BY_CODE[c]; if ((n.states?.[c] ?? 0) > 0) us += s.ev; else them += s.ev; }
  if (done) { us = n.evFor ?? us; them = n.evAgainst ?? them; } const lastCalls = called.slice(-3).reverse();
  return (<View style={{ padding: 16 }}><Caps c={K.gold}>{t('app.election_night', { p1: n.year })}</Caps><T s={28} serif b mt={4}>{done ? (n.won ? t('app.four_more_years') : t('app.the_people_have_spoken')) : t('app.the_country_is_voting')}</T>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 }}><View><Caps>{t('app.president', { p1: name })}</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: K.green, fontSize: 40, fontWeight: '800', fontFamily: SERIF }}>{us}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13, marginBottom: 12 }}>{t('app.270_to_win')}</Text><View style={{ alignItems: 'flex-end' }}><Caps>{t('app.challenger')}</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: K.red, fontSize: 40, fontWeight: '800', fontFamily: SERIF }}>{them}</Text></View></View>
    <View style={{ height: 12, flexDirection: 'row', backgroundColor: K.card2, borderRadius: 6, overflow: 'hidden', marginTop: 6 }}><View style={{ width: pct((us / 538) * 100), backgroundColor: K.green }} /><View style={{ flex: 1 }} /><View style={{ width: pct((them / 538) * 100), backgroundColor: K.red }} /><View style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, backgroundColor: K.text }} /></View>
    <View style={{ marginTop: 12 }}><ElectoralMap width={width} margins={n.states ?? {}} onPick={() => {}} mode="results" textColor={K.text} hidden={done ? undefined : hidden} compact /></View>
    {!done ? lastCalls.map((c) => <T key={c} s={14} mt={4} c={(n.states?.[c] ?? 0) > 0 ? K.green : K.red}>{(((n.states?.[c] ?? 0) > 0) ? t('app.called_for_president', { p1: E.STATE_BY_CODE[c].name, p2: E.STATE_BY_CODE[c].ev, p3: name }) : t('app.called_for_the_challenger', { p1: E.STATE_BY_CODE[c].name, p2: E.STATE_BY_CODE[c].ev }))}</T>) : <Card tint={n.won ? K.green : K.red}><T s={20} serif b c={n.won ? K.green : K.red}>{n.won ? t('app.president_wins_re_election', { p1: name }) : t('app.president_is_defeated', { p1: name })}</T><T s={14} c={K.sub} mt={4}>{t('app.to_in_the_electoral_college', { p1: (n.evFor ?? 0), p2: (n.evAgainst ?? 0) })}</T></Card>}
    {done ? <><Btn label={t('app.continue')} onPress={onDone} />{onShare ? <Btn kind="ghost" testID="share-election" label={t('app.share_election_result')} onPress={onShare} /> : null}</> : <Btn kind="quiet" label={t('app.skip_to_the_result')} onPress={() => setK(total)} />}</View>);
}
