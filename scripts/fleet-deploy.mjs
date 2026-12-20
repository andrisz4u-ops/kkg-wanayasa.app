import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseInstallation, makeWranglerConfig } from './installation-config.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const wranglerBin = resolve(root, 'node_modules/wrangler/bin/wrangler.js');

const shouldMigrate = process.argv.includes('--migrate');
const allowFailedMigration = process.argv.includes('--allow-failed-migration');
const strictMigrate = !allowFailedMigration;

function runNpmScript(scriptName, label) {
  console.log(`\n🔎 ${label}...`);
  const res = spawnSync(`npm run ${scriptName}`, { cwd: root, stdio: 'inherit', shell: true });
  if (res.status !== 0) {
    console.error(`❌ ${label} failed. Aborting fleet deployment.`);
    process.exit(1);
  }
}

console.log('🚀 [FLEET DEPLOY] Starting fleet preflight, build, and deployment...');

// 0. Preflight migration verification before building or touching remote clusters
runNpmScript('check:migrations', '[Preflight] Verifying D1 migration chain');

// 1. Build project once + verify bundle budget
runNpmScript('build', '[1/4] Building application bundle');
runNpmScript('check:build-budget', '[2/4] Checking bundle size budgets');

// 2. Discover all installations
const installationsDir = resolve(root, 'installations');
const files = await readdir(installationsDir);
const profiles = [];

for (const file of files) {
  if (file.endsWith('.json') && !file.includes('example')) {
    const raw = JSON.parse(await readFile(resolve(installationsDir, file), 'utf8'));
    profiles.push(raw);
  }
}

console.log(`\n📋 [3/4] Found ${profiles.length} cluster installations + 1 primary (kkg-wanayasa).`);

// Ensure each cluster's wrangler.json exists (generated on the fly on CI/CD)
for (const p of profiles) {
  const cfg = parseInstallation(p);
  const clusterDir = resolve(root, '.installations', cfg.slug);
  await mkdir(clusterDir, { recursive: true });
  await writeFile(resolve(clusterDir, 'wrangler.json'), JSON.stringify(makeWranglerConfig(cfg), null, 2));
}

// Helper to run wrangler
let hasFailure = false;
function runWrangler(args, cwd = root) {
  const res = spawnSync(process.execPath, [wranglerBin, ...args], {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });
  if (res.status !== 0) {
    hasFailure = true;
    console.error(`❌ Command failed: wrangler ${args.join(' ')}`);
  }
  return res.status === 0;
}

// Track clusters whose remote D1 migration failed (blocks Pages deploy when --strict-migrate is set)
const failedMigrationTargets = new Set();

// Optional DB migration across all (Wrangler auto-skips confirmation prompt in CI/non-interactive TTY)
if (shouldMigrate) {
  console.log('\n🗄️ Applying D1 migrations across fleet...');
  console.log('-> Migrating primary: kkg-wanayasa-db');
  const primaryMigrated = runWrangler(['d1', 'migrations', 'apply', 'kkg-wanayasa-db', '--remote']);
  if (!primaryMigrated) {
    failedMigrationTargets.add('primary');
    console.error(strictMigrate
      ? '⚠️ Skipping Pages deploy for primary (kkg-wanayasa) because D1 migration failed (--strict-migrate).'
      : '⚠️ Primary D1 migration reported an error; continuing Pages deploy (pass --strict-migrate to skip).');
  }

  for (const p of profiles) {
    console.log(`-> Migrating ${p.databaseName} (${p.slug})`);
    const ok = runWrangler([
      'd1', 'migrations', 'apply', p.databaseName, '--remote',
      '--config', resolve(root, '.installations', p.slug, 'wrangler.json'),
    ]);
    if (!ok) {
      failedMigrationTargets.add(p.slug);
      console.error(strictMigrate
        ? `⚠️ Skipping Pages deploy for cluster ${p.projectName} (${p.slug}) because D1 migration failed (--strict-migrate).`
        : `⚠️ Cluster ${p.projectName} D1 migration reported an error; continuing Pages deploy (pass --strict-migrate to skip).`);
    }
  }
}

// 4. Deploy to all Pages projects
console.log('\n🌐 [4/4] Deploying to Cloudflare Pages fleet...');

// 4a. Primary (kkg-wanayasa)
if (!strictMigrate || !failedMigrationTargets.has('primary')) {
  console.log('\n--> Deploying Primary: kkg-wanayasa (ruangkkg.my.id)...');
  runWrangler(['pages', 'deploy', resolve(root, 'dist'), '--project-name', 'kkg-wanayasa', '--commit-dirty=true']);
}

// 4b. Each cluster installation
for (const p of profiles) {
  if (strictMigrate && failedMigrationTargets.has(p.slug)) continue;
  console.log(`\n--> Deploying Cluster: ${p.projectName} (${p.slug})...`);
  const clusterDir = resolve(root, '.installations', p.slug);
  runWrangler(['pages', 'deploy', resolve(root, 'dist'), '--project-name', p.projectName, '--commit-dirty=true'], clusterDir);
}

if (hasFailure) {
  console.error('\n❌ [FLEET DEPLOY FAILED] One or more migrations or deployments failed.');
  process.exit(1);
}

console.log('\n✨ [FLEET DEPLOY COMPLETE] All clusters updated successfully!');
