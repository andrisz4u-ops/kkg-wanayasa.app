import { Hono } from 'hono';
import { encrypt, decrypt, isEncrypted, EncryptionError } from '../../lib/crypto';
import { successResponse, Errors } from '../../lib/response';
import { buildAuditStatement } from '../../lib/audit';
import { rateLimitMiddleware } from '../../lib/ratelimit';
import { validate, createAiProviderSchema, updateAiProviderSchema } from '../../lib/validation';
import { AIService, parseKeyPool } from '../../services/ai';
import { generateModelScopeImageFromEndpoint, isModelScopeImageProvider } from '../../services/unsplash';
import { requireAIAdmission } from '../../lib/ai-admission';
import { validateOutboundAiUrl, fetchNoRedirect } from '../../lib/url-safety';
import { logger } from '../../lib/logger';
import { requireStrictAdmin } from './shared';
import type { AppBindings, AppVariables } from '../../types/env';

const aiProviders = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>();

const providerWriteLimit = rateLimitMiddleware({ windowMs: 60 * 1000, maxRequests: 30, keyPrefix: 'admin-ai' });

function maskApiKey(key: string): string {
  if (!key || key.length === 0) return '';
  if (key.length <= 8) return '****';
  return key.substring(0, 4) + '****' + key.substring(key.length - 4);
}

function maskApiKeyPool(rawKey: string | null | undefined): { masked: string; key_count: number } {
  if (!rawKey || rawKey.length === 0) return { masked: '', key_count: 0 };
  let keys: string[] = [];
  try {
    if (rawKey.startsWith('[') && rawKey.endsWith(']')) {
      const parsed = JSON.parse(rawKey);
      if (Array.isArray(parsed)) keys = parsed.map(k => String(k).trim()).filter(Boolean);
    }
  } catch {}
  if (keys.length === 0) {
    keys = rawKey.split(/[\r\n]+/).map(k => k.trim()).filter(Boolean);
  }
  if (keys.length === 0) return { masked: '', key_count: 0 };

  const maskedLines = keys.map(k => maskApiKey(k));
  return {
    masked: maskedLines.join('\n'),
    key_count: keys.length,
  };
}

