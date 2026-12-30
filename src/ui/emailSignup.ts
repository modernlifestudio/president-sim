/** Optional first-party email updates. Sends only after the player taps Subscribe. */
export interface SignupStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type FetchLike = (url: string, init: {
  method: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
}) => Promise<{
  status: number;
  url?: string;
  text(): Promise<string>;
  headers?: { get(name: string): string | null };
}>;

export type SignupResponse =
  | { kind: 'pending' }
  | { kind: 'already_subscribed' }
  | { kind: 'invalid' }
  | { kind: 'rate_limited'; retryAfterSeconds: number | null }
  | { kind: 'error'; reason: string; retryable: boolean };

export type SignupOutcome =
  | { kind: 'pending' }
  | { kind: 'already_subscribed' }
  | { kind: 'invalid' }
  | { kind: 'rate_limited'; retryAfterSeconds: number | null }
  | { kind: 'queued' }
  | { kind: 'busy' }
  | { kind: 'error'; reason: string };

export interface SignupPayload {
  email: string;
  first_name?: string;
  source: string;
  list: string;
  website: '';
}

interface Saved {
  queue?: { email: string; first_name?: string; attempted?: boolean };
  status?: 'pending' | 'already_subscribed';
  notice?: 'retry_failed' | 'invalid';
}

export interface SignupClientDeps {
  store: SignupStore;
  key: string;
  endpoint: string;
  list: string;
  source: string;
  fetchFn?: FetchLike;
  isValid: (email: string) => boolean;
  timeoutMs?: number;
  now?: () => number;
}

export const EMAIL_POST_TIMEOUT_MS = 15000;

export function parseRetryAfter(value: string | null | undefined, now: number = Date.now()): number | null {
  if (!value) return null;
  const v = value.trim();
  if (/^\d+$/.test(v)) return Number(v);
  const date = Date.parse(v);
  if (Number.isFinite(date)) return Math.max(0, Math.ceil((date - now) / 1000));
  return null;
}

export function cleanFirstName(name?: string): string | undefined {
  if (typeof name !== 'string') return undefined;
  const clean = Array.from(name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, 80).join('').trim();
  return clean || undefined;
}

const defaultFetch: FetchLike = (url, init) => globalThis.fetch(url, init);

