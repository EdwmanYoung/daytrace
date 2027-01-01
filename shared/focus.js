const APP_RULES = [
  { category: 'communication', apps: ['wechat', 'weixin', 'qq', 'dingtalk', 'feishu', 'lark', 'teams', 'slack', 'telegram'] },
  { category: 'entertainment', apps: ['bilibili', 'douyin', 'neteasecloudmusic', 'spotify', 'steam', 'vlc', 'potplayer'] },
  { category: 'work', apps: ['winword', 'excel', 'powerpnt', 'outlook', 'wps', 'et', 'wpp', 'figma', 'photoshop'] },
];

const AGENT_FOCUS_APPS = ['kimi', 'codex', 'claude', 'cursor', 'windsurf', 'trae'];

export function classifyActivity(processName, title, settings) {
  const process = processName.toLowerCase().replace(/\.exe$/, '');
  const text = `${processName} ${title}`.toLowerCase();
  if (process === 'idle') return { category: 'idle', isFocus: false };
  if (AGENT_FOCUS_APPS.some((app) => process.includes(app))
    || settings.learningApps.some((app) => process.includes(app.toLowerCase()))) {
    return { category: 'learning', isFocus: true };
  }
  if (settings.focusKeywords.some((keyword) => text.includes(keyword.toLowerCase()))) {
    return { category: 'learning', isFocus: true };
  }
  const matched = APP_RULES.find((rule) => rule.apps.some((app) => process.includes(app)));
  return { category: matched?.category ?? 'other', isFocus: false };
}

const MEETING_WINDOW_KEYWORDS = [
  '会议中', '正在会议', '视频会议', '语音会议', '腾讯会议', '飞书会议', '钉钉会议',
  '通话中', '正在通话', '语音通话', '视频通话',
  'zoom meeting', 'teams meeting', 'webex meeting', 'voov meeting', 'tencent meeting',
  'meeting now', 'video conference', 'audio call', 'video call',
];

export function hasPassiveActivity(sample) {
  if (!sample) return false;
  if (sample.audioPlaying === true) return true;
  const title = String(sample.title || '').toLowerCase();
  return MEETING_WINDOW_KEYWORDS.some((keyword) => title.includes(keyword));
}

function isContinuousAgentFocus(sample, previousActivity) {
  if (!sample || !previousActivity?.isFocus) return false;
  const process = String(sample.processName || '').toLowerCase().replace(/\.exe$/, '');
  if (!AGENT_FOCUS_APPS.some((app) => process.includes(app))) return false;
  const previousProcess = String(previousActivity.processName || '').toLowerCase().replace(/\.exe$/, '');
  return process === previousProcess
    && String(sample.title || '').trim().toLowerCase() === String(previousActivity.title || '').trim().toLowerCase();
}

export function shouldTreatAsIdle(systemIdleSeconds, sample, settings, previousActivity = null) {
  const thresholdMinutes = Math.max(1, Number(settings.idleThresholdMinutes) || 1);
  if (systemIdleSeconds < thresholdMinutes * 60) return false;
  const passiveActivity = settings.smartIdleDetection
    && (hasPassiveActivity(sample) || isContinuousAgentFocus(sample, previousActivity));
  return !passiveActivity;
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
