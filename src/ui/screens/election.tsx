import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as E from '../../engine';
import { K, T, Caps, Card, Btn, Chip, Bar, Progress, Sheet, Banner, KV, Section, Row, R, sgn, withDeltas } from '../kit';
import { type Ctx, fb } from './government';
import * as FX from '../feedback';
import { t, formatHeadingLabel } from '../../i18n';
import { localizedBillTitle } from '../../i18n/content';

/* ================= Capital & Funds guide (Approval tab) ================= */
export function ResourceGuide({ c }: { c: Ctx }) {
  const { g } = c; const [open, setOpen] = useState(false); const ci = E.capitalIncome(g); const fi = E.fundsIncome(g);
  return <Card bar={K.brass}><Caps c={K.brass}>{t('election.how_capital_funds_grow')}</Caps>
    <Row mt={6}>
      <View testID="res-capital" style={{ flex: 1, borderWidth: 1, borderColor: K.border, borderRadius: R, padding: 8, backgroundColor: K.bg }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 10, fontWeight: '800' }}>{t('election.political_capital')}</Text><View style={{ flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 22, fontWeight: '800' }}>{String(Math.floor(g.capital))}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.green, fontSize: 13, fontWeight: '800', marginLeft: 4, marginBottom: 3 }}>{t('election.mo', { p1: ci.total })}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11 }}>{t('election.spend_on_bills_orders_deals')}</Text></View>
      <View testID="res-funds" style={{ flex: 1, borderWidth: 1, borderColor: K.border, borderRadius: R, padding: 8, backgroundColor: K.bg }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 10, fontWeight: '800' }}>{t('election.campaign_funds')}</Text><View style={{ flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 22, fontWeight: '800' }}>{t('election.m', { p1: g.funds.toFixed(1) })}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.green, fontSize: 13, fontWeight: '800', marginLeft: 4, marginBottom: 3 }}>{t('election.m_mo', { p1: fi.total })}</Text></View><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11 }}>{t('election.spend_on_events_and_campaigns')}</Text></View>
    </Row>
    <Pressable testID="how-it-works" accessibilityRole="button" onPress={() => { FX.tap(); setOpen(!open); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.accent, fontWeight: '800', fontSize: 14 }}>{open ? t('election.how_it_works') : t('election.how_it_works_2')}</Text></Pressable>
    {open ? <View>
      <Caps>{t('election.capital_each_month')}</Caps>{ci.lines.map((l) => <KV key={l.label} k={l.label} v={sgn(l.v)} c={l.v >= 0 ? K.green : K.red} />)}
      <Caps mt={10}>{t('election.funds_each_month_m')}</Caps>{fi.lines.map((l) => <KV key={l.label} k={l.label} v={sgn(l.v)} c={l.v >= 0 ? K.green : K.red} />)}
      <T s={13} mt={8}>{t('election.earn_capital_fast_raise_approval_and')}</T>
      <T s={13} mt={4}>{t('election.earn_funds_donor_gala_business_council', { p1: E.SEASON_BOOST })}</T>
      <T s={13} mt={4}>{t('election.green_cap_badges_on_a_card')}</T>
    </View> : null}
  </Card>;
}
export function gainBadges(effects: string): { cap: number; funds: number } { let cap = 0, funds = 0; for (const m of effects.matchAll(/(capital|funds)([+-][\d.]+)/g)) { if (m[1] === 'capital') cap += Number(m[2]); else funds += Number(m[2]); } return { cap, funds }; }

