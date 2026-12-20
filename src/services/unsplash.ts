import { decrypt, isEncrypted } from '../lib/crypto';
import { ASSESSMENT_ASSET_MAX_BYTES, type R2StorageLike } from '../lib/assessment-assets';
import { readSemanticImageCache, writeSemanticImageCache } from '../lib/image-cache';
import { validateOutboundAiUrl, fetchNoRedirect, fetchSafeRasterImage } from '../lib/url-safety';
import { logger } from '../lib/logger';
import { parseKeyPool } from './ai';

type UnsplashEnv = {
    VULTR_API_KEY?: string;
    VULTR_BASE_URL?: string;
    VULTR_IMAGE_MODEL?: string;
    MODELSCOPE_API_KEY?: string;
    MODELSCOPE_BASE_URL?: string;
    MODELSCOPE_IMAGE_MODEL?: string;
    DB?: any;
    STORAGE?: R2StorageLike;
    [key: string]: any;
};

export type ImageProviderTag = 'scope' | 'vultr' | 'wiki';

export interface ImageProviderConfig {
    kind: 'modelscope' | 'vultr';
    keys: string[];
    baseUrl: string;
    model: string;
    slug?: string;
    name?: string;
}

export interface UnsplashImagePayload {
    source: 'unsplash' | 'wikimedia' | 'vultr-ai' | 'modelscope-ai';
    provider?: ImageProviderTag;
    cached?: boolean;
    url: string;
    alt: string;
    query: string;
    creditName: string;
    creditUrl: string;
    unsplashId: string;
}

