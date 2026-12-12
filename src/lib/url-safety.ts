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
