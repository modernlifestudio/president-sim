import type { GameState } from './types';
import { applyEffects, log } from './core';
import { clamp, hashStr } from './rng';
import { BLOC_IDS, enableVoters, VOTER_BLOCS, type VoterBlocId } from './voters';
import { refreshPolls } from './elections';

/**
 * 1.7.1: Press Conference mode.
 * The President takes rapid questions from the White House press corps on the issues of the day.
 * Each answer is scored against the current state of the country, and the totals are applied
 * through the existing approval, media and voter-bloc systems when the conference ends.
 */

export const PRESS_TOPICS = ['costs', 'jobs', 'budget', 'health', 'energy', 'safety', 'world', 'ethics', 'congress', 'record'] as const;
export type PressTopic = (typeof PRESS_TOPICS)[number];
export const PRESS_STYLES = ['direct', 'figures', 'pivot', 'deflect'] as const;
export type PressStyle = (typeof PRESS_STYLES)[number];
/** A question that runs out of time counts as a non-answer. */
export type PressAnswer = PressStyle | 'timeout';

export const PRESS_QUESTIONS = 6;
export const PRESS_SECONDS = 15;
export const PRESS_COOLDOWN = 1;
const HISTORY_LIMIT = 12;

export const STYLE_TEXT: Record<PressStyle, { label: string; sub: string }> = {
  direct: { label: 'Answer directly', sub: 'Address the question head on.' },
  figures: { label: 'Cite the figures', sub: 'Point to the numbers behind your record.' },
  pivot: { label: 'Acknowledge and pivot', sub: 'Recognize the concern, then turn to your agenda.' },
  deflect: { label: 'Deflect', sub: 'Decline to engage and move to the next question.' },
};

export const TOPIC_TEXT: Record<PressTopic, string> = {
  costs: 'Cost of living', jobs: 'Jobs', budget: 'Budget and debt', health: 'Health care', energy: 'Energy',
  safety: 'Public safety', world: 'Foreign affairs', ethics: 'Ethics', congress: 'Congress', record: 'Your record',
};

const REPORTERS: [string, string][] = [
  ['Dana Whitfield', 'National Wire Service'],
  ['Marcus Ellery', 'Capital Tribune'],
  ['Priya Raman', 'Continental Broadcasting'],
  ['Owen Castellanos', 'The Daily Ledger'],
  ['Hannah Brooks', 'Liberty News Network'],
  ['Samuel Adeyemi', 'Potomac Public Radio'],
  ['Grace Lindqvist', 'Heartland Report'],
  ['Victor Nakamura', 'Pacific Standard'],
];

const QUESTIONS: Record<PressTopic, string[]> = {
  costs: [
    'Families say groceries and rent still cost too much. What are you doing about it?',
    'Prices keep climbing for working households. When will they feel relief?',
  ],
  jobs: [
    'Workers in several states are worried about layoffs. What is your plan for jobs?',
    'Is the job market strong enough, or are you falling short on employment?',
  ],
  budget: [
    'The deficit and the national debt are back in the headlines. How will you bring them down?',
    'Can you pass a budget without another standoff with Congress?',
  ],
  health: [
    'Patients say health care is harder to afford. What will your administration do?',
    'What is your answer to families struggling with medical costs?',
  ],
  energy: [
    'Energy bills are a top concern for households. What is your plan?',
    'How will you keep energy affordable while meeting demand?',
  ],
  safety: [
    'Communities are asking whether the country is safe enough. How do you respond?',
    'What are you doing to restore stability at home?',
  ],
  world: [
    'Allies and rivals are both testing Washington. What is your message to the world?',
    'How will you handle the tensions building overseas?',
  ],
  ethics: [
    'Questions about ethics in your administration keep coming up. What do you say to voters?',
    'Do you believe your administration has been transparent enough?',
  ],
  congress: [
    'Your relationship with Congress looks strained. How will you get anything done?',
    'Will you work with the other party, or go it alone?',
  ],
  record: [
    'Your approval rating is being watched closely. How do you judge your own record so far?',
    'What would you say to voters who are undecided about your presidency?',
  ],
};

