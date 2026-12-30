import type { Settings, TimerState } from './types';
export declare function shouldShowFloatingTimer(settings: Settings, timer: TimerState, dismissed?: boolean): boolean;
export declare function shouldShowForcedBreak(settings: Settings, timer: TimerState): boolean;
