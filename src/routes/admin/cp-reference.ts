import { Hono } from 'hono';
import { successResponse, Errors } from '../../lib/response';
import { buildAuditStatement } from '../../lib/audit';
import { cpData, cpElementsData, seedDefaultCPToDatabase, CP_DUPLICATE_ALIAS_KEYS, PURWAKARTA_ONLY_CP_KEYS } from '../../lib/cp-data';
import { getOrganizationSettings } from '../../lib/organization';
import { resolveRegionalProfile } from '../../lib/region-profile';
import { logger } from '../../lib/logger';
import { requireStrictAdmin, writeRateLimit, bulkRateLimit } from './shared';
import type { AppBindings, AppVariables } from '../../types/env';

const cpReference = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

// GET /cp — List all CP with optional filters and auto-seeding
cpReference.get('/cp', async (c) => {
  try {
    const db = c.env.DB;
    const org = await getOrganizationSettings(db).catch(() => ({} as Record<string, string>));
    const regional = resolveRegionalProfile(org);
    await seedDefaultCPToDatabase(db, { regionProfile: regional.profile });

    const mapelFilter = c.req.query('mata_pelajaran');
    const faseFilter = c.req.query('fase');
    const searchQuery = c.req.query('search');

    let sql = 'SELECT * FROM capaian_pembelajaran WHERE 1=1';
    const params: any[] = [];

    if (mapelFilter && mapelFilter !== 'all') {
      sql += ' AND mata_pelajaran = ?';
      params.push(mapelFilter);
    }
    if (faseFilter && faseFilter !== 'all') {
      sql += ' AND fase = ?';
      params.push(faseFilter);
    }
    if (searchQuery && searchQuery.trim()) {
      sql += ' AND (mata_pelajaran LIKE ? OR teks_cp LIKE ? OR elemen_json LIKE ?)';
      const term = `%${searchQuery.trim()}%`;
      params.push(term, term, term);
    }

    sql += ' ORDER BY mata_pelajaran ASC, fase ASC';

    const stmt = params.length > 0 ? db.prepare(sql).bind(...params) : db.prepare(sql);
    const result = await stmt.all();

    const items = (result.results || []).map((row: any) => {
      let elements = {};
      try {
        elements = JSON.parse(row.elemen_json || '{}');
      } catch {
        elements = {};
      }
      return {
        ...row,
        elements,
      };
    });

    return successResponse(c, {
      items,
      total: items.length,
    });
  } catch (err: any) {
    logger.error('Error fetching CP', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal mengambil data Capaian Pembelajaran');
  }
});

// GET /cp/:id — Get detail of a specific CP
cpReference.get('/cp/:id', async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id) return Errors.badRequest(c, 'ID tidak valid');

    const row: any = await c.env.DB.prepare('SELECT * FROM capaian_pembelajaran WHERE id = ?').bind(id).first();
    if (!row) return Errors.notFound(c, 'Data CP tidak ditemukan');

    let elements = {};
    try {
      elements = JSON.parse(row.elemen_json || '{}');
    } catch {
      elements = {};
    }

    return successResponse(c, {
      ...row,
      elements,
    });
  } catch (err: any) {
    logger.error('Error fetching CP detail', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// POST /cp — Create new CP (Strict Admin)
cpReference.post('/cp', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const body = await c.req.json();
    const { mata_pelajaran, fase, teks_cp, elemen_json, regulasi } = body;

    if (typeof mata_pelajaran !== 'string' || typeof fase !== 'string' || typeof teks_cp !== 'string' || !mata_pelajaran.trim() || !fase.trim() || !teks_cp.trim()) {
      return Errors.badRequest(c, 'Mata Pelajaran, Fase, dan Teks CP wajib diisi berupa teks');
    }

    const cleanMapel = mata_pelajaran.trim();
    const cleanFase = fase.trim();
    if (!['Fase A', 'Fase B', 'Fase C'].includes(cleanFase)) {
      return Errors.validation(c, 'Fase harus berupa Fase A, Fase B, atau Fase C');
    }

    let serializedElements = '{}';
    if (elemen_json !== undefined) {
      if (elemen_json && typeof elemen_json === 'object' && !Array.isArray(elemen_json)) {
        serializedElements = JSON.stringify(elemen_json);
      } else if (typeof elemen_json === 'string') {
        try {
          const parsedEl = JSON.parse(elemen_json);
          if (!parsedEl || typeof parsedEl !== 'object' || Array.isArray(parsedEl)) {
            return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
          }
          serializedElements = JSON.stringify(parsedEl);
        } catch {
          return Errors.validation(c, 'Format elemen_json bukan JSON yang valid');
        }
      } else {
        return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
      }
    }

    const reg = (typeof regulasi === 'string' && regulasi.trim() ? regulasi : 'BSKAP No. 046 Tahun 2025').trim();

    const existingCp = await c.env.DB.prepare(
      'SELECT id FROM capaian_pembelajaran WHERE mata_pelajaran = ? AND fase = ?'
    ).bind(cleanMapel, cleanFase).first();
    if (existingCp) {
      return Errors.conflict(c, `CP untuk "${cleanMapel}" (${cleanFase}) sudah ada. Gunakan fitur Edit CP untuk mengubahnya.`);
    }

    await c.env.DB.batch([
      c.env.DB.prepare(`
        INSERT INTO capaian_pembelajaran (mata_pelajaran, fase, teks_cp, elemen_json, regulasi, updated_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `).bind(cleanMapel, cleanFase, teks_cp.trim(), serializedElements, reg, currentUser?.id || null),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        details: { action: 'CREATE_CP', mata_pelajaran: cleanMapel, fase: cleanFase },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(c, null, 'Capaian Pembelajaran berhasil disimpan', 201);
  } catch (err: any) {
    logger.error('Error creating CP', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal menyimpan Capaian Pembelajaran');
  }
});

// PUT /cp/:id — Update existing CP (Strict Admin)
cpReference.put('/cp/:id', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return Errors.badRequest(c, 'ID tidak valid');

    const existing: any = await c.env.DB.prepare('SELECT * FROM capaian_pembelajaran WHERE id = ?').bind(id).first();
    if (!existing) return Errors.notFound(c, 'Data CP tidak ditemukan');

    const body = await c.req.json();
    const { teks_cp, elemen_json, regulasi, mata_pelajaran, fase } = body;

    let serializedElements = existing.elemen_json;
    if (elemen_json !== undefined) {
      if (elemen_json && typeof elemen_json === 'object' && !Array.isArray(elemen_json)) {
        serializedElements = JSON.stringify(elemen_json);
      } else if (typeof elemen_json === 'string') {
        try {
          const parsedEl = JSON.parse(elemen_json);
          if (!parsedEl || typeof parsedEl !== 'object' || Array.isArray(parsedEl)) {
            return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
          }
          serializedElements = JSON.stringify(parsedEl);
        } catch {
          return Errors.validation(c, 'Format elemen_json bukan JSON yang valid');
        }
      } else {
        return Errors.validation(c, 'Format elemen_json harus berupa objek JSON');
      }
    }

    if (mata_pelajaran !== undefined && typeof mata_pelajaran !== 'string') return Errors.validation(c, 'Mata pelajaran tidak valid');
    if (fase !== undefined && typeof fase !== 'string') return Errors.validation(c, 'Fase tidak valid');
    if (teks_cp !== undefined && typeof teks_cp !== 'string') return Errors.validation(c, 'Teks CP tidak valid');
    if (regulasi !== undefined && typeof regulasi !== 'string') return Errors.validation(c, 'Regulasi tidak valid');

    const updatedMapel = mata_pelajaran?.trim() || existing.mata_pelajaran;
    const updatedFase = fase?.trim() || existing.fase;
    if (!['Fase A', 'Fase B', 'Fase C'].includes(updatedFase)) {
      return Errors.validation(c, 'Fase harus berupa Fase A, Fase B, atau Fase C');
    }
    const updatedCp = teks_cp?.trim() || existing.teks_cp;
    const updatedRegulasi = regulasi?.trim() || existing.regulasi;

    if (updatedMapel !== existing.mata_pelajaran || updatedFase !== existing.fase) {
      const conflictCp = await c.env.DB.prepare(
        'SELECT id FROM capaian_pembelajaran WHERE mata_pelajaran = ? AND fase = ? AND id != ?'
      ).bind(updatedMapel, updatedFase, id).first();
      if (conflictCp) {
        return Errors.conflict(c, `CP untuk "${updatedMapel}" (${updatedFase}) sudah ada.`);
      }
    }

    await c.env.DB.batch([
      c.env.DB.prepare(`
        UPDATE capaian_pembelajaran
        SET mata_pelajaran = ?, fase = ?, teks_cp = ?, elemen_json = ?, regulasi = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(
        updatedMapel,
        updatedFase,
        updatedCp,
        serializedElements,
        updatedRegulasi,
        currentUser?.id || null,
        id
      ),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        entity_id: id,
        details: { action: 'UPDATE_CP', mata_pelajaran: updatedMapel, fase: updatedFase },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(c, null, 'Capaian Pembelajaran berhasil diperbarui');
  } catch (err: any) {
    logger.error('Error updating CP', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal memperbarui Capaian Pembelajaran');
  }
});

// DELETE /cp/:id — Delete CP (Strict Admin)
cpReference.delete('/cp/:id', requireStrictAdmin, writeRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return Errors.badRequest(c, 'ID tidak valid');

    const existing: any = await c.env.DB.prepare('SELECT mata_pelajaran, fase FROM capaian_pembelajaran WHERE id = ?').bind(id).first();
    if (!existing) return Errors.notFound(c, 'Data CP tidak ditemukan');

    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM capaian_pembelajaran WHERE id = ?').bind(id),
      buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        entity_id: id,
        details: { action: 'DELETE_CP', mata_pelajaran: existing.mata_pelajaran, fase: existing.fase },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }),
    ]);

    return successResponse(c, null, 'Capaian Pembelajaran berhasil dihapus');
  } catch (err: any) {
    logger.error('Error deleting CP', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// POST /cp/reset — Reset CP to default BSKAP No. 046 Tahun 2025 constants (Strict Admin)
cpReference.post('/cp/reset', requireStrictAdmin, bulkRateLimit, async (c) => {
  try {
    const currentUser: any = c.get('user');
    const body = await c.req.json().catch(() => ({}));
    const { mata_pelajaran, fase, reset_all } = body;

    const upsertCpSql = `
      INSERT INTO capaian_pembelajaran (mata_pelajaran, fase, teks_cp, elemen_json, regulasi, updated_by)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(mata_pelajaran, fase) DO UPDATE SET
        teks_cp = excluded.teks_cp,
        elemen_json = excluded.elemen_json,
        regulasi = excluded.regulasi,
        updated_by = excluded.updated_by,
        updated_at = CURRENT_TIMESTAMP
    `;

    if (reset_all) {
      const org = await getOrganizationSettings(c.env.DB).catch(() => ({} as Record<string, string>));
      const regional = resolveRegionalProfile(org);
      const phases = ['Fase A', 'Fase B', 'Fase C'];
      const subjects = Object.keys(cpData).filter((s) =>
        !CP_DUPLICATE_ALIAS_KEYS.has(s) &&
        (regional.profile === 'purwakarta' || !PURWAKARTA_ONLY_CP_KEYS.has(s))
      );
      const statements: D1PreparedStatement[] = [];

      for (const subject of subjects) {
        for (const f of phases) {
          const defaultCp = cpData[subject]?.[f];
          if (!defaultCp) continue;
          const defaultElements = cpElementsData[subject]?.[f] || {};
          const reg = (subject === 'B.Sunda' || subject === 'Tatanen di Bale Atikan' || subject === 'AKPK')
            ? 'Muatan Lokal Kurikulum Merdeka'
            : (subject.toLowerCase().includes('agama') || subject.toLowerCase().includes('paibp'))
              ? 'Kepka BKPDM No. 020 Tahun 2026'
              : 'BSKAP No. 046 Tahun 2025';

          statements.push(c.env.DB.prepare(upsertCpSql).bind(
            subject, f, defaultCp, JSON.stringify(defaultElements), reg, currentUser?.id || null
          ));
        }
      }

      const count = statements.length;
      statements.push(buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        details: { action: 'RESET_ALL_CP_TO_BSKAP_DEFAULT', count },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }));

      await c.env.DB.batch(statements);
      return successResponse(c, { resetCount: count }, 'Semua Capaian Pembelajaran berhasil direset ke standar resmi BSKAP No. 046 Tahun 2025');
    }

    if (mata_pelajaran) {
      const phases = fase ? [fase] : ['Fase A', 'Fase B', 'Fase C'];
      const matchedKey = Object.keys(cpData)
        .filter((k) => !CP_DUPLICATE_ALIAS_KEYS.has(k))
        .find(k => k.toLowerCase() === String(mata_pelajaran).toLowerCase().trim());
      if (!matchedKey) {
        return Errors.notFound(c, `Standar BSKAP untuk mata pelajaran "${mata_pelajaran}"`);
      }

      const statements: D1PreparedStatement[] = [];
      for (const f of phases) {
        const defaultCp = cpData[matchedKey]?.[f];
        if (!defaultCp) continue;
        const defaultElements = cpElementsData[matchedKey]?.[f] || {};
        const reg = (matchedKey === 'B.Sunda' || matchedKey === 'Tatanen di Bale Atikan' || matchedKey === 'AKPK')
          ? 'Muatan Lokal Kurikulum Merdeka'
          : (matchedKey.toLowerCase().includes('agama') || matchedKey.toLowerCase().includes('paibp'))
            ? 'Kepka BKPDM No. 020 Tahun 2026'
            : 'BSKAP No. 046 Tahun 2025';

        statements.push(c.env.DB.prepare(upsertCpSql).bind(
          matchedKey, f, defaultCp, JSON.stringify(defaultElements), reg, currentUser?.id || null
        ));
      }

      const count = statements.length;
      if (count === 0) {
        return Errors.notFound(c, `Standar BSKAP untuk "${matchedKey}" (${fase || 'semua fase'})`);
      }

      statements.push(buildAuditStatement(c.env.DB, {
        user_id: currentUser?.id || null,
        action: 'ADMIN_ACTION',
        entity_type: 'capaian_pembelajaran',
        details: { action: 'RESET_SUBJECT_CP', mata_pelajaran: matchedKey, fase, count },
        ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
        user_agent: c.req.header('User-Agent'),
      }));

      await c.env.DB.batch(statements);
      return successResponse(c, { resetCount: count }, `CP untuk ${matchedKey} berhasil direset ke standar resmi`);
    }

    return Errors.badRequest(c, 'Parameter reset tidak lengkap');
  } catch (err: any) {
    logger.error('Error resetting CP', err instanceof Error ? err : new Error(String(err)), { requestId: c.get('requestId') });
    return Errors.internal(c, 'Gagal mereset Capaian Pembelajaran');
  }
});

export default cpReference;
