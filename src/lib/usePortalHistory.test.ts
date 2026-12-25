import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPortalHash,
  isPortalHistoryState,
  parsePortalHash,
} from './usePortalHistory';

test('buildPortalHash and parsePortalHash round-trip valid portal tabs', () => {
  const hash = buildPortalHash('dev', 'prnControl');
  assert.equal(hash, '#/dev/prnControl');
  assert.equal(
    parsePortalHash(hash, 'dev', ['overview', 'shops', 'prnControl']),
    'prnControl'
  );
  assert.equal(
    parsePortalHash(hash, 'shop', ['overview', 'pos']),
    null
  );
  assert.equal(
    parsePortalHash('#/dev/unknownTab', 'dev', ['overview', 'shops']),
    null
  );
});

test('isPortalHistoryState validates portal ownership and guard flag', () => {
  assert.equal(
    isPortalHistoryState({ dokanosPortal: 'dev', tab: 'shops' }, 'dev'),
    true
  );
  assert.equal(
    isPortalHistoryState({ dokanosPortal: 'dev', tab: 'overview', isGuard: true }, 'dev'),
    true
  );
  assert.equal(
    isPortalHistoryState({ dokanosPortal: 'shop', tab: 'pos' }, 'dev'),
    false
  );
  assert.equal(isPortalHistoryState(null, 'dev'), false);
  assert.equal(isPortalHistoryState({ foo: 'bar' }, 'shop'), false);
});
