import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseRetryAfter, type FetchLike } from '../src/ui/emailSignup';
import { createEmailUpdates } from '../src/ui/emailUpdates';

const ENDPOINT = 'https://presidentsim.com/api/subscribe.php';
const LIST = 'presidentsim';
const SOURCE = 'president-sim-ios';

afterEach(() => { vi.unstubAllGlobals(); });

const reply = (status: number, data: unknown, retryAfter?: string) => ({
  status,
  text: async () => JSON.stringify(data),
  headers: { get: (name: string) => name.toLowerCase() === 'retry-after' ? retryAfter ?? null : null },
});
const pending = () => reply(200, { ok: true, status: 'pending' });

function memory() {
  const data = new Map<string, string>();
  let failWrites = false;
  return {
    data,
    setFailWrites: (v: boolean) => { failWrites = v; },
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => { if (failWrites) throw new Error('storage unavailable'); data.set(k, v); },
  };
}
type Memory = ReturnType<typeof memory>;

function launch(store: Memory, fetchFn: FetchLike, timeoutMs = 15000) {
  const e = createEmailUpdates({ store, fetchFn, timeoutMs });
  return {
    submit: (email: string, first?: string) => e.subscribe(email, first),
    retry: () => e.retryOnLaunch(),
    cancel: () => e.cancelQueued(),
    subscribed: () => !!e.get()?.subscribed,
    notice: () => e.signupState()?.notice,
    retryAfter: () => e.retryAfterSeconds(),
  };
}

function harness() {
  const store = memory();
  const fetchFn = vi.fn<FetchLike>(async () => pending());
  return { store, fetchFn, app: launch(store, fetchFn) };
}
const savedText = (store: Memory) => [...store.data.values()].join('\n');

