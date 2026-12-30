import { promises as fs } from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS, createEmptyDay, createInitialTimer } from '../shared/defaults.js';
import { localDateKey } from '../shared/focus.js';
import { presentDayLog } from './activity-presentation.mjs';

let writeCounter = 0;
const settingsVersion = 1;

async function readJson(file, fallback) {
  try {
    return JSON.parse((await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
  } catch {
    return fallback;
  }
}

async function atomicWrite(file, content) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${writeCounter++}.tmp`;
  await fs.writeFile(temporary, content, 'utf8');
  await fs.rename(temporary, file);
}

function escapeMarkdown(value) {
  return String(value).replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ').trim();
}

function durationText(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours) return `${hours} 小时 ${minutes} 分钟`;
  if (minutes) return `${minutes} 分钟`;
  return `${seconds} 秒`;
}

function toMarkdown(day) {
  const lines = [
    `# ${day.date} 活动日志`,
    '',
    '> 此文件由迹刻 Daytrace 自动生成，所有数据仅保存在本机。',
    '',
    `- 活跃时间：${durationText(day.totalActiveSeconds)}`,
    `- 专注时间：${durationText(day.totalFocusSeconds)}`,
    `- 完成番茄钟：${day.pomodoros.length} 个`,
    `- 活动片段：${day.segments.length} 段`,
    '',
    '## 活动时间线',
    '',
    '| 开始 | 结束 | 应用 | 窗口标题 | 类型 | 时长 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const item of day.segments) {
    const start = new Date(item.start).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    const end = new Date(item.end).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    lines.push(`| ${start} | ${end} | ${escapeMarkdown(item.appName)} | ${escapeMarkdown(item.title)} | ${item.category} | ${durationText(item.duration)} |`);
  }
  lines.push('', '## 番茄钟记录', '');
  if (!day.pomodoros.length) lines.push('今天还没有完成番茄钟。');
  for (const item of day.pomodoros) {
    const end = new Date(item.end).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
    lines.push(`- ${end} 完成 ${item.minutes} 分钟专注（${item.trigger === 'auto' ? '自动启动' : '手动启动'}）`);
  }
  lines.push('', `最后更新：${day.generatedAt}`, '');
  return lines.join('\n');
}

export class LocalStore {
  constructor(userDataPath) {
    this.root = path.join(userDataPath, 'local-data');
    this.logsDir = path.join(this.root, 'daily-logs');
    this.reportsDir = path.join(this.root, 'analysis-reports');
    this.settingsFile = path.join(this.root, 'settings.json');
    this.timerFile = path.join(this.root, 'timer.json');
    this.scheduleFile = path.join(this.root, 'analysis-schedule.json');
    this.floatWindowFile = path.join(this.root, 'float-window.json');
    this.settings = { ...DEFAULT_SETTINGS };
    this.timer = createInitialTimer(this.settings);
    this.today = createEmptyDay(localDateKey());
    this.logSummaries = new Map();
    this.reports = [];
    this.scheduleState = { lastRuns: {} };
    this.floatWindowState = null;
    this.dayWrites = Promise.resolve();
  }

  async init() {
    await fs.mkdir(this.logsDir, { recursive: true });
    await fs.mkdir(this.reportsDir, { recursive: true });
    const { settingsVersion: savedVersion, ...savedSettings } = (await readJson(this.settingsFile, {})) ?? {};
    delete savedSettings.floatCollapsed;
    this.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
    if (savedVersion == null && this.settings.floatAlwaysOnTop) {
      this.settings.floatAlwaysOnTop = false;
      await this.saveSettings();
    }
    const savedTimer = await readJson(this.timerFile, null);
    this.timer = savedTimer ? { ...createInitialTimer(this.settings), ...savedTimer, status: savedTimer.status === 'running' ? 'paused' : savedTimer.status } : createInitialTimer(this.settings);
    this.today = await this.loadDay(localDateKey());
    this.scheduleState = await readJson(this.scheduleFile, { lastRuns: {} });
    this.floatWindowState = await readJson(this.floatWindowFile, null);
    await this.refreshLogSummaries();
    await this.refreshReports();
    await this.saveDay(true);
  }

