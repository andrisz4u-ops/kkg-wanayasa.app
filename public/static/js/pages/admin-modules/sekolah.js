import { state } from '../../state.js';
import { api, apiFetch } from '../../api.js';
import { debounce, escapeHtml, skeletonTable, sanitizeSafeUrl, sanitizeCsvCell, confirm } from '../../utils.js';
import {
  sekolahSelectionState,
  openAdminModal,
  closeAdminModal,
  showUndoActionBar,
  setBusyButton,
} from './shared-state.js';

const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);
const getTableSpacing = () => window.getTableSpacing?.() || { td: 'px-6 py-4 text-sm', row: 'text-sm' };

const currentSekolahMap = new Map();

function getFormField(form, name) {
  if (!form) return null;
  return form.elements?.[name] || form.querySelector(`[name="${name}"]`);
}

function setFormFieldValue(form, name, value) {
  const el = getFormField(form, name);
  if (!el) return;
  if (el.type === 'checkbox') {
    el.checked = Boolean(value);
  } else {
    el.value = value ?? '';
  }
}

function getFormFieldValue(form, name, fallback = '') {
  const el = getFormField(form, name);
  if (!el) return fallback;
  if (el.type === 'checkbox') {
    return Boolean(el.checked);
  }
  return el.value ?? fallback;
}

window.loadSekolah = async function () {
  const container = document.getElementById('sekolah-table-body');
  if (!container) return;
  const spacing = getTableSpacing();

  // Skeleton loader
  container.innerHTML = skeletonTable(6, 7);

  try {
    const res = await api('/sekolah');
    const sekolahList = res.data || [];
    currentSekolahMap.clear();
    sekolahList.forEach(s => currentSekolahMap.set(String(s.id), s));
    sekolahSelectionState.selectedIds.clear();
    const checkAllSekolah = document.getElementById('sekolah-check-all');
    if (checkAllSekolah) checkAllSekolah.checked = false;
    renderSekolahTable();
  } catch (e) {
    sekolahSelectionState.selectedIds.clear();
    container.innerHTML = `<tr > <td colspan="7" class="text-center py-8"><div class="inline-flex flex-col items-center gap-2 text-rose-600"><i class="fas fa-triangle-exclamation"></i><span>${escapeHtml(e.message || 'Gagal memuat data sekolah')}</span><button onclick="loadSekolah()" class="text-xs px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100">Coba Lagi</button></div></td></tr> `;
    updateSekolahSelectionUI();
  }
}

window.filterSekolahTable = function () {
  renderSekolahTable();
};

