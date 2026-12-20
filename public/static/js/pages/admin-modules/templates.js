import { api } from '../../api.js';
import { escapeHtml, formatDate, confirm } from '../../utils.js';
import { openAdminModal, closeAdminModal, setBusyButton } from './shared-state.js';

const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);

const templateCache = new Map();

const JENIS_BADGE_MAP = {
  undangan: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
  tugas: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
  keterangan: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  edaran: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  permohonan: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  lainnya: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
};

window.loadTemplates = async function () {
  const list = document.getElementById('templates-list');
  if (!list) return;

  list.innerHTML = `
    <div class="col-span-full py-12 text-center text-slate-500">
      <i class="fas fa-spinner fa-spin mr-2"></i>Memuat template surat...
    </div>
  `;

  try {
    const filter = window.currentTemplateFilter || '';
    const url = filter
      ? `/templates?jenis=${encodeURIComponent(filter)}&active=false`
      : '/templates?active=false';

    const res = await api(url);
    const items = Array.isArray(res.data) ? res.data : [];
    templateCache.clear();
    items.forEach((t) => templateCache.set(String(t.id), t));

    if (items.length === 0) {
      list.innerHTML = `
        <div class="col-span-full text-center py-12 text-slate-500 flex flex-col items-center gap-3">
          <i class="fas fa-folder-open text-4xl opacity-25"></i>
          <span>Belum ada template surat untuk kategori ini.</span>
          <button type="button" onclick="showTemplateModal()" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors">
            <i class="fas fa-plus mr-1.5"></i>Buat Template Pertama
          </button>
        </div>
      `;
      return;
    }

    list.innerHTML = items.map(t => {
      const idNum = Number(t.id);
      const isActive = Number(t.is_active) === 1;
      const badgeCls = JENIS_BADGE_MAP[t.jenis] || JENIS_BADGE_MAP.lainnya;
      const vars = Array.isArray(t.variables) ? t.variables : [];
      return `
      <div class="group relative bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-700 hover:border-indigo-400/70 hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col ${isActive ? '' : 'opacity-75'}">
        <div class="h-1.5 w-full bg-gradient-to-r from-indigo-500 to-blue-500 ${isActive ? '' : 'opacity-40'}"></div>
        <div class="p-5 flex flex-col flex-1">
          <div class="flex justify-between items-start gap-2 mb-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeCls} capitalize">
                ${escapeHtml(t.jenis || 'lainnya')}
              </span>
              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${isActive ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'}">
                ${isActive ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>
            <div class="flex gap-1 opacity-100 md:opacity-75 md:group-hover:opacity-100 transition-opacity shrink-0">
              <button type="button" onclick="toggleTemplateActive(${idNum})" class="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 ${isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'} transition-colors cursor-pointer" title="${isActive ? 'Nonaktifkan' : 'Aktifkan'}" aria-label="${isActive ? 'Nonaktifkan template' : 'Aktifkan template'}">
                <i class="fas ${isActive ? 'fa-toggle-on' : 'fa-toggle-off'}" aria-hidden="true"></i>
              </button>
              <button type="button" onclick="duplicateTemplate(${idNum})" class="p-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 transition-colors cursor-pointer" title="Duplikat Template" aria-label="Duplikat template">
                <i class="fas fa-copy" aria-hidden="true"></i>
              </button>
              <button type="button" onclick="editTemplate(${idNum})" class="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/60 text-blue-600 dark:text-blue-400 transition-colors cursor-pointer" title="Edit Template" aria-label="Edit template">
                <i class="fas fa-edit" aria-hidden="true"></i>
              </button>
              <button type="button" onclick="deleteTemplate(${idNum})" class="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer" title="Hapus Template" aria-label="Hapus template">
                <i class="fas fa-trash-alt" aria-hidden="true"></i>
              </button>
            </div>
          </div>
          <h3 class="font-bold text-slate-900 dark:text-slate-100 text-base mb-1.5 line-clamp-1 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">${escapeHtml(t.nama)}</h3>
          <p class="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 mb-3 flex-1">${escapeHtml(t.deskripsi || 'Tidak ada deskripsi')}</p>
          ${vars.length > 0 ? `
          <div class="flex flex-wrap gap-1 mb-3">
            ${vars.slice(0, 4).map(v => `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">{{${escapeHtml(v)}}}</span>`).join('')}
            ${vars.length > 4 ? `<span class="text-[10px] text-slate-500 dark:text-slate-400">+${vars.length - 4}</span>` : ''}
          </div>` : ''}
          <div class="pt-3 border-t border-slate-200/70 dark:border-slate-700 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span><i class="far fa-clock mr-1" aria-hidden="true"></i>${escapeHtml(formatDate(t.created_at))}</span>
            <div class="flex items-center gap-3">
              <button type="button" onclick="duplicateTemplate(${idNum})" class="text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold hover:underline cursor-pointer">Duplikat</button>
              <button type="button" onclick="previewTemplate(${idNum})" class="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer">Pratinjau</button>
            </div>
          </div>
        </div>
      </div>
      `;
    }).join('');
  } catch (e) {
    list.innerHTML = `<div class="col-span-full text-center text-rose-600 py-6">${escapeHtml(e.message || 'Gagal memuat template')}</div>`;
  }
};

