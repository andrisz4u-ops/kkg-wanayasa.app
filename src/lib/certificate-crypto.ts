/**
 * Pure WebCrypto cryptographic primitives for RuangKKG certificates (P1/P2).
 * Compatible with Cloudflare Workers and Node.js 20+.
 */

export interface CertSigningEnv {
  CERT_SIGNING_SECRET?: string;
  ENCRYPTION_KEY?: string;
  QR_SIGNING_SECRET?: string;
  SECRET_KEY?: string;
  ENVIRONMENT?: string;
}

const DEFAULT_DEV_CERT_SECRET = 'ruangkkg-cert-dev-signing-key';
const PIN_REGEX = /^\d{6}$/;
const PIN_PBKDF2_ITERATIONS = 100_000;
const PIN_SALT_BYTES = 16;
const PIN_HASH_BITS = 256;
const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const textEncoder = new TextEncoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  const bufA = textEncoder.encode(a);
  const bufB = textEncoder.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

function serializeCanonical(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }
  if (typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  }
  if (typeof value === 'bigint') {
    return JSON.stringify(value.toString());
  }
  if (typeof value === 'object') {
    const maybeToJson = (value as { toJSON?: () => unknown }).toJSON;
    if (typeof maybeToJson === 'function') {
      return serializeCanonical(maybeToJson.call(value));
    }
    if (Array.isArray(value)) {
      const items = value.map((item) => {
        if (item === undefined || typeof item === 'function' || typeof item === 'symbol') {
          return 'null';
        }
        return serializeCanonical(item);
      });
      return `[${items.join(',')}]`;
    }
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const pairs: string[] = [];
    for (const key of keys) {
      const prop = obj[key];
      if (prop === undefined || typeof prop === 'function' || typeof prop === 'symbol') {
        continue;
      }
      pairs.push(`${JSON.stringify(key)}:${serializeCanonical(prop)}`);
    }
    return `{${pairs.join(',')}}`;
  }
  return 'null';
}

/** Deterministic JSON serialization with lexicographically sorted object keys. */
export function canonicalJson(value: unknown): string {
  return serializeCanonical(value);
}

/** Computes lowercase hex SHA-256 digest of a UTF-8 string using WebCrypto. */
export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', textEncoder.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

/** Resolves certificate HMAC signing secret from bindings; fails closed in production. */
export function resolveCertSigningSecret(env?: CertSigningEnv): string {
  const candidates = [
    env?.CERT_SIGNING_SECRET,
    env?.ENCRYPTION_KEY,
    env?.QR_SIGNING_SECRET,
    env?.SECRET_KEY,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  if (env?.ENVIRONMENT === 'production') {
    throw new Error('CERT_SIGNING_SECRET atau ENCRYPTION_KEY wajib dikonfigurasi di lingkungan produksi');
  }
  return DEFAULT_DEV_CERT_SECRET;
}

/** Canonicalizes a certificate snapshot, hashes with SHA-256, and signs the hash with HMAC-SHA256. */
export async function signCertificatePayload(
  snapshot: Record<string, any>,
  secret: string
): Promise<{ snapshotJson: string; payloadSha256: string; digitalSig: string }> {
  if (typeof secret !== 'string' || secret.trim().length === 0) {
    throw new Error('Kunci penandatanganan sertifikat tidak boleh kosong');
  }
  const effectiveSecret = secret.trim();
  const snapshotJson = canonicalJson(snapshot);
  const payloadSha256 = await sha256Hex(snapshotJson);
  const digitalSig = await hmacSha256Hex(payloadSha256, effectiveSecret);
  return { snapshotJson, payloadSha256, digitalSig };
}

/** Verifies snapshot integrity (SHA-256) and authenticity (HMAC-SHA256) in constant time. */
export async function verifyCertificateSignature(
  snapshotJson: string,
  payloadSha256: string | null | undefined,
  digitalSig: string | null | undefined,
  secret: string
): Promise<boolean> {
  if (
    typeof snapshotJson !== 'string' ||
    snapshotJson.length === 0 ||
    typeof payloadSha256 !== 'string' ||
    payloadSha256.length === 0 ||
    typeof digitalSig !== 'string' ||
    digitalSig.length === 0 ||
    typeof secret !== 'string' ||
    secret.trim().length === 0
  ) {
    return false;
  }
  const effectiveSecret = secret.trim();
  const computedSha256 = await sha256Hex(snapshotJson);
  const hashMatches = constantTimeEqual(computedSha256, payloadSha256.trim().toLowerCase());
  const computedSig = await hmacSha256Hex(computedSha256, effectiveSecret);
  const sigMatches = constantTimeEqual(computedSig, digitalSig.trim().toLowerCase());
  return hashMatches && sigMatches;
}

async function derivePinHashHex(pin: string, salt: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PIN_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    PIN_HASH_BITS
  );
  return bytesToHex(new Uint8Array(bits));
}

