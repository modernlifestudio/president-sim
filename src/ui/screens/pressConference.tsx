import React, { useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, ScrollView, View } from 'react-native';
import * as E from '../../engine';
import { pt as t } from '../../i18n/pressConference';
import { useLocale } from '../../i18n/react';
import { K, T, Caps, Card, Btn, Choice, Row, Bar } from '../kit';

const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(Math.round(n * 10) / 10).toString();
const toneColor = (n: number) => (n > 0 ? K.green : n < 0 ? K.red : K.sub);

function Effects({ approval, media, voters }: { approval: number; media: number; voters: Record<E.VoterBlocId, number> }) {
  return <View style={{ marginTop: 6 }}>
    {([['Approval', approval], ['Media coverage', media]] as [string, number][]).map(([k, v]) => <Row key={k}><T s={13} flex>{t(k)}</T><T s={13} b c={toneColor(v)}>{signed(v)}</T></Row>)}
    {E.BLOC_IDS.filter((id) => Math.abs(voters[id] ?? 0) >= 0.05).map((id) => <Row key={id}>
      <T s={13} flex c={K.sub}>{t(E.pressVoterBlocName(id))}</T><T s={13} c={toneColor(voters[id])}>{signed(voters[id])}</T>
    </Row>)}
  </View>;
}