type Deltas = Record<VoterBlocId, number>;
const TOPIC_VOTERS: Record<PressTopic, [number, number, number, number, number, number]> = {
  // families, business, young, retirees, rural, moderates
  costs: [1.2, 0.2, 0.6, 1, 0.6, 0.4],
  jobs: [1, 0.8, 1.2, 0, 0.6, 0.4],
  budget: [0.2, 1, 0, 0.8, 0.4, 1.2],
  health: [0.8, 0, 0.4, 1.2, 0.4, 0.4],
  energy: [0.6, 0.8, 0.4, 0.4, 1.2, 0.2],
  safety: [0.6, 0.4, 0, 1, 0.8, 0.8],
  world: [0.2, 0.4, 0.2, 0.6, 0.6, 0.6],
  ethics: [0.4, 0.2, 0.6, 0.6, 0.4, 1.2],
  congress: [0.2, 0.4, 0.2, 0.4, 0.2, 1.2],
  record: [0.6, 0.6, 0.6, 0.6, 0.6, 0.6],
};

export interface PressQuestion {
  index: number;
  topic: PressTopic;
  reporter: string;
  outlet: string;
  question: string;
}
export interface PressAnswerRecord { index: number; topic: PressTopic; answer: PressAnswer; score: number; note: string }
export interface PressConferenceRun {
  v: 1;
  turn: number;
  seed: number;
  questions: PressQuestion[];
  answers: PressAnswerRecord[];
}
export interface PressConferenceResult {
  turn: number; year: number; month: number;
  score: number;
  approval: number; media: number;
  voters: Deltas;
  answers: PressAnswerRecord[];
  notes: string[];
}
export interface PressConferenceState {
  v: 1;
  lastTurn: number | null;
  held: number;
  best: number;
  active: PressConferenceRun | null;
  history: PressConferenceResult[];
}

export const initialPressConference = (): PressConferenceState => ({ v: 1, lastTurn: null, held: 0, best: 0, active: null, history: [] });

const r1 = (n: number) => Math.round(n * 10) / 10;
const isTopic = (x: unknown): x is PressTopic => PRESS_TOPICS.includes(x as PressTopic);
const isAnswer = (x: unknown): x is PressAnswer => x === 'timeout' || PRESS_STYLES.includes(x as PressStyle);

export function migratePressConference(g: GameState): void {
  const raw = g.pressConference as unknown;
  if (!raw || typeof raw !== 'object') { if (raw !== undefined) delete g.pressConference; return; }
  const s = raw as Partial<PressConferenceState>;
  const fresh = initialPressConference();
  fresh.lastTurn = typeof s.lastTurn === 'number' && Number.isFinite(s.lastTurn) ? s.lastTurn : null;
  fresh.held = typeof s.held === 'number' && Number.isFinite(s.held) ? Math.max(0, Math.floor(s.held)) : 0;
  fresh.best = typeof s.best === 'number' && Number.isFinite(s.best) ? clamp(Math.round(s.best), 0, 100) : 0;
  if (Array.isArray(s.history)) {
    fresh.history = s.history.filter((h) => h && Number.isFinite(h.score) && Array.isArray(h.answers) && h.voters && typeof h.voters === 'object').slice(0, HISTORY_LIMIT);
  }
  const a = s.active as Partial<PressConferenceRun> | null | undefined;
  if (a && typeof a === 'object' && a.turn === g.turn && Array.isArray(a.questions) && a.questions.length === PRESS_QUESTIONS
    && a.questions.every((q) => q && isTopic(q.topic) && typeof q.question === 'string' && typeof q.reporter === 'string' && typeof q.outlet === 'string')
    && Array.isArray(a.answers) && a.answers.length < PRESS_QUESTIONS && a.answers.every((x) => x && isAnswer(x.answer))) {
    fresh.active = { v: 1, turn: a.turn, seed: typeof a.seed === 'number' ? a.seed : 0, questions: a.questions, answers: a.answers };
  }
  g.pressConference = fresh;
}

