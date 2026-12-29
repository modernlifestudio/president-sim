import React, { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, ScrollView, Share } from 'react-native';
import * as D from '../../engine/debateNight';
import { nt } from '../../i18n/debateNight';
import { useLocale } from '../../i18n/react';
import { asyncStorageAdapter as storage } from '../storage';
import { K, T, Caps, Card, Btn, Choice } from '../kit';
import { submitDebateNightScore, openGameCenterDashboard } from '../gameCenter';
import { storeLink } from '../growth';

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 15000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') update(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return now;
}

function timeText(e: D.DebateEvent, now: number): string {
  const status = D.debateStatus(e, now);
  if (status === 'ended') return nt('ended');
  const c = D.countdown(e, now);
  const time = c.d > 0 ? nt('days', c) : c.h > 0 ? nt('hours', c) : nt('minutes', { m: Math.max(1, c.m) });
  return nt(status === 'upcoming' ? 'starts' : 'ends', { time });
}

export function DebateNightBanner({ onOpen }: { onOpen: (id: string) => void }) {
  useLocale();
  const now = useNow();
  const e = D.bannerEvent(now);
  if (!e) return null;
  return (<Card bar={K.brass}>
    <Caps c={K.brass}>{nt('label')} · {nt('free')}</Caps>
    <T s={18} serif b mt={4}>{nt(e.titleKey)}</T>
    <T s={13} c={K.sub} mt={4}>{timeText(e, now)}</T>
    <Btn small kind="ghost" testID="debate-night-banner" label={nt('open')} onPress={() => onOpen(e.id)} />
  </Card>);
}

// Serialize saves across screen instances so closing and reopening cannot lose progress.
const sharedChain = { current: Promise.resolve() as Promise<void> };

export function DebateNightScreen({ id, onClose, onShare }: { id: string; onClose: () => void; onShare: () => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const current = chosen ?? id;
  if (!D.DEBATE_EVENTS.some((x) => x.id === current)) {
    return <DebateNightHub onChoose={setChosen} onClose={onClose} />;
  }
  return <DebateNightEvent key={current} id={current} onClose={onClose} onShare={onShare} />;
}

/** Lists every Debate Night event; shown when an event link does not match an event. */
function DebateNightHub({ onChoose, onClose }: { onChoose: (id: string) => void; onClose: () => void }) {
  useLocale();
  const now = useNow();
  const events = [...D.DEBATE_EVENTS].sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
  return (<ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} testID="debate-night-hub">
    <Btn small kind="quiet" label={nt('close')} onPress={onClose} testID="debate-night-close" />
    <Caps c={K.brass} mt={18}>{nt('label')} · {nt('free')}</Caps>
    {events.map((e) => (<Card key={e.id} mt={14}>
      <T s={21} serif b>{nt(e.titleKey)}</T>
      <T s={13} c={K.sub} mt={4}>{timeText(e, now)}</T>
      <Btn small kind="ghost" testID={'debate-night-hub-' + e.id} label={nt('open')} onPress={() => onChoose(e.id)} />
    </Card>))}
    <T s={12} c={K.sub} mt={12}>{nt('fictional')}</T>
  </ScrollView>);
}