export function isModelScopeImageProvider(baseUrl?: string, slug?: string, name?: string): boolean {
    const combined = `${baseUrl || ''} ${slug || ''} ${name || ''}`;
    return /modelscope/i.test(combined);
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

async function resolveRemoteImageToDataUrl(rawUrl: string): Promise<string | null> {
    const fetched = await fetchSafeRasterImage(rawUrl, {
        maxBytes: ASSESSMENT_ASSET_MAX_BYTES,
        timeoutMs: 15000,
        allowedTypes: ['png', 'jpg', 'webp']
    });
    if (!fetched) return null;
    return `data:${fetched.contentType};base64,${uint8ArrayToBase64(fetched.bytes)}`;
}

async function extractSafeImageResultUrl(rawCandidate: any, allowRemoteFetch: boolean): Promise<string | null> {
    if (typeof rawCandidate === 'string' && rawCandidate.trim()) {
        const trimmed = rawCandidate.trim();
        if (trimmed.startsWith('data:image/')) return trimmed;
        if (/^https:\/\//i.test(trimmed)) {
            if (!allowRemoteFetch) return trimmed;
            return await resolveRemoteImageToDataUrl(trimmed);
        }
    }
    return base64ImageDataUrl(rawCandidate);
}

const MODELSCOPE_DEFAULT_BASE_URL = 'https://api-inference.modelscope.ai/v1';
const MODELSCOPE_DEFAULT_MODEL = 'Tongyi-MAI/Z-Image-Turbo';

/**
 * Generates an image via ModelScope Async Image Generation API (or OpenAI-compat sync fallback)
 * and materializes it into a verified data URL so downstream DOCX/Slide/D1 durability never expires.
 */
export async function generateModelScopeImageFromEndpoint(options: {
    apiKey: string;
    baseUrl?: string;
    model?: string;
    prompt: string;
    env?: any;
    size?: string;
    timeoutMs?: number;
}): Promise<{ url: string; latencyMs: number; model: string }> {
    const model = (options.model || MODELSCOPE_DEFAULT_MODEL).trim();
    const cleanBaseUrl = (options.baseUrl || MODELSCOPE_DEFAULT_BASE_URL).replace(/\/+$/, '');
    const check = validateOutboundAiUrl(cleanBaseUrl, options.env);
    if (!check.ok) {
        throw new Error(check.reason || 'Base URL ModelScope tidak valid');
    }

    const submitEndpoint = cleanBaseUrl.endsWith('/images/generations')
        ? cleanBaseUrl
        : `${cleanBaseUrl}/images/generations`;
    const baseRoot = cleanBaseUrl.endsWith('/images/generations')
        ? cleanBaseUrl.replace(/\/images\/generations$/, '')
        : cleanBaseUrl;

    const start = Date.now();
    const maxTotalMs = options.timeoutMs ?? 32000;

    const submitRes = await fetchNoRedirect(submitEndpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${options.apiKey}`,
            'X-ModelScope-Async-Mode': 'true'
        },
        body: JSON.stringify({
            model,
            prompt: options.prompt.slice(0, 1500),
            size: options.size || '512x512'
        }),
        signal: AbortSignal.timeout(Math.min(20000, maxTotalMs))
    });

    if (!submitRes.ok) {
        const errText = await submitRes.text().catch(() => '');
        throw new Error(`HTTP ${submitRes.status}: ${errText.substring(0, 220)}`);
    }

    const submitData: any = await submitRes.json();

    // Support immediate synchronous payload if returned directly
    const directUrl = submitData?.output_images?.[0] || submitData?.images?.[0]?.url || submitData?.data?.[0]?.url || submitData?.data?.[0]?.b64_json;
    if (directUrl) {
        const finalUrl = await extractSafeImageResultUrl(directUrl, true);
        if (!finalUrl) throw new Error('Gambar ModelScope tidak valid atau melebihi batas ukuran');
        return { url: finalUrl, latencyMs: Date.now() - start, model };
    }

    const taskId = typeof submitData?.task_id === 'string' ? submitData.task_id.trim() : '';
    if (!taskId) {
        throw new Error('ModelScope tidak mengembalikan task_id maupun gambar');
    }

    const taskEndpoint = `${baseRoot}/tasks/${encodeURIComponent(taskId)}`;
    const taskCheck = validateOutboundAiUrl(taskEndpoint, options.env);
    if (!taskCheck.ok) {
        throw new Error(taskCheck.reason || 'Endpoint task ModelScope tidak valid');
    }

    // Bounded adaptive exponential backoff: max 8 polls (~26s) instead of 23+ fixed 1.2s subrequests
    const pollDelaysMs = [1000, 1500, 2200, 3000, 4000, 5000, 5000, 5000];
    let pollAttempt = 0;

    while (Date.now() - start < maxTotalMs && pollAttempt < pollDelaysMs.length) {
        const delayMs = pollDelaysMs[pollAttempt++];
        const elapsedBeforeWait = Date.now() - start;
        const sleepMs = Math.min(delayMs, Math.max(250, maxTotalMs - elapsedBeforeWait));
        await new Promise(resolve => setTimeout(resolve, sleepMs));
        const remaining = Math.max(3000, maxTotalMs - (Date.now() - start));
        const pollRes = await fetchNoRedirect(taskEndpoint, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${options.apiKey}`,
                'X-ModelScope-Task-Type': 'image_generation'
            },
            signal: AbortSignal.timeout(Math.min(10000, remaining))
        });

        if (!pollRes.ok) {
            const errText = await pollRes.text().catch(() => '');
            throw new Error(`Task poll HTTP ${pollRes.status}: ${errText.substring(0, 200)}`);
        }

        const pollData: any = await pollRes.json();
        const status = String(pollData?.task_status || '').toUpperCase();

        if (status === 'SUCCEED') {
            const candidate = pollData?.output_images?.[0] || pollData?.data?.[0]?.url || pollData?.data?.[0]?.b64_json;
            const finalUrl = await extractSafeImageResultUrl(candidate, true);
            if (!finalUrl) {
                throw new Error('Gagal mengunduh hasil gambar dari ModelScope');
            }
            return { url: finalUrl, latencyMs: Date.now() - start, model };
        }

        if (status === 'FAILED' || status === 'CANCELED' || status === 'CANCELLED') {
            const reason = pollData?.message || pollData?.errors?.[0] || 'Tugas ModelScope gagal';
            throw new Error(String(reason));
        }
    }

    throw new Error('Timeout menunggu ModelScope menyelesaikan pembuatan gambar');
}

