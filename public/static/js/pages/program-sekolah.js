import { api } from '../api.js';
import { state } from '../state.js';
import { renderLockedFeature } from '../components.js';
import { setGenerationNotice } from '../ai-generation-notice.js';
import { showToast, showLoading, hideLoading, escapeHtml, populateAiModelSelect, renderTahunAjaranOptions, openAiLiveMonitor, closeAiLiveMonitor, streamPost, hasActiveAiJob } from '../utils.js';
import { openUiDialog, closeUiDialog } from '../ui-dialog.js';
import { PROGRAM_TEMPLATES, getRegionalProgramTemplates, getRegionalProgramTemplateById } from './program-sekolah/templates.js';
import { renderProgramCanvas, syncCanvasToProgramData } from './program-sekolah/renderers.js';
import { downloadProgramDocx, downloadProgramLampiranOnlyDocx, downloadKaldikExcel, saveProgramToArchive, openProgramArchiveDrawer } from './program-sekolah/downloaders.js';
import { getDefaultOrganizationCity, isPurwakartaRegion } from '../lib/region-profile.js';

let currentProgramData = null;
let currentProgramInput = null;
let currentArchiveId = null;
let currentSchoolKopSuratUrl = null;
let selectedTemplateId = 'kokurikuler-p5';
let activeProgramTab = 'all';

const PROGRAM_DRAFT_LEGACY_KEY = 'kkg_program_sekolah_draft_v1';

function getProgramDraftKey() {
  const uid = window.state?.user?.id;
  return uid ? `kkg_program_sekolah_draft_v1_u${uid}` : 'kkg_program_sekolah_draft_v1_anon';
}

function saveProgramDraftLocally(data, archiveId = null, { synced = false } = {}) {
  if (!data || !data.metadata) return;
  try {
    // Hapus key global lama agar tidak bocor lintas akun pada komputer bersama
    localStorage.removeItem(PROGRAM_DRAFT_LEGACY_KEY);
    localStorage.setItem(getProgramDraftKey(), JSON.stringify({
      savedAt: new Date().toISOString(),
      archiveId: archiveId || null,
      synced: Boolean(synced),
      data,
    }));
    const badge = document.getElementById('program-autosave-status');
    if (badge) {
      const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      badge.textContent = synced ? `Tersimpan di Arsip (${timeStr})` : `Draf tersimpan otomatis (${timeStr})`;
      badge.classList.remove('hidden');
    }
  } catch (_) {}
}

function loadProgramDraftLocally() {
  try {
    // Bersihkan key global lama tanpa memulihkannya (mencegah kebocoran lintas akun)
    localStorage.removeItem(PROGRAM_DRAFT_LEGACY_KEY);
    const raw = localStorage.getItem(getProgramDraftKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.data && parsed.data.metadata) return parsed;
  } catch (_) {}
  return null;
}

function clearProgramDraftLocally() {
  try {
    localStorage.removeItem(PROGRAM_DRAFT_LEGACY_KEY);
    localStorage.removeItem(getProgramDraftKey());
  } catch (_) {}
}

function updateSaveArchiveButtonLabel() {
  const btn = document.getElementById('btn-save-archive');
  if (!btn) return;
  const label = btn.querySelector('span');
  if (label) {
    label.textContent = currentArchiveId ? 'Perbarui Arsip' : 'Simpan ke Arsip';
  }
}

/**
 * Render main page HTML layout
 */
