import type { ActivityCategory, Settings, TimerState } from './types';
export declare function classifyActivity(processName: string, title: string, settings: Settings): { category: ActivityCategory; isFocus: boolean };
export declare function hasPassiveActivity(sample: { title?: string; audioPlaying?: boolean } | null): boolean;
export declare function shouldTreatAsIdle(systemIdleSeconds: number, sample: { processName?: string; title?: string; audioPlaying?: boolean } | null, settings: Settings, previousActivity?: { processName?: string; title?: string; isFocus?: boolean } | null): boolean;
export declare function hasReachedFocusThreshold(focusSince: string | null, now: Date, thresholdMinutes: number): boolean;
export declare class FocusAutoStartGate {
  focusSince: string | null;
  armed: boolean;
  reset(): void;
  update(isFocus: boolean, now: Date, thresholdMinutes: number, enabled?: boolean): boolean;
}
export declare function tickTimer(timer: TimerState): { timer: TimerState; completedPhase: TimerState['phase'] | null };
export declare function formatDuration(totalSeconds: number, showSeconds?: boolean): string;
export declare function localDateKey(date?: Date): string;
