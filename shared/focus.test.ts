import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './defaults.js';
import { classifyActivity, FocusAutoStartGate, hasPassiveActivity, hasReachedFocusThreshold, shouldTreatAsIdle, tickTimer } from './focus.js';

const settings = { ...DEFAULT_SETTINGS, focusThresholdMinutes: 2 };

describe('活动分类', () => {
  it('将学习应用识别为专注活动', () => {
    expect(classifyActivity('Code.exe', 'algorithm.ts', settings)).toEqual({ category: 'learning', isFocus: true });
  });

  it('将标题中的中文学习关键词识别为专注活动', () => {
    expect(classifyActivity('msedge.exe', '零基础 Python 教程 - 第 3 章', settings).isFocus).toBe(true);
  });

  it('内置识别 Kimi、Codex、Claude 等 Agent 协作工具', () => {
    for (const processName of ['kimi.exe', 'codex.exe', 'claude.exe', 'cursor.exe']) {
      expect(classifyActivity(processName, '与 Agent 讨论研究方案', settings)).toEqual({ category: 'learning', isFocus: true });
    }
  });

  it('识别文献与知识视频标题，但普通娱乐应用仍保持娱乐分类', () => {
    expect(classifyActivity('msedge.exe', 'Nature 文献阅读', settings).isFocus).toBe(true);
    expect(classifyActivity('msedge.exe', '操作系统知识讲座', settings).isFocus).toBe(true);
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

describe('空闲与被动活动识别', () => {
  it('使用默认一分钟阈值并支持自定义分钟数', () => {
    expect(shouldTreatAsIdle(59, null, settings)).toBe(false);
    expect(shouldTreatAsIdle(60, null, settings)).toBe(true);
    const customized = { ...settings, idleThresholdMinutes: 5 };
    expect(shouldTreatAsIdle(299, null, customized)).toBe(false);
    expect(shouldTreatAsIdle(300, null, customized)).toBe(true);
  });

  it('音频播放时继续记录，关闭防误判后仍按无输入判定', () => {
    const playing = { title: '课程视频', audioPlaying: true };
    expect(hasPassiveActivity(playing)).toBe(true);
    expect(shouldTreatAsIdle(3600, playing, settings)).toBe(false);
    expect(shouldTreatAsIdle(3600, playing, { ...settings, smartIdleDetection: false })).toBe(true);
  });

  it('识别明确会议窗口，但普通应用标题不会阻止空闲', () => {
    expect(shouldTreatAsIdle(3600, { title: 'Zoom Meeting', audioPlaying: false }, settings)).toBe(false);
    expect(shouldTreatAsIdle(3600, { title: '项目周会 · 视频会议', audioPlaying: false }, settings)).toBe(false);
    expect(shouldTreatAsIdle(3600, { title: 'Microsoft Teams', audioPlaying: false }, settings)).toBe(true);
    expect(shouldTreatAsIdle(3600, { title: '静态阅读页面', audioPlaying: false }, settings)).toBe(true);
  });

  it('等待同一 Agent 窗口时延续专注，而不是误判为空闲', () => {
    const current = { processName: 'Kimi', title: 'Kimi' };
    const previous = { processName: 'kimi.exe', title: ' kimi ', isFocus: true };
    expect(shouldTreatAsIdle(3600, current, settings, previous)).toBe(false);
    expect(shouldTreatAsIdle(3600, { processName: 'Codex', title: '重构任务' }, settings,
      { processName: 'Codex', title: '重构任务', isFocus: true })).toBe(false);
  });

  it('只有已识别 Agent 的连续专注窗口可以阻止空闲', () => {
    const current = { processName: 'Kimi', title: 'Kimi' };
    expect(shouldTreatAsIdle(3600, current, settings, { ...current, title: '另一个对话', isFocus: true })).toBe(true);
    expect(shouldTreatAsIdle(3600, current, settings, { ...current, isFocus: false })).toBe(true);
    expect(shouldTreatAsIdle(3600, current, { ...settings, smartIdleDetection: false }, { ...current, isFocus: true })).toBe(true);
    expect(shouldTreatAsIdle(3600, { processName: 'Code', title: 'main.ts' }, settings,
      { processName: 'Code', title: 'main.ts', isFocus: true })).toBe(true);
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
