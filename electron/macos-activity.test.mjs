import { describe, expect, it } from 'vitest';
import { decodeMacActivityOutput } from './macos-activity.mjs';

describe('macOS 活动采集协议', () => {
  it('保留应用名称、Bundle ID 与 Unicode 窗口标题', () => {
    const sample = decodeMacActivityOutput(JSON.stringify({
      processId: 204,
      processName: 'com.microsoft.VSCode',
      appName: 'Visual Studio Code',
      title: '论文阅读 📚 — Chapter 2',
      titleAvailable: true,
    }));
    expect(sample).toEqual({
      processId: 204,
      processName: 'com.microsoft.VSCode',
      appName: 'Visual Studio Code',
      title: '论文阅读 📚 — Chapter 2',
      titleAvailable: true,
    });
  });

  it('读取音频播放状态并兼容旧版采集器', () => {
    const sample = decodeMacActivityOutput(JSON.stringify({
      processId: 20, processName: 'com.google.Chrome', appName: 'Google Chrome', title: '课程视频', titleAvailable: true, audioPlaying: true,
    }));
    expect(sample.audioPlaying).toBe(true);
    expect(() => decodeMacActivityOutput(JSON.stringify({
      processId: 20, processName: 'com.google.Chrome', appName: 'Google Chrome', title: '课程视频', titleAvailable: true, audioPlaying: 'yes',
    }))).toThrow();
  });

  it('未获权限时仍返回应用级活动', () => {
    const sample = decodeMacActivityOutput(JSON.stringify({
      processId: 18, processName: 'com.apple.Safari', appName: 'Safari', title: 'Safari', titleAvailable: false,
    }));
    expect(sample.title).toBe('Safari');
    expect(sample.titleAvailable).toBe(false);
  });

  it('拒绝空进程、缺失字段和异常进程号', () => {
    expect(decodeMacActivityOutput('null')).toBeNull();
    expect(() => decodeMacActivityOutput('{}')).toThrow('Invalid macOS');
    expect(() => decodeMacActivityOutput('not json')).toThrow();
    expect(() => decodeMacActivityOutput(JSON.stringify({
      processId: -1, processName: 'Code', appName: 'Code', title: 'Code', titleAvailable: false,
    }))).toThrow();
  });
});
