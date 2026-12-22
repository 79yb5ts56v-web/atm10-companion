export interface Plan { objective: string; tasks: string[]; minutes?: number; side: string[] }

const strings = (v: unknown, max: number): string[] =>
  (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 140)).slice(0, max);

/** Finds the plan in a pasted reply. Works with or without the code fence, since copying often drops it. */
export function findPlan(reply: string): Plan | null {
  const text = reply.replace(/[“”]/g, '"');
  for (let start = text.lastIndexOf('{'); start >= 0; start = text.lastIndexOf('{', start - 1)) {
    for (let end = text.indexOf('}', start); end >= 0; end = text.indexOf('}', end + 1)) {
      try {
        const o = JSON.parse(text.slice(start, end + 1));
        if (typeof o?.objective === 'string' && o.objective.trim())
          return {
            objective: o.objective.trim().slice(0, 140),
            tasks: strings(o.tasks, 6),
            minutes: typeof o.minutes === 'number' && o.minutes > 0 ? Math.round(o.minutes) : undefined,
            side: strings(o.side, 3),
          };
      } catch { /* keep widening */ }
    }
    if (start === 0) break;
  }
  return null;
}

export const stripPlan = (reply: string): string => reply.replace(/```atm-plan[\s\S]*?```/g, '').trim();
