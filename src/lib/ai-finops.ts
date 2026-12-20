/**
 * Enterprise AI FinOps: Token Cost Estimator, Usage Ledger & Per-School/Cluster Quotas
 */

export const USD_TO_IDR_RATE = 16000;
export const FINOPS_SUMMARY_ROW_LIMIT = 5000;
const WIB_SQL_OFFSET = '+7 hours';

export interface SchoolQuotaPolicy {
  school_key: string;
  school_label: string;
  daily_request_limit: number;
  monthly_request_limit: number;
  monthly_token_limit: number;
  monthly_budget_usd: number;
  is_enabled: number;
  updated_at?: string;
}

export interface QuotaBudgetMetadata {
  monthly_budget_usd: number;
  monthly_budget_idr: number;
  estimated_cost_usd: number;
  estimated_cost_idr: number;
  remaining_usd: number;
  utilization_pct: number;
  exceeded: boolean;
}

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
  retryAfterSeconds?: number;
  policy?: SchoolQuotaPolicy;
  usage?: {
    daily_requests: number;
    monthly_requests: number;
    monthly_tokens: number;
    monthly_cost_usd: number;
    monthly_cost_idr: number;
    monthly_budget_usd: number;
  };
  budget?: QuotaBudgetMetadata;
}

interface ModelRatePerMillion {
  pattern: RegExp;
  inputUsd: number;
  outputUsd: number;
}

// Conservative public blended rates (USD per 1M tokens) for FinOps visibility
const MODEL_RATES: ModelRatePerMillion[] = [
  { pattern: /deepseek/i, inputUsd: 0.14, outputUsd: 0.28 },
  { pattern: /gemini.*flash|flash/i, inputUsd: 0.075, outputUsd: 0.30 },
  { pattern: /gemini.*pro/i, inputUsd: 1.25, outputUsd: 5.00 },
  { pattern: /mistral.*small|ministral/i, inputUsd: 0.10, outputUsd: 0.30 },
  { pattern: /mistral/i, inputUsd: 0.25, outputUsd: 0.75 },
  { pattern: /gpt-4o-mini|gpt-4\.1-mini|o4-mini/i, inputUsd: 0.15, outputUsd: 0.60 },
  { pattern: /gpt-4o|gpt-4\.1/i, inputUsd: 2.50, outputUsd: 10.00 },
  { pattern: /qwen|tongyi|modelscope/i, inputUsd: 0.10, outputUsd: 0.30 },
  { pattern: /kimi|moonshot/i, inputUsd: 0.20, outputUsd: 0.60 },
  { pattern: /glm|zhipu/i, inputUsd: 0.10, outputUsd: 0.30 },
  { pattern: /llama|groq|cf-workers/i, inputUsd: 0.08, outputUsd: 0.24 },
  { pattern: /claude.*haiku/i, inputUsd: 0.80, outputUsd: 4.00 },
  { pattern: /claude/i, inputUsd: 3.00, outputUsd: 15.00 },
];

