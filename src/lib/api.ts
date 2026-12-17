import { hashPasswordLocal, verifyPasswordLocal } from './scryptClient';

async function tryReadJson(res: Response): Promise<Record<string, unknown> | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    const parsed = await res.json();
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function hashPasswordOnServer(password: string): Promise<string> {
  if (typeof password !== 'string' || password.length < 4 || password.length > 128) {
    throw new Error('Password must be between 4 and 128 characters.');
  }

  try {
    const res = await fetch('/api/auth/hash-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = await tryReadJson(res);
    if (res.ok && data && typeof data.hash === 'string') {
      return data.hash;
    }
    if (res.status === 400 && data && typeof data.error === 'string') {
      throw new Error(data.error);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Password must be between')) {
      throw err;
    }
    // Network / static host / 404 HTML response -> fall back to client-side scrypt
  }

  return hashPasswordLocal(password);
}

export async function verifyPasswordOnServer(password: string, hash: string): Promise<boolean> {
  if (typeof password !== 'string' || typeof hash !== 'string' || password.length > 128 || hash.length > 256) {
    return false;
  }

  try {
    const res = await fetch('/api/auth/verify-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, hash }),
    });
    const data = await tryReadJson(res);
    if (res.ok && data && typeof data.valid === 'boolean') {
      return data.valid;
    }
    if (res.status === 400 && data && typeof data.error === 'string') {
      throw new Error(data.error);
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'Invalid credentials payload.') {
      throw err;
    }
    // Network / static host / 404 HTML response -> fall back to client-side scrypt
  }

  return verifyPasswordLocal(password, hash);
}

export async function suggestBengaliProductName(
  englishName: string,
  category?: string
): Promise<{ nameBn: string; transliterationNote?: string }> {
  const res = await fetch('/api/ai/translate-bn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ englishName, category }),
  });
  const data = await tryReadJson(res);
  if (!res.ok) {
    throw new Error(
      data && typeof data.error === 'string'
        ? data.error
        : 'Translation suggestion unavailable'
    );
  }
  return {
    nameBn: data && typeof data.nameBn === 'string' ? data.nameBn : '',
    transliterationNote:
      data && typeof data.transliterationNote === 'string' ? data.transliterationNote : '',
  };
}

export async function sendSmsViaGateway(
  mobile: string,
  message: string
): Promise<{ status: string; mode: string; sentAt: string; note?: string }> {
  try {
    const res = await fetch('/api/sms/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile, message }),
    });
    const data = await tryReadJson(res);
    if (res.ok && data && typeof data.status === 'string') {
      return {
        status: data.status,
        mode: typeof data.mode === 'string' ? data.mode : 'sandbox',
        sentAt: typeof data.sentAt === 'string' ? data.sentAt : new Date().toISOString(),
        note: typeof data.note === 'string' ? data.note : undefined,
      };
    }
    if (data && typeof data.error === 'string') {
      throw new Error(data.error);
    }
  } catch (err) {
    if (err instanceof Error && (err.message.includes('required') || err.message.includes('SMS'))) {
      throw err;
    }
  }

  return {
    status: 'logged_sandbox',
    mode: 'sandbox',
    sentAt: new Date().toISOString(),
    note: 'Logged in shop SMS ledger (sandbox mode).',
  };
}
