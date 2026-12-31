export function mergeActivitySnapshot(snapshot, update) {
  if (!snapshot || snapshot.today.date !== update.date) return snapshot;

  let segments = snapshot.today.segments;
  if (update.segment) {
    let replaced = false;
    segments = segments.map((segment) => {
      if (segment.id !== update.segment.id) return segment;
      replaced = true;
      return update.segment;
    });
    if (!replaced) segments = [...segments, update.segment];
  }

  let logs = snapshot.logs;
  if (logs.some((log) => log.date === update.date)) {
    logs = logs.map((log) => log.date === update.date ? {
      ...log,
      totalActiveSeconds: update.totalActiveSeconds,
      totalFocusSeconds: update.totalFocusSeconds,
      segmentCount: segments.length,
    } : log);
  }

  return {
    ...snapshot,
    logs,
    today: {
      ...snapshot.today,
      totalActiveSeconds: update.totalActiveSeconds,
      totalFocusSeconds: update.totalFocusSeconds,
      segments,
    },
    currentActivity: update.currentActivity,
  };
}
