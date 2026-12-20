import { Hono } from 'hono';
import { getOrganizationSettings, getDocumentOrganizationSettings } from '../lib/organization';
import { getCurrentUser, getCookie, isAdminRole } from '../lib/auth';
import { AIService } from '../services/ai';
import { buildSuratPrompt, buildSppdLhpPrompt } from '../lib/prompts';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';
import { successResponse, Errors, ErrorCodes } from '../lib/response';
import { validate, validateId, generateSuratSchema, generateSppdSchema } from '../lib/validation';
import { logger } from '../lib/logger';
import { hitungHPlus1, generateSppdBuffer } from '../lib/docx/sppd';
import type { SuratUndangan } from '../types';
import { reserveSuratNumbers, SuratNumberConflict } from '../lib/surat-numbering';
import { requireSession } from '../lib/session-middleware';
import { requireAIAdmission } from '../lib/ai-admission';
import { copyBytesToArrayBuffer } from '../lib/binary';
import { getEffectiveRole, hasPermission, PERMISSIONS } from '../lib/permissions';

let isSuratSchemaEnsured = false;

async function resolveSuratUser(c: any): Promise<any> {
  const existing = c.get?.('user');
  if (existing) return existing;
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined;
  const sessionId = getCookie(c.req.header('Cookie'), 'session') || bearerToken;
  return await getCurrentUser(c.env.DB, sessionId);
}

function canManageAllSurat(user: any): boolean {
  if (!user) return false;
  const eff = getEffectiveRole(user);
  return isAdminRole(user) || eff === 'ketua_kkg' || hasPermission(eff, PERMISSIONS.SURAT_MANAGE);
}

function canManageSurat(user: any): boolean {
  if (!user) return false;
  const eff = getEffectiveRole(user);
  return ['super_admin', 'admin', 'operator', 'ketua_kkg'].includes(eff) || canManageAllSurat(user);
}

async function requireCanManageSurat(c: any, next: any) {
  const user: any = await resolveSuratUser(c);
  if (!user) {
    return Errors.unauthorized(c);
  }
  if (!canManageSurat(user)) {
    return Errors.forbidden(c, 'Hanya pengurus atau admin KKG yang dapat membuat surat resmi');
  }
  await next();
}

function canAccessSuratRecord(user: any, ownerId: number | string): boolean {
  if (!user) return false;
  if (String(user.id) === String(ownerId)) return true;
  return canManageAllSurat(user);
}

export async function ensureSuratUndanganSchema(db: D1Database): Promise<void> {
  if (isSuratSchemaEnsured) return;
  try {
    try {
      await db.prepare('SELECT tipe_surat FROM surat_undangan LIMIT 1').first();
    } catch {
      try {
        await db.prepare("ALTER TABLE surat_undangan ADD COLUMN tipe_surat TEXT DEFAULT 'undangan'").run();
      } catch (_) {}
    }

    try {
      await db.prepare('SELECT metadata FROM surat_undangan LIMIT 1').first();
    } catch {
      try {
        await db.prepare("ALTER TABLE surat_undangan ADD COLUMN metadata TEXT").run();
      } catch (_) {}
    }

    try {
      await db.prepare('SELECT lampiran FROM surat_undangan LIMIT 1').first();
    } catch {
      try {
        await db.prepare('ALTER TABLE surat_undangan ADD COLUMN lampiran TEXT').run();
      } catch (_) {}
    }

    try {
      await db.prepare("CREATE INDEX IF NOT EXISTS idx_surat_tipe ON surat_undangan(tipe_surat)").run();
    } catch (_) {}

    isSuratSchemaEnsured = true;
  } catch (err) {
    logger.warn('Failed to ensure surat_undangan schema', { error: (err as any)?.message });
  }
}

type Bindings = { DB: D1Database; MISTRAL_API_KEY?: string; Z_AI_API_KEY?: string; GEMINI_API_KEY?: string; BEDROCK_API_KEY?: string; BEDROCK_REGION?: string; AI_BACKEND_KEY?: string };

const surat = new Hono<{ Bindings: Bindings }>();

