// Utility functions for the KKG Portal
import { getCsrfToken } from './api.js';
import { openUiDialog, closeUiDialog } from './ui-dialog.js';

/**
 * Show toast notification
 */
export function showToast(message, type = 'info', duration = 5000) {
  // Remove existing toasts
  document.querySelectorAll('.toast-notification').forEach(t => t.remove());

  const bgColors = {
    success: 'bg-gradient-to-r from-emerald-700 to-teal-700',
    error: 'bg-gradient-to-r from-red-600 to-rose-700',
    warning: 'bg-gradient-to-r from-amber-700 to-orange-700',
    info: 'bg-gradient-to-r from-blue-600 to-indigo-700'
  };

  const icons = {
    success: 'fa-check-circle',
    error: 'fa-exclamation-circle',
    warning: 'fa-exclamation-triangle',
    info: 'fa-info-circle'
  };

  const toast = document.createElement('div');
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
  toast.className = `toast-notification fixed top-4 right-4 z-[9999] ${bgColors[type] || bgColors.info} text-white px-6 py-4 rounded-xl shadow-2xl flex items-center space-x-3 transform translate-x-full opacity-0 transition-all duration-300 max-w-md`;
  toast.innerHTML = `
    <i class="fas ${icons[type] || icons.info} text-xl flex-shrink-0" aria-hidden="true"></i>
    <span class="text-sm font-medium">${escapeHtml(message)}</span>
    <button type="button" aria-label="Tutup notifikasi" class="toast-close-btn ml-2 text-white/85 hover:text-white flex-shrink-0">
      <i class="fas fa-times" aria-hidden="true"></i>
    </button>
  `;
  toast.querySelector('.toast-close-btn')?.addEventListener('click', () => toast.remove());

  document.body.appendChild(toast);

  // Animate in
  requestAnimationFrame(() => {
    toast.classList.remove('translate-x-full', 'opacity-0');
  });

  // Auto remove after duration
  setTimeout(() => {
    toast.classList.add('translate-x-full', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

/**
 * Format date to Indonesian locale
 */
/**
 * Parse date string safely, ensuring UTC SQLite strings ("YYYY-MM-DD HH:MM:SS")
 * are correctly recognized as UTC instead of shifting into local time.
 */
export function parseDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;
  let s = String(dateStr).trim();
  if (!s || s === '-' || s === 'null' || s === 'undefined') return null;

  // If format is "YYYY-MM-DD HH:MM:SS" (SQLite datetime without timezone), treat as UTC
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)) {
    s = s.replace(' ', 'T') + 'Z';
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s)) {
    s = s + 'Z';
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Format date to Indonesian locale (WIB / Asia/Jakarta GMT+7)
 */
export function formatDate(dateStr) {
  const date = parseDate(dateStr);
  if (!date) return '-';
  try {
    return date.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  } catch {
    return String(dateStr);
  }
}

/**
 * Format date and time to Indonesian locale (WIB / Asia/Jakarta GMT+7)
 */
export function formatDateTime(dateStr) {
  const date = parseDate(dateStr);
  if (!date) return '-';
  try {
    return date.toLocaleDateString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).replace(/\./g, ':');
  } catch {
    return String(dateStr);
  }
}

/**
 * Format relative time in WIB / Asia/Jakarta context (e.g. "Baru saja", "5 menit yang lalu", "2 jam yang lalu", "Hari ini, 14:30", "Kemarin, 09:15")
 */
export function formatRelativeTime(dateStr) {
  const date = parseDate(dateStr);
  if (!date) return '-';
  try {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);

    // Sangat baru (< 1 menit)
    if (diffMins < 1 && diffMins >= -1) return 'Baru saja';
    if (diffMins > 0 && diffMins < 60) return `${diffMins} menit yang lalu`;
    if (diffHours >= 1 && diffHours < 12) return `${diffHours} jam yang lalu`;

    // Tanggal dalam format YYYY-MM-DD zona waktu Asia/Jakarta (WIB)
    const toJakartaDateStr = (d) => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(d);
      const year = parts.find(p => p.type === 'year')?.value;
      const month = parts.find(p => p.type === 'month')?.value;
      const day = parts.find(p => p.type === 'day')?.value;
      return `${year}-${month}-${day}`;
    };

    const todayJakarta = toJakartaDateStr(now);
    const dateJakarta = toJakartaDateStr(date);

    // Format jam:menit WIB
    const timeStr = date.toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).replace(/\./g, ':');

    if (todayJakarta === dateJakarta) {
      return `Hari ini, ${timeStr}`;
    }

    // Hitung apakah kemarin di zona waktu Jakarta
    const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
    const yesterdayJakarta = toJakartaDateStr(yesterday);
    if (dateJakarta === yesterdayJakarta) {
      return `Kemarin, ${timeStr}`;
    }

    return formatDateTime(dateStr);
  } catch {
    return String(dateStr);
  }
}