function base64ImageDataUrl(value: unknown): string | null {
    const maxEncodedLength = Math.ceil(ASSESSMENT_ASSET_MAX_BYTES / 3) * 4;
    if (typeof value !== 'string' || !value || value.length > maxEncodedLength
        || value.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
        return null;
    }

    const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
    const byteLength = Math.floor(value.length * 3 / 4) - padding;
    if ((padding && value.length % 4 !== 0) || byteLength < 3 || byteLength > ASSESSMENT_ASSET_MAX_BYTES) {
        return null;
    }

    try {
        const tail = value.slice(-(value.length % 4 || 4));
        if (btoa(atob(tail)).replace(/=+$/, '') !== tail.replace(/=+$/, '')) return null;

        const signature = atob(value.slice(0, 16));
        let mime: string;
        if (signature.startsWith('\x89PNG\r\n\x1a\n')) {
            mime = 'image/png';
        } else if (signature.startsWith('\xff\xd8\xff')) {
            mime = 'image/jpeg';
        } else if (signature.startsWith('RIFF') && signature.slice(8, 12) === 'WEBP') {
            mime = 'image/webp';
        } else {
            return null;
        }
        return `data:${mime};base64,${value}`;
    } catch {
        return null;
    }
}

function extractCoreKeyword(text: string): string {
    const stopwords = new Set([
        'yang', 'di', 'ke', 'dari', 'dan', 'untuk', 'pada', 'adalah', 'sedang',
        'dengan', 'ini', 'itu', 'sebuah', 'suatu', 'oleh', 'karena', 'gambar',
        'berikut', 'menunjukkan', 'tersebut', 'amatilah', 'perhatikan', 'soal',
        'nomor', 'manakah', 'apakah', 'bagaimanakah', 'tuliskan', 'sebutkan',
        'pilihan', 'pertanyaan', 'diagram', 'ilustrasi', 'foto', 'bagan'
    ]);
    const words = text
        .toLowerCase()
        .replace(/[^\w\s-]/g, '')
        .split(/\s+/)
        .filter(w => w.length > 2 && !stopwords.has(w));
    
    return words.slice(0, 3).join(' ');
}

/**
 * Helper: Search Wikipedia & Wikimedia Commons for authentic historical photos,
 * Indonesian national heroes, cultural heritage sites, real maps, and biology/nature specimens.
 */
