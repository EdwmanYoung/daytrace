import { describe, expect, it } from 'vitest';
import { createAnalysisChartModel } from './analysis-charts.js';
import { createLocalAnalysisReport, createVirtualAnalysisData } from './analysis.js';

describe('分析报告图表数据', () => {
  it('生成真实指标、应用比例和七日趋势', () => {
    const data = createVirtualAnalysisData('weekly', new Date('2027-01-02T09:00:00'));
    const model = createAnalysisChartModel(data)!;
    expect(model.activeSeconds).toBe(data.activeSeconds);
    expect(model.focusSeconds).toBe(data.focusSeconds);
    expect(model.focusRate).toBe(Math.round(data.focusSeconds / data.activeSeconds * 100));
    expect(model.focusChange).not.toBeNull();
    expect(model.apps).toHaveLength(5);
    expect(model.apps[0].percentage).toBe(100);
    expect(model.days).toHaveLength(7);
    expect(model.days[0].date).toBe('2026-12-26');
    expect(model.days[6].date).toBe('2027-01-01');
    expect(model.maxDailySeconds).toBe(Math.max(...data.dailyActive!));
  });

  it('报告保存原始聚合数据供图表使用，不包含窗口标题', () => {
    const data = createVirtualAnalysisData('daily', new Date('2026-12-30T09:00:00'));
    const report = createLocalAnalysisReport(data);
    expect(report.data).toBe(data);
    expect(createAnalysisChartModel(report.data)?.apps[0].name).toBe('Visual Studio Code');
    expect(JSON.stringify(report.data)).not.toContain('segments');
  });

  it('兼容旧报告并安全处理空数据', () => {
    expect(createAnalysisChartModel(null)).toBeNull();
    const empty = createAnalysisChartModel({ activeSeconds: 0, focusSeconds: 0, previousFocusSeconds: null, pomodoros: 0, apps: [] } as any)!;
    expect(empty.focusRate).toBe(0);
    expect(empty.focusChange).toBeNull();
    expect(empty.apps).toEqual([]);
    expect(empty.days).toEqual([]);
  });
});
