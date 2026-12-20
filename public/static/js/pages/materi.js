import { api, getCsrfToken, refreshCsrfToken } from '../api.js';
import { state } from '../state.js';
import {
  escapeHtml,
  sanitizeSafeUrl,
  showToast,
  skeletonCards,
  emptyState,
  formatFileSize,
  debounce,
  confirm as confirmDialog,
} from '../utils.js';
import { renderLockedFeature } from '../components.js';

const initialGlobalConfirm = typeof globalThis !== 'undefined' ? globalThis.confirm : undefined;

async function askConfirm(message, title = 'Konfirmasi') {
  if (
    typeof globalThis !== 'undefined' &&
    typeof globalThis.confirm === 'function' &&
    globalThis.confirm !== initialGlobalConfirm &&
    globalThis.confirm !== confirmDialog &&
    !/\[native code\]/.test(String(globalThis.confirm))
  ) {
    return Boolean(await globalThis.confirm(message, title));
  }
  return confirmDialog(message, title);
}

export function isMateriAdmin(user = state.user) {
  if (!user) return false;
  const roles = [user.role, user.role_extended, user.role_label]
    .map(r => String(r || '').toLowerCase().trim());
  return roles.some(r => r === 'admin' || r === 'super_admin');
}

export function getPreviewKind(materi) {
  if (!materi) return null;
  const candidates = [materi.file_name, materi.file_url]
    .filter(Boolean)
    .map(v => String(v).toLowerCase().split('?')[0].split('#')[0].trim());
  for (const text of candidates) {
    if (/\.pdf$/.test(text)) return 'pdf';
    if (/\.(png|jpe?g|gif|webp)$/.test(text)) return 'image';
  }
  return null;
}

function getSafeMateriHref(m) {
  if (m?.file_key) return `/api/files/${m.file_key}`;
  return sanitizeSafeUrl(m?.file_url || '');
}

let selectedFile = null;
let currentReviewMateriId = null;
let currentUserRating = 0;
let currentEditMateriId = null;
let latestFilterRequestId = 0;
let activePreviewBlobUrl = null;
let activePreviewKeyHandler = null;

function renderMateriCard(m) {
  const icons = {
    'RPP': 'fa-file-alt text-blue-500',
    'Modul': 'fa-book text-green-500',
    'Silabus': 'fa-file-contract text-purple-500',
    'Media Ajar': 'fa-photo-video text-pink-500',
    'Soal': 'fa-question-circle text-red-500',
  };

  let icon = icons[m.jenis] || 'fa-file text-[var(--color-text-secondary)]';
  if (!icons[m.jenis] && m.file_name) {
    const ext = String(m.file_name).split('.').pop().toLowerCase();
    if (['doc', 'docx'].includes(ext)) icon = 'fa-file-word text-blue-600';
    else if (ext === 'pdf') icon = 'fa-file-pdf text-red-500';
    else if (['xls', 'xlsx'].includes(ext)) icon = 'fa-file-excel text-green-600';
    else if (['ppt', 'pptx'].includes(ext)) icon = 'fa-file-powerpoint text-orange-500';
    else if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) icon = 'fa-file-image text-pink-500';
    else if (['zip', 'rar', '7z'].includes(ext)) icon = 'fa-file-archive text-yellow-600';
  }

  const avgRating = Number(m.avg_rating || 0);
  const totalReviews = Number(m.total_reviews || 0);
  const downloadCount = Number(m.download_count || 0);
  const materiId = Number(m.id);

  const isAdmin = isMateriAdmin(state.user);
  const isOwner = Boolean(state.user && (Number(state.user.id) === Number(m.uploaded_by) || isAdmin));

  const stars = Array(5).fill(0).map((_, i) => {
    if (i + 1 <= Math.floor(avgRating)) return '<i class="fas fa-star text-yellow-400"></i>';
    if (i < avgRating) return '<i class="fas fa-star-half-alt text-yellow-400"></i>';
    return '<i class="far fa-star text-[var(--color-text-tertiary)]"></i>';
  }).join('');

  const safeHref = getSafeMateriHref(m);
  const previewKind = safeHref ? getPreviewKind(m) : null;

  return `
    <div class="bg-[var(--color-bg-elevated)] rounded-2xl p-5 border border-[var(--color-border-subtle)] hover:border-primary-300 transition-all duration-300 shadow-sm hover:shadow-lg group relative overflow-hidden flex flex-col h-full" data-materi-card="${materiId}">
      <div class="flex items-start gap-4">
        <div class="w-12 h-12 bg-[var(--color-bg-tertiary)] rounded-xl flex items-center justify-center flex-shrink-0 group-hover:bg-primary-50 dark:group-hover:bg-primary-900/20 transition-colors">
          <i class="fas ${icon} text-xl"></i>
        </div>
        <div class="flex-1 min-w-0">
          <h3 class="font-bold text-[var(--color-text-primary)] truncate text-lg group-hover:text-primary-600 transition-colors" title="${escapeHtml(m.judul)}">${escapeHtml(m.judul)}</h3>
          <p class="text-sm text-[var(--color-text-secondary)] mt-1 line-clamp-2 leading-relaxed">${escapeHtml(m.deskripsi || 'Tidak ada deskripsi')}</p>

          <div class="flex flex-wrap gap-2 mt-3">
            ${m.jenis ? `<span class="px-2.5 py-0.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-medium rounded-full border border-blue-100 dark:border-blue-800">${escapeHtml(m.jenis)}</span>` : ''}
            ${m.jenjang ? `<span class="px-2.5 py-0.5 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 text-xs font-medium rounded-full border border-green-100 dark:border-green-800">${escapeHtml(m.jenjang)}</span>` : ''}
            ${m.kategori ? `<span class="px-2.5 py-0.5 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 text-xs font-medium rounded-full border border-purple-100 dark:border-purple-800">${escapeHtml(m.kategori)}</span>` : ''}
          </div>
        </div>
      </div>

      <div class="mt-auto pt-4 flex items-center justify-between text-xs text-[var(--color-text-secondary)] border-t border-[var(--color-border-subtle)]">
        <div class="flex items-center gap-3">
          <div class="flex items-center gap-1.5" title="Rating: ${avgRating.toFixed(1)}">
            <div class="flex text-[10px]">${stars}</div>
            <span class="font-medium text-[var(--color-text-primary)]">${avgRating.toFixed(1)}</span>
            <span class="text-[var(--color-text-tertiary)]">(${totalReviews})</span>
          </div>

          <button type="button" data-action="review-materi" data-materi-id="${materiId}" data-materi-title="${escapeHtml(m.judul)}" data-materi-rating="${avgRating}"
            class="text-xs text-[var(--color-text-secondary)] hover:text-primary-600 transition-colors tooltip" title="Lihat Review" aria-label="Lihat ulasan materi">
            <i class="far fa-comment-dots text-sm"></i>
          </button>

          ${isOwner ? `
          <div class="flex items-center gap-1.5 ml-1.5 border-l border-[var(--color-border-subtle)] pl-3">
            <button type="button" data-action="edit-materi" data-materi-id="${materiId}"
              class="text-xs text-[var(--color-text-secondary)] hover:text-blue-500 transition-colors tooltip" title="Edit Materi" aria-label="Edit materi">
              <i class="fas fa-edit text-sm"></i>
            </button>
            <button type="button" data-action="delete-materi" data-materi-id="${materiId}" data-materi-title="${escapeHtml(m.judul)}"
              class="text-xs text-[var(--color-text-secondary)] hover:text-red-500 transition-colors tooltip" title="Hapus Materi" aria-label="Hapus materi">
              <i class="fas fa-trash-alt text-sm"></i>
            </button>
          </div>` : ''}
        </div>

        <div class="flex items-center gap-3">
          <span class="flex items-center gap-1 text-[var(--color-text-tertiary)]" data-download-badge="${materiId}" title="Diunduh ${downloadCount} kali">
            <i class="fas fa-download text-[10px]"></i> <span data-download-count="${materiId}">${downloadCount}</span>
          </span>
          ${m.file_size ? `<span class="flex items-center gap-1 text-[var(--color-text-tertiary)]"><i class="fas fa-hdd text-[10px]"></i> ${formatFileSize(m.file_size)}</span>` : ''}
        </div>
      </div>

      ${safeHref ? `
      <div class="mt-4 flex items-center gap-2">
        ${previewKind ? `
        <button type="button"
          data-action="preview-materi"
          data-materi-id="${materiId}"
          data-preview-kind="${previewKind}"
          data-preview-url="${escapeHtml(safeHref)}"
          data-materi-title="${escapeHtml(m.judul)}"
          data-materi-filename="${escapeHtml(m.file_name || m.judul || '')}"
          class="btn-secondary flex-1 px-3 py-2 rounded-full font-medium text-xs transition-all duration-200 flex items-center justify-center gap-1.5"
          aria-label="Pratinjau ${escapeHtml(m.judul)}">
          <i class="fas fa-eye"></i>Pratinjau
        </button>` : ''}
        <a href="${escapeHtml(safeHref)}"
          target="_blank"
          rel="noopener noreferrer"
          data-action="download-materi"
          data-materi-id="${materiId}"
          class="btn-primary ${previewKind ? 'flex-1' : 'w-full'} px-4 py-2 rounded-full font-medium text-xs transition-all duration-200 flex items-center justify-center gap-1.5">
          <i class="fas fa-download"></i>Unduh Materi
        </a>
      </div>` : ''}
    </div>`;
}

