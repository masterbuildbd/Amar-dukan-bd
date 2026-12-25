import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthSession, Shop } from '../types';
import {
  assertDeveloperPortalAllowed,
  assertShopReadAllowed,
  assertShopRecordMatchesTenant,
  assertShopWriteAllowed,
  canSessionAccessShop,
  listTransferPeerShopDirectory,
  maskLocationForNonTransferViews,
  maskPeerShopNamesInText,
  sanitizeShopAsTransferPeer,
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

test('sanitizeShopAsTransferPeer exposes strictly id and name only', () => {
  const fullShop = {
    id: 'shop-b',
    shopCode: 'SHOPB',
    name: 'Rahim Super Mart',
    ownerName: 'Rahim Secret',
    mobile: '01700000000',
    email: 'secret@example.com',
    address: 'Dhaka',
    username: 'rahim',
    passwordHash: 'hash',
    status: 'active',
    isDemo: false,
    totalSalesAmount: 999999,
    warehouses: ['Main Store'],
  } as unknown as Shop;

  const peer = sanitizeShopAsTransferPeer(fullShop);
  assert.deepEqual(Object.keys(peer).sort(), ['id', 'name']);
  assert.equal(peer.id, 'shop-b');
  assert.equal(peer.name, 'Rahim Super Mart');
});

test('listTransferPeerShopDirectory isolates demo vs real shops and hides current/inactive shops', () => {
  const makeShop = (id: string, name: string, status: Shop['status'], isDemo: boolean): Shop =>
    ({ id, name, status, isDemo, shopCode: id.toUpperCase() } as unknown as Shop);

  const all = [
    makeShop('s1', 'Shop Alpha', 'active', false),
    makeShop('s2', 'Shop Beta', 'active', false),
    makeShop('s3', 'Shop Suspended', 'suspended', false),
    makeShop('s4', 'Demo Store', 'active', true),
  ];

  const peersForReal = listTransferPeerShopDirectory(all, 's1');
  assert.deepEqual(peersForReal, [{ id: 's2', name: 'Shop Beta' }]);

  const peersForDemo = listTransferPeerShopDirectory(all, 's4');
  assert.deepEqual(peersForDemo, []);
});

test('maskLocationForNonTransferViews and maskPeerShopNamesInText hide external shop names outside transfers', () => {
  assert.equal(
    maskLocationForNonTransferViews('Main Store', ['Main Store', 'Godown B']),
    'Main Store'
  );
  assert.equal(
    maskLocationForNonTransferViews('Rahim Super Mart', ['Main Store', 'Godown B']),
    'External Branch'
  );
  assert.equal(
    maskPeerShopNamesInText(
      'Transferred 5 units to Rahim Super Mart from Main Store',
      ['Rahim Super Mart']
    ),
    'Transferred 5 units to External Branch from Main Store'
  );
});

