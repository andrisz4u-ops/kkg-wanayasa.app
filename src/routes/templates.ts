import { Hono } from 'hono';
import { getOrganizationSettings, expandOrganizationTokens } from '../lib/organization';
import { getCurrentUser, getCookie } from '../lib/auth';
import { successResponse, Errors, validateRequired } from '../lib/response';
import { createAuditLog } from '../lib/audit';
import { rateLimitMiddleware } from '../lib/ratelimit';

type Bindings = { DB: D1Database };

const templates = new Hono<{ Bindings: Bindings }>();
const templateWriteLimit = rateLimitMiddleware({ windowMs: 60 * 1000, maxRequests: 30, keyPrefix: 'templates-write' });
const ORG_AUTO_TOKENS = new Set(['nama_kkg', 'kecamatan', 'kabupaten', 'alamat_sekretariat']);

function parsePositiveId(raw: string | undefined): number | null {
    if (!raw || !/^\d+$/.test(raw.trim())) return null;
    const n = Number(raw.trim());
    return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function sanitizeTemplateVariables(raw: unknown): { ok: true; value: string[] } | { ok: false; message: string } {
    if (!Array.isArray(raw)) {
        return { ok: false, message: 'Format variables harus berupa array string' };
    }
    const clean: string[] = [];
    for (const item of raw) {
        if (typeof item !== 'string' || !/^\w{1,64}$/.test(item)) {
            return { ok: false, message: 'Nama variabel hanya boleh menggunakan huruf, angka, atau underscore (maks 64 karakter)' };
        }
        if (!clean.includes(item)) clean.push(item);
    }
    return { ok: true, value: clean };
}

function extractTemplateVariables(konten: string): string[] {
    const matches = konten.match(/\{\{(\w+)\}\}/g);
    if (!matches) return [];
    return [...new Set(matches.map((m) => m.replace(/[{}]/g, '')).filter((name) => !ORG_AUTO_TOKENS.has(name)))];
}

async function getAuthUser(c: any) {
    const cookieHeader = c.req.header('Cookie') || c.req.header('cookie');
    const authHeader = c.req.header('Authorization') || c.req.header('authorization');
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const sessionId = getCookie(cookieHeader, 'session') || bearer;
    return await getCurrentUser(c.env.DB, sessionId);
}

function isStrictAdmin(user: any): boolean {
    return !!user && (user.role === 'admin' || user.role === 'super_admin');
}

function isPanelUser(user: any): boolean {
    return !!user && (user.role === 'admin' || user.role === 'super_admin' || user.role === 'operator');
}

function parseVariablesSafe(raw: any): string[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(String);
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
        return [];
    }
}

function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Get all templates (with optional filter)
templates.get('/', async (c) => {
    try {
        const jenis = c.req.query('jenis') || '';
        const activeOnly = c.req.query('active') !== 'false';

        if (!activeOnly) {
            const user: any = await getAuthUser(c);
            if (!user) return Errors.unauthorized(c);
            if (!isPanelUser(user)) return Errors.forbidden(c, 'Akses ditolak');
        }

        let query = `
      SELECT t.*, u.nama as creator_name
      FROM surat_templates t
      LEFT JOIN users u ON t.created_by = u.id
      WHERE 1=1
    `;
        const params: any[] = [];

        if (jenis) {
            query += ` AND t.jenis = ?`;
            params.push(jenis);
        }

        if (activeOnly) {
            query += ` AND t.is_active = 1`;
        }

        query += ` ORDER BY t.jenis, t.nama`;

        const stmt = c.env.DB.prepare(query);
        const results = params.length > 0
            ? await stmt.bind(...params).all()
            : await stmt.all();

        // Parse variables JSON for each template
        const templatesWithVars = results.results?.map((t: any) => ({
            ...t,
            variables: parseVariablesSafe(t.variables)
        }));

        return successResponse(c, templatesWithVars);
    } catch (e: any) {
        console.error('Get templates error:', e);
        return Errors.internal(c);
    }
});

