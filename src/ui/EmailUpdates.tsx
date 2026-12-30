import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { t, type UiKey } from '../i18n';
import { useLocale } from '../i18n/react';
import { asyncStorageAdapter } from './storage';
import { createEmailUpdates } from './emailUpdates';
import { PRESIDENT_SIM_PRIVACY_URL } from './emailConfig';
import { openInAppBrowser } from './native';
import type { AnalyticsEventName, AnalyticsProps } from './growth';
import { K, T, Card, Btn, Section } from './kit';

export const emailUpdates = createEmailUpdates({ store: asyncStorageAdapter });

export function useEmailUpdates() {
  const [, setRevision] = useState(0);
  useEffect(() => {
    const off = emailUpdates.listen(() => setRevision((n) => n + 1));
    setRevision((n) => n + 1);
    void emailUpdates.load();
    return off;
  }, []);
  return emailUpdates.get();
}

type Track = (name: AnalyticsEventName, props?: AnalyticsProps) => void;
type Placement = 'card' | 'settings';

export function EmailUpdatesForm(p: { placement: Placement; track: Track; onDismiss?: () => void }) {
  useLocale();
  const state = useEmailUpdates();
  const signup = emailUpdates.signupState();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<UiKey | null>(null);
  const [error, setError] = useState(false);
  const locked = useRef(false);
  const id = p.placement === 'card' ? 'email-card' : 'email-settings';

  const fail = (key: UiKey) => { setError(true); setMessage(key); };
  const submit = async () => {
    if (locked.current || state?.subscribed) return;
    locked.current = true;
    setBusy(true); setMessage(null); setError(false);
    Keyboard.dismiss();
    const placement = p.placement;
    try {
      const r = await emailUpdates.subscribe(email);
      if (r === 'invalid') {
        p.track('email_signup_failed', { placement, result: 'invalid_email' });
        fail('email.invalid');
      } else if (r === 'pending' || r === 'already_subscribed') {
        p.track('email_signup_submitted', { placement });
        p.track('email_signup_subscribed', { placement, result: r });
        setEmail('');
      } else if (r === 'busy') {
        fail('email.busy');
      } else {
        p.track('email_signup_submitted', { placement });
        p.track('email_signup_failed', { placement, result: r === 'rate_limited' ? 'rate_limited' : 'request_failed' });
        if (r === 'rate_limited') fail('email.rate_limited');
        else if (r === 'queued') fail('email.queued');
        else fail('email.open_failed');
      }
    } catch {
      fail('email.open_failed');
    } finally {
      locked.current = false; setBusy(false);
    }
  };

  if (state?.subscribed) {
    const key: UiKey = signup?.status === 'pending' ? 'email.finish'
      : signup?.status === 'already_subscribed' ? 'email.already' : 'email.subscribed_message';
    return <View testID={id + '-success'} accessibilityLiveRegion="polite">
      <T s={14} c={K.green} b mt={4}>{t(key)}</T>
      <T s={12} c={K.sub} mt={4}>{t('email.unsubscribe')}</T>
      {p.onDismiss ? <Btn small kind="quiet" testID={id + '-dismiss'} label={t('email.close')} onPress={p.onDismiss} /> : null}
    </View>;
  }

  const queued = !!signup?.queue;
  const storedMessage: UiKey | null = queued ? 'email.queued'
    : signup?.notice === 'invalid' ? 'email.invalid'
    : signup?.notice === 'retry_failed' ? 'email.retry_failed' : null;
  const shown = message ?? storedMessage;
  const seconds = emailUpdates.retryAfterSeconds();
  let text = shown ? t(shown) : '';
  if (shown === 'email.rate_limited' && seconds) {
    text = t('email.rate_limited_minutes', { minutes: Math.max(1, Math.ceil(seconds / 60)) });
  }
  const invalid = shown === 'email.invalid';

  return <View>
    <T s={15} mt={4}>{t('email.intro')}</T>
    <TextInput
      testID={id + '-input'}
      accessibilityLabel={t('email.address')}
      value={email}
      onChangeText={(v) => { setEmail(v); if (error) { setError(false); setMessage(null); } }}
      placeholder={t('email.address')}
      placeholderTextColor={K.faint}
      keyboardType="email-address"
      textContentType="emailAddress"
      autoComplete="email"
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="send"
      onSubmitEditing={() => { void submit(); }}
      editable={!busy}
      maxLength={254}
      style={{ color: K.text, fontSize: 16, backgroundColor: K.card2, borderWidth: 1, borderColor: invalid ? K.red : K.border, borderRadius: 8, paddingVertical: 11, paddingHorizontal: 12, marginTop: 10, minHeight: 44 }}
    />
    {invalid ? <View testID={id + '-error'} accessibilityLiveRegion="polite"><T s={13} c={K.red} mt={4}>{text}</T></View> : null}
    <T s={12} c={K.sub} mt={8}>{t('email.consent')}</T>
    <Pressable accessibilityRole="link" onPress={() => { void openInAppBrowser(PRESIDENT_SIM_PRIVACY_URL); }} style={{ minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={{ color: K.sub, fontSize: 12, textDecorationLine: 'underline' }}>{t('app.privacy_policy')}</Text>
    </Pressable>
    {shown && !invalid ? <View testID={id + '-error'} accessibilityLiveRegion="polite"><T s={13} c={K.red} mt={4}>{text}</T></View> : null}
    <Btn small testID={id + '-subscribe'} label={t(busy ? 'email.opening' : 'email.subscribe')} disabled={busy || !state} onPress={() => { void submit(); }} />
    {queued ? <Btn small kind="quiet" testID={id + '-cancel'} label={t('email.cancel')} disabled={busy} onPress={() => { void emailUpdates.cancelQueued(); setMessage(null); setError(false); }} /> : null}
    {p.onDismiss ? <Btn small kind="quiet" testID={id + '-dismiss'} label={t('email.not_now')} disabled={busy} onPress={p.onDismiss} /> : null}
    {!state ? <Btn small kind="quiet" label={t('email.reload')} onPress={() => { void emailUpdates.load(); }} /> : null}
  </View>;
}

export function EmailUpdatesCard(p: { track: Track; onDismiss: () => void }) {
  useLocale();
  const state = useEmailUpdates();
  if (!state || (state.subscribed && !emailUpdates.showCompletion())) return null;
  return <View testID="email-updates-card"><Card bar={K.gold}>
    <T s={17} serif b>{t('email.title')}</T>
    <EmailUpdatesForm placement="card" track={p.track} onDismiss={p.onDismiss} />
  </Card></View>;
}

export function EmailUpdatesSettings(p: { track: Track }) {
  useLocale();
  const state = useEmailUpdates();
  const [open, setOpen] = useState(false);
  return <View>
    <Section title={t('email.updates')} />
    <Pressable testID="settings-email-updates" accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => {
      if (!open) p.track('email_signup_shown', { placement: 'settings' });
      setOpen(!open);
    }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, minHeight: 52, borderBottomWidth: 1, borderColor: K.border }}>
      <View style={{ flex: 1, marginRight: 8 }}><T s={15} b>{t('email.title')}</T>{state?.subscribed ? <T s={12} c={K.sub} mt={1}>{t(emailUpdates.signupState()?.status === 'pending' ? 'email.awaiting' : 'email.subscribed')}</T> : null}</View>
      <T s={16} c={K.sub}>{open ? '\u2303' : '\u203a'}</T>
    </Pressable>
    {open ? <View style={{ paddingTop: 6, paddingBottom: 10 }}><EmailUpdatesForm placement="settings" track={p.track} /></View> : null}
  </View>;
}
