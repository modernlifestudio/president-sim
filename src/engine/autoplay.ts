import type { GameState, Effect } from './types';
import { advanceTurn, choose, proposeBill, signBill, vetoBill, issueEO, declareCandidacy, setBudget, fundraise, campaignIn, eventFor } from './core';
import { loadContent } from '../content/loader';
import { swingStates } from './elections';
import { lobby, partyCentre } from './congress';
import { setStateBudget } from './governor';
import { b3, BILLS3, inspectBill, introduceBill, ORDERS3, inspectOrder, signOrder, submitBudget, negotiate, setBudgetDraft, activeWars, warLever, peaceOutlook, previewBudgetProposal, scenarioActions, performScenarioAction, draftMeetingDemands, previewForce, forceAction, OPS_ACTIONS, performOpsAction, previewOpsAction, diplomaticLever, previewDiplomacy, covertOp, previewCovertOp, activePlayerBills } from './build3';
/** Heuristic score of an option's effects for headless playtests. */
export function scoreEffects(effects: Effect[]): number { let s = 0; for (const e of effects) { const w = e.s === 'approval' ? 3 : e.s === 'scandal' ? -0.6 : e.s === 'integrity' ? 0.6 : e.s === 'gdpGrowth' ? 6 : e.s === 'inflation' ? -6 : e.s === 'unemployment' ? -6 : e.s === 'deficitBn' ? -0.03 : e.s === 'capital' ? 1 : e.s === 'stockIndex' ? 0.005 : e.rel ? 0.1 : e.faction ? 0.15 : e.tension ? -0.35 : 0.3; s += e.v * w; } return s; }
/** One autopilot decision pass + advance. Same policy for every difficulty, so difficulty separation comes from the rules. */
export function autoTurn(g: GameState): void {
  for (const p of [...g.inbox]) { const ev = eventFor(p.eventId); if (!ev) continue; let best = 0, bs = -1e9; ev.options.forEach((o, i) => { const s = scoreEffects(o.effects) + (((g.rng.s >>> (i * 3)) & 7) - 3.5) * 0.15; if (s > bs) { bs = s; best = i; } }); choose(g, p.eventId, best); }
  if (g.office === 'president') {
    const pc = partyCentre(g.settings.party);
    for (const b of g.bills.filter((x) => x.stage === 'desk' && x.sponsor !== 'player')) { if (Math.abs(b.position - pc) > 0.6 && g.turn % 3 !== 0) vetoBill(g, b.id); else signBill(g, b.id); }
    autoBuild3(g, pc);
    const db = loadContent(); const fits = db.bills.filter((t) => pc === 0 ? Math.abs(t.position) < 0.3 : Math.sign(t.position) === Math.sign(pc) || Math.abs(t.position) < 0.2);
    if (g.capital >= 12 && g.turn % 6 === 0 && fits.length) proposeBill(g, fits[(g.turn / 6) % fits.length | 0].id);
    for (const b of g.bills.filter((x) => x.sponsor === 'player' && (x.stage === 'house' || x.stage === 'senate'))) { if (g.capital < 4) break; const swing = g.legislators.filter((l) => l.chamber === b.stage && Math.abs(Math.abs(l.ideology - b.position) - 0.45) < 0.1).slice(0, 2); for (const l of swing) lobby(g, b, l.id, g.turn); }
    if (g.capital >= 5 && g.turn % 9 === 0) { const eos = db.eos.filter((e) => pc === 0 || Math.sign(e.position) === Math.sign(pc) || e.position === 0); if (eos.length) issueEO(g, eos[g.turn % eos.length].id); }
    const e = g.economy; if (g.month === 2) { if (e.debtToGdp > 115 && e.unemployment < 6) setBudget(g, { other: g.budget.other - 40, incomeTax: Math.min(42, g.budget.incomeTax + 0.5) }); else if (e.unemployment > 6.5) setBudget(g, { infrastructure: g.budget.infrastructure + 30 }); }
  }
  if (g.office === 'citizen' && g.year % 2 === 0 && g.month === 3) declareCandidacy(g, 'house');
  // Career strategies diverge: House members climb to the Senate first; senators use their national profile to run early; governors win re-election on their record, then run.
  if (g.office === 'representative' && g.year % 4 === 2 && g.month === 3 && g.turn - g.officeSince >= 12) declareCandidacy(g, 'senate');
  if (g.office === 'senator' && g.year % 4 === 3 && g.month === 11 && g.approval > 40) declareCandidacy(g, 'president');
  if (g.office === 'governor' && g.year % 4 === 3 && g.month === 11 && g.elections.filter((e) => e.kind === 'governor' && e.won).length >= 1 && g.approval > 40) declareCandidacy(g, 'president');
  if (g.office === 'governor' && g.month === 1 && g.stateGov) { const sg = g.stateGov; if (sg.balance < 0) setStateBudget(g, { salesTax: sg.salesTax + 0.3, transport: sg.transport - 4 }, g.rng); else if (sg.approval < 50) setStateBudget(g, { education: sg.education + 6 }, g.rng); }
  if (g.office === 'citizen' && g.year % 4 === 3 && g.month === 11 && g.elections.some((x) => x.won) && g.approval > 45) declareCandidacy(g, 'president');
  if ((g.office === 'nominee' || g.office === 'candidate') && g.funds < 4) fundraise(g);
  if (g.office === 'nominee') for (const s of swingStates(g).slice(0, 2)) campaignIn(g, s);
  advanceTurn(g);
}
export function autoplay(g: GameState, turns: number): GameState { for (let i = 0; i < turns && !g.gameOver; i++) autoTurn(g); return g; }

