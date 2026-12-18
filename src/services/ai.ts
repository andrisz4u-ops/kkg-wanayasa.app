import { GoogleGenerativeAI } from '@google/generative-ai';
import { decrypt, isEncrypted } from '../lib/crypto';
import { validateOutboundAiUrl, fetchNoRedirect } from '../lib/url-safety';

// ═══════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════

export interface DBProvider {
    id: number;
    name: string;
    slug: string;
    api_type: 'openai_compat' | 'anthropic' | 'gemini_sdk' | 'bedrock' | 'custom_proxy';
    base_url: string;
    model: string;
    api_key: string;            // Primary/first key
    api_keys?: string[];        // Multi-key pool for load-balancing
    key_count?: number;         // Total active keys in pool
    priority: number;
    is_active: boolean;
    max_tokens: number;
    temperature: number;
    extra_headers: Record<string, string>;
    extra_body: Record<string, any>;
    last_check_ok?: number;
    last_check_at?: string;
    last_check_ms?: number;
    total_tokens_used?: number;
    total_calls?: number;
}

export interface AIUsage {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
}

export interface AIResponse {
    content: string;
    provider: string;   // slug
    model: string;
    usage?: AIUsage;
    used_key_index?: number;
    total_keys_in_pool?: number;
}

export interface KeyCheckDetail {
    index: number;
    masked: string;
    status: 'live' | 'rate_limited' | 'invalid' | 'error';
    latency_ms?: number;
    http_code?: number;
    error?: string;
}

export interface CheckResult {
    ok: boolean;
    latency_ms: number;
    error?: string;
    valid_keys?: number;
    total_keys?: number;
    keys_detail?: KeyCheckDetail[];
}

// Subrequest timeouts:
// Default timeout untuk panggilan non-streaming biasa (85 detik — aman di bawah batas 100s Cloudflare Proxy 524)
const DEFAULT_SUBREQUEST_TIMEOUT_MS = 85000;

// Streaming timeout settings (Sliding Idle Timeout / berbasis aktivitas aliran data):
export const STREAM_INITIAL_TIMEOUT_MS = 60000;    // 60 detik batas waktu tunggu token pertama (TTFT fail-fast jika server antre/mati)
export const STREAM_REASONING_INITIAL_TIMEOUT_MS = 180000; // 180 detik batas waktu tunggu token pertama untuk model deep reasoning / high thinking
export const STREAM_IDLE_TIMEOUT_MS = 60000;       // 60 detik jeda maksimal tanpa adanya token/chunk baru (sliding saat AI aktif menulis)
export const STREAM_MAX_TOTAL_TIMEOUT_MS = 600000; // 10 menit batas pengaman global absolut

// Key Rotation & Cooldown State (In-Memory per Worker Instance)
const keyRotationIndexMap = new Map<string, number>();
const keyCooldownMap = new Map<string, number>();

// ═══════════════════════════════════════════════════════════════════
// Key Pool Parser Helper
// ═══════════════════════════════════════════════════════════════════

export function parseKeyPool(raw: string | null | undefined): string[] {
    if (!raw || typeof raw !== 'string') return [];
    const trimmed = raw.trim();
    if (!trimmed) return [];

    let keys: string[] = [];

    // Check if JSON array: ["key1", "key2"]
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
            const arr = JSON.parse(trimmed);
            if (Array.isArray(arr)) {
                keys = arr.map(k => String(k).trim()).filter(k => k.length > 0);
            }
        } catch {}
    }

    if (keys.length === 0) {
        // Split by newlines, carriage returns, or commas
        keys = trimmed
            .split(/[\r\n]+/)
            .map(k => k.trim())
            .filter(k => k.length > 0);
    }

    // Automatically deduplicate keys
    return Array.from(new Set(keys));
}

// ═══════════════════════════════════════════════════════════════════
// JSON repair helper
// ═══════════════════════════════════════════════════════════════════

function repairTruncatedJSON(str: string): string {
    const stack: string[] = [];
    let inString = false;
    let escaped = false;

    for (let i = 0; i < str.length; i++) {
        const ch = str[i];

        if (inString) {
            if (escaped) {
                escaped = false;
            } else if (ch === '\\') {
                escaped = true;
            } else if (ch === '"') {
                inString = false;
            }
            continue;
        }

        if (ch === '"') { inString = true; continue; }
        if (ch === '{') { stack.push('}'); continue; }
        if (ch === '[') { stack.push(']'); continue; }
        if (ch === '}' || ch === ']') { stack.pop(); continue; }
    }

    let result = str;
    if (inString) {
        if (escaped) result += '\\';
        result += '"';
    }
    result = result.replace(/,\s*$/, '');
    while (stack.length > 0) {
        result += stack.pop();
    }
    return result;
}

/** O(n) scanner escaping raw control characters (\n, \r, \t) inside JSON string literals without ReDoS. */
function escapeControlCharsInJsonStrings(str: string): string {
    let out = '';
    let inString = false;
    let escaped = false;
    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (inString) {
            if (escaped) {
                out += ch;
                escaped = false;
            } else if (ch === '\\') {
                out += ch;
                escaped = true;
            } else if (ch === '"') {
                out += ch;
                inString = false;
            } else if (ch === '\n') {
                out += '\\n';
            } else if (ch === '\r') {
                out += '\\r';
            } else if (ch === '\t') {
                out += '\\t';
            } else {
                out += ch;
            }
        } else {
            if (ch === '"') inString = true;
            out += ch;
        }
    }
    return out;
}

function isKeyRotatableError(errMsg: string): boolean {
    return /\b(?:401|402|403|429|529)\b|rate[_\s-]?limit|quota|unauthorized|forbidden|invalid_api_key/i.test(errMsg);
}

function getKeyCooldownMs(errMsg: string): number {
    if (/\b(?:401|403)\b|unauthorized|forbidden|invalid_api_key/i.test(errMsg)) {
        return 10 * 60 * 1000; // 10 menit cooldown untuk key mati / ditolak permanen
    }
    return 60 * 1000; // 60 detik untuk 429 / transient quota
}

function shouldFallbackStreamToNonStream(err: any): boolean {
    if (!err) return false;
    if (err.name === 'AbortError' || err.name === 'TimeoutError') return false;
    const msg = String(err?.message || err);
    if (isKeyRotatableError(msg)) return false;
    if (/timeout|timed out|aborted|dibatalkan/i.test(msg)) return false;
    return true;
}

function decodeBase64Utf8(b64: string): string {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
}

export function healTruncatedJsonArray(str: string): string | null {
    // If generation cut off in the middle of a list of questions/data items,
    // find the last completed child object '}'
    const lastObjectClose = str.lastIndexOf('}');
    if (lastObjectClose === -1 || lastObjectClose >= str.length - 2) return null;

    // Ensure there is an array '[' before this closing '}'
    const arrayOpen = str.lastIndexOf('[', lastObjectClose);
    if (arrayOpen === -1) return null;

    let candidate = str.substring(0, lastObjectClose + 1);
    candidate = candidate.replace(/,\s*$/, '');
    return repairTruncatedJSON(candidate);
}

// ═══════════════════════════════════════════════════════════════════
// System prompt shared across text generation
// ═══════════════════════════════════════════════════════════════════

const SYSTEM_PROMPT = `Anda adalah asisten ahli administrasi pendidikan Indonesia yang sangat berpengalaman dalam menyusun dokumen resmi untuk Kelompok Kerja Guru (KKG). Anda memahami format surat dinas pendidikan Indonesia, tata bahasa Indonesia yang baik dan benar, serta pedoman-pedoman dari Kementerian Pendidikan dan Kebudayaan. Selalu gunakan bahasa Indonesia yang formal, sopan, dan profesional. Jika model Anda menggunakan mode penalaran (reasoning/thinking), berpikir secara ringkas dan efisien tanpa pengulangan bertele-tele agar generasi selesai secara penuh tepat waktu. PENTING: Selalu selesaikan dokumen sampai bagian terakhir, jangan berhenti di tengah.`;

// ═══════════════════════════════════════════════════════════════════
// AIService — Enterprise DB-driven multi-provider with auto-failover,
// key pooling & round-robin load balancing, circuit breaker,
// token tracking, and subrequest timeouts
// ═══════════════════════════════════════════════════════════════════

export class AIService {
    private providers: DBProvider[] = [];
    private env: any;
    private db?: D1Database;
    private abortSignal?: AbortSignal;
    private streamReset?: () => void | Promise<void>;
    private executionCtx?: { waitUntil?: (promise: Promise<unknown>) => void };

    setAbortSignal(signal: AbortSignal, onReset?: () => void | Promise<void>) {
        this.abortSignal = signal;
        this.streamReset = onReset;
        return this;
    }

    setExecutionContext(ctx?: { waitUntil?: (promise: Promise<unknown>) => void } | null) {
        if (ctx && typeof ctx.waitUntil === 'function') {
            this.executionCtx = ctx;
        }
        return this;
    }

    private runBackground(promise: Promise<unknown>) {
        const safe = promise.catch(() => {});
        try {
            if (this.executionCtx?.waitUntil) {
                this.executionCtx.waitUntil(safe);
            }
        } catch {
            // Outside Cloudflare runtime (e.g. unit tests) executionCtx may throw
        }
    }

    private requestSignal(signal?: AbortSignal) {
        return this.abortSignal && signal ? AbortSignal.any([this.abortSignal, signal]) : this.abortSignal || signal;
    }

    private async resetStream() {
        this.abortSignal?.throwIfAborted();
        await this.streamReset?.();
    }

    constructor(env?: any) {
        this.env = env || {};
    }

    /**
     * Load active providers from D1 database, sorted by priority ASC.
     * Transparently decrypts at-rest encrypted API keys and parses key pools.
     */
    async loadProviders(db: D1Database): Promise<void> {
        this.db = db;
        const result = await db.prepare(
            `SELECT * FROM ai_providers WHERE is_active = 1 AND COALESCE(capability, 'text') != 'image' ORDER BY priority ASC`
        ).all();

        const loaded: DBProvider[] = [];

        for (const row of (result.results || []) as any[]) {
            let key = row.api_key || '';

            // Decrypt key if stored with AES-GCM encryption
            if (key && isEncrypted(key)) {
                key = await decrypt(key, this.env);
            }

            // Parse key pool (supports single string, newline-separated list, or JSON array)
            let keys = parseKeyPool(key);
            if (keys.length === 0) {
                const envKey = this.resolveEnvKey({ slug: row.slug, api_type: row.api_type } as any);
                if (envKey) keys = parseKeyPool(envKey);
            }

            loaded.push({
                id: row.id,
                name: row.name,
                slug: row.slug,
                api_type: row.api_type,
                base_url: row.base_url,
                model: row.model,
                api_key: keys[0] || '',
                api_keys: keys,
                key_count: keys.length,
                priority: row.priority,
                is_active: !!row.is_active,
                max_tokens: row.max_tokens || 8192,
                temperature: row.temperature ?? 0.7,
                extra_headers: safeParse(row.extra_headers),
                extra_body: safeParse(row.extra_body),
                last_check_ok: row.last_check_ok,
                last_check_at: row.last_check_at,
                last_check_ms: row.last_check_ms,
                total_tokens_used: row.total_tokens_used || 0,
                total_calls: row.total_calls || 0,
            });
        }

        this.providers = loaded;
    }

