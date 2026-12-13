import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as E from '../../engine';
import type { GameState } from '../../engine';
import { K, T, Caps, Card, Btn, Pills, Chip, Bar, Progress, Stepper, Sheet, Banner, Impacts, KV, Section, KpiBox, Row, R, sgn, cap, withDeltas } from '../kit';
import * as FX from '../feedback';

export type SheetSpec = { kind: 'metric'; key: E.MetricKey } | { kind: 'bill'; id: string } | { kind: 'order'; id: string } | { kind: 'country'; id: string } | { kind: 'negotiate' } | { kind: 'ops'; id: string } | { kind: 'legal'; doc: 'privacy' | 'terms' } | { kind: 'scenario' } | { kind: 'transition' };
export interface Ctx { g: GameState; bump: () => void; toast: (m: string) => void; open: (s: SheetSpec) => void; close: () => void; pres: boolean; briefing?: () => void; onPeak?: () => void }
export const fb = (c: Ctx, r: { ok: boolean; text: string; deltaText: string }) => { c.toast(r.text + (r.deltaText ? '  \u00b7  ' + r.deltaText : '')); if (r.ok) FX.success(); else FX.warning(); c.bump(); };

type Cat = 'all' | E.PolicyCategory;
const CATS: Cat[] = ['all', ...E.CATEGORIES];
const catLabel = (c: Cat) => (c === 'all' ? 'All' : E.CATEGORY_LABEL[c]);
const STAGE_LABEL: Record<string, string> = { drafting: 'Drafting', committee: 'Committee', house_floor: 'House', senate_floor: 'Senate', presidents_desk: 'Desk', signed: 'Signed', vetoed: 'Vetoed', failed: 'Failed' };
const METRIC_KPI: E.MetricKey[] = ['cyber', 'stability', 'intel'];
export function metricTone(d: E.MetricDetail) { return d.trend === 'improving' ? K.green : d.trend === 'deteriorating' ? K.red : K.text; }
export function MetricStrip(p: { c: Ctx; keys: E.MetricKey[]; w?: number }) { return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>{p.keys.map((k) => { const d = E.getMetricDetail(p.c.g, k); return <View key={k} style={{ width: p.w ? undefined : (100 / Math.min(3, p.keys.length)) + '%' as any, marginBottom: 6 }}><KpiBox testID={'kpi-' + k} k={d.label} v={d.formattedValue} sub={(d.delta >= 0 ? '+' : '') + d.delta + ' \u00b7 ' + d.trend} trend={d.trend} c={metricTone(d)} onPress={() => p.c.open({ kind: 'metric', key: k })} /></View>; })}</View>; }

