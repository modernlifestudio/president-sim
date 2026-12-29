import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, View } from 'react-native';
import type { GameState } from '../../engine/types';
import * as V from '../../engine/voters';
import { refreshPolls } from '../../engine/elections';
import { vt as t } from '../../i18n/voters';
import { useLocale } from '../../i18n/react';
import { K, T, Caps, Card, Btn, Pills, Choice, Bar, Row } from '../kit';

const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n * 100) / 100).toString();

function Reactions({ d }: { d: Record<V.VoterBlocId, number> }) {
  const rows = V.VOTER_BLOCS.filter((b) => Math.abs(d[b.id] ?? 0) >= 0.05);
  if (!rows.length) return <T s={13} c={K.sub}>{t('No immediate change')}</T>;
  return <View style={{ marginTop: 6 }}>
    {rows.map((b) => <Row key={b.id}><T s={13} flex>{t(b.name)}</T><T s={13} b c={d[b.id] > 0 ? K.green : K.red}>{signed(d[b.id])}</T></Row>)}
  </View>;
}

function budgetText(cost: number): string {
  if (cost === 0) return t('No change to the annual deficit');
  return cost > 0
    ? t('Annual deficit increases by {{n}} billion dollars', { n: Math.abs(cost) })
    : t('Annual deficit decreases by {{n}} billion dollars', { n: Math.abs(cost) });
}