describe('First-party email sign-ups', () => {
  it('posts JSON to its own website without credentials', async () => {
    const h = harness();
    expect(await h.app.submit('  player+news@example.com  ')).toBe('pending');
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = h.fetchFn.mock.calls[0];
    expect(url).toBe(ENDPOINT);
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(Object.keys(init.headers).map((k) => k.toLowerCase()).sort()).toEqual(['accept', 'content-type']);
    expect(JSON.parse(init.body)).toEqual({ email: 'player+news@example.com', source: SOURCE, list: LIST, website: '' });
    expect(h.app.subscribed()).toBe(true);
    expect(savedText(h.store)).not.toContain('player+news@example.com');
  });

  it('sends an optional first name limited to 80 characters', async () => {
    const h = harness();
    await h.app.submit('a@example.com', '  ' + 'N'.repeat(90) + '  ');
    const body = JSON.parse(h.fetchFn.mock.calls[0][1].body);
    expect(body.first_name).toBe('N'.repeat(80));
    expect(body.website).toBe('');
  });

  it('reports an address that is already subscribed', async () => {
    const h = harness();
    h.fetchFn.mockResolvedValue(reply(200, { ok: true, status: 'already_subscribed' }));
    expect(await h.app.submit('a@example.com')).toBe('already_subscribed');
    expect(h.app.subscribed()).toBe(true);
  });

  it('rejects invalid addresses locally and shows a server validation error', async () => {
    const h = harness();
    expect(await h.app.submit('not-an-email')).toBe('invalid');
    expect(h.fetchFn).not.toHaveBeenCalled();
    h.fetchFn.mockResolvedValue(reply(400, { ok: false, error: 'invalid_email' }));
    expect(await h.app.submit('a@example.com')).toBe('invalid');
    expect(h.app.subscribed()).toBe(false);
    expect(savedText(h.store)).not.toContain('a@example.com');
  });

  it('respects Retry-After after a rate limit', async () => {
    const h = harness();
    h.fetchFn.mockResolvedValue(reply(429, { ok: false, error: 'rate_limited' }, '3600'));
    expect(await h.app.submit('a@example.com')).toBe('rate_limited');
    expect(h.app.retryAfter()).toBe(3600);
    expect(await h.app.submit('a@example.com')).toBe('rate_limited');
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
    expect(savedText(h.store)).not.toContain('a@example.com');
    const now = Date.UTC(2026, 11, 30, 9);
    expect(parseRetryAfter(new Date(now + 120000).toUTCString(), now)).toBe(120);
    expect(parseRetryAfter(null, now)).toBeNull();
  });

  it.each([500, 502, 503])('stores a sign-up after HTTP %i and retries once on the next launch', async (status) => {
    const h = harness();
    h.fetchFn.mockResolvedValueOnce(reply(status, { ok: false }));
    expect(await h.app.submit('a@example.com')).toBe('queued');
    expect(h.app.subscribed()).toBe(false);
    expect(savedText(h.store)).toContain('a@example.com');
    expect(h.fetchFn).toHaveBeenCalledTimes(1);

    const next = launch(h.store, h.fetchFn);
    await Promise.all([next.retry(), next.retry()]);
    expect(h.fetchFn).toHaveBeenCalledTimes(2);
    expect(JSON.parse(h.fetchFn.mock.calls[1][1].body)).toEqual({ email: 'a@example.com', source: SOURCE, list: LIST, website: '' });
    expect(next.subscribed()).toBe(true);
    expect(savedText(h.store)).not.toContain('a@example.com');
  });

  it('retries a network failure only once and then removes the saved address', async () => {
    const h = harness();
    h.fetchFn.mockRejectedValue(new Error('offline'));
    expect(await h.app.submit('a@example.com')).toBe('queued');
    const second = launch(h.store, h.fetchFn);
    await second.retry();
    await second.retry();
    expect(h.fetchFn).toHaveBeenCalledTimes(2);
    expect(second.subscribed()).toBe(false);
    expect(second.notice()).toBe('retry_failed');
    expect(savedText(h.store)).not.toContain('a@example.com');
    await launch(h.store, h.fetchFn).retry();
    expect(h.fetchFn).toHaveBeenCalledTimes(2);
  });

  it('queues timed-out requests', async () => {
    const h = harness();
    const hanging = launch(h.store, async () => new Promise(() => undefined), 5);
    expect(await hanging.submit('a@example.com')).toBe('queued');
    expect(savedText(h.store)).toContain('a@example.com');
  });

  it('lets the player cancel a saved sign-up', async () => {
    const h = harness();
    h.fetchFn.mockRejectedValueOnce(new Error('offline'));
    await h.app.submit('a@example.com');
    await h.app.cancel();
    await launch(h.store, h.fetchFn).retry();
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
    expect(savedText(h.store)).not.toContain('a@example.com');
  });

  it('does not claim to have saved a sign-up when storage fails', async () => {
    const h = harness();
    h.store.setFailWrites(true);
    h.fetchFn.mockRejectedValueOnce(new Error('offline'));
    expect(await h.app.submit('a@example.com')).toBe('error');
  });

  it('does not treat an unexpected response as success or retry permanent errors', async () => {
    const h = harness();
    h.fetchFn.mockResolvedValueOnce({ status: 200, text: async () => '<html>Not a sign-up response</html>', headers: { get: () => null } });
    expect(await h.app.submit('a@example.com')).toBe('error');
    h.fetchFn.mockResolvedValueOnce(reply(400, { ok: false, error: 'invalid_list' }));
    expect(await h.app.submit('a@example.com')).toBe('error');
    expect(h.app.subscribed()).toBe(false);
    await launch(h.store, h.fetchFn).retry();
    expect(h.fetchFn).toHaveBeenCalledTimes(2);
  });

  it('prevents duplicate requests while a sign-up is being sent', async () => {
    const h = harness();
    const results = await Promise.all([h.app.submit('a@example.com'), h.app.submit('a@example.com')]);
    expect(results).toEqual(['pending', 'busy']);
    expect(h.fetchFn).toHaveBeenCalledTimes(1);
  });

  it('does nothing on launch when no sign-up is saved', async () => {
    const h = harness();
    await h.app.retry();
    expect(h.fetchFn).not.toHaveBeenCalled();
  });

  it('shows confirmation and privacy messages and retries at launch', () => {
    const ui = readFileSync('src/ui/EmailUpdates.tsx', 'utf8');
    const copy = readFileSync('src/i18n/locales/en/ui.json', 'utf8');
    expect(copy).toContain('Check your email to confirm');
    expect(copy).toMatch(/You['’]re already subscribed/);
    expect(copy).toContain("We'll only email you about President Sim. Unsubscribe anytime.");
    expect(readFileSync('App.tsx', 'utf8')).toContain('emailUpdates.retryOnLaunch()');

    const privacy = 'https://presidentsim.com/privacy/';
    expect(readFileSync('App.tsx', 'utf8')).toContain("const PRIVACY_URL = '" + privacy + "'");
    expect(ui).toContain('PRESIDENT_SIM_PRIVACY_URL');
    expect(readFileSync('src/ui/emailConfig.ts', 'utf8')).toContain(privacy);
  });

  it('contains no third-party newsletter links', () => {
    const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);
    const forbidden = [['sub', 'stack'].join(''), ['/go/', 'newsletter'].join(''), ['/api/v1/', 'free'].join('')];
    const found: string[] = [];
    for (const f of files) {
      if (f === 'node_modules' || !/\.(tsx?|jsx?|json|md|html|ya?ml|py|sh)$/.test(f) || f === 'package-lock.json') continue;
      let text = '';
      try { text = readFileSync(f, 'utf8').toLowerCase(); } catch { continue; }
      if (forbidden.some((word) => text.includes(word))) found.push(f);
    }
    expect(found).toEqual([]);
  });
});
