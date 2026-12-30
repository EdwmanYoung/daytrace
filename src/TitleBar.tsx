import { useState } from 'react';
import { Maximize2, Minimize2, Minus, X } from 'lucide-react';
import { api } from './lib/api';

export default function TitleBar({ pageLabel, isDesktop }: { pageLabel: string; isDesktop: boolean }) {
  const [maximized, setMaximized] = useState(false);

  const control = async (action: 'minimize' | 'maximize' | 'close') => {
    if (!isDesktop) return;
    if (action === 'maximize') {
      const result = await api.windowControl(action);
      setMaximized(Boolean(result));
    } else {
      await api.windowControl(action);
    }
  };

  return (
    <header className="window-titlebar" onDoubleClick={(event) => {
      if (!(event.target as HTMLElement).closest('button')) void control('maximize');
    }}>
      <div className="titlebar-product">
        <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 23V9M6 16h10M16 6v20M21 10h6M24 6v20M18 23h11" /></svg>
        <strong>迹刻</strong><span>DAYTRACE</span>
      </div>
      <div className="titlebar-context">
        <span className="titlebar-live"><i />LOCAL</span>
        <span className="titlebar-divider">/</span>
        <span>{pageLabel}</span>
        <small>本地时间，清晰可循</small>
      </div>
      {isDesktop ? (
        <div className="window-controls">
          <button aria-label="最小化窗口" title="最小化" onClick={() => void control('minimize')}><Minus size={15} /></button>
          <button aria-label={maximized ? '还原窗口' : '最大化窗口'} title={maximized ? '还原' : '最大化'} onClick={() => void control('maximize')}>
            {maximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          <button className="window-close" aria-label="关闭窗口到托盘" title="关闭到系统托盘" onClick={() => void control('close')}><X size={15} /></button>
        </div>
      ) : <span className="titlebar-preview">DESKTOP PREVIEW</span>}
    </header>
  );
}
