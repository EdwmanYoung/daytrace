import { memo, useEffect, useState } from 'react';
import { Activity, BarChart3, CalendarDays, ChevronRight, Clock3, FileText, RefreshCw, Settings2, ShieldCheck, Sparkles, TimerReset, TrendingDown, TrendingUp } from 'lucide-react';
import { createAnalysisChartModel } from '../shared/analysis-charts.js';
import { formatDuration } from '../shared/focus.js';
import type { AnalysisKind, AnalysisReport, AppSnapshot, Settings } from '../shared/types';

function inlineMarkup(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => part.startsWith('**') && part.endsWith('**')
    ? <strong key={index}>{part.slice(2, -2)}</strong>
    : part);
}

function ReportBody({ report }: { report: AnalysisReport }) {
  const content = report.content
    .replaceAll('虚拟记录显示', '活动记录显示')
    .replaceAll('基于七天虚拟活动日志', '汇总七天活动日志')
    .replaceAll('内置虚拟数据', '活动汇总数据')
    .replaceAll('虚拟数据', '活动汇总数据');
  return (
    <div className="report-body">
      {content.split('\n').map((line, index) => {
        const value = line.trim();
        if (!value) return null;
        if (value.startsWith('## ')) return <h2 key={index}>{inlineMarkup(value.slice(3))}</h2>;
        if (value.startsWith('- ')) return <div className="report-list-line" key={index}><span /> <p>{inlineMarkup(value.slice(2))}</p></div>;
        if (/^\d+\.\s/.test(value)) return <div className="report-number-line" key={index}><span>{value.match(/^\d+/)?.[0]}</span><p>{inlineMarkup(value.replace(/^\d+\.\s/, ''))}</p></div>;
        return <p key={index}>{inlineMarkup(value)}</p>;
      })}
    </div>
  );
}

function formatMetricDuration(seconds: number) {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours}时${String(minutes).padStart(2, '0')}分` : `${minutes}分`;
}

function ReportVisuals({ report }: { report: AnalysisReport }) {
  const model = createAnalysisChartModel(report.data);
  if (!model) return null;
  const change = model.focusChange;
  return (
    <section className="report-visuals" aria-label="活动数据图表">
      <div className="report-metrics">
        <article><span><Activity size={14} />活跃时间</span><strong>{formatMetricDuration(model.activeSeconds)}</strong><small>已记录的设备活动</small></article>
        <article className="accent"><span><TimerReset size={14} />专注时间</span><strong>{formatMetricDuration(model.focusSeconds)}</strong><small>{change == null ? '暂无上期对比' : <><i className={change >= 0 ? 'positive' : 'negative'}>{change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{change >= 0 ? '+' : ''}{change}%</i> 较上一周期</>}</small></article>
        <article><span><BarChart3 size={14} />专注占比</span><strong>{model.focusRate}<em>%</em></strong><div className="metric-progress" aria-hidden="true"><i style={{ width: `${Math.min(100, model.focusRate)}%` }} /></div></article>
        <article><span><Clock3 size={14} />完成番茄</span><strong>{model.pomodoros}<em>个</em></strong><small>完整结束的专注阶段</small></article>
      </div>

      <div className={`report-chart-grid ${model.days.length > 1 ? 'has-week' : ''}`}>
        {model.days.length > 1 && (
          <section className="report-chart-card report-week-card">
            <div className="report-chart-heading"><div><span>DAILY RHYTHM</span><h3>七日活动节奏</h3></div><div className="report-chart-legend"><span><i className="active" />活跃</span><span><i />专注</span></div></div>
            <div className="report-week-chart">
              {model.days.map((day) => (
                <div className="report-day" key={day.date} title={`${day.date} · 活跃 ${formatDuration(day.activeSeconds)} · 专注 ${formatDuration(day.focusSeconds)}`}>
                  <div className="report-day-bars">
                    <i className="report-day-active" style={{ height: `${day.activeSeconds / model.maxDailySeconds * 100}%` }} />
                    <i className="report-day-focus" style={{ height: `${day.focusSeconds / model.maxDailySeconds * 100}%` }} />
                  </div>
                  <strong>{day.date.slice(5).replace('-', '/')}</strong>
                  <span>{new Date(`${day.date}T12:00:00`).toLocaleDateString('zh-CN', { weekday: 'short' })}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="report-chart-card report-apps-card">
          <div className="report-chart-heading"><div><span>APP DISTRIBUTION</span><h3>主要应用投入</h3></div><small>前 {model.apps.length} 项</small></div>
          <div className="report-app-bars">
            {model.apps.map((app) => (
              <div className="report-app-row" key={app.name}>
                <div><strong title={app.name}>{app.name}</strong><span>{app.category}</span><small>{formatDuration(app.seconds)}</small></div>
                <div className="report-app-track"><i style={{ width: `${app.percentage}%` }} /></div>
              </div>
            ))}
            {!model.apps.length && <div className="report-chart-empty">这个周期还没有可绘制的应用记录。</div>}
          </div>
        </section>
      </div>
    </section>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return <button className={`toggle ${checked ? 'is-on' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><span /></button>;
}

