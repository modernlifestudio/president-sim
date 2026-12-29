import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { t, type UiKey } from '../i18n';
import { useLocale } from '../i18n/react';
import { asyncStorageAdapter } from './storage';
import { createEmailUpdates, isValidEmail, subscribeFallbackUrl } from './emailUpdates';
import { openInAppBrowser } from './native';
import type { AnalyticsEventName, AnalyticsProps } from './growth';
import { K, T, Card, Btn, Section } from './kit';

export const emailUpdates = createEmailUpdates({
  store: asyncStorageAdapter,
  openBrowser: openInAppBrowser,
});

export function useEmailUpdates() {
  const [state, setState] = useState(emailUpdates.get());
  useEffect(() => {
    const off = emailUpdates.listen(() => setState(emailUpdates.get()));
    setState(emailUpdates.get());
    void emailUpdates.load();
    return off;
  }, []);
  return state;
}

type Track = (name: AnalyticsEventName, props?: AnalyticsProps) => void;
type Placement = 'card' | 'settings';

export function EmailUpdatesForm(p: { placement: Placement; track: Track; onDismiss?: () => void }) {
  useLocale();
  const state = useEmailUpdates();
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
      } else if (r === 'browser') {
        p.track('email_signup_submitted', { placement });
        p.track('email_signup_browser_opened', { placement, result: 'opened' });
        setError(false); setMessage('email.finish');
      } else if (r === 'busy') {
        fail('email.busy');
      } else if (r !== 'already_subscribed') {
        p.track('email_signup_submitted', { placement });
        p.track('email_signup_failed', { placement, result: 'browser_failed' });
        fail('email.open_failed');
      }
    } catch {
      fail('email.open_failed');
    } finally {
      locked.current = false; setBusy(false);
    }
  };

  const confirm = async () => {
    const ok = await emailUpdates.confirmFallback();
    if (ok) p.track('email_signup_subscribed', { placement: p.placement, result: 'browser' });
    setEmail(''); setError(false); setMessage(null);
  };

  if (state?.subscribed) {
    return <View testID={id + '-success'} accessibilityLiveRegion="polite">
      <T s={14} c={K.green} b mt={4}>{t('email.subscribed_message')}</T>
      <T s={12} c={K.sub} mt={4}>{t('email.unsubscribe')}</T>
    </View>;
  }

  const pending = !!state?.fallbackPending;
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
      style={{ color: K.text, fontSize: 16, backgroundColor: K.card2, borderWidth: 1, borderColor: K.border, borderRadius: 8, paddingVertical: 11, paddingHorizontal: 12, marginTop: 10, minHeight: 44 }}
    />
    <T s={12} c={K.sub} mt={8}>{t('email.consent')}</T>
    <Pressable accessibilityRole="link" onPress={() => { void openInAppBrowser('https://modernlife.studio/president-sim-privacy-policy/'); }} style={{ minHeight: 32, justifyContent: 'center', alignSelf: 'flex-start' }}>
      <Text style={{ color: K.sub, fontSize: 12, textDecorationLine: 'underline' }}>{t('app.privacy_policy')}</Text>
    </Pressable>
    {message ? <View testID={id + (error ? '-error' : '-message')} accessibilityLiveRegion="polite"><T s={13} c={error ? K.red : K.sub} mt={4}>{t(message)}</T></View> : null}
    {!(pending && isValidEmail(email) && !error) ? <Btn small testID={id + '-subscribe'} label={t(busy ? 'email.opening' : 'email.subscribe')} disabled={busy || !state} onPress={() => { void submit(); }} /> : null}
    {pending ? <>
      {!message ? <T s={12} c={K.sub} mt={6}>{t('email.finish')}</T> : null}
      <Btn small kind="ghost" testID={id + '-confirm'} label={t('email.confirm')} disabled={busy} onPress={() => { void confirm(); }} />
      {isValidEmail(email) && !error ? <Btn small kind="quiet" testID={id + '-reopen'} label={t(busy ? 'email.opening' : 'email.reopen')} disabled={busy} onPress={() => { void submit(); }} /> : null}
      {!isValidEmail(email) && !email.trim() ? <Btn small kind="quiet" testID={id + '-reopen'} label={t('email.reopen')} disabled={busy} onPress={() => { void openInAppBrowser(subscribeFallbackUrl('')).then((ok) => { if (!ok) fail('email.open_failed'); }); }} /> : null}
    </> : null}
    {p.onDismiss ? <Btn small kind="quiet" testID={id + '-dismiss'} label={t('email.not_now')} disabled={busy} onPress={p.onDismiss} /> : null}
    {!state ? <Btn small kind="quiet" label={t('email.reload')} onPress={() => { void emailUpdates.load(); }} /> : null}
  </View>;
}

export function EmailUpdatesCard(p: { track: Track; onDismiss: () => void }) {
  useLocale();
  const state = useEmailUpdates();
  if (!state || state.subscribed) return null;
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
      <View style={{ flex: 1, marginRight: 8 }}><T s={15} b>{t('email.title')}</T>{state?.subscribed ? <T s={12} c={K.sub} mt={1}>{t('email.subscribed')}</T> : null}</View>
      <T s={16} c={K.sub}>{open ? '\u2303' : '\u203a'}</T>
    </Pressable>
    {open ? <View style={{ paddingTop: 6, paddingBottom: 10 }}><EmailUpdatesForm placement="settings" track={p.track} /></View> : null}
  </View>;
}
