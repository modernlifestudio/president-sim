import type { Budget, Economy } from './types';
import { type Rng, gauss, clamp } from './rng';
export const BASE_BUDGET: Budget = { incomeTax: 37, corporateTax: 21, capitalGainsTax: 20, payrollTax: 15.3, tariffs: 3, excise: 1, defence: 850, healthcare: 300, education: 80, infrastructure: 150, socialSecurity: 1450, medicare: 870, medicaid: 620, welfare: 450, other: 900 };
export const METRIC_LABELS: Record<string, [string, string]> = {
  gdp: ['GDP', 'Total annual output of the economy, in trillions of dollars.'], gdpGrowth: ['GDP growth', 'Annualised real growth. Around 2% is normal; below 0% means contraction.'],
  inflation: ['Inflation', 'Yearly rise in prices. The Federal Reserve targets 2%.'], unemployment: ['Unemployment', 'Share of the labour force looking for work. About 4% is considered full employment.'],
  debt: ['Federal debt', 'Debt held by the public, trillions.'], debtToGdp: ['Debt-to-GDP', 'Debt compared with the size of the economy. Higher means more interest costs and less room in a crisis.'],
  deficit: ['Deficit', 'Spending minus revenue this year, billions.'], revenue: ['Revenue', 'Federal tax receipts per year, billions.'], expenditure: ['Expenditure', 'Federal outlays per year including interest, billions.'],
  treasury10y: ['10-year Treasury yield', 'What markets charge to lend to the government. Rises with Fed rates and debt worries.'], fedRate: ['Fed funds rate', 'Set independently by the Federal Reserve to steer inflation and jobs. You cannot set it.'],
  consumerConf: ['Consumer confidence', 'How optimistic households feel (100 = neutral).'], businessConf: ['Business confidence', 'How optimistic firms feel about investing (100 = neutral).'],
  householdIncome: ['Median household income', 'Typical household income, thousands of dollars.'], wageGrowth: ['Wage growth', 'Yearly change in average pay. Above inflation means real gains.'],
  productivity: ['Productivity growth', 'Output per hour worked; the long-run driver of living standards.'], manufacturing: ['Manufacturing index', 'Factory activity (50 = flat, above 50 = expanding).'],
  housingAfford: ['Housing affordability', 'Index where 100 is the long-run average; lower is less affordable.'], stockIndex: ['Stock market', 'Broad stock index level.'],
  energyPrice: ['Oil price', 'Dollars per barrel; feeds into petrol prices and inflation.'], tradeBalance: ['Trade balance', 'Exports minus imports, billions per year.'], creditRating: ['Credit rating', 'Agency rating of US government debt.'],
};
export const RATINGS = ['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A'];
export function initialEconomy(): Economy {
  return { gdp: 29, gdpGrowth: 2.1, inflation: 2.8, unemployment: 4.2, debt: 30, debtToGdp: 103, deficit: 1800, revenue: 5000, expenditure: 6800, interest: 950, treasury10y: 4.3, fedRate: 4.25,
    consumerConf: 100, businessConf: 100, householdIncome: 81, wageGrowth: 3.8, productivity: 1.6, manufacturing: 50, housingAfford: 80, stockIndex: 6000, energyPrice: 75, tradeBalance: -900, creditRating: 'AA+', cycle: 0, shock: 0, expectedInflation: 2.6 };
}
export function revenueOf(b: Budget, gdpT: number): number {
  const g = gdpT * 1000; // billions
  const inc = g * 0.085 * (b.incomeTax / 37) * (1 - 0.15 * ((b.incomeTax - 37) / 37));
  const corp = g * 0.016 * (b.corporateTax / 21) * (1 - 0.1 * ((b.corporateTax - 21) / 21));
  const cg = g * 0.006 * (b.capitalGainsTax / 20) * (1 - 0.3 * Math.max(0, (b.capitalGainsTax - 20) / 20));
  const pay = g * 0.059 * (b.payrollTax / 15.3); const tar = g * 0.003 * (b.tariffs / 3) * (1 - 0.02 * b.tariffs); const exc = g * 0.004 * b.excise;
  return inc + corp + cg + pay + tar + exc;
}
export function programSpend(b: Budget): number { return b.defence + b.healthcare + b.education + b.infrastructure + b.socialSecurity + b.medicare + b.medicaid + b.welfare + b.other; }
/** Fed reaction function (Taylor-style rule). Independent of the player. */
export function fedTarget(e: Economy): number { const gap = (4.2 - e.unemployment) * 2; return clamp(2.5 + e.inflation + 0.5 * (e.inflation - 2) + 0.5 * gap - 2, 0, 12); }
export interface EconMods { volatility: number; pressureOnFed: number; tariffShock: number }
/** One month of economic simulation. Annual flows; stocks updated by 1/12. */
export function stepEconomy(e: Economy, b: Budget, rng: Rng, m: EconMods, prevDeficit: number): Economy {
  const n = { ...e };
  n.cycle = clamp(e.cycle * 0.96 + gauss(rng) * 0.12 * m.volatility, -3, 2.5);
  n.shock = e.shock * 0.85;
  const rev = revenueOf(b, e.gdp) * (1 + (e.gdpGrowth - 2) * 0.012);
  n.interest = e.debt * 1000 * (0.6 * e.treasury10y + 0.4 * e.fedRate) / 100 * 0.78;
  const autoStab = Math.max(0, e.unemployment - 4.2) * 60;
  n.expenditure = programSpend(b) + n.interest + autoStab; n.revenue = rev; n.deficit = n.expenditure - n.revenue;
  const fiscalImpulse = clamp((n.deficit - prevDeficit) / (e.gdp * 1000) * 100 * 0.5, -1.5, 1.5);
  const realRate = e.fedRate - e.inflation; const rateDrag = (realRate - 0.8) * 0.35;
  const taxDrag = ((b.corporateTax - 21) * 0.02 + (b.incomeTax - 37) * 0.015 + (b.capitalGainsTax - 20) * 0.01);
  const tariffDrag = Math.max(0, b.tariffs - 3) * 0.06 + m.tariffShock;
  const energyDrag = (e.energyPrice - 75) * 0.01; const investBoost = (b.infrastructure - 150) / 150 * 0.25 + (b.education - 80) / 80 * 0.1;
  const confidence = ((e.consumerConf - 100) + (e.businessConf - 100)) * 0.01;
  const target = 1.9 + n.cycle + fiscalImpulse - rateDrag - taxDrag - tariffDrag - energyDrag + investBoost + confidence + n.shock;
  n.gdpGrowth = clamp(e.gdpGrowth * 0.7 + target * 0.3, -9, 9);
  n.gdp = e.gdp * (1 + n.gdpGrowth / 100 / 12);
  const outputGap = n.gdpGrowth - 1.9;
  n.expectedInflation = clamp(e.expectedInflation * 0.97 + e.inflation * 0.03, 0, 10);
  const infTarget = n.expectedInflation + outputGap * 0.35 + (e.energyPrice - 75) * 0.02 + Math.max(0, b.tariffs - 3) * 0.12 + m.tariffShock * 0.5 - (e.fedRate - 3.5) * 0.08;
  n.inflation = clamp(e.inflation * 0.88 + infTarget * 0.12 + gauss(rng) * 0.05 * m.volatility, -2, 15);
  n.unemployment = clamp(e.unemployment + (4.2 - 0.45 * outputGap - e.unemployment) * 0.08, 2.5, 18);
  n.fedRate = clamp(e.fedRate + clamp(fedTarget(n) - e.fedRate, -0.25, 0.25) * 0.5, 0, 12);
  n.debt = e.debt + n.deficit / 1000 / 12; n.debtToGdp = n.debt / n.gdp * 100;
  const rIdx = RATINGS.indexOf(e.creditRating);
  if (n.debtToGdp > 125 + rIdx * 10 && rIdx < RATINGS.length - 1) n.creditRating = RATINGS[rIdx + 1];
  else if (n.debtToGdp < 85 && rIdx > 0) n.creditRating = RATINGS[rIdx - 1];
  const risk = Math.max(0, n.debtToGdp - 100) * 0.02 + RATINGS.indexOf(n.creditRating) * 0.15 + m.pressureOnFed * 0.3;
  n.treasury10y = clamp(e.treasury10y * 0.85 + (0.55 * n.fedRate + 1.6 + n.expectedInflation * 0.25 + risk) * 0.15, 0.3, 14);
  n.consumerConf = clamp(e.consumerConf * 0.9 + (100 + (n.gdpGrowth - 2) * 4 - (n.inflation - 2) * 4 - (n.unemployment - 4.2) * 3) * 0.1, 40, 140);
  n.businessConf = clamp(e.businessConf * 0.9 + (100 + (n.gdpGrowth - 2) * 5 - taxDrag * 20 - tariffDrag * 20 - m.pressureOnFed * 5) * 0.1, 40, 140);
  n.wageGrowth = clamp(e.wageGrowth * 0.92 + (n.inflation * 0.7 + (5 - n.unemployment) * 0.5 + n.productivity * 0.5) * 0.08, -3, 12);
  n.householdIncome = e.householdIncome * (1 + (n.wageGrowth - n.inflation * 0.5) / 100 / 12);
  n.productivity = clamp(e.productivity * 0.98 + (1.4 + investBoost) * 0.02, -1, 4);
  n.manufacturing = clamp(e.manufacturing * 0.8 + (50 + outputGap * 2.5 - tariffDrag * 3 + (b.tariffs > 6 ? 1 : 0)) * 0.2, 35, 65);
  n.housingAfford = clamp(e.housingAfford * 0.97 + (100 - (n.treasury10y - 3) * 6 - (n.inflation - 2) * 2 + (b.welfare - 450) / 50) * 0.03, 30, 140);
  n.stockIndex = Math.max(500, e.stockIndex * (1 + (n.gdpGrowth * 0.6 - (n.treasury10y - 4) * 1.2 + (n.businessConf - 100) * 0.1 + gauss(rng) * 3 * m.volatility) / 100 / 12 * 3));
  n.energyPrice = clamp(e.energyPrice * 0.97 + 75 * 0.03 + gauss(rng) * 2 * m.volatility, 20, 200);
  n.tradeBalance = clamp(e.tradeBalance * 0.95 + (-900 + (b.tariffs - 3) * 25 - outputGap * 40) * 0.05, -2000, 300);
  return n;
}
export function forecast(e: Economy, b: Budget): { growth: number; deficit: number; inflation: number } {
  const rev = revenueOf(b, e.gdp); const exp = programSpend(b) + e.interest; return { growth: e.gdpGrowth * 0.6 + 1.9 * 0.4, deficit: exp - rev, inflation: e.inflation * 0.7 + 2.3 * 0.3 };
}
