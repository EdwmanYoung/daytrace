import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Eye, MoveUpRight } from 'lucide-react';
import { api } from './lib/api';
import DaytraceLogo from './DaytraceLogo';
import { formatDuration } from '../shared/focus.js';
import type { TimerSnapshot } from '../shared/types';

const HOLD_SECONDS = 3;

export default function ForcedBreak() {
  const [snapshot, setSnapshot] = useState<TimerSnapshot | null>(null);
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef<number | null>(null);

  useEffect(() => {
    void api.getTimerSnapshot().then(setSnapshot);
    return api.onTimerSnapshot(setSnapshot);
  }, []);
  useEffect(() => () => { if (holdTimer.current) window.clearTimeout(holdTimer.current); }, []);

  const cancelHold = () => {
    setHolding(false);
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  const startHold = () => {
    if (holdTimer.current) return;
    setHolding(true);
    holdTimer.current = window.setTimeout(() => {
      cancelHold();
      void api.timerAction('skip');
    }, HOLD_SECONDS * 1000);
  };

  if (!snapshot) return null;
  const { timer } = snapshot;
  const progress = timer.totalSeconds ? timer.remainingSeconds / timer.totalSeconds : 0;

  return (
    <main className="break-screen">
      <header className="break-header"><div className="break-brand"><DaytraceLogo /><strong>迹刻</strong><span>DAYTRACE</span></div><span>REST IS PART OF THE WORK.</span></header>
      <div className="break-geometry" aria-hidden="true"><i /><i /><i /></div>
      <section className="break-content">
        <div className="break-index">INTERMISSION / {timer.phase === 'longBreak' ? 'LONG REST' : 'SHORT REST'}</div>
        <h1>把目光，<br />交给远方。</h1>
        <p>这段专注已完成。离开屏幕，让眼睛和身体一起恢复。</p>
        <div className="break-countdown"><span>剩余休息时间</span><strong>{formatDuration(timer.remainingSeconds, true)}</strong><div><i style={{ width: `${progress * 100}%` }} /></div></div>
        <div className="break-suggestions"><span><Eye size={19} /> 看向 6 米以外</span><span><MoveUpRight size={19} /> 起身舒展肩颈</span><span><ArrowUpRight size={19} /> 慢慢喝一口水</span></div>
      </section>
      <footer className="break-footer">
        <span>休息结束后会自动返回</span>
        <button className={holding ? 'is-holding' : ''} onPointerDown={startHold} onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerLeave={cancelHold} onKeyDown={(event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) startHold(); }} onKeyUp={cancelHold}>
          <i /><span>{holding ? '继续按住…' : '我有急事 · 长按 3 秒跳过'}</span>
        </button>
      </footer>
    </main>
  );
}
