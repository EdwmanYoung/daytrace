import type { DayLog } from './types';
export interface WeeklyDay { date: string; totalActiveSeconds: number; totalFocusSeconds: number; pomodorosCompleted: number }
export interface WeeklyApp { name: string; seconds: number }
export interface WeeklySummary {
  startDate: string;
  endDate: string;
  totalActiveSeconds: number;
  totalFocusSeconds: number;
  pomodorosCompleted: number;
  focusRate: number;
  bestDate: string | null;
  days: WeeklyDay[];
  apps: WeeklyApp[];
}
export declare function createWeeklySummary(days: DayLog[], referenceDate?: Date): WeeklySummary;
