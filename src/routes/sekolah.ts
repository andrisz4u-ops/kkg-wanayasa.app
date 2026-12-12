/**
 * Sekolah Routes - Manage schools in KKG cluster
 */

import { Hono } from 'hono';
import { getCurrentUser, getCookie } from '../lib/auth';
import { successResponse, Errors } from '../lib/response';
import { buildAuditStatement, createAuditLog } from '../lib/audit';
import { validateUpload } from '../lib/file-ownership';
import { validateOutboundAiUrl } from '../lib/url-safety';
import { rateLimitMiddleware } from '../lib/ratelimit';

type Bindings = { DB: D1Database; STORAGE?: R2Bucket; R2_PUBLIC_URL?: string };

const sekolah = new Hono<{ Bindings: Bindings }>();

const sekolahWriteLimit = rateLimitMiddleware({
    windowMs: 60 * 1000,
    maxRequests: 30,
    keyPrefix: 'sekolah-write'
});

async function getAuthUser(c: any) {
    const authHeader = c.req.header('Authorization');
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : undefined;
    const sessionId = getCookie(c.req.header('Cookie'), 'session') || bearerToken;
    return getCurrentUser(c.env.DB, sessionId);
}

function hasSchoolManageAccess(user: any) {
    return !!user && (user.role === 'super_admin' || user.role === 'admin' || user.role === 'operator');
}

function isStrictAdmin(user: any) {
    return !!user && (user.role === 'super_admin' || user.role === 'admin');
}

function isSafeKopSuratUrl(url: any, env?: any): boolean {
    if (url === null || url === undefined || url === '') return true;
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed) return true;
    if (trimmed.startsWith('/api/files/') || trimmed.startsWith('/static/')) return true;
    if (/^https:\/\//i.test(trimmed)) return validateOutboundAiUrl(trimmed, env).ok;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) return true;
    return false;
}

function extractManagedR2Key(url: string, folder: string, r2PublicUrl?: string): string | null {
    if (!url || typeof url !== 'string') return null;
    const trimmed = url.trim();
    const apiPrefix = `/api/files/${folder}/`;
    if (trimmed.startsWith(apiPrefix)) {
        return trimmed.slice('/api/files/'.length);
    }
    if (r2PublicUrl) {
        const pubPrefix = `${r2PublicUrl.replace(/\/+$/, '')}/${folder}/`;
        if (trimmed.startsWith(pubPrefix)) {
            return trimmed.slice(r2PublicUrl.replace(/\/+$/, '').length + 1);
        }
    }
    return null;
}

function parseJumlahGuru(raw: any): { ok: true; value: number | null } | { ok: false; message: string } {
    if (raw === undefined || raw === null || raw === '') return { ok: true, value: null };
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 0 || num > 5000) {
        return { ok: false, message: 'Jumlah guru harus berupa bilangan bulat 0–5000' };
    }
    return { ok: true, value: num };
}

function validateSchoolPayload(body: any, env?: any): { ok: true; data: any } | { ok: false; message: string } {
    const nama = typeof body?.nama === 'string' ? body.nama.trim() : '';
    if (!nama || nama.length > 200) {
        return { ok: false, message: 'Nama sekolah harus diisi (maksimal 200 karakter)' };
    }
    const tipe = body?.tipe ? String(body.tipe).trim().toLowerCase() : 'negeri';
    if (tipe !== 'negeri' && tipe !== 'swasta') {
        return { ok: false, message: 'Tipe sekolah harus negeri atau swasta' };
    }
    const npsn = body?.npsn !== undefined && body?.npsn !== null ? String(body.npsn).trim() : '';
    if (npsn && !/^\d{6,12}$/.test(npsn)) {
        return { ok: false, message: 'NPSN harus berupa 6–12 digit angka' };
    }
    const nip = body?.nip_kepala_sekolah !== undefined && body?.nip_kepala_sekolah !== null
        ? String(body.nip_kepala_sekolah).trim()
        : '';
    if (nip && nip.length > 30) {
        return { ok: false, message: 'NIP Kepala Sekolah maksimal 30 karakter' };
    }
    const guruParsed = parseJumlahGuru(body?.jumlah_guru);
    if (!guruParsed.ok) return guruParsed;

    if (!isSafeKopSuratUrl(body?.kop_surat_url, env)) {
        return { ok: false, message: 'Format URL kop surat tidak valid' };
    }

    return {
        ok: true,
        data: {
            nama,
            npsn: npsn || null,
            tipe,
            alamat: typeof body?.alamat === 'string' && body.alamat.trim() ? body.alamat.trim().slice(0, 500) : null,
            kepala_sekolah: typeof body?.kepala_sekolah === 'string' && body.kepala_sekolah.trim() ? body.kepala_sekolah.trim().slice(0, 150) : null,
            nip_kepala_sekolah: nip || null,
            jumlah_guru: guruParsed.value,
            is_sekretariat: body?.is_sekretariat ? 1 : 0,
            is_sekolah_penggerak: body?.is_sekolah_penggerak ? 1 : 0,
            keterangan: typeof body?.keterangan === 'string' && body.keterangan.trim() ? body.keterangan.trim().slice(0, 500) : null,
            kop_surat_url: typeof body?.kop_surat_url === 'string' && body.kop_surat_url.trim() ? body.kop_surat_url.trim() : null,
        }
    };
}