/* ================= Budget ================= */
const LEVER_KEYS = Object.keys(E.LEVER_RANGES) as (keyof E.FiscalLevers)[];
const fmtLever = (k: keyof E.FiscalLevers, v: number) => (E.LEVER_RANGES[k][3].includes('$bn') ? '$' + Math.round(v) + 'bn' : v.toFixed(1) + '%');
export function BudgetPanel({ c }: { c: Ctx }) {
  const { g } = c; const s = E.b3(g); const f = s.fiscal; const draft = f.draft ?? f.levers; const pv = E.previewBudgetProposal(g, draft); const dl = E.budgetDeadlineMonths(g); const funded = E.isFunded(g);
  const set = (k: keyof E.FiscalLevers, dir: number) => { const [lo, hi, st] = E.LEVER_RANGES[k]; const v = Math.max(lo, Math.min(hi, (draft[k] ?? 0) + dir * st * (st < 1 ? 2 : 1))); E.setBudgetDraft(g, { [k]: v }); c.bump(); };
  const d = pv.deltas; const dl2 = (v: number, unit: string, goodUp: boolean, dp = 2) => ({ text: sgn(v, dp) + unit, good: goodUp ? v >= 0 : v <= 0 });
  const proj: [string, { text: string; good: boolean }][] = [['Inflation', dl2(d.inflation, ' pts', false)], ['Deficit', { text: (d.deficitBn >= 0 ? '+$' : '\u2212$') + Math.abs(d.deficitBn) + 'bn/yr', good: d.deficitBn <= 0 }], ['Debt', dl2(d.debtTn, 'T/yr', false)], ['Growth', dl2(d.gdpGrowth, ' pts', true)], ['Jobless', dl2(d.unemployment, ' pts', false)], ['Approval', dl2(d.approval, '', true, 1)], ['Cyber', dl2(d.cyber, '', true, 1)], ['Intel', dl2(d.intel, '', true, 1)], ['Stability', dl2(d.stability, '', true, 1)]];
  const pcol = pv.approvalProbability >= 60 ? K.green : pv.approvalProbability >= 35 ? K.amber : K.red;
  return <>
    {f.shutdownActive ? <ShutdownBanner c={c} /> : null}
    <Card bar={K.ink}><Caps>{'Constitutional budget \u00b7 FY' + (g.year + 1)}</Caps><T s={14} c={K.sub} mt={4}>{'Article I: Congress holds the power of the purse. You propose; the House and Senate must pass it. ' + (funded ? (dl === null ? 'FY' + (g.year + 1) + ' is funded.' : dl === 0 ? 'Funding deadline is NOW.' : 'Funding runs out on 1 October \u2014 ' + dl + ' month' + (dl === 1 ? '' : 's') + ' left.') : 'The government is unfunded.')}</T>
      {f.lastVote ? <T s={13} mt={6} c={f.lastVote.passed ? K.green : K.red}>{'Last vote: House ' + f.lastVote.house.join('\u2013') + ' \u00b7 Senate ' + f.lastVote.senate.join('\u2013') + (f.lastVote.passed ? ' \u00b7 passed' : ' \u00b7 failed')}</T> : null}</Card>
    <Card tint={pcol} bar={pcol}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Caps>Live projection</Caps><T s={13} c={K.sub} mt={2}>Updates on every tap</T></View><View style={{ alignItems: 'flex-end' }}><Text testID="budget-odds" style={{ color: pcol, fontSize: 30, fontWeight: '800' }}>{pv.approvalProbability + '%'}</Text><Text style={{ color: K.sub, fontSize: 11, fontWeight: '700' }}>PASSAGE ODDS</Text></View></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8, marginHorizontal: -3 }}>{proj.map(([k, v]) => <View key={k} style={{ width: '33.33%', padding: 3 }}><View style={{ borderWidth: 1, borderColor: K.border, borderRadius: R, padding: 6, backgroundColor: K.bg }}><Text style={{ color: K.sub, fontSize: 10, fontWeight: '800' }}>{k.toUpperCase()}</Text><Text style={{ color: v.good ? K.green : K.red, fontSize: 13, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>{v.text}</Text></View></View>)}</View>
      <Row mt={8}><View style={{ flex: 1 }}><Progress label={'House ' + pv.house.expectedYes + '/' + pv.house.needed} v={pv.house.expectedYes / pv.house.needed} color={pv.house.expectedYes >= pv.house.needed ? K.green : K.red} right={Math.round(pv.house.passProb * 100) + '%'} /></View><View style={{ flex: 1 }}><Progress label={'Senate ' + pv.senate.expectedYes + '/' + pv.senate.needed} v={pv.senate.expectedYes / pv.senate.needed} color={pv.senate.expectedYes >= pv.senate.needed ? K.green : K.red} right={Math.round(pv.senate.passProb * 100) + '%'} /></View></Row>
      <Caps mt={12}>{'Why ' + pv.approvalProbability + '%'}</Caps>{pv.breakdown.map((x, i) => <KV key={i} k={x.label} v={(x.v >= 0 ? '+' : '\u2212') + Math.abs(x.v) + '%'} c={i === 0 ? K.text : x.v >= 0 ? K.green : K.red} />)}
      <Caps mt={12}>What it takes to pass</Caps>{pv.requirements.map((r, i) => <T key={i} s={13} mt={4}>{'\u2022 ' + r}</T>)}
      <Row mt={4}><Btn flex testID="submit-budget" label={f.attempts > 0 ? 'Resubmit (1 capital)' : 'Submit to Congress'} disabled={!c.pres} onPress={() => { const r = withDeltas(g, () => E.submitBudget(g)); fb(c, r); if (r.ok) c.onPeak?.(); }} /><Btn flex kind="ink" testID="negotiate" label="Negotiate" disabled={!c.pres} onPress={() => c.open({ kind: 'negotiate' })} /></Row></Card>
    <Section title="Revenue" />{LEVER_KEYS.slice(0, 3).map((k) => <LeverRow key={k} k={k} c={c} draft={draft} set={set} />)}
    <Section title="Spending" />{LEVER_KEYS.slice(3).map((k) => <LeverRow key={k} k={k} c={c} draft={draft} set={set} />)}
    {f.draft ? <Btn kind="quiet" small label="Reset draft to current law" onPress={() => { s.fiscal.draft = null; c.bump(); }} /> : null}
  </>;
}
function LeverRow({ k, c, draft, set }: { k: keyof E.FiscalLevers; c: Ctx; draft: E.FiscalLevers; set: (k: keyof E.FiscalLevers, d: number) => void }) {
  const cur = E.b3(c.g).fiscal.levers[k]; const v = draft[k]; const [lo, hi] = E.LEVER_RANGES[k]; const diff = v - cur;
  return <Stepper testID={'lever-' + k} label={E.LEVER_RANGES[k][3]} value={fmtLever(k, v) + (diff ? '  (now ' + fmtLever(k, cur) + ')' : '')} delta={diff ? sgn(diff, E.LEVER_RANGES[k][3].includes('$bn') ? 0 : 1) : undefined} deltaGood={diff > 0} disabled={!c.pres} minusDisabled={v <= lo} plusDisabled={v >= hi} onMinus={() => set(k, -1)} onPlus={() => set(k, 1)} />;
}
export function ShutdownBanner({ c }: { c: Ctx }) { const f = E.b3(c.g).fiscal; return <Banner testID="shutdown-banner" tone="danger" title={'GOVERNMENT SHUTDOWN \u00b7 MONTH ' + Math.max(1, f.shutdownMonths)} text={'Federal workers furloughed. Each month costs approval (' + Math.round(f.shutdownBlame * 100) + '% of the blame is on you), GDP, stability and cyber readiness. Negotiate a deal or pass a continuing resolution.'} action="Open negotiations" onPress={() => c.open({ kind: 'negotiate' })} />; }
export function NegotiateSheet({ c }: { c: Ctx }) {
  const { g } = c; const f = E.b3(g).fiscal; const pv = E.previewBudgetProposal(g, f.draft ?? f.levers);
  return <Sheet testID="negotiate-sheet" kicker={'Negotiation \u00b7 ' + pv.approvalProbability + '% passage \u00b7 ' + g.capital + ' capital'} title="Negotiate with Congress" onClose={c.close}>
    {f.shutdownActive ? <Banner tone="danger" title={'Shutdown month ' + Math.max(1, f.shutdownMonths)} text="A continuing resolution reopens the government immediately if it passes." /> : null}
    <T s={13} c={K.sub} mt={4}>{'Each move adds +8% to +18% to passage odds (half on a second use, max twice). Deals stack up to +' + E.NEG_CAP + '% and last until the budget passes.'}</T>
    {(Object.keys(E.NEGOTIATIONS) as E.NegotiationId[]).map((id) => { const n = E.previewNegotiation(g, id); const cr = id === 'continuing_resolution'; return <Card key={id}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T b flex>{n.label}</T>{!cr ? <Chip tone={n.gain > 0 ? 'green' : 'red'} label={(n.gain >= 0 ? '+' : '') + n.gain + '% \u2192 ' + n.newOdds + '%'} /> : <Chip tone="amber" label={n.newOdds + '% TO PASS'} />}<Chip tone="ink" label={n.capital + ' CAP'} /></View><T s={13} c={K.sub} mt={4}>{n.text}</T><T s={12} c={K.red} mt={3}>{'Trade-off: ' + n.tradeoff + (n.uses ? ' \u00b7 used ' + n.uses + 'x' : '')}</T><Btn small kind={cr ? 'primary' : 'ghost'} testID={'neg-' + id} label={!n.allowed ? (n.reason || 'Unavailable') : cr ? 'Call the CR vote' : 'Make this move'} disabled={!n.allowed || !c.pres} onPress={() => fb(c, withDeltas(g, () => E.negotiate(g, id)))} /></Card>; })}
  </Sheet>;
}

/* ================= Congress ================= */
export function CongressPanel({ c }: { c: Ctx }) {
  const { g } = c; const [cat, setCat] = useState<Cat>('all'); const h = E.hud(g); const ov = E.overloadPenalty(g); const active = E.activePlayerBills(g); const desk = g.bills.filter((b) => b.stage === 'desk'); const enacted = E.b3(g).legis.enacted; const dk = E.docket(g);
  const list = cat === 'all' ? E.BILLS3 : E.billsByCategory(cat);
  return <>
    <Card bar={dk.full ? K.red : dk.active === 3 ? K.amber : K.green}><View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><Caps>Active docket</Caps><Text testID="docket" style={{ color: dk.full ? K.red : K.text, fontSize: 26, fontWeight: '800' }}>{dk.active + ' / ' + dk.cap}</Text></View><View style={{ flexDirection: 'row' }}>{Array.from({ length: dk.cap }).map((_, i) => <View key={i} style={{ width: 22, height: 22, marginLeft: 5, borderRadius: 3, backgroundColor: i < dk.active ? (dk.full ? K.red : K.accent) : K.card2, borderWidth: 1, borderColor: K.border }} />)}</View></View><T s={13} c={K.sub} mt={4}>{dk.full ? 'Docket full. Congress can only debate 4 of your bills at once: pass, withdraw, or let one finish before introducing another.' : 'Congress can only debate 4 of your bills at once. ' + dk.open + ' slot' + (dk.open === 1 ? '' : 's') + ' open; 3 is the sweet spot, the 4th strains leadership.'}</T></Card>
    <Card><Row><View style={{ flex: 1 }}><Caps>House</Caps><T s={20} b c={h.house[0] >= 218 ? K.green : K.red}>{h.house[0] + ' / 435'}</T><Bar v={h.house[0]} max={435} color={K.ink} mark={218} /></View><View style={{ flex: 1 }}><Caps>Senate</Caps><T s={20} b c={h.senate[0] >= 50 ? K.green : K.red}>{h.senate[0] + ' / 100'}</T><Bar v={h.senate[0]} max={100} color={K.ink} mark={g.filibusterActive ? 60 : 51} /></View></Row><T s={12} c={K.sub} mt={6}>{(g.filibusterActive ? '60 Senate votes to beat a filibuster (reconciliation bills need 51)' : 'Filibuster abolished: 51 votes') + ' \u00b7 ' + enacted.length + ' of your bills enacted'}</T></Card>
    {desk.length ? <><Section title="On your desk" />{desk.map((b) => <Card key={b.id} bar={K.accent}><T b>{b.title}</T><T s={13} c={K.sub} mt={2}>{'Passed Congress' + (b.houseVote ? ' \u00b7 House ' + b.houseVote.join('\u2013') : '') + (b.senateVote ? ' \u00b7 Senate ' + b.senateVote.join('\u2013') : '')}</T>{c.pres ? <Row><Btn flex small label="Sign into law" onPress={() => { const r = withDeltas(g, () => { E.signBill(g, b.id); return { ok: true, text: 'Signed into law: ' + b.title }; }); fb(c, r); if (b.sponsor === 'player') c.onPeak?.(); }} /><Btn flex small kind="danger" label="Veto" onPress={() => fb(c, withDeltas(g, () => { E.vetoBill(g, b.id); return { ok: true, text: 'Vetoed: ' + b.title }; }))} /></Row> : null}</Card>)}</> : null}
    <Section title="Active bills pipeline" right={active.length + ' active'} />
    {ov.extra > 0 ? <Banner tone="warn" title={'DOCKET STRAIN \u00b7 ' + ov.activeBills + ' BILLS'} text={'\u2212' + Math.round(ov.passagePenalty * 100) + '% passage on every bill while all 4 slots are full.'} /> : null}
    {active.length === 0 ? <T s={14} c={K.sub} mt={8}>No bills moving. Inspect a bill below to see what it would do before you introduce it.</T> : active.map((b) => { const pp = E.pipelineProgress(b); const idx = E.PIPELINE.indexOf(pp.stage); return <Card key={b.id}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T b flex lines={2}>{b.title}</T><Chip tone="brass" label={STAGE_LABEL[pp.stage].toUpperCase()} /></View>
      <View style={{ flexDirection: 'row', marginTop: 10 }}>{E.PIPELINE.slice(0, 5).map((st, i) => <View key={st} style={{ flex: 1, alignItems: 'center' }}><View style={{ height: 6, alignSelf: 'stretch', marginHorizontal: 1, borderRadius: 2, backgroundColor: i <= idx ? K.accent : K.card2 }} /><Text style={{ color: i === idx ? K.accent : K.sub, fontSize: 10, fontWeight: i === idx ? '800' : '600', marginTop: 3 }} numberOfLines={1}>{STAGE_LABEL[st]}</Text></View>)}</View>
      <T s={12} c={K.sub} mt={4}>{'Progress ' + Math.round(pp.progress * 100) + '%' + (pp.houseVote ? ' \u00b7 House ' + pp.houseVote.join('\u2013') : '') + (pp.senateVote ? ' \u00b7 Senate ' + pp.senateVote.join('\u2013') : '') + ' \u00b7 advances one stage a month'}</T>
      {b.stage !== 'desk' ? <Btn small kind="quiet" testID={'withdraw-' + b.id} label="Withdraw (frees a docket slot)" onPress={() => fb(c, { ...E.withdrawBill(g, b.id), deltaText: '' })} /> : null}
      <Btn small kind="ghost" label="Lobby swing votes (1 capital)" onPress={() => { const ch = b.stage === 'senate' ? 'senate' : 'house'; let n = 0; g.legislators.filter((l) => l.chamber === ch).sort((x, y) => Math.abs(Math.abs(x.ideology - b.position) - 0.45) - Math.abs(Math.abs(y.ideology - b.position) - 0.45)).slice(0, 3).forEach((l) => { if (E.lobby(g, b, l.id, g.turn)) n++; }); c.toast(n ? 'You lobbied ' + n + ' swing members.' : 'Not enough political capital.'); c.bump(); }} /></Card>; })}
    <Section title={'Bill library \u00b7 ' + list.length} right="Tap to inspect" />
    <Pills scroll testPrefix="cat-" opts={CATS} v={cat} set={setCat} label={catLabel} />
    {list.map((t) => { const isLaw = enacted.includes(t.id); const moving = g.bills.some((b) => b.templateId === t.id && ['drafted', 'committee', 'house', 'senate', 'desk'].includes(b.stage)); return <Pressable key={t.id} testID={'bill-' + t.id} accessibilityRole="button" onPress={() => { FX.tap(); c.open({ kind: 'bill', id: t.id }); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: K.border, padding: 12, marginTop: 8, minHeight: 56 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: K.text, fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 }} numberOfLines={2}>{t.title}</Text><Text style={{ color: isLaw ? K.green : moving ? K.brass : K.accent, fontWeight: '800', fontSize: 12 }}>{isLaw ? 'LAW' : moving ? 'IN CONGRESS' : 'INSPECT \u203a'}</Text></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Chip tone="ink" label={E.CATEGORY_LABEL[t.category]} />{t.secondaryTags.slice(0, 2).map((x) => <Chip key={x} tone="grey" label={'+ ' + E.CATEGORY_LABEL[x]} />)}<Chip tone={t.basePassageOdds >= 50 ? 'green' : 'amber'} label={t.basePassageOdds + '% BASE ODDS'} /></View></Pressable>; })}
  </>;
}
export function BillSheet({ c, id }: { c: Ctx; id: string }) {
  const { g } = c; const b = E.inspectBill(g, id); if (!b) return null; const oc = b.liveOdds >= 55 ? K.green : b.liveOdds >= 30 ? K.amber : K.red;
  return <Sheet testID="bill-sheet" kicker={'Briefing \u00b7 ' + E.CATEGORY_LABEL[b.category]} title={b.title} onClose={c.close} footer={<><Btn testID="introduce-bill" label={b.canIntroduce ? 'Introduce Bill \u00b7 ' + b.capitalCost + ' capital' : (b.blocker ?? 'Unavailable')} disabled={!b.canIntroduce} onPress={() => { const r = withDeltas(g, () => E.introduceBill(g, id)); fb(c, r); if (r.ok) c.close(); }} /></>}>
    <T s={15} serif>{b.summary}</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}><Chip tone="ink" label={'PRIMARY: ' + E.CATEGORY_LABEL[b.category]} />{b.secondaryTags.map((x) => <Chip key={x} tone="grey" label={E.CATEGORY_LABEL[x]} />)}{b.reconciliation ? <Chip tone="brass" label="RECONCILIATION (51)" /> : null}</View>
    <Card tint={oc} bar={oc}><Row><View style={{ flex: 1 }}><Caps>Passage odds</Caps><Text style={{ color: oc, fontSize: 30, fontWeight: '800' }}>{b.liveOdds + '%'}</Text></View><View style={{ flex: 1 }}><Caps>Capital cost</Caps><Text style={{ color: K.text, fontSize: 30, fontWeight: '800' }}>{b.capitalCost}</Text></View></Row>
      <KV k="House (expected yes / needed)" v={b.house.expectedYes + ' / ' + b.house.needed} c={b.house.expectedYes >= b.house.needed ? K.green : K.red} /><KV k="Senate (expected yes / needed)" v={b.senate.expectedYes + ' / ' + b.senate.needed} c={b.senate.expectedYes >= b.senate.needed ? K.green : K.red} />
      <KV k="Budget impact" v={(b.costBn ? '$' + b.costBn + 'bn cost' : '') + (b.costBn && b.revenueBn ? ' \u00b7 ' : '') + (b.revenueBn ? '$' + b.revenueBn + 'bn raised' : '') || 'Revenue neutral'} /></Card>
    {b.overloadWarning ? <Banner tone="warn" title="Agenda overload if introduced" text={b.overloadWarning} /> : null}
    <Section title="Projected impacts" /><Impacts items={b.projectedImpacts} />
    {b.approvalIssues.length ? <><Section title="Approval issues" />{b.approvalIssues.map((x, i) => <T key={i} s={14} mt={5}>{'\u2022 ' + x}</T>)}</> : null}
    <Section title="Likely reactions" />{b.likelyReactions.map((x, i) => <T key={i} s={14} mt={5} c={K.sub}>{'\u2022 ' + x}</T>)}
  </Sheet>;
}

