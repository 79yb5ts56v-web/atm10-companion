import manifest from './manifest.json';
import { buildPack, type PackFiles } from './build';
import type { Pack } from './types';

export const PACK_SOURCE = manifest;
const BASE = `https://raw.githubusercontent.com/${manifest.repo}/${manifest.commit}/${manifest.root}/`;

/** Downloads the quest book from All the Mods' own repository to this device. */
export async function downloadPack(onProgress: (done: number, total: number) => void): Promise<Pack> {
  const files: PackFiles = {};
  const queue = [...manifest.files];
  let done = 0;
  const worker = async () => {
    for (let path = queue.shift(); path; path = queue.shift()) {
      const url = BASE + path.split('/').map(encodeURIComponent).join('/');
      let res: Response | undefined;
      for (let attempt = 0; attempt < 3 && !res?.ok; attempt++) {
        res = await fetch(url).catch(() => undefined);
        if (!res?.ok) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
      if (!res?.ok) { queue.length = 0; throw new Error('The download stopped partway. Check your internet connection and try again.'); }
      files[path] = await res.text();
      onProgress(++done, manifest.files.length);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return buildPack(files, manifest.version, manifest.commit);
}
