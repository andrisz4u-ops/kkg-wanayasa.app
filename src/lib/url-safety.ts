/**
 * Outbound URL & asset URL safety validators (SSRF + XSS scheme protection)
 */

export interface OutboundUrlEnv {
  ENVIRONMENT?: string;
  ALLOW_LOCAL_AI_URLS?: string;
}

export type OutboundUrlResult =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
}

function isLoopbackHost(host: string): boolean {
  const h = normalizeHost(host);
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.localhost');
}

function isPrivateIpv4Tuple(a: number, b: number): boolean {
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrMetadataIp(host: string): boolean {
  const h = normalizeHost(host);

  // Numeric/hex/octal single-integer IPv4 obfuscation (e.g. 2130706433 or 0x7f000001)
  if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(h)) {
    return true;
  }

  // Standard IPv4 dotted quad
  const ipv4Match = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    return isPrivateIpv4Tuple(Number(ipv4Match[1]), Number(ipv4Match[2]));
  }

  // IPv6 literal checks (contains colon)
  if (h.includes(':')) {
    if (h === '::1' || h === '::') return true;
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(h)) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/i.test(h)) return true; // link-local fe80::/10

    // IPv4-mapped / IPv4-translated / NAT64 IPv6 literals:
    // WHATWG URL normalizes [::ffff:127.0.0.1] -> [::ffff:7f00:1], [64:ff9b::169.254.169.254] -> [64:ff9b::a9fe:a9fe], etc.
    const v6EmbeddedPrefixes = ['::ffff:0:', '::ffff:', '64:ff9b::', '::'];
    for (const prefix of v6EmbeddedPrefixes) {
      if (!h.startsWith(prefix)) continue;
      const tail = h.slice(prefix.length);
      if (isPrivateOrMetadataIp(tail)) return true;
      const hexPair = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hexPair) {
        const hi = parseInt(hexPair[1], 16);
        const a = (hi >> 8) & 0xff;
        const b = hi & 0xff;
        if (isPrivateIpv4Tuple(a, b)) return true;
      }
    }
  }

  return false;
}

function isBlockedInternalHostname(host: string): boolean {
  const h = normalizeHost(host);
  if (
    h === 'metadata.google.internal' ||
    h === 'metadata.goog' ||
    h === 'instance-data' ||
    h.endsWith('.internal') ||
    h.endsWith('.local') ||
    h.endsWith('.localhost')
  ) {
    return true;
  }
  return false;
}

export function validateOutboundAiUrl(rawUrl: string, env?: OutboundUrlEnv): OutboundUrlResult {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, reason: 'Base URL tidak boleh kosong' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Format Base URL tidak valid' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Base URL tidak boleh menyertakan kredensial userinfo' };
  }

  const host = parsed.hostname;
  if (!host) {
    return { ok: false, reason: 'Hostname Base URL tidak valid' };
  }

  const allowLocal = env?.ENVIRONMENT === 'development' || env?.ALLOW_LOCAL_AI_URLS === 'true';

  if (parsed.protocol === 'http:') {
    if (allowLocal && isLoopbackHost(host)) {
      return { ok: true, url: parsed };
    }
    return { ok: false, reason: 'Base URL wajib menggunakan protokol HTTPS' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Base URL wajib menggunakan protokol HTTPS' };
  }

  if (allowLocal && isLoopbackHost(host)) {
    return { ok: true, url: parsed };
  }

  if (isLoopbackHost(host) || isBlockedInternalHostname(host) || isPrivateOrMetadataIp(host)) {
    return { ok: false, reason: 'Base URL tidak boleh mengarah ke alamat lokal, jaringan privat, atau metadata internal' };
  }

  return { ok: true, url: parsed };
}

export function isSafeLogoOrKopUrl(rawUrl: unknown): boolean {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') return true;
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('/static/')) return true;
  if (/^https:\/\//i.test(trimmed)) {
    return validateOutboundAiUrl(trimmed).ok;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Outbound fetch wrapper compatible with all Cloudflare Workers compatibility dates.
 * Uses `redirect: 'manual'` (universally supported in workerd without requiring the
 * `fetch_redirect_error` compatibility flag) and fails closed on any HTTP 3xx redirect
 * (except 304) so SSRF or Authorization headers are never forwarded to an unvalidated target.
 */
export async function fetchNoRedirect(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, redirect: 'manual' });
  if (res.status >= 300 && res.status < 400 && res.status !== 304) {
    try {
      await res.body?.cancel();
    } catch (_) {
      // ignore body cancel error
    }
    throw new Error(`Redirect HTTP ${res.status} dari server tujuan diblokir demi keamanan`);
  }
  return res;
}

export type RasterImageType = 'png' | 'jpg' | 'gif' | 'webp';

/**
 * Inspect actual binary magic bytes to verify a buffer is a real raster image.
 */
export function detectRasterImageMagic(bytes: Uint8Array): RasterImageType | null {
  if (!bytes || bytes.byteLength < 12) return null;
  if (
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpg';
  }
  if (
    bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
  ) {
    return 'gif';
  }
  if (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

/**
 * Safely fetches a remote raster image with strict SSRF validation, no redirects,
 * timeout, streaming byte cap, and binary magic-byte verification.
 */
export async function fetchSafeRasterImage(
  rawUrl: string,
  options: { maxBytes?: number; timeoutMs?: number; allowedTypes?: RasterImageType[] } = {}
): Promise<{ bytes: Uint8Array; imageType: RasterImageType; contentType: string } | null> {
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const timeoutMs = options.timeoutMs ?? 4000;
  const allowed = new Set<RasterImageType>(options.allowedTypes ?? ['png', 'jpg']);

  const validated = validateOutboundAiUrl(rawUrl);
  if (!validated.ok) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let resp: Response;
  try {
    resp = await fetchNoRedirect(validated.url.toString(), {
      signal: controller.signal,
      headers: { Accept: 'image/png,image/jpeg,image/webp,image/gif;q=0.9' },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }

  if (!resp.ok) {
    try { await resp.body?.cancel(); } catch {}
    return null;
  }

  const declared = Number(resp.headers.get('content-length') || '0');
  if (Number.isFinite(declared) && declared > maxBytes) {
    try { await resp.body?.cancel(); } catch {}
    return null;
  }

  let bytes: Uint8Array;
  if (resp.body && typeof resp.body.getReader === 'function') {
    const reader = resp.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const buf = await resp.arrayBuffer();
    if (buf.byteLength > maxBytes) return null;
    bytes = new Uint8Array(buf);
  }

  if (bytes.byteLength < 100) return null;
  const detected = detectRasterImageMagic(bytes);
  if (!detected || !allowed.has(detected)) return null;

  const contentType = detected === 'jpg' ? 'image/jpeg' : `image/${detected}`;
  return { bytes, imageType: detected, contentType };
}