export async function renderMateri() {
  if (!state.user) {
    return renderLockedFeature(
      'Pustaka Materi',
      'Silakan masuk menggunakan akun KKG Anda untuk mengunduh, mengulas, dan mengunggah perangkat ajar gugus.'
    );
  }

  setTimeout(() => {
    initMateri();
    loadMateriList();
  }, 0);

  return `
  <div id="materi-page-root" class="fade-in max-w-7xl mx-auto py-8 px-4">
    <div class="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
      <div>
        <h1 class="text-3xl font-display font-bold text-[var(--color-text-primary)]">
          <i class="fas fa-book-reader text-orange-500 mr-3"></i>Repository Materi
        </h1>
        <p class="text-[var(--color-text-secondary)] mt-2">Pusat sumber belajar, modul ajar, dan referensi pendidikan.</p>
      </div>
      ${state.user ? `
        <button type="button" id="btn-show-upload-materi" class="btn-primary px-5 py-2.5 rounded-full font-medium text-sm transition-all duration-200 inline-flex items-center justify-center">
          <i class="fas fa-cloud-upload-alt mr-2"></i>Upload Materi
        </button>` : ''}
    </div>

    <div id="upload-materi-modal" class="hidden fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
      <!-- Modal content injected here -->
    </div>

    <!-- Filter -->
    <div class="bg-[var(--color-bg-elevated)] rounded-2xl p-2 border border-[var(--color-border-subtle)] mb-8 flex flex-col md:flex-row gap-2 shadow-sm">
      <div class="relative min-w-[160px]">
        <select id="filter-jenis" aria-label="Filter jenis materi" class="w-full pl-4 pr-10 py-2.5 bg-transparent border-none focus:ring-0 text-[var(--color-text-primary)] text-sm font-medium cursor-pointer appearance-none">
          <option value="">Semua Jenis</option>
          <option value="RPP">RPP</option>
          <option value="Modul">Modul</option>
          <option value="Silabus">Silabus</option>
          <option value="Media Ajar">Media Ajar</option>
          <option value="Soal">Soal</option>
          <option value="Lainnya">Lainnya</option>
        </select>
        <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[var(--color-text-tertiary)]">
          <i class="fas fa-chevron-down text-xs"></i>
        </div>
      </div>

      <div class="w-px bg-[var(--color-border-subtle)] hidden md:block"></div>

      <div class="relative min-w-[160px]">
        <select id="filter-jenjang" aria-label="Filter kelas materi" class="w-full pl-4 pr-10 py-2.5 bg-transparent border-none focus:ring-0 text-[var(--color-text-primary)] text-sm font-medium cursor-pointer appearance-none">
          <option value="">Semua Kelas</option>
          <option value="Kelas 1">Kelas 1</option>
          <option value="Kelas 2">Kelas 2</option>
          <option value="Kelas 3">Kelas 3</option>
          <option value="Kelas 4">Kelas 4</option>
          <option value="Kelas 5">Kelas 5</option>
          <option value="Kelas 6">Kelas 6</option>
        </select>
        <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[var(--color-text-tertiary)]">
          <i class="fas fa-chevron-down text-xs"></i>
        </div>
      </div>

      <div class="w-px bg-[var(--color-border-subtle)] hidden md:block"></div>

      <div class="flex-1 relative">
        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
          <i class="fas fa-search text-[var(--color-text-tertiary)]"></i>
        </div>
        <input type="search" id="filter-search" aria-label="Cari materi" placeholder="Cari materi, deskripsi, atau mapel..." class="w-full pl-10 pr-4 py-2.5 bg-transparent border-none focus:ring-0 text-[var(--color-text-primary)] text-sm placeholder-[var(--color-text-tertiary)]">
      </div>
    </div>

    <div id="materi-list" class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
      ${skeletonCards(6)}
    </div>
  </div>`;
}

