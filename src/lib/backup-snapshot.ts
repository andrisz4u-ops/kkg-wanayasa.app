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
  used_fallback_tables?: string[];
  truncated_tables?: string[];
  pruned_count?: number;
}

const PUBLIC_SETTINGS_IN_SQL = PUBLIC_ORGANIZATION_KEYS.map(k => `'${k}'`).join(', ');
const SNAPSHOT_ROW_LIMIT = 5000;
export const MAX_RETAINED_MANUAL_SNAPSHOTS = 4;
const SAFE_MANUAL_SNAPSHOT_KEY_RE = /^private\/backups\/snapshots\/\d{4}-\d{2}-\d{2}\/d1-snapshot-[a-zA-Z0-9._-]+\.json$/;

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
    query: `SELECT id, nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi, jenis_kegiatan, alokasi_jp, narasumber, is_locked, approval_status, ttd_ketua_nama, ttd_ketua_nip, ttd_ketua_by, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_nip, ttd_pengawas_by, ttd_pengawas_at, cert_theme, nomor_surat_prefix, created_at FROM kegiatan ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
    fallbackQuery: `SELECT id, nama_kegiatan, tanggal, tempat, deskripsi, alokasi_jp, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at, created_at FROM kegiatan ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'absensi',
    query: `SELECT id, kegiatan_id, user_id, status, waktu_checkin, keterangan FROM absensi ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'sertifikat_presensi',
    query: `SELECT id, kegiatan_id, user_id, nomor_sertifikat, status, recipient_role, issued_at, revoked_at, revoked_reason, created_at FROM sertifikat_presensi ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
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
  {
    name: 'surat_undangan',
    query: `SELECT id, user_id, nomor_surat, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, tempat_kegiatan, agenda, penanggung_jawab, status, created_at, updated_at FROM surat_undangan ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'laporan_kegiatan',
    query: `SELECT id, user_id, program_kerja_id, judul_laporan, periode, status, created_at, updated_at FROM laporan_kegiatan ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'materi',
    query: `SELECT id, judul, deskripsi, kategori, jenjang, jenis, file_url, file_name, file_size, uploaded_by, download_count, created_at FROM materi ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'forum_threads',
    query: `SELECT id, judul, kategori, user_id, is_pinned, reply_count, created_at, updated_at FROM forum_threads ORDER BY id DESC LIMIT 2000`,
  },
  {
    name: 'forum_replies',
    query: `SELECT id, thread_id, user_id, isi, created_at FROM forum_replies ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'calendar_events',
    query: `SELECT id, title, description, event_type, start_date, end_date, start_time, end_time, location, is_all_day, color, kegiatan_id, created_by, created_at, updated_at FROM calendar_events ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'surat_templates',
    query: `SELECT id, nama, jenis, deskripsi, konten, variables, is_active, created_by, created_at, updated_at FROM surat_templates ORDER BY id DESC LIMIT 500`,
  },
  {
    name: 'capaian_pembelajaran',
    query: `SELECT id, mata_pelajaran, fase, teks_cp, elemen_json, regulasi, updated_by, created_at, updated_at FROM capaian_pembelajaran ORDER BY id ASC LIMIT 500`,
  },
  {
    name: 'tenants',
    query: `SELECT id, nama, jenjang, kecamatan, kabupaten, provinsi, alamat_sekretariat, email, no_kontak, logo_url, kop_surat_url, is_active, max_users, created_at, updated_at FROM tenants LIMIT 100`,
  },
  {
    name: 'audit_logs',
    query: `SELECT id, user_id, action, entity_type, entity_id, details, created_at FROM audit_logs ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'program_sertifikat',
    query: `SELECT id, nama_program, jenis_kegiatan, tahun_ajaran, tanggal_mulai, tanggal_selesai, tempat, min_attendance_pct, cert_theme, nomor_surat_prefix, narasumber, status, created_by, created_at FROM program_sertifikat ORDER BY id DESC LIMIT 500`,
  },
  {
    name: 'program_kegiatan_map',
    query: `SELECT program_id, kegiatan_id, urutan FROM program_kegiatan_map ORDER BY program_id DESC, urutan ASC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
  },
  {
    name: 'sertifikat_manual',
    query: `SELECT id, source_type, kegiatan_id, program_id, user_id, nomor_sertifikat, recipient_name, recipient_nip, recipient_school, recipient_role, judul_kegiatan, alokasi_jp, cert_theme, ttd_ketua_nama, ttd_ketua_at, ttd_pengawas_nama, ttd_pengawas_at, status, issued_at, issued_by, revoked_at, created_at FROM sertifikat_manual ORDER BY id DESC LIMIT ${SNAPSHOT_ROW_LIMIT}`,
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
  const nonce = crypto.randomUUID().slice(0, 8);
  const r2Key = `private/backups/snapshots/${day}/d1-snapshot-${safeTs}-${nonce}.json`;

  const tables: Record<string, any[]> = {};
  const skippedTables: string[] = [];
  const usedFallbackTables: string[] = [];
  const truncatedTables: string[] = [];
  let totalRows = 0;
  let exportedTables = 0;

  for (const spec of SNAPSHOT_TABLES) {
    try {
      let res: any;
      try {
        res = await db.prepare(spec.query).all();
      } catch (err) {
        if (!spec.fallbackQuery) throw err;
        usedFallbackTables.push(spec.name);
        res = await db.prepare(spec.fallbackQuery).all();
      }
      const rows = res.results || [];
      if (rows.length >= SNAPSHOT_ROW_LIMIT) {
        truncatedTables.push(spec.name);
      }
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
    used_fallback_tables: usedFallbackTables,
    truncated_tables: truncatedTables,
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

  let prunedCount = 0;
  if (insertedId > 0) {
    try {
      const staleRes = await db.prepare(`
        SELECT id, r2_key
        FROM backup_runs
        WHERE backup_type = 'manual_snapshot'
          AND status = 'completed'
          AND COALESCE(notes, '') NOT LIKE '%[pruned]%'
        ORDER BY created_at DESC, id DESC
        LIMIT 50 OFFSET ?
      `).bind(MAX_RETAINED_MANUAL_SNAPSHOTS).all();

      const staleRows = (staleRes.results || []) as Array<{ id: number; r2_key: string }>;
      for (const row of staleRows) {
        const key = String(row.r2_key || '');
        const rowId = Number(row.id);
        if (!Number.isSafeInteger(rowId) || rowId <= 0) continue;
        if (key === r2Key || key.includes('..') || !SAFE_MANUAL_SNAPSHOT_KEY_RE.test(key)) continue;
        try {
          await storage.delete(key);
          await db.prepare(`
            UPDATE backup_runs
            SET notes = CASE
              WHEN notes IS NULL OR notes = '' THEN '[pruned]'
              WHEN notes NOT LIKE '%[pruned]%' THEN substr(notes, 1, 235) || ' [pruned]'
              ELSE notes
            END
            WHERE id = ?
          `).bind(rowId).run();
          prunedCount++;
        } catch (delErr) {
          console.warn(`[Backup] Failed to prune old manual snapshot ${key}:`, delErr);
        }
      }
    } catch (pruneErr) {
      console.warn('[Backup] Could not prune old manual snapshots:', pruneErr);
    }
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
    used_fallback_tables: usedFallbackTables,
    truncated_tables: truncatedTables,
    pruned_count: prunedCount,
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
