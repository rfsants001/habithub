import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, MotionConfig, useReducedMotion } from 'motion/react';
import { useReminder } from './product/useReminder';
import { Settings, type Preferences } from './product/Settings';
import { level, xp } from './product/pulse';
import { Progress } from './product/Stats';
import {
  Activity,
  Zap,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  History as HistoryIcon,
  Layers3,
  Plus,
  RefreshCw,
  Undo2,
  X,
} from 'lucide-react';
import { api, explain, type Habit, type Overview } from './api/client';
import { I18nContext, locales, parseLanguage } from './lib/i18n';
import { Today, type HabitAction } from './product/Today';
import { History } from './product/History';
import { Organize } from './product/Organize';
import { Editor, type EditorState, type Feedback } from './product/Editor';

const pages = [
  { id: 'hoje', label: 'Hoje', icon: CalendarDays },
  { id: 'evolucao', label: 'Evolução', icon: Activity },
  { id: 'historico', label: 'Histórico', icon: HistoryIcon },
  {
    id: 'organizar',
    label: 'Organizar',
    icon: Layers3,
  },
] as const;
type Page = (typeof pages)[number]['id'];
function readPage(): Page {
  const hash = location.hash.slice(1);
  return pages.find((page) => hash === page.id)?.id ?? 'hoje';
}

