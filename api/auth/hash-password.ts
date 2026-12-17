import crypto from 'crypto';
import { readJsonBody, sendJson, type VercelLikeRequest, type VercelLikeResponse } from '../_utils';

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBody(req);
  const password = body.password;
  if (typeof password !== 'string' || password.length < 4 || password.length > 128) {
    sendJson(res, 400, { error: 'Password must be between 4 and 128 characters.' });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  sendJson(res, 200, { hash: `${salt}:${derived}` });
}
