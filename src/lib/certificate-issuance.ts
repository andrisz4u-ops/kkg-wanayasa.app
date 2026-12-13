import {
  CertSigningEnv,
  resolveCertSigningSecret,
  signCertificatePayload,
} from './certificate-crypto';
import { getOrganizationSettings } from './organization';

type D1 = D1Database;

const DEFAULT_ORG_CODE = 'KKG-G3.WNY';
const DRAFT_PREFIX = 'DRAFT-';
const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'] as const;
const BATCH_CHUNK_SIZE = 25;

export function hasCompleteReflections(row: any): boolean {
  return ['refleksi_konsep', 'refleksi_tantangan', 'refleksi_rencana_aksi']
    .every((key) => typeof row?.[key] === 'string' && row[key].trim().length > 0);
}

export function isValidCertificateDate(date: unknown): boolean {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(date)) return false;
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return false;
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day;
}

function sanitizeOrgCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

export async function resolveCertificateOrgCode(db: D1): Promise<string> {
  try {
    const rows = await db.prepare(
      `SELECT key, value FROM settings WHERE key IN ('kode_surat_kkg', 'installation_slug', 'gugus', 'kecamatan')`
    ).all<{ key: string; value: string }>();
    const map: Record<string, string> = {};
    for (const r of rows.results || []) {
      if (r.value) map[r.key] = String(r.value).trim();
    }
    if (map.kode_surat_kkg) {
      const code = sanitizeOrgCode(map.kode_surat_kkg);
      if (code) return code;
    }
    if (map.gugus && map.kecamatan) {
      const gNum = map.gugus.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
      const kecAbbr = map.kecamatan.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
      if (gNum && kecAbbr) return sanitizeOrgCode(`KKG-G${gNum}.${kecAbbr}`);
    }
    if (map.installation_slug) {
      const slug = map.installation_slug.toLowerCase();
      if (slug === 'kkg-wanayasa' || slug === 'kkg-gugus-3-wanayasa') return DEFAULT_ORG_CODE;
      const code = sanitizeOrgCode(slug);
      if (code) return code;
    }
  } catch (_) {
    // Missing settings table in isolated tests falls back to legacy default
  }
  return DEFAULT_ORG_CODE;
}

export function buildFallbackMateriList(alokasiJpRaw: unknown, namaKegiatan: string): Array<{ materi: string; jp: number }> {
  const jp = Math.max(1, Math.min(120, Math.round(Number(alokasiJpRaw) || 4)));
  if (jp === 1) {
    return [{ materi: `Pendalaman Materi, Diskusi & Refleksi: ${namaKegiatan}`, jp: 1 }];
  }
  if (jp === 2) {
    return [
      { materi: `Pendalaman Materi & Praktik Baik: ${namaKegiatan}`, jp: 1 },
      { materi: 'Refleksi Bermakna, Diskusi Interaktif, & Rencana Tindak Lanjut Kelas', jp: 1 },
    ];
  }
  return [
    { materi: 'Kebijakan Penguatan Kurikulum Merdeka & Pendampingan Pembelajaran', jp: 1 },
    { materi: `Pendalaman Materi & Analisis Praktik Baik: ${namaKegiatan}`, jp: jp - 2 },
    { materi: 'Refleksi Bermakna, Diskusi Interaktif, & Rencana Tindak Lanjut Kelas', jp: 1 },
  ];
}

