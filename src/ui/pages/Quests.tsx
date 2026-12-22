import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import * as act from '../../logic/actions';
import { downloadPack, PACK_SOURCE } from '../../pack/download';
import { orderChapter, prerequisitesToMark, questState, realDeps } from '../../pack/graph';
import { modName, nsOf } from '../../pack/names';
import type { Quest } from '../../pack/types';
import { useDone, usePack, useTitle, type LoadedPack } from '../hooks';

export function PackCard() {
  const pack = usePack();
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const run = async () => {
    setError('');
    setProgress('Starting download');
    try {
      const data = await downloadPack((done, total) => setProgress(`Downloaded ${done} of ${total} files`));
      await db.pack.put({ id: 'pack', data });
    } catch (e) { setError((e as Error).message); }
    setProgress('');
  };
  return (
    <section className="panel stack">
      <h2>Quest book</h2>
      {pack
        ? <p>ATM10 {pack.ix.pack.version}: {pack.ix.pack.quests.length.toLocaleString()} quests in {pack.ix.pack.chapters.length} chapters, saved on this device.</p>
        : <p>Download the ATM10 {PACK_SOURCE.version} quest book once, about 5 MB. After that it works offline.</p>}
      <p className="small muted">Fetched from All the Mods’ own repository (version {PACK_SOURCE.version}, commit {PACK_SOURCE.commit.slice(0, 8)}). The quests belong to the ATM team, all rights reserved, and are for your personal use.</p>
      <div className="row">
        <button className={pack ? '' : 'primary'} disabled={!!progress} onClick={run}>{pack ? 'Download again' : 'Download quest book'}</button>
        {progress && <span role="status">{progress}</span>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

export function QuestRow({ pack, quest, done, showChapter }: { pack: LoadedPack; quest: Quest; done: ReadonlySet<string>; showChapter?: boolean }) {
  const state = questState(pack.ix, quest, done);
  return (
    <li>
      <Link className="line" to={`/quests/${quest.id}`}>
        <span className={`dot ${state}`} />
        <span>{quest.title}{showChapter && <span className="muted small"> in {pack.ix.chapter.get(quest.chapterId)!.title}</span>}</span>
        <span className="muted small">{state === 'done' ? 'Done' : state === 'ready' ? 'Ready' : 'Locked'}</span>
      </Link>
    </li>
  );
}

export function Quests() {
  useTitle('Quests');
  const pack = usePack();
  const done = useDone();
  const [query, setQuery] = useState(() => sessionStorage.getItem('questQuery') ?? '');
  const results = useMemo(() => (pack && query.trim() ? pack.search.quests(query) : []), [pack, query]);
  if (pack === undefined) return <p>Loading the quest book</p>;
  if (!pack) return <><h1>Quests</h1><PackCard /></>;
  const { pack: book } = pack.ix;
  const groups = [{ id: '', title: 'Start here' }, ...book.groups];
  return (
    <>
      <h1>Quests</h1>
      <input type="search" aria-label="Search quests" placeholder="Search names and descriptions" value={query}
        onChange={(e) => { setQuery(e.target.value); sessionStorage.setItem('questQuery', e.target.value); }} />
      {query.trim() ? (
        <section className="panel">
          {results.length
            ? <ul className="plain lines">{results.map((q) => <QuestRow key={q.id} pack={pack} quest={q} done={done} showChapter />)}</ul>
            : <p>No quests match. Try a shorter word, like “wheat” or “furnace”.</p>}
        </section>
      ) : groups.map((g) => {
        const chapters = book.chapters.filter((c) => (book.groups.some((x) => x.id === c.group) ? c.group : '') === g.id).sort((a, b) => a.order - b.order);
        if (!chapters.length) return null;
        return (
          <section className="panel" key={g.id}>
            <h2>{g.title}</h2>
            <ul className="plain lines">
              {chapters.map((c) => (
                <li key={c.id}>
                  <Link className="line" to={`/quests/chapter/${c.id}`}>
                    <span className={`dot ${c.questIds.length && c.questIds.every((id) => done.has(id)) ? 'done' : ''}`} />
                    <span>{c.title}</span>
                    <span className="muted small">{c.questIds.filter((id) => done.has(id)).length} of {c.questIds.length}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

export function Chapter() {
  const { id = '' } = useParams();
  const pack = usePack();
  const done = useDone();
  const [filter, setFilter] = useState<'all' | 'ready'>('all');
  const [limit, setLimit] = useState(60);
  const chapter = pack?.ix.chapter.get(id);
  useTitle(chapter?.title ?? 'Chapter');
  const ordered = useMemo(() => (pack ? orderChapter(pack.ix, id).filter((q) => !q.hidden) : []), [pack, id]);
  if (pack === undefined) return <p>Loading the quest book</p>;
  if (!pack || !chapter) return <p>That chapter isn’t in the downloaded quest book. <Link to="/quests">Back to quests</Link></p>;
  const shown = filter === 'ready' ? ordered.filter((q) => questState(pack.ix, q, done) === 'ready') : ordered;
  return (
    <>
      <header>
        <Link to="/quests" className="small">All chapters</Link>
        <h1>{chapter.title}</h1>
        {chapter.subtitle && <p className="muted">{chapter.subtitle}</p>}
      </header>
      <div className="row">
        <button className={filter === 'all' ? 'primary' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All quests</button>
        <button className={filter === 'ready' ? 'primary' : ''} aria-pressed={filter === 'ready'} onClick={() => setFilter('ready')}>Ready to do</button>
      </div>
      <section className="panel">
        <ul className="plain lines">{shown.slice(0, limit).map((q) => <QuestRow key={q.id} pack={pack} quest={q} done={done} />)}</ul>
        {!shown.length && <p>Nothing is ready here yet. Switch to All quests to see what comes first.</p>}
        {shown.length > limit && <button onClick={() => setLimit(limit + 100)}>Show more</button>}
      </section>
    </>
  );
}

export function QuestPage() {
  const { id = '' } = useParams();
  const pack = usePack();
  const done = useDone();
  const navigate = useNavigate();
  const mark = useLiveQuery(() => db.marks.get(id), [id]);
  const [note, setNote] = useState<{ quest: string; text: string; undo?: string[] }>();
  const q = pack?.ix.quest.get(id);
  useTitle(q?.title ?? 'Quest');
  if (pack === undefined) return <p>Loading the quest book</p>;
  if (!pack || !q) return <p>That quest isn’t in the downloaded quest book. <Link to="/quests">Back to quests</Link></p>;
  const chapter = pack.ix.chapter.get(q.chapterId)!;
  const state = questState(pack.ix, q, done);
  const needs = realDeps(pack.ix, q).map((d) => pack.ix.quest.get(d)!);
  const unlocks = (pack.ix.unlocks.get(q.id) ?? []).map((d) => pack.ix.quest.get(d)!);
  const before = prerequisitesToMark(pack.ix, q.id, done);
  const mods = [...new Set(q.tasks.map((t) => t.itemId && nsOf(t.itemId)).filter((n): n is string => !!n && n !== 'minecraft' && n !== 'ftbfiltersystem'))];
  const anyOne = q.depMode.startsWith('one_') && needs.length > 1;

  const catchUp = async () => {
    const ids = [...before, q.id].filter((x) => !done.has(x));
    if (!confirm(`Mark this quest and ${before.length} earlier ones as done?`)) return;
    await act.markQuests(ids, { done: true });
    setNote({ quest: q.id, text: `Marked ${ids.length} quests done.`, undo: ids });
  };
  const toObjective = async (primary: boolean) => {
    await act.addObjective(q.title, q.tasks.map((t) => (t.kind === 'checkmark' ? q.title : `${t.count && t.count > 1 ? `${t.count} × ` : ''}${t.label}`)), { primary, questId: q.id });
    if (primary) navigate('/'); else setNote({ quest: q.id, text: 'Added to your side quests.' });
  };

  return (
    <>
      <header>
        <Link to={`/quests/chapter/${chapter.id}`} className="small">{chapter.title}</Link>
        <h1>{q.title}</h1>
        {q.subtitle && <p className="muted">{q.subtitle}</p>}
        <span className="row"><span className={`dot ${state}`} />{state === 'done' ? 'Done' : state === 'ready' ? 'Ready to do' : 'Locked until earlier quests are done'}{q.optional ? ' (optional)' : ''}</span>
      </header>
      <div className="row">
        <button className={state === 'done' ? '' : 'primary'} onClick={() => act.markQuests([q.id], { done: state !== 'done' })}>{state === 'done' ? 'Mark not done' : 'Mark done'}</button>
        <button aria-pressed={!!mark?.saved} onClick={() => act.markQuests([q.id], { saved: !mark?.saved })}>{mark?.saved ? 'Saved for later ✓' : 'Save for later'}</button>
        {before.length > 0 && state !== 'done' && <button onClick={catchUp}>Mark done with everything before it</button>}
      </div>
      {note?.quest === q.id && (
        <p role="status">{note.text} {note.undo && <button className="quiet" onClick={async () => { await act.markQuests(note.undo!, { done: false }); setNote(undefined); }}>Undo</button>}</p>
      )}
      {q.desc && <section className="panel"><p className="pre">{q.desc}</p></section>}
      <section className="panel">
        <h2>What it asks for</h2>
        <ul className="plain lines">
          {q.tasks.map((t, i) => (
            <li key={i}>
              <span>{t.count && t.count > 1 ? `${t.count.toLocaleString()} × ` : ''}{t.itemId ? <Link to={`/items/${encodeURIComponent(t.itemId)}`}>{t.label}</Link> : t.label}</span>
              {t.itemId && <span className="muted small">{t.itemId}</span>}
            </li>
          ))}
        </ul>
      </section>
      <div className="row">
        <button onClick={() => toObjective(true)}>Make this my objective</button>
        <button onClick={() => toObjective(false)}>Add to side quests</button>
      </div>
      <section className="panel">
        <h2>Comes after</h2>
        {anyOne && <p className="small muted">Any one of these is enough.</p>}
        {needs.length ? <ul className="plain lines">{needs.map((n) => <QuestRow key={n.id} pack={pack} quest={n} done={done} showChapter={n.chapterId !== q.chapterId} />)}</ul> : <p>Nothing. You can start this any time.</p>}
      </section>
      <section className="panel">
        <h2>Leads to</h2>
        {unlocks.length ? <ul className="plain lines">{unlocks.map((n) => <QuestRow key={n.id} pack={pack} quest={n} done={done} showChapter={n.chapterId !== q.chapterId} />)}</ul> : <p>No later quests depend on this one.</p>}
      </section>
      {q.rewards.length > 0 && (
        <section className="panel">
          <h2>Rewards</h2>
          <ul className="plain lines">
            {q.rewards.map((r, i) => <li key={i}><span>{r.count && r.count > 1 ? `${r.count} × ` : ''}{r.itemId ? <Link to={`/items/${encodeURIComponent(r.itemId)}`}>{r.label}</Link> : r.label}</span></li>)}
          </ul>
        </section>
      )}
      {mods.length > 0 && <p>Mods involved: {mods.map((ns, i) => <span key={ns}>{i > 0 && ', '}<Link to={`/items/mod/${ns}`}>{modName(ns)}</Link></span>)}</p>}
    </>
  );
}
