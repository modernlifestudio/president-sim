// Visual QA v10 (Build 10): every main screen and sheet at iPhone SE (1st gen) 320x568, SE 375x667 and Pro Max 430x932,
// at 100% and 135% text (Dynamic Type cap), with native text layout emulated (text never shrinks in a row: flex-shrink 0, max-width 100%).
const { chromium } = require(process.env.PW || 'playwright-core');
const fs = require('fs');
const OUT = process.argv[2] || 'qa-v10'; const URL = process.argv[3] || 'http://localhost:8796/'; const ONLY = process.argv[4] || '';
fs.mkdirSync(OUT, { recursive: true });
const EMULATE = (scale) => {
  if (!document.getElementById('native-emu')) { const st = document.createElement('style'); st.id = 'native-emu'; st.textContent = ':where(div[dir="auto"]){flex-shrink:0;max-width:100%;}'; document.head.appendChild(st); }
  if (scale === 1) return;
  for (const el of document.querySelectorAll('div[dir="auto"]')) { if (el.dataset.fs) continue; const cs = getComputedStyle(el); const f = parseFloat(cs.fontSize); if (!f) continue; const k = el.closest('[role="tab"]') || (f <= 10 && /^[A-Z .]+$/.test(el.textContent || '')) ? Math.min(scale, 1.1) : scale; el.style.fontSize = (f * k).toFixed(1) + 'px'; const lh = parseFloat(cs.lineHeight); if (lh) el.style.lineHeight = (lh * k).toFixed(1) + 'px'; el.dataset.fs = '1'; }
};
const AUDIT = () => {
  const vw = window.innerWidth; const out = [];
  const scrollX = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') return true; } return false; };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.position === 'fixed') continue; if (el.closest('svg')) continue;
    const txt = (el.innerText || '').trim().slice(0, 60).replace(/\n/g, ' ');
    if (!txt) continue;
    if (!scrollX(el) && (r.right > vw + 1 || r.left < -1)) out.push('viewport: ' + txt + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + ']');
    const p = el.parentElement; if (p && cs.position !== 'absolute' && !scrollX(el)) { const pr = p.getBoundingClientRect(); const pcs = getComputedStyle(p); if (pcs.overflowX !== 'auto' && pcs.overflowX !== 'scroll' && (r.right > pr.right + 1.5 || r.left < pr.left - 1.5)) out.push('parent: ' + txt + ' (+' + Math.round(Math.max(r.right - pr.right, pr.left - r.left)) + 'px)'); }
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && !scrollX(el)) out.push('clipped: ' + txt);
  }
  return [...new Set(out)];
};
const SCROLL = (step) => { const vis = [...document.querySelectorAll('div')].filter((d) => { const cs = getComputedStyle(d); if (!(cs.overflowY === 'auto' || cs.overflowY === 'scroll') || d.scrollHeight <= d.clientHeight + 4) return false; const r = d.getBoundingClientRect(); return r.height > 120 && r.top < innerHeight / 2 && r.bottom > innerHeight / 2; }); const el = vis[vis.length - 1]; if (!el) return -1; if (step === 0) { el.scrollTop = 0; return 1; } const before = el.scrollTop; el.scrollTop = before + el.clientHeight * 0.8; return el.scrollTop > before + 2 ? 1 : 0; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const report = {}; const errsAll = []; let total = 0;
  const combos = [[320, 568, 1.35, 'se1-135'], [375, 667, 1, 'se-100'], [375, 667, 1.35, 'se-135'], [430, 932, 1, 'max-100'], [430, 932, 1.35, 'max-135']].filter((c) => !ONLY || c[3] === ONLY);
  for (const [w, h, scale, tag] of combos) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await ctx.route('**/favicon.ico', (r) => r.fulfill({ status: 204, body: '' })); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    let n = 0;
    const sweep = async (name) => { await p.waitForTimeout(400); let issues = []; for (let step = 0; step < 14; step++) { const moved = await p.evaluate(SCROLL, step); await p.waitForTimeout(140); await p.evaluate(EMULATE, scale); await p.waitForTimeout(80); const iss = await p.evaluate(AUDIT); if (step === 0 || iss.length) { const f = tag + '-' + String(++n).padStart(2, '0') + '-' + name + (step ? '-s' + step : '') + '.png'; await p.screenshot({ path: OUT + '/' + f }); report[f] = iss; } issues.push(...iss); if (moved <= 0 && step > 0) break; if (moved < 0) break; } await p.evaluate(SCROLL, 0); issues = [...new Set(issues)]; total += issues.length; console.log(tag, name, issues.length ? 'ISSUES ' + issues.length + ': ' + issues.slice(0, 5).join(' | ') : 'clean'); };
    const tid = (id) => p.getByTestId(id).first(); const has = async (id) => (await p.getByTestId(id).count()) > 0;
    const tap = async (id) => { await tid(id).scrollIntoViewIfNeeded().catch(() => {}); await tid(id).click(); await p.waitForTimeout(350); };
    const close = async () => { if (await has('sheet-close')) await tap('sheet-close'); };
    await p.goto(URL); await p.waitForTimeout(1800); await sweep('title');
    await tap('take-oath'); await sweep('setup');
    await tap('start'); await p.waitForTimeout(900); await sweep('desk');
    if (await has('ev-0')) { await tap('ev-0'); await sweep('event'); await close(); }
    for (let i = 0; i < 4; i++) { await tap('next-month'); await p.waitForTimeout(300); if (await has('back-to-desk')) await tap('back-to-desk'); if (await has('reminder-dismiss')) await tap('reminder-dismiss'); if (await has('upgrade-dismiss')) await tap('upgrade-dismiss'); }
    await tap('tab-gov'); await tap('seg-Budget'); await sweep('budget');
    await tap('negotiate'); await sweep('negotiate-sheet'); await close();
    await tap('seg-Congress'); await sweep('congress'); const bill = p.locator('[data-testid^="bill-"]').first(); if (await bill.count()) { await bill.click(); await sweep('bill-sheet'); await close(); }
    await tap('seg-Orders'); await sweep('orders'); const ord = p.locator('[data-testid^="order-"]').first(); if (await ord.count()) { await ord.click(); await sweep('order-sheet'); await close(); }
    await tap('seg-Situation Room'); await sweep('situation');
    await tap('country-china'); await sweep('country-diplomacy'); await tap('desk-Show of Force'); await sweep('country-force'); await tap('desk-Covert Ops'); await sweep('country-covert'); await close();
    await tap('seg-Cabinet'); await sweep('cabinet');
    await tap('tab-america'); await sweep('america');
    await tap('tab-approval'); await sweep('approval'); if (await has('do-ops')) { await tap('do-ops'); await sweep('ops-sheet'); await close(); }
    await tap('tab-more'); await sweep('more'); if (await has('open-settings')) { await tap('open-settings'); await sweep('settings'); }
    await tap('tab-more'); if (await has('open-scenarios')) { await tap('open-scenarios'); await sweep('scenario-store'); await close(); }
    console.log(tag, 'ERRORS', errs.length, errs.slice(0, 3).join(' | ')); errsAll.push(...errs); await ctx.close();
  }
  fs.writeFileSync(OUT + '/overflow-report.json', JSON.stringify(report, null, 1)); fs.writeFileSync(OUT + '/console-errors.json', JSON.stringify(errsAll, null, 1));
  console.log('TOTAL ISSUES', total, 'CONSOLE ERRORS', errsAll.length); await b.close();
})().catch((e) => { console.error('QA FAILED', e); process.exit(1); });
