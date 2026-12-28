import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSnapshotHistory } from './snapshot-history.mjs';
const now = Date.parse('2026-12-28T12:00:00.000Z');
const snapshots = [
  { id: 'older', captured_at: '2026-11-01T12:00:00.000Z' },
  { id: 'recent', captured_at: '2026-12-25T12:00:00.000Z' },
  { id: 'newest', captured_at: '2026-12-28T10:00:00.000Z' },
  { id: 'middle', captured_at: '2026-12-10T12:00:00.000Z' },
];
test('returns newest-first history without mutating input', () => {
  assert.deepEqual(filterSnapshotHistory(snapshots, { now }).map(x => x.id), ['newest','recent','middle','older']);
  assert.deepEqual(snapshots.map(x => x.id), ['older','recent','newest','middle']);
});
test('filters snapshots to a rolling time window', () => {
  assert.deepEqual(filterSnapshotHistory(snapshots, { rangeDays: 7, now }).map(x => x.id), ['newest','recent']);
});
test('supports oldest-first ordering and stable ties', () => {
  const tied=[{id:'first',captured_at:'2026-12-27T12:00:00Z'},{id:'second',captured_at:'2026-12-27T12:00:00Z'}];
  assert.deepEqual(filterSnapshotHistory(tied,{sort:'oldest',now}).map(x=>x.id),['first','second']);
});
test('drops records with invalid capture dates', () => {
  assert.deepEqual(filterSnapshotHistory([{id:'bad',captured_at:'invalid'},snapshots[2]],{now}).map(x=>x.id),['newest']);
});
test('excludes snapshots dated in the future', () => {
  const future = { id: 'future', captured_at: '2026-12-29T12:00:00.000Z' };
  assert.deepEqual(filterSnapshotHistory([snapshots[2], future], { now }).map(x => x.id), ['newest']);
});
test('rejects invalid options and input', () => {
  assert.throws(()=>filterSnapshotHistory(snapshots,{rangeDays:0}),RangeError);
  assert.throws(()=>filterSnapshotHistory(snapshots,{now:Number.NaN}),TypeError);
  assert.throws(()=>filterSnapshotHistory(null),TypeError);
});