// ============================================
// Get Surat Settings (Kop & Signer)
// ============================================
surat.get('/settings', async (c) => {
  try {
    const savedSettings: any = await getOrganizationSettings(c.env.DB);

    // Defaults
    const defaults = {
      nama_ketua: 'Ketua KKG',
      nip_ketua: '-',
      alamat_sekretariat: '',
      kabupaten: '',
      kecamatan: '',
      gugus: ''
    };

    return successResponse(c, { ...defaults, ...savedSettings });
  } catch (e: any) {
    logger.error('Get surat settings error', e);
    return Errors.internal(c);
  }
});

// ============================================
// Generate Surat Undangan (AI)
// ============================================
surat.post('/generate', requireSession, requireCanManageSurat, requireAIAdmission, rateLimitMiddleware(RATE_LIMITS.ai), async (c) => {
  const user: any = await resolveSuratUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  const startTime = Date.now();
  let reservation: Awaited<ReturnType<typeof reserveSuratNumbers>> | undefined;
  let saved = false;

  try {
    const body = await c.req.json();

    // Validate with Zod
    const validation = validate(generateSuratSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Data tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const {
      jenis_kegiatan,
      tanggal_kegiatan,
      waktu_kegiatan,
      tempat_kegiatan,
      agenda,
      peserta,
      penanggung_jawab,
      lampiran,
      model = 'vertex',
      aiProvider
    } = validation.data;

    const selectedModel = aiProvider || model || 'vertex';

    // Generate nomor surat
    const currentYear = new Date().getFullYear();
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
    const settingsMap: any = await getOrganizationSettings(c.env.DB);

    const isTugas = /tugas|spt|penugasan/i.test(jenis_kegiatan) || /tugas|spt|penugasan/i.test(agenda);
    const kodeSurat = isTugas ? 'ST' : 'UND';
    const gugusCode = settingsMap.gugus ? `KKG-G${settingsMap.gugus}` : 'KKG';
    reservation = await reserveSuratNumbers(c.env.DB, {
      year: currentYear, userId: user.id,
      makeNumbers: sequence => ({ surat: `${sequence}/${gugusCode}/${kodeSurat}/${currentMonth}/${currentYear}` }),
    });
    const nomorSurat = reservation.numbers.surat;

    // Build prompt
    const prompt = buildSuratPrompt({
      jenis_kegiatan,
      tanggal_kegiatan,
      waktu_kegiatan,
      tempat_kegiatan,
      agenda,
      peserta: typeof peserta === 'string' ? peserta : (Array.isArray(peserta) ? peserta.join(', ') : 'Seluruh anggota KKG'),
      penanggung_jawab: penanggung_jawab || user.nama,
      nomor_surat: nomorSurat,
      settings: settingsMap,
    });

    // Call AI using AIService
    let isiSurat: string;
    try {
      const ai = new AIService(c.env);
      await ai.loadProviders(c.env.DB);

      // Support backward-compatible model aliases
      const slugMap: Record<string, string> = {
        vertex: 'vertex-proxy',
        gemini: 'gemini-flash',
        bedrock: 'bedrock-claude',
        mistral: 'mistral-large',
        z_ai: 'glm4-flash'
      };
      const preferredSlug = slugMap[selectedModel] || selectedModel;
      const aiResponse = await ai.generateText(prompt, preferredSlug);
      isiSurat = aiResponse.content;

      if (!isiSurat || isiSurat.length < 10) {
        throw new Error('AI returned an empty or invalid response');
      }
      logger.info('AI Response length', { length: isiSurat.length, userId: user.id, provider: aiResponse.provider });
      logger.ai('generate_surat', true, Date.now() - startTime, { userId: user.id });
    } catch (aiError: any) {
      logger.ai('generate_surat', false, Date.now() - startTime, {
        userId: user.id,
        error: aiError.message
      });
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.AI_ERROR,
          message: aiError.message || 'Gagal menghasilkan surat. Silakan coba lagi.',
        }
      }, 500);
    }

    // Save to database (with graceful fallback if lampiran column absent on unmigrated mock DB)
    await ensureSuratUndanganSchema(c.env.DB);
    const cleanLampiran = (lampiran && String(lampiran).trim()) ? String(lampiran).trim() : '-';
    let result: any;
    try {
      const insert = c.env.DB.prepare(`
        INSERT INTO surat_undangan 
        (user_id, nomor_surat, lampiran, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, 
         tempat_kegiatan, agenda, peserta, penanggung_jawab, isi_surat, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'final')
      `).bind(
        user.id,
        nomorSurat,
        cleanLampiran,
        jenis_kegiatan,
        tanggal_kegiatan,
        waktu_kegiatan,
        tempat_kegiatan,
        agenda,
        JSON.stringify(peserta || []),
        penanggung_jawab || user.nama,
        isiSurat
      );
      [result] = await c.env.DB.batch([insert, reservation.issueStatement(nomorSurat)]);
    } catch (insertErr: any) {
      if (!String(insertErr?.message || '').toLowerCase().includes('no such column')) throw insertErr;
      const insertLegacy = c.env.DB.prepare(`
        INSERT INTO surat_undangan 
        (user_id, nomor_surat, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, 
         tempat_kegiatan, agenda, peserta, penanggung_jawab, isi_surat, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'final')
      `).bind(
        user.id,
        nomorSurat,
        jenis_kegiatan,
        tanggal_kegiatan,
        waktu_kegiatan,
        tempat_kegiatan,
        agenda,
        JSON.stringify(peserta || []),
        penanggung_jawab || user.nama,
        isiSurat
      );
      [result] = await c.env.DB.batch([insertLegacy, reservation.issueStatement(nomorSurat)]);
    }
    saved = true;

    logger.info('Surat created', {
      userId: user.id,
      suratId: result.meta.last_row_id,
      nomorSurat
    });

    return successResponse(c, {
      id: result.meta.last_row_id,
      nomor_surat: nomorSurat,
      lampiran: cleanLampiran,
      isi_surat: isiSurat,
      jenis_kegiatan,
      tanggal_kegiatan,
      created_at: new Date().toISOString()
    }, isTugas ? 'Surat tugas berhasil dibuat' : 'Surat undangan berhasil dibuat', 201);

  } catch (e: any) {
    if (e instanceof SuratNumberConflict) return Errors.conflict(c, e.message);
    logger.error('Generate surat error', e, { userId: user.id });
    return Errors.internal(c);
  } finally {
    if (reservation && !saved) await reservation.release().catch(error => logger.warn('Release surat number failed', { error: error.message }));
  }
});

