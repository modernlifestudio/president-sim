import React, { useEffect, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import * as E from '../../engine';
import { dtg as t } from '../../i18n/delegation';
import { useLocale } from '../../i18n/react';
import { getLocale, INTL_TAG } from '../../i18n';
import { loadContent } from '../../content/loader';
import { localizeEvent } from '../../i18n/content';
import { K, T, Caps, Card, Btn, Pills, Choice } from '../kit';

const CATEGORY_TEXT: Record<E.DelegationCategory, { name: string; sub: string }> = {
  appointments: { name: 'Minor appointments', sub: 'Small staffing questions and minor appointments.' },
  requests: { name: 'Low-stakes requests', sub: 'Invitations, letters, scheduling and simple requests.' },
  ceremonial: { name: 'Ceremonial items', sub: 'Ceremonies, commemorations and public celebrations.' },
  media: { name: 'Routine media requests', sub: 'Interviews and routine responses to the press.' },
  local: { name: 'Minor local matters', sub: 'Small matters from local communities and state officials.' },
};
const STYLE_TEXT: Record<E.DelegationStyle, { name: string; sub: string }> = {
  past: { name: 'Follow my choices', sub: 'Staff follow the pattern of your recent decisions. Until you have made a decision, they act cautiously.' },
  cautious: { name: 'Cautious', sub: 'Staff prefer limited actions that keep costs and risks low.' },
  bold: { name: 'Bold', sub: 'Staff prefer active, public responses with a wider reach.' },
};

export function DelegationScreen({ g, unlocked, onChanged, onClose, onUnlock }: {
  g: E.GameState; unlocked: boolean; onChanged: () => void; onClose: () => void; onUnlock: () => void;
}) {
  useLocale();
  const [, setRev] = useState(0);
  const [all, setAll] = useState(false);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);

  const d = g.delegation ?? E.initialDelegation();
  const disabled = g.gameOver || !!g.dynasty?.pending;
  const change = (c: { categories?: E.DelegationCategory[]; style?: E.DelegationStyle }) => {
    if (E.configureDelegation(g, c)) { onChanged(); setRev((x) => x + 1); }
  };
  const formatter = new Intl.DateTimeFormat(INTL_TAG[getLocale()], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

  return <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
    <Btn small kind="quiet" testID="delegation-close" label={t('Close')} onPress={onClose} />
    <T s={30} serif b mt={12}>{t('Staff delegation')}</T>
    <T s={14} c={K.sub} mt={6}>{t('Major crises, scandals, ongoing storylines and other important decisions always come to you.')}</T>

    {!unlocked ? <Card mt={18}>
      <T s={15}>{t('Included in the Full Game Unlock. Choose which routine items your chief of staff handles automatically.')}</T>
      <Btn testID="delegation-unlock" label={t('View Full Game Unlock')} onPress={onUnlock} />
    </Card> : <View pointerEvents={disabled ? 'none' : 'auto'} style={{ opacity: disabled ? 0.6 : 1 }}>
      <Caps mt={22}>{t('Handle automatically')}</Caps>
      {E.DELEGATION_CATEGORIES.map((id) => {
        const on = d.categories.includes(id);
        return <View key={id} style={{ marginTop: 8 }}>
          <Choice testID={'delegate-' + id} on={on} title={t(CATEGORY_TEXT[id].name)} sub={t(CATEGORY_TEXT[id].sub)}
            onPress={() => change({ categories: on ? d.categories.filter((c) => c !== id) : [...d.categories, id] })} />
        </View>;
      })}
      <Caps mt={22}>{t('Delegation style')}</Caps>
      <Pills opts={E.DELEGATION_STYLES} v={d.style} set={(style) => change({ style })}
        label={(x) => t(STYLE_TEXT[x].name)} testPrefix="delegation-style-" scroll />
      <T s={13} c={K.sub} mt={6}>{t(STYLE_TEXT[d.style].sub)}</T>
      <T s={12} c={K.sub} mt={10}>{t('Choosing a category also hands over matching items already on your desk. Each month may bring additional routine mail in the categories you delegate.')}</T>
    </View>}

    <Caps mt={24}>{t('Daily summaries')}</Caps>
    {!d.days.length ? <T s={14} c={K.sub} mt={6}>{t('Your staff have not handled any items yet.')}</T> : null}
    {(all ? d.days : d.days.slice(0, 3)).map((day) => <Card key={day.date}>
      <T s={16} b>{formatter.format(new Date(day.date + 'T00:00:00Z'))}</T>
      {day.decisions.map((x, i) => {
        const raw = loadContent().events[x.eventId];
        const ev = raw ? localizeEvent(raw) : null;
        const title = ev?.title ?? x.title;
        const choice = ev?.options[x.option]?.label ?? x.choice;
        return <View key={x.eventId + '-' + i} testID={'staff-decision-' + i} style={{ marginTop: 12 }}>
          <Caps>{t(CATEGORY_TEXT[x.category]?.name ?? 'Minor local matters') + ' · ' + t(STYLE_TEXT[x.style]?.name ?? 'Cautious')}</Caps>
          <T s={15} b mt={3}>{E.personalize(g, title)}</T>
          <T s={14} c={K.sub} mt={2}>{E.personalize(g, choice)}</T>
        </View>;
      })}
    </Card>)}
    {d.days.length > 3 ? <Btn small kind="quiet" label={t(all ? 'Show fewer days' : 'Show earlier days')} onPress={() => setAll(!all)} /> : null}
  </ScrollView>;
}
