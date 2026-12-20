import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import authRoutes from './routes/auth';
import suratRoutes from './routes/surat';
import prokerRoutes from './routes/proker';
import absensiRoutes from './routes/absensi';
import guruRoutes from './routes/guru';
import pengumumanRoutes from './routes/pengumuman';
import forumRoutes from './routes/forum';
import materiRoutes from './routes/materi';
import adminRoutes from './routes/admin';
import filesRoutes from './routes/files';
import dashboardRoutes from './routes/dashboard';
import calendarRoutes from './routes/calendar';
import templatesRoutes from './routes/templates';
import sekolahRoutes from './routes/sekolah';
import settingsRoutes from './routes/settings';
import profileRoutes from './routes/profile';
import notificationRoutes from './routes/notifications';
import laporanRoutes from './routes/laporan';
import analisisCpRoutes from './routes/analisis-cp';
import programSekolahRoutes from './routes/program-sekolah';
import rppRoutes from './routes/rpp';
import kisiRoutes from './routes/kisi';
import presentationRoutes from './routes/presentation';
import aiJobsRoutes from './routes/ai-jobs';
import ttsRoutes from './routes/tts';
import banksoalRoutes from './routes/banksoal';
import tenantRoutes from './routes/tenants';
import sertifikatRoutes from './routes/sertifikat';
import documentDraftsRoutes from './routes/document-drafts';
import pedagogyQualityRoutes from './routes/pedagogy-quality';
import assessmentAssetsRoutes from './routes/assessment-assets';
import pengawasRoutes from './routes/pengawas';
import { renderHTML } from './templates/layout';
import { rateLimitMiddleware, RATE_LIMITS } from './lib/ratelimit';
import { successResponse, Errors } from './lib/response';
import { hashPassword, getCurrentUser, getCookie } from './lib/auth';
import { requireAIAdmission } from './lib/ai-admission';
import { getSentryOptions, withSentryRequest, captureError } from './lib/sentry';
import { loggingMiddleware, logger, initLoggerEnv } from './lib/logger';
import { csrfMiddleware, getOrCreateCSRFToken } from './lib/csrf';
import { allowedCorsOrigin } from './lib/cors-origin';
import { DEFAULT_TENANT_ID } from './lib/tenant';
import { getOrganizationSettings, usesPurwakartaContent } from './lib/organization';
import { validateEnv, reportEnvIssue } from './lib/env';
import { hasEncryptionKey } from './lib/crypto';
import type { AppBindings, AppVariables } from './types/env';

const app = new Hono<{ Bindings: AppBindings, Variables: AppVariables }>();

// Fail-safe configuration; production is the default unless explicitly selected.
app.use('*', async (c, next) => {
  if (['/api/init-db', '/api/db-patch/fix-notifications'].includes(c.req.path) && c.env.ENVIRONMENT !== 'development') return c.notFound();
  const validation = validateEnv(c.env as Record<string, unknown>);
  if (!validation.ok) {
    reportEnvIssue(`Konfigurasi tidak valid: ${validation.errors.join(', ')}`);
    c.header('Cache-Control', 'no-store');
    return c.json({ success: false, error: { code: 'CONFIGURATION_ERROR', message: 'Konfigurasi layanan belum siap. Hubungi administrator.' } }, 503);
  }
  c.env = { ...c.env, ...validation.env }; // Preserve DB, R2, AI and feature bindings.
  for (const warning of validation.warnings) reportEnvIssue(warning);
  await next();
});

// Initialize Sentry error tracking & logger environment
app.use('*', async (c, next) => {
  initLoggerEnv(c.env);
  const options = getSentryOptions(c.env);
  let executionContext: ExecutionContext | undefined;
  try {
    executionContext = c.executionCtx;
  } catch {
    // Some test/runtime adapters expose executionCtx through a throwing getter.
  }
  const context = executionContext && typeof executionContext.waitUntil === 'function' ? executionContext : undefined;
  return withSentryRequest(options, c.req.raw as Request<unknown, IncomingRequestCfProperties<unknown>>, context, async () => {
    await next();
    return c.res;
  });
});

// Global error handler with Sentry
app.onError((err, c) => {
  console.error('Global error:', err);

  // Capture error in Sentry
  captureError(err, {
    path: c.req.path,
    method: c.req.method,
    userAgent: c.req.header('user-agent')
  });

  // Return user-friendly error
  return Errors.internal(c, 'Terjadi kesalahan internal. Tim kami telah diberitahu.');
});

// Logging Middleware
app.use('/api/*', loggingMiddleware());

// Security Headers
app.use('*', secureHeaders({
  xFrameOptions: 'DENY',
  xContentTypeOptions: 'nosniff',
  referrerPolicy: 'strict-origin-when-cross-origin',
  crossOriginResourcePolicy: 'cross-origin',
  strictTransportSecurity: 'max-age=31536000; includeSubDomains',
}));

// CORS - with proper configuration
app.use('/api/*', cors({
  origin: (origin, c) => allowedCorsOrigin(origin, c.req.url, c.env.ENVIRONMENT, c.env.CORS_ORIGINS),
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-AI-Job-Id', 'X-AI-Force-New', 'X-Assessment-Replay-Only'],
  credentials: true,
  maxAge: 86400,
}));

