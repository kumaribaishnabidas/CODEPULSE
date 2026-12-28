import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkQueueCsvRows } from './work-queue-csv.mjs';

test('exports queue item fields and preserves overlapping queue membership', () => {
  const item = {
    number: 42,
    title: 'Review, please',
    author: 'octocat',
    assignees: ['alice', 'bob'],
    labels: ['bug', 'priority'],
    days_since_update: 9,
    requested_reviewers: ['carol'],
    url: 'https://github.com/acme/app/pull/42',
  };
  assert.deepEqual(buildWorkQueueCsvRows([
    { title: 'Stale pull requests', items: [item] },
    { title: 'Awaiting review', items: [item] },
  ]), [
    ['Queue', 'Issue / PR number', 'Title', 'Author', 'Assignees', 'Labels', 'Days since update', 'Requested reviewers', 'GitHub URL'],
    ['Stale pull requests', 42, 'Review, please', 'octocat', 'alice; bob', 'bug; priority', 9, 'carol', 'https://github.com/acme/app/pull/42'],
    ['Awaiting review', 42, 'Review, please', 'octocat', 'alice; bob', 'bug; priority', 9, 'carol', 'https://github.com/acme/app/pull/42'],
  ]);
});

test('returns a header-only export for empty queues', () => {
  assert.equal(buildWorkQueueCsvRows([]).length, 1);
});

test('rejects malformed queue group collections', () => {
  assert.throws(() => buildWorkQueueCsvRows(null), TypeError);
  assert.throws(() => buildWorkQueueCsvRows([{ title: 'Broken', items: null }]), TypeError);
});
