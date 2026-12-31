import { useEffect, useState } from 'react';
import { Bot, Check, KeyRound, Link2, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from './lib/api';
import type { Settings } from '../shared/types';

export default function LlmSettings({ settings, updateSettings, onToast }: {
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  onToast: (message: string) => void;
}) {
  const [baseUrl, setBaseUrl] = useState(settings.llmBaseUrl);
  const [apiKey, setApiKey] = useState(settings.llmApiKey);
  const [model, setModel] = useState(settings.llmModel);
  const [models, setModels] = useState<string[]>(settings.llmModel ? [settings.llmModel] : []);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);

  useEffect(() => {
    setBaseUrl(settings.llmBaseUrl);
    setApiKey(settings.llmApiKey);
    setModel(settings.llmModel);
    setModels((current) => [...new Set([...current, settings.llmModel].filter(Boolean))]);
  }, [settings.llmBaseUrl, settings.llmApiKey, settings.llmApiKeyConfigured, settings.llmModel]);

  const getModels = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const result = await api.getLlmModels({ baseUrl, apiKey });
      if (!result.length) throw new Error('接口返回的模型列表为空');
      setModels(result);
      if (!result.includes(model)) setModel(result[0]);
      setStatus({ error: false, text: `连接成功，已获取 ${result.length} 个模型。请确认默认模型并保存。` });
    } catch (error) {
      setStatus({ error: true, text: error instanceof Error ? error.message : String(error) });
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setStatus(null);
    try {
      await updateSettings({
        llmBaseUrl: baseUrl.trim(),
        ...(apiKey.trim() ? { llmApiKey: apiKey.trim() } : {}),
        llmModel: model,
      });
      setStatus({ error: false, text: model ? `已保存，默认模型为 ${model}。` : '配置已保存；未选择模型时将使用本地分析。' });
      onToast('LLM 配置已安全保存在本机');
    } catch (error) {
      setStatus({ error: true, text: error instanceof Error ? error.message : String(error) });
    } finally {
      setSaving(false);
    }
  };

  const clearApiKey = async () => {
    setSaving(true);
    setStatus(null);
    try {
      await updateSettings({ llmApiKey: '' });
      setApiKey('');
      setStatus({ error: false, text: '已清除本机保存的 API Key。' });
    } catch (error) {
      setStatus({ error: true, text: error instanceof Error ? error.message : String(error) });
    } finally {
      setSaving(false);
    }
  };

  const modelOptions = [...new Set([...models, model].filter(Boolean))];
  const connectionReady = Boolean(baseUrl.trim() && model && (apiKey.trim() || settings.llmApiKeyConfigured));
  return (
    <section className="settings-group llm-settings">
      <div className="settings-group-heading"><Bot size={19} /><div><h2>LLM 智能分析</h2><p>OpenAI 兼容接口 · 每日一句与智能分析共用同一套配置</p></div><span className={`llm-state ${connectionReady ? 'ready' : ''}`}><i />{connectionReady ? '已配置' : '待配置'}</span></div>
      <div className="llm-form-grid">
        <label className="llm-field llm-url"><span><Link2 size={13} />API 地址</span><input type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://api.openai.com/v1" spellCheck={false} /><small>支持以 /v1 结尾的 OpenAI 兼容服务，也可直接粘贴 /chat/completions 地址。</small></label>
        <label className="llm-field"><span><KeyRound size={13} />API Key</span><input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={settings.llmApiKeyConfigured ? '已加密保存，输入新密钥可替换' : 'sk-...'} autoComplete="new-password" spellCheck={false} /><small>桌面版使用系统安全存储加密保存，不回显完整密钥；留空则保留现有密钥。{settings.llmApiKeyConfigured && <button type="button" className="text-button llm-clear-key" disabled={saving} onClick={() => void clearApiKey()}>清除已保存密钥</button>}</small></label>
        <div className="llm-field llm-model-field"><span><Bot size={13} />默认模型</span><div className="model-select-row"><select aria-label="默认模型" value={model} onChange={(event) => setModel(event.target.value)} disabled={!modelOptions.length}><option value="">{modelOptions.length ? '请选择模型' : '请先获取模型'}</option>{modelOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select><button className="secondary-button" disabled={loading || !baseUrl.trim() || (!apiKey.trim() && !settings.llmApiKeyConfigured)} onClick={() => void getModels()}><RefreshCw size={14} className={loading ? 'spin' : ''} />{loading ? '获取中…' : '获取模型'}</button></div><small>从 GET /models 获取列表，选择后同时用于每日一句与智能分析。</small></div>
      </div>
      <div className="llm-form-footer">
        <div className={`llm-connection-message ${status?.error ? 'error' : ''}`}>{status ? <span>{status.error ? '连接失败' : <Check size={13} />}{status.text}</span> : <span><ShieldCheck size={13} />分析仅发送脱敏后的活动汇总，不发送窗口标题或活动片段。</span>}</div>
        <button className="primary-button" disabled={saving} onClick={() => void save()}>{saving ? '保存中…' : '保存配置'}</button>
      </div>
    </section>
  );
}
