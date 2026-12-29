import React from 'react';
import { Pressable, Text, View } from 'react-native';
import * as E from '../../engine';
import type { GameState } from '../../engine';
import { K, T, Caps, Card, Btn, Chip, Section } from '../kit';
import { Icon } from '../Icon';
import { t, formatHeadingLabel } from '../../i18n';
import { localizeScenario, localizeScenarioStage, localizeScenarioCategory, localizedScenarioName } from '../../i18n/content';

function severityTone(sev: E.SeverityLevel): 'red' | 'gold' | 'grey' {
  if (sev === 'Critical' || sev === 'Severe') return 'red';
  if (sev === 'High') return 'gold';
  return 'grey';
}


function localizedReportOption(report: E.ScenarioDecisionReport): { label: string; publicReaction: string; internationalReaction: string } {
  const raw = E.getScenario(report.scenarioId);
  const fallback = { label: report.optionLabel, publicReaction: report.publicReaction, internationalReaction: report.internationalReaction };
  if (!raw) return fallback;
  const loc = localizeScenario(raw);
  const pools: { id: string; label: string; publicReaction: string; internationalReaction: string }[][] = [
    loc.options ?? [],
    loc.escalationStage?.options ?? [],
    loc.resolutionStage?.options ?? [],
  ];
  for (const pool of pools) {
    const hit = pool.find((o) => o.id === report.optionId);
    if (hit) return { label: hit.label, publicReaction: hit.publicReaction, internationalReaction: hit.internationalReaction };
  }
  return fallback;
}

/** Compact, uncluttered Desk cards for active scenarios awaiting a presidential decision. */
export function ActiveScenariosDesk({ g, onOpen }: { g: GameState; onOpen: (scenarioId: string) => void }) {
  const st = E.scx(g);
  const awaiting = st.active.filter((a) => a.awaitingDecision);
  if (awaiting.length === 0) return null;

  return (
    <>
      {awaiting.map((a) => {
        const raw = E.getScenario(a.scenarioId);
        if (!raw) return null;
        const def = localizeScenario(raw);
        const stage = localizeScenarioStage(raw, E.getActiveStage(raw, a), a.branch);
        const cat = localizeScenarioCategory(raw.category, E.SCENARIO_CATEGORY_LABEL[raw.category]);
        return (
          <Pressable
            key={a.scenarioId}
            testID={'scx-' + a.scenarioId}
            accessibilityRole="button"
            onPress={() => onOpen(a.scenarioId)}
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
          >
            <Card bar={def.severity === 'Critical' || def.severity === 'Severe' ? K.red : K.gold}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
                <Chip label={formatHeadingLabel(cat)} tone="grey" />
                <Chip label={formatHeadingLabel(def.severity)} tone={severityTone(def.severity)} />
                <Chip label={t('scenarios.stage', { p1: a.stage })} tone="gold" />
              </View>
              <T s={19} serif b mt={6}>{def.name}</T>
              <T s={13} c={K.sub} mt={4} lines={2}>{stage.situation}</T>
              <T s={12} b c={K.gold} mt={6}>{t('scenarios.intel_confidence_review_options', { p1: a.intelConfidence })}</T>
            </Card>
          </Pressable>
        );
      })}
    </>
  );
}

