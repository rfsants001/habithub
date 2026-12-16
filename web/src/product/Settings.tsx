import { useState } from 'react';
import { ArrowDown, ArrowUp, Bell, Palette, Palmtree, Upload } from 'lucide-react';
import { motion } from 'motion/react';
import { api, explain, type Overview } from '../api/client';
import { addDays, humanDate } from '../lib/date';
import { iconFor, vacation } from './pulse';

export type Preferences = { theme: string; motion: boolean; alerts: boolean };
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
  const active = data.habits.filter((h) => h.active);
  const [until, setUntil] = useState(addDays(data.today, 6));
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState('');
  const [backup, setBackup] = useState<{ raw: unknown; label: string } | null>(null);
  async function run(fn: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setInfo('');
    try {
      const message = await fn();
      await refresh();
      setInfo(message);
    } catch (e) {
      setInfo(e instanceof SyntaxError ? 'Escolha um arquivo JSON válido.' : explain(e));
    } finally {
      setBusy(false);
    }
  }
  function move(i: number, by: number) {
    const ids = active.map((h) => h.id);
    ids.splice(i + by, 0, ...ids.splice(i, 1));
    void run(async () => {
      await api.order(ids);
      return 'Ordem salva.';
    });
  }
  function pause(ids: number[], end: string | null) {
    void run(async () => {
      await api.vacation(ids, end);
      return end ? 'Férias até ' + humanDate(end) + '.' : 'Rotina retomada.';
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
            Preferências
          </h2>
          <button className="button" onClick={alerts} aria-pressed={prefs.alerts}>
            <Bell size={16} />
            {prefs.alerts ? 'Lembretes ativos' : 'Ativar lembretes'}
          </button>
        </div>
        <p className="quiet">
          Configure horários ao editar um hábito. Mantenha a janela aberta.{' '}
          {prefs.alerts && (!('Notification' in window) || Notification.permission !== 'granted')
            ? 'Avisos somente dentro do app.'
            : ''}
        </p>
        <div className="choices">
          {[
            ['pulse', 'Pulse'],
            ['ice', 'Glacial'],
            ['sun', 'Solar'],
            ['violet', 'Violeta'],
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
          Animações e transições
        </label>
      </section>
      {active.length > 0 && (
        <section className="card organize-card stack">
          <h2>Ordem e férias</h2>
          <div className="panel-top">
            <label className="field">
              Pausar até (inclusive)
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
                Pausar todos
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
                  Retomar todos
                </button>
              )}
            </div>
          </div>
          <p className="quiet">O retorno é automático no dia seguinte. As férias preservam a sequência.</p>
          <ul className="manage-list">
            {active.map((h, i) => {
              const Icon = iconFor(h),
                end = vacation(h, data.today);
              return (
                <motion.li layout="position" key={h.id}>
                  <span className="manage-name">
                    <Icon size={17} />
                    {h.name}
                    {end ? ' · até ' + humanDate(end) : ''}
                  </span>
                  <div className="manage-actions">
                    <button
                      className="button inline"
                      disabled={busy || (!end && until < data.today)}
                      onClick={() => pause([h.id], end ? null : until)}
                    >
                      {end ? 'Retomar' : 'Pausar'}
                    </button>
                    <button
                      className="icon-button"
                      disabled={busy || i === 0}
                      aria-label={'Subir ' + h.name}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp size={17} />
                    </button>
                    <button
                      className="icon-button"
                      disabled={busy || i === active.length - 1}
                      aria-label={'Descer ' + h.name}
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
          Importar backup
        </h2>
        <p className="quiet">
          A restauração requer uma base vazia. Confira a prévia antes de confirmar. Limite de 15 MB.
        </p>
        <input
          type="file"
          aria-label="Selecionar backup"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => {
            setBackup(null);
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            if (file.size > 15 * 1024 * 1024) {
              setInfo('O arquivo excede 15 MB.');
              return;
            }
            void run(async () => {
              const raw = JSON.parse(await file.text());
              const preview = await api.restore(raw, false);
              setBackup({
                raw,
                label:
                  preview.categories +
                  ' categorias, ' +
                  preview.habits +
                  ' hábitos e ' +
                  preview.entries +
                  ' registros.',
              });
              return '';
            });
          }}
        />
        {backup && (
          <>
            <strong>{backup.label}</strong>
            {data.categories.length || data.habits.length ? (
              <p className="quiet">Esta base já contém dados. A importação foi bloqueada para preservá-los.</p>
            ) : (
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api.restore(backup.raw, true);
                    setBackup(null);
                    return 'Backup restaurado.';
                  })
                }
              >
                Confirmar restauração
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
