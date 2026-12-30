import type { AnalysisKind, AnalysisReport } from './types';

export interface VirtualAnalysisData {
  kind: AnalysisKind;
  dataMode: 'virtual';
  periodStart: string;
  periodEnd: string;
  title: string;
  activeSeconds: number;
  focusSeconds: number;
  previousFocusSeconds: number;
  pomodoros: number;
  apps: Array<{ name: string; seconds: number; category: string }>;
  highlights: string[];
  dailyFocus?: number[];
  dailyActive?: number[];
  bestDate?: string;
}

export declare function getDueReportKind(now?: Date): AnalysisKind | null;
export declare function getReportScheduleKey(kind: AnalysisKind, now?: Date): string;
export declare function createVirtualAnalysisData(kind: AnalysisKind, now?: Date): VirtualAnalysisData;
export declare function createLocalAnalysisReport(data: VirtualAnalysisData, options?: { scheduled?: boolean; note?: string }): AnalysisReport;