// Requests for additional organizations must stay closed until every data
// route enforces tenant ownership, not only the organization settings route.
app.use('/api/*', async (c, next) => {
  const requestedTenant = c.req.header('X-Tenant-ID')?.trim();
  if (requestedTenant && requestedTenant !== DEFAULT_TENANT_ID) {
    return Errors.forbidden(c, 'Akses organisasi ini belum tersedia.');
  }
  await next();
});

// Only calendar-bound Kaldik/Prota/Promes/RPE endpoints embed Purwakarta Kaldik dates;
// general Program Sekolah templates dynamically strip Purwakarta Perbup/TdBA via getLegalListForProgram.
app.use('/api/*', async (c, next) => {
  const regional = /^\/api\/program-sekolah\/kaldik-(?:events|excel)\b/.test(c.req.path)
    || /^\/api\/analisis-cp\/docx\/(prota|promes|rpe)$/.test(c.req.path);
  if (regional && (c.env.REGION_PROFILE === 'custom' || !await usesPurwakartaContent(c.env.DB))) {
    return c.json({ success: false, error: { code: 'REGIONAL_CONTENT_UNAVAILABLE', message: 'Template ini memuat regulasi Purwakarta. Profil kalender dan program daerah Anda belum tersedia.' } }, 409);
  }
  await next();
});

// Hide maintenance routes before CSRF and other request processing in production.
const requireLocalMaintenance = async (c: any, next: () => Promise<void>) => {
  if (c.env.ENVIRONMENT !== 'development') return c.notFound();
  await next();
};
app.use('/api/init-db', requireLocalMaintenance);
app.use('/api/db-patch/fix-notifications', requireLocalMaintenance);

// General rate limiting for all API routes
app.use('/api/*', rateLimitMiddleware(RATE_LIMITS.api));

// CSRF Protection Middleware (validates token on POST/PUT/DELETE)
app.use('/api/*', csrfMiddleware());

// Prevent caching of authenticated/dynamic API JSON responses by browsers/SW unless overridden (e.g. public /api/files/*)
app.use('/api/*', async (c, next) => {
  await next();
  if (!c.res.headers.has('Cache-Control')) {
    c.header('Cache-Control', 'no-store');
  }
});

// Cache-Control headers for static files
// Prevent browser from aggressively caching JS/CSS files
app.use('/static/*', async (c, next) => {
  await next();
  const path = c.req.path;
  if (path.endsWith('.js') || path.endsWith('.css')) {
    // JS and CSS: must revalidate every time
    c.header('Cache-Control', 'no-cache, must-revalidate');
    c.header('Pragma', 'no-cache');
  } else if (/\.(png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf)$/.test(path)) {
    // Images and fonts: cache for 1 day
    c.header('Cache-Control', 'public, max-age=86400');
  }
});

