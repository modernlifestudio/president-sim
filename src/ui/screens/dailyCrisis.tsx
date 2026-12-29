import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, ScrollView, Pressable, Text } from 'react-native';
import * as E from '../../engine';
import { K, T, Caps, Card, Btn, Chip, Row, Section } from '../kit';
import { Icon } from '../Icon';
import { t, hasKey, INTL_TAG, getLocale, type UiKey } from '../../i18n';
import { localizeScenario, localizeEvent } from '../../i18n/content';
import { useLocale } from '../../i18n/react';

type DState = E.DailyCrisisState;
type Mode = E.DailyMode;

export interface DailyCrisisScreenProps {
  state: DState;
  today: string;
  hasPass: boolean;
  passPrice: string;
  startDate?: string | null;
  startMode?: Mode;
  onChange: (s: DState) => void;
  onCompleted: (outcome: E.StreakOutcome, date: string, mode: Mode, score: number) => void;
  onShare: (text: string) => void;
  onBuyPass: () => void;
  onRestore: () => void;
  onEnableReminder: (hour: number) => Promise<'scheduled' | 'denied' | 'unavailable'>;
  onDismissReminder: () => void;
  onDisableReminder: () => void;
  onLeaderboards: () => void;
  onClose: () => void;
}

const GRADES: { grade: E.DailyGrade; range: string; key: UiKey }[] = [
  { grade: 'A', range: '90–100', key: 'daily.grade_A' },
  { grade: 'B', range: '75–89', key: 'daily.grade_B' },
  { grade: 'C', range: '60–74', key: 'daily.grade_C' },
  { grade: 'D', range: '40–59', key: 'daily.grade_D' },
  { grade: 'F', range: '0–39', key: 'daily.grade_F' },
];
/** Adds a short explanation to the shared score without adding a spoiler. */
function withScoreScale(text: string): string {
  return text + (getLocale() === 'ja' ? '' : ' ') + t('daily.share_scale');
}

const titleKey = (id: string) => ('daily.title_' + id) as UiKey;
function fmtDate(key: string): string {
  try { return new Intl.DateTimeFormat(INTL_TAG[getLocale()], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(key + 'T00:00:00Z')); } catch { return key; }
}
function hourLabel(h: number): string {
  try { return new Intl.DateTimeFormat(INTL_TAG[getLocale()], { hour: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 1, h))); } catch { return String(h); }
}

export function DailyGoalCard(p: { state: DState; today: string; hasPass: boolean; onOpen: () => void }) {
  const done = E.completedToday(p.state, p.today);
  const streak = E.currentStreak(p.state, p.today);
  const title = E.unlockedTitle(p.state.bestStreak);
  const best = E.bestScoreFor(p.state, p.today);
  return (
    <Card bar={K.gold}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Caps c={K.gold}>{t('daily.today_goal')}</Caps>
        <View style={{ flex: 1 }} />
        {p.hasPass ? <Chip tone="brass" label={t('daily.pass_badge')} /> : null}
      </View>
      <T s={14} c={K.sub} mt={6}>{done && best !== null ? t('daily.goal_done', { p1: best }) : t('daily.same_for_all')}</T>
      <T s={13} c={K.sub} mt={2}>{t('daily.streak_value', { p1: streak })}{title ? ' · ' + t(titleKey(title.id)) : ''}</T>
      <Btn small kind={done ? 'ghost' : 'primary'} testID="daily-goal" label={done ? t('daily.view_result') : t('daily.play')} onPress={p.onOpen} />
    </Card>
  );
}

