import test from 'node:test';
import assert from 'node:assert/strict';
import { countUniqueWorkItems, filterWorkQueueGroups, summarizeUniqueWorkItems } from './work-queue-filter.mjs';

const groups = [
  { key: 'stale_pull_requests', title: 'Stale PRs', count: 1, items: [
    { number: 12, title: 'Refactor login flow', author: 'alice', assignees: ['bob'], labels: ['bug'] },
  ] },
  { key: 'awaiting_review', title: 'Awaiting review', count: 1, items: [
    { number: 13, title: 'Add dashboard chart', author: 'carol', requested_reviewers: ['dave'] },
    { number: 12, title: 'Refactor login flow', author: 'alice' },
  ] },
  { key: 'unassigned_issues', title: 'Unassigned', count: 1, items: [
    { number: 20, title: 'Document API', author: 'erin', labels: ['docs'] },
  ] },
  { key: 'stale_issues', title: 'Stale issues', count: 1, items: [
    { number: 20, title: 'Document API', author: 'erin' },
    { number: 21, title: 'Fix import error', author: 'frank' },
  ] },
  { key: 'draft_pull_requests', title: 'Draft PRs', count: 1, items: [
    { number: 13, title: 'Add dashboard chart', author: 'carol' },
  ] },
];

test('returns copied groups and filters case-insensitively across queue metadata', () => {
  const result = filterWorkQueueGroups(groups, 'BOB');
  assert.equal(result[0].items.length, 1);
  assert.equal(result[0].items[0].number, 12);
  assert.notEqual(result, groups);
  assert.notEqual(result[0], groups[0]);
});

test('filters by issue number, label, author and requested reviewer', () => {
  assert.equal(filterWorkQueueGroups(groups, '13')[1].items.length, 1);
  assert.equal(filterWorkQueueGroups(groups, 'docs')[2].items.length, 1);
  assert.equal(filterWorkQueueGroups(groups, 'dave')[1].items.length, 1);
  assert.equal(filterWorkQueueGroups(groups, 'carol')[1].items.length, 1);
});

test('restricts results to the selected queue category', () => {
  const result = filterWorkQueueGroups(groups, '', 'stale');
  assert.deepEqual(result.map(group => group.key), ['stale_pull_requests', 'stale_issues']);
});

test('keeps overlapping queue entries and returns empty groups for no matches', () => {
  const result = filterWorkQueueGroups(groups, 'no-match');
  assert.equal(result.length, groups.length);
  assert.equal(result.reduce((count, group) => count + group.items.length, 0), 0);
});

test('counts distinct issues and pull requests without double-counting overlapping queues', () => {
  assert.equal(countUniqueWorkItems(groups), 4);
  assert.deepEqual(summarizeUniqueWorkItems(groups), { pull_requests: 2, issues: 2, total: 4 });
  assert.deepEqual(summarizeUniqueWorkItems([]), { pull_requests: 0, issues: 0, total: 0 });
  assert.deepEqual(summarizeUniqueWorkItems([{ key: 'stale_issues', items: [{ number: 0 }, { number: 2 }, { number: 2 }, { number: -1 }] }]), { pull_requests: 0, issues: 1, total: 1 });
});

test('does not mutate source queue data', () => {
  const before = structuredClone(groups);
  filterWorkQueueGroups(groups, 'login', 'all');
  assert.deepEqual(groups, before);
});
