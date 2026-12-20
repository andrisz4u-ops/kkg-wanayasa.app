import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { createStreamJob, requireSession } from '../lib/ai-stream-job';
import { AIService } from '../services/ai';
import { successResponse, Errors } from '../lib/response';
import { UnsplashService } from '../services/unsplash';
import { generateCrossword } from '../lib/crossword';
import { getCookie, getCurrentUser } from '../lib/auth';
import { recordAIGeneration, extractAiMetaTelemetry } from '../lib/telemetry';
import { getOfficialCP, cpElementsData, getDynamicCP, getDynamicCPElements, getDynamicCPWithSource, getDynamicCPElementsWithSource, getFaseFromKelas } from '../lib/cp-data';
import { generateVisualStimulus, detectStimulusFromSoalText, reconcileStimulusWithSoalText, getVisualCatalog } from '../lib/visual-engine';
import { ensureBankSoalTables } from './banksoal';
import { validate, createAssessmentSchema } from '../lib/validation';
import { runAssessmentQualityGate, validateQuestionHeuristics, isEarlyGradeAssessment, rebalancePgAnswerKeys } from '../lib/assessment-validator';
import { type AppBindings } from '../types/env';
import { attachCurriculumProvenance, recordCurriculumSnapshot } from '../lib/curriculum-provenance';
import { createOwnedAssessmentPackage, normalizeAssetUrls, AssessmentPackageWriteError, AssessmentPackageSettlementUnknownError } from '../lib/assessment-packages';
import { normalizeAssessmentImages } from '../lib/assessment-image-durability';
import { persistAssessmentAsset, ASSESSMENT_ASSET_OWNER_MAX_BYTES, ASSESSMENT_ASSET_OWNER_MAX_COUNT } from '../lib/assessment-assets';
import { acquireAssessmentGenerationRequest, endAssessmentGenerationRequest, completeAssessmentGenerationRequest, loadAssessmentGenerationRequest, type AssessmentGenerationFence } from '../lib/assessment-generation-requests';
import { readKisiAssessmentJson, hashKisiAssessmentSemanticInput } from '../lib/kisi-assessment-generation';
import { requireAIAdmission } from '../lib/ai-admission';
import { validateOutboundAiUrl, fetchNoRedirect, detectRasterImageMagic } from '../lib/url-safety';
import {
    getKelasAdaptation,
    cleanPromptDebris,
    hasMarkdownTable,
    normalizeSoalMarkdown,
    getSubjectImagePromptGuideline,
    shouldEnableVisualStimulusForTopic,
    type AdaptiveVisualQuota,
    calculateAdaptiveVisualQuota,
    buildAssessmentPrompt,
    buildBatchRegeneratePrompt,
} from '../lib/assessment/prompt-helpers';
import {
    questionNeedsDiagram,
    POINTER_ENTITY_NAMES,
    ENTITY_CLUES,
    healUnselectedVisualQuestion,
    markQuestionImageUnavailable,
    skipGeneratedQuestionImage,
    reconcileAuditWithImages,
} from '../lib/assessment/question-healer';

export {
    getKelasAdaptation,
    cleanPromptDebris,
    hasMarkdownTable,
    normalizeSoalMarkdown,
    getSubjectImagePromptGuideline,
    shouldEnableVisualStimulusForTopic,
    type AdaptiveVisualQuota,
    calculateAdaptiveVisualQuota,
    buildAssessmentPrompt,
    buildBatchRegeneratePrompt,
    questionNeedsDiagram,
    POINTER_ENTITY_NAMES,
    ENTITY_CLUES,
    healUnselectedVisualQuestion,
    skipGeneratedQuestionImage,
};

const kisi = new Hono<{ Bindings: AppBindings }>();

const ASSESSMENT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class AssessmentGenerationSettlementError extends Error {}

async function readAssessmentGeneration(c: any) {
    const parsedBody = await readKisiAssessmentJson(c.req.raw);
    if (!parsedBody.ok) return { response: Errors.badRequest(c, parsedBody.reason === 'too_large' ? 'Data input asesmen terlalu besar.' : 'Data input asesmen tidak valid.') };
    const rawBody: any = parsedBody.value;
    const requestedId = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody) ? rawBody.clientDocumentId : undefined;
    if (requestedId !== undefined && (typeof requestedId !== 'string' || !ASSESSMENT_UUID.test(requestedId))) return { response: Errors.badRequest(c, 'Identitas dokumen asesmen tidak valid.') };
    const validation = validate(createAssessmentSchema, rawBody);
    if (!validation.success) return { response: Errors.validation(c, 'Data input asesmen tidak valid', validation.errors) };
    const body: any = { ...validation.data, clientDocumentId: requestedId || crypto.randomUUID() };
    if (!(body.jumlahPG + body.jumlahIsian + body.jumlahUraian)) return { response: Errors.badRequest(c, 'Minimal harus ada 1 butir soal yang dibuat (PG, Isian, atau Uraian).') };
    return { body, clientDocumentId: body.clientDocumentId, identityProvided: !!requestedId };
}

async function admitAssessmentAI(c: any) {
    // Run the shared middleware as an adapter so it retains its exact policy,
    // configured defaults, and response behavior without a second SQL path.
    return await requireAIAdmission(c, async () => {}) || null;
}

async function reserveAssessmentGeneration(c: any, body: any, user: any, channel: 'normal' | 'sse', identityProvided: boolean) {
    const clientDocumentId = body.clientDocumentId;
    delete body.clientDocumentId;
    const replayOnly = c.req.header('X-Assessment-Replay-Only') === '1';
    if (replayOnly && !identityProvided) return { response: c.json({ success: false, message: 'Identitas dokumen diperlukan untuk pemulihan.' }, 409) };
    if (replayOnly) {
        const record = await loadAssessmentGenerationRequest(c.env.DB, Number(user.id), clientDocumentId);
        if (!record || record.state !== 'completed') return { response: c.json({ success: false, message: 'Hasil tersimpan tidak tersedia.' }, 409) };
        if (record.requestHash !== await hashKisiAssessmentSemanticInput(body)) return { response: c.json({ success: false, message: 'Masukan tidak cocok dengan hasil tersimpan.' }, 409) };
        return { replay: await assessmentGenerationReplay(c, record, clientDocumentId, channel) };
    }
    const result = await acquireAssessmentGenerationRequest(c.env.DB, { ownerId: Number(user.id), clientDocumentId, semanticInput: body });
    if (result.kind === 'conflict') return { response: c.json({ success: false, code: result.code, message: 'Permintaan asesmen sebelumnya masih berjalan atau telah berakhir.' }, 409) };
    if (result.kind === 'completed') return { replay: await assessmentGenerationReplay(c, result.record, clientDocumentId, channel) };
    // Make the owned reservation visible to the route's outer error handler before
    // admission executes, so an admission storage error cannot strand it as running.
    (c as any).set('assessmentGenerationFence', result.fence);
    const admissionError = await admitAssessmentAI(c);
    if (admissionError) {
        await endAssessmentGenerationRequest(c.env.DB, result.fence, 'failed', 'AI_ADMISSION_REJECTED');
        return { response: admissionError };
    }
    return { fence: { ...result.fence, ...(channel === 'sse' ? { jobId: c.req.header('X-AI-Job-Id') || undefined } : {}) } as AssessmentGenerationFence };
}

async function assessmentGenerationReplay(c: any, record: any, clientDocumentId: string, channel: 'normal' | 'sse') {
    if (record.packageId) {
        const row: any = await c.env.DB.prepare(`SELECT id,revision,content,content_hash,is_public,moderation_status,legacy_compat,is_hidden FROM bank_soal WHERE id=? AND user_id=? AND client_document_id=?`).bind(record.packageId, record.ownerId, clientDocumentId).first();
        if (!row) return c.json({ success: false, message: 'Paket hasil tersimpan tidak lagi tersedia.' }, 409);
        try {
            const current = normalizeAssetUrls(JSON.parse(row.content), row.id);
            const data = current.content;
            data._persistence = { packageId: row.id, revision: row.revision, saveStatus: 'saved', contentHash: row.content_hash, visibility: { is_public: row.is_public, moderation_status: row.moderation_status, legacy_compat: row.legacy_compat, is_hidden: row.is_hidden } };
            data.clientDocumentId = clientDocumentId;
            return replayResponse(c, channel, { success: true, data });
        } catch { return c.json({ success: false, message: 'Hasil tersimpan tidak valid.' }, 409); }
    }
    const data: any = record.result;
    if (!data || data._persistence?.saveStatus !== 'failed') return c.json({ success: false, message: 'Hasil tersimpan tidak tersedia.' }, 409);
    data.clientDocumentId = clientDocumentId;
    return replayResponse(c, channel, { success: true, data });
}

function replayResponse(c: any, channel: 'normal' | 'sse', result: any) {
    if (channel === 'normal') return successResponse(c, result.data);
    const generation = result.data?._generation;
    const warnings = Array.isArray(generation?.warnings) ? generation.warnings : [];
    const replay = { ...result, partial: Boolean(generation?.partial), warnings };
    return streamSSE(c, async stream => { await stream.writeSSE({ event: 'done', data: JSON.stringify(replay) }); });
}

// Helper autentikasi pengguna dari sesi cookie atau Authorization bearer header
async function getAuthenticatedUser(c: any): Promise<any | null> {
    try {
        const cookieHeader = c.req.header('Cookie') || c.req.header('cookie') || c.req.raw?.headers?.get('cookie') || c.req.raw?.headers?.get('Cookie') || '';
        const authHeader = c.req.header('Authorization') || c.req.header('authorization');
        const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined;
        const sessionId = getCookie(cookieHeader, 'session') || bearerToken;
        if (!sessionId) return null;
        return await getCurrentUser(c.env.DB, sessionId);
    } catch (_) {
        return null;
    }
}

// Endpoint referensi Capaian Pembelajaran resmi BSKAP No. 046 Tahun 2025 (atau Database Admin)
kisi.get('/cp-reference', async (c) => {
    const mapel = c.req.query('mataPelajaran') || c.req.query('mapel') || '';
    const kelas = c.req.query('jenjangKelas') || c.req.query('kelas') || '';
    const officialCP = await getDynamicCP(c.env.DB, mapel, kelas);
    const fase = getFaseFromKelas(kelas);
    const elements = await getDynamicCPElements(c.env.DB, mapel, kelas);

    return successResponse(c, {
        mataPelajaran: mapel,
        jenjangKelas: kelas,
        fase,
        cp: officialCP || '',
        elements: elements || {},
        source: (mapel.toLowerCase().includes('agama') || mapel.toLowerCase().includes('paibp'))
            ? 'Keputusan Kepala BKPDM No. 020 Tahun 2026'
            : (mapel.toLowerCase().includes('sunda') || mapel.toLowerCase().includes('tatanen') || mapel.toLowerCase().includes('akpk'))
                ? 'Muatan Lokal Kurikulum Merdeka'
                : 'Keputusan Kepala BSKAP No. 046 Tahun 2025'
    });
});

// Endpoint katalog template visual stimulus SVG untuk frontend picker & integrasi modul
kisi.get('/visual-catalog', async (c) => {
    const catalog = getVisualCatalog();
    return successResponse(c, catalog);
});

// Endpoint on-demand visual render untuk pratinjau / custom diagram manual
kisi.post('/visual-render', async (c) => {
    try {
        const body = await c.req.json();
        const { type, params, caption } = body;
        if (!type) {
            return Errors.badRequest(c, 'Parameter type wajib disertakan');
        }
        const result = generateVisualStimulus({ type, params, caption });
        if (!result) {
            return Errors.notFound(c, `Tipe visual stimulus "${type}" tidak ditemukan`);
        }
        return successResponse(c, result);
    } catch (e: any) {
        return Errors.internal(c, e.message || 'Gagal merender stimulus visual');
    }
});

const PROXY_IMAGE_ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const PROXY_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MiB

