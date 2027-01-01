export type ActivityCategory = 'learning' | 'work' | 'communication' | 'entertainment' | 'other' | 'idle';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type TimerPhase = 'focus' | 'shortBreak' | 'longBreak';

export interface ActivitySegment {
  id: string;
  appName: string;
  processName: string;
  title: string;
  start: string;
  end: string;
  duration: number;
  category: ActivityCategory;
  isFocus: boolean;
}

export interface PomodoroRecord {
  id: string;
  start: string;
  end: string;
  minutes: number;
  trigger: 'auto' | 'manual';
}

export interface DayLog {
  date: string;
  segments: ActivitySegment[];
  pomodoros: PomodoroRecord[];
  totalActiveSeconds: number;
  totalFocusSeconds: number;
  generatedAt: string;
}

export type AnalysisKind = 'daily' | 'weekly';

export interface AnalysisData {
  kind: AnalysisKind;
  dataMode: 'virtual' | 'local';
  periodStart: string;
  periodEnd: string;
  title: string;
  activeSeconds: number;
  focusSeconds: number;
  previousFocusSeconds: number | null;
  pomodoros: number;
  apps: Array<{ name: string; seconds: number; category: string }>;
  highlights?: string[];
  dailyFocus?: number[];
  dailyActive?: number[];
  daily?: Array<{ date: string; activeSeconds: number; focusSeconds: number; pomodoros: number }>;
  bestDate?: string | null;
  coverage?: { recordedDays: number; expectedDays: number };
  previousCoverage?: { recordedDays: number; expectedDays: number };
}

export interface AnalysisReport {
  id: string;
  kind: AnalysisKind;
  periodStart: string;
  periodEnd: string;
  title: string;
  content: string;
  data?: AnalysisData;
  createdAt: string;
  source: 'llm' | 'local';
  model: string;
  dataMode: 'virtual' | 'local';
  scheduled: boolean;
  note: string;
}

export interface LlmConnection {
  baseUrl: string;
  apiKey: string;
}

export interface DailyQuote {
  date: string;
  text: string;
  source: 'custom' | 'llm' | 'local';
  model: string;
  generatedAt: string;
}

export type DailyQuoteRefreshMode = 'daily' | 'window';
export type DailyQuoteTrigger = 'daily' | 'window' | 'manual';

export interface Settings {
  trackingEnabled: boolean;
  autoPomodoro: boolean;
  idleThresholdMinutes: number;
  smartIdleDetection: boolean;
  focusThresholdMinutes: number;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  cyclesBeforeLongBreak: number;
  launchOnStartup: boolean;
  showNotifications: boolean;
  showFloatingTimer: boolean;
  floatAlwaysOnTop: boolean;
  floatLocked: boolean;
  forceBreak: boolean;
  dailyAnalysisEnabled: boolean;
  weeklyAnalysisEnabled: boolean;
  llmBaseUrl: string;
  llmApiKey: string;
  llmApiKeyConfigured: boolean;
  llmModel: string;
  mottoText: string;
  dailyQuoteRefresh: DailyQuoteRefreshMode;
  llmFocusDetectionEnabled: boolean;
  learningApps: string[];
  focusKeywords: string[];
}

export interface TimerState {
  status: TimerStatus;
  phase: TimerPhase;
  remainingSeconds: number;
  totalSeconds: number;
  completedCycles: number;
  autoStarted: boolean;
  startedAt: string | null;
}

export interface CurrentActivity {
  appName: string;
  processName: string;
  title: string;
  category: ActivityCategory;
  isFocus: boolean;
  focusSince: string | null;
}

export interface LogSummary {
  date: string;
  totalActiveSeconds: number;
  totalFocusSeconds: number;
  pomodorosCompleted: number;
  segmentCount: number;
}

export interface ActivityPermissionState {
  required: boolean;
  granted: boolean;
}

export interface ActivitySnapshot {
  date: string;
  totalActiveSeconds: number;
  totalFocusSeconds: number;
  segment: ActivitySegment | null;
  currentActivity: CurrentActivity | null;
}

export interface AppSnapshot {
  settings: Settings;
  today: DayLog;
  timer: TimerState;
  currentActivity: CurrentActivity | null;
  logs: LogSummary[];
  reports: AnalysisReport[];
  dailyQuote: DailyQuote;
  dataPath: string;
  isDesktop: boolean;
  activityPermission: ActivityPermissionState;
}

export type FloatWindowControl = 'pin' | 'lock' | 'reset-position' | 'menu' | 'drag-start' | 'drag-end';

export type TimerSnapshot = {
  timer: TimerState;
  settings: Pick<Settings, 'floatAlwaysOnTop'>;
};

export interface DaytraceApi {
  getSnapshot(): Promise<AppSnapshot>;
  getTimerSnapshot(): Promise<TimerSnapshot>;
  getLog(date: string): Promise<DayLog>;
  updateSettings(patch: Partial<Settings>): Promise<AppSnapshot>;
  setTracking(enabled: boolean): Promise<AppSnapshot>;
  timerAction(action: 'start' | 'pause' | 'resume' | 'reset' | 'skip'): Promise<void>;
  openDataFolder(): Promise<void>;
  requestActivityPermission(): Promise<AppSnapshot>;
  openActivityPermissionSettings(): Promise<void | boolean>;
  hideFloat(): Promise<void>;
  floatControl(action: FloatWindowControl): Promise<void>;
  getLlmModels(config: LlmConnection): Promise<string[]>;
  refreshDailyQuote(): Promise<AppSnapshot>;
  generateAnalysis(kind: AnalysisKind): Promise<AnalysisReport>;
  windowControl(action: 'minimize' | 'maximize' | 'close'): Promise<boolean | void>;
  onSnapshot(callback: (snapshot: AppSnapshot) => void): () => void;
  onActivitySnapshot(callback: (snapshot: ActivitySnapshot) => void): () => void;
  onTimerSnapshot(callback: (snapshot: TimerSnapshot) => void): () => void;
}

declare global {
  interface Window {
    daytrace?: DaytraceApi;
  }
}
