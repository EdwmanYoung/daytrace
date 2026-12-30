// Electron 宿主以 RUN_AS_NODE 方式启动脚本时，yargs 会多保留一个脚本路径。
// 仅在检测到该环境时修正参数，普通 Node.js 保持默认行为。
if (process.versions.electron) process.argv.splice(1, 1);
process.noAsar = true;
process.env.ELECTRON_NO_ASAR = '1';
require('../node_modules/electron-builder/cli.js');
