import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Share, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { GameState } from '../../engine/types';
import { ALL_ENDINGS_ACHIEVEMENT, ENDINGS, canConcludePresidency, endingsFromGame, mergeEndings, type EndingDef, type EndingsCollection } from '../../engine/endings';
import { subscribeEndings, updateEndingsCollection, collectGameEndings } from '../../engine/save';
import { vt as t } from '../../i18n/voters';
import { useLocale } from '../../i18n/react';
import { asyncStorageAdapter as storage } from '../storage';
import { openGameCenterDashboard, syncEndingAchievements } from '../gameCenter';
import { storeLink } from '../growth';
import { K, T, Caps, Card, Btn } from '../kit';

export function useEndingsCollection(g: GameState | null): EndingsCollection {
  const [c, setC] = useState<EndingsCollection>({});
  useEffect(() => {
    const unsub = subscribeEndings(setC);
    void updateEndingsCollection(storage).catch(() => undefined);
    return unsub;
  }, []);
  return g ? mergeEndings(c, endingsFromGame(g, 0)) : c;
}

function Emblem({ symbol, locked }: { symbol: EndingDef['symbol']; locked: boolean }) {
  const main = locked ? (K.mode === 'oval' ? '#080B10' : '#343A43') : K.brass;
  const detail = locked ? main : K.ink;
  return <Svg width={92} height={92} viewBox="0 0 100 100" accessibilityElementsHidden>
    <G>
      {locked ? <>
        <Circle cx={50} cy={32} r={16} fill={main} />
        <Path d="M20 84 C20 58 32 51 50 51 C68 51 80 58 80 84 Z" fill={main} />
      </> : symbol === 'capitol' ? <>
        <Path d="M32 43 Q34 22 48 21 L48 12 L52 12 L52 21 Q66 22 68 43 Z" fill={main} />
        <Path d="M13 51 L50 40 L87 51 Z" fill={detail} />
        {[22, 36, 50, 64, 78].map((x) => <Rect key={x} x={x - 3} y={54} width={6} height={23} fill={main} />)}
        <Rect x={13} y={79} width={74} height={7} fill={detail} />
      </> : symbol === 'ballot' ? <>
        <Path d="M34 12 H66 V55 H34 Z" fill={detail} />
        <Path d="M41 32 L48 39 L60 23" fill="none" stroke={K.paper} strokeWidth={4} />
        <Rect x={18} y={43} width={64} height={43} rx={4} fill={main} />
        <Rect x={32} y={51} width={36} height={5} rx={2} fill={detail} />
      </> : symbol === 'home' ? <>
        <Path d="M12 48 L50 15 L88 48 Z" fill={main} />
        <Rect x={23} y={48} width={54} height={37} fill={detail} />
        <Rect x={43} y={60} width={15} height={25} fill={K.paper} />
      </> : symbol === 'book' ? <>
        <Path d="M12 23 Q33 18 50 29 Q67 18 88 23 V80 Q67 75 50 86 Q33 75 12 80 Z" fill={main} />
        <Path d="M50 29 V86 M22 39 H40 M60 39 H78 M22 52 H40 M60 52 H78" stroke={detail} strokeWidth={3} fill="none" />
      </> : <>
        <Circle cx={50} cy={50} r={36} fill={main} />
        <Circle cx={50} cy={50} r={27} fill="none" stroke={detail} strokeWidth={3} />
        <Path d="M50 30 L56 43 L70 44 L59 53 L63 67 L50 59 L37 67 L41 53 L30 44 L44 43 Z" fill={detail} />
      </>}
    </G>
  </Svg>;
}

export function EndingsScreen({ g, onClose, onShare, onRetire }: {
  g: GameState | null; onClose: () => void; onShare: () => void; onRetire: () => void;
}) {
  useLocale();
  const c = useEndingsCollection(g);
  const [selected, setSelected] = useState<EndingDef['id'] | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const count = ENDINGS.filter((e) => c[e.id]).length;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);

  useEffect(() => {
    void (async () => {
      if (g) await collectGameEndings(storage, g);
      const latest = await updateEndingsCollection(storage);
      await syncEndingAchievements(latest, false);
    })().catch(() => setError(t('Could not load the endings collection.')));
  }, [g]);

  return <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
    <Btn small kind="quiet" testID="endings-close" label={t('Close')} onPress={onClose} />
    <T s={30} serif b mt={12}>{t('Endings Gallery')}</T>
    <T s={14} c={K.sub} mt={4}>{t('{{n}} of {{total}} endings collected', { n: count, total: ENDINGS.length })}</T>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 10 }}>
      {ENDINGS.map((e) => {
        const unlocked = !!c[e.id];
        const current = g?.endings?.reached.find((r) => r.id === e.id);
        return <View key={e.id} style={{ width: '48.5%' }}>
          <Card tint={unlocked ? K.brass : undefined} pad={10}>
            <Pressable testID={'ending-' + e.id} accessibilityRole="button"
              accessibilityLabel={unlocked ? t(e.title) : t('Locked ending')}
              accessibilityState={{ expanded: selected === e.id }}
              onPress={() => setSelected(selected === e.id ? null : e.id)}
              style={{ alignItems: 'center', minHeight: 150 }}>
              <Emblem symbol={e.symbol} locked={!unlocked} />
              <T s={15} serif b center mt={6}>{unlocked ? t(e.title) : t('Locked ending')}</T>
              {current ? <Caps c={K.brass} mt={4}>{t('This game')}</Caps> : null}
            </Pressable>
            {unlocked ? <T s={12} c={K.sub} center mt={4}>{t(e.description)}</T> : null}
            {selected === e.id ? <>
              <T s={12} c={K.sub} center mt={8}>{t(e.hint)}</T>
              {unlocked ? <Btn small kind="ghost" label={t('Share ending')} onPress={() => {
                onShare();
                void Share.share({ message: t('I reached the ending "{{title}}" in President Sim.', { title: t(e.title) }) + '\n' + storeLink() })
                  .catch(() => setError(t('Sharing is not available here.')));
              }} /> : null}
            </> : null}
          </Card>
        </View>;
      })}
    </View>
    <Card mt={18}>
      <T s={16} b>{t(ALL_ENDINGS_ACHIEVEMENT.title)}</T>
      <T s={13} c={K.sub} mt={4}>{t('Collect every ending to earn the Game Center achievement. Tap a locked ending for a hint.')}</T>
      <Btn small kind="ghost" label={t('Game Center achievements')} onPress={() => {
        void (async () => {
          const ok = await openGameCenterDashboard('achievements');
          if (!ok) setError(t('Sign in to Game Center to see your achievements.'));
          else await syncEndingAchievements(await updateEndingsCollection(storage), false);
        })().catch(() => setError(t('Sign in to Game Center to see your achievements.')));
      }} />
    </Card>
    {g && canConcludePresidency(g) ? <Card>
      <T s={15} b>{t('Finish this presidency')}</T>
      <T s={13} c={K.sub} mt={4}>{t('Retire now and collect an ending based on your record. You cannot continue this presidency afterward.')}</T>
      {confirm ? <>
        <Btn kind="danger" testID="confirm-retire" label={t('Retire and collect ending')} onPress={() => { setConfirm(false); onRetire(); }} />
        <Btn kind="ghost" label={t('Cancel')} onPress={() => setConfirm(false)} />
      </> : <Btn small kind="quiet" testID="retire-presidency" label={t('Retire from the presidency')} onPress={() => setConfirm(true)} />}
    </Card> : null}
    {error ? <T s={13} c={K.red} mt={12}>{error}</T> : null}
  </ScrollView>;
}
