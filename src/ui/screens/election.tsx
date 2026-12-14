import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as E from '../../engine';
import { K, T, Caps, Card, Btn, Chip, Bar, Progress, Sheet, Banner, KV, Section, Row, R, sgn, withDeltas } from '../kit';
import { type Ctx, fb } from './government';
import * as FX from '../feedback';

/* ================= Capital & Funds guide (Approval tab) ================= */
export function ResourceGuide({ c }: { c: Ctx }) {
  const { g } = c; const [open, setOpen] = useState(false); const ci = E.capitalIncome(g); const fi = E.fundsIncome(g);
  return <Card bar={K.brass}><Caps c={K.brass}>How Capital & Funds grow</Caps>
    <Row mt={6}>
      <View testID="res-capital" style={{ flex: 1, borderWidth: 1, borderColor: K.border, borderRadius: R, padding: 8, backgroundColor: K.bg }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 10, fontWeight: '800' }}>POLITICAL CAPITAL</Text><View style={{ flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 22, fontWeight: '800' }}>{String(Math.floor(g.capital))}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.green, fontSize: 13, fontWeight: '800', marginLeft: 4, marginBottom: 3 }}>{'+' + ci.total + '/mo'}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11 }}>Spend on bills, orders, deals</Text></View>
      <View testID="res-funds" style={{ flex: 1, borderWidth: 1, borderColor: K.border, borderRadius: R, padding: 8, backgroundColor: K.bg }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 10, fontWeight: '800' }}>CAMPAIGN FUNDS</Text><View style={{ flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 22, fontWeight: '800' }}>{'$' + g.funds.toFixed(1) + 'm'}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.green, fontSize: 13, fontWeight: '800', marginLeft: 4, marginBottom: 3 }}>{'+$' + fi.total + 'm/mo'}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11 }}>Spend on events and campaigns</Text></View>
    </Row>
    <Pressable testID="how-it-works" accessibilityRole="button" onPress={() => { FX.tap(); setOpen(!open); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.accent, fontWeight: '800', fontSize: 14 }}>{open ? 'How it works \u25b4' : 'How it works \u25be'}</Text></Pressable>
    {open ? <View>
      <Caps>Capital each month</Caps>{ci.lines.map((l) => <KV key={l.label} k={l.label} v={sgn(l.v)} c={l.v >= 0 ? K.green : K.red} />)}
      <Caps mt={10}>Funds each month ($m)</Caps>{fi.lines.map((l) => <KV key={l.label} k={l.label} v={sgn(l.v)} c={l.v >= 0 ? K.green : K.red} />)}
      <T s={13} mt={8}>{'\u2022 Earn capital fast: raise approval and party unity, sign bills into law (+2 each), pass the budget (+2), host the Congressional Picnic or a Bipartisan Breakfast.'}</T>
      <T s={13} mt={4}>{'\u2022 Earn funds: Donor Gala, Business Council Dinner, lobby meetings, and the Election Office fundraisers. Income is ' + E.SEASON_BOOST + 'x in campaign season.'}</T>
      <T s={13} mt={4}>{'\u2022 Green +CAP / +$ badges on a card mean it pays you back.'}</T>
    </View> : null}
  </Card>;
}
export function gainBadges(effects: string): { cap: number; funds: number } { let cap = 0, funds = 0; for (const m of effects.matchAll(/(capital|funds)([+-][\d.]+)/g)) { if (m[1] === 'capital') cap += Number(m[2]); else funds += Number(m[2]); } return { cap, funds }; }