/**
 * Escape HTML to prevent XSS (including single & double quotes for attribute contexts)
 */
export function escapeHtml(str) {
  if (str === null || str === undefined || str === '') return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitize a cell value for safe CSV export (prevents CSV/DDE formula injection)
 */
export function sanitizeCsvCell(val) {
  let s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  return '"' + s.replace(/"/g, '""') + '"';
}

/**
 * Validate URL before placing into img[src] or a[href] (blocks javascript:, vbscript:, data:text/html, svg)
 */
export function sanitizeSafeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) return trimmed;
  return '';
}

/**
 * Convert newlines to br tags (with HTML escaping)
 */
export function nl2br(str) {
  return escapeHtml(str).replace(/\n/g, '<br>');
}

/**
 * Truncate text with ellipsis
 */
export function truncate(str, length = 100) {
  if (!str) return '';
  if (str.length <= length) return str;
  return str.substring(0, length).trim() + '...';
}

/**
 * Debounce function
 */
export function debounce(func, wait = 300) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * Loading spinner component
 */
export function createSpinner(size = 'md') {
  const sizes = {
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12'
  };
  return `
    <div class="flex justify-center items-center p-8">
      <div class="${sizes[size] || sizes.md} border-4 ui-theme-spinner rounded-full animate-spin"></div>
    </div>
  `;
}

let activeLoadingTimer = null;

/**
 * Full page smart loading overlay with dynamic timer & pedagogical tips
 */
export function showLoading(message = 'Memuat...', subtitle = '', { scope = 'process' } = {}) {
  hideLoading();
  const overlay = document.createElement('div');
  overlay.id = 'loading-overlay';
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  if (scope === 'page') {
    overlay.className = 'ui-page-loading';
    overlay.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
    document.getElementById('main-content')?.setAttribute('aria-busy', 'true');
  } else {
    overlay.className = 'ui-loading-overlay fixed inset-0 z-[9999] flex items-center justify-center p-4';
    overlay.innerHTML = `<div class="ui-loading-card"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i>
      <h3 id="loading-msg">${escapeHtml(message)}</h3>
      <p id="loading-sub">${escapeHtml(subtitle || 'Mohon tunggu hingga proses selesai.')}</p>
      <p class="ui-loading-elapsed">Waktu berlalu: <strong id="loading-seconds">0</strong> detik</p></div>`;
    let seconds = 0;
    activeLoadingTimer = setInterval(() => {
      const label = document.getElementById('loading-seconds');
      if (label) label.textContent = String(++seconds);
    }, 1000);
  }
  document.body.appendChild(overlay);
}
/**
 * Hide loading overlay
 */
export function hideLoading() {
  document.getElementById('main-content')?.removeAttribute('aria-busy');
  if (activeLoadingTimer) {
    clearInterval(activeLoadingTimer);
    activeLoadingTimer = null;
  }
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.remove();
}

/**
 * AI Live Stream Monitor Modal (Glassmorphic real-time terminal & step tracker)
 */
