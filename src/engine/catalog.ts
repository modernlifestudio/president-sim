// Build 3 legislative and executive catalog: 6 categories, primary impact decides the category.
// Effects use the content token format ("approval+2 gdpGrowth+0.1"). "pillar" tokens are lasting target shifts for cyber/intel/stability while the law/order stands.
export type PolicyCategory = 'economy' | 'security' | 'business' | 'technology' | 'society' | 'energy';
export const CATEGORY_LABEL: Record<PolicyCategory, string> = { economy: 'Economy & Tax', security: 'Security & Defense', business: 'Business & Trade', technology: 'Tech & Cyber', society: 'Society & Rights', energy: 'Energy & Infrastructure' };
export const CATEGORIES: PolicyCategory[] = ['economy', 'security', 'business', 'technology', 'society', 'energy'];
// [id, title, category, secondaryTags, position(-1 prog..+1 cons), costBn/yr, revenueBn/yr, effects, pillar, summary, approvalIssues(;)]
export type BillRow = [string, string, PolicyCategory, PolicyCategory[], number, number, number, string, string, string, string];
import { BILL_ROWS_4 } from './catalog4';
import { BILL_ROWS_10 } from './catalog10';
const BASE_BILL_ROWS: BillRow[] = [
  // Economy & Tax (9)
  ['cb-middle-tax','Middle-Class Tax Relief Act','economy',[],0.25,0,-160,'approval+3 consumerConf+3 gdpGrowth+0.12 inflation+0.1','','Cuts income tax for households earning under $150k.','Deficit hawks object to lost revenue;Seen as pre-election giveaway'],
  ['cb-fair-share','Billionaire Fair Share Act','economy',['society'],-0.55,0,120,'approval+2 businessConf-4 stockIndex-80 fac.donors-5','','Minimum tax on fortunes above $1bn.','Donors and Wall Street furious;Capital flight warnings'],
  ['cb-balanced','Balanced Budget Framework Act','economy',[],0.55,-180,0,'approval-2 businessConf+3 gdpGrowth-0.1 inflation-0.15','','Caps discretionary growth and sets a ten-year path to balance.','Cuts hit popular programs;Progressives revolt'],
  ['cb-tax-simplify','Tax Code Simplification Act','economy',['business'],0.15,0,-40,'approval+2 businessConf+3 integrity+1','','Collapses brackets and ends dozens of loopholes.','Lobbyists defend their carve-outs'],
  ['cb-child-credit','Child Tax Credit Restoration Act','economy',['society'],-0.35,0,-110,'approval+3 consumerConf+2 inflation+0.08','','Restores a monthly child tax credit for working families.','Cost concerns;Work requirement fight'],
  ['cb-debt-commission','Fiscal Responsibility Commission Act','economy',[],0.1,-60,20,'businessConf+2 approval+1 congressRel+2','','Bipartisan commission with fast-track deficit votes.','Seen as kicking the can'],
  ['cb-wage','Fair Wage Act','economy',['society'],-0.45,4,0,'approval+2 fac.labor+5 businessConf-3 inflation+0.1 unemployment+0.05','','Raises the federal minimum wage in steps.','Small business pushback;Job-loss warnings'],
  ['cb-housing-supply','Housing Supply and Affordability Act','economy',['energy'],-0.1,35,0,'housingAfford+5 approval+2 gdpGrowth+0.05','','Grants to cities that zone for more homes.','Local control objections'],
  ['cb-anti-inflation','Price Stability and Supply Act','economy',['business'],0.05,10,0,'inflation-0.25 approval+1 consumerConf+2','','Targets bottlenecks in food, freight and medicine.','Critics call it window dressing'],
  // Security & Defense (9)
  ['cb-ndaa','National Defense Authorization Act','security',[],0.2,45,0,'stability+3 intel+2 approval+1','stability+3 intel+2','Annual defense authorization with readiness upgrades.','Spending hawks vs doves'],
  ['cb-intel-reform','Intelligence Modernization Act','security',['technology'],0.1,18,0,'intel+6 approval+0.5','intel+6','New collection platforms and analyst corps.','Civil liberties groups uneasy'],
  ['cb-border','Border Security and Asylum Reform Act','security',['society'],0.35,25,0,'approval+1 stability+2 fac.activists-2','stability+2','More agents, faster asylum hearings.','Immigrant advocates oppose'],
  ['cb-arctic','Arctic Security Initiative Act','security',['energy'],0.25,22,0,'stability+2 rel.russia-4','stability+3','Icebreakers, northern bases and Arctic patrols.','Cost overruns feared'],
  ['cb-nato-commit','Allied Commitments Act','security',['business'],-0.05,8,0,'stability+3 rel.eu+6 rel.uk+5 rel.russia-5','stability+3','Locks in treaty commitments and joint exercises.','Isolationists object'],
  ['cb-veterans','Veterans Care Guarantee Act','security',['society'],0,30,0,'approval+3 fac.activists+1','','Guarantees timely VA care and mental health support.','Price tag'],
  ['cb-war-powers','War Powers Accountability Act','security',['society'],-0.3,0,0,'approval+1 congressRel+5 integrity+3 capital-2','','Requires congressional votes for sustained deployments.','Limits your own freedom of action'],
  ['cb-counterterror','Homeland Counterterrorism Act','security',['technology'],0.3,14,0,'stability+4 intel+3 approval+1','stability+2 intel+2','Expands joint terrorism task forces.','Surveillance fears'],
  ['cb-shipbuilding','Naval Shipbuilding Act','security',['business'],0.3,35,0,'manufacturing+2 stability+2 approval+1','stability+2','Builds new frigates and submarines in US yards.','Cost and slow delivery'],
  // Business & Trade (9)
  ['cb-reciprocal-trade','Reciprocal Trade Act','business',['economy'],0.4,0,60,'manufacturing+1.5 inflation+0.25 rel.china-8 businessConf-2','','Matches foreign tariffs dollar for dollar.','Price rises at the store;Trade war risk'],
  ['cb-small-biz','Main Street Small Business Act','business',['economy'],0.1,15,0,'approval+2 businessConf+4 unemployment-0.05','','Cheaper credit and less paperwork for small firms.','Big business wants in too'],
  ['cb-antitrust','Competition Restoration Act','business',['technology'],-0.35,3,0,'approval+2 businessConf-3 stockIndex-60 integrity+2','','Tougher merger rules for dominant firms.','Tech and pharma lobby hard'],
  ['cb-free-trade-allies','Allied Free Trade Act','business',['security'],0.05,0,-15,'gdpGrowth+0.12 stability+2 rel.uk+6 rel.japan+5 fac.labor-3','stability+2','Tariff-free trade with close allies.','Unions fear lost jobs'],
  ['cb-reshoring','Made in America Reshoring Act','business',['security'],0.15,40,0,'manufacturing+3 approval+2 stability+1','stability+1','Tax credits to bring supply chains home.','Corporate welfare charges'],
  ['cb-deregulate','Regulatory Relief Act','business',['economy'],0.5,-5,0,'businessConf+5 gdpGrowth+0.08 fac.activists-4 approval-1','','Sunsets hundreds of federal rules.','Environmental and consumer groups object'],
  ['cb-pro','Worker Organizing Act','business',['society'],-0.55,0,0,'fac.labor+6 businessConf-4 approval+1','','Makes it easier to form a union.','Business lobby all-out opposition'],
  ['cb-export','Export Promotion Act','business',[],0.05,6,0,'gdpGrowth+0.05 manufacturing+1 approval+0.5','','New export finance and trade missions.','Minor'],
  ['cb-farm','Farm Security Act','business',['society'],0.2,28,0,'approval+2 fac.populists+3','','Crop insurance and rural broadband for farm states.','Subsidy critics'],
  // Tech & Cyber (9)
  ['cb-cyber-shield','National Cyber Shield Act','technology',['security'],0,20,0,'cyber+8 approval+1','cyber+8','Hardens grids, hospitals and water systems.','Utility costs'],
  ['cb-chips','Domestic Chips and Science Act','technology',['business'],-0.05,50,0,'manufacturing+2 gdpGrowth+0.1 cyber+2','cyber+2','Builds semiconductor fabs at home.','Corporate subsidy concerns'],
  ['cb-model-safety','Frontier Model Safety Act','technology',['society'],-0.2,5,0,'approval+2 businessConf-2 cyber+2','cyber+2','Testing rules for frontier computing models.','Tech lobby warns of lost edge'],
  ['cb-privacy','American Data Privacy Act','technology',['society'],-0.25,2,0,'approval+3 businessConf-2','','National data privacy rights.','Ad industry opposes'],
  ['cb-kids-online','Kids Online Safety Act','technology',['society'],0,2,0,'approval+3','','Duty of care for platforms used by children.','Free speech concerns'],
  ['cb-quantum','Quantum and Encryption Readiness Act','technology',['security'],0.05,12,0,'cyber+4 intel+3','cyber+3 intel+2','Upgrades federal encryption before quantum attacks.','Little public interest'],
  ['cb-broadband','Rural Broadband Act','technology',['energy'],-0.1,25,0,'approval+2 gdpGrowth+0.04','','Connects every rural home by 2032.','Waste worries'],
  ['cb-cyber-workforce','Cyber Workforce Act','technology',['security'],-0.05,9,0,'cyber+4 unemployment-0.03','cyber+3','Trains 100,000 cyber defenders.','Slow to pay off'],
  ['cb-platform-liability','Platform Accountability Act','technology',['society'],0.3,0,0,'approval+1 businessConf-2 media+2','','Ends blanket liability shields for platforms.','Tech giants fight back'],
  // Society & Rights (9)
  ['cb-health-expand','Affordable Care Expansion Act','society',['economy'],-0.45,90,0,'approval+2 fac.activists+4','','Expands subsidized health coverage.','Cost;Government takeover attacks'],
  ['cb-drug-cap','Prescription Price Cap Act','society',['business'],-0.15,-20,0,'approval+4 businessConf-1','','Caps insulin and common drug prices.','Pharma lobby'],
  ['cb-background','Background Check Act','society',['security'],-0.35,1,0,'approval+2 fac.activists+2','','Universal background checks for gun sales.','Gun rights groups mobilize'],
  ['cb-dreamers','Dreamers Pathway Act','society',[],-0.4,5,8,'approval+1 fac.activists+3','','Path to citizenship for those brought as children.','Amnesty attacks'],
  ['cb-policing','Safer Streets Policing Act','society',['security'],0.2,15,0,'approval+1 stability+2','stability+1','Funds 50,000 officers and training.','Reform advocates split'],
  ['cb-sentencing','Sentencing Reform Act','society',[],-0.2,-3,0,'approval+1 integrity+1','','Ends some mandatory minimums.','Soft-on-crime attacks'],
  ['cb-school-choice','School Choice Opportunity Act','society',[],0.45,10,0,'fac.activists+2 approval+0.5','','Federal tax credit scholarships.','Teachers unions oppose'],
  ['cb-teacher-pay','Teacher Pay and Classrooms Act','society',['economy'],-0.35,25,0,'approval+2','','Raises teacher pay in high-need schools.','Federal overreach claims'],
  ['cb-ss-solvency','Social Security Solvency Act','society',['economy'],-0.1,-40,60,'approval+2 businessConf-1','','Keeps Social Security paying in full for 75 years.','Payroll tax rise unpopular with some'],
  // Energy & Infrastructure (9)
  ['cb-infra','Rebuild America Infrastructure Act','energy',['economy'],-0.3,120,0,'approval+2 gdpGrowth+0.18 manufacturing+1 unemployment-0.08','stability+1','Roads, bridges, ports and rail.','Deficit worries'],
  ['cb-clean-energy','Clean Energy Investment Act','energy',['economy'],-0.45,60,0,'gdpGrowth+0.05 energyPrice-2 fac.activists+3','','Tax credits for wind, solar and storage.','Fossil states object'],
  ['cb-energy-prod','American Energy Production Act','energy',['business'],0.45,-5,10,'energyPrice-5 approval+1 fac.activists-3','','Opens federal lands and speeds permits.','Climate groups furious'],
  ['cb-grid','Grid Resilience Act','energy',['technology'],0,30,0,'cyber+3 stability+2 energyPrice-1','cyber+2 stability+1','Hardens the power grid against storms and hackers.','Cost'],
  ['cb-nuclear','Advanced Nuclear Act','energy',['technology'],0.15,18,0,'energyPrice-2 gdpGrowth+0.03 stability+1','','Fast-tracks small modular reactors.','Safety fears'],
  ['cb-permitting','Permitting Reform Act','energy',['business'],0.25,0,0,'businessConf+3 gdpGrowth+0.05 fac.activists-2','','Two-year cap on environmental reviews.','Environmental groups object'],
  ['cb-water','Clean Water and Pipes Act','energy',['society'],-0.2,20,0,'approval+2','','Replaces lead pipes nationwide.','Cost'],
  ['cb-rail','High-Speed Rail Act','energy',['economy'],-0.4,40,0,'approval+1 gdpGrowth+0.04','','Funds three high-speed rail corridors.','Boondoggle attacks'],
  ['cb-critical-minerals','Critical Minerals Security Act','energy',['security'],0.2,15,0,'manufacturing+1 stability+2 rel.china-3','stability+2','Secures domestic rare-earth supply chains.','Mining opposition'],
];
export const BILL_ROWS: BillRow[] = [...BASE_BILL_ROWS, ...BILL_ROWS_4, ...BILL_ROWS_10];
// [id, title, category, secondaryTags, position, effects, pillar, legalStrength 0..1, summary, approvalIssues]
export type OrderRow = [string, string, PolicyCategory, PolicyCategory[], number, string, string, number, string, string];
import { ORDER_ROWS_5 } from './catalog5';
const BASE_ORDER_ROWS: OrderRow[] = [
  ['xo-hiring-freeze','Federal Hiring Freeze','economy',[],0.4,'deficitBn-12 approval-0.5 fac.labor-3','',0.85,'Freezes civilian federal hiring.','Unions object'],
  ['xo-student-debt','Student Debt Relief Order','economy',['society'],-0.6,'approval+2 fac.activists+4 deficitBn+30','',0.35,'Cancels some federal student debt.','Legal challenge likely;Cost'],
  ['xo-price-gouging','Price Gouging Crackdown Order','economy',['business'],-0.2,'inflation-0.1 approval+2 businessConf-1','',0.6,'Directs agencies to pursue price gouging.','Business calls it overreach'],
  ['xo-procurement','Buy American Procurement Order','economy',['business'],0.1,'manufacturing+1 approval+1 inflation+0.05','',0.8,'Raises US content rules in federal contracts.','Allies complain'],
  ['xo-waste','Government Efficiency Directive','economy',[],0.3,'deficitBn-8 integrity+1','',0.85,'Audits every agency for waste.','Workers anxious'],
  ['xo-cyber-ci','Critical Infrastructure Cyber Order','technology',['security'],0,'cyber+6','cyber+4',0.9,'Mandatory cyber standards for pipelines and utilities.','Industry compliance costs'],
  ['xo-automation-gov','Federal Automated Systems Order','technology',['society'],-0.1,'cyber+2 approval+1','cyber+1',0.85,'Safety testing for automated systems bought by government.','Tech pushback'],
  ['xo-zero-trust','Zero-Trust Federal Networks Order','technology',['security'],0,'cyber+4 intel+1','cyber+3',0.95,'Moves federal IT to zero-trust security.','Little'],
  ['xo-data-broker','Foreign Data Broker Ban','technology',['security'],0.1,'intel+2 cyber+2 rel.china-4','intel+1',0.7,'Bars sale of US data to adversaries.','Business costs'],
  ['xo-app-ban','Adversary App Restriction Order','technology',['security'],0.3,'cyber+3 approval-1 rel.china-6','cyber+2',0.5,'Restricts apps controlled by adversaries.','Free speech challenge'],
  ['xo-border-emergency','Border Emergency Declaration','security',['society'],0.6,'approval+1 stability+1 fac.activists-3','stability+1',0.45,'Declares a border emergency and redirects funds.','Lawsuits;Overreach claims'],
  ['xo-intel-sharing','Allied Intelligence Directive','security',[],0,'intel+4 stability+1 rel.uk+3','intel+2',0.9,'Expands sharing with Five Eyes partners.','Privacy concerns'],
  ['xo-readiness','Force Readiness Order','security',[],0.2,'stability+2 deficitBn+10','stability+2',0.85,'Surges maintenance and training.','Cost'],
  ['xo-sanctions-auth','Sanctions Enforcement Order','security',['business'],0.2,'stability+1 rel.russia-6','',0.85,'Tightens enforcement of existing sanctions.','Business friction'],
  ['xo-cbrn','Biodefense Preparedness Order','security',['society'],-0.05,'stability+2 approval+1','stability+1',0.9,'Stockpiles and pandemic early warning.','Little'],
  ['xo-tariff','Emergency Tariff Proclamation','business',['economy'],0.5,'manufacturing+1 inflation+0.3 rel.china-8 businessConf-3','',0.6,'Imposes tariffs under emergency powers.','Price rises;Trade war'],
  ['xo-dereg','Regulatory Pause Order','business',['economy'],0.5,'businessConf+4 fac.activists-3','',0.7,'Freezes new federal regulations.','Consumer groups object'],
  ['xo-supply','Supply Chain Resilience Order','business',['security'],0,'manufacturing+1 stability+1','stability+1',0.9,'Maps and diversifies critical supply chains.','Little'],
  ['xo-noncompete','Noncompete Limits Order','business',['society'],-0.3,'approval+1 businessConf-2','',0.55,'Limits noncompete clauses in federal contracts.','Business lawsuits'],
  ['xo-trade-mission','Trade Mission Directive','business',[],0,'gdpGrowth+0.03 rel.india+3 rel.japan+2','',0.95,'Cabinet-led trade missions abroad.','Little'],
  ['xo-climate','Federal Clean Power Directive','energy',['society'],-0.5,'energyPrice+1 fac.activists+3','',0.55,'Clean power standard for federal buildings.','Fossil states sue'],
  ['xo-drill','Federal Lands Energy Order','energy',['business'],0.5,'energyPrice-2 fac.activists-3','',0.7,'Opens federal lands to new leases.','Climate lawsuits'],
  ['xo-spr','Strategic Petroleum Release','energy',['economy'],0,'energyPrice-4 approval+1 stability-1','',0.95,'Releases oil from the strategic reserve.','Depletes reserve'],
  ['xo-grid-emergency','Grid Emergency Order','energy',['technology'],0.05,'cyber+2 stability+1','cyber+1',0.8,'Emergency upgrades for the most vulnerable grids.','Utility costs'],
  ['xo-infra-fast','Infrastructure Fast-Track Order','energy',['business'],0.2,'gdpGrowth+0.03 businessConf+2 fac.activists-1','',0.75,'Fast-tracks federal project reviews.','Environmental suits'],
  ['xo-ethics','Executive Branch Ethics Order','society',[],0,'integrity+5 scandal-4 approval+1','',0.95,'Bans lobbying by departing officials.','Staff grumble'],
  ['xo-voting','Voting Access Order','society',[],-0.4,'approval+1 fac.activists+3','',0.6,'Directs agencies to aid voter registration.','Partisan attacks'],
  ['xo-religious','Religious Liberty Order','society',[],0.4,'fac.activists+2 approval+0.5','',0.65,'Protects faith groups in federal grants.','Civil rights groups object'],
  ['xo-police-standards','Police Standards Order','society',['security'],-0.2,'approval+1 stability+1','',0.75,'Federal use-of-force standards.','Police unions object'],
  ['xo-opioids','Opioid Emergency Order','society',['security'],0,'approval+2 stability+1','',0.9,'Declares opioids a public health emergency.','Little'],
  ['xo-housing','Federal Land for Housing Order','society',['energy'],-0.1,'housingAfford+2 approval+1','',0.85,'Releases surplus federal land for homes.','Local objections'],
  ['xo-veterans-jobs','Veterans Hiring Order','society',['security'],0,'approval+1 unemployment-0.02','',0.95,'Prioritizes veterans in federal hiring.','Little'],
];
export const ORDER_ROWS: OrderRow[] = [...BASE_ORDER_ROWS, ...ORDER_ROWS_5];
