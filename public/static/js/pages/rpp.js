import { escapeHtml, showToast, showLoading, hideLoading, populateAiModelSelect, renderTahunAjaranOptions, detectUserDefaultKelas, openAiLiveMonitor, closeAiLiveMonitor, streamPost, hasActiveAiJob } from '../utils.js';
import { api, apiFetch } from '../api.js';
import { state } from '../state.js';
import { navigate } from '../router.js';
import { renderLockedFeature } from '../components.js';
import { saveDocArchive, openArchiveDrawer } from '../storage-archive.js';
import { renderMuatanLokalOptions } from '../lib/region-profile.js';

export async function renderRpp() {
  if (!state.user) {
    return renderLockedFeature(
      'Generator RPP Deep Learning',
      'Maaf, fitur ini khusus untuk anggota terdaftar. Silakan login untuk menyusun RPP Lengkap dalam hitungan detik menggunakan teknologi AI terbaru.',
      ['RPP Kurikulum Merdeka Otomatis', 'AI Deep Learning (Gemini, Mistral)', 'Ekspor ke Word & PDF', 'Tanpa Batas Penggunaan']
    );
  }

  const defaultK = detectUserDefaultKelas(state.user);

  return `
    <div class="animate-fade-in" id="rpp-page">
      <!-- FORM VIEW -->
      <div id="rpp-form-view">
        <!-- Header -->
        <div class="rpp-header flex-col sm:flex-row justify-between items-center">
          <div class="flex items-center gap-4">
            <div class="rpp-logo-mark">
              <i class="fas fa-layer-group"></i>
            </div>
            <div>
              <h1 class="rpp-title">RPP <span>MERDEKA</span></h1>
              <p class="rpp-subtitle"><i class="fas fa-wand-magic-sparkles" aria-hidden="true"></i> DEEP LEARNING ARCHITECT A4EDU</p>
            </div>
          </div>
          <button type="button" id="btn-rpp-archive" class="px-5 py-2.5 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border border-indigo-500/30 text-xs font-bold transition-all flex items-center gap-2 shadow-sm mt-3 sm:mt-0 cursor-pointer">
            <i class="fas fa-folder-open text-amber-500"></i> Riwayat RPP Tersimpan
          </button>
        </div>

        <!-- 3-Column Form -->
        <form id="rpp-form" class="rpp-grid">

          <!-- Column 1: IDENTITAS -->
          <div class="rpp-card">
            <h2 class="rpp-card-title"><i class="fas fa-graduation-cap"></i> Identitas</h2>

            <div class="rpp-row">
              <div class="rpp-col">
                <label class="rpp-label">NAMA SEKOLAH</label>
                <input type="text" name="namaSekolah" value="${escapeHtml(state.user?.sekolah_nama || state.user?.sekolah || '')}" class="rpp-input">
              </div>
              <div class="rpp-col">
                <label class="rpp-label">TAHUN AJARAN</label>
                <select name="tahunAjaran" class="rpp-input">
                  ${renderTahunAjaranOptions()}
                </select>
              </div>
            </div>
            <div class="rpp-row">
              <div class="rpp-col">
                <label class="rpp-label">KEPALA SEKOLAH</label>
                <input type="text" name="namaKepalaSekolah" value="${escapeHtml(state.user?.kepala_sekolah || '')}" class="rpp-input">
              </div>
              <div class="rpp-col">
                <label class="rpp-label">NIP KS</label>
                <input type="text" name="nipKepalaSekolah" value="${escapeHtml(state.user?.nip_kepala_sekolah || '')}" class="rpp-input">
              </div>
            </div>

            <div class="rpp-row">
              <div class="rpp-col">
                <label class="rpp-label">NAMA GURU</label>
                <input type="text" name="namaGuru" value="${escapeHtml(state.user?.nama || '')}" class="rpp-input">
              </div>
              <div class="rpp-col">
                <label class="rpp-label">NIP GURU</label>
                <input type="text" name="nipGuru" value="${escapeHtml(state.user?.nip || '')}" class="rpp-input">
              </div>
            </div>
          </div>

          <!-- Column 2: KURIKULUM -->
          <div class="rpp-card">
            <h2 class="rpp-card-title"><i class="fas fa-book-open"></i> Kurikulum</h2>

            <div class="rpp-row">
              <div class="rpp-col">
                <label class="rpp-label">KELAS</label>
                <select name="jenjangKelas" class="rpp-input">
                  ${[1, 2, 3, 4, 5, 6].map(k => `
                    <option value="Kelas ${k}" ${k === defaultK ? 'selected' : ''}>Kelas ${k}</option>
                  `).join('')}
                </select>
              </div>
              <div class="rpp-col">
                <label class="rpp-label">SEMESTER</label>
                <select name="semester" class="rpp-input">
                  <option selected>Ganjil</option>
                  <option>Genap</option>
                </select>
              </div>
            </div>

            <label class="rpp-label">MATA PELAJARAN</label>
            <select name="mataPelajaran" class="rpp-input" required>
              <option value="">Pilih Mata Pelajaran...</option>
              <option>Pendidikan Agama dan Budi Pekerti</option>
              <option>Pendidikan Pancasila</option>
              <option>Bahasa Indonesia</option>
              <option>Matematika</option>
              <option>Ilmu Pengetahuan Alam dan Sosial (IPAS)</option>
              <option>Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)</option>
              <option>Bahasa Inggris</option>
              <option>Seni Rupa</option>
              <option>Seni Musik</option>
              <option>Seni Tari</option>
              <option>Seni Teater</option>
              <option>Koding dan Kecerdasan Artifisial</option>
              ${renderMuatanLokalOptions()}
            </select>

            <label class="rpp-label">TOPIK / MATERI POKOK</label>
            <input type="text" name="topik" placeholder="Topik utama..." class="rpp-input rpp-input-bold" required>

            <div class="rpp-row">
              <div class="rpp-col" style="flex:1.2">
                <label class="rpp-label">ALOKASI WAKTU</label>
                <input type="text" name="alokasiWaktu" value="2 x 35 Menit" class="rpp-input">
              </div>
              <div class="rpp-col">
                <label class="rpp-label">PERTEMUAN</label>
                <div class="rpp-counter">
                  <button type="button" id="btn-prt-minus" class="rpp-counter-btn">−</button>
                  <span id="prt-count" class="rpp-counter-val">1P</span>
                  <input type="hidden" name="jumlahPertemuan" value="1">
                  <button type="button" id="btn-prt-plus" class="rpp-counter-btn">+</button>
                </div>
              </div>
            </div>
          </div>

          <!-- Column 3: STRATEGI -->
          <div class="rpp-card">
            <h2 class="rpp-card-title"><i class="fas fa-crosshairs"></i> Strategi</h2>

            <label class="rpp-label">MODEL PEMBELAJARAN</label>
            <select name="strategi" class="rpp-input">
              <option>Problem Based Learning (PBL)</option>
              <option>Project Based Learning (PjBL)</option>
              <option>Discovery Learning</option>
              <option>Inquiry Learning</option>
            </select>

            <label class="rpp-label">LAMPIRKAN LKM?</label>
            <select name="lampirkanLKPD" id="sel-lkpd" class="rpp-input rpp-input-highlight">
              <option value="Tidak">Tidak</option>
              <option value="Ya" selected>Ya (Otomatis)</option>
            </select>

            <div class="flex items-center justify-between mb-1 mt-2">
              <label class="rpp-label mb-0">CAPAIAN PEMBELAJARAN (OPSIONAL)</label>
              <button type="button" id="btn-rpp-auto-cp" class="text-[11px] text-teal-600 dark:text-teal-400 font-bold hover:underline flex items-center gap-1 cursor-pointer transition-colors" title="Muat rumusan CP resmi BSKAP No. 046 Tahun 2025">
                <i class="fas fa-book-reader text-teal-500"></i> Muat CP BSKAP 2025
              </button>
            </div>
            <textarea name="capaianPembelajaran" id="input-rpp-cp" rows="3" placeholder="Kosongkan untuk otomatisasi cerdas AI, atau klik 'Muat CP BSKAP 2025'..." class="rpp-input rpp-textarea"></textarea>

            <label class="rpp-label">AI NEURAL ENGINE</label>
            <select name="aiProvider" class="rpp-input">
              <option value="bedrock-deepseek" selected>AWS Bedrock (DeepSeek 3.2)</option>
              <option value="bedrock">AWS Bedrock (Claude Sonnet 4.6)</option>
              <option value="vertex">Vertex AI</option>
              <option value="gemini">Gemini 2.0</option>
              <option value="mistral">Mistral Medium</option>
              <option value="z_ai">GLM-4.7</option>
            </select>

            <!-- Streaming Mode Toggle Switch -->
            <div class="mt-3 flex items-center justify-between p-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-500/20">
              <label class="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none" title="Aktifkan untuk memantau proses berpikir & penyusunan skenario RPP secara realtime">
                <input type="checkbox" id="toggle-rpp-stream" class="rounded accent-teal-600 w-4 h-4 cursor-pointer" ${typeof localStorage !== 'undefined' && localStorage.getItem('kkg_ai_streaming_mode') !== 'false' ? 'checked' : ''}>
                <span><i class="fas fa-satellite-dish text-teal-600 dark:text-teal-400 mr-1 animate-pulse"></i>Live AI Streaming Monitor</span>
              </label>
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300">Live</span>
            </div>
          </div>

          <!-- 8 Dimensi Profil Lulusan (SK BSKAP 058/H/KR/2025) -->
          <div class="rpp-profil-bar">
            <span class="rpp-profil-label">8 DIMENSI PROFIL LULUSAN:</span>
            <div class="rpp-profil-tags" id="profil-tags">
              ${['Keimanan & Ketakwaan', 'Kewargaan', 'Penalaran Kritis', 'Kreativitas', 'Kolaborasi', 'Kemandirian', 'Kesehatan', 'Komunikasi']
        .map(d => `<button type="button" class="rpp-tag" data-dim="${d}" aria-pressed="false"><i class="fas fa-check rpp-tag-check" aria-hidden="true"></i><span>${d}</span></button>`).join('')}
            </div>
          </div>
        </form>

        <!-- Generate Button -->
        <div class="rpp-action-center">
          <button type="button" id="btn-generate-rpp" class="rpp-generate-btn">
            <i class="fas fa-magic"></i> Generate RPP Sekarang
          </button>
        </div>
      </div>

        <div id="rpp-result-view" class="hidden">
        <div class="rpp-result-toolbar">
          <button type="button" id="btn-rpp-back" class="px-5 py-2.5 rounded-full text-sm font-medium border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)] transition-colors cursor-pointer"><i class="fas fa-arrow-left mr-2"></i>Kembali</button>
          <div class="flex gap-2 sm:gap-3 flex-wrap">
            <button type="button" id="btn-rpp-history" class="px-4 py-2.5 rounded-full text-sm font-medium border border-indigo-500/20 bg-indigo-50/50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer"><i class="fas fa-folder-open mr-1.5 text-amber-500"></i>Riwayat</button>
            <button type="button" id="btn-rpp-doc" class="px-5 py-2.5 rounded-full text-sm font-medium border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"><i class="fas fa-file-word mr-2"></i>Unduh .docx</button>
            <button type="button" id="btn-rpp-print" class="px-5 py-2.5 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white rounded-full font-medium text-sm shadow-[var(--shadow-elevated)] hover:-translate-y-0.5 hover:shadow-lg transition-all duration-300 cursor-pointer"><i class="fas fa-print mr-2"></i>Cetak / PDF</button>
          </div>
        </div>

        <div id="rpp-canvas" class="rpp-a4">
          <!-- Content rendered here -->
        </div>

        <!-- Lampiran Section (outside A4 canvas, printed separately) -->
        <div id="rpp-lampiran-section" class="mt-6">
          <div id="lampiran-btn-area" class="flex justify-center gap-4 mb-6 print-hidden">
            <button id="btn-generate-lampiran" class="px-8 py-3 rounded-full font-semibold text-sm bg-teal-600 hover:bg-teal-700 text-white shadow-lg shadow-teal-500/20 hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 cursor-pointer">
              <i class="fas fa-plus mr-2"></i>Generate Lampiran Rubrik &amp; Penilaian
            </button>
          </div>
          <div id="lampiran-canvas" class="hidden">
            <!-- Lampiran content rendered here -->
          </div>
        </div>

        <!-- Smart Content Bridge (Pipeline ke Slide & Soal) -->
        <div id="rpp-bridge-card" class="mt-8 mb-12 p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-indigo-900/90 via-slate-900/95 to-indigo-950 text-white border border-indigo-500/30 shadow-2xl print-hidden">
          <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div class="max-w-xl">
              <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold uppercase tracking-wider mb-3">
                <i class="fas fa-wand-magic-sparkles text-amber-400"></i> Smart Content Bridge
              </div>
              <h3 class="text-xl sm:text-2xl font-bold tracking-tight text-white font-display">Lanjutkan ke Media Ajar &amp; Evaluasi?</h3>
              <p class="text-xs sm:text-sm text-indigo-200/80 font-light mt-1 leading-relaxed">
                Gunakan data RPP ini untuk membuat <strong>Slide Presentasi</strong> dan <strong>Soal Asesmen / TTS</strong> secara otomatis tanpa perlu mengetik ulang informasi topik &amp; tujuan pembelajaran.
              </p>
            </div>
            <div class="flex flex-wrap sm:flex-nowrap gap-3 w-full md:w-auto">
              <button id="btn-bridge-to-slide" type="button" class="flex-1 sm:flex-initial px-6 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 hover:-translate-y-0.5 active:scale-95 transition-all duration-300 flex items-center justify-center gap-2">
                <i class="fas fa-file-powerpoint text-amber-300 text-base"></i> Buat Slide Presentasi
              </button>
              <button id="btn-bridge-to-kisi" type="button" class="flex-1 sm:flex-initial px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold text-xs sm:text-sm shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 hover:-translate-y-0.5 active:scale-95 transition-all duration-300 flex items-center justify-center gap-2">
                <i class="fas fa-puzzle-piece text-yellow-300 text-base"></i> Buat Soal &amp; TTS
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <style>
      /* ===== RPP Header ===== */
      .rpp-header {
        display: flex; align-items: center; justify-content: center;
        gap: 20px; margin-bottom: 32px; padding: 24px;
        background: linear-gradient(135deg, #1e1b4b, #312e81, #1e1b4b);
        border-radius: 20px;
        border: 1px solid rgba(99,102,241,0.3);
      }
      .rpp-logo-mark {
        width: 64px; height: 64px;
        background: rgba(99,102,241,0.15);
        border: 1px solid rgba(99,102,241,0.4);
        border-radius: 16px;
        display: flex; align-items: center; justify-content: center;
        font-size: 1.75rem; color: #a5b4fc;
        box-shadow: 0 0 30px rgba(99,102,241,0.25);
      }
      .rpp-title {
        font-size: clamp(1.5rem, 5vw, 2.5rem); font-weight: 900;
        letter-spacing: -1.5px; line-height: 1; margin: 0;
        font-family: 'Plus Jakarta Sans','Inter',system-ui,sans-serif;
        background: linear-gradient(90deg, #e0e7ff, #a5b4fc);
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      }
      .rpp-subtitle {
        font-size: 0.8rem; font-weight: 800; margin-top: 6px;
        text-transform: uppercase; letter-spacing: 4px;
        color: #a5b4fc;
        display: flex; align-items: center; gap: 8px;
      }

      /* ===== Form Grid ===== */
      .rpp-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px;
      }
      @media (max-width: 1100px) { .rpp-grid { grid-template-columns: 1fr; } }

      .rpp-card {
        background: var(--color-bg-elevated);
        border: 1px solid var(--color-border-subtle);
        border-radius: 16px;
        padding: 25px;
        display: flex; flex-direction: column; gap: 4px;
        box-shadow: 0 4px 24px rgba(0,0,0,0.06);
      }
      .rpp-card-title {
        font-size: 1rem; font-weight: 900; text-transform: uppercase;
        letter-spacing: 1px; color: var(--color-text-primary);
        display: flex; align-items: center; gap: 10px;
        margin-bottom: 8px;
      }
      .rpp-card-title i { color: #6366f1; font-size: 1.1rem; }
      .rpp-label {
        display: block; font-size: 0.625rem; font-weight: 800;
        color: var(--color-text-secondary); text-transform: uppercase;
        letter-spacing: 1.2px; margin-top: 14px; margin-bottom: 5px;
      }
      .rpp-input {
        width: 100%; padding: 10px 14px;
        background: var(--color-bg-tertiary);
        border: 1px solid var(--color-border-default);
        border-radius: 10px;
        color: var(--color-text-primary);
        font-size: 0.875rem;
        transition: border-color 0.2s, box-shadow 0.2s;
      }
      .rpp-input:focus {
        border-color: #6366f1; outline: none;
        box-shadow: 0 0 0 3px rgba(99,102,241,0.15);
      }
      .rpp-input option { background: var(--color-bg-elevated); color: var(--color-text-primary); }
      .rpp-input::placeholder { color: var(--color-text-tertiary); }
      .rpp-input-bold { font-weight: 800; }
      .rpp-input-highlight { border: 2.5px solid #6366f1 !important; }
      .rpp-textarea { resize: vertical; min-height: 80px; font-family: inherit; }
      .rpp-row { display: flex; gap: 12px; }
      .rpp-col { flex: 1; }

      /* ===== Pertemuan Counter ===== */
      .rpp-counter {
        display: flex; align-items: center; justify-content: center;
        gap: 10px;
        background: var(--color-bg-tertiary);
        border: 1.5px solid var(--color-border-default);
        border-radius: 10px;
        padding: 0 10px; height: 42px;
      }
      .rpp-counter-btn {
        background: transparent; border: none;
        color: var(--color-text-primary);
        font-size: 1.125rem; cursor: pointer; padding: 4px 8px;
        border-radius: 6px; transition: background 0.15s;
      }
      .rpp-counter-btn:hover { background: rgba(99,102,241,0.15); color: #6366f1; }
      .rpp-counter-val { font-weight: 800; font-size: 1rem; color: var(--color-text-primary); }

      /* ===== AI Engines ===== */
      .rpp-ai-engines {
        display: grid; grid-template-columns: 1fr 1fr; gap: 10px;
        margin-top: 4px;
      }
      .rpp-engine-option {
        display: flex; align-items: center; gap: 8px;
        padding: 10px 12px;
        border: 1.5px solid var(--color-border-default);
        background: var(--color-bg-tertiary);
        border-radius: 10px;
        font-weight: 700; font-size: 0.6875rem;
        letter-spacing: 0.8px; text-transform: uppercase;
        color: var(--color-text-secondary);
        cursor: pointer; transition: all 0.2s;
      }
      .rpp-engine-option:has(input:checked) {
        border-color: #6366f1;
        background: rgba(99,102,241,0.12);
        color: #6366f1;
        box-shadow: 0 0 0 3px rgba(99,102,241,0.08);
      }
      .rpp-engine-option input[type="radio"] { accent-color: #6366f1; }
      .rpp-engine-highlight { grid-column: span 2; }

      /* ===== Dimensi Profil Bar ===== */
      .rpp-profil-bar {
        margin-top: 20px; padding: 16px 24px;
        background: var(--color-bg-elevated);
        border: 1px solid var(--color-border-subtle);
        border-radius: 16px;
        display: flex; flex-wrap: wrap; gap: 8px;
        align-items: center; justify-content: center;
        box-shadow: 0 4px 24px rgba(0,0,0,0.06);
      }
      .rpp-profil-label {
        font-size: 0.8rem; font-weight: 900; color: var(--color-text-secondary);
        margin-right: 10px; text-transform: uppercase; letter-spacing: 2px;
      }
      .rpp-tag {
        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        padding: 6px 14px; font-size: 0.85rem; font-weight: 600;
        background: var(--color-bg-tertiary);
        border: 1px solid var(--color-border-default);
        border-radius: 8px;
        color: var(--color-text-secondary);
        cursor: pointer; transition: all 0.2s;
      }
      .rpp-tag .rpp-tag-check {
        display: none; font-size: 0.75rem; flex-shrink: 0;
      }
      .rpp-tag.active .rpp-tag-check {
        display: inline-block;
      }
      .rpp-tag:not(.active):hover {
        border-color: #166534;
        color: #166534;
      }
      .rpp-tag.active {
        background: #166534; color: #ffffff;
        border-color: #166534; box-shadow: 0 0 0 3px rgba(22,101,52,0.18);
        font-weight: 700;
      }

      /* ===== Generate Button ===== */
      .rpp-action-center { text-align: center; margin-top: 28px; }
      .rpp-generate-btn {
        padding: 14px 56px;
        background: linear-gradient(135deg, #4f46e5, #6366f1);
        border: none; color: #fff;
        border-radius: 14px;
        font-weight: 800; font-size: 0.9375rem;
        letter-spacing: 1px; cursor: pointer;
        transition: all 0.3s;
        box-shadow: 0 8px 32px rgba(99,102,241,0.3);
      }
      .rpp-generate-btn:hover {
        transform: translateY(-2px);
        box-shadow: 0 12px 40px rgba(99,102,241,0.45);
      }
      .rpp-generate-btn:disabled {
        opacity: 0.5; cursor: not-allowed;
        transform: none;
      }

      /* ===== Result View ===== */
      .rpp-result-toolbar {
        display: flex; justify-content: space-between; align-items: center;
        flex-wrap: wrap; gap: 12px;
        padding: 16px 24px; margin-bottom: 24px;
        background: var(--color-bg-elevated);
        border: 1px solid var(--color-border-subtle);
        border-radius: 12px;
        position: sticky; top: 16px; z-index: 50;
      }
      .rpp-a4 {
        max-width: 21cm; margin: 0 auto;
        background: white; color: black;
        padding: 1.27cm;
        font-family: 'Times New Roman', Times, serif;
        font-size: 11pt; line-height: 1.5;
        box-shadow: 0 20px 60px rgba(0,0,0,0.15);
        border-radius: 4px;
        min-height: 29.7cm;
      }
      .rpp-a4 h2 { text-transform: uppercase; margin: 10px 0; text-align: center; }
      .rpp-a4 h3, .rpp-a4 h4 { font-weight: bold; font-size: 11pt; margin: 10px 0; }
      .rpp-a4 table.main-table { border-collapse: collapse; width: 100%; margin-bottom: 10px; }
      .rpp-a4 table.main-table th, .rpp-a4 table.main-table td { border: 1px solid black; padding: 8px 12px; vertical-align: top; word-wrap: break-word; }
      .rpp-a4 table.no-border { border-collapse: collapse; width: 100%; border: none; }
      .rpp-a4 table.no-border th, .rpp-a4 table.no-border td { border: none; padding: 0; }
      .rpp-a4 .section-title {
        font-weight: bold; font-size: 11pt; text-transform: uppercase;
        margin-top: 16px; margin-bottom: 6px;
        text-decoration: underline;
      }

      @media print {
        #rpp-form-view, .rpp-result-toolbar, .sidebar, .app-header { display: none !important; }
        .rpp-a4 { box-shadow: none; margin: 0; padding: 0; }
      }
    </style>
  `;
}

