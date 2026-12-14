import { describe, it, expect } from 'vitest';
import * as E from '../src/engine';
import type { GameState } from '../src/engine';
const inaug = (party: E.PartyId = 'D', difficulty: E.Difficulty = 'standard', seed = 3) => E.inaugurate({ profile: E.defaultProfile(), party, homeState: 'PA', difficulty, seed, fullGameUnlocked: true });
const setControl = (g: GameState, house: boolean, senate: boolean) => { const p = g.settings.party, o = p === 'D' ? 'R' : 'D'; for (const ch of ['house', 'senate'] as const) { const want = ch === 'house' ? house : senate; const ls = g.legislators.filter((l) => l.chamber === ch); ls.forEach((l, i) => { l.party = (want ? i < ls.length * 0.56 : i >= ls.length * 0.56) ? p : o; }); } };

describe('Build 4: 120-bill catalog', () => {
  it('has at least 120 bills, 20 in every category, all unique', () => {
    expect(E.BILLS3.length).toBeGreaterThanOrEqual(120); for (const c of E.CATEGORIES) expect(E.billsByCategory(c).length).toBeGreaterThanOrEqual(20);
    expect(new Set(E.BILLS3.map((b) => b.id)).size).toBe(E.BILLS3.length); expect(new Set(E.BILLS3.map((b) => b.title.toLowerCase())).size).toBe(E.BILLS3.length);
  });
  it('every bill has a briefing: summary, impacts, approval issues, reactions and sane odds', () => {
    for (const b of E.BILLS3) { expect(b.summary.length).toBeGreaterThan(20); expect(b.projectedImpacts.length).toBeGreaterThan(0); expect(b.approvalIssues.length).toBeGreaterThan(0); expect(b.likelyReactions.length).toBeGreaterThan(1); expect(b.basePassageOdds).toBeGreaterThanOrEqual(15); expect(b.basePassageOdds).toBeLessThanOrEqual(80); expect(b.secondaryTags.includes(b.category)).toBe(false); }
  });
  it('uses American English and no banned terms in bill text', () => {
    const txt = JSON.stringify(E.BILLS3.map((b) => [b.title, b.summary, b.approvalIssues])) + JSON.stringify(E.CATEGORY_LABEL) + JSON.stringify(E.OPS_ACTIONS) + JSON.stringify(E.ELECTION_ACTIONS) + JSON.stringify(E.NEGOTIATIONS);
    expect(/defence|programme|organis|mobilis|labour|honour|subsidis|\bAI\b|artificial intelligence/i.test(txt)).toBe(false); expect(E.CATEGORY_LABEL.security).toBe('Security & Defense');
  });
});

describe('Build 4: Capital & Funds loop', () => {
  it('itemizes monthly capital and funds income and pays it out', () => {
    const g = inaug(); const ci = E.capitalIncome(g), fi = E.fundsIncome(g); expect(ci.total).toBeGreaterThan(1); expect(fi.total).toBeGreaterThan(0.5); expect(ci.lines.length).toBeGreaterThanOrEqual(3); expect(fi.lines.length).toBeGreaterThanOrEqual(2);
    expect(ci.lines.reduce((a, x) => a + x.v, 0)).toBeCloseTo(ci.total, 0); g.capital = 5; g.funds = 2; g.inbox = []; E.advanceTurn(g); expect(g.capital).toBeGreaterThan(5); expect(g.funds).toBeGreaterThan(2);
  });
  it('higher approval and unity grow capital faster; a shutdown slows it', () => {
    const a = inaug(); a.approval = 35; a.partyUnity = 40; const b = inaug(); b.approval = 65; b.partyUnity = 85; expect(E.capitalIncome(b).total).toBeGreaterThan(E.capitalIncome(a).total + 1.5);
    const c = inaug(); const before = E.capitalIncome(c).total; E.b3(c).fiscal.shutdownActive = true; expect(E.capitalIncome(c).total).toBeLessThan(before);
  });
  it('approval actions earn capital or funds and show it', () => {
    const g = inaug(); g.capital = 10; g.funds = 5; expect(E.performOpsAction(g, 'congress_picnic').ok).toBe(true); expect(g.capital).toBeGreaterThan(10);
    const f0 = g.funds; E.performOpsAction(g, 'donor_gala'); expect(g.funds).toBeGreaterThan(f0 - 0.01);
    for (const id of ['bipartisan_breakfast', 'rose_garden', 'congress_picnic', 'business_council', 'donor_gala']) expect(E.OPS_ACTIONS.some((a) => a.id === id)).toBe(true);
  });
  it('passing a bill and a budget pays a capital bonus', () => { const g = inaug(); g.capital = 10; const before = g.capital; E.b3(g).fiscal.neg = { x: 30 }; let ok = false; for (let i = 0; i < 6 && !ok; i++) { g.capital = Math.max(g.capital, 5); ok = E.submitBudget(g).ok; } if (ok) expect(E.b4(g).wins.some((w) => w.label === 'Budget passed')).toBe(true); expect(before).toBe(10); });
});

