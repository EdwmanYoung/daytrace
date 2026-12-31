import { afterEach, describe, expect, it } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ApiKeyVault } from './api-key-vault.mjs';
import { LocalStore } from './store.mjs';

const temporaryDirectories = [];
const protector = {
  isEncryptionAvailable: () => true,
  encryptString: (value) => Buffer.from(`protected:${value}`, 'utf8'),
  decryptString: (value) => value.toString('utf8').replace(/^protected:/, ''),
};

async function createRoot() {
  await fs.mkdir(path.join(process.cwd(), '.tools'), { recursive: true });
  const root = await fs.mkdtemp(path.join(process.cwd(), '.tools', 'store-test-'));
  temporaryDirectories.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => fs.rm(directory, { recursive: true, force: true })));
});

describe('本地设置安全存储', () => {
  it('迁移旧明文密钥、密文落盘且快照不回传秘密', async () => {
    const root = await createRoot();
    const store = new LocalStore(root, new ApiKeyVault(protector));
    await fs.mkdir(path.dirname(store.settingsFile), { recursive: true });
    await fs.writeFile(store.settingsFile, JSON.stringify({ settingsVersion: 1, focusMinutes: 30, llmApiKey: 'sk-private-test-key' }), 'utf8');

    await store.init();
    const persisted = await fs.readFile(store.settingsFile, 'utf8');
    expect(persisted).not.toContain('sk-private-test-key');
    expect(JSON.parse(persisted).llmApiKey).toBeUndefined();
    expect(JSON.parse(persisted).llmApiKeyEncrypted).toMatch(/^safeStorage:v1:/);
    expect(store.settings.focusMinutes).toBe(30);
    expect(store.settings.idleThresholdMinutes).toBe(1);
    expect(store.settings.smartIdleDetection).toBe(true);
    expect(store.apiKeys.value).toBe('sk-private-test-key');
    expect(store.publicSettings()).toMatchObject({ llmApiKey: '', llmApiKeyConfigured: true });
    expect(store.publicSettings()).not.toHaveProperty('llmApiKeyEncrypted');
    expect(JSON.stringify(store.publicSettings())).not.toContain('sk-private-test-key');

    const restored = new LocalStore(root, new ApiKeyVault(protector));
    await restored.init();
    expect(restored.apiKeys.value).toBe('sk-private-test-key');
    restored.settings.showNotifications = false;
    await restored.saveSettings();
    const afterOtherSettingUpdate = new LocalStore(root, new ApiKeyVault(protector));
    await afterOtherSettingUpdate.init();
    expect(afterOtherSettingUpdate.settings.showNotifications).toBe(false);
    expect(afterOtherSettingUpdate.apiKeys.value).toBe('sk-private-test-key');
  });

  it('安全存储不可用时拒绝明文回退', async () => {
    const root = await createRoot();
    const vault = new ApiKeyVault({ isEncryptionAvailable: () => false });
    const store = new LocalStore(root, vault);
    await store.init();
    expect(() => store.setApiKey('sk-must-not-be-plaintext')).toThrow('API Key 未保存');
    await store.saveSettings();
    const persisted = await fs.readFile(store.settingsFile, 'utf8');
    expect(persisted).not.toContain('sk-must-not-be-plaintext');
    expect(store.publicSettings().llmApiKeyConfigured).toBe(false);
  });

  it('清除密钥后不再保存密文', async () => {
    const root = await createRoot();
    const store = new LocalStore(root, new ApiKeyVault(protector));
    await store.init();
    store.setApiKey('sk-clear-me');
    await store.saveSettings();
    store.setApiKey('');
    await store.saveSettings();
    const persisted = JSON.parse(await fs.readFile(store.settingsFile, 'utf8'));
    expect(persisted.llmApiKey).toBeUndefined();
    expect(persisted.llmApiKeyEncrypted).toBeUndefined();
    expect(store.publicSettings().llmApiKeyConfigured).toBe(false);
  });

  it('按日期保存并恢复每日一句缓存', async () => {
    const root = await createRoot();
    const store = new LocalStore(root, new ApiKeyVault(protector));
    await store.init();
    const quote = { date: '2026-12-31', text: '把此刻，过成值得记住的一页。', source: 'llm', model: 'test-model', generatedAt: '2026-12-31T01:00:00.000Z' };
    await store.saveDailyQuote(quote);
    const restored = new LocalStore(root, new ApiKeyVault(protector));
    await restored.init();
    expect(restored.dailyQuote).toEqual(quote);
    expect(JSON.parse(await fs.readFile(store.dailyQuoteFile, 'utf8'))).toEqual(quote);
  });

  it('读取并保留真实本地分析报告', async () => {
    const root = await createRoot();
    const store = new LocalStore(root, new ApiKeyVault(protector));
    await store.init();
    await store.saveReport({
      id: 'daily-2026-12-29', kind: 'daily', periodStart: '2026-12-29', periodEnd: '2026-12-29',
      title: '2026-12-29 昨日活动分析', content: '## 昨日节奏\n真实日志报告', createdAt: '2026-12-30T01:00:00.000Z',
      source: 'local', model: 'local-insight', dataMode: 'local', scheduled: true, note: '本地规则分析',
    });
    await store.refreshReports();
    expect(store.reports).toHaveLength(1);
    expect(store.reports[0].dataMode).toBe('local');
    expect(store.reports[0].content).toContain('真实日志报告');
  });
});