export function initMateri() {
  const root = document.getElementById('materi-page-root');
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  const debouncedFilter = debounce(() => {
    window.filterMateri();
  }, 300);

  document.getElementById('btn-show-upload-materi')?.addEventListener('click', () => {
    window.showUploadMateri();
  });

  document.getElementById('filter-jenis')?.addEventListener('change', () => {
    window.filterMateri();
  });

  document.getElementById('filter-jenjang')?.addEventListener('change', () => {
    window.filterMateri();
  });

  document.getElementById('filter-search')?.addEventListener('input', () => {
    debouncedFilter();
  });

  document.getElementById('materi-list')?.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;

    const action = actionEl.dataset.action;
    const materiId = Number(actionEl.dataset.materiId);

    if (action === 'review-materi') {
      window.showReviewModal(materiId, actionEl.dataset.materiTitle || '', Number(actionEl.dataset.materiRating || 0));
    } else if (action === 'edit-materi') {
      window.showEditMateri(materiId);
    } else if (action === 'delete-materi') {
      window.deleteMateri(materiId, actionEl.dataset.materiTitle || '');
    } else if (action === 'preview-materi') {
      window.showPreviewModal({
        id: materiId,
        kind: actionEl.dataset.previewKind || '',
        url: actionEl.dataset.previewUrl || '',
        title: actionEl.dataset.materiTitle || 'Pratinjau Materi',
        filename: actionEl.dataset.materiFilename || '',
      });
    } else if (action === 'download-materi') {
      if (Number.isFinite(materiId) && materiId > 0) {
        trackMateriDownload(materiId);
      }
    }
  });
}

export async function trackMateriDownload(materiId) {
  const id = Number(materiId);
  if (!Number.isFinite(id) || id <= 0) return null;

  try {
    const res = await api(`/materi/${id}/download`, { method: 'POST' });
    const countEls = document.querySelectorAll(`[data-download-count="${id}"]`);
    const badgeEls = document.querySelectorAll(`[data-download-badge="${id}"]`);
    const serverCount = res?.data?.download_count;
    countEls.forEach(el => {
      const nextCount = Number.isFinite(Number(serverCount))
        ? Number(serverCount)
        : (Number(el.textContent) || 0) + 1;
      el.textContent = String(nextCount);
    });
    badgeEls.forEach(badge => {
      const current = badge.querySelector(`[data-download-count="${id}"]`)?.textContent || '';
      if (current) badge.setAttribute('title', `Diunduh ${current} kali`);
    });
    return res;
  } catch (e) {
    console.warn('Download counter update failed:', e);
    return null;
  }
}

async function loadMateriList() {
  try {
    const res = await api('/materi');
    const list = res.data || [];
    const container = document.getElementById('materi-list');
    if (container) {
      container.innerHTML = list.length > 0
        ? list.map(m => renderMateriCard(m)).join('')
        : emptyState('fa-folder-open', 'Belum ada materi bersama', 'Unggah perangkat ajar untuk berbagi dengan anggota KKG.');
    }
  } catch (e) {
    console.error('Load materi error:', e);
    const container = document.getElementById('materi-list');
    if (container) {
      container.innerHTML = `<div class="col-span-full text-center py-12 text-red-500">Gagal memuat materi: ${escapeHtml(e.message)}</div>`;
    }
  }
}

function closeUploadModal() {
  const container = document.getElementById('upload-materi-modal');
  if (container) container.classList.add('hidden');
}

function renderDefaultDropZoneHtml() {
  return `
    <div class="w-16 h-16 rounded-full bg-[var(--color-bg-tertiary)] flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform">
      <i class="fas fa-cloud-upload-alt text-3xl text-[var(--color-text-tertiary)] group-hover:text-orange-500 transition-colors"></i>
    </div>
    <p class="text-[var(--color-text-primary)] font-medium">Drag &amp; drop file di sini atau <span class="text-orange-500">klik untuk pilih file</span></p>
    <p class="text-xs text-[var(--color-text-tertiary)] mt-2">PDF, DOC, XLS, PPT, Gambar, ZIP/RAR (maks 10MB)</p>
  `;
}

function setUploadProgressUi({ visible, percent = 0, label = 'Mengunggah...' }) {
  const wrapper = document.getElementById('upload-progress');
  const bar = document.getElementById('progress-bar');
  const text = document.getElementById('progress-text');
  const labelEl = document.getElementById('upload-progress-label');
  if (!wrapper) return;
  if (visible) {
    wrapper.classList.remove('hidden');
  } else {
    wrapper.classList.add('hidden');
  }
  const safePct = Math.max(0, Math.min(100, Math.round(percent)));
  if (bar) bar.style.width = `${safePct}%`;
  if (text) text.textContent = `${safePct}%`;
  if (labelEl) labelEl.textContent = label;
}

