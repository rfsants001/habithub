import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  color: text("color").notNull().default("#3fb950"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const habits = sqliteTable("habits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id),
  daysPerWeek: integer("days_per_week").notNull().default(7),
  icon: text("icon").notNull().default("auto"),
  period: text("period").notNull().default("any"),
  reminder: text("reminder"),
  position: integer("position").notNull().default(0),
  vacations: text("vacations", { mode: "json" }).$type<[string, string][]>().notNull().default([]),
  goal: real("goal"),
  unit: text("unit"),
  windowStart: text("window_start"),
  windowEnd: text("window_end"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});

export const entries = sqliteTable(
  "entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    habitId: integer("habit_id")
      .notNull()
      .references(() => habits.id),
    date: text("date").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    amount: real("amount"),
    target: real("target"),
    unit: text("unit"),
    message: text("message"),
  },
  (table) => [index("entries_habit_date_idx").on(table.habitId, table.date)],
);
