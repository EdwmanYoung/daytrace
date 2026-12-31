import type { DailyQuote } from './types';
export declare const MAX_MOTTO_LENGTH: number;
export declare function normalizeMottoText(value: unknown): string;
export declare function cleanGeneratedQuote(value: unknown): string;
export declare function createLocalDailyQuote(date: string, generatedAt?: string): DailyQuote;
export declare function resolveDailyQuote(options: { date: string; mottoText?: unknown; cached?: Partial<DailyQuote> | null; generatedAt?: string }): DailyQuote;