// Get single template
templates.get('/:id', async (c) => {
    try {
        const id = c.req.param('id');

        if (!id || isNaN(Number(id))) {
            return Errors.validation(c, 'ID template tidak valid');
        }

        const template: any = await c.env.DB.prepare(`
      SELECT t.*, u.nama as creator_name
      FROM surat_templates t
      LEFT JOIN users u ON t.created_by = u.id
      WHERE t.id = ?
    `).bind(id).first();

        if (!template) {
            return Errors.notFound(c, 'Template');
        }

        if (Number(template.is_active) !== 1) {
            const sessionId = getCookie(c.req.header('Cookie'), 'session');
            const user: any = await getCurrentUser(c.env.DB, sessionId);
            if (!user) return Errors.unauthorized(c);
            if (!isPanelUser(user)) return Errors.forbidden(c);
        }

        // Parse variables
        template.variables = parseVariablesSafe(template.variables);

        return successResponse(c, template);
    } catch (e: any) {
        console.error('Get template error:', e);
        return Errors.internal(c);
    }
});

// Create template (admin only)
templates.post('/', templateWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!isStrictAdmin(user)) {
        return Errors.forbidden(c, 'Hanya admin yang dapat membuat template');
    }

    try {
        const body = await c.req.json();

        const validation = validateRequired(body, ['nama', 'jenis', 'konten']);
        if (!validation.valid) {
            return Errors.validation(c, `Field ${validation.missing.join(', ')} harus diisi`);
        }

        const { nama, jenis, deskripsi, konten, variables, is_active } = body;
        if (typeof nama !== 'string' || !nama.trim() || nama.trim().length > 200) {
            return Errors.validation(c, 'Nama template wajib diisi (maks 200 karakter)');
        }
        if (typeof konten !== 'string' || !konten.trim() || konten.length > 50000) {
            return Errors.validation(c, 'Konten template wajib diisi (maks 50.000 karakter)');
        }
        if (deskripsi !== undefined && deskripsi !== null && typeof deskripsi !== 'string') {
            return Errors.validation(c, 'Deskripsi template tidak valid');
        }

        // Validate jenis
        const validJenis = ['undangan', 'tugas', 'keterangan', 'edaran', 'permohonan', 'lainnya'];
        if (!validJenis.includes(jenis)) {
            return Errors.validation(c, `Jenis tidak valid. Gunakan: ${validJenis.join(', ')}`);
        }

        // Auto-extract or validate variables
        let varsJson = '[]';
        if (variables !== undefined) {
            const checkedVars = sanitizeTemplateVariables(variables);
            if (!checkedVars.ok) return Errors.validation(c, checkedVars.message);
            varsJson = JSON.stringify(checkedVars.value);
        } else {
            varsJson = JSON.stringify(extractTemplateVariables(konten));
        }

        const result = await c.env.DB.prepare(`
      INSERT INTO surat_templates (nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).bind(
            nama.trim(),
            jenis,
            deskripsi?.trim() || null,
            konten,
            varsJson,
            is_active !== false ? 1 : 0,
            user.id
        ).run();

        // Audit log
        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'TEMPLATE_CREATE',
            entity_type: 'surat_templates',
            entity_id: result.meta.last_row_id,
            details: { nama, jenis },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
            user_agent: c.req.header('User-Agent')
        });

        return successResponse(c, {
            id: result.meta.last_row_id,
            nama,
            jenis
        }, 'Template berhasil dibuat', 201);
    } catch (e: any) {
        console.error('Create template error:', e);
        return Errors.internal(c);
    }
});

// Update template (admin only)
templates.put('/:id', templateWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!isStrictAdmin(user)) {
        return Errors.forbidden(c, 'Hanya admin yang dapat mengubah template');
    }

    try {
        const idNum = parsePositiveId(c.req.param('id'));
        const body = await c.req.json();

        if (!idNum) {
            return Errors.validation(c, 'ID template tidak valid');
        }
        const id = String(idNum);

        // Check if template exists
        const existing = await c.env.DB.prepare(
            'SELECT id FROM surat_templates WHERE id = ?'
        ).bind(id).first();

        if (!existing) {
            return Errors.notFound(c, 'Template');
        }

        const { nama, jenis, deskripsi, konten, variables, is_active } = body;

        // Build update query dynamically
        const updates: string[] = [];
        const params: any[] = [];

        if (nama !== undefined) {
            if (typeof nama !== 'string' || !nama.trim() || nama.trim().length > 200) {
                return Errors.validation(c, 'Nama template wajib diisi (maks 200 karakter)');
            }
            updates.push('nama = ?');
            params.push(nama.trim());
        }
        if (jenis !== undefined) {
            const validJenis = ['undangan', 'tugas', 'keterangan', 'edaran', 'permohonan', 'lainnya'];
            if (!validJenis.includes(jenis)) {
                return Errors.validation(c, `Jenis tidak valid`);
            }
            updates.push('jenis = ?');
            params.push(jenis);
        }
        if (deskripsi !== undefined) {
            if (deskripsi !== null && typeof deskripsi !== 'string') {
                return Errors.validation(c, 'Deskripsi template tidak valid');
            }
            updates.push('deskripsi = ?');
            params.push(deskripsi?.trim() || null);
        }
        if (konten !== undefined) {
            if (typeof konten !== 'string' || !konten.trim() || konten.length > 50000) {
                return Errors.validation(c, 'Konten template wajib diisi (maks 50.000 karakter)');
            }
            updates.push('konten = ?');
            params.push(konten);

            // Auto-extract variables if konten is updated (always refresh, clearing stale variables when none remain)
            if (variables === undefined) {
                updates.push('variables = ?');
                params.push(JSON.stringify(extractTemplateVariables(konten)));
            }
        }
        if (variables !== undefined) {
            const checkedVars = sanitizeTemplateVariables(variables);
            if (!checkedVars.ok) return Errors.validation(c, checkedVars.message);
            updates.push('variables = ?');
            params.push(JSON.stringify(checkedVars.value));
        }
        if (is_active !== undefined) {
            updates.push('is_active = ?');
            params.push(is_active ? 1 : 0);
        }

        if (updates.length === 0) {
            return Errors.validation(c, 'Tidak ada field yang diupdate');
        }

        updates.push("updated_at = datetime('now')");
        params.push(id);

        await c.env.DB.prepare(`
      UPDATE surat_templates SET ${updates.join(', ')} WHERE id = ?
    `).bind(...params).run();

        // Audit log
        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'TEMPLATE_UPDATE',
            entity_type: 'surat_templates',
            entity_id: Number(id),
            details: { updated_fields: updates.filter(u => !u.includes('updated_at')).map(u => u.split('=')[0].trim()) },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
            user_agent: c.req.header('User-Agent')
        });

        return successResponse(c, { updated: true }, 'Template berhasil diperbarui');
    } catch (e: any) {
        console.error('Update template error:', e);
        return Errors.internal(c);
    }
});

// Delete template (admin only)
templates.delete('/:id', templateWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);

    if (!user) {
        return Errors.unauthorized(c);
    }

    if (!isStrictAdmin(user)) {
        return Errors.forbidden(c, 'Hanya admin yang dapat menghapus template');
    }

    try {
        const idNum = parsePositiveId(c.req.param('id'));

        if (!idNum) {
            return Errors.validation(c, 'ID template tidak valid');
        }
        const id = String(idNum);

        // Check if template exists
        const existing: any = await c.env.DB.prepare(
            'SELECT id, nama FROM surat_templates WHERE id = ?'
        ).bind(id).first();

        if (!existing) {
            return Errors.notFound(c, 'Template');
        }

        await c.env.DB.prepare('DELETE FROM surat_templates WHERE id = ?').bind(id).run();

        // Audit log
        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'TEMPLATE_DELETE',
            entity_type: 'surat_templates',
            entity_id: Number(id),
            details: { deleted_template: existing.nama },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
            user_agent: c.req.header('User-Agent')
        });

        return successResponse(c, null, 'Template berhasil dihapus');
    } catch (e: any) {
        console.error('Delete template error:', e);
        return Errors.internal(c);
    }
});

// Toggle template active status
templates.post('/:id/toggle', templateWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);

    if (!user) {
        return Errors.unauthorized(c);
    }
    if (!isStrictAdmin(user)) {
        return Errors.forbidden(c);
    }

    try {
        const idNum = parsePositiveId(c.req.param('id'));
        if (!idNum) {
            return Errors.validation(c, 'ID template tidak valid');
        }

        const template: any = await c.env.DB.prepare(
            'SELECT id, nama, is_active FROM surat_templates WHERE id = ?'
        ).bind(idNum).first();

        if (!template) {
            return Errors.notFound(c, 'Template');
        }

        const newStatus = template.is_active ? 0 : 1;
        await c.env.DB.prepare(
            "UPDATE surat_templates SET is_active = ?, updated_at = datetime('now') WHERE id = ?"
        ).bind(newStatus, idNum).run();

        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'TEMPLATE_TOGGLE',
            entity_type: 'surat_templates',
            entity_id: idNum,
            details: { nama: template.nama, is_active: newStatus === 1 },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
            user_agent: c.req.header('User-Agent')
        });

        return successResponse(c, {
            is_active: newStatus === 1
        }, `Template ${newStatus ? 'diaktifkan' : 'dinonaktifkan'}`);
    } catch (e: any) {
        console.error('Toggle template error:', e);
        return Errors.internal(c);
    }
});

// Get template preview with sample data (requires login; inactive templates restricted to admin/operator)
templates.post('/:id/preview', async (c) => {
    const user: any = await getAuthUser(c);
    if (!user) {
        return Errors.unauthorized(c);
    }

    try {
        const idNum = parsePositiveId(c.req.param('id'));
        if (!idNum) {
            return Errors.validation(c, 'ID template tidak valid');
        }
        const body: any = await c.req.json().catch(() => ({}));
        const data = body?.data && typeof body.data === 'object' ? body.data : {};

        const template: any = await c.env.DB.prepare(
            'SELECT konten, variables, is_active FROM surat_templates WHERE id = ?'
        ).bind(idNum).first();

        if (!template) {
            return Errors.notFound(c, 'Template');
        }

        if (Number(template.is_active) !== 1 && !isPanelUser(user)) {
            return Errors.forbidden(c);
        }

        let preview = expandOrganizationTokens(template.konten, await getOrganizationSettings(c.env.DB));
        const variables = parseVariablesSafe(template.variables);

        // Replace variables with provided own-property data or placeholders
        for (const varName of variables) {
            const hasOwnVal = Object.prototype.hasOwnProperty.call(data, varName)
                && data[varName] !== undefined
                && data[varName] !== null
                && data[varName] !== '';
            const value = hasOwnVal ? String(data[varName]) : `[${varName}]`;
            preview = preview.replace(new RegExp(`\\{\\{${escapeRegExp(varName)}\\}\\}`, 'g'), () => value);
        }

        return successResponse(c, {
            preview,
            variables,
            filled: Object.keys(data || {}).filter(k => variables.includes(k))
        });
    } catch (e: any) {
        console.error('Preview template error:', e);
        return Errors.internal(c);
    }
});

// Duplicate template
templates.post('/:id/duplicate', templateWriteLimit, async (c) => {
    const user: any = await getAuthUser(c);

    if (!user) {
        return Errors.unauthorized(c);
    }
    if (!isStrictAdmin(user)) {
        return Errors.forbidden(c);
    }

    try {
        const idNum = parsePositiveId(c.req.param('id'));
        if (!idNum) {
            return Errors.validation(c, 'ID template tidak valid');
        }

        const template: any = await c.env.DB.prepare(
            'SELECT nama, jenis, deskripsi, konten, variables FROM surat_templates WHERE id = ?'
        ).bind(idNum).first();

        if (!template) {
            return Errors.notFound(c, 'Template');
        }

        const result = await c.env.DB.prepare(`
      INSERT INTO surat_templates (nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).bind(
            `${template.nama} (Copy)`,
            template.jenis,
            template.deskripsi,
            template.konten,
            template.variables,
            user.id
        ).run();

        await createAuditLog(c.env.DB, {
            user_id: user.id,
            action: 'TEMPLATE_DUPLICATE',
            entity_type: 'surat_templates',
            entity_id: Number(result.meta.last_row_id),
            details: { source_id: idNum, nama: `${template.nama} (Copy)` },
            ip_address: c.req.header('CF-Connecting-IP') || c.req.header('X-Forwarded-For'),
            user_agent: c.req.header('User-Agent')
        });

        return successResponse(c, {
            id: result.meta.last_row_id,
            nama: `${template.nama} (Copy)`
        }, 'Template berhasil diduplikasi', 201);
    } catch (e: any) {
        console.error('Duplicate template error:', e);
        return Errors.internal(c);
    }
});

export default templates;