/** How pressing each topic is right now, from the existing economy, scandal and politics stats. */
export function topicPressure(g: GameState): Record<PressTopic, number> {
  const e = g.economy;
  return {
    costs: 30 + (e.inflation - 2.5) * 12 + (60 - e.housingAfford) * 0.3,
    jobs: 28 + (e.unemployment - 4.5) * 14,
    budget: 26 + (e.debtToGdp - 90) * 0.4 + (g.shutdown ? 25 : 0),
    health: 24 + (e.inflation - 2.5) * 4,
    energy: 22 + (e.energyPrice - 80) * 0.5,
    safety: 22 + (60 - g.stability) * 0.6,
    world: 20 + g.foreign.filter((f) => f.relation < 0).length * 6,
    ethics: 12 + g.scandal * 1.1,
    congress: 22 + (50 - g.congressRel) * 0.5,
    record: 24 + (50 - g.approval) * 0.5,
  };
}

/** Six questions, weighted toward the issues the country cares about most this month. Deterministic per game and month. */
export function buildQuestions(g: GameState): PressQuestion[] {
  const pressure = topicPressure(g);
  const seed = hashStr('press-conference:' + g.settings.seed + ':' + g.turn);
  const ranked = [...PRESS_TOPICS].sort((a, b) => {
    const ja = pressure[a] + (hashStr(seed + ':' + a) % 1000) / 100;
    const jb = pressure[b] + (hashStr(seed + ':' + b) % 1000) / 100;
    return jb - ja || a.localeCompare(b);
  });
  const topics = ranked.slice(0, PRESS_QUESTIONS);
  // Ask about the most pressing issue first, then vary the order of the rest deterministically.
  const rest = topics.slice(1).sort((a, b) => (hashStr(seed + ':order:' + a) % 997) - (hashStr(seed + ':order:' + b) % 997));
  return [topics[0], ...rest].map((topic, index) => {
    const [reporter, outlet] = REPORTERS[(hashStr(seed + ':reporter:' + index) + index) % REPORTERS.length];
    const pool = QUESTIONS[topic];
    return { index, topic, reporter, outlet, question: pool[hashStr(seed + ':q:' + topic) % pool.length] };
  });
}

export function monthsUntilPressConference(g: GameState): number {
  const last = g.pressConference?.lastTurn;
  if (last === null || last === undefined) return 0;
  return Math.max(0, last + PRESS_COOLDOWN - g.turn);
}

/** Why a press conference cannot start right now, or null. */
export function pressConferenceBlocked(g: GameState): string | null {
  if (g.gameOver) return 'This presidency has ended.';
  if (g.dynasty?.pending) return 'Finish the handover before holding a press conference.';
  if (g.office !== 'president') return 'Only the President can hold a press conference.';
  if (monthsUntilPressConference(g) > 0) return 'You can hold another press conference next month.';
  return null;
}

export function startPressConference(g: GameState): { ok: boolean; text: string; run?: PressConferenceRun } {
  const active = g.pressConference?.active;
  if (active && active.turn === g.turn && !g.gameOver) return { ok: true, text: 'Press conference resumed.', run: active };
  const blocked = pressConferenceBlocked(g);
  if (blocked) return { ok: false, text: blocked };
  const s = g.pressConference ?? initialPressConference();
  const run: PressConferenceRun = { v: 1, turn: g.turn, seed: hashStr(g.settings.seed + ':' + g.turn), questions: buildQuestions(g), answers: [] };
  s.active = run;
  g.pressConference = s;
  return { ok: true, text: 'Press conference started.', run };
}

