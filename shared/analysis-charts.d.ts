import type { AnalysisData } from './types';

export interface AnalysisChartModel {
  activeSeconds: number;
  focusSeconds: number;
  focusRate: number;
  pomodoros: number;
  focusChange: number | null;
  apps: Array<{ name: string; category: string; seconds: number; percentage: number }>;
  days: Array<{ date: string; activeSeconds: number; focusSeconds: number }>;
  maxDailySeconds: number;
}

export declare function createAnalysisChartModel(data: AnalysisData | null | undefined): AnalysisChartModel | null;
