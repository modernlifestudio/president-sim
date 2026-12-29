import React, { useEffect, useState } from 'react';
import { BackHandler, ScrollView, Share, View } from 'react-native';
import * as E from '../../engine';
import { debateStatus } from '../../engine/debateNight';
import { refreshPolls } from '../../engine/elections';
import { nt as t } from '../../i18n/nationalAddress';
import { useLocale } from '../../i18n/react';
import { getLocale } from '../../i18n';
import { K, T, Caps, Card, Btn, Pills, Choice, Row } from '../kit';
import { storeLink } from '../growth';

const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(Math.round(n * 10) / 10).toString();
const toneColor = (n: number) => (n > 0 ? K.green : n < 0 ? K.red : K.sub);

function Effects({ approval, congress, media, voters }: { approval: number; congress: number; media: number; voters: Record<E.VoterBlocId, number> }) {
  const rows: [string, number][] = [['Approval', approval], ['Relations with Congress', congress], ['Media coverage', media]];
  return <View style={{ marginTop: 6 }}>
    {rows.map(([k, v]) => <Row key={k}><T s={13} flex>{t(k)}</T><T s={13} b c={toneColor(v)}>{signed(v)}</T></Row>)}
    {E.BLOC_IDS.filter((id) => Math.abs(voters[id] ?? 0) >= 0.05).map((id) => <Row key={id}>
      <T s={13} flex c={K.sub}>{t(E.voterBlocName(id))}</T><T s={13} c={toneColor(voters[id])}>{signed(voters[id])}</T>
    </Row>)}
  </View>;
}