/* ================= Executive Orders ================= */
export function OrdersPanel({ c }: { c: Ctx }) {
  const { g } = c; const [cat, setCat] = useState<Cat>('all'); const list = cat === 'all' ? E.ORDERS3 : E.ordersByCategory(cat); const recent = E.recentOrderCount(g); const activeIds = new Set(g.executiveOrders.filter((x) => x.active).map((x) => x.id));
  return <>
    <Card bar={K.ink}><Caps>Executive power</Caps><T s={14} mt={4}>{'Orders take effect at once but courts can enjoin them. The Supreme Court leans ' + (E.courtLean(g) > 0 ? 'conservative' : 'liberal') + '.'}</T><Progress label={'Orders in last 6 months: ' + recent + ' / 3 before overreach'} v={recent / 3} color={recent >= 3 ? K.red : recent === 2 ? K.amber : K.green} right={recent >= 3 ? 'OVERREACH' : (3 - recent) + ' left'} /></Card>
    {activeIds.size ? <><Section title="In force" right={activeIds.size + ''} />{g.executiveOrders.filter((x) => x.active).map((x) => <View key={x.id + x.turn} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: K.border, paddingVertical: 6 }}><T s={14} flex>{x.title}</T><Btn small kind="quiet" label="Revoke" onPress={() => { E.revokeOrder(g, x.id); c.toast('Revoked: ' + x.title); c.bump(); }} /></View>)}</> : null}
    <Section title={'Orders \u00b7 ' + list.length} right="Tap to inspect" /><Pills scroll testPrefix="ocat-" opts={CATS} v={cat} set={setCat} label={catLabel} />
    {list.map((o) => { const on = activeIds.has(o.id); return <Pressable key={o.id} testID={'order-' + o.id} accessibilityRole="button" onPress={() => { FX.tap(); c.open({ kind: 'order', id: o.id }); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: on ? K.green : K.border, padding: 12, marginTop: 8, minHeight: 56 })}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: K.text, fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 }} numberOfLines={2}>{o.title}</Text><Text style={{ color: on ? K.green : K.accent, fontWeight: '800', fontSize: 12 }}>{on ? 'IN FORCE' : 'INSPECT \u203a'}</Text></View><View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Chip tone="ink" label={E.CATEGORY_LABEL[o.category]} />{o.secondaryTags.slice(0, 2).map((x) => <Chip key={x} tone="grey" label={'+ ' + E.CATEGORY_LABEL[x]} />)}<Chip tone={o.judicialChallengeRisk < 35 ? 'green' : 'amber'} label={o.judicialChallengeRisk + '% COURT RISK'} /></View></Pressable>; })}
  </>;
}
export function OrderSheet({ c, id }: { c: Ctx; id: string }) {
  const { g } = c; const o = E.inspectOrder(g, id); if (!o) return null; const rc = o.liveJudicialRisk < 35 ? K.green : o.liveJudicialRisk < 60 ? K.amber : K.red;
  return <Sheet testID="order-sheet" kicker={'Executive Order \u00b7 ' + E.CATEGORY_LABEL[o.category]} title={o.title} onClose={c.close} footer={<Btn testID="sign-order" label={o.canSign ? 'Sign Executive Order \u00b7 ' + o.capitalCost + ' capital' : (o.blocker ?? 'Unavailable')} disabled={!o.canSign} onPress={() => { const r = withDeltas(g, () => E.signOrder(g, id)); fb(c, r); if (r.ok) c.close(); }} />}>
    <T s={15} serif>{o.summary}</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}><Chip tone="ink" label={'PRIMARY: ' + E.CATEGORY_LABEL[o.category]} />{o.secondaryTags.map((x) => <Chip key={x} tone="grey" label={E.CATEGORY_LABEL[x]} />)}</View>
    <Card tint={rc} bar={rc}><Row><View style={{ flex: 1 }}><Caps>Judicial challenge risk</Caps><Text style={{ color: rc, fontSize: 30, fontWeight: '800' }}>{o.liveJudicialRisk + '%'}</Text></View><View style={{ flex: 1 }}><Caps>Capital cost</Caps><Text style={{ color: K.text, fontSize: 30, fontWeight: '800' }}>{o.capitalCost}</Text></View></Row><KV k="Legal strength" v={Math.round(o.strength * 100) + '/100'} /><KV k="Overreach cost" v={String(o.overreachCost)} /></Card>
    {o.fatigueWarning ? <Banner tone="warn" title="Executive overreach" text={o.fatigueWarning} /> : null}
    <Section title="Projected impacts" /><Impacts items={o.projectedImpacts} />
    {o.approvalIssues.length ? <><Section title="Approval issues" />{o.approvalIssues.map((x, i) => <T key={i} s={14} mt={5}>{'\u2022 ' + x}</T>)}</> : null}
  </Sheet>;
}

