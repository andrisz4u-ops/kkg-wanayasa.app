/**
 * shared-state.js — Single Source of Truth for Admin Module Shared State
 * 
 * All admin sub-modules (ui.js, users.js, settings.js, sekolah.js, dashboard.js)
 * import mutable state and cross-cutting utilities from this file.
 * 
 * ES module bindings are live but read-only for importers, so mutable objects
 * are exported as object references (mutate properties, never reassign the binding).
 */

import { state } from '../../state.js';
import { escapeHtml } from '../../utils.js';
import { openUiDialog, closeUiDialog } from '../../ui-dialog.js';

// ============================================
// Selection & Pagination State
// ============================================

export const adminUsersPagination = {
  users: [],
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
  search: '',
  role: ''
};

export const pendingApprovalState = {
  items: [],
  selectedIds: new Set(),
};

export const usersSelectionState = {
  selectedIds: new Set(),
};

export const sekolahSelectionState = {
  selectedIds: new Set(),
};

// ============================================
// Dashboard Configuration (mutable via setters)
// ============================================

const safeStorageGet = (key) => (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null);

export let dashboardRefreshInterval = null;
export let dashboardPeriodDays = 30;
export let dashboardTrendPeriod = 'weekly';
export let dashboardActivityDays = 7;
export let adminTableDensity = safeStorageGet('admin_table_density') || 'comfortable';
export let slaPendingThreshold = Number(safeStorageGet('sla_pending_threshold') || 10);
export let adminPanelMode = (state.user?.role === 'operator')
  ? 'operator'
  : (safeStorageGet('admin_panel_mode') === 'operator' ? 'operator' : 'admin');

// Setters — needed because ES module imports are read-only bindings
export function setDashboardRefreshInterval(val) { dashboardRefreshInterval = val; }
export function setDashboardPeriodDays(val) { dashboardPeriodDays = val; }
export function setDashboardTrendPeriod(val) { dashboardTrendPeriod = val; }
export function setDashboardActivityDays(val) { dashboardActivityDays = val; }
export function setAdminTableDensityValue(val) { adminTableDensity = val; }
export function setSlaPendingThresholdValue(val) { slaPendingThreshold = val; }
export function setAdminPanelModeValue(val) { adminPanelMode = val; }

// ============================================
// Operator Mode Check
// ============================================

export function isOperatorMode() {
  return state.user?.role === 'operator' || adminPanelMode === 'operator';
}

// ============================================
// Modal Accessibility
// ============================================

let activeAdminModalId = null;

export function openAdminModal(modalId, focusSelector = 'input:not([type="hidden"]), select, textarea, button') {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  activeAdminModalId = modalId;
  openUiDialog(modal, {
    initialFocus: focusSelector,
    onClose: () => {
      if (activeAdminModalId === modalId) activeAdminModalId = null;
    }
  });
  const scrollContainer = modal.querySelector('.overflow-y-auto');
  if (scrollContainer) scrollContainer.scrollTop = 0;
}

export function closeAdminModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  closeUiDialog(modal);
  modal.classList.add('hidden');
  if (activeAdminModalId === modalId) activeAdminModalId = null;
}

export function getActiveAdminModalId() { return activeAdminModalId; }

// ============================================
// Undo Action Bar
// ============================================

let undoActionState = null;

export function flushUndoActionBar() {
  if (!undoActionState || undoActionState.settled) return Promise.resolve(false);
  const prev = undoActionState;
  prev.settled = true;
  undoActionState = null;
  if (prev.timer) clearTimeout(prev.timer);
  prev.cleanup?.();
  if (typeof prev.onConfirm === 'function') {
    return Promise.resolve()
      .then(() => prev.onConfirm())
      .then(() => true)
      .catch((err) => {
        console.error('Failed flushing previous undo action:', err);
        return false;
      });
  }
  return Promise.resolve(true);
}