/* ================= Election Office ================= */
export function ElectionOffice({ c }: { c: Ctx }) {
  const { g } = c; const ne = E.nextElection(g); const season = E.inCampaignSeason(g); const gb = E.genericBallot(g); const map = E.projectedMap(g); const seats = E.projectedSeats(g); const camp = E.b4(g).campaign; const sug = E.billSuggestions(g);
  const evc = map.ev >= 270 ? K.green : K.red;
  return <>
    <Card bar={season ? K.accent : K.ink}><Caps c={season ? K.accent : K.sub}>{season ? 'Campaign season \u00b7 actions count ' + E.SEASON_BOOST + 'x' : 'Groundwork season'}</Caps>
      <T s={22} serif b mt={2}>{ne.monthsAway + ' month' + (ne.monthsAway === 1 ? '' : 's') + ' to the ' + (ne.kind === 'president' ? 'General Election' : 'Midterms')}</T>
      <T s={13} c={K.sub} mt={2}>{'November ' + ne.year + ' \u00b7 ' + seats.seatsUp + (ne.kind === 'president' ? ' \u00b7 270 electoral votes to win' : '')}</T>
      <Progress label={'Campaign momentum ' + camp.momentum.toFixed(1) + ' / 10'} v={camp.momentum / 10} color={K.green} right={'+' + E.groundworkEdge(g).toFixed(1) + ' pts polling'} />
      {E.incumbentHeadwind(g).total > 0 ? <T s={12} c={K.red} mt={4}>{'Headwinds \u2212' + E.incumbentHeadwind(g).total.toFixed(1) + ' pts: ' + [E.incumbentHeadwind(g).counter ? 'opposition counter-campaign' : '', E.incumbentHeadwind(g).fatigue ? 'incumbent fatigue' : ''].filter(Boolean).join(' & ')}</T> : null}
      <T s={12} c={K.sub} mt={2}>{'Groundwork caps at +' + E.GROUNDWORK_CAP + ' pts and stacking gives smaller gains.'}</T></Card>
    {E.debateAvailable(g) ? <Card bar={K.red}><Caps c={K.red}>Debate night</Caps><T s={14} mt={4}>Pick your strategy. A win adds momentum; a loss costs it.</T>{(Object.keys(E.DEBATE_STYLES) as E.DebateStyle[]).map((s) => <Btn key={s} small kind="ghost" label={E.DEBATE_STYLES[s]} onPress={() => fb(c, withDeltas(g, () => E.debate(g, s)))} />)}</Card> : null}
    <Section title="Live polling" right="Projected seats" />
    <Card><Row><View style={{ flex: 1 }}><Caps>Approval</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: g.approval >= 50 ? K.green : K.text, fontSize: 24, fontWeight: '800' }}>{Math.round(g.approval) + '%'}</Text></View><View style={{ flex: 1 }}><Caps>Generic ballot</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: gb.you >= 50 ? K.green : K.red, fontSize: 24, fontWeight: '800' }}>{gb.you.toFixed(0) + '\u2013' + gb.them.toFixed(0)}</Text></View></Row>
      <Caps mt={10}>Projected Electoral College</Caps><View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><Text maxFontSizeMultiplier={1.35} testID="proj-ev" style={{ color: evc, fontSize: 30, fontWeight: '800' }}>{String(map.ev)}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, marginLeft: 6, marginBottom: 6 }}>of 538</Text></View><Bar v={map.ev} max={538} color={evc} mark={270} />
      <View style={{ flexDirection: 'row', marginTop: 8, height: 10, borderRadius: 2, overflow: 'hidden' }}>{([[map.safeFor, K.green], [map.leanFor, '#7DB88F'], [map.swing, K.amber], [map.leanAgainst, '#D98A8A'], [map.safeAgainst, K.red]] as [number, string][]).map(([v, col], i) => <View key={i} style={{ flex: v || 0.001, backgroundColor: col }} />)}</View>
      <Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, marginTop: 4 }}>{'Safe ' + map.safeFor + ' \u00b7 Lean ' + map.leanFor + ' \u00b7 Swing ' + map.swing + ' \u00b7 Lean opp. ' + map.leanAgainst + ' \u00b7 Safe opp. ' + map.safeAgainst}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{map.swingStates.slice(0, 8).map((s) => <Chip key={s.code} good={s.margin > 0} label={s.code + ' ' + (s.margin > 0 ? '+' : '') + s.margin.toFixed(1)} />)}</View>
      {seats.independent ? <T s={12} c={K.sub} mt={6}>As an Independent you have no party slate; seat projections follow the national mood.</T> : <Row mt={8}><View style={{ flex: 1 }}><KV k="House" v={seats.house + ' \u00b7 now ' + seats.houseNow} c={seats.house >= 218 ? K.green : K.red} /></View><View style={{ flex: 1 }}><KV k="Senate" v={seats.senate + ' \u00b7 now ' + seats.senateNow} c={seats.senate >= 51 ? K.green : K.red} /></View></Row>}
    </Card>
    <Section title="Groundwork & fundraising" right={season ? E.SEASON_BOOST + 'x now' : 'Works year-round'} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}><Chip tone="grey" label={'Field offices ' + camp.fieldOffices + '/5'} /><Chip tone="grey" label={'Registration ' + camp.registration + '/5'} /><Chip tone="grey" label={'Candidates ' + camp.candidates + '/5'} /><Chip tone="grey" label={'Endorsements ' + camp.endorsements + '/5'} /></View>
    {E.ELECTION_ACTIONS.map((a) => { const pv = E.previewElectionAction(g, a.id)!; return <Card key={a.id}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T b flex>{a.label}</T>{a.capital ? <Chip tone="ink" label={'\u2212' + a.capital + ' CAP'} /> : null}{a.funds ? <Chip tone="ink" label={'\u2212$' + a.funds + 'm'} /> : null}{!a.capital && !a.funds ? <Chip tone="green" label="FREE" /> : null}</View>
      <T s={13} c={K.sub} mt={3}>{a.text}</T><T s={13} mt={3} c={K.green}>{a.result}</T>
      <Btn small kind="ghost" testID={'eo-' + a.id} label={pv.allowed ? 'Do it' : pv.reason} disabled={!pv.allowed} onPress={() => fb(c, withDeltas(g, () => E.performElectionAction(g, a.id)))} /></Card>; })}
    <Section title="Bills that help your chances" />
    <T s={13} c={K.sub} mt={6}>{'Your weakest groups: ' + sug.weakest.map((w) => w.label + ' ' + w.value + '%').join(' \u00b7 ')}</T>
    {sug.bills.map((b) => <Pressable key={b.id} testID={'suggest-' + b.id} accessibilityRole="button" onPress={() => { FX.tap(); c.open({ kind: 'bill', id: b.id }); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: K.border, borderLeftWidth: 4, borderLeftColor: K.green, padding: 12, marginTop: 8 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 }} numberOfLines={2}>{b.title}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.accent, fontWeight: '800', fontSize: 12 }}>{'INSPECT \u203a'}</Text></View>
      <Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13, marginTop: 3 }}>{b.reason + ' \u00b7 ' + b.odds + '% to pass'}</Text></Pressable>)}
  </>;
}

