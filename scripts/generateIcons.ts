// Chrome's manifest icon fields (`icons`, `action.default_icon`) reject SVG, so a rasterized
// PNG set is generated from the source logo for the Chrome build. Firefox keeps using the SVG
// directly (see src/manifest.ts). Run with `npm run icons` after changing the source SVG.
import sharp from 'sharp';
import { r, log } from './utils.ts';

const svgPath = r('extension/assets/mullvad-logo.svg');
const outDir = r('extension/assets/icons');
const sizes = [16, 32, 48, 128];

async function generateIcons() {
  for (const size of sizes) {
    await sharp(svgPath, { density: 384 })
      .resize(size, size)
      .png()
      .toFile(`${outDir}/mullvad-logo-${size}.png`);
    log('PRE', `generated mullvad-logo-${size}.png`);
  }
}

generateIcons();
