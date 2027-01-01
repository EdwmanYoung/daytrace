import * as React from 'react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, ArrowUp, BookOpen, BriefcaseBusiness, CalendarDays, ChartNoAxesColumnIncreasing, Check,
  CircleEllipsis, Clock3, FileText, FolderOpen, Gauge, Leaf, ListFilter,
  MessageCircleMore, Moon, Pause, Play, Plus, Quote, RotateCcw, Settings2, ShieldCheck,
  SkipForward, SlidersHorizontal, Sparkles, SquareActivity, TimerReset, X, ShieldAlert, ExternalLink,
} from 'lucide-react';
import { api } from './lib/api';
import TitleBar from './TitleBar';
import DaytraceLogo from './DaytraceLogo';
import AnalysisPage from './AnalysisPage';
import LlmSettings from './LlmSettings';
import { formatDuration } from '../shared/focus.js';
import { createDayRhythm } from '../shared/day-rhythm.js';
import { MAX_MOTTO_LENGTH, normalizeMottoText } from '../shared/daily-quote.js';
import { createWeeklySummary } from '../shared/week.js';
import { mergeActivitySnapshot } from '../shared/activity-updates.js';
import type { WeeklySummary } from '../shared/week.js';
import type { ActivityCategory, AnalysisKind, AnalysisReport, AppSnapshot, DayLog, Settings } from '../shared/types';

type Page = 'today' | 'week' | 'analysis' | 'logs' | 'rules' | 'settings';
type Toast = { id: number; message: string } | null;

const categoryMeta: Record<ActivityCategory, { label: string; className: string }> = {
  learning: { label: '学习', className: 'learning' },
  work: { label: '工作', className: 'work' },
  communication: { label: '沟通', className: 'communication' },
  entertainment: { label: '娱乐', className: 'entertainment' },
  other: { label: '其他', className: 'other' },
  idle: { label: '空闲', className: 'idle' },
};

function time(value: string) {
  return new Date(value).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function fullDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
}

