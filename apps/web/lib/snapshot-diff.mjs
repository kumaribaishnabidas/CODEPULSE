export function compareSnapshots(snapshots) {
  if (!Array.isArray(snapshots) || snapshots.length < 2) return null;
  const [latest, previous] = snapshots;
  const keys = [
    'commits_last_30_days',
    'open_pull_requests',
    'merged_pull_requests_last_30_days',
    'open_issues',
  ];
  return Object.fromEntries(keys.map(key => [
    key,
    Number(latest?.metrics?.[key] ?? 0) - Number(previous?.metrics?.[key] ?? 0),
  ]));
}

export function formatSnapshotDelta(value) {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return 'No change';
  return value > 0 ? '+' + value : String(value);
}