// Store current RPP state for DOCX download
let currentRppFormData = null;
let currentRppContent = null;
let currentLampiran = null;

export function initRpp() {
  const form = document.getElementById('rpp-form');
  if (!form) return;

  populateAiModelSelect('select[name="aiProvider"]');

  // Prefill otomatis dari modul Analisis CP jika ada
  try {
    const rawPrefill = sessionStorage.getItem('kkg_rpp_prefill');
    if (rawPrefill) {
      sessionStorage.removeItem('kkg_rpp_prefill');
      const prefill = JSON.parse(rawPrefill);
      if (prefill.mataPelajaran) {
        const mapelSelect = form.querySelector('select[name="mataPelajaran"]');
        if (mapelSelect) {
          for (let opt of mapelSelect.options) {
            const optVal = opt.value.toLowerCase();
            const prefVal = prefill.mataPelajaran.toLowerCase();
            if (optVal.includes(prefVal) || prefVal.includes(optVal) ||
                (optVal.includes('ipas') && prefVal.includes('ipas')) ||
                (optVal.includes('pancasila') && prefVal.includes('pancasila')) ||
                (optVal.includes('matematika') && prefVal.includes('matematika'))) {
              mapelSelect.value = opt.value;
              break;
            }
          }
        }
      }
      if (prefill.jenjangKelas) {
        const kelasSelect = form.querySelector('select[name="jenjangKelas"]');
        if (kelasSelect) kelasSelect.value = prefill.jenjangKelas;
      }
      if (prefill.semester) {
        const semSelect = form.querySelector('select[name="semester"]');
        if (semSelect) {
          semSelect.value = (prefill.semester === 1 || prefill.semester === '1' || prefill.semester === 'Ganjil') ? 'Ganjil' : 'Genap';
        }
      }
      if (prefill.topik) {
        const topikInput = form.querySelector('input[name="topik"]');
        if (topikInput) topikInput.value = prefill.topik;
      }
      if (prefill.cp) {
        const cpInput = document.getElementById('input-rpp-cp');
        if (cpInput) cpInput.value = prefill.cp;
      }
      showToast(`Data materi "${prefill.topik || 'Topik'}" dari Analisis CP berhasil dimuat ke RPP!`, 'success');
    }
  } catch (err) {
    console.warn('Failed to parse RPP prefill:', err);
  }

  const selectedDimensions = new Set();

  // Profil dimension tags
  document.querySelectorAll('.rpp-tag').forEach(tag => {
    tag.addEventListener('click', () => {
      const dim = tag.dataset.dim;
      if (selectedDimensions.has(dim)) {
        selectedDimensions.delete(dim);
        tag.classList.remove('active');
        tag.setAttribute('aria-pressed', 'false');
      } else {
        selectedDimensions.add(dim);
        tag.classList.add('active');
        tag.setAttribute('aria-pressed', 'true');
      }
    });
  });

  const prtCount = document.getElementById('prt-count');
  const prtInput = form.querySelector('input[name="jumlahPertemuan"]');
  const btnMinus = document.getElementById('btn-prt-minus');
  const btnPlus = document.getElementById('btn-prt-plus');
  
  if (btnMinus) {
    btnMinus.onclick = () => {
      let currentVal = parseInt(prtInput.value, 10) || 1;
      let p = Math.max(1, currentVal - 1);
      prtCount.textContent = p + 'P';
      prtInput.value = p;
    };
  }
  
  if (btnPlus) {
    btnPlus.onclick = () => {
      let currentVal = parseInt(prtInput.value, 10) || 1;
      let p = Math.min(10, currentVal + 1);
      prtCount.textContent = p + 'P';
      prtInput.value = p;
    };
  }

  // LKPD highlight
  const selLKPD = document.getElementById('sel-lkpd');
  if (selLKPD) {
    selLKPD.addEventListener('change', () => {
      selLKPD.classList.toggle('rpp-input-highlight', selLKPD.value === 'Ya');
    });
  }

  // Listener Muat CP Resmi BSKAP 2025 di Form RPP
  document.getElementById('btn-rpp-auto-cp')?.addEventListener('click', async () => {
    const mapel = form.querySelector('select[name="mataPelajaran"]')?.value;
    const kelas = form.querySelector('select[name="jenjangKelas"]')?.value;

    if (!mapel || !kelas) {
      showToast('Pilih Mata Pelajaran dan Jenjang Kelas terlebih dahulu!', 'warning');
      return;
    }

    const btn = document.getElementById('btn-rpp-auto-cp');
    const oldHtml = btn.innerHTML;
    try {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Memuat...';
      const resp = await api(`/kisi/cp-reference?mataPelajaran=${encodeURIComponent(mapel)}&jenjangKelas=${encodeURIComponent(kelas)}`);
      const cpVal = resp?.data?.cp;
      if (cpVal) {
        const cpInput = document.getElementById('input-rpp-cp');
        if (cpInput) {
          cpInput.value = cpVal;
          cpInput.focus();
        }
        showToast(`CP resmi ${resp.data.fase} (${resp.data.source || 'BSKAP No. 046/2025'}) berhasil dimuat!`, 'success');
      } else {
        showToast('Rumusan CP resmi belum tersedia untuk kombinasi ini. AI akan memformulasikannya otomatis.', 'info');
      }
    } catch (e) {
      console.error('Failed to load CP reference:', e);
      showToast('Gagal memuat referensi CP: ' + e.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = oldHtml;
    }
  });

  // Synchronize AI Streaming Mode toggle preference
  const toggleRppStreamEl = document.getElementById('toggle-rpp-stream');
  if (toggleRppStreamEl) {
    const isStreamOn = localStorage.getItem('kkg_ai_streaming_mode') !== 'false';
    toggleRppStreamEl.checked = isStreamOn;
    toggleRppStreamEl.addEventListener('change', () => {
      localStorage.setItem('kkg_ai_streaming_mode', toggleRppStreamEl.checked ? 'true' : 'false');
      showToast(toggleRppStreamEl.checked ? '📡 Mode Streaming AI Aktif: Proses berpikir AI akan terpantau realtime.' : 'Mode Streaming AI Dinonaktifkan.', 'info');
    });
  }

  // Handle Enter-key form submit on #rpp-form cleanly without full page reload
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    document.getElementById('btn-generate-rpp')?.click();
  });

  // Generate button
  document.getElementById('btn-generate-rpp')?.addEventListener('click', async () => {
    if (hasActiveAiJob() || document.getElementById('btn-generate-rpp').disabled) { showToast('Tinjau hasil atau selesaikan proses AI yang masih terbuka terlebih dahulu.', 'info'); return; }
    const fd = new FormData(form);
    const data = Object.fromEntries(fd.entries());
    data.profilLulusan = Array.from(selectedDimensions);

    if (!data.mataPelajaran || !data.mataPelajaran.trim()) {
      showToast('Harap isi Mata Pelajaran.', 'error'); return;
    }
    if (!data.topik || !data.topik.trim()) {
      showToast('Harap isi Topik/Materi terlebih dahulu.', 'error'); return;
    }

    const isStreaming = localStorage.getItem('kkg_ai_streaming_mode') !== 'false';
    const btn = document.getElementById('btn-generate-rpp');
    const buttonMarkup = btn.innerHTML;
    btn.disabled = true;

    if (isStreaming) {
      btn.innerHTML = '<i class="fas fa-satellite-dish animate-pulse"></i> Streaming RPP...';

      const monitor = openAiLiveMonitor({
        title: 'Menyusun RPP',
        subtitle: `Menyusun modul ajar ${data.mataPelajaran || ''} (${data.jenjangKelas || 'SD'}) - "${data.topik}"`,
        modelName: data.aiProvider || 'AI Engine',
        steps: [
          { id: 1, label: 'Menyiapkan capaian pembelajaran', icon: 'fa-book-open' },
          { id: 2, label: 'Menyusun kegiatan pembelajaran', icon: 'fa-lightbulb' },
          { id: 3, label: 'Memeriksa struktur RPP', icon: 'fa-clipboard-check' },
          { id: 4, label: 'Finalisasi', icon: 'fa-wand-magic-sparkles' }
        ]
      });

      let finalResultData = null;

      try {
        await streamPost('/rpp/generate-stream', data, (event, payload) => {
          if (event === 'step') {
            monitor.updateStep(payload.step, payload.title, payload.message, payload.percent);
          } else if (event === 'token') {
            monitor.appendToken(payload.text);
          } else if (event === 'reset') {
            monitor.reset(payload.message);
          } else if (event === 'done') {
            finalResultData = payload?.data || payload;
          } else if (event === 'error') {
            const msg = (typeof payload === 'object' && payload !== null)
              ? (payload.message || payload.error || JSON.stringify(payload))
              : String(payload);
            throw new Error(msg || 'Gagal generate stream RPP');
          }
        }, { signal: monitor.signal, jobId: monitor.id });

        if (finalResultData) {
          monitor.complete(() => {
            currentRppFormData = data;
            currentRppContent = finalResultData;
            currentLampiran = null;
            renderResult(finalResultData, data);

            const archived = saveDocArchive({
              module: 'rpp',
              title: `${data.mataPelajaran || 'RPP'} - ${data.topik || 'Topik'} (${data.jenjangKelas || 'SD'})`,
              subtitle: `${data.jumlahPertemuan || 1} Pertemuan | ${data.semester || 'Smt 1'}`,
              inputData: data,
              content: finalResultData
            });

            const aiMeta = finalResultData?._ai_meta;
            const aiInfo = aiMeta ? ` (${aiMeta.model})` : '';
            showToast(archived ? 'Draf RPP tersedia dan tersimpan di perangkat ini. Tinjau sebelum digunakan.' : 'Draf RPP tersedia, tetapi arsip perangkat belum tersimpan.', archived ? 'success' : 'warning');
          }, { autoReview: true });
        } else {
          monitor.fail(new Error('Hasil RPP belum diterima. Silakan mulai ulang.'));
        }
      } catch (err) {
        if (!monitor.signal.aborted) monitor.fail(err);
      } finally {
        btn.disabled = false;
        btn.innerHTML = buttonMarkup;
      }
    } else {
      // Non-streaming fallback with Smart Dynamic Loader
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sedang Menyusun RPP...';
      showLoading('AI sedang menyusun RPP Deep Learning...', 'Merancang skenario pembelajaran bermakna (BSKAP 046/2025)');

      try {
        const result = await api('/rpp/generate', {
          method: 'POST',
          body: data,
          timeout: 300000 // 5 menit untuk AI generation agar tidak timeout
        });

        if (result.success) {
          const aiMeta = result.data?._ai_meta;
          const aiInfo = aiMeta ? ` (${aiMeta.model})` : '';
          currentRppFormData = data;
          currentRppContent = result.data;
          currentLampiran = null;
          renderResult(result.data, data);

          // Auto-archive document
          const archived = saveDocArchive({
            module: 'rpp',
            title: `${data.mataPelajaran || 'RPP'} - ${data.topik || 'Topik'} (${data.jenjangKelas || 'SD'})`,
            subtitle: `${data.jumlahPertemuan || 1} Pertemuan | ${data.semester || 'Smt 1'}`,
            inputData: data,
            content: result.data
          });

          showToast(archived ? 'Draf RPP tersedia dan tersimpan di perangkat ini.' : 'Draf RPP tersedia, tetapi arsip lokal penuh atau tidak dapat disimpan. Unduh hasil agar tidak hilang.', archived ? 'success' : 'info');
          if (aiMeta?.failover_from) {
            console.warn('[AI Failover]', aiMeta.failover_from, '→', aiMeta.provider);
            console.warn('[AI Failover Errors]', aiMeta.failover_errors);
            showToast(`⚠️ ${aiMeta.failover_from} gagal: ${(aiMeta.failover_errors || []).join(' | ')}`, 'error');
          }
        } else {
          showToast(result.error?.message || 'Gagal generate RPP', 'error');
        }
      } catch (err) {
        console.error(err);
        showToast('Error: ' + err.message, 'error');
      } finally {
        hideLoading();
        btn.disabled = false;
        btn.innerHTML = buttonMarkup;
      }
    }
  });

  // Archive Drawer Handler
  const handleOpenRppArchive = () => {
    openArchiveDrawer({
      module: 'rpp',
      moduleName: 'RPP Merdeka',
      onSelect: (item) => {
        currentRppFormData = item.inputData;
        currentRppContent = item.content;
        currentLampiran = item.extra?.lampiran || null;
        renderResult(item.content, item.inputData);
        if (currentLampiran) {
          renderLampiran(currentLampiran);
          document.getElementById('lampiran-canvas')?.classList.remove('hidden');
        }
        document.getElementById('rpp-form-view').classList.add('hidden');
        document.getElementById('rpp-result-view').classList.remove('hidden');
        showToast(`Membuka riwayat: ${item.title}`, 'info');
      },
      onDownloadDocx: async (item) => {
        showToast('Menyiapkan file DOCX...', 'info');
        try {
          const resp = await apiFetch('/api/rpp/docx', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              inputData: item.inputData,
              content: item.content,
              lampiran: item.extra?.lampiran || null,
              kopSuratUrl: state.user?.kop_surat_url || null
            })
          });
          if (!resp.ok) throw new Error('Gagal mengunduh');
          const blob = await resp.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const topik = item.inputData?.topik || 'RPP';
          const mapel = item.inputData?.mataPelajaran || 'Mapel';
          a.download = `RPP_${String(mapel).replace(/\s+/g, '_')}_${String(topik).replace(/\s+/g, '_')}.docx`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast('File DOCX berhasil diunduh!', 'success');
        } catch (e) {
          showToast('Gagal mengunduh: ' + e.message, 'error');
        }
      }
    });
  };

  document.getElementById('btn-rpp-archive')?.addEventListener('click', handleOpenRppArchive);
  document.getElementById('btn-rpp-history')?.addEventListener('click', handleOpenRppArchive);
  if (state.pageParams?.archiveId) {
    handleOpenRppArchive();
  }

  // Initialize Lampiran Button
  initLampiranBtn();

  document.getElementById('btn-rpp-back')?.addEventListener('click', () => {
    document.getElementById('rpp-form-view').classList.remove('hidden');
    document.getElementById('rpp-result-view').classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    
    // Pastikan status toggle streaming tetap aktif dan sinkron dengan preferensi localStorage
    const streamToggle = document.getElementById('toggle-rpp-stream');
    if (streamToggle) {
      streamToggle.checked = typeof localStorage !== 'undefined' && localStorage.getItem('kkg_ai_streaming_mode') !== 'false';
    }
    
    // Reset pilihan 8 Dimensi Profil Lulusan saat kembali ke form
    selectedDimensions.clear();
    document.querySelectorAll('#profil-tags .rpp-tag').forEach(tag => {
      tag.classList.remove('active');
      tag.setAttribute('aria-pressed', 'false');
    });

    // Reset lampiran state saat kembali agar draf lampiran baru dapat digenerate
    currentLampiran = null;
    const lampiranCanvas = document.getElementById('lampiran-canvas');
    if (lampiranCanvas) { lampiranCanvas.classList.add('hidden'); lampiranCanvas.innerHTML = ''; }
    const btnArea = document.getElementById('lampiran-btn-area');
    if (btnArea) {
      btnArea.innerHTML = `
        <button id="btn-generate-lampiran" class="px-8 py-3 rounded-full font-semibold text-sm bg-teal-600 hover:bg-teal-700 text-white shadow-lg shadow-teal-500/20 hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 cursor-pointer">
          <i class="fas fa-plus mr-2"></i>Generate Lampiran Rubrik &amp; Penilaian
        </button>`;
      initLampiranBtn();
    }
  });

  // Print
  document.getElementById('btn-rpp-print')?.addEventListener('click', () => window.print());

  // Download DOCX - server-side proper DOCX generation
  document.getElementById('btn-rpp-doc')?.addEventListener('click', async () => {
    if (!currentRppFormData || !currentRppContent) {
      showToast('Tidak ada data RPP. Silakan generate terlebih dahulu.', 'error');
      return;
    }
    const btn = document.getElementById('btn-rpp-doc');
    const origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Menyiapkan DOCX...';
    showToast('Menyiapkan dokumen DOCX...', 'info');

    try {
      const contentForDocx = JSON.parse(JSON.stringify(currentRppContent));
      if (Array.isArray(contentForDocx.pertemuan)) {
        for (const p of contentForDocx.pertemuan) {
          if (p?.lkpd?.gambar?.dataUri && !p.lkpd.gambar.pngBase64) {
            try {
              const pngDataUrl = await rasterizeSvgDataUriForDocx(p.lkpd.gambar.dataUri, p.lkpd.gambar.width || 480, p.lkpd.gambar.height || 300);
              if (pngDataUrl) p.lkpd.gambar.pngBase64 = pngDataUrl;
            } catch (_) {}
          }
        }
      }
      const response = await apiFetch('/api/rpp/docx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputData: currentRppFormData,
          content: contentForDocx,
          lampiran: currentLampiran || null,
          kopSuratUrl: state.user?.kop_surat_url || null
        })
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err?.error?.message || 'Gagal mengunduh DOCX');
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const topik = currentRppFormData.topik || 'RPP';
      const mapel = currentRppFormData.mataPelajaran || 'Mapel';
      a.download = `RPP_${String(mapel).replace(/\s+/g, '_')}_${String(topik).replace(/\s+/g, '_')}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('RPP berhasil diunduh sebagai DOCX!', 'success');
    } catch (err) {
      console.error('RPP DOCX Error:', err);
      showToast('Gagal download DOCX: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = origHtml;
    }
  });

  // Bridge to Slide Presentasi
  document.getElementById('btn-bridge-to-slide')?.addEventListener('click', () => {
    if (!currentRppFormData) {
      showToast('Tidak ada data RPP untuk disinkronkan.', 'error');
      return;
    }
    const ds = currentRppContent?.desain || {};
    const pertemuanTujuan = Array.isArray(currentRppContent?.pertemuan)
      ? currentRppContent.pertemuan.flatMap((p) => {
          const list = p?.tujuan_pertemuan || p?.tujuan;
          return Array.isArray(list) ? list : (list ? [list] : []);
        }).filter(Boolean)
      : [];
    const bridgeData = {
      source: 'rpp',
      target: 'slide',
      mataPelajaran: currentRppFormData.mataPelajaran || '',
      topik: currentRppFormData.topik || '',
      jenjangKelas: currentRppFormData.jenjangKelas || '',
      semester: currentRppFormData.semester || '',
      strategi: currentRppFormData.strategi || '',
      capaian: ds.capaian || '',
      tujuanPembelajaran: ds.tujuan || ds.tujuanPembelajaran || (pertemuanTujuan.length ? pertemuanTujuan.join('; ') : ''),
    };
    sessionStorage.setItem('kkg_bridge_data', JSON.stringify(bridgeData));
    showToast('🚀 Mengalihkan ke Slide Studio...', 'info');
    navigate('slide');
  });

  // Bridge to Kisi-kisi & Asesmen
  document.getElementById('btn-bridge-to-kisi')?.addEventListener('click', () => {
    if (!currentRppFormData) {
      showToast('Tidak ada data RPP untuk disinkronkan.', 'error');
      return;
    }
    const ds = currentRppContent?.desain || {};
    const bridgeData = {
      source: 'rpp',
      target: 'kisi',
      mataPelajaran: currentRppFormData.mataPelajaran || '',
      topik: currentRppFormData.topik || '',
      jenjangKelas: currentRppFormData.jenjangKelas || '',
      semester: currentRppFormData.semester || '',
      capaian: ds.capaian || '',
    };
    sessionStorage.setItem('kkg_bridge_data', JSON.stringify(bridgeData));
    showToast('🧩 Mengalihkan ke Asesmen & Soal Generator...', 'info');
    navigate('kisi');
  });
}

/* ========== Formatting Helpers ========== */
function formatText(text) {
  if (!text && text !== 0) return '-';
  if (typeof text === 'object') {
    if (Array.isArray(text)) {
      text = text.map(item => `- ${typeof item === 'object' ? JSON.stringify(item) : item}`).join('\n');
    } else {
      text = Object.entries(text).map(([k, v]) => `- **${k}**: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n');
    }
  }
  let safeText = String(text)
    .replace(/\\rightarrow/g, '→')
    .replace(/\$|\$/g, '')
    .replace(/\\\\/g, '')
    .replace(/([^\n])\s+-\s+/g, '$1\n- ')
    .replace(/([^\n])\s+-(?=[A-Z])/g, '$1\n- ');

  return safeText.split('\n').filter(l => l.trim()).map(line => {
    let t = line.trim();
    // Handle **bold** markers safely (escape every segment first)
    const parts = t.split('**');
    let html = parts.map((p, i) => i % 2 === 1 ? `<strong>${escapeHtml(p)}</strong>` : escapeHtml(p)).join('');

    if (t.startsWith('-')) {
      html = html.replace(/^-+\s*/, '').trim();
      return `<p style="margin: 0 0 4px 25px; text-indent:-15px; text-align:justify;">&#8226; &nbsp; ${html}</p>`;
    } else if (/^\d+\./.test(t)) {
      const match = t.match(/^(\d+\.)\s*/);
      const prefix = match ? escapeHtml(match[1]) : '';
      html = html.replace(/^\d+\.\s*/, '').trim();
      return `<p style="margin: 0 0 4px 25px; text-indent:-15px; text-align:justify;">${prefix} &nbsp; ${html}</p>`;
    }

    return `<p style="margin: 0 0 4px 0; text-align:justify;">${html}</p>`;
  }).join('');
}

