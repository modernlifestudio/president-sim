import * as E from '../../src/engine';
for (const party of ['D','R','I'] as const) for (const difficulty of ['accessible','standard','hardcore'] as const) {
  const res: string[] = [];
  for (let seed = 1; seed <= 6; seed++) {
    const g = E.inaugurate({ profile: E.defaultProfile(), party, homeState: 'PA', difficulty, seed, fullGameUnlocked: true });
    const pv = E.previewBudgetProposal(g, {});
    const h = E.control(g,'house'), s = E.control(g,'senate');
    res.push(pv.approvalProbability + '(' + Math.round(pv.house.passProb*100) + '/' + Math.round(pv.senate.passProb*100) + ' H' + h.D+'-'+h.R+' S'+s.D+'-'+s.R+' cap'+g.capital+' f'+g.funds.toFixed(1)+')');
  }
  console.log(party, difficulty, res.join(' '));
}