export function isBlockedProxyHost(rawHostname: string): boolean {
    const hostname = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
    if (!hostname) return true;
    const probe = validateOutboundAiUrl(`https://${hostname.includes(':') ? `[${hostname}]` : hostname}/`);
    return !probe.ok;
}

// Endpoint proxy image untuk bypass CORS pada ekspor DOCX / Client-side rendering (misal Vultr Serverless Inference)
kisi.get('/proxy-image', requireSession, async (c) => {
    const targetUrl = c.req.query('url');
    if (!targetUrl) {
        return Errors.badRequest(c, 'Parameter url wajib disertakan');
    }

    try {
        let preParsed: URL;
        try {
            preParsed = new URL(targetUrl.trim());
        } catch {
            return Errors.badRequest(c, 'Format URL tidak valid');
        }
        if (preParsed.protocol !== 'http:' && preParsed.protocol !== 'https:') {
            return Errors.badRequest(c, 'Protokol URL tidak didukung');
        }
        const validated = validateOutboundAiUrl(targetUrl);
        if (!validated.ok) {
            return Errors.forbidden(c, validated.reason);
        }
        const parsed = validated.url;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        let resp: Response;
        try {
            resp = await fetchNoRedirect(parsed.toString(), {
                headers: {
                    'User-Agent': 'RuangKKG/2.0 (education)',
                    'Accept': 'image/png,image/jpeg,image/webp,image/gif;q=0.9'
                },
                signal: controller.signal
            });
        } catch (fetchErr: any) {
            if (String(fetchErr?.message || '').includes('Redirect HTTP')) {
                return Errors.forbidden(c, 'Redirect pada proxy gambar tidak diizinkan');
            }
            throw fetchErr;
        } finally {
            clearTimeout(timer);
        }

        if (!resp.ok) {
            return c.text(`Gagal mengunduh gambar dari sumber eksternal (status: ${resp.status})`, 502);
        }

        const rawContentType = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!PROXY_IMAGE_ALLOWED_TYPES.has(rawContentType)) {
            return c.json({ success: false, error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Tipe konten gambar tidak didukung' } }, 415);
        }

        const declaredLength = Number(resp.headers.get('content-length') || '0');
        if (Number.isFinite(declaredLength) && declaredLength > PROXY_IMAGE_MAX_BYTES) {
            return c.json({ success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Ukuran gambar melebihi batas maksimal 5 MiB' } }, 413);
        }

        let bodyBytes: Uint8Array;
        if (resp.body && typeof resp.body.getReader === 'function') {
            const reader = resp.body.getReader();
            const chunks: Uint8Array[] = [];
            let totalBytes = 0;
            try {
                while (true) {
                    const { done, value } = await reader.read();
                    if (done) break;
                    if (!value) continue;
                    totalBytes += value.byteLength;
                    if (totalBytes > PROXY_IMAGE_MAX_BYTES) {
                        await reader.cancel().catch(() => {});
                        return c.json({ success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Ukuran gambar melebihi batas maksimal 5 MiB' } }, 413);
                    }
                    chunks.push(value);
                }
            } finally {
                reader.releaseLock();
            }
            bodyBytes = new Uint8Array(totalBytes);
            let offset = 0;
            for (const chunk of chunks) {
                bodyBytes.set(chunk, offset);
                offset += chunk.byteLength;
            }
        } else {
            const buf = await resp.arrayBuffer();
            if (buf.byteLength > PROXY_IMAGE_MAX_BYTES) {
                return c.json({ success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: 'Ukuran gambar melebihi batas maksimal 5 MiB' } }, 413);
            }
            bodyBytes = new Uint8Array(buf);
        }

        const magicType = detectRasterImageMagic(bodyBytes);
        if (!magicType) {
            return c.json({ success: false, error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Isi berkas bukan gambar raster yang valid' } }, 415);
        }
        const safeMime = magicType === 'jpg' ? 'image/jpeg' : `image/${magicType}`;

        return new Response(bodyBytes as unknown as BodyInit, {
            status: 200,
            headers: {
                'Content-Type': safeMime,
                'Content-Security-Policy': "default-src 'none'; sandbox",
                'X-Content-Type-Options': 'nosniff',
                'Cache-Control': 'private, max-age=86400'
            }
        });
    } catch (err: any) {
        return Errors.internal(c, 'Proxy image error: ' + (err.message || 'unknown error'));
    }
});

// Helper: normalisasi metadata kisi-kisi untuk setiap butir soal
export const normalizeItemKisiMetadata = (item: any, defaultBentuk: string, defaultNo: number, fallbackCP: string, fallbackMateri: string) => {
    if (!item) return item;
    item.no = item.no || defaultNo;
    item.cp = (item.cp && String(item.cp).trim()) || (fallbackCP && String(fallbackCP).trim()) || `Murid dapat memahami dan menerapkan konsep dasar ${fallbackMateri || 'materi terkait'}.`;
    item.materi = (item.materi && String(item.materi).trim()) || fallbackMateri || 'Materi Pokok';
    if (!item.indikator || !String(item.indikator).trim()) {
        item.indikator = `Disajikan pertanyaan mengenai ${item.materi}, murid dapat menentukan jawaban yang tepat.`;
    }
    // Standardisasi Level Kognitif ke L1, L2, L3 (Puspendik / BSKAP)
    const rawLevel = String(item.level || '').toUpperCase();
    if (
        rawLevel.includes('L3') || rawLevel.includes('HOTS') ||
        rawLevel.includes('C4') || rawLevel.includes('C5') || rawLevel.includes('C6') ||
        rawLevel.includes('PENALARAN') || rawLevel.includes('ANALISIS') ||
        rawLevel.includes('EVALUASI') || rawLevel.includes('KREASI') ||
        rawLevel.includes('MENGANALISIS') || rawLevel.includes('MENGEVALUASI')
    ) {
        item.level = 'L3';
    } else if (
        rawLevel.includes('L2') || rawLevel.includes('MOTS') ||
        rawLevel.includes('C3') || rawLevel.includes('APLIKASI') ||
        rawLevel.includes('PENERAPAN') || rawLevel.includes('MENERAPKAN')
    ) {
        item.level = 'L2';
    } else {
        item.level = 'L1';
    }
    item.bentuk = item.bentuk || defaultBentuk;
    return item;
};

/** Resolve the single CP string that is used by assessment prompts and snapshot that exact value. */
export async function resolveAssessmentCurriculumProvenance(
    db: any,
    mataPelajaran: string,
    jenjangKelas: string,
    suppliedCP?: unknown
) {
    const userCP = suppliedCP != null && String(suppliedCP).trim() ? String(suppliedCP).trim() : null;
    const resolved = userCP
        ? { text: userCP, origin: 'user-input' as const, subject: mataPelajaran || '', phase: getFaseFromKelas(jenjangKelas) || '' }
        : await getDynamicCPWithSource(db, mataPelajaran, jenjangKelas);
    const elementsResolved = await getDynamicCPElementsWithSource(db, mataPelajaran, jenjangKelas);
    const cpText = resolved.text || '';
    const elementsText = elementsResolved.elements ? JSON.stringify(elementsResolved.elements, null, 2) : '';
    const components: Record<string, { text: string; origin: 'd1' | 'static' | 'user-input' }> = {
        cp: { text: cpText, origin: resolved.origin },
    };
    if (elementsText) components.elements = { text: elementsText, origin: elementsResolved.origin };
    const provenance = await recordCurriculumSnapshot({
        db,
        subject: mataPelajaran || resolved.subject,
        phase: resolved.phase || getFaseFromKelas(jenjangKelas) || '',
        components,
        regulationLabel: resolved.origin === 'd1' ? resolved.regulationLabel : elementsResolved.regulationLabel || undefined,
    });
    const attribution = resolved.origin === 'user-input'
        ? 'masukan guru (belum ditinjau)'
        : resolved.origin === 'd1'
            ? `entri katalog D1 yang belum ditinjau${resolved.regulationLabel ? `; label tersimpan: ${resolved.regulationLabel}` : ''}`
            : 'fallback katalog statis aplikasi yang belum ditinjau';
    const elementsAttribution = elementsResolved.origin === 'd1'
        ? `entri elemen katalog D1 yang belum ditinjau${elementsResolved.regulationLabel ? `; label tersimpan: ${elementsResolved.regulationLabel}` : ''}`
        : 'fallback elemen katalog statis aplikasi yang belum ditinjau';
    return { resolvedCP: cpText, resolvedElements: elementsText, provenance, attribution, elementsAttribution, origin: resolved.origin };
}

// Helper: bangun signature komprehensif dari konfigurasi visual stimulus
// Dipakai oleh Diversity Guard (collision check) dan registrasi stimulus (post-render)
export const buildStimulusSignature = (cfg: { type: string; params?: Record<string, any> }): string => {
    const p = cfg.params || {};
    let sig = cfg.type;
    if (p.pointer) sig += `:ptr=${p.pointer}`;
    if (p.model) sig += `:mod=${p.model}`;
    if (p.sila != null) sig += `:sila=${p.sila}`;
    if (p.start != null) sig += `:st=${p.start}`;
    if (p.end != null) sig += `:end=${p.end}`;
    if (p.objectType) sig += `:obj=${p.objectType}`;
    if (p.r != null) sig += `:r=${p.r}`;
    if (p.d != null) sig += `:d=${p.d}`;
    if (p.p != null) sig += `:p=${p.p}`;
    if (p.l != null) sig += `:l=${p.l}`;
    if (p.t != null) sig += `:t=${p.t}`;
    if (p.s != null) sig += `:s=${p.s}`;
    if (p.kaki != null) sig += `:kaki=${p.kaki}`;
    if (p.alas != null) sig += `:alas=${p.alas}`;
    if (p.tinggi != null) sig += `:tinggi=${p.tinggi}`;
    if (p.tinggiSegitiga != null) sig += `:tSeg=${p.tinggiSegitiga}`;
    if (p.panjang != null) sig += `:pjg=${p.panjang}`;
    if (p.atasAlas != null) sig += `:atas=${p.atasAlas}`;
    if (p.bawahAlas != null) sig += `:bawah=${p.bawahAlas}`;
    if (p.d1 != null) sig += `:d1=${p.d1}`;
    if (p.d2 != null) sig += `:d2=${p.d2}`;
    if (p.derajat != null) sig += `:deg=${p.derajat}`;
    if (p.pembagi != null) sig += `:pbg=${p.pembagi}`;
    if (p.diarsir != null) sig += `:ars=${p.diarsir}`;
    if (p.jam != null) sig += `:jam=${p.jam}`;
    if (p.menit != null) sig += `:mnt=${p.menit}`;
    if (p.kolom != null) sig += `:kol=${p.kolom}`;
    if (p.baris != null) sig += `:brs=${p.baris}`;
    if (p.bentuk) sig += `:bentuk=${p.bentuk}`;
    if (p.bangun) sig += `:bangun=${p.bangun}`;
    if (p.ikon) sig += `:ikon=${p.ikon}`;
    if (p.labelA) sig += `:lblA=${p.labelA}`;
    if (p.labelB) sig += `:lblB=${p.labelB}`;
    if (p.aSaja != null) sig += `:aSaja=${p.aSaja}`;
    if (p.irisan != null) sig += `:irisan=${p.irisan}`;
    if (p.bSaja != null) sig += `:bSaja=${p.bSaja}`;
    if (Array.isArray(p.titik)) sig += `:titik=${p.titik.map((pt: any) => `${pt.label || ''}:${pt.x},${pt.y}`).join(';')}`;
    if (Array.isArray(p.segmen)) sig += `:seg=${p.segmen.map((s: any) => `${s.p}x${s.l}`).join(';')}`;
    if (Array.isArray(p.labels)) sig += `:lbl=${p.labels.join(',')}`;
    if (Array.isArray(p.data)) sig += `:dat=${p.data.join(',')}`;
    if (p.judul) sig += `:jdl=${p.judul}`;
    if (p.min != null) sig += `:min=${p.min}`;
    if (p.max != null) sig += `:max=${p.max}`;
    if (p.pola) sig += `:pola=${p.pola}`;
    if (p.utuh != null) sig += `:utuh=${p.utuh}`;
    if (p.interaksi) sig += `:int=${p.interaksi}`;
    if (p.peristiwa) sig += `:prst=${p.peristiwa}`;
    const represented = new Set(['pointer', 'model', 'sila', 'start', 'end', 'objectType', 'r', 'd', 'p', 'l', 't', 's',
        'kaki', 'alas', 'tinggi', 'tinggiSegitiga', 'panjang', 'atasAlas', 'bawahAlas', 'd1', 'd2', 'derajat',
        'pembagi', 'diarsir', 'jam', 'menit', 'kolom', 'baris', 'bentuk', 'bangun', 'ikon', 'labelA', 'labelB',
        'aSaja', 'irisan', 'bSaja', 'titik', 'segmen', 'labels', 'data', 'judul', 'min', 'max', 'pola', 'utuh',
        'interaksi', 'peristiwa']);
    const stable = (value: any, depth = 0): any => depth > 5 ? null : Array.isArray(value)
        ? value.slice(0, 64).map(item => stable(item, depth + 1))
        : value && typeof value === 'object'
            ? Object.fromEntries(Object.keys(value).sort().slice(0, 64).map(key => [key, stable(value[key], depth + 1)]))
            : typeof value === 'string' ? value.slice(0, 1024) : value;
    const extras = Object.fromEntries(Object.keys(p).filter(key => !represented.has(key)).sort().map(key => [key, stable(p[key])]));
    if (Object.keys(extras).length) sig += `:extra=${JSON.stringify(extras)}`;
    return sig;
};

// Helper: selesaikan visual stimulus untuk butir soal (SVG Parametrik vs Wikimedia Commons vs Fallback)
// SVG boleh dipakai ulang untuk butir berbeda; kesesuaian stimulus tetap diperiksa.
export const resolveQuestionVisualStimulus = async (
    q: any,
    mataPelajaran: string,
    topik: string,
    unsplash: UnsplashService | null,
    usedStimulusSignatures?: Set<string>,
    usedImageUrls?: Set<string>,
    usedImageIds?: Set<string>,
    forcePhotoOnly: boolean = false
): Promise<void> => {
    // Tabel Markdown adalah stimulus teks; jangan menambahkan gambar kedua kalinya.
    if (hasMarkdownTable(q?.soal)) {
        delete q.visual_stimulus;
        delete q.gambar_keyword;
        delete q.gambar_prompt_en;
        delete q.gambar;
        delete q.svg;
        delete q.imageUnavailable;
        delete q.imageRequired;
        delete q.visual_required;
        return;
    }
    // 1. Cek visual stimulus eksplisit dari AI
    const hadExplicitSpec = Boolean(!forcePhotoOnly && q.visual_stimulus && q.visual_stimulus.type);
    let visualCfg = forcePhotoOnly ? null : q.visual_stimulus;

    // 1b. Jika visualCfg belum ada atau tidak punya type, coba ekstrak dari visual_stimulus {...} yang tertulis di teks soal
    // SKIP jika forcePhotoOnly â€” langsung ke pencarian foto
    if (!forcePhotoOnly && (!visualCfg || !visualCfg.type)) {
        const vsMatch = String(q.soal || '').match(/visual_stimulus\s*:?\s*\{/i);
        if (vsMatch && vsMatch.index !== undefined) {
            const startIdx = q.soal.indexOf('{', vsMatch.index);
            let depth = 0;
            let jsonStr = '';
            for (let i = startIdx; i < q.soal.length; i++) {
                if (q.soal[i] === '{') depth++;
                else if (q.soal[i] === '}') {
                    depth--;
                    if (depth === 0) {
                        jsonStr = q.soal.substring(startIdx, i + 1);
                        break;
                    }
                }
            }
            if (jsonStr) {
                try {
                    const parsed = JSON.parse(jsonStr);
                    if (parsed && parsed.type) {
                        visualCfg = parsed;
                        q.visual_stimulus = parsed;
                    }
                } catch (e) {}
            }
        }
    }

    // 2. Jika tidak ada visual_stimulus atau kosong, jalankan deteksi cerdas dari teks soal, opsi, & kunci jawaban
    // SKIP jika forcePhotoOnly â€” tidak perlu auto-detect SVG
    if (!forcePhotoOnly && (!visualCfg || !visualCfg.type)) {
        let fullContext = String(q.soal || '');
        if (q.opsi && typeof q.opsi === 'object') {
            fullContext += ' ' + Object.entries(q.opsi).map(([k, v]) => `${k}. ${v}`).join(' ');
        }
        if (q.kunci) {
            fullContext += ` kunci: ${q.kunci}`;
            if (q.opsi && q.opsi[q.kunci]) {
                fullContext += ` jawaban: ${q.opsi[q.kunci]}`;
            }
        }
        if (q.pembahasan || q.penjelasan) {
            fullContext += ` pembahasan: ${q.pembahasan || q.penjelasan}`;
        }

        // GUARD: Untuk Pendidikan Pancasila / PKn, hanya auto-detect visual jika teks soal
        // secara eksplisit menyebut lambang/simbol/perisai/peta/struktur pemerintahan.
        // Mencegah false positive: soal tentang nilai/sikap/norma tidak boleh dipaksa pakai SVG.
        const isPancasilaMapel = /pancasila|pkn|kewarganegaraan/i.test(mataPelajaran);
        const soalLower = String(q.soal || '').toLowerCase();
        const hasPancasilaVisualKeyword = /perisai|lambang negara|garuda pancasila|lambang pancasila|simbol sila|struktur pemerintah|hirarki pemerintah|pemerintahan daerah|pemerintahan desa|struktur organisasi kelas|pengurus kelas|koperasi sekolah|peta indonesia|peta nusantara|peta kepulauan|norma masyarakat|norma kesopanan|norma kesusilaan|norma hukum|norma agama|rumah adat/i.test(soalLower);

        if (isPancasilaMapel && !hasPancasilaVisualKeyword) {
            // Mapel Pancasila/PKn tanpa kata kunci visual â†’ JANGAN auto-detect, biarkan tanpa gambar
            visualCfg = null;
        } else {
            // Distractors can name unrelated processes (e.g. kondensasi in an
            // evaporasi item). Use the stem before considering answer options.
            visualCfg = detectStimulusFromSoalText(String(q.soal || ''), mataPelajaran)
                || detectStimulusFromSoalText(fullContext, mataPelajaran);
        }
    }

    // 2b. REKONSILIASI ANGKA & UPGRADE SPESIFIK: parameter visual dari AI tidak boleh bertentangan dengan teks soal maupun kunci jawaban alat ukur.
    if (!forcePhotoOnly && visualCfg && visualCfg.type) {
        const answerText = (q.kunci && q.opsi && q.opsi[q.kunci]) ? String(q.opsi[q.kunci]) : '';
        visualCfg = reconcileStimulusWithSoalText(visualCfg, String(q.soal || ''), mataPelajaran, answerText) || visualCfg;
    }

    // 2c. DIVERSIFIKASI REPRESENTASI PECAHAN OTOMATIS (untuk slot fallback auto-detect tanpa menimpa stimulus bersama eksplisit):
    // jika pecahan_lingkaran sudah dipakai pada nomor sebelumnya, alihkan auto-detect ke pecahan_persegi / garis_bilangan_pecahan / pita_pecahan.
    if (!forcePhotoOnly && !hadExplicitSpec && visualCfg && visualCfg.type === 'pecahan_lingkaran' && usedStimulusSignatures && usedStimulusSignatures.size > 0) {
        const usedTypes = new Set(Array.from(usedStimulusSignatures).map((s) => s.split(':')[0]));
        const soalLow = String(q.soal || '').toLowerCase();
        const mustBeCircle = /(lingkaran|pizza|kue bundar|martabak|pie|roda)/i.test(soalLow);
        const pembagi = Number(visualCfg.params?.pembagi || 4);
        const diarsir = Number(visualCfg.params?.diarsir || 3);
        const utuh = Number(visualCfg.params?.utuh || 0);

        if (usedTypes.has('pecahan_lingkaran') && !mustBeCircle && utuh === 0) {
            if (!usedTypes.has('pecahan_persegi') && pembagi >= 2 && pembagi <= 12) {
                visualCfg = { type: 'pecahan_persegi', params: { totalKotak: pembagi, diarsir } };
            } else if (!usedTypes.has('garis_bilangan_pecahan') && pembagi >= 2 && pembagi <= 10) {
                visualCfg = { type: 'garis_bilangan_pecahan', params: { penyebut: pembagi, target: Math.min(diarsir, pembagi - 1) } };
            } else if (!usedTypes.has('pita_pecahan')) {
                visualCfg = { type: 'pita_pecahan', params: { label: 'X' } };
            }
        }
    }

    // SVGs may be shared by different questions. Never alter the diagram's
    // subject, parameters, or rendering solely because its signature was used.

    // 4. Jika visualCfg terdeteksi dan didukung oleh VisualEngine (SKIP jika forcePhotoOnly)
    if (!forcePhotoOnly && visualCfg && visualCfg.type) {
        const svgRes = generateVisualStimulus(visualCfg);
        if (svgRes) {
            const sig = buildStimulusSignature(visualCfg);
            usedStimulusSignatures?.add(sig);
            if (svgRes.dataUri) {
                usedImageUrls?.add(svgRes.dataUri);
            }

            q.gambar = {
                url: svgRes.dataUri,
                svg: svgRes.svg,
                credit: svgRes.credit,
                title: svgRes.title,
                type: 'svg'
            };
            // Persistence rebuilds SVGs from this specification, not from a trust
            // flag or the rendered bytes. Keep the exact detected/reconciled config.
            q.visual_stimulus = visualCfg;
            delete q.imageUnavailable;
            return;
        }
    }

    // 5. Khusus Matematika: WAJIB 100% SVG Dinamik Total. DILARANG memanggil generator foto AI (Z-Image-Turbo / Unsplash).
    const isMathSubject = /matematika/i.test(String(mataPelajaran || ''));
    if (isMathSubject) {
        if (questionNeedsDiagram(String(q.soal || ''))) {
            markQuestionImageUnavailable(q, 'required_diagram_missing');
        } else {
            delete q.visual_stimulus;
            delete q.gambar_keyword;
            delete q.gambar_prompt_en;
            delete q.gambar;
        }
        return;
    }

    // 6. Jika bukan SVG parametrik (Mapel Non-Matematika), cari gambar otentik.
    if (unsplash) {
        const soalTextLower = String(q.soal || '').toLowerCase();
        // Guard: Soal yang membutuhkan stimulus diagram/skema presisi berlabel (tanda panah, huruf X, pola urutan, alur)
        // Ketika forcePhotoOnly, skip guard ini â€” cari foto topik umum sebagai pelengkap visual
        const requiresDiagram = !forcePhotoOnly && /tanda\s+panah|panah\s+menunjuk|huruf\s+[a-z]|bagian\s+[a-z]|tanda\s+[a-z]|pola\s+warna|pola\s+bilangan|pola\s+gambar|diagram\s+alur|pohon\s+faktor|skema\s+alur|bernomor|tanda\s+tanya|\(\?\)|kotak\s+(?:kosong|berikut)|urutan\s+(?:gambar|pola)|simbol\s+sila|lambang\s+sila/i.test(soalTextLower);

        if (requiresDiagram) {
            markQuestionImageUnavailable(q, 'required_diagram_missing');
            delete q.visual_stimulus;
            delete q.gambar_keyword;
            delete q.gambar_prompt_en;
            return;
        }

        let bracketHint = '';
        const bracketMatch = String(q.soal || '').match(/\[(?:gambar|foto|diagram|ilustrasi|deskripsi)[^\]]*:?([^\]]*)\]/i);
        if (bracketMatch && bracketMatch[1]) {
            bracketHint = bracketMatch[1].trim();
        }

        const genericBlocklist = new Set([
            'educational diagram', 'diagram', 'diagram alur', 'foto', 'gambar',
            'soal', 'materi', 'asesmen', 'ujian', 'pelajaran', 'ilustrasi',
            'flowchart', 'skema', 'pola', 'pola warna', 'pola gambar', 'chart'
        ]);

        let searchKeyword = '';

        if (forcePhotoOnly) {
            // Untuk slot foto, langsung gunakan topik atau kunci jawaban sebagai keyword
            // karena gambar_keyword biasanya kosong (AI mengira akan pakai SVG)
            if (q.kunci && q.opsi && q.opsi[q.kunci]) {
                const answerText = String(q.opsi[q.kunci]).trim();
                if (answerText.length >= 3 && !genericBlocklist.has(answerText.toLowerCase())) {
                    searchKeyword = answerText;
                }
            }
            if (!searchKeyword) {
                searchKeyword = topik || '';
            }
        } else {
            searchKeyword = (q.gambar_keyword || visualCfg?.keyword || '').trim();
            if (!searchKeyword || genericBlocklist.has(searchKeyword.toLowerCase())) {
                if (/(?:perhatikan|amatilah|look\s+at)\s+(?:the\s+)?(?:gambar|picture|image)|siapakah|nama\s+tokoh|nama\s+benda|tokoh\s+pada\s+gambar|what\s+is\s+the\s+(?:taste|name|food|drink|animal|object)/i.test(soalTextLower) && q.kunci && q.opsi && q.opsi[q.kunci]) {
                    const answerText = String(q.opsi[q.kunci]).trim();
                    if (answerText.length >= 3) {
                        searchKeyword = answerText;
                    }
                }
            }
            if (!searchKeyword || genericBlocklist.has(searchKeyword.toLowerCase())) {
                searchKeyword = topik || '';
            }
        }

        // Jika keyword tetap kosong atau terlalu generik, batalkan pencarian foto acak
        if (!searchKeyword || genericBlocklist.has(searchKeyword.toLowerCase())) {
            console.warn(`[PhotoSlot] Soal ${q.no || '?'}: Keyword kosong/generik, skip foto`);
            markQuestionImageUnavailable(q, 'image_search_unavailable');
            delete q.visual_stimulus;
            return;
        }

        console.log(`[PhotoSlot] Soal ${q.no || '?'}: Mencari foto "${searchKeyword}" (forcePhotoOnly=${forcePhotoOnly})`);

        const promptEn = q.gambar_prompt_en || bracketHint || `${searchKeyword}, educational textbook illustration, clean white background, 2D art`;
        const subjectContext = `${mataPelajaran} ${topik}`;

        try {
            const img = await unsplash.searchImage(searchKeyword, q.soal, subjectContext, promptEn, usedImageUrls, usedImageIds);
            if (img && img.url) {
                const canonicalUrl = img.url.split('?')[0];
                const imgId = img.unsplashId || canonicalUrl;

                // Cegah duplikasi foto kembar di butir soal berbeda dalam satu paket
                if (usedImageUrls?.has(img.url) || usedImageUrls?.has(canonicalUrl) || usedImageIds?.has(imgId) || usedStimulusSignatures?.has(`url:${canonicalUrl}`)) {
                    console.warn(`[DiversityGuard] Soal ${q.no || '?'}: Duplicate photo URL rejected: ${canonicalUrl}`);
                    markQuestionImageUnavailable(q, 'duplicate_image_rejected');
                    delete q.visual_stimulus;
                    return;
                }

                usedImageUrls?.add(img.url);
                usedImageUrls?.add(canonicalUrl);
                usedImageIds?.add(imgId);
                usedStimulusSignatures?.add(`url:${canonicalUrl}`);
                usedStimulusSignatures?.add(`photo:${searchKeyword}`);
                const isAiImage = (img.source as string) === 'vultr-ai' || (img.source as string) === 'modelscope-ai';
                const providerTag = img.provider || ((img.source as string) === 'modelscope-ai' ? 'scope' : (img.source as string) === 'vultr-ai' ? 'vultr' : 'wiki');
                q.gambar = {
                    url: img.url,
                    credit: img.creditName,
                    type: isAiImage ? 'ai' : 'photo',
                    provider: providerTag
                };
                delete q.visual_stimulus;
            } else {
                markQuestionImageUnavailable(q, 'image_search_unavailable');
                delete q.visual_stimulus;
            }
        } catch (e) {
            console.error('Image search error:', e);
            markQuestionImageUnavailable(q, 'image_search_unavailable');
            delete q.visual_stimulus;
        }
    } else if (questionNeedsDiagram(q.soal) && !hasMarkdownTable(q.soal)) {
        markQuestionImageUnavailable(q, 'required_diagram_missing');
        delete q.visual_stimulus;
    }
};

import { sanitizeMuridString } from '../lib/terminology';
const SLUG_MAP: Record<string, string> = {
    vertex: 'vertex-proxy',
    gemini: 'gemini-flash',
    bedrock: 'bedrock-claude',
    mistral: 'mistral-large',
    z_ai: 'glm4-flash'
};

function sanitizeAssessmentQuestionText(q: any) {
    if (!q || typeof q !== 'object') return;
    for (const key of ['soal', 'indikator', 'tp', 'cp', 'elemen', 'pembahasan', 'rubrik', 'pertanyaan', 'petunjuk', 'clue']) {
        if (typeof q[key] === 'string') {
            q[key] = sanitizeMuridString(q[key]);
        }
    }
    if (q.opsi && typeof q.opsi === 'object') {
        for (const optKey of Object.keys(q.opsi)) {
            if (typeof q.opsi[optKey] === 'string') {
                q.opsi[optKey] = sanitizeMuridString(q.opsi[optKey]);
            }
        }
    }
    // Sanitasi kunci hanya jika berupa teks kalimat (bukan kode huruf A-D tunggal)
    if (typeof q.kunci === 'string' && q.kunci.trim().length > 2) {
        q.kunci = sanitizeMuridString(q.kunci);
    }
}

// Helper: Normalisasi kisi-kisi untuk seluruh butir soal (PG, Isian, Uraian)
function normalizeAssessmentItems(finalData: any, resolvedCP: string, topik: string, isianType: string, totalPG: number) {
    if (finalData.pg && Array.isArray(finalData.pg)) {
        finalData.pg.forEach((q: any, i: number) => {
            normalizeItemKisiMetadata(q, 'Pilihan Ganda', i + 1, resolvedCP, topik);
            sanitizeAssessmentQuestionText(q);
        });
    }

    if (finalData.isian?.data && Array.isArray(finalData.isian.data)) {
        const isianBentukLabel = isianType === 'Crossword' ? 'Teka-Teki Silang' : isianType === 'Menjodohkan' ? 'Menjodohkan' : 'Isian Singkat';
        finalData.isian.data.forEach((q: any, i: number) => {
            normalizeItemKisiMetadata(q, isianBentukLabel, (q.no || (totalPG + i + 1)), resolvedCP, topik);
            sanitizeAssessmentQuestionText(q);
        });
    }

    if (finalData.uraian && Array.isArray(finalData.uraian)) {
        finalData.uraian.forEach((q: any, i: number) => {
            const defaultUraianNo = (finalData.isian?.data?.length ? Math.max(...finalData.isian.data.map((x: any) => x.no || 0)) : totalPG) + i + 1;
            normalizeItemKisiMetadata(q, 'Uraian', (q.no || defaultUraianNo), resolvedCP, topik);
            sanitizeAssessmentQuestionText(q);
        });
    }
}

// Helper: Simpan telemetri dan persistensi ke Bank Soal secara aman & non-blocking
export async function saveAssessmentTelemetryAndBankSoal(
    db: D1Database,
    user: any,
    validated: any,
    finalData: any,
    preferredSlug?: string | null,
    generationFence?: AssessmentGenerationFence
) {
    let persistence: any = { packageId: null, revision: null, saveStatus: 'failed', imageWarnings: [] };
    const warnings: Array<{ questionNo: number | string; reason: string }> = [];
    // Never trust model-provided persistence metadata, and guarantee a server-owned
    // failure contract even if validation, image ingest, or package creation fails.
    delete finalData._persistence;
    finalData._persistence = persistence;
    // Image durability and package persistence are authoritative and independent
    // from best-effort analytics.
    let normalizedContent: any;
    let stagedAssets: import('../lib/assessment-assets').AssessmentAssetStage = new Map();
    try {
        if (!user?.id) throw new Error('authenticated_owner_required');
        const normalized = await normalizeAssessmentImages(db, user.id, finalData);
        normalizedContent = normalized.content;
        reconcileAuditWithImages(normalized.content);
        stagedAssets = normalized.stagedAssets;
        // The normalizer mutates the supplied object in place; retain that safe
        // normalized value for any fenced failed-save recovery result.
        warnings.push(...normalized.warnings);
        await ensureBankSoalTables(db);
        const created = await createOwnedAssessmentPackage(db, {
            ownerId: Number(user.id),
            clientDocumentId: validated.clientDocumentId || null,
            content: normalized.content,
            stagedAssets: normalized.stagedAssets,
            ...(generationFence ? { generationFence } : {}),
            metadata: {
                user_nama: user.nama || validated.namaGuru || 'Guru',
                sekolah: user.sekolah || validated.namaSekolah || '',
                mata_pelajaran: validated.mataPelajaran || '',
                topik: validated.topik || '',
                jenjang_kelas: validated.jenjangKelas || '',
                semester: validated.semester || null,
                jenis_ujian: validated.jenisUjian || null,
                capaian_pembelajaran: validated.capaianPembelajaran || null,
                jumlah_pg: validated.jumlahPG || 0,
                jumlah_isian: validated.jumlahIsian || 0,
                jumlah_uraian: validated.jumlahUraian || 0,
                isian_type: validated.isianType || 'Standard',
                hots_ratio: validated.hotsRatio || '30:40:30',
                ai_provider: preferredSlug || null,
            },
        });
        const packageContent = normalizeAssetUrls(created.content, created.packageId);
        for (const warning of packageContent.warnings) warnings.push({ questionNo: 0, reason: warning });
        for (const key of Object.keys(finalData)) delete finalData[key];
        Object.assign(finalData, packageContent.content);
        reconcileAuditWithImages(finalData);
        persistence = { packageId: created.packageId, revision: created.revision, saveStatus: created.saveStatus, imageWarnings: warnings };
        finalData._persistence = persistence;
    } catch (error) {
        if (generationFence && error instanceof AssessmentPackageSettlementUnknownError) throw error;
        if (generationFence && error instanceof AssessmentPackageWriteError && error.code === 'generation_fenced_conflict') throw error;
        console.warn('[BankSoal] Package save failed:', error instanceof Error ? error.message : 'unknown');
        if (generationFence && !normalizedContent) throw error;
        if (normalizedContent) {
            const uncommitted = new Set(stagedAssets.keys());
            for (const question of [...(normalizedContent.pg || []), ...(normalizedContent.isian?.data || []), ...(normalizedContent.uraian || [])]) {
                const image = question?.gambar;
                if (!image || typeof image !== 'object' || !uncommitted.has(image.assetId)) continue;
                delete image.assetId; delete image.url; delete image.mime; delete image.byteLength;
                image.imageUnavailable = true; image.imageUnavailableReason = 'image_unavailable';
            }
        }
        persistence = { packageId: null, revision: null, saveStatus: 'failed', imageWarnings: warnings };
        finalData._persistence = persistence;
        if (generationFence) {
            const settled = await completeAssessmentGenerationRequest(db, generationFence, { packageId: null, result: finalData });
            if (!settled.completed) throw new AssessmentGenerationSettlementError();
        }
    }
    try {
        await recordAIGeneration(db, {
            user_id: user?.id,
            user_nama: user?.nama || (validated.namaGuru || 'Guru'),
            sekolah: user?.sekolah || (validated.namaSekolah || 'SD Negeri Binaan'),
            feature_type: 'ASESMEN',
            mata_pelajaran: validated.mataPelajaran,
            topik: validated.topik,
            jenjang_kelas: validated.jenjangKelas,
            ai_provider: preferredSlug || undefined,
            duration_ms: Number(finalData?._generationDurationMs) || 0,
            ...extractAiMetaTelemetry(finalData),
        });

    } catch (e) {
        console.warn('[Telemetry] Save failed (non-blocking):', e);
    }
}

export function uniquePGQuestions(items: any[]): any[] {
    const seen = new Set<string>();
    return items.filter(q => {
        const stem = cleanPromptDebris(String(q?.soal || '')).toLowerCase().replace(/\s+/g, ' ').trim();
        if (!stem || seen.has(stem)) return false;
        seen.add(stem);
        return true;
    });
}

// Fill only missing slots after the hard quality gate, with bounded provider work.
// Each draft is audited before adoption; failed attempts preserve accepted items.
export async function refillMissingPG(finalData: any, options: {
    requested: number;
    generate: (count: number, startNo: number, stems: string[]) => Promise<any>;
    normalize: (items: any[]) => Promise<any[]>;
    verify: (draft: any) => Promise<unknown>;
    signal?: AbortSignal;
}): Promise<void> {
    const { requested, generate, normalize, verify, signal } = options;
    finalData.pg = uniquePGQuestions(finalData.pg || []).slice(0, requested);
    for (let attempt = 0; attempt < 2 && finalData.pg.length < requested; attempt++) {
        signal?.throwIfAborted();
        try {
            const count = Math.min(20, requested - finalData.pg.length);
            const result = await generate(count, finalData.pg.length + 1, finalData.pg.map((q: any) => q.soal));
            signal?.throwIfAborted();
            if (!Array.isArray(result?.pg)) continue;
            const accepted = finalData.pg.length;
            const candidates = uniquePGQuestions([...finalData.pg, ...result.pg]).slice(accepted, accepted + count);
            if (!candidates.length) continue;
            const normalizedCandidates = await normalize(candidates);
            normalizedCandidates.forEach((q: any, index: number) => { q.no = accepted + index + 1; });
            const deltaDraft: any = { pg: normalizedCandidates };
            await verify(deltaDraft);
            signal?.throwIfAborted();
            const verifiedAdditions = Array.isArray(deltaDraft.pg) ? deltaDraft.pg : [];
            finalData.pg = uniquePGQuestions([...finalData.pg, ...verifiedAdditions]).slice(0, requested);
            // A successful replacement supersedes earlier rejected candidates.
            if (deltaDraft._qualityGateDropped?.length) {
                finalData._qualityGateDropped = deltaDraft._qualityGateDropped;
            } else {
                delete finalData._qualityGateDropped;
            }
            if (finalData._audit && finalData.pg.length > 0) {
                finalData._audit.total_reviewed = finalData.pg.length;
                finalData._audit.passed_count = finalData.pg.filter((q: any) => q.audit?.status === 'verified').length;
                finalData._audit.repaired_count = finalData.pg.filter((q: any) => (q.audit?.repaired_fields || []).length > 0).length;
                finalData._audit.flagged_count = finalData.pg.filter((q: any) => q.audit?.status === 'flagged').length;
                finalData._audit.overall_quality_score = Math.round(
                    finalData.pg.reduce((sum: number, q: any) => sum + (q.audit?.quality_score || 0), 0) / finalData.pg.length
                );
            }
            if (result._ai_meta) finalData._meta = result._ai_meta;
        } catch (error) {
            signal?.throwIfAborted();
            console.warn('[Kisi] PG refill unavailable; retaining audited partial results.');
            break;
        }
    }
    finalData.pg.forEach((q: any, index: number) => { q.no = index + 1; });
}

export function pgRefillPrompt(base: string, stems: string[], jenjangKelas?: string): string {
    const optionRange = isEarlyGradeAssessment(jenjangKelas) ? 'A-C' : 'A-D';
    return `${base}\nPELENGKAP JUMLAH PG: Buat hanya butir baru sebanyak yang diminta, dengan opsi ${optionRange} lengkap dan kunci valid. Gunakan teks/tabel mandiri tanpa gambar. Jangan mengulang atau memparafrase pertanyaan yang sudah diterima berikut (data JSON):\n${JSON.stringify(stems)}`;
}

// Pipeline 1: Deduplikasi, Image Scoring & Stimulus Enrichment untuk Soal Pilihan Ganda
export async function enrichAndNormalizePG(
    pgArray: any[],
    options: {
        mataPelajaran: string;
        topik: string;
        isGambarEnabled: boolean;
        unsplash: UnsplashService | null;
        exactImageCount: number;
    }
): Promise<any[]> {
    const { mataPelajaran, topik, isGambarEnabled, unsplash, exactImageCount } = options;

    // Compare complete stems: a shared introduction/table is not a duplicate.
    const deduped = uniquePGQuestions(pgArray);

    // Renumber setelah dedup
    deduped.forEach((q: any, i: number) => { q.no = i + 1; });

    for (const q of deduped) {
        if (q.visual_stimulus && (!q.visual_stimulus.type || q.visual_stimulus.type === 'none')) {
            delete q.visual_stimulus;
        }
        if (q.gambar && typeof q.gambar === 'object' && Object.keys(q.gambar).length === 0) delete q.gambar;
    }

    // Tabel Markdown sudah menjadi stimulus mandiri; butir seperti ini tidak boleh
    // meminta gambar tambahan (mencegah tabel + placeholder gambar sekaligus).
    for (const q of deduped) {
        if (!hasMarkdownTable(q.soal)) continue;
        delete q.visual_stimulus;
        delete q.gambar_keyword;
        delete q.gambar_prompt_en;
        delete q.gambar;
        delete q.svg;
        delete q.imageUnavailable;
        delete q.visual_required;
        if (q.imageRequired === true) q.imageRequired = false;
    }

    const targetSelected = new Set<any>();

    // Enforce exact image count jika visual stimulus aktif
    // SPLIT STRATEGY: Khusus Matematika 100% SVG Dinamik Presisi. Mapel lain bagi 50/50 antara SVG dan Foto AI.
    if (isGambarEnabled && exactImageCount > 0 && deduped.length > 0) {
        const isMath = /matematika/i.test(mataPelajaran);
        const svgSlots = isMath ? exactImageCount : Math.ceil(exactImageCount / 2);   // Matematika 100% SVG
        const photoSlots = isMath ? 0 : exactImageCount - svgSlots;                   // Foto 0 untuk Matematika

        const scoredQuestions = deduped
            .filter((q: any) => !hasMarkdownTable(q.soal))
            .map((q: any, index: number) => {
            let score = 0;
            let svgAffinity = 0;   // Semakin tinggi = lebih cocok untuk SVG
            let photoAffinity = 0; // Semakin tinggi = lebih cocok untuk Foto
            const soalText = String(q.soal || '').toLowerCase();

            if (q.visual_stimulus && q.visual_stimulus.type) { score += 20; svgAffinity += 30; }
            if (q.gambar_keyword && q.gambar_keyword.trim() !== '') { score += 10; photoAffinity += 25; }
            if (q.gambar_prompt_en && q.gambar_prompt_en.trim() !== '') { photoAffinity += 15; }

            // Prioritas tertinggi (+35): Soal yang naskahnya secara intrinsik merujuk pada gambar
            if (/(?:perhatikan|amatilah|look\s+at)\s+(?:the\s+)?(?:gambar|foto|diagram|ilustrasi|picture|image)|(?:pada\s+gambar|in\s+the\s+picture|based\s+on\s+the\s+picture)|gambar\s+di\s+bawah/i.test(soalText)) score += 35;
            if (soalText.includes('gambar') || soalText.includes('picture') || soalText.includes('image') || soalText.includes('diagram') || soalText.includes('bagan') || soalText.includes('skema') || soalText.includes('kalender') || soalText.includes('pohon') || soalText.includes('grafik') || soalText.includes('peta')) score += 5;
            if (soalText.includes('perhatikan') || soalText.includes('look at') || soalText.includes('berikut') || soalText.includes('amatilah')) score += 3;

            // SVG affinity: konten diagram, geometri, siklus, organ, rangkaian
            if (/diagram|bangun|sudut|pecahan|siklus|organ|rangkaian|grafik|jam|waktu|termometer|peta|kompas|tata surya|alur/i.test(soalText)) svgAffinity += 20;
            // Photo affinity: konten objek konkret, hewan, tumbuhan, tokoh, alat
            if (/hewan|tumbuhan|buah|sayur|makanan|minuman|olahraga|alat|bola|raket|tokoh|pahlawan|profesi|baju|rumah|kendaraan|food|drink|animal|taste/i.test(soalText)) photoAffinity += 20;

            return { q, index, score, svgAffinity, photoAffinity };
        });

        // Kriteria apakah butir soal MEMBUTUHKAN diagram struktural / skema berlabel (tanda panah, huruf X, proses siklus):
        const requiresDiagramStructure = (q: any): boolean => {
            const text = String(q.soal || '').toLowerCase();
            if (q.visual_stimulus && q.visual_stimulus.type) return true;
            return /diagram|skema|bagan|alur|siklus|rantai\s+makanan|jaring|organ|rangkaian|bangun|sudut|pecahan|garis\s+bilangan|tanda\s+panah|huruf\s+[a-dx]|tanda\s+x/i.test(text);
        };

        const prefersPhoto = (q: any): boolean => {
            const text = String(q.soal || '').toLowerCase();
            if (requiresDiagramStructure(q)) return false;
            if (q.gambar_keyword && q.gambar_keyword.trim() !== '') return true;
            return /hewan|tumbuhan|buah|sayur|makanan|minuman|olahraga|alat|bola|raket|tokoh|pahlawan|profesi|baju|rumah|kendaraan|food|drink|animal|embun|fenomena/i.test(text);
        };

        // Langkah 1: Pisahkan kandidat SVG dan kandidat Foto secara terarah
        const diagramCandidates = scoredQuestions
            .filter((item: any) => requiresDiagramStructure(item.q) || (item.q.visual_stimulus && item.q.visual_stimulus.type))
            .sort((a: any, b: any) => (b.svgAffinity + b.score) - (a.svgAffinity + a.score));

        const photoCandidates = scoredQuestions
            .filter((item: any) => !diagramCandidates.some((d: any) => d.q === item.q) && (prefersPhoto(item.q) || (item.q.gambar_keyword && item.q.gambar_keyword.trim()) || (item.q.gambar_prompt_en && item.q.gambar_prompt_en.trim())))
            .sort((a: any, b: any) => (b.photoAffinity + b.score) - (a.photoAffinity + a.score));

        const generalCandidates = scoredQuestions
            .filter((item: any) => !diagramCandidates.some((d: any) => d.q === item.q) && !photoCandidates.some((p: any) => p.q === item.q))
            .sort((a: any, b: any) => b.score - a.score);

        // Langkah 2: Distribusi cerdas dan terikat batas kuota (strictly bounded)
        // Menjamin: jika kuota = 2 butir (10 PG), tepat 1 SVG dan 1 Foto dialokasikan
        const svgList: any[] = [];
        const photoList: any[] = [];

        // Isi slot SVG (maksimal svgSlots butir)
        for (const item of diagramCandidates) {
            if (svgList.length < svgSlots) {
                svgList.push(item.q);
            }
        }

        // Isi slot Foto (maksimal photoSlots butir)
        for (const item of photoCandidates) {
            if (photoList.length < photoSlots && !svgList.includes(item.q)) {
                photoList.push(item.q);
            }
        }

        // Fallback jika salah satu pool kandidat kurang
        if (photoList.length < photoSlots) {
            const fallbackPool = [
                ...diagramCandidates.filter((d: any) => !svgList.includes(d.q)),
                ...generalCandidates
            ];
            for (const item of fallbackPool) {
                if (photoList.length < photoSlots && !svgList.includes(item.q) && !photoList.includes(item.q)) {
                    photoList.push(item.q);
                }
            }
        }

        if (svgList.length < svgSlots) {
            const fallbackPool = [
                ...(!isMath ? photoCandidates.filter((p: any) => !photoList.includes(p.q)) : []),
                ...generalCandidates
            ];
            for (const item of fallbackPool) {
                if (svgList.length < svgSlots && !svgList.includes(item.q) && !photoList.includes(item.q)) {
                    svgList.push(item.q);
                }
            }
        }

        const svgSet = new Set(svgList);
        const photoSet = new Set(photoList);
        for (const item of [...svgSet, ...photoSet]) targetSelected.add(item);

        console.log(`[VisualSplitter] Kuota: ${exactImageCount} total â†’ ${svgSet.size} SVG + ${photoSet.size} Foto`);

        const usedStimulusSignatures = new Set<string>();
        const usedImageUrls = new Set<string>();
        const usedImageIds = new Set<string>();

        const selectedQuestions: any[] = [];
        for (const q of deduped) {
            if (!targetSelected.has(q)) {
                skipGeneratedQuestionImage(q, 'image_not_selected');
            } else {
                selectedQuestions.push(q);
            }
        }

        const IMAGE_CONCURRENCY = 3;
        for (let i = 0; i < selectedQuestions.length; i += IMAGE_CONCURRENCY) {
            const batch = selectedQuestions.slice(i, i + IMAGE_CONCURRENCY);
            await Promise.allSettled(batch.map(async (q) => {
                if (svgSet.has(q)) {
                    // Slot SVG: Proses visual_stimulus -> SVG parametrik. Jika gagal, fallback otomatis ke foto.
                    await resolveQuestionVisualStimulus(q, mataPelajaran, topik, unsplash, usedStimulusSignatures, usedImageUrls, usedImageIds, false);
                } else {
                    // Slot Foto: Butir non-diagram konkret langsung cari foto AI (Vultr) / Wikimedia
                    delete q.visual_stimulus;
                    await resolveQuestionVisualStimulus(q, mataPelajaran, topik, unsplash, usedStimulusSignatures, usedImageUrls, usedImageIds, true);
                }
            }));

            // Jika ada bentrokan foto duplikat akibat fetch paralel, retry berurutan 1x dengan usedImageUrls terbaru
            for (const q of batch) {
                if (!svgSet.has(q) && q.imageUnavailable && q.imageUnavailableReason === 'duplicate_image_rejected') {
                    delete q.imageUnavailable;
                    delete q.imageUnavailableReason;
                    delete q.visual_stimulus;
                    await resolveQuestionVisualStimulus(q, mataPelajaran, topik, unsplash, usedStimulusSignatures, usedImageUrls, usedImageIds, true);
                }
            }
        }

        // =========================================================================
        // Keep the photo URL policy; SVG reuse is valid across distinct questions.
        // =========================================================================
        const seenCanonicalUrls = new Set<string>();

        for (const q of deduped) {
            if (q.gambar?.type === 'svg') continue;
            if (q.gambar && q.gambar.url) {
                const rawUrl = String(q.gambar.url).trim();
                const canonicalUrl = rawUrl.split('?')[0];

                if (seenCanonicalUrls.has(canonicalUrl) || seenCanonicalUrls.has(rawUrl)) {
                    console.warn(`[PacketDiversityGuard] Question #${q.no}: Duplicate image URL stripped (${canonicalUrl}).`);
                    markQuestionImageUnavailable(q, 'duplicate_image_rejected');
                    delete q.visual_stimulus;
                    delete q.gambar_keyword;
                    delete q.gambar_prompt_en;
                } else {
                    seenCanonicalUrls.add(canonicalUrl);
                    seenCanonicalUrls.add(rawUrl);
                }
            }

            // Do not rewrite image-dependent question text as a fallback for a missing image.
        }
    } else {
        for (const q of deduped) {
            skipGeneratedQuestionImage(q, 'image_generation_disabled');
        }
    }

    // Butir yang menuntut gambar tetapi tidak mendapatkannya harus terlihat oleh guru
    // sebagai kegagalan eksplisit, bukan soal tanpa gambar yang membingungkan siswa.
    // HANYA butir yang memang terpilih dalam kuota gambar (targetSelected) yang boleh ditandai jika gagal;
    // butir non-kuota yang sudah dilewati tidak boleh ditandai eror.
    for (const q of deduped) {
        if (!targetSelected.has(q)) continue;
        if (questionNeedsDiagram(q?.soal) && !hasMarkdownTable(q?.soal) && !q?.gambar && !q?.visual_stimulus) {
            markQuestionImageUnavailable(q, 'required_diagram_missing');
        }
    }

    return deduped;
}

// Pipeline 2: Normalisasi Soal Isian (Crossword / Menjodohkan / Isian Singkat) dan Soal Uraian
export function processIsianAndUraian(
    finalData: any,
    result: any,
    options: {
        totalPG: number;
        totalIsian: number;
        totalUraian: number;
        isianType?: string;
    }
) {
    const { totalPG, totalIsian, totalUraian, isianType } = options;
    const startNoIsian = totalPG + 1;

    // Handle Isian
    if (totalIsian > 0 && result?.isian) {
        finalData.isian = result.isian;
        finalData.isian.type = isianType || 'Standard';

        if (finalData.isian.data && Array.isArray(finalData.isian.data)) {
            finalData.isian.data = finalData.isian.data.slice(0, totalIsian);
            finalData.isian.data.forEach((q: any) => {
                delete q.gambar_keyword;
                q.soal = normalizeSoalMarkdown(q.soal);
                if (!q.gambar && !q.visual_stimulus) {
                    q.soal = q.soal
                        .replace(/(?:Look\s+at\s+the\s+picture!?\s*|Lihat\s+gambar!?\s*|Perhatikan\s+gambar\s*(?:berikut|di\s+bawah)!?\s*|Amatilah\s+gambar\s*(?:berikut|di\s+bawah)!?\s*)/gi, '')
                        .replace(/^\s*\(\s*(?:Lihat\s+gambar|Look\s+at\s+the\s+picture)[^)]*\)\s*/gi, '')
                        .trim();
                }
            });
        }

        if (isianType === 'Crossword' && finalData.isian.data) {
            const words = finalData.isian.data.map((q: any) => String(q.kunci));
            const cw = generateCrossword(words, startNoIsian);
            if (cw.success) {
                finalData.isian.crossword = cw;
                for (const p of cw.placements) {
                    if (p.originalIndex != null && finalData.isian.data[p.originalIndex]) {
                        finalData.isian.data[p.originalIndex].no = p.number;
                    }
                }
            }
        }
    } else {
        finalData.isian = null;
    }

    // Handle Uraian
    if (totalUraian > 0 && result?.uraian && Array.isArray(result.uraian)) {
        finalData.uraian = result.uraian.slice(0, totalUraian);
        finalData.uraian.forEach((q: any) => {
            delete q.gambar_keyword;
            q.soal = normalizeSoalMarkdown(q.soal);
        });

        if (finalData.isian && finalData.isian.data && finalData.isian.data.length > 0) {
            const maxIsianNo = Math.max(...finalData.isian.data.map((x: any) => x.no || 0));
            finalData.uraian.forEach((q: any, i: number) => {
                q.no = maxIsianNo + 1 + i;
            });
        }
    } else {
        finalData.uraian = [];
    }
}

// Pipeline 3: Finalisasi Matriks Kisi-Kisi & Simpan Telemetri/Bank Soal
export async function finalizeAssessmentPackage(
    finalData: any,
    options: {
        resolvedCP: string;
        topik: string;
        isianType?: string;
        totalPG: number;
        db?: D1Database;
        user?: any;
        bodyConfig?: any;
        preferredSlug?: string | null;
        generationFence?: AssessmentGenerationFence;
    }
) {
    const { resolvedCP, topik, isianType, totalPG, db, user, bodyConfig, preferredSlug, generationFence } = options;

    // The persistence contract is server-owned on every code path, including callers
    // that intentionally do not have a persistence binding.
    finalData._persistence = { packageId: null, revision: null, saveStatus: 'failed', imageWarnings: [] };
    // Normalisasi metadata kisi-kisi untuk seluruh butir soal (PG, Isian, Uraian)
    normalizeAssessmentItems(finalData, resolvedCP, topik, isianType || 'Standard', totalPG);

    // Telemetri & Bank Soal Persistence (non-blocking)
    if (db && bodyConfig) {
        await saveAssessmentTelemetryAndBankSoal(db, user, bodyConfig, finalData, preferredSlug || null, generationFence);
    }

    return finalData;
}

// Generate Asesmen (Soal) via AI (Standar)
kisi.post('/generate', requireSession, async (c) => {
    try {
        // 1. Auth Gate: Tolak request jika belum login
        const user = await getAuthenticatedUser(c);
        if (!user) {
            return Errors.unauthorized(c, 'Sesi telah berakhir atau belum login. Silakan login terlebih dahulu.');
        }

        // 2. Validasi Input Payload dengan Zod
        const parsedRequest = await readAssessmentGeneration(c);
        if ('response' in parsedRequest) return parsedRequest.response;
        const { body, clientDocumentId, identityProvided } = parsedRequest;
        const reservation = await reserveAssessmentGeneration(c, body, user, 'normal', identityProvided);
        if ('response' in reservation) return reservation.response;
        if ('replay' in reservation) return reservation.replay;
        const generationFence = reservation.fence;
        body.clientDocumentId = clientDocumentId;
        (c as any).set('assessmentGenerationFence', generationFence);
        const {
            namaSekolah, namaGuru, nipGuru, mataPelajaran, topik,
            jenjangKelas, semester, jenisUjian, capaianPembelajaran,
            jumlahPG, jumlahIsian, jumlahUraian,
            hotsRatio, isianType, aiProvider, useGambar
        } = body;

        const totalPG = jumlahPG || 0;
        const totalIsian = jumlahIsian || 0;
        const totalUraian = jumlahUraian || 0;

        const isGambarEnabled = useGambar !== false && useGambar !== 'false' && useGambar !== 0 && useGambar !== '0';

        // The exact resolved CP text is the prompt input and the content identity snapshot.
        const { resolvedCP, resolvedElements, provenance, attribution, elementsAttribution } = await resolveAssessmentCurriculumProvenance(c.env.DB, mataPelajaran, jenjangKelas, capaianPembelajaran);

        const ai = new AIService(c.env);
        ai.setAbortSignal(c.req.raw.signal);
        try { ai.setExecutionContext(c.executionCtx); } catch {}
        await ai.loadProviders(c.env.DB);

        const preferredSlug = aiProvider ? (SLUG_MAP[aiProvider] || aiProvider) : undefined;
        const finalData: any = { pg: [], isian: null, uraian: [] };
        finalData.clientDocumentId = clientDocumentId;

        const buildPrompt = (type: string, startNo: number, count: number, totalPrevPG = 0, enableImages = isGambarEnabled) =>
            buildAssessmentPrompt({
                type, startNo, count, totalPrevPG, totalIsian, totalUraian,
                mataPelajaran, topik, jenjangKelas, semester, resolvedCP, resolvedElements, curriculumAttribution: attribution, elementsAttribution, hotsRatio,
                isianType, isGambarEnabled: enableImages
            });

        // Generate PG
        if (totalPG > 0) {
            const effectiveGambarEnabled = shouldEnableVisualStimulusForTopic(mataPelajaran, topik, isGambarEnabled);
            const adaptiveQuota = calculateAdaptiveVisualQuota(mataPelajaran, topik, totalPG, jenjangKelas);
            const exactImageCount = effectiveGambarEnabled ? adaptiveQuota.exactImages : 0;
            const BATCH_SIZE = 20;
            const unsplash = effectiveGambarEnabled ? new UnsplashService(c.env) : null;

            for (let i = 0; i < totalPG; i += BATCH_SIZE) {
                const currentCount = Math.min(BATCH_SIZE, totalPG - i);
                const prompt = buildPrompt('pg', i + 1, currentCount);
                const result = await ai.generateJSON(prompt, preferredSlug);
                if (result?._ai_meta) finalData._meta = result._ai_meta;
                if (result?.pg && Array.isArray(result.pg)) {
                    finalData.pg.push(...result.pg);
                }
            }

            // Jalankan pipeline dedup, image scoring, & stimulus enrichment
            finalData.pg = await enrichAndNormalizePG(finalData.pg, {
                mataPelajaran,
                topik,
                isGambarEnabled: effectiveGambarEnabled,
                unsplash,
                exactImageCount
            });
        }

        // Generate Isian + Uraian
        if (totalIsian > 0 || totalUraian > 0) {
            const startNoIsian = totalPG + 1;
            const prompt = buildPrompt('isian', startNoIsian, totalIsian, totalPG);
            const result = await ai.generateJSON(prompt, preferredSlug);
            if (result?._ai_meta) finalData._meta = result._ai_meta;

            processIsianAndUraian(finalData, result, {
                totalPG,
                totalIsian,
                totalUraian,
                isianType
            });
        }

        // Quality Gate: Verifikasi forensik & auto-healing multi-tier sebelum finalisasi
        await runAssessmentQualityGate(ai, finalData, {
            mataPelajaran,
            topik,
            jenjangKelas,
            semester
        }, {
            preferredSlug
        });

        await refillMissingPG(finalData, {
            requested: totalPG,
            signal: c.req.raw.signal,
            generate: (count, startNo, stems) => ai.generateJSON(pgRefillPrompt(buildPrompt('pg', startNo, count, 0, false), stems, jenjangKelas), preferredSlug),
            normalize: items => enrichAndNormalizePG(items, { mataPelajaran, topik, isGambarEnabled: false, unsplash: null, exactImageCount: 0 }),
            verify: draft => runAssessmentQualityGate(ai, draft, { mataPelajaran, topik, jenjangKelas, semester }, { preferredSlug }),
        });

        if (Array.isArray(finalData.pg) && finalData.pg.length > 0) {
            rebalancePgAnswerKeys(finalData.pg, jenjangKelas);
        }

        Object.assign(finalData, attachCurriculumProvenance(finalData, provenance));
        const generationWarnings: string[] = [];
        const droppedItems = Array.isArray(finalData._qualityGateDropped) ? finalData._qualityGateDropped : [];
        delete finalData._qualityGateDropped;
        const dropReasons: Record<string, string> = {
            empty_option: 'opsi jawaban kosong',
            duplicate_options: 'opsi jawaban duplikat',
            missing_key: 'kunci jawaban tidak sesuai opsi',
            missing_options: 'opsi jawaban tidak tersedia',
        };
        for (const dropped of droppedItems) {
            generationWarnings.push(`Butir PG No. ${dropped.no} dibuang karena ${dropReasons[dropped.reason] || 'opsi jawaban tidak valid'}.`);
        }
        if (finalData.pg.length < totalPG) generationWarnings.push(`Soal PG tersedia ${finalData.pg.length} dari ${totalPG} yang diminta.`);
        if (finalData.uraian.length < totalUraian) generationWarnings.push(`Soal uraian tersedia ${finalData.uraian.length} dari ${totalUraian} yang diminta.`);
        finalData._generation = { partial: generationWarnings.length > 0, warnings: generationWarnings, requested: { pg: totalPG, isian: totalIsian, uraian: totalUraian } };

        // Finalisasi paket asesmen (Normalisasi matriks kisi-kisi, Telemetri, & Bank Soal)
        await finalizeAssessmentPackage(finalData, {
            resolvedCP,
            topik,
            isianType: isianType || 'Standard',
            totalPG,
            db: c.env.DB,
            user,
            bodyConfig: body,
            preferredSlug: preferredSlug || null,
            generationFence
        });

        finalData.clientDocumentId = clientDocumentId;

        return successResponse(c, finalData);

    } catch (e: any) {
        console.error('Asesmen Gen Error:', e);
        const fence = (c as any).get('assessmentGenerationFence') as AssessmentGenerationFence | undefined;
        if (fence) await endAssessmentGenerationRequest(c.env.DB, fence, e?.name === 'AbortError' ? 'cancelled' : 'failed', e?.name === 'AbortError' ? 'REQUEST_CANCELLED' : 'GENERATION_FAILED').catch(() => {});
        if (e instanceof AssessmentGenerationSettlementError || e instanceof AssessmentPackageWriteError && e.code === 'generation_fenced_conflict') {
            return c.json({ success: false, message: 'Hasil asesmen tidak dapat disimpan karena izin generasi telah berakhir.' }, 409);
        }
        return Errors.internal(c, e.message);
    }
});

// Generate Asesmen (Soal) via AI Stream (SSE - Live Monitor)
kisi.use('/generate-stream', requireSession);
kisi.post('/generate-stream', async (c) => {
    try {
        // 1. Auth Gate: Tolak request jika belum login
        const user = await getAuthenticatedUser(c);
        if (!user) {
            return Errors.unauthorized(c, 'Sesi telah berakhir atau belum login. Silakan login terlebih dahulu.');
        }

        // 2. Validasi Input Payload dengan Zod
        const parsedRequest = await readAssessmentGeneration(c);
        if ('response' in parsedRequest) return parsedRequest.response;
        const { body, clientDocumentId, identityProvided } = parsedRequest;
        const reservation = await reserveAssessmentGeneration(c, body, user, 'sse', identityProvided);
        if ('response' in reservation) return reservation.response;
        if ('replay' in reservation) return reservation.replay;
        const generationFence = reservation.fence;
        body.clientDocumentId = clientDocumentId;
        (c as any).set('assessmentGenerationFence', generationFence);
        const {
            namaSekolah, namaGuru, nipGuru, mataPelajaran, topik,
            jenjangKelas, semester, jenisUjian, capaianPembelajaran,
            jumlahPG, jumlahIsian, jumlahUraian,
            hotsRatio, isianType, aiProvider, useGambar
        } = body;

        const totalPG = jumlahPG || 0;
        const totalIsian = jumlahIsian || 0;
        const totalUraian = jumlahUraian || 0;

        const isGambarEnabled = useGambar !== false && useGambar !== 'false' && useGambar !== 0 && useGambar !== '0';
        const { resolvedCP, resolvedElements, provenance, attribution, elementsAttribution } = await resolveAssessmentCurriculumProvenance(c.env.DB, mataPelajaran, jenjangKelas, capaianPembelajaran);

        const ai = new AIService(c.env);
        ai.setAbortSignal(c.req.raw.signal);
        try { ai.setExecutionContext(c.executionCtx); } catch {}
        await ai.loadProviders(c.env.DB);

        const preferredSlug = aiProvider ? (SLUG_MAP[aiProvider] || aiProvider) : undefined;
        const finalData: any = { pg: [], isian: null, uraian: [] };
        finalData.clientDocumentId = clientDocumentId;
        const warnings: string[] = [];

        const buildPrompt = (type: string, startNo: number, count: number, totalPrevPG = 0, enableImages = isGambarEnabled) =>
            buildAssessmentPrompt({
                type, startNo, count, totalPrevPG, totalIsian, totalUraian,
                mataPelajaran, topik, jenjangKelas, semester, resolvedCP, resolvedElements, curriculumAttribution: attribution, elementsAttribution, hotsRatio,
                isianType, isGambarEnabled: enableImages
            });

        const job = await createStreamJob(c, 'kisi', body);
        if ('response' in job && job.response) {
            await endAssessmentGenerationRequest(c.env.DB, generationFence, 'failed', 'STREAM_JOB_REJECTED');
            if (job.response.status === 200) {
                return c.json({ success: false, message: 'Identitas proses SSE sudah digunakan atau telah berakhir.' }, 409);
            }
            return job.response;
        }
        const jobFence: AssessmentGenerationFence = { ...generationFence, jobId: job.id };
        (c as any).set('assessmentGenerationFence', jobFence);
        c.header('X-Accel-Buffering', 'no');
        return streamSSE(c, async (rawStream) => {
            const stream = job.attach(rawStream, ai);
            try {
                // Step 1: Analisis Kurikulum & CP
                await stream.writeSSE({
                    event: 'step',
                    data: JSON.stringify({
                        step: 1,
                        totalSteps: 6,
                        title: 'Analisis CP & Materi',
                        message: `Menelaah materi "${topik}" dengan CP dari ${attribution} (${jenjangKelas || 'SD'}).`,
                        percent: 15
                    })
                });

                // Callback pengalir token ke client (dilindungi dari error write stream)
                const onToken = async (token: string) => {
                    try {
                        await stream.writeSSE({
                            event: 'token',
                            data: JSON.stringify({ text: token })
                        });
                    } catch (_) {}
                };

                // Step 2: Generate Pilihan Ganda (PG)
                if (totalPG > 0) {
                    await stream.writeSSE({
                        event: 'step',
                        data: JSON.stringify({
                            step: 2,
                            totalSteps: 6,
                            title: 'Kisi-kisi & Butir PG',
                            message: `Merumuskan indikator kisi-kisi & menyusun ${totalPG} butir soal pilihan ganda...`,
                            percent: 35
                        })
                    });

                    const effectiveGambarEnabled = shouldEnableVisualStimulusForTopic(mataPelajaran, topik, isGambarEnabled);
                    const adaptiveQuota = calculateAdaptiveVisualQuota(mataPelajaran, topik, totalPG, jenjangKelas);
                    const exactImageCount = effectiveGambarEnabled ? adaptiveQuota.exactImages : 0;
                    const BATCH_SIZE = 20;
                    const unsplash = effectiveGambarEnabled ? new UnsplashService(c.env) : null;

                    for (let i = 0; i < totalPG; i += BATCH_SIZE) {
                        const currentCount = Math.min(BATCH_SIZE, totalPG - i);
                        const prompt = buildPrompt('pg', i + 1, currentCount);
                        const result = await ai.generateJSONStream(prompt, preferredSlug, onToken);
                        if (result?._ai_meta) finalData._meta = result._ai_meta;
                        if (result?.pg && Array.isArray(result.pg)) {
                            finalData.pg.push(...result.pg);
                        }
                    }

                    // Deduplikasi, image scoring & visual stimulus enrichment via pipeline terpadu
                    finalData.pg = await enrichAndNormalizePG(finalData.pg, {
                        mataPelajaran,
                        topik,
                        isGambarEnabled: effectiveGambarEnabled,
                        unsplash,
                        exactImageCount
                    });
                }

                // Step 3: Generate Isian + Uraian
                if (totalIsian > 0 || totalUraian > 0) {
                    await stream.writeSSE({
                        event: 'step',
                        data: JSON.stringify({
                            step: 3,
                            totalSteps: 6,
                            title: 'Kisi-kisi & Uraian',
                            message: `Merumuskan indikator isian (${totalIsian}) dan penalaran uraian L3 (${totalUraian})...`,
                            percent: 55
                        })
                    });

                    try {
                        const startNoIsian = totalPG + 1;
                        const prompt = buildPrompt('isian', startNoIsian, totalIsian, totalPG);
                        const result = await ai.generateJSONStream(prompt, preferredSlug, onToken);
                        if (result?._ai_meta) finalData._meta = result._ai_meta;

                        processIsianAndUraian(finalData, result, {
                            totalPG,
                            totalIsian,
                            totalUraian,
                            isianType
                        });
                    } catch (step3Err: any) {
                        job.signal.throwIfAborted();
                        if (!finalData.pg.length) throw step3Err;
                        warnings.push('Soal isian dan uraian belum selesai. Hasil PG tersedia untuk ditinjau; lengkapi bagian yang hilang sebelum digunakan.');
                        // Step 3 gagal (biasanya karena reasoning model menghabiskan token budget).
                        // Jika Step 2 (PG) sudah berhasil, JANGAN batalkan seluruh proses.
                        // Kirim warning ke client dan lanjutkan dengan data PG yang sudah ada.
                        console.warn(`[Kisi-Stream] Step 3 (Isian/Uraian) failed but continuing with partial data:`, step3Err.message);
                        await stream.writeSSE({
                            event: 'token',
                            data: JSON.stringify({ text: `\nâš ï¸ Soal Isian/Uraian gagal diproses (${step3Err.message?.substring(0, 80)}). Soal PG tetap ditampilkan.\n` })
                        });
                        finalData.isian = null;
                        finalData.uraian = [];
                    }
                }

                // Step 4: AI Verifikator & Quality Gate (Audit Forensik Mutu & Kaidah Puspendik)
                await stream.writeSSE({
                    event: 'step',
                    data: JSON.stringify({
                        step: 4,
                        totalSteps: 6,
                        title: 'Audit Kaidah Puspendik',
                        message: 'Audit forensik mutu: memverifikasi kebenaran kunci, kaidah Puspendik, & stimulus...',
                        percent: 75
                    })
                });

                await runAssessmentQualityGate(ai, finalData, {
                    mataPelajaran,
                    topik,
                    jenjangKelas,
                    semester
                }, {
                    preferredSlug,
                    onProgress: async (msg, pct) => {
                        try {
                            await stream.writeSSE({
                                event: 'step',
                                data: JSON.stringify({
                                    step: 4,
                                    totalSteps: 6,
                                    title: 'Audit Kaidah Puspendik',
                                    message: msg,
                                    percent: pct
                                })
                            });
                            await stream.writeSSE({
                                event: 'token',
                                data: JSON.stringify({ text: `\nðŸ›¡ï¸ [QualityGate] ${msg}\n` })
                            });
                        } catch (_) {}
                    }
                });

                await refillMissingPG(finalData, {
                    requested: totalPG,
                    signal: job.signal,
                    generate: async (count, startNo, stems) => {
                        await stream.writeSSE({ event: 'step', data: JSON.stringify({ step: 4, totalSteps: 6, title: 'Melengkapi PG', message: `Melengkapi ${count} butir PG unik setelah pemeriksaan mutu...`, percent: 88 }) });
                        return ai.generateJSONStream(pgRefillPrompt(buildPrompt('pg', startNo, count, 0, false), stems, jenjangKelas), preferredSlug, onToken);
                    },
                    normalize: items => enrichAndNormalizePG(items, { mataPelajaran, topik, isGambarEnabled: false, unsplash: null, exactImageCount: 0 }),
                    verify: draft => runAssessmentQualityGate(ai, draft, { mataPelajaran, topik, jenjangKelas, semester }, { preferredSlug }),
                });

                if (Array.isArray(finalData.pg) && finalData.pg.length > 0) {
                    rebalancePgAnswerKeys(finalData.pg, jenjangKelas);
                }

                // Step 5: Standarisasi & Normalisasi Matriks Kisi-Kisi
                await stream.writeSSE({
                    event: 'step',
                    data: JSON.stringify({
                        step: 5,
                        totalSteps: 6,
                        title: 'Rekap Tabel Matriks',
                        message: 'Merekapitulasi rumusan indikator, level kognitif L1-L3, dan format tabel matriks...',
                        percent: 90
                    })
                });

                Object.assign(finalData, attachCurriculumProvenance(finalData, provenance));

                // Persist the exact partial contract before package save and ledger
                // completion, so immediate recovery and cross-channel replay agree.
                if ((finalData.pg?.length || 0) < totalPG) warnings.push(`Soal PG tersedia ${finalData.pg?.length || 0} dari ${totalPG} yang diminta.`);
                if ((finalData.uraian?.length || 0) < totalUraian) warnings.push(`Soal uraian tersedia ${finalData.uraian?.length || 0} dari ${totalUraian} yang diminta.`);
                finalData._generation = { partial: warnings.length > 0, warnings: [...warnings], requested: { pg: totalPG, isian: totalIsian, uraian: totalUraian } };

                // Finalisasi paket asesmen (Normalisasi matriks kisi-kisi, Telemetri, & Bank Soal)
                await finalizeAssessmentPackage(finalData, {
                    resolvedCP,
                    topik,
                    isianType: isianType || 'Standard',
                    totalPG,
                    db: c.env.DB,
                    user,
                    bodyConfig: body,
                    preferredSlug: preferredSlug || null,
                    generationFence: jobFence
                });
                finalData.clientDocumentId = clientDocumentId;
                finalData._generation = { partial: Boolean(finalData._generation?.partial), warnings: [...(finalData._generation?.warnings || [])], requested: { pg: totalPG, isian: totalIsian, uraian: totalUraian } };

                // Step 6: Selesai & Kirimkan Payload Final
                await stream.writeSSE({
                    event: 'step',
                    data: JSON.stringify({
                        step: 6,
                        totalSteps: 6,
                        title: 'Finalisasi Asesmen',
                        message: 'Paket Asesmen & Matriks Kisi-kisi terverifikasi siap ditampilkan!',
                        percent: 100
                    })
                });

                await stream.writeSSE({
                    event: 'done',
                    data: JSON.stringify({
                        success: true,
                        data: finalData,
                        partial: Boolean(finalData._generation.partial),
                        warnings: finalData._generation.warnings
                    })
                });
            } catch (err: any) {
                if (job.signal.aborted) {
                    await endAssessmentGenerationRequest(c.env.DB, jobFence, 'cancelled', 'REQUEST_CANCELLED').catch(() => {});
                    return;
                }
                console.error('Kisi Stream Error:', err);
                await endAssessmentGenerationRequest(c.env.DB, jobFence, 'failed', 'GENERATION_FAILED').catch(() => {});
                await stream.writeSSE({
                    event: 'error',
                    data: JSON.stringify({
                        message: err.message || 'Gagal menghasilkan asesmen secara streaming'
                    })
                });
            } finally { await job.dispose(); }
        });
    } catch (e: any) {
        console.error('Kisi Route Stream Error:', e);
        const fence = (c as any).get('assessmentGenerationFence') as AssessmentGenerationFence | undefined;
        if (fence) await endAssessmentGenerationRequest(c.env.DB, fence, e?.name === 'AbortError' ? 'cancelled' : 'failed', e?.name === 'AbortError' ? 'REQUEST_CANCELLED' : 'PRE_STREAM_FAILED').catch(() => {});
        return Errors.internal(c, e.message);
    }
});

// Endpoint: Surgical Batch Question Regeneration (1 Single Call)
kisi.post('/regenerate-batch', requireSession, requireAIAdmission, async (c) => {
    try {
        const user = await getAuthenticatedUser(c);
        if (!user) {
            return Errors.unauthorized(c, 'Sesi telah berakhir atau belum login. Silakan login terlebih dahulu.');
        }

        const body = await c.req.json();
        const {
            mataPelajaran, topik, jenjangKelas, semester,
            capaianPembelajaran, customInstruction,
            itemsToReplace, existingQuestionsSummary,
            existingKeyCounts, usedImageUrls, aiProvider, useGambar
        } = body;

        if (!mataPelajaran || !topik || !Array.isArray(itemsToReplace) || itemsToReplace.length === 0) {
            return Errors.badRequest(c, 'Parameter mataPelajaran, topik, dan itemsToReplace wajib disertakan.');
        }

        const ai = new AIService(c.env);
        ai.setAbortSignal(c.req.raw.signal);
        try { ai.setExecutionContext(c.executionCtx); } catch {}
        await ai.loadProviders(c.env.DB);
        const preferredSlug = aiProvider ? (SLUG_MAP[aiProvider] || aiProvider) : undefined;
        const unsplash = (useGambar !== false) ? new UnsplashService(c.env) : null;

        // Build focused single-call prompt
        const prompt = buildBatchRegeneratePrompt({
            mataPelajaran,
            topik,
            jenjangKelas: jenjangKelas || 'Kelas 5',
            semester: semester || 'Ganjil',
            capaianPembelajaran: capaianPembelajaran || '',
            customInstruction: customInstruction || '',
            itemsToReplace,
            existingQuestionsSummary: existingQuestionsSummary || []
        });

        const result = await ai.generateJSON(prompt, preferredSlug);
        let rawItems = result?.items || result?.pg || (Array.isArray(result) ? result : []);
        if (!Array.isArray(rawItems) || rawItems.length === 0) {
            return Errors.internal(c, 'AI tidak mengembalikan butir soal pengganti yang valid.');
        }

        // Process, enrich, and validate each replacement item
        const activeUsedUrls = new Set<string>(Array.isArray(usedImageUrls) ? usedImageUrls : []);
        const activeUsedSignatures = new Set<string>();
        const healedReplacements: any[] = [];

        for (let i = 0; i < itemsToReplace.length; i++) {
            const target = itemsToReplace[i];
            const found = rawItems.find((r: any) => r.no === target.no) || rawItems[i] || {};

            found.no = target.no;
            found.bentuk = target.bentuk || (target.type === 'pg' ? 'Pilihan Ganda' : target.type === 'isian' ? 'Isian Singkat' : 'Uraian');
            found.level = target.level || found.level || 'L2';
            found.cp = target.cp || found.cp || capaianPembelajaran || '';
            found.materi = target.materi || found.materi || topik;

            if (target.type === 'pg' || found.opsi) {
                // Stimulus visual jika diperlukan
                if (unsplash) {
                    await resolveQuestionVisualStimulus(found, mataPelajaran, topik, unsplash, activeUsedSignatures, activeUsedUrls);
                }

                // Tier 1 Heuristic Quality Gate
                const { healedItem, isValid } = validateQuestionHeuristics(found, jenjangKelas);
                if (!isValid) {
                    return Errors.validation(c, `Butir pengganti No. ${target.no} tidak lolos audit karena opsi atau kunci jawaban tidak valid. Silakan regenerasi ulang.`);
                }
                healedItem.audit = {
                    status: 'flagged',
                    quality_score: 0,
                    key_verified: false,
                    kaidah_puspendik: false,
                    hots_valid: false,
                    distraktor_homogen: false,
                    notes: 'Butir pengganti lolos pemeriksaan heuristik; belum memiliki hasil verifier independen. Perlu tinjauan guru.'
                };
                sanitizeAssessmentQuestionText(healedItem);
                healedReplacements.push(healedItem);
            } else {
                found.soal = normalizeSoalMarkdown(cleanPromptDebris(found.soal || ''));
                sanitizeAssessmentQuestionText(found);
                found.audit = {
                    status: 'flagged',
                    quality_score: 0,
                    key_verified: false,
                    kaidah_puspendik: false,
                    hots_valid: false,
                    distraktor_homogen: false,
                    notes: 'Soal non-PG hasil regenerasi; belum memiliki hasil verifier independen. Perlu tinjauan guru.'
                };
                healedReplacements.push(found);
            }
        }

        const pgReplacements = healedReplacements.filter(item => item && typeof item.opsi === 'object');
        if (pgReplacements.length > 0) {
            rebalancePgAnswerKeys(pgReplacements, jenjangKelas, {
                existingKeyCounts: existingKeyCounts && typeof existingKeyCounts === 'object' ? existingKeyCounts : undefined
            });
        }

        const normalized = await normalizeAssessmentImages(c.env.DB, user.id, { pg: healedReplacements });
        // Replacement-item regeneration intentionally remains standalone (not package-atomic).
        // Persist only its locally staged assets through the established quota API before returning IDs.
        const staged = [...normalized.stagedAssets.values()];
        if (staged.length) {
            const quota: any = await c.env.DB.prepare('SELECT COUNT(*) AS count,COALESCE(SUM(byte_length),0) AS bytes FROM assessment_image_assets WHERE owner_id=?').bind(user.id).first();
            if (Number(quota?.count) + staged.length > ASSESSMENT_ASSET_OWNER_MAX_COUNT || Number(quota?.bytes) + staged.reduce((sum, asset) => sum + asset.byteLength, 0) > ASSESSMENT_ASSET_OWNER_MAX_BYTES) {
                throw new Error('assessment_asset_owner_quota_exceeded');
            }
            for (const asset of staged) await persistAssessmentAsset(c.env.DB, user.id, new Uint8Array(asset.bytes), asset.mime, { assetId: asset.id, storage: c.env.STORAGE });
        }
        return successResponse(c, {
            items: normalized.content.pg,
            imageWarnings: normalized.warnings,
        });
    } catch (e: any) {
        console.error('Batch Regenerate Error:', e);
        return Errors.internal(c, e.message || 'Gagal meregenerasi butir soal.');
    }
});

export default kisi;
