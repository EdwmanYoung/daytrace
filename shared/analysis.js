import { localDateKey } from './focus.js';

const DAY = 86_400_000;

function shiftDate(date, days) {
  const next = new Date(date);
  next.setHours(12, 0, 0, 0);
  next.setDate(next.getDate() + days);
  return next;
}

function duration(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours ? `${hours} 小时 ${minutes} 分钟` : `${minutes} 分钟`;
}

export function getDueReportKind(now = new Date()) {
  if (now.getHours() < 9) return null;
  const day = now.getDay();
  if (day === 6) return 'weekly';
  if (day >= 1 && day <= 5) return 'daily';
  return null;
}

export function getReportScheduleKey(kind, now = new Date()) {
  return `${localDateKey(now)}:${kind}`;
}

export function createVirtualAnalysisData(kind, now = new Date()) {
  const end = shiftDate(now, -1);
  const start = kind === 'weekly' ? shiftDate(now, -7) : end;
  const periodStart = localDateKey(start);
  const periodEnd = localDateKey(end);
  if (kind === 'daily') {
    return {
      kind, dataMode: 'virtual', periodStart, periodEnd,
      title: `${periodEnd} 昨日活动分析`,
      activeSeconds: 26520,
      focusSeconds: 16500,
      previousFocusSeconds: 14700,
      pomodoros: 7,
      apps: [
        { name: 'Visual Studio Code', seconds: 9600, category: '学习' },
        { name: 'Obsidian', seconds: 5100, category: '学习' },
        { name: 'Microsoft Word', seconds: 3600, category: '工作' },
        { name: '微信', seconds: 2820, category: '沟通' },
        { name: 'Microsoft Edge', seconds: 5400, category: '其他' },
      ],
      highlights: ['上午的连续学习块最完整', '午后沟通切换略有增加', '番茄钟完成节奏保持稳定'],
    };
  }
  const dailyFocus = [13200, 16800, 14400, 18000, 16500, 7200, 5400];
  const dailyActive = [22200, 25800, 23400, 27000, 26520, 15600, 13200];
  const bestIndex = dailyFocus.indexOf(Math.max(...dailyFocus));
  const bestDate = shiftDate(start, bestIndex);
  return {
    kind, dataMode: 'virtual', periodStart, periodEnd,
    title: `${periodStart} — ${periodEnd} 周活动分析`,
    activeSeconds: dailyActive.reduce((sum, value) => sum + value, 0),
    focusSeconds: dailyFocus.reduce((sum, value) => sum + value, 0),
    previousFocusSeconds: 86400,
    pomodoros: 31,
    dailyFocus,
    dailyActive,
    bestDate: localDateKey(bestDate),
    apps: [
      { name: 'Visual Studio Code', seconds: 39000, category: '学习' },
      { name: 'Obsidian', seconds: 24900, category: '学习' },
      { name: 'Microsoft Word', seconds: 17100, category: '工作' },
      { name: 'Microsoft Edge', seconds: 22500, category: '其他' },
      { name: '微信', seconds: 11400, category: '沟通' },
    ],
    highlights: ['周四形成本周最长专注时段', '学习与知识整理占据主要时间', '周末活动量下降，恢复节奏良好'],
  };
}

export function getAnalysisDateRanges(kind, now = new Date()) {
  if (!['daily', 'weekly'].includes(kind)) throw new Error('无效分析类型');
  const count = kind === 'weekly' ? 7 : 1;
  const end = shiftDate(now, -1);
  const start = shiftDate(end, -(count - 1));
  return {
    periodStart: localDateKey(start),
    periodEnd: localDateKey(end),
    currentDates: Array.from({ length: count }, (_, index) => localDateKey(shiftDate(start, index))),
    previousDates: Array.from({ length: count }, (_, index) => localDateKey(shiftDate(start, index - count))),
  };
}

const CATEGORY_LABELS = {
  learning: '学习', work: '工作', communication: '沟通', entertainment: '娱乐', other: '其他', idle: '空闲',
};

function seconds(value) {
  return Math.max(0, Math.round(Number(value) || 0));
}

function hasLogData(day) {
  return Boolean(day && (day.segments?.length || day.pomodoros?.length || seconds(day.totalActiveSeconds) || seconds(day.totalFocusSeconds)));
}

