// Lists the quest files of a pinned ATM10 commit. Stores file names only, never quest content.
// Usage: node scripts/make-manifest.mjs <path to ATM-10 clone> <commit> <version>
import { readdirSync, writeFileSync } from 'node:fs';
const [, , repo, commit, version] = process.argv;
const root = 'config/ftbquests/quests';
const list = (d) => readdirSync(`${repo}/${root}/${d}`).filter((f) => f.endsWith('.snbt')).sort().map((f) => `${d}/${f}`);
const files = [
  'chapter_groups.snbt', ...list('chapters'), ...list('reward_tables'),
  ...list('lang/en_us/chapters'),
  'lang/en_us/chapter.snbt', 'lang/en_us/chapter_group.snbt', 'lang/en_us/file.snbt', 'lang/en_us/reward_table.snbt',
];
writeFileSync('src/pack/manifest.json', JSON.stringify({ version, commit, root, repo: 'AllTheMods/ATM-10', files }, null, 1) + '\n');
console.log(files.length, 'files');
