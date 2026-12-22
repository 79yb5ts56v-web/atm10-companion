import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseSnbt } from '../src/pack/snbt';
import { buildPack, cleanText, readFilter, type PackFiles } from '../src/pack/build';
import { indexPack, prerequisitesToMark, questState } from '../src/pack/graph';
import { makeSearch } from '../src/pack/search';
import manifest from '../src/pack/manifest.json';

describe('quest file reader', () => {
  it('reads nested values, typed numbers and long IDs', () => {
    expect(parseSnbt('{ a: 1.5d, b: [ {c: "x\\\\ny"} ], "d:e": true, f: -6917529027641081856L, g: [L; 1L 2L] }'))
      .toEqual({ a: 1.5, b: [{ c: 'x\\ny' }], 'd:e': true, f: '-6917529027641081856', g: [1, 2] });
  });
  it('rejects truncated files', () => expect(() => parseSnbt('{ a: [1')).toThrow(/Bad quest file/));
  it('strips colour codes and image markers', () => {
    expect(cleanText(['&aHello&r', '{image:atm:x.png}', 'Cats \\& dogs'])).toBe('Hello\n\nCats & dogs');
  });
  it('describes filters', () => {
    expect(readFilter('ftbfiltersystem:item_tag(c:crops)').label).toBe('anything tagged c:crops');
    expect(readFilter('or(item(minecraft:bread)item(minecraft:apple))').itemIds).toEqual(['minecraft:bread', 'minecraft:apple']);
  });
});

// Runs against a local copy of the official pack when ATM10_DIR points at one.
const dir = process.env.ATM10_DIR;
describe.skipIf(!dir || !existsSync(dir))('the real 8.7 quest book', () => {
  const load = () => {
    const files: PackFiles = {};
    for (const f of manifest.files) files[f] = readFileSync(`${dir}/${manifest.root}/${f}`, 'utf8');
    return indexPack(buildPack(files, manifest.version, manifest.commit));
  };
  const ix = load();
  it('imports every chapter and quest', () => {
    expect(ix.pack.chapters).toHaveLength(67);
    expect(ix.pack.quests).toHaveLength(4892);
    expect(ix.pack.quests.filter((q) => !ix.chapter.get(q.chapterId))).toHaveLength(0);
    expect(ix.pack.groups.every((g) => g.title !== 'Other')).toBe(true);
  });
  it('resolves reward table names', () => {
    const vague = ix.pack.quests.flatMap((q) => q.rewards).filter((r) => r.label.endsWith('a reward table'));
    console.log('rewards with unresolved tables:', vague.length);
    expect(vague.length).toBeLessThan(100);
  });
  it('tracks unlocking', () => {
    const q = ix.pack.quests.find((q) => q.title === 'An Iron Pick')!;
    expect(questState(ix, q, new Set())).toBe('locked');
    const before = prerequisitesToMark(ix, q.id, new Set());
    expect(before.length).toBeGreaterThan(3);
    expect(questState(ix, q, new Set(before))).toBe('ready');
  });
  it('finds food quests from a plain question', () => {
    const hits = makeSearch(ix).quests('food farming', 8);
    expect(hits.some((q) => ix.chapter.get(q.chapterId)!.title === 'Food and Farming')).toBe(true);
  });
});
