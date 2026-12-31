import { describe, expect, it } from 'vitest';
import { cleanGeneratedQuote, createLocalDailyQuote, normalizeMottoText, resolveDailyQuote, shouldGenerateDailyQuote } from './daily-quote.js';

describe('每日一句', () => {
  it('自定义座右铭优先，并清理换行和首尾空白', () => {
    const result = resolveDailyQuote({ date: '2026-12-31', mottoText: '  保持好奇，\n保持专注。  ' });
    expect(result).toMatchObject({ text: '保持好奇，保持专注。', source: 'custom' });
    expect(normalizeMottoText('a'.repeat(100))).toHaveLength(80);
  });

  it('同一天复用模型缓存，清除座右铭后仍可使用当天缓存', () => {
    const cached = { date: '2026-12-31', text: '“把今天过好。”', source: 'llm' as const, model: 'test-model', generatedAt: '2026-12-31T01:00:00.000Z' };
    expect(resolveDailyQuote({ date: '2026-12-31', cached })).toEqual({ ...cached, text: '把今天过好。' });
  });

  it('日期变化时不复用昨日模型短句', () => {
    const cached = { date: '2026-12-30', text: '昨日短句', source: 'llm' as const, model: 'test-model', generatedAt: '2026-12-30T01:00:00.000Z' };
    const result = resolveDailyQuote({ date: '2026-12-31', cached });
    expect(result.source).toBe('local');
    expect(result.date).toBe('2026-12-31');
  });

  it('清理模型附带的标签、引号和多余换行', () => {
    expect(cleanGeneratedQuote('每日一句：“认真生活，安静生长。”\n希望你喜欢。')).toBe('认真生活，安静生长。');
    expect(cleanGeneratedQuote('```text\n“一步一步来。”\n```')).toBe('一步一步来。');
    expect(cleanGeneratedQuote('')).toBe('');
  });

  it('本地回退短句按日期稳定且不会为空', () => {
    const first = createLocalDailyQuote('2026-12-31', '2026-12-31T01:00:00.000Z');
    expect(first).toEqual(createLocalDailyQuote('2026-12-31', '2026-12-31T01:00:00.000Z'));
    expect(first.text.length).toBeGreaterThan(0);
    expect(first.source).toBe('local');
  });

  it('每日模式复用当天缓存，日期变化时才自动生成', () => {
    const cached = { date: '2026-12-31', text: '今日短句', source: 'llm' as const };
    expect(shouldGenerateDailyQuote({ date: '2026-12-31', cached, mode: 'daily', trigger: 'daily' })).toBe(false);
    expect(shouldGenerateDailyQuote({ date: '2026-12-31', cached, mode: 'daily', trigger: 'window' })).toBe(false);
    expect(shouldGenerateDailyQuote({ date: '2027-01-01', cached, mode: 'daily', trigger: 'daily' })).toBe(true);
  });

  it('窗口模式只在打开窗口时更新，手动刷新始终重新生成', () => {
    const cached = { date: '2026-12-31', text: '今日短句', source: 'local' as const };
    expect(shouldGenerateDailyQuote({ date: '2026-12-31', cached, mode: 'window', trigger: 'daily' })).toBe(false);
    expect(shouldGenerateDailyQuote({ date: '2026-12-31', cached, mode: 'window', trigger: 'window' })).toBe(true);
    expect(shouldGenerateDailyQuote({ date: '2026-12-31', cached, mode: 'daily', trigger: 'manual', force: true })).toBe(true);
  });
});
