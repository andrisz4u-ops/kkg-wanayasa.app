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
import gamesRoutes from './routes/games';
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
import { getCurrentUser, getCookie } from './lib/auth';
import { requireAIAdmission } from './lib/ai-admission';
import { getSentryOptions, withSentryRequest, captureError } from './lib/sentry';
import { loggingMiddleware, logger, initLoggerEnv, resolveRequestId, sanitizeLogPath } from './lib/logger';
import { getImageCacheSummary } from './lib/image-cache';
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
  if (['/api/init-db', '/api/db-patch/fix-notifications'].includes(c.req.path)) return c.notFound();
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

// Global error handler with structured logging, X-Request-Id & Sentry
app.onError((err, c) => {
  const requestId = resolveRequestId(c);
  c.set('requestId', requestId);
  c.header('X-Request-Id', requestId);

  logger.error('Global unhandled error', err instanceof Error ? err : new Error(String(err)), {
    requestId,
    path: sanitizeLogPath(c.req.path),
    method: c.req.method,
    userId: c.get('user')?.id,
  });

  // Capture error in Sentry with correlation ID
  captureError(err, {
    requestId,
    path: sanitizeLogPath(c.req.path),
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
  allowHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id', 'X-AI-Job-Id', 'X-AI-Force-New', 'X-Assessment-Replay-Only'],
  exposeHeaders: ['X-Request-Id'],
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
app.route('/api/games', gamesRoutes);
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
    logger.error('List active AI providers error', e instanceof Error ? e : new Error(String(e)), {
      requestId: c.get('requestId'),
    });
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
  const dbStart = Date.now();
  const checks = {
    database: false,
    db_latency_ms: 0,
    storage_bound: Boolean(c.env.STORAGE),
    timestamp: new Date().toISOString(),
    version: '2.1.0',
    build_sha: c.env.CF_PAGES_COMMIT_SHA ? String(c.env.CF_PAGES_COMMIT_SHA).slice(0, 12) : undefined,
    environment: c.env.ENVIRONMENT || 'production',
    request_id: c.get('requestId') || resolveRequestId(c),
  };

  try {
    await c.env.DB.prepare('SELECT 1').first();
    checks.database = true;
    checks.db_latency_ms = Date.now() - dbStart;
  } catch (e) {
    logger.error('Database health check failed', e instanceof Error ? e : new Error(String(e)), {
      requestId: checks.request_id,
    });
  }

  const isHealthy = checks.database;

  return successResponse(c, {
    status: !isHealthy ? 'unhealthy' : hasEncryptionKey(c.env) ? 'healthy' : 'degraded',
    ...checks,
    features: {
      credential_encryption: hasEncryptionKey(c.env),
      r2_storage: Boolean(c.env.STORAGE),
    },
    uptime: 'running'
  }, isHealthy ? 'OK' : 'Service unhealthy', isHealthy ? 200 : 503);
});

// Detailed health check (admin only)
app.get('/api/health/detailed', requireAdminOnly, async (c) => {
  const startTime = Date.now();
  const requestId = c.get('requestId') || resolveRequestId(c);
  const checks: any = {
    database: { status: false, latency: 0 },
    storage: { status: false, bound: Boolean(c.env.STORAGE), latency: 0 },
    image_cache: { objects: 0, bytes: 0, truncated: false },
    ai_providers: { active_count: 0 },
    sentry: { status: false, configured: false },
    credential_encryption: { configured: hasEncryptionKey(c.env) },
    build_sha: c.env.CF_PAGES_COMMIT_SHA ? String(c.env.CF_PAGES_COMMIT_SHA).slice(0, 12) : null,
    timestamp: new Date().toISOString(),
    version: '2.1.0',
    request_id: requestId,
  };

  // Database probe
  try {
    const dbStart = Date.now();
    await c.env.DB.prepare('SELECT COUNT(*) as count FROM users').first();
    checks.database = {
      status: true,
      latency: Date.now() - dbStart
    };
  } catch {
    checks.database = { status: false, latency: 0, error: 'Connection failed' };
  }

  // Active AI providers count
  try {
    const aiRow: any = await c.env.DB.prepare('SELECT COUNT(*) as count FROM ai_providers WHERE is_active = 1').first();
    checks.ai_providers = { active_count: Number(aiRow?.count || 0) };
  } catch {
    checks.ai_providers = { active_count: 0 };
  }

  // R2 Storage probe + semantic image cache metrics
  if (c.env.STORAGE) {
    try {
      const r2Start = Date.now();
      await c.env.STORAGE.head('__health_probe__');
      checks.storage = { status: true, bound: true, latency: Date.now() - r2Start };
      checks.image_cache = await getImageCacheSummary(c.env.STORAGE as any, 500);
    } catch {
      checks.storage = { status: false, bound: true, latency: 0, error: 'R2 probe failed' };
    }
  }

  // Sentry check
  checks.sentry = {
    status: !!c.env.SENTRY_DSN,
    configured: !!c.env.SENTRY_DSN
  };

  const totalLatency = Date.now() - startTime;
  const allHealthy = checks.database.status && (!c.env.STORAGE || checks.storage.status);

  return successResponse(c, {
    status: allHealthy ? 'healthy' : 'degraded',
    checks,
    totalLatency,
    request_id: requestId,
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
