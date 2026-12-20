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
import { generateVisualStimulus, detectStimulusFromSoalText, reconcileStimulusWithSoalText, getVisualCatalog, formatTopKVisualPromptBlock } from '../lib/visual-engine';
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

// Helper: dapatkan deskripsi adaptasi kelas
export const getKelasAdaptation = (kelas: string): string => {
    const k = parseInt(kelas.replace(/\D/g, '')) || 5;
    if (k <= 2) return `ADAPTASI KELAS ${kelas}: Gunakan kalimat SANGAT PENDEK (max 10 kata per kalimat), konteks objek nyata & gambar konkret. HOTS cukup berupa perbandingan dua hal sederhana atau memilih yang terbaik dari dua pilihan nyata.`;
    if (k <= 4) return `ADAPTASI KELAS ${kelas}: Kalimat sedang (max 15 kata), gunakan konteks cerita pendek atau situasi sehari-hari sebagai stimulus. HOTS berupa hubungan sebab-akibat atau menyimpulkan dari cerita.`;
    return `ADAPTASI KELAS ${kelas}: Bisa menggunakan data sederhana, tabel, atau kasus nyata sebagai stimulus. HOTS berupa analisis data, argumentasi berdasar fakta, atau merancang solusi dari permasalahan kontekstual.`;
};

