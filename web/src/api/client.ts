import type { Translator } from '../lib/i18n';
export type Category = { id: number; name: string; color: string };
import { offlineOverview, storeOverview, flushQueue, enqueue, dropQueue } from './offline';
export type HabitInput = {
  period?: string;
  icon?: string;
  reminder?: string | null;
  goal?: number | null;
  unit?: string | null;
  name: string;
  categoryId: number;
  daysPerWeek: number;
};
export type Habit = HabitInput & {
  id: number;
  active: boolean;
  categoryName: string;
  color: string;
  vacations: [string, string][];
  recent: string[];
  streak: number;
  completedDays: number;
  todayEntry?: Entry;
  weekDates: string[];
  weekCount: number;
  totalCommits: number;
  lastDate: string | null;
  doneToday: boolean;
};
export type Overview = {
  offline?: boolean;
  pending?: number;
  syncError?: number;
  today: string;
  week: { start: string; end: string };
  categories: Category[];
  habits: Habit[];
};
export type Entry = {
  amount?: number | null;
  unit?: string | null;
  target?: number | null;
  id: number;
  date: string;
  message: string | null;
};
export type Day = { date: string; level: number; total: number };
export type GraphResponse = { year: number; weeks: (Day | null)[][]; category: Category };
export type CommitResponse = {
  updated?: boolean;
  queued?: boolean;
  created: boolean;
  entryId: number;
  date: string;
};

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(detail?.error ?? 'O HabitHub não conseguiu completar a ação.', response.status);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export const api = {
  overview: async (signal?: AbortSignal): Promise<Overview> => {
    try {
      const syncError = await flushQueue((id, input) => request('/habits/' + id + '/commit', 'POST', input));
      const data = await request<Overview>('/overview', 'GET', undefined, signal);
      storeOverview(data);
      return { ...data, syncError };
    } catch (error) {
      if (signal?.aborted || !(error instanceof TypeError)) throw error;
      return offlineOverview();
    }
  },
  vacation: (ids: number[], end: string | null) => request('/vacation', 'POST', { ids, end }),
  order: (ids: number[]) => request('/order', 'POST', ids),
  restore: (backup: unknown, confirm: boolean) =>
    request<{ categories: number; habits: number; entries: number }>('/restore', 'POST', { backup, confirm }),
  createCategory: (input: Omit<Category, 'id'>) => request<Category>('/categories', 'POST', input),
  updateCategory: (id: number, input: Omit<Category, 'id'>) =>
    request<Category>(`/categories/${id}`, 'PATCH', input),
  deleteCategory: (id: number) => request<void>(`/categories/${id}`, 'DELETE'),
  createHabit: (input: HabitInput) => request<Habit>(`/habits`, 'POST', input),
  updateHabit: (id: number, input: Partial<HabitInput & { active: boolean }>) =>
    request<Habit>(`/habits/${id}`, 'PATCH', input),
  record: async (
    id: number,
    input: { date?: string; message?: string; amount?: number },
  ): Promise<CommitResponse> => {
    try {
      return await request<CommitResponse>('/habits/' + id + '/commit', 'POST', input);
    } catch (error) {
      if (!(error instanceof TypeError) || location.protocol === 'habithub:') throw error;
      return enqueue(id, input);
    }
  },
  removeEntry: (habitId: number, id: number) =>
    id < 0 ? dropQueue(id) : request<void>('/habits/' + habitId + '/entries/' + id, 'DELETE'),
  month: (id: number, month: string, signal: AbortSignal) =>
    request<{ month: string; entries: Entry[] }>(`/habits/${id}/history?month=${month}`, 'GET', undefined, signal),
  graph: (id: number, year: number, signal: AbortSignal) =>
    request<GraphResponse>(`/categories/${id}/graph?year=${year}`, 'GET', undefined, signal),
  backup: () => request<unknown>('/backup'),
};

export function explain(error: unknown, t: Translator) {
  if (!(error instanceof ApiError))
    return t('Não foi possível conectar. Confira se o HabitHub está rodando e tente de novo.');
  return t.apiError(error.message);
}