// ============================================
// Generate Surat Tugas & SPPD (AI + Auto-Fill)
// ============================================
surat.post('/generate-sppd', requireSession, requireCanManageSurat, requireAIAdmission, rateLimitMiddleware(RATE_LIMITS.ai), async (c) => {
  const user: any = await resolveSuratUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  let reservation: Awaited<ReturnType<typeof reserveSuratNumbers>> | undefined;
  let saved = false;
  try {
    const body = await c.req.json();

    // Validate with Zod
    const validation = validate(generateSppdSchema, body);
    if (!validation.success) {
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Data SPPD tidak valid',
          details: validation.errors
        }
      }, 400);
    }

    const data = validation.data;
    const currentYear = new Date().getFullYear();
    const currentMonthNum = new Date().getMonth() + 1;
    const romawiBulan = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][currentMonthNum - 1] || 'IX';

    const cleanKodeSekolah = (data.sekolah_asal_nama || 'SDN')
      .replace(/SD NEGERI/i, 'SDN')
      .replace(/[^a-zA-Z0-9]/g, '');

    reservation = await reserveSuratNumbers(c.env.DB, {
      year: currentYear, userId: user.id,
      automatic: !data.nomor_surat_tugas || !data.nomor_sppd,
      manualNumbers: [data.nomor_surat_tugas || '', data.nomor_sppd || ''],
      makeNumbers: sequence => ({
        spt: data.nomor_surat_tugas || `421.2 / ${sequence} / ${cleanKodeSekolah} / ${romawiBulan} / ${currentYear}`,
        sppd: data.nomor_sppd || `090 / ${sequence} / ${cleanKodeSekolah} / ${romawiBulan} / ${currentYear}`,
      }),
    });
    const nomorSPT = reservation.numbers.spt;
    const nomorSPPD = reservation.numbers.sppd;

    // Auto-calculate H+1 date for LHP if not provided
    const tanggalLHP = data.tanggal_lhp || hitungHPlus1(data.tanggal_kegiatan);

    // Prepare guru string for prompt and storage
    const daftarGuruStr = data.daftar_guru.map((g: any) => `${g.nama} (${g.jabatan || 'Guru'}, NIP: ${g.nip || '-'})`).join(', ');

    // Call AI to generate LHP if not provided
    let isiLhp = data.isi_lhp || '';
    if (!isiLhp.trim()) {
      try {
        const prompt = buildSppdLhpPrompt({
          agenda: data.agenda,
          tanggal_kegiatan: data.tanggal_kegiatan,
          tempat_kegiatan: data.tempat_kegiatan,
          daftar_guru_str: daftarGuruStr,
          sekolah_asal_nama: data.sekolah_asal_nama
        });

        const selectedModel = data.aiProvider || data.model || 'vertex';
        const aiService = new AIService(c.env);
        await aiService.loadProviders(c.env.DB);

        const slugMap: Record<string, string> = {
          vertex: 'vertex-proxy',
          gemini: 'gemini-flash',
          bedrock: 'bedrock-claude',
          mistral: 'mistral-large',
          z_ai: 'glm4-flash'
        };
        const preferredSlug = slugMap[selectedModel] || selectedModel;
        const aiResponse = await aiService.generateText(prompt, preferredSlug);
        if (aiResponse && aiResponse.content) {
          isiLhp = aiResponse.content.trim();
        }
      } catch (aiError: any) {
        logger.warn('AI LHP generation failed, using fallback points', { error: aiError.message });
      }
    }

    if (!isiLhp || isiLhp.trim().length < 10) {
      const profile = await getOrganizationSettings(c.env.DB);
      isiLhp = `1. Telah mengikuti seluruh rangkaian kegiatan ${profile.nama_kkg} dengan materi "${data.agenda}" secara aktif dan tuntas.\n2. Memahami dan menguasai langkah-langkah implementasi materi pembelajaran serta berpartisipasi dalam penyusunan instrumen perangkat pembelajaran bersama guru-guru gugus.\n3. Berdiskusi dan memecahkan kendala teknis kurikulum di satuan pendidikan masing-masing bersama narasumber dan pengurus KKG.\n4. Menyusun rencana tindak lanjut untuk mengimbaskan hasil kegiatan kepada rekan pendidik dan menerapkannya pada proses belajar mengajar di ${data.sekolah_asal_nama}.`;
    }

    // Resolve kop_surat_url from input or database for sekolah_asal
    let kopSuratUrl = (data as any).kop_surat_url;
    if (!kopSuratUrl && data.sekolah_asal_nama) {
      try {
        const sekolahRow: any = await c.env.DB.prepare(
          'SELECT kop_surat_url FROM sekolah WHERE nama = ? LIMIT 1'
        ).bind(data.sekolah_asal_nama).first();
        if (sekolahRow?.kop_surat_url) {
          kopSuratUrl = sekolahRow.kop_surat_url;
        } else if (user.kop_surat_url) {
          kopSuratUrl = user.kop_surat_url;
        }
      } catch {
        if (user.kop_surat_url) kopSuratUrl = user.kop_surat_url;
      }
    }

    // Complete metadata payload
    const metadataPayload = {
      ...data,
      kop_surat_url: kopSuratUrl || null,
      nomor_surat_tugas: nomorSPT,
      nomor_sppd: nomorSPPD,
      tanggal_lhp: tanggalLHP,
      isi_lhp: isiLhp
    };

    // Ensure database schema columns exist
    await ensureSuratUndanganSchema(c.env.DB);

    let suratId: number;
    const saveSppd = async (insert: D1PreparedStatement) => {
      const [result] = await c.env.DB.batch([insert, reservation!.issueStatement(nomorSPT)]);
      saved = true;
      return result;
    };
    try {
      const insert = c.env.DB.prepare(`
        INSERT INTO surat_undangan 
        (user_id, nomor_surat, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, 
         tempat_kegiatan, agenda, peserta, penanggung_jawab, isi_surat, status, tipe_surat, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'final', 'sppd', ?)
      `).bind(
        user.id,
        nomorSPT,
        `Surat Tugas & SPPD - ${data.sekolah_asal_nama}`,
        data.tanggal_kegiatan,
        data.waktu_kegiatan || '08.00 s.d Selesai',
        data.tempat_kegiatan,
        data.agenda,
        JSON.stringify(data.daftar_guru),
        data.kepala_sekolah_asal,
        isiLhp,
        JSON.stringify(metadataPayload)
      );
      const result = await saveSppd(insert);
      suratId = result.meta.last_row_id;
    } catch (insertErr: any) {
      logger.warn('Primary SPPD insert failed, trying force alter and retry', { error: insertErr.message });
      try {
        await c.env.DB.prepare("ALTER TABLE surat_undangan ADD COLUMN tipe_surat TEXT DEFAULT 'undangan'").run();
      } catch (_) {}
      try {
        await c.env.DB.prepare("ALTER TABLE surat_undangan ADD COLUMN metadata TEXT").run();
      } catch (_) {}

      try {
        const insert = c.env.DB.prepare(`
          INSERT INTO surat_undangan 
          (user_id, nomor_surat, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, 
           tempat_kegiatan, agenda, peserta, penanggung_jawab, isi_surat, status, tipe_surat, metadata)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'final', 'sppd', ?)
        `).bind(
          user.id,
          nomorSPT,
          `Surat Tugas & SPPD - ${data.sekolah_asal_nama}`,
          data.tanggal_kegiatan,
          data.waktu_kegiatan || '08.00 s.d Selesai',
          data.tempat_kegiatan,
          data.agenda,
          JSON.stringify(data.daftar_guru),
          data.kepala_sekolah_asal,
          isiLhp,
          JSON.stringify(metadataPayload)
        );
        const retryResult = await saveSppd(insert);
        suratId = retryResult.meta.last_row_id;
      } catch (retryErr: any) {
        logger.error('Retry SPPD insert failed, falling back to legacy schema', retryErr);
        const legacyPayload = `<!--SPPD_METADATA_JSON:${JSON.stringify(metadataPayload)}-->\n${isiLhp}`;
        const insert = c.env.DB.prepare(`
          INSERT INTO surat_undangan 
          (user_id, nomor_surat, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, 
           tempat_kegiatan, agenda, peserta, penanggung_jawab, isi_surat, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'final')
        `).bind(
          user.id,
          nomorSPT,
          `Surat Tugas & SPPD - ${data.sekolah_asal_nama}`,
          data.tanggal_kegiatan,
          data.waktu_kegiatan || '08.00 s.d Selesai',
          data.tempat_kegiatan,
          data.agenda,
          JSON.stringify(data.daftar_guru),
          data.kepala_sekolah_asal,
          legacyPayload
        );
        const fallbackResult = await saveSppd(insert);
        suratId = fallbackResult.meta.last_row_id;
      }
    }

    logger.info('Surat Tugas & SPPD created', {
      userId: user.id,
      suratId,
      nomorSurat: nomorSPT
    });

    return successResponse(c, {
      id: suratId,
      nomor_surat: nomorSPT,
      nomor_sppd: nomorSPPD,
      tipe_surat: 'sppd',
      jenis_kegiatan: `Surat Tugas & SPPD - ${data.sekolah_asal_nama}`,
      tanggal_kegiatan: data.tanggal_kegiatan,
      tanggal_lhp: tanggalLHP,
      isi_lhp: isiLhp,
      metadata: metadataPayload,
      created_at: new Date().toISOString()
    }, 'Paket Surat Tugas & SPPD berhasil dibuat', 201);

  } catch (e: any) {
    if (e instanceof SuratNumberConflict) return Errors.conflict(c, e.message);
    if (e instanceof RangeError) return Errors.validation(c, e.message);
    logger.error('Generate SPPD error', e, { userId: user.id });
    return Errors.internal(c, e?.message || 'Terjadi kesalahan internal saat memproses dokumen SPPD');
  } finally {
    if (reservation && !saved) await reservation.release().catch(error => logger.warn('Release SPPD number failed', { error: error.message }));
  }
});

