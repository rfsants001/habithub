import { packager } from '@electron/packager';
import { resolve } from 'node:path';
import { readFile, rm } from 'node:fs/promises';
const electronVersion = JSON.parse(await readFile('package.json', 'utf8')).devDependencies.electron;
for (const target of process.argv.slice(2).length
  ? process.argv.slice(2)
  : [process.platform + '-' + process.arch]) {
  const [platform, arch] = target.split('-');
  const paths = await packager({
    dir: resolve('stage'),
    name: 'HabitHub',
    out: resolve('dist'),
    appBundleId: 'app.habithub.pulse',
    platform,
    arch,
    electronVersion,
    asar: false,
    prune: false,
    overwrite: true,
    icon: resolve('stage/brand'),
    osxSign: platform === 'darwin' && process.platform === 'darwin' ? { identity: '-' } : undefined,
    afterCopy: [
      async ({ buildPath: path }) => {
        for (const p of ['win32', 'linux', 'linuxmusl', 'darwin'])
          for (const a of ['x64', 'arm64'])
            if (p !== platform || a !== arch)
              await rm(resolve(path, 'node_modules/better-sqlite3/prebuilds/' + p + '-' + a + '.node'), {
                force: true,
              });
      },
    ],
  });
  console.log(paths);
}
