export function filterSnapshotHistory(snapshots, options = {}) {
  if (!Array.isArray(snapshots)) throw new TypeError('Snapshots must be an array');
  const { rangeDays = null, sort = 'newest', now = Date.now() } = options;
  if (rangeDays !== null && (!Number.isInteger(rangeDays) || rangeDays <= 0)) throw new RangeError('Range days must be a positive integer or null');
  if (!Number.isFinite(now)) throw new TypeError('Current time must be a finite timestamp');
  const cutoff = rangeDays === null ? null : now - rangeDays * 24 * 60 * 60 * 1000;
  return snapshots.map((snapshot, index) => ({ snapshot, index, timestamp: Date.parse(snapshot?.captured_at) }))
    .filter(item => Number.isFinite(item.timestamp) && item.timestamp <= now && (cutoff === null || item.timestamp >= cutoff))
    .sort((a, b) => (sort === 'oldest' ? a.timestamp - b.timestamp : b.timestamp - a.timestamp) || a.index - b.index)
    .map(item => item.snapshot);
}