/* ================= Election Office ================= */
export function ElectionOffice({ c }: { c: Ctx }) {
  const { g } = c; const ne = E.nextElection(g); const season = E.inCampaignSeason(g); const gb = E.genericBallot(g); const map = E.projectedMap(g); const seats = E.projectedSeats(g); const camp = E.b4(g).campaign; const sug = E.billSuggestions(g);
  const evc = map.ev >= 270 ? K.green : K.red;
  return <>
    <Card bar={season ? K.accent : K.ink}><Caps c={season ? K.accent : K.sub}>{season ? t('election.campaign_season_actions_count_x', { p1: E.SEASON_BOOST }) : t('election.groundwork_season')}</Caps>
      <T s={22} serif b mt={2}>{((ne.kind === 'president') ? t('election.months_to_the_general_election', { p1: ne.monthsAway, count: ne.monthsAway }) : t('election.months_to_the_midterms', { p1: ne.monthsAway, count: ne.monthsAway }))}</T>
      <T s={13} c={K.sub} mt={2}>{((ne.kind === 'president') ? t('election.november_270_electoral_votes_to_win', { p1: ne.year, p2: seats.seatsUp }) : t('election.november', { p1: ne.year, p2: seats.seatsUp }))}</T>
      <Progress label={t('election.campaign_momentum_10', { p1: camp.momentum.toFixed(1) })} v={camp.momentum / 10} color={K.green} right={t('election.pts_polling', { p1: E.groundworkEdge(g).toFixed(1) })} />
      {E.incumbentHeadwind(g).total > 0 ? <T s={12} c={K.red} mt={4}>{t('election.headwinds_pts', { p1: E.incumbentHeadwind(g).total.toFixed(1), p2: [E.incumbentHeadwind(g).counter ? t('election.opposition_counter_campaign') : '', E.incumbentHeadwind(g).fatigue ? t('election.incumbent_fatigue') : ''].filter(Boolean).join(' & ') })}</T> : null}
      <T s={12} c={K.sub} mt={2}>{t('election.groundwork_caps_at_pts_and_stacking', { p1: E.GROUNDWORK_CAP })}</T></Card>
    {E.debateAvailable(g) ? <Card bar={K.red}><Caps c={K.red}>{t('election.debate_night')}</Caps><T s={14} mt={4}>{t('election.pick_your_strategy_a_win_adds')}</T>{(Object.keys(E.DEBATE_STYLES) as E.DebateStyle[]).map((s) => <Btn key={s} small kind="ghost" label={E.DEBATE_STYLES[s]} onPress={() => fb(c, withDeltas(g, () => E.debate(g, s)))} />)}</Card> : null}
    <Section title={t('election.live_polling')} right={t('election.projected_seats')} />
    <Card><Row><View style={{ flex: 1 }}><Caps>{t('election.approval')}</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: g.approval >= 50 ? K.green : K.text, fontSize: 24, fontWeight: '800' }}>{Math.round(g.approval) + '%'}</Text></View><View style={{ flex: 1 }}><Caps>{t('election.generic_ballot')}</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: gb.you >= 50 ? K.green : K.red, fontSize: 24, fontWeight: '800' }}>{gb.you.toFixed(0) + '\u2013' + gb.them.toFixed(0)}</Text></View></Row>
      <Caps mt={10}>{t('app.projected_electoral_college')}</Caps><View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><Text maxFontSizeMultiplier={1.35} testID="proj-ev" style={{ color: evc, fontSize: 30, fontWeight: '800' }}>{String(map.ev)}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, marginLeft: 6, marginBottom: 6 }}>{t('election.of_538')}</Text></View><Bar v={map.ev} max={538} color={evc} mark={270} />
      <View style={{ flexDirection: 'row', marginTop: 8, height: 10, borderRadius: 2, overflow: 'hidden' }}>{([[map.safeFor, K.green], [map.leanFor, '#7DB88F'], [map.swing, K.amber], [map.leanAgainst, '#D98A8A'], [map.safeAgainst, K.red]] as [number, string][]).map(([v, col], i) => <View key={i} style={{ flex: v || 0.001, backgroundColor: col }} />)}</View>
      <Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, marginTop: 4 }}>{t('election.safe_lean_swing_lean_opp_safe', { p1: map.safeFor, p2: map.leanFor, p3: map.swing, p4: map.leanAgainst, p5: map.safeAgainst })}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>{map.swingStates.slice(0, 8).map((s) => <Chip key={s.code} good={s.margin > 0} label={s.code + ' ' + (s.margin > 0 ? '+' : '') + s.margin.toFixed(1)} />)}</View>
      {seats.independent ? <T s={12} c={K.sub} mt={6}>{t('election.as_an_independent_you_have_no')}</T> : <Row mt={8}><View style={{ flex: 1 }}><KV k={t('app.house')} v={t('election.p1_now_p2', { p1: seats.house, p2: seats.houseNow })} c={seats.house >= 218 ? K.green : K.red} /></View><View style={{ flex: 1 }}><KV k={t('app.senate')} v={t('election.p1_now_p2', { p1: seats.senate, p2: seats.senateNow })} c={seats.senate >= 51 ? K.green : K.red} /></View></Row>}
    </Card>
    <Section title={t('election.groundwork_fundraising')} right={season ? t('election.x_now', { p1: E.SEASON_BOOST }) : t('election.works_year_round')} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}><Chip tone="grey" label={t('election.field_offices_5', { p1: camp.fieldOffices })} /><Chip tone="grey" label={t('election.registration_5', { p1: camp.registration })} /><Chip tone="grey" label={t('election.candidates_5', { p1: camp.candidates })} /><Chip tone="grey" label={t('election.endorsements_5', { p1: camp.endorsements })} /></View>
    {E.ELECTION_ACTIONS.map((a) => { const pv = E.previewElectionAction(g, a.id)!; return <Card key={a.id}><View style={{ flexDirection: 'row', alignItems: 'center' }}><T b flex>{a.label}</T>{a.capital ? <Chip tone="ink" label={t('election.cap', { p1: a.capital })} /> : null}{a.funds ? <Chip tone="ink" label={t('election.m_2', { p1: a.funds })} /> : null}{!a.capital && !a.funds ? <Chip tone="green" label={t('election.free')} /> : null}</View>
      <T s={13} c={K.sub} mt={3}>{a.text}</T><T s={13} mt={3} c={K.green}>{a.result}</T>
      <Btn small kind="ghost" testID={'eo-' + a.id} label={pv.allowed ? t('election.do_it') : pv.reason} disabled={!pv.allowed} onPress={() => fb(c, withDeltas(g, () => E.performElectionAction(g, a.id)))} /></Card>; })}
    <Section title={t('election.bills_that_help_your_chances')} />
    <T s={13} c={K.sub} mt={6}>{t('election.your_weakest_groups', { p1: sug.weakest.map((w) => w.label + ' ' + w.value + '%').join(' \u00b7 ') })}</T>
    {sug.bills.map((b) => <Pressable key={b.id} testID={'suggest-' + b.id} accessibilityRole="button" onPress={() => { FX.tap(); c.open({ kind: 'bill', id: b.id }); }} style={({ pressed }) => ({ backgroundColor: pressed ? K.card2 : K.card, borderRadius: R, borderWidth: 1, borderColor: K.border, borderLeftWidth: 4, borderLeftColor: K.green, padding: 12, marginTop: 8 })}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text maxFontSizeMultiplier={1.35} style={{ color: K.text, fontSize: 15, fontWeight: '700', flex: 1, marginRight: 8 }} numberOfLines={3}>{localizedBillTitle({ title: b.title, templateId: b.id })}</Text><Text maxFontSizeMultiplier={1.35} style={{ color: K.accent, fontWeight: '800', fontSize: 12 }}>{t('election.inspect')}</Text></View>
      <Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 13, marginTop: 3 }}>{t('election.to_pass', { p1: b.reason, p2: b.odds })}</Text></Pressable>)}
  </>;
}

