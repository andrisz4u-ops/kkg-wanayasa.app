import { Hono } from 'hono';
import { getOrganizationSettings, getDocumentOrganizationSettings } from '../lib/organization';
import { getCurrentUser, getCookie } from '../lib/auth';
import { AIService } from '../services/ai';
import { buildProkerPrompt } from '../lib/prompts';
import { rateLimitMiddleware, RATE_LIMITS } from '../lib/ratelimit';
import { successResponse, Errors, validateRequired, ErrorCodes } from '../lib/response';
import type { GenerateProkerRequest, KegiatanProker } from '../types';
import { requireSession } from '../lib/session-middleware';
import { requireAIAdmission } from '../lib/ai-admission';
import { copyBytesToArrayBuffer } from '../lib/binary';

type Bindings = {
  DB: D1Database;
  MISTRAL_API_KEY?: string;
  Z_AI_API_KEY?: string;
  GEMINI_API_KEY?: string;
  BEDROCK_API_KEY?: string;
  BEDROCK_REGION?: string;
  VERTEX_API_KEY?: string;
  AI_BACKEND_KEY?: string;
};

const proker = new Hono<{ Bindings: Bindings }>();
const PROKER_MANAGER_ROLES = ['super_admin', 'admin', 'operator'] as const;

async function resolveProkerUser(c: any): Promise<any> {
  const existing = c.get?.('user');
  if (existing) return existing;
  const authHeader = c.req.header('Authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined;
  const sessionId = getCookie(c.req.header('Cookie'), 'session') || bearerToken;
  return await getCurrentUser(c.env.DB, sessionId);
}

// Generate program kerja (AI endpoint - strict rate limit)
proker.post('/generate', requireSession, requireAIAdmission, rateLimitMiddleware(RATE_LIMITS.ai), async (c) => {
  const user: any = await resolveProkerUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const body = await c.req.json() as GenerateProkerRequest;

    // Validate required fields
    const validation = validateRequired(body, ['tahun_ajaran', 'visi', 'misi']);
    if (!validation.valid) {
      return Errors.validation(c, `Field berikut harus diisi: ${validation.missing.join(', ')}`);
    }

    const { tahun_ajaran, visi, misi, kegiatan, analisis_kebutuhan, model = 'vertex' } = body as any;

    // Validate kegiatan array
    if (!kegiatan || !Array.isArray(kegiatan) || kegiatan.length === 0) {
      return Errors.validation(c, 'Minimal satu kegiatan harus diisi');
    }

    // Get settings including organization details
    const settings: any = await getOrganizationSettings(c.env.DB);

    // Get list of schools from database to prevent AI hallucination
    const sekolahResult = await c.env.DB.prepare(
      "SELECT nama FROM sekolah ORDER BY is_sekretariat DESC, nama ASC"
    ).all();
    const sekolahList = sekolahResult.results?.map((s: any) => s.nama) || [];

    // Format kegiatan for prompt
    const kegiatanFormatted = kegiatan.map((k: KegiatanProker, i: number) =>
      `${i + 1}. ${k.nama_kegiatan || '-'} | Waktu: ${k.waktu_pelaksanaan || '-'} | PJ: ${k.penanggung_jawab || '-'} | Anggaran: ${k.anggaran || '-'} | Indikator: ${k.indikator || '-'} | Sumber Dana: ${k.sumber_dana || '-'}`
    ).join('\n');

    // Build prompt and call AI
    const prompt = buildProkerPrompt({
      tahun_ajaran,
      visi,
      misi,
      kegiatan: kegiatanFormatted,
      analisis_kebutuhan,
      sekolah_list: sekolahList,
      settings: settings // Pass comprehensive settings
    });

    let isiDokumen: string;
    try {
      const ai = new AIService(c.env);
      await ai.loadProviders(c.env.DB);
      ai.setAbortSignal(c.req.raw.signal);

      const slugMap: Record<string, string> = {
        vertex: 'vertex-proxy',
        gemini: 'gemini-flash',
        bedrock: 'bedrock-claude',
        mistral: 'mistral-large',
        z_ai: 'glm4-flash'
      };
      const preferredSlug = slugMap[model] || model;
      const aiResponse = await ai.generateText(prompt, preferredSlug);
      isiDokumen = aiResponse.content;
    } catch (aiError: any) {
      console.error('AI Generation error:', aiError);
      return c.json({
        success: false,
        error: {
          code: ErrorCodes.AI_ERROR,
          message: 'Gagal menghasilkan program kerja. Silakan coba lagi.',
          details: aiError.message
        }
      }, 500);
    }

    // Save to database
    const result = await c.env.DB.prepare(`
      INSERT INTO program_kerja 
      (user_id, tahun_ajaran, visi, misi, kegiatan, analisis_kebutuhan, isi_dokumen, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'final')
    `).bind(
      user.id,
      tahun_ajaran,
      visi,
      misi,
      JSON.stringify(kegiatan),
      analisis_kebutuhan || null,
      isiDokumen
    ).run();

    return successResponse(c, {
      id: result.meta.last_row_id,
      tahun_ajaran,
      isi_dokumen: isiDokumen,
      created_at: new Date().toISOString()
    }, 'Program kerja berhasil dibuat', 201);

  } catch (e: any) {
    console.error('Generate proker error:', e);
    return Errors.internal(c);
  }
});

// Get proker history
proker.get('/history', async (c) => {
  const user: any = await resolveProkerUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const results = await c.env.DB.prepare(`
      SELECT id, tahun_ajaran, status, created_at 
      FROM program_kerja 
      WHERE user_id = ? 
      ORDER BY created_at DESC
      LIMIT 50
    `).bind(user.id).all();

    return successResponse(c, results.results);
  } catch (e: any) {
    console.error('Get proker history error:', e);
    return Errors.internal(c);
  }
});