/* ================= Situation Room ================= */
export function SituationPanel({ c }: { c: Ctx }) {
  const { g } = c; const s = E.b3(g); const wars = E.activeWars(g);
  return <>
    <MetricStrip c={c} keys={METRIC_KPI} />
    {wars.map((w) => <WarRoom key={w.id} c={c} w={w} />)}
    <Section title="World desk" right="Tap a country" />
    {[...g.foreign].sort((a, b) => (s.security.tension[b.id] ?? 0) - (s.security.tension[a.id] ?? 0)).map((f) => { const t = Math.round(s.security.tension[f.id] ?? 0); const file = s.security.files[f.id]; const tc = t >= 75 ? K.red : t >= 50 ? K.amber : K.green; const atWar = wars.some((w) => w.enemyId === f.id);
      return <Pressable key={f.id} testID={'country-' + f.id} accessibilityRole="button" onPress={() => { FX.tap(); c.open({ kind: 'country', id: f.id }); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: atWar ? K.red : K.border, borderLeftWidth: 4, borderLeftColor: tc, padding: 12, marginTop: 8 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: K.text, fontSize: 15, fontWeight: '700', flex: 1 }}>{f.name}</Text>{atWar ? <Chip tone="red" label="AT WAR" /> : f.ally ? <Chip tone="green" label="ALLY" /> : null}{f.nuclear ? <Chip tone="grey" label="NUCLEAR" /> : null}</View>
        <Row mt={4}><View style={{ flex: 1 }}><Text style={{ color: K.sub, fontSize: 11, fontWeight: '700' }}>{'RELATIONS ' + (f.relation > 0 ? '+' : '') + Math.round(f.relation)}</Text><Bar v={f.relation + 100} max={200} color={f.relation >= 0 ? K.green : K.red} h={6} /></View><View style={{ flex: 1 }}><Text style={{ color: K.sub, fontSize: 11, fontWeight: '700' }}>{'TENSION ' + t + (t >= 75 ? ' \u00b7 FLASHPOINT' : '')}</Text><Bar v={t} max={100} color={tc} mark={90} h={6} /></View></Row>
        <T s={12} c={K.sub} mt={4}>{'Intel: ' + (file && g.turn - file.turn < 24 ? 'file ' + (g.turn - file.turn) + ' mo old' : 'no current file') + ' \u00b7 pacts: ' + ((s.security.pacts[f.id] ?? []).map((x) => E.DIPLOMACY[x as E.DiplomacyId]?.label ?? x).join(', ') || 'none')}</T></Pressable>; })}
  </>;
}
function WarRoom({ c, w }: { c: Ctx; w: E.War }) {
  const { g } = c; const f = g.foreign.find((x) => x.id === w.enemyId); const po = E.peaceOutlook(g, w);
  return <Card tint={K.red} bar={K.red}><Caps c={K.red}>{'War Room \u00b7 month ' + w.months}</Caps><T s={19} serif b mt={2}>{'War with ' + (f?.name ?? w.enemyId) + ' \u00b7 ' + w.theatre}</T>
    <Progress label="Intensity" v={w.intensity / 100} color={K.red} /><Progress label="War exhaustion at home" v={w.exhaustion / 100} color={K.amber} /><Progress label="Your leverage" v={w.leverage / 100} color={K.green} /><Progress label="Coalition" v={w.coalition / 100} color={K.blue} />
    <T s={13} c={K.sub} mt={6}>{'Casualties ' + Math.round(w.casualties) + ' \u00b7 cost $' + Math.round(w.costBn) + 'bn \u00b7 peace acceptance ' + po.acceptance + '% on ' + po.terms + ' terms'}</T>
    <Caps mt={10}>War levers</Caps>{(Object.keys(E.WAR_LEVERS) as E.WarLeverId[]).map((id) => { const L = E.WAR_LEVERS[id]; return <Pressable key={id} testID={'war-' + id} accessibilityRole="button" disabled={g.capital < L.capital} onPress={() => fb(c, withDeltas(g, () => E.warLever(g, w.id, id)))} style={({ pressed }) => ({ borderWidth: 1, borderColor: K.border, borderRadius: R, padding: 10, marginTop: 6, opacity: g.capital < L.capital ? 0.4 : pressed ? 0.8 : 1, backgroundColor: K.bg })}><View style={{ flexDirection: 'row' }}><T s={14} b flex>{L.label + (id === 'negotiate_peace' ? ' (' + po.acceptance + '%)' : '')}</T><T s={12} b c={K.sub}>{L.capital + ' cap'}</T></View><T s={12} c={K.sub} mt={2}>{L.text}</T></Pressable>; })}
  </Card>;
}
export function CountrySheet({ c, id }: { c: Ctx; id: string }) {
  const { g } = c; const f = g.foreign.find((x) => x.id === id); const [tab, setTab] = useState<'Diplomacy' | 'Covert Ops'>('Diplomacy'); if (!f) return null; const s = E.b3(g); const t = Math.round(s.security.tension[id] ?? 0); const file = s.security.files[id];
  return <Sheet testID="country-sheet" kicker={'Diplomatic & Covert Ops Desk \u00b7 ' + g.capital + ' capital'} title={f.name} onClose={c.close}>
    <Row><View style={{ flex: 1 }}><KV k="Relations" v={(f.relation > 0 ? '+' : '') + Math.round(f.relation)} c={f.relation >= 0 ? K.green : K.red} /></View><View style={{ flex: 1 }}><KV k="Tension" v={t + '/100'} c={t >= 75 ? K.red : t >= 50 ? K.amber : K.green} /></View></Row>
    <T s={12} c={K.sub} mt={4}>{'War breaks out if tension reaches 90. Trade $' + Math.round(f.tradeBn) + 'bn \u00b7 military ' + Math.round(f.military) + ' \u00b7 cyber threat ' + Math.round(f.cyberThreat)}</T>
    {file ? <Card bar={K.brass}><Caps c={K.brass}>{'Intel file \u00b7 ' + (g.turn - file.turn) + ' months old'}</Caps><KV k="Military readiness" v={Math.round(file.militaryReadiness) + ''} /><KV k="Internal vulnerability" v={Math.round(file.internalVulnerability) + ''} />{file.covertPlots.map((p, i) => <T key={i} s={13} mt={4}>{'\u2022 ' + p}</T>)}</Card> : null}
    <Pills opts={['Diplomacy', 'Covert Ops'] as const} v={tab} set={setTab} testPrefix="desk-" />
    {tab === 'Diplomacy' ? (Object.keys(E.DIPLOMACY) as E.DiplomacyId[]).map((d) => { const pv = E.previewDiplomacy(g, d, id); return <Card key={d}><View style={{ flexDirection: 'row' }}><T b flex>{pv.label}</T><Chip tone="ink" label={pv.capital + ' CAP'} /></View><T s={13} c={K.sub} mt={3}>{pv.text}</T>{pv.minRelation > -100 ? <T s={12} c={K.faint} mt={2}>{'Needs relations of ' + pv.minRelation + '+'}</T> : null}<Btn small kind="ghost" testID={'dip-' + d} label={pv.allowed ? 'Proceed' : pv.reason || 'Unavailable'} disabled={!pv.allowed} onPress={() => fb(c, withDeltas(g, () => E.diplomaticLever(g, d, id)))} /></Card>; })
      : (Object.keys(E.COVERT) as E.CovertId[]).map((d) => { const pv = E.previewCovertOp(g, d, id); return <Card key={d} bar={K.ink}><View style={{ flexDirection: 'row' }}><T b flex>{pv.label}</T><Chip tone="ink" label={pv.capital + ' CAP'} /></View><T s={13} c={K.sub} mt={3}>{pv.text}</T>
        <Row mt={6}><View style={{ flex: 1 }}><KV k="Success" v={pv.success + '%'} c={K.green} /></View><View style={{ flex: 1 }}><KV k="Detection" v={pv.detection + '%'} c={pv.detection > 30 ? K.red : K.amber} /></View></Row><KV k="Intel required" v={pv.intelReq + ' (you: ' + Math.round(g.intel) + ')'} c={g.intel >= pv.intelReq ? K.green : K.red} /><KV k="Retaliation if caught" v={'Tension +' + pv.blowback} c={K.red} />
        <Btn small kind="ink" testID={'covert-' + d} label={pv.allowed ? 'Launch operation' : pv.reason || 'Unavailable'} disabled={!pv.allowed} onPress={() => { const r = withDeltas(g, () => E.covertOp(g, d, id)); fb(c, r); }} /></Card>; })}
  </Sheet>;
}

