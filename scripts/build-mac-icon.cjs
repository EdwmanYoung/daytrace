const { execFileSync } = require('node:child_process');
const { mkdirSync, rmSync } = require('node:fs');
const path = require('node:path');

if (process.platform === 'darwin') {
  const root = path.join(__dirname, '..');
  const source = path.join(root, 'assets', 'icon.png');
  const iconset = path.join(root, 'assets', 'icon.iconset');
  rmSync(iconset, { recursive: true, force: true });
  mkdirSync(iconset, { recursive: true });
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const pixels = size * scale;
      const suffix = scale === 2 ? '@2x' : '';
      const output = path.join(iconset, `icon_${size}x${size}${suffix}.png`);
      execFileSync('sips', ['-z', String(pixels), String(pixels), source, '--out', output], { stdio: 'ignore' });
    }
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.join(root, 'assets', 'icon.icns')], { stdio: 'inherit' });
}
