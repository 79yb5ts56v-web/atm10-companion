import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS } from '../src/db';
import * as a from '../src/logic/actions';
import { makeBackup, parseBackup, restoreBackup } from '../src/logic/backup';
import { findPlan, stripPlan } from '../src/ai/reply';
import { buildPrompt } from '../src/ai/context';
import { providerFor } from '../src/ai/providers';

beforeEach(async () => { await db.delete(); await db.open(); });
const primaries = async () => db.objectives.where('status').equals('primary').toArray();

describe('objectives', () => {
  it('starts from the spec profile with one primary objective', async () => {
    expect((await primaries()).map((o) => o.title)).toEqual(['Establish reliable Nether access']);
    expect((await db.profile.get('me'))!.stage).toBe('Early game');
  });
  it('pauses the old primary instead of losing it', async () => {
    const [old] = await primaries();
    await a.addObjective('Automate bread', ['Plant wheat'], { primary: true });
    expect((await primaries()).map((o) => o.title)).toEqual(['Automate bread']);
    expect((await db.objectives.get(old.id))!.status).toBe('paused');
  });
  it('keeps every task when two are added at once', async () => {
    const [p] = await primaries();
    await Promise.all([a.addTask(p.id, 'One'), a.addTask(p.id, 'Two')]);
    expect((await db.objectives.get(p.id))!.tasks).toHaveLength(5);
  });
});

describe('sessions', () => {
  it('allows one open session and remembers the obstacle', async () => {
    await a.startSession(150);
    await a.startSession(60);
    const all = await db.sessions.toArray();
    expect(all).toHaveLength(1);
    await a.endSession(all[0], { accomplished: 'Found fortress', obstacle: 'Blazes hit hard', resumeAt: 'Spawner by the bridge' });
    expect((await db.profile.get('me'))!.obstacles).toContain('Blazes hit hard');
    expect((await db.sessions.get(all[0].id))!.resumeAt).toBe('Spawner by the bridge');
  });
});

describe('backup', () => {
  it('round-trips and leaves API keys out', async () => {
    await db.settings.put({ ...DEFAULT_SETTINGS, geminiKey: 'SECRET' });
    await a.addObjective('Keep me');
    const text = JSON.stringify(await makeBackup());
    expect(text).not.toContain('SECRET');
    await db.objectives.clear();
    await restoreBackup(parseBackup(text));
    expect((await db.objectives.toArray()).map((o) => o.title)).toContain('Keep me');
  });
  it('refuses other files without touching data', () => {
    expect(() => parseBackup('nope')).toThrow(/isn’t a backup/);
    expect(() => parseBackup('{"app":"x"}')).toThrow(/ATM10 Companion/);
  });
});

describe('AI', () => {
  const plan = '{"objective":"Get bread","tasks":["Plant wheat"],"minutes":30,"side":[]}';
  it('reads a plan with or without its fence', () => {
    expect(findPlan(`Sure!\n\`\`\`atm-plan\n${plan}\n\`\`\``)?.objective).toBe('Get bread');
    expect(findPlan(`Sure!\n${plan}\nGood luck`)?.tasks).toEqual(['Plant wheat']);
    expect(findPlan('no plan here {oops}')).toBeNull();
    expect(stripPlan(`Hi\n\`\`\`atm-plan\n${plan}\n\`\`\``)).toBe('Hi');
  });
  it('includes the player situation and is honest without the quest book', async () => {
    const { context } = buildPrompt('I need food', { profile: (await db.profile.get('me'))!, objectives: await db.objectives.toArray(), done: new Set() });
    expect(context).toContain('Iron limited');
    expect(context).toContain('Find a Nether fortress');
    expect(context).toContain('has not been downloaded');
  });
  it('sends the Gemini request in the documented shape and explains limits', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })));
    vi.stubGlobal('fetch', fetchMock);
    const p = providerFor({ ...DEFAULT_SETTINGS, provider: 'gemini', geminiKey: 'k' })!;
    expect(await p.reply('sys', [{ role: 'user', text: 'hi' }])).toBe('ok');
    expect(fetchMock.mock.calls[0][0]).toContain('gemini-3.8-flash:generateContent');
    fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(p.reply('s', [])).rejects.toThrow(/usage limit/);
    vi.unstubAllGlobals();
  });
});