function aggregateLoggedDays(days) {
  const daily = days.map((day) => ({
    date: day.date,
    activeSeconds: seconds(day.totalActiveSeconds),
    focusSeconds: seconds(day.totalFocusSeconds),
    pomodoros: Array.isArray(day.pomodoros) ? day.pomodoros.length : 0,
  }));
  const apps = new Map();
  for (const day of days) {
    for (const segment of Array.isArray(day.segments) ? day.segments : []) {
      const name = String(segment.appName || '未知应用').trim() || '未知应用';
      if (!apps.has(name)) apps.set(name, { name, seconds: 0, categories: new Map() });
      const app = apps.get(name);
      const durationSeconds = seconds(segment.duration);
      app.seconds += durationSeconds;
      const category = CATEGORY_LABELS[segment.category] || '其他';
      app.categories.set(category, (app.categories.get(category) || 0) + durationSeconds);
    }
  }
  return {
    activeSeconds: daily.reduce((sum, day) => sum + day.activeSeconds, 0),
    focusSeconds: daily.reduce((sum, day) => sum + day.focusSeconds, 0),
    pomodoros: daily.reduce((sum, day) => sum + day.pomodoros, 0),
    daily,
    dailyActive: daily.map((day) => day.activeSeconds),
    dailyFocus: daily.map((day) => day.focusSeconds),
    recordedDays: days.filter(hasLogData).length,
    apps: [...apps.values()].map(({ categories, ...app }) => ({
      ...app,
      category: [...categories.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '其他',
    })).filter((app) => app.seconds > 0).sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name)).slice(0, 10),
  };
}

export function createAnalysisDataFromLogs(kind, currentDays, previousDays, now = new Date()) {
  const range = getAnalysisDateRanges(kind, now);
  if (!Array.isArray(currentDays) || currentDays.length !== range.currentDates.length
    || !Array.isArray(previousDays) || previousDays.length !== range.previousDates.length) {
    throw new Error('分析日志日期数量不完整');
  }
  for (const [days, dates] of [[currentDays, range.currentDates], [previousDays, range.previousDates]]) {
    days.forEach((day, index) => {
      if (day?.date !== dates[index]) throw new Error(`分析日志日期不匹配：应为 ${dates[index]}`);
    });
  }
  const current = aggregateLoggedDays(currentDays);
  const previous = aggregateLoggedDays(previousDays);
  const best = current.daily.reduce((result, day) => day.focusSeconds > (result?.focusSeconds || 0) ? day : result, null);
  return {
    kind,
    dataMode: 'local',
    periodStart: range.periodStart,
    periodEnd: range.periodEnd,
    title: kind === 'daily' ? `${range.periodEnd} 昨日活动分析` : `${range.periodStart} — ${range.periodEnd} 周活动分析`,
    activeSeconds: current.activeSeconds,
    focusSeconds: current.focusSeconds,
    previousFocusSeconds: previous.recordedDays ? previous.focusSeconds : null,
    pomodoros: current.pomodoros,
    apps: current.apps,
    dailyFocus: current.dailyFocus,
    dailyActive: current.dailyActive,
    daily: current.daily,
    bestDate: best?.date || null,
    coverage: { recordedDays: current.recordedDays, expectedDays: currentDays.length },
    previousCoverage: { recordedDays: previous.recordedDays, expectedDays: previousDays.length },
  };
}

function focusComparison(data, periodName) {
  if (data.previousFocusSeconds == null) return `${periodName}暂无可用活动记录，不计算专注变化。`;
  if (!data.previousFocusSeconds) return `${periodName}没有专注记录，不计算变化百分比。`;
  const change = Math.round((data.focusSeconds - data.previousFocusSeconds) / data.previousFocusSeconds * 100);
  return `专注时长较${periodName}${change >= 0 ? '增加' : '减少'} ${Math.abs(change)}%。`;
}

