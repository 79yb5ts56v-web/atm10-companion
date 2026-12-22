import { db, uid, type Objective, type Session } from '../db';

const now = () => Date.now();

export async function addObjective(title: string, tasks: string[] = [], opts: { primary?: boolean; minutes?: number; questId?: string } = {}) {
  const obj: Objective = {
    id: uid(), title: title.trim(), status: 'side', minutes: opts.minutes, questId: opts.questId,
    tasks: tasks.map((t) => ({ id: uid(), title: t, done: false })), createdAt: now(), updatedAt: now(),
  };
  await db.objectives.add(obj);
  if (opts.primary) await makePrimary(obj.id);
  return obj.id;
}

/** There is only ever one primary objective. The previous one is paused, never lost. */
export async function makePrimary(id: string) {
  await db.transaction('rw', db.objectives, async () => {
    await db.objectives.where('status').equals('primary').modify({ status: 'paused', updatedAt: now() });
    await db.objectives.update(id, { status: 'primary', updatedAt: now() });
  });
}

export const setStatus = (id: string, status: Exclude<Objective['status'], 'primary'>) =>
  db.objectives.update(id, { status, updatedAt: now() });

export async function editTasks(id: string, change: (tasks: Objective['tasks']) => Objective['tasks']) {
  await db.transaction('rw', db.objectives, async () => {
    const o = await db.objectives.get(id);
    if (o) await db.objectives.update(id, { tasks: change(o.tasks), updatedAt: now() });
  });
}
export const addTask = (id: string, title: string) => editTasks(id, (t) => [...t, { id: uid(), title: title.trim(), done: false }]);
export const toggleTask = (id: string, taskId: string) => editTasks(id, (t) => t.map((x) => (x.id === taskId ? { ...x, done: !x.done } : x)));
export const removeTask = (id: string, taskId: string) => editTasks(id, (t) => t.filter((x) => x.id !== taskId));

export async function startSession(plannedMinutes: number) {
  await db.transaction('rw', db.sessions, db.objectives, async () => {
    if ((await db.sessions.toArray()).some((s) => !s.endedAt)) return;
    const primary = await db.objectives.where('status').equals('primary').first();
    await db.sessions.add({ id: uid(), startedAt: now(), plannedMinutes, objectiveTitle: primary?.title ?? '', accomplished: '', obstacle: '', resumeAt: '', updatedAt: now() });
  });
}

export async function endSession(session: Session, notes: Pick<Session, 'accomplished' | 'obstacle' | 'resumeAt'>) {
  await db.transaction('rw', db.sessions, db.profile, async () => {
    await db.sessions.update(session.id, { ...notes, endedAt: now(), updatedAt: now() });
    const obstacle = notes.obstacle.trim();
    const profile = await db.profile.get('me');
    if (obstacle && profile && !profile.obstacles.includes(obstacle))
      await db.profile.update('me', { obstacles: [...profile.obstacles, obstacle], updatedAt: now() });
  });
}

export async function markQuests(ids: string[], patch: { done?: boolean; saved?: boolean }) {
  await db.transaction('rw', db.marks, async () => {
    const existing = await db.marks.bulkGet(ids);
    await db.marks.bulkPut(ids.map((id, i) => ({ id, done: false, saved: false, ...existing[i], ...patch, updatedAt: now() })));
  });
}
