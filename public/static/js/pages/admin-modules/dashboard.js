import { state } from '../../state.js';
import { api } from '../../api.js';
import { ensureExternalLib } from '../../lib/cdn-loader.js';
import { debounce, escapeHtml, formatDate, formatDateTime, formatRelativeTime, sanitizeCsvCell, confirm } from '../../utils.js';
import {
  dashboardRefreshInterval, setDashboardRefreshInterval,
  dashboardPeriodDays,
  dashboardTrendPeriod,
  dashboardActivityDays,
  slaPendingThreshold,
  isOperatorMode,
  getDateNDaysAgo,
} from './shared-state.js';

const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);

let dashboardLoadInFlight = false;

// Auto-refresh dashboard every 30 seconds (paused when tab is hidden or left)
window.startDashboardAutoRefresh = function startDashboardAutoRefresh() {
  if (dashboardRefreshInterval) {
    clearInterval(dashboardRefreshInterval);
    setDashboardRefreshInterval(null);
  }

  const dashboardPanel = document.getElementById('panel-dashboard');
  if (dashboardPanel && !dashboardPanel.classList.contains('hidden')) {
    setDashboardRefreshInterval(setInterval(() => {
      if (document.hidden || state.currentPage !== 'admin' || state.currentAdminTab !== 'dashboard') return;
      refreshDashboardData();
    }, 30000));
  }
}

// Stop auto-refresh
window.stopDashboardAutoRefresh = function stopDashboardAutoRefresh() {
  if (dashboardRefreshInterval) {
    clearInterval(dashboardRefreshInterval);
    setDashboardRefreshInterval(null);
  }
}

// Silent refresh (no loading indicators, no duplicate activity fetch)
async function refreshDashboardData() {
  if (dashboardLoadInFlight) return;
  try {
    await window.loadAdminDashboard(true);
  } catch (e) {
    console.error('Silent dashboard refresh failed:', e);
  }
}

function setMetricValue(id, value) {
  const el = document.getElementById(id);
  if (el) {
    el.textContent = String(value ?? 0);
  }
}

function updateDashboardMetrics(stats, approvalStats) {
  setMetricValue('total-guru', stats.total_guru || 0);
  setMetricValue('total-surat', stats.total_surat || 0);
  setMetricValue('total-proker', stats.total_proker || 0);
  setMetricValue('total-kegiatan', stats.total_kegiatan || 0);

  const periodDays = Number(stats.analytics?.period_days || dashboardPeriodDays || 30);
  const newUsersLabelEl = document.getElementById('metric-new-users-label');
  if (newUsersLabelEl) {
    newUsersLabelEl.textContent = `User Baru (${periodDays} Hari Terakhir)`;
  }

  setMetricValue('metric-new-users', stats.analytics?.new_users_this_month || 0);
  setMetricValue('metric-active-users', stats.analytics?.active_users_today || 0);
  setMetricValue('metric-pending-users', approvalStats?.pending || 0);
  setMetricValue('metric-content-total', (stats.total_surat || 0) + (stats.total_proker || 0) + (stats.total_materi || 0));

  updateSlaOverview(stats, approvalStats);
}

function updateSlaOverview(stats, approvalStats) {
  const pending = Number(approvalStats?.pending || 0);
  const activeToday = Number(stats.analytics?.active_users_today || 0);
  const recentErrors = Number(stats.analytics?.error_logs_24h || 0);

  const badges = [];
  if (pending > slaPendingThreshold) badges.push({ tone: 'rose', text: `Persetujuan menumpuk (${pending})` });
  if (activeToday === 0) badges.push({ tone: 'amber', text: 'Tidak ada aktivitas pengguna hari ini' });
  if (recentErrors > 0) badges.push({ tone: 'rose', text: `Error 24 jam: ${recentErrors}` });
  if (badges.length === 0) badges.push({ tone: 'emerald', text: 'Operasional normal dan stabil' });

  const container = document.getElementById('sla-overview');
  if (!container) return;

  container.innerHTML = badges.map((b) => {
    const toneMap = {
      rose: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      amber: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      emerald: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
    };
    return `<span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs border ${toneMap[b.tone]}">${escapeHtml(b.text)}</span>`;
  }).join('');
}

// Load Dashboard Data — in-flight guarded, queues explicit reloads so period clicks are never dropped
let dashboardReloadQueued = false;
window.loadAdminDashboard = async function loadAdminDashboard(isSilent = false) {
  if (dashboardLoadInFlight) {
    if (!isSilent) dashboardReloadQueued = true;
    return;
  }
  dashboardLoadInFlight = true;
  try {
    const [res, approvalRes] = await Promise.all([
      api(`/admin/dashboard?period=${dashboardPeriodDays}`),
      api('/admin/users/approval-stats').catch(() => ({ data: {} })),
    ]);
    const stats = res.data || {};
    const approvalStats = approvalRes?.data || {};

    updateDashboardMetrics(stats, approvalStats);

    const selectedMonth = document.getElementById('school-analytics-month')?.value || '';
    await Promise.all([
      loadPendingUsersWidget(),
      loadDashboardTaskList(stats, approvalStats),
      window.loadDashboardActivity(),
      window.loadSchoolAiAnalytics(selectedMonth),
    ]);

    const dashboardPanel = document.getElementById('panel-dashboard');
    if (!isSilent && dashboardPanel && !dashboardPanel.classList.contains('hidden')) {
      await window.initDashboardCharts();
    }
  } catch (e) {
    console.error('Failed to load dashboard:', e);
  } finally {
    dashboardLoadInFlight = false;
    if (dashboardReloadQueued) {
      dashboardReloadQueued = false;
      window.loadAdminDashboard(false);
    }
  }
}

window.loadDashboardActivity = async function loadDashboardActivity() {
  const container = document.getElementById('dashboard-recent-logs');
  if (!container) return;

  if (isOperatorMode()) {
    container.innerHTML = '<div class="text-sm text-slate-500 italic">Log audit sistem hanya tersedia pada mode Admin.</div>';
    return;
  }

  try {
    const params = new URLSearchParams({
      page: '1',
      limit: '5',
      start_date: getDateNDaysAgo(dashboardActivityDays),
    });

    const res = await api(`/admin/logs?${params.toString()}`);
    const logs = res.data?.logs || [];

    if (logs.length === 0) {
      container.innerHTML = '<div class="text-sm text-slate-500 italic">Belum ada aktivitas.</div>';
      return;
    }

    container.innerHTML = logs.map(log => `
       <div class="flex gap-3 items-start p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 transition-colors shadow-2xs">
          <div class="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs bg-[var(--color-primary-light)] dark:bg-slate-700" style="color: var(--color-primary);">
             <i class="fas ${getActionIcon(log.action)}" aria-hidden="true"></i>
          </div>
          <div class="min-w-0 flex-1">
             <p class="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
               <span class="font-bold">${escapeHtml(log.user_name || 'System')}</span> 
               <span class="text-slate-500 dark:text-slate-400 font-normal">melakukan</span> 
               <span class="font-semibold" style="color: var(--color-primary);">${escapeHtml(log.action)}</span>
             </p>
             <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${formatActivityTime(log.created_at)}</p>
          </div>
       </div>
    `).join('');
  } catch (e) {
    console.error('Failed to load activity:', e);
    container.innerHTML = '<div class="text-xs text-red-500">Gagal memuat aktivitas.</div>';
  }
}

function getActionIcon(action) {
  action = action.toLowerCase();
  if (action.includes('login')) return 'fa-sign-in-alt';
  if (action.includes('create') || action.includes('add')) return 'fa-plus';
  if (action.includes('update') || action.includes('edit')) return 'fa-pen';
  if (action.includes('delete') || action.includes('remove')) return 'fa-trash';
  return 'fa-bolt';
}

function formatActivityTime(dateStr) {
  return formatRelativeTime(dateStr);
}

async function loadPendingUsersWidget() {
  const container = document.getElementById('pending-approval-list');
  if (!container) return;

  try {
    const res = await api('/admin/users/pending');
    const pendingUsers = (res.data || []).slice(0, 5);
    window.__dashboardPendingMap = new Map(pendingUsers.map((u) => [String(u.id), u]));

    if (pendingUsers.length === 0) {
      container.innerHTML = '<div class="text-sm text-slate-500">Tidak ada user yang menunggu persetujuan.</div>';
      return;
    }

    container.innerHTML = pendingUsers.map((u) => `
      <div class="rounded-xl border border-slate-200/80 dark:border-slate-700 p-3 bg-white dark:bg-slate-800/80 shadow-xs">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="font-semibold text-slate-900 dark:text-slate-100 truncate">${escapeHtml(u.nama)}</p>
            <p class="text-xs text-slate-500 dark:text-slate-400 truncate">${escapeHtml(u.email)}</p>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-1">${escapeHtml(u.sekolah || 'Sekolah belum diisi')}</p>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="approvePendingUserDashboard(${Number(u.id)})" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 border border-emerald-200 dark:border-emerald-800 cursor-pointer">Setujui</button>
            <button type="button" onclick="rejectPendingUserDashboard(${Number(u.id)})" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/70 border border-rose-200 dark:border-rose-800 cursor-pointer">Tolak</button>
          </div>
        </div>
      </div>
    `).join('');
  } catch (e) {
    container.innerHTML = '<div class="text-sm text-red-500">Gagal memuat daftar persetujuan user.</div>';
  }
}

