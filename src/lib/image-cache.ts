import { ASSESSMENT_ASSET_MAX_BYTES, type R2StorageLike } from './assessment-assets';
import { fetchSafeRasterImage } from './url-safety';
import { logger } from './logger';

export const IMAGE_CACHE_PREFIX = 'private/image-cache/v1/';
const AI_IMAGE_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const WIKI_IMAGE_CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_CACHED_DATA_URL_LENGTH = Math.ceil(ASSESSMENT_ASSET_MAX_BYTES / 3) * 4 + 128;

export type ImageCacheProviderTag = 'scope' | 'vultr' | 'wiki';

export interface CachedImageRecord {
  version: 1;
  cacheKey: string;
  normalizedQuery: string;
  subjectBucket: string;
  source: 'unsplash' | 'wikimedia' | 'vultr-ai' | 'modelscope-ai';
  provider: ImageCacheProviderTag;
  url: string;
  alt: string;
  query: string;
  creditName: string;
  creditUrl: string;
  createdAt: string;
  expiresAt: string;
}

export type R2ListableStorage = R2StorageLike & {
  list?: (options?: { prefix?: string; limit?: number; cursor?: string }) => Promise<{
    objects: Array<{ key: string; size?: number; uploaded?: Date }>;
    truncated?: boolean;
    cursor?: string;
  }>;
};

const SEMANTIC_STOPWORDS = new Set([
  // Indonesian instructional/generic words
  'yang', 'di', 'ke', 'dari', 'dan', 'untuk', 'pada', 'adalah', 'sedang', 'dengan',
  'ini', 'itu', 'sebuah', 'suatu', 'oleh', 'karena', 'gambar', 'berikut', 'menunjukkan',
  'tersebut', 'amatilah', 'perhatikan', 'soal', 'nomor', 'manakah', 'apakah', 'bagaimanakah',
  'tuliskan', 'sebutkan', 'pilihan', 'pertanyaan', 'diagram', 'ilustrasi', 'foto', 'bagan',
  'tentang', 'secara', 'dapat', 'dalam', 'sebagai', 'berupa', 'contoh',
  // English visual prompt boilerplate
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'clear', 'clean', 'white',
  'background', 'educational', 'textbook', 'illustration', 'vector', 'style', 'simple',
  'high', 'contrast', 'sharp', 'details', 'school', 'exam', 'blur', 'labeled', 'scientific',
  'science', 'diagram', 'art', 'image', 'picture', 'drawing', '2d', 'no', 'of', 'in', 'on', 'to',
]);

export function normalizeSubjectBucket(subjectContext?: string): string {
  const s = String(subjectContext || '').toLowerCase().trim();
  if (!s) return 'umum';
  if (s.includes('ipas') || s.includes('ipa') || s.includes('sains')) return 'ipa';
  if (s.includes('matematika') || s.includes('mtk') || s.includes('math')) return 'matematika';
  if (s.includes('ips') || s.includes('sejarah') || s.includes('geografi')) return 'ips';
  if (s.includes('pai') || s.includes('agama') || s.includes('islam') || s.includes('akidah')) return 'pai';
  if (s.includes('pancasila') || s.includes('ppkn') || s.includes('pkn')) return 'ppkn';
  if (s.includes('inggris') || s.includes('english')) return 'bing';
  if (s.includes('sunda')) return 'bsunda';
  if (s.includes('indonesia')) return 'bindo';
  if (s.includes('pjok') || s.includes('olahraga') || s.includes('penjas')) return 'pjok';
  if (s.includes('seni') || s.includes('sbdp') || s.includes('budaya') || s.includes('musik') || s.includes('rupa')) return 'seni';
  const slug = s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
  return slug || 'umum';
}