export { openAiLiveMonitor, closeAiLiveMonitor, isAiJobRunning, hasActiveAiJob, getActiveAiJobSignal } from './ai-live-monitor.js';
export { streamPost } from './ai-stream.js';

/**
 * Empty state component
 */
export function emptyState(icon = 'fa-inbox', title = 'Tidak ada data', subtitle = 'Belum ada data yang tersedia saat ini.') {
  return `
    <div class="flex flex-col items-center justify-center py-16 px-4 animate-fade-in text-center">
      <div class="relative mb-6">
        <div class="w-24 h-24 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center z-10 relative">
          <i class="fas ${icon} text-4xl text-gray-400 dark:text-gray-500"></i>
        </div>
        <div class="absolute top-0 left-0 w-full h-full bg-blue-500/10 rounded-full blur-xl animate-pulse"></div>
      </div>
      <h3 class="text-xl font-bold text-gray-800 dark:text-gray-200 mb-2">${escapeHtml(title)}</h3>
      <p class="text-gray-500 dark:text-gray-400 max-w-sm leading-relaxed">${escapeHtml(subtitle)}</p>
    </div>
  `;
}

/**
 * Skeleton loader for list items
 */
export function skeletonList(count = 3) {
  return Array(count).fill(0).map((_, i) => `
    <div class="bg-white dark:bg-gray-800 rounded-xl p-4 mb-3 border border-gray-100 dark:border-gray-700 shadow-sm relative overflow-hidden" style="animation-delay: ${i * 100}ms">
      <div class="flex space-x-4">
        <div class="w-12 h-12 bg-gray-200 dark:bg-gray-700 rounded-full shrink-0 skeleton-shimmer"></div>
        <div class="flex-1 space-y-3 py-1">
          <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4 skeleton-shimmer"></div>
          <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/2 skeleton-shimmer"></div>
        </div>
      </div>
    </div>
  `).join('');
}

/**
 * Skeleton loader for cards
 */
export function skeletonCards(count = 3) {
  return Array(count).fill(0).map((_, i) => `
    <div class="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-100 dark:border-gray-700 shadow-sm relative overflow-hidden h-full flex flex-col" style="animation-delay: ${i * 100}ms">
      <div class="flex items-center gap-3 mb-4">
        <div class="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-lg skeleton-shimmer"></div>
        <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/3 skeleton-shimmer"></div>
      </div>
      <div class="space-y-3 flex-1">
        <div class="h-5 bg-gray-200 dark:bg-gray-700 rounded w-3/4 mb-2 skeleton-shimmer"></div>
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-full skeleton-shimmer"></div>
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-5/6 skeleton-shimmer"></div>
      </div>
      <div class="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700 flex justify-between">
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/4 skeleton-shimmer"></div>
        <div class="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/4 skeleton-shimmer"></div>
      </div>
    </div>
  `).join('');
}

/**
 * Skeleton loader for table rows
 */
export function skeletonTable(cols = 4, rows = 5) {
  return Array(rows).fill(0).map((_, i) => `
    <tr>
      ${Array(cols).fill(0).map(() => `
        <td class="px-4 py-3">
          <div class="h-4 bg-gray-200 dark:bg-gray-700 rounded skeleton-shimmer" style="width: ${Math.floor(Math.random() * 40 + 60)}%"></div>
        </td>
      `).join('')}
    </tr>
  `).join('');
}

/**
 * Confirmation dialog
 */
