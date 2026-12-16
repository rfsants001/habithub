import { z } from "zod";

import { isRealDay } from "./commit";

export const calendarDay = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/)
  .refine(isRealDay);
export const measure = z.number().positive().max(1e9);
export const pulseFields = {
  icon: z
    .enum([
      "auto",
      "run",
      "read",
      "mind",
      "sun",
      "moon",
      "write",
      "water",
      "code",
      "music",
      "heart",
      "gym",
      "food",
      "bike",
    ])
    .optional(),
  period: z.enum(["any", "morning", "afternoon", "night"]).optional(),
  reminder: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .nullable()
    .optional(),
  goal: measure.nullable().optional(),
  unit: z.string().trim().min(1).max(20).nullable().optional(),
};
export function validGoal(data: { goal?: number | null; unit?: string | null }) {
  return (data.goal == null) === (data.unit == null) && (data.goal === undefined) === (data.unit === undefined);
}

const habitName = z
  .string()
  .trim()
  .min(1, "O nome do hábito não pode ficar vazio")
  .max(80, "Use até 80 caracteres no nome");
const daysPerWeek = z.number().int().min(1).max(7);
const habitCategory = z.number().int().positive("Escolha uma categoria");

export const createHabitSchema = z
  .object({
    name: habitName,
    categoryId: habitCategory,
    daysPerWeek: daysPerWeek.default(7),
    ...pulseFields,
  })
  .refine(validGoal, "Informe a quantidade e a unidade juntas.");

export type CreateHabit = z.infer<typeof createHabitSchema>;

export const updateHabitSchema = z
  .object({
    name: habitName,
    categoryId: habitCategory,
    active: z.boolean(),
    daysPerWeek,
    ...pulseFields,
  })
  .partial()
  .refine(validGoal, "Informe a quantidade e a unidade juntas.")
  .refine((data) => Object.keys(data).length > 0, {
    error: "Informe ao menos um campo para editar",
  });

export type UpdateHabit = z.infer<typeof updateHabitSchema>;

export const listHabitsQuerySchema = z.object({
  includeArchived: z
    .enum(["true", "false"], "Use includeArchived=true ou false")
    .default("false")
    .transform((valor) => valor === "true"),
});