function renderSekolahTable() {
  const container = document.getElementById('sekolah-table-body');
  if (!container) return;
  const spacing = getTableSpacing();
  const q = (document.getElementById('sekolah-search-input')?.value || '').trim().toLowerCase();
  const tipeFilter = document.getElementById('sekolah-tipe-filter')?.value || '';
  const kopFilter = document.getElementById('sekolah-kop-filter')?.value || '';

  const allList = Array.from(currentSekolahMap.values());
  const sekolahList = allList.filter((s) => {
    if (tipeFilter && String(s.tipe || '').toLowerCase() !== tipeFilter) return false;
    const hasKop = Boolean(s.kop_surat_url && String(s.kop_surat_url).trim());
    if (kopFilter === 'has' && !hasKop) return false;
    if (kopFilter === 'missing' && hasKop) return false;
    if (q) {
      return [s.nama, s.npsn, s.kepala_sekolah, s.alamat].some((f) => String(f || '').toLowerCase().includes(q));
    }
    return true;
  });

  const visibleIds = new Set(sekolahList.map((s) => String(s.id)));
  for (const selectedId of Array.from(sekolahSelectionState.selectedIds)) {
    if (!visibleIds.has(selectedId)) sekolahSelectionState.selectedIds.delete(selectedId);
  }
  const checkAllSekolah = document.getElementById('sekolah-check-all');
  if (checkAllSekolah) {
    checkAllSekolah.checked = sekolahList.length > 0 && sekolahList.every((s) => sekolahSelectionState.selectedIds.has(String(s.id)));
  }

  if (sekolahList.length === 0) {
    container.innerHTML = `<tr><td colspan="7" class="text-center py-12 text-slate-500"><div class="flex flex-col items-center gap-3"><i class="fas fa-school text-4xl opacity-20"></i><span>${allList.length ? 'Tidak ada sekolah cocok dengan filter' : 'Belum ada data sekolah'}</span></div></td></tr>`;
    updateSekolahSelectionUI();
    return;
  }

  container.innerHTML = sekolahList.map((s, idx) => {
    const hasKop = Boolean(s.kop_surat_url && String(s.kop_surat_url).trim());
    return `
    <tr tabindex="0" class="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 transition-colors border-b border-slate-200/70 dark:border-slate-700/80 last:border-0 group ${spacing.row}">
      <td class="px-4 py-3 text-center"><input data-sekolah-id="${Number(s.id)}" type="checkbox" ${sekolahSelectionState.selectedIds.has(String(s.id)) ? 'checked' : ''} onchange="toggleSekolahRowSelection('${Number(s.id)}', this.checked)"></td>
      <td class="${spacing.td} text-slate-600 dark:text-slate-300">${idx + 1}</td>
      <td class="${spacing.td}">
        <div class="flex flex-col">
          <span class="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">${escapeHtml(s.nama)}</span>
          <div class="flex flex-wrap items-center gap-1.5 mt-1">
            ${s.npsn ? `<span class="text-[11px] font-mono text-slate-500 dark:text-slate-400">NPSN: ${escapeHtml(s.npsn)}</span>` : ''}
            ${s.is_sekretariat ? '<span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 border border-transparent dark:border-blue-800"><i class="fas fa-star mr-1 text-[9px]"></i>Sekretariat</span>' : ''}
            ${s.is_sekolah_penggerak ? '<span class="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border border-transparent dark:border-indigo-800">Penggerak</span>' : ''}
          </div>
        </div>
      </td>
      <td class="${spacing.td}">
        <div class="flex flex-col gap-1 items-start">
          <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${s.tipe === 'negeri' ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-transparent dark:border-emerald-800' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-transparent dark:border-amber-800'} capitalize">
            ${escapeHtml(s.tipe || '-')}
          </span>
          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${hasKop ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-transparent dark:border-slate-700'}">
            <i class="fas ${hasKop ? 'fa-check-circle mr-1' : 'fa-minus-circle mr-1'}"></i>${hasKop ? 'Kop Surat OK' : 'Belum Kop'}
          </span>
        </div>
      </td>
      <td class="${spacing.td} text-slate-900 dark:text-slate-100">
        ${s.kepala_sekolah ? `<div class="font-medium">${escapeHtml(s.kepala_sekolah)}</div>` : '<span class="text-slate-500 dark:text-slate-400 italic">Belum diset</span>'}
        ${s.nip_kepala_sekolah ? `<div class="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">${escapeHtml(s.nip_kepala_sekolah)}</div>` : ''}
      </td>
      <td class="${spacing.td} text-center">
        <span class="font-mono text-sm bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-2 py-1 rounded border border-slate-200/70 dark:border-slate-700">${escapeHtml(s.jumlah_guru ?? '-')}</span>
      </td>
      <td class="${spacing.td} text-center">
        <div class="flex items-center justify-center gap-2 opacity-100 md:opacity-70 md:group-hover:opacity-100 transition-opacity">
          <button type="button" onclick="editSekolahById('${Number(s.id)}')" class="p-2 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/60 text-blue-600 dark:text-blue-400 transition-colors cursor-pointer" title="Edit"><i class="fas fa-edit"></i></button>
          <button type="button" data-admin-only="true" onclick="deleteSekolahById('${Number(s.id)}')" class="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-rose-950/60 text-red-600 dark:text-rose-400 transition-colors cursor-pointer" title="Hapus"><i class="fas fa-trash-alt"></i></button>
        </div>
      </td>
    </tr>
    `;
  }).join('');

  updateSekolahSelectionUI();
  window.applyAdminModeUI?.();
}

