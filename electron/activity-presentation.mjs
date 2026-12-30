import { TextDecoder } from 'node:util';
import { compactActivitySegments } from './activity-segments.mjs';

const windows1252 = new TextDecoder('windows-1252');
const legacyBytes = new Map(Array.from({ length: 256 }, (_, byte) => [
  windows1252.decode(Uint8Array.of(byte)), byte,
]));
const utf8 = new TextDecoder('utf-8', { fatal: true });

export function hasEncodingDamage(value) {
  return String(value || '').includes('\uFFFD');
}

export function repairLegacyText(value) {
  // Only convert a complete, valid Windows-1252 round trip that recovers CJK text.
  if (!/[\u00E3-\u00EF]/u.test(value) || hasEncodingDamage(value)) return value;
  const bytes = Array.from(value, (character) => legacyBytes.get(character));
  if (bytes.includes(undefined)) return value;
  try {
    const repaired = utf8.decode(Uint8Array.from(bytes));
    return /\p{Script=Han}/u.test(repaired) ? repaired : value;
  } catch {
    return value;
  }
}

export function presentActivityTitle(activity) {
  const title = repairLegacyText(String(activity?.title || '无标题窗口'));
  if (!hasEncodingDamage(title)) return title;
  if (/daytrace/i.test(title)) return '迹刻 Daytrace';
  const appName = [activity?.appName, activity?.processName]
    .find((value) => value && !hasEncodingDamage(value)) || '未知应用';
  return `${appName}（历史标题编码损坏，无法恢复）`;
}

export function presentActivity(activity) {
  if (!activity) return null;
  const processName = hasEncodingDamage(activity.processName) ? 'Unknown' : repairLegacyText(activity.processName || 'Unknown');
  const appName = hasEncodingDamage(activity.appName) ? processName : repairLegacyText(activity.appName || processName);
  return { ...activity, processName, appName, title: presentActivityTitle({ ...activity, processName, appName }) };
}

export function presentDayLog(day) {
  return {
    ...day,
    segments: compactActivitySegments(day.segments).map(presentActivity),
  };
}