export function cancelUndoActionBar() {
  if (undoActionState) {
    const prev = undoActionState;
    prev.settled = true;
    undoActionState = null;
    if (prev.timer) clearTimeout(prev.timer);
    prev.cleanup?.();
  }
}

export function resetAdminSessionState() {
  cancelUndoActionBar();
  adminPanelMode = 'admin';
  pendingApprovalState.items = [];
  pendingApprovalState.selectedIds.clear();
  usersSelectionState.selectedIds.clear();
  sekolahSelectionState.selectedIds.clear();
}

if (typeof window !== 'undefined') {
  window.resetAdminSessionState = resetAdminSessionState;
  window.cancelUndoActionBar = cancelUndoActionBar;
  window.flushUndoActionBar = flushUndoActionBar;
}

export function showUndoActionBar(label, onConfirm, onUndo, timeoutMs = 5000) {
  // Flush any in-flight previous undo action cleanly instead of silently cancelling it
  flushUndoActionBar();

  const existing = document.getElementById('admin-undo-bar');
  if (existing) existing.remove();

  const initialSeconds = Math.max(1, Math.ceil(timeoutMs / 1000));
  const bar = document.createElement('div');
  bar.id = 'admin-undo-bar';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  bar.className = 'fixed bottom-20 md:bottom-5 right-5 z-[9999] bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3';
  bar.innerHTML = `
    <i class="fas fa-rotate-left text-indigo-300" aria-hidden="true"></i>
    <span class="text-sm font-medium text-white">${escapeHtml(label)}</span>
    <button type="button" id="admin-undo-btn" class="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/20 text-white hover:bg-white/30 transition-colors cursor-pointer">Batalkan</button>
    <span id="admin-undo-countdown" class="text-xs text-slate-300 font-mono">${initialSeconds}</span>
  `;
  document.body.appendChild(bar);

  const countdownEl = bar.querySelector('#admin-undo-countdown');
  let secondsLeft = Math.ceil(timeoutMs / 1000);
  const interval = setInterval(() => {
    secondsLeft -= 1;
    if (countdownEl) countdownEl.textContent = String(Math.max(secondsLeft, 0));
  }, 1000);

  const actionState = {
    timer: null,
    settled: false,
    onConfirm,
    onUndo,
    cleanup: () => {
      clearInterval(interval);
      if (bar.parentElement) bar.remove();
      if (undoActionState === actionState) undoActionState = null;
    },
  };

  actionState.timer = setTimeout(async () => {
    if (actionState.settled) return;
    actionState.settled = true;
    actionState.cleanup();
    try {
      await onConfirm?.();
    } catch (err) {
      console.error('Undo action execution failed:', err);
    }
  }, timeoutMs);

  undoActionState = actionState;

  const undoBtn = bar.querySelector('#admin-undo-btn');
  if (undoBtn) {
    undoBtn.addEventListener('click', () => {
      if (actionState.settled) return;
      actionState.settled = true;
      if (actionState.timer) clearTimeout(actionState.timer);
      actionState.cleanup();
      if (onUndo) onUndo();
    });
  }
}

// ============================================
// Busy Button Helper
// ============================================

export function setBusyButton(button, isBusy, busyLabel = 'Memproses...') {
  if (!button) return () => { };
  
  // Save original states on the button element if not already saved
  if (isBusy) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
      button.dataset.originalDisabled = button.disabled ? 'true' : 'false';
    }
    button.disabled = true;
    button.innerHTML = `<i class="fas fa-spinner fa-spin mr-2"></i>${escapeHtml(busyLabel)}`;
  } else {
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      button.disabled = button.dataset.originalDisabled === 'true';
      delete button.dataset.originalHtml;
      delete button.dataset.originalDisabled;
    } else {
      button.disabled = false;
    }
  }

  return () => {
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      button.disabled = button.dataset.originalDisabled === 'true';
      delete button.dataset.originalHtml;
      delete button.dataset.originalDisabled;
    } else {
      button.disabled = false;
    }
  };
}

// ============================================
// Date Utility
// ============================================

export function getDateNDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}
