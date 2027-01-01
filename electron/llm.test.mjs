import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { createAnalysisDataFromLogs, createVirtualAnalysisData } from '../shared/analysis.js';
import { createEmptyDay } from '../shared/defaults.js';
import { fetchLlmModels, hasCompleteLlmConfig, normalizeOpenAiBaseUrl, parseLlmFocusClassification, requestDailyQuote, requestLlmAnalysis, requestLlmFocusClassification, resolveLlmConfig } from './llm.mjs';

let server;
let baseUrl;
const requests = [];

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => { body += chunk; });
    request.on('end', () => {
      requests.push({ url: request.url, authorization: request.headers.authorization, body });
      response.setHeader('Content-Type', 'application/json');
      if (request.url === '/v1/models') {
        response.end(JSON.stringify({ data: [{ id: 'virtual-beta' }, { id: 'virtual-alpha' }] }));
      } else if (request.url === '/v1/chat/completions') {
        const isQuote = body.includes('桌面效率软件标题栏');
        const isFocus = body.includes('电脑专注活动判定器');
        const content = isQuote
          ? '每日一句：“把此刻，过成值得记住的一页。”\n补充说明'
          : isFocus ? '```json\n{"isFocus":true,"category":"learning"}\n```' : '## 活动分析\n测试报告内容';
        response.end(JSON.stringify({ model: 'virtual-alpha', choices: [{ message: { content } }] }));
      } else {
        response.statusCode = 404;
        response.end(JSON.stringify({ error: { message: 'not found' } }));
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/v1`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

describe('OpenAI 兼容接口', () => {
  it('规范自定义接口地址', () => {
    expect(normalizeOpenAiBaseUrl('https://example.com/v1/chat/completions')).toBe('https://example.com/v1');
    expect(normalizeOpenAiBaseUrl('example.com/v1/models')).toBe('https://example.com/v1');
  });

  it('每日一句与智能分析共用同一套接口、密钥和默认模型', async () => {
    const sharedSettings = {
      llmBaseUrl: `${baseUrl}/chat/completions`,
      llmApiKey: ' test-key ',
      llmModel: ' virtual-beta ',
    };
    expect(hasCompleteLlmConfig(sharedSettings)).toBe(true);
    expect(hasCompleteLlmConfig({ ...sharedSettings, llmModel: '' })).toBe(false);
    expect(resolveLlmConfig(sharedSettings)).toEqual({ baseUrl, apiKey: 'test-key', model: 'virtual-beta' });

    await requestDailyQuote(sharedSettings);
    await requestLlmAnalysis(sharedSettings, createVirtualAnalysisData('daily', new Date('2026-12-30T09:00:00')), () => 0);
    const sharedRequests = requests.slice(-2);
    expect(sharedRequests).toHaveLength(2);
    for (const item of sharedRequests) {
      expect(item.url).toBe('/v1/chat/completions');
      expect(item.authorization).toBe('Bearer test-key');
      expect(JSON.parse(item.body).model).toBe('virtual-beta');
    }
  });

  it('获取模型并使用默认模型与指定随机角色风格生成活动分析', async () => {
    const requestStart = requests.length;
    const models = await fetchLlmModels({ baseUrl, apiKey: 'test-key' });
    expect(models).toEqual(['virtual-alpha', 'virtual-beta']);
    const result = await requestLlmAnalysis(
      { llmBaseUrl: baseUrl, llmApiKey: 'test-key', llmModel: models[0] },
      createVirtualAnalysisData('daily', new Date('2026-12-30T09:00:00')),
      () => 6,
    );
    expect(result.content).toContain('活动分析');
    expect(result.role).toBe('戴里克·伯格');
    expect(result.title).toBe('太阳');
    const currentRequests = requests.slice(requestStart);
    expect(currentRequests.map((item) => item.url)).toEqual(['/v1/models', '/v1/chat/completions']);
    expect(currentRequests.every((item) => item.authorization === 'Bearer test-key')).toBe(true);
    const requestBody = JSON.parse(currentRequests[1].body);
    expect(requestBody.temperature).toBe(0.3);
    expect(requestBody.messages[0].content).toContain('戴里克·伯格');
    expect(requestBody.messages[0].content).toContain('温和、自然、有分寸');
    expect(requestBody.messages[0].content).not.toContain('虚拟数据');
    expect(requestBody.messages[1].content).toContain('请生成昨日活动分析');
    expect(requestBody.messages[1].content).not.toContain('focus.ts —');
  });

  it('生成每日一句时不发送活动数据，并清理模型附加内容', async () => {
    const result = await requestDailyQuote({ llmBaseUrl: baseUrl, llmApiKey: 'test-key', llmModel: 'virtual-alpha' });
    expect(result).toEqual({ text: '把此刻，过成值得记住的一页。', model: 'virtual-alpha' });
    const requestBody = JSON.parse(requests.at(-1).body);
    expect(requestBody.temperature).toBe(0.9);
    expect(requestBody.messages).toHaveLength(2);
    expect(JSON.stringify(requestBody)).not.toContain('segments');
    expect(JSON.stringify(requestBody)).not.toContain('活动日志');
    expect(JSON.stringify(requestBody)).not.toContain('窗口标题');
  });

  it('真实日志请求只包含聚合数据，不包含窗口标题或活动片段', async () => {
    const current = {
      ...createEmptyDay('2026-12-29'),
      segments: [{
        id: 'private-segment', appName: 'Visual Studio Code', processName: 'Code', title: '机密需求文档.docx',
        start: '2026-12-29T01:00:00.000Z', end: '2026-12-29T02:00:00.000Z', duration: 3600, category: 'learning', isFocus: true,
      }],
      totalActiveSeconds: 3600,
      totalFocusSeconds: 1800,
    };
    const data = createAnalysisDataFromLogs('daily', [current], [createEmptyDay('2026-12-28')], new Date('2026-12-30T09:00:00'));
    await requestLlmAnalysis({ llmBaseUrl: baseUrl, llmApiKey: 'test-key', llmModel: 'virtual-alpha' }, data, () => 0);
    const requestBody = JSON.parse(requests.at(-1).body);
    const userPrompt = requestBody.messages[1].content;
    expect(userPrompt).toContain('Visual Studio Code');
    expect(userPrompt).toContain('"dataMode":"local"');
    expect(userPrompt).toContain('"activeSeconds":3600');
    expect(userPrompt).not.toContain('机密需求文档.docx');
    expect(userPrompt).not.toContain('private-segment');
    expect(userPrompt).not.toContain('"segments"');
  });
});


describe('LLM 语义专注判断', () => {
  it('解析严格 JSON 与 Markdown 包裹的模型结果，并拒绝无效字段', () => {
    expect(parseLlmFocusClassification('{"isFocus":false,"category":"entertainment"}'))
      .toEqual({ isFocus: false, category: 'entertainment' });
    expect(parseLlmFocusClassification('```json\n{"isFocus":true,"category":"learning"}\n```'))
      .toEqual({ isFocus: true, category: 'learning' });
    expect(() => parseLlmFocusClassification('不是 JSON')).toThrow();
    expect(() => parseLlmFocusClassification('{"isFocus":"yes","category":"learning"}')).toThrow();
    expect(() => parseLlmFocusClassification('{"isFocus":true,"category":"idle"}')).toThrow();
  });

  it('与每日一句、智能分析共用配置，只发送当前应用与窗口标题', async () => {
    const settings = { llmBaseUrl: baseUrl, llmApiKey: 'test-key', llmModel: 'virtual-beta' };
    const result = await requestLlmFocusClassification(settings, {
      appName: 'Microsoft Edge', processName: 'msedge', title: 'Transformer 论文精讲 - bilibili',
    });
    expect(result).toEqual({ isFocus: true, category: 'learning', model: 'virtual-alpha' });
    const request = requests.at(-1);
    expect(request.url).toBe('/v1/chat/completions');
    expect(request.authorization).toBe('Bearer test-key');
    const body = JSON.parse(request.body);
    expect(body.model).toBe('virtual-beta');
    expect(body.temperature).toBe(0);
    expect(body.messages[0].content).toContain('阅读文献');
    expect(body.messages[0].content).toContain('知识型视频');
    expect(body.messages[0].content).toContain('AI Agent');
    expect(body.messages[1].content).toContain('Transformer 论文精讲');
    expect(JSON.stringify(body)).not.toContain('segments');
    expect(JSON.stringify(body)).not.toContain('活动日志');
  });
});
