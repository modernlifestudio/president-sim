// Visual QA v4 (Build 4): headless Chrome at 390x844 @2x against the Expo web export on port 8781.
const { chromium } = require(process.env.PW || 'playwright-core');
const fs = require('fs');
const OUT = process.argv[2] || 'qa-v4'; const URL = process.argv[3] || 'http://localhost:8781/'; const SAVE = JSON.parse(fs.readFileSync(process.argv[4] || '/tmp/b4save.json', 'utf8'));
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
  await p.goto(URL); await p.waitForTimeout(1200);
  await text('More ways to play'); await into('career-climb'); await shot('01-career-climb-locked.png');
  await tap('career-climb'); await p.waitForTimeout(400); await shot('02-paywall-career-headline.png');
  await text('Not now'); await tap('take-oath'); await tid('first-name').fill('Jordan'); await tid('last-name').fill('Kensington'); await text('Mr. President'); await tap('start'); await p.waitForTimeout(700);
  await tap('tab-approval'); await shot('03-approval-resources.png'); await tap('how-it-works'); await shot('04-approval-how-it-works.png');
  await into('ops-congress_picnic'); await shot('05-approval-action-badges.png');
  await tap('appr-Election Office'); await shot('06-election-office.png'); await into('eo-field_offices'); await shot('07-election-groundwork.png');
  const sg = p.locator('[data-testid^="suggest-"]').first(); await sg.evaluate((el) => el.scrollIntoView({ block: 'center' })); await shot('08-bill-suggestions.png');
  await tap('tab-gov'); await shot('09-budget-rebalanced.png'); await into('budget-odds'); await shot('10-budget-why.png');
  await tap('negotiate'); await shot('11-negotiate.png'); await tap('neg-target_swing_senators'); await p.waitForTimeout(300); await shot('12-negotiate-after-move.png'); await tap('sheet-close');
  await tap('seg-Congress'); await shot('13-congress-docket-0.png');
  for (const id of ['cb-veterans', 'cb-water', 'cb-broadband', 'cb-export']) { await into('bill-' + id); await tap('bill-' + id); await tap('introduce-bill'); await p.waitForTimeout(300); }
  await tap('seg-Congress'); await shot('14-congress-docket-full.png');
  await into('bill-cb-farm'); await tap('bill-cb-farm'); await shot('15-bill-docket-full.png'); await tap('sheet-close');
  await into('cat-all'); await tap('cat-technology'); await shot('16-congress-tech-20.png');
  // Successor / transition screens: see scripts/qa-v4b.cjs (fresh context with a seeded term-limited save).
  console.log('ERRORS', errs.length, errs.slice(0, 8).join('\n'));
  await b.close();
})().catch((e) => { console.error('QA FAILED', e); process.exit(1); });
