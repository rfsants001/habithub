import type { Overview } from './client';
import { addDays, formatDate } from '../lib/date';

const cache = 'pulse.overview.v1';
const prefix = 'pulse.queue.';
type Task = { key: number; id: number; input: { date: string; message?: string; amount?: number } };
function tasks(): Task[] {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(prefix))
    .map((k) => JSON.parse(localStorage.getItem(k)!))
    .sort((a, b) => b.key - a.key);
}
export function storeOverview(data: Overview) {
  if (location.protocol === 'habithub:') return;
  try {
    localStorage.setItem(cache, JSON.stringify(data));
  } catch {
    /* Storage can be disabled. */
  }
}
export function enqueue(id: number, input: Task['input'] | (Omit<Task['input'], 'date'> & { date?: string })) {
  const day = input.date ?? formatDate(new Date());
  const key = -Date.now() * 1000 - Math.floor(Math.random() * 1000);
  localStorage.setItem(prefix + key, JSON.stringify({ id, key, input: { ...input, date: day } }));
  return { created: true, queued: true, entryId: key, date: day };
}
export async function dropQueue(key: number) {
  localStorage.removeItem(prefix + key);
}
export async function flushQueue(send: (id: number, input: Task['input']) => Promise<unknown>) {
  if (location.protocol === 'habithub:') return;
  let failed = 0;
  let queue: Task[];
  try {
    queue = tasks();
  } catch {
    return;
  }
  for (const task of queue) {
    try {
      await send(task.id, task.input);
      await dropQueue(task.key);
    } catch (error) {
      if (error instanceof TypeError) throw error;
      failed++;
    }
  }
  if (failed) return failed + ' registro(s) aguardando envio. Confira férias e hábitos arquivados.';
}
export function offlineOverview(): Overview {
  const cached = localStorage.getItem(cache);
  if (!cached) throw new Error('Sem conexão');
  const data: Overview = JSON.parse(cached);
  const queue = tasks();
  const now = new Date();
  const today = formatDate(now);
  const start = addDays(today, -((now.getDay() + 6) % 7));
  for (const h of data.habits) {
    if (today !== data.today) delete h.todayEntry;
    for (const task of queue.filter((t) => t.id === h.id)) {
      const { date, amount } = task.input;
      const target = date === today ? (h.todayEntry?.target ?? h.goal) : h.goal;
      if (date === today)
        h.todayEntry = {
          id: task.key,
          date,
          message: null,
          amount: amount ?? target,
          target,
          unit: h.todayEntry?.unit ?? h.unit,
        };
      if (!h.recent.includes(date) && (!target || (amount ?? target) >= target)) {
        h.recent.push(date);
        h.completedDays++;
        if (date === today)
          h.streak = (data.today === today || h.recent.includes(addDays(date, -1)) ? h.streak : 0) + 1;
      }
    }
    h.weekDates = h.recent.filter((d) => d >= start && d <= today);
    h.weekCount = h.weekDates.length;
    h.doneToday = h.weekDates.includes(today);
  }
  return { ...data, today, week: { start, end: addDays(start, 6) }, offline: true, pending: queue.length };
}
