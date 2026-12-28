import test from 'node:test';
import assert from 'node:assert/strict';
import { filterByFields } from './activity-filter.mjs';

const commits = [
  { sha: 'abc123', message: 'Fix stale dashboard requests', author: 'Baishnabi' },
  { sha: 'def456', message: 'Add profile page', author: 'Ananya' },
];
const pullRequests = [
  { number: 42, title: 'Improve analytics', author: 'Baishnabi', state: 'open' },
  { number: 43, title: 'Fix mobile navigation', author: 'Manasmita', state: 'closed' },
];
const issues = [
  { number: 7, title: 'Dashboard chart is slow', author: 'Ananya' },
  { number: 8, title: 'Update documentation', author: 'Baishnabi' },
];

test('empty and whitespace-only queries preserve all rows', () => {
  assert.deepEqual(filterByFields(commits, '', item => [item.message]), commits);
  assert.deepEqual(filterByFields(commits, '   ', item => [item.message]), commits);
});

test('filters commit messages, authors and SHA case-insensitively', () => {
  assert.deepEqual(filterByFields(commits, 'STALE', item => [item.message, item.author, item.sha]), [commits[0]]);
  assert.deepEqual(filterByFields(commits, 'baishnabi', item => [item.message, item.author, item.sha]), [commits[0]]);
  assert.deepEqual(filterByFields(commits, 'DEF456', item => [item.message, item.author, item.sha]), [commits[1]]);
});

test('filters pull requests by title, author, number and state', () => {
  const fields = item => [item.title, item.author, String(item.number), item.state];
  assert.deepEqual(filterByFields(pullRequests, '42', fields), [pullRequests[0]]);
  assert.deepEqual(filterByFields(pullRequests, 'CLOSED', fields), [pullRequests[1]]);
});

test('filters issues by title, author and number', () => {
  const fields = item => [item.title, item.author, String(item.number)];
  assert.deepEqual(filterByFields(issues, 'slow', fields), [issues[0]]);
  assert.deepEqual(filterByFields(issues, '8', fields), [issues[1]]);
});

test('does not mutate the source collection and tolerates missing fields', () => {
  const source = [{ title: null }, { title: 'Available' }];
  const result = filterByFields(source, 'available', item => [item.title, undefined]);
  assert.deepEqual(result, [source[1]]);
  assert.equal(source.length, 2);
});
