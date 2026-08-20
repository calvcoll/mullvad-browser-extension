// Chrome (MV3) requires the background to be a single service worker script rather than
// the HTML page Firefox (MV2) uses, so it can't go through Vite's multi-page HTML build
// (see vite.config.mts). This bundles the same src/background/main.ts entry with esbuild.
import { build } from 'esbuild';
import { r, re, isDev, log } from './utils';

async function buildServiceWorker() {
  await build({
    entryPoints: [r('src/background/main.ts')],
    outfile: re('dist/background.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome91',
    minify: !isDev,
    sourcemap: isDev ? 'inline' : false,
    define: { __DEV__: JSON.stringify(isDev) },
    alias: { '@': r('src') },
    // Guards a Vite-only dev-server import (see src/background/main.ts) that this
    // esbuild bundle never actually reaches at runtime.
    external: ['/@vite/client'],
  });
  log('PRE', 'build background.js (chrome service worker)');
}

buildServiceWorker();