/** Score one answer from 0 to 100 against the current state of the country. */
export function scoreAnswer(g: GameState, topic: PressTopic, answer: PressAnswer): { score: number; note: string } {
  const e = g.economy;
  if (answer === 'timeout') return { score: 22, note: 'Time ran out before you answered.' };
  if (answer === 'deflect') {
    return topic === 'ethics'
      ? { score: 18, note: 'Dodging an ethics question looked like you had something to hide.' }
      : { score: 32, note: 'Reporters noticed that you did not answer.' };
  }
  let score = 55;
  let note = 'A steady answer.';
  const good = (ok: boolean, yes: string, no: string, swing = 18) => { score += ok ? swing : -swing; note = ok ? yes : no; };
  switch (answer) {
    case 'direct':
      score = 64;
      note = 'A direct answer played well in the room.';
      if (topic === 'ethics') good(g.scandal < 30 && g.integrity >= 50, 'Your clean record made the direct answer convincing.', 'With ethics questions in the news, a direct answer drew follow-ups.', 14);
      if (topic === 'record') good(g.approval >= 45, 'Your approval gave the direct answer weight.', 'With approval soft, the direct answer sounded defensive.', 10);
      break;
    case 'figures': {
      score = 56;
      switch (topic) {
        case 'costs': good(e.inflation <= 3.5, 'The inflation figures backed you up.', 'The inflation figures undercut your answer.'); break;
        case 'jobs': good(e.unemployment <= 5, 'The jobs numbers backed you up.', 'The jobs numbers undercut your answer.'); break;
        case 'budget': good(!g.shutdown && e.debtToGdp < 110, 'The budget figures backed you up.', 'The debt figures undercut your answer.'); break;
        case 'energy': good(e.energyPrice <= 95, 'Energy prices backed you up.', 'High energy prices undercut your answer.'); break;
        case 'health': good(e.consumerConf >= 95, 'Household confidence backed you up.', 'Weak household confidence undercut your answer.'); break;
        case 'safety': good(g.stability >= 55, 'The stability figures backed you up.', 'The stability figures undercut your answer.'); break;
        case 'ethics': good(g.scandal < 30, 'Your record backed you up.', 'The ethics questions undercut your answer.'); break;
        case 'congress': good(g.congressRel >= 50, 'Your work with Congress backed you up.', 'Strained relations with Congress undercut your answer.'); break;
        case 'record': good(g.approval >= 48, 'Your approval rating backed you up.', 'Your approval rating undercut your answer.'); break;
        case 'world': good(g.foreign.filter((f) => f.relation < 0).length <= 2, 'Your alliances backed you up.', 'Tensions abroad undercut your answer.'); break;
      }
      break;
    }
    case 'pivot':
      score = 58;
      note = 'You acknowledged the concern and turned to your agenda.';
      if (scoreAnswer(g, topic, 'figures').score < 55) {
        score = 68;
        note = 'Acknowledging a difficult situation sounded honest, and voters appreciated it.';
      }
      if (topic === 'ethics' && g.scandal >= 40) { score -= 12; note = 'Pivoting away from ethics questions looked evasive.'; }
      if (topic === 'congress') { score += 4; note = 'A measured pivot sounded constructive.'; }
      break;
  }
  return { score: Math.round(clamp(score, 0, 100)), note };
}

export function answerPressQuestion(g: GameState, answer: PressAnswer): { ok: boolean; text: string; record?: PressAnswerRecord; finished?: boolean } {
  const run = g.pressConference?.active;
  if (!run) return { ok: false, text: 'No press conference is in progress.' };
  if (!isAnswer(answer)) return { ok: false, text: 'Choose an answer.' };
  if (run.answers.length >= PRESS_QUESTIONS) return { ok: false, text: 'Every question has been answered.' };
  const q = run.questions[run.answers.length];
  const s = scoreAnswer(g, q.topic, answer);
  const record: PressAnswerRecord = { index: q.index, topic: q.topic, answer, score: s.score, note: s.note };
  run.answers = [...run.answers, record];
  return { ok: true, text: s.note, record, finished: run.answers.length >= PRESS_QUESTIONS };
}

