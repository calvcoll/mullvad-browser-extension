// Chrome (MV3) requires the background to be a single service worker script rather than
// the HTML page Firefox (MV2) uses, so it can't go through Vite's multi-page HTML build
// (see vite.config.mts). This bundles the same src/background/main.ts entry with esbuild.
//
// Shells out to the esbuild CLI rather than using esbuild's Node API: esbuild's JS API
// resolves its native binary through a dynamic require at call time, which breaks when this
// script is run under Bun's own module loader (`bun run build:chrome`) instead of Node's -
// the CLI binary sidesteps that entirely by running in its own process.
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { r, re, isDev, log } from './utils';

const esbuildBin = createRequire(import.meta.url).resolve('esbuild/bin/esbuild');

function buildServiceWorker() {
  const args = [
    r('src/background/main.ts'),
    '--bundle',
    `--outfile=${re('dist/background.js')}`,
    '--format=esm',
    '--platform=browser',
    '--target=chrome91',
    '--define:__DEV__=' + JSON.stringify(isDev),
    // Guards a Vite-only dev-server import (see src/background/main.ts) that this bundle
    // never actually reaches at runtime.
    '--external:/@vite/client',
  ];
  if (!isDev) args.push('--minify');
  if (isDev) args.push('--sourcemap=inline');

  execFileSync(esbuildBin, args, { stdio: 'inherit' });
  log('PRE', 'build background.js (chrome service worker)');
}

buildServiceWorker();
