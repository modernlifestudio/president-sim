// Visual QA v5 (Build 5): overflow + clipping audit at 390x844 and 375x667 against the Expo web export on port 8785.
const { chromium } = require(process.env.PW || 'playwright-core');
const OUT = process.argv[2] || 'qa-v5'; const URL = process.argv[3] || 'http://localhost:8785/';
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
  const report = {};
  for (const [w, h, tag] of [[390, 844, ''], [375, 667, 'se-']]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
    let n = 0; const shot = async (name) => { await p.waitForTimeout(450); const f = tag + String(++n).padStart(2, '0') + '-' + name + '.png'; await p.screenshot({ path: OUT + '/' + f }); const issues = await p.evaluate(AUDIT); report[f] = issues; console.log(f, issues.length ? 'ISSUES ' + issues.length + ': ' + issues.slice(0, 6).join(' | ') : 'clean'); };
    const tid = (id) => p.getByTestId(id).first();
    const tap = async (id) => { await tid(id).click(); await p.waitForTimeout(350); };
    const text = async (t) => { await p.getByText(t, { exact: true }).first().click(); await p.waitForTimeout(300); };
    const into = async (id) => { await tid(id).evaluate((el) => el.scrollIntoView({ block: 'start' })); await p.waitForTimeout(300); };
    const scrollAll = async (name) => { const hs = await p.evaluate(() => { const s = [...document.querySelectorAll('div')].filter((d) => { const c = getComputedStyle(d); return (c.overflowY === 'auto' || c.overflowY === 'scroll') && d.scrollHeight > d.clientHeight + 20; }).sort((a, b) => b.clientHeight - a.clientHeight)[0]; if (!s) return 0; s.setAttribute('data-qa-scroll', '1'); return Math.ceil(s.scrollHeight / s.clientHeight); }); await shot(name); for (let i = 1; i < Math.min(hs, 6); i++) { await p.evaluate((i) => { const s = document.querySelector('[data-qa-scroll]'); if (s) s.scrollTop = s.clientHeight * 0.85 * i; }, i); await shot(name + '-p' + (i + 1)); } await p.evaluate(() => { const s = document.querySelector('[data-qa-scroll]'); if (s) { s.scrollTop = 0; s.removeAttribute('data-qa-scroll'); } }); };
    await p.goto(URL); await p.waitForTimeout(1500);
    await tap('take-oath'); await tid('first-name').fill('Jordan'); await tid('last-name').fill('Kensington'); await text('Mr. President'); await tap('start'); await p.waitForTimeout(800);
    await scrollAll('desk');
    await tap('kpi-economy').catch(() => {}); await shot('metric-inspector'); await tap('sheet-close').catch(() => {});
    await tap('tab-gov'); await scrollAll('gov-budget');
    await tap('negotiate').catch(() => {}); await shot('negotiate'); await tap('sheet-close').catch(() => {});
    const segs = await p.locator('[data-testid^="seg-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
    for (const s of segs) { if (/Budget/i.test(s)) continue; await tap(s).catch(() => {}); await scrollAll('gov-' + s.slice(4).replace(/\W+/g, '').toLowerCase()); }
    await tap('seg-Congress').catch(() => {}); const bill = p.locator('[data-testid^="bill-"]').first(); await bill.click().catch(() => {}); await p.waitForTimeout(400); await shot('bill-sheet'); await tap('sheet-close').catch(() => {});
    const segs2 = segs.find((s) => /Order/i.test(s)); if (segs2) { await tap(segs2); const o = p.locator('[data-testid^="order-"]').first(); await o.click().catch(() => {}); await p.waitForTimeout(400); await shot('order-sheet'); await tap('sheet-close').catch(() => {}); }
    await tap('tab-america'); await scrollAll('america');
    await tap('tab-approval'); await scrollAll('approval');
    await tap('appr-Election Office').catch(() => {}); await scrollAll('election-office');
    await tap('tab-more'); await scrollAll('more');
    console.log('ERRORS', errs.length, errs.slice(0, 5).join('\n'));
    await p.close();
  }
  require('fs').writeFileSync(OUT + '/overflow-report.json', JSON.stringify(report, null, 1));
  await b.close();
})().catch((e) => { console.error('QA FAILED', e); process.exit(1); });
