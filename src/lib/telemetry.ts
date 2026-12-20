/**
 * Telemetry & Analytics Helper for AI Generations
 * Non-blocking, isolated logging of AI generation by feature, duration, and token usage.
 */

export interface LogAIOptions {
    user_id?: number;
    user_nama?: string;
    sekolah?: string;
    feature_type: 'RPP' | 'ASESMEN' | 'SLIDE' | 'TTS' | 'ANALISIS_CP' | 'PROGRAM_SEKOLAH' | 'PROGRAM_SEKOLAH_SECTION' | 'LAPORAN' | 'PROKER';
    mata_pelajaran?: string;
    topik?: string;
    jenjang_kelas?: string;
    ai_provider?: string;
    duration_ms?: number;
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    model_name?: string;
    failover_from?: string;
}

/**
 * Extract normalized AI telemetry metadata attached by AIService.parseAIJson (`_ai_meta`).
 */
export function extractAiMetaTelemetry(result: any): Pick<LogAIOptions, 'ai_provider' | 'prompt_tokens' | 'completion_tokens' | 'total_tokens' | 'model_name' | 'failover_from'> {
    const meta = result?._ai_meta;
    if (!meta || typeof meta !== 'object') return {};
    const promptTokens = Number(meta.usage?.prompt_tokens) || 0;
    const completionTokens = Number(meta.usage?.completion_tokens) || 0;
    const totalTokens = Number(meta.usage?.total_tokens) || (promptTokens + completionTokens);
    return {
        ...(meta.provider ? { ai_provider: String(meta.provider) } : {}),
        ...(meta.model ? { model_name: String(meta.model) } : {}),
        ...(meta.failover_from ? { failover_from: String(meta.failover_from) } : {}),
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: totalTokens,
    };
}

/**
 * Record an AI generation event in ai_generation_logs.
 * Designed to be fire-and-forget / non-blocking: never throws error to caller.
 */
export async function recordAIGeneration(db: D1Database, opts: LogAIOptions): Promise<void> {
    try {
        if (!Number.isInteger(opts.user_id) || Number(opts.user_id) < 1) return;

        const durationMs = Math.max(0, Math.round(Number(opts.duration_ms) || 0));
        const promptTokens = Math.max(0, Math.round(Number(opts.prompt_tokens) || 0));
        const completionTokens = Math.max(0, Math.round(Number(opts.completion_tokens) || 0));
        const totalTokens = Math.max(0, Math.round(Number(opts.total_tokens) || (promptTokens + completionTokens)));

        const normalizedSekolah = opts.sekolah ? String(opts.sekolah).trim().replace(/\s+/g, ' ') : '';
        const sekolahValue = normalizedSekolah || 'Belum Diatur';

        try {
            await db.prepare(`
                INSERT INTO ai_generation_logs (
                    user_id, user_nama, sekolah, feature_type,
                    mata_pelajaran, topik, jenjang_kelas, ai_provider, duration_ms,
                    prompt_tokens, completion_tokens, total_tokens, model_name, failover_from
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
                opts.user_id,
                opts.user_nama || 'Guru',
                sekolahValue,
                opts.feature_type,
                opts.mata_pelajaran || null,
                opts.topik || null,
                opts.jenjang_kelas || null,
                opts.ai_provider || null,
                durationMs,
                promptTokens,
                completionTokens,
                totalTokens,
                opts.model_name || null,
                opts.failover_from || null
            ).run();
        } catch (err: any) {
            const msg = String(err?.message || err || '').toLowerCase();
            if (!msg.includes('no such column') && !msg.includes('has no column named')) throw err;
            await db.prepare(`
                INSERT INTO ai_generation_logs (
                    user_id, user_nama, sekolah, feature_type,
                    mata_pelajaran, topik, jenjang_kelas, ai_provider, duration_ms
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
                opts.user_id,
                opts.user_nama || 'Guru',
                sekolahValue,
                opts.feature_type,
                opts.mata_pelajaran || null,
                opts.topik || null,
                opts.jenjang_kelas || null,
                opts.ai_provider || null,
                durationMs
            ).run();
        }
    } catch (e) {
        console.error('[Telemetry Warning] Failed to record AI generation log:', e);
        // Non-blocking fail-safe: never throw so the user always gets their generated document
    }
}