export function confirm(message, title = 'Konfirmasi') {
  return new Promise((resolve) => {
    let settled = false;
    const uid = `confirm-dialog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const titleId = `${uid}-title`;
    const overlay = document.createElement('div');
    overlay.id = uid;
    overlay.className = 'fixed inset-0 bg-black/60 backdrop-blur-sm z-[10050] flex items-center justify-center p-4';
    overlay.innerHTML = `
      <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-2xl max-w-sm w-full transform scale-95 opacity-0 transition-all duration-150">
        <h3 id="${titleId}" class="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">${escapeHtml(title)}</h3>
        <p class="text-sm text-slate-600 dark:text-slate-300 mb-6 whitespace-pre-line">${escapeHtml(message)}</p>
        <div class="flex gap-3">
          <button type="button" data-confirm-action="cancel" class="flex-1 py-2.5 px-4 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-xl font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
            Batal
          </button>
          <button type="button" data-confirm-action="ok" class="flex-1 py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold transition-colors">
            Ya, Lanjutkan
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    const card = overlay.firstElementChild;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      closeUiDialog(overlay);
      if (card) card.classList.add('scale-95', 'opacity-0');
      setTimeout(() => {
        overlay.remove();
        resolve(result);
      }, 150);
    };

    openUiDialog(overlay, {
      nested: true,
      labelledBy: titleId,
      initialFocus: '[data-confirm-action="cancel"]',
      onClose: () => {
        if (!settled) {
          settled = true;
          overlay.remove();
          resolve(false);
        }
      }
    });
    overlay.setAttribute('role', 'alertdialog');

    requestAnimationFrame(() => {
      if (card) card.classList.remove('scale-95', 'opacity-0');
    });

    overlay.querySelector('[data-confirm-action="cancel"]')?.addEventListener('click', () => finish(false));
    overlay.querySelector('[data-confirm-action="ok"]')?.addEventListener('click', () => finish(true));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish(false);
    });
  });
}

/**
 * Accessible form/copy prompt dialog (replaces native window.prompt)
 */
export function promptDialog({
  title = 'Masukkan Data',
  message = '',
  fields = [],
  confirmText = 'Simpan',
  cancelText = 'Batal',
  danger = false,
  hideCancel = false,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const uid = `prompt-dialog-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const titleId = `${uid}-title`;
    const overlay = document.createElement('div');
    overlay.id = uid;
    overlay.className = 'fixed inset-0 bg-black/60 backdrop-blur-sm z-[10050] flex items-center justify-center p-4';

    const fieldsHtml = fields.map((f, idx) => {
      const fid = `${uid}-f-${idx}`;
      const val = escapeHtml(f.value ?? '');
      const ph = escapeHtml(f.placeholder ?? '');
      const ro = f.readOnly ? 'readonly' : '';
      const req = f.required ? 'required' : '';
      const minAttr = f.minLength ? `minlength="${Number(f.minLength)}"` : '';
      const baseCls = 'w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)]';
      const control = f.type === 'textarea'
        ? `<textarea id="${fid}" name="${escapeHtml(f.name)}" rows="${Number(f.rows || 3)}" placeholder="${ph}" ${ro} ${req} ${minAttr} class="${baseCls}">${val}</textarea>`
        : `<input id="${fid}" type="${escapeHtml(f.type || 'text')}" name="${escapeHtml(f.name)}" value="${val}" placeholder="${ph}" ${ro} ${req} ${minAttr} class="${baseCls}">`;
      return `<div><label for="${fid}" class="block text-xs font-semibold text-slate-700 mb-1.5">${escapeHtml(f.label || f.name)}</label>${control}</div>`;
    }).join('');

    const okCls = danger
      ? 'bg-red-600 hover:bg-red-700 text-white'
      : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] text-white';

    overlay.innerHTML = `
      <form class="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl max-w-md w-full transform scale-95 opacity-0 transition-all duration-150 space-y-4">
        <div>
          <h3 id="${titleId}" class="text-lg font-bold text-slate-900">${escapeHtml(title)}</h3>
          ${message ? `<p class="text-sm text-slate-600 mt-1 whitespace-pre-line">${escapeHtml(message)}</p>` : ''}
        </div>
        <div class="space-y-3">${fieldsHtml}</div>
        <p data-prompt-error class="hidden text-xs font-medium text-red-600"></p>
        <div class="flex gap-3 pt-1">
          ${hideCancel ? '' : `<button type="button" data-prompt-cancel class="flex-1 py-2.5 px-4 bg-slate-100 text-slate-800 rounded-xl font-semibold hover:bg-slate-200 transition-colors">${escapeHtml(cancelText)}</button>`}
          <button type="submit" data-prompt-ok class="flex-1 py-2.5 px-4 ${okCls} rounded-xl font-semibold transition-colors">${escapeHtml(confirmText)}</button>
        </div>
      </form>
    `;

    document.body.appendChild(overlay);
    const form = overlay.firstElementChild;
    const errEl = overlay.querySelector('[data-prompt-error]');

    const finish = (result) => {
      if (settled) return;
      settled = true;
      closeUiDialog(overlay);
      if (form) form.classList.add('scale-95', 'opacity-0');
      setTimeout(() => {
        overlay.remove();
        resolve(result);
      }, 150);
    };

    openUiDialog(overlay, {
      nested: true,
      labelledBy: titleId,
      initialFocus: fields.length ? `#${uid}-f-0` : '[data-prompt-ok]',
      onClose: () => {
        if (!settled) {
          settled = true;
          overlay.remove();
          resolve(null);
        }
      }
    });

    requestAnimationFrame(() => {
      if (form) form.classList.remove('scale-95', 'opacity-0');
      const firstReadOnly = fields.findIndex(f => f.readOnly);
      if (firstReadOnly >= 0) {
        const el = overlay.querySelector(`#${uid}-f-${firstReadOnly}`);
        el?.select?.();
      }
    });

    overlay.querySelector('[data-prompt-cancel]')?.addEventListener('click', () => finish(null));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) finish(null);
    });
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = {};
      for (const f of fields) {
        const input = form.elements.namedItem(f.name);
        const v = String(input?.value ?? '').trim();
        if (f.required && !v) {
          if (errEl) { errEl.textContent = `${f.label || f.name} wajib diisi.`; errEl.classList.remove('hidden'); }
          input?.focus?.();
          return;
        }
        if (f.minLength && v.length < f.minLength) {
          if (errEl) { errEl.textContent = `${f.label || f.name} minimal ${f.minLength} karakter.`; errEl.classList.remove('hidden'); }
          input?.focus?.();
          return;
        }
        values[f.name] = v;
      }
      finish(values);
    });
  });
}