export function PressConferenceScreen({ g, onChanged, onClose }: { g: E.GameState; onChanged: () => void; onClose: () => void }) {
  useLocale();
  const [, setRev] = useState(0);
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<E.PressConferenceResult | null>(null);
  const [left, setLeft] = useState(E.PRESS_SECONDS);
  const savedRun = g.pressConference?.active ?? null;
  const run = savedRun && savedRun.turn === g.turn && !g.gameOver ? savedRun : null;
  const answered = run?.answers.length ?? 0;
  const answering = useRef(false);

  const closeRef = useRef<() => void>(() => undefined);
  const close = () => { onChanged(); onClose(); };
  closeRef.current = close;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeRef.current(); return true; });
    return () => sub.remove();
  }, []);

  const answer = (a: E.PressAnswer) => {
    if (answering.current) return;
    answering.current = true;
    const r = E.answerPressQuestion(g, a);
    if (!r.ok) setNotice(t(r.text));
    if (r.finished) {
      const f = E.finishPressConference(g);
      if (f.ok && f.result) setResult(f.result); else setNotice(t(f.text));
    }
    onChanged();
    setRev((x) => x + 1);
    setTimeout(() => { answering.current = false; }, 250);
  };

  // Rapid questions: each one has a short clock. The clock pauses while the app is in the background.
  useEffect(() => {
    if (!run || result) return;
    setLeft(E.PRESS_SECONDS);
    let elapsed = 0;
    let lastTick = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, now - lastTick);
      lastTick = now;
      if (AppState.currentState && AppState.currentState !== 'active') return;
      elapsed += Math.min(delta, 1000);
      const remain = E.PRESS_SECONDS - Math.floor(elapsed / 1000);
      if (remain <= 0) {
        if (answering.current) return;
        clearInterval(timer); setLeft(0); answer('timeout');
      } else setLeft(remain);
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, answered, result]);

  if (result) {
    return <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
      <Card mt={8} bar={K.brass}>
        <Caps c={K.brass}>{t('Press conference')}</Caps>
        <View testID="press-score"><T s={30} serif b mt={6}>{result.score}/100</T></View>
        <T s={16} b mt={2}>{t(E.pressScoreLabel(result.score))}</T>
        <Effects approval={result.approval} media={result.media} voters={result.voters} />
        {result.notes.map((n) => <T key={n} s={13} c={K.sub} mt={6}>{t(n)}</T>)}
      </Card>
      <Caps mt={22}>{t('How you answered')}</Caps>
      {result.answers.map((a) => <Card key={a.index}>
        <T s={14} b>{t(E.TOPIC_TEXT[a.topic])}</T>
        <T s={13} c={K.sub} mt={2}>{a.answer === 'timeout' ? t('No answer in time') : t(E.STYLE_TEXT[a.answer].label)} {'\u00b7'} {a.score}/100</T>
        <T s={13} mt={2}>{t(a.note)}</T>
      </Card>)}
      <Btn testID="press-done" label={t('Done')} onPress={onClose} />
    </ScrollView>;
  }

  if (run && run.questions[answered]) {
    const q = run.questions[answered];
    const last = run.answers[run.answers.length - 1];
    return <ScrollView key={answered} contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
      <Row><View style={{ flex: 1 }}><Caps c={K.brass}>{t('Press conference')}</Caps></View>
        <Btn small kind="quiet" testID="press-leave" label={t('Leave')} onPress={close} /></Row>
      <Row mt={10}><T s={13} c={K.sub} flex>{t('Question {{n}} of {{total}}', { n: answered + 1, total: E.PRESS_QUESTIONS })}</T>
        <View testID="press-timer"><T s={13} b c={left <= 5 ? K.red : K.sub}>{t('{{s}}s', { s: left })}</T></View></Row>
      <Bar v={left} max={E.PRESS_SECONDS} color={left <= 5 ? K.red : K.brass} />
      <Card mt={14}>
        <Caps>{t(E.TOPIC_TEXT[q.topic])}</Caps>
        <T s={19} serif b mt={6}>{t(q.question)}</T>
        <T s={12} c={K.sub} mt={8}>{q.reporter} {'\u00b7'} {q.outlet}</T>
      </Card>
      {last ? <T s={13} c={K.sub} mt={8}>{t(last.note)}</T> : null}
      <View style={{ marginTop: 8 }}>
        {E.PRESS_STYLES.map((s) => <View key={s} style={{ marginTop: 8 }}>
          <Choice testID={'press-answer-' + s} on={false} title={t(E.STYLE_TEXT[s].label)} sub={t(E.STYLE_TEXT[s].sub)} onPress={() => answer(s)} />
        </View>)}
      </View>
      {notice ? <T s={14} c={K.red} mt={10}>{notice}</T> : null}
    </ScrollView>;
  }

  const blocked = E.pressConferenceBlocked(g);
  const s = g.pressConference;
  return <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
    <Btn small kind="quiet" testID="press-close" label={t('Close')} onPress={onClose} />
    <T s={30} serif b mt={12}>{t('Press conference')}</T>
    <T s={14} c={K.sub} mt={6}>{t('Take {{n}} rapid questions from the White House press corps on the issues of the day. You have {{s}} seconds for each answer.', { n: E.PRESS_QUESTIONS, s: E.PRESS_SECONDS })}</T>
    <T s={13} c={K.sub} mt={6}>{t('Your answers move approval, media coverage and voter groups. One press conference per month.')}</T>
    {s && s.held ? <T s={13} c={K.sub} mt={6}>{t('Held: {{n}} \u00b7 Best: {{b}}/100', { n: s.held, b: s.best })}</T> : null}
    {blocked ? <T s={14} c={K.sub} mt={12}>{t(blocked)}</T> : null}
    <Btn testID="press-start" label={t('Start press conference')} disabled={!!blocked} onPress={() => {
      const r = E.startPressConference(g);
      if (!r.ok) setNotice(t(r.text)); else setNotice('');
      onChanged(); setRev((x) => x + 1);
    }} />
    {notice ? <T s={14} c={K.red} mt={10}>{notice}</T> : null}
    {s?.history.length ? <>
      <Caps mt={24}>{t('Past press conferences')}</Caps>
      {s.history.slice(0, 5).map((h, i) => <Card key={h.turn + '-' + i}>
        <T s={15} b>{h.score}/100 {'\u00b7'} {t(E.pressScoreLabel(h.score))}</T>
        <T s={13} c={K.sub} mt={2}>{t('Approval')} {signed(h.approval)}</T>
      </Card>)}
    </> : null}
  </ScrollView>;
}
