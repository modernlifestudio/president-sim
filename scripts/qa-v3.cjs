// Visual QA v3: headless Chrome at iPhone 390x844 @2x against the Expo web export (Presidential Daily Brief).
const { chromium } = require(process.env.PW || 'playwright-core');
const OUT = process.argv[2] || 'qa-v3'; const URL = process.argv[3] || 'http://localhost:8767/';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/' + n }); console.log('shot', n); };
  const tid = (id) => p.getByTestId(id).first();
  const tap = async (id) => { await tid(id).click(); await p.waitForTimeout(350); };
  const text = async (t) => { await p.getByText(t, { exact: true }).first().click(); await p.waitForTimeout(300); };
  const into = async (id) => { await tid(id).evaluate((el) => el.scrollIntoView({ block: 'start' })); await p.waitForTimeout(300); };
  await p.goto(URL); await p.waitForTimeout(1200); await shot('01-title-hook.png');
  await tap('take-oath'); await tid('first-name').fill('Jordan'); await tid('last-name').fill('Kensington'); await text('Mr. President'); await shot('02-inauguration.png');
  await into('scn-none'); await shot('02b-inauguration-scenarios.png');
  await tap('start'); await p.waitForTimeout(700); await shot('03-desk.png');
  await tap('top-approval'); await shot('04-metric-inspector.png'); await tap('sheet-close');
  await tap('ev-pv-day-one'); await tap('opt-1'); await shot('04b-decision-result.png'); await tap('back-to-desk');
  for (let i = 0; i < 3; i++) { await tap('next-month'); await p.waitForTimeout(400); }
  await tap('top-economy'); await shot('04c-metric-economy.png'); await tap('sheet-close');
  await tap('tab-gov'); await tap('lever-incomeTax-plus'); await tap('lever-defence-plus'); await tap('lever-cyberIntel-plus'); await tap('lever-cyberIntel-plus'); await p.waitForTimeout(3000); await tid('budget-odds').evaluate((el) => el.scrollIntoView({ block: 'start' })); await shot('05-budget-live-preview.png');
  await tap('negotiate'); await shot('05b-negotiate.png'); await tap('sheet-close');
  await tap('seg-Congress'); await into('cat-all'); await tap('cat-security'); await shot('06-congress-categories.png');
  const firstBill = p.locator('[data-testid^="bill-"]').first(); await firstBill.click(); await p.waitForTimeout(400); await shot('06b-bill-briefing.png');
  await tap('introduce-bill'); await p.waitForTimeout(3200); await tap('seg-Congress'); await shot('06c-pipeline.png');
  await tap('seg-Orders'); const o = p.locator('[data-testid^="order-"]').first(); await o.click(); await p.waitForTimeout(400); await shot('07-order-briefing.png'); await tap('sheet-close');
  await tap('seg-Situation Room'); await shot('08-situation-room.png');
  await tap('country-china'); await tap('desk-Covert Ops'); await shot('08b-covert-ops.png'); await tap('sheet-close');
  await tap('tab-approval'); await shot('09-approval.png'); await tap('ops-ceo_roundtable'); await shot('09b-ops-sheet.png'); await tap('sheet-close');
  await tap('tab-more'); await shot('10-more.png'); await tap('open-scenarios'); await shot('11-scenarios-store.png');
  await tap('tab-more'); await tap('open-settings'); await shot('12-settings.png');
  await tap('privacy'); await shot('12b-privacy.png'); await tap('sheet-close');
  await tap('toggle-theme'); await p.waitForTimeout(300); await tap('tab-desk'); await shot('13-desk-dark-oval.png');
  await tap('tab-more'); await tap('open-settings'); await tap('toggle-theme');
  // Preview build: scenario mission banner (preview flag via localStorage entitlements)
  await p.evaluate(() => { const e = JSON.parse(localStorage.getItem('potus-entitlements') || '{"fullUnlock":false}'); e.scenarioPacks = ['greenland', 'debt_crisis', 'pacific_flashpoint']; localStorage.setItem('potus-entitlements', JSON.stringify(e)); });
  await p.goto(URL); await p.waitForTimeout(1200); await tap('take-oath'); await into('scn-greenland'); await tap('scn-greenland'); await tap('start'); await p.waitForTimeout(600); await shot('14-scenario-banner.png');
  await tap('scenario-banner'); await shot('14b-greenland-drawer.png');
  console.log('ERRORS', errs.length, errs.slice(0, 8).join('\n'));
  await b.close();
})().catch((e) => { console.error('QA FAILED', e); process.exit(1); });
