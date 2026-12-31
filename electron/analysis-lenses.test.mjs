import { describe, expect, it } from 'vitest';
import { ANALYSIS_ROLES, createAnalysisPrompt, selectAnalysisRole } from './analysis-lenses.mjs';

const EXPECTED_PATHWAYS = [
  ['愚者', '占卜家'], ['门', '学徒'], ['错误', '偷盗者'], ['空想家', '观众'],
  ['太阳', '歌颂者'], ['暴君', '水手'], ['白塔', '阅读者'], ['倒吊人', '秘祈人'],
  ['黑暗', '不眠者'], ['死神', '收尸人'], ['黄昏巨人', '战士'], ['红祭司', '猎人'],
  ['魔女', '刺客'], ['隐者', '窥秘人'], ['完美者', '通识者'], ['命运之轮', '怪物'],
  ['母亲', '耕种者'], ['月亮', '药师'], ['深渊', '罪犯'], ['被缚者', '囚犯'],
  ['黑皇帝', '律师'], ['审判者', '仲裁人'],
];

describe('随机角色语言风格', () => {
  it('完整对应22条途径的序列0与序列9', () => {
    expect(ANALYSIS_ROLES).toHaveLength(22);
    expect(ANALYSIS_ROLES.map(({ name, pathway }) => [name, pathway])).toEqual(EXPECTED_PATHWAYS);
    expect(ANALYSIS_ROLES.map(({ name }) => name)).not.toContain('世界');
    expect(new Set(ANALYSIS_ROLES.map(({ persona }) => persona)).size).toBe(22);
    expect(new Set(ANALYSIS_ROLES.map(({ voice }) => voice)).size).toBe(22);
    for (const role of ANALYSIS_ROLES) {
      expect(role.persona).toBeTruthy();
      expect(role.voice).toBeTruthy();
      expect(role.rhetoric).toBeTruthy();
      expect(role.constraint).toBeTruthy();
    }
  });

  it('使用随机数索引单次抽取一种角色风格，并校验边界', () => {
    expect(selectAnalysisRole(() => 0).name).toBe('愚者');
    expect(selectAnalysisRole(() => 6).name).toBe('白塔');
    expect(selectAnalysisRole(() => 10).name).toBe('黄昏巨人');
    expect(selectAnalysisRole(() => 10).pathway).toBe('战士');
    expect(selectAnalysisRole(() => 21).name).toBe('审判者');
    expect(() => selectAnalysisRole(() => 22)).toThrow(RangeError);
    expect(() => selectAnalysisRole(() => -1)).toThrow(RangeError);
  });

  it('把公共证据纪律与单条角色语言风格写入中文Markdown提示词', () => {
    const data = { kind: 'daily', periodStart: '2026-12-29', periodEnd: '2026-12-29', apps: [] };
    const prompt = createAnalysisPrompt(data, selectAnalysisRole(() => 6));
    expect(prompt.system).toContain('本次采用《诡秘之主》“白塔”途径的角色语言风格');
    expect(prompt.system).toContain('序列 9 为“阅读者”');
    expect(prompt.system).toContain('本次角色语言风格：');
    expect(prompt.system).toContain('语言节奏：');
    expect(prompt.system).toContain('修辞意象：');
    expect(prompt.system).toContain('原作意象最多使用 3 处');
    expect(prompt.system).toContain('[事实]、[推断]、[建议]');
    expect(prompt.system).toContain('数据缺口');
    expect(prompt.system).toContain('中文 Markdown');
    expect(prompt.system).not.toContain('分析透镜');
    expect(prompt.system).not.toContain('虚拟数据');
    expect(prompt.user).toContain('请生成昨日活动分析');
    expect(prompt.user).toContain('一种角色语言风格');
    expect(prompt.user).toContain('2026-12-29');
  });
});