export function DailyCrisisScreen(p: DailyCrisisScreenProps) {
  const [date, setDate] = useState<string | null>(p.startDate ?? null);
  const [mode, setMode] = useState<Mode>(p.startMode ?? 'standard');
  const [choices, setChoices] = useState<string[]>([]);
  const [showingOutcome, setShowingOutcome] = useState(false);
  const [finished, setFinished] = useState<{ score: number; outcome: E.StreakOutcome | null } | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [scrollRequest, setScrollRequest] = useState(0);
  const [reminderNote, setReminderNote] = useState('');
  const hubScroll = useRef<ScrollView>(null);
  const actionLock = useRef(false);
  const locale = useLocale();
  useEffect(() => { actionLock.current = false; }, [date, mode, choices, finished, showingOutcome]);
  useEffect(() => {
    if (!scrollRequest) return;
    const timer = setTimeout(() => hubScroll.current?.scrollToEnd({ animated: true }), 100);
    return () => clearTimeout(timer);
  }, [scrollRequest]);

  const step = useMemo(() => (date && !finished ? E.dailyStep(date, mode, choices) : null), [date, mode, choices, finished]);
  const shown = useMemo(() => (step && date ? E.localizeDailyStep(step, date, mode, choices, (d) => localizeScenario(d), (e) => localizeEvent(e)) : null), [step, date, mode, choices, locale]);

  const showOffer = () => { setShowPass(true); setScrollRequest((n) => n + 1); };
  const start = (d: string, m: Mode) => {
    const today = E.utcDateKey();
    if (!E.canPlayDaily(d, today, p.hasPass) || (m === 'hard' && !E.canPlayHardMode(p.hasPass))) {
      setDate(null); setFinished(null); showOffer(); return;
    }
    actionLock.current = false;
    setDate(d); setMode(m); setChoices([]); setShowingOutcome(false); setFinished(null);
  };
  const handleReminder = async (hour: number) => {
    const r = await p.onEnableReminder(hour);
    setReminderNote(r === 'scheduled' ? '' : r === 'denied' ? t('daily.reminder_denied') : t('daily.reminder_unavailable'));
    return r;
  };
  const backToHub = () => { setDate(null); setChoices([]); setShowingOutcome(false); setFinished(null); };

  const choose = (id: string) => {
    if (!date || !step || showingOutcome || actionLock.current) return;
    const today = E.utcDateKey();
    // A run already started before midnight UTC may finish, but is then saved as a past crisis.
    const finishingPreviousDay = date === E.addDays(today, -1) && (mode !== 'hard' || E.canPlayHardMode(p.hasPass));
    if (!finishingPreviousDay && (!E.canPlayDaily(date, today, p.hasPass) || (mode === 'hard' && !E.canPlayHardMode(p.hasPass)))) {
      backToHub(); showOffer(); return;
    }
    const opt = step.options.find((o) => o.id === id);
    if (!opt) return;
    actionLock.current = true;
    const next = [...choices, id];
    setChoices(next);
    setShowingOutcome(true);
    if (next.length >= E.dailyDecisionCount(mode)) {
      const score = E.dailyScore(date, mode, next);
      const outcome = E.recordDailyRun(p.state, date, mode, next, today);
      p.onChange(outcome.state);
      p.onCompleted(outcome, date, mode, score);
      setFinished({ score, outcome });
    }
  };

  const header = (title: string, onBack: () => void) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 }}>
      <Pressable accessibilityRole="button" testID="daily-back" onPress={onBack} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, minWidth: 44 }}>
        <Icon name="back" size={18} color={K.gold} /><Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 15, marginLeft: 4 }}>{t('app.back')}</Text>
      </Pressable>
      <View style={{ flex: 1 }} />
      <Caps>{title}</Caps>
    </View>
  );

  // ---------------- outcome of the previous choice
  if (date && showingOutcome && choices.length > 0) {
    const previousChoices = choices.slice(0, -1);
    const previous = E.dailyStep(date, mode, previousChoices);
    const localized = previous ? E.localizeDailyStep(previous, date, mode, previousChoices, (d) => localizeScenario(d), (e) => localizeEvent(e)) : null;
    const chosen = localized?.options.find((o) => o.id === choices[choices.length - 1]);
    const effects = previous && chosen ? E.dailyCrisisEffects(previous, chosen.id).filter((e) => Number(e.v) !== 0) : [];
    return (
      <ScrollView key={'outcome-' + date + mode + choices.length} contentContainerStyle={{ paddingBottom: 40 }}>
        {header(t('daily.title'), backToHub)}
        <View style={{ paddingHorizontal: 16 }}>
          {localized ? <T s={13} c={K.sub} mt={6}>{t('daily.decision_of', { p1: localized.index + 1, p2: localized.total })}{mode === 'hard' ? ' · ' + t('daily.hard') : ''}</T> : null}
          <Card bar={K.ink}>
            <View testID="daily-outcome">
              <Caps c={K.ink}>{t('daily.what_happened')}</Caps>
              {localized ? <T s={20} serif b mt={6}>{localized.headline}</T> : null}
              {chosen ? <T s={13} c={K.sub} mt={6}>{t('daily.your_choice', { p1: chosen.label })}</T> : null}
              {chosen?.reaction ? <T s={16} mt={12}>{chosen.reaction}</T> : effects.length > 0 ? (
                <View style={{ marginTop: 12 }}>
                  <T s={15}>{t('daily.impact')}</T>
                  {effects.map((e, i) => {
                    const key = 'daily.impact_' + (e.s ?? (e.rel ? 'relations' : e.faction ? 'faction' : e.tension ? 'tension' : ''));
                    const label = hasKey(key) ? t(key) : (e.s ?? '');
                    const value = Number(e.v);
                    return (
                      <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                        <T s={15} flex>{label}</T>
                        <T s={15} b>{(value > 0 ? '+' : '−') + Math.abs(value).toLocaleString(INTL_TAG[getLocale()])}</T>
                      </View>
                    );
                  })}
                </View>
              ) : <T s={16} mt={12}>{t('daily.action_taken')}</T>}
              <View style={{ marginTop: 8 }}>
                <Btn kind="ink" testID="daily-continue" label={t('app.continue')} onPress={() => {
                  if (actionLock.current) return;
                  actionLock.current = true;
                  setShowingOutcome(false);
                }} />
              </View>
            </View>
          </Card>
        </View>
      </ScrollView>
    );
  }

  // ---------------- result card
  if (date && finished) {
    const streak = E.currentStreak(p.state, p.today);
    const grade = E.dailyGrade(finished.score);
    const shareText = withScoreScale(t('daily.share_text', { p1: fmtDate(date), p2: finished.score, p3: streak })) + (mode === 'hard' ? ' ' + t('daily.share_hard') : '');
    const askReminder = !p.state.reminderAsked && p.state.played > 0;
    const entries = E.dailyBreakdown(date, mode, choices);
    return (
      <ScrollView key="result" contentContainerStyle={{ paddingBottom: 40 }}>
        {header(t('daily.title'), backToHub)}
        <View style={{ paddingHorizontal: 16 }}>
          <Card tint={K.gold}>
            <Caps c={K.gold}>{t('daily.result')} · {fmtDate(date)}{mode === 'hard' ? ' · ' + t('daily.hard') : ''}</Caps>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 8 }}>
              <Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 60, fontWeight: '700' }}>{finished.score}</Text>
              <T s={18} c={K.sub}>{' / 100'}</T>
              <View style={{ flex: 1 }} />
              <T s={28} serif b>{grade}</T>
            </View>
            <T s={14} mt={6}>{t('daily.score_explanation')}</T>
            {entries.length > 0 ? (
              <View testID="daily-breakdown" style={{ marginTop: 14 }}>
                <Caps>{t('daily.your_decisions')}</Caps>
                {entries.map((entry, i) => {
                  const localized = E.localizeDailyStep(entry.step, date, mode, choices.slice(0, i), (d) => localizeScenario(d), (e) => localizeEvent(e));
                  const chosen = localized.options.find((o) => o.id === entry.option.id) ?? entry.option;
                  const color = entry.rating === 'best' || entry.rating === 'good' ? K.green : entry.rating === 'risky' ? K.amber : entry.rating === 'worst' ? K.red : K.sub;
                  return (
                    <View key={i} testID={'daily-breakdown-' + i} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: K.border }}>
                      <T s={14} b>{(i + 1) + '. ' + localized.headline}</T>
                      <T s={13} c={K.sub} mt={2}>{chosen.label}</T>
                      <T s={13} b c={color} mt={3}>{t(('daily.rating_' + entry.rating) as UiKey)}</T>
                    </View>
                  );
                })}
              </View>
            ) : null}
            <View testID="daily-grades" style={{ marginTop: 12 }}>
              <Caps>{t('daily.grades')}</Caps>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4, columnGap: 12, rowGap: 2 }}>
                {GRADES.map((g) => (
                  <T key={g.grade} s={12} b={g.grade === grade} c={g.grade === grade ? K.text : K.sub}>
                    {g.grade + ' ' + g.range + ' (' + t(g.key) + ')'}
                  </T>
                ))}
              </View>
            </View>
            <View style={{ height: 1, backgroundColor: K.border, marginTop: 12 }} />
            <T s={14} mt={10}>{t('daily.streak_value', { p1: streak })}</T>
            {finished.outcome?.freezeUsed ? <T s={13} c={K.sub} mt={4}>{t('daily.freeze_saved')}</T> : null}
            {date !== p.today ? <T s={13} c={K.sub} mt={4}>{t('daily.archive_no_streak')}</T> : null}
            <Btn kind="ink" testID="daily-share" label={t('daily.share')} onPress={() => p.onShare(shareText)} />
          </Card>
          {askReminder ? <ReminderCard state={p.state} onDismiss={p.onDismissReminder} onEnable={handleReminder} /> : null}
          {reminderNote ? <T s={13} c={K.sub} mt={8}>{reminderNote}</T> : null}
          {mode === 'standard' && p.hasPass && !p.state.runs[date]?.hard ? <Btn kind="ghost" label={t('daily.try_hard')} onPress={() => start(date, 'hard')} /> : null}
          <Btn kind="quiet" label={t('daily.back_to_daily')} onPress={backToHub} />
        </View>
      </ScrollView>
    );
  }

  // ---------------- decision
  if (date && shown) {
    const hideHints = mode === 'hard';
    return (
      <ScrollView key={date + mode + choices.length} contentContainerStyle={{ paddingBottom: 40 }}>
        {header(t('daily.title'), backToHub)}
        <View style={{ paddingHorizontal: 16 }}>
          <T s={13} c={K.sub} mt={6}>{t('daily.decision_of', { p1: shown.index + 1, p2: shown.total })}{mode === 'hard' ? ' · ' + t('daily.hard') : ''}</T>
          <Card>
            <T s={20} serif b>{shown.headline}</T>
            <T s={15} mt={6}>{shown.situation}</T>
            {shown.briefing && !hideHints ? (
              <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderColor: K.border }}>
                <Caps>{t('daily.briefing')}</Caps>
                <T s={13} c={K.sub} mt={3}>{shown.briefing}</T>
              </View>
            ) : null}
          </Card>
          <View testID="daily-question">
            <T s={17} serif b mt={18}>{t('daily.what_do_you_do')}</T>
          </View>
          {shown.options.map((o) => (
            <Pressable key={o.id} accessibilityRole="button" testID={'daily-option-' + o.id} onPress={() => choose(o.id)} style={{ backgroundColor: K.card, borderWidth: 1, borderColor: K.border, borderRadius: 8, padding: 12, marginTop: 8, minHeight: 44, justifyContent: 'center' }}>
              <T s={16} b>{o.label}</T>
              {!hideHints && o.hint ? <T s={13} c={K.sub} mt={2}>{o.hint}</T> : null}
            </Pressable>
          ))}
        </View>
      </ScrollView>
    );
  }

  // ---------------- hub
  const streak = E.currentStreak(p.state, p.today);
  const title = E.unlockedTitle(p.state.bestStreak);
  const nextTitle = E.nextTitle(p.state.bestStreak);
  const doneToday = E.completedToday(p.state, p.today);
  const todayBest = E.bestScoreFor(p.state, p.today);
  return (
    <ScrollView key="hub" ref={hubScroll} contentContainerStyle={{ paddingBottom: 40 }}>
      {header(t('daily.title'), p.onClose)}
      <View style={{ paddingHorizontal: 16 }}>
        <Card bar={K.gold}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Caps c={K.gold}>{fmtDate(p.today)}</Caps>
            <View style={{ flex: 1 }} />
            {p.hasPass ? <Chip tone="brass" label={t('daily.pass_badge')} /> : null}
          </View>
          <T s={24} serif b mt={4}>{t('daily.title')}</T>
          <T s={14} c={K.sub} mt={4}>{t('daily.same_for_all')}</T>
          {doneToday && todayBest !== null ? <><T s={16} b mt={8}>{t('daily.goal_done', { p1: todayBest })}</T><Btn small kind="ghost" testID="daily-share-today" label={t('daily.share')} onPress={() => p.onShare(withScoreScale(t('daily.share_text', { p1: fmtDate(p.today), p2: todayBest, p3: streak })) + (p.state.runs[p.today]?.standard?.score === todayBest ? '' : ' ' + t('daily.share_hard')))} /></> : null}
          <Btn testID="daily-play" label={doneToday ? t('daily.play_again') : t('daily.play')} onPress={() => start(p.today, 'standard')} />
          <Btn kind="ghost" testID="daily-hard" label={p.hasPass ? t('daily.hard') : t('daily.hard_locked')} onPress={() => { if (!E.canPlayHardMode(p.hasPass)) { showOffer(); return; } start(p.today, 'hard'); }} />
          {p.hasPass ? <T s={12} c={K.sub} mt={4}>{t('daily.no_hints')}</T> : null}
        </Card>

        <Card>
          <Row>
            <View style={{ flex: 1 }}><Caps>{t('daily.streak')}</Caps><T s={22} b mt={2}>{String(streak)}</T></View>
            <View style={{ flex: 1 }}><Caps>{t('daily.best')}</Caps><T s={22} b mt={2}>{String(p.state.bestStreak)}</T></View>
          </Row>
          <T s={13} c={K.sub} mt={6}>{E.freezeAvailableThisWeek(p.state, p.today) ? t('daily.freeze_ready') : t('daily.freeze_used')}</T>
          <T s={14} mt={8}>{t('daily.title_label')}: {title ? t(titleKey(title.id)) : t('daily.no_title')}</T>
          {nextTitle ? <T s={13} c={K.sub} mt={2}>{t('daily.next_title', { p1: t(titleKey(nextTitle.id)), p2: nextTitle.streak })}</T> : null}
          <Btn small kind="ghost" label={t('daily.leaderboards')} onPress={p.onLeaderboards} />
        </Card>

        <Section title={t('daily.archive')} />
        {E.archiveDates(p.today).map((d) => {
          const best = E.bestScoreFor(p.state, d);
          const allowed = E.canPlayDaily(d, p.today, p.hasPass);
          return (
            <Pressable key={d} accessibilityRole="button" testID={'daily-archive-' + d} onPress={() => { if (!allowed) { showOffer(); return; } start(d, 'standard'); }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingVertical: 8, borderBottomWidth: 1, borderColor: K.border }}>
              <T s={15} flex>{fmtDate(d)}</T>
              <T s={14} c={K.sub}>{!allowed ? t('daily.locked') : best !== null ? t('daily.score_value', { p1: best }) : t('daily.archive_play')}</T>
            </Pressable>
          );
        })}

        {!p.state.reminderAsked && p.state.played > 0 ? <ReminderCard state={p.state} onDismiss={p.onDismissReminder} onEnable={handleReminder} /> : null}
        {p.state.reminderAsked ? <ReminderSettings state={p.state} note={reminderNote} onEnable={handleReminder} onDisable={() => { setReminderNote(''); p.onDisableReminder(); }} /> : null}

        {!p.hasPass || showPass ? (
          <Card bar={K.brass}>
            <Caps c={K.brass}>{t('daily.pass')}</Caps>
            <T s={14} mt={6}>{t('daily.pass_body')}</T>
            <T s={12} c={K.sub} mt={4}>{t('daily.pass_free_note')}</T>
            {!p.hasPass ? <Btn testID="daily-buy-pass" label={t('daily.buy', { p1: p.passPrice })} onPress={p.onBuyPass} /> : <T s={14} b mt={6}>{t('daily.owned')}</T>}
            <Btn small kind="quiet" label={t('app.restore_purchases')} onPress={p.onRestore} />
          </Card>
        ) : null}
      </View>
    </ScrollView>
  );
}