/** Full-screen scenario briefing & decision view. */
export function ScenarioOverlay({
  g,
  scenarioId,
  onDecided,
  onClose,
}: {
  g: GameState;
  scenarioId: string;
  onDecided: (report: E.ScenarioDecisionReport) => void;
  onClose: () => void;
}) {
  const st = E.scx(g);
  const active = st.active.find((a) => a.scenarioId === scenarioId);
  const raw = E.getScenario(scenarioId);
  if (!active || !raw) return null;
  const def = localizeScenario(raw);

  const stage = localizeScenarioStage(raw, E.getActiveStage(raw, active), active.branch);
  const cat = localizeScenarioCategory(raw.category, E.SCENARIO_CATEGORY_LABEL[raw.category]);

  return (
    <View style={{ padding: 16 }}>
      <Pressable accessibilityRole="button" onPress={onClose} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
        <Icon name="back" size={18} color={K.gold} />
        <Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 15, marginLeft: 4 }}>{t('app.desk')}</Text>
      </Pressable>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Chip label={formatHeadingLabel(cat)} tone="grey" />
        <Chip label={formatHeadingLabel(def.severity)} tone={severityTone(def.severity)} />
        <Chip label={t('scenarios.stage', { p1: active.stage })} tone="gold" />
      </View>

      <T s={26} serif b mt={10}>{def.name}</T>
      <T s={13} c={K.sub} mt={2}>{stage.headline}</T>

      <View style={{ backgroundColor: K.card, borderLeftWidth: 3, borderLeftColor: K.gold, borderRadius: 12, padding: 14, marginTop: 12 }}>
        <Caps c={K.gold}>{t('scenarios.situation')}</Caps>
        <T s={15} serif mt={6}>{stage.situation}</T>
        {active.stage === 1 ? (
          <>
            <Caps c={K.sub} mt={12}>{t('app.background')}</Caps>
            <T s={13} c={K.sub} mt={4}>{def.background}</T>
          </>
        ) : null}
      </View>

      <Card mt={12}>
        <Caps c={K.accent}>{t('scenarios.intelligence_briefing_confidence', { p1: active.intelConfidence })}</Caps>
        <T s={14} mt={6}>{stage.intelBriefing}</T>
        <T s={12} c={K.sub} mt={6}>{t('scenarios.uncertainty', { p1: def.intelUncertainty })}</T>
        <T s={12} c={K.gold} mt={4}>{t('scenarios.recommendation', { p1: def.intelRecommendation })}</T>
      </Card>

      <Caps mt={18}>{t('app.your_response')}</Caps>
      {stage.options.map((o) => (
        <Pressable
          key={o.id}
          testID={'scx-opt-' + o.id}
          accessibilityRole="button"
          onPress={() => {
            const report = E.decideScenario(g, scenarioId, o.id);
            if (report) onDecided(report);
            else onClose();
          }}
          style={({ pressed }) => ({
            backgroundColor: pressed ? K.card2 : K.card,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: K.border,
            padding: 14,
            marginTop: 10,
          })}
        >
          <T s={16} b>{o.label}</T>
          <T s={13} c={K.green} mt={4}>{t('scenarios.benefits', { p1: o.benefits })}</T>
          <T s={13} c={K.red} mt={2}>{t('scenarios.risks', { p1: o.risks })}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Resolution / decision outcome view for a scenario choice. */
export function ScenarioReportOverlay({
  report,
  onClose,
}: {
  report: E.ScenarioDecisionReport;
  onClose: () => void;
}) {
  return (
    <View style={{ padding: 16 }}>
      <Caps c={K.gold}>{report.resolved ? t('scenarios.scenario_resolved') : t('scenarios.stage_1_decision_made')}</Caps>
      <T s={24} serif b mt={6}>{localizedScenarioName(report.scenarioId, report.scenarioName)}</T>
      <T s={15} b c={K.sub} mt={4}>{localizedReportOption(report).label}</T>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, marginHorizontal: -4 }}>
        {report.statChanges.slice(0, 6).map((d, i) => (
          <View key={i} style={{ width: '33.33%', padding: 4 }}>
            <View style={{ backgroundColor: K.card, borderRadius: 12, borderWidth: 1, borderColor: d.good ? K.green : K.red, padding: 10, alignItems: 'center' }}>
              <Text maxFontSizeMultiplier={1.35} style={{ color: d.good ? K.green : K.red, fontSize: 20, fontWeight: '800' }}>
                {(d.delta > 0 ? '+' : '') + (Math.abs(d.delta) >= 1 ? Math.round(d.delta) : d.delta.toFixed(1))}
              </Text>
              <Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, fontWeight: '700', textAlign: 'center' }} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.75}>
                {d.label}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <Card mt={12}>
        <Caps>{t('scenarios.public_reaction')}</Caps>
        <T s={14} mt={4}>{localizedReportOption(report).publicReaction}</T>
        <Caps mt={12}>{t('scenarios.international_reaction')}</Caps>
        <T s={14} mt={4}>{localizedReportOption(report).internationalReaction}</T>
      </Card>

      {report.resolved && report.outcome ? (
        <Card bar={report.outcome === 'peaceful' || report.outcome === 'victory' ? K.green : K.gold} mt={12}>
          <Caps>{t('scenarios.outcome')}</Caps>
          <T s={15} b mt={4}>{formatHeadingLabel(report.outcome)}</T>
          {report.intelRevealed ? <T s={13} c={K.gold} mt={4}>{report.intelRevealed}</T> : null}
        </Card>
      ) : (
        <Card mt={12}>
          <T s={13} c={K.sub}>{t('scenarios.situational_developments_will_continue_into_stage')}</T>
        </Card>
      )}

      <Btn testID="scx-back-to-desk" label={t('scenarios.back_to_the_desk')} onPress={onClose} />
    </View>
  );
}

/** World & Intelligence overview panel accessible from More. */
export function WorldIntelPanel({
  g,
  onInvest,
  onBack,
}: {
  g: GameState;
  onInvest: () => void;
  onBack: () => void;
}) {
  const st = E.scx(g);
  const legacy = E.computePresidentialLegacy(g);

  return (
    <>
      <Btn kind="quiet" small label={t('app.back_to_more')} onPress={onBack} />
      <Section title={t('scenarios.world_intelligence')} mt={4} />

      <Card bar={K.brass}>
        <Caps>{t('scenarios.presidential_style_legacy')}</Caps>
        <T s={19} serif b mt={4}>{legacy.primaryTitle}</T>
        <T s={13} c={K.sub} mt={4}>{legacy.summary}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          <Chip label={t('scenarios.style', { p1: formatHeadingLabel(st.personality.styleLabel) })} tone="gold" />
          <Chip label={t('scenarios.resolved', { p1: st.completed.length })} tone="grey" />
          <Chip label={t('scenarios.prevented', { p1: st.prevented.length })} tone="green" />
        </View>
      </Card>

      <Card>
        <Caps>{t('scenarios.secret_intelligence_capability')}</Caps>
        <T s={14} mt={6}>{t('scenarios.level_5_accuracy_bonus', { p1: st.intel.investmentLevel, p2: st.intel.accuracyBonus })}</T>
        <T s={12} c={K.sub} mt={4}>{t('scenarios.false_alerts_caught_active_scenarios_3', { p1: st.intel.falseAlertsCaught, p2: st.active.length })}</T>
        <Btn
          small
          kind="ghost"
          label={st.intel.investmentLevel >= 5 ? t('scenarios.intelligence_at_maximum_level') : t('scenarios.invest_in_intelligence_15b_2_capital')}
          onPress={onInvest}
        />
      </Card>

      <Card>
        <Caps>{t('scenarios.recent_secret_intelligence_briefings')}</Caps>
        {st.intel.briefings.length === 0 ? (
          <T s={13} c={K.sub} mt={6}>{t('scenarios.no_classified_briefings_received_yet_advance')}</T>
        ) : (
          st.intel.briefings.slice(0, 5).map((b) => (
            <View key={b.id} style={{ borderTopWidth: 1, borderColor: K.border, paddingTop: 8, marginTop: 8 }}>
              <T s={11} b c={K.gold}>{t('scenarios.confidence_turn', { p1: b.confidence, p2: b.turn })}</T>
              <T s={14} b mt={2}>{b.headline}</T>
              <T s={13} c={K.sub} mt={2}>{b.detail}</T>
            </View>
          ))
        )}
      </Card>

      <Card>
        <Caps>{t('scenarios.autonomous_world_developments')}</Caps>
        {st.world.developments.length === 0 ? (
          <T s={13} c={K.sub} mt={6}>{t('scenarios.global_powers_are_quiet_for_now')}</T>
        ) : (
          st.world.developments.slice(0, 6).map((w) => (
            <View key={w.id} style={{ borderTopWidth: 1, borderColor: K.border, paddingTop: 8, marginTop: 8 }}>
              <T s={14} b>{w.headline}</T>
              <T s={13} c={K.sub} mt={2}>{w.detail}</T>
            </View>
          ))
        )}
      </Card>
    </>
  );
}
