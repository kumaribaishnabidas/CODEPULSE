import test from 'node:test';
import assert from 'node:assert/strict';
import { filterAndSortActivityEvents } from './activity-timeline.mjs';

const generatedAt = '2026-12-29T12:00:00Z';
const events = [
  { id: 'commit-b', type: 'commit', occurred_at: '2026-12-28T12:00:00Z' },
  { id: 'issue-a', type: 'issue', occurred_at: '2026-12-25T12:00:00Z' },
  { id: 'pr-a', type: 'pull_request', occurred_at: '2026-12-20T12:00:00Z' },
  { id: 'snapshot-a', type: 'analysis_snapshot', occurred_at: '2026-12-01T12:00:00Z' },
  { id: 'old-a', type: 'commit', occurred_at: '2026-11-20T12:00:00Z' },
];

test('filters events to the selected relative window without mutating source', () => {
  const result = filterAndSortActivityEvents(events, { generatedAt, windowDays: 7 });
  assert.deepEqual(result.map(event => event.id), ['commit-b', 'issue-a']);
  assert.equal(events.length, 5);
});

test('filters by event type and orders oldest first', () => {
  const result = filterAndSortActivityEvents(events, { generatedAt, windowDays: 90, type: 'commit', order: 'oldest' });
  assert.deepEqual(result.map(event => event.id), ['old-a', 'commit-b']);
});

test('defaults to all types and newest-first ordering', () => {
  const result = filterAndSortActivityEvents(events, { generatedAt, windowDays: 90 });
  assert.deepEqual(result.map(event => event.id), ['commit-b', 'issue-a', 'pr-a', 'snapshot-a', 'old-a']);
});

test('excludes malformed and future timestamps and rejects invalid anchors', () => {
  const mixed = [...events, { id: 'bad', type: 'commit', occurred_at: 'not-a-date' }, { id: 'future', type: 'commit', occurred_at: '2026-12-30T00:00:00Z' }];
  assert.deepEqual(filterAndSortActivityEvents(mixed, { generatedAt, windowDays: 90 }).map(event => event.id), ['commit-b', 'issue-a', 'pr-a', 'snapshot-a', 'old-a']);
  assert.deepEqual(filterAndSortActivityEvents(events, { generatedAt: 'invalid', windowDays: 90 }), []);
});
