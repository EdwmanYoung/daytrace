import { localDateKey } from './focus.js';

export function createWeeklySummary(days, referenceDate = new Date()) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(referenceDate);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = localDateKey(date);
    const day = byDate.get(key);
    return {
      date: key,
      totalActiveSeconds: day?.totalActiveSeconds || 0,
      totalFocusSeconds: day?.totalFocusSeconds || 0,
      pomodorosCompleted: day?.pomodoros.length || 0,
    };
  });
  const totals = new Map();
  for (const day of days) {
    if (!weekDays.some((item) => item.date === day.date)) continue;
    for (const item of day.segments) {
      if (item.category !== 'idle') totals.set(item.appName, (totals.get(item.appName) || 0) + item.duration);
    }
  }
  const totalActiveSeconds = weekDays.reduce((sum, day) => sum + day.totalActiveSeconds, 0);
  const totalFocusSeconds = weekDays.reduce((sum, day) => sum + day.totalFocusSeconds, 0);
  const best = [...weekDays].sort((a, b) => b.totalFocusSeconds - a.totalFocusSeconds || b.totalActiveSeconds - a.totalActiveSeconds)[0];
  return {
    startDate: weekDays[0].date,
    endDate: weekDays[6].date,
    totalActiveSeconds,
    totalFocusSeconds,
    pomodorosCompleted: weekDays.reduce((sum, day) => sum + day.pomodorosCompleted, 0),
    focusRate: totalActiveSeconds ? Math.round(totalFocusSeconds / totalActiveSeconds * 100) : 0,
    bestDate: best?.totalActiveSeconds ? best.date : null,
    days: weekDays,
    apps: [...totals.entries()].map(([name, seconds]) => ({ name, seconds })).sort((a, b) => b.seconds - a.seconds).slice(0, 6),
  };
}
