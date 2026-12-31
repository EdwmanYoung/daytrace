export const DEFAULT_SETTINGS = {
  trackingEnabled: true,
  autoPomodoro: true,
  idleThresholdMinutes: 1,
  smartIdleDetection: true,
  focusThresholdMinutes: 2,
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  launchOnStartup: false,
  showNotifications: true,
  showFloatingTimer: true,
  floatAlwaysOnTop: false,
  floatLocked: false,
  forceBreak: true,
  dailyAnalysisEnabled: true,
  weeklyAnalysisEnabled: true,
  llmBaseUrl: 'https://api.openai.com/v1',
  llmApiKey: '',
  llmApiKeyConfigured: false,
  llmModel: '',
  learningApps: ['code', 'cursor', 'obsidian', 'notion', 'typora', 'zotero', 'anki', 'foxitreader', 'acrord32'],
  focusKeywords: ['学习', '课程', '教程', '阅读', '论文', '文档', 'study', 'learning', 'tutorial', 'documentation', 'research'],
};

export const createEmptyDay = (date) => ({
  date,
  segments: [],
  pomodoros: [],
  totalActiveSeconds: 0,
  totalFocusSeconds: 0,
  generatedAt: new Date().toISOString(),
});

export const createInitialTimer = (settings) => ({
  status: 'idle',
  phase: 'focus',
  remainingSeconds: settings.focusMinutes * 60,
  totalSeconds: settings.focusMinutes * 60,
  completedCycles: 0,
  autoStarted: false,
  startedAt: null,
});
