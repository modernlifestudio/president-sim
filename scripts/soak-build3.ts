import * as E from '../src/engine';
const rows: string[] = []; let crashes = 0;
for (let seed = 1; seed <= 20; seed++) for (const party of ['D', 'R'] as const) {
  try { const g = E.newGame({ scenario: 'president', mode: 'sandbox', seed, party }); E.autoplay(g, 120); const s = E.b3(g); const e = g.economy;
    const nan = JSON.stringify(g).includes('null') && Object.values(e).some((v) => typeof v === 'number' && !Number.isFinite(v));
    rows.push([seed, party, g.year, Math.round(g.approval), e.inflation.toFixed(1), e.unemployment.toFixed(1), e.debtToGdp.toFixed(0), Math.round(e.deficit), g.stats.lawsPassed, s.legis.enacted.length, g.stats.eos, g.stats.shutdowns, s.security.wars.length, Math.round(g.cyber), Math.round(g.intel), Math.round(g.stability), s.fiscal.approvedFy, nan ? 'NAN' : 'ok'].join('\t'));
  } catch (err) { crashes++; rows.push('CRASH ' + seed + party + ' ' + (err as Error).message); } }
console.log('seed\tP\tyear\tappr\tinfl\tunemp\tdebt%\tdeficit\tlaws\tcatLaws\tEOs\tshutdn\twars\tcyber\tintel\tstab\tapprovedFy\tfinite'); console.log(rows.join('\n')); console.log('crashes', crashes);
