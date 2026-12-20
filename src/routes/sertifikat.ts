import { Hono } from 'hono';
import { successResponse, Errors } from '../lib/response';
import { requireSession } from '../lib/session-middleware';
import { hasPermission, PERMISSIONS } from '../lib/permissions';
import {
  buildFallbackMateriList,
  hasCompleteReflections,
  isValidCertificateDate,
  issueCertificate,
  issueForActivity,
  READY_CERTIFICATE_SQL
} from '../lib/certificate-issuance';
import {
  generateMagicApprovalToken,
  hashMagicApprovalToken,
  hashSignerPin,
  hasPngAlphaChannel,
  resolveCertSigningSecret,
  verifyCertificateSignature,
  verifySignerPin
} from '../lib/certificate-crypto';
import { getOrganizationSettings } from '../lib/organization';
import { generateQRCodeSVG } from '../lib/qrcode';
import { createAuditLog } from '../lib/audit';
import { rateLimitMiddleware } from '../lib/ratelimit';
import { registerSertifikatP3Routes } from './sertifikat-p3';
import type { AppBindings } from '../types/env';

const sertifikat = new Hono<{ Bindings: AppBindings; Variables: { user: any } }>();

const verifyRateLimit = rateLimitMiddleware({
  maxRequests: 20,
  windowMs: 60 * 1000,
  keyPrefix: 'sertifikat-verify',
});

const VALID_ROLE_TYPES = ['ketua_kkg', 'pengawas'] as const;
type SignerRoleType = (typeof VALID_ROLE_TYPES)[number];
const MAX_ASSET_BYTES = 512 * 1024; // 512 KB

function getEffectiveRole(user: any): string {
  return String(user?.role_extended || user?.role_label || user?.role || '').toLowerCase();
}

function isStrictAdminRole(role: string): boolean {
  return role === 'admin' || role === 'super_admin';
}

function isValidRoleType(raw: unknown): raw is SignerRoleType {
  return typeof raw === 'string' && (VALID_ROLE_TYPES as readonly string[]).includes(raw);
}

function isMissingSchemaError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return msg.includes('no such table') || msg.includes('no such column');
}

function generateRandomToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

function parsePositiveId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function isExpiredTimestamp(raw: unknown): boolean {
  if (typeof raw !== 'string' || !raw.trim()) return true;
  const s = raw.trim();
  const iso = s.includes('T')
    ? (/(?:Z|[+-]\d{2}:\d{2})$/.test(s) ? s : `${s}Z`)
    : `${s.replace(' ', 'T')}Z`;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return true;
  return ts <= Date.now();
}

function formatSqliteUtc(ms: number): string {
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

export function maskNip(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || s === '-') return '-';
  if (s.length <= 6) return '*'.repeat(s.length);
  if (s.length <= 10) return `${s.slice(0, 3)}${'*'.repeat(s.length - 5)}${s.slice(-2)}`;
  return `${s.slice(0, 8)}${'*'.repeat(Math.max(4, s.length - 10))}${s.slice(-2)}`;
}

function resolveBaseOrigin(reqUrlStr: string, forwardedProto: string | undefined, appUrl: string | undefined): string {
  if (appUrl && /^https?:\/\//i.test(appUrl.trim())) {
    try {
      return new URL(appUrl.trim()).origin;
    } catch (_) {}
  }
  const reqUrl = new URL(reqUrlStr);
  const rawProto = (forwardedProto || '').split(',')[0].trim().toLowerCase();
  const proto = rawProto === 'http' || rawProto === 'https'
    ? rawProto
    : (reqUrl.protocol === 'http:' ? 'http' : 'https');
  return `${proto}://${reqUrl.host}`;
}

function buildSafeVerifyUrl(reqUrlStr: string, forwardedProto: string | undefined, appUrl: string | undefined, tokenHash: string): string {
  const origin = resolveBaseOrigin(reqUrlStr, forwardedProto, appUrl);
  return `${origin}/verifikasi?token=${encodeURIComponent(tokenHash)}`;
}

function buildSafeApprovalUrl(reqUrlStr: string, forwardedProto: string | undefined, appUrl: string | undefined, rawToken: string): string {
  const origin = resolveBaseOrigin(reqUrlStr, forwardedProto, appUrl);
  return `${origin}/pengesahan-sertifikat?token=${encodeURIComponent(rawToken)}`;
}

function parseMateriListSafe(
  materiStruktur: unknown,
  alokasiJp: unknown,
  namaKegiatan: string
): Array<{ materi: string; narasumber?: string; jp: number }> {
  let parsed: Array<{ materi: string; narasumber?: string; jp: number }> = [];
  try {
    if (typeof materiStruktur === 'string' && materiStruktur.trim()) {
      const rawParsed = JSON.parse(materiStruktur);
      if (Array.isArray(rawParsed)) {
        parsed = rawParsed
          .filter((item: any) => item && typeof item.materi === 'string' && item.materi.trim())
          .map((item: any) => ({
            materi: item.materi.trim(),
            ...(typeof item.narasumber === 'string' && item.narasumber.trim()
              ? { narasumber: item.narasumber.trim() }
              : {}),
            jp: Math.max(1, Math.round(Number(item.jp) || 1)),
          }));
      }
    }
  } catch (_) {
    parsed = [];
  }
  return parsed.length > 0 ? parsed : buildFallbackMateriList(alokasiJp, namaKegiatan);
}

function tryParseSnapshot(snapshotJson: unknown): Record<string, any> | null {
  if (typeof snapshotJson !== 'string' || !snapshotJson.trim()) return null;
  try {
    const parsed = JSON.parse(snapshotJson);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

async function getDefaultSigners(db: D1Database) {
  try {
    const keys = ['nama_ketua', 'nip_ketua', 'pengawas_nama', 'pengawas_nip', 'pengawas_instansi', 'nama_kkg'];
    const placeholders = keys.map(() => '?').join(',');
    const rows = await db.prepare(
      `SELECT key, value FROM settings WHERE key IN (${placeholders})`
    ).bind(...keys).all();

    const map: Record<string, string> = {};
    rows.results?.forEach((r: any) => { map[r.key] = r.value; });

    return {
      nama_kkg: map.nama_kkg || 'KKG',
      ketua: {
        nama: map.nama_ketua || 'Ketua KKG',
        nip: map.nip_ketua || ''
      },
      pengawas: {
        nama: map.pengawas_nama || 'Pengawas Pembina SD',
        nip: map.pengawas_nip || '',
        instansi: map.pengawas_instansi || 'Pengawas SD Pembina'
      }
    };
  } catch (_) {
    return {
      nama_kkg: 'KKG',
      ketua: { nama: 'Ketua KKG', nip: '' },
      pengawas: { nama: 'Pengawas Pembina SD', nip: '', instansi: 'Pengawas SD Pembina' }
    };
  }
}

async function getSignerProfileSafe(db: D1Database, roleType: SignerRoleType): Promise<any | null> {
  try {
    return await db.prepare(
      `SELECT id, role_type, user_id, nama_gelar, nip, jabatan, instansi, signature_r2_key, stamp_r2_key, pin_hash, updated_by, updated_at
       FROM signer_profiles WHERE role_type = ?`
    ).bind(roleType).first();
  } catch (err) {
    if (isMissingSchemaError(err)) return null;
    throw err;
  }
}

async function getAllSignerProfilesSafe(db: D1Database): Promise<{ ketua_kkg: any | null; pengawas: any | null }> {
  try {
    const res = await db.prepare(
      `SELECT id, role_type, user_id, nama_gelar, nip, jabatan, instansi, signature_r2_key, stamp_r2_key, pin_hash, updated_by, updated_at
       FROM signer_profiles`
    ).all();
    const out: { ketua_kkg: any | null; pengawas: any | null } = { ketua_kkg: null, pengawas: null };
    for (const row of (res.results || []) as any[]) {
      if (row.role_type === 'ketua_kkg') out.ketua_kkg = row;
      else if (row.role_type === 'pengawas') out.pengawas = row;
    }
    return out;
  } catch (err) {
    if (isMissingSchemaError(err)) return { ketua_kkg: null, pengawas: null };
    throw err;
  }
}

function serializeSignerProfile(
  roleType: SignerRoleType,
  row: any | null,
  defaults: Awaited<ReturnType<typeof getDefaultSigners>>
) {
  const isKetua = roleType === 'ketua_kkg';
  return {
    role_type: roleType,
    user_id: row?.user_id ?? null,
    nama_gelar: (row?.nama_gelar && String(row.nama_gelar).trim())
      ? String(row.nama_gelar).trim()
      : (isKetua ? defaults.ketua.nama : defaults.pengawas.nama),
    nip: (row?.nip !== undefined && row?.nip !== null && String(row.nip).trim() !== '')
      ? String(row.nip).trim()
      : (isKetua ? defaults.ketua.nip : defaults.pengawas.nip),
    jabatan: (row?.jabatan && String(row.jabatan).trim())
      ? String(row.jabatan).trim()
      : (isKetua ? `Ketua ${defaults.nama_kkg}` : 'Pengawas Pembina SD'),
    instansi: (row?.instansi && String(row.instansi).trim())
      ? String(row.instansi).trim()
      : (isKetua ? defaults.nama_kkg : defaults.pengawas.instansi),
    has_signature: Boolean(row?.signature_r2_key && String(row.signature_r2_key).trim()),
    has_stamp: Boolean(row?.stamp_r2_key && String(row.stamp_r2_key).trim()),
    has_pin: Boolean(row?.pin_hash && String(row.pin_hash).trim()),
    updated_at: row?.updated_at || null,
  };
}

// =============================================================
// A. Manajemen Profil Penandatangan & Aset TTD/Stempel Privat R2
// =============================================================

// GET /signers — ambil profil Ketua KKG & Pengawas (tanpa pin_hash & tanpa R2 key mentah)
sertifikat.get('/signers', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);
    const allowed = ['super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas'];
    if (!allowed.includes(userRole)) {
      return Errors.forbidden(c, 'Anda tidak memiliki akses ke profil penandatangan');
    }

    const [profiles, defaults] = await Promise.all([
      getAllSignerProfilesSafe(c.env.DB),
      getDefaultSigners(c.env.DB),
    ]);

    return successResponse(c, {
      ketua_kkg: serializeSignerProfile('ketua_kkg', profiles.ketua_kkg, defaults),
      pengawas: serializeSignerProfile('pengawas', profiles.pengawas, defaults),
    });
  } catch (e: any) {
    console.error('Get signers error:', e);
    return Errors.internal(c);
  }
});