/* ========== Render RPP Result ========== */
function renderResult(data, formData) {
  // Store for DOCX download
  currentRppContent = data;
  currentRppFormData = formData;

  document.getElementById('rpp-form-view').classList.add('hidden');
  document.getElementById('rpp-result-view').classList.remove('hidden');

  const canvas = document.getElementById('rpp-canvas');
  let h = '';

  // Kop Sekolah Resmi (Dinamis per Sekolah)
  const origin = window.location.origin;
  const rawKopUrl = state.user?.kop_surat_url || `${origin}/static/kop_surat.png`;
  const kopSuratUrl = /^(https?:\/\/|\/(?!\/))/i.test(String(rawKopUrl)) ? rawKopUrl : `${origin}/static/kop_surat.png`;
  h += `<div style="text-align:center; margin-bottom: 20px;">
          <img src="${escapeHtml(kopSuratUrl)}" style="width:100%; height:auto; object-fit:contain;" alt="Kop Surat" crossorigin="anonymous">
        </div>`;

  // Judul RPP
  h += `<div style="text-align:center; margin-top:20px;">`;
  h += `<h2 style="font-size:14pt; text-decoration:underline; font-weight:bold; margin-bottom:4px; text-transform:uppercase;">MODUL AJAR / RPP</h2>`;
  h += `<h3 style="font-size:12pt; font-weight:bold; margin-top:0;">KURIKULUM MERDEKA</h3>`;
  h += `</div>`;

  // Identity Table
  h += `<table class="main-table">
      <tr><td style="width:30%"><b>Satuan Pendidikan</b></td><td>: ${escapeHtml(formData.namaSekolah || '-')}</td></tr>
      <tr><td><b>Nama Guru</b></td><td>: ${escapeHtml(formData.namaGuru || '-')}</td></tr>
      <tr><td><b>Mata Pelajaran</b></td><td>: ${escapeHtml(formData.mataPelajaran || '-')}</td></tr>
      <tr><td><b>Topik / Materi</b></td><td>: ${escapeHtml(formData.topik || '-')}</td></tr>
      <tr><td><b>Kelas / Semester</b></td><td>: ${escapeHtml(formData.jenjangKelas || '-')} / ${escapeHtml(formData.semester || '-')}</td></tr>
      <tr><td><b>Alokasi Waktu</b></td><td>: ${escapeHtml(formData.alokasiWaktu || '-')}</td></tr>
      <tr><td><b>Model Pembelajaran</b></td><td>: ${escapeHtml(formData.strategi || '-')}</td></tr>
    </table>`;

  // A. Identifikasi
  const id = data.identifikasi || {};
  h += `<div class="section-title">A. IDENTIFIKASI MASALAH</div>`;
  h += `<table class="main-table">
      <tr><td style="width:30%"><b>Kesiapan Belajar</b></td><td>${formatText(id.kesiapan)}</td></tr>
      <tr><td><b>Karakteristik Murid</b></td><td>${formatText(id.karakteristik)}</td></tr>
      <tr><td><b>Kebutuhan Khusus</b></td><td>${formatText(id.kebutuhan)}</td></tr>
    </table>`;

  // B. Desain Pembelajaran
  const ds = data.desain || {};
  h += `<div class="section-title">B. DESAIN PEMBELAJARAN</div>`;
  h += `<table class="main-table">
      <tr><td style="width:30%"><b>Capaian Pembelajaran</b></td><td>${formatText(ds.capaian)}</td></tr>
      <tr><td><b>Metode & Strategi</b></td><td>${formatText(ds.metode_pembelajaran || ds.metode_relevan)}</td></tr>
    </table>`;

  // Sarana Prasarana
  const sp = ds.sarana_prasarana || {};
  if (sp.sumber_belajar || sp.media || sp.alat_peraga) {
    h += `<table class="main-table">
          <tr><td style="width:30%"><b>Sumber Belajar</b></td><td>${formatText(sp.sumber_belajar)}</td></tr>
          <tr><td><b>Media</b></td><td>${formatText(sp.media)}</td></tr>
          <tr><td><b>Alat Peraga</b></td><td>${formatText(sp.alat_peraga)}</td></tr>
        </table>`;
  }

  // Diferensiasi
  const dif = ds.diferensiasi || {};
  if (dif.visual || dif.auditori || dif.kinestetik) {
    h += `<table class="main-table">
          <tr><th colspan="2" style="text-align:center; background:#f3f4f6">Diferensiasi Pembelajaran</th></tr>
          <tr><td style="width:30%"><b>Visual</b></td><td>${formatText(dif.visual)}</td></tr>
          <tr><td><b>Auditori</b></td><td>${formatText(dif.auditori)}</td></tr>
          <tr><td><b>Kinestetik</b></td><td>${formatText(dif.kinestetik)}</td></tr>
        </table>`;
  }

  // C. Skenario Pembelajaran
  h += `<div class="section-title">C. SKENARIO PEMBELAJARAN</div>`;

  const pertemuan = data.pertemuan || [];
  pertemuan.forEach((p, pIdx) => {
    h += `<h4 style="text-decoration:underline; margin-top:16px">PERTEMUAN ${escapeHtml(String(p.nomor ?? (pIdx + 1)))}</h4>`;

    // Tujuan Pertemuan
    const tp = p.tujuan_pertemuan || p.tujuan || [];
    if (tp.length > 0) {
      h += `<div style="margin-bottom:8px"><b>Tujuan Pembelajaran:</b></div>`;
      h += `<ol style="margin:0 0 10px 20px">`;
      tp.forEach(t => { h += `<li style="text-align:justify">${escapeHtml(t)}</li>`; });
      h += `</ol>`;
    }

    // Kegiatan Table
    const k = p.kegiatan || {};
    const phases = [
      { key: 'pendahuluan', label: 'PENDAHULUAN', color: '#e0f2fe' },
      { key: 'mindful', label: 'MINDFUL (Berkesadaran)', color: '#fef3c7' },
      { key: 'meaningful', label: 'MEANINGFUL (Bermakna)', color: '#dcfce7' },
      { key: 'joyful', label: 'JOYFUL (Menggembirakan)', color: '#fce7f3' },
      { key: 'penutup', label: 'PENUTUP', color: '#f3e8ff' }
    ];

    h += `<table class="main-table">
          <tr style="background:#1e293b; color:white">
            <th style="width:25%; color:white">Fase</th>
            <th style="width:55%; color:white">Kegiatan</th>
            <th style="width:20%; color:white; text-align:center">Waktu</th>
          </tr>`;

    phases.forEach(ph => {
      const content = k[ph.key];
      if (content) {
        h += `<tr>
                  <td style="background:${ph.color}; font-weight:bold">${ph.label}</td>
                  <td>${formatText(content.isi)}</td>
                  <td style="text-align:center; font-weight:bold">${escapeHtml(content.waktu || '-')}</td>
                </tr>`;
      }
    });
    h += `</table>`;

    // LKPD
    if (p.lkpd) {
      h += `<br clear="all" style="mso-special-character:line-break; page-break-before:always" />`;
      h += `<div style="margin-top:10px;">`;
      h += `<h4 style="text-decoration:underline; text-align:center; text-transform:uppercase; margin-bottom:20px;">LEMBAR KERJA MURID (LKM) - PERTEMUAN ${escapeHtml(String(p.nomor ?? (pIdx + 1)))}</h4>`;
      h += `<table class="main-table" style="margin-bottom:15px;">
              <tr>
                <td style="width:20%; font-weight:bold;">Nama Murid/Kelompok</td>
                <td style="width:30%;">: ................................</td>
                <td style="width:20%; font-weight:bold;">Kelas/Semester</td>
                <td style="width:30%;">: ${escapeHtml(formData.jenjangKelas || '-')} / ${escapeHtml(formData.semester || '-')}</td>
              </tr>
            </table>`;

      h += `<h4 style="margin:15px 0 5px 0;">A. Petunjuk, Identitas & Tujuan</h4>`;
      h += `<div style="padding-left:15px; margin-bottom:15px;">`;
      h += formatText(p.lkpd.identitas_petunjuk);
      h += formatText(p.lkpd.tujuan_siswa);
      h += `</div>`;

      h += `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin:15px 0 5px 0;">
              <h4 style="margin:0;">B. Masalah / Kasus</h4>
              <div class="no-print" style="display:flex; gap:6px;">
                <button type="button" onclick="window.openLkpdSvgPicker(${pIdx})" style="font-size:0.6875rem; padding:4px 10px; border-radius:6px; border:1px solid #2563eb; background:#eff6ff; color:#1d4ed8; font-weight:600; cursor:pointer;">
                  📐 ${p.lkpd.gambar?.dataUri ? 'Ganti Diagram SVG SD' : 'Pasang Diagram SVG SD (200 Pilihan)'}
                </button>
                ${p.lkpd.gambar?.dataUri ? `<button type="button" onclick="window.removeLkpdSvg(${pIdx})" style="font-size:0.6875rem; padding:4px 8px; border-radius:6px; border:1px solid #fca5a5; background:#fef2f2; color:#dc2626; cursor:pointer;">Hapus</button>` : ''}
              </div>
            </div>`;
      h += `<div style="padding-left:15px; margin-bottom:15px; background-color:#f8f9fa; border:1px solid #ccc; padding:10px;">`;
      h += formatText(p.lkpd.masalah);
      if (p.lkpd.gambar?.dataUri && /^data:image\/(svg\+xml|png|jpeg|webp);/i.test(String(p.lkpd.gambar.dataUri))) {
        h += `<div style="margin-top:12px; text-align:center; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; padding:10px;">
                <img src="${escapeHtml(p.lkpd.gambar.dataUri)}" alt="${escapeHtml(p.lkpd.gambar.title || 'Diagram Stimulus LKM')}" style="max-width:380px; width:100%; height:auto; display:inline-block;" />
                ${p.lkpd.gambar.title ? `<div style="font-size:10pt; font-style:italic; color:#475569; margin-top:4px;">Gambar Stimulus: ${escapeHtml(p.lkpd.gambar.title)}</div>` : ''}
              </div>`;
      }
      h += `</div>`;

      h += `<h4 style="margin:15px 0 5px 0;">C. Aktivitas Murid</h4>`;
      h += `<div style="padding-left:15px; margin-bottom:15px;">`;
      h += formatText(p.lkpd.aktivitas);
      h += `</div>`;

      h += `<h4 style="margin:15px 0 5px 0;">D. Hasil Kerja</h4>`;
      h += `<div style="padding-left:15px; margin-bottom:15px; min-height:100px; border:1px dashed #000; padding:15px;">`;
      h += formatText(p.lkpd.hasil_kerja);
      h += `</div>`;

      h += `<h4 style="margin:15px 0 5px 0;">E. Soal Penilaian</h4>`;
      h += `<div style="padding-left:15px; margin-bottom:20px;">`;
      h += formatText(p.lkpd.penilaian);
      h += `</div>`;

      h += `</div>`;
    }
  });

  // D. Asesmen
  const asm = data.asesmen || {};
  if (asm.formatif || asm.sumatif) {
    h += `<div class="section-title">D. ASESMEN</div>`;
    h += `<table class="main-table">
          <tr><td style="width:30%"><b>Formatif</b></td><td>${formatText(asm.formatif)}</td></tr>
          <tr><td><b>Sumatif</b></td><td>${formatText(asm.sumatif)}</td></tr>
        </table>`;
  }

  // Tanda Tangan
  h += `<table class="no-border" style="width:100%; margin-top:50px;">
      <tr>
        <td style="width:50%; text-align:center; vertical-align:bottom;">
          <p>Mengetahui,</p>
          <p>Kepala Sekolah</p>
          <br><br><br><br>
          <p style="text-decoration:underline; font-weight:bold">${escapeHtml(formData.namaKepalaSekolah || '..............................')}</p>
          <p>NIP. ${escapeHtml(formData.nipKepalaSekolah || '..............................')}</p>
        </td>
        <td style="width:50%; text-align:center; vertical-align:bottom;">
          <p>&nbsp;</p>
          <p>Guru Pengampu</p>
          <br><br><br><br>
          <p style="text-decoration:underline; font-weight:bold">${escapeHtml(formData.namaGuru || '..............................')}</p>
          <p>NIP. ${escapeHtml(formData.nipGuru || '..............................')}</p>
        </td>
      </tr>
    </table>`;

  canvas.innerHTML = h;
  window.scrollTo(0, 0);
}

