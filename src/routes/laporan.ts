import { Hono } from 'hono';
import { z } from 'zod';
import { getOrganizationSettings, getDocumentOrganizationSettings } from '../lib/organization';
import { getCurrentUser, getCookie } from '../lib/auth';
import { AIService } from '../services/ai';
import { buildLaporanPrompt } from '../lib/prompts';
import { generateLaporanBuffer } from '../lib/docx-generator';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';
import { successResponse, Errors, ErrorCodes } from '../lib/response';
import type { LaporanData } from '../types';
import { requireSession } from '../lib/session-middleware';
import { requireAIAdmission } from '../lib/ai-admission';
import { canAccessLaporan, canListAllLaporan, isLaporanStatus } from '../lib/laporan-policy';
import { copyBytesToArrayBuffer } from '../lib/binary';
import { recordAIGeneration } from '../lib/telemetry';

type Bindings = {
    DB: D1Database;
    STORAGE?: R2Bucket;
    MISTRAL_API_KEY?: string;
    Z_AI_API_KEY?: string;
    GEMINI_API_KEY?: string;
    BEDROCK_API_KEY?: string;
    BEDROCK_REGION?: string;
    VERTEX_API_KEY?: string;
    AI_BACKEND_KEY?: string;
};

const laporan = new Hono<{ Bindings: Bindings }>();

const PhotoEntrySchema = z.union([
    z.string().trim().min(1).max(2048),
    z.object({
        url: z.string().trim().min(1).max(2048),
        caption: z.string().max(300).optional().default(''),
    }),
]);

const GenerateLaporanSchema = z.object({
    judul_laporan: z.string().trim().min(1, 'Judul laporan wajib diisi').max(300),
    periode: z.string().trim().min(1, 'Periode pelaksanaan wajib diisi').max(160),
    waktu: z.string().max(120).optional().nullable(),
    program_kerja_judul: z.string().max(300).optional().nullable(),
    tema: z.string().max(300).optional().nullable(),
    narasumber: z.string().max(300).optional().nullable(),
    tempat: z.string().max(300).optional().nullable(),
    model: z.string().max(100).optional(),
});

const SaveLaporanSchema = z.object({
    program_kerja_id: z.union([z.number().int().positive(), z.null()]).optional(),
    judul_laporan: z.string().trim().min(1, 'Judul laporan wajib diisi').max(300),
    periode: z.string().trim().max(160).optional().nullable(),
    waktu: z.string().trim().max(120).optional().nullable(),
    tempat: z.string().trim().max(300).optional().nullable(),
    narasumber: z.string().trim().max(300).optional().nullable(),
    tema: z.string().trim().max(300).optional().nullable(),
    pendahuluan_latar_belakang: z.string().max(20000).optional().nullable(),
    pendahuluan_tujuan: z.string().max(20000).optional().nullable(),
    pendahuluan_manfaat: z.string().max(20000).optional().nullable(),
    pelaksanaan_waktu_tempat: z.string().max(20000).optional().nullable(),
    pelaksanaan_materi: z.string().max(20000).optional().nullable(),
    pelaksanaan_peserta: z.string().max(20000).optional().nullable(),
    hasil_uraian: z.string().max(20000).optional().nullable(),
    hasil_tindak_lanjut: z.string().max(20000).optional().nullable(),
    hasil_dampak: z.string().max(20000).optional().nullable(),
    penutup_simpulan: z.string().max(20000).optional().nullable(),
    penutup_saran: z.string().max(20000).optional().nullable(),
    lampiran_foto: z.array(PhotoEntrySchema).max(20).optional().default([]),
    status: z.string().optional(),
});

function safeParseLampiranFoto(raw: unknown): Array<string | { url: string; caption?: string }> {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'string') return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

const LAPORAN_MANAGER_ROLES = new Set(['super_admin', 'admin', 'operator', 'ketua_kkg']);

