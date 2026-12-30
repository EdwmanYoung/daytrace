import { describe, expect, it } from 'vitest';
import { createEmptyDay } from './defaults.js';
import { createWeeklySummary } from './week.js';
import type { ActivitySegment, DayLog } from './types';

function day(date: string, focusSeconds: number, activeSeconds: number): DayLog {
  const segment: ActivitySegment = {
    id: `${date}-code`, appName: 'Visual Studio Code', processName: 'Code', title: '学习',
    start: `${date}T08:00:00.000Z`, end: `${date}T09:00:00.000Z`, duration: focusSeconds,
    category: 'learning', isFocus: true,
  };
  return {
    ...createEmptyDay(date), segments: [segment], totalFocusSeconds: focusSeconds, totalActiveSeconds: activeSeconds,
    pomodoros: [{ id: `${date}-p`, start: `${date}T08:00:00.000Z`, end: `${date}T08:25:00.000Z`, minutes: 25, trigger: 'auto' }],
  };
}

describe('每周活动汇总', () => {
  it('汇总最近七天并保留没有日志的日期', () => {
    const result = createWeeklySummary([
      day('2026-12-30', 3600, 5400),
      day('2026-12-28', 1800, 3600),
      day('2026-12-20', 9999, 9999),
    ], new Date('2026-12-30T12:00:00'));
    expect(result.days).toHaveLength(7);
    expect(result.startDate).toBe('2026-12-24');
    expect(result.totalFocusSeconds).toBe(5400);
    expect(result.totalActiveSeconds).toBe(9000);
    expect(result.pomodorosCompleted).toBe(2);
    expect(result.focusRate).toBe(60);
    expect(result.bestDate).toBe('2026-12-30');
  });

  it('应用排行只统计窗口包含的七天且忽略空闲', () => {
    const included = day('2026-12-29', 600, 900);
    included.segments.push({ ...included.segments[0], id: 'idle', appName: '空闲', category: 'idle', isFocus: false, duration: 5000 });
    const result = createWeeklySummary([included, day('2026-12-01', 9000, 9000)], new Date('2026-12-30T12:00:00'));
    expect(result.apps).toEqual([{ name: 'Visual Studio Code', seconds: 600 }]);
  });
});
