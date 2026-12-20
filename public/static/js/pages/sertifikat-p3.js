import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHtml, showToast, confirm, promptDialog, sanitizeCsvCell } from '../utils.js';
import { renderEmptyState } from '../ui-load-state.js';

let cachedSummary = {
  issued: [],
  pending: [],
  total_jp: 0,
  total_certificates: 0,
  pending_count: 0,
  years: [],
};
let activeMainTab = 'issued'; // 'issued' | 'pending' | 'manage'
let activeManageSubTab = 'recap'; // 'recap' | 'manual' | 'series'
let filterState = { search: '', year: '', role: '' };
let cachedKegiatanOptions = [];
let cachedRecapData = null;

function getEffectiveRole() {
  return String(state.user?.role_extended || state.user?.role_label || state.user?.role || '').toLowerCase();
}

export function canAccessCertManage() {
  return ['super_admin', 'admin', 'operator', 'ketua_kkg', 'pengawas'].includes(getEffectiveRole());
}

function canIssueManualUi() {
  return ['super_admin', 'admin', 'pengawas'].includes(getEffectiveRole());
}

function canRevokeCertUi() {
  return ['super_admin', 'admin', 'pengawas'].includes(getEffectiveRole());
}

function canCreateSeriesUi() {
  return ['super_admin', 'admin', 'ketua_kkg', 'operator'].includes(getEffectiveRole());
}

function canIssueSeriesUi() {
  return ['super_admin', 'admin', 'pengawas'].includes(getEffectiveRole());
}

