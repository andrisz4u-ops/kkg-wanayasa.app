import { api } from '../../api.js';
import { debounce, escapeHtml, formatDateTime, skeletonTable, sanitizeCsvCell, confirm } from '../../utils.js';
import { openAdminModal, setBusyButton } from './shared-state.js';

const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);
const getTableSpacing = () => window.getTableSpacing?.() || { td: 'px-6 py-4 text-sm', row: 'text-sm' };

let currentAuditLogs = [];

function getActionBadgeStyle(action) {
  const upper = String(action || '').toUpperCase();
  if (/DELETE|REJECT|ERROR|FAIL|CLEANUP|RESET/.test(upper)) {
    return 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300';
  }
  if (/CREATE|LOGIN|APPROVE|UPLOAD|REGISTER/.test(upper)) {
    return 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300';
  }
  if (/UPDATE|TOGGLE|CHANGE|EDIT|DUPLICATE/.test(upper)) {
    return 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300';
  }
  return 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200';
}

window.loadAuditLogs = async function (page = 1) {
  const body = document.getElementById('audit-log-body');
  const pagination = document.getElementById('log-pagination');
  if (!body || !pagination) return;
  const spacing = getTableSpacing();
  const safePage = Math.max(1, Number(page) || 1);

  body.innerHTML = skeletonTable(5, 5);

  try {
    const action = document.getElementById('log-filter-action')?.value || '';
    const entity_type = document.getElementById('log-filter-entity')?.value || '';
    const start_date = document.getElementById('log-filter-start')?.value || '';
    const end_date = document.getElementById('log-filter-end')?.value || '';
    const search = document.getElementById('log-filter-search')?.value || '';
    const limit = document.getElementById('log-filter-limit')?.value || '25';

    const params = new URLSearchParams({
      page: String(safePage),
      limit: String(limit),
    });
    if (action) params.set('action', action);
    if (entity_type) params.set('entity_type', entity_type);
    if (start_date) params.set('start_date', start_date);
    if (end_date) params.set('end_date', end_date);
    if (search) params.set('search', search);

    const res = await api(`/admin/logs?${params.toString()}`);
    const logs = res.data?.logs || [];
    const pageInfo = res.data?.pagination || {};
    currentAuditLogs = logs;

    if (logs.length === 0) {
      body.innerHTML = '<tr><td colspan="5" class="text-center py-8 text-slate-500">Tidak ada log aktivitas yang sesuai filter.</td></tr>';
      if (safePage > 1) {
        pagination.innerHTML = `
          <button onclick="loadAuditLogs(${safePage - 1})" class="btn btn-sm btn-secondary" aria-label="Halaman sebelumnya"><i class="fas fa-chevron-left"></i></button>
          <span class="text-sm self-center text-slate-600">Hal ${safePage}</span>
          <button disabled class="btn btn-sm btn-secondary opacity-50 cursor-not-allowed" aria-label="Halaman berikutnya"><i class="fas fa-chevron-right"></i></button>
        `;
      } else {
        pagination.innerHTML = '';
      }
      return;
    }

    body.innerHTML = logs.map((log, idx) => {
      const detailsText = typeof log.details === 'string' ? log.details : JSON.stringify(log.details || {});
      const badgeCls = getActionBadgeStyle(log.action);
      return `
      <tr class="odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors border-b border-slate-200/70 dark:border-slate-700/80 last:border-0 ${spacing.row}">
        <td class="${spacing.td} text-slate-600 dark:text-slate-300 whitespace-nowrap font-mono text-xs">${escapeHtml(formatDateTime(log.created_at))}</td>
        <td class="${spacing.td}">
          <div class="flex items-center gap-2">
            <div class="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-300 flex items-center justify-center text-xs shrink-0"><i class="fas fa-user"></i></div>
            <div class="min-w-0">
              <div class="font-medium text-slate-900 dark:text-slate-100 truncate">${escapeHtml(log.user_name || 'System')}</div>
              ${log.ip_address ? `<div class="text-[10px] text-slate-400 dark:text-slate-400 font-mono">${escapeHtml(log.ip_address)}</div>` : ''}
            </div>
          </div>
        </td>
        <td class="${spacing.td} text-center">
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeCls} uppercase tracking-wide whitespace-nowrap">${escapeHtml(log.action)}</span>
          ${log.entity_type ? `<div class="text-[10px] text-slate-400 dark:text-slate-400 mt-1 font-mono">${escapeHtml(log.entity_type)}${log.entity_id ? `#${escapeHtml(log.entity_id)}` : ''}</div>` : ''}
        </td>
        <td class="${spacing.td} text-slate-600 dark:text-slate-300">
          <div class="truncate max-w-xs font-mono text-xs bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-2 py-1 rounded border border-slate-200/70 dark:border-slate-700" title="${escapeHtml(detailsText)}">${escapeHtml(detailsText.substring(0, 80))}</div>
        </td>
        <td class="${spacing.td} text-center">
          <button type="button" onclick="inspectAuditLog(${idx})" class="px-2.5 py-1 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 border border-indigo-200 dark:border-indigo-800 transition-colors cursor-pointer">
            <i class="fas fa-eye mr-1"></i>Detail
          </button>
        </td>
      </tr>
      `;
    }).join('');

    const totalPages = Number(pageInfo.totalPages || 0);
    const totalCount = Number(pageInfo.total || logs.length);
    const hasPrev = Boolean(pageInfo.hasPrevPage) || safePage > 1;
    const hasNext = Boolean(pageInfo.hasNextPage);
    pagination.innerHTML = `
      <span class="text-xs text-slate-500 dark:text-slate-400 self-center mr-auto">Menampilkan ${logs.length} dari ${totalCount} log</span>
      <button onclick="loadAuditLogs(${safePage - 1})" ${hasPrev ? '' : 'disabled'} class="btn btn-sm btn-secondary ${hasPrev ? '' : 'opacity-50 cursor-not-allowed'}" aria-label="Halaman sebelumnya"><i class="fas fa-chevron-left"></i></button>
      <span class="text-sm self-center text-slate-600 dark:text-slate-300">Hal ${safePage}${totalPages > 0 ? ` / ${totalPages}` : ''}</span>
      <button onclick="loadAuditLogs(${safePage + 1})" ${hasNext ? '' : 'disabled'} class="btn btn-sm btn-secondary ${hasNext ? '' : 'opacity-50 cursor-not-allowed'}" aria-label="Halaman berikutnya"><i class="fas fa-chevron-right"></i></button>
    `;
  } catch (e) {
    body.innerHTML = `<tr><td colspan="5" class="text-center text-rose-600 py-4">${escapeHtml(e.message || 'Gagal memuat log')}</td></tr>`;
  }
};