export function estimateAiCostUsd(
  modelName: string | null | undefined,
  providerSlug: string | null | undefined,
  promptTokens: number,
  completionTokens: number,
): number {
  const safePrompt = Math.max(0, Number(promptTokens) || 0);
  const safeCompletion = Math.max(0, Number(completionTokens) || 0);
  if (safePrompt === 0 && safeCompletion === 0) return 0;

  const probe = `${modelName || ''} ${providerSlug || ''}`;
  const matched = MODEL_RATES.find(r => r.pattern.test(probe));
  const inputRate = matched?.inputUsd ?? 0.25;
  const outputRate = matched?.outputUsd ?? 0.75;
  const usd = (safePrompt / 1_000_000) * inputRate + (safeCompletion / 1_000_000) * outputRate;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

export function normalizeSchoolQuotaKey(schoolName?: string | null): string {
  const cleaned = String(schoolName || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return cleaned || '*';
}

const UPPERCASE_SCHOOL_TOKENS = new Set([
  'sd', 'sdn', 'sds', 'sdit', 'mi', 'min', 'mis', 'uptd', 'kkg', 'paud', 'tk', 'slb',
  'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x',
]);

export function formatSchoolDisplayLabel(rawName?: string | null): string {
  const cleaned = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned || cleaned.toLowerCase() === 'belum diatur') return 'Belum Diatur';

  const hasUpper = /[A-Z]/.test(cleaned);
  const hasLower = /[a-z]/.test(cleaned);
  // Already mixed-case (e.g., "SDN 1 Wanayasa" or "SD Negeri 2 Nangerang"): preserve intentional casing
  if (hasUpper && hasLower) return cleaned;

  return cleaned
    .split(' ')
    .map((word) => {
      const lower = word.toLowerCase();
      if (UPPERCASE_SCHOOL_TOKENS.has(lower)) return lower.toUpperCase();
      return word
        .split('-')
        .map((part) => {
          const pLower = part.toLowerCase();
          if (UPPERCASE_SCHOOL_TOKENS.has(pLower)) return pLower.toUpperCase();
          return pLower ? pLower.charAt(0).toUpperCase() + pLower.slice(1) : '';
        })
        .join('-');
    })
    .join(' ');
}

function scoreSchoolDisplayCasing(label: string): number {
  const hasUpper = /[A-Z]/.test(label);
  const hasLower = /[a-z]/.test(label);
  if (hasUpper && hasLower) return 3;
  if (hasUpper) return 2;
  return 1;
}

function isMissingFinopsSchema(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return msg.includes('no such table') || msg.includes('no such column') || msg.includes('has no column named');
}

export async function getEffectiveSchoolQuota(db: D1Database, schoolName?: string | null): Promise<SchoolQuotaPolicy | null> {
  const key = normalizeSchoolQuotaKey(schoolName);
  try {
    if (key !== '*') {
      const stmt = db.prepare('SELECT * FROM ai_school_quotas WHERE school_key = ?');
      const specific: any = await stmt?.bind?.(key)?.first?.();
      if (specific && typeof specific === 'object' && 'is_enabled' in specific) {
        return specific as SchoolQuotaPolicy;
      }
    }
    const fallbackStmt = db.prepare("SELECT * FROM ai_school_quotas WHERE school_key = '*'");
    const fallback: any = await fallbackStmt?.first?.();
    if (fallback && typeof fallback === 'object' && 'is_enabled' in fallback) {
      return fallback as SchoolQuotaPolicy;
    }
    return null;
  } catch (err) {
    if (!isMissingFinopsSchema(err)) {
      console.warn('[AI FinOps] School quota lookup failed; failing open:', err);
    }
    return null;
  }
}

/**
 * Enforces configured per-school (or default '*' per-school fallback) daily request, monthly request,
 * monthly token, and monthly USD budget caps when `is_enabled = 1`.
 * - Exempts admin/super_admin roles so provider diagnostics never self-lockout.
 * - Uses WIB (+7 hours) date & month boundaries consistently.
 * - Scopes '*' default policy PER SCHOOL (not cluster-wide) so one heavy school cannot lock out others.
 */
export async function checkSchoolAiQuota(
  db: D1Database,
  user: { id?: number; sekolah?: string | null; role?: string | null; role_label?: string | null; role_extended?: string | null },
): Promise<QuotaCheckResult> {
  const effectiveRole = String(user?.role_extended || user?.role_label || user?.role || '').trim().toLowerCase();
  if (effectiveRole === 'admin' || effectiveRole === 'super_admin' || user?.role === 'admin') {
    return { allowed: true };
  }

  const policy = await getEffectiveSchoolQuota(db, user?.sekolah);
  if (!policy || !Number(policy.is_enabled)) {
    return { allowed: true, policy: policy || undefined };
  }

  const normalizedSchool = String(user?.sekolah || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const scopeLabel = normalizedSchool
    ? (policy.school_key === '*' ? formatSchoolDisplayLabel(user.sekolah) : policy.school_label)
    : 'Akun Pendidik';

  try {
    const useSchoolScope = Boolean(normalizedSchool);
    const scopeParam = useSchoolScope ? normalizedSchool : Number(user?.id || 0);
    const scopePredicate = useSchoolScope
      ? "LOWER(TRIM(COALESCE(sekolah, ''))) = ?"
      : 'user_id = ?';

    const dailyRow: any = await db.prepare(`
      SELECT COUNT(*) AS reqs
      FROM ai_generation_logs
      WHERE ${scopePredicate}
        AND date(created_at, '${WIB_SQL_OFFSET}') = date('now', '${WIB_SQL_OFFSET}')
    `).bind(scopeParam).first();

    let monthlyRequests = 0;
    let monthlyTokens = 0;
    let monthlyCostUsdRaw = 0;

    try {
      const monthlyRes = await db.prepare(`
        SELECT
          COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown') AS ai_provider,
          COALESCE(NULLIF(TRIM(model_name), ''), '') AS model_name,
          COUNT(*) AS reqs,
          COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
          COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
          COALESCE(SUM(total_tokens), 0) AS total_tokens
        FROM ai_generation_logs
        WHERE ${scopePredicate}
          AND strftime('%Y-%m', created_at, '${WIB_SQL_OFFSET}') = strftime('%Y-%m', 'now', '${WIB_SQL_OFFSET}')
        GROUP BY COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown'), COALESCE(NULLIF(TRIM(model_name), ''), '')
      `).bind(scopeParam).all();

      for (const row of (monthlyRes.results || []) as any[]) {
        const reqs = Number(row.reqs || 0);
        const prompt = Number(row.prompt_tokens || 0);
        const completion = Number(row.completion_tokens || 0);
        const total = Number(row.total_tokens || 0) || (prompt + completion);
        const effPrompt = (prompt === 0 && completion === 0 && total > 0) ? Math.floor(total / 2) : prompt;
        const effCompletion = (prompt === 0 && completion === 0 && total > 0) ? (total - effPrompt) : completion;
        monthlyRequests += reqs;
        monthlyTokens += total;
        monthlyCostUsdRaw += estimateAiCostUsd(row.model_name, row.ai_provider, effPrompt, effCompletion);
      }
    } catch (err) {
      if (!isMissingFinopsSchema(err)) throw err;
      const fallbackMonthly: any = await db.prepare(`
        SELECT COUNT(*) AS reqs
        FROM ai_generation_logs
        WHERE ${scopePredicate}
          AND strftime('%Y-%m', created_at, '${WIB_SQL_OFFSET}') = strftime('%Y-%m', 'now', '${WIB_SQL_OFFSET}')
      `).bind(scopeParam).first().catch(() => ({ reqs: 0 }));
      monthlyRequests = Number(fallbackMonthly?.reqs || 0);
    }

    const monthlyCostUsd = Math.round(monthlyCostUsdRaw * 1_000_000) / 1_000_000;
    const monthlyCostIdr = Math.round(monthlyCostUsd * USD_TO_IDR_RATE);
    const budgetLimitUsd = Math.max(0, Number(policy.monthly_budget_usd) || 0);
    const budgetLimitIdr = Math.round(budgetLimitUsd * USD_TO_IDR_RATE);
    const budgetExceeded = budgetLimitUsd > 0 && monthlyCostUsd >= budgetLimitUsd;

    const usage = {
      daily_requests: Number(dailyRow?.reqs || 0),
      monthly_requests: monthlyRequests,
      monthly_tokens: monthlyTokens,
      monthly_cost_usd: Math.round(monthlyCostUsd * 10000) / 10000,
      monthly_cost_idr: monthlyCostIdr,
      monthly_budget_usd: budgetLimitUsd,
    };

    const budget: QuotaBudgetMetadata = {
      monthly_budget_usd: budgetLimitUsd,
      monthly_budget_idr: budgetLimitIdr,
      estimated_cost_usd: usage.monthly_cost_usd,
      estimated_cost_idr: monthlyCostIdr,
      remaining_usd: budgetLimitUsd > 0 ? Math.max(0, Math.round((budgetLimitUsd - monthlyCostUsd) * 10000) / 10000) : 0,
      utilization_pct: budgetLimitUsd > 0 ? Math.min(999, Math.round((monthlyCostUsd / budgetLimitUsd) * 1000) / 10) : 0,
      exceeded: budgetExceeded,
    };

    if (policy.daily_request_limit > 0 && usage.daily_requests >= policy.daily_request_limit) {
      return {
        allowed: false,
        reason: `Kuota harian AI untuk ${scopeLabel} telah mencapai batas (${usage.daily_requests}/${policy.daily_request_limit} generasi hari ini). Hubungi Admin KKG jika perlu penyesuaian kuota.`,
        retryAfterSeconds: 3600,
        policy,
        usage,
        budget,
      };
    }

    if (policy.monthly_request_limit > 0 && usage.monthly_requests >= policy.monthly_request_limit) {
      return {
        allowed: false,
        reason: `Kuota bulanan AI untuk ${scopeLabel} telah mencapai batas (${usage.monthly_requests}/${policy.monthly_request_limit} generasi bulan ini).`,
        retryAfterSeconds: 3600,
        policy,
        usage,
        budget,
      };
    }

    if (policy.monthly_token_limit > 0 && usage.monthly_tokens >= policy.monthly_token_limit) {
      return {
        allowed: false,
        reason: `Anggaran token bulanan AI untuk ${scopeLabel} telah mencapai batas (${usage.monthly_tokens.toLocaleString('id-ID')}/${policy.monthly_token_limit.toLocaleString('id-ID')} token).`,
        retryAfterSeconds: 3600,
        policy,
        usage,
        budget,
      };
    }

    if (budgetExceeded) {
      return {
        allowed: false,
        reason: `Anggaran biaya bulanan AI untuk ${scopeLabel} telah mencapai batas ($${monthlyCostUsd.toFixed(4)}/$${budgetLimitUsd.toFixed(2)} USD atau Rp ${monthlyCostIdr.toLocaleString('id-ID')}/Rp ${budgetLimitIdr.toLocaleString('id-ID')}). Hubungi Admin KKG jika perlu penyesuaian anggaran.`,
        retryAfterSeconds: 3600,
        policy,
        usage,
        budget,
      };
    }

    return { allowed: true, policy, usage, budget };
  } catch (err) {
    if (isMissingFinopsSchema(err)) return { allowed: true };
    console.warn('[AI FinOps] Quota check warning:', err);
    return { allowed: true };
  }
}

export async function listSchoolAiQuotas(db: D1Database): Promise<SchoolQuotaPolicy[]> {
  try {
    const res = await db.prepare(`
      SELECT school_key, school_label, daily_request_limit, monthly_request_limit,
             monthly_token_limit, monthly_budget_usd, is_enabled, updated_at
      FROM ai_school_quotas
      ORDER BY CASE WHEN school_key = '*' THEN 0 ELSE 1 END, school_label ASC
    `).all();
    return (res.results || []) as unknown as SchoolQuotaPolicy[];
  } catch (err) {
    if (isMissingFinopsSchema(err)) return [];
    throw err;
  }
}

export function buildUpsertSchoolAiQuotaStatement(
  db: D1Database,
  input: {
    school_key?: string;
    school_label: string;
    daily_request_limit: number;
    monthly_request_limit: number;
    monthly_token_limit: number;
    monthly_budget_usd: number;
    is_enabled: boolean;
  },
  updatedBy: number,
): { statement: D1PreparedStatement; policy: SchoolQuotaPolicy } {
  const key = input.school_key === '*' ? '*' : normalizeSchoolQuotaKey(input.school_key || input.school_label);
  const label = key === '*' ? 'Default Semua Sekolah (Gugus)' : String(input.school_label || key).trim().slice(0, 150);
  const daily = Math.max(0, Math.min(100000, Math.floor(Number(input.daily_request_limit) || 0)));
  const monthlyReqs = Math.max(0, Math.min(1000000, Math.floor(Number(input.monthly_request_limit) || 0)));
  const monthlyTokens = Math.max(0, Math.min(1000000000, Math.floor(Number(input.monthly_token_limit) || 0)));
  const budgetUsd = Math.max(0, Math.min(100000, Math.round((Number(input.monthly_budget_usd) || 0) * 100) / 100));
  const enabled = input.is_enabled ? 1 : 0;

  const statement = db.prepare(`
    INSERT INTO ai_school_quotas (
      school_key, school_label, daily_request_limit, monthly_request_limit,
      monthly_token_limit, monthly_budget_usd, is_enabled, updated_by, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(school_key) DO UPDATE SET
      school_label = excluded.school_label,
      daily_request_limit = excluded.daily_request_limit,
      monthly_request_limit = excluded.monthly_request_limit,
      monthly_token_limit = excluded.monthly_token_limit,
      monthly_budget_usd = excluded.monthly_budget_usd,
      is_enabled = excluded.is_enabled,
      updated_by = excluded.updated_by,
      updated_at = CURRENT_TIMESTAMP
  `).bind(key, label, daily, monthlyReqs, monthlyTokens, budgetUsd, enabled, updatedBy);

  return {
    statement,
    policy: {
      school_key: key,
      school_label: label,
      daily_request_limit: daily,
      monthly_request_limit: monthlyReqs,
      monthly_token_limit: monthlyTokens,
      monthly_budget_usd: budgetUsd,
      is_enabled: enabled,
    },
  };
}

export async function upsertSchoolAiQuota(
  db: D1Database,
  input: {
    school_key?: string;
    school_label: string;
    daily_request_limit: number;
    monthly_request_limit: number;
    monthly_token_limit: number;
    monthly_budget_usd: number;
    is_enabled: boolean;
  },
  updatedBy: number,
): Promise<SchoolQuotaPolicy> {
  const { statement, policy } = buildUpsertSchoolAiQuotaStatement(db, input, updatedBy);
  await statement.run();
  return policy;
}

export async function getAiFinopsSummary(
  db: D1Database,
  days = 30,
  maxRows = FINOPS_SUMMARY_ROW_LIMIT,
) {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days)));
  const safeLimit = Math.max(1, Math.min(FINOPS_SUMMARY_ROW_LIMIT, Math.floor(Number(maxRows) || FINOPS_SUMMARY_ROW_LIMIT)));
  const modifier = `-${safeDays} days`;

  let hasExtendedCols = true;
  let rows: any[] = [];
  try {
    rows = (await db.prepare(`
      SELECT
        LOWER(TRIM(COALESCE(NULLIF(TRIM(sekolah), ''), 'Belum Diatur'))) AS school_key,
        COALESCE(NULLIF(TRIM(sekolah), ''), 'Belum Diatur') AS sekolah,
        COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown') AS ai_provider,
        COALESCE(NULLIF(TRIM(model_name), ''), '') AS model_name,
        feature_type,
        duration_ms,
        COALESCE(prompt_tokens, 0) AS prompt_tokens,
        COALESCE(completion_tokens, 0) AS completion_tokens,
        COALESCE(total_tokens, 0) AS total_tokens,
        failover_from,
        date(created_at, '${WIB_SQL_OFFSET}') AS day
      FROM ai_generation_logs
      WHERE date(created_at, '${WIB_SQL_OFFSET}') >= date('now', '${WIB_SQL_OFFSET}', ?)
      ORDER BY created_at DESC
      LIMIT ?
    `).bind(modifier, safeLimit).all()).results as any[];
  } catch (err) {
    if (!isMissingFinopsSchema(err)) throw err;
    hasExtendedCols = false;
    rows = (await db.prepare(`
      SELECT
        LOWER(TRIM(COALESCE(NULLIF(TRIM(sekolah), ''), 'Belum Diatur'))) AS school_key,
        COALESCE(NULLIF(TRIM(sekolah), ''), 'Belum Diatur') AS sekolah,
        COALESCE(NULLIF(TRIM(ai_provider), ''), 'unknown') AS ai_provider,
        '' AS model_name,
        feature_type,
        duration_ms,
        0 AS prompt_tokens,
        0 AS completion_tokens,
        0 AS total_tokens,
        NULL AS failover_from,
        date(created_at, '${WIB_SQL_OFFSET}') AS day
      FROM ai_generation_logs
      WHERE date(created_at, '${WIB_SQL_OFFSET}') >= date('now', '${WIB_SQL_OFFSET}', ?)
      ORDER BY created_at DESC
      LIMIT ?
    `).bind(modifier, safeLimit).all()).results as any[];
  }

  const truncated = rows.length >= safeLimit;

  let totalRequests = 0;
  let totalPrompt = 0;
  let totalCompletion = 0;
  let totalTokens = 0;
  let totalCostUsd = 0;
  let totalFailovers = 0;
  let durationSum = 0;
  let durationCount = 0;

  const byProviderMap = new Map<string, { ai_provider: string; model_name: string; requests: number; prompt_tokens: number; completion_tokens: number; total_tokens: number; cost_usd: number; failovers: number }>();
  const bySchoolMap = new Map<string, { school_key: string; sekolah: string; labelScore: number; requests: number; total_tokens: number; cost_usd: number }>();
  const byFeatureMap = new Map<string, { feature_type: string; requests: number; total_tokens: number; cost_usd: number }>();

  for (const row of rows) {
    const prompt = Number(row.prompt_tokens || 0);
    const completion = Number(row.completion_tokens || 0);
    const tokens = Number(row.total_tokens || 0) || (prompt + completion);
    const effPrompt = (prompt === 0 && completion === 0 && tokens > 0) ? Math.floor(tokens / 2) : prompt;
    const effCompletion = (prompt === 0 && completion === 0 && tokens > 0) ? (tokens - effPrompt) : completion;
    const costUsd = estimateAiCostUsd(row.model_name, row.ai_provider, effPrompt, effCompletion);
    const isFailover = Boolean(row.failover_from);
    const dur = Number(row.duration_ms || 0);

    totalRequests++;
    totalPrompt += prompt;
    totalCompletion += completion;
    totalTokens += tokens;
    totalCostUsd += costUsd;
    if (isFailover) totalFailovers++;
    if (dur > 0) { durationSum += dur; durationCount++; }

    const pKey = `${row.ai_provider}::${row.model_name}`;
    const pAcc = byProviderMap.get(pKey) || {
      ai_provider: row.ai_provider,
      model_name: row.model_name || '-',
      requests: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      total_tokens: 0,
      cost_usd: 0,
      failovers: 0,
    };
    pAcc.requests++;
    pAcc.prompt_tokens += prompt;
    pAcc.completion_tokens += completion;
    pAcc.total_tokens += tokens;
    pAcc.cost_usd += costUsd;
    if (isFailover) pAcc.failovers++;
    byProviderMap.set(pKey, pAcc);

    const rawSchool = String(row.sekolah || '').trim().replace(/\s+/g, ' ');
    const isUnsetSchool = !rawSchool || rawSchool.toLowerCase() === 'belum diatur';
    const schoolKey = isUnsetSchool ? 'belum diatur' : rawSchool.toLowerCase();
    const candidateLabel = isUnsetSchool ? 'Belum Diatur' : rawSchool;
    const candidateScore = scoreSchoolDisplayCasing(candidateLabel);

    const sAcc = bySchoolMap.get(schoolKey) || {
      school_key: schoolKey,
      sekolah: candidateLabel,
      labelScore: candidateScore,
      requests: 0,
      total_tokens: 0,
      cost_usd: 0,
    };
    if (candidateScore > sAcc.labelScore) {
      sAcc.sekolah = candidateLabel;
      sAcc.labelScore = candidateScore;
    }
    sAcc.requests++;
    sAcc.total_tokens += tokens;
    sAcc.cost_usd += costUsd;
    bySchoolMap.set(schoolKey, sAcc);

    const fAcc = byFeatureMap.get(row.feature_type) || { feature_type: row.feature_type, requests: 0, total_tokens: 0, cost_usd: 0 };
    fAcc.requests++;
    fAcc.total_tokens += tokens;
    fAcc.cost_usd += costUsd;
    byFeatureMap.set(row.feature_type, fAcc);
  }

  const [quotas, canonicalSchoolsRes] = await Promise.all([
    listSchoolAiQuotas(db),
    db.prepare('SELECT nama FROM sekolah').all().catch(() => ({ results: [] })),
  ]);

  const canonicalSchoolMap = new Map<string, string>();
  for (const sch of (canonicalSchoolsRes.results || []) as any[]) {
    const nama = String(sch?.nama || '').trim().replace(/\s+/g, ' ');
    if (nama) canonicalSchoolMap.set(nama.toLowerCase(), nama);
  }

  const defaultQuota = quotas.find(q => q.school_key === '*') || null;
  const quotaByKey = new Map(quotas.map(q => [q.school_key, q]));

  const bySchool = [...bySchoolMap.values()]
    .map(item => {
      const specificQuota = item.school_key !== 'belum diatur' ? quotaByKey.get(item.school_key) : undefined;
      const q = specificQuota || defaultQuota;
      const displayLabel = item.school_key === 'belum diatur'
        ? 'Belum Diatur'
        : (canonicalSchoolMap.get(item.school_key)
          || specificQuota?.school_label
          || formatSchoolDisplayLabel(item.sekolah));
      const reqPct = q && q.monthly_request_limit > 0 ? Math.min(999, Math.round((item.requests / q.monthly_request_limit) * 100)) : 0;
      const budgetLimit = Number(q?.monthly_budget_usd || 0);
      const budgetPct = budgetLimit > 0 ? Math.min(999, Math.round((item.cost_usd / budgetLimit) * 1000) / 10) : 0;
      return {
        school_key: item.school_key,
        sekolah: displayLabel,
        requests: item.requests,
        total_tokens: item.total_tokens,
        cost_usd: Math.round(item.cost_usd * 10000) / 10000,
        cost_idr: Math.round(item.cost_usd * USD_TO_IDR_RATE),
        quota_request_limit: q?.monthly_request_limit || 0,
        quota_budget_usd: budgetLimit,
        quota_enabled: Boolean(q?.is_enabled),
        quota_utilization_pct: reqPct,
        budget_utilization_pct: budgetPct,
      };
    })
    .sort((a, b) => b.total_tokens - a.total_tokens || b.requests - a.requests);

  const byProvider = [...byProviderMap.values()]
    .map(item => ({
      ...item,
      cost_usd: Math.round(item.cost_usd * 10000) / 10000,
      cost_idr: Math.round(item.cost_usd * USD_TO_IDR_RATE),
    }))
    .sort((a, b) => b.requests - a.requests);

  const byFeature = [...byFeatureMap.values()]
    .map(item => ({
      ...item,
      cost_usd: Math.round(item.cost_usd * 10000) / 10000,
      cost_idr: Math.round(item.cost_usd * USD_TO_IDR_RATE),
    }))
    .sort((a, b) => b.requests - a.requests);

  return {
    period_days: safeDays,
    schema_ready: hasExtendedCols,
    truncated,
    row_limit: safeLimit,
    timezone: 'WIB',
    usd_to_idr_rate: USD_TO_IDR_RATE,
    totals: {
      requests: totalRequests,
      prompt_tokens: totalPrompt,
      completion_tokens: totalCompletion,
      total_tokens: totalTokens,
      estimated_cost_usd: Math.round(totalCostUsd * 10000) / 10000,
      estimated_cost_idr: Math.round(totalCostUsd * USD_TO_IDR_RATE),
      failover_count: totalFailovers,
      failover_rate_pct: totalRequests > 0 ? Math.round((totalFailovers / totalRequests) * 1000) / 10 : 0,
      avg_duration_ms: durationCount > 0 ? Math.round(durationSum / durationCount) : 0,
    },
    by_provider: byProvider,
    by_school: bySchool,
    by_feature: byFeature,
    quotas,
  };
}
