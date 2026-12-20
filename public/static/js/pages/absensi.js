import { api } from '../api.js';
import { state } from '../state.js';
import { formatDate, formatDateTime, escapeHtml, showToast, confirm, promptDialog } from '../utils.js';
import { renderLoadFailure, renderEmptyState } from '../ui-load-state.js';
import { formatAgendaWhatsApp, copyBroadcastToClipboard } from '../lib/wa-broadcast.js';
import { openUiDialog, closeUiDialog } from '../ui-dialog.js';
import { previewSertifikat, copyVerifyLink } from './sertifikat.js';
import { ensureExternalLib } from '../lib/cdn-loader.js';

let _qrCameraStream = null;
let _qrScanRafId = null;
let _qrHtml5Instance = null;
let _qrScanLocked = false;

function getEffectiveRole() {
  return String(state.user?.role_extended || state.user?.role_label || state.user?.role || '').toLowerCase();
}

function canManageKegiatan() {
  return ['super_admin', 'admin', 'operator', 'ketua_kkg'].includes(getEffectiveRole());
}

function canSignKetua() {
  return ['super_admin', 'admin', 'ketua_kkg'].includes(getEffectiveRole());
}

function canSignPengawas() {
  return getEffectiveRole() === 'pengawas';
}

const APPROVAL_STATUS_META = {
  draft: { label: 'Draft', cls: 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600', icon: 'fa-file-lines' },
  menunggu_ttd_ketua: { label: 'Menunggu TTD Ketua', cls: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800', icon: 'fa-hourglass-half' },
  menunggu_ttd_pengawas: { label: 'Menunggu Sah Pengawas', cls: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800', icon: 'fa-user-clock' },
  disetujui: { label: 'Disetujui & Terbit', cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800', icon: 'fa-check-double' },
  ditolak: { label: 'Perlu Revisi (Ditolak)', cls: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800', icon: 'fa-rotate-left' },
};

const JENIS_KEGIATAN_OPTIONS = [
  'Workshop PKB',
  'Bimtek',
  'Komunitas Belajar PMM',
  'IHT',
  'Seminar/Diseminasi',
];

const CERT_THEME_OPTIONS = [
  { value: 'classic_navy', label: 'Klasik Navy (Resmi Dinas)' },
  { value: 'merdeka_teal', label: 'Kurikulum Merdeka (Teal Emerald)' },
  { value: 'modern_charcoal', label: 'Minimalis Modern (Charcoal Amber)' },
];

function resolveApprovalStatus(k) {
  if (k?.approval_status && APPROVAL_STATUS_META[k.approval_status]) {
    return k.approval_status;
  }
  if (k?.ttd_ketua_at && k?.ttd_pengawas_at) return 'disetujui';
  if (k?.ttd_ketua_at) return 'menunggu_ttd_pengawas';
  return 'draft';
}

function renderApprovalBadge(status) {
  const meta = APPROVAL_STATUS_META[status] || APPROVAL_STATUS_META.draft;
  return `<span class="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${meta.cls}"><i class="fas ${meta.icon} text-[10px]"></i>${escapeHtml(meta.label)}</span>`;
}

function parseMateriStruktur(raw) {
  if (!raw) return [];
  try {
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((item) => item && typeof item.materi === 'string')
      .map((item) => ({
        materi: item.materi,
        narasumber: item.narasumber || '',
        jp: Math.max(1, parseInt(item.jp, 10) || 1),
      }));
  } catch (_) {
    return [];
  }
}

export async function renderAbsensi() {
  let kegiatan = [];
  let loadFailed = false;
  try { const res = await api('/absensi/kegiatan'); kegiatan = res.data || []; } catch (e) { loadFailed = true; }
  window.currentKegiatanList = kegiatan;

  const isManager = canManageKegiatan();
  const isSigner = canSignKetua() || canSignPengawas();
  const canOpenPengesahan = isManager || isSigner;

  return `
  <div class="fade-in max-w-5xl mx-auto py-8 px-4">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
          <i class="fas fa-calendar-check text-purple-500"></i>
          <span>Presensi & Sertifikat Kegiatan</span>
        </h1>
        <p class="text-gray-500 dark:text-gray-400 text-sm mt-1">
          Pencatatan kehadiran, mikro-refleksi pembelajaran, dan penerbitan sertifikat resmi bertanda tangan ganda Ketua KKG & Pengawas.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        ${state.user ? `<button onclick="showQRScanner()" class="px-4 py-2 bg-green-500 text-white rounded-lg text-sm font-medium hover:bg-green-600 transition flex items-center gap-1.5"><i class="fas fa-qrcode"></i><span>Scan QR</span></button>` : ''}
        <button onclick="showRekapAbsensi()" class="px-4 py-2 bg-purple-100 dark:bg-purple-900 text-purple-600 dark:text-purple-300 rounded-lg text-sm font-medium hover:bg-purple-200 dark:hover:bg-purple-800 transition flex items-center gap-1.5"><i class="fas fa-chart-bar"></i><span>Rekap</span></button>
        <a href="/sertifikat" onclick="event.preventDefault(); window.navigate('sertifikat')" class="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-sm font-medium transition flex items-center gap-1.5 shadow-sm">
          <i class="fas fa-award"></i>
          <span>Sertifikat Saya</span>
        </a>
        ${isManager ? `<button onclick="showAddKegiatan()" class="px-4 py-2 bg-purple-500 text-white rounded-lg text-sm font-medium hover:bg-purple-600 transition flex items-center gap-1.5"><i class="fas fa-plus"></i><span>Kegiatan Baru</span></button>` : ''}
      </div>
    </div>

    <!-- QR Scanner Modal -->
    <div id="qr-scanner-modal" class="hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-md w-full">
        <div class="flex justify-between items-center mb-4">
          <h3 class="font-bold text-gray-800 dark:text-gray-100"><i class="fas fa-qrcode text-green-500 mr-2"></i>Scan QR Absensi</h3>
          <button onclick="closeQRScanner()" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-xl"></i></button>
        </div>
        <div id="qr-reader" class="mb-4 rounded-xl overflow-hidden"></div>
        <div id="qr-result" class="hidden p-4 bg-green-50 dark:bg-green-900/30 rounded-xl"></div>
        <p class="text-sm text-gray-500 dark:text-gray-400 text-center">Arahkan kamera ke QR code yang ditampilkan admin</p>
      </div>
    </div>

    <!-- QR Display Modal -->
    <div id="qr-display-modal" class="hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-md w-full">
        <div class="flex justify-between items-center mb-4">
          <h3 class="font-bold text-gray-800 dark:text-gray-100"><i class="fas fa-qrcode text-purple-500 mr-2"></i>QR Code Absensi</h3>
          <button onclick="closeQRDisplay()" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times text-xl"></i></button>
        </div>
        <div id="qr-display-content" class="text-center"></div>
      </div>
    </div>

    <div id="add-kegiatan-modal" class="hidden"></div>
    <div id="rekap-container" class="hidden mb-8"></div>

    <!-- List Kegiatan Presensi -->
    <div class="space-y-4">
      ${loadFailed ? renderLoadFailure('Kegiatan presensi belum dapat dimuat', 'absensi') : kegiatan.length > 0 ? kegiatan.map(k => {
        const isLockedOrSigned = Boolean(k.is_locked || k.ttd_ketua_at || k.ttd_pengawas_at);
        const approvalStatus = resolveApprovalStatus(k);
        return `
        <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-6 border border-gray-100 dark:border-gray-700 hover:border-purple-200 dark:hover:border-purple-500 transition">
          <div class="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div class="flex-1">
              <div class="flex flex-wrap items-center gap-2 mb-1.5">
                <h3 class="font-bold text-gray-800 dark:text-gray-100 text-lg">${escapeHtml(k.nama_kegiatan)}</h3>
                ${k.jenis_kegiatan ? `<span class="text-[11px] px-2 py-0.5 rounded-full font-medium bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">${escapeHtml(k.jenis_kegiatan)}</span>` : ''}
                <span class="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <i class="fas fa-clock mr-1"></i>${k.alokasi_jp || 4} JP
                </span>
                ${renderApprovalBadge(approvalStatus)}
                ${k.ttd_ketua_at ? `<span class="text-[11px] px-2 py-0.5 rounded-full font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"><i class="fas fa-check mr-1"></i>TTD Ketua</span>` : ''}
                ${k.ttd_pengawas_at ? `<span class="text-[11px] px-2 py-0.5 rounded-full font-medium bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800"><i class="fas fa-check-double mr-1"></i>Sah Pengawas</span>` : ''}
              </div>

              <div class="flex flex-wrap gap-3 mt-2 text-sm text-gray-500 dark:text-gray-400">
                <span><i class="fas fa-calendar mr-1 text-purple-400"></i>${formatDate(k.tanggal)}</span>
                <span><i class="fas fa-clock mr-1 text-blue-400"></i>${escapeHtml(k.waktu_mulai || '')} - ${escapeHtml(k.waktu_selesai || '')}</span>
                <span><i class="fas fa-map-marker-alt mr-1 text-red-400"></i>${escapeHtml(k.tempat || '-')}</span>
                ${k.narasumber ? `<span><i class="fas fa-user-tie mr-1 text-emerald-400"></i>${escapeHtml(k.narasumber)}</span>` : ''}
              </div>

              ${k.deskripsi ? `<p class="text-sm text-gray-500 dark:text-gray-400 mt-2">${escapeHtml(k.deskripsi)}</p>` : ''}
            </div>

            <div class="flex flex-wrap items-center gap-2">
              ${isManager && !isLockedOrSigned ? `<button type="button" data-kegiatan-action="edit" data-kegiatan-id="${Number(k.id)}" data-kegiatan-name="${escapeHtml(k.nama_kegiatan)}" onclick="window.handleKegiatanAction(this)" class="px-3 py-2 bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg text-sm font-medium transition flex items-center gap-1" title="Edit Kegiatan & Struktur Materi JP"><i class="fas fa-pen"></i><span>Edit</span></button>` : ''}
              ${isManager ? `<button type="button" onclick="showQRCode(${Number(k.id)})" class="px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium transition" title="Tampilkan QR Code Absensi"><i class="fas fa-qrcode mr-1"></i>QR</button>` : ''}
              ${state.user ? `<button type="button" onclick="checkinAbsensi(${Number(k.id)})" class="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium transition flex items-center gap-1.5"><i class="fas fa-check"></i><span>Catat kehadiran</span></button>` : ''}
              ${state.user ? `<button type="button" data-kegiatan-action="refleksi" data-kegiatan-id="${Number(k.id)}" data-kegiatan-name="${escapeHtml(k.nama_kegiatan)}" onclick="window.handleKegiatanAction(this)" class="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-lg text-sm font-semibold transition flex items-center gap-1.5 shadow-sm"><i class="fas fa-certificate"></i><span>Sertifikat</span></button>` : ''}
              ${canOpenPengesahan ? `<button type="button" data-kegiatan-action="sign" data-kegiatan-id="${Number(k.id)}" data-kegiatan-name="${escapeHtml(k.nama_kegiatan)}" onclick="window.handleKegiatanAction(this)" class="px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm font-medium transition flex items-center gap-1.5"><i class="fas fa-stamp"></i><span>Pengesahan</span></button>` : ''}
              <button type="button" data-kegiatan-action="view" data-kegiatan-id="${Number(k.id)}" data-kegiatan-name="${escapeHtml(k.nama_kegiatan)}" onclick="window.handleKegiatanAction(this)" class="px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg text-sm font-medium dark:text-gray-200 transition"><i class="fas fa-list mr-1"></i>Daftar Hadir</button>
              <button type="button" onclick="copyKegiatanWA(${Number(k.id)})" class="px-3 py-2 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-500 text-emerald-700 dark:text-emerald-300 hover:text-white border border-emerald-200 dark:border-emerald-800 rounded-lg text-sm font-semibold transition flex items-center gap-1.5" title="Salin Undangan Kegiatan ke Grup WhatsApp"><i class="fab fa-whatsapp"></i><span>Salin WA</span></button>
            </div>
          </div>
        </div>
      `;
      }).join('') : renderEmptyState('Belum ada kegiatan presensi', 'Pengurus dapat menambahkan Kegiatan Baru. Setelah kegiatan tersedia, anggota dapat mencatat kehadiran atau memindai QR.')}
    </div>

    <!-- Container Detail Absensi -->
    <div id="absensi-detail" class="hidden mt-8"></div>

    <!-- Modal Mikro-Refleksi Pembelajaran & Sertifikat Peserta -->
    <div id="modal-refleksi-presensi" role="dialog" aria-modal="true" aria-label="Mikro-Refleksi dan Sertifikat" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div id="modal-refleksi-content" class="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-xl w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-700 my-auto">
        <!-- Render dinamis di openModalRefleksi -->
      </div>
    </div>

    <!-- Modal Pengesahan Tanda Tangan Ganda (Ketua KKG & Pengawas) -->
    <div id="modal-sign-kegiatan" role="dialog" aria-modal="true" aria-label="Pengesahan Tanda Tangan Ganda" class="hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div id="modal-sign-content" class="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-lg w-full p-6 sm:p-8 border border-slate-200 dark:border-slate-700 my-auto">
        <!-- Render dinamis di openModalSignKegiatan -->
      </div>
    </div>
  </div>`;
}

// -------------------------------------------------------------
// Tambah Kegiatan Baru (Admin)
// -------------------------------------------------------------
window.copyKegiatanWA = async function (kegiatanId) {
  const item = (window.currentKegiatanList || []).find(k => Number(k.id) === Number(kegiatanId));
  if (!item) return showToast('Data kegiatan tidak ditemukan.', 'error');
  const text = formatAgendaWhatsApp(item, {
    namaKkg: state.settings?.nama_kkg || 'KKG',
    origin: window.location.origin,
    pagePath: '/absensi'
  });
  const ok = await copyBroadcastToClipboard(text);
  showToast(ok ? 'Undangan Kegiatan WhatsApp berhasil disalin!' : 'Gagal menyalin undangan.', ok ? 'success' : 'error');
};

function buildMateriRowHtml(row = { materi: '', narasumber: '', jp: 1 }) {
  return `
    <div class="materi-struktur-row grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600">
      <div class="col-span-12 sm:col-span-6">
        <input type="text" data-materi-field="materi" value="${escapeHtml(row.materi || '')}" placeholder="Materi Pokok / Topik Bahasan" class="w-full px-3 py-2 text-xs border dark:border-gray-600 rounded-lg dark:bg-gray-800 dark:text-white">
      </div>
      <div class="col-span-7 sm:col-span-3">
        <input type="text" data-materi-field="narasumber" value="${escapeHtml(row.narasumber || '')}" placeholder="Narasumber (opsional)" class="w-full px-3 py-2 text-xs border dark:border-gray-600 rounded-lg dark:bg-gray-800 dark:text-white">
      </div>
      <div class="col-span-3 sm:col-span-2">
        <input type="number" data-materi-field="jp" value="${Math.max(1, parseInt(row.jp, 10) || 1)}" min="1" max="120" oninput="window.updateMateriJpIndicator()" class="w-full px-2.5 py-2 text-xs border dark:border-gray-600 rounded-lg dark:bg-gray-800 dark:text-white text-center font-mono">
      </div>
      <div class="col-span-2 sm:col-span-1 text-right">
        <button type="button" onclick="window.removeMateriStrukturRow(this)" aria-label="Hapus baris materi" class="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100 inline-flex items-center justify-center">
          <i class="fas fa-trash-alt text-xs"></i>
        </button>
      </div>
    </div>
  `;
}

window.addMateriStrukturRow = function (preset = null) {
  const list = document.getElementById('materi-struktur-rows');
  if (!list) return;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = buildMateriRowHtml(preset || { materi: '', narasumber: '', jp: 1 }).trim();
  const rowEl = wrapper.firstElementChild;
  if (rowEl) list.appendChild(rowEl);
  window.updateMateriJpIndicator();
};

window.removeMateriStrukturRow = function (btn) {
  const row = btn?.closest('.materi-struktur-row');
  if (row) row.remove();
  window.updateMateriJpIndicator();
};

window.updateMateriJpIndicator = function () {
  const indicator = document.getElementById('materi-jp-indicator');
  const form = document.getElementById('kegiatan-editor-form');
  if (!indicator || !form) return;
  const targetJp = Math.max(1, parseInt(form.alokasi_jp?.value || '4', 10) || 4);
  const rows = Array.from(document.querySelectorAll('#materi-struktur-rows .materi-struktur-row'));
  const sumJp = rows.reduce((acc, row) => {
    const val = parseInt(row.querySelector('[data-materi-field="jp"]')?.value || '0', 10);
    return acc + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  if (rows.length === 0) {
    indicator.className = 'text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300';
    indicator.textContent = `Total Materi: 0 / ${targetJp} JP (Opsional — otomatis pakai struktur standar bila kosong)`;
  } else if (sumJp === targetJp) {
    indicator.className = 'text-xs font-bold px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700';
    indicator.textContent = `Total Materi: ${sumJp} / ${targetJp} JP ✓ Cocok`;
  } else {
    indicator.className = 'text-xs font-bold px-3 py-1 rounded-full bg-rose-100 dark:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-700';
    indicator.textContent = `Total Materi: ${sumJp} / ${targetJp} JP (Harus sama dengan Alokasi JP)`;
  }
};

function renderKegiatanEditor(mode = 'add', k = null) {
  const container = document.getElementById('add-kegiatan-modal');
  if (!container) return;
  const isEdit = mode === 'edit' && k;
  const existingMateri = isEdit ? parseMateriStruktur(k.materi_struktur) : [];
  const currentJenis = k?.jenis_kegiatan || 'Workshop PKB';
  const jenisInOptions = JENIS_KEGIATAN_OPTIONS.includes(currentJenis);
  const currentTheme = k?.cert_theme || 'classic_navy';

  container.classList.remove('hidden');
  container.innerHTML = `
    <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 border border-purple-200 dark:border-purple-800 mb-6">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-gray-800 dark:text-gray-100 flex items-center gap-2">
          <i class="fas ${isEdit ? 'fa-pen-to-square text-indigo-500' : 'fa-plus-circle text-purple-500'}"></i>
          <span>${isEdit ? 'Edit Kegiatan & Struktur Materi JP' : 'Tambah Kegiatan Baru'}</span>
        </h3>
        <button type="button" onclick="document.getElementById('add-kegiatan-modal').classList.add('hidden')" class="text-gray-400 hover:text-gray-600"><i class="fas fa-times"></i></button>
      </div>
      <form id="kegiatan-editor-form" onsubmit="${isEdit ? `updateKegiatan(event, ${Number(k.id)})` : 'addKegiatan(event)'}" class="grid md:grid-cols-2 gap-4">
        <div class="md:col-span-2">
          <label class="block text-xs font-semibold text-gray-500 mb-1">Nama Kegiatan / Workshop KKG <span class="text-rose-500">*</span></label>
          <input type="text" name="nama_kegiatan" required value="${escapeHtml(k?.nama_kegiatan || '')}" placeholder="Nama Kegiatan / Workshop KKG" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-500 mb-1">Jenis Kegiatan</label>
          <select name="jenis_kegiatan" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
            ${JENIS_KEGIATAN_OPTIONS.map((opt) => `<option value="${escapeHtml(opt)}" ${currentJenis === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('')}
            ${!jenisInOptions && currentJenis ? `<option value="${escapeHtml(currentJenis)}" selected>${escapeHtml(currentJenis)}</option>` : ''}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-500 mb-1">Tema Desain Sertifikat</label>
          <select name="cert_theme" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
            ${CERT_THEME_OPTIONS.map((opt) => `<option value="${opt.value}" ${currentTheme === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-500 mb-1">Tanggal Pelaksanaan <span class="text-rose-500">*</span></label>
          <input type="date" name="tanggal" required value="${escapeHtml(k?.tanggal || '')}" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1">Alokasi Waktu (JP)</label>
            <input type="number" name="alokasi_jp" value="${Number(k?.alokasi_jp) || 4}" min="1" max="120" required oninput="window.updateMateriJpIndicator()" placeholder="4" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
          </div>
          <div>
            <label class="block text-xs font-semibold text-gray-500 mb-1">Prefix Nomor Surat</label>
            <input type="text" name="nomor_surat_prefix" value="${escapeHtml(k?.nomor_surat_prefix || '421.2')}" placeholder="421.2" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white font-mono">
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-500 mb-1">Tempat Pelaksanaan</label>
          <input type="text" name="tempat" value="${escapeHtml(k?.tempat || '')}" placeholder="Tempat (e.g. SDN 1 Binaan / Aula KKG)" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-500 mb-1">Narasumber / Fasilitator Utama</label>
          <input type="text" name="narasumber" value="${escapeHtml(k?.narasumber || '')}" placeholder="Narasumber / Fasilitator" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-500 mb-1">Waktu Mulai</label>
          <input type="text" name="waktu_mulai" value="${escapeHtml(k?.waktu_mulai || '')}" placeholder="Waktu Mulai (09:00)" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
        </div>
        <div>
          <label class="block text-xs font-semibold text-gray-500 mb-1">Waktu Selesai</label>
          <input type="text" name="waktu_selesai" value="${escapeHtml(k?.waktu_selesai || '')}" placeholder="Waktu Selesai (12:00)" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">
        </div>
        <div class="md:col-span-2">
          <label class="block text-xs font-semibold text-gray-500 mb-1">Deskripsi Kegiatan</label>
          <textarea name="deskripsi" placeholder="Deskripsi materi atau tujuan kegiatan (opsional)" rows="2" class="w-full px-4 py-3 border dark:border-gray-600 rounded-xl dark:bg-gray-700 dark:text-white">${escapeHtml(k?.deskripsi || '')}</textarea>
        </div>

        <!-- Editor Struktur Materi JP (Halaman 2 Sertifikat) -->
        <div class="md:col-span-2 pt-3 border-t border-gray-200 dark:border-gray-700 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="text-sm font-bold text-gray-800 dark:text-gray-100 flex items-center gap-1.5">
                <i class="fas fa-table-list text-purple-500"></i>
                <span>Struktur Materi &amp; Alokasi JP (Lampiran Hal. 2 Sertifikat)</span>
              </h4>
              <p class="text-[11px] text-gray-500 dark:text-gray-400">Tambahkan rincian materi pokok. Jika diisi, total JP seluruh baris wajib sama dengan Alokasi JP di atas.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <span id="materi-jp-indicator" class="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-600">Total Materi: 0 / ${Number(k?.alokasi_jp) || 4} JP</span>
              <button type="button" onclick="window.addMateriStrukturRow()" class="px-3 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-700 hover:bg-purple-100 text-xs font-semibold">
                <i class="fas fa-plus mr-1"></i>Tambah Baris Materi
              </button>
            </div>
          </div>

          <div id="materi-struktur-rows" class="space-y-2">
            ${existingMateri.map((row) => buildMateriRowHtml(row)).join('')}
          </div>
        </div>

        <div class="md:col-span-2 flex gap-2 pt-2">
          <button type="submit" class="px-6 py-2.5 bg-purple-500 hover:bg-purple-600 text-white rounded-xl font-medium transition shadow-sm">
            ${isEdit ? 'Simpan Perubahan Kegiatan' : 'Simpan Kegiatan'}
          </button>
          <button type="button" onclick="document.getElementById('add-kegiatan-modal').classList.add('hidden')" class="px-6 py-2.5 bg-gray-200 dark:bg-gray-700 rounded-xl font-medium dark:text-gray-300">Batal</button>
        </div>
      </form>
    </div>`;

  window.updateMateriJpIndicator();
  container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

window.showAddKegiatan = function () {
  renderKegiatanEditor('add', null);
};

window.showEditKegiatan = function (kegiatanId) {
  if (!canManageKegiatan()) {
    showToast('Anda tidak memiliki izin untuk mengedit kegiatan.', 'error');
    return;
  }
  const item = (window.currentKegiatanList || []).find((k) => Number(k.id) === Number(kegiatanId));
  if (!item) {
    showToast('Data kegiatan tidak ditemukan.', 'error');
    return;
  }
  if (item.is_locked || item.ttd_ketua_at || item.ttd_pengawas_at) {
    showToast('Kegiatan yang sudah dikunci atau ditandatangani tidak dapat diubah.', 'warning');
    return;
  }
  renderKegiatanEditor('edit', item);
};

window.handleKegiatanAction = function (btn) {
  const action = btn?.dataset?.kegiatanAction;
  const id = Number(btn?.dataset?.kegiatanId);
  const nama = btn?.dataset?.kegiatanName || 'Kegiatan KKG';
  if (!id) return;
  if (action === 'refleksi') window.openModalRefleksi(id, nama);
  else if (action === 'sign') window.openModalSignKegiatan(id, nama);
  else if (action === 'view') window.viewAbsensi(id, nama);
  else if (action === 'edit') window.showEditKegiatan(id);
};

window.handleAbsensiCertAction = function (btn) {
  const action = btn?.dataset?.absensiCertAction;
  const token = btn?.dataset?.certToken;
  if (!token) return;
  if (action === 'preview') {
    const refModal = document.getElementById('modal-refleksi-presensi');
    if (refModal) closeUiDialog(refModal);
    previewSertifikat(token);
  } else if (action === 'copy') {
    copyVerifyLink(token);
  }
};

window.closeRefleksiModal = function () {
  const modal = document.getElementById('modal-refleksi-presensi');
  if (modal) closeUiDialog(modal);
};

window.closeSignKegiatanModal = function () {
  const modal = document.getElementById('modal-sign-kegiatan');
  if (modal) closeUiDialog(modal);
};

function buildKegiatanPayloadFromForm(form) {
  const alokasiJp = form.alokasi_jp?.value ? parseInt(form.alokasi_jp.value, 10) : 4;
  if (!Number.isInteger(alokasiJp) || alokasiJp < 1 || alokasiJp > 120) {
    throw new Error('Alokasi JP harus berupa bilangan bulat 1 sampai 120.');
  }

  const rawRows = Array.from(document.querySelectorAll('#materi-struktur-rows .materi-struktur-row'));
  const materiStruktur = [];
  if (rawRows.length > 0) {
    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      const materi = (row.querySelector('[data-materi-field="materi"]')?.value || '').trim();
      const narasumber = (row.querySelector('[data-materi-field="narasumber"]')?.value || '').trim();
      const jp = parseInt(row.querySelector('[data-materi-field="jp"]')?.value || '0', 10);
      if (!materi) {
        throw new Error(`Baris materi #${i + 1}: Nama Materi Pokok wajib diisi (atau hapus baris kosong).`);
      }
      if (!Number.isInteger(jp) || jp < 1) {
        throw new Error(`Baris materi #${i + 1}: Alokasi JP harus minimal 1.`);
      }
      materiStruktur.push({ materi, narasumber, jp });
    }
    const totalMateriJp = materiStruktur.reduce((sum, item) => sum + item.jp, 0);
    if (totalMateriJp !== alokasiJp) {
      throw new Error(`Total JP Struktur Materi (${totalMateriJp} JP) harus sama dengan Alokasi Waktu Kegiatan (${alokasiJp} JP).`);
    }
  }

  return {
    nama_kegiatan: form.nama_kegiatan.value.trim(),
    jenis_kegiatan: form.jenis_kegiatan?.value || 'Workshop PKB',
    nomor_surat_prefix: (form.nomor_surat_prefix?.value || '421.2').trim() || '421.2',
    cert_theme: form.cert_theme?.value || 'classic_navy',
    tanggal: form.tanggal.value,
    alokasi_jp: alokasiJp,
    narasumber: form.narasumber?.value?.trim() || '',
    waktu_mulai: form.waktu_mulai?.value?.trim() || '',
    waktu_selesai: form.waktu_selesai?.value?.trim() || '',
    tempat: form.tempat?.value?.trim() || '',
    deskripsi: form.deskripsi?.value?.trim() || '',
    materi_struktur: materiStruktur.length > 0 ? materiStruktur : null,
  };
}

window.addKegiatan = async function (e) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  if (btn?.disabled) return;
  let payload;
  try {
    payload = buildKegiatanPayloadFromForm(form);
  } catch (valErr) {
    showToast(valErr.message, 'warning');
    return;
  }
  if (btn) btn.disabled = true;
  try {
    await api('/absensi/kegiatan', {
      method: 'POST',
      body: payload,
    });
    showToast('Kegiatan berhasil ditambahkan!', 'success');
    window.location.reload();
  } catch (err) {
    showToast(err.message, 'error');
    if (btn) btn.disabled = false;
  }
};

window.updateKegiatan = async function (e, kegiatanId) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  if (btn?.disabled) return;
  let payload;
  try {
    payload = buildKegiatanPayloadFromForm(form);
  } catch (valErr) {
    showToast(valErr.message, 'warning');
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const res = await api(`/absensi/kegiatan/${Number(kegiatanId)}`, {
      method: 'PUT',
      body: payload,
    });
    showToast(res?.message || 'Kegiatan berhasil diperbarui!', 'success');
    window.location.reload();
  } catch (err) {
    showToast(err.message || 'Gagal memperbarui kegiatan', 'error');
    if (btn) btn.disabled = false;
  }
};

// -------------------------------------------------------------
// Check-in Presensi Kehadiran
// -------------------------------------------------------------
window.checkinAbsensi = async function (kegiatanId) {
  document.getElementById('checkin-status-modal')?.remove();
  const modal = document.createElement('div');
  modal.id = 'checkin-status-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.className = 'fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4';
  const safeId = Number(kegiatanId);
  modal.innerHTML = `
    <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 max-w-sm w-full">
      <h3 class="font-bold text-gray-800 dark:text-gray-100 mb-4 text-center"><i class="fas fa-calendar-check text-purple-500 mr-2"></i>Pilih Status Kehadiran</h3>
      <div class="space-y-3 mb-4">
        <button type="button" onclick="submitCheckin(${safeId}, 'hadir', this)" class="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl font-bold transition flex items-center justify-center gap-2">
          <i class="fas fa-check"></i>Hadir di Tempat
        </button>
        <button type="button" onclick="submitCheckin(${safeId}, 'izin', this)" class="w-full py-3 bg-yellow-500 hover:bg-yellow-600 text-white rounded-xl font-bold transition flex items-center justify-center gap-2">
          <i class="fas fa-file-alt"></i>Izin
        </button>
        <button type="button" onclick="submitCheckin(${safeId}, 'sakit', this)" class="w-full py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold transition flex items-center justify-center gap-2">
          <i class="fas fa-medkit"></i>Sakit
        </button>
      </div>
      <div class="mb-4">
        <label class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">Keterangan (opsional)</label>
        <input type="text" id="checkin-keterangan" placeholder="Catatan atau alasan..." class="w-full px-4 py-2 border dark:border-gray-600 dark:bg-gray-700 dark:text-white rounded-xl text-sm">
      </div>
      <button type="button" onclick="document.getElementById('checkin-status-modal')?.remove()" class="w-full py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-300 dark:hover:bg-gray-600 text-sm font-medium">Batal</button>
    </div>
  `;
  modal.addEventListener('click', (ev) => {
    if (ev.target === modal) modal.remove();
  });
  document.body.appendChild(modal);
}

window.submitCheckin = async function (kegiatanId, status, triggerBtn) {
  if (triggerBtn?.disabled) return;
  const modal = document.getElementById('checkin-status-modal');
  const buttons = modal ? Array.from(modal.querySelectorAll('button')) : [];
  buttons.forEach((b) => { b.disabled = true; });
  const keterangan = document.getElementById('checkin-keterangan')?.value || '';
  try {
    await api('/absensi/checkin', {
      method: 'POST',
      body: { kegiatan_id: kegiatanId, status, keterangan }
    });
    modal?.remove();
    showToast(status === 'hadir' ? 'Check-in berhasil! Mari lengkapi mikro-refleksi sertifikat.' : `Status ${status} dicatat!`, 'success');
    if (status === 'hadir') {
      window.openModalRefleksi(kegiatanId);
    }
  } catch (e) {
    showToast(e.message, 'error');
    buttons.forEach((b) => { b.disabled = false; });
  }
}

// -------------------------------------------------------------
// Modal Mikro-Refleksi Pembelajaran (Exit Ticket Peserta)
// -------------------------------------------------------------
window.openModalRefleksi = async function (kegiatanId, namaKegiatan = 'Kegiatan KKG') {
  const modal = document.getElementById('modal-refleksi-presensi');
  const content = document.getElementById('modal-refleksi-content');
  if (!modal || !content) return;
  openUiDialog(modal);

  content.innerHTML = `
    <div class="text-center py-8">
      <div class="animate-spin w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full mx-auto mb-3"></div>
      <p class="text-sm text-slate-500">Memeriksa status kehadiran & sertifikat...</p>
    </div>
  `;

  try {
    const res = await api(`/sertifikat/kegiatan/${kegiatanId}/status`);
    const data = res.data;
    const kegiatan = data.kegiatan;
    const cert = data.sertifikat;
    const isIssuedLocked = Boolean(cert && cert.status === 'terbit' && cert.nomor_sertifikat && !cert.nomor_sertifikat.startsWith('DRAFT-'));

    content.innerHTML = `
      <div class="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700 mb-6">
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center text-lg">
            <i class="fas fa-certificate"></i>
          </span>
          <div>
            <h3 class="font-bold text-slate-800 dark:text-slate-100 text-base leading-tight">Mikro-Refleksi & Sertifikat</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-xs">${escapeHtml(kegiatan.nama_kegiatan)}</p>
          </div>
        </div>
        <button type="button" onclick="window.closeRefleksiModal()" aria-label="Tutup modal refleksi" class="text-slate-400 hover:text-slate-600 w-8 h-8 rounded-lg flex items-center justify-center">
          <i class="fas fa-times text-lg"></i>
        </button>
      </div>

      <!-- Status Bar -->
      <div class="grid grid-cols-2 gap-3 mb-6 text-xs">
        <div class="p-3 rounded-2xl ${data.has_attended ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300' : 'bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'}">
          <span class="block text-[11px] font-semibold opacity-75">Status Presensi</span>
          <strong class="font-bold flex items-center gap-1.5 mt-0.5">
            <i class="fas ${data.has_attended ? 'fa-check-circle' : 'fa-times-circle'}"></i>
            ${data.has_attended ? 'Tercatat Hadir' : 'Belum Check-in Hadir'}
          </strong>
        </div>

        <div class="p-3 rounded-2xl ${data.is_fully_signed ? 'bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300' : 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'}">
          <span class="block text-[11px] font-semibold opacity-75">Pengesahan Kedinasan</span>
          <strong class="font-bold flex items-center gap-1.5 mt-0.5">
            <i class="fas ${data.is_fully_signed ? 'fa-stamp' : 'fa-hourglass-half'}"></i>
            ${data.is_fully_signed ? 'Disahkan Pengawas & Ketua' : 'Menunggu Pengesahan'}
          </strong>
        </div>
      </div>

      ${data.can_download ? `
        <!-- Sertifikat Siap -->
        <div class="bg-gradient-to-r from-amber-50 to-emerald-50 dark:from-amber-950/20 dark:to-emerald-950/20 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-5 text-center mb-6">
          <div class="w-12 h-12 bg-amber-500 text-white rounded-2xl flex items-center justify-center mx-auto text-xl mb-2 shadow-md shadow-amber-500/20">
            <i class="fas fa-award"></i>
          </div>
          <h4 class="font-extrabold text-slate-800 dark:text-slate-100 text-base">Sertifikat Resmi Telah Diterbitkan!</h4>
          <p class="text-xs font-mono text-amber-800 dark:text-amber-300 font-bold mt-1">Nomor: ${escapeHtml(cert.nomor_sertifikat)}</p>
          <div class="flex flex-col sm:flex-row gap-2.5 mt-4 justify-center">
            <button type="button" data-absensi-cert-action="preview" data-cert-token="${escapeHtml(cert.token_hash)}" onclick="window.handleAbsensiCertAction(this)" class="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold rounded-xl text-xs sm:text-sm shadow-md shadow-amber-500/20 transition flex items-center justify-center gap-2">
              <i class="fas fa-award"></i>
              <span>Buka & Cetak Sertifikat</span>
            </button>
            <button type="button" data-absensi-cert-action="copy" data-cert-token="${escapeHtml(cert.token_hash)}" onclick="window.handleAbsensiCertAction(this)" class="px-4 py-2.5 bg-white dark:bg-slate-700 hover:bg-slate-50 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 font-semibold rounded-xl text-xs sm:text-sm transition flex items-center justify-center gap-2">
              <i class="fas fa-link"></i>
              <span>Salin Link Verifikasi</span>
            </button>
          </div>
        </div>
      ` : ''}

      ${!data.has_attended ? `
        <div class="p-4 bg-slate-50 dark:bg-slate-700/40 rounded-2xl text-center text-xs text-slate-500 mb-4">
          Anda belum tercatat hadir pada kegiatan ini. Silakan catat kehadiran terlebih dahulu atau pindai QR Code di layar aula KKG.
        </div>
      ` : `
        <!-- Form Exit Ticket Mikro-Refleksi -->
        <form onsubmit="submitRefleksi(event, ${Number(kegiatanId)})" class="space-y-4">
          <div class="bg-slate-50 dark:bg-slate-700/30 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400">
            <strong class="font-bold text-slate-800 dark:text-slate-200 block mb-0.5">${isIssuedLocked ? 'Arsip Mikro-Refleksi (Terkunci)' : 'Syarat Penerbitan Sertifikat:'}</strong>
            ${isIssuedLocked
              ? 'Sertifikat resmi sudah terbit sehingga data mikro-refleksi dikunci untuk menjaga keutuhan dokumen.'
              : 'Isi 3 butir refleksi ringkas (Exit Ticket) di bawah ini sebagai bukti keterlibatan aktif dan pemahaman esensial Anda.'}
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              1. Konsep atau Praktik Baik Baru Apa yang Anda Dapatkan Hari Ini? <span class="text-rose-500">*</span>
            </label>
            <textarea name="refleksi_konsep" required maxlength="2000" ${isIssuedLocked ? 'disabled' : ''} rows="2" placeholder="Contoh: Memahami diferensiasi proses dan perumusan ATP berbasis asesmen awal..." class="w-full px-3.5 py-2.5 border rounded-xl dark:bg-slate-700 dark:border-slate-600 dark:text-white text-xs leading-relaxed disabled:opacity-70">${escapeHtml(cert?.refleksi_konsep || '')}</textarea>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              2. Tantangan Nyata Apa yang Mungkin Dihadapi di Kelas Anda? <span class="text-rose-500">*</span>
            </label>
            <textarea name="refleksi_tantangan" required maxlength="2000" ${isIssuedLocked ? 'disabled' : ''} rows="2" placeholder="Contoh: Mengakomodasi keragaman murid dalam kelas besar dan pembagian waktu..." class="w-full px-3.5 py-2.5 border rounded-xl dark:bg-slate-700 dark:border-slate-600 dark:text-white text-xs leading-relaxed disabled:opacity-70">${escapeHtml(cert?.refleksi_tantangan || '')}</textarea>
          </div>

          <div>
            <label class="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              3. Rencana Aksi Nyata Apa yang Akan Anda Terapkan Pekan Depan? <span class="text-rose-500">*</span>
            </label>
            <textarea name="refleksi_rencana_aksi" required maxlength="2000" ${isIssuedLocked ? 'disabled' : ''} rows="2" placeholder="Contoh: Melakukan diagnostik minat belajar murid dan menyusun modul ajar kelompok..." class="w-full px-3.5 py-2.5 border rounded-xl dark:bg-slate-700 dark:border-slate-600 dark:text-white text-xs leading-relaxed disabled:opacity-70">${escapeHtml(cert?.refleksi_rencana_aksi || '')}</textarea>
          </div>

          <div class="pt-2 flex justify-end gap-2">
            <button type="button" onclick="window.closeRefleksiModal()" class="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold">Tutup</button>
            ${isIssuedLocked ? '' : `
              <button type="submit" class="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-600/20 transition flex items-center gap-1.5">
                <i class="fas fa-save"></i>
                <span>Simpan Mikro-Refleksi</span>
              </button>
            `}
          </div>
        </form>
      `}
    `;
  } catch (e) {
    content.innerHTML = `
      <div class="text-center py-6 text-rose-500 text-sm">
        <i class="fas fa-exclamation-circle text-2xl mb-2"></i>
        <p>${escapeHtml(e.message || 'Gagal memuat status kegiatan')}</p>
        <button type="button" onclick="window.closeRefleksiModal()" class="mt-4 px-4 py-2 bg-slate-100 rounded-xl text-xs">Tutup</button>
      </div>
    `;
  }
};

window.submitRefleksi = async function (e, kegiatanId) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;
  try {
    const res = await api('/sertifikat/refleksi', {
      method: 'POST',
      body: {
        kegiatan_id: kegiatanId,
        refleksi_konsep: form.refleksi_konsep.value,
        refleksi_tantangan: form.refleksi_tantangan.value,
        refleksi_rencana_aksi: form.refleksi_rencana_aksi.value
      }
    });

    showToast(res.message || 'Mikro-refleksi berhasil disimpan!', 'success');
    window.openModalRefleksi(kegiatanId);
  } catch (err) {
    showToast(err.message || 'Gagal menyimpan refleksi', 'error');
    if (btn) btn.disabled = false;
  }
};

// -------------------------------------------------------------
// Modal Pengesahan Digital Ganda (Ketua KKG & Pengawas Pembina)
// -------------------------------------------------------------
window.openModalSignKegiatan = async function (kegiatanId, namaKegiatan = 'Kegiatan KKG') {
  const modal = document.getElementById('modal-sign-kegiatan');
  const content = document.getElementById('modal-sign-content');
  if (!modal || !content) return;
  openUiDialog(modal);

  content.innerHTML = `
    <div class="text-center py-8">
      <div class="animate-spin w-8 h-8 border-3 border-purple-500 border-t-transparent rounded-full mx-auto mb-3"></div>
      <p class="text-sm text-slate-500">Memuat data pengesahan kegiatan...</p>
    </div>
  `;

  try {
    const res = await api(`/sertifikat/kegiatan/${kegiatanId}/status`);
    const k = res.data.kegiatan;
    const signers = res.data.default_signers || {};
    const pinRequired = res.data.signer_pin_required || {};
    const approvalStatus = resolveApprovalStatus(k);
    const isFullySigned = Boolean(k.ttd_ketua_at && k.ttd_pengawas_at);

    const defaultKetuaNama = k.ttd_ketua_nama || signers.ketua?.nama || state.settings?.nama_ketua || state.user?.nama || '';
    const defaultKetuaNip = k.ttd_ketua_nip || signers.ketua?.nip || state.settings?.nip_ketua || state.user?.nip || '';
    const defaultPengawasNama = k.ttd_pengawas_nama || signers.pengawas?.nama || state.settings?.pengawas_nama || '';
    const defaultPengawasNip = k.ttd_pengawas_nip || signers.pengawas?.nip || state.settings?.pengawas_nip || '';
    const isManager = canManageKegiatan();
    const allowKetua = canSignKetua();
    const allowPengawas = canSignPengawas();
    const canSubmitApproval = (isManager || allowKetua) && (approvalStatus === 'draft' || approvalStatus === 'ditolak') && !isFullySigned;
    const canCreateMagicLink = isManager || allowKetua;
    const canReject = (allowKetua || allowPengawas) && approvalStatus !== 'disetujui' && !isFullySigned;
    const namaKkg = state.settings?.nama_kkg || 'KKG';

    content.innerHTML = `
      <div class="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700 mb-4">
        <div class="flex items-center gap-3">
          <span class="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-600 flex items-center justify-center text-lg">
            <i class="fas fa-stamp"></i>
          </span>
          <div>
            <h3 class="font-bold text-slate-800 dark:text-slate-100 text-base leading-tight">Pengesahan Tanda Tangan Ganda</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-xs">${escapeHtml(k.nama_kegiatan)}</p>
          </div>
        </div>
        <button type="button" onclick="window.closeSignKegiatanModal()" aria-label="Tutup modal pengesahan" class="text-slate-400 hover:text-slate-600 w-8 h-8 rounded-lg flex items-center justify-center">
          <i class="fas fa-times text-lg"></i>
        </button>
      </div>

      <!-- Status Alur Pengesahan & Aksi Workflow -->
      <div class="mb-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-700/40 border border-slate-200 dark:border-slate-700">
          <div class="flex items-center gap-2 text-xs">
            <span class="font-semibold text-slate-500 dark:text-slate-400">Status Alur:</span>
            ${renderApprovalBadge(approvalStatus)}
          </div>
          ${canSubmitApproval ? `
            <button type="button" onclick="submitApprovalKegiatan(${Number(kegiatanId)}, this)" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm flex items-center gap-1.5">
              <i class="fas fa-paper-plane text-[10px]"></i><span>Ajukan Pengesahan</span>
            </button>
          ` : ''}
        </div>

        ${approvalStatus === 'ditolak' && k.rejection_note ? `
          <div class="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
            <div class="font-bold flex items-center gap-1.5 mb-1">
              <i class="fas fa-exclamation-triangle text-rose-600"></i>
              <span>Catatan Revisi / Alasan Penolakan:</span>
            </div>
            <p class="leading-relaxed whitespace-pre-line">${escapeHtml(k.rejection_note)}</p>
          </div>
        ` : ''}

        ${isFullySigned ? `
          <div class="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div class="text-xs text-emerald-800 dark:text-emerald-200">
              <strong class="block font-bold">Kedua TTD Sudah Lengkap!</strong>
              <span class="text-[11px] opacity-85">Gunakan tombol ini bila ada peserta yang baru menyelesaikan mikro-refleksi atau pemulihan batch.</span>
            </div>
            <button type="button" onclick="issuePendingCertificates(${Number(kegiatanId)}, this)" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition shadow-sm shrink-0 flex items-center justify-center gap-1.5">
              <i class="fas fa-sync-alt"></i><span>Sinkronkan Sertifikat Tertunda</span>
            </button>
          </div>
        ` : ''}
      </div>

      <!-- Result Box Magic Link WA -->
      <div id="approval-link-result-box" class="hidden mb-5"></div>

      <div class="space-y-5">
        <!-- 1. Ketua KKG Card -->
        <div class="p-4 rounded-2xl border ${k.ttd_ketua_at ? 'bg-blue-50/50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800' : 'bg-slate-50 dark:bg-slate-700/30 border-slate-200 dark:border-slate-700'}">
          <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-2">
              <span class="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center text-xs font-bold">1</span>
              <h4 class="font-bold text-slate-800 dark:text-slate-100 text-sm">Ketua ${escapeHtml(namaKkg)} (Pelaksana)</h4>
            </div>
            ${k.ttd_ketua_at ? `<span class="text-[11px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded-full"><i class="fas fa-check mr-1"></i>Sudah TTD</span>` : `<span class="text-[11px] text-amber-600 bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 rounded-full">Belum TTD</span>`}
          </div>

          ${k.ttd_ketua_at ? `
            <div class="text-xs text-slate-600 dark:text-slate-300 mt-2 space-y-0.5">
              <div>Penanda Tangan: <strong>${escapeHtml(k.ttd_ketua_nama)}</strong></div>
              <div>NIP: ${escapeHtml(k.ttd_ketua_nip || '-')}</div>
              <div class="text-[10px] text-slate-400 mt-1"><i class="fas fa-clock mr-1"></i>${formatDateTime(k.ttd_ketua_at)} (Presensi Terkunci)</div>
            </div>
          ` : `
            ${allowKetua ? `
              <form onsubmit="submitSignKetua(event, ${Number(kegiatanId)})" class="mt-3 space-y-2.5">
                <div class="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Nama &amp; NIP terisi otomatis dari Profil Penandatangan</span>
                  <span class="text-[10px] text-teal-600 font-semibold"><i class="fas fa-magic mr-1"></i>Design by System</span>
                </div>
                <input type="text" name="ttd_nama" required maxlength="150" placeholder="Nama Lengkap Ketua KKG &amp; Gelar" value="${escapeHtml(defaultKetuaNama)}" class="w-full px-3 py-2 border rounded-xl text-xs dark:bg-slate-800 dark:border-slate-600 dark:text-white">
                <input type="text" name="ttd_nip" maxlength="50" placeholder="NIP Ketua KKG" value="${escapeHtml(defaultKetuaNip)}" class="w-full px-3 py-2 border rounded-xl text-xs dark:bg-slate-800 dark:border-slate-600 dark:text-white">
                ${pinRequired.ketua_kkg ? `
                  <div>
                    <label class="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">PIN Pengesahan (6 digit) <span class="text-rose-500">*</span></label>
                    <input type="password" name="pin" required maxlength="6" minlength="6" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" placeholder="Masukkan 6 digit PIN Ketua KKG" class="w-full px-3 py-2 border border-blue-300 rounded-xl text-xs font-mono tracking-widest dark:bg-slate-800 dark:border-blue-700 dark:text-white">
                  </div>
                ` : ''}
                <button type="submit" class="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm">
                  <i class="fas fa-lock mr-1"></i>Kunci Presensi &amp; Bubuhkan TTD Ketua KKG
                </button>
              </form>
            ` : `
              <p class="text-xs text-slate-500 mt-2">Menunggu penandatanganan oleh Ketua ${escapeHtml(namaKkg)}.</p>
            `}
            ${canCreateMagicLink ? `
              <button type="button" onclick="generateApprovalLinkWA(${Number(kegiatanId)}, 'ketua_kkg', this)" class="mt-2.5 w-full py-2 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5">
                <i class="fab fa-whatsapp"></i><span>Buat &amp; Salin Link Pengesahan WA (Ketua KKG)</span>
              </button>
            ` : ''}
          `}
        </div>

        <!-- 2. Pengawas Pembina Card -->
        <div class="p-4 rounded-2xl border ${k.ttd_pengawas_at ? 'bg-teal-50/50 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800' : 'bg-slate-50 dark:bg-slate-700/30 border-slate-200 dark:border-slate-700'}">
          <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-2">
              <span class="w-6 h-6 rounded-full bg-teal-500 text-white flex items-center justify-center text-xs font-bold">2</span>
              <h4 class="font-bold text-slate-800 dark:text-slate-100 text-sm">Pengawas SD Pembina (Pengesahan)</h4>
            </div>
            ${k.ttd_pengawas_at ? `<span class="text-[11px] font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-900/40 px-2 py-0.5 rounded-full"><i class="fas fa-check-double mr-1"></i>Sudah Sah</span>` : `<span class="text-[11px] text-amber-600 bg-amber-100 dark:bg-amber-900/40 px-2 py-0.5 rounded-full">Belum Sah</span>`}
          </div>

          ${k.ttd_pengawas_at ? `
            <div class="text-xs text-slate-600 dark:text-slate-300 mt-2 space-y-0.5">
              <div>Pengawas Pembina: <strong>${escapeHtml(k.ttd_pengawas_nama)}</strong></div>
              <div>NIP: ${escapeHtml(k.ttd_pengawas_nip || '-')}</div>
              <div class="text-[10px] text-slate-400 mt-1"><i class="fas fa-clock mr-1"></i>${formatDateTime(k.ttd_pengawas_at)}</div>
            </div>
          ` : `
            ${allowPengawas ? `
              <form onsubmit="submitSignPengawas(event, ${Number(kegiatanId)})" class="mt-3 space-y-2.5">
                <div class="text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Nama &amp; NIP Pengawas terisi otomatis dari Profil Penandatangan</span>
                  <span class="text-[10px] text-teal-600 font-semibold"><i class="fas fa-magic mr-1"></i>Design by System</span>
                </div>
                <input type="text" name="ttd_nama" required maxlength="150" placeholder="Nama Lengkap Pengawas Pembina &amp; Gelar" value="${escapeHtml(defaultPengawasNama)}" class="w-full px-3 py-2 border rounded-xl text-xs dark:bg-slate-800 dark:border-slate-600 dark:text-white">
                <input type="text" name="ttd_nip" maxlength="50" placeholder="NIP Pengawas Pembina" value="${escapeHtml(defaultPengawasNip)}" class="w-full px-3 py-2 border rounded-xl text-xs dark:bg-slate-800 dark:border-slate-600 dark:text-white">
                ${pinRequired.pengawas ? `
                  <div>
                    <label class="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">PIN Pengesahan (6 digit) <span class="text-rose-500">*</span></label>
                    <input type="password" name="pin" required maxlength="6" minlength="6" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" placeholder="Masukkan 6 digit PIN Pengawas" class="w-full px-3 py-2 border border-teal-300 rounded-xl text-xs font-mono tracking-widest dark:bg-slate-800 dark:border-teal-700 dark:text-white">
                  </div>
                ` : ''}
                <button type="submit" class="w-full py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm">
                  <i class="fas fa-stamp mr-1"></i>Sahkan &amp; Terbitkan Sertifikat Resmi
                </button>
              </form>
            ` : `
              <p class="text-xs text-slate-500 mt-2">Menunggu pengesahan oleh Pengawas SD Pembina.</p>
            `}
            ${canCreateMagicLink ? `
              <button type="button" onclick="generateApprovalLinkWA(${Number(kegiatanId)}, 'pengawas', this)" class="mt-2.5 w-full py-2 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5">
                <i class="fab fa-whatsapp"></i><span>Buat &amp; Salin Link Pengesahan WA (Pengawas)</span>
              </button>
            ` : ''}
          `}
        </div>

        <!-- 3. Tolak & Minta Revisi (Ketua / Pengawas) -->
        ${canReject ? `
          <details class="p-3.5 rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20">
            <summary class="text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer select-none flex items-center gap-1.5">
              <i class="fas fa-rotate-left"></i><span>Tolak &amp; Minta Revisi Kegiatan</span>
            </summary>
            <form onsubmit="submitRejectKegiatan(event, ${Number(kegiatanId)})" class="mt-3 space-y-2.5">
              <textarea name="rejection_note" required minlength="5" maxlength="1000" rows="2" placeholder="Tuliskan catatan revisi yang jelas (minimal 5 karakter)..." class="w-full px-3 py-2 border border-rose-200 dark:border-rose-700 rounded-xl text-xs dark:bg-slate-800 dark:text-white"></textarea>
              <button type="submit" class="w-full py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5">
                <i class="fas fa-ban"></i><span>Kirim Penolakan &amp; Minta Revisi</span>
              </button>
            </form>
          </details>
        ` : ''}

        <button type="button" onclick="window.closeSignKegiatanModal()" class="w-full py-2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-semibold">Tutup</button>
      </div>
    `;
  } catch (e) {
    content.innerHTML = `
      <div class="text-center py-6 text-rose-500 text-sm">
        <i class="fas fa-exclamation-circle text-2xl mb-2"></i>
        <p>${escapeHtml(e.message || 'Gagal memuat panel pengesahan')}</p>
        <button type="button" onclick="window.closeSignKegiatanModal()" class="mt-4 px-4 py-2 bg-slate-100 rounded-xl text-xs">Tutup</button>
      </div>
    `;
  }
};

window.submitApprovalKegiatan = async function (kegiatanId, btn) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;
  try {
    const res = await api(`/sertifikat/kegiatan/${Number(kegiatanId)}/submit-approval`, {
      method: 'POST',
      body: {},
    });
    showToast(res?.message || 'Kegiatan berhasil diajukan untuk pengesahan!', 'success');
    window.openModalSignKegiatan(kegiatanId);
  } catch (err) {
    showToast(err.message || 'Gagal mengajukan pengesahan', 'error');
    if (btn) btn.disabled = false;
  }
};

window.generateApprovalLinkWA = async function (kegiatanId, roleType, btn) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;
  try {
    const res = await api(`/sertifikat/kegiatan/${Number(kegiatanId)}/approval-link`, {
      method: 'POST',
      body: { role_type: roleType },
    });
    const d = res?.data || {};
    const approvalUrl = d.approval_url || '';
    const waMessage = d.wa_message || `Mohon pengesahan sertifikat kegiatan KKG melalui tautan berikut:\n${approvalUrl}`;
    const copied = await copyBroadcastToClipboard(waMessage);
    showToast(
      copied ? 'Link & pesan pengesahan WA berhasil dibuat dan disalin!' : 'Link pengesahan berhasil dibuat!',
      'success'
    );

    const box = document.getElementById('approval-link-result-box');
    if (box) {
      const roleLabel = roleType === 'pengawas' ? 'Pengawas SD Pembina' : 'Ketua KKG';
      const waHref = `https://wa.me/?text=${encodeURIComponent(waMessage)}`;
      window.__lastApprovalWaText = waMessage;
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5 text-xs">
          <div class="flex items-center justify-between gap-2">
            <strong class="font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
              <i class="fab fa-whatsapp text-emerald-600 text-sm"></i>
              <span>Link Pengesahan ${escapeHtml(roleLabel)} Siap</span>
            </strong>
            ${d.expires_at ? `<span class="text-[10px] text-emerald-700 dark:text-emerald-300">Berlaku s.d. ${escapeHtml(formatDateTime(d.expires_at))}</span>` : ''}
          </div>
          <div class="p-2 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200/70 dark:border-emerald-700 font-mono text-[11px] text-slate-700 dark:text-slate-200 break-all">
            ${escapeHtml(approvalUrl)}
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="window.copyLastApprovalWaMessage()" class="flex-1 py-2 px-3 rounded-xl bg-white dark:bg-slate-700 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 font-semibold transition flex items-center justify-center gap-1.5">
              <i class="fas fa-copy"></i><span>Salin Pesan WA</span>
            </button>
            <a href="${escapeHtml(waHref)}" target="_blank" rel="noopener noreferrer" class="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition flex items-center justify-center gap-1.5 shadow-sm">
              <i class="fab fa-whatsapp"></i><span>Kirim via WhatsApp</span>
            </a>
          </div>
        </div>
      `;
    }
  } catch (err) {
    showToast(err.message || 'Gagal membuat link pengesahan WA', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.copyLastApprovalWaMessage = async function () {
  const txt = window.__lastApprovalWaText || '';
  if (!txt) return;
  const ok = await copyBroadcastToClipboard(txt);
  showToast(ok ? 'Pesan WhatsApp pengesahan disalin!' : 'Gagal menyalin pesan.', ok ? 'success' : 'error');
};

window.submitRejectKegiatan = async function (e, kegiatanId) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  const note = (form.rejection_note?.value || '').trim();
  if (note.length < 5) {
    showToast('Catatan revisi minimal 5 karakter.', 'warning');
    return;
  }
  if (btn?.disabled) return;
  const ok = await confirm('Tolak pengesahan dan kembalikan kegiatan ini untuk direvisi?', 'Konfirmasi Tolak Revisi');
  if (!ok) return;
  if (btn) btn.disabled = true;
  try {
    const res = await api(`/sertifikat/kegiatan/${Number(kegiatanId)}/reject`, {
      method: 'POST',
      body: { rejection_note: note },
    });
    showToast(res?.message || 'Kegiatan dikembalikan dengan catatan revisi.', 'success');
    window.openModalSignKegiatan(kegiatanId);
  } catch (err) {
    showToast(err.message || 'Gagal menolak kegiatan', 'error');
    if (btn) btn.disabled = false;
  }
};

window.issuePendingCertificates = async function (kegiatanId, btn) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;
  try {
    const res = await api(`/sertifikat/kegiatan/${Number(kegiatanId)}/issue-pending`, {
      method: 'POST',
      body: {},
    });
    const issued = res?.data?.sertifikat_issued ?? 0;
    showToast(
      res?.message || (issued > 0 ? `${issued} sertifikat tertunda berhasil diterbitkan!` : 'Semua sertifikat peserta yang memenuhi syarat sudah terbit.'),
      'success'
    );
  } catch (err) {
    showToast(err.message || 'Gagal menyinkronkan sertifikat tertunda', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.submitSignKetua = async function (e, kegiatanId) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  if (btn?.disabled) return;
  const pinInput = form.querySelector('input[name="pin"]');
  const pin = pinInput ? pinInput.value.trim() : undefined;
  if (pinInput && !/^\d{6}$/.test(pin || '')) {
    showToast('PIN pengesahan wajib berupa 6 digit angka.', 'warning');
    return;
  }
  const ok = await confirm('Kunci presensi kegiatan ini dan bubuhkan TTD Ketua KKG? Aksi ini bersifat permanen dan tidak dapat ditimpa ulang.', 'Konfirmasi TTD Ketua KKG');
  if (!ok) return;
  if (btn) btn.disabled = true;
  try {
    const body = {
      ttd_nama: form.ttd_nama.value,
      ttd_nip: form.ttd_nip?.value || '',
    };
    if (pin !== undefined) body.pin = pin;
    const res = await api(`/sertifikat/kegiatan/${kegiatanId}/sign-ketua`, {
      method: 'POST',
      body,
    });
    showToast(res.message || 'Tanda tangan Ketua KKG berhasil dibubuhkan!', 'success');
    window.openModalSignKegiatan(kegiatanId);
  } catch (err) {
    showToast(err.message || 'Gagal menandatangani kegiatan', 'error');
    if (btn) btn.disabled = false;
  }
};

window.submitSignPengawas = async function (e, kegiatanId) {
  e.preventDefault();
  const form = e.target;
  const btn = form.querySelector('button[type="submit"]');
  if (btn?.disabled) return;
  const pinInput = form.querySelector('input[name="pin"]');
  const pin = pinInput ? pinInput.value.trim() : undefined;
  if (pinInput && !/^\d{6}$/.test(pin || '')) {
    showToast('PIN pengesahan wajib berupa 6 digit angka.', 'warning');
    return;
  }
  const ok = await confirm('Sahkan kegiatan ini sebagai Pengawas Pembina dan terbitkan sertifikat resmi untuk seluruh peserta yang memenuhi syarat?', 'Konfirmasi Pengesahan Pengawas');
  if (!ok) return;
  if (btn) btn.disabled = true;
  try {
    const body = {
      ttd_nama: form.ttd_nama.value,
      ttd_nip: form.ttd_nip?.value || '',
    };
    if (pin !== undefined) body.pin = pin;
    const res = await api(`/sertifikat/kegiatan/${kegiatanId}/sign-pengawas`, {
      method: 'POST',
      body,
    });
    showToast(res.message || 'Sertifikat resmi berhasil disahkan oleh Pengawas!', 'success');
    window.openModalSignKegiatan(kegiatanId);
  } catch (err) {
    showToast(err.message || 'Gagal mengesahkan kegiatan', 'error');
    if (btn) btn.disabled = false;
  }
};

// -------------------------------------------------------------
// Legacy Functions (Daftar Hadir, Rekap, QR Code Scanner/Display)
// -------------------------------------------------------------
window.viewAbsensi = async function (kegiatanId, nama) {
  try {
    const res = await api(`/absensi/kegiatan/${kegiatanId}/absensi`);
    const container = document.getElementById('absensi-detail');
    container.classList.remove('hidden');
    const rows = Array.isArray(res.data) ? res.data : [];
    const countHadir = rows.filter(a => (a.status || 'hadir') === 'hadir').length;
    const countIzin = rows.filter(a => a.status === 'izin').length;
    const countSakit = rows.filter(a => a.status === 'sakit').length;
    const renderStatusBadge = (st) => {
      const s = String(st || 'hadir').toLowerCase();
      if (s === 'izin') return '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Izin</span>';
      if (s === 'sakit') return '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300">Sakit</span>';
      return '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">Hadir</span>';
    };
    container.innerHTML = `
      <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 border dark:border-gray-700">
        <h3 class="font-bold text-gray-800 dark:text-gray-100 mb-4 flex items-center gap-2">
          <i class="fas fa-list text-purple-500"></i>
          <span>Daftar Hadir: ${escapeHtml(nama)}</span>
        </h3>
        ${rows.length > 0 ? `
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead><tr class="bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300"><th class="px-4 py-3 text-left">No</th><th class="px-4 py-3 text-left">Nama</th><th class="px-4 py-3 text-left">NIP</th><th class="px-4 py-3 text-left">Sekolah</th><th class="px-4 py-3 text-center">Status</th><th class="px-4 py-3 text-left">Waktu Check-in</th></tr></thead>
              <tbody>${rows.map((a, i) => `<tr class="border-t dark:border-gray-700 text-gray-700 dark:text-gray-200"><td class="px-4 py-3">${i + 1}</td><td class="px-4 py-3 font-medium">${escapeHtml(a.nama)}</td><td class="px-4 py-3">${escapeHtml(a.nip || '-')}</td><td class="px-4 py-3">${escapeHtml(a.sekolah || '-')}</td><td class="px-4 py-3 text-center">${renderStatusBadge(a.status)}</td><td class="px-4 py-3">${formatDateTime(a.waktu_checkin)}</td></tr>`).join('')}</tbody>
            </table>
          </div>
          <div class="mt-4 flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-300">
            <span>Hadir: <strong class="text-emerald-600 dark:text-emerald-400">${countHadir}</strong></span>
            <span>Izin: <strong class="text-amber-600 dark:text-amber-400">${countIzin}</strong></span>
            <span>Sakit: <strong class="text-orange-600 dark:text-orange-400">${countSakit}</strong></span>
            <span>Total tercatat: <strong>${rows.length}</strong> orang</span>
          </div>
        ` : '<p class="text-gray-400 text-center py-6">Belum ada yang check-in.</p>'}
      </div>`;
    container.scrollIntoView({ behavior: 'smooth' });
  } catch (e) { showToast(e.message, 'error'); }
}

window.showRekapAbsensi = async function () {
  try {
    const res = await api('/absensi/rekap');
    const container = document.getElementById('rekap-container');
    container.classList.toggle('hidden');
    if (container.classList.contains('hidden')) return;

    const isAdmin = canManageKegiatan();

    container.innerHTML = `
      <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6 border dark:border-gray-700">
        <div class="flex justify-between items-center mb-4">
          <h3 class="font-bold text-gray-800 dark:text-gray-100"><i class="fas fa-chart-bar text-purple-500 mr-2"></i>Rekap Kehadiran</h3>
          ${isAdmin ? `
          <button onclick="exportRekapCSV()" class="px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium">
            <i class="fas fa-download mr-1"></i>Export CSV
          </button>` : ''}
        </div>
        
        <!-- Status Legend -->
        <div class="flex flex-wrap gap-4 mb-4 text-sm">
          <span class="flex items-center gap-1 text-gray-600 dark:text-gray-300"><span class="w-3 h-3 bg-green-500 rounded-full"></span>Hadir</span>
          <span class="flex items-center gap-1 text-gray-600 dark:text-gray-300"><span class="w-3 h-3 bg-yellow-500 rounded-full"></span>Izin</span>
          <span class="flex items-center gap-1 text-gray-600 dark:text-gray-300"><span class="w-3 h-3 bg-orange-500 rounded-full"></span>Sakit</span>
          <span class="flex items-center gap-1 text-gray-600 dark:text-gray-300"><span class="w-3 h-3 bg-red-500 rounded-full"></span>Alpha</span>
        </div>
        
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                <th class="px-4 py-3 text-left">Nama</th>
                <th class="px-4 py-3 text-left">Sekolah</th>
                <th class="px-3 py-3 text-center text-green-600"><i class="fas fa-check"></i></th>
                <th class="px-3 py-3 text-center text-yellow-600"><i class="fas fa-file-alt"></i></th>
                <th class="px-3 py-3 text-center text-orange-600"><i class="fas fa-medkit"></i></th>
                <th class="px-3 py-3 text-center text-red-600"><i class="fas fa-times"></i></th>
                <th class="px-4 py-3 text-center">Total</th>
                <th class="px-4 py-3 text-center">% Hadir</th>
              </tr>
            </thead>
            <tbody>
              ${res.data?.map(r => {
      const hadir = Number(r.total_hadir ?? r.hadir ?? 0);
      const izin = Number(r.total_izin ?? r.izin ?? 0);
      const sakit = Number(r.total_sakit ?? r.sakit ?? 0);
      const alpha = Number(r.total_alpha ?? 0);
      const total = Number(r.total_kegiatan ?? 0);
      const pct = total > 0 ? Math.round((hadir / total) * 100) : 0;
      return `
                  <tr class="border-t dark:border-gray-700 text-gray-700 dark:text-gray-200">
                    <td class="px-4 py-3 font-medium">${escapeHtml(r.nama)}</td>
                    <td class="px-4 py-3 text-gray-500 dark:text-gray-400">${escapeHtml(r.sekolah || '-')}</td>
                    <td class="px-3 py-3 text-center font-bold text-green-600">${hadir}</td>
                    <td class="px-3 py-3 text-center text-yellow-600">${izin}</td>
                    <td class="px-3 py-3 text-center text-orange-600">${sakit}</td>
                    <td class="px-3 py-3 text-center text-red-600">${alpha}</td>
                    <td class="px-4 py-3 text-center">${total}</td>
                    <td class="px-4 py-3 text-center font-bold ${pct >= 75 ? 'text-green-600' : pct >= 50 ? 'text-yellow-600' : 'text-red-600'}">${pct}%</td>
                  </tr>
                `;
    }).join('') || ''}
            </tbody>
          </table>
        </div>
      </div>`;
    container.scrollIntoView({ behavior: 'smooth' });
  } catch (e) { showToast(e.message, 'error'); }
}

window.exportRekapCSV = async function () {
  try {
    showToast('Menyiapkan file rekap absensi...');
    const res = await fetch('/api/absensi/rekap/export?format=csv', { credentials: 'same-origin' });
    if (!res.ok) throw new Error('Gagal mengunduh rekap absensi');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap_absensi_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    showToast('Rekap absensi berhasil diunduh!', 'success');
  } catch (e) {
    showToast(e.message || 'Gagal mengunduh rekap CSV', 'error');
  }
}

window.showQRCode = async function (kegiatanId) {
  const modal = document.getElementById('qr-display-modal');
  const content = document.getElementById('qr-display-content');
  modal.classList.remove('hidden');

  content.innerHTML = `
        <div class="py-8">
            <div class="animate-spin w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full mx-auto mb-4"></div>
            <p class="text-gray-500 dark:text-gray-400">Menghasilkan QR code...</p>
        </div>
    `;

  try {
    const res = await api(`/absensi/kegiatan/${kegiatanId}/qr?expiry=120`);
    const data = res.data;

    content.innerHTML = `
            <div class="p-4 bg-white rounded-xl inline-block shadow-inner mb-4">
                <img src="${data.qr_image}" alt="QR Code" class="w-64 h-64 mx-auto">
            </div>
            <h4 class="font-bold text-lg text-gray-800 dark:text-gray-100 mb-1">${escapeHtml(data.nama_kegiatan)}</h4>
            <p class="text-sm text-gray-500 dark:text-gray-400 mb-2">${formatDate(data.tanggal)}</p>
            <p class="text-xs text-amber-600 dark:text-amber-400 mb-4">
                <i class="fas fa-clock mr-1"></i>Berlaku selama ${data.expires_in_minutes} menit
            </p>
            <div class="bg-gray-50 dark:bg-gray-700/50 p-3 rounded-xl text-left text-xs text-gray-500 dark:text-gray-400 font-mono break-all mb-4">
                ${escapeHtml(data.qr_data)}
            </div>
            <button type="button" data-qr-data="${escapeHtml(data.qr_data)}" onclick="window.copyQrDataFromBtn(this)" class="w-full py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg text-sm font-medium transition">
                <i class="fas fa-copy mr-1"></i>Salin Kode QR
            </button>
        `;
  } catch (e) {
    content.innerHTML = `
            <div class="py-8 text-red-500">
                <i class="fas fa-exclamation-circle text-4xl mb-2"></i>
                <p>Gagal menghasilkan QR code</p>
                <p class="text-sm text-gray-500 mt-1">${escapeHtml(e.message)}</p>
            </div>
        `;
  }
}

window.closeQRDisplay = function () {
  document.getElementById('qr-display-modal').classList.add('hidden');
}

async function stopQrCamera() {
  if (_qrScanRafId) {
    cancelAnimationFrame(_qrScanRafId);
    _qrScanRafId = null;
  }
  if (_qrCameraStream) {
    try { _qrCameraStream.getTracks().forEach(t => t.stop()); } catch {}
    _qrCameraStream = null;
  }
  if (_qrHtml5Instance) {
    try {
      await _qrHtml5Instance.stop();
      _qrHtml5Instance.clear();
    } catch {}
    _qrHtml5Instance = null;
  }
  _qrScanLocked = false;
}

async function handleDetectedQrCode(decodedText) {
  if (_qrScanLocked) return;
  const code = String(decodedText || '').trim();
  if (!code) return;
  _qrScanLocked = true;
  await stopQrCamera();
  const input = document.getElementById('manual-qr-input');
  if (input) input.value = code;
  const statusEl = document.getElementById('qr-camera-status');
  if (statusEl) {
    statusEl.textContent = 'QR berhasil dipindai! Memverifikasi...';
    statusEl.className = 'text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-2';
  }
  await window.processManualQR();
}

async function startQrCameraScan() {
  await stopQrCamera();
  const mountEl = document.getElementById('qr-camera-mount');
  const statusEl = document.getElementById('qr-camera-status');
  const startBtn = document.getElementById('btn-start-qr-camera');
  if (!mountEl) return;

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    if (statusEl) statusEl.textContent = 'Perangkat/browser tidak mendukung akses kamera. Gunakan input kode manual di bawah.';
    return;
  }

  if (startBtn) startBtn.disabled = true;
  if (statusEl) {
    statusEl.textContent = 'Menyalakan kamera pemindai QR...';
    statusEl.className = 'text-xs text-slate-500 dark:text-slate-300 mt-2';
  }

  // Jalur 1: Native BarcodeDetector API (Chrome/Edge/Android — instan & ringan)
  if (typeof window.BarcodeDetector === 'function') {
    try {
      const supported = typeof window.BarcodeDetector.getSupportedFormats === 'function'
        ? await window.BarcodeDetector.getSupportedFormats()
        : ['qr_code'];
      if (supported.includes('qr_code')) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        _qrCameraStream = stream;
        mountEl.innerHTML = '<video id="qr-native-video" playsinline autoplay muted class="w-full h-56 object-cover rounded-xl bg-black"></video>';
        const video = document.getElementById('qr-native-video');
        video.srcObject = stream;
        await video.play();
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        if (statusEl) statusEl.textContent = 'Arahkan kamera ke QR Code Presensi KKG...';
        if (startBtn) startBtn.disabled = false;

        const scanFrame = async () => {
          if (!_qrCameraStream || !video.isConnected) return;
          try {
            if (video.readyState >= 2) {
              const codes = await detector.detect(video);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                await handleDetectedQrCode(codes[0].rawValue);
                return;
              }
            }
          } catch {}
          _qrScanRafId = requestAnimationFrame(scanFrame);
        };
        _qrScanRafId = requestAnimationFrame(scanFrame);
        return;
      }
    } catch (nativeErr) {
      await stopQrCamera();
      if (nativeErr?.name === 'NotAllowedError' || nativeErr?.name === 'PermissionDeniedError') {
        if (statusEl) {
          statusEl.textContent = 'Izin kamera ditolak. Aktifkan izin kamera atau masukkan kode QR manual di bawah.';
          statusEl.className = 'text-xs text-amber-600 dark:text-amber-400 mt-2';
        }
        if (startBtn) startBtn.disabled = false;
        return;
      }
    }
  }

  // Jalur 2: Fallback lazy CDN html5-qrcode (Safari iOS / Firefox)
  try {
    await ensureExternalLib('html5qrcode');
    if (typeof window.Html5Qrcode !== 'function') throw new Error('Pemindai kamera tidak tersedia');
    mountEl.innerHTML = '<div id="qr-html5-region" class="w-full rounded-xl overflow-hidden bg-black"></div>';
    const scanner = new window.Html5Qrcode('qr-html5-region');
    _qrHtml5Instance = scanner;
    await scanner.start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 210, height: 210 } },
      (decodedText) => { handleDetectedQrCode(decodedText); },
      () => {}
    );
    if (statusEl) statusEl.textContent = 'Arahkan kamera ke QR Code Presensi KKG...';
  } catch (err) {
    await stopQrCamera();
    if (statusEl) {
      statusEl.textContent = 'Kamera tidak dapat dibuka (' + (err?.message || 'periksa izin kamera') + '). Gunakan kode QR manual di bawah.';
      statusEl.className = 'text-xs text-amber-600 dark:text-amber-400 mt-2';
    }
  } finally {
    if (startBtn) startBtn.disabled = false;
  }
}

window.startQrCameraScan = startQrCameraScan;

window.showQRScanner = function () {
  const modal = document.getElementById('qr-scanner-modal');
  const reader = document.getElementById('qr-reader');
  modal.classList.remove('hidden');

  reader.innerHTML = `
        <div class="space-y-4">
            <div class="p-3 bg-slate-900/5 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                <div id="qr-camera-mount" class="min-h-[180px] flex flex-col items-center justify-center rounded-xl bg-slate-950/90 text-slate-300 overflow-hidden">
                    <i class="fas fa-camera text-3xl mb-2 text-emerald-400"></i>
                    <span class="text-xs px-4">Siap memindai QR Code Presensi dengan kamera</span>
                </div>
                <p id="qr-camera-status" class="text-xs text-slate-500 dark:text-slate-300 mt-2">Memulai kamera...</p>
                <button type="button" id="btn-start-qr-camera" onclick="window.startQrCameraScan()" class="mt-2 px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-xs font-semibold text-slate-800 dark:text-slate-100 transition cursor-pointer">
                    <i class="fas fa-video mr-1"></i>Mulai Ulang Kamera
                </button>
            </div>
            <div class="p-4 bg-gray-50 dark:bg-gray-700 rounded-xl text-center">
                <p class="text-xs text-gray-600 dark:text-gray-300 mb-2">
                    Atau masukkan / tempel kode QR secara manual:
                </p>
                <input type="text" id="manual-qr-input" placeholder="kkg-absensi:..." class="w-full px-4 py-2.5 border rounded-xl mb-3 dark:bg-gray-800 dark:border-gray-600 dark:text-white text-xs font-mono">
                <button type="button" onclick="processManualQR()" class="w-full py-2.5 bg-green-500 hover:bg-green-600 text-white rounded-xl font-bold text-sm transition cursor-pointer">
                    <i class="fas fa-check mr-2"></i>Check-in dengan Kode
                </button>
            </div>
        </div>
    `;

  startQrCameraScan();
}

window.processManualQR = async function () {
  const input = document.getElementById('manual-qr-input');
  const qrData = input?.value?.trim();

  if (!qrData) {
    showToast('Masukkan kode QR', 'error');
    return;
  }

  const result = document.getElementById('qr-result');
  result.classList.remove('hidden');
  result.innerHTML = `
        <div class="flex items-center justify-center py-4">
            <div class="animate-spin w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full"></div>
            <span class="ml-2 text-gray-600 dark:text-gray-300">Memverifikasi QR code...</span>
        </div>
    `;

  try {
    const verifyRes = await api('/absensi/verify-qr', {
      method: 'POST',
      body: { qr_data: qrData }
    });

    if (!verifyRes.data.valid) {
      result.innerHTML = `
                <div class="text-center text-red-600 dark:text-red-400">
                    <i class="fas fa-times-circle text-3xl mb-2"></i>
                    <p class="font-bold">${escapeHtml(verifyRes.data.error || 'QR code tidak valid')}</p>
                    ${verifyRes.data.expired ? '<p class="text-sm text-gray-500">QR code sudah kadaluarsa. Minta admin untuk generate QR baru.</p>' : ''}
                </div>
            `;
      return;
    }

    const kegiatan = verifyRes.data.kegiatan;
    result.innerHTML = `
            <div class="text-center">
                <div class="w-12 h-12 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-3">
                    <i class="fas fa-calendar-check text-2xl text-green-600 dark:text-green-400"></i>
                </div>
                <h4 class="font-bold text-gray-800 dark:text-gray-100">${escapeHtml(kegiatan.nama_kegiatan)}</h4>
                <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">${formatDate(kegiatan.tanggal)}</p>
                <button type="button" data-qr-data="${escapeHtml(qrData)}" onclick="window.confirmQRCheckinFromBtn(this)" class="w-full py-3 bg-green-500 hover:bg-green-600 text-white rounded-xl font-bold transition">
                    <i class="fas fa-check mr-2"></i>Konfirmasi Check-in
                </button>
            </div>
        `;
  } catch (e) {
    result.innerHTML = `
            <div class="text-center text-red-600 dark:text-red-400">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <p>${escapeHtml(e.message || 'Gagal memverifikasi QR code')}</p>
            </div>
        `;
  }
}

window.confirmQRCheckin = async function (qrData) {
  const result = document.getElementById('qr-result');

  result.innerHTML = `
        <div class="flex items-center justify-center py-4">
            <div class="animate-spin w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full"></div>
            <span class="ml-2 text-gray-600 dark:text-gray-300">Memproses check-in...</span>
        </div>
    `;

  try {
    const res = await api('/absensi/checkin/qr', {
      method: 'POST',
      body: { qr_data: qrData }
    });

    const kegiatanId = res.data?.kegiatan_id;

    result.innerHTML = `
            <div class="text-center">
                <div class="w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto mb-4">
                    <i class="fas fa-check text-3xl text-green-600 dark:text-green-400"></i>
                </div>
                <h4 class="font-bold text-gray-800 dark:text-gray-100 mb-2">Check-in Berhasil!</h4>
                <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">${escapeHtml(res.data?.nama_kegiatan || 'Kegiatan')}</p>
                <div class="flex gap-2">
                  <button onclick="closeQRScanner()" class="flex-1 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-xl font-medium text-xs dark:text-gray-200">
                      Tutup
                  </button>
                  ${kegiatanId ? `
                  <button onclick="closeQRScanner(); window.openModalRefleksi(${kegiatanId})" class="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs">
                      Isi Refleksi
                  </button>` : ''}
                </div>
            </div>
        `;

    showToast('Check-in berhasil!', 'success');
  } catch (e) {
    result.innerHTML = `
            <div class="text-center text-red-600 dark:text-red-400">
                <i class="fas fa-times-circle text-3xl mb-2"></i>
                <p>${escapeHtml(e.message || 'Gagal check-in')}</p>
                <button onclick="showQRScanner()" class="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg text-sm">
                    Coba Lagi
                </button>
            </div>
        `;
  }
}

window.copyQrDataFromBtn = function (btn) {
  const code = btn?.dataset?.qrData;
  if (!code) return;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(code).then(() => showToast('Kode QR disalin!', 'success')).catch(() => {
      promptDialog({
        title: 'Salin Kode QR',
        message: 'Browser membatasi salin otomatis. Salin kode di bawah ini secara manual:',
        confirmText: 'Tutup',
        hideCancel: true,
        fields: [{ name: 'code', label: 'Kode QR Presensi', value: code, readOnly: true }]
      });
    });
  } else {
    promptDialog({
      title: 'Salin Kode QR',
      message: 'Salin kode di bawah ini secara manual:',
      confirmText: 'Tutup',
      hideCancel: true,
      fields: [{ name: 'code', label: 'Kode QR Presensi', value: code, readOnly: true }]
    });
  }
};

window.confirmQRCheckinFromBtn = function (btn) {
  const code = btn?.dataset?.qrData;
  if (code) window.confirmQRCheckin(code);
};

window.closeQRScanner = function () {
  stopQrCamera();
  document.getElementById('qr-scanner-modal').classList.add('hidden');
  document.getElementById('qr-reader').innerHTML = '';
  document.getElementById('qr-result').classList.add('hidden');
}
