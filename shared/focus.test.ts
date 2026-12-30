import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './defaults.js';
import { classifyActivity, FocusAutoStartGate, hasReachedFocusThreshold, tickTimer } from './focus.js';

const settings = { ...DEFAULT_SETTINGS, focusThresholdMinutes: 2 };

describe('活动分类', () => {
  it('将学习应用识别为专注活动', () => {
    expect(classifyActivity('Code.exe', 'algorithm.ts', settings)).toEqual({ category: 'learning', isFocus: true });
  });

  it('将标题中的中文学习关键词识别为专注活动', () => {
    expect(classifyActivity('msedge.exe', '零基础 Python 教程 - 第 3 章', settings).isFocus).toBe(true);
  });

  it('不会把普通娱乐应用识别为专注活动', () => {
    expect(classifyActivity('bilibili.exe', '首页', settings).category).toBe('entertainment');
  });
});

describe('专注识别', () => {
  it('仅在连续专注达到阈值后触发', () => {
    const start = '2026-12-30T08:00:00.000Z';
    expect(hasReachedFocusThreshold(start, new Date('2026-12-30T08:01:59.000Z'), 2)).toBe(false);
    expect(hasReachedFocusThreshold(start, new Date('2026-12-30T08:02:00.000Z'), 2)).toBe(true);
  });
});

describe('自动启动布防', () => {
  it('连续学习只触发一次，离开后才可以再次触发', () => {
    const gate = new FocusAutoStartGate();
    expect(gate.update(true, new Date('2026-12-30T08:00:00.000Z'), 2)).toBe(false);
    expect(gate.update(true, new Date('2026-12-30T08:02:00.000Z'), 2)).toBe(true);
    expect(gate.update(true, new Date('2026-12-30T08:10:00.000Z'), 2)).toBe(false);
    expect(gate.update(false, new Date('2026-12-30T08:11:00.000Z'), 2)).toBe(false);
    gate.update(true, new Date('2026-12-30T08:12:00.000Z'), 2);
    expect(gate.update(true, new Date('2026-12-30T08:14:00.000Z'), 2)).toBe(true);
  });

  it('自动模式关闭时不会消耗布防状态', () => {
    const gate = new FocusAutoStartGate();
    gate.update(true, new Date('2026-12-30T08:00:00.000Z'), 2, false);
    expect(gate.update(true, new Date('2026-12-30T08:02:00.000Z'), 2, false)).toBe(false);
    expect(gate.update(true, new Date('2026-12-30T08:03:00.000Z'), 2, true)).toBe(true);
  });
});

describe('番茄钟', () => {
  it('运行时每秒钟递减', () => {
    const result = tickTimer({ status: 'running', phase: 'focus', remainingSeconds: 10, totalSeconds: 1500, completedCycles: 0, autoStarted: true, startedAt: null });
    expect(result.timer.remainingSeconds).toBe(9);
    expect(result.completedPhase).toBeNull();
  });

  it('阶段结束时停止并返回已完成阶段', () => {
    const result = tickTimer({ status: 'running', phase: 'focus', remainingSeconds: 1, totalSeconds: 1500, completedCycles: 0, autoStarted: true, startedAt: null });
    expect(result.timer.status).toBe('idle');
    expect(result.completedPhase).toBe('focus');
  });
});