/** Build 3 autopilot: budget cycle + negotiation + CRs, catalog bills/orders, approval ops, diplomacy, covert ops, wars, scenarios. */
export function autoBuild3(g: GameState, pc: number) {
  const s = b3(g); const f = s.fiscal;
  if (f.approvedFy < g.year + 1 && g.month >= 2) {
    if (!f.draft) setBudgetDraft(g, draftMeetingDemands(g));
    const pv = previewBudgetProposal(g, f.draft ?? {});
    if (pv.approvalProbability < 55 && g.capital >= 3) { const order = ['whip_caucus', 'bipartisan_compromise', 'target_swing_senators', 'bully_pulpit'] as const; negotiate(g, order[g.turn % order.length]); }
    if ((g.month >= 5 || pv.approvalProbability >= 60) && (g.turn % 2 === 0 || f.shutdownActive || g.month >= 9)) submitBudget(g);
    if ((g.month === 9 || f.shutdownActive) && f.approvedFy < g.year + 1 && f.crUntilTurn <= g.turn + 1) negotiate(g, 'continuing_resolution');
  }
  if (activePlayerBills(g).length < 2 && g.capital >= 8 && g.turn % 3 === 0) { const cands = BILLS3.filter((b) => (pc === 0 ? Math.abs(b.position) < 0.3 : Math.sign(b.position) === Math.sign(pc) || Math.abs(b.position) < 0.2)); const pickB = cands.map((b) => inspectBill(g, b.id)!).filter((x) => x.canIntroduce).sort((a, b) => b.liveOdds - a.liveOdds)[0]; if (pickB && pickB.liveOdds > 20) introduceBill(g, pickB.id); }
  if (g.capital >= 6 && g.turn % 5 === 0) { const o = ORDERS3[(g.turn / 5 | 0) % ORDERS3.length]; const io = inspectOrder(g, o.id); if (io?.canSign && io.fatigueExtra === 0 && (pc === 0 || Math.sign(o.position) !== -Math.sign(pc) || o.position === 0)) signOrder(g, o.id); }
  const op = OPS_ACTIONS[g.turn % OPS_ACTIONS.length]; const pvo = previewOpsAction(g, op.id); if (pvo?.allowed && g.capital >= 5 && pvo.capital <= 1) performOpsAction(g, op.id);
  if (g.turn % 4 === 1 && g.capital >= 5) { const tgt = g.foreign.filter((x) => x.relation >= 35).sort((a, b) => b.relation - a.relation); for (const t of tgt) { const id = (['trade_deal', 'intel_pact'] as const).find((d) => previewDiplomacy(g, d, t.id).allowed); if (id) { diplomaticLever(g, id, t.id); break; } } }
  if (g.turn % 4 === 3 && g.capital >= 5) { const rival = g.foreign.filter((x) => !x.ally).sort((a, b) => (s.security.tension[b.id] ?? 0) - (s.security.tension[a.id] ?? 0))[0]; if (rival && (s.security.tension[rival.id] ?? 0) > 55 && previewDiplomacy(g, 'summit', rival.id).allowed) diplomaticLever(g, 'summit', rival.id); else if (rival && previewCovertOp(g, 'spy_mission', rival.id).allowed) covertOp(g, 'spy_mission', rival.id); }
  if (g.turn % 37 === 0 && g.capital >= 6) { const ch = g.foreign.find((x) => x.id === 'russia'); if (ch && previewCovertOp(g, 'cyber_attack', ch.id).allowed) covertOp(g, 'cyber_attack', ch.id); }
  { const hot = g.foreign.filter((x) => !x.ally && (s.security.tension[x.id] ?? 0) >= 85 && !activeWars(g).some((w) => w.enemyId === x.id)).sort((a, b) => (s.security.tension[b.id] ?? 0) - (s.security.tension[a.id] ?? 0))[0]; if (hot && g.capital >= 2 && previewForce(g, 'stand_down', hot.id).allowed) forceAction(g, 'stand_down', hot.id); }
  for (const w of activeWars(g)) { if (w.months >= 2 && peaceOutlook(g, w).acceptance >= 45) warLever(g, w.id, 'negotiate_peace'); else if (w.months % 2 === 0) warLever(g, w.id, w.ceasefireTalks < 50 ? 'backchannel_talks' : 'rally_coalition'); else warLever(g, w.id, 'precision_strikes'); if (w.months > 18) warLever(g, w.id, 'unilateral_withdrawal'); }
  if (s.scenario && !s.scenario.completed && g.capital >= 3) { const F = s.scenario.flags; const acts = scenarioActions(g).filter((a) => a.available && !(F.path === 'purchase' && (a.id === 'gl_call_referendum' || a.id === 'gl_influence'))); if (acts.length) performScenarioAction(g, acts[g.turn % acts.length].id); }
}
