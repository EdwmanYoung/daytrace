import { describe, expect, it } from 'vitest';
import { activitySampleCommand, decodeActivityOutput } from './windows-activity.mjs';

const encode = (value) => Buffer.from(value, 'utf8').toString('base64');

describe('Windows 活动采集编码', () => {
  it('完整还原中文、表情和制表符', () => {
    const title = '微信 · 论文阅读 😀\t第二部分';
    expect(decodeActivityOutput(`123\t${encode('微信')}\t${encode(title)}`))
      .toEqual({ processId: 123, processName: '微信', title });
  });

  it('读取真实音频播放状态并兼容旧版采集协议', () => {
    expect(decodeActivityOutput(`123\t${encode('msedge')}\t${encode('课程视频')}\t1`))
      .toEqual({ processId: 123, processName: 'msedge', title: '课程视频', audioPlaying: true });
    expect(decodeActivityOutput(`123\t${encode('msedge')}\t${encode('已暂停')}\t0`).audioPlaying).toBe(false);
    expect(decodeActivityOutput(`123\t${encode('Code')}\t${encode('main.ts')}`)).not.toHaveProperty('audioPlaying');
    expect(() => decodeActivityOutput(`123\t${encode('Code')}\t${encode('main.ts')}\tyes`)).toThrow();
  });

  it('区分无前台窗口、无标题窗口和截断或无效的消息', () => {
    expect(decodeActivityOutput('-')).toBeNull();
    expect(decodeActivityOutput(`123\t${encode('Code')}\t`).title).toBe('无标题窗口');
    expect(() => decodeActivityOutput('123\tCode')).toThrow();
    expect(() => decodeActivityOutput('123\tQQ==\t/w==')).toThrow();
  });
});


describe('Windows 音频采样协议', () => {
  it('普通采样不枚举音频会话，仅按需启用音频检测', () => {
    expect(activitySampleCommand()).toBe('sample\n');
    expect(activitySampleCommand(false)).toBe('sample\n');
    expect(activitySampleCommand(true)).toBe('sample-audio\n');
  });
});
