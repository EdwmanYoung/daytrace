import { describe, expect, it } from 'vitest';
import { decodeActivityOutput } from './windows-activity.mjs';

const encode = (value) => Buffer.from(value, 'utf8').toString('base64');

describe('Windows 活动采集编码', () => {
  it('完整还原中文、表情和制表符', () => {
    const title = '微信 · 论文阅读 😀\t第二部分';
    expect(decodeActivityOutput(`123\t${encode('微信')}\t${encode(title)}`))
      .toEqual({ processId: 123, processName: '微信', title });
  });

  it('区分无前台窗口、无标题窗口和截断或无效的消息', () => {
    expect(decodeActivityOutput('-')).toBeNull();
    expect(decodeActivityOutput(`123\t${encode('Code')}\t`).title).toBe('无标题窗口');
    expect(() => decodeActivityOutput('123\tCode')).toThrow();
    expect(() => decodeActivityOutput('123\tQQ==\t/w==')).toThrow();
  });
});
