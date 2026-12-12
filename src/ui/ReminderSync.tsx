import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { getDb } from '@/db/client';
import { syncReminders } from '@/services/reminders';
import { useDataChanged } from './dataEvents';

/** Keeps the morning reminders up to date: at start, when the app comes back, after data changes. */
export function ReminderSync() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const schedule = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void syncReminders(getDb()), 1500);
  };
  useDataChanged(schedule);
  useEffect(() => {
    schedule();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' || s === 'background') schedule();
    });
    return () => {
      sub.remove();
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