export function normalizeSemanticImageQuery(query: string): string {
  const tokens = String(query || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !SEMANTIC_STOPWORDS.has(t));

  const uniqueSorted = Array.from(new Set(tokens)).sort();
  return uniqueSorted.slice(0, 10).join(' ');
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function buildSemanticImageCacheKey(
  query: string,
  subjectContext?: string,
): Promise<{ key: string; subjectBucket: string; normalizedQuery: string } | null> {
  const normalizedQuery = normalizeSemanticImageQuery(query);
  if (!normalizedQuery || normalizedQuery.length < 3) return null;
  const subjectBucket = normalizeSubjectBucket(subjectContext);
  const hash = await sha256Hex(`v1|${subjectBucket}|${normalizedQuery}`);
  return {
    key: `${IMAGE_CACHE_PREFIX}${subjectBucket}/${hash.slice(0, 32)}.json`,
    subjectBucket,
    normalizedQuery,
  };
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x2000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function readSemanticImageCache(
  storage: R2StorageLike | undefined,
  query: string,
  subjectContext?: string,
  excludeUrls?: Set<string>,
): Promise<CachedImageRecord | null> {
  if (!storage || typeof storage.get !== 'function') return null;

  const keyInfo = await buildSemanticImageCacheKey(query, subjectContext);
  if (!keyInfo) return null;

  try {
    const obj = await storage.get(keyInfo.key);
    if (!obj) return null;

    const rawBytes = await obj.arrayBuffer();
    const parsed = JSON.parse(new TextDecoder().decode(rawBytes)) as CachedImageRecord;
    if (!parsed || parsed.version !== 1 || typeof parsed.url !== 'string' || !parsed.url) {
      return null;
    }

    const expiresMs = Date.parse(parsed.expiresAt || '');
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      // Opportunistically clean expired entry without blocking caller
      storage.delete(keyInfo.key).catch(() => {});
      return null;
    }

    const cleanUrl = parsed.url.split('?')[0];
    if (excludeUrls && (excludeUrls.has(parsed.url) || excludeUrls.has(cleanUrl))) {
      return null;
    }

    logger.info('[IMAGE-CACHE] hit', {
      subjectBucket: keyInfo.subjectBucket,
      provider: parsed.provider,
      normalizedQuery: keyInfo.normalizedQuery,
    });
    return parsed;
  } catch (err: any) {
    logger.warn('[IMAGE-CACHE] read error (falling back to live generation)', {
      key: keyInfo.key,
      reason: err?.message || String(err),
    });
    return null;
  }
}

export async function writeSemanticImageCache(
  storage: R2StorageLike | undefined,
  query: string,
  subjectContext: string | undefined,
  payload: {
    source: 'unsplash' | 'wikimedia' | 'vultr-ai' | 'modelscope-ai';
    provider?: ImageCacheProviderTag;
    url: string;
    alt: string;
    query: string;
    creditName: string;
    creditUrl: string;
  },
): Promise<boolean> {
  if (!storage || typeof storage.put !== 'function') return false;
  if (!payload?.url) return false;

  const keyInfo = await buildSemanticImageCacheKey(query, subjectContext);
  if (!keyInfo) return false;

  const provider: ImageCacheProviderTag = payload.provider
    || (payload.source === 'modelscope-ai' ? 'scope' : payload.source === 'vultr-ai' ? 'vultr' : 'wiki');

  // Ensure cached URL is permanently durable (data:image/* or stable Wikimedia Commons CDN).
  // Ephemeral third-party AI image URLs (e.g., Vultr signed URLs) are materialized to data URL first.
  let durableUrl = payload.url;
  if (durableUrl.startsWith('data:image/')) {
    if (durableUrl.length > MAX_CACHED_DATA_URL_LENGTH) return false;
  } else if (provider === 'wiki' && /^https:\/\/(?:upload\.wikimedia\.org|commons\.wikimedia\.org)\//i.test(durableUrl)) {
    // Stable public archive URL
  } else if (/^https:\/\//i.test(durableUrl)) {
    try {
      const fetched = await fetchSafeRasterImage(durableUrl, {
        maxBytes: ASSESSMENT_ASSET_MAX_BYTES,
        timeoutMs: 8000,
        allowedTypes: ['png', 'jpg', 'webp'],
      });
      if (!fetched) return false;
      durableUrl = `data:${fetched.contentType};base64,${uint8ArrayToBase64(fetched.bytes)}`;
      if (durableUrl.length > MAX_CACHED_DATA_URL_LENGTH) return false;
    } catch {
      return false;
    }
  } else {
    return false;
  }

  const now = Date.now();
  const ttlMs = provider === 'wiki' ? WIKI_IMAGE_CACHE_TTL_MS : AI_IMAGE_CACHE_TTL_MS;
  const record: CachedImageRecord = {
    version: 1,
    cacheKey: keyInfo.key,
    normalizedQuery: keyInfo.normalizedQuery,
    subjectBucket: keyInfo.subjectBucket,
    source: payload.source,
    provider,
    url: durableUrl,
    alt: payload.alt,
    query: payload.query,
    creditName: payload.creditName,
    creditUrl: payload.creditUrl,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs).toISOString(),
  };

  try {
    const encoded = new TextEncoder().encode(JSON.stringify(record));
    await storage.put(keyInfo.key, encoded, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: {
        provider,
        subject: keyInfo.subjectBucket,
        expiresAt: record.expiresAt,
      },
    });
    logger.info('[IMAGE-CACHE] stored', {
      subjectBucket: keyInfo.subjectBucket,
      provider,
      bytes: encoded.byteLength,
    });
    return true;
  } catch (err: any) {
    logger.warn('[IMAGE-CACHE] write failed', {
      key: keyInfo.key,
      reason: err?.message || String(err),
    });
    return false;
  }
}

