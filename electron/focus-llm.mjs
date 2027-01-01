export function focusActivityKey(activity) {
  return [activity?.processName, activity?.appName, activity?.title]
    .map((value) => String(value || '').trim().toLowerCase())
    .join('\u0000');
}

// 语义识别只在活动上下文变化时发起；采集循环始终先使用本地规则，不等待网络。
export class LlmFocusClassifier {
  #request;
  #now;
  #minIntervalMs;
  #retryDelayMs;
  #maxEntries;
  #cache = new Map();
  #pending = new Map();
  #failures = new Map();
  #nextRequestAt = 0;
  #generation = 0;

  constructor(request, options = {}) {
    this.#request = request;
    this.#now = options.now || (() => Date.now());
    this.#minIntervalMs = options.minIntervalMs ?? 15_000;
    this.#retryDelayMs = options.retryDelayMs ?? 300_000;
    this.#maxEntries = options.maxEntries ?? 80;
  }

  resolve(activity, settings) {
    const key = focusActivityKey(activity);
    if (this.#cache.has(key)) return this.#cache.get(key);
    const now = this.#now();
    if (!String(activity?.title || '').trim() || this.#pending.has(key)
      || now < this.#nextRequestAt || (this.#failures.get(key) || 0) > now) return null;

    this.#nextRequestAt = now + this.#minIntervalMs;
    const generation = this.#generation;
    const pending = Promise.resolve()
      .then(() => this.#request(settings, {
        appName: String(activity.appName || '').slice(0, 200),
        processName: String(activity.processName || '').slice(0, 200),
        title: String(activity.title || '').slice(0, 500),
      }))
      .then((result) => {
        if (generation !== this.#generation) return null;
        if (this.#cache.size >= this.#maxEntries) this.#cache.delete(this.#cache.keys().next().value);
        this.#cache.set(key, result);
        this.#failures.delete(key);
        return result;
      })
      .catch(() => {
        if (generation === this.#generation) this.#failures.set(key, this.#now() + this.#retryDelayMs);
        return null;
      })
      .finally(() => {
        if (this.#pending.get(key) === pending) this.#pending.delete(key);
      });
    this.#pending.set(key, pending);
    return null;
  }

  clear() {
    this.#generation++;
    this.#cache.clear();
    this.#failures.clear();
    this.#nextRequestAt = 0;
  }

  async idle() {
    await Promise.all([...this.#pending.values()]);
  }

  get cacheSize() {
    return this.#cache.size;
  }
}