/** Hashes a 6-digit signer PIN using PBKDF2-SHA256 (100,000 iterations), returning `saltHex:hashHex`. */
export async function hashSignerPin(pin: string): Promise<string> {
  if (typeof pin !== 'string' || !PIN_REGEX.test(pin)) {
    throw new Error('PIN penandatangan wajib berupa 6 digit angka.');
  }
  const salt = new Uint8Array(PIN_SALT_BYTES);
  crypto.getRandomValues(salt);
  const hashHex = await derivePinHashHex(pin, salt);
  return `${bytesToHex(salt)}:${hashHex}`;
}

/** Verifies a 6-digit signer PIN against a stored `saltHex:hashHex` PBKDF2-SHA256 hash. */
export async function verifySignerPin(pin: string, storedHash: string): Promise<boolean> {
  if (typeof pin !== 'string' || !PIN_REGEX.test(pin) || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.trim().split(':');
  if (parts.length !== 2) return false;
  const [saltHex, expectedHashHex] = parts;
  if (!saltHex || !expectedHashHex) return false;
  const salt = hexToBytes(saltHex);
  if (!salt || salt.length === 0 || !/^[0-9a-f]+$/i.test(expectedHashHex)) {
    return false;
  }
  const derivedHex = await derivePinHashHex(pin, salt);
  return constantTimeEqual(derivedHex, expectedHashHex.toLowerCase());
}

/**
 * Checks whether a PNG buffer has an alpha/transparency channel:
 * verifies PNG signature `\x89PNG\r\n\x1a\n`, IHDR header, and checks either
 * IHDR colorType byte 25 in {4 (grayscale+alpha), 6 (RGBA)} OR a `tRNS` chunk before `IDAT`.
 */
export function hasPngAlphaChannel(bytes: Uint8Array): boolean {
  if (!(bytes instanceof Uint8Array) || bytes.length < 33) {
    return false;
  }
  for (let i = 0; i < PNG_MAGIC.length; i++) {
    if (bytes[i] !== PNG_MAGIC[i]) return false;
  }
  // Verify first chunk is IHDR with length 13
  const ihdrLen =
    (((bytes[8] << 24) >>> 0) + (bytes[9] << 16) + (bytes[10] << 8) + bytes[11]);
  if (
    ihdrLen !== 13 ||
    bytes[12] !== 0x49 || // I
    bytes[13] !== 0x48 || // H
    bytes[14] !== 0x44 || // D
    bytes[15] !== 0x52    // R
  ) {
    return false;
  }
  const colorType = bytes[25];
  if (colorType === 4 || colorType === 6) {
    return true;
  }
  // Scan subsequent chunks for tRNS before IDAT/IEND
  let offset = 33; // 8 (sig) + 4 (len) + 4 (IHDR) + 13 (data) + 4 (CRC)
  while (offset + 12 <= bytes.length) {
    const chunkLen =
      (((bytes[offset] << 24) >>> 0) +
        (bytes[offset + 1] << 16) +
        (bytes[offset + 2] << 8) +
        bytes[offset + 3]);
    const c0 = bytes[offset + 4];
    const c1 = bytes[offset + 5];
    const c2 = bytes[offset + 6];
    const c3 = bytes[offset + 7];
    const nextOffset = offset + 12 + chunkLen;
    if (nextOffset > bytes.length || nextOffset <= offset) {
      return false;
    }
    // 'tRNS'
    if (c0 === 0x74 && c1 === 0x52 && c2 === 0x4e && c3 === 0x53) {
      return chunkLen > 0;
    }
    // 'IDAT' or 'IEND'
    if (
      (c0 === 0x49 && c1 === 0x44 && c2 === 0x41 && c3 === 0x54) ||
      (c0 === 0x49 && c1 === 0x45 && c2 === 0x4e && c3 === 0x44)
    ) {
      return false;
    }
    offset = nextOffset;
  }
  return false;
}

/** Generates a 32-byte cryptographically random hex token for magic approval links. */
export function generateMagicApprovalToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

/** Computes the SHA-256 hex hash of a magic approval token for safe database storage. */
export async function hashMagicApprovalToken(token: string): Promise<string> {
  return sha256Hex(token);
}