function DebateNightEvent({ id, onClose, onShare }: { id: string; onClose: () => void; onShare: () => void }) {
  useLocale();
  const now = useNow();
  const e = D.DEBATE_EVENTS.find((x) => x.id === id)!;
  const [save, setSave] = useState<D.DebateSave | null>(null);
  const ref = useRef<D.DebateSave | null>(null);
  const chain = sharedChain;
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ key: string; points: number } | null>(null);

  const report = async (interactive = false) => {
    const cur = ref.current;
    if (!cur) return;
    const event = D.canReportDebate(cur, Date.now());
    const pending = cur.pending;
    if (!event || !pending) return;
    const score = D.runScore(event, pending);
    const ok = await submitDebateNightScore(event.leaderboardId, score, interactive, pending.day, Date.parse(event.endUtc));
    if (!ok || !ref.current) return;
    const task = chain.current.then(async () => {
      const latest = ref.current;
      if (!latest || !latest.pending) return;
      if (JSON.stringify(latest.pending) !== JSON.stringify(pending)) return;
      const next = { ...latest, pending: null };
      await storage.setItem(D.DEBATE_NIGHT_KEY, JSON.stringify(next));
      ref.current = next; setSave(next);
    }).catch(() => undefined);
    chain.current = task;
    await task;
  };

  useEffect(() => {
    let live = true;
    sharedChain.current.then(() => D.loadDebate(storage)).then((s) => {
      if (!live) return;
      ref.current = s; setSave(s);
      void report(false);
    }).catch(() => { if (live) setError(nt('saveError')); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);

  const change = (fn: (s: D.DebateSave) => D.DebateSave, after?: (s: D.DebateSave) => void) => {
    chain.current = chain.current.then(async () => {
      if (!ref.current) return;
      try {
        const next = fn(ref.current);
        await storage.setItem(D.DEBATE_NIGHT_KEY, JSON.stringify(next));
        ref.current = next; setSave(next); setError('');
        after?.(next);
      } catch {
        setError(e && D.debateStatus(e, Date.now()) !== 'live' ? (D.debateStatus(e, Date.now()) === 'ended' ? nt('ended') : timeText(e, Date.now())) : nt('saveError'));
      }
    });
  };

  if (!e) return (<ScrollView contentContainerStyle={{ padding: 20 }}><T s={18}>{nt('unknown')}</T><Btn label={nt('close')} onPress={onClose} /></ScrollView>);
  const status = D.debateStatus(e, now);
  const day = D.debateDay(now);
  const key = D.debateRunKey(e.id, day);
  const run = save?.runs[key];
  const finished = !!run && D.runFinished(e, run);
  const index = run?.choices.length ?? 0;
  const crisis = run && !finished ? e.crises[index] : null;
  // Keep the feedback visible even after the final choice.
  const visibleFeedback = feedback && feedback.key.startsWith(key + '|') ? feedback : null;

  return (<ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
    <Btn small kind="quiet" label={nt('close')} onPress={onClose} testID="debate-night-close" />
    <Caps c={K.brass} mt={18}>{nt('label')} · {nt('free')}</Caps>
    <T s={30} serif b mt={6}>{nt(e.titleKey)}</T>
    <T s={14} c={K.sub} mt={6}>{timeText(e, now)}</T>
    <T s={15} mt={12}>{nt(e.introKey)}</T>
    <T s={12} c={K.sub} mt={6}>{nt('fictional')}</T>

    {!save && !error ? <T mt={16}>{nt('loading')}</T> : null}
    {save && status === 'live' ? <>
      {visibleFeedback ? <Card><T s={20} serif b>{nt('gained', { n: visibleFeedback.points })}</T>
        <Btn testID="debate-night-next" label={nt('next')} onPress={() => setFeedback(null)} /></Card>
      : crisis && run ? <>
        <T s={13} c={K.sub} mt={20}>{nt('step', { n: index + 1, total: e.crises.length })}</T>
        <Card><T s={21} serif b>{nt(crisis.id + '.t')}</T><T s={15} mt={8}>{nt(crisis.id + '.b')}</T></Card>
        {crisis.options.map((o, i) => <Choice key={o.key} on={false} title={nt(o.key)} testID={'debate-night-option-' + i}
          onPress={() => change((s) => {
            const currentDay = D.debateDay(Date.now());
            const current = s.runs[D.debateRunKey(e.id, currentDay)];
            if (currentDay !== day || !current || current.choices.length !== index) throw new Error('Day changed');
            return D.chooseDebate(s, e, i, Date.now());
          }, () => {
            setFeedback({ key: key + '|' + index, points: o.points });
            if (index + 1 === e.crises.length) void report(false);
          })} />)}
      </> : finished && run ? <Card mt={16}>
        <T s={24} serif b>{nt('result', { n: D.runScore(e, run) })}</T>
        <T c={K.sub} mt={6}>{nt('best', { n: save.best[key] ?? D.runScore(e, run) })}</T>
        <Btn label={nt('share')} onPress={() => {
          onShare();
          void Share.share({ message: nt('shareText', { n: D.runScore(e, run), title: nt(e.titleKey), link: D.debateLink(e.id) }) + '\n' + storeLink() })
            .catch(() => setError(nt('shareFail')));
        }} />
        <Btn kind="ghost" label={nt('again')} onPress={() => change((s) => D.startDebate(s, e, Date.now()))} />
      </Card>
      : <Btn testID="debate-night-start" label={nt('play')} onPress={() => change((s) => D.startDebate(s, e, Date.now()))} />}
    </> : null}

    <Card mt={16}><T s={13} c={K.sub}>{nt('daily')}</T>
      <Btn kind="ghost" small label={nt('leaderboard')} onPress={() => {
        void (async () => {
          await report(true);
          const ok = await openGameCenterDashboard('leaderboards');
          if (!ok) setError(nt('gcFail'));
        })().catch(() => setError(nt('gcFail')));
      }} />
    </Card>
    {error ? <T s={14} c={K.red} mt={12}>{error}</T> : null}
  </ScrollView>);
}
