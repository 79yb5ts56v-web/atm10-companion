import MiniSearch from 'minisearch';
import { modName, nsOf, pretty } from './names';
import type { PackIndex } from './graph';

const STOP = new Set('a am an and any are at be but by can do does find for from get how i im in is it make me more most my need of on or out should some struggling that the there to tonight up way what whats cant dont im ive right now need needs practical best good some more stuff with work you efficient constantly running keep'.split(' '));

export const terms = (text: string): string[] =>
  text.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));

/** Extra search words for common early-game problems. They only widen the search; they are not shown as facts. */
const RELATED: Record<string, string[]> = { fortress: ['blaze'], iron: ['ingot', 'ore'], food: ['farming', 'crops'] };
export const expand = (words: string[]): string[] => [...new Set(words.flatMap((w) => [w, ...(RELATED[w] ?? [])]))];

export function makeSearch(ix: PackIndex) {
  const quests = new MiniSearch<{ id: string; title: string; chapter: string; desc: string; asks: string }>({
    fields: ['title', 'chapter', 'desc', 'asks'],
    tokenize: (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),
    searchOptions: { boost: { title: 3, asks: 2, chapter: 1.5 }, prefix: (t) => t.length > 2, fuzzy: (t) => (t.length > 4 ? 0.2 : false) },
  });
  quests.addAll(ix.pack.quests.filter((q) => !q.hidden).map((q) => ({
    id: q.id,
    title: q.title,
    chapter: ix.chapter.get(q.chapterId)!.title,
    desc: `${q.subtitle} ${q.desc}`,
    asks: q.tasks.map((t) => `${t.label} ${t.itemId ?? ''}`).join(' '),
  })));

  const things = new MiniSearch<{ id: string; name: string; mod: string; kind: 'item' | 'mod' }>({
    fields: ['name', 'mod'],
    storeFields: ['kind'],
    tokenize: (s) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),
    searchOptions: { boost: { name: 3 }, prefix: true, fuzzy: (t) => (t.length > 4 ? 0.2 : false), combineWith: 'AND' },
  });
  const mods = new Set<string>();
  const docs = [...ix.items.keys()].filter((id) => nsOf(id) !== 'ftbfiltersystem').map((id) => {
    mods.add(nsOf(id));
    return { id, name: pretty(id), mod: modName(nsOf(id)), kind: 'item' as const };
  });
  things.addAll([...docs, ...[...mods].map((ns) => ({ id: `mod:${ns}`, name: modName(ns), mod: '', kind: 'mod' as const }))]);

  return {
    quests: (q: string, limit = 40) => quests.search(q).slice(0, limit).map((r) => ix.quest.get(r.id as string)!),
    things: (q: string, limit = 40) =>
      things.search(q).slice(0, limit).map((r) => ({ id: r.id as string, kind: r.kind as 'item' | 'mod' }))
        .sort((a, b) => Number(b.kind === 'mod') - Number(a.kind === 'mod')),
  };
}
export type PackSearch = ReturnType<typeof makeSearch>;
