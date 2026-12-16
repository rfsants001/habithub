import { useI18n, parseLanguage, type Language } from '../lib/i18n';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Bell, Languages, Palette, Palmtree, Upload } from 'lucide-react';
import { motion } from 'motion/react';
import { api, explain, type Overview } from '../api/client';
import { addDays } from '../lib/date';
import { iconFor, vacation } from './pulse';

export type Preferences = { language: Language; theme: string; motion: boolean; alerts: boolean };
export function Settings({
  data,
  refresh,
  prefs,
  update,
}: {
  data: Overview;
  refresh: () => Promise<void>;
  prefs: Preferences;
  update: (v: Preferences) => void;
}) {
  const { t, humanDate, checkIns } = useI18n();
  const active = data.habits.filter((h) => h.active);
  const [until, setUntil] = useState(addDays(data.today, 6));
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState('');
  const [backup, setBackup] = useState<{ raw: unknown; preview: Awaited<ReturnType<typeof api.restore>> } | null>(
    null,
  );
  async function run(fn: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setInfo('');
    try {
      const message = await fn();
      await refresh();
      setInfo(message);
    } catch (e) {
      setInfo(e instanceof SyntaxError ? t('Escolha um arquivo JSON válido.') : explain(e, t));
    } finally {
      setBusy(false);
    }
  }
  function move(i: number, by: number) {
    const ids = active.map((h) => h.id);
    ids.splice(i + by, 0, ...ids.splice(i, 1));
    void run(async () => {
      await api.order(ids);
      return t('Ordem salva.');
    });
  }
  function pause(ids: number[], end: string | null) {
    void run(async () => {
      await api.vacation(ids, end);
      return end ? t('Férias até') + ' ' + humanDate(end) + '.' : t('Rotina retomada.');
    });
  }
  async function alerts() {
    if (!prefs.alerts && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        /* lembrete dentro do app */
      }
    }
    update({ ...prefs, alerts: !prefs.alerts });
  }
  return (
    <>
      <section className="card organize-card stack">
        <div className="panel-top">
          <h2 className="flex">
            <Palette size={20} />
            {t('Preferências')}
          </h2>
          <button className="button" onClick={alerts} aria-pressed={prefs.alerts}>
            <Bell size={16} />
            {prefs.alerts ? t('Lembretes ativos') : t('Ativar lembretes')}
          </button>
        </div>
        <p className="quiet">
          {t('Configure horários ao editar um hábito. Mantenha a janela aberta.')}{' '}
          {prefs.alerts && (!('Notification' in window) || Notification.permission !== 'granted')
            ? t('Avisos somente dentro do app.')
            : ''}
        </p>
        <label className="field language-field">
          <span className="flex">
            <Languages size={17} aria-hidden="true" />
            {t('Idioma')}
          </span>
          <select
            name="language"
            value={prefs.language}
            disabled={busy}
            onChange={(e) => {
              setInfo('');
              update({ ...prefs, language: parseLanguage(e.target.value) });
            }}
          >
            <option lang="pt-BR" value="pt-BR">
              Português (Brasil)
            </option>
            <option lang="en-US" value="en-US">
              English
            </option>
          </select>
        </label>
        <div className="choices">
          {[
            ['pulse', 'Pulse'],
            ['ice', 'Glacial'],
            ['sun', 'Solar'],
            ['violet', t('Violeta')],
          ].map(([key, label]) => (
            <button
              className="button"
              key={key}
              aria-pressed={prefs.theme === key}
              onClick={() => update({ ...prefs, theme: key })}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="flex">
          <input
            type="checkbox"
            checked={prefs.motion}
            onChange={(e) => update({ ...prefs, motion: e.target.checked })}
          />{' '}
          {t('Animações e transições')}
        </label>
      </section>
      {active.length > 0 && (
        <section className="card organize-card stack">
          <h2>{t('Ordem e férias')}</h2>
          <div className="panel-top">
            <label className="field">
              {t('Pausar até (inclusive)')}
              <input type="date" min={data.today} value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <div className="choices">
              <button
                disabled={busy || until < data.today}
                className="button"
                onClick={() =>
                  pause(
                    active.map((h) => h.id),
                    until,
                  )
                }
              >
                <Palmtree size={16} />
                {t('Pausar todos')}
              </button>
              {active.some((h) => vacation(h, data.today)) && (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() =>
                    pause(
                      active.map((h) => h.id),
                      null,
                    )
                  }
                >
                  {t('Retomar todos')}
                </button>
              )}
            </div>
          </div>
          <p className="quiet">{t('O retorno é automático no dia seguinte. As férias preservam a sequência.')}</p>
          <ul className="manage-list">
            {active.map((h, i) => {
              const Icon = iconFor(h),
                end = vacation(h, data.today);
              return (
                <motion.li layout="position" key={h.id}>
                  <span className="manage-name">
                    <Icon size={17} />
                    {h.name}
                    {end ? ' ' + t('· até') + ' ' + humanDate(end) : ''}
                  </span>
                  <div className="manage-actions">
                    <button
                      className="button inline"
                      disabled={busy || (!end && until < data.today)}
                      onClick={() => pause([h.id], end ? null : until)}
                    >
                      {end ? t('Retomar') : t('Pausar')}
                    </button>
                    <button
                      className="icon-button"
                      disabled={busy || i === 0}
                      aria-label={t('Subir') + ' ' + h.name}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={17} />
                    </button>
                    <button
                      className="icon-button"
                      disabled={busy || i === active.length - 1}
                      aria-label={t('Descer') + ' ' + h.name}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown size={17} />
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </ul>
        </section>
      )}
      <section className="card organize-card stack">
        <h2 className="flex">
          <Upload size={19} />
          {t('Importar backup')}
        </h2>
        <p className="quiet">
          {t('A restauração requer uma base vazia. Confira a prévia antes de confirmar. Limite de 15 MB.')}
        </p>
        <input
          className="visually-hidden"
          id="backup-input"
          type="file"
          aria-label={t('Selecionar backup')}
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => {
            setBackup(null);
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            if (file.size > 15 * 1024 * 1024) {
              setInfo(t('O arquivo excede 15 MB.'));
              return;
            }
            void run(async () => {
              const raw = JSON.parse(await file.text());
              const preview = await api.restore(raw, false);
              setBackup({ raw, preview });
              return '';
            });
          }}
        />
        <label className="button backup-picker" htmlFor="backup-input">
          <Upload size={16} />
          {t('Selecionar backup')}
        </label>
        {backup && (
          <>
            <strong>
              {backup.preview.categories} {t(backup.preview.categories === 1 ? 'categoria' : 'categorias')},{' '}
              {backup.preview.habits} {t(backup.preview.habits === 1 ? 'hábito' : 'hábitos')} {t('e')}{' '}
              {backup.preview.entries} {checkIns(backup.preview.entries)}.
            </strong>
            {data.categories.length || data.habits.length ? (
              <p className="quiet">
                {t('Esta base já contém dados. A importação foi bloqueada para preservá-los.')}
              </p>
            ) : (
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api.restore(backup.raw, true);
                    setBackup(null);
                    return t('Backup restaurado.');
                  })
                }
              >
                {t('Confirmar restauração')}
              </button>
            )}
          </>
        )}
      </section>
      {info && (
        <button className="feedback flash" role="status" onClick={() => setInfo('')}>
          {info} ×
        </button>
      )}
    </>
  );
}
