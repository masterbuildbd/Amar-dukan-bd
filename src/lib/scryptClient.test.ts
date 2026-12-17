import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { hashPasswordLocal, scryptSyncClient, verifyPasswordLocal } from './scryptClient';

const DEFAULT_DEV_PASSWORD_HASH =
  '43e3aeb34f92a8b9ab32df1be0e7094d:cb3606f1ca048e7a716041cad4870dd594051a717ebce55bfb831e5a88906eee3b7534318d96b3ace68f37b37d4f26a8e64815586451ee596543989dd47082c5';

test('scryptSyncClient matches Node crypto.scryptSync byte-for-byte', () => {
  const cases = [
    { password: '123456', salt: '43e3aeb34f92a8b9ab32df1be0e7094d' },
    { password: 'Demo@0019', salt: 'abcdef0123456789abcdef0123456789' },
    { password: 'বাংলা-পাসওয়ার্ড-2026!', salt: '00112233445566778899aabbccddeeff' },
    { password: 'a', salt: 's' },
  ];

  for (const { password, salt } of cases) {
    const nodeHex = crypto.scryptSync(password, salt, 64).toString('hex');
    const clientHex = Buffer.from(scryptSyncClient(password, salt, 64)).toString('hex');
    assert.equal(clientHex, nodeHex, `Mismatch for password="${password}"`);
  }
});

test('verifyPasswordLocal verifies DEFAULT_DEV_PASSWORD_HASH for 123456 and rejects wrong password', () => {
  assert.equal(verifyPasswordLocal('123456', DEFAULT_DEV_PASSWORD_HASH), true);
  assert.equal(verifyPasswordLocal('wrong-pass', DEFAULT_DEV_PASSWORD_HASH), false);
  assert.equal(verifyPasswordLocal('', DEFAULT_DEV_PASSWORD_HASH), false);
  assert.equal(verifyPasswordLocal('123456', 'malformed'), false);
});

test('hashPasswordLocal round-trips with both verifyPasswordLocal and Node scryptSync', () => {
  const hash = hashPasswordLocal('ShopPass#99');
  assert.equal(verifyPasswordLocal('ShopPass#99', hash), true);
  assert.equal(verifyPasswordLocal('ShopPass#98', hash), false);

  const [salt, keyHex] = hash.split(':');
  const nodeDerived = crypto.scryptSync('ShopPass#99', salt, 64).toString('hex');
  assert.equal(keyHex, nodeDerived);
});
