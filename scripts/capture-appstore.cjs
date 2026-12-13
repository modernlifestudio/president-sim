const { chromium } = require('/tmp/pw/node_modules/playwright-core');
const OUT = process.argv[2]; const [W,H] = process.argv[3].split('x').map(Number); const DSF = Number(process.argv[4]||3);
(async () => { const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
 const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: W<700, hasTouch: true }); const p = await ctx.newPage(); const errs=[]; p.on('pageerror', e=>errs.push(String(e)));
 const tid = (id) => p.getByTestId(id).first(); const has = async (id) => (await p.getByTestId(id).count()) > 0;
 const tap = async (id) => { if (await has(id)) { await tid(id).click(); await p.waitForTimeout(450); return true; } console.log('MISSING', id); return false; };
 const ids = async () => (await p.evaluate(() => [...document.querySelectorAll('[data-testid]')].map(e => e.getAttribute('data-testid')))).filter(x=>!/^(kpi|scn|state-)/.test(x)).slice(0,80).join(',');
 const shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: OUT + '/' + n + '.png' }); console.log('SHOT', n); };
 await p.goto('http://localhost:8794/'); await p.waitForTimeout(1800); await shot('title');
 await tap('take-oath'); await tap('start'); await p.waitForTimeout(800);
 for (let i=0;i<5;i++){ await tap('next-month'); await p.waitForTimeout(400); if (await has('back-to-desk')) await tap('back-to-desk'); if (await has('upgrade-dismiss')) await tap('upgrade-dismiss'); if (await has('reminder-dismiss')) await tap('reminder-dismiss'); }
 await shot('desk'); console.log('DESK IDS', await ids());
 const k = p.getByTestId('top-inflation').first(); if (await k.count()) { await k.click(); await p.waitForTimeout(600); await shot('metric'); console.log('METRIC IDS', await ids()); if (await has('sheet-close')) await tap('sheet-close'); else await p.keyboard.press('Escape'); }
 await tap('tab-gov'); await shot('gov'); console.log('GOV IDS', await ids());
 await tap('seg-Congress'); await shot('congress'); const bill = p.locator('[data-testid^="bill-"]').first(); if (await bill.count()) { await bill.click(); await p.waitForTimeout(500); await shot('bill'); await tap('sheet-close'); }
 for (const s of ['seg-Orders','seg-Executive Orders','seg-Situation Room','seg-Situation']) { if (await has(s)) { await tap(s); await shot(s.replace(/\W/g,'_')); } }
 await tap('tab-america'); await shot('america'); console.log('AM IDS', await ids());
 await tap('tab-approval'); await shot('approval'); await tap('appr-Election Office'); await shot('election-office'); console.log('AP IDS', await ids());
 console.log('ERRS', errs.length, errs.slice(0,3)); await b.close(); })().catch(e=>{console.error('FAIL',e);process.exit(1);});
