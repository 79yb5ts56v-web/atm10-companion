import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, uid, type Objective, type Session } from '../../db';
import * as act from '../../logic/actions';
import { AddLine, useTitle } from '../hooks';

const hours = (m: number) => (m < 60 ? `${m} min` : `${Math.round((m / 60) * 10) / 10} h`);
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function Home() {
  useTitle('Home');
  const data = useLiveQuery(async () => ({
    objectives: await db.objectives.orderBy('id').toArray(),
    sessions: await db.sessions.orderBy('startedAt').toArray(),
    milestones: await db.milestones.orderBy('order').toArray(),
    profile: await db.profile.get('me'),
    ideas: await db.ideas.orderBy('createdAt').reverse().toArray(),
  }));
  if (!data) return null;
  const primary = data.objectives.find((o) => o.status === 'primary');
  const byAge = (a: Objective, b: Objective) => a.createdAt - b.createdAt;
  const side = data.objectives.filter((o) => o.status === 'side').sort(byAge);
  const paused = data.objectives.filter((o) => o.status === 'paused').sort(byAge);
  const open = data.sessions.find((s) => !s.endedAt);
  const last = [...data.sessions].reverse().find((s) => s.endedAt);
  const reached = data.milestones.filter((m) => m.done);

  return (
    <>
      <header className="head">
        <div>
          <h1>Tonight</h1>
          <Link to="/progress" className="muted small">
            {data.profile?.stage}{reached.length ? `, last milestone: ${reached[reached.length - 1].title}` : ''}
          </Link>
        </div>
        <Link to="/settings" className="button phone-only">Settings</Link>
      </header>

      {!open && last?.resumeAt && (
        <section className="panel">
          <h3>Pick up where you left off</h3>
          <p className="pre">{last.resumeAt}</p>
        </section>
      )}

      {primary ? <Now objective={primary} /> : (
        <section className="now stack">
          <h2>Pick one thing</h2>
          <p className="muted">Choose a paused or side quest below, or write a new one.</p>
          <AddLine label="What do you want to get done?" button="Focus on this" onAdd={(t) => act.addObjective(t, [], { primary: true })} />
        </section>
      )}

      <SessionPanel open={open} />

      {side.length > 0 && <Shelf title="Side quests, for later" items={side} />}
      {paused.length > 0 && <Shelf title="Paused" items={paused} />}

      <section className="panel stack">
        <h2>Catch an idea</h2>
        <AddLine label="Something to try later" button="Save" onAdd={(text) => db.ideas.add({ id: uid(), text, createdAt: Date.now(), updatedAt: Date.now() })} />
        <ul className="plain lines">
          {data.ideas.slice(0, 3).map((i) => (
            <li key={i.id}>
              <span className="pre">{i.text}</span>
              <span className="row">
                <button className="quiet" onClick={async () => { await act.addObjective(i.text); await db.ideas.delete(i.id); }}>Make side quest</button>
                <button className="quiet" onClick={() => db.ideas.delete(i.id)}>Delete</button>
              </span>
            </li>
          ))}
        </ul>
        {data.ideas.length > 3 && <Link to="/progress" className="small">See all {data.ideas.length} ideas</Link>}
      </section>
    </>
  );
}

function Now({ objective: o }: { objective: Objective }) {
  const next = o.tasks.find((t) => !t.done);
  return (
    <section className="now" aria-label="Primary objective">
      <span className="muted small">Your one objective{o.minutes ? `, roughly ${hours(o.minutes)}` : ''}</span>
      <h2>{o.title}</h2>
      {o.questId && <p className="small"><Link to={`/quests/${o.questId}`}>Open its quest</Link></p>}
      <ol className="chain">
        {o.tasks.map((t) => (
          <li key={t.id} className={t.done ? 'done' : t === next ? 'next' : ''}>
            <button className="node" role="checkbox" aria-checked={t.done} aria-label={t.title} onClick={() => act.toggleTask(o.id, t.id)} />
            <span className="title">{t.title}</span>
            <button className="quiet" aria-label={`Remove step: ${t.title}`} onClick={() => act.removeTask(o.id, t.id)}>Remove</button>
          </li>
        ))}
      </ol>
      <div className="stack">
        <AddLine label="Add a small step" onAdd={(t) => act.addTask(o.id, t)} />
        <div className="row">
          <button className={o.tasks.length && !next ? 'primary' : ''} onClick={() => act.setStatus(o.id, 'done')}>Finish objective</button>
          <button className="quiet" onClick={() => act.setStatus(o.id, 'paused')}>Pause it</button>
          <Link to="/ai" className="button">Ask for help</Link>
        </div>
      </div>
    </section>
  );
}

function Shelf({ title, items }: { title: string; items: Objective[] }) {
  const [all, setAll] = useState(false);
  return (
    <section className="panel">
      <h2>{title}</h2>
      <ul className="plain lines">
        {(all ? items : items.slice(0, 3)).map((o) => (
          <li key={o.id}>
            <span>{o.title}</span>
            <span className="row">
              <button className="quiet" onClick={() => act.makePrimary(o.id)}>Focus on this</button>
              <button className="quiet" onClick={() => db.objectives.delete(o.id)} aria-label={`Delete: ${o.title}`}>Delete</button>
            </span>
          </li>
        ))}
      </ul>
      {items.length > 3 && <button className="quiet" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${items.length}`}</button>}
    </section>
  );
}

function SessionPanel({ open }: { open?: Session }) {
  const [ending, setEnding] = useState(false);
  const [notes, setNotes] = useState({ accomplished: '', obstacle: '', resumeAt: '' });
  if (!open)
    return (
      <section className="panel stack">
        <h2>Start a session</h2>
        <p className="muted small">How long have you got?</p>
        <div className="row">
          {[60, 120, 180].map((m) => <button key={m} onClick={() => act.startSession(m)}>{m / 60} {m === 60 ? 'hour' : 'hours'}</button>)}
        </div>
      </section>
    );
  const save = async (e: FormEvent) => {
    e.preventDefault();
    await act.endSession(open, notes);
    setNotes({ accomplished: '', obstacle: '', resumeAt: '' });
    setEnding(false);
  };
  const field = (key: keyof typeof notes, label: string) => (
    <label>{label}<textarea value={notes[key]} onChange={(e) => setNotes({ ...notes, [key]: e.target.value })} /></label>
  );
  return (
    <section className="panel stack">
      <h2>Session running</h2>
      <p>Started {clock(open.startedAt)}. You planned to wrap up around {clock(open.startedAt + open.plannedMinutes * 60000)}.</p>
      {ending ? (
        <form className="stack" onSubmit={save}>
          {field('accomplished', 'What got done?')}
          {field('obstacle', 'Anything in the way?')}
          {field('resumeAt', 'Where should you start next time?')}
          <div className="row">
            <button className="primary" type="submit">Save and end session</button>
            <button type="button" className="quiet" onClick={() => setEnding(false)}>Keep playing</button>
          </div>
        </form>
      ) : <div className="row"><button onClick={() => setEnding(true)}>End session</button></div>}
    </section>
  );
}
