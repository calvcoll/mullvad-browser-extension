import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { bgCyan, black } from 'kolorist';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const port = parseInt(process.env.PORT || '') || 3303;
export const r = (...args: string[]) => resolve(__dirname, '..', ...args);
export const isDev = process.env.NODE_ENV !== 'production';

export type BrowserTarget = 'firefox' | 'chrome';
export const target: BrowserTarget = process.env.TARGET === 'chrome' ? 'chrome' : 'firefox';
// Firefox keeps the historical `extension/` folder name so existing scripts/tooling
// (web-ext, .gitignore) don't need to be aware of the target.
export const extensionDir = target === 'chrome' ? 'extension-chrome' : 'extension';
export const re = (...args: string[]) => r(extensionDir, ...args);

export function log(name: string, message: string) {
  console.log(black(bgCyan(` ${name} `)), message);
}
