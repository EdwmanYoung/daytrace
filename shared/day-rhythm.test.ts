import { describe, expect, it } from 'vitest';
import { createDayRhythm } from './day-rhythm.js';
import { createEmptyDay } from './defaults.js';
import type { ActivitySegment, DayLog } from './types';

function segment(id: string, start: string, end: string, duration: number, isFocus = false): ActivitySegment {
  return {
    id, appName: 'Visual Studio Code', processName: 'Code', title: '学习', start, end, duration,
    category: isFocus ? 'learning' : 'other', isFocus,
  };
}

function localIso(year: number, month: number, day: number, hour: number, minute: number): string {
  return new Date(year, month - 1, day, hour, minute).toISOString();
}

function demoDay(): DayLog {
  return {
    ...createEmptyDay('2026-12-31'),
    segments: [
      segment('cross-hour', localIso(2026, 12, 31, 8, 30), localIso(2026, 12, 31, 10, 0), 5400, true),
      segment('other', localIso(2026, 12, 31, 12, 0), localIso(2026, 12, 31, 12, 30), 1800),
      { ...segment('idle', localIso(2026, 12, 31, 13, 0), localIso(2026, 12, 31, 14, 0), 3600), category: 'idle' },
      segment('scaled', localIso(2026, 12, 31, 14, 0), localIso(2026, 12, 31, 16, 0), 3600, true),
    ],
  };
}

describe('今日小时活动节奏', () => {
  it('保留 24 个小时并将跨小时活动按实际重叠时长拆分', () => {
    const result = createDayRhythm(demoDay());
    expect(result).toHaveLength(24);
    expect(result[8]).toEqual({ hour: 8, activeSeconds: 1800, focusSeconds: 1800 });
    expect(result[9]).toEqual({ hour: 9, activeSeconds: 3600, focusSeconds: 3600 });
    expect(result[12]).toEqual({ hour: 12, activeSeconds: 1800, focusSeconds: 0 });
  });

  it('忽略空闲，并按记录时长比例处理采样间隔', () => {
    const result = createDayRhythm(demoDay());
    expect(result[13].activeSeconds).toBe(0);
    expect(result[14]).toEqual({ hour: 14, activeSeconds: 1800, focusSeconds: 1800 });
    expect(result[15]).toEqual({ hour: 15, activeSeconds: 1800, focusSeconds: 1800 });
    expect(result.reduce((sum, item) => sum + item.activeSeconds, 0)).toBe(10800);
    expect(result.reduce((sum, item) => sum + item.focusSeconds, 0)).toBe(9000);
  });

  it('空日志返回完整的零值图表', () => {
    const result = createDayRhythm(createEmptyDay('2026-12-31'));
    expect(result).toHaveLength(24);
    expect(result.every((item) => item.activeSeconds === 0 && item.focusSeconds === 0)).toBe(true);
  });
});