// ============================================
// Get Surat History
// ============================================
surat.get('/history', async (c) => {
  const user: any = await resolveSuratUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const page = Math.max(1, parseInt(c.req.query('page') || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(c.req.query('limit') || '20', 10) || 20));
    const offset = (page - 1) * limit;
    const showAll = canManageAllSurat(user);

    await ensureSuratUndanganSchema(c.env.DB);

    let results: any;
    try {
      results = showAll
        ? await c.env.DB.prepare(`
            SELECT id, user_id, nomor_surat, lampiran, jenis_kegiatan, tanggal_kegiatan, 
                   tempat_kegiatan, status, created_at, tipe_surat, metadata 
            FROM surat_undangan 
            ORDER BY created_at DESC, id DESC
            LIMIT ? OFFSET ?
          `).bind(limit, offset).all()
        : await c.env.DB.prepare(`
            SELECT id, user_id, nomor_surat, lampiran, jenis_kegiatan, tanggal_kegiatan, 
                   tempat_kegiatan, status, created_at, tipe_surat, metadata 
            FROM surat_undangan 
            WHERE user_id = ? 
            ORDER BY created_at DESC, id DESC
            LIMIT ? OFFSET ?
          `).bind(user.id, limit, offset).all();
    } catch {
      results = showAll
        ? await c.env.DB.prepare(`
            SELECT id, user_id, nomor_surat, '-' as lampiran, jenis_kegiatan, tanggal_kegiatan, 
                   tempat_kegiatan, status, created_at, 'undangan' as tipe_surat, NULL as metadata 
            FROM surat_undangan 
            ORDER BY created_at DESC, id DESC
            LIMIT ? OFFSET ?
          `).bind(limit, offset).all()
        : await c.env.DB.prepare(`
            SELECT id, user_id, nomor_surat, '-' as lampiran, jenis_kegiatan, tanggal_kegiatan, 
                   tempat_kegiatan, status, created_at, 'undangan' as tipe_surat, NULL as metadata 
            FROM surat_undangan 
            WHERE user_id = ? 
            ORDER BY created_at DESC, id DESC
            LIMIT ? OFFSET ?
          `).bind(user.id, limit, offset).all();
    }

    const countResult: any = showAll
      ? await c.env.DB.prepare('SELECT COUNT(*) as total FROM surat_undangan').first()
      : await c.env.DB.prepare('SELECT COUNT(*) as total FROM surat_undangan WHERE user_id = ?')
          .bind(user.id).first();

    return successResponse(c, {
      items: results?.results || [],
      pagination: {
        page,
        limit,
        total: countResult?.total || 0,
        totalPages: Math.ceil((countResult?.total || 0) / limit)
      }
    });
  } catch (e: any) {
    logger.error('Get surat history error', e, { userId: user.id });
    return Errors.internal(c, e?.message || 'Terjadi kesalahan internal saat mengambil riwayat surat');
  }
});