function parseMateriList(
  materiStruktur: unknown,
  alokasiJpRaw: unknown,
  namaKegiatan: string
): Array<{ materi: string; narasumber?: string; jp: number }> {
  let parsed: Array<{ materi: string; narasumber?: string; jp: number }> = [];
  try {
    if (typeof materiStruktur === 'string' && materiStruktur.trim()) {
      const raw = JSON.parse(materiStruktur);
      if (Array.isArray(raw)) {
        parsed = raw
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
  return parsed.length > 0 ? parsed : buildFallbackMateriList(alokasiJpRaw, namaKegiatan);
}

function parseLegacyNumber(value: unknown): number | null {
  if (typeof value !== 'string' || value.startsWith(DRAFT_PREFIX)) return null;
  const match = value.match(/^.+\/(\d+)\/[A-Za-z0-9._-]+\/(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\/\d{4}$/);
  if (!match) return null;
  const number = Number(match[1]);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function parseScopedYearNumber(value: unknown, orgCode: string, year: number): number | null {
  if (typeof value !== 'string' || value.startsWith(DRAFT_PREFIX)) return null;
  const match = value.match(/^.+\/(\d+)\/([A-Za-z0-9._-]+)\/(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\/(\d{4})$/);
  if (!match) return null;
  if (match[2] !== orgCode || Number(match[3]) !== year) return null;
  const number = Number(match[1]);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function formatCertificateNumber(prefix: string, seq: number, orgCode: string, date: Date): string {
  const padded = String(seq).padStart(3, '0');
  const romanMonth = ROMAN_MONTHS[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return `${prefix}/${padded}/${orgCode}/${romanMonth}/${year}`;
}

/** Detects whether migration 0045 (P1/P2 schema) is applied on this database. */
export async function hasP1Columns(db: D1): Promise<boolean> {
  try {
    const [counterTable, certCols] = await Promise.all([
      db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'certificate_number_counters'`).first() as Promise<any>,
      db.prepare(`PRAGMA table_info(sertifikat_presensi)`).all() as Promise<{ results?: Array<{ name: string }> }>,
    ]);
    if (!counterTable) return false;
    const names = new Set((certCols.results || []).map((c) => c.name));
    return (
      names.has('snapshot_json') &&
      names.has('payload_sha256') &&
      names.has('digital_sig') &&
      names.has('issued_at')
    );
  } catch {
    return false;
  }
}

async function loadSignerProfiles(db: D1): Promise<{ ketua?: any; pengawas?: any }> {
  try {
    const rows = await db.prepare(
      `SELECT role_type, user_id, nama_gelar, nip, jabatan, instansi, signature_r2_key, stamp_r2_key FROM signer_profiles`
    ).all();
    const map: { ketua?: any; pengawas?: any } = {};
    for (const r of (rows.results || []) as any[]) {
      if (r.role_type === 'ketua_kkg') map.ketua = r;
      else if (r.role_type === 'pengawas') map.pengawas = r;
    }
    return map;
  } catch {
    return {};
  }
}

async function allocateYearScopedNumbers(
  db: D1,
  orgCode: string,
  year: number,
  count: number
): Promise<{ startSeq: number; endSeq: number }> {
  const existingCounter: any = await db.prepare(
    `SELECT last_value FROM certificate_number_counters WHERE scope_key = ? AND year = ?`
  ).bind(orgCode, year).first();

  let seed = 0;
  if (!existingCounter || Number(existingCounter.last_value || 0) === 0) {
    const historical = await db.prepare(
      `SELECT nomor_sertifikat FROM sertifikat_presensi WHERE nomor_sertifikat LIKE ?`
    ).bind(`%/${orgCode}/%/${year}`).all();
    for (const row of (historical.results || []) as any[]) {
      const parsed = parseScopedYearNumber(row.nomor_sertifikat, orgCode, year);
      if (parsed !== null) seed = Math.max(seed, parsed);
    }
    try {
      const manualHist = await db.prepare(
        `SELECT nomor_sertifikat FROM sertifikat_manual WHERE nomor_sertifikat LIKE ?`
      ).bind(`%/${orgCode}/%/${year}`).all();
      for (const row of (manualHist.results || []) as any[]) {
        const parsed = parseScopedYearNumber(row.nomor_sertifikat, orgCode, year);
        if (parsed !== null) seed = Math.max(seed, parsed);
      }
    } catch (_) {
      // sertifikat_manual table absent prior to migration 0046
    }
  }

  const allocBatch = await db.batch([
    db.prepare(
      `INSERT OR IGNORE INTO certificate_number_counters (scope_key, year, last_value) VALUES (?, ?, 0)`
    ).bind(orgCode, year),
    db.prepare(
      `UPDATE certificate_number_counters SET last_value = MAX(last_value, ?) WHERE scope_key = ? AND year = ?`
    ).bind(seed, orgCode, year),
    db.prepare(
      `UPDATE certificate_number_counters SET last_value = last_value + ? WHERE scope_key = ? AND year = ?`
    ).bind(count, orgCode, year),
    db.prepare(
      `SELECT last_value FROM certificate_number_counters WHERE scope_key = ? AND year = ?`
    ).bind(orgCode, year),
    db.prepare(
      `UPDATE certificate_issuance_counter
       SET next_number = MAX(next_number, (SELECT last_value FROM certificate_number_counters WHERE scope_key = ? AND year = ?))
       WHERE singleton_id = 1`
    ).bind(orgCode, year),
  ]);

  const endSeq = Number((allocBatch[3] as any)?.results?.[0]?.last_value || 0);
  const startSeq = endSeq - count + 1;
  return { startSeq, endSeq };
}

export async function allocateCertificateNumbers(
  db: D1,
  orgCode: string,
  date: Date,
  prefix: string,
  count: number
): Promise<string[]> {
  if (count <= 0) return [];
  const year = date.getUTCFullYear();
  const romanMonth = ROMAN_MONTHS[date.getUTCMonth()];
  const { startSeq } = await allocateYearScopedNumbers(db, orgCode, year, count);
  const cleanPrefix = prefix.trim() || '421.2';
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const seqStr = String(startSeq + i).padStart(3, '0');
    out.push(`${cleanPrefix}/${seqStr}/${orgCode}/${romanMonth}/${year}`);
  }
  return out;
}

export function buildCertificateSnapshot(params: {
  nomorSertifikat: string;
  issuedAt: string;
  candidate: {
    user_id: number;
    nama?: string | null;
    nip?: string | null;
    sekolah?: string | null;
    mata_pelajaran?: string | null;
    recipient_role?: string | null;
  };
  activity: any;
  materiList: Array<{ materi: string; narasumber?: string; jp: number }>;
  signers: { ketua?: any; pengawas?: any };
  orgProfile: Record<string, string>;
  orgCode: string;
}): Record<string, any> {
  const { nomorSertifikat, issuedAt, candidate, activity, materiList, signers, orgProfile, orgCode } = params;
  const ketuaProfile = signers.ketua;
  const pengawasProfile = signers.pengawas;
  const namaKkg = orgProfile.nama_kkg || 'KKG';
  const ketuaSigKey = String(ketuaProfile?.signature_r2_key || '').trim();
  const ketuaStampKey = String(ketuaProfile?.stamp_r2_key || '').trim();
  const pengawasSigKey = String(pengawasProfile?.signature_r2_key || '').trim();

  return {
    nomor_sertifikat: nomorSertifikat,
    issued_at: issuedAt,
    recipient: {
      user_id: Number(candidate.user_id),
      nama: String(candidate.nama || ''),
      nip: String(candidate.nip || ''),
      sekolah: String(candidate.sekolah || ''),
      mata_pelajaran: String(candidate.mata_pelajaran || ''),
      role: String(candidate.recipient_role || 'PESERTA AKTIF'),
    },
    kegiatan: {
      id: Number(activity.id),
      nama_kegiatan: String(activity.nama_kegiatan || ''),
      jenis_kegiatan: String(activity.jenis_kegiatan || 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)'),
      tanggal: String(activity.tanggal || ''),
      tempat: String(activity.tempat || ''),
      alokasi_jp: Math.max(1, Math.round(Number(activity.alokasi_jp) || 4)),
      narasumber: String(activity.narasumber || ''),
      cert_theme: String(activity.cert_theme || 'classic_navy'),
      materi_list: materiList,
    },
    signers: {
      ketua: {
        nama: String(activity.ttd_ketua_nama || ketuaProfile?.nama_gelar || orgProfile.nama_ketua || ''),
        nip: String(activity.ttd_ketua_nip || ketuaProfile?.nip || orgProfile.nip_ketua || ''),
        at: String(activity.ttd_ketua_at || ''),
        jabatan: String(ketuaProfile?.jabatan || `Ketua ${namaKkg}`),
        has_signature: Boolean(ketuaSigKey),
        has_stamp: Boolean(ketuaStampKey),
        signature_r2_key: ketuaSigKey,
        stamp_r2_key: ketuaStampKey,
      },
      pengawas: {
        nama: String(activity.ttd_pengawas_nama || pengawasProfile?.nama_gelar || orgProfile.pengawas_nama || ''),
        nip: String(activity.ttd_pengawas_nip || pengawasProfile?.nip || orgProfile.pengawas_nip || ''),
        at: String(activity.ttd_pengawas_at || ''),
        jabatan: String(pengawasProfile?.jabatan || 'Pengawas Pembina SD'),
        instansi: String(pengawasProfile?.instansi || orgProfile.pengawas_instansi || 'Pengawas SD Pembina'),
        has_signature: Boolean(pengawasSigKey),
        signature_r2_key: pengawasSigKey,
      },
    },
    org: {
      nama_kkg: namaKkg,
      gugus: String(orgProfile.gugus || ''),
      kecamatan: String(orgProfile.kecamatan || ''),
      kabupaten: String(orgProfile.kabupaten || ''),
      alamat_sekretariat: String(orgProfile.alamat_sekretariat || ''),
      logo_url: String(orgProfile.logo_url || ''),
      kode_org: orgCode,
    },
  };
}

/** Legacy 0034 atomic issuance path (used when migration 0045 has not been applied). */
async function issueCertificateLegacy(db: D1, activityId: number, userId: number): Promise<{ issued: boolean; certificate: any | null }> {
  const [activity, eligibility, existing, counter, orgCode] = await Promise.all([
    db.prepare(`SELECT id, tanggal, nomor_surat_prefix, ttd_ketua_at, ttd_pengawas_at FROM kegiatan WHERE id = ?`).bind(activityId).first() as Promise<any>,
    db.prepare(`SELECT a.status AS attendance_status, s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi, s.status AS certificate_status, s.nomor_sertifikat
      FROM absensi a LEFT JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
      WHERE a.kegiatan_id = ? AND a.user_id = ?`).bind(activityId, userId).first() as Promise<any>,
    db.prepare(`SELECT id, nomor_sertifikat, token_hash, status FROM sertifikat_presensi WHERE kegiatan_id = ? AND user_id = ?`).bind(activityId, userId).first() as Promise<any>,
    db.prepare(`SELECT singleton_id FROM certificate_issuance_counter WHERE singleton_id = 1`).first() as Promise<any>,
    resolveCertificateOrgCode(db),
  ]);
  if (!counter) throw new Error('Certificate issuance counter is not configured; apply migration 0034.');
  const validDate = isValidCertificateDate(activity?.tanggal);
  const date = validDate ? new Date(activity.tanggal) : null;
  const prefix = typeof activity?.nomor_surat_prefix === 'string' && activity.nomor_surat_prefix.trim()
    ? activity.nomor_surat_prefix.trim() : '421.2';
  if (!activity || !date || !eligibility || eligibility.attendance_status !== 'hadir' ||
      !hasCompleteReflections(eligibility) || !activity.ttd_ketua_at || !activity.ttd_pengawas_at ||
      !existing || !['draft', 'terbit'].includes(existing.status) ||
      !existing.nomor_sertifikat?.startsWith(DRAFT_PREFIX)) {
    return { issued: false, certificate: existing || null };
  }

  const legacy = await db.prepare(`SELECT nomor_sertifikat FROM sertifikat_presensi WHERE nomor_sertifikat IS NOT NULL`).all();
  let seed = 0;
  for (const row of legacy.results || []) {
    const number = parseLegacyNumber((row as any).nomor_sertifikat);
    if (number === null && !(row as any).nomor_sertifikat?.startsWith(DRAFT_PREFIX)) {
      console.error('Malformed legacy certificate number ignored during counter seeding:', (row as any).nomor_sertifikat);
    } else if (number !== null) seed = Math.max(seed, number);
  }

  const orgSegment = `/${orgCode}/`;
  const batch = await db.batch([
    db.prepare(`UPDATE certificate_issuance_counter SET next_number = MAX(next_number, ?)
      WHERE singleton_id = 1`).bind(seed),
    db.prepare(`UPDATE certificate_issuance_counter SET next_number = next_number + 1
      WHERE singleton_id = 1
        AND EXISTS (SELECT 1 FROM kegiatan k JOIN absensi a ON a.kegiatan_id = k.id
          JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
          WHERE k.id = ? AND a.user_id = ? AND a.status = 'hadir'
            AND length(trim(COALESCE(s.refleksi_konsep, ''))) > 0
            AND length(trim(COALESCE(s.refleksi_tantangan, ''))) > 0
            AND length(trim(COALESCE(s.refleksi_rencana_aksi, ''))) > 0
            AND k.ttd_ketua_at = ? AND k.ttd_pengawas_at = ?
            AND k.tanggal = ? AND COALESCE(k.nomor_surat_prefix, '421.2') = ?
            AND s.status IN ('draft', 'terbit')
            AND s.nomor_sertifikat LIKE 'DRAFT-%')`).bind(activityId, userId, activity.ttd_ketua_at, activity.ttd_pengawas_at, activity.tanggal, activity.nomor_surat_prefix ?? '421.2'),
    db.prepare(`UPDATE sertifikat_presensi SET
        nomor_sertifikat = (SELECT ? || '/' || printf('%03d', next_number) || ? || ? || '/' || ? FROM certificate_issuance_counter WHERE singleton_id = 1),
        status = 'terbit'
      WHERE kegiatan_id = ? AND user_id = ? AND status IN ('draft', 'terbit')
        AND nomor_sertifikat LIKE 'DRAFT-%'
        AND EXISTS (SELECT 1 FROM kegiatan k JOIN absensi a ON a.kegiatan_id = k.id
          WHERE k.id = ? AND a.user_id = ? AND a.status = 'hadir'
            AND length(trim(COALESCE(sertifikat_presensi.refleksi_konsep, ''))) > 0
            AND length(trim(COALESCE(sertifikat_presensi.refleksi_tantangan, ''))) > 0
            AND length(trim(COALESCE(sertifikat_presensi.refleksi_rencana_aksi, ''))) > 0
            AND k.ttd_ketua_at = ? AND k.ttd_pengawas_at = ?
            AND k.tanggal = ? AND COALESCE(k.nomor_surat_prefix, '421.2') = ?)`)
      .bind(prefix, orgSegment, ROMAN_MONTHS[date.getUTCMonth()], String(date.getUTCFullYear()), activityId, userId, activityId, userId, activity.ttd_ketua_at, activity.ttd_pengawas_at, activity.tanggal, activity.nomor_surat_prefix ?? '421.2'),
    db.prepare(`SELECT id, nomor_sertifikat, token_hash, status FROM sertifikat_presensi WHERE kegiatan_id = ? AND user_id = ?`).bind(activityId, userId)
  ]);
  const updated = (batch[2] as any)?.meta?.changes > 0;
  const winner = (batch[3] as any)?.results?.[0] || null;
  return { issued: updated, certificate: winner };
}

/** Upgrade only an eligible draft (or eligible legacy terbit placeholder), atomically with P1/P2 snapshot + HMAC signature. */
export async function issueCertificate(
  db: D1,
  activityId: number,
  userId: number,
  env?: CertSigningEnv
): Promise<{ issued: boolean; certificate: any | null }> {
  const p1Enabled = await hasP1Columns(db);
  if (!p1Enabled) {
    return issueCertificateLegacy(db, activityId, userId);
  }

  const [activity, candidate, existing, signerProfiles, orgProfile, orgCode] = await Promise.all([
    db.prepare(`
      SELECT id, nama_kegiatan, jenis_kegiatan, tanggal, tempat, alokasi_jp, narasumber,
             materi_struktur, nomor_surat_prefix, cert_theme,
             ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
             ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
      FROM kegiatan WHERE id = ?
    `).bind(activityId).first() as Promise<any>,
    db.prepare(`
      SELECT a.status AS attendance_status,
             s.id AS cert_id, s.user_id, s.nomor_sertifikat, s.token_hash, s.status AS certificate_status,
             s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi, s.recipient_role,
             u.nama, u.nip, u.sekolah, u.mata_pelajaran
      FROM absensi a
      LEFT JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
      JOIN users u ON u.id = a.user_id
      WHERE a.kegiatan_id = ? AND a.user_id = ?
    `).bind(activityId, userId).first() as Promise<any>,
    db.prepare(`
      SELECT id, nomor_sertifikat, token_hash, status, issued_at, snapshot_json, payload_sha256, digital_sig
      FROM sertifikat_presensi WHERE kegiatan_id = ? AND user_id = ?
    `).bind(activityId, userId).first() as Promise<any>,
    loadSignerProfiles(db),
    getOrganizationSettings(db),
    resolveCertificateOrgCode(db),
  ]);

  const validDate = isValidCertificateDate(activity?.tanggal);
  const date = validDate ? new Date(activity.tanggal) : null;
  const prefix = typeof activity?.nomor_surat_prefix === 'string' && activity.nomor_surat_prefix.trim()
    ? activity.nomor_surat_prefix.trim()
    : '421.2';

  if (
    !activity ||
    !date ||
    !candidate ||
    candidate.attendance_status !== 'hadir' ||
    !hasCompleteReflections(candidate) ||
    !activity.ttd_ketua_at ||
    !activity.ttd_pengawas_at ||
    !existing ||
    !['draft', 'terbit'].includes(existing.status) ||
    !existing.nomor_sertifikat?.startsWith(DRAFT_PREFIX)
  ) {
    return { issued: false, certificate: existing || null };
  }

  const year = date.getUTCFullYear();
  const { startSeq } = await allocateYearScopedNumbers(db, orgCode, year, 1);
  const nomorSertifikat = formatCertificateNumber(prefix, startSeq, orgCode, date);
  const issuedAt = new Date().toISOString();
  const materiList = parseMateriList(activity.materi_struktur, activity.alokasi_jp, activity.nama_kegiatan);
  const secret = resolveCertSigningSecret(env);

  const snapshot = buildCertificateSnapshot({
    nomorSertifikat,
    issuedAt,
    candidate: {
      user_id: userId,
      nama: candidate.nama,
      nip: candidate.nip,
      sekolah: candidate.sekolah,
      mata_pelajaran: candidate.mata_pelajaran,
      recipient_role: candidate.recipient_role,
    },
    activity,
    materiList,
    signers: signerProfiles,
    orgProfile,
    orgCode,
  });
  const { snapshotJson, payloadSha256, digitalSig } = await signCertificatePayload(snapshot, secret);

  const writeBatch = await db.batch([
    db.prepare(`
      UPDATE sertifikat_presensi
      SET nomor_sertifikat = ?,
          status = 'terbit',
          issued_at = ?,
          snapshot_json = ?,
          payload_sha256 = ?,
          digital_sig = ?
      WHERE kegiatan_id = ? AND user_id = ?
        AND status IN ('draft', 'terbit')
        AND nomor_sertifikat LIKE 'DRAFT-%'
        AND EXISTS (
          SELECT 1 FROM kegiatan k
          JOIN absensi a ON a.kegiatan_id = k.id
          WHERE k.id = ? AND a.user_id = ? AND a.status = 'hadir'
            AND length(trim(COALESCE(sertifikat_presensi.refleksi_konsep, ''))) > 0
            AND length(trim(COALESCE(sertifikat_presensi.refleksi_tantangan, ''))) > 0
            AND length(trim(COALESCE(sertifikat_presensi.refleksi_rencana_aksi, ''))) > 0
            AND k.ttd_ketua_at = ? AND k.ttd_pengawas_at = ?
            AND k.tanggal = ? AND COALESCE(k.nomor_surat_prefix, '421.2') = ?
        )
    `).bind(
      nomorSertifikat,
      issuedAt,
      snapshotJson,
      payloadSha256,
      digitalSig,
      activityId,
      userId,
      activityId,
      userId,
      activity.ttd_ketua_at,
      activity.ttd_pengawas_at,
      activity.tanggal,
      activity.nomor_surat_prefix ?? '421.2'
    ),
    db.prepare(`
      SELECT id, nomor_sertifikat, token_hash, status, issued_at, snapshot_json, payload_sha256, digital_sig
      FROM sertifikat_presensi WHERE kegiatan_id = ? AND user_id = ?
    `).bind(activityId, userId),
  ]);

  const updated = (writeBatch[0] as any)?.meta?.changes > 0;
  const winner = (writeBatch[1] as any)?.results?.[0] || null;
  return { issued: updated, certificate: winner };
}

/**
 * Issues certificates for all eligible attendees of an activity.
 * With migration 0045 (P1/P2), runs set-based candidate fetching, single-pass sequence allocation,
 * and chunked D1 batching (25 rows per batch -> <= 10 round-trips for 200 attendees).
 */
export async function issueForActivity(db: D1, activityId: number, env?: CertSigningEnv): Promise<number> {
  const p1Enabled = await hasP1Columns(db);
  if (!p1Enabled) {
    const attendees = await db.prepare(`SELECT user_id FROM absensi WHERE kegiatan_id = ? AND status = 'hadir'`).bind(activityId).all();
    let count = 0;
    for (const row of attendees.results || []) {
      if ((await issueCertificateLegacy(db, activityId, Number((row as any).user_id))).issued) count++;
    }
    return count;
  }

  const [activity, candidatesRes, signerProfiles, orgProfile, orgCode] = await Promise.all([
    db.prepare(`
      SELECT id, nama_kegiatan, jenis_kegiatan, tanggal, tempat, alokasi_jp, narasumber,
             materi_struktur, nomor_surat_prefix, cert_theme,
             ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_at,
             ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_at
      FROM kegiatan WHERE id = ?
    `).bind(activityId).first() as Promise<any>,
    db.prepare(`
      SELECT s.id AS cert_id, s.user_id, s.nomor_sertifikat, s.token_hash, s.status,
             s.refleksi_konsep, s.refleksi_tantangan, s.refleksi_rencana_aksi, s.recipient_role,
             u.nama, u.nip, u.sekolah, u.mata_pelajaran
      FROM absensi a
      JOIN sertifikat_presensi s ON s.kegiatan_id = a.kegiatan_id AND s.user_id = a.user_id
      JOIN users u ON u.id = a.user_id
      WHERE a.kegiatan_id = ?
        AND a.status = 'hadir'
        AND length(trim(COALESCE(s.refleksi_konsep, ''))) > 0
        AND length(trim(COALESCE(s.refleksi_tantangan, ''))) > 0
        AND length(trim(COALESCE(s.refleksi_rencana_aksi, ''))) > 0
        AND s.status IN ('draft', 'terbit')
        AND s.nomor_sertifikat LIKE 'DRAFT-%'
      ORDER BY s.id ASC
    `).bind(activityId).all(),
    loadSignerProfiles(db),
    getOrganizationSettings(db),
    resolveCertificateOrgCode(db),
  ]);

  if (!activity || !isValidCertificateDate(activity.tanggal) || !activity.ttd_ketua_at || !activity.ttd_pengawas_at) {
    return 0;
  }

  const candidates = ((candidatesRes.results || []) as any[]).filter(
    (row) => hasCompleteReflections(row) && typeof row.nomor_sertifikat === 'string' && row.nomor_sertifikat.startsWith(DRAFT_PREFIX)
  );
  if (candidates.length === 0) {
    return 0;
  }

  const date = new Date(activity.tanggal);
  const year = date.getUTCFullYear();
  const prefix = typeof activity.nomor_surat_prefix === 'string' && activity.nomor_surat_prefix.trim()
    ? activity.nomor_surat_prefix.trim()
    : '421.2';
  const materiList = parseMateriList(activity.materi_struktur, activity.alokasi_jp, activity.nama_kegiatan);
  const secret = resolveCertSigningSecret(env);
  const issuedAt = new Date().toISOString();

  // Single-pass atomic range allocation for all eligible candidates
  const { startSeq } = await allocateYearScopedNumbers(db, orgCode, year, candidates.length);

  // Sign all snapshots in memory using WebCrypto
  const signedPayloads = await Promise.all(
    candidates.map(async (candidate, idx) => {
      const seq = startSeq + idx;
      const nomorSertifikat = formatCertificateNumber(prefix, seq, orgCode, date);
      const snapshot = buildCertificateSnapshot({
        nomorSertifikat,
        issuedAt,
        candidate: {
          user_id: Number(candidate.user_id),
          nama: candidate.nama,
          nip: candidate.nip,
          sekolah: candidate.sekolah,
          mata_pelajaran: candidate.mata_pelajaran,
          recipient_role: candidate.recipient_role,
        },
        activity,
        materiList,
        signers: signerProfiles,
        orgProfile,
        orgCode,
      });
      const signed = await signCertificatePayload(snapshot, secret);
      return {
        userId: Number(candidate.user_id),
        nomorSertifikat,
        ...signed,
      };
    })
  );

  const updateSql = `
    UPDATE sertifikat_presensi
    SET nomor_sertifikat = ?,
        status = 'terbit',
        issued_at = ?,
        snapshot_json = ?,
        payload_sha256 = ?,
        digital_sig = ?
    WHERE kegiatan_id = ? AND user_id = ?
      AND status IN ('draft', 'terbit')
      AND nomor_sertifikat LIKE 'DRAFT-%'
      AND EXISTS (
        SELECT 1 FROM kegiatan k
        JOIN absensi a ON a.kegiatan_id = k.id
        WHERE k.id = ? AND a.user_id = ? AND a.status = 'hadir'
          AND length(trim(COALESCE(sertifikat_presensi.refleksi_konsep, ''))) > 0
          AND length(trim(COALESCE(sertifikat_presensi.refleksi_tantangan, ''))) > 0
          AND length(trim(COALESCE(sertifikat_presensi.refleksi_rencana_aksi, ''))) > 0
          AND k.ttd_ketua_at = ? AND k.ttd_pengawas_at = ?
          AND k.tanggal = ? AND COALESCE(k.nomor_surat_prefix, '421.2') = ?
      )
  `;

  let issuedCount = 0;
  for (let i = 0; i < signedPayloads.length; i += BATCH_CHUNK_SIZE) {
    const chunk = signedPayloads.slice(i, i + BATCH_CHUNK_SIZE);
    const statements = chunk.map((item) =>
      db.prepare(updateSql).bind(
        item.nomorSertifikat,
        issuedAt,
        item.snapshotJson,
        item.payloadSha256,
        item.digitalSig,
        activityId,
        item.userId,
        activityId,
        item.userId,
        activity.ttd_ketua_at,
        activity.ttd_pengawas_at,
        activity.tanggal,
        activity.nomor_surat_prefix ?? '421.2'
      )
    );
    const batchResults = await db.batch(statements);
    for (const res of batchResults) {
      if ((res as any)?.meta?.changes > 0) {
        issuedCount++;
      }
    }
  }

  return issuedCount;
}

export const READY_CERTIFICATE_SQL = `s.status = 'terbit'
  AND s.nomor_sertifikat IS NOT NULL AND s.nomor_sertifikat NOT LIKE 'DRAFT-%'
  AND a.status = 'hadir'
  AND length(trim(COALESCE(s.refleksi_konsep, ''))) > 0
  AND length(trim(COALESCE(s.refleksi_tantangan, ''))) > 0
  AND length(trim(COALESCE(s.refleksi_rencana_aksi, ''))) > 0
  AND k.ttd_ketua_at IS NOT NULL AND k.ttd_pengawas_at IS NOT NULL`;