// PUT /signers/:roleType — simpan profil penandatangan & PIN 6-digit (strict admin atau role cocok)
sertifikat.put('/signers/:roleType', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);
    const roleType = c.req.param('roleType');

    if (!isValidRoleType(roleType)) {
      return Errors.validation(c, 'roleType harus ketua_kkg atau pengawas');
    }

    if (!isStrictAdminRole(userRole) && userRole !== roleType) {
      return Errors.forbidden(c, 'Hanya admin atau penandatangan bersangkutan yang dapat mengubah profil ini');
    }

    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }

    const existing = await getSignerProfileSafe(c.env.DB, roleType);
    const defaults = await getDefaultSigners(c.env.DB);
    const current = serializeSignerProfile(roleType, existing, defaults);

    const namaGelar = body?.nama_gelar !== undefined
      ? String(body.nama_gelar || '').trim().slice(0, 150)
      : current.nama_gelar;
    if (!namaGelar) {
      return Errors.validation(c, 'Nama gelar penandatangan wajib diisi');
    }
    const nip = body?.nip !== undefined ? String(body.nip || '').trim().slice(0, 50) : current.nip;
    const jabatan = body?.jabatan !== undefined ? String(body.jabatan || '').trim().slice(0, 150) : current.jabatan;
    const instansi = body?.instansi !== undefined ? String(body.instansi || '').trim().slice(0, 150) : current.instansi;

    let userId: number | null = existing?.user_id ?? null;
    if (body?.user_id !== undefined) {
      if (body.user_id === null || body.user_id === '') {
        if (roleType === 'pengawas' && userRole !== 'pengawas' && existing?.user_id != null) {
          return Errors.forbidden(c, 'Hanya Pengawas Pembina yang dapat melepaskan tautan akun penandatangan Pengawas');
        }
        userId = null;
      } else {
        const parsedUid = parsePositiveId(body.user_id);
        if (!parsedUid) {
          return Errors.validation(c, 'user_id tidak valid');
        }
        if (!isStrictAdminRole(userRole) && parsedUid !== Number(user.id)) {
          return Errors.forbidden(c, 'Hanya admin yang dapat mengaitkan profil ke user lain');
        }
        if (roleType === 'pengawas') {
          let targetUser: any = null;
          try {
            targetUser = await c.env.DB.prepare(
              'SELECT id, role, role_label, role_extended, is_active FROM users WHERE id = ?'
            ).bind(parsedUid).first();
          } catch {
            targetUser = await c.env.DB.prepare(
              'SELECT id, role, role_label, is_active FROM users WHERE id = ?'
            ).bind(parsedUid).first();
          }
          if (!targetUser || targetUser.is_active === 0 || getEffectiveRole(targetUser) !== 'pengawas') {
            return Errors.validation(c, 'Target user_id untuk profil Pengawas wajib merupakan akun aktif dengan peran pengawas');
          }
        }
        userId = parsedUid;
      }
    }

    let pinHash: string = String(existing?.pin_hash || '');
    let pinUpdated = false;
    let pinCleared = false;

    if (body?.clear_pin === true) {
      // Separation of Duties: Pengawas PIN can only be managed by Pengawas; active PIN of any role cannot be wiped by another role
      if ((roleType === 'pengawas' || existing?.pin_hash) && userRole !== roleType) {
        return Errors.forbidden(
          c,
          `PIN pengesahan milik ${roleType === 'pengawas' ? 'Pengawas Pembina' : 'Ketua KKG'} hanya dapat dikelola langsung oleh pemegang peran bersangkutan.`
        );
      }
      pinHash = '';
      pinCleared = true;
    } else if (body?.pin !== undefined && body?.pin !== null && String(body.pin).trim() !== '') {
      // Separation of Duties: Admin cannot set or overwrite Pengawas PIN (even initial PIN) or any existing signer PIN
      if ((roleType === 'pengawas' || existing?.pin_hash) && userRole !== roleType) {
        return Errors.forbidden(
          c,
          `PIN pengesahan milik ${roleType === 'pengawas' ? 'Pengawas Pembina' : 'Ketua KKG'} hanya dapat diatur langsung oleh pemegang peran bersangkutan.`
        );
      }
      const rawPin = String(body.pin).trim();
      if (!/^\d{6}$/.test(rawPin)) {
        return Errors.validation(c, 'PIN pengesahan harus terdiri dari tepat 6 digit angka');
      }
      pinHash = await hashSignerPin(rawPin);
      pinUpdated = true;
    }

    const signatureR2Key = String(existing?.signature_r2_key || '');
    const stampR2Key = String(existing?.stamp_r2_key || '');

    await c.env.DB.prepare(`
      INSERT INTO signer_profiles (
        role_type, user_id, nama_gelar, nip, jabatan, instansi,
        signature_r2_key, stamp_r2_key, pin_hash, updated_by, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(role_type) DO UPDATE SET
        user_id = excluded.user_id,
        nama_gelar = excluded.nama_gelar,
        nip = excluded.nip,
        jabatan = excluded.jabatan,
        instansi = excluded.instansi,
        pin_hash = excluded.pin_hash,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')
    `).bind(
      roleType, userId, namaGelar, nip, jabatan, instansi,
      signatureR2Key, stampR2Key, pinHash, user.id
    ).run();

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_SIGNER_UPDATE',
      entity_type: 'signer_profile',
      details: {
        role_type: roleType,
        nama_gelar: namaGelar,
        pin_updated: pinUpdated,
        pin_cleared: pinCleared,
      },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    const refreshed = await getSignerProfileSafe(c.env.DB, roleType);
    return successResponse(
      c,
      serializeSignerProfile(roleType, refreshed, defaults),
      'Profil penandatangan berhasil disimpan'
    );
  } catch (e: any) {
    console.error('Update signer profile error:', e);
    return Errors.internal(c);
  }
});

// POST /signers/:roleType/asset — unggah PNG transparan TTD/stempel ke R2 private/signatures/
sertifikat.post('/signers/:roleType/asset', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);
    const roleType = c.req.param('roleType');

    if (!isValidRoleType(roleType)) {
      return Errors.validation(c, 'roleType harus ketua_kkg atau pengawas');
    }
    if (roleType === 'pengawas' && userRole !== 'pengawas') {
      return Errors.forbidden(c, 'Pemisahan wewenang (SoD): Spesimen TTD Pengawas Pembina hanya dapat diunggah langsung oleh akun Pengawas di Ruang Pengawas.');
    }
    if (!isStrictAdminRole(userRole) && userRole !== roleType) {
      return Errors.forbidden(c, 'Hanya admin atau penandatangan bersangkutan yang dapat mengunggah aset');
    }
    if (!c.env.STORAGE) {
      return c.json({
        success: false,
        error: { code: 'STORAGE_UNAVAILABLE', message: 'Penyimpanan R2 tidak dikonfigurasi pada server.' }
      }, 503);
    }

    let parsed: Record<string, string | File>;
    try {
      parsed = await c.req.parseBody();
    } catch {
      return Errors.validation(c, 'Gagal membaca multipart/form-data');
    }

    const kind = typeof parsed.kind === 'string' ? parsed.kind.trim() : '';
    if (kind !== 'signature' && kind !== 'stamp') {
      return Errors.validation(c, 'Field kind harus berupa signature atau stamp');
    }

    const file = parsed.file;
    if (!file || typeof file === 'string') {
      return Errors.validation(c, 'File PNG wajib diunggah');
    }
    if (file.size <= 0 || file.size > MAX_ASSET_BYTES) {
      return Errors.validation(c, 'Ukuran file PNG maksimal 512KB');
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_ASSET_BYTES) {
      return Errors.validation(c, 'Ukuran file PNG maksimal 512KB');
    }

    if (!hasPngAlphaChannel(bytes)) {
      return Errors.validation(
        c,
        'File harus berupa gambar PNG yang valid dengan latar belakang transparan (memiliki alpha channel).'
      );
    }

    const existing = await getSignerProfileSafe(c.env.DB, roleType);
    const defaults = await getDefaultSigners(c.env.DB);
    const current = serializeSignerProfile(roleType, existing, defaults);

    const oldKey = kind === 'signature'
      ? String(existing?.signature_r2_key || '')
      : String(existing?.stamp_r2_key || '');

    const newKey = `private/signatures/${roleType}_${kind}_${crypto.randomUUID()}.png`;
    await c.env.STORAGE.put(newKey, bytes.buffer, {
      httpMetadata: { contentType: 'image/png' },
    });

    const nextSigKey = kind === 'signature' ? newKey : String(existing?.signature_r2_key || '');
    const nextStampKey = kind === 'stamp' ? newKey : String(existing?.stamp_r2_key || '');

    await c.env.DB.prepare(`
      INSERT INTO signer_profiles (
        role_type, user_id, nama_gelar, nip, jabatan, instansi,
        signature_r2_key, stamp_r2_key, pin_hash, updated_by, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(role_type) DO UPDATE SET
        signature_r2_key = excluded.signature_r2_key,
        stamp_r2_key = excluded.stamp_r2_key,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')
    `).bind(
      roleType,
      existing?.user_id ?? null,
      current.nama_gelar,
      current.nip,
      current.jabatan,
      current.instansi,
      nextSigKey,
      nextStampKey,
      String(existing?.pin_hash || ''),
      user.id
    ).run();

    if (oldKey && oldKey !== newKey) {
      await c.env.STORAGE.delete(oldKey).catch(() => {});
    }

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_SIGNER_UPDATE',
      entity_type: 'signer_profile',
      details: { role_type: roleType, action: 'upload_asset', kind, size: bytes.byteLength },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      role_type: roleType,
      kind,
      has_signature: Boolean(nextSigKey),
      has_stamp: Boolean(nextStampKey),
      preview_url: `/api/sertifikat/signers/${roleType}/preview/${kind}`,
    }, 'Aset gambar berhasil diunggah');
  } catch (e: any) {
    console.error('Upload signer asset error:', e);
    return Errors.internal(c);
  }
});

// DELETE /signers/:roleType/asset/:kind — hapus aset R2 & kosongkan kolom
sertifikat.delete('/signers/:roleType/asset/:kind', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);
    const roleType = c.req.param('roleType');
    const kind = c.req.param('kind');

    if (!isValidRoleType(roleType)) {
      return Errors.validation(c, 'roleType harus ketua_kkg atau pengawas');
    }
    if (kind !== 'signature' && kind !== 'stamp') {
      return Errors.validation(c, 'kind harus signature atau stamp');
    }
    if (roleType === 'pengawas' && userRole !== 'pengawas') {
      return Errors.forbidden(c, 'Pemisahan wewenang (SoD): Spesimen TTD Pengawas Pembina hanya dapat dihapus langsung oleh akun Pengawas di Ruang Pengawas.');
    }
    if (!isStrictAdminRole(userRole) && userRole !== roleType) {
      return Errors.forbidden(c, 'Hanya admin atau penandatangan bersangkutan yang dapat menghapus aset');
    }

    const existing = await getSignerProfileSafe(c.env.DB, roleType);
    if (!existing) {
      return successResponse(c, { role_type: roleType, kind, deleted: true }, 'Aset sudah kosong');
    }

    const oldKey = kind === 'signature'
      ? String(existing.signature_r2_key || '')
      : String(existing.stamp_r2_key || '');

    if (oldKey && c.env.STORAGE) {
      await c.env.STORAGE.delete(oldKey).catch(() => {});
    }

    const column = kind === 'signature' ? 'signature_r2_key' : 'stamp_r2_key';
    await c.env.DB.prepare(
      `UPDATE signer_profiles SET ${column} = '', updated_by = ?, updated_at = datetime('now') WHERE role_type = ?`
    ).bind(user.id, roleType).run();

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_SIGNER_UPDATE',
      entity_type: 'signer_profile',
      details: { role_type: roleType, action: 'delete_asset', kind },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, { role_type: roleType, kind, deleted: true }, 'Aset berhasil dihapus');
  } catch (e: any) {
    console.error('Delete signer asset error:', e);
    return Errors.internal(c);
  }
});

// GET /signers/:roleType/preview/:kind — stream PNG privat untuk admin/signer
sertifikat.get('/signers/:roleType/preview/:kind', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);
    const roleType = c.req.param('roleType');
    const kind = c.req.param('kind');

    if (!isValidRoleType(roleType)) {
      return Errors.validation(c, 'roleType harus ketua_kkg atau pengawas');
    }
    if (kind !== 'signature' && kind !== 'stamp') {
      return Errors.validation(c, 'kind harus signature atau stamp');
    }
    if (!isStrictAdminRole(userRole) && userRole !== roleType) {
      return Errors.forbidden(c, 'Anda tidak memiliki izin melihat pratinjau aset ini');
    }
    if (!c.env.STORAGE) {
      return Errors.notFound(c, 'Aset gambar');
    }

    const profile = await getSignerProfileSafe(c.env.DB, roleType);
    const r2Key = kind === 'signature'
      ? String(profile?.signature_r2_key || '').trim()
      : String(profile?.stamp_r2_key || '').trim();
    if (!r2Key) {
      return Errors.notFound(c, 'Aset gambar');
    }

    const obj: any = await c.env.STORAGE.get(r2Key);
    if (!obj) {
      return Errors.notFound(c, 'Aset gambar');
    }
    const body = obj.body ?? (typeof obj.arrayBuffer === 'function' ? await obj.arrayBuffer() : null);
    if (!body) {
      return Errors.notFound(c, 'Aset gambar');
    }

    return new Response(body, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e: any) {
    console.error('Preview signer asset error:', e);
    return Errors.internal(c);
  }
});

