// Visual QA v2: headless Chrome at iPhone 390x844 @2x against the Expo web export.
const { chromium } = require(process.env.PW || 'playwright-core');
const OUT = process.argv[2] || 'qa-v2'; const URL = process.argv[3] || 'http://localhost:8766/';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async () => { const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); return p; };
  const p = await mk();
  const shot = async (pg, n) => { await pg.waitForTimeout(450); await pg.screenshot({ path: OUT + '/' + n }); console.log('shot', n); };
  const tid = (pg, id) => pg.getByTestId(id).first();
  const tap = async (pg, id) => { await tid(pg, id).click(); await pg.waitForTimeout(300); };
  const text = async (pg, t) => { await pg.getByText(t, { exact: true }).first().click(); await pg.waitForTimeout(300); };
  const scrollTo = async (pg, t) => { await pg.getByText(t, { exact: true }).first().evaluate((el) => { el.scrollIntoView({ block: 'start' }); let n = el; while (n && n !== document.body) { if (n.scrollHeight > n.clientHeight + 4 && getComputedStyle(n).overflowY !== 'visible') { n.scrollBy(0, -16); break; } n = n.parentElement; } }); await pg.waitForTimeout(300); };
  await p.goto(URL); await p.waitForTimeout(2500); await shot(p, '01-title.png');
  await tap(p, 'take-oath'); await tid(p, 'first-name').fill('Jordan'); await tid(p, 'last-name').fill('Kensington'); await text(p, 'Mr. President'); await shot(p, '02-setup.png');
  await tap(p, 'home-state'); await p.getByLabel('Georgia', { exact: true }).first().click(); await scrollTo(p, 'Background'); await text(p, 'U.S. Senator'); await shot(p, '02b-setup-background.png');
  await scrollTo(p, 'Vice President'); await shot(p, '02c-setup-vp-seal.png');
  await tap(p, 'start'); await p.waitForTimeout(600); await shot(p, '03-desk.png');
  await tap(p, 'ev-pv-day-one'); await shot(p, '03b-decision-card.png');
  await tap(p, 'opt-1'); await shot(p, '04-decision-result.png');
  await tap(p, 'back-to-desk'); await p.waitForTimeout(2600); await tap(p, 'tab-gov'); await shot(p, '05-cabinet.png');
  await tap(p, 'seg-Congress'); await shot(p, '05b-congress.png'); await tap(p, 'seg-Budget'); await shot(p, '05c-budget.png');
  await tap(p, 'tab-america'); await p.waitForTimeout(500); const ga = p.locator('svg text').filter({ hasText: /^GA/ }); if (await ga.count()) await ga.first().click(); await p.waitForTimeout(300); await shot(p, '06-america-map.png'); await p.getByText(/^Georgia/).first().evaluate((el) => el.scrollIntoView({ block: 'center' })); await shot(p, '06b-state-detail.png');
  await tap(p, 'tab-press'); await shot(p, '07-press-legacy.png'); await tap(p, 'briefing'); await shot(p, '07b-press-briefing.png'); await tap(p, 'ans-facts'); await shot(p, '07c-briefing-answer.png'); await tap(p, 'ans-joke'); await tap(p, 'ans-deflect'); await text(p, 'Leave the podium');
  for (let i = 0; i < 26; i++) { if (await p.getByText(/^Election Night/).count()) break; if (await p.getByText('Unlock the Full Game', { exact: true }).count()) break; await tap(p, 'next-month'); }
  await p.waitForTimeout(800); await shot(p, '08a-midterm-live.png'); const sk = p.getByText('Skip to results', { exact: true }); if (await sk.count()) await sk.first().click(); await p.waitForTimeout(600); await shot(p, '08b-midterm-result.png');
  const back = p.getByText('Back to the Oval Office', { exact: true }); if (await back.count()) await back.first().click();
  await tap(p, 'tab-more'); await shot(p, '09-more.png'); await tap(p, 'unlock'); await shot(p, '10-paywall.png');
  // Full Game run to the Year 4 re-election night
  const q = await mk(); await q.goto(URL); await q.evaluate(() => localStorage.setItem('potus-entitlements', JSON.stringify({ fullUnlock: true, source: 'promo' }))); await q.reload(); await q.waitForTimeout(2500);
  await tap(q, 'take-oath'); await tid(q, 'last-name').fill('Kensington'); await tap(q, 'start');
  for (let i = 0; i < 50; i++) { if (await q.getByText(/^Election Night · 2032/).count()) break; if (await q.getByText('Back to the Oval Office', { exact: true }).count()) await text(q, 'Back to the Oval Office'); if (await q.getByText('Skip to results', { exact: true }).count()) { await text(q, 'Skip to results'); await q.waitForTimeout(400); await text(q, 'Back to the Oval Office'); } if (await q.getByText(/^Election Night · 2032/).count()) break; await tap(q, 'next-month'); }
  await q.waitForTimeout(4200); await shot(q, '11a-election-night-live.png'); const sk2 = q.getByText('Skip to the result', { exact: true }); if (await sk2.count()) await sk2.first().click(); await q.waitForTimeout(600); await shot(q, '11b-election-night-result.png');
  console.log('errors', JSON.stringify(errs.slice(0, 10))); await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
