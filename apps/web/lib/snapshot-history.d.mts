export type SnapshotHistoryOptions = { rangeDays?: number | null; sort?: 'newest' | 'oldest'; now?: number; };
export function filterSnapshotHistory<T extends { captured_at: string }>(snapshots: T[], options?: SnapshotHistoryOptions): T[];
