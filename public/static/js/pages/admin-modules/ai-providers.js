import { state } from '../../state.js';
import { api } from '../../api.js';
import { escapeHtml, sanitizeSafeUrl, parseDate, confirm } from '../../utils.js';
import { organizationIdentity } from '../../organization.js';
import { openAdminModal, closeAdminModal, showUndoActionBar, setBusyButton } from './shared-state.js';

const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);

let editingProviderId = null;
let currentProviders = [];
let priorityMoving = false;
let syncedPresets = null;

// Synced 1-to-1 with GET /api/admin/ai-providers/presets (src/routes/admin/ai-providers.ts)
export const DEFAULT_AI_PRESETS = [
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

const LEGACY_PRESET_ALIASES = {
  openai_gpt4o: 'openai-gpt4o',
  openai_gpt4o_mini: 'openai-gpt4o-mini',
  gemini_flash: 'gemini-flash',
  gemini_25_flash: 'gemini-25-flash',
  claude_anthropic: 'claude-anthropic',
  mistral_large: 'mistral-large',
  groq_llama: 'groq-llama',
  openrouter: 'openrouter-auto',
  together_ai: 'together-ai',
  deepseek_v3: 'deepseek-v3',
  glm4_flash: 'glm4-flash',
  modelscope_image: 'modelscope-image',
  vultr_inference: 'vultr-inference',
  vultr_image: 'vultr-inference',
  ollama_local: 'ollama-local',
};

function getPresetList() {
  return Array.isArray(syncedPresets) && syncedPresets.length > 0 ? syncedPresets : DEFAULT_AI_PRESETS;
}

export function resolveAiPreset(presetKey) {
  if (!presetKey) return null;
  const normalized = LEGACY_PRESET_ALIASES[presetKey] || String(presetKey).trim();
  return getPresetList().find((p) => p.slug === normalized) || null;
}

function renderAiPresetsBar() {
  const bar = document.getElementById('ai-presets-bar-buttons');
  if (!bar) return;
  const presets = getPresetList();
  bar.innerHTML = presets.map((preset) => {
    const isImage = preset.capability === 'image';
    const toneCls = isImage
      ? 'text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 font-semibold'
      : 'text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-slate-700 font-medium';
    return `<button type="button" data-preset-slug="${escapeHtml(preset.slug)}" onclick="showAddAiProviderModal(this.dataset.presetSlug)" class="px-3 py-1.5 bg-white dark:bg-slate-800 ${toneCls} rounded-lg border shadow-2xs transition-all cursor-pointer">+ ${escapeHtml(preset.name)}</button>`;
  }).join('');
}

window.loadAiProviderPresets = async function loadAiProviderPresets(force = false) {
  if (syncedPresets && !force) {
    renderAiPresetsBar();
    return syncedPresets;
  }
  try {
    const res = await api('/admin/ai-providers/presets');
    if (Array.isArray(res?.data) && res.data.length > 0) {
      syncedPresets = res.data;
    }
  } catch {
    // Fall back silently to DEFAULT_AI_PRESETS synced with backend
  }
  renderAiPresetsBar();
  return getPresetList();
};

// ============================================
// Robust JSON Unwrapping Helper
// Cleans up multi-level stringified JSON bugs (e.g. "\"\\\"\\\\\\\"{}\\\\\\\\\"\\\"\"" -> {})
// ============================================
export function unwrapNestedJson(input) {
  if (input === null || input === undefined) return {};
  if (typeof input === 'object') {
    return Array.isArray(input) ? {} : input;
  }

  let curr = String(input).trim();
  if (!curr || curr === '{}') return {};

  let attempts = 0;
  while (typeof curr === 'string' && attempts < 10) {
    curr = curr.trim();
    if (!curr || curr === '{}') return {};

    try {
      const parsed = JSON.parse(curr);
      curr = parsed;
      attempts++;
    } catch {
      // If direct parse fails, try unescaping backslashes
      try {
        if (curr.includes('\\"')) {
          const unescaped = curr.replace(/\\\\/g, '\\').replace(/\\"/g, '"');
          const parsed = JSON.parse(unescaped);
          curr = parsed;
          attempts++;
        } else {
          break;
        }
      } catch {
        break;
      }
    }
  }

  if (typeof curr === 'object' && curr !== null && !Array.isArray(curr)) {
    return curr;
  }
  return {};
}
window.unwrapNestedJson = unwrapNestedJson;

// ============================================
// Load AI Providers
// ============================================

window.loadAdminAiProviders = async function loadAdminAiProviders(retryCount = 0) {
  const container = document.getElementById('ai-providers-list');
  if (!container) return;

  if (retryCount === 0) {
    container.innerHTML = `
      <div class="flex items-center justify-center py-12 text-slate-400">
        <i class="fas fa-spinner fa-spin text-2xl mr-3 text-indigo-600"></i> Memuat provider AI...
      </div>
    `;
  }

  try {
    const [res] = await Promise.all([
      api('/admin/ai-providers'),
      window.loadAiProviderPresets().catch(() => null),
    ]);
    currentProviders = res.data || [];

    if (currentProviders.length === 0) {
      container.innerHTML = `
        <div class="text-center py-12 text-slate-500 dark:text-slate-400 bg-white/50 dark:bg-slate-900/60 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
          <i class="fas fa-robot text-4xl opacity-20 mb-3 block"></i>
          <p class="font-medium text-slate-700 dark:text-slate-200">Belum ada provider AI yang terdaftar</p>
          <p class="text-xs text-slate-400 dark:text-slate-400 mt-1 mb-4">Tambahkan provider AI custom untuk digunakan pada generator surat, RPP, dan modul ajar.</p>
          <button onclick="showAddAiProviderModal()" class="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer">
            <i class="fas fa-plus mr-1.5"></i> Tambah Provider
          </button>
        </div>
      `;
      return;
    }

    const activeCount = currentProviders.filter(p => p.is_active).length;
    const healthyCount = currentProviders.filter(p => p.is_active && p.last_check_ok === 1).length;
    const failedCount = currentProviders.filter(p => p.is_active && p.last_check_ok === -1).length;
    const totalCalls = currentProviders.reduce((sum, p) => sum + (Number(p.total_calls) || 0), 0);
    const totalTokens = currentProviders.reduce((sum, p) => sum + (Number(p.total_tokens_used) || 0), 0);

    const healthBanner = `
      <div id="ai-health-summary-banner" class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 px-4 py-3">
          <div class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Provider Aktif</div>
          <div class="text-lg font-extrabold text-slate-900 dark:text-slate-100 font-mono mt-0.5">${activeCount} <span class="text-xs font-normal text-slate-500 dark:text-slate-400">/ ${currentProviders.length}</span></div>
        </div>
        <div class="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-4 py-3">
          <div class="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Live &amp; Sehat</div>
          <div class="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 font-mono mt-0.5">${healthyCount}</div>
        </div>
        <div class="rounded-2xl border ${failedCount > 0 ? 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70'} px-4 py-3">
          <div class="text-[10px] font-bold uppercase tracking-wider ${failedCount > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-500 dark:text-slate-400'}">Cooldown / Gagal</div>
          <div class="text-lg font-extrabold ${failedCount > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-slate-800 dark:text-slate-100'} font-mono mt-0.5">${failedCount}</div>
        </div>
        <div class="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 px-4 py-3">
          <div class="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">Total Panggilan</div>
          <div class="text-lg font-extrabold text-indigo-700 dark:text-indigo-300 font-mono mt-0.5">${totalCalls}x <span class="text-xs font-normal text-indigo-500 dark:text-indigo-400">· ${totalTokens > 1000 ? (totalTokens / 1000).toFixed(1) + 'k' : totalTokens} tok</span></div>
        </div>
      </div>
    `;

    container.innerHTML = `
      ${healthBanner}
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${currentProviders.map((p, idx) => renderProviderCard(p, idx)).join('')}
      </div>
    `;
  } catch (e) {
    // Retry otomatis 1x jika terjadi transient network/socket glitch (misal dev server HMR reload sesaat)
    if (retryCount < 1 && (e.code === 'NETWORK_ERROR' || e.message?.includes('Gagal menghubungi server') || e.message?.includes('network'))) {
      console.warn('[AI-Providers] Transient connection issue detected, auto-retrying in 500ms...', e);
      await new Promise(r => setTimeout(r, 500));
      return window.loadAdminAiProviders(retryCount + 1);
    }

    console.error('Failed to load AI providers:', e);
    container.innerHTML = `
      <div class="text-center py-8 text-rose-500 bg-rose-50/50 rounded-2xl border border-rose-200 p-6">
        <i class="fas fa-triangle-exclamation text-2xl mb-2 block"></i>
        <p class="font-medium text-sm">${escapeHtml(e.message || 'Gagal memuat daftar provider AI')}</p>
        <button onclick="loadAdminAiProviders()" class="mt-3 px-3 py-1.5 bg-white border border-rose-200 text-rose-700 rounded-lg text-xs hover:bg-rose-50">
          Coba Lagi
        </button>
      </div>
    `;
  }
};

// ============================================
// Render Provider Card
// ============================================

function renderProviderCard(p, idx) {
  const typeBadges = {
    openai_compat: { label: 'OpenAI Compatible', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    anthropic: { label: 'Anthropic Native', color: 'bg-purple-50 text-purple-700 border-purple-200' },
    gemini_sdk: { label: 'Google Gemini SDK', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    bedrock: { label: 'AWS Bedrock', color: 'bg-amber-50 text-amber-700 border-amber-200' },
    custom_proxy: { label: 'Custom HTTP Proxy', color: 'bg-slate-100 text-slate-700 border-slate-200' },
  };

  const badge = typeBadges[p.api_type] || { label: p.api_type, color: 'bg-slate-100 text-slate-600 border-slate-200' };

  // Capability badge
  const capBadges = {
    text: { label: '🤖 LLM Text', color: 'bg-blue-50 text-blue-700 border-blue-200' },
    image: { label: '🎨 Image Gen', color: 'bg-pink-50 text-pink-700 border-pink-200' },
    both: { label: '🧠 LLM + Image', color: 'bg-teal-50 text-teal-700 border-teal-200' },
  };
  const capBadge = capBadges[p.capability] || capBadges.text;

  // Status check styling
  let statusBadge = '<span class="inline-flex items-center text-[10px] text-slate-400 font-medium"><span class="w-2 h-2 rounded-full bg-slate-300 mr-1.5"></span>Belum diuji</span>';
  if (p.last_check_ok === 1) {
    statusBadge = `<span class="inline-flex items-center text-[10px] text-emerald-600 font-medium bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200" title="Terakhir diuji: ${escapeHtml(p.last_check_at || '-')}"><span class="w-2 h-2 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>LIVE (${p.last_check_ms || 0}ms)</span>`;
  } else if (p.last_check_ok === -1) {
    statusBadge = `<span class="inline-flex items-center text-[10px] text-rose-600 font-medium bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200" title="${escapeHtml(p.last_error || 'Gagal merespons')}"><span class="w-2 h-2 rounded-full bg-rose-500 mr-1.5"></span>GAGAL (${p.last_check_ms || 0}ms)</span>`;
  }

  const keyCount = p.key_count || (p.api_key && p.api_key.includes('\n') ? p.api_key.split('\n').length : (p.api_key ? 1 : 0));
  const poolBadge = keyCount > 1
    ? `<button type="button" onclick="checkAiProviderLive(${p.id})" class="text-[10px] font-semibold bg-violet-50 hover:bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full border border-violet-200 transition-colors cursor-pointer flex items-center gap-1" title="Klik untuk inspeksi kesehatan detail tiap kunci"><i class="fas fa-layer-group text-[9px] text-violet-500"></i>${keyCount} Keys (Pool) <i class="fas fa-magnifying-glass text-[8px] text-violet-400"></i></button>`
    : '';

  return `
    <div class="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl p-5 border ${p.is_active ? 'border-slate-200/80 dark:border-slate-700 shadow-sm' : 'border-slate-200/40 dark:border-slate-800 opacity-60'} hover:shadow-md transition-all relative group" id="provider-card-${p.id}">
      <!-- Top header -->
      <div class="flex items-start justify-between gap-3 mb-3">
        <div class="flex items-center gap-2.5">
          <span class="w-8 h-8 rounded-xl ${p.is_active ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 border-indigo-100/50 dark:border-indigo-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'} flex items-center justify-center font-bold text-xs border">
            #${p.priority}
          </span>
          <div>
            <h4 class="font-display font-semibold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
              ${escapeHtml(p.name)}
              ${!p.is_active ? '<span class="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded">Nonaktif</span>' : ''}
            </h4>
            <p class="text-[11px] text-slate-400 font-mono">${escapeHtml(p.slug)}</p>
          </div>
        </div>

        <div class="flex items-center gap-1">
          <button type="button" onclick="moveAiProviderPriority(${Number(p.id)}, -1)" ${idx === 0 ? 'disabled' : ''} class="p-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors" title="Naikkan prioritas failover" aria-label="Naikkan prioritas">
            <i class="fas fa-chevron-up"></i>
          </button>
          <button type="button" onclick="moveAiProviderPriority(${Number(p.id)}, 1)" ${idx === currentProviders.length - 1 ? 'disabled' : ''} class="p-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed transition-colors" title="Turunkan prioritas failover" aria-label="Turunkan prioritas">
            <i class="fas fa-chevron-down"></i>
          </button>
          <button type="button" onclick="toggleAiProviderActive(${Number(p.id)})" class="p-1.5 rounded-lg text-xs ${p.is_active ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'} transition-colors" title="${p.is_active ? 'Klik untuk nonaktifkan' : 'Klik untuk aktifkan'}" aria-label="Toggle aktif">
            <i class="fas ${p.is_active ? 'fa-toggle-on text-lg' : 'fa-toggle-off text-lg'}"></i>
          </button>
          <button type="button" onclick="showEditAiProviderModal(${p.id})" class="p-1.5 rounded-lg text-xs text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" title="Edit">
            <i class="fas fa-pen"></i>
          </button>
          <button type="button" onclick="deleteAiProvider(${Number(p.id)})" class="p-1.5 rounded-lg text-xs text-rose-500 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors" title="Hapus">
            <i class="fas fa-trash-alt"></i>
          </button>
        </div>
      </div>

      <!-- Badges & info -->
      <div class="flex flex-wrap items-center gap-1.5 mb-3">
        <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.color}">
          ${escapeHtml(badge.label)}
        </span>
        <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full border ${capBadge.color}">
          ${capBadge.label}
        </span>
        <span class="text-[10px] font-mono bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full border border-slate-200/60 dark:border-slate-700 truncate max-w-[180px]" title="${escapeHtml(p.model)}">
          <i class="fas fa-cube text-[9px] mr-1 text-slate-400"></i>${escapeHtml(p.model)}
        </span>
        ${poolBadge}
        <span class="text-[10px] font-mono bg-indigo-50/70 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full border border-indigo-100/80 dark:border-indigo-800" title="Total penggunaan token: ${p.total_tokens_used || 0}">
          <i class="fas fa-chart-simple text-[9px] mr-1 text-indigo-400"></i>${p.total_calls || 0}x · ${(p.total_tokens_used || 0) > 1000 ? ((p.total_tokens_used || 0) / 1000).toFixed(1) + 'k' : (p.total_tokens_used || 0)} tok
        </span>
        ${statusBadge}
      </div>

      <!-- Endpoint & detail -->
      <div class="bg-slate-50/70 dark:bg-slate-800/80 rounded-xl p-2.5 text-[11px] font-mono text-slate-600 dark:text-slate-300 space-y-1 mb-3 border border-slate-100 dark:border-slate-700">
        <div class="truncate" title="${escapeHtml(p.base_url)}">
          <span class="text-slate-400 select-none">URL:</span> ${escapeHtml(p.base_url)}
        </div>
        <div class="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>Key: <code class="bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded border border-slate-200/50 dark:border-slate-700 ${keyCount > 1 ? 'text-violet-700 dark:text-violet-300 font-semibold' : 'text-slate-700 dark:text-slate-200'}">${keyCount > 1 ? `${keyCount} Kunci (Pool)` : escapeHtml(p.api_key || '(dari env / kosong)')}</code></span>
          <span>Max: ${p.max_tokens || 8192} tok</span>
          <span>Temp: ${p.temperature ?? 0.7}</span>
        </div>
      </div>

      ${p.last_check_ok === -1 && p.last_error ? `
      <div class="mb-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/50 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-2">
        <i class="fas fa-circle-exclamation mt-0.5 shrink-0"></i>
        <span class="line-clamp-2" title="${escapeHtml(p.last_error)}">${escapeHtml(p.last_error)}</span>
      </div>
      ` : ''}

      <!-- Bottom action: Check Live & Test Image -->
      <div class="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
        <span class="text-[11px] text-slate-400">
          ${p.last_check_at ? `Uji: ${escapeHtml((parseDate(p.last_check_at) || new Date(p.last_check_at)).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }))}` : 'Belum pernah diuji'}
        </span>
        <div class="flex items-center gap-1.5">
          ${(p.capability === 'image' || p.capability === 'both' ||
             (p.slug && (p.slug.includes('vultr') || p.slug.includes('modelscope') || p.slug.includes('image') || p.slug.includes('flux'))) ||
             (p.model && (p.model.includes('image') || p.model.includes('turbo') || p.model.includes('flux') || p.model.includes('sd')))) ? `
            <button type="button" id="test-img-btn-${p.id}" onclick="testAiProviderImageGen(${p.id})" class="px-2.5 py-1 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer" title="Uji generasi gambar langsung (ModelScope / Vultr)">
              <i class="fas fa-image text-[10px]"></i> Tes Gambar
            </button>
          ` : ''}
          <button type="button" id="check-btn-${p.id}" onclick="checkAiProviderLive(${p.id})" class="px-3 py-1 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 font-semibold rounded-lg text-xs transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer">
            <i class="fas fa-bolt text-[10px]"></i> Check Live
          </button>
        </div>
      </div>
    </div>
  `;
}

// ============================================
// Check Live & Key Diagnostics Modal
// ============================================

window.checkAiProviderLive = async function checkAiProviderLive(id) {
  const btn = document.getElementById(`check-btn-${id}`);
  const originalHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin text-xs"></i> Menguji...';
  }

  try {
    const res = await api(`/admin/ai-providers/${id}/check`, { method: 'POST' });
    const data = res.data || {};

    if (data.ok) {
      if (data.total_keys && data.total_keys > 1) {
        moduleToast('AI Provider', `Pool Aktif! ${data.valid_keys}/${data.total_keys} Kunci OK (${data.latency_ms}ms)`, 'success');
      } else {
        moduleToast('AI Provider', `Provider aktif! Latency: ${data.latency_ms}ms`, 'success');
      }
    } else {
      moduleToast('AI Provider', `Gagal merespons: ${data.error || 'Unknown error'}`, 'error');
    }

    // Always show detailed diagnostics modal if key details are available
    if (data.keys_detail && data.keys_detail.length > 0) {
      window.showAiKeyDiagnostics(id, data);
    }

    // Reload list to update status badge in background
    await window.loadAdminAiProviders();
  } catch (e) {
    moduleToast('AI Provider', e.message || 'Gagal melakukan check live', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
};

window.showAiKeyDiagnostics = function showAiKeyDiagnostics(id, checkData) {
  const p = currentProviders.find(item => item.id === id);
  const title = document.getElementById('ai-key-diag-title');
  const subtitle = document.getElementById('ai-key-diag-subtitle');
  const summary = document.getElementById('ai-key-diag-summary');
  const tbody = document.getElementById('ai-key-diag-tbody');
  const editBtn = document.getElementById('ai-key-diag-edit-btn');

  if (title) title.textContent = `Diagnostik Pool Kunci: ${p ? p.name : 'AI Provider'}`;
  if (subtitle) subtitle.textContent = `Model: ${p ? p.model : '-'} · Slug: ${p ? p.slug : '-'}`;

  const details = checkData.keys_detail || [];
  const total = details.length || checkData.total_keys || 1;
  const liveCount = details.filter(k => k.status === 'live').length;
  const rateLimitCount = details.filter(k => k.status === 'rate_limited').length;
  const errorCount = details.filter(k => k.status === 'invalid' || k.status === 'error').length;

  if (summary) {
    summary.innerHTML = `
      <div class="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
        <span class="text-[10px] text-slate-500 font-semibold uppercase tracking-wider block mb-1">Total Kunci</span>
        <div class="text-xl font-extrabold text-slate-800 font-mono">${total} <span class="text-xs font-normal text-slate-400">Keys</span></div>
      </div>
      <div class="bg-emerald-50/80 p-3.5 rounded-2xl border border-emerald-200/70">
        <span class="text-[10px] text-emerald-700 font-semibold uppercase tracking-wider block mb-1">🟢 Live & Responsif</span>
        <div class="text-xl font-extrabold text-emerald-700 font-mono">${liveCount} <span class="text-xs font-normal text-emerald-600/70">Kunci</span></div>
      </div>
      <div class="bg-amber-50/80 p-3.5 rounded-2xl border border-amber-200/70">
        <span class="text-[10px] text-amber-700 font-semibold uppercase tracking-wider block mb-1">🟡 Rate Limit (429)</span>
        <div class="text-xl font-extrabold text-amber-700 font-mono">${rateLimitCount} <span class="text-xs font-normal text-amber-600/70">Kunci</span></div>
      </div>
      <div class="bg-rose-50/80 p-3.5 rounded-2xl border border-rose-200/70">
        <span class="text-[10px] text-rose-700 font-semibold uppercase tracking-wider block mb-1">🔴 Invalid / Error</span>
        <div class="text-xl font-extrabold text-rose-700 font-mono">${errorCount} <span class="text-xs font-normal text-rose-600/70">Kunci</span></div>
      </div>
    `;
  }

  if (tbody) {
    if (details.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="py-8 text-center text-slate-400 font-sans">Tidak ada detail kunci yang dapat ditampilkan.</td></tr>`;
    } else {
      tbody.innerHTML = details.map(k => {
        let badgeHtml = '';
        let rowBg = '';

        if (k.status === 'live') {
          badgeHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>LIVE</span>`;
          rowBg = 'bg-white hover:bg-slate-50/80';
        } else if (k.status === 'rate_limited') {
          badgeHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs"><i class="fas fa-hourglass-half text-[9px]"></i>LIMIT (429)</span>`;
          rowBg = 'bg-amber-50/30 hover:bg-amber-50/60';
        } else if (k.status === 'invalid') {
          badgeHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs"><i class="fas fa-ban text-[9px]"></i>INVALID</span>`;
          rowBg = 'bg-rose-50/40 hover:bg-rose-50/70';
        } else {
          badgeHtml = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs"><i class="fas fa-triangle-exclamation text-[9px]"></i>ERROR</span>`;
          rowBg = 'bg-rose-50/40 hover:bg-rose-50/70';
        }

        const latHtml = k.latency_ms !== undefined ? `<span class="font-bold text-slate-700">${k.latency_ms}ms</span>` : `<span class="text-slate-400">-</span>`;

        return `
          <tr class="${rowBg} transition-colors border-t border-slate-100">
            <td class="px-4 py-3 text-center font-bold text-slate-500 font-mono">#${k.index}</td>
            <td class="px-4 py-3 font-mono">
              <span class="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80 text-slate-800 text-xs select-all">${escapeHtml(k.masked)}</span>
            </td>
            <td class="px-4 py-3 text-center">${badgeHtml}</td>
            <td class="px-4 py-3 text-right font-mono">${latHtml}</td>
            <td class="px-4 py-3 text-slate-700 text-xs font-sans">
              <p class="leading-snug">${escapeHtml(k.error || '-')}</p>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  if (editBtn) {
    editBtn.onclick = () => {
      closeAdminModal('ai-key-diagnostics-modal');
      setTimeout(() => {
        showEditAiProviderModal(id);
      }, 150);
    };
  }

  openAdminModal('ai-key-diagnostics-modal');
};

// ============================================
// Test Image Generation (e.g. Z-Image Turbo)
// ============================================

window.testAiProviderImageGen = async function testAiProviderImageGen(id) {
  const btn = document.getElementById(`test-img-btn-${id}`);
  const originalHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin text-[10px]"></i> Generating...';
  }

  try {
    const res = await api(`/admin/ai-providers/${id}/test-image`, {
      method: 'POST',
      body: {
        prompt: 'clear 2d educational textbook illustration of Indonesian founding father Mohammad Yamin, clean white background, vector art, sharp details'
      }
    });

    const data = res.data || {};
    if (data.url) {
      const imgElem = document.getElementById('ai-img-test-result');
      const badgeElem = document.getElementById('ai-img-test-provider-badge');
      const latElem = document.getElementById('ai-img-test-latency');
      const promptElem = document.getElementById('ai-img-test-prompt');
      const subElem = document.getElementById('ai-img-test-subtitle');

      const safeImgUrl = sanitizeSafeUrl(data.url);
      if (imgElem && safeImgUrl) imgElem.src = safeImgUrl;
      const providerTag = data.providerTag || (/modelscope/i.test(data.model || '') ? 'scope' : 'vultr');
      if (badgeElem) {
        badgeElem.className = `pointer-events-none select-none absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide shadow-sm text-white ${providerTag === 'scope' ? 'bg-teal-600/90 border-teal-300/60' : 'bg-indigo-600/90 border-indigo-300/60'}`;
        badgeElem.innerHTML = `<i class="fas fa-wand-magic-sparkles text-[9px]"></i><span>${escapeHtml(providerTag)}</span>`;
      }
      if (latElem) latElem.textContent = `Latency: ${data.latency_ms || 0}ms`;
      if (promptElem) promptElem.textContent = data.prompt || '-';
      if (subElem) subElem.textContent = `Model: ${data.model || 'z-image-turbo'} (${providerTag})`;

      if (typeof window.openAdminModal === 'function') {
        window.openAdminModal('ai-image-test-modal');
      } else {
        const modal = document.getElementById('ai-image-test-modal');
        if (modal) modal.classList.remove('hidden');
      }
      moduleToast('AI Provider', `Berhasil generate gambar [${providerTag}] (${data.latency_ms}ms)!`, 'success');
    } else {
      moduleToast('AI Provider', res.message || 'Gagal menghasilkan gambar', 'error');
    }
  } catch (e) {
    moduleToast('AI Provider', e.message || 'Gagal menguji generasi gambar', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = originalHtml;
    }
  }
};

window.updateAiKeyCountPill = function updateAiKeyCountPill() {
  const textarea = document.getElementById('aip-api_key');
  const pill = document.getElementById('aip-key-count-pill');
  if (!textarea || !pill) return;
  const val = textarea.value.trim();
  if (!val) {
    pill.classList.add('hidden');
    return;
  }
  const lines = val.split(/[\r\n]+/).map(s => s.trim()).filter(Boolean);
  const count = lines.length;
  pill.classList.remove('hidden');
  if (count > 1) {
    pill.textContent = `${count} Kunci (Auto-Rotasi)`;
    pill.className = 'text-[11px] font-mono font-semibold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full border border-violet-200';
  } else {
    pill.textContent = '1 Kunci';
    pill.className = 'text-[11px] font-mono font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100';
  }
};

// ============================================
// Toggle Active
// ============================================

window.moveAiProviderPriority = async function moveAiProviderPriority(id, delta) {
  if (priorityMoving) return;
  const idx = currentProviders.findIndex((p) => Number(p.id) === Number(id));
  const targetIdx = idx + delta;
  if (idx < 0 || targetIdx < 0 || targetIdx >= currentProviders.length) return;
  const curr = currentProviders[idx];
  const neighbor = currentProviders[targetIdx];
  const currPrio = Math.min(999, Math.max(1, Number(curr.priority) || 1));
  const neighborPrio = Math.min(999, Math.max(1, Number(neighbor.priority) || 1));

  let nextCurrPriority = neighborPrio;
  let nextNeighborPriority = currPrio;
  if (neighborPrio === currPrio) {
    if (delta < 0) {
      if (currPrio > 1) {
        nextCurrPriority = currPrio - 1;
        nextNeighborPriority = currPrio;
      } else {
        nextCurrPriority = 1;
        nextNeighborPriority = 2;
      }
    } else {
      if (currPrio < 999) {
        nextCurrPriority = currPrio + 1;
        nextNeighborPriority = currPrio;
      } else {
        nextCurrPriority = 999;
        nextNeighborPriority = 998;
      }
    }
  }

  priorityMoving = true;
  try {
    await Promise.all([
      api(`/admin/ai-providers/${curr.id}`, { method: 'PUT', body: { priority: nextCurrPriority } }),
      api(`/admin/ai-providers/${neighbor.id}`, { method: 'PUT', body: { priority: nextNeighborPriority } }),
    ]);
    moduleToast('AI Provider', `Prioritas "${curr.name}" diperbarui ke #${nextCurrPriority}`, 'success');
    await window.loadAdminAiProviders();
  } catch (e) {
    moduleToast('AI Provider', e.message || 'Gagal mengubah prioritas provider', 'error');
  } finally {
    priorityMoving = false;
  }
};

window.toggleAiProviderActive = async function toggleAiProviderActive(id) {
  try {
    const res = await api(`/admin/ai-providers/${id}/toggle`, { method: 'PUT' });
    moduleToast('AI Provider', res.message || 'Status provider diperbarui', 'success');
    await window.loadAdminAiProviders();
  } catch (e) {
    moduleToast('AI Provider', e.message || 'Gagal mengubah status provider', 'error');
  }
};

// ============================================
// Delete Provider (requires confirmation modal)
// ============================================

window.deleteAiProvider = async function deleteAiProvider(id, name) {
  const resolvedName = name || currentProviders.find((p) => String(p.id) === String(id))?.name || ('Provider #' + id);
  const ok = await confirm(
    `Hapus AI provider "${resolvedName}" secara permanen?\n\nKonfigurasi endpoint dan pool API key terenkripsi milik provider ini akan dihapus dari sistem.`,
    'Hapus Provider AI'
  );
  if (!ok) return;

  showUndoActionBar(
    `Penghapusan provider "${resolvedName}" dijadwalkan (5 detik).`,
    async () => {
      try {
        await api(`/admin/ai-providers/${id}`, { method: 'DELETE' });
        moduleToast('AI Provider', `Provider "${resolvedName}" berhasil dihapus`, 'success');
        await window.loadAdminAiProviders();
      } catch (e) {
        moduleToast('AI Provider', e.message || 'Gagal menghapus provider', 'error');
      }
    },
    () => moduleToast('AI Provider', 'Penghapusan dibatalkan', 'info'),
    5000
  );
};

window.selectAiModelChip = function selectAiModelChip(el) {
  const modelVal = el?.dataset?.modelValue || '';
  if (!modelVal) return;
  const modelInput = document.getElementById('aip-model');
  const selectEl = document.getElementById('aip-model-select');
  if (modelInput) modelInput.value = modelVal;
  if (selectEl) selectEl.value = modelVal;
  if (typeof window.highlightModelChip === 'function') {
    window.highlightModelChip(modelVal);
  }
};

// ============================================
// Auto-Fetch Models from Provider Endpoint
// ============================================

window.onAiModelSelectChange = function onAiModelSelectChange(val) {
  const modelInput = document.getElementById('aip-model');
  if (modelInput && val) {
    modelInput.value = val;
    window.highlightModelChip(val);
  }
};

window.highlightModelChip = function highlightModelChip(activeModel) {
  const chips = document.querySelectorAll('.model-chip');
  chips.forEach(chip => {
    const val = chip.dataset.modelValue || chip.textContent.trim();
    if (val === activeModel) {
      chip.className = 'model-chip px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all border bg-indigo-600 text-white border-indigo-600 font-bold shadow-xs cursor-pointer';
    } else {
      chip.className = 'model-chip px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all border bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200 cursor-pointer';
    }
  });
};

window.fetchAiProviderModels = async function fetchAiProviderModels() {
  const btn = document.getElementById('btn-fetch-models');
  const baseUrlInput = document.getElementById('aip-base_url');
  const apiKeyInput = document.getElementById('aip-api_key');
  const apiTypeInput = document.getElementById('aip-api_type');
  const providerIdInput = document.getElementById('ai-provider-id');
  const modelInput = document.getElementById('aip-model');
  const feedback = document.getElementById('aip-models-feedback');
  const selectWrapper = document.getElementById('aip-model-select-wrapper');
  const selectEl = document.getElementById('aip-model-select');
  const chipsContainer = document.getElementById('aip-model-chips');

  const base_url = baseUrlInput ? baseUrlInput.value.trim() : '';
  const api_key = apiKeyInput ? apiKeyInput.value.trim() : '';
  const api_type = apiTypeInput ? apiTypeInput.value : 'openai_compat';
  const provider_id = providerIdInput && providerIdInput.value ? parseInt(providerIdInput.value, 10) : null;

  if (!base_url && api_type !== 'gemini_sdk') {
    moduleToast('AI Provider', 'Harap isi Base URL terlebih dahulu.', 'warning');
    if (baseUrlInput) baseUrlInput.focus();
    return;
  }

  const restoreBtn = setBusyButton(btn, true, 'Menarik...');
  if (feedback) {
    feedback.innerHTML = '<span class="text-indigo-600 font-medium"><i class="fas fa-spinner fa-spin mr-1"></i> Menghubungi server provider untuk mengambil daftar model...</span>';
  }

  try {
    const res = await api('/admin/ai-providers/fetch-models', {
      method: 'POST',
      body: { base_url, api_key, api_type, provider_id }
    });

    const data = res.data || {};
    const models = data.models || [];
    const count = data.count || models.length;

    if (models.length > 0) {
      if (selectWrapper && selectEl) {
        selectWrapper.classList.remove('hidden');
        selectEl.innerHTML = `<option value="">-- Pilih dari ${count} Model yang Tersedia --</option>` +
          models.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');

        if (modelInput && modelInput.value && models.includes(modelInput.value)) {
          selectEl.value = modelInput.value;
        }
      }

      if (chipsContainer) {
        chipsContainer.innerHTML = models.slice(0, 16).map(m => {
          const isCurrent = (modelInput && modelInput.value === m);
          return `<button type="button" data-model-value="${escapeHtml(m)}" onclick="selectAiModelChip(this)" class="model-chip px-2.5 py-1 rounded-lg text-[11px] font-mono transition-all border ${isCurrent ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-xs' : 'bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200'} cursor-pointer">${escapeHtml(m)}</button>`;
        }).join('');
      }

      moduleToast('AI Provider', `Berhasil menarik ${count} model aktif!`, 'success');
      if (feedback) {
        feedback.innerHTML = `<span class="text-emerald-600 font-semibold"><i class="fas fa-check-circle mr-1"></i> ${count} Model ditemukan! Klik nama model di bawah atau pilih dari menu dropdown.</span>`;
      }

      // If model input is empty, pre-select the first one
      if (modelInput && !modelInput.value) {
        modelInput.value = models[0];
        if (selectEl) selectEl.value = models[0];
        window.highlightModelChip(models[0]);
      } else if (modelInput && modelInput.value) {
        window.highlightModelChip(modelInput.value);
      }
    } else {
      moduleToast('AI Provider', 'Tidak ada model yang ditemukan dari server.', 'info');
      if (feedback) {
        feedback.innerHTML = '<span class="text-amber-600">Tidak ada model yang ditemukan. Anda bisa mengetik ID model secara manual.</span>';
      }
    }
  } catch (err) {
    const errMsg = err?.message || 'Gagal menarik daftar model.';
    moduleToast('AI Provider', errMsg, 'error');
    if (feedback) {
      feedback.innerHTML = `<span class="text-rose-500 font-medium"><i class="fas fa-exclamation-triangle mr-1"></i> ${escapeHtml(errMsg)}</span>`;
    }
  } finally {
    restoreBtn();
  }
};

// ============================================
// Modal: Add / Edit
// ============================================

window.showAddAiProviderModal = function showAddAiProviderModal(preset) {
  editingProviderId = null;
  document.getElementById('ai-provider-modal-title').textContent = 'Tambah Provider AI';
  document.getElementById('ai-provider-form').reset();
  document.getElementById('ai-provider-id').value = '';

  const selectWrapper = document.getElementById('aip-model-select-wrapper');
  if (selectWrapper) selectWrapper.classList.add('hidden');
  const chipsContainer = document.getElementById('aip-model-chips');
  if (chipsContainer) chipsContainer.innerHTML = '';
  const feedback = document.getElementById('aip-models-feedback');
  if (feedback) {
    feedback.innerHTML = '💡 Klik <strong>"Tarik Daftar Model"</strong> untuk memuat seluruh model aktif langsung dari server provider.';
  }

  // Ensure submit button is cleanly reset
  const submitBtn = document.getElementById('ai-provider-submit-btn');
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.innerHTML = '<i class="fas fa-save mr-1.5"></i> Simpan Provider';
    delete submitBtn.dataset.originalHtml;
    delete submitBtn.dataset.originalDisabled;
  }

  // Defaults
  document.getElementById('aip-priority').value = '100';
  document.getElementById('aip-max_tokens').value = '8192';
  document.getElementById('aip-temperature').value = '0.7';
  const reAdd = document.getElementById('aip-reasoning_effort');
  if (reAdd) reAdd.value = '';
  document.getElementById('aip-extra_headers').value = '{}';
  document.getElementById('aip-extra_body').value = '{}';
  document.getElementById('aip-api_type').value = 'openai_compat';
  const capSelect = document.getElementById('aip-capability');
  if (capSelect) capSelect.value = 'text';

  // Prevent accidental submit when typing in input and pressing Enter
  const form = document.getElementById('ai-provider-form');
  if (form && !form.dataset.enterBound) {
    form.dataset.enterBound = 'true';
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'submit') {
        e.preventDefault();
      }
    });

    const keyTextarea = document.getElementById('aip-api_key');
    if (keyTextarea) {
      keyTextarea.addEventListener('input', () => window.updateAiKeyCountPill());
    }
  }

  window.updateAiKeyCountPill();

  if (preset) {
    window.applyAiPreset(preset);
  }

  openAdminModal('ai-provider-modal', '#aip-name');
};