export function VotersScreen({ g, onChanged, onClose }: { g: GameState; onChanged: () => void; onClose: () => void }) {
  useLocale();
  const [tab, setTab] = useState<'voters' | 'policies'>(g.office === 'president' ? 'policies' : 'voters');
  const [area, setArea] = useState<V.PolicyArea>('housing');
  const [selected, setSelected] = useState<string | null>(null);
  const [bloc, setBloc] = useState<V.VoterBlocId | null>(null);
  const [plan, setPlan] = useState<V.PolicyPlan>({ ...V.DEFAULT_PLAN });
  const [confirmEnd, setConfirmEnd] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [, setRev] = useState(0);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selected) setSelected(null); else onClose();
      return true;
    });
    return () => sub.remove();
  }, [selected, onClose]);

  const act = (fn: () => { ok: boolean; text: string }, success: string) => {
    const r = fn();
    if (r.ok) {
      refreshPolls(g); setNotice(t(success)); setSelected(null); setConfirmEnd(null); onChanged();
    } else setNotice(t(r.text));
    setRev((x) => x + 1);
  };

  const s = V.viewVoters(g);
  const p = selected ? V.previewPolicy(g, selected, plan) : null;
  const funding = (Object.keys(V.POLICY_FUNDING) as V.PolicyFunding[]).filter((f) => f !== 'offset' || (p?.policy.costBn ?? 0) > 0);

  return <ScrollView key={selected ?? tab} contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
    <Btn small kind="quiet" testID="voters-close" label={selected ? t('Back to policies') : t('Close')} onPress={() => { if (selected) setSelected(null); else onClose(); }} />
    <T s={30} serif b mt={12}>{t('Voters and policies')}</T>
    <T s={13} c={K.sub} mt={4}>{t('Political capital: {{n}}', { n: Math.floor(g.capital * 10) / 10 })}</T>
    {notice ? <Card><T s={14}>{notice}</T></Card> : null}

    {p ? <>
      <T s={23} serif b mt={18}>{t(p.policy.name)}</T>
      <Card>
        <Caps>{t('Benefit')}</Caps><T s={14} mt={3}>{t(p.policy.benefit)}</T>
        <Caps mt={10}>{t('Drawback')}</Caps><T s={14} mt={3}>{t(p.policy.drawback)}</T>
      </Card>
      <Caps mt={18}>{t('Scale')}</Caps>
      <Pills opts={Object.keys(V.POLICY_SCALES) as V.PolicyScale[]} v={plan.scale} set={(scale) => setPlan({ ...plan, scale })} label={(x) => t(V.POLICY_SCALES[x].name)} testPrefix="policy-scale-" />
      <Caps mt={12}>{t('Funding')}</Caps>
      <Pills opts={funding} v={plan.funding} set={(f) => setPlan({ ...plan, funding: f })} label={(x) => t(V.POLICY_FUNDING[x].name)} testPrefix="policy-funding-" />
      <T s={13} c={K.sub} mt={4}>{t(V.POLICY_FUNDING[plan.funding].text)}</T>
      <Caps mt={12}>{t('Rollout')}</Caps>
      <Pills opts={Object.keys(V.POLICY_ROLLOUTS) as V.PolicyRollout[]} v={plan.rollout} set={(rollout) => setPlan({ ...plan, rollout })} label={(x) => t(V.POLICY_ROLLOUTS[x].name)} testPrefix="policy-rollout-" />
      <T s={13} c={K.sub} mt={4}>{t(V.POLICY_ROLLOUTS[plan.rollout].text)}</T>

      <Card mt={18}>
        <T s={16} b>{t('Expected results')}</T>
        <T s={14} mt={6}>{budgetText(p.costBn)}</T>
        <T s={13} c={K.sub} mt={4}>{t('The program runs for 12 months after it starts. Its budget impact ends when the program ends.')}</T>
        <Caps mt={14}>{t('Voter approval')}</Caps><Reactions d={p.voters} />
        <Caps mt={14}>{t('Effects each month')}</Caps>
        {(Object.keys(p.effects) as V.PolicyEffect[]).map((k) => <Row key={k}>
          <T s={13} flex>{t(V.POLICY_EFFECT_LABELS[k])}</T><T s={13}>{signed(p.effects[k] ?? 0)}</T>
        </Row>)}
        {p.initialInflation > 0 ? <T s={13} c={K.sub} mt={10}>{t('One-time inflation increase: {{n}}', { n: p.initialInflation })}</T> : null}
      </Card>
      {V.previewInteractions(g, p).map((x) => <Card key={x.id}><T s={14} b>{t(x.name)}</T><T s={13} c={K.sub} mt={4}>{t(x.text)}</T></Card>)}
      {p.blocker ? <T s={13} c={K.red} mt={12}>{t(p.blocker)}</T> : null}
      <Btn testID="adopt-policy" disabled={!!p.blocker} label={t('Adopt for {{n}} political capital', { n: p.capital })}
        onPress={() => act(() => V.adoptPolicy(g, p.policy.id, plan), 'Policy adopted.')} />
    </> : <>
      <Pills opts={['policies', 'voters'] as const} v={tab} set={(x) => { setTab(x); setNotice(''); }} label={(x) => t(x === 'policies' ? 'Policies' : 'Voter groups')} testPrefix="voters-tab-" />
      {tab === 'voters' ? <>
        <T s={14} c={K.sub} mt={10}>{t('Every voter group starts undecided. Your laws, orders, budgets and policy programs change their approval, which affects your election prospects.')}</T>
        {V.VOTER_BLOCS.map((b) => {
          const block = V.outreachBlocker(g, b.id);
          return <Card key={b.id}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: bloc === b.id }} onPress={() => setBloc(bloc === b.id ? null : b.id)}>
              <Row><T s={16} b flex>{t(b.name)}</T><T s={16} b>{Math.round(s.approval[b.id]) + '%'}</T></Row>
              <Bar v={s.approval[b.id]} max={100} color={s.approval[b.id] >= 50 ? K.green : K.brass} />
              <T s={13} c={K.sub} mt={6}>{t(b.priority)}</T>
            </Pressable>
            {bloc === b.id ? <>
              <T s={12} c={K.sub} mt={8}>{t('{{n}}% of voters', { n: Math.round(b.share * 100) })}</T>
              <Btn small kind="ghost" testID={'town-hall-' + b.id} disabled={!!block} label={t('Hold a town hall (1 political capital)')}
                onPress={() => act(() => V.holdTownHall(g, b.id), 'Town hall held.')} />
              {block ? <T s={12} c={K.sub} mt={4}>{t(block)}</T> : null}
            </> : null}
          </Card>;
        })}
        {s.history.length ? <>
          <Caps mt={22}>{t('Recent reactions')}</Caps>
          {s.history.slice(0, 5).map((h, i) => <Card key={h.turn + '-' + i}>
            <T s={14} b>{h.kind === 'repeal' ? t('Ended early: {{name}}', { name: t(h.title) }) : h.kind === 'outreach' ? t('Town hall: {{name}}', { name: t(h.title) }) : t(h.title)}</T>
            <Reactions d={h.deltas} />
          </Card>)}
        </> : null}
      </> : <>
        <Caps mt={18}>{t('Active programs ({{n}}/{{max}})', { n: s.active.length, max: V.MAX_ACTIVE_POLICIES })}</Caps>
        {!s.active.length ? <T s={14} c={K.sub} mt={6}>{t('No policy programs are active.')}</T> : null}
        {s.active.map((a) => <Card key={a.policyId}>
          <T s={16} b>{t(V.DEEP_POLICIES.find((x) => x.id === a.policyId)?.name ?? a.policyId)}</T>
          <T s={13} c={K.sub} mt={4}>{a.applied ? t('{{n}} months remaining', { n: Math.max(0, a.endTurn - g.turn) }) : t('Starts in {{n}} months', { n: Math.max(0, a.startTurn - g.turn) })}</T>
          <T s={13} c={K.sub} mt={2}>{budgetText(a.costBn)}</T>
          {confirmEnd === a.policyId ? <>
            <T s={13} mt={8}>{t('Ending this program costs 1 political capital and reverses half of its initial effect on voter groups.')}</T>
            <Row><Btn flex small kind="danger" label={t('End program')} onPress={() => act(() => V.repealPolicy(g, a.policyId), 'Policy ended.')} />
              <Btn flex small kind="ghost" label={t('Cancel')} onPress={() => setConfirmEnd(null)} /></Row>
          </> : <Btn small kind="quiet" label={t('End program…')} disabled={g.gameOver || g.office !== 'president' || !!g.dynasty?.pending || g.capital < 1} onPress={() => setConfirmEnd(a.policyId)} />}
        </Card>)}
        {V.policyInteractions(g).map((x) => <Card key={x.id}><T s={14} b>{t(x.name)}</T><T s={13} c={K.sub} mt={4}>{t(x.text)}</T></Card>)}

        <Caps mt={22}>{t('New programs')}</Caps>
        {g.office !== 'president' || g.gameOver ? <T s={13} c={K.sub} mt={6}>{t(g.gameOver ? 'This game has ended.' : 'Only the President can adopt these policies.')}</T> : null}
        <Pills opts={V.POLICY_AREAS.map((a) => a.id)} v={area} set={setArea} label={(x) => t(V.POLICY_AREAS.find((a) => a.id === x)!.name)} testPrefix="policy-area-" />
        {V.DEEP_POLICIES.filter((x) => x.area === area).map((x) => <View key={x.id} style={{ marginTop: 6 }}>
          <Choice testID={'policy-' + x.id} on={false} title={t(x.name)} sub={t(x.benefit) + ' ' + t(x.drawback)}
            perks={[
              t('Supports: {{groups}}', { groups: V.VOTER_BLOCS.filter((_, i) => x.voters[i] > 0).map((b) => t(b.name)).join(', ') }),
              t('Opposes: {{groups}}', { groups: V.VOTER_BLOCS.filter((_, i) => x.voters[i] < 0).map((b) => t(b.name)).join(', ') }),
              budgetText(x.costBn),
            ]}
            onPress={() => { setPlan({ ...V.DEFAULT_PLAN }); setSelected(x.id); setNotice(''); }} />
        </View>)}
      </>}
    </>}
  </ScrollView>;
}