// API Routes
app.route('/api/auth', authRoutes);
app.route('/api/surat', suratRoutes);
app.route('/api/proker', prokerRoutes);
app.route('/api/absensi', absensiRoutes);
app.route('/api/guru', guruRoutes);
app.route('/api/pengumuman', pengumumanRoutes);
app.route('/api/forum', forumRoutes);
app.route('/api/materi', materiRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/files', filesRoutes);
app.route('/api/laporan', laporanRoutes);
app.route('/api/dashboard', dashboardRoutes);
app.route('/api/calendar', calendarRoutes);
app.route('/api/templates', templatesRoutes);
app.route('/api/sekolah', sekolahRoutes);
app.route('/api/settings', settingsRoutes);
app.route('/api/profile', profileRoutes);
app.route('/api/notifications', notificationRoutes);
app.route('/api/analisis-cp', analisisCpRoutes);
app.route('/api/program-sekolah', programSekolahRoutes);
app.route('/api/rpp', rppRoutes);
app.route('/api/kisi', kisiRoutes);
app.route('/api/presentation', presentationRoutes);
app.route('/api/ai-jobs', aiJobsRoutes);
app.route('/api/tts', ttsRoutes);
app.route('/api/banksoal', banksoalRoutes);
app.route('/api/tenants', tenantRoutes);
app.route('/api/sertifikat', sertifikatRoutes);
app.route('/api/document-drafts', documentDraftsRoutes);
app.route('/api/pedagogy-quality', pedagogyQualityRoutes);
app.route('/api/assessment-assets', assessmentAssetsRoutes);
app.route('/api/pengawas', pengawasRoutes);

// Public endpoint for active AI providers (returns non-sensitive metadata for model selectors)
app.get('/api/ai-providers/active', async (c) => {
  try {
    const result = await c.env.DB.prepare(
      "SELECT id, name, slug, api_type, model, priority, CASE WHEN (api_type = 'custom_proxy' AND TRIM(COALESCE(base_url, '')) <> '') OR (api_key IS NOT NULL AND TRIM(api_key) NOT IN ('', '[]')) THEN 1 ELSE 0 END AS configured FROM ai_providers WHERE is_active = 1 AND COALESCE(capability, 'text') != 'image' ORDER BY priority ASC"
    ).all();
    return successResponse(c, result.results || []);
  } catch (e: any) {
    console.error('List active AI providers error:', e);
    return Errors.internal(c);
  }
});

// Admin-only middleware helper
const requireAdminOnly = async (c: any, next: () => Promise<void>) => {
  const sessionId = getCookie(c.req.header('Cookie') || c.req.header('cookie'), 'session')
    || c.req.header('x-session-id')
    || c.req.header('authorization')?.replace('Bearer ', '');
  const user: any = await getCurrentUser(c.env.DB, sessionId);
  if (!user || (user.role !== 'admin' && user.role !== 'super_admin')) {
    return Errors.forbidden(c, 'Endpoint ini hanya untuk administrator');
  }
  c.set('user', user);
  await next();
};


// Health check endpoint (for uptime monitoring)
app.get('/api/health', async (c) => {
  const checks = {
    database: false,
    timestamp: new Date().toISOString(),
    version: '2.0.0',
    environment: c.env.ENVIRONMENT || 'production'
  };

  try {
    // Check database connection
    await c.env.DB.prepare('SELECT 1').first();
    checks.database = true;
  } catch (e) {
    console.error('Database health check failed:', e);
  }

  const isHealthy = checks.database;

  return successResponse(c, {
    status: !isHealthy ? 'unhealthy' : hasEncryptionKey(c.env) ? 'healthy' : 'degraded',
    ...checks,
    features: { credential_encryption: hasEncryptionKey(c.env) },
    uptime: 'running' // Cloudflare Workers don't have traditional uptime
  }, isHealthy ? 'OK' : 'Service unhealthy', isHealthy ? 200 : 503);
});

// Detailed health check (admin only)
app.get('/api/health/detailed', requireAdminOnly, async (c) => {
  const startTime = Date.now();
  const checks = {
    database: { status: false, latency: 0 },
    sentry: { status: false, configured: false },
    credential_encryption: { configured: hasEncryptionKey(c.env) },
    timestamp: new Date().toISOString(),
    version: '2.0.0'
  };

  // Database check
  try {
    const dbStart = Date.now();
    await c.env.DB.prepare('SELECT COUNT(*) as count FROM users').first();
    checks.database = {
      status: true,
      latency: Date.now() - dbStart
    };
  } catch (e: any) {
    checks.database = { status: false, latency: 0, error: 'Connection failed' } as any;
  }

  // Sentry check
  checks.sentry = {
    status: !!c.env.SENTRY_DSN,
    configured: !!c.env.SENTRY_DSN
  };

  const totalLatency = Date.now() - startTime;
  const allHealthy = checks.database.status;

  return successResponse(c, {
    status: allHealthy ? 'healthy' : 'degraded',
    checks,
    totalLatency,
    uptime: 'running'
  });
});

// AI Diagnostic Endpoint (Admin Only) — reveals real Bedrock errors
app.get('/api/ai-diagnostic', requireAdminOnly, requireAIAdmission, async (c) => {
  const results: any = {};

  // 1. Check which env vars are present (without exposing values)
  const envKeys = ['BEDROCK_API_KEY', 'BEDROCK_REGION', 'MISTRAL_API_KEY', 'GEMINI_API_KEY', 'VERTEX_API_KEY', 'Z_AI_API_KEY', 'ANTHROPIC_API_KEY', 'AI_BACKEND_KEY'];
  results.env_vars = {};
  for (const k of envKeys) {
    const val = (c.env as any)[k];
    if (!val) {
      results.env_vars[k] = '❌ NOT SET';
    } else if (typeof val !== 'string') {
      results.env_vars[k] = `⚠️ NOT A STRING (type: ${typeof val})`;
    } else {
      results.env_vars[k] = `✅ SET (${val.length} chars)`;
    }
  }

  // 2. Check DB settings
  try {
    const dbSettings: any = await c.env.DB.prepare(
      "SELECT key, value FROM settings WHERE key IN ('mistral_api_key', 'z_ai_api_key', 'gemini_api_key', 'bedrock_api_key', 'vertex_api_key')"
    ).all();
    results.db_settings = {};
    for (const row of (dbSettings.results || [])) {
      const val = row.value;
      results.db_settings[row.key] = val ? `SET (${val.length} chars)` : 'EMPTY';
    }
    if (Object.keys(results.db_settings).length === 0) {
      results.db_settings = 'No AI keys found in DB settings';
    }
  } catch (e: any) {
    console.error('AI diagnostic DB error:', e);
    results.db_settings = 'DB Error: gagal membaca konfigurasi';
  }

  // 3. Actually test Bedrock with a tiny call
  results.bedrock_test = {};
  const bedrockKey = (c.env as any).BEDROCK_API_KEY;
  const bedrockRegion = (c.env as any).BEDROCK_REGION;
  results.bedrock_test.region_raw = bedrockRegion ? `"${bedrockRegion}" (type: ${typeof bedrockRegion}, length: ${String(bedrockRegion).length})` : 'NOT SET (will default to us-east-1)';
  
  const effectiveRegion = (typeof bedrockRegion === 'string' && bedrockRegion.trim().length > 0) ? bedrockRegion.trim() : 'us-east-1';
  results.bedrock_test.effective_region = effectiveRegion;

  if (!bedrockKey) {
    results.bedrock_test.status = '❌ SKIPPED - No BEDROCK_API_KEY';
  } else {
    const modelId = 'global.anthropic.claude-sonnet-4-6';
    const endpoint = `https://bedrock-runtime.${effectiveRegion}.amazonaws.com/model/${encodeURIComponent(modelId)}/invoke`;
    results.bedrock_test.endpoint = endpoint;

    try {
      const testBody = JSON.stringify({
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Say "OK"' }]
      });

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${String(bedrockKey).trim()}`,
        },
        body: testBody,
      });

      if (response.ok) {
        const data: any = await response.json();
        results.bedrock_test.status = '✅ SUCCESS';
        results.bedrock_test.response_model = data?.model || 'unknown';
        const rawText = Array.isArray(data?.content)
          ? data.content.map((b: any) => b.text || b.thinking || '').filter(Boolean).join('\n')
          : (data?.content || '');
        results.bedrock_test.response_text = rawText || '';
        results.bedrock_test.usage = data?.usage || {};
      } else {
        await response.text().catch(() => '');
        results.bedrock_test.status = `❌ FAILED (HTTP ${response.status})`;
      }
    } catch (e: any) {
      results.bedrock_test.status = '❌ EXCEPTION';
    }
  }

  // 4. Test Mistral (quick check)
  const mistralKey = (c.env as any).MISTRAL_API_KEY;
  results.mistral_test = mistralKey ? `✅ Key present (${String(mistralKey).length} chars)` : '❌ NOT SET';

  return successResponse(c, results);
});

// Fix Notifications Table (Admin Only - Temporary)
app.post('/api/db-patch/fix-notifications', requireLocalMaintenance, requireAdminOnly, async (c) => {
  try {
    await c.env.DB.prepare(`
            CREATE TABLE IF NOT EXISTS notifications (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              user_id INTEGER NOT NULL,
              type TEXT NOT NULL DEFAULT 'info',
              title TEXT NOT NULL,
              message TEXT NOT NULL,
              link TEXT,
              is_read INTEGER DEFAULT 0,
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `).run();

    // Add indexes separately
    await c.env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);').run();
    await c.env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read);').run();

    return c.text("Notifications table created successfully!");
  } catch (e: any) {
    return c.text("Error fixing notifications: " + e.message);
  }
});



// DB init endpoint (Admin Only - for first setup)
app.post('/api/init-db', requireLocalMaintenance, requireAdminOnly, async (c) => {
  try {
    // Read and execute migration
    const schema = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('admin','user')),
  nip TEXT, nik TEXT, mata_pelajaran TEXT, sekolah TEXT, no_hp TEXT, alamat TEXT, foto_url TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at DATETIME NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS surat_undangan (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, nomor_surat TEXT,
  jenis_kegiatan TEXT NOT NULL, tanggal_kegiatan TEXT NOT NULL, waktu_kegiatan TEXT NOT NULL,
  tempat_kegiatan TEXT NOT NULL, agenda TEXT NOT NULL, peserta TEXT, penutup TEXT, 
  penanggung_jawab TEXT, isi_surat TEXT, status TEXT DEFAULT 'draft',
  tipe_surat TEXT DEFAULT 'undangan', metadata TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS program_kerja (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, tahun_ajaran TEXT NOT NULL,
  visi TEXT, misi TEXT, kegiatan TEXT, analisis_kebutuhan TEXT, isi_dokumen TEXT, 
  status TEXT DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS kegiatan (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nama_kegiatan TEXT NOT NULL, tanggal TEXT NOT NULL,
  waktu_mulai TEXT, waktu_selesai TEXT, tempat TEXT, deskripsi TEXT, created_by INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS absensi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kegiatan_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  waktu_checkin DATETIME DEFAULT CURRENT_TIMESTAMP, keterangan TEXT,
  FOREIGN KEY (kegiatan_id) REFERENCES kegiatan(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id), UNIQUE(kegiatan_id, user_id)
);
CREATE TABLE IF NOT EXISTS materi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, judul TEXT NOT NULL, deskripsi TEXT, kategori TEXT,
  jenjang TEXT, jenis TEXT, file_url TEXT, file_key TEXT, file_name TEXT, file_size INTEGER,
  uploaded_by INTEGER NOT NULL, download_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (uploaded_by) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS materi_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  materi_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
  komentar TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (materi_id) REFERENCES materi(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE(materi_id, user_id)
);
CREATE TABLE IF NOT EXISTS pengumuman (
  id INTEGER PRIMARY KEY AUTOINCREMENT, judul TEXT NOT NULL, isi TEXT NOT NULL,
  kategori TEXT DEFAULT 'umum', is_pinned INTEGER DEFAULT 0, created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS forum_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT, judul TEXT NOT NULL, isi TEXT NOT NULL, kategori TEXT,
  user_id INTEGER NOT NULL, is_pinned INTEGER DEFAULT 0, reply_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS forum_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT, thread_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  isi TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (thread_id) REFERENCES forum_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_surat_user ON surat_undangan(user_id);
CREATE INDEX IF NOT EXISTS idx_proker_user ON program_kerja(user_id);
CREATE INDEX IF NOT EXISTS idx_absensi_kegiatan ON absensi(kegiatan_id);
CREATE INDEX IF NOT EXISTS idx_absensi_user ON absensi(user_id);
CREATE INDEX IF NOT EXISTS idx_materi_kategori ON materi(kategori);
CREATE INDEX IF NOT EXISTS idx_forum_threads_user ON forum_threads(user_id);
CREATE INDEX IF NOT EXISTS idx_forum_replies_thread ON forum_replies(thread_id);
CREATE INDEX IF NOT EXISTS idx_materi_reviews_materi ON materi_reviews(materi_id);
CREATE INDEX IF NOT EXISTS idx_pengumuman_pinned ON pengumuman(is_pinned);
CREATE TABLE IF NOT EXISTS surat_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  jenis TEXT NOT NULL,
  deskripsi TEXT,
  konten TEXT NOT NULL,
  variables TEXT,
  is_active INTEGER DEFAULT 1,
  created_by INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_templates_jenis ON surat_templates(jenis);
CREATE INDEX IF NOT EXISTS idx_templates_active ON surat_templates(is_active);
CREATE TABLE IF NOT EXISTS sekolah (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  npsn TEXT UNIQUE,
  tipe TEXT DEFAULT 'negeri' CHECK(tipe IN ('negeri', 'swasta')),
  alamat TEXT,
  kepala_sekolah TEXT,
  jumlah_guru INTEGER,
  is_sekretariat INTEGER DEFAULT 0,
  is_sekolah_penggerak INTEGER DEFAULT 0,
  keterangan TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sekolah_nama ON sekolah(nama);
CREATE INDEX IF NOT EXISTS idx_sekolah_tipe ON sekolah(tipe);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  is_read INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

CREATE TABLE IF NOT EXISTS laporan_kegiatan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  program_kerja_id INTEGER,
  judul_laporan TEXT NOT NULL,
  periode TEXT,
  pendahuluan_latar_belakang TEXT,
  pendahuluan_tujuan TEXT,
  pendahuluan_manfaat TEXT,
  pelaksanaan_waktu_tempat TEXT,
  pelaksanaan_materi TEXT,
  pelaksanaan_peserta TEXT,
  hasil_uraian TEXT,
  hasil_tindak_lanjut TEXT,
  hasil_dampak TEXT,
  penutup_simpulan TEXT,
  penutup_saran TEXT,
  lampiran_foto TEXT,
  lampiran_daftar_hadir TEXT,
  status TEXT DEFAULT 'draft',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (program_kerja_id) REFERENCES program_kerja(id)
);
CREATE INDEX IF NOT EXISTS idx_laporan_user ON laporan_kegiatan(user_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id INTEGER,
  details TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  jenjang TEXT DEFAULT 'SD',
  kecamatan TEXT NOT NULL,
  kabupaten TEXT NOT NULL,
  provinsi TEXT DEFAULT 'Jawa Barat',
  alamat_sekretariat TEXT,
  email TEXT,
  no_kontak TEXT,
  logo_url TEXT,
  kop_surat_url TEXT,
  is_active INTEGER DEFAULT 1,
  max_users INTEGER DEFAULT 500,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_tenants_active ON tenants(is_active);
`;
    const stmts = schema.split(';').filter(s => s.trim());
    for (const stmt of stmts) {
      await c.env.DB.prepare(stmt).run();
    }

    // Migration: Add missing columns to absensi table if they don't exist
    try {
      await c.env.DB.prepare("ALTER TABLE absensi ADD COLUMN status TEXT DEFAULT 'hadir'").run();
    } catch (e) { /* ignore if column exists */ }

    try {
      await c.env.DB.prepare("ALTER TABLE absensi ADD COLUMN latitude REAL").run();
    } catch (e) { /* ignore */ }

    try {
      await c.env.DB.prepare("ALTER TABLE absensi ADD COLUMN longitude REAL").run();
    } catch (e) { /* ignore */ }

    try {
      await c.env.DB.prepare("ALTER TABLE absensi ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP").run();
    } catch (e) { /* ignore */ }

    // Migration: Add missing file_key to materi table
    try {
      await c.env.DB.prepare("ALTER TABLE materi ADD COLUMN file_key TEXT").run();
    } catch (e) { /* ignore */ }

    // Migration: Add missing columns to materi_reviews table
    try {
      await c.env.DB.prepare("ALTER TABLE materi_reviews ADD COLUMN komentar TEXT").run();
    } catch (e) { /* ignore */ }
    try {
      await c.env.DB.prepare("ALTER TABLE materi_reviews ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP").run();
    } catch (e) { /* ignore */ }

    // Migration: Add last_login_at to users table
    try {
      await c.env.DB.prepare("ALTER TABLE users ADD COLUMN last_login_at DATETIME").run();
    } catch (e) { /* ignore if already exists */ }

    // Migration: Multi-Tenancy support columns
    try {
      await c.env.DB.prepare("ALTER TABLE sekolah ADD COLUMN tenant_id TEXT DEFAULT 'kkg-gugus-3-wanayasa'").run();
    } catch (e) { /* ignore if already exists */ }
    try {
      await c.env.DB.prepare("ALTER TABLE users ADD COLUMN tenant_id TEXT DEFAULT 'kkg-gugus-3-wanayasa'").run();
    } catch (e) { /* ignore if already exists */ }
    try {
      await c.env.DB.prepare("ALTER TABLE audit_logs ADD COLUMN tenant_id TEXT DEFAULT 'kkg-gugus-3-wanayasa'").run();
    } catch (e) { /* ignore if already exists */ }

    // Migration: Surat Tugas & SPPD columns
    try {
      await c.env.DB.prepare("ALTER TABLE surat_undangan ADD COLUMN tipe_surat TEXT DEFAULT 'undangan'").run();
    } catch (e) { /* ignore if already exists */ }
    try {
      await c.env.DB.prepare("ALTER TABLE surat_undangan ADD COLUMN metadata TEXT").run();
    } catch (e) { /* ignore if already exists */ }

    // Seed default tenant (KKG Gugus 3 Wanayasa)
    await c.env.DB.prepare(`INSERT OR IGNORE INTO tenants (id, nama, jenjang, kecamatan, kabupaten, provinsi, alamat_sekretariat, email, is_active)
      VALUES ('kkg-gugus-3-wanayasa', 'KKG Gugus 3 Wanayasa', 'SD', 'Wanayasa', 'Purwakarta', 'Jawa Barat', 'SDN 1 Wanayasa, Kec. Wanayasa, Kab. Purwakarta', 'admin@kkg-wanayasa.id', 1)`).run();

    // Hash password with new PBKDF2 method
    const adminPasswordHash = await hashPassword('admin123');

    // Seed default admin with secure password hash
    await c.env.DB.prepare(`INSERT OR IGNORE INTO users (id, nama, email, password_hash, role, nip, sekolah, mata_pelajaran, no_hp)
      VALUES (1, 'Admin KKG Gugus 3', 'admin@kkg-wanayasa.id', ?, 'admin', '198501012010011001', 'SDN 1 Wanayasa', 'Guru Kelas', '081234567890')`)
      .bind(adminPasswordHash).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('mistral_api_key', '')`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('nama_ketua', 'Admin KKG Gugus 3')`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('logo_url', '/static/img/logo-kkg.png')`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('alamat_sekretariat', 'SDN 1 Wanayasa, Jl. Raya Wanayasa No. 1, Kec. Wanayasa, Kab. Purwakarta')`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('tahun_ajaran', '2026/2027')`).run();

    // Seed sample users with secure password hash
    const userPasswordHash = await hashPassword('admin123');

    await c.env.DB.prepare(`INSERT OR IGNORE INTO users (id, nama, email, password_hash, role, nip, sekolah, mata_pelajaran, no_hp)
      VALUES (2, 'Siti Nurhaliza', 'siti@kkg-wanayasa.id', ?, 'user', '198602022011012002', 'SDN 2 Wanayasa', 'Matematika', '081234567891')`)
      .bind(userPasswordHash).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO users (id, nama, email, password_hash, role, nip, sekolah, mata_pelajaran, no_hp)
      VALUES (3, 'Budi Santoso', 'budi@kkg-wanayasa.id', ?, 'user', '198703032012011003', 'SDN 3 Wanayasa', 'IPA', '081234567892')`)
      .bind(userPasswordHash).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO users (id, nama, email, password_hash, role, nip, sekolah, mata_pelajaran, no_hp)
      VALUES (4, 'Dewi Lestari', 'dewi@kkg-wanayasa.id', ?, 'user', '198804042013012004', 'SDN 1 Wanayasa', 'Bahasa Indonesia', '081234567893')`)
      .bind(userPasswordHash).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO users (id, nama, email, password_hash, role, nip, sekolah, mata_pelajaran, no_hp)
      VALUES (5, 'Ahmad Fauzi', 'ahmad@kkg-wanayasa.id', ?, 'user', '198905052014011005', 'SDN 4 Wanayasa', 'IPS', '081234567894')`)
      .bind(userPasswordHash).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO pengumuman (id, judul, isi, kategori, is_pinned, created_by)
      VALUES (1, 'Selamat Datang di Portal Digital KKG Gugus 3 Wanayasa', 'Assalamualaikum Wr. Wb.\n\nDengan penuh rasa syukur, kami meluncurkan Portal Digital KKG Gugus 3 Kecamatan Wanayasa, Kabupaten Purwakarta.\n\nPortal ini dirancang untuk memudahkan koordinasi, komunikasi, dan kolaborasi antar guru.\n\nWassalamualaikum Wr. Wb.', 'umum', 1, 1)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO pengumuman (id, judul, isi, kategori, is_pinned, created_by)
      VALUES (2, 'Jadwal Rapat Rutin KKG Bulan Februari 2026', 'Rapat rutin bulanan:\n\nHari/Tanggal: Sabtu, 14 Februari 2026\nWaktu: 09.00 - 12.00 WIB\nTempat: SDN 1 Wanayasa\nAgenda: Evaluasi Program Semester Ganjil', 'jadwal', 1, 1)`).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO kegiatan (id, nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi, created_by)
      VALUES (1, 'Rapat Rutin KKG Februari 2026', '2026-02-14', '09:00', '12:00', 'SDN 1 Wanayasa', 'Evaluasi Program Semester Ganjil', 1)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO kegiatan (id, nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, tempat, deskripsi, created_by)
      VALUES (2, 'Workshop Kurikulum Merdeka', '2026-02-28', '08:00', '16:00', 'SDN 1 Wanayasa', 'Workshop implementasi Kurikulum Merdeka Belajar', 1)`).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO forum_threads (id, judul, isi, kategori, user_id, reply_count)
      VALUES (1, 'Sharing Best Practice: Pembelajaran Diferensiasi di SD', 'Saya ingin berbagi pengalaman tentang penerapan pembelajaran diferensiasi di kelas saya. Bagaimana pengalaman rekan-rekan?', 'best-practice', 2, 1)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO forum_replies (id, thread_id, user_id, isi)
      VALUES (1, 1, 3, 'Saya sudah mencoba pembelajaran diferensiasi dengan membagi murid berdasarkan gaya belajar. Hasilnya cukup positif!')`).run();

    // Seed sekolah data (9 sekolah anggota KKG Gugus 3 Wanayasa)
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (1, 'SDN 2 Nangerang', 'negeri', 1, 0, 'Sekretariat KKG Gugus 3')`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (2, 'SDN 1 Nangerang', 'negeri', 0, 0, NULL)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (3, 'SDN Nagrog', 'negeri', 0, 0, NULL)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (4, 'SDN Raharja', 'negeri', 0, 1, 'Sekolah Penggerak')`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (5, 'SDN 1 Cibuntu', 'negeri', 0, 0, NULL)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (6, 'SDN 2 Cibuntu', 'negeri', 0, 0, NULL)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (7, 'SDN Sumurugul', 'negeri', 0, 0, NULL)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (8, 'SDN Sakambang', 'negeri', 0, 0, NULL)`).run();
    await c.env.DB.prepare(`INSERT OR IGNORE INTO sekolah (id, nama, tipe, is_sekretariat, is_sekolah_penggerak, keterangan)
      VALUES (9, 'SDIT Al-Qalam', 'swasta', 0, 0, 'Sekolah Swasta')`).run();

    // Seed formal letter templates
    await c.env.DB.prepare(`INSERT OR IGNORE INTO surat_templates (id, nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (1, 'Undangan Rapat Rutin KKG', 'undangan', 'Template undangan untuk rapat rutin bulanan KKG Gugus 3 Wanayasa',
'Dengan hormat,

Sehubungan dengan agenda kegiatan Kelompok Kerja Guru (KKG) Gugus 3 Kecamatan Wanayasa, Kabupaten Purwakarta, dengan ini kami mengundang Bapak/Ibu Guru untuk menghadiri:

Hari/Tanggal  : {{tanggal}}
Waktu         : {{waktu}}
Tempat        : {{tempat}}
Acara         : {{acara}}

Mengingat pentingnya acara ini, kami mohon kehadiran Bapak/Ibu tepat pada waktunya. Dimohon untuk membawa berkas-berkas yang diperlukan.

Demikian undangan ini kami sampaikan. Atas perhatian dan kehadirannya, kami ucapkan terima kasih.', '["tanggal", "waktu", "tempat", "acara"]', 1, 1)`).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO surat_templates (id, nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (2, 'Undangan Workshop/Pelatihan', 'undangan', 'Template undangan untuk workshop, pelatihan, atau seminar KKG',
'Dengan hormat,

Dalam rangka meningkatkan kompetensi dan profesionalisme guru di lingkungan KKG Gugus 3 Kecamatan Wanayasa, kami akan menyelenggarakan:

Kegiatan      : {{nama_kegiatan}}
Tema          : {{tema}}
Hari/Tanggal  : {{tanggal}}
Waktu         : {{waktu}}
Tempat        : {{tempat}}
Narasumber    : {{narasumber}}

Sehubungan dengan hal tersebut, kami mengundang Bapak/Ibu Guru untuk berpartisipasi dalam kegiatan dimaksud.

Peserta diwajibkan untuk:
1. Hadir tepat waktu
2. Membawa laptop/gadget (jika diperlukan)
3. Mengikuti kegiatan sampai selesai

Demikian undangan ini kami sampaikan. Atas perhatian dan partisipasinya, kami ucapkan terima kasih.', '["nama_kegiatan", "tema", "tanggal", "waktu", "tempat", "narasumber"]', 1, 1)`).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO surat_templates (id, nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (3, 'Surat Tugas Kegiatan', 'tugas', 'Template surat tugas untuk menugaskan guru dalam kegiatan resmi',
'Yang bertanda tangan di bawah ini, Ketua KKG Gugus 3 Kecamatan Wanayasa, Kabupaten Purwakarta, dengan ini menugaskan kepada:

Nama          : {{nama_guru}}
NIP           : {{nip}}
Pangkat/Gol.  : {{pangkat}}
Jabatan       : {{jabatan}}
Unit Kerja    : {{unit_kerja}}

Untuk melaksanakan tugas sebagai {{tugas}} dalam kegiatan:

Nama Kegiatan : {{nama_kegiatan}}
Hari/Tanggal  : {{tanggal}}
Waktu         : {{waktu}}
Tempat        : {{tempat}}

Demikian surat tugas ini dibuat untuk dapat dipergunakan sebagaimana mestinya.', '["nama_guru", "nip", "pangkat", "jabatan", "unit_kerja", "tugas", "nama_kegiatan", "tanggal", "waktu", "tempat"]', 1, 1)`).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO surat_templates (id, nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (4, 'Surat Keterangan Aktif Anggota', 'keterangan', 'Template surat keterangan keaktifan anggota KKG',
'Yang bertanda tangan di bawah ini, Ketua KKG Gugus 3 Kecamatan Wanayasa, Kabupaten Purwakarta, menerangkan bahwa:

Nama          : {{nama_guru}}
NIP           : {{nip}}
Pangkat/Gol.  : {{pangkat}}
Jabatan       : {{jabatan}}
Unit Kerja    : {{unit_kerja}}

Adalah benar-benar anggota aktif Kelompok Kerja Guru (KKG) Gugus 3 Kecamatan Wanayasa dan telah mengikuti kegiatan-kegiatan yang diselenggarakan oleh KKG sejak tahun {{tahun_bergabung}}.

Surat keterangan ini dibuat untuk keperluan {{keperluan}}.

Demikian surat keterangan ini dibuat dengan sebenarnya untuk dapat dipergunakan sebagaimana mestinya.', '["nama_guru", "nip", "pangkat", "jabatan", "unit_kerja", "tahun_bergabung", "keperluan"]', 1, 1)`).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO surat_templates (id, nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (5, 'Surat Edaran Umum', 'edaran', 'Template surat edaran untuk pemberitahuan umum kepada anggota KKG',
'Kepada Yth.
{{tujuan}}
di Tempat

Dengan hormat,

Berdasarkan {{dasar_surat}}, dengan ini kami sampaikan hal-hal sebagai berikut:

{{isi_edaran}}

Demikian surat edaran ini kami sampaikan. Atas perhatian dan kerjasamanya, kami ucapkan terima kasih.', '["tujuan", "dasar_surat", "isi_edaran"]', 1, 1)`).run();

    await c.env.DB.prepare(`INSERT OR IGNORE INTO surat_templates (id, nama, jenis, deskripsi, konten, variables, is_active, created_by)
      VALUES (6, 'Permohonan Narasumber', 'permohonan', 'Template surat permohonan narasumber untuk kegiatan KKG',
'Kepada Yth.
{{nama_tujuan}}
{{jabatan_tujuan}}
di {{alamat_tujuan}}

Dengan hormat,

Dalam rangka meningkatkan kompetensi dan profesionalisme guru di lingkungan KKG Gugus 3 Kecamatan Wanayasa, kami bermaksud menyelenggarakan kegiatan:

Nama Kegiatan : {{nama_kegiatan}}
Tema          : {{tema}}
Hari/Tanggal  : {{tanggal}}
Waktu         : {{waktu}}
Tempat        : {{tempat}}

Sehubungan dengan hal tersebut, kami mohon kesediaan Bapak/Ibu untuk menjadi narasumber dalam kegiatan dimaksud dengan materi: {{materi}}.

Besar harapan kami atas kesediaan Bapak/Ibu dan kami siap menyediakan akomodasi yang diperlukan.

Demikian permohonan ini kami sampaikan. Atas perhatian dan kesediaannya, kami ucapkan terima kasih.', '["nama_tujuan", "jabatan_tujuan", "alamat_tujuan", "nama_kegiatan", "tema", "tanggal", "waktu", "tempat", "materi"]', 1, 1)`).run();

    return successResponse(c, null, 'Database berhasil diinisialisasi!');
  } catch (e: any) {
    console.error('Init DB error:', e);
    return Errors.internal(c, e.message);
  }
});

// Public cluster logo endpoint for Open Graph and browser favicons
app.get('/logo.png', async (c) => {
  let profile: Record<string, string> = {};
  try {
    profile = await getOrganizationSettings(c.env.DB);
  } catch {}

  const logoUrl = profile.logo_url || '';
  if (logoUrl.startsWith('/api/files/') && c.env.STORAGE) {
    const key = logoUrl.slice('/api/files/'.length);
    try {
      const object = await (c.env.STORAGE as R2Bucket).get(key);
      if (object) {
        const headers = new Headers();
        headers.set('content-type', object.httpMetadata?.contentType || 'image/png');
        headers.set('cache-control', 'public, max-age=3600');
        headers.set('cross-origin-resource-policy', 'cross-origin');
        headers.set('access-control-allow-origin', '*');
        return new Response(object.body, { headers });
      }
    } catch {}
  }

  return c.redirect('/static/img/logo-kkg.png');
});

// Serve SPA for all other routes
app.get('*', async (c) => {
  let serverTheme = 'teal';
  let profile: Record<string, string> = {};
  try {
    profile = await getOrganizationSettings(c.env.DB);
    if (!profile.app_url) profile.app_url = c.env.APP_URL || new URL(c.req.url).origin;
    serverTheme = profile.theme_color || serverTheme;
  } catch (e) {
    // Fallback to default
  }

  c.header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  c.header('Pragma', 'no-cache');
  c.header('Expires', '0');
  return c.html(renderHTML(serverTheme, profile));
});


export default app;
