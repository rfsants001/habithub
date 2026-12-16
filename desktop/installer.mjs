// Run after packaging the x64 build. Requires NSIS 3 on PATH.
import { readdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const root = 'dist/HabitHub-win32-x64';
const lines = [];
function inventory(relative = '') {
  for (const entry of readdirSync(join(root, relative), { withFileTypes: true })) {
    const path = relative + entry.name;
    if (/["$\r\n]/.test(path)) throw Error('Invalid package path');
    if (entry.isDirectory()) inventory(path + '/');
    else if (!entry.isFile()) throw Error('Unexpected package entry');
    const op = entry.isDirectory() ? 'RMDir' : 'Delete';
    lines.push(op + ' "$INSTDIR\\' + path.replaceAll('/', '\\') + '"');
  }
}
inventory();
writeFileSync('dist/remove-files.nsh', lines.join('\n'));
execFileSync('makensis', ['windows.nsi'], { stdio: 'inherit' });
