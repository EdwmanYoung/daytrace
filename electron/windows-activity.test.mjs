import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { decodeActivityOutput, encodePowerShellCommand } from './windows-activity.mjs';

const execFileAsync = promisify(execFile);

describe('Windows 活动采集编码', () => {
  it('使用 UTF-8 Base64 解码中文活动数据', () => {
    const original = { title: '微信 · 迹刻 Daytrace', processName: 'Weixin', appName: '微信' };
    const stdout = Buffer.from(JSON.stringify(original), 'utf8').toString('base64');
    expect(decodeActivityOutput(stdout)).toEqual(original);
  });

  it('PowerShell 命令使用 UTF-16LE 编码', () => {
    const script = "Write-Output '微信'";
    expect(Buffer.from(encodePowerShellCommand(script), 'base64').toString('utf16le')).toBe(script);
  });

  it.runIf(process.platform === 'win32')('真实 PowerShell 往返不丢失中文', async () => {
    const script = `$json = [PSCustomObject]@{ title = '微信 · 论文阅读'; processName = 'Weixin' } | ConvertTo-Json -Compress; [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))`;
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodePowerShellCommand(script)], { windowsHide: true, timeout: 5000 });
    expect(decodeActivityOutput(stdout).title).toBe('微信 · 论文阅读');
  });
});