    /**
     * Try to resolve an API key from environment variables based on the provider.
     */
    private resolveEnvKey(p: { slug: string; api_type: string }): string {
        if (!this.env) return '';
        const slug = p.slug.toLowerCase();
        if (slug.includes('gemini') || slug.includes('vertex')) return this.env.GEMINI_API_KEY || this.env.VERTEX_API_KEY || '';
        if (slug.includes('mistral')) return this.env.MISTRAL_API_KEY || '';
        if (slug.includes('claude') || slug.includes('anthropic')) return this.env.ANTHROPIC_API_KEY || '';
        if (slug.includes('bedrock')) return this.env.BEDROCK_API_KEY || '';
        if (slug.includes('glm') || slug.includes('z_ai') || slug.includes('zhipu')) return this.env.Z_AI_API_KEY || '';
        if (p.api_type === 'custom_proxy') return this.env.AI_BACKEND_KEY || '';
        return '';
    }

    /**
     * Get the list of loaded providers.
     */
    getProviders(): DBProvider[] {
        return this.providers;
    }

    /**
     * Find a provider by slug or partial match.
     */
    getProviderBySlug(slug: string): DBProvider | undefined {
        if (!slug) return undefined;
        let found = this.providers.find(p => p.slug === slug);
        if (found) return found;

        found = this.providers.find(p => p.slug.startsWith(slug) || slug.startsWith(p.slug));
        if (found) return found;

        const lower = slug.toLowerCase();
        return this.providers.find(p => p.name.toLowerCase().includes(lower) || p.model.toLowerCase().includes(lower));
    }

    // ─── parseAIJson (Battle-tested 7-layer repair) ───────────────

    public parseAIJson(content: string, aiMeta?: any): any {
        let clean = content.trim();

        // ── Layer 1: Strip thinking blocks & markdown code fences
        clean = clean.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
        clean = clean.replace(/<thought>[\s\S]*?<\/thought>/gi, '').trim();
        clean = clean.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '').trim();

        // Handle unclosed thinking blocks (e.g. if generation was cut off mid-thought or proxy dropped closing tag)
        if (clean.includes('<think>')) {
            const thinkIdx = clean.indexOf('<think>');
            const afterThink = clean.substring(thinkIdx);
            const firstBraceAfter = afterThink.indexOf('{');
            if (firstBraceAfter !== -1) {
                clean = clean.substring(0, thinkIdx) + ' ' + afterThink.substring(firstBraceAfter);
            } else {
                clean = clean.substring(0, thinkIdx).trim();
            }
        }
        if (clean.includes('<thought>')) {
            const thoughtIdx = clean.indexOf('<thought>');
            const afterThought = clean.substring(thoughtIdx);
            const firstBraceAfter = afterThought.indexOf('{');
            if (firstBraceAfter !== -1) {
                clean = clean.substring(0, thoughtIdx) + ' ' + afterThought.substring(firstBraceAfter);
            } else {
                clean = clean.substring(0, thoughtIdx).trim();
            }
        }

        clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();

        // ── Layer 2: Extract between first { and last }
        const firstBrace = clean.indexOf('{');
        const lastBrace = clean.lastIndexOf('}');

        if (firstBrace === -1) {
            console.error('No JSON object found in response:', clean.substring(0, 500));
            throw new Error('Respons AI tidak mengandung JSON. Coba generate ulang.');
        }

        if (lastBrace !== -1 && lastBrace > firstBrace) {
            clean = clean.substring(firstBrace, lastBrace + 1);
        } else {
            clean = clean.substring(firstBrace);
        }

        const attachMeta = (parsed: any) => {
            if (aiMeta && typeof parsed === 'object' && parsed !== null) {
                parsed._ai_meta = aiMeta;
            }
            return parsed;
        };

        let parseErrors: string[] = [];

        // ── Layer 3: Direct parse
        try {
            return attachMeta(JSON.parse(clean));
        } catch (e: any) {
            parseErrors.push(`Layer 3 (Direct): ${e.message}`);
        }

        // ── Layer 4: O(n) escape unescaped newlines/tabs inside ALL JSON string values (objects & arrays)
        try {
            const cleaned = escapeControlCharsInJsonStrings(clean);
            return attachMeta(JSON.parse(cleaned));
        } catch (e: any) {
            parseErrors.push(`Layer 4 (Newlines O(n)): ${e.message}`);
        }

