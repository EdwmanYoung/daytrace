import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

const collectorPath = fileURLToPath(new URL('./foreground-collector.exe', import.meta.url));
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function decodeActivityOutput(line) {
  if (line === '-') return null;
  const fields = line.split('\t');
  if (![3, 4].includes(fields.length) || !/^\d+$/.test(fields[0])
    || (fields.length === 4 && !/^[01]$/.test(fields[3]))
    || fields.slice(1, 3).some((field) => !/^[A-Za-z0-9+/]*={0,2}$/.test(field) || field.length % 4 !== 0)) {
    throw new Error('Invalid foreground collector response');
  }
  return {
    processId: Number(fields[0]),
    processName: decoder.decode(Buffer.from(fields[1], 'base64')) || 'Unknown',
    title: decoder.decode(Buffer.from(fields[2], 'base64')) || '无标题窗口',
    ...(fields.length === 4 ? { audioPlaying: fields[3] === '1' } : {}),
  };
}

export function activitySampleCommand(includeAudio = false) {
  return includeAudio ? 'sample-audio\n' : 'sample\n';
}

export class ForegroundCollector {
  #child = null;
  #pending = null;

  #start() {
    const child = spawn(collectorPath, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    this.#child = child;
    const failed = () => { if (this.#child === child) this.stop(); };
    child.on('error', failed);
    child.stdin.on('error', failed);
    child.stdout.on('error', failed);
    child.on('close', failed);
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (this.#child !== child || !this.#pending) return;
      try {
        this.#pending.finish(decodeActivityOutput(line));
      } catch {
        this.stop();
      }
    });
  }

  sample(includeAudio = false) {
    if (process.platform !== 'win32') return Promise.resolve(null);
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
    this.#child.stdin.write(activitySampleCommand(includeAudio));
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
