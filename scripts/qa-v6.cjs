// Visual QA v6 (Build 6): new-user journey + conversion surfaces, overflow + console audit at 390x844 and 375x667 (Expo web export, port 8794).
const { chromium } = require(process.env.PW || 'playwright-core');
const OUT = process.argv[2] || 'qa-v6'; const URL = process.argv[3] || 'http://localhost:8794/';
const AUDIT = () => {
  const vw = window.innerWidth; const out = [];
  const scrollX = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') return true; } return false; };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    const txt = (el.innerText || '').trim().slice(0, 50).replace(/\n/g, ' ');
    if (!scrollX(el) && (r.right > vw + 1 || r.left < -1)) out.push('viewport: ' + txt + ' [' + Math.round(r.left) + ',' + Math.round(r.right) + ']');
    const p = el.parentElement; if (p && cs.position !== 'absolute' && !scrollX(el)) { const pr = p.getBoundingClientRect(); const pcs = getComputedStyle(p); if (pcs.overflowX !== 'auto' && pcs.overflowX !== 'scroll' && (r.right > pr.right + 1.5 || r.left < pr.left - 1.5) && txt) out.push('parent: ' + txt + ' (+' + Math.round(Math.max(r.right - pr.right, pr.left - r.left)) + 'px)'); }
    if (el.children.length === 0 && txt && el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible' && cs.textOverflow !== 'ellipsis' && !scrollX(el)) out.push('clipped: ' + txt);
  }
  return [...new Set(out)];
};
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const report = {}; const allErrs = [];
  for (const [w, h, tag] of [[390, 844, ''], [375, 667, 'se-']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await ctx.route('**/favicon.ico', (r) => r.fulfill({ status: 204, body: '' })); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    let n = 0; const shot = async (name) => { await p.waitForTimeout(450); const f = tag + String(++n).padStart(2, '0') + '-' + name + '.png'; await p.screenshot({ path: OUT + '/' + f }); const issues = await p.evaluate(AUDIT); report[f] = issues; console.log(f, issues.length ? 'ISSUES ' + issues.length + ': ' + issues.slice(0, 6).join(' | ') : 'clean'); };
    const tid = (id) => p.getByTestId(id).first();
    const tap = async (id) => { await tid(id).click(); await p.waitForTimeout(350); };
    const text = async (t) => { await p.getByText(t, { exact: true }).first().click(); await p.waitForTimeout(300); };
    const into = async (id) => { await tid(id).evaluate((el) => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); };
    const has = async (id) => (await p.getByTestId(id).count()) > 0;
    // 1. Fresh install -> title
    await p.goto(URL); await p.waitForTimeout(1800); await shot('title');
    // 2. Setup / party select
    await tap('take-oath'); await tid('first-name').fill('Jordan'); await tid('last-name').fill('Kensington'); await text('Mr. President'); await shot('setup');
    // 3. Locked Hardcore tap -> paywall
    await into('diff-hardcore'); await tap('diff-hardcore'); await shot('paywall-locked-tap'); await p.mouse.wheel(0, 900); await shot('paywall-addons');
    await into('paywall-dismiss'); await tap('paywall-dismiss');
    // 4. Locked scenario tap -> scenario preview (no surprise App Store sheet)
    await into('scn-greenland'); await tap('scn-greenland'); await shot('scenario-peek'); await tap('peek-dismiss');
    await tap('start'); await p.waitForTimeout(900); await shot('desk-first-month');
    // 5. First 3 months -> opt-in reminder offer
    for (let i = 0; i < 3; i++) { await tap('next-month'); await p.waitForTimeout(250); if (await has('back-to-desk')) await tap('back-to-desk'); }
    await p.waitForTimeout(1200); if (await has('reminder-accept')) { await into('reminder-accept'); await shot('reminder-offer'); await tap('reminder-dismiss'); } else console.log('NO REMINDER OFFER');
    // 6. First budget
    await tap('tab-gov'); await shot('gov-budget'); if (await has('submit-budget')) { await into('submit-budget'); await tap('submit-budget'); await p.waitForTimeout(600); await shot('budget-submitted'); }
    // 7. First bill
    await tap('seg-Congress').catch(() => {}); const bill = p.locator('[data-testid^="bill-"]').first(); await bill.click().catch(() => {}); await p.waitForTimeout(400); await shot('bill-sheet'); await tap('sheet-close').catch(() => {});
    // 8. More -> Settings, More -> scenario store
    await tap('tab-more'); await shot('more'); await tap('open-settings'); await shot('settings'); await p.mouse.wheel(0, 800); await shot('settings-p2');
    console.log('ERRORS', errs.length, errs.slice(0, 5).join('\n')); allErrs.push(...errs);
    await ctx.close();
    // 9. A free player who stays through a full first year sees ONE value prompt (fresh session, no paywall seen yet)
    const c2 = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await c2.route('**/favicon.ico', (r) => r.fulfill({ status: 204, body: '' })); const q = await c2.newPage(); const e2 = []; q.on('pageerror', (e) => e2.push(String(e))); q.on('console', (m) => { if (m.type() === 'error') e2.push('console: ' + m.text()); });
    await q.goto(URL); await q.waitForTimeout(1500); await q.getByTestId('take-oath').first().click(); await q.waitForTimeout(300); await q.getByTestId('start').first().click(); await q.waitForTimeout(800);
    let prompted = 0; for (let i = 0; i < 14 && !prompted; i++) { await q.getByTestId('next-month').first().click().catch(() => {}); await q.waitForTimeout(1300); if ((await q.getByTestId('back-to-desk').count()) > 0) await q.getByTestId('back-to-desk').first().click(); if ((await q.getByTestId('upgrade-prompt').count()) > 0) prompted = i + 1; }
    const sp = async (pg, name) => { await pg.waitForTimeout(450); const f = tag + String(++n).padStart(2, '0') + '-' + name + '.png'; await pg.screenshot({ path: OUT + '/' + f }); const issues = await pg.evaluate(AUDIT); report[f] = issues; console.log(f, issues.length ? 'ISSUES ' + issues.length + ': ' + issues.slice(0, 6).join(' | ') : 'clean'); };
    console.log('VALUE PROMPT after month', prompted);
    if (prompted) { await sp(q, 'value-prompt'); await q.getByTestId('upgrade-dismiss').first().click(); await q.waitForTimeout(400);
      // no second prompt in the same session even after more milestones
      let again = 0; for (let i = 0; i < 4; i++) { await q.getByTestId('next-month').first().click().catch(() => {}); await q.waitForTimeout(1100); if ((await q.getByTestId('back-to-desk').count()) > 0) await q.getByTestId('back-to-desk').first().click(); if ((await q.getByTestId('upgrade-prompt').count()) > 0) again++; }
      console.log('SECOND PROMPT SAME SESSION', again); if (again) e2.push('cadence: second prompt in one session'); }
    else e2.push('no value prompt within 14 months');
    await q.getByTestId('tab-more').first().click(); await q.waitForTimeout(300); await sp(q, 'more-free-term');
    console.log('ERRORS2', e2.length, e2.slice(0, 5).join('\n')); allErrs.push(...e2); await c2.close();
  }
  require('fs').writeFileSync(OUT + '/overflow-report.json', JSON.stringify(report, null, 1));
  require('fs').writeFileSync(OUT + '/console-errors.json', JSON.stringify(allErrs, null, 1));
  await b.close();
})().catch((e) => { console.error('QA FAILED', e); process.exit(1); });