/**
 * Copy text to clipboard
 */
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Berhasil disalin ke clipboard', 'success');
    return true;
  } catch {
    showToast('Gagal menyalin ke clipboard', 'error');
    return false;
  }
}

/**
 * Format file size
 */
export function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Generate avatar initials
 */
export function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
}

/**
 * Generate avatar color from name
 */
export function getAvatarColor(name) {
  if (!name) return 'bg-gray-400';
  const colors = [
    'bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-pink-500',
    'bg-indigo-500', 'bg-teal-500', 'bg-orange-500', 'bg-cyan-500'
  ];
  const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return colors[hash % colors.length];
}

/**
 * Avatar component
 */
export function avatar(name, size = 'md', imageUrl = null) {
  const sizes = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-lg',
    xl: 'w-20 h-20 text-2xl'
  };

  const safeUrl = sanitizeSafeUrl(imageUrl);
  if (safeUrl) {
    return `<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(name)}" class="${sizes[size] || sizes.md} rounded-full object-cover" />`;
  }

  return `
    <div class="${sizes[size] || sizes.md} ${getAvatarColor(name)} rounded-full flex items-center justify-center text-white font-bold">
      ${escapeHtml(getInitials(name))}
    </div>
  `;
}

/**
 * Badge component
 */
export function badge(text, type = 'default') {
  const styles = {
    default: 'bg-[#f8f9fa] text-[#111111] border border-[#e4e4e7]',
    primary: 'bg-[#111111] text-white shadow-sm',
    success: 'bg-green-50 text-green-700 border border-green-200',
    warning: 'bg-[#faf5ef] text-[#c5a059] border border-[#e9ded0]',
    danger: 'bg-red-50 text-red-700 border border-red-200',
    info: 'bg-blue-50 text-blue-700 border border-blue-200'
  };

  return `<span class="inline-flex px-3 py-1 rounded-full text-[10px] font-semibold tracking-wider uppercase ${styles[type] || styles.default}">${escapeHtml(text)}</span>`;
}

