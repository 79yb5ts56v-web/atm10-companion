import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, uid, type Level, type Profile } from '../../db';
import * as act from '../../logic/actions';
import { AddLine, usePack, useTitle } from '../hooks';

const LEVELS: [Level, string][] = [['none', 'None'], ['short', 'Running short'], ['ok', 'Comfortable'], ['plenty', 'Plenty']];
const LISTS = [['equipment', 'Equipment'], ['infrastructure', 'Machines and infrastructure'], ['modsExplored', 'Mods explored'], ['obstacles', 'Obstacles'], ['priorities', 'Priorities']] as const;
const date = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });

export function Progress() {
  useTitle('Progress');
  const pack = usePack();
  const data = useLiveQuery(async () => ({
    profile: await db.profile.get('me'),
    milestones: await db.milestones.orderBy('order').toArray(),
    marks: await db.marks.toArray(),
    finished: await db.objectives.where('status').equals('done').toArray(),
    sessions: (await db.sessions.orderBy('startedAt').reverse().toArray()).filter((s) => s.endedAt),
    ideas: await db.ideas.orderBy('createdAt').reverse().toArray(),
  }));
  if (!data?.profile) return null;
  const p = data.profile;
  const save = (patch: Partial<Profile>) => db.profile.update('me', { ...patch, updatedAt: Date.now() });
  const saved = data.marks.filter((m) => m.saved);

  return (
    <>
      <h1>Progress</h1>
      <section className="panel stack">
        <label>Progression stage
          <select value={p.stage} onChange={(e) => save({ stage: e.target.value })}>
            {['Early game', 'Mid game', 'Late game', 'Chasing the ATM Star'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>Where things stand
          <textarea defaultValue={p.summary} key={p.summary} onBlur={(e) => save({ summary: e.target.value })} />
        </label>
      </section>

      <section className="panel stack">
        <h2>Milestones</h2>
        <ul className="plain lines">
          {data.milestones.map((m) => (
            <li key={m.id}>
              <label className="row" style={{ color: 'var(--text)', fontSize: 17, display: 'flex', minHeight: 44 }}>
                <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={m.done} onChange={() => db.milestones.update(m.id, { done: !m.done, updatedAt: Date.now() })} />
                {m.title}
              </label>
              <button className="quiet" aria-label={`Delete milestone: ${m.title}`} onClick={() => db.milestones.delete(m.id)}>Delete</button>
            </li>
          ))}
        </ul>
        <AddLine label="New milestone" onAdd={(title) => db.milestones.add({ id: uid(), title, done: false, order: Date.now(), updatedAt: Date.now() })} />
      </section>

      <section className="panel stack">
        <h2>Resources</h2>
        <ul className="plain lines">
          {p.resources.map((r) => (
            <li key={r.name}>
              <span style={{ flex: 1 }}>{r.name}</span>
              <select aria-label={`${r.name} level`} style={{ width: 'auto' }} value={r.level}
                onChange={(e) => save({ resources: p.resources.map((x) => (x.name === r.name ? { ...x, level: e.target.value as Level } : x)) })}>
                {LEVELS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
              </select>
              <button className="quiet" aria-label={`Delete resource: ${r.name}`} onClick={() => save({ resources: p.resources.filter((x) => x.name !== r.name) })}>Delete</button>
            </li>
          ))}
        </ul>
        <AddLine label="Track another resource" onAdd={(name) => p.resources.some((r) => r.name.toLowerCase() === name.toLowerCase()) || save({ resources: [...p.resources, { name, level: 'ok' }] })} />
      </section>

      {LISTS.map(([key, title]) => (
        <section className="panel stack" key={key}>
          <h2>{title}</h2>
          <ul className="plain lines">
            {p[key].map((v, i) => (
              <li key={`${v}-${i}`}><span>{v}</span><button className="quiet" aria-label={`Delete: ${v}`} onClick={() => save({ [key]: p[key].filter((_, j) => j !== i) })}>Delete</button></li>
            ))}
          </ul>
          <AddLine label={`Add to ${title.toLowerCase()}`} onAdd={(v) => save({ [key]: [...p[key], v] })} />
        </section>
      ))}

      <section className="panel stack">
        <h2>Quests</h2>
        <p>{data.marks.filter((m) => m.done).length} marked done{pack ? ` of ${pack.ix.pack.quests.length}` : ''}.</p>
        {pack && saved.length > 0 && (
          <ul className="plain lines">
            {saved.map((m) => pack.ix.quest.get(m.id)).filter((q) => !!q).map((q) => <li key={q.id}><Link className="line" to={`/quests/${q.id}`}><span className="dot" /><span>{q.title}</span></Link></li>)}
          </ul>
        )}
        <Link to="/quests">Open the quest book</Link>
      </section>

      {data.ideas.length > 0 && (
        <section className="panel">
          <h2>All ideas</h2>
          <ul className="plain lines">
            {data.ideas.map((i) => (
              <li key={i.id}><span className="pre">{i.text}</span>
                <span className="row">
                  <button className="quiet" onClick={async () => { await act.addObjective(i.text); await db.ideas.delete(i.id); }}>Make side quest</button>
                  <button className="quiet" onClick={() => db.ideas.delete(i.id)}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.finished.length > 0 && (
        <section className="panel">
          <h2>Finished objectives</h2>
          <ul className="plain lines">
            {data.finished.map((o) => <li key={o.id}><span>{o.title}</span><button className="quiet" onClick={() => act.makePrimary(o.id)}>Reopen</button></li>)}
          </ul>
        </section>
      )}

      {data.sessions.length > 0 && (
        <section className="panel">
          <h2>Past sessions</h2>
          <ul className="plain lines">
            {data.sessions.slice(0, 10).map((s) => (
              <li key={s.id}><span className="pre"><b>{date(s.startedAt)}</b> {s.objectiveTitle}{s.accomplished && `\nDone: ${s.accomplished}`}{s.obstacle && `\nIn the way: ${s.obstacle}`}{s.resumeAt && `\nNext: ${s.resumeAt}`}</span></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
