export function createDayRhythm(day) {
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, activeSeconds: 0, focusSeconds: 0 }));
  const dayStart = new Date(`${day.date}T00:00:00`).getTime();
  if (!Number.isFinite(dayStart)) return hours;

  for (const segment of day.segments || []) {
    if (segment.category === 'idle') continue;
    const start = Date.parse(segment.start);
    const end = Date.parse(segment.end);
    const duration = Math.max(0, Number(segment.duration) || 0);
    const wallSeconds = (end - start) / 1000;
    if (!Number.isFinite(start) || !Number.isFinite(end) || !duration || wallSeconds <= 0) continue;
    const recordedRatio = duration / wallSeconds;

    for (const item of hours) {
      const hourStart = new Date(dayStart);
      hourStart.setHours(item.hour, 0, 0, 0);
      const hourEnd = new Date(dayStart);
      hourEnd.setHours(item.hour + 1, 0, 0, 0);
      const overlapSeconds = (Math.min(end, hourEnd.getTime()) - Math.max(start, hourStart.getTime())) / 1000;
      if (overlapSeconds <= 0) continue;
      const recordedSeconds = overlapSeconds * recordedRatio;
      item.activeSeconds += recordedSeconds;
      if (segment.isFocus) item.focusSeconds += recordedSeconds;
    }
  }

  return hours.map((item) => ({
    ...item,
    activeSeconds: Math.round(item.activeSeconds),
    focusSeconds: Math.round(item.focusSeconds),
  }));
}
