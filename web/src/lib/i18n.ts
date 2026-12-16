import { createContext, useContext } from 'react';
import { dayObject } from './date';
import { english } from './messages';

export type Language = 'pt-BR' | 'en-US';
export const parseLanguage = (value: unknown): Language => (value === 'en-US' ? 'en-US' : 'pt-BR');
type Phrase = keyof typeof english;

function createLocale(language: Language) {
  function t(text: Phrase): string {
    return language === 'en-US' ? english[text] : text;
  }

  // The API returns Portuguese validation messages. Don't expose unknown server errors.
  t.apiError = (message: string) =>
    Object.hasOwn(english, message) ? t(message as Phrase) : t('O HabitHub não conseguiu completar a ação.');

  const date = (options: Intl.DateTimeFormatOptions) => {
    const formatter = new Intl.DateTimeFormat(language, options);
    return (value: string) => formatter.format(dayObject(value));
  };
  const numbers = new Intl.NumberFormat(language, { maximumSignificantDigits: 15 });
  const time = new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit' });
  const abbreviate = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).replace(/\.$/, '');
  const weekday = new Intl.DateTimeFormat(language, { weekday: 'short' });
  const full = new Intl.DateTimeFormat(language, { weekday: 'long' });
  const month = new Intl.DateTimeFormat(language, { month: 'short' });
  // The weekly goal and calendar both start on Monday, including in English.
  const week = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, i + 1, 12));
  const monthYear = date({ month: 'long', year: 'numeric' });
  return {
    t,
    weekdays: week.map((day) => abbreviate(weekday.format(day))),
    fullWeekdays: week.map((day) => full.format(day)),
    monthShort: Array.from({ length: 12 }, (_, i) => abbreviate(month.format(new Date(2024, i, 1, 12)))),
    monthLabel: (value: string) => monthYear(value + '-01'),
    humanDate: date({ month: '2-digit', day: '2-digit', year: 'numeric' }),
    shortDate: date({ month: '2-digit', day: '2-digit' }),
    longDate: date({ weekday: 'long', day: 'numeric', month: 'long' }),
    numberText: (value?: number | null) => (value == null ? '' : numbers.format(value)),
    timeText: (value: string) => {
      const [hours, minutes] = value.split(':').map(Number);
      return time.format(new Date(2024, 0, 1, hours, minutes));
    },
    days: (n: number) => t(n === 1 ? 'dia' : 'dias'),
    checkIns: (n: number) => t(n === 1 ? 'registro' : 'registros'),
  };
}

export const locales = { 'pt-BR': createLocale('pt-BR'), 'en-US': createLocale('en-US') };
export type Translator = (typeof locales)['pt-BR']['t'];
export const I18nContext = createContext(locales['pt-BR']);
export const useI18n = () => useContext(I18nContext);
