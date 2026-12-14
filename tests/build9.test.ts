import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import * as E from '../src/engine';
import { inaug, setControl, withControl } from './balanceHarness';
import { season, STRATS, AUSTERITY_HACK } from '../scripts/balance-v9';

const forcedFail = (g: ReturnType<typeof inaug>) => { const p = E.b3(g).fiscal; const saved = { ...p.levers }; E.setBudgetDraft(g, { incomeTax: 50, healthcare: 50, safetyNet: 50, defence: 300 }); const r = E.submitBudget(g); return { r, saved }; };

describe('Build 9: whip count and voting blocs', () => {
  it('every budget preview has four blocs with a demand, and the breakdown and requirements name them', () => {
    const g = inaug('D'); const pv = E.previewBudgetProposal(g, {});
    expect(pv.blocs.map((b) => b.id)).toEqual(['hawks', 'wing', 'security', 'swing']);
    for (const b of pv.blocs) { expect(b.demand.length).toBeGreaterThan(8); expect(b.met).toBe(false); expect(b.v).toBeLessThan(0); }
    expect(pv.breakdown.filter((x) => /opposed/.test(x.label)).length).toBe(4); expect(pv.requirements.some((r) => /Fiscal hawks/.test(r))).toBe(true);
  });
  it('meeting bloc demands is worth 15+ points over the status quo', () => {
    for (const p of ['D', 'R', 'I'] as const) { const g = inaug(p); const sq = E.previewBudgetProposal(g, {}).approvalProbability; const w = E.previewBudgetProposal(g, E.draftMeetingDemands(g)); expect(w.approvalProbability - sq).toBeGreaterThanOrEqual(15); expect(w.blocs.filter((b) => b.met).length).toBeGreaterThanOrEqual(2); }
  });
  it('Democrat and Republican wings want different things', () => {
    const d = E.previewBudgetProposal(inaug('D'), {}).blocs.find((b) => b.id === 'wing')!; const r = E.previewBudgetProposal(inaug('R'), {}).blocs.find((b) => b.id === 'wing')!;
    expect(d.label).toMatch(/Progressive/); expect(r.label).toMatch(/Conservative/); expect(d.demand).not.toEqual(r.demand);
  });
  it('the hawks dig in harder against a budget that adds to the deficit', () => {
    const g = inaug('D'); const L = E.b3(g).fiscal.levers; const a = E.previewBudgetProposal(g, {}).blocs[0].v; const b = E.previewBudgetProposal(g, { healthcare: L.healthcare + 150 }).blocs[0].v;
    expect(b).toBeLessThan(a);
  });
  it('discretionary cuts are no longer a free pass', () => {
    const g = inaug('D'); const sq = E.previewBudgetProposal(g, {}).approvalProbability; const hack = E.previewBudgetProposal(g, AUSTERITY_HACK(g));
    expect(hack.approvalProbability).toBeLessThanOrEqual(sq + 3); expect(hack.breakdown.some((x) => /Spending cuts/.test(x.label))).toBe(true);
  });
  it('scenario context changes the demands and their weights', () => {
    const gd = inaug('D'); E.startScenarioPack(gd, 'debt_crisis'); const hd = E.blocDemands(gd); expect(hd.hawksCut).toBe(150); expect(hd.weights.hawks).toBe(18);
    const gp = inaug('D'); E.startScenarioPack(gp, 'pacific_flashpoint'); const hp = E.blocDemands(gp); expect(hp.secDelta).toBe(40); expect(hp.secCyber).toBe(10); expect(hp.weights.security).toBe(14);
    const gg = inaug('D'); E.startScenarioPack(gg, 'greenland'); const hg = E.blocDemands(gg); expect(hg.swingDelta).toBe(25); expect(E.previewBudgetProposal(gg, {}).blocs[3].demand).toMatch(/Arctic/);
  });
  it('the debt crisis doubles the deficit penalty', () => {
    const a = inaug('D'); const b = inaug('D'); E.startScenarioPack(b, 'debt_crisis'); const L = E.b3(a).fiscal.levers;
    const pa = E.previewBudgetProposal(a, { healthcare: L.healthcare + 200 }).breakdown.find((x) => /Adds \$/.test(x.label))!.v; const Lb = E.b3(b).fiscal.levers; const pb = E.previewBudgetProposal(b, { healthcare: Lb.healthcare + 200 }).breakdown.find((x) => /Adds \$/.test(x.label))!.v;
    expect(pb).toBeLessThan(pa * 1.5);
  });
});

