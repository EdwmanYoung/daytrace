const ENCRYPTED_PREFIX = 'safeStorage:v1:';

export class ApiKeyVault {
  constructor(protector = null) {
    this.protector = protector;
    this.value = '';
    this.encrypted = '';
    this.restoreError = '';
  }

  get configured() {
    return Boolean(this.value);
  }

  assertAvailable() {
    if (!this.protector?.isEncryptionAvailable()) {
      throw new Error('操作系统安全存储不可用，请解锁系统钥匙串后重试；API Key 未保存');
    }
  }

  replace(value) {
    const apiKey = String(value || '').trim();
    if (!apiKey) {
      this.value = '';
      this.encrypted = '';
      this.restoreError = '';
      return;
    }
    this.assertAvailable();
    const encrypted = ENCRYPTED_PREFIX + this.protector.encryptString(apiKey).toString('base64');
    this.value = apiKey;
    this.encrypted = encrypted;
    this.restoreError = '';
  }

  restore(saved = {}) {
    this.value = '';
    this.encrypted = typeof saved.llmApiKeyEncrypted === 'string' ? saved.llmApiKeyEncrypted : '';
    this.restoreError = '';
    if (this.encrypted) {
      try {
        this.assertAvailable();
        if (!this.encrypted.startsWith(ENCRYPTED_PREFIX)) throw new Error('不支持的密钥密文格式');
        const payload = Buffer.from(this.encrypted.slice(ENCRYPTED_PREFIX.length), 'base64');
        this.value = this.protector.decryptString(payload).trim();
      } catch {
        this.value = '';
        this.restoreError = '已保存的 API Key 暂时无法解密，请检查系统安全存储或重新配置';
      }
    }
    const legacy = String(saved.llmApiKey || '').trim();
    if (!legacy) return false;
    try {
      this.replace(legacy);
    } catch (error) {
      throw new Error(`无法安全迁移现有 API Key：${error instanceof Error ? error.message : String(error)}`);
    }
    return true;
  }
}
