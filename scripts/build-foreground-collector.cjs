const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

if (process.platform === 'win32') {
  const compiler = ['Framework64', 'Framework']
    .map((framework) => path.join(process.env.SystemRoot, 'Microsoft.NET', framework, 'v4.0.30319', 'csc.exe'))
    .find(existsSync);
  if (!compiler) throw new Error('The Windows .NET Framework 4.x C# compiler is required to build the foreground collector.');

  const electronDir = path.join(__dirname, '../electron');
  execFileSync(compiler, [
    '/nologo',
    '/optimize+',
    '/target:exe',
    '/out:' + path.join(electronDir, 'foreground-collector.exe'),
    path.join(electronDir, 'foreground-collector.cs'),
  ], { windowsHide: true, stdio: 'inherit' });
} else if (process.platform === 'darwin') {
  const electronDir = path.join(__dirname, '../electron');
  execFileSync('swiftc', [
    '-Onone',
    '-o', path.join(electronDir, 'macos-activity'),
    path.join(electronDir, 'macos-activity.swift'),
  ], { stdio: 'inherit' });
}