export interface PressPreview { score: number; approval: number; media: number; voters: Deltas; notes: string[] }

export function previewPressConference(g: GameState, answers: PressAnswerRecord[]): PressPreview {
  const score = answers.length ? Math.round(answers.reduce((a, x) => a + x.score, 0) / answers.length) : 0;
  const notes: string[] = [];
  const approval = r1(clamp((score - 55) / 8, -3, 3.5));
  const media = score >= 75 ? 2 : score >= 60 ? 1 : score < 40 ? -2 : score < 50 ? -1 : 0;
  if (score >= 75) notes.push('The press corps gave you high marks.');
  else if (score < 40) notes.push('Coverage of the press conference was harsh.');
  const voters = Object.fromEntries(BLOC_IDS.map((id) => [id, 0])) as Deltas;
  for (const a of answers) {
    const swing = (a.score - 55) / 45; // -1 .. 1
    BLOC_IDS.forEach((id, i) => { voters[id] += TOPIC_VOTERS[a.topic][i] * swing * 0.9; });
    if (a.answer === 'pivot') voters.moderates += 0.15;
    if (a.answer === 'direct') voters.rural += 0.1;
    if (a.answer === 'deflect' || a.answer === 'timeout') voters.moderates -= 0.2;
  }
  for (const id of BLOC_IDS) voters[id] = r1(clamp(voters[id], -4, 4));
  return { score, approval, media, voters, notes };
}

/** Ends the conference, applies its effects through the existing systems, and records the result. */
export function finishPressConference(g: GameState): { ok: boolean; text: string; result?: PressConferenceResult } {
  const s = g.pressConference;
  const run = s?.active;
  if (!s || !run) return { ok: false, text: 'No press conference is in progress.' };
  if (run.answers.length < PRESS_QUESTIONS) return { ok: false, text: 'Answer every question first.' };
  const p = previewPressConference(g, run.answers);
  const before = { approval: g.approval, media: g.media };
  applyEffects(g, [{ s: 'approval', v: p.approval }, { s: 'media', v: p.media }]);
  const voters = enableVoters(g);
  const actual = Object.fromEntries(BLOC_IDS.map((id) => [id, 0])) as Deltas;
  for (const id of BLOC_IDS) {
    const b = voters.approval[id];
    voters.approval[id] = r1(clamp(b + p.voters[id], 0, 100));
    actual[id] = r1(voters.approval[id] - b);
  }
  if (BLOC_IDS.some((id) => actual[id] !== 0)) {
    voters.history.unshift({ turn: g.turn, title: 'Press conference', kind: 'outreach', deltas: actual });
    voters.history = voters.history.slice(0, 12);
  }
  refreshPolls(g);
  const result: PressConferenceResult = {
    turn: g.turn, year: g.year, month: g.month, score: p.score,
    approval: r1(g.approval - before.approval), media: r1(g.media - before.media),
    voters: actual, answers: run.answers, notes: p.notes,
  };
  s.active = null;
  s.lastTurn = g.turn;
  s.held += 1;
  s.best = Math.max(s.best, p.score);
  s.history = [result, ...s.history].slice(0, HISTORY_LIMIT);
  log(g, 'Press conference: score ' + p.score + '/100.');
  return { ok: true, text: 'Press conference over.', result };
}

/** Leaves an unfinished conference. Nothing is applied, and it can be restarted this month. */
export function abandonPressConference(g: GameState): void {
  if (g.pressConference) g.pressConference.active = null;
}

export function pressScoreLabel(score: number): string {
  if (score >= 80) return 'Commanding performance';
  if (score >= 65) return 'Strong performance';
  if (score >= 50) return 'Mixed reviews';
  if (score >= 35) return 'Rough outing';
  return 'Difficult day with the press';
}

export const pressVoterBlocName = (id: VoterBlocId): string => VOTER_BLOCS.find((b) => b.id === id)?.name ?? id;
