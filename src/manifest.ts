import fs from 'fs-extra';
import type { Manifest } from 'webextension-polyfill';
import type PkgType from '../package.json';
import { isDev, port, r, target } from '../scripts/utils.ts';

// Chrome MV3 rejects SVG icons, so a rasterized PNG set is used for that target.
// See scripts/generateIcons.ts (extension/assets/icons/mullvad-logo-*.png).
const chromeIcons = {
  '16': './assets/icons/mullvad-logo-16.png',
  '32': './assets/icons/mullvad-logo-32.png',
  '48': './assets/icons/mullvad-logo-48.png',
  '128': './assets/icons/mullvad-logo-128.png',
};

export async function getManifest() {
  const pkg = (await fs.readJSON(r('package.json'))) as typeof PkgType;

  // update this file to update this manifest.json
  // can also be conditional based on your need
  const manifest: Manifest.WebExtensionManifest = {
    manifest_version: target === 'chrome' ? 3 : 2,
    name: pkg.displayName || pkg.name,
    version: pkg.version,
    description: pkg.description,
    options_ui: {
      page: './dist/options/index.html',
      open_in_tab: true,
    },
    icons:
      target === 'chrome'
        ? chromeIcons
        : {
            '16': './assets/mullvad-logo.svg',
            '48': './assets/mullvad-logo.svg',
            '96': './assets/mullvad-logo.svg',
          },
    permissions: ['management', 'privacy', 'search', 'storage'],
    optional_permissions: ['proxy', 'tabs'],
    incognito: 'spanning',
  };

  if (target === 'chrome') {
    // MV3: origin permissions are declared separately from API permissions.
    manifest.host_permissions = ['*://*.mullvad.net/*'];
    manifest.optional_host_permissions = ['<all_urls>'];
    manifest.action = {
      default_icon: chromeIcons,
      default_popup: './dist/popup/index.html',
    };
    // Built as a standalone ES module bundle by the build:sw/dev:sw npm scripts (esbuild CLI).
    manifest.background = {
      service_worker: './dist/background.js',
      type: 'module',
    };
  } else {
    manifest.permissions!.push('*://*.mullvad.net/*');
    manifest.optional_permissions!.push('<all_urls>');
    manifest.browser_action = {
      default_icon: './assets/mullvad-logo.svg',
      default_popup: './dist/popup/index.html',
      default_area: 'navbar',
    };
    manifest.background = {
      page: './dist/background/index.html',
      persistent: true,
    };
    manifest.browser_specific_settings = {
      gecko: {
        strict_min_version: '91.1.0',
        update_url: 'https://cdn.mullvad.net/browser-extension/updates.json',
        id: '{d19a89b9-76c1-4a61-bcd4-49e8de916403}',
      },
    };
  }

  if (isDev) {
    if (target === 'chrome') {
      // MV3 forbids remote code execution in extension_pages CSP, so the popup/options
      // pages can't load the Vite dev server over HTTP the way the Firefox build does.
      // `npm run dev:chrome` therefore rebuilds on change instead of using Vite HMR.
      manifest.content_security_policy = {
        extension_pages: `script-src 'self'; object-src 'self';`,
      };
    } else {
      // this is required on dev for Vite script to load
      // eslint-disable-next-line no-useless-escape
      manifest.content_security_policy = `script-src \'self\' http://localhost:${port}; object-src \'self\'`;
    }
  }

  return manifest;
}
