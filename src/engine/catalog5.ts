// Build 5: 40 additional executive orders (12 per category, 72 total).
import type { OrderRow } from './catalog';
export const ORDER_ROWS_5: OrderRow[] = [
  // Economy & Tax (+7)
  ['xo-payment-pause','Student Loan Payment Pause Extension','economy',['society'],-0.45,'approval+1.5 consumerConf+1 deficitBn+15 fac.progressives+3','',0.5,'Extends the pause on federal student loan payments for six months.','Cost to taxpayers;Courts question the authority'],
  ['xo-irs-service','IRS Taxpayer Service Directive','economy',[],0,'approval+1 integrity+1','',0.95,'Orders faster refunds, shorter phone waits and free e-filing.','Little'],
  ['xo-improper-payments','Improper Payments Crackdown','economy',[],0.25,'deficitBn-10 integrity+1 approval+0.5','',0.9,'Directs agencies to stop duplicate and fraudulent federal payments.','Advocates fear eligible families get cut off'],
  ['xo-junk-fees','Junk Fees Initiative','economy',['business'],-0.2,'approval+1.5 consumerConf+1 businessConf-1','',0.7,'Directs regulators to ban hidden fees on tickets, hotels and banking.','Industry calls it overreach'],
  ['xo-opportunity-zones','Opportunity Zones Revitalization Order','economy',['business'],0.2,'businessConf+2 housingAfford+1 approval+0.5','',0.85,'Steers federal grants toward distressed neighborhoods.','Critics say investors win more than residents'],
  ['xo-fed-telework','Return-to-Office Order','economy',[],0.3,'deficitBn-3 fac.labor-2 approval+0.5','',0.85,'Ends most full-time telework for federal employees.','Unions push back;Office space shortages'],
  ['xo-workforce-train','Workforce Pell Expansion Directive','economy',['society'],-0.05,'unemployment-0.03 approval+1 deficitBn+4','',0.8,'Opens job-training grants to short-term credential programs.','Quality control concerns'],
  // Security & Defense (+7)
  ['xo-hypersonic','Hypersonic Defense Acceleration Order','security',['technology'],0.25,'stability+2 deficitBn+8 rel.china-2','stability+1',0.85,'Fast-tracks missile defense against hypersonic weapons.','Cost;Arms race warnings'],
  ['xo-national-guard','National Guard Border Deployment','security',['society'],0.55,'stability+1 approval+0.5 fac.activists-3','',0.6,'Sends Guard units to support Border Patrol.','States sue over federal control'],
  ['xo-cfius','Foreign Investment Screening Order','security',['business'],0.15,'intel+2 stability+1 rel.china-3 businessConf-1','intel+1',0.85,'Tightens review of foreign purchases near military bases.','Investors complain of delays'],
  ['xo-space-force','Space Domain Awareness Directive','security',['technology'],0.1,'intel+2 stability+1 deficitBn+5','intel+1',0.9,'Expands satellite tracking and protection of US space assets.','Cost'],
  ['xo-veterans-care','Veterans Community Care Order','security',['society'],0.1,'approval+1.5 deficitBn+6','',0.85,'Lets more veterans see private doctors at VA expense.','VA unions object'],
  ['xo-arctic-patrol','Arctic Security Strategy Order','security',[],0.1,'stability+1 intel+1 rel.russia-3 rel.canada+2','stability+1',0.9,'Increases patrols and icebreaker readiness in the Arctic.','Cost'],
  ['xo-cartel-terror','Cartel Terror Designation Order','security',['society'],0.5,'stability+1 approval+1 rel.mexico-5','',0.6,'Designates major cartels as foreign terrorist organizations.','Mexico objects;Legal questions'],
  // Business & Trade (+7)
  ['xo-merger-review','Competition and Merger Review Order','business',['economy'],-0.3,'approval+1 businessConf-2 stockIndex-20','',0.7,'Orders tougher antitrust review of big mergers.','Wall Street warns of slower deals'],
  ['xo-export-promotion','Export Promotion Initiative','business',['economy'],0.05,'manufacturing+1 gdpGrowth+0.02 businessConf+1','',0.95,'Puts Commerce and Ex-Im Bank behind small exporters.','Little'],
  ['xo-de-minimis','Close the De Minimis Loophole','business',['security'],0.3,'manufacturing+1 inflation+0.05 rel.china-3','',0.65,'Ends duty-free entry for low-value packages.','Online shoppers pay more'],
  ['xo-red-tape','Two-for-One Regulation Order','business',['economy'],0.5,'businessConf+3 fac.activists-2 integrity-0.5','',0.7,'Requires two rules be cut for each new one.','Consumer groups object;Lawsuits'],
  ['xo-small-biz-contracts','Small Business Contracting Goal','business',['society'],-0.05,'businessConf+1 approval+1','',0.95,'Raises the share of contracts going to small firms.','Big contractors grumble'],
  ['xo-shipbuilding','Maritime Shipbuilding Revival Order','business',['security'],0.2,'manufacturing+1 stability+1 deficitBn+4','stability+1',0.85,'Prioritizes US-built ships and fees on foreign-built vessels.','Shippers warn of higher costs'],
  ['xo-right-to-repair','Right to Repair Order','business',['technology'],-0.2,'approval+1 consumerConf+1 businessConf-1','',0.75,'Directs agencies to protect independent repair of farm and electronic equipment.','Manufacturers object'],
  // Tech & Cyber (+7)
  ['xo-chip-security','Semiconductor Supply Security Order','technology',['business'],0.1,'manufacturing+1 cyber+1 rel.china-3','cyber+1',0.85,'Prioritizes trusted chip suppliers in federal purchasing.','Higher costs'],
  ['xo-ransomware','Ransomware Response Order','technology',['security'],0.05,'cyber+4 intel+1','cyber+2',0.9,'Creates a task force to disrupt ransomware gangs and freeze payments.','Privacy concerns'],
  ['xo-broadband-map','Broadband Access Order','technology',['energy'],-0.05,'approval+1 housingAfford+0.5 deficitBn+3','',0.9,'Speeds rural broadband permits and fixes coverage maps.','Carriers dispute the maps'],
  ['xo-quantum','Quantum-Safe Encryption Directive','technology',['security'],0,'cyber+3 intel+1','cyber+2',0.95,'Moves federal systems to post-quantum encryption.','Agency costs'],
  ['xo-kids-online','Kids Online Safety Order','technology',['society'],-0.1,'approval+1.5 businessConf-1','',0.6,'Directs regulators to curb harmful design aimed at minors.','Free speech challenge;Tech lobbying'],
  ['xo-gov-tech','Digital Services Modernization Order','technology',[],0,'approval+1 integrity+1 cyber+1','',0.95,'Puts tax, passport and benefit forms online and mobile-first.','Little'],
  ['xo-spectrum','Spectrum Pipeline Order','technology',['business'],0.15,'businessConf+2 gdpGrowth+0.02','',0.85,'Frees federal airwaves for next-generation wireless.','Pentagon resists losing bands'],
  // Society & Rights (+5)
  ['xo-mental-health','Mental Health Crisis Line Order','society',[],-0.05,'approval+1.5 stability+1','',0.9,'Funds the 988 crisis line and mobile response teams.','Cost'],
  ['xo-school-choice','School Choice Expansion Order','society',['economy'],0.5,'fac.activists-2 approval+0.5 fac.populists+2','',0.65,'Lets federal education grants follow students to charter and private schools.','Teachers unions object;Lawsuits'],
  ['xo-free-speech','Restoring Free Speech Order','society',['technology'],0.4,'approval+0.5 fac.populists+2 integrity+0.5','',0.75,'Bars federal officials from pressuring platforms to remove lawful speech.','Critics fear more misinformation'],
  ['xo-drug-pricing','Most-Favored-Nation Drug Pricing Order','society',['economy'],-0.1,'approval+2 businessConf-2 stockIndex-15','',0.5,'Ties some Medicare drug prices to what other rich countries pay.','Drugmakers sue'],
  ['xo-reentry','Second Chance Reentry Order','society',['economy'],-0.2,'unemployment-0.02 approval+0.5 stability+0.5','',0.85,'Expands job programs for people leaving federal prison.','Soft-on-crime attacks'],
  // Energy & Infrastructure (+7)
  ['xo-permit-reform','Permitting Shot Clock Order','energy',['business'],0.25,'gdpGrowth+0.02 businessConf+2 fac.activists-2','',0.75,'Caps federal environmental reviews at two years.','Environmental lawsuits'],
  ['xo-lng-exports','LNG Export Approval Order','energy',['business'],0.45,'energyPrice+0.5 rel.eu+3 businessConf+2 fac.activists-3','',0.75,'Resumes approvals for new natural gas export terminals.','Climate groups object;Higher home gas prices'],
  ['xo-nuclear','Advanced Nuclear Deployment Order','energy',['technology'],0.15,'energyPrice-1 stability+1 businessConf+1','',0.85,'Speeds licensing of small modular reactors.','Waste storage concerns'],
  ['xo-ev-charging','EV Charging Corridor Order','energy',['technology'],-0.3,'fac.activists+2 energyPrice-0.5 deficitBn+4','',0.8,'Builds fast chargers along interstate highways.','Rural states skeptical'],
  ['xo-water-pipes','Lead Pipe Replacement Order','energy',['society'],-0.1,'approval+1.5 stability+0.5 deficitBn+5','',0.9,'Speeds replacement of lead water lines.','Cost'],
  ['xo-critical-minerals','Critical Minerals Production Order','energy',['security'],0.3,'manufacturing+1 stability+1 rel.china-2 fac.activists-2','stability+1',0.8,'Fast-tracks domestic mining and processing of critical minerals.','Tribal and environmental objections'],
  ['xo-wildfire','Wildfire Resilience Order','energy',['society'],0,'approval+1 stability+1 deficitBn+3','',0.95,'Thins overgrown federal forests and hardens power lines.','Little'],
];