window.showEditAiProviderModal = function showEditAiProviderModal(id) {
  try {
    const p = currentProviders.find(item => item.id === id);
    if (!p) {
      moduleToast('AI Provider', 'Data provider tidak ditemukan', 'error');
      return;
    }

    editingProviderId = id;
    document.getElementById('ai-provider-modal-title').textContent = `Edit Provider: ${p.name}`;
    document.getElementById('ai-provider-id').value = p.id;

    // Ensure submit button is cleanly reset
    const submitBtn = document.getElementById('ai-provider-submit-btn');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fas fa-save mr-1.5"></i> Simpan Perubahan';
      delete submitBtn.dataset.originalHtml;
      delete submitBtn.dataset.originalDisabled;
    }

    document.getElementById('aip-name').value = p.name || '';
    document.getElementById('aip-slug').value = p.slug || '';
    document.getElementById('aip-api_type').value = p.api_type || 'openai_compat';
    document.getElementById('aip-base_url').value = p.base_url || '';
    document.getElementById('aip-model').value = p.model || '';
    document.getElementById('aip-api_key').value = p.api_key || '';
    document.getElementById('aip-priority').value = p.priority ?? 100;
    document.getElementById('aip-max_tokens').value = p.max_tokens || 8192;
    document.getElementById('aip-temperature').value = p.temperature ?? 0.7;

    const capSelect = document.getElementById('aip-capability');
    if (capSelect) capSelect.value = p.capability || 'text';

    // Unwrap any multi-level JSON stringification bugs
    const cleanHeaders = unwrapNestedJson(p.extra_headers);
    const cleanBody = unwrapNestedJson(p.extra_body);

    // Extract reasoning effort if present
    let reasoningEffort = '';
    if (cleanBody.reasoning_effort) {
      reasoningEffort = String(cleanBody.reasoning_effort).toLowerCase();
    } else if (cleanBody.thinking && cleanBody.thinking.budget_tokens) {
      const b = Number(cleanBody.thinking.budget_tokens);
      reasoningEffort = b <= 2048 ? 'low' : (b >= 8000 ? 'high' : 'medium');
    }

    const reSelect = document.getElementById('aip-reasoning_effort');
    if (reSelect) reSelect.value = reasoningEffort || '';

    document.getElementById('aip-extra_headers').value = Object.keys(cleanHeaders).length ? JSON.stringify(cleanHeaders, null, 2) : '{}';
    document.getElementById('aip-extra_body').value = Object.keys(cleanBody).length ? JSON.stringify(cleanBody, null, 2) : '{}';

    const form = document.getElementById('ai-provider-form');
    if (form && !form.dataset.enterBound) {
      form.dataset.enterBound = 'true';
      form.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'submit') {
          e.preventDefault();
        }
      });

      const keyTextarea = document.getElementById('aip-api_key');
      if (keyTextarea) {
        keyTextarea.addEventListener('input', () => window.updateAiKeyCountPill());
      }
    }

    window.updateAiKeyCountPill();

    const selectWrapper = document.getElementById('aip-model-select-wrapper');
    if (selectWrapper) selectWrapper.classList.add('hidden');
    const chipsContainer = document.getElementById('aip-model-chips');
    if (chipsContainer) chipsContainer.innerHTML = '';
    const feedback = document.getElementById('aip-models-feedback');
    if (feedback) {
      feedback.innerHTML = '💡 Klik <strong>"Tarik Daftar Model"</strong> untuk memuat seluruh model aktif langsung dari server provider.';
    }

    openAdminModal('ai-provider-modal', '#aip-name');
  } catch (err) {
    console.error('Failed to open edit AI provider modal:', err);
    moduleToast('AI Provider', `Gagal membuka form edit: ${err.message}`, 'error');
  }
};

