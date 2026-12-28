import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSnapshots, formatSnapshotDelta } from './snapshot-diff.mjs';

test('compares newest snapshot with the immediately previous snapshot', () => {
  const snapshots = [
    { metrics: { commits_last_30_days: 14, open_pull_requests: 4, merged_pull_requests_last_30_days: 7, open_issues: 3 } },
    { metrics: { commits_last_30_days: 10, open_pull_requests: 2, merged_pull_requests_last_30_days: 7, open_issues: 5 } },
  ];
  assert.deepEqual(compareSnapshots(snapshots), {
    commits_last_30_days: 4,
    open_pull_requests: 2,
    merged_pull_requests_last_30_days: 0,
    open_issues: -2,
  });
});

test('returns null until two real snapshots exist', () => {
  assert.equal(compareSnapshots([]), null);
  assert.equal(compareSnapshots([{ metrics: {} }]), null);
});

test('handles missing metric values without mutating snapshots', () => {
  const snapshots = [{ metrics: { open_issues: 3 } }, { metrics: {} }];
  assert.deepEqual(compareSnapshots(snapshots), {
    commits_last_30_days: 0,
    open_pull_requests: 0,
    merged_pull_requests_last_30_days: 0,
    open_issues: 3,
  });
  assert.deepEqual(snapshots, [{ metrics: { open_issues: 3 } }, { metrics: {} }]);
});

test('formats positive, negative and unchanged deltas', () => {
  assert.equal(formatSnapshotDelta(3), '+3');
  assert.equal(formatSnapshotDelta(-2), '-2');
  assert.equal(formatSnapshotDelta(0), 'No change');
});