function formatDateShort(dateStr) {
  if (!dateStr) return '-';
  try {
    const raw = String(dateStr).trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00`) : new Date(raw);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (_) {
    return String(dateStr);
  }
}

export function setPortfolioSummaryData(summary) {
  cachedSummary = {
    issued: Array.isArray(summary?.issued) ? summary.issued : [],
    pending: Array.isArray(summary?.pending) ? summary.pending : [],
    total_jp: Number(summary?.total_jp || 0),
    total_certificates: Number(summary?.total_certificates || 0),
    pending_count: Number(summary?.pending_count || 0),
    years: Array.isArray(summary?.years) ? summary.years : [],
  };
}

export function renderPortfolioTabsShell(renderCardFn) {
  window.__renderSertifikatCardFn = renderCardFn;
  const isManager = canAccessCertManage();

  return `
    <!-- KPI Ringkasan Portofolio PMM / E-Kinerja -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
      <div class="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700 shadow-xs flex items-center gap-3.5">
        <div class="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 flex items-center justify-center text-lg shrink-0">
          <i class="fas fa-award"></i>
        </div>
        <div>
          <span class="text-xs font-medium text-slate-500 dark:text-slate-400 block">Sertifikat Resmi Terbit</span>
          <strong class="text-2xl font-extrabold text-slate-900 dark:text-white">${cachedSummary.total_certificates}</strong>
        </div>
      </div>

      <div class="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700 shadow-xs flex items-center gap-3.5">
        <div class="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/40 text-teal-600 flex items-center justify-center text-lg shrink-0">
          <i class="fas fa-clock"></i>
        </div>
        <div>
          <span class="text-xs font-medium text-slate-500 dark:text-slate-400 block">Total JP Terakumulasi</span>
          <strong class="text-2xl font-extrabold text-teal-700 dark:text-teal-300">${cachedSummary.total_jp} <span class="text-sm font-semibold">JP</span></strong>
        </div>
      </div>

      <div class="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700 shadow-xs flex items-center gap-3.5">
        <div class="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 flex items-center justify-center text-lg shrink-0">
          <i class="fas fa-hourglass-half"></i>
        </div>
        <div>
          <span class="text-xs font-medium text-slate-500 dark:text-slate-400 block">Menunggu Penerbitan</span>
          <strong class="text-2xl font-extrabold text-indigo-700 dark:text-indigo-300">${cachedSummary.pending_count}</strong>
        </div>
      </div>
    </div>

    <!-- Navigation Tabs -->
    <div class="flex flex-wrap items-center gap-2 mb-6 border-b border-slate-200 dark:border-slate-700 pb-3" role="tablist">
      <button type="button" data-cert-tab="issued" onclick="window.switchSertifikatTab('issued')" class="cert-main-tab px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 ${activeMainTab === 'issued' ? 'bg-teal-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}">
        <i class="fas fa-certificate"></i>
        <span>Sertifikat Terbit</span>
        <span class="px-2 py-0.5 rounded-full text-[11px] bg-black/10">${cachedSummary.total_certificates}</span>
      </button>

      <button type="button" data-cert-tab="pending" onclick="window.switchSertifikatTab('pending')" class="cert-main-tab px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 ${activeMainTab === 'pending' ? 'bg-teal-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}">
        <i class="fas fa-list-check"></i>
        <span>Menunggu Penerbitan</span>
        <span class="px-2 py-0.5 rounded-full text-[11px] bg-black/10">${cachedSummary.pending_count}</span>
      </button>

      ${isManager ? `
        <button type="button" data-cert-tab="manage" onclick="window.switchSertifikatTab('manage')" class="cert-main-tab px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 ${activeMainTab === 'manage' ? 'bg-teal-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'}">
          <i class="fas fa-sliders"></i>
          <span>Kelola & Rekap (Pengurus)</span>
        </button>
      ` : ''}
    </div>

    <!-- Tab Body Container -->
    <div id="sertifikat-tab-body">
      ${renderActiveTabHtml()}
    </div>
  `;
}

function renderActiveTabHtml() {
  if (activeMainTab === 'pending') return renderPendingTabHtml();
  if (activeMainTab === 'manage' && canAccessCertManage()) return renderManageTabShellHtml();
  return renderIssuedTabHtml();
}

function renderIssuedTabHtml() {
  const renderCard = window.__renderSertifikatCardFn;
  const search = filterState.search.trim().toLowerCase();
  const year = filterState.year;
  const role = filterState.role;

  const filtered = cachedSummary.issued.filter((s) => {
    if (year && !String(s.tanggal || '').startsWith(year)) return false;
    if (role && String(s.recipient_role || 'PESERTA AKTIF').toUpperCase() !== role) return false;
    if (search) {
      const hay = `${s.nama_kegiatan || ''} ${s.nomor_sertifikat || ''} ${s.recipient_role || ''} ${s.tempat || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const filteredJp = filtered.reduce((acc, s) => acc + Math.max(1, Math.round(Number(s.alokasi_jp) || 4)), 0);

  return `
    <!-- Filter Bar -->
    <div class="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-700 mb-6 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
      <div class="flex flex-col sm:flex-row gap-2.5 flex-1">
        <div class="relative flex-1">
          <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
          <input type="text" id="cert-filter-search" value="${escapeHtml(filterState.search)}" oninput="window.updateCertFilters()" placeholder="Cari judul kegiatan atau nomor sertifikat..." class="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500">
        </div>
        <select id="cert-filter-year" onchange="window.updateCertFilters()" class="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
          <option value="">Semua Tahun</option>
          ${cachedSummary.years.map((y) => `<option value="${escapeHtml(y)}" ${year === y ? 'selected' : ''}>Tahun ${escapeHtml(y)}</option>`).join('')}
        </select>
        <select id="cert-filter-role" onchange="window.updateCertFilters()" class="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
          <option value="">Semua Peran</option>
          <option value="PESERTA AKTIF" ${role === 'PESERTA AKTIF' ? 'selected' : ''}>Peserta Aktif</option>
          <option value="NARASUMBER" ${role === 'NARASUMBER' ? 'selected' : ''}>Narasumber</option>
          <option value="FASILITATOR" ${role === 'FASILITATOR' ? 'selected' : ''}>Fasilitator</option>
          <option value="MODERATOR" ${role === 'MODERATOR' ? 'selected' : ''}>Moderator</option>
          <option value="PANITIA" ${role === 'PANITIA' ? 'selected' : ''}>Panitia</option>
        </select>
      </div>
      <div class="text-xs text-slate-500 dark:text-slate-400 font-medium shrink-0">
        Menampilkan <strong class="text-slate-800 dark:text-white">${filtered.length}</strong> sertifikat (<strong class="text-teal-600 dark:text-teal-400">${filteredJp} JP</strong>)
      </div>
    </div>

    ${filtered.length > 0 && typeof renderCard === 'function' ? `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        ${filtered.map((s) => renderCard(s)).join('')}
      </div>
    ` : renderEmptyState(
      cachedSummary.issued.length > 0 ? 'Tidak ada sertifikat sesuai filter' : 'Belum ada sertifikat terbit',
      cachedSummary.issued.length > 0
        ? 'Coba ubah kata kunci pencarian, tahun, atau filter peran.'
        : 'Sertifikat akan terbit otomatis setelah Anda menghadiri kegiatan KKG, mengisi mikro-refleksi pembelajaran, serta disahkan oleh Ketua KKG dan Pengawas Pembina.'
    )}
  `;
}

function renderPendingTabHtml() {
  if (!cachedSummary.pending.length) {
    return renderEmptyState(
      'Tidak ada sertifikat tertunda',
      'Semua kegiatan yang Anda hadiri telah selesai diproses atau Anda belum mencatat kehadiran pada kegiatan baru.'
    );
  }

  const badge = (ok, label) => ok
    ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"><i class="fas fa-check-circle"></i>${escapeHtml(label)}</span>`
    : `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800"><i class="fas fa-clock"></i>${escapeHtml(label)}</span>`;

  return `
    <div class="space-y-4">
      ${cachedSummary.pending.map((p) => {
        const nextDesc = p.next_step === 'isi_refleksi'
          ? 'Langkah berikutnya: lengkapi 3 butir mikro-refleksi pembelajaran.'
          : p.next_step === 'menunggu_ketua'
            ? 'Refleksi lengkap — menunggu penandatanganan Ketua KKG.'
            : p.next_step === 'menunggu_pengawas'
              ? 'TTD Ketua selesai — menunggu pengesahan Pengawas Pembina.'
              : 'Seluruh syarat lengkap — sedang menunggu sinkronisasi penerbitan.';
        return `
          <div class="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div class="space-y-2 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="font-bold text-slate-900 dark:text-white text-base">${escapeHtml(p.nama_kegiatan)}</h3>
                <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-500/20 dark:border-teal-800">${Number(p.alokasi_jp)} JP</span>
              </div>
              <div class="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-3">
                <span><i class="fas fa-calendar mr-1"></i>${escapeHtml(formatDateShort(p.tanggal))}</span>
                ${p.tempat ? `<span><i class="fas fa-map-marker-alt mr-1"></i>${escapeHtml(p.tempat)}</span>` : ''}
              </div>
              <div class="flex flex-wrap gap-2 pt-1">
                ${badge(p.has_attended, 'Hadir')}
                ${badge(p.has_reflection, 'Mikro-Refleksi')}
                ${badge(p.has_ketua_sign, 'TTD Ketua KKG')}
                ${badge(p.has_pengawas_sign, 'Sah Pengawas')}
              </div>
              <p class="text-xs text-slate-600 dark:text-slate-300">${escapeHtml(nextDesc)}</p>
            </div>
            <div class="shrink-0 flex items-center gap-2">
              ${!p.has_reflection ? `
                <button type="button" data-pending-kegiatan-id="${Number(p.kegiatan_id)}" onclick="window.openPendingRefleksiFromPortfolio(this)" class="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm transition flex items-center gap-1.5">
                  <i class="fas fa-pen-to-square"></i>
                  <span>Isi Refleksi Sekarang</span>
                </button>
              ` : `
                <span class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold">
                  <i class="fas fa-hourglass-half mr-1"></i>Menunggu Pengesahan
                </span>
              `}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderManageTabShellHtml() {
  return `
    <div class="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200/80 dark:border-slate-700 shadow-sm overflow-hidden">
      <div class="px-5 py-4 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2">
        <button type="button" onclick="window.switchCertManageSubTab('recap')" class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${activeManageSubTab === 'recap' ? 'bg-teal-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}">
          <i class="fas fa-table-list mr-1.5"></i>Rekap per Kegiatan & Revoke
        </button>
        ${canIssueManualUi() ? `
          <button type="button" onclick="window.switchCertManageSubTab('manual')" class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${activeManageSubTab === 'manual' ? 'bg-teal-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}">
            <i class="fas fa-user-plus mr-1.5"></i>Terbitkan Manual / Bulk (Narasumber & Tamu)
          </button>
        ` : ''}
        <button type="button" onclick="window.switchCertManageSubTab('series')" class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${activeManageSubTab === 'series' ? 'bg-teal-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}">
          <i class="fas fa-layer-group mr-1.5"></i>Program Seri (32 JP / Semester)
        </button>
      </div>
      <div id="cert-manage-subbody" class="p-5 sm:p-6">
        <div class="py-10 text-center text-slate-400 text-sm">
          <i class="fas fa-spinner fa-spin mr-2"></i>Memuat panel manajemen sertifikat...
        </div>
      </div>
    </div>
  `;
}

async function ensureKegiatanOptions() {
  if (cachedKegiatanOptions.length > 0) return cachedKegiatanOptions;
  try {
    const res = await api('/absensi/kegiatan');
    cachedKegiatanOptions = res.data || [];
  } catch (_) {
    cachedKegiatanOptions = [];
  }
  return cachedKegiatanOptions;
}

async function loadManageSubTabContent() {
  const container = document.getElementById('cert-manage-subbody');
  if (!container) return;

  if (activeManageSubTab === 'recap') {
    const kegiatan = await ensureKegiatanOptions();
    if (!kegiatan.length) {
      container.innerHTML = renderEmptyState('Belum ada kegiatan', 'Buat kegiatan presensi terlebih dahulu untuk melihat rekap sertifikat.');
      return;
    }
    container.innerHTML = `
      <div class="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-5">
        <div class="flex-1 max-w-xl">
          <label class="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Pilih Kegiatan KKG</label>
          <select id="cert-recap-kegiatan-select" onchange="window.loadCertRecapTable(this.value)" class="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
            ${kegiatan.map((k) => `<option value="${Number(k.id)}">${escapeHtml(k.nama_kegiatan)} (${escapeHtml(formatDateShort(k.tanggal))} · ${Number(k.alokasi_jp || 4)} JP)</option>`).join('')}
          </select>
        </div>
        <div class="flex items-center gap-2 pt-4 sm:pt-5">
          <button type="button" onclick="window.exportCertRecapCsv()" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5">
            <i class="fas fa-file-csv"></i>
            <span>Export Rekap CSV</span>
          </button>
        </div>
      </div>
      <div id="cert-recap-table-wrap"></div>
    `;
    await window.loadCertRecapTable(kegiatan[0].id);
    return;
  }

  if (activeManageSubTab === 'manual') {
    await renderManualBulkSubTab(container);
    return;
  }

  if (activeManageSubTab === 'series') {
    await renderSeriesSubTab(container);
  }
}

window.loadCertRecapTable = async function (kegiatanId) {
  const wrap = document.getElementById('cert-recap-table-wrap');
  if (!wrap || !kegiatanId) return;
  wrap.innerHTML = `<div class="py-8 text-center text-xs text-slate-400"><i class="fas fa-spinner fa-spin mr-1"></i>Memuat rekap peserta...</div>`;

  try {
    const res = await api(`/sertifikat/admin/recap/${Number(kegiatanId)}`);
    const data = res.data;
    cachedRecapData = data;
    const stats = data.stats || {};
    const items = data.items || [];
    const allowRevoke = canRevokeCertUi();

    const statusBadge = (st) => {
      if (st === 'terbit') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">Terbit</span>`;
      if (st === 'revoked') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">Dicabut</span>`;
      if (st === 'menunggu_pengesahan') return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700">Menunggu TTD</span>`;
      return `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Belum Refleksi</span>`;
    };

    wrap.innerHTML = `
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5 text-center">
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
          <div class="text-[10px] uppercase text-slate-400 font-bold">Total Hadir</div>
          <div class="text-lg font-extrabold text-slate-800 dark:text-white">${stats.total_hadir || 0}</div>
        </div>
        <div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
          <div class="text-[10px] uppercase text-emerald-700 font-bold">Terbit Sah</div>
          <div class="text-lg font-extrabold text-emerald-700 dark:text-emerald-300">${stats.terbit || 0}</div>
        </div>
        <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
          <div class="text-[10px] uppercase text-amber-700 font-bold">Menunggu TTD</div>
          <div class="text-lg font-extrabold text-amber-700 dark:text-amber-300">${stats.menunggu_pengesahan || 0}</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700">
          <div class="text-[10px] uppercase text-slate-500 font-bold">Belum Refleksi</div>
          <div class="text-lg font-extrabold text-slate-700 dark:text-slate-300">${stats.belum_refleksi || 0}</div>
        </div>
        <div class="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
          <div class="text-[10px] uppercase text-rose-700 font-bold">Dicabut</div>
          <div class="text-lg font-extrabold text-rose-700 dark:text-rose-300">${stats.revoked || 0}</div>
        </div>
      </div>

      ${items.length === 0 ? `<p class="text-center text-xs text-slate-400 py-8">Belum ada peserta hadir pada kegiatan ini.</p>` : `
        <div class="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-2xl">
          <table class="w-full text-xs">
            <thead>
              <tr class="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 text-left">
                <th class="px-3 py-2.5">Peserta</th>
                <th class="px-3 py-2.5">Unit Kerja</th>
                <th class="px-3 py-2.5">Nomor Sertifikat</th>
                <th class="px-3 py-2.5">Status</th>
                <th class="px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 dark:divide-slate-700">
              ${items.map((item) => `
                <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-700/30">
                  <td class="px-3 py-2.5">
                    <div class="font-bold text-slate-800 dark:text-slate-100">${escapeHtml(item.nama_guru)}</div>
                    <div class="text-[10px] font-mono text-slate-400">${escapeHtml(item.nip)}</div>
                  </td>
                  <td class="px-3 py-2.5 text-slate-600 dark:text-slate-300">${escapeHtml(item.sekolah)}</td>
                  <td class="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-200">${escapeHtml(item.nomor_sertifikat)}</td>
                  <td class="px-3 py-2.5">
                    ${statusBadge(item.status)}
                    ${item.revoked_reason ? `<div class="text-[10px] text-rose-500 mt-0.5 max-w-[180px] truncate" title="${escapeHtml(item.revoked_reason)}">${escapeHtml(item.revoked_reason)}</div>` : ''}
                  </td>
                  <td class="px-3 py-2.5 text-right whitespace-nowrap">
                    ${item.status === 'terbit' && item.token_hash ? `
                      <button type="button" data-cert-action="preview" data-cert-token="${escapeHtml(item.token_hash)}" onclick="window.handleCertAction(this)" class="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg font-semibold mr-1">Lihat</button>
                    ` : ''}
                    ${allowRevoke && item.status === 'terbit' && item.sertifikat_id ? `
                      <button type="button" data-revoke-id="${Number(item.sertifikat_id)}" data-revoke-source="presensi" data-revoke-nomor="${escapeHtml(item.nomor_sertifikat)}" onclick="window.revokeCertFromUi(this)" class="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg font-semibold">Cabut</button>
                    ` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    `;
  } catch (e) {
    wrap.innerHTML = `<p class="text-xs text-rose-600 py-4">${escapeHtml(e.message || 'Gagal memuat rekap sertifikat')}</p>`;
  }
};

window.exportCertRecapCsv = function () {
  if (!cachedRecapData?.items?.length) {
    showToast('Tidak ada data rekap untuk diekspor.', 'warning');
    return;
  }
  const headers = ['Nama', 'NIP', 'Unit Kerja', 'Peran', 'Nomor Sertifikat', 'Status', 'Alasan Pencabutan'];
  const rows = cachedRecapData.items.map((item) => [
    item.nama_guru,
    item.nip,
    item.sekolah,
    item.recipient_role,
    item.nomor_sertifikat,
    item.status,
    item.revoked_reason || '',
  ].map((cell) => sanitizeCsvCell(String(cell ?? ''))).join(','));

  const csv = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rekap_sertifikat_kegiatan_${cachedRecapData.kegiatan?.id || 'export'}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast('Rekap sertifikat CSV berhasil diunduh!', 'success');
};

window.revokeCertFromUi = async function (btn) {
  const id = Number(btn?.dataset?.revokeId);
  const source = btn?.dataset?.revokeSource || 'presensi';
  const nomor = btn?.dataset?.revokeNomor || '';
  if (!id) return;

  const result = await promptDialog({
    title: 'Konfirmasi Pencabutan Sertifikat',
    message: `Cabut sertifikat nomor ${nomor}? Setelah dicabut, verifikasi QR akan menampilkan status DICABUT secara permanen.`,
    confirmText: 'Cabut Sertifikat',
    danger: true,
    fields: [
      {
        name: 'reason',
        label: 'Alasan resmi pencabutan (minimal 5 karakter)',
        type: 'textarea',
        rows: 3,
        placeholder: 'Contoh: Kesalahan penulisan nama peserta / diterbitkan ganda',
        required: true,
        minLength: 5,
      }
    ]
  });
  if (!result || !result.reason || result.reason.trim().length < 5) return;
  const reason = result.reason.trim();

  try {
    await api(`/sertifikat/${id}/revoke`, {
      method: 'POST',
      body: { source, reason: reason.trim() },
    });
    showToast('Sertifikat berhasil dicabut secara resmi.', 'success');
    if (activeManageSubTab === 'recap') {
      const sel = document.getElementById('cert-recap-kegiatan-select');
      if (sel?.value) await window.loadCertRecapTable(sel.value);
    } else if (activeManageSubTab === 'manual') {
      await loadManageSubTabContent();
    }
  } catch (e) {
    showToast(e.message || 'Gagal mencabut sertifikat', 'error');
  }
};

async function renderManualBulkSubTab(container) {
  let manualList = [];
  try {
    const res = await api('/sertifikat/admin/manual');
    manualList = res.data || [];
  } catch (_) {}

  const allowRevoke = canRevokeCertUi();
  const today = new Date().toISOString().slice(0, 10);

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Form Penerbitan Manual / Bulk -->
      <form onsubmit="window.submitManualBulkCert(event)" class="space-y-3.5 bg-slate-50 dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
        <div>
          <h4 class="font-bold text-slate-800 dark:text-white text-sm">Terbitkan Sertifikat Manual / Massal</h4>
          <p class="text-[11px] text-slate-500 mt-0.5">Untuk Narasumber, Fasilitator, Moderator, Panitia, atau Guru Tamu lintas gugus.</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Judul Kegiatan *</label>
            <input type="text" name="judul_kegiatan" required placeholder="Contoh: Workshop Deep Learning Kurikulum Merdeka" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tanggal Pelaksanaan *</label>
            <input type="date" name="tanggal_mulai" required value="${today}" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Alokasi JP *</label>
            <input type="number" name="alokasi_jp" required min="1" max="120" value="4" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Peran Default</label>
            <select name="default_role" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
              <option value="NARASUMBER">NARASUMBER</option>
              <option value="FASILITATOR">FASILITATOR</option>
              <option value="MODERATOR">MODERATOR</option>
              <option value="PANITIA">PANITIA</option>
              <option value="PESERTA AKTIF">PESERTA AKTIF</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tema Piagam</label>
            <select name="cert_theme" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
              <option value="classic_navy">Klasik Navy (Dinas)</option>
              <option value="merdeka_teal">Kurikulum Merdeka (Teal)</option>
              <option value="modern_charcoal">Minimalis Modern</option>
            </select>
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tempat / Lokasi</label>
            <input type="text" name="tempat" placeholder="Contoh: SDN 1 Binaan / Aula KKG" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Daftar Penerima (1 baris = 1 orang: <code>Nama | NIP | Unit Kerja | Peran</code>) *</label>
            <textarea name="recipients_bulk" required rows="5" placeholder="Dr. Ahmad Fauzi, M.Pd | 197501012000011001 | Dinas Pendidikan | NARASUMBER&#10;Siti Aminah, S.Pd | 198602022011012003 | SDN 1 Binaan | MODERATOR" class="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white"></textarea>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">PIN Pengesahan Pengawas 6-Digit (Wajib bagi Admin; Pengawas isi jika PIN aktif)</label>
            <input type="password" name="pin" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" placeholder="•••••• (wajib 6 digit PIN Pengawas aktif)" autocomplete="one-time-code" class="w-full px-3 py-2 text-xs font-mono tracking-widest rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">PIN Pengesahan Ketua KKG 6-Digit (Wajib jika PIN Ketua aktif)</label>
            <input type="password" name="ketua_pin" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" placeholder="•••••• (isi jika PIN Ketua KKG aktif)" autocomplete="one-time-code" class="w-full px-3 py-2 text-xs font-mono tracking-widest rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          </div>
        </div>

        <button type="submit" class="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-sm transition">
          <i class="fas fa-paper-plane mr-1.5"></i>Terbitkan Sertifikat Sekarang
        </button>
      </form>

      <!-- Riwayat Sertifikat Manual / Bulk / Seri -->
      <div class="space-y-3">
        <h4 class="font-bold text-slate-800 dark:text-white text-sm">Riwayat Sertifikat Manual, Bulk & Seri (${manualList.length})</h4>
        <div class="max-h-[440px] overflow-y-auto space-y-2.5 pr-1">
          ${manualList.length === 0 ? `<p class="text-xs text-slate-400 py-6 text-center">Belum ada sertifikat manual atau seri yang diterbitkan.</p>` : manualList.map((m) => `
            <div class="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 mb-1">
                  <span class="font-mono text-[10px] font-bold text-teal-700 dark:text-teal-300">${escapeHtml(m.nomor_sertifikat)}</span>
                  <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">${escapeHtml(m.recipient_role)}</span>
                  <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${m.status === 'revoked' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${m.status === 'revoked' ? 'Dicabut' : m.source_type}</span>
                </div>
                <div class="font-bold text-xs text-slate-800 dark:text-white truncate">${escapeHtml(m.recipient_name)}</div>
                <div class="text-[11px] text-slate-500 truncate">${escapeHtml(m.judul_kegiatan)} · ${Number(m.alokasi_jp)} JP</div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${m.status === 'terbit' ? `
                  <button type="button" data-cert-action="preview" data-cert-token="${escapeHtml(m.token_hash)}" onclick="window.handleCertAction(this)" class="px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg text-[11px] font-bold">Lihat</button>
                  ${allowRevoke ? `<button type="button" data-revoke-id="${Number(m.id)}" data-revoke-source="manual" data-revoke-nomor="${escapeHtml(m.nomor_sertifikat)}" onclick="window.revokeCertFromUi(this)" class="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-[11px] font-semibold">Cabut</button>` : ''}
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

window.submitManualBulkCert = async function (e) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  if (btn?.disabled) return;

  const defaultRole = form.default_role.value || 'NARASUMBER';
  const lines = String(form.recipients_bulk.value || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    showToast('Masukkan minimal 1 penerima.', 'warning');
    return;
  }

  const recipients = lines.map((line) => {
    const parts = line.split('|').map((s) => s.trim());
    return {
      recipient_name: parts[0] || '',
      recipient_nip: parts[1] || '',
      recipient_school: parts[2] || '',
      recipient_role: (parts[3] || defaultRole).toUpperCase(),
    };
  });

  const ok = await confirm(`Terbitkan ${recipients.length} sertifikat resmi secara langsung dengan nomor registrasi otomatis?`, 'Konfirmasi Penerbitan Sertifikat');
  if (!ok) return;

  if (btn) btn.disabled = true;
  try {
    const endpoint = recipients.length === 1 ? '/sertifikat/manual' : '/sertifikat/bulk';
    const pinVal = String(form.pin?.value || '').trim();
    const ketuaPinVal = String(form.ketua_pin?.value || '').trim();
    const payload = {
      judul_kegiatan: form.judul_kegiatan.value.trim(),
      tanggal_mulai: form.tanggal_mulai.value,
      alokasi_jp: Number(form.alokasi_jp.value) || 4,
      cert_theme: form.cert_theme.value,
      tempat: form.tempat.value.trim(),
      ...(pinVal ? { pin: pinVal } : {}),
      ...(ketuaPinVal ? { ketua_pin: ketuaPinVal } : {}),
      ...(recipients.length === 1 ? recipients[0] : { recipients }),
    };
    const res = await api(endpoint, { method: 'POST', body: payload });
    showToast(res.message || 'Sertifikat berhasil diterbitkan!', 'success');
    await loadManageSubTabContent();
  } catch (err) {
    showToast(err.message || 'Gagal menerbitkan sertifikat manual', 'error');
    if (btn) btn.disabled = false;
  }
};

async function renderSeriesSubTab(container) {
  const [kegiatan, programsRes] = await Promise.all([
    ensureKegiatanOptions(),
    api('/sertifikat/programs').catch(() => ({ data: [] })),
  ]);
  const programs = programsRes.data || [];

  container.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Form Buat Program Seri (32 JP / Semester) -->
      ${canCreateSeriesUi() ? `
        <form onsubmit="window.submitCreateProgramSeri(event)" class="space-y-3.5 bg-slate-50 dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div>
            <h4 class="font-bold text-slate-800 dark:text-white text-sm">Buat Program Seri Multi-Pertemuan (32 JP)</h4>
            <p class="text-[11px] text-slate-500 mt-0.5">Gabungkan beberapa pertemuan KKG (mis. 8×4 JP = 32 JP) dengan ambang batas kehadiran otomatis.</p>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Nama Program Seri *</label>
            <input type="text" name="nama_program" required placeholder="Contoh: Program PKB KKG Semester Ganjil 2026/2027 (32 JP)" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Minimal Kehadiran (%)</label>
              <input type="number" name="min_attendance_pct" min="1" max="100" value="75" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
            </div>
            <div>
              <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tema Piagam</label>
              <select name="cert_theme" class="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                <option value="classic_navy">Klasik Navy</option>
                <option value="merdeka_teal">Kurikulum Merdeka</option>
                <option value="modern_charcoal">Minimalis Modern</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Pilih Minimal 2 Pertemuan KKG *</label>
            <div class="max-h-44 overflow-y-auto space-y-1.5 p-2.5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
              ${kegiatan.length < 2 ? `<p class="text-xs text-slate-400">Minimal diperlukan 2 kegiatan presensi.</p>` : kegiatan.map((k) => `
                <label class="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer py-1">
                  <input type="checkbox" name="kegiatan_ids" value="${Number(k.id)}" class="rounded text-indigo-600">
                  <span class="truncate flex-1">${escapeHtml(k.nama_kegiatan)}</span>
                  <span class="text-[10px] font-mono text-slate-400 shrink-0">${escapeHtml(formatDateShort(k.tanggal))} · ${Number(k.alokasi_jp || 4)} JP</span>
                </label>
              `).join('')}
            </div>
          </div>
          <button type="submit" class="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm transition">
            <i class="fas fa-plus-circle mr-1.5"></i>Buat Program Seri
          </button>
        </form>
      ` : ''}

      <!-- Daftar Program Seri & Hitung Kelayakan -->
      <div class="space-y-3">
        <h4 class="font-bold text-slate-800 dark:text-white text-sm">Daftar Program Seri (${programs.length})</h4>
        <div class="space-y-2.5">
          ${programs.length === 0 ? `<p class="text-xs text-slate-400 py-6 text-center">Belum ada program seri yang dibuat.</p>` : programs.map((p) => `
            <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <div class="font-bold text-xs text-slate-900 dark:text-white">${escapeHtml(p.nama_program)}</div>
                  <div class="text-[11px] text-slate-500 mt-0.5">${Number(p.total_sessions)} pertemuan · Total ${Number(p.total_jp)} JP · Syarat ≥ ${Number(p.min_attendance_pct)}% hadir</div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${p.issued_count > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
                  ${Number(p.issued_count)} terbit
                </span>
              </div>
              <div class="flex flex-wrap gap-2 pt-1">
                <button type="button" onclick="window.previewProgramSeri(${Number(p.id)})" class="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100">
                  <i class="fas fa-users-viewfinder mr-1"></i>Cek Kelayakan Peserta
                </button>
                ${canIssueSeriesUi() ? `
                  <button type="button" onclick="window.issueProgramSeri(${Number(p.id)})" class="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold">
                    <i class="fas fa-award mr-1"></i>Terbitkan Sertifikat Seri
                  </button>
                ` : ''}
              </div>
            </div>
          `).join('')}
        </div>
        <div id="cert-series-preview-box"></div>
      </div>
    </div>
  `;
}

window.submitCreateProgramSeri = async function (e) {
  e.preventDefault();
  const form = e.target;
  const checked = Array.from(form.querySelectorAll('input[name="kegiatan_ids"]:checked')).map((el) => Number(el.value));
  if (checked.length < 2) {
    showToast('Pilih minimal 2 kegiatan KKG untuk program seri.', 'warning');
    return;
  }
  try {
    await api('/sertifikat/programs', {
      method: 'POST',
      body: {
        nama_program: form.nama_program.value.trim(),
        min_attendance_pct: Number(form.min_attendance_pct.value) || 75,
        cert_theme: form.cert_theme.value,
        kegiatan_ids: checked,
      },
    });
    showToast('Program seri berhasil dibuat!', 'success');
    await loadManageSubTabContent();
  } catch (err) {
    showToast(err.message || 'Gagal membuat program seri', 'error');
  }
};

window.previewProgramSeri = async function (programId) {
  const box = document.getElementById('cert-series-preview-box');
  if (!box) return;
  box.innerHTML = `<div class="py-4 text-center text-xs text-slate-400"><i class="fas fa-spinner fa-spin mr-1"></i>Menghitung kehadiran peserta...</div>`;
  try {
    const res = await api(`/sertifikat/programs/${Number(programId)}/preview`);
    const d = res.data;
    const list = d.candidates || [];
    box.innerHTML = `
      <div class="mt-3 p-4 rounded-2xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 space-y-2.5">
        <div class="flex items-center justify-between text-xs">
          <strong class="text-indigo-700 dark:text-indigo-300">Kelayakan: ${d.eligible_count} layak (${d.pending_issue_count} belum terbit)</strong>
          <span class="text-slate-400">Total Program: ${d.total_program_jp} JP</span>
        </div>
        ${list.length === 0 ? `<p class="text-xs text-slate-400">Belum ada peserta hadir pada sesi-sesi program ini.</p>` : `
          <div class="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700 text-xs">
            ${list.map((c) => `
              <div class="py-2 flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-bold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(c.nama)}</div>
                  <div class="text-[10px] text-slate-400">${c.sessions_attended}/${c.total_sessions} sesi (${c.attendance_pct}%) · ${c.earned_jp} JP</div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${c.already_issued ? 'bg-emerald-100 text-emerald-700' : c.eligible ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500'}">
                  ${c.already_issued ? 'Sudah Terbit' : c.eligible ? 'Layak Terbit' : 'Belum Memenuhi'}
                </span>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  } catch (err) {
    box.innerHTML = `<p class="text-xs text-rose-600 mt-2">${escapeHtml(err.message || 'Gagal menghitung kelayakan')}</p>`;
  }
};

window.issueProgramSeri = async function (programId) {
  const ok = await confirm('Terbitkan sertifikat program seri untuk seluruh peserta yang memenuhi syarat minimal kehadiran?', 'Konfirmasi Penerbitan Program Seri');
  if (!ok) return;
  try {
    const res = await api(`/sertifikat/programs/${Number(programId)}/issue`, { method: 'POST', body: {} });
    showToast(res.message || 'Sertifikat program seri berhasil diterbitkan!', 'success');
    await loadManageSubTabContent();
  } catch (err) {
    if (err?.status === 403 && /PIN/i.test(String(err?.message || ''))) {
      const errMsg = String(err?.message || '');
      if (/belum disetel/i.test(errMsg)) {
        showToast(errMsg, 'error');
        return;
      }
      const needsKetuaOnly = /ketua/i.test(errMsg);
      const retryBody = {};
      if (needsKetuaOnly) {
        const ketuaRes = await promptDialog({
          title: 'Verifikasi PIN Ketua KKG',
          message: 'Masukkan PIN Pengesahan 6-digit Ketua KKG untuk menerbitkan sertifikat program seri:',
          fields: [
            { name: 'ketua_pin', label: 'PIN 6 Digit Ketua KKG', type: 'password', placeholder: '6 digit angka', required: true },
          ],
          confirmText: 'Verifikasi & Terbitkan',
        });
        const ketuaPin = String(ketuaRes?.ketua_pin || '').trim();
        if (!ketuaPin) return;
        retryBody.ketua_pin = ketuaPin;
      } else {
        const res = await promptDialog({
          title: 'Verifikasi PIN Pengawas',
          message: 'Masukkan PIN Pengesahan 6-digit Pengawas Pembina untuk menerbitkan sertifikat program seri:',
          fields: [
            { name: 'pin', label: 'PIN 6 Digit Pengawas', type: 'password', placeholder: '6 digit angka', required: true },
          ],
          confirmText: 'Verifikasi & Terbitkan',
        });
        const pin = String(res?.pin || '').trim();
        if (!pin) return;
        retryBody.pin = pin;
      }

      try {
        const retryRes = await api(`/sertifikat/programs/${Number(programId)}/issue`, {
          method: 'POST',
          body: retryBody,
        });
        showToast(retryRes.message || 'Sertifikat program seri berhasil diterbitkan!', 'success');
        await loadManageSubTabContent();
        return;
      } catch (retryErr) {
        if (!needsKetuaOnly && retryErr?.status === 403 && /ketua/i.test(String(retryErr?.message || ''))) {
          const ketuaRes = await promptDialog({
            title: 'Verifikasi PIN Ketua KKG',
            message: 'Masukkan PIN Pengesahan 6-digit Ketua KKG untuk melengkapi pengesahan ganda:',
            fields: [
              { name: 'ketua_pin', label: 'PIN 6 Digit Ketua KKG', type: 'password', placeholder: '6 digit angka', required: true },
            ],
            confirmText: 'Verifikasi & Terbitkan',
          });
          const ketuaPin = String(ketuaRes?.ketua_pin || '').trim();
          if (!ketuaPin) return;
          try {
            const finalRes = await api(`/sertifikat/programs/${Number(programId)}/issue`, {
              method: 'POST',
              body: { ...retryBody, ketua_pin: ketuaPin },
            });
            showToast(finalRes.message || 'Sertifikat program seri berhasil diterbitkan!', 'success');
            await loadManageSubTabContent();
            return;
          } catch (finalErr) {
            showToast(finalErr.message || 'PIN Ketua KKG tidak valid atau gagal menerbitkan sertifikat seri', 'error');
            return;
          }
        }
        showToast(retryErr.message || 'PIN tidak valid atau gagal menerbitkan sertifikat seri', 'error');
        return;
      }
    }
    showToast(err.message || 'Gagal menerbitkan sertifikat seri', 'error');
  }
};

window.switchSertifikatTab = async function (tab) {
  activeMainTab = tab;
  document.querySelectorAll('.cert-main-tab').forEach((btn) => {
    const t = btn.dataset.certTab;
    if (t === tab) {
      btn.className = 'cert-main-tab px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 bg-teal-600 text-white shadow-sm';
    } else {
      btn.className = 'cert-main-tab px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700';
    }
  });
  const body = document.getElementById('sertifikat-tab-body');
  if (body) {
    body.innerHTML = renderActiveTabHtml();
    if (tab === 'manage') await loadManageSubTabContent();
  }
};

window.switchCertManageSubTab = async function (sub) {
  activeManageSubTab = sub;
  const body = document.getElementById('sertifikat-tab-body');
  if (body) {
    body.innerHTML = renderManageTabShellHtml();
    await loadManageSubTabContent();
  }
};

window.updateCertFilters = function () {
  filterState.search = document.getElementById('cert-filter-search')?.value || '';
  filterState.year = document.getElementById('cert-filter-year')?.value || '';
  filterState.role = document.getElementById('cert-filter-role')?.value || '';
  const body = document.getElementById('sertifikat-tab-body');
  if (body) {
    body.innerHTML = renderIssuedTabHtml();
    const searchEl = document.getElementById('cert-filter-search');
    if (searchEl && filterState.search) {
      searchEl.focus();
      searchEl.setSelectionRange(searchEl.value.length, searchEl.value.length);
    }
  }
};

window.openPendingRefleksiFromPortfolio = async function (btn) {
  const kegiatanId = Number(btn?.dataset?.pendingKegiatanId);
  if (!kegiatanId) return;
  if (typeof window.navigate === 'function') {
    await window.navigate('absensi');
    setTimeout(() => {
      if (typeof window.openModalRefleksi === 'function') {
        window.openModalRefleksi(kegiatanId);
      }
    }, 150);
  }
};
