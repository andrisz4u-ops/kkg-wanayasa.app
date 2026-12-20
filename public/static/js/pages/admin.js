
import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHtml, showToast, formatDate, formatDateTime, skeletonTable, debounce } from '../utils.js';


import './admin-modules/shared-state.js';
import './admin-modules/ui.js';
import './admin-modules/dashboard.js';
import './admin-modules/settings.js';
import './admin-modules/users.js';
import './admin-modules/logs.js';
import './admin-modules/templates.js';
import './admin-modules/sekolah.js';
import './admin-modules/ai-providers.js';
import './admin-modules/cp.js';

export async function renderAdmin() {
  const { renderAdminLayout } = await import('../layouts/admin.js');

  if (!state.user || !['super_admin', 'admin', 'operator'].includes(state.user.role)) {
    return renderAdminLayout('', 'access-denied');
  }

  // Trigger single coordinated admin initialization (no double-fetch; guarded if user navigated away)
  setTimeout(() => {
    if (state.currentPage !== 'admin') return;
    if (window.initAdminData) {
      window.initAdminData();
    } else if (window.switchAdminTab) {
      window.switchAdminTab(state.currentAdminTab || 'dashboard', { replaceHistory: true });
    }
  }, 50);

  const innerContent = `
    <!--Dashboard Tab -->
      <div id="panel-dashboard" class="animate-fade-in space-y-6">
        <div class="ui-admin-actions rounded-3xl border px-6 md:px-8 py-5 shadow-xs relative overflow-hidden">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 relative z-10">
            <div>
              <div class="flex flex-wrap items-center gap-2.5">
                <h2 class="text-xl font-display font-semibold tracking-tight text-white">Tindakan cepat</h2>
                <span id="dashboard-mode-label" class="inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-semibold tracking-wide">Mode Admin Utama</span>
              </div>
              <p class="mt-1 max-w-2xl leading-relaxed text-xs sm:text-sm">Akses langsung pengelolaan anggota, sekolah, dokumen KKG, dan audit sistem.</p>
            </div>
            <div class="flex flex-wrap gap-2 text-xs">
              <button type="button" data-admin-only="true" onclick="showAddUserModal()" class="px-3.5 py-2 rounded-xl transition-colors font-semibold tracking-tight shadow-xs cursor-pointer">
                <i class="fas fa-user-plus mr-1.5" aria-hidden="true"></i>User Baru
              </button>
              <button type="button" onclick="showAddSekolahModal()" class="px-3.5 py-2 rounded-xl border transition-colors font-medium cursor-pointer">
                <i class="fas fa-school mr-1.5" aria-hidden="true"></i>Data Sekolah
              </button>
              <button type="button" onclick="navigate('surat')" class="px-3.5 py-2 rounded-xl border transition-colors font-medium cursor-pointer">
                <i class="fas fa-envelope-open-text mr-1.5" aria-hidden="true"></i>Buat Surat
              </button>
              <button type="button" onclick="navigate('proker')" class="px-3.5 py-2 rounded-xl border transition-colors font-medium cursor-pointer">
                <i class="fas fa-tasks mr-1.5" aria-hidden="true"></i>Proker
              </button>
              <button type="button" onclick="navigate('laporan')" class="px-3.5 py-2 rounded-xl border transition-colors font-medium cursor-pointer">
                <i class="fas fa-file-contract mr-1.5" aria-hidden="true"></i>Laporan
              </button>
              <button type="button" data-admin-only="true" onclick="switchAdminTab('profil')" class="px-3.5 py-2 rounded-xl border transition-colors font-medium cursor-pointer">
                <i class="fas fa-building mr-1.5" aria-hidden="true"></i>Profil KKG
              </button>
              <button type="button" data-admin-only="true" onclick="switchAdminTab('logs')" class="px-3.5 py-2 rounded-xl border transition-colors font-medium cursor-pointer">
                <i class="fas fa-history mr-1.5" aria-hidden="true"></i>Audit Log
              </button>
              <button type="button" onclick="navigate('home')" class="px-3.5 py-2 rounded-xl border transition-colors font-medium cursor-pointer">
                <i class="fas fa-arrow-up-right-from-square mr-1.5" aria-hidden="true"></i>Beranda
              </button>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div class="bg-white/95 rounded-3xl p-6 border border-slate-200/80 shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 group">
            <div class="flex items-center justify-between mb-4">
              <span class="w-12 h-12 rounded-2xl bg-slate-100/70 border border-slate-200/70 text-slate-900 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-200"><i class="fas fa-chalkboard-teacher text-lg" aria-hidden="true"></i></span>
              <span class="px-2.5 py-1 rounded-full border border-slate-200/70 bg-slate-100/60 text-[10px] uppercase tracking-widest font-semibold text-slate-600">Anggota Aktif</span>
            </div>
            <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Guru</p>
            <h3 class="text-4xl font-display font-semibold tracking-tighter text-slate-900" id="total-guru">...</h3>
          </div>

          <div class="bg-white/95 rounded-3xl p-6 border border-slate-200/80 shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 group">
            <div class="flex items-center justify-between mb-4">
              <span class="w-12 h-12 rounded-2xl bg-slate-100/70 border border-slate-200/70 text-slate-900 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-200"><i class="fas fa-file-signature text-lg" aria-hidden="true"></i></span>
              <span class="px-2.5 py-1 rounded-full border border-slate-200/70 bg-slate-100/60 text-[10px] uppercase tracking-widest font-semibold text-slate-600">Dokumen</span>
            </div>
            <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Surat Dibuat</p>
            <h3 class="text-4xl font-display font-semibold tracking-tighter text-slate-900" id="total-surat">...</h3>
          </div>

          <div class="bg-white/95 rounded-3xl p-6 border border-slate-200/80 shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 group">
            <div class="flex items-center justify-between mb-4">
              <span class="w-12 h-12 rounded-2xl bg-slate-100/70 border border-slate-200/70 text-slate-900 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-200"><i class="fas fa-tasks text-lg" aria-hidden="true"></i></span>
              <span class="px-2.5 py-1 rounded-full border border-slate-200/70 bg-slate-100/60 text-[10px] uppercase tracking-widest font-semibold text-slate-600">Perencanaan</span>
            </div>
            <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Program Kerja</p>
            <h3 class="text-4xl font-display font-semibold tracking-tighter text-slate-900" id="total-proker">...</h3>
          </div>

          <div class="bg-white/95 rounded-3xl p-6 border border-slate-200/80 shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 group">
            <div class="flex items-center justify-between mb-4">
              <span class="w-12 h-12 rounded-2xl bg-slate-100/70 border border-slate-200/70 text-slate-900 flex items-center justify-center group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-200"><i class="fas fa-calendar-check text-lg" aria-hidden="true"></i></span>
              <span class="px-2.5 py-1 rounded-full border border-slate-200/70 bg-slate-100/60 text-[10px] uppercase tracking-widest font-semibold text-slate-600">Agenda</span>
            </div>
            <p class="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Total Kegiatan</p>
            <h3 class="text-4xl font-display font-semibold tracking-tighter text-slate-900" id="total-kegiatan">...</h3>
          </div>
        </div>

        <div class="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div class="rounded-3xl border border-slate-200/80 dark:border-slate-700 bg-white/95 dark:bg-slate-900 px-5 py-4 shadow-xs hover:shadow-md transition-shadow">
            <p id="metric-new-users-label" class="text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold mb-1">User Baru (30 Hari Terakhir)</p>
            <p class="text-2xl font-display tracking-tight font-semibold text-slate-900 dark:text-slate-100" id="metric-new-users">0</p>
          </div>
          <div class="rounded-3xl border border-slate-200/80 dark:border-slate-700 bg-white/95 dark:bg-slate-900 px-5 py-4 shadow-xs hover:shadow-md transition-shadow">
            <p class="text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold mb-1">User Aktif Hari Ini</p>
            <p class="text-2xl font-display tracking-tight font-semibold text-slate-900 dark:text-slate-100" id="metric-active-users">0</p>
          </div>
          <div class="rounded-3xl border border-amber-200/80 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 px-5 py-4 shadow-xs hover:shadow-md transition-shadow">
            <p class="text-[10px] uppercase tracking-widest text-amber-800 dark:text-amber-300 font-semibold mb-1">Menunggu Persetujuan</p>
            <p class="text-2xl font-display tracking-tight font-semibold text-amber-900 dark:text-amber-200" id="metric-pending-users">0</p>
          </div>
          <div class="rounded-3xl border border-slate-200/80 dark:border-slate-700 bg-white/95 dark:bg-slate-900 px-5 py-4 shadow-xs hover:shadow-md transition-shadow">
            <p class="text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold mb-1">Total Konten</p>
            <p class="text-2xl font-display tracking-tight font-semibold text-slate-900 dark:text-slate-100" id="metric-content-total">0</p>
          </div>
        </div>

        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div class="flex items-center gap-2 text-xs">
            <span class="text-slate-600 font-semibold uppercase tracking-widest text-[10px] mr-2">Periode Dashboard</span>
            <button type="button" id="dash-period-7" onclick="setDashboardPeriod(7)" class="px-4 py-2 rounded-full border border-slate-200/70 bg-white/95 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors font-medium cursor-pointer">7 Hari</button>
            <button type="button" id="dash-period-30" onclick="setDashboardPeriod(30)" class="px-4 py-2 rounded-full border border-slate-200/70 bg-white/95 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors font-medium cursor-pointer">30 Hari</button>
            <button type="button" id="dash-period-90" onclick="setDashboardPeriod(90)" class="px-4 py-2 rounded-full border border-slate-200/70 bg-white/95 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors font-medium cursor-pointer">90 Hari</button>
          </div>
          <div class="flex items-center gap-2 text-xs">
            <span class="text-slate-600 font-semibold uppercase tracking-widest text-[10px] mr-2">Kepadatan Tabel</span>
            <button type="button" id="density-comfort-btn" onclick="setAdminDensity('comfortable')" class="px-4 py-2 rounded-full border border-slate-200/70 bg-white/95 text-slate-600 hover:bg-indigo-600 hover:text-white transition-colors font-medium cursor-pointer">Nyaman</button>
            <button type="button" id="density-compact-btn" onclick="setAdminDensity('compact')" class="px-4 py-2 rounded-full border border-slate-200/70 bg-white/95 text-slate-600 hover:bg-indigo-600 hover:text-white transition-colors font-medium cursor-pointer">Ringkas</button>
          </div>
        </div>

        <div data-admin-only="true" class="bg-white/95 rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
          <div class="flex items-center justify-between gap-4 flex-wrap">
            <h3 class="font-display font-semibold text-slate-900 tracking-tight">SLA Operasional</h3>
            <div class="flex items-center gap-3">
              <label for="sla-threshold-input" class="text-[10px] uppercase font-semibold text-slate-500 tracking-widest">Ambang pending</label>
              <input id="sla-threshold-input" type="number" min="1" class="w-20 px-3 py-1.5 rounded-xl border border-slate-200/80 bg-slate-50 text-xs font-medium" />
              <button type="button" onclick="setSlaPendingThreshold()" class="px-4 py-1.5 rounded-xl text-xs font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer" style="background: var(--color-primary);">Terapkan</button>
            </div>
            <div id="sla-overview" class="flex flex-wrap gap-2"></div>
          </div>
        </div>

        <div class="grid xl:grid-cols-3 gap-6">
          <div class="xl:col-span-2 space-y-6">
            <div class="bg-white/95 rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs">
              <div class="flex items-center justify-between mb-6">
                <h3 class="font-display text-xl font-semibold text-slate-900 tracking-tighter">To-Do Operasional Hari Ini</h3>
                <span class="px-3 py-1 rounded-full bg-slate-100/70 border border-slate-200/70 text-[10px] uppercase font-semibold tracking-widest text-slate-700">Auto-generated</span>
              </div>
              <div id="dashboard-task-list" class="space-y-4">
                <div class="animate-pulse space-y-3">
                  <div class="h-14 bg-slate-100/60 rounded-2xl w-full"></div>
                  <div class="h-14 bg-slate-100/60 rounded-2xl w-full"></div>
                </div>
              </div>
            </div>

            <div class="bg-white/95 rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs">
              <div class="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
                <div>
                  <h3 class="font-display text-xl font-semibold text-slate-900 tracking-tighter">Tren Aktivitas</h3>
                  <p class="text-xs text-slate-500 mt-0.5">Perbandingan tren Generasi AI, Absensi KKG, dan Surat Dinas</p>
                </div>
                <div class="flex items-center gap-3 text-xs">
                  <select id="dashboard-trend-select" onchange="setDashboardTrendPeriod(this.value)" class="px-4 py-2 rounded-full border border-slate-200/80 bg-slate-50 text-slate-900 font-medium outline-none cursor-pointer">
                    <option value="weekly" selected>Mingguan</option>
                    <option value="monthly">Bulanan</option>
                  </select>
                  <span class="flex items-center gap-1.5 px-3 py-2 rounded-full border border-slate-200/70 bg-white text-[10px] uppercase tracking-widest font-semibold text-slate-500"><i class="fas fa-sync-alt animate-spin-slow" aria-hidden="true"></i> 30s</span>
                </div>
              </div>
              <div class="h-[340px]"><canvas id="activity-chart"></canvas></div>
            </div>
          </div>

          <div class="space-y-6">
            <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
              <div class="flex items-center justify-between mb-6">
                <h3 class="font-display text-xl font-semibold text-slate-900 tracking-tighter">Persetujuan User</h3>
                <button onclick="switchAdminTab('users')" class="text-xs font-semibold text-slate-900 hover:underline">Kelola User</button>
              </div>
              <div id="pending-approval-list" class="space-y-4">
                <div class="animate-pulse space-y-3">
                  <div class="h-20 bg-slate-100/50 backdrop-blur-md rounded-2xl w-full"></div>
                  <div class="h-20 bg-slate-100/50 backdrop-blur-md rounded-2xl w-full"></div>
                </div>
              </div>
            </div>

            <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md flex-1">
              <div class="flex flex-col xl:flex-row xl:items-center justify-between mb-6 gap-4">
                <h3 class="font-display text-xl font-semibold text-slate-900 tracking-tighter">Log Aktivitas</h3>
                <div class="flex items-center gap-3">
                  <select id="dashboard-activity-select" onchange="setDashboardActivityWindow(this.value)" class="px-3 py-1.5 rounded-full text-xs font-medium border border-slate-200/70 bg-slate-100/50 backdrop-blur-md text-slate-900 focus:ring-1 focus:ring-[#111111] outline-none cursor-pointer">
                    <option value="1">1 Hari</option>
                    <option value="7" selected>7 Hari</option>
                    <option value="30">30 Hari</option>
                  </select>
                  <button data-admin-only="true" onclick="switchAdminTab('logs')" class="w-8 h-8 rounded-full border border-slate-200/70 bg-white/95 backdrop-blur-xl hover:bg-indigo-600 hover:text-white transition-colors flex items-center justify-center text-slate-600" title="Audit Log Lengkap"><i class="fas fa-external-link-alt text-[10px]"></i></button>
                </div>
              </div>
              <div id="dashboard-recent-logs" class="space-y-4">
                <div class="animate-pulse space-y-3">
                  <div class="h-16 bg-slate-100/50 backdrop-blur-md rounded-2xl w-full"></div>
                  <div class="h-16 bg-slate-100/50 backdrop-blur-md rounded-2xl w-full"></div>
                  <div class="h-16 bg-slate-100/50 backdrop-blur-md rounded-2xl w-full"></div>
                </div>
              </div>
            </div>

            <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
              <h3 class="font-display text-xl font-semibold text-slate-900 tracking-tighter mb-6">Distribusi Anggota</h3>
              <div class="h-64 relative"><canvas id="member-chart"></canvas></div>
            </div>
          </div>
        </div>

        <!-- ═══════════════════════════════════════════════════════════════════════════ -->
        <!-- SCHOOL AI USAGE LEADERBOARD & ANALYTICS                                     -->
        <!-- ═══════════════════════════════════════════════════════════════════════════ -->
        <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-6 sm:p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4 border-b border-slate-100 pb-5">
            <div>
              <div class="flex items-center gap-3">
                <span class="w-10 h-10 rounded-2xl flex items-center justify-center text-base font-bold shadow-sm border" style="background: var(--color-primary-light); border-color: var(--studio-action-soft); color: var(--color-primary);">
                  <i class="fas fa-trophy" aria-hidden="true"></i>
                </span>
                <div>
                  <h3 class="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Peringkat Penggunaan AI per Sekolah</h3>
                  <p class="text-xs text-slate-500 font-normal mt-0.5">Rincian aktivitas AI pada 6 modul utama: Analisis CP, RPP, Asesmen, Program Sekolah, Slide, dan TTS.</p>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-2 text-xs self-start sm:self-auto flex-wrap">
              <label for="school-analytics-month" class="text-xs font-semibold text-slate-500">Periode</label>
              <select id="school-analytics-month" onchange="window.loadSchoolAiAnalytics(this.value)" class="px-4 py-2 rounded-xl border border-slate-200/80 bg-slate-50 text-slate-900 font-semibold focus:outline-none cursor-pointer">
                <option value="">Memuat bulan...</option>
              </select>
              <button type="button" onclick="window.refreshSchoolAiAnalytics()" title="Segarkan Data" aria-label="Segarkan data analitik sekolah" class="p-2.5 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-600 transition-colors shadow-sm cursor-pointer">
                <i class="fas fa-sync-alt" aria-hidden="true"></i>
              </button>
              <button type="button" onclick="window.exportLeaderboardCsv()" title="Ekspor ke Excel / CSV" class="px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer">
                <i class="fas fa-file-excel text-emerald-600" aria-hidden="true"></i> <span class="hidden md:inline">Ekspor Excel</span>
              </button>
              <button type="button" onclick="window.printLeaderboardReport()" title="Cetak Laporan Resmi untuk Pengawas" class="px-3.5 py-2 rounded-xl text-white font-semibold text-xs transition-opacity hover:opacity-90 flex items-center gap-1.5 shadow-sm cursor-pointer" style="background: var(--color-primary);">
                <i class="fas fa-print" aria-hidden="true"></i> <span class="hidden md:inline">Cetak Laporan</span>
              </button>
            </div>
          </div>

          <!-- Executive Overview Strip -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
            <div class="p-4 rounded-2xl border shadow-xs" style="background: var(--color-primary-light); border-color: var(--studio-action-soft);">
              <p class="text-[10px] uppercase tracking-wider font-bold mb-1" style="color: var(--color-primary);">Total Generasi AI</p>
              <h4 class="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display" id="school-stat-total">0</h4>
              <p class="text-[11px] text-slate-600 mt-1">Seluruh proses AI yang tercatat</p>
            </div>
            <div class="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 shadow-xs">
              <p class="text-[10px] uppercase tracking-wider font-bold text-slate-600 mb-1">Sekolah Aktif</p>
              <h4 class="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display" id="school-stat-active-schools">0 / 0</h4>
              <p class="text-[11px] text-slate-500 mt-1">Sekolah binaan aktif pada periode ini</p>
            </div>
            <div class="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 shadow-xs">
              <p class="text-[10px] uppercase tracking-wider font-bold text-slate-600 mb-1">Guru Aktif</p>
              <h4 class="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display" id="school-stat-active-teachers">0</h4>
              <p class="text-[11px] text-slate-500 mt-1" id="school-stat-teachers-sub">Pendidik unik yang memanfaatkan AI</p>
            </div>
          </div>

          <!-- 6-Module Explicit Breakdown Chips -->
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-6">
            <div class="p-3.5 rounded-2xl bg-teal-50/70 border border-teal-200/70">
              <div class="flex items-center justify-between mb-1">
                <p class="text-[10px] uppercase tracking-wider font-bold text-teal-800">Analisis CP</p>
                <i class="fas fa-book-open text-xs text-teal-600" aria-hidden="true"></i>
              </div>
              <h4 class="text-xl sm:text-2xl font-extrabold text-slate-900 font-display" id="school-stat-cp">0</h4>
              <p class="text-[10px] text-slate-500 mt-0.5">TP, ATP, Prota &amp; Promes</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/70">
              <div class="flex items-center justify-between mb-1">
                <p class="text-[10px] uppercase tracking-wider font-bold text-emerald-800">RPP / Modul</p>
                <i class="fas fa-file-lines text-xs text-emerald-600" aria-hidden="true"></i>
              </div>
              <h4 class="text-xl sm:text-2xl font-extrabold text-slate-900 font-display" id="school-stat-rpp">0</h4>
              <p class="text-[10px] text-slate-500 mt-0.5">Modul ajar siap cetak</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200/70">
              <div class="flex items-center justify-between mb-1">
                <p class="text-[10px] uppercase tracking-wider font-bold text-sky-800">Asesmen</p>
                <i class="fas fa-list-check text-xs text-sky-600" aria-hidden="true"></i>
              </div>
              <h4 class="text-xl sm:text-2xl font-extrabold text-slate-900 font-display" id="school-stat-asesmen">0</h4>
              <p class="text-[10px] text-slate-500 mt-0.5">Soal HOTS &amp; kisi-kisi</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200/70">
              <div class="flex items-center justify-between mb-1">
                <p class="text-[10px] uppercase tracking-wider font-bold text-purple-800">Program</p>
                <i class="fas fa-folder-tree text-xs text-purple-600" aria-hidden="true"></i>
              </div>
              <h4 class="text-xl sm:text-2xl font-extrabold text-slate-900 font-display" id="school-stat-program">0</h4>
              <p class="text-[10px] text-slate-500 mt-0.5">GLS, 7 KAIH, HBG, dll.</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/70">
              <div class="flex items-center justify-between mb-1">
                <p class="text-[10px] uppercase tracking-wider font-bold text-amber-800">Slide</p>
                <i class="fas fa-file-powerpoint text-xs text-amber-600" aria-hidden="true"></i>
              </div>
              <h4 class="text-xl sm:text-2xl font-extrabold text-slate-900 font-display" id="school-stat-slide">0</h4>
              <p class="text-[10px] text-slate-500 mt-0.5">Media ajar presentasi</p>
            </div>
            <div class="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200/70">
              <div class="flex items-center justify-between mb-1">
                <p class="text-[10px] uppercase tracking-wider font-bold text-rose-800">TTS / Game</p>
                <i class="fas fa-puzzle-piece text-xs text-rose-600" aria-hidden="true"></i>
              </div>
              <h4 class="text-xl sm:text-2xl font-extrabold text-slate-900 font-display" id="school-stat-tts">0</h4>
              <p class="text-[10px] text-slate-500 mt-0.5">Teka-teki silang kelas</p>
            </div>
          </div>

          <p id="school-analytics-data-note" role="status" class="hidden text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2 mb-4"></p>

          <!-- Podium Cards Top 3 -->
          <div id="school-podium-container" class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6"></div>

          <!-- Full Table of Schools -->
          <div class="overflow-x-auto rounded-2xl border border-slate-200/80 shadow-xs">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th class="px-3 py-3.5 text-center w-12">Rank</th>
                  <th class="px-4 py-3.5 min-w-[200px]">Nama Sekolah</th>
                  <th class="px-2.5 py-3.5 text-center" title="Analisis CP, TP, ATP, Prota, Promes, KKTP"><i class="fas fa-book-open mr-1 text-teal-600" aria-hidden="true"></i>CP</th>
                  <th class="px-2.5 py-3.5 text-center" title="RPP / Modul Ajar"><i class="fas fa-file-lines mr-1 text-emerald-600" aria-hidden="true"></i>RPP</th>
                  <th class="px-2.5 py-3.5 text-center" title="Asesmen &amp; Kisi-kisi"><i class="fas fa-list-check mr-1 text-sky-600" aria-hidden="true"></i>Asesmen</th>
                  <th class="px-2.5 py-3.5 text-center" title="Program Sekolah"><i class="fas fa-folder-tree mr-1 text-purple-600" aria-hidden="true"></i>Program</th>
                  <th class="px-2.5 py-3.5 text-center" title="Slide Pembelajaran"><i class="fas fa-file-powerpoint mr-1 text-amber-600" aria-hidden="true"></i>Slide</th>
                  <th class="px-2.5 py-3.5 text-center" title="Teka-Teki Silang / Game"><i class="fas fa-puzzle-piece mr-1 text-rose-600" aria-hidden="true"></i>TTS</th>
                  <th class="px-3 py-3.5 text-center">Total AI</th>
                  <th class="px-4 py-3.5 min-w-[155px]">Guru Teraktif</th>
                  <th class="px-3 py-3.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody id="school-leaderboard-tbody" class="divide-y divide-slate-100 bg-white">
                <tr>
                  <td colspan="11" class="text-center py-8 text-slate-400">
                    <i class="fas fa-spinner fa-spin mr-2" aria-hidden="true"></i>Memuat data analitik sekolah...
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="text-[11px] text-slate-500 mt-3 flex items-center gap-1.5">
            <i class="fas fa-circle-info" style="color: var(--color-primary);" aria-hidden="true"></i>
            <span>Klik kartu podium atau nama sekolah pada tabel untuk melihat rincian guru dan fitur yang digunakan.</span>
          </p>
        </div>

        <!-- Enterprise Wave 2: FinOps AI, Kuota, Storage R2 & Backup D1 (collapsed by default) -->
        <details id="admin-enterprise-ops-section" data-admin-only="true" class="group rounded-3xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xs overflow-hidden" ontoggle="if (this.open && window.loadEnterpriseOpsPanel) window.loadEnterpriseOpsPanel()">
          <summary class="px-6 py-4 bg-slate-50/80 dark:bg-slate-800/80 hover:bg-slate-100/80 dark:hover:bg-slate-800 cursor-pointer flex items-center justify-between gap-4 list-none select-none transition-colors">
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-9 h-9 rounded-2xl flex items-center justify-center text-sm shrink-0 bg-[var(--color-primary-light)] dark:bg-slate-700" style="color: var(--color-primary);">
                <i class="fas fa-gauge-high" aria-hidden="true"></i>
              </span>
              <div class="min-w-0">
                <h3 class="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">FinOps AI, Kuota Sekolah, Penyimpanan R2 &amp; Backup D1</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 truncate">Pantau token &amp; estimasi biaya AI, atur kuota sekolah, migrasikan gambar D1 ke R2, purge cache gambar, dan buat snapshot backup.</p>
              </div>
            </div>
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-300 flex items-center gap-1.5 shrink-0">
              <span class="group-open:hidden">Buka</span>
              <span class="hidden group-open:inline">Tutup</span>
              <i class="fas fa-chevron-down transition-transform group-open:rotate-180" aria-hidden="true"></i>
            </span>
          </summary>

          <div class="p-6 space-y-6 border-t border-slate-200/70 dark:border-slate-700">
            <!-- Row 1: FinOps Summary Cards -->
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="text-sm font-bold text-slate-900 dark:text-slate-100">Ringkasan FinOps AI (30 Hari Terakhir)</h4>
                <p class="text-xs text-slate-500 dark:text-slate-400">Estimasi konsumsi token, biaya operasional, rincian provider &amp; sekolah, dan kesehatan failover.</p>
              </div>
              <button type="button" onclick="window.loadEnterpriseOpsPanel && window.loadEnterpriseOpsPanel(true)" class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-transparent dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer">
                <i class="fas fa-rotate" aria-hidden="true"></i><span>Segarkan</span>
              </button>
            </div>

            <!-- Truncation Warning Banner (shown when FinOps rows hit backend LIMIT) -->
            <div id="finops-truncated-warning" role="alert" class="hidden rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/50 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <i class="fas fa-triangle-exclamation text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" aria-hidden="true"></i>
              <span><strong>Data Parsial (Terpotong):</strong> Jumlah log AI pada periode ini mencapai batas pemindaian maksimum. Angka estimasi biaya &amp; breakdown di bawah hanya mencerminkan catatan terbaru.</span>
            </div>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-4">
                <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Total Generasi</p>
                <p id="finops-total-requests" class="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">-</p>
                <p id="finops-avg-duration" class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Rata-rata - ms</p>
              </div>
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-4">
                <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Total Token</p>
                <p id="finops-total-tokens" class="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">-</p>
                <p id="finops-token-split" class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">In: - · Out: -</p>
              </div>
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-4">
                <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Estimasi Biaya</p>
                <p id="finops-cost-idr" class="text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">Rp 0</p>
                <p id="finops-cost-usd" class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">$0.0000 USD</p>
              </div>
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 p-4">
                <p class="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Auto-Failover</p>
                <p id="finops-failover-count" class="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">0</p>
                <p id="finops-failover-rate" class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">0% dari total</p>
              </div>
            </div>

            <!-- Row 1.5: FinOps Breakdown per Provider & per Sekolah -->
            <div class="grid lg:grid-cols-2 gap-4">
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-white dark:bg-slate-800/60 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <h5 class="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    <i class="fas fa-microchip mr-1.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true"></i>Breakdown FinOps per Provider
                  </h5>
                  <span class="text-[10px] text-slate-500 dark:text-slate-400">Permintaan, token &amp; estimasi biaya</span>
                </div>
                <div id="finops-by-provider-box" class="text-xs text-slate-600 dark:text-slate-300 max-h-56 overflow-y-auto">
                  <p class="text-slate-400 dark:text-slate-500">Memuat rincian provider...</p>
                </div>
              </div>

              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-white dark:bg-slate-800/60 space-y-3">
                <div class="flex items-center justify-between gap-2">
                  <h5 class="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    <i class="fas fa-school mr-1.5 text-teal-600 dark:text-teal-400" aria-hidden="true"></i>Breakdown FinOps per Sekolah
                  </h5>
                  <span class="text-[10px] text-slate-500 dark:text-slate-400">Token, biaya &amp; utilisasi kuota</span>
                </div>
                <div id="finops-by-school-box" class="text-xs text-slate-600 dark:text-slate-300 max-h-56 overflow-y-auto">
                  <p class="text-slate-400 dark:text-slate-500">Memuat rincian sekolah...</p>
                </div>
              </div>
            </div>

            <!-- Row 2: Quota Policy + R2 Storage + Backup D1 -->
            <div class="grid lg:grid-cols-3 gap-4">
              <!-- Kuota AI Gugus & Per-Sekolah -->
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-white dark:bg-slate-800/60">
                <div class="flex items-center justify-between gap-2">
                  <h5 class="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200"><i class="fas fa-sliders mr-1.5" style="color: var(--color-primary);" aria-hidden="true"></i>Kuota AI Sekolah</h5>
                  <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input type="checkbox" id="finops-quota-enabled" class="rounded border-slate-300 dark:border-slate-600">
                    <span>Aktifkan Batas</span>
                  </label>
                </div>
                <div class="grid grid-cols-2 gap-2.5 text-xs">
                  <div class="col-span-2">
                    <label class="block text-[11px] text-slate-500 dark:text-slate-400 mb-1" for="finops-quota-target">Target Kebijakan</label>
                    <select id="finops-quota-target" onchange="window.onSelectFinopsQuotaTarget && window.onSelectFinopsQuotaTarget(this.value)" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                      <option value="*">Default Semua Sekolah (Gugus)</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 dark:text-slate-400 mb-1" for="finops-quota-daily">Maks/Hari</label>
                    <input type="number" id="finops-quota-daily" min="0" max="100000" value="150" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 dark:text-slate-400 mb-1" for="finops-quota-monthly">Maks/Bulan</label>
                    <input type="number" id="finops-quota-monthly" min="0" max="1000000" value="3000" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 dark:text-slate-400 mb-1" for="finops-quota-tokens">Token/Bulan</label>
                    <input type="number" id="finops-quota-tokens" min="0" max="1000000000" step="100000" value="6000000" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                  </div>
                  <div>
                    <label class="block text-[11px] text-slate-500 dark:text-slate-400 mb-1" for="finops-quota-budget">Anggaran (USD)</label>
                    <input type="number" id="finops-quota-budget" min="0" max="10000" step="0.5" value="15" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100">
                  </div>
                </div>
                <button type="button" onclick="window.saveDefaultAiQuota && window.saveDefaultAiQuota()" class="w-full py-2 rounded-xl text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer" style="background: var(--color-primary);">
                  Simpan Kebijakan Kuota
                </button>
              </div>

              <!-- Penyimpanan Gambar Asesmen (D1 -> R2, GC & Purge Image Cache R2) -->
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-white dark:bg-slate-800/60">
                <h5 class="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200"><i class="fas fa-database mr-1.5 text-sky-600 dark:text-sky-400" aria-hidden="true"></i>Penyimpanan Gambar Asesmen</h5>
                <div id="storage-summary-box" class="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                  <p class="text-slate-400 dark:text-slate-500">Memuat ringkasan penyimpanan...</p>
                </div>
                <div class="grid grid-cols-2 gap-2 pt-1">
                  <button type="button" id="btn-migrate-r2" onclick="window.triggerMigrateBlobsToR2 && window.triggerMigrateBlobsToR2()" class="px-2.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors cursor-pointer">
                    Migrasikan ke R2
                  </button>
                  <button type="button" id="btn-gc-orphans" onclick="window.triggerStorageGc && window.triggerStorageGc()" class="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors cursor-pointer">
                    Bersihkan Yatim
                  </button>
                  <button type="button" id="btn-purge-image-cache" onclick="window.triggerPurgeImageCache && window.triggerPurgeImageCache()" class="col-span-2 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer">
                    <i class="fas fa-broom" aria-hidden="true"></i><span>Purge Image Cache R2</span>
                  </button>
                </div>
              </div>

              <!-- Backup D1 ke R2 -->
              <div class="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-white dark:bg-slate-800/60">
                <h5 class="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200"><i class="fas fa-shield-halved mr-1.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true"></i>Backup D1 ke R2 Privat</h5>
                <div id="backup-history-box" class="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 max-h-28 overflow-y-auto">
                  <p class="text-slate-400 dark:text-slate-500">Memuat riwayat backup...</p>
                </div>
                <button type="button" id="btn-create-backup" onclick="window.triggerCreateBackupSnapshot && window.triggerCreateBackupSnapshot()" class="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer">
                  <i class="fas fa-cloud-arrow-up mr-1.5" aria-hidden="true"></i>Buat Snapshot Sekarang
                </button>
              </div>
            </div>
          </div>
        </details>
      </div>

    <!-- ============================================
    PROFIL ORGANISASI TAB - HANYA DATA ORGANISASI
  KONTEN: Identitas, Alamat, Struktur, Kontak, AI Config
          TIDAK ADA: Users, Sekolah, Template, Logs
    ============================================ -->
    <div id="panel-profil" data-admin-only="true" class="hidden animate-fade-in space-y-8" data-tab-content="profil">
       <form id="form-profil-kkg" autocomplete="off" onsubmit="event.preventDefault(); return false;" data-form-type="other" class="space-y-8">
       <!-- Info Banner -->
       <div class="bg-slate-50 backdrop-blur-xl border border-slate-200/70 rounded-2xl p-5 flex gap-4 text-sm text-slate-600">
          <i class="fas fa-info-circle mt-0.5 text-slate-900"></i>
          <div>
            <p class="font-semibold text-slate-900 mb-1 tracking-tight">Fungsi Data Organisasi</p>
            <p class="font-light">Informasi ini digunakan secara otomatis untuk <strong>Kop Surat</strong>, <strong>Laporan</strong>, dan <strong>Identitas Website</strong>. Pastikan data selalu valid.</p>
          </div>
       </div>

      <!-- Logo & Header Section -->
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 md:p-10 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
        <h2 class="font-display text-2xl font-semibold text-slate-900 mb-8 flex items-center gap-4 tracking-tighter">
          <span class="w-10 h-10 rounded-2xl bg-slate-100/50 backdrop-blur-md border border-slate-200/70 text-slate-900 flex items-center justify-center text-sm shadow-sm shadow-slate-200/50"><i class="fas fa-image"></i></span>
          Identitas & Logo
        </h2>
        
        <div class="flex flex-col md:flex-row gap-8">
          <div class="flex-shrink-0 text-center">
            <div id="logo-preview" class="w-48 h-48 bg-slate-50 rounded-3xl flex items-center justify-center border border-dashed border-slate-300 overflow-hidden mx-auto relative group transition-all hover:border-indigo-400">
                <span class="text-slate-500 text-sm font-medium tracking-tight group-hover:hidden">Pratinjau Logo</span>
                <div class="absolute inset-0 bg-slate-900/60 backdrop-blur-xs items-center justify-center hidden group-hover:flex text-white font-semibold text-xs tracking-widest uppercase">Ubah Logo</div>
            </div>
            <div class="mt-4 flex flex-col gap-2">
              <label class="inline-block cursor-pointer w-full">
                <input type="file" id="logo-input" accept="image/png,image/jpeg,image/webp" class="hidden" onchange="uploadLogo(this)">
                <span class="px-5 py-2.5 bg-white text-slate-900 border border-slate-200 rounded-full text-xs font-semibold tracking-wide uppercase hover:bg-slate-100 transition-colors shadow-xs flex items-center justify-center">
                  <i class="fas fa-upload mr-2 text-indigo-600"></i>Upload Logo
                </span>
              </label>
              <button type="button" onclick="removeLogo()" class="px-4 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 rounded-full border border-transparent hover:border-rose-200 transition-colors">
                <i class="fas fa-trash-alt mr-1"></i>Hapus Logo
              </button>
              <p class="text-[10px] text-slate-400">PNG/JPG/WebP · Maks. 2MB</p>
            </div>
          </div>
          
          <div class="flex-1 grid gap-6">
            <div>
              <label class="label">Nama Organisasi (KKG)</label>
               <input type="text" id="profil-nama_kkg" class="input-field" placeholder="Contoh: KKG Gugus 1" autocomplete="off" data-lpignore="true">
             </div>
             <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
               <div><label class="label" for="profil-app_name">Nama Aplikasi</label><input type="text" id="profil-app_name" class="input-field" placeholder="RuangKKG" autocomplete="off" data-lpignore="true"></div>
               <div><label class="label" for="profil-app_url">Alamat Website Aplikasi</label><input type="url" id="profil-app_url" class="input-field" placeholder="https://gugus-anda.pages.dev" autocomplete="off" data-lpignore="true"></div>
             </div>
             <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
               <div><label class="label" for="profil-gugus">Nomor / Nama Gugus</label><input type="text" id="profil-gugus" class="input-field" placeholder="1" autocomplete="off" data-lpignore="true"></div>
               <div><label class="label" for="profil-kode_surat_kkg">Kode Surat &amp; Sertifikat KKG</label><input type="text" id="profil-kode_surat_kkg" class="input-field font-mono uppercase" placeholder="Contoh: KKG-G1.KEC" autocomplete="off" data-lpignore="true"></div>
             </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label class="label">Tahun Ajaran Aktif</label>
                <input type="text" id="profil-tahun_ajaran" class="input-field" placeholder="2026/2027" autocomplete="off" data-lpignore="true">
              </div>
              <div>
                <label class="label">NPSN Sekolah Induk</label>
                <input type="text" id="profil-npsn_sekolah_induk" class="input-field" placeholder="20231234" autocomplete="off" data-lpignore="true">
              </div>
            </div>
            <div>
              <label class="label">Nama Sekolah Induk</label>
              <input type="text" id="profil-nama_sekolah_induk" class="input-field" placeholder="Contoh: SDN 1 Binaan" autocomplete="off" data-lpignore="true">
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label class="label" for="profil-region_profile">Profil Kurikulum Wilayah</label>
                <select id="profil-region_profile" class="input-field">
                  <option value="purwakarta">Kabupaten Purwakarta (B. Sunda, TdBA, AKPK)</option>
                  <option value="custom">Nasional Umum / Daerah Lain</option>
                </select>
              </div>
              <div>
                <label class="label" for="profil-muatan_lokal_list">Muatan Lokal Kustom (pisahkan koma)</label>
                <input type="text" id="profil-muatan_lokal_list" class="input-field" placeholder="Contoh: Bahasa Jawa, Batik Daerah" autocomplete="off" data-lpignore="true">
              </div>
            </div>
          </div>
        </div>

        <!-- Live Preview Kop Surat & Tanda Tangan -->
        <div class="mt-8 pt-6 border-t border-slate-200/80">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-xs font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
              <i class="fas fa-eye text-indigo-600"></i>Pratinjau Langsung Kop Surat &amp; Pengesahan
            </h3>
            <span class="text-[11px] text-slate-400">Otomatis berubah saat form diketik</span>
          </div>
          <div id="kop-surat-live-preview" class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 font-serif text-slate-900 shadow-inner"></div>
        </div>
      </div>

      <!-- Theme Color Section -->
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 md:p-10 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 class="font-display text-2xl font-semibold text-slate-900 flex items-center gap-4 tracking-tighter">
              <span class="w-10 h-10 rounded-2xl bg-slate-100/50 backdrop-blur-md border border-slate-200/70 text-slate-900 flex items-center justify-center text-sm shadow-sm shadow-slate-200/50">
                <i class="fas fa-palette"></i>
              </span>
              Tema & Warna Dasar Portal
            </h2>
            <p class="text-xs text-slate-500 mt-1">Pilih template warna identitas khas KKG Gugus Anda. Seluruh tombol, badge, gradasi hero, dan elemen aksen website akan otomatis mengikuti tema terpilih.</p>
          </div>
          <span id="theme-active-badge" class="px-3.5 py-1.5 rounded-full text-xs font-bold border border-slate-200 bg-slate-50 text-slate-700 shrink-0 self-start sm:self-auto flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full bg-slate-900 animate-pulse"></span>
            Tema Aktif: <span id="current-theme-label" class="font-extrabold text-slate-900">Teal Emerald</span>
          </span>
        </div>

        <input type="hidden" id="profil-theme_color" value="teal">
        
        <div id="theme-selector-grid" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <!-- Populated dynamically by renderThemeCards() in settings.js -->
        </div>

        <div class="mt-4 flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/60 text-xs text-slate-600">
          <div class="flex items-center gap-2">
            <i class="fas fa-check-circle text-emerald-500"></i>
            <span>Setiap klik template warna langsung otomatis tersimpan ke database & browser.</span>
          </div>
          <button 
            type="button" 
            onclick="window.quickSaveCurrentTheme && window.quickSaveCurrentTheme()" 
            class="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-all flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <i class="fas fa-save text-xs"></i>
            <span>Simpan Tema Warna Sekarang</span>
          </button>
        </div>
      </div>

      <!-- Alamat Section -->
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 md:p-10 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
        <h2 class="font-display text-2xl font-semibold text-slate-900 mb-8 flex items-center gap-4 tracking-tighter">
          <span class="w-10 h-10 rounded-2xl bg-slate-100/50 backdrop-blur-md border border-slate-200/70 text-slate-900 flex items-center justify-center text-sm shadow-sm shadow-slate-200/50"><i class="fas fa-map-marker-alt"></i></span>
          Alamat Sekretariat
        </h2>
        <div class="grid md:grid-cols-2 gap-6">
          <div class="md:col-span-2">
            <label class="label">Alamat Lengkap</label>
            <input type="text" id="profil-alamat_sekretariat" class="input-field" placeholder="Contoh: Jl. Pendidikan No. 1" autocomplete="off" data-lpignore="true">
          </div>
          <div>
            <label class="label">Kecamatan</label>
            <input type="text" id="profil-kecamatan" class="input-field" placeholder="Contoh: Nama Kecamatan" autocomplete="off" data-lpignore="true">
          </div>
          <div>
            <label class="label">Kabupaten/Kota</label>
            <input type="text" id="profil-kabupaten" class="input-field" placeholder="Contoh: Nama Kabupaten" autocomplete="off" data-lpignore="true">
          </div>
          <div>
            <label class="label">Provinsi</label>
            <input type="text" id="profil-provinsi" class="input-field" placeholder="Contoh: Nama Provinsi" autocomplete="off" data-lpignore="true">
          </div>
          <div>
            <label class="label">Kode Pos</label>
            <input type="text" id="profil-kode_pos" class="input-field" placeholder="Contoh: 12345" autocomplete="off" data-lpignore="true">
          </div>
        </div>
      </div>

      <!-- Struktur & Kontak -->
      <div class="grid lg:grid-cols-2 gap-8">
          <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
              <div class="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
                <h2 class="font-display text-xl font-semibold text-slate-900 flex items-center gap-3 tracking-tighter">
                  <span class="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 border border-teal-100 flex items-center justify-center text-sm shadow-sm"><i class="fas fa-stamp"></i></span>
                  Struktur Organisasi & Otoritas Pengesahan
                </h2>
                <span class="px-2.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-[10px] font-bold">Design by System</span>
              </div>
              
              <div class="p-3 mb-4 bg-teal-50/70 rounded-2xl border border-teal-100 text-xs text-slate-600 leading-relaxed">
                <i class="fas fa-magic text-teal-600 mr-1"></i>
                Data <strong>Pengawas Pembina</strong> dan <strong>Ketua KKG</strong> di bawah otomatis dipakai sistem sebagai tanda tangan resmi pada seluruh sertifikat presensi kegiatan KKG tanpa perlu diketik manual.
              </div>

              <div class="space-y-4">
                  <!-- Pengawas SD Pembina -->
                  <div class="p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200/60 space-y-2.5">
                      <div class="flex items-center gap-2 text-xs font-bold text-teal-800">
                        <i class="fas fa-user-tie text-teal-600"></i>
                        <span>Pengawas SD Pembina (Pengesahan Kedinasan)</span>
                      </div>
                      <div>
                          <label class="label text-xs">Nama Lengkap & Gelar Pengawas</label>
                          <input type="text" id="profil-pengawas_nama" class="input-field" placeholder="Contoh: Dra. Hj. Siti Rohmah, M.Pd." autocomplete="off" data-lpignore="true">
                      </div>
                      <div class="grid grid-cols-2 gap-2.5">
                          <div>
                              <label class="label text-xs">NIP Pengawas</label>
                              <input type="text" id="profil-pengawas_nip" class="input-field" placeholder="196805141992032004" autocomplete="off" data-lpignore="true">
                          </div>
                          <div>
                              <label class="label text-xs">Instansi / Jabatan</label>
                              <input type="text" id="profil-pengawas_instansi" class="input-field" placeholder="Contoh: Pengawas SD Pembina" autocomplete="off" data-lpignore="true">
                          </div>
                      </div>
                  </div>

                  <!-- Ketua KKG -->
                  <div class="p-3.5 bg-slate-50/80 rounded-2xl border border-slate-200/60 space-y-2.5">
                      <div class="flex items-center gap-2 text-xs font-bold text-blue-800">
                        <i class="fas fa-user-graduate text-blue-600"></i>
                        <span>Ketua KKG (Pelaksana Kegiatan)</span>
                      </div>
                      <div>
                          <label class="label text-xs">Nama Lengkap & Gelar Ketua KKG</label>
                          <input type="text" id="profil-nama_ketua" class="input-field" placeholder="Contoh: Andri, S.Pd., M.Pd." autocomplete="off" data-lpignore="true">
                      </div>
                      <div>
                          <label class="label text-xs">NIP Ketua KKG</label>
                          <input type="text" id="profil-nip_ketua" class="input-field" placeholder="198310122010011001" autocomplete="off" data-lpignore="true">
                      </div>
                  </div>

                  <div>
                      <label class="label">Sekretaris KKG</label>
                      <input type="text" id="profil-nama_sekretaris" class="input-field" autocomplete="off" data-lpignore="true">
                  </div>
                  <div>
                      <label class="label">Bendahara KKG</label>
                      <input type="text" id="profil-nama_bendahara" class="input-field" autocomplete="off" data-lpignore="true">
                  </div>
              </div>
          </div>
           <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
              <h2 class="font-display text-2xl font-semibold text-slate-900 mb-8 flex items-center gap-4 tracking-tighter">
                <span class="w-10 h-10 rounded-2xl bg-slate-100/50 backdrop-blur-md border border-slate-200/70 text-slate-900 flex items-center justify-center text-sm shadow-sm shadow-slate-200/50"><i class="fas fa-address-book"></i></span>
                Kontak Resmi
              </h2>
              <div class="space-y-4">
                  <div>
                      <label class="label">Email Organisasi</label>
                      <input type="email" id="profil-email_kkg" class="input-field" autocomplete="off" data-lpignore="true">
                  </div>
                  <div>
                      <label class="label">Telepon / WhatsApp</label>
                      <input type="tel" id="profil-telepon_kkg" class="input-field" autocomplete="off" data-lpignore="true">
                  </div>
                  <div>
                      <label class="label">Website Resmi</label>
                      <input type="url" id="profil-website_kkg" class="input-field" autocomplete="off" data-lpignore="true">
                  </div>
              </div>
          </div>
      </div>
      
      <!-- Profil Penandatangan, TTD Digital & Stempel Sertifikat -->
      <div id="cert-signers-section" class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 md:p-10 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-slate-200/60">
          <div>
            <h2 class="font-display text-2xl font-semibold text-slate-900 flex items-center gap-4 tracking-tighter">
              <span class="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center text-sm shadow-sm">
                <i class="fas fa-signature"></i>
              </span>
              Profil Penandatangan, TTD Digital &amp; Stempel Sertifikat
            </h2>
            <p class="text-xs text-slate-500 mt-1">Atur profil resmi, gambar TTD transparan (gambar langsung di kanvas atau unggah foto kertas putih otomatis transparan), stempel PNG, serta PIN pengesahan 6-digit untuk Ketua KKG &amp; Pengawas Pembina.</p>
          </div>
          <button type="button" onclick="window.loadCertSignerProfiles && window.loadCertSignerProfiles()" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors self-start sm:self-auto flex items-center gap-1.5">
            <i class="fas fa-rotate text-[11px]"></i><span>Muat Ulang Profil</span>
          </button>
        </div>

        <div class="grid lg:grid-cols-2 gap-6">
          <!-- Kartu 1: Ketua KKG -->
          <div class="rounded-2xl border border-blue-200/80 bg-blue-50/20 p-5 sm:p-6 space-y-5">
            <div class="flex items-center justify-between gap-2 pb-3 border-b border-blue-100">
              <div class="flex items-center gap-2.5">
                <span class="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center text-xs font-bold shadow-sm">
                  <i class="fas fa-user-graduate"></i>
                </span>
                <div>
                  <h3 class="font-bold text-slate-900 text-sm">Ketua KKG</h3>
                  <p class="text-[11px] text-slate-500">Pelaksana &amp; Pemilik Stempel KKG</p>
                </div>
              </div>
              <span id="signer-ketua_kkg-pin-status" class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">PIN: Belum disetel</span>
            </div>

            <!-- Preview TTD & Stempel Ketua -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-bold text-slate-700">Preview TTD Ketua</span>
                  <button type="button" id="btn-del-sig-ketua_kkg" onclick="deleteSignerAsset('ketua_kkg', 'signature')" class="hidden text-[10px] font-semibold text-rose-600 hover:text-rose-700 px-2 py-0.5 rounded-lg hover:bg-rose-50">
                    <i class="fas fa-trash-alt mr-1"></i>Hapus
                  </button>
                </div>
                <div id="signer-preview-sig-ketua_kkg" class="h-24 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center p-2 overflow-hidden">
                  <span class="text-[11px] text-slate-400">Belum ada TTD PNG</span>
                </div>
              </div>

              <div class="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-bold text-slate-700">Preview Stempel KKG</span>
                  <button type="button" id="btn-del-stamp-ketua_kkg" onclick="deleteSignerAsset('ketua_kkg', 'stamp')" class="hidden text-[10px] font-semibold text-rose-600 hover:text-rose-700 px-2 py-0.5 rounded-lg hover:bg-rose-50">
                    <i class="fas fa-trash-alt mr-1"></i>Hapus
                  </button>
                </div>
                <div id="signer-preview-stamp-ketua_kkg" class="h-24 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center p-2 overflow-hidden">
                  <span class="text-[11px] text-slate-400">Belum ada Stempel PNG</span>
                </div>
              </div>
            </div>

            <!-- Data Profil & PIN Ketua -->
            <div class="space-y-3 bg-white rounded-2xl border border-slate-200/80 p-4">
              <div class="grid sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-ketua_kkg-nama_gelar">Nama Lengkap &amp; Gelar</label>
                  <input type="text" id="signer-ketua_kkg-nama_gelar" class="input-field text-xs py-2" placeholder="Contoh: Andri, S.Pd., M.Pd." autocomplete="off" data-lpignore="true">
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-ketua_kkg-nip">NIP Ketua KKG</label>
                  <input type="text" id="signer-ketua_kkg-nip" class="input-field text-xs py-2 font-mono" placeholder="198310122010011001" autocomplete="off" data-lpignore="true">
                </div>
              </div>
              <div class="grid sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-ketua_kkg-jabatan">Jabatan pada Sertifikat</label>
                  <input type="text" id="signer-ketua_kkg-jabatan" class="input-field text-xs py-2" placeholder="Ketua KKG" autocomplete="off" data-lpignore="true">
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-ketua_kkg-instansi">Instansi / Gugus</label>
                  <input type="text" id="signer-ketua_kkg-instansi" class="input-field text-xs py-2" placeholder="Contoh: KKG Gugus 1" autocomplete="off" data-lpignore="true">
                </div>
              </div>
              <div class="pt-2 border-t border-slate-100 space-y-2">
                <div class="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div class="flex-1">
                    <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-ketua_kkg-pin">PIN Pengesahan 6-Digit (Opsional)</label>
                    <input type="password" id="signer-ketua_kkg-pin" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" class="input-field text-xs py-2 font-mono tracking-widest" placeholder="•••••• (kosongkan jika tidak ubah)" autocomplete="new-password" data-lpignore="true">
                  </div>
                  <label class="inline-flex items-center gap-1.5 text-[11px] text-rose-600 font-semibold sm:mt-5 cursor-pointer select-none">
                    <input type="checkbox" id="signer-ketua_kkg-clear_pin" class="rounded border-rose-300 text-rose-600">
                    <span>Hapus PIN</span>
                  </label>
                </div>
                <button type="button" id="btn-save-profile-ketua_kkg" onclick="saveCertSignerProfile('ketua_kkg')" class="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-1.5">
                  <i class="fas fa-save"></i><span>Simpan Profil &amp; PIN Ketua KKG</span>
                </button>
              </div>
            </div>

            <!-- Signature Pad Canvas Ketua -->
            <div class="space-y-2.5 bg-white rounded-2xl border border-slate-200/80 p-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <i class="fas fa-pen-nib text-blue-600"></i>Kanvas Tanda Tangan Langsung
                </span>
                <div class="flex items-center gap-1.5 text-[11px]">
                  <span class="text-slate-500">Tinta:</span>
                  <select id="sig-ink-ketua_kkg" class="px-2 py-1 rounded-lg border border-slate-200 text-xs bg-slate-50 text-slate-700">
                    <option value="#0f2964">Biru Tua</option>
                    <option value="#111827">Hitam Pekat</option>
                  </select>
                </div>
              </div>
              <div class="rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden">
                <canvas id="sig-canvas-ketua_kkg" width="460" height="150" class="w-full h-[150px] block cursor-crosshair touch-none"></canvas>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2">
                <button type="button" onclick="clearSignaturePad('ketua_kkg')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors">
                  <i class="fas fa-eraser mr-1"></i>Bersihkan
                </button>
                <button type="button" id="btn-save-canvas-ketua_kkg" onclick="saveCanvasSignature('ketua_kkg')" class="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors shadow-sm">
                  <i class="fas fa-cloud-upload-alt mr-1"></i>Simpan TTD Transparan
                </button>
              </div>
            </div>

            <!-- Upload Foto TTD Auto-Remove BG & Upload Stempel PNG -->
            <div class="grid sm:grid-cols-2 gap-3">
              <label class="flex flex-col items-center justify-center text-center p-3.5 rounded-2xl border border-dashed border-blue-300 bg-white hover:bg-blue-50/60 cursor-pointer transition-colors">
                <i class="fas fa-wand-magic-sparkles text-blue-600 text-base mb-1"></i>
                <span class="text-xs font-bold text-slate-800">Upload Foto/Scan TTD</span>
                <span class="text-[10px] text-slate-500 mt-0.5">Auto-hapus kertas putih (PNG/JPG)</span>
                <input type="file" id="sig-file-ketua_kkg" accept="image/png,image/jpeg,image/webp" class="hidden" onchange="uploadProcessedSignatureFile('ketua_kkg', this)">
              </label>

              <label class="flex flex-col items-center justify-center text-center p-3.5 rounded-2xl border border-dashed border-indigo-300 bg-white hover:bg-indigo-50/60 cursor-pointer transition-colors">
                <i class="fas fa-stamp text-indigo-600 text-base mb-1"></i>
                <span class="text-xs font-bold text-slate-800">Upload Stempel KKG</span>
                <span class="text-[10px] text-slate-500 mt-0.5">Format PNG Transparan (&le;512KB)</span>
                <input type="file" id="stamp-file-ketua_kkg" accept="image/png" class="hidden" onchange="uploadStampPng('ketua_kkg', this)">
              </label>
            </div>
          </div>

          <!-- Kartu 2: Pengawas SD Pembina -->
          <div class="rounded-2xl border border-teal-200/80 bg-teal-50/20 p-5 sm:p-6 space-y-5">
            <div class="flex items-center justify-between gap-2 pb-3 border-b border-teal-100">
              <div class="flex items-center gap-2.5">
                <span class="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center text-xs font-bold shadow-sm">
                  <i class="fas fa-user-tie"></i>
                </span>
                <div>
                  <h3 class="font-bold text-slate-900 text-sm">Pengawas SD Pembina</h3>
                  <p class="text-[11px] text-slate-500">Pengesahan Kedinasan / Mengetahui</p>
                </div>
              </div>
              <span id="signer-pengawas-pin-status" class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">PIN: Belum disetel</span>
            </div>

            <!-- Preview TTD Pengawas (Read-Only untuk Admin demi Separation of Duties) -->
            <div class="rounded-2xl border border-slate-200 bg-white p-3 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-[11px] font-bold text-slate-700">Preview TTD Pengawas Pembina</span>
                <span class="text-[10px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg">
                  <i class="fas fa-lock mr-1"></i>Dikelola Pengawas
                </span>
              </div>
              <div id="signer-preview-sig-pengawas" class="h-24 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center p-2 overflow-hidden">
                <span class="text-[11px] text-slate-400">Belum ada TTD PNG</span>
              </div>
            </div>

            <!-- Data Profil Identitas Pengawas (Direktori Organisasi) -->
            <div class="space-y-3 bg-white rounded-2xl border border-slate-200/80 p-4">
              <div class="grid sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-pengawas-nama_gelar">Nama Lengkap &amp; Gelar</label>
                  <input type="text" id="signer-pengawas-nama_gelar" class="input-field text-xs py-2" placeholder="Contoh: Dra. Hj. Siti Rohmah, M.Pd." autocomplete="off" data-lpignore="true">
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-pengawas-nip">NIP Pengawas</label>
                  <input type="text" id="signer-pengawas-nip" class="input-field text-xs py-2 font-mono" placeholder="196805141992032004" autocomplete="off" data-lpignore="true">
                </div>
              </div>
              <div class="grid sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-pengawas-jabatan">Jabatan pada Sertifikat</label>
                  <input type="text" id="signer-pengawas-jabatan" class="input-field text-xs py-2" placeholder="Pengawas SD Pembina" autocomplete="off" data-lpignore="true">
                </div>
                <div>
                  <label class="block text-[11px] font-bold text-slate-700 mb-1" for="signer-pengawas-instansi">Instansi / Korwil</label>
                  <input type="text" id="signer-pengawas-instansi" class="input-field text-xs py-2" placeholder="Korwil Bidang Pendidikan Kec. ..." autocomplete="off" data-lpignore="true">
                </div>
              </div>
              <div class="pt-2 border-t border-slate-100 space-y-2">
                <button type="button" id="btn-save-profile-pengawas" onclick="saveCertSignerProfile('pengawas')" class="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-1.5">
                  <i class="fas fa-save"></i><span>Simpan Identitas Pengawas</span>
                </button>
              </div>
            </div>

            <!-- Separation of Duties (SoD) Notice -->
            <div class="rounded-2xl border border-teal-200 bg-white p-4 space-y-2 text-xs text-slate-600 leading-relaxed">
              <div class="flex items-center gap-2 font-bold text-teal-800">
                <i class="fas fa-shield-halved text-teal-600"></i>
                <span>Pemisahan Wewenang (Separation of Duties)</span>
              </div>
              <p class="text-[11px] text-slate-600">
                Demi keabsahan hukum tanda tangan elektronik sertifikat, <strong>spesimen TTD PNG</strong> dan <strong>PIN Pengesahan 6-Digit Pengawas Pembina</strong> hanya dapat diunggah, diubah, atau dihapus secara mandiri oleh akun <strong>Pengawas</strong> melalui menu <strong>Ruang Pengawas</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- Kustomisasi Landing Page & Beranda -->
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 md:p-10 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md">
        <div class="flex items-center justify-between mb-8 pb-4 border-b border-slate-200/60">
          <div>
            <h2 class="font-display text-2xl font-semibold text-slate-900 flex items-center gap-4 tracking-tighter">
              <span class="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center text-sm shadow-sm border border-teal-100"><i class="fas fa-desktop"></i></span>
              Kustomisasi Beranda & Landing Page
            </h2>
            <p class="text-xs text-slate-500 mt-1">Sesuaikan teks tampilan publik beranda agar sesuai dengan identitas gugus Anda tanpa perlu merubah kode program.</p>
          </div>
        </div>

        <div class="space-y-6">
          <div class="grid md:grid-cols-2 gap-6">
            <div>
              <label class="label">Judul Utama Hero (Kosongkan untuk otomatis)</label>
              <input type="text" id="profil-hero_title" class="input-field" placeholder="Contoh: Portal Digital KKG Gugus 1">
            </div>
            <div>
              <label class="label">Tagline / Deskripsi Singkat Hero</label>
              <textarea id="profil-hero_deskripsi" rows="2" class="input-field" placeholder="Pusat ekosistem digital Kelompok Kerja Guru..."></textarea>
            </div>
          </div>

          <div class="grid md:grid-cols-2 gap-6">
            <div>
              <label class="label">Visi Bersama</label>
              <textarea id="profil-visi" rows="3" class="input-field" placeholder="Mewujudkan guru-guru yang profesional, kompeten..."></textarea>
            </div>
            <div>
              <label class="label">Misi Strategis (Tulis 1 butir per baris)</label>
              <textarea id="profil-misi" rows="3" class="input-field" placeholder="Meningkatkan kompetensi pedagogik&#10;Memfasilitasi pertukaran materi&#10;Mengembangkan media berbasis AI"></textarea>
            </div>
          </div>

          <div class="pt-4 border-t border-slate-200/60">
            <h3 class="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <i class="fas fa-comments text-teal-600"></i> Kutipan Sambutan / Testimoni Beranda
            </h3>
            <div class="grid md:grid-cols-2 gap-6">
              <div class="space-y-3">
                <label class="label font-bold text-slate-800">Kutipan Pengawas Pembina</label>
                <p class="text-[11px] text-slate-500">Nama pengawas dan instansi otomatis mengikuti data Otoritas Pengesahan di atas.</p>
                <textarea id="profil-kutipan_pengawas" rows="4" class="input-field" placeholder="Inisiatif portal digital ini adalah terobosan riil bagi mutu pembelajaran..."></textarea>
              </div>
              <div class="space-y-3">
                <label class="label font-bold text-slate-800">Pesan / Sambutan Ketua KKG</label>
                <p class="text-[11px] text-slate-500">Nama ketua dan sekolah induk otomatis mengikuti tab Identitas & Struktur di atas.</p>
                <textarea id="profil-kutipan_ketua" rows="4" class="input-field" placeholder="Melalui portal terpadu ini, seluruh sekolah anggota kini memiliki standar mutu yang setara..."></textarea>
              </div>
            </div>
          </div>
        </div>
      </div>

       <!-- Centralized AI Provider Banner & Storage -->
       <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 md:p-10 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md relative overflow-hidden">
          <div class="absolute top-0 right-0 w-64 h-64 bg-slate-100/50 backdrop-blur-md rounded-bl-full pointer-events-none opacity-50"></div>
          <h2 class="font-display text-2xl font-semibold text-slate-900 mb-8 flex items-center gap-4 tracking-tighter relative z-10">
             <span class="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center text-sm shadow-sm shadow-slate-200/50"><i class="fas fa-robot"></i></span>
             Konfigurasi AI & Sistem
          </h2>
          <div class="space-y-6">
             <!-- AI Provider Migration Banner -->
             <div class="bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200/80 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div class="flex items-start gap-4">
                   <div class="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center text-xl shrink-0 shadow-sm">
                      <i class="fas fa-microchip"></i>
                   </div>
                   <div>
                      <h4 class="text-base font-bold text-indigo-950">Pengelolaan AI Provider Multi-Vendor</h4>
                      <p class="text-xs text-indigo-700 mt-1 max-w-xl leading-relaxed">
                         Pengaturan model AI, Base URL custom (OpenAI-compatible, Anthropic, Bedrock, Gemini SDK), API Key, dan uji koneksi langsung kini dikelola di tab <strong>AI Provider</strong>.
                      </p>
                   </div>
                </div>
                <button type="button" onclick="switchAdminTab('ai-providers')" class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shrink-0 transition-all shadow-sm flex items-center gap-2">
                   <span>Buka Kelola AI Provider</span> <i class="fas fa-arrow-right text-[10px]"></i>
                </button>
             </div>

             <div class="pt-4 border-t border-slate-200/50">
                <h3 class="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <i class="fas fa-database text-indigo-600"></i> Cloudflare R2 (Penyimpanan Berkas)
                </h3>
                 <p class="text-xs text-slate-500 leading-relaxed">Materi, foto, dan logo disimpan di Cloudflare R2. Bucket dikonfigurasi melalui binding <code>STORAGE</code> pada deployment Cloudflare, bukan melalui formulir ini.</p>
             </div>

              <!-- Vultr Serverless Inference (Z-Image Turbo) Settings -->
              <div class="pt-8 border-t border-slate-200/70 dark:border-slate-700 mt-8 relative z-10">
                 <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
                   <h3 class="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                     <i class="fas fa-image text-rose-600 dark:text-rose-400" aria-hidden="true"></i> Generator Gambar AI (Vultr Serverless / Z-Image Turbo)
                   </h3>
                   <span id="settings-vultr_api_key-status" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">Belum disetel</span>
                 </div>
                 <div class="space-y-3">
                    <div>
                       <label class="label" for="settings-vultr_api_key">Vultr Serverless API Key (Opsional)</label>
                       <div class="flex flex-col sm:flex-row gap-2">
                         <input type="password" id="settings-vultr_api_key" class="input-field font-mono flex-1" placeholder="Masukkan API Key Vultr..." autocomplete="new-password" data-lpignore="true">
                         <button type="button" id="btn-clear-vultr_api_key" onclick="window.clearOptionalApiKey && window.clearOptionalApiKey('vultr_api_key')" class="px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-semibold shrink-0 transition-colors cursor-pointer">
                           <i class="fas fa-trash-alt mr-1.5" aria-hidden="true"></i>Hapus / Reset Key
                         </button>
                       </div>
                    </div>
                 </div>
                 <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-3">API Key Vultr Serverless untuk generasi stimulus visual soal ujian (Z-Image Turbo / FLUX). Tombol <strong>Hapus / Reset Key</strong> hanya membersihkan kunci ini tanpa mengubah pengaturan profil lain.</p>
              </div>
             
              <div class="pt-8 border-t border-slate-200/70 mt-8 relative z-10">
                 <h3 class="font-bold text-slate-900 mb-3 text-xs uppercase tracking-widest">Pemeliharaan Cache</h3>
                 <p class="text-xs text-slate-500 mb-4">Bersihkan cache browser dan service worker lokal bila perubahan tampilan belum terlihat.</p>
                 <div class="flex flex-wrap gap-4">
                     <button type="button" onclick="clearAllCaches()" class="px-5 py-2.5 rounded-full text-xs font-semibold tracking-wide uppercase bg-white border border-slate-300 text-slate-800 hover:bg-slate-900 hover:text-white transition-colors duration-200 shadow-sm flex items-center">
                       <i class="fas fa-broom mr-2"></i>Clear Cache
                     </button>
                 </div>
             </div>
          </div>
       </div>

       <div class="flex justify-end sticky bottom-20 md:bottom-6 z-20">
         <button type="button" onclick="saveProfilKKG()" class="px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-semibold text-sm shadow-lg hover:-translate-y-0.5 transition-all duration-200 flex items-center">
           <i class="fas fa-save mr-2.5"></i>Simpan Konfigurasi
         </button>
       </div>
       </form>
    </div>

    <!-- ============================================
    AI PROVIDERS TAB - PENGELOLAAN PROVIDER AI DINAMIS
    ============================================ -->
    <div id="panel-ai-providers" data-admin-only="true" class="hidden animate-fade-in" data-tab-content="ai-providers">
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md min-h-[500px]">
        <div class="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
          <div>
            <h2 class="font-display text-2xl font-semibold text-slate-900 tracking-tighter mb-1 flex items-center gap-3">
              <span class="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-sm shadow-sm border border-indigo-100">
                <i class="fas fa-robot"></i>
              </span>
              Kelola AI Provider
            </h2>
            <p class="text-slate-600 font-light tracking-tight">Atur provider custom (OpenAI-compatible, Anthropic, Bedrock, Gemini SDK), kelola API Key, uji koneksi secara langsung, dan atur prioritas failover.</p>
          </div>
          <div class="flex items-center gap-3">
            <button onclick="loadAdminAiProviders()" class="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full font-medium text-xs transition-colors flex items-center gap-2">
              <i class="fas fa-rotate text-xs"></i> Refresh
            </button>
            <button onclick="showAddAiProviderModal()" class="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-medium text-sm shadow-md transition-all flex items-center gap-2">
              <i class="fas fa-plus text-xs"></i> Tambah Provider
            </button>
          </div>
        </div>

        <!-- Presets bar -->
        <div class="bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/70 rounded-2xl p-4 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div class="flex items-center gap-2 text-xs text-indigo-900 dark:text-indigo-200 font-medium shrink-0">
            <i class="fas fa-wand-magic-sparkles text-indigo-600 dark:text-indigo-400" aria-hidden="true"></i>
            <span>Quick-Add Preset:</span>
          </div>
          <div id="ai-presets-bar-buttons" class="flex flex-wrap gap-2 text-xs">
            <button type="button" onclick="showAddAiProviderModal('gemini-flash')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-slate-700 text-indigo-700 dark:text-indigo-300 font-medium rounded-lg border border-indigo-200/70 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + Google Gemini 2.0 Flash
            </button>
            <button type="button" onclick="showAddAiProviderModal('openai-gpt4o')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-slate-700 text-emerald-700 dark:text-emerald-300 font-medium rounded-lg border border-emerald-200/70 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + OpenAI GPT-4o
            </button>
            <button type="button" onclick="showAddAiProviderModal('claude-anthropic')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-purple-50 dark:hover:bg-slate-700 text-purple-700 dark:text-purple-300 font-medium rounded-lg border border-purple-200/70 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + Claude Sonnet 4.6
            </button>
            <button type="button" onclick="showAddAiProviderModal('groq-llama')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-amber-700 dark:text-amber-300 font-medium rounded-lg border border-amber-200/70 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + Groq LLaMA 3.3 70B
            </button>
            <button type="button" onclick="showAddAiProviderModal('openrouter-auto')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 font-medium rounded-lg border border-sky-200/70 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + OpenRouter (Auto)
            </button>
            <button type="button" onclick="showAddAiProviderModal('deepseek-v3')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-blue-700 dark:text-blue-300 font-medium rounded-lg border border-blue-200/70 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + DeepSeek V3
            </button>
            <button type="button" onclick="showAddAiProviderModal('modelscope-image')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-slate-700 text-teal-700 dark:text-teal-300 font-semibold rounded-lg border border-teal-200/80 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + ModelScope (Z-Image-Turbo Gratis)
            </button>
            <button type="button" onclick="showAddAiProviderModal('vultr-inference')" class="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-slate-700 text-rose-700 dark:text-rose-300 font-medium rounded-lg border border-rose-200/70 dark:border-slate-700 shadow-2xs transition-all cursor-pointer">
              + Vultr Serverless (Z-Image Turbo)
            </button>
          </div>
        </div>

        <!-- Providers List Container -->
        <div id="ai-providers-list">
          <div class="text-center py-12 text-slate-400">
            <i class="fas fa-spinner fa-spin mr-2"></i> Memuat provider AI...
          </div>
        </div>
      </div>
    </div>

     <!-- ============================================
    SEKOLAH TAB - HANYA DATA SEKOLAH
          TIDAK ADA: Identitas, Alamat, Struktur, Template, Logs
    ============================================ -->
    <div id="panel-sekolah" class="hidden animate-fade-in" data-tab-content="sekolah">
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md min-h-[500px]">
        <div class="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
          <div>
            <h2 class="font-display text-2xl font-semibold text-slate-900 tracking-tighter mb-1">Data Sekolah</h2>
            <p class="text-slate-600 font-light tracking-tight">Kelola daftar sekolah anggota gugus</p>
          </div>
          <button onclick="showAddSekolahModal()" class="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-medium text-sm shadow-[0_12px_24px_rgba(99,102,241,0.12)] hover:-translate-y-1 hover:shadow-lg transition-all duration-300 flex items-center">
            <i class="fas fa-plus mr-2.5 opacity-80"></i>Tambah Sekolah
          </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-4 gap-3 mb-5">
          <div class="relative md:col-span-2">
            <input type="text" id="sekolah-search-input" oninput="filterSekolahTable()" placeholder="Cari nama sekolah, NPSN, atau kepala sekolah..." class="w-full pl-9 pr-3 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500">
            <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none"></i>
          </div>
          <div>
            <select id="sekolah-tipe-filter" onchange="filterSekolahTable()" class="w-full px-3 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500">
              <option value="">Semua Tipe</option>
              <option value="negeri">Negeri</option>
              <option value="swasta">Swasta</option>
            </select>
          </div>
          <div>
            <select id="sekolah-kop-filter" onchange="filterSekolahTable()" class="w-full px-3 py-2 text-sm bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500">
              <option value="">Semua Status Kop</option>
              <option value="has">Sudah Ada Kop Surat</option>
              <option value="missing">Belum Ada Kop Surat</option>
            </select>
          </div>
        </div>

        <div class="overflow-hidden rounded-xl border border-slate-200/70 dark:border-slate-700">
          <div class="overflow-x-auto">
            <table class="w-full text-sm text-left">
              <thead class="bg-slate-100/70 dark:bg-slate-800 border-b border-slate-200/70 dark:border-slate-700">
                <tr>
                  <th class="px-4 py-4 text-center"><input id="sekolah-check-all" type="checkbox" onchange="toggleAllSekolahRows(this.checked)"></th>
                  <th class="px-4 py-4 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest">No</th>
                  <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Nama Sekolah &amp; NPSN</th>
                  <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Tipe &amp; Kop</th>
                  <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Kepala Sekolah</th>
                  <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest text-center">Guru</th>
                  <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest text-center">Aksi</th>
                </tr>
              </thead>
              <tbody id="sekolah-table-body" class="divide-y divide-[var(--color-border-subtle)] dark:divide-slate-700 bg-white dark:bg-slate-900">
                <tr><td colspan="7" class="text-center py-12 text-slate-500 dark:text-slate-400"><i class="fas fa-spinner fa-spin mr-2"></i>Memuat data sekolah...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
        <div id="sekolah-selection-toolbar" class="hidden mt-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 flex items-center justify-between">
          <span id="sekolah-selected-count" class="text-xs font-semibold text-indigo-800">0 sekolah terpilih</span>
          <button type="button" onclick="exportSelectedSekolahCsv()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors">
            <i class="fas fa-file-csv mr-1.5"></i>Ekspor Terpilih CSV
          </button>
        </div>
      </div>
    </div>
    
    <!-- ============================================
    KELOLA CP (CAPAIAN PEMBELAJARAN) TAB
    ============================================ -->
    <div id="panel-cp" class="hidden animate-fade-in space-y-6" data-tab-content="cp">
      <!-- Header banner & stats -->
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-6 md:p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div>
            <div class="flex items-center gap-2 mb-2">
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800">
                Data Master Kurikulum
              </span>
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-800">
                BSKAP No. 046 Tahun 2025 & Mulok
              </span>
            </div>
            <h2 class="font-display text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">
              Kelola Capaian Pembelajaran (CP)
            </h2>
            <p class="text-xs md:text-sm text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Atur dan mutakhirkan narasi resmi Capaian Pembelajaran serta rincian elemennya secara dinamis. Perubahan otomatis tersinkronisasi ke modul Analisis CP, Buat RPP, dan Bank Soal/Asesmen.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2.5">
            <button data-admin-only="true" onclick="confirmResetAllCP()" class="px-4 py-2.5 rounded-2xl bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 text-xs font-semibold transition-all flex items-center gap-2">
              <i class="fas fa-rotate-left text-xs"></i>Reset Semua ke Standar BSKAP
            </button>
            <button data-admin-only="true" onclick="openAddCPModal()" class="px-5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md shadow-indigo-500/20 transition-all active:scale-95 flex items-center gap-2">
              <i class="fas fa-plus text-xs"></i>Tambah Mapel/CP
            </button>
          </div>
        </div>

        <!-- Filter bar -->
        <div class="pt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <!-- Fase buttons -->
          <div class="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-2xl border border-slate-200/60 w-fit">
            <button data-fase="all" onclick="onCPFaseFilterChange('all')" class="cp-fase-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-indigo-600 text-white shadow-sm transition-all">
              Semua Fase
            </button>
            <button data-fase="Fase A" onclick="onCPFaseFilterChange('Fase A')" class="cp-fase-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-600 hover:bg-slate-100 border border-slate-200 transition-all">
              Fase A (Kelas 1-2)
            </button>
            <button data-fase="Fase B" onclick="onCPFaseFilterChange('Fase B')" class="cp-fase-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-600 hover:bg-slate-100 border border-slate-200 transition-all">
              Fase B (Kelas 3-4)
            </button>
            <button data-fase="Fase C" onclick="onCPFaseFilterChange('Fase C')" class="cp-fase-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white text-slate-600 hover:bg-slate-100 border border-slate-200 transition-all">
              Fase C (Kelas 5-6)
            </button>
          </div>

          <!-- Mapel selector & Search box -->
          <div class="flex flex-1 max-w-xl items-center gap-2.5">
            <select id="cp-filter-mapel" onchange="onCPMapelFilterChange(this.value)" class="text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500">
              <option value="all">Semua Mata Pelajaran</option>
              <option value="Pendidikan Agama dan Budi Pekerti">Pendidikan Agama</option>
              <option value="Pendidikan Pancasila">Pendidikan Pancasila</option>
              <option value="Bahasa Indonesia">Bahasa Indonesia</option>
              <option value="Matematika">Matematika</option>
              <option value="Ilmu Pengetahuan Alam dan Sosial (IPAS)">IPAS</option>
              <option value="Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)">PJOK</option>
              <option value="Bahasa Inggris">Bahasa Inggris</option>
              <option value="Seni Rupa">Seni Rupa</option>
              <option value="Seni Musik">Seni Musik</option>
              <option value="Seni Tari">Seni Tari</option>
              <option value="Seni Teater">Seni Teater</option>
              <option value="Koding dan Kecerdasan Artifisial">Koding & AI</option>
              ${state.settings?.region_profile !== 'custom' ? `
                <option value="B.Sunda">Bahasa Sunda (Mulok)</option>
                <option value="Tatanen di Bale Atikan">Tatanen di Bale Atikan (Mulok)</option>
                <option value="AKPK">AKPK (Mulok Purwakarta)</option>
              ` : String(state.settings?.muatan_lokal_list || '').split(/[\n,;]+/).map(s => s.trim()).filter(Boolean).map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)} (Mulok)</option>`).join('')}
            </select>

            <div class="relative flex-1">
              <i class="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none"></i>
              <input
                id="cp-filter-search"
                type="text"
                placeholder="Cari kata kunci CP / elemen..."
                oninput="onCPSearchInput(this.value)"
                class="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- CP Cards Grid Container -->
      <div id="cp-list-container" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- populated dynamically by cp.js -->
      </div>
    </div>

     <!-- ============================================
    USERS TAB - HANYA MANAJEMEN USER
          TIDAK ADA: Identitas, Alamat, Struktur, Template, Logs, AI Config
    ============================================ -->
    <div id="panel-users" class="hidden animate-fade-in" data-tab-content="users">
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md min-h-[500px]">
        <div class="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
          <div>
             <h2 class="font-display text-2xl font-semibold text-slate-900 tracking-tighter mb-1">Manajemen Pengguna</h2>
             <p class="text-slate-600 font-light tracking-tight">Kelola akun dan hak akses pengguna portal</p>
          </div>
          <button data-admin-only="true" onclick="showAddUserModal()" class="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-semibold text-sm shadow-sm hover:-translate-y-0.5 transition-all duration-200 flex items-center">
            <i class="fas fa-user-plus mr-2.5"></i>Tambah User
          </button>
        </div>

        <div data-operator-only="true" class="hidden mb-6 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm text-blue-800">
          <i class="fas fa-circle-info mr-2"></i>
          Anda menggunakan mode operator. Fokuskan pekerjaan pada persetujuan pengguna, data sekolah, dan operasional harian.
        </div>

        <div class="mb-6 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-3">
            <div>
              <h3 class="font-semibold text-slate-900">Approval Queue</h3>
              <p class="text-xs text-slate-500">Persetujuan pendaftaran pengguna baru</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button id="bulk-approve-btn" onclick="bulkApprovePendingUsers()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors">Setujui Terpilih</button>
              <button id="bulk-reject-btn" onclick="bulkRejectPendingUsers()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors">Tolak Terpilih</button>
              <button onclick="exportPendingApprovalsCsv()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors">Export CSV</button>
              <button onclick="loadPendingApprovals()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors">Muat Ulang</button>
            </div>
          </div>
          <p class="text-[11px] text-slate-500 mb-2">Shortcut: tekan <kbd class="px-1.5 py-0.5 border rounded bg-white">A</kbd> untuk setujui dan <kbd class="px-1.5 py-0.5 border rounded bg-white">R</kbd> untuk tolak saat ada item terpilih.</p>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 mb-3">
            <input id="pending-search-input" type="text" oninput="filterPendingApprovals()" class="input-field text-xs" placeholder="Filter antrean berdasarkan nama, email, NIP, atau sekolah...">
            <input id="bulk-reject-reason" type="text" class="input-field text-xs" placeholder="Alasan penolakan massal (opsional)">
          </div>
          <div id="pending-selection-toolbar" class="hidden sticky top-20 z-10 mb-3 rounded-xl border border-primary-200 bg-primary-50 px-3 py-2 flex items-center justify-between">
            <span id="pending-selected-count" class="text-xs font-semibold text-primary-700">0 user terpilih</span>
            <div class="flex items-center gap-2">
              <button onclick="bulkApprovePendingUsers()" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700">Setujui</button>
              <button onclick="bulkRejectPendingUsers()" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700">Tolak</button>
            </div>
          </div>
          <div class="overflow-x-auto rounded-xl border border-slate-200/80 bg-white">
            <table class="w-full text-sm text-left">
              <thead class="bg-slate-100/50 backdrop-blur-md border-b border-slate-200/70">
                <tr>
                  <th class="px-4 py-3 w-10 text-center"><input id="pending-check-all" type="checkbox" onchange="toggleAllPendingUsers(this.checked)"></th>
                  <th class="px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Nama &amp; NIP</th>
                  <th class="px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Email</th>
                  <th class="px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Sekolah</th>
                  <th class="px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Daftar</th>
                  <th class="px-4 py-3 text-[11px] font-semibold text-slate-500 uppercase tracking-widest text-center">Aksi</th>
                </tr>
              </thead>
              <tbody id="pending-users-tbody" class="bg-white">
                <tr><td colspan="6" class="px-4 py-6 text-center text-slate-500">Memuat antrean persetujuan...</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Filter & Search -->
        <div class="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6">
            <div class="relative md:col-span-2">
                <input type="text" id="user-search-input" oninput="filterAdminUsers()" placeholder="Cari nama, email, NIP, atau sekolah..." class="w-full pl-10 pr-4 py-2 bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500 transition-shadow">
                <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <i class="fas fa-search text-slate-500"></i>
                </div>
            </div>
            <div>
                <select id="user-role-filter" onchange="filterAdminUsers()" class="w-full px-4 py-2 bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500 transition-shadow">
                    <option value="">Semua Role</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="admin">Admin</option>
                    <option value="operator">Operator</option>
                    <option value="ketua_kkg">Ketua KKG</option>
                    <option value="pengawas">Pengawas Pembina</option>
                    <option value="kepala_sekolah">Kepala Sekolah</option>
                    <option value="user">User / Guru</option>
                </select>
            </div>
            <div>
                <select id="user-status-filter" onchange="filterAdminUsers()" class="w-full px-4 py-2 bg-white text-slate-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-primary-500 transition-shadow">
                    <option value="">Semua Status</option>
                    <option value="approved">Aktif / Disetujui</option>
                    <option value="pending">Menunggu Persetujuan</option>
                </select>
            </div>
        </div>

         <div class="overflow-hidden rounded-xl border border-slate-200/70">
           <div class="overflow-x-auto">
              <table class="w-full text-sm text-left">
                <thead class="bg-slate-100/50 backdrop-blur-md border-b border-slate-200/70">
                 <tr>
                   <th class="px-4 py-4 text-center"><input id="users-check-all" type="checkbox" onchange="toggleAllUserRows(this.checked)"></th>
                   <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Nama Lengkap</th>
                   <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Email</th>
                   <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Sekolah Asal</th>
                   <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 uppercase tracking-widest">Terakhir Login</th>
                   <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 uppercase tracking-widest text-center">Peran</th>
                   <th class="px-6 py-4 text-[11px] font-semibold text-slate-500 uppercase tracking-widest text-center">Aksi</th>
                 </tr>
               </thead>
               <tbody id="panel-users-tbody" class="divide-y divide-[var(--color-border-subtle)] bg-white/95 backdrop-blur-xl">
                  <!-- Content injected via JS loadAdminUsers -->
                </tbody>
              </table>
            </div>
          </div>
          <div id="users-selection-toolbar" class="hidden mt-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 flex items-center justify-between">
            <span id="users-selected-count" class="text-xs font-semibold text-indigo-800">0 pengguna terpilih</span>
            <button type="button" onclick="exportSelectedUsersCsv()" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors">
              <i class="fas fa-file-csv mr-1.5"></i>Ekspor Terpilih CSV
            </button>
          </div>
         
         <!-- Pagination -->
         <div id="users-pagination" class="mt-4 pt-4 border-t border-slate-200/70">
           <!-- Injected via JS -->
         </div>
       </div>
     </div>

     <!-- ============================================
    TEMPLATES TAB - HANYA TEMPLATE SURAT
          TIDAK ADA: Identitas, Alamat, Struktur, Logs, Users, AI Config
    ============================================ -->
    <div id="panel-templates" data-admin-only="true" class="hidden animate-fade-in" data-tab-content="templates">
      <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-8 border border-slate-200/70 shadow-sm shadow-slate-200/50 hover:shadow-md min-h-[500px]">
         <div class="flex justify-between items-center mb-8">
            <div>
              <h2 class="font-display text-2xl font-semibold text-slate-900 tracking-tighter mb-1">Template Surat</h2>
              <p class="text-slate-600 font-light tracking-tight">Kelola format surat resmi KKG</p>
            </div>
            <button type="button" onclick="showTemplateModal()" class="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-semibold text-sm shadow-sm hover:-translate-y-0.5 transition-all duration-200 flex items-center">
              <i class="fas fa-plus mr-2"></i>Buat Template
            </button>
         </div>
         
         <div class="flex flex-wrap gap-2 mb-6 pb-2">
            <button type="button" data-template-filter="" onclick="filterTemplates('')" class="template-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white border border-indigo-600 transition-colors">Semua</button>
            <button type="button" data-template-filter="undangan" onclick="filterTemplates('undangan')" class="template-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors">Undangan</button>
            <button type="button" data-template-filter="tugas" onclick="filterTemplates('tugas')" class="template-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors">Tugas</button>
            <button type="button" data-template-filter="keterangan" onclick="filterTemplates('keterangan')" class="template-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors">Keterangan</button>
            <button type="button" data-template-filter="edaran" onclick="filterTemplates('edaran')" class="template-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors">Edaran</button>
            <button type="button" data-template-filter="permohonan" onclick="filterTemplates('permohonan')" class="template-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors">Permohonan</button>
            <button type="button" data-template-filter="lainnya" onclick="filterTemplates('lainnya')" class="template-filter-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors">Lainnya</button>
         </div>

         <div id="templates-list" class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <!-- Loaded via JS -->
         </div>
      </div>
    </div>

     <!-- ============================================
    LOGS TAB - HANYA AUDIT LOGS
          TIDAK ADA: Identitas, Alamat, Struktur, Template, Users, AI Config
    ============================================ -->
    <div id="panel-logs" data-admin-only="true" class="hidden animate-fade-in" data-tab-content="logs">
        <div class="bg-white/95 backdrop-blur-xl rounded-3xl p-6 md:p-8 border border-slate-200/70 shadow-sm min-h-[500px]">
             <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 class="font-display text-2xl font-semibold text-slate-900 tracking-tighter mb-1">Log Audit &amp; Forensik Sistem</h2>
                  <p class="text-slate-600 text-sm">Pantau jejak aktivitas, filter rentang tanggal, inspeksi detail JSON, dan kelola retensi log.</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <div id="log-stats" class="text-xs font-semibold tracking-wide px-3.5 py-1.5 bg-slate-100 border border-slate-200 rounded-full text-slate-800"></div>
                  <button type="button" onclick="exportAuditLogsCsv()" class="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"><i class="fas fa-file-csv mr-1.5 text-emerald-600"></i>Export CSV</button>
                  <button type="button" onclick="loadAuditLogs(1); loadAuditStats();" class="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"><i class="fas fa-rotate mr-1.5"></i>Muat Ulang</button>
                </div>
             </div>
             <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 mb-5">
                <div>
                  <select id="log-filter-action" onchange="loadAuditLogs(1)" class="input-field text-xs"><option value="">Semua Aksi</option></select>
                </div>
                <div>
                  <select id="log-filter-entity" onchange="loadAuditLogs(1)" class="input-field text-xs"><option value="">Semua Entitas</option></select>
                </div>
                <div>
                  <input type="date" id="log-filter-start" onchange="loadAuditLogs(1)" class="input-field text-xs" title="Tanggal Mulai">
                </div>
                <div>
                  <input type="date" id="log-filter-end" onchange="loadAuditLogs(1)" class="input-field text-xs" title="Tanggal Akhir">
                </div>
                <div>
                  <select id="log-filter-limit" onchange="loadAuditLogs(1)" class="input-field text-xs">
                    <option value="10">10 baris</option>
                    <option value="25" selected>25 baris</option>
                    <option value="50">50 baris</option>
                    <option value="100">100 baris</option>
                  </select>
                </div>
                <div>
                  <input type="text" id="log-filter-search" placeholder="Cari log / detail..." class="input-field text-xs" oninput="debounceLogSearch()">
                </div>
             </div>
             
             <div class="overflow-hidden rounded-xl border border-slate-200/70 dark:border-slate-700">
                 <div class="overflow-x-auto">
                   <table class="w-full text-sm text-left">
                      <thead class="bg-slate-100/70 dark:bg-slate-800 border-b border-slate-200/70 dark:border-slate-700">
                          <tr>
                              <th class="px-6 py-3.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Waktu (WIB)</th>
                              <th class="px-6 py-3.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Aktor &amp; IP</th>
                              <th class="px-6 py-3.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest text-center">Aksi &amp; Entitas</th>
                              <th class="px-6 py-3.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest">Ringkasan Detail</th>
                              <th class="px-6 py-3.5 text-[11px] font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-widest text-center">Inspeksi</th>
                          </tr>
                      </thead>
                      <tbody id="audit-log-body" class="divide-y divide-[var(--color-border-subtle)] dark:divide-slate-700 bg-white dark:bg-slate-900"></tbody>
                   </table>
                 </div>
             </div>
             <div id="log-pagination" class="flex flex-wrap items-center justify-end mt-4 gap-2"></div>

             <!-- Retention & Cleanup Bar -->
             <div class="mt-6 pt-5 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
               <div class="text-xs text-slate-600">
                 <strong class="text-slate-800">Retensi Log Audit:</strong> Bersihkan arsip log lawas agar query D1 tetap ringan.
               </div>
               <div class="flex items-center gap-2">
                 <select id="log-cleanup-days" class="text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-800">
                   <option value="30">Simpan 30 hari terakhir</option>
                   <option value="60">Simpan 60 hari terakhir</option>
                   <option value="90" selected>Simpan 90 hari terakhir</option>
                   <option value="180">Simpan 180 hari terakhir</option>
                 </select>
                 <button id="log-cleanup-btn" type="button" onclick="cleanupAuditLogs()" class="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-600 hover:text-white transition-colors">
                   <i class="fas fa-trash-can mr-1.5"></i>Bersihkan Log Lama
                 </button>
               </div>
             </div>
        </div>
    </div>

    <!-- Modals (Sekolah, User, Template) -->
    <!-- Add Sekolah Modal -->
    <div id="sekolah-modal" role="dialog" aria-modal="true" aria-labelledby="sekolah-modal-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeSekolahModal()"></div>
        <div class="bg-white/95 backdrop-blur-xl w-full max-w-lg rounded-3xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] overflow-hidden relative z-10 animate-slide-up flex flex-col max-h-[90vh] border border-slate-200/70">
            <div class="px-8 py-6 border-b border-slate-200/70 flex justify-between items-center bg-slate-100/50 backdrop-blur-md">
                <h3 id="sekolah-modal-title" class="font-display text-xl font-semibold text-slate-900 tracking-tight">Tambah Sekolah</h3>
                <button aria-label="Tutup modal" type="button" onclick="closeSekolahModal()" class="w-8 h-8 rounded-full bg-white/95 backdrop-blur-xl border border-slate-200/70 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:border-indigo-100 transition-all shadow-sm shadow-slate-200/50"><i class="fas fa-times text-xs"></i></button>
            </div>
            <div class="overflow-y-auto p-6">
              <form id="sekolah-form" autocomplete="off" onsubmit="saveSekolah(event)" class="space-y-4">
                  <input type="hidden" name="id_sekolah">
                  <div>
                    <label class="label">Nama Sekolah <span class="text-red-500">*</span></label>
                    <input type="text" name="nama" placeholder="Contoh: SDN 1 Binaan" class="input-field" required>
                  </div>
                  
                  <div>
                    <label class="label">Alamat</label>
                    <textarea name="alamat" placeholder="Alamat lengkap sekolah..." class="input-field h-24 resize-none"></textarea>
                  </div>

                  <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="label">NPSN</label>
                        <input type="text" name="npsn" placeholder="Nomor NPSN" class="input-field">
                      </div>
                      <div>
                        <label class="label">Tipe</label>
                        <select name="tipe" class="input-field">
                          <option value="negeri">Negeri</option>
                          <option value="swasta">Swasta</option>
                        </select>
                      </div>
                  </div>
                  
                  <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="label">Kepala Sekolah</label>
                        <input type="text" name="kepala_sekolah" class="input-field">
                      </div>
                      <div>
                        <label class="label">NIP Kepsek</label>
                        <input type="text" name="nip_kepala_sekolah" class="input-field">
                      </div>
                  </div>

                  <div>
                    <label class="label">Jumlah Guru</label>
                    <input type="number" name="jumlah_guru" class="input-field">
                  </div>

                  <div class="flex items-center gap-6 pt-2">
                      <label class="flex items-center gap-2 text-sm text-slate-900 cursor-pointer">
                        <input type="checkbox" name="is_sekretariat" class="accent-primary-500 w-4 h-4"> 
                        Sekretariat KKG
                      </label>
                      <label class="flex items-center gap-2 text-sm text-slate-900 cursor-pointer">
                        <input type="checkbox" name="is_sekolah_penggerak" class="accent-primary-500 w-4 h-4"> 
                        Sekolah Penggerak
                      </label>
                  </div>

                  <div class="pt-4 border-t border-slate-200/70 mt-4">
                    <label class="label">Kop Surat (Gambar PNG/JPG)</label>
                    <input type="hidden" name="kop_surat_url">
                    <div id="kop-surat-preview" class="mb-3 hidden">
                      <img id="kop-surat-img" src="" class="w-full h-auto rounded-lg border border-slate-200 shadow-sm" alt="Preview Kop Surat">
                      <button type="button" onclick="removeKopSurat()" class="mt-2 text-xs text-red-500 hover:text-red-700"><i class="fas fa-trash mr-1"></i>Hapus Kop Surat</button>
                    </div>
                    <label class="flex items-center justify-center w-full h-24 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors">
                      <div class="text-center">
                        <i class="fas fa-cloud-upload-alt text-slate-400 text-xl mb-1"></i>
                        <p class="text-xs text-slate-500">Klik untuk upload gambar kop surat</p>
                      </div>
                      <input type="file" name="kop_surat_file" accept="image/png,image/jpeg,image/webp" class="hidden" onchange="previewKopSurat(this)">
                    </label>
                  </div>
                  
                  <button id="sekolah-submit-btn" type="submit" class="w-full mt-6 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-medium text-sm shadow-[0_12px_24px_rgba(99,102,241,0.12)] hover:-translate-y-1 hover:shadow-lg transition-all duration-300">Simpan Data Sekolah</button>
              </form>
            </div>
        </div>
    </div>
    
    <!-- Add User Modal -->
    <div id="add-user-modal" role="dialog" aria-modal="true" aria-labelledby="add-user-modal-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
         <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('add-user-modal')"></div>
         <div class="bg-white/95 backdrop-blur-xl w-full max-w-lg rounded-3xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] overflow-hidden relative z-10 animate-slide-up border border-slate-200/70">
            <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-100/50 backdrop-blur-md flex justify-between items-center">
                <h3 id="add-user-modal-title" class="font-display text-xl font-semibold text-slate-900 tracking-tight">Tambah User Baru</h3>
                <button aria-label="Tutup modal" type="button" onclick="closeAdminModal('add-user-modal')" class="w-8 h-8 rounded-full bg-white/95 backdrop-blur-xl border border-slate-200/70 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:border-indigo-100 transition-all shadow-sm shadow-slate-200/50"><i class="fas fa-times text-xs"></i></button>
            </div>
            <form onsubmit="saveNewUser(event)" class="p-6 space-y-4">
                <div>
                  <label class="label">Nama Lengkap <span class="text-red-500">*</span></label>
                  <input type="text" name="nama" class="input-field" required>
                </div>
                <div>
                  <label class="label">Email <span class="text-red-500">*</span></label>
                  <input type="email" name="email" class="input-field" required oninput="validateUserForm('add')">
                  <p id="add-user-email-hint" class="text-xs text-slate-500 mt-1">Gunakan email aktif (contoh: nama@domain.com).</p>
                </div>
                <div>
                  <label class="label">Password <span class="text-red-500">*</span></label>
                  <input type="password" name="password" class="input-field" required minlength="8" oninput="validateUserForm('add')">
                  <p id="add-user-password-hint" class="text-xs text-slate-500 mt-1">Minimal 8 karakter, kombinasi huruf dan angka.</p>
                </div>
                <div class="grid grid-cols-2 gap-4">
                    <div>
                      <label class="label">Role</label>
                      <select name="role" class="input-field"><option value="user">User / Guru</option><option value="kepala_sekolah">Kepala Sekolah</option><option value="operator">Operator</option><option value="ketua_kkg">Ketua KKG</option><option value="pengawas">Pengawas Pembina</option><option value="admin">Admin</option><option value="super_admin">Super Admin</option></select>
                    </div>
                    <div>
                      <label class="label">Sekolah</label>
                      <select name="sekolah" class="input-field w-full">
                        <option value="">-- Memuat --</option>
                      </select>
                    </div>
                </div>
                <div class="flex justify-end gap-3 pt-6 border-t border-slate-200/70 mt-6">
                    <button type="button" onclick="closeAdminModal('add-user-modal')" class="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-200/70 bg-white/95 backdrop-blur-xl text-slate-600 hover:bg-slate-100/50 backdrop-blur-md hover:text-slate-900 transition-colors">Batal</button>
                    <button id="add-user-submit" type="submit" class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-semibold text-sm shadow-sm transition-all">Simpan User</button>
                </div>
            </form>
         </div>
    </div>

    <!-- Edit User Modal -->
    <div id="edit-user-modal" role="dialog" aria-modal="true" aria-labelledby="edit-user-modal-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('edit-user-modal')"></div>
      <div class="bg-white/95 backdrop-blur-xl w-full max-w-lg rounded-3xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] overflow-hidden relative z-10 animate-slide-up border border-slate-200/70">
        <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-100/50 backdrop-blur-md flex justify-between items-center">
          <h3 id="edit-user-modal-title" class="font-display text-xl font-semibold text-slate-900 tracking-tight">Edit User</h3>
          <button aria-label="Tutup modal" type="button" onclick="closeAdminModal('edit-user-modal')" class="w-8 h-8 rounded-full bg-white/95 backdrop-blur-xl border border-slate-200/70 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:border-indigo-100 transition-all shadow-sm shadow-slate-200/50"><i class="fas fa-times text-xs"></i></button>
        </div>
        <form onsubmit="saveUser(event)" class="p-6 space-y-4">
          <input type="hidden" name="id">
            <div>
              <label class="label">Nama Lengkap</label>
              <input type="text" name="nama" class="input-field" required>
            </div>
            <div>
              <label class="label">Email</label>
              <input type="email" name="email" class="input-field" required oninput="validateUserForm('edit')">
              <p id="edit-user-email-hint" class="text-xs text-slate-500 mt-1">Format email valid wajib digunakan.</p>
            </div>
            <div>
              <label class="label">NIP</label>
              <input type="text" name="nip" class="input-field" placeholder="NIP Guru">
            </div>
            <div>
              <label class="label">Sekolah</label>
              <select name="sekolah" id="user-sekolah-select" class="input-field"><option value="">-- Pilih Sekolah --</option></select>
            </div>
            <div>
              <label class="label">Role</label>
              <select name="role" class="input-field"><option value="user">User / Guru</option><option value="kepala_sekolah">Kepala Sekolah</option><option value="operator">Operator</option><option value="ketua_kkg">Ketua KKG</option><option value="pengawas">Pengawas Pembina</option><option value="admin">Admin</option><option value="super_admin">Super Admin</option></select>
            </div>
            <div class="flex justify-end gap-3 pt-6 border-t border-slate-200/70 mt-6">
              <button type="button" onclick="closeAdminModal('edit-user-modal')" class="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-200/70 bg-white/95 backdrop-blur-xl text-slate-600 hover:bg-slate-100/50 backdrop-blur-md hover:text-slate-900 transition-colors">Batal</button>
              <button id="edit-user-submit" type="submit" class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-semibold text-sm shadow-sm transition-all">Simpan Perubahan</button>
            </div>
        </form>
      </div>
    </div>

    <!-- Reject User Modal -->
    <div id="reject-user-modal" role="dialog" aria-modal="true" aria-labelledby="reject-user-modal-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeRejectUserModal()"></div>
      <div class="bg-white/95 backdrop-blur-xl w-full max-w-md rounded-3xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] overflow-hidden relative z-10 animate-slide-up border border-slate-200/70">
        <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-100/50 backdrop-blur-md flex justify-between items-start">
          <div>
            <h3 id="reject-user-modal-title" class="font-display text-xl font-semibold text-slate-900 tracking-tight">Tolak Pendaftaran User</h3>
            <p id="reject-user-modal-subtitle" class="text-xs text-slate-500 mt-1.5"></p>
          </div>
          <button aria-label="Tutup modal" type="button" onclick="closeRejectUserModal()" class="w-8 h-8 rounded-full bg-white/95 backdrop-blur-xl border border-slate-200/70 flex items-center justify-center text-slate-500 hover:text-slate-900 hover:border-indigo-100 transition-all shadow-sm shadow-slate-200/50 shrink-0"><i class="fas fa-times text-xs"></i></button>
        </div>
        <form onsubmit="submitRejectUser(event)" class="p-6 space-y-4">
          <input type="hidden" id="reject-user-id">
          <div>
            <label class="label">Alasan Penolakan</label>
            <textarea id="reject-user-reason" class="input-field h-24 resize-none" placeholder="Contoh: Data sekolah belum lengkap"></textarea>
            <p class="text-[11px] text-rose-600 dark:text-rose-400 mt-1.5"><i class="fas fa-triangle-exclamation mr-1" aria-hidden="true"></i>Menolak pendaftar akan menghapus data pendaftaran yang belum disetujui setelah konfirmasi.</p>
          </div>
          <div class="flex justify-end gap-3 pt-6 border-t border-slate-200/70 mt-6">
            <button type="button" onclick="closeRejectUserModal()" class="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-200/70 bg-white/95 backdrop-blur-xl text-slate-600 hover:bg-slate-100/50 backdrop-blur-md hover:text-slate-900 transition-colors">Batal</button>
            <button type="submit" class="px-5 py-2.5 bg-rose-600 text-white rounded-full font-semibold text-sm shadow-sm hover:bg-rose-700 transition-all">Tolak User</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Reset Password Modal -->
    <div id="reset-password-modal" role="dialog" aria-modal="true" aria-labelledby="reset-password-modal-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeResetPasswordModal()"></div>
      <div class="bg-white/95 backdrop-blur-xl w-full max-w-md rounded-3xl shadow-[0_20px_40px_-15px_rgba(0,0,0,0.1)] overflow-hidden relative z-10 animate-slide-up border border-slate-200/70">
        <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-100/50 backdrop-blur-md flex justify-between items-start">
          <div>
            <h3 id="reset-password-modal-title" class="font-display text-xl font-semibold text-slate-900 tracking-tight">Reset Password User</h3>
            <p id="reset-password-target" class="text-xs font-semibold text-indigo-700 mt-1"></p>
            <p class="text-xs text-slate-500 mt-0.5">Password baru minimal 8 karakter, kombinasi huruf dan angka.</p>
          </div>
          <button aria-label="Tutup modal" type="button" onclick="closeResetPasswordModal()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 shrink-0"><i class="fas fa-times text-xs"></i></button>
        </div>
        <form onsubmit="submitResetPassword(event)" class="p-6 space-y-4">
          <input type="hidden" id="reset-password-user-id">
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="label mb-0">Password Baru</label>
                <div class="flex items-center gap-1.5">
                  <button type="button" onclick="generateTempPassword()" class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors"><i class="fas fa-wand-magic-sparkles mr-1"></i>Generate</button>
                  <button type="button" onclick="copyResetPassword()" class="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition-colors"><i class="fas fa-copy mr-1"></i>Salin</button>
                </div>
              </div>
              <div class="relative">
                <input id="reset-password-input" type="password" class="input-field pr-10 font-mono" minlength="8" required oninput="validateResetPassword()">
                <button type="button" aria-label="Tampilkan password" onclick="toggleResetPasswordVisibility()" class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"><i id="reset-password-eye" class="fas fa-eye text-xs"></i></button>
              </div>
              <p id="reset-password-hint" class="text-xs text-slate-500 mt-1">Password baru minimal 8 karakter, kombinasi huruf dan angka.</p>
            </div>
            <div class="flex justify-end gap-3 pt-6 border-t border-slate-200/70 mt-6">
              <button type="button" onclick="closeResetPasswordModal()" class="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-200/70 bg-white/95 backdrop-blur-xl text-slate-600 hover:bg-slate-100/50 backdrop-blur-md hover:text-slate-900 transition-colors">Batal</button>
              <button id="reset-password-submit" type="submit" class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-semibold text-sm shadow-sm transition-all">Simpan Password</button>
            </div>
        </form>
      </div>
    </div>

    <!-- Add / Edit AI Provider Modal -->
    <div id="ai-provider-modal" role="dialog" aria-modal="true" aria-labelledby="ai-provider-modal-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAiProviderModal()"></div>
      <div class="bg-white/95 backdrop-blur-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl relative z-10 animate-slide-up border border-slate-200/70">
        <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-50/80 backdrop-blur-md flex justify-between items-center sticky top-0 bg-white/95 z-10">
          <div>
            <h3 id="ai-provider-modal-title" class="font-display text-xl font-semibold text-slate-900 tracking-tight">Tambah Provider AI</h3>
            <p class="text-xs text-slate-500 mt-1">Konfigurasi endpoint, model, dan autentikasi provider AI.</p>
          </div>
          <button type="button" aria-label="Tutup modal" onclick="closeAiProviderModal()" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all shadow-sm">
            <i class="fas fa-times text-xs"></i>
          </button>
        </div>

        <form id="ai-provider-form" novalidate onsubmit="saveAiProvider(event)" class="p-8 space-y-5">
          <input type="hidden" id="ai-provider-id">

          <!-- Row 1: Name & Slug -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="label">Nama Provider <span class="text-rose-500">*</span></label>
              <input type="text" id="aip-name" required placeholder="Contoh: Google Gemini Flash" class="input-field" oninput="onAiProviderNameChange()">
            </div>
            <div>
              <label class="label">Slug Identifier <span class="text-rose-500">*</span></label>
              <input type="text" id="aip-slug" required placeholder="gemini-flash" class="input-field font-mono" onfocus="onAiProviderSlugTouch()">
              <p class="text-[11px] text-slate-400 mt-1">Huruf kecil, angka, dan tanda hubung.</p>
            </div>
          </div>

          <!-- Row 2: API Type, Capability & Priority -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="label">Tipe API <span class="text-rose-500">*</span></label>
              <select id="aip-api_type" class="input-field" onchange="onAiProviderTypeChange()">
                <option value="openai_compat">OpenAI Compatible</option>
                <option value="anthropic">Anthropic API</option>
                <option value="gemini_sdk">Google Gemini SDK</option>
                <option value="bedrock">AWS Bedrock</option>
                <option value="custom_proxy">Custom HTTP Proxy</option>
              </select>
            </div>
            <div>
              <label class="label">Kapabilitas</label>
              <select id="aip-capability" class="input-field">
                <option value="text">🤖 Text / LLM</option>
                <option value="image">🎨 Image Gen</option>
                <option value="both">🧠 Keduanya</option>
              </select>
              <p class="text-[11px] text-slate-400 mt-1">Teks (Soal/RPP) atau gambar (stimulus).</p>
            </div>
            <div>
              <label class="label">Prioritas (1 = Utama)</label>
              <input type="number" id="aip-priority" min="1" max="999" value="100" class="input-field">
              <p class="text-[11px] text-slate-400 mt-1">Angka kecil diprioritaskan.</p>
            </div>
          </div>

          <!-- Row 3: Base URL -->
          <div>
            <label class="label">Base URL <span class="text-rose-500">*</span></label>
            <input type="url" id="aip-base_url" required placeholder="https://api.openai.com/v1" class="input-field font-mono">
            <p class="text-[11px] text-slate-400 mt-1">Untuk OpenAI-compat, sistem otomatis menambahkan <code>/chat/completions</code>.</p>
          </div>

          <!-- Row 4: Model ID (with Auto-Fetch Models Button, Dropdown Picker & Chips) -->
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="label mb-0">Model ID <span class="text-rose-500">*</span></label>
              <button type="button" id="btn-fetch-models" onclick="window.fetchAiProviderModels()" class="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg border border-indigo-200/60 transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer">
                <i class="fas fa-satellite-dish text-[10px]"></i> <span>Tarik Daftar Model</span>
              </button>
            </div>
            
            <div class="space-y-2">
              <div class="relative">
                <input type="text" id="aip-model" required placeholder="Ketik atau pilih dari daftar model..." class="input-field font-mono" autocomplete="off">
              </div>

              <!-- Quick Model Select Dropdown (Visible after fetch) -->
              <div id="aip-model-select-wrapper" class="hidden">
                <div class="flex items-center gap-2">
                  <select id="aip-model-select" onchange="window.onAiModelSelectChange(this.value)" class="input-field font-mono text-xs text-indigo-900 bg-indigo-50/70 border-indigo-200 focus:border-indigo-500 py-2">
                    <option value="">-- Pilih Model dari Server --</option>
                  </select>
                </div>
              </div>

              <!-- Clickable Model Chips Container -->
              <div id="aip-model-chips" class="flex flex-wrap gap-1.5 pt-0.5"></div>
            </div>

            <p id="aip-models-feedback" class="text-[11px] text-slate-400 mt-1.5">
              💡 Klik <strong>"Tarik Daftar Model"</strong> untuk memuat seluruh model aktif langsung dari server provider.
            </p>
          </div>

          <!-- Row 5: API Key (Multi-Key Pool / Load Balancing Support) -->
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="label mb-0">API Key (Multi-Key Pool / Bulk Paste)</label>
              <span id="aip-key-count-pill" class="text-[11px] font-mono font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100 hidden">
                0 Kunci
              </span>
            </div>
            <div class="relative">
              <textarea id="aip-api_key" rows="2" placeholder="sk-...&#10;(Bisa paste 1 key per baris untuk rotasi beban otomatis / Load Balancing)" class="input-field font-mono text-xs pr-8 resize-y"></textarea>
            </div>
            <p class="text-[11px] text-slate-400 mt-1">
              💡 <strong>Tips Multi-Key:</strong> Masukkan 1 key per baris. Sistem otomatis melakukan rotasi beban (Round-Robin) dan auto-switch jika 1 key kena limit (429).
            </p>
          </div>

          <!-- Row 5: Max Tokens, Temperature & Reasoning Effort -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="label">Max Output Tokens</label>
              <input type="number" id="aip-max_tokens" min="256" max="131072" value="8192" class="input-field font-mono">
            </div>
            <div>
              <label class="label">Temperature (0.0 - 2.0)</label>
              <input type="text" inputmode="decimal" id="aip-temperature" value="0.7" placeholder="0.7" class="input-field font-mono">
            </div>
            <div>
              <label class="label">Tingkat Berpikir (Reasoning)</label>
              <select id="aip-reasoning_effort" class="input-field text-sm">
                <option value="">Default / Nonaktif</option>
                <option value="low">Low (Cepat & Hemat)</option>
                <option value="medium">Medium (Seimbang)</option>
                <option value="high">High (Maksimal & Teliti)</option>
              </select>
              <p class="text-[11px] text-slate-500 mt-1">Disarankan <b>Low</b> atau <b>Medium</b> agar streaming responsif dan tidak melampaui batas koneksi server.</p>
            </div>
          </div>

          <!-- Advanced Accordion: Headers & Body -->
          <details class="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <summary class="text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <i class="fas fa-sliders mr-1 text-slate-400"></i> Pengaturan Lanjutan (Extra Headers & Body JSON)
            </summary>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-3 border-t border-slate-200/60">
              <div>
                <div class="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                  <label class="label mb-0">Extra HTTP Headers (JSON)</label>
                  <div class="flex items-center gap-1">
                    <button type="button" onclick="window.applyExtraHeaderTemplate('openrouter')" class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-medium cursor-pointer" title="Auto-isi HTTP-Referer & X-Title">OpenRouter/xKiro</button>
                    <button type="button" onclick="window.applyExtraHeaderTemplate('anthropic')" class="text-[10px] px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 hover:bg-violet-100 font-medium cursor-pointer" title="Auto-isi anthropic-version">Anthropic</button>
                    <button type="button" onclick="window.applyExtraHeaderTemplate('empty')" class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 hover:bg-slate-300 font-medium cursor-pointer">Reset</button>
                  </div>
                </div>
                <textarea id="aip-extra_headers" rows="3" class="input-field font-mono text-xs" placeholder="{}">{}</textarea>
                <p class="text-[10px] text-slate-400 mt-1">Gunakan untuk token referer, x-title, atau header autentikasi custom.</p>
              </div>
              <div>
                <div class="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                  <label class="label mb-0">Extra Request Body (JSON)</label>
                  <div class="flex items-center gap-1">
                    <button type="button" onclick="window.applyExtraBodyTemplate('thinking_claude')" class="text-[10px] px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 hover:bg-violet-100 font-medium cursor-pointer" title="Extended Thinking Claude">Claude Thinking</button>
                    <button type="button" onclick="window.applyExtraBodyTemplate('reasoning_effort')" class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-medium cursor-pointer" title="Reasoning effort high">Reasoning</button>
                    <button type="button" onclick="window.applyExtraBodyTemplate('empty')" class="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 hover:bg-slate-300 font-medium cursor-pointer">Reset</button>
                  </div>
                </div>
                <textarea id="aip-extra_body" rows="3" class="input-field font-mono text-xs" placeholder="{}">{}</textarea>
                <p class="text-[10px] text-slate-400 mt-1">Parameter tambahan payload JSON yang dikirim ke server provider.</p>
              </div>
            </div>
          </details>

          <!-- Modal Actions -->
          <div class="flex justify-end gap-3 pt-6 border-t border-slate-200/70 mt-6">
            <button type="button" onclick="closeAiProviderModal()" class="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors">
              Batal
            </button>
            <button id="ai-provider-submit-btn" type="submit" class="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-medium text-sm shadow-md transition-all">
              <i class="fas fa-save mr-1.5"></i> Simpan Provider
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Key-by-Key Diagnostics Modal -->
    <div id="ai-key-diagnostics-modal" role="dialog" aria-modal="true" aria-labelledby="ai-key-diag-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('ai-key-diagnostics-modal')"></div>
      <div class="bg-white/95 backdrop-blur-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl relative z-10 animate-slide-up border border-slate-200/70">
        <!-- Header -->
        <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-50/80 backdrop-blur-md flex justify-between items-center sticky top-0 bg-white/95 z-10">
          <div>
            <div class="flex items-center gap-2.5">
              <span class="w-8 h-8 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center font-bold text-sm">
                <i class="fas fa-microchip"></i>
              </span>
              <div>
                <h3 id="ai-key-diag-title" class="font-display text-lg font-bold text-slate-900 tracking-tight">Diagnostik Pool Kunci AI</h3>
                <p id="ai-key-diag-subtitle" class="text-xs text-slate-500 font-mono">Hasil inspeksi status tiap kunci API</p>
              </div>
            </div>
          </div>
          <button type="button" aria-label="Tutup modal" onclick="closeAdminModal('ai-key-diagnostics-modal')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all shadow-sm">
            <i class="fas fa-times text-xs"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="p-8 space-y-6">
          <!-- Summary Cards Grid -->
          <div id="ai-key-diag-summary" class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <!-- Injected via JS -->
          </div>

          <!-- Table of Keys -->
          <div class="overflow-hidden rounded-2xl border border-slate-200/80 shadow-xs">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-50/90 text-slate-500 font-semibold border-b border-slate-200/70">
                <tr>
                  <th class="px-4 py-3 text-center w-14">Baris</th>
                  <th class="px-4 py-3">Kunci (Masked)</th>
                  <th class="px-4 py-3 text-center w-28">Status</th>
                  <th class="px-4 py-3 text-right w-24">Latency</th>
                  <th class="px-4 py-3">Keterangan / Diagnostik</th>
                </tr>
              </thead>
              <tbody id="ai-key-diag-tbody" class="divide-y divide-slate-100 font-mono">
                <!-- Injected via JS -->
              </tbody>
            </table>
          </div>

          <!-- Helpful Diagnostic Notes -->
          <div class="p-4 rounded-xl bg-amber-50/80 border border-amber-200/60 text-xs text-amber-900 flex items-start gap-3">
            <i class="fas fa-circle-info text-amber-600 mt-0.5 text-sm shrink-0"></i>
            <div>
              <p class="font-semibold text-amber-900 mb-0.5">Panduan Pengelolaan Multi-Key Pool:</p>
              <ul class="list-disc list-inside space-y-1 text-[11px] text-amber-800">
                <li>Kunci berstatus <strong>429 Rate Limit</strong> tidak mati permanen, melainkan mencapai kuota batas menit. Kunci ini akan aktif kembali setelah kuota reset.</li>
                <li>Kunci berstatus <strong>401 Unauthorized</strong> atau <strong>403 Forbidden</strong> adalah kunci salah / kedaluwarsa yang perlu diganti.</li>
                <li>Untuk mengganti baris kunci tertentu, silakan klik tombol <strong>"Buka Form Edit Provider"</strong> di bawah.</li>
              </ul>
            </div>
          </div>

          <!-- Modal Actions -->
          <div class="flex items-center justify-between pt-4 border-t border-slate-200/70">
            <button id="ai-key-diag-edit-btn" type="button" class="px-5 py-2.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/60 transition-colors flex items-center gap-2">
              <i class="fas fa-pen"></i> Buka Form Edit Provider
            </button>
            <button type="button" onclick="closeAdminModal('ai-key-diagnostics-modal')" class="px-6 py-2.5 rounded-full text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors">
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Live Image Generation Test Modal -->
    <div id="ai-image-test-modal" role="dialog" aria-modal="true" aria-labelledby="ai-img-test-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('ai-image-test-modal')"></div>
      <div class="bg-white/95 backdrop-blur-xl w-full max-w-md overflow-hidden rounded-3xl shadow-2xl relative z-10 animate-slide-up border border-slate-200/70">
        <div class="px-6 py-5 border-b border-slate-200/70 bg-slate-50/80 flex justify-between items-center">
          <div class="flex items-center gap-2.5">
            <span class="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-sm">
              <i class="fas fa-image"></i>
            </span>
            <div>
              <h3 id="ai-img-test-title" class="font-display text-base font-bold text-slate-900">Uji Live Generasi Gambar</h3>
              <p id="ai-img-test-subtitle" class="text-xs text-slate-500 font-mono">Vultr Serverless (z-image-turbo)</p>
            </div>
          </div>
          <button type="button" aria-label="Tutup modal" onclick="closeAdminModal('ai-image-test-modal')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 shadow-sm cursor-pointer">
            <i class="fas fa-times text-xs"></i>
          </button>
        </div>
        <div class="p-6 space-y-4">
          <div class="flex items-center justify-between text-xs bg-slate-100 px-3.5 py-2 rounded-xl text-slate-700 font-mono">
            <span>Status: <strong class="text-emerald-600">✓ 200 OK Live</strong></span>
            <span id="ai-img-test-latency">Latency: -</span>
          </div>
          <div class="border border-slate-200/80 rounded-2xl p-2 bg-slate-50 flex items-center justify-center min-h-[240px]">
            <div class="relative inline-block">
              <img id="ai-img-test-result" src="" alt="Hasil Uji Coba Generator Gambar" class="max-h-64 object-contain rounded-xl shadow-sm border border-slate-200 bg-white">
              <span id="ai-img-test-provider-badge" class="hidden pointer-events-none select-none absolute top-2 left-2 z-10 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold tracking-wide shadow-sm"></span>
            </div>
          </div>
          <div class="bg-indigo-50/70 border border-indigo-200/60 rounded-xl p-3 text-xs text-indigo-900">
            <p class="font-semibold mb-1">Prompt Uji Coba:</p>
            <p id="ai-img-test-prompt" class="italic text-[11px] text-indigo-800 font-mono">clear 2d educational textbook illustration of Indonesian founding father Mohammad Yamin, clean white background, vector art, sharp details</p>
          </div>
          <div class="flex justify-end pt-2">
            <button type="button" onclick="closeAdminModal('ai-image-test-modal')" class="px-6 py-2.5 rounded-full text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-700 transition-colors shadow cursor-pointer">
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Edit CP Modal -->
    <div id="modal-edit-cp" role="dialog" aria-modal="true" aria-labelledby="modal-edit-cp-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('modal-edit-cp')"></div>
      <div class="bg-white w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl shadow-2xl relative z-10 animate-slide-up border border-slate-200/80">
        <!-- Header -->
        <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-50/90 backdrop-blur-md flex justify-between items-center sticky top-0 bg-white z-10">
          <div>
            <div class="flex items-center gap-2">
              <span class="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm">
                <i class="fas fa-book-open"></i>
              </span>
              <div>
                <h3 id="modal-edit-cp-title" class="font-display text-lg font-bold text-slate-900 tracking-tight">Edit Capaian Pembelajaran</h3>
                <p class="text-xs text-slate-500">Ubah narasi CP utama dan rincian elemen pembelajaran</p>
              </div>
            </div>
          </div>
          <button type="button" aria-label="Tutup modal" onclick="closeAdminModal('modal-edit-cp')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all shadow-sm">
            <i class="fas fa-times text-xs"></i>
          </button>
        </div>

        <!-- Form Body -->
        <div class="p-8 space-y-6">
          <input type="hidden" id="edit-cp-id">

          <!-- Meta readonly info -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/60">
            <div>
              <label class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Mata Pelajaran</label>
              <input type="text" id="edit-cp-mapel" class="w-full text-xs font-bold px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-800" readonly>
            </div>
            <div>
              <label class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Fase / Tingkat</label>
              <input type="text" id="edit-cp-fase" class="w-full text-xs font-bold px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-800" readonly>
            </div>
            <div>
              <label class="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">Regulasi Rujukan</label>
              <input type="text" id="edit-cp-regulasi" class="w-full text-xs px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-800 focus:ring-2 focus:ring-indigo-500" placeholder="BSKAP No. 046 Tahun 2025">
            </div>
          </div>

          <!-- Teks CP Utama -->
          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <i class="fas fa-align-left text-indigo-500"></i> Narasi Capaian Pembelajaran (CP) Utama
              </label>
              <span class="text-[11px] text-slate-400">Digunakan untuk RPP, Soal & Analisis CP</span>
            </div>
            <textarea
              id="edit-cp-teks"
              rows="5"
              class="w-full text-xs px-4 py-3 rounded-2xl border border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-indigo-500 leading-relaxed font-sans"
              placeholder="Masukkan narasi utuh Capaian Pembelajaran..."
            ></textarea>
          </div>

          <!-- Elemen-Elemen Pembelajaran -->
          <div>
            <div class="flex items-center justify-between mb-3">
              <div>
                <h4 class="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <i class="fas fa-cubes text-indigo-500"></i> Rincian Elemen Pembelajaran
                </h4>
                <p class="text-[11px] text-slate-400">Sub-komponen materi spesifik per fase</p>
              </div>
              <button type="button" onclick="addModalElementRow()" class="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200/60 text-xs font-semibold flex items-center gap-1.5">
                <i class="fas fa-plus text-[10px]"></i> Tambah Elemen
              </button>
            </div>
            <div id="edit-cp-elements-container" class="space-y-3 max-h-72 overflow-y-auto pr-1">
              <!-- Injected by cp.js -->
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/70">
            <button type="button" onclick="closeAdminModal('modal-edit-cp')" class="px-5 py-2.5 rounded-2xl text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors">
              Batal
            </button>
            <button id="btn-save-cp-edit" type="button" onclick="saveCPEdit()" class="px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md shadow-indigo-500/20 transition-all active:scale-95 flex items-center gap-2">
              <i class="fas fa-save text-xs"></i> Simpan Perubahan
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Add Custom CP Modal -->
    <div id="modal-add-cp" role="dialog" aria-modal="true" aria-labelledby="modal-add-cp-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('modal-add-cp')"></div>
      <div class="bg-white w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-3xl shadow-2xl relative z-10 animate-slide-up border border-slate-200/80">
        <!-- Header -->
        <div class="px-8 py-6 border-b border-slate-200/70 bg-slate-50/90 backdrop-blur-md flex justify-between items-center sticky top-0 bg-white z-10">
          <div>
            <div class="flex items-center gap-2">
              <span class="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm">
                <i class="fas fa-plus"></i>
              </span>
              <div>
                <h3 id="modal-add-cp-title" class="font-display text-lg font-bold text-slate-900 tracking-tight">Tambah Capaian Pembelajaran Baru</h3>
                <p class="text-xs text-slate-500">Tambahkan mata pelajaran atau fase baru ke dalam pangkalan data</p>
              </div>
            </div>
          </div>
          <button type="button" aria-label="Tutup modal" onclick="closeAdminModal('modal-add-cp')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all shadow-sm">
            <i class="fas fa-times text-xs"></i>
          </button>
        </div>

        <!-- Form Body -->
        <div class="p-8 space-y-6">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="text-xs font-bold text-slate-800 block mb-1">Mata Pelajaran <span class="text-rose-500">*</span></label>
              <select id="add-cp-mapel" onchange="onAddMapelSelectChange(this.value)" class="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500">
                <option value="Pendidikan Agama dan Budi Pekerti">Pendidikan Agama</option>
                <option value="Pendidikan Pancasila">Pendidikan Pancasila</option>
                <option value="Bahasa Indonesia">Bahasa Indonesia</option>
                <option value="Matematika">Matematika</option>
                <option value="Ilmu Pengetahuan Alam dan Sosial (IPAS)">IPAS</option>
                <option value="Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)">PJOK</option>
                <option value="Bahasa Inggris">Bahasa Inggris</option>
                <option value="Seni Rupa">Seni Rupa</option>
                <option value="Seni Musik">Seni Musik</option>
                <option value="Seni Tari">Seni Tari</option>
                <option value="Seni Teater">Seni Teater</option>
                <option value="Koding dan Kecerdasan Artifisial">Koding & AI</option>
                ${state.settings?.region_profile !== 'custom' ? `
                  <option value="B.Sunda">Bahasa Sunda (Mulok)</option>
                  <option value="Tatanen di Bale Atikan">Tatanen di Bale Atikan (Mulok)</option>
                  <option value="AKPK">AKPK (Mulok Purwakarta)</option>
                ` : String(state.settings?.muatan_lokal_list || '').split(/[\n,;]+/).map(s => s.trim()).filter(Boolean).map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)} (Mulok)</option>`).join('')}
                <option value="__custom__">+ Mata Pelajaran Kustom Lainnya...</option>
              </select>
            </div>
            <div>
              <label class="text-xs font-bold text-slate-800 block mb-1">Fase <span class="text-rose-500">*</span></label>
              <select id="add-cp-fase" class="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500">
                <option value="Fase A">Fase A (Kelas 1 - 2)</option>
                <option value="Fase B">Fase B (Kelas 3 - 4)</option>
                <option value="Fase C">Fase C (Kelas 5 - 6)</option>
              </select>
            </div>
            <div>
              <label class="text-xs font-bold text-slate-800 block mb-1">Regulasi</label>
              <input type="text" id="add-cp-regulasi" value="BSKAP No. 046 Tahun 2025" class="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-indigo-500">
            </div>
          </div>

          <div id="add-cp-custom-mapel-wrapper" class="hidden">
            <label class="text-xs font-bold text-slate-800 block mb-1">Nama Mata Pelajaran Kustom</label>
            <input type="text" id="add-cp-custom-mapel" placeholder="Contoh: Bahasa Arab / Prakarya" class="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-indigo-500">
          </div>

          <!-- Teks CP -->
          <div>
            <label class="text-xs font-bold text-slate-800 block mb-1.5">
              Narasi Capaian Pembelajaran (CP) Utama <span class="text-rose-500">*</span>
            </label>
            <textarea
              id="add-cp-teks"
              rows="5"
              class="w-full text-xs px-4 py-3 rounded-2xl border border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-indigo-500 leading-relaxed font-sans"
              placeholder="Masukkan narasi capaian pembelajaran resmi..."
            ></textarea>
          </div>

          <!-- Elemen -->
          <div>
            <div class="flex items-center justify-between mb-3">
              <div>
                <h4 class="text-xs font-bold text-slate-800">Rincian Elemen Pembelajaran</h4>
                <p class="text-[11px] text-slate-400">Tambahkan elemen materi jika ada (opsional)</p>
              </div>
              <button type="button" onclick="addAddModalElementRow()" class="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200/60 text-xs font-semibold flex items-center gap-1.5">
                <i class="fas fa-plus text-[10px]"></i> Tambah Elemen
              </button>
            </div>
            <div id="add-cp-elements-container" class="space-y-3 max-h-72 overflow-y-auto pr-1">
              <!-- Injected by cp.js -->
            </div>
          </div>

          <!-- Footer Actions -->
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-200/70">
            <button type="button" onclick="closeAdminModal('modal-add-cp')" class="px-5 py-2.5 rounded-2xl text-xs font-medium border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors">
              Batal
            </button>
            <button id="btn-save-new-cp" type="button" onclick="saveNewCP()" class="px-6 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-md shadow-indigo-500/20 transition-all active:scale-95 flex items-center gap-2">
              <i class="fas fa-check text-xs"></i> Simpan Capaian Pembelajaran
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Template Surat Create / Edit Modal -->
    <div id="template-modal" role="dialog" aria-modal="true" aria-labelledby="template-modal-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('template-modal')"></div>
      <div class="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl relative z-10 border border-slate-200">
        <div class="px-6 py-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center sticky top-0 z-10">
          <h3 id="template-modal-title" class="font-display text-lg font-semibold text-slate-900">Buat Template Surat</h3>
          <button type="button" aria-label="Tutup modal" onclick="closeAdminModal('template-modal')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900"><i class="fas fa-times text-xs"></i></button>
        </div>
        <form id="template-form" onsubmit="saveTemplate(event)" class="p-6 space-y-4">
          <input type="hidden" name="id">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="label">Nama Template <span class="text-rose-500">*</span></label>
              <input type="text" name="nama" class="input-field" required placeholder="Contoh: Undangan Rapat Rutin KKG">
            </div>
            <div>
              <label class="label">Jenis Surat <span class="text-rose-500">*</span></label>
              <select name="jenis" class="input-field" required>
                <option value="undangan">Undangan</option>
                <option value="tugas">Tugas</option>
                <option value="keterangan">Keterangan</option>
                <option value="edaran">Edaran</option>
                <option value="permohonan">Permohonan</option>
                <option value="lainnya">Lainnya</option>
              </select>
            </div>
          </div>
          <div>
            <label class="label">Deskripsi Singkat</label>
            <input type="text" name="deskripsi" class="input-field" placeholder="Keterangan kegunaan template ini (opsional)">
          </div>
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label class="label mb-0">Isi Konten Template <span class="text-rose-500">*</span></label>
              <div class="flex flex-wrap gap-1">
                <button type="button" onclick="insertTemplateVariable('nama_kkg')" class="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100">+{{nama_kkg}}</button>
                <button type="button" onclick="insertTemplateVariable('nomor_surat')" class="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100">+{{nomor_surat}}</button>
                <button type="button" onclick="insertTemplateVariable('tanggal')" class="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100">+{{tanggal}}</button>
                <button type="button" onclick="insertTemplateVariable('perihal')" class="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100">+{{perihal}}</button>
                <button type="button" onclick="insertTemplateVariable('tempat')" class="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100">+{{tempat}}</button>
              </div>
            </div>
            <textarea name="konten" rows="8" class="input-field font-mono text-xs" required placeholder="Gunakan {{nama_variabel}} untuk bagian yang diisi otomatis..."></textarea>
          </div>
          <label class="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" name="is_active" checked class="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500">
            <span>Template aktif (tampil untuk digunakan pada generator surat)</span>
          </label>
          <div class="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onclick="closeAdminModal('template-modal')" class="px-5 py-2.5 rounded-full text-sm font-medium border border-slate-200 bg-white text-slate-600 hover:bg-slate-50">Batal</button>
            <button id="template-submit-btn" type="submit" class="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full font-semibold text-sm shadow-sm">Simpan Template</button>
          </div>
        </form>
      </div>
    </div>

    <!-- Audit Log Detail Modal -->
    <div id="audit-log-detail-modal" role="dialog" aria-modal="true" aria-labelledby="audit-log-detail-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('audit-log-detail-modal')"></div>
      <div class="bg-white w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl shadow-2xl relative z-10 border border-slate-200">
        <div class="px-6 py-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center sticky top-0 z-10">
          <h3 id="audit-log-detail-title" class="font-display text-lg font-semibold text-slate-900">Detail Forensik Log Audit</h3>
          <button type="button" aria-label="Tutup detail log" onclick="closeAdminModal('audit-log-detail-modal')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900"><i class="fas fa-times text-xs"></i></button>
        </div>
        <div class="p-6 space-y-4">
          <div id="audit-log-detail-meta"></div>
          <div>
            <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">Payload Detail (JSON)</div>
            <pre id="audit-log-detail-json" class="whitespace-pre-wrap break-all font-mono text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-2xl p-4 max-h-72 overflow-y-auto"></pre>
          </div>
          <div class="flex justify-end">
            <button type="button" onclick="closeAdminModal('audit-log-detail-modal')" class="px-5 py-2 rounded-full text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800">Tutup</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Template Surat Preview Modal -->
    <div id="template-preview-modal" role="dialog" aria-modal="true" aria-labelledby="template-preview-title" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4">
      <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" onclick="closeAdminModal('template-preview-modal')"></div>
      <div class="bg-white w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl shadow-2xl relative z-10 border border-slate-200">
        <div class="px-6 py-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center sticky top-0 z-10">
          <h3 id="template-preview-title" class="font-display text-lg font-semibold text-slate-900">Pratinjau Template</h3>
          <button type="button" aria-label="Tutup pratinjau" onclick="closeAdminModal('template-preview-modal')" class="w-8 h-8 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-900"><i class="fas fa-times text-xs"></i></button>
        </div>
        <div class="p-6 space-y-4">
          <div id="template-preview-vars" class="flex flex-wrap gap-1.5"></div>
          <pre id="template-preview-body" class="whitespace-pre-wrap font-serif text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-2xl p-5 leading-relaxed"></pre>
          <div class="flex justify-end">
            <button type="button" onclick="closeAdminModal('template-preview-modal')" class="px-5 py-2 rounded-full text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800">Tutup</button>
          </div>
        </div>
      </div>
    </div>

  `;
  return renderAdminLayout(innerContent, state.currentAdminTab || 'dashboard');
}

// Tab Switching