/* ================= Presidential Legacy & Transition ================= */
export function TransitionSheet({ c, onRetire }: { c: Ctx; onRetire: () => void }) {
  const { g } = c; const t = E.ensureTransition(g) ?? E.b4(g).transition; const [pick, setPick] = useState<E.Successor['id']>(t?.chosen?.id ?? 'vp'); if (!t) return null; t.seen = true; const rc = E.reportCard(g);
  return <Sheet testID="transition-sheet" kicker={'22nd Amendment \u00b7 Your final year'} title="Presidential Legacy & Transition" onClose={c.close} footer={t.chosen ? <Btn label={'Endorsed: ' + t.chosen.name + ' \u00b7 Close'} onPress={c.close} /> : <><Btn testID="endorse" label={'Endorse ' + t.candidates.find((x) => x.id === pick)!.name + ' & continue'} onPress={() => { fb(c, { ...E.endorseSuccessor(g, pick), deltaText: '' }); c.close(); }} /><Btn kind="quiet" testID="retire" label="Retire to the Presidential Library" onPress={onRetire} /></>}>
    <T s={15} serif>{'The Constitution limits you to two terms. Endorse a successor from your party to keep governing the same nation after November, with the economy, laws, Congress and world you built. Or retire and see your full legacy.'}</T>
    <Card bar={K.brass}><Row><View style={{ flex: 1 }}><Caps>Legacy grade</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: K.brass, fontSize: 34, fontWeight: '800' }}>{E.gradeFor(E.legacyNow(g))}</Text></View><View style={{ flex: 1 }}><Caps>Record</Caps><T s={13} mt={4}>{g.stats.lawsPassed + ' laws \u00b7 approval ' + Math.round(g.approval) + '%'}</T><T s={12} c={K.sub}>{rc.archetype}</T></View></Row></Card>
    <Section title="Choose your successor" />
    {t.candidates.map((s) => { const on = pick === s.id; return <Pressable key={s.id} testID={'succ-' + s.id} accessibilityRole="button" onPress={() => { FX.tap(); setPick(s.id); }} style={{ backgroundColor: K.card, borderRadius: R, borderWidth: on ? 2 : 1, borderColor: on ? K.accent : K.border, padding: 12, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><T s={17} serif b>{s.name}</T><T s={12} c={K.sub}>{s.title}</T></View><Chip tone={on ? 'brass' : 'grey'} label={s.trait.toUpperCase()} /></View>
      {s.perks.map((p) => <T key={p} s={13} mt={3}>{'\u2022 ' + p}</T>)}</Pressable>; })}
  </Sheet>;
}
