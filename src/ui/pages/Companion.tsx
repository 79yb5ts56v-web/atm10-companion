import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, uid } from '../../db';
import { buildPrompt, INSTRUCTIONS } from '../../ai/context';
import { providerFor } from '../../ai/providers';
import { findPlan, stripPlan, type Plan } from '../../ai/reply';
import * as act from '../../logic/actions';
import { useDone, usePack, useTitle } from '../hooks';

const EXAMPLES = ['What should I work on tonight?', 'I’m constantly running out of food.', 'I can’t find a Nether fortress.', 'I need more iron. What’s practical right now?'];

export function Companion() {
  useTitle('AI companion');
  const pack = usePack();
  const done = useDone();
  const data = useLiveQuery(async () => ({
    profile: await db.profile.get('me'),
    objectives: await db.objectives.toArray(),
    lastSession: (await db.sessions.orderBy('startedAt').reverse().toArray()).find((s) => s.endedAt),
    chat: await db.chat.orderBy('updatedAt').toArray(),
    settings: (await db.settings.get('settings')) ?? DEFAULT_SETTINGS,
  }));
  const [question, setQuestion] = useState('');
  const [pasted, setPasted] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState('');

  // Built ahead of the tap: iPhone only allows copying directly from the tap itself.
  const built = useMemo(
    () => (data?.profile && question.trim() ? buildPrompt(question, { ...data, profile: data.profile, done }, pack ?? undefined) : null),
    [data, question, done, pack],
  );
  if (!data?.profile) return null;
  const provider = providerFor(data.settings);
  const say = (role: 'user' | 'assistant', text: string) => db.chat.add({ id: uid(), role, text, updatedAt: Date.now() });

  const copy = () => {
    const prompt = `${INSTRUCTIONS}\n\n${built!.context}\n\nMy question: ${question.trim()}`;
    setManual('');
    Promise.resolve(navigator.clipboard?.writeText(prompt) ?? Promise.reject())
      .then(() => setStatus('Copied. Paste it into the Claude app, then bring the reply back here.'))
      .catch(() => { setManual(prompt); setStatus('Copying was blocked. Select the text below and copy it.'); });
  };
  const send = async () => {
    const q = question.trim();
    setBusy(true);
    setStatus(`Asking ${provider!.name}`);
    try {
      const history = data.chat.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      while (history[0]?.role === 'assistant') history.shift();
      const reply = await provider!.reply(`${INSTRUCTIONS}\n\n${built!.context}`, [...history, { role: 'user', text: q }]);
      await say('user', q);
      await say('assistant', reply);
      setQuestion('');
      setStatus('');
    } catch (e) { setStatus((e as Error).message); }
    setBusy(false);
  };
  const keepReply = async () => {
    if (question.trim()) await say('user', question.trim());
    await say('assistant', pasted.trim());
    setPasted('');
    setStatus('Reply saved below.');
  };

  return (
    <>
      <h1>Ask your companion</h1>
      <section className="panel stack">
        <textarea aria-label="Your question" placeholder="What are you stuck on?" value={question} onChange={(e) => setQuestion(e.target.value)} />
        {!question && <div className="row">{EXAMPLES.map((e) => <button key={e} className="quiet" onClick={() => setQuestion(e)}>{e}</button>)}</div>}
        <div className="row">
          {provider && <button className="primary" disabled={!built || busy} onClick={send}>Ask {provider.name}</button>}
          <button className={provider ? '' : 'primary'} disabled={!built} onClick={copy}>Copy to Claude</button>
        </div>
        {status && <p role="status">{status}</p>}
        {manual && <textarea aria-label="Prompt to copy" readOnly value={manual} onFocus={(e) => e.target.select()} />}
        {!pack && pack !== undefined && <p className="small muted">Tip: <Link to="/quests">download the quest book</Link> so answers can cite real quests.</p>}
        {built && built.quests.length > 0 && (
          <p className="small muted">Sending your profile and these quests: {built.quests.map((q, i) => <span key={q.id}>{i > 0 && ', '}<Link to={`/quests/${q.id}`}>{q.title}</Link></span>)}</p>
        )}
      </section>

      <section className="panel stack">
        <h2>Paste the reply</h2>
        <textarea aria-label="Reply from Claude" placeholder="Paste Claude’s answer here to keep it and save its plan" value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <div className="row"><button disabled={!pasted.trim()} onClick={keepReply}>Save reply</button></div>
      </section>

      {data.chat.length > 0 && (
        <section className="stack" aria-label="Conversation">
          {[...data.chat].reverse().slice(0, 12).map((m) => (
            <article key={m.id} className="panel stack">
              <span className="muted small">{m.role === 'user' ? 'You asked' : 'Answer'}</span>
              <p className="pre">{m.role === 'user' ? m.text : stripPlan(m.text).replace(/\*\*/g, '')}</p>
              {m.role === 'assistant' && findPlan(m.text) && <PlanCard plan={findPlan(m.text)!} />}
            </article>
          ))}
          <div><button className="quiet" onClick={() => confirm('Clear the whole conversation?') && db.chat.clear()}>Clear conversation</button></div>
        </section>
      )}
    </>
  );
}

function PlanCard({ plan }: { plan: Plan }) {
  const [added, setAdded] = useState('');
  return (
    <div className="now stack">
      <h3>{plan.objective}</h3>
      {plan.tasks.length > 0 && <ol>{plan.tasks.map((t, i) => <li key={i}>{t}</li>)}</ol>}
      {added ? <p role="status">{added} <Link to="/">See it on Home</Link></p> : (
        <div className="row">
          <button className="primary" onClick={async () => { await act.addObjective(plan.objective, plan.tasks, { primary: true, minutes: plan.minutes }); setAdded('This is now your objective. The old one is paused.'); }}>Make this my objective</button>
          <button onClick={async () => { await act.addObjective(plan.objective, plan.tasks, { minutes: plan.minutes }); setAdded('Added to side quests.'); }}>Keep for later</button>
        </div>
      )}
      {plan.side.map((s) => <SideIdea key={s} text={s} />)}
    </div>
  );
}
function SideIdea({ text }: { text: string }) {
  const [saved, setSaved] = useState(false);
  return <p className="small">{text} <button className="quiet" disabled={saved} onClick={async () => { await db.ideas.add({ id: uid(), text, createdAt: Date.now(), updatedAt: Date.now() }); setSaved(true); }}>{saved ? 'Saved to ideas' : 'Save idea'}</button></p>;
}