export async function postSignup(
  payload: SignupPayload,
  endpoint: string,
  fetchFn: FetchLike = defaultFetch,
  timeoutMs: number = EMAIL_POST_TIMEOUT_MS,
  now: () => number = Date.now,
): Promise<SignupResponse> {
  const controller = typeof AbortController === 'function' ? new AbortController() : undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const attempt = (async (): Promise<SignupResponse> => {
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (res.status >= 500) return { kind: 'error', reason: 'http_' + res.status, retryable: true };
      if (res.status === 429) {
        let after: string | null = null;
        try { after = res.headers?.get('Retry-After') ?? null; } catch { /* Use the general message. */ }
        return { kind: 'rate_limited', retryAfterSeconds: parseRetryAfter(after, now()) };
      }
      let body: string;
      try { body = await res.text(); } catch {
        return { kind: 'error', reason: 'network', retryable: true };
      }
      let data: { ok?: boolean; status?: string; error?: string } | null = null;
      try { data = JSON.parse(body); } catch { /* Unexpected response. */ }
      if (res.status === 200 && data && data.ok === true) {
        if (data.status === 'pending') return { kind: 'pending' };
        if (data.status === 'already_subscribed') return { kind: 'already_subscribed' };
      }
      if (res.status === 400 && data && (data.error === 'invalid_email' || data.error === 'email_required')) return { kind: 'invalid' };
      return { kind: 'error', reason: 'http_' + res.status, retryable: false };
    })();
    const timeout = new Promise<SignupResponse>((resolve) => {
      timer = setTimeout(() => {
        resolve({ kind: 'error', reason: 'timeout', retryable: true });
        controller?.abort();
      }, timeoutMs);
    });
    return await Promise.race([attempt, timeout]);
  } catch {
    return { kind: 'error', reason: 'network', retryable: true };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function parseSaved(raw: string | null, isValid: (email: string) => boolean): Saved {
  if (!raw) return {};
  try {
    const p = JSON.parse(raw) as Saved | null;
    if (!p || typeof p !== 'object') return {};
    const next: Saved = {};
    if (p.status === 'pending' || p.status === 'already_subscribed') next.status = p.status;
    if (p.notice === 'retry_failed' || p.notice === 'invalid') next.notice = p.notice;
    if (!next.status && p.queue && typeof p.queue.email === 'string' && isValid(p.queue.email)) {
      const first = cleanFirstName(p.queue.first_name);
      next.queue = { email: p.queue.email.trim(), ...(first ? { first_name: first } : {}), ...(p.queue.attempted === true ? { attempted: true } : {}) };
    }
    return next;
  } catch { return {}; }
}

export function createSignupClient(deps: SignupClientDeps) {
  let saved: Saved | null = null;
  let loading: Promise<Saved> | null = null;
  let busy = false;
  let launch: Promise<SignupOutcome | null> | null = null;
  let blockedUntil = 0;
  const now = deps.now ?? Date.now;
  const listeners = new Set<() => void>();

  const load = (): Promise<Saved> => {
    if (saved) return Promise.resolve(saved);
    if (!loading) {
      loading = (async () => {
        try {
          const raw = await deps.store.getItem(deps.key);
          saved = parseSaved(raw, deps.isValid);
          for (const l of listeners) l();
          return saved;
        } finally { loading = null; }
      })();
    }
    return loading;
  };

  const save = async (next: Saved): Promise<boolean> => {
    saved = next;
    let ok = true;
    try { await deps.store.setItem(deps.key, JSON.stringify(next)); } catch { ok = false; }
    for (const l of listeners) l();
    return ok;
  };

  const finish = async (r: SignupResponse, request: { email: string; first_name?: string }, automatic: boolean): Promise<SignupOutcome> => {
    if (r.kind === 'pending' || r.kind === 'already_subscribed') {
      await save({ status: r.kind });
      return { kind: r.kind };
    }
    if (r.kind === 'rate_limited') {
      blockedUntil = r.retryAfterSeconds ? now() + r.retryAfterSeconds * 1000 : 0;
    }
    if (!automatic && r.kind === 'error' && r.retryable) {
      const ok = await save({ queue: request });
      return ok ? { kind: 'queued' } : { kind: 'error', reason: r.reason };
    }
    if (automatic) {
      await save({ notice: r.kind === 'invalid' ? 'invalid' : 'retry_failed' });
    } else {
      // Keep an earlier consented sign-up only if this attempt was refused for a temporary reason.
      const previous = saved?.queue;
      if (r.kind === 'rate_limited' && previous && !previous.attempted) await save({ queue: previous });
      else await save({});
    }
    if (r.kind === 'error') return { kind: 'error', reason: r.reason };
    return r;
  };

  const send = (request: { email: string; first_name?: string }, fetchFn?: FetchLike, timeoutMs?: number) => postSignup({
    email: request.email,
    ...(request.first_name ? { first_name: request.first_name } : {}),
    source: deps.source,
    list: deps.list,
    website: '',
  }, deps.endpoint, fetchFn ?? deps.fetchFn ?? defaultFetch, timeoutMs ?? deps.timeoutMs ?? EMAIL_POST_TIMEOUT_MS, now);

  /** Called on every launch. Retries a stored sign-up at most once. */
  const retryOnLaunch = (): Promise<SignupOutcome | null> => {
    if (launch) return launch;
    launch = (async () => {
      let cur: Saved;
      try { cur = await load(); } catch { return null; }
      if (!cur.queue || cur.status) {
        return cur.status ? { kind: cur.status } : null;
      }
      if (busy) return null;
      busy = true;
      try {
        const q = cur.queue;
        // Consume the retry before sending so a crash cannot cause repeated attempts.
        const marked = await save({ queue: { ...q, attempted: true } });
        if (q.attempted || !marked) {
          await save({ notice: 'retry_failed' });
          return { kind: 'error', reason: 'retry_failed' };
        }
        return await finish(await send(q), q, true);
      } finally {
        busy = false;
        for (const l of listeners) l();
      }
    })();
    return launch;
  };

  const submit = async (input: string, firstName?: string, fetchFn?: FetchLike, timeoutMs?: number): Promise<SignupOutcome> => {
    if (busy) return { kind: 'busy' };
    if (!deps.isValid(input)) return { kind: 'invalid' };
    busy = true;
    try {
      const cur = await load();
      if (cur.status === 'already_subscribed') return { kind: 'already_subscribed' };
      if (cur.status === 'pending') return { kind: 'pending' };
      if (blockedUntil > now()) return { kind: 'rate_limited', retryAfterSeconds: Math.ceil((blockedUntil - now()) / 1000) };
      const first = cleanFirstName(firstName);
      const request = { email: input.trim(), ...(first ? { first_name: first } : {}) };
      return await finish(await send(request, fetchFn, timeoutMs), request, false);
    } catch {
      return { kind: 'error', reason: 'unexpected' };
    } finally {
      busy = false;
      for (const l of listeners) l();
    }
  };

  const cancel = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    try { const cur = await load(); if (!cur.status) await save({}); } catch { /* Nothing else to clear. */ }
    finally { busy = false; for (const l of listeners) l(); }
  };

  return {
    load, submit, retryOnLaunch, cancel,
    get: () => saved,
    isBusy: () => busy,
    listen: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}
export type SignupClient = ReturnType<typeof createSignupClient>;