function createRealLogReportContent(data, focusRate) {
  const comparison = focusComparison(data, data.kind === 'daily' ? '前一日' : '前一周');
  const topApp = data.apps[0];
  if (data.kind === 'daily') {
    const overview = data.activeSeconds || data.focusSeconds
      ? `昨天，设备上记录了 ${duration(data.activeSeconds)}的活跃时间，其中 ${duration(data.focusSeconds)}进入专注，专注占比 ${focusRate}%。你还完成了 ${data.pomodoros} 个番茄钟。${comparison}`
      : `${data.periodEnd} 没有活动或专注记录，完成了 ${data.pomodoros} 个番茄钟。没有记录并不代表这一天没有收获。${comparison}`;
    const observation = topApp
      ? `在已记录的应用中，**${topApp.name}** 占据了最多时间，共 ${duration(topApp.seconds)}。${data.focusSeconds ? '这些数字呈现的是时间如何分布，而不是对工作质量的评判。' : '虽然有活动记录，但没有识别到专注片段；可以从一段不被打断的 25 分钟开始。'}`
      : '当前记录还不足以描绘应用投入与时间节奏，可以等下一次活动日志积累后再回来看看。';
    return [
      '## 这段时间', overview, '',
      '## 值得保留', observation, '',
      '## 可以试着',
      data.focusSeconds
        ? '从昨天相对完整的专注时段里选一个，今天为它留出同样的低打扰空间；结束后记得短暂离开屏幕。'
        : '今天只做一个小实验：选择一项明确任务，开启一个番茄钟，看看节奏是否更舒服。',
    ].join('\n');
  }
  const rhythm = data.bestDate
    ? `${data.bestDate} 是本周专注记录最多的一天，共 ${duration(Math.max(...data.dailyFocus))}。可以把这一天的时间安排作为参考，而不必把其他日子都变成同一个样子。`
    : '本周没有可用于比较每日节奏的专注记录。等记录逐渐积累后，趋势图会更容易呈现你的节奏。';
  return [
    '## 这段时间',
    `这一周有 ${data.coverage.recordedDays}/${data.coverage.expectedDays} 天留下活动记录，共计活跃 ${duration(data.activeSeconds)}、专注 ${duration(data.focusSeconds)}，专注占比 ${focusRate}%，完成 ${data.pomodoros} 个番茄钟。${comparison}`,
    '',
    '## 值得保留', rhythm,
    topApp ? `**${topApp.name}** 是本周投入最多的应用，共 ${duration(topApp.seconds)}。它可以帮助你回看主要精力放在了哪里。` : '应用记录暂时为空，先保留这份空白，不需要用推测补齐。',
    '',
    '## 可以试着',
    '下一周挑选两个相对从容的时段，各安排一段 25—50 分钟的专注。结束后离开屏幕休息，再用下一次真实记录看看这种安排是否适合自己。',
  ].join('\n');
}

export function createLocalAnalysisReport(data, options = {}) {
  const focusRate = data.activeSeconds ? Math.round(data.focusSeconds / data.activeSeconds * 100) : 0;
  let content;
  if (data.dataMode === 'local') {
    content = createRealLogReportContent(data, focusRate);
  } else if (data.kind === 'daily') {
    const change = data.previousFocusSeconds ? Math.round((data.focusSeconds - data.previousFocusSeconds) / data.previousFocusSeconds * 100) : 0;
    content = [
      '## 昨日节奏',
      `活动记录显示，昨日活跃 ${duration(data.activeSeconds)}，其中专注 ${duration(data.focusSeconds)}，专注率 ${focusRate}%。完成 ${data.pomodoros} 个番茄钟，专注时长较前一日${change >= 0 ? '增加' : '减少'} ${Math.abs(change)}%。`,
      '',
      '## 时间分布',
      data.apps.map((app) => `- **${app.name}** · ${app.category} · ${duration(app.seconds)}`).join('\n'),
      '',
      '## 观察与建议',
      `1. ${data.highlights[0]}，建议继续为这一时段保留低打扰环境。`,
      `2. ${data.highlights[1]}，可以把短时沟通集中到一个固定窗口。`,
      `3. ${data.highlights[2]}，下一天可沿用相近的专注与休息间隔。`,
    ].join('\n');
  } else {
    const change = data.previousFocusSeconds ? Math.round((data.focusSeconds - data.previousFocusSeconds) / data.previousFocusSeconds * 100) : 0;
    content = [
      '## 本周概览',
      `汇总七天活动日志，本周活跃 ${duration(data.activeSeconds)}，专注 ${duration(data.focusSeconds)}，专注率 ${focusRate}%。共完成 ${data.pomodoros} 个番茄钟，总专注时长较前一周${change >= 0 ? '增加' : '减少'} ${Math.abs(change)}%。`,
      '',
      '## 应用与投入',
      data.apps.map((app) => `- **${app.name}** · ${app.category} · ${duration(app.seconds)}`).join('\n'),
      '',
      '## 节奏观察',
      `本周最专注的一天是 ${data.bestDate}。${data.highlights[0]}，说明稳定的时间块比零散延长工作更有效。`,
      `${data.highlights[1]}。建议下一周继续保护高价值学习与创作时间，同时让沟通集中发生。`,
      '',
      '## 下一周实验',
      '选择两个上午作为固定深度工作时段，每段保持 25—50 分钟；结束后离开屏幕休息，并观察完成质量而不只是时长。',
    ].join('\n');
  }
  return {
    id: `${data.kind}-${data.periodEnd}`,
    kind: data.kind,
    periodStart: data.periodStart,
    periodEnd: data.periodEnd,
    title: data.title,
    content,
    data,
    createdAt: new Date().toISOString(),
    source: 'local',
    model: 'local-insight',
    dataMode: data.dataMode,
    scheduled: Boolean(options.scheduled),
    note: options.note || '未调用外部模型，由本地分析规则生成。',
  };
}
