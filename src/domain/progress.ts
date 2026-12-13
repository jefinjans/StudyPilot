import { addDays, daysFrom, minutesLabel } from './calendar.ts';

export type DailyFocus = { study_date: string; seconds: number };

export function ratioPercent(completed: number, total: number) {
  return total > 0 ? Math.round(completed / total * 100) : 0;
}

export function dailyFocus(rows: DailyFocus[], today: string, days: number) {
  const byDate = new Map(rows.map(row => [row.study_date, row.seconds]));
  return daysFrom(addDays(today, 1 - days), days).map(study_date => ({ study_date, seconds: byDate.get(study_date) ?? 0 }));
}

export function currentStreak(rows: DailyFocus[], today: string) {
  const dates = new Set(rows.filter(row => row.seconds > 0).map(row => row.study_date));
  let current = dates.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (dates.has(current)) {
    count++;
    current = addDays(current, -1);
  }
  return count;
}

export function focusLabel(seconds: number) {
  return seconds > 0 && seconds < 60 ? `${Math.floor(seconds)}s` : minutesLabel(seconds / 60);
}

export function productivity(rows: DailyFocus[], today: string) {
  const days = dailyFocus(rows, today, 14);
  const sum = (values: DailyFocus[]) => values.reduce((total, row) => total + row.seconds, 0);
  return {
    current: sum(days.slice(7)),
    previous: sum(days.slice(0, 7)),
  };
}