window.filterTemplates = function (type) {
  window.currentTemplateFilter = type || '';
  document.querySelectorAll('.template-filter-btn').forEach(btn => {
    const btnType = btn.dataset.templateFilter ?? '';
    const isMatch = btnType === (type || '');
    if (isMatch) {
      btn.classList.add('bg-indigo-600', 'text-white', 'border-indigo-600');
      btn.classList.remove('text-slate-600', 'bg-white', 'border-slate-200');
    } else {
      btn.classList.remove('bg-indigo-600', 'text-white', 'border-indigo-600');
      btn.classList.add('text-slate-600', 'bg-white', 'border-slate-200');
    }
  });
  window.loadTemplates();
};

window.showTemplateModal = function () {
  const form = document.getElementById('template-form');
  const title = document.getElementById('template-modal-title');
  if (form) {
    form.reset();
    const idInput = form.querySelector('input[name="id"]');
    if (idInput) idInput.value = '';
    const activeCb = form.querySelector('input[name="is_active"]');
    if (activeCb) activeCb.checked = true;
  }
  if (title) title.textContent = 'Buat Template Surat';
  openAdminModal('template-modal', 'input[name="nama"]');
};

window.editTemplate = async function (id) {
  try {
    let tpl = templateCache.get(String(id));
    if (!tpl) {
      const res = await api(`/templates/${Number(id)}`);
      tpl = res.data;
    }
    if (!tpl) {
      moduleToast('Template', 'Data template tidak ditemukan', 'error');
      return;
    }
    const form = document.getElementById('template-form');
    const title = document.getElementById('template-modal-title');
    if (form) {
      form.querySelector('input[name="id"]').value = String(tpl.id);
      form.querySelector('input[name="nama"]').value = tpl.nama || '';
      form.querySelector('select[name="jenis"]').value = tpl.jenis || 'undangan';
      form.querySelector('input[name="deskripsi"]').value = tpl.deskripsi || '';
      form.querySelector('textarea[name="konten"]').value = tpl.konten || '';
      const activeCb = form.querySelector('input[name="is_active"]');
      if (activeCb) activeCb.checked = Number(tpl.is_active) === 1;
    }
    if (title) title.textContent = 'Edit Template Surat';
    openAdminModal('template-modal', 'input[name="nama"]');
  } catch (e) {
    moduleToast('Template', e.message || 'Gagal membuka form edit template', 'error');
  }
};

window.insertTemplateVariable = function (varName) {
  const textarea = document.querySelector('#template-form textarea[name="konten"]');
  if (!textarea || !varName) return;
  const token = `{{${varName}}}`;
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  textarea.value = textarea.value.slice(0, start) + token + textarea.value.slice(end);
  textarea.focus();
  textarea.setSelectionRange(start + token.length, start + token.length);
};