export function buildSekolahCsv(rows) {
  const headers = ['id', 'nama', 'npsn', 'tipe', 'kepala_sekolah', 'nip_kepala_sekolah', 'jumlah_guru', 'alamat', 'is_sekretariat', 'is_sekolah_penggerak'];
  return '\uFEFF' + [
    headers.map((h) => sanitizeCsvCell(h)).join(','),
    ...(rows || []).map((row) => headers.map((h) => sanitizeCsvCell(row[h] ?? '')).join(','))
  ].join('\n');
}

window.exportSelectedSekolahCsv = function () {
  const selected = Array.from(currentSekolahMap.values()).filter((s) => sekolahSelectionState.selectedIds.has(String(s.id)));
  if (!selected.length) {
    moduleToast('Sekolah', 'Pilih minimal satu sekolah untuk diekspor', 'warning');
    return;
  }
  const csv = buildSekolahCsv(selected);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sekolah-terpilih-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  moduleToast('Sekolah', `${selected.length} sekolah berhasil diekspor ke CSV`, 'success');
};

function updateSekolahSelectionUI() {
  const toolbar = document.getElementById('sekolah-selection-toolbar');
  const countLabel = document.getElementById('sekolah-selected-count');
  const selectedCount = sekolahSelectionState.selectedIds.size;
  if (toolbar) toolbar.classList.toggle('hidden', selectedCount === 0);
  if (countLabel) countLabel.textContent = `${selectedCount} sekolah terpilih`;
}

window.toggleSekolahRowSelection = function (id, checked) {
  if (checked) sekolahSelectionState.selectedIds.add(String(id));
  else sekolahSelectionState.selectedIds.delete(String(id));
  updateSekolahSelectionUI();
  window.applyAdminModeUI?.();
}

window.toggleAllSekolahRows = function (checked) {
  const checkboxes = document.querySelectorAll('#sekolah-table-body input[type="checkbox"]');
  sekolahSelectionState.selectedIds.clear();
  checkboxes.forEach((cb) => {
    cb.checked = checked;
    const id = cb.getAttribute('data-sekolah-id');
    if (checked && id) sekolahSelectionState.selectedIds.add(String(id));
  });
  updateSekolahSelectionUI();
  window.applyAdminModeUI?.();
}

window.showAddSekolahModal = function () {
  const form = document.getElementById('sekolah-form');
  if (form) {
    form.reset();
    setFormFieldValue(form, 'id_sekolah', '');
    setFormFieldValue(form, 'kop_surat_url', '');
    setFormFieldValue(form, 'tipe', 'negeri');
    setFormFieldValue(form, 'is_sekretariat', false);
    setFormFieldValue(form, 'is_sekolah_penggerak', false);
  }
  const preview = document.getElementById('kop-surat-preview');
  if (preview) preview.classList.add('hidden');
  const img = document.getElementById('kop-surat-img');
  if (img) img.src = '';
  const title = document.getElementById('sekolah-modal-title');
  if (title) title.textContent = 'Tambah Sekolah';
  openAdminModal('sekolah-modal', 'input[name="nama"]');
};

window.editSekolahById = function (id) {
  const sekolah = currentSekolahMap.get(String(id));
  if (sekolah) {
    window.editSekolah(sekolah);
  } else {
    console.warn('[SEKOLAH] School not found for id:', id);
  }
};

