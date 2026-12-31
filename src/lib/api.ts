import { tickTimer } from '../../shared/focus.js';
import type { AnalysisKind, AppSnapshot, DayLog, DaytraceApi, Settings, TimerSnapshot } from '../../shared/types';
import { createLocalAnalysisReport, createVirtualAnalysisData } from '../../shared/analysis.js';
import { createDemoDay, createDemoSnapshot } from './demo';
import { createLocalDailyQuote, resolveDailyQuote } from '../../shared/daily-quote.js';

const STORAGE_KEY = 'daytrace-preview-v1';

class BrowserApi implements DaytraceApi {
  private state: AppSnapshot;
  private listeners = new Set<(snapshot: AppSnapshot) => void>();
  private interval: number | null = null;

  constructor() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const base = createDemoSnapshot();
      const parsed = saved ? JSON.parse(saved) : null;
      this.state = parsed ? { ...base, ...parsed, settings: { ...base.settings, ...parsed.settings } } : base;
    } catch {
      this.state = createDemoSnapshot();
    }
    this.state.settings.llmApiKey = '';
    this.state.settings.llmApiKeyConfigured = false;
    this.state.dailyQuote = resolveDailyQuote({
      date: this.state.today.date,
      mottoText: this.state.settings.mottoText,
      cached: this.state.dailyQuote,
    });
  }

  private persist() {
    const persisted = {
      ...this.state,
      settings: { ...this.state.settings, llmApiKey: '', llmApiKeyConfigured: false },
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
  }

  private emit() {
    this.persist();
    this.listeners.forEach((listener) => listener(structuredClone(this.state)));
  }

  async getSnapshot() {
    return structuredClone(this.state);
  }

  async getTimerSnapshot(): Promise<TimerSnapshot> {
    return { timer: { ...this.state.timer }, settings: { ...this.state.settings } };
  }

  onTimerSnapshot(callback: (snapshot: TimerSnapshot) => void) {
    return this.onSnapshot(({ timer, settings }) => callback({ timer, settings }));
  }

  async getLog(date: string): Promise<DayLog> {
    return date === this.state.today.date ? structuredClone(this.state.today) : createDemoDay(-Math.max(1, Math.round((Date.now() - new Date(`${date}T12:00:00`).getTime()) / 86_400_000)));
  }

  async updateSettings(patch: Partial<Settings>) {
    const configured = Object.hasOwn(patch, 'llmApiKey') ? Boolean(patch.llmApiKey) : this.state.settings.llmApiKeyConfigured;
    this.state.settings = { ...this.state.settings, ...patch, llmApiKey: '', llmApiKeyConfigured: configured };
    if (Object.hasOwn(patch, 'mottoText')) {
      this.state.dailyQuote = resolveDailyQuote({
        date: this.state.today.date,
        mottoText: this.state.settings.mottoText,
        cached: this.state.dailyQuote,
      });
    }
    this.emit();
    return this.getSnapshot();
  }

  async setTracking(enabled: boolean) {
    this.state.settings.trackingEnabled = enabled;
    if (!enabled) this.state.currentActivity = null;
    else this.state.currentActivity = createDemoSnapshot().currentActivity;
    this.emit();
    return this.getSnapshot();
  }

  async timerAction(action: 'start' | 'pause' | 'resume' | 'reset' | 'skip') {
    const timer = this.state.timer;
    if (action === 'start' && timer.status === 'idle') {
      timer.status = 'running';
      timer.startedAt = new Date().toISOString();
      timer.autoStarted = false;
    }
    if (action === 'pause' && timer.status === 'running') timer.status = 'paused';
    if (action === 'resume' && timer.status === 'paused') timer.status = 'running';
    if (action === 'reset' || action === 'skip') {
      timer.status = 'idle';
      timer.phase = 'focus';
      timer.remainingSeconds = this.state.settings.focusMinutes * 60;
      timer.totalSeconds = this.state.settings.focusMinutes * 60;
      timer.autoStarted = false;
      timer.startedAt = null;
    }
    this.emit();
  }

  async openDataFolder() {
    return Promise.resolve();
  }

  async requestActivityPermission() {
    this.state.activityPermission = { required: false, granted: true };
    this.emit();
    return this.getSnapshot();
  }

  async openActivityPermissionSettings() {
    return Promise.resolve();
  }

  async hideFloat() {
    return Promise.resolve();
  }

  async floatControl(action: 'pin' | 'lock' | 'reset-position' | 'menu' | 'drag-start' | 'drag-end') {
    if (action === 'pin') this.state.settings.floatAlwaysOnTop = !this.state.settings.floatAlwaysOnTop;
    if (action === 'lock') this.state.settings.floatLocked = !this.state.settings.floatLocked;
    this.emit();
  }

  async getLlmModels(): Promise<string[]> {
    throw new Error('界面预览不会发起真实模型请求，请在桌面版中测试连接');
  }

  async refreshDailyQuote() {
    this.state.dailyQuote = resolveDailyQuote({
      date: this.state.today.date,
      mottoText: this.state.settings.mottoText,
      cached: createLocalDailyQuote(this.state.today.date),
    });
    this.emit();
    return this.getSnapshot();
  }

  async generateAnalysis(kind: AnalysisKind) {
    const report = createLocalAnalysisReport(createVirtualAnalysisData(kind), {
      note: '由浏览器内的本地分析规则生成，未调用外部模型。',
    });
    this.state.reports = [report, ...this.state.reports.filter((item) => item.id !== report.id)];
    this.emit();
    return report;
  }

  async windowControl(): Promise<void> {
    return Promise.resolve();
  }

  onActivitySnapshot() {
    // 浏览器预览通过完整快照同步活动，无需额外的轻量通道。
    return () => {};
  }

  onSnapshot(callback: (snapshot: AppSnapshot) => void) {
    this.listeners.add(callback);
    if (!this.interval) {
      this.interval = window.setInterval(() => {
        const result = tickTimer(this.state.timer);
        this.state.timer = result.timer;
        if (result.completedPhase) {
          this.state.timer.status = 'idle';
          this.state.timer.phase = 'focus';
          this.state.timer.remainingSeconds = this.state.settings.focusMinutes * 60;
          this.state.timer.totalSeconds = this.state.settings.focusMinutes * 60;
        }
        this.emit();
      }, 1000);
    }
    return () => {
      this.listeners.delete(callback);
      if (!this.listeners.size && this.interval) {
        clearInterval(this.interval);
        this.interval = null;
      }
    };
  }
}

export const api: DaytraceApi = window.daytrace || new BrowserApi();
