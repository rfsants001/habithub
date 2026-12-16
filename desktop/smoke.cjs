const { _electron: electron } = require('playwright-core');
const { mkdtemp, stat } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { resolve, join } = require('node:path');
const assert = require('node:assert/strict');

async function smoke() {
  let profile = await mkdtemp(join(tmpdir(), 'habithub-test-'));
  const executablePath = process.argv[2] ? resolve(process.argv[2]) : require('electron');
  async function launch() {
    const app = await electron.launch({
      executablePath,
      args: [...(process.argv[2] ? [] : ['stage']), '--user-data-dir=' + profile],
      env: { ...process.env, HABITHUB_SMOKE_DIR: profile },
      timeout: 20000,
    });
    const page = await app.firstWindow({ timeout: 12000 });
    page.on('pageerror', (e) => console.error(e));
    page.setDefaultTimeout(5000);
    assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), profile);
    await page.waitForSelector('h1');
    return { app, page };
  }
  const { app, page } = await launch();
  try {
    const api = (url, body) =>
      page.evaluate(
        async ([url, body]) => {
          const r = await fetch(
            '/api/' + url,
            body
              ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
              : {},
          );
          if (!r.ok) throw Error(await r.text());
          return r.json();
        },
        [url, body],
      );
    const { today, habits } = await api('overview');
    assert.equal(habits.length, 0);
    const rows = [
      ['Treino de força', 'Movimento', '#ff8853', 'morning', 'gym', 3],
      ['Ler 20 minutos', 'Leitura', '#a09aff', 'afternoon', 'read', 7],
      ['Beber água', 'Saúde', '#55cefa', 'any', 'water', 7],
      ['Meditar', 'Bem-estar', '#ffc341', 'morning', 'mind', 7],
      ['Escrever no diário', 'Criatividade', '#fc82b5', 'night', 'write', 7],
      ['Caminhar', 'Movimento', '#ff8853', 'morning', 'run', 4],
    ];
    const categories = {};
    const entries = [];
    for (const [i, [name, category, color, period, icon, daysPerWeek]] of rows.entries()) {
      categories[category] ??= (await api('categories', { name: category, color })).id;
      const h = await api('habits', {
        name,
        categoryId: categories[category],
        period,
        icon,
        daysPerWeek,
        ...(i === 2 ? { goal: 2000, unit: 'ml' } : {}),
      });
      for (let n = 24; n >= 0; n--) {
        if ((!n && i < 2) || (n > 0 && n > i + 1 && (n + i * 2) % 5 < 2)) continue;
        const date = new Date(today + 'T12:00:00Z');
        date.setUTCDate(date.getUTCDate() - n);
        entries.push([
          h.id,
          { date: date.toISOString().slice(0, 10), ...(i === 2 ? { amount: n ? 2000 : 1250 } : {}) },
        ]);
      }
    }
    for (const [id, entry] of entries) await api('habits/' + id + '/commit', entry);
    await page.reload();
    await page.waitForSelector('.habit-row');
    await page.waitForTimeout(2050);
    if (process.env.PULSE_SHOTS)
      await page.screenshot({ path: join(process.env.PULSE_SHOTS, 'Pulse.png'), fullPage: true });
    if (process.env.PULSE_SHOTS) {
      await page.setViewportSize({ width: 390, height: 850 });
      await page.waitForTimeout(1050);
      await page.screenshot({ path: join(process.env.PULSE_SHOTS, 'Pulse-mobile.png'), fullPage: true });
      await page.setViewportSize({ width: 1290, height: 880 });
      await page.waitForTimeout(700);
    }
    await page.getByRole('button', { name: 'Concluir Treino de força' }).click();
    await page.waitForSelector('.undo-feedback');
    await page.locator('.undo-feedback').click();
    await page.getByRole('button', { name: 'Concluir Treino de força' }).waitFor();
    await page.getByRole('button', { name: 'Registrar quantidade de Beber água' }).click();
    await page.locator('dialog button[type=submit]').click();
    await page.waitForSelector('dialog', { state: 'detached' });
    assert.equal((await api('overview')).habits[2].doneToday, true);
    await page.locator('.close-feedback').click();
    await page.locator('nav a[href="#evolucao"]').click();
    await page.waitForSelector('.achievements');
    await page.waitForTimeout(1200);
    if (process.env.PULSE_SHOTS)
      await page.screenshot({ path: join(process.env.PULSE_SHOTS, 'Evolucao.png'), fullPage: true });
    await page.locator('nav a[href="#historico"]').click();
    await page.waitForSelector('.calendar');
    await page.waitForSelector('.heat-grid');
    await page.locator('nav a[href="#organizar"]').click();
    await page.getByRole('button', { name: 'Pausar todos' }).click();
    await page.getByRole('button', { name: 'Retomar todos' }).click();
    await page.getByRole('button', { name: 'Pausar todos' }).waitFor();
    await page.getByRole('button', { name: 'Retomar todos' }).waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Glacial' }).click();
    await page.waitForSelector('html[data-theme="ice"]', { state: 'attached' });
    await app.evaluate(
      ({ dialog }, path) => {
        dialog.showSaveDialog = async () => ({ filePath: path, canceled: false });
      },
      join(profile, 'backup.json'),
    );
    await page.getByRole('button', { name: 'Baixar backup' }).click();
    await page.getByText('Backup salvo.').waitFor();
    const backup = JSON.parse(await require('node:fs/promises').readFile(join(profile, 'backup.json'), 'utf8'));
    assert.equal(backup.habits.length, 6);
    await page.locator('input[type=file]').setInputFiles(join(profile, 'backup.json'));
    await page.getByText(/6 hábitos e/).waitFor();
    await page.getByText(/A importação foi bloqueada/).waitFor();
    await page.locator('.new-habit').click();
    await page.locator('dialog input[name=name]').fill('Novo teste');
    await page.locator('dialog button[type=submit]').click();
    await page.waitForSelector('dialog', { state: 'detached' });
    assert.equal((await api('overview')).habits.length, 7);

    await stat(join(profile, 'habithub.db'));
    await page.getByRole('combobox', { name: 'Idioma' }).selectOption('en-US');
    await page.getByRole('heading', { name: 'Preferences' }).waitFor();
    await page.getByText(/6 habits and/).waitFor();
    await page.getByRole('button', { name: 'Pause all' }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en-US');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'ice');
    await app.evaluate(({ dialog }) => {
      dialog.showSaveDialog = async (_window, options) => {
        if (options.title !== 'Save HabitHub backup' || options.filters[0].name !== 'JSON backup')
          throw new Error('localization');
        return { filePath: 'invalid.txt', canceled: false };
      };
    });
    await page.getByRole('button', { name: 'Download backup' }).click();
    await page.getByText('Use the .json extension.').waitFor();
    await page.locator('nav a[href="#hoje"]').click();
    await page.getByRole('heading', { name: 'Today', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Complete Treino de força' }).waitFor();
    await page.getByText('Novo teste', { exact: true }).first().waitFor();
    console.log('OK: language switch, preview, native backup dialog, original user data');

    console.log('OK: UI, SQLite, goals, undo, history, vacation, create');
  } finally {
    await app.close();
  }
  const second = await launch();
  try {
    await second.page.waitForSelector('.habit-row');
    assert.equal(await second.page.locator('.habit-row').count(), 7);

    await second.page.getByRole('heading', { name: 'Today', exact: true }).waitFor();
    await second.page.locator('nav a[href="#organizar"]').click();
    await second.page.getByRole('combobox', { name: 'Language' }).selectOption('pt-BR');
    await second.page.getByRole('heading', { name: 'Preferências' }).waitFor();
    assert.equal(await second.page.locator('html').getAttribute('lang'), 'pt-BR');
    console.log('OK: reopen, saved language and switch back to Portuguese');
  } finally {
    await second.app.close();
  }
  const exported = join(profile, 'backup.json');
  profile = await mkdtemp(join(tmpdir(), 'habithub-import-'));
  const fresh = await launch();
  try {
    const p = fresh.page;
    await p.locator('nav a[href="#organizar"]').click();
    await p.locator('input[type=file]').setInputFiles(exported);
    await p.getByRole('button', { name: 'Confirmar restauração' }).click();
    await p.getByText('Backup restaurado.', { exact: false }).waitFor();
    await p.locator('nav a[href="#hoje"]').click();
    await p.waitForSelector('.habit-row');
    assert.equal(await p.locator('.habit-row').count(), 6);
    const restored = await p.evaluate(async () => (await fetch('/api/backup')).json());
    const original = JSON.parse(await require('node:fs/promises').readFile(exported, 'utf8'));
    for (const key of ['categories', 'habits', 'entries']) assert.deepEqual(restored[key], original[key]);
    console.log('OK: round-trip of native backup in fresh profile');
  } finally {
    await fresh.app.close();
  }
}
smoke().catch((e) => {
  console.error(e);
  process.exit(1);
});