export function renderProgramSekolah() {
  if (!state.user) {
    return renderLockedFeature(
      'Program Kerja & Pembiasaan Sekolah',
      'Fitur ini khusus untuk pendidik terdaftar. Silakan login untuk menyusun dokumen Program Sekolah (Kokurikuler 8 Dimensi, 7 KAIH, Hari Belajar Guru, Literasi, UKS, Adiwiyata, hingga Kalender Pendidikan Excel) siap cetak.',
      ['9 Template Program Sekolah Resmi', 'Ekspor Word (.docx) & Kaldik Excel (.xlsx)', 'Pengesahan Otomatis & Arsip Pribadi', 'Siap Edit Langsung di Kanvas']
    );
  }

  return `
    <div class="animate-fade-in max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6" id="program-sekolah-page">

      <!-- =================================================================== -->
      <!-- VIEW 1: SINGLE-SCREEN MASTER-DETAIL WORKSPACE (Opsi 1A)             -->
      <!-- =================================================================== -->
      <div id="program-form-view">
      
      <!-- Slim Top Header Banner (Theme-Adaptive) -->
      <div class="no-print print:hidden relative bg-gradient-to-r from-teal-600 to-teal-700 rounded-2xl px-5 py-4 text-white shadow-md overflow-hidden mb-4 border border-teal-500/20">
        <div class="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2 mb-1">
              <span class="inline-flex items-center gap-1.5 bg-white/15 border border-white/25 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white">
                <i class="fa-solid fa-wand-magic-sparkles text-amber-300 text-[10px]"></i>
                <span>Program Sekolah Dasar</span>
              </span>
              <span class="bg-black/20 text-[10px] px-2 py-0.5 rounded-full font-mono text-white/90">BSKAP / Merdeka</span>
            </div>
            <h1 class="text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-tight">
              Program Kerja &amp; Pembiasaan Sekolah
            </h1>
            <p class="text-white/85 text-xs mt-0.5">
              Pilih salah satu dari 9 jenis program di bawah, sesuaikan parameter di kanan, lalu susun dokumen resmi siap cetak.
            </p>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button type="button" id="btn-open-archive"
                    class="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 active:scale-95 text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-white/25 backdrop-blur-xs transition-all cursor-pointer">
              <i class="fa-solid fa-folder-open text-white/90"></i>
              <span>Riwayat Dokumen</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Active Document Resume Strip (Muncul saat kembali ke Form dari Kanvas Dokumen) -->
      <div id="program-active-doc-bar" class="no-print print:hidden hidden mb-4 bg-teal-50 border border-teal-500/20 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <i class="fa-solid fa-file-lines text-xs"></i>
          </div>
          <div class="min-w-0">
            <p class="text-xs font-bold text-teal-950 truncate" id="program-active-doc-title">Dokumen Program Aktif</p>
            <p class="text-[11px] text-teal-700">Anda sedang mengubah form. Dokumen aktif tetap aman di kanvas.</p>
          </div>
        </div>
        <button type="button" id="btn-resume-active-doc"
                class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors shrink-0 cursor-pointer">
          <span>Kembali ke Kanvas Dokumen</span>
          <i class="fa-solid fa-arrow-right text-[11px]"></i>
        </button>
      </div>

      <!-- Auto-Save Draft Restore Banner (Hidden unless local draft exists) -->
      <div id="program-draft-restore-banner" class="no-print print:hidden hidden mb-4 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <i class="fa-solid fa-clock-rotate-left text-xs"></i>
          </div>
          <div>
            <p class="text-xs font-bold text-amber-950">Draf Program Sekolah Terakhir Tersedia</p>
            <p class="text-[11px] text-amber-800" id="program-draft-restore-meta">Anda memiliki draf lokal yang belum ditutup.</p>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" id="btn-restore-draft"
                  class="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer">
            Pulihkan Draf
          </button>
          <button type="button" id="btn-dismiss-draft"
                  class="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-semibold transition-colors cursor-pointer">
            Hapus Draf
          </button>
        </div>
      </div>

      <!-- Full-Width Collapsible Identity Bar (Collapsed by default so 9 Program Cards appear immediately above the fold) -->
      <div class="mb-4 fw-identity-card">
        <details id="program-identity-disclosure" class="group rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
          <summary class="list-none cursor-pointer select-none px-4 py-3 bg-white hover:bg-slate-50/90 transition-colors flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <span class="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 border border-teal-500/20 flex items-center justify-center shrink-0">
                <i class="fa-solid fa-school text-xs"></i>
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-bold text-slate-900">Identitas Sekolah &amp; Pengesahan</span>
                  <span id="program-identity-status-badge" class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Terisi Otomatis</span>
                </div>
                <p class="text-xs text-slate-600 truncate mt-0.5" id="program-identity-summary-chip">Memuat data identitas...</p>
              </div>
            </div>
            <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-500/20 shrink-0 transition-colors">
              <span class="group-open:hidden">Ubah Identitas</span>
              <span class="hidden group-open:inline">Tutup Identitas</span>
              <i class="fa-solid fa-chevron-down text-[10px] transition-transform duration-200 group-open:rotate-180"></i>
            </span>
          </summary>

          <div class="p-4 sm:p-5 border-t border-slate-200/80 bg-slate-50/40 space-y-5">
            <!-- 3-Column Full-Width Spacious Grid on Desktop -->
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">

              <!-- Kolom 1: Satuan Pendidikan -->
              <div class="bg-white p-4 rounded-xl border border-slate-200/80 space-y-3">
                <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Satuan Pendidikan</p>
                <div class="min-w-0">
                  <label for="inp-nama-sekolah" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Nama Satuan Pendidikan</label>
                  <input type="text" id="inp-nama-sekolah" list="program-daftar-sekolah-list" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="SD Negeri ...">
                  <datalist id="program-daftar-sekolah-list"></datalist>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div class="min-w-0">
                    <label for="inp-tahun-ajaran" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Tahun Ajaran</label>
                    <select id="inp-tahun-ajaran" class="w-full min-w-0 px-2.5 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500">
                      ${renderTahunAjaranOptions()}
                    </select>
                  </div>
                  <div class="min-w-0">
                    <label for="inp-jenjang" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Jenjang</label>
                    <select id="inp-jenjang" class="w-full min-w-0 px-2.5 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500">
                      <option value="Sekolah Dasar (SD)" selected>Sekolah Dasar (SD)</option>
                    </select>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div class="min-w-0">
                    <label for="inp-kota" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Kabupaten / Kota</label>
                    <input type="text" id="inp-kota" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" value="${escapeHtml(getDefaultOrganizationCity())}" placeholder="Kabupaten / Kota">
                  </div>
                  <div class="min-w-0">
                    <label for="inp-tanggal-pengesahan" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Tgl Pengesahan</label>
                    <input type="text" id="inp-tanggal-pengesahan" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="14 Juli 2026">
                  </div>
                </div>
              </div>

              <!-- Kolom 2: Penyusun & Kepala Sekolah -->
              <div class="bg-white p-4 rounded-xl border border-slate-200/80 space-y-3">
                <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Penyusun &amp; Kepala Sekolah</p>
                <div class="grid grid-cols-2 gap-3">
                  <div class="min-w-0">
                    <label for="inp-penyusun" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Nama Penyusun</label>
                    <input type="text" id="inp-penyusun" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Nama Penyusun">
                  </div>
                  <div class="min-w-0">
                    <label for="inp-nip-penyusun" class="block text-xs font-semibold text-slate-700 mb-1 truncate">NIP Penyusun</label>
                    <input type="text" id="inp-nip-penyusun" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Opsional">
                  </div>
                </div>
                <div class="min-w-0">
                  <label for="inp-jabatan-penyusun" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Jabatan Penyusun</label>
                  <input type="text" id="inp-jabatan-penyusun" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" value="Koordinator Program" placeholder="Koordinator Program">
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div class="min-w-0">
                    <label for="inp-kepala-sekolah" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Kepala Sekolah</label>
                    <input type="text" id="inp-kepala-sekolah" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Nama KS">
                  </div>
                  <div class="min-w-0">
                    <label for="inp-nip-kepala-sekolah" class="block text-xs font-semibold text-slate-700 mb-1 truncate">NIP Kepala Sekolah</label>
                    <input type="text" id="inp-nip-kepala-sekolah" class="w-full min-w-0 px-3 py-2 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="1969...">
                  </div>
                </div>
              </div>

              <!-- Kolom 3: Format & Pejabat Pengesahan -->
              <div class="bg-white p-4 rounded-xl border border-slate-200/80 space-y-3 md:col-span-2 lg:col-span-1">
                <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <i class="fa-solid fa-file-signature text-teal-600 mr-1"></i>Format Lembar Pengesahan
                </p>

                <input type="hidden" id="inp-opsi-pengesahan" value="lengkap">

                <div class="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Format Lembar Pengesahan">
                  <button type="button" role="radio" aria-checked="true" data-opsi="lengkap" data-selected="true"
                          class="pengesahan-option-card text-left p-2.5 rounded-xl transition-all cursor-pointer">
                    <div class="flex items-center justify-between gap-1.5 mb-0.5">
                      <span class="pengesahan-title text-[11px] font-bold leading-tight">Dinas (4 TTD)</span>
                      <span class="pengesahan-check shrink-0" aria-hidden="true">
                        <i class="fa-solid fa-check"></i>
                      </span>
                    </div>
                    <p class="pengesahan-desc text-[10px] leading-snug">Komite, Penyusun, Pengawas, KS</p>
                  </button>

                  <button type="button" role="radio" aria-checked="false" data-opsi="internal" data-selected="false"
                          class="pengesahan-option-card text-left p-2.5 rounded-xl transition-all cursor-pointer">
                    <div class="flex items-center justify-between gap-1.5 mb-0.5">
                      <span class="pengesahan-title text-[11px] font-bold leading-tight">Internal (2 TTD)</span>
                      <span class="pengesahan-check shrink-0" aria-hidden="true"></span>
                    </div>
                    <p class="pengesahan-desc text-[10px] leading-snug">Penyusun &amp; Kepala Sekolah</p>
                  </button>
                </div>

                <!-- Pejabat Tambahan untuk Format Dinas Lengkap -->
                <div id="pengesahan-lengkap-panel" class="pengesahan-lengkap-field space-y-2.5 pt-1">
                  <div class="min-w-0">
                    <label for="inp-komite-sekolah" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Ketua Komite Sekolah</label>
                    <input type="text" id="inp-komite-sekolah" class="w-full min-w-0 px-3 py-1.5 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Opsional">
                  </div>
                  <div class="grid grid-cols-2 gap-2.5">
                    <div class="min-w-0">
                      <label for="inp-pengawas" class="block text-xs font-semibold text-slate-700 mb-1 truncate">Pengawas Pembina</label>
                      <input type="text" id="inp-pengawas" class="w-full min-w-0 px-2.5 py-1.5 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Nama Pengawas">
                    </div>
                    <div class="min-w-0">
                      <label for="inp-nip-pengawas" class="block text-xs font-semibold text-slate-700 mb-1 truncate">NIP Pengawas</label>
                      <input type="text" id="inp-nip-pengawas" class="w-full min-w-0 px-2.5 py-1.5 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="1968...">
                    </div>
                  </div>
                </div>

                <!-- Keterangan Ringkas untuk Format Internal (2 TTD) -->
                <div id="pengesahan-internal-note" class="hidden rounded-lg border border-blue-200/80 bg-blue-50/60 px-3 py-2.5 text-[11px] text-slate-700 leading-relaxed">
                  <div class="flex items-start gap-2">
                    <i class="fa-solid fa-circle-info text-blue-600 mt-0.5 shrink-0"></i>
                    <span><strong>Mode Internal (2 TTD) aktif:</strong> Lembar Pengesahan hanya mencantumkan tanda tangan <strong>Penyusun</strong> &amp; <strong>Kepala Sekolah</strong> (tanpa Komite &amp; Pengawas).</span>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </details>
      </div>

      <!-- Main Balanced 2-Column Master-Detail Workspace: Left = 9 Program Cards (3x3), Right = Sticky Parameters & Generate -->
      <div id="program-wizard-section" class="grid grid-cols-1 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-5 items-start">
        
        <!-- LEFT MASTER: Katalog 9 Jenis Program Sekolah (Langsung Terlihat 1 Layar Penuh) -->
        <div class="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90">
          <div class="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
            <div class="flex items-center gap-2.5">
              <div class="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold text-xs shrink-0">1</div>
              <div>
                <h3 class="font-bold text-slate-900 text-sm sm:text-base leading-tight">Pilih Jenis Program Sekolah</h3>
                <p class="text-[11px] text-slate-500">Klik program yang ingin disusun — parameter di sebelah kanan otomatis menyesuaikan.</p>
              </div>
            </div>
            <span class="hidden sm:inline-block text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full shrink-0">${PROGRAM_TEMPLATES.length} Program</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3" id="template-card-grid">
            ${getRegionalProgramTemplates().map(tmpl => `
              <div class="template-card p-3.5 rounded-xl border-2 transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between ${tmpl.id === selectedTemplateId ? 'border-teal-600 bg-teal-50 shadow-sm' : 'border-slate-200 bg-white hover:border-teal-500 hover:bg-slate-50/50'}" 
                   data-id="${tmpl.id}">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-2">
                    <div class="w-8 h-8 rounded-lg bg-gradient-to-br ${tmpl.gradient} text-white flex items-center justify-center shadow-2xs shrink-0">
                      <i class="fa-solid ${tmpl.icon} text-sm"></i>
                    </div>
                    <span class="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 truncate max-w-[130px]">
                      ${tmpl.tag}
                    </span>
                  </div>

                  <h4 class="font-bold text-slate-900 text-[13px] mb-1 leading-snug line-clamp-2">
                    ${tmpl.title}
                  </h4>

                  <p class="text-[11px] text-slate-500 line-clamp-2 leading-relaxed mb-2.5">
                    ${tmpl.description}
                  </p>
                </div>

                <div class="flex items-center justify-between text-[11px] font-semibold pt-2 border-t border-slate-100/90 ${tmpl.id === selectedTemplateId ? 'text-teal-700' : 'text-slate-400'}">
                  <span>${tmpl.id === selectedTemplateId ? '✓ Terpilih' : 'Pilih'}</span>
                  <i class="fa-solid fa-arrow-right text-[9px]"></i>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- RIGHT DETAIL (Sticky): Parameter Khusus, Model AI & Tombol Generate -->
        <div class="bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 lg:sticky lg:top-4" id="specific-form-box">
          <div class="flex items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
            <div class="w-7 h-7 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold text-xs shrink-0">2</div>
            <div class="min-w-0">
              <h3 class="font-bold text-slate-900 text-sm sm:text-base leading-tight truncate" id="specific-title">Parameter Khusus Program</h3>
              <p class="text-[11px] text-slate-500 line-clamp-2 mt-0.5" id="specific-subtitle">Sesuaikan target, fokus kegiatan, dan rincian alokasi program.</p>
            </div>
          </div>

          <!-- Sasaran Fase / Kelas (Otomatis menyesuaikan kebutuhan program) -->
          <div id="program-fase-wrapper" class="mb-3">
            <label for="inp-fase-kelas" class="block text-xs font-semibold text-slate-800 mb-1">Sasaran Fase / Kelas</label>
            <select id="inp-fase-kelas" class="w-full text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500">
              <option value="Fase A, B, dan C (Kelas 1 - 6)" selected>Seluruh Murid — Fase A, B, dan C (Kelas 1–6)</option>
              <option value="Fase A (Kelas 1 - 2)">Fase A (Kelas 1–2 SD)</option>
              <option value="Fase B (Kelas 3 - 4)">Fase B (Kelas 3–4 SD)</option>
              <option value="Fase C (Kelas 5 - 6)">Fase C (Kelas 5–6 SD)</option>
              <option value="Kelas 6 SD (Persiapan Kelulusan)">Khusus Kelas 6 SD (Persiapan Kelulusan)</option>
              <option value="Seluruh Pendidik dan Tenaga Kependidikan (PTK)">Seluruh Pendidik &amp; Tenaga Kependidikan (PTK)</option>
            </select>
          </div>

          <div id="dynamic-fields-container" class="space-y-3">
            <!-- Rendered dynamically by updateSpecificFieldsUI() -->
          </div>

          <!-- Catatan / Instruksi Tambahan Fleksibel (Berlaku untuk Semua Program AI) -->
          <div id="program-notes-wrapper" class="mt-3.5 pt-3 border-t border-slate-100">
            <label for="inp-catatan-tambahan" class="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 mb-1">
              <span>
                <i class="fa-solid fa-pen-to-square text-teal-600 mr-1"></i>Catatan / Instruksi Tambahan Program
              </span>
              <span class="text-[10px] font-medium text-slate-400">Opsional</span>
            </label>
            <textarea id="inp-catatan-tambahan" rows="2" class="w-full text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Tambahkan instruksi khusus, kondisi sarana sekolah, jadwal kebiasaan lokal, atau informasi tambahan agar isi program lebih akurat..."></textarea>
            <p class="text-[10px] text-slate-400 mt-1">AI akan memprioritaskan informasi ini saat menyusun BAB I–V, rencana kegiatan, dan instrumen monitoring.</p>
          </div>

          <!-- Konteks Data Sekolah: Rapor Pendidikan & Pagu BOSP/ARKAS (Opsional, Standar PBD) -->
          <details id="program-pbd-context" class="mt-3.5 rounded-xl border border-slate-200/90 bg-slate-50/70 overflow-hidden">
            <summary class="list-none cursor-pointer select-none px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100/70 transition-colors">
              <span class="flex items-center gap-1.5 min-w-0">
                <i class="fa-solid fa-chart-line text-teal-600 text-[11px] shrink-0"></i>
                <span class="truncate">Konteks Rapor Pendidikan &amp; Pagu BOSP (Opsional)</span>
              </span>
              <span class="text-[10px] font-medium text-teal-600 shrink-0">+ Isi Data</span>
            </summary>
            <div class="px-3 pb-3 pt-2 border-t border-slate-200/80 bg-white space-y-2.5">
              <div>
                <label for="inp-rapor-pendidikan" class="block text-[11px] font-semibold text-slate-700 mb-1">Temuan / Capaian Rapor Pendidikan</label>
                <textarea id="inp-rapor-pendidikan" rows="2" class="w-full text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Contoh: Kemampuan Literasi Sedang (68%), Kualitas Pembelajaran perlu penguatan diferensiasi, Iklim Keamanan Baik."></textarea>
                <p class="text-[10px] text-slate-400 mt-0.5">Membuat BAB I &amp; Indikator Keberhasilan BAB IV langsung berbasis Perencanaan Berbasis Data (PBD).</p>
              </div>
              <div>
                <label for="inp-pagu-bosp" class="block text-[11px] font-semibold text-slate-700 mb-1">Pagu Anggaran BOSP / ARKAS</label>
                <input type="text" id="inp-pagu-bosp" class="w-full text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="Contoh: Rp 2.500.000 (atau Swadaya / Rp 0)">
                <p class="text-[10px] text-slate-400 mt-0.5">Estimasi RAB pada BAB III akan diselaraskan dengan pagu anggaran sekolah Anda.</p>
              </div>
            </div>
          </details>

          <!-- AI Model Selection, Method Selector & Action Button -->
          <div class="mt-5 pt-4 border-t border-slate-200 space-y-3.5">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3" id="ai-controls-wrapper">
              <div class="min-w-0">
                <label for="program-ai-model-select" class="block text-[11px] font-semibold text-slate-700 mb-1">
                  <i class="fa-solid fa-microchip mr-1 text-teal-600"></i>Model AI
                </label>
                <select id="program-ai-model-select" class="w-full min-w-0 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500 py-2">
                  <option value="gemini-flash">Gemini 2.5 Flash</option>
                </select>
              </div>

              <div class="min-w-0">
                <label for="program-generate-mode-select" class="block text-[11px] font-semibold text-slate-700 mb-1">
                  <i class="fa-solid fa-layer-group mr-1 text-teal-600"></i>Metode Penyusunan
                </label>
                <select id="program-generate-mode-select" class="w-full min-w-0 text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500 bg-white font-medium text-slate-800 py-2">
                  <option value="section" selected>Bertahap per bab</option>
                  <option value="full">Seluruh dokumen sekaligus</option>
                </select>
              </div>
            </div>

            <!-- Kalender Info Banner (Khusus Kalender Pendidikan Spreadsheet) -->
            <div id="kalender-info-banner" class="hidden flex items-center gap-3 bg-emerald-50 text-emerald-950 px-3.5 py-2.5 rounded-xl border border-emerald-300 text-xs">
              <div class="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <i class="fa-solid fa-file-excel text-base"></i>
              </div>
              <div>
                <p class="font-bold text-slate-900 text-xs">Format Khusus Spreadsheet Excel (.xlsx) 3-Sheet</p>
                <p class="text-[11px] text-emerald-800 leading-snug">
                  Kalender Pendidikan langsung menghasilkan file Excel 3-Sheet resmi lengkap dengan KOP akun sekolah Anda.
                </p>
              </div>
            </div>

            <button type="button" id="btn-generate-program"
                    class="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-teal-500/20 transition-all cursor-pointer">
              <i id="btn-generate-icon" class="fa-solid fa-wand-magic-sparkles text-amber-300"></i>
              <span id="btn-generate-label">Buat Program Sekolah (AI)</span>
            </button>
          </div>

        </div>

      </div>
      </div> <!-- End #program-form-view -->

      <!-- =================================================================== -->
      <!-- VIEW 2: DEDICATED DOCUMENT STUDIO CANVAS (Layar Penuh Fokus A4)     -->
      <!-- =================================================================== -->
      <div id="program-result-section" class="hidden space-y-5">
        
        <!-- Unified Sticky Studio Header -->
        <div class="no-print sticky top-3 z-40 bg-white/95 backdrop-blur-md px-4 py-3 rounded-2xl border border-slate-200/90 shadow-md flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0 flex-1">
            <button type="button" id="btn-back-to-form"
                    class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-teal-700 bg-slate-100 hover:bg-teal-50 transition-colors border border-slate-200/80 shrink-0 cursor-pointer">
              <i class="fa-solid fa-arrow-left"></i>
              <span>Ubah Form</span>
            </button>
            <div class="hidden sm:block h-6 w-px bg-slate-200 shrink-0"></div>
            <div class="min-w-0">
              <h4 id="studio-doc-title" class="font-bold text-slate-900 text-sm truncate" data-generation-complete="Dokumen Program Siap" data-generation-partial="Draf Program Parsial">Dokumen Program Siap</h4>
              <p class="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                <span>Standar A4 Akademis (4-4-3-3 cm)</span>
                <span id="program-autosave-status" class="hidden text-emerald-700 font-semibold"></span>
              </p>
            </div>
          </div>

          <div class="flex items-center flex-wrap gap-2">
            <button type="button" id="btn-open-archive-studio"
                    class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:text-teal-700 bg-white hover:bg-slate-50 transition-colors border border-slate-200 cursor-pointer"
                    title="Buka atau ganti dokumen dari Riwayat Arsip">
              <i class="fa-solid fa-folder-open text-teal-600"></i>
              <span class="hidden md:inline">Riwayat</span>
            </button>

            <button type="button" id="btn-save-archive"
                    class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 transition-colors border border-teal-500/20 cursor-pointer">
              <i class="fa-regular fa-bookmark"></i>
              <span>Simpan ke Arsip</span>
            </button>

            <button type="button" id="btn-print-canvas"
                    class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer">
              <i class="fa-solid fa-print"></i>
              <span class="hidden sm:inline">Cetak / PDF</span>
            </button>

            <!-- UNDUH LAMPIRAN REFLEKSI & RUBRIK -->
            <button type="button" id="btn-download-lampiran-only"
                    class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 shadow-xs active:scale-95 transition-all cursor-pointer"
                    title="Unduh khusus Lembar Refleksi Diri Murid & Rubrik Asesmen format Word terpisah siap cetak/fotokopi">
              <i class="fa-solid fa-clipboard-check text-teal-600"></i>
              <span class="hidden xl:inline">Refleksi &amp; Rubrik</span>
            </button>

            <!-- UNDUH KALENDER PENDIDIKAN EXCEL -->
            <button type="button" id="btn-download-kaldik-excel"
                    class="hidden inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 shadow-xs active:scale-95 transition-all cursor-pointer"
                    title="Unduh Kalender Pendidikan Satuan Pendidikan format Microsoft Excel (.xlsx) 3 Sheet lengkap">
              <i class="fa-solid fa-file-excel text-emerald-600 text-sm"></i>
              <span>Unduh Excel</span>
            </button>

            <!-- PRIMARY DOWNLOAD DOCX BUTTON -->
            <button type="button" id="btn-download-docx"
                    class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-sm active:scale-95 transition-all cursor-pointer">
              <i class="fa-solid fa-file-word text-sm"></i>
              <span data-generation-complete="Unduh DOCX" data-generation-partial="Unduh Draf (DOCX)">Unduh DOCX</span>
            </button>
          </div>
        </div>

        <!-- Document Studio Workspace (Outline Sidebar + A4 Desk Canvas) -->
        <div id="program-canvas" class="program-canvas-container">
          <!-- Rendered by renderProgramCanvas() -->
        </div>

      </div>

    </div>
  `;
}

/**
 * Initialize interactions and bindings
 */
export function initProgramSekolah() {
  if (!state.user) return;
  const user = state.user || window.state?.user || {};
  const settings = state.settings || window.state?.settings || {};

  // Prefill default identity fields (hindari isi palsu 'SD Negeri Binaan' jika profil guru belum lengkap)
  const elSekolah = document.getElementById('inp-nama-sekolah');
  const defaultSekolah = (user.sekolah || user.sekolah_nama || '').trim();
  if (elSekolah) elSekolah.value = defaultSekolah && defaultSekolah !== 'null' ? defaultSekolah : '';

  const elPenyusun = document.getElementById('inp-penyusun');
  if (elPenyusun) elPenyusun.value = user.nama || 'Tim Pengembang Kurikulum';

  const elNipPenyusun = document.getElementById('inp-nip-penyusun');
  if (elNipPenyusun && user.nip) elNipPenyusun.value = user.nip;

  const elKs = document.getElementById('inp-kepala-sekolah');
  const elNipKs = document.getElementById('inp-nip-kepala-sekolah');
  const elKota = document.getElementById('inp-kota');
  const elPengawas = document.getElementById('inp-pengawas');
  const elNipPengawas = document.getElementById('inp-nip-pengawas');

  // 1. Ambil dari data profil user & pengaturan organisasi jika tersedia
  currentSchoolKopSuratUrl = (user.kop_surat_url && user.kop_surat_url !== 'null') ? user.kop_surat_url : null;
  if (elKs && user.kepala_sekolah && user.kepala_sekolah !== 'null') {
    elKs.value = user.kepala_sekolah;
  }
  if (elNipKs && user.nip_kepala_sekolah && user.nip_kepala_sekolah !== 'null') {
    elNipKs.value = user.nip_kepala_sekolah;
  }

  const applyOrgSettingsToForm = (org) => {
    if (!org || typeof org !== 'object') return;
    if (elKota && org.kabupaten && org.kabupaten !== 'null' && (!elKota.value || elKota.value === 'Purwakarta')) {
      elKota.value = org.kabupaten;
    }
    if (elPengawas && !elPengawas.value && org.pengawas_nama && org.pengawas_nama !== 'null') {
      elPengawas.value = org.pengawas_nama;
    }
    if (elNipPengawas && !elNipPengawas.value && org.pengawas_nip && org.pengawas_nip !== 'null') {
      elNipPengawas.value = org.pengawas_nip;
    }
  };
  applyOrgSettingsToForm(settings);

  // Fallback async jika /settings/public belum selesai dimuat saat halaman dibuka
  if (!settings.pengawas_nama && !settings.pengawas_nip) {
    api('/settings/public', { timeout: 4000 })
      .then((res) => {
        if (res && res.success && res.data) {
          if (window.state) window.state.settings = { ...(window.state.settings || {}), ...res.data };
          applyOrgSettingsToForm(res.data);
        }
      })
      .catch(() => {});
  }

  const elTahun = document.getElementById('inp-tahun-ajaran');
  const elTglPengesahan = document.getElementById('inp-tanggal-pengesahan');
  if (elTglPengesahan && !elTglPengesahan.value) {
    const startYear = (elTahun?.value || '2026/2027').split('/')[0] || '2026';
    elTglPengesahan.value = `14 Juli ${startYear}`;
  }
  elTahun?.addEventListener('change', () => {
    if (elTglPengesahan) {
      const startYear = (elTahun.value || '2026/2027').split('/')[0] || '2026';
      if (/^14 Juli \d{4}$/.test(elTglPengesahan.value.trim()) || !elTglPengesahan.value.trim()) {
        elTglPengesahan.value = `14 Juli ${startYear}`;
      }
    }
  });

  // Toggle visibilitas input Komite & Pengawas + Visual Radio Cards + Summary Chip
  const elOpsiPengesahan = document.getElementById('inp-opsi-pengesahan');
  const syncIdentitySummaryChip = () => {
    const chip = document.getElementById('program-identity-summary-chip');
    const badge = document.getElementById('program-identity-status-badge');
    const sek = elSekolah?.value?.trim() || '';
    const ta = elTahun?.value?.trim() || '';
    const ks = elKs?.value?.trim() || '';
    const opsiLabel = elOpsiPengesahan?.value === 'internal' ? 'Internal (2 TTD)' : 'Dinas (4 TTD)';
    if (chip) {
      chip.textContent = [sek || 'Nama sekolah belum diisi — klik Ubah Identitas', ta ? `TA ${ta}` : '', ks, opsiLabel].filter(Boolean).join(' • ');
    }
    if (badge) {
      if (!sek) {
        badge.textContent = 'Lengkapi Sekolah';
        badge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300';
      } else {
        badge.textContent = 'Terisi Otomatis';
        badge.className = 'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
      }
    }
  };

  const syncPengesahanFieldsVisibility = () => {
    const val = elOpsiPengesahan?.value === 'internal' ? 'internal' : 'lengkap';
    const isInternal = val === 'internal';
    document.querySelectorAll('.pengesahan-lengkap-field').forEach(el => {
      el.classList.toggle('hidden', isInternal);
    });
    const internalNote = document.getElementById('pengesahan-internal-note');
    if (internalNote) {
      internalNote.classList.toggle('hidden', !isInternal);
    }
    document.querySelectorAll('.pengesahan-option-card').forEach(card => {
      const isSelected = card.getAttribute('data-opsi') === val;
      card.setAttribute('aria-checked', String(isSelected));
      card.setAttribute('data-selected', String(isSelected));
      const check = card.querySelector('.pengesahan-check');
      if (check) {
        check.innerHTML = isSelected ? '<i class="fa-solid fa-check"></i>' : '';
      }
    });
    syncIdentitySummaryChip();
  };

  document.querySelectorAll('.pengesahan-option-card').forEach(card => {
    card.addEventListener('click', () => {
      if (elOpsiPengesahan) {
        elOpsiPengesahan.value = card.getAttribute('data-opsi') || 'lengkap';
        syncPengesahanFieldsVisibility();
      }
    });
  });

  elOpsiPengesahan?.addEventListener('change', syncPengesahanFieldsVisibility);
  elSekolah?.addEventListener('input', syncIdentitySummaryChip);
  elKs?.addEventListener('input', syncIdentitySummaryChip);
  elTahun?.addEventListener('change', syncIdentitySummaryChip);
  syncPengesahanFieldsVisibility();

  // Cek apakah ada draf lokal belum tersimpan ke Arsip (per-akun, auto-save recovery)
  const savedDraft = loadProgramDraftLocally();
  if (savedDraft && !savedDraft.synced) {
    const banner = document.getElementById('program-draft-restore-banner');
    const metaEl = document.getElementById('program-draft-restore-meta');
    if (banner && metaEl) {
      const judulDraft = savedDraft.data?.metadata?.judul_program || 'Program Sekolah';
      const sekolahDraft = savedDraft.data?.metadata?.nama_sekolah || '';
      const timeStr = savedDraft.savedAt
        ? new Date(savedDraft.savedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
        : '';
      metaEl.textContent = `${judulDraft}${sekolahDraft ? ` — ${sekolahDraft}` : ''}${timeStr ? ` (tersimpan ${timeStr})` : ''}`;
      banner.classList.remove('hidden');

      document.getElementById('btn-restore-draft')?.addEventListener('click', () => {
        currentProgramData = savedDraft.data;
        currentArchiveId = savedDraft.archiveId || null;
        activeProgramTab = 'all';
        hydrateInputFromProgramData(currentProgramData);
        updateSaveArchiveButtonLabel();
        showCanvasResult(currentProgramData);
        banner.classList.add('hidden');
        showToast('Draf terakhir berhasil dipulihkan ke Canvas!', 'success');
      });

      document.getElementById('btn-dismiss-draft')?.addEventListener('click', () => {
        clearProgramDraftLocally();
        banner.classList.add('hidden');
        showToast('Draf lokal dihapus.', 'info');
      });
    }
  }

  // 2. Deteksi otomatis dari master database sekolah (/api/sekolah)
  async function lookupSchoolHeadmaster(schoolName, { forceUpdate = false, exactOnly = false } = {}) {
    if (!schoolName) return;
    try {
      if (!window.__sekolahCache) {
        const res = await api('/sekolah');
        if (res && res.success && Array.isArray(res.data)) {
          window.__sekolahCache = res.data;
        }
      }
      if (window.__sekolahCache) {
        const dataList = document.getElementById('program-daftar-sekolah-list');
        if (dataList && !dataList.children.length) {
          dataList.innerHTML = window.__sekolahCache.map(s => `<option value="${String(s.nama || '').replace(/"/g, '&quot;')}"></option>`).join('');
        }
        const cleanTarget = schoolName.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (!cleanTarget) return;
        const matched = window.__sekolahCache.find(s => {
          const sName = (s.nama || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          if (!sName) return false;
          if (exactOnly) return sName === cleanTarget;
          return sName === cleanTarget || (cleanTarget.length >= 6 && (sName.includes(cleanTarget) || cleanTarget.includes(sName)));
        });
        if (matched) {
          if (matched.kop_surat_url && matched.kop_surat_url !== 'null') {
            currentSchoolKopSuratUrl = matched.kop_surat_url;
          }
          if (elKs && (forceUpdate || !elKs.value)) {
            if (matched.kepala_sekolah && matched.kepala_sekolah !== 'null') {
              elKs.value = matched.kepala_sekolah;
            }
          }
          if (elNipKs && (forceUpdate || !elNipKs.value)) {
            if (matched.nip_kepala_sekolah && matched.nip_kepala_sekolah !== 'null') {
              elNipKs.value = matched.nip_kepala_sekolah;
            }
          }
        }
      }
    } catch (_) {}
  }

  if (elSekolah?.value) {
    lookupSchoolHeadmaster(elSekolah.value.trim(), { forceUpdate: false, exactOnly: false });
  }

  let schoolLookupTimer = null;
  elSekolah?.addEventListener('input', () => {
    clearTimeout(schoolLookupTimer);
    schoolLookupTimer = setTimeout(() => {
      lookupSchoolHeadmaster(elSekolah.value.trim(), { forceUpdate: true, exactOnly: true });
    }, 350);
  });
  elSekolah?.addEventListener('change', () => {
    clearTimeout(schoolLookupTimer);
    lookupSchoolHeadmaster(elSekolah.value.trim(), { forceUpdate: true, exactOnly: false });
  });

  // Initialize AI Provider Select
  populateAiModelSelect('#program-ai-model-select');

  // Update Dynamic Specific Fields UI
  updateSpecificFieldsUI(selectedTemplateId);

  // Bind Template Card Clicks
  const cards = document.querySelectorAll('.template-card');
  cards.forEach(card => {
    card.addEventListener('click', () => {
      selectedTemplateId = card.getAttribute('data-id');
      
      // Update UI classes
      cards.forEach(c => {
        const isCurrent = c.getAttribute('data-id') === selectedTemplateId;
        c.className = `template-card p-3.5 rounded-xl border-2 transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between ${
          isCurrent ? 'border-teal-600 bg-teal-50 shadow-sm' : 'border-slate-200 bg-white hover:border-teal-500 hover:bg-slate-50/50'
        }`;
        const footerRow = c.querySelector('div.border-t');
        if (footerRow) {
          footerRow.className = `flex items-center justify-between text-[11px] font-semibold pt-2 border-t border-slate-100/90 ${isCurrent ? 'text-teal-700' : 'text-slate-400'}`;
        }
        const badge = c.querySelector('div.border-t span');
        if (badge) badge.textContent = isCurrent ? '✓ Terpilih' : 'Pilih';
      });

      updateSpecificFieldsUI(selectedTemplateId);
    });
  });

  // Global tab switcher for canvas
  window.switchProgramTab = (tab) => {
    activeProgramTab = tab;
    if (currentProgramData) {
      syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
      const canvasEl = document.getElementById('program-canvas');
      if (canvasEl) {
        canvasEl.innerHTML = renderProgramCanvas(currentProgramData, activeProgramTab);
        bindCanvasLiveSync();
      }
    }
  };

  // Global jump-to-section helper for Document Outline Sidebar
  window.jumpToProgramSection = (anchorId) => {
    if (!anchorId) return;
    const scrollNow = () => {
      const target = document.getElementById(anchorId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.querySelectorAll('.program-outline-link').forEach(btn => {
          const isMatch = btn.getAttribute('data-target') === anchorId;
          btn.classList.toggle('bg-teal-50', isMatch);
          btn.classList.toggle('text-teal-700', isMatch);
          btn.classList.toggle('font-bold', isMatch);
          btn.classList.toggle('text-slate-600', !isMatch);
        });
      }
    };
    if (activeProgramTab !== 'all' && !document.getElementById(anchorId)) {
      window.switchProgramTab('all');
      setTimeout(scrollNow, 50);
    } else {
      scrollNow();
    }
  };

  // Bind Generate Button
  const btnGen = document.getElementById('btn-generate-program');
  if (btnGen) {
    btnGen.addEventListener('click', handleGenerateProgram);
  }

  // Bind Archive Drawer Buttons (both Form header & Studio top bar)
  const handleOpenArchive = () => {
    openProgramArchiveDrawer((loadedData, archiveId) => {
      currentProgramData = loadedData;
      currentArchiveId = archiveId || null;
      activeProgramTab = 'all';
      hydrateInputFromProgramData(currentProgramData);
      updateSaveArchiveButtonLabel();
      saveProgramDraftLocally(currentProgramData, currentArchiveId, { synced: true });
      document.getElementById('program-draft-restore-banner')?.classList.add('hidden');
      showCanvasResult(currentProgramData);
    });
  };
  document.getElementById('btn-open-archive')?.addEventListener('click', handleOpenArchive);
  document.getElementById('btn-open-archive-studio')?.addEventListener('click', handleOpenArchive);

  // Bind View Switchers (Form View <-> Dedicated Document Studio View)
  const btnBack = document.getElementById('btn-back-to-form');
  if (btnBack) {
    btnBack.addEventListener('click', () => {
      if (currentProgramData) {
        syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
      }
      openProgramFormView();
    });
  }

  const btnResume = document.getElementById('btn-resume-active-doc');
  if (btnResume) {
    btnResume.addEventListener('click', () => {
      if (currentProgramData) {
        showCanvasResult(currentProgramData);
      }
    });
  }

  const btnSave = document.getElementById('btn-save-archive');
  if (btnSave) {
    btnSave.addEventListener('click', async () => {
      if (currentProgramData) {
        syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
        const saved = await saveProgramToArchive(currentProgramData, currentArchiveId);
        if (saved && saved.id) {
          currentArchiveId = saved.id;
          updateSaveArchiveButtonLabel();
          saveProgramDraftLocally(currentProgramData, currentArchiveId, { synced: true });
          document.getElementById('program-draft-restore-banner')?.classList.add('hidden');
        }
      }
    });
  }

  const btnPrint = document.getElementById('btn-print-canvas');
  if (btnPrint) {
    btnPrint.addEventListener('click', () => {
      if (activeProgramTab !== 'all') {
        window.switchProgramTab('all');
      }
      setTimeout(() => window.print(), 300);
    });
  }

  const btnDocx = document.getElementById('btn-download-docx');
  if (btnDocx) {
    btnDocx.addEventListener('click', async () => {
      if (currentProgramData) {
        syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
        await downloadProgramDocx(currentProgramData);
      }
    });
  }

  const btnDocxLampiran = document.getElementById('btn-download-lampiran-only');
  if (btnDocxLampiran) {
    btnDocxLampiran.addEventListener('click', async () => {
      if (currentProgramData) {
        syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
        await downloadProgramLampiranOnlyDocx(currentProgramData);
      }
    });
  }

  const btnExcel = document.getElementById('btn-download-kaldik-excel');
  if (btnExcel) {
    btnExcel.addEventListener('click', async () => {
      if (currentProgramData) {
        syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
        await downloadKaldikExcel(currentProgramData);
      }
    });
  }

  // Global window functions for Canvas Toolbar & Chapter buttons
  window.downloadProgramLampiranOnlyDocx = async () => {
    if (currentProgramData) {
      syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
      await downloadProgramLampiranOnlyDocx(currentProgramData);
    } else {
      showToast('Dokumen belum disusun', 'warning');
    }
  };

  window.downloadKaldikExcel = async () => {
    if (currentProgramData) {
      syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
      await downloadKaldikExcel(currentProgramData);
    } else {
      showToast('Dokumen belum disusun', 'warning');
    }
  };

  // Helper: Kembali ke Form & buka panel Identitas Sekolah langsung (dipanggil dari Quality Check Strip)
  window.openProgramIdentityEditor = () => {
    if (currentProgramData) {
      syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
    }
    openProgramFormView();
    const disclosure = document.getElementById('program-identity-disclosure');
    if (disclosure) disclosure.open = true;
    const focusIds = ['inp-nama-sekolah', 'inp-kepala-sekolah', 'inp-nip-kepala-sekolah', 'inp-pengawas'];
    const firstMissing = focusIds.map(id => document.getElementById(id)).find(el => el && !el.value.trim()) || document.getElementById('inp-nama-sekolah');
    setTimeout(() => {
      firstMissing?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      firstMissing?.focus();
    }, 120);
  };

  // Helper: Modal Susun Ulang Bab dengan Instruksi Revisi Opsional (pengganti confirm() bawaan browser)
  function openProgramRevisionModal(section, secLabel) {
    return new Promise((resolve) => {
      const suggestionsBySection = {
        bab1: [
          'Perkuat analisis kesenjangan Rapor Pendidikan',
          'Pertajam rumusan tujuan agar lebih terukur (SMART)',
          'Ringkas narasi latar belakang agar lebih padat',
        ],
        bab2: [
          'Perdalam kajian pembelajaran mendalam (Deep Learning)',
          'Tambahkan kaitan dengan kearifan lokal sekolah',
          'Buat bahasa kajian teori lebih mudah dipahami praktisi SD',
        ],
        bab3: [
          'Sesuaikan estimasi RAB agar lebih hemat sesuai pagu BOSP',
          'Tambahkan rincian jadwal pelaksanaan mingguan yang operasional',
          'Perjelas pembagian tugas tiap seksi pada Tim Pelaksana',
        ],
        bab4_5: [
          'Tambahkan indikator dampak yang spesifik dan mudah diukur',
          'Perkuat mekanisme supervisi bulanan Kepala Sekolah',
          'Tambahkan rekomendasi tindak lanjut kolaborasi orang tua',
        ],
      };
      const chips = suggestionsBySection[section] || suggestionsBySection.bab3;

      let modal = document.getElementById('modal-program-revision');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-program-revision';
        modal.className = 'hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
        document.body.appendChild(modal);
      }

      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        closeUiDialog(modal);
        resolve(result);
      };

      modal.innerHTML = `
        <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-fade-in">
          <div class="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 border border-teal-500/20 flex items-center justify-center text-sm shrink-0">
                <i class="fa-solid fa-arrows-rotate"></i>
              </span>
              <div class="min-w-0">
                <h3 id="modal-program-revision-title" class="text-sm font-bold text-slate-900 truncate">Susun Ulang ${escapeHtml(secLabel)}</h3>
                <p class="text-[11px] text-slate-500">Bab lainnya tetap aman &amp; hasil bisa di-undo dalam 10 detik.</p>
              </div>
            </div>
            <button type="button" data-rev-cancel class="w-8 h-8 rounded-lg hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-colors cursor-pointer" aria-label="Tutup">
              <i class="fa-solid fa-times text-xs"></i>
            </button>
          </div>
          <div class="p-5 space-y-3.5">
            <div>
              <label for="program-regen-instruction" class="block text-xs font-semibold text-slate-800 mb-1.5">
                Arahan Revisi Khusus untuk AI <span class="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <textarea id="program-regen-instruction" rows="3" maxlength="1000"
                class="w-full text-xs rounded-xl border border-slate-300 focus:border-teal-500 focus:ring-teal-500 p-2.5"
                placeholder="Kosongkan untuk menyusun ulang secara umum, atau tulis arahan spesifik (mis. tambahkan kegiatan lomba bulan Bahasa Oktober &amp; batasi total RAB Rp 1.500.000)..."></textarea>
            </div>
            <div>
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Saran Cepat (Klik untuk Mengisi)</p>
              <div class="flex flex-wrap gap-1.5">
                ${chips.map((txt) => `
                  <button type="button" data-rev-chip="${escapeHtml(txt)}" class="px-2.5 py-1 rounded-full text-[11px] font-medium bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-500/20 transition-colors cursor-pointer">
                    + ${escapeHtml(txt)}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
          <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            <button type="button" data-rev-cancel class="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer">
              Batal
            </button>
            <button type="button" data-rev-submit class="px-4 py-2 rounded-xl text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer">
              <i class="fa-solid fa-wand-magic-sparkles text-amber-300"></i>
              <span>Susun Ulang Sekarang</span>
            </button>
          </div>
        </div>
      `;

      const textarea = modal.querySelector('#program-regen-instruction');
      modal.querySelectorAll('[data-rev-chip]').forEach((chipBtn) => {
        chipBtn.addEventListener('click', () => {
          const val = chipBtn.getAttribute('data-rev-chip') || '';
          if (!textarea) return;
          const cur = textarea.value.trim();
          textarea.value = cur ? `${cur}; ${val}` : val;
          textarea.focus();
        });
      });
      modal.querySelectorAll('[data-rev-cancel]').forEach((btn) => {
        btn.addEventListener('click', () => finish({ confirmed: false, instruction: '' }));
      });
      modal.querySelector('[data-rev-submit]')?.addEventListener('click', () => {
        finish({ confirmed: true, instruction: (textarea?.value || '').trim() });
      });
      modal.onclick = (e) => {
        if (e.target === modal) finish({ confirmed: false, instruction: '' });
      };

      openUiDialog(modal, {
        labelledBy: 'modal-program-revision-title',
        initialFocus: '#program-regen-instruction',
        onClose: () => {
          if (!settled) {
            settled = true;
            resolve({ confirmed: false, instruction: '' });
          }
        },
      });
    });
  }

  // In-memory snapshot store untuk undo per-section
  const _programSectionSnapshots = {};

  window.regenerateProgramSection = async (section) => {
    if (!currentProgramData) {
      showToast('Dokumen belum disusun. Silakan buat dokumen terlebih dahulu.', 'warning');
      return;
    }

    const sectionLabels = {
      bab1: 'BAB I (Pendahuluan & Dasar Hukum)',
      bab2: 'BAB II (Kajian Konseptual & Profil Lulusan)',
      bab3: 'BAB III (Rencana Aksi & Estimasi RAB)',
      bab4_5: 'BAB IV & V (Monev, Indikator & Penutup)'
    };
    const secLabel = sectionLabels[section] || section;

    const modalChoice = await openProgramRevisionModal(section, secLabel);
    if (!modalChoice.confirmed) {
      return;
    }
    const revisionInstruction = modalChoice.instruction || '';

    // ── Snapshot bab sebelum dioverwrite ──────────────────────────────────────
    syncCanvasToProgramData(currentProgramData, { onlyDirty: true });
    const snapshotKeys = {
      bab1: ['bab_1_pendahuluan'],
      bab2: ['bab_2_kajian_konseptual'],
      bab3: ['bab_3_rencana_program'],
      bab4_5: ['bab_4_monitoring_evaluasi', 'bab_5_penutup'],
    };
    const keysToSnapshot = snapshotKeys[section] || [];
    _programSectionSnapshots[section] = {};
    keysToSnapshot.forEach(k => {
      if (currentProgramData[k] !== undefined) {
        _programSectionSnapshots[section][k] = JSON.parse(JSON.stringify(currentProgramData[k]));
      }
    });
    // ─────────────────────────────────────────────────────────────────────────

    showLoading(`Menyusun ulang ${secLabel} dengan AI...`);
    try {
      const aiProvider = document.getElementById('program-ai-model-select')?.value || 'gemini-flash';
      const payload = {
        template: currentProgramData.metadata?.template_id || selectedTemplateId,
        identitas: {
          namaSekolah: currentProgramData.metadata?.nama_sekolah,
          tahunAjaran: currentProgramData.metadata?.tahun_ajaran,
          jenjang: currentProgramData.metadata?.jenjang || currentProgramData.metadata?.fase_jenjang,
          faseKelas: currentProgramData.metadata?.fase_jenjang || currentProgramData.metadata?.fase_kelas || document.getElementById('inp-fase-kelas')?.value?.trim(),
          kota: currentProgramData.metadata?.kota,
          penyusun: currentProgramData.metadata?.penyusun,
          nipPenyusun: currentProgramData.metadata?.nip_penyusun,
          jabatanPenyusun: currentProgramData.metadata?.jabatan_penyusun,
          tanggalPengesahan: currentProgramData.metadata?.tanggal_pengesahan,
          kepalaSekolah: currentProgramData.metadata?.kepala_sekolah,
          nipKepalaSekolah: currentProgramData.metadata?.nip_kepala_sekolah,
          komiteSekolah: currentProgramData.metadata?.komite_sekolah,
          pengawas: currentProgramData.metadata?.pengawas,
          nipPengawas: currentProgramData.metadata?.nip_pengawas,
          opsiPengesahan: currentProgramData.metadata?.opsi_pengesahan,
          kondisiRaporPendidikan: currentProgramData.metadata?.kondisi_rapor_pendidikan || document.getElementById('inp-rapor-pendidikan')?.value?.trim() || '',
          paguAnggaran: currentProgramData.metadata?.pagu_anggaran || document.getElementById('inp-pagu-bosp')?.value?.trim() || '',
          catatanTambahan: currentProgramData.metadata?.catatan_tambahan || document.getElementById('inp-catatan-tambahan')?.value?.trim() || '',
        },
        spesifik: currentProgramInput?.spesifik || {},
        section,
        aiProvider,
        revisionInstruction,
        currentData: currentProgramData
      };

      const res = await api('/program-sekolah/generate-section', {
        method: 'POST',
        body: payload
      });

      if (res && res.data && res.data.mergedData) {
        currentProgramData = res.data.mergedData;
        saveProgramDraftLocally(currentProgramData, currentArchiveId);
        const canvasEl = document.getElementById('program-canvas');
        if (canvasEl) {
          canvasEl.innerHTML = renderProgramCanvas(currentProgramData, activeProgramTab);
          bindCanvasLiveSync();
        }
        // Toast dengan tombol Undo (10 detik)
        showUndoableToast(
          `${secLabel} berhasil diperbarui!`,
          () => {
            // Restore snapshot
            const snap = _programSectionSnapshots[section];
            if (snap) {
              Object.assign(currentProgramData, snap);
              delete _programSectionSnapshots[section];
              saveProgramDraftLocally(currentProgramData, currentArchiveId);
              const canvas = document.getElementById('program-canvas');
              if (canvas) {
                canvas.innerHTML = renderProgramCanvas(currentProgramData, activeProgramTab);
                bindCanvasLiveSync();
              }
              showToast(`${secLabel} dikembalikan ke versi sebelumnya.`, 'info');
            }
          }
        );
      } else {
        throw new Error(res?.message || 'Respons server tidak valid');
      }
    } catch (err) {
      console.error('Regenerate Section Error:', err);
      // Auto-restore snapshot jika gagal
      const snap = _programSectionSnapshots[section];
      if (snap && Object.keys(snap).length > 0) {
        Object.assign(currentProgramData, snap);
        delete _programSectionSnapshots[section];
        const canvas = document.getElementById('program-canvas');
        if (canvas) {
          canvas.innerHTML = renderProgramCanvas(currentProgramData, activeProgramTab);
          bindCanvasLiveSync();
        }
        showToast(`Gagal menyusun ulang ${secLabel}. Konten bab sebelumnya dipulihkan otomatis.`, 'error');
      } else {
        showToast(err.message || `Gagal menyusun ulang ${secLabel}`, 'error');
      }
    } finally {
      hideLoading();
    }
  };

  /**
   * Toast dengan tombol Undo yang menghilang otomatis setelah 10 detik
   */
  function showUndoableToast(message, onUndo) {
    // Hapus toast undo sebelumnya jika ada
    const prev = document.getElementById('_undo-toast');
    if (prev) prev.remove();

    const el = document.createElement('div');
    el.id = '_undo-toast';
    el.style.cssText = `
      position: fixed; bottom: 1.5rem; left: 50%; transform: translateX(-50%);
      background: #1e293b; color: #f8fafc; border-radius: 0.75rem;
      padding: 0.75rem 1.25rem; display: flex; align-items: center; gap: 0.75rem;
      z-index: 9999; box-shadow: 0 10px 40px rgba(0,0,0,0.35); max-width: 480px;
      font-size: 0.875rem; animation: slideUpFadeIn 0.3s ease;
    `;
    const msgSpan = document.createElement('span');
    msgSpan.style.flex = '1';
    msgSpan.textContent = String(message || '');

    const undoBtn = document.createElement('button');
    undoBtn.id = '_undo-btn';
    undoBtn.type = 'button';
    undoBtn.textContent = '↩ Urungkan';
    undoBtn.style.cssText = 'background:var(--color-primary, #0f766e); color:#fff; border:none; border-radius:0.5rem; padding:0.35rem 0.9rem; font-weight:600; cursor:pointer; white-space:nowrap; font-size:0.8rem;';

    const countdown = document.createElement('div');
    countdown.id = '_undo-countdown';
    countdown.style.cssText = 'width:8px; height:8px; border-radius:50%; background:var(--color-primary, #0f766e); flex-shrink:0; animation: countdownShrink 10s linear forwards;';

    el.append(msgSpan, undoBtn, countdown);
    document.body.appendChild(el);

    // CSS keyframes jika belum ada
    if (!document.getElementById('_undo-toast-styles')) {
      const style = document.createElement('style');
      style.id = '_undo-toast-styles';
      style.textContent = `
        @keyframes slideUpFadeIn { from { opacity:0; transform: translateX(-50%) translateY(12px); } to { opacity:1; transform: translateX(-50%) translateY(0); } }
        @keyframes countdownShrink { from { transform: scale(1); opacity: 1; } to { transform: scale(0); opacity: 0; } }
      `;
      document.head.appendChild(style);
    }

    const closeToast = () => {
      if (el.parentNode) { el.style.opacity = '0'; setTimeout(() => el.remove(), 200); }
    };

    const timer = setTimeout(closeToast, 10000);

    el.querySelector('#_undo-btn').addEventListener('click', () => {
      clearTimeout(timer);
      closeToast();
      onUndo();
    });
  }
}

/**
 * Render dynamic specific form fields based on chosen template
 */
function updateSpecificFieldsUI(tmplId) {
  const tmpl = getRegionalProgramTemplateById(tmplId);
  const container = document.getElementById('dynamic-fields-container');
  const titleEl = document.getElementById('specific-title');
  const subEl = document.getElementById('specific-subtitle');

  if (titleEl) titleEl.textContent = `Parameter Khusus: ${tmpl.title}`;
  if (subEl) subEl.textContent = tmpl.description;

  if (!container) return;

  const presetsHtml = Array.isArray(tmpl.presets) && tmpl.presets.length ? `
    <div class="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
      <p class="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
        <i class="fa-solid fa-bolt text-amber-500 mr-1"></i>Preset Cepat Program Wajib SD
      </p>
      <div class="flex flex-wrap gap-1.5">
        ${tmpl.presets.map((p, idx) => `
          <button type="button" class="program-chip-option program-preset-btn" data-preset-idx="${idx}" data-selected="false">
            <i class="fa-solid ${p.icon} text-teal-600 text-[10px]"></i>
            <span>${p.label}</span>
          </button>
        `).join('')}
      </div>
    </div>
  ` : '';

  container.innerHTML = presetsHtml + tmpl.fields.map(f => {
    if (f.type === 'select') {
      return `
        <div>
          <label class="block text-xs font-semibold text-slate-800 mb-1">${f.label}</label>
          <select id="field-${f.id}" class="w-full text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500">
            ${f.options.map(opt => `<option value="${opt}" ${opt === f.default ? 'selected' : ''}>${opt}</option>`).join('')}
          </select>
          ${f.hint ? `<p class="text-[11px] text-slate-400 mt-1">${f.hint}</p>` : ''}
        </div>
      `;
    } else if (f.type === 'multiselect') {
      const defaults = Array.isArray(f.default)
        ? f.default
        : String(f.default || '').split(',').map(s => s.trim()).filter(Boolean);
      const selectedSet = new Set(defaults);
      const safeVal = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `
        <div>
          <label class="block text-xs font-semibold text-slate-800 mb-1.5">${f.label}</label>
          <input type="hidden" id="field-${f.id}" value="${safeVal(defaults.join(', '))}">
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="${safeVal(f.label)}">
            ${f.options.map(opt => {
              const isSel = selectedSet.has(opt);
              return `
                <button type="button"
                        class="program-chip-option"
                        data-field="${f.id}"
                        data-val="${safeVal(opt)}"
                        data-selected="${isSel ? 'true' : 'false'}"
                        aria-pressed="${isSel ? 'true' : 'false'}">
                  <span class="program-chip-icon" aria-hidden="true">${isSel ? '<i class="fa-solid fa-check"></i>' : ''}</span>
                  <span>${safeVal(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>
          ${f.hint ? `<p class="text-[11px] text-slate-400 mt-1.5">${f.hint}</p>` : ''}
        </div>
      `;
    } else if (f.type === 'textarea') {
      return `
        <div>
          <label class="block text-xs font-semibold text-slate-800 mb-1">${f.label}</label>
          <textarea id="field-${f.id}" rows="3" class="w-full text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" placeholder="${f.default || ''}">${f.default || ''}</textarea>
          ${f.hint ? `<p class="text-[11px] text-slate-400 mt-1">${f.hint}</p>` : ''}
        </div>
      `;
    } else {
      return `
        <div>
          <label class="block text-xs font-semibold text-slate-800 mb-1">${f.label}</label>
          <input type="text" id="field-${f.id}" class="w-full text-xs rounded-lg border-slate-300 focus:border-teal-500 focus:ring-teal-500" value="${f.default || ''}">
          ${f.hint ? `<p class="text-[11px] text-slate-400 mt-1">${f.hint}</p>` : ''}
        </div>
      `;
    }
  }).join('');

  // Bind quick preset buttons for Program Inovasi Kustom
  if (Array.isArray(tmpl.presets) && tmpl.presets.length) {
    container.querySelectorAll('.program-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-preset-idx'));
        const preset = tmpl.presets[idx];
        if (!preset) return;
        ['judulKustom', 'deskripsiKustom', 'tujuanKustom'].forEach(key => {
          const el = document.getElementById(`field-${key}`);
          if (el && preset[key]) el.value = preset[key];
        });
        container.querySelectorAll('.program-preset-btn').forEach(b => {
          b.setAttribute('data-selected', b === btn ? 'true' : 'false');
        });
        showToast(`Preset "${preset.label}" diterapkan`, 'success');
      });
    });
  }

  // Bind multiselect chip toggle buttons
  container.querySelectorAll('.program-chip-option').forEach(btn => {
    btn.addEventListener('click', () => {
      const fieldId = btn.getAttribute('data-field');
      const hidden = document.getElementById(`field-${fieldId}`);
      if (!hidden) return;
      const groupBtns = [...container.querySelectorAll(`.program-chip-option[data-field="${fieldId}"]`)];
      const currentlySelected = btn.getAttribute('data-selected') === 'true';
      const selectedCount = groupBtns.filter(b => b.getAttribute('data-selected') === 'true').length;
      if (currentlySelected && selectedCount <= 1) {
        showToast('Minimal pilih 1 opsi', 'info');
        return;
      }
      const nextState = !currentlySelected;
      btn.setAttribute('data-selected', String(nextState));
      btn.setAttribute('aria-pressed', String(nextState));
      const iconWrap = btn.querySelector('.program-chip-icon');
      if (iconWrap) iconWrap.innerHTML = nextState ? '<i class="fa-solid fa-check"></i>' : '';
      hidden.value = groupBtns
        .filter(b => b.getAttribute('data-selected') === 'true')
        .map(b => b.getAttribute('data-val'))
        .filter(Boolean)
        .join(', ');
    });
  });

  // ── Khusus Template Kalender: Bukan Program BAB, Langsung Generate Excel (.xlsx) ──
  const isKalender = tmplId === 'kalender-sekolah';
  const aiControls = document.getElementById('ai-controls-wrapper');
  const kaldikBanner = document.getElementById('kalender-info-banner');
  const pbdContext = document.getElementById('program-pbd-context');
  const faseWrapper = document.getElementById('program-fase-wrapper');
  const faseSelect = document.getElementById('inp-fase-kelas');
  const notesWrapper = document.getElementById('program-notes-wrapper');
  const notesInput = document.getElementById('inp-catatan-tambahan');
  const btnGen = document.getElementById('btn-generate-program');
  const btnGenLabel = document.getElementById('btn-generate-label');
  const btnGenIcon = document.getElementById('btn-generate-icon');

  if (notesInput && tmpl.notesPlaceholder) {
    notesInput.placeholder = tmpl.notesPlaceholder;
  }
  if (faseSelect) {
    if (tmplId === 'hari-belajar-guru') {
      faseSelect.value = 'Seluruh Pendidik dan Tenaga Kependidikan (PTK)';
    } else if (faseSelect.value === 'Seluruh Pendidik dan Tenaga Kependidikan (PTK)') {
      faseSelect.value = 'Fase A, B, dan C (Kelas 1 - 6)';
    }
  }

  if (isKalender) {
    if (aiControls) aiControls.classList.add('hidden');
    if (kaldikBanner) kaldikBanner.classList.remove('hidden');
    if (pbdContext) pbdContext.classList.add('hidden');
    if (faseWrapper) faseWrapper.classList.add('hidden');
    if (notesWrapper) notesWrapper.classList.add('hidden');
    if (btnGen) {
      btnGen.className = 'w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-emerald-200 transition-all cursor-pointer';
    }
    if (btnGenLabel) btnGenLabel.textContent = 'Generate File Excel Kalender (.xlsx)';
    if (btnGenIcon) btnGenIcon.className = 'fa-solid fa-file-excel text-emerald-200 text-base';
  } else {
    if (aiControls) aiControls.classList.remove('hidden');
    if (kaldikBanner) kaldikBanner.classList.add('hidden');
    if (pbdContext) pbdContext.classList.remove('hidden');
    if (faseWrapper) faseWrapper.classList.remove('hidden');
    if (notesWrapper) notesWrapper.classList.remove('hidden');
    if (btnGen) {
      btnGen.className = 'w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white font-bold text-sm shadow-md shadow-teal-500/20 transition-all cursor-pointer';
    }
    if (btnGenLabel) btnGenLabel.textContent = 'Buat Program Sekolah (AI)';
    if (btnGenIcon) btnGenIcon.className = 'fa-solid fa-wand-magic-sparkles text-amber-300';
  }
}