async function loadDashboardTaskList(stats, approvalStats) {
  const container = document.getElementById('dashboard-task-list');
  if (!container) return;

  const tasks = [];
  const pendingCount = Number(approvalStats?.pending || 0);
  if (pendingCount > 0) {
    tasks.push({
      tone: 'amber',
      text: `${pendingCount} pengguna menunggu persetujuan akun`,
      action: `<button onclick="switchAdminTab('users')" class="text-xs font-semibold text-amber-700 hover:underline">Tinjau</button>`
    });
  }

  if (!isOperatorMode() && Number(stats.analytics?.error_logs_24h || 0) > 0) {
    tasks.push({
      tone: 'rose',
      text: `Terdapat ${stats.analytics.error_logs_24h} error log dalam 24 jam`,
      action: `<button onclick="switchAdminTab('logs')" class="text-xs font-semibold text-rose-700 hover:underline">Cek Log</button>`
    });
  }

  try {
    const upcomingRes = await api('/dashboard/upcoming');
    const upcoming = (upcomingRes.data || []).slice(0, 2);
    upcoming.forEach((item) => {
      tasks.push({
        tone: 'blue',
        text: `Kegiatan "${escapeHtml(item.nama)}" berlangsung ${item.daysUntil <= 0 ? 'hari ini' : `${item.daysUntil} hari lagi`}`,
        action: `<button onclick="navigate('laporan')" class="text-xs font-semibold text-blue-700 hover:underline">Buka Laporan</button>`
      });
    });
  } catch (_) {
    // Skip upcoming tasks if endpoint fails
  }

  if (tasks.length === 0) {
    tasks.push({ tone: 'emerald', text: 'Tidak ada tugas kritis hari ini. Operasional berjalan baik.', action: '' });
  }

  const toneMap = {
    blue: 'border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200',
    amber: 'border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200',
    rose: 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200',
    emerald: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200',
  };

  container.innerHTML = tasks.map((task) => `
    <div class="rounded-xl border p-3 ${toneMap[task.tone] || toneMap.blue}">
      <div class="flex items-start justify-between gap-3">
        <p class="text-sm leading-relaxed">${task.text}</p>
        ${task.action || '<span class="text-xs font-medium opacity-70">OK</span>'}
      </div>
    </div>
  `).join('');
}

window.approvePendingUserDashboard = async function (userId) {
  await window.approvePendingUser(userId);
}

window.rejectPendingUserDashboard = async function (userId, userName = '') {
  const resolvedName = userName || window.__dashboardPendingMap?.get(String(userId))?.nama || '';
  await window.rejectPendingUser(userId, resolvedName);
}


// ============================================
// Chart Functions (Light / Dark Mode Adaptive)
// ============================================

let activityChart = null;
let memberChart = null;
let chartThemeObserverBound = false;

export function getChartThemeColors() {
  const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  return {
    isDark,
    tickColor: isDark ? '#cbd5e1' : '#475569',
    legendColor: isDark ? '#e2e8f0' : '#334155',
    gridColor: isDark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.08)',
    tooltipBg: isDark ? '#0f172a' : '#ffffff',
    tooltipTitle: isDark ? '#f8fafc' : '#0f172a',
    tooltipBody: isDark ? '#cbd5e1' : '#334155',
    tooltipBorder: isDark ? '#334155' : '#e2e8f0',
    doughnutBorder: isDark ? '#0f172a' : '#ffffff',
  };
}

function applyThemeToChartInstance(chart, kind) {
  if (!chart?.options) return;
  const theme = getChartThemeColors();
  chart.options.plugins = chart.options.plugins || {};
  chart.options.plugins.legend = {
    ...(chart.options.plugins.legend || {}),
    labels: {
      ...(chart.options.plugins.legend?.labels || {}),
      color: theme.legendColor,
    },
  };
  chart.options.plugins.tooltip = {
    ...(chart.options.plugins.tooltip || {}),
    backgroundColor: theme.tooltipBg,
    titleColor: theme.tooltipTitle,
    bodyColor: theme.tooltipBody,
    borderColor: theme.tooltipBorder,
    borderWidth: 1,
  };
  if (kind === 'line' && chart.options.scales) {
    for (const axis of ['x', 'y']) {
      if (!chart.options.scales[axis]) chart.options.scales[axis] = {};
      chart.options.scales[axis].ticks = {
        ...(chart.options.scales[axis].ticks || {}),
        color: theme.tickColor,
      };
      chart.options.scales[axis].grid = {
        ...(chart.options.scales[axis].grid || {}),
        color: theme.gridColor,
      };
    }
  }
  if (kind === 'doughnut' && chart.data?.datasets?.[0]) {
    chart.data.datasets[0].borderColor = theme.doughnutBorder;
  }
  chart.update?.('none');
}