// GET /asset/:token/:kind — stream PNG privat TTD/stempel untuk sertifikat sah
sertifikat.get('/asset/:token/:kind', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);
    const token = (c.req.param('token') || '').trim();
    const kind = (c.req.param('kind') || '').trim();

    if (!token) {
      return Errors.validation(c, 'Token sertifikat tidak valid');
    }
    if (kind !== 'ketua_ttd' && kind !== 'ketua_stamp' && kind !== 'pengawas_ttd') {
      return Errors.validation(c, 'Jenis aset harus ketua_ttd, ketua_stamp, atau pengawas_ttd');
    }

    let row: any;
    try {
      row = await c.env.DB.prepare(`
        SELECT s.id, s.user_id, s.nomor_sertifikat, s.status, s.snapshot_json,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
               k.ttd_ketua_at, k.ttd_pengawas_at,
               a.status as attendance_status
        FROM sertifikat_presensi s
        JOIN kegiatan k ON s.kegiatan_id = k.id
        LEFT JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
        WHERE s.token_hash = ?
      `).bind(token).first();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      row = await c.env.DB.prepare(`
        SELECT s.id, s.user_id, s.nomor_sertifikat, s.status,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
               k.ttd_ketua_at, k.ttd_pengawas_at,
               a.status as attendance_status
        FROM sertifikat_presensi s
        JOIN kegiatan k ON s.kegiatan_id = k.id
        LEFT JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
        WHERE s.token_hash = ?
      `).bind(token).first();
    }

    let isManualAsset = false;
    if (!row) {
      try {
        row = await c.env.DB.prepare(`
          SELECT id, user_id, nomor_sertifikat, status, snapshot_json, ttd_ketua_at, ttd_pengawas_at
          FROM sertifikat_manual
          WHERE token_hash = ?
        `).bind(token).first();
        if (row) isManualAsset = true;
      } catch (err) {
        if (!isMissingSchemaError(err)) throw err;
      }
    }

    if (!row) {
      return Errors.notFound(c, 'Sertifikat tidak ditemukan');
    }

    const canViewAll = hasPermission(userRole, PERMISSIONS.SERTIFIKAT_VIEW_ALL) || isStrictAdminRole(userRole);
    if (Number(row.user_id) !== Number(user.id) && !canViewAll) {
      return Errors.forbidden(c, 'Anda tidak memiliki akses ke aset sertifikat ini');
    }

    const isValid = isManualAsset
      ? Boolean(row.status === 'terbit' && row.nomor_sertifikat)
      : Boolean(
          row.status === 'terbit' &&
          row.ttd_ketua_at &&
          row.ttd_pengawas_at &&
          row.nomor_sertifikat &&
          !row.nomor_sertifikat.startsWith('DRAFT-') &&
          hasCompleteReflections(row) &&
          row.attendance_status === 'hadir'
        );
    if (!isValid) {
      return Errors.forbidden(c, 'Aset hanya tersedia untuk sertifikat resmi yang sah.');
    }

    if (!c.env.STORAGE) {
      return Errors.notFound(c, 'Aset gambar');
    }

    const snapshot = tryParseSnapshot(row.snapshot_json);
    let r2Key = '';
    if (kind === 'ketua_ttd') {
      r2Key = String(snapshot?.signers?.ketua?.signature_r2_key || '').trim();
    } else if (kind === 'ketua_stamp') {
      r2Key = String(snapshot?.signers?.ketua?.stamp_r2_key || '').trim();
    } else if (kind === 'pengawas_ttd') {
      r2Key = String(snapshot?.signers?.pengawas?.signature_r2_key || '').trim();
    }

    if (!r2Key) {
      const targetRole: SignerRoleType = kind === 'pengawas_ttd' ? 'pengawas' : 'ketua_kkg';
      const profile = await getSignerProfileSafe(c.env.DB, targetRole);
      r2Key = kind === 'ketua_stamp'
        ? String(profile?.stamp_r2_key || '').trim()
        : String(profile?.signature_r2_key || '').trim();
    }

    if (!r2Key) {
      return Errors.notFound(c, 'Aset gambar');
    }

    const obj: any = await c.env.STORAGE.get(r2Key);
    if (!obj) {
      return Errors.notFound(c, 'Aset gambar');
    }
    const body = obj.body ?? (typeof obj.arrayBuffer === 'function' ? await obj.arrayBuffer() : null);
    if (!body) {
      return Errors.notFound(c, 'Aset gambar');
    }

    return new Response(body, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e: any) {
    console.error('Get certificate asset error:', e);
    return Errors.internal(c);
  }
});

// =============================================================
// B. Status, Refleksi, Workflow Approval, Magic Link WA & Sign-Off
// =============================================================

// 1. Ambil status presensi & sertifikat user pada kegiatan
sertifikat.get('/kegiatan/:id/status', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    let kegiatan: any;
    try {
      kegiatan = await c.env.DB.prepare(`
        SELECT id, nama_kegiatan, jenis_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi,
               alokasi_jp, narasumber, materi_struktur, nomor_surat_prefix, is_locked,
               approval_status, rejection_note, cert_theme,
               ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at, ttd_ketua_by,
               ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at, ttd_pengawas_by
        FROM kegiatan
        WHERE id = ?
      `).bind(kegiatanId).first();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      kegiatan = await c.env.DB.prepare(`
        SELECT id, nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi,
               alokasi_jp, narasumber, materi_struktur, is_locked,
               ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
               ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
        FROM kegiatan
        WHERE id = ?
      `).bind(kegiatanId).first();
    }

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    const [absensiRow, sertifikatRow, defaultSigners, signerProfiles] = await Promise.all([
      c.env.DB.prepare(`
        SELECT id, status, waktu_checkin, keterangan
        FROM absensi
        WHERE kegiatan_id = ? AND user_id = ?
      `).bind(kegiatanId, user.id).first() as Promise<any>,
      c.env.DB.prepare(`
        SELECT id, nomor_sertifikat, token_hash, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status, created_at
        FROM sertifikat_presensi
        WHERE kegiatan_id = ? AND user_id = ?
      `).bind(kegiatanId, user.id).first() as Promise<any>,
      getDefaultSigners(c.env.DB),
      getAllSignerProfilesSafe(c.env.DB),
    ]);

    const isFullySigned = Boolean(kegiatan.ttd_ketua_at && kegiatan.ttd_pengawas_at);
    const hasAttended = absensiRow?.status === 'hadir';
    const hasReflection = hasCompleteReflections(sertifikatRow);
    const ready = Boolean(sertifikatRow && sertifikatRow.status === 'terbit' && sertifikatRow.nomor_sertifikat &&
      !sertifikatRow.nomor_sertifikat.startsWith('DRAFT-') && hasAttended && hasReflection && isFullySigned);

    const approvalStatus = kegiatan.approval_status || (
      isFullySigned
        ? 'disetujui'
        : (kegiatan.ttd_ketua_at ? 'menunggu_ttd_pengawas' : 'draft')
    );
    const certTheme = kegiatan.cert_theme || 'classic_navy';
    const jenisKegiatan = kegiatan.jenis_kegiatan || 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)';

    const enrichedDefaultSigners = {
      ketua: {
        nama: (signerProfiles.ketua_kkg?.nama_gelar && String(signerProfiles.ketua_kkg.nama_gelar).trim()) || defaultSigners.ketua.nama,
        nip: (signerProfiles.ketua_kkg?.nip && String(signerProfiles.ketua_kkg.nip).trim()) || defaultSigners.ketua.nip,
      },
      pengawas: {
        nama: (signerProfiles.pengawas?.nama_gelar && String(signerProfiles.pengawas.nama_gelar).trim()) || defaultSigners.pengawas.nama,
        nip: (signerProfiles.pengawas?.nip && String(signerProfiles.pengawas.nip).trim()) || defaultSigners.pengawas.nip,
        instansi: (signerProfiles.pengawas?.instansi && String(signerProfiles.pengawas.instansi).trim()) || defaultSigners.pengawas.instansi,
      },
    };

    const signerPinRequired = {
      ketua_kkg: Boolean(signerProfiles.ketua_kkg?.pin_hash && String(signerProfiles.ketua_kkg.pin_hash).trim()),
      pengawas: Boolean(signerProfiles.pengawas?.pin_hash && String(signerProfiles.pengawas.pin_hash).trim()),
    };

    return successResponse(c, {
      kegiatan: {
        ...kegiatan,
        approval_status: approvalStatus,
        rejection_note: kegiatan.rejection_note ?? null,
        cert_theme: certTheme,
        jenis_kegiatan: jenisKegiatan,
      },
      absensi: absensiRow || null,
      sertifikat: sertifikatRow || null,
      has_attended: hasAttended,
      has_reflection: hasReflection,
      is_fully_signed: isFullySigned,
      can_download: ready,
      approval_status: approvalStatus,
      rejection_note: kegiatan.rejection_note ?? null,
      cert_theme: certTheme,
      jenis_kegiatan: jenisKegiatan,
      signer_pin_required: signerPinRequired,
      default_signers: enrichedDefaultSigners,
    });
  } catch (e: any) {
    console.error('Get sertifikat status error:', e);
    return Errors.internal(c);
  }
});

// 2. Simpan Exit Ticket (Mikro-Refleksi Pembelajaran)
sertifikat.post('/refleksi', requireSession, async (c) => {
  try {
    const user = c.get('user');
    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }
    const kegiatanId = parsePositiveId(body?.kegiatan_id);
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    const konsep = typeof body?.refleksi_konsep === 'string' ? body.refleksi_konsep.trim() : '';
    const tantangan = typeof body?.refleksi_tantangan === 'string' ? body.refleksi_tantangan.trim() : '';
    const rencana = typeof body?.refleksi_rencana_aksi === 'string' ? body.refleksi_rencana_aksi.trim() : '';

    const missing: string[] = [];
    if (!konsep) missing.push('refleksi_konsep');
    if (!tantangan) missing.push('refleksi_tantangan');
    if (!rencana) missing.push('refleksi_rencana_aksi');
    if (missing.length > 0) {
      return Errors.validation(c, `Field wajib diisi: ${missing.join(', ')}`);
    }
    if (konsep.length > 2000 || tantangan.length > 2000 || rencana.length > 2000) {
      return Errors.validation(c, 'Setiap butir refleksi maksimal 2000 karakter');
    }

    const absensiRow: any = await c.env.DB.prepare(`
      SELECT id, status FROM absensi WHERE kegiatan_id = ? AND user_id = ?
    `).bind(kegiatanId, user.id).first();

    if (!absensiRow || absensiRow.status !== 'hadir') {
      return Errors.forbidden(c, 'Mikro-refleksi hanya dapat diisi oleh peserta yang telah tercatat HADIR pada kegiatan ini.');
    }

    const kegiatan: any = await c.env.DB.prepare(`
      SELECT id FROM kegiatan WHERE id = ?
    `).bind(kegiatanId).first();

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    const write = await c.env.DB.prepare(`
      INSERT INTO sertifikat_presensi (
        kegiatan_id, user_id, nomor_sertifikat, token_hash,
        refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi, status
      )
      SELECT ?, ?, ?, ?, ?, ?, ?, 'draft'
      WHERE EXISTS (SELECT 1 FROM absensi WHERE kegiatan_id = ? AND user_id = ? AND status = 'hadir')
      ON CONFLICT(kegiatan_id, user_id) DO UPDATE SET
        refleksi_konsep = excluded.refleksi_konsep,
        refleksi_tantangan = excluded.refleksi_tantangan,
        refleksi_rencana_aksi = excluded.refleksi_rencana_aksi
      WHERE (sertifikat_presensi.status = 'draft' OR (sertifikat_presensi.status = 'terbit' AND sertifikat_presensi.nomor_sertifikat LIKE 'DRAFT-%'))
        AND EXISTS (SELECT 1 FROM absensi WHERE kegiatan_id = ? AND user_id = ? AND status = 'hadir')
    `).bind(
      kegiatanId, user.id, `DRAFT-${generateRandomToken().toUpperCase()}`,
      generateRandomToken(), konsep, tantangan, rencana,
      kegiatanId, user.id, kegiatanId, user.id
    ).run();
    const persisted: any = await c.env.DB.prepare(`
      SELECT id, nomor_sertifikat, token_hash, status, refleksi_konsep, refleksi_tantangan, refleksi_rencana_aksi
      FROM sertifikat_presensi WHERE kegiatan_id = ? AND user_id = ?
    `).bind(kegiatanId, user.id).first();
    if (!write.meta?.changes) {
      if (persisted && persisted.status === 'terbit' && persisted.nomor_sertifikat && !persisted.nomor_sertifikat.startsWith('DRAFT-')) {
        return Errors.forbidden(c, 'Refleksi tidak dapat diubah setelah sertifikat resmi diterbitkan.');
      }
      if (persisted && persisted.status !== 'draft') {
        return Errors.forbidden(c, 'Refleksi sertifikat dengan status yang tidak dapat diubah.');
      }
      return Errors.forbidden(c, 'Mikro-refleksi hanya dapat diisi oleh peserta yang telah tercatat HADIR pada kegiatan ini.');
    }

    const issued = await issueCertificate(c.env.DB, kegiatanId, Number(user.id), c.env);
    const tokenHash = issued.certificate?.token_hash || persisted?.token_hash;
    const readiness: any = await c.env.DB.prepare(`
      SELECT s.status AS certificate_status, s.nomor_sertifikat,
             s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
             a.status AS attendance_status,
             k.tanggal, k.ttd_ketua_at, k.ttd_pengawas_at
      FROM sertifikat_presensi s
      JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
      JOIN kegiatan k ON k.id = s.kegiatan_id
      WHERE s.kegiatan_id = ? AND s.user_id = ?
    `).bind(kegiatanId, user.id).first();
    const ready = Boolean(readiness?.certificate_status === 'terbit' &&
      readiness.nomor_sertifikat && !readiness.nomor_sertifikat.startsWith('DRAFT-') &&
      readiness.attendance_status === 'hadir' && hasCompleteReflections(readiness) &&
      readiness.ttd_ketua_at && readiness.ttd_pengawas_at && isValidCertificateDate(readiness.tanggal));

    return successResponse(c, {
      kegiatan_id: kegiatanId,
      is_ready: ready,
      token_hash: tokenHash
    }, 'Mikro-refleksi berhasil disimpan! Terima kasih atas refleksi bermakna Anda.');
  } catch (e: any) {
    console.error('Submit refleksi error:', e);
    return Errors.internal(c);
  }
});

