import type { AnalysisData, AnalysisKind, AnalysisReport, DayLog } from './types';
export type { AnalysisData } from './types';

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