// Get proker detail
proker.get('/:id', async (c) => {
  const user: any = await resolveProkerUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID program kerja tidak valid');
    }

    const isAdmin = ['super_admin', 'admin'].includes(user.role);
    const result: any = isAdmin
      ? await c.env.DB.prepare('SELECT * FROM program_kerja WHERE id = ?').bind(id).first()
      : await c.env.DB.prepare('SELECT * FROM program_kerja WHERE id = ? AND user_id = ?').bind(id, user.id).first();

    if (!result) {
      return Errors.notFound(c, 'Program kerja');
    }

    // Parse JSON fields
    if (result.kegiatan) {
      try {
        result.kegiatan = JSON.parse(result.kegiatan);
      } catch { }
    }

    return successResponse(c, result);
  } catch (e: any) {
    console.error('Get proker detail error:', e);
    return Errors.internal(c);
  }
});

// Delete proker
proker.delete('/:id', async (c) => {
  const user: any = await resolveProkerUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  if (!PROKER_MANAGER_ROLES.includes(user.role)) {
    return Errors.forbidden(c);
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID program kerja tidak valid');
    }

    const isAdmin = ['super_admin', 'admin'].includes(user.role);
    const existing: any = isAdmin
      ? await c.env.DB.prepare('SELECT id FROM program_kerja WHERE id = ?').bind(id).first()
      : await c.env.DB.prepare('SELECT id FROM program_kerja WHERE id = ? AND user_id = ?').bind(id, user.id).first();

    if (!existing) {
      return Errors.notFound(c, 'Program kerja');
    }

    if (isAdmin) {
      await c.env.DB.prepare('DELETE FROM program_kerja WHERE id = ?').bind(id).run();
    } else {
      await c.env.DB.prepare('DELETE FROM program_kerja WHERE id = ? AND user_id = ?').bind(id, user.id).run();
    }

    return successResponse(c, null, 'Program kerja berhasil dihapus');
  } catch (e: any) {
    console.error('Delete proker error:', e);
    return Errors.internal(c);
  }
});

// Download proker as DOCX
proker.get('/:id/download', async (c) => {
  const user: any = await resolveProkerUser(c);

  if (!user) {
    return Errors.unauthorized(c);
  }

  if (!PROKER_MANAGER_ROLES.includes(user.role)) {
    return Errors.forbidden(c);
  }

  try {
    const id = c.req.param('id');

    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID program kerja tidak valid');
    }

    const isAdmin = ['super_admin', 'admin'].includes(user.role);
    const result: any = isAdmin
      ? await c.env.DB.prepare('SELECT * FROM program_kerja WHERE id = ?').bind(id).first()
      : await c.env.DB.prepare('SELECT * FROM program_kerja WHERE id = ? AND user_id = ?').bind(id, user.id).first();

    if (!result) {
      return Errors.notFound(c, 'Program kerja');
    }

    // Get KKG settings
    const settings: any = await getDocumentOrganizationSettings(c.env.DB, (c.env as any).STORAGE);

    // Parse kegiatan JSON
    let kegiatan = [];
    if (result.kegiatan) {
      try {
        kegiatan = JSON.parse(result.kegiatan);
      } catch { }
    }

    // Import and generate DOCX
    const { generateProkerBuffer } = await import('../lib/docx-generator');

    const buffer = await generateProkerBuffer({
      tahun_ajaran: result.tahun_ajaran,
      visi: result.visi,
      misi: result.misi,
      kegiatan: kegiatan,
      analisis_kebutuhan: result.analisis_kebutuhan,
      isi_dokumen: result.isi_dokumen,
      created_at: result.created_at
    }, settings);

    // Generate safe filename
    const safeTahun = String(result.tahun_ajaran || 'TA').replace(/[\r\n"\\/?%*:|<>]/g, '').replace(/\//g, '-');
    const filename = `Program_Kerja_KKG_${safeTahun}.docx`;

    // Return as downloadable file
    return new Response(copyBytesToArrayBuffer(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-cache'
      }
    });

  } catch (e: any) {
    console.error('Download proker error:', e, e.stack);
    return c.json({
      success: false,
      error: {
        code: 'DOCX_GENERATION_ERROR',
        message: `Gagal membuat dokumen DOCX: ${e.message}`,
      }
    }, 500);
  }
});

// Update proker content
proker.put('/:id/content', async (c) => {
  const user: any = await resolveProkerUser(c);

  if (!user) return Errors.unauthorized(c);
  if (!PROKER_MANAGER_ROLES.includes(user.role)) return Errors.forbidden(c);

  try {
    const id = c.req.param('id');
    if (!id || isNaN(Number(id))) {
      return Errors.validation(c, 'ID program kerja tidak valid');
    }

    const { isi_dokumen } = await c.req.json() as { isi_dokumen: string };

    if (!isi_dokumen || !String(isi_dokumen).trim()) return Errors.validation(c, 'Isi dokumen tidak boleh kosong');

    const isAdmin = ['super_admin', 'admin'].includes(user.role);
    const result = isAdmin
      ? await c.env.DB.prepare('UPDATE program_kerja SET isi_dokumen = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(isi_dokumen, id).run()
      : await c.env.DB.prepare('UPDATE program_kerja SET isi_dokumen = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?').bind(isi_dokumen, id, user.id).run();

    if (result.meta.changes === 0) return Errors.notFound(c, 'Program kerja');

    return successResponse(c, null, 'Konten berhasil diperbarui');
  } catch (e: any) {
    console.error('Update proker content error:', e);
    return Errors.internal(c);
  }
});

export default proker;
