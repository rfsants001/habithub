const http = require('node:http');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');

async function test() {
  process.env.DB_FILE = ':memory:';
  process.env.NODE_ENV = 'production';
  process.env.LOG_LEVEL = 'error';
  const dir = process.argv[2] || 'stage';
  const { createServer, migrateDatabase } = await import(pathToFileURL(join(dir, 'api.mjs')));
  migrateDatabase();
  const api = createServer();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const r = await api.inject({
        url: req.url.slice(4),
        method: req.method,
        headers: req.headers,
        payload: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      res.writeHead(r.statusCode, r.headers).end(r.rawPayload);
    } else {
      const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const types = {
        js: 'text/javascript',
        css: 'text/css',
        html: 'text/html',
        svg: 'image/svg+xml',
        png: 'image/png',
        webmanifest: 'application/manifest+json',
        woff2: 'font/woff2',
        woff: 'font/woff',
      };
      if (!/^(assets\/)?[\w.-]+$/.test(file) || !Object.hasOwn(types, file.split('.').pop()))
        return res.writeHead(404).end();
      try {
        const raw = await readFile(join(dir, 'web', file));
        res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] }).end(raw);
      } catch {
        res.writeHead(404).end();
      }
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge' } : {});
  try {
    const page = await b.newPage({ viewport: { width: 390, height: 840 } });
    page.setDefaultTimeout(6000);
    const origin = 'http://127.0.0.1:' + server.address().port;
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(origin);
    await page.locator('.new-habit').waitFor();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    for (const name of ['Treinar', 'Estudar', 'Caminhar']) {
      await page.locator('.new-habit').click();
      await page.locator('dialog input[name=name]').fill(name);
      await page.locator('dialog button[type=submit]').click();
      await page.locator('dialog').waitFor({ state: 'detached' });
      await page.getByRole('button', { name: 'Concluir ' + name }).waitFor();
    }
    await page.context().setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Concluir Treinar' }).click();
    await page.getByText(/Offline · 1/).waitFor();
    await page.reload();
    await page.getByText('Feito hoje').waitFor();
    await page.context().setOffline(false);
    await page.getByText(/Offline ·/).waitFor({ state: 'detached' });
    const state = (await api.inject({ url: '/overview' })).json();
    assert.equal(state.habits[0].totalCommits, 1);
    await page.getByRole('button', { name: 'Ver linha' }).click();
    await page.locator('.plot svg').waitFor();
    await page.getByRole('button', { name: '14D' }).click();
    assert.equal(await page.locator('.plot button').count(), 14);
    for (const width of [320, 390, 620, 768, 905, 1200]) {
      await page.setViewportSize({ width, height: 840 });
      for (const id of ['evolucao', 'organizar', 'historico', 'hoje']) {
        await page.locator('nav a[href="#' + id + '"]').click();
        await page.waitForTimeout(530);
        const actual = await page.evaluate(() => document.documentElement.scrollWidth);
        assert(actual <= width, 'overflow at ' + id + ' ' + width + ' / ' + actual);
      }
    }
    assert.deepEqual(errors, []);
    console.log('OK: mobile, PWA, offline reload, queue sync, charts, navigation at 6 widths');
  } finally {
    await b.close();
    server.close();
    await api.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exit(1);
});