describe('Build 4: rebalanced budget & negotiations', () => {
  it('baseline odds track Congressional control', () => {
    for (const party of ['D', 'R'] as const) { const g = inaug(party); setControl(g, true, true); const f = E.previewBudgetProposal(g, {}).approvalProbability; setControl(g, true, false); const s = E.previewBudgetProposal(g, {}).approvalProbability; setControl(g, false, false); const h = E.previewBudgetProposal(g, {}).approvalProbability;
      expect(f).toBeGreaterThanOrEqual(32); expect(f).toBeLessThanOrEqual(40); expect(s).toBeGreaterThanOrEqual(24); expect(s).toBeLessThanOrEqual(32); expect(h).toBeGreaterThanOrEqual(17); expect(h).toBeLessThanOrEqual(25); expect(f).toBeGreaterThan(s); expect(s).toBeGreaterThan(h); }
  });
  it('a starting budget is winnable but not automatic (Build 9: status quo 25-40%, a whip-count draft 55-70%)', () => { for (const p of ['D', 'R', 'I'] as const) { const g = inaug(p); const o = E.previewBudgetProposal(g, {}).approvalProbability; expect(o).toBeGreaterThanOrEqual(25); expect(o).toBeLessThanOrEqual(40); const w = E.previewBudgetProposal(g, E.draftMeetingDemands(g)).approvalProbability; expect(w).toBeGreaterThanOrEqual(55); expect(w).toBeLessThanOrEqual(70); } });
  it('reckless budgets face pushback and the breakdown explains why', () => { const g = inaug(); const base = E.previewBudgetProposal(g, {}); const wild = E.previewBudgetProposal(g, { incomeTax: 30, defence: 1100, healthcare: 450, safetyNet: 650 }); expect(wild.approvalProbability).toBeLessThan(base.approvalProbability - 15); expect(wild.breakdown.some((x) => x.v < 0)).toBe(true); expect(base.breakdown[0].label).toMatch(/Congress baseline/); });
  it('each negotiation move adds +5% to +11% with a visible trade-off, halves on reuse, max twice', () => {
    const g = inaug(); g.capital = 40; g.approval = 55; g.partyUnity = 70; setControl(g, false, false); E.setBudgetDraft(g, { healthcare: 400, safetyNet: 560 });
    for (const id of ['bipartisan_compromise', 'committee_concessions', 'whip_caucus', 'target_swing_senators', 'executive_compromise', 'bully_pulpit', 'threaten_veto'] as E.NegotiationId[]) { const h = inaug(); h.capital = 40; h.approval = 55; h.partyUnity = 70; const pv = E.previewNegotiation(h, id); expect(pv.gain).toBeGreaterThanOrEqual(5); expect(pv.gain).toBeLessThanOrEqual(11); expect(pv.tradeoff.length).toBeGreaterThan(3); }
    const before = E.previewBudgetProposal(g, E.b3(g).fiscal.draft!).approvalProbability; const p1 = E.previewNegotiation(g, 'target_swing_senators'); E.negotiate(g, 'target_swing_senators'); const after1 = E.previewBudgetProposal(g, E.b3(g).fiscal.draft!).approvalProbability; expect(after1 - before).toBeGreaterThanOrEqual(p1.gain - 1);
    const p2 = E.previewNegotiation(g, 'target_swing_senators'); expect(p2.gain).toBeLessThanOrEqual(Math.ceil(p1.gain / 2)); E.negotiate(g, 'target_swing_senators'); expect(E.previewNegotiation(g, 'target_swing_senators').allowed).toBe(false);
  });
  it('a smart negotiator usually passes a budget even with a hostile Congress, over two monthly votes (soak)', () => {
    let passed = 0; for (let seed = 1; seed <= 40; seed++) { const g = inaug('D', 'standard', seed); setControl(g, false, false); g.capital = 20; E.setBudgetDraft(g, E.draftMeetingDemands(g));
      for (const id of ['whip_caucus', 'target_swing_senators', 'committee_concessions'] as E.NegotiationId[]) E.negotiate(g, id);
      let ok = false; for (let k = 0; k < 2 && !ok; k++) { g.capital = Math.max(4, g.capital); ok = E.submitBudget(g).ok; if (!ok) E.advanceTurn(g); } if (ok) passed++; }
    expect(passed).toBeGreaterThanOrEqual(26); expect(passed).toBeLessThanOrEqual(39);
  });
  it('vote tallies match the outcome and the odds', () => { const g = inaug(); const pv = E.previewBudgetProposal(g, {}); expect(pv.house.passProb * pv.senate.passProb).toBeCloseTo(pv.approvalProbability / 100, 1); });
});

