import type { Effect, EventCategory, EventSource, GameEvent, Issue, Office, StatKey } from '../engine/types';
import { ISSUES } from '../engine/types';
import { BILLS as B1, EOS as E1, EVENTS as V1, type EvT, type OptT } from './library';
import { CRISES2 } from './crises2';
import { CHAINS2 } from './chains2';
import { BILLS2, EOS2 } from './bills2';
import { EV2A } from './events2a.txt';
import { EV2B } from './events2b.txt';
import { EV2C } from './events2c.txt';
import { EV2D } from './events2d.txt';
/** Parse the pipe format: id|cat|source|offices|title|body|label~explain~effects||label~explain~effects */
export function parsePipe(block: string): EvT[] { return block.split('\n').filter((l) => l.trim()).map((l) => { const [id, cat, src, off, title, body, opts] = l.split('|').length > 7 ? (() => { const parts = l.split('|'); return [parts[0], parts[1], parts[2], parts[3], parts[4], parts[5], parts.slice(6).join('|')]; })() : l.split('|'); return [id, cat as EvT[1], src, off, title, body, (opts ?? '').split('||').map((o) => o.split('~') as unknown as OptT)]; }); }
import { EV3A } from './events3a.txt';
import { EV3B } from './events3b.txt';
import { EV3C } from './events3c.txt';
import { EV3D } from './events3d.txt';
import { EV3E } from './events3e.txt';
import { EV3F } from './events3f.txt';
import { EV3G } from './events3g.txt';
import { CRISES3 } from './crises3';
import { CHAINS3 } from './chains3';
import { EV3H } from './events3h.txt';
import { EV3I } from './events3i.txt';
import { EV10 } from './events10.txt';
import { PRESIDENCY_EVENTS } from './presidency.txt';
import { dynastyEvents } from './dynastyEvents';
const EVENTS: EvT[] = [...V1, ...CRISES2, ...CHAINS2, ...CRISES3, ...CHAINS3, ...parsePipe(EV2A), ...parsePipe(EV2B), ...parsePipe(EV2C), ...parsePipe(EV2D), ...parsePipe(EV3A), ...parsePipe(EV3B), ...parsePipe(EV3C), ...parsePipe(EV3D), ...parsePipe(EV3E), ...parsePipe(EV3F), ...parsePipe(EV3G), ...parsePipe(EV3H), ...parsePipe(EV3I), ...parsePipe(PRESIDENCY_EVENTS), ...parsePipe(EV10)];
const BILLS = [...B1, ...BILLS2]; const EOS = [...E1, ...EOS2];
export const STAT_KEYS: StatKey[] = ['approval','capital','funds','gdpGrowth','inflation','unemployment','deficitBn','consumerConf','businessConf','stockIndex','energyPrice','stability','cyber','intel','partyUnity','integrity','scandal','media','congressRel','housingAfford','manufacturing'];
export const FOREIGN_IDS = ['china','russia','uk','eu','canada','mexico','india','japan','skorea','mideast','africa','latam','denmark','nkorea'];
export const FACTION_IDS = ['progressives','moderates','labor','donors','activists','freedom','establishment','populists','centrists','localists','civic'];
const SOURCES: EventSource[] = ['Chief of Staff','Cabinet','Intelligence','Congress','Governors','Diplomacy','Scandals','Media','Economy','Lobbyists','Emergencies','Campaign','District','Party Whips'];
const OFF: Record<string, Office[]> = { P: ['president'], L: ['representative', 'senator'], G: ['governor'], C: ['citizen', 'candidate', 'nominee'], R: ['representative'], S: ['senator'], A: ['citizen','representative','senator','governor','candidate','nominee','president'] };
export interface ParseIssue { where: string; msg: string }
export function parseEffects(s: string, where: string, issues: ParseIssue[]): Effect[] {
  const out: Effect[] = []; if (!s.trim()) return out;
  for (const tok of s.trim().split(/\s+/)) {
    const m = /^([a-zA-Z.]+)([+-]\d+(?:\.\d+)?)$/.exec(tok); if (!m) { issues.push({ where, msg: 'bad effect token ' + tok }); continue; }
    const [, k, v] = m; const n = parseFloat(v);
    if (k.startsWith('rel.')) { const id = k.slice(4); if (!FOREIGN_IDS.includes(id)) issues.push({ where, msg: 'unknown foreign actor ' + id }); out.push({ rel: id, v: n }); }
    else if (k.startsWith('tension.')) { const id = k.slice(8); if (!FOREIGN_IDS.includes(id)) issues.push({ where, msg: 'unknown foreign actor ' + id }); out.push({ tension: id, v: n }); }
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
  if (cache) return cache; const issues: ParseIssue[] = []; const events: Record<string, GameEvent> = {}; const list: GameEvent[] = []; const titles = new Set<string>();
  for (const [id, cat, source, offices, title, body, options] of EVENTS) {
    if (events[id]) issues.push({ where: id, msg: 'duplicate event id' });
    if (titles.has(title)) issues.push({ where: id, msg: 'duplicate title ' + title }); titles.add(title);
    for (const o of options) if (o.length < 3) issues.push({ where: id, msg: 'malformed option' });
    if (!SOURCES.includes(source as EventSource)) issues.push({ where: id, msg: 'unknown source ' + source });
    const offs = Array.from(new Set(offices.split(/\s+/).flatMap((o) => OFF[o] ?? (issues.push({ where: id, msg: 'bad office code ' + o }), []))));
    if (options.length < 2) issues.push({ where: id, msg: 'needs at least 2 options' });
    const ev: GameEvent = { id, category: cat as EventCategory, source: source as EventSource, title, body, offices: offs, weight: id.startsWith('pv-') ? 0 : id.startsWith('fp-') ? 1 : cat === 'inbox' ? 3 : cat === 'decision' ? 2 : 1, options: options.map(([label, explain, eff, nextId, delay], i) => ({ label, explain, effects: parseEffects(eff, id + '#' + i, issues), next: nextId, delay })), crisis: cat === 'crisis' ? id.split('-').slice(0, 2).join('-') : undefined };
    events[id] = ev; list.push(ev);
  }
  for (const ev of dynastyEvents()) { if (events[ev.id]) issues.push({ where: ev.id, msg: 'duplicate event id' }); events[ev.id] = ev; list.push(ev); }
  for (const e of list) for (const o of e.options) if (o.next && !events[o.next]) issues.push({ where: e.id, msg: 'broken link to ' + o.next });
  const bills: BillTemplate[] = BILLS.map(([id, title, issue, position, costBn, revenueBn, reconciliation, eff]) => { if (!ISSUES.includes(issue as Issue)) issues.push({ where: id, msg: 'bad issue' }); return { id, title, issue: issue as Issue, position, costBn, revenueBn, reconciliation, effects: parseEffects(eff, id, issues) }; });
  const eos: EoTemplate[] = EOS.map(([id, title, issue, position, eff, strength]) => { if (!ISSUES.includes(issue as Issue)) issues.push({ where: id, msg: 'bad issue' }); return { id, title, issue: issue as Issue, position, effects: parseEffects(eff, id, issues), strength }; });
  const ids = [...list.map((e) => e.id), ...bills.map((b) => b.id), ...eos.map((e) => e.id)]; const seen = new Set<string>(); for (const i of ids) { if (seen.has(i)) issues.push({ where: i, msg: 'duplicate id across content' }); seen.add(i); }
  cache = { events, list, bills, eos, issues }; return cache;
}
