import crypto from 'crypto';
import { readJsonBody, sendJson, type VercelLikeRequest, type VercelLikeResponse } from '../_utils';

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || !/^[0-9a-fA-F]+$/.test(keyHex) || keyHex.length % 2 !== 0) {
    return false;
  }
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBody(req);
  const password = body.password;
  const hash = body.hash;
  if (typeof password !== 'string' || typeof hash !== 'string' || password.length > 128 || hash.length > 256) {
    sendJson(res, 400, { error: 'Invalid credentials payload.' });
    return;
  }

  const valid = verifyPasswordScrypt(password, hash);
  sendJson(res, 200, { valid });
}
