import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPasswordOnServer, sendSmsViaGateway, verifyPasswordOnServer } from './api';

const DEFAULT_DEV_PASSWORD_HASH =
  '43e3aeb34f92a8b9ab32df1be0e7094d:cb3606f1ca048e7a716041cad4870dd594051a717ebce55bfb831e5a88906eee3b7534318d96b3ace68f37b37d4f26a8e64815586451ee596543989dd47082c5';

test('api auth helpers fall back seamlessly when /api returns Vercel HTML 404', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response('<!doctype html><html><body>Not Found</body></html>', {
      status: 404,
      headers: { 'content-type': 'text/html' },
    })) as typeof fetch;

  try {
    const valid = await verifyPasswordOnServer('123456', DEFAULT_DEV_PASSWORD_HASH);
    assert.equal(valid, true);

    const invalid = await verifyPasswordOnServer('wrong', DEFAULT_DEV_PASSWORD_HASH);
    assert.equal(invalid, false);

    const newHash = await hashPasswordOnServer('MyShop#2026');
    assert.ok(newHash.includes(':'));
    const roundTrip = await verifyPasswordOnServer('MyShop#2026', newHash);
    assert.equal(roundTrip, true);

    const smsRes = await sendSmsViaGateway('01711223344', 'Test reminder');
    assert.equal(smsRes.status, 'logged_sandbox');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('api auth helpers fall back seamlessly on network errors and honor server 200/400 JSON', async () => {
  const originalFetch = globalThis.fetch;

  // Network rejection (offline)
  globalThis.fetch = (async () => {
    throw new TypeError('Failed to fetch');
  }) as typeof fetch;

  try {
    assert.equal(await verifyPasswordOnServer('123456', DEFAULT_DEV_PASSWORD_HASH), true);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Server 400 JSON error still surfaces
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: 'Password must be between 4 and 128 characters.' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

  try {
    await assert.rejects(() => hashPasswordOnServer('1234'), /between 4 and 128/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
