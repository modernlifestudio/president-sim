// App Store screenshots from the current UI: iPhone 6.9" (1320x2868) and iPad 13" (2048x2732).
const { chromium } = require(process.env.PW || 'playwright-core');
const fs = require('fs');
const OUT = process.argv[2] || 'store-shots'; const URL = process.argv[3] || 'http://localhost:8811/';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  for (const [tag, w, h, dsf, mobile] of [['iphone69', 440, 956, 3, true], ['ipad13', 1024, 1366, 2, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: mobile, hasTouch: true }); const p = await ctx.newPage();
    const tid = (id) => p.getByTestId(id).first(); const has = async (id) => (await p.getByTestId(id).count()) > 0;
    const tap = async (id) => { await tid(id).click(); await p.waitForTimeout(450); };
    const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/' + tag + '-' + n + '.png' }); };
    await p.goto(URL); await p.waitForTimeout(1800); await tap('take-oath'); await tid('first-name').fill('Jordan'); await tid('last-name').fill('Kensington'); await tap('start'); await p.waitForTimeout(900);
    for (let i = 0; i < 5; i++) { await tap('next-month'); await p.waitForTimeout(400); for (const d of ['back-to-desk', 'reminder-dismiss', 'upgrade-dismiss']) if (await has(d)) await tap(d); }
    await p.waitForTimeout(3500); await shot('1-desk');
    await tap('tab-gov'); await tap('seg-Budget'); await shot('2-budget');
    await tap('seg-Congress'); await shot('3-congress');
    await tap('seg-Situation Room'); await tap('country-china'); await shot('4-diplomacy'); await tap('desk-Show of Force'); await shot('5-show-of-force'); if (await has('sheet-close')) await tap('sheet-close');
    await tap('tab-america'); await shot('6-america');
    await tap('tab-approval'); await shot('7-approval');
    await ctx.close();
  }
  await b.close(); console.log('done');
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
