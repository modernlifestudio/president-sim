import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Share, TextInput, View, useWindowDimensions } from 'react-native';
import Svg, { Path as SvgPath } from 'react-native-svg';
import { STATES, STATE_BY_CODE } from '../../engine/data/states';
import * as P from '../../engine/electionNight';
import * as H from '../../engine/headToHead';
import type { Entitlements, PurchaseResult } from '../../engine/entitlements';
import { mt } from '../../i18n/multiplayer';
import { useLocale } from '../../i18n/react';
import { asyncStorageAdapter as storage } from '../storage';
import { K, T, Caps, Card, Btn, Pills, Choice, Row } from '../kit';
import { US_PATHS, US_VIEWBOX } from '../usMapPaths';
import { submitHeadToHeadScore, openGameCenterDashboard } from '../gameCenter';
import { storeLink } from '../growth';

export type MultiplayerMode = 'hub' | 'election' | 'h2h';
export const PLAYER_COLORS = ['#2F6FCB', '#C7443E', '#2E8B62', '#D49A22'];

interface Props {
  initial: MultiplayerMode;
  incoming?: string | null;
  ent: Entitlements;
  electionPrice: string;
  passPrice: string;
  onBuyElection: () => Promise<PurchaseResult>;
  onBuyPass: () => Promise<PurchaseResult>;
  onRestore: () => Promise<void>;
  onShare: () => void;
  onClose: () => void;
}

const signed = (n: number) => (n > 0 ? '+' : '') + n;
const nameOf = (g: P.PartyGame, i: number) => g.players[i].name || mt('player', { n: i + 1 });

export function MultiplayerScreen(props: Props) {
  useLocale();
  const [mode, setMode] = useState<MultiplayerMode>(props.initial);
  const title = mode === 'election' ? mt('enTitle') : mode === 'h2h' ? mt('h2hTitle') : mt('hub');
  return (<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
    <Row>
      <Btn small kind="quiet" label={mode === 'hub' ? mt('close') : mt('back')} onPress={() => mode === 'hub' ? props.onClose() : setMode('hub')} testID="multiplayer-back" />
    </Row>
    <T s={30} serif b mt={12}>{title}</T>
    {mode === 'hub' ? <>
      <Card mt={16}><T s={20} serif b>{mt('enTitle')}</T><T s={14} c={K.sub} mt={6}>{mt('enIntro')}</T>
        <Btn testID="open-election-night" label={mt('enTitle')} onPress={() => setMode('election')} /></Card>
      <Card mt={12}><T s={20} serif b>{mt('h2hTitle')}</T><T s={14} c={K.sub} mt={6}>{mt('h2hIntro')}</T>
        <Btn testID="open-head-to-head" label={mt('h2hTitle')} onPress={() => setMode('h2h')} /></Card>
    </> : mode === 'election' ? <ElectionNight {...props} /> : <HeadToHead {...props} />}
    {mode !== 'hub' ? <Btn kind="quiet" label={mt('close')} onPress={props.onClose} /> : null}
  </ScrollView>);
}

function inputStyle() {
  return { color: K.text, borderColor: K.border, borderWidth: 1, borderRadius: 4, backgroundColor: K.card, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44, marginTop: 8, fontSize: 16 };
}

async function shareText(message: string, onShare: () => void, setError: (s: string) => void) {
  try {
    onShare();
    await Share.share({ message: message + '\n' + storeLink() });
  } catch { setError(mt('shareFail')); }
}

function PartyMap({ g }: { g: P.PartyGame }) {
  const { width } = useWindowDimensions();
  const w = Math.min(width, 600) - 68;
  const revealed = new Set(P.REVEAL_ORDER.slice(0, g.revealed));
  const box = US_VIEWBOX.split(' ').map(Number);
  return (<Svg width={w} height={w * box[3] / box[2]} viewBox={US_VIEWBOX} accessibilityLabel={mt('results')}>
    {US_PATHS.map((p) => <SvgPath key={p.code} d={p.path} fill={revealed.has(p.code) ? PLAYER_COLORS[P.finalWinner(g, p.code)] : '#8A9099'} stroke={K.card} strokeWidth={2} />)}
  </Svg>);
}

