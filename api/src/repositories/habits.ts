import { eq, asc, max } from "drizzle-orm";
import { db } from "../db/client";
import { today, weekBounds, formatDate } from "../db/date";
import { habits, categories, entries } from "../db/schema";
import type { CreateHabit, UpdateHabit } from "./../schemas/habit";

export const habitsRepository = {
  list: ({ includeArchived = false } = {}) => {
    const currentDate = today();
    const { start } = weekBounds();
    const rows = db
      .select({ habit: habits, categoryName: categories.name, color: categories.color })
      .from(habits)
      .innerJoin(categories, eq(habits.categoryId, categories.id))
      .where(includeArchived ? undefined : eq(habits.active, true))
      .orderBy(asc(habits.position), asc(habits.id))
      .all();
    const logs = db
      .select({
        habitId: entries.habitId,
        date: entries.date,
        id: entries.id,
        amount: entries.amount,
        target: entries.target,
        unit: entries.unit,
      })
      .from(entries)
      .orderBy(asc(entries.habitId), asc(entries.date), asc(entries.id))
      .all();
    const grouped = new Map<number, typeof logs>();
    for (const log of logs) {
      const group = grouped.get(log.habitId) ?? [];
      group.push(log);
      grouped.set(log.habitId, group);
    }
    return rows.map(({ habit, ...category }) => {
      const items = grouped.get(habit.id) ?? [];
      const completed = new Set(
        items
          .filter((e) => e.date <= currentDate && (!e.target || (e.amount ?? 0) >= e.target))
          .map((e) => e.date),
      );
      const weekDates = [...completed].filter((d) => d >= start);
      const todayEntry = items.find((e) => e.date === currentDate);
      const day = new Date(currentDate + "T12:00:00");
      const retreat = () => day.setDate(day.getDate() - 1);
      if (!completed.has(currentDate)) retreat();
      let streak = 0;
      while (day.getFullYear() >= 1900) {
        const date = formatDate(day);
        if (completed.has(date)) {
          streak++;
          retreat();
          continue;
        }
        const vacation = habit.vacations.find(([a, b]) => a <= date && date <= b);
        if (!vacation) break;
        day.setTime(new Date(vacation[0] + "T12:00:00").getTime());
        retreat();
      }
      const from = new Date(currentDate + "T12:00:00");
      from.setDate(from.getDate() - 27);
      const since = formatDate(from);
      return {
        ...habit,
        ...category,
        weekDates,
        weekCount: weekDates.length,
        doneToday: completed.has(currentDate),
        streak,
        recent: [...completed].filter((d) => d >= since),
        completedDays: completed.size,
        todayEntry,
        totalCommits: items.length,
        lastDate: items.at(-1)?.date ?? null,
      };
    });
  },

  update: (id: number, input: UpdateHabit) =>
    db.update(habits).set(input).where(eq(habits.id, id)).returning().get(),

  findById: (id: number) => db.select().from(habits).where(eq(habits.id, id)).get(),

  create: (input: CreateHabit) =>
    db.transaction(
      (tx) => {
        const last = tx
          .select({ position: max(habits.position) })
          .from(habits)
          .get();
        return tx
          .insert(habits)
          .values({ ...input, position: (last?.position ?? -1) + 1 })
          .returning()
          .get();
      },
      { behavior: "immediate" },
    ),

  hasEntries: (id: number) => {
    const found = db.select({ id: entries.id }).from(entries).where(eq(entries.habitId, id)).get();

    return found !== undefined;
  },

  remove: (id: number) => db.delete(habits).where(eq(habits.id, id)).run(),
};
