import React from 'react';
import { Pressable, Text, View } from 'react-native';
import * as E from '../../engine';
import type { GameState } from '../../engine';
import { K, T, Caps, Card, Btn, Chip, Section } from '../kit';
import { Icon } from '../Icon';

function severityTone(sev: E.SeverityLevel): 'red' | 'gold' | 'grey' {
  if (sev === 'Critical' || sev === 'Severe') return 'red';
  if (sev === 'High') return 'gold';
  return 'grey';
}

/** Compact, uncluttered Desk cards for active scenarios awaiting a presidential decision. */
export function ActiveScenariosDesk({ g, onOpen }: { g: GameState; onOpen: (scenarioId: string) => void }) {
  const st = E.scx(g);
  const awaiting = st.active.filter((a) => a.awaitingDecision);
  if (awaiting.length === 0) return null;

  return (
    <>
      {awaiting.map((a) => {
        const def = E.getScenario(a.scenarioId);
        if (!def) return null;
        const stage = E.getActiveStage(def, a);
        const cat = E.SCENARIO_CATEGORY_LABEL[def.category];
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
                <Chip label={cat.toUpperCase()} tone="grey" />
                <Chip label={def.severity.toUpperCase()} tone={severityTone(def.severity)} />
                <Chip label={'STAGE ' + a.stage} tone="gold" />
              </View>
              <T s={19} serif b mt={6}>{def.name}</T>
              <T s={13} c={K.sub} mt={4} lines={2}>{stage.situation}</T>
              <T s={12} b c={K.gold} mt={6}>{'Intel confidence ' + a.intelConfidence + '% · Review options ›'}</T>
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
  const def = E.getScenario(scenarioId);
  if (!active || !def) return null;

  const stage = E.getActiveStage(def, active);
  const cat = E.SCENARIO_CATEGORY_LABEL[def.category];

  return (
    <View style={{ padding: 16 }}>
      <Pressable accessibilityRole="button" onPress={onClose} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 40 }}>
        <Icon name="back" size={18} color={K.gold} />
        <Text maxFontSizeMultiplier={1.35} style={{ color: K.gold, fontSize: 15, marginLeft: 4 }}>Desk</Text>
      </Pressable>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Chip label={cat.toUpperCase()} tone="grey" />
        <Chip label={def.severity.toUpperCase()} tone={severityTone(def.severity)} />
        <Chip label={'STAGE ' + active.stage} tone="gold" />
      </View>

      <T s={26} serif b mt={10}>{def.name}</T>
      <T s={13} c={K.sub} mt={2}>{stage.headline}</T>

      <View style={{ backgroundColor: K.card, borderLeftWidth: 3, borderLeftColor: K.gold, borderRadius: 12, padding: 14, marginTop: 12 }}>
        <Caps c={K.gold}>Situation</Caps>
        <T s={15} serif mt={6}>{stage.situation}</T>
        {active.stage === 1 ? (
          <>
            <Caps c={K.sub} mt={12}>Background</Caps>
            <T s={13} c={K.sub} mt={4}>{def.background}</T>
          </>
        ) : null}
      </View>

      <Card mt={12}>
        <Caps c={K.accent}>{'Intelligence Briefing · ' + active.intelConfidence + '% Confidence'}</Caps>
        <T s={14} mt={6}>{stage.intelBriefing}</T>
        <T s={12} c={K.sub} mt={6}>{'Uncertainty: ' + def.intelUncertainty}</T>
        <T s={12} c={K.gold} mt={4}>{'Recommendation: ' + def.intelRecommendation}</T>
      </Card>

      <Caps mt={18}>Your response</Caps>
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
          <T s={13} c={K.green} mt={4}>{'Benefits: ' + o.benefits}</T>
          <T s={13} c={K.red} mt={2}>{'Risks: ' + o.risks}</T>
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
      <Caps c={K.gold}>{report.resolved ? 'Scenario Resolved' : 'Stage 1 Decision Made'}</Caps>
      <T s={24} serif b mt={6}>{report.scenarioName}</T>
      <T s={15} b c={K.sub} mt={4}>{report.optionLabel}</T>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, marginHorizontal: -4 }}>
        {report.statChanges.slice(0, 6).map((d, i) => (
          <View key={i} style={{ width: '33.33%', padding: 4 }}>
            <View style={{ backgroundColor: K.card, borderRadius: 12, borderWidth: 1, borderColor: d.good ? K.green : K.red, padding: 10, alignItems: 'center' }}>
              <Text maxFontSizeMultiplier={1.35} style={{ color: d.good ? K.green : K.red, fontSize: 20, fontWeight: '800' }}>
                {(d.delta > 0 ? '+' : '') + (Math.abs(d.delta) >= 1 ? Math.round(d.delta) : d.delta.toFixed(1))}
              </Text>
              <Text maxFontSizeMultiplier={1.35} style={{ color: K.sub, fontSize: 11, fontWeight: '700', textAlign: 'center' }} numberOfLines={1}>
                {d.label}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <Card mt={12}>
        <Caps>Public Reaction</Caps>
        <T s={14} mt={4}>{report.publicReaction}</T>
        <Caps mt={12}>International Reaction</Caps>
        <T s={14} mt={4}>{report.internationalReaction}</T>
      </Card>

      {report.resolved && report.outcome ? (
        <Card bar={report.outcome === 'peaceful' || report.outcome === 'victory' ? K.green : K.gold} mt={12}>
          <Caps>Outcome</Caps>
          <T s={15} b mt={4}>{report.outcome.toUpperCase()}</T>
          {report.intelRevealed ? <T s={13} c={K.gold} mt={4}>{report.intelRevealed}</T> : null}
        </Card>
      ) : (
        <Card mt={12}>
          <T s={13} c={K.sub}>Situational developments will continue into Stage 2 over the coming months.</T>
        </Card>
      )}

      <Btn testID="scx-back-to-desk" label="Back to the Desk" onPress={onClose} />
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
      <Btn kind="quiet" small label={'‹ Back to More'} onPress={onBack} />
      <Section title="World & Intelligence" mt={4} />

      <Card bar={K.brass}>
        <Caps>Presidential Style & Legacy</Caps>
        <T s={19} serif b mt={4}>{legacy.primaryTitle}</T>
        <T s={13} c={K.sub} mt={4}>{legacy.summary}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
          <Chip label={'STYLE: ' + st.personality.styleLabel.toUpperCase()} tone="gold" />
          <Chip label={'RESOLVED: ' + st.completed.length} tone="grey" />
          <Chip label={'PREVENTED: ' + st.prevented.length} tone="green" />
        </View>
      </Card>

      <Card>
        <Caps>Secret Intelligence Capability</Caps>
        <T s={14} mt={6}>{'Level ' + st.intel.investmentLevel + ' / 5 · Accuracy bonus +' + st.intel.accuracyBonus + '%'}</T>
        <T s={12} c={K.sub} mt={4}>{'False alerts caught: ' + st.intel.falseAlertsCaught + ' · Active scenarios: ' + st.active.length + ' / 3'}</T>
        <Btn
          small
          kind="ghost"
          label={st.intel.investmentLevel >= 5 ? 'Intelligence at Maximum Level' : 'Invest in Intelligence ($15B / 2 Capital)'}
          onPress={onInvest}
        />
      </Card>

      <Card>
        <Caps>Recent Secret Intelligence Briefings</Caps>
        {st.intel.briefings.length === 0 ? (
          <T s={13} c={K.sub} mt={6}>No classified briefings received yet. Advance months to receive updates.</T>
        ) : (
          st.intel.briefings.slice(0, 5).map((b) => (
            <View key={b.id} style={{ borderTopWidth: 1, borderColor: K.border, paddingTop: 8, marginTop: 8 }}>
              <T s={11} b c={K.gold}>{b.confidence + '% CONFIDENCE · TURN ' + b.turn}</T>
              <T s={14} b mt={2}>{b.headline}</T>
              <T s={13} c={K.sub} mt={2}>{b.detail}</T>
            </View>
          ))
        )}
      </Card>

      <Card>
        <Caps>Autonomous World Developments</Caps>
        {st.world.developments.length === 0 ? (
          <T s={13} c={K.sub} mt={6}>Global powers are quiet for now. Major shifts occur independently each turn.</T>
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