function ElectionNight(props: Props) {
  const unlocked = props.ent.electionNight === true;
  const [g, setG] = useState<P.PartyGame | null>(null);
  const ref = useRef<P.PartyGame | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [setup, setSetup] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [count, setCount] = useState<'2' | '3' | '4'>('2');
  const [names, setNames] = useState(['', '', '', '']);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const writes = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let live = true;
    storage.getItem(P.PARTY_KEY).then((raw) => {
      if (!live) return;
      const saved = raw ? JSON.parse(raw) : null;
      if (P.isPartyGame(saved)) { ref.current = saved; setG(saved); }
      else setSetup(true);
      setLoaded(true);
    }).catch(() => { if (live) { setError(mt('saveError')); setSetup(true); setLoaded(true); } });
    return () => { live = false; };
  }, []);

  const commit = (action: P.PartyAction | null, fresh?: P.PartyGame) => {
    try {
      const current = ref.current;
      const next = fresh ?? (current ? P.partyAct(current, action!, unlocked) : null);
      if (!next) return;
      if (!current || current.phase !== next.phase || current.turn !== next.turn || current.round !== next.round) setSelected(null);
      ref.current = next; setG(next); setError('');
      writes.current = writes.current.then(() => storage.setItem(P.PARTY_KEY, JSON.stringify(next))).catch(() => setError(mt('saveError')));
    } catch { setError(mt('actionError')); }
  };

  const locked = !!g && !unlocked && g.round > 0 && g.phase !== 'finished';
  const finished = g?.phase === 'finished';
  useEffect(() => {
    if (!finished || !g || g.revealed >= P.REVEAL_ORDER.length) return;
    const timer = setTimeout(() => commit({ kind: 'reveal' }), 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g, finished]);

  const buy = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await props.onBuyElection();
      if (r !== 'purchased' && r !== 'restored' && r !== 'cancelled') setError(mt('purchaseFail'));
    } catch { setError(mt('purchaseFail')); }
    finally { setBusy(false); }
  };

  const startNew = () => {
    commit(null, P.createParty(names.slice(0, Number(count)), Math.floor(Math.random() * 0x100000000)));
    setSetup(false); setConfirm(false);
  };

  if (!loaded) return <T mt={12}>{mt('loading')}</T>;
  const err = error ? <T s={14} c={K.red} mt={10}>{error}</T> : null;

  if (setup || !g) return <>
    <T s={15} c={K.sub} mt={10}>{mt('enIntro')}</T>
    {!unlocked ? <T s={14} mt={10}>{mt('previewNote')}</T> : null}
    <Caps mt={18}>{mt('players')}</Caps>
    <Pills opts={['2', '3', '4'] as const} v={count} set={setCount} />
    {Array.from({ length: Number(count) }, (_, i) => <TextInput key={i} testID={'party-name-' + i} value={names[i]} maxLength={16}
      placeholder={mt('player', { n: i + 1 })} placeholderTextColor={K.sub} accessibilityLabel={mt('player', { n: i + 1 })}
      onChangeText={(v) => setNames((old) => old.map((x, j) => j === i ? v : x))} style={[inputStyle(), { borderLeftColor: PLAYER_COLORS[i], borderLeftWidth: 4 }]} />)}
    {err}
    <Btn testID="party-start" label={mt('start')} onPress={() => g && g.phase !== 'finished' ? setConfirm(true) : startNew()} />
    {confirm ? <Card><T>{mt('confirmNew')}</T><Btn kind="danger" label={mt('replace')} onPress={startNew} /><Btn kind="quiet" label={mt('cancel')} onPress={() => setConfirm(false)} /></Card> : null}
    {g ? <Btn kind="ghost" label={mt('resume')} onPress={() => { setSetup(false); setConfirm(false); }} /> : null}
  </>;

  const player = P.currentPlayer(g);
  const p = g.players[player];
  const optionChoice = (phase: keyof typeof P.PARTY_COSTS, prefix: string, i: number) => {
    const cost = P.PARTY_COSTS[phase][i];
    const enabled = P.canAfford(g, phase, i);
    return <View key={i} style={{ opacity: enabled ? 1 : 0.45 }} pointerEvents={enabled ? 'auto' : 'none'}>
      <Choice on={false} testID={'party-' + phase + '-' + i} title={mt(prefix + i) + ' · ' + mt('cost', { n: cost })}
        sub={mt(prefix + i + 's')} onPress={() => commit({ kind: phase, option: i, state: selected ?? undefined })} />
    </View>;
  };

  if (locked || g.phase === 'preview') return <>
    {!unlocked ? <Card mt={16}><T s={22} serif b>{mt('previewEnd')}</T><T s={15} mt={8}>{mt('previewNote')}</T>
      <Btn testID="party-unlock" label={mt('unlock', { price: props.electionPrice })} disabled={busy} onPress={() => { void buy(); }} />
      <Btn kind="ghost" label={mt('restore')} onPress={() => { void props.onRestore(); }} /></Card>
      : <Btn label={mt('continue')} onPress={() => commit({ kind: 'continue' })} />}
    {err}
    <Btn kind="quiet" label={mt('newGame')} onPress={() => setSetup(true)} />
  </>;

  if (g.phase === 'finished') {
    const result = P.partyResult(g);
    const headline = result.winners.length === 1 ? mt('winner', { name: nameOf(g, result.winners[0]) })
      : mt('tie', { names: result.winners.map((i) => nameOf(g, i)).join(', ') });
    return <>
      <T s={19} b mt={16}>{result.complete ? headline : mt('revealing')}</T>
      <Card><PartyMap g={g} /></Card>
      {g.players.map((_, i) => <Row key={i} mt={12}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: PLAYER_COLORS[i], alignSelf: 'center' }} />
        <T flex b>{nameOf(g, i)}</T><T>{mt('ev', { n: result.totals[i] })}</T></Row>)}
      <T s={12} c={K.sub} mt={10}>{mt('mostWins')}</T>
      {!result.complete ? <Btn kind="ghost" label={mt('showAll')} onPress={() => commit({ kind: 'revealAll' })} /> : <>
        <Btn label={mt('share')} onPress={() => { void shareText(mt('enShare', { result: headline, scores: g.players.map((_, i) => nameOf(g, i) + ': ' + result.totals[i]).join(' · ') }), props.onShare, setError); }} />
        <Btn kind="ghost" label={mt('newGame')} onPress={() => setSetup(true)} />
      </>}
      {err}
    </>;
  }

  const debate = P.debateFor(g);
  return <>
    <Row mt={10}><T flex s={14} c={K.sub}>{mt('round', { n: g.round + 1, total: P.PARTY_ROUNDS })}</T>
      <T s={14} c={K.sub}>{mt('funds', { n: p.funds })}</T></Row>
    {g.phase === 'handoff' ? <Card mt={16}>
      <View style={{ height: 5, backgroundColor: PLAYER_COLORS[player], marginBottom: 16 }} />
      <T s={24} serif b center>{mt('pass', { name: nameOf(g, player) })}</T>
      <Btn testID="party-ready" label={mt('ready')} onPress={() => commit({ kind: 'start' })} />
    </Card> : <>
      <T s={21} serif b mt={18} c={K.text}>{nameOf(g, player)} · {mt(g.phase === 'state' ? 'phaseState' : g.phase === 'ad' ? 'phaseAd' : g.phase === 'debate' ? 'phaseDebate' : 'phaseScandal')}</T>
      {g.phase === 'state' ? <>
        <T s={14} c={K.sub} mt={6}>{mt('stateHelp')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          {P.roundStates(g).map((code) => <Choice key={code} half on={selected === code} color={PLAYER_COLORS[P.stateLeader(g, code)]}
            title={STATE_BY_CODE[code].name} sub={mt('ev', { n: STATE_BY_CODE[code].ev })} onPress={() => setSelected(code)} />)}
        </View>
        {selected ? <>{optionChoice('state', 'rally', 0)}{optionChoice('state', 'rally', 1)}</> : null}
      </> : null}
      {g.phase === 'ad' ? <View style={{ marginTop: 10 }}>{[0, 1, 2].map((i) => optionChoice('ad', 'ad', i))}</View> : null}
      {g.phase === 'debate' ? <>
        <Card><T s={16}>{mt('debate' + debate.topic)}</T><T s={13} c={K.sub} mt={8}>{mt('debtip', { topic: mt('topic' + debate.answer) })}</T></Card>
        <View style={{ marginTop: 10 }}>{[0, 1, 2].map((i) => <Choice key={i} on={false} title={mt('d' + i)} onPress={() => commit({ kind: 'debate', option: i })} />)}</View>
        <T s={12} c={K.sub} mt={6}>{mt('dNote')}</T>
      </> : null}
      {g.phase === 'scandal' ? <>
        <Card tint={K.red}><T s={16}>{mt('sc' + P.scandalFor(g))}</T></Card>
        <View style={{ marginTop: 10 }}>{[0, 1, 2].map((i) => optionChoice('scandal', 's', i))}</View>
      </> : null}
    </>}
    {g.phase !== 'handoff' ? <Card mt={16}><Caps>{mt('polls')}</Caps>
      {g.players.map((_, i) => {
        const ev = STATES.reduce((sum, s) => sum + (P.stateLeader(g, s.code) === i ? s.ev : 0), 0);
        return <Row key={i} mt={6}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: PLAYER_COLORS[i], alignSelf: 'center' }} /><T flex s={13}>{nameOf(g, i)}</T><T s={13}>{mt('ev', { n: ev })}</T></Row>;
      })}
    </Card> : null}
    {err}
    <Btn kind="quiet" small label={mt('newGame')} onPress={() => setSetup(true)} />
  </>;
}

