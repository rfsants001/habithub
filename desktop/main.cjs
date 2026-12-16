const { app, BrowserWindow, protocol, session, dialog } = require('electron');
const { join } = require('node:path');
const { readFile, writeFile } = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

const origin = 'habithub://local';
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'habithub',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
const testing = !app.isPackaged && process.env.HABITHUB_SMOKE_DIR;
if (testing) app.setPath('userData', testing);
app.setAppUserModelId('app.habithub.pulse');
let main;
function openWindow() {
  main = new BrowserWindow({
    width: 1320,
    height: 910,
    minWidth: 390,
    minHeight: 550,
    backgroundColor: '#10110f',
    autoHideMenuBar: true,
    title: 'HabitHub',
    show: false,
    webPreferences: { sandbox: true, nodeIntegration: false, contextIsolation: true, backgroundThrottling: false },
  });
  main.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  main.webContents.on('will-navigate', (event) => event.preventDefault());
  main.once('ready-to-show', () => main.show());
  main.on('closed', () => {
    main = null;
  });
  main.loadURL(origin + '/');
}

async function launch() {
  process.env.NODE_ENV = 'production';
  process.env.LOG_LEVEL = 'error';
  process.env.DB_FILE = join(app.getPath('userData'), 'habithub.db');
  const { createServer, migrateDatabase } = await import(pathToFileURL(join(__dirname, 'api.mjs')).href);
  migrateDatabase();
  const server = createServer();
  await server.ready();
  const types = {
    html: 'text/html; charset=utf-8',
    js: 'text/javascript',
    css: 'text/css',
    svg: 'image/svg+xml',
    png: 'image/png',
    woff: 'font/woff',
    woff2: 'font/woff2',
    webmanifest: 'application/manifest+json',
  };
  const permissions = (wc, p) => p === 'notifications' && wc?.getURL().startsWith(origin + '/');
  session.defaultSession.setPermissionCheckHandler(permissions);
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(permissions(wc, p)));
  protocol.handle('habithub', async (req) => {
    const url = new URL(req.url);
    if (url.host !== 'local') return new Response(null, { status: 403 });
    if (url.pathname === '/save-backup' && req.method === 'POST') {
      const english = url.searchParams.get('lang') === 'en-US';
      try {
        const result = await server.inject({ method: 'GET', url: '/backup' });
        if (result.statusCode !== 200) throw Error('Backup failed');
        const { filePath, canceled } = await dialog.showSaveDialog(main, {
          title: english ? 'Save HabitHub backup' : 'Salvar backup do HabitHub',
          defaultPath: join(
            app.getPath('documents'),
            'habithub-' + new Date().toISOString().slice(0, 10) + '.json',
          ),
          filters: [{ name: english ? 'JSON backup' : 'Backup JSON', extensions: ['json'] }],
        });
        if (canceled || !filePath) return Response.json({ saved: false });
        if (!filePath.toLowerCase().endsWith('.json'))
          return Response.json(
            { error: english ? 'Use the .json extension.' : 'Use a extensão .json.' },
            { status: 400 },
          );
        await writeFile(filePath, result.rawPayload);
        return Response.json({ saved: true });
      } catch {
        return Response.json(
          { error: english ? 'Could not save the file.' : 'Não foi possível salvar o arquivo.' },
          { status: 500 },
        );
      }
    }
    if (url.pathname.startsWith('/api/')) {
      const payload = ['GET', 'HEAD'].includes(req.method) ? undefined : await req.text();
      const result = await server.inject({
        method: req.method,
        url: url.pathname.slice(4) + url.search,
        headers: payload ? { 'content-type': 'application/json' } : {},
        payload: payload || undefined,
      });
      return new Response(result.statusCode === 204 ? null : result.body, {
        status: result.statusCode,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      });
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^(assets\/)?[\w.-]+$/.test(name) || !Object.hasOwn(types, name.split('.').at(-1)))
      return new Response(null, { status: 404 });
    try {
      return new Response(await readFile(join(__dirname, 'web', name)), {
        headers: {
          'Content-Type': types[name.split('.').at(-1)],
          'Content-Security-Policy':
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'",
        },
      });
    } catch {
      return new Response(null, { status: 404 });
    }
  });
  openWindow();
  app.on('activate', () => {
    if (!main) openWindow();
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (main) {
      main.restore();
      main.show();
      main.focus();
    }
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  app
    .whenReady()
    .then(launch)
    .catch((error) => {
      console.error(error);
      if (!testing)
        dialog.showErrorBox(
          app.getLocale().startsWith('en') ? 'Could not open HabitHub' : 'Falha ao abrir HabitHub',
          error.message,
        );
      app.exit(1);
    });
}
