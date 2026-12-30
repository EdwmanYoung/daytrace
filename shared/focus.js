const APP_RULES = [
  { category: 'communication', apps: ['wechat', 'weixin', 'qq', 'dingtalk', 'feishu', 'lark', 'teams', 'slack', 'telegram'] },
  { category: 'entertainment', apps: ['bilibili', 'douyin', 'neteasecloudmusic', 'spotify', 'steam', 'vlc', 'potplayer'] },
  { category: 'work', apps: ['winword', 'excel', 'powerpnt', 'outlook', 'wps', 'et', 'wpp', 'figma', 'photoshop'] },
];

export function classifyActivity(processName, title, settings) {
  const process = processName.toLowerCase().replace(/\.exe$/, '');
  const text = `${processName} ${title}`.toLowerCase();
  if (process === 'idle') return { category: 'idle', isFocus: false };
  if (settings.learningApps.some((app) => process.includes(app.toLowerCase()))) {
    return { category: 'learning', isFocus: true };
  }
  if (settings.focusKeywords.some((keyword) => text.includes(keyword.toLowerCase()))) {
    return { category: 'learning', isFocus: true };
  }
  const matched = APP_RULES.find((rule) => rule.apps.some((app) => process.includes(app)));
  return { category: matched?.category ?? 'other', isFocus: false };
}

export function hasReachedFocusThreshold(focusSince, now, thresholdMinutes) {
  if (!focusSince) return false;
  return now.getTime() - new Date(focusSince).getTime() >= thresholdMinutes * 60_000;
}

export class FocusAutoStartGate {
  constructor() {
    this.focusSince = null;
    this.armed = true;
  }

  reset() {
    this.focusSince = null;
    this.armed = true;
  }

  update(isFocus, now, thresholdMinutes, enabled = true) {
    if (!isFocus) {
      this.reset();
      return false;
    }
    if (!this.focusSince) this.focusSince = now.toISOString();
    if (enabled && this.armed && hasReachedFocusThreshold(this.focusSince, now, thresholdMinutes)) {
      this.armed = false;
      return true;
    }
    return false;
  }
}

export function tickTimer(timer) {
  if (timer.status !== 'running') return { timer, completedPhase: null };
  if (timer.remainingSeconds > 1) {
    return { timer: { ...timer, remainingSeconds: timer.remainingSeconds - 1 }, completedPhase: null };
  }
  return { timer: { ...timer, status: 'idle', remainingSeconds: 0 }, completedPhase: timer.phase };
}

export function formatDuration(totalSeconds, showSeconds = false) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (showSeconds) return `${hours > 0 ? `${hours}:` : ''}${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  if (hours > 0) return `${hours} 小时 ${minutes > 0 ? `${minutes} 分` : ''}`.trim();
  if (minutes > 0) return `${minutes} 分钟`;
  return `${seconds} 秒`;
}

export function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
