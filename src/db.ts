import Dexie, { type EntityTable } from 'dexie';
import type { Pack } from './pack/types';

interface Stamped { id: string; updatedAt: number }
export interface Task { id: string; title: string; done: boolean }
export interface Objective extends Stamped {
  title: string;
  status: 'primary' | 'side' | 'paused' | 'done';
  tasks: Task[];
  minutes?: number;
  questId?: string;
  createdAt: number;
}
export type Level = 'none' | 'short' | 'ok' | 'plenty';
export interface Profile extends Stamped {
  stage: string;
  summary: string;
  resources: { name: string; level: Level }[];
  equipment: string[];
  infrastructure: string[];
  modsExplored: string[];
  obstacles: string[];
  priorities: string[];
}
export interface Idea extends Stamped { text: string; createdAt: number }
export interface Session extends Stamped {
  startedAt: number;
  endedAt?: number;
  plannedMinutes: number;
  objectiveTitle: string;
  accomplished: string;
  obstacle: string;
  resumeAt: string;
}
export interface Milestone extends Stamped { title: string; done: boolean; order: number }
export interface QuestMark extends Stamped { done: boolean; saved: boolean }
export interface ChatMessage extends Stamped { role: 'user' | 'assistant'; text: string }
export interface Settings { id: 'settings'; provider: 'none' | 'gemini' | 'claude'; geminiKey: string; claudeKey: string; geminiModel: string; claudeModel: string }

class CompanionDb extends Dexie {
  profile!: EntityTable<Profile, 'id'>;
  objectives!: EntityTable<Objective, 'id'>;
  ideas!: EntityTable<Idea, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  milestones!: EntityTable<Milestone, 'id'>;
  marks!: EntityTable<QuestMark, 'id'>;
  chat!: EntityTable<ChatMessage, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  /** Replaceable pack knowledge, kept apart from player data. */
  pack!: EntityTable<{ id: 'pack'; data: Pack }, 'id'>;

  constructor() {
    super('atm10-companion');
    this.version(1).stores({
      profile: 'id', objectives: 'id, status', ideas: 'id, createdAt', sessions: 'id, startedAt',
      milestones: 'id, order', marks: 'id', chat: 'id, updatedAt', settings: 'id', pack: 'id',
    });
    this.on('populate', (tx) => seed(tx));
  }
}

export const uid = (): string => crypto.randomUUID();
export const DEFAULT_SETTINGS: Settings = { id: 'settings', provider: 'none', geminiKey: '', claudeKey: '', geminiModel: 'gemini-3.8-flash', claudeModel: 'claude-haiku-5-5' };

/** The starting profile from the product spec. Every part of it can be edited in the app. */
function seed(tx: import('dexie').Transaction) {
  const now = Date.now();
  const task = (title: string): Task => ({ id: uid(), title, done: false });
  const objective = (title: string, status: Objective['status'], tasks: string[] = []): Objective =>
    ({ id: uid(), title, status, tasks: tasks.map(task), createdAt: now, updatedAt: now });
  tx.table('profile').add({
    id: 'me', updatedAt: now, stage: 'Early game',
    summary: 'Working through vanilla progression. Recently started exploring the Nether.',
    resources: [
      { name: 'Iron', level: 'short' }, { name: 'Diamonds', level: 'ok' },
      { name: 'Redstone', level: 'plenty' }, { name: 'Food', level: 'short' },
    ],
    equipment: ['Diamond equipment'],
    infrastructure: ['Modest tree farm', 'A few machines'],
    modsExplored: [], obstacles: ['Food production is a challenge'],
    priorities: ['Improve food production', 'Reliable Nether progression', 'Discover useful early-game mods', 'Use resources more efficiently'],
  } satisfies Profile);
  tx.table('objectives').bulkAdd([
    objective('Establish reliable Nether access', 'primary', ['Prepare exploration supplies', 'Find a Nether fortress', 'Collect blaze rods']),
    objective('Improve food production', 'side'),
    objective('Look into early Mekanism', 'side'),
    objective('Explore more Nether structures', 'side'),
  ]);
  ['Set up a base', 'Get diamond gear', 'Visit the Nether', 'Find a Nether fortress', 'Get blaze rods', 'Reach the End']
    .forEach((title, order) => tx.table('milestones').add({ id: uid(), title, order, done: order === 1 || order === 2, updatedAt: now }));
}

export const db = new CompanionDb();
