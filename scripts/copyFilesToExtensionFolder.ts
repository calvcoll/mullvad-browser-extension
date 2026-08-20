// copy README.md and LICENSE.md, so they will be added to package
import { copy, pathExists } from 'fs-extra';
import { extensionDir, target, r } from './utils.ts';

const filesToCopy = ['README.md', 'LICENSE.md'];

const copyFiles = async () => {
  filesToCopy.forEach((file) => copy(file, `${extensionDir}/${file}`));

  if (target === 'chrome') {
    // `extension/assets` is the checked-in, target-independent asset source (icons, fonts,
    // logo); the Firefox output folder doubles as that source, but the Chrome output folder
    // is fully build-generated, so its copy of `assets` has to be populated explicitly.
    if (await pathExists(r('extension/assets'))) {
      await copy(r('extension/assets'), `${extensionDir}/assets`);
    }
  }
};

copyFiles();