// Get all schools (Public gets safe registration fields only; authenticated users get full master data incl. kop_surat_url & NIP)
sekolah.get('/', async (c) => {
    try {
        const user = await getAuthUser(c);

        const columns = user
            ? '*'
            : 'id, nama, npsn, tipe, is_sekretariat, is_sekolah_penggerak';

        const results = await c.env.DB.prepare(`
      SELECT ${columns} FROM sekolah 
      ORDER BY is_sekretariat DESC, tipe ASC, nama ASC
    `).all();

        return successResponse(c, results.results);
    } catch (e: any) {
        console.error('Get sekolah error:', e);
        if (e.message && e.message.includes('no such table')) {
            return Errors.internal(c, 'Tabel sekolah belum dibuat. Jalankan migrasi database.');
        }
        return Errors.internal(c);
    }
});

// Get single school
sekolah.get('/:id', async (c) => {
    const user = await getAuthUser(c);
    if (!user) return Errors.unauthorized(c);

    try {
        const idNum = parseInt(c.req.param('id'), 10);
        if (!idNum || isNaN(idNum) || idNum <= 0) {
            return Errors.validation(c, 'ID sekolah tidak valid');
        }
        const result = await c.env.DB.prepare(
            'SELECT * FROM sekolah WHERE id = ?'
        ).bind(idNum).first();

        if (!result) return Errors.notFound(c, 'Sekolah');
        return successResponse(c, result);
    } catch (e: any) {
        console.error('Get sekolah error:', e);
        if (e.message && e.message.includes('no such table')) {
            return Errors.internal(c, 'Tabel sekolah belum dibuat. Jalankan migrasi database.');
        }
        return Errors.internal(c);
    }
});