// ============================================
// Get Surat Detail
// ============================================
surat.get('/:id', async (c) => {
  const user: any = await resolveSuratUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const idValidation = validateId(c.req.param('id'));
    if (!idValidation.valid) {
      return Errors.validation(c, idValidation.message);
    }

    const result: any = await c.env.DB.prepare(
      'SELECT * FROM surat_undangan WHERE id = ?'
    ).bind(idValidation.id).first();

    if (!result) {
      return Errors.notFound(c, 'Surat');
    }

    if (!canAccessSuratRecord(user, result.user_id)) {
      return Errors.forbidden(c);
    }

    // Parse peserta JSON
    if (result.peserta) {
      try {
        result.peserta = JSON.parse(result.peserta);
      } catch { }
    }

    // Parse metadata JSON
    if (result.metadata) {
      try {
        result.metadata = JSON.parse(result.metadata);
      } catch { }
    } else if (result.isi_surat && typeof result.isi_surat === 'string' && result.isi_surat.includes('<!--SPPD_METADATA_JSON:')) {
      const match = result.isi_surat.match(/<!--SPPD_METADATA_JSON:([\s\S]*?)-->/);
      if (match) {
        try {
          result.metadata = JSON.parse(match[1]);
          result.tipe_surat = 'sppd';
          result.isi_surat = result.isi_surat.replace(/<!--SPPD_METADATA_JSON:[\s\S]*?-->\n?/, '');
        } catch { }
      }
    }

    return successResponse(c, result);
  } catch (e: any) {
    logger.error('Get surat detail error', e, { userId: user.id });
    return Errors.internal(c, e?.message || 'Terjadi kesalahan internal');
  }
});