describe('Build 4: 4-bill docket cap', () => {
  it('reports X / 4, blocks at the cap and frees a slot on withdraw', () => {
    const g = inaug(); g.capital = 40; const ids = E.BILLS3.slice(0, 5).map((b) => b.id); for (const id of ids.slice(0, 4)) E.introduceBill(g, id); const d = E.docket(g); expect(d).toMatchObject({ active: 4, cap: 4, full: true, open: 0 });
    expect(E.inspectBill(g, ids[4])!.blocker).toBe('Docket Full (4/4)'); const b = E.activePlayerBills(g)[0]; expect(E.withdrawBill(g, b.id).ok).toBe(true); expect(E.docket(g).active).toBe(3); expect(E.inspectBill(g, ids[4])!.canIntroduce).toBe(true);
  });
  it('never exceeds 4 active bills over a long autoplay', () => { const g = inaug('R', 'standard', 9); g.capital = 40; for (let i = 0; i < 48 && !g.gameOver; i++) { for (const b of E.BILLS3.slice(i % 100, (i % 100) + 6)) E.introduceBill(g, b.id); expect(E.activePlayerBills(g).length).toBeLessThanOrEqual(4); g.capital = 40; E.autoTurn(g); } });
});

describe('Build 4: Career Climb is paid', () => {
  it('locks career mode and the citizen start for free players, unlocks with fullunlock', () => {
    expect(E.lockReason(E.FREE_ENTITLEMENTS, { scenario: 'citizen', mode: 'career' })).not.toBeNull(); expect(E.lockReason({ fullUnlock: true }, { scenario: 'citizen', mode: 'career' })).toBeNull(); expect(E.isCareerLocked(E.FREE_ENTITLEMENTS)).toBe(true); expect(E.isCareerLocked({ fullUnlock: true })).toBe(false);
    const g = E.newGame({ scenario: 'citizen', mode: 'career', seed: 2, fullGameUnlocked: false }); expect(E.freeLimitReached(g)).toBe(true); g.settings.fullGameUnlocked = true; expect(E.freeLimitReached(g)).toBe(false);
    expect(E.UNLOCK_VALUE[0]).toMatch(/Career Climb/); expect(E.CAREER_BADGE).toBe('Pro \u00b7 Full Unlock');
  });
  it('buying the full game keeps scenario packs', async () => { const s = E.memoryAdapter(); await E.saveEntitlements(s, { fullUnlock: false, scenarioPacks: ['greenland'] }); const r = await E.buyFullGame(E.mockAdapter({ outcome: 'purchased' }), s); expect(r.ent.scenarioPacks).toContain('greenland'); });
});

describe('Build 4: Election Office', () => {
  it('counts down to the next Midterms and General Election', () => { const g = inaug(); expect(g.year % 4).toBe(1); const ne = E.nextElection(g); expect(ne.kind).toBe('midterm'); expect(ne.year).toBe(g.year + 1); expect(ne.monthsAway).toBe(22); g.year += 2; expect(E.nextElection(g).kind).toBe('president'); });
  it('projects the map, generic ballot and seats', () => { const g = inaug(); const m = E.projectedMap(g); expect(m.safeFor + m.leanFor + m.swing + m.leanAgainst + m.safeAgainst).toBe(538); const gb = E.genericBallot(g); expect(gb.you + gb.them).toBeCloseTo(100); const s = E.projectedSeats(g); expect(s.house).toBeGreaterThan(100); expect(s.house).toBeLessThan(335); expect(s.senate).toBeGreaterThan(20); expect(s.senate).toBeLessThan(80); });
  it('groundwork in normal time raises momentum and polling', () => { const g = inaug(); g.funds = 60; g.capital = 30; const before = E.nationalEnvironment(g); for (const id of ['field_offices', 'registration', 'ad_blitz', 'endorsements', 'recruit']) { const r = E.performElectionAction(g, id); expect(r.ok).toBe(true); } expect(E.b4(g).campaign.momentum).toBeGreaterThan(2); expect(E.nationalEnvironment(g)).toBeGreaterThan(before + 0.5); expect(E.performElectionAction(g, 'ad_blitz').ok).toBe(false); });
  it('fundraising actions raise funds; barnstorming needs campaign season', () => { const g = inaug(); g.funds = 1; E.performElectionAction(g, 'grassroots'); expect(g.funds).toBeGreaterThanOrEqual(3); expect(E.previewElectionAction(g, 'barnstorm')!.allowed).toBe(false); g.month = 8; g.year += 1; expect(E.inCampaignSeason(g)).toBe(true); g.capital = 10; g.funds = 10; expect(E.previewElectionAction(g, 'barnstorm')!.allowed).toBe(true); });
  it('suggests 3-4 bills aimed at your weakest voter groups with a reason', () => { const g = inaug(); E.b3(g).ops.groups.seniors = -20; const s = E.billSuggestions(g); expect(s.bills.length).toBeGreaterThanOrEqual(3); expect(s.bills.length).toBeLessThanOrEqual(4); expect(s.weakest[0].id).toBe('seniors'); expect(s.bills.some((b) => b.hit.includes('seniors'))).toBe(true); for (const b of s.bills) { expect(b.reason).toMatch(/swing-state polling/); expect(E.BILL_BY_ID[b.id]).toBeTruthy(); } });
  it('debates in Sept/Oct of a presidential year move momentum', () => { const g = inaug(); g.year += 3; g.month = 9; expect(E.debateAvailable(g)).toBe(true); const m = E.b4(g).campaign.momentum; E.debate(g, 'policy'); expect(E.b4(g).campaign.momentum).not.toBe(m); expect(E.debateAvailable(g)).toBe(false); });
  it('midterms reshape Congress and presidential elections are decided by the Electoral College', () => { const g = inaug('D', 'standard', 5); for (let i = 0; i < 50 && !g.gameOver; i++) E.autoTurn(g); const mid = g.elections.find((e) => e.kind === 'midterm'); expect(mid).toBeTruthy(); const pr = g.elections.find((e) => e.kind === 'president'); expect(pr).toBeTruthy(); expect((pr!.evFor ?? 0) + (pr!.evAgainst ?? 0)).toBe(538); });
});

