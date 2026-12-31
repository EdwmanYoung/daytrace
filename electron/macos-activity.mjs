import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const collectorPath = fileURLToPath(new URL('./macos-activity', import.meta.url));

export function decodeMacActivityOutput(line) {
  if (line === 'null') return null;
  const sample = JSON.parse(line);
  if (!sample || typeof sample !== 'object'
    || !Number.isSafeInteger(sample.processId) || sample.processId < 0
    || typeof sample.processName !== 'string' || typeof sample.appName !== 'string'
    || typeof sample.title !== 'string' || typeof sample.titleAvailable !== 'boolean'
    || (sample.audioPlaying !== undefined && typeof sample.audioPlaying !== 'boolean')) {
    throw new Error('Invalid macOS foreground collector response');
  }
  return {
    processId: sample.processId,
    processName: sample.processName.trim() || sample.appName.trim() || 'Unknown',
    appName: sample.appName.trim() || sample.processName.trim() || '未知应用',
    title: sample.title.trim() || sample.appName.trim() || '无标题窗口',
    titleAvailable: sample.titleAvailable,
    ...(typeof sample.audioPlaying === 'boolean' ? { audioPlaying: sample.audioPlaying } : {}),
  };
}

export class MacForegroundCollector {
  #child = null;
  #pending = null;

  #start() {
    const child = spawn(collectorPath, { stdio: ['pipe', 'pipe', 'ignore'] });
    this.#child = child;
    const failed = () => { if (this.#child === child) this.stop(); };
    child.on('error', failed);
    child.stdin.on('error', failed);
    child.stdout.on('error', failed);
    child.on('close', failed);
    createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
      if (this.#child !== child || !this.#pending) return;
      try {
        this.#pending.finish(decodeMacActivityOutput(line));
      } catch {
        this.stop();
      }
    });
  }

  sample() {
    if (process.platform !== 'darwin') return Promise.resolve(null);
    if (this.#pending) return this.#pending.promise;
    if (!this.#child) this.#start();
    let finish;
    const promise = new Promise((resolve) => {
      const timeout = setTimeout(() => this.stop(), 2000);
      finish = (sample) => {
        clearTimeout(timeout);
        this.#pending = null;
        resolve(sample);
      };
    });
    this.#pending = { promise, finish };
    this.#child.stdin.write('sample\n');
    return promise;
  }

  stop() {
    const child = this.#child;
    this.#child = null;
    this.#pending?.finish(null);
    if (child) {
      child.stdin.end();
      child.kill();
    }
  }
}
