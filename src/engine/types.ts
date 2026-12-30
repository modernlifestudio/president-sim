export const ISSUES = ['taxation','spending','healthcare','immigration','abortion','education','guns','climate','intervention','defence','trade','labour','welfare','justice','federalism','tech'] as const;
export type Issue = (typeof ISSUES)[number];
export type Ideology = Record<Issue, number>; // -1 progressive .. +1 conservative
export type PartyId = 'D' | 'R' | 'I' | 'T' | 'C'; // Democratic, Republican, Independent, Third-party, Custom
export interface Party { id: PartyId; name: string; short: string; color: string; ideology: Ideology }
export type Difficulty = 'accessible' | 'standard' | 'hardcore';
export type ScenarioId = 'citizen' | 'representative' | 'senator' | 'governor' | 'candidate' | 'president' | 'crisis';
export type GameMode = 'career' | 'presidential' | 'campaign' | 'crisis' | 'historical' | 'sandbox' | 'customParty' | 'hardcore';
export type Office = 'citizen' | 'representative' | 'senator' | 'governor' | 'candidate' | 'nominee' | 'president' | 'retired';
export type Chamber = 'house' | 'senate';
export interface MemoryEntry { turn: number; tag: string; delta: number }
export interface Person {
  id: string; name: string; kind: 'adviser' | 'cabinet' | 'journalist' | 'donor' | 'foreignLeader' | 'rival' | 'justice' | 'governor';
  role?: string; party?: PartyId; personality: string; competence: number; ideology: number; loyalty: number; ambition: number; popularity: number;
  relationships: Record<string, number>; vulnerabilities: string[]; memory: MemoryEntry[]; active: boolean;
}
export interface Legislator { id: string; chamber: Chamber; state: string; district: number; party: PartyId; ideology: number; loyalty: number; ambition: number; seniority: number; lobbied: number; votesWithPres: number; votesAgainstPres: number; memory: MemoryEntry[]; senateClass?: 1 | 2 | 3 }
export type BillStage = 'drafted' | 'committee' | 'house' | 'senate' | 'desk' | 'law' | 'failed' | 'vetoed' | 'overridden';
export interface Bill {
  id: string; title: string; issue: Issue; position: number; costBn: number; revenueBn: number; reconciliation: boolean; sponsor: 'player' | 'opposition' | 'congress';
  stage: BillStage; amendments: number; lobbying: Record<string, number>; history: string[]; houseVote?: [number, number]; senateVote?: [number, number]; cloture?: [number, number];
  effects: Effect[]; introducedTurn: number; templateId?: string;
}
export interface CourtCase { id: string; subject: string; position: number; strength: number; filedTurn: number; resolveTurn: number; kind: 'eo' | 'law'; refId: string; outcome?: 'upheld' | 'struck' }
export type StatKey = 'approval' | 'capital' | 'funds' | 'gdpGrowth' | 'inflation' | 'unemployment' | 'deficitBn' | 'consumerConf' | 'businessConf' | 'stockIndex' | 'energyPrice' | 'stability' | 'cyber' | 'intel' | 'partyUnity' | 'integrity' | 'scandal' | 'media' | 'congressRel' | 'housingAfford' | 'manufacturing';
export interface Effect { s?: StatKey; rel?: string; faction?: string; tension?: string; v: number }
export interface EventOption { label: string; explain: string; effects: Effect[]; next?: string; delay?: number; remember?: string }
export type EventCategory = 'inbox' | 'decision' | 'crisis' | 'chain';
export type EventSource = 'Chief of Staff' | 'Cabinet' | 'Intelligence' | 'Congress' | 'Governors' | 'Diplomacy' | 'Scandals' | 'Media' | 'Economy' | 'Lobbyists' | 'Emergencies' | 'Campaign' | 'District' | 'Party Whips';
export interface GameEvent { id: string; category: EventCategory; source: EventSource; title: string; body: string; offices: Office[]; weight: number; options: EventOption[]; crisis?: string; stage?: number; repeatable?: boolean }
export interface PendingEvent { eventId: string; arrivedTurn: number }
export interface Scheduled { eventId: string; turn: number }
export interface Budget { incomeTax: number; corporateTax: number; capitalGainsTax: number; payrollTax: number; tariffs: number; excise: number; defence: number; healthcare: number; education: number; infrastructure: number; socialSecurity: number; medicare: number; medicaid: number; welfare: number; other: number }
export interface Economy {
  gdp: number; gdpGrowth: number; inflation: number; unemployment: number; debt: number; debtToGdp: number; deficit: number; revenue: number; expenditure: number; interest: number;
  treasury10y: number; fedRate: number; consumerConf: number; businessConf: number; householdIncome: number; wageGrowth: number; productivity: number; manufacturing: number;
  housingAfford: number; stockIndex: number; energyPrice: number; tradeBalance: number; creditRating: string; cycle: number; shock: number; expectedInflation: number;
}
export interface ForeignActor { id: string; name: string; relation: number; tradeBn: number; sanctions: boolean; ally: boolean; military: number; nuclear: boolean; cyberThreat: number; stability: number }
export interface Faction { id: string; name: string; support: number; ideology: number }
export interface Coalition { id: string; name: string; share: number; support: number; lean: number }
export interface StateInfo { code: string; govParty: PartyId; poll: number; campaign: number }
export interface ElectionResult { year: number; kind: 'president' | 'midterm' | 'house' | 'senate' | 'governor' | 'primary'; won: boolean; evFor?: number; evAgainst?: number; popular?: number; states?: Record<string, number>; note: string }
export interface Objective { id: string; horizon: 'short' | 'medium' | 'long'; text: string; target: number; progress: number; done: boolean; metric: string }
export interface GameSettings { scenario: ScenarioId; mode: GameMode; difficulty: Difficulty; seed: number; splitMeNe: boolean; homeState: string; playerName: string; party: PartyId; customParty?: Party; fullGameUnlocked: boolean; profile?: import('./presidency').PresidentProfile; stateBonus?: Record<string, number> }
export interface GameState {
  delegation?: import('./delegation').DelegationState;
  nationalAddress?: import('./nationalAddress').NationalAddressState;
  pressConference?: import('./pressConference').PressConferenceState;
  voters?: import('./voters').VoterState;
  endings?: import('./endings').EndingsState;
  dynasty?: import('./dynasty').DynastyState;
  version: number; settings: GameSettings; rng: { s: number }; turn: number; year: number; month: number;
  office: Office; officeSince: number; termsWonPresident: number; monthsAsPresident: number; inheritedMonths: number;
  playerIdeology: Ideology; approval: number; capital: number; funds: number; integrity: number; scandal: number; media: number; partyUnity: number; congressRel: number;
  economy: Economy; budget: Budget; budgetPassedYear: number; shutdown: boolean; filibusterActive: boolean;
  legislators: Legislator[]; people: Person[]; cabinet: Record<string, string | null>; justices: string[];
  bills: Bill[]; laws: string[]; executiveOrders: { id: string; title: string; position: number; turn: number; active: boolean }[]; cases: CourtCase[];
  foreign: ForeignActor[]; stability: number; cyber: number; intel: number; deterrence: number;
  factions: Faction[]; coalitions: Coalition[]; states: Record<string, StateInfo>; nationalMargin: number; opponentStrength: number;
  inbox: PendingEvent[]; scheduled: Scheduled[]; seen: Record<string, number>; activeCrises: { id: string; stage: number; startTurn: number }[];
  elections: ElectionResult[]; primaryDelegates: number; runningMate: string | null; objectives: Objective[];
  log: string[]; history: { turn: number; approval: number; gdpGrowth: number; inflation: number; unemployment: number; debtToGdp: number; fedRate: number }[];
  impeached: boolean; gameOver: boolean; endReason: string; legacy: number; stats: { lawsPassed: number; billsFailed: number; vetoes: number; overrides: number; eos: number; eosStruck: number; crisesResolved: number; leaks: number; resignations: number; shutdowns: number; nominationsConfirmed: number; nominationsRejected: number; clotureWins?: number; bipartisanLaws?: number; justicesConfirmed?: number; maxScandal?: number };
  achievements?: string[]; newAchievements?: string[]; headlines?: { turn: number; kind: 'crisis' | 'scandal' | 'election' | 'windfall' | 'leak' | 'endorsement'; text: string }[]; lastDeltas?: Record<string, number>; promotion?: { title: string; text: string; turn: number; chapter: string }; stateGov?: StateGov; committee?: string; profile?: number;
}

export interface StateGov { state: string; incomeTax: number; salesTax: number; education: number; health: number; transport: number; safety: number; revenue: number; spending: number; balance: number; reserve: number; surplusMonths: number; legislature: PartyId; legSupport: number; approval: number }