/**
 * Handle direct generation & download of Kalender Pendidikan Excel (.xlsx) 3-Sheet
 * (Khusus Kalender Pendidikan: bukan program naratif BAB I-V, melainkan spreadsheet resmi acuan Kaldik SD Kemendikdasmen)
 */
async function handleGenerateKaldikExcelDirectly() {
  const namaSekolah = document.getElementById('inp-nama-sekolah')?.value?.trim();
  const tahunAjaran = document.getElementById('inp-tahun-ajaran')?.value?.trim() || '2026/2027';
  const jenjang = document.getElementById('inp-jenjang')?.value?.trim() || 'Sekolah Dasar (SD)';
  const kota = document.getElementById('inp-kota')?.value?.trim() || state.settings?.kabupaten || '';
  const penyusun = document.getElementById('inp-penyusun')?.value?.trim();
  const nipPenyusun = document.getElementById('inp-nip-penyusun')?.value?.trim();
  const kepalaSekolah = document.getElementById('inp-kepala-sekolah')?.value?.trim();
  const nipKepalaSekolah = document.getElementById('inp-nip-kepala-sekolah')?.value?.trim();
  const tanggalPengesahan = document.getElementById('inp-tanggal-pengesahan')?.value?.trim();

  if (!namaSekolah) {
    const disclosure = document.getElementById('program-identity-disclosure');
    if (disclosure) disclosure.open = true;
    const elSek = document.getElementById('inp-nama-sekolah');
    elSek?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => elSek?.focus(), 200);
    showToast('Nama Satuan Pendidikan wajib diisi untuk KOP Kalender', 'error');
    return;
  }

  // Ambil parameter spesifik kalender jika ada
  const tmpl = getRegionalProgramTemplateById('kalender-sekolah');
  const spesifik = {};
  if (tmpl) {
    tmpl.fields.forEach(f => {
      const el = document.getElementById(`field-${f.id}`);
      if (el) spesifik[f.id] = el.value.trim();
    });
  }

  currentProgramData = {
    metadata: {
      template_id: 'kalender-sekolah',
      judul_program: 'KALENDER PENDIDIKAN SATUAN PENDIDIKAN (KPSP)',
      subjudul: `Pedoman Alokasi Waktu Efektif Belajar & Agenda Sekolah Tahun Ajaran ${tahunAjaran} (Format Excel .xlsx)`,
      nama_sekolah: namaSekolah,
      tahun_ajaran: tahunAjaran,
      fase_jenjang: jenjang,
      kota: kota,
      kabupaten: kota,
      instansi: state.settings?.nama_instansi || 'DINAS PENDIDIKAN',
      region_profile: state.settings?.region_profile || 'custom',
      penyusun: penyusun || 'Tim Pengembang Kurikulum',
      nip_penyusun: nipPenyusun || '-',
      kepala_sekolah: kepalaSekolah || '',
      nip_kepala_sekolah: nipKepalaSekolah || '',
      tanggal_pengesahan: tanggalPengesahan || `13 Juli ${(tahunAjaran || '2026/2027').split('/')[0] || '2026'}`,
      is_excel_only: true,
    },
    spesifik,
  };

  // Unduh langsung file Excel & tampilkan pratinjau khusus spreadsheet
  await downloadKaldikExcel(currentProgramData);
  showCanvasResult(currentProgramData);
}