// Add new school (super_admin/admin/operator)
sekolah.post('/', sekolahWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);
    if (!user) return Errors.unauthorized(c);
    if (!hasSchoolManageAccess(user)) return Errors.forbidden(c);

    try {
        const body = await c.req.json();
        const parsed = validateSchoolPayload(body, c.env);
        if (!parsed.ok) return Errors.validation(c, parsed.message);

        const d = parsed.data;
        const insertStmt = c.env.DB.prepare(`
      INSERT INTO sekolah (nama, npsn, tipe, alamat, kepala_sekolah, nip_kepala_sekolah, jumlah_guru, is_sekretariat, is_sekolah_penggerak, keterangan, kop_surat_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
            d.nama, d.npsn, d.tipe, d.alamat, d.kepala_sekolah, d.nip_kepala_sekolah,
            d.jumlah_guru, d.is_sekretariat, d.is_sekolah_penggerak, d.keterangan, d.kop_surat_url
        );

        let result: any;
        if (d.is_sekretariat) {
            const batchResults = await c.env.DB.batch([
                c.env.DB.prepare('UPDATE sekolah SET is_sekretariat = 0 WHERE is_sekretariat = 1'),
                insertStmt,
            ]);
            result = batchResults[1];
        } else {
            result = await insertStmt.run();
        }

        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'SEKOLAH_CREATE',
            entity_type: 'sekolah',
            entity_id: Number(result.meta.last_row_id),
            details: { nama: d.nama, npsn: d.npsn, tipe: d.tipe },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
            user_agent: c.req.header('User-Agent')
        });

        return successResponse(c, { id: result.meta.last_row_id }, 'Sekolah berhasil ditambahkan', 201);
    } catch (e: any) {
        console.error('Add sekolah error:', e);
        if (e.message?.includes('UNIQUE')) {
            return Errors.validation(c, 'NPSN sudah terdaftar');
        }
        return Errors.internal(c);
    }
});

// Update school (super_admin/admin/operator) with atomic rename cascade to users
sekolah.put('/:id', sekolahWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);
    if (!user) return Errors.unauthorized(c);
    if (!hasSchoolManageAccess(user)) return Errors.forbidden(c);

    try {
        const idNum = parseInt(c.req.param('id'), 10);
        if (!idNum || isNaN(idNum) || idNum <= 0) {
            return Errors.validation(c, 'ID sekolah tidak valid');
        }

        const body = await c.req.json();
        const parsed = validateSchoolPayload(body, c.env);
        if (!parsed.ok) return Errors.validation(c, parsed.message);

        const existing: any = await c.env.DB.prepare(
            'SELECT id, nama, keterangan, kop_surat_url FROM sekolah WHERE id = ?'
        ).bind(idNum).first();

        if (!existing) return Errors.notFound(c, 'Sekolah');

        const d = parsed.data;
        const effectiveKeterangan = Object.prototype.hasOwnProperty.call(body, 'keterangan') ? d.keterangan : existing.keterangan;
        const statements: D1PreparedStatement[] = [];

        if (d.is_sekretariat) {
            statements.push(c.env.DB.prepare('UPDATE sekolah SET is_sekretariat = 0 WHERE is_sekretariat = 1 AND id != ?').bind(idNum));
        }

        statements.push(c.env.DB.prepare(`
      UPDATE sekolah SET 
        nama = ?, npsn = ?, tipe = ?, alamat = ?, kepala_sekolah = ?, nip_kepala_sekolah = ?,
        jumlah_guru = ?, is_sekretariat = ?, is_sekolah_penggerak = ?, keterangan = ?, kop_surat_url = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(
            d.nama, d.npsn, d.tipe, d.alamat, d.kepala_sekolah, d.nip_kepala_sekolah,
            d.jumlah_guru, d.is_sekretariat, d.is_sekolah_penggerak, effectiveKeterangan, d.kop_surat_url,
            idNum
        ));

        // Cascade school rename to users table so profile/kop-surat/analytics stay aligned
        const renamed = String(existing.nama || '').trim() !== d.nama;
        if (renamed) {
            statements.push(c.env.DB.prepare(`
        UPDATE users
        SET sekolah = ?, sekolah_id = ?, updated_at = datetime('now')
        WHERE sekolah_id = ? OR LOWER(TRIM(sekolah)) = LOWER(TRIM(?))
      `).bind(d.nama, idNum, idNum, existing.nama));
        }

        statements.push(buildAuditStatement(c.env.DB, {
            user_id: user.id,
            action: 'SEKOLAH_UPDATE',
            entity_type: 'sekolah',
            entity_id: idNum,
            details: { nama: d.nama, previous_nama: renamed ? existing.nama : undefined, npsn: d.npsn },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
            user_agent: c.req.header('User-Agent')
        }));

        await c.env.DB.batch(statements);

        // If kop surat was cleared or replaced, clean up previous managed R2 object
        const oldKopKey = extractManagedR2Key(existing.kop_surat_url, 'kop-surat', (c.env as any).R2_PUBLIC_URL);
        if (c.env.STORAGE && oldKopKey && existing.kop_surat_url !== d.kop_surat_url) {
            await c.env.STORAGE.delete(oldKopKey).catch(() => {});
        }

        return successResponse(c, { renamed }, 'Sekolah berhasil diperbarui');
    } catch (e: any) {
        console.error('Update sekolah error:', e);
        if (e.message?.includes('UNIQUE')) {
            return Errors.validation(c, 'NPSN sudah terdaftar');
        }
        return Errors.internal(c);
    }
});

