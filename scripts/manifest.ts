import fs from 'fs-extra';
import { getManifest } from '../src/manifest';
import { re, log } from './utils';

export async function writeManifest() {
  await fs.writeJSON(re('manifest.json'), await getManifest(), { spaces: 2 });
  log('PRE', 'write manifest.json');
}

writeManifest();
