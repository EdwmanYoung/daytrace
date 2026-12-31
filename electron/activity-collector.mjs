import { ForegroundCollector } from './windows-activity.mjs';
import { MacForegroundCollector } from './macos-activity.mjs';

export class ActivityCollector {
  #collector = process.platform === 'darwin' ? new MacForegroundCollector() : new ForegroundCollector();

  sample(includeAudio = false) {
    return this.#collector.sample(includeAudio);
  }

  stop() {
    this.#collector.stop();
  }
}