// ============================================
// Update Surat
// ============================================
surat.put('/:id', async (c) => {
  const user: any = await resolveSuratUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const idValidation = validateId(c.req.param('id'));
    if (!idValidation.valid) {
      return Errors.validation(c, idValidation.message);
    }

    // Check ownership or SURAT_MANAGE permission
    const existing: any = await c.env.DB.prepare(
      'SELECT id, user_id FROM surat_undangan WHERE id = ?'
    ).bind(idValidation.id).first();

    if (!existing) {
      return Errors.notFound(c, 'Surat');
    }

    if (!canAccessSuratRecord(user, existing.user_id)) {
      return Errors.forbidden(c);
    }

    const { isi_surat } = await c.req.json();

    if (!isi_surat || typeof isi_surat !== 'string') {
      return Errors.validation(c, 'Isi surat harus diisi');
    }

    await c.env.DB.prepare(`
      UPDATE surat_undangan 
      SET isi_surat = ?, updated_at = datetime('now')
      WHERE id = ?
    `).bind(isi_surat, idValidation.id).run();

    logger.info('Surat updated', { userId: user.id, suratId: idValidation.id });

    return successResponse(c, { id: idValidation.id }, 'Surat berhasil diperbarui');
  } catch (e: any) {
    logger.error('Update surat error', e, { userId: user.id });
    return Errors.internal(c);
  }
});

