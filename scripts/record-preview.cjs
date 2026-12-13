const { chromium } = require('/tmp/pw/node_modules/playwright-core'); const fs = require('fs');
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
 const ctx = await b.newContext({ viewport: { width: 443, height: 960 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: '/tmp/ps-video', size: { width: 886, height: 1920 } } });
 const p = await ctx.newPage(); const t0 = Date.now(); const marks = {}; const mark = (k) => { marks[k] = (Date.now() - t0) / 1000; };
 const tid = (id) => p.getByTestId(id).first(); const has = async (id) => (await p.getByTestId(id).count()) > 0; const tap = async (id) => { if (await has(id)) { await tid(id).click(); await p.waitForTimeout(250); } };
 await p.goto('http://localhost:8794/'); await p.waitForTimeout(1500); await tap('take-oath'); await tap('start'); await p.waitForTimeout(500);
 for (let i=0;i<4;i++){ await tap('next-month'); await p.waitForTimeout(300); for (const x of ['back-to-desk','upgrade-dismiss','reminder-dismiss']) if (await has(x)) await tap(x); }
 await tap('tab-america'); await p.waitForTimeout(400); mark('map'); await p.waitForTimeout(1200); await p.mouse.wheel(0, 250); await p.waitForTimeout(1600);
 await tap('tab-desk'); await p.waitForTimeout(300); mark('desk'); await p.waitForTimeout(900); await tap('top-inflation'); await p.waitForTimeout(2200); await tap('sheet-close');
 await tap('tab-gov'); await tap('seg-Budget'); await p.waitForTimeout(300); mark('budget'); await p.waitForTimeout(500); for (const l of ['lever-incomeTax-minus','lever-incomeTax-minus','lever-infrastructure-plus']) { await tap(l); await p.waitForTimeout(450); } await tap('negotiate'); await p.waitForTimeout(1500); for (const x of ['sheet-close']) if (await has(x)) await tap(x);
 await tap('seg-Congress'); await p.waitForTimeout(300); const bill = p.locator('[data-testid^="bill-"]').first(); mark('congress'); if (await bill.count()) { await bill.click(); } await p.waitForTimeout(2600); await tap('sheet-close');
 await tap('seg-Orders'); await p.waitForTimeout(300); mark('orders'); await p.waitForTimeout(900); const o = p.locator('[data-testid^="order-"]').first(); if (await o.count()) await o.click(); await p.waitForTimeout(1800); await tap('sheet-close');
 await tap('seg-Situation Room'); await p.waitForTimeout(300); mark('sit'); await p.waitForTimeout(1200); await p.mouse.wheel(0, 300); await p.waitForTimeout(1500);
 await tap('tab-approval'); await tap('appr-Election Office'); await p.waitForTimeout(300); mark('election'); await p.waitForTimeout(2800);
 mark('end'); const v = p.video(); await ctx.close(); fs.copyFileSync(await v.path(), '/tmp/ps-video/raw.webm'); fs.writeFileSync('/tmp/ps-video/marks.json', JSON.stringify(marks)); console.log(JSON.stringify(marks)); await b.close(); })().catch(e=>{console.error(e);process.exit(1);});
