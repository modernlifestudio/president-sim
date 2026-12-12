import type { Effect, EventCategory, EventSource, GameEvent, Issue, Office, StatKey } from '../engine/types';
import { ISSUES } from '../engine/types';
import { BILLS, EOS, EVENTS } from './library';
export const STAT_KEYS: StatKey[] = ['approval','capital','funds','gdpGrowth','inflation','unemployment','deficitBn','consumerConf','businessConf','stockIndex','energyPrice','stability','cyber','intel','partyUnity','integrity','scandal','media','congressRel','housingAfford','manufacturing'];
export const FOREIGN_IDS = ['china','russia','uk','eu','canada','mexico','india','japan','skorea','mideast','africa','latam'];
export const FACTION_IDS = ['progressives','moderates','labor','donors','activists','freedom','establishment','populists','centrists','localists','civic'];
const SOURCES: EventSource[] = ['Chief of Staff','Cabinet','Intelligence','Congress','Governors','Diplomacy','Scandals','Media','Economy','Lobbyists','Emergencies','Campaign','District'];
const OFF: Record<string, Office[]> = { P: ['president'], L: ['representative', 'senator'], G: ['governor'], C: ['citizen', 'candidate', 'nominee'], A: ['citizen','representative','senator','governor','candidate','nominee','president'] };
export interface ParseIssue { where: string; msg: string }
export function parseEffects(s: string, where: string, issues: ParseIssue[]): Effect[] {
  const out: Effect[] = []; if (!s.trim()) return out;
  for (const tok of s.trim().split(/\s+/)) {
    const m = /^([a-zA-Z.]+)([+-]\d+(?:\.\d+)?)$/.exec(tok); if (!m) { issues.push({ where, msg: 'bad effect token ' + tok }); continue; }
    const [, k, v] = m; const n = parseFloat(v);
    if (k.startsWith('rel.')) { const id = k.slice(4); if (!FOREIGN_IDS.includes(id)) issues.push({ where, msg: 'unknown foreign actor ' + id }); out.push({ rel: id, v: n }); }
    else if (k.startsWith('fac.')) { const id = k.slice(4); if (!FACTION_IDS.includes(id)) issues.push({ where, msg: 'unknown faction ' + id }); out.push({ faction: id, v: n }); }
    else { if (!STAT_KEYS.includes(k as StatKey)) issues.push({ where, msg: 'unknown stat ' + k }); out.push({ s: k as StatKey, v: n }); }
  }
  return out;
}
export interface BillTemplate { id: string; title: string; issue: Issue; position: number; costBn: number; revenueBn: number; reconciliation: boolean; effects: Effect[] }
export interface EoTemplate { id: string; title: string; issue: Issue; position: number; effects: Effect[]; strength: number }
export interface ContentDB { events: Record<string, GameEvent>; list: GameEvent[]; bills: BillTemplate[]; eos: EoTemplate[]; issues: ParseIssue[] }
let cache: ContentDB | null = null;
export function loadContent(): ContentDB {
  if (cache) return cache; const issues: ParseIssue[] = []; const events: Record<string, GameEvent> = {}; const list: GameEvent[] = [];
  for (const [id, cat, source, offices, title, body, options] of EVENTS) {
    if (events[id]) issues.push({ where: id, msg: 'duplicate event id' });
    if (!SOURCES.includes(source as EventSource)) issues.push({ where: id, msg: 'unknown source ' + source });
    const offs = Array.from(new Set(offices.split(/\s+/).flatMap((o) => OFF[o] ?? (issues.push({ where: id, msg: 'bad office code ' + o }), []))));
    if (options.length < 2) issues.push({ where: id, msg: 'needs at least 2 options' });
    const ev: GameEvent = { id, category: cat as EventCategory, source: source as EventSource, title, body, offices: offs, weight: cat === 'inbox' ? 3 : cat === 'decision' ? 2 : 1, options: options.map(([label, explain, eff, nextId, delay], i) => ({ label, explain, effects: parseEffects(eff, id + '#' + i, issues), next: nextId, delay })), crisis: cat === 'crisis' ? id.split('-').slice(0, 2).join('-') : undefined };
    events[id] = ev; list.push(ev);
  }
  for (const e of list) for (const o of e.options) if (o.next && !events[o.next]) issues.push({ where: e.id, msg: 'broken link to ' + o.next });
  const bills: BillTemplate[] = BILLS.map(([id, title, issue, position, costBn, revenueBn, reconciliation, eff]) => { if (!ISSUES.includes(issue as Issue)) issues.push({ where: id, msg: 'bad issue' }); return { id, title, issue: issue as Issue, position, costBn, revenueBn, reconciliation, effects: parseEffects(eff, id, issues) }; });
  const eos: EoTemplate[] = EOS.map(([id, title, issue, position, eff, strength]) => { if (!ISSUES.includes(issue as Issue)) issues.push({ where: id, msg: 'bad issue' }); return { id, title, issue: issue as Issue, position, effects: parseEffects(eff, id, issues), strength }; });
  const ids = [...list.map((e) => e.id), ...bills.map((b) => b.id), ...eos.map((e) => e.id)]; const seen = new Set<string>(); for (const i of ids) { if (seen.has(i)) issues.push({ where: i, msg: 'duplicate id across content' }); seen.add(i); }
  cache = { events, list, bills, eos, issues }; return cache;
}