/* ========== Render Lampiran Rubrik & Penilaian ========== */
function renderLampiran(attachments) {
  const container = document.getElementById('lampiran-canvas');
  const btnArea = document.getElementById('lampiran-btn-area');
  if (!container) return;

  let h = '';
  h += `<div class="rpp-a4" style="margin-top: 0; page-break-before: always;">`;
  h += `<div style="text-align:center; margin-bottom: 32px; border-top: 3px double #1e293b; padding-top: 24px;">`;
  h += `<h3 style="font-size:14pt; font-weight:800; text-transform:uppercase; margin:0; text-decoration:underline;">LAMPIRAN ASESMEN &amp; RUBRIK PENILAIAN</h3>`;
  h += `</div>`;

  // 1. Rubrik Kognitif
  if (attachments.kognitif) {
    h += `<div style="margin-bottom:32px;">
      <h4 style="background:#f1f5f9; padding:8px; border-left:4px solid #3b82f6; margin-bottom:12px; font-weight:bold;">1. RUBRIK PENILAIAN KOGNITIF (Pengetahuan)</h4>
      <p style="margin-bottom:12px; font-style:italic;">${escapeHtml(attachments.kognitif.deskripsi || '')}</p>
      <table class="main-table">
        <thead>
          <tr style="background:#e2e8f0;">
            <th style="text-align:center;">Kriteria / Indikator</th>
            <th style="text-align:center; width:18%">Sangat Baik (4)</th>
            <th style="text-align:center; width:18%">Baik (3)</th>
            <th style="text-align:center; width:18%">Cukup (2)</th>
            <th style="text-align:center; width:18%">Perlu Bimbingan (1)</th>
          </tr>
        </thead>
        <tbody>`;
    (attachments.kognitif.tabel || []).forEach(row => {
      h += `<tr>
        <td style="font-weight:bold;">${escapeHtml(row.kriteria || '-')}</td>
        <td>${escapeHtml(row.skor_4 || '-')}</td>
        <td>${escapeHtml(row.skor_3 || '-')}</td>
        <td>${escapeHtml(row.skor_2 || '-')}</td>
        <td>${escapeHtml(row.skor_1 || '-')}</td>
      </tr>`;
    });
    h += `</tbody></table></div>`;
  }

  // 2. Rubrik Keterampilan
  if (attachments.keterampilan) {
    h += `<div style="margin-bottom:32px;">
      <h4 style="background:#f1f5f9; padding:8px; border-left:4px solid #10b981; margin-bottom:12px; font-weight:bold;">2. RUBRIK PENILAIAN KETERAMPILAN (Praktik/Kinerja)</h4>
      <p style="margin-bottom:12px; font-style:italic;">${escapeHtml(attachments.keterampilan.deskripsi || '')}</p>
      <table class="main-table">
        <thead>
          <tr style="background:#e2e8f0;">
            <th style="text-align:center;">Aspek Keterampilan</th>
            <th style="text-align:center; width:18%">Sangat Mahir (4)</th>
            <th style="text-align:center; width:18%">Mahir (3)</th>
            <th style="text-align:center; width:18%">Cukup (2)</th>
            <th style="text-align:center; width:18%">Perlu Latihan (1)</th>
          </tr>
        </thead>
        <tbody>`;
    (attachments.keterampilan.tabel || []).forEach(row => {
      h += `<tr>
        <td style="font-weight:bold;">${escapeHtml(row.aspek || '-')}</td>
        <td>${escapeHtml(row.skor_4 || '-')}</td>
        <td>${escapeHtml(row.skor_3 || '-')}</td>
        <td>${escapeHtml(row.skor_2 || '-')}</td>
        <td>${escapeHtml(row.skor_1 || '-')}</td>
      </tr>`;
    });
    h += `</tbody></table></div>`;
  }

  // 3. Jurnal Sikap
  if (attachments.sikap) {
    h += `<div style="margin-bottom:20px;">
      <h4 style="background:#f1f5f9; padding:8px; border-left:4px solid #f59e0b; margin-bottom:12px; font-weight:bold;">3. JURNAL PENILAIAN SIKAP (Profil Lulusan 8 Dimensi - SK BSKAP No. 058/H/KR/2025)</h4>
      <p style="margin-bottom:8px; font-style:italic;">${escapeHtml(attachments.sikap.deskripsi || '')}</p>
      <p style="margin-bottom:12px;"><strong>Catatan Guru:</strong> ${escapeHtml(attachments.sikap.catatan || '-')}</p>
      <table class="main-table">
        <thead>
          <tr style="background:#e2e8f0;">
            <th style="text-align:center; width:40px">No</th>
            <th style="text-align:center;">Dimensi Sikap</th>
            <th style="text-align:center;">Indikator Perilaku yang Diamati</th>
            <th style="text-align:center; width:140px">Catatan Kejadian</th>
            <th style="text-align:center; width:100px">Tindak Lanjut</th>
          </tr>
        </thead>
        <tbody>`;
    (attachments.sikap.indikator || []).forEach((item, idx) => {
      h += `<tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td style="font-weight:bold;">${escapeHtml(item)}</td>
        <td>.....................................................................</td>
        <td></td>
        <td></td>
      </tr>`;
    });
    h += `</tbody></table></div>`;
  }

  h += `</div>`; // close rpp-a4

  container.innerHTML = h;
  container.classList.remove('hidden');

  // Update button area: show delete button
  if (btnArea) {
    btnArea.innerHTML = `
      <button id="btn-delete-lampiran" class="px-6 py-2.5 rounded-full text-sm font-medium border border-red-300 text-red-500 hover:bg-red-50 transition-colors print-hidden">
        <i class="fas fa-trash mr-2"></i>Hapus Lampiran
      </button>`;
    document.getElementById('btn-delete-lampiran')?.addEventListener('click', () => {
      currentLampiran = null;
      container.innerHTML = '';
      container.classList.add('hidden');
      btnArea.innerHTML = `
        <button id="btn-generate-lampiran" class="px-8 py-3 rounded-full font-semibold text-sm bg-teal-600 hover:bg-teal-700 text-white shadow-lg shadow-teal-500/20 hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 cursor-pointer">
          <i class="fas fa-plus mr-2"></i>Generate Lampiran Rubrik &amp; Penilaian
        </button>`;
      // Re-attach listener
      initLampiranBtn();
    });
  }

  // Scroll to lampiran
  container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function initLampiranBtn() {
  document.getElementById('btn-generate-lampiran')?.addEventListener('click', async () => {
    if (!currentRppFormData) {
      showToast('Generate RPP terlebih dahulu sebelum membuat lampiran.', 'error');
      return;
    }
    const btn = document.getElementById('btn-generate-lampiran');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Membuat Lampiran...';
    showLoading('AI sedang menyusun rubrik penilaian...', 'Proses ini membutuhkan 20-40 detik');
    try {
      const fd = new FormData(document.getElementById('rpp-form'));
      const aiProvider = fd.get('aiProvider') || 'bedrock';
      const result = await api('/rpp/lampiran', {
        method: 'POST',
        body: { mataPelajaran: currentRppFormData.mataPelajaran, topik: currentRppFormData.topik, jenjangKelas: currentRppFormData.jenjangKelas, aiProvider },
        timeout: 120000
      });
      if (result.success && result.data) {
        const aiMeta = result.data?._ai_meta;
        const aiInfo = aiMeta ? ` (${aiMeta.model})` : '';
        currentLampiran = result.data;
        renderLampiran(result.data);
        showToast(`Lampiran rubrik & penilaian berhasil dibuat!${aiInfo}`, 'success');
      } else {
        showToast(result.error?.message || 'Gagal membuat lampiran', 'error');
      }
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
    } finally {
      hideLoading();
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-plus mr-2"></i>Generate Lampiran Rubrik &amp; Penilaian';
    }
  });
}

let _rppVisualCatalogCache = null;

async function rasterizeSvgDataUriForDocx(dataUri, width = 480, height = 300) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const scale = 2;
        canvas.width = Math.max(400, Math.round((img.naturalWidth || width) * scale));
        canvas.height = Math.max(240, Math.round((img.naturalHeight || height) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUri;
  });
}

