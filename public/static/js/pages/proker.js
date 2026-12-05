
import { api, apiFetch } from '../api.js';
import { state } from '../state.js';
import { formatDate, formatDateTime, escapeHtml, showToast, populateAiModelSelect, renderTahunAjaranOptions } from '../utils.js';
import { navigate } from '../router.js';
import { renderAdminLayout } from '../layouts/admin.js';

function renderProkerMarkdownToAcademicHtml(markdown) {
  const lines = String(markdown || '').split(/\r?\n/);
  const out = [];
  let i = 0;

  const formatInline = (txt) => {
    const escaped = escapeHtml(txt);
    return escaped
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  };

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || /^---+$/.test(trimmed) || /^\[TABEL_[A-Z_]+\]$/.test(trimmed)) {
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

    // BAB / Major Section Header
    if (/^(?:#{1,2}\s+)?(BAB\s+[IVXLC]+.*|KATA PENGANTAR|DAFTAR ISI|DAFTAR PUSTAKA|LEMBAR PENGESAHAN)$/i.test(trimmed)) {
      const clean = trimmed.replace(/^#{1,6}\s+/, '');
      out.push(`<h2 class="text-base font-bold uppercase text-center tracking-wide text-slate-900 mt-8 mb-3 pt-2 border-t border-slate-200">${formatInline(clean)}</h2>`);
      i++;
      continue;
    }

    // Sub-Bab Header (A. ..., B. ..., ### ...)
    if (/^(?:#{3,4}\s+|[A-Z]\.\s+)/.test(trimmed)) {
      const clean = trimmed.replace(/^#{1,6}\s+/, '');
      out.push(`<h3 class="text-sm font-bold text-slate-900 mt-4 mb-1.5">${formatInline(clean)}</h3>`);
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
    i++;
  }

  return out.join('\n');
}

export function renderProker() {
  const content = `
  <div class="fade-in max-w-4xl mx-auto py-8 px-4">
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-800"><i class="fas fa-clipboard-list text-green-500 mr-2"></i>Generator Program Kerja</h1>
        <p class="text-gray-500 text-sm mt-1">Susun program kerja KKG secara otomatis dengan AI</p>
      </div>
      ${state.user ? `<button onclick="loadProkerHistory()" class="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium"><i class="fas fa-history mr-1"></i>Riwayat</button>` : ''}
    </div>

    ${!state.user ? `
      <div class="bg-yellow-50 border border-yellow-200 rounded-xl p-6 mb-6">
        <p class="text-yellow-800"><i class="fas fa-lock mr-2"></i>Silakan <a href="javascript:void(0)" onclick="navigate('login')" class="text-blue-600 underline font-semibold">login</a> untuk membuat program kerja.</p>
      </div>
    ` : ''}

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
            <button type="button" onclick="addKegiatanRow()" class="px-3 py-1 bg-green-100 text-green-600 rounded-lg text-sm font-medium hover:bg-green-200">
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

        <button type="submit" id="generate-proker-btn" ${!state.user ? 'disabled' : ''} 
          class="mt-8 w-full py-4 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white font-bold rounded-xl transition shadow-lg shadow-green-500/30 text-lg">
          <i class="fas fa-file-lines mr-2"></i>Buat Program Kerja
        </button>
      </form>
    </div>

    <div id="proker-result" class="hidden mt-8">
      <div class="bg-white rounded-2xl shadow-lg p-6 md:p-8 border border-gray-100">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div class="flex items-center gap-3">
            <h2 class="text-xl font-bold text-gray-800"><i class="fas fa-file-alt text-green-500 mr-2"></i>Dokumen Program Kerja</h2>
            <div class="inline-flex rounded-lg bg-gray-100 p-1 text-xs font-semibold">
              <button type="button" id="proker-tab-preview" onclick="switchProkerView('preview')" class="px-3 py-1 rounded-md bg-white text-green-700 shadow-xs">Pratinjau Akademis</button>
              <button type="button" id="proker-tab-edit" onclick="switchProkerView('edit')" class="px-3 py-1 rounded-md text-gray-600 hover:text-gray-900">Mode Editor</button>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="btn-save-proker" onclick="saveProkerContent()" class="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium cursor-pointer">
              <i class="fas fa-save mr-1"></i>Simpan Perubahan
            </button>
            <button type="button" onclick="downloadProkerDocx()" class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium cursor-pointer">
              <i class="fas fa-file-word mr-1"></i>Download DOCX
            </button>
            <button type="button" onclick="downloadProkerPDF()" class="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium cursor-pointer">
              <i class="fas fa-file-pdf mr-1"></i>Cetak / PDF
            </button>
          </div>
        </div>
        <div id="proker-preview" class="p-8 border border-gray-200 rounded-xl bg-white text-[14px] text-slate-900 max-h-[650px] overflow-y-auto" style="font-family: 'Times New Roman', Times, serif;"></div>
        <textarea id="proker-content" class="hidden w-full h-[600px] p-4 border border-gray-300 rounded-xl font-mono text-sm leading-relaxed focus:ring-2 focus:ring-green-500 focus:border-transparent"></textarea>
      </div>
    </div>

    <div id="proker-history" class="hidden mt-8"></div>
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
  btn.innerHTML = '<span class="spinner mr-2"></span>Memproses dengan AI... (30-60 detik)'; btn.disabled = true;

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
        model: form.model?.value || 'mistral'
      },
      timeout: 90000
    });

    // Store current proker ID for download
    window.currentProkerId = res.data.id;
    document.getElementById('proker-content').value = res.data.isi_dokumen;
    const previewEl = document.getElementById('proker-preview');
    if (previewEl) previewEl.innerHTML = renderProkerMarkdownToAcademicHtml(res.data.isi_dokumen);
    window.switchProkerView('preview');
    document.getElementById('proker-result').classList.remove('hidden');
    document.getElementById('proker-result').scrollIntoView({ behavior: 'smooth' });
    showToast('Program Kerja berhasil disusun!');
  } catch (e) { showToast(e.message, 'error'); }

  btn.innerHTML = '<i class="fas fa-file-lines mr-2"></i>Buat Program Kerja'; btn.disabled = false;
}

window.switchProkerView = function (mode) {
  const previewEl = document.getElementById('proker-preview');
  const editEl = document.getElementById('proker-content');
  const tabPrev = document.getElementById('proker-tab-preview');
  const tabEdit = document.getElementById('proker-tab-edit');
  if (!previewEl || !editEl) return;

  if (mode === 'preview') {
    previewEl.innerHTML = renderProkerMarkdownToAcademicHtml(editEl.value);
    previewEl.classList.remove('hidden');
    editEl.classList.add('hidden');
    if (tabPrev) tabPrev.className = 'px-3 py-1 rounded-md bg-white text-green-700 shadow-xs';
    if (tabEdit) tabEdit.className = 'px-3 py-1 rounded-md text-gray-600 hover:text-gray-900';
  } else {
    editEl.classList.remove('hidden');
    previewEl.classList.add('hidden');
    if (tabEdit) tabEdit.className = 'px-3 py-1 rounded-md bg-white text-green-700 shadow-xs';
    if (tabPrev) tabPrev.className = 'px-3 py-1 rounded-md text-gray-600 hover:text-gray-900';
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

    const previewEl = document.getElementById('proker-preview');
    if (previewEl) previewEl.innerHTML = renderProkerMarkdownToAcademicHtml(content);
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
      @page { size: A4 portrait; margin: 3cm 3cm 3cm 4cm; }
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
    // Store proker ID for download
    window.currentProkerId = id;
    document.getElementById('proker-content').value = res.data.isi_dokumen;
    const previewEl = document.getElementById('proker-preview');
    if (previewEl) previewEl.innerHTML = renderProkerMarkdownToAcademicHtml(res.data.isi_dokumen);
    window.switchProkerView('preview');
    document.getElementById('proker-result').classList.remove('hidden');
    document.getElementById('proker-result').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { showToast(e.message, 'error'); }
}

window.deleteProker = async function (id) {
  if (!confirm('Yakin ingin menghapus program kerja ini?')) return;
  try { await api(`/proker/${id}`, { method: 'DELETE' }); showToast('Program kerja berhasil dihapus'); loadProkerHistory(); }
  catch (e) { showToast(e.message, 'error'); }
}