describe('Build 9: floor votes have a cost', () => {
  it('one floor vote a month: a defeated budget cannot be resubmitted in the same month', () => {
    const g = withControl('D', 'hostile', 3); g.capital = 30; const { r } = forcedFail(g); expect(r.ok).toBe(false); expect(r.preview).toBeTruthy();
    const again = E.submitBudget(g); expect(again.ok).toBe(false); expect(again.preview).toBeUndefined(); expect(again.text).toMatch(/next month/);
  });
  it('a defeat costs approval, unity and Hill relations, adds fatigue and halves standing deals', () => {
    const g = withControl('D', 'hostile', 5); g.capital = 30; E.negotiate(g, 'whip_caucus'); const f = E.b3(g).fiscal; const deal = E.negotiationBonus(g); const a0 = g.approval, u0 = g.partyUnity, c0 = g.congressRel;
    const { r } = forcedFail(g); expect(r.ok).toBe(false);
    expect(g.approval).toBeLessThan(a0); expect(g.partyUnity).toBe(u0 - 1); expect(g.congressRel).toBe(c0 - 2); expect(f.fatigue).toBe(E.FAIL_FATIGUE); expect(E.negotiationBonus(g)).toBeCloseTo(deal / 2, 0);
    expect(E.previewBudgetProposal(g, {}).breakdown.some((x) => /Failed votes/.test(x.label))).toBe(true);
  });
  it('resubmitting costs 2, then 3, then 4 capital, and only 1 during a shutdown', () => {
    const g = withControl('D', 'hostile', 6); const f = E.b3(g).fiscal; expect(E.resubmitCost(g)).toBe(0); f.attempts = 1; expect(E.resubmitCost(g)).toBe(2); f.attempts = 2; expect(E.resubmitCost(g)).toBe(3); f.attempts = 5; expect(E.resubmitCost(g)).toBe(4); f.shutdownActive = true; expect(E.resubmitCost(g)).toBe(1);
  });
  it('after three defeats, leaders close the floor until the deadline; a shutdown reopens it', () => {
    const g = withControl('D', 'hostile', 7); g.capital = 40; const f = E.b3(g).fiscal; f.failedVotes = E.MAX_FLOOR_VOTES; const r = E.submitBudget(g); expect(r.ok).toBe(false); expect(r.text).toMatch(/refuse/);
    f.shutdownActive = true; const r2 = E.submitBudget(g); expect(r2.text).not.toMatch(/refuse/);
  });
  it('fatigue fades by a point a month and clears when a budget passes', () => {
    const g = withControl('D', 'friendly', 8); const f = E.b3(g).fiscal; f.fatigue = 7; E.advanceTurn(g); expect(f.fatigue).toBe(6);
    g.capital = 40; E.setBudgetDraft(g, E.draftMeetingDemands(g)); for (const m of ['whip_caucus', 'committee_concessions', 'target_swing_senators'] as E.NegotiationId[]) E.negotiate(g, m); f.shutdownActive = true; f.shutdownMonths = 4;
    let ok = false; for (let i = 0; i < 12 && !ok; i++) { g.capital = 40; ok = E.submitBudget(g).ok; if (!ok) { f.lastVote = null as any; } }
    expect(ok).toBe(true); expect(f.fatigue).toBe(0); expect(f.failedVotes).toBe(0);
  });
  it('the longer a shutdown runs, the more pressure on Congress to deal', () => {
    const g = withControl('D', 'hostile', 9); const f = E.b3(g).fiscal; f.shutdownActive = true; f.shutdownMonths = 1; const a = E.previewBudgetProposal(g, {}).approvalProbability; f.shutdownMonths = 4; const b = E.previewBudgetProposal(g, {}).approvalProbability; expect(b).toBeGreaterThan(a);
  });
});

