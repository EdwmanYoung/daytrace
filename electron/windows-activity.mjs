import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const WINDOW_SCRIPT = String.raw`
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public class ForegroundWindow {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", EntryPoint="GetWindowTextW", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
'@
$handle = [ForegroundWindow]::GetForegroundWindow()
$builder = New-Object System.Text.StringBuilder 1024
[void][ForegroundWindow]::GetWindowText($handle, $builder, 1024)
[uint32]$processId = 0
[void][ForegroundWindow]::GetWindowThreadProcessId($handle, [ref]$processId)
$process = Get-Process -Id $processId -ErrorAction SilentlyContinue
$json = [PSCustomObject]@{
  title = $builder.ToString()
  processName = if ($process) { $process.ProcessName } else { 'Unknown' }
  appName = if ($process) { $process.MainWindowTitle } else { 'Unknown' }
} | ConvertTo-Json -Compress
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
`;

export function encodePowerShellCommand(script) {
  return Buffer.from(script, 'utf16le').toString('base64');
}

export function decodeActivityOutput(stdout) {
  const json = Buffer.from(String(stdout).trim(), 'base64').toString('utf8');
  return JSON.parse(json);
}

export async function getForegroundActivity() {
  if (process.platform !== 'win32') {
    return { title: '桌面活动捕获仅在 Windows 上可用', processName: 'Desktop', appName: '桌面' };
  }
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePowerShellCommand(WINDOW_SCRIPT)],
      { windowsHide: true, timeout: 4000, maxBuffer: 1024 * 1024, encoding: 'utf8' },
    );
    const activity = decodeActivityOutput(stdout);
    return {
      title: String(activity.title || '无标题窗口').slice(0, 500),
      processName: String(activity.processName || 'Unknown').slice(0, 160),
      appName: String(activity.processName || 'Unknown').slice(0, 160),
    };
  } catch {
    return null;
  }
}