function CategoryIcon({ category, size = 17 }: { category: ActivityCategory; size?: number }) {
  if (category === 'learning') return <BookOpen size={size} />;
  if (category === 'work') return <BriefcaseBusiness size={size} />;
  if (category === 'communication') return <MessageCircleMore size={size} />;
  if (category === 'idle') return <Moon size={size} />;
  if (category === 'entertainment') return <Play size={size} />;
  return <CircleEllipsis size={size} />;
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button className={`toggle ${checked ? 'is-on' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}

function SectionTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="section-title">
      <div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>
      {action}
    </div>
  );
}

function TimerPanel({ snapshot, onAction, onOpenData, onToast, updateSettings }: {
  snapshot: AppSnapshot;
  onAction: (action: 'start' | 'pause' | 'resume' | 'reset' | 'skip') => void;
  onOpenData: () => void;
  onToast: (message: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
}) {
  const { timer, settings } = snapshot;
  const isBreak = timer.phase !== 'focus';
  const progress = timer.totalSeconds ? 1 - timer.remainingSeconds / timer.totalSeconds : 0;
  const radius = 105;
  const circumference = 2 * Math.PI * radius;
  const primaryAction = timer.status === 'running' ? 'pause' : timer.status === 'paused' ? 'resume' : 'start';
  const phaseLabel = timer.phase === 'focus' ? '专注时间' : timer.phase === 'longBreak' ? '长休息' : '短休息';

  return (
    <aside className="right-column">
      <section className={`timer-panel ${isBreak ? 'break' : ''}`}>
        <div className="timer-heading">
          <div><span className="eyebrow">POMODORO</span><h2>番茄钟</h2></div>
          {timer.autoStarted && timer.status !== 'idle' && <span className="auto-badge"><Sparkles size={12} /> 自动启动</span>}
        </div>
        <div className="timer-orbit">
          <svg viewBox="0 0 240 240" aria-label={`剩余 ${formatDuration(timer.remainingSeconds, true)}`}>
            <circle className="orbit-track" cx="120" cy="120" r={radius} />
            <circle
              className="orbit-progress" cx="120" cy="120" r={radius}
              strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)}
            />
          </svg>
          <div className="timer-readout">
            <span>{phaseLabel}</span>
            <strong>{formatDuration(timer.remainingSeconds, true)}</strong>
            <small>{timer.status === 'running' ? (isBreak ? '放慢一点，恢复精力' : '一次，只做好一件事') : timer.status === 'paused' ? '已暂停' : '准备好就开始'}</small>
          </div>
        </div>
        <div className="timer-controls">
          <button className="icon-button" title="重置" aria-label="重置番茄钟" onClick={() => onAction('reset')}><RotateCcw size={18} /></button>
          <button className="timer-primary" onClick={() => onAction(primaryAction)}>
            {primaryAction === 'pause' ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
            {primaryAction === 'pause' ? '暂停' : primaryAction === 'resume' ? '继续' : '开始专注'}
          </button>
          <button className="icon-button" title="跳过本阶段" aria-label="跳过本阶段" onClick={() => onAction('skip')}><SkipForward size={18} /></button>
        </div>
        <div className="cycle-dots" aria-label={`本轮已完成 ${timer.completedCycles % settings.cyclesBeforeLongBreak} 个番茄钟`}>
          {Array.from({ length: settings.cyclesBeforeLongBreak }, (_, index) => (
            <span key={index} className={index < timer.completedCycles % settings.cyclesBeforeLongBreak ? 'done' : ''} />
          ))}
          <small>{timer.completedCycles} 个累计专注</small>
        </div>
      </section>

      <section className="auto-rule">
        <div className="auto-rule-icon"><Gauge size={17} /></div>
        <div><strong>学习时，自动开始</strong><p>连续专注满 {settings.focusThresholdMinutes} 分钟后触发<br />{settings.focusMinutes} 分钟番茄钟</p></div>
        <Toggle checked={settings.autoPomodoro} onChange={(autoPomodoro) => updateSettings({ autoPomodoro })} label="学习时自动开始番茄钟" />
      </section>

      <section className="local-log-card">
        <div className="local-log-top"><FileText size={18} /><span>今日活动日志</span><ShieldCheck size={16} /></div>
        <strong>{snapshot.today.date}.md</strong>
        <p>已自动保存 · 仅保存在此设备</p>
        <button className="text-button" onClick={snapshot.isDesktop ? onOpenData : () => onToast('桌面版可打开本地日志文件夹')}>打开日志文件夹 <ArrowRight size={14} /></button>
      </section>
    </aside>
  );
}

function Dashboard({ snapshot, onAction, onOpenData, onToast, updateSettings, onRequestPermission, onOpenPermission, scrollRootRef }: {
  snapshot: AppSnapshot;
  onAction: (action: 'start' | 'pause' | 'resume' | 'reset' | 'skip') => void;
  onOpenData: () => void;
  onToast: (message: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  onRequestPermission: () => void;
  onOpenPermission: () => void;
  scrollRootRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [filter, setFilter] = useState<'all' | 'focus'>('all');
  const [visibleCount, setVisibleCount] = useState(8);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const { today, currentActivity, settings, timer } = snapshot;
  const segments = useMemo(() => [...today.segments]
    .filter((item) => filter === 'all' || item.isFocus)
    .sort((a, b) => b.start.localeCompare(a.start)), [today.segments, filter]);
  const visibleSegments = useMemo(() => segments.slice(0, visibleCount), [segments, visibleCount]);
  const timelineFeed = useMemo(() => (
    <>
      <div className="timeline-list">
        {visibleSegments.map((item) => (
          <article className="timeline-item" key={item.id}>
            <div className="timeline-time"><strong>{time(item.start)}</strong><span>{time(item.end)}</span></div>
            <div className={`timeline-marker ${categoryMeta[item.category].className}`}><CategoryIcon category={item.category} /></div>
            <div className="timeline-copy"><strong>{item.appName}{item.isFocus && <span className="focus-label">专注</span>}</strong><p title={item.title}>{item.title}</p></div>
            <div className="timeline-duration"><span>{categoryMeta[item.category].label}</span><strong>{formatDuration(item.duration)}</strong></div>
          </article>
        ))}
        {!segments.length && <div className="empty-state"><Clock3 size={28} /><strong>还没有{filter === 'focus' ? '专注' : ''}活动</strong><p>活动出现后，会自动排列在这里。</p></div>}
      </div>
      {segments.length > 0 && (
        <div className="timeline-feed-footer" ref={loadMoreRef}>
          <span aria-live="polite">已显示 {visibleSegments.length} / 共 {segments.length} 段</span>
          {visibleCount < segments.length && <button className="text-button" onClick={() => setVisibleCount((count) => Math.min(count + 8, segments.length))}><Plus size={14} /> 加载更多</button>}
        </div>
      )}
    </>
  ), [filter, segments, visibleCount, visibleSegments]);
  const focusElapsed = currentActivity?.focusSince ? Math.floor((Date.now() - new Date(currentActivity.focusSince).getTime()) / 1000) : 0;
  const focusProgress = Math.min(100, focusElapsed / (settings.focusThresholdMinutes * 60) * 100);
  const rhythm = useMemo(() => createDayRhythm(today), [today]);
  const rhythmMaxSeconds = Math.max(...rhythm.map((item) => item.activeSeconds), 1);
  const currentHour = new Date().getHours();

  useEffect(() => setVisibleCount(8), [today.date, filter]);

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || visibleCount >= segments.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisibleCount((count) => Math.min(count + 8, segments.length));
      }
    }, { root: scrollRootRef.current, rootMargin: '180px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [scrollRootRef, segments.length, visibleCount]);

  return (
    <div className="page dashboard-page">
      <header className="page-header">
        <div><span className="eyebrow">TODAY · 今日</span><h1>今天，保持自己的节奏。</h1><p>{fullDate(today.date)}，你的时间都清晰地留在本地。</p></div>
        <button className="primary-button" onClick={() => onAction(timer.status === 'running' ? 'pause' : timer.status === 'paused' ? 'resume' : 'start')}>
          {timer.status === 'running' ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
          {timer.status === 'running' ? '暂停专注' : timer.status === 'paused' ? '继续专注' : '立即专注'}
        </button>
      </header>

      {snapshot.activityPermission.required && !snapshot.activityPermission.granted && (
        <section className="permission-card" role="status">
          <div className="permission-icon"><ShieldAlert size={20} /></div>
          <div><strong>允许读取窗口标题，完善专注识别</strong><p>未授权时仍会记录前台应用，但不会读取窗口标题，标题关键词暂不参与匹配。授权仅用于本机活动记录。</p></div>
          <div className="permission-actions"><button className="primary-button" onClick={onRequestPermission}>检查并授权</button><button className="text-button" onClick={onOpenPermission}>打开系统设置 <ExternalLink size={13} /></button></div>
        </section>
      )}

      <section className="stats-strip">
        <div><span>今日活跃</span><strong>{formatDuration(today.totalActiveSeconds)}</strong><small><SquareActivity size={13} /> {today.segments.length} 段活动</small></div>
        <div><span>专注时间</span><strong>{formatDuration(today.totalFocusSeconds)}</strong><small><Leaf size={13} /> 占活跃时间 {today.totalActiveSeconds ? Math.round(today.totalFocusSeconds / today.totalActiveSeconds * 100) : 0}%</small></div>
        <div><span>完成番茄钟</span><strong>{today.pomodoros.length}<em> 个</em></strong><small><Check size={13} /> 累计 {today.pomodoros.reduce((sum, item) => sum + item.minutes, 0)} 分钟</small></div>
        <div className="daily-rhythm" role="img" aria-label="今日每小时活动柱状图">
          <div className="daily-rhythm-heading"><span>今日节奏</span><div className="daily-rhythm-legend"><span><i />专注</span><span><i />其他活动</span></div></div>
          <div className="daily-rhythm-chart">
            {rhythm.map((item) => {
              const hourLabel = `${String(item.hour).padStart(2, '0')}:00—${String((item.hour + 1) % 24).padStart(2, '0')}:00`;
              return <div className={`daily-hour ${item.hour === currentHour ? 'current' : ''}`} key={item.hour} title={`${hourLabel} · 活跃 ${formatDuration(item.activeSeconds)} · 专注 ${formatDuration(item.focusSeconds)}`}>
                <div className="daily-bar-track">
                  <i className="daily-active-bar" style={{ height: `${item.activeSeconds / rhythmMaxSeconds * 100}%`, minHeight: item.activeSeconds ? 3 : 0 }} />
                  <i className="daily-focus-bar" style={{ height: `${item.focusSeconds / rhythmMaxSeconds * 100}%`, minHeight: item.focusSeconds ? 3 : 0 }} />
                </div>
                <span>{[0, 6, 12, 18, 23].includes(item.hour) ? `${String(item.hour).padStart(2, '0')}时` : ''}</span>
              </div>;
            })}
          </div>
        </div>
      </section>

      <div className="dashboard-grid">
        <main className="main-column">
          <section className={`now-playing ${currentActivity?.isFocus ? 'focus' : ''}`}>
            <div className="now-symbol">{currentActivity ? <CategoryIcon category={currentActivity.category} size={21} /> : <Pause size={20} />}</div>
            <div className="now-copy">
              <span>{currentActivity ? (currentActivity.isFocus ? '正在进入心流' : '当前活动') : '活动记录已暂停'}</span>
              <strong>{currentActivity?.appName || '准备好后，继续记录今天'}</strong>
              <p>{currentActivity?.title || '开启记录后，迹刻才会读取前台应用。'}</p>
              {currentActivity?.isFocus && settings.autoPomodoro && (
                <div className="focus-threshold"><i style={{ width: `${timer.autoStarted ? 100 : focusProgress}%` }} /></div>
              )}
            </div>
            <div className="now-state">
              <span className={`status-dot ${settings.trackingEnabled ? '' : 'off'}`} />
              {currentActivity?.isFocus && timer.autoStarted && timer.status !== 'idle' ? '番茄钟运行中' : settings.trackingEnabled ? '正在记录' : '已暂停'}
            </div>
          </section>

          <section className="timeline-section">
            <SectionTitle
              eyebrow="ACTIVITY LOG"
              title="活动时间线"
              action={<div className="filter-tabs"><ListFilter size={14} /><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>全部</button><button className={filter === 'focus' ? 'active' : ''} onClick={() => setFilter('focus')}>仅专注</button></div>}
            />
            {timelineFeed}
          </section>

        </main>
        <TimerPanel snapshot={snapshot} onAction={onAction} onOpenData={onOpenData} onToast={onToast} updateSettings={updateSettings} />
      </div>
    </div>
  );
}

const LogsPage = memo(function LogsPage({ snapshot, onOpenData, onToast }: { snapshot: AppSnapshot; onOpenData: () => void; onToast: (message: string) => void }) {
  const [selectedDate, setSelectedDate] = useState(snapshot.today.date);
  const [archivedLog, setArchivedLog] = useState<DayLog | null>(null);
  const todayDate = snapshot.today.date;
  const log = selectedDate === todayDate ? snapshot.today : archivedLog;
  useEffect(() => {
    if (selectedDate === todayDate) return;
    let active = true;
    void api.getLog(selectedDate).then((day) => { if (active) setArchivedLog(day); });
    return () => { active = false; };
  }, [selectedDate, todayDate]);
  return (
    <div className="page logs-page">
      <header className="page-header"><div><span className="eyebrow">DAILY ARCHIVE</span><h1>每一天，都有迹可循。</h1><p>每天一份活动日志，无需注册，也不会上传。</p></div><button className="secondary-button" onClick={snapshot.isDesktop ? onOpenData : () => onToast('桌面版可打开本地日志文件夹')}><FolderOpen size={16} /> 打开日志文件夹</button></header>
      <div className="logs-layout">
        <aside className="date-list">
          <span className="eyebrow">最近记录</span>
          {snapshot.logs.map((item) => (
            <button key={item.date} className={selectedDate === item.date ? 'active' : ''} onClick={() => setSelectedDate(item.date)}>
              <span>{item.date === todayDate ? '今天' : fullDate(item.date)}</span><strong>{item.date.slice(5).replace('-', ' / ')}</strong><small>{formatDuration(item.totalActiveSeconds)} · {item.pomodorosCompleted} 个番茄钟</small>
            </button>
          ))}
        </aside>
        {log?.date === selectedDate ? <main className="log-detail">
          <SectionTitle eyebrow={log.date} title={fullDate(log.date)} action={<span className="file-pill"><FileText size={14} /> {log.date}.md</span>} />
          <section className="log-summary"><div><span>活跃</span><strong>{formatDuration(log.totalActiveSeconds)}</strong></div><div><span>专注</span><strong>{formatDuration(log.totalFocusSeconds)}</strong></div><div><span>番茄钟</span><strong>{log.pomodoros.length} 个</strong></div></section>
          <div className="log-table-header"><span>时间 / 应用</span><span>分类</span><span>时长</span></div>
          {log.segments.map((item) => <div className="log-table-row" key={item.id}><div><strong>{time(item.start)} — {time(item.end)} · {item.appName}</strong><p>{item.title}</p></div><span className={`category-text ${categoryMeta[item.category].className}`}>{categoryMeta[item.category].label}</span><strong>{formatDuration(item.duration)}</strong></div>)}
          {!log.segments.length && <div className="empty-state archive-empty"><FileText size={30} /><strong>这一天的日志已归档</strong><p>{snapshot.isDesktop ? '当天没有记录活动片段。' : '历史日志的完整片段由桌面版保存在本机。'}</p></div>}
        </main> : <div className="app-loading"><span>正在读取活动日志…</span></div>}
      </div>
    </div>
  );
}, (previous, next) => previous.snapshot.today === next.snapshot.today
  && previous.snapshot.logs === next.snapshot.logs
  && previous.snapshot.isDesktop === next.snapshot.isDesktop);

const WeekPage = memo(function WeekPage({ snapshot }: { snapshot: AppSnapshot }) {
  const [archivedDays, setArchivedDays] = useState<DayLog[] | null>(null);
  const dates = snapshot.logs.slice(0, 7).filter(({ date }) => date !== snapshot.today.date).map(({ date }) => date).join(',');
  useEffect(() => {
    let active = true;
    void Promise.all(dates ? dates.split(',').map((date) => api.getLog(date)) : []).then((days) => {
      if (active) setArchivedDays(days);
    });
    return () => { active = false; };
  }, [dates]);

  const summary = useMemo<WeeklySummary | null>(() => archivedDays && createWeeklySummary(
    [snapshot.today, ...archivedDays.filter(({ date }) => date !== snapshot.today.date)],
    new Date(`${snapshot.today.date}T12:00:00`),
  ), [archivedDays, snapshot.today]);

  if (!summary) return <div className="app-loading"><ChartNoAxesColumnIncreasing size={28} /><span>正在汇总这一周…</span></div>;
  const maxSeconds = Math.max(...summary.days.map((day) => day.totalActiveSeconds), 1);
  const maxAppSeconds = Math.max(...summary.apps.map((app) => app.seconds), 1);
  return (
    <div className="page week-page">
      <header className="page-header"><div><span className="eyebrow">WEEKLY REVIEW · 最近 7 天</span><h1>把七天，看成一幅作品。</h1><p>{summary.startDate} — {summary.endDate}，由本机每日活动日志自动汇总。</p></div><span className="week-edition">VOL. 07<br /><small>LOCAL ARCHIVE</small></span></header>
      <section className="week-stats">
        <div><span>本周活跃</span><strong>{formatDuration(summary.totalActiveSeconds)}</strong><small>七天累计活动</small></div>
        <div><span>本周专注</span><strong>{formatDuration(summary.totalFocusSeconds)}</strong><small>学习与心流时间</small></div>
        <div><span>专注率</span><strong>{summary.focusRate}<em>%</em></strong><small>专注占活跃时间</small></div>
        <div><span>完成番茄钟</span><strong>{summary.pomodorosCompleted}<em> 个</em></strong><small>手动与自动合计</small></div>
      </section>
      <SectionTitle eyebrow="RHYTHM / 01" title="一周节奏" action={<div className="chart-legend"><span><i />专注</span><span><i />其他活动</span></div>} />
      <div className="week-editorial-grid">
        <section className="week-chart-section">
          <div className="week-chart">
            {summary.days.map((day) => {
              const date = new Date(`${day.date}T12:00:00`);
              const isToday = day.date === snapshot.today.date;
              return <div className={`week-day ${isToday ? 'today' : ''}`} key={day.date} title={`${day.date}：活跃 ${formatDuration(day.totalActiveSeconds)}，专注 ${formatDuration(day.totalFocusSeconds)}`}>
                <span className="week-value">{day.totalActiveSeconds ? `${Math.round(day.totalActiveSeconds / 360) / 10}h` : '—'}</span>
                <div className="week-bar-track"><i className="week-active-bar" style={{ height: `${day.totalActiveSeconds / maxSeconds * 100}%` }} /><i className="week-focus-bar" style={{ height: `${day.totalFocusSeconds / maxSeconds * 100}%` }} /></div>
                <strong>{date.toLocaleDateString('zh-CN', { weekday: 'short' })}</strong><small>{day.date.slice(5).replace('-', '.')}</small>
              </div>;
            })}
          </div>
        </section>
        <aside className="week-best">
          <span className="eyebrow">PEAK DAY / 02</span><p>最专注的一天</p>
          {summary.bestDate ? <><strong>{summary.bestDate.slice(8)}</strong><h3>{new Date(`${summary.bestDate}T12:00:00`).toLocaleDateString('zh-CN', { month: 'long', weekday: 'long' })}</h3><div><span>当日专注</span><b>{formatDuration(summary.days.find((day) => day.date === summary.bestDate)?.totalFocusSeconds || 0)}</b></div></> : <><strong>—</strong><h3>等待第一段记录</h3></>}
          <span className="week-best-note">不求每天相同，<br />只留住真实的节奏。</span>
        </aside>
      </div>
      <section className="week-apps">
        <SectionTitle eyebrow="TOP APPLICATIONS / 03" title="这一周，时间去了哪里" />
        <div className="week-app-list">
          {summary.apps.map((app, index) => <div className="week-app-row" key={app.name}><span>{String(index + 1).padStart(2, '0')}</span><strong>{app.name}</strong><div><i style={{ width: `${app.seconds / maxAppSeconds * 100}%` }} /></div><b>{formatDuration(app.seconds)}</b></div>)}
          {!summary.apps.length && <div className="empty-state"><ChartNoAxesColumnIncreasing size={28} /><strong>还没有可汇总的活动</strong><p>开始记录后，这里会出现你的每周节奏。</p></div>}
        </div>
      </section>
    </div>
  );
}, (previous, next) => previous.snapshot.today === next.snapshot.today
  && previous.snapshot.logs === next.snapshot.logs);

function TagEditor({ title, description, tags, onChange, placeholder }: { title: string; description: string; tags: string[]; onChange: (tags: string[]) => void; placeholder: string }) {
  const [value, setValue] = useState('');
  const add = () => {
    const tag = value.trim();
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
    setValue('');
  };
  return (
    <section className={`setting-block ${title === '专注关键词' ? 'keyword-tags' : ''}`}>
      <div className="setting-description"><h3>{title}</h3><p>{description}</p></div>
      <div className="tag-editor">
        <div className="tags">{tags.map((tag) => <span key={tag}>{tag}<button aria-label={`移除 ${tag}`} onClick={() => onChange(tags.filter((item) => item !== tag))}><X size={12} /></button></span>)}</div>
        <div className="tag-input"><input value={value} placeholder={placeholder} onChange={(event) => setValue(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') add(); }} /><button onClick={add} disabled={!value.trim()}><Plus size={15} /> 添加</button></div>
      </div>
    </section>
  );
}

const RulesPage = memo(function RulesPage({ snapshot, updateSettings }: { snapshot: AppSnapshot; updateSettings: (patch: Partial<Settings>) => void }) {
  const { settings } = snapshot;
  return (
    <div className="page settings-page">
      <header className="page-header"><div><span className="eyebrow">FOCUS RULES</span><h1>让专注，自然发生。</h1><p>本地规则快速识别，可选 LLM 语义判断，命中后自动启动番茄钟。</p></div><span className="header-status"><span className={`status-dot ${settings.autoPomodoro ? '' : 'off'}`} />{settings.autoPomodoro ? '自动触发已开启' : '自动触发已关闭'}</span></header>
      <section className="settings-group">
        <div className="settings-group-heading"><SlidersHorizontal size={19} /><div><h2>自动专注</h2><p>设置何时进入番茄钟</p></div></div>
        <div className="setting-row"><div><h3>检测到时自动启动</h3><p>连续学习达到阈值后启动；离开学习状态后重新布防。</p></div><Toggle checked={settings.autoPomodoro} onChange={(autoPomodoro) => updateSettings({ autoPomodoro })} label="自动启动番茄钟" /></div>
        <div className="setting-row slider-row"><div><h3>专注识别阈值</h3><p>避免短暂切换窗口就打断你的节奏。</p></div><div className="range-control"><input type="range" min="1" max="15" value={settings.focusThresholdMinutes} onChange={(event) => updateSettings({ focusThresholdMinutes: Number(event.target.value) })} /><strong>{settings.focusThresholdMinutes} 分钟</strong></div></div>
        <div className="setting-row llm-focus-row"><div><h3><Sparkles size={15} /> LLM 语义专注判断</h3><p>识别文献阅读、知识视频和 Agent 协作。仅在本地规则无法判断且应用或标题变化时请求，结果本地缓存，不会每 5 秒调用。</p><small>{settings.llmModel ? `与每日一句、智能分析共用 ${settings.llmModel}；开启后会把当前应用名和窗口标题发送给该服务。` : '尚未选择默认模型，请先在偏好设置中完成 LLM 配置。'}</small></div><Toggle checked={settings.llmFocusDetectionEnabled} onChange={(llmFocusDetectionEnabled) => updateSettings({ llmFocusDetectionEnabled })} label="LLM 语义专注判断" /></div>
      </section>
      <section className="settings-group">
        <div className="settings-group-heading"><BookOpen size={19} /><div><h2>学习识别规则</h2><p>应用名或窗口标题命中任意一项即可</p></div></div>
        <TagEditor title="学习应用" description="已内置 Kimi、Codex、Claude 等 Agent 工具；也可填写其他进程名，例如 Code、Obsidian。" tags={settings.learningApps} onChange={(learningApps) => updateSettings({ learningApps })} placeholder="添加应用进程名" />
        <TagEditor title="专注关键词" description="匹配窗口标题，支持中英文，例如课程、论文、tutorial。" tags={settings.focusKeywords} onChange={(focusKeywords) => updateSettings({ focusKeywords })} placeholder="添加标题关键词" />
      </section>
    </div>
  );
}, (previous, next) => previous.snapshot.settings === next.snapshot.settings);

function NumberSetting({ label, description, value, min, max, unit, onChange }: { label: string; description: string; value: number; min: number; max: number; unit: string; onChange: (value: number) => void }) {
  return <div className="setting-row"><div><h3>{label}</h3><p>{description}</p></div><label className="number-input"><input type="number" min={min} max={max} value={value} onChange={(event) => onChange(Math.max(min, Math.min(max, Number(event.target.value) || min)))} /><span>{unit}</span></label></div>;
}

function MottoSettings({ snapshot, updateSettings, onToast }: { snapshot: AppSnapshot; updateSettings: (patch: Partial<Settings>) => Promise<void>; onToast: (message: string) => void }) {
  const [draft, setDraft] = useState(snapshot.settings.mottoText);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  useEffect(() => setDraft(snapshot.settings.mottoText), [snapshot.settings.mottoText]);
  const normalized = normalizeMottoText(draft);
  const dirty = normalized !== snapshot.settings.mottoText;
  const generatedTime = new Date(snapshot.dailyQuote.generatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  const sourceText = snapshot.dailyQuote.source === 'custom'
    ? '正在显示你的座右铭'
    : snapshot.dailyQuote.source === 'llm'
      ? `由 ${snapshot.dailyQuote.model} 于 ${generatedTime} 生成`
      : snapshot.settings.llmBaseUrl && snapshot.settings.llmApiKeyConfigured && snapshot.settings.llmModel
        ? '模型暂不可用，当前显示内置短句'
        : '当前显示内置短句；配置模型后可自动生成';

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      await updateSettings({ mottoText: normalized });
      onToast(normalized ? '座右铭已保存并显示在标题栏' : '已恢复每日一句');
    } catch (error) {
      onToast(error instanceof Error ? error.message : '每日一句设置保存失败');
    } finally {
      setSaving(false);
    }
  };

  const refresh = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      const next = await api.refreshDailyQuote();
      onToast(next.dailyQuote.source === 'llm'
        ? `已生成新的每日一句 · ${next.dailyQuote.model}`
        : next.dailyQuote.source === 'custom'
          ? '正在显示你的自定义座右铭'
          : '模型未配置或暂不可用，已使用内置短句');
    } catch (error) {
      onToast(error instanceof Error ? error.message : '每日一句生成失败，已保留内置短句');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section className="settings-group motto-settings">
      <div className="settings-group-heading"><Quote size={19} /><div><h2>每日一句</h2><p>在标题栏留一句与你同行的话</p></div></div>
      <div className="setting-block">
        <div className="setting-description"><h3>生成方式</h3><p>每日启动：每天首次启动软件时生成；窗口启动：每次打开主窗口时重新生成。也可以随时手动刷新。</p></div>
        <div className="quote-generation-control">
          <div className="quote-mode-switch" role="group" aria-label="每日一句生成方式">
            <button type="button" className={snapshot.settings.dailyQuoteRefresh === 'daily' ? 'active' : ''} aria-pressed={snapshot.settings.dailyQuoteRefresh === 'daily'} onClick={() => void updateSettings({ dailyQuoteRefresh: 'daily' })}>每日启动生成</button>
            <button type="button" className={snapshot.settings.dailyQuoteRefresh === 'window' ? 'active' : ''} aria-pressed={snapshot.settings.dailyQuoteRefresh === 'window'} onClick={() => void updateSettings({ dailyQuoteRefresh: 'window' })}>窗口启动生成</button>
          </div>
          <button type="button" className="secondary-button quote-refresh-button" disabled={generating || snapshot.dailyQuote.source === 'custom'} title={snapshot.dailyQuote.source === 'custom' ? '自定义座右铭固定显示，无需生成' : '立即检查模型并生成新短句'} onClick={() => void refresh()}>
            <RotateCcw size={14} className={generating ? 'spin' : ''} />{generating ? '生成中…' : '立即生成'}
          </button>
        </div>
      </div>
      <div className="setting-block">
        <div className="setting-description"><h3>我的座右铭</h3><p>填写后固定显示；留空时按所选方式由模型生成。每日一句与下方 LLM 智能分析共用 API 地址、API Key 和默认模型；未配置、网络异常或额度不足时使用内置短句，生成请求不包含活动日志。</p></div>
        <div className="motto-editor">
          <input
            value={draft}
            maxLength={MAX_MOTTO_LENGTH}
            placeholder="写一句留给自己的话；留空则自动生成"
            aria-label="自定义座右铭"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') void save(); }}
          />
          <div className="motto-editor-footer"><span>{draft.length} / {MAX_MOTTO_LENGTH} · {sourceText}</span><button className="secondary-button" disabled={!dirty || saving} onClick={() => void save()}>{saving ? '保存中…' : '保存短句'}</button></div>
        </div>
      </div>
    </section>
  );
}

const SettingsPage = memo(function SettingsPage({ snapshot, updateSettings, onOpenData, onToast }: { snapshot: AppSnapshot; updateSettings: (patch: Partial<Settings>) => Promise<void>; onOpenData: () => void; onToast: (message: string) => void }) {
  const { settings } = snapshot;
  return (
    <div className="page settings-page">
      <header className="page-header"><div><span className="eyebrow">PREFERENCES</span><h1>按你的方式工作。</h1><p>调整节奏、模型连接、通知和数据存储方式。</p></div></header>
      <MottoSettings snapshot={snapshot} updateSettings={updateSettings} onToast={onToast} />
      <LlmSettings settings={settings} updateSettings={updateSettings} onToast={onToast} />
      <section className="settings-group">
        <div className="settings-group-heading"><TimerReset size={19} /><div><h2>番茄钟节奏</h2><p>每个阶段都可以按需要调整</p></div></div>
        <NumberSetting label="专注时长" description="一个番茄钟的专注时间。" value={settings.focusMinutes} min={1} max={120} unit="分钟" onChange={(focusMinutes) => updateSettings({ focusMinutes })} />
        <NumberSetting label="短休息" description="每轮专注后的短暂休息。" value={settings.shortBreakMinutes} min={1} max={60} unit="分钟" onChange={(shortBreakMinutes) => updateSettings({ shortBreakMinutes })} />
        <NumberSetting label="长休息" description="完成一组番茄钟后的恢复时间。" value={settings.longBreakMinutes} min={1} max={120} unit="分钟" onChange={(longBreakMinutes) => updateSettings({ longBreakMinutes })} />
        <NumberSetting label="长休息间隔" description="完成多少个番茄钟后进入长休息。" value={settings.cyclesBeforeLongBreak} min={2} max={12} unit="个" onChange={(cyclesBeforeLongBreak) => updateSettings({ cyclesBeforeLongBreak })} />
      </section>
      <section className="settings-group">
        <div className="settings-group-heading"><Moon size={19} /><div><h2>活动与空闲</h2><p>区分真正离开与安静观看、开会</p></div></div>
        <NumberSetting label="空闲判定阈值" description="连续超过设定时间没有键鼠操作，才考虑进入空闲。" value={settings.idleThresholdMinutes} min={1} max={120} unit="分钟" onChange={(idleThresholdMinutes) => updateSettings({ idleThresholdMinutes })} />
        <div className="setting-row"><div><h3>影音、会议与 Agent 防误判</h3><p>播放音频、参加会议，或 Kimi 等 Agent 保持同一专注窗口时，继续记录当前活动。只读取播放状态，不录制声音。</p></div><Toggle checked={settings.smartIdleDetection} onChange={(smartIdleDetection) => updateSettings({ smartIdleDetection })} label="影音、会议与 Agent 防误判" /></div>
      </section>
      <section className="settings-group">
        <div className="settings-group-heading"><Settings2 size={19} /><div><h2>系统与通知</h2><p>简单、安静，不打扰</p></div></div>
        <div className="setting-row"><div><h3>开机启动迹刻</h3><p>登录系统后自动开始本地活动记录。</p></div><Toggle checked={settings.launchOnStartup} onChange={(launchOnStartup) => updateSettings({ launchOnStartup })} label="开机启动" /></div>
        <div className="setting-row"><div><h3>系统通知</h3><p>自动开始、阶段结束和休息结束时发送通知。</p></div><Toggle checked={settings.showNotifications} onChange={(showNotifications) => updateSettings({ showNotifications })} label="系统通知" /></div>
        <div className="setting-row"><div><h3>桌面番茄钟浮窗</h3><p>计时期间显示透明悬浮窗；收起不会停止计时。</p></div><Toggle checked={settings.showFloatingTimer} onChange={(showFloatingTimer) => updateSettings({ showFloatingTimer })} label="桌面番茄钟浮窗" /></div>
        <div className="setting-row"><div><h3>自动专注后的休息倒计时</h3><p>自动专注结束后，可从系统通知或托盘打开休息页面。</p></div><Toggle checked={settings.forceBreak} onChange={(forceBreak) => updateSettings({ forceBreak })} label="休息倒计时页面" /></div>
      </section>
      <section className="settings-group data-settings">
        <div className="settings-group-heading"><ShieldCheck size={19} /><div><h2>本地数据</h2><p>没有账号、没有同步、没有云端数据库</p></div></div>
        <div className="data-location"><div><h3>数据存储位置</h3><code>{snapshot.dataPath}</code></div><button className="secondary-button" onClick={snapshot.isDesktop ? onOpenData : () => onToast('桌面版可打开本地数据文件夹')}><FolderOpen size={15} /> 打开文件夹</button></div>
      </section>
    </div>
  );
}, (previous, next) => previous.snapshot.settings === next.snapshot.settings
  && previous.snapshot.dailyQuote === next.snapshot.dailyQuote
  && previous.snapshot.dataPath === next.snapshot.dataPath
  && previous.snapshot.isDesktop === next.snapshot.isDesktop);

const navItems: Array<{ id: Page; label: string; icon: React.ReactNode }> = [
  { id: 'today', label: '今日概览', icon: <SquareActivity size={18} /> },
  { id: 'week', label: '每周汇总', icon: <ChartNoAxesColumnIncreasing size={18} /> },
  { id: 'analysis', label: '智能分析', icon: <Sparkles size={18} /> },
  { id: 'logs', label: '每日日志', icon: <CalendarDays size={18} /> },
  { id: 'rules', label: '专注规则', icon: <SlidersHorizontal size={18} /> },
  { id: 'settings', label: '偏好设置', icon: <Settings2 size={18} /> },
];

export default function App() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [page, setPage] = useState<Page>('today');
  const [toast, setToast] = useState<Toast>(null);
  const [showBackTop, setShowBackTop] = useState(false);
  const workspaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void api.getSnapshot().then(setSnapshot);
    const unsubscribe = api.onSnapshot(setSnapshot);
    const unsubscribeActivity = window.daytrace?.onActivitySnapshot((update) => {
      setSnapshot((current) => current && mergeActivitySnapshot(current, update));
    });
    const unsubscribeTimer = window.daytrace?.onTimerSnapshot(({ timer }) => {
      setSnapshot((current) => current && { ...current, timer });
    });
    return () => { unsubscribe(); unsubscribeActivity?.(); unsubscribeTimer?.(); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    workspaceRef.current?.scrollTo({ top: 0 });
    setShowBackTop(false);
  }, [page]);

  if (!snapshot) return <div className="app-loading"><Leaf size={28} /><span>迹刻</span><small>正在整理今天…</small></div>;

  const showToast = (message: string) => setToast({ id: Date.now(), message });
  const updateSettings = (patch: Partial<Settings>) => api.updateSettings(patch).then(setSnapshot);
  const timerAction = (action: 'start' | 'pause' | 'resume' | 'reset' | 'skip') => {
    void api.timerAction(action).catch(() => showToast('暂时无法更新番茄钟'));
    if (action === 'start' || action === 'resume') showToast('番茄钟已开始，保持自己的节奏');
    if (action === 'reset') showToast('已重置当前番茄钟');
  };
  const setTracking = (enabled: boolean) => {
    api.setTracking(enabled).then(setSnapshot);
    showToast(enabled ? '已继续记录本机活动' : '已暂停记录，不会再读取前台应用');
  };
  const openData = () => api.openDataFolder().catch(() => showToast('暂时无法打开文件夹'));
  const requestPermission = () => {
    void api.requestActivityPermission().then((next) => {
      setSnapshot(next);
      showToast(next.activityPermission.granted ? '辅助功能权限已开启' : '请在系统设置中允许迹刻使用辅助功能，然后重新检查');
    }).catch(() => showToast('暂时无法检查辅助功能权限'));
  };
  const openPermission = () => {
    void api.openActivityPermissionSettings().catch(() => showToast('暂时无法打开系统设置'));
  };
  const generateAnalysis = async (kind: AnalysisKind): Promise<AnalysisReport> => {
    try {
      const report = await api.generateAnalysis(kind);
      showToast(report.source === 'llm' ? `已由 ${report.model} 生成活动分析报告` : '已生成本地活动分析报告');
      return report;
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error));
      throw error;
    }
  };

  return (
    <div className="app-shell">
      <TitleBar pageLabel={navItems.find((item) => item.id === page)?.label || '迹刻'} isDesktop={snapshot.isDesktop} dailyQuote={snapshot.dailyQuote} />
      <aside className="sidebar">
        <button className="brand" onClick={() => setPage('today')} aria-label="迹刻首页">
          <DaytraceLogo />
          <div><strong>迹刻</strong><span>DAYTRACE</span></div>
        </button>
        <div className="sidebar-caption">YOUR TIME, YOUR ART.</div>
        <nav>{navItems.map((item, index) => <button key={item.id} className={page === item.id ? 'active' : ''} onClick={() => setPage(item.id)}><small>{String(index + 1).padStart(2, '0')}</small>{item.icon}<span>{item.label}</span>{page === item.id && <i />}</button>)}</nav>
        <div className="sidebar-bottom">
          {!snapshot.isDesktop && <span className="preview-badge">界面预览 · 演示数据</span>}
          <div className="privacy-note"><ShieldCheck size={16} /><div><strong>本地优先</strong><span>真实活动日志不会离开此设备</span></div></div>
          <div className="tracking-control"><div><span className={`status-dot ${snapshot.settings.trackingEnabled ? '' : 'off'}`} /><strong>{snapshot.settings.trackingEnabled ? '正在记录' : '记录已暂停'}</strong></div><Toggle checked={snapshot.settings.trackingEnabled} onChange={setTracking} label="活动记录开关" /></div>
          <div className="sidebar-foot">DAYTRACE FOR DESKTOP <span>v{__APP_VERSION__}</span></div>
        </div>
      </aside>
      <div className="workspace" ref={workspaceRef} onScroll={(event) => setShowBackTop(event.currentTarget.scrollTop > 320)}>
        {page === 'today' && <Dashboard snapshot={snapshot} onAction={timerAction} onOpenData={openData} onToast={showToast} updateSettings={updateSettings} onRequestPermission={requestPermission} onOpenPermission={openPermission} scrollRootRef={workspaceRef} />}
        {page === 'week' && <WeekPage snapshot={snapshot} />}
        {page === 'analysis' && <AnalysisPage snapshot={snapshot} onGenerate={generateAnalysis} updateSettings={updateSettings} onConfigure={() => setPage('settings')} />}
        {page === 'logs' && <LogsPage snapshot={snapshot} onOpenData={openData} onToast={showToast} />}
        {page === 'rules' && <RulesPage snapshot={snapshot} updateSettings={updateSettings} />}
        {page === 'settings' && <SettingsPage snapshot={snapshot} updateSettings={updateSettings} onOpenData={openData} onToast={showToast} />}
      </div>
      {showBackTop && <button className="back-to-top" aria-label="回到顶部" title="回到顶部" onClick={() => workspaceRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}><ArrowUp size={16} /><span>回到顶部</span></button>}
      {toast && <div className="toast" key={toast.id}><Check size={16} />{toast.message}</div>}
    </div>
  );
}
