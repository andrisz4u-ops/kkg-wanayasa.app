import { state } from '../../state.js';
import { api } from '../../api.js';
import { debounce, escapeHtml, skeletonTable, parseDate, formatRelativeTime, formatDateTime, sanitizeCsvCell, confirm } from '../../utils.js';
import {
  adminUsersPagination,
  pendingApprovalState,
  usersSelectionState,
  isOperatorMode,
  openAdminModal,
  closeAdminModal,
  showUndoActionBar,
  setBusyButton,
} from './shared-state.js';

const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);
const getTableSpacing = () => window.getTableSpacing?.() || { td: 'px-6 py-4 text-sm', row: 'text-sm' };

let usersLoadSeq = 0;

// Load Users Data with Server-side Pagination & race-condition guard
window.loadAdminUsers = async function (page = 1) {
  const container = document.querySelector('#panel-users-tbody');
  if (!container) return;
  const seq = ++usersLoadSeq;

  // Show loading state
  container.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-slate-600"><i class="fas fa-spinner fa-spin mr-2"></i>Mengambil data pengguna...</td></tr>`;

  try {
    const searchInput = document.getElementById('user-search-input');
    const roleSelect = document.getElementById('user-role-filter');
    const statusSelect = document.getElementById('user-status-filter');

    const search = searchInput ? searchInput.value : '';
    const role = roleSelect ? roleSelect.value : '';
    const status = statusSelect ? statusSelect.value : '';

    const queryParams = new URLSearchParams({
      page: page.toString(),
      limit: adminUsersPagination.limit.toString()
    });

    if (search) queryParams.append('search', search);
    if (role) queryParams.append('role', role);
    if (status) queryParams.append('status', status);

    const res = await api(`/admin/users?${queryParams.toString()}`);
    if (seq !== usersLoadSeq) return; // Ignore stale out-of-order search response

    adminUsersPagination.users = res.data.users;
    Object.assign(adminUsersPagination, res.data.pagination, {
      users: res.data.users,
      search,
      role
    });
    usersSelectionState.selectedIds.clear();
    const checkAllUsers = document.getElementById('users-check-all');
    if (checkAllUsers) checkAllUsers.checked = false;

    renderAdminUsersTable();
    renderUsersPagination();
  } catch (e) {
    if (seq !== usersLoadSeq) return;
    usersSelectionState.selectedIds.clear();
    container.innerHTML = `<tr><td colspan="7" class="p-8 text-center text-red-600 bg-red-50 rounded-lg border border-red-200">
      <i class="fas fa-exclamation-circle mr-2"></i>Gagal memuat user: ${escapeHtml(e.message)}
      <button onclick="loadAdminUsers(${page})" class="ml-2 underline hover:text-red-700">Coba lagi</button>
    </td></tr>`;
    updateUsersSelectionUI();
  }
}

// Filter Users (triggers reload with new filters)
window.filterAdminUsers = debounce(function () {
  loadAdminUsers(1); // Reset to page 1 when filtering
}, 500);

// Render Users Pagination Controls
function renderUsersPagination() {
  const container = document.getElementById('users-pagination');
  if (!container) return;

  const { page, totalPages, total } = adminUsersPagination;

  if (totalPages <= 1) {
    container.innerHTML = `<div class="text-sm text-slate-500">Total: ${total} user</div>`;
    return;
  }

  let pages = [];

  // Always show first page
  pages.push(1);

  // Show pages around current
  for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i++) {
    if (i > pages[pages.length - 1] + 1) {
      pages.push('...');
    }
    pages.push(i);
  }

  // Always show last page
  if (totalPages > 1) {
    if (pages[pages.length - 1] < totalPages - 1) {
      pages.push('...');
    }
    if (pages[pages.length - 1] !== totalPages) {
      pages.push(totalPages);
    }
  }

  container.innerHTML = `
    <div class="flex items-center justify-between">
      <div class="text-sm text-slate-500">
        Halaman ${page} dari ${totalPages} (Total: ${total} user)
      </div>
      <div class="flex gap-1">
        <button 
          type="button" aria-label="Halaman sebelumnya" onclick="loadAdminUsers(${page - 1})" 
          ${page <= 1 ? 'disabled' : ''}
          class="px-3 py-1 rounded-lg border border-slate-200/70 text-sm ${page <= 1 ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-50 backdrop-blur-xl'}"
        >
          <i class="fas fa-chevron-left"></i>
        </button>
        ${pages.map(p => {
    if (p === '...') {
      return `<span class="px-3 py-1 text-sm text-slate-500">...</span>`;
    }
    return `<button 
            onclick="loadAdminUsers(${p})"
            class="px-3 py-1 rounded-lg text-sm ${p === page ? 'bg-primary-600 text-white font-semibold' : 'border border-slate-200/70 hover:bg-slate-50 backdrop-blur-xl'}"
          >${p}</button>`;
  }).join('')}
        <button 
          type="button" aria-label="Halaman berikutnya" onclick="loadAdminUsers(${page + 1})" 
          ${page >= totalPages ? 'disabled' : ''}
          class="px-3 py-1 rounded-lg border border-slate-200/70 text-sm ${page >= totalPages ? 'opacity-50 cursor-not-allowed' : 'hover:bg-slate-50 backdrop-blur-xl'}"
        >
          <i class="fas fa-chevron-right"></i>
        </button>
      </div>
    </div>
  `;
}