function AnalysisPage({ snapshot, onGenerate, updateSettings, onConfigure }: {
  snapshot: AppSnapshot;
  onGenerate: (kind: AnalysisKind) => Promise<AnalysisReport>;
  updateSettings: (patch: Partial<Settings>) => void;
  onConfigure: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(snapshot.reports[0]?.id || null);
  const [generating, setGenerating] = useState<AnalysisKind | null>(null);
  const reports = snapshot.reports;
  const selected = reports.find((report) => report.id === selectedId) || reports[0] || null;
  const roleNote = selected?.note && ['本次角色语言风格：', '本次分析透镜：'].some((prefix) => selected.note.startsWith(prefix)) ? selected.note : null;

  useEffect(() => {
    if (!reports.some((report) => report.id === selectedId)) setSelectedId(reports[0]?.id || null);
  }, [reports, selectedId]);

  const generate = async (kind: AnalysisKind) => {
    setGenerating(kind);
    try {
      const report = await onGenerate(kind);
      setSelectedId(report.id);
    } catch {
      // 错误信息由应用级提示统一展示，保留当前报告选择。
    } finally {
      setGenerating(null);
    }
  };

  return (
    <div className="page analysis-page">
      <header className="page-header">
        <div><span className="eyebrow">LOCAL INTELLIGENCE · SMART REVIEW</span><h1>让时间，读起来更清晰。</h1><p>工作日 09:00 回望昨日，周六 09:00 读懂这一周。</p></div>
        <div className="analysis-header-actions">
          <button className="secondary-button" disabled={Boolean(generating)} onClick={() => void generate('weekly')}><CalendarDays size={15} />生成每周分析</button>
          <button className="primary-button" disabled={Boolean(generating)} onClick={() => void generate('daily')}>
            <RefreshCw size={15} className={generating ? 'spin' : ''} />{generating ? '正在生成…' : '生成昨日分析'}
          </button>
        </div>
      </header>

      <div className="analysis-schedule-grid">
        <section className="schedule-card">
          <div className="schedule-icon"><Clock3 size={18} /></div>
          <div><span>DAILY REVIEW</span><strong>每个工作日 · 09:00</strong><p>自动生成昨日活动分析报道</p></div>
          <Toggle checked={snapshot.settings.dailyAnalysisEnabled} onChange={(dailyAnalysisEnabled) => updateSettings({ dailyAnalysisEnabled })} label="工作日自动分析" />
        </section>
        <section className="schedule-card">
          <div className="schedule-icon"><CalendarDays size={18} /></div>
          <div><span>WEEKLY REVIEW</span><strong>每周六 · 09:00</strong><p>自动汇总最近七天活动日志</p></div>
          <Toggle checked={snapshot.settings.weeklyAnalysisEnabled} onChange={(weeklyAnalysisEnabled) => updateSettings({ weeklyAnalysisEnabled })} label="周六自动分析" />
        </section>
        <button className="model-status-card" onClick={onConfigure}>
          <div className="schedule-icon"><Sparkles size={18} /></div>
          <div><span>DEFAULT MODEL</span><strong>{snapshot.settings.llmModel || '本地模板分析'}</strong><p>{snapshot.settings.llmModel ? 'OpenAI 兼容接口已选择模型' : '未配置模型时也可在本地生成'}</p></div>
          <Settings2 size={16} />
        </button>
      </div>

      <div className="analysis-layout">
        <aside className="report-list">
          <div className="report-list-heading"><span className="eyebrow">REPORT ARCHIVE</span><strong>{reports.length} 份报告</strong></div>
          {reports.map((report) => (
            <button key={report.id} className={selected?.id === report.id ? 'active' : ''} onClick={() => setSelectedId(report.id)}>
              <span>{report.kind === 'daily' ? '昨日分析' : '每周分析'}<i>{report.scheduled ? '定时' : '手动'}</i></span>
              <strong>{report.periodEnd}</strong>
              <small>{report.source === 'llm' ? report.model : '本地模板'}<ChevronRight size={13} /></small>
            </button>
          ))}
          {!reports.length && <div className="report-list-empty"><FileText size={24} /><span>等待第一份分析</span></div>}
        </aside>

        <main className="report-detail">
          {selected ? (
            <>
              <div className="report-detail-head">
                <div><span className="eyebrow">{selected.kind === 'daily' ? 'DAILY ACTIVITY REPORT' : 'WEEKLY ACTIVITY REPORT'}</span><h2>{selected.title}</h2><p>{selected.periodStart} — {selected.periodEnd}</p></div>
                {roleNote && <span className="analysis-lens-badge">{roleNote.split(' · ')[0].replace('本次角色语言风格：', '')}</span>}
              </div>
              <div className="report-meta"><span className={selected.source}>{selected.source === 'llm' ? 'LLM 生成' : '本地模板'}</span><span>{selected.model}</span><span>{new Date(selected.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })}</span></div>
              <ReportVisuals report={selected} />
              <ReportBody report={selected} />
              <footer className="report-note"><ShieldCheck size={14} />{roleNote || (selected.source === 'llm' ? '由所选 OpenAI 兼容模型生成。' : '未配置或未能调用模型，由本地模板根据活动统计生成。')}</footer>
            </>
          ) : (
            <div className="empty-state report-empty"><Sparkles size={32} /><strong>从一份清晰的分析开始</strong><p>点击上方按钮即可生成，不需要等待定时任务。</p></div>
          )}
        </main>
      </div>
    </div>
  );
}

export default memo(AnalysisPage, (previous, next) => previous.snapshot.reports === next.snapshot.reports
  && previous.snapshot.settings === next.snapshot.settings);