// GET /admin/ai-providers — List all providers (Strict Admin only)
aiProviders.get('/ai-providers', requireStrictAdmin, async (c) => {
  try {
    const result = await c.env.DB.prepare(
      'SELECT * FROM ai_providers ORDER BY priority ASC, id ASC'
    ).all();

    const providers = await Promise.all((result.results || []).map(async (row: any) => {
      let rawKey = row.api_key || '';
      if (rawKey && isEncrypted(rawKey)) {
        rawKey = await decrypt(rawKey, c.env);
      }
      const pool = maskApiKeyPool(rawKey);
      return {
        ...row,
        api_key: pool.masked,
        key_count: pool.key_count,
      };
    }));

    return successResponse(c, providers);
  } catch (e: any) {
    if (e instanceof EncryptionError) return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    logger.error('List AI providers error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// POST /admin/ai-providers — Create new provider (with Multi-Key Pooling & AES-GCM encryption)
aiProviders.post('/ai-providers', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const body = await c.req.json();
    const validation = validate(createAiProviderSchema, body);
    if (!validation.success) {
      return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Data tidak valid', details: validation.errors } }, 400);
    }

    const d = validation.data;

    if (d.base_url && d.api_type !== 'gemini_sdk') {
      const urlCheck = validateOutboundAiUrl(d.base_url, c.env as any);
      if (!urlCheck.ok) {
        return c.json({ success: false, error: { code: 'INVALID_URL', message: urlCheck.reason } }, 400);
      }
    }

    const existing = await c.env.DB.prepare('SELECT id FROM ai_providers WHERE slug = ?').bind(d.slug).first();
    if (existing) {
      return c.json({ success: false, error: { code: 'DUPLICATE', message: `Slug "${d.slug}" sudah digunakan.` } }, 409);
    }

    const count: any = await c.env.DB.prepare('SELECT COUNT(*) as cnt FROM ai_providers').first();
    if ((count?.cnt || 0) >= 20) {
      return c.json({ success: false, error: { code: 'LIMIT', message: 'Maksimal 20 provider.' } }, 400);
    }

    let storedKey = d.api_key || '';
    if (storedKey) {
      const keys = parseKeyPool(storedKey);
      if (keys.length > 1) {
        storedKey = JSON.stringify(keys);
      } else if (keys.length === 1) {
        storedKey = keys[0];
      }
      if (storedKey && !isEncrypted(storedKey)) {
        storedKey = await encrypt(storedKey, c.env);
      }
    }

    const mutation = c.env.DB.prepare(`
      INSERT INTO ai_providers (name, slug, api_type, base_url, model, api_key, priority, is_active, max_tokens, temperature, extra_headers, extra_body, capability)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      d.name, d.slug, d.api_type, d.base_url, d.model, storedKey,
      d.priority, d.is_active, d.max_tokens, d.temperature,
      d.extra_headers || '{}', d.extra_body || '{}', d.capability || 'text'
    );

    const currentUser: any = c.get('user');
    const [result] = await c.env.DB.batch([mutation, buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'AI_PROVIDER_CREATE',
      entity_type: 'ai_provider',
      details: `Created AI provider: ${d.name} (${d.slug})`,
    }, { kind: 'ai_provider', key: d.slug })]);

    return successResponse(c, { id: result.meta.last_row_id, slug: d.slug }, 'Provider berhasil ditambahkan', 201);
  } catch (e: any) {
    if (e instanceof EncryptionError) return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    logger.error('Create AI provider error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// PUT /admin/ai-providers/:id — Update provider (with Multi-Key Pooling & AES-GCM encryption)
aiProviders.put('/ai-providers/:id', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const existing: any = await c.env.DB.prepare('SELECT * FROM ai_providers WHERE id = ?').bind(id).first();
    if (!existing) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    const body = await c.req.json();
    const validation = validate(updateAiProviderSchema, body);
    if (!validation.success) {
      return c.json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Data tidak valid', details: validation.errors } }, 400);
    }

    const d = validation.data;

    const effectiveType = d.api_type || existing.api_type;
    const effectiveBaseUrl = d.base_url !== undefined ? d.base_url : existing.base_url;
    if ((d.base_url !== undefined || d.api_type !== undefined) && effectiveBaseUrl && effectiveType !== 'gemini_sdk') {
      const urlCheck = validateOutboundAiUrl(effectiveBaseUrl, c.env as any);
      if (!urlCheck.ok) {
        return c.json({ success: false, error: { code: 'INVALID_URL', message: urlCheck.reason } }, 400);
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'api_key') && d.api_key !== undefined) {
      const lines = d.api_key.split(/[\r\n]+/).map(s => s.trim()).filter(Boolean);

      let existingRawKey = existing.api_key || '';
      if (existingRawKey && isEncrypted(existingRawKey)) {
        existingRawKey = await decrypt(existingRawKey, c.env);
      }
      const existingKeyList = parseKeyPool(existingRawKey);

      if (lines.length === 0) {
        d.api_key = '';
      } else {
        const reconciledKeys: string[] = [];
        const usedExistingIndices = new Set<number>();

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (line.includes('****')) {
            const prefix = line.substring(0, line.indexOf('****'));
            const suffix = line.substring(line.indexOf('****') + 4);
            const matchesMask = (k: string) =>
              (prefix ? k.startsWith(prefix) : true) && (suffix ? k.endsWith(suffix) : true);

            let matchedIdx = -1;
            if (i < existingKeyList.length && !usedExistingIndices.has(i) && matchesMask(existingKeyList[i])) {
              matchedIdx = i;
            } else {
              matchedIdx = existingKeyList.findIndex((k, idx) => !usedExistingIndices.has(idx) && matchesMask(k));
            }
            if (matchedIdx === -1 && i < existingKeyList.length && !usedExistingIndices.has(i)) {
              matchedIdx = i;
            }

            if (matchedIdx !== -1) {
              usedExistingIndices.add(matchedIdx);
              reconciledKeys.push(existingKeyList[matchedIdx]);
            }
          } else {
            reconciledKeys.push(line);
          }
        }

        const uniqueKeys = Array.from(new Set(reconciledKeys));
        const serialized = uniqueKeys.length > 1 ? JSON.stringify(uniqueKeys) : (uniqueKeys[0] || '');

        if (serialized) {
          d.api_key = await encrypt(serialized, c.env);
        } else {
          d.api_key = '';
        }
      }
    }

    if (d.slug && d.slug !== existing.slug) {
      const slugConflict = await c.env.DB.prepare('SELECT id FROM ai_providers WHERE slug = ? AND id != ?').bind(d.slug, id).first();
      if (slugConflict) {
        return c.json({ success: false, error: { code: 'DUPLICATE', message: `Slug "${d.slug}" sudah digunakan.` } }, 409);
      }
    }

    const updates: string[] = [];
    const values: any[] = [];
    const fields: Record<string, any> = {
      name: d.name, slug: d.slug, api_type: d.api_type, base_url: d.base_url,
      model: d.model, api_key: d.api_key, priority: d.priority, is_active: d.is_active,
      max_tokens: d.max_tokens, temperature: d.temperature,
      extra_headers: d.extra_headers, extra_body: d.extra_body,
      capability: d.capability,
    };

    for (const [key, val] of Object.entries(fields)) {
      if (Object.prototype.hasOwnProperty.call(body, key) && val !== undefined) {
        updates.push(`${key} = ?`);
        values.push(val);
      }
    }

    if (updates.length === 0) {
      return successResponse(c, null, 'Tidak ada perubahan');
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    const currentUser: any = c.get('user');
    await c.env.DB.batch([c.env.DB.prepare(`UPDATE ai_providers SET ${updates.join(', ')} WHERE id = ?`).bind(...values), buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'AI_PROVIDER_UPDATE',
      entity_type: 'ai_provider',
      entity_id: id,
      details: `Updated AI provider: ${d.name || existing.name}`,
    })]);

    return successResponse(c, null, 'Provider berhasil diperbarui');
  } catch (e: any) {
    if (e instanceof EncryptionError) return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    logger.error('Update AI provider error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// DELETE /admin/ai-providers/:id — Delete provider
aiProviders.delete('/ai-providers/:id', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const existing: any = await c.env.DB.prepare('SELECT name FROM ai_providers WHERE id = ?').bind(id).first();
    if (!existing) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    const currentUser: any = c.get('user');
    await c.env.DB.batch([c.env.DB.prepare('DELETE FROM ai_providers WHERE id = ?').bind(id), buildAuditStatement(c.env.DB, {
      user_id: currentUser.id,
      action: 'AI_PROVIDER_DELETE',
      entity_type: 'ai_provider',
      entity_id: id,
      details: `Deleted AI provider: ${existing.name}`,
    })]);

    return successResponse(c, null, 'Provider berhasil dihapus');
  } catch (e: any) {
    logger.error('Delete AI provider error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// POST /admin/ai-providers/:id/check — Check Live
aiProviders.post('/ai-providers/:id/check', requireStrictAdmin, requireAIAdmission, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const ai = new AIService(c.env);
    const result = await ai.checkLive(c.env.DB, id);

    return successResponse(c, result, result.ok ? 'Provider aktif dan responsif' : 'Provider gagal merespons');
  } catch (e: any) {
    logger.error('Check AI provider error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return c.json({ success: false, error: { code: 'CHECK_FAILED', message: 'Gagal memeriksa koneksi provider AI' } }, 500);
  }
});

// POST /admin/ai-providers/:id/test-image — Live Image Generation Test
aiProviders.post('/ai-providers/:id/test-image', requireStrictAdmin, requireAIAdmission, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const row: any = await c.env.DB.prepare('SELECT * FROM ai_providers WHERE id = ?').bind(id).first();
    if (!row) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    let rawApiKey = row.api_key || '';
    if (isEncrypted(rawApiKey)) {
      try {
        rawApiKey = await decrypt(rawApiKey, c.env);
      } catch {
        return c.json({ success: false, error: { code: 'DECRYPT_FAILED', message: 'Gagal mendekripsi API key' } }, 500);
      }
    }
    const keyList = parseKeyPool(rawApiKey);
    const apiKey = keyList[0] || '';
    if (!apiKey) return c.json({ success: false, error: { code: 'NO_KEY', message: 'API key kosong' } }, 400);

    let body: any = {};
    try { body = await c.req.json(); } catch {}
    const prompt = (body?.prompt || 'clear 2d educational textbook illustration of Indonesian founding father Mohammad Yamin, clean white background, vector art, sharp details').trim();

    const cleanBaseUrl = (row.base_url || 'https://api.vultrinference.com/v1').replace(/\/+$/, '');
    const imgUrlCheck = validateOutboundAiUrl(cleanBaseUrl, c.env as any);
    if (!imgUrlCheck.ok) {
      return c.json({ success: false, error: { code: 'INVALID_URL', message: imgUrlCheck.reason } }, 400);
    }

    const isModelScope = isModelScopeImageProvider(cleanBaseUrl, row.slug, row.name);
    if (isModelScope) {
      try {
        const result = await generateModelScopeImageFromEndpoint({
          apiKey,
          baseUrl: cleanBaseUrl,
          model: row.model || 'Tongyi-MAI/Z-Image-Turbo',
          prompt,
          env: c.env,
          size: '512x512',
          timeoutMs: 32000,
        });
        return successResponse(c, {
          url: result.url,
          model: result.model,
          providerTag: 'scope',
          latency_ms: result.latencyMs,
          prompt,
        }, `Berhasil generate gambar ModelScope (${result.latencyMs}ms)`);
      } catch (msErr: any) {
        return c.json({ success: false, error: { code: 'MODELSCOPE_API_ERROR', message: String(msErr?.message || 'Gagal menguji ModelScope').substring(0, 300) } }, 400);
      }
    }

    const endpoint = cleanBaseUrl.endsWith('/images/generations') ? cleanBaseUrl : `${cleanBaseUrl}/images/generations`;

    const start = Date.now();
    const res = await fetchNoRedirect(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        prompt: prompt.slice(0, 1500),
        model: row.model || 'z-image-turbo',
        size: '512x512',
        response_format: 'b64_json',
      }),
      signal: AbortSignal.timeout(30000),
    });

    const latency_ms = Date.now() - start;
    if (!res.ok) {
      const errTxt = await res.text();
      return c.json({ success: false, error: { code: 'VULTR_API_ERROR', message: `HTTP ${res.status}: ${errTxt.substring(0, 300)}` } }, 400);
    }

    const data: any = await res.json();
    const item = data?.data?.[0];
    let url = '';
    if (item?.b64_json) {
      url = `data:image/jpeg;base64,${item.b64_json}`;
    } else if (item?.url && typeof item.url === 'string' && /^https:\/\//i.test(item.url.trim())) {
      url = item.url.trim();
    }

    if (!url) {
      return c.json({ success: false, error: { code: 'EMPTY_RESPONSE', message: 'Format respons gambar kosong dari provider' } }, 500);
    }

    return successResponse(c, {
      url,
      model: row.model || 'z-image-turbo',
      providerTag: 'vultr',
      latency_ms,
      prompt,
    }, `Berhasil generate stimulus gambar (${latency_ms}ms)`);
  } catch (e: any) {
    logger.error('Test image generation error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return c.json({ success: false, error: { code: 'GENERATION_FAILED', message: 'Gagal menguji generasi gambar pada provider AI' } }, 500);
  }
});

// POST /admin/ai-providers/fetch-models — Fetch live model list from provider's endpoint
aiProviders.post('/ai-providers/fetch-models', requireStrictAdmin, requireAIAdmission, providerWriteLimit, async (c) => {
  try {
    const body = await c.req.json();
    const { provider_id } = body;
    let effectiveBaseUrl = typeof body.base_url === 'string' ? body.base_url.trim() : '';
    let effectiveApiType = typeof body.api_type === 'string' && body.api_type.trim() ? body.api_type.trim() : 'openai_compat';
    let rawApiKey = typeof body.api_key === 'string' ? body.api_key.trim() : '';

    let keyCandidates: string[] = [];
    if (provider_id && (!rawApiKey || rawApiKey.includes('****'))) {
      const existing: any = await c.env.DB.prepare('SELECT api_key, base_url, api_type FROM ai_providers WHERE id = ?').bind(provider_id).first();
      if (!existing) {
        return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);
      }
      const storedBase = String(existing.base_url || '').trim().replace(/\/+$/, '');
      const requestedBase = effectiveBaseUrl.replace(/\/+$/, '');
      if (requestedBase && (!storedBase || requestedBase !== storedBase)) {
        return c.json({
          success: false,
          error: {
            code: 'BASE_URL_MISMATCH',
            message: 'Tidak dapat menggunakan API key tersimpan dengan Base URL berbeda. Simpan perubahan Base URL atau masukkan API key secara manual.',
          },
        }, 400);
      }
      effectiveBaseUrl = storedBase || effectiveBaseUrl;
      effectiveApiType = existing.api_type || effectiveApiType;

      if (existing.api_key) {
        let stored = existing.api_key;
        if (isEncrypted(stored)) {
          stored = await decrypt(stored, c.env);
        }
        keyCandidates = parseKeyPool(stored);
      }
    } else if (rawApiKey) {
      keyCandidates = parseKeyPool(rawApiKey);
    }

    if (keyCandidates.length === 0) {
      keyCandidates = [''];
    }

    if (!effectiveBaseUrl && effectiveApiType !== 'gemini_sdk') {
      return c.json({ success: false, error: { code: 'INVALID_URL', message: 'Base URL tidak boleh kosong' } }, 400);
    }

    if (effectiveBaseUrl) {
      const urlCheck = validateOutboundAiUrl(effectiveBaseUrl, c.env as any);
      if (!urlCheck.ok) {
        return c.json({ success: false, error: { code: 'INVALID_URL', message: urlCheck.reason } }, 400);
      }
    }

    let models: string[] = [];
    let lastHttpStatus: number | null = null;

    const fetchWithKey = async (candidateKey: string): Promise<{ ok: true; models: string[] } | { ok: false; status: number }> => {
      if (effectiveApiType === 'gemini_sdk' || (effectiveBaseUrl && effectiveBaseUrl.includes('generativelanguage.googleapis.com'))) {
        const keyParam = candidateKey ? `?key=${encodeURIComponent(candidateKey)}` : '';
        const url = `https://generativelanguage.googleapis.com/v1beta/models${keyParam}`;
        const res = await fetchNoRedirect(url, { signal: AbortSignal.timeout(15000) });
        if (!res.ok) return { ok: false, status: res.status };
        const data: any = await res.json();
        return {
          ok: true,
          models: (data.models || [])
            .map((m: any) => (m.name || '').replace(/^models\//, ''))
            .filter((name: string) => name && !name.includes('embedding') && !name.includes('aqa')),
        };
      }

      if (effectiveApiType === 'anthropic' || (effectiveBaseUrl && effectiveBaseUrl.includes('api.anthropic.com'))) {
        const url = 'https://api.anthropic.com/v1/models';
        const res = await fetchNoRedirect(url, {
          headers: {
            'x-api-key': candidateKey,
            'anthropic-version': '2023-06-01',
          },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) return { ok: false, status: res.status };
        const data: any = await res.json();
        return {
          ok: true,
          models: (data.data || []).map((m: any) => m.id || m.name).filter(Boolean),
        };
      }

      let cleanUrl = effectiveBaseUrl.replace(/\/+$/, '').replace(/\/chat\/completions\/?$/, '');
      let modelsUrl = cleanUrl.endsWith('/models') ? cleanUrl : `${cleanUrl}/models`;

      if (!cleanUrl.endsWith('/v1') && !cleanUrl.endsWith('/models') && !cleanUrl.includes('/v1/')) {
        modelsUrl = `${cleanUrl}/v1/models`;
      }

      const headers: Record<string, string> = {
        'Accept': 'application/json',
      };
      if (candidateKey) {
        headers['Authorization'] = `Bearer ${candidateKey}`;
      }
      if (cleanUrl.includes('openrouter.ai') || cleanUrl.includes('xkiro.com')) {
        if (c.env.APP_URL) headers['HTTP-Referer'] = c.env.APP_URL;
        headers['X-Title'] = c.env.APP_NAME || 'RuangKKG';
      }

      let res = await fetchNoRedirect(modelsUrl, { headers, signal: AbortSignal.timeout(15000) });

      if (res.status === 404 && modelsUrl.includes('/v1/models')) {
        const fallbackUrl = cleanUrl.endsWith('/models') ? cleanUrl : `${cleanUrl}/models`;
        res = await fetchNoRedirect(fallbackUrl, { headers, signal: AbortSignal.timeout(15000) });
      }

      if (!res.ok) return { ok: false, status: res.status };

      const data: any = await res.json();
      let parsedModels: string[] = [];
      if (Array.isArray(data.data)) {
        parsedModels = data.data.map((m: any) => m.id || m.name).filter(Boolean);
      } else if (Array.isArray(data.models)) {
        parsedModels = data.models.map((m: any) => m.name || m.id || m.model).filter(Boolean);
      } else if (Array.isArray(data)) {
        parsedModels = data.map((m: any) => (typeof m === 'string' ? m : m.id || m.name)).filter(Boolean);
      }
      return { ok: true, models: parsedModels };
    };

    for (let i = 0; i < keyCandidates.length; i++) {
      const attempt = await fetchWithKey(keyCandidates[i]);
      if (attempt.ok) {
        models = attempt.models;
        lastHttpStatus = null;
        break;
      }
      lastHttpStatus = attempt.status;
      if (attempt.status !== 401 && attempt.status !== 403 && attempt.status !== 429) {
        break;
      }
    }

    if (lastHttpStatus !== null) {
      const statusHint =
        lastHttpStatus === 401 ? 'API Key tidak valid atau kedaluwarsa' :
          lastHttpStatus === 403 ? 'Akses ditolak oleh server provider' :
            lastHttpStatus === 404 ? 'Endpoint daftar model (/models) tidak tersedia di server provider' :
              lastHttpStatus === 429 ? 'Rate limit / kuota API key terlampaui' :
                'Server provider mengembalikan error';
      return c.json({
        success: false,
        error: {
          code: 'FETCH_MODELS_FAILED',
          message: `Gagal mengambil daftar model (HTTP ${lastHttpStatus}: ${statusHint})`,
        },
      }, lastHttpStatus >= 400 && lastHttpStatus < 500 ? 400 : 502);
    }

    const nonChatPatterns = /embedding|embed|whisper|tts-|dall-e|moderation|rerank|bge-|flux|stable-diffusion|speech|audio/i;
    const filteredModels = models.filter((m: string) => typeof m === 'string' && m && !nonChatPatterns.test(m));

    const candidateList = filteredModels.length > 0 ? filteredModels : models;
    const uniqueModels = Array.from(new Set(candidateList)).sort((a, b) => a.localeCompare(b));

    if (uniqueModels.length === 0) {
      return c.json({ success: false, error: { code: 'NO_MODELS', message: 'Tidak ada model yang ditemukan dari server provider.' } }, 404);
    }

    return successResponse(c, {
      count: uniqueModels.length,
      models: uniqueModels,
    }, `Berhasil menemukan ${uniqueModels.length} model`);
  } catch (e: any) {
    if (e instanceof EncryptionError) {
      return c.json({ success: false, error: { code: e.code, message: e.message } }, 503);
    }
    logger.error('Fetch AI provider models error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    const errName = String(e?.name || '');
    const errText = String(e?.message || '');
    const friendlyMsg =
      errName === 'TimeoutError' || errName === 'AbortError' || /timeout|aborted/i.test(errText)
        ? 'Timeout (15 detik): server provider tidak merespons tepat waktu'
        : /Redirect HTTP \d+/i.test(errText)
          ? errText
          : 'Gagal mengambil daftar model dari server provider';
    return c.json({ success: false, error: { code: 'FETCH_MODELS_FAILED', message: friendlyMsg } }, 502);
  }
});

// PUT /admin/ai-providers/:id/toggle — Toggle active/inactive
aiProviders.put('/ai-providers/:id/toggle', requireStrictAdmin, providerWriteLimit, async (c) => {
  try {
    const id = parseInt(c.req.param('id'));
    if (!id || id <= 0) return c.json({ success: false, error: { code: 'INVALID_ID', message: 'ID tidak valid' } }, 400);

    const existing: any = await c.env.DB.prepare('SELECT name, is_active FROM ai_providers WHERE id = ?').bind(id).first();
    if (!existing) return c.json({ success: false, error: { code: 'NOT_FOUND', message: 'Provider tidak ditemukan' } }, 404);

    const newState = existing.is_active ? 0 : 1;
    await c.env.DB.batch([c.env.DB.prepare(
      'UPDATE ai_providers SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
    ).bind(newState, id), buildAuditStatement(c.env.DB, {
      user_id: c.get('user').id, action: 'AI_PROVIDER_TOGGLE', entity_type: 'ai_provider', entity_id: id,
      details: { is_active: newState },
    })]);

    return successResponse(c, { is_active: newState }, `Provider ${newState ? 'diaktifkan' : 'dinonaktifkan'}`);
  } catch (e: any) {
    logger.error('Toggle AI provider error', e instanceof Error ? e : new Error(String(e)), { requestId: c.get('requestId') });
    return Errors.internal(c);
  }
});

// GET /admin/ai-providers/presets — Get preset provider templates (Strict Admin only)
aiProviders.get('/ai-providers/presets', requireStrictAdmin, async (c) => {
  const presets = [
    { name: 'OpenAI GPT-4o', slug: 'openai-gpt4o', api_type: 'openai_compat', base_url: 'https://api.openai.com/v1', model: 'gpt-4o', max_tokens: 8192 },
    { name: 'OpenAI GPT-4o Mini', slug: 'openai-gpt4o-mini', api_type: 'openai_compat', base_url: 'https://api.openai.com/v1', model: 'gpt-4o-mini', max_tokens: 16384 },
    { name: 'Google Gemini 2.0 Flash', slug: 'gemini-flash', api_type: 'openai_compat', base_url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash', max_tokens: 8192 },
    { name: 'Google Gemini 2.5 Flash', slug: 'gemini-25-flash', api_type: 'openai_compat', base_url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash-preview-05-20', max_tokens: 8192 },
    { name: 'Claude Sonnet 4.6 (Direct)', slug: 'claude-anthropic', api_type: 'anthropic', base_url: 'https://api.anthropic.com', model: 'claude-sonnet-4-6-20250514', max_tokens: 8192 },
    { name: 'Mistral Large', slug: 'mistral-large', api_type: 'openai_compat', base_url: 'https://api.mistral.ai/v1', model: 'mistral-large-latest', max_tokens: 16384 },
    { name: 'Groq LLaMA 3.3 70B', slug: 'groq-llama', api_type: 'openai_compat', base_url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', max_tokens: 8192 },
    { name: 'OpenRouter (Auto)', slug: 'openrouter-auto', api_type: 'openai_compat', base_url: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o', max_tokens: 8192 },
    { name: 'Together AI', slug: 'together-ai', api_type: 'openai_compat', base_url: 'https://api.together.xyz/v1', model: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', max_tokens: 8192 },
    { name: 'DeepSeek V3', slug: 'deepseek-v3', api_type: 'openai_compat', base_url: 'https://api.deepseek.com/v1', model: 'deepseek-chat', max_tokens: 8192 },
    { name: 'GLM-4 Flash (Zhipu)', slug: 'glm4-flash', api_type: 'openai_compat', base_url: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash', max_tokens: 8192 },
    { name: 'ModelScope (Z-Image-Turbo Gratis)', slug: 'modelscope-image', api_type: 'openai_compat', base_url: 'https://api-inference.modelscope.ai/v1', model: 'Tongyi-MAI/Z-Image-Turbo', max_tokens: 4096, capability: 'image' },
    { name: 'Vultr Serverless (Z-Image Turbo)', slug: 'vultr-inference', api_type: 'openai_compat', base_url: 'https://api.vultrinference.com/v1', model: 'z-image-turbo', max_tokens: 4096, capability: 'image' },
    { name: 'Ollama (Local)', slug: 'ollama-local', api_type: 'openai_compat', base_url: 'http://localhost:11434/v1', model: 'llama3', max_tokens: 4096 },
  ];

  return successResponse(c, presets);
});

export default aiProviders;
