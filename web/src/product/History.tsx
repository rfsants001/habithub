import { useI18n } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, History as HistoryIcon, Trash2 } from 'lucide-react';
import { api, explain, type Entry, type GraphResponse, type Habit, type Overview } from '../api/client';
import { dayObject, moveMonth } from '../lib/date';

type Result<T> = { key: string; data: T; stale?: boolean } | { key: string; error: string };

export function History({
  data,
  habitId,
  onPick,
  revision,
  onRemove,
}: {
  data: Overview;
  habitId: number | null;
  onPick: (id: number) => void;
  revision: number;
  onRemove: (habit: Habit, entry: Entry) => void;
}) {
  const { t, humanDate, longDate, monthLabel, numberText } = useI18n();
  const selected = data.habits.find((habit) => habit.id === habitId) ?? data.habits[0];
  const currentMonth = data.today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [day, setDay] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result<Entry[]> | null>(null);
  const id = selected?.id;
  const key = `${id}/${month}/${retry}`;
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    api.month(id, month, controller.signal).then(
      (response) => {
        if (!controller.signal.aborted) setResult({ key, data: response.entries });
      },
      (error) => {
        if (!controller.signal.aborted)
          setResult((old) =>
            old?.key === key && 'data' in old ? { ...old, stale: true } : { key, error: explain(error, t) },
          );
      },
    );
    return () => controller.abort();
  }, [id, month, key, revision, t]);
  const current = result?.key === key ? result : null;
  const entries = current && 'data' in current ? current.data : null;
  const grouped = new Map<string, Entry[]>();
  for (const entry of entries ?? []) grouped.set(entry.date, [...(grouped.get(entry.date) ?? []), entry]);
  const selectedEntries = day ? grouped.get(day) : undefined;
  const changeMonth = (amount: number) => {
    setDay(null);
    setMonth(moveMonth(month, amount));
  };
  return (
    <>
      {!selected ? (
        <section className="empty card">
          <span className="empty-icon">
            <HistoryIcon size={24} />
          </span>
          <h2>{t('Seu histórico começa aqui')}</h2>
          <p>{t('Crie e marque um hábito para acompanhar os dias em que você o fez.')}</p>
        </section>
      ) : (
        <section className="history-card card" aria-labelledby="habit-calendar">
          <div className="panel-top">
            <div>
              <span className="eyebrow">
                <CalendarDays size={16} /> {t('POR HÁBITO')}
              </span>
              <h2 id="habit-calendar">{t('Calendário mensal')}</h2>
            </div>
            <div className="field compact">
              <label htmlFor="history-habit">{t('Hábito')}</label>
              <select
                id="history-habit"
                value={selected.id}
                onChange={(event) => {
                  onPick(Number(event.target.value));
                  setDay(null);
                }}
              >
                {data.habits.map((habit) => (
                  <option key={habit.id} value={habit.id}>
                    {habit.name}
                    {habit.active ? '' : ' ' + t('(arquivado)')}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="calendar-nav">
            <button
              className="icon-button"
              aria-label={t('Mês anterior')}
              disabled={month === '1900-01'}
              onClick={() => changeMonth(-1)}
            >
              <ChevronLeft size={20} />
            </button>
            <h3>{monthLabel(month)}</h3>
            <button
              className="icon-button"
              aria-label={t('Próximo mês')}
              disabled={month >= currentMonth}
              onClick={() => changeMonth(1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          {!current ? (
            <p className="quiet" role="status">
              {t('Carregando os registros…')}
            </p>
          ) : 'error' in current ? (
            <div role="alert" className="feedback error">
              <p>{current.error}</p>
              <button className="button" onClick={() => setRetry((n) => n + 1)}>
                {t('Tentar novamente')}
              </button>
            </div>
          ) : (
            <>
              {current.stale && <p role="status">{t('Sem atualização. Exibindo a última consulta.')}</p>}
              <MonthTable
                key={month}
                month={month}
                today={data.today}
                grouped={grouped}
                selection={day}
                onPick={setDay}
              />
              <p className="quiet calendar-summary">
                {grouped.size === 1 ? t('1 dia com registro') : grouped.size + ' ' + t('dias com registro')}{' '}
                {t('neste mês.')} {grouped.size > 0 && t('Selecione um dia marcado para ver os detalhes.')}
              </p>
              {selectedEntries && day && (
                <div className="day-panel" aria-label={t('Registros de') + ' ' + longDate(day)}>
                  <h3>{longDate(day)}</h3>
                  <ul>
                    {selectedEntries.map((entry, index) => (
                      <li key={entry.id}>
                        <span>
                          {entry.target
                            ? numberText(entry.amount) +
                              ' / ' +
                              numberText(entry.target) +
                              ' ' +
                              entry.unit +
                              ' · '
                            : ''}
                          {entry.message || t('Sem nota')}
                        </span>
                        <button
                          className="icon-button"
                          onClick={() => onRemove(selected, entry)}
                          aria-label={
                            t('Remover registro') + ' ' + (index + 1) + ' ' + t('na data') + ' ' + humanDate(day)
                          }
                        >
                          <Trash2 size={17} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      )}
      {data.categories.length > 0 && <YearGraph data={data} revision={revision} />}
    </>
  );
}

function MonthTable({
  month,
  today,
  grouped,
  selection,
  onPick,
}: {
  month: string;
  today: string;
  grouped: Map<string, Entry[]>;
  selection: string | null;
  onPick: (date: string | null) => void;
}) {
  const { t, weekdays, fullWeekdays, monthLabel, checkIns } = useI18n();
  const first = dayObject(`${month}-01`);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return (
    <table className="calendar">
      <caption className="visually-hidden">
        {t('Registros de')} {monthLabel(month)}
      </caption>
      <thead>
        <tr>
          {weekdays.map((label, i) => (
            <th key={label} scope="col">
              <span aria-hidden="true">{label}</span>
              <span className="visually-hidden">{fullWeekdays[i]}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: Math.ceil((days + offset) / 7) }, (_, week) => (
          <tr key={week}>
            {weekdays.map((_, wd) => {
              const number = 1 + week * 7 + wd - offset;
              if (number < 1 || number > days) return <td key={wd} />;
              const date = `${month}-${String(number).padStart(2, '0')}`;
              const count = grouped.get(date)?.length ?? 0;
              const label = `${number}${date === today ? t(', hoje') : ''}, ${count === 1 ? t('1 registro') : count > 1 ? count + ' ' + checkIns(count) : date > today ? t('dia futuro') : t('sem registro')}`;
              return (
                <td key={wd} data-today={date === today || undefined} data-future={date > today || undefined}>
                  {count ? (
                    <button
                      type="button"
                      aria-label={label}
                      aria-pressed={date === selection}
                      onClick={() => onPick(date === selection ? null : date)}
                    >
                      {number}
                      <span aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="calendar-day">
                      <span aria-hidden="true">{number}</span>
                      <span className="visually-hidden">{label}</span>
                    </span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function YearGraph({ data, revision }: { data: Overview; revision: number }) {
  const { t } = useI18n();
  const currentYear = Number(data.today.slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [categoryId, setCategoryId] = useState(data.categories[0]?.id);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Result<GraphResponse> | null>(null);
  const category = data.categories.find((item) => item.id === categoryId) ?? data.categories[0];
  const id = category.id;
  const key = `${id}/${year}/${retry}`;
  useEffect(() => {
    const controller = new AbortController();
    api.graph(id, year, controller.signal).then(
      (graph) => {
        if (!controller.signal.aborted) setResult({ key, data: graph });
      },
      (error) => {
        if (!controller.signal.aborted)
          setResult((old) =>
            old?.key === key && 'data' in old ? { ...old, stale: true } : { key, error: explain(error, t) },
          );
      },
    );
    return () => controller.abort();
  }, [id, year, key, revision, t]);
  const current = result?.key === key ? result : null;
  return (
    <section className="history-card card" aria-labelledby="annual-history">
      <div className="panel-top">
        <div>
          <span className="eyebrow">{t('POR CATEGORIA')}</span>
          <h2 id="annual-history">{t('Mapa do ano')}</h2>
        </div>
        <div className="field compact">
          <label htmlFor="history-category">{t('Categoria')}</label>
          <select id="history-category" value={id} onChange={(event) => setCategoryId(Number(event.target.value))}>
            {data.categories.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="calendar-nav">
        <button
          className="icon-button"
          aria-label={t('Ano anterior')}
          disabled={year <= 1900}
          onClick={() => setYear((n) => n - 1)}
        >
          <ChevronLeft size={20} />
        </button>
        <h3>{year}</h3>
        <button
          className="icon-button"
          aria-label={t('Próximo ano')}
          disabled={year >= currentYear}
          onClick={() => setYear((n) => n + 1)}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      {!current ? (
        <p className="quiet" role="status">
          {t('Carregando o mapa…')}
        </p>
      ) : 'error' in current ? (
        <div role="alert" className="feedback error">
          <p>{current.error}</p>
          <button className="button" onClick={() => setRetry((n) => n + 1)}>
            {t('Tentar novamente')}
          </button>
        </div>
      ) : (
        <>
          {current.stale && <p role="status">{t('Exibindo a última consulta.')}</p>}
          <Heatmap key={key} graph={current.data} today={data.today} />
        </>
      )}
    </section>
  );
}

function Heatmap({ graph, today }: { graph: GraphResponse; today: string }) {
  const { t, monthLabel, monthShort } = useI18n();
  const recorded = graph.weeks.flat().filter((day) => day && day.total > 0);
  const byMonth = new Map<string, { days: number; records: number }>();
  for (const day of recorded) {
    if (!day) continue;
    const month = day.date.slice(0, 7);
    const counts = byMonth.get(month) ?? { days: 0, records: 0 };
    byMonth.set(month, { days: counts.days + 1, records: counts.records + day.total });
  }
  const labels = graph.weeks
    .map((week) => week.find((day) => day?.date.endsWith('-01'))?.date)
    .map((date) => date?.slice(5, 7));

  return (
    <>
      <div
        className="heat-scroll"
        tabIndex={0}
        role="region"
        aria-label={t('Mapa anual rolável. Os dados também estão no resumo mensal abaixo.')}
      >
        <div
          className="heatmap"
          aria-hidden="true"
          style={{ '--columns': graph.weeks.length, '--heat-color': graph.category.color } as React.CSSProperties}
        >
          <div className="heat-labels">
            {labels.map((m, index) => (
              <span key={index}>{m && monthShort[Number(m) - 1]}</span>
            ))}
          </div>
          <div className="heat-grid">
            {graph.weeks.flat().map((day, index) => (
              <span
                key={index}
                data-level={day && day.date <= today ? day.level : undefined}
                data-today={day?.date === today || undefined}
              />
            ))}
          </div>
        </div>
      </div>
      <p className="quiet calendar-summary">
        {recorded.length === 1 ? t('1 dia com registro') : recorded.length + ' ' + t('dias com registro')}{' '}
        {t('em')} {graph.year}
        {t('. Tons mais intensos indicam mais registros.')}
      </p>
      <details className="monthly-summary">
        <summary>{t('Ver números por mês')}</summary>
        {byMonth.size ? (
          <table>
            <caption className="visually-hidden">
              {t('Resumo de')} {graph.category.name} {t('em')} {graph.year}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t('Mês')}</th>
                <th scope="col">{t('Dias')}</th>
                <th scope="col">{t('Registros')}</th>
              </tr>
            </thead>
            <tbody>
              {[...byMonth].map(([month, counts]) => (
                <tr key={month}>
                  <th scope="row">{monthLabel(month)}</th>
                  <td>{counts.days}</td>
                  <td>{counts.records}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="quiet">{t('Nenhum registro neste ano.')}</p>
        )}
      </details>
    </>
  );
}
