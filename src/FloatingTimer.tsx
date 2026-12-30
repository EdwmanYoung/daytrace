import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Minus, Pause, Play, SkipForward, X } from 'lucide-react';
import { api } from './lib/api';
import { formatDuration } from '../shared/focus.js';
import type { TimerSnapshot, TimerStatus } from '../shared/types';

function primaryAction(status: TimerStatus) {
  return status === 'paused' ? 'resume' as const : status === 'idle' ? 'start' as const : 'pause' as const;
}

export default function FloatingTimer() {
  const [snapshot, setSnapshot] = useState<TimerSnapshot | null>(null);
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);

  const startDragging = () => {
    draggingRef.current = true;
    setDragging(true);
    void api.floatControl('drag-start');
  };

  useEffect(() => {
    void api.getTimerSnapshot().then(setSnapshot);
    return api.onTimerSnapshot(setSnapshot);
  }, []);

  useEffect(() => {
    const stopDragging = () => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      setDragging(false);
      void api.floatControl('drag-end');
    };
    window.addEventListener('mouseup', stopDragging);
    window.addEventListener('blur', stopDragging);
    return () => {
      window.removeEventListener('mouseup', stopDragging);
      window.removeEventListener('blur', stopDragging);
    };
  }, []);

  if (!snapshot) return null;

  const { timer, settings } = snapshot;
  const isBreak = timer.phase !== 'focus';
  const isPaused = timer.status === 'paused';
  const progress = timer.totalSeconds ? Math.max(0, Math.min(1, 1 - timer.remainingSeconds / timer.totalSeconds)) : 0;
  const action = primaryAction(timer.status);
  const statusLabel = isBreak ? '休息中' : isPaused ? '已暂停' : timer.status === 'idle' ? '准备专注' : '专注中';
  const openMenu = (event: ReactMouseEvent) => {
    event.preventDefault();
    void api.floatControl('menu');
  };
  const toggleCollapsed = () => void api.floatControl('toggle-collapse');
  const PrimaryIcon = timer.status === 'running' ? Pause : Play;

  if (settings.floatCollapsed) {
    return (
      <main
        className={`float-shell is-collapsed ${isBreak ? 'is-break' : ''} ${dragging ? 'is-dragging' : ''}`}
        aria-label="迷你番茄钟浮窗，双击展开"
        title="双击展开 · 右键设置"
        onDoubleClick={toggleCollapsed}
        onContextMenu={openMenu}
        onMouseDown={(event) => { if (event.button === 0 && !(event.target as HTMLElement).closest('button')) startDragging(); }}
      >
        <strong className="float-mini-time">{formatDuration(timer.remainingSeconds, true)}</strong>
        <button className="float-primary float-mini-action" aria-label={timer.status === 'running' ? '暂停计时' : '继续计时'} onClick={() => void api.timerAction(action)}>
          <PrimaryIcon size={14} fill="currentColor" />
        </button>
        <div className="float-progress"><i style={{ width: `${progress * 100}%` }} /></div>
      </main>
    );
  }

  return (
    <main
      className={`float-shell ${isBreak ? 'is-break' : ''} ${isPaused ? 'is-paused' : ''} ${dragging ? 'is-dragging' : ''}`}
      aria-label="桌面番茄钟浮窗"
      onContextMenu={openMenu}
    >
      <header
        className="float-title"
        title="拖动移动 · 双击折叠 · 右键设置"
        onDoubleClick={toggleCollapsed}
        onMouseDown={(event) => { if (event.button === 0 && !(event.target as HTMLElement).closest('button')) startDragging(); }}
      >
        <span className="float-status"><i />{statusLabel}</span>
        <div className="float-window-actions">
          <button aria-label="折叠为迷你条" title="折叠为迷你条" onClick={() => void api.floatControl('collapse')}><Minus size={14} /></button>
          <button aria-label="收起浮窗，计时不停止" title="收起浮窗，计时不停止" onClick={() => void api.hideFloat()}><X size={14} /></button>
        </div>
      </header>
      <section className="float-body">
        <strong className="float-time">{formatDuration(timer.remainingSeconds, true)}</strong>
        <div className="float-actions">
          <button className="float-skip" aria-label="跳过本阶段" title="跳过本阶段" onClick={() => void api.timerAction('skip')}><SkipForward size={15} fill="currentColor" /></button>
          <button className="float-primary" aria-label={timer.status === 'running' ? '暂停计时' : '继续计时'} title={timer.status === 'running' ? '暂停' : '继续'} onClick={() => void api.timerAction(action)}><PrimaryIcon size={16} fill="currentColor" /></button>
        </div>
      </section>
      <div className="float-progress" aria-label={`本阶段已完成 ${Math.round(progress * 100)}%`}><i style={{ width: `${progress * 100}%` }} /></div>
    </main>
  );
}
