/**
 * Localised notification reminders, legacy share card and Full Game value prompt.
 * The engine keeps the English master copy (src/engine/settings.ts, build3.ts, conversion.ts).
 * English returns that master copy unchanged; de, ja and ko use the ui.json keys below.
 */
import type { GameState } from '../engine/types';
import { b3, legacyShareCard, promptCopy, reminderText, PROMPT_VALUE, type PromptCopy, type UpgradeMilestone } from '../engine';
import { getLocale, t, tx, type Locale, type UiKey } from './index';
import { formatNumber, formatPercent } from './format';

/** Plural lookup for a base key that only ships _one/_other forms. */
function pluralKey(base: string, count: number, locale: Locale): string {
  return tx(base, tx(base + '_other', base, { p1: count, count }), { p1: count, count });
}

type ReminderState = GameState & { b3?: { fiscal?: { shutdownActive?: boolean; approvedFy?: number }; security?: { wars?: { ended?: boolean }[] } } };

/** Daily reminder copy in the active locale. Mirrors the branch order of reminderText(). */
export function localizedReminderText(g: GameState | null, locale: Locale = getLocale()): { title: string; body: string } {
  if (locale === 'en') return reminderText(g);
  if (!g) return { title: t('reminder.oval_waiting_title', undefined, locale), body: t('reminder.oval_waiting_body', undefined, locale) };
  const x = g as ReminderState;
  if (x.b3?.fiscal?.shutdownActive) return { title: t('reminder.shutdown_title', undefined, locale), body: t('reminder.shutdown_body', undefined, locale) };
  if (x.b3?.security?.wars?.some((w) => !w.ended)) return { title: t('reminder.war_title', undefined, locale), body: t('reminder.war_body', undefined, locale) };
  if (g.inbox.length) return { title: pluralKey('reminder.inbox_title', g.inbox.length, locale), body: t('reminder.inbox_body', undefined, locale) };
  if (x.b3?.fiscal?.approvedFy !== undefined && x.b3.fiscal.approvedFy < g.year + 1 && g.month >= 6) return { title: t('reminder.budget_title', undefined, locale), body: t('reminder.budget_body', { p1: g.year + 1 }, locale) };
  const toElection = g.month <= 11 && g.year % 2 === 0 ? 11 - g.month : -1;
  if (toElection >= 0 && toElection <= 3) {
    const title = toElection === 0 ? t('reminder.election_month_title', undefined, locale) : pluralKey('reminder.election_in_title', toElection, locale);
    return { title, body: t('reminder.election_body', undefined, locale) };
  }
  return { title: t('reminder.month_title', undefined, locale), body: t('reminder.month_body', { p1: formatNumber(Math.round(g.approval), undefined, locale) }, locale) };
}

const OUTCOME_KEYS: Record<string, UiKey> = {
  'Greenland purchased': 'share.outcome.greenland_purchased',
  'Greenland joins via referendum': 'share.outcome.greenland_referendum',
  'NATO crisis: the bid collapsed': 'share.outcome.nato_collapsed',
  'Time ran out': 'share.outcome.time_ran_out',
  'The dollar is safe': 'share.outcome.dollar_safe',
  'Technical default': 'share.outcome.technical_default',
  'Crisis contained': 'share.outcome.crisis_contained',
  'Blockade broken': 'share.outcome.blockade_broken',
  'The blockade holds': 'share.outcome.blockade_holds',
};

export function localizedScenarioOutcome(outcome: string, locale: Locale = getLocale()): string {
  const key = OUTCOME_KEYS[outcome];
  return locale === 'en' || !key ? outcome : t(key, undefined, locale);
}

/** Legacy share card in the active locale. English is byte-identical to legacyShareCard(). */
export function localizedLegacyShareCard(g: GameState, locale: Locale = getLocale()): { title: string; grade: string; lines: string[]; text: string } {
  const base = legacyShareCard(g);
  if (locale === 'en') return base;
  const e = g.economy;
  const s = b3(g);
  const pct = (v: number) => formatPercent(v / 100, 1, locale);
  const lines = [
    t('share.approval', { p1: formatPercent(Math.round(g.approval) / 100, 0, locale) }, locale),
    t('share.growth_inflation', { p1: pct(e.gdpGrowth), p2: pct(e.inflation) }, locale),
    t('share.laws_orders', { p1: g.stats.lawsPassed, p2: g.stats.eos }, locale),
    t('share.wars_shutdowns', { p1: s.security.wars.length, p2: g.stats.shutdowns }, locale),
    ...(s.scenario?.outcome ? [t('share.scenario', { p1: localizedScenarioOutcome(s.scenario.outcome, locale) }, locale)] : []),
  ];
  const name = g.settings.playerName || t('share.the_president', undefined, locale);
  const title = t('share.title', { p1: name, p2: base.grade }, locale);
  const years = formatNumber(g.monthsAsPresident / 12, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, locale);
  return { title, grade: base.grade, lines, text: title + '\n' + lines.join('\n') + '\n' + t('share.years', { p1: years }, locale) };
}

const MILESTONE_KEY: Record<string, string> = { 'first-budget': 'first_budget', 'first-law': 'first_law', 'first-year': 'first_year', 'free-ending': 'free_ending' };

/** Full Game value prompt copy in the active locale. */
export function localizedPromptCopy(m: UpgradeMilestone, g: GameState | null, locale: Locale = getLocale()): PromptCopy {
  const base = promptCopy(m, g);
  if (locale === 'en') return base;
  const k = MILESTONE_KEY[m] ?? 'default';
  const left = g ? Math.max(0, 24 - g.monthsAsPresident) : 0;
  const kicker = k === 'free_ending'
    ? pluralKey('prompt.free_ending.kicker', left, locale)
    : t(('prompt.' + k + '.kicker') as UiKey, undefined, locale);
  return {
    kicker,
    title: t(('prompt.' + k + '.title') as UiKey, undefined, locale),
    body: t(('prompt.' + k + '.body') as UiKey, undefined, locale),
  };
}

/** The three value lines under the Full Game prompt, in the active locale. */
export function localizedPromptValue(locale: Locale = getLocale()): string[] {
  if (locale === 'en') return PROMPT_VALUE;
  return [t('prompt.value_1', undefined, locale), t('prompt.value_2', undefined, locale), t('prompt.value_3', undefined, locale)];
}
