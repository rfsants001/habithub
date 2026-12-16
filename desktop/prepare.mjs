import { build } from 'esbuild';
import { cp, rm, mkdir, writeFile, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';
import icons from 'png2icons';

const meta = JSON.parse(await readFile('package.json', 'utf8'));
delete meta.devDependencies;
delete meta.scripts;
await rm('stage', { recursive: true, force: true });
await mkdir('stage', { recursive: true });
await writeFile('stage/package.json', JSON.stringify(meta));
for (const [source, dest] of [
  ['main.cjs', 'main.cjs'],
  ['../web/dist', 'web'],
  ['../api/src/db/migrations', 'migrations'],
  ...['lib', 'prebuilds', 'LICENSE', 'package.json'].map((file) => [
    '../api/node_modules/better-sqlite3/' + file,
    'node_modules/better-sqlite3/' + file,
  ]),
  ['../LICENSE', 'LICENSE'],
  ['../web/node_modules/@fontsource-variable/inter/LICENSE', 'Inter-LICENSE'],
])
  await cp(source, 'stage/' + dest, { recursive: true });
await build({
  stdin: {
    contents:
      "export {createServer} from '../api/src/server'; export {migrateDatabase} from '../api/src/db/migrate';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['better-sqlite3'],
  banner: { js: "import {createRequire} from 'node:module';const require = createRequire(import.meta.url);" },
  outfile: 'stage/api.mjs',
});
const icon = sharp(await readFile('../web/public/brand.svg'), { density: 1600 }).resize(1024);
const png = await icon.png().toBuffer();
await writeFile('stage/brand.icns', icons.createICNS(png, icons.BICUBIC, 0));
await writeFile('stage/brand.ico', await pngToIco(await icon.resize(256).png().toBuffer()));
