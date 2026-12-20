import type { R2StorageLike } from './assessment-assets';
import { PUBLIC_ORGANIZATION_KEYS } from './organization';

/**
 * Enterprise DR: On-Demand Governance D1 Snapshot to Private R2 + Backup Run Ledger
 * - Strictly excludes all secrets (API keys, password_hash, pin_hash, sessions, reset tokens, digital_sig, GPS coords)
 * - Uses explicit bounded projections to stay safely inside Cloudflare Workers 128 MiB isolate memory limits
 * - Stores under `private/backups/snapshots/*` (blocked from public /api/files/*)
 */

export interface BackupRunRecord {
  id: number;
  backup_type: 'scheduled_sql' | 'manual_snapshot' | 'pre_migration';
  r2_key: string;
  size_bytes: number;
  tables_count: number;
  row_count: number;
  checksum_sha256: string | null;
  status: 'completed' | 'failed';
  notes: string | null;
  triggered_by: number | null;
  created_at: string;
  skipped_tables?: string[];
}

const PUBLIC_SETTINGS_IN_SQL = PUBLIC_ORGANIZATION_KEYS.map(k => `'${k}'`).join(', ');
const SNAPSHOT_ROW_LIMIT = 5000;

const SNAPSHOT_TABLES: Array<{ name: string; query: string; fallbackQuery?: string }> = [
  {
    name: 'settings',
    query: `SELECT key, value, updated_at FROM settings WHERE key IN (${PUBLIC_SETTINGS_IN_SQL}) AND LOWER(key) NOT LIKE '%api_key%' AND LOWER(key) NOT LIKE '%secret%' AND LOWER(key) NOT LIKE '%token%' AND LOWER(key) NOT LIKE '%password%' LIMIT 200`,
  },
  {
    name: 'sekolah',
    query: `SELECT id, nama, npsn, tipe, alamat, kepala_sekolah, nip_kepala_sekolah, is_sekretariat, created_at FROM sekolah LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'users',
    query: `SELECT id, nama, email, role, role_label, role_extended, nip, sekolah, mata_pelajaran, is_approved, is_active, created_at FROM users LIMIT ${SNAPSHOT_ROW_LIMIT}`,
    fallbackQuery: `SELECT id, nama, email, role, nip, sekolah, mata_pelajaran, is_approved, is_active, created_at FROM users LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'kegiatan',
    query: `SELECT id, nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi, jenis_kegiatan, jumlah_jp, approval_status, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at, created_at FROM kegiatan ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
    fallbackQuery: `SELECT id, nama_kegiatan, tanggal, tempat, deskripsi, created_at FROM kegiatan ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'absensi',
    query: `SELECT id, kegiatan_id, user_id, status, waktu_checkin, keterangan FROM absensi ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'sertifikat_presensi',
    query: `SELECT id, kegiatan_id, user_id, nomor_sertifikat, status, cert_theme, issued_at, created_at FROM sertifikat_presensi ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
    fallbackQuery: `SELECT id, kegiatan_id, user_id, nomor_sertifikat, status, created_at FROM sertifikat_presensi ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'signer_profiles',
    query: `SELECT id, role_type, user_id, nama_gelar, nip, jabatan, instansi, signature_r2_key, stamp_r2_key, updated_at FROM signer_profiles LIMIT 50`,
  },
  {
    name: 'program_kerja',
    query: `SELECT id, user_id, tahun_ajaran, visi, misi, created_at FROM program_kerja ORDER BY id DESC LIMIT 1000`,
  },
  {
    name: 'pengumuman',
    query: `SELECT id, judul, kategori, is_pinned, created_by, created_at FROM pengumuman ORDER BY id DESC LIMIT 1000`,
  },
  {
    name: 'ai_providers',
    query: `SELECT id, name, slug, api_type, model, base_url, priority, capability, is_active FROM ai_providers LIMIT 100`,
  },
  {
    name: 'ai_school_quotas',
    query: `SELECT school_key, school_label, daily_request_limit, monthly_request_limit, monthly_token_limit, monthly_budget_usd, is_enabled, updated_at FROM ai_school_quotas LIMIT 500`,
  },
  {
    name: 'bank_soal_meta',
    query: `SELECT id, user_id, user_nama, sekolah, mata_pelajaran, topik, jenjang_kelas, semester, jenis_ujian, is_public, moderation_status, created_at FROM bank_soal ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
];

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const view = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? (bytes.buffer as ArrayBuffer)
    : (bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const digest = await crypto.subtle.digest('SHA-256', view);
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function createR2GovernanceSnapshot(
  db: D1Database,
  storage: R2StorageLike,
  triggeredBy: number,
  notes?: string,
): Promise<BackupRunRecord> {
  const timestamp = new Date().toISOString();
  const safeTs = timestamp.replace(/[:.]/g, '-');
  const day = timestamp.slice(0, 10);
  const r2Key = `private/backups/snapshots/${day}/d1-snapshot-${safeTs}.json`;

  const tables: Record<string, any[]> = {};
  const skippedTables: string[] = [];
  let totalRows = 0;
  let exportedTables = 0;

  for (const spec of SNAPSHOT_TABLES) {
    try {
      let res: any;
      try {
        res = await db.prepare(spec.query).all();
      } catch (err) {
        if (!spec.fallbackQuery) throw err;
        res = await db.prepare(spec.fallbackQuery).all();
      }
      const rows = res.results || [];
      tables[spec.name] = rows;
      totalRows += rows.length;
      exportedTables++;
    } catch (err: any) {
      skippedTables.push(spec.name);
      console.warn(`[Backup] Skipped table "${spec.name}":`, err?.message || err);
    }
  }

  const payload = JSON.stringify({
    schema: 'ruangkkg-d1-snapshot-v2',
    created_at: timestamp,
    tables_count: exportedTables,
    row_count: totalRows,
    skipped_tables: skippedTables,
    tables,
  });

  const encoded = new TextEncoder().encode(payload);
  const checksum = await sha256Hex(encoded);

  await storage.put(r2Key, encoded, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: {
      sha256: checksum,
      tables_count: String(exportedTables),
      row_count: String(totalRows),
      triggered_by: String(triggeredBy),
    },
  });

  const finalNotes = notes
    ? String(notes).slice(0, 250)
    : `Manual governance snapshot via Panel Kontrol${skippedTables.length ? ` (skipped: ${skippedTables.join(',')})` : ''}`;

  let insertedId = 0;
  try {
    const res = await db.prepare(`
      INSERT INTO backup_runs (
        backup_type, r2_key, size_bytes, tables_count, row_count,
        checksum_sha256, status, notes, triggered_by
      ) VALUES ('manual_snapshot', ?, ?, ?, ?, ?, 'completed', ?, ?)
    `).bind(
      r2Key,
      encoded.byteLength,
      exportedTables,
      totalRows,
      checksum,
      finalNotes,
      triggeredBy,
    ).run();
    insertedId = Number(res.meta?.last_row_id || 0);
  } catch (err) {
    console.warn('[Backup] Could not record backup_runs ledger row:', err);
  }

  return {
    id: insertedId,
    backup_type: 'manual_snapshot',
    r2_key: r2Key,
    size_bytes: encoded.byteLength,
    tables_count: exportedTables,
    row_count: totalRows,
    checksum_sha256: checksum,
    status: 'completed',
    notes: finalNotes,
    triggered_by: triggeredBy,
    created_at: timestamp,
    skipped_tables: skippedTables,
  };
}

export async function listBackupRuns(db: D1Database, limit = 15): Promise<BackupRunRecord[]> {
  const num = Number(limit);
  const safeLimit = Number.isFinite(num) ? Math.max(1, Math.min(100, Math.floor(num))) : 15;
  try {
    const res = await db.prepare(`
      SELECT id, backup_type, r2_key, size_bytes, tables_count, row_count,
             checksum_sha256, status, notes, triggered_by, created_at
      FROM backup_runs
      ORDER BY created_at DESC, id DESC
      LIMIT ?
    `).bind(safeLimit).all();
    return (res.results || []) as unknown as BackupRunRecord[];
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    if (msg.includes('no such table')) return [];
    throw err;
  }
}
