import { describe, expect, it } from 'vitest';
import { ANALYSIS_LENSES, createAnalysisPrompt, selectAnalysisLens } from './analysis-lenses.mjs';

const EXPECTED_NAMES = [
  '愚者', '门', '错误', '母亲', '魔女', '黑皇帝', '暴君', '审判者', '隐者', '命运之轮', '空想家',
  '倒吊人', '死神', '被缚者', '深渊', '白塔', '黑暗', '月亮', '太阳', '完美者', '红祭司', '世界',
];

describe('随机分析透镜', () => {
  it('完整保留22种独立透镜', () => {
    expect(ANALYSIS_LENSES).toHaveLength(22);
    expect(ANALYSIS_LENSES.map(({ name }) => name)).toEqual(EXPECTED_NAMES);
    expect(new Set(ANALYSIS_LENSES.map(({ question }) => question)).size).toBe(22);
    for (const lens of ANALYSIS_LENSES) {
      expect(lens.evidence).toBeTruthy();
      expect(lens.tone).toBeTruthy();
      expect(lens.constraint).toBeTruthy();
    }
  });

  it('使用随机数索引单次抽取一条，并校验边界', () => {
    expect(selectAnalysisLens(() => 0).name).toBe('愚者');
    expect(selectAnalysisLens(() => 15).name).toBe('白塔');
    expect(selectAnalysisLens(() => 21).name).toBe('世界');
    expect(() => selectAnalysisLens(() => 22)).toThrow(RangeError);
    expect(() => selectAnalysisLens(() => -1)).toThrow(RangeError);
  });

  it('把公共证据纪律与单条风格写入中文Markdown提示词', () => {
    const data = { kind: 'daily', periodStart: '2026-12-29', periodEnd: '2026-12-29', apps: [] };
    const prompt = createAnalysisPrompt(data, selectAnalysisLens(() => 15));
    expect(prompt.system).toContain('本次只采用“白塔”分析透镜');
    expect(prompt.system).toContain('[事实]、[推断]、[建议]');
    expect(prompt.system).toContain('数据缺口');
    expect(prompt.system).toContain('中文 Markdown');
    expect(prompt.system).not.toContain('只输出JSON');
    expect(prompt.system).not.toContain('虚拟数据');
    expect(prompt.user).toContain('请生成昨日活动分析');
    expect(prompt.user).toContain('2026-12-29');
  });
});
