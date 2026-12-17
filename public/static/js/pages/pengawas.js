/**
 * Ruang Pengawas & Supervisi — Executive Supervision & Certificate Sign-Off Workspace
 * Accessible to Pengawas Pembina, Ketua KKG, Admin, and Super Admin.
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
  promptDialog,
  sanitizeCsvCell,
} from '../utils.js';

const ALLOWED_ROLES = new Set(['super_admin', 'admin', 'pengawas', 'ketua_kkg']);

let activeTab = 'approvals'; // 'approvals' | 'ai' | 'schools' | 'signer'
let approvalFilter = 'pending'; // 'pending' | 'approved' | 'all'
let schoolSearchQuery = '';
let overviewData = null;
let aiData = null;
let signerProfileData = null;
let selectedAiMonth = '';

function getEffectiveRole(user = state.user) {
  return String(user?.role_extended || user?.role_label || user?.role || '').trim().toLowerCase();
}

export function canAccessPengawasMode(user = state.user) {
  return Boolean(user && ALLOWED_ROLES.has(getEffectiveRole(user)));
}

function getRoleDisplay(roleKey) {
  const map = {
    super_admin: 'Super Admin (Pratinjau Pengawas)',
    admin: 'Administrator (Pratinjau Pengawas)',
    pengawas: 'Pengawas Pembina SD',
    ketua_kkg: 'Ketua KKG (Monitoring Gugus)',
  };
  return map[roleKey] || 'Pengawas Pembina';
}

function getSchoolStatusMeta(totalAll) {
  if (totalAll === 0) {
    return { text: 'Belum Aktif', dot: 'bg-rose-500', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (totalAll < 5) {
    return { text: 'Cukup Aktif', dot: 'bg-amber-500', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  if (totalAll < 15) {
    return { text: 'Aktif', dot: 'bg-sky-500', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
  }
  return { text: 'Sangat Aktif', dot: 'bg-emerald-500', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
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
      <div class="max-w-xl mx-auto my-12 bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-sm">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center text-xl mb-4">
          <i class="fas fa-user-shield" aria-hidden="true"></i>
        </div>
        <h1 class="font-display text-xl font-bold text-slate-900 mb-2">Akses Terbatas</h1>
        <p class="text-sm text-slate-600 mb-6">Halaman Ruang Pengawas hanya tersedia untuk Pengawas Pembina, Ketua KKG, dan Administrator.</p>
        <button type="button" onclick="navigate('home')" class="px-5 py-2.5 rounded-xl text-white text-sm font-semibold cursor-pointer" style="background: var(--color-primary);">
          Kembali ke Beranda
        </button>
      </div>
    `;
  }

  const roleKey = getEffectiveRole();
  const orgName = state.settings?.nama_kkg || state.tenant?.nama || 'KKG Gugus';
  const isAdmin = ['admin', 'super_admin'].includes(roleKey);

  return `
    <div id="pengawas-workspace" class="max-w-7xl mx-auto space-y-6 pb-12">
      <!-- Executive Header -->
      <section class="rounded-3xl border p-6 sm:p-7 shadow-xs bg-white" style="border-color: var(--studio-action-soft); background: linear-gradient(135deg, var(--color-primary-light) 0%, #ffffff 62%);">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border" style="background: #ffffff; border-color: var(--studio-action-soft); color: var(--color-primary);">
                <i class="fas fa-user-shield" aria-hidden="true"></i>
                <span>${escapeHtml(getRoleDisplay(roleKey))}</span>
              </span>
              <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-slate-200 text-slate-600">
                <i class="fas fa-eye text-[10px]" aria-hidden="true"></i>
                <span>Monitoring Read-Only + Otoritas Pengesahan</span>
              </span>
            </div>
            <h1 class="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Ruang Pengawas &amp; Supervisi</h1>
            <p class="text-sm text-slate-600 mt-1">${escapeHtml(orgName)} · Pantau pengesahan sertifikat, pemanfaatan AI 6 modul, dan perkembangan sekolah binaan dalam satu ruang.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" onclick="window.refreshPengawasWorkspace()" class="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2 shadow-2xs cursor-pointer">
              <i class="fas fa-sync-alt" aria-hidden="true"></i>
              <span>Segarkan</span>
            </button>
            <button type="button" onclick="navigate('sertifikat')" class="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2 shadow-2xs cursor-pointer">
              <i class="fas fa-award" style="color: var(--color-primary);" aria-hidden="true"></i>
              <span>Arsip Sertifikat</span>
            </button>
            ${isAdmin ? `
              <button type="button" onclick="navigate('admin')" class="px-4 py-2.5 rounded-xl text-white text-xs font-semibold flex items-center gap-2 shadow-2xs hover:opacity-90 cursor-pointer" style="background: var(--color-primary);">
                <i class="fas fa-sliders" aria-hidden="true"></i>
                <span>Kembali ke Panel Kontrol</span>
              </button>
            ` : ''}
          </div>
        </div>
      </section>

      <!-- 4 Executive KPI Cards -->
      <section class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Ringkasan supervisi gugus">
        <button type="button" onclick="window.switchPengawasTab('approvals')" class="text-left bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Menunggu Pengesahan</span>
            <span class="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center text-sm"><i class="fas fa-stamp" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900" id="pgw-kpi-pending">...</div>
          <p class="text-xs text-slate-500 mt-1" id="pgw-kpi-pending-sub">Kegiatan siap disahkan Pengawas</p>
        </button>

        <button type="button" onclick="window.switchPengawasTab('ai')" class="text-left bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Adopsi AI Gugus</span>
            <span class="w-9 h-9 rounded-xl border flex items-center justify-center text-sm" style="background: var(--color-primary-light); border-color: var(--studio-action-soft); color: var(--color-primary);"><i class="fas fa-chart-line" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900" id="pgw-kpi-ai">...</div>
          <p class="text-xs text-slate-500 mt-1" id="pgw-kpi-ai-sub">Sekolah aktif pada periode berjalan</p>
        </button>

        <button type="button" onclick="window.switchPengawasTab('schools')" class="text-left bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sertifikat &amp; JP Terbit</span>
            <span class="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center text-sm"><i class="fas fa-certificate" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900" id="pgw-kpi-certs">...</div>
          <p class="text-xs text-slate-500 mt-1" id="pgw-kpi-certs-sub">Akumulasi JP terverifikasi</p>
        </button>

        <button type="button" onclick="window.switchPengawasTab('schools')" class="text-left bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md transition-all cursor-pointer">
          <div class="flex items-center justify-between mb-2">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Sekolah &amp; Guru Binaan</span>
            <span class="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center text-sm"><i class="fas fa-school" aria-hidden="true"></i></span>
          </div>
          <div class="text-3xl font-extrabold font-display text-slate-900" id="pgw-kpi-schools">...</div>
          <p class="text-xs text-slate-500 mt-1" id="pgw-kpi-schools-sub">Pendidik terdaftar di gugus</p>
        </button>
      </section>

      <!-- Tab Navigation -->
      <nav class="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3" role="tablist" aria-label="Menu Ruang Pengawas">
        <button type="button" role="tab" data-pgw-tab="approvals" onclick="window.switchPengawasTab('approvals')" class="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer">
          <i class="fas fa-stamp" aria-hidden="true"></i>
          <span>Antrean Pengesahan</span>
          <span id="pgw-tab-pending-badge" class="hidden px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800">0</span>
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
        <div class="bg-white rounded-3xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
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
        <div class="bg-white rounded-3xl border border-rose-200 p-8 text-center">
          <i class="fas fa-circle-exclamation text-2xl text-rose-500 mb-2" aria-hidden="true"></i>
          <p class="text-sm font-semibold text-slate-900">Gagal memuat data Ruang Pengawas</p>
          <p class="text-xs text-slate-500 mt-1 mb-4">${escapeHtml(e?.message || 'Terjadi kesalahan jaringan.')}</p>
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
      btn.className = 'px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer';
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
        <div class="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-start gap-3">
            <i class="fas fa-circle-info text-amber-700 mt-0.5" aria-hidden="true"></i>
            <div class="text-xs text-amber-900">
              <strong class="block text-sm mb-0.5">Lengkapi Profil Tanda Tangan &amp; PIN Pengawas</strong>
              <span>${!signerReady.has_signature ? 'Spesimen TTD PNG transparan belum diunggah. ' : ''}${!signerReady.has_pin ? 'PIN pengesahan 6 digit belum diatur (disarankan untuk keamanan pengesahan).' : ''}</span>
            </div>
          </div>
          <button type="button" onclick="window.switchPengawasTab('signer')" class="px-3.5 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold shrink-0 cursor-pointer">
            Atur TTD &amp; PIN
          </button>
        </div>
      ` : ''}

      <div class="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100">
          <div>
            <h2 class="font-display text-lg font-bold text-slate-900">Pengesahan Sertifikat Kegiatan KKG</h2>
            <p class="text-xs text-slate-500 mt-0.5">Tinjau kehadiran, kelengkapan refleksi peserta, dan sahkan langsung tanpa menunggu tautan WhatsApp.</p>
          </div>
          <div class="flex flex-wrap gap-1.5 text-xs">
            <button type="button" onclick="window.setPengawasApprovalFilter('pending')" class="px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${approvalFilter === 'pending' ? 'text-white border-transparent' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}" ${approvalFilter === 'pending' ? 'style="background: var(--color-primary);"' : ''}>
              Menunggu Saya (${pendingTotal})
            </button>
            <button type="button" onclick="window.setPengawasApprovalFilter('approved')" class="px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${approvalFilter === 'approved' ? 'text-white border-transparent' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}" ${approvalFilter === 'approved' ? 'style="background: var(--color-primary);"' : ''}>
              Sudah Disahkan (${approvedTotal})
            </button>
            <button type="button" onclick="window.setPengawasApprovalFilter('all')" class="px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${approvalFilter === 'all' ? 'text-white border-transparent' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}" ${approvalFilter === 'all' ? 'style="background: var(--color-primary);"' : ''}>
              Semua (${activities.length})
            </button>
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="py-12 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200">
            <div class="w-12 h-12 mx-auto rounded-2xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center text-lg mb-3">
              <i class="fas ${approvalFilter === 'pending' ? 'fa-circle-check text-emerald-500' : 'fa-calendar-xmark'}" aria-hidden="true"></i>
            </div>
            <p class="text-sm font-semibold text-slate-800">${approvalFilter === 'pending' ? 'Tidak ada antrean pengesahan saat ini' : 'Belum ada data kegiatan pada filter ini'}</p>
            <p class="text-xs text-slate-500 mt-1">${approvalFilter === 'pending' ? 'Seluruh kegiatan yang telah ditandatangani Ketua KKG sudah selesai ditindaklanjuti.' : 'Ubah filter untuk melihat kegiatan lainnya.'}</p>
          </div>
        ` : `
          <div class="space-y-3">
            ${filtered.map((k) => {
              const hasKetua = Boolean(k.ttd_ketua_at);
              const hasPengawas = Boolean(k.ttd_pengawas_at);
              let statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">Menunggu TTD Ketua KKG</span>';
              if (hasKetua && hasPengawas) {
                statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fas fa-check-double mr-1" aria-hidden="true"></i>Sah &amp; Terbit</span>';
              } else if (k.approval_status === 'ditolak') {
                statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200"><i class="fas fa-rotate-left mr-1" aria-hidden="true"></i>Dikembalikan (Revisi)</span>';
              } else if (k.needs_pengawas_sign) {
                statusBadge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"><i class="fas fa-hourglass-half mr-1" aria-hidden="true"></i>Menunggu TTD Pengawas</span>';
              }

              return `
                <article class="rounded-2xl border p-4 sm:p-5 transition-colors ${k.needs_pengawas_sign ? 'border-amber-200 bg-amber-50/25' : 'border-slate-200 bg-white'}">
                  <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center gap-2 mb-1.5">
                        ${statusBadge}
                        <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">${k.alokasi_jp} JP</span>
                        <span class="text-xs text-slate-500"><i class="fas fa-calendar-alt mr-1" aria-hidden="true"></i>${escapeHtml(formatDate(k.tanggal) || k.tanggal)}</span>
                        ${k.tempat ? `<span class="text-xs text-slate-500"><i class="fas fa-location-dot mr-1" aria-hidden="true"></i>${escapeHtml(k.tempat)}</span>` : ''}
                      </div>
                      <h3 class="font-display font-bold text-base text-slate-900">${escapeHtml(k.nama_kegiatan)}</h3>
                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 mt-2">
                        <span><i class="fas fa-users mr-1 text-slate-400" aria-hidden="true"></i>Hadir: <strong>${k.hadir_count}</strong> guru</span>
                        <span><i class="fas fa-pen-to-square mr-1 text-slate-400" aria-hidden="true"></i>Refleksi lengkap: <strong>${k.ready_reflection_count}</strong></span>
                        <span><i class="fas fa-certificate mr-1 text-slate-400" aria-hidden="true"></i>Sertifikat terbit: <strong>${k.issued_count}</strong></span>
                      </div>
                      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 mt-2">
                        <span>Ketua KKG: ${hasKetua ? `<strong class="text-emerald-700">${escapeHtml(k.ttd_ketua_nama || 'Sudah TTD')}</strong> (${escapeHtml(formatRelativeTime(k.ttd_ketua_at))})` : '<span class="italic">Belum TTD</span>'}</span>
                        <span>Pengawas: ${hasPengawas ? `<strong class="text-emerald-700">${escapeHtml(k.ttd_pengawas_nama || 'Sudah TTD')}</strong> (${escapeHtml(formatRelativeTime(k.ttd_pengawas_at))})` : '<span class="italic">Belum TTD</span>'}</span>
                      </div>
                      ${k.rejection_note ? `
                        <div class="mt-2.5 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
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
                        <button type="button" onclick="window.rejectKegiatanFromPengawas(${k.id})" class="px-3.5 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                          <i class="fas fa-rotate-left" aria-hidden="true"></i>
                          <span>Minta Revisi</span>
                        </button>
                      ` : hasPengawas ? `
                        <button type="button" onclick="navigate('sertifikat')" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">
                          Lihat Rekap Sertifikat
                        </button>
                      ` : !hasKetua ? `
                        <span class="text-xs text-slate-400 italic">Menunggu TTD Ketua KKG dahulu</span>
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
    return `<td class="px-2.5 py-3 text-center font-semibold ${n > 0 ? activeCls : 'text-slate-300 font-normal'}">${n}</td>`;
  };

  return `
    <div class="space-y-4">
      ${inactiveSchools.length > 0 ? `
        <div class="rounded-2xl border border-amber-200 bg-amber-50/75 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-start gap-3">
            <i class="fas fa-compass text-amber-700 mt-0.5" aria-hidden="true"></i>
            <div class="text-xs text-amber-950">
              <strong class="block text-sm mb-0.5">Fokus Pembinaan (${inactiveSchools.length} sekolah belum aktif AI pada ${escapeHtml(formatMonthLabel(currentMonth))})</strong>
              <span>${inactiveSchools.slice(0, 5).map((s) => escapeHtml(s.nama)).join(', ')}${inactiveSchools.length > 5 ? ` dan ${inactiveSchools.length - 5} sekolah lainnya` : ''}.</span>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-5 border-b border-slate-100">
          <div>
            <h2 class="font-display text-lg sm:text-xl font-bold text-slate-900">Peringkat Pemanfaatan AI Sekolah Binaan</h2>
            <p class="text-xs text-slate-500 mt-0.5">Rincian 6 modul kurikulum &amp; partisipasi guru. Klik nama sekolah untuk melihat daftar guru aktif.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <label for="pgw-ai-month" class="font-semibold text-slate-500">Periode</label>
            <select id="pgw-ai-month" onchange="window.changePengawasAiMonth(this.value)" class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 font-semibold cursor-pointer">
              ${months.map((m) => `<option value="${escapeHtml(m)}" ${m === currentMonth ? 'selected' : ''}>${escapeHtml(formatMonthLabel(m))}</option>`).join('')}
              <option value="all" ${currentMonth === 'all' ? 'selected' : ''}>Semua Periode (All-Time)</option>
            </select>
            <button type="button" onclick="window.exportPengawasAiCsv()" class="px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold flex items-center gap-1.5 cursor-pointer">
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
          <div class="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-200/70">
            <span class="text-[10px] font-bold uppercase text-teal-800 block">Analisis CP</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900">${summary.total_cp || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/70">
            <span class="text-[10px] font-bold uppercase text-emerald-800 block">RPP / Modul</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900">${summary.total_rpp || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200/70">
            <span class="text-[10px] font-bold uppercase text-sky-800 block">Asesmen</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900">${summary.total_asesmen || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200/70">
            <span class="text-[10px] font-bold uppercase text-purple-800 block">Program</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900">${summary.total_program || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/70">
            <span class="text-[10px] font-bold uppercase text-amber-800 block">Slide</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900">${summary.total_slide || 0}</strong>
          </div>
          <div class="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200/70">
            <span class="text-[10px] font-bold uppercase text-rose-800 block">TTS / Game</span>
            <strong class="text-2xl font-extrabold font-display text-slate-900">${summary.total_tts || 0}</strong>
          </div>
        </div>

        <div class="overflow-x-auto rounded-2xl border border-slate-200">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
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
            <tbody class="divide-y divide-slate-100 bg-white">
              ${list.length === 0 ? `
                <tr><td colspan="11" class="text-center py-8 text-slate-400">Belum ada sekolah terdaftar.</td></tr>
              ` : list.map((s, idx) => {
                const pct = Math.round(((s.total_all || 0) / maxTotal) * 100);
                const st = getSchoolStatusMeta(s.total_all || 0);
                return `
                  <tr class="hover:bg-slate-50/90">
                    <td class="px-3 py-3 text-center font-bold text-slate-600">${idx + 1}</td>
                    <td class="px-4 py-3">
                      <button type="button" onclick="window.openPengawasSchoolDetailModal(${idx})" class="text-left group cursor-pointer focus:outline-none">
                        <div class="font-semibold text-slate-900 group-hover:underline">${escapeHtml(s.nama)}</div>
                        <div class="text-[10px] text-slate-500 mt-0.5">NPSN: ${escapeHtml(s.npsn || '-')} · ${escapeHtml(formatParticipation(s))}</div>
                      </button>
                    </td>
                    ${numCell(s.total_cp, 'text-teal-700')}
                    ${numCell(s.total_rpp, 'text-emerald-700')}
                    ${numCell(s.total_asesmen, 'text-sky-700')}
                    ${numCell(s.total_program, 'text-purple-700')}
                    ${numCell(s.total_slide, 'text-amber-700')}
                    ${numCell(s.total_tts, 'text-rose-700')}
                    <td class="px-3 py-3 text-center">
                      <div class="font-bold text-slate-900 text-sm">${s.total_all || 0}</div>
                      <div class="w-16 mx-auto bg-slate-100 rounded-full h-1.5 mt-1 overflow-hidden">
                        <div class="h-1.5 rounded-full" style="width: ${pct}%; background: var(--color-primary);"></div>
                      </div>
                    </td>
                    <td class="px-4 py-3">
                      ${s.top_teacher?.nama ? `<div class="font-medium text-slate-800">${escapeHtml(s.top_teacher.nama)}</div><div class="text-[10px] text-slate-500">${s.top_teacher.count} proses</div>` : '<span class="text-slate-400 italic">-</span>'}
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
    <div class="bg-white rounded-3xl border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 class="font-display text-lg font-bold text-slate-900">Direktori Sekolah Binaan (Read-Only)</h2>
          <p class="text-xs text-slate-500 mt-0.5">Rekap guru terdaftar, partisipasi kehadiran KKG, dan sertifikat resmi terbit per satuan pendidikan.</p>
        </div>
        <div class="relative w-full sm:w-64">
          <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" aria-hidden="true"></i>
          <input type="text" id="pgw-school-search" value="${escapeHtml(schoolSearchQuery)}" oninput="window.filterPengawasSchools(this.value)" placeholder="Cari nama sekolah / NPSN..." class="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 text-slate-900 focus:outline-none focus:bg-white">
        </div>
      </div>

      <div class="overflow-x-auto rounded-2xl border border-slate-200">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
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
          <tbody class="divide-y divide-slate-100 bg-white">
            ${filteredSchools.length === 0 ? `
              <tr><td colspan="7" class="text-center py-8 text-slate-400">Tidak ada sekolah yang cocok dengan pencarian.</td></tr>
            ` : filteredSchools.map((s, idx) => `
              <tr class="hover:bg-slate-50">
                <td class="px-3 py-3 text-center text-slate-500 font-semibold">${idx + 1}</td>
                <td class="px-4 py-3">
                  <div class="font-semibold text-slate-900">${escapeHtml(s.nama)}</div>
                  <div class="flex flex-wrap gap-1.5 mt-0.5">
                    ${s.is_sekretariat ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">Sekretariat KKG</span>' : ''}
                    ${s.is_sekolah_penggerak ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold" style="background: var(--color-primary-light); color: var(--color-primary);">Sekolah Penggerak</span>' : ''}
                  </div>
                </td>
                <td class="px-3 py-3 font-mono text-slate-600">${escapeHtml(s.npsn || '-')}</td>
                <td class="px-4 py-3 text-slate-700">${escapeHtml(s.kepala_sekolah || '-')}</td>
                <td class="px-3 py-3 text-center font-bold text-slate-900">${s.guru_terdaftar || 0}</td>
                <td class="px-3 py-3 text-center font-semibold text-sky-700">${s.hadir_total || 0}</td>
                <td class="px-3 py-3 text-center font-semibold text-emerald-700">${s.sertifikat_total || 0}</td>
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

  if (!canSign) {
    return `
      <div class="bg-white rounded-3xl border border-slate-200 p-8 text-center">
        <i class="fas fa-lock text-2xl text-slate-400 mb-2" aria-hidden="true"></i>
        <p class="text-sm font-semibold text-slate-800">Pengaturan TTD &amp; PIN Pengawas bersifat pribadi</p>
        <p class="text-xs text-slate-500 mt-1">Hanya akun Pengawas Pembina atau Administrator yang dapat mengubah spesimen TTD dan PIN pengesahan Pengawas.</p>
      </div>
    `;
  }

  return `
    <div class="grid lg:grid-cols-2 gap-6">
      <!-- Identitas & PIN -->
      <form onsubmit="window.savePengawasSignerProfile(event)" class="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <div class="pb-3 border-b border-slate-100">
          <h2 class="font-display text-lg font-bold text-slate-900">Identitas Penandatangan &amp; PIN Pengesahan</h2>
          <p class="text-xs text-slate-500 mt-0.5">Digunakan otomatis pada setiap sertifikat digital yang disahkan Pengawas Pembina.</p>
        </div>

        <div>
          <label for="pgw-signer-nama" class="block text-xs font-bold text-slate-700 mb-1">Nama Lengkap &amp; Gelar *</label>
          <input type="text" id="pgw-signer-nama" required value="${escapeHtml(p.nama_gelar || org.pengawas_nama || '')}" placeholder="Contoh: Drs. H. Ahmad, M.Pd." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white">
        </div>
        <div>
          <label for="pgw-signer-nip" class="block text-xs font-bold text-slate-700 mb-1">NIP</label>
          <input type="text" id="pgw-signer-nip" value="${escapeHtml(p.nip || org.pengawas_nip || '')}" placeholder="19700101 199501 1 001" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white font-mono">
        </div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label for="pgw-signer-jabatan" class="block text-xs font-bold text-slate-700 mb-1">Jabatan</label>
            <input type="text" id="pgw-signer-jabatan" value="${escapeHtml(p.jabatan || 'Pengawas Pembina SD')}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white">
          </div>
          <div>
            <label for="pgw-signer-instansi" class="block text-xs font-bold text-slate-700 mb-1">Instansi</label>
            <input type="text" id="pgw-signer-instansi" value="${escapeHtml(p.instansi || org.pengawas_instansi || 'Pengawas Pembina SD')}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white">
          </div>
        </div>

        <div class="pt-2 border-t border-slate-100">
          <div class="flex items-center justify-between mb-1">
            <label for="pgw-signer-pin" class="block text-xs font-bold text-slate-700">PIN Pengesahan 6 Digit (Opsional / Ubah PIN)</label>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.has_pin ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
              ${p.has_pin ? 'PIN Aktif' : 'PIN Belum Diatur'}
            </span>
          </div>
          <input type="password" inputmode="numeric" maxlength="6" pattern="\\d{6}" id="pgw-signer-pin" placeholder="${p.has_pin ? 'Kosongkan jika tidak ingin mengubah PIN' : 'Masukkan 6 digit angka (contoh: 123456)'}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white font-mono tracking-widest">
          <p class="text-[11px] text-slate-500 mt-1">PIN ini diminta saat Anda mengesahkan sertifikat, baik dari Ruang Pengawas maupun dari tautan WhatsApp.</p>
        </div>

        <button type="submit" id="pgw-save-signer-btn" class="w-full py-2.5 rounded-xl text-white text-sm font-bold hover:opacity-90 cursor-pointer shadow-xs" style="background: var(--color-primary);">
          <i class="fas fa-save mr-1.5" aria-hidden="true"></i>Simpan Profil &amp; PIN Pengawas
        </button>
      </form>

      <!-- Unggah Spesimen TTD PNG -->
      <div class="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <div class="pb-3 border-b border-slate-100">
          <h2 class="font-display text-lg font-bold text-slate-900">Spesimen Tanda Tangan Digital (PNG)</h2>
          <p class="text-xs text-slate-500 mt-0.5">Unggah gambar tanda tangan berlatar belakang transparan (format PNG dengan alpha channel, maks. 512 KB).</p>
        </div>

        <div class="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center min-h-[170px] flex flex-col items-center justify-center">
          ${p.has_signature ? `
            <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold mb-2">
              <i class="fas fa-check-circle" aria-hidden="true"></i>
              <span>Spesimen TTD Pengawas sudah tersimpan aman di penyimpanan privat (R2)</span>
            </div>
            <p class="text-xs text-slate-500">Anda dapat menggantinya kapan saja dengan mengunggah berkas PNG transparan baru di bawah ini.</p>
          ` : `
            <i class="fas fa-signature text-3xl text-slate-300 mb-2" aria-hidden="true"></i>
            <p class="text-sm font-semibold text-slate-700">Belum ada spesimen TTD tersimpan</p>
            <p class="text-xs text-slate-500 mt-1">Sertifikat tetap bisa terbit dengan lencana TTE terverifikasi, atau unggah PNG transparan untuk menampilkan goresan TTD.</p>
          `}
        </div>

        <label class="block">
          <span class="sr-only">Pilih file PNG tanda tangan transparan</span>
          <input type="file" id="pgw-ttd-file" accept="image/png" onchange="window.uploadPengawasSignatureAsset(this)" class="block w-full text-xs text-slate-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-800 hover:file:bg-slate-200 cursor-pointer">
        </label>
        <p class="text-[11px] text-slate-500"><i class="fas fa-shield-halved mr-1" aria-hidden="true"></i>Berkas TTD disimpan di ruang privat terenkripsi akses dan hanya dirender pada sertifikat resmi yang telah Anda sahkan.</p>
      </div>
    </div>
  `;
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
    <div class="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
      <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider" style="color: var(--color-primary);">Pengesahan Sertifikat Resmi</span>
          <h3 class="font-display text-lg font-bold text-slate-900 mt-0.5">${escapeHtml(k.nama_kegiatan)}</h3>
          <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(formatDate(k.tanggal) || k.tanggal)} · ${k.alokasi_jp} JP · ${k.hadir_count} hadir (${k.ready_reflection_count} siap terbit)</p>
        </div>
        <button type="button" id="pgw-sign-close" aria-label="Tutup modal pengesahan" class="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
      </div>

      <form id="pgw-sign-form" class="space-y-3.5">
        <div>
          <label for="pgw-sign-nama" class="block text-xs font-bold text-slate-700 mb-1">Nama Pengawas Pembina *</label>
          <input type="text" id="pgw-sign-nama" required value="${escapeHtml(defaultNama)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900">
        </div>
        <div>
          <label for="pgw-sign-nip" class="block text-xs font-bold text-slate-700 mb-1">NIP</label>
          <input type="text" id="pgw-sign-nip" value="${escapeHtml(defaultNip)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 font-mono">
        </div>
        ${needsPin ? `
          <div>
            <label for="pgw-sign-pin" class="block text-xs font-bold text-slate-700 mb-1">PIN Pengesahan 6 Digit *</label>
            <input type="password" inputmode="numeric" maxlength="6" pattern="\\d{6}" id="pgw-sign-pin" required placeholder="Masukkan 6 digit PIN Anda" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 font-mono tracking-widest">
          </div>
        ` : ''}
        <div class="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
          Dengan menekan tombol sahkan, tanda tangan kriptografi HMAC-SHA256 akan dibubuhkan dan seluruh sertifikat peserta yang memenuhi syarat akan langsung terbit resmi.
        </div>
        <div class="flex items-center justify-end gap-2 pt-2">
          <button type="button" id="pgw-sign-cancel" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer">Batal</button>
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
  const note = await promptDialog('Tuliskan catatan revisi untuk pengurus KKG (minimal 5 karakter):', {
    title: 'Minta Revisi Pengesahan',
    placeholder: 'Contoh: Mohon lengkapi struktur materi dan alokasi JP terlebih dahulu.',
    confirmText: 'Kirim Revisi',
  });
  if (!note) return;
  const trimmed = String(note).trim();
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

window.uploadPengawasSignatureAsset = async function uploadPengawasSignatureAsset(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  if (file.type !== 'image/png') {
    showToast('Harus berupa file gambar PNG berlatar transparan.', 'warning');
    inputEl.value = '';
    return;
  }
  if (file.size > 512 * 1024) {
    showToast('Ukuran file PNG maksimal 512 KB.', 'warning');
    inputEl.value = '';
    return;
  }
  try {
    const fd = new FormData();
    fd.append('kind', 'signature');
    fd.append('file', file);
    const res = await apiFetch('/sertifikat/signers/pengawas/asset', { method: 'POST', body: fd });
    const json = await res.json();
    if (!res.ok || !json?.success) {
      throw new Error(json?.error?.message || 'Gagal mengunggah TTD PNG.');
    }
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
    <div class="bg-white rounded-3xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
      <div class="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-100">
        <div>
          <span class="text-xs font-semibold" style="color: var(--color-primary);">Supervisi Sekolah · ${escapeHtml(monthLabel)}</span>
          <h3 class="font-display text-xl font-bold text-slate-900 mt-0.5">${escapeHtml(school.nama)}</h3>
          <p class="text-xs text-slate-500 mt-0.5">NPSN: ${escapeHtml(school.npsn || '-')} · ${escapeHtml(formatParticipation(school))} · Total <strong>${school.total_all || 0} proses AI</strong></p>
        </div>
        <button type="button" id="pgw-detail-close" aria-label="Tutup rincian sekolah" class="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
      </div>

      ${teachers.length === 0 ? `
        <div class="py-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200">
          <p class="text-sm font-semibold text-slate-700">Belum ada guru aktif menggunakan AI pada periode ini</p>
          <p class="text-xs text-slate-500 mt-1">Sekolah ini dapat menjadi prioritas pendampingan saat kunjungan supervisi.</p>
        </div>
      ` : `
        <div class="overflow-x-auto rounded-2xl border border-slate-200">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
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
            <tbody class="divide-y divide-slate-100 bg-white">
              ${teachers.map((t, idx) => `
                <tr class="hover:bg-slate-50">
                  <td class="px-3 py-2.5 text-center text-slate-500 font-semibold">${idx + 1}</td>
                  <td class="px-3.5 py-2.5 font-semibold text-slate-900">${escapeHtml(t.nama)}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_cp || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_rpp || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_asesmen || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_program || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_slide || 0}</td>
                  <td class="px-2.5 py-2.5 text-center">${t.total_tts || 0}</td>
                  <td class="px-3 py-2.5 text-center font-extrabold text-slate-900">${t.total_all || 0}</td>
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