        // ── Layer 5: Fix trailing commas
        try {
            const trailingFixed = clean.replace(/,\s*([}\]])/g, '$1');
            return attachMeta(JSON.parse(trailingFixed));
        } catch (e: any) {
            parseErrors.push(`Layer 5 (Trailing commas): ${e.message}`);
        }

        // ── Layer 6: Truncated JSON repair (balance brackets)
        try {
            const repaired = repairTruncatedJSON(clean);
            const trailingFixed = repaired.replace(/,\s*([}\]])/g, '$1');
            return attachMeta(JSON.parse(trailingFixed));
        } catch (e: any) {
            parseErrors.push(`Layer 6 (Truncated repair): ${e.message}`);
        }

        // ── Layer 6b: Smart Array Truncation Recovery (salvage completed questions/items)
        try {
            const healed = healTruncatedJsonArray(clean);
            if (healed) {
                const trailingFixed = healed.replace(/,\s*([}\]])/g, '$1');
                return attachMeta(JSON.parse(trailingFixed));
            }
        } catch (e: any) {
            parseErrors.push(`Layer 6b (Smart Array Recovery): ${e.message}`);
        }

        // ── Layer 7: Combined control-char escaping + truncation repair + trailing-comma cleanup
        try {
            const normalized = escapeControlCharsInJsonStrings(clean);
            const repaired = repairTruncatedJSON(normalized).replace(/,\s*([}\]])/g, '$1');
            return attachMeta(JSON.parse(repaired));
        } catch (e: any) {
            parseErrors.push(`Layer 7 (Combined Repair): ${e.message}`);
        }

        console.error('All 7 JSON parse layers failed.');
        console.error('Parse errors:', parseErrors);
        console.error(`Raw content length: ${content.length} chars, first 500:`, content.substring(0, 500));
        console.error(`Raw content last 500:`, content.substring(Math.max(0, content.length - 500)));
        
        // Layer 8: Last resort — try to find ANY valid JSON object in the content
        // (useful when model mixes reasoning text with JSON output in the same content stream)
        try {
            const jsonBlocks = content.match(/\{[\s\S]*?"(?:pg|isian|uraian|soal|data|no|identifikasi|desain|pertemuan|slides|semesters|metadata|judul|bab_1|bab1)"[\s\S]*?\}(?=\s*$|\s*[^,\w])/g);
            if (jsonBlocks && jsonBlocks.length > 0) {
                const longest = jsonBlocks.reduce((a, b) => a.length >= b.length ? a : b, '');
                const repaired = repairTruncatedJSON(longest).replace(/,\s*([}\]])/g, '$1');
                const parsed = JSON.parse(repaired);
                console.log(`[AI-JSON] Layer 8 (Last Resort): Recovered JSON (${repaired.length} chars) from mixed content.`);
                return attachMeta(parsed);
            }
        } catch (e: any) {
            parseErrors.push(`Layer 8 (Last Resort Extract): ${e.message}`);
        }
        
        throw new Error(`Gagal memproses format JSON dari AI (${content.length} chars). Silakan coba lagi.`);
    }

    // ─── generateJSON ─────────────────────────────────────────────

    async generateJSON(prompt: string, preferredSlug?: string): Promise<any> {
        const jsonPrompt = `${prompt}

CRITICAL JSON RULES:
1. Output MUST be pure valid JSON - no markdown, no code blocks, no explanation text
2. All string values must properly escape: quotes with \\", newlines with \\n, tabs with \\t
3. Do NOT truncate the output - complete the ENTIRE JSON structure
4. Every opened { must have a closing }, every [ must have a ]
5. No trailing commas before } or ]`;

        let result = await this.generateText(jsonPrompt, preferredSlug, true);

        const aiMeta: any = {
            provider: result.provider,
            model: result.model,
            usage: result.usage,
            finish_reason: (result as any).finish_reason,
            used_key_index: result.used_key_index,
            total_keys_in_pool: result.total_keys_in_pool,
        };
        if ((result as any).failover_from) {
            aiMeta.failover_from = (result as any).failover_from;
            aiMeta.failover_errors = (result as any).failover_errors;
        }
        console.log(`[AI] Request processed by: ${aiMeta.provider} (${aiMeta.model})${aiMeta.total_keys_in_pool > 1 ? ` [Key Pool: #${aiMeta.used_key_index + 1}/${aiMeta.total_keys_in_pool}]` : ''}${aiMeta.failover_from ? ` [FAILOVER from ${aiMeta.failover_from}]` : ''}`);

        return this.parseAIJson(result.content, aiMeta);
    }

    // ─── generateJSONStream (Live Token Output with JSON Validation) ─

    async generateJSONStream(prompt: string, preferredSlug?: string, onToken?: (token: string) => void): Promise<any> {
        const jsonPrompt = `${prompt}

CRITICAL JSON RULES:
1. Output MUST be pure valid JSON - no markdown, no code blocks, no explanation text
2. All string values must properly escape: quotes with \\", newlines with \\n, tabs with \\t
3. Do NOT truncate the output - complete the ENTIRE JSON structure
4. Every opened { must have a closing }, every [ must have a ]
5. No trailing commas before } or ]`;

        let result = await this.generateTextStream(jsonPrompt, preferredSlug, true, onToken);

        const aiMeta: any = {
            provider: result.provider,
            model: result.model,
            usage: result.usage,
            finish_reason: (result as any).finish_reason,
            used_key_index: result.used_key_index,
            total_keys_in_pool: result.total_keys_in_pool,
        };
        if ((result as any).failover_from) {
            aiMeta.failover_from = (result as any).failover_from;
            aiMeta.failover_errors = (result as any).failover_errors;
        }
        console.log(`[AI-STREAM] Request completed by: ${aiMeta.provider} (${aiMeta.model})${aiMeta.total_keys_in_pool > 1 ? ` [Key Pool: #${aiMeta.used_key_index + 1}/${aiMeta.total_keys_in_pool}]` : ''}${aiMeta.failover_from ? ` [FAILOVER from ${aiMeta.failover_from}]` : ''}`);

        return this.parseAIJson(result.content, aiMeta);
    }

    // ─── generateText (Auto-Failover with Circuit Breaker) ─────────

    async generateText(prompt: string, preferredSlug?: string, jsonMode = false): Promise<AIResponse> {
        if (this.providers.length === 0) {
            throw new Error('Tidak ada provider AI aktif yang terdaftar di sistem. Hubungi administrator.');
        }

        // If user specifically requested a chosen provider (e.g. Mistral, Gemini, etc.), lock strictly to it (Intra-Provider Key Pool only)
        if (preferredSlug) {
            const specificProvider = this.getProviderBySlug(preferredSlug);
            if (specificProvider) {
                try {
                    const response = await this.callProvider(specificProvider, prompt, jsonMode);

                    if (specificProvider.last_check_ok !== 1) {
                        this.runBackground(this.recordRuntimeHealth(specificProvider, true));
                    }

                    // Asynchronously record token usage in background
                    if (response.usage?.total_tokens && this.db) {
                        this.runBackground(this.recordUsage(specificProvider.id, response.usage.total_tokens));
                    }

                    return response;
                } catch (err: any) {
                    const errMsg = err?.message || String(err);
                    this.runBackground(this.recordRuntimeHealth(specificProvider, false, errMsg));
                    console.error(`[AI-LOCKED] Provider "${specificProvider.name}" (${specificProvider.slug}) failed:`, errMsg);
                    throw new Error(`Provider "${specificProvider.name}" tidak dapat merespons: ${errMsg}. Silakan ganti model AI yang lain di menu pilihan AI Engine.`);
                }
            }
        }

        // If no specific provider was requested, use the prioritized failover chain
        const ordered = this.buildProviderOrder(preferredSlug);
        const failoverLog: string[] = [];
        let previousFailedSlug: string | undefined;

        for (let i = 0; i < ordered.length; i++) {
            const provider = ordered[i];
            try {
                const response = await this.callProvider(provider, prompt, jsonMode);

                if (i > 0) {
                    (response as any).failover_from = previousFailedSlug;
                    (response as any).failover_errors = failoverLog;
                }

                if (provider.last_check_ok !== 1) {
                    this.runBackground(this.recordRuntimeHealth(provider, true));
                }

                // Asynchronously record token usage in background
                if (response.usage?.total_tokens && this.db) {
                    this.runBackground(this.recordUsage(provider.id, response.usage.total_tokens));
                }

                return response;
            } catch (e: any) {
                const errMsg = e?.message || String(e);
                console.error(`[AI-FAILOVER] ${provider.slug} FAILED:`, errMsg);
                this.runBackground(this.recordRuntimeHealth(provider, false, errMsg));
                failoverLog.push(`${provider.slug}: ${errMsg.substring(0, 200)}`);
                previousFailedSlug = provider.slug;
            }
        }

        throw new Error(`Semua provider AI gagal dipanggil. Detail: ${failoverLog.join(' | ')}`);
    }

    // ─── generateTextStream (Streaming with Auto-Failover) ─────────

    async generateTextStream(prompt: string, preferredSlug?: string, jsonMode = false, onToken?: (token: string) => void): Promise<AIResponse> {
        if (this.providers.length === 0) {
            throw new Error('Tidak ada provider AI aktif yang terdaftar di sistem. Hubungi administrator.');
        }

        if (preferredSlug) {
            const specificProvider = this.getProviderBySlug(preferredSlug);
            if (specificProvider) {
                try {
                    const response = await this.callProviderStream(specificProvider, prompt, jsonMode, onToken);
                    if (specificProvider.last_check_ok !== 1) {
                        this.runBackground(this.recordRuntimeHealth(specificProvider, true));
                    }
                    if (response.usage?.total_tokens && this.db) {
                        this.runBackground(this.recordUsage(specificProvider.id, response.usage.total_tokens));
                    }
                    return response;
                } catch (err: any) {
                    const errMsg = err?.message || String(err);
                    this.abortSignal?.throwIfAborted();
                    this.runBackground(this.recordRuntimeHealth(specificProvider, false, errMsg));
                    console.error(`[AI-LOCKED] Provider "${specificProvider.name}" (${specificProvider.slug}) failed in stream:`, errMsg);
                    throw new Error(`Provider "${specificProvider.name}" tidak dapat merespons: ${errMsg}. Silakan ganti model AI yang lain di menu pilihan AI Engine.`);
                }
            }
        }

        const ordered = this.buildProviderOrder(preferredSlug);
        const failoverLog: string[] = [];
        let previousFailedSlug: string | undefined;

        for (let i = 0; i < ordered.length; i++) {
            const provider = ordered[i];
            try {
                const response = await this.callProviderStream(provider, prompt, jsonMode, onToken);

                if (i > 0) {
                    (response as any).failover_from = previousFailedSlug;
                    (response as any).failover_errors = failoverLog;
                }

                if (provider.last_check_ok !== 1) {
                    this.runBackground(this.recordRuntimeHealth(provider, true));
                }

                if (response.usage?.total_tokens && this.db) {
                    this.runBackground(this.recordUsage(provider.id, response.usage.total_tokens));
                }

                return response;
            } catch (e: any) {
                const errMsg = e?.message || String(e);
                this.abortSignal?.throwIfAborted();
                await this.resetStream();
                console.error(`[AI-FAILOVER] ${provider.slug} FAILED in stream:`, errMsg);
                this.runBackground(this.recordRuntimeHealth(provider, false, errMsg));
                failoverLog.push(`${provider.slug}: ${errMsg.substring(0, 200)}`);
                previousFailedSlug = provider.slug;
            }
        }

        throw new Error(`Semua provider AI gagal dipanggil. Detail: ${failoverLog.join(' | ')}`);
    }

    private assertSafeEndpoint(url: string): void {
        const check = validateOutboundAiUrl(url, this.env as any);
        if (!check.ok) {
            throw new Error(`Endpoint AI ditolak oleh kebijakan keamanan: ${check.reason}`);
        }
    }

    private resolveBedrockRegion(p: DBProvider): string {
        const raw = String(p.extra_body?.region || this.env?.BEDROCK_REGION || 'us-east-1').trim();
        if (!/^[a-z]{2}(?:-[a-z]+)+-\d$/i.test(raw)) {
            throw new Error('Konfigurasi region AWS Bedrock tidak valid');
        }
        return raw.toLowerCase();
    }

    /**
     * Persist runtime failure/recovery so the 10-minute Circuit Breaker
     * actively demotes failing providers across requests and isolates.
     */
    private async recordRuntimeHealth(provider: DBProvider, ok: boolean, errorMsg?: string): Promise<void> {
        const nextStatus = ok ? 1 : -1;
        const nowIso = new Date().toISOString();
        const prevStatus = provider.last_check_ok;
        const normalizedPrev = provider.last_check_at
            ? (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(provider.last_check_at)
                ? provider.last_check_at.replace(' ', 'T') + 'Z'
                : provider.last_check_at)
            : '';
        const prevAtMs = normalizedPrev ? new Date(normalizedPrev).getTime() : 0;
        const throttled = prevStatus === nextStatus && prevAtMs > 0 && (Date.now() - prevAtMs) < 30_000;

        provider.last_check_ok = nextStatus;
        provider.last_check_at = nowIso;

        if (!this.db || !provider.id || throttled) return;
        const truncatedError = ok ? null : String(errorMsg || 'Runtime error').slice(0, 500);
        try {
            await this.db.prepare(
                'UPDATE ai_providers SET last_check_ok = ?, last_check_at = ?, last_error = ? WHERE id = ?'
            ).bind(nextStatus, nowIso, truncatedError, provider.id).run();
        } catch {
            // Non-fatal: runtime circuit breaker stays active in-memory
        }
    }

    /**
     * Build ordered provider list with Circuit Breaker.
     * Healthy providers are prioritized over recently failed ones.
     */
    private buildProviderOrder(preferredSlug?: string): DBProvider[] {
        const now = Date.now();
        const TEN_MINUTES_MS = 10 * 60 * 1000;

        // Partition into healthy vs recently failed (Circuit Breaker)
        const isHealthy = (p: DBProvider) => {
            if (p.last_check_ok === -1 && p.last_check_at) {
                const rawTs = String(p.last_check_at).trim();
                const isoTs = rawTs.includes('T') || rawTs.endsWith('Z') ? rawTs : rawTs.replace(' ', 'T') + 'Z';
                const checkTime = new Date(isoTs).getTime();
                if (now - checkTime < TEN_MINUTES_MS) {
                    return false; // Still within penalty cooldown
                }
            }
            return true;
        };

        const healthy = this.providers.filter(isHealthy);
        const penalized = this.providers.filter(p => !isHealthy(p));

        const baseList = [...healthy, ...penalized];

        if (!preferredSlug) return baseList;

        const preferred = this.providers.find(p => p.slug === preferredSlug);
        const rest = baseList.filter(p => p.slug !== preferredSlug);

        if (preferred) {
            return [preferred, ...rest];
        }
        return baseList;
    }

    /**
     * Asynchronously record usage counters in D1
     */
    private async recordUsage(providerId: number, tokens: number): Promise<void> {
        if (!this.db || !providerId) return;
        try {
            await this.db.prepare(
                `UPDATE ai_providers SET total_tokens_used = total_tokens_used + ?, total_calls = total_calls + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
            ).bind(tokens, providerId).run();
        } catch (e) {
            console.warn('[AI-METRICS] Could not update usage metrics:', e);
        }
    }

    // ─── Provider Dispatcher (with Key Pooling & Round-Robin Rotation) ─

    private async callProvider(provider: DBProvider, prompt: string, jsonMode: boolean, timeoutMs: number = DEFAULT_SUBREQUEST_TIMEOUT_MS): Promise<AIResponse> {
        this.abortSignal?.throwIfAborted();
        const keys = (provider.api_keys && provider.api_keys.length > 0)
            ? provider.api_keys
            : (provider.api_key ? [provider.api_key] : []);

        if (keys.length === 0 && provider.api_type !== 'custom_proxy') {
            throw new Error(`API key tidak tersedia untuk provider "${provider.name}".`);
        }

        if (provider.api_type === 'custom_proxy') {
            return this.callCustomProxy(provider, prompt, jsonMode, timeoutMs);
        }

        const keyCount = keys.length;
        let startIndex = keyRotationIndexMap.get(provider.slug);
        if (startIndex === undefined || startIndex >= keyCount) {
            // Randomize starting index on initial request / cold start to distribute traffic across multi-region isolates
            startIndex = Math.floor(Math.random() * keyCount);
        }

        const now = Date.now();
        const keyErrors: string[] = [];

        // Try keys in round-robin sequence with fallback to next key on 429/402/401
        for (let attempt = 0; attempt < keyCount; attempt++) {
            const currentIndex = (startIndex + attempt) % keyCount;
            const currentKey = keys[currentIndex];
            const cooldownKey = `${provider.slug}:${currentIndex}`;
            const cooldownUntil = keyCooldownMap.get(cooldownKey) || 0;

            // If key is on cooldown, skip it unless it is the only key or all are in cooldown
            if (keyCount > 1 && cooldownUntil > now && attempt < keyCount - 1) {
                continue;
            }

            const pWithKey: DBProvider = {
                ...provider,
                api_key: currentKey,
            };

            try {
                let res: AIResponse;
                switch (provider.api_type) {
                    case 'openai_compat':
                        res = await this.callOpenAICompat(pWithKey, prompt, jsonMode, timeoutMs);
                        break;
                    case 'anthropic':
                        res = await this.callAnthropic(pWithKey, prompt, jsonMode, timeoutMs);
                        break;
                    case 'gemini_sdk':
                        res = await this.callGeminiSDK(pWithKey, prompt, jsonMode, timeoutMs);
                        break;
                    case 'bedrock':
                        res = await this.callBedrock(pWithKey, prompt, jsonMode, timeoutMs);
                        break;
                    default:
                        throw new Error(`Tipe API tidak dikenal: ${provider.api_type}`);
                }

                // Success! Update round-robin index to next key for the subsequent request
                keyRotationIndexMap.set(provider.slug, (currentIndex + 1) % keyCount);
                keyCooldownMap.delete(cooldownKey);

                res.used_key_index = currentIndex;
                res.total_keys_in_pool = keyCount;
                return res;
            } catch (err: any) {
                const errMsg = err?.message || String(err);
                this.abortSignal?.throwIfAborted();
                keyErrors.push(`Key #${currentIndex + 1}: ${errMsg.substring(0, 150)}`);

                // Check for rate limits (429), quota limits (402/529), or invalid/forbidden key (401/403)
                const isRotatableError = isKeyRotatableError(errMsg);

                if (isRotatableError && keyCount > 1) {
                    keyCooldownMap.set(cooldownKey, now + getKeyCooldownMs(errMsg));
                    console.warn(`[AI-KEY-POOL] ${provider.slug} key #${currentIndex + 1} hit rate limit / error (${errMsg.substring(0, 100)}). Auto-rotating to next key in pool...`);
                    continue; // Try next key in pool immediately
                }

                // If not a rotatable error or only 1 key, rethrow to failover to next provider
                throw err;
            }
        }

        throw new Error(`${provider.name} (Semua ${keyCount} key di pool gagal): ${keyErrors.join(' | ')}`);
    }

    // ─── Provider Stream Dispatcher (Key Pooling & Round-Robin) ───

    private async callProviderStream(provider: DBProvider, prompt: string, jsonMode: boolean, onToken?: (token: string) => void, timeoutMs: number = 300000): Promise<AIResponse> {
        this.abortSignal?.throwIfAborted();
        const keys = (provider.api_keys && provider.api_keys.length > 0)
            ? provider.api_keys
            : (provider.api_key ? [provider.api_key] : []);

        if (keys.length === 0 && provider.api_type !== 'custom_proxy') {
            throw new Error(`API key tidak tersedia untuk provider "${provider.name}".`);
        }

        if (provider.api_type === 'custom_proxy') {
            const res = await this.callCustomProxy(provider, prompt, jsonMode, timeoutMs);
            if (onToken && res.content) {
                onToken(res.content);
            }
            return res;
        }

        const keyCount = keys.length;
        let startIndex = keyRotationIndexMap.get(provider.slug);
        if (startIndex === undefined || startIndex >= keyCount) {
            startIndex = Math.floor(Math.random() * keyCount);
        }

        const now = Date.now();
        const keyErrors: string[] = [];

        for (let attempt = 0; attempt < keyCount; attempt++) {
            const currentIndex = (startIndex + attempt) % keyCount;
            const currentKey = keys[currentIndex];
            const cooldownKey = `${provider.slug}:${currentIndex}`;
            const cooldownUntil = keyCooldownMap.get(cooldownKey) || 0;

            if (keyCount > 1 && cooldownUntil > now && attempt < keyCount - 1) {
                continue;
            }

            const pWithKey: DBProvider = {
                ...provider,
                api_key: currentKey,
            };

            try {
                let res: AIResponse;
                switch (provider.api_type) {
                    case 'openai_compat':
                        try {
                            res = await this.callOpenAICompatStream(pWithKey, prompt, jsonMode, onToken);
                        } catch (streamErr: any) {
                            if (!shouldFallbackStreamToNonStream(streamErr)) throw streamErr;
                            await this.resetStream();
                            console.warn(`[AI-STREAM] Streaming failed for ${provider.name} (${provider.slug}): "${streamErr.message}". Otomatis fallback ke non-streaming call...`);
                            res = await this.callOpenAICompat(pWithKey, prompt, jsonMode, Math.min(timeoutMs, DEFAULT_SUBREQUEST_TIMEOUT_MS));
                            if (onToken && res.content) {
                                onToken(res.content);
                            }
                        }
                        break;
                    case 'gemini_sdk':
                        try {
                            res = await this.callGeminiSDKStream(pWithKey, prompt, jsonMode, onToken);
                        } catch (streamErr: any) {
                            if (!shouldFallbackStreamToNonStream(streamErr)) throw streamErr;
                            await this.resetStream();
                            console.warn(`[AI-STREAM] Gemini streaming failed: "${streamErr.message}". Otomatis fallback ke non-streaming call...`);
                            res = await this.callGeminiSDK(pWithKey, prompt, jsonMode, Math.min(timeoutMs, DEFAULT_SUBREQUEST_TIMEOUT_MS));
                            if (onToken && res.content) {
                                onToken(res.content);
                            }
                        }
                        break;
                    case 'anthropic': {
                        try {
                            res = await this.callAnthropicStream(pWithKey, prompt, jsonMode, onToken);
                        } catch (streamErr: any) {
                            if (!shouldFallbackStreamToNonStream(streamErr)) throw streamErr;
                            await this.resetStream();
                            console.warn(`[AI-STREAM] Anthropic streaming failed: "${streamErr.message}". Otomatis fallback ke non-streaming call...`);
                            res = await this.callAnthropic(pWithKey, prompt, jsonMode, Math.min(timeoutMs, DEFAULT_SUBREQUEST_TIMEOUT_MS));
                            if (onToken && res.content) {
                                onToken(res.content);
                            }
                        }
                        break;
                    }
                    case 'bedrock': {
                        try {
                            res = await this.callBedrockStream(pWithKey, prompt, jsonMode, onToken);
                        } catch (streamErr: any) {
                            if (!shouldFallbackStreamToNonStream(streamErr)) throw streamErr;
                            await this.resetStream();
                            console.warn(`[AI-STREAM] Bedrock streaming failed: "${streamErr.message}". Otomatis fallback ke non-streaming call...`);
                            res = await this.callBedrock(pWithKey, prompt, jsonMode, Math.min(timeoutMs, DEFAULT_SUBREQUEST_TIMEOUT_MS));
                            if (onToken && res.content) {
                                onToken(res.content);
                            }
                        }
                        break;
                    }
                    default: {
                        res = await this.callProvider(pWithKey, prompt, jsonMode, timeoutMs);
                        if (onToken && res.content) {
                            onToken(res.content);
                        }
                        break;
                    }
                }

                keyRotationIndexMap.set(provider.slug, (currentIndex + 1) % keyCount);
                keyCooldownMap.delete(cooldownKey);

                res.used_key_index = currentIndex;
                res.total_keys_in_pool = keyCount;
                return res;
            } catch (err: any) {
                const errMsg = err?.message || String(err);
                this.abortSignal?.throwIfAborted();
                keyErrors.push(`Key #${currentIndex + 1}: ${errMsg.substring(0, 150)}`);

                const isRotatableError = isKeyRotatableError(errMsg);

                if (isRotatableError && keyCount > 1) {
                    keyCooldownMap.set(cooldownKey, now + getKeyCooldownMs(errMsg));
                    console.warn(`[AI-KEY-POOL] ${provider.slug} key #${currentIndex + 1} hit rate limit in stream. Auto-rotating to next key in pool...`);
                    continue;
                }

                throw err;
            }
        }

        throw new Error(`${provider.name} (Semua ${keyCount} key di pool gagal): ${keyErrors.join(' | ')}`);
    }

    // ─── OpenAI Compatible Stream (Sliding Idle Timeout) ──────────

    private async callOpenAICompatStream(p: DBProvider, prompt: string, jsonMode: boolean, onToken?: (token: string) => void): Promise<AIResponse> {
        const url = `${p.base_url.replace(/\/+$/, '')}/chat/completions`;
        const extraBody = (p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body)) ? p.extra_body : {};
        const hasReasoningEffort = !!extraBody.reasoning_effort || !!extraBody.thinking || !!extraBody.reasoning;
        const isReasoningModel = p.model.startsWith('o1') || p.model.startsWith('o3') || 
                                 p.model.toLowerCase().includes('reasoner') || 
                                 p.model.toLowerCase().includes('r1') || 
                                 p.model.toLowerCase().includes('qwq') ||
                                 p.model.toLowerCase().includes('deepseek-v4') ||
                                 p.model.toLowerCase().includes('reasoning') ||
                                 hasReasoningEffort;

        const isTestPing = p.max_tokens <= 32;
        const messages = isTestPing
            ? [{ role: 'user', content: prompt }]
            : (isReasoningModel
                ? [{ role: 'user', content: SYSTEM_PROMPT + '\n\n' + prompt }]
                : [
                    { role: 'system', content: SYSTEM_PROMPT },
                    { role: 'user', content: prompt }
                  ]);

        const body: any = {
            model: p.model,
            stream: true,
            messages,
            ...extraBody,
        };

        if (isReasoningModel) {
            const tokenLimit = Math.max(p.max_tokens || 16384, 16384);
            body.max_completion_tokens = tokenLimit;
            if (!p.model.startsWith('o1') && !p.model.startsWith('o3')) {
                body.max_tokens = tokenLimit;
            }
            if (body.include_reasoning === undefined) {
                body.include_reasoning = true;
            }
            // OpenAI o1/o3 melarang parameter temperature
            if (!p.model.startsWith('o1') && !p.model.startsWith('o3')) {
                // Untuk DeepSeek/Qwen reasoning, temperature < 0.6 menyebabkan looping repetitif pada pemikiran
                body.temperature = Math.max(0.6, p.temperature || 0.6);
            }
        } else {
            body.temperature = p.temperature;
            body.max_tokens = p.max_tokens;
            if (jsonMode) {
                body.response_format = { type: 'json_object' };
            }
        }

        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${p.api_key}`,
            ...(p.extra_headers && typeof p.extra_headers === 'object' && !Array.isArray(p.extra_headers) ? p.extra_headers : {}),
        };

        // Smart proxy headers fallback for OpenRouter, xKiro, etc.
        const isProxyStream = (p.base_url && (p.base_url.includes('openrouter.ai') || p.base_url.includes('xkiro.com'))) ||
                              (p.slug && (p.slug.includes('xkiro') || p.slug.includes('openrouter')));
        if (isProxyStream) {
            if (!headers['HTTP-Referer'] && this.env.APP_URL) headers['HTTP-Referer'] = this.env.APP_URL;
            if (!headers['X-Title']) headers['X-Title'] = this.env.APP_NAME || 'RuangKKG';
        }

        const controller = new AbortController();
        let initialTimer: any = null;
        let idleTimer: any = null;
        let maxTotalTimer: any = null;

        const initialTimeoutMs = (isReasoningModel || hasReasoningEffort)
            ? Math.max(STREAM_INITIAL_TIMEOUT_MS, STREAM_REASONING_INITIAL_TIMEOUT_MS)
            : STREAM_INITIAL_TIMEOUT_MS;

        // 1. Timer awal: batas menunggu token pertama dari server (TTFT fail-fast)
        initialTimer = setTimeout(() => {
            controller.abort(new Error(`Timeout: Provider "${p.name}" (${p.slug}) tidak memberikan token pertama dalam waktu ${initialTimeoutMs / 1000} detik. Server provider kemungkinan sedang antre atau tidak merespons.`));
        }, initialTimeoutMs);

        // 2. Batas pengaman absolut (10 menit) untuk mencegah infinite loop
        maxTotalTimer = setTimeout(() => {
            controller.abort(new Error(`Timeout: Batas waktu maksimal generasi (${STREAM_MAX_TOTAL_TIMEOUT_MS / 60000} menit) terlampaui.`));
        }, STREAM_MAX_TOTAL_TIMEOUT_MS);

        const idleTimeoutMs = (isReasoningModel || hasReasoningEffort)
            ? Math.max(STREAM_IDLE_TIMEOUT_MS, 90000)
            : STREAM_IDLE_TIMEOUT_MS;

        // 3. Sliding Idle Timer: di-reset HANYA saat ada token teks/reasoning baru masuk
        const resetIdleTimer = () => {
            if (initialTimer) {
                clearTimeout(initialTimer);
                initialTimer = null;
            }
            if (idleTimer) {
                clearTimeout(idleTimer);
            }
            idleTimer = setTimeout(() => {
                controller.abort(new Error(`Timeout: Aliran data dari provider "${p.name}" (${p.slug}) terhenti (tidak ada token baru selama ${idleTimeoutMs / 1000} detik).`));
            }, idleTimeoutMs);
        };

        try {
            this.assertSafeEndpoint(url);
            const response = await fetchNoRedirect(url, {
                method: 'POST',
                headers,
                body: JSON.stringify(body),
                signal: this.requestSignal(controller.signal),
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`${p.name} Error ${response.status}: ${errorText.substring(0, 500)}`);
            }

            const contentType = response.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                // Gateway atau model mengabaikan stream: true dan langsung mengembalikan JSON lengkap
                const data: any = await response.json();
                const jsonContent = data.choices?.[0]?.message?.content || data.choices?.[0]?.text || '';
                if (onToken && jsonContent) onToken(jsonContent);
                const totalTokens = (data.usage?.prompt_tokens || 0) + (data.usage?.completion_tokens || 0) || Math.round(jsonContent.length / 4);
                return {
                    content: jsonContent,
                    provider: p.slug,
                    model: p.model,
                    usage: {
                        prompt_tokens: data.usage?.prompt_tokens || 0,
                        completion_tokens: data.usage?.completion_tokens || 0,
                        total_tokens: totalTokens
                    }
                };
            }

            const reader = response.body?.getReader();
            if (!reader) {
                throw new Error(`${p.name}: Response body reader is not available`);
            }

            const decoder = new TextDecoder('utf-8');
            let buffer = '';
            let content = '';
            let reasoningAccumulator = '';
            let promptTokens = 0;
            let completionTokens = 0;
            let finishReason = '';

            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;

                    // CATATAN: resetIdleTimer() sengaja TIDAK dipanggil di sini!
                    // Pings/keep-alive (: keep-alive) atau raw byte kosong tidak boleh mereset initialTimer,
                    // sehingga jika server tidak mengirim token apapun, timer TTFT akan tetap membatalkan request.

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || '';

                    for (const line of lines) {
                        const trimmed = line.trim();
                        if (!trimmed || trimmed.startsWith(':')) continue;
                        if (trimmed === 'data: [DONE]') continue;
                        if (trimmed.startsWith('data: ')) {
                            try {
                                const chunk = JSON.parse(trimmed.substring(6));
                                const delta = chunk.choices?.[0]?.delta?.content || '';
                                const reasoning = chunk.choices?.[0]?.delta?.reasoning_content || chunk.choices?.[0]?.delta?.reasoning || chunk.choices?.[0]?.delta?.thinking || '';
                                const streamToken = (reasoning && delta) ? (reasoning + delta) : (reasoning || delta);

                                if (streamToken) {
                                    // Reset idle timer HANYA ketika benar-benar ada token/teks yang masuk!
                                    resetIdleTimer();

                                    if (delta) {
                                        content += delta;
                                    }
                                    if (reasoning) {
                                        reasoningAccumulator += reasoning;
                                    }
                                    onToken?.(streamToken);
                                }

                                // Track finish_reason untuk mendeteksi truncation
                                const chunkFinish = chunk.choices?.[0]?.finish_reason;
                                if (chunkFinish) finishReason = chunkFinish;

                                if (chunk.usage) {
                                    promptTokens = chunk.usage.prompt_tokens || promptTokens;
                                    completionTokens = chunk.usage.completion_tokens || completionTokens;
                                }
                            } catch {
                                // Skip invalid partial chunk line
                            }
                        }
                    }
                }
            } finally {
                reader.releaseLock();
            }

            // Log peringatan jika stream terpotong karena limit token
            if (finishReason === 'length') {
                console.warn(`[AI-STREAM] ⚠ Provider "${p.name}" stream terpotong (finish_reason=length). Content: ${content.length} chars, Reasoning: ${reasoningAccumulator.length} chars.`);
            }

            if (!content.trim() && reasoningAccumulator.trim()) {
                // Cadangan: jika model/proxy mengirimkan jawaban dalam reasoning_content,
                // coba ekstrak JSON dari teks reasoning (model sering menyisipkan draft JSON dalam pikiran)
                const jsonMatch = reasoningAccumulator.match(/\{[\s\S]*"(?:pg|isian|uraian|data|soal)"[\s\S]*\}/g);
                if (jsonMatch) {
                    // Ambil blok JSON terpanjang dari reasoning (kemungkinan besar JSON jawaban)
                    content = jsonMatch.reduce((a, b) => a.length >= b.length ? a : b, '');
                    console.log(`[AI-STREAM] Extracted JSON (${content.length} chars) from reasoning content.`);
                } else {
                    content = reasoningAccumulator;
                }
            }

            if (!content.trim()) {
                throw new Error(`Provider "${p.name}" (${p.slug}) menyelesaikan koneksi tanpa menghasilkan teks/jawaban.`);
            }

            const totalTokens = promptTokens + completionTokens || Math.round(content.length / 4);
            const usage: AIUsage = {
                prompt_tokens: promptTokens,
                completion_tokens: completionTokens,
                total_tokens: totalTokens,
            };

            return { content, provider: p.slug, model: p.model, usage, finish_reason: finishReason } as any;
        } catch (err: any) {
            if (controller.signal.aborted) {
                const reason = controller.signal.reason;
                const message = reason instanceof Error ? reason.message : (reason ? String(reason) : `Permintaan ke provider "${p.name}" (${p.slug}) dibatalkan karena batas waktu timeout terlampaui.`);
                throw new Error(message);
            }
            throw err;
        } finally {
            if (initialTimer) clearTimeout(initialTimer);
            if (idleTimer) clearTimeout(idleTimer);
            if (maxTotalTimer) clearTimeout(maxTotalTimer);
        }
    }

    // ─── Google Gemini SDK Stream (Sliding Idle Timeout) ──────────

    private async callGeminiSDKStream(p: DBProvider, prompt: string, jsonMode: boolean, onToken?: (token: string) => void): Promise<AIResponse> {
        const genAI = new GoogleGenerativeAI(p.api_key);
        const model = genAI.getGenerativeModel({
            model: p.model,
            generationConfig: {
                responseMimeType: jsonMode ? 'application/json' : 'text/plain',
                maxOutputTokens: p.max_tokens,
                temperature: p.temperature,
                ...(p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body) ? p.extra_body : {}),
            }
        });

        let idleTimer: any = null;
        let maxTotalTimer: any = null;
        let initialTimer: any = null;
        let timeoutError: Error | null = null;
        const requestController = new AbortController();

        const maxTotalPromise = new Promise<never>((_, reject) => {
            maxTotalTimer = setTimeout(() => {
                timeoutError = new Error(`Timeout: Batas waktu maksimal generasi (${STREAM_MAX_TOTAL_TIMEOUT_MS / 60000} menit) terlampaui.`);
                requestController.abort(timeoutError);
                reject(timeoutError);
            }, STREAM_MAX_TOTAL_TIMEOUT_MS);
        });

        const resetIdleTimer = () => {
            if (initialTimer) {
                clearTimeout(initialTimer);
                initialTimer = null;
            }
            if (idleTimer) {
                clearTimeout(idleTimer);
            }
            idleTimer = setTimeout(() => {
                timeoutError = new Error(`Timeout: Aliran data dari Gemini (${p.slug}) terhenti lebih dari ${STREAM_IDLE_TIMEOUT_MS / 1000} detik.`);
                requestController.abort(timeoutError);
            }, STREAM_IDLE_TIMEOUT_MS);
        };

        const extraBodyGemini = (p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body)) ? p.extra_body : {};
        const isReasoningGemini = p.model.toLowerCase().includes('thinking') || Boolean((extraBodyGemini as any).thinkingConfig);
        const geminiInitialTimeoutMs = isReasoningGemini
            ? Math.max(STREAM_INITIAL_TIMEOUT_MS, STREAM_REASONING_INITIAL_TIMEOUT_MS)
            : STREAM_INITIAL_TIMEOUT_MS;

        initialTimer = setTimeout(() => {
            timeoutError = new Error(`Timeout: Gemini (${p.slug}) tidak merespons dalam waktu ${geminiInitialTimeoutMs / 1000} detik.`);
            requestController.abort(timeoutError);
        }, geminiInitialTimeoutMs);

        try {
            const streamPromise = (async () => {
                const streamResult = await model.generateContentStream(SYSTEM_PROMPT + '\n\n' + prompt, { signal: this.requestSignal(requestController.signal) });
                let content = '';

                for await (const chunk of streamResult.stream) {
                    if (timeoutError) throw timeoutError;
                    const chunkText = chunk.text();
                    if (chunkText) {
                        resetIdleTimer();
                        content += chunkText;
                        onToken?.(chunkText);
                    }
                }

                if (timeoutError) throw timeoutError;

                if (!content.trim()) {
                    throw new Error(`Gemini (${p.slug}) tidak menghasilkan konten jawaban.`);
                }

                const response = await streamResult.response;
                const meta = (response as any).usageMetadata;
                const usage: AIUsage = {
                    prompt_tokens: meta?.promptTokenCount || 0,
                    completion_tokens: meta?.candidatesTokenCount || 0,
                    total_tokens: meta?.totalTokenCount || (Math.round(content.length / 4)),
                };

                return { content, provider: p.slug, model: p.model, usage };
            })();

            return await Promise.race([streamPromise, maxTotalPromise]);
        } finally {
            if (initialTimer) clearTimeout(initialTimer);
            if (idleTimer) clearTimeout(idleTimer);
            if (maxTotalTimer) clearTimeout(maxTotalTimer);
            requestController.abort();
        }
    }

    // ─── OpenAI Compatible ────────────────────────────────────────

    private async callOpenAICompat(p: DBProvider, prompt: string, jsonMode: boolean, timeoutMs: number = DEFAULT_SUBREQUEST_TIMEOUT_MS): Promise<AIResponse> {
        const url = `${p.base_url.replace(/\/+$/, '')}/chat/completions`;
        const extraBody = (p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body)) ? p.extra_body : {};
        const hasReasoningEffort = !!extraBody.reasoning_effort || !!extraBody.thinking || !!extraBody.reasoning;
        const isReasoningModel = p.model.startsWith('o1') || p.model.startsWith('o3') || 
                                 p.model.toLowerCase().includes('reasoner') || 
                                 p.model.toLowerCase().includes('r1') || 
                                 p.model.toLowerCase().includes('qwq') ||
                                 p.model.toLowerCase().includes('deepseek-v4') ||
                                 p.model.toLowerCase().includes('reasoning') ||
                                 hasReasoningEffort;

        const isTestPing = p.max_tokens <= 32;
        const messages = isTestPing
            ? [{ role: 'user', content: prompt }]
            : (isReasoningModel
                ? [{ role: 'user', content: SYSTEM_PROMPT + '\n\n' + prompt }]
                : [
                    { role: 'system', content: SYSTEM_PROMPT },
                    { role: 'user', content: prompt }
                  ]);

        const body: any = {
            model: p.model,
            messages,
            ...extraBody,
        };

        if (isReasoningModel) {
            const tokenLimit = Math.max(p.max_tokens || 16384, 16384);
            body.max_completion_tokens = tokenLimit;
            if (!p.model.startsWith('o1') && !p.model.startsWith('o3')) {
                body.max_tokens = tokenLimit;
            }
            if (body.include_reasoning === undefined) {
                body.include_reasoning = true;
            }
            if (!p.model.startsWith('o1') && !p.model.startsWith('o3')) {
                body.temperature = Math.max(0.6, p.temperature || 0.6);
            }
        } else {
            body.temperature = p.temperature;
            body.max_tokens = p.max_tokens;
            if (jsonMode) {
                body.response_format = { type: 'json_object' };
            }
        }

        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${p.api_key}`,
            ...(p.extra_headers && typeof p.extra_headers === 'object' && !Array.isArray(p.extra_headers) ? p.extra_headers : {}),
        };

        // Smart proxy headers fallback for OpenRouter, xKiro, etc.
        const isProxyNonStream = (p.base_url && (p.base_url.includes('openrouter.ai') || p.base_url.includes('xkiro.com'))) ||
                                 (p.slug && (p.slug.includes('xkiro') || p.slug.includes('openrouter')));
        if (isProxyNonStream) {
            if (!headers['HTTP-Referer'] && this.env.APP_URL) headers['HTTP-Referer'] = this.env.APP_URL;
            if (!headers['X-Title']) headers['X-Title'] = this.env.APP_NAME || 'RuangKKG';
        }

        this.assertSafeEndpoint(url);
        const response = await fetchNoRedirect(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            signal: this.requestSignal(AbortSignal.timeout(timeoutMs)),
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`${p.name} Error ${response.status}: ${errorText.substring(0, 500)}`);
        }

        const data: any = await response.json();
        const content = data.choices?.[0]?.message?.content || '';

        const usage: AIUsage = {
            prompt_tokens: data.usage?.prompt_tokens || 0,
            completion_tokens: data.usage?.completion_tokens || 0,
            total_tokens: data.usage?.total_tokens || (Math.round(content.length / 4)),
        };

        return { content, provider: p.slug, model: p.model, usage };
    }

    // ─── Anthropic Messages API ───────────────────────────────────

    private async callAnthropic(p: DBProvider, prompt: string, jsonMode: boolean, timeoutMs: number = DEFAULT_SUBREQUEST_TIMEOUT_MS, onToken?: (token: string) => void): Promise<AIResponse> {
        const baseUrl = p.base_url?.trim() || 'https://api.anthropic.com';
        const url = `${baseUrl.replace(/\/+$/, '')}/v1/messages`;

        const userContent = jsonMode
            ? `${prompt}\n\nRespond with valid JSON only. No markdown, no explanation.`
            : prompt;

        const body: any = {
            model: p.model,
            max_tokens: p.max_tokens,
            temperature: p.temperature,
            messages: [{ role: 'user', content: userContent }],
            system: SYSTEM_PROMPT,
            ...(p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body) ? p.extra_body : {}),
        };

        // Claude extended thinking requirements:
        // 1. Pada test ping (max_tokens <= 32), matikan thinking agar tidak melanggar syarat budget_tokens
        if (p.max_tokens <= 32 && body.thinking) {
            delete body.thinking;
        }

        // 2. Jika thinking aktif, temperature WAJIB 1.0 dan max_tokens WAJIB > thinking.budget_tokens
        if (body.thinking?.type === 'enabled') {
            body.temperature = 1.0;
            const budget = Number(body.thinking.budget_tokens) || 2048;
            if (body.max_tokens <= budget) {
                body.max_tokens = budget + Math.max(2048, p.max_tokens || 2048);
            }
        }

        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'x-api-key': p.api_key,
            'anthropic-version': '2023-06-01',
            ...(p.extra_headers && typeof p.extra_headers === 'object' && !Array.isArray(p.extra_headers) ? p.extra_headers : {}),
        };

        this.assertSafeEndpoint(url);
        const response = await fetchNoRedirect(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            signal: this.requestSignal(AbortSignal.timeout(timeoutMs)),
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`${p.name} Error ${response.status}: ${errorText.substring(0, 500)}`);
        }

        const data: any = await response.json();
        let content = '';
        let thinking = '';

        if (Array.isArray(data?.content)) {
            for (const block of data.content) {
                if (block.type === 'thinking') {
                    thinking += (block.thinking || '');
                } else if (block.type === 'text') {
                    content += (block.text || '');
                } else if (block.text) {
                    content += block.text;
                }
            }
        } else if (typeof data?.content === 'string') {
            content = data.content;
        }

        if (thinking && onToken) {
            onToken(`[Claude Thinking]\n${thinking}\n\n`);
        }
        if (content && onToken) {
            onToken(content);
        }

        // Fallback jika text kosong tapi ada thinking yang berisi JSON
        if (!content.trim() && thinking.trim()) {
            const jsonMatch = thinking.match(/\{[\s\S]*"(?:pg|isian|uraian|data|soal)"[\s\S]*\}/g);
            if (jsonMatch) {
                content = jsonMatch.reduce((a, b) => a.length >= b.length ? a : b, '');
            } else {
                content = thinking;
            }
        }

        const promptTokens = data.usage?.input_tokens || 0;
        const completionTokens = data.usage?.output_tokens || 0;
        const usage: AIUsage = {
            prompt_tokens: promptTokens,
            completion_tokens: completionTokens,
            total_tokens: promptTokens + completionTokens || (Math.round(content.length / 4)),
        };

        return { content, provider: p.slug, model: p.model, usage };
    }

    // ─── Anthropic Messages Stream API ────────────────────────────

    private async callAnthropicStream(p: DBProvider, prompt: string, jsonMode: boolean, onToken?: (token: string) => void): Promise<AIResponse> {
        const baseUrl = p.base_url?.trim() || 'https://api.anthropic.com';
        const url = `${baseUrl.replace(/\/+$/, '')}/v1/messages`;

        const userContent = jsonMode
            ? `${prompt}\n\nRespond with valid JSON only. No markdown, no explanation.`
            : prompt;

        const body: any = {
            model: p.model,
            max_tokens: p.max_tokens,
            temperature: p.temperature,
            stream: true,
            messages: [{ role: 'user', content: userContent }],
            system: SYSTEM_PROMPT,
            ...(p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body) ? p.extra_body : {}),
        };

        if (p.max_tokens <= 32 && body.thinking) {
            delete body.thinking;
        }
        if (body.thinking?.type === 'enabled') {
            body.temperature = 1.0;
            const budget = Number(body.thinking.budget_tokens) || 2048;
            if (body.max_tokens <= budget) {
                body.max_tokens = budget + Math.max(2048, p.max_tokens || 2048);
            }
        }

        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'x-api-key': p.api_key,
            'anthropic-version': '2023-06-01',
            ...(p.extra_headers && typeof p.extra_headers === 'object' && !Array.isArray(p.extra_headers) ? p.extra_headers : {}),
        };

        const controller = new AbortController();
        const maxTotalTimer: any = setTimeout(() => {
            controller.abort(new Error(`Timeout: Total durasi stream Anthropic (${p.name}) melampaui batas.`));
        }, STREAM_MAX_TOTAL_TIMEOUT_MS);
        let initialTimer: any = setTimeout(() => {
            controller.abort(new Error(`Timeout: Anthropic (${p.name}) tidak merespons dalam waktu ${STREAM_INITIAL_TIMEOUT_MS / 1000} detik.`));
        }, STREAM_INITIAL_TIMEOUT_MS);

        let idleTimer: any = null;
        let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
        const resetIdleTimer = () => {
            if (initialTimer) {
                clearTimeout(initialTimer);
                initialTimer = null;
            }
            if (idleTimer) clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
                controller.abort(new Error(`Timeout: Aliran data Anthropic (${p.name}) terhenti lebih dari ${STREAM_IDLE_TIMEOUT_MS / 1000} detik.`));
            }, STREAM_IDLE_TIMEOUT_MS);
        };

        try {
            this.assertSafeEndpoint(url);
            const response = await fetchNoRedirect(url, {
                method: 'POST',
                headers,
                body: JSON.stringify(body),
                signal: this.requestSignal(controller.signal),
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Anthropic Error ${response.status}: ${errText.substring(0, 500)}`);
            }

            reader = response.body?.getReader();
            if (!reader) throw new Error('Anthropic response stream reader unavailable');

            const decoder = new TextDecoder('utf-8');
            let content = '';
            let thinking = '';
            let buffer = '';
            let promptTokens = 0;
            let completionTokens = 0;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed || trimmed.startsWith(':')) continue;
                    if (trimmed.startsWith('data: ')) {
                        try {
                            const chunk = JSON.parse(trimmed.substring(6));
                            if (chunk.type === 'content_block_delta') {
                                const deltaText = chunk.delta?.text || '';
                                const deltaThinking = chunk.delta?.thinking || '';
                                const streamToken = deltaThinking || deltaText;

                                if (streamToken) {
                                    resetIdleTimer();
                                    if (deltaText) content += deltaText;
                                    if (deltaThinking) thinking += deltaThinking;
                                    onToken?.(streamToken);
                                }
                            } else if (chunk.type === 'message_start' && chunk.message?.usage) {
                                promptTokens = chunk.message.usage.input_tokens || promptTokens;
                            } else if (chunk.type === 'message_delta' && chunk.usage) {
                                completionTokens = chunk.usage.output_tokens || completionTokens;
                            }
                        } catch (_) {}
                    }
                }
            }

            if (!content.trim() && thinking.trim()) {
                const jsonMatch = thinking.match(/\{[\s\S]*"(?:pg|isian|uraian|data|soal)"[\s\S]*\}/g);
                if (jsonMatch) {
                    content = jsonMatch.reduce((a, b) => a.length >= b.length ? a : b, '');
                } else {
                    content = thinking;
                }
            }

            if (!content.trim()) {
                throw new Error(`Anthropic (${p.name}) stream selesai tanpa teks konten.`);
            }

            return {
                content,
                provider: p.slug,
                model: p.model,
                usage: {
                    prompt_tokens: promptTokens,
                    completion_tokens: completionTokens,
                    total_tokens: promptTokens + completionTokens || Math.round(content.length / 4)
                }
            };
        } finally {
            if (maxTotalTimer) clearTimeout(maxTotalTimer);
            if (initialTimer) clearTimeout(initialTimer);
            if (idleTimer) clearTimeout(idleTimer);
            try { reader?.releaseLock(); } catch {}
        }
    }

    // ─── Google Gemini SDK ────────────────────────────────────────

    private async callGeminiSDK(p: DBProvider, prompt: string, jsonMode: boolean, timeoutMs: number = DEFAULT_SUBREQUEST_TIMEOUT_MS): Promise<AIResponse> {
        const genAI = new GoogleGenerativeAI(p.api_key);
        const model = genAI.getGenerativeModel({
            model: p.model,
            generationConfig: {
                responseMimeType: jsonMode ? 'application/json' : 'text/plain',
                maxOutputTokens: p.max_tokens,
                temperature: p.temperature,
                ...(p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body) ? p.extra_body : {}),
            }
        });

        const generatePromise = model.generateContent(SYSTEM_PROMPT + '\n\n' + prompt, { signal: this.requestSignal(AbortSignal.timeout(timeoutMs)) });
        let timeoutId: any;
        const timeoutPromise = new Promise<never>((_, reject) => {
            timeoutId = setTimeout(() => reject(new Error(`Timeout ${timeoutMs}ms exceeded on ${p.name}`)), timeoutMs);
        });

        let result: any;
        try {
            result = await Promise.race([generatePromise, timeoutPromise]);
        } finally {
            clearTimeout(timeoutId);
        }
        const response = await result.response;
        const content = response.text();

        const meta = (response as any).usageMetadata;
        const usage: AIUsage = {
            prompt_tokens: meta?.promptTokenCount || 0,
            completion_tokens: meta?.candidatesTokenCount || 0,
            total_tokens: meta?.totalTokenCount || (Math.round(content.length / 4)),
        };

        return { content, provider: p.slug, model: p.model, usage };
    }

    // ─── AWS Bedrock ──────────────────────────────────────────────

    private async callBedrock(p: DBProvider, prompt: string, jsonMode: boolean, timeoutMs: number = DEFAULT_SUBREQUEST_TIMEOUT_MS, onToken?: (token: string) => void): Promise<AIResponse> {
        const region = this.resolveBedrockRegion(p);
        let endpoint = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(p.model)}/invoke`;
        if (p.base_url && !p.base_url.includes('bedrock-runtime') && !p.base_url.includes('amazonaws.com')) {
            const cleanBase = p.base_url.replace(/\/+$/, '');
            endpoint = `${cleanBase}/model/${encodeURIComponent(p.model)}/invoke`;
        }
        this.assertSafeEndpoint(endpoint);

        const userContent = jsonMode
            ? `${prompt}\n\nRespond with valid JSON only. No markdown, no explanation.`
            : prompt;

        const body: any = {
            anthropic_version: 'bedrock-2023-05-31',
            max_tokens: p.max_tokens,
            temperature: p.temperature,
            messages: [{ role: 'user', content: SYSTEM_PROMPT + '\n\n' + userContent }],
            ...(p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body) ? p.extra_body : {}),
        };
        delete body.region;

        // Claude extended thinking requirements:
        // 1. Pada test ping (max_tokens <= 32), matikan thinking agar tidak melanggar syarat budget_tokens
        if (p.max_tokens <= 32 && body.thinking) {
            delete body.thinking;
        }

        // 2. Jika thinking aktif, temperature WAJIB 1.0 dan max_tokens WAJIB > thinking.budget_tokens
        if (body.thinking?.type === 'enabled') {
            body.temperature = 1.0;
            const budget = Number(body.thinking.budget_tokens) || 2048;
            if (body.max_tokens <= budget) {
                body.max_tokens = budget + Math.max(2048, p.max_tokens || 2048);
            }
        }

        const maxRetries = 2;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            const response = await fetchNoRedirect(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${p.api_key}`,
                    ...(p.extra_headers && typeof p.extra_headers === 'object' && !Array.isArray(p.extra_headers) ? p.extra_headers : {}),
                },
                body: JSON.stringify(body),
                signal: this.requestSignal(AbortSignal.timeout(timeoutMs)),
            });

            if (response.ok) {
                const data: any = await response.json();
                let content = '';
                let thinking = '';

                if (Array.isArray(data?.content)) {
                    for (const block of data.content) {
                        if (block.type === 'thinking') {
                            thinking += (block.thinking || '');
                        } else if (block.type === 'text') {
                            content += (block.text || '');
                        } else if (block.text) {
                            content += block.text;
                        }
                    }
                } else if (typeof data?.content === 'string') {
                    content = data.content;
                }

                if (thinking && onToken) {
                    onToken(`[Claude Thinking]\n${thinking}\n\n`);
                }
                if (content && onToken) {
                    onToken(content);
                }

                // Fallback jika text kosong tapi ada thinking yang berisi JSON
                if (!content.trim() && thinking.trim()) {
                    const jsonMatch = thinking.match(/\{[\s\S]*"(?:pg|isian|uraian|data|soal)"[\s\S]*\}/g);
                    if (jsonMatch) {
                        content = jsonMatch.reduce((a, b) => a.length >= b.length ? a : b, '');
                    } else {
                        content = thinking;
                    }
                }

                const promptTokens = data.usage?.input_tokens || 0;
                const completionTokens = data.usage?.output_tokens || 0;
                const usage: AIUsage = {
                    prompt_tokens: promptTokens,
                    completion_tokens: completionTokens,
                    total_tokens: promptTokens + completionTokens || (Math.round(content.length / 4)),
                };

                return { content, provider: p.slug, model: p.model, usage };
            }

            if ((response.status === 429 || response.status === 529) && attempt < maxRetries) {
                const delay = attempt * 2000;
                console.warn(`[AI-BEDROCK] Got ${response.status}, retrying in ${delay}ms...`);
                await new Promise(r => setTimeout(r, delay));
                continue;
            }

            const errorText = await response.text();
            throw new Error(`${p.name} Error ${response.status}: ${errorText.substring(0, 500)}`);
        }

        throw new Error(`${p.name}: Max retries exceeded`);
    }

    // ─── AWS Bedrock Stream API ───────────────────────────────────

    private async callBedrockStream(p: DBProvider, prompt: string, jsonMode: boolean, onToken?: (token: string) => void): Promise<AIResponse> {
        const region = this.resolveBedrockRegion(p);
        let endpoint = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(p.model)}/invoke-with-response-stream`;
        if (p.base_url && !p.base_url.includes('bedrock-runtime') && !p.base_url.includes('amazonaws.com')) {
            const cleanBase = p.base_url.replace(/\/+$/, '');
            endpoint = `${cleanBase}/model/${encodeURIComponent(p.model)}/invoke-with-response-stream`;
        }
        this.assertSafeEndpoint(endpoint);

        const userContent = jsonMode
            ? `${prompt}\n\nRespond with valid JSON only. No markdown, no explanation.`
            : prompt;

        const body: any = {
            anthropic_version: 'bedrock-2023-05-31',
            max_tokens: p.max_tokens,
            temperature: p.temperature,
            messages: [{ role: 'user', content: SYSTEM_PROMPT + '\n\n' + userContent }],
            ...(p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body) ? p.extra_body : {}),
        };
        delete body.region;

        if (p.max_tokens <= 32 && body.thinking) {
            delete body.thinking;
        }
        if (body.thinking?.type === 'enabled') {
            body.temperature = 1.0;
            const budget = Number(body.thinking.budget_tokens) || 2048;
            if (body.max_tokens <= budget) {
                body.max_tokens = budget + Math.max(2048, p.max_tokens || 2048);
            }
        }

        const controller = new AbortController();
        const maxTotalTimer: any = setTimeout(() => {
            controller.abort(new Error(`Timeout: Total durasi stream Bedrock (${p.name}) melampaui batas.`));
        }, STREAM_MAX_TOTAL_TIMEOUT_MS);
        let initialTimer: any = setTimeout(() => {
            controller.abort(new Error(`Timeout: Bedrock (${p.name}) tidak merespons dalam waktu ${STREAM_INITIAL_TIMEOUT_MS / 1000} detik.`));
        }, STREAM_INITIAL_TIMEOUT_MS);

        let idleTimer: any = null;
        let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
        const resetIdleTimer = () => {
            if (initialTimer) {
                clearTimeout(initialTimer);
                initialTimer = null;
            }
            if (idleTimer) clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
                controller.abort(new Error(`Timeout: Aliran data Bedrock (${p.name}) terhenti lebih dari ${STREAM_IDLE_TIMEOUT_MS / 1000} detik.`));
            }, STREAM_IDLE_TIMEOUT_MS);
        };

        try {
            const response = await fetchNoRedirect(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${p.api_key}`,
                    ...(p.extra_headers && typeof p.extra_headers === 'object' && !Array.isArray(p.extra_headers) ? p.extra_headers : {}),
                },
                body: JSON.stringify(body),
                signal: this.requestSignal(controller.signal),
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Bedrock Error ${response.status}: ${errText.substring(0, 500)}`);
            }

            reader = response.body?.getReader();
            if (!reader) throw new Error('Bedrock response stream reader unavailable');

            const decoder = new TextDecoder('utf-8');
            let content = '';
            let thinking = '';
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });

                const regex = /"bytes"\s*:\s*"([^"]+)"/g;
                let match;
                let lastIndex = 0;

                while ((match = regex.exec(buffer)) !== null) {
                    lastIndex = regex.lastIndex;
                    try {
                        const rawB64 = match[1];
                        const jsonStr = decodeBase64Utf8(rawB64);
                        const eventData = JSON.parse(jsonStr);

                        if (eventData.type === 'content_block_delta') {
                            const deltaText = eventData.delta?.text || '';
                            const deltaThinking = eventData.delta?.thinking || '';
                            const streamToken = deltaThinking || deltaText;

                            if (streamToken) {
                                resetIdleTimer();
                                if (deltaText) content += deltaText;
                                if (deltaThinking) thinking += deltaThinking;
                                onToken?.(streamToken);
                            }
                        }
                    } catch (_) {}
                }

                if (lastIndex > 0) {
                    buffer = buffer.substring(lastIndex);
                }
            }

            if (!content.trim() && thinking.trim()) {
                const jsonMatch = thinking.match(/\{[\s\S]*"(?:pg|isian|uraian|data|soal)"[\s\S]*\}/g);
                if (jsonMatch) {
                    content = jsonMatch.reduce((a, b) => a.length >= b.length ? a : b, '');
                } else {
                    content = thinking;
                }
            }

            if (!content.trim()) {
                throw new Error(`Bedrock (${p.name}) stream selesai tanpa teks konten.`);
            }

            return {
                content,
                provider: p.slug,
                model: p.model,
                usage: {
                    prompt_tokens: Math.round(prompt.length / 4),
                    completion_tokens: Math.round(content.length / 4),
                    total_tokens: Math.round((prompt.length + content.length) / 4)
                }
            };
        } finally {
            if (maxTotalTimer) clearTimeout(maxTotalTimer);
            if (initialTimer) clearTimeout(initialTimer);
            if (idleTimer) clearTimeout(idleTimer);
            try { reader?.releaseLock(); } catch {}
        }
    }

    // ─── Custom Proxy ─────────────────────────────────────────────

    private async callCustomProxy(p: DBProvider, prompt: string, jsonMode: boolean, timeoutMs: number = DEFAULT_SUBREQUEST_TIMEOUT_MS): Promise<AIResponse> {
        const apiKey = p.api_key || this.env?.AI_BACKEND_KEY || '';
        if (!apiKey) {
            throw new Error(
                `API key untuk custom_proxy "${p.name}" (${p.slug}) tidak tersedia. ` +
                'Isi api_key di tabel ai_providers atau set AI_BACKEND_KEY via `wrangler secret put`.'
            );
        }

        this.assertSafeEndpoint(p.base_url);
        const response = await fetchNoRedirect(p.base_url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                ...(p.extra_headers && typeof p.extra_headers === 'object' && !Array.isArray(p.extra_headers) ? p.extra_headers : {}),
            },
            body: JSON.stringify({
                prompt,
                json_mode: jsonMode,
                ...(p.extra_body && typeof p.extra_body === 'object' && !Array.isArray(p.extra_body) ? p.extra_body : {}),
            }),
            signal: this.requestSignal(AbortSignal.timeout(timeoutMs)),
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`${p.name} Error ${response.status}: ${errorText.substring(0, 500)}`);
        }

        const data: any = await response.json();
        const content = data?.result || '';
        const usage: AIUsage = {
            prompt_tokens: 0,
            completion_tokens: 0,
            total_tokens: Math.round(content.length / 4),
        };

        return { content, provider: p.slug, model: p.model, usage };
    }

    // ─── Check Live (Multi-Key Aware) ─────────────────────────────

    async checkLive(db: D1Database, providerId: number): Promise<CheckResult> {
        const row: any = await db.prepare(
            'SELECT * FROM ai_providers WHERE id = ?'
        ).bind(providerId).first();

        if (!row) throw new Error('Provider tidak ditemukan.');

        let key = row.api_key || '';
        if (key && isEncrypted(key)) {
            key = await decrypt(key, this.env);
        }

        let keys = parseKeyPool(key);
        if (keys.length === 0) {
            const envKey = this.resolveEnvKey({ slug: row.slug, api_type: row.api_type } as any);
            if (envKey) keys = parseKeyPool(envKey);
        }

        const provider: DBProvider = {
            id: row.id,
            name: row.name,
            slug: row.slug,
            api_type: row.api_type,
            base_url: row.base_url,
            model: row.model,
            api_key: keys[0] || '',
            api_keys: keys,
            key_count: keys.length,
            priority: row.priority,
            is_active: !!row.is_active,
            max_tokens: row.max_tokens || 8192,
            temperature: row.temperature ?? 0.7,
            extra_headers: safeParse(row.extra_headers),
            extra_body: safeParse(row.extra_body),
        };

        if (keys.length === 0 && provider.api_type !== 'custom_proxy') {
            const errMsg = 'API key kosong atau belum diisi.';
            await db.prepare(
                `UPDATE ai_providers SET last_check_at = CURRENT_TIMESTAMP, last_check_ok = -1, last_check_ms = 0, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
            ).bind(errMsg, providerId).run();
            return { ok: false, latency_ms: 0, error: errMsg, valid_keys: 0, total_keys: 0 };
        }

        const start = Date.now();
        let validKeys = 0;
        const totalKeys = Math.max(keys.length, 1);
        const errors: string[] = [];
        const keysDetail: KeyCheckDetail[] = [];

        const maskKeyPreview = (k: string) => {
            if (!k) return '(kosong)';
            if (k.length <= 8) return '****';
            return k.substring(0, 4) + '****' + k.substring(k.length - 4);
        };

        // Matikan parameter extended thinking saat uji ping (max_tokens: 16)
        // agar tidak melanggar aturan Anthropic ("max_tokens must be greater than thinking.budget_tokens")
        const testExtraBody = { ...(provider.extra_body || {}) };
        delete testExtraBody.thinking;

        const isImageModel = row.capability === 'image' || /z-image|image|flux|diffusion/i.test(provider.model || '') || /vultr|modelscope/i.test(`${provider.slug || ''} ${provider.base_url || ''}`);

        const pingKey = async (apiKey: string) => {
            if (isImageModel) {
                let cleanBaseUrl = (provider.base_url || 'https://api.vultrinference.com/v1').replace(/\/+$/, '');
                const modelsUrl = cleanBaseUrl.endsWith('/models') ? cleanBaseUrl : `${cleanBaseUrl}/models`;
                this.assertSafeEndpoint(modelsUrl);
                const res = await fetchNoRedirect(modelsUrl, {
                    headers: {
                        'Authorization': `Bearer ${apiKey}`,
                        'Accept': 'application/json'
                    },
                    signal: AbortSignal.timeout(20000)
                });
                if (!res.ok) {
                    const errText = await res.text();
                    throw new Error(`HTTP ${res.status}: ${errText.substring(0, 200)}`);
                }
                return;
            }
            const singleP: DBProvider = { ...provider, api_key: apiKey, api_keys: [apiKey], key_count: 1, max_tokens: 16, extra_body: testExtraBody };
            await this.callProvider(singleP, 'Hi', false, 35000);
        };

        // If multiple keys in pool, test all keys concurrently in parallel
        if (keys.length > 1 && provider.api_type !== 'custom_proxy') {
            const checkPromises = keys.map(async (k, i) => {
                const keyStart = Date.now();
                try {
                    await pingKey(k);
                    const keyLat = Date.now() - keyStart;
                    return {
                        index: i + 1,
                        masked: maskKeyPreview(k),
                        status: 'live' as const,
                        latency_ms: keyLat,
                        error: 'Respons OK (Kunci Aktif)'
                    };
                } catch (e: any) {
                    const errMsg = e?.message || String(e);
                    let status: 'rate_limited' | 'invalid' | 'error' = 'error';
                    let cleanMsg = errMsg;
                    let httpCode: number | undefined;

                    if (/\b429\b/.test(errMsg) || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('rate limit')) {
                        status = 'rate_limited';
                        httpCode = 429;
                        cleanMsg = '429 Rate Limit (Batas kuota/rate limit per menit terlewati, coba lagi nanti)';
                    } else if (/\b401\b/.test(errMsg) || /unauthorized|invalid[_ ]?api[_ ]?key|authentication_error/i.test(errMsg)) {
                        status = 'invalid';
                        httpCode = 401;
                        cleanMsg = '401 Unauthorized (Kunci API tidak valid atau kedaluwarsa)';
                    } else if (/\b403\b/.test(errMsg)) {
                        status = 'invalid';
                        httpCode = 403;
                        cleanMsg = '403 Forbidden (Akses ke model atau endpoint ditolak)';
                    } else if (errMsg.toLowerCase().includes('timeout')) {
                        cleanMsg = 'Timeout (>35 detik tanpa respons)';
                    }

                    return {
                        index: i + 1,
                        masked: maskKeyPreview(k),
                        status,
                        http_code: httpCode,
                        error: cleanMsg
                    };
                }
            });

            const settled = await Promise.allSettled(checkPromises);
            for (const item of settled) {
                if (item.status === 'fulfilled') {
                    keysDetail.push(item.value);
                    if (item.value.status === 'live') {
                        validKeys++;
                    } else {
                        errors.push(`Kunci #${item.value.index} (${item.value.masked}): ${item.value.error}`);
                    }
                } else {
                    const failDetail: KeyCheckDetail = {
                        index: keysDetail.length + 1,
                        masked: '(unknown)',
                        status: 'error',
                        error: String(item.reason)
                    };
                    keysDetail.push(failDetail);
                    errors.push(String(item.reason));
                }
            }
        } else {
            const singleKey = keys[0] || '';
            const keyStart = Date.now();
            try {
                await pingKey(singleKey);
                validKeys = 1;
                keysDetail.push({
                    index: 1,
                    masked: maskKeyPreview(singleKey),
                    status: 'live',
                    latency_ms: Date.now() - keyStart,
                    error: 'Respons OK (Kunci Aktif)'
                });
            } catch (e: any) {
                const errMsg = e?.message || String(e);
                let status: 'rate_limited' | 'invalid' | 'error' = 'error';
                let cleanMsg = errMsg;
                let httpCode: number | undefined;

                if (/\b429\b/.test(errMsg) || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('rate limit')) {
                    status = 'rate_limited';
                    httpCode = 429;
                    cleanMsg = '429 Rate Limit (Batas kuota/rate limit per menit terlewati, coba lagi nanti)';
                } else if (/\b401\b/.test(errMsg) || /unauthorized|invalid[_ ]?api[_ ]?key|authentication_error/i.test(errMsg)) {
                    status = 'invalid';
                    httpCode = 401;
                    cleanMsg = '401 Unauthorized (Kunci API tidak valid atau kedaluwarsa)';
                } else if (/\b403\b/.test(errMsg)) {
                    status = 'invalid';
                    httpCode = 403;
                    cleanMsg = '403 Forbidden (Akses ke model atau endpoint ditolak)';
                }

                errors.push(errMsg);
                keysDetail.push({
                    index: 1,
                    masked: maskKeyPreview(singleKey),
                    status,
                    http_code: httpCode,
                    error: cleanMsg
                });
            }
        }

        const latency = Date.now() - start;
        const isAllOk = validKeys === totalKeys;
        const isAnyOk = validKeys > 0;

        if (isAnyOk) {
            const errorSummary = errors.length > 0 ? errors.join(' | ').substring(0, 500) : null;
            await db.prepare(
                `UPDATE ai_providers SET last_check_at = CURRENT_TIMESTAMP, last_check_ok = 1, last_check_ms = ?, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
            ).bind(latency, errorSummary, providerId).run();

            return {
                ok: true,
                latency_ms: latency,
                valid_keys: validKeys,
                total_keys: totalKeys,
                error: errorSummary || undefined,
                keys_detail: keysDetail
            };
        } else {
            const errorSummary = errors.join(' | ').substring(0, 500) || 'Gagal merespons';
            await db.prepare(
                `UPDATE ai_providers SET last_check_at = CURRENT_TIMESTAMP, last_check_ok = -1, last_check_ms = ?, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
            ).bind(latency, errorSummary, providerId).run();

            return {
                ok: false,
                latency_ms: latency,
                valid_keys: 0,
                total_keys: totalKeys,
                error: errorSummary,
                keys_detail: keysDetail
            };
        }
    }
}

// ═══════════════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════════════

function safeParse(val: any): Record<string, any> {
    if (!val || val === '{}' || val === '""' || val === 'null') return {};
    if (typeof val === 'object' && val !== null && !Array.isArray(val)) return val;
    try {
        let parsed = typeof val === 'string' ? JSON.parse(val) : val;
        // Handle double-stringified JSON like "\"{}\""
        if (typeof parsed === 'string') {
            try { parsed = JSON.parse(parsed); } catch { return {}; }
        }
        if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
            return parsed;
        }
        return {};
    } catch {
        return {};
    }
}
