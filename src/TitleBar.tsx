import { useState } from 'react';
import { Maximize2, Minimize2, Minus, Quote, X } from 'lucide-react';
import { api } from './lib/api';
import DaytraceLogo from './DaytraceLogo';
import type { DailyQuote } from '../shared/types';

export default function TitleBar({ pageLabel, isDesktop, dailyQuote }: { pageLabel: string; isDesktop: boolean; dailyQuote: DailyQuote }) {
  const [maximized, setMaximized] = useState(false);
  const quoteSource = dailyQuote.source === 'custom' ? '自定义座右铭' : dailyQuote.source === 'llm' ? `每日一句 · ${dailyQuote.model}` : '每日一句 · 本地短句';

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
        <DaytraceLogo />
        <strong>迹刻</strong><span>DAYTRACE</span>
      </div>
      <div className="titlebar-context">
        <span className="titlebar-live"><i />LOCAL</span>
        <span className="titlebar-divider">/</span>
        <span>{pageLabel}</span>
        <small className="titlebar-quote" title={`${dailyQuote.text}\n${quoteSource}`}><Quote size={11} /><span>{dailyQuote.text}</span></small>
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
