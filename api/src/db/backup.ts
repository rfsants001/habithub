import { z } from "zod";
import { db } from "./client";
import { categories, habits, entries } from "./schema";
import { isRealDay } from "../schemas/commit";

import { calendarDay, measure, pulseFields, validGoal } from "../schemas/habit";

const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const timestamp = z.string().min(1).max(64);
const backupSchema = z.object({
  version: z.literal(1),
  categories: z.array(
    z.object({ id, name: z.string().min(1), color: z.string().regex(/^#[\da-f]{6}$/i), createdAt: timestamp }),
  ),
  habits: z.array(
    z
      .object({
        id,
        name: z.string().min(1),
        categoryId: id,
        daysPerWeek: z.number().int().min(1).max(7),
        ...pulseFields,
        position: z.number().int().optional(),
        vacations: z.array(z.tuple([calendarDay, calendarDay]).refine(([a, b]) => a <= b)).optional(),
        windowStart: z.string().nullable(),
        windowEnd: z.string().nullable(),
        active: z.boolean(),
        createdAt: timestamp,
      })
      .refine(validGoal),
  ),
  entries: z.array(
    z
      .object({
        id,
        habitId: id,
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .refine(isRealDay),
        createdAt: timestamp,
        message: z.string().nullable(),
        amount: measure.nullable().optional(),
        target: measure.nullable().optional(),
        unit: z.string().min(1).max(20).nullable().optional(),
      })
      .refine(
        (row) => (row.target == null) === (row.amount == null) && (row.amount == null) === (row.unit == null),
      ),
  ),
});

export function exportBackup() {
  return db.transaction((tx) => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: tx.select().from(categories).all(),
    habits: tx.select().from(habits).all(),
    entries: tx.select().from(entries).all(),
  }));
}

export function validateBackup(input: unknown) {
  const data = backupSchema.parse(input);
  const categoryIds = new Set(data.categories.map((c) => c.id));
  const habitIds = new Set(data.habits.map((h) => h.id));
  if (
    categoryIds.size !== data.categories.length ||
    habitIds.size !== data.habits.length ||
    new Set(data.entries.map((e) => e.id)).size !== data.entries.length ||
    data.habits.some((h) => !categoryIds.has(h.categoryId)) ||
    data.entries.some((e) => !habitIds.has(e.habitId))
  )
    throw new Error("O backup tem referências inválidas ou IDs repetidos.");
  return data;
}

export function importBackup(input: unknown) {
  const data = validateBackup(input);
  db.transaction(
    (tx) => {
      if (
        tx.select({ id: categories.id }).from(categories).limit(1).get() ||
        tx.select({ id: habits.id }).from(habits).limit(1).get() ||
        tx.select({ id: entries.id }).from(entries).limit(1).get()
      ) {
        throw new Error("Restaure o backup em um banco vazio.");
      }
      for (const category of data.categories) tx.insert(categories).values(category).run();
      for (const habit of data.habits) tx.insert(habits).values(habit).run();
      for (const entry of data.entries) tx.insert(entries).values(entry).run();
    },
    { behavior: "immediate" },
  );
}
