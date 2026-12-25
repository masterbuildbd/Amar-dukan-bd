import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPortalHash,
  isPortalHistoryState,
  parsePortalHash,
  popTabFromStack,
  pushTabToStack,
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

test('pushTabToStack and popTabFromStack unwind strictly one step at a time', () => {
  let stack: string[] = ['overview'];
  stack = pushTabToStack(stack, 'overview');
  assert.deepEqual(stack, ['overview']);

  stack = pushTabToStack(stack, 'prn');
  stack = pushTabToStack(stack, 'inventory');
  stack = pushTabToStack(stack, 'pos');
  assert.deepEqual(stack, ['overview', 'prn', 'inventory', 'pos']);

  const step1 = popTabFromStack(stack, 'overview');
  assert.equal(step1.nextTab, 'inventory');
  assert.deepEqual(step1.nextStack, ['overview', 'prn', 'inventory']);

  const step2 = popTabFromStack(step1.nextStack, 'overview');
  assert.equal(step2.nextTab, 'prn');
  assert.deepEqual(step2.nextStack, ['overview', 'prn']);

  const step3 = popTabFromStack(step2.nextStack, 'overview');
  assert.equal(step3.nextTab, 'overview');
  assert.deepEqual(step3.nextStack, ['overview']);

  const step4 = popTabFromStack(step3.nextStack, 'overview');
  assert.equal(step4.nextTab, 'overview');
  assert.deepEqual(step4.nextStack, ['overview']);
});