// Helper: bersihkan segala artefak sisa prompt, visual_stimulus, gambar_keyword dari naskah soal
export const cleanPromptDebris = (text: string): string => {
    if (!text) return '';
    let s = String(text);

    // 1. Hapus tag kurung siku prompt: [gambar: ...], [image: ...], [visual_stimulus: ...], [diagram: ...], dsb.
    // Pertahankan kurung siku konten sah seperti interval matematika [0, 5], rumpang [...], atau kata kerja [go].
    s = s.replace(/\[(?:visual_stimulus|stimulus|visual|gambar|foto|diagram|ilustrasi|deskripsi|keterangan|bagan|tabel|grafik|ikon|svg|catatan|instruksi|prompt|image|picture|photo|figure|illustration|chart|graph)[^\]]*\]\s*:?\s*/gi, '');

    // 1b. Hapus tag kurung biasa yang berisi deskripsi gambar buatan AI:
    // Contoh: "(Gambar dengan pola: Merah, Kuning, ...)" atau "(Gambar komputer dengan panah menunjuk CPU)"
    s = s.replace(/\((?:visual_stimulus|stimulus|visual|gambar|foto|diagram|ilustrasi|deskripsi|keterangan|bagan)[^)]*\)\s*:?\s*/gi, '');

    // 2. Hapus blok visual_stimulus { ... } (dengan balanced brace counting untuk mendukung nested object/array)
    let safetyCounter = 0;
    while (safetyCounter++ < 20) {
        const match = s.match(/visual_stimulus\s*:?\s*\{/i);
        if (!match || match.index === undefined) break;

        const startIdx = match.index;
        const braceStart = s.indexOf('{', startIdx);
        let depth = 0;
        let endIdx = -1;

        for (let i = braceStart; i < s.length; i++) {
            if (s[i] === '{') depth++;
            else if (s[i] === '}') {
                depth--;
                if (depth === 0) {
                    endIdx = i;
                    break;
                }
            }
        }

        if (endIdx !== -1) {
            let pre = s.substring(0, startIdx);
            let post = s.substring(endIdx + 1);
            if (pre.endsWith('\n') && post.startsWith('\n')) {
                post = post.substring(1);
            }
            s = pre + post;
        } else {
            const newlineIdx = s.indexOf('\n', startIdx);
            if (newlineIdx !== -1) {
                s = s.substring(0, startIdx) + s.substring(newlineIdx);
            } else {
                s = s.substring(0, startIdx);
            }
            break;
        }
    }

    // 3. Hapus objek JSON stimulus mandiri yang bocor di naskah soal (misal {"type": "sudut", "params": {...}})
    safetyCounter = 0;
    while (safetyCounter++ < 20) {
        const match = s.match(/\{\s*"type"\s*:\s*"[a-zA-Z0-9_-]+"/i);
        if (!match || match.index === undefined) break;

        const startIdx = match.index;
        let depth = 0;
        let endIdx = -1;

        for (let i = startIdx; i < s.length; i++) {
            if (s[i] === '{') depth++;
            else if (s[i] === '}') {
                depth--;
                if (depth === 0) {
                    endIdx = i;
                    break;
                }
            }
        }

        if (endIdx !== -1) {
            let pre = s.substring(0, startIdx);
            let post = s.substring(endIdx + 1);
            if (pre.endsWith('\n') && post.startsWith('\n')) {
                post = post.substring(1);
            }
            s = pre + post;
        } else {
            break;
        }
    }

    // 4. Bersihkan sisa-sisa keyword prompt baris tunggal
    s = s.replace(/^[ \t]*visual_stimulus\s*:?[^\n\r]*\r?\n?/gim, '');
    s = s.replace(/visual_stimulus\s*:[^\n\r]*/gi, '');
    s = s.replace(/^[ \t]*gambar_keyword\s*:?[^\n\r]*\r?\n?/gim, '');
    s = s.replace(/gambar_keyword\s*:[^\n\r]*/gi, '');
    s = s.replace(/^[ \t]*gambar_prompt_en\s*:?[^\n\r]*\r?\n?/gim, '');
    s = s.replace(/gambar_prompt_en\s*:[^\n\r]*/gi, '');

    // 5. Bersihkan titik dua yatim di awal baris akibat tag prompt yang terhapus (misal ": Karbon dioksida...")
    s = s.replace(/^[ \t]*:[ \t]*/gm, '');

    // 6. Bersihkan spasi horizontal berlebih dan baris kosong berlebih
    s = s.replace(/[ \t]+/g, ' ');
    s = s.replace(/\n\s*\n\s*\n+/g, '\n\n').trim();

    return s;
};

// Helper: deteksi tabel Markdown yang sudah menjadi stimulus soal
export const hasMarkdownTable = (text: unknown): boolean =>
    /(?:^|\n)[ \t]*\|[^\n]*\|/.test(String(text || ''));

// Helper: normalisasi Markdown table agar terpisah rapi dari teks pembuka & pertanyaan
const QUESTION_LEAD_IN_REGEX = /^(?:berdasarkan|dari tabel|dari data|kesimpulan|simpulan|pernyataan|manakah|tentukan|sesuai data|analisislah|prediksi|hubungan antara)/i;

export const normalizeSoalMarkdown = (text: string): string => {
    if (!text) return '';
    let clean = cleanPromptDebris(text);

    // Pisahkan kalimat pengantar/lead-in yang menyatu di akhir baris tabel
    clean = clean.replace(/(\|(?:\s*[^|\r\n]+\s*\|)+)\s*([A-Za-z0-9][^|\r\n]{10,}(?:berdasarkan|dari tabel|dari data|kesimpulan|simpulan|pernyataan|manakah|tentukan|sesuai data|adalah|berikut)[^|\r\n]*?)\|?\s*$/gmi, '$1\n$2');

    const lines = clean.split(/\r?\n/);
    const outLines: string[] = [];

    for (const rawLine of lines) {
        let line = rawLine.trim();
        if (!line) continue;

        // Jika baris berisi 1 sel yang sebenarnya adalah kalimat pertanyaan (bukan baris data)
        const singleCellMatch = line.match(/^\|\s*([^|\r\n]+?)\s*\|$/);
        if (singleCellMatch && (QUESTION_LEAD_IN_REGEX.test(singleCellMatch[1].trim()) || (singleCellMatch[1].trim().length > 30 && /[.?!…:]$/.test(singleCellMatch[1].trim())))) {
            outLines.push(singleCellMatch[1].trim());
            continue;
        }

        const firstPipe = line.indexOf('|');
        const lastPipe = line.lastIndexOf('|');

        if (firstPipe !== -1 && lastPipe > firstPipe) {
            const beforeText = line.substring(0, firstPipe).trim();
            const tableContent = line.substring(firstPipe, lastPipe + 1).trim();
            const afterText = line.substring(lastPipe + 1).trim();

            if (beforeText) outLines.push(beforeText);

            const splitRows = tableContent.split(/(?<=\|)\s*(?=\|)/);
            for (const row of splitRows) {
                const r = row.trim();
                if (!r) continue;
                // Cek apakah sel terakhir dari baris ini memuat kalimat pertanyaan lead-in
                const cells = r.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
                if (cells.length >= 2) {
                    const lastCell = cells[cells.length - 1];
                    if (QUESTION_LEAD_IN_REGEX.test(lastCell) || (lastCell.length > 35 && /[.?!…:]$/.test(lastCell))) {
                        const tablePart = '| ' + cells.slice(0, cells.length - 1).join(' | ') + ' |';
                        outLines.push(tablePart);
                        outLines.push(lastCell);
                        continue;
                    }
                }
                outLines.push(r);
            }

            if (afterText) outLines.push(afterText);
        } else {
            outLines.push(line);
        }
    }

    return outLines.join('\n');
};

// Helper: panduan stimulus visual spesifik per rumpun mata pelajaran + Top-K routing SD (Fase A/B/C & Topik)
export const getSubjectImagePromptGuideline = (mapel: string, kelas?: string, topik?: string): string => {
    const topKBlock = (kelas || topik) ? formatTopKVisualPromptBlock(mapel, kelas, topik, 14) : '';
    const m = (mapel || '').toLowerCase();
    const withTopK = (base: string) => topKBlock ? `${base}${topKBlock}` : base;
    if (m.includes('pancasila') || m.includes('pkn') || m.includes('sejarah') || m.includes('ips')) {
        return withTopK(`PANDUAN VISUAL MAPEL ${mapel.toUpperCase()}:
          * ATURAN KRITIS MAPEL PENDIDIKAN PANCASILA / PKn:
            - MAYORITAS materi Pancasila bersifat KONSEPTUAL-NORMATIF (nilai, sikap, aturan, hak & kewajiban, musyawarah, gotong royong, toleransi). Soal-soal bertema ini TIDAK MEMERLUKAN stimulus gambar visual â€” cukup gunakan stimulus TEKS/WACANA/KASUS.
            - HANYA gunakan stimulus visual SVG ("visual_stimulus") jika soal SECARA EKSPLISIT menanyakan:
              1. Identifikasi SIMBOL/LAMBANG fisik Garuda Pancasila → { "type": "perisai_pancasila", "params": { "sila": 1-5, "label": "X" } }
              2. Struktur ORGANISASI KELAS / DESA (SD Kls 3-4) → { "type": "struktur_kelas_desa", "params": { "mode": "kelas", "target": "bendahara", "label": "X" } }
              3. Struktur PEMERINTAHAN DAERAH (hirarki Gubernur-Bupati-Camat-Lurah-RW-RT) → { "type": "struktur_pemda", "params": { "targetLevel": "kecamatan", "label": "X" } }
              4. PETA Indonesia & wilayah NKRI → { "type": "peta_indonesia", "params": { "pointer": "sumatra", "label": "X" } }
              5. Jenis NORMA masyarakat → { "type": "norma_masyarakat", "params": { "pointer": "hukum", "label": "X" } }
            - Untuk soal tentang NILAI Pancasila, SIKAP, PERILAKU, HAK & KEWAJIBAN, ATURAN, MUSYAWARAH, GOTONG ROYONG, TOLERANSI, KEBERAGAMAN: DILARANG KERAS menggunakan visual_stimulus! Kosongkan (null).
          * Untuk stimulus Peta Kepulauan Indonesia, VARIASIKAN pulau sasaran (jangan hanya Pulau Jawa!):
            1. Letak geografis / nama pulau: "Pulau yang ditunjuk huruf X adalah ..."
            2. Keragaman budaya & rumah adat: Honai (Papua), Tongkonan (Sulawesi), Gadang (Sumatra), Joglo (Jawa).
            3. Kekayaan alam: Kepulauan penghasil cengkih & pala (Maluku), Danau Toba (Sumatra), Sungai Kapuas (Kalimantan).
          * Prioritas Foto/Arsip (hanya untuk topik kesejarahan): Tokoh pahlawan nasional, gedung bersejarah, peninggalan candi.
          * "gambar_keyword": Nama tokoh/tempat resmi Bahasa Indonesia (contoh: "Ir. Soekarno", "Candi Borobudur").
          * "gambar_prompt_en": "historic photograph or official emblem of [topic], clean background, high resolution, authentic national archive style"`);
    }
    if (m.includes('sunda') || m.includes('seni') || m.includes('budaya')) {
        return withTopK(`PANDUAN VISUAL MAPEL ${mapel.toUpperCase()}:
          * Prioritas: Alat musik tradisional (angklung, gamelan, suling), pakaian adat (pangsi, kebaya), rumah adat (Julang Ngapak, Joglo), wayang golek, motif batik Nusantara, karya seni rupa.
          * "gambar_keyword": Nama alat/benda budaya spesifik (contoh: "Angklung", "Wayang Golek", "Pakaian Adat Sunda", "Batik Megamendung").
          * "gambar_prompt_en": "traditional Indonesian cultural artifact of [topic], museum photography, clean background, authentic detail"`);
    }
    if (m.includes('agama') || m.includes('budi pekerti')) {
        return `PANDUAN VISUAL MAPEL ${mapel.toUpperCase()}:
          * Prioritas: Tempat ibadah resmi 6 agama (Masjid Istiqlal, Gereja Katedral, Pura Besakih, Vihara, Klenteng), kitab suci, atau simbol keagamaan.
          * "gambar_keyword": Nama tempat ibadah/objek keagamaan resmi (contoh: "Masjid Istiqlal", "Pura Besakih Bali", "Candi Mendut").
          * "gambar_prompt_en": "architecture photograph of [religious place/symbol], respectful and peaceful lighting, clean background"`;
    }
    if (m.includes('matematika')) {
        return withTopK(`PANDUAN VISUAL MAPEL MATEMATIKA (100% SVG DINAMIK PARAMETRIK WAJIB):
          * SANGAT PENTING: DILARANG KERAS menggunakan foto generator AI (Z-Image-Turbo / Unsplash) untuk Matematika! Model generator gambar AI tidak memahami sudut, skala, dan label geometri sehingga menghasilkan gambar yang menyesatkan.
          * Seluruh stimulus visual Matematika WAJIB 100% menggunakan parameter "visual_stimulus" agar sistem merender SVG presisi matematis! Field "gambar_prompt_en" dan "gambar_keyword" WAJIB dikosongkan ("").
          * Tipe visual yang didukung pada "visual_stimulus":
            - Balok: { "type": "balok", "params": { "p": 12, "l": 8, "t": 6, "unit": "cm" } }
            - Kubus: { "type": "kubus", "params": { "s": 10, "unit": "cm" } }
            - Tabung: { "type": "tabung", "params": { "r": 7, "t": 14, "unit": "cm" } }
            - Kerucut: { "type": "kerucut", "params": { "r": 7, "t": 12, "s": 15, "unit": "cm" } }
            - Bola: { "type": "bola", "params": { "r": 14, "unit": "cm" } }
            - Prisma Segitiga: { "type": "prisma", "params": { "alas": 10, "tinggiSegitiga": 8, "panjang": 15, "unit": "cm" } }
            - Limas Segiempat: { "type": "limas", "params": { "s": 10, "t": 12, "unit": "cm" } }
            - Lingkaran (2D): { "type": "lingkaran", "params": { "r": 14, "unit": "cm" } }
            - Trapesium: { "type": "trapesium", "params": { "atasAlas": 8, "bawahAlas": 14, "tinggi": 10, "unit": "cm" } }
            - Jajar Genjang: { "type": "jajar_genjang", "params": { "alas": 15, "tinggi": 10, "unit": "cm" } }
            - Belah Ketupat: { "type": "belah_ketupat", "params": { "d1": 12, "d2": 16, "unit": "cm" } }
            - Layang-Layang: { "type": "layang_layang", "params": { "d1": 10, "d2": 18, "unit": "cm" } }
            - Segitiga Siku: { "type": "segitiga_siku", "params": { "alas": 6, "tinggi": 8, "miring": 10, "unit": "cm" } }
            - Sudut: { "type": "sudut", "params": { "derajat": 60 } }
            - Busur Derajat: { "type": "busur_derajat", "params": { "derajat": 60, "label": "X" } }
            - Pecahan Lingkaran (Kue/Pizza/Campuran): { "type": "pecahan_lingkaran", "params": { "pembagi": 4, "diarsir": 3, "utuh": 0 } }
            - Pecahan Persegi (Grid/Kotak Arsiran): { "type": "pecahan_persegi", "params": { "kolom": 4, "baris": 2, "diarsir": 3 } }
            - Perbandingan 2 Pecahan (<, >, =): { "type": "perbandingan_pecahan", "params": { "pembilang1": 3, "penyebut1": 4, "pembilang2": 5, "penyebut2": 8, "bentuk": "batang", "label": "?" } }
            - Operasi 2 Pecahan (+/-): { "type": "operasi_pecahan_visual", "params": { "pembilang1": 2, "penyebut1": 3, "pembilang2": 3, "penyebut2": 4, "operasi": "+", "label": "X" } }
            - Pita Pecahan Senilai: { "type": "pita_pecahan", "params": { "label": "X" } }
            - Garis Bilangan Pecahan: { "type": "garis_bilangan_pecahan", "params": { "penyebut": 5, "target": 3 } }
            - Grid 100 Desimal & Persen: { "type": "grid_matriks_100", "params": { "diarsir": 35, "label": "X" } }
            - Pecahan ↔ Desimal ↔ Persen: { "type": "pecahan_desimal_persen_senilai", "params": { "label": "X" } }
            - Persegi Panjang: { "type": "persegi_panjang", "params": { "p": 12, "l": 8, "unit": "cm" } }
            - Segitiga Sama Sisi: { "type": "segitiga_sama_sisi", "params": { "s": 10, "unit": "cm" } }
            - Segitiga Sama Kaki: { "type": "segitiga_sama_kaki", "params": { "kaki": 10, "alas": 8, "unit": "cm" } }
            - Jaring-jaring Kubus: { "type": "jaring_kubus", "params": { "s": 5, "unit": "cm", "pola": "salib" } }
            - Jaring-jaring Balok: { "type": "jaring_balok", "params": { "p": 6, "l": 4, "t": 3, "unit": "cm" } }
            - Koordinat Kartesius: { "type": "koordinat", "params": { "titik": [{"x": 3, "y": 4, "label": "P"}, {"x": -2, "y": 3, "label": "Q"}] } }
            - Diagram Venn: { "type": "diagram_venn", "params": { "judul": "Hobi Siswa", "labelA": "Sepak Bola", "labelB": "Basket", "aSaja": 12, "irisan": 5, "bSaja": 8 } }
            - Pictogram / Diagram Gambar: { "type": "pictogram", "params": { "judul": "Data Penjualan Buah", "labels": ["Apel", "Jeruk", "Mangga"], "data": [4, 3, 5], "ikon": "â—", "nilaiIkon": 2 } }
            - Simetri Lipat: { "type": "simetri_lipat", "params": { "bangun": "persegi" } }
            - Bangun Gabungan: { "type": "bangun_gabungan", "params": { "bentuk": "L", "segmen": [{"p": 10, "l": 4}, {"p": 6, "l": 4}], "unit": "cm" } }
            - Diagram Batang: { "type": "diagram_batang", "params": { "judul": "Data Penjualan", "labels": ["Senin","Selasa","Rabu"], "data": [20, 35, 30] } }
            - Diagram Garis: { "type": "diagram_garis", "params": { "judul": "Suhu Udara", "labels": ["06.00","12.00","18.00"], "data": [24, 32, 28] } }
            - Diagram Lingkaran (Pie): { "type": "diagram_lingkaran", "params": { "judul": "Data Hobi", "labels": ["Membaca","Olahraga","Musik"], "data": [40, 35, 25] } }
            - Jam Analog: { "type": "jam_analog", "params": { "jam": 7, "menit": 30 } }
            - Durasi 2 Jam Analog: { "type": "selisih_waktu_jam", "params": { "jamMulai": 7, "menitMulai": 15, "jamSelesai": 8, "menitSelesai": 45 } }
            - Kalender Bulanan SD: { "type": "kalender_bulan", "params": { "bulan": "Oktober 2026", "sorot": 14, "label": "X" } }
            - Garis Bilangan: { "type": "garis_bilangan", "params": { "min": -5, "max": 5, "titik": [{"x": 2, "label": "P"}] } }
            - Fase A (Kls 1-2): ten_frame, number_bond, banding_benda, operasi_bersusun, kelompok_perkalian, pola_berulang_sd, ukur_tidak_baku, timbangan_tidak_baku
            - Fase B-C & ANBK SD: kubus_satuan, proyeksi_kubus_sd, luas_petak_satuan, pembagian_porogapit, perkalian_bersusun, skala_peluang_sd, pita_rasio, segitiga_jkw_vdw, denah_rute_sd, daftar_harga_kantin, jenis_sudut_sd, operasi_pecahan_visual
          * PASTIKAN angka dimensi di visual_stimulus PERSIS SAMA dengan angka di dalam naskah soal!
          * DILARANG KERAS menggunakan jenis diagram/bangun yang sama pada lebih dari 1 butir soal dalam satu paket ujian!
          * "gambar_keyword": Istilah geometri ringkas`);
    }
    if (m.includes('pjok') || m.includes('jasmani') || m.includes('olahraga')) {
        return withTopK(`PANDUAN VISUAL MAPEL PJOK:
          * Prioritas: Peragaan teknik gerak olahraga (passing bawah bola voli, servis bulutangkis, posisi kaki menendang bola, start lari, sikap lilin senam lantai, gerakan renang).
          * "gambar_keyword": Istilah olahraga/gerakan (contoh: "Volleyball underhand pass", "Football kicking technique", "Floor gymnastics posture", "Badminton grip").
          * "gambar_prompt_en": "2D clean vector illustration demonstrating the physical movement posture of [sport technique], side view, sports education diagram, white background, athletic anatomy"`);
    }
    if (m.includes('inggris') || m.includes('english')) {
        return withTopK(`PANDUAN VISUAL MAPEL BAHASA INGGRIS (ENGLISH FOR YOUNG LEARNERS):
          * SANGAT PENTING: Pembelajaran Bahasa Inggris di SD/SMP berorientasi komunikatif dan visual konkret (Flashcards & Situasi Nyata)!
          * Prioritas Topik Bergambar (Wajib menggunakan Z-Image Turbo):
            1. Makanan, Minuman, & Rasa (Foods, Drinks & Tastes):
               - Sweet (manis): es krim (ice cream cone), madu (honey), cokelat (chocolate), kue (cake).
               - Sour (asam): irisan lemon segar (fresh sliced yellow lemon with juice splash), jeruk nipis (lime).
               - Spicy / Hot (pedas): semangkuk sup/mie cabai merah beruap (steaming bowl of spicy red chili soup/ramen), cabai merah (red chili).
               - Salty (asin): keripik kentang gurih (crispy salted potato chips), garam (salt shaker).
               - Bitter (pahit): secangkir kopi hitam tanpa gula (cup of hot black coffee), pare (bitter melon).
            2. Jam Analog (Telling Time): "visual_stimulus": { "type": "jam_analog", "params": { "jam": 8, "menit": 15 } }
            2b. Prepositions of Place / Rooms in a House: { "type": "preposition_place", "params": { "posisi": "on", "label": "X" } } atau { "type": "denah_rumah_english", "params": { "target": "kitchen", "label": "X" } }
            3. Hewan (Animals & Pets): kucing (cat), kelinci (rabbit), gajah (elephant), monyet (monkey), jerapah (giraffe).
            4. Pakaian & Aksesori (Clothes): t-shirt, dress, shoes, hat, jacket, school uniform.
            5. Aktivitas & Hobi (Daily Activities): swimming, cooking, riding a bicycle, reading books, playing football.
            6. Profesi (Jobs & Occupations): doctor, teacher, chef, police officer, firefighter, pilot.
            7. Benda Kelas / Rumah (Classroom & Household Objects): pencil, ruler, whiteboard, refrigerator, dining table.
            8. Preposisi Tempat (Prepositions of Place): "the cat is under the chair", "the book is on the table".
          * PANDUAN PROMPT Z-IMAGE TURBO (gambar_prompt_en):
            - WAJIB menuliskan deskripsi visual bahasa Inggris yang cerah, jelas, gaya ilustrasi buku ajar 2D berlatar putih bersih (2D educational textbook vector art, clean white background, vibrant colors).
            - Contoh untuk rasa: "clear 2d educational textbook illustration of a fresh yellow lemon sliced in half with sour lemon juice splash, colorful vector art, clean white background, sharp details"
            - Contoh untuk makanan: "clear 2d educational textbook illustration of a sweet strawberry ice cream cone with colorful sprinkles, clean white background, vibrant vector art"
          * "gambar_keyword": Nama objek/makanan bahasa Inggris yang spesifik (contoh: "lemon sour", "ice cream cone", "spicy chili", "black coffee bitter")`);
    }
    if (m.includes('bahasa indonesia')) {
        return withTopK(`PANDUAN VISUAL MAPEL BAHASA INDONESIA:
          * Stimulus SVG SD yang tersedia untuk Bahasa Indonesia:
            - Jam Analog: { "type": "jam_analog", "params": { "jam": 8, "menit": 15 } }
            - Denah Kelas / Rute: { "type": "denah_kelas_sd", "params": { "target": "B2", "label": "X" } } atau { "type": "denah_rute_sd", "params": { "target": "sekolah", "label": "X" } }
            - Poster / Pengumuman SD: { "type": "poster_pengumuman_sd", "params": { "target": "ajakan", "label": "X" } }
            - Tabel Jadwal Piket SD: { "type": "jadwal_piket_sd", "params": { "targetHari": "Rabu", "label": "X" } }
            - Rambu Lalu Lintas / Keselamatan Sekolah: { "type": "rambu_lalu_lintas", "params": { "kategori": "larangan", "label": "X" } } atau { "type": "rambu_sekolah_sd", "params": { "target": "evakuasi", "label": "X" } }
          * Prioritas: Rambu lalu lintas, denah/peta arah, iklan, poster, atau fasilitas umum.
          * "gambar_keyword": Nama objek/rambu/iklan (contoh: "Rambu Lalu Lintas", "Denah Lokasi", "Iklan Layanan Masyarakat").
          * "gambar_prompt_en": "clear photograph of [object/sign/poster], isolated on clean white background, educational textbook style"`);
    }
    if (m.includes('koding') || m.includes('kecerdasan') || m.includes('ai') || m.includes('informatika')) {
        return withTopK(`PANDUAN VISUAL MAPEL KODING & AI:
          * Stimulus SVG Koding SD yang tersedia pada "visual_stimulus":
            - Koding Unplugged Peta Panah (Fase A-B): { "type": "koding_panah_sd", "params": { "label": "X" } }
            - Dekomposisi Langkah Harian (Fase B-C): { "type": "dekomposisi_koding_sd", "params": { "target": "step3", "label": "X" } }
            - Labirin Robot Grid Maze: { "type": "grid_maze_koding", "params": { "label": "X" } }
            - Flowchart Sederhana: { "type": "flowchart", "params": { "pointer": "kondisi", "label": "X" } }
            - Blok Scratch Percabangan / Perulangan / Variabel: koding_blok_percabangan, koding_blok_perulangan, koding_variabel_operator
          * Prioritas Foto/Ikon: Perangkat keras komputer (CPU processor, Motherboard, Mouse, Keyboard, RAM memory, Monitor), robotika, ikon Scratch visual blocks.
          * "gambar_keyword": Nama perangkat/konsep IT (contoh: "Computer CPU processor", "Computer RAM memory", "Educational robot", "Scratch visual blocks").
          * "gambar_prompt_en": "clean 2D tech icon vector illustration of [hardware component/robot], modern flat design, white background"`);
    }
    if (m.includes('tatanen') || m.includes('tdba') || m.includes('akpk')) {
        return withTopK(`PANDUAN VISUAL MAPEL TDBA / LINGKUNGAN HIDUP:
          * Prioritas: Tanaman pangan (padi, jagung, bayam), sistem hidroponik pipa, pembuatan pupuk kompos, bibit tanaman, kebun sekolah organik.
          * "gambar_keyword": Nama tanaman/metode pertanian (contoh: "Tanaman Bayam", "Hidroponik pipa", "Pupuk Kompos organik", "Kebun Sekolah").
          * "gambar_prompt_en": "clean botanical photograph of [plant/organic farming method], isolated on white background, sharp agricultural education photo"`);
    }
    return withTopK(`PANDUAN VISUAL MAPEL SAINS / IPAS:
      * SANGAT PENTING: DILARANG KERAS menggunakan jenis gambar/diagram yang sama pada lebih dari 1 butir soal dalam satu paket ujian! Gunakan visual_stimulus diagram berlabel huruf X HANYA pada butir soal yang memang dialokasikan untuk diagram SVG (maksimal 1 butir). Butir-butir soal lainnya WAJIB menggunakan "visual_stimulus": null dan DILARANG menyebutkan "huruf X"!
      * Untuk diagram berlabel tanda huruf [X], gunakan "visual_stimulus":
        - Bagian Tubuh Tumbuhan Makro SD: { "type": "bagian_tumbuhan_sd", "params": { "pointer": "daun" (atau akar/batang/bunga/buah), "label": "X" } }
        - Proses Fotosintesis SD: { "type": "fotosintesis_sd", "params": { "pointer": "oksigen" (atau cahaya/co2/air/glukosa), "label": "X" } }
        - Jenis Tulang Daun SD: { "type": "tulang_daun_akar", "params": { "target": "menjari" (atau menyirip/melengkung/sejajar), "label": "X" } }
        - Kelompok Hewan (Herbivora/Karnivora/Omnivora): { "type": "herbivora_karnivora_omnivora", "params": { "target": "karnivora", "label": "X" } }
        - Daur Hidup Tanpa Metamorfosis: { "type": "daur_hidup_tanpa_metamorfosis", "params": { "hewan": "ayam", "pointer": "tahap2", "label": "X" } }
        - Sistem Pencernaan Makro: { "type": "organ_pencernaan", "params": { "pointer": "lambung" (atau mulut/kerongkongan/usus halus/usus besar/hati/anus), "label": "X" } }
        - Macam-Macam Gigi Manusia & Fungsinya: { "type": "struktur_gigi", "params": { "pointer": "seri" (atau taring/geraham), "label": "X" } }
        - Sistem Pernapasan: { "type": "organ_pernapasan", "params": { "pointer": "trakea" (atau hidung/bronkus/paru-paru/diafragma), "label": "X" } }
        - Sifat Benda Padat/Cair/Gas: { "type": "sifat_benda_wujud", "params": { "target": "cair", "label": "X" } }
        - Pemilahan Sampah 3 Warna: { "type": "pilah_sampah_sd", "params": { "target": "anorganik", "label": "X" } }
        - Prakiraan Cuaca SD: { "type": "prakiraan_cuaca_sd", "params": { "targetHari": "Rabu", "label": "X" } }
        - Klasifikasi SDA SD: { "type": "bagan_sda_sd", "params": { "target": "tidak_diperbarui", "label": "X" } }
        - Rotasi Bumi Siang-Malam SD: { "type": "rotasi_bumi_sd", "params": { "pointer": "malam", "label": "X" } }
        - Siklus Air: { "type": "siklus_air", "params": { "pointer": "evaporasi" (atau kondensasi/presipitasi/infiltrasi), "label": "X" } }
        - Metamorfosis: { "type": "metamorfosis", "params": { "pointer": "kepompong" (atau telur/ulat/kupu-kupu), "label": "X" } }
        - Bagian Bunga: { "type": "bagian_bunga", "params": { "pointer": "putik" (atau benang sari/mahkota/kelopak/bakal biji), "label": "X" } }
        - Rantai Makanan: { "type": "rantai_makanan", "params": { "pointer": "produsen" (atau konsumen1/konsumen2/konsumen3/pengurai), "label": "X" } }
        - Peta Indonesia (Berbagai Variasi Pulau & Soal): { "type": "peta_indonesia", "params": { "pointer": "sulawesi" (atau sumatra/kalimantan/papua/maluku/bali_nusra/jawa), "label": "X" } }
          * SANGAT PENTING: JANGAN selalu menanyakan Pulau Jawa! VARIASIKAN pulau sasaran ("sumatra", "kalimantan", "sulawesi", "papua", "maluku", "bali_nusra", "jawa") dan variasikan model pertanyaannya:
            1. Tebak Nama Pulau / Letak: "Pulau yang ditunjuk tanda huruf X pada peta adalah ...."
            2. Fauna Endemik Khas: "Hewan endemik khas yang mendiami pulau yang ditunjuk oleh huruf X adalah ...." (Komodo di Bali/Nusra, Anoa/Babirusa di Sulawesi, Burung Cendrawasih di Papua, Orangutan/Bekantan di Kalimantan, Harimau Sumatra di Sumatra, Badak Bercula Satu di Jawa).
            3. Flora Khas: "Tumbuhan khas yang banyak ditemukan di pulau bertanda X adalah ...." (Bunga Rafflesia di Sumatra, Cendana di Nusa Tenggara, Anggrek Hitam di Kalimantan, Cengkih & Pala di Maluku).
            4. Keragaman Budaya / Rumah Adat: "Rumah adat tradisional Honai/Tongkonan/Gadang berasal dari pulau yang ditunjuk oleh huruf X, yaitu ...."
            5. Bentang Alam & Kekayaan Alam: Danau Toba (Sumatra), Sungai Kapuas (Kalimantan), Puncak Jayawijaya (Papua), Kepulauan Rempah (Maluku).
            6. Zona Waktu: "Pulau yang ditunjuk huruf X termasuk dalam zona waktu ...." (WIB / WITA / WIT).
        - Rangkaian Listrik: { "type": "rangkaian_listrik", "params": { "model": "campuran" (atau seri/paralel), "s1": true, "s2": false, "pointer": "L1", "label": "X" } }
        - Perubahan Wujud Zat: { "type": "perubahan_wujud", "params": { "pointer": "1" (atau 1=mencair, 2=membeku, 3=menguap, 4=mengembun, 5=menyublim, 6=mengkristal), "label": "X" } }
        - Pengukuran Panjang Mistar: { "type": "mistar", "params": { "start": 3.0, "end": 8.5, "objectType": "pensil" (atau penghapus/paku), "label": "Panjang = ... cm" } }
        - Tata Surya: { "type": "tata_surya", "params": { "pointer": "bumi" (atau merkurius/venus/mars/yupiter/saturnus/uranus/neptunus), "label": "X" } }
        - Kutub & Gaya Magnet: { "type": "magnet", "params": { "interaksi": "tarik" (atau tolak), "pointer": "kanan2" (atau kiri1), "label": "X" } }
        - Sifat Cahaya: { "type": "sifat_cahaya", "params": { "peristiwa": "pembiasan" (atau pemantulan), "pointer": "X", "label": "X" } }
        - Perisai Pancasila: { "type": "perisai_pancasila", "params": { "sila": 1 (atau 2/3/4/5), "label": "X" } }
      * Untuk flora, fauna, atau objek nyata: kosongkan "visual_stimulus" (set null), dan isi "gambar_keyword" dengan nama entitas Indonesia resmi (contoh: "Kelinci", "Bunga Rafflesia", "Kucing Anggora").`);
};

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
        const hasPancasilaVisualKeyword = /perisai|lambang negara|garuda pancasila|lambang pancasila|simbol sila|struktur pemerintah|hirarki pemerintah|trias politika|legislatif|eksekutif|yudikatif|peta indonesia|peta nusantara|peta kepulauan|norma masyarakat|norma kesopanan|norma kesusilaan|norma hukum/i.test(soalLower);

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

    // 2b. REKONSILIASI ANGKA & UPGRADE SPESIFIK: parameter visual dari AI tidak boleh bertentangan dengan teks soal.
    if (!forcePhotoOnly && visualCfg && visualCfg.type) {
        visualCfg = reconcileStimulusWithSoalText(visualCfg, String(q.soal || ''), mataPelajaran) || visualCfg;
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

// Helper: evaluasi apakah mata pelajaran dan topik relevan menggunakan stimulus gambar
export const shouldEnableVisualStimulusForTopic = (mataPelajaran: string, topik: string, useGambarFlag: boolean): boolean => {
    if (!useGambarFlag) return false;
    const m = String(mataPelajaran || '').toLowerCase();
    const t = String(topik || '').toLowerCase();

    // Mapel Bahasa Inggris di SD/SMP berorientasi komunikatif visual (Flashcard vocabulary, foods & drinks, tastes, animals, professions, etc.)
    const isEnglish = /inggris|english/i.test(m);
    if (isEnglish) {
        // Izinkan seluruh topik visual Bahasa Inggris kecuali tata bahasa abstrak murni
        const isPureAbstractGrammar = /tenses|passive voice|reported speech|conditional sentence|relative clause|gerund/i.test(t);
        return !isPureAbstractGrammar;
    }

    const isLanguageSubject = /bahasa|indonesia|sunda|jawa/i.test(m);
    if (!isLanguageSubject) return true;

    // Untuk mapel bahasa Indonesia / daerah (Sunda/Jawa):
    // Gambar HANYA diaktifkan jika topiknya eksplisit membutuhkan visual konkret (rambu, iklan, denah, dll)
    const isExplicitVisual = /rambu|denah|peta|iklan|poster|slogan|komik|cerita\s*bergambar|grafik|tabel|simbol|lambang|gambar/i.test(t);
    return isExplicitVisual;
};

export interface AdaptiveVisualQuota {
    exactImages: number;
    ratio: number;
    category: 'high' | 'medium' | 'low';
    categoryLabel: string;
}

// Helper: perhitungan kuota stimulus visual adaptif berdasarkan karakteristik mata pelajaran, topik materi, & jenjang kelas
// Diperketat sesuai kebijakan efisiensi: 10 PG -> maks 2 gambar, 15 PG -> maks 3 gambar (rasio maksimal 20%)
export const calculateAdaptiveVisualQuota = (
    mataPelajaran: string,
    topik: string,
    count: number,
    jenjangKelas?: string
): AdaptiveVisualQuota => {
    if (count <= 0) {
        return { exactImages: 0, ratio: 0, category: 'low', categoryLabel: 'Tanpa Gambar' };
    }

    const m = String(mataPelajaran || '').toLowerCase();
    const t = String(topik || '').toLowerCase();
    const k = String(jenjangKelas || '').toLowerCase();
    const combined = `${m} ${t}`;

    // Batas Maksimal Ketat (Maksimal 20% / 1 gambar per 5 butir soal):
    // 10 soal PG -> maksimal 2 gambar
    // 15 soal PG -> maksimal 3 gambar
    // 20 soal PG -> maksimal 4 gambar
    const strictMaxCap = Math.max(1, Math.floor(count * 0.20));

    // 1. Kategori Tinggi (High Visual: Maks 20% -> tepat 2 butir per 10 PG, 3 butir per 15 PG)
    // Mencakup: Sains / IPAS, Geometri/Bangun Ruang/Data Statistika Matematika, Koding/Informatika/Robotika, TDBA, Bahasa Inggris Komunikatif (Foods, Tastes, Animals), atau Fase Fondasi/Rendah (Kelas 1-2 SD)
    const isSains = /ipas|ipa|sains|science|fisika|biologi|kimia/i.test(m);
    const isEnglish = /inggris|english/i.test(m);
    const isMathVisual = /matematika/i.test(m) && /geometri|bangun|ruang|datar|sudut|busur|pecahan|koordinat|kartesius|diagram|grafik|batang|lingkaran|trapesium|jajar|belah|layang|kubus|balok|tabung|kerucut|bola|prisma|limas|jaring|simetri|jam|waktu|pengukuran/i.test(combined);
    const isScienceVisualTopic = /organ|anatomi|pencernaan|pernapasan|darah|tata surya|planet|siklus air|metamorfosis|rantai makanan|ekosistem|bunga|tumbuhan|rangkaian listrik|listrik|magnet|cahaya|optik|bunyi|energi|wujud zat|kalor|suhu|termometer|pesawat sederhana|katrol/i.test(combined);
    const isTechAgri = /koding|coding|informatika|robot|scratch|komputer|tdba|hidroponik|pertanian/i.test(combined);
    const isEarlyGradeConcrete = /kelas\s*[12]\b|fase\s*a\b/i.test(k) && !/bahasa/i.test(m);

    if (isSains || isEnglish || isMathVisual || isScienceVisualTopic || isTechAgri || isEarlyGradeConcrete) {
        const ratio = 0.20;
        const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
        return {
            exactImages,
            ratio,
            category: 'high',
            categoryLabel: isEnglish ? 'Bahasa Inggris - Komunikatif Konkret (Visual Flashcard Maks 20%)' : 'Sains & Spasial Geometris (Visual Esensial Maks 20%)'
        };
    }

    // 2a. Kategori Rendah Khusus Pancasila / PKn (Visual Minimal 10% -> 1 butir per 10 soal PG)
    // Mayoritas materi Pancasila bersifat konseptual-normatif (nilai, sikap, hak & kewajiban)
    const isPancasilaPkn = /pancasila|pkn|kewarganegaraan/i.test(m);
    if (isPancasilaPkn) {
        const hasVisualTopic = /lambang|simbol|perisai|garuda|peta|wilayah|provinsi|kabupaten|pemerintah|trias politika|lembaga negara/i.test(t);
        const ratio = hasVisualTopic ? 0.15 : 0.10;
        const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
        return {
            exactImages,
            ratio,
            category: 'low',
            categoryLabel: hasVisualTopic
                ? 'Pancasila & PKn - Topik Visual (Lambang/Peta/Struktur 15%)'
                : 'Pancasila & PKn - Konseptual Normatif (Visual Minimal 10%)'
        };
    }

    // 2b. Kategori Sedang (Medium Visual: 15% -> 1 s.d. 2 butir per 10 soal PG, 2 butir per 15 soal PG)
    // Mencakup: IPS, Sejarah, Geografi, PJOK, Seni Budaya & Prakarya (SBdP), Kesenian Daerah
    const isSocialCulture = /ips|sejarah|geografi|pjok|jasmani|olahraga|seni|budaya|sbdp|musik|rupa|tari|batik/i.test(combined);
    if (isSocialCulture) {
        const ratio = 0.15;
        const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
        return {
            exactImages,
            ratio,
            category: 'medium',
            categoryLabel: 'Sosial, Budaya & Praktik (Visual Proporsional 15%)'
        };
    }

    // 3. Kategori Standar / Moderat (Low Visual: 10% -> 1 butir per 10 soal PG)
    // Mencakup: Matematika Aritmatika Murni, Agama / Budi Pekerti, Bahasa bertopik visual konkret khusus
    const ratio = 0.10;
    const exactImages = Math.min(strictMaxCap, Math.max(1, Math.round(count * ratio)));
    return {
        exactImages,
        ratio,
        category: 'low',
        categoryLabel: 'Konseptual & Aritmatika (Visual Minimal 10%)'
    };
};

// Helper: perumusan prompt asesmen & kisi-kisi terstandar Puspendik & BSKAP 046/2025
export const buildAssessmentPrompt = (params: {
    type: string;
    startNo: number;
    count: number;
    totalPrevPG?: number;
    totalIsian?: number;
    totalUraian?: number;
    mataPelajaran: string;
    topik: string;
    jenjangKelas: string;
    semester?: string;
    resolvedCP: string;
    resolvedElements?: string;
    curriculumAttribution?: string;
    elementsAttribution?: string;
    hotsRatio?: string;
    isianType?: string;
    isGambarEnabled?: boolean;
}): string => {
    const {
        type, startNo, count, totalPrevPG = 0, totalIsian = 0, totalUraian = 0,
        mataPelajaran, topik, jenjangKelas, semester, resolvedCP, resolvedElements, curriculumAttribution, elementsAttribution, hotsRatio,
        isianType, isGambarEnabled = true
    } = params;
    const isPG = type === 'pg';
    const isEarlyGrade = isEarlyGradeAssessment(jenjangKelas);
    const pgOptionKeys = isEarlyGrade ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
    const pgOpsiJson = isEarlyGrade
        ? '{ "A": "...", "B": "...", "C": "..." }'
        : '{ "A": "...", "B": "...", "C": "...", "D": "..." }';

    let jsonStructure = '';
    if (isPG) {
        jsonStructure = `"pg": [ {
            "no": ${startNo},
            "elemen": "Nama Elemen CP yang sesuai dengan butir soal ini (contoh: Bilangan / Aljabar / Membaca dan Memirsa)",
            "cp": "Rumusan Capaian Pembelajaran terkait butir soal ini",
            "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik yang diturunkan dari CP untuk butir soal ini",
            "materi": "Materi / Sub-topik spesifik butir soal ini",
            "indikator": "Indikator Soal baku (contoh: Disajikan wacana/stimulus ..., murid dapat ...)",
            "level": "L1/L2/L3 (Pilih salah satu sesuai standar Puspendik)",
            "bentuk": "Pilihan Ganda",
            "soal": "Pertanyaan Pilihan Ganda (sajikan naskah soal bersih tanpa teks kurung siku [] dan JANGAN mencantumkan tag visual_stimulus di sini)",
            "opsi": ${pgOpsiJson},
            "kunci": "${pgOptionKeys.join('/')}",
            "visual_stimulus": { "type": "nama_tipe_diagram", "params": { "pointer": "bagian_yang_ditunjuk", "label": "X" } },
            "gambar_keyword": "kata kunci ringkas 1-3 kata jika mencari foto otentik (kosongkan jika pakai visual_stimulus)",
            "gambar_prompt_en": "detailed English visual description jika mencari foto, 15-25 kata (kosongkan jika pakai visual_stimulus)"
        } ]`;
    } else {
        const parts: string[] = [];
        if (totalIsian > 0) {
            const isianBentukLabel = isianType === 'Crossword' ? 'Teka-Teki Silang' : isianType === 'Menjodohkan' ? 'Menjodohkan' : 'Isian Singkat';
            parts.push(`"isian": {
            "type": "${isianType || 'Standard'}",
            "data": [ {
                "no": ${totalPrevPG + 1},
                "elemen": "Nama Elemen CP yang sesuai dengan butir soal ini",
                "cp": "Rumusan Capaian Pembelajaran terkait butir soal ini",
                "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik yang diturunkan dari CP untuk butir soal ini",
                "materi": "Materi / Sub-topik spesifik butir soal ini",
                "indikator": "Indikator Soal baku (Disajikan ..., murid dapat ...)",
                "level": "L1/L2/L3",
                "bentuk": "${isianBentukLabel}",
                "soal": "...",
                "kunci": "..."
            } ]
         }`);
        }
        if (totalUraian > 0) {
            const uraianStartNo = totalPrevPG + (totalIsian || 0) + 1;
            parts.push(`"uraian": [ {
                "no": ${uraianStartNo},
                "elemen": "Nama Elemen CP yang sesuai dengan butir soal ini",
                "cp": "Rumusan Capaian Pembelajaran terkait butir soal ini",
                "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik yang diturunkan dari CP untuk butir soal ini",
                "materi": "Materi / Sub-topik spesifik butir soal ini",
                "indikator": "Indikator Soal baku (Disajikan stimulus kasus/data ..., murid dapat menganalisis/merancang ...)",
                "level": "L3",
                "bentuk": "Uraian",
                "soal": "Soal uraian L3 (Penalaran): sertakan stimulus/data/kasus nyata, tuntut penalaran analitis atau evaluasi",
                "kunci": "Jawaban ideal lengkap dengan alasan/argumentasi",
                "rubrik_skor": { "Skor 4": "Analisis lengkap, argumen tepat & logis", "Skor 3": "Analisis cukup, argumen ada namun kurang lengkap", "Skor 2": "Menjawab namun tidak disertai analisis", "Skor 1": "Jawaban tidak relevan atau salah" }
            } ]`);
        }
        jsonStructure = parts.join(',\n                 ');
    }

    let isianRule = "";
    if (!isPG && totalIsian > 0) {
        if (isianType === 'Crossword') {
            isianRule = `\n                9. ATURAN ISIAN (TEKA-TEKI SILANG): Setiap "soal" isian HARUS diawali dengan kata "Mendatar:" atau "Menurun:". Kunci jawaban HARUS 1 kata tanpa spasi (huruf kapital).`;
        } else if (isianType === 'Menjodohkan') {
            isianRule = `\n                9. ATURAN ISIAN (MENJODOHKAN): Setiap "soal" isian berisi pernyataan logis. "kunci" berisi pasangan yang benar dan proporsional.`;
        }
    }

    let taskDesc = '';
    if (isPG) {
        taskDesc = `Generate TEPAT ${count} soal PG (No. ${startNo} s.d. ${startNo + count - 1}) berserta atribut kisi-kisinya secara lengkap.`;
    } else if (totalIsian > 0 && totalUraian > 0) {
        taskDesc = `Generate TEPAT ${totalIsian} soal ISIAN dan ${totalUraian} soal URAIAN beserta atribut kisi-kisinya secara lengkap.`;
    } else if (totalIsian > 0 && totalUraian === 0) {
        taskDesc = `Generate TEPAT ${totalIsian} soal ISIAN saja beserta atribut kisi-kisinya secara lengkap. JANGAN membuat soal uraian (uraian = 0)!`;
    } else if (totalIsian === 0 && totalUraian > 0) {
        taskDesc = `Generate TEPAT ${totalUraian} soal URAIAN saja beserta atribut kisi-kisinya secara lengkap. JANGAN membuat soal isian (isian = 0)!`;
    }

    let uraianRule = '';
    if (!isPG && totalUraian > 0) {
        uraianRule = `\n                6. ATURAN SOAL URAIAN: Minimal 1 soal uraian HARUS berjenis Level L3 (Penalaran) yang menuntut murid: (a) menganalisis situasi/data wacana, (b) memberikan penilaian/argumen berdasar fakta, atau (c) merancang solusi kreatif. Rubrik WAJIB menggunakan 4 level skor.`;
    } else if (!isPG && totalUraian === 0) {
        uraianRule = `\n                6. LARANGAN URAIAN: Pengguna TIDAK MEMBUTUHKAN soal uraian (jumlah = 0). DILARANG KERAS menyertakan field "uraian" dalam output JSON.`;
    }

    const effectiveGambarEnabled = shouldEnableVisualStimulusForTopic(mataPelajaran, topik, isGambarEnabled);
    const isLanguageSubject = /bahasa\s+(?:indonesia|sunda|jawa)|muatan\s+lokal/i.test(mataPelajaran);

    let gambarRule = '';
    if (isPG) {
        if (!effectiveGambarEnabled && isLanguageSubject) {
            gambarRule = `\n                7. ATURAN STIMULUS MAPEL BAHASA (STIMULUS TEKS / WACANA): Untuk materi kebahasaan/sastra "${topik}", stimulus soal WAJIB berupa teks wacana pendek, kalimat autentik, dialog, atau kutipan sastra yang kaya konteks (BUKAN stimulus gambar). DILARANG KERAS menyertakan stimulus gambar visual dan DILARANG menuliskan frasa "Perhatikan gambar berikut!" di naskah soal. Field "visual_stimulus", "gambar_keyword", dan "gambar_prompt_en" WAJIB diisi null/string kosong.`;
        } else if (effectiveGambarEnabled) {
            const adaptiveQuota = calculateAdaptiveVisualQuota(mataPelajaran, topik, count, jenjangKelas);
            const exactImages = adaptiveQuota.exactImages;
            const pct = Math.round(adaptiveQuota.ratio * 100);
            const isMath = /matematika/i.test(mataPelajaran);
            const svgSlots = isMath ? exactImages : Math.ceil(exactImages / 2);
            const photoSlots = isMath ? 0 : exactImages - svgSlots;

            if (isMath) {
                gambarRule = `\n                7. ATURAN GAMBAR MATEMATIKA (KUNCI TEPAT ${exactImages} BUTIR SOAL BERGAMBAR - 100% DIAGRAM SVG PARAMETRIK PRESISI): Fitur ilustrasi gambar AKTIF (${adaptiveQuota.categoryLabel}). Khusus mata pelajaran Matematika, seluruh ${exactImages} butir soal bergambar WAJIB 100% menggunakan DIAGRAM SVG PRESISI ("visual_stimulus").
            - DILARANG KERAS MENGGUNAKAN FOTO GENERATOR AI: Atribut JSON "gambar_keyword" dan "gambar_prompt_en" WAJIB diisi string kosong/null. Generator AI tidak memahami sudut dan skala geometri sehingga DILARANG.
            - VARIASI VISUAL WAJIB (TIDAK BOLEH MONOTON): Setiap butir soal bergambar dalam satu paket ujian WAJIB menggunakan TIPE SVG yang BERBEDA-BEDA agar tampilan soal kaya dan menarik!
              * DILARANG KERAS mengulang tipe dan gambar yang sama (misalnya memasang "pecahan_lingkaran" 3/4 pada lebih dari satu nomor!).
              * Contoh variasi untuk topik Pecahan (pilih tipe berbeda tiap nomor): gunakan "perbandingan_pecahan" (2 batang/lingkaran sejajar) untuk soal membandingkan 2 pecahan, "operasi_pecahan_visual" untuk penjumlahan/pengurangan, "pecahan_persegi" (grid kotak) untuk arsiran kotak, "garis_bilangan_pecahan" untuk letak pecahan, "pita_pecahan" untuk pecahan senilai, "grid_matriks_100" atau "pecahan_desimal_persen_senilai" untuk desimal/persen, dan "pecahan_lingkaran" hanya maksimal 1 nomor!
            - PADA ${exactImages} BUTIR SOAL BERGAMBAR TERSEBUT:
              * ${getSubjectImagePromptGuideline(mataPelajaran, jenjangKelas, topik)}
            - SISA ${count - exactImages} BUTIR SOAL LAINNYA WAJIB TEKS MURNI: atribut "visual_stimulus": null, "gambar_keyword": "", "gambar_prompt_en": "".
              * DILARANG KERAS menyertakan frasa "Perhatikan gambar...", "Perhatikan diagram...", atau sejenisnya di dalam teks naskah soal pada butir-butir teks murni tersebut!
              * DILARANG KERAS menanyakan tanda huruf seperti "huruf X", "bagian X", atau "panah X" pada butir-butir teks murni!
              * Pada ${count - exactImages} butir teks murni, rumuskan pertanyaan langsung secara konseptual atau hitungan matematis murni (contoh: "Sebuah lingkaran memiliki keliling...", BUKAN "Perhatikan gambar lingkaran berikut...").
              * DILARANG KERAS menuliskan teks "visual_stimulus {...}" di dalam teks naskah soal ("soal").`;
            } else {
                gambarRule = `\n                7. ATURAN GAMBAR (KUNCI TEPAT ${exactImages} BUTIR SOAL BERGAMBAR - PROPORSI ADAPTIF ${pct}%: ${svgSlots} DIAGRAM SVG + ${photoSlots} FOTO GENERATOR AI): Fitur ilustrasi gambar AKTIF (${adaptiveQuota.categoryLabel}). Dari ${count} butir soal PG ini, Anda WAJIB memilih TEPAT ${exactImages} butir soal (tidak boleh lebih dan tidak boleh kurang) yang menggunakan stimulus visual dengan rincian kuota:
            - TEPAT ${svgSlots} BUTIR DIAGRAM SVG PRESISI: Atribut JSON "visual_stimulus" terisi spesifikasi tipe diagram, atribut "gambar_keyword" dan "gambar_prompt_en" WAJIB string kosong/null.
            - TEPAT ${photoSlots} BUTIR GAMBAR FOTO OBJEK KONKRET / FENOMENA ALAM NYATA GENERATOR AI (Z-Image-Turbo / Unsplash): Atribut JSON "gambar_keyword" (1-3 kata ringkas) dan "gambar_prompt_en" (15-25 kata deskriptif) terisi, atribut "visual_stimulus" WAJIB diisi null.
            - PERENCANAAN VARIASI VISUAL:
              * Pertanyaan pada setiap butir WAJIB berbeda. Diagram SVG boleh sama apabila sesuai dengan masing-masing pertanyaan; tidak wajib membuat tipe diagram berbeda.
              * Contoh Pembagian BENAR (${exactImages} butir bergambar):
                - Butir Diagram SVG (${svgSlots} butir): atribut JSON "visual_stimulus": { "type": "siklus_air", "params": { "pointer": "kondensasi", "label": "X" } }
                - Butir Foto Generator AI (${photoSlots} butir): atribut JSON "gambar_keyword": "Embun di daun", "gambar_prompt_en": "close up of fresh water morning dew drops on green plant leaves, educational photo"
            - PADA ${exactImages} BUTIR SOAL BERGAMBAR TERSEBUT:
              * ${getSubjectImagePromptGuideline(mataPelajaran, jenjangKelas, topik)}
            - LARANGAN MUTLAK PADA SISA ${count - exactImages} BUTIR SOAL LAINNYA (WAJIB TEKS MURNI TANPA GAMBAR):
              * Sisa ${count - exactImages} butir soal lainnya WAJIB BERUPA TEKS MURNI: atribut "visual_stimulus": null, "gambar_keyword": "", "gambar_prompt_en": "".
              * DILARANG KERAS menyertakan frasa "Perhatikan gambar...", "Perhatikan diagram...", atau sejenisnya di dalam teks naskah soal pada butir-butir teks murni tersebut!
              * DILARANG KERAS menanyakan tanda huruf seperti "huruf X", "bagian X", atau "panah X" pada butir-butir teks murni! Huruf X HANYA boleh ada pada ${svgSlots} butir diagram SVG presisi.
              * Pada ${count - exactImages} butir teks murni, rumuskan pertanyaan langsung secara konseptual (contoh: "Organ lambung pada sistem pencernaan berfungsi untuk...", BUKAN "Bagian yang ditunjuk oleh huruf X berfungsi untuk...").
              * DILARANG KERAS menuliskan teks "visual_stimulus {...}" di dalam teks naskah soal ("soal").`;
            }
        } else {
            gambarRule = `\n                7. GAMBAR: Dilarang menyertakan gambar ("visual_stimulus": null, "gambar_keyword": "", "gambar_prompt_en": "" untuk semua soal).`;
        }
    }

    return `
        Bertindaklah sebagai Profesor dan Pakar Penilaian Pendidikan Berstandar Kurikulum Merdeka & Puspendik Kemendikbudristek.

        I. STANDAR RESMI LEVEL KOGNITIF (PUSPENDIK / BSKAP KEMENDIKBUDRISTEK):
        Setiap butir soal HARUS diberi label level kognitif resmi:
        â”Œâ”€ L1 (Level 1 - Pengetahuan dan Pemahaman) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        â”‚  C1 Mengingat   : sebutkan, tuliskan, definisikan, identifikasi, jodohkan
        â”‚  C2 Memahami    : jelaskan, uraikan, klasifikasikan, ringkas, bedakan
        â”œâ”€ L2 (Level 2 - Aplikasi / Penerapan) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        â”‚  C3 Menerapkan  : hitung, gunakan, tentukan, selesaikan, demonstrasikan
        â”œâ”€ L3 (Level 3 - Penalaran / Higher Order Thinking Skills - HOTS) â”€â”€â”€â”€â”€â”€â”€â”€â”€
        â”‚  C4 Menganalisis: analisis, bandingkan, simpulkan, periksa hubungan sebab-akibat
        â”‚  C5 Mengevaluasi: nilai, justifikasi, kritisi, putuskan, rekomendasikan
        â”‚  C6 Mencipta    : rancang, buat, susun, formulasikan solusi atas masalah kontekstual
        â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

        II. ATURAN WAJIB KISI-KISI & PENYUSUNAN SOAL:
        1. CP (Capaian Pembelajaran): ${resolvedCP ? `Gunakan teks dari ${curriculumAttribution || 'sumber belum ditentukan'} sebagai konteks, tanpa menganggapnya telah diverifikasi: "${resolvedCP}". Formulasikan rumusan CP yang spesifik dan relevan untuk butir-butir soal bertopik "${topik}".` : 'Tidak ada teks CP sumber yang tersedia; jangan mengklaim rumusan CP sebagai kutipan atau verifikasi resmi.'}
        1a. Elemen CP: ${resolvedElements ? `Gunakan elemen berikut dari ${elementsAttribution || 'sumber belum ditentukan'} sebagai konteks, tanpa menganggapnya telah diverifikasi: ${resolvedElements}` : 'Tidak ada teks elemen CP sumber yang tersedia.'}
        1b. WAJIB ELEMEN & TUJUAN PEMBELAJARAN (TP): Setiap butir soal (PG, Isian, maupun Uraian) WAJIB mengisi field "elemen" (nama elemen CP yang paling relevan, ringkas 1-4 kata) dan field "tp" (rumusan Tujuan Pembelajaran spesifik yang diturunkan dari CP dengan kata kerja operasional terukur, gunakan kata 'murid', dilarang 'peserta didik').
        2. LINGKUP MATERI: ${topik}
        3. PROPORSI TARGET LEVEL: ${hotsRatio || '30:40:30'} (L1 : L2 : L3). Terapkan secara presisi!
        4. TUGAS: ${taskDesc}
        5. ATURAN INDIKATOR SOAL: Setiap butir soal WAJIB memiliki indikator soal baku:
           "Disajikan [stimulus/konteks], murid dapat [kata kerja operasional] [materi]".
           DILARANG MENGGUNAKAN KATA 'Peserta Didik' / 'peserta didik'. Selalu gunakan kata 'Murid' / 'murid'.
        6. DISTRIBUSI KUNCI PG: Distribusikan kunci jawaban (${pgOptionKeys.join('/')}) secara ACAK dan MERATA.${isEarlyGrade ? ' CATATAN BAKU PUSPENDIK: Untuk Kelas 1, 2, dan 3 (Fase A), setiap butir PG HANYA memiliki 3 opsi jawaban (A, B, C).' : ' Untuk Kelas 4, 5, dan 6 (Fase B & C), WAJIB menyertakan kunci jawaban D secara proporsional (~25% dari total soal PG), termasuk memvariasikan letak jawaban pada soal angka/urutan agar tidak selalu berada di tengah (B/C).'}
        7. ATURAN SOAL L3 / PENALARAN (WAJIB): Setiap soal yang diberi label "L3" WAJIB memiliki STIMULUS â€” berupa mini-wacana, penggalan cerita, data/angka sederhana, pernyataan kasus nyata â€” yang ditulis SEBELUM pertanyaan. Pertanyaan L3 tidak boleh bisa dijawab tanpa menelaah stimulusnya.${uraianRule}
        8. LARANGAN MERUJUK GAMBAR PADA ISIAN & URAIAN: Butir soal Isian dan Uraian disajikan dalam bentuk narasi atau teks mandiri. DILARANG KERAS menggunakan kata pembuka seperti "Perhatikan gambar", "Amatilah gambar", "Lihat gambar", atau "Look at the picture" jika tidak ada gambar yang disediakan! Sajikan konteks secara deskriptif/verbal.
        9. ATURAN KONSISTENSI FORMAT TABEL (SANGAT PENTING):
           - Jika butir soal (baik PG, Isian, maupun Uraian) menyajikan stimulus atau data dalam bentuk TABEL, WAJIB menggunakan format Tabel Markdown Standar yang LENGKAP:
             * Setiap baris tabel WAJIB diawali dan diakhiri dengan karakter pipa (|).
             * WAJIB menyertakan baris pemisah kolom/header dengan strip (| :--- | :---: | :---: |).
             * Contoh tabel vertikal:
               | Nama Barang | Harga Satuan | Jumlah |
               | :--- | :---: | :---: |
               | Buku Tulis | Rp 5.000 | 12 |
               | Pensil 2B | Rp 3.000 | 24 |
             * Contoh tabel horizontal (misal hari & penjualan):
               | Hari | Senin | Selasa | Rabu | Kamis | Jumat |
               | :--- | :---: | :---: | :---: | :---: | :---: |
               | Penjualan (kg) | 25 | 32 | 18 | 35 | 29 |
             * DILARANG KERAS menyajikan data tabel hanya dengan spasi/tab tanpa pipa (|), dan DILARANG menulis format semi-tabel seperti "Hari : Senin | Selasa | ...". Seluruh data tabel WAJIB di dalam tabel Markdown utuh!
             * Berikan jarak baris kosong (\\n\\n) sebelum tabel dan setelah tabel.
             * PERTANYAAN POKOK / KALIMAT TANYA (misalnya: "Berdasarkan tabel tersebut, kesimpulan yang paling tepat adalah ..."): WAJIB DITULIS SETELAH TABEL pada baris baru (\\n\\n), DILARANG KERAS dimasukkan ke dalam baris atau sel tabel!
             * Butir soal yang menyajikan TABEL Markdown TIDAK BOLEH dijadikan butir bergambar: isi "visual_stimulus": null, "gambar_keyword": "", dan "gambar_prompt_en": "". Tabel TIDAK dihitung sebagai bagian dari kuota butir bergambar.${gambarRule}
        ${isPG ? '9.' : '8.'} LARANGAN: JANGAN menulis teks label "L1", "L2", "L3" di dalam teks pertanyaan yang dibaca murid. Label disimpan pada field "level". JANGAN menambahkan field "gambar" ke soal isian maupun uraian.${isianRule}
        ${getKelasAdaptation(jenjangKelas)}

        ${isPG ? '10.' : '9.'} PEDOMAN EFISIENSI PENALARAN (REASONING EFFICIENCY):
        - Jika model AI menggunakan mode penalaran (Reasoning / Extended Thinking / Chain of Thought):
          * Buat telaah perancangan butir soal secara RINGKAS, PADAT, dan LANGSUNG (maksimal 1-2 kalimat pertimbangan per nomor).
          * DILARANG mengulang-ulang kutipan teks regulasi, menyalin teks prompt, atau membuat monolog analisis bertele-tele.
          * Segera formulasikan output struktur JSON yang diminta secara lengkap dan valid agar proses selesai tepat waktu.

        III. FORMAT OUTPUT JSON (berikan JSON valid saja, tanpa teks pengantar):
        {
           ${jsonStructure}
        }

        IV. KONTEKS DATA:
        - Mata Pelajaran : ${mataPelajaran}
        - Topik / Materi : ${topik}
        - Jenjang Kelas  : ${jenjangKelas}
        - Semester       : ${semester || '-'}
    `;
};

const SLUG_MAP: Record<string, string> = {
    vertex: 'vertex-proxy',
    gemini: 'gemini-flash',
    bedrock: 'bedrock-claude',
    mistral: 'mistral-large',
    z_ai: 'glm4-flash'
};

// Helper: Normalisasi kisi-kisi untuk seluruh butir soal (PG, Isian, Uraian)
function normalizeAssessmentItems(finalData: any, resolvedCP: string, topik: string, isianType: string, totalPG: number) {
    if (finalData.pg && Array.isArray(finalData.pg)) {
        finalData.pg.forEach((q: any, i: number) => {
            normalizeItemKisiMetadata(q, 'Pilihan Ganda', i + 1, resolvedCP, topik);
        });
    }

    if (finalData.isian?.data && Array.isArray(finalData.isian.data)) {
        const isianBentukLabel = isianType === 'Crossword' ? 'Teka-Teki Silang' : isianType === 'Menjodohkan' ? 'Menjodohkan' : 'Isian Singkat';
        finalData.isian.data.forEach((q: any, i: number) => {
            normalizeItemKisiMetadata(q, isianBentukLabel, (q.no || (totalPG + i + 1)), resolvedCP, topik);
        });
    }

    if (finalData.uraian && Array.isArray(finalData.uraian)) {
        finalData.uraian.forEach((q: any, i: number) => {
            const defaultUraianNo = (finalData.isian?.data?.length ? Math.max(...finalData.isian.data.map((x: any) => x.no || 0)) : totalPG) + i + 1;
            normalizeItemKisiMetadata(q, 'Uraian', (q.no || defaultUraianNo), resolvedCP, topik);
        });
    }
}

const DIAGRAM_REFERENCE_PATTERN = /\b(?:perhatikan|amatilah|lihatlah|cermati|berdasarkan)\b[\s\S]{0,80}?\b(?:gambar|diagram|grafik|bagan|ilustrasi|jaring|skema|model)\b|\b(?:gambar|diagram|grafik|bagan|ilustrasi|jaring|skema|model)\s+(?:berikut|di\s+bawah|di\s+samping)\b/i;

export function questionNeedsDiagram(soal: unknown): boolean {
    return DIAGRAM_REFERENCE_PATTERN.test(String(soal || ''));
}

export const POINTER_ENTITY_NAMES: Record<string, string> = {
    // Pencernaan & Detail Organ
    lambung: 'organ lambung',
    rugae: 'dinding lambung (rugae)',
    kardia: 'bagian kardia lambung',
    fundus: 'bagian fundus lambung',
    pilorus: 'bagian pilorus lambung',
    mulut: 'organ mulut',
    kerongkongan: 'kerongkongan (esofagus)',
    'usus halus': 'usus halus',
    'usus besar': 'usus besar',
    hati: 'organ hati',
    pankreas: 'organ pankreas',
    empedu: 'kantong empedu',
    anus: 'anus',
    // Vili usus
    vili: 'vili (jonjot usus halus)',
    kapiler: 'pembuluh kapiler',
    lakteal: 'pembuluh lakteal',
    epitel: 'sel epitel usus',
    // Gigi
    seri: 'gigi seri',
    taring: 'gigi taring',
    geraham: 'gigi geraham',
    'geraham depan': 'gigi geraham depan',
    'geraham belakang': 'gigi geraham belakang',
    // Pernapasan
    trakea: 'trakea (tenggorokan)',
    hidung: 'rongga hidung',
    bronkus: 'bronkus',
    bronkiolus: 'bronkiolus',
    alveolus: 'alveolus',
    diafragma: 'otot diafragma',
    'paru-paru': 'paru-paru',
    laring: 'laring',
    faring: 'faring',
    // Siklus air
    evaporasi: 'proses evaporasi (penguapan)',
    transpirasi: 'proses transpirasi',
    kondensasi: 'proses kondensasi (pengembunan)',
    presipitasi: 'proses presipitasi (hujan)',
    infiltrasi: 'proses infiltrasi (penyerapan air)',
    // Metamorfosis
    telur: 'tahap telur',
    ulat: 'tahap larva (ulat)',
    kepompong: 'tahap pupa (kepompong)',
    'kupu-kupu': 'tahap kupu-kupu dewasa',
    // Bagian bunga
    putik: 'putik bunga',
    'benang sari': 'benang sari bunga',
    mahkota: 'mahkota bunga',
    kelopak: 'kelopak bunga',
    'bakal biji': 'bakal biji bunga',
    // Rantai makanan
    produsen: 'organisme produsen',
    konsumen1: 'konsumen tingkat I',
    konsumen2: 'konsumen tingkat II',
    konsumen3: 'konsumen tingkat III',
    pengurai: 'pengurai (dekomposer)',
    // Peta Indonesia
    sulawesi: 'Pulau Sulawesi',
    sumatra: 'Pulau Sumatra',
    kalimantan: 'Pulau Kalimantan',
    papua: 'Pulau Papua',
    maluku: 'Kepulauan Maluku',
    bali_nusra: 'Kepulauan Bali dan Nusa Tenggara',
    jawa: 'Pulau Jawa',
    // Tata surya
    bumi: 'Planet Bumi',
    merkurius: 'Planet Merkurius',
    venus: 'Planet Venus',
    mars: 'Planet Mars',
    yupiter: 'Planet Yupiter',
    saturnus: 'Planet Saturnus',
    uranus: 'Planet Uranus',
    neptunus: 'Planet Neptunus',
    // Perisai Pancasila
    '1': 'Simbol Bintang (Sila ke-1)',
    '2': 'Simbol Rantai (Sila ke-2)',
    '3': 'Simbol Pohon Beringin (Sila ke-3)',
    '4': 'Simbol Kepala Banteng (Sila ke-4)',
    '5': 'Simbol Padi dan Kapas (Sila ke-5)',
};

export const ENTITY_CLUES: Record<string, string> = {
    lambung: 'Organ pencernaan yang memproduksi asam klorida (HCl) dan enzim pepsin untuk mencerna protein',
    'usus halus': 'Saluran pencernaan tempat terjadinya penyerapan sari-sari makanan ke dalam pembuluh darah',
    'usus besar': 'Saluran pencernaan yang berfungsi menyerap air dan membusukkan sisa makanan',
    hati: 'Organ tubuh yang menghasilkan cairan empedu untuk membantu pencernaan lemak',
    mulut: 'Bagian awal saluran pencernaan tempat terjadinya pencernaan mekanik dan kimiawi oleh enzim ptialin',
    kerongkongan: 'Saluran pencernaan yang melakukan gerakan peristaltik untuk mendorong makanan ke lambung',
    anus: 'Bagian akhir dari saluran pencernaan yang berfungsi mengeluarkan sisa makanan (feses)',
    seri: 'Gigi pada manusia yang berbentuk pahat dan berfungsi untuk memotong makanan',
    taring: 'Gigi pada manusia yang berbentuk runcing dan berfungsi untuk merobek makanan',
    geraham: 'Gigi pada manusia yang memiliki permukaan lebar dan bergelombang untuk mengunyah makanan',
    trakea: 'Saluran pernapasan berbentuk pipa yang tersusun dari cincin tulang rawan dan memiliki silia penyaring debu',
    bronkus: 'Percabangan saluran pernapasan yang menghubungkan trakea dengan paru-paru kanan dan kiri',
    alveolus: 'Gelembung-gelembung halus di dalam paru-paru tempat terjadinya pertukaran oksigen dan karbon dioksida',
    diafragma: 'Otot utama pernapasan yang membatasi rongga dada dan rongga perut',
    evaporasi: 'Peristiwa penguapan air dari permukaan bumi ke atmosfer karena panas matahari',
    kondensasi: 'Peristiwa pengembunan uap air menjadi titik-titik air pembentuk awan di atmosfer',
    presipitasi: 'Peristiwa jatuhnya titik-titik air dari atmosfer ke bumi dalam bentuk hujan',
    sulawesi: 'Pulau di Indonesia yang berbentuk menyerupai huruf K dan memiliki fauna endemik anoa serta babirusa',
    papua: 'Pulau di Indonesia yang memiliki puncak bersalju Jayawijaya dan fauna endemik burung cendrawasih',
    sumatra: 'Pulau di Indonesia yang memiliki fauna endemik harimau sumatra dan bunga Rafflesia arnoldii',
    kalimantan: 'Pulau di Indonesia yang terkenal dengan julukan Pulau Seribu Sungai dan habitat orangutan',
    jawa: 'Pulau di Indonesia yang memiliki kepadatan penduduk tertinggi dan habitat badak bercula satu',
};

export function healUnselectedVisualQuestion(question: any): void {
    if (!question || typeof question.soal !== 'string') return;

    const rawPointer = String(question.visual_stimulus?.params?.pointer || '').toLowerCase().trim();
    let targetEntity = '';
    if (rawPointer && POINTER_ENTITY_NAMES[rawPointer]) {
        targetEntity = POINTER_ENTITY_NAMES[rawPointer];
    } else if (rawPointer) {
        targetEntity = rawPointer;
    } else if (question.gambar_keyword && typeof question.gambar_keyword === 'string') {
        targetEntity = question.gambar_keyword.trim();
    }

    if (!targetEntity && typeof question.soal === 'string') {
        const topicMatch = question.soal.match(/(?:gambar|diagram|foto|skema|ilustrasi)\s+(?:penampang|struktur|bagian|organ|sistem)?\s*([a-zA-Z\s]{3,30}?)\s+(?:berikut|di\s+bawah|di\s+samping)[!.,]/i);
        if (topicMatch && topicMatch[1]) {
            targetEntity = topicMatch[1].trim();
        }
    }

    let text = question.soal
        .replace(/^(?:Perhatikan|Amatilah|Lihatlah|Cermati|Berdasarkan)\s+(?:gambar|diagram|foto|bagan|skema|ilustrasi|grafik)[^!.,\n]*[!.,]?\s*/i, '')
        .replace(/^(?:Gambar|Diagram|Foto|Bagan|Skema|Ilustrasi|Grafik)\s+(?:berikut|di\s+bawah|di\s+samping)[^!.,\n]*[!.,]?\s*/i, '')
        .trim();

    const pointerRegex = /(?:bagian|organ|struktur|gigi|proses|tahap|komponen|lapisan|wilayah|pulau|planet|hewan|tumbuhan)?\s*(?:yang\s+ditunjuk(?:\s+oleh)?\s+(?:tanda\s+panah|huruf\s+[a-dx]|tanda\s+x)|bertanda\s+[a-dx]|bernomor\s+\d+)/gi;

    let inOptions = false;
    if (question.opsi && typeof question.opsi === 'object') {
        const candidates = [rawPointer, targetEntity].filter(Boolean).map(s => s.toLowerCase());
        for (const key of ['A', 'B', 'C', 'D']) {
            const opt = String(question.opsi[key] || '').toLowerCase().trim();
            for (const cand of candidates) {
                if (opt && (opt === cand || opt.includes(cand) || cand.includes(opt))) {
                    inOptions = true;
                    break;
                }
            }
            if (inOptions) break;
        }
    }

    if (inOptions && rawPointer && ENTITY_CLUES[rawPointer]) {
        text = text.replace(pointerRegex, ENTITY_CLUES[rawPointer]);
    } else if (targetEntity) {
        text = text.replace(pointerRegex, (match: string) => {
            const m = match.toLowerCase();
            if (m.startsWith('gigi') && !targetEntity.toLowerCase().startsWith('gigi')) {
                return `Gigi ${targetEntity}`;
            }
            if (m.startsWith('organ') && !targetEntity.toLowerCase().startsWith('organ')) {
                return `Organ ${targetEntity}`;
            }
            if (m.startsWith('proses') && !targetEntity.toLowerCase().startsWith('proses')) {
                return `Proses ${targetEntity}`;
            }
            if (m.startsWith('bagian') && !targetEntity.toLowerCase().startsWith('bagian')) {
                return `Bagian ${targetEntity}`;
            }
            return targetEntity;
        });
        text = text.replace(/\b(?:organ|bagian|tahap|proses|lapisan)\s+[a-dx]\b/gi, targetEntity);
    } else {
        text = text.replace(pointerRegex, 'bagian/organ tersebut');
        text = text.replace(/\b(?:organ|bagian|tahap|proses|lapisan)\s+[a-dx]\b/gi, 'bagian/organ tersebut');
    }

    text = text
        .replace(/\b(?:pada\s+gambar|pada\s+diagram|pada\s+grafik|pada\s+skema|di\s+bawah|di\s+samping)\b/gi, '')
        .replace(/\s*\([a-dxX]\)/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();

    if (text.length > 5) {
        question.soal = text.charAt(0).toUpperCase() + text.slice(1);
    }
}

function markQuestionImageUnavailable(question: any, reason = 'image_unavailable') {
    const current = question?.gambar && typeof question.gambar === 'object' ? question.gambar : {};
    const image: Record<string, any> = {};
    for (const field of ['alt', 'credit', 'title', 'description', 'caption']) {
        if (typeof current[field] === 'string') image[field] = current[field];
    }
    image.imageUnavailable = true;
    image.imageUnavailableReason = reason;
    question.gambar = image;
}

export function skipGeneratedQuestionImage(question: any, reason: string) {
    const explicitlyRequired = question.imageRequired === true || question.visual_required === true;
    // Quota exclusions may be healed into text-only questions. Disabling image
    // generation must not erase an explicit requirement or hide its failure.
    if (reason === 'image_not_selected' || (reason === 'image_generation_disabled' && !explicitlyRequired)) {
        healUnselectedVisualQuestion(question);
        delete question.visual_stimulus;
        delete question.gambar_keyword;
        delete question.gambar_prompt_en;
        delete question.svg;
        delete question.imageUnavailable;
        delete question.imageUnavailableReason;
        delete question.gambar;
        question.imageRequired = false;
        question.visual_required = false;
        return;
    }

    const required = explicitlyRequired || questionNeedsDiagram(question.soal);
    // A skipped renderer spec must not later resurrect the image in persistence.
    delete question.visual_stimulus;
    delete question.gambar_keyword;
    delete question.gambar_prompt_en;
    delete question.svg;
    delete question.imageUnavailable;
    if (required) markQuestionImageUnavailable(question, reason);
    else delete question.gambar;
}

/**
 * The audit runs before durability. If storage or asset normalization then loses a
 * required image, the stored certificate must say so instead of claiming "verified".
 */
function reconcileAuditWithImages(data: any) {
    const items = [...(data?.pg || []), ...(data?.isian?.data || []), ...(data?.uraian || [])];
    let passed = 0, repaired = 0, flagged = 0;
    for (const question of items) {
        if (!question?.audit) continue;
        const unavailable = question.imageUnavailable === true || question.gambar?.imageUnavailable === true;
        const required = question.imageRequired === true || question.visual_required === true
            || questionNeedsDiagram(question.soal);
        if (unavailable && required) {
            question.audit = {
                ...question.audit,
                status: 'flagged',
                quality_score: 0,
                key_verified: false,
                kaidah_puspendik: false,
                hots_valid: false,
                distraktor_homogen: false,
                notes: 'Gambar wajib tidak tersedia setelah penyimpanan; unggah ulang atau ganti butir.'
            };
        }
        if (question.audit.status === 'flagged') flagged++;
        else if (question.audit.status === 'repaired') repaired++;
        else if (question.audit.status === 'verified') passed++;
    }
    if (data?._audit) {
        const reviewed = items.filter(question => question?.audit).length;
        data._audit = {
            ...data._audit,
            total_reviewed: reviewed,
            passed_count: passed,
            repaired_count: repaired,
            flagged_count: flagged,
            overall_quality_score: reviewed
                ? Math.round(items.reduce((sum, question) => sum + (question?.audit?.quality_score || 0), 0) / reviewed)
                : 0
        };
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

// Helper: Prompt Builder untuk Surgical Batch Regeneration (Multi-Item)
export function buildBatchRegeneratePrompt(params: {
    mataPelajaran: string;
    topik: string;
    jenjangKelas: string;
    semester: string;
    capaianPembelajaran: string;
    customInstruction?: string;
    itemsToReplace: Array<{
        type: 'pg' | 'isian' | 'uraian';
        no: number;
        level?: string;
        materi?: string;
        cp?: string;
        currentSoal?: string;
    }>;
    existingQuestionsSummary?: string[];
}): string {
    const {
        mataPelajaran, topik, jenjangKelas, semester,
        capaianPembelajaran, customInstruction, itemsToReplace,
        existingQuestionsSummary
    } = params;

    const isEarlyGrade = isEarlyGradeAssessment(jenjangKelas);
    const pgKeyHint = isEarlyGrade ? 'A/B/C' : 'A/B/C/D';
    const sampleOpsi = isEarlyGrade ? '"A": "...", "B": "...", "C": "..."' : '"A": "...", "B": "...", "C": "...", "D": "..."';

    return `
Bertindaklah sebagai "Pakar Pengembang Instrumen Penilaian Puspendik Kemendikbudristek & BSKAP No. 046 Tahun 2025".
TUGAS ANDA: Membuat ${itemsToReplace.length} butir soal pengganti baru berkualitas tinggi untuk menggantikan nomor-nomor tertentu dalam naskah ujian "${mataPelajaran} - ${topik} (${jenjangKelas}, Semester ${semester})".

CAPAIAN PEMBELAJARAN (CP):
${capaianPembelajaran || topik}

${customInstruction ? `ARAHAN KHUSUS DARI GURU PENGAMPU (SANGAT KRUSIAL / PRIORITAS TINGGI):\n"${customInstruction}"\n` : ''}

${existingQuestionsSummary && existingQuestionsSummary.length > 0 ? `
RINGKASAN MATERI SOAL-SOAL LAIN YANG SUDAH ADA DALAM UJIAN (DILARANG MEMBUAT SOAL YANG SAMA/MIRIP DENGAN DAFTAR INI AGAR TIDAK OVERLAP):
${existingQuestionsSummary.slice(0, 15).map((s) => `- ${s}`).join('\n')}
` : ''}

DAFTAR BUTIR SOAL YANG WAJIB ANDA BUATKAN PENGGANTI BARU:
${itemsToReplace.map(it => `
- NOMOR URUT: ${it.no}
  Bentuk: ${it.type === 'pg' ? 'Pilihan Ganda' : it.type === 'isian' ? 'Isian Singkat' : 'Uraian'}
  Target Level Kognitif: ${it.level || 'L2'}
  Materi / Indikator: ${it.materi || topik}
  ${it.currentSoal ? `Wacana Soal Lama (DILARANG menggunakan teks/wacana ini lagi, buat kasus baru): "${it.currentSoal.substring(0, 160)}..."` : ''}
`).join('\n')}

STANDAR MUTU PUSPENDIK:
1. Pokok soal (stem) dirumuskan jelas, tegas, dan tidak memberikan bocoran jawaban.
2. Soal Pilihan Ganda WAJIB memiliki ${isEarlyGrade ? '3 opsi (A, B, C)' : '4 opsi (A, B, C, D)'}.
3. Kunci jawaban harus valid, bervariasi merata (${pgKeyHint}), dan dapat dipertanggungjawabkan secara kurikulum.
4. DILARANG menggunakan opsi "Semua jawaban benar", "Semua salah", atau sejenisnya.
5. Pengecoh (distraktor) harus logis, homogen, dan berfungsi dengan baik.

OUTPUT FORMAT WAJIB (JSON MURNI TANPA MARKDOWN):
{
  "items": [
    ${itemsToReplace.map(it => {
        if (it.type === 'pg') {
            return `{
      "no": ${it.no},
      "bentuk": "Pilihan Ganda",
      "level": "${it.level || 'L2'}",
      "elemen": "Nama Elemen CP yang relevan...",
      "cp": "${capaianPembelajaran || topik}",
      "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik...",
      "materi": "${it.materi || topik}",
      "indikator": "Rumusan indikator soal...",
      "soal": "Teks pertanyaan naskah soal...",
      "opsi": { ${sampleOpsi} },
      "kunci": "${pgKeyHint}",
      "pembahasan": "Penjelasan kunci jawaban..."
    }`;
        } else {
            return `{
      "no": ${it.no},
      "bentuk": "${it.type === 'isian' ? 'Isian Singkat' : 'Uraian'}",
      "level": "${it.level || 'L2'}",
      "elemen": "Nama Elemen CP yang relevan...",
      "cp": "${capaianPembelajaran || topik}",
      "tp": "Rumusan Tujuan Pembelajaran (TP) spesifik...",
      "materi": "${it.materi || topik}",
      "indikator": "Rumusan indikator soal...",
      "soal": "Teks pertanyaan...",
      "kunci": "Jawaban benar / rubrik penilaian...",
      "pembahasan": "Penjelasan..."
    }`;
        }
    }).join(',\n    ')}
  ]
}
`;
}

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
                healedReplacements.push(healedItem);
            } else {
                found.soal = normalizeSoalMarkdown(cleanPromptDebris(found.soal || ''));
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
