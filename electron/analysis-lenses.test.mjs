import { describe, expect, it } from 'vitest';
import { ANALYSIS_ROLES, createAnalysisPrompt, selectAnalysisRole } from './analysis-lenses.mjs';

const EXPECTED_ROLES = [
  ['克莱恩·莫雷蒂', '愚者'], ['奥黛丽·霍尔', '正义'], ['伦纳德·米切尔', '星星'],
  ['阿蒙', '错误'], ['阿尔杰·威尔逊', '倒吊人'], ['佛尔思·沃尔', '魔术师'], ['戴里克·伯格', '太阳'],
];

describe('七种经典角色语言风格', () => {
  it('保留七位经典角色及各自独立的人物表达设定', () => {
    expect(ANALYSIS_ROLES).toHaveLength(7);
    expect(ANALYSIS_ROLES.map(({ name, title }) => [name, title])).toEqual(EXPECTED_ROLES);
    expect(new Set(ANALYSIS_ROLES.map(({ persona }) => persona)).size).toBe(7);
    expect(new Set(ANALYSIS_ROLES.map(({ voice }) => voice)).size).toBe(7);
    for (const role of ANALYSIS_ROLES) {
      expect(role.persona).toBeTruthy();
      expect(role.voice).toBeTruthy();
      expect(role.rhetoric).toBeTruthy();
      expect(role.constraint).toBeTruthy();
    }
  });

  it('使用随机数单次抽取一种角色并校验边界', () => {
    expect(selectAnalysisRole(() => 0).name).toBe('克莱恩·莫雷蒂');
    expect(selectAnalysisRole(() => 3).name).toBe('阿蒙');
    expect(selectAnalysisRole(() => 6).name).toBe('戴里克·伯格');
    expect(selectAnalysisRole(() => 6).title).toBe('太阳');
    expect(() => selectAnalysisRole(() => 7)).toThrow(RangeError);
    expect(() => selectAnalysisRole(() => -1)).toThrow(RangeError);
  });

  it('要求自然温和的总结，并让软件负责数据图表', () => {
    const data = { kind: 'daily', periodStart: '2026-12-29', periodEnd: '2026-12-29', apps: [] };
    const prompt = createAnalysisPrompt(data, selectAnalysisRole(() => 1));
    expect(prompt.system).toContain('奥黛丽·霍尔');
    expect(prompt.system).toContain('温和、自然、有分寸');
    expect(prompt.system).toContain('不要审问、训诫、打鸡血');
    expect(prompt.system).toContain('不必逐句标注事实、推断和建议');
    expect(prompt.system).toContain('软件绘制成图表');
    expect(prompt.system).toContain('原作意象最多使用 2 处');
    expect(prompt.system).not.toContain('[事实]、[推断]、[建议]');
    expect(prompt.system).not.toContain('虚拟数据');
    expect(prompt.user).toContain('请生成昨日活动分析');
    expect(prompt.user).toContain('数据图表由软件另行呈现');
    expect(prompt.user).toContain('2026-12-29');
  });
});