window.closeAiProviderModal = function closeAiProviderModal() {
  closeAdminModal('ai-provider-modal');
  editingProviderId = null;
};

// ============================================
// Presets (Synced with GET /api/admin/ai-providers/presets)
// ============================================

window.applyAiPreset = function applyAiPreset(presetKey) {
  const preset = resolveAiPreset(presetKey);
  if (!preset) return;

  document.getElementById('aip-name').value = preset.name;
  document.getElementById('aip-slug').value = preset.slug;
  document.getElementById('aip-api_type').value = preset.api_type;
  document.getElementById('aip-base_url').value = preset.base_url;
  document.getElementById('aip-model').value = preset.model;
  document.getElementById('aip-max_tokens').value = preset.max_tokens;
  const capSel = document.getElementById('aip-capability');
  if (capSel) capSel.value = preset.capability || 'text';
  const prioEl = document.getElementById('aip-priority');
  if (prioEl && preset.priority !== undefined) prioEl.value = String(preset.priority);
  moduleToast('Preset', `Preset ${preset.name} diterapkan! Masukkan API Key Anda.`, 'info');
};

window.applyExtraHeaderTemplate = function applyExtraHeaderTemplate(templateKey) {
  const el = document.getElementById('aip-extra_headers');
  if (!el) return;
  if (templateKey === 'openrouter') {
    const organization = organizationIdentity(state.settings);
    el.value = JSON.stringify({
      ...(organization.website ? { 'HTTP-Referer': organization.website } : {}),
      'X-Title': organization.appName
    }, null, 2);
    moduleToast('Header', 'Template OpenRouter/xKiro diterapkan', 'info');
  } else if (templateKey === 'anthropic') {
    el.value = JSON.stringify({
      "anthropic-version": "2023-06-01"
    }, null, 2);
    moduleToast('Header', 'Template Anthropic diterapkan', 'info');
  } else {
    el.value = '{}';
    moduleToast('Header', 'Extra Headers direset ke {}', 'info');
  }
};