/* ================= Presidential Legacy & Transition ================= */
export function TransitionSheet({ c, onRetire }: { c: Ctx; onRetire: () => void }) {
  const { g } = c; const loc = E.ensureTransition(g) ?? E.b4(g).transition; const [pick, setPick] = useState<E.Successor['id']>(loc?.chosen?.id ?? 'vp'); if (!loc) return null; loc.seen = true; const rc = E.reportCard(g);
  return <Sheet testID="transition-sheet" kicker={t('election.22nd_amendment_your_final_year')} title={t('election.presidential_legacy_transition')} onClose={c.close} footer={loc.chosen ? <Btn label={t('election.endorsed_close', { p1: loc.chosen.name })} onPress={c.close} /> : <><Btn testID="endorse" label={t('election.endorse_continue', { p1: loc.candidates.find((x) => x.id === pick)!.name })} onPress={() => { fb(c, { ...E.endorseSuccessor(g, pick), deltaText: '' }); c.close(); }} /><Btn kind="quiet" testID="retire" label={t('election.retire_to_the_presidential_library')} onPress={onRetire} /></>}>
    <T s={15} serif>{t('election.the_constitution_limits_you_to_two')}</T>
    <Card bar={K.brass}><Row><View style={{ flex: 1 }}><Caps>{t('election.legacy_grade')}</Caps><Text maxFontSizeMultiplier={1.35} style={{ color: K.brass, fontSize: 34, fontWeight: '800' }}>{E.gradeFor(E.legacyNow(g))}</Text></View><View style={{ flex: 1 }}><Caps>{t('election.record')}</Caps><T s={13} mt={4}>{t('election.laws_approval', { p1: g.stats.lawsPassed, p2: Math.round(g.approval) })}</T><T s={12} c={K.sub}>{rc.archetype}</T></View></Row></Card>
    <Section title={t('election.choose_your_successor')} />
    {loc.candidates.map((s) => { const on = pick === s.id; return <Pressable key={s.id} testID={'succ-' + s.id} accessibilityRole="button" onPress={() => { FX.tap(); setPick(s.id); }} style={{ backgroundColor: K.card, borderRadius: R, borderWidth: on ? 2 : 1, borderColor: on ? K.accent : K.border, padding: 12, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><T s={17} serif b>{s.name}</T><T s={12} c={K.sub}>{s.title}</T></View><Chip tone={on ? 'brass' : 'grey'} label={formatHeadingLabel(s.trait)} /></View>
      {s.perks.map((p) => <T key={p} s={13} mt={3}>{'\u2022 ' + p}</T>)}</Pressable>; })}
  </Sheet>;
}
