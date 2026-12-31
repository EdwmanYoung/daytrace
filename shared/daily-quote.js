export const MAX_MOTTO_LENGTH = 80;

const LOCAL_QUOTES = [
  '把注意力，留给真正重要的事。',
  '不必追赶时间，只需看清方向。',
  '今天的一点专注，会成为明天的底气。',
  '缓慢而坚定地，完成手头这一件事。',
  '让每一段投入，都有清晰的回声。',
  '先开始，再让答案慢慢生长。',
  '守住此刻，也守住心里的秩序。',
  '把复杂留在身后，把简单留给当下。',
  '真正的进展，常常安静得没有声音。',
  '给热爱以时间，给时间以意义。',
  '不急于求远，先走好眼前一步。',
  '愿今天的你，清醒、从容、有所收获。',
];

export function normalizeMottoText(value) {
  return String(value || '').replace(/[\r\n]+/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_MOTTO_LENGTH);
}

export function cleanGeneratedQuote(value) {
  const firstLine = String(value || '')
    .replace(/```(?:text|markdown|md)?/gi, '')
    .replace(/```/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) || '';
  const cleaned = firstLine
    .replace(/^(?:今日短句|每日一句|每日短句|座右铭|短句|回答|输出)\s*[:：]\s*/i, '')
    .replace(/^[-*>\s]+/, '')
    .trim()
    .replace(/^[“”"'‘’《》]+|[“”"'‘’《》]+$/g, '')
    .trim();
  return normalizeMottoText(cleaned);
}

function dateHash(date) {
  let hash = 0;
  for (const character of String(date)) hash = (hash * 31 + character.codePointAt(0)) >>> 0;
  return hash;
}

export function createLocalDailyQuote(date, generatedAt = new Date().toISOString()) {
  return {
    date,
    text: LOCAL_QUOTES[dateHash(date) % LOCAL_QUOTES.length],
    source: 'local',
    model: 'daytrace-local-quotes',
    generatedAt,
  };
}

export function shouldGenerateDailyQuote({ date, cached = null, mode = 'daily', trigger = 'daily', force = false }) {
  if (force) return true;
  if (cached?.date !== date || !['llm', 'local'].includes(cached?.source)) return true;
  return trigger === 'window' && mode === 'window';
}

export function resolveDailyQuote({ date, mottoText = '', cached = null, generatedAt = new Date().toISOString() }) {
  const custom = normalizeMottoText(mottoText);
  if (custom) return { date, text: custom, source: 'custom', model: '', generatedAt };
  if (cached?.date === date && ['llm', 'local'].includes(cached?.source)) {
    const text = cleanGeneratedQuote(cached.text);
    if (text) {
      return {
        date,
        text,
        source: cached.source,
        model: cached.source === 'llm' ? String(cached.model || '').slice(0, 200) : 'daytrace-local-quotes',
        generatedAt: String(cached.generatedAt || generatedAt),
      };
    }
  }
  return createLocalDailyQuote(date, generatedAt);
}
