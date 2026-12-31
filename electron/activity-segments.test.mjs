import { describe, expect, it } from 'vitest';
import { compactActivitySegments, getActivitySavePlan, recordActivitySample } from './activity-segments.mjs';
import { createEmptyDay } from '../shared/defaults.js';

const date = '2026-01-01';
const at = (seconds) => new Date(Date.parse(`${date}T12:00:00Z`) + seconds * 1000);
const browser = { appName: 'Edge', processName: 'msedge', title: '标签页 A', category: 'other', isFocus: false };
const study = { ...browser, title: '论文阅读', category: 'learning', isFocus: true };

describe('按程序合并前台活动', () => {
  it('同一程序的连续窗口合并，分类变化与跨程序切换保持独立', () => {
    const day = createEmptyDay(date);
    let segment = recordActivitySample(day, null, browser, at(0));
    segment = recordActivitySample(day, segment, { ...browser, processName: 'MSEDGE.EXE', title: '标签页 B' }, at(5));
    segment = recordActivitySample(day, segment, study, at(10));
    segment = recordActivitySample(day, segment, study, at(15));
    recordActivitySample(day, segment, { ...study, processName: 'Code' }, at(20));

    expect(day.segments.map(({ title, duration }) => [title, duration])).toEqual([['标签页 B', 5], ['论文阅读', 5], ['论文阅读', 0]]);
    expect(day.totalActiveSeconds).toBe(10);
    expect(day.totalFocusSeconds).toBe(5);
  });

  it('重新记录、空闲和长间隔不会被合并或计为活跃时间', () => {
    const day = createEmptyDay(date);
    recordActivitySample(day, null, browser, at(0));
    let segment = recordActivitySample(day, null, browser, at(5));
    segment = recordActivitySample(day, segment, browser, at(300));
    const idle = { appName: '空闲', processName: 'Idle', title: '离开电脑', category: 'idle', isFocus: false };
    segment = recordActivitySample(day, segment, idle, at(305));
    recordActivitySample(day, segment, idle, at(310));

    expect(compactActivitySegments(day.segments)).toHaveLength(4);
    expect(day.totalActiveSeconds).toBe(0);
    expect(day.segments.at(-1).duration).toBe(5);
  });

  it('旧日志合并相邻记录并保留原始数据和已累计时间', () => {
    const original = [
      { ...browser, id: 'a', start: at(0).toISOString(), end: at(5).toISOString(), duration: 5 },
      { ...browser, id: 'b', title: '另一个窗口', start: at(10).toISOString(), end: at(20).toISOString(), duration: 10 },
      { ...browser, id: 'c', start: at(80).toISOString(), end: at(85).toISOString(), duration: 5 },
    ];
    expect(compactActivitySegments(original)).toEqual([
      { ...original[0], title: '另一个窗口', end: original[1].end, duration: 15 }, original[2],
    ]);
    expect(original[0].title).toBe('标签页 A');
    expect(original[0].duration).toBe(5);
  });
});


describe('低频持久化计划', () => {
  it('活动 JSON 仅在三十秒边界写盘', () => {
    expect(getActivitySavePlan(29_999, 0, 0)).toEqual({ save: false, saveMarkdown: false });
    expect(getActivitySavePlan(30_000, 0, 0)).toEqual({ save: true, saveMarkdown: false });
    expect(getActivitySavePlan(60_000, 30_000, 0)).toEqual({ save: true, saveMarkdown: false });
  });

  it('Markdown 日志仅在五分钟边界写盘', () => {
    expect(getActivitySavePlan(299_999, 299_999, 0)).toEqual({ save: false, saveMarkdown: false });
    expect(getActivitySavePlan(300_000, 300_000, 0)).toEqual({ save: false, saveMarkdown: true });
    expect(getActivitySavePlan(300_000, 270_000, 0)).toEqual({ save: true, saveMarkdown: true });
  });
});