/**
 * Handle AI Generation with SSE Streaming Monitor
 */
async function handleGenerateProgram() {
  // KHUSUS KALENDER PENDIDIKAN: BUKAN PROGRAM BAB I-V, LANGSUNG EKSPOR EXCEL (.XLSX)
  if (selectedTemplateId === 'kalender-sekolah') {
    await handleGenerateKaldikExcelDirectly();
    return;
  }

  const namaSekolah = document.getElementById('inp-nama-sekolah')?.value?.trim();
  const tahunAjaran = document.getElementById('inp-tahun-ajaran')?.value?.trim();
  const jenjang = document.getElementById('inp-jenjang')?.value?.trim();
  const kota = document.getElementById('inp-kota')?.value?.trim() || getDefaultOrganizationCity();
  const penyusun = document.getElementById('inp-penyusun')?.value?.trim();
  const nipPenyusun = document.getElementById('inp-nip-penyusun')?.value?.trim();
  const jabatanPenyusun = document.getElementById('inp-jabatan-penyusun')?.value?.trim() || 'Koordinator Program';
  const tanggalPengesahan = document.getElementById('inp-tanggal-pengesahan')?.value?.trim();
  const kepalaSekolah = document.getElementById('inp-kepala-sekolah')?.value?.trim();
  const nipKepalaSekolah = document.getElementById('inp-nip-kepala-sekolah')?.value?.trim();
  const komiteSekolah = document.getElementById('inp-komite-sekolah')?.value?.trim();
  const pengawas = document.getElementById('inp-pengawas')?.value?.trim();
  const nipPengawas = document.getElementById('inp-nip-pengawas')?.value?.trim();
  const opsiPengesahan = document.getElementById('inp-opsi-pengesahan')?.value || 'lengkap';
  const faseKelas = document.getElementById('inp-fase-kelas')?.value?.trim() || 'Fase A, B, dan C (Kelas 1 - 6)';
  const kondisiRaporPendidikan = document.getElementById('inp-rapor-pendidikan')?.value?.trim() || '';
  const paguAnggaran = document.getElementById('inp-pagu-bosp')?.value?.trim() || '';
  const catatanTambahan = document.getElementById('inp-catatan-tambahan')?.value?.trim() || '';
  const aiProvider = document.getElementById('program-ai-model-select')?.value || 'gemini-flash';
  const generateMode = document.getElementById('program-generate-mode-select')?.value || 'section';

  if (!namaSekolah) {
    const disclosure = document.getElementById('program-identity-disclosure');
    if (disclosure) disclosure.open = true;
    const elSek = document.getElementById('inp-nama-sekolah');
    elSek?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => elSek?.focus(), 200);
    showToast('Nama Satuan Pendidikan wajib diisi terlebih dahulu', 'error');
    return;
  }

  // Reset archive link & tab saat menyusun dokumen baru
  currentArchiveId = null;
  activeProgramTab = 'all';
  updateSaveArchiveButtonLabel();

  // Collect specific fields
  const tmpl = getRegionalProgramTemplateById(selectedTemplateId);
  const spesifik = {};
  if (tmpl) {
    tmpl.fields.forEach(f => {
      const el = document.getElementById(`field-${f.id}`);
      if (el) spesifik[f.id] = el.value.trim();
    });
  }

  currentProgramInput = {
    template: selectedTemplateId,
    identitas: {
      namaSekolah,
      tahunAjaran,
      jenjang,
      faseKelas,
      kota,
      regionProfile: state.settings?.region_profile || 'custom',
      penyusun: penyusun || 'Tim Pengembang Kurikulum',
      nipPenyusun,
      jabatanPenyusun,
      tanggalPengesahan,
      kepalaSekolah,
      nipKepalaSekolah,
      komiteSekolah,
      pengawas,
      nipPengawas,
      opsiPengesahan,
      kondisiRaporPendidikan,
      paguAnggaran,
      catatanTambahan,
      kopSuratUrl: currentSchoolKopSuratUrl || '',
    },
    spesifik,
    aiProvider,
  };

  // Launch AI Live Monitor
  if (hasActiveAiJob()) { showToast('Tinjau hasil atau selesaikan proses AI yang masih terbuka terlebih dahulu.', 'info'); return; }
  const monitor = openAiLiveMonitor({
    title: 'Menyusun Dokumen Program Sekolah',
    subtitle: `${tmpl?.title || 'Program Kerja'}. Tinjau draf sebelum digunakan.`,
    steps: generateMode === 'section' ? [
      { id: 1, label: 'BAB I', icon: 'fa-book-open' },
      { id: 2, label: 'BAB II', icon: 'fa-graduation-cap' },
      { id: 3, label: 'BAB III & RAB', icon: 'fa-calendar-check' },
      { id: 4, label: 'BAB IV & V', icon: 'fa-clipboard-list' },
      { id: 5, label: 'Finalisasi', icon: 'fa-file-circle-check' },
    ] : [
      { id: 1, label: 'Menyiapkan acuan program' },
      { id: 2, label: 'Menyusun kerangka' },
      { id: 3, label: 'Menyusun isi program' },
      { id: 4, label: 'Memeriksa draf' },
    ],
    onCancel: () => {
      showToast('Penyusunan program dibatalkan', 'info');
    },
  });

  // JIKA MEMILIH MODE BERTAHAP PER-BAB (REKOMENDASI: BEBAS LIMIT TOKEN & NARASI MENDALAM)
  if (generateMode === 'section') {
    await handleGenerateBySections(monitor, currentProgramInput, tmpl);
    return;
  }

  let rawGeneratedResult = null;

  try {
    await streamPost('/program-sekolah/generate-stream', currentProgramInput, (event, payload) => {
      if (event === 'step') {
        monitor.updateStep(payload.step, payload.title, payload.message, payload.percent);
      } else if (event === 'token') {
        monitor.appendToken(payload.text || '');
      } else if (event === 'reset') {
        monitor.reset(payload.message);
      } else if (event === 'done') {
        rawGeneratedResult = payload;
      } else if (event === 'error') {
        throw new Error(payload.message || 'Gagal menghasilkan dokumen');
      }
    }, { signal: monitor.signal, jobId: monitor.id });

    if (rawGeneratedResult) {
      monitor.complete(() => {
        if (rawGeneratedResult.metadata) {
          rawGeneratedResult.metadata.spesifik_input = spesifik;
          if (faseKelas) rawGeneratedResult.metadata.fase_jenjang = faseKelas;
          if (kondisiRaporPendidikan) rawGeneratedResult.metadata.kondisi_rapor_pendidikan = kondisiRaporPendidikan;
          if (paguAnggaran) rawGeneratedResult.metadata.pagu_anggaran = paguAnggaran;
          if (catatanTambahan) rawGeneratedResult.metadata.catatan_tambahan = catatanTambahan;
          if (currentSchoolKopSuratUrl) rawGeneratedResult.metadata.kop_surat_url = currentSchoolKopSuratUrl;
        }
        rawGeneratedResult.spesifik = spesifik;
        currentProgramData = rawGeneratedResult;
        saveProgramDraftLocally(currentProgramData, currentArchiveId, { synced: false });
        showCanvasResult(currentProgramData);
        showToast('Dokumen Program Kerja berhasil disusun secara lengkap!', 'success');
      }, { autoReview: true });
    } else {
      throw new Error('Hasil respon AI kosong');
    }
  } catch (streamErr) {
    if (!monitor.signal.aborted) monitor.fail(streamErr);
  }
}