async function searchWikimediaImage(query: string, excludeUrls?: Set<string>): Promise<{ url: string; creditName: string } | null> {
    try {
        const rawClean = query.replace(/[\[\]]/g, '').trim();
        const extracted = extractCoreKeyword(rawClean);
        const cleanQuery = extracted || rawClean.replace(/[^\w\s-]/g, '').trim();

        // Validasi ketat: Cegah pencarian frasa instruksi/debris soal ke Wikipedia (mencegah bug Jane Austen)
        const genericBlocklist = new Set([
            'perhatikan gambar', 'gambar berikut', 'perhatikan gambar berikut',
            'perhatikan', 'gambar', 'berikut', 'amatilah', 'diagram', 'ilustrasi',
            'soal', 'nomor', 'pertanyaan', 'manakah', 'apakah', 'pilihan',
            'educational diagram', 'diagram alur', 'flowchart', 'skema', 'pola'
        ]);
        if (!cleanQuery || cleanQuery.length < 3 || genericBlocklist.has(cleanQuery.toLowerCase())) {
            return null;
        }

        const fetchWithTimeout = async (url: string, timeoutMs = 10000): Promise<Response> => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);
            try {
                return await fetch(url, {
                    headers: { 'User-Agent': 'RuangKKG/2.0 (education)' },
                    signal: controller.signal,
                });
            } finally {
                clearTimeout(timer);
            }
        };

        // 1. Query Wikipedia Bahasa Indonesia (Prioritas untuk sejarah, tokoh, & tempat Indonesia)
        const idWikiUrl = `https://id.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQuery)}&gsrlimit=5&prop=pageimages&piprop=thumbnail&pithumbsize=600&format=json&origin=*`;
        const res = await fetchWithTimeout(idWikiUrl, 10000);
        if (res.ok) {
            const data = await res.json() as any;
            const pages = data?.query?.pages;
            if (pages) {
                const pageList = Object.values(pages) as any[];
                pageList.sort((a, b) => (a.index || 99) - (b.index || 99));
                for (const page of pageList) {
                    const src = page.thumbnail?.source;
                    if (src) {
                        const cleanSrc = src.split('?')[0];
                        if (excludeUrls && (excludeUrls.has(src) || excludeUrls.has(cleanSrc))) continue;
                        return {
                            url: src,
                            creditName: `Wikimedia Commons (${page.title})`
                        };
                    }
                }
            }
        }

        // 2. Query Wikimedia Commons langsung
        const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(cleanQuery)}&gsrlimit=5&prop=imageinfo&iiprop=url&iiurlwidth=600&format=json&origin=*`;
        const commRes = await fetchWithTimeout(commonsUrl, 10000);
        if (commRes.ok) {
            const commData = await commRes.json() as any;
            const commPages = commData?.query?.pages;
            if (commPages) {
                const pageList = Object.values(commPages) as any[];
                pageList.sort((a, b) => (a.index || 99) - (b.index || 99));
                for (const page of pageList) {
                    const imgInfo = page?.imageinfo?.[0];
                    const candidateUrl = imgInfo?.thumburl || imgInfo?.url;
                    if (candidateUrl) {
                        const cleanCand = candidateUrl.split('?')[0];
                        if (excludeUrls && (excludeUrls.has(candidateUrl) || excludeUrls.has(cleanCand))) continue;
                        return {
                            url: candidateUrl,
                            creditName: 'Wikimedia Commons'
                        };
                    }
                }
            }
        }
    } catch {
        console.warn('Wikimedia image search note: request failed');
    }
    return null;
}

/**
 * Helper: Identifikasi apakah kata kunci merujuk pada pahlawan nasional, tokoh sejarah, atau situs bersejarah
 */
function isHistoricalFigureOrPlace(query: string, subjectContext?: string): boolean {
    const text = `${query} ${subjectContext || ''}`.toLowerCase();
    const heroTerms = [
        'pahlawan', 'tokoh', 'bpupki', 'ppki', 'presiden', 'wakil presiden',
        'soekarno', 'sukarno', 'hatta', 'yamin', 'soepomo', 'supomo',
        'dewantara', 'kartini', 'sudirman', 'soedirman', 'diponegoro',
        'hasyim', 'wahid hasyim', 'agus salim', 'syahrir', 'sjahrir',
        'fatmawati', 'sayuti melik', 'latief hendraningrat', 'tan malaka',
        'cut nyak', 'pattimura', 'imam bonjol', 'hasanuddin',
        'raden ajeng', 'wr supratman', 'sam ratulangi', 'candi', 'borobudur',
        'prambanan', 'monas', 'rengasdengklok'
    ];
    return heroTerms.some(term => text.includes(term));
}

export class UnsplashService {
    private env: any;
    private db?: any;
    private storage?: R2StorageLike;

    constructor(env: UnsplashEnv, db?: any) {
        this.env = env || {};
        this.db = db || env?.DB;
        this.storage = env?.STORAGE;
    }

    isConfigured(): boolean {
        return true;
    }

    /**
     * Resolves ordered image provider configs from environment, active ai_providers, and legacy settings.
     * Supports ModelScope Z-Image-Turbo and Vultr Serverless Inference with priority failover.
     */
    private async queryActiveImageProvidersFromDb(): Promise<ImageProviderConfig[]> {
        if (!this.db) return [];
        const configs: ImageProviderConfig[] = [];
        try {
            const stmt = this.db.prepare(
                `SELECT * FROM ai_providers
                 WHERE (capability IN ('image', 'both')
                        OR model LIKE '%z-image%'
                        OR model LIKE '%flux%'
                        OR model LIKE '%dall-e%'
                        OR slug LIKE '%modelscope%'
                        OR slug LIKE '%vultr%')
                   AND is_active = 1
                 ORDER BY priority ASC,
                          CASE WHEN LOWER(COALESCE(slug, '') || ' ' || COALESCE(base_url, '')) LIKE '%modelscope%' THEN 0 ELSE 1 END ASC,
                          id ASC`
            );
            let rows: any[] = [];
            if (stmt && typeof stmt.all === 'function') {
                const res: any = await stmt.all();
                rows = res?.results || [];
            } else if (stmt && typeof stmt.first === 'function') {
                const row: any = await stmt.first();
                if (row) rows = [row];
            }

            for (const row of rows) {
                if (!row?.api_key) continue;
                let key = row.api_key;
                if (isEncrypted(key)) {
                    key = await decrypt(key, this.env);
                }
                const keys = parseKeyPool(key);
                if (!keys.length) continue;

                const isModelScope = isModelScopeImageProvider(row.base_url, row.slug, row.name);
                configs.push({
                    kind: isModelScope ? 'modelscope' : 'vultr',
                    keys,
                    baseUrl: row.base_url || (isModelScope ? MODELSCOPE_DEFAULT_BASE_URL : 'https://api.vultrinference.com/v1'),
                    model: row.model || (isModelScope ? MODELSCOPE_DEFAULT_MODEL : 'z-image-turbo'),
                    slug: row.slug,
                    name: row.name
                });
            }
        } catch {
            console.warn('[IMAGE-AI] ai_providers lookup failed');
        }
        return configs;
    }

    private async queryLegacyVultrSettingFromDb(): Promise<ImageProviderConfig | null> {
        if (!this.db) return null;
        try {
            const stmt = this.db.prepare(`SELECT value FROM settings WHERE key = 'vultr_api_key' LIMIT 1`);
            const settingRow: any = stmt && typeof stmt.first === 'function' ? await stmt.first() : null;
            if (settingRow?.value) {
                let key = settingRow.value;
                if (isEncrypted(key)) {
                    key = await decrypt(key, this.env);
                }
                const keys = parseKeyPool(key);
                if (keys.length) {
                    return {
                        kind: 'vultr',
                        keys,
                        baseUrl: 'https://api.vultrinference.com/v1',
                        model: 'z-image-turbo',
                        slug: 'vultr-settings'
                    };
                }
            }
        } catch {
            console.warn('[IMAGE-AI] settings lookup failed');
        }
        return null;
    }

    private getEnvImageProviderConfigs(): ImageProviderConfig[] {
        const configs: ImageProviderConfig[] = [];
        if (this.env?.MODELSCOPE_API_KEY) {
            const keys = parseKeyPool(String(this.env.MODELSCOPE_API_KEY).trim());
            if (keys.length) {
                configs.push({
                    kind: 'modelscope',
                    keys,
                    baseUrl: this.env.MODELSCOPE_BASE_URL || MODELSCOPE_DEFAULT_BASE_URL,
                    model: this.env.MODELSCOPE_IMAGE_MODEL || MODELSCOPE_DEFAULT_MODEL,
                    slug: 'modelscope-env'
                });
            }
        }
        if (this.env?.VULTR_API_KEY) {
            const keys = parseKeyPool(String(this.env.VULTR_API_KEY).trim());
            if (keys.length) {
                configs.push({
                    kind: 'vultr',
                    keys,
                    baseUrl: this.env.VULTR_BASE_URL || 'https://api.vultrinference.com/v1',
                    model: this.env.VULTR_IMAGE_MODEL || 'z-image-turbo',
                    slug: 'vultr-env'
                });
            }
        }
        return configs;
    }

    private async generateWithSingleConfig(
        config: ImageProviderConfig,
        cleanQuery: string,
        promptText: string,
        fallbackAlt: string,
        excludeUrls?: Set<string>
    ): Promise<UnsplashImagePayload | null> {
        if (config.kind === 'modelscope') {
            for (const apiKey of config.keys) {
                try {
                    const generated = await generateModelScopeImageFromEndpoint({
                        apiKey,
                        baseUrl: config.baseUrl,
                        model: config.model,
                        prompt: promptText,
                        env: this.env,
                        size: '512x512',
                        timeoutMs: 28000
                    });
                    if (generated.url && (!excludeUrls || !excludeUrls.has(generated.url))) {
                        logger.info('[MODELSCOPE-AI] generated image', { model: generated.model, latencyMs: generated.latencyMs });
                        return {
                            source: 'modelscope-ai',
                            provider: 'scope',
                            url: generated.url,
                            alt: fallbackAlt || cleanQuery,
                            query: cleanQuery,
                            creditName: `ModelScope (${generated.model.split('/').pop() || 'Z-Image-Turbo'})`,
                            creditUrl: 'https://modelscope.ai',
                            unsplashId: `scope_${Date.now()}`
                        };
                    }
                } catch (err: any) {
                    logger.warn('[MODELSCOPE-AI] key failover', { slug: config.slug || 'scope', reason: err?.message || 'failed' });
                }
            }
            return null;
        }

        const cleanBaseUrl = config.baseUrl.replace(/\/+$/, '');
        const check = validateOutboundAiUrl(cleanBaseUrl, this.env);
        if (!check.ok) return null;

        const endpoint = cleanBaseUrl.endsWith('/images/generations')
            ? cleanBaseUrl
            : `${cleanBaseUrl}/images/generations`;

        for (const apiKey of config.keys) {
            try {
                const startTime = Date.now();
                const res = await fetchNoRedirect(endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        prompt: promptText.slice(0, 1500),
                        model: config.model || 'z-image-turbo',
                        size: '512x512',
                        response_format: 'url'
                    }),
                    signal: AbortSignal.timeout(25000)
                });

                if (!res.ok) {
                    console.warn(`[VULTR-IMAGE] Error ${res.status}`);
                    await res.body?.cancel();
                    continue;
                }

                const data: any = await res.json();
                const imgItem = data?.data?.[0];
                let finalUrl: string | null = null;

                if (typeof imgItem?.url === 'string' && /^https:\/\//i.test(imgItem.url)) {
                    finalUrl = imgItem.url;
                } else {
                    finalUrl = base64ImageDataUrl(imgItem?.b64_json);
                }

                const durationMs = Date.now() - startTime;
                if (finalUrl && (!excludeUrls || !excludeUrls.has(finalUrl))) {
                    logger.info('[VULTR-AI] generated image', { model: config.model, durationMs });
                    return {
                        source: 'vultr-ai',
                        provider: 'vultr',
                        url: finalUrl,
                        alt: fallbackAlt || cleanQuery,
                        query: cleanQuery,
                        creditName: `Vultr Serverless (${config.model || 'Z-Image Turbo'})`,
                        creditUrl: 'https://www.vultr.com/products/serverless-inference/',
                        unsplashId: `vultr_${Date.now()}`
                    };
                }
            } catch {
                logger.warn('[VULTR-IMAGE] key generation failed', { slug: config.slug || 'vultr' });
            }
        }
        return null;
    }

    /**
     * Generates an educational stimulus image lazily across env -> active DB providers -> settings fallback.
     */
    private async generateAiStimulusImage(
        cleanQuery: string,
        visualPrompt: string,
        fallbackAlt: string,
        excludeUrls?: Set<string>
    ): Promise<UnsplashImagePayload | null> {
        const promptText = (visualPrompt && visualPrompt.length > 10)
            ? `${visualPrompt}, educational textbook illustration, clean white background, 2D vector style, high contrast, sharp details, for school exam, no blur`
            : `clear 2d educational textbook illustration of ${cleanQuery}, labeled science illustration, clean white background, simple vector art, high contrast, sharp details, for school exam, no blur`;

        // 1. Environment variables first (without touching DB if configured)
        const envConfigs = this.getEnvImageProviderConfigs();
        for (const config of envConfigs) {
            const generated = await this.generateWithSingleConfig(config, cleanQuery, promptText, fallbackAlt, excludeUrls);
            if (generated) return generated;
        }

        // 2. Active providers in ai_providers ordered by priority
        const dbConfigs = await this.queryActiveImageProvidersFromDb();
        for (const config of dbConfigs) {
            const generated = await this.generateWithSingleConfig(config, cleanQuery, promptText, fallbackAlt, excludeUrls);
            if (generated) return generated;
        }

        // 3. Legacy settings table fallback (only if neither env nor active DB Vultr succeeded)
        const hasVultrConfig = envConfigs.some(c => c.kind === 'vultr') || dbConfigs.some(c => c.kind === 'vultr');
        if (!hasVultrConfig) {
            const legacySetting = await this.queryLegacyVultrSettingFromDb();
            if (legacySetting) {
                const generated = await this.generateWithSingleConfig(legacySetting, cleanQuery, promptText, fallbackAlt, excludeUrls);
                if (generated) return generated;
            }
        }

        return null;
    }

    async searchImage(
        query: string,
        fallbackAlt: string,
        subjectContext?: string,
        englishVisualPrompt?: string,
        excludeUrls?: Set<string>,
        excludeIds?: Set<string>
    ): Promise<UnsplashImagePayload | null> {
        const cleanQuery = query.replace(/[^\w\s-]/g, '').trim();

        // Generic blocklist: JANGAN PERNAH fallback ke 'educational diagram' atau kata generik!
        // Kata generik di Unsplash selalu menghasilkan foto buku Rusia bergambar sirkuit (Andrey Sizov)
        const genericBlocklist = new Set([
            'educational diagram', 'diagram', 'diagram alur', 'foto', 'gambar',
            'soal', 'materi', 'asesmen', 'ujian', 'pelajaran', 'ilustrasi',
            'flowchart', 'skema', 'pola', 'pola warna', 'pola gambar', 'chart'
        ]);

        if (!cleanQuery || cleanQuery.length < 3 || genericBlocklist.has(cleanQuery.toLowerCase())) {
            return null;
        }

        const visualPrompt = (englishVisualPrompt && englishVisualPrompt.trim().length > 10)
            ? `${englishVisualPrompt.replace(/[^\w\s-,.]/g, '').trim()}, educational textbook style, clean white background, 2D scientific vector diagram, high contrast, sharp details, no blur`
            : `clear 2d educational textbook diagram of ${cleanQuery}, labeled science illustration, clean white background, simple vector art, high contrast, sharp details, for school exam, no blur`;

        const isHistoryOrHero = isHistoricalFigureOrPlace(cleanQuery, subjectContext);

        // 0. R2 Semantic Image Cache (isolated per-gugus bucket under private/image-cache/v1/*)
        // Saves AI image quota/credits & latency when teachers generate similar topics/subjects.
        // Automatically bypassed if excludeUrls rejects the cached variant (e.g., "Ganti Gambar").
        const cached = await readSemanticImageCache(this.storage, cleanQuery, subjectContext, excludeUrls);
        if (cached) {
            return {
                source: cached.source,
                provider: cached.provider,
                cached: true,
                url: cached.url,
                alt: fallbackAlt || cached.alt || cleanQuery,
                query: cleanQuery,
                creditName: cached.creditName,
                creditUrl: cached.creditUrl,
                unsplashId: `cache_${Date.now()}`
            };
        }

        // Jika pahlawan/tokoh sejarah/candi: utamakan foto arsip otentik Wikimedia agar wajah tokoh 100% akurat & tidak terdistorsi AI generatif
        if (isHistoryOrHero) {
            const wikiImg = await searchWikimediaImage(cleanQuery, excludeUrls);
            if (wikiImg) {
                const payload: UnsplashImagePayload = {
                    source: 'unsplash',
                    provider: 'wiki',
                    url: wikiImg.url,
                    alt: fallbackAlt || cleanQuery,
                    query: cleanQuery,
                    creditName: wikiImg.creditName,
                    creditUrl: 'https://commons.wikimedia.org',
                    unsplashId: `wiki_${Date.now()}`
                };
                await writeSemanticImageCache(this.storage, cleanQuery, subjectContext, payload);
                return payload;
            }
        }

        // 1. Prioritas Utama: Generasi AI Gambar aktif (ModelScope Z-Image-Turbo / Vultr Serverless sesuai priority)
        const aiImg = await this.generateAiStimulusImage(cleanQuery, visualPrompt, fallbackAlt, excludeUrls);
        if (aiImg) {
            await writeSemanticImageCache(this.storage, cleanQuery, subjectContext, aiImg);
            return aiImg;
        }

        // 2. Prioritas Kedua: Wikimedia Commons & Wikipedia (Foto/Diagram Otentik Resmi)
        const wikiImg = await searchWikimediaImage(cleanQuery, excludeUrls);
        if (wikiImg) {
            const payload: UnsplashImagePayload = {
                source: 'unsplash',
                provider: 'wiki',
                url: wikiImg.url,
                alt: fallbackAlt || cleanQuery,
                query: cleanQuery,
                creditName: wikiImg.creditName,
                creditUrl: 'https://commons.wikimedia.org',
                unsplashId: `wiki_${Date.now()}`
            };
            await writeSemanticImageCache(this.storage, cleanQuery, subjectContext, payload);
            return payload;
        }

        // Cloudflare FLUX & Unsplash dihapus — hasilnya sering tidak relevan untuk konteks pendidikan Indonesia.
        // Jika Vultr dan Wikimedia tidak menghasilkan gambar, lebih baik soal tanpa gambar daripada gambar kacau.
        return null;
    }
}
