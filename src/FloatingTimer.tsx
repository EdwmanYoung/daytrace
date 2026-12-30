import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Minus, Pin, PinOff, X } from 'lucide-react';
import { api } from './lib/api';
import { formatDuration } from '../shared/focus.js';
import type { AppSnapshot, TimerStatus } from '../shared/types';

function PixelIcon({ name }: { name: 'pause' | 'play' | 'skip' }) {
  const paths = {
    pause: 'M4 3h3v10H4zM9 3h3v10H9z',
    play: 'M4 2l9 6-9 6z',
    skip: 'M3 3l7 5-7 5zM11 3h2v10h-2z',
  };
  return <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges" aria-hidden="true"><path d={paths[name]} fill="currentColor" /></svg>;
}

function primaryAction(status: TimerStatus) {
  return status === 'paused' ? 'resume' as const : status === 'idle' ? 'start' as const : 'pause' as const;
}

export default function FloatingTimer() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);

  const startDragging = () => {
    draggingRef.current = true;
    setDragging(true);
    void api.floatControl('drag-start');
  };

  useEffect(() => {
    void api.getSnapshot().then(setSnapshot);
    return api.onSnapshot(setSnapshot);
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
  const progress = timer.totalSeconds ? Math.max(0, Math.min(1, 1 - timer.remainingSeconds / timer.totalSeconds)) : 0;
  const action = primaryAction(timer.status);
  const statusLabel = isBreak ? 'REST_MODE' : timer.status === 'paused' ? 'PAUSED' : timer.status === 'idle' ? 'READY' : 'FOCUS_MODE';
  const openMenu = (event: ReactMouseEvent) => {
    event.preventDefault();
    void api.floatControl('menu');
  };
  const toggleCollapsed = () => void api.floatControl('toggle-collapse');

  if (settings.floatCollapsed) {
    return (
      <main
        className={`float-shell is-collapsed ${dragging ? 'is-dragging' : ''}`}
        aria-label="迷你番茄钟浮窗，双击展开"
        title="双击展开 · 右键设置"
        onDoubleClick={toggleCollapsed}
        onContextMenu={openMenu}
        onMouseDown={(event) => { if (event.button === 0 && !(event.target as HTMLElement).closest('button')) startDragging(); }}
      >
        <strong className="float-mini-time">{formatDuration(timer.remainingSeconds, true)}</strong>
        <button className="pixel-primary float-mini-action" aria-label={timer.status === 'running' ? '暂停计时' : '继续计时'} onClick={() => void api.timerAction(action).then(setSnapshot)}>
          <PixelIcon name={timer.status === 'running' ? 'pause' : 'play'} />
        </button>
        <i className="float-progress" style={{ transform: `scaleX(${progress})` }} />
      </main>
    );
  }

  return (
    <main
      className={`float-shell ${isBreak ? 'is-break' : ''} ${dragging ? 'is-dragging' : ''}`}
      aria-label="桌面番茄钟浮窗"
      onContextMenu={openMenu}
    >
      <header
        className="float-title"
        title="拖动移动 · 双击折叠 · 右键设置"
        onDoubleClick={toggleCollapsed}
        onMouseDown={(event) => { if (event.button === 0 && !(event.target as HTMLElement).closest('button')) startDragging(); }}
      >
        <span className="pixel-mark" />
        <strong>DAYTRACE.EXE</strong>
        <span className="float-mode">{timer.autoStarted ? 'AUTO' : 'MANUAL'}</span>
        <div className="float-window-actions">
          <button className="float-pin" aria-label={settings.floatAlwaysOnTop ? '取消始终置顶' : '始终置顶'} title={settings.floatAlwaysOnTop ? '取消始终置顶' : '始终置顶'} aria-pressed={settings.floatAlwaysOnTop} onClick={() => void api.floatControl('pin')}>
            {settings.floatAlwaysOnTop ? <Pin size={13} strokeWidth={1.7} /> : <PinOff size={13} strokeWidth={1.7} />}
          </button>
          <button className="float-hover-action" aria-label="折叠为迷你条" title="折叠为迷你条" onClick={() => void api.floatControl('collapse')}><Minus size={13} strokeWidth={1.7} /></button>
          <button className="float-hover-action" aria-label="收起浮窗，计时不停止" title="收起浮窗，计时不停止" onClick={() => void api.hideFloat()}><X size={13} strokeWidth={1.7} /></button>
        </div>
      </header>
      <section className="float-body">
        <div className="float-copy">
          <span>{statusLabel}</span>
          <strong>{formatDuration(timer.remainingSeconds, true)}</strong>
        </div>
        <div className="float-actions">
          <button className="pixel-primary" aria-label={timer.status === 'running' ? '暂停计时' : '继续计时'} title={timer.status === 'running' ? '暂停' : '继续'} onClick={() => void api.timerAction(action).then(setSnapshot)}><PixelIcon name={timer.status === 'running' ? 'pause' : 'play'} /></button>
          <button aria-label="跳过本阶段" title="跳过本阶段" onClick={() => void api.timerAction('skip').then(setSnapshot)}><PixelIcon name="skip" /></button>
        </div>
      </section>
      <i className="float-progress" aria-label={`本阶段已完成 ${Math.round(progress * 100)}%`} style={{ transform: `scaleX(${progress})` }} />
    </main>
  );
}
