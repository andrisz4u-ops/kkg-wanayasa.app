/**
 * Ruang Pengawas & Supervisi — Executive Supervision & Certificate Sign-Off Workspace
 * Accessible strictly to Pengawas Pembina (role === 'pengawas').
 * Read-only monitoring for schools, KKG activities, and 6-module AI usage;
 * write actions strictly limited to PIN-verified Certificate Sign-Off / Revision
 * and Pengawas self-service Signature & PIN management.
 */

import { api, apiFetch } from '../api.js';
import { state } from '../state.js';
import {
  escapeHtml,
  showToast,
  formatDate,
  formatRelativeTime,
  confirm,
  promptDialog,
  sanitizeCsvCell,
} from '../utils.js';

const ALLOWED_ROLES = new Set(['pengawas']);

let activeTab = 'approvals'; // 'approvals' | 'ai' | 'schools' | 'signer'
let approvalFilter = 'pending'; // 'pending' | 'approved' | 'all'
let schoolSearchQuery = '';
let overviewData = null;
let aiData = null;
let signerProfileData = null;
let selectedAiMonth = '';
let signaturePreviewNonce = Date.now();
const pgwPadState = {
  drawing: false,
  hasInk: false,
  lastX: 0,
  lastY: 0,
  lastMidX: 0,
  lastMidY: 0,
};

function getEffectiveRole(user = state.user) {
  return String(user?.role_extended || user?.role_label || user?.role || '').trim().toLowerCase();
}

export function canAccessPengawasMode(user = state.user) {
  return Boolean(user && ALLOWED_ROLES.has(getEffectiveRole(user)));
}

function getRoleDisplay(roleKey) {
  const map = {
    pengawas: 'Pengawas Pembina SD',
  };
  return map[roleKey] || 'Pengawas Pembina';
}

function getSchoolStatusMeta(totalAll) {
  if (totalAll === 0) {
    return { text: 'Belum Aktif', dot: 'bg-rose-500', cls: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800' };
  }
  if (totalAll < 5) {
    return { text: 'Cukup Aktif', dot: 'bg-amber-500', cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800' };
  }
  if (totalAll < 15) {
    return { text: 'Aktif', dot: 'bg-sky-500', cls: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800' };
  }
  return { text: 'Sangat Aktif', dot: 'bg-emerald-500', cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' };
}

/**
 * Pure pixel processor: removes white/bright paper background from RGBA pixel data
 * and feathers stroke edges for clean transparent PNG signatures.
 */
export function removeWhiteBackgroundFromPixels(data) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a === 0) continue;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (lum >= 220 && sat <= 42) {
      data[i + 3] = 0;
    } else if (lum > 175 && sat <= 48) {
      const factor = (220 - lum) / (220 - 175);
      data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
      data[i] = Math.max(0, Math.round(r * 0.85));
      data[i + 1] = Math.max(0, Math.round(g * 0.85));
      data[i + 2] = Math.max(0, Math.round(b * 0.9));
    } else {
      data[i] = Math.max(0, Math.round(r * 0.82));
      data[i + 1] = Math.max(0, Math.round(g * 0.82));
      data[i + 2] = Math.max(0, Math.round(b * 0.88));
    }
  }
  return data;
}

function formatParticipation(s) {
  const active = Number(s?.active_teachers_count) || 0;
  const registered = Number(s?.registered_teachers_count) || 0;
  const pct = typeof s?.participation_pct === 'number' ? s.participation_pct : null;
  if (registered > 0 && pct !== null) {
    return `${active}/${Math.max(registered, active)} guru (${pct}%)`;
  }
  if (active > 0) return `${active} guru aktif`;
  return registered > 0 ? `0/${registered} guru (0%)` : 'Belum ada guru aktif';
}

function formatMonthLabel(monthCode) {
  if (!monthCode || monthCode === 'all') return 'Semua Periode (All-Time)';
  const [y, mo] = String(monthCode).split('-');
  const names = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return `${names[parseInt(mo, 10)] || mo} ${y}`;
}

export async function renderPengawas() {
  if (!canAccessPengawasMode()) {
    return `
      <div class="max-w-xl mx-auto my-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-8 text-center shadow-sm">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 flex items-center justify-center text-xl mb-4">
          <i class="fas fa-user-shield" aria-hidden="true"></i>
        </div>
        <h1 class="font-display text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">Akses Terbatas</h1>
        <p class="text-sm text-slate-600 dark:text-slate-300 mb-6">Halaman Ruang Pengawas khusus tersedia untuk akun Pengawas Pembina.</p>
        <button type="button" onclick="navigate('home')" class="px-5 py-2.5 rounded-xl text-white text-sm font-semibold cursor-pointer" style="background: var(--color-primary);">
          Kembali ke Beranda
        </button>
      </div>
    `;
  }

  const roleKey = getEffectiveRole();
  const orgName = state.settings?.nama_kkg || state.tenant?.nama || 'KKG Gugus';

  return `
    <div id="pengawas-workspace" class="max-w-7xl mx-auto space-y-6 pb-12">
      <!-- Executive Header -->
      <section class="rounded-3xl border border-slate-200/80 dark:border-slate-700 p-6 sm:p-7 shadow-xs bg-gradient-to-br from-[var(--color-primary-light)] via-white to-white dark:from-slate-800 dark:via-slate-900 dark:to-slate-900">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700" style="color: var(--color-primary);">
                <i class="fas fa-user-shield" aria-hidden="true"></i>
                <span>${escapeHtml(getRoleDisplay(roleKey))}</span>
              </span>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                <i class="fas fa-eye text-[10px]" aria-hidden="true"></i>
                <span>Monitoring Read-Only + Otoritas Pengesahan</span>
              </span>
            </div>
            <h1 class="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Ruang Pengawas &amp; Supervisi</h1>
            <p class="text-sm text-slate-600 dark:text-slate-300 mt-1">${escapeHtml(orgName)} · Pantau pengesahan sertifikat, pemanfaatan AI 6 modul, dan perkembangan sekolah binaan dalam satu ruang.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" onclick="window.refreshPengawasWorkspace()" class="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 text-xs font-semibold flex items-center gap-2 shadow-2xs cursor-pointer transition-colors">
              <i class="fas fa-sync-alt" aria-hidden="true"></i>
              <span>Segarkan</span>
            </button>
            <button type="button" onclick="navigate('sertifikat')" class="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 text-xs font-semibold flex items-center gap-2 shadow-2xs cursor-pointer transition-colors">
              <i class="fas fa-award" style="color: var(--color-primary);" aria-hidden="true"></i>
              <span>Arsip Sertifikat</span>
            </button>
          </div>
        </div>
      </section>

      <!-- 4 Executive KPI Cards -->
      <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Ringkasan supervisi gugus">
        <button type="button" onclick="window.switchPengawasTab('approvals')" class="text-left bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700 shadow-xs hover:shadow-md dark:hover:border-slate-600 transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Menunggu Pengesahan</span>
            <span class="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center text-sm"><i class="fas fa-stamp" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900 dark:text-slate-100" id="pgw-kpi-pending">...</div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1" id="pgw-kpi-pending-sub">Kegiatan siap disahkan Pengawas</p>
        </button>

        <button type="button" onclick="window.switchPengawasTab('ai')" class="text-left bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700 shadow-xs hover:shadow-md dark:hover:border-slate-600 transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Adopsi AI Gugus</span>
            <span class="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-[var(--color-primary-light)] dark:bg-slate-800 flex items-center justify-center text-sm" style="color: var(--color-primary);"><i class="fas fa-chart-line" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900 dark:text-slate-100" id="pgw-kpi-ai">...</div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1" id="pgw-kpi-ai-sub">Sekolah aktif pada periode berjalan</p>
        </button>

        <button type="button" onclick="window.switchPengawasTab('schools')" class="text-left bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700 shadow-xs hover:shadow-md dark:hover:border-slate-600 transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sertifikat &amp; JP Terbit</span>
            <span class="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-sm"><i class="fas fa-certificate" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900 dark:text-slate-100" id="pgw-kpi-certs">...</div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1" id="pgw-kpi-certs-sub">Akumulasi JP terverifikasi</p>
        </button>

        <button type="button" onclick="window.switchPengawasTab('schools')" class="text-left bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700 shadow-xs hover:shadow-md dark:hover:border-slate-600 transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Sekolah &amp; Guru Binaan</span>
            <span class="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 flex items-center justify-center text-sm"><i class="fas fa-school" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900 dark:text-slate-100" id="pgw-kpi-schools">...</div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1" id="pgw-kpi-schools-sub">Pendidik terdaftar di gugus</p>
        </button>
      </section>

      <!-- Tab Navigation -->
      <nav class="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-3" role="tablist" aria-label="Menu Ruang Pengawas">
        <button type="button" role="tab" data-pgw-tab="approvals" onclick="window.switchPengawasTab('approvals')" class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer">
          <i class="fas fa-stamp" aria-hidden="true"></i>
          <span>Antrean Pengesahan</span>
          <span id="pgw-tab-pending-badge" class="hidden px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200">0</span>
        </button>
        <button type="button" role="tab" data-pgw-tab="ai" onclick="window.switchPengawasTab('ai')" class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer">
          <i class="fas fa-trophy" aria-hidden="true"></i>
          <span>Monitoring AI Sekolah</span>
        </button>
        <button type="button" role="tab" data-pgw-tab="schools" onclick="window.switchPengawasTab('schools')" class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer">
          <i class="fas fa-school" aria-hidden="true"></i>
          <span>Sekolah Binaan &amp; Kegiatan</span>
        </button>
        <button type="button" role="tab" data-pgw-tab="signer" onclick="window.switchPengawasTab('signer')" class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer">
          <i class="fas fa-signature" aria-hidden="true"></i>
          <span>Profil TTD &amp; PIN Saya</span>
        </button>
      </nav>

      <!-- Dynamic Tab Body -->
      <div id="pengawas-tab-content" class="min-h-[320px]">
        <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-10 text-center text-slate-500 dark:text-slate-300 text-sm">
          <i class="fas fa-spinner fa-spin mr-2" aria-hidden="true"></i>Memuat data supervisi gugus...
        </div>
      </div>
    </div>
  `;
}

export async function initPengawas() {
  if (!canAccessPengawasMode()) return;
  syncTabButtons();
  await loadPengawasAllData();
}

async function loadPengawasAllData() {
  try {
    const aiQuery = selectedAiMonth ? `?month=${encodeURIComponent(selectedAiMonth)}` : '';
    const [ovRes, aiRes, signerRes] = await Promise.all([
      api('/pengawas/overview'),
      api(`/pengawas/analytics/schools${aiQuery}`),
      api('/sertifikat/signers').catch(() => ({ data: null })),
    ]);

    overviewData = ovRes?.data || null;
    aiData = aiRes?.data || null;
    signerProfileData = signerRes?.data?.pengawas || null;
    signaturePreviewNonce = Date.now();
    if (!selectedAiMonth && aiData?.selected_month) {
      selectedAiMonth = aiData.selected_month;
    }

    updateExecutiveKpis();
    renderActivePengawasTab();
  } catch (e) {
    console.error('Failed to load Pengawas workspace:', e);
    const box = document.getElementById('pengawas-tab-content');
    if (box) {
      box.innerHTML = `
        <div class="bg-white dark:bg-slate-900 rounded-3xl border border-rose-200 dark:border-rose-800 p-8 text-center">
          <i class="fas fa-circle-exclamation text-2xl text-rose-500 dark:text-rose-400 mb-2" aria-hidden="true"></i>
          <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">Gagal memuat data Ruang Pengawas</p>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">${escapeHtml(e?.message || 'Terjadi kesalahan jaringan.')}</p>
          <button type="button" onclick="window.refreshPengawasWorkspace()" class="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer" style="background: var(--color-primary);">Coba Lagi</button>
        </div>
      `;
    }
  }
}

function updateExecutiveKpis() {
  const s = overviewData?.summary || {};
  const aiSum = aiData?.summary || {};

  const setTxt = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(text);
  };

  const pendingCount = Number(s.menunggu_ttd_pengawas) || 0;
  setTxt('pgw-kpi-pending', pendingCount);
  setTxt('pgw-kpi-pending-sub', pendingCount > 0
    ? `${pendingCount} kegiatan menunggu TTD Pengawas`
    : `${s.disetujui_count || 0} kegiatan sudah disahkan`);

  const badge = document.getElementById('pgw-tab-pending-badge');
  if (badge) {
    badge.textContent = String(pendingCount);
    badge.classList.toggle('hidden', pendingCount <= 0);
  }

  setTxt('pgw-kpi-ai', `${aiSum.total_generations || 0} proses`);
  setTxt('pgw-kpi-ai-sub', `${aiSum.active_schools_count || 0}/${aiSum.total_schools_count || 0} sekolah · ${aiSum.active_teachers_count || 0} guru aktif`);

  setTxt('pgw-kpi-certs', s.total_sertifikat_terbit || 0);
  setTxt('pgw-kpi-certs-sub', `Total ${s.total_jp_terbit || 0} JP terverifikasi`);

  setTxt('pgw-kpi-schools', `${s.total_sekolah || 0} sekolah`);
  setTxt('pgw-kpi-schools-sub', `${s.total_guru || 0} guru terdaftar di gugus`);
}