// 2b. Ajukan Pengesahan Sertifikat (submit-approval)
sertifikat.post('/kegiatan/:id/submit-approval', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (!['super_admin', 'admin', 'operator', 'ketua_kkg'].includes(userRole)) {
      return Errors.forbidden(c, 'Hanya admin, operator, atau Ketua KKG yang dapat mengajukan pengesahan sertifikat');
    }

    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    const kegiatan: any = await c.env.DB.prepare(
      `SELECT id, nama_kegiatan, approval_status, ttd_ketua_at, ttd_pengawas_at FROM kegiatan WHERE id = ?`
    ).bind(kegiatanId).first();

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    if (kegiatan.approval_status === 'disetujui' || (kegiatan.ttd_ketua_at && kegiatan.ttd_pengawas_at)) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_APPROVED', message: 'Kegiatan ini sudah disetujui dan disahkan.' }
      }, 409);
    }

    await c.env.DB.prepare(`
      UPDATE kegiatan
      SET approval_status = 'menunggu_ttd_ketua',
          rejection_note = NULL
      WHERE id = ?
    `).bind(kegiatanId).run();

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_SUBMIT_APPROVAL',
      entity_type: 'kegiatan',
      entity_id: kegiatanId,
      details: { nama_kegiatan: kegiatan.nama_kegiatan, approval_status: 'menunggu_ttd_ketua' },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      kegiatan_id: kegiatanId,
      approval_status: 'menunggu_ttd_ketua',
      rejection_note: null,
    }, 'Pengajuan pengesahan sertifikat berhasil dikirim.');
  } catch (e: any) {
    console.error('Submit approval error:', e);
    return Errors.internal(c);
  }
});

// 2c. Tolak & Minta Revisi Pengesahan (reject)
sertifikat.post('/kegiatan/:id/reject', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (!isStrictAdminRole(userRole) && userRole !== 'ketua_kkg' && userRole !== 'pengawas') {
      return Errors.forbidden(c, 'Hanya Admin, Ketua KKG, atau Pengawas Pembina yang dapat menolak pengesahan');
    }

    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }

    const rejectionNote = typeof body?.rejection_note === 'string' ? body.rejection_note.trim() : '';
    if (rejectionNote.length < 5 || rejectionNote.length > 1000) {
      return Errors.validation(c, 'Catatan penolakan/revisi wajib diisi minimal 5 karakter (maksimal 1000 karakter)');
    }

    const kegiatan: any = await c.env.DB.prepare(
      `SELECT id, nama_kegiatan, approval_status, ttd_ketua_at, ttd_pengawas_at FROM kegiatan WHERE id = ?`
    ).bind(kegiatanId).first();

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    const issuedCheck: any = await c.env.DB.prepare(
      `SELECT COUNT(*) AS cnt FROM sertifikat_presensi WHERE kegiatan_id = ? AND status = 'terbit' AND nomor_sertifikat NOT LIKE 'DRAFT-%'`
    ).bind(kegiatanId).first().catch(() => ({ cnt: 0 }));

    if (
      kegiatan.approval_status === 'disetujui' ||
      (kegiatan.ttd_ketua_at && kegiatan.ttd_pengawas_at) ||
      Number(issuedCheck?.cnt || 0) > 0
    ) {
      return c.json({
        success: false,
        error: {
          code: 'ALREADY_APPROVED',
          message: 'Tidak dapat menolak kegiatan yang sudah disetujui atau sudah memiliki sertifikat resmi terbit.'
        }
      }, 409);
    }

    await c.env.DB.prepare(`
      UPDATE kegiatan
      SET approval_status = 'ditolak',
          rejection_note = ?,
          is_locked = 0
      WHERE id = ?
    `).bind(rejectionNote, kegiatanId).run();

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_REJECT',
      entity_type: 'kegiatan',
      entity_id: kegiatanId,
      details: { nama_kegiatan: kegiatan.nama_kegiatan, rejection_note: rejectionNote, rejected_by_role: userRole },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      kegiatan_id: kegiatanId,
      approval_status: 'ditolak',
      rejection_note: rejectionNote,
      is_locked: 0,
    }, 'Pengesahan sertifikat ditolak dan dikembalikan untuk revisi.');
  } catch (e: any) {
    console.error('Reject approval error:', e);
    return Errors.internal(c);
  }
});

// 2d. Generate Magic Approval Link WA untuk Pengawas / Ketua KKG
sertifikat.post('/kegiatan/:id/approval-link', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (!['super_admin', 'admin', 'operator', 'ketua_kkg'].includes(userRole)) {
      return Errors.forbidden(c, 'Hanya admin, operator, atau Ketua KKG yang dapat membuat link pengesahan');
    }

    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    let body: any = {};
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }

    const roleType = body?.role_type;
    if (!isValidRoleType(roleType)) {
      return Errors.validation(c, 'role_type wajib berupa pengawas atau ketua_kkg');
    }

    let expiresHours = 72;
    if (body?.expires_hours !== undefined && body?.expires_hours !== null && body?.expires_hours !== '') {
      const parsedHours = Number(body.expires_hours);
      if (!Number.isFinite(parsedHours) || parsedHours < 1 || parsedHours > 168) {
        return Errors.validation(c, 'expires_hours harus antara 1 hingga 168 jam');
      }
      expiresHours = Math.round(parsedHours);
    }

    const kegiatan: any = await c.env.DB.prepare(`
      SELECT id, nama_kegiatan, tanggal, alokasi_jp, tempat, ttd_ketua_at, ttd_pengawas_at
      FROM kegiatan WHERE id = ?
    `).bind(kegiatanId).first();

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    if ((roleType === 'ketua_kkg' && kegiatan.ttd_ketua_at) || (roleType === 'pengawas' && kegiatan.ttd_pengawas_at)) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_SIGNED', message: 'Penandatangan untuk peran ini sudah membubuhkan pengesahan.' }
      }, 409);
    }

    // Mencegah pemalsuan tanda tangan lintas peran: jika pembuat link tidak memiliki hak tanda tangan
    // untuk role_type target (mis. admin/operator/ketua_kkg membuat link untuk pengawas), profil penandatangan
    // target wajib sudah mengaktifkan PIN 6 digit (strict SoD: tanpa bypass isStrictAdminRole).
    const requiredSignPerm = roleType === 'pengawas'
      ? PERMISSIONS.SERTIFIKAT_SIGN_PENGAWAS
      : PERMISSIONS.SERTIFIKAT_SIGN_KETUA;
    const callerCanSignTarget = roleType === 'pengawas'
      ? (userRole === 'pengawas' && hasPermission(userRole, requiredSignPerm))
      : hasPermission(userRole, requiredSignPerm);
    if (!callerCanSignTarget) {
      const targetSigner = await getSignerProfileSafe(c.env.DB, roleType);
      const hasActivePin = Boolean(String(targetSigner?.pin_hash || '').trim());
      if (!hasActivePin) {
        return Errors.forbidden(
          c,
          `Profil penandatangan ${roleType === 'pengawas' ? 'Pengawas Pembina' : 'Ketua KKG'} wajib mengaktifkan PIN 6 digit terlebih dahulu sebelum link pengesahan dapat dibuat oleh pihak lain.`
        );
      }
    }

    const rawToken = generateMagicApprovalToken();
    const tokenHash = await hashMagicApprovalToken(rawToken);
    const expiresMs = Date.now() + expiresHours * 3600 * 1000;
    const expiresAtSql = formatSqliteUtc(expiresMs);
    const expiresAtIso = new Date(expiresMs).toISOString();

    await c.env.DB.prepare(`
      INSERT INTO certificate_approval_tokens (kegiatan_id, role_type, token_hash, created_by, expires_at)
      VALUES (?, ?, ?, ?, ?)
    `).bind(kegiatanId, roleType, tokenHash, user.id, expiresAtSql).run();

    const profile = await getOrganizationSettings(c.env.DB);
    const approvalUrl = buildSafeApprovalUrl(c.req.url, c.req.header('x-forwarded-proto'), profile.app_url, rawToken);
    const roleLabel = roleType === 'pengawas' ? 'Pengawas Pembina SD' : `Ketua ${profile.nama_kkg}`;
    const waMessage = [
      `Yth. Bapak/Ibu ${roleLabel},`,
      `Mohon berkenan memeriksa dan mengesahkan sertifikat digital kegiatan ${profile.nama_kkg}:`,
      `• Kegiatan: ${kegiatan.nama_kegiatan}`,
      `• Tanggal: ${kegiatan.tanggal}`,
      `• Alokasi: ${kegiatan.alokasi_jp || 4} JP`,
      '',
      `Tautan Pengesahan (berlaku ${expiresHours} jam, sekali pakai):`,
      approvalUrl,
      '',
      'Terima kasih atas pembinaan dan pengesahannya.'
    ].join('\n');

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_APPROVAL_LINK',
      entity_type: 'kegiatan',
      entity_id: kegiatanId,
      details: { role_type: roleType, expires_hours: expiresHours, expires_at: expiresAtIso },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      approval_url: approvalUrl,
      expires_at: expiresAtIso,
      role_type: roleType,
      wa_message: waMessage,
    }, 'Link pengesahan WA berhasil dibuat');
  } catch (e: any) {
    console.error('Create approval link error:', e);
    return Errors.internal(c);
  }
});

