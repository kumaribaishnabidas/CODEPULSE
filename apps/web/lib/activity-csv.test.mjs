import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeActivityEventsCsv } from './activity-csv.mjs';

test('exports event identity, lifecycle metadata and snapshot metrics', () => {
  const csv = serializeActivityEventsCsv([{
    id: 'pull_request:42:merged',
    type: 'pull_request',
    action: 'merged',
    title: 'Add activity export',
    actor: 'octocat',
    occurred_at: '2026-12-28T12:00:00Z',
    source: 'GitHub',
    url: 'https://github.com/example/project/pull/42',
    details: {
      number: 42,
      state: 'closed',
      creator: 'octocat',
      created_at: '2026-12-27T10:00:00Z',
      merged_at: '2026-12-28T12:00:00Z',
    },
  }, {
    id: 'analysis_snapshot:7',
    type: 'analysis_snapshot',
    action: 'captured',
    title: 'Source analysis snapshot',
    actor: 'CODEPULSE',
    occurred_at: '2026-12-28T11:00:00Z',
    source: 'CODEPULSE',
    url: null,
    details: { maintenance_signal_index: 81, files_analyzed: 24, total_lines: 3500 },
  }]);

  assert.match(csv, /event_id,event_type,action,title/);
  assert.match(csv, /pull_request:42:merged,pull_request,merged/);
  assert.match(csv, /42,closed,octocat/);
  assert.match(csv, /81,24,3500/);
});

test('quotes multiline values and neutralizes spreadsheet formulas', () => {
  const csv = serializeActivityEventsCsv([{
    id: 'issue:5:opened',
    type: 'issue',
    action: 'opened',
    title: '=HYPERLINK("https://example.com","click")',
    actor: '@attacker',
    occurred_at: '2026-12-28T12:00:00Z',
    source: 'GitHub',
    url: null,
    details: { message: 'first line\nsecond line' },
  }]);

  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /"first line\nsecond line"/);
});

test('supports an empty timeline and rejects malformed input', () => {
  assert.equal(serializeActivityEventsCsv([]).split('\r\n').length, 2);
  assert.throws(() => serializeActivityEventsCsv(null), TypeError);
  assert.throws(() => serializeActivityEventsCsv([null]), TypeError);
});
