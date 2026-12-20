#!/usr/bin/env node
/**
 * Build-time Atomic ESM Asset Fingerprinting & Service Worker Cache-Version Stamper
 * - Computes a deterministic composite SHA-256 buildHash across all CSS/JS assets under dist/static/
 * - Stamps ALL relative ESM imports (named, dynamic, AND bare side-effect imports) inside dist/static/js/
 *   with the unified `?h=<buildHash>` so the entire browser ESM module graph moves atomically with ZERO duplicate singletons
 * - Stamps dist/sw.js CACHE_VERSION automatically with `build-<buildHash>`
 * - Writes dist/static/asset-manifest.json for build diagnostics
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(root, 'dist');
const staticDir = resolve(distDir, 'static');

async function walkFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...await walkFiles(full));
    } else if (entry.isFile() && /\.(?:js|css)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

const files = (await walkFiles(staticDir)).sort();
const manifestFiles = {};
const compositeHash = createHash('sha256');

for (const filePath of files) {
  const content = await readFile(filePath);
  const hash = createHash('sha256').update(content).digest('hex').slice(0, 10);
  const webPath = '/' + relative(distDir, filePath).split('\\').join('/');
  manifestFiles[webPath] = hash;
  compositeHash.update(`${webPath}:${hash}\n`);
}

const buildHash = compositeHash.digest('hex').slice(0, 12);

// Rewrite ALL relative static ESM imports (including bare side-effect `import './foo.js';`) with unified buildHash
const jsFiles = files.filter(f => f.endsWith('.js') && relative(staticDir, f).split('\\').join('/').startsWith('js/'));
const importRegex = /(from\s+['"]|import\s*\(\s*['"]|import\s+['"])(\.\.?\/[^'"]+?\.js)(?:\?[^'"]*)?(['"])/g;

let stampedImports = 0;
for (const jsFile of jsFiles) {
  const original = await readFile(jsFile, 'utf8');
  const currentWebDir = '/' + dirname(relative(distDir, jsFile)).split('\\').join('/');
  let changed = false;

  const updated = original.replace(importRegex, (match, prefix, specifier, quote) => {
    const targetWebPath = posix.normalize(posix.join(currentWebDir, specifier));
    if (!manifestFiles[targetWebPath]) return match;
    changed = true;
    stampedImports++;
    return `${prefix}${specifier}?h=${buildHash}${quote}`;
  });

  if (changed) {
    await writeFile(jsFile, updated, 'utf8');
  }
}

// Stamp dist/sw.js CACHE_VERSION with buildHash
const distSwPath = resolve(distDir, 'sw.js');
try {
  const swSrc = await readFile(distSwPath, 'utf8');
  const stampedSw = swSrc.replace(
    /const CACHE_VERSION = ['"][^'"]+['"];/,
    `const CACHE_VERSION = 'build-${buildHash}';`,
  );
  await writeFile(distSwPath, stampedSw, 'utf8');
} catch {
  // Optional if sw.js wasn't copied to dist
}

await writeFile(
  resolve(staticDir, 'asset-manifest.json'),
  JSON.stringify({ buildHash, generatedAt: new Date().toISOString(), files: manifestFiles }, null, 2),
  'utf8',
);

console.log(`[AssetStamp] buildHash=${buildHash} files=${files.length} stampedImports=${stampedImports}`);
