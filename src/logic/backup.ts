import { db } from '../db';

/** Player data only. API keys and downloaded pack files are deliberately left out. */
const TABLES = ['profile', 'objectives', 'ideas', 'sessions', 'milestones', 'marks', 'chat'] as const;
export interface Backup { app: 'atm10-companion'; version: 1; exportedAt: string; data: Record<(typeof TABLES)[number], { id: string }[]> }

export async function makeBackup(): Promise<Backup> {
  const data = {} as Backup['data'];
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  return { app: 'atm10-companion', version: 1, exportedAt: new Date().toISOString(), data };
}

export function parseBackup(text: string): Backup {
  let b: Backup;
  try { b = JSON.parse(text); } catch { throw new Error('That file isn’t a backup: it could not be read as JSON.'); }
  if (b?.app !== 'atm10-companion' || b.version !== 1) throw new Error('That file isn’t an ATM10 Companion backup.');
  for (const t of TABLES)
    if (!Array.isArray(b.data?.[t]) || b.data[t].some((r) => typeof r?.id !== 'string')) throw new Error(`The backup is damaged (${t}).`);
  if (b.data.profile.length !== 1) throw new Error('The backup is damaged (profile).');
  return b;
}

export async function restoreBackup(b: Backup) {
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(b.data[t]);
    }
  });
}
