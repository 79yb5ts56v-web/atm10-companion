import { parseSnbt, type Snbt } from './snbt';
import { modName, nsOf, pretty } from './names';
import type { Chapter, Pack, PackReward, PackTask, Quest } from './types';

type Obj = { [key: string]: Snbt };
const obj = (v: Snbt | undefined): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v: Snbt | undefined): Snbt[] => (Array.isArray(v) ? v : []);
const str = (v: Snbt | undefined): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const num = (v: Snbt | undefined): number => Number(v ?? 0) || 0;

function flattenJson(v: unknown): string {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(flattenJson).join('');
  if (v && typeof v === 'object') {
    const o = v as { text?: unknown; extra?: unknown };
    return flattenJson(o.text ?? '') + flattenJson(o.extra ?? []);
  }
  return '';
}

/** Removes Minecraft colour codes, page breaks, image markers and JSON text wrappers. */
export function cleanText(input: Snbt | undefined): string {
  const lines = Array.isArray(input) ? input.map(str) : [str(input)];
  return lines
    .map((line) => {
      const t = line.trim();
      if (/^\{(image:|@)/.test(t)) return '';
      if (/^[[{]/.test(t)) {
        try { return flattenJson(JSON.parse(t)); } catch { return line; }
      }
      return line;
    })
    .join('\n')
    .replace(/\\n/g, '\n')
    .replace(/\\&/g, '\u0000')
    .replace(/&[0-9a-fk-or]/gi, '')
    .replace(/\u0000/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Turns an FTB filter expression such as `or(item(a:b)item_tag(c:d))` into something readable. */
export function readFilter(expr: string): { label: string; itemIds: string[]; tag?: string } {
  const itemIds = [...expr.matchAll(/(?<![a-z_])item\(([a-z0-9_.-]+:[a-z0-9_./-]+)/g)].map((m) => m[1]);
  const tags = [...expr.matchAll(/item_tag\(([a-z0-9_.-]+:[a-z0-9_./-]+)/g)].map((m) => m[1]);
  const parts = [...itemIds.map(pretty), ...tags.map((t) => `anything tagged ${t}`)];
  const shown = parts.slice(0, 4).join(', ') + (parts.length > 4 ? `, and ${parts.length - 4} more` : '');
  const joiner = /(^|:)(ftbfiltersystem:)?and\(/.test(expr) ? 'All of: ' : parts.length > 1 ? 'One of: ' : '';
  return { label: parts.length ? joiner + shown : 'A filtered item (check the in-game quest book)', itemIds, tag: tags[0] };
}

function itemRef(v: Snbt | undefined): { id: string; count: number; filter?: string } {
  if (typeof v === 'string') return { id: v, count: 1 };
  const o = obj(v);
  const filter = str(obj(o.components)['ftbfiltersystem:filter']);
  return { id: str(o.id), count: num(o.count) || 1, filter: filter || undefined };
}

function readTask(t: Obj, lang: Obj): PackTask {
  const kind = str(t.type);
  const custom = cleanText(lang[`task.${str(t.id)}.title`]);
  const named = (label: string, extra: Partial<PackTask> = {}): PackTask => ({ kind, ...extra, label: custom || label });
  switch (kind) {
    case 'item': {
      const ref = itemRef(t.item);
      const count = num(t.count) || ref.count;
      if (ref.filter) {
        const f = readFilter(ref.filter);
        return named(f.label, { itemIds: f.itemIds, tag: f.tag, count });
      }
      return named(pretty(ref.id), { itemId: ref.id, count });
    }
    case 'kill': return named(`Defeat ${pretty(str(t.entity))}`, { count: num(t.value) || 1 });
    case 'structure': return named(`Find a structure: ${pretty(str(t.structure))}`);
    case 'biome': return named(`Visit a biome: ${pretty(str(t.biome))}`);
    case 'dimension': return named(`Travel to ${pretty(str(t.dimension))}`);
    case 'advancement': return named(`Earn advancement: ${pretty(str(t.advancement))}`);
    case 'observation': return named(`Look at ${pretty(str(t.to_observe).replace(/^#/, ''))}`);
    case 'checkmark': return named('Tick it off yourself');
    default: return named(pretty(kind));
  }
}

export interface PackFiles { [path: string]: string }

export function buildPack(files: PackFiles, version: string, commit: string): Pack {
  const read = (path: string): Obj => {
    if (!(path in files)) throw new Error(`Missing quest file: ${path}`);
    try { return obj(parseSnbt(files[path])); } catch (e) { throw new Error(`${path}: ${(e as Error).message}`); }
  };
  const paths = Object.keys(files);
  const lang: Obj = {};
  for (const p of paths.filter((p) => p.startsWith('lang/en_us/'))) Object.assign(lang, read(p));

  // Reward entries point at tables by the signed 64-bit form of the table's hex ID.
  const tables = new Map<string, string>();
  for (const p of paths.filter((p) => p.startsWith('reward_tables/'))) {
    const id = str(read(p).id);
    if (!id) continue;
    const title = cleanText(lang[`reward_table.${id}.title`]) || pretty(p.split('/').pop()!.replace('.snbt', ''));
    tables.set(BigInt.asIntN(64, BigInt(`0x${id}`)).toString(), title);
  }
  const readReward = (r: Obj): PackReward => {
    const kind = str(r.type);
    const custom = cleanText(lang[`reward.${str(r.id)}.title`]);
    if (kind === 'item') {
      const ref = itemRef(r.item);
      return { kind, label: custom || pretty(ref.id), itemId: ref.id, count: num(r.count) || ref.count };
    }
    if (kind === 'xp') return { kind, label: `${num(r.xp)} XP` };
    if (kind === 'xp_levels') return { kind, label: `${num(r.xp_levels)} XP levels` };
    if (kind === 'random' || kind === 'choice' || kind === 'loot') {
      const table = tables.get(str(r.table_id));
      const lead = kind === 'choice' ? 'Your choice from' : kind === 'loot' ? 'Loot from' : 'Random pick from';
      return { kind, label: custom || (table ? `${lead} ${table}` : `${lead} a reward table`) };
    }
    return { kind, label: custom || pretty(kind) };
  };

  const groups = arr(read('chapter_groups.snbt').chapter_groups).map((g) => {
    const id = str(obj(g).id);
    return { id, title: cleanText(lang[`chapter_group.${id}.title`]) || 'Other' };
  });

  const chapters: Chapter[] = [];
  const quests: Quest[] = [];
  for (const path of paths.filter((p) => p.startsWith('chapters/')).sort()) {
    const c = read(path);
    const chapterId = str(c.id);
    const chapter: Chapter = {
      id: chapterId,
      title: cleanText(lang[`chapter.${chapterId}.title`]) || pretty(str(c.filename)),
      subtitle: cleanText(lang[`chapter.${chapterId}.chapter_subtitle`]),
      group: str(c.group),
      order: num(c.order_index),
      questIds: [],
    };
    for (const raw of arr(c.quests)) {
      const q = obj(raw);
      const id = str(q.id);
      const tasks = arr(q.tasks).map((t) => readTask(obj(t), lang));
      const own = cleanText(lang[`quest.${id}.title`]);
      quests.push({
        id,
        chapterId,
        title: own || tasks[0]?.label || 'Untitled quest',
        titleGuessed: !own,
        subtitle: cleanText(lang[`quest.${id}.quest_subtitle`]),
        desc: cleanText(lang[`quest.${id}.quest_desc`]),
        deps: arr(q.dependencies).map(str),
        depMode: (str(q.dependency_requirement) || 'all_completed') as Quest['depMode'],
        minDeps: num(q.min_required_dependencies),
        optional: q.optional === true,
        hidden: q.invisible === true,
        tasks,
        rewards: arr(q.rewards).map((r) => readReward(obj(r))),
      });
      chapter.questIds.push(id);
    }
    chapters.push(chapter);
  }
  return { version, commit, importedAt: Date.now(), groups, chapters, quests };
}

export { modName, nsOf };