/**
 * Handle Granular AI Generation per Chapter (Mengatasi Batasan Token & Narasi Lebih Mendalam)
 */
async function handleGenerateBySections(monitor, baseInput, tmpl) {
  const sections = [
    { key: 'bab1', name: 'BAB I (Pendahuluan & Dasar Hukum)', step: 1, percent: 20 },
    { key: 'bab2', name: 'BAB II (Kajian Konseptual & Profil Lulusan)', step: 2, percent: 45 },
    { key: 'bab3', name: 'BAB III (Rencana Aksi & Estimasi RAB)', step: 3, percent: 70 },
    { key: 'bab4_5', name: 'BAB IV & V (Monev, Indikator & Penutup)', step: 4, percent: 90 },
  ];

  // ── Kata Pengantar Dinamis Per-Template ────────────────────────────────────
  const judul = baseInput.spesifik?.judulKustom || baseInput.spesifik?.judul_kegiatan || tmpl?.defaultJudul || `PROGRAM ${(tmpl?.title || 'KERJA SEKOLAH').toUpperCase()}`;
  const namaSekolah = baseInput.identitas?.namaSekolah || 'satuan pendidikan kami';
  const tahunAjaran = baseInput.identitas?.tahunAjaran || '2025/2026';
  const kepalaSekolah = baseInput.identitas?.kepalaSekolah || 'Kepala Sekolah';

  // Paragraf 1: kontekstual per template & adaptif terhadap wilayah (cek state.settings?.region_profile dulu)
  const regionProfile = baseInput.identitas?.regionProfile || state.settings?.region_profile;
  const isPurwakarta = regionProfile === 'custom'
    ? false
    : (regionProfile === 'purwakarta' || /purwakarta/i.test(String(baseInput.identitas?.kota || '')));
  const kataP1Map = {
    'kokurikuler-p5': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas terselesaikannya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program ini merupakan perwujudan nyata komitmen satuan pendidikan dalam memperkuat 8 Dimensi Profil Lulusan sebagaimana amanat SK BSKAP No. 058/H/KR/2025 dan Permendikdasmen No. 13 Tahun 2025 tentang Kurikulum Merdeka.`,
    '7kaih': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program 7 Kebiasaan Anak Indonesia Hebat (7 KAIH) ini merupakan wujud nyata harmonisasi antara kebijakan karakter nasional${isPurwakarta ? ' dan falsafah budaya lokal Purwakarta "7 Poé Atikan Purwakarta Istimewa"' : ' dengan budaya positif dan kearifan lokal satuan pendidikan'} demi membentuk murid yang berkarakter, sehat, dan berprestasi.`,
    'hari-belajar-guru': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program Hari Belajar Guru (HBG) dan Komunitas Belajar (Kombel) ini merupakan ikhtiar kolektif dalam meningkatkan kompetensi, refleksi praksis, dan kolaborasi profesional seluruh pendidik demi mutu pembelajaran yang terus berkembang.`,
    'literasi': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program Gerakan Literasi Sekolah (GLS) ini merupakan respons strategis terhadap capaian literasi pada Rapor Pendidikan sekolah, sekaligus upaya membangun budaya membaca yang mengakar dan membekali murid dengan kecakapan literasi abad ke-21.`,
    'uks': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program UKS dan Sekolah Sehat ini merupakan implementasi Trias UKS yang holistik, disinergikan dengan Gerakan Sekolah Sehat Kemendikdasmen demi mewujudkan murid yang sehat fisik, jiwa, dan lingkungan belajarnya.`,
    'adiwiyata': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program Adiwiyata dan Lingkungan Hidup Berkelanjutan ini merupakan wujud integrasi Program Berbudaya Lingkungan Hidup di Sekolah (PBLHS)${isPurwakarta ? ' dengan kearifan lokal Program Tatanen di Bale Atikan (TdBA) khas Purwakarta' : ' dengan pembiasaan peduli dan berbudaya lingkungan di satuan pendidikan'}, demi membentuk insan yang peduli dan berwawasan lingkungan.`,
    'keagamaan': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program Pembiasaan Keagamaan dan Akhlak Mulia ini merupakan upaya memperkuat fondasi spiritual dan moral murid melalui habituasi ibadah yang konsisten, keteladanan guru, serta penguatan moderasi beragama di lingkungan satuan pendidikan.`,
    'kalender-sekolah': `Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program Kalender Pendidikan Satuan Pendidikan (KPSP) ini disusun sebagai pedoman resmi operasional alokasi waktu efektif pembelajaran, hari libur, dan matriks agenda tahunan sekolah yang berpedoman pada Permendikdasmen No. 13 Tahun 2025${isPurwakarta ? ' dan Surat Edaran Kadisdik Purwakarta No. 400.3.5/2367-Dikdas/2026' : ' serta pedoman kalender pendidikan Dinas Pendidikan setempat'}.`,
  };
  const kataP1 = kataP1Map[baseInput.template] || `Puji syukur ke hadirat Tuhan Yang Maha Esa atas terselesaikannya dokumen ${judul} Tahun Ajaran ${tahunAjaran} di ${namaSekolah}. Program kerja ini disusun sebagai panduan strategis dan operasional untuk meningkatkan mutu pendidikan, membangun karakter murid, dan menggerakkan ekosistem belajar yang kondusif dan bermakna.`;

  let accumulated = {
    metadata: {
      template_id: baseInput.template,
      judul_program: judul,
      nama_sekolah: namaSekolah,
      tahun_ajaran: tahunAjaran,
      jenjang: baseInput.identitas?.jenjang || 'Sekolah Dasar (SD)',
      fase_jenjang: baseInput.identitas?.faseKelas || baseInput.identitas?.jenjang || 'Fase A, B, dan C (Kelas 1 - 6)',
      kota: baseInput.identitas?.kota,
      region_profile: regionProfile || 'custom',
      penyusun: baseInput.identitas?.penyusun,
      nip_penyusun: baseInput.identitas?.nipPenyusun,
      jabatan_penyusun: baseInput.identitas?.jabatanPenyusun || 'Koordinator Program',
      kepala_sekolah: kepalaSekolah,
      nip_kepala_sekolah: baseInput.identitas?.nipKepalaSekolah,
      komite_sekolah: baseInput.identitas?.komiteSekolah || '',
      pengawas: baseInput.identitas?.pengawas || '',
      nip_pengawas: baseInput.identitas?.nipPengawas || '',
      opsi_pengesahan: baseInput.identitas?.opsiPengesahan,
      tanggal_pengesahan: baseInput.identitas?.tanggalPengesahan || `14 Juli ${tahunAjaran.split('/')[0] || '2025'}`,
      kondisi_rapor_pendidikan: baseInput.identitas?.kondisiRaporPendidikan || '',
      pagu_anggaran: baseInput.identitas?.paguAnggaran || '',
      catatan_tambahan: baseInput.identitas?.catatanTambahan || '',
      kop_surat_url: baseInput.identitas?.kopSuratUrl || currentSchoolKopSuratUrl || '',
      spesifik_input: baseInput.spesifik || {},
    },
    spesifik: baseInput.spesifik || {},
    kata_pengantar: [
      kataP1,
      `Dokumen program kerja ini disusun secara sistematis, ilmiah, dan operasional mengacu pada regulasi resmi yang berlaku, mulai dari Undang-Undang Sistem Pendidikan Nasional hingga kebijakan kurikulum terkini. Setiap rencana kegiatan dirancang berbasis data, berorientasi pada capaian murid yang terukur, dan berlandaskan prinsip tata kelola sekolah yang transparan dan akuntabel.`,
      `Kami mengucapkan terima kasih yang sebesar-besarnya kepada Bapak/Ibu ${kepalaSekolah} selaku Kepala Sekolah yang telah memberikan arahan dan dukungan penuh, kepada seluruh Dewan Guru, Tenaga Kependidikan, Komite Sekolah, serta para orang tua murid yang telah berkontribusi aktif. Kritik dan saran konstruktif senantiasa kami sambut dengan tangan terbuka demi penyempurnaan program di tahun-tahun mendatang.`
    ]
  };

  const completedSections = [];
  try {
    for (const sec of sections) {
      monitor.signal.throwIfAborted();
      monitor.updateStep(sec.step, `Menyusun ${sec.name}`, `AI sedang menyusun narasi mendalam untuk ${sec.name}...`, sec.percent);
      monitor.appendToken(`\n=== [Bagian ${sec.step}/4] Menyusun ${sec.name} ===\n`);

      let res;
      let streamError = null;
      await streamPost('/program-sekolah/generate-section-stream', {
          template: baseInput.template,
          identitas: baseInput.identitas,
          spesifik: baseInput.spesifik,
          section: sec.key,
          aiProvider: baseInput.aiProvider,
          currentData: accumulated
      }, (event, payload) => {
        if (event === 'token') monitor.appendToken(payload.text);
        if (event === 'reset') monitor.reset(payload.message);
        if (event === 'done') res = payload;
        if (event === 'error') streamError = new Error(payload?.message || `Gagal menyusun ${sec.name}`);
      }, { signal: monitor.signal, jobId: `${monitor.id}-${sec.step}` });

      if (streamError) throw streamError;
      if (!res || !res.data || !res.data.mergedData) {
        throw new Error(res?.message || `Gagal menyusun ${sec.name}`);
      }

      accumulated = { ...accumulated, ...res.data.mergedData };
      completedSections.push(sec.key);
      monitor.appendToken(`[SUKSES] ${sec.name} tersedia untuk ditinjau.\n`);
    }

    monitor.updateStep(5, 'Finalisasi Dokumen Program', 'Mengintegrasikan instrumen asesmen dan lembar refleksi...', 98);

    monitor.complete(() => {
      currentProgramData = accumulated;
      saveProgramDraftLocally(currentProgramData, currentArchiveId);
      showCanvasResult(currentProgramData);
      showToast('Dokumen Program Kerja (Semua Bab) berhasil disusun secara bertahap dengan narasi komprehensif!', 'success');
    }, { autoReview: true });
  } catch (err) {
    if (completedSections.length) {
      const missing = sections.filter(section => !completedSections.includes(section.key)).map(section => section.name);
      accumulated._generation = { partial: true, missingSections: missing };
      monitor.complete(() => {
        currentProgramData = accumulated;
        saveProgramDraftLocally(currentProgramData, currentArchiveId);
        showCanvasResult(accumulated);
      }, { partial: true, warnings: [`Bagian belum tersedia: ${missing.join(', ')}. Tinjau hasil yang sudah selesai sebelum melanjutkan.`] });
    } else if (!monitor.signal.aborted) monitor.fail(err);
  }
}

/**
 * Hydrate currentProgramInput and form inputs when loading a document from Archive or local draft
 */
function hydrateInputFromProgramData(data) {
  const m = data?.metadata || {};
  const spesifik = (data?.spesifik && Object.keys(data.spesifik).length > 0)
    ? data.spesifik
    : (m.spesifik_input || {});
  selectedTemplateId = m.template_id || selectedTemplateId;
  currentProgramInput = {
    template: selectedTemplateId,
    identitas: {
      namaSekolah: m.nama_sekolah || '',
      tahunAjaran: m.tahun_ajaran || '',
      jenjang: m.jenjang || m.fase_jenjang || 'Sekolah Dasar (SD)',
      faseKelas: m.fase_jenjang || m.fase_kelas || 'Fase A, B, dan C (Kelas 1 - 6)',
      kota: m.kota || getDefaultOrganizationCity(),
      regionProfile: m.region_profile || state.settings?.region_profile || 'custom',
      penyusun: m.penyusun || '',
      nipPenyusun: m.nip_penyusun || '',
      jabatanPenyusun: m.jabatan_penyusun || 'Koordinator Program',
      tanggalPengesahan: m.tanggal_pengesahan || '',
      kepalaSekolah: m.kepala_sekolah || '',
      nipKepalaSekolah: m.nip_kepala_sekolah || '',
      komiteSekolah: m.komite_sekolah || '',
      pengawas: m.pengawas || '',
      nipPengawas: m.nip_pengawas || '',
      opsiPengesahan: m.opsi_pengesahan || 'lengkap',
      kondisiRaporPendidikan: m.kondisi_rapor_pendidikan || '',
      paguAnggaran: m.pagu_anggaran || '',
      catatanTambahan: m.catatan_tambahan || '',
      kopSuratUrl: m.kop_surat_url || currentSchoolKopSuratUrl || '',
    },
    spesifik,
    aiProvider: document.getElementById('program-ai-model-select')?.value || 'gemini-flash',
  };

  // Sinkronkan form Step 1–3 agar tombol "Ubah Form" & "Regenerate Bab" sesuai dokumen yang dimuat
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (!el || val === undefined || val === null) return;
    const strVal = String(val);
    if (el.tagName === 'SELECT') {
      const opts = Array.from(el.options);
      if (opts.some(o => o.value === strVal)) {
        el.value = strVal;
      } else {
        const lower = strVal.toLowerCase();
        const fuzzy = opts.find(o => {
          const dayMatch = lower.match(/\b(senin|selasa|rabu|kamis|jumat)\b/);
          return dayMatch && o.value.toLowerCase().includes(dayMatch[1]);
        });
        if (fuzzy) el.value = fuzzy.value;
      }
      return;
    }
    el.value = strVal;
  };
  setVal('inp-nama-sekolah', m.nama_sekolah || '');
  setVal('inp-tahun-ajaran', m.tahun_ajaran || '');
  setVal('inp-kota', m.kota || getDefaultOrganizationCity());
  setVal('inp-penyusun', m.penyusun || '');
  setVal('inp-nip-penyusun', m.nip_penyusun || '');
  setVal('inp-jabatan-penyusun', m.jabatan_penyusun || 'Koordinator Program');
  setVal('inp-tanggal-pengesahan', m.tanggal_pengesahan || '');
  setVal('inp-kepala-sekolah', m.kepala_sekolah || '');
  setVal('inp-nip-kepala-sekolah', m.nip_kepala_sekolah || '');
  setVal('inp-komite-sekolah', m.komite_sekolah || '');
  setVal('inp-pengawas', m.pengawas || '');
  setVal('inp-nip-pengawas', m.nip_pengawas || '');
  setVal('inp-opsi-pengesahan', m.opsi_pengesahan || 'lengkap');
  setVal('inp-rapor-pendidikan', m.kondisi_rapor_pendidikan || '');
  setVal('inp-pagu-bosp', m.pagu_anggaran || '');
  setVal('inp-catatan-tambahan', m.catatan_tambahan || '');
  if (m.kop_surat_url) currentSchoolKopSuratUrl = m.kop_surat_url;
  document.getElementById('inp-opsi-pengesahan')?.dispatchEvent(new Event('change'));

  // Sinkronkan kartu template terpilih & field spesifik
  document.querySelectorAll('.template-card').forEach(c => {
    const isCurrent = c.getAttribute('data-id') === selectedTemplateId;
    c.className = `template-card p-3.5 rounded-xl border-2 transition-all cursor-pointer relative overflow-hidden flex flex-col justify-between ${
      isCurrent ? 'border-teal-600 bg-teal-50 shadow-sm' : 'border-slate-200 bg-white hover:border-teal-500 hover:bg-slate-50/50'
    }`;
    const footerRow = c.querySelector('div.border-t');
    if (footerRow) {
      footerRow.className = `flex items-center justify-between text-[11px] font-semibold pt-2 border-t border-slate-100/90 ${isCurrent ? 'text-teal-700' : 'text-slate-400'}`;
    }
    const badge = c.querySelector('div.border-t span');
    if (badge) badge.textContent = isCurrent ? '✓ Terpilih' : 'Pilih';
  });
  updateSpecificFieldsUI(selectedTemplateId);
  if (m.fase_jenjang || m.fase_kelas) {
    setVal('inp-fase-kelas', m.fase_jenjang || m.fase_kelas);
  }
  Object.entries(spesifik).forEach(([k, v]) => {
    const joined = Array.isArray(v) ? v.join(', ') : v;
    setVal(`field-${k}`, joined);
    const chipBtns = document.querySelectorAll(`.program-chip-option[data-field="${k}"]`);
    if (chipBtns.length > 0 && joined) {
      const selectedItems = new Set(String(joined).split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
      chipBtns.forEach(btn => {
        const val = String(btn.getAttribute('data-val') || '').trim().toLowerCase();
        const isSel = selectedItems.has(val) || [...selectedItems].some(s => val.includes(s) || s.includes(val));
        btn.setAttribute('data-selected', String(isSel));
        btn.setAttribute('aria-pressed', String(isSel));
        const iconWrap = btn.querySelector('.program-chip-icon');
        if (iconWrap) iconWrap.innerHTML = isSel ? '<i class="fa-solid fa-check"></i>' : '';
      });
    }
  });
}


/**
 * Switch back to Form Wizard View while keeping active document safe in memory
 */
function openProgramFormView() {
  const formView = document.getElementById('program-form-view');
  const resultSec = document.getElementById('program-result-section');
  const activeBar = document.getElementById('program-active-doc-bar');
  const activeTitle = document.getElementById('program-active-doc-title');

  resultSec?.classList.add('hidden');
  formView?.classList.remove('hidden');

  if (activeBar) {
    if (currentProgramData && currentProgramData.metadata) {
      if (activeTitle) {
        activeTitle.textContent = currentProgramData.metadata.judul_program || 'Dokumen Program Aktif';
      }
      activeBar.classList.remove('hidden');
    } else {
      activeBar.classList.add('hidden');
    }
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Switch into Dedicated Document Studio Canvas View (hides Form Wizard)
 */
function showCanvasResult(data) {
  const formView = document.getElementById('program-form-view');
  const resultSec = document.getElementById('program-result-section');
  const canvasEl = document.getElementById('program-canvas');
  if (!resultSec || !canvasEl) return;

  // Pisahkan tegas: sembunyikan seluruh form & banner agar layar fokus 100% ke Kanvas Dokumen
  formView?.classList.add('hidden');
  setGenerationNotice(resultSec, data._generation);

  const studioTitleEl = document.getElementById('studio-doc-title');
  if (studioTitleEl && data?.metadata?.judul_program && !data?._generation?.partial) {
    studioTitleEl.textContent = data.metadata.judul_program;
  }

  const btnExcel = document.getElementById('btn-download-kaldik-excel');
  const btnDocx = document.getElementById('btn-download-docx');
  const btnDocxLampiran = document.getElementById('btn-download-lampiran-only');
  const isKalender = data?.metadata?.template_id === 'kalender-sekolah' || data?.metadata?.is_excel_only || selectedTemplateId === 'kalender-sekolah';

  if (btnExcel) {
    btnExcel.classList.toggle('hidden', !isKalender);
  }
  if (btnDocx) {
    btnDocx.classList.toggle('hidden', isKalender);
  }
  if (btnDocxLampiran) {
    btnDocxLampiran.classList.toggle('hidden', isKalender);
  }

  resultSec.classList.remove('hidden');
  canvasEl.innerHTML = renderProgramCanvas(data, activeProgramTab);
  bindCanvasLiveSync();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Bind live input & blur listeners for contenteditable fields + live RAB sum + localStorage auto-save
 */
let _liveSaveTimer = null;
function bindCanvasLiveSync() {
  const canvasEl = document.getElementById('program-canvas');
  if (!canvasEl) return;

  const commitLiveEdit = (targetEl) => {
    if (!currentProgramData) return;
    if (targetEl && targetEl.dataset?.dirty !== '1') return;
    syncCanvasToProgramData(currentProgramData, { onlyDirty: true });

    // Hitung ulang total RAB secara live jika sel estimasi biaya diedit
    const path = targetEl?.getAttribute?.('data-path') || '';
    if (path.startsWith('bab_3_rencana_program.tabel_anggaran.') && path.endsWith('.total')) {
      const rows = currentProgramData.bab_3_rencana_program?.tabel_anggaran || [];
      let sum = 0;
      rows.forEach(r => {
        const num = parseInt(String(r?.total || '').replace(/[^0-9]/g, ''), 10);
        if (!isNaN(num)) sum += num;
      });
      if (sum > 0) {
        const formatted = `Rp ${sum.toLocaleString('id-ID')}`;
        currentProgramData.bab_3_rencana_program.total_anggaran = formatted;
        const totalCell = canvasEl.querySelector('[data-rab-grand-total="true"]');
        if (totalCell) totalCell.textContent = formatted;
      }
    }

    saveProgramDraftLocally(currentProgramData, currentArchiveId, { synced: false });
  };

  if (!canvasEl.dataset.liveSyncBound) {
    canvasEl.dataset.liveSyncBound = '1';
    canvasEl.addEventListener('blur', (e) => {
      const editable = e.target?.closest?.('[contenteditable="true"]');
      if (editable) commitLiveEdit(editable);
    }, true);

    canvasEl.addEventListener('input', (e) => {
      const editable = e.target?.closest?.('[contenteditable="true"]');
      if (!editable) return;
      editable.dataset.dirty = '1';
      clearTimeout(_liveSaveTimer);
      _liveSaveTimer = setTimeout(() => commitLiveEdit(editable), 600);
    }, true);
  }
}