window.inspectAuditLog = function (index) {
  const log = currentAuditLogs[Number(index)];
  if (!log) return;
  const metaEl = document.getElementById('audit-log-detail-meta');
  const jsonEl = document.getElementById('audit-log-detail-json');
  if (metaEl) {
    metaEl.innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <div class="text-slate-400 uppercase text-[10px] font-bold">Waktu</div>
          <div class="font-mono font-semibold text-slate-800 dark:text-slate-100 mt-0.5">${escapeHtml(formatDateTime(log.created_at))}</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <div class="text-slate-400 uppercase text-[10px] font-bold">Aktor</div>
          <div class="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">${escapeHtml(log.user_name || 'System')} ${log.user_email ? `<span class="text-slate-500 dark:text-slate-400 font-normal">(${escapeHtml(log.user_email)})</span>` : ''}</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <div class="text-slate-400 uppercase text-[10px] font-bold">Aksi &amp; Entitas</div>
          <div class="font-mono font-semibold text-slate-800 dark:text-slate-100 mt-0.5">${escapeHtml(log.action)}${log.entity_type ? ` · ${escapeHtml(log.entity_type)}#${escapeHtml(log.entity_id ?? '-')}` : ''}</div>
        </div>
        <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <div class="text-slate-400 uppercase text-[10px] font-bold">IP Address</div>
          <div class="font-mono text-slate-800 dark:text-slate-100 mt-0.5">${escapeHtml(log.ip_address || '-')}</div>
        </div>
      </div>
      ${log.user_agent ? `<div class="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"><div class="text-slate-400 uppercase text-[10px] font-bold">User Agent</div><div class="font-mono text-slate-600 dark:text-slate-300 break-all mt-0.5">${escapeHtml(log.user_agent)}</div></div>` : ''}
    `;
  }
  if (jsonEl) {
    jsonEl.textContent = JSON.stringify(log.details ?? {}, null, 2);
  }
  openAdminModal('audit-log-detail-modal');
};

export function buildAuditLogsCsv(logs) {
  const headers = ['id', 'created_at', 'user_name', 'user_email', 'action', 'entity_type', 'entity_id', 'ip_address', 'details'];
  return '\uFEFF' + [
    headers.map((h) => sanitizeCsvCell(h)).join(','),
    ...(logs || []).map((row) => headers.map((h) => {
      const val = h === 'details' ? JSON.stringify(row.details ?? {}) : (row[h] ?? '');
      return sanitizeCsvCell(val);
    }).join(','))
  ].join('\n');
}

window.exportAuditLogsCsv = function () {
  if (!currentAuditLogs.length) {
    moduleToast('Audit Log', 'Tidak ada data log untuk diekspor', 'warning');
    return;
  }
  const csv = buildAuditLogsCsv(currentAuditLogs);

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  moduleToast('Audit Log', 'Audit log berhasil diekspor ke CSV', 'success');
};

window.cleanupAuditLogs = async function () {
  const daysSelect = document.getElementById('log-cleanup-days');
  const days = Number(daysSelect?.value || 90);
  if (!await confirm(`Hapus permanen seluruh log audit yang lebih lama dari ${days} hari?\n\nDisarankan ekspor CSV terlebih dahulu sebelum membersihkan log.`)) {
    return;
  }
  const btn = document.getElementById('log-cleanup-btn');
  const restore = setBusyButton(btn, true, 'Membersihkan...');
  try {
    const res = await api('/admin/logs/cleanup', {
      method: 'POST',
      body: { days_to_keep: days }
    });
    moduleToast('Audit Log', res.message || 'Log lama berhasil dibersihkan', 'success');
    await Promise.all([window.loadAuditLogs(1), window.loadAuditStats()]);
  } catch (e) {
    moduleToast('Audit Log', e.message || 'Gagal membersihkan log lama', 'error');
  } finally {
    restore();
  }
};

window.debounceLogSearch = debounce(function () {
  window.loadAuditLogs(1);
}, 500);

window.loadAuditLogsActions = async function () {
  try {
    const res = await api('/admin/logs/actions');
    const s = document.getElementById('log-filter-action');
    if (s && Array.isArray(res.data)) {
      const prev = s.value;
      s.innerHTML = '<option value="">Semua Aksi</option>' + res.data.map(a => `<option value="${escapeHtml(a.value)}">${escapeHtml(a.label)}</option>`).join('');
      if (prev) s.value = prev;
    }
  } catch (e) {
    console.warn('Failed to load audit log actions:', e);
  }
};

window.loadAuditLogsEntities = async function () {
  try {
    const res = await api('/admin/logs/entities');
    const s = document.getElementById('log-filter-entity');
    if (s && Array.isArray(res.data)) {
      const prev = s.value;
      s.innerHTML = '<option value="">Semua Entitas</option>' + res.data.map(ent => `<option value="${escapeHtml(ent)}">${escapeHtml(ent)}</option>`).join('');
      if (prev) s.value = prev;
    }
  } catch (e) {
    console.warn('Failed to load audit log entities:', e);
  }
};

window.loadAuditStats = async function () {
  try {
    const res = await api('/admin/logs/stats');
    const container = document.getElementById('log-stats');
    if (container && res.data) {
      container.innerHTML = `
        <span><i class="fas fa-list mr-1"></i>Total: ${escapeHtml(res.data.total ?? 0)}</span>
        <span class="ml-2"><i class="fas fa-calendar-day mr-1"></i>Hari Ini: ${escapeHtml(res.data.today ?? 0)}</span>
        <span class="ml-2 hidden sm:inline"><i class="fas fa-calendar-week mr-1"></i>7 Hari: ${escapeHtml(res.data.thisWeek ?? 0)}</span>
      `;
    }
  } catch (e) {
    console.warn('Failed to load audit log stats:', e);
  }
};
