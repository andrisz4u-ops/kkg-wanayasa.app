/**
 * Pure retention & safety helpers for automated D1 -> R2 fleet backups.
 * Separated into a standalone module so unit tests can verify every edge case
 * without invoking Wrangler subprocesses.
 */

export const DEFAULT_BACKUP_RETENTION_COUNT = 4;
export const MIN_BACKUP_RETENTION_COUNT = 1;
export const MAX_BACKUP_RETENTION_COUNT = 52;

const SAFE_SCHEDULED_BACKUP_KEY_RE = /^private\/backups\/d1\/\d{4}-\d{2}-\d{2}\/[a-zA-Z0-9._-]+\.sql\.gz$/;

export function parseKeepCount(rawValue, fallback = DEFAULT_BACKUP_RETENTION_COUNT) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback;
  }
  const str = String(rawValue).trim();
  if (!/^\d+$/.test(str)) {
    throw new Error(`Invalid retention keep count "${rawValue}" (expected integer ${MIN_BACKUP_RETENTION_COUNT}-${MAX_BACKUP_RETENTION_COUNT}).`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num < MIN_BACKUP_RETENTION_COUNT || num > MAX_BACKUP_RETENTION_COUNT) {
    throw new Error(`Retention keep count out of range: ${num} (expected ${MIN_BACKUP_RETENTION_COUNT}-${MAX_BACKUP_RETENTION_COUNT}).`);
  }
  return num;
}

export function isSafeScheduledBackupKey(key) {
  if (typeof key !== 'string') return false;
  if (key.includes('..') || key.includes('\\')) return false;
  return SAFE_SCHEDULED_BACKUP_KEY_RE.test(key);
}

export function buildPruneCandidatesSql(keepCount) {
  const safeKeep = parseKeepCount(keepCount);
  return `SELECT id, r2_key FROM backup_runs WHERE backup_type = 'scheduled_sql' AND status = 'completed' AND COALESCE(notes, '') NOT LIKE '%[pruned]%' ORDER BY created_at DESC, id DESC LIMIT 100 OFFSET ${safeKeep};`;
}

export function buildMarkPrunedSql(rowId) {
  const id = Number(rowId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error(`Invalid backup_runs row id: ${rowId}`);
  }
  return `UPDATE backup_runs SET notes = CASE WHEN notes IS NULL OR notes = '' THEN '[pruned]' WHEN notes NOT LIKE '%[pruned]%' THEN substr(notes, 1, 235) || ' [pruned]' ELSE notes END WHERE id = ${id};`;
}

/**
 * Extracts `results` rows from `wrangler d1 execute --json` stdout, tolerating
 * non-JSON prefix/suffix diagnostic lines (e.g., proxy notices or log file footers).
 */
export function parseWranglerD1Json(stdout) {
  const text = String(stdout || '').trim();
  if (!text) return [];

  const tryExtract = (candidate) => {
    const parsed = JSON.parse(candidate);
    if (!Array.isArray(parsed)) return null;
    const first = parsed[0];
    if (!first || typeof first !== 'object') return [];
    return Array.isArray(first.results) ? first.results : [];
  };

  try {
    const direct = tryExtract(text);
    if (direct !== null) return direct;
  } catch {
    // Fall through to bracket extraction when Wrangler prints diagnostic banners.
  }

  const start = text.search(/^\s*\[/m);
  const end = text.lastIndexOf(']');
  if (start >= 0 && end > start) {
    try {
      const sliced = tryExtract(text.slice(start, end + 1));
      if (sliced !== null) return sliced;
    } catch {
      // Ignore parse failure and fall through
    }
  }

  throw new Error('Failed to parse JSON output from wrangler d1 execute');
}
