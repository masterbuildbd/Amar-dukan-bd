export async function hashPasswordOnServer(password: string): Promise<string> {
  const res = await fetch('/api/auth/hash-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to secure password');
  }
  return data.hash;
}

export async function verifyPasswordOnServer(password: string, hash: string): Promise<boolean> {
  const res = await fetch('/api/auth/verify-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, hash }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Verification failed');
  }
  return Boolean(data.valid);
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
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Translation suggestion unavailable');
  }
  return data;
}

export async function sendSmsViaGateway(
  mobile: string,
  message: string
): Promise<{ status: string; mode: string; sentAt: string; note?: string }> {
  const res = await fetch('/api/sms/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobile, message }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'SMS dispatch failed');
  }
  return data;
}
