import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import * as E from '../../engine';
import type { GameState } from '../../engine/types';
import { loadContent } from '../../content/loader';
import { getScenario } from '../../engine/scenarios/registry';
import { K, T, Caps, Card, Btn, Row, Section, KV } from '../kit';
import { dt } from '../../i18n/dynasty';
import { INTL_TAG, getLocale } from '../../i18n';
import { useLocale } from '../../i18n/react';
import { localizeEvent, localizeScenario, localizeContent, catalogLabel } from '../../i18n/content';

function num(n: number, digits = 0): string {
  try { return new Intl.NumberFormat(INTL_TAG[getLocale()], { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n); }
  catch { return n.toFixed(digits); }
}
function role(r: E.DynastyRole): string {
  return r === 'vp' ? dt('vpRole') : r === 'heir' ? dt('heir') : dt('founder');
}
function party(g: GameState, p: E.PartyId): string {
  if (p === 'C' && g.settings.customParty) return g.settings.customParty.name;
  return dt('party' + p);
}
function years(t: { fromYear: number; toYear: number }) { return dt('years', { from: t.fromYear, to: t.toYear }); }

export function legacyDecisionText(g: GameState, d: E.LegacyDecision): string {
  const db = loadContent();
  if (d.kind === 'law') {
    const b = db.bills.find((x) => x.title === d.title);
    const bc = E.BILLS3.find((x) => x.title === d.title);
    const title = b ? localizeContent('bills', b.id, b).title : bc ? localizeContent('bills', bc.id, bc).title : d.title;
    return dt('signed', { title });
  }
  if (d.kind === 'veto') {
    const b = db.bills.find((x) => x.title === d.title) ?? E.BILLS3.find((x) => x.title === d.title);
    return dt('vetoed', { title: b ? localizeContent('bills', b.id, b).title : d.title });
  }
  if (d.kind === 'order') {
    const o = db.eos.find((x) => x.title === d.title);
    return dt('ordered', { title: o ? localizeContent('orders', o.id, o).title : d.title });
  }
  if (d.kind === 'event' && d.eventId && db.events[d.eventId]) {
    const raw = db.events[d.eventId];
    const ev = localizeEvent(raw);
    const idx = raw.options.findIndex((o) => o.label === d.choice);
    return dt('decision', { title: E.personalize(g, ev.title), choice: E.personalize(g, idx >= 0 ? ev.options[idx]?.label ?? d.choice : d.choice) });
  }
  if (d.kind === 'scenario' && d.scenarioId) {
    const def = getScenario(d.scenarioId);
    if (def) {
      const loc = localizeScenario(def) as typeof def;
      let choice = d.choice;
      const findId = (o: unknown): string | undefined => {
        if (!o || typeof o !== 'object') return undefined;
        if (Array.isArray(o)) { for (const x of o) { const f = findId(x); if (f) return f; } return undefined; }
        const obj = o as Record<string, unknown>;
        if (obj.label === d.choice && typeof obj.id === 'string') return obj.id;
        for (const v of Object.values(obj)) { const f = findId(v); if (f) return f; }
        return undefined;
      };
      const id = findId(def);
      if (id) {
        const search = (o: unknown): string | undefined => {
          if (!o || typeof o !== 'object') return undefined;
          if (Array.isArray(o)) { for (const x of o) { const f = search(x); if (f) return f; } return undefined; }
          const obj = o as Record<string, unknown>;
          if (obj.id === id && typeof obj.label === 'string') return obj.label;
          for (const v of Object.values(obj)) { const f = search(v); if (f) return f; }
          return undefined;
        };
        choice = search(loc) ?? choice;
      }
      return dt('decision', { title: E.personalize(g, loc.name), choice: E.personalize(g, choice) });
    }
  }
  if (d.kind === 'diplomacy') {
    const country = g.foreign.find((f) => f.name === d.title);
    const action = ['visit', 'sanction', 'trade', 'aid'].includes(d.choice) ? dt(d.choice) : d.choice;
    return dt('decision', { title: catalogLabel('foreign.' + (country?.id ?? ''), d.title), choice: action });
  }
  return dt('decision', { title: d.title, choice: d.choice });
}

export function dynastyShareText(g: GameState): string {
  const terms = g.dynasty?.terms ?? [];
  return [
    dt('shareTitle'),
    dt('dynastyScore') + ': ' + num(E.dynastyScore(g)),
    ...terms.map((t) => dt('shareLine', { years: years(t), name: t.name, score: t.libraryScore })),
  ].join(String.fromCharCode(10));
}

function ApprovalChart({ term }: { term: E.LegacyTerm }) {
  const w = 300, h = 100, pad = 6;
  const pts = term.approval;
  const line = pts.map((p, i) => {
    const x = pts.length <= 1 ? w / 2 : pad + (i / (pts.length - 1)) * (w - pad * 2);
    const y = h - pad - (Math.max(0, Math.min(100, p.approval)) / 100) * (h - pad * 2);
    return x.toFixed(1) + ',' + y.toFixed(1);
  }).join(' ');
  const summary = dt('approvalSummary', { start: num(term.approvalStart), average: num(term.approvalAverage), end: num(term.approvalEnd) });
  return (
    <View style={{ marginTop: 10 }} accessible accessibilityLabel={dt('approval') + '. ' + summary}>
      <Caps>{dt('approval')}</Caps>
      <Svg width="100%" height={100} viewBox={'0 0 ' + w + ' ' + h} preserveAspectRatio="none">
        <Line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke={K.border} strokeWidth={1} strokeDasharray="4 4" />
        <Polyline points={line} fill="none" stroke={K.accent} strokeWidth={2.5} />
      </Svg>
      <T s={13} c={K.sub}>{summary}</T>
    </View>
  );
}

function TermDetails({ g, term }: { g: GameState; term: E.LegacyTerm }) {
  return (
    <View>
      <ApprovalChart term={term} />
      <Caps mt={12}>{dt('decisions')}</Caps>
      {term.decisions.length ? term.decisions.map((d, i) => <T key={i} s={14} mt={5}>{'• ' + legacyDecisionText(g, d)}</T>) : <T s={14} c={K.sub} mt={5}>{dt('noDecisions')}</T>}
      <Caps mt={12}>{dt('country')}</Caps>
      <KV k={dt('debt')} v={dt('debtValue', { debt: num(term.state.debt, 1), ratio: num(term.state.debtToGdp) })} />
      <KV k={dt('alliances')} v={dt('allianceValue', { count: term.state.allies.length, strength: num(term.state.allianceStrength) })} />
      <KV k={dt('scandal')} v={dt('scandalValue', { value: num(term.state.scandal) })} />
    </View>
  );
}

function ShareCard({ g, onShare }: { g: GameState; onShare: () => void }) {
  const terms = g.dynasty?.terms ?? [];
  return (
    <Card tint={K.brass}>
      <View testID="dynasty-share-card" style={{ paddingVertical: 4 }}>
        <Caps c={K.brass}>President Sim</Caps>
        <T s={22} serif b mt={4}>{dt('shareTitle')}</T>
        <T s={36} serif b c={K.brass} mt={6}>{num(E.dynastyScore(g))}</T>
        <T s={12} c={K.sub}>{dt('dynastyScore')}</T>
        {terms.map((t) => (
          <T key={t.term} s={14} mt={6}>{dt('shareLine', { years: years(t), name: t.name, score: t.libraryScore })}</T>
        ))}
      </View>
      <Btn kind="ink" testID="share-dynasty" label={dt('share')} onPress={onShare} />
    </Card>
  );
}

export interface DynastyScreenProps {
  g: GameState;
  unlocked: boolean;
  onChoose: (choice: E.LegacyChoice) => void;
  onUnlock: () => void;
  onShare: (text: string) => void;
  onGameCenter: () => void;
  onClose: () => void;
}

export function DynastyScreen(p: DynastyScreenProps) {
  useLocale();
  const { g } = p;
  const d = g.dynasty;
  const terms = d?.terms ?? [];
  const last = terms[terms.length - 1];
  const [expanded, setExpanded] = useState<number | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const closeRef = useRef(p.onClose); closeRef.current = p.onClose;
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeRef.current(); return true; });
    return () => sub.remove();
  }, []);

  const vp = p.unlocked ? E.inheritedStateFor(g, 'vp') : null;
  const heir = p.unlocked ? E.inheritedStateFor(g, 'heir') : null;

  return (
    <ScrollView testID="dynasty-screen" style={{ flex: 1 }} contentContainerStyle={{ padding: 14, paddingBottom: 36 }}>
      <Row>
        <Btn kind="quiet" small testID="dynasty-back" label={dt('back')} onPress={p.onClose} />
      </Row>
      <T s={30} serif b mt={8}>{dt('title')}</T>

      {!p.unlocked ? (
        <Card mt={12}>
          <T s={15}>{dt('locked')}</T>
          <View style={{ height: 10 }} />
          <Btn testID="dynasty-unlock" label={dt('unlock')} onPress={p.onUnlock} />
          {d?.pending ? <Btn kind="quiet" label={dt('finish')} onPress={() => setConfirmFinish(true)} /> : null}
        </Card>
      ) : (
        <View>
          <Card mt={12}>
            <Caps>{dt('dynastyScore')}</Caps>
            <T s={40} serif b c={K.brass}>{num(E.dynastyScore(g))}</T>
            <T s={13} c={K.sub}>{dt('termsCount', { count: terms.length, max: E.MAX_DYNASTY_TERMS })}</T>
            {d?.closed ? <T s={14} mt={8}>{terms.length >= E.MAX_DYNASTY_TERMS ? dt('complete') : dt('closed')}</T> : null}
          </Card>

          {!last ? <Card><T s={14} c={K.sub}>{dt('empty')}</T></Card> : null}

          {d?.pending && last ? (
            <View>
              <Section title={dt('term', { n: last.term }) + ' · ' + last.name} />
              <Card>
                <T s={13} c={K.sub}>{years(last)} · {dt(last.ending)}</T>
                <T s={20} serif b mt={6}>{dt('library') + ': ' + last.libraryScore + '/100'}</T>
                <TermDetails g={g} term={last} />
              </Card>
              <Section title={dt('continueQuestion')} />
              <Card>
                {d.pending.midterm ? <T s={13} c={K.sub}>{dt('midterm')}</T> : null}
                {d.pending.canContinue ? <Btn testID="dynasty-continue" label={dt('continueAs', { name: last.name })} onPress={() => p.onChoose('continue')} /> : null}
                <View style={{ height: 8 }} />
                <Btn testID="dynasty-vp" kind={d.pending.canContinue ? 'ghost' : 'primary'} label={dt('continueVp', { name: d.pending.vp })} onPress={() => p.onChoose('vp')} />
                <T s={13} c={K.sub} mt={4}>{dt('vpDetail', { scandal: num(vp?.scandal ?? 0) })}</T>
                <View style={{ height: 12 }} />
                <Btn testID="dynasty-heir" kind="ghost" label={dt('continueHeir', { name: d.pending.heir })} onPress={() => p.onChoose('heir')} />
                <T s={13} c={K.sub} mt={4}>{dt('heirDetail', { scandal: num(heir?.scandal ?? 0) })}</T>
                <View style={{ height: 8 }} />
                <Btn kind="quiet" testID="dynasty-finish" label={dt('finish')} onPress={() => setConfirmFinish(true)} />
              </Card>
            </View>
          ) : null}

          {terms.length ? <Section title={dt('history')} /> : null}
          {terms.map((t) => {
            const shownAbove = !!d?.pending && t.term === last?.term;
            const open = expanded === t.term && !shownAbove;
            return (
              <View key={t.term} testID={'dynasty-term-' + t.term} style={{ borderLeftWidth: 2, borderLeftColor: K.border, paddingLeft: 12, marginTop: 10 }}>
                <Card mt={0}>
                  <Caps>{dt('term', { n: t.term }) + ' · ' + years(t)}</Caps>
                  <T s={18} serif b mt={4}>{t.name}</T>
                  <T s={13} c={K.sub} mt={2}>{role(t.role) + ' · ' + party(g, t.party) + ' · ' + dt(t.ending)}</T>
                  <T s={14} b mt={6}>{dt('library') + ': ' + t.libraryScore + '/100'}</T>
                  {open ? <TermDetails g={g} term={t} /> : null}
                  {!shownAbove ? <Btn small kind="quiet" testID={'dynasty-details-' + t.term} label={open ? dt('hideDetails') : dt('showDetails')} onPress={() => setExpanded(open ? null : t.term)} /> : null}
                </Card>
              </View>
            );
          })}
          {d && !d.closed && !d.pending && terms.length > 0 ? (
            <View style={{ borderLeftWidth: 2, borderLeftColor: K.accent, paddingLeft: 12, marginTop: 10 }}>
              <Card mt={0}>
                <Caps>{dt('term', { n: terms.length + 1 }) + ' · ' + dt('serving')}</Caps>
                <T s={18} serif b mt={4}>{d.current.name}</T>
                <T s={13} c={K.sub} mt={2}>{role(d.current.role)}</T>
              </Card>
            </View>
          ) : null}

          {terms.length ? (
            <View style={{ marginTop: 18 }}>
              <ShareCard g={g} onShare={() => p.onShare(dynastyShareText(g))} />
            </View>
          ) : null}

          <Section title={dt('achievements')} />
          <Card>
            {E.LEGACY_ACHIEVEMENTS.map((a, i) => {
              const earned = !!d?.achievements.includes(a.id);
              return (
                <View key={a.id} style={{ marginTop: i ? 12 : 0 }}>
                  <T s={14} b c={earned ? K.green : K.text}>{(earned ? '✓ ' : '') + dt(a.id + '.title', undefined, getLocale(), a.title)}</T>
                  <T s={13} c={K.sub}>{dt(a.id + '.desc', undefined, getLocale(), a.desc)}</T>
                  <T s={11} c={earned ? K.green : K.sub}>{earned ? dt('earned') : dt('notEarned')}</T>
                </View>
              );
            })}
          </Card>
          <View style={{ height: 10 }} />
          <Btn kind="ghost" testID="dynasty-game-center" label={dt('gameCenter')} onPress={p.onGameCenter} />
          {terms.length ? <T s={12} c={K.sub} mt={10}>{dt('scoreHelp')}</T> : null}
        </View>
      )}

      {confirmFinish && d?.pending ? (
        <Card tint={K.red}>
          <T s={14}>{dt('finishConfirm')}</T>
          <View style={{ height: 8 }} />
          <Btn kind="danger" testID="dynasty-finish-confirm" label={dt('finishYes')} onPress={() => { setConfirmFinish(false); p.onChoose('finish'); }} />
          <Btn kind="quiet" label={dt('cancel')} onPress={() => setConfirmFinish(false)} />
        </Card>
      ) : null}
    </ScrollView>
  );
}
