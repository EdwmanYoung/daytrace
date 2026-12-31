import { randomUUID } from 'node:crypto';

export const ACTIVITY_INTERVAL_MS = 5000;
export const ACTIVITY_SAVE_INTERVAL_MS = 30_000;
export const MARKDOWN_SAVE_INTERVAL_MS = 300_000;
const maxSampleGap = ACTIVITY_INTERVAL_MS * 2;

export function getActivitySavePlan(now, lastActivitySave, lastMarkdownSave) {
  return {
    save: now - lastActivitySave >= ACTIVITY_SAVE_INTERVAL_MS,
    saveMarkdown: now - lastMarkdownSave >= MARKDOWN_SAVE_INTERVAL_MS,
  };
}

function processKey(segment) {
  return segment.processName.toLowerCase().replace(/\.exe$/, '');
}

function canMerge(previous, next, nextStart) {
  if (!previous || processKey(previous) === 'unknown') return false;
  const gap = nextStart - Date.parse(previous.end);
  return gap >= 0 && gap <= maxSampleGap
    && processKey(previous) === processKey(next)
    && previous.category === next.category && previous.isFocus === next.isFocus;
}

export function compactActivitySegments(segments) {
  const compacted = [];
  for (const segment of segments) {
    const previous = compacted.at(-1);
    if (!segment.breakBefore && canMerge(previous, segment, Date.parse(segment.start))) {
      previous.end = segment.end;
      previous.duration += segment.duration;
      previous.title = segment.title;
    } else {
      compacted.push({ ...segment });
    }
  }
  return compacted;
}

export function recordActivitySample(day, previous, activity, now) {
  const timestamp = now.toISOString();
  if (!canMerge(previous, activity, now.getTime())) {
    const { focusSince, ...recorded } = activity;
    const segment = { ...recorded, id: randomUUID(), start: timestamp, end: timestamp, duration: 0, breakBefore: true };
    day.segments.push(segment);
    return segment;
  }

  const duration = Math.floor((now.getTime() - Date.parse(previous.start)) / 1000);
  const elapsed = duration - previous.duration;
  previous.duration = duration;
  previous.end = timestamp;
  previous.title = activity.title;
  if (previous.category !== 'idle') day.totalActiveSeconds += elapsed;
  if (previous.isFocus) day.totalFocusSeconds += elapsed;
  return previous;
}
