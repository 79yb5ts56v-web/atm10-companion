import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { indexPack, type PackIndex } from '../pack/graph';
import { makeSearch, type PackSearch } from '../pack/search';

export interface LoadedPack { ix: PackIndex; search: PackSearch }
const PackContext = createContext<LoadedPack | null | undefined>(undefined);
/** undefined while loading, null when the quest book hasn't been downloaded. */
export const usePack = () => useContext(PackContext);

export function PackProvider({ children }: { children: ReactNode }) {
  const row = useLiveQuery(async () => (await db.pack.get('pack')) ?? null);
  const value = useMemo(() => {
    if (row === undefined) return undefined;
    if (!row) return null;
    const ix = indexPack(row.data);
    return { ix, search: makeSearch(ix) };
  }, [row?.data.importedAt, row === undefined, row === null]);
  return <PackContext.Provider value={value}>{children}</PackContext.Provider>;
}

export function useDone(): ReadonlySet<string> {
  const marks = useLiveQuery(() => db.marks.toArray(), [], []);
  return useMemo(() => new Set(marks.filter((m) => m.done).map((m) => m.id)), [marks]);
}

export function AddLine({ label, button = 'Add', onAdd }: { label: string; button?: string; onAdd: (text: string) => unknown }) {
  const [text, setText] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void onAdd(text.trim());
    setText('');
  };
  return (
    <form className="inline" onSubmit={submit}>
      <input aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit">{button}</button>
    </form>
  );
}

export function useTitle(title: string) {
  useEffect(() => { document.title = `${title} · ATM10 Companion`; window.scrollTo(0, 0); }, [title]);
}
