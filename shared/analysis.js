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

export function createLocalAnalysisReport(data, options = {}) {
  const focusRate = data.activeSeconds ? Math.round(data.focusSeconds / data.activeSeconds * 100) : 0;
  const change = data.previousFocusSeconds ? Math.round((data.focusSeconds - data.previousFocusSeconds) / data.previousFocusSeconds * 100) : 0;
  const appLines = data.apps.map((app) => `- **${app.name}** · ${app.category} · ${duration(app.seconds)}`).join('\n');
  let content;
  if (data.kind === 'daily') {
    content = [
      '## 昨日节奏',
      `虚拟记录显示，昨日活跃 ${duration(data.activeSeconds)}，其中专注 ${duration(data.focusSeconds)}，专注率 ${focusRate}%。完成 ${data.pomodoros} 个番茄钟，专注时长较前一日${change >= 0 ? '增加' : '减少'} ${Math.abs(change)}%。`,
      '',
      '## 时间分布',
      appLines,
      '',
      '## 观察与建议',
      `1. ${data.highlights[0]}，建议继续为这一时段保留低打扰环境。`,
      `2. ${data.highlights[1]}，可以把短时沟通集中到一个固定窗口。`,
      `3. ${data.highlights[2]}，下一天可沿用相近的专注与休息间隔。`,
    ].join('\n');
  } else {
    content = [
      '## 本周概览',
      `基于七天虚拟活动日志，本周活跃 ${duration(data.activeSeconds)}，专注 ${duration(data.focusSeconds)}，专注率 ${focusRate}%。共完成 ${data.pomodoros} 个番茄钟，总专注时长较前一周${change >= 0 ? '增加' : '减少'} ${Math.abs(change)}%。`,
      '',
      '## 应用与投入',
      appLines,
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
    createdAt: new Date().toISOString(),
    source: 'local',
    model: 'local-insight',
    dataMode: 'virtual',
    scheduled: Boolean(options.scheduled),
    note: options.note || '未调用外部模型，由本地规则分析虚拟数据。',
  };
}
