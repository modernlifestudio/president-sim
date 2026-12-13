import { ISSUES, type Ideology, type Party, type PartyId } from '../types';
const ide = (v: number, o: Partial<Ideology> = {}): Ideology => { const r = {} as Ideology; for (const i of ISSUES) r[i] = o[i] ?? v; return r; };
export const PARTIES: Record<Exclude<PartyId, 'C'>, Party> = {
  D: { id: 'D', name: 'Democratic Party', short: 'DEM', color: '#1F5FBF', ideology: ide(-0.45, { defence: -0.1, trade: -0.1, guns: -0.6 }) },
  R: { id: 'R', name: 'Republican Party', short: 'GOP', color: '#C0392B', ideology: ide(0.45, { trade: 0.1, intervention: 0.2, guns: 0.7 }) },
  I: { id: 'I', name: 'Independent', short: 'IND', color: '#6B5B95', ideology: ide(0) },
  T: { id: 'T', name: 'Forward Third Party', short: '3RD', color: '#C9A227', ideology: ide(0.05, { tech: -0.3, federalism: 0.3 }) },
};
export function makeCustomParty(name: string, lean: number, color = '#2E8B57'): Party { return { id: 'C', name, short: name.slice(0, 3).toUpperCase(), color, ideology: ide(Math.max(-1, Math.min(1, lean))) }; }
export const CABINET_ROLES = ['Vice President','Secretary of State','Secretary of the Treasury','Secretary of Defense','Attorney General','Secretary of Homeland Security','Secretary of Health and Human Services','Secretary of Education','Secretary of Energy','Secretary of Commerce','Secretary of Labor','Secretary of Transportation','Secretary of Agriculture','Secretary of Housing and Urban Development','Secretary of Veterans Affairs','Secretary of the Interior','Director of National Intelligence','Director of the CIA','White House Chief of Staff','National Security Advisor'] as const;
export const SENATE_CONFIRMED = new Set<string>(CABINET_ROLES.filter((r) => r !== 'Vice President' && r !== 'White House Chief of Staff' && r !== 'National Security Advisor'));
export const FIRST = ['Avery','Jordan','Morgan','Casey','Riley','Taylor','Quinn','Harper','Elena','Marcus','Grace','Daniel','Priya','Hector','Naomi','Samuel','Lucia','Owen','Teresa','Malik','Hannah','Victor','Rosa','Caleb','Imani','Wesley','Celeste','Arjun','Molly','Darnell','Beatrice','Felix','June','Raymond','Sofia','Grant','Tamsin','Ezra','Delia','Hugo'];
export const LAST = ['Whitaker','Delgado','Okafor','Brennan','Castillo','Harlow','Nakamura','Prescott','Vaughan','Moreno','Sinclair','Abernathy','Kowalski','Fairbanks','Lindqvist','Oyelaran','Calloway','Mercer','Pemberton','Ashford','Quintero','Halvorsen','Rutledge','Thibodeaux','Ellery','Montague','Kincaid','Beaumont','Szabo','Wainwright','Achebe','Dunmore','Galloway','Hargrove','Iverson','Lockhart','Marchetti','Norwood','Osei','Redfield'];
export const PERSONALITIES = ['pragmatic','idealistic','combative','cautious','charismatic','technocratic','loyalist','maverick','ambitious','methodical'];
export const VULNERABILITIES = ['undisclosed stock trades','old social media posts','donor ties','family business dealings','leaky staff','health questions','past lobbying work','travel expense habits'];
export const FOREIGN = [
  ['china','China',-25,580,false,false,85,true,80,70],['russia','Russia',-55,5,true,false,75,true,85,55],['uk','United Kingdom',75,140,false,true,45,true,15,85],['eu','European Union',60,850,false,true,55,true,20,80],
  ['canada','Canada',70,780,false,true,30,false,10,90],['mexico','Mexico',40,800,false,false,30,false,25,60],['india','India',35,130,false,false,60,true,35,70],['japan','Japan',70,230,false,true,40,false,20,85],
  ['skorea','South Korea',65,190,false,true,45,false,25,80],['mideast','Middle East',10,150,false,false,50,false,45,40],['africa','Africa',20,70,false,false,25,false,30,45],['latam','Latin America',25,250,false,false,25,false,30,55],
] as const;
export const SUMMITS: Record<number, string> = { 2: 'UN Security Council session', 6: 'G7 Leaders Summit', 7: 'NATO Summit', 9: 'UN General Assembly', 11: 'G20 Leaders Summit' };
export const FACTIONS: Record<string, [string, string, number][]> = {
  D: [['progressives','Progressive Caucus',-0.75],['moderates','New Democrat moderates',-0.25],['labor','Labor wing',-0.45],['donors','Major donors',-0.15],['activists','Grassroots activists',-0.8]],
  R: [['freedom','Freedom Caucus',0.8],['establishment','Establishment conservatives',0.35],['populists','Populist wing',0.6],['donors','Major donors',0.3],['activists','Grassroots activists',0.75]],
  X: [['centrists','Centrist reformers',0],['localists','Localists',0.2],['civic','Civic tech reformers',-0.2],['donors','Small-dollar donors',0],['activists','Volunteer activists',0]],
};
export const COALITIONS: [string, string, number, number][] = [['urban','Urban voters',0.16,-0.5],['suburban','Suburban voters',0.3,-0.05],['rural','Rural voters',0.17,0.55],['young','Under-30 voters',0.14,-0.4],['seniors','Seniors',0.22,0.15],['working','Working-class voters',0.3,0.2],['faith','Religious voters',0.24,0.45],['union','Union households',0.12,-0.2]];
