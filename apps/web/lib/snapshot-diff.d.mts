type SnapshotMetrics = {
  commits_last_30_days?: number;
  open_pull_requests?: number;
  merged_pull_requests_last_30_days?: number;
  open_issues?: number;
};
export function compareSnapshots(snapshots: Array<{metrics: SnapshotMetrics}>): SnapshotMetrics | null;
export function formatSnapshotDelta(value: number): string;
