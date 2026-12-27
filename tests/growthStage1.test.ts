import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as E from '../src/engine';
import type { GameState } from '../src/engine';

const app = readFileSync('App.tsx', 'utf8');
const pres = () => E.newGame({ scenario: 'president', mode: 'sandbox', seed: 7, party: 'D', difficulty: 'standard' } as Parameters<typeof E.newGame>[0]) as GameState;

describe('Growth Stage 1: App Store links', () => {
  it('Rate Us opens the App Store write-review page directly, without the in-app prompt', () => {
    const line = app.split('\n').find((l) => l.includes('const doRate'))!;
    expect(line).toContain("openLink('https://apps.apple.com/app/id' + (E.SUPPORT.appStoreId || '6846552727') + '?action=write-review')");
    expect(line).not.toContain('requestReview');
    expect(E.SUPPORT.appStoreId).toBe('6846552727');
  });
  it('the automatic prompt after good moments now goes through the guarded review rules', () => {
    expect(app).toContain('if (s && GR.reviewMilestoneReached(s)) updateGrowth((x) => GR.markReviewMilestone(x));');
    expect(app).toContain('GR.canRequestReview(cur');
    expect(app).toContain('requestReview()');
  });
  it('the shared legacy card carries the App Store link and no Modern Life branding', () => {
    expect(app).toContain("card.text + '\\n' + APP_STORE_LINK");
    expect(app).toContain("const APP_STORE_LINK = 'https://apps.apple.com/app/id6846552727';");
    const c = E.legacyShareCard(pres());
    expect(c.text + '\n' + 'https://apps.apple.com/app/id6846552727').not.toMatch(/modern ?life/i);
  });
  it('contact support stays a plain email link for everyone', () => {
    expect(app).toContain("'mailto:' + E.SUPPORT.email");
  });
});