function syncTabButtons() {
  document.querySelectorAll('[data-pgw-tab]').forEach((btn) => {
    const isActive = btn.dataset.pgwTab === activeTab;
    btn.setAttribute('aria-selected', String(isActive));
    if (isActive) {
      btn.style.background = 'var(--color-primary)';
      btn.style.color = '#ffffff';
      btn.className = 'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 shadow-xs cursor-pointer';
    } else {
      btn.style.background = '';
      btn.style.color = '';
      btn.className = 'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 cursor-pointer';
    }
  });
}

function renderActivePengawasTab() {
  syncTabButtons();
  const container = document.getElementById('pengawas-tab-content');
  if (!container) return;

  if (activeTab === 'ai') {
    container.innerHTML = renderAiMonitoringTab();
  } else if (activeTab === 'schools') {
    container.innerHTML = renderSchoolsAndActivitiesTab();
  } else if (activeTab === 'signer') {
    container.innerHTML = renderSignerSelfServiceTab();
    initPengawasSignaturePad();
  } else {
    container.innerHTML = renderApprovalsTab();
  }
}

// ============================================
// TAB 1: ANTREAN PENGESAHAN SERTIFIKAT
// ============================================

function renderApprovalsTab() {
  const activities = overviewData?.activities || [];
  const canSign = Boolean(overviewData?.can_sign_pengawas);
  const signerReady = overviewData?.pengawas_signer_ready || {};

  const filtered = activities.filter((a) => {
    if (approvalFilter === 'pending') return a.needs_pengawas_sign;
    if (approvalFilter === 'approved') return Boolean(a.ttd_ketua_at && a.ttd_pengawas_at);
    return true;
  });

  const pendingTotal = activities.filter((a) => a.needs_pengawas_sign).length;
  const approvedTotal = activities.filter((a) => Boolean(a.ttd_ketua_at && a.ttd_pengawas_at)).length;

  return `
    <div class="space-y-4">
      ${canSign && (!signerReady.has_signature || !signerReady.has_pin) ? `
        <div class="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-start gap-3">
            <i class="fas fa-circle-info text-amber-700 dark:text-amber-400 mt-0.5" aria-hidden="true"></i>
            <div class="text-xs text-amber-900 dark:text-amber-200">
              <strong class="block text-sm mb-0.5">Lengkapi Profil Tanda Tangan &amp; PIN Pengawas</strong>
              <span>${!signerReady.has_signature ? 'Spesimen TTD PNG transparan belum diunggah. ' : ''}${!signerReady.has_pin ? 'PIN pengesahan 6 digit belum diatur (disarankan untuk keamanan pengesahan).' : ''}</span>
            </div>
          </div>
          <button type="button" onclick="window.switchPengawasTab('signer')" class="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0 cursor-pointer">
            Atur TTD &amp; PIN
          </button>
        </div>
      ` : ''}

      <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-700 p-5 sm:p-6 shadow-xs">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 class="font-display text-lg font-bold text-slate-900 dark:text-slate-100">Pengesahan Sertifikat Kegiatan KKG</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Tinjau kehadiran, kelengkapan refleksi peserta, dan sahkan langsung tanpa menunggu tautan WhatsApp.</p>
          </div>
          <div class="flex flex-wrap gap-1.5 text-xs">
            <button type="button" onclick="window.setPengawasApprovalFilter('pending')" class="px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${approvalFilter === 'pending' ? 'text-white border-transparent' : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'}" ${approvalFilter === 'pending' ? 'style="background: var(--color-primary);"' : ''}>
              Menunggu Saya (${pendingTotal})
            </button>
            <button type="button" onclick="window.setPengawasApprovalFilter('approved')" class="px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${approvalFilter === 'approved' ? 'text-white border-transparent' : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'}" ${approvalFilter === 'approved' ? 'style="background: var(--color-primary);"' : ''}>
              Sudah Disahkan (${approvedTotal})
            </button>
            <button type="button" onclick="window.setPengawasApprovalFilter('all')" class="px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${approvalFilter === 'all' ? 'text-white border-transparent' : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'}" ${approvalFilter === 'all' ? 'style="background: var(--color-primary);"' : ''}>
              Semua (${activities.length})
            </button>
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="py-12 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-dashed border-slate-200 dark:border-slate-700">
            <div class="w-12 h-12 mx-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-400 flex items-center justify-center text-lg mb-3">
              <i class="fas ${approvalFilter === 'pending' ? 'fa-circle-check text-emerald-500' : 'fa-calendar-xmark'}" aria-hidden="true"></i>
            </div>
            <p class="text-sm font-semibold text-slate-800 dark:text-slate-100">${approvalFilter === 'pending' ? 'Tidak ada antrean pengesahan saat ini' : 'Belum ada data kegiatan pada filter ini'}</p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${approvalFilter === 'pending' ? 'Seluruh kegiatan yang telah ditandatangani Ketua KKG sudah selesai ditindaklanjuti.' : 'Ubah filter untuk melihat kegiatan lainnya.'}</p>
          </div>
        ` : `
          <div class="space-y-3">
            ${filtered.map((k) => {
              const hasKetua = Boolean(k.ttd_ketua_at);
              const hasPengawas = Boolean(k.ttd_pengawas_at);
              let statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600">Menunggu TTD Ketua KKG</span>';
              if (hasKetua && hasPengawas) {
                statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"><i class="fas fa-check-double mr-1" aria-hidden="true"></i>Sah &amp; Terbit</span>';
              } else if (k.approval_status === 'ditolak') {
                statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"><i class="fas fa-rotate-left mr-1" aria-hidden="true"></i>Dikembalikan (Revisi)</span>';
              } else if (k.needs_pengawas_sign) {
                statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"><i class="fas fa-hourglass-half mr-1" aria-hidden="true"></i>Menunggu TTD Pengawas</span>';
              }

              return `
                <article class="rounded-2xl border p-4 sm:p-5 transition-colors ${k.needs_pengawas_sign ? 'border-amber-200 dark:border-amber-700/70 bg-amber-50/25 dark:bg-amber-950/25' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70'}">
                  <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2 mb-1.5">
                        ${statusBadge}
                        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-transparent dark:border-slate-700">${k.alokasi_jp} JP</span>
                        <span class="text-xs text-slate-500 dark:text-slate-400"><i class="fas fa-calendar-alt mr-1" aria-hidden="true"></i>${escapeHtml(formatDate(k.tanggal) || k.tanggal)}</span>
                        ${k.tempat ? `<span class="text-xs text-slate-500 dark:text-slate-400"><i class="fas fa-location-dot mr-1" aria-hidden="true"></i>${escapeHtml(k.tempat)}</span>` : ''}
                      </div>
                      <h3 class="font-display font-bold text-base text-slate-900 dark:text-slate-100">${escapeHtml(k.nama_kegiatan)}</h3>
                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 mt-2">
                        <span><i class="fas fa-users mr-1 text-slate-400" aria-hidden="true"></i>Hadir: <strong class="text-slate-900 dark:text-slate-100">${k.hadir_count}</strong> guru</span>
                        <span><i class="fas fa-pen-to-square mr-1 text-slate-400" aria-hidden="true"></i>Refleksi lengkap: <strong class="text-slate-900 dark:text-slate-100">${k.ready_reflection_count}</strong></span>
                        <span><i class="fas fa-certificate mr-1 text-slate-400" aria-hidden="true"></i>Sertifikat terbit: <strong class="text-slate-900 dark:text-slate-100">${k.issued_count}</strong></span>
                      </div>
                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                        <span>Ketua KKG: ${hasKetua ? `<strong class="text-emerald-700 dark:text-emerald-400">${escapeHtml(k.ttd_ketua_nama || 'Sudah TTD')}</strong> (${escapeHtml(formatRelativeTime(k.ttd_ketua_at))})` : '<span class="italic">Belum TTD</span>'}</span>
                        <span>Pengawas: ${hasPengawas ? `<strong class="text-emerald-700 dark:text-emerald-400">${escapeHtml(k.ttd_pengawas_nama || 'Sudah TTD')}</strong> (${escapeHtml(formatRelativeTime(k.ttd_pengawas_at))})` : '<span class="italic">Belum TTD</span>'}</span>
                      </div>
                      ${k.rejection_note ? `
                        <div class="mt-2.5 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
                          <strong>Catatan Revisi:</strong> ${escapeHtml(k.rejection_note)}
                        </div>
                      ` : ''}
                    </div>

                    <div class="flex flex-wrap items-center gap-2 shrink-0">
                      ${k.needs_pengawas_sign && canSign ? `
                        <button type="button" onclick="window.openPengawasSignModal(${k.id})" class="px-4 py-2.5 rounded-xl text-white text-xs font-bold shadow-xs hover:opacity-90 flex items-center gap-2 cursor-pointer" style="background: var(--color-primary);">
                          <i class="fas fa-stamp" aria-hidden="true"></i>
                          <span>Sahkan &amp; Terbitkan</span>
                        </button>
                        <button type="button" onclick="window.rejectKegiatanFromPengawas(${k.id})" class="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                          <i class="fas fa-rotate-left" aria-hidden="true"></i>
                          <span>Minta Revisi</span>
                        </button>
                      ` : hasPengawas ? `
                        <button type="button" onclick="navigate('sertifikat')" class="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 text-xs font-semibold cursor-pointer">
                          Lihat Rekap Sertifikat
                        </button>
                      ` : !hasKetua ? `
                        <span class="text-xs text-slate-400 dark:text-slate-500 italic">Menunggu TTD Ketua KKG dahulu</span>
                      ` : ''}
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

// ============================================
// TAB 2: MONITORING AI SEKOLAH (READ-ONLY 6 MODUL)
// ============================================

function renderAiMonitoringTab() {
  const summary = aiData?.summary || {};
  const list = aiData?.leaderboard || [];
  const months = aiData?.available_months || [];
  const currentMonth = selectedAiMonth || aiData?.selected_month || 'all';
  const inactiveSchools = list.filter((s) => (s.total_all || 0) === 0);
  const maxTotal = Math.max(1, ...list.map((s) => s.total_all || 0));

  const numCell = (val, activeCls) => {
    const n = Number(val) || 0;
    return `<td class="px-2.5 py-3 text-center font-semibold ${n > 0 ? activeCls : 'text-slate-300 dark:text-slate-600 font-normal'}">${n}</td>`;
  };

  return `
    <div class="space-y-4">
      ${inactiveSchools.length > 0 ? `
        <div class="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/75 dark:bg-amber-950/40 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-start gap-3">
            <i class="fas fa-compass text-amber-700 dark:text-amber-400 mt-0.5" aria-hidden="true"></i>
            <div class="text-xs text-amber-950 dark:text-amber-200">
              <strong class="block text-sm mb-0.5">Fokus Pembinaan (${inactiveSchools.length} sekolah belum aktif AI pada ${escapeHtml(formatMonthLabel(currentMonth))})</strong>
              <span>${inactiveSchools.slice(0, 5).map((s) => escapeHtml(s.nama)).join(', ')}${inactiveSchools.length > 5 ? ` dan ${inactiveSchools.length - 5} sekolah lainnya` : ''}.</span>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-700 p-5 sm:p-6 shadow-xs">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">Peringkat Pemanfaatan AI Sekolah Binaan</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Rincian 6 modul kurikulum &amp; partisipasi guru. Klik nama sekolah untuk melihat daftar guru aktif.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <label for="pgw-ai-month" class="font-semibold text-slate-500 dark:text-slate-400">Periode</label>
            <select id="pgw-ai-month" onchange="window.changePengawasAiMonth(this.value)" class="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold cursor-pointer">
              ${months.map((m) => `<option value="${escapeHtml(m)}" ${m === currentMonth ? 'selected' : ''}>${escapeHtml(formatMonthLabel(m))}</option>`).join('')}
              <option value="all" ${currentMonth === 'all' ? 'selected' : ''}>Semua Periode (All-Time)</option>
            </select>
            <button type="button" onclick="window.exportPengawasAiCsv()" class="px-3.5 py-2 rounded-xl border border-emerald-500/30 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 font-semibold flex items-center gap-1.5 cursor-pointer">
              <i class="fas fa-file-excel" aria-hidden="true"></i>
              <span>Ekspor Excel</span>
            </button>
            <button type="button" onclick="window.printPengawasAiReport()" class="px-3.5 py-2 rounded-xl text-white font-semibold hover:opacity-90 flex items-center gap-1.5 cursor-pointer" style="background: var(--color-primary);">
              <i class="fas fa-print" aria-hidden="true"></i>
              <span>Cetak Laporan</span>
            </button>
          </div>
        </div>

        <!-- 6-Module Chips -->
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-6">
          <div class="p-3.5 rounded-2xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/70">
            <span class="text-[10px] font-bold uppercase text-teal-800 dark:text-teal-300 block">Analisis CP</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900 dark:text-slate-100">${summary.total_cp || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/70">
            <span class="text-[10px] font-bold uppercase text-emerald-800 dark:text-emerald-300 block">RPP / Modul</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900 dark:text-slate-100">${summary.total_rpp || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/70">
            <span class="text-[10px] font-bold uppercase text-sky-800 dark:text-sky-300 block">Asesmen</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900 dark:text-slate-100">${summary.total_asesmen || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200/70 dark:border-purple-800/70">
            <span class="text-[10px] font-bold uppercase text-purple-800 dark:text-purple-300 block">Program</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900 dark:text-slate-100">${summary.total_program || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/70">
            <span class="text-[10px] font-bold uppercase text-amber-800 dark:text-amber-300 block">Slide</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900 dark:text-slate-100">${summary.total_slide || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/70">
            <span class="text-[10px] font-bold uppercase text-rose-800 dark:text-rose-300 block">TTS / Game</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900 dark:text-slate-100">${summary.total_tts || 0}</strong>
          </div>
        </div>

        <div class="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px]">
              <tr>
                <th class="px-3 py-3 text-center w-12">Rank</th>
                <th class="px-4 py-3 min-w-[200px]">Nama Sekolah</th>
                <th class="px-2.5 py-3 text-center">CP</th>
                <th class="px-2.5 py-3 text-center">RPP</th>
                <th class="px-2.5 py-3 text-center">Asesmen</th>
                <th class="px-2.5 py-3 text-center">Program</th>
                <th class="px-2.5 py-3 text-center">Slide</th>
                <th class="px-2.5 py-3 text-center">TTS</th>
                <th class="px-3 py-3 text-center">Total AI</th>
                <th class="px-4 py-3 min-w-[150px]">Guru Teraktif</th>
                <th class="px-3 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
              ${list.length === 0 ? `
                <tr><td colspan="11" class="text-center py-8 text-slate-400 dark:text-slate-500">Belum ada sekolah terdaftar.</td></tr>
              ` : list.map((s, idx) => {
                const pct = Math.round(((s.total_all || 0) / maxTotal) * 100);
                const st = getSchoolStatusMeta(s.total_all || 0);
                return `
                  <tr class="odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900 dark:even:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors">
                    <td class="px-3 py-3 text-center font-bold text-slate-600 dark:text-slate-300">${idx + 1}</td>
                    <td class="px-4 py-3">
                      <button type="button" onclick="window.openPengawasSchoolDetailModal(${idx})" class="text-left group cursor-pointer focus:outline-none">
                        <div class="font-semibold text-slate-900 dark:text-slate-100 group-hover:underline">${escapeHtml(s.nama)}</div>
                        <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">NPSN: ${escapeHtml(s.npsn || '-')} · ${escapeHtml(formatParticipation(s))}</div>
                      </button>
                    </td>
                    ${numCell(s.total_cp, 'text-teal-700 dark:text-teal-400')}
                    ${numCell(s.total_rpp, 'text-emerald-700 dark:text-emerald-400')}
                    ${numCell(s.total_asesmen, 'text-sky-700 dark:text-sky-400')}
                    ${numCell(s.total_program, 'text-purple-700 dark:text-purple-400')}
                    ${numCell(s.total_slide, 'text-amber-700 dark:text-amber-400')}
                    ${numCell(s.total_tts, 'text-rose-700 dark:text-rose-400')}
                    <td class="px-3 py-3 text-center">
                      <div class="font-bold text-slate-900 dark:text-slate-100 text-sm">${s.total_all || 0}</div>
                      <div class="w-16 mx-auto bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mt-1 overflow-hidden">
                        <div class="h-1.5 rounded-full" style="width: ${pct}%; background: var(--color-primary);"></div>
                      </div>
                    </td>
                    <td class="px-4 py-3">
                      ${s.top_teacher?.nama ? `<div class="font-medium text-slate-800 dark:text-slate-200">${escapeHtml(s.top_teacher.nama)}</div><div class="text-[10px] text-slate-500 dark:text-slate-400">${s.top_teacher.count} proses</div>` : '<span class="text-slate-400 dark:text-slate-500 italic">-</span>'}
                    </td>
                    <td class="px-3 py-3 text-center whitespace-nowrap">
                      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${st.cls}">
                        <span class="w-1.5 h-1.5 rounded-full ${st.dot}"></span>${st.text}
                      </span>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// ============================================
// TAB 3: SEKOLAH BINAAN & KEGIATAN KKG (READ-ONLY)
// ============================================

function renderSchoolsAndActivitiesTab() {
  const schools = overviewData?.schools_summary || [];
  const q = schoolSearchQuery.trim().toLowerCase();
  const filteredSchools = q
    ? schools.filter((s) => `${s.nama} ${s.npsn} ${s.kepala_sekolah}`.toLowerCase().includes(q))
    : schools;

  return `
    <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-700 p-5 sm:p-6 shadow-xs space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 class="font-display text-lg font-bold text-slate-900 dark:text-slate-100">Direktori Sekolah Binaan (Read-Only)</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Rekap guru terdaftar, partisipasi kehadiran KKG, dan sertifikat resmi terbit per satuan pendidikan.</p>
        </div>
        <div class="relative w-full sm:w-64">
          <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" aria-hidden="true"></i>
          <input type="text" id="pgw-school-search" value="${escapeHtml(schoolSearchQuery)}" oninput="window.filterPengawasSchools(this.value)" placeholder="Cari nama sekolah / NPSN..." class="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-800">
        </div>
      </div>

      <div class="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px]">
            <tr>
              <th class="px-3 py-3 text-center w-12">No</th>
              <th class="px-4 py-3">Nama Satuan Pendidikan</th>
              <th class="px-3 py-3">NPSN</th>
              <th class="px-4 py-3">Kepala Sekolah</th>
              <th class="px-3 py-3 text-center">Guru Terdaftar</th>
              <th class="px-3 py-3 text-center">Total Hadir KKG</th>
              <th class="px-3 py-3 text-center">Sertifikat Terbit</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
            ${filteredSchools.length === 0 ? `
              <tr><td colspan="7" class="text-center py-8 text-slate-400 dark:text-slate-500">Tidak ada sekolah yang cocok dengan pencarian.</td></tr>
            ` : filteredSchools.map((s, idx) => `
              <tr class="odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900 dark:even:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors">
                <td class="px-3 py-3 text-center text-slate-500 dark:text-slate-400 font-semibold">${idx + 1}</td>
                <td class="px-4 py-3">
                  <div class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(s.nama)}</div>
                  <div class="flex flex-wrap gap-1.5 mt-0.5">
                    ${s.is_sekretariat ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">Sekretariat KKG</span>' : ''}
                    ${s.is_sekolah_penggerak ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--color-primary-light)] dark:bg-slate-800 border border-transparent dark:border-slate-700" style="color: var(--color-primary);">Sekolah Penggerak</span>' : ''}
                  </div>
                </td>
                <td class="px-3 py-3 font-mono text-slate-600 dark:text-slate-300">${escapeHtml(s.npsn || '-')}</td>
                <td class="px-4 py-3 text-slate-700 dark:text-slate-300">${escapeHtml(s.kepala_sekolah || '-')}</td>
                <td class="px-3 py-3 text-center font-bold text-slate-900 dark:text-slate-100">${s.guru_terdaftar || 0}</td>
                <td class="px-3 py-3 text-center font-semibold text-sky-700 dark:text-sky-400">${s.hadir_total || 0}</td>
                <td class="px-3 py-3 text-center font-semibold text-emerald-700 dark:text-emerald-400">${s.sertifikat_total || 0}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ============================================
// TAB 4: PROFIL TTD & PIN PENGAWAS (SELF-SERVICE)
// ============================================

function renderSignerSelfServiceTab() {
  const canSign = Boolean(overviewData?.can_sign_pengawas);
  const p = signerProfileData || overviewData?.pengawas_signer_ready || {};
  const org = overviewData?.organisasi || {};
  const hasSig = Boolean(p.has_signature);
  const hasPin = Boolean(p.has_pin);
  const previewBase = p.signature_preview_url || overviewData?.pengawas_signer_ready?.signature_preview_url || '/api/sertifikat/signers/pengawas/preview/signature';
  const previewSrc = `${previewBase}?t=${signaturePreviewNonce}`;

  if (!canSign) {
    return `
      <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-8 text-center">
        <i class="fas fa-lock text-2xl text-slate-400 mb-2" aria-hidden="true"></i>
        <p class="text-sm font-semibold text-slate-800 dark:text-slate-100">Pengaturan TTD &amp; PIN Pengawas bersifat pribadi</p>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Hanya akun Pengawas Pembina yang dapat mengubah spesimen TTD dan PIN pengesahan Pengawas.</p>
      </div>
    `;
  }

  return `
    <div class="grid lg:grid-cols-2 gap-6">
      <!-- Identitas & PIN -->
      <form onsubmit="window.savePengawasSignerProfile(event)" class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-700 p-6 shadow-xs space-y-4">
        <div class="pb-3 border-b border-slate-100 dark:border-slate-800">
          <h2 class="font-display text-lg font-bold text-slate-900 dark:text-slate-100">Identitas Penandatangan &amp; PIN Pengesahan</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Digunakan otomatis pada setiap sertifikat digital yang disahkan Pengawas Pembina.</p>
        </div>

        <div>
          <label for="pgw-signer-nama" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Nama Lengkap &amp; Gelar *</label>
          <input type="text" id="pgw-signer-nama" required value="${escapeHtml(p.nama_gelar || org.pengawas_nama || '')}" placeholder="Contoh: Drs. H. Ahmad, M.Pd." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800">
        </div>
        <div>
          <label for="pgw-signer-nip" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">NIP</label>
          <input type="text" id="pgw-signer-nip" value="${escapeHtml(p.nip || org.pengawas_nip || '')}" placeholder="19700101 199501 1 001" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 font-mono">
        </div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label for="pgw-signer-jabatan" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Jabatan</label>
            <input type="text" id="pgw-signer-jabatan" value="${escapeHtml(p.jabatan || 'Pengawas Pembina SD')}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800">
          </div>
          <div>
            <label for="pgw-signer-instansi" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Instansi</label>
            <input type="text" id="pgw-signer-instansi" value="${escapeHtml(p.instansi || org.pengawas_instansi || 'Pengawas Pembina SD')}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800">
          </div>
        </div>

        <div class="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label for="pgw-signer-pin" class="block text-xs font-bold text-slate-700 dark:text-slate-200">PIN Pengesahan 6 Digit (Opsional / Ubah PIN)</label>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${hasPin ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'}">
              ${hasPin ? 'PIN 6-Digit Aktif' : 'PIN Belum Diatur'}
            </span>
          </div>
          <input type="password" inputmode="numeric" maxlength="6" pattern="\\d{6}" id="pgw-signer-pin" placeholder="${hasPin ? 'Kosongkan jika tidak ingin mengubah PIN' : 'Masukkan 6 digit angka (contoh: 123456)'}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 font-mono tracking-widest">
          <p class="text-[11px] text-slate-500 dark:text-slate-400">PIN ini diminta saat Anda mengesahkan sertifikat, baik dari Ruang Pengawas maupun dari tautan WhatsApp.</p>
          ${hasPin ? `
            <div class="flex items-center justify-between rounded-xl border border-rose-200/80 dark:border-rose-800/80 bg-rose-50/50 dark:bg-rose-950/30 px-3.5 py-2.5">
              <span class="text-[11px] text-rose-800 dark:text-rose-200">Ingin menonaktifkan atau mereset PIN pengesahan?</span>
              <button type="button" id="pgw-btn-clear-pin" onclick="window.clearPengawasSignerPin()" class="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-700 text-xs font-semibold shrink-0 cursor-pointer transition-colors">
                <i class="fas fa-key mr-1" aria-hidden="true"></i>Reset / Hapus PIN
              </button>
            </div>
          ` : ''}
        </div>

        <button type="submit" id="pgw-save-signer-btn" class="w-full py-2.5 rounded-xl text-white text-sm font-bold hover:opacity-90 cursor-pointer shadow-xs" style="background: var(--color-primary);">
          <i class="fas fa-save mr-1.5" aria-hidden="true"></i>Simpan Profil &amp; PIN Pengawas
        </button>
      </form>

      <!-- Self-Service Spesimen TTD PNG (Preview, Hapus, Kanvas Interaktif & Upload Auto-Remove BG) -->
      <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-700 p-6 shadow-xs space-y-5">
        <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 class="font-display text-lg font-bold text-slate-900 dark:text-slate-100">Spesimen Tanda Tangan Digital (PNG)</h2>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Pratinjau TTD tersimpan, gambar langsung di kanvas, atau unggah foto/scan dengan hapus latar putih otomatis.</p>
          </div>
          ${hasSig ? `
            <button type="button" id="pgw-btn-delete-ttd" onclick="window.deletePengawasSignatureAsset()" class="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors">
              <i class="fas fa-trash-alt" aria-hidden="true"></i>
              <span>Hapus TTD</span>
            </button>
          ` : ''}
        </div>

        <!-- Pratinjau PNG TTD Tersimpan -->
        <div id="pgw-ttd-preview-box" class="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/70 p-4 text-center min-h-[140px] flex flex-col items-center justify-center">
          ${hasSig ? `
            <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold mb-3">
              <i class="fas fa-check-circle" aria-hidden="true"></i>
              <span>Spesimen TTD Pengawas aktif di penyimpanan privat (R2)</span>
            </div>
            <div class="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-100 p-3 flex items-center justify-center min-h-[96px]">
              <img id="pgw-ttd-preview-img" src="${escapeHtml(previewSrc)}" alt="Pratinjau Tanda Tangan Pengawas Pembina" class="max-h-24 max-w-full object-contain" onerror="this.replaceWith(Object.assign(document.createElement('span'), { className: 'text-xs text-rose-600', textContent: 'Gagal memuat gambar pratinjau TTD' }))">
            </div>
          ` : `
            <i class="fas fa-signature text-3xl text-slate-300 dark:text-slate-600 mb-2" aria-hidden="true"></i>
            <p class="text-sm font-semibold text-slate-700 dark:text-slate-200">Belum ada spesimen TTD tersimpan</p>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Gambar tanda tangan di kanvas bawah atau unggah gambar TTD untuk ditampilkan pada sertifikat resmi.</p>
          `}
        </div>

        <!-- Kanvas Tanda Tangan Interaktif -->
        <div class="space-y-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <i class="fas fa-pen-nib" style="color: var(--color-primary);" aria-hidden="true"></i>
              <span>Kanvas Tanda Tangan Langsung</span>
            </span>
            <div class="flex items-center gap-1.5 text-[11px]">
              <label for="pgw-sig-ink" class="text-slate-500 dark:text-slate-400 font-medium">Warna Tinta:</label>
              <select id="pgw-sig-ink" class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-600 text-xs bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                <option value="#0f2964">Biru Tua</option>
                <option value="#111827">Hitam Pekat</option>
              </select>
            </div>
          </div>
          <div class="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 bg-white overflow-hidden">
            <canvas id="pgw-sig-canvas" width="460" height="150" aria-label="Kanvas tanda tangan Pengawas" class="w-full h-[150px] block cursor-crosshair touch-none"></canvas>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onclick="window.clearPengawasSignaturePad()" class="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-100 border border-slate-200 dark:border-slate-600 text-xs font-semibold cursor-pointer transition-colors">
              <i class="fas fa-eraser mr-1" aria-hidden="true"></i>Bersihkan Kanvas
            </button>
            <button type="button" id="pgw-btn-save-canvas" onclick="window.savePengawasCanvasSignature()" class="px-4 py-1.5 rounded-xl text-white text-xs font-bold hover:opacity-90 shadow-xs cursor-pointer" style="background: var(--color-primary);">
              <i class="fas fa-cloud-upload-alt mr-1" aria-hidden="true"></i>Simpan TTD dari Kanvas
            </button>
          </div>
        </div>

        <!-- Unggah File Gambar TTD + Opsi Auto-Remove Background Putih -->
        <div class="space-y-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold text-slate-800 dark:text-slate-100">
              <i class="fas fa-wand-magic-sparkles mr-1.5" style="color: var(--color-primary);" aria-hidden="true"></i>Unggah Berkas Tanda Tangan (PNG/JPG/WebP)
            </span>
            <span class="text-[10px] text-slate-500 dark:text-slate-400">Hasil PNG &le; 512 KB</span>
          </div>
          <label class="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer select-none">
            <input type="checkbox" id="pgw-ttd-auto-remove-bg" checked class="rounded border-slate-300 dark:border-slate-600">
            <span>Otomatis hapus latar belakang putih (jadikan PNG transparan) sebelum unggah</span>
          </label>
          <label class="block">
            <span class="sr-only">Pilih file gambar tanda tangan Pengawas</span>
            <input type="file" id="pgw-ttd-file" accept="image/png,image/jpeg,image/webp" onchange="window.uploadPengawasSignatureAsset(this)" class="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-200/80 dark:file:bg-slate-700 file:text-slate-800 dark:file:text-slate-100 hover:file:bg-slate-300/80 dark:hover:file:bg-slate-600 cursor-pointer">
          </label>
        </div>

        <p class="text-[11px] text-slate-500 dark:text-slate-400"><i class="fas fa-shield-halved mr-1" aria-hidden="true"></i>Berkas TTD disimpan di ruang privat terenkripsi akses dan hanya dirender pada sertifikat resmi yang telah Anda sahkan.</p>
      </div>
    </div>
  `;
}

// ============================================
// SIGNATURE CANVAS & AUTO-REMOVE WHITE BG HELPERS
// ============================================

function trimPengawasTransparentCanvas(srcCanvas, padding = 10) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d');
  if (!ctx) return null;
  const imgData = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (imgData[(y * w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(w - cropX, (maxX - minX + 1) + padding * 2);
  const cropH = Math.min(h - cropY, (maxY - minY + 1) + padding * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(24, cropW);
  out.height = Math.max(24, cropH);
  out.getContext('2d').drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return out;
}

function processPengawasImageRemoveWhiteBg(file, maxWidth = 760, maxHeight = 320) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const width = Math.max(1, Math.round(img.width * ratio));
        const height = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        removeWhiteBackgroundFromPixels(imageData.data);
        ctx.putImageData(imageData, 0, 0);

        const trimmed = trimPengawasTransparentCanvas(canvas, 10) || canvas;
        trimmed.toBlob((blob) => {
          if (!blob) return reject(new Error('Gagal mengonversi gambar TTD ke PNG transparan.'));
          resolve(blob);
        }, 'image/png');
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function initPengawasSignaturePad() {
  const canvas = document.getElementById('pgw-sig-canvas');
  if (!canvas || canvas.dataset.padBound === 'true') return;
  canvas.dataset.padBound = 'true';
  pgwPadState.drawing = false;
  pgwPadState.hasInk = false;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const getPoint = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || canvas.width);
    const scaleY = canvas.height / (rect.height || canvas.height);
    const clientX = ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX;
    const clientY = ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const getInkColor = () => document.getElementById('pgw-sig-ink')?.value || '#0f2964';

  const startStroke = (ev) => {
    if (ev.cancelable) ev.preventDefault();
    const pt = getPoint(ev);
    pgwPadState.drawing = true;
    pgwPadState.hasInk = true;
    pgwPadState.lastX = pt.x;
    pgwPadState.lastY = pt.y;
    pgwPadState.lastMidX = pt.x;
    pgwPadState.lastMidY = pt.y;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = getInkColor();
    ctx.fillStyle = getInkColor();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
    ctx.fill();
  };

  const moveStroke = (ev) => {
    if (!pgwPadState.drawing) return;
    if (ev.cancelable) ev.preventDefault();
    const pt = getPoint(ev);
    const midX = (pgwPadState.lastX + pt.x) / 2;
    const midY = (pgwPadState.lastY + pt.y) / 2;

    ctx.strokeStyle = getInkColor();
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pgwPadState.lastMidX, pgwPadState.lastMidY);
    ctx.quadraticCurveTo(pgwPadState.lastX, pgwPadState.lastY, midX, midY);
    ctx.stroke();

    pgwPadState.lastX = pt.x;
    pgwPadState.lastY = pt.y;
    pgwPadState.lastMidX = midX;
    pgwPadState.lastMidY = midY;
  };

  const endStroke = () => {
    pgwPadState.drawing = false;
  };

  canvas.addEventListener('mousedown', startStroke);
  canvas.addEventListener('mousemove', moveStroke);
  canvas.addEventListener('touchstart', startStroke, { passive: false });
  canvas.addEventListener('touchmove', moveStroke, { passive: false });
  canvas.addEventListener('touchend', endStroke);
  canvas.addEventListener('touchcancel', endStroke);

  if (!window.__pgwSigMouseUpBound) {
    window.__pgwSigMouseUpBound = true;
    window.addEventListener('mouseup', () => { pgwPadState.drawing = false; });
  }
}

async function uploadPengawasSignatureBlob(blob, filename = 'pengawas-signature.png') {
  if (!blob || blob.size <= 0) {
    throw new Error('Berkas gambar PNG kosong.');
  }
  if (blob.size > 512 * 1024) {
    throw new Error('Ukuran file PNG maksimal 512 KB.');
  }
  const fd = new FormData();
  fd.append('kind', 'signature');
  const fileObj = blob instanceof File
    ? blob
    : new File([blob], filename, { type: 'image/png' });
  fd.append('file', fileObj);
  const res = await apiFetch('/sertifikat/signers/pengawas/asset', { method: 'POST', body: fd });
  const json = await res.json();
  if (!res.ok || !json?.success) {
    throw new Error(json?.error?.message || 'Gagal mengunggah TTD PNG.');
  }
  return json;
}

// ============================================
// INTERACTIVE HANDLERS
// ============================================

window.switchPengawasTab = function switchPengawasTab(tab) {
  if (!['approvals', 'ai', 'schools', 'signer'].includes(tab)) return;
  activeTab = tab;
  renderActivePengawasTab();
};

window.setPengawasApprovalFilter = function setPengawasApprovalFilter(filter) {
  approvalFilter = filter;
  renderActivePengawasTab();
};

window.filterPengawasSchools = function filterPengawasSchools(query) {
  schoolSearchQuery = String(query || '');
  renderActivePengawasTab();
  const input = document.getElementById('pgw-school-search');
  if (input) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
};

window.refreshPengawasWorkspace = async function refreshPengawasWorkspace() {
  await loadPengawasAllData();
  showToast('Data Ruang Pengawas diperbarui.', 'success');
};

window.changePengawasAiMonth = async function changePengawasAiMonth(month) {
  selectedAiMonth = month || '';
  try {
    const query = selectedAiMonth ? `?month=${encodeURIComponent(selectedAiMonth)}` : '';
    const res = await api(`/pengawas/analytics/schools${query}`);
    aiData = res?.data || null;
    updateExecutiveKpis();
    renderActivePengawasTab();
  } catch (e) {
    showToast(e?.message || 'Gagal memuat analitik periode tersebut.', 'error');
  }
};

window.openPengawasSignModal = function openPengawasSignModal(kegiatanId) {
  const k = (overviewData?.activities || []).find((x) => Number(x.id) === Number(kegiatanId));
  if (!k) return;

  const existing = document.getElementById('pengawas-sign-modal');
  if (existing) existing.remove();

  const signerReady = overviewData?.pengawas_signer_ready || {};
  const needsPin = Boolean(signerReady.has_pin);
  const defaultNama = signerReady.nama_gelar || overviewData?.organisasi?.pengawas_nama || '';
  const defaultNip = signerReady.nip || overviewData?.organisasi?.pengawas_nip || '';

  const modal = document.createElement('div');
  modal.id = 'pengawas-sign-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.className = 'fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in';
  modal.innerHTML = `
    <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-lg w-full p-6 space-y-4">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider" style="color: var(--color-primary);">Pengesahan Sertifikat Resmi</span>
          <h3 class="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">${escapeHtml(k.nama_kegiatan)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(formatDate(k.tanggal) || k.tanggal)} · ${k.alokasi_jp} JP · ${k.hadir_count} hadir (${k.ready_reflection_count} siap terbit)</p>
        </div>
        <button type="button" id="pgw-sign-close" aria-label="Tutup modal pengesahan" class="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
      </div>

      <form id="pgw-sign-form" class="space-y-3.5">
        <div>
          <label for="pgw-sign-nama" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">Nama Pengawas Pembina *</label>
          <input type="text" id="pgw-sign-nama" required value="${escapeHtml(defaultNama)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100">
        </div>
        <div>
          <label for="pgw-sign-nip" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">NIP</label>
          <input type="text" id="pgw-sign-nip" value="${escapeHtml(defaultNip)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 font-mono">
        </div>
        ${needsPin ? `
          <div>
            <label for="pgw-sign-pin" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">PIN Pengesahan 6 Digit *</label>
            <input type="password" inputmode="numeric" maxlength="6" pattern="\\d{6}" id="pgw-sign-pin" required placeholder="Masukkan 6 digit PIN Anda" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 font-mono tracking-widest">
          </div>
        ` : ''}
        <div class="rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-600 dark:text-slate-300">
          Dengan menekan tombol sahkan, tanda tangan kriptografi HMAC-SHA256 akan dibubuhkan dan seluruh sertifikat peserta yang memenuhi syarat akan langsung terbit resmi.
        </div>
        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" id="pgw-sign-cancel" class="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer">Batal</button>
          <button type="submit" id="pgw-sign-submit" class="px-5 py-2.5 rounded-xl text-white text-xs font-bold hover:opacity-90 cursor-pointer" style="background: var(--color-primary);">
            <i class="fas fa-stamp mr-1.5" aria-hidden="true"></i>Sahkan Sekarang
          </button>
        </div>
      </form>
    </div>
  `;

  document.body.appendChild(modal);

  const closeModal = () => {
    document.removeEventListener('keydown', onEsc);
    modal.remove();
  };
  const onEsc = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onEsc);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('pgw-sign-close')?.addEventListener('click', closeModal);
  document.getElementById('pgw-sign-cancel')?.addEventListener('click', closeModal);

  document.getElementById('pgw-sign-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('pgw-sign-submit');
    const ttd_nama = document.getElementById('pgw-sign-nama')?.value?.trim() || '';
    const ttd_nip = document.getElementById('pgw-sign-nip')?.value?.trim() || '';
    const pin = document.getElementById('pgw-sign-pin')?.value?.trim() || '';
    if (!ttd_nama) {
      showToast('Nama Pengawas Pembina wajib diisi.', 'warning');
      return;
    }
    if (needsPin && !/^\d{6}$/.test(pin)) {
      showToast('PIN pengesahan harus terdiri dari 6 digit angka.', 'warning');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1.5"></i>Mengesahkan...';
    }
    try {
      const payload = { ttd_nama, ttd_nip };
      if (pin) payload.pin = pin;
      const res = await api(`/sertifikat/kegiatan/${k.id}/sign-pengawas`, { method: 'POST', body: payload });
      closeModal();
      showToast(res?.message || 'Pengesahan Pengawas berhasil dan sertifikat diterbitkan!', 'success');
      await loadPengawasAllData();
    } catch (err) {
      showToast(err?.message || 'Gagal mengesahkan kegiatan.', 'error');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fas fa-stamp mr-1.5"></i>Sahkan Sekarang';
      }
    }
  });
};

window.rejectKegiatanFromPengawas = async function rejectKegiatanFromPengawas(kegiatanId) {
  const result = await promptDialog({
    title: 'Minta Revisi Pengesahan',
    message: 'Tuliskan catatan revisi untuk pengurus KKG (minimal 5 karakter):',
    fields: [
      {
        name: 'rejection_note',
        label: 'Catatan Revisi',
        type: 'textarea',
        rows: 3,
        placeholder: 'Contoh: Mohon lengkapi struktur materi dan alokasi JP terlebih dahulu.',
        required: true,
        minLength: 5,
      },
    ],
    confirmText: 'Kirim Revisi',
    danger: true,
  });
  const trimmed = String(result?.rejection_note || '').trim();
  if (!trimmed) return;
  if (trimmed.length < 5) {
    showToast('Catatan revisi minimal 5 karakter.', 'warning');
    return;
  }
  try {
    const res = await api(`/sertifikat/kegiatan/${kegiatanId}/reject`, {
      method: 'POST',
      body: { rejection_note: trimmed },
    });
    showToast(res?.message || 'Kegiatan dikembalikan untuk revisi.', 'info');
    await loadPengawasAllData();
  } catch (err) {
    showToast(err?.message || 'Gagal mengirim catatan revisi.', 'error');
  }
};

window.savePengawasSignerProfile = async function savePengawasSignerProfile(event) {
  event.preventDefault();
  const btn = document.getElementById('pgw-save-signer-btn');
  const nama_gelar = document.getElementById('pgw-signer-nama')?.value?.trim() || '';
  const nip = document.getElementById('pgw-signer-nip')?.value?.trim() || '';
  const jabatan = document.getElementById('pgw-signer-jabatan')?.value?.trim() || '';
  const instansi = document.getElementById('pgw-signer-instansi')?.value?.trim() || '';
  const pin = document.getElementById('pgw-signer-pin')?.value?.trim() || '';

  if (!nama_gelar) {
    showToast('Nama lengkap & gelar wajib diisi.', 'warning');
    return;
  }
  if (pin && !/^\d{6}$/.test(pin)) {
    showToast('PIN pengesahan harus terdiri dari tepat 6 digit angka.', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1.5"></i>Menyimpan...';
  }
  try {
    const body = { nama_gelar, nip, jabatan, instansi };
    if (pin) body.pin = pin;
    const res = await api('/sertifikat/signers/pengawas', { method: 'PUT', body });
    showToast(res?.message || 'Profil TTD & PIN Pengawas berhasil disimpan.', 'success');
    await loadPengawasAllData();
  } catch (err) {
    showToast(err?.message || 'Gagal menyimpan profil Pengawas.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-save mr-1.5"></i>Simpan Profil &amp; PIN Pengawas';
    }
  }
};

window.clearPengawasSignerPin = async function clearPengawasSignerPin() {
  const ok = await confirm(
    'Reset / hapus PIN pengesahan 6-digit Pengawas Anda?\n\nSetelah dihapus, Anda dapat menyetel PIN baru kapan saja di halaman ini.',
    'Reset PIN Pengawas'
  );
  if (!ok) return;

  const btn = document.getElementById('pgw-btn-clear-pin');
  if (btn) btn.disabled = true;
  try {
    const res = await api('/sertifikat/signers/pengawas', {
      method: 'PUT',
      body: { clear_pin: true },
    });
    showToast(res?.message || 'PIN Pengawas berhasil direset.', 'success');
    await loadPengawasAllData();
  } catch (err) {
    showToast(err?.message || 'Gagal mereset PIN Pengawas.', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.clearPengawasSignaturePad = function clearPengawasSignaturePad() {
  const canvas = document.getElementById('pgw-sig-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  pgwPadState.hasInk = false;
  pgwPadState.drawing = false;
};

window.savePengawasCanvasSignature = async function savePengawasCanvasSignature() {
  const canvas = document.getElementById('pgw-sig-canvas');
  const btn = document.getElementById('pgw-btn-save-canvas');
  if (!canvas) return;
  if (!pgwPadState.hasInk) {
    showToast('Silakan gambar tanda tangan di kanvas terlebih dahulu.', 'warning');
    return;
  }
  const trimmed = trimPengawasTransparentCanvas(canvas, 12);
  if (!trimmed) {
    showToast('Kanvas tanda tangan masih kosong.', 'warning');
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const blob = await new Promise((resolve) => trimmed.toBlob(resolve, 'image/png'));
    await uploadPengawasSignatureBlob(blob, 'pengawas-signature-canvas.png');
    window.clearPengawasSignaturePad();
    showToast('TTD Pengawas dari kanvas berhasil disimpan!', 'success');
    await loadPengawasAllData();
  } catch (err) {
    showToast(err?.message || 'Gagal menyimpan TTD dari kanvas.', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.deletePengawasSignatureAsset = async function deletePengawasSignatureAsset() {
  const ok = await confirm(
    'Hapus spesimen gambar tanda tangan PNG Pengawas dari penyimpanan privat (R2)?\n\nSertifikat yang sudah terbit sebelumnya tetap sah.',
    'Hapus Spesimen TTD Pengawas'
  );
  if (!ok) return;

  const btn = document.getElementById('pgw-btn-delete-ttd');
  if (btn) btn.disabled = true;
  try {
    const res = await api('/sertifikat/signers/pengawas/asset/signature', { method: 'DELETE' });
    showToast(res?.message || 'Spesimen TTD Pengawas berhasil dihapus.', 'success');
    await loadPengawasAllData();
  } catch (err) {
    showToast(err?.message || 'Gagal menghapus spesimen TTD Pengawas.', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.uploadPengawasSignatureAsset = async function uploadPengawasSignatureAsset(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const autoRemoveBg = document.getElementById('pgw-ttd-auto-remove-bg')?.checked !== false;
  const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');

  if (!file.type.startsWith('image/')) {
    showToast('Harus berupa file gambar PNG, JPG, atau WebP.', 'warning');
    inputEl.value = '';
    return;
  }
  if (!autoRemoveBg && !isPng) {
    showToast('Aktifkan opsi hapus latar belakang putih untuk file JPG/WebP, atau pilih file PNG transparan.', 'warning');
    inputEl.value = '';
    return;
  }
  if (file.size > 4 * 1024 * 1024) {
    showToast('Ukuran gambar maksimal 4 MB sebelum diproses.', 'warning');
    inputEl.value = '';
    return;
  }
  try {
    let payloadBlob = file;
    let filename = 'pengawas-signature.png';
    if (autoRemoveBg) {
      showToast('Memproses penghapusan latar belakang putih menjadi PNG transparan...', 'info');
      payloadBlob = await processPengawasImageRemoveWhiteBg(file, 760, 320);
      if (payloadBlob.size > 512 * 1024) {
        payloadBlob = await processPengawasImageRemoveWhiteBg(file, 520, 220);
      }
      filename = 'pengawas-signature-clean.png';
    } else if (file.size > 512 * 1024) {
      showToast('Ukuran file PNG maksimal 512 KB.', 'warning');
      inputEl.value = '';
      return;
    }

    await uploadPengawasSignatureBlob(payloadBlob, filename);
    showToast('Spesimen TTD PNG Pengawas berhasil disimpan!', 'success');
    await loadPengawasAllData();
  } catch (err) {
    showToast(err?.message || 'Gagal mengunggah spesimen TTD.', 'error');
  } finally {
    inputEl.value = '';
  }
};

window.openPengawasSchoolDetailModal = function openPengawasSchoolDetailModal(schoolIndex) {
  const list = aiData?.leaderboard || [];
  const school = list[Number(schoolIndex)];
  if (!school) return;

  const existing = document.getElementById('pgw-school-detail-modal');
  if (existing) existing.remove();

  const teachers = Array.isArray(school.teachers) ? school.teachers : [];
  const monthLabel = formatMonthLabel(selectedAiMonth || aiData?.selected_month || 'all');

  const modal = document.createElement('div');
  modal.id = 'pgw-school-detail-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.className = 'fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in';
  modal.innerHTML = `
    <div class="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 max-h-[90vh] overflow-y-auto">
      <div class="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
        <div>
          <span class="text-xs font-semibold" style="color: var(--color-primary);">Supervisi Sekolah · ${escapeHtml(monthLabel)}</span>
          <h3 class="font-display text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">${escapeHtml(school.nama)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">NPSN: ${escapeHtml(school.npsn || '-')} · ${escapeHtml(formatParticipation(school))} · Total <strong class="text-slate-900 dark:text-slate-100">${school.total_all || 0} proses AI</strong></p>
        </div>
        <button type="button" id="pgw-detail-close" aria-label="Tutup rincian sekolah" class="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
      </div>

      ${teachers.length === 0 ? `
        <div class="py-10 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-dashed border-slate-200 dark:border-slate-700">
          <p class="text-sm font-semibold text-slate-700 dark:text-slate-200">Belum ada guru aktif menggunakan AI pada periode ini</p>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Sekolah ini dapat menjadi prioritas pendampingan saat kunjungan supervisi.</p>
        </div>
      ` : `
        <div class="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase text-[10px]">
              <tr>
                <th class="px-3 py-3 text-center w-10">No</th>
                <th class="px-3.5 py-3">Nama Guru</th>
                <th class="px-2.5 py-3 text-center">CP</th>
                <th class="px-2.5 py-3 text-center">RPP</th>
                <th class="px-2.5 py-3 text-center">Asesmen</th>
                <th class="px-2.5 py-3 text-center">Program</th>
                <th class="px-2.5 py-3 text-center">Slide</th>
                <th class="px-2.5 py-3 text-center">TTS</th>
                <th class="px-3 py-3 text-center">Total</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">
              ${teachers.map((t, idx) => `
                <tr class="odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900 dark:even:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800">
                  <td class="px-3 py-2.5 text-center text-slate-500 dark:text-slate-400 font-semibold">${idx + 1}</td>
                  <td class="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(t.nama)}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_cp || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_rpp || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_asesmen || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_program || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_slide || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_tts || 0}</td>
                  <td class="px-3 py-2.5 text-center font-extrabold text-slate-900 dark:text-slate-100">${t.total_all || 0}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;

  document.body.appendChild(modal);
  const closeModal = () => {
    document.removeEventListener('keydown', onEsc);
    modal.remove();
  };
  const onEsc = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onEsc);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('pgw-detail-close')?.addEventListener('click', closeModal);
};

window.exportPengawasAiCsv = function exportPengawasAiCsv() {
  if (!aiData?.leaderboard) {
    showToast('Data analitik belum siap.', 'error');
    return;
  }
  const list = aiData.leaderboard || [];
  const summary = aiData.summary || {};
  const monthLabel = formatMonthLabel(selectedAiMonth || aiData.selected_month || 'all');
  const namaKkg = overviewData?.organisasi?.nama_kkg || state.settings?.nama_kkg || 'KKG';

  let csv = '\uFEFF';
  csv += `${sanitizeCsvCell(`LAPORAN SUPERVISI PEMANFAATAN AI SEKOLAH - ${namaKkg.toUpperCase()}`)}\n`;
  csv += `${sanitizeCsvCell(`Periode: ${monthLabel}`)}\n\n`;
  csv += ['Peringkat', 'Nama Sekolah', 'NPSN', 'Analisis CP', 'RPP', 'Asesmen', 'Program Sekolah', 'Slide', 'TTS', 'Total AI', 'Guru Aktif', 'Partisipasi (%)', 'Guru Teraktif', 'Status']
    .map((h) => sanitizeCsvCell(h)).join(',') + '\n';

  list.forEach((s, i) => {
    csv += [
      sanitizeCsvCell(i + 1),
      sanitizeCsvCell(s.nama),
      sanitizeCsvCell(s.npsn || '-'),
      sanitizeCsvCell(s.total_cp || 0),
      sanitizeCsvCell(s.total_rpp || 0),
      sanitizeCsvCell(s.total_asesmen || 0),
      sanitizeCsvCell(s.total_program || 0),
      sanitizeCsvCell(s.total_slide || 0),
      sanitizeCsvCell(s.total_tts || 0),
      sanitizeCsvCell(s.total_all || 0),
      sanitizeCsvCell(s.active_teachers_count || 0),
      sanitizeCsvCell(typeof s.participation_pct === 'number' ? `${s.participation_pct}%` : '-'),
      sanitizeCsvCell(s.top_teacher?.nama || '-'),
      sanitizeCsvCell(getSchoolStatusMeta(s.total_all || 0).text),
    ].join(',') + '\n';
  });

  csv += `\n${[
    sanitizeCsvCell('TOTAL GUGUS'), '', '',
    sanitizeCsvCell(summary.total_cp || 0),
    sanitizeCsvCell(summary.total_rpp || 0),
    sanitizeCsvCell(summary.total_asesmen || 0),
    sanitizeCsvCell(summary.total_program || 0),
    sanitizeCsvCell(summary.total_slide || 0),
    sanitizeCsvCell(summary.total_tts || 0),
    sanitizeCsvCell(summary.total_generations || 0),
    sanitizeCsvCell(summary.active_teachers_count || 0),
    '', '', '',
  ].join(',')}\n`;

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Supervisi_AI_Sekolah_${String(monthLabel).replace(/\s+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Laporan supervisi Excel/CSV berhasil diunduh.', 'success');
};

window.printPengawasAiReport = function printPengawasAiReport() {
  if (!aiData?.leaderboard) {
    showToast('Data analitik belum siap untuk dicetak.', 'error');
    return;
  }
  const list = aiData.leaderboard || [];
  const summary = aiData.summary || {};
  const org = overviewData?.organisasi || state.settings || {};
  const monthText = formatMonthLabel(selectedAiMonth || aiData.selected_month || 'all');
  const namaKkg = org.nama_kkg || 'Kelompok Kerja Guru';
  const alamat = org.alamat_sekretariat || [org.kecamatan ? `Kecamatan ${org.kecamatan}` : '', org.kabupaten ? `Kabupaten ${org.kabupaten}` : ''].filter(Boolean).join(', ');
  const pengawasNama = signerProfileData?.nama_gelar || org.pengawas_nama || '.....................................................';
  const pengawasNip = signerProfileData?.nip || org.pengawas_nip || '.............................................';
  const pengawasInstansi = signerProfileData?.instansi || org.pengawas_instansi || 'Pengawas Pembina SD';
  const namaKetua = org.nama_ketua || 'Ketua KKG';
  const nipKetua = org.nip_ketua || '.............................................';

  const html = `
    <div style="font-family: Georgia, serif; color: #0f172a; padding: 8px;">
      <div style="text-align:center; border-bottom: 3px double #0f172a; padding-bottom: 10px; margin-bottom: 14px;">
        <div style="font-size:16px; font-weight:700; text-transform:uppercase;">${escapeHtml(namaKkg)}</div>
        <div style="font-size:12px; font-weight:700; text-transform:uppercase;">LAPORAN SUPERVISI PEMANFAATAN AI PEMBELAJARAN</div>
        <div style="font-size:11px; font-style:italic; color:#475569;">${escapeHtml(alamat)}</div>
      </div>
      <div style="text-align:center; font-family: sans-serif; font-size: 11px; margin-bottom: 12px;">
        Periode: <strong>${escapeHtml(monthText)}</strong> · Sekolah Aktif: <strong>${summary.active_schools_count || 0}/${summary.total_schools_count || 0}</strong> · Guru Aktif: <strong>${summary.active_teachers_count || 0}</strong> · Total Proses AI: <strong>${summary.total_generations || 0}</strong>
      </div>
      <table style="width:100%; border-collapse:collapse; font-family: sans-serif; font-size: 10.5px; margin-bottom: 22px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">No</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:left;">Nama Satuan Pendidikan</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">CP</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">RPP</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">Asesmen</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">Program</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">Slide</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">TTS</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">Total</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:center;">Guru Aktif</th>
            <th style="border:1px solid #0f172a; padding:5px; text-align:left;">Pendidik Teraktif</th>
          </tr>
        </thead>
        <tbody>
          ${list.map((s, i) => `
            <tr>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${i + 1}</td>
              <td style="border:1px solid #0f172a; padding:4px; font-weight:600;">${escapeHtml(s.nama)}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${s.total_cp || 0}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${s.total_rpp || 0}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${s.total_asesmen || 0}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${s.total_program || 0}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${s.total_slide || 0}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${s.total_tts || 0}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center; font-weight:700;">${s.total_all || 0}</td>
              <td style="border:1px solid #0f172a; padding:4px; text-align:center;">${s.active_teachers_count || 0}${typeof s.participation_pct === 'number' ? ` (${s.participation_pct}%)` : ''}</td>
              <td style="border:1px solid #0f172a; padding:4px;">${s.top_teacher?.nama ? `${escapeHtml(s.top_teacher.nama)} (${s.top_teacher.count}x)` : '-'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:32px; text-align:center; font-family:sans-serif; font-size:11px;">
        <div>
          <p style="margin:0 0 4px;">Mengetahui,</p>
          <p style="margin:0 0 56px; font-weight:700;">${escapeHtml(pengawasInstansi)}</p>
          <p style="margin:0; font-weight:700; text-decoration:underline;">${escapeHtml(pengawasNama)}</p>
          <p style="margin:2px 0 0;">NIP. ${escapeHtml(pengawasNip)}</p>
        </div>
        <div>
          <p style="margin:0 0 4px;">${escapeHtml(org.kecamatan || 'Sekretariat')}, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p style="margin:0 0 56px; font-weight:700;">Ketua ${escapeHtml(namaKkg)}</p>
          <p style="margin:0; font-weight:700; text-decoration:underline;">${escapeHtml(namaKetua)}</p>
          <p style="margin:2px 0 0;">NIP. ${escapeHtml(nipKetua)}</p>
        </div>
      </div>
    </div>
  `;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) { iframe.remove(); window.print(); return; }
  let cleaned = false;
  const cleanup = () => { if (!cleaned) { cleaned = true; iframe.remove(); } };
  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      win?.addEventListener('afterprint', cleanup, { once: true });
      win?.focus();
      win?.print();
    } finally {
      setTimeout(cleanup, 15000);
    }
  };
  doc.open();
  doc.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan Supervisi AI KKG</title><style>@page{size:A4 landscape;margin:12mm;}body{margin:0;background:#fff;}</style></head><body>${html}</body></html>`);
  doc.close();
};
