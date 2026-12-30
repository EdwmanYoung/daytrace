import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, createInitialTimer } from './defaults.js';
import { shouldShowFloatingTimer, shouldShowForcedBreak } from './window-state.js';

const settings = { ...DEFAULT_SETTINGS };

describe('桌面窗口状态', () => {
  it('计时运行时显示浮窗，收起后不自动弹出', () => {
    const timer = { ...createInitialTimer(settings), status: 'running' as const };
    expect(shouldShowFloatingTimer(settings, timer)).toBe(true);
    expect(shouldShowFloatingTimer(settings, timer, true)).toBe(false);
    expect(shouldShowFloatingTimer(settings, { ...timer, status: 'idle' })).toBe(false);
  });

  it('浮窗总开关关闭时保持隐藏', () => {
    const timer = { ...createInitialTimer(settings), status: 'running' as const };
    expect(shouldShowFloatingTimer({ ...settings, showFloatingTimer: false }, timer)).toBe(false);
  });

  it('仅自动番茄钟的休息阶段触发强制休息', () => {
    const timer = { ...createInitialTimer(settings), status: 'running' as const, phase: 'shortBreak' as const, autoStarted: true };
    expect(shouldShowForcedBreak(settings, timer)).toBe(true);
    expect(shouldShowForcedBreak(settings, { ...timer, autoStarted: false })).toBe(false);
    expect(shouldShowForcedBreak(settings, { ...timer, phase: 'focus' })).toBe(false);
    expect(shouldShowForcedBreak({ ...settings, forceBreak: false }, timer)).toBe(false);
  });
});