export default function App() {
  const [page, setPage] = useState(readPage);
  const [data, setData] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notification, setNotification] = useState<Feedback | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [historyHabit, setHistoryHabit] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const [exporting, setExporting] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const pendingHabits = useRef(new Set<number>());
  const undoInFlight = useRef(false);
  const downloadInFlight = useRef(false);
  const loadIndex = useRef(0);
  const opener = useRef<HTMLElement | null>(null);
  const main = useRef<HTMLElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nextFocus = useRef<'notice' | 'editor-opener' | null>(null);
  const current = pages.find((item) => item.id === page)!;

  const [prefs, changePrefs] = useState<Preferences>(() => {
    const defaults: Preferences = { language: 'pt-BR', theme: 'pulse', motion: true, alerts: false };
    try {
      const stored = JSON.parse(localStorage.getItem('pulse.options') ?? '{}');
      return { ...defaults, ...stored, language: parseLanguage(stored?.language) };
    } catch {
      return defaults;
    }
  });
  const locale = locales[prefs.language];
  const { t, longDate, checkIns, numberText } = locale;
  const reduced = useReducedMotion() || !prefs.motion;
  useEffect(() => {
    document.documentElement.lang = prefs.language;
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        'content',
        t('Um espaço para seus hábitos. Registre o que fez e acompanhe a sua rotina, no seu ritmo.'),
      );
    document.documentElement.dataset.theme = prefs.theme;
    document.documentElement.dataset.motion = reduced ? 'off' : 'on';
    try {
      localStorage.setItem('pulse.options', JSON.stringify(prefs));
    } catch {
      /* preferências temporárias */
    }
  }, [prefs, reduced, t]);
  const notify = useCallback((message: string) => setNotification({ message }), []);
  useReminder(data, notify, prefs.alerts, t);
  useEffect(() => {
    if (!notification) return;
    const handle = setTimeout(() => {
      if (!notice.current?.contains(document.activeElement)) setNotification(null);
    }, 7000);
    return () => clearTimeout(handle);
  }, [notification]);
  const points = data ? xp(data.habits) : 0;
  const previous = useRef<number | null>(null);
  const [burst, setBurst] = useState({ id: 0, label: '' });
  useEffect(() => {
    if (!data) return;
    if (previous.current != null && points > previous.current && !reduced) {
      const label =
        level(points) > level(previous.current)
          ? t('NÍVEL') + ' ' + level(points)
          : '+' + (points - previous.current) + ' XP';
      setBurst((old) => ({ id: old.id + 1, label }));
    }
    previous.current = points;
  }, [points, data, reduced, t]);
  useEffect(() => {
    if (!burst.id) return;
    const timer = setTimeout(() => setBurst({ id: 0, label: '' }), 1100);
    return () => clearTimeout(timer);
  }, [burst.id]);
  const reload = useCallback(async (signal?: AbortSignal) => {
    const index = ++loadIndex.current;
    try {
      const next = await api.overview(signal);
      if (index !== loadIndex.current || signal?.aborted) return;
      if (!next.offline && !next.syncError)
        setNotification((old) => (old?.undo && old.undo.entryId < 0 ? null : old));
      setData(next);
      setLoadError(null);
      setRevision((n) => n + 1);
    } catch (err) {
      if (index === loadIndex.current && !signal?.aborted) setLoadError(err instanceof Error ? err : new Error());
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) void reload(controller.signal);
    });
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload(controller.signal);
    };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);

  useEffect(() => {
    const change = () => {
      const next = readPage();
      if (next === page) return;
      setPage(next);
      setActionError(null);
      requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, [page]);

  useEffect(() => {
    if (nextFocus.current === 'notice' && notification) {
      nextFocus.current = null;
      (notice.current?.querySelector<HTMLElement>('.undo-feedback') ?? notice.current)?.focus();
    } else if (nextFocus.current === 'editor-opener' && !editor) {
      nextFocus.current = null;
      if (opener.current?.isConnected && opener.current.getClientRects().length) opener.current.focus();
      else heading.current?.focus();
    }
  }, [notification, editor]);

  function open(next: EditorState) {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditor(next);
    setActionError(null);
  }
  const close = () => {
    nextFocus.current = 'editor-opener';
    setEditor(null);
  };
  async function changed(feedback: Feedback, moveFocus: boolean) {
    if (moveFocus) nextFocus.current = 'notice';
    setNotification(feedback);
    setActionError(null);
    await reload();
  }
  function lock(id: number) {
    if (pendingHabits.current.has(id)) return false;
    pendingHabits.current.add(id);
    setBusy(new Set(pendingHabits.current));
    return true;
  }
  function unlock(id: number) {
    pendingHabits.current.delete(id);
    setBusy(new Set(pendingHabits.current));
  }
  async function record(habit: Habit) {
    if (!data || !lock(habit.id)) return;
    setActionError(null);
    try {
      const result = await api.record(habit.id, {});
      await changed(
        result.created
          ? {
              message: result.queued ? t('Registro pendente de conexão.') : habit.name + ' · +10 XP',
              undo: { habitId: habit.id, entryId: result.entryId },
            }
          : { message: habit.name + ' ' + t('já está registrado hoje.') },
        false,
      );
    } catch (err) {
      setActionError(explain(err, t));
    } finally {
      unlock(habit.id);
    }
  }
  async function undo() {
    if (!notification?.undo || undoInFlight.current) return;
    const { habitId, entryId } = notification.undo;
    undoInFlight.current = true;
    setUndoing(true);
    try {
      await api.removeEntry(habitId, entryId);
      await changed({ message: t('Marcação desfeita.') }, true);
    } catch (err) {
      setActionError(explain(err, t));
    } finally {
      undoInFlight.current = false;
      setUndoing(false);
    }
  }
  async function restore(habit: Habit) {
    if (!lock(habit.id)) return;
    try {
      await api.updateHabit(habit.id, { active: true });
      await changed({ message: t('Hábito restaurado. Ele voltou para Hoje.') }, true);
    } catch (err) {
      setActionError(explain(err, t));
    } finally {
      unlock(habit.id);
    }
  }
  async function download() {
    if (downloadInFlight.current) return;
    downloadInFlight.current = true;
    setExporting(true);
    setActionError(null);
    try {
      if (location.protocol === 'habithub:') {
        const response = await fetch('/save-backup?lang=' + prefs.language, { method: 'POST' });
        const result = await response.json();
        if (!response.ok) setActionError(result.error);
        else if (result.saved) setNotification({ message: t('Backup salvo.') });
        return;
      }
      const backup = await api.backup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `habithub-backup-${data?.today ?? 'dados'}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setNotification({ message: t('Backup preparado para download.') });
    } catch (err) {
      setActionError(explain(err, t));
    } finally {
      downloadInFlight.current = false;
      setExporting(false);
    }
  }
  function habitAction(habit: Habit, action: HabitAction) {
    if (action === 'amount') open({ kind: 'amount', habit });
    else if (action === 'edit') open({ kind: 'habit', habit });
    else if (action === 'backdate') open({ kind: 'record', habit });
    else open({ kind: 'archive', habit });
  }
  return (
    <I18nContext.Provider value={locale}>
      <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
        <div className="shell">
          {burst.id > 0 && !reduced && (
            <div className="burst" key={burst.id} aria-hidden="true">
              {Array.from({ length: 20 }, (_, i) => (
                <i
                  key={i}
                  style={{ '--r': 18 * i + 'deg', '--d': 100 + (i % 4) * 36 + 'px' } as React.CSSProperties}
                />
              ))}
              <b>{burst.label}</b>
            </div>
          )}
          <a
            className="skip-link"
            href="#conteudo"
            onClick={(event) => {
              event.preventDefault();
              main.current?.focus();
            }}
          >
            {t('Pular para o conteúdo')}
          </a>
          <aside className="sidebar">
            <a className="brand" href="#hoje">
              <img src="/brand.svg" width="40" height="40" alt="" />
              <span>
                Habit<span>Hub</span>
              </span>
            </a>
            <nav aria-label={t('Navegação principal')}>
              {pages.map(({ id, label, icon: Icon }) => (
                <a href={`#${id}`} key={id} aria-current={page === id ? 'page' : undefined}>
                  {page === id && (
                    <motion.i layoutId="nav" transition={{ type: 'spring', stiffness: 370, damping: 30 }} />
                  )}
                  <Icon size={17} aria-hidden="true" />
                  <span>{t(label)}</span>
                </a>
              ))}
            </nav>
            <a className="level flex" href="#evolucao">
              <Zap size={18} fill="currentColor" />
              {t('Nível')} {level(points)} <span key={points}>{numberText(points)} XP</span>
            </a>
          </aside>
          <main id="conteudo" className="main" tabIndex={-1} ref={main}>
            <header className="page-header">
              <div>
                <p className="page-kicker">
                  {page === 'hoje' && data ? longDate(data.today) : t('HABITHUB / SUA ROTINA')}
                </p>
                <h1 key={page} ref={heading} tabIndex={-1}>
                  {t(current.label)}
                </h1>
              </div>
              {data && (
                <button
                  aria-label={t('Novo hábito')}
                  className="button primary new-habit"
                  onClick={() => open({ kind: 'habit' })}
                >
                  <Plus size={20} aria-hidden="true" /> {t('Novo hábito')}
                </button>
              )}
            </header>
            {data?.offline && (
              <p role="status" className="feedback">
                {t('Offline ·')} {data.pending ?? 0} {checkIns(data.pending ?? 0)}{' '}
                {t('na fila. Somente marcações disponíveis até reconectar.')}
              </p>
            )}
            {data?.syncError ? (
              <p className="feedback error">
                {data.syncError} {checkIns(data.syncError)}{' '}
                {t('aguardando envio. Confira férias e hábitos arquivados.')}
              </p>
            ) : null}
            <div className="live-area">
              <div className={notification ? 'feedback success' : undefined} tabIndex={-1} ref={notice}>
                <div role="status" className="status-text">
                  {notification && (
                    <>
                      <CircleCheck size={19} aria-hidden="true" />
                      <span>{notification.message}</span>
                    </>
                  )}
                </div>
                {notification?.undo && (
                  <button
                    className="button inline undo-feedback"
                    aria-disabled={undoing || undefined}
                    onClick={() => void undo()}
                  >
                    <Undo2 size={17} aria-hidden="true" /> {undoing ? t('Desfazendo…') : t('Desfazer')}
                  </button>
                )}
                {notification && (
                  <button
                    className="icon-button close-feedback"
                    aria-label={t('Dispensar confirmação')}
                    onClick={() => {
                      setNotification(null);
                      heading.current?.focus({ preventScroll: true });
                    }}
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
              {actionError && (
                <div className="feedback error" role="alert">
                  <CircleAlert size={19} aria-hidden="true" />
                  <span>{actionError}</span>
                  <button
                    className="icon-button"
                    aria-label={t('Fechar erro')}
                    onClick={() => setActionError(null)}
                  >
                    <X size={16} />
                  </button>
                </div>
              )}
              {loadError && (
                <div className="feedback error" role="alert">
                  <CircleAlert size={19} aria-hidden="true" />
                  <span>{explain(loadError, t)}</span>
                  <button
                    className="button"
                    onClick={() => {
                      setLoadError(null);
                      void reload();
                    }}
                  >
                    <RefreshCw size={17} /> {t('Tentar de novo')}
                  </button>
                </div>
              )}
            </div>
            {!data && !loadError && (
              <p className="quiet" role="status">
                {t('Carregando sua rotina…')}
              </p>
            )}
            <div className="page" key={page}>
              {data && page === 'evolucao' && <Progress data={data} />}
              {data && page === 'hoje' && (
                <Today
                  onUndo={(habit) => open({ kind: 'remove', habit, entry: habit.todayEntry! })}
                  data={data}
                  busy={busy}
                  onNew={() => open({ kind: 'habit' })}
                  onRecord={(habit) => void record(habit)}
                  onAction={habitAction}
                  onHistory={(habit) => {
                    setHistoryHabit(habit.id);
                    location.hash = 'historico';
                  }}
                />
              )}
              {data && page === 'historico' && (
                <History
                  data={data}
                  habitId={historyHabit}
                  onPick={setHistoryHabit}
                  revision={revision}
                  onRemove={(habit, entry) => open({ kind: 'remove', habit, entry })}
                />
              )}
              {data && page === 'organizar' && (
                <>
                  <Settings
                    data={data}
                    prefs={prefs}
                    update={(next) => {
                      if (next.language !== prefs.language) {
                        setActionError(null);
                        setNotification(null);
                      }
                      changePrefs(next);
                    }}
                    refresh={reload}
                  />
                  <Organize
                    data={data}
                    onEdit={open}
                    restoring={busy}
                    exporting={exporting}
                    onRestore={(habit) => void restore(habit)}
                    onBackup={() => void download()}
                  />
                </>
              )}
            </div>
          </main>
          {data && editor && (
            <Editor
              state={editor}
              data={data}
              onClose={close}
              onSaved={(feedback) => {
                setEditor(null);
                void changed(feedback, true);
              }}
            />
          )}
        </div>
      </MotionConfig>
    </I18nContext.Provider>
  );
}
