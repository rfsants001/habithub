import { useI18n } from '../lib/i18n';
import { createElement, useState, useEffect, useRef } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { Check, Ellipsis, Flame, Plus, Target, Timer, Undo2, Palmtree, AlarmClock } from 'lucide-react';
import type { Habit, Overview } from '../api/client';

import { iconFor, enabled, periods, ready, vacation } from './pulse';
import { Meter, Summary } from './Stats';

export type HabitAction = 'edit' | 'backdate' | 'archive' | 'amount';
type Props = {
  data: Overview;
  busy: ReadonlySet<number>;
  onNew: () => void;
  onRecord: (habit: Habit) => void;
  onAction: (habit: Habit, action: HabitAction) => void;
  onHistory: (habit: Habit) => void;
  onUndo: (habit: Habit) => void;
};
const filters = { all: 'Todos', morning: 'Manhã', afternoon: 'Tarde', night: 'Noite', any: 'Livre' } as const;
const spring = { type: 'spring', stiffness: 340, damping: 31 } as const;

export function Today(props: Props) {
  const { t, humanDate } = useI18n();
  const { data, onNew } = props;
  const active = enabled(data.habits, data.today);
  const paused = data.habits.filter((h) => h.active && vacation(h, data.today));
  const [filter, setFilter] = useState('all');
  const visible = active.filter((h) => filter === 'all' || filter === h.period);
  const remaining = visible.filter((h) => !ready(h));
  const completed = visible.filter(ready);
  const focus = useRef<number | null>(null);
  useEffect(() => {
    if (focus.current !== null) {
      const item = document.querySelector<HTMLElement>('[data-habit="' + focus.current + '"] .habit-link');
      if (item && !document.querySelector('dialog[open]')) item.focus({ preventScroll: true });
      focus.current = null;
    }
  }, [data]);
  function mark(h: Habit) {
    const next = remaining[remaining.indexOf(h) + 1] ?? remaining.find((item) => item.id !== h.id);
    focus.current = next?.id ?? h.id;
    props.onRecord(h);
  }
  return (
    <div className="dashboard">
      <div className="routine">
        {!active.length ? (
          <section className="empty card">
            <span className="empty-icon">
              <Target size={26} />
            </span>
            <h2>
              {paused.length
                ? t('Rotina em pausa')
                : data.habits.length
                  ? t('Nenhum hábito ativo')
                  : t('Qual é seu primeiro hábito?')}
            </h2>
            <p>
              {!data.habits.length
                ? t('Comece com algo simples, como ler duas páginas ou caminhar por dez minutos.')
                : t('Você pode retomar seus hábitos em Organizar.')}
            </p>
            <button className="button primary" onClick={onNew}>
              <Plus size={18} /> {t('Criar hábito')}
            </button>
          </section>
        ) : (
          <LayoutGroup>
            <div className="filters" role="group" aria-label={t('Período do dia')}>
              {Object.entries(filters).map(([id, label]) => (
                <button key={id} aria-pressed={id === filter} onClick={() => setFilter(id)}>
                  {filter === id && <motion.i layoutId="filter" transition={spring} />}
                  <span>{t(label)}</span>
                </button>
              ))}
            </div>
            {visible.length === 0 ? (
              <p className="quiet">
                {t('Nenhum hábito neste período.')}{' '}
                <button className="button inline" onClick={() => setFilter('all')}>
                  {t('Ver todos')}
                </button>
              </p>
            ) : (
              [
                { title: t('Para fazer'), items: remaining },
                { title: t('Em dia'), items: completed },
              ].map(
                (group, index) =>
                  (index === 0 || group.items.length > 0) && (
                    <motion.section
                      layout="position"
                      transition={spring}
                      className="habit-section"
                      key={group.title}
                    >
                      <div className="section-title">
                        <h2>{group.title}</h2>
                        <span>{group.items.length}</span>
                      </div>
                      {!group.items.length ? (
                        <div className="finish">
                          <Check />
                          {t('Tudo em dia por aqui!')}
                        </div>
                      ) : (
                        <ul className="habit-list" role="list">
                          <AnimatePresence initial={false} mode="popLayout">
                            {group.items.map((h, i) => (
                              <motion.li
                                layout="position"
                                layoutId={'row' + h.id}
                                key={h.id}
                                data-habit={h.id}
                                data-done={h.doneToday}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.96 }}
                                transition={{
                                  layout: spring,
                                  opacity: { duration: 0.16 },
                                  y: { delay: Math.min(0.25, i * 0.04) },
                                }}
                                className="habit-row card"
                              >
                                <Row {...props} habit={h} onRecord={mark} />
                              </motion.li>
                            ))}
                          </AnimatePresence>
                        </ul>
                      )}
                    </motion.section>
                  ),
              )
            )}
          </LayoutGroup>
        )}
        {!!paused.length && (
          <section className="habit-section">
            <div className="section-title">
              <h2>{t('Em férias')}</h2>
            </div>
            {paused.map((h) => (
              <a className="card paused flex" key={h.id} href="#organizar">
                <Palmtree size={18} />
                {h.name} {t('· até')} {humanDate(vacation(h, data.today)!)}
              </a>
            ))}
          </section>
        )}
      </div>
      <Summary data={data} />
    </div>
  );
}

