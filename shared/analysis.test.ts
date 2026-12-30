import { describe, expect, it } from 'vitest';
import { createLocalAnalysisReport, createVirtualAnalysisData, getDueReportKind, getReportScheduleKey } from './analysis.js';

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
