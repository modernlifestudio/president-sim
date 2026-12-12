// Visual QA: headless Chrome at iPhone 390x844 @2x against the Expo web export.
const { chromium } = require(process.env.PW || 'playwright-core');
const OUT = process.argv[2] || 'qa-screenshots'; const URL = process.argv[3] || 'http://localhost:8765/';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/' + n }); console.log('shot', n); };
  const click = async (t, exact = true) => { await p.getByText(t, { exact }).first().click(); await p.waitForTimeout(400); };
  const scrollTo = async (t, off = 14) => { await p.getByText(t, { exact: false }).first().evaluate((el, o) => { el.scrollIntoView({ block: 'start' }); let n = el; while (n && n !== document.body) { if (n.scrollHeight > n.clientHeight + 4 && getComputedStyle(n).overflowY !== 'visible') { n.scrollBy(0, -o); break; } n = n.parentElement; } }, off); await p.waitForTimeout(400); };
  await p.goto(URL); await p.waitForTimeout(2500);
  await click('Quick-Start Scenarios'); await shot('01-menu.png'); await click('Hide Quick-Start Scenarios');
  await click('Start Career Campaign'); await p.waitForTimeout(800); await shot('02-home.png');
  for (let i = 0; i < 12; i++) { const n = await p.getByText(/^Open Briefing/).count(); if (n) break; await click('Advance Month →'); }
  await scrollTo('Inbox ('); await shot('03-briefing.png');
  await click('Elections'); await p.waitForTimeout(600); const pa = p.locator('svg text').filter({ hasText: /^PA/ }); if (await pa.count()) { await pa.first().scrollIntoViewIfNeeded(); await pa.first().click(); } await p.waitForTimeout(400);
  await p.evaluate(() => window.scrollTo(0, 0)); await scrollTo('Electoral map'); await shot('04-map.png'); await scrollTo('Battlegrounds'); await shot('04b-map-detail.png');
  await click('Congress'); await shot('05-congress.png');
  await click('Career'); await scrollTo('Free to play: the opening chapters of the Grand Campaign. The one-time', 60); await shot('06-career.png');
  await click('Awards'); await shot('07-achievements.png');
  await click('Career'); await click('Unlock Full Game'); await p.waitForTimeout(400); await shot('08-paywall.png'); await scrollTo('Non-consumable'); await shot('08b-paywall-terms.png');
  console.log('errors', JSON.stringify(errs.slice(0, 8))); await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
