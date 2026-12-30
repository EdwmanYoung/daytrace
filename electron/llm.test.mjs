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
        response.end(JSON.stringify({ model: 'virtual-alpha', choices: [{ message: { content: '## 虚拟分析\n测试报告内容' } }] }));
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

  it('获取模型并使用默认模型生成虚拟数据分析', async () => {
    const models = await fetchLlmModels({ baseUrl, apiKey: 'test-key' });
    expect(models).toEqual(['virtual-alpha', 'virtual-beta']);
    const result = await requestLlmAnalysis({ llmBaseUrl: baseUrl, llmApiKey: 'test-key', llmModel: models[0] }, createVirtualAnalysisData('daily', new Date('2026-12-30T09:00:00')));
    expect(result.content).toContain('虚拟分析');
    expect(requests.map((item) => item.url)).toEqual(['/v1/models', '/v1/chat/completions']);
    expect(requests.every((item) => item.authorization === 'Bearer test-key')).toBe(true);
    expect(requests[1].body).toContain('virtual');
    expect(requests[1].body).not.toContain('focus.ts —');
  });
});
