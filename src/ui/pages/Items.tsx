import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { modName, nsOf, pretty } from '../../pack/names';
import { useDone, usePack, useTitle, type LoadedPack } from '../hooks';
import { PackCard, QuestRow } from './Quests';

const GUESS = 'Item names are worked out from item IDs, so a few may differ from the in-game name. Recipes aren’t in the app yet: press R on the item in JEI.';

function ItemLink({ id }: { id: string }) {
  return <li><Link className="line" to={`/items/${encodeURIComponent(id)}`}><span className="dot" /><span>{pretty(id)}</span><span className="muted small">{modName(nsOf(id))}</span></Link></li>;
}
const ModLink = ({ ns }: { ns: string }) => <li><Link className="line" to={`/items/mod/${ns}`}><span className="dot ready" /><span>{modName(ns)}</span><span className="muted small">Mod</span></Link></li>;

function useModList(pack: LoadedPack | null | undefined) {
  return useMemo(() => (pack ? [...pack.ix.modChapters.keys()].sort((a, b) => modName(a).localeCompare(modName(b))) : []), [pack]);
}

export function Items() {
  useTitle('Items and mods');
  const pack = usePack();
  const [query, setQuery] = useState(() => sessionStorage.getItem('itemQuery') ?? '');
  const results = useMemo(() => (pack && query.trim() ? pack.search.things(query) : []), [pack, query]);
  const mods = useModList(pack);
  if (pack === undefined) return <p>Loading the quest book</p>;
  if (!pack) return <><h1>Items and mods</h1><PackCard /></>;
  return (
    <>
      <h1>Items and mods</h1>
      <input type="search" aria-label="Search items and mods" placeholder="Search for an item or mod" value={query}
        onChange={(e) => { setQuery(e.target.value); sessionStorage.setItem('itemQuery', e.target.value); }} />
      <section className="panel">
        {!query.trim() && <h2>Mods with their own quests</h2>}
        <ul className="plain lines">
          {query.trim()
            ? results.map((r) => (r.kind === 'mod' ? <ModLink key={r.id} ns={r.id.slice(4)} /> : <ItemLink key={r.id} id={r.id} />))
            : mods.map((ns) => <ModLink key={ns} ns={ns} />)}
        </ul>
        {query.trim() && !results.length && <p>Nothing in the quest book matches. Items that no quest mentions won’t appear yet.</p>}
      </section>
      <p className="small muted">{GUESS}</p>
    </>
  );
}

export function ModPage() {
  const { ns = '' } = useParams();
  const pack = usePack();
  const done = useDone();
  const [limit, setLimit] = useState(40);
  useTitle(modName(ns));
  if (pack === undefined) return <p>Loading the quest book</p>;
  if (!pack) return <PackCard />;
  const items = [...pack.ix.items.keys()].filter((id) => nsOf(id) === ns).sort();
  const chapters = (pack.ix.modChapters.get(ns) ?? []).map((id) => pack.ix.chapter.get(id)!);
  return (
    <>
      <header><Link to="/items" className="small">Items and mods</Link><h1>{modName(ns)}</h1></header>
      {chapters.map((c) => {
        const quests = c.questIds.map((id) => pack.ix.quest.get(id)!).filter((q) => !q.hidden);
        const intro = quests.find((q) => q.desc && !q.deps.length) ?? quests.find((q) => q.desc);
        return (
          <section className="panel" key={c.id}>
            <h2>{c.title}</h2>
            {intro && <><p className="pre">{intro.desc}</p><p className="small muted">From the quest book.</p></>}
            <p><Link to={`/quests/chapter/${c.id}`}>See all {quests.length} quests</Link></p>
            <h3>Where to start</h3>
            <ul className="plain lines">{quests.filter((q) => !done.has(q.id)).slice(0, 4).map((q) => <QuestRow key={q.id} pack={pack} quest={q} done={done} />)}</ul>
          </section>
        );
      })}
      {!chapters.length && <p>This mod has no quest chapter of its own. Its items below still link to the quests that use them.</p>}
      <section className="panel">
        <h2>Items in quests</h2>
        <ul className="plain lines">{items.slice(0, limit).map((id) => <ItemLink key={id} id={id} />)}</ul>
        {items.length > limit && <button onClick={() => setLimit(limit + 100)}>Show more</button>}
      </section>
      <p className="small muted">{GUESS}</p>
    </>
  );
}

export function ItemPage() {
  const { id = '' } = useParams();
  const pack = usePack();
  const done = useDone();
  useTitle(pretty(id));
  if (pack === undefined) return <p>Loading the quest book</p>;
  if (!pack) return <PackCard />;
  const entry = pack.ix.items.get(id);
  const list = (title: string, ids: string[]) => ids.length > 0 && (
    <section className="panel">
      <h2>{title}</h2>
      <ul className="plain lines">{ids.slice(0, 30).map((q) => <QuestRow key={q} pack={pack} quest={pack.ix.quest.get(q)!} done={done} showChapter />)}</ul>
      {ids.length > 30 && <p className="small muted">And {ids.length - 30} more.</p>}
    </section>
  );
  return (
    <>
      <header>
        <Link to="/items" className="small">Items and mods</Link>
        <h1>{pretty(id)}</h1>
        <p className="muted small">{id}, from <Link to={`/items/mod/${nsOf(id)}`}>{modName(nsOf(id))}</Link></p>
      </header>
      {entry ? <>{list('Quests that ask for it', entry.asks)}{list('Quests that reward it', entry.gives)}</> : <p>No quest mentions this item.</p>}
      <p className="small muted">{GUESS}</p>
    </>
  );
}
