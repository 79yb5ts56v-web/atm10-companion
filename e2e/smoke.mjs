// Click-through at iPhone and desktop sizes. Needs `npm run build` and `npm run preview` running.
// ATM10_DIR=<pack clone> serves the quest files locally; otherwise they are downloaded from GitHub.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const URL_ = process.env.APP_URL ?? 'http://localhost:4173/';
const SHOTS = process.env.SHOTS ?? 'e2e/shots';
const dir = process.env.ATM10_DIR;
const manifest = JSON.parse(readFileSync(new URL('../src/pack/manifest.json', import.meta.url)));

const browser = await chromium.launch();
const errors = [];
async function open(options) {
  const context = await browser.newContext({ ...options, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  if (dir) await context.route('https://raw.githubusercontent.com/**', (route) => {
    const path = decodeURIComponent(route.request().url().split(`${manifest.commit}/`)[1]);
    route.fulfill({ body: readFileSync(`${dir}/${path}`, 'utf8'), headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  await page.goto(URL_);
  return { context, page };
}
const noSideScroll = async (page, where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `sideways scroll on ${where}`);
const shot = async (page, name) => { await noSideScroll(page, name); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
const step = (s) => console.log('ok -', s);
const { defaultBrowserType, ...iphone } = devices['iPhone 13'];

const { context, page } = await open(iphone);
const nav = (name) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
await page.getByRole('heading', { name: 'Establish reliable Nether access' }).waitFor();
await page.getByRole('checkbox', { name: 'Prepare exploration supplies' }).click();
await page.getByLabel('Add a small step').fill('Pack fire resistance potions');
await page.keyboard.press('Enter');
await page.getByLabel('Something to try later').fill('Try a cow farm');
await page.keyboard.press('Enter');
await page.getByRole('button', { name: '2 hours' }).click();
await page.getByText('Session running').waitFor();
await page.reload();
assert.equal(await page.getByRole('checkbox', { name: 'Prepare exploration supplies' }).getAttribute('aria-checked'), 'true');
await page.getByText('Pack fire resistance potions').waitFor();
await page.getByText('Try a cow farm').waitFor();
await page.getByText('Session running').waitFor();
step('tasks, ideas and the running session survive a reload');
await shot(page, '1-home');
await page.getByRole('button', { name: 'End session' }).click();
await page.getByLabel('Where should you start next time?').fill('Follow the lava sea east for the fortress');
await page.getByRole('button', { name: 'Save and end session' }).click();
await page.getByText('Pick up where you left off').waitFor();
step('session end shows a resume note');

await nav('Quests');
await page.getByRole('button', { name: 'Download quest book' }).click();
await page.getByRole('heading', { name: 'Main Questline' }).waitFor({ timeout: 60000 });
step('quest book downloads and lists chapters');
await shot(page, '2-quests');
await page.getByLabel('Search quests').fill('iron pick');
await page.getByRole('link', { name: /An Iron Pick/ }).first().click();
await page.getByRole('heading', { name: 'An Iron Pick' }).waitFor();
await page.getByRole('button', { name: 'Mark done with everything before it' }).click();
await page.getByText(/Marked \d+ quests done/).waitFor();
await shot(page, '3-quest');
await page.getByRole('button', { name: 'Undo' }).click();
await page.getByText('Locked until earlier quests are done').waitFor();
await page.getByRole('button', { name: 'Save for later' }).click();
await page.getByRole('button', { name: /Saved for later/ }).waitFor();
step('mark with prerequisites, undo, save for later');

await nav('Items & Mods');
await page.getByLabel('Search items and mods').fill('farmers delight');
await page.getByRole('link', { name: /Farmer's Delight.*Mod/ }).click();
await page.getByRole('heading', { name: "Farmer's Delight" }).waitFor();
await noSideScroll(page, 'mod page');
await nav('Items & Mods');
await page.getByLabel('Search items and mods').fill('blaze rod');
await page.getByRole('link', { name: /^Blaze Rod Minecraft/ }).click();
await page.getByRole('heading', { name: 'Quests that ask for it' }).waitFor();
await shot(page, '4-item');
step('item and mod pages link to quests');

await nav('AI');
await page.getByLabel('Your question').fill('I’m constantly running out of food.');
await page.getByText(/Sending your profile and these quests/).waitFor();
await page.getByRole('button', { name: 'Copy to Claude' }).click();
await page.getByText(/^Copied/).waitFor();
const prompt = await page.evaluate(() => navigator.clipboard.readText());
assert.match(prompt, /Food limited/);
assert.match(prompt, /Pack facts from the ATM10 8\.7/);
console.log(`     prompt is ${prompt.length} characters`);
await page.getByLabel('Reply from Claude').fill('Start a small crop plot.\n{"objective":"Set up a wheat plot","tasks":["Till soil by water","Plant seeds"],"minutes":45,"side":["Look at cooking pots"]}');
await page.getByRole('button', { name: 'Save reply' }).click();
await page.getByRole('heading', { name: 'Set up a wheat plot' }).waitFor();
await shot(page, '5-ai');
await page.getByRole('button', { name: 'Make this my objective' }).click();
await nav('Home');
await page.getByRole('heading', { name: 'Set up a wheat plot' }).waitFor();
await page.getByText('Establish reliable Nether access').waitFor();
step('a pasted reply becomes the objective and the old one is paused');

await nav('Progress');
await page.getByLabel('Iron level').selectOption('plenty');
await shot(page, '6-progress');
await page.getByRole('link', { name: 'ATM10 Companion' }).count();
await page.goto(`${URL_}#/settings`);
const [download] = await Promise.all([page.waitForEvent('download').catch(() => null), page.getByRole('button', { name: 'Save backup file' }).click()]);
if (download) {
  const file = await download.path();
  await page.goto(URL_);
  await page.getByRole('button', { name: 'Finish objective' }).click();
  await page.goto(`${URL_}#/settings`);
  await page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(file) });
  await page.getByText('Backup restored.').waitFor();
  await page.goto(URL_);
  await page.getByRole('heading', { name: 'Set up a wheat plot' }).waitFor();
  step('backup saves and restores');
} else console.log('     (backup uses the share sheet on iPhone; checked on desktop below)');

await page.evaluate(() => navigator.serviceWorker.ready);
await page.reload();
await context.setOffline(true);
await page.reload();
await page.getByRole('heading', { name: 'Set up a wheat plot' }).waitFor();
await page.goto(`${URL_}#/quests`);
await page.getByLabel('Search quests').fill('');
await page.getByRole('heading', { name: 'Main Questline' }).waitFor();
step('works offline after the first visit');
await context.close();

const desktop = await open({ viewport: { width: 1280, height: 800 } });
await desktop.page.getByRole('heading', { name: 'Establish reliable Nether access' }).waitFor();
await shot(desktop.page, '7-desktop');
await desktop.page.goto(`${URL_}#/settings`);
const [file] = await Promise.all([desktop.page.waitForEvent('download'), desktop.page.getByRole('button', { name: 'Save backup file' }).click()]);
await desktop.page.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(await file.path()) });
await desktop.page.getByText('Backup restored.').waitFor();
step('desktop layout, backup export and restore');

await browser.close();
assert.deepEqual(errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)), []);
step('no console errors');
