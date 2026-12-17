/**
 * Pure TypeScript RFC 7914 scrypt (N=16384, r=8, p=1, dkLen=64) implementation
 * compatible with Node.js `crypto.scryptSync(password, salt, 64)` in `server.ts`.
 * Ensures authentication works seamlessly on static/serverless hosts (e.g. Vercel)
 * even when `/api/auth/*` Express routes are unavailable.
 */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256(message: Uint8Array): Uint8Array {
  const len = message.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(message);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
    h5 = (h5 + f) | 0;
    h6 = (h6 + g) | 0;
    h7 = (h7 + h) | 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function hmacSha256(key: Uint8Array, data: Uint8Array): Uint8Array {
  const k = key.length > 64 ? sha256(key) : key;
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  ipad.fill(0x36);
  opad.fill(0x5c);
  for (let i = 0; i < k.length; i++) {
    ipad[i] ^= k[i];
    opad[i] ^= k[i];
  }
  const inner = new Uint8Array(64 + data.length);
  inner.set(ipad, 0);
  inner.set(data, 64);
  const innerHash = sha256(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(opad, 0);
  outer.set(innerHash, 64);
  return sha256(outer);
}

function pbkdf2Sha256SingleIter(password: Uint8Array, salt: Uint8Array, dkLen: number): Uint8Array {
  const blocks = Math.ceil(dkLen / 32);
  const out = new Uint8Array(blocks * 32);
  const saltBlock = new Uint8Array(salt.length + 4);
  saltBlock.set(salt, 0);
  const view = new DataView(saltBlock.buffer);

  for (let i = 1; i <= blocks; i++) {
    view.setUint32(salt.length, i, false);
    const u = hmacSha256(password, saltBlock);
    out.set(u, (i - 1) * 32);
  }
  return out.subarray(0, dkLen);
}

function rotl(a: number, b: number): number {
  return (a << b) | (a >>> (32 - b));
}

function salsa20_8(B: Uint32Array, offset: number): void {
  let x0 = B[offset + 0];
  let x1 = B[offset + 1];
  let x2 = B[offset + 2];
  let x3 = B[offset + 3];
  let x4 = B[offset + 4];
  let x5 = B[offset + 5];
  let x6 = B[offset + 6];
  let x7 = B[offset + 7];
  let x8 = B[offset + 8];
  let x9 = B[offset + 9];
  let x10 = B[offset + 10];
  let x11 = B[offset + 11];
  let x12 = B[offset + 12];
  let x13 = B[offset + 13];
  let x14 = B[offset + 14];
  let x15 = B[offset + 15];

  for (let i = 0; i < 8; i += 2) {
    // Odd round
    x4 ^= rotl((x0 + x12) | 0, 7);
    x8 ^= rotl((x4 + x0) | 0, 9);
    x12 ^= rotl((x8 + x4) | 0, 13);
    x0 ^= rotl((x12 + x8) | 0, 18);

    x9 ^= rotl((x5 + x1) | 0, 7);
    x13 ^= rotl((x9 + x5) | 0, 9);
    x1 ^= rotl((x13 + x9) | 0, 13);
    x5 ^= rotl((x1 + x13) | 0, 18);

    x14 ^= rotl((x10 + x6) | 0, 7);
    x2 ^= rotl((x14 + x10) | 0, 9);
    x6 ^= rotl((x2 + x14) | 0, 13);
    x10 ^= rotl((x6 + x2) | 0, 18);

    x3 ^= rotl((x15 + x11) | 0, 7);
    x7 ^= rotl((x3 + x15) | 0, 9);
    x11 ^= rotl((x7 + x3) | 0, 13);
    x15 ^= rotl((x11 + x7) | 0, 18);

    // Even round
    x1 ^= rotl((x0 + x3) | 0, 7);
    x2 ^= rotl((x1 + x0) | 0, 9);
    x3 ^= rotl((x2 + x1) | 0, 13);
    x0 ^= rotl((x3 + x2) | 0, 18);

    x6 ^= rotl((x5 + x4) | 0, 7);
    x7 ^= rotl((x6 + x5) | 0, 9);
    x4 ^= rotl((x7 + x6) | 0, 13);
    x5 ^= rotl((x4 + x7) | 0, 18);

    x11 ^= rotl((x10 + x9) | 0, 7);
    x8 ^= rotl((x11 + x10) | 0, 9);
    x9 ^= rotl((x8 + x11) | 0, 13);
    x10 ^= rotl((x9 + x8) | 0, 18);

    x12 ^= rotl((x15 + x14) | 0, 7);
    x13 ^= rotl((x12 + x15) | 0, 9);
    x14 ^= rotl((x13 + x12) | 0, 13);
    x15 ^= rotl((x14 + x13) | 0, 18);
  }

  B[offset + 0] = (B[offset + 0] + x0) | 0;
  B[offset + 1] = (B[offset + 1] + x1) | 0;
  B[offset + 2] = (B[offset + 2] + x2) | 0;
  B[offset + 3] = (B[offset + 3] + x3) | 0;
  B[offset + 4] = (B[offset + 4] + x4) | 0;
  B[offset + 5] = (B[offset + 5] + x5) | 0;
  B[offset + 6] = (B[offset + 6] + x6) | 0;
  B[offset + 7] = (B[offset + 7] + x7) | 0;
  B[offset + 8] = (B[offset + 8] + x8) | 0;
  B[offset + 9] = (B[offset + 9] + x9) | 0;
  B[offset + 10] = (B[offset + 10] + x10) | 0;
  B[offset + 11] = (B[offset + 11] + x11) | 0;
  B[offset + 12] = (B[offset + 12] + x12) | 0;
  B[offset + 13] = (B[offset + 13] + x13) | 0;
  B[offset + 14] = (B[offset + 14] + x14) | 0;
  B[offset + 15] = (B[offset + 15] + x15) | 0;
}

function blockMix(B: Uint32Array, BOffset: number, Y: Uint32Array, r: number): void {
  const X = new Uint32Array(16);
  const lastChunkOffset = BOffset + (2 * r - 1) * 16;
  for (let k = 0; k < 16; k++) {
    X[k] = B[lastChunkOffset + k];
  }

  for (let i = 0; i < 2 * r; i++) {
    const chunkOffset = BOffset + i * 16;
    for (let k = 0; k < 16; k++) {
      X[k] ^= B[chunkOffset + k];
    }
    salsa20_8(X, 0);
    const destOffset = (i >>> 1) * 16 + (i & 1) * r * 16;
    Y.set(X, destOffset);
  }
  B.set(Y, BOffset);
}

export function scryptSyncClient(
  password: string,
  salt: string,
  dkLen = 64,
  N = 16384,
  r = 8,
  p = 1
): Uint8Array {
  const encoder = new TextEncoder();
  const pwBytes = encoder.encode(password);
  const saltBytes = encoder.encode(salt);
  const blockSizeWords = 32 * r; // 256 words = 1024 bytes for r=8

  const BBytes = pbkdf2Sha256SingleIter(pwBytes, saltBytes, p * 128 * r);
  const B = new Uint32Array(p * blockSizeWords);
  const bView = new DataView(BBytes.buffer, BBytes.byteOffset, BBytes.byteLength);
  for (let i = 0; i < B.length; i++) {
    B[i] = bView.getUint32(i * 4, true);
  }

  const V = new Uint32Array(N * blockSizeWords);
  const Y = new Uint32Array(blockSizeWords);

  for (let bi = 0; bi < p; bi++) {
    const bOffset = bi * blockSizeWords;
    for (let i = 0; i < N; i++) {
      V.set(B.subarray(bOffset, bOffset + blockSizeWords), i * blockSizeWords);
      blockMix(B, bOffset, Y, r);
    }
    for (let i = 0; i < N; i++) {
      const j = (B[bOffset + (2 * r - 1) * 16] >>> 0) & (N - 1);
      const vOffset = j * blockSizeWords;
      for (let k = 0; k < blockSizeWords; k++) {
        B[bOffset + k] ^= V[vOffset + k];
      }
      blockMix(B, bOffset, Y, r);
    }
  }

  const mixedBytes = new Uint8Array(B.length * 4);
  const mixedView = new DataView(mixedBytes.buffer);
  for (let i = 0; i < B.length; i++) {
    mixedView.setUint32(i * 4, B[i], true);
  }

  return pbkdf2Sha256SingleIter(pwBytes, mixedBytes, dkLen);
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function randomHex16Bytes(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

export function hashPasswordLocal(password: string): string {
  const salt = randomHex16Bytes();
  const derived = scryptSyncClient(password, salt, 64);
  return `${salt}:${bytesToHex(derived)}`;
}

export function verifyPasswordLocal(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = hexToBytes(keyHex);
  if (!expected || expected.length !== 64) return false;
  const derived = scryptSyncClient(password, salt, 64);
  let diff = 0;
  for (let i = 0; i < 64; i++) {
    diff |= expected[i] ^ derived[i];
  }
  return diff === 0;
}
