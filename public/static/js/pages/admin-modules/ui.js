import { state } from '../../state.js';
import { syncAdminContext } from '../../layouts/admin.js';
import { updateAdminPanelLocation } from '../../router.js';
import { api } from '../../api.js';
import { debounce, escapeHtml } from '../../utils.js';
import {
  adminUsersPagination,
  pendingApprovalState,
  usersSelectionState,
  sekolahSelectionState,
  dashboardRefreshInterval, setDashboardRefreshInterval,
  dashboardPeriodDays, setDashboardPeriodDays,
  dashboardTrendPeriod, setDashboardTrendPeriod,
  dashboardActivityDays, setDashboardActivityDays,
  adminTableDensity, setAdminTableDensityValue,
  slaPendingThreshold, setSlaPendingThresholdValue,
  adminPanelMode, setAdminPanelModeValue,
  isOperatorMode,
  openAdminModal,
  closeAdminModal,
  getActiveAdminModalId,
  showUndoActionBar,
  setBusyButton,
} from './shared-state.js';

const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);

// ============================================
// Approval shortcut flag (ui.js-local)
// ============================================
let approvalShortcutBound = false;

// ============================================
// Table Spacing
// ============================================

window.getTableSpacing = function getTableSpacing() {
  return adminTableDensity === 'compact'
    ? { td: 'px-4 py-2.5 text-xs', row: 'text-xs' }
    : { td: 'px-6 py-4 text-sm', row: 'text-sm' };
}

// ============================================
// Dashboard Control Sync
// ============================================

function setControlButtonState(activeId, ids) {
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === activeId) {
      el.classList.add('bg-indigo-600', 'text-white', 'border-indigo-600');
      el.classList.remove('bg-slate-50', 'bg-white/95', 'backdrop-blur-xl', 'text-slate-600', 'text-slate-900', 'border-slate-200/70');
    } else {
      el.classList.remove('bg-indigo-600', 'bg-primary-600', 'text-white', 'border-indigo-600', 'border-primary-600');
      el.classList.add('bg-white', 'text-slate-600', 'border-slate-200/70');
    }
  });
}

function syncDashboardControlState() {
  setControlButtonState(`dash-period-${dashboardPeriodDays}`, ['dash-period-7', 'dash-period-30', 'dash-period-90']);

  const trendSelect = document.getElementById('dashboard-trend-select');
  if (trendSelect) trendSelect.value = dashboardTrendPeriod;

  const activitySelect = document.getElementById('dashboard-activity-select');
  if (activitySelect) activitySelect.value = String(dashboardActivityDays);

  const slaInput = document.getElementById('sla-threshold-input');
  if (slaInput) slaInput.value = String(slaPendingThreshold);
}

// ============================================
// Re-export closeAdminModal to window (for inline onclick handlers)
// ============================================

window.openAdminModal = openAdminModal;
window.closeAdminModal = closeAdminModal;

// ============================================
// Modal Accessibility (Escape key)
// ============================================

function initModalAccessibility() {
  if (window.__adminModalA11yBound) return;
  window.__adminModalA11yBound = true;

  window.addEventListener('keydown', (event) => {
    const currentModalId = getActiveAdminModalId();
    if (event.key === 'Escape' && currentModalId) {
      event.preventDefault();
      closeAdminModal(currentModalId);
    }
  });
}

// ============================================
// Approval Keyboard Shortcuts
// ============================================

function initApprovalShortcuts() {
  if (approvalShortcutBound) return;
  approvalShortcutBound = true;

  window.addEventListener('keydown', (event) => {
    const key = (event.key || '').toLowerCase();
    const activeEl = document.activeElement;
    const isTyping = !!activeEl && (
      activeEl.tagName === 'INPUT' ||
      activeEl.tagName === 'TEXTAREA' ||
      activeEl.tagName === 'SELECT' ||
      activeEl.isContentEditable
    );

    if (
      isTyping ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      getActiveAdminModalId() ||
      state.currentPage !== 'admin' ||
      state.currentAdminTab !== 'users' ||
      pendingApprovalState.selectedIds.size === 0
    ) {
      return;
    }

    if (key === 'a') {
      event.preventDefault();
      bulkApprovePendingUsers();
    }

    if (key === 'r') {
      event.preventDefault();
      bulkRejectPendingUsers();
    }
  });
}

// ============================================
// User Form Validation
// ============================================

