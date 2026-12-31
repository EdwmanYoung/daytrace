import { describe, expect, it } from 'vitest';
import { mergeActivitySnapshot } from './activity-updates.js';
import { DEFAULT_SETTINGS, createInitialTimer } from './defaults.js';
import type { ActivitySegment, ActivitySnapshot, AppSnapshot, CurrentActivity } from './types';

const date = '2026-12-31';
const firstSegment: ActivitySegment = {
  id: 'segment-1', appName: 'Code', processName: 'Code', title: 'main.ts',
  start: '2026-12-31T09:00:00.000Z', end: '2026-12-31T09:00:05.000Z',
  duration: 5, category: 'learning', isFocus: true,
};
const currentActivity: CurrentActivity = {
  appName: 'Code', processName: 'Code', title: 'main.ts',
  category: 'learning', isFocus: true, focusSince: firstSegment.start,
};

function createSnapshot(): AppSnapshot {
  return {
    today: {
      date, segments: [firstSegment], pomodoros: [],
      totalActiveSeconds: 5, totalFocusSeconds: 5, generatedAt: firstSegment.end,
    },
    logs: [
      { date, totalActiveSeconds: 5, totalFocusSeconds: 5, pomodorosCompleted: 0, segmentCount: 1 },
      { date: '2026-12-30', totalActiveSeconds: 60, totalFocusSeconds: 30, pomodorosCompleted: 1, segmentCount: 3 },
    ],
    settings: { ...DEFAULT_SETTINGS },
    reports: [],
    timer: createInitialTimer(DEFAULT_SETTINGS),
    currentActivity: null,
    dailyQuote: { date, text: '保持专注。', source: 'local', model: '', generatedAt: firstSegment.end },
    dataPath: '',
    isDesktop: true,
    activityPermission: { required: false, granted: true },
  };
}

function createUpdate(segment: ActivitySegment = { ...firstSegment, title: 'App.tsx', duration: 10 }): ActivitySnapshot {
  return {
    date, segment, totalActiveSeconds: 10, totalFocusSeconds: 10, currentActivity,
  };
}

describe('轻量活动快照合并', () => {
  it('替换当前片段并同步今日日志汇总', () => {
    const snapshot = createSnapshot();
    const update = createUpdate();
    const next = mergeActivitySnapshot(snapshot, update);

    expect(next.today.segments).toEqual([update.segment]);
    expect(next.today.totalActiveSeconds).toBe(10);
    expect(next.today.totalFocusSeconds).toBe(10);
    expect(next.currentActivity).toBe(currentActivity);
    expect(next.logs[0]).toMatchObject({ totalActiveSeconds: 10, totalFocusSeconds: 10, segmentCount: 1 });
    expect(next.logs[1]).toBe(snapshot.logs[1]);
  });

  it('追加新片段并保持无关状态和昨日日志引用稳定', () => {
    const snapshot = createSnapshot();
    const secondSegment = { ...firstSegment, id: 'segment-2', appName: 'Edge', processName: 'msedge' };
    const next = mergeActivitySnapshot(snapshot, createUpdate(secondSegment));

    expect(next.today.segments).toEqual([firstSegment, secondSegment]);
    expect(next.logs[0].segmentCount).toBe(2);
    expect(next.settings).toBe(snapshot.settings);
    expect(next.reports).toBe(snapshot.reports);
    expect(next.timer).toBe(snapshot.timer);
    expect(next.today.pomodoros).toBe(snapshot.today.pomodoros);
    expect(next.logs[1]).toBe(snapshot.logs[1]);
  });

  it('忽略跨日期更新，不污染新一天的状态', () => {
    const snapshot = createSnapshot();
    expect(mergeActivitySnapshot(snapshot, { ...createUpdate(), date: '2027-01-01' })).toBe(snapshot);
  });

  it('日志列表缺少今天时保留原列表引用', () => {
    const snapshot = createSnapshot();
    snapshot.logs = [snapshot.logs[1]];
    const next = mergeActivitySnapshot(snapshot, createUpdate());
    expect(next.logs).toBe(snapshot.logs);
  });
});