window.removeLkpdSvg = function (pertemuanIdx) {
  const p = currentRppContent?.pertemuan?.[pertemuanIdx];
  if (!p?.lkpd) return;
  delete p.lkpd.gambar;
  delete p.lkpd.visual_stimulus;
  renderResult(currentRppContent, currentRppFormData);
  showToast('Diagram LKM dihapus.', 'info');
};

window.openLkpdSvgPicker = async function (pertemuanIdx) {
  const p = currentRppContent?.pertemuan?.[pertemuanIdx];
  if (!p?.lkpd) return;
  if (!_rppVisualCatalogCache) {
    try {
      const res = await api('/kisi/visual-catalog');
      _rppVisualCatalogCache = Array.isArray(res?.data) ? res.data : [];
    } catch (e) {
      showToast('Gagal memuat katalog diagram SVG SD.', 'error');
      return;
    }
  }
  document.getElementById('rpp-lkpd-svg-modal')?.remove();
  const curType = p.lkpd.gambar?.type || _rppVisualCatalogCache[0]?.id || '';
  const curParams = p.lkpd.gambar?.params || {};

  const modal = document.createElement('div');
  modal.id = 'rpp-lkpd-svg-modal';
  modal.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.65);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';
  modal.innerHTML = `
    <div style="background:var(--color-bg-elevated,#ffffff);color:var(--color-text-primary,#0f172a);border:1px solid var(--color-border-subtle,#e2e8f0);border-radius:16px;max-width:560px;width:100%;padding:20px;box-shadow:0 25px 50px -12px rgba(0,0,0,0.35);max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 style="margin:0;font-size:1rem;font-weight:700;color:var(--color-text-primary,#0f172a);">📐 Pilih Diagram SVG SD untuk LKM Pertemuan ${escapeHtml(String(p.nomor || pertemuanIdx + 1))}</h3>
        <button type="button" id="rpp-svg-close" aria-label="Tutup pemilih diagram" style="border:none;background:transparent;font-size:1.25rem;cursor:pointer;color:var(--color-text-secondary,#64748b);">&times;</button>
      </div>
      <input id="rpp-svg-search" type="search" placeholder="Cari dari 200 diagram SD (pecahan, jam, siklus, kubus, tabel)..." style="width:100%;padding:8px 12px;border:1px solid var(--color-border-default,#cbd5e1);background:var(--color-bg-primary,#ffffff);color:var(--color-text-primary,#0f172a);border-radius:8px;font-size:0.8125rem;margin-bottom:8px;" />
      <select id="rpp-svg-select" style="width:100%;padding:8px 12px;border:1px solid var(--color-border-default,#cbd5e1);background:var(--color-bg-primary,#ffffff);color:var(--color-text-primary,#0f172a);border-radius:8px;font-size:0.8125rem;margin-bottom:10px;"></select>
      <div id="rpp-svg-params" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;"></div>
      <div id="rpp-svg-preview" style="background:#ffffff;border:1px solid var(--color-border-subtle,#e2e8f0);border-radius:10px;padding:10px;text-align:center;min-height:140px;display:flex;align-items:center;justify-content:center;margin-bottom:14px;">
        <span style="font-size:0.75rem;color:#64748b;">Memuat pratinjau...</span>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" id="rpp-svg-cancel" style="padding:8px 14px;border-radius:8px;border:1px solid var(--color-border-default,#cbd5e1);background:var(--color-bg-tertiary,#f8fafc);color:var(--color-text-primary,#0f172a);font-size:0.8125rem;cursor:pointer;">Batal</button>
        <button type="button" id="rpp-svg-apply" style="padding:8px 16px;border-radius:8px;border:none;background:var(--color-primary,#269494);color:#ffffff;font-weight:600;font-size:0.8125rem;cursor:pointer;">Pasang ke LKM</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  let latestRendered = null;
  const readParams = () => {
    const out = {};
    modal.querySelectorAll('[data-lkpd-param]').forEach(inp => {
      const k = inp.dataset.lkpdParam;
      const kind = inp.dataset.lkpdKind;
      if (kind === 'number') out[k] = Number(inp.value);
      else if (kind === 'boolean') out[k] = inp.value === 'true' || inp.value === '1';
      else if (kind === 'array') out[k] = inp.value.split(',').map(s => s.trim()).filter(Boolean).map(s => Number.isFinite(Number(s)) ? Number(s) : s);
      else out[k] = inp.value;
    });
    return out;
  };
  const updatePreview = async () => {
    const type = modal.querySelector('#rpp-svg-select').value;
    const prev = modal.querySelector('#rpp-svg-preview');
    if (!type) return;
    try {
      const res = await api('/kisi/visual-render', { method: 'POST', body: { type, params: readParams() } });
      if (res?.data?.dataUri && /^data:image\/(svg\+xml|png|jpeg|webp);/i.test(String(res.data.dataUri))) {
        latestRendered = { type, params: readParams(), ...res.data };
        prev.innerHTML = `<img src="${escapeHtml(res.data.dataUri)}" alt="${escapeHtml(res.data.title)}" style="max-height:200px;max-width:100%;height:auto;" />`;
      }
    } catch {
      prev.innerHTML = '<span style="font-size:0.75rem;color:#dc2626;">Gagal memuat pratinjau diagram.</span>';
    }
  };
  const renderParams = (type, initP = {}) => {
    const item = _rppVisualCatalogCache.find(c => c.id === type);
    const defs = item?.defaultParams && typeof item.defaultParams === 'object' ? item.defaultParams : {};
    const entries = Object.entries(defs).filter(([, v]) => ['number', 'string', 'boolean'].includes(typeof v) || Array.isArray(v)).slice(0, 6);
    const box = modal.querySelector('#rpp-svg-params');
    box.innerHTML = entries.map(([k, defV]) => {
      const cur = initP[k] !== undefined ? initP[k] : defV;
      const valStr = Array.isArray(cur) ? cur.map(x => typeof x === 'object' ? JSON.stringify(x) : x).join(', ') : String(cur ?? '');
      return `<label style="font-size:0.6875rem;color:var(--color-text-secondary,#475569);font-weight:600;">${escapeHtml(k)}<input data-lkpd-param="${escapeHtml(k)}" data-lkpd-kind="${Array.isArray(defV) ? 'array' : typeof defV}" type="${typeof defV === 'number' ? 'number' : 'text'}" value="${escapeHtml(valStr)}" style="width:100%;margin-top:2px;padding:5px 8px;border:1px solid var(--color-border-default,#cbd5e1);background:var(--color-bg-primary,#ffffff);color:var(--color-text-primary,#0f172a);border-radius:6px;font-size:0.75rem;" /></label>`;
    }).join('');
    box.querySelectorAll('input').forEach(inp => inp.addEventListener('change', updatePreview));
    updatePreview();
  };
  const populateSelect = (q = '') => {
    const sel = modal.querySelector('#rpp-svg-select');
    const query = q.trim().toLowerCase();
    const list = _rppVisualCatalogCache.filter(c => !query || `${c.id} ${c.label} ${c.category} ${(c.keywords || []).join(' ')}`.toLowerCase().includes(query));
    const target = list.some(c => c.id === curType) ? curType : list[0]?.id || '';
    sel.innerHTML = list.map(c => `<option value="${escapeHtml(c.id)}" ${c.id === target ? 'selected' : ''}>[${escapeHtml(c.category)}] ${escapeHtml(c.label)}</option>`).join('');
    renderParams(sel.value, sel.value === p.lkpd.gambar?.type ? curParams : {});
  };
  populateSelect('');
  modal.querySelector('#rpp-svg-search').addEventListener('input', e => populateSelect(e.target.value));
  modal.querySelector('#rpp-svg-select').addEventListener('change', e => renderParams(e.target.value, {}));
  modal.querySelector('#rpp-svg-close').onclick = () => modal.remove();
  modal.querySelector('#rpp-svg-cancel').onclick = () => modal.remove();
  modal.querySelector('#rpp-svg-apply').onclick = async () => {
    if (!latestRendered) await updatePreview();
    if (!latestRendered) return;
    p.lkpd.gambar = {
      type: latestRendered.type,
      params: latestRendered.params,
      svg: latestRendered.svg,
      dataUri: latestRendered.dataUri,
      title: latestRendered.title,
      width: latestRendered.width,
      height: latestRendered.height
    };
    modal.remove();
    renderResult(currentRppContent, currentRppFormData);
    showToast(`Diagram "${latestRendered.title}" dipasang ke LKM!`, 'success');
  };
};