window.saveTemplate = async function (e) {
  e.preventDefault();
  const form = e.target;
  const submitBtn = document.getElementById('template-submit-btn');
  const id = form.querySelector('input[name="id"]')?.value?.trim();
  const nama = form.querySelector('input[name="nama"]')?.value?.trim() || '';
  const jenis = form.querySelector('select[name="jenis"]')?.value || 'undangan';
  const deskripsi = form.querySelector('input[name="deskripsi"]')?.value?.trim() || '';
  const konten = form.querySelector('textarea[name="konten"]')?.value || '';
  const is_active = Boolean(form.querySelector('input[name="is_active"]')?.checked);

  if (!nama || !konten.trim()) {
    moduleToast('Template', 'Nama dan isi konten template wajib diisi', 'warning');
    return;
  }

  const restore = setBusyButton(submitBtn, true, 'Menyimpan...');
  try {
    if (id) {
      await api(`/templates/${Number(id)}`, {
        method: 'PUT',
        body: { nama, jenis, deskripsi, konten, is_active }
      });
      moduleToast('Template', 'Template surat berhasil diperbarui', 'success');
    } else {
      await api('/templates', {
        method: 'POST',
        body: { nama, jenis, deskripsi, konten, is_active }
      });
      moduleToast('Template', 'Template surat baru berhasil dibuat', 'success');
    }
    closeAdminModal('template-modal');
    await window.loadTemplates();
  } catch (err) {
    moduleToast('Template', err.message || 'Gagal menyimpan template', 'error');
  } finally {
    restore();
  }
};

window.toggleTemplateActive = async function (id) {
  try {
    const res = await api(`/templates/${Number(id)}/toggle`, { method: 'POST' });
    moduleToast('Template', res.message || 'Status template diperbarui', 'success');
    await window.loadTemplates();
  } catch (err) {
    moduleToast('Template', err.message || 'Gagal mengubah status template', 'error');
  }
};

window.duplicateTemplate = async function (id) {
  try {
    const res = await api(`/templates/${Number(id)}/duplicate`, { method: 'POST' });
    moduleToast('Template', res.message || 'Template berhasil diduplikasi', 'success');
    await window.loadTemplates();
  } catch (err) {
    moduleToast('Template', err.message || 'Gagal menduplikasi template', 'error');
  }
};

window.deleteTemplate = async function (id, name) {
  const tpl = templateCache.get(String(id));
  const resolvedName = name || tpl?.nama || `#${id}`;
  if (!await confirm(`Hapus template surat "${resolvedName}" secara permanen?`)) return;
  try {
    await api(`/templates/${Number(id)}`, { method: 'DELETE' });
    moduleToast('Template', `Template "${resolvedName}" berhasil dihapus`, 'success');
    await window.loadTemplates();
  } catch (err) {
    moduleToast('Template', err.message || 'Gagal menghapus template', 'error');
  }
};

window.previewTemplate = async function (id) {
  const titleEl = document.getElementById('template-preview-title');
  const bodyEl = document.getElementById('template-preview-body');
  const varsEl = document.getElementById('template-preview-vars');
  const tpl = templateCache.get(String(id));

  if (titleEl) titleEl.textContent = tpl?.nama ? `Pratinjau: ${tpl.nama}` : 'Pratinjau Template';
  if (bodyEl) bodyEl.textContent = 'Memuat pratinjau...';
  if (varsEl) varsEl.innerHTML = '';

  openAdminModal('template-preview-modal');

  try {
    const res = await api(`/templates/${Number(id)}/preview`, {
      method: 'POST',
      body: { data: {} }
    });
    const previewText = res.data?.preview || '(Konten kosong)';
    const variables = Array.isArray(res.data?.variables) ? res.data.variables : [];
    if (bodyEl) bodyEl.textContent = previewText;
    if (varsEl) {
      varsEl.innerHTML = variables.length > 0
        ? variables.map(v => `<span class="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">{{${escapeHtml(v)}}}</span>`).join('')
        : '<span class="text-xs text-slate-500">Tidak ada variabel dinamis</span>';
    }
  } catch (err) {
    if (bodyEl) bodyEl.textContent = err.message || 'Gagal memuat pratinjau template.';
  }
};