export function NationalAddressScreen({ g, unlocked, onChanged, onClose, onUnlock, onShare }: {
  g: E.GameState; unlocked: boolean; onChanged: () => void; onClose: () => void; onUnlock: () => void; onShare: () => void;
}) {
  useLocale();
  const now = Date.now();
  const [draft, setDraft] = useState<E.AddressDraft>(() => E.defaultDraft(now));
  const [result, setResult] = useState<E.AddressResult | null>(null);
  const [notice, setNotice] = useState('');
  const [, setRev] = useState(0);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (result) setResult(null); else onClose(); return true; });
    return () => sub.remove();
  }, [result, onClose]);

  const sotu = E.stateOfTheUnionEvent(now);
  const sotuLive = !!sotu && debateStatus(sotu, now) === 'live';
  const blocked = unlocked ? E.addressBlocked(g) : null;
  const problem = E.draftProblem(draft);
  const preview = problem ? null : E.previewAddress(g, draft, now);
  const history = g.nationalAddress?.history ?? [];

  const togglePriority = (p: E.AddressPriority) => {
    setNotice('');
    setDraft((d) => d.priorities.includes(p) ? { ...d, priorities: d.priorities.filter((x) => x !== p) }
      : d.priorities.length >= E.MAX_PRIORITIES ? d : { ...d, priorities: [...d.priorities, p] });
  };

  const deliver = () => {
    const r = E.deliverAddress(g, draft, Date.now());
    if (r.ok && r.result) { refreshPolls(g); setResult(r.result); setNotice(''); onChanged(); }
    else setNotice(t(r.text));
    setRev((x) => x + 1);
  };

  const share = (r: E.AddressResult) => {
    onShare();
    const message = [
      t('My national address: {{occasion}}', { occasion: t(E.OCCASION_TEXT[r.occasion].name) }),
      t('{{tone}} tone \u00b7 {{priorities}}', { tone: t(E.TONE_TEXT[r.tone]), priorities: r.priorities.map((p) => t(E.PRIORITY_TEXT[p])).join(', ') }),
      t('Reception: {{n}}/100 \u00b7 {{label}}', { n: r.reception, label: t(E.receptionLabel(r.reception)) }),
      t('Approval {{a}} \u00b7 Congress {{c}}', { a: signed(r.approval), c: signed(r.congress) }),
      'President Sim',
      storeLink(),
    ].join('\n');
    void Share.share({ message }).catch(() => setNotice(t('Sharing is not available here.')));
  };

  if (result) {
    const speech = E.speechLines(result).map((l) => l.text.replace('{PRIORITIES}', result.priorities.map((p) => {
      const name = t(E.PRIORITY_TEXT[p]);
      return getLocale() === 'en' ? name.toLowerCase() : name;
    }).reduce((a, b, i, arr) => i === 0 ? b : i === arr.length - 1 ? a + ' ' + t('and') + ' ' + b : a + ', ' + b)));
    return <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
      <Btn small kind="quiet" testID="address-result-back" label={t('Back')} onPress={() => { setResult(null); setDraft(E.defaultDraft(Date.now())); }} />
      <Card mt={16} bar={K.brass}>
        <Caps c={K.brass}>{t('National address')} \u00b7 {t(E.OCCASION_TEXT[result.occasion].name)}</Caps>
        <View testID="address-reception"><T s={30} serif b mt={6}>{result.reception}/100</T></View>
        <T s={16} b mt={2}>{t(E.receptionLabel(result.reception))}</T>
        <T s={13} c={K.sub} mt={4}>{t(E.TONE_TEXT[result.tone])} \u00b7 {result.priorities.map((p) => t(E.PRIORITY_TEXT[p])).join(', ')}</T>
        <Effects approval={result.approval} congress={result.congress} media={result.media} voters={result.voters} />
        {result.notes.map((n) => <T key={n} s={13} c={K.sub} mt={6}>{t(n)}</T>)}
      </Card>
      <Caps mt={22}>{t('Your speech')}</Caps>
      <Card>{speech.map((line, i) => <T key={i} s={15} serif mt={i ? 10 : 0}>{line}</T>)}</Card>
      <Btn testID="address-share" label={t('Share result')} onPress={() => share(result)} />
      <Btn kind="ghost" label={t('Done')} onPress={onClose} />
      {notice ? <T s={14} c={K.red} mt={10}>{notice}</T> : null}
    </ScrollView>;
  }

  return <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
    <Btn small kind="quiet" testID="address-close" label={t('Close')} onPress={onClose} />
    <T s={30} serif b mt={12}>{t('National address')}</T>
    <T s={14} c={K.sub} mt={6}>{t('Build your own speech: choose the occasion, the tone, up to two policy priorities and the lines for each section.')}</T>
    {sotu ? <T s={13} c={K.brass} mt={6}>{t(sotuLive
      ? 'The State of the Union event is live. A State of the Union address gets extra attention while it runs.'
      : 'The State of the Union event is coming up.')}</T> : null}

    {!unlocked ? <Card mt={18}>
      <T s={15}>{t('Included in the Full Game Unlock. Build and deliver your own national addresses.')}</T>
      <Btn testID="address-unlock" label={t('View Full Game Unlock')} onPress={onUnlock} />
    </Card> : <View pointerEvents={blocked ? 'none' : 'auto'} style={{ opacity: blocked ? 0.6 : 1 }}>
      <Caps mt={22}>{t('Occasion')}</Caps>
      {E.ADDRESS_OCCASIONS.map((o) => <View key={o} style={{ marginTop: 8 }}>
        <Choice testID={'address-occasion-' + o} on={draft.occasion === o} title={t(E.OCCASION_TEXT[o].name)} sub={t(E.OCCASION_TEXT[o].sub)}
          onPress={() => setDraft((d) => ({ ...d, occasion: o }))} />
      </View>)}

      <Caps mt={22}>{t('Tone')}</Caps>
      <Pills opts={E.ADDRESS_TONES} v={draft.tone} set={(tone) => setDraft((d) => ({ ...d, tone }))} label={(x) => t(E.TONE_TEXT[x])} testPrefix="address-tone-" />

      <Caps mt={22}>{t('Policy priorities')} \u00b7 {draft.priorities.length}/{E.MAX_PRIORITIES}</Caps>
      {E.ADDRESS_PRIORITIES.map((p) => <View key={p} style={{ marginTop: 8 }}>
        <Choice testID={'address-priority-' + p} on={draft.priorities.includes(p)} title={t(E.PRIORITY_TEXT[p])} onPress={() => togglePriority(p)} />
      </View>)}

      {E.ADDRESS_SECTIONS.map((s) => <View key={s}>
        <Caps mt={22}>{t(E.SECTION_TEXT[s])}</Caps>
        {E.linesFor(s).map((l) => <View key={l.id} style={{ marginTop: 8 }}>
          <Choice testID={'address-line-' + l.id} on={draft.lines[s] === l.id} title={l.text.replace('{PRIORITIES}', draft.priorities.length
            ? draft.priorities.map((p) => { const name = t(E.PRIORITY_TEXT[p]); return getLocale() === 'en' ? name.toLowerCase() : name; }).reduce((a, b, i, arr) => i === 0 ? b : i === arr.length - 1 ? a + ' ' + t('and') + ' ' + b : a + ', ' + b)
            : t('your priorities'))} sub={t(E.TONE_TEXT[l.tone])}
            onPress={() => setDraft((d) => ({ ...d, lines: { ...d.lines, [s]: l.id } }))} />
        </View>)}
      </View>)}

      <Caps mt={22}>{t('Preview')}</Caps>
      <Card>
        {preview ? <>
          <View testID="address-preview"><T s={22} serif b>{preview.reception}/100 \u00b7 {t(E.receptionLabel(preview.reception))}</T></View>
          <Effects approval={preview.approval} congress={preview.congress} media={preview.media} voters={preview.voters} />
        </> : <T s={14} c={K.sub}>{t(problem ?? '')}</T>}
      </Card>
      {blocked ? <T s={14} c={K.sub} mt={10}>{t(blocked)}</T> : null}
      <Btn testID="address-deliver" label={t('Deliver address')} disabled={!!blocked || !!problem} onPress={deliver} />
      <T s={12} c={K.sub} mt={6}>{t('Costs 2 political capital. One national address per month.')}</T>
    </View>}
    {notice ? <T s={14} c={K.red} mt={10}>{notice}</T> : null}

    {history.length ? <>
      <Caps mt={24}>{t('Past addresses')}</Caps>
      {history.slice(0, 5).map((h, i) => <Card key={h.turn + '-' + i}>
        <T s={15} b>{t(E.OCCASION_TEXT[h.occasion].name)} \u00b7 {h.reception}/100</T>
        <T s={13} c={K.sub} mt={2}>{t(E.TONE_TEXT[h.tone])} \u00b7 {h.priorities.map((p) => t(E.PRIORITY_TEXT[p])).join(', ')}</T>
      </Card>)}
    </> : null}
  </ScrollView>;
}