// Upload school kop surat to Cloudflare R2 (magic-bytes validated, max 2MB)
sekolah.post('/:id/kop-surat', sekolahWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);
    if (!user) return Errors.unauthorized(c);
    if (!hasSchoolManageAccess(user)) return Errors.forbidden(c);

    try {
        const idNum = parseInt(c.req.param('id'), 10);
        if (!idNum || isNaN(idNum) || idNum <= 0) {
            return Errors.validation(c, 'ID sekolah tidak valid');
        }

        const existing: any = await c.env.DB.prepare(
            'SELECT id, nama, kop_surat_url FROM sekolah WHERE id = ?'
        ).bind(idNum).first();

        if (!existing) return Errors.notFound(c, 'Sekolah');

        const contentType = c.req.header('Content-Type') || '';
        if (!contentType.includes('multipart/form-data')) {
            return Errors.validation(c, 'Content-Type harus multipart/form-data');
        }

        let file: File | undefined;
        try {
            const body = await c.req.parseBody();
            file = (body['kop_surat'] || body['file']) as File;
        } catch {
            return Errors.validation(c, 'Gagal membaca file kop surat');
        }

        if (!file || typeof file === 'string') {
            return Errors.validation(c, 'File kop surat tidak valid');
        }

        const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
        const normalizedMime = String(file.type || '').toLowerCase().split(';')[0].trim();
        if (!allowedTypes.includes(normalizedMime)) {
            return Errors.validation(c, 'Tipe file kop surat harus PNG, JPEG, atau WebP');
        }

        if (file.size <= 0 || file.size > 2 * 1024 * 1024) {
            return Errors.validation(c, 'Ukuran file kop surat maksimal 2MB');
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        const uploadErr = validateUpload(file, bytes);
        if (uploadErr) return Errors.validation(c, uploadErr);

        const { uploadFile } = await import('../lib/storage');
        const verifiedFile = new File([bytes], file.name, { type: normalizedMime });
        const result = await uploadFile(c.env as any, verifiedFile, 'kop-surat');

        if (result.error) {
            console.error('Kop surat R2 upload error:', result.error);
            return c.json({ success: false, error: { code: 'STORAGE_UNAVAILABLE', message: 'Penyimpanan R2 tidak tersedia' } }, 503);
        }

        const kopUrl = result.url;
        await c.env.DB.batch([
            c.env.DB.prepare("UPDATE sekolah SET kop_surat_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(kopUrl, idNum),
            buildAuditStatement(c.env.DB, {
                user_id: user.id,
                action: 'SEKOLAH_KOP_UPLOAD',
                entity_type: 'sekolah',
                entity_id: idNum,
                details: { nama: existing.nama, file_name: file.name, storage: 'r2' },
                ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
                user_agent: c.req.header('User-Agent')
            })
        ]);

        // Clean up replaced R2 kop surat object
        const oldUrl = typeof existing.kop_surat_url === 'string' ? existing.kop_surat_url : '';
        const oldKopKey = extractManagedR2Key(oldUrl, 'kop-surat', (c.env as any).R2_PUBLIC_URL);
        if (c.env.STORAGE && oldKopKey && oldUrl !== kopUrl) {
            await c.env.STORAGE.delete(oldKopKey).catch(() => {});
        }

        return successResponse(c, { kop_surat_url: kopUrl }, 'Kop surat sekolah berhasil diunggah');
    } catch (e: any) {
        console.error('Upload kop surat error:', e);
        return Errors.internal(c);
    }
});

// Delete school (strict admin only, guarded against active teachers)
sekolah.delete('/:id', sekolahWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);
    if (!user) return Errors.unauthorized(c);
    if (!isStrictAdmin(user)) {
        return Errors.forbidden(c, 'Hanya admin yang dapat menghapus data sekolah');
    }

    try {
        const idNum = parseInt(c.req.param('id'), 10);
        if (!idNum || isNaN(idNum) || idNum <= 0) {
            return Errors.validation(c, 'ID sekolah tidak valid');
        }

        const existing: any = await c.env.DB.prepare(
            'SELECT id, nama, kop_surat_url FROM sekolah WHERE id = ?'
        ).bind(idNum).first();

        if (!existing) return Errors.notFound(c, 'Sekolah');

        const activeTeachers: any = await c.env.DB.prepare(`
      SELECT COUNT(*) as cnt
      FROM users
      WHERE (sekolah_id = ? OR LOWER(TRIM(sekolah)) = LOWER(TRIM(?)))
        AND (is_active = 1 OR is_active IS NULL)
    `).bind(idNum, existing.nama).first();

        if (Number(activeTeachers?.cnt || 0) > 0) {
            return Errors.conflict(
                c,
                `Sekolah "${existing.nama}" masih memiliki ${activeTeachers.cnt} guru aktif terdaftar. Pindahkan guru ke sekolah lain terlebih dahulu.`
            );
        }

        await c.env.DB.batch([
            c.env.DB.prepare('UPDATE users SET sekolah_id = NULL WHERE sekolah_id = ?').bind(idNum),
            c.env.DB.prepare('DELETE FROM sekolah WHERE id = ?').bind(idNum),
            buildAuditStatement(c.env.DB, {
                user_id: user.id,
                action: 'SEKOLAH_DELETE',
                entity_type: 'sekolah',
                entity_id: idNum,
                details: { deleted_sekolah: existing.nama },
                ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
                user_agent: c.req.header('User-Agent')
            })
        ]);

        const oldUrl = typeof existing.kop_surat_url === 'string' ? existing.kop_surat_url : '';
        const oldKopKey = extractManagedR2Key(oldUrl, 'kop-surat', (c.env as any).R2_PUBLIC_URL);
        if (c.env.STORAGE && oldKopKey) {
            await c.env.STORAGE.delete(oldKopKey).catch(() => {});
        }

        return successResponse(c, null, 'Sekolah berhasil dihapus');
    } catch (e: any) {
        console.error('Delete sekolah error:', e);
        return Errors.internal(c);
    }
});

export default sekolah;