export async function getImageCacheSummary(
  storage: R2ListableStorage | undefined,
  maxScan = 500,
): Promise<{ objects: number; bytes: number; truncated: boolean }> {
  if (!storage || typeof storage.list !== 'function') {
    return { objects: 0, bytes: 0, truncated: false };
  }
  try {
    const listed = await storage.list({
      prefix: IMAGE_CACHE_PREFIX,
      limit: Math.max(1, Math.min(1000, maxScan)),
    });
    const objects = listed?.objects || [];
    const bytes = objects.reduce((acc, o) => acc + Number(o.size || 0), 0);
    return {
      objects: objects.length,
      bytes,
      truncated: Boolean(listed?.truncated),
    };
  } catch {
    return { objects: 0, bytes: 0, truncated: false };
  }
}

export async function purgeImageCache(
  storage: R2ListableStorage | undefined,
  options: { onlyExpired?: boolean; limit?: number } = {},
): Promise<{ scanned: number; deleted: number }> {
  if (!storage || typeof storage.list !== 'function') {
    return { scanned: 0, deleted: 0 };
  }
  const onlyExpired = options.onlyExpired !== false;
  const limit = Math.max(1, Math.min(500, Number(options.limit || 200)));
  const listed = await storage.list({ prefix: IMAGE_CACHE_PREFIX, limit });
  const objects = listed?.objects || [];
  let deleted = 0;

  for (const obj of objects) {
    if (!obj.key.startsWith(IMAGE_CACHE_PREFIX)) continue;
    if (!onlyExpired) {
      await storage.delete(obj.key);
      deleted++;
      continue;
    }
    try {
      const item = await storage.get(obj.key);
      if (!item) continue;
      const parsed = JSON.parse(new TextDecoder().decode(await item.arrayBuffer())) as Partial<CachedImageRecord>;
      const exp = Date.parse(parsed?.expiresAt || '');
      if (!Number.isFinite(exp) || exp <= Date.now()) {
        await storage.delete(obj.key);
        deleted++;
      }
    } catch {
      await storage.delete(obj.key);
      deleted++;
    }
  }

  return { scanned: objects.length, deleted };
}
