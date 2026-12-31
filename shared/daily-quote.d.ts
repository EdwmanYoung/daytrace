import type { DailyQuote, DailyQuoteRefreshMode, DailyQuoteTrigger } from './types';
export declare const MAX_MOTTO_LENGTH: number;
export declare function normalizeMottoText(value: unknown): string;
export declare function cleanGeneratedQuote(value: unknown): string;
export declare function createLocalDailyQuote(date: string, generatedAt?: string): DailyQuote;
export declare function shouldGenerateDailyQuote(options: { date: string; cached?: Partial<DailyQuote> | null; mode?: DailyQuoteRefreshMode; trigger?: DailyQuoteTrigger; force?: boolean }): boolean;
export declare function resolveDailyQuote(options: { date: string; mottoText?: unknown; cached?: Partial<DailyQuote> | null; generatedAt?: string }): DailyQuote;
