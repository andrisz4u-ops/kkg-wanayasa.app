
import { api, apiFetch } from '../api.js';
import { state } from '../state.js';
import { formatDate, formatDateTime, escapeHtml, showToast, populateAiModelSelect, renderTahunAjaranOptions } from '../utils.js';
import { navigate } from '../router.js';
import { renderAdminLayout } from '../layouts/admin.js';

function isProkerManagerUser() {
  const role = String(state.user?.role_extended || state.user?.role || '').toLowerCase();
  const baseRole = String(state.user?.role || '').toLowerCase();
  const allowed = new Set(['super_admin', 'admin', 'operator', 'ketua_kkg']);
  return allowed.has(role) || allowed.has(baseRole);
}

function renderKegiatanTableHtml(kegiatanList = []) {
  if (!Array.isArray(kegiatanList) || kegiatanList.length === 0) return '';
  const headers = ['No', 'Nama Kegiatan', 'Waktu Pelaksanaan', 'Penanggung Jawab', 'Anggaran', 'Indikator', 'Sumber Dana'];
  return `
    <div class="overflow-x-auto my-4">
      <table class="w-full text-xs border-collapse border border-slate-700">
        <thead class="bg-slate-100 font-bold text-slate-900">
          <tr>${headers.map(h => `<th class="p-2 border border-slate-500 text-left">${escapeHtml(h)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${kegiatanList.map((k, idx) => `
            <tr>
              <td class="p-2 border border-slate-400 align-top text-center">${idx + 1}</td>
              <td class="p-2 border border-slate-400 align-top">${escapeHtml(k.nama_kegiatan || '-')}</td>
              <td class="p-2 border border-slate-400 align-top">${escapeHtml(k.waktu_pelaksanaan || '-')}</td>
              <td class="p-2 border border-slate-400 align-top">${escapeHtml(k.penanggung_jawab || '-')}</td>
              <td class="p-2 border border-slate-400 align-top">${escapeHtml(k.anggaran || '-')}</td>
              <td class="p-2 border border-slate-400 align-top">${escapeHtml(k.indikator || '-')}</td>
              <td class="p-2 border border-slate-400 align-top">${escapeHtml(k.sumber_dana || '-')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function normalizeProkerHeadingLine(line) {
  let s = String(line || '').trim();
  s = s.replace(/^#{1,6}\s+/, '').trim();
  let prev = '';
  while (s !== prev) {
    prev = s;
    s = s
      .replace(/^\*\*([\s\S]+)\*\*$/, '$1')
      .replace(/^__([\s\S]+)__$/, '$1')
      .replace(/^\*([^*\s][\s\S]*?)\*$/, '$1')
      .replace(/^_([^_\s][\s\S]*?)_$/, '$1')
      .trim();
  }
  return s
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function isTocSummaryBabLine(normalizedLine) {
  const s = String(normalizedLine || '').trim();
  if (!s) return false;
  if (/\.{3,}/.test(s)) return true;
  if (/\(\s*[A-Z]\.\s+/i.test(s)) return true;
  if (/(?:\t|\s{2,})(?:\d+|[ivx]+)\s*$/i.test(s)) return true;
  return false;
}

function isProkerHorizontalRule(line) {
  return /^[-_=*]{3,}$/.test(String(line || '').trim());
}

function hasBodyContentAfterBab(lines, babIndex) {
  let sawNonRuleLine = false;
  for (let j = babIndex + 1; j < lines.length; j++) {
    const raw = lines[j].trim();
    if (!raw || isProkerHorizontalRule(raw)) continue;

    if ((raw.startsWith('|') && raw.endsWith('|')) || raw === '[TABEL_KEGIATAN]' || raw === '[LAMPIRAN_STRUKTUR]') {
      return true;
    }

    const norm = normalizeProkerHeadingLine(raw);
    if (!norm) continue;

    if (/^BAB\s+[IVX\d]+\b/i.test(norm)) return false;
    if (/^(?:DAFTAR PUSTAKA|LAMPIRAN)$/i.test(norm)) return false;
    if (/^(?:LEMBAR PENGESAHAN|KATA PENGANTAR|DAFTAR ISI)$/i.test(norm)) return false;

    if (isTocSummaryBabLine(norm) || /\.{3,}\s*(?:\d+|[ivx]+)\s*$/i.test(norm)) continue;

    if (!sawNonRuleLine && norm === norm.toUpperCase() && /[A-Z]/.test(norm) && norm.length < 60 && !/[.,;:]/.test(norm) && !/^[A-Z]\.\s+/.test(norm)) {
      sawNonRuleLine = true;
      continue;
    }

    sawNonRuleLine = true;
    if (/^[A-Z]\.\s+/.test(norm)) continue;
    if (/^(?:\d+\.|[a-z]\.|[-•])\s+/.test(norm) && norm.length < 45 && !/[.?!]$/.test(norm)) continue;

    return true;
  }
  return false;
}

function findRealMainBodyStartIndex(lines) {
  const tocIdx = lines.findIndex((line) => /^DAFTAR ISI$/i.test(normalizeProkerHeadingLine(line)));
  const startSearch = tocIdx >= 0 ? tocIdx + 1 : 0;

  const candidates = [];
  let daftarPustakaInTocIdx = -1;

  for (let idx = startSearch; idx < lines.length; idx++) {
    const norm = normalizeProkerHeadingLine(lines[idx]);
    if (!norm) continue;
    if (tocIdx >= 0 && daftarPustakaInTocIdx === -1 && /^DAFTAR PUSTAKA$/i.test(norm) && !hasBodyContentAfterBab(lines, idx)) {
      daftarPustakaInTocIdx = idx;
      continue;
    }
    if (/^BAB\s+[IVX\d]+\b/i.test(norm) && !isTocSummaryBabLine(norm)) {
      candidates.push({
        idx,
        norm,
        isBabOne: /^BAB\s+(?:I|1)\b(?![IVX\d])/i.test(norm),
      });
    }
  }

  if (candidates.length === 0) return -1;

  const withBody = candidates.filter((c) => hasBodyContentAfterBab(lines, c.idx));
  if (withBody.length > 0) {
    const babOneWithBody = withBody.find((c) => c.isBabOne);
    return (babOneWithBody || withBody[0]).idx;
  }

  if (tocIdx >= 0) {
    if (daftarPustakaInTocIdx >= 0) {
      const afterToc = candidates.find((c) => c.idx > daftarPustakaInTocIdx);
      if (afterToc) return afterToc.idx;
    }
    const babOnes = candidates.filter((c) => c.isBabOne);
    if (babOnes.length >= 2) {
      return babOnes[babOnes.length - 1].idx;
    }
    return -1;
  }

  const firstBabOne = candidates.find((c) => c.isBabOne);
  return (firstBabOne || candidates[0]).idx;
}

export function parseProkerAcademicDocument(markdown, kegiatanList = (typeof window !== 'undefined' ? window.currentProkerKegiatan : []) || []) {
  const lines = String(markdown || '').split(/\r?\n/);
  const realMainBodyStartIdx = findRealMainBodyStartIndex(lines);
  const out = [];
  const headings = [];
  let i = 0;
  let skipNextTable = false;
  let inStaticToc = false;
  let staticTocItems = [];

  const formatInline = (txt) => {
    const escaped = escapeHtml(txt);
    return escaped
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  };

  const flushStaticToc = () => {
    if (!inStaticToc) return;
    if (staticTocItems.length > 0) {
      out.push(`
        <div class="my-3 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1 text-[13px] text-slate-800">
          ${staticTocItems.map((entry) => {
            const cleanEntry = normalizeProkerHeadingLine(entry);
            const isMajor = /^BAB\s+[IVX\d]+\b/i.test(cleanEntry);
            return `<div class="${isMajor ? 'font-bold pt-1' : 'font-normal'} leading-relaxed">${formatInline(cleanEntry)}</div>`;
          }).join('')}
        </div>
      `);
    }
    staticTocItems = [];
    inStaticToc = false;
  };

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const normalized = normalizeProkerHeadingLine(trimmed);

    if (inStaticToc) {
      if (realMainBodyStartIdx >= 0 && i >= realMainBodyStartIdx) {
        flushStaticToc();
      } else {
        if (trimmed && !isProkerHorizontalRule(trimmed)) {
          staticTocItems.push(trimmed);
        }
        i++;
        continue;
      }
    }

    if (trimmed === '[TABEL_KEGIATAN]') {
      const tableHtml = renderKegiatanTableHtml(kegiatanList);
      if (tableHtml) {
        out.push(tableHtml);
        skipNextTable = true;
      }
      i++;
      continue;
    }

    if (!trimmed || isProkerHorizontalRule(trimmed) || /^\[TABEL_[A-Z_]+\]$/.test(trimmed)) {
      i++;
      continue;
    }

    // Markdown table block
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      if (skipNextTable) {
        skipNextTable = false;
        continue;
      }
      const rows = tableLines
        .filter(l => !/^\|[\s:-]+(\|[\s:-]+)*\|$/.test(l))
        .map(l => l.slice(1, -1).split('|').map(c => c.trim()));
      if (rows.length > 0) {
        const [header, ...body] = rows;
        out.push(`
          <div class="overflow-x-auto my-4">
            <table class="w-full text-xs border-collapse border border-slate-700">
              <thead class="bg-slate-100 font-bold text-slate-900">
                <tr>${header.map(h => `<th class="p-2 border border-slate-500 text-left">${formatInline(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${body.map(r => `<tr>${r.map(c => `<td class="p-2 border border-slate-400 align-top">${formatInline(c)}</td>`).join('')}</tr>`).join('')}
              </tbody>
            </table>
          </div>
        `);
      }
      continue;
    }

    // DAFTAR ISI Header -> enter static TOC block so summary rows never become <h2> or duplicate outline
    if (/^DAFTAR ISI$/i.test(normalized)) {
      const anchorId = `proker-sec-${headings.length}`;
      headings.push({ id: anchorId, label: 'DAFTAR ISI' });
      out.push(`<h2 id="${anchorId}" class="text-base font-bold uppercase text-center tracking-wide text-slate-900 mt-8 mb-3 pt-4 border-t border-slate-200 scroll-mt-24">DAFTAR ISI</h2>`);
      inStaticToc = true;
      i++;
      continue;
    }

    // BAB / Major Section Header (ignoring TOC summary rows with dots or parenthesized sub-babs)
    if (
      (/^(?:BAB\s+[IVXLC\d]+.*|KATA PENGANTAR|DAFTAR PUSTAKA|LEMBAR PENGESAHAN|LAMPIRAN)$/i.test(normalized)) &&
      !isTocSummaryBabLine(normalized)
    ) {
      const clean = normalized;
      const anchorId = `proker-sec-${headings.length}`;
      headings.push({ id: anchorId, label: clean });
      out.push(`<h2 id="${anchorId}" class="text-base font-bold uppercase text-center tracking-wide text-slate-900 mt-8 mb-3 pt-4 border-t border-slate-200 scroll-mt-24">${formatInline(clean)}</h2>`);
      i++;
      continue;
    }

    // Sub-Bab Header (A. ..., B. ..., ### ...)
    if (/^(?:#{3,4}\s+)/.test(trimmed) || /^[A-Z]\.\s+/.test(normalized)) {
      out.push(`<h3 class="text-sm font-bold text-slate-900 mt-4 mb-1.5">${formatInline(normalized)}</h3>`);
      i++;
      continue;
    }

    // Numbered / lettered list items
    if (/^(?:\d+\.\s+|[a-z]\.\s+)/.test(trimmed)) {
      const isSub = /^[a-z]\.\s+/.test(trimmed);
      out.push(`<p class="${isSub ? 'pl-8' : 'pl-4'} text-justify leading-relaxed mb-1">${formatInline(trimmed)}</p>`);
      i++;
      continue;
    }

    out.push(`<p class="text-justify indent-8 leading-relaxed mb-2">${formatInline(trimmed)}</p>`);
    skipNextTable = false;
    i++;
  }

  flushStaticToc();

  return { html: out.join('\n'), headings };
}

function renderProkerMarkdownToAcademicHtml(markdown) {
  return parseProkerAcademicDocument(markdown).html;
}

function updateProkerStudioContent(markdown, titleText = '') {
  const { html, headings } = parseProkerAcademicDocument(markdown);
  const previewEl = document.getElementById('proker-preview');
  const outlineList = document.getElementById('proker-outline-list');
  const titleEl = document.getElementById('proker-studio-title');

  if (previewEl) previewEl.innerHTML = html;
  if (titleEl && titleText) titleEl.textContent = titleText;
  if (outlineList) {
    if (headings.length === 0) {
      outlineList.innerHTML = '<p class="text-[11px] text-slate-400 px-2.5 py-2">Kerangka bab otomatis muncul di sini.</p>';
    } else {
      outlineList.innerHTML = headings.map((h, idx) => `
        <button type="button" data-target="${h.id}" onclick="window.jumpToProkerSection('${h.id}')"
          class="proker-outline-link w-full text-left flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${idx === 0 ? 'bg-emerald-50 text-emerald-800 font-bold' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}">
          <span class="w-1.5 h-1.5 rounded-full shrink-0 ${idx === 0 ? 'bg-emerald-600' : 'bg-slate-300'}"></span>
          <span class="truncate">${escapeHtml(h.label)}</span>
        </button>
      `).join('');
    }
  }
}

export function renderProker() {
  const content = `
  <div class="fade-in max-w-7xl mx-auto py-6 sm:py-8 px-4">

    <!-- VIEW 1: FORM & RIWAYAT (Terpisah dari Kanvas Dokumen) -->
    <div id="proker-form-view" class="max-w-4xl mx-auto">
      <div class="flex items-center justify-between mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-800"><i class="fas fa-clipboard-list text-green-500 mr-2"></i>Generator Program Kerja</h1>
          <p class="text-gray-500 text-sm mt-1">Susun program kerja KKG secara otomatis dengan AI</p>
        </div>
        ${state.user ? `<button type="button" onclick="loadProkerHistory()" class="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium cursor-pointer"><i class="fas fa-history mr-1"></i>Riwayat</button>` : ''}
      </div>

      <!-- Resume Active Proker Strip (Muncul saat kembali ke form dari kanvas dokumen) -->
      <div id="proker-active-doc-bar" class="hidden mb-6 bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <i class="fas fa-file-alt"></i>
          </div>
          <div class="min-w-0">
            <p class="text-xs font-bold text-emerald-950 truncate" id="proker-active-doc-title">Program Kerja Aktif</p>
            <p class="text-[11px] text-emerald-800">Anda sedang mengubah form. Dokumen aktif tetap aman di kanvas.</p>
          </div>
        </div>
        <button type="button" onclick="window.openProkerResultView()"
                class="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shrink-0 cursor-pointer">
          <span>Kembali ke Kanvas Dokumen</span>
          <i class="fas fa-arrow-right text-[11px]"></i>
        </button>
      </div>

      ${!state.user ? `
        <div class="bg-yellow-50 border border-yellow-200 rounded-xl p-6 mb-6">
          <p class="text-yellow-800"><i class="fas fa-lock mr-2"></i>Silakan <a href="javascript:void(0)" onclick="navigate('login')" class="text-blue-600 underline font-semibold">login</a> untuk membuat program kerja.</p>
        </div>
      ` : (!isProkerManagerUser() ? `
        <div class="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-6 text-sm text-amber-900">
          <i class="fas fa-shield-halved mr-2 text-amber-600"></i>Pembuatan dan pengelolaan Program Kerja KKG hanya tersedia bagi akun <strong>Pengurus / Operator / Ketua KKG / Admin</strong>.
        </div>
      ` : '')}

      <div class="bg-white rounded-2xl shadow-lg p-6 md:p-8 border border-gray-100">
        <form id="proker-form" onsubmit="generateProker(event)">
          <div class="grid md:grid-cols-2 gap-6">
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-2">Tahun Ajaran *</label>
              <select name="tahun_ajaran" required class="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 transition">
                ${renderTahunAjaranOptions()}
              </select>
            </div>
            <div>
              <label class="block text-sm font-semibold text-gray-700 mb-2">Model AI</label>
              <select name="model" class="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 transition">
                <option value="bedrock">AWS Bedrock (Claude Sonnet 4.6)</option>
                <option value="vertex">Gemini 3 Flash Preview via Vertex AI</option>
                <option value="gemini">Gemini 2.0 Flash</option>
                <option value="mistral">Mistral Large</option>
                <option value="z_ai">GLM-4.7-Flash</option>
              </select>
              <p class="text-xs text-gray-600 mt-1.5">Lengkapi visi, misi, dan kegiatan. Pilihan model dapat diubah sesuai kebutuhan.</p>
            </div>
          </div>

          <div class="mt-6">
            <label class="block text-sm font-semibold text-gray-700 mb-2">Visi KKG *</label>
            <textarea name="visi" required rows="2" placeholder="Contoh: Mewujudkan guru profesional dan kompeten..."
              class="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 transition"></textarea>
          </div>

          <div class="mt-6">
            <label class="block text-sm font-semibold text-gray-700 mb-2">Misi KKG *</label>
            <textarea name="misi" required rows="3" placeholder="Tuliskan misi KKG, satu misi per baris..."
              class="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 transition"></textarea>
          </div>

          <div class="mt-6">
            <div class="flex items-center justify-between mb-2">
              <label class="text-sm font-semibold text-gray-700">Daftar Program/Kegiatan *</label>
              <button type="button" onclick="addKegiatanRow()" class="px-3 py-1 bg-green-100 text-green-600 rounded-lg text-sm font-medium hover:bg-green-200 cursor-pointer">
                <i class="fas fa-plus mr-1"></i>Tambah
              </button>
            </div>
            <div id="kegiatan-container" class="space-y-3">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 bg-gray-50 rounded-xl border border-gray-200">
                <input type="text" name="nama_kegiatan[]" placeholder="Nama Kegiatan" class="w-full px-3 py-2 border rounded-lg text-sm">
                <input type="text" name="waktu_pelaksanaan[]" placeholder="Waktu Pelaksanaan" class="w-full px-3 py-2 border rounded-lg text-sm">
                <input type="text" name="penanggung_jawab[]" placeholder="Penanggung Jawab" class="w-full px-3 py-2 border rounded-lg text-sm">
                <div class="grid grid-cols-2 gap-2">
                  <input type="text" name="anggaran[]" placeholder="Estimasi Anggaran" class="w-full px-3 py-2 border rounded-lg text-sm">
                  <input type="text" name="sumber_dana[]" placeholder="Sumber Dana (BOS, Iuran, dll)" class="w-full px-3 py-2 border rounded-lg text-sm">
                </div>
                <div class="md:col-span-2">
                  <input type="text" name="indikator[]" placeholder="Indikator Keberhasilan" class="w-full px-3 py-2 border rounded-lg text-sm">
                </div>
              </div>
            </div>
          </div>

          <div class="mt-6">
            <label class="block text-sm font-semibold text-gray-700 mb-2">Analisis Kebutuhan (Opsional)</label>
            <textarea name="analisis_kebutuhan" rows="2" placeholder="Catatan tambahan..."
              class="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 transition"></textarea>
          </div>

          <button type="submit" id="generate-proker-btn" ${(!state.user || !isProkerManagerUser()) ? 'disabled' : ''} 
            class="mt-8 w-full py-4 bg-teal-600 hover:bg-teal-700 disabled:bg-gray-300 text-white font-bold rounded-xl transition shadow-lg shadow-teal-500/30 text-lg cursor-pointer">
            <i class="fas fa-file-lines mr-2"></i>Buat Program Kerja
          </button>
        </form>
      </div>

      <div id="proker-history" class="hidden mt-8"></div>
    </div> <!-- End #proker-form-view -->

    <!-- VIEW 2: DEDICATED DOCUMENT STUDIO CANVAS (Layar Penuh Fokus A4) -->
    <div id="proker-result" class="hidden space-y-5">
      <!-- Unified Sticky Studio Header -->
      <div class="no-print sticky top-3 z-40 bg-white/95 backdrop-blur-md px-4 py-3 rounded-2xl border border-slate-200/90 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0 flex-1">
          <button type="button" onclick="window.openProkerFormView()"
                  class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 transition-colors border border-slate-200/80 shrink-0 cursor-pointer">
            <i class="fas fa-arrow-left"></i>
            <span>Ubah Form</span>
          </button>
          <div class="hidden sm:block h-6 w-px bg-slate-200 shrink-0"></div>
          <div class="min-w-0">
            <h2 id="proker-studio-title" class="font-bold text-slate-900 text-sm truncate">Program Kerja Tahunan KKG</h2>
            <p class="text-[11px] text-slate-500">Standar A4 Akademis (4-4-3-3 cm) • Heading Terstruktur Word</p>
          </div>
          <div class="hidden md:inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold shrink-0 ml-2">
            <button type="button" id="proker-tab-preview" onclick="switchProkerView('preview')" class="px-3 py-1 rounded-lg bg-white text-emerald-700 shadow-2xs cursor-pointer">Pratinjau A4</button>
            <button type="button" id="proker-tab-edit" onclick="switchProkerView('edit')" class="px-3 py-1 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer">Mode Editor</button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button type="button" onclick="window.openProkerHistoryFromStudio()" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 cursor-pointer">
            <i class="fas fa-history text-emerald-600"></i>
            <span class="hidden sm:inline">Riwayat</span>
          </button>
          <button type="button" id="btn-save-proker" onclick="saveProkerContent()" class="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold cursor-pointer">
            <i class="fas fa-save"></i>
            <span>Simpan</span>
          </button>
          <button type="button" onclick="downloadProkerPDF()" class="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer">
            <i class="fas fa-print"></i>
            <span class="hidden sm:inline">Cetak / PDF</span>
          </button>
          <button type="button" onclick="downloadProkerDocx()" class="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer">
            <i class="fas fa-file-word"></i>
            <span>Unduh DOCX</span>
          </button>
        </div>
      </div>

      <!-- Mobile View Mode Toggle -->
      <div class="no-print md:hidden flex items-center justify-center bg-white border border-slate-200 rounded-xl p-1.5 text-xs font-semibold">
        <button type="button" id="proker-mobile-tab-preview" onclick="switchProkerView('preview')" class="flex-1 py-1.5 rounded-lg text-center text-emerald-700 bg-emerald-50 font-bold cursor-pointer">Pratinjau A4</button>
        <button type="button" id="proker-mobile-tab-edit" onclick="switchProkerView('edit')" class="flex-1 py-1.5 rounded-lg text-center text-slate-600 cursor-pointer">Mode Editor</button>
      </div>

      <!-- Studio Workspace: Left Outline Sidebar (Desktop) + Desk Surface A4 Paper -->
      <div class="grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-6 items-start">
        <aside id="proker-outline-sidebar" class="no-print hidden lg:flex lg:flex-col sticky top-24 bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden max-h-[calc(100vh-7.5rem)]">
          <div class="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
            <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Navigasi Proker</span>
          </div>
          <nav id="proker-outline-list" class="flex-1 overflow-y-auto p-2 space-y-0.5" aria-label="Kerangka program kerja"></nav>
          <div class="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500 leading-snug">
            Gunakan <strong>Mode Editor</strong> untuk menyunting teks mentah, lalu klik <strong>Simpan</strong>.
          </div>
        </aside>

        <div class="bg-slate-100/80 border border-slate-200/80 rounded-2xl p-3 sm:p-7">
          <div id="proker-preview" class="bg-white shadow-sm border border-slate-200/90 rounded-sm max-w-[210mm] mx-auto px-6 py-10 sm:px-14 sm:py-14 text-[14px] text-slate-900 leading-relaxed" style="font-family: 'Times New Roman', Times, serif;"></div>
          <textarea id="proker-content" class="hidden w-full min-h-[70vh] p-6 bg-white border border-slate-300 rounded-xl font-mono text-sm leading-relaxed focus:ring-2 focus:ring-emerald-500 focus:border-transparent shadow-xs"></textarea>
        </div>
      </div>
    </div>
  </div>`;

  setTimeout(() => {
    populateAiModelSelect('select[name="model"]');
  }, 0);

  return renderAdminLayout(content, 'proker');
}

// Global functions
window.addKegiatanRow = function () {
  const div = document.createElement('div');
  div.className = 'grid grid-cols-1 md:grid-cols-2 gap-3 p-4 bg-gray-50 rounded-xl border border-gray-200 relative';
  div.innerHTML = `
    <button type="button" onclick="this.parentElement.remove()" class="absolute top-2 right-2 text-red-500 hover:text-red-700"><i class="fas fa-times"></i></button>
    <input type="text" name="nama_kegiatan[]" placeholder="Nama Kegiatan" class="w-full px-3 py-2 border rounded-lg text-sm">
    <input type="text" name="waktu_pelaksanaan[]" placeholder="Waktu Pelaksanaan" class="w-full px-3 py-2 border rounded-lg text-sm">
    <input type="text" name="penanggung_jawab[]" placeholder="Penanggung Jawab" class="w-full px-3 py-2 border rounded-lg text-sm">
    <div class="grid grid-cols-2 gap-2">
      <input type="text" name="anggaran[]" placeholder="Estimasi Anggaran" class="w-full px-3 py-2 border rounded-lg text-sm">
      <input type="text" name="sumber_dana[]" placeholder="Sumber Dana" class="w-full px-3 py-2 border rounded-lg text-sm">
    </div>
    <div class="md:col-span-2">
      <input type="text" name="indikator[]" placeholder="Indikator Keberhasilan" class="w-full px-3 py-2 border rounded-lg text-sm">
    </div>`;
  document.getElementById('kegiatan-container').appendChild(div);
}

window.generateProker = async function (e) {
  e.preventDefault();
  if (!state.user) { showToast('Silakan login terlebih dahulu', 'error'); return; }

  const form = e.target;
  const btn = document.getElementById('generate-proker-btn');
  btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Memproses dengan AI... (30-60 detik)'; btn.disabled = true;

  // Gather arrays
  const namaList = document.getElementsByName('nama_kegiatan[]');
  const waktuList = document.getElementsByName('waktu_pelaksanaan[]');
  const pjList = document.getElementsByName('penanggung_jawab[]');
  const anggaranList = document.getElementsByName('anggaran[]');
  const sumberDanaList = document.getElementsByName('sumber_dana[]');
  const indikatorList = document.getElementsByName('indikator[]');

  const kegiatan = [];
  namaList.forEach((el, i) => {
    if (el.value.trim()) {
      kegiatan.push({
        nama_kegiatan: el.value, waktu_pelaksanaan: waktuList[i]?.value || '',
        penanggung_jawab: pjList[i]?.value || '', anggaran: anggaranList[i]?.value || '',
        sumber_dana: sumberDanaList[i]?.value || '',
        indikator: indikatorList[i]?.value || ''
      });
    }
  });

  if (kegiatan.length === 0) {
    showToast('Minimal satu nama kegiatan harus diisi', 'error');
    btn.innerHTML = '<i class="fas fa-file-lines mr-2"></i>Buat Program Kerja';
    btn.disabled = false;
    return;
  }

  try {
    const res = await api('/proker/generate', {
      method: 'POST',
      body: {
        tahun_ajaran: form.tahun_ajaran.value, visi: form.visi.value,
        misi: form.misi.value, kegiatan, analisis_kebutuhan: form.analisis_kebutuhan.value,
        model: form.model?.value || 'vertex'
      },
      timeout: 90000
    });

    // Store current proker ID & kegiatan for download/preview & switch to Dedicated Studio View
    window.currentProkerId = res.data.id;
    window.currentProkerKegiatan = kegiatan;
    window.currentProkerTitle = `Program Kerja KKG TA ${res.data.tahun_ajaran || form.tahun_ajaran.value}`;
    document.getElementById('proker-content').value = res.data.isi_dokumen;
    updateProkerStudioContent(res.data.isi_dokumen, window.currentProkerTitle);
    window.switchProkerView('preview');
    window.openProkerResultView();
    showToast('Program Kerja berhasil disusun!');
  } catch (e) { showToast(e.message, 'error'); }

  btn.innerHTML = '<i class="fas fa-file-lines mr-2"></i>Buat Program Kerja'; btn.disabled = false;
}

window.openProkerResultView = function () {
  document.getElementById('proker-form-view')?.classList.add('hidden');
  document.getElementById('proker-result')?.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.openProkerFormView = function () {
  document.getElementById('proker-result')?.classList.add('hidden');
  document.getElementById('proker-form-view')?.classList.remove('hidden');
  const activeBar = document.getElementById('proker-active-doc-bar');
  const activeTitle = document.getElementById('proker-active-doc-title');
  if (activeBar) {
    if (window.currentProkerId) {
      if (activeTitle) activeTitle.textContent = window.currentProkerTitle || 'Program Kerja Aktif';
      activeBar.classList.remove('hidden');
    } else {
      activeBar.classList.add('hidden');
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

window.openProkerHistoryFromStudio = async function () {
  window.openProkerFormView();
  await window.loadProkerHistory();
  document.getElementById('proker-history')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

window.jumpToProkerSection = function (anchorId) {
  const editEl = document.getElementById('proker-content');
  if (editEl && !editEl.classList.contains('hidden')) {
    window.switchProkerView('preview');
  }
  const target = document.getElementById(anchorId);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.querySelectorAll('.proker-outline-link').forEach(btn => {
      const isMatch = btn.getAttribute('data-target') === anchorId;
      btn.classList.toggle('bg-emerald-50', isMatch);
      btn.classList.toggle('text-emerald-800', isMatch);
      btn.classList.toggle('font-bold', isMatch);
      btn.classList.toggle('text-slate-600', !isMatch);
    });
  }
}

window.switchProkerView = function (mode) {
  const previewEl = document.getElementById('proker-preview');
  const editEl = document.getElementById('proker-content');
  const tabPrev = document.getElementById('proker-tab-preview');
  const tabEdit = document.getElementById('proker-tab-edit');
  const mobilePrev = document.getElementById('proker-mobile-tab-preview');
  const mobileEdit = document.getElementById('proker-mobile-tab-edit');
  if (!previewEl || !editEl) return;

  if (mode === 'preview') {
    updateProkerStudioContent(editEl.value);
    previewEl.classList.remove('hidden');
    editEl.classList.add('hidden');
    if (tabPrev) tabPrev.className = 'px-3 py-1 rounded-lg bg-white text-emerald-700 shadow-2xs cursor-pointer';
    if (tabEdit) tabEdit.className = 'px-3 py-1 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
    if (mobilePrev) mobilePrev.className = 'flex-1 py-1.5 rounded-lg text-center text-emerald-700 bg-emerald-50 font-bold cursor-pointer';
    if (mobileEdit) mobileEdit.className = 'flex-1 py-1.5 rounded-lg text-center text-slate-600 cursor-pointer';
  } else {
    editEl.classList.remove('hidden');
    previewEl.classList.add('hidden');
    if (tabEdit) tabEdit.className = 'px-3 py-1 rounded-lg bg-white text-emerald-700 shadow-2xs cursor-pointer';
    if (tabPrev) tabPrev.className = 'px-3 py-1 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer';
    if (mobileEdit) mobileEdit.className = 'flex-1 py-1.5 rounded-lg text-center text-emerald-700 bg-emerald-50 font-bold cursor-pointer';
    if (mobilePrev) mobilePrev.className = 'flex-1 py-1.5 rounded-lg text-center text-slate-600 cursor-pointer';
  }
}

window.saveProkerContent = async function () {
  const prokerId = window.currentProkerId;
  const content = document.getElementById('proker-content').value;

  if (!prokerId) return showToast('Belum ada program kerja yang aktif', 'error');

  const saveBtn = document.getElementById('btn-save-proker') || document.querySelector('button[onclick="saveProkerContent()"]');
  const originalText = saveBtn ? saveBtn.innerHTML : '';
  if (saveBtn) {
    saveBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i>Menyimpan...';
    saveBtn.disabled = true;
  }

  try {
    await api(`/proker/${prokerId}/content`, {
      method: 'PUT',
      body: { isi_dokumen: content }
    });

    updateProkerStudioContent(content);
    showToast('Perubahan berhasil disimpan!', 'success');
  } catch (e) {
    showToast('Gagal menyimpan perubahan: ' + e.message, 'error');
  } finally {
    if (saveBtn) {
      saveBtn.innerHTML = originalText;
      saveBtn.disabled = false;
    }
  }
}

window.downloadProkerPDF = function () {
  const content = document.getElementById('proker-content').value;
  if (!content.trim()) return showToast('Belum ada isi dokumen untuk dicetak', 'warning');
  const renderedHtml = renderProkerMarkdownToAcademicHtml(content);
  const win = window.open('', '_blank');
  if (!win) return showToast('Pop-up diblokir browser. Izinkan pop-up untuk mencetak PDF.', 'warning');
  win.document.write(`
    <!doctype html>
    <html lang="id"><head><meta charset="utf-8"><title>Program Kerja ${escapeHtml(state.settings?.nama_kkg || 'KKG')}</title>
    <style>
      @page { size: A4 portrait; margin: 4cm 3cm 3cm 4cm; }
      body { font-family: 'Times New Roman', Times, serif; font-size: 12pt; line-height: 1.5; color: #000; max-width: 210mm; margin: auto; padding: 20px; }
      h2 { text-align: center; text-transform: uppercase; font-size: 14pt; margin: 22px 0 10px; page-break-after: avoid; }
      h3 { font-size: 12pt; margin: 14px 0 6px; page-break-after: avoid; }
      p { text-align: justify; margin: 0 0 8px; }
      p.indent-8 { text-indent: 1.25cm; }
      p.pl-4 { padding-left: 1rem; }
      p.pl-8 { padding-left: 2rem; }
      table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 10pt; page-break-inside: avoid; }
      th, td { border: 1px solid #1e293b; padding: 6px 8px; text-align: left; vertical-align: top; }
      thead th { background: #f1f5f9; font-weight: bold; }
      @media print { body { padding: 0; max-width: none; } }
    </style></head>
    <body>${renderedHtml}
    <script>window.onload = function(){ window.print(); };</script></body></html>
  `);
  win.document.close();
}

window.downloadProkerDocx = async function () {
  const prokerId = window.currentProkerId;
  if (!prokerId) {
    showToast('Silakan generate program kerja terlebih dahulu', 'error');
    return;
  }

  try {
    showToast('Menyiapkan dokumen DOCX...');
    const res = await apiFetch(`/api/proker/${encodeURIComponent(prokerId)}/download`, {
      method: 'GET',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error?.message || err?.message || `Gagal mengunduh DOCX (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^";]+)"?/);
    const filename = match?.[1] || `Program_Kerja_KKG_${prokerId}.docx`;

    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    showToast('Dokumen Program Kerja (DOCX) berhasil diunduh!', 'success');
  } catch (e) {
    showToast('Gagal download DOCX: ' + e.message, 'error');
  }
}

window.loadProkerHistory = async function () {
  try {
    const res = await api('/proker/history');
    const container = document.getElementById('proker-history');
    container.classList.remove('hidden');

    if (!res.data || res.data.length === 0) {
      container.innerHTML = '<div class="bg-white rounded-2xl shadow-lg p-6 border text-center text-gray-400">Belum ada riwayat program kerja.</div>';
      return;
    }

    container.innerHTML = `
      <div class="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
        <h2 class="text-xl font-bold text-gray-800 mb-4"><i class="fas fa-history text-green-500 mr-2"></i>Riwayat Program Kerja</h2>
        <div class="space-y-3">
          ${res.data.map(p => `
            <div class="flex items-center justify-between p-4 bg-gray-50 rounded-xl border hover:border-green-200 transition">
              <div>
                <div class="font-semibold text-gray-800">Program Kerja TA ${escapeHtml(p.tahun_ajaran)}</div>
                <div class="text-sm text-gray-500">${formatDateTime(p.created_at)}</div>
              </div>
              <div class="flex gap-2">
                <button onclick="viewProker(${p.id})" class="px-3 py-1 bg-green-100 text-green-600 rounded-lg text-sm hover:bg-green-200"><i class="fas fa-eye mr-1"></i>Lihat</button>
                <button onclick="deleteProker(${p.id})" class="px-3 py-1 bg-red-100 text-red-600 rounded-lg text-sm hover:bg-red-200"><i class="fas fa-trash mr-1"></i></button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>`;
  } catch (e) { showToast(e.message, 'error'); }
}

window.viewProker = async function (id) {
  try {
    const res = await api(`/proker/${id}`);
    window.currentProkerId = id;
    window.currentProkerKegiatan = Array.isArray(res.data.kegiatan) ? res.data.kegiatan : [];
    window.currentProkerTitle = `Program Kerja KKG TA ${res.data.tahun_ajaran || ''}`.trim();
    document.getElementById('proker-content').value = res.data.isi_dokumen;
    updateProkerStudioContent(res.data.isi_dokumen, window.currentProkerTitle);
    window.switchProkerView('preview');
    window.openProkerResultView();
  } catch (e) { showToast(e.message, 'error'); }
}

window.deleteProker = async function (id) {
  if (!await confirm('Yakin ingin menghapus program kerja ini?')) return;
  try { await api(`/proker/${id}`, { method: 'DELETE' }); showToast('Program kerja berhasil dihapus'); loadProkerHistory(); }
  catch (e) { showToast(e.message, 'error'); }
}