function HeadToHead(props: Props) {
  const [s, setS] = useState<H.H2HState | null>(null);
  const ref = useRef<H.H2HState | null>(null);
  const [input, setInput] = useState('');
  const [friend, setFriend] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const [now, setNow] = useState(() => Date.now());

  // Persist before changing the visible state, so a created code always consumes its allowance.
  const transact = (fn: (cur: H.H2HState) => H.H2HState, failure = 'actionError') => {
    const task = chain.current.then(async () => {
      if (!ref.current) return;
      try {
        const next = fn(ref.current);
        await H.saveH2H(storage, next);
        ref.current = next; setS(next); setError('');
        if (next.active) {
          const run = next.runs.find((r) => r.code === next.active);
          if (run?.finished && !run.reported) void report(run);
        }
      } catch (e) {
        setError(e instanceof Error && e.message === 'Invalid challenge code' ? mt('invalid') : mt(failure));
      }
    });
    chain.current = task;
    return task;
  };

  const report = async (run: H.H2HRun, interactive = false) => {
    const ok = await submitHeadToHeadScore(run.score, interactive);
    if (ok) {
      const task = chain.current.then(async () => {
        const cur = ref.current; if (!cur) return;
        const latest = cur.runs.find((r) => r.code === run.code); if (!latest) return;
        const next = H.updateH2HRun(cur, { ...latest, reported: true });
        await H.saveH2H(storage, next);
        ref.current = next; setS(next);
      }).catch(() => undefined);
      chain.current = task;
    }
    return ok;
  };

  useEffect(() => {
    let live = true;
    chain.current = (async () => {
      try {
        const loaded = await H.loadH2H(storage);
        if (!live) return;
        ref.current = loaded; setS(loaded);
      } catch { if (live) setError(mt('saveError')); }
    })();
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!s || !props.incoming) return;
    const code = H.parseChallenge(props.incoming);
    if (code) {
      if (ref.current?.active !== code) void transact((cur) => H.joinChallenge(cur, code));
    } else setError(mt('invalid'));
    // Apply an incoming link only when it arrives or after loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.incoming, s === null]);

  useEffect(() => {
    const run = s?.runs.find((r) => r.code === s.active);
    setFriend(run?.friendScore !== undefined ? String(run.friendScore) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.active]);

  useEffect(() => {
    if (!ref.current) return;
    for (const r of ref.current.runs) if (r.finished && !r.reported) void report(r);
    // Retry unsent scores when the screen loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s === null]);

  if (!s) return <T mt={12} c={error ? K.red : K.text}>{error || mt('loading')}</T>;
  const run = s.runs.find((r) => r.code === s.active) ?? null;
  const hasPass = props.ent.challengePass === true;
  const err = error ? <T s={14} c={K.red} mt={10}>{error}</T> : null;

  const send = (r: H.H2HRun, final = false) => {
    const message = final ? mt('scoreShare', { n: r.score, code: r.code }) : mt('sendText', { code: r.code });
    void shareText(message + '\n' + H.challengeLink(r.code), props.onShare, setError);
  };

  if (!run) return <>
    <T s={15} c={K.sub} mt={10}>{mt('h2hIntro')}</T>
    <Card mt={16}>
      <T s={14}>{hasPass ? mt('unlimited') : H.freeCodesLeft(s, now) ? mt('freeOne') : mt('freeNone')}</T>
      <Btn testID="h2h-create" label={mt('create')} disabled={busy || !H.canCreateChallenge(s, hasPass, now)} onPress={() => {
        setBusy(true);
        void transact((cur) => H.createChallenge(cur, hasPass, Date.now()).state).finally(() => { setBusy(false); setNow(Date.now()); });
      }} />
      {!hasPass && !H.freeCodesLeft(s, now) ? <>
        <Btn kind="ghost" label={mt('buyPass', { price: props.passPrice })} disabled={busy} onPress={() => {
          setBusy(true);
          void props.onBuyPass().then((r) => { if (r !== 'purchased' && r !== 'restored' && r !== 'cancelled') setError(mt('purchaseFail')); })
            .catch(() => setError(mt('purchaseFail'))).finally(() => setBusy(false));
        }} />
        <Btn kind="quiet" small label={mt('restore')} onPress={() => { void props.onRestore(); }} />
      </> : null}
    </Card>
    <Card mt={12}>
      <T b>{mt('enter')}</T>
      <TextInput testID="h2h-code" value={input} onChangeText={setInput} placeholder="ABC234" placeholderTextColor={K.sub}
        autoCapitalize="characters" autoCorrect={false} accessibilityLabel={mt('enter')} maxLength={500} style={inputStyle()} />
      <Btn testID="h2h-join" kind="ghost" label={mt('join')} onPress={() => {
        if (!H.parseChallenge(input)) { setError(mt('invalid')); return; }
        void transact((cur) => H.joinChallenge(cur, input)).then(() => setInput(''));
      }} />
    </Card>
    {err}
    {s.runs.length ? <T s={18} b mt={22}>{mt('saved')}</T> : null}
    {s.runs.map((r) => <Choice key={r.code} on={false} title={r.code}
      sub={r.finished ? mt('score', { n: r.score }) : mt('inProgress')}
      onPress={() => { void transact((cur) => ({ ...cur, active: r.code })); }} />)}
    <Btn kind="quiet" label={mt('leaderboard')} onPress={() => { void openGameCenterDashboard('leaderboards').then((ok) => { if (!ok) setError(mt('gcFail')); }); }} />
  </>;

  const steps = H.challengeEvents(run.code);
  const index = run.choices.length;
  const step = steps[index];
  return <>
    <Card mt={14}><Caps>{mt('code')}</Caps><T s={28} b center mt={4}>{run.code}</T>
      <Btn small kind="ghost" testID="h2h-send" label={mt('send')} onPress={() => send(run)} /></Card>
    <Row mt={16} gap={8}>
      {([['approval', run.approval], ['economy', run.economy], ['security', run.security]] as const).map(([k, v]) =>
        <View key={k} style={{ flex: 1, alignItems: 'center' }}><T s={20} b>{v}</T><T s={12} c={K.sub} center>{mt(k)}</T></View>)}
    </Row>
    <T s={13} c={K.sub} center mt={8}>{mt('funds', { n: run.funds })}</T>
    {!run.finished && step ? <>
      <T s={13} c={K.sub} mt={18}>{mt('step', { year: Math.floor(index / 2) + 1, half: mt(index % 2 === 0 ? 'first' : 'second') })}</T>
      <Card><T s={20} serif b>{mt(step.event.id)}</T><T s={15} mt={8}>{mt(step.event.id + '_b')}</T></Card>
      <View style={{ marginTop: 10 }}>{step.event.options.map((o, i) => {
        const disabled = o.cost > run.funds;
        const a = o.approval + (i === 1 ? 1 + step.modifier : 0);
        return <View key={i} style={{ opacity: disabled ? 0.45 : 1 }} pointerEvents={disabled ? 'auto' : 'none'}>
          <Choice on={false} testID={'h2h-option-' + i} title={mt('o' + i) + ' · ' + mt('cost', { n: o.cost })}
            sub={mt('effect', { a: signed(a), e: signed(o.economy), s: signed(o.security) })}
            onPress={() => { void transact((cur) => {
              const latest = cur.runs.find((r) => r.code === run.code)!;
              if (latest.choices.length !== index) return cur;
              return H.updateH2HRun(cur, H.chooseH2H(latest, i));
            }); }} />
        </View>;
      })}</View>
    </> : <Card mt={16}>
      <T s={22} serif b>{mt('termEnd')}</T>
      <T s={28} b mt={8}>{mt('score', { n: run.score })}</T>
      <Btn label={mt('shareScore')} onPress={() => send(run, true)} />
      <Btn kind="ghost" label={mt('leaderboard')} onPress={() => {
        void (async () => {
          await report(run, true);
          const ok = await openGameCenterDashboard('leaderboards');
          if (!ok) setError(mt('gcFail'));
        })();
      }} />
      <T b mt={16}>{mt('friendScore')}</T>
      <TextInput value={friend} onChangeText={setFriend} keyboardType="number-pad" maxLength={4}
        accessibilityLabel={mt('friendScore')} placeholder={mt('friendScore')} placeholderTextColor={K.sub} style={inputStyle()} />
      <Btn small kind="ghost" label={mt('compare')} onPress={() => {
        if (!/^\d{1,4}$/.test(friend.trim()) || Number(friend) > 1000) { setError(mt('badScore')); return; }
        void transact((cur) => {
          const latest = cur.runs.find((r) => r.code === run.code)!;
          return H.updateH2HRun(cur, { ...latest, friendScore: Number(friend) });
        });
      }} />
      {run.friendScore !== undefined ? <T mt={10}>{run.score === run.friendScore ? mt('draw') : run.score > run.friendScore
        ? mt('ahead', { n: run.score - run.friendScore }) : mt('behind', { n: run.friendScore - run.score })}</T> : null}
    </Card>}
    {err}
    <Btn kind="quiet" label={mt('allSaved')} onPress={() => { void transact((cur) => ({ ...cur, active: null })); }} />
  </>;
}
