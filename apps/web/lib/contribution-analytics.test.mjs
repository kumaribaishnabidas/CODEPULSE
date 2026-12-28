import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeCommitTrend } from './contribution-analytics.mjs';

test('summarizes total, average and peak from returned weekly buckets', () => {
  const result = summarizeCommitTrend([
    { week_start: '2026-11-30', commits: 2 },
    { week_start: '2026-12-07', commits: 5 },
    { week_start: '2026-12-14', commits: 3 },
  ]);
  assert.deepEqual(result, {
    totalCommits: 10,
    weeksReported: 3,
    averagePerWeek: 10 / 3,
    peakCommits: 5,
  });
});

test('returns zeroed summary for an empty trend', () => {
  assert.deepEqual(summarizeCommitTrend([]), {
    totalCommits: 0, weeksReported: 0, averagePerWeek: 0, peakCommits: 0,
  });
});

test('does not count malformed or negative buckets', () => {
  const result = summarizeCommitTrend([
    { week_start: '2026-12-07', commits: 4 },
    { week_start: 'bad', commits: 100 },
    { week_start: '2026-12-14', commits: -3 },
    { week_start: '2026-12-21', commits: '8' },
  ]);
  assert.deepEqual(result, {
    totalCommits: 4, weeksReported: 1, averagePerWeek: 4, peakCommits: 4,
  });
});

test('does not mutate the API response array', () => {
  const weeks = [
    { week_start: '2026-12-07', commits: 2 },
    { week_start: '2026-12-14', commits: 1 },
  ];
  const before = structuredClone(weeks);
  summarizeCommitTrend(weeks);
  assert.deepEqual(weeks, before);
});
