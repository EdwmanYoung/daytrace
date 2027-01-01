import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./foreground-collector.cs', import.meta.url), 'utf8');

describe('Windows Core Audio COM 接口约定', () => {
  it('保留 IMMDeviceEnumerator 的真实方法顺序，避免播放状态读取错位', () => {
    const body = source.match(/internal interface IMMDeviceEnumerator\s*\{([\s\S]*?)\}/)?.[1];
    expect(body).toBeTruthy();
    const methods = [...body.matchAll(/\bint\s+(EnumAudioEndpoints|GetDefaultAudioEndpoint)\s*\(/g)].map((match) => match[1]);
    expect(methods).toEqual(['EnumAudioEndpoints', 'GetDefaultAudioEndpoint']);
    expect(body).toContain('EnumAudioEndpoints(EDataFlow dataFlow, uint stateMask, out IntPtr deviceCollection)');
  });
});
