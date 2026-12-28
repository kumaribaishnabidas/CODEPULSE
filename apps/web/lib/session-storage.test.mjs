import test from 'node:test';
import assert from 'node:assert/strict';
import { clearAuthSession } from './session-storage.mjs';

test('removes only CODEPULSE authentication keys', () => {
  const values = new Map([
    ['cp_access', 'access'],
    ['cp_refresh', 'refresh'],
    ['theme', 'dark'],
    ['other_app_state', 'keep'],
  ]);
  clearAuthSession({ removeItem: (key) => values.delete(key) });
  assert.deepEqual([...values.entries()], [['theme', 'dark'], ['other_app_state', 'keep']]);
});

test('rejects an invalid storage interface', () => {
  assert.throws(() => clearAuthSession(null), TypeError);
});
