import { describe, expect, it, vi } from 'vitest';
import { focusActivityKey, LlmFocusClassifier } from './focus-llm.mjs';

const activity = { appName: 'Microsoft Edge', processName: 'msedge', title: 'Transformer 论文精讲' };

describe('LLM 专注判断缓存与限流', () => {
  it('同一活动只请求一次，后续直接读取缓存', async () => {
    const request = vi.fn(async () => ({ isFocus: true, category: 'learning', model: 'test' }));
    const classifier = new LlmFocusClassifier(request, { now: () => 0 });
    expect(classifier.resolve(activity, {})).toBeNull();
    await classifier.idle();
    expect(classifier.resolve(activity, {})).toEqual({ isFocus: true, category: 'learning', model: 'test' });
    expect(request).toHaveBeenCalledTimes(1);
    expect(classifier.cacheSize).toBe(1);
  });

  it('活动变化时遵守请求间隔，并只发送当前活动', async () => {
    let now = 0;
    const request = vi.fn(async (_settings, value) => ({ isFocus: true, category: 'learning', value }));
    const classifier = new LlmFocusClassifier(request, { now: () => now, minIntervalMs: 15_000 });
    classifier.resolve(activity, { apiKey: 'private' });
    classifier.resolve({ ...activity, title: '另一个标题' }, {});
    await classifier.idle();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1]).toEqual(activity);

    now = 15_000;
    classifier.resolve({ ...activity, title: '另一个标题' }, {});
    await classifier.idle();
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][1].title).toBe('另一个标题');
  });

  it('请求失败后短时间不重试，清空后允许重新识别', async () => {
    let now = 0;
    const request = vi.fn(async () => { throw new Error('offline'); });
    const classifier = new LlmFocusClassifier(request, { now: () => now, minIntervalMs: 10, retryDelayMs: 1000 });
    classifier.resolve(activity, {});
    await classifier.idle();
    now = 20;
    classifier.resolve(activity, {});
    await classifier.idle();
    expect(request).toHaveBeenCalledTimes(1);

    classifier.clear();
    classifier.resolve(activity, {});
    await classifier.idle();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('忽略空标题并规范化缓存键', async () => {
    const request = vi.fn(async () => ({ isFocus: false, category: 'other' }));
    const classifier = new LlmFocusClassifier(request);
    classifier.resolve({ ...activity, title: ' ' }, {});
    await classifier.idle();
    expect(request).not.toHaveBeenCalled();
    expect(focusActivityKey(activity)).toBe(focusActivityKey({ ...activity, appName: 'microsoft edge', title: 'Transformer 论文精讲' }));
  });
});
