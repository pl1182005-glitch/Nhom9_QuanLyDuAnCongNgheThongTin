const fs = require('node:fs');
const path = require('node:path');

const folder = process.argv[2];
const read = (relative) => JSON.parse(fs.readFileSync(path.join(folder, relative), 'utf8'));

try {
  const manifest = read('package.json');
  const lock = read('package-lock.json');
  const root = lock.packages?.[''];
  if (!root) throw new Error('A package-lock with package metadata is required.');

  for (const group of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    const current = manifest[group] ?? {};
    const locked = root[group] ?? {};
    if (
      Object.keys(current).length !== Object.keys(locked).length ||
      Object.keys(current).some((name) => current[name] !== locked[name])
    ) {
      throw new Error('The manifest and lockfile disagree about ' + group + '.');
    }
  }

  // npm's hidden lock lists the packages actually installed for this platform.
  const installedLock = 'node_modules/.package-lock.json';
  const requiredBins = [installedLock, 'node_modules/.bin/tsc.cmd'];
  if (manifest.dependencies?.next || manifest.devDependencies?.next) {
    requiredBins.push('node_modules/.bin/next.cmd');
  }
  if (!requiredBins.every((item) => fs.existsSync(path.join(folder, item)))) {
    process.exit(2);
  }

  const installed = read(installedLock).packages ?? {};
  const topLevel = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
  const matches = topLevel.every((name) => {
    const key = 'node_modules/' + name;
    return (
      installed[key]?.version === lock.packages[key]?.version &&
      fs.existsSync(path.join(folder, key, 'package.json')) &&
      read(key + '/package.json').version === lock.packages[key]?.version
    );
  });
  const allInstalledMatch = Object.entries(installed).every(
    ([key, entry]) =>
      entry.version === lock.packages[key]?.version &&
      entry.integrity === lock.packages[key]?.integrity &&
      fs.existsSync(path.join(folder, key, 'package.json')),
  );
  process.exit(matches && allInstalledMatch ? 0 : 2);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
