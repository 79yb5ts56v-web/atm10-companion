import type { Objective, Profile, Session } from '../db';
import { questState, type PackIndex } from '../pack/graph';
import type { PackSearch } from '../pack/search';
import { expand, terms } from '../pack/search';
import type { Quest } from '../pack/types';

export interface PlayerContext { profile: Profile; objectives: Objective[]; lastSession?: Session; done: ReadonlySet<string> }

export const INSTRUCTIONS = `You are a friendly Minecraft companion for a player of All the Mods 10, version 8.7. The player has ADHD: give one clear recommendation, small steps, no guilt, and no long lists of alternatives.
Label claims about the modpack as **Verified** (stated in the pack facts below), **Assumption**, or **Needs checking**. Never invent recipes, items, mod features or quest requirements. If the facts below don't cover something, say so and say how to check it in game (JEI or the quest book).
End with a plan in exactly this form, so the app can read it:
\`\`\`atm-plan
{"objective": "short goal", "tasks": ["step 1", "step 2", "step 3"], "minutes": 60, "side": ["optional idea for later"]}
\`\`\``;

/** Picks the quests worth showing the AI for this question. */
export function relevantQuests(ix: PackIndex, search: PackSearch, question: string, primary?: Objective, limit = 8): Quest[] {
  const fromQuestion = search.quests(expand(terms(question)).join(' '), limit);
  // The current objective only fills in when the question itself finds little, so it doesn't add noise.
  const fromObjective = primary && fromQuestion.length < 4
    ? search.quests(expand(terms([primary.title, ...primary.tasks.filter((t) => !t.done).map((t) => t.title)].join(' '))).join(' '), 5)
    : [];
  return [...new Set([...fromQuestion, ...fromObjective])].slice(0, limit + 2);
}

export function playerSummary({ profile: p, objectives, lastSession }: PlayerContext): string {
  const primary = objectives.find((o) => o.status === 'primary');
  const line = (label: string, values: string[]) => (values.length ? `${label}: ${values.join('; ')}` : '');
  return [
    `Stage: ${p.stage}. ${p.summary}`,
    line('Resources', p.resources.map((r) => `${r.name} ${({ none: 'none', short: 'limited', ok: 'comfortable', plenty: 'plenty' })[r.level]}`)),
    line('Equipment', p.equipment),
    line('Infrastructure', p.infrastructure),
    line('Mods explored', p.modsExplored),
    line('Obstacles', p.obstacles),
    line('Priorities', p.priorities),
    primary ? `Current objective: ${primary.title} (${primary.tasks.map((t) => `${t.done ? '[done] ' : ''}${t.title}`).join(', ') || 'no steps yet'})` : 'No current objective.',
    lastSession?.resumeAt ? `Last session note: ${lastSession.resumeAt}` : '',
  ].filter(Boolean).join('\n');
}

export function packFacts(ix: PackIndex, quests: Quest[], done: ReadonlySet<string>): string {
  if (!quests.length) return 'No matching quests were found.';
  return quests.map((q) => {
    const after = q.deps.map((d) => ix.quest.get(d)?.title).filter(Boolean).slice(0, 4);
    return [
      `- "${q.title}" (chapter ${ix.chapter.get(q.chapterId)!.title}; ${questState(ix, q, done)})`,
      q.desc ? `  Text: ${q.desc.replace(/\s+/g, ' ').slice(0, 320)}` : '',
      `  Asks for: ${q.tasks.map((t) => `${t.label}${t.itemId ? ` [${t.itemId}]` : ''}`).slice(0, 5).join('; ')}`,
      after.length ? `  Comes after: ${after.join('; ')}` : '',
    ].filter(Boolean).join('\n');
  }).join('\n');
}

export function buildPrompt(question: string, player: PlayerContext, pack?: { ix: PackIndex; search: PackSearch }) {
  const primary = player.objectives.find((o) => o.status === 'primary');
  const quests = pack ? relevantQuests(pack.ix, pack.search, question, primary) : [];
  const facts = pack
    ? `Pack facts from the ATM10 8.7 quest book (quest "done/ready/locked" reflects what the player has ticked off):\n${packFacts(pack.ix, quests, player.done)}`
    : 'Pack facts: the quest book has not been downloaded, so nothing about the pack can be marked Verified.';
  return { context: `My situation:\n${playerSummary(player)}\n\n${facts}`, quests };
}
