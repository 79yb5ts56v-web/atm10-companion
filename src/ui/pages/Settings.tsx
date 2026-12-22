import { useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, type Settings as S } from '../../db';
import { makeBackup, parseBackup, restoreBackup } from '../../logic/backup';
import { useTitle } from '../hooks';
import { PackCard } from './Quests';

async function exportBackup() {
  const name = `atm10-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(await makeBackup(), null, 1)], name, { type: 'application/json' });
  // The share sheet is the dependable way to save a file from an installed iPhone app.
  if (/iP(hone|ad|od)/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function Settings() {
  useTitle('Settings');
  const stored = useLiveQuery(async () => (await db.settings.get('settings')) ?? DEFAULT_SETTINGS);
  const [message, setMessage] = useState('');
  if (!stored) return null;
  const save = (patch: Partial<S>) => db.settings.put({ ...stored, ...patch });

  const restore = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      if (!confirm(`Replace everything on this device with the backup from ${new Date(backup.exportedAt).toLocaleString()}?`)) return;
      await restoreBackup(backup);
      setMessage('Backup restored.');
    } catch (err) { setMessage((err as Error).message); }
  };

  return (
    <>
      <h1>Settings</h1>
      <PackCard />

      <section className="panel stack">
        <h2>Backup</h2>
        <p>Your progress lives only on this device. Save a backup now and then, or to move to another device.</p>
        <div className="row">
          <button className="primary" onClick={() => exportBackup().catch(() => {})}>Save backup file</button>
          <label className="button">Restore from file<input type="file" accept=".json,application/json" onChange={restore} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} /></label>
        </div>
        {message && <p role="status">{message}</p>}
      </section>

      <section className="panel stack">
        <h2>AI chat inside the app</h2>
        <p>Optional. “Copy to Claude” on the AI tab works without any of this.</p>
        <label>Service
          <select value={stored.provider} onChange={(e) => save({ provider: e.target.value as S['provider'] })}>
            <option value="none">Off, I’ll use Copy to Claude</option>
            <option value="gemini">Google Gemini (has a free tier)</option>
            <option value="claude">Claude API (paid)</option>
          </select>
        </label>
        {stored.provider === 'gemini' && (
          <>
            <label>Gemini API key<input type="password" autoComplete="off" value={stored.geminiKey} onChange={(e) => save({ geminiKey: e.target.value.trim() })} /></label>
            <label>Model<input value={stored.geminiModel} onChange={(e) => save({ geminiModel: e.target.value.trim() })} /></label>
            <p className="small muted">Create a free key in Google AI Studio. Google can use what you send on the free tier to improve its products. Don’t turn on billing if you want it to stay free.</p>
          </>
        )}
        {stored.provider === 'claude' && (
          <>
            <label>Claude API key<input type="password" autoComplete="off" value={stored.claudeKey} onChange={(e) => save({ claudeKey: e.target.value.trim() })} /></label>
            <label>Model<input value={stored.claudeModel} onChange={(e) => save({ claudeModel: e.target.value.trim() })} /></label>
            <p className="small muted">Paid with prepaid credit, which expires after a year and isn’t refundable. Set a low spending limit.</p>
          </>
        )}
        {stored.provider !== 'none' && <p className="small muted">The key stays on this device and isn’t included in backups.</p>}
      </section>
    </>
  );
}
