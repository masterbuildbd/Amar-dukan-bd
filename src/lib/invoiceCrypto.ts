import { Sale } from '../types';

export interface EncryptedInvoicePayload {
  s: string; // shopCode
  i: string; // invoiceNumber
  d: string; // date
  t: number; // totalAmount
  c?: string; // customerId
}

const PREFIX = 'DOKAN-ENC-';
const SECRET_SEED = 'DokanOS#2026!BD*InvKey97';

function textToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function bytesToText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function fnv1a16(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) & 0xffff;
}

function deriveKeystreamByte(nonceA: number, nonceB: number, index: number): number {
  const seedByte = SECRET_SEED.charCodeAt(index % SECRET_SEED.length);
  const mix = (seedByte * 31 + nonceA * 17 + nonceB * 13 + index * 73 + 0x5a) & 0xff;
  return mix ^ ((nonceA + index * 11) & 0xff);
}

/**
 * Produces an opaque encrypted verification code suitable for QR codes.
 * Format: DOKAN-ENC-<base64url(nonce[2] + checksum[2] + encryptedBytes)>
 */
export function encryptInvoiceQrPayload(payload: EncryptedInvoicePayload): string {
  const compact = JSON.stringify({
    s: payload.s,
    i: payload.i,
    d: payload.d,
    t: Number(payload.t.toFixed(2)),
    ...(payload.c ? { c: payload.c } : {}),
  });
  const plainBytes = textToBytes(compact);
  const checksum = fnv1a16(plainBytes);
  // Deterministic nonce derived from checksum + invoice number so QR codes are reproducible & verified
  const invHash = fnv1a16(textToBytes(`${payload.s}|${payload.i}`));
  const nonceA = (invHash >> 8) & 0xff;
  const nonceB = invHash & 0xff;

  const out = new Uint8Array(4 + plainBytes.length);
  out[0] = nonceA;
  out[1] = nonceB;
  out[2] = (checksum >> 8) & 0xff;
  out[3] = checksum & 0xff;

  for (let idx = 0; idx < plainBytes.length; idx += 1) {
    out[4 + idx] = plainBytes[idx] ^ deriveKeystreamByte(nonceA, nonceB, idx);
  }

  return `${PREFIX}${bytesToBase64Url(out)}`;
}

export function decryptInvoiceQrPayload(code: string): EncryptedInvoicePayload | null {
  const trimmed = code.trim();
  if (!trimmed.toUpperCase().startsWith(PREFIX)) return null;
  try {
    const token = trimmed.slice(PREFIX.length);
    const bytes = base64UrlToBytes(token);
    if (bytes.length < 6) return null;

    const nonceA = bytes[0];
    const nonceB = bytes[1];
    const expectedChecksum = (bytes[2] << 8) | bytes[3];

    const plainBytes = new Uint8Array(bytes.length - 4);
    for (let idx = 0; idx < plainBytes.length; idx += 1) {
      plainBytes[idx] = bytes[4 + idx] ^ deriveKeystreamByte(nonceA, nonceB, idx);
    }

    if (fnv1a16(plainBytes) !== expectedChecksum) return null;
    const parsed = JSON.parse(bytesToText(plainBytes)) as EncryptedInvoicePayload;
    if (!parsed || typeof parsed.i !== 'string' || typeof parsed.s !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSaleEncryptedCode(sale: Pick<Sale, 'invoiceNumber' | 'date' | 'totalAmount' | 'customerId' | 'encryptedCode'>, shopCode: string): string {
  if (sale.encryptedCode) return sale.encryptedCode;
  return encryptInvoiceQrPayload({
    s: shopCode,
    i: sale.invoiceNumber,
    d: sale.date,
    t: sale.totalAmount,
    c: sale.customerId,
  });
}

export function isForeignShopQrQuery(rawQuery: string, shopCode: string): boolean {
  const decrypted = decryptInvoiceQrPayload(rawQuery.trim());
  if (!decrypted) return false;
  return decrypted.s.trim().toUpperCase() !== shopCode.trim().toUpperCase();
}

export function findSaleByEncryptedQuery(
  sales: Sale[],
  shopCode: string,
  rawQuery: string
): { sale: Sale; decrypted: EncryptedInvoicePayload | null } | null {
  const q = rawQuery.trim();
  if (!q) return null;

  const decrypted = decryptInvoiceQrPayload(q);
  if (decrypted) {
    // Strictly reject encrypted QR payloads belonging to any other shop
    if (decrypted.s.trim().toUpperCase() !== shopCode.trim().toUpperCase()) {
      return null;
    }
    const matched =
      sales.find(
        (s) =>
          s.invoiceNumber.toLowerCase() === decrypted.i.toLowerCase() &&
          (!decrypted.c || s.customerId === decrypted.c || decrypted.c === 'walkin')
      ) || sales.find((s) => s.invoiceNumber.toLowerCase() === decrypted.i.toLowerCase());
    if (matched) return { sale: matched, decrypted };
    return null;
  }

  const byStoredCode = sales.find(
    (s) => getSaleEncryptedCode(s, shopCode).toLowerCase() === q.toLowerCase()
  );
  if (byStoredCode) {
    const parsed = decryptInvoiceQrPayload(getSaleEncryptedCode(byStoredCode, shopCode));
    if (parsed && parsed.s.trim().toUpperCase() !== shopCode.trim().toUpperCase()) {
      return null;
    }
    return { sale: byStoredCode, decrypted: parsed };
  }

  return null;
}
