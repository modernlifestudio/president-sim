import * as E from '../../src/engine';
for (const party of ['D','R','I'] as const) for (const difficulty of ['accessible','hardcore'] as const) {
  const g = E.inaugurate({ profile: E.defaultProfile(), party, homeState: 'PA', difficulty, seed: 3, fullGameUnlocked: true });
  const odds = E.BILLS3.map(b => E.inspectBill(g, b.id)!.liveOdds).sort((a,b)=>a-b);
  const q = (p:number)=>odds[Math.floor(p*(odds.length-1))];
  console.log(party, difficulty, 'min',odds[0],'p25',q(.25),'med',q(.5),'p75',q(.75),'max',odds[odds.length-1], 'appr', g.approval.toFixed(1), 'unity', g.partyUnity.toFixed(0), 'crel', g.congressRel, 'cap', g.capital, 'funds', g.funds);
}