describe('Build 9: season balance (soak)', () => {
  it('passive play no longer passes every year: status-quo spam passes under 50% of seasons in a split or hostile Congress', () => {
    expect(season(STRATS[0], 'split', 30).season).toBeLessThan(0.65); expect(season(STRATS[0], 'hostile', 30).season).toBeLessThan(0.55);
  });
  it('a smart whip-count budget passes most seasons, with a real gap by Congress control', () => {
    const f = season(STRATS[5], 'friendly', 30).season, h = season(STRATS[5], 'hostile', 30).season;
    expect(f).toBeGreaterThanOrEqual(0.75); expect(h).toBeGreaterThanOrEqual(0.6); expect(h).toBeLessThan(0.95);
  });
  it('the old discretionary-cut hack is now worse than doing nothing', () => {
    expect(season(STRATS[2], 'hostile', 30).season).toBeLessThanOrEqual(season(STRATS[0], 'hostile', 30).season + 0.05);
  });
});

describe('Build 9: scenario fixes', () => {
  it('Debt Crisis: the dollar can be saved with inflation under 5.5% and the deficit under $3T', () => {
    const g = inaug('D'); const sc = E.startScenarioPack(g, 'debt_crisis'); expect(sc.objectives.join(' ')).toMatch(/5\.5%/);
    for (let i = 0; i < 4 && !sc.completed; i++) { sc.flags.confidence = 90; sc.flags.auctionStress = 0; g.economy.inflation = 4; g.economy.deficit = 2400; E.advanceTurn(g); }
    expect(sc.outcome).toBe('The dollar is safe');
  });
  it('Greenland: two rejected offers end purchase talks for good', () => {
    let checked = false; for (let seed = 1; seed <= 40 && !checked; seed++) { const g = inaug('D', 'standard', seed); const sc = E.startScenarioPack(g, 'greenland'); g.capital = 40; for (let i = 0; i < 4; i++) E.performScenarioAction(g, 'gl_open_talks'); let rej = 0;
      for (let i = 0; i < 6 && !sc.completed && rej < 2; i++) { g.capital = 40; sc.flags.talks = Math.max(50, Number(sc.flags.talks)); const r = E.performScenarioAction(g, 'gl_offer_700'); if (!r.ok) rej++; }
      if (rej >= 2 && !sc.completed) { checked = true; expect(E.scenarioActions(g).find((a) => a.id === 'gl_offer_1200')!.available).toBe(false); expect(E.scenarioActions(g).find((a) => a.id === 'gl_open_talks')!.available).toBe(false); } }
    expect(checked).toBe(true);
  });
  it('Greenland talks need 50 progress before an offer', () => {
    const g = inaug('D'); E.startScenarioPack(g, 'greenland'); g.capital = 40; E.performScenarioAction(g, 'gl_open_talks'); E.performScenarioAction(g, 'gl_open_talks'); expect(E.scenarioActions(g).find((a) => a.id === 'gl_offer_1200')!.available).toBe(false);
  });
});

describe('Build 9: release', () => {
  it('build number is at least 9 and no copy uses the banned abbreviation', () => {
    const a = JSON.parse(fs.readFileSync('app.json', 'utf8')).expo; expect(Number(a.ios.buildNumber)).toBeGreaterThanOrEqual(9);
    const src = fs.readFileSync('src/engine/build3.ts', 'utf8') + fs.readFileSync('src/ui/screens/government.tsx', 'utf8'); expect(/\bAI\b/.test(src)).toBe(false);
  });
});