const HOURS = [7, 8, 12, 18, 19, 21];
function HourPicker({ hour, set }: { hour: number; set: (h: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10, gap: 8 }}>
      {[0, 3].map((offset) => (
        <View key={offset} style={{ flexDirection: 'row', width: '100%', gap: 8 }}>
          {HOURS.slice(offset, offset + 3).map((h) => {
            const selected = h === hour;
            return (
              <Pressable key={h} testID={'daily-reminder-hour-' + h} accessibilityRole="button" accessibilityLabel={hourLabel(h)} accessibilityState={{ selected }} onPress={() => set(h)}
                style={{ flex: 1, minWidth: 44, minHeight: 44, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1, borderColor: selected ? K.ink : K.border, backgroundColor: selected ? K.ink : K.card, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                {selected ? <Text maxFontSizeMultiplier={1.35} style={{ color: K.onInk, fontSize: 14, fontWeight: '700', marginRight: 4 }}>{'✓'}</Text> : null}
                <T s={14} b={selected} c={selected ? K.onInk : K.text}>{hourLabel(h)}</T>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function ReminderCard(p: { state: DState; onDismiss: () => void; onEnable: (h: number) => Promise<'scheduled' | 'denied' | 'unavailable'> }) {
  const [hour, setHour] = useState(p.state.reminderHour);
  const busy = useRef(false);
  return (
    <Card bar={K.gold}>
      <Caps c={K.gold}>{t('daily.reminder_title')}</Caps>
      <T s={15} mt={6}>{t('daily.reminder_body')}</T>
      <HourPicker hour={hour} set={setHour} />
      <Btn small testID="daily-reminder-on" label={t('daily.reminder_on')} onPress={async () => {
        if (busy.current) return;
        busy.current = true;
        try { await p.onEnable(hour); } finally { busy.current = false; }
      }} />
      <Btn small kind="quiet" label={t('daily.reminder_off')} onPress={() => { if (!busy.current) p.onDismiss(); }} />
    </Card>
  );
}

function ReminderSettings(p: { state: DState; note: string; onEnable: (h: number) => Promise<'scheduled' | 'denied' | 'unavailable'>; onDisable: () => void }) {
  const [hour, setHour] = useState(p.state.reminderHour);
  return (
    <Card>
      <Caps>{t('daily.reminder_title')}</Caps>
      <HourPicker hour={hour} set={setHour} />
      {p.note ? <T s={13} c={K.sub} mt={4}>{p.note}</T> : null}
      <Btn small kind="ghost" label={p.state.reminderEnabled ? t('daily.reminder_update') : t('daily.reminder_on')} onPress={() => { void p.onEnable(hour); }} />
      {p.state.reminderEnabled ? <Btn small kind="quiet" label={t('daily.reminder_turn_off')} onPress={p.onDisable} /> : null}
    </Card>
  );
}