function Row({ habit: h, busy, onRecord, onHistory, onAction, onUndo }: Props & { habit: Habit }) {
  const { t, days, numberText, timeText } = useI18n();
  const target = h.todayEntry?.target ?? h.goal;
  const extra = h.daysPerWeek < 7 && h.weekCount >= h.daysPerWeek;
  const amount = h.todayEntry?.amount ?? 0;
  const menu = useRef<HTMLDetailsElement>(null);
  function close() {
    if (menu.current) menu.current.open = false;
  }
  function pick(action: HabitAction) {
    close();
    menu.current?.querySelector('summary')?.focus();
    onAction(h, action);
  }
  return (
    <>
      <span className="habit-indicator" style={{ '--tint': h.color } as React.CSSProperties}>
        {createElement(iconFor(h), { size: 23 })}
      </span>
      <div className="habit-copy">
        <button
          className="habit-link"
          onClick={() => onHistory(h)}
          aria-label={t('Ver histórico de') + ' ' + h.name}
        >
          {h.name}
        </button>
        <div className="meta">
          <span>{h.categoryName}</span>
          <span className="meta-detail">
            <i />
            {h.daysPerWeek === 7 ? (
              t('Diário')
            ) : (
              <span>
                {h.weekCount}/{h.daysPerWeek} {days(h.daysPerWeek)}
                <span className="week-suffix"> {t('na semana')}</span>
              </span>
            )}
          </span>
          {h.period !== 'any' && (
            <span className="meta-detail">
              <i />
              {t(periods[h.period as keyof typeof periods] ?? periods.any)}
            </span>
          )}
          {h.reminder && (
            <span className="flex">
              <AlarmClock size={13} />
              {timeText(h.reminder)}
            </span>
          )}
        </div>
        {target && (
          <div className="quantity">
            <Meter value={amount / target} />
            {numberText(amount)} / {numberText(target)} {h.todayEntry?.unit ?? h.unit}
          </div>
        )}
      </div>
      {h.streak > 0 && (
        <span
          className="streak"
          title={t('Dias consecutivos')}
          aria-label={h.streak + ' ' + t(h.streak === 1 ? 'dia consecutivo' : 'dias consecutivos')}
        >
          <Flame size={16} />
          {h.streak}
        </span>
      )}
      <div className="habit-actions">
        {h.doneToday ? (
          <span className="done-label">
            <Check size={18} />
            {t('Feito hoje')}
          </span>
        ) : (
          <motion.button
            whileTap={{ scale: 0.92 }}
            whileHover={{ scale: 1.035 }}
            className="button mark"
            disabled={busy.has(h.id)}
            onClick={() => (target ? onAction(h, 'amount') : onRecord(h))}
            aria-label={
              (target
                ? t('Registrar quantidade de') + ' '
                : extra
                  ? t('Registrar dia extra de') + ' '
                  : t('Concluir') + ' ') + h.name
            }
          >
            {target ? <Timer size={17} /> : extra ? <Plus size={17} /> : <Check size={17} />}
            {busy.has(h.id) ? t('Salvando…') : target ? t('Registrar') : extra ? t('Dia extra') : t('Concluir')}
          </motion.button>
        )}
        <details
          className="row-menu"
          ref={menu}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) close();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              close();
              menu.current?.querySelector('summary')?.focus();
            }
          }}
        >
          <summary className="icon-button" aria-label={t('Opções de') + ' ' + h.name}>
            <Ellipsis size={21} />
          </summary>
          <div className="menu-pop">
            {h.todayEntry && (
              <button
                onClick={() => {
                  close();
                  onUndo(h);
                }}
              >
                <Undo2 size={15} /> {t('Remover registro de hoje')}
              </button>
            )}
            <button onClick={() => pick('edit')}>{t('Editar hábito')}</button>
            <button onClick={() => pick('backdate')}>{t('Registrar em outra data')}</button>
            <button onClick={() => pick('archive')}>{t('Arquivar hábito')}</button>
          </div>
        </details>
      </div>
    </>
  );
}