window.validateUserForm = function (mode = 'add') {
  const modalId = mode === 'edit' ? 'edit-user-modal' : 'add-user-modal';
  const modal = document.getElementById(modalId);
  if (!modal) return;

  const emailInput = modal.querySelector('input[name="email"]');
  const emailHint = document.getElementById(`${mode}-user-email-hint`);
  const emailOk = !emailInput || !emailInput.value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.value);
  if (emailHint) {
    emailHint.className = `text-xs mt-1 ${emailOk ? 'text-slate-500' : 'text-rose-600'}`;
    emailHint.textContent = emailOk ? 'Format email valid.' : 'Format email belum valid.';
  }

  if (mode === 'add') {
    const passwordInput = modal.querySelector('input[name="password"]');
    const passwordHint = document.getElementById('add-user-password-hint');
    const pwVal = passwordInput?.value || '';
    const passOk = !pwVal || (pwVal.length >= 8 && /[a-zA-Z]/.test(pwVal) && /[0-9]/.test(pwVal));
    if (passwordHint) {
      passwordHint.className = `text-xs mt-1 ${passOk ? 'text-slate-500' : 'text-rose-600'}`;
      passwordHint.textContent = passOk
        ? 'Minimal 8 karakter, kombinasi huruf dan angka.'
        : 'Password harus minimal 8 karakter serta mengandung huruf dan angka.';
    }
  }
}

// ============================================
// Reject User Modal
// ============================================

window.openRejectUserModal = function (userId, userName = '') {
  document.getElementById('reject-user-id').value = userId;
  document.getElementById('reject-user-reason').value = '';
  document.getElementById('reject-user-modal-subtitle').textContent = `Pengguna: ${userName || '-'}`;
  openAdminModal('reject-user-modal', '#reject-user-reason');
}

window.closeRejectUserModal = function () {
  closeAdminModal('reject-user-modal');
}

