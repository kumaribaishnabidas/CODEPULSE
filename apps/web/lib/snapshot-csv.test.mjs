import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeCsv } from './snapshot-csv.mjs';

test('serializes rows with RFC-style quoting for commas, quotes and newlines', () => {
  assert.equal(
    serializeCsv([['name', 'notes'], ['alpha, beta', 'said "hello"'], ['line one\nline two', null]]),
    'name,notes\r\n"alpha, beta","said ""hello""" \r\n"line one\nline two",\r\n'.replace('""" \r\n', '"""\r\n'),
  );
});

test('neutralizes spreadsheet formula strings, including whitespace-prefixed values', () => {
  assert.equal(
    serializeCsv([['=SUM(A1:A2)', '+cmd', '-cmd', '@value', '  =1+1', '\t@SUM(A1:A2)', -4, 0]]),
    "'=SUM(A1:A2),'+cmd,'-cmd,'@value,'  =1+1,'\t@SUM(A1:A2),-4,0\r\n",
  );
});

test('handles empty data and rejects malformed row structures', () => {
  assert.equal(serializeCsv([]), '');
  assert.throws(() => serializeCsv(null), TypeError);
  assert.throws(() => serializeCsv([['ok'], 'bad']), TypeError);
});