window.editSekolah = function (sekolah) {
  if (typeof sekolah === 'string' || typeof sekolah === 'number') {
    sekolah = currentSekolahMap.get(String(sekolah));
  }
  if (!sekolah || typeof sekolah !== 'object' || Array.isArray(sekolah)) {
    console.warn('[SEKOLAH] Invalid sekolah object passed to editSekolah:', sekolah);
    return;
  }

  const form = document.getElementById('sekolah-form');
  if (!form) {
    console.error('[SEKOLAH] Element #sekolah-form not found in DOM');
    return;
  }
  form.reset();

  setFormFieldValue(form, 'id_sekolah', sekolah.id || '');
  setFormFieldValue(form, 'nama', sekolah.nama || '');
  setFormFieldValue(form, 'alamat', sekolah.alamat || '');
  setFormFieldValue(form, 'npsn', sekolah.npsn || '');
  setFormFieldValue(form, 'tipe', sekolah.tipe || 'negeri');
  setFormFieldValue(form, 'kepala_sekolah', sekolah.kepala_sekolah || '');
  setFormFieldValue(form, 'nip_kepala_sekolah', sekolah.nip_kepala_sekolah || '');
  setFormFieldValue(form, 'jumlah_guru', (sekolah.jumlah_guru !== null && sekolah.jumlah_guru !== undefined) ? sekolah.jumlah_guru : '');
  setFormFieldValue(form, 'is_sekretariat', sekolah.is_sekretariat);
  setFormFieldValue(form, 'is_sekolah_penggerak', sekolah.is_sekolah_penggerak);
  setFormFieldValue(form, 'kop_surat_url', sekolah.kop_surat_url || '');

  // Show kop surat preview if exists
  const preview = document.getElementById('kop-surat-preview');
  const img = document.getElementById('kop-surat-img');
  if (preview && img) {
    const safeKop = sanitizeSafeUrl(sekolah.kop_surat_url);
    if (safeKop) {
      img.src = safeKop;
      preview.classList.remove('hidden');
    } else {
      img.src = '';
      preview.classList.add('hidden');
    }
  }

  const title = document.getElementById('sekolah-modal-title');
  if (title) title.textContent = 'Edit Sekolah';
  openAdminModal('sekolah-modal', 'input[name="nama"]');
};