const USER_ROLE_META = {
  super_admin: { label: 'Super Admin', cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800', icon: 'fa-crown' },
  admin: { label: 'Admin', cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800', icon: 'fa-crown' },
  operator: { label: 'Operator', cls: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800', icon: 'fa-user-gear' },
  ketua_kkg: { label: 'Ketua KKG', cls: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800', icon: 'fa-user-graduate' },
  pengawas: { label: 'Pengawas Pembina', cls: 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800', icon: 'fa-stamp' },
  kepala_sekolah: { label: 'Kepala Sekolah', cls: 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800', icon: 'fa-school' },
  user: { label: 'User / Guru', cls: 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700', icon: '' },
};

const ROLE_ORDER = ['user', 'kepala_sekolah', 'operator', 'ketua_kkg', 'pengawas', 'admin', 'super_admin'];

export function syncUserRoleDropdownOptions(selectEl, targetCurrentRole = '') {
  if (!selectEl) return;
  const actorRole = getEffectiveUserRole(state.user);
  const canAssignSuperAdmin = actorRole === 'super_admin';
  const keepSuperAdmin = canAssignSuperAdmin || targetCurrentRole === 'super_admin';
  const prevValue = targetCurrentRole || selectEl.value || 'user';

  const allowedRoles = ROLE_ORDER.filter((r) => r !== 'super_admin' || keepSuperAdmin);
  selectEl.innerHTML = allowedRoles.map((r) => {
    const label = USER_ROLE_META[r]?.label || r;
    const disabledAttr = (r === 'super_admin' && !canAssignSuperAdmin) ? ' disabled' : '';
    return `<option value="${escapeHtml(r)}"${disabledAttr}>${escapeHtml(label)}</option>`;
  }).join('');

  if (prevValue && !allowedRoles.includes(prevValue)) {
    const opt = document.createElement('option');
    opt.value = prevValue;
    opt.textContent = USER_ROLE_META[prevValue]?.label || prevValue.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    opt.dataset.dynamicRole = 'true';
    selectEl.appendChild(opt);
  }
  selectEl.value = prevValue;
  selectEl.disabled = (targetCurrentRole === 'super_admin' && !canAssignSuperAdmin);
}

function getEffectiveUserRole(u) {
  return String(u?.role_label || u?.role_extended || u?.role || 'user').toLowerCase();
}

function renderUserRoleBadge(u) {
  const roleKey = getEffectiveUserRole(u);
  const meta = USER_ROLE_META[roleKey] || {
    label: roleKey.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    cls: 'bg-slate-50 text-slate-700 border-slate-200',
    icon: '',
  };
  const iconHtml = meta.icon ? `<i class="fas ${meta.icon} text-[10px] mr-1"></i>` : '';
  return `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${meta.cls}">${iconHtml}${escapeHtml(meta.label)}</span>`;
}

// Render Users Table
function renderAdminUsersTable() {
  const container = document.querySelector('#panel-users-tbody');
  if (!container) return;
  const spacing = getTableSpacing();
  const canManageUsers = !isOperatorMode();

  const users = adminUsersPagination.users;

  if (users.length === 0) {
    usersSelectionState.selectedIds.clear();
    container.innerHTML = `
      <tr>
        <td colspan="7" class="py-12 text-center">
          <div class="flex flex-col items-center justify-center text-slate-500">
            ${!adminUsersPagination.search && !adminUsersPagination.role && !(document.getElementById('user-status-filter')?.value)
        ? `<i class="fas fa-users-slash text-4xl mb-3 opacity-50"></i><p>Belum ada data pengguna.</p>`
        : `<i class="fas fa-search text-4xl mb-3 opacity-50"></i><p>Tidak ditemukan user sesuai filter${adminUsersPagination.search ? ` "${escapeHtml(adminUsersPagination.search)}"` : ''}.</p>`
      }
          </div>
        </td>
      </tr>`;
    updateUsersSelectionUI();
    return;
  }

  container.innerHTML = users.map(u => {
    const parsedLogin = parseDate(u.last_login_at);
    const isRecent = parsedLogin && (Date.now() - parsedLogin.getTime() < 48 * 3600 * 1000);
    const lastLoginHtml = u.last_login_at ? `
      <div class="flex items-center gap-2" title="Waktu Login: ${escapeHtml(formatDateTime(u.last_login_at))}">
        <span class="w-2 h-2 rounded-full shrink-0 ${isRecent ? 'bg-emerald-500 animate-pulse ring-4 ring-emerald-500/20' : 'bg-slate-300 dark:bg-slate-600'}"></span>
        <div>
          <p class="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight">${escapeHtml(formatRelativeTime(u.last_login_at))}</p>
          <p class="text-[10px] text-slate-400 dark:text-slate-400 font-mono">${escapeHtml(formatDateTime(u.last_login_at))}</p>
        </div>
      </div>
    ` : `
      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700">
        <i class="fas fa-clock-rotate-left text-[10px] opacity-60"></i> Belum login
      </span>
    `;

    const initialChar = escapeHtml((u.nama || '?').trim().charAt(0).toUpperCase() || '?');
    const effectiveRole = getEffectiveUserRole(u);
    return `
      <tr tabindex="0" class="border-t border-slate-200/70 dark:border-slate-700 odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/60 hover:bg-slate-100/70 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 transition-colors group ${spacing.row}">
        <td class="px-4 py-3 text-center"><input type="checkbox" onchange="toggleUserRowSelection('${Number(u.id)}', this.checked)"></td>
        <td class="${spacing.td}">
           <div class="flex items-center gap-3 relative">
              <div class="w-8 h-8 rounded-full bg-primary-100 dark:bg-slate-700 text-primary-700 dark:text-slate-100 flex items-center justify-center font-bold text-xs ring-2 ring-white dark:ring-slate-800 shrink-0">
                  ${initialChar}
              </div>
              <div class="relative">
                  <p class="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-1.5">${escapeHtml(u.nama)}${u.is_approved === 0 ? '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/70 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800">Pending</span>' : ''}</p>
                  <p class="text-[10px] text-white group-hover:block hidden absolute left-0 -top-7 bg-slate-900 dark:bg-slate-700 px-2 py-0.5 rounded shadow-lg z-50 whitespace-nowrap pointer-events-none">ID: ${Number(u.id)}</p>
              </div>
           </div>
        </td>
        <td class="${spacing.td} text-slate-600 dark:text-slate-300 font-mono text-xs">${escapeHtml(u.email)}</td>
        <td class="${spacing.td} text-slate-600 dark:text-slate-300">
          ${u.sekolah ? `<span class="flex items-center gap-1.5"><i class="fas fa-building text-slate-500 dark:text-slate-400 text-xs"></i>${escapeHtml(u.sekolah)}</span>` : '<span class="text-slate-500 dark:text-slate-400 italic">-</span>'}
        </td>
        <td class="${spacing.td}">
          ${lastLoginHtml}
        </td>
        <td class="${spacing.td} text-center">
            ${renderUserRoleBadge(u)}
        </td>
        <td class="${spacing.td} text-center">
          ${canManageUsers ? `
          <div class="flex items-center justify-center gap-1 opacity-100 md:opacity-70 md:group-hover:opacity-100 transition-opacity">
            <button type="button" onclick="editUserById(${Number(u.id)})" class="p-2 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors" title="Edit User" aria-label="Edit pengguna">
              <i class="fas fa-pen"></i>
            </button>
            <button type="button" onclick="resetUserPassword(${Number(u.id)})" class="p-2 rounded-lg text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/60 transition-colors" title="Reset Password" aria-label="Reset password pengguna">
              <i class="fas fa-key"></i>
            </button>
            ${(effectiveRole !== 'admin' && effectiveRole !== 'super_admin') || u.id !== state.user?.id ? `
            <button type="button" onclick="deleteUser(${Number(u.id)})" class="p-2 rounded-lg text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/60 transition-colors" title="Hapus User" aria-label="Hapus pengguna">
              <i class="fas fa-trash-alt"></i>
            </button>` : ''}
          </div>
          ` : '<span class="text-xs text-slate-500 dark:text-slate-400">Operator mode</span>'}
        </td>
      </tr>
    `;
  }).join('');

  updateUsersSelectionUI();
}

function updateUsersSelectionUI() {
  const toolbar = document.getElementById('users-selection-toolbar');
  const countLabel = document.getElementById('users-selected-count');
  const selectedCount = usersSelectionState.selectedIds.size;
  if (toolbar) toolbar.classList.toggle('hidden', selectedCount === 0);
  if (countLabel) countLabel.textContent = `${selectedCount} pengguna terpilih`;
}

window.toggleUserRowSelection = function (id, checked) {
  if (checked) usersSelectionState.selectedIds.add(String(id));
  else usersSelectionState.selectedIds.delete(String(id));
  updateUsersSelectionUI();
}

window.toggleAllUserRows = function (checked) {
  const checkboxes = document.querySelectorAll('#panel-users-tbody input[type="checkbox"]');
  usersSelectionState.selectedIds.clear();
  checkboxes.forEach((cb, index) => {
    cb.checked = checked;
    const user = adminUsersPagination.users[index];
    if (checked && user) usersSelectionState.selectedIds.add(String(user.id));
  });
  updateUsersSelectionUI();
}

window.exportSelectedUsersCsv = function () {
  const selected = adminUsersPagination.users.filter((u) => usersSelectionState.selectedIds.has(String(u.id)));
  if (!selected.length) {
    moduleToast('Users', 'Pilih minimal satu pengguna untuk diekspor', 'warning');
    return;
  }
  const headers = ['id', 'nama', 'email', 'nip', 'sekolah', 'role', 'is_approved', 'last_login_at'];
  const csv = '\uFEFF' + [
    headers.join(','),
    ...selected.map((row) => headers.map((h) => sanitizeCsvCell(row[h] ?? '')).join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `users-terpilih-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  moduleToast('Users', `${selected.length} pengguna berhasil diekspor ke CSV`, 'success');
}

window.loadPendingApprovals = async function () {
  const tbody = document.getElementById('pending-users-tbody');
  if (!tbody) return;

  tbody.innerHTML = '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-500"><i class="fas fa-spinner fa-spin mr-2"></i>Memuat antrean persetujuan...</td></tr>';

  try {
    const res = await api('/admin/users/pending');
    pendingApprovalState.items = res.data || [];
    pendingApprovalState.selectedIds.clear();
    const checkAllPending = document.getElementById('pending-check-all');
    if (checkAllPending) checkAllPending.checked = false;
    renderPendingApprovalsTable();
  } catch (e) {
    tbody.innerHTML = `<tr><td colspan="6" class="px-4 py-8 text-center">
      <div class="inline-flex flex-col items-center gap-2 text-rose-600">
        <i class="fas fa-triangle-exclamation text-lg"></i>
        <p class="text-sm">${escapeHtml(e.message || 'Gagal memuat approval queue')}</p>
        <button onclick="loadPendingApprovals()" class="text-xs px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100">Coba Lagi</button>
      </div>
    </td></tr>`;
    updatePendingSelectionUI();
  }
}

window.filterPendingApprovals = function () {
  renderPendingApprovalsTable();
};

function renderPendingApprovalsTable() {
  const tbody = document.getElementById('pending-users-tbody');
  const selectAll = document.getElementById('pending-check-all');
  if (!tbody) return;

  const q = (document.getElementById('pending-search-input')?.value || '').trim().toLowerCase();
  const items = q
    ? pendingApprovalState.items.filter((u) =>
        [u.nama, u.email, u.nip, u.sekolah].some((f) => String(f || '').toLowerCase().includes(q))
      )
    : pendingApprovalState.items;
  const visibleIds = new Set(items.map((u) => String(u.id)));
  for (const selectedId of Array.from(pendingApprovalState.selectedIds)) {
    if (!visibleIds.has(selectedId)) pendingApprovalState.selectedIds.delete(selectedId);
  }
  if (selectAll) {
    selectAll.checked = items.length > 0 && items.every((u) => pendingApprovalState.selectedIds.has(String(u.id)));
  }

  if (!items.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="px-4 py-6 text-center text-slate-500">Tidak ada pengguna menunggu persetujuan.</td></tr>';
    updatePendingSelectionUI();
    return;
  }

  tbody.innerHTML = items.map((u) => `
    <tr tabindex="0" class="border-b border-slate-200/70 dark:border-slate-700 odd:bg-white even:bg-slate-50/70 dark:odd:bg-slate-900 dark:even:bg-slate-800/60 hover:bg-slate-100/70 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400">
      <td class="px-4 py-3 text-center">
        <input type="checkbox" data-user-id="${Number(u.id)}" ${pendingApprovalState.selectedIds.has(String(u.id)) ? 'checked' : ''} onchange="togglePendingUserSelection('${Number(u.id)}', this.checked)">
      </td>
      <td class="px-4 py-3">
        <div class="font-medium text-slate-900 dark:text-slate-100">${escapeHtml(u.nama || '-')}</div>
        ${u.nip ? `<div class="text-[11px] font-mono text-slate-500 dark:text-slate-400">NIP. ${escapeHtml(u.nip)}</div>` : ''}
      </td>
      <td class="px-4 py-3 text-slate-600 dark:text-slate-300 text-xs font-mono">${escapeHtml(u.email || '-')}</td>
      <td class="px-4 py-3 text-slate-600 dark:text-slate-300">${escapeHtml(u.sekolah || '-')}</td>
      <td class="px-4 py-3 text-slate-500 dark:text-slate-400 text-xs whitespace-nowrap">${u.created_at ? escapeHtml(formatDateTime(u.created_at)) : '-'}</td>
      <td class="px-4 py-3">
        <div class="flex items-center justify-center gap-1.5">
          <button type="button" onclick="approvePendingUser(${Number(u.id)})" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 cursor-pointer">Setujui</button>
          <button type="button" onclick="rejectPendingUser(${Number(u.id)})" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/70 cursor-pointer">Tolak</button>
        </div>
      </td>
    </tr>
  `).join('');

  updatePendingSelectionUI();
}

function updatePendingSelectionUI() {
  const toolbar = document.getElementById('pending-selection-toolbar');
  const countLabel = document.getElementById('pending-selected-count');
  const selectedCount = pendingApprovalState.selectedIds.size;
  if (toolbar) toolbar.classList.toggle('hidden', selectedCount === 0);
  if (countLabel) countLabel.textContent = `${selectedCount} user terpilih`;
}

window.togglePendingUserSelection = function (id, checked) {
  if (checked) pendingApprovalState.selectedIds.add(String(id));
  else pendingApprovalState.selectedIds.delete(String(id));
  updatePendingSelectionUI();
}

window.toggleAllPendingUsers = function (checked) {
  const checkboxes = document.querySelectorAll('#pending-users-tbody input[type="checkbox"][data-user-id]');
  pendingApprovalState.selectedIds.clear();

  checkboxes.forEach((cb) => {
    cb.checked = checked;
    const uid = cb.dataset.userId;
    if (checked && uid) pendingApprovalState.selectedIds.add(String(uid));
  });

  updatePendingSelectionUI();
}

window.bulkApprovePendingUsers = async function () {
  const ids = Array.from(pendingApprovalState.selectedIds)
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));

  if (!ids.length) {
    moduleToast('Approval', 'Pilih minimal satu pengguna untuk disetujui', 'warning');
    return;
  }

  const btn = document.getElementById('bulk-approve-btn');
  const restoreBtn = setBusyButton(btn, true, 'Menyetujui...');

  try {
    const res = await api('/admin/users/bulk-approve', {
      method: 'POST',
      body: { user_ids: ids }
    });

    const approvedCount = res?.data?.approved ?? ids.length;
    moduleToast('Approval', `${approvedCount} pengguna berhasil disetujui`, 'success');
    await Promise.all([loadPendingApprovals(), loadAdminUsers(adminUsersPagination.page || 1), loadAdminDashboard(true)]);
  } catch (e) {
    moduleToast('Approval', e.message || 'Gagal melakukan persetujuan massal', 'error');
  } finally {
    restoreBtn();
  }
}

window.bulkRejectPendingUsers = async function () {
  const ids = Array.from(pendingApprovalState.selectedIds)
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id));

  if (!ids.length) {
    moduleToast('Approval', 'Pilih minimal satu pengguna untuk ditolak', 'warning');
    return;
  }

  const reasonInput = document.getElementById('bulk-reject-reason');
  const reason = reasonInput?.value?.trim() || '';

  const confirmed = await confirm(
    `Tolak dan hapus permanen ${ids.length} pendaftar yang terpilih?${reason ? `\nAlasan: ${reason}` : ''}\n\nTindakan ini menghapus data pendaftaran akun yang belum disetujui.`,
    'Konfirmasi Penolakan Massal'
  );
  if (!confirmed) return;

  showUndoActionBar(
    `${ids.length} penolakan user dijadwalkan (5 detik).`,
    async () => {
      const btn = document.getElementById('bulk-reject-btn');
      const restoreBtn = setBusyButton(btn, true, 'Menolak...');
      try {
        const res = await api('/admin/users/bulk-reject', {
          method: 'POST',
          body: { user_ids: ids, reason }
        });
        const count = res?.data?.rejected ?? ids.length;
        moduleToast('Approval', `${count} pendaftar berhasil ditolak`, 'success');
        if (reasonInput) reasonInput.value = '';
        await Promise.all([loadPendingApprovals(), loadAdminUsers(adminUsersPagination.page || 1), loadAdminDashboard(true)]);
      } catch (e) {
        moduleToast('Approval', e.message || 'Gagal melakukan penolakan massal', 'error');
      } finally {
        restoreBtn();
      }
    },
    () => moduleToast('Approval', 'Aksi penolakan massal dibatalkan', 'info')
  );
}

window.exportPendingApprovalsCsv = function () {
  const rows = pendingApprovalState.items || [];
  if (!rows.length) {
    moduleToast('Approval', 'Tidak ada data pending untuk diekspor', 'warning');
    return;
  }

  const headers = ['id', 'nama', 'email', 'nip', 'sekolah', 'role', 'created_at'];
  const csv = '\uFEFF' + [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => sanitizeCsvCell(row[h] ?? '')).join(','))
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `approval-queue-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  moduleToast('Approval', 'CSV approval queue berhasil diekspor', 'success');
}

window.approvePendingUser = async function (id) {
  try {
    await api(`/admin/users/${id}/approve`, { method: 'POST' });
    moduleToast('Approval', 'Pengguna berhasil disetujui', 'success');
    await Promise.all([loadPendingApprovals(), loadAdminUsers(adminUsersPagination.page || 1), loadAdminDashboard(true)]);
  } catch (e) {
    moduleToast('Approval', e.message || 'Gagal menyetujui pengguna', 'error');
  }
}

window.rejectPendingUser = async function (id, name = '') {
  const resolvedName = name || pendingApprovalState.items.find((u) => String(u.id) === String(id))?.nama || '';
  const modal = document.getElementById('reject-user-modal');
  if (modal && typeof window.openRejectUserModal === 'function') {
    window.openRejectUserModal(id, resolvedName);
    return;
  }
  const confirmed = await confirm(
    `Tolak dan hapus permanen pendaftaran "${resolvedName || '#' + id}"?`,
    'Konfirmasi Tolak Pendaftaran'
  );
  if (!confirmed) return;
  showUndoActionBar(
    `Penolakan user "${resolvedName || '#' + id}" dijadwalkan (5 detik).`,
    async () => {
      try {
        await api(`/admin/users/${id}/reject`, { method: 'POST', body: { reason: '' } });
        moduleToast('Approval', 'Pengguna berhasil ditolak', 'success');
        await Promise.all([loadPendingApprovals(), loadAdminUsers(adminUsersPagination.page || 1), loadAdminDashboard(true)]);
      } catch (e2) {
        moduleToast('Approval', e2.message || 'Gagal menolak pengguna', 'error');
      }
    },
    () => moduleToast('Approval', 'Aksi penolakan dibatalkan', 'info')
  );
}

// Enforce explicit destructive confirmation dialog when submitting the Reject User modal
window.submitRejectUser = async function (e) {
  e.preventDefault();
  const userId = document.getElementById('reject-user-id')?.value;
  const reason = document.getElementById('reject-user-reason')?.value?.trim() || '';
  const subtitle = document.getElementById('reject-user-modal-subtitle')?.textContent || '';
  const targetLabel = subtitle.replace(/^Pengguna:\s*/i, '').trim() || `#${userId}`;

  const confirmed = await confirm(
    `Yakin menolak dan menghapus permanen pendaftaran ${targetLabel}?${reason ? `\nAlasan: ${reason}` : ''}`,
    'Konfirmasi Penolakan User'
  );
  if (!confirmed) return;

  if (typeof window.closeRejectUserModal === 'function') {
    window.closeRejectUserModal();
  } else {
    closeAdminModal('reject-user-modal');
  }

  showUndoActionBar(
    `Penolakan user "${targetLabel}" dijadwalkan (5 detik).`,
    async () => {
      try {
        await api(`/admin/users/${userId}/reject`, { method: 'POST', body: { reason } });
        moduleToast('Approval', 'Pengguna berhasil ditolak', 'success');
        await Promise.all([loadPendingApprovals(), loadAdminUsers(adminUsersPagination.page || 1), loadAdminDashboard(true)]);
      } catch (e2) {
        moduleToast('Approval', e2.message || 'Gagal menolak pengguna', 'error');
      }
    },
    () => moduleToast('Approval', 'Aksi penolakan dibatalkan', 'info')
  );
}

window.editUserById = function (id) {
  const user = adminUsersPagination.users.find((u) => String(u.id) === String(id));
  if (!user) {
    moduleToast('Users', 'Data pengguna tidak ditemukan', 'error');
    return;
  }
  return window.editUser(user);
}



window.showAddUserModal = function () {
  const modal = document.getElementById('add-user-modal');
  openAdminModal('add-user-modal', 'input[name="nama"]');
  const roleSelect = modal?.querySelector('select[name="role"]');
  if (roleSelect) syncUserRoleDropdownOptions(roleSelect, 'user');
  const select = modal?.querySelector('select[name="sekolah"]');
  if (select) populateSekolahSelect(select);
  validateUserForm('add');
}

// Helper: Populate School Select
async function populateSekolahSelect(selectEl, selectedValue = '') {
  let schools = [];
  try {
    const res = await api('/sekolah');
    if (res.data && res.data.length > 0) {
      schools = res.data;
    } else if (window.state?.sekolahList && window.state.sekolahList.length > 0) {
      schools = window.state.sekolahList;
    }
  } catch (e) {
    if (window.state?.sekolahList && window.state.sekolahList.length > 0) {
      schools = window.state.sekolahList;
    }
  }

  const normalizedSelected = String(selectedValue || '').trim().toLowerCase();
  const matchedSchool = normalizedSelected
    ? schools.find(s => String(s.nama || '').trim().toLowerCase() === normalizedSelected)
    : null;
  const extraOption = (selectedValue && !matchedSchool)
    ? `<option value="${escapeHtml(selectedValue)}" selected>${escapeHtml(selectedValue)} (Tidak di master)</option>`
    : '';
  selectEl.innerHTML = '<option value="">-- Pilih Sekolah --</option>' +
    extraOption +
    schools.map(s => {
      let label = escapeHtml(s.nama);
      if (s.is_sekretariat) label += ' (Sekretariat)';
      if (s.tipe === 'swasta') label += ' (Swasta)';
      const isSelected = matchedSchool && String(s.nama || '').trim().toLowerCase() === normalizedSelected;
      return `<option value="${escapeHtml(s.nama)}" ${isSelected ? 'selected' : ''}>${label}</option>`;
    }).join('');
}

window.saveNewUser = async function (e) {
  e.preventDefault();
  const form = e.target;
  const submitBtn = document.getElementById('add-user-submit');

  const nama = form.nama?.value;
  const email = form.email?.value;
  const password = form.password?.value;

  // Basic validation
  if (!nama || !email || !password) {
    moduleToast('Users', 'Harap isi semua field wajib', 'warning');
    return;
  }

  const restoreBtn = setBusyButton(submitBtn, true, 'Menyimpan...');

  try {
    const sekolah = form.sekolah?.value || '';
    const role = form.role?.value || 'user';

    await api('/admin/users', {
      method: 'POST',
      body: { nama, email, password, role, sekolah }
    });

    moduleToast('Users', 'Pengguna berhasil dibuat', 'success');
    closeAdminModal('add-user-modal');
    form.reset();
    await Promise.all([loadAdminUsers(), loadPendingApprovals(), loadAdminDashboard(true)]);
  } catch (e) {
    console.error('Error in saveNewUser:', e);
    moduleToast('Users', e.message || 'Gagal membuat pengguna', 'error');
  } finally {
    restoreBtn();
  }
}

window.editUser = async function (user) {
  try {
    const modal = document.getElementById('edit-user-modal');
    openAdminModal('edit-user-modal', 'input[name="nama"]');
    const form = modal.querySelector('form');

    // Fill data
    if (form.id) form.id.value = user.id;
    if (form.nama) form.nama.value = user.nama || '';
    if (form.email) form.email.value = user.email || '';
    if (form.nip) form.nip.value = user.nip || '';
    if (form.role) {
      const targetRole = getEffectiveUserRole(user);
      syncUserRoleDropdownOptions(form.role, targetRole);
    }

    // Load sekolah options
    const sekolahSelect = form.querySelector('select[name="sekolah"]');
    if (sekolahSelect) {
      await populateSekolahSelect(sekolahSelect, user.sekolah);
    }
    validateUserForm('edit');
  } catch (e) {
    console.error('Error opening edit user modal:', e);
    moduleToast('Users', 'Gagal memuat form edit pengguna', 'error');
  }
}

window.saveUser = async function (e) {
  e.preventDefault();
  const form = e.target;
  const submitBtn = document.getElementById('edit-user-submit');
  const restoreBtn = setBusyButton(submitBtn, true, 'Menyimpan...');

  try {
    const id = form.id?.value;
    const nama = form.nama?.value;
    const email = form.email?.value;
    const nip = form.nip?.value || null;
    const sekolah = form.sekolah?.value;
    const role = form.role?.value;

    await api(`/admin/users/${id}`, {
      method: 'PUT',
      body: { nama, email, nip, sekolah, role }
    });

    moduleToast('Users', 'Pengguna berhasil diperbarui', 'success');
    closeAdminModal('edit-user-modal');
    await Promise.all([loadAdminUsers(adminUsersPagination.page || 1), loadPendingApprovals(), loadAdminDashboard(true)]);
  } catch (e) {
    console.error('Error saving user:', e);
    moduleToast('Users', e.message || 'Gagal memperbarui pengguna', 'error');
  } finally {
    restoreBtn();
  }
}

window.deleteUser = async function (id) {
  const target = adminUsersPagination.users.find((u) => String(u.id) === String(id));
  const label = target?.nama ? `"${target.nama}" (${target.email})` : `#${id}`;
  if (!await confirm(`Nonaktifkan pengguna ${label}? Sesi aktif akan dicabut, namun riwayat dokumen tetap aman.`)) return;
  try {
    await api(`/admin/users/${id}`, { method: 'DELETE' });
    moduleToast('Users', 'Pengguna berhasil dinonaktifkan', 'success');
    const nextPage = adminUsersPagination.users.length <= 1 && (adminUsersPagination.page || 1) > 1
      ? adminUsersPagination.page - 1
      : (adminUsersPagination.page || 1);
    await Promise.all([loadAdminUsers(nextPage), loadPendingApprovals(), loadAdminDashboard(true)]);
  } catch (e) {
    moduleToast('Users', e.message || 'Gagal menonaktifkan pengguna', 'error');
  }
}

window.resetUserPassword = async function (userId) {
  openResetPasswordModal(userId);
}


// [Sekolah Functions]

