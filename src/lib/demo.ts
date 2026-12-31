import { DEFAULT_SETTINGS, createEmptyDay } from '../../shared/defaults.js';
import { localDateKey } from '../../shared/focus.js';
import type { ActivitySegment, AppSnapshot, DayLog, LogSummary } from '../../shared/types';
import { createLocalAnalysisReport, createVirtualAnalysisData } from '../../shared/analysis.js';
import { createLocalDailyQuote } from '../../shared/daily-quote.js';

function at(hour: number, minute: number, offsetDays = 0): Date {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  date.setHours(hour, minute, 0, 0);
  return date;
}

function segment(appName: string, processName: string, title: string, start: Date, end: Date, category: ActivitySegment['category'], isFocus = false): ActivitySegment {
  return {
    id: `${appName}-${start.toISOString()}`,
    appName,
    processName,
    title,
    start: start.toISOString(),
    end: end.toISOString(),
    duration: Math.floor((end.getTime() - start.getTime()) / 1000),
    category,
    isFocus,
  };
}

export function createDemoDay(offsetDays = 0): DayLog {
  const date = localDateKey(at(0, 0, offsetDays));
  if (offsetDays !== 0) {
    const day = Math.abs(offsetDays);
    const addMinutes = (value: Date, minutes: number) => new Date(value.getTime() + minutes * 60_000);
    const codeStart = at(8, 32, offsetDays);
    const readingStart = at(10, 8, offsetDays);
    const notesStart = at(14, 0, offsetDays);
    const segments = [
      segment('Microsoft Edge', 'msedge', '行业晨报与资料检索', at(8, 8, offsetDays), codeStart, 'other'),
      segment('Visual Studio Code', 'Code', 'TypeScript 课程与项目练习', codeStart, addMinutes(codeStart, 48 + day * 4), 'learning', true),
      segment('Microsoft Word', 'WINWORD', '研究阅读与文献摘要', readingStart, addMinutes(readingStart, 35 + day * 3), 'learning', true),
      segment('微信', 'WeChat', '项目沟通', at(11, 36, offsetDays), at(11, 58, offsetDays), 'communication'),
      segment('Obsidian', 'Obsidian', 'Reading notes — Deep Work', notesStart, addMinutes(notesStart, 36), 'learning', true),
      segment('Microsoft Edge', 'msedge', '晚间资讯', at(19, 20, offsetDays), at(19, 42, offsetDays), 'entertainment'),
    ];
    return {
      ...createEmptyDay(date),
      segments,
      totalActiveSeconds: segments.reduce((sum, item) => sum + item.duration, 0),
      totalFocusSeconds: segments.filter((item) => item.isFocus).reduce((sum, item) => sum + item.duration, 0),
      pomodoros: Array.from({ length: Math.max(1, 5 - day) }, (_, index) => ({
        id: `${date}-${index}`,
        start: at(9 + index, 0, offsetDays).toISOString(),
        end: at(9 + index, 25, offsetDays).toISOString(),
        minutes: 25,
        trigger: index % 2 ? 'manual' : 'auto',
      })),
    };
  }

  const segments = [
    segment('Microsoft Edge', 'msedge', '早报与今日收件箱', at(8, 12), at(8, 28), 'other'),
    segment('Visual Studio Code', 'Code', 'TypeScript 深入浅出 — 类型体操教程', at(8, 28), at(9, 18), 'learning', true),
    segment('微信', 'WeChat', '微信', at(9, 18), at(9, 31), 'communication'),
    segment('Microsoft Word', 'WINWORD', '产品研究文档.docx', at(9, 31), at(10, 24), 'learning', true),
    segment('Microsoft Edge', 'msedge', '午间资讯', at(10, 24), at(10, 42), 'entertainment'),
    segment('Obsidian', 'Obsidian', 'Reading notes — Deep Work', at(10, 42), at(11, 38), 'learning', true),
    segment('文件资源管理器', 'explorer', '项目资料', at(11, 38), at(11, 51), 'work'),
    segment('Visual Studio Code', 'Code', 'focus.ts — 迹刻 Daytrace', at(11, 51), at(12, 39), 'learning', true),
  ];
  return {
    date,
    segments,
    totalActiveSeconds: segments.reduce((sum, item) => sum + item.duration, 0),
    totalFocusSeconds: segments.filter((item) => item.isFocus).reduce((sum, item) => sum + item.duration, 0),
    pomodoros: [
      { id: 'demo-p1', start: at(8, 33).toISOString(), end: at(8, 58).toISOString(), minutes: 25, trigger: 'auto' },
      { id: 'demo-p2', start: at(9, 39).toISOString(), end: at(10, 4).toISOString(), minutes: 25, trigger: 'auto' },
      { id: 'demo-p3', start: at(10, 48).toISOString(), end: at(11, 13).toISOString(), minutes: 25, trigger: 'manual' },
    ],
    generatedAt: new Date().toISOString(),
  };
}

export function createDemoSnapshot(): AppSnapshot {
  const today = createDemoDay();
  const logs: LogSummary[] = Array.from({ length: 7 }, (_, index) => {
    const day = createDemoDay(-index);
    return {
      date: day.date,
      totalActiveSeconds: day.totalActiveSeconds,
      totalFocusSeconds: day.totalFocusSeconds,
      pomodorosCompleted: day.pomodoros.length,
      segmentCount: day.segments.length,
    };
  });
  return {
    settings: { ...DEFAULT_SETTINGS },
    today,
    timer: {
      status: 'running', phase: 'focus', remainingSeconds: 18 * 60 + 42,
      totalSeconds: 25 * 60, completedCycles: 3, autoStarted: true, startedAt: at(12, 19).toISOString(),
    },
    currentActivity: {
      appName: 'Visual Studio Code', processName: 'Code', title: 'focus.ts — 迹刻 Daytrace',
      category: 'learning', isFocus: true, focusSince: at(11, 51).toISOString(),
    },
    logs,
    reports: [
      createLocalAnalysisReport(createVirtualAnalysisData('daily'), { scheduled: true }),
      createLocalAnalysisReport(createVirtualAnalysisData('weekly'), { scheduled: true }),
    ],
    dailyQuote: createLocalDailyQuote(today.date),
    dataPath: '浏览器预览数据',
    isDesktop: false,
    activityPermission: { required: false, granted: true },
  };
}
