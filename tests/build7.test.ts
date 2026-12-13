import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import * as E from '../src/engine';
const pg = () => E.newGame({ scenario: 'president', seed: 9, fullGameUnlocked: false });
describe('Build 7: submission readiness', () => {
  it('an in-progress scenario pack plays past month 24 for free players, to the end of the first term', () => {
    const g = pg(); E.startScenarioPack(g, 'debt_crisis'); g.monthsAsPresident = 24; expect(E.freeLimitReached(g)).toBe(false);
    g.monthsAsPresident = 47; expect(E.freeLimitReached(g)).toBe(false); g.monthsAsPresident = 48; expect(E.freeLimitReached(g)).toBe(true);
  });
  it('a completed scenario no longer extends the free tier', () => { const g = pg(); const sc = E.startScenarioPack(g, 'greenland'); sc.completed = true; g.monthsAsPresident = 24; expect(E.freeLimitReached(g)).toBe(true); });
  it('no scenario keeps the free tier at 24 months', () => { const g = pg(); g.monthsAsPresident = 24; expect(E.freeLimitReached(g)).toBe(true); g.monthsAsPresident = 23; expect(E.freeLimitReached(g)).toBe(false); });
  it('build number is at least 7, iPhone is portrait-only and iPad supports all orientations', () => { const a = JSON.parse(fs.readFileSync('app.json', 'utf8')).expo; expect(Number(a.ios.buildNumber)).toBeGreaterThanOrEqual(7); expect(a.ios.supportsTablet).toBe(true); expect(a.ios.infoPlist.UISupportedInterfaceOrientations).toEqual(['UIInterfaceOrientationPortrait']); expect(a.ios.infoPlist['UISupportedInterfaceOrientations~ipad']).toHaveLength(4); expect(a.ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false); });
  it('rate link has a real App Store ID', () => { expect(E.SUPPORT.appStoreId).toBe('6846552727'); });
  it('no generated name collides with a real national politician surname', () => { const src = fs.readFileSync('src/engine/data/static.ts', 'utf8'); for (const n of ['Vance', 'Trump', 'Biden', 'Harris', 'Obama', 'Pelosi', 'Schumer', 'McConnell', 'Newsom', 'DeSantis']) expect(src.includes("'" + n + "'")).toBe(false); });
  it('bundle fallback is cheaper than three singles', () => { expect(E.priceFor({}, 'com.modernlifestudio.presidentsim.scenarios.bundle')).toBe('$3.99'); });
});
describe('Build 8: President Sim privacy policy', () => {
  it('every in-app privacy link points to the President Sim policy, and terms are unchanged', () => {
    expect(E.SUPPORT.privacyUrl).toBe('https://modernlife.studio/president-sim-privacy-policy/');
    expect(fs.readFileSync('App.tsx', 'utf8')).toContain("const PRIVACY_URL = 'https://modernlife.studio/president-sim-privacy-policy/'");
    expect(E.SUPPORT.termsUrl).toBe('https://modernlife.studio/terms/');
    for (const f of ['App.tsx', 'src/engine/settings.ts', 'appstore/metadata.json']) expect(fs.readFileSync(f, 'utf8').includes("'https://modernlife.studio/privacy-policy/'") || fs.readFileSync(f, 'utf8').includes('"https://modernlife.studio/privacy-policy/"')).toBe(false);
  });
});
