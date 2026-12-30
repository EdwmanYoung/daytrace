import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer } from 'node:http';
import { createVirtualAnalysisData } from '../shared/analysis.js';
import { fetchLlmModels, normalizeOpenAiBaseUrl, requestLlmAnalysis } from './llm.mjs';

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
        response.end(JSON.stringify({ model: 'virtual-alpha', choices: [{ message: { content: '## 活动分析\n测试报告内容' } }] }));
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

  it('获取模型并使用默认模型与指定随机透镜生成活动分析', async () => {
    const models = await fetchLlmModels({ baseUrl, apiKey: 'test-key' });
    expect(models).toEqual(['virtual-alpha', 'virtual-beta']);
    const result = await requestLlmAnalysis(
      { llmBaseUrl: baseUrl, llmApiKey: 'test-key', llmModel: models[0] },
      createVirtualAnalysisData('daily', new Date('2026-12-30T09:00:00')),
      () => 15,
    );
    expect(result.content).toContain('活动分析');
    expect(result.lens).toBe('白塔');
    expect(requests.map((item) => item.url)).toEqual(['/v1/models', '/v1/chat/completions']);
    expect(requests.every((item) => item.authorization === 'Bearer test-key')).toBe(true);
    const requestBody = JSON.parse(requests[1].body);
    expect(requestBody.temperature).toBe(0.3);
    expect(requestBody.messages[0].content).toContain('本次只采用“白塔”分析透镜');
    expect(requestBody.messages[0].content).toContain('每个推理必须标注前提和不确定度');
    expect(requestBody.messages[0].content).not.toContain('虚拟数据');
    expect(requestBody.messages[1].content).toContain('请生成昨日活动分析');
    expect(requestBody.messages[1].content).not.toContain('focus.ts —');
  });
});