/**
 * Module-level toast notification (used by admin modules)
 * moduleToast(section, message, type)
 */
export function moduleToast(section, message, type = 'info') {
  showToast(message, type);
}

/**
 * Get query parameters from URL
 */
export function getQueryParams() {
  const params = {};

  if (typeof window === 'undefined') return params;

  // Primary: path-based query string (?token=...)
  if (window.location.search) {
    const searchParams = new URLSearchParams(window.location.search);
    searchParams.forEach((value, key) => {
      if (key) params[key] = value;
    });
  }

  // Fallback: legacy hash query string (#/reset-password?token=...)
  const hash = window.location.hash || '';
  const queryStart = hash.indexOf('?');

  if (queryStart !== -1) {
    const queryString = hash.substring(queryStart + 1);
    const hashParams = new URLSearchParams(queryString);
    hashParams.forEach((value, key) => {
      if (key && !(key in params)) {
        params[key] = value;
      }
    });
  }

  return params;
}

/**
 * Populate AI Model <select> element dynamically from active providers API
 */
let cachedActiveAiProviders = null;

/**
 * Fetch list of active AI providers configured by administrator
 */
export async function getActiveAiProviders(forceRefresh = false) {
  if (!cachedActiveAiProviders || forceRefresh) {
    try {
      const res = await fetch('/api/ai-providers/active');
      const json = await res.json();
      if (json.success && json.data && json.data.length > 0) {
        cachedActiveAiProviders = json.data;
      }
    } catch (e) {
      console.warn('Failed to fetch active AI providers:', e);
    }
  }
  return cachedActiveAiProviders || [];
}

export async function populateAiModelSelect(selector, preferredDefault) {
  let el = typeof selector === 'string' ? document.querySelector(selector) : selector;
  if (!el && typeof selector === 'string') {
    el = document.getElementById(selector);
  }
  if (!el) return;

  try {
    const providers = await getActiveAiProviders();
    if (providers.length === 0) return;

    const currentVal = el.value || preferredDefault;
    const hasMatch = providers.some(p => p.slug === currentVal);
    const targetVal = hasMatch ? currentVal : providers[0].slug;

    el.innerHTML = providers.map((p) => {
      const isSelected = (p.slug === targetVal);
      return `<option value="${escapeHtml(p.slug)}" ${isSelected ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.model)})</option>`;
    }).join('');

    el.value = targetVal;
  } catch (e) {
    console.warn('Failed to load active AI providers, keeping fallback options:', e);
  }
}

/**
 * Get active academic year from application settings with fallback
 */
export function getActiveTahunAjaran(fallback = '2026/2027') {
  if (typeof window !== 'undefined' && window.state?.settings?.tahun_ajaran) {
    return window.state.settings.tahun_ajaran;
  }
  return fallback;
}

/**
 * Generate HTML <option> list for academic year select dropdowns,
 * dynamically centered around the active academic year configured in admin settings.
 */
export function renderTahunAjaranOptions(selectedVal) {
  const activeTa = getActiveTahunAjaran();
  const selected = selectedVal || activeTa;
  
  const match = String(activeTa).match(/^(\d{4})\/(\d{4})$/);
  const years = [];
  if (match) {
    const startYear = parseInt(match[1], 10);
    for (let y = startYear - 2; y <= startYear + 2; y++) {
      years.push(`${y}/${y + 1}`);
    }
  } else {
    years.push(activeTa);
    if (!years.includes('2025/2026')) years.push('2025/2026');
    if (!years.includes('2026/2027')) years.push('2026/2027');
    if (!years.includes('2027/2028')) years.push('2027/2028');
  }

  if (selected && !years.includes(selected)) {
    years.unshift(selected);
  }

  return years.map(ta => `
    <option value="${escapeHtml(ta)}" ${ta === selected ? 'selected' : ''}>${escapeHtml(ta)}</option>
  `).join('');
}

