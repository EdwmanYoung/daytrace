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

export async function requestLlmAnalysis(settings, data) {
  const base = normalizeOpenAiBaseUrl(settings.llmBaseUrl);
  const apiKey = String(settings.llmApiKey || '').trim();
  const model = String(settings.llmModel || '').trim();
  if (!apiKey || !model) throw new Error('请先保存 API Key 并选择默认模型');
  const payload = await request(`${base}/chat/completions`, {
    method: 'POST',
    headers: headers(apiKey, true),
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        {
          role: 'system',
          content: '你是迹刻 Daytrace 的时间分析助手。只能依据用户提供的虚拟汇总数据写作，不得声称看过真实窗口标题或真实日志。输出简洁、专业、有行动建议的中文 Markdown，包含概览、时间分布、观察与建议；不要输出代码块或隐私免责声明。',
        },
        {
          role: 'user',
          content: `请生成${data.kind === 'daily' ? '昨日活动分析' : '每周活动日志分析'}。以下全部为内置虚拟数据，仅用于演示：\n${JSON.stringify(data)}`,
        },
      ],
    }),
  }, ANALYSIS_TIMEOUT);
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('模型未返回有效分析内容');
  return { content: content.trim(), model: String(payload.model || model) };
}
