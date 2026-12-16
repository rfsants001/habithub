import type { Translator } from '../lib/i18n';
import { useEffect } from 'react';
import type { Overview } from '../api/client';
import { formatDate } from '../lib/date';
import { enabled } from './pulse';
export function useReminder(
  data: Overview | null,
  notify: (message: string) => void,
  enabledHere: boolean,
  t: Translator,
) {
  useEffect(() => {
    if (!data || !enabledHere) return;
    function check() {
      const now = new Date();
      if (!data || formatDate(now) !== data.today) return;
      const clock = now.toTimeString().slice(0, 5);
      for (const h of enabled(data.habits, data.today)) {
        if (h.doneToday || h.reminder !== clock || h.weekCount >= h.daysPerWeek) continue;
        const key = 'pulse.notice.' + h.id;
        if (localStorage.getItem(key) === data.today + clock) continue;
        localStorage.setItem(key, data.today + clock);
        notify(t('Hora de começar:') + ' ' + h.name);
        if ('Notification' in window && Notification.permission === 'granted') {
          const opts = { body: h.name, tag: key, icon: '/pulse-192.png' };
          try {
            new Notification('HabitHub', opts);
          } catch {
            if ('serviceWorker' in navigator)
              void navigator.serviceWorker.ready.then((r) => r.showNotification('HabitHub', opts)).catch(() => {});
          }
        }
      }
    }
    check();
    const timer = setInterval(check, 15000);
    return () => clearInterval(timer);
  }, [data, notify, enabledHere, t]);
}
