#!/usr/bin/env node
/**
 * Automated Fleet D1 Backup to Private R2 Storage
 * Exports each cluster's remote Cloudflare D1 database as SQL, gzips it with SHA-256 checksum,
 * uploads to `<bucket>/private/backups/d1/<YYYY-MM-DD>/<db>-<ts>.sql.gz` (blocked from public /api/files/*),
 * and records the run (completed or failed) in `backup_runs` for DR auditability.
 *
 * Requires CLOUDFLARE_API_TOKEN with Account > D1: Edit AND Account > Workers R2 Storage: Edit.
 *
 * Usage:
 *   node scripts/backup-d1-fleet.mjs
 *   node scripts/backup-d1-fleet.mjs --dry-run
 *   node scripts/backup-d1-fleet.mjs --cluster kkg-kiarapedes
 */
import { readdir, readFile, mkdir, writeFile, rm, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseInstallation, makeWranglerConfig } from './installation-config.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wranglerBin = resolve(root, 'node_modules/wrangler/bin/wrangler.js');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const clusterArgIdx = args.indexOf('--cluster');
let onlyCluster = null;
if (clusterArgIdx >= 0) {
  const val = args[clusterArgIdx + 1];
  if (!val || val.startsWith('--') || !/^[a-z0-9-]+$/.test(val)) {
    console.error('❌ Invalid or missing value for --cluster (expected lowercase slug like kkg-kiarapedes).');
    process.exit(1);
  }
  onlyCluster = val;
}

function runWrangler(wranglerArgs, cwd = root) {
  const res = spawnSync(process.execPath, [wranglerBin, ...wranglerArgs], {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });
  return res.status === 0;
}

function recordLedgerRow(target, { r2Key, sizeBytes, sha256, status, notes }) {
  const esc = (s) => String(s || '').replace(/'/g, "''").slice(0, 250);
  const ledgerSql = `INSERT INTO backup_runs (backup_type, r2_key, size_bytes, tables_count, row_count, checksum_sha256, status, notes) VALUES ('scheduled_sql', '${esc(r2Key)}', ${Math.max(0, Math.floor(sizeBytes || 0))}, 0, 0, ${sha256 ? `'${esc(sha256)}'` : 'NULL'}, '${status === 'completed' ? 'completed' : 'failed'}', '${esc(notes)}');`;
  const execArgs = ['d1', 'execute', target.databaseName, '--remote', '--command', ledgerSql];
  if (target.configPath) execArgs.push('--config', target.configPath);
  return runWrangler(execArgs);
}

async function discoverTargets() {
  const targets = [
    {
      slug: 'kkg-wanayasa',
      databaseName: 'kkg-wanayasa-db',
      bucketName: 'kkg-wanayasa-storage',
      configPath: null,
    },
  ];

  const installationsDir = resolve(root, 'installations');
  const files = await readdir(installationsDir);
  for (const file of files) {
    if (!file.endsWith('.json') || file.includes('example')) continue;
    const raw = JSON.parse(await readFile(resolve(installationsDir, file), 'utf8'));
    const cfg = parseInstallation(raw);
    const clusterDir = resolve(root, '.installations', cfg.slug);
    const configPath = resolve(clusterDir, 'wrangler.json');
    if (!dryRun) {
      await mkdir(clusterDir, { recursive: true });
      await writeFile(configPath, JSON.stringify(makeWranglerConfig(cfg), null, 2));
    }
    targets.push({
      slug: cfg.slug,
      databaseName: cfg.databaseName,
      bucketName: cfg.bucketName,
      configPath,
    });
  }

  return onlyCluster ? targets.filter(t => t.slug === onlyCluster) : targets;
}

const targets = await discoverTargets();
if (!targets.length) {
  console.error(`❌ No matching cluster found${onlyCluster ? ` for "${onlyCluster}"` : ''}.`);
  process.exit(1);
}

const now = new Date();
const iso = now.toISOString();
const day = iso.slice(0, 10);
const safeTs = iso.replace(/[:.]/g, '-');
const workDir = join(tmpdir(), `ruangkkg-d1-backup-${safeTs}`);

console.log(`🗄️ [D1 BACKUP] Starting ${dryRun ? 'DRY-RUN ' : ''}backup for ${targets.length} cluster(s) (${day})...`);

if (dryRun) {
  for (const t of targets) {
    const r2Key = `private/backups/d1/${day}/${t.databaseName}-${safeTs}.sql.gz`;
    console.log(`  • [DRY-RUN] ${t.slug}: ${t.databaseName} -> r2://${t.bucketName}/${r2Key}`);
  }
  console.log('✅ [D1 BACKUP] Dry-run complete.');
  process.exit(0);
}

await mkdir(workDir, { recursive: true });
let failures = 0;

try {
  for (const target of targets) {
    console.log(`\n📦 Backing up ${target.slug} (${target.databaseName} -> ${target.bucketName})...`);
    const sqlPath = join(workDir, `${target.databaseName}.sql`);
    const gzPath = join(workDir, `${target.databaseName}.sql.gz`);
    const r2Key = `private/backups/d1/${day}/${target.databaseName}-${safeTs}.sql.gz`;

    const exportArgs = ['d1', 'export', target.databaseName, '--remote', '--output', sqlPath];
    if (target.configPath) exportArgs.push('--config', target.configPath);

    if (!runWrangler(exportArgs)) {
      console.error(`❌ D1 export failed for ${target.slug}`);
      recordLedgerRow(target, { r2Key, sizeBytes: 0, sha256: null, status: 'failed', notes: 'D1 export failed' });
      failures++;
      continue;
    }

    const sqlBuf = await readFile(sqlPath);
    const gzBuf = gzipSync(sqlBuf, { level: 9 });
    await writeFile(gzPath, gzBuf);
    const sha256 = createHash('sha256').update(gzBuf).digest('hex');
    const gzSize = (await stat(gzPath)).size;

    const putArgs = [
      'r2', 'object', 'put', `${target.bucketName}/${r2Key}`,
      '--file', gzPath,
      '--remote',
      '--content-type', 'application/gzip',
    ];
    if (!runWrangler(putArgs)) {
      console.error(`❌ R2 upload failed for ${target.slug}`);
      recordLedgerRow(target, { r2Key, sizeBytes: gzSize, sha256, status: 'failed', notes: 'R2 upload failed (verify Workers R2 Storage: Edit permission)' });
      failures++;
      continue;
    }

    const ledgerOk = recordLedgerRow(target, {
      r2Key,
      sizeBytes: gzSize,
      sha256,
      status: 'completed',
      notes: `Scheduled SQL export (${sqlBuf.byteLength}B raw -> ${gzSize}B gz)`,
    });
    if (!ledgerOk) {
      console.warn(`⚠️ ${target.slug}: backup uploaded to R2, but backup_runs ledger insert failed.`);
    }

    console.log(`✅ ${target.slug}: uploaded ${(gzSize / 1024).toFixed(1)} KB (sha256:${sha256.slice(0, 12)}) -> ${r2Key}`);
  }
} finally {
  await rm(workDir, { recursive: true, force: true }).catch(() => {});
}

if (failures > 0) {
  console.error(`\n❌ [D1 BACKUP] Completed with ${failures} failure(s).`);
  process.exit(1);
}

console.log('\n✨ [D1 BACKUP] All clusters backed up safely to private R2!');
