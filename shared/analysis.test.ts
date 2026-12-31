import { describe, expect, it } from 'vitest';
import { createAnalysisDataFromLogs, createLocalAnalysisReport, createVirtualAnalysisData, getAnalysisDateRanges, getDueReportKind, getReportScheduleKey } from './analysis.js';
import { createEmptyDay } from './defaults.js';
import type { ActivitySegment, DayLog } from './types';

function segment(appName: string, title: string, duration: number, isFocus = true): ActivitySegment {
  return {
    id: `${appName}-${title}`, appName, processName: appName, title,
    start: '2026-12-29T01:00:00.000Z', end: '2026-12-29T01:30:00.000Z',
    duration, category: isFocus ? 'learning' : 'communication', isFocus,
  };
}

function loggedDay(date: string, segments: ActivitySegment[], focusSeconds: number, pomodoros = 1): DayLog {
  return {
    ...createEmptyDay(date), segments,
    totalActiveSeconds: segments.reduce((sum, item) => sum + item.duration, 0),
    totalFocusSeconds: focusSeconds,
    pomodoros: Array.from({ length: pomodoros }, (_, index) => ({
      id: `${date}-${index}`, start: '2026-12-29T01:00:00.000Z', end: '2026-12-29T01:25:00.000Z', minutes: 25, trigger: 'auto',
    })),
  };
}

describe('智能分析调度', () => {
  it('工作日九点生成昨日分析', () => {
    expect(getDueReportKind(new Date('2026-12-30T08:59:00'))).toBeNull();
    expect(getDueReportKind(new Date('2026-12-30T09:00:00'))).toBe('daily');
  });

  it('周六九点只生成每周分析，周日不生成', () => {
    expect(getDueReportKind(new Date('2027-01-02T09:00:00'))).toBe('weekly');
    expect(getDueReportKind(new Date('2027-01-03T09:00:00'))).toBeNull();
  });

  it('调度键按日期和分析类型去重', () => {
    expect(getReportScheduleKey('daily', new Date('2026-12-30T14:00:00'))).toBe('2026-12-30:daily');
  });
});

describe('虚拟活动分析', () => {
  it('昨日分析只使用前一天虚拟数据', () => {
    const data = createVirtualAnalysisData('daily', new Date('2026-12-30T09:00:00'));
    const report = createLocalAnalysisReport(data, { scheduled: true });
    expect(data.periodStart).toBe('2026-12-29');
    expect(data.periodEnd).toBe('2026-12-29');
    expect(report.dataMode).toBe('virtual');
    expect(report.source).toBe('local');
    expect(report.content).toContain('昨日节奏');
    expect(report.content).toContain('活动记录显示');
    expect(report.note).not.toContain('虚拟数据');
  });

  it('每周分析覆盖截至昨天的七天', () => {
    const data = createVirtualAnalysisData('weekly', new Date('2027-01-02T09:00:00'));
    expect(data.periodStart).toBe('2026-12-26');
    expect(data.periodEnd).toBe('2027-01-01');
    expect(data.dailyFocus).toHaveLength(7);
    expect(createLocalAnalysisReport(data).content).toContain('本周概览');
  });
});


describe('真实本地日志分析', () => {
  it('昨日分析聚合同一应用且只保留脱敏统计', () => {
    const current = loggedDay('2026-12-29', [
      segment('Visual Studio Code', '私人论文标题.docx', 1200),
      segment('Visual Studio Code', 'secret.ts — 私有项目', 600),
      segment('微信', '私人聊天窗口', 600, false),
    ], 1800, 2);
    const previous = loggedDay('2026-12-28', [segment('Visual Studio Code', '昨天窗口', 900)], 900);
    const data = createAnalysisDataFromLogs('daily', [current], [previous], new Date('2026-12-30T09:00:00'));

    expect(data.periodStart).toBe('2026-12-29');
    expect(data.periodEnd).toBe('2026-12-29');
    expect(data.dataMode).toBe('local');
    expect(data.activeSeconds).toBe(2400);
    expect(data.focusSeconds).toBe(1800);
    expect(data.previousFocusSeconds).toBe(900);
    expect(data.pomodoros).toBe(2);
    expect(data.apps).toEqual([
      { name: 'Visual Studio Code', seconds: 1800, category: '学习' },
      { name: '微信', seconds: 600, category: '沟通' },
    ]);
    expect(JSON.stringify(data)).not.toContain('私人论文标题');
    expect(JSON.stringify(data)).not.toContain('secret.ts');
    expect(JSON.stringify(data)).not.toContain('segments');
    const report = createLocalAnalysisReport(data);
    expect(report.dataMode).toBe('local');
    expect(report.content).toContain('增加 100%');
    expect(report.content).not.toContain('私人论文标题');
  });

  it('周报使用截至昨天的七天并计算真实最佳日期', () => {
    const now = new Date('2027-01-02T09:00:00');
    const range = getAnalysisDateRanges('weekly', now);
    const current = range.currentDates.map((date, index) => loggedDay(date, [segment('Obsidian', `标题-${index}`, 600 + index * 60)], index === 4 ? 1800 : 600, index % 3));
    const previous = range.previousDates.map((date) => loggedDay(date, [segment('Obsidian', '前期窗口', 300)], 300));
    const data = createAnalysisDataFromLogs('weekly', current, previous, now);

    expect(range.currentDates).toEqual(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
    expect(data.dailyFocus).toHaveLength(7);
    expect(data.bestDate).toBe('2026-12-30');
    expect(data.coverage).toEqual({ recordedDays: 7, expectedDays: 7 });
    expect(data.previousFocusSeconds).toBe(2100);
    expect(createLocalAnalysisReport(data).content).toContain('2026-12-30');
  });

  it('零记录与前期缺失不会伪造零变化或最佳日期', () => {
    const now = new Date('2026-12-30T09:00:00');
    const daily = createAnalysisDataFromLogs('daily', [createEmptyDay('2026-12-29')], [createEmptyDay('2026-12-28')], now);
    expect(daily.previousFocusSeconds).toBeNull();
    expect(daily.coverage?.recordedDays).toBe(0);
    const dailyReport = createLocalAnalysisReport(daily).content;
    expect(dailyReport).toContain('没有活动或专注记录');
    expect(dailyReport).toContain('不计算专注变化');
    expect(dailyReport).not.toContain('0%');

    const range = getAnalysisDateRanges('weekly', now);
    const current = range.currentDates.map(createEmptyDay);
    const weekly = createAnalysisDataFromLogs('weekly', current, range.previousDates.map(createEmptyDay), now);
    expect(weekly.bestDate).toBeNull();
    expect(createLocalAnalysisReport(weekly).content).toContain('没有可用于比较每日节奏的专注记录');
  });

  it('拒绝错位日期，避免把今天或其他周期混入报告', () => {
    expect(() => createAnalysisDataFromLogs('daily', [createEmptyDay('2026-12-30')], [createEmptyDay('2026-12-28')], new Date('2026-12-30T09:00:00')))
      .toThrow('2026-12-29');
  });
});
