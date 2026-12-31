import type { AnalysisKind, AnalysisReport, DayLog } from './types';

export interface AnalysisData {
  kind: AnalysisKind;
  dataMode: 'virtual' | 'local';
  periodStart: string;
  periodEnd: string;
  title: string;
  activeSeconds: number;
  focusSeconds: number;
  previousFocusSeconds: number | null;
  pomodoros: number;
  apps: Array<{ name: string; seconds: number; category: string }>;
  highlights?: string[];
  dailyFocus?: number[];
  dailyActive?: number[];
  daily?: Array<{ date: string; activeSeconds: number; focusSeconds: number; pomodoros: number }>;
  bestDate?: string | null;
  coverage?: { recordedDays: number; expectedDays: number };
  previousCoverage?: { recordedDays: number; expectedDays: number };
}

export interface AnalysisDateRanges {
  periodStart: string;
  periodEnd: string;
  currentDates: string[];
  previousDates: string[];
}

export declare function getDueReportKind(now?: Date): AnalysisKind | null;
export declare function getReportScheduleKey(kind: AnalysisKind, now?: Date): string;
export declare function getAnalysisDateRanges(kind: AnalysisKind, now?: Date): AnalysisDateRanges;
export declare function createVirtualAnalysisData(kind: AnalysisKind, now?: Date): AnalysisData;
export declare function createAnalysisDataFromLogs(kind: AnalysisKind, currentDays: DayLog[], previousDays: DayLog[], now?: Date): AnalysisData;
export declare function createLocalAnalysisReport(data: AnalysisData, options?: { scheduled?: boolean; note?: string }): AnalysisReport;
