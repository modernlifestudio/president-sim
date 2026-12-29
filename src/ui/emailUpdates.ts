/** Optional President Sim email updates. Only subscription and dismissal flags are stored on this device. */
import { PRESIDENT_SIM_SUBSCRIBE_BASE_URL } from './emailConfig';
import { DAY_MS, type GrowthState, type KeyValueStore } from './growth';

export const EMAIL_UPDATES_KEY = 'potus-email-updates-v1';
export const EMAIL_MIN_SESSION = 3;
export const EMAIL_SNOOZE_MS = 30 * DAY_MS;

export interface EmailState {
  subscribed: boolean;
  snoozeUntil: number;
  /** The in-app subscription page was opened; completion is confirmed by the player. */
  fallbackPending: boolean;
}
export const defaultEmailState = (): EmailState => ({ subscribed: false, snoozeUntil: 0, fallbackPending: false });

export function isValidEmail(input: string): boolean {
  const email = input.trim();
  if (!email || email.length > 254) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_{}|~-]+$/.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2) return false;
  if (!labels.every((l) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(l))) return false;
  return /^[A-Za-z]{2,63}$/.test(labels[labels.length - 1]);
}

function baseUrl(): string {
  let base: string = PRESIDENT_SIM_SUBSCRIBE_BASE_URL;
  while (base.endsWith('/')) base = base.slice(0, -1);
  return base;
}
export function subscribeFallbackUrl(email: string): string { return baseUrl() + '/subscribe?email=' + encodeURIComponent(email.trim()); }

export function shouldOfferEmail(g: GrowthState | null, e: EmailState | null, now: number): boolean {
  if (!g || !e || e.subscribed) return false;
  if (g.sessions < EMAIL_MIN_SESSION) return false;
  return now >= e.snoozeUntil;
}

export interface EmailDeps {
  store: KeyValueStore;
  openBrowser: (url: string) => Promise<boolean>;
}
export type SubscribeResult = 'invalid' | 'already_subscribed' | 'browser' | 'error' | 'busy';

export function createEmailUpdates(deps: EmailDeps) {
  let state: EmailState | null = null;
  let loading: Promise<EmailState | null> | null = null;
  let busy = false;
  let writes: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  const emit = () => { for (const l of listeners) l(); };

  const persist = (next: EmailState): Promise<boolean> => {
    state = next;
    emit();
    const raw = JSON.stringify(next);
    const p = writes.then(() => deps.store.setItem(EMAIL_UPDATES_KEY, raw));
    writes = p.catch(() => undefined);
    return p.then(() => true, () => false);
  };

  const load = (): Promise<EmailState | null> => {
    if (state) return Promise.resolve(state);
    if (!loading) {
      loading = (async () => {
        try {
          const raw = await deps.store.getItem(EMAIL_UPDATES_KEY);
          let next = defaultEmailState();
          if (raw) {
            try {
              const p = JSON.parse(raw) as Partial<EmailState>;
              next = {
                subscribed: p.subscribed === true,
                snoozeUntil: typeof p.snoozeUntil === 'number' && Number.isFinite(p.snoozeUntil) ? p.snoozeUntil : 0,
                fallbackPending: p.fallbackPending === true,
              };
            } catch { /* Treat unreadable data as a fresh preference. */ }
          }
          if (!state) state = next;
          emit();
          return state;
        } catch {
          return null;
        } finally {
          loading = null;
        }
      })();
    }
    return loading;
  };

  const dismiss = async (now: number = Date.now()): Promise<void> => {
    const cur = state ?? await load();
    if (!cur || cur.subscribed) return;
    await persist({ ...cur, snoozeUntil: now + EMAIL_SNOOZE_MS });
  };

  /** Opens the subscription page only after the player taps Subscribe. The player confirms completion. */
  const subscribe = async (input: string): Promise<SubscribeResult> => {
    if (busy) return 'busy';
    busy = true;
    try {
      const cur = state ?? await load();
      if (cur?.subscribed) return 'already_subscribed';
      const email = input.trim();
      if (!isValidEmail(email)) return 'invalid';
      let opened = false;
      try { opened = await deps.openBrowser(subscribeFallbackUrl(email)); } catch { opened = false; }
      if (opened) {
        const latest = (state as EmailState | null) ?? defaultEmailState();
        await persist({ ...latest, fallbackPending: true });
        return 'browser';
      }
      return 'error';
    } finally {
      busy = false;
    }
  };

  const confirmFallback = async (): Promise<boolean> => {
    const cur = state ?? await load();
    if (cur?.fallbackPending && !cur.subscribed) {
      await persist({ subscribed: true, snoozeUntil: 0, fallbackPending: false });
      return true;
    }
    return false;
  };

  return {
    load, dismiss, subscribe, confirmFallback,
    get: () => state,
    isBusy: () => busy,
    listen: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}
export type EmailUpdates = ReturnType<typeof createEmailUpdates>;
