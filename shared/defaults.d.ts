import type { DayLog, Settings, TimerState } from './types';
export declare const DEFAULT_SETTINGS: Settings;
export declare function createEmptyDay(date: string): DayLog;
export declare function createInitialTimer(settings: Settings): TimerState;
