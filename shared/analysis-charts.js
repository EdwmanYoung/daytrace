const DAY = 86_400_000;
const seconds = (value) => Math.max(0, Math.round(Number(value) || 0));

function dateAt(start, index) {
  const date = new Date(`${start}T12:00:00Z`);
  return new Date(date.getTime() + index * DAY).toISOString().slice(0, 10);
}

export function createAnalysisChartModel(data) {
  if (!data) return null;
  const activeSeconds = seconds(data.activeSeconds);
  const focusSeconds = seconds(data.focusSeconds);
  const apps = (Array.isArray(data.apps) ? data.apps : [])
    .map((app) => ({ name: String(app.name || '未知应用'), category: String(app.category || '其他'), seconds: seconds(app.seconds) }))
    .filter((app) => app.seconds > 0)
    .slice(0, 5);
  const maxAppSeconds = Math.max(1, ...apps.map((app) => app.seconds));
  const dailyCount = Math.max(data.dailyFocus?.length || 0, data.dailyActive?.length || 0, data.daily?.length || 0);
  const days = Array.from({ length: dailyCount }, (_, index) => ({
    date: data.daily?.[index]?.date || dateAt(data.periodStart, index),
    activeSeconds: seconds(data.daily?.[index]?.activeSeconds ?? data.dailyActive?.[index]),
    focusSeconds: seconds(data.daily?.[index]?.focusSeconds ?? data.dailyFocus?.[index]),
  }));
  return {
    activeSeconds,
    focusSeconds,
    focusRate: activeSeconds ? Math.round(focusSeconds / activeSeconds * 100) : 0,
    pomodoros: seconds(data.pomodoros),
    focusChange: data.previousFocusSeconds == null || !seconds(data.previousFocusSeconds)
      ? null
      : Math.round((focusSeconds - seconds(data.previousFocusSeconds)) / seconds(data.previousFocusSeconds) * 100),
    apps: apps.map((app) => ({ ...app, percentage: Math.max(2, Math.round(app.seconds / maxAppSeconds * 100)) })),
    days,
    maxDailySeconds: Math.max(1, ...days.flatMap((day) => [day.activeSeconds, day.focusSeconds])),
  };
}