function ensureChartDarkModeObserver() {
  if (chartThemeObserverBound || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  chartThemeObserverBound = true;
  const observer = new MutationObserver(() => {
    if (activityChart) applyThemeToChartInstance(activityChart, 'line');
    if (memberChart) applyThemeToChartInstance(memberChart, 'doughnut');
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
}

window.initDashboardCharts = async function () {
  try {
    const [trendsRes, memberRes] = await Promise.all([
      api(`/dashboard/trends?period=${dashboardTrendPeriod}`),
      api('/dashboard/members'),
      ensureExternalLib('chartjs').catch(() => {}),
    ]);
    const trends = trendsRes.data;
    const memberData = memberRes.data;
    const chartTheme = getChartThemeColors();
    ensureChartDarkModeObserver();

    // Activity Chart — aligned union X-axis across Generasi AI, Absensi & Surat
    const activityCtx = document.getElementById('activity-chart');
    if (activityCtx && window.Chart) {
      if (activityChart) activityChart.destroy();
      const aiMap = new Map((trends?.ai || []).map(d => [d.period, Number(d.count || 0)]));
      const suratMap = new Map((trends?.surat || []).map(d => [d.period, Number(d.count || 0)]));
      const absensiMap = new Map((trends?.absensi || []).map(d => [d.period, Number(d.count || 0)]));
      const labels = Array.from(new Set([...aiMap.keys(), ...suratMap.keys(), ...absensiMap.keys()])).sort();
      const primaryColor = (typeof getComputedStyle === 'function'
        ? getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()
        : '') || '#269494';

      activityChart = new Chart(activityCtx, {
        type: 'line',
        data: {
          labels: labels.length > 0 ? labels : ['Belum Ada Data'],
          datasets: [
            { label: 'Generasi AI', data: labels.length > 0 ? labels.map(p => aiMap.get(p) || 0) : [0], borderColor: primaryColor, backgroundColor: `${primaryColor}1a`, borderWidth: 2.5, tension: 0.35, fill: true },
            { label: 'Absensi', data: labels.length > 0 ? labels.map(p => absensiMap.get(p) || 0) : [0], borderColor: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.08)', borderWidth: 2, tension: 0.35, fill: false },
            { label: 'Surat', data: labels.length > 0 ? labels.map(p => suratMap.get(p) || 0) : [0], borderColor: '#10b981', backgroundColor: 'rgba(16, 185, 129, 0.08)', borderWidth: 2, tension: 0.35, fill: false }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: {
              labels: { color: chartTheme.legendColor, usePointStyle: true }
            },
            tooltip: {
              backgroundColor: chartTheme.tooltipBg,
              titleColor: chartTheme.tooltipTitle,
              bodyColor: chartTheme.tooltipBody,
              borderColor: chartTheme.tooltipBorder,
              borderWidth: 1,
            }
          },
          scales: {
            x: {
              ticks: { color: chartTheme.tickColor },
              grid: { color: chartTheme.gridColor },
            },
            y: {
              beginAtZero: true,
              ticks: { precision: 0, color: chartTheme.tickColor },
              grid: { color: chartTheme.gridColor },
            }
          }
        }
      });
    }

    // Member Chart — safe empty fallback & 10-color palette
    const memberCtx = document.getElementById('member-chart');
    if (memberCtx && window.Chart) {
      if (memberChart) memberChart.destroy();
      const bySchool = Array.isArray(memberData?.bySchool) ? memberData.bySchool : [];
      const hasSchools = bySchool.length > 0;
      memberChart = new Chart(memberCtx, {
        type: 'doughnut',
        data: {
          labels: hasSchools ? bySchool.map(s => s.sekolah) : ['Belum Ada Data'],
          datasets: [{
            data: hasSchools ? bySchool.map(s => s.count) : [1],
            backgroundColor: ['#3b82f6', '#10b981', '#a855f7', '#f59e0b', '#ef4444', '#06b6d4', '#ec4899', '#84cc16', '#6366f1', '#14b8a6'],
            borderColor: chartTheme.doughnutBorder,
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'right',
              labels: { usePointStyle: true, color: chartTheme.legendColor, font: { size: 10 } }
            },
            tooltip: {
              backgroundColor: chartTheme.tooltipBg,
              titleColor: chartTheme.tooltipTitle,
              bodyColor: chartTheme.tooltipBody,
              borderColor: chartTheme.tooltipBorder,
              borderWidth: 1,
            }
          }
        }
      });
      const memberDetails = memberCtx.closest('details');
      if (memberDetails && !memberDetails.dataset.chartResizeBound) {
        memberDetails.dataset.chartResizeBound = '1';
        memberDetails.addEventListener('toggle', () => {
          if (memberDetails.open && memberChart) {
            requestAnimationFrame(() => memberChart?.resize());
          }
        });
      }
    }
  } catch (e) {
    console.error('Failed to load charts:', e);
  }
}

// ============================================
// SCHOOL AI ANALYTICS LEADERBOARD
// ============================================

function formatSchoolParticipation(s) {
  const active = Number(s?.active_teachers_count) || 0;
  const registered = Number(s?.registered_teachers_count) || 0;
  const pct = typeof s?.participation_pct === 'number' ? s.participation_pct : null;
  if (registered > 0 && pct !== null) {
    return `${active}/${Math.max(registered, active)} guru aktif (${pct}%)`;
  }
  if (active > 0) {
    return `${active} guru aktif`;
  }
  return registered > 0 ? `0/${registered} guru aktif (0%)` : 'Belum ada guru aktif';
}

function getSchoolStatusMeta(totalAll) {
  if (totalAll === 0) {
    return {
      text: 'Belum Aktif',
      dot: 'bg-rose-500',
      cls: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    };
  }
  if (totalAll < 5) {
    return {
      text: 'Cukup Aktif',
      dot: 'bg-amber-500',
      cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    };
  }
  if (totalAll < 15) {
    return {
      text: 'Aktif',
      dot: 'bg-sky-500',
      cls: 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800',
    };
  }
  return {
    text: 'Sangat Aktif',
    dot: 'bg-emerald-500',
    cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  };
}

function renderSchoolRankBadge(idx, totalAll) {
  if (idx === 0 && totalAll > 0) {
    return '<span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-xs bg-amber-100 text-amber-700 border border-amber-300" title="Peringkat 1"><i class="fas fa-trophy" aria-hidden="true"></i></span>';
  }
  if (idx === 1 && totalAll > 0) {
    return '<span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-xs bg-slate-200 text-slate-700 border border-slate-300" title="Peringkat 2"><i class="fas fa-medal" aria-hidden="true"></i></span>';
  }
  if (idx === 2 && totalAll > 0) {
    return '<span class="w-7 h-7 rounded-full inline-flex items-center justify-center text-xs bg-orange-100 text-orange-800 border border-orange-300" title="Peringkat 3"><i class="fas fa-award" aria-hidden="true"></i></span>';
  }
  return `<span class="w-7 h-7 rounded-full inline-flex items-center justify-center font-bold text-xs bg-slate-100 text-slate-600">${idx + 1}</span>`;
}

window.loadSchoolAiAnalytics = async function loadSchoolAiAnalytics(month = '') {
  const tbody = document.getElementById('school-leaderboard-tbody');
  const podiumContainer = document.getElementById('school-podium-container');
  const monthSelect = document.getElementById('school-analytics-month');

  if (!tbody) return;

  try {
    const query = month ? `?month=${encodeURIComponent(month)}` : '';
    const res = await api(`/admin/analytics/schools${query}`);
    const data = res?.data;

    if (!data) return;

    // Populate month dropdown without resetting user's selected month on auto-refresh
    if (monthSelect && data.available_months) {
      const currentSelected = month || monthSelect.value || data.selected_month;
      monthSelect.innerHTML = data.available_months.map(m => {
        const [y, mo] = m.split('-');
        const monthNames = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const label = `${monthNames[parseInt(mo, 10)] || mo} ${y}`;
        return `<option value="${m}" ${m === currentSelected ? 'selected' : ''}>${label}</option>`;
      }).join('') + `<option value="all" ${currentSelected === 'all' ? 'selected' : ''}>Semua Periode (All-Time)</option>`;
    }

    // Update Executive & 6-Module Summary counters
    const summary = data.summary || {};
    setMetricValue('school-stat-total', summary.total_generations || 0);
    setMetricValue('school-stat-active-schools', `${summary.active_schools_count || 0} / ${summary.total_schools_count || 0}`);
    setMetricValue('school-stat-active-teachers', `${summary.active_teachers_count || 0} guru`);
    const teachersSubEl = document.getElementById('school-stat-teachers-sub');
    if (teachersSubEl) {
      const regTotal = Number(summary.total_registered_teachers_count) || 0;
      const actTotal = Number(summary.active_teachers_count) || 0;
      if (regTotal > 0) {
        const pct = Math.min(100, Math.round((actTotal / Math.max(regTotal, actTotal)) * 100));
        teachersSubEl.textContent = `${pct}% dari ${Math.max(regTotal, actTotal)} guru terdaftar di gugus`;
      } else {
        teachersSubEl.textContent = 'Pendidik unik yang memanfaatkan AI';
      }
    }

    setMetricValue('school-stat-cp', summary.total_cp || 0);
    setMetricValue('school-stat-rpp', summary.total_rpp || 0);
    setMetricValue('school-stat-asesmen', summary.total_asesmen || 0);
    setMetricValue('school-stat-program', summary.total_program || 0);
    setMetricValue('school-stat-slide', summary.total_slide || 0);
    setMetricValue('school-stat-tts', summary.total_tts || 0);

    const dataNote = document.getElementById('school-analytics-data-note');
    if (dataNote) {
      const otherCount = Number(summary.total_other) || 0;
      const legacyCount = Number(summary.total_legacy_uncertain) || 0;
      const notes = [];
      if (otherCount > 0) notes.push(`Kategori lain/khusus di luar 6 modul utama: ${otherCount} proses AI.`);
      if (legacyCount > 0) notes.push(`${legacyCount} catatan lama memiliki klasifikasi historis sebelum pembaruan telemetri.`);
      if (notes.length > 0) {
        dataNote.textContent = notes.join(' ');
        dataNote.classList.remove('hidden');
      } else {
        dataNote.textContent = '';
        dataNote.classList.add('hidden');
      }
    }

    const list = data.leaderboard || [];
    _lastSchoolAnalyticsData = data;

    // Render Podium for Top 3 (if any active schools exist)
    const activeSchools = list.filter(s => s.total_all > 0);
    if (podiumContainer) {
      if (activeSchools.length === 0) {
        podiumContainer.innerHTML = `
          <div class="col-span-full py-8 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
            <div class="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
              <i class="fas fa-chart-line text-lg" aria-hidden="true"></i>
            </div>
            <p class="text-sm font-semibold text-slate-700">Belum Ada Aktivitas AI di Periode Ini</p>
            <p class="text-xs text-slate-500 mt-1">Data akan muncul setelah guru memakai fitur AI.</p>
          </div>
        `;
      } else {
        const top3 = activeSchools.slice(0, 3);
        const medals = [
          { rank: 1, label: 'Juara 1', icon: 'fa-trophy', iconCls: 'bg-amber-100 text-amber-700 border-amber-300', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
          { rank: 2, label: 'Juara 2', icon: 'fa-medal', iconCls: 'bg-slate-200 text-slate-700 border-slate-300', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
          { rank: 3, label: 'Juara 3', icon: 'fa-award', iconCls: 'bg-orange-100 text-orange-800 border-orange-300', badge: 'bg-orange-50 text-orange-900 border-orange-200' },
        ];

        podiumContainer.innerHTML = top3.map((sch, i) => {
          const m = medals[i];
          const schoolIdx = list.indexOf(sch);
          const teacherInfo = sch.top_teacher
            ? `<span class="text-slate-500 font-normal">Teraktif:</span> <strong class="text-slate-800">${escapeHtml(sch.top_teacher.nama)}</strong> (${sch.top_teacher.count}x)`
            : 'Belum ada guru aktif';
          const modules = [
            { label: 'CP', val: sch.total_cp || 0 },
            { label: 'RPP', val: sch.total_rpp || 0 },
            { label: 'Asesmen', val: sch.total_asesmen || 0 },
            { label: 'Program', val: sch.total_program || 0 },
            { label: 'Slide', val: sch.total_slide || 0 },
            { label: 'TTS', val: sch.total_tts || 0 },
          ];

          return `
            <button type="button" onclick="window.openSchoolAiDetailModal(${schoolIdx})" class="text-left p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700 bg-gradient-to-b from-[var(--color-primary-light)] to-white dark:from-slate-800 dark:to-slate-900 relative overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer focus:outline-none focus:ring-2">
              <div class="flex items-center justify-between mb-3">
                <span class="w-9 h-9 rounded-xl border inline-flex items-center justify-center text-sm ${m.iconCls}">
                  <i class="fas ${m.icon}" aria-hidden="true"></i>
                </span>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${m.badge}">${m.label}</span>
              </div>
              <h4 class="font-bold text-slate-900 dark:text-slate-100 text-base tracking-tight truncate" title="${escapeHtml(sch.nama)}">${escapeHtml(sch.nama)}</h4>
              <div class="flex items-baseline justify-between gap-2 mt-1.5 mb-3">
                <div class="flex items-baseline gap-1.5">
                  <span class="text-3xl font-extrabold font-display" style="color: var(--color-primary);">${sch.total_all}</span>
                  <span class="text-xs text-slate-500 dark:text-slate-400 font-medium">proses AI</span>
                </div>
                <span class="text-[11px] font-semibold text-slate-600 dark:text-slate-300">${escapeHtml(formatSchoolParticipation(sch))}</span>
              </div>
              <div class="grid grid-cols-3 gap-1.5 py-2.5 px-2.5 rounded-xl bg-white/95 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-center text-[11px] mb-3">
                ${modules.map((mod) => `
                  <div class="py-0.5">
                    <span class="text-slate-500 dark:text-slate-400 block text-[9px] uppercase font-semibold">${mod.label}</span>
                    <strong class="${mod.val > 0 ? 'text-slate-900 dark:text-slate-100 font-bold' : 'text-slate-400 dark:text-slate-500 font-medium'}">${mod.val}</strong>
                  </div>
                `).join('')}
              </div>
              <div class="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <p class="truncate">${teacherInfo}</p>
                <span class="shrink-0 font-semibold" style="color: var(--color-primary);">Rincian <i class="fas fa-chevron-right text-[9px]" aria-hidden="true"></i></span>
              </div>
            </button>
          `;
        }).join('');
      }
    }

    // Render Full Table
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="11" class="text-center py-6 text-slate-400">Tidak ada data sekolah terdaftar.</td></tr>`;
      return;
    }

    const maxTotal = Math.max(1, ...list.map(s => s.total_all));

    tbody.innerHTML = list.map((s, idx) => {
      const rankBadge = renderSchoolRankBadge(idx, s.total_all);
      const pct = Math.round((s.total_all / maxTotal) * 100);
      const status = getSchoolStatusMeta(s.total_all);
      const statusBadge = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${status.cls}"><span class="w-1.5 h-1.5 rounded-full ${status.dot}"></span>${status.text}</span>`;

      const teacherText = s.top_teacher
        ? `<div class="font-medium text-slate-800">${escapeHtml(s.top_teacher.nama)}</div><div class="text-[10px] text-slate-500">${s.top_teacher.count} proses${(s.active_teachers_count || 0) > 1 ? ` · +${s.active_teachers_count - 1} guru lain` : ''}</div>`
        : `<span class="text-slate-400 italic">-</span>`;

      const numCell = (val, activeCls) => {
        const n = Number(val) || 0;
        return `<td class="px-2.5 py-3 text-center font-semibold ${n > 0 ? activeCls : 'text-slate-300 dark:text-slate-600 font-normal'}">${n}</td>`;
      };

      const participationText = formatSchoolParticipation(s);

      return `
        <tr class="odd:bg-white even:bg-slate-50/60 dark:odd:bg-slate-900 dark:even:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors">
          <td class="px-3 py-3 text-center">${rankBadge}</td>
          <td class="px-4 py-3">
            <button type="button" onclick="window.openSchoolAiDetailModal(${idx})" class="text-left group cursor-pointer focus:outline-none">
              <div class="font-semibold text-slate-900 dark:text-slate-100 group-hover:underline flex items-center gap-1.5">
                <span>${escapeHtml(s.nama)}</span>
                ${s.total_all > 0 ? '<i class="fas fa-arrow-up-right-from-square text-[10px] text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200" aria-hidden="true"></i>' : ''}
              </div>
              <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>NPSN: ${escapeHtml(s.npsn || '-')}</span>
                <span>•</span>
                <span class="${(s.active_teachers_count || 0) > 0 ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-400'}">${escapeHtml(participationText)}</span>
                ${s.is_sekolah_penggerak ? '<span>•</span><span class="font-semibold" style="color: var(--color-primary);">Sekolah Penggerak</span>' : ''}
              </div>
            </button>
          </td>
          ${numCell(s.total_cp, 'text-teal-700 dark:text-teal-400')}
          ${numCell(s.total_rpp, 'text-emerald-700 dark:text-emerald-400')}
          ${numCell(s.total_asesmen, 'text-sky-700 dark:text-sky-400')}
          ${numCell(s.total_program, 'text-purple-700 dark:text-purple-400')}
          ${numCell(s.total_slide, 'text-amber-700 dark:text-amber-400')}
          ${numCell(s.total_tts, 'text-rose-700 dark:text-rose-400')}
          <td class="px-3 py-3 text-center">
            <div class="font-bold text-slate-900 dark:text-slate-100 text-sm">${s.total_all}</div>
            <div class="w-16 mx-auto bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mt-1 overflow-hidden">
              <div class="h-1.5 rounded-full" style="width: ${pct}%; background: var(--color-primary);"></div>
            </div>
          </td>
          <td class="px-4 py-3">${teacherText}</td>
          <td class="px-3 py-3 text-center whitespace-nowrap">${statusBadge}</td>
        </tr>
      `;
    }).join('');

  } catch (e) {
    console.error('Failed to load school AI analytics:', e);
    tbody.innerHTML = `<tr><td colspan="11" class="text-center py-6 text-rose-500">Gagal memuat analitik sekolah.</td></tr>`;
  }
};

let _lastSchoolAnalyticsData = null;

window.openSchoolAiDetailModal = function openSchoolAiDetailModal(schoolIndex) {
  const list = _lastSchoolAnalyticsData?.leaderboard || [];
  const school = list[Number(schoolIndex)];
  if (!school) return;

  const existing = document.getElementById('school-ai-detail-modal');
  if (existing) existing.remove();

  const monthSelect = document.getElementById('school-analytics-month');
  const monthLabel = monthSelect ? (monthSelect.options[monthSelect.selectedIndex]?.text || _lastSchoolAnalyticsData.selected_month) : (_lastSchoolAnalyticsData.selected_month || 'Periode Berjalan');
  const teachers = Array.isArray(school.teachers) ? school.teachers : [];
  const status = getSchoolStatusMeta(school.total_all || 0);

  const moduleCards = [
    { label: 'Analisis CP', val: school.total_cp || 0, cls: 'bg-teal-50 border-teal-200 text-teal-800' },
    { label: 'RPP / Modul', val: school.total_rpp || 0, cls: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
    { label: 'Asesmen', val: school.total_asesmen || 0, cls: 'bg-sky-50 border-sky-200 text-sky-800' },
    { label: 'Program', val: school.total_program || 0, cls: 'bg-purple-50 border-purple-200 text-purple-800' },
    { label: 'Slide', val: school.total_slide || 0, cls: 'bg-amber-50 border-amber-200 text-amber-800' },
    { label: 'TTS / Game', val: school.total_tts || 0, cls: 'bg-rose-50 border-rose-200 text-rose-800' },
  ];
  if ((school.total_other || 0) > 0) {
    moduleCards.push({ label: 'Lainnya', val: school.total_other, cls: 'bg-slate-100 border-slate-200 text-slate-700' });
  }

  const modal = document.createElement('div');
  modal.id = 'school-ai-detail-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'school-ai-detail-title');
  modal.className = 'fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-fade-in';

  modal.innerHTML = `
    <div class="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-3xl max-w-4xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 dark:border-slate-700 relative max-h-[90vh] overflow-y-auto">
      <div class="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2 mb-1">
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-slate-200 dark:border-slate-700 bg-[var(--color-primary-light)] dark:bg-slate-800" style="color: var(--color-primary);">Peringkat #${school.rank || (Number(schoolIndex) + 1)}</span>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${status.cls}"><span class="w-1.5 h-1.5 rounded-full ${status.dot}"></span>${status.text}</span>
            <span class="text-xs text-slate-500 dark:text-slate-400">${escapeHtml(monthLabel)}</span>
          </div>
          <h3 id="school-ai-detail-title" class="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 truncate">${escapeHtml(school.nama)}</h3>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">NPSN: ${escapeHtml(school.npsn || '-')} · ${escapeHtml(formatSchoolParticipation(school))} · Total <strong class="text-slate-900 dark:text-slate-100">${school.total_all || 0} proses AI</strong></p>
        </div>
        <button type="button" id="btn-close-school-detail" aria-label="Tutup rincian sekolah" class="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 cursor-pointer">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-6">
        ${moduleCards.map((m) => `
          <div class="p-3 rounded-2xl border ${m.cls} text-center">
            <span class="block text-[10px] font-bold uppercase tracking-wider opacity-85">${m.label}</span>
            <strong class="text-xl font-extrabold font-display block mt-0.5">${m.val}</strong>
          </div>
        `).join('')}
      </div>

      <div>
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-display font-bold text-sm text-slate-900">Rincian Aktivitas per Guru (${teachers.length} guru aktif)</h4>
          ${teachers.length > 0 ? '<span class="text-[11px] text-slate-500">Diurutkan berdasarkan jumlah proses tertinggi</span>' : ''}
        </div>
        ${teachers.length === 0 ? `
          <div class="py-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-200">
            <i class="fas fa-user-clock text-2xl text-slate-300 mb-2" aria-hidden="true"></i>
            <p class="text-sm font-semibold text-slate-700">Belum ada guru yang menggunakan AI pada periode ini</p>
            <p class="text-xs text-slate-500 mt-1">Sekolah ini dapat diprioritaskan untuk pendampingan penggunaan RuangKKG.</p>
          </div>
        ` : `
          <div class="overflow-x-auto rounded-2xl border border-slate-200">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px]">
                <tr>
                  <th class="px-3 py-3 text-center w-10">No</th>
                  <th class="px-3.5 py-3">Nama Guru</th>
                  <th class="px-2.5 py-3 text-center">CP</th>
                  <th class="px-2.5 py-3 text-center">RPP</th>
                  <th class="px-2.5 py-3 text-center">Asesmen</th>
                  <th class="px-2.5 py-3 text-center">Program</th>
                  <th class="px-2.5 py-3 text-center">Slide</th>
                  <th class="px-2.5 py-3 text-center">TTS</th>
                  <th class="px-3 py-3 text-center">Total</th>
                  <th class="px-3 py-3 text-right">Porsi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 bg-white">
                ${teachers.map((t, idx) => {
                  const share = school.total_all > 0 ? Math.round((t.total_all / school.total_all) * 100) : 0;
                  const cell = (v, cls) => `<td class="px-2.5 py-2.5 text-center font-semibold ${v > 0 ? cls : 'text-slate-300 font-normal'}">${v || 0}</td>`;
                  return `
                    <tr class="hover:bg-slate-50">
                      <td class="px-3 py-2.5 text-center text-slate-500 font-semibold">${idx + 1}</td>
                      <td class="px-3.5 py-2.5">
                        <div class="font-semibold text-slate-900">${escapeHtml(t.nama)}</div>
                        ${t.last_used_at ? `<div class="text-[10px] text-slate-400">Terakhir aktif: ${escapeHtml(formatRelativeTime(t.last_used_at))}</div>` : ''}
                      </td>
                      ${cell(t.total_cp, 'text-teal-700')}
                      ${cell(t.total_rpp, 'text-emerald-700')}
                      ${cell(t.total_asesmen, 'text-sky-700')}
                      ${cell(t.total_program, 'text-purple-700')}
                      ${cell(t.total_slide, 'text-amber-700')}
                      ${cell(t.total_tts, 'text-rose-700')}
                      <td class="px-3 py-2.5 text-center font-extrabold text-slate-900">${t.total_all}</td>
                      <td class="px-3 py-2.5 text-right font-semibold text-slate-600">${share}%</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const closeModal = () => {
    document.removeEventListener('keydown', onEsc);
    modal.remove();
  };
  const onEsc = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onEsc);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('btn-close-school-detail')?.addEventListener('click', closeModal);
  document.getElementById('btn-close-school-detail')?.focus();
};

window.refreshSchoolAiAnalytics = function() {
  const monthSelect = document.getElementById('school-analytics-month');
  const month = monthSelect ? monthSelect.value : '';
  window.loadSchoolAiAnalytics(month);
};

window.exportLeaderboardCsv = function() {
  if (!_lastSchoolAnalyticsData || !_lastSchoolAnalyticsData.leaderboard) {
    showToast('Data analitik belum siap. Silakan segarkan halaman.', 'error');
    return;
  }

  const data = _lastSchoolAnalyticsData;
  const list = data.leaderboard || [];
  const summary = data.summary || {};
  const includeOtherCol = (Number(summary.total_other) || 0) > 0;
  const monthLabel = data.selected_month === 'all' ? 'Semua Periode' : data.selected_month;

  const settings = window.state?.settings || {};
  const namaKkg = settings.nama_kkg || 'KKG';

  let csv = '\uFEFF'; // UTF-8 BOM for Excel
  csv += `${sanitizeCsvCell(`LAPORAN REKAPITULASI PEMANFAATAN AI SEKOLAH - ${namaKkg.toUpperCase()}`)}\n`;
  csv += `${sanitizeCsvCell(`Periode: ${monthLabel}`)}\n`;
  csv += `${sanitizeCsvCell(`Dicetak Pada: ${new Date().toLocaleString('id-ID')}`)}\n\n`;

  const headers = [
    'Peringkat', 'Nama Sekolah', 'NPSN', 'Status Penggerak',
    'Analisis CP', 'RPP / Modul', 'Asesmen', 'Program Sekolah', 'Slide', 'TTS / Game',
    ...(includeOtherCol ? ['Lainnya'] : []),
    'Total Proses AI', 'Guru Aktif', 'Partisipasi Guru (%)', 'Guru Paling Aktif', 'Jumlah Proses Guru', 'Tingkat Keaktifan'
  ];
  csv += headers.map((h) => sanitizeCsvCell(h)).join(',') + '\n';

  list.forEach((s, i) => {
    const statusText = getSchoolStatusMeta(s.total_all || 0).text;
    const teacherName = s.top_teacher?.nama ? sanitizeCsvCell(s.top_teacher.nama) : sanitizeCsvCell('-');
    const teacherCount = s.top_teacher?.count || 0;
    const partPct = typeof s.participation_pct === 'number' ? `${s.participation_pct}%` : '-';

    const row = [
      sanitizeCsvCell(i + 1),
      sanitizeCsvCell(s.nama),
      sanitizeCsvCell(s.npsn || '-'),
      sanitizeCsvCell(s.is_sekolah_penggerak ? 'Ya' : 'Bukan'),
      sanitizeCsvCell(s.total_cp || 0),
      sanitizeCsvCell(s.total_rpp || 0),
      sanitizeCsvCell(s.total_asesmen || 0),
      sanitizeCsvCell(s.total_program || 0),
      sanitizeCsvCell(s.total_slide || 0),
      sanitizeCsvCell(s.total_tts || 0),
      ...(includeOtherCol ? [sanitizeCsvCell(s.total_other || 0)] : []),
      sanitizeCsvCell(s.total_all || 0),
      sanitizeCsvCell(s.active_teachers_count || 0),
      sanitizeCsvCell(partPct),
      teacherName,
      sanitizeCsvCell(teacherCount),
      sanitizeCsvCell(statusText)
    ];
    csv += row.join(',') + '\n';
  });

  const totalRow = [
    sanitizeCsvCell('TOTAL KESELURUHAN GUGUS'), '', '', '',
    sanitizeCsvCell(summary.total_cp || 0),
    sanitizeCsvCell(summary.total_rpp || 0),
    sanitizeCsvCell(summary.total_asesmen || 0),
    sanitizeCsvCell(summary.total_program || 0),
    sanitizeCsvCell(summary.total_slide || 0),
    sanitizeCsvCell(summary.total_tts || 0),
    ...(includeOtherCol ? [sanitizeCsvCell(summary.total_other || 0)] : []),
    sanitizeCsvCell(summary.total_generations || 0),
    sanitizeCsvCell(summary.active_teachers_count || 0),
    '', '', '', ''
  ];
  csv += '\n' + totalRow.join(',') + '\n';
  if (summary.total_legacy_uncertain) csv += `${sanitizeCsvCell(`Catatan: ${summary.total_legacy_uncertain} proses lama memiliki klasifikasi historis sebelum pembaruan telemetri.`)}\n`;

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekapitulasi_AI_Sekolah_${String(monthLabel).replace(/\s+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('Laporan Excel/CSV berhasil diunduh!', 'success');
};

window.printLeaderboardReport = function() {
  if (!_lastSchoolAnalyticsData || !_lastSchoolAnalyticsData.leaderboard) {
    showToast('Data analitik belum siap untuk dicetak.', 'error');
    return;
  }

  const data = _lastSchoolAnalyticsData;
  const list = data.leaderboard || [];
  const monthSelect = document.getElementById('school-analytics-month');
  const monthText = monthSelect ? monthSelect.options[monthSelect.selectedIndex]?.text : (data.selected_month || 'Periode Berjalan');
  const summary = data.summary || {};
  const includeOtherCol = (Number(summary.total_other) || 0) > 0;

  const settings = window.state?.settings || {};
  const namaKkg = settings.nama_kkg || 'Kelompok Kerja Guru';
  const kec = settings.kecamatan || '';
  const kab = settings.kabupaten || '';
  const alamat = settings.alamat_sekretariat || [kec ? `Kecamatan ${kec}` : '', kab ? `Kabupaten ${kab}` : ''].filter(Boolean).join(', ');
  const namaKetua = settings.nama_ketua || 'Ketua KKG';
  const nipKetua = settings.nip_ketua || '.............................................';
  const pengawasNama = settings.pengawas_nama || '.....................................................';
  const pengawasNip = settings.pengawas_nip || '.............................................';
  const pengawasInstansi = settings.pengawas_instansi || 'Pengawas Pembina SD';

  const existing = document.getElementById('print-leaderboard-modal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'print-leaderboard-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.className = 'fixed inset-0 z-[10000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fade-in';

  modal.innerHTML = `
    <div class="bg-white text-slate-900 rounded-3xl max-w-5xl w-full p-8 shadow-2xl relative max-h-[90vh] overflow-y-auto print:max-h-none print:shadow-none print:p-0 print:border-none">
      
      <!-- Modal Action Bar (Hidden on print) -->
      <div class="flex items-center justify-between mb-6 pb-4 border-b border-slate-200 print:hidden">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-2xl flex items-center justify-center font-bold border" style="background: var(--color-primary-light); border-color: var(--studio-action-soft); color: var(--color-primary);">
            <i class="fas fa-file-invoice" aria-hidden="true"></i>
          </div>
          <div>
            <h3 class="font-bold text-base text-slate-900 font-display">Pratinjau Cetak Laporan Resmi</h3>
            <p class="text-xs text-slate-500">Format resmi rincian 6 modul AI untuk Pengawas Pembina &amp; Disdik</p>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <button type="button" id="btn-do-print-report" class="px-5 py-2 rounded-full text-white text-xs font-bold transition-opacity hover:opacity-90 shadow flex items-center gap-2 cursor-pointer" style="background: var(--color-primary);">
            <i class="fas fa-print" aria-hidden="true"></i> Cetak / Simpan PDF
          </button>
          <button type="button" id="btn-close-print-report" aria-label="Tutup pratinjau cetak" class="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-sm cursor-pointer">
            <i class="fas fa-times" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <!-- Official Printable Document Body -->
      <div class="p-4 sm:p-8 bg-white border border-slate-200 print:border-none print:p-0 rounded-2xl font-serif text-slate-900" id="official-report-canvas">
        
        <!-- Header / Kop -->
        <div class="text-center pb-4 mb-6 border-b-2 border-double border-slate-900">
          <h2 class="text-base sm:text-lg font-bold uppercase tracking-wider mb-0.5">${escapeHtml(namaKkg.toUpperCase())}</h2>
          <h3 class="text-sm sm:text-base font-bold uppercase text-slate-800 mb-1">PUSAT PENGEMBANGAN PROFESI GURU &amp; TRANSFORMASI DIGITAL</h3>
          <p class="text-xs text-slate-600 italic">${escapeHtml(alamat)}</p>
        </div>

        <!-- Title -->
        <div class="text-center mb-5">
          <h4 class="text-sm sm:text-base font-bold uppercase underline mb-1">LAPORAN REKAPITULASI PEMANFAATAN TEKNOLOGI AI PEMBELAJARAN</h4>
          <p class="text-xs font-sans text-slate-600">Periode Evaluasi: <strong>${escapeHtml(monthText)}</strong> · Sekolah Aktif: <strong>${summary.active_schools_count || 0}/${summary.total_schools_count || 0}</strong> · Guru Aktif: <strong>${summary.active_teachers_count || 0} pendidik</strong></p>
        </div>

        <!-- Ringkasan Gugus 6 Modul + Total -->
        <div class="grid grid-cols-4 sm:grid-cols-7 gap-2 mb-5 text-center font-sans text-xs border border-slate-300 rounded-xl p-3 bg-slate-50/50">
          <div><span class="text-slate-500 block text-[9px] uppercase font-bold">Analisis CP</span><strong class="text-sm font-extrabold text-slate-900">${summary.total_cp || 0}</strong></div>
          <div><span class="text-slate-500 block text-[9px] uppercase font-bold">RPP</span><strong class="text-sm font-extrabold text-slate-900">${summary.total_rpp || 0}</strong></div>
          <div><span class="text-slate-500 block text-[9px] uppercase font-bold">Asesmen</span><strong class="text-sm font-extrabold text-slate-900">${summary.total_asesmen || 0}</strong></div>
          <div><span class="text-slate-500 block text-[9px] uppercase font-bold">Program</span><strong class="text-sm font-extrabold text-slate-900">${summary.total_program || 0}</strong></div>
          <div><span class="text-slate-500 block text-[9px] uppercase font-bold">Slide</span><strong class="text-sm font-extrabold text-slate-900">${summary.total_slide || 0}</strong></div>
          <div><span class="text-slate-500 block text-[9px] uppercase font-bold">TTS</span><strong class="text-sm font-extrabold text-slate-900">${summary.total_tts || 0}</strong></div>
          <div class="border-l border-slate-300"><span class="text-slate-500 block text-[9px] uppercase font-bold">Total AI</span><strong class="text-sm font-extrabold text-slate-900">${summary.total_generations || 0}</strong></div>
        </div>
        ${(includeOtherCol || summary.total_legacy_uncertain) ? `<p class="text-xs font-sans text-slate-600 mb-4">${includeOtherCol ? `Kategori khusus lainnya: ${summary.total_other} proses. ` : ''}${summary.total_legacy_uncertain ? `${summary.total_legacy_uncertain} catatan lama berasal dari data historis sebelum pembaruan telemetri.` : ''}</p>` : ''}

        <!-- Table -->
        <table class="w-full text-left text-[11px] border-collapse border border-slate-900 font-sans mb-8">
          <thead>
            <tr class="bg-slate-100 text-slate-900 font-bold border-b border-slate-900 text-center">
              <th class="border border-slate-900 p-1.5 w-8">No</th>
              <th class="border border-slate-900 p-1.5 text-left">Nama Satuan Pendidikan</th>
              <th class="border border-slate-900 p-1.5 w-11">CP</th>
              <th class="border border-slate-900 p-1.5 w-11">RPP</th>
              <th class="border border-slate-900 p-1.5 w-14">Asesmen</th>
              <th class="border border-slate-900 p-1.5 w-14">Program</th>
              <th class="border border-slate-900 p-1.5 w-11">Slide</th>
              <th class="border border-slate-900 p-1.5 w-11">TTS</th>
              ${includeOtherCol ? '<th class="border border-slate-900 p-1.5 w-12">Lain</th>' : ''}
              <th class="border border-slate-900 p-1.5 w-12 font-extrabold">Total</th>
              <th class="border border-slate-900 p-1.5 w-16">Guru Aktif</th>
              <th class="border border-slate-900 p-1.5 text-left">Pendidik Paling Aktif</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((s, i) => `
              <tr class="border-b border-slate-400">
                <td class="border border-slate-900 p-1.5 text-center">${i + 1}</td>
                <td class="border border-slate-900 p-1.5 font-semibold">${escapeHtml(s.nama)}</td>
                <td class="border border-slate-900 p-1.5 text-center">${s.total_cp || 0}</td>
                <td class="border border-slate-900 p-1.5 text-center">${s.total_rpp || 0}</td>
                <td class="border border-slate-900 p-1.5 text-center">${s.total_asesmen || 0}</td>
                <td class="border border-slate-900 p-1.5 text-center">${s.total_program || 0}</td>
                <td class="border border-slate-900 p-1.5 text-center">${s.total_slide || 0}</td>
                <td class="border border-slate-900 p-1.5 text-center">${s.total_tts || 0}</td>
                ${includeOtherCol ? `<td class="border border-slate-900 p-1.5 text-center">${s.total_other || 0}</td>` : ''}
                <td class="border border-slate-900 p-1.5 text-center font-bold text-slate-900">${s.total_all || 0}</td>
                <td class="border border-slate-900 p-1.5 text-center">${s.active_teachers_count || 0}${typeof s.participation_pct === 'number' ? ` (${s.participation_pct}%)` : ''}</td>
                <td class="border border-slate-900 p-1.5">${s.top_teacher?.nama ? `${escapeHtml(s.top_teacher.nama)} (${s.top_teacher.count}x)` : '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <!-- Signature Section -->
        <div class="grid grid-cols-2 gap-8 text-center text-xs font-sans pt-6 border-t border-slate-200">
          <div>
            <p class="mb-1 text-slate-500">Mengetahui,</p>
            <p class="font-bold text-slate-900 mb-16">${escapeHtml(pengawasInstansi)}</p>
            <p class="font-bold underline text-slate-900">${escapeHtml(pengawasNama)}</p>
            <p class="text-slate-500">NIP. ${escapeHtml(pengawasNip)}</p>
          </div>
          <div>
            <p class="mb-1 text-slate-500">${escapeHtml(kec || 'Sekretariat')}, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
            <p class="font-bold text-slate-900 mb-16">Ketua ${escapeHtml(namaKkg)}</p>
            <p class="font-bold underline text-slate-900">${escapeHtml(namaKetua)}</p>
            <p class="text-slate-500">NIP. ${escapeHtml(nipKetua)}</p>
          </div>
        </div>

      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const closeModal = () => {
    document.removeEventListener('keydown', onEsc);
    modal.remove();
  };
  const onEsc = (e) => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', onEsc);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
  document.getElementById('btn-close-print-report')?.addEventListener('click', closeModal);
  document.getElementById('btn-do-print-report')?.addEventListener('click', () => {
    const canvasEl = document.getElementById('official-report-canvas');
    if (!canvasEl) { window.print(); return; }
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) { iframe.remove(); window.print(); return; }

    let printed = false;
    let cleaned = false;
    const cleanupIframe = () => {
      if (cleaned) return;
      cleaned = true;
      iframe.remove();
    };
    const triggerPrint = () => {
      if (printed) return;
      printed = true;
      try {
        const win = iframe.contentWindow;
        if (!win) { cleanupIframe(); return; }
        win.addEventListener('afterprint', cleanupIframe, { once: true });
        win.focus();
        win.print();
      } finally {
        setTimeout(cleanupIframe, 15000);
      }
    };

    iframe.onload = triggerPrint;
    doc.open();
    doc.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Laporan Resmi AI KKG</title><link rel="stylesheet" href="/static/style.css"><style>@page{size:A4 landscape;margin:12mm;}body{background:#fff;color:#0f172a;margin:0;padding:0;}</style></head><body>${canvasEl.outerHTML}</body></html>`);
    doc.close();
    if (doc.readyState === 'complete') {
      setTimeout(triggerPrint, 120);
    }
  });
};

// ============================================
// Enterprise Wave 2: FinOps AI, Quotas, R2 Storage & D1 Backup Panel
// ============================================

function formatBytesShort(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

let cachedFinopsQuotas = [];

function applyQuotaFormForTarget(targetKey) {
  const normalized = targetKey === '*' ? '*' : String(targetKey || '*').trim().toLowerCase().replace(/\s+/g, ' ');
  const found = cachedFinopsQuotas.find(q => q.school_key === normalized)
    || cachedFinopsQuotas.find(q => q.school_key === '*')
    || { daily_request_limit: 150, monthly_request_limit: 3000, monthly_token_limit: 6000000, monthly_budget_usd: 15, is_enabled: 0 };

  const cb = document.getElementById('finops-quota-enabled');
  const daily = document.getElementById('finops-quota-daily');
  const monthly = document.getElementById('finops-quota-monthly');
  const tokens = document.getElementById('finops-quota-tokens');
  const budget = document.getElementById('finops-quota-budget');
  if (cb) cb.checked = Boolean(found.is_enabled);
  if (daily) daily.value = String(found.daily_request_limit ?? 150);
  if (monthly) monthly.value = String(found.monthly_request_limit ?? 3000);
  if (tokens) tokens.value = String(found.monthly_token_limit ?? 6000000);
  if (budget) budget.value = String(found.monthly_budget_usd ?? 15);
}

window.onSelectFinopsQuotaTarget = function onSelectFinopsQuotaTarget(value) {
  applyQuotaFormForTarget(value);
};

window.loadEnterpriseOpsPanel = async function loadEnterpriseOpsPanel(force = false) {
  if (isOperatorMode()) return;
  const panelEl = document.getElementById('admin-enterprise-ops-section');
  if (!panelEl) return;
  if (panelEl.dataset.loaded === '1' && !force) return;
  panelEl.dataset.loaded = '1';

  try {
    const [finopsRes, storageRes, backupRes] = await Promise.all([
      api('/admin/ai/finops?days=30').catch(() => null),
      api('/admin/storage/summary').catch(() => null),
      api('/admin/backup/history?limit=5').catch(() => null),
    ]);

    const finops = finopsRes?.data;
    const truncatedBanner = document.getElementById('finops-truncated-warning');
    if (truncatedBanner) {
      const isTruncated = Boolean(finops?.truncated);
      truncatedBanner.classList.toggle('hidden', !isTruncated);
      if (isTruncated && finops?.row_limit) {
        const span = truncatedBanner.querySelector('span');
        if (span) {
          span.innerHTML = `<strong>Data Parsial (Terpotong):</strong> Jumlah log AI pada periode ini mencapai batas pemindaian maksimum (${Number(finops.row_limit).toLocaleString('id-ID')} baris). Estimasi biaya &amp; breakdown di bawah hanya mencerminkan catatan terbaru.`;
        }
      }
    }

    if (finops?.totals) {
      const t = finops.totals;
      const setEl = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
      setEl('finops-total-requests', Number(t.requests || 0).toLocaleString('id-ID'));
      setEl('finops-avg-duration', `Rata-rata ${Number(t.avg_duration_ms || 0).toLocaleString('id-ID')} ms`);
      setEl('finops-total-tokens', Number(t.total_tokens || 0).toLocaleString('id-ID'));
      setEl('finops-token-split', `In: ${Number(t.prompt_tokens || 0).toLocaleString('id-ID')} · Out: ${Number(t.completion_tokens || 0).toLocaleString('id-ID')}`);
      setEl('finops-cost-idr', `Rp ${Number(t.estimated_cost_idr || 0).toLocaleString('id-ID')}`);
      setEl('finops-cost-usd', `$${Number(t.estimated_cost_usd || 0).toFixed(4)} USD`);
      setEl('finops-failover-count', Number(t.failover_count || 0).toLocaleString('id-ID'));
      setEl('finops-failover-rate', `${Number(t.failover_rate_pct || 0)}% dari total`);

      // Render Breakdown per Provider
      const byProviderBox = document.getElementById('finops-by-provider-box');
      if (byProviderBox) {
        const providers = Array.isArray(finops.by_provider) ? finops.by_provider : [];
        if (providers.length === 0) {
          byProviderBox.innerHTML = '<p class="text-slate-400 dark:text-slate-500 italic py-2">Belum ada log penggunaan provider AI pada periode ini.</p>';
        } else {
          byProviderBox.innerHTML = `
            <table class="w-full text-left text-[11px]">
              <thead class="text-[10px] uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th class="py-1.5 pr-2">Provider / Model</th>
                  <th class="py-1.5 px-2 text-right">Req</th>
                  <th class="py-1.5 px-2 text-right">Token</th>
                  <th class="py-1.5 pl-2 text-right">Biaya</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-700/70">
                ${providers.map((item) => `
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/80">
                    <td class="py-2 pr-2">
                      <div class="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[170px]" title="${escapeHtml(item.ai_provider)}">${escapeHtml(item.ai_provider || '-')}</div>
                      <div class="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate max-w-[170px]" title="${escapeHtml(item.model_name || '-')}">${escapeHtml(item.model_name || '-')}${Number(item.failovers || 0) > 0 ? ` · <span class="text-amber-600 dark:text-amber-400 font-semibold">${Number(item.failovers)} failover</span>` : ''}</div>
                    </td>
                    <td class="py-2 px-2 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">${Number(item.requests || 0).toLocaleString('id-ID')}</td>
                    <td class="py-2 px-2 text-right font-mono text-slate-600 dark:text-slate-300">${Number(item.total_tokens || 0).toLocaleString('id-ID')}</td>
                    <td class="py-2 pl-2 text-right font-mono whitespace-nowrap">
                      <div class="font-semibold text-emerald-700 dark:text-emerald-400">Rp ${Number(item.cost_idr || 0).toLocaleString('id-ID')}</div>
                      <div class="text-[10px] text-slate-400">$${Number(item.cost_usd || 0).toFixed(4)}</div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `;
        }
      }

      // Render Breakdown per Sekolah
      const bySchoolBox = document.getElementById('finops-by-school-box');
      if (bySchoolBox) {
        const schools = Array.isArray(finops.by_school) ? finops.by_school : [];
        if (schools.length === 0) {
          bySchoolBox.innerHTML = '<p class="text-slate-400 dark:text-slate-500 italic py-2">Belum ada konsumsi AI per sekolah pada periode ini.</p>';
        } else {
          bySchoolBox.innerHTML = `
            <table class="w-full text-left text-[11px]">
              <thead class="text-[10px] uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th class="py-1.5 pr-2">Sekolah</th>
                  <th class="py-1.5 px-2 text-right">Req</th>
                  <th class="py-1.5 px-2 text-right">Token</th>
                  <th class="py-1.5 pl-2 text-right">Biaya / Kuota</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 dark:divide-slate-700/70">
                ${schools.map((s) => {
                  const utilPct = Number(s.quota_utilization_pct || 0);
                  const hasQuota = Boolean(s.quota_enabled && Number(s.quota_request_limit || 0) > 0);
                  const quotaCls = utilPct >= 90
                    ? 'text-rose-600 dark:text-rose-400'
                    : (utilPct >= 70 ? 'text-amber-600 dark:text-amber-400' : 'text-teal-700 dark:text-teal-400');
                  return `
                  <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/80">
                    <td class="py-2 pr-2 font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[170px]" title="${escapeHtml(s.sekolah)}">${escapeHtml(s.sekolah || 'Belum Diatur')}</td>
                    <td class="py-2 px-2 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">${Number(s.requests || 0).toLocaleString('id-ID')}</td>
                    <td class="py-2 px-2 text-right font-mono text-slate-600 dark:text-slate-300">${Number(s.total_tokens || 0).toLocaleString('id-ID')}</td>
                    <td class="py-2 pl-2 text-right font-mono whitespace-nowrap">
                      <div class="font-semibold text-emerald-700 dark:text-emerald-400">Rp ${Number(s.cost_idr || 0).toLocaleString('id-ID')}</div>
                      ${hasQuota ? `<div class="text-[10px] font-semibold ${quotaCls}">Kuota: ${utilPct}% (${Number(s.requests || 0)}/${Number(s.quota_request_limit)})</div>` : `<div class="text-[10px] text-slate-400">$${Number(s.cost_usd || 0).toFixed(4)}</div>`}
                    </td>
                  </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          `;
        }
      }

      cachedFinopsQuotas = Array.isArray(finops.quotas) ? finops.quotas : [];
      const targetSelect = document.getElementById('finops-quota-target');
      if (targetSelect) {
        const currentSelected = targetSelect.value || '*';
        const schoolOptions = new Map([['*', 'Default Semua Sekolah (Gugus)']]);
        for (const q of cachedFinopsQuotas) {
          if (q.school_key && q.school_key !== '*') schoolOptions.set(q.school_key, `${q.school_label} (Override)`);
        }
        for (const s of finops.by_school || []) {
          const k = String(s.sekolah || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (k && k !== 'belum diatur' && !schoolOptions.has(k)) schoolOptions.set(k, s.sekolah);
        }
        targetSelect.innerHTML = [...schoolOptions.entries()]
          .map(([k, label]) => `<option value="${escapeHtml(k)}"${k === currentSelected ? ' selected' : ''}>${escapeHtml(label)}</option>`)
          .join('');
        applyQuotaFormForTarget(targetSelect.value || '*');
      }
    }

    const storageBox = document.getElementById('storage-summary-box');
    const st = storageRes?.data;
    if (storageBox && st) {
      const cacheInfo = st.image_cache || { objects: 0, bytes: 0, truncated: false };
      const pendingGcCount = Number(st.pending_r2_gc || 0);
      storageBox.innerHTML = `
        <div class="flex justify-between gap-2"><span>Di R2 (Hemat D1):</span><strong class="text-sky-700 dark:text-sky-400">${st.r2_assets} aset (${formatBytesShort(st.r2_bytes)})</strong></div>
        <div class="flex justify-between gap-2"><span>BLOB Lama di D1:</span><strong class="${st.d1_blob_assets > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}">${st.d1_blob_assets} aset (${formatBytesShort(st.d1_blob_bytes)})</strong></div>
        <div class="flex justify-between gap-2"><span>Cache Gambar AI R2:</span><strong class="text-teal-700 dark:text-teal-400">${cacheInfo.objects || 0}${cacheInfo.truncated ? '+' : ''} topik (${formatBytesShort(cacheInfo.bytes || 0)})</strong></div>
        <div class="flex justify-between gap-2"><span>Aset Yatim (GC):</span><strong class="text-slate-900 dark:text-slate-100">${st.orphan_assets} aset (${formatBytesShort(st.orphan_bytes)})</strong></div>
        <div class="flex justify-between gap-2"><span>Antrean GC R2 Tertunda:</span><strong class="${pendingGcCount > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}">${pendingGcCount} objek</strong></div>
        ${cacheInfo.truncated ? '<p class="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-2 py-1 mt-1"><i class="fas fa-circle-info mr-1" aria-hidden="true"></i>Hitungan cache gambar R2 terpotong di batas pemindaian.</p>' : ''}
      `;
    }

    const backupBox = document.getElementById('backup-history-box');
    const bk = backupRes?.data;
    if (backupBox && bk) {
      const runs = bk.runs || [];
      if (!runs.length) {
        backupBox.innerHTML = '<p class="text-slate-400 dark:text-slate-500 italic">Belum ada snapshot tercatat. Backup mingguan otomatis berjalan tiap Minggu 02.00 WIB.</p>';
      } else {
        backupBox.innerHTML = runs.map(r => {
          const isPruned = String(r.notes || '').includes('[pruned]');
          const statusCls = r.status === 'failed'
            ? 'text-rose-600 dark:text-rose-400'
            : (isPruned ? 'text-slate-400 dark:text-slate-500 line-through' : 'text-emerald-700 dark:text-emerald-400');
          const statusLabel = r.status === 'failed'
            ? 'GAGAL'
            : `${formatBytesShort(r.size_bytes)}${isPruned ? ' · dirotasi' : ''}`;
          return `
          <div class="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-700/70 last:border-0">
            <span class="truncate ${isPruned ? 'text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-200'}" title="${escapeHtml(r.r2_key)}">${escapeHtml(formatDateTime(r.created_at))}</span>
            <span class="shrink-0 font-mono text-[11px] ${statusCls}">${statusLabel}</span>
          </div>
        `;
        }).join('');
      }
    }
  } catch (err) {
    panelEl.dataset.loaded = '0';
    console.error('Failed to load Enterprise Ops panel:', err);
  }
};

window.saveDefaultAiQuota = async function saveDefaultAiQuota() {
  try {
    const targetEl = document.getElementById('finops-quota-target');
    const schoolKey = targetEl?.value || '*';
    const selectedLabel = targetEl?.options?.[targetEl.selectedIndex]?.textContent?.replace(/\s*\(Override\)$/, '') || 'Default Semua Sekolah (Gugus)';
    const payload = {
      school_key: schoolKey,
      school_label: schoolKey === '*' ? 'Default Semua Sekolah (Gugus)' : selectedLabel,
      is_enabled: Boolean(document.getElementById('finops-quota-enabled')?.checked),
      daily_request_limit: Number(document.getElementById('finops-quota-daily')?.value || 150),
      monthly_request_limit: Number(document.getElementById('finops-quota-monthly')?.value || 3000),
      monthly_token_limit: Number(document.getElementById('finops-quota-tokens')?.value || 6000000),
      monthly_budget_usd: Number(document.getElementById('finops-quota-budget')?.value || 15),
    };
    await api('/admin/ai/quotas', { method: 'PUT', body: payload });
    moduleToast('finops', `Kebijakan kuota AI (${payload.school_label}) berhasil disimpan`, 'success');
    await window.loadEnterpriseOpsPanel(true);
  } catch (err) {
    moduleToast('finops', err?.message || 'Gagal menyimpan kuota AI', 'error');
  }
};

window.triggerMigrateBlobsToR2 = async function triggerMigrateBlobsToR2() {
  const btn = document.getElementById('btn-migrate-r2');
  if (btn) btn.disabled = true;
  try {
    const res = await api('/admin/storage/migrate-r2', { method: 'POST', body: { limit: 25 } });
    const d = res?.data || {};
    moduleToast('storage', `Migrasi R2 selesai: ${d.migrated || 0} aset (${formatBytesShort(d.bytes_offloaded || 0)})`, 'success');
    await window.loadEnterpriseOpsPanel(true);
  } catch (err) {
    moduleToast('storage', err?.message || 'Gagal memigrasikan aset ke R2', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.triggerStorageGc = async function triggerStorageGc() {
  const btn = document.getElementById('btn-gc-orphans');
  if (btn) btn.disabled = true;
  try {
    const res = await api('/admin/storage/gc', { method: 'POST', body: { older_than_hours: 24, limit: 100 } });
    const d = res?.data || {};
    moduleToast('storage', `GC selesai: ${d.deleted_rows || 0} aset yatim dihapus (${formatBytesShort(d.freed_logical_bytes || 0)})`, 'success');
    await window.loadEnterpriseOpsPanel(true);
  } catch (err) {
    moduleToast('storage', err?.message || 'Gagal menjalankan pembersihan aset yatim', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.triggerPurgeImageCache = async function triggerPurgeImageCache(purgeAll = true) {
  const ok = await confirm(
    purgeAll
      ? 'Bersihkan seluruh objek Cache Gambar AI di Cloudflare R2?\n\nGambar soal/slide untuk permintaan berikutnya akan di-generate ulang saat dibutuhkan.'
      : 'Bersihkan objek Cache Gambar AI di Cloudflare R2 yang sudah kedaluwarsa?',
    'Purge Image Cache R2'
  );
  if (!ok) return;

  const btn = document.getElementById('btn-purge-image-cache');
  if (btn) btn.disabled = true;
  try {
    const res = await api('/admin/storage/image-cache/purge', {
      method: 'POST',
      body: { all: Boolean(purgeAll) },
    });
    const d = res?.data || {};
    moduleToast(
      'storage',
      res?.message || `Cache gambar R2 dibersihkan: ${d.deleted || 0} dari ${d.scanned || 0} objek dihapus`,
      'success'
    );
    await window.loadEnterpriseOpsPanel(true);
  } catch (err) {
    moduleToast('storage', err?.message || 'Gagal membersihkan cache gambar R2', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.triggerCreateBackupSnapshot = async function triggerCreateBackupSnapshot() {
  const btn = document.getElementById('btn-create-backup');
  if (btn) btn.disabled = true;
  try {
    const res = await api('/admin/backup/snapshot', { method: 'POST', body: {} });
    const d = res?.data || {};
    moduleToast('backup', `Snapshot D1 tersimpan ke R2 (${formatBytesShort(d.size_bytes || 0)}, ${d.row_count || 0} baris)`, 'success');
    await window.loadEnterpriseOpsPanel(true);
  } catch (err) {
    moduleToast('backup', err?.message || 'Gagal membuat snapshot backup D1', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};