window.applyExtraBodyTemplate = function applyExtraBodyTemplate(templateKey) {
  const el = document.getElementById('aip-extra_body');
  if (!el) return;
  if (templateKey === 'thinking_claude') {
    el.value = JSON.stringify({
      "thinking": {
        "type": "enabled",
        "budget_tokens": 4096
      }
    }, null, 2);
    moduleToast('Body', 'Template Claude Extended Thinking diterapkan', 'info');
  } else if (templateKey === 'reasoning_effort') {
    el.value = JSON.stringify({
      "reasoning_effort": "high"
    }, null, 2);
    moduleToast('Body', 'Template Reasoning Effort diterapkan', 'info');
  } else {
    el.value = '{}';
    moduleToast('Body', 'Extra Body direset ke {}', 'info');
  }
};

// Auto slug generator from name
window.onAiProviderNameChange = function onAiProviderNameChange() {
  if (editingProviderId) return; // Don't auto-generate when editing
  const name = document.getElementById('aip-name').value;
  const slugInput = document.getElementById('aip-slug');
  if (name && (!slugInput.value || slugInput.dataset.touched !== 'true')) {
    slugInput.value = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
};

window.onAiProviderSlugTouch = function onAiProviderSlugTouch() {
  document.getElementById('aip-slug').dataset.touched = 'true';
};

// Auto-fill base URL default when API Type changes
window.onAiProviderTypeChange = function onAiProviderTypeChange() {
  const type = document.getElementById('aip-api_type').value;
  const urlInput = document.getElementById('aip-base_url');

  if (!urlInput.value || urlInput.value.includes('googleapis.com') || urlInput.value.includes('anthropic.com') || urlInput.value.includes('openai.com')) {
    if (type === 'openai_compat') urlInput.value = 'https://api.openai.com/v1';
    else if (type === 'anthropic') urlInput.value = 'https://api.anthropic.com';
    else if (type === 'gemini_sdk') urlInput.value = 'https://generativelanguage.googleapis.com';
    else if (type === 'bedrock') urlInput.value = 'https://bedrock-runtime.us-east-1.amazonaws.com';
  }
};

// ============================================
// Save Handler
// ============================================

window.saveAiProvider = async function saveAiProvider(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  const submitBtn = document.getElementById('ai-provider-submit-btn');
  const restoreBtn = setBusyButton(submitBtn, true, 'Menyimpan...');

  try {
    const id = document.getElementById('ai-provider-id').value;
    const name = document.getElementById('aip-name').value.trim();
    const slug = document.getElementById('aip-slug').value.trim();
    const api_type = document.getElementById('aip-api_type').value;
    const base_url = document.getElementById('aip-base_url').value.trim();
    const model = document.getElementById('aip-model').value.trim();
    const api_key = document.getElementById('aip-api_key').value.trim();
    const priority = parseInt(document.getElementById('aip-priority').value) || 100;
    let max_tokens = parseInt(document.getElementById('aip-max_tokens').value) || 8192;

    // Handle comma or dot for temperature (e.g. "0,7" -> 0.7)
    const rawTemp = String(document.getElementById('aip-temperature').value).trim().replace(',', '.');
    const parsedTemp = parseFloat(rawTemp);
    let temperature = isNaN(parsedTemp) ? 0.7 : Math.min(2, Math.max(0, parsedTemp));

    // Client-side quick validations
    if (!name) throw new Error('Nama Provider wajib diisi');
    if (!slug) throw new Error('Slug Identifier wajib diisi');
    if (!base_url) throw new Error('Base URL wajib diisi');
    if (!model) throw new Error('Model ID wajib diisi');

    let extra_headers = '{}';
    let extra_body = '{}';
    const h = (document.getElementById('aip-extra_headers')?.value || '').trim();
    if (h && h !== '{}') {
      const parsedH = unwrapNestedJson(h);
      if (Object.keys(parsedH).length === 0) {
        try {
          const test = JSON.parse(h);
          if (typeof test === 'object' && test !== null && !Array.isArray(test)) {
            extra_headers = JSON.stringify(test);
          } else {
            extra_headers = '{}';
          }
        } catch {
          throw new Error('Extra Headers bukan format JSON yang valid. Contoh: {"Authorization": "Bearer ..."}');
        }
      } else {
        extra_headers = JSON.stringify(parsedH);
      }
    }

    let bodyObj = {};
    const b = (document.getElementById('aip-extra_body')?.value || '').trim();
    if (b && b !== '{}') {
      const parsedB = unwrapNestedJson(b);
      if (Object.keys(parsedB).length === 0) {
        try {
          const test = JSON.parse(b);
          if (typeof test === 'object' && test !== null && !Array.isArray(test)) {
            bodyObj = test;
          } else {
            bodyObj = {};
          }
        } catch {
          throw new Error('Extra Body bukan format JSON yang valid. Contoh: {"temperature": 0.7}');
        }
      } else {
        bodyObj = parsedB;
      }
    }

    // Terapkan tingkat berpikir (Reasoning Effort / Extended Thinking) ke Extra Body
    const effort = (document.getElementById('aip-reasoning_effort')?.value || '').trim();
    if (effort) {
      if (api_type === 'anthropic' || api_type === 'bedrock' || model.toLowerCase().includes('claude')) {
        const budgetMap = { low: 2048, medium: 4096, high: 8192 };
        const budget = budgetMap[effort] || 4096;
        bodyObj.thinking = { type: 'enabled', budget_tokens: budget };
        delete bodyObj.reasoning_effort;
        // Aturan ketat Anthropic Claude: max_tokens WAJIB > thinking.budget_tokens dan temperature WAJIB 1.0
        if (max_tokens <= budget) {
          max_tokens = budget + 2048;
          const maxTokensInput = document.getElementById('aip-max_tokens');
          if (maxTokensInput) maxTokensInput.value = max_tokens;
        }
        temperature = 1.0;
        const tempInput = document.getElementById('aip-temperature');
        if (tempInput) tempInput.value = '1.0';
      } else {
        bodyObj.reasoning_effort = effort;
        delete bodyObj.thinking;
      }
    }
    extra_body = Object.keys(bodyObj).length ? JSON.stringify(bodyObj) : '{}';

    const capability = document.getElementById('aip-capability')?.value || 'text';

    const payload = {
      name, slug, api_type, base_url, model, api_key,
      priority, max_tokens, temperature, extra_headers, extra_body, capability
    };

    if (id) {
      // Update
      await api(`/admin/ai-providers/${id}`, { method: 'PUT', body: payload });
      moduleToast('AI Provider', 'Provider berhasil diperbarui', 'success');
    } else {
      // Create
      await api('/admin/ai-providers', { method: 'POST', body: payload });
      moduleToast('AI Provider', 'Provider berhasil ditambahkan', 'success');
    }

    closeAiProviderModal();
    await window.loadAdminAiProviders();
  } catch (err) {
    console.error('Save AI Provider error:', err);
    moduleToast('AI Provider', err.message || 'Gagal menyimpan provider', 'error');
  } finally {
    restoreBtn();
  }
};