function canManageLaporan(user: any): boolean {
    if (!user) return false;
    const effectiveRole = String(user.role_extended || user.role_label || user.role || '').trim().toLowerCase();
    const baseRole = String(user.role || '').trim().toLowerCase();
    return canListAllLaporan(user)
        || LAPORAN_MANAGER_ROLES.has(effectiveRole)
        || LAPORAN_MANAGER_ROLES.has(baseRole);
}

async function resolveLaporanUser(c: any): Promise<any> {
    const existing = c.get?.('user');
    if (existing) return existing;
    const authHeader = c.req.header('Authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined;
    const sessionId = getCookie(c.req.header('Cookie'), 'session') || bearerToken;
    return await getCurrentUser(c.env.DB, sessionId);
}

// Helper to check ownership or manager status
async function checkLaporanAccess(c: any, id: string) {
    const user: any = await resolveLaporanUser(c);
    if (!user) return { user: null, allowed: false };

    const result = await c.env.DB.prepare(
        'SELECT user_id, status FROM laporan_kegiatan WHERE id = ?'
    ).bind(id).first();

    if (!result) return { user, allowed: false, notFound: true };

    return { user, allowed: canManageLaporan(user) || canAccessLaporan(user, result.user_id), status: result.status };
}

// POST /api/laporan/generate-content - Generate AI Content for Laporan (pengurus/dokumen only)
laporan.post('/generate-content', requireSession, async (c, next) => {
    const user: any = await resolveLaporanUser(c);
    if (!user) return Errors.unauthorized(c);
    if (!canManageLaporan(user)) {
        return Errors.forbidden(c, 'Penyusunan Laporan Kegiatan (LPJ) hanya tersedia untuk Pengurus, Operator, Ketua KKG, atau Admin.');
    }
    await next();
}, requireAIAdmission, rateLimitMiddleware(RATE_LIMITS.ai), async (c) => {
    const user: any = await resolveLaporanUser(c);
    if (!user) return Errors.unauthorized(c);

    try {
        const rawBody = await c.req.json();
        const parsedInput = GenerateLaporanSchema.safeParse(rawBody);
        if (!parsedInput.success) {
            const firstErr = parsedInput.error.issues[0]?.message || 'Judul laporan dan periode wajib diisi';
            return Errors.validation(c, firstErr);
        }

        const {
            judul_laporan,
            periode,
            waktu,
            program_kerja_judul,
            tema,
            narasumber,
            tempat,
            model = 'vertex',
        } = parsedInput.data;

        const startedAt = Date.now();
        const settings: any = await getOrganizationSettings(c.env.DB);
        const periodeWithWaktu = waktu ? `${periode} (${waktu})` : periode;

        const prompt = buildLaporanPrompt({
            judul_laporan,
            periode: periodeWithWaktu,
            program_kerja_judul: program_kerja_judul || undefined,
            tema: tema || undefined,
            narasumber: narasumber || undefined,
            tempat: tempat || undefined,
            settings,
        });

        const ai = new AIService(c.env);
        ai.setAbortSignal(c.req.raw.signal);
        try { ai.setExecutionContext(c.executionCtx); } catch {}
        await ai.loadProviders(c.env.DB);

        const slugMap: Record<string, string> = {
            vertex: 'vertex-proxy',
            gemini: 'gemini-flash',
            bedrock: 'bedrock-claude',
            mistral: 'mistral-large',
            z_ai: 'glm4-flash',
        };
        const preferredSlug = slugMap[model] || model;
        const aiResponse = await ai.generateText(prompt, preferredSlug);
        const generatedText = aiResponse.content;

        // Robust parsing logic
        const extractRegex = (startPattern: RegExp, endPattern: RegExp | null = null): string => {
            try {
                const matchStart = generatedText.match(startPattern);
                if (!matchStart) return '';

                const startIndex = matchStart.index! + matchStart[0].length;
                let endIndex = generatedText.length;

                if (endPattern) {
                    const restOfText = generatedText.slice(startIndex);
                    const matchEnd = restOfText.match(endPattern);
                    if (matchEnd) {
                        endIndex = startIndex + matchEnd.index!;
                    } else {
                        const nextChapter = restOfText.match(/\nBAB\s+[IVX]+/i);
                        if (nextChapter) endIndex = startIndex + nextChapter.index!;
                    }
                }

                let content = generatedText.substring(startIndex, endIndex).trim();
                content = content.replace(/^[:\-\s]+/, '').trim();
                return content;
            } catch {
                return '';
            }
        };

        const p = (str: string) => new RegExp(`(?:^|\\n)\\s*(?:\\*\\*)?\\s*${str}\\s*(?:\\*\\*)?\\s*(?:$|\\n|:)`, 'i');
        const bab = (num: string, title: string) => new RegExp(`(?:^|\\n)\\s*(?:\\*\\*)?\\s*BAB\\s+${num}[:\\s]+${title}\\s*(?:\\*\\*)?\\s*(?:$|\\n)`, 'i');

        const parsed = {
            pendahuluan_latar_belakang: extractRegex(p('A\\.\\s*Latar\\s*Belakang'), p('B\\.\\s*Tujuan')),
            pendahuluan_tujuan: extractRegex(p('B\\.\\s*Tujuan'), p('C\\.\\s*Manfaat')),
            pendahuluan_manfaat: extractRegex(p('C\\.\\s*Manfaat'), bab('II', 'PELAKSANAAN')),
            pelaksanaan_waktu_tempat: extractRegex(p('A\\.\\s*Waktu\\s*dan\\s*Tempat'), p('B\\.\\s*Materi')),
            pelaksanaan_materi: extractRegex(p('B\\.\\s*Materi\\s*Kegiatan'), p('C\\.\\s*Narasumber')),
            pelaksanaan_peserta: extractRegex(p('C\\.\\s*Narasumber\\s*dan\\s*Peserta'), bab('III', 'HASIL')),
            hasil_uraian: extractRegex(p('A\\.\\s*Uraian\\s*Jalannya\\s*Kegiatan'), p('B\\.\\s*Tindak\\s*Lanjut')),
            hasil_tindak_lanjut: extractRegex(p('B\\.\\s*Tindak\\s*Lanjut'), p('C\\.\\s*Dampak')),
            hasil_dampak: extractRegex(p('C\\.\\s*Dampak'), bab('IV', 'PENUTUP')),
            penutup_simpulan: extractRegex(p('A\\.\\s*Simpulan'), p('B\\.\\s*Saran')),
            penutup_saran: extractRegex(p('B\\.\\s*Saran'), null),
        };

        const missingSections = Object.entries(parsed).filter(([, value]) => !value.trim()).map(([key]) => key);
        if (missingSections.length === Object.keys(parsed).length) {
            throw new Error('Jawaban AI belum memuat bagian laporan yang dapat ditinjau. Silakan coba lagi.');
        }

        try {
            await recordAIGeneration(c.env.DB, {
                user_id: user.id,
                user_nama: user.nama,
                sekolah: user.sekolah || user.sekolah_nama || '',
                feature_type: 'LAPORAN',
                topik: judul_laporan,
                ai_provider: aiResponse.provider || preferredSlug,
                duration_ms: Date.now() - startedAt,
            });
        } catch {}

        return successResponse(c, { ...parsed, _generation: { partial: missingSections.length > 0, missingSections } });
    } catch (e: any) {
        console.error('Error generating AI content:', e);
        return c.json({
            success: false,
            error: {
                code: ErrorCodes.AI_ERROR,
                message: e?.message || 'Gagal menghubungkan ke AI. Silakan coba lagi.',
            },
        }, 500);
    }
});

// GET /api/laporan - List all laporan (with auth)
laporan.get('/', async (c) => {
    const user: any = await resolveLaporanUser(c);
    if (!user) return Errors.unauthorized(c);

    try {
        let query = 'SELECT l.*, u.nama as pembuat FROM laporan_kegiatan l LEFT JOIN users u ON l.user_id = u.id';
        const params: any[] = [];

        if (!canManageLaporan(user)) {
            query += ' WHERE l.user_id = ?';
            params.push(user.id);
        }

        query += ' ORDER BY l.created_at DESC';

        const { results } = await c.env.DB.prepare(query).bind(...params).all();

        const processedResults = (results || []).map(row => ({
            ...row,
            lampiran_foto: safeParseLampiranFoto((row as any).lampiran_foto),
        }));

        return successResponse(c, processedResults);
    } catch (e) {
        console.error('Error listing laporan:', e);
        return Errors.internal(c);
    }
});

// GET /api/laporan/:id - Get single laporan details
laporan.get('/:id', async (c) => {
    const id = c.req.param('id');
    const { user, allowed, notFound } = await checkLaporanAccess(c, id);

    if (!user) return Errors.unauthorized(c);
    if (notFound) return Errors.notFound(c, 'Laporan');
    if (!allowed) return Errors.forbidden(c);

    try {
        const result = await c.env.DB.prepare(
            'SELECT * FROM laporan_kegiatan WHERE id = ?'
        ).bind(id).first();

        const data = {
            ...result,
            lampiran_foto: safeParseLampiranFoto((result as any)?.lampiran_foto),
        };

        return successResponse(c, data);
    } catch (e) {
        console.error('Error getting laporan detail:', e);
        return Errors.internal(c);
    }
});

// POST /api/laporan - Create new laporan (pengurus/dokumen only)
laporan.post('/', async (c) => {
    const user: any = await resolveLaporanUser(c);
    if (!user) return Errors.unauthorized(c);
    if (!canManageLaporan(user)) {
        return Errors.forbidden(c, 'Pembuatan Laporan Kegiatan (LPJ) hanya tersedia untuk Pengurus, Operator, Ketua KKG, atau Admin.');
    }

    try {
        const rawBody = await c.req.json();
        const parsed = SaveLaporanSchema.safeParse(rawBody);
        if (!parsed.success) {
            return Errors.validation(c, parsed.error.issues[0]?.message || 'Data laporan tidak valid');
        }
        const body = parsed.data;
        const status = body.status ?? 'draft';
        if (!isLaporanStatus(status)) return Errors.validation(c, 'Status laporan tidak valid');

        let result: any;
        try {
            result = await c.env.DB.prepare(`
                INSERT INTO laporan_kegiatan (
                    user_id, program_kerja_id, judul_laporan, periode,
                    waktu, tempat, narasumber, tema,
                    pendahuluan_latar_belakang, pendahuluan_tujuan, pendahuluan_manfaat,
                    pelaksanaan_waktu_tempat, pelaksanaan_materi, pelaksanaan_peserta,
                    hasil_uraian, hasil_tindak_lanjut, hasil_dampak,
                    penutup_simpulan, penutup_saran,
                    lampiran_foto, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
                user.id, body.program_kerja_id || null, body.judul_laporan, body.periode || '',
                body.waktu || null, body.tempat || null, body.narasumber || null, body.tema || null,
                body.pendahuluan_latar_belakang ?? null, body.pendahuluan_tujuan ?? null, body.pendahuluan_manfaat ?? null,
                body.pelaksanaan_waktu_tempat ?? null, body.pelaksanaan_materi ?? null, body.pelaksanaan_peserta ?? null,
                body.hasil_uraian ?? null, body.hasil_tindak_lanjut ?? null, body.hasil_dampak ?? null,
                body.penutup_simpulan ?? null, body.penutup_saran ?? null,
                JSON.stringify(body.lampiran_foto || []), status
            ).run();
        } catch (colErr: any) {
            if (!String(colErr?.message || '').toLowerCase().includes('no such column')) throw colErr;
            result = await c.env.DB.prepare(`
                INSERT INTO laporan_kegiatan (
                    user_id, program_kerja_id, judul_laporan, periode,
                    pendahuluan_latar_belakang, pendahuluan_tujuan, pendahuluan_manfaat,
                    pelaksanaan_waktu_tempat, pelaksanaan_materi, pelaksanaan_peserta,
                    hasil_uraian, hasil_tindak_lanjut, hasil_dampak,
                    penutup_simpulan, penutup_saran,
                    lampiran_foto, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).bind(
                user.id, body.program_kerja_id || null, body.judul_laporan, body.periode || '',
                body.pendahuluan_latar_belakang ?? null, body.pendahuluan_tujuan ?? null, body.pendahuluan_manfaat ?? null,
                body.pelaksanaan_waktu_tempat ?? null, body.pelaksanaan_materi ?? null, body.pelaksanaan_peserta ?? null,
                body.hasil_uraian ?? null, body.hasil_tindak_lanjut ?? null, body.hasil_dampak ?? null,
                body.penutup_simpulan ?? null, body.penutup_saran ?? null,
                JSON.stringify(body.lampiran_foto || []), status
            ).run();
        }

        return successResponse(c, { id: result.meta.last_row_id }, 'Laporan berhasil dibuat', 201);
    } catch (e: any) {
        console.error('Error creating laporan:', e);
        return Errors.internal(c, 'Gagal menyimpan laporan baru');
    }
});

// PUT /api/laporan/:id - Update laporan
laporan.put('/:id', async (c) => {
    const id = c.req.param('id');
    const { user, allowed, notFound, status: previousStatus } = await checkLaporanAccess(c, id);

    if (!user) return Errors.unauthorized(c);
    if (notFound) return Errors.notFound(c, 'Laporan');
    if (!allowed) return Errors.forbidden(c);

    try {
        const rawBody = await c.req.json();
        const parsed = SaveLaporanSchema.safeParse(rawBody);
        if (!parsed.success) {
            return Errors.validation(c, parsed.error.issues[0]?.message || 'Data laporan tidak valid');
        }
        const body = parsed.data;
        if (body.status !== undefined && !isLaporanStatus(body.status)) {
            return Errors.validation(c, 'Status laporan tidak valid');
        }
        if (!isLaporanStatus(previousStatus)) return Errors.validation(c, 'Status laporan tidak valid');
        const nextStatus = body.status ?? previousStatus;

        let result: any;
        try {
            result = await c.env.DB.prepare(`
                UPDATE laporan_kegiatan SET
                    judul_laporan = ?, periode = ?,
                    waktu = ?, tempat = ?, narasumber = ?, tema = ?,
                    pendahuluan_latar_belakang = ?, pendahuluan_tujuan = ?, pendahuluan_manfaat = ?,
                    pelaksanaan_waktu_tempat = ?, pelaksanaan_materi = ?, pelaksanaan_peserta = ?,
                    hasil_uraian = ?, hasil_tindak_lanjut = ?, hasil_dampak = ?,
                    penutup_simpulan = ?, penutup_saran = ?,
                    lampiran_foto = ?, status = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND status = ?
            `).bind(
                body.judul_laporan, body.periode || '',
                body.waktu || null, body.tempat || null, body.narasumber || null, body.tema || null,
                body.pendahuluan_latar_belakang ?? null, body.pendahuluan_tujuan ?? null, body.pendahuluan_manfaat ?? null,
                body.pelaksanaan_waktu_tempat ?? null, body.pelaksanaan_materi ?? null, body.pelaksanaan_peserta ?? null,
                body.hasil_uraian ?? null, body.hasil_tindak_lanjut ?? null, body.hasil_dampak ?? null,
                body.penutup_simpulan ?? null, body.penutup_saran ?? null,
                JSON.stringify(body.lampiran_foto || []), nextStatus,
                id, previousStatus
            ).run();
        } catch (colErr: any) {
            if (!String(colErr?.message || '').toLowerCase().includes('no such column')) throw colErr;
            result = await c.env.DB.prepare(`
                UPDATE laporan_kegiatan SET
                    judul_laporan = ?, periode = ?,
                    pendahuluan_latar_belakang = ?, pendahuluan_tujuan = ?, pendahuluan_manfaat = ?,
                    pelaksanaan_waktu_tempat = ?, pelaksanaan_materi = ?, pelaksanaan_peserta = ?,
                    hasil_uraian = ?, hasil_tindak_lanjut = ?, hasil_dampak = ?,
                    penutup_simpulan = ?, penutup_saran = ?,
                    lampiran_foto = ?, status = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ? AND status = ?
            `).bind(
                body.judul_laporan, body.periode || '',
                body.pendahuluan_latar_belakang ?? null, body.pendahuluan_tujuan ?? null, body.pendahuluan_manfaat ?? null,
                body.pelaksanaan_waktu_tempat ?? null, body.pelaksanaan_materi ?? null, body.pelaksanaan_peserta ?? null,
                body.hasil_uraian ?? null, body.hasil_tindak_lanjut ?? null, body.hasil_dampak ?? null,
                body.penutup_simpulan ?? null, body.penutup_saran ?? null,
                JSON.stringify(body.lampiran_foto || []), nextStatus,
                id, previousStatus
            ).run();
        }

        if (result.meta.changes === 0) {
            return c.json({
                success: false,
                error: { code: 'CONFLICT', message: 'Laporan telah berubah. Muat ulang sebelum menyimpan.' },
            }, 409);
        }

        return successResponse(c, null, 'Laporan berhasil diperbarui');
    } catch (e: any) {
        console.error('Error updating laporan:', e);
        return Errors.internal(c, 'Gagal memperbarui laporan');
    }
});

// DELETE /api/laporan/:id - Delete laporan
laporan.delete('/:id', async (c) => {
    const id = c.req.param('id');
    const { user, allowed, notFound } = await checkLaporanAccess(c, id);

    if (!user) return Errors.unauthorized(c);
    if (notFound) return Errors.notFound(c, 'Laporan');
    if (!allowed) return Errors.forbidden(c);

    try {
        await c.env.DB.prepare('DELETE FROM laporan_kegiatan WHERE id = ?').bind(id).run();
        return successResponse(c, null, 'Laporan berhasil dihapus');
    } catch (e) {
        console.error('Error deleting laporan:', e);
        return Errors.internal(c);
    }
});

// GET /api/laporan/:id/docx - Generate DOCX
laporan.get('/:id/docx', async (c) => {
    const id = c.req.param('id');
    const { user, allowed, notFound } = await checkLaporanAccess(c, id);

    if (!user) return Errors.unauthorized(c);
    if (notFound) return Errors.notFound(c, 'Laporan');
    if (!allowed) return Errors.forbidden(c);

    try {
        const result: any = await c.env.DB.prepare(
            'SELECT * FROM laporan_kegiatan WHERE id = ?'
        ).bind(id).first();

        const settings = await getDocumentOrganizationSettings(c.env.DB, (c.env as any).STORAGE);

        const data = {
            ...result,
            lampiran_foto: safeParseLampiranFoto(result?.lampiran_foto),
        } as unknown as LaporanData;

        const buffer = await generateLaporanBuffer(data, settings, (c.env as any).STORAGE);
        const safeName = String(data.judul_laporan || 'Kegiatan').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);

        return new Response(copyBytesToArrayBuffer(buffer), {
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'Content-Disposition': `attachment; filename="Laporan_KKG_${safeName}.docx"`,
                'Cache-Control': 'no-cache',
            },
        });
    } catch (e: any) {
        console.error('Download laporan DOCX error:', e, e?.stack);
        return c.json({
            success: false,
            error: {
                code: 'DOCX_GENERATION_ERROR',
                message: 'Gagal membuat dokumen DOCX laporan.',
            },
        }, 500);
    }
});

export default laporan;