/**
 * Detect default class level (1-6) from user profile (mata_pelajaran, role_label, role, or explicit kelas)
 * Correctly parses Arabic numerals (1-6) and Roman numerals (I-VI).
 * Defaults to 5 if no class is specified.
 */
export function detectUserDefaultKelas(user) {
  if (!user) return 5;
  if (user.kelas) {
    const kNum = parseInt(String(user.kelas).replace(/\D/g, ''), 10);
    if (kNum >= 1 && kNum <= 6) return kNum;
  }
  if (user.jenjang_kelas) {
    const kNum = parseInt(String(user.jenjang_kelas).replace(/\D/g, ''), 10);
    if (kNum >= 1 && kNum <= 6) return kNum;
  }
  const str = `${user.mata_pelajaran || ''} ${user.role_label || ''} ${user.role || ''} ${user.jabatan || ''}`.trim();
  if (!str) return 5;

  // Direct check for "Guru Kelas X" or "Kelas X" pattern
  const explicitClass = str.match(/\b(?:guru\s+)?kelas\s*([1-6]|I|II|III|IV|V|VI)\b/i);
  if (explicitClass) {
    const val = explicitClass[1].toUpperCase();
    if (val === '1' || val === 'I') return 1;
    if (val === '2' || val === 'II') return 2;
    if (val === '3' || val === 'III') return 3;
    if (val === '4' || val === 'IV') return 4;
    if (val === '5' || val === 'V') return 5;
    if (val === '6' || val === 'VI') return 6;
  }

  // Check Roman numerals first
  if (/\b(VI|6)\b/i.test(str)) return 6;
  if (/\b(IV|4)\b/i.test(str)) return 4;
  if (/\b(V|5)\b/i.test(str)) return 5;
  if (/\b(III|3)\b/i.test(str)) return 3;
  if (/\b(II|2)\b/i.test(str)) return 2;
  if (/\b(I|1)\b/i.test(str)) return 1;

  // Check Arabic digits
  const match = str.match(/[1-6]/);
  if (match) return parseInt(match[0], 10);

  return 5;
}

/**
 * Detect default subject (mata pelajaran) for user based on role/mata_pelajaran and class level.
 * Crucial rule: Kelas 1 & 2 (Fase A) NEVER default to IPAS (IPAS only exists from Kelas 3).
 */
export function detectUserDefaultMapel(user, defaultKelas) {
  const k = defaultKelas || detectUserDefaultKelas(user);
  const str = `${user?.mata_pelajaran || ''} ${user?.role_label || ''}`.toLowerCase();

  if (/pai|agama|islam/i.test(str)) return 'Pendidikan Agama dan Budi Pekerti';
  if (/pjok|penjas|olahraga/i.test(str)) return 'Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)';
  if (/inggris|english/i.test(str)) return 'Bahasa Inggris';
  if (/sunda/i.test(str)) return 'B.Sunda';
  if (/seni/i.test(str)) return 'Seni Rupa';
  if (/pancasila|pkn/i.test(str)) return 'Pendidikan Pancasila';
  if (/matematika|mtk/i.test(str)) return 'Matematika';

  // For Kelas 1 and 2 (Fase A), Kurikulum Merdeka does NOT have IPAS!
  if (k <= 2) {
    return 'Bahasa Indonesia';
  }

  // For Kelas 3-6: default to Bahasa Indonesia or IPAS
  if (/ipa|ipas|sains/i.test(str)) {
    return 'Ilmu Pengetahuan Alam dan Sosial (IPAS)';
  }

  return 'Bahasa Indonesia';
}


