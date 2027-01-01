import { createAnalysisPrompt, selectAnalysisRole } from './analysis-lenses.mjs';
import { cleanGeneratedQuote } from '../shared/daily-quote.js';

const REQUEST_TIMEOUT = 20_000;
const ANALYSIS_TIMEOUT = 60_000;

export function normalizeOpenAiBaseUrl(value) {
  let base = String(value || '').trim().replace(/\/+$/, '');
  if (!base) throw new Error('请填写 OpenAI 兼容接口地址');
  if (!/^https?:\/\//i.test(base)) base = `https://${base}`;
  base = base.replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');
  const url = new URL(base);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('接口地址仅支持 HTTP 或 HTTPS');
  return base;
}

async function request(url, options, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let payload = null;
    try { payload = text ? JSON.parse(text) : null; } catch { /* 保留原始错误摘要 */ }
    if (!response.ok) {
      const message = payload?.error?.message || payload?.message || text.slice(0, 240) || `HTTP ${response.status}`;
      throw new Error(`接口请求失败（${response.status}）：${message}`);
    }
    return payload;
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('接口请求超时，请检查网络或服务地址');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function headers(apiKey, json = false) {
  return {
    Accept: 'application/json',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
  };
}

export async function fetchLlmModels(config) {
  const base = normalizeOpenAiBaseUrl(config?.baseUrl);
  const apiKey = String(config?.apiKey || '').trim();
  if (!apiKey) throw new Error('请填写 API Key');
  const payload = await request(`${base}/models`, { headers: headers(apiKey) }, REQUEST_TIMEOUT);
  if (!Array.isArray(payload?.data)) throw new Error('接口未返回 OpenAI 兼容的模型列表');
  return [...new Set(payload.data.map((item) => String(item?.id || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function hasCompleteLlmConfig(settings) {
  return Boolean(
    String(settings?.llmBaseUrl || '').trim()
    && String(settings?.llmApiKey || '').trim()
    && String(settings?.llmModel || '').trim()
  );
}

export function resolveLlmConfig(settings) {
  const baseUrl = normalizeOpenAiBaseUrl(settings?.llmBaseUrl);
  const apiKey = String(settings?.llmApiKey || '').trim();
  const model = String(settings?.llmModel || '').trim();
  if (!apiKey || !model) throw new Error('请先保存 API Key 并选择默认模型');
  return { baseUrl, apiKey, model };
}

export async function requestDailyQuote(settings) {
  const { baseUrl: base, apiKey, model } = resolveLlmConfig(settings);
  const payload = await request(`${base}/chat/completions`, {
    method: 'POST',
    headers: headers(apiKey, true),
    body: JSON.stringify({
      model,
      temperature: 0.9,
      max_tokens: 120,
      messages: [
        {
          role: 'system',
          content: '你是一位克制、清澈的中文文字编辑。只输出一句适合放在桌面效率软件标题栏的原创中文短句，不超过 36 个汉字。语气温和、具体、有行动感，不要鸡汤口号，不要解释，不要序号，不要引号，不要换行，不提及用户数据。',
        },
        { role: 'user', content: '请生成今天的每日一句。不要复述本提示，只返回短句本身。' },
      ],
    }),
  }, REQUEST_TIMEOUT);
  const content = payload?.choices?.[0]?.message?.content;
  const text = cleanGeneratedQuote(content);
  if (!text) throw new Error('模型未返回有效短句');
  return { text, model: String(payload.model || model) };
}

const FOCUS_CATEGORIES = new Set(['learning', 'work', 'communication', 'entertainment', 'other']);

export function parseLlmFocusClassification(content) {
  const text = String(content || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('模型未返回有效的专注判断');
  let value;
  try { value = JSON.parse(text.slice(start, end + 1)); } catch { throw new Error('模型专注判断不是有效 JSON'); }
  if (typeof value?.isFocus !== 'boolean' || !FOCUS_CATEGORIES.has(value?.category)) {
    throw new Error('模型专注判断缺少有效字段');
  }
  return { isFocus: value.isFocus, category: value.category };
}

export async function requestLlmFocusClassification(settings, activity) {
  const { baseUrl: base, apiKey, model } = resolveLlmConfig(settings);
  const payload = await request(`${base}/chat/completions`, {
    method: 'POST',
    headers: headers(apiKey, true),
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 100,
      messages: [
        {
          role: 'system',
          content: '你是电脑专注活动判定器。根据当前应用名、进程名和窗口标题，判断用户是否正在学习、阅读文献、观看教学或知识型视频、进行专业工作，或与 Kimi、Codex、Claude 等 AI Agent 开展编程、研究、阅读和写作协作。普通娱乐视频、社交通讯和无明确学习内容的浏览不算专注。只依据给出的当前活动，不推测用户身份、情绪或人格。只返回一个 JSON 对象，不要 Markdown 或解释：{"isFocus":true或false,"category":"learning、work、communication、entertainment、other之一"}。专注的学习与研究使用 learning，专业工作使用 work。',
        },
        {
          role: 'user',
          content: `请判定这一个当前活动：${JSON.stringify({
            appName: String(activity?.appName || '').slice(0, 200),
            processName: String(activity?.processName || '').slice(0, 200),
            title: String(activity?.title || '').slice(0, 500),
          })}`,
        },
      ],
    }),
  }, REQUEST_TIMEOUT);
  const result = parseLlmFocusClassification(payload?.choices?.[0]?.message?.content);
  return { ...result, model: String(payload.model || model) };
}

export async function requestLlmAnalysis(settings, data, randomIndex) {
  const { baseUrl: base, apiKey, model } = resolveLlmConfig(settings);
  const role = selectAnalysisRole(randomIndex);
  const prompt = createAnalysisPrompt(data, role);
  const payload = await request(`${base}/chat/completions`, {
    method: 'POST',
    headers: headers(apiKey, true),
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user },
      ],
    }),
  }, ANALYSIS_TIMEOUT);
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('模型未返回有效分析内容');
  return { content: content.trim(), model: String(payload.model || model), role: role.name, title: role.title };
}