// 2e. GET /approve/:magicToken — halaman pratinjau pengesahan publik (tanpa login)
sertifikat.get('/approve/:magicToken', verifyRateLimit, async (c) => {
  try {
    const rawToken = (c.req.param('magicToken') || '').trim();
    if (!rawToken || rawToken.length > 160) {
      return Errors.notFound(c, 'Link pengesahan tidak valid');
    }

    const tokenHash = await hashMagicApprovalToken(rawToken);
    const tokenRow: any = await c.env.DB.prepare(`
      SELECT id, kegiatan_id, role_type, expires_at, used_at, created_at
      FROM certificate_approval_tokens
      WHERE token_hash = ?
    `).bind(tokenHash).first();

    if (!tokenRow) {
      return Errors.notFound(c, 'Link pengesahan tidak ditemukan atau tidak valid');
    }
    if (tokenRow.used_at) {
      return c.json({
        success: false,
        error: { code: 'TOKEN_USED', message: 'Link pengesahan ini sudah digunakan.' }
      }, 410);
    }
    if (isExpiredTimestamp(tokenRow.expires_at)) {
      return c.json({
        success: false,
        error: { code: 'TOKEN_EXPIRED', message: 'Link pengesahan telah kedaluwarsa. Minta link baru kepada admin KKG.' }
      }, 410);
    }

    const roleType = tokenRow.role_type as SignerRoleType;
    const [kegiatan, hadirRes, readyRes, signerRow, defaults, orgProfile] = await Promise.all([
      c.env.DB.prepare(`
        SELECT id, nama_kegiatan, jenis_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi,
               alokasi_jp, narasumber, materi_struktur, approval_status, rejection_note, cert_theme,
               ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
               ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
        FROM kegiatan WHERE id = ?
      `).bind(tokenRow.kegiatan_id).first() as Promise<any>,
      c.env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM absensi WHERE kegiatan_id = ? AND status = 'hadir'`
      ).bind(tokenRow.kegiatan_id).first() as Promise<any>,
      c.env.DB.prepare(`
        SELECT COUNT(*) AS cnt
        FROM absensi a
        JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
        WHERE a.kegiatan_id = ? AND a.status = 'hadir'
          AND length(trim(COALESCE(s.refleksi_konsep, ''))) > 0
          AND length(trim(COALESCE(s.refleksi_tantangan, ''))) > 0
          AND length(trim(COALESCE(s.refleksi_rencana_aksi, ''))) > 0
      `).bind(tokenRow.kegiatan_id).first() as Promise<any>,
      getSignerProfileSafe(c.env.DB, roleType),
      getDefaultSigners(c.env.DB),
      getOrganizationSettings(c.env.DB),
    ]);

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    const materiList = parseMateriListSafe(kegiatan.materi_struktur, kegiatan.alokasi_jp, kegiatan.nama_kegiatan);
    const signerProfile = serializeSignerProfile(roleType, signerRow, defaults);
    const alreadySigned = roleType === 'ketua_kkg'
      ? Boolean(kegiatan.ttd_ketua_at)
      : Boolean(kegiatan.ttd_pengawas_at);

    return successResponse(c, {
      kegiatan,
      materi_list: materiList,
      hadir_count: Number(hadirRes?.cnt || 0),
      ready_reflection_count: Number(readyRes?.cnt || 0),
      role_type: roleType,
      requires_pin: signerProfile.has_pin,
      signer_profile: signerProfile,
      already_signed: alreadySigned,
      expires_at: tokenRow.expires_at,
      organisasi: {
        nama_kkg: orgProfile.nama_kkg,
        gugus: orgProfile.gugus || '',
        kecamatan: orgProfile.kecamatan || '',
        kabupaten: orgProfile.kabupaten || '',
      },
    });
  } catch (e: any) {
    console.error('Get magic approval error:', e);
    return Errors.internal(c);
  }
});

// 2f. POST /approve/:magicToken — eksekusi pengesahan atau penolakan lewat Magic Link WA (+ verifikasi PIN 6-digit)
sertifikat.post('/approve/:magicToken', verifyRateLimit, async (c) => {
  try {
    const rawToken = (c.req.param('magicToken') || '').trim();
    if (!rawToken || rawToken.length > 160) {
      return Errors.notFound(c, 'Link pengesahan tidak valid');
    }

    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }

    const action = body?.action;
    if (action !== 'approve' && action !== 'reject') {
      return Errors.validation(c, 'action wajib berupa approve atau reject');
    }

    const tokenHash = await hashMagicApprovalToken(rawToken);
    let tokenRow: any;
    let hasAttemptTracking = true;
    try {
      tokenRow = await c.env.DB.prepare(`
        SELECT id, kegiatan_id, role_type, expires_at, used_at, failed_attempts, locked_until
        FROM certificate_approval_tokens
        WHERE token_hash = ?
      `).bind(tokenHash).first();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      hasAttemptTracking = false;
      tokenRow = await c.env.DB.prepare(`
        SELECT id, kegiatan_id, role_type, expires_at, used_at
        FROM certificate_approval_tokens
        WHERE token_hash = ?
      `).bind(tokenHash).first();
    }

    if (!tokenRow) {
      return Errors.notFound(c, 'Link pengesahan tidak ditemukan atau tidak valid');
    }
    if (tokenRow.used_at) {
      return c.json({
        success: false,
        error: { code: 'TOKEN_USED', message: 'Link pengesahan ini sudah digunakan.' }
      }, 410);
    }
    if (isExpiredTimestamp(tokenRow.expires_at)) {
      return c.json({
        success: false,
        error: { code: 'TOKEN_EXPIRED', message: 'Link pengesahan telah kedaluwarsa.' }
      }, 410);
    }
    if (hasAttemptTracking && (Number(tokenRow.failed_attempts || 0) >= 5 || (tokenRow.locked_until && !isExpiredTimestamp(tokenRow.locked_until)))) {
      return c.json({
        success: false,
        error: {
          code: 'TOKEN_LOCKED',
          message: 'Link pengesahan dikunci karena terlalu banyak percobaan PIN yang salah. Minta panitia membuat link baru.'
        }
      }, 429);
    }

    const roleType = tokenRow.role_type as SignerRoleType;
    const kegiatanId = Number(tokenRow.kegiatan_id);

    const [kegiatan, signerRow, defaults] = await Promise.all([
      c.env.DB.prepare(`
        SELECT id, nama_kegiatan, tanggal, approval_status, ttd_ketua_at, ttd_pengawas_at
        FROM kegiatan WHERE id = ?
      `).bind(kegiatanId).first() as Promise<any>,
      getSignerProfileSafe(c.env.DB, roleType),
      getDefaultSigners(c.env.DB),
    ]);

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    // Wajib verifikasi PIN 6-digit jika pin_hash aktif pada profil penandatangan
    const storedPinHash = String(signerRow?.pin_hash || '').trim();
    if (storedPinHash) {
      const providedPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      const pinOk = providedPin ? await verifySignerPin(providedPin, storedPinHash) : false;
      if (!pinOk) {
        if (hasAttemptTracking) {
          const nextAttempts = Number(tokenRow.failed_attempts || 0) + 1;
          const shouldLock = nextAttempts >= 5;
          await c.env.DB.prepare(`
            UPDATE certificate_approval_tokens
            SET failed_attempts = failed_attempts + 1,
                used_at = CASE WHEN failed_attempts + 1 >= 5 THEN datetime('now') ELSE used_at END,
                locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN datetime('now', '+24 hours') ELSE locked_until END
            WHERE id = ?
          `).bind(tokenRow.id).run().catch(() => {});
          if (shouldLock) {
            return c.json({
              success: false,
              error: {
                code: 'TOKEN_LOCKED',
                message: 'PIN salah 5 kali. Demi keamanan, link pengesahan ini otomatis dibatalkan. Silakan minta link baru.'
              }
            }, 429);
          }
        }
        return Errors.forbidden(c, 'PIN pengesahan 6 digit tidak valid atau belum diisi');
      }
    }

    if (action === 'reject') {
      const rejectionNote = typeof body?.rejection_note === 'string' ? body.rejection_note.trim() : '';
      if (rejectionNote.length < 5 || rejectionNote.length > 1000) {
        return Errors.validation(c, 'Catatan penolakan/revisi wajib diisi minimal 5 karakter');
      }

      const issuedCheck: any = await c.env.DB.prepare(
        `SELECT COUNT(*) AS cnt FROM sertifikat_presensi WHERE kegiatan_id = ? AND status = 'terbit' AND nomor_sertifikat NOT LIKE 'DRAFT-%'`
      ).bind(kegiatanId).first().catch(() => ({ cnt: 0 }));

      if (
        kegiatan.approval_status === 'disetujui' ||
        (kegiatan.ttd_ketua_at && kegiatan.ttd_pengawas_at) ||
        Number(issuedCheck?.cnt || 0) > 0
      ) {
        return c.json({
          success: false,
          error: { code: 'ALREADY_APPROVED', message: 'Kegiatan sudah disetujui atau memiliki sertifikat resmi terbit.' }
        }, 409);
      }

      const consume = await c.env.DB.prepare(`
        UPDATE certificate_approval_tokens
        SET used_at = datetime('now')
        WHERE id = ? AND used_at IS NULL AND datetime(expires_at) > datetime('now')
      `).bind(tokenRow.id).run();

      if (!consume.meta?.changes) {
        return c.json({
          success: false,
          error: { code: 'TOKEN_USED', message: 'Link pengesahan sudah digunakan atau kedaluwarsa.' }
        }, 409);
      }

      await c.env.DB.prepare(`
        UPDATE kegiatan
        SET approval_status = 'ditolak',
            rejection_note = ?,
            is_locked = 0
        WHERE id = ?
      `).bind(rejectionNote, kegiatanId).run();

      await createAuditLog(c.env.DB, {
        user_id: signerRow?.user_id ?? null,
        action: 'SERTIFIKAT_REJECT',
        entity_type: 'kegiatan',
        entity_id: kegiatanId,
        details: {
          nama_kegiatan: kegiatan.nama_kegiatan,
          rejection_note: rejectionNote,
          role_type: roleType,
          via_magic_link: true,
        },
        ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
        user_agent: c.req.header('user-agent') || undefined,
      });

      return successResponse(c, {
        kegiatan_id: kegiatanId,
        action: 'reject',
        approval_status: 'ditolak',
        rejection_note: rejectionNote,
      }, 'Pengesahan ditolak dan dikembalikan untuk revisi.');
    }

    // action === 'approve'
    if (body?.ttd_nama !== undefined && typeof body.ttd_nama !== 'string') {
      return Errors.validation(c, 'Format nama penanda tangan tidak valid');
    }
    if (body?.ttd_nip !== undefined && body.ttd_nip !== null && typeof body.ttd_nip !== 'string') {
      return Errors.validation(c, 'Format NIP penanda tangan tidak valid');
    }

    if ((roleType === 'ketua_kkg' && kegiatan.ttd_ketua_at) || (roleType === 'pengawas' && kegiatan.ttd_pengawas_at)) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_SIGNED', message: 'Pengesahan untuk peran ini sudah dibubuhkan sebelumnya.' }
      }, 409);
    }

    const fallbackSigner = roleType === 'ketua_kkg' ? defaults.ketua : defaults.pengawas;
    const signerNama = (
      body?.ttd_nama?.trim() ||
      (signerRow?.nama_gelar && String(signerRow.nama_gelar).trim()) ||
      fallbackSigner.nama ||
      ''
    ).slice(0, 150);
    const signerNip = (
      body?.ttd_nip?.trim() ||
      (signerRow?.nip && String(signerRow.nip).trim()) ||
      fallbackSigner.nip ||
      ''
    ).slice(0, 50) || null;

    if (!signerNama) {
      return Errors.validation(c, 'Nama penandatangan wajib diisi');
    }

    const consume = await c.env.DB.prepare(`
      UPDATE certificate_approval_tokens
      SET used_at = datetime('now')
      WHERE id = ? AND used_at IS NULL AND datetime(expires_at) > datetime('now')
    `).bind(tokenRow.id).run();

    if (!consume.meta?.changes) {
      return c.json({
        success: false,
        error: { code: 'TOKEN_USED', message: 'Link pengesahan sudah digunakan atau kedaluwarsa.' }
      }, 409);
    }

    let signRes: any;
    if (roleType === 'ketua_kkg') {
      signRes = await c.env.DB.prepare(`
        UPDATE kegiatan
        SET ttd_ketua_nama = ?,
            ttd_ketua_nip = ?,
            ttd_ketua_at = datetime('now'),
            ttd_ketua_by = ?,
            is_locked = 1,
            rejection_note = NULL,
            approval_status = CASE WHEN ttd_pengawas_at IS NOT NULL THEN 'disetujui' ELSE 'menunggu_ttd_pengawas' END
        WHERE id = ? AND ttd_ketua_at IS NULL
      `).bind(signerNama, signerNip, signerRow?.user_id ?? null, kegiatanId).run();
    } else {
      signRes = await c.env.DB.prepare(`
        UPDATE kegiatan
        SET ttd_pengawas_nama = ?,
            ttd_pengawas_nip = ?,
            ttd_pengawas_at = datetime('now'),
            ttd_pengawas_by = ?,
            is_locked = 1,
            rejection_note = NULL,
            approval_status = CASE WHEN ttd_ketua_at IS NOT NULL THEN 'disetujui' ELSE 'menunggu_ttd_ketua' END
        WHERE id = ? AND ttd_pengawas_at IS NULL
      `).bind(signerNama, signerNip, signerRow?.user_id ?? null, kegiatanId).run();
    }

    if (!signRes.meta?.changes) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_SIGNED', message: 'Pengesahan sudah dibubuhkan sebelumnya.' }
      }, 409);
    }

    const issuedCount = await issueForActivity(c.env.DB, kegiatanId, c.env);

    await createAuditLog(c.env.DB, {
      user_id: signerRow?.user_id ?? null,
      action: roleType === 'ketua_kkg' ? 'SERTIFIKAT_SIGN_KETUA' : 'SERTIFIKAT_SIGN_PENGAWAS',
      entity_type: 'kegiatan',
      entity_id: kegiatanId,
      details: {
        nama_kegiatan: kegiatan.nama_kegiatan,
        signer_nama: signerNama,
        signer_nip: signerNip,
        sertifikat_issued: issuedCount,
        via_magic_link: true,
      },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      kegiatan_id: kegiatanId,
      action: 'approve',
      role_type: roleType,
      signer_nama: signerNama,
      signed_at: new Date().toISOString(),
      sertifikat_issued: issuedCount,
    }, issuedCount > 0
      ? `Pengesahan berhasil & ${issuedCount} sertifikat resmi telah diterbitkan!`
      : 'Pengesahan berhasil dibubuhkan.');
  } catch (e: any) {
    console.error('Submit magic approval error:', e);
    return Errors.internal(c);
  }
});

// 3. Tanda Tangan Digital Ketua KKG (Kunci Presensi + PIN opsional)
sertifikat.post('/kegiatan/:id/sign-ketua', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (!hasPermission(userRole, PERMISSIONS.SERTIFIKAT_SIGN_KETUA) && !isStrictAdminRole(userRole)) {
      return Errors.forbidden(c, 'Hanya Ketua KKG atau Administrator yang berwenang menandatangani sebagai Pelaksana');
    }

    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    let body: any = {};
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }
    if (body?.ttd_nama !== undefined && typeof body.ttd_nama !== 'string') {
      return Errors.validation(c, 'Format nama penanda tangan tidak valid');
    }
    if (body?.ttd_nip !== undefined && body.ttd_nip !== null && typeof body.ttd_nip !== 'string') {
      return Errors.validation(c, 'Format NIP penanda tangan tidak valid');
    }

    const [defaultSigners, signerProfile] = await Promise.all([
      getDefaultSigners(c.env.DB),
      getSignerProfileSafe(c.env.DB, 'ketua_kkg'),
    ]);

    const storedPinHash = String(signerProfile?.pin_hash || '').trim();
    if (storedPinHash) {
      const providedPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      const pinOk = providedPin ? await verifySignerPin(providedPin, storedPinHash) : false;
      if (!pinOk) {
        return Errors.forbidden(c, 'PIN pengesahan 6 digit Ketua KKG wajib diisi dan harus sesuai');
      }
    }

    const signerNama = (
      body?.ttd_nama?.trim() ||
      (signerProfile?.nama_gelar && String(signerProfile.nama_gelar).trim()) ||
      defaultSigners.ketua.nama ||
      ''
    ).slice(0, 150);
    const signerNip = (
      body?.ttd_nip?.trim() ||
      (signerProfile?.nip && String(signerProfile.nip).trim()) ||
      defaultSigners.ketua.nip ||
      ''
    ).slice(0, 50) || null;

    if (!signerNama) {
      return Errors.validation(c, 'Nama Ketua KKG belum diatur pada Pengaturan Organisasi');
    }

    const kegiatan: any = await c.env.DB.prepare(`
      SELECT id, nama_kegiatan, tanggal, nomor_surat_prefix, ttd_ketua_at, ttd_pengawas_at, ttd_pengawas_by FROM kegiatan WHERE id = ?
    `).bind(kegiatanId).first().catch(async () =>
      c.env.DB.prepare(`SELECT id, nama_kegiatan, tanggal, nomor_surat_prefix, ttd_ketua_at, ttd_pengawas_at FROM kegiatan WHERE id = ?`).bind(kegiatanId).first()
    );

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }
    if (kegiatan.ttd_ketua_at) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_SIGNED', message: 'Tanda tangan Ketua KKG sudah dibubuhkan dan tidak dapat ditimpa ulang.' }
      }, 409);
    }
    // Separation of Duties: same user account cannot sign both Ketua KKG and Pengawas Pembina on the same activity
    if (kegiatan.ttd_pengawas_by && Number(kegiatan.ttd_pengawas_by) === Number(user.id)) {
      return Errors.forbidden(
        c,
        'Pemisahan wewenang (Separation of Duties): akun yang telah menandatangani sebagai Pengawas Pembina tidak dapat merangkap tanda tangan Ketua KKG pada kegiatan yang sama.'
      );
    }

    let signRes: any;
    try {
      signRes = await c.env.DB.prepare(`
        UPDATE kegiatan
        SET ttd_ketua_nama = ?,
            ttd_ketua_nip = ?,
            ttd_ketua_at = datetime('now'),
            ttd_ketua_by = ?,
            is_locked = 1,
            rejection_note = NULL,
            approval_status = CASE WHEN ttd_pengawas_at IS NOT NULL THEN 'disetujui' ELSE 'menunggu_ttd_pengawas' END
        WHERE id = ? AND ttd_ketua_at IS NULL
      `).bind(signerNama, signerNip, user.id, kegiatanId).run();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      signRes = await c.env.DB.prepare(`
        UPDATE kegiatan
        SET ttd_ketua_nama = ?,
            ttd_ketua_nip = ?,
            ttd_ketua_at = datetime('now'),
            is_locked = 1
        WHERE id = ? AND ttd_ketua_at IS NULL
      `).bind(signerNama, signerNip, kegiatanId).run();
    }

    if (!signRes.meta?.changes) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_SIGNED', message: 'Tanda tangan Ketua KKG sudah dibubuhkan sebelumnya.' }
      }, 409);
    }

    const issuedCount = await issueForActivity(c.env.DB, kegiatanId, c.env);

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_SIGN_KETUA',
      entity_type: 'kegiatan',
      entity_id: kegiatanId,
      details: {
        nama_kegiatan: kegiatan.nama_kegiatan,
        signer_nama: signerNama,
        signer_nip: signerNip,
        sertifikat_issued: issuedCount,
      },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      kegiatan_id: kegiatanId,
      ttd_ketua_nama: signerNama,
      ttd_ketua_at: new Date().toISOString(),
      approval_status: kegiatan.ttd_pengawas_at ? 'disetujui' : 'menunggu_ttd_pengawas',
      sertifikat_issued: issuedCount
    }, issuedCount > 0
      ? `Presensi dikunci, TTD Ketua KKG dibubuhkan & ${issuedCount} sertifikat resmi diterbitkan!`
      : 'Presensi berhasil dikunci & Tanda tangan Ketua KKG berhasil dibubuhkan!');
  } catch (e: any) {
    console.error('Sign ketua error:', e);
    return Errors.internal(c);
  }
});

// 4. Tanda Tangan Digital Pengawas Pembina (Pengesahan Resmi + PIN opsional)
sertifikat.post('/kegiatan/:id/sign-pengawas', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (userRole !== 'pengawas' || !hasPermission(userRole, PERMISSIONS.SERTIFIKAT_SIGN_PENGAWAS)) {
      return Errors.forbidden(c, 'Pemisahan wewenang (SoD): Hanya akun Pengawas Pembina Sekolah yang berwenang membubuhkan pengesahan Pengawas pada sertifikat.');
    }

    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    let body: any = {};
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }
    if (body?.ttd_nama !== undefined && typeof body.ttd_nama !== 'string') {
      return Errors.validation(c, 'Format nama penanda tangan tidak valid');
    }
    if (body?.ttd_nip !== undefined && body.ttd_nip !== null && typeof body.ttd_nip !== 'string') {
      return Errors.validation(c, 'Format NIP penanda tangan tidak valid');
    }

    const [defaultSigners, signerProfile] = await Promise.all([
      getDefaultSigners(c.env.DB),
      getSignerProfileSafe(c.env.DB, 'pengawas'),
    ]);

    const storedPinHash = String(signerProfile?.pin_hash || '').trim();
    if (storedPinHash) {
      const providedPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      const pinOk = providedPin ? await verifySignerPin(providedPin, storedPinHash) : false;
      if (!pinOk) {
        return Errors.forbidden(c, 'PIN pengesahan 6 digit Pengawas Pembina wajib diisi dan harus sesuai');
      }
    }

    const signerNama = (
      body?.ttd_nama?.trim() ||
      (signerProfile?.nama_gelar && String(signerProfile.nama_gelar).trim()) ||
      defaultSigners.pengawas.nama ||
      ''
    ).slice(0, 150);
    const signerNip = (
      body?.ttd_nip?.trim() ||
      (signerProfile?.nip && String(signerProfile.nip).trim()) ||
      defaultSigners.pengawas.nip ||
      ''
    ).slice(0, 50) || null;

    if (!signerNama) {
      return Errors.validation(c, 'Nama Pengawas Pembina belum diatur pada Pengaturan Organisasi');
    }

    const kegiatan: any = await c.env.DB.prepare(`
      SELECT id, nama_kegiatan, tanggal, nomor_surat_prefix, ttd_ketua_at, ttd_ketua_by, ttd_pengawas_at FROM kegiatan WHERE id = ?
    `).bind(kegiatanId).first().catch(async () =>
      c.env.DB.prepare(`SELECT id, nama_kegiatan, tanggal, nomor_surat_prefix, ttd_ketua_at, ttd_pengawas_at FROM kegiatan WHERE id = ?`).bind(kegiatanId).first()
    );

    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }
    if (kegiatan.ttd_pengawas_at) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_SIGNED', message: 'Pengesahan Pengawas Pembina sudah dibubuhkan dan tidak dapat ditimpa ulang.' }
      }, 409);
    }
    // Separation of Duties: same user account cannot sign both Ketua KKG and Pengawas Pembina on the same activity
    if (kegiatan.ttd_ketua_by && Number(kegiatan.ttd_ketua_by) === Number(user.id)) {
      return Errors.forbidden(
        c,
        'Pemisahan wewenang (Separation of Duties): akun yang telah menandatangani sebagai Ketua KKG tidak dapat merangkap pengesahan Pengawas Pembina pada kegiatan yang sama.'
      );
    }

    let signRes: any;
    try {
      signRes = await c.env.DB.prepare(`
        UPDATE kegiatan
        SET ttd_pengawas_nama = ?,
            ttd_pengawas_nip = ?,
            ttd_pengawas_at = datetime('now'),
            ttd_pengawas_by = ?,
            is_locked = 1,
            rejection_note = NULL,
            approval_status = CASE WHEN ttd_ketua_at IS NOT NULL THEN 'disetujui' ELSE 'menunggu_ttd_ketua' END
        WHERE id = ? AND ttd_pengawas_at IS NULL
      `).bind(signerNama, signerNip, user.id, kegiatanId).run();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      signRes = await c.env.DB.prepare(`
        UPDATE kegiatan
        SET ttd_pengawas_nama = ?,
            ttd_pengawas_nip = ?,
            ttd_pengawas_at = datetime('now'),
            is_locked = 1
        WHERE id = ? AND ttd_pengawas_at IS NULL
      `).bind(signerNama, signerNip, kegiatanId).run();
    }

    if (!signRes.meta?.changes) {
      return c.json({
        success: false,
        error: { code: 'ALREADY_SIGNED', message: 'Pengesahan Pengawas Pembina sudah dibubuhkan sebelumnya.' }
      }, 409);
    }

    const issuedCount = await issueForActivity(c.env.DB, kegiatanId, c.env);

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_SIGN_PENGAWAS',
      entity_type: 'kegiatan',
      entity_id: kegiatanId,
      details: {
        nama_kegiatan: kegiatan.nama_kegiatan,
        signer_nama: signerNama,
        signer_nip: signerNip,
        sertifikat_issued: issuedCount,
      },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      kegiatan_id: kegiatanId,
      ttd_pengawas_nama: signerNama,
      ttd_pengawas_at: new Date().toISOString(),
      approval_status: kegiatan.ttd_ketua_at ? 'disetujui' : 'menunggu_ttd_ketua',
      sertifikat_issued: issuedCount
    }, `Sertifikat resmi berhasil disahkan oleh Pengawas! (${issuedCount} sertifikat aktif diterbitkan)`);
  } catch (e: any) {
    console.error('Sign pengawas error:', e);
    return Errors.internal(c);
  }
});

// 4b. Sinkronkan / Terbitkan Sertifikat Tertunda (idempotent batch recovery)
sertifikat.post('/kegiatan/:id/issue-pending', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (!['super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas'].includes(userRole)) {
      return Errors.forbidden(c, 'Anda tidak memiliki izin menerbitkan sertifikat tertunda');
    }

    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    const kegiatan: any = await c.env.DB.prepare(
      `SELECT id, nama_kegiatan FROM kegiatan WHERE id = ?`
    ).bind(kegiatanId).first();
    if (!kegiatan) {
      return Errors.notFound(c, 'Kegiatan');
    }

    const issuedCount = await issueForActivity(c.env.DB, kegiatanId, c.env);

    return successResponse(c, {
      kegiatan_id: kegiatanId,
      sertifikat_issued: issuedCount,
    }, issuedCount > 0
      ? `${issuedCount} sertifikat tertunda berhasil diterbitkan.`
      : 'Tidak ada sertifikat tertunda yang perlu diterbitkan.');
  } catch (e: any) {
    console.error('Issue pending error:', e);
    return Errors.internal(c);
  }
});

// =============================================================
// C. Portofolio, Detail Immutable + Kriptografi, Verifikasi Publik & Rekap
// =============================================================

// 5. Portofolio Sertifikat Saya (Guru)
sertifikat.get('/saya', requireSession, async (c) => {
  try {
    const user = c.get('user');

    const results = await c.env.DB.prepare(`
       SELECT s.id, s.nomor_sertifikat, s.token_hash, s.status, s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
             s.created_at as diterbitkan_at,
             k.id as kegiatan_id, k.nama_kegiatan, k.tanggal, k.tempat, k.alokasi_jp, k.narasumber,
             k.ttd_ketua_nama, k.ttd_ketua_nip, k.ttd_ketua_at,
             k.ttd_pengawas_nama, k.ttd_pengawas_nip, k.ttd_pengawas_at
       FROM sertifikat_presensi s
       JOIN kegiatan k ON s.kegiatan_id = k.id
       JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
       WHERE s.user_id = ? AND ${READY_CERTIFICATE_SQL}
      ORDER BY k.tanggal DESC
    `).bind(user.id).all();

    const presensiRows = (results.results || []).map((r: any) => ({ ...r, source: 'presensi' }));
    let manualRows: any[] = [];
    try {
      const mRes = await c.env.DB.prepare(`
        SELECT id, source_type as source, kegiatan_id, program_id, nomor_sertifikat, token_hash, status,
               issued_at as diterbitkan_at, recipient_role,
               judul_kegiatan as nama_kegiatan, jenis_kegiatan,
               tanggal_mulai as tanggal, tempat, alokasi_jp, narasumber,
               ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
               ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
        FROM sertifikat_manual
        WHERE user_id = ? AND status = 'terbit'
        ORDER BY tanggal_mulai DESC
      `).bind(user.id).all();
      manualRows = mRes.results || [];
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
    }

    const merged = [...presensiRows, ...manualRows].sort((a: any, b: any) =>
      String(b.tanggal || '').localeCompare(String(a.tanggal || ''))
    );

    return successResponse(c, merged);
  } catch (e: any) {
    console.error('Get user certificates error:', e);
    return Errors.internal(c);
  }
});

// 6. Detail Dokumen Sertifikat Lengkap (Immutable Snapshot + Verifikasi HMAC-SHA256)
sertifikat.get('/detail/:token', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);
    const token = (c.req.param('token') || '').trim();
    if (!token) {
      return Errors.validation(c, 'Token sertifikat tidak valid');
    }

    let row: any;
    try {
      row = await c.env.DB.prepare(`
        SELECT s.id, s.user_id, s.kegiatan_id, s.nomor_sertifikat, s.token_hash, s.status,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi, s.created_at,
               s.issued_at, s.snapshot_json, s.payload_sha256, s.digital_sig, s.recipient_role,
               u.nama as nama_guru, u.nip as nip_guru, u.sekolah as sekolah_guru, u.mata_pelajaran,
               k.nama_kegiatan, k.jenis_kegiatan, k.tanggal, k.tempat, k.alokasi_jp, k.narasumber, k.materi_struktur, k.cert_theme,
               k.ttd_ketua_nama, k.ttd_ketua_nip, k.ttd_ketua_at,
               k.ttd_pengawas_nama, k.ttd_pengawas_nip, k.ttd_pengawas_at,
               a.status as attendance_status
        FROM sertifikat_presensi s
        JOIN users u ON s.user_id = u.id
        JOIN kegiatan k ON s.kegiatan_id = k.id
        LEFT JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
        WHERE s.token_hash = ?
      `).bind(token).first();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      row = await c.env.DB.prepare(`
        SELECT s.id, s.user_id, s.kegiatan_id, s.nomor_sertifikat, s.token_hash, s.status,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi, s.created_at,
               u.nama as nama_guru, u.nip as nip_guru, u.sekolah as sekolah_guru, u.mata_pelajaran,
               k.nama_kegiatan, k.tanggal, k.tempat, k.alokasi_jp, k.narasumber, k.materi_struktur,
               k.ttd_ketua_nama, k.ttd_ketua_nip, k.ttd_ketua_at,
               k.ttd_pengawas_nama, k.ttd_pengawas_nip, k.ttd_pengawas_at,
               a.status as attendance_status
        FROM sertifikat_presensi s
        JOIN users u ON s.user_id = u.id
        JOIN kegiatan k ON s.kegiatan_id = k.id
        LEFT JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
        WHERE s.token_hash = ?
      `).bind(token).first();
    }

    let isManualRow = false;
    if (!row) {
      try {
        const mRow: any = await c.env.DB.prepare(`
          SELECT id, source_type, user_id, kegiatan_id, program_id, nomor_sertifikat, token_hash, status,
                 created_at, issued_at, snapshot_json, payload_sha256, digital_sig, recipient_role,
                 recipient_name as nama_guru, recipient_nip as nip_guru, recipient_school as sekolah_guru,
                 recipient_mapel as mata_pelajaran, judul_kegiatan as nama_kegiatan, jenis_kegiatan,
                 tanggal_mulai as tanggal, tanggal_selesai, tempat, alokasi_jp, narasumber, materi_struktur, cert_theme,
                 ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
                 ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
          FROM sertifikat_manual
          WHERE token_hash = ?
        `).bind(token).first();
        if (mRow) {
          row = mRow;
          isManualRow = true;
        }
      } catch (err) {
        if (!isMissingSchemaError(err)) throw err;
      }
    }

    if (!row) {
      return Errors.notFound(c, 'Sertifikat tidak ditemukan');
    }

    const canViewAll = hasPermission(userRole, PERMISSIONS.SERTIFIKAT_VIEW_ALL) || isStrictAdminRole(userRole);
    if (Number(row.user_id) !== Number(user.id) && !canViewAll) {
      return Errors.forbidden(c, 'Anda tidak memiliki akses ke dokumen sertifikat ini');
    }

    const isValid = isManualRow
      ? Boolean(row.status === 'terbit' && row.nomor_sertifikat)
      : Boolean(
          row.status === 'terbit' &&
          row.ttd_ketua_at &&
          row.ttd_pengawas_at &&
          row.nomor_sertifikat &&
          !row.nomor_sertifikat.startsWith('DRAFT-') &&
          hasCompleteReflections(row) &&
          row.attendance_status === 'hadir'
        );

    if (!isValid) {
      return Errors.forbidden(c, row.status === 'revoked'
        ? 'Sertifikat ini telah dicabut dan tidak dapat dicetak.'
        : 'Sertifikat belum sah/terbit lengkap sehingga belum dapat dicetak.');
    }

    const snapshot = tryParseSnapshot(row.snapshot_json);
    const cryptoVerified = row.snapshot_json
      ? await verifyCertificateSignature(
          row.snapshot_json,
          row.payload_sha256,
          row.digital_sig,
          resolveCertSigningSecret(c.env)
        )
      : false;

    const effectiveAlokasiJp = Math.max(
      1,
      Math.round(Number(snapshot?.kegiatan?.alokasi_jp ?? row.alokasi_jp) || 4)
    );
    const effectiveNamaKegiatan = snapshot?.kegiatan?.nama_kegiatan || row.nama_kegiatan;

    let parsedMateri: Array<{ materi: string; narasumber?: string; jp: number }> = [];
    if (Array.isArray(snapshot?.kegiatan?.materi_list) && snapshot.kegiatan.materi_list.length > 0) {
      parsedMateri = snapshot.kegiatan.materi_list
        .filter((item: any) => item && typeof item.materi === 'string' && item.materi.trim())
        .map((item: any) => ({
          materi: item.materi.trim(),
          ...(typeof item.narasumber === 'string' && item.narasumber.trim()
            ? { narasumber: item.narasumber.trim() }
            : {}),
          jp: Math.max(1, Math.round(Number(item.jp) || 1)),
        }));
    }
    if (parsedMateri.length === 0) {
      parsedMateri = parseMateriListSafe(row.materi_struktur, effectiveAlokasiJp, effectiveNamaKegiatan);
    }

    const [profile, signerProfiles] = await Promise.all([
      getOrganizationSettings(c.env.DB),
      getAllSignerProfilesSafe(c.env.DB),
    ]);

    const verifyUrl = buildSafeVerifyUrl(c.req.url, c.req.header('x-forwarded-proto'), profile.app_url, row.token_hash);
    let qrSvgDataUri = '';
    try {
      const qrSvg = await generateQRCodeSVG(verifyUrl);
      qrSvgDataUri = `data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`;
    } catch (_) {}

    const encodedToken = encodeURIComponent(row.token_hash);
    const hasKetuaTtd = Boolean(
      snapshot?.signers?.ketua?.signature_r2_key ||
      snapshot?.signers?.ketua?.has_signature ||
      signerProfiles.ketua_kkg?.signature_r2_key
    );
    const hasKetuaStamp = Boolean(
      snapshot?.signers?.ketua?.stamp_r2_key ||
      snapshot?.signers?.ketua?.has_stamp ||
      signerProfiles.ketua_kkg?.stamp_r2_key
    );
    const hasPengawasTtd = Boolean(
      snapshot?.signers?.pengawas?.signature_r2_key ||
      snapshot?.signers?.pengawas?.has_signature ||
      signerProfiles.pengawas?.signature_r2_key
    );

    const {
      attendance_status: _att,
      snapshot_json: _snap,
      digital_sig: _sig,
      ...safeRow
    } = row;

    return successResponse(c, {
      ...safeRow,
      nomor_sertifikat: snapshot?.nomor_sertifikat || row.nomor_sertifikat,
      issued_at: snapshot?.issued_at || row.issued_at || row.created_at,
      nama_guru: snapshot?.recipient?.nama || row.nama_guru,
      nip_guru: snapshot?.recipient?.nip ?? row.nip_guru,
      sekolah_guru: snapshot?.recipient?.sekolah ?? row.sekolah_guru,
      mata_pelajaran: snapshot?.recipient?.mata_pelajaran ?? row.mata_pelajaran,
      recipient_role: snapshot?.recipient?.role || row.recipient_role || 'PESERTA AKTIF',
      nama_kegiatan: effectiveNamaKegiatan,
      jenis_kegiatan: snapshot?.kegiatan?.jenis_kegiatan || row.jenis_kegiatan || 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)',
      tanggal: snapshot?.kegiatan?.tanggal || row.tanggal,
      tempat: snapshot?.kegiatan?.tempat ?? row.tempat,
      alokasi_jp: effectiveAlokasiJp,
      narasumber: snapshot?.kegiatan?.narasumber ?? row.narasumber,
      cert_theme: snapshot?.kegiatan?.cert_theme || row.cert_theme || 'classic_navy',
      ttd_ketua_nama: snapshot?.signers?.ketua?.nama || row.ttd_ketua_nama,
      ttd_ketua_nip: snapshot?.signers?.ketua?.nip ?? row.ttd_ketua_nip,
      ttd_ketua_at: snapshot?.signers?.ketua?.at || row.ttd_ketua_at,
      ttd_pengawas_nama: snapshot?.signers?.pengawas?.nama || row.ttd_pengawas_nama,
      ttd_pengawas_nip: snapshot?.signers?.pengawas?.nip ?? row.ttd_pengawas_nip,
      ttd_pengawas_at: snapshot?.signers?.pengawas?.at || row.ttd_pengawas_at,
      pengawas_instansi: snapshot?.signers?.pengawas?.instansi || snapshot?.org?.pengawas_instansi || row.pengawas_instansi || signerProfiles.pengawas?.instansi || profile.pengawas_instansi || 'Pengawas SD Pembina',
      org: snapshot?.org || {
        nama_kkg: profile.nama_kkg,
        kabupaten: profile.kabupaten,
        kecamatan: profile.kecamatan,
        gugus: profile.gugus,
        alamat_sekretariat: profile.alamat_sekretariat,
        logo_url: profile.logo_url,
      },
      materi_list: parsedMateri,
      payload_sha256: row.payload_sha256 || null,
      crypto_verified: cryptoVerified,
      assets: {
        ketua_ttd: hasKetuaTtd ? `/api/sertifikat/asset/${encodedToken}/ketua_ttd` : null,
        ketua_stamp: hasKetuaStamp ? `/api/sertifikat/asset/${encodedToken}/ketua_stamp` : null,
        pengawas_ttd: hasPengawasTtd ? `/api/sertifikat/asset/${encodedToken}/pengawas_ttd` : null,
      },
      verify_url: verifyUrl,
      qr_svg_data_uri: qrSvgDataUri,
      is_valid: true,
    });
  } catch (e: any) {
    console.error('Get certificate detail error:', e);
    return Errors.internal(c);
  }
});

// 7. Mesin Verifikasi Publik (Public Trust Engine + Snapshot + HMAC-SHA256)
async function handleVerifyCertificate(c: any, rawQuery: string) {
  try {
    const token = rawQuery.trim();
    if (!token || token.length > 160) {
      return successResponse(c, {
        valid: false,
        status: 'not_found',
        message: 'Nomor registrasi atau token sertifikat tidak valid.'
      });
    }

    let row: any;
    try {
      row = await c.env.DB.prepare(`
        SELECT s.nomor_sertifikat, s.token_hash, s.created_at, s.status,
               s.issued_at, s.snapshot_json, s.payload_sha256, s.digital_sig,
               s.revoked_at, s.revoked_reason, s.recipient_role,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
               u.nama as nama_guru, u.nip as nip_guru, u.sekolah as sekolah_guru,
               k.nama_kegiatan, k.jenis_kegiatan, k.tanggal, k.tempat, k.alokasi_jp, k.narasumber,
               k.ttd_ketua_nama, k.ttd_ketua_nip, k.ttd_ketua_at,
               k.ttd_pengawas_nama, k.ttd_pengawas_nip, k.ttd_pengawas_at,
               a.status as attendance_status
        FROM sertifikat_presensi s
        JOIN users u ON s.user_id = u.id
        JOIN kegiatan k ON s.kegiatan_id = k.id
        LEFT JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
        WHERE s.token_hash = ? OR s.nomor_sertifikat = ?
      `).bind(token, token).first();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      row = await c.env.DB.prepare(`
        SELECT s.nomor_sertifikat, s.token_hash, s.created_at, s.status,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
               u.nama as nama_guru, u.nip as nip_guru, u.sekolah as sekolah_guru,
               k.nama_kegiatan, k.tanggal, k.tempat, k.alokasi_jp, k.narasumber,
               k.ttd_ketua_nama, k.ttd_ketua_nip, k.ttd_ketua_at,
               k.ttd_pengawas_nama, k.ttd_pengawas_nip, k.ttd_pengawas_at,
               a.status as attendance_status
        FROM sertifikat_presensi s
        JOIN users u ON s.user_id = u.id
        JOIN kegiatan k ON s.kegiatan_id = k.id
        LEFT JOIN absensi a ON a.kegiatan_id = s.kegiatan_id AND a.user_id = s.user_id
        WHERE s.token_hash = ? OR s.nomor_sertifikat = ?
      `).bind(token, token).first();
    }

    let isManualVerify = false;
    if (!row) {
      try {
        const mRow: any = await c.env.DB.prepare(`
          SELECT nomor_sertifikat, token_hash, created_at, status,
                 issued_at, snapshot_json, payload_sha256, digital_sig,
                 revoked_at, revoked_reason, recipient_role,
                 recipient_name as nama_guru, recipient_nip as nip_guru, recipient_school as sekolah_guru,
                 judul_kegiatan as nama_kegiatan, jenis_kegiatan, tanggal_mulai as tanggal, tempat, alokasi_jp, narasumber,
                 ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
                 ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
          FROM sertifikat_manual
          WHERE token_hash = ? OR nomor_sertifikat = ?
        `).bind(token, token).first();
        if (mRow) {
          row = mRow;
          isManualVerify = true;
        }
      } catch (err) {
        if (!isMissingSchemaError(err)) throw err;
      }
    }

    if (row && row.status === 'revoked') {
      return successResponse(c, {
        valid: false,
        status: 'revoked',
        message: 'Sertifikat ini telah DICABUT secara resmi dan tidak lagi berlaku.',
        nomor_sertifikat: row.nomor_sertifikat || null,
        revoked_at: row.revoked_at || null,
        revoked_reason: row.revoked_reason || null,
      });
    }

    const isVerifiedReady = isManualVerify
      ? Boolean(row && row.status === 'terbit' && row.nomor_sertifikat)
      : Boolean(
          row && row.status === 'terbit' && row.nomor_sertifikat && !row.nomor_sertifikat.startsWith('DRAFT-') &&
          hasCompleteReflections(row) && row.ttd_ketua_at && row.ttd_pengawas_at && row.attendance_status === 'hadir'
        );

    if (!isVerifiedReady) {
      return successResponse(c, {
        valid: false,
        status: 'not_found',
        message: 'Nomor atau token sertifikat tidak terdaftar atau belum disahkan resmi.'
      });
    }

    const snapshot = tryParseSnapshot(row.snapshot_json);
    const cryptoVerified = row.snapshot_json
      ? await verifyCertificateSignature(
          row.snapshot_json,
          row.payload_sha256,
          row.digital_sig,
          resolveCertSigningSecret(c.env)
        )
      : false;
    const fingerprint = typeof row.payload_sha256 === 'string' && row.payload_sha256.trim()
      ? row.payload_sha256.trim().slice(0, 16)
      : null;

    const profile = await getOrganizationSettings(c.env.DB);
    const orgName = (snapshot?.org?.nama_kkg || profile.nama_kkg || 'KKG').toUpperCase();

    return successResponse(c, {
      valid: true,
      status: 'valid',
      crypto_verified: cryptoVerified,
      fingerprint,
      message: `DOKUMEN RESMI TERVERIFIKASI & TERDAFTAR DI DATABASE ${orgName}`,
      sertifikat: {
        nomor_sertifikat: snapshot?.nomor_sertifikat || row.nomor_sertifikat,
        nama_peserta: snapshot?.recipient?.nama || row.nama_guru,
        nip_peserta: maskNip(snapshot?.recipient?.nip ?? row.nip_guru),
        unit_kerja: (snapshot?.recipient?.sekolah || row.sekolah_guru) || '-',
        recipient_role: snapshot?.recipient?.role || row.recipient_role || 'PESERTA AKTIF',
        nama_kegiatan: snapshot?.kegiatan?.nama_kegiatan || row.nama_kegiatan,
        jenis_kegiatan: snapshot?.kegiatan?.jenis_kegiatan || row.jenis_kegiatan || 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)',
        tanggal: snapshot?.kegiatan?.tanggal || row.tanggal,
        alokasi_jp: Math.max(1, Math.round(Number(snapshot?.kegiatan?.alokasi_jp ?? row.alokasi_jp) || 4)),
        narasumber: (snapshot?.kegiatan?.narasumber || row.narasumber) || 'Tim Pengembang KKG',
        crypto_verified: cryptoVerified,
        fingerprint,
        disahkan_oleh: {
          ketua_kkg: {
            nama: snapshot?.signers?.ketua?.nama || row.ttd_ketua_nama,
            nip: maskNip(snapshot?.signers?.ketua?.nip ?? row.ttd_ketua_nip),
            waktu_ttd: snapshot?.signers?.ketua?.at || row.ttd_ketua_at
          },
          pengawas_pembina: {
            nama: snapshot?.signers?.pengawas?.nama || row.ttd_pengawas_nama,
            nip: maskNip(snapshot?.signers?.pengawas?.nip ?? row.ttd_pengawas_nip),
            waktu_ttd: snapshot?.signers?.pengawas?.at || row.ttd_pengawas_at
          }
        }
      }
    });
  } catch (e: any) {
    console.error('Verify certificate error:', e);
    return Errors.internal(c);
  }
}

sertifikat.get('/verify', verifyRateLimit, async (c) => {
  const q = c.req.query('q') || c.req.query('token') || '';
  return handleVerifyCertificate(c, q);
});

sertifikat.get('/verify/:token', verifyRateLimit, async (c) => {
  let raw = c.req.param('token') || '';
  try { raw = decodeURIComponent(raw); } catch (_) {}
  return handleVerifyCertificate(c, raw);
});

// 8. Rekap Semua Sertifikat per Kegiatan (Admin / Pengawas / Ketua KKG / Operator)
sertifikat.get('/kegiatan/:id/list', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (!hasPermission(userRole, PERMISSIONS.SERTIFIKAT_VIEW_ALL) && !isStrictAdminRole(userRole)) {
      return Errors.forbidden(c, 'Hanya Pengawas atau Administrator yang dapat melihat rekap seluruh sertifikat kegiatan');
    }

    const kegiatanId = parsePositiveId(c.req.param('id'));
    if (!kegiatanId) {
      return Errors.validation(c, 'ID kegiatan tidak valid');
    }

    let results: any;
    try {
      results = await c.env.DB.prepare(`
        SELECT s.id, s.nomor_sertifikat, s.token_hash, s.status, s.created_at,
               s.issued_at, s.payload_sha256, s.revoked_at, s.revoked_reason, s.recipient_role,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
               u.nama as nama_guru, u.nip, u.sekolah
        FROM sertifikat_presensi s
        JOIN users u ON s.user_id = u.id
        WHERE s.kegiatan_id = ?
        ORDER BY s.id ASC
      `).bind(kegiatanId).all();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      results = await c.env.DB.prepare(`
        SELECT s.id, s.nomor_sertifikat, s.token_hash, s.status, s.created_at,
               s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi,
               u.nama as nama_guru, u.nip, u.sekolah
        FROM sertifikat_presensi s
        JOIN users u ON s.user_id = u.id
        WHERE s.kegiatan_id = ?
        ORDER BY s.id ASC
      `).bind(kegiatanId).all();
    }

    const presensiRows = (results.results || []).map((r: any) => ({ ...r, source: 'presensi' }));
    let manualRows: any[] = [];
    try {
      const mRes = await c.env.DB.prepare(`
        SELECT id, source_type as source, kegiatan_id, program_id, nomor_sertifikat, token_hash, status,
               issued_at as diterbitkan_at, recipient_role,
               recipient_name as nama_guru, recipient_nip as nip, recipient_school as sekolah,
               judul_kegiatan as nama_kegiatan, jenis_kegiatan,
               tanggal_mulai as tanggal, tempat, alokasi_jp, narasumber,
               ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
               ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
        FROM sertifikat_manual
        WHERE kegiatan_id = ? AND status = 'terbit'
        ORDER BY tanggal_mulai DESC
      `).bind(kegiatanId).all();
      manualRows = mRes.results || [];
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
    }

    const merged = [...presensiRows, ...manualRows].sort((a: any, b: any) =>
      String(b.tanggal || '').localeCompare(String(a.tanggal || ''))
    );

    return successResponse(c, merged);
  } catch (e: any) {
    console.error('List activity certificates error:', e);
    return Errors.internal(c);
  }
});

// 9. Pencabutan Sertifikat Resmi (Revoke)
sertifikat.post('/:id/revoke', requireSession, async (c) => {
  try {
    const user = c.get('user');
    const userRole = getEffectiveRole(user);

    if (!isStrictAdminRole(userRole) && !hasPermission(userRole, PERMISSIONS.SERTIFIKAT_REVOKE)) {
      return Errors.forbidden(c, 'Anda tidak memiliki wewenang untuk mencabut sertifikat');
    }

    const certId = parsePositiveId(c.req.param('id'));
    if (!certId) {
      return Errors.validation(c, 'ID sertifikat tidak valid');
    }

    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return Errors.validation(c, 'Format JSON tidak valid');
    }

    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 5 || reason.length > 1000) {
      return Errors.validation(c, 'Alasan pencabutan sertifikat wajib diisi minimal 5 karakter (maksimal 1000 karakter)');
    }

    const targetSource = body?.source === 'manual' ? 'manual' : 'presensi';
    const targetTable = targetSource === 'manual' ? 'sertifikat_manual' : 'sertifikat_presensi';

    const cert: any = await c.env.DB.prepare(
      `SELECT id, kegiatan_id, user_id, nomor_sertifikat, status FROM ${targetTable} WHERE id = ?`
    ).bind(certId).first();

    if (!cert) {
      return Errors.notFound(c, 'Sertifikat');
    }
    if (cert.status === 'revoked') {
      return c.json({
        success: false,
        error: { code: 'ALREADY_REVOKED', message: 'Sertifikat ini sudah dicabut sebelumnya.' }
      }, 409);
    }

    try {
      await c.env.DB.prepare(`
        UPDATE ${targetTable}
        SET status = 'revoked',
            revoked_at = datetime('now'),
            revoked_by = ?,
            revoked_reason = ?
        WHERE id = ?
      `).bind(user.id, reason, certId).run();
    } catch (err) {
      if (!isMissingSchemaError(err)) throw err;
      await c.env.DB.prepare(
        `UPDATE ${targetTable} SET status = 'revoked' WHERE id = ?`
      ).bind(certId).run();
    }

    await createAuditLog(c.env.DB, {
      user_id: user.id,
      action: 'SERTIFIKAT_REVOKE',
      entity_type: targetTable === 'sertifikat_manual' ? 'sertifikat_manual' : 'sertifikat',
      entity_id: certId,
      details: {
        source: targetSource,
        nomor_sertifikat: cert.nomor_sertifikat,
        kegiatan_id: cert.kegiatan_id,
        user_id: cert.user_id,
        reason,
      },
      ip_address: c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || undefined,
      user_agent: c.req.header('user-agent') || undefined,
    });

    return successResponse(c, {
      id: certId,
      source: targetSource,
      nomor_sertifikat: cert.nomor_sertifikat,
      status: 'revoked',
      revoked_reason: reason,
      revoked_at: new Date().toISOString(),
    }, 'Sertifikat berhasil dicabut secara resmi');
  } catch (e: any) {
    console.error('Revoke certificate error:', e);
    return Errors.internal(c);
  }
});

// Mount P3 routes (Teacher Summary/Pending, Admin Recap, Manual/Bulk Issuance, Series Programs)
registerSertifikatP3Routes(sertifikat);

export default sertifikat;
