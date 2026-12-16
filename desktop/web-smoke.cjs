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

    await page.locator('nav a[href="#organizar"]').click();
    await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en-US');
    await page.getByRole('heading', { name: 'Preferences' }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en-US');
    await page.getByRole('button', { name: 'New habit' }).click();

    const nameInput = page.getByRole('textbox', { name: 'Habit name' });
    await nameInput.waitFor();
    await page.locator('dialog button[type="submit"]').click();
    assert.equal(await nameInput.evaluate((input) => input.validationMessage), 'Fill in this field.');
    await nameInput.fill('Read');
    assert.equal(await nameInput.evaluate((input) => input.validity.valid), true);

    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.locator('nav a[href="#historico"]').click();
    await page.getByRole('heading', { name: 'Monthly calendar' }).waitFor();
    assert.equal(
      await page
        .locator('.calendar th')
        .first()
        .locator('[aria-hidden]')
        .innerText()
        .then((s) => s.toLowerCase()),
      'mon',
    );
    await page.locator('nav a[href="#hoje"]').click();
    await page.context().setOffline(true);
    await page.reload();
    await page.getByText('Done today').waitFor();
    await page.getByRole('button', { name: 'Complete Estudar' }).click();
    await page.getByText(/Offline · 1 check-in queued/).waitFor();
    await page.context().setOffline(false);
    await page.getByText(/Offline ·/).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Complete Estudar' }).waitFor({ state: 'detached' });
    await page.waitForFunction(
      () => document.querySelectorAll('[aria-label="View history for Estudar"]').length === 1,
    );
    await page.getByRole('button', { name: 'View history for Estudar' }).waitFor();
    assert.equal((await api.inject({ url: '/overview' })).json().habits[1].totalCommits, 1);
    for (const language of ['en-US', 'pt-BR']) {
      await page.locator('nav a[href="#organizar"]').click();
      await page.locator('select[name=language]').selectOption(language);
      await page.reload();
      await page.waitForSelector('html[lang="' + language + '"] .language-field');
      assert.equal(await page.locator('select[name=language]').inputValue(), language);
      for (const width of [320, 390, 620, 768, 905, 1200]) {
        await page.setViewportSize({ width, height: 840 });
        for (const id of ['evolucao', 'organizar', 'historico', 'hoje']) {
          await page.locator('nav a[href="#' + id + '"]').click();
          await page.waitForTimeout(530);
          const actual = await page.evaluate(() => document.documentElement.scrollWidth);
          assert(actual <= width, 'overflow at ' + id + ' ' + width + ' / ' + actual);
        }
      }
    }
    assert.deepEqual(errors, []);
    console.log('OK: PT/EN persistence, mobile, PWA, offline reload, queue sync, charts, navigation at 6 widths');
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
