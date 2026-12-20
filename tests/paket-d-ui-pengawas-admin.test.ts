import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Window } from 'happy-dom';

function ensureDomEnvironment() {
  if (typeof globalThis.document !== 'undefined' && typeof globalThis.window !== 'undefined') return;
  const win = new Window({ url: 'http://localhost:8788/admin' });
  const bindings: Record<string, any> = {
    window: win,
    document: win.document,
    navigator: win.navigator,
    localStorage: win.localStorage,
    sessionStorage: win.sessionStorage,
    HTMLElement: win.HTMLElement,
    HTMLInputElement: win.HTMLInputElement,
    HTMLSelectElement: win.HTMLSelectElement,
    HTMLButtonElement: win.HTMLButtonElement,
    HTMLImageElement: win.HTMLImageElement,
    Event: win.Event,
    CustomEvent: win.CustomEvent,
    MutationObserver: win.MutationObserver,
    requestAnimationFrame: (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id: any) => clearTimeout(id),
    getComputedStyle: win.getComputedStyle.bind(win),
  };
  for (const [k, v] of Object.entries(bindings)) {
    Object.defineProperty(globalThis, k, { value: v, writable: true, configurable: true });
  }
}

ensureDomEnvironment();

function jsonResponse(payload: any, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const importJs = (path: string): Promise<any> => import(/* @vite-ignore */ path);

async function flushMicrotasks(ticks = 6) {
  for (let i = 0; i < ticks; i++) {
    await Promise.resolve();
  }
}

async function clickConfirmDialog(action: 'ok' | 'cancel') {
  for (let i = 0; i < 20; i++) {
    const btn = document.querySelector(`[role="alertdialog"] [data-confirm-action="${action}"]`) as HTMLButtonElement | null;
    if (btn) {
      btn.click();
      await new Promise((r) => setTimeout(r, 180));
      return true;
    }
    await new Promise((r) => setTimeout(r, 10));
  }
  return false;
}

describe('Paket D — Ruang Pengawas (Self-Service TTD + Dark Mode) & Panel Admin Polish', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.documentElement.classList.remove('dark');
    document.cookie = 'csrf_token=test-csrf-token; path=/';
    (window as any).showToast = vi.fn();
    (window as any).state = { user: null, settings: {}, currentPage: 'admin', currentAdminTab: 'dashboard' };
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.innerHTML = '';
    document.documentElement.classList.remove('dark');
  });

  describe('1. Ruang Pengawas — Dark Mode Lengkap & Tab 4 Self-Service TTD/PIN', () => {
    it('renders full Dark Mode classes across all 4 tabs and Tab 4 Self-Service TTD preview, canvas, auto-remove BG, delete TTD, and clear PIN', async () => {
      const fetchCalls: Array<{ url: string; method: string; body: any }> = [];
      vi.stubGlobal('fetch', vi.fn(async (input: any, init?: RequestInit) => {
        const url = String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        fetchCalls.push({ url, method, body: init?.body });

        if (url.includes('/api/pengawas/overview')) {
          return jsonResponse({
            success: true,
            data: {
              viewer_role: 'pengawas',
              can_sign_pengawas: true,
              pengawas_signer_ready: {
                has_pin: true,
                has_signature: true,
                signature_preview_url: '/api/sertifikat/signers/pengawas/preview/signature',
                nama_gelar: 'Dra. Hj. Siti Rohmah, M.Pd.',
                nip: '196805141992032004',
              },
              summary: {
                total_sekolah: 8,
                total_guru: 64,
                total_kegiatan: 12,
                total_sertifikat_terbit: 40,
                total_jp_terbit: 160,
                menunggu_ttd_pengawas: 1,
                menunggu_ttd_ketua: 0,
                disetujui_count: 11,
              },
              activities: [
                {
                  id: 101,
                  nama_kegiatan: 'Workshop Kurikulum Merdeka',
                  tanggal: '2026-08-12',
                  tempat: 'SDN 1 Binaan',
                  alokasi_jp: 4,
                  approval_status: 'menunggu_ttd_pengawas',
                  ttd_ketua_nama: 'Ketua KKG',
                  ttd_ketua_at: '2026-08-12 10:00:00',
                  ttd_pengawas_at: null,
                  hadir_count: 25,
                  ready_reflection_count: 20,
                  issued_count: 0,
                  needs_pengawas_sign: true,
                },
              ],
              schools_summary: [
                { id: 1, nama: 'SDN 1 Binaan', npsn: '20231001', kepala_sekolah: 'Budi, S.Pd.', guru_terdaftar: 12, hadir_total: 10, sertifikat_total: 8, is_sekretariat: true, is_sekolah_penggerak: false },
              ],
              organisasi: { nama_kkg: 'KKG Gugus 1', pengawas_nama: 'Dra. Hj. Siti Rohmah, M.Pd.', pengawas_nip: '196805141992032004' },
            },
          });
        }
        if (url.includes('/api/pengawas/analytics/schools')) {
          return jsonResponse({
            success: true,
            data: {
              selected_month: '2026-08',
              available_months: ['2026-08'],
              summary: { total_generations: 18, active_schools_count: 1, total_schools_count: 1, active_teachers_count: 4, total_cp: 3, total_rpp: 6, total_asesmen: 4, total_program: 2, total_slide: 2, total_tts: 1 },
              leaderboard: [
                { nama: 'SDN 1 Binaan', npsn: '20231001', total_cp: 3, total_rpp: 6, total_asesmen: 4, total_program: 2, total_slide: 2, total_tts: 1, total_all: 18, active_teachers_count: 4, registered_teachers_count: 10, participation_pct: 40, top_teacher: { nama: 'Ibu Ani', count: 8 }, teachers: [] },
              ],
            },
          });
        }
        if (url.includes('/api/sertifikat/signers/pengawas/asset/signature') && method === 'DELETE') {
          return jsonResponse({ success: true, data: { deleted: true }, message: 'Aset berhasil dihapus' });
        }
        if (url.includes('/api/sertifikat/signers/pengawas') && method === 'PUT') {
          return jsonResponse({ success: true, data: { has_pin: false }, message: 'PIN berhasil direset' });
        }
        if (url.includes('/api/sertifikat/signers')) {
          return jsonResponse({
            success: true,
            data: {
              pengawas: {
                role_type: 'pengawas',
                nama_gelar: 'Dra. Hj. Siti Rohmah, M.Pd.',
                nip: '196805141992032004',
                jabatan: 'Pengawas Pembina SD',
                instansi: 'Korwil Pendidikan',
                has_signature: true,
                has_pin: true,
              },
            },
          });
        }
        return jsonResponse({ success: true, data: {} });
      }));

      const { state } = await importJs('../public/static/js/state.js');
      state.user = { id: 9, nama: 'Pengawas', role: 'user', role_extended: 'pengawas' } as any;
      state.settings = { nama_kkg: 'KKG Gugus 1' } as any;

      const { renderPengawas, initPengawas, removeWhiteBackgroundFromPixels } = await importJs('../public/static/js/pages/pengawas.js');
      document.body.innerHTML = await renderPengawas();
      await initPengawas();

      // Verify Dark Mode across all 4 tabs
      for (const tab of ['approvals', 'ai', 'schools', 'signer'] as const) {
        (window as any).switchPengawasTab(tab);
        const tabHtml = document.getElementById('pengawas-tab-content')?.innerHTML || '';
        expect(tabHtml, `Tab "${tab}" must support dark:bg-slate-900`).toContain('dark:bg-slate-900');
        expect(tabHtml, `Tab "${tab}" must support dark:text-slate-100`).toContain('dark:text-slate-100');
        expect(tabHtml, `Tab "${tab}" must support dark:border-slate-700`).toContain('dark:border-slate-700');
      }

      // Header must not hardcode inline #ffffff background that breaks Dark Mode
      const headerSection = document.querySelector('#pengawas-workspace > section');
      expect(headerSection?.getAttribute('style') || '').not.toContain('#ffffff');

      // Tab 4 Self-Service elements
      const previewImg = document.getElementById('pgw-ttd-preview-img') as HTMLImageElement | null;
      expect(previewImg).not.toBeNull();
      expect(previewImg?.getAttribute('src')).toMatch(/^\/api\/sertifikat\/signers\/pengawas\/preview\/signature\?t=\d+/);
      expect(document.getElementById('pgw-btn-delete-ttd')).not.toBeNull();
      expect(document.getElementById('pgw-sig-canvas')).not.toBeNull();
      const autoRemoveCb = document.getElementById('pgw-ttd-auto-remove-bg') as HTMLInputElement | null;
      expect(autoRemoveCb?.checked).toBe(true);
      expect(document.getElementById('pgw-btn-clear-pin')).not.toBeNull();

      // Pure pixel check for auto-remove white background
      const pixels = new Uint8ClampedArray([
        250, 250, 250, 255, // pure white paper -> alpha 0
        15, 41, 100, 255,   // dark blue ink -> opaque
      ]);
      removeWhiteBackgroundFromPixels(pixels);
      expect(pixels[3]).toBe(0);
      expect(pixels[7]).toBe(255);

      // Delete TTD requires confirmation modal
      const delCancelPromise = (window as any).deletePengawasSignatureAsset();
      expect(await clickConfirmDialog('cancel')).toBe(true);
      await delCancelPromise;
      expect(fetchCalls.some((c) => c.method === 'DELETE' && c.url.includes('/asset/signature'))).toBe(false);

      const delOkPromise = (window as any).deletePengawasSignatureAsset();
      expect(await clickConfirmDialog('ok')).toBe(true);
      await delOkPromise;
      expect(fetchCalls.some((c) => c.method === 'DELETE' && c.url.includes('/api/sertifikat/signers/pengawas/asset/signature'))).toBe(true);

      // Clear PIN requires confirmation modal & sends { clear_pin: true }
      const pinOkPromise = (window as any).clearPengawasSignerPin();
      expect(await clickConfirmDialog('ok')).toBe(true);
      await pinOkPromise;
      const pinPut = fetchCalls.find((c) => c.method === 'PUT' && c.url.includes('/api/sertifikat/signers/pengawas'));
      expect(pinPut).toBeDefined();
      expect(JSON.parse(String(pinPut?.body))).toEqual({ clear_pin: true });
    });
  });

  describe('2. Admin FinOps Breakdown, R2 Image Cache Purge, Dynamic Period Label & Chart.js Dark Mode', () => {
    it('preserves Paket C #cp-filter-mapel and #profil-kode_surat_kkg while adding FinOps breakdown & Purge Cache R2 UI slots', () => {
      const adminSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin.js'), 'utf8');
      expect(adminSrc).toContain('id="cp-filter-mapel"');
      expect(adminSrc).toContain('id="profil-kode_surat_kkg"');
      expect(adminSrc).not.toContain('User Baru Bulan Ini');
      expect(adminSrc).toContain('id="metric-new-users-label"');
      expect(adminSrc).toContain('id="finops-truncated-warning"');
      expect(adminSrc).toContain('id="finops-by-provider-box"');
      expect(adminSrc).toContain('id="finops-by-school-box"');
      expect(adminSrc).toContain('id="btn-purge-image-cache"');
    });

    it('renders FinOps by_provider, by_school, pending_r2_gc, truncated warning, dynamic period label, Chart.js Dark Mode, and confirmed R2 cache purge', async () => {
      const calls: Array<{ url: string; method: string; body: any }> = [];
      vi.stubGlobal('fetch', vi.fn(async (input: any, init?: RequestInit) => {
        const url = String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        calls.push({ url, method, body: init?.body });

        if (url.includes('/api/admin/dashboard')) {
          return jsonResponse({
            success: true,
            data: {
              total_guru: 50,
              total_surat: 10,
              total_proker: 5,
              total_kegiatan: 4,
              total_materi: 6,
              analytics: { new_users_this_month: 7, active_users_today: 12, error_logs_24h: 0, period_days: 90 },
            },
          });
        }
        if (url.includes('/api/admin/users/approval-stats')) {
          return jsonResponse({ success: true, data: { pending: 2 } });
        }
        if (url.includes('/api/admin/users/pending')) {
          return jsonResponse({ success: true, data: [] });
        }
        if (url.includes('/api/admin/logs')) {
          return jsonResponse({ success: true, data: { logs: [] } });
        }
        if (url.includes('/api/admin/analytics/schools')) {
          return jsonResponse({ success: true, data: { selected_month: '2026-08', available_months: ['2026-08'], summary: {}, leaderboard: [] } });
        }
        if (url.includes('/api/dashboard/upcoming')) {
          return jsonResponse({ success: true, data: [] });
        }
        if (url.includes('/api/dashboard/trends')) {
          return jsonResponse({ success: true, data: { ai: [{ period: '2026-08-01', count: 5 }], surat: [], absensi: [] } });
        }
        if (url.includes('/api/dashboard/members')) {
          return jsonResponse({ success: true, data: { bySchool: [{ sekolah: 'SDN 1', count: 10 }] } });
        }
        if (url.includes('/api/admin/ai/finops')) {
          return jsonResponse({
            success: true,
            data: {
              truncated: true,
              row_limit: 5000,
              totals: { requests: 120, prompt_tokens: 50000, completion_tokens: 25000, total_tokens: 75000, estimated_cost_usd: 0.42, estimated_cost_idr: 6720, failover_count: 2, failover_rate_pct: 1.7, avg_duration_ms: 900 },
              by_provider: [{ ai_provider: 'gemini-flash', model_name: 'gemini-2.0-flash', requests: 100, total_tokens: 60000, cost_usd: 0.3, cost_idr: 4800, failovers: 1 }],
              by_school: [{ sekolah: 'SDN 1 Binaan', requests: 80, total_tokens: 50000, cost_usd: 0.25, cost_idr: 4000, quota_enabled: true, quota_request_limit: 100, quota_utilization_pct: 80 }],
              quotas: [],
            },
          });
        }
        if (url.includes('/api/admin/storage/summary')) {
          return jsonResponse({
            success: true,
            data: { r2_assets: 20, r2_bytes: 204800, d1_blob_assets: 1, d1_blob_bytes: 10240, orphan_assets: 3, orphan_bytes: 4096, pending_r2_gc: 7, image_cache: { objects: 500, bytes: 1048576, truncated: true } },
          });
        }
        if (url.includes('/api/admin/backup/history')) {
          return jsonResponse({ success: true, data: { runs: [] } });
        }
        if (url.includes('/api/admin/storage/image-cache/purge') && method === 'POST') {
          return jsonResponse({ success: true, data: { scanned: 25, deleted: 25 }, message: 'Cache gambar dibersihkan: 25 dari 25 objek dihapus' });
        }
        return jsonResponse({ success: true, data: {} });
      }));

      document.body.innerHTML = `
        <div id="panel-dashboard">
          <p id="metric-new-users-label">User Baru (30 Hari Terakhir)</p>
          <p id="metric-new-users">0</p>
          <p id="metric-active-users">0</p>
          <p id="metric-pending-users">0</p>
          <p id="metric-content-total">0</p>
          <div id="sla-overview"></div>
          <canvas id="activity-chart"></canvas>
          <canvas id="member-chart"></canvas>
          <details id="admin-enterprise-ops-section" open>
            <div id="finops-truncated-warning" class="hidden"><span></span></div>
            <p id="finops-total-requests"></p><p id="finops-avg-duration"></p>
            <p id="finops-total-tokens"></p><p id="finops-token-split"></p>
            <p id="finops-cost-idr"></p><p id="finops-cost-usd"></p>
            <p id="finops-failover-count"></p><p id="finops-failover-rate"></p>
            <div id="finops-by-provider-box"></div>
            <div id="finops-by-school-box"></div>
            <select id="finops-quota-target"><option value="*">Default</option></select>
            <div id="storage-summary-box"></div>
            <button id="btn-purge-image-cache"></button>
            <div id="backup-history-box"></div>
          </details>
        </div>
      `;

      const chartConfigs: any[] = [];
      const chartInstances: any[] = [];
      const chartCtor = vi.fn().mockImplementation(function (_ctx: any, cfg: any) {
        chartConfigs.push(cfg);
        const inst = { options: cfg.options, data: cfg.data, destroy: vi.fn(), update: vi.fn(), resize: vi.fn() };
        chartInstances.push(inst);
        return inst;
      });
      (window as any).Chart = chartCtor;
      vi.stubGlobal('Chart', chartCtor);

      const { state } = await importJs('../public/static/js/state.js');
      state.user = { id: 1, role: 'admin' } as any;
      const { getChartThemeColors } = await importJs('../public/static/js/pages/admin-modules/dashboard.js');

      // Test Light vs Dark Chart theme colors
      const lightColors = getChartThemeColors();
      document.documentElement.classList.add('dark');
      const darkColors = getChartThemeColors();
      expect(lightColors.isDark).toBe(false);
      expect(darkColors.isDark).toBe(true);
      expect(darkColors.tickColor).not.toBe(lightColors.tickColor);
      expect(darkColors.gridColor).not.toBe(lightColors.gridColor);
      expect(darkColors.tooltipBg).not.toBe(lightColors.tooltipBg);
      expect(darkColors.legendColor).not.toBe(lightColors.legendColor);

      // Load dashboard & verify dynamic label + Dark Mode Chart.js config
      await (window as any).loadAdminDashboard(false);
      expect(document.getElementById('metric-new-users-label')?.textContent).toBe('User Baru (90 Hari Terakhir)');
      expect(chartConfigs.length).toBeGreaterThanOrEqual(2);
      const lineCfg = chartConfigs.find((c) => c.type === 'line');
      expect(lineCfg.options.scales.x.ticks.color).toBe(darkColors.tickColor);
      expect(lineCfg.options.scales.y.grid.color).toBe(darkColors.gridColor);
      expect(lineCfg.options.plugins.tooltip.backgroundColor).toBe(darkColors.tooltipBg);
      expect(lineCfg.options.plugins.legend.labels.color).toBe(darkColors.legendColor);

      // Load Enterprise Ops panel & verify breakdown + pending_r2_gc + truncated warning
      await (window as any).loadEnterpriseOpsPanel(true);
      const warnEl = document.getElementById('finops-truncated-warning');
      expect(warnEl?.classList.contains('hidden')).toBe(false);
      expect(warnEl?.textContent).toContain('5.000');
      expect(document.getElementById('finops-by-provider-box')?.textContent).toContain('gemini-flash');
      expect(document.getElementById('finops-by-school-box')?.textContent).toContain('SDN 1 Binaan');
      expect(document.getElementById('finops-by-school-box')?.textContent).toContain('80%');
      const storageHtml = document.getElementById('storage-summary-box')?.innerHTML || '';
      expect(storageHtml).toContain('Antrean GC R2 Tertunda');
      expect(storageHtml).toContain('7 objek');
      expect(storageHtml).toContain('500+');

      // Purge Image Cache R2 requires confirmation modal
      const cancelPurge = (window as any).triggerPurgeImageCache();
      expect(await clickConfirmDialog('cancel')).toBe(true);
      await cancelPurge;
      expect(calls.some((c) => c.url.includes('/image-cache/purge'))).toBe(false);

      const confirmPurge = (window as any).triggerPurgeImageCache();
      expect(await clickConfirmDialog('ok')).toBe(true);
      await confirmPurge;
      const purgeCall = calls.find((c) => c.method === 'POST' && c.url.includes('/api/admin/storage/image-cache/purge'));
      expect(purgeCall).toBeDefined();
    });
  });

  describe('3. Safe Undo Bar & Destructive Confirmation Modals (shared-state, ai-providers, users)', () => {
    it('flushes previous pending undo action cleanly instead of silently cancelling when a new action arrives', async () => {
      vi.useFakeTimers();
      const { showUndoActionBar, cancelUndoActionBar } = await importJs('../public/static/js/pages/admin-modules/shared-state.js');
      cancelUndoActionBar();

      const confirmA = vi.fn();
      const undoA = vi.fn();
      const confirmB = vi.fn();
      const undoB = vi.fn();

      showUndoActionBar('Hapus Item A', confirmA, undoA, 5000);
      vi.advanceTimersByTime(1500);
      expect(confirmA).not.toHaveBeenCalled();

      // Action B arrives while Action A is still counting down -> Action A must flush cleanly!
      showUndoActionBar('Hapus Item B', confirmB, undoB, 5000);
      await flushMicrotasks();

      expect(confirmA).toHaveBeenCalledTimes(1);
      expect(undoA).not.toHaveBeenCalled();
      expect(confirmB).not.toHaveBeenCalled();

      // Cancelling Action B via Undo button must not re-fire Action A
      const undoBtn = document.getElementById('admin-undo-btn') as HTMLButtonElement | null;
      expect(undoBtn).not.toBeNull();
      undoBtn?.click();
      vi.advanceTimersByTime(6000);
      await flushMicrotasks();

      expect(confirmA).toHaveBeenCalledTimes(1);
      expect(confirmB).not.toHaveBeenCalled();
      expect(undoB).toHaveBeenCalledTimes(1);
    });

    it('enforces confirmation modal on deleteAiProvider and syncs all 14 presets with backend ai-providers.ts', async () => {
      const backendSrc = readFileSync(resolve(process.cwd(), 'src/routes/admin/ai-providers.ts'), 'utf8');
      const backendSlugs = [...backendSrc.matchAll(/slug:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);
      expect(backendSlugs.length).toBe(14);

      const { DEFAULT_AI_PRESETS, resolveAiPreset } = await importJs('../public/static/js/pages/admin-modules/ai-providers.js');
      expect(DEFAULT_AI_PRESETS.map((p: any) => p.slug)).toEqual(backendSlugs);
      expect(resolveAiPreset('vultr_inference')?.slug).toBe('vultr-inference');
      expect(resolveAiPreset('openrouter')?.slug).toBe('openrouter-auto');

      const fetchMock = vi.fn(async () => jsonResponse({ success: true, data: [] }));
      vi.stubGlobal('fetch', fetchMock);

      // Cancel deleteAiProvider -> no undo bar, no DELETE call
      const cancelDel = (window as any).deleteAiProvider(42, 'Demo Provider');
      expect(await clickConfirmDialog('cancel')).toBe(true);
      await cancelDel;
      expect(document.getElementById('admin-undo-bar')).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();

      // Confirm deleteAiProvider -> schedules safe undo bar
      const okDel = (window as any).deleteAiProvider(42, 'Demo Provider');
      expect(await clickConfirmDialog('ok')).toBe(true);
      await okDel;
      expect(document.getElementById('admin-undo-bar')).not.toBeNull();

      const { cancelUndoActionBar } = await importJs('../public/static/js/pages/admin-modules/shared-state.js');
      cancelUndoActionBar();
    });

    it('enforces confirmation modal on bulkRejectPendingUsers (and keyboard shortcut R), reject, and super_admin role dropdown visibility', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ success: true, data: { rejected: 1 } })));

      const { state } = await importJs('../public/static/js/state.js');
      const { pendingApprovalState, cancelUndoActionBar } = await importJs('../public/static/js/pages/admin-modules/shared-state.js');
      const { syncUserRoleDropdownOptions } = await importJs('../public/static/js/pages/admin-modules/users.js');

      // 1. bulkRejectPendingUsers requires confirmation modal
      pendingApprovalState.selectedIds.clear();
      pendingApprovalState.selectedIds.add('77');
      document.body.innerHTML = `<input id="bulk-reject-reason" value="Duplikat" /><button id="bulk-reject-btn"></button>`;

      const bulkCancel = (window as any).bulkRejectPendingUsers();
      expect(await clickConfirmDialog('cancel')).toBe(true);
      await bulkCancel;
      expect(document.getElementById('admin-undo-bar')).toBeNull();

      const bulkOk = (window as any).bulkRejectPendingUsers();
      expect(await clickConfirmDialog('ok')).toBe(true);
      await bulkOk;
      expect(document.getElementById('admin-undo-bar')).not.toBeNull();
      cancelUndoActionBar();

      // 2. submitRejectUser (single reject) requires confirmation modal
      document.body.innerHTML = `
        <div id="reject-user-modal">
          <p id="reject-user-modal-subtitle">Pengguna: Calon Guru</p>
          <input id="reject-user-id" value="88" />
          <textarea id="reject-user-reason">Data belum valid</textarea>
        </div>
      `;
      const rejectCancel = (window as any).submitRejectUser({ preventDefault: vi.fn() });
      expect(await clickConfirmDialog('cancel')).toBe(true);
      await rejectCancel;
      expect(document.getElementById('admin-undo-bar')).toBeNull();

      // 3. Keyboard shortcut R routes through bulkRejectPendingUsers -> opens confirmation modal
      const uiSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin-modules/ui.js'), 'utf8');
      expect(uiSrc).toMatch(/if\s*\(key === 'r'\)\s*\{[\s\S]*?bulkRejectPendingUsers\(\)/);

      // 4. Role dropdown includes super_admin only when permitted
      const selectEl = document.createElement('select');
      state.user = { id: 1, role: 'super_admin' } as any;
      syncUserRoleDropdownOptions(selectEl, 'admin');
      expect(Array.from(selectEl.options).some((o) => o.value === 'super_admin')).toBe(true);
      expect(selectEl.disabled).toBe(false);

      state.user = { id: 2, role: 'admin' } as any;
      syncUserRoleDropdownOptions(selectEl, 'user');
      expect(Array.from(selectEl.options).some((o) => o.value === 'super_admin')).toBe(false);
    });
  });

  describe('4. Sub-Modul Admin Polish (templates, logs, sekolah, settings)', () => {
    it('adds Duplikat button calling POST /api/templates/:id/duplicate in templates.js', async () => {
      const calls: Array<{ url: string; method: string }> = [];
      vi.stubGlobal('fetch', vi.fn(async (input: any, init?: RequestInit) => {
        const url = String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        calls.push({ url, method });
        if (url.includes('/api/templates/5/duplicate') && method === 'POST') {
          return jsonResponse({ success: true, data: { id: 6, nama: 'Undangan Rapat (Copy)' }, message: 'Template berhasil diduplikasi' }, 201);
        }
        return jsonResponse({
          success: true,
          data: [{ id: 5, nama: 'Undangan Rapat', jenis: 'undangan', deskripsi: 'Format standar', is_active: 1, variables: ['hari'], created_at: '2026-08-01' }],
        });
      }));

      document.body.innerHTML = `<div id="templates-list"></div>`;
      await importJs('../public/static/js/pages/admin-modules/templates.js');
      await (window as any).loadTemplates();

      const listHtml = document.getElementById('templates-list')?.innerHTML || '';
      expect(listHtml).toContain('duplicateTemplate(5)');
      expect(listHtml).toContain('Duplikat');

      await (window as any).duplicateTemplate(5);
      expect(calls.some((c) => c.method === 'POST' && c.url.includes('/api/templates/5/duplicate'))).toBe(true);
    });

    it('exports UTF-8 BOM + CSV formula injection protection and Dark Mode row classes in logs.js & sekolah.js', async () => {
      const { buildAuditLogsCsv } = await importJs('../public/static/js/pages/admin-modules/logs.js');
      const { buildSekolahCsv } = await importJs('../public/static/js/pages/admin-modules/sekolah.js');

      const logsCsv = buildAuditLogsCsv([
        { id: 1, created_at: '2026-08-01', user_name: '=CMD|calc', user_email: 'a@b.id', action: 'LOGIN', entity_type: 'user', entity_id: 1, ip_address: '1.1.1.1', details: { note: '+SUM(A1)' } },
      ]);
      expect(logsCsv.startsWith('\uFEFF')).toBe(true);
      expect(logsCsv).toContain(`"'=CMD|calc"`);

      const sekolahCsv = buildSekolahCsv([
        { id: 1, nama: '@EVIL()', npsn: '20231001', tipe: 'negeri', kepala_sekolah: '-1+1', nip_kepala_sekolah: '', jumlah_guru: 10, alamat: 'Jl. Mawar', is_sekretariat: 0, is_sekolah_penggerak: 1 },
      ]);
      expect(sekolahCsv.startsWith('\uFEFF')).toBe(true);
      expect(sekolahCsv).toContain(`"'@EVIL()"`);
      expect(sekolahCsv).toContain(`"'-1+1"`);

      const logsSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin-modules/logs.js'), 'utf8');
      const sekolahSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin-modules/sekolah.js'), 'utf8');
      expect(logsSrc).toContain('dark:odd:bg-slate-900');
      expect(logsSrc).toContain('dark:even:bg-slate-800/60');
      expect(sekolahSrc).toContain('dark:odd:bg-slate-900');
      expect(sekolahSrc).toContain('dark:even:bg-slate-800/60');
    });

    it('removes location.reload() from uploadLogo and supports clearing optional vultr_api_key without overwriting other fields in settings.js', async () => {
      const settingsSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin-modules/settings.js'), 'utf8');
      expect(settingsSrc).not.toContain('location.reload');

      const putPayloads: any[] = [];
      vi.stubGlobal('fetch', vi.fn(async (input: any, init?: RequestInit) => {
        const url = String(input);
        const method = String(init?.method || 'GET').toUpperCase();
        if (url.includes('/api/admin/settings/logo') && method === 'POST') {
          return jsonResponse({ success: true, data: { logo_url: '/api/files/logos/new-logo.png' } });
        }
        if (url.includes('/api/admin/settings') && method === 'PUT') {
          putPayloads.push(JSON.parse(String(init?.body || '{}')));
          return jsonResponse({ success: true, data: null });
        }
        return jsonResponse({ success: true, data: {} });
      }));

      document.body.innerHTML = `
        <div id="logo-preview"></div>
        <div id="kop-surat-live-preview"></div>
        <input id="profil-nama_kkg" value="Draft Belum Disimpan" />
        <input id="settings-vultr_api_key" value="vult****9876" />
        <span id="settings-vultr_api_key-status">Tersimpan</span>
        <button id="btn-clear-vultr_api_key"></button>
      `;

      const { state } = await importJs('../public/static/js/state.js');
      state.settings = { logo_url: '/static/img/logo-kkg.png' } as any;
      (window as any).state.settings = state.settings;
      await importJs('../public/static/js/pages/admin-modules/settings.js');

      const updatedEvents: any[] = [];
      document.addEventListener('settings-updated', (ev: any) => updatedEvents.push(ev.detail), { once: true });

      // Upload logo updates DOM & state without clearing unsaved draft
      const fakePng = new File([new Uint8Array([137, 80, 78, 71])], 'logo.png', { type: 'image/svg+xml' });
      const fakeInput: any = { files: [fakePng], value: 'logo.png' };
      await (window as any).uploadLogo(fakeInput);

      expect(document.getElementById('logo-preview')?.innerHTML).toContain('/api/files/logos/new-logo.png');
      expect(state.settings.logo_url).toBe('/api/files/logos/new-logo.png');
      expect((document.getElementById('profil-nama_kkg') as HTMLInputElement).value).toBe('Draft Belum Disimpan');
      expect(updatedEvents[0]?.logo_url).toBe('/api/files/logos/new-logo.png');

      // saveProfilKKG must NOT send masked vultr_api_key
      await (window as any).saveProfilKKG();
      expect(putPayloads[0]).toBeDefined();
      expect('vultr_api_key' in putPayloads[0]).toBe(false);

      // clearOptionalApiKey sends ONLY { vultr_api_key: '' } after confirmation
      const clearPromise = (window as any).clearOptionalApiKey('vultr_api_key');
      expect(await clickConfirmDialog('ok')).toBe(true);
      await clearPromise;

      expect(putPayloads[1]).toEqual({ vultr_api_key: '' });
      expect((document.getElementById('settings-vultr_api_key') as HTMLInputElement).value).toBe('');
      expect(document.getElementById('settings-vultr_api_key-status')?.textContent).toBe('Belum disetel');
    });
  });

  describe('5. Paket D Closure — A11y, RPP->Slide Bridge, Keyboard Games, XSS/Terminology & Admin Cleanup', () => {
    it('deduplicates #a11y-live-region when already present in DOM (a11y.js)', async () => {
      const preExisting = document.createElement('div');
      preExisting.id = 'a11y-live-region';
      preExisting.setAttribute('role', 'status');
      document.body.appendChild(preExisting);

      const { initLiveRegion, announce } = await importJs('../public/static/js/a11y.js');
      initLiveRegion();
      initLiveRegion();
      announce('Uji pembaca layar', 'assertive');

      const regions = document.querySelectorAll('#a11y-live-region');
      expect(regions).toHaveLength(1);
      expect(regions[0]).toBe(preExisting);
      expect(preExisting.getAttribute('aria-live')).toBe('assertive');
    });

    it('synchronizes dark:* classes in selectThemeColor() identically to renderThemeCards() (theme-color.js)', async () => {
      const { renderThemeCards } = await importJs('../public/static/js/theme-color.js');
      document.body.innerHTML = `
        <input id="profil-theme_color" value="teal" />
        <span id="current-theme-label">Teal</span>
        <div id="theme-selector-grid">${renderThemeCards('teal')}</div>
      `;

      await (window as any).selectThemeColor('indigo');

      const oldCard = document.getElementById('theme-card-teal')!;
      const newCard = document.getElementById('theme-card-indigo')!;
      expect(oldCard.getAttribute('aria-pressed')).toBe('false');
      expect(oldCard.classList.contains('dark:border-slate-700')).toBe(true);
      expect(oldCard.classList.contains('dark:border-slate-200')).toBe(false);
      expect(oldCard.classList.contains('dark:ring-slate-200/20')).toBe(false);

      expect(newCard.getAttribute('aria-pressed')).toBe('true');
      expect(newCard.classList.contains('dark:border-slate-200')).toBe(true);
      expect(newCard.classList.contains('dark:ring-slate-200/20')).toBe(true);
      expect(newCard.classList.contains('dark:border-slate-700')).toBe(false);

      const oldTag = oldCard.querySelector('[data-theme-tag]')!;
      const newTag = newCard.querySelector('[data-theme-tag]')!;
      expect(oldTag.classList.contains('dark:bg-slate-700')).toBe(true);
      expect(oldTag.classList.contains('dark:text-slate-300')).toBe(true);
      expect(oldTag.classList.contains('dark:bg-slate-100')).toBe(false);
      expect(newTag.classList.contains('dark:bg-slate-100')).toBe(true);
      expect(newTag.classList.contains('dark:text-slate-900')).toBe(true);
      expect(newTag.classList.contains('dark:bg-slate-700')).toBe(false);
    });

    it('cleans up previous window mouseup listener on signature pad re-render (settings.js) and removes duplicate submitRejectUser (ui.js)', async () => {
      const uiSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin-modules/ui.js'), 'utf8');
      expect(uiSrc).not.toMatch(/window\.submitRejectUser\s*=/);

      const addSpy = vi.spyOn(window, 'addEventListener');
      const removeSpy = vi.spyOn(window, 'removeEventListener');

      await importJs('../public/static/js/pages/admin-modules/settings.js');
      const makeCanvas = () => {
        const c = document.createElement('canvas');
        c.id = 'sig-canvas-ketua_kkg';
        (c as any).getContext = () => ({
          beginPath() {}, arc() {}, fill() {}, moveTo() {}, quadraticCurveTo() {}, stroke() {}, clearRect() {},
        });
        return c;
      };

      document.body.innerHTML = '';
      document.body.appendChild(makeCanvas());
      (window as any).initSignaturePad('ketua_kkg');

      // Simulate re-render of Profil tab with a fresh canvas element
      document.body.innerHTML = '';
      document.body.appendChild(makeCanvas());
      (window as any).initSignaturePad('ketua_kkg');

      const mouseupAdds = addSpy.mock.calls.filter(([type]) => String(type) === 'mouseup');
      const mouseupRemoves = removeSpy.mock.calls.filter(([type]) => String(type) === 'mouseup');
      expect(mouseupAdds.length).toBe(2);
      expect(mouseupRemoves.length).toBe(1);
      expect(mouseupRemoves[0][1]).toBe(mouseupAdds[0][1]);
    });

    it('validates slide image URLs, legal website URL, load failure button, and admin preset onclick safety', async () => {
      const { sanitizeSlideImageUrl, buildScene, sceneSvg } = await importJs('../public/static/js/slides/scene.js');
      expect(sanitizeSlideImageUrl('https://example.com/foto.png')).toBe('https://example.com/foto.png');
      expect(sanitizeSlideImageUrl('/api/files/managed/files/1')).toBe('/api/files/managed/files/1');
      expect(sanitizeSlideImageUrl('data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E')).toContain('data:image/svg+xml');
      expect(sanitizeSlideImageUrl('javascript:alert(1)')).toBe('');
      expect(sanitizeSlideImageUrl('data:text/html,<script>alert(1)</script>')).toBe('');
      expect(sanitizeSlideImageUrl('//evil.example/img.png')).toBe('');

      const evilScene = buildScene({
        layout: 'imageText',
        title: 'Uji Keamanan',
        content: ['Materi aman.'],
        image: { url: 'javascript:alert(1)', alt: 'Evil' },
      }, 'kelas-ceria');
      expect(sceneSvg(evilScene)).not.toContain('javascript:');
      expect(sceneSvg(evilScene)).not.toContain('<image');

      const { renderLoadFailure } = await importJs('../public/static/js/ui-load-state.js');
      const failHtml = renderLoadFailure('Gagal', "home');alert(1);//");
      expect(failHtml).toContain('data-retry-page=');
      expect(failHtml).toContain('onclick="navigate(this.dataset.retryPage)"');
      expect(failHtml).not.toContain("onclick=\"navigate('");

      const { state } = await importJs('../public/static/js/state.js');
      state.settings = { app_name: 'RuangKKG', nama_kkg: 'KKG Binaan', website_kkg: 'javascript:alert(1)' } as any;
      const { renderPrivacyPolicy } = await importJs('../public/static/js/pages/legal.js');
      const legalHtml = await renderPrivacyPolicy();
      expect(legalHtml).not.toContain('javascript:alert(1)');

      state.settings = { app_name: 'RuangKKG', nama_kkg: 'KKG Binaan', website_kkg: 'https://kkg.binaan.id' } as any;
      const legalOkHtml = await renderPrivacyPolicy();
      expect(legalOkHtml).toContain('href="https://kkg.binaan.id"');

      const aiSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin-modules/ai-providers.js'), 'utf8');
      expect(aiSrc).toContain('data-preset-slug="${escapeHtml(preset.slug)}" onclick="showAddAiProviderModal(this.dataset.presetSlug)"');
      expect(aiSrc).toContain('<span>${escapeHtml(providerTag)}</span>');
    });

    it('updates Math Duel target score label, supports keyboard attrs across games, RPP->Slide CP/TP bridge, and LKM/murid terminology', async () => {
      const mathMod = await importJs('../public/static/js/pages/games/math-duel.js');
      expect(typeof mathMod.cleanupMathDuel).toBe('function');
      expect(mathMod.cleanup).toBe(mathMod.cleanupMathDuel);

      document.body.innerHTML = `<div id="game-active-container">${mathMod.renderMathDuel()}</div>`;
      mathMod.initMathDuel();

      const optBtn = document.querySelector('#math-red-zone button');
      expect(optBtn?.classList.contains('math-opt-btn')).toBe(true);
      expect(optBtn?.getAttribute('data-pointerdown-only')).toBe('true');
      expect(optBtn?.className).not.toContain('border-3');

      const targetSelect = document.getElementById('math-target-select') as unknown as HTMLSelectElement;
      targetSelect.value = '20';
      targetSelect.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.getElementById('math-red-target')?.textContent).toBe('/ 20');
      expect(document.getElementById('math-blue-target')?.textContent).toBe('/ 20');
      mathMod.cleanupMathDuel();

      const rppSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/rpp.js'), 'utf8');
      expect(rppSrc).toContain('LAMPIRKAN LKM?');
      expect(rppSrc).not.toContain('LAMPIRKAN LKPD?');
      expect(rppSrc).toMatch(/btn-bridge-to-slide[\s\S]*?capaian:\s*ds\.capaian[\s\S]*?tujuanPembelajaran:\s*ds\.tujuan/);

      const gamesSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games.js'), 'utf8');
      expect(gamesSrc).toContain("subtitle: 'LKM Cetak & Mode Interaktif Kelas'");
      expect(gamesSrc).toContain("'Cetak LKM'");
      expect(gamesSrc).not.toContain('LKPD');

      const puzzleSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games/puzzle-race.js'), 'utf8');
      expect(puzzleSrc).toContain('class="puzzle-slot ');
      expect(puzzleSrc).toContain('role="button"');
      expect(puzzleSrc).toContain('tabindex="0"');
      expect(puzzleSrc).toContain('class="puzzle-piece ');

      const wsSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games/word-search.js'), 'utf8');
      expect(wsSrc).toContain('class="ws-cell ws-cell-${team}');
      expect(wsSrc).toContain('data-pointerdown-only="true"');

      const pinisiSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games/pinisi-duel.js'), 'utf8');
      expect(pinisiSrc).not.toContain('currentQ.q.replace(');
      expect(pinisiSrc).not.toContain('${currentQ.a}');

      const ttsSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/tts.js'), 'utf8');
      expect(ttsSrc).not.toContain('LKPD');
      expect(ttsSrc).toContain('LKM_TTS_');
      expect(ttsSrc).toContain('${escapeHtml(p.word)}');

      const kisiSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/kisi.js'), 'utf8');
      expect(kisiSrc).toContain('bersama murid!');
      expect(kisiSrc).not.toContain('bersama siswa!');

      const vcSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/kisi-modules/visual-catalog.js'), 'utf8');
      expect(vcSrc).toContain('<img src="${escapeHtml(cachedThumb)}"');

      const examplesSrc = readFileSync(resolve(process.cwd(), 'public/static/js/slides/examples.js'), 'utf8');
      expect(examplesSrc).not.toMatch(/\bsiswa\b/i);

      const authSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/auth.js'), 'utf8');
      expect(authSrc).toContain('Contoh: SDN 1 Binaan');
      expect(authSrc).not.toContain('placeholder="Tulis nama sekolah (contoh: SDN 1 Menteng / SD Negeri 2 Nangerang)"');
    });
  });
});
