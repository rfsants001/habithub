import {
  Bike,
  BookOpen,
  Brain,
  Code,
  Droplets,
  Dumbbell,
  Footprints,
  Heart,
  Moon,
  Music,
  PenLine,
  Sun,
  Utensils,
  Zap,
} from 'lucide-react';
import type { Habit } from '../api/client';
export const periods = { any: 'Livre', morning: 'Manhã', afternoon: 'Tarde', night: 'Noite' } as const;
export const icons = {
  auto: [Zap, 'Auto'],
  gym: [Dumbbell, 'Treino'],
  run: [Footprints, 'Passos'],
  read: [BookOpen, 'Leitura'],
  mind: [Brain, 'Mente'],
  water: [Droplets, 'Água'],
  write: [PenLine, 'Escrita'],
  code: [Code, 'Código'],
  music: [Music, 'Música'],
  food: [Utensils, 'Refeição'],
  bike: [Bike, 'Bicicleta'],
  sun: [Sun, 'Sol'],
  moon: [Moon, 'Lua'],
  heart: [Heart, 'Saúde'],
} as const;
export function iconFor(h: Habit) {
  if (h.icon && h.icon !== 'auto' && Object.hasOwn(icons, h.icon)) return icons[h.icon as keyof typeof icons][0];
  const name = (h.name + ' ' + h.categoryName).toLowerCase();
  return /trein|academia|workout|gym|training/.test(name)
    ? Dumbbell
    : /ler|leitura|read/.test(name)
      ? BookOpen
      : /medit/.test(name)
        ? Brain
        : /água|water/.test(name)
          ? Droplets
          : /corr|camin|\brun|walk/.test(name)
            ? Footprints
            : /escrev|writ/.test(name)
              ? PenLine
              : Zap;
}
export const vacation = (h: Habit, date: string) => h.vacations.find(([a, b]) => a <= date && b >= date)?.[1];
export const ready = (h: Habit) =>
  h.doneToday || (h.daysPerWeek < 7 && h.weekCount >= h.daysPerWeek && !h.todayEntry);
export const xp = (habits: Habit[]) => habits.reduce((sum, h) => sum + h.completedDays * 10, 0);
export function level(points: number) {
  return Math.floor(points / 100) + 1;
}
export const enabled = (habits: Habit[], day: string) => habits.filter((h) => h.active && !vacation(h, day));