window.submitRejectUser = async function (e) {
  e.preventDefault();
  const userId = document.getElementById('reject-user-id').value;
  const reason = document.getElementById('reject-user-reason').value || '';
  closeRejectUserModal();

  showUndoActionBar(
    'Penolakan user dijadwalkan (5 detik).',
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

// ============================================
// Reset Password Modal
// ============================================

window.openResetPasswordModal = function (userId) {
  document.getElementById('reset-password-user-id').value = userId;
  const input = document.getElementById('reset-password-input');
  if (input) {
    input.value = '';
    input.type = 'password';
  }
  const eye = document.getElementById('reset-password-eye');
  if (eye) eye.className = 'fas fa-eye text-xs';
  const targetUser = adminUsersPagination.users.find((u) => String(u.id) === String(userId));
  const targetEl = document.getElementById('reset-password-target');
  if (targetEl) {
    targetEl.textContent = targetUser ? `Target: ${targetUser.nama} (${targetUser.email})` : `Target User #${userId}`;
  }
  openAdminModal('reset-password-modal', '#reset-password-input');
  validateResetPassword();
}

window.generateTempPassword = function () {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const all = letters + digits;
  let pw = 'Kkg' + digits[Math.floor(Math.random() * digits.length)];
  for (let i = 0; i < 6; i++) {
    pw += all[Math.floor(Math.random() * all.length)];
  }
  const input = document.getElementById('reset-password-input');
  if (input) {
    input.value = pw;
    input.type = 'text';
  }
  const eye = document.getElementById('reset-password-eye');
  if (eye) eye.className = 'fas fa-eye-slash text-xs';
  window.validateResetPassword();
}

window.copyResetPassword = async function () {
  const val = document.getElementById('reset-password-input')?.value || '';
  if (!val) {
    moduleToast('Users', 'Belum ada password untuk disalin', 'warning');
    return;
  }
  try {
    await navigator.clipboard.writeText(val);
    moduleToast('Users', 'Password sementara disalin ke clipboard', 'success');
  } catch {
    moduleToast('Users', 'Gagal menyalin otomatis, silakan salin manual', 'warning');
  }
}

window.toggleResetPasswordVisibility = function () {
  const input = document.getElementById('reset-password-input');
  const eye = document.getElementById('reset-password-eye');
  if (!input) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  if (eye) eye.className = show ? 'fas fa-eye-slash text-xs' : 'fas fa-eye text-xs';
}

window.closeResetPasswordModal = function () {
  closeAdminModal('reset-password-modal');
}

window.validateResetPassword = function () {
  const input = document.getElementById('reset-password-input');
  const hint = document.getElementById('reset-password-hint');
  const submitBtn = document.getElementById('reset-password-submit');
  if (!input || !hint || !submitBtn) return;
  const val = input.value || '';
  const ok = val.length >= 8 && /[a-zA-Z]/.test(val) && /[0-9]/.test(val);
  hint.className = `text-xs mt-1 ${ok || !val ? 'text-slate-500' : 'text-rose-600'}`;
  hint.textContent = ok || !val
    ? 'Password baru minimal 8 karakter, kombinasi huruf dan angka.'
    : 'Password harus minimal 8 karakter serta mengandung huruf dan angka.';
  submitBtn.disabled = !ok;
}

window.submitResetPassword = async function (e) {
  e.preventDefault();
  const userId = document.getElementById('reset-password-user-id').value;
  const newPw = document.getElementById('reset-password-input').value;
  if (!newPw || newPw.length < 8 || !/[a-zA-Z]/.test(newPw) || !/[0-9]/.test(newPw)) {
    moduleToast('Users', 'Password harus minimal 8 karakter, kombinasi huruf dan angka.', 'warning');
    return;
  }
  const submitBtn = document.getElementById('reset-password-submit');
  const restore = setBusyButton(submitBtn, true, 'Menyimpan...');
  try {
    await api(`/admin/users/${userId}/reset-password`, { method: 'POST', body: { new_password: newPw } });
    moduleToast('Users', 'Password berhasil direset dan sesi lama dicabut', 'success');
    closeResetPasswordModal();
  } catch (e2) {
    moduleToast('Users', e2.message || 'Gagal reset password', 'error');
  } finally {
    restore();
  }
}

// ============================================
// Admin Panel Mode
// ============================================

window.setAdminPanelMode = function (mode) {
  if (state.user?.role === 'operator') {
    setAdminPanelModeValue('operator');
    localStorage.setItem('admin_panel_mode', 'operator');
    return;
  }

  const newMode = mode === 'operator' ? 'operator' : 'admin';
  setAdminPanelModeValue(newMode);
  localStorage.setItem('admin_panel_mode', newMode);
  navigate('admin');
}

function applyAdminModeUI() {
  const adminOnlyEls = document.querySelectorAll('[data-admin-only="true"]');
  const operatorOnlyEls = document.querySelectorAll('[data-operator-only="true"]');

  adminOnlyEls.forEach((el) => {
    el.classList.toggle('hidden', isOperatorMode());
  });

  operatorOnlyEls.forEach((el) => {
    el.classList.toggle('hidden', !isOperatorMode());
  });

  const modeLabel = document.getElementById('dashboard-mode-label');
  if (modeLabel) {
    modeLabel.textContent = isOperatorMode() ? 'Mode Operator' : 'Mode Admin Utama';
  }
}
window.applyAdminModeUI = applyAdminModeUI;

// ============================================
// Table Density
// ============================================

window.setAdminDensity = function (mode, { reload = true } = {}) {
  const newDensity = mode === 'compact' ? 'compact' : 'comfortable';
  setAdminTableDensityValue(newDensity);
  localStorage.setItem('admin_table_density', newDensity);
  const ws = document.querySelector('.feature-workspace');
  if (ws) ws.setAttribute('data-admin-density', newDensity);

  const compactBtn = document.getElementById('density-compact-btn');
  const comfortBtn = document.getElementById('density-comfort-btn');

  if (compactBtn && comfortBtn) {
    if (newDensity === 'compact') {
      compactBtn.classList.add('bg-indigo-600', 'text-white', 'border-indigo-600');
      compactBtn.classList.remove('bg-slate-50', 'bg-white/95', 'backdrop-blur-xl', 'text-slate-600', 'text-slate-900');
      comfortBtn.classList.remove('bg-indigo-600', 'bg-primary-600', 'text-white', 'border-indigo-600');
      comfortBtn.classList.add('bg-white', 'text-slate-600');
    } else {
      comfortBtn.classList.add('bg-indigo-600', 'text-white', 'border-indigo-600');
      comfortBtn.classList.remove('bg-slate-50', 'bg-white/95', 'backdrop-blur-xl', 'text-slate-600', 'text-slate-900');
      compactBtn.classList.remove('bg-indigo-600', 'bg-primary-600', 'text-white', 'border-indigo-600');
      compactBtn.classList.add('bg-white', 'text-slate-600');
    }
  }

  if (!reload) return;
  if (state.currentAdminTab === 'users' && window.loadAdminUsers) window.loadAdminUsers(adminUsersPagination.page || 1);
  if (state.currentAdminTab === 'sekolah' && window.loadSekolah) window.loadSekolah();
  if (state.currentAdminTab === 'logs' && !isOperatorMode() && window.loadAuditLogs) window.loadAuditLogs();
}

// ============================================
// Dashboard Period Controls
// ============================================

window.setDashboardPeriod = function (days) {
  setDashboardPeriodDays(Number(days) || 30);
  setDashboardTrendPeriod(dashboardPeriodDays <= 14 ? 'weekly' : 'monthly');
  syncDashboardControlState();
  if (window.loadAdminDashboard) window.loadAdminDashboard();
}

window.setDashboardActivityWindow = function (days) {
  setDashboardActivityDays(Number(days) || 7);
  syncDashboardControlState();
  if (window.loadDashboardActivity) window.loadDashboardActivity();
}

window.setDashboardTrendPeriod = function (period) {
  setDashboardTrendPeriod(period === 'monthly' ? 'monthly' : 'weekly');
  syncDashboardControlState();
  if (window.initDashboardCharts) window.initDashboardCharts();
}

window.setSlaPendingThreshold = function () {
  const input = document.getElementById('sla-threshold-input');
  if (!input) return;
  const parsed = Number(input.value);
  const newVal = Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
  setSlaPendingThresholdValue(newVal);
  localStorage.setItem('sla_pending_threshold', String(newVal));
  syncDashboardControlState();
  if (window.loadAdminDashboard) window.loadAdminDashboard(true);
  moduleToast('SLA', `Ambang pending disetel ke ${newVal}`, 'success');
}

// ============================================
// Init Admin Data
// ============================================

window.initAdminData = async function () {
  if (state.currentPage !== 'admin') return;
  const resolvedMode = (state.user?.role === 'operator')
    ? 'operator'
    : (localStorage.getItem('admin_panel_mode') === 'operator' ? 'operator' : 'admin');
  setAdminPanelModeValue(resolvedMode);

  initApprovalShortcuts();
  initModalAccessibility();

  const activeTab = state.currentAdminTab || 'dashboard';
  window.setAdminDensity(adminTableDensity, { reload: false });
  syncDashboardControlState();
  window.switchAdminTab(activeTab, { replaceHistory: true });
}

// ============================================
// Tab Switching
// ============================================

window.switchAdminTab = function (tab, opts = {}) {
  const tabs = ['dashboard', 'profil', 'sekolah', 'templates', 'users', 'logs', 'ai-providers', 'cp'];
  const restrictedInOperator = ['profil', 'templates', 'logs', 'ai-providers'];

  if (isOperatorMode() && restrictedInOperator.includes(tab)) {
    tab = 'dashboard';
  }

  if (!tabs.includes(tab)) tab = 'dashboard';
  state.currentAdminTab = tab;

  tabs.forEach(t => {
    const panel = document.getElementById(`panel-${t}`);
    if (panel) {
      if (t === tab) {
        panel.classList.remove('hidden');
        panel.style.display = 'block';
        panel.style.visibility = 'visible';
      } else {
        panel.classList.add('hidden');
        panel.style.display = 'none';
        panel.style.visibility = 'hidden';
      }
    }
  });

  // Manage auto-refresh based on active tab
  if (tab === 'dashboard') {
    if (window.startDashboardAutoRefresh) window.startDashboardAutoRefresh();
  } else {
    if (window.stopDashboardAutoRefresh) window.stopDashboardAutoRefresh();
  }

  if (tab === 'logs') {
    if (window.loadAuditLogsActions) window.loadAuditLogsActions();
    if (window.loadAuditLogsEntities) window.loadAuditLogsEntities();
    if (window.loadAuditLogs) window.loadAuditLogs(1);
    if (window.loadAuditStats) window.loadAuditStats();
  } else if (tab === 'profil') {
    if (!isOperatorMode() && window.loadAdminSettings) window.loadAdminSettings();
  } else if (tab === 'cp') {
    if (window.loadAdminCPData) window.loadAdminCPData();
  } else if (tab === 'sekolah') {
    if (window.loadSekolah) window.loadSekolah();
  } else if (tab === 'templates') {
    if (window.loadTemplates) window.loadTemplates();
  } else if (tab === 'users') {
    if (window.loadAdminUsers) window.loadAdminUsers(adminUsersPagination.page || 1);
    if (window.loadPendingApprovals) window.loadPendingApprovals();
  } else if (tab === 'dashboard') {
    if (window.loadAdminDashboard) window.loadAdminDashboard();
  } else if (tab === 'ai-providers') {
    if (window.loadAdminAiProviders) window.loadAdminAiProviders();
  }

  applyAdminModeUI();
  syncAdminContext(tab);
  if (opts.pushHistory !== false) {
    updateAdminPanelLocation(tab, { replace: Boolean(opts.replaceHistory) });
  }
}

// Global handler for sidebar tab clicks
window.handleAdminTabClick = function (tabId) {
  if (state.currentPage === 'admin') {
    window.switchAdminTab(tabId);
  } else {
    state.currentAdminTab = tabId;
    navigate('admin');
  }
};
