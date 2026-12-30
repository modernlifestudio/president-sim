/** Optional President Sim email updates. The email address is stored on this device only while waiting for one retry. */
import { PRESIDENT_SIM_SUBSCRIBE_URL, PRESIDENT_SIM_EMAIL_LIST, PRESIDENT_SIM_EMAIL_SOURCE } from './emailConfig';
import { createSignupClient, type FetchLike, type SignupOutcome } from './emailSignup';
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

export function shouldOfferEmail(g: GrowthState | null, e: EmailState | null, now: number): boolean {
  if (!g || !e || e.subscribed) return false;
  if (g.sessions < EMAIL_MIN_SESSION) return false;
  return now >= e.snoozeUntil;
}

export const EMAIL_SIGNUP_KEY = 'potus-email-signup-v2';

export interface EmailDeps {
  store: KeyValueStore;
  fetchFn?: FetchLike;
  timeoutMs?: number;
}
export type SubscribeResult = SignupOutcome['kind'];

export function createEmailUpdates(deps: EmailDeps) {
  let state: EmailState | null = null;
  let loading: Promise<EmailState | null> | null = null;
  let busy = false;
  let writes: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  const emit = () => { for (const l of listeners) l(); };
  const client = createSignupClient({
    store: deps.store, key: EMAIL_SIGNUP_KEY, endpoint: PRESIDENT_SIM_SUBSCRIBE_URL,
    list: PRESIDENT_SIM_EMAIL_LIST, source: PRESIDENT_SIM_EMAIL_SOURCE, isValid: isValidEmail,
    fetchFn: deps.fetchFn, timeoutMs: deps.timeoutMs,
  });
  client.listen(emit);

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
                fallbackPending: false,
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

  let completedInSession = false;
  const apply = async (r: SignupOutcome | null): Promise<void> => {
    if (r && (r.kind === 'pending' || r.kind === 'already_subscribed')) {
      const latest = state ?? await load() ?? defaultEmailState();
      if (!latest.subscribed) completedInSession = true;
      if (!latest.subscribed) await persist({ ...latest, subscribed: true, snoozeUntil: 0, fallbackPending: false });
    }
  };

  let retryAfterSeconds: number | null = null;
  /** Sends the player's address only after they tap Subscribe. */
  const subscribe = async (input: string, firstName?: string): Promise<SubscribeResult> => {
    if (busy) return 'busy';
    busy = true;
    try {
      const cur = state ?? await load();
      if (cur?.subscribed) return 'already_subscribed';
      const email = input.trim();
      if (!isValidEmail(email)) return 'invalid';
      const r = await client.submit(email, firstName);
      retryAfterSeconds = r.kind === 'rate_limited' ? r.retryAfterSeconds : null;
      await apply(r);
      return r.kind;
    } finally {
      busy = false;
    }
  };

  let launchRetry: Promise<void> | null = null;
  const retryOnLaunch = (): Promise<void> => {
    if (!launchRetry) {
      launchRetry = (async () => {
        busy = true;
        try {
          const cur = state ?? await load();
          await client.load();
          if (cur?.subscribed) { await client.cancel(); return; }
          await apply(await client.retryOnLaunch());
        } catch { /* Email updates must never prevent the app from starting. */ }
        finally { busy = false; emit(); }
      })();
    }
    return launchRetry;
  };

  return {
    load, dismiss, subscribe, retryOnLaunch,
    cancelQueued: client.cancel,
    showCompletion: () => completedInSession,
    closeCompletion: async () => { completedInSession = false; emit(); },
    signupState: client.get,
    retryAfterSeconds: () => retryAfterSeconds,
    get: () => state,
    isBusy: () => busy,
    listen: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}
export type EmailUpdates = ReturnType<typeof createEmailUpdates>;