// ============================================
// Delete Surat
// ============================================
surat.delete('/:id', async (c) => {
  const user: any = await resolveSuratUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const idValidation = validateId(c.req.param('id'));
    if (!idValidation.valid) {
      return Errors.validation(c, idValidation.message);
    }

    const existing: any = await c.env.DB.prepare(
      'SELECT id, user_id FROM surat_undangan WHERE id = ?'
    ).bind(idValidation.id).first();

    if (!existing) {
      return Errors.notFound(c, 'Surat');
    }

    if (!canAccessSuratRecord(user, existing.user_id)) {
      return Errors.forbidden(c);
    }

    await c.env.DB.prepare(
      'DELETE FROM surat_undangan WHERE id = ?'
    ).bind(idValidation.id).run();

    logger.info('Surat deleted', { userId: user.id, suratId: idValidation.id });

    return successResponse(c, null, 'Surat berhasil dihapus');
  } catch (e: any) {
    logger.error('Delete surat error', e, { userId: user.id });
    return Errors.internal(c);
  }
});

// ============================================
// Download Surat as DOCX
// ============================================
surat.get('/:id/download', async (c) => {
  const user: any = await resolveSuratUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const idValidation = validateId(c.req.param('id'));
    if (!idValidation.valid) {
      return Errors.validation(c, idValidation.message);
    }

    // Get surat data
    const result: any = await c.env.DB.prepare(
      'SELECT * FROM surat_undangan WHERE id = ?'
    ).bind(idValidation.id).first();

    if (!result) {
      return Errors.notFound(c, 'Surat');
    }

    if (!canAccessSuratRecord(user, result.user_id)) {
      return Errors.forbidden(c);
    }

    // Get KKG settings
    const settings: any = await getDocumentOrganizationSettings(c.env.DB, (c.env as any).STORAGE);

    // Parse peserta JSON
    let peserta = [];
    if (result.peserta) {
      try {
        peserta = JSON.parse(result.peserta);
      } catch { }
    }

    // Check if tipe_surat === 'sppd' or fallback legacy marker
    let isSppd = result.tipe_surat === 'sppd';
    let meta: any = {};
    if (result.metadata) {
      try {
        meta = JSON.parse(result.metadata || '{}');
      } catch { }
    } else if (result.isi_surat && typeof result.isi_surat === 'string' && result.isi_surat.includes('<!--SPPD_METADATA_JSON:')) {
      const match = result.isi_surat.match(/<!--SPPD_METADATA_JSON:([\s\S]*?)-->/);
      if (match) {
        try {
          meta = JSON.parse(match[1]);
          isSppd = true;
          result.isi_surat = result.isi_surat.replace(/<!--SPPD_METADATA_JSON:[\s\S]*?-->\n?/, '');
        } catch { }
      }
    }

    if (isSppd) {
      const buffer = await generateSppdBuffer({
        sekolah_asal_id: meta.sekolah_asal_id,
        sekolah_asal_nama: meta.sekolah_asal_nama || 'SD Negeri',
        kepala_sekolah_asal: meta.kepala_sekolah_asal || result.penanggung_jawab || 'Kepala Sekolah',
        nip_kepala_sekolah_asal: meta.nip_kepala_sekolah_asal || '-',
        alamat_sekolah_asal: meta.alamat_sekolah_asal || '',
        kop_surat_url: meta.kop_surat_url || null,
        nomor_surat_tugas: meta.nomor_surat_tugas || result.nomor_surat,
        nomor_sppd: meta.nomor_sppd,
        sekolah_tujuan_nama: meta.sekolah_tujuan_nama || result.tempat_kegiatan,
        kepala_sekolah_tujuan: meta.kepala_sekolah_tujuan || '',
        nip_kepala_sekolah_tujuan: meta.nip_kepala_sekolah_tujuan || '',
        daftar_guru: meta.daftar_guru || peserta || [],
        tanggal_kegiatan: meta.tanggal_kegiatan || result.tanggal_kegiatan,
        waktu_kegiatan: meta.waktu_kegiatan || result.waktu_kegiatan,
        tempat_kegiatan: meta.tempat_kegiatan || result.tempat_kegiatan,
        agenda: meta.agenda || result.agenda,
        alat_angkut: meta.alat_angkut,
        tingkat_biaya: meta.tingkat_biaya,
        biaya_transport: meta.biaya_transport,
        mata_anggaran: meta.mata_anggaran,
        lama_hari: meta.lama_hari,
        tanggal_lhp: meta.tanggal_lhp,
        dasar_surat: meta.dasar_surat,
        isi_lhp: meta.isi_lhp || result.isi_surat,
      }, settings);

      const safeSekolah = (meta.sekolah_asal_nama || 'Sekolah').replace(/[^a-zA-Z0-9]/g, '_');
      const safeNomor = (result.nomor_surat || 'SPT').replace(/[^a-zA-Z0-9]/g, '-');
      const filename = `Paket_SPT_SPPD_${safeSekolah}_${safeNomor}.docx`;

      logger.info('SPPD downloaded', { userId: user.id, suratId: idValidation.id });

      return new Response(copyBytesToArrayBuffer(buffer), {
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-cache'
        }
      });
    }

    // Import and generate DOCX for Undangan
    const { generateSuratBuffer } = await import('../lib/docx-generator');

    const buffer = await generateSuratBuffer({
      nomor_surat: result.nomor_surat,
      lampiran: result.lampiran || '-',
      jenis_kegiatan: result.jenis_kegiatan,
      tanggal_kegiatan: result.tanggal_kegiatan,
      waktu_kegiatan: result.waktu_kegiatan,
      tempat_kegiatan: result.tempat_kegiatan,
      agenda: result.agenda,
      peserta: peserta,
      penanggung_jawab: result.penanggung_jawab,
      isi_surat: result.isi_surat,
      created_at: result.created_at
    }, settings);

    // Generate filename - Sanitize for safe download
    const safeJenisKegiatan = result.jenis_kegiatan.replace(/[^a-zA-Z0-9]/g, '_');
    const safeNomorSurat = result.nomor_surat.replace(/[^a-zA-Z0-9]/g, '-');
    const isSuratTugas = /\/ST\//i.test(String(result.nomor_surat || ''))
      || /tugas|spt|penugasan/i.test(String(result.jenis_kegiatan || ''))
      || /tugas|spt|penugasan/i.test(String(result.agenda || ''));
    const filename = `${isSuratTugas ? 'Surat_Tugas' : 'Surat_Undangan'}_${safeJenisKegiatan}_${safeNomorSurat}.docx`;

    logger.info('Surat downloaded', { userId: user.id, suratId: idValidation.id });

    // Return as downloadable file
    return new Response(copyBytesToArrayBuffer(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-cache'
      }
    });

  } catch (e: any) {
    logger.error('Download surat error', e, { userId: user.id, stack: e.stack });
    return c.json({
      success: false,
      error: {
        code: 'DOCX_GENERATION_ERROR',
        message: `Gagal membuat dokumen DOCX: ${e.message}`,
      }
    }, 500);
  }
});

export default surat;
