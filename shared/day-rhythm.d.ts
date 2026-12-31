import type { DayLog } from './types';

export interface DailyRhythmHour {
  hour: number;
  activeSeconds: number;
  focusSeconds: number;
}

export declare function createDayRhythm(day: DayLog): DailyRhythmHour[];