window.saveSekolah = async function (e) {
  e.preventDefault();
  const form = e.target;
  const id = getFormFieldValue(form, 'id_sekolah');
  const submitBtn = document.getElementById('sekolah-submit-btn');
  const restoreBtn = setBusyButton(submitBtn, true, id ? 'Memperbarui...' : 'Menyimpan...');

  try {
    // Check selected kop surat file (prefer R2 upload via POST /api/sekolah/:id/kop-surat)
    let kopUrl = getFormFieldValue(form, 'kop_surat_url') || null;
    const fileInput = form.querySelector('input[name="kop_surat_file"]');
    const selectedKopFile = (fileInput && fileInput.files && fileInput.files.length > 0) ? fileInput.files[0] : null;
    if (selectedKopFile && selectedKopFile.size > 2 * 1024 * 1024) {
      moduleToast('Sekolah', 'Ukuran file kop surat maksimal 2MB', 'warning');
      restoreBtn();
      return;
    }

    const data = {
      nama: getFormFieldValue(form, 'nama'),
      alamat: getFormFieldValue(form, 'alamat'),
      npsn: getFormFieldValue(form, 'npsn'),
      tipe: getFormFieldValue(form, 'tipe', 'negeri'),
      kepala_sekolah: getFormFieldValue(form, 'kepala_sekolah'),
      nip_kepala_sekolah: getFormFieldValue(form, 'nip_kepala_sekolah'),
      jumlah_guru: getFormFieldValue(form, 'jumlah_guru'),
      is_sekretariat: getFormFieldValue(form, 'is_sekretariat', false),
      is_sekolah_penggerak: getFormFieldValue(form, 'is_sekolah_penggerak', false),
      kop_surat_url: kopUrl
    };

    let targetId = id;
    if (id) {
      await api(`/sekolah/${id}`, { method: 'PUT', body: data });
    } else {
      const created = await api('/sekolah', { method: 'POST', body: data });
      targetId = created?.data?.id;
      if (targetId && form.id_sekolah) form.id_sekolah.value = String(targetId);
    }

    if (selectedKopFile && targetId) {
      const fd = new FormData();
      fd.append('kop_surat', selectedKopFile);
      let needFallback = false;
      try {
        const upRes = await apiFetch(`/api/sekolah/${targetId}/kop-surat`, { method: 'POST', body: fd });
        const upJson = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upJson.success) {
          if (upRes.status === 503) needFallback = true;
          else throw new Error(upJson?.error?.message || upJson?.message || 'Gagal mengunggah kop surat');
        }
      } catch (upErr) {
        if (upErr?.status === 503) {
          needFallback = true;
        } else {
          throw upErr;
        }
      }
      if (needFallback) {
        // Local dev fallback when R2 bucket is unconfigured: compress to JPEG data URL
        const fallbackDataUrl = await new Promise((resolve, reject) => {
          const objUrl = URL.createObjectURL(selectedKopFile);
          const img = new Image();
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              const MAX_WIDTH = 800;
              let w = img.width, h = img.height;
              if (w > MAX_WIDTH) { h = Math.round(h * MAX_WIDTH / w); w = MAX_WIDTH; }
              canvas.width = w;
              canvas.height = h;
              canvas.getContext('2d').drawImage(img, 0, 0, w, h);
              resolve(canvas.toDataURL('image/jpeg', 0.75));
            } finally {
              URL.revokeObjectURL(objUrl);
            }
          };
          img.onerror = (err) => { URL.revokeObjectURL(objUrl); reject(err); };
          img.src = objUrl;
        });
        await api(`/sekolah/${targetId}`, { method: 'PUT', body: { ...data, kop_surat_url: fallbackDataUrl } });
      }
    }

    moduleToast('Sekolah', id ? 'Data sekolah berhasil diperbarui' : 'Data sekolah berhasil ditambahkan', 'success');
    const modal = document.getElementById('sekolah-modal');
    if (modal) modal.classList.add('hidden');
    closeAdminModal('sekolah-modal');
    loadSekolah();
  } catch (e) { moduleToast('Sekolah', e.message || 'Gagal menyimpan data sekolah', 'error'); }
  finally { restoreBtn(); }
};

window.previewKopSurat = function (input) {
  if (input.files && input.files[0]) {
    const reader = new FileReader();
    reader.onload = function (e) {
      const preview = document.getElementById('kop-surat-preview');
      const img = document.getElementById('kop-surat-img');
      if (img) img.src = e.target.result;
      if (preview) preview.classList.remove('hidden');
    };
    reader.readAsDataURL(input.files[0]);
  }
};

window.removeKopSurat = function () {
  const form = document.getElementById('sekolah-form');
  if (form) setFormFieldValue(form, 'kop_surat_url', '');
  const preview = document.getElementById('kop-surat-preview');
  if (preview) preview.classList.add('hidden');
  const fileInput = form ? form.querySelector('input[name="kop_surat_file"]') : null;
  if (fileInput) fileInput.value = '';
};

window.closeSekolahModal = function () {
  closeAdminModal('sekolah-modal');
}

window.deleteSekolahById = function (id) {
  const s = currentSekolahMap.get(String(id));
  window.deleteSekolah(id, s ? s.nama : '');
};

window.deleteSekolah = async function (id, nama = '') {
  if (!await confirm(`Hapus data sekolah "${nama || '#' + id}"? Sekolah yang masih memiliki guru aktif tidak dapat dihapus.`)) return;

  showUndoActionBar(
    `Penghapusan sekolah ${nama || ''} dijadwalkan (5 detik).`,
    async () => {
      try {
        await api(`/sekolah/${id}`, { method: 'DELETE' });
        moduleToast('Sekolah', 'Data sekolah berhasil dihapus', 'success');
        loadSekolah();
      } catch (e) {
        moduleToast('Sekolah', e.message || 'Gagal menghapus data sekolah', 'error');
      }
    },
    () => moduleToast('Sekolah', 'Aksi penghapusan dibatalkan', 'info')
  );
}


