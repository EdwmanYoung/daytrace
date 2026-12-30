import { describe, expect, it } from 'vitest';
import { presentActivityTitle, presentDayLog } from './activity-presentation.mjs';
import { TextDecoder } from 'node:util';

describe('历史乱码的非破坏性展示', () => {
  it('正常中文标题原样保留', () => {
    expect(presentActivityTitle({ title: '微信 · 项目讨论', appName: '微信' })).toBe('微信 · 项目讨论');
  });

  it('恢复误按 Windows-1252 解码的 UTF-8 中文标题', () => {
    const title = '微信 · 研究 😀';
    const garbled = new TextDecoder('windows-1252').decode(Buffer.from(title));
    expect(presentActivityTitle({ title: garbled })).toBe(title);
    expect(presentActivityTitle({ title: 'Réunion — déjà vu' })).toBe('Réunion — déjà vu');
  });

  it('应用自身标题可以可靠恢复', () => {
    expect(presentActivityTitle({ title: '���� Daytrace', appName: 'electron' })).toBe('迹刻 Daytrace');
  });

  it('无法恢复的历史标题明确标注且不修改原始日志', () => {
    const day = { segments: [{ title: '΢��', appName: '微信', processName: 'Weixin' }] };
    const presented = presentDayLog(day);
    expect(presented.segments[0].title).toBe('微信（历史标题编码损坏，无法恢复）');
    expect(day.segments[0].title).toBe('΢��');
  });
});
