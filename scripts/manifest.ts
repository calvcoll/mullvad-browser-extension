import { fileURLToPath } from 'url';
import fs from 'fs-extra';
import { getManifest } from '../src/manifest.ts';
import { re, log } from './utils.ts';

export async function writeManifest() {
  await fs.writeJSON(re('manifest.json'), await getManifest(), { spaces: 2 });
  log('PRE', 'write manifest.json');
}

// Only run when this file is the entry point (`node scripts/manifest.ts`), not when
// scripts/prepare.ts imports writeManifest() directly.
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  writeManifest();
}