function uploadFormDataWithProgress(url, formData, csrfToken, onProgress) {
  if (typeof XMLHttpRequest === 'undefined') {
    onProgress(35, 'Mengunggah...');
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-CSRF-Token': csrfToken || '' },
      body: formData,
    }).then(async (res) => {
      onProgress(100, 'Selesai');
      return res.json();
    });
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-CSRF-Token', csrfToken || '');

    if (xhr.upload) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(95, Math.round((ev.loaded / ev.total) * 100));
          onProgress(pct, pct >= 95 ? 'Menyimpan ke server...' : 'Mengunggah file...');
        } else {
          onProgress(50, 'Mengunggah file...');
        }
      };
    }

    xhr.onload = () => {
      onProgress(100, 'Selesai');
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
          resolve(parsed);
        } else {
          reject(new Error(parsed?.error?.message || parsed?.message || `Gagal upload materi (HTTP ${xhr.status})`));
        }
      } catch {
        reject(new Error(`Respon server tidak valid (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah materi'));
    xhr.onabort = () => reject(new Error('Unggahan dibatalkan'));
    xhr.send(formData);
  });
}

window.showUploadMateri = function () {
  selectedFile = null;
  const container = document.getElementById('upload-materi-modal');
  if (!container) return;
  container.classList.remove('hidden');

  container.innerHTML = `
    <div class="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
      <div id="upload-modal-backdrop" class="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity" aria-hidden="true"></div>

      <span class="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

      <div class="inline-block align-bottom bg-[var(--color-bg-elevated)] rounded-2xl text-left overflow-hidden shadow-2xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full border border-[var(--color-border-subtle)] relative z-10">
        <div class="bg-[var(--color-bg-tertiary)] px-6 py-4 border-b border-[var(--color-border-subtle)] flex justify-between items-center">
          <h3 id="modal-title" class="font-bold text-[var(--color-text-primary)] text-lg"><i class="fas fa-cloud-upload-alt text-orange-500 mr-2"></i>Upload Materi Baru</h3>
          <button type="button" id="btn-close-upload-modal" aria-label="Tutup modal unggah materi" class="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] p-1">
            <i class="fas fa-times"></i>
          </button>
        </div>

        <div class="p-6">
          <form id="upload-materi-form" class="space-y-6">
            <div class="grid md:grid-cols-2 gap-6">
              <div class="md:col-span-2">
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Judul Materi</label>
                <input type="text" name="judul" required placeholder="Contoh: Modul Ajar Matematika Kelas 5 Semester 1" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)]">
              </div>

              <div class="md:col-span-2">
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Deskripsi</label>
                <textarea name="deskripsi" placeholder="Deskripsi singkat tentang materi ini..." rows="2" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)] resize-none"></textarea>
              </div>

              <div>
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Jenis Materi</label>
                <div class="relative">
                  <select name="jenis" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)] appearance-none">
                    <option value="">Pilih Jenis</option>
                    <option value="RPP">RPP</option>
                    <option value="Modul">Modul</option>
                    <option value="Silabus">Silabus</option>
                    <option value="Media Ajar">Media Ajar</option>
                    <option value="Soal">Soal</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                  <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[var(--color-text-tertiary)]"><i class="fas fa-chevron-down text-xs"></i></div>
                </div>
              </div>

              <div>
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Kelas</label>
                <div class="relative">
                  <select name="jenjang" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)] appearance-none">
                    <option value="">Pilih Kelas</option>
                    <option value="Kelas 1">Kelas 1</option>
                    <option value="Kelas 2">Kelas 2</option>
                    <option value="Kelas 3">Kelas 3</option>
                    <option value="Kelas 4">Kelas 4</option>
                    <option value="Kelas 5">Kelas 5</option>
                    <option value="Kelas 6">Kelas 6</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                  <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[var(--color-text-tertiary)]"><i class="fas fa-chevron-down text-xs"></i></div>
                </div>
              </div>

              <div class="md:col-span-2">
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Kategori / Mata Pelajaran</label>
                <input type="text" name="kategori" placeholder="Contoh: Matematika, Bahasa Indonesia" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)]">
              </div>
            </div>

            <!-- File Upload Area -->
            <div class="md:col-span-2">
              <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Upload File (opsional)</label>
              <div
                id="file-drop-zone"
                role="button"
                tabindex="0"
                aria-label="Pilih atau seret file materi ke sini"
                class="border-2 border-dashed border-[var(--color-border-default)] bg-[var(--color-bg-tertiary)]/50 rounded-xl p-8 text-center cursor-pointer hover:border-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/10 transition-all group"
              >
                <div id="file-upload-content">
                  ${renderDefaultDropZoneHtml()}
                </div>
              </div>
              <input type="file" id="file-input" class="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.gif,.webp,.zip,.rar">
              <input type="hidden" name="file_key" id="file-key-input">

              <!-- Progress bar -->
              <div id="upload-progress" class="hidden mt-4" role="status" aria-live="polite">
                <div class="flex items-center gap-3 mb-2">
                  <span id="upload-progress-label" class="text-xs font-medium text-[var(--color-text-secondary)]">Mengunggah...</span>
                  <span id="progress-text" class="text-xs font-bold text-orange-500 ml-auto">0%</span>
                </div>
                <div class="flex-1 bg-[var(--color-bg-tertiary)] rounded-full h-2 overflow-hidden">
                  <div id="progress-bar" class="bg-orange-500 h-2 rounded-full transition-all duration-300" style="width: 0%"></div>
                </div>
              </div>
            </div>

            <!-- OR External URL -->
            <div class="md:col-span-2 relative">
              <div class="absolute inset-0 flex items-center" aria-hidden="true">
                <div class="w-full border-t border-[var(--color-border-subtle)]"></div>
              </div>
              <div class="relative flex justify-center">
                <span class="px-2 bg-[var(--color-bg-elevated)] text-xs text-[var(--color-text-tertiary)] uppercase tracking-wider">Atau tautan luar</span>
              </div>
            </div>

            <div class="relative">
              <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <i class="fas fa-link text-[var(--color-text-tertiary)]"></i>
              </div>
              <input type="url" name="file_url" placeholder="Paste URL Google Drive / Dropbox / OneDrive" class="w-full pl-10 pr-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)]">
            </div>

            <div class="pt-4 border-t border-[var(--color-border-subtle)] flex gap-3 justify-end">
              <button type="button" id="btn-cancel-upload-modal" aria-label="Batal unggah materi" class="btn-secondary px-6 py-2.5 rounded-xl font-medium transition-colors">Batal</button>
              <button type="submit" id="submit-materi-btn" class="btn-primary px-8 py-3 rounded-full font-medium text-sm transition-all duration-200 inline-flex items-center">
                <i class="fas fa-check mr-2"></i>Simpan Materi
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>`;

  container.querySelector('#upload-modal-backdrop')?.addEventListener('click', closeUploadModal);
  container.querySelector('#btn-close-upload-modal')?.addEventListener('click', closeUploadModal);
  container.querySelector('#btn-cancel-upload-modal')?.addEventListener('click', closeUploadModal);

  const dropZone = container.querySelector('#file-drop-zone');
  const fileInput = container.querySelector('#file-input');

  dropZone?.addEventListener('dragover', window.handleDragOver);
  dropZone?.addEventListener('dragleave', window.handleDragLeave);
  dropZone?.addEventListener('drop', window.handleFileDrop);
  dropZone?.addEventListener('click', (ev) => {
    if (ev.target.closest('#btn-remove-selected-file')) return;
    fileInput?.click();
  });
  dropZone?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      fileInput?.click();
    }
  });
  fileInput?.addEventListener('change', window.handleFileSelect);
  container.querySelector('#upload-materi-form')?.addEventListener('submit', window.uploadMateri);
};

window.handleDragOver = function (e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('file-drop-zone');
  dz?.classList.add('border-orange-400', 'bg-orange-50', 'dark:bg-orange-900/20');
};

window.handleDragLeave = function (e) {
  e.preventDefault();
  e.stopPropagation();
  const dz = document.getElementById('file-drop-zone');
  dz?.classList.remove('border-orange-400', 'bg-orange-50', 'dark:bg-orange-900/20');
};

window.handleFileDrop = function (e) {
  e.preventDefault();
  e.stopPropagation();
  window.handleDragLeave(e);
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) processSelectedFile(files[0]);
};

window.handleFileSelect = function (e) {
  const files = e.target?.files;
  if (files && files.length > 0) processSelectedFile(files[0]);
};

function processSelectedFile(file) {
  if (file.size > 10 * 1024 * 1024) {
    showToast('Ukuran file maksimal 10MB', 'error');
    return;
  }
  selectedFile = file;

  const content = document.getElementById('file-upload-content');
  if (!content) return;
  content.innerHTML = `
    <div class="w-16 h-16 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center mx-auto mb-3">
      <i class="fas fa-file-alt text-2xl text-orange-500"></i>
    </div>
    <p class="text-[var(--color-text-primary)] font-medium truncate max-w-[260px] mx-auto">${escapeHtml(file.name)}</p>
    <p class="text-xs text-[var(--color-text-tertiary)] mt-1">${formatFileSize(file.size)}</p>
    <div class="flex gap-2 justify-center mt-3">
      <button type="button" id="btn-remove-selected-file" class="text-xs text-red-500 hover:text-red-600 font-medium px-3 py-1 bg-red-50 dark:bg-red-900/20 rounded-lg transition-colors">
        Batal
      </button>
      <span class="text-xs text-orange-600 dark:text-orange-400 font-medium px-3 py-1 bg-orange-50 dark:bg-orange-900/20 rounded-lg">Siap Upload</span>
    </div>
  `;
  content.querySelector('#btn-remove-selected-file')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    window.removeSelectedFile();
  });
}

window.removeSelectedFile = function () {
  selectedFile = null;
  const input = document.getElementById('file-input');
  if (input) input.value = '';
  const content = document.getElementById('file-upload-content');
  if (content) content.innerHTML = renderDefaultDropZoneHtml();
};

window.uploadMateri = async function (e) {
  e.preventDefault();
  const form = e.target;
  const btn = document.getElementById('submit-materi-btn');

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Mengupload...';
  }
  setUploadProgressUi({
    visible: true,
    percent: selectedFile ? 5 : 30,
    label: selectedFile ? 'Mengunggah file...' : 'Menyimpan materi...',
  });

  try {
    const formData = new FormData();
    formData.append('judul', form.judul.value);
    formData.append('deskripsi', form.deskripsi.value);
    formData.append('jenis', form.jenis.value);
    formData.append('jenjang', form.jenjang.value);
    formData.append('kategori', form.kategori.value);
    formData.append('file_url', form.file_url.value);

    if (selectedFile) {
      formData.append('file', selectedFile);
    }

    let csrfToken = getCsrfToken();
    if (!csrfToken) csrfToken = await refreshCsrfToken();

    const result = await uploadFormDataWithProgress('/api/materi', formData, csrfToken, (pct, label) => {
      setUploadProgressUi({ visible: true, percent: pct, label });
    });

    if (!result?.success) {
      throw new Error(result?.error?.message || result?.message || 'Gagal upload materi');
    }

    selectedFile = null;
    showToast('Materi berhasil disimpan!', 'success');
    closeUploadModal();
    await window.filterMateri();
  } catch (err) {
    showToast(err.message || 'Gagal upload materi', 'error');
    setUploadProgressUi({ visible: false, percent: 0, label: 'Mengunggah...' });
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-check mr-2"></i>Simpan Materi';
    }
  }
};

window.filterMateri = async function () {
  const jenis = document.getElementById('filter-jenis')?.value || '';
  const jenjang = document.getElementById('filter-jenjang')?.value || '';
  const search = document.getElementById('filter-search')?.value || '';
  const reqId = ++latestFilterRequestId;

  const params = new URLSearchParams();
  if (jenis) params.set('jenis', jenis);
  if (jenjang) params.set('jenjang', jenjang);
  if (search.trim()) params.set('search', search.trim());
  const qs = params.toString();

  try {
    const res = await api(qs ? `/materi?${qs}` : '/materi');
    if (reqId !== latestFilterRequestId) return;
    const container = document.getElementById('materi-list');
    if (!container) return;
    const list = res.data || [];
    container.innerHTML = list.length > 0
      ? list.map(m => renderMateriCard(m)).join('')
      : '<div class="col-span-full text-center py-16 text-[var(--color-text-tertiary)]">Tidak ada materi yang cocok.</div>';
  } catch (e) {
    console.error('Filter materi error:', e);
  }
};

// ============================================
// In-App Preview Modal (PDF & Images)
// ============================================

window.closePreviewModal = function () {
  const modal = document.getElementById('materi-preview-modal');
  if (modal) modal.remove();
  if (activePreviewBlobUrl) {
    try { URL.revokeObjectURL(activePreviewBlobUrl); } catch {}
    activePreviewBlobUrl = null;
  }
  if (activePreviewKeyHandler) {
    document.removeEventListener('keydown', activePreviewKeyHandler);
    activePreviewKeyHandler = null;
  }
};

window.showPreviewModal = async function ({ id, kind, url, title = 'Pratinjau Materi', filename = '' } = {}) {
  window.closePreviewModal();

  const safeUrl = sanitizeSafeUrl(url);
  if (!safeUrl || !['pdf', 'image'].includes(kind)) {
    showToast('Pratinjau in-app hanya tersedia untuk file PDF dan gambar.', 'info');
    return;
  }

  const materiId = Number(id);
  const modal = document.createElement('div');
  modal.id = 'materi-preview-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'materi-preview-title');
  modal.className = 'fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in';

  modal.innerHTML = `
    <div id="materi-preview-panel" class="bg-[var(--color-bg-elevated)] rounded-2xl shadow-2xl overflow-hidden max-w-5xl w-full max-h-[92vh] flex flex-col border border-[var(--color-border-subtle)]">
      <div class="px-5 py-4 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-tertiary)] flex items-center justify-between gap-3">
        <div class="min-w-0 flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-[var(--color-bg-elevated)] border border-[var(--color-border-subtle)] flex items-center justify-center flex-shrink-0">
            <i class="fas ${kind === 'pdf' ? 'fa-file-pdf text-red-500' : 'fa-file-image text-pink-500'}"></i>
          </div>
          <div class="min-w-0">
            <h3 id="materi-preview-title" class="font-bold text-[var(--color-text-primary)] text-sm sm:text-base truncate">${escapeHtml(title)}</h3>
            ${filename ? `<p class="text-xs text-[var(--color-text-tertiary)] truncate">${escapeHtml(filename)}</p>` : ''}
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" id="btn-preview-download" class="btn-primary px-3.5 py-1.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5">
            <i class="fas fa-download"></i>Unduh
          </a>
          <button type="button" id="btn-close-preview-modal" aria-label="Tutup pratinjau materi" class="btn-secondary w-9 h-9 rounded-full inline-flex items-center justify-center">
            <i class="fas fa-times"></i>
          </button>
        </div>
      </div>

      <div id="materi-preview-body" class="p-4 sm:p-5 overflow-auto flex-1 flex flex-col items-center justify-center bg-[var(--color-bg-primary)] min-h-[320px]">
        <div class="text-center py-12">
          <div class="animate-spin w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full mx-auto mb-3"></div>
          <p class="text-sm text-[var(--color-text-secondary)]">Memuat pratinjau ${kind === 'pdf' ? 'PDF' : 'gambar'}...</p>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  modal.addEventListener('click', (ev) => {
    if (ev.target === modal) window.closePreviewModal();
  });
  modal.querySelector('#btn-close-preview-modal')?.addEventListener('click', window.closePreviewModal);
  modal.querySelector('#btn-preview-download')?.addEventListener('click', () => {
    if (Number.isFinite(materiId) && materiId > 0) {
      trackMateriDownload(materiId);
    }
  });

  activePreviewKeyHandler = (ev) => {
    if (ev.key === 'Escape') window.closePreviewModal();
  };
  document.addEventListener('keydown', activePreviewKeyHandler);

  const body = modal.querySelector('#materi-preview-body');
  if (!body) return;

  const isInternalFile = safeUrl.startsWith('/api/files/');

  if (kind === 'image') {
    let imgSrc = safeUrl;
    if (isInternalFile && typeof fetch === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        const resp = await fetch(safeUrl, { credentials: 'same-origin' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        if (!modal.isConnected) return;
        activePreviewBlobUrl = URL.createObjectURL(blob);
        imgSrc = activePreviewBlobUrl;
      } catch (err) {
        if (!modal.isConnected) return;
        body.innerHTML = `<div class="text-center py-10 space-y-3">
          <p class="text-sm text-red-500">Pratinjau gambar tidak dapat dimuat (${escapeHtml(err.message)}).</p>
          <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="btn-primary px-4 py-2 rounded-full text-xs inline-flex items-center gap-1.5"><i class="fas fa-external-link-alt"></i>Buka File</a>
        </div>`;
        return;
      }
    }

    body.innerHTML = `<img id="materi-preview-image" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" class="max-h-[70vh] max-w-full mx-auto rounded-xl object-contain shadow-lg border border-[var(--color-border-subtle)]">`;
    body.querySelector('#materi-preview-image')?.addEventListener('error', () => {
      body.innerHTML = `<div class="text-center py-10 space-y-3">
        <p class="text-sm text-[var(--color-text-secondary)]">Gambar tidak dapat ditampilkan secara langsung.</p>
        <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="btn-primary px-4 py-2 rounded-full text-xs inline-flex items-center gap-1.5"><i class="fas fa-external-link-alt"></i>Buka di Tab Baru</a>
      </div>`;
    });
    return;
  }

  // PDF Preview
  let pdfSrc = isInternalFile ? `${safeUrl}${safeUrl.includes('?') ? '&' : '?'}inline=1` : safeUrl;
  if (isInternalFile && typeof fetch === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    try {
      const resp = await fetch(safeUrl, { credentials: 'same-origin' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buf = await resp.arrayBuffer();
      if (!modal.isConnected) return;
      const pdfBlob = new Blob([buf], { type: 'application/pdf' });
      activePreviewBlobUrl = URL.createObjectURL(pdfBlob);
      pdfSrc = activePreviewBlobUrl;
    } catch (err) {
      if (!modal.isConnected) return;
      body.innerHTML = `<div class="text-center py-10 space-y-3">
        <p class="text-sm text-red-500">Pratinjau PDF tidak dapat dimuat (${escapeHtml(err.message)}).</p>
        <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" class="btn-primary px-4 py-2 rounded-full text-xs inline-flex items-center gap-1.5"><i class="fas fa-download"></i>Unduh PDF</a>
      </div>`;
      return;
    }
  }

  body.innerHTML = `
    <iframe id="materi-preview-pdf" src="${escapeHtml(pdfSrc)}" title="Pratinjau PDF ${escapeHtml(title)}" class="w-full h-[70vh] rounded-xl border border-[var(--color-border-subtle)] bg-white"></iframe>
    <p class="text-xs text-[var(--color-text-tertiary)] mt-3 text-center">
      Jika pratinjau PDF tidak tampil pada browser perangkat Anda, gunakan tombol <strong>Unduh</strong> di kanan atas.
    </p>
  `;
};

// ============================================
// Review Modal Functions
// ============================================

window.showReviewModal = async function (materiId, title, avgRating) {
  document.getElementById('review-modal')?.remove();

  currentReviewMateriId = materiId;
  currentUserRating = 0;

  const modal = document.createElement('div');
  modal.id = 'review-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.className = 'fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in';
  modal.innerHTML = `
    <div class="bg-[var(--color-bg-elevated)] rounded-2xl shadow-2xl overflow-hidden max-w-lg w-full max-h-[90vh] overflow-y-auto border border-[var(--color-border-subtle)] animate-slide-up">
      <div class="px-6 py-4 border-b border-[var(--color-border-subtle)] flex justify-between items-center bg-[var(--color-bg-tertiary)]">
        <h3 class="font-bold text-[var(--color-text-primary)] flex items-center gap-2">
          <i class="fas fa-star text-yellow-400"></i> Review
        </h3>
        <button type="button" id="btn-close-review-modal" aria-label="Tutup modal ulasan" class="text-[var(--color-text-tertiary)] hover:text-red-500 transition-colors">
          <i class="fas fa-times text-xl"></i>
        </button>
      </div>

      <div class="p-6">
        <h4 class="font-display font-bold text-lg text-[var(--color-text-primary)] mb-6 text-center leading-tight">"${escapeHtml(title)}"</h4>

        <!-- Loading indicator -->
        <div id="review-loading" class="text-center py-8">
          <div class="animate-spin w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full mx-auto"></div>
        </div>

        <!-- Review Stats -->
        <div id="review-stats" class="hidden mb-8 p-6 bg-[var(--color-bg-primary)] rounded-2xl border border-[var(--color-border-subtle)]">
          <div class="flex items-center gap-6">
            <div class="text-center min-w-[100px]">
              <div id="stats-avg" class="text-4xl font-black text-[var(--color-text-primary)]">${Number(avgRating || 0).toFixed(1)}</div>
              <div id="stats-stars" class="flex text-[10px] justify-center my-2 space-x-0.5"></div>
              <div id="stats-count" class="text-xs font-semibold text-[var(--color-text-tertiary)] uppercase tracking-wide"></div>
            </div>
            <div class="w-px h-16 bg-[var(--color-border-subtle)]"></div>
            <div id="stats-distribution" class="flex-1 space-y-1.5"></div>
          </div>
        </div>

        <!-- Add Review Form (if logged in) -->
        <div id="add-review-form" class="hidden mb-8 p-5 bg-orange-50 dark:bg-orange-900/10 rounded-2xl border border-orange-100 dark:border-orange-900/30">
          <h4 class="font-bold text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
            <i class="fas fa-pen-nib text-orange-500"></i> Tulis Review Anda
          </h4>
          <div class="flex justify-center gap-2 mb-4" id="rating-stars">
            ${[1, 2, 3, 4, 5].map(i => `
              <button type="button" aria-label="Beri rating ${i} bintang" class="text-3xl hover:scale-110 transition rating-star p-1 focus:outline-none" data-star="${i}">
                <i class="far fa-star text-[var(--color-text-tertiary)]"></i>
              </button>
            `).join('')}
          </div>
          <div class="text-center text-sm font-medium text-orange-600 dark:text-orange-400 h-5 mb-3" id="rating-text"></div>

          <textarea id="review-comment" rows="3" placeholder="Bagikan pengalaman Anda tentang materi ini..."
            class="w-full px-4 py-3 bg-[var(--color-bg-elevated)] border border-[var(--color-border-default)] rounded-xl text-sm text-[var(--color-text-primary)] mb-4 focus:ring-2 focus:ring-orange-500 transition resize-none"></textarea>

          <button type="button" id="submit-review-btn" class="w-full py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-orange-500/20 transition-all transform active:scale-95">
            <i class="fas fa-paper-plane mr-2"></i>Kirim Review
          </button>
        </div>

        <!-- Review List -->
        <h5 class="font-bold text-[var(--color-text-secondary)] mb-4 text-sm uppercase tracking-wider">Ulasan Pengguna</h5>
        <div id="review-list" class="hidden space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar"></div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.addEventListener('click', (ev) => {
    if (ev.target === modal) window.closeReviewModal();
  });
  modal.querySelector('#btn-close-review-modal')?.addEventListener('click', window.closeReviewModal);
  modal.querySelectorAll('.rating-star').forEach(btn => {
    btn.addEventListener('click', () => window.setUserRating(Number(btn.dataset.star)));
  });
  modal.querySelector('#submit-review-btn')?.addEventListener('click', window.submitReview);

  await loadReviews(materiId);
};

async function loadReviews(materiId) {
  try {
    const res = await api(`/materi/${materiId}/reviews`);
    const data = res.data;

    document.getElementById('review-loading')?.classList.add('hidden');
    document.getElementById('review-stats')?.classList.remove('hidden');
    document.getElementById('review-list')?.classList.remove('hidden');

    const stats = data.stats;
    const avgEl = document.getElementById('stats-avg');
    const countEl = document.getElementById('stats-count');
    if (avgEl) avgEl.textContent = Number(stats.avgRating || 0).toFixed(1);
    if (countEl) countEl.textContent = `${stats.totalReviews} REVIEWS`;

    const starsHtml = Array(5).fill(0).map((_, i) => {
      if (i + 1 <= Math.floor(stats.avgRating)) return '<i class="fas fa-star text-yellow-400"></i>';
      if (i < stats.avgRating) return '<i class="fas fa-star-half-alt text-yellow-400"></i>';
      return '<i class="far fa-star text-[var(--color-text-tertiary)]"></i>';
    }).join('');
    const statsStarsEl = document.getElementById('stats-stars');
    if (statsStarsEl) statsStarsEl.innerHTML = starsHtml;

    const total = stats.totalReviews || 1;
    const dist = Object.entries(stats.distribution).reverse().map(([star, count]) => `
      <div class="flex items-center gap-3 text-xs">
        <span class="w-3 font-medium text-[var(--color-text-secondary)]">${escapeHtml(star)}</span>
        <div class="flex-1 bg-[var(--color-bg-tertiary)] rounded-full h-1.5 overflow-hidden">
          <div class="bg-yellow-400 rounded-full h-1.5" style="width: ${(Number(count) / total) * 100}%"></div>
        </div>
        <span class="w-6 text-right text-[var(--color-text-tertiary)]">${Number(count)}</span>
      </div>
    `).join('');
    const distEl = document.getElementById('stats-distribution');
    if (distEl) distEl.innerHTML = dist;

    if (state.user) {
      document.getElementById('add-review-form')?.classList.remove('hidden');

      try {
        const myReview = await api(`/materi/${materiId}/my-review`);
        if (myReview.data) {
          currentUserRating = myReview.data.rating;
          updateRatingStars(currentUserRating);
          const commentInput = document.getElementById('review-comment');
          if (commentInput) commentInput.value = myReview.data.komentar || '';
          const submitBtn = document.getElementById('submit-review-btn');
          if (submitBtn) submitBtn.innerHTML = '<i class="fas fa-edit mr-2"></i>Update Review';
        }
      } catch {}
    }

    const reviewsHtml = data.reviews.length > 0
      ? data.reviews.map(r => `
        <div class="p-4 bg-[var(--color-bg-primary)] rounded-xl border border-[var(--color-border-subtle)]">
          <div class="flex items-center justify-between mb-2">
            <div class="flex items-center gap-2">
              <div class="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-[10px] text-white font-bold">
                ${escapeHtml(String(r.user_name || '?').charAt(0).toUpperCase())}
              </div>
              <span class="font-bold text-sm text-[var(--color-text-primary)]">${escapeHtml(r.user_name)}</span>
            </div>
            <span class="text-[10px] text-[var(--color-text-tertiary)]">${new Date(r.created_at).toLocaleDateString('id-ID')}</span>
          </div>
          <div class="flex text-[10px] mb-2 space-x-0.5">
            ${Array(5).fill(0).map((_, i) =>
              i < r.rating ? '<i class="fas fa-star text-yellow-400"></i>' : '<i class="far fa-star text-[var(--color-text-tertiary)]"></i>'
            ).join('')}
          </div>
          ${r.komentar ? `<p class="text-sm text-[var(--color-text-secondary)] leading-relaxed bg-[var(--color-bg-tertiary)] p-3 rounded-lg italic relative">
            <i class="fas fa-quote-left absolute -top-1 -left-1 text-[var(--color-text-tertiary)] opacity-30 text-xs"></i>
            ${escapeHtml(r.komentar)}
          </p>` : ''}
        </div>
      `).join('')
      : '<div class="text-center text-[var(--color-text-tertiary)] py-8 border-2 border-dashed border-[var(--color-border-subtle)] rounded-xl">Belum ada review. Jadilah yang pertama!</div>';

    const reviewListEl = document.getElementById('review-list');
    if (reviewListEl) reviewListEl.innerHTML = reviewsHtml;
  } catch (e) {
    console.error('Load reviews error:', e);
    const loadingEl = document.getElementById('review-loading');
    if (loadingEl) loadingEl.innerHTML = '<p class="text-red-500">Gagal memuat review</p>';
  }
}

window.setUserRating = function (rating) {
  currentUserRating = rating;
  updateRatingStars(rating);
};

function updateRatingStars(rating) {
  const ratingTexts = ['', 'Sangat Buruk', 'Buruk', 'Cukup', 'Baik', 'Sangat Baik'];
  document.querySelectorAll('.rating-star').forEach((btn, i) => {
    const icon = btn.querySelector('i');
    if (!icon) return;
    if (i + 1 <= rating) {
      icon.className = 'fas fa-star text-yellow-400 drop-shadow-sm';
      btn.classList.add('scale-110');
    } else {
      icon.className = 'far fa-star text-[var(--color-text-tertiary)]';
      btn.classList.remove('scale-110');
    }
  });
  const textEl = document.getElementById('rating-text');
  if (textEl) textEl.textContent = ratingTexts[rating] || '';
}

window.submitReview = async function () {
  if (currentUserRating === 0) {
    showToast('Silakan pilih bintang rating terlebih dahulu', 'error');
    return;
  }

  const btn = document.getElementById('submit-review-btn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Mengirim...';
  }

  try {
    await api(`/materi/${currentReviewMateriId}/reviews`, {
      method: 'POST',
      body: {
        rating: currentUserRating,
        komentar: document.getElementById('review-comment')?.value || '',
      },
    });
    showToast('Review berhasil disimpan!', 'success');
    window.closeReviewModal();
    await window.filterMateri();
  } catch (e) {
    showToast(e.message, 'error');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-paper-plane mr-2"></i>Kirim Review';
    }
  }
};

window.closeReviewModal = function () {
  const modal = document.getElementById('review-modal');
  if (modal) {
    modal.classList.add('animate-fade-out');
    setTimeout(() => modal.remove(), 200);
  }
  currentReviewMateriId = null;
  currentUserRating = 0;
};

// ============================================
// Edit Materi Functions
// ============================================

window.showEditMateri = async function (id) {
  try {
    const res = await api(`/materi/${id}`);
    const m = res.data;
    currentEditMateriId = id;
    selectedFile = null;

    const container = document.getElementById('upload-materi-modal');
    if (!container) return;
    container.classList.remove('hidden');

    container.innerHTML = `
    <div class="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
      <div id="edit-modal-backdrop" class="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity" aria-hidden="true"></div>

      <span class="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>

      <div class="inline-block align-bottom bg-[var(--color-bg-elevated)] rounded-2xl text-left overflow-hidden shadow-2xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full border border-[var(--color-border-subtle)] relative z-10">
        <div class="bg-[var(--color-bg-tertiary)] px-6 py-4 border-b border-[var(--color-border-subtle)] flex justify-between items-center">
          <h3 id="modal-title" class="font-bold text-[var(--color-text-primary)] text-lg"><i class="fas fa-edit text-orange-500 mr-2"></i>Edit Materi</h3>
          <button type="button" id="btn-close-edit-modal" aria-label="Tutup modal edit materi" class="text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] p-1">
            <i class="fas fa-times"></i>
          </button>
        </div>

        <div class="p-6">
          <form id="edit-materi-form" class="space-y-6">
            <div class="grid md:grid-cols-2 gap-6">
              <div class="md:col-span-2">
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Judul Materi</label>
                <input type="text" name="judul" value="${escapeHtml(m.judul)}" required class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)]">
              </div>

              <div class="md:col-span-2">
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Deskripsi</label>
                <textarea name="deskripsi" rows="2" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)] resize-none">${escapeHtml(m.deskripsi || '')}</textarea>
              </div>

              <div>
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Jenis Materi</label>
                <div class="relative">
                  <select name="jenis" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)] appearance-none">
                    <option value="">Pilih Jenis</option>
                    ${['RPP', 'Modul', 'Silabus', 'Media Ajar', 'Soal', 'Lainnya'].map(opt => `<option value="${opt}" ${m.jenis === opt ? 'selected' : ''}>${opt}</option>`).join('')}
                  </select>
                  <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[var(--color-text-tertiary)]"><i class="fas fa-chevron-down text-xs"></i></div>
                </div>
              </div>

              <div>
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Kelas</label>
                <div class="relative">
                  <select name="jenjang" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)] appearance-none">
                    <option value="">Pilih Kelas</option>
                    ${['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6', 'Lainnya'].map(opt => `<option value="${opt}" ${m.jenjang === opt ? 'selected' : ''}>${opt}</option>`).join('')}
                  </select>
                  <div class="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-[var(--color-text-tertiary)]"><i class="fas fa-chevron-down text-xs"></i></div>
                </div>
              </div>

              <div class="md:col-span-2">
                <label class="block text-sm font-semibold text-[var(--color-text-secondary)] mb-2">Kategori / Mata Pelajaran</label>
                <input type="text" name="kategori" value="${escapeHtml(m.kategori || '')}" class="w-full px-4 py-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] rounded-xl focus:ring-2 focus:ring-primary-500 transition text-[var(--color-text-primary)]">
              </div>
            </div>

            <div class="bg-blue-50 dark:bg-blue-900/10 p-4 rounded-xl border border-blue-100 dark:border-blue-900/30 text-sm text-blue-800 dark:text-blue-300">
              <i class="fas fa-info-circle mr-2"></i> Saat ini edit file belum didukung. Silakan hapus dan upload ulang jika ingin mengganti file.
            </div>

            <div class="pt-4 border-t border-[var(--color-border-subtle)] flex gap-3 justify-end">
              <button type="button" id="btn-cancel-edit-modal" aria-label="Batal edit materi" class="btn-secondary px-6 py-2.5 rounded-xl font-medium transition-colors">Batal</button>
              <button type="submit" id="update-materi-btn" class="btn-primary px-8 py-3 rounded-full font-medium text-sm transition-all duration-200 inline-flex items-center">
                <i class="fas fa-save mr-2"></i>Update Materi
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>`;

    container.querySelector('#edit-modal-backdrop')?.addEventListener('click', closeUploadModal);
    container.querySelector('#btn-close-edit-modal')?.addEventListener('click', closeUploadModal);
    container.querySelector('#btn-cancel-edit-modal')?.addEventListener('click', closeUploadModal);
    container.querySelector('#edit-materi-form')?.addEventListener('submit', window.updateMateri);
  } catch (e) {
    showToast('Gagal memuat data materi', 'error');
    console.error(e);
  }
};

window.updateMateri = async function (e) {
  e.preventDefault();
  const form = e.target;
  const btn = document.getElementById('update-materi-btn');

  if (!currentEditMateriId) return;

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Menyimpan...';
  }

  try {
    const payload = {
      judul: form.judul.value,
      deskripsi: form.deskripsi.value,
      jenis: form.jenis.value,
      jenjang: form.jenjang.value,
      kategori: form.kategori.value,
    };

    await api(`/materi/${currentEditMateriId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    showToast('Materi berhasil diupdate!', 'success');
    closeUploadModal();
    await window.filterMateri();
  } catch (err) {
    showToast(err.message || 'Gagal update materi', 'error');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-save mr-2"></i>Update Materi';
    }
  }
};

window.deleteMateri = async function (id, title) {
  if (!await askConfirm(`Apakah Anda yakin ingin menghapus materi "${title}"?\nFile yang tersimpan juga akan dihapus permanen.`, 'Hapus Materi')) {
    return;
  }

  try {
    const res = await api(`/materi/${id}`, {
      method: 'DELETE',
    });

    if (res.success) {
      showToast('Materi berhasil dihapus', 'success');
      await window.filterMateri();
    } else {
      throw new Error(res.message || 'Gagal menghapus materi');
    }
  } catch (e) {
    showToast(e.message, 'error');
    console.error(e);
  }
};
