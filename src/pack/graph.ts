import { nsOf } from './names';
import type { Chapter, Pack, Quest } from './types';

export interface ItemEntry { id: string; asks: string[]; gives: string[] }
export interface PackIndex {
  pack: Pack;
  quest: Map<string, Quest>;
  chapter: Map<string, Chapter>;
  unlocks: Map<string, string[]>;
  items: Map<string, ItemEntry>;
  /** Mod namespace to the chapters mostly about it. */
  modChapters: Map<string, string[]>;
}

export function indexPack(pack: Pack): PackIndex {
  const quest = new Map(pack.quests.map((q) => [q.id, q]));
  const chapter = new Map(pack.chapters.map((c) => [c.id, c]));
  const unlocks = new Map<string, string[]>();
  const items = new Map<string, ItemEntry>();
  const entry = (id: string) => {
    let e = items.get(id);
    if (!e) items.set(id, (e = { id, asks: [], gives: [] }));
    return e;
  };
  const push = (list: string[], v: string) => { if (list[list.length - 1] !== v) list.push(v); };
  for (const q of pack.quests) {
    for (const d of q.deps) if (quest.has(d)) unlocks.set(d, [...(unlocks.get(d) ?? []), q.id]);
    for (const t of q.tasks) for (const id of t.itemId ? [t.itemId] : t.itemIds ?? []) push(entry(id).asks, q.id);
    for (const r of q.rewards) if (r.itemId) push(entry(r.itemId).gives, q.id);
  }
  const modChapters = new Map<string, string[]>();
  for (const c of pack.chapters) {
    const counts = new Map<string, number>();
    for (const id of c.questIds)
      for (const t of quest.get(id)!.tasks) {
        const ns = t.itemId && nsOf(t.itemId);
        if (ns && ns !== 'minecraft' && ns !== 'ftbfiltersystem') counts.set(ns, (counts.get(ns) ?? 0) + 1);
      }
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    for (const [ns, n] of counts) if (n >= 3 && n / total >= 0.25) modChapters.set(ns, [...(modChapters.get(ns) ?? []), c.id]);
  }
  return { pack, quest, chapter, unlocks, items, modChapters };
}

export type QuestState = 'done' | 'ready' | 'locked';

/** Prerequisites that exist in the imported book. A few point at things we can't resolve and are ignored. */
export const realDeps = (ix: PackIndex, q: Quest): string[] => q.deps.filter((d) => ix.quest.has(d));

export function questState(ix: PackIndex, q: Quest, done: ReadonlySet<string>): QuestState {
  if (done.has(q.id)) return 'done';
  const deps = realDeps(ix, q);
  if (!deps.length) return 'ready';
  const met = deps.filter((d) => done.has(d)).length;
  if (q.minDeps > 0) return met >= q.minDeps ? 'ready' : 'locked';
  if (q.depMode.startsWith('one_')) return met > 0 ? 'ready' : 'locked';
  return met === deps.length ? 'ready' : 'locked';
}

/** Unfinished quests that must come first. For "any one of" requirements no branch is assumed. */
export function prerequisitesToMark(ix: PackIndex, id: string, done: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  const seen = new Set<string>([id]);
  const walk = (qid: string) => {
    const q = ix.quest.get(qid)!;
    const deps = realDeps(ix, q);
    if (q.depMode.startsWith('one_') && deps.length > 1) return;
    if (q.minDeps > 0 && q.minDeps < deps.length) return;
    for (const d of deps) {
      if (seen.has(d)) continue;
      seen.add(d);
      if (!done.has(d)) out.add(d);
      walk(d);
    }
  };
  walk(id);
  return [...out];
}

/** Quests ordered so prerequisites come before what they unlock. */
export function orderChapter(ix: PackIndex, chapterId: string): Quest[] {
  const ids = ix.chapter.get(chapterId)?.questIds ?? [];
  const inChapter = new Set(ids);
  const seen = new Set<string>();
  const out: Quest[] = [];
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const d of ix.quest.get(id)!.deps) if (inChapter.has(d)) visit(d);
    out.push(ix.quest.get(id)!);
  };
  ids.forEach(visit);
  return out;
}
