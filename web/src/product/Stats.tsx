import { useI18n } from '../lib/i18n';
import { useState } from 'react';
import { motion } from 'motion/react';
import { Activity, ArrowUpRight, BarChart3, ChartSpline, Check, Flame, Medal, Trophy, Zap } from 'lucide-react';
import { addDays, dayObject } from '../lib/date';
import { enabled, level, xp } from './pulse';
import type { Overview } from '../api/client';

export function Meter({ value }: { value: number }) {
  return (
    <span className="meter">
      <motion.span
        initial={{ width: 0 }}
        animate={{ width: Math.min(100, value * 100) + '%' }}
        transition={{ type: 'spring', stiffness: 90, damping: 19 }}
      />
    </span>
  );
}
export function Ring({ done, total }: { done: number; total: number }) {
  const progress = total ? done / total : 0;
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120" aria-hidden="true" fill="none">
        <circle cx="60" cy="60" r="56" stroke="var(--control)" strokeWidth="3" strokeDasharray="1 4.864" />
        <circle cx="60" cy="60" r="46" stroke="var(--line)" strokeWidth="9" />
        <motion.circle
          transform="rotate(-90 60 60)"
          cx="60"
          cy="60"
          r="46"
          stroke="var(--gold)"
          strokeWidth="9"
          strokeLinecap={done ? 'round' : 'butt'}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: progress }}
          transition={{ duration: 0.85, ease: [0.2, 0.8, 0.25, 1] }}
        />
      </svg>
      <strong key={done}>
        {Math.round(progress * 100)}
        <small>%</small>
      </strong>
    </div>
  );
}
export function Chart({ data, initial = 7 }: { data: Overview; initial?: number }) {
  const { t, humanDate, weekdays } = useI18n();
  const [length, setLength] = useState(initial);
  const [bars, setBars] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const days = Array.from({ length }, (_, i) => addDays(data.today, i + 1 - length));
  const values = days.map((d) => data.habits.filter((h) => h.recent.includes(d)).length);
  const peak = Math.max(1, ...values);
  const points = values.map((n, i) => [((i + 0.5) * 300) / length, 99 - (n * 91) / peak]);
  const path = 'M' + points.map(([x, y]) => x + ',' + y).join(' L');
  const index = hover ?? length - 1;
  const sum = values.reduce((a, b) => a + b, 0);
  const options = initial === 7 ? [7, 14] : [14, 28];
  return (
    <section className="card chart">
      <div className="spread">
        <h3>{t('Atividade')}</h3>
        <div className="flex">
          {options.map((n) => (
            <button
              className="mini"
              key={n}
              aria-pressed={length === n}
              onClick={() => {
                setLength(n);
                setHover(null);
              }}
            >
              {n}D
            </button>
          ))}
          <button
            className="mini"
            aria-label={bars ? t('Ver linha') : t('Ver barras')}
            onClick={() => setBars(!bars)}
          >
            {bars ? <ChartSpline size={17} /> : <BarChart3 size={17} />}
          </button>
        </div>
      </div>
      <p className="quiet">
        {hover == null
          ? sum + ' ' + t(sum === 1 ? 'conclusão em' : 'conclusões em') + ' ' + length + ' ' + t('dias')
          : humanDate(days[index]) +
            ' · ' +
            values[index] +
            ' ' +
            t(values[index] === 1 ? 'concluído' : 'concluídos')}
      </p>
      <div className="plot" key={length + String(bars)} onMouseLeave={() => setHover(null)}>
        {!bars && (
          <svg viewBox="0 0 300 105" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="fade" x2="0" y2="1">
                <stop stopColor="var(--gold)" stopOpacity=".35" />
                <stop offset="1" stopColor="var(--gold)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={path + ' L' + points.at(-1)![0] + ',105 L' + points[0][0] + ',105Z'} fill="url(#fade)" />
            <motion.path
              d={path}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.8 }}
              fill="none"
              stroke="var(--gold)"
              strokeWidth="2.4"
              vectorEffect="non-scaling-stroke"
            />
            <circle cx={points[index][0]} cy={points[index][1]} r="3" fill="var(--text)" />
          </svg>
        )}
        {days.map((day, i) => (
          <button
            key={day}
            aria-label={humanDate(day) + ', ' + values[i] + ' ' + t(values[i] === 1 ? 'conclusão' : 'conclusões')}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            onClick={() => setHover(i)}
            data-current={i === index}
          >
            {bars && (
              <motion.i
                initial={{ height: 0 }}
                animate={{ height: (values[i] / peak) * 95 + '%' }}
                transition={{ delay: i * 0.025, type: 'spring', stiffness: 110, damping: 17 }}
              />
            )}
            <span>
              {length === 7
                ? weekdays[(dayObject(day).getDay() + 6) % 7].slice(0, 3)
                : i % Math.ceil(length / 7) === 0
                  ? day.slice(-2)
                  : ''}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
export function Summary({ data }: { data: Overview }) {
  const { t, days } = useI18n();
  const active = enabled(data.habits, data.today);
  const done = active.filter((h) => h.doneToday).length;
  const best = Math.max(0, ...active.map((h) => h.streak));
  return (
    <aside className="summary">
      <section className="card daily">
        <div className="spread">
          <span className="eyebrow">
            <Activity size={16} /> {t('PULSO DO DIA')}
          </span>
          <a href="#evolucao" aria-label={t('Ver evolução')}>
            <ArrowUpRight size={21} />
          </a>
        </div>
        <div className="score">
          <Ring done={done} total={active.length} />
          <div>
            <h2 key={done}>
              {done}
              <em> / {active.length}</em>
            </h2>
            <p>{t('Hábitos concluídos')}</p>
          </div>
        </div>
        <div className="spread best">
          <span className="flex">
            <Flame size={17} />
            {t('Maior sequência ativa')}
          </span>
          <strong>
            {best} {days(best)}
          </strong>
        </div>
      </section>
      <Chart data={data} />
      <a className="card trophy spread" href="#evolucao">
        <span className="flex">
          <Trophy size={19} />
          {t('Ver conquistas')}
        </span>
        <ArrowUpRight size={18} />
      </a>
    </aside>
  );
}

export function Progress({ data }: { data: Overview }) {
  const points = xp(data.habits);
  const active = enabled(data.habits, data.today);
  const complete = active.filter((h) => h.weekCount >= h.daysPerWeek).length;
  const best = Math.max(0, ...data.habits.map((h) => h.streak));
  const { t, days, shortDate, numberText } = useI18n();
  const badges: [string, string, boolean][] = [
    [t('Largada'), t('Conclua seu primeiro hábito'), points >= 10],
    [t('Em ritmo'), t('3 dias seguidos em um hábito'), best >= 3],
    [t('No alvo'), t('Bata uma meta nesta semana'), complete > 0],
    [t('Centena'), t('Chegue a 100 XP'), points >= 100],
    [t('Imparável'), t('7 dias seguidos em um hábito'), best >= 7],
    [t('Alta voltagem'), t('Chegue a 1.000 XP'), points >= 1000],
  ];
  return (
    <div className="progress-grid">
      <section className="card review">
        <span className="eyebrow">
          <Activity size={16} /> {shortDate(data.week.start)} — {shortDate(data.week.end)}
        </span>
        <h2>{t('Revisão semanal')}</h2>
        <p className="quiet">
          {complete} {t('de')} {active.length} {t('metas atingidas · Hábitos ativos')}
        </p>
        {active.map((h) => (
          <article key={h.id}>
            <div className="spread">
              <b>{h.name}</b>
              <span className="flex">
                {h.weekCount >= h.daysPerWeek && <Check size={16} />}
                {h.weekCount} / {h.daysPerWeek} {days(h.daysPerWeek)}
              </span>
            </div>
            <Meter value={h.weekCount / h.daysPerWeek} />
          </article>
        ))}
        <a href="#hoje" className="button inline">
          {t('Voltar para Hoje')} <ArrowUpRight size={16} />
        </a>
      </section>
      <div className="stack">
        <section className="card review">
          <span className="eyebrow">
            <Zap size={16} /> {numberText(points)} XP
          </span>
          <h2>
            {t('Nível')} {level(points)}
          </h2>
          <Meter value={(points % 100) / 100} />
          <p className="quiet">
            {t('Faltam')} {100 - (points % 100)}{' '}
            {t('XP para subir de nível. Cada hábito concluído vale 10 XP por dia.')}
          </p>
        </section>
        <Chart data={data} initial={14} />
      </div>
      <section className="card review achievements">
        <h2>{t('Conquistas')}</h2>
        <p className="quiet">
          {t('Os selos refletem seu progresso atual, incluindo sequências e metas da semana.')}
        </p>
        <div>
          {badges.map(([name, desc, ok], i) => (
            <motion.article
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06 * i }}
              key={name}
              data-earned={ok}
            >
              <Medal size={32} />
              <b>{name}</b>
              <small>{desc}</small>
              <span>{ok ? t('Conquistado') : t('Em progresso')}</span>
            </motion.article>
          ))}
        </div>
      </section>
    </div>
  );
}