/* ================= Cabinet ================= */
export function CabinetPanel({ c }: { c: Ctx }) {
  const { g } = c;
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, marginTop: 6 }}>{Object.entries(g.cabinet).map(([role, id]) => { const p = E.person(g, id); const loy = p ? Math.round(E.opinion(p, g.turn) * 100) : 0; const comp = p ? Math.round(p.competence * 100) : 0; return (<View key={role} style={{ width: '50%', padding: 4 }}><View style={{ backgroundColor: K.card, borderRadius: R, borderWidth: 1, borderColor: K.border, borderTopWidth: 3, borderTopColor: role === 'Vice President' ? K.brass : K.ink, padding: 10, height: 168 }}>
    <Text style={{ color: K.sub, fontSize: 10, fontWeight: '800', letterSpacing: 0.8, height: 26 }} numberOfLines={2}>{role.toUpperCase()}</Text><T s={15} serif b lines={1}>{p ? p.name : 'Vacant'}</T>
    {p ? <Row mt={4}><View><Caps>LOY</Caps><T s={18} b c={loy >= 60 ? K.green : loy < 35 ? K.red : K.text}>{String(loy)}</T></View><View style={{ marginLeft: 14 }}><Caps>COMP</Caps><T s={18} b c={comp >= 60 ? K.green : comp < 40 ? K.red : K.text}>{String(comp)}</T></View></Row> : null}
    {c.pres && p ? <View style={{ flexDirection: 'row', marginTop: 'auto', gap: 6 }}><Pressable accessibilityRole="button" onPress={() => { c.toast(E.meetOneOnOne(g, p.id) ? 'You met ' + p.name + '. Loyalty up.' : 'Not enough political capital.'); c.bump(); }} style={{ flex: 1, borderWidth: 1, borderColor: K.border, borderRadius: R, alignItems: 'center', height: 40, justifyContent: 'center' }}><Text style={{ color: K.text, fontWeight: '700', fontSize: 13 }}>Meet</Text></Pressable>{role !== 'Vice President' ? <Pressable accessibilityRole="button" onPress={() => { c.toast(E.replaceCabinet(g, role).text); c.bump(); }} style={{ flex: 1, borderWidth: 1, borderColor: K.border, borderRadius: R, alignItems: 'center', height: 40, justifyContent: 'center' }}><Text style={{ color: K.sub, fontWeight: '700', fontSize: 13 }}>Replace</Text></Pressable> : null}</View> : null}</View></View>); })}</View>;
}