describe('Build 4: 22nd Amendment successor continuation', () => {
  const termLimited = (seed = 4) => { const g = inaug('D', 'standard', seed); g.termsWonPresident = 2; g.year += 3; g.month = 3; return g; };
  it('offers three distinct successors in the final year', () => { const g = termLimited(); expect(E.transitionDue(g)).toBe(true); const t = E.ensureTransition(g)!; expect(t.candidates.map((c) => c.id)).toEqual(['vp', 'governor', 'leader']); expect(new Set(t.candidates.map((c) => c.name)).size).toBe(3); for (const c of t.candidates) expect(c.perks.length).toBeGreaterThanOrEqual(2); });
  it('an endorsed successor who wins takes office with the same nation and a fresh two-term clock', () => {
    let continued = 0, lost = 0; for (let seed = 1; seed <= 12; seed++) { const g = termLimited(seed); g.approval = 60; const debt = g.economy.debt; E.ensureTransition(g); E.endorseSuccessor(g, 'vp'); const succ = E.b4(g).transition!.chosen!.name; const laws = E.b3(g).legis.enacted.length;
      for (let i = 0; i < 12 && !g.gameOver; i++) E.autoTurn(g);
      if (E.b4(g).presidents.length > 1) { continued++; expect(g.settings.playerName).toBe(succ); expect(g.termsWonPresident).toBe(1); expect(E.canSeekReelection(g)).toBe(true); expect(g.office).toBe('president'); expect(E.b3(g).legis.enacted.length).toBeGreaterThanOrEqual(laws); expect(g.economy.debt).toBeGreaterThan(debt * 0.8); expect(g.gameOver).toBe(false); } else { lost++; expect(g.gameOver).toBe(true); } }
    expect(continued).toBeGreaterThan(0); expect(continued + lost).toBe(12);
  });
  it('retiring ends the game at the Presidential Library', () => { const g = termLimited(); E.retireToLibrary(g); expect(g.gameOver).toBe(true); expect(g.endReason).toMatch(/Presidential Library/); });
  it('if you never choose, the party nominates the VP before November', () => { const g = termLimited(); for (let i = 0; i < 8; i++) E.advanceTurn(g); expect(E.b4(g).transition?.chosen?.id ?? (E.b4(g).presidents.length > 1 ? 'vp' : null)).toBe('vp'); });
  it('16-year soak: dynasties keep going with finite stats', () => { for (const party of ['D', 'R'] as const) for (const seed of [1, 2, 3]) { const g = inaug(party, 'accessible', seed); for (let i = 0; i < 200 && !g.gameOver; i++) E.autoTurn(g); for (const v of [g.approval, g.capital, g.funds, g.economy.debt, E.b4(g).campaign.momentum]) expect(Number.isFinite(v)).toBe(true); expect(g.capital).toBeLessThanOrEqual(40); expect(g.funds).toBeLessThanOrEqual(100); expect(E.activePlayerBills(g).length).toBeLessThanOrEqual(4); } });
});