  async loadDay(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('无效日期');
    const saved = await readJson(path.join(this.logsDir, `${date}.json`), null);
    return saved ? { ...createEmptyDay(date), ...saved } : createEmptyDay(date);
  }

  async refreshLogSummaries() {
    const files = (await fs.readdir(this.logsDir)).filter((file) => /^\d{4}-\d{2}-\d{2}\.json$/.test(file));
    for (const file of files) {
      const day = await readJson(path.join(this.logsDir, file), null);
      if (day) this.logSummaries.set(day.date, this.summarize(day));
    }
  }

  summarize(day) {
    return {
      date: day.date,
      totalActiveSeconds: day.totalActiveSeconds,
      totalFocusSeconds: day.totalFocusSeconds,
      pomodorosCompleted: day.pomodoros.length,
      segmentCount: day.segments.length,
    };
  }

  summaries() {
    this.logSummaries.set(this.today.date, this.summarize(this.today));
    return [...this.logSummaries.values()].sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveSettings() {
    await atomicWrite(this.settingsFile, JSON.stringify({ ...this.settings, settingsVersion }, null, 2));
  }

  async saveTimer() {
    await atomicWrite(this.timerFile, JSON.stringify(this.timer, null, 2));
  }

  async saveFloatWindow(state) {
    this.floatWindowState = state;
    await atomicWrite(this.floatWindowFile, JSON.stringify(state, null, 2));
  }

  async saveDay(withMarkdown = false) {
    const day = this.today;
    day.generatedAt = new Date().toISOString();
    this.logSummaries.set(day.date, this.summarize(day));
    const basePath = path.join(this.logsDir, day.date);
    const json = JSON.stringify(day, null, 2);
    const markdown = withMarkdown ? '\uFEFF' + toMarkdown(presentDayLog(day)) : null;
    const write = this.dayWrites.then(async () => {
      await atomicWrite(`${basePath}.json`, json);
      if (markdown) await atomicWrite(`${basePath}.md`, markdown);
    });
    this.dayWrites = write.catch(() => {});
    await write;
  }

  async refreshReports() {
    const files = (await fs.readdir(this.reportsDir)).filter((file) => /^(daily|weekly)-\d{4}-\d{2}-\d{2}\.json$/.test(file));
    const reports = [];
    for (const file of files) {
      const report = await readJson(path.join(this.reportsDir, file), null);
      if (report?.id && report?.content && report?.dataMode === 'virtual') reports.push(report);
    }
    this.reports = reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40);
  }

  async saveReport(report) {
    const markdown = [
      `# ${report.title}`,
      '',
      `> 数据口径：内置虚拟数据｜来源：${report.source === 'llm' ? report.model : '本地规则分析'}`,
      `> 分析区间：${report.periodStart} — ${report.periodEnd}`,
      '',
      report.content,
      '',
      `生成时间：${report.createdAt}`,
      '',
    ].join('\n');
    await atomicWrite(path.join(this.reportsDir, `${report.id}.json`), JSON.stringify(report, null, 2));
    await atomicWrite(path.join(this.reportsDir, `${report.id}.md`), '\uFEFF' + markdown);
    this.reports = [report, ...this.reports.filter((item) => item.id !== report.id)]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 40);
  }

  async markScheduledReport(kind, key) {
    this.scheduleState = {
      ...this.scheduleState,
      lastRuns: { ...this.scheduleState.lastRuns, [kind]: key },
    };
    await atomicWrite(this.scheduleFile, JSON.stringify(this.scheduleState, null, 2));
  }

  async rollover(date) {
    await this.saveDay(true);
    this.today = await this.loadDay(date);
    await this.saveDay(true);
  }
}
