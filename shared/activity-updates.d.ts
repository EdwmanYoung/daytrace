import type { ActivitySnapshot, AppSnapshot } from './types';

export function mergeActivitySnapshot(snapshot: AppSnapshot, update: ActivitySnapshot): AppSnapshot;
