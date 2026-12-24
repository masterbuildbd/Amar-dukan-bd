import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthSession } from '../types';
import {
  assertDeveloperPortalAllowed,
  assertShopReadAllowed,
  assertShopRecordMatchesTenant,
  assertShopWriteAllowed,
  canSessionAccessShop,
  sanitizeShopPatchForSession,
  TenantIsolationError,
} from './tenantSecurity';

function withMockStorage(session: AuthSession | null, fn: () => void): void {
  const store = new Map<string, string>();
  if (session) {
    store.set('dokanos_active_session', JSON.stringify(session));
  }
  const prev = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage: Partial<Storage> }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
  };
  try {
    fn();
  } finally {
    if (prev !== undefined) {
      (globalThis as { localStorage: Storage }).localStorage = prev;
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
}

const shopASession: AuthSession = {
  portal: 'shop',
  shopId: 'shop-a',
  actorName: 'Owner A',
  actorUsername: 'shop001',
  role: 'Shop Owner',
  permissions: [],
  isDemo: false,
  loggedInAt: '2026-12-24T00:00:00.000Z',
};

const devSession: AuthSession = {
  portal: 'developer',
  actorName: 'Root Dev',
  actorUsername: 'developer',
  role: 'Developer',
  permissions: [],
  isDemo: false,
  loggedInAt: '2026-12-24T00:00:00.000Z',
};

test('canSessionAccessShop strictly isolates Shop A from Shop B', () => {
  assert.equal(canSessionAccessShop(shopASession, 'shop-a'), true);
  assert.equal(canSessionAccessShop(shopASession, 'shop-b'), false);
  assert.equal(canSessionAccessShop(null, 'shop-a'), false);
  assert.equal(canSessionAccessShop(devSession, 'shop-a'), true);
  assert.equal(canSessionAccessShop(devSession, 'shop-b'), true);
});

test('scoped Platform Manager can only access assigned shops', () => {
  const mgrSession: AuthSession = {
    portal: 'developer',
    actorName: 'Area Mgr',
    actorUsername: 'mgr1',
    role: 'Platform Manager',
    permissions: [],
    assignedShopIds: ['shop-a'],
    isDemo: false,
    loggedInAt: '2026-12-24T00:00:00.000Z',
  };
  assert.equal(canSessionAccessShop(mgrSession, 'shop-a'), true);
  assert.equal(canSessionAccessShop(mgrSession, 'shop-b'), false);
});

test('assertShopReadAllowed and assertShopWriteAllowed block cross-shop access', () => {
  withMockStorage(shopASession, () => {
    assert.doesNotThrow(() => assertShopReadAllowed('shop-a'));
    assert.doesNotThrow(() => assertShopWriteAllowed('shop-a'));
    assert.throws(() => assertShopReadAllowed('shop-b'), TenantIsolationError);
    assert.throws(() => assertShopWriteAllowed('shop-b'), TenantIsolationError);
    assert.throws(() => assertDeveloperPortalAllowed(), TenantIsolationError);
  });
});

test('assertShopRecordMatchesTenant blocks records carrying another shopId', () => {
  assert.throws(
    () =>
      assertShopRecordMatchesTenant<{ id: string; shopId?: string }>('shop-a', {
        id: 'p1',
        shopId: 'shop-b',
      }),
    TenantIsolationError
  );
  const stamped = assertShopRecordMatchesTenant<{ id: string; shopId?: string }>('shop-a', {
    id: 'p2',
  });
  assert.equal(stamped.shopId, 'shop-a');
});

test('sanitizeShopPatchForSession strips warehouses and protected fields for Shop Owners only', () => {
  withMockStorage(shopASession, () => {
    const cleaned = sanitizeShopPatchForSession({
      name: 'Updated Name',
      warehouses: ['Hacked Location'],
      enabledModules: [],
      status: 'active',
    });
    assert.equal(cleaned.name, 'Updated Name');
    assert.equal('warehouses' in cleaned, false);
    assert.equal('enabledModules' in cleaned, false);
  });

  withMockStorage(devSession, () => {
    const cleaned = sanitizeShopPatchForSession({
      name: 'Updated Name',
      warehouses: ['Main Store', 'Godown B'],
    });
    assert.deepEqual(cleaned.warehouses, ['Main Store', 'Godown B']);
  });
});
