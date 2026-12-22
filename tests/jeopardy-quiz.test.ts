import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Window } from 'happy-dom';
import {
  JEOPARDY_POINT_TIERS,
  JEOPARDY_SURPRISE_TYPES,
  JEOPARDY_BOARDS,
  getJeopardyBoardsByFase,
  getJeopardyBoard,
  normalizeJeopardyBoard,
  assignMysterySurprises,
} from '../public/static/js/pages/games/jeopardy-bank.js';
import gamesRoutes from '../src/routes/games';

function ensureDomEnvironment() {
  if (typeof globalThis.document !== 'undefined' && typeof globalThis.window !== 'undefined') return;
  const win = new Window({ url: 'http://localhost:8788/games' });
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
    Event: win.Event,
    KeyboardEvent: win.KeyboardEvent,
    PointerEvent: (win as any).PointerEvent || win.Event,
  };
  for (const [k, v] of Object.entries(bindings)) {
    Object.defineProperty(globalThis, k, { value: v, writable: true, configurable: true });
  }
}

ensureDomEnvironment();

const importJs = (path: string): Promise<any> => import(/* @vite-ignore */ path);

function createMockGamesDb(authenticated = true) {
  const db: any = {
    prepare: (sql: string) => {
      const handler = (args: any[] = []) => ({
        first: async () => {
          if (sql.includes('FROM sessions')) {
            if (authenticated && args[0] === 'valid-jeopardy-session') {
              return {
                id: 42,
                nama: 'Ibu Guru SD',
                role: 'guru',
                sekolah: 'SDN 1 Wanayasa',
                is_active: 1,
              };
            }
            return null;
          }
          if (sql.includes('INTO ai_user_admission')) {
            return { request_count: 1 };
          }
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => ({ success: true }),
      });

      return {
        bind: (...args: any[]) => handler(args),
        first: () => handler([]).first(),
        all: () => handler([]).all(),
        run: () => handler([]).run(),
      };
    },
  };
  return db;
}

describe('Game #3: Kotak Misteri Cerdas Cermat (Jeopardy + AI) — Bank, API, Engine & Hub', () => {
  describe('1. Curated Bank & Helper Integrity (jeopardy-bank.js)', () => {
    it('contains >= 6 unique boards (>= 2 per fase) with exact 4×4 categories & point tiers [100, 200, 300, 500]', () => {
      expect(JEOPARDY_POINT_TIERS).toEqual([100, 200, 300, 500]);
      expect(JEOPARDY_SURPRISE_TYPES).toEqual(['double', 'steal', 'bonus', 'bomb']);
      expect(JEOPARDY_BOARDS.length).toBeGreaterThanOrEqual(6);

      const boardIds = new Set<string>();
      for (const board of JEOPARDY_BOARDS) {
        expect(boardIds.has(board.id), `duplicate board id "${board.id}"`).toBe(false);
        boardIds.add(board.id);
        expect(['fase-a', 'fase-b', 'fase-c']).toContain(board.fase);
        expect(board.title.trim().length).toBeGreaterThan(3);
        expect(board.subtitle.trim().length).toBeGreaterThan(5);
        expect(board.categories.length, `board ${board.id} must have exactly 4 categories`).toBe(4);

        const catIds = new Set<string>();
        for (const cat of board.categories) {
          expect(cat.id.trim().length).toBeGreaterThan(0);
          expect(catIds.has(cat.id), `duplicate cat id "${cat.id}" in ${board.id}`).toBe(false);
          catIds.add(cat.id);
          expect(cat.title.trim().length).toBeGreaterThan(1);
          expect(cat.title.trim().length, `cat title "${cat.title}" > 22 chars`).toBeLessThanOrEqual(22);
          expect(cat.icon.trim().length).toBeGreaterThan(0);
          expect(cat.questions.length, `cat ${cat.id} in ${board.id} must have 4 questions`).toBe(4);

          const tiers = cat.questions.map((q) => q.points);
          expect(tiers).toEqual([100, 200, 300, 500]);

          for (const q of cat.questions) {
            expect(q.q.trim().length).toBeGreaterThan(5);
            expect(Array.isArray(q.opts)).toBe(true);
            expect(q.opts.length).toBe(4);

            const distinctOpts = new Set<string>();
            for (const opt of q.opts) {
              const trimmed = opt.trim();
              expect(trimmed.length, `empty option in ${board.id}/${cat.id}`).toBeGreaterThan(0);
              const lower = trimmed.toLowerCase();
              expect(distinctOpts.has(lower), `duplicate option "${trimmed}" in ${board.id}/${cat.id}`).toBe(false);
              distinctOpts.add(lower);
            }

            expect(
              q.opts.includes(q.answer),
              `answer "${q.answer}" not strictly in opts for ${board.id}/${cat.id}/${q.points}`
            ).toBe(true);
            expect(q.explanation.trim().length, `empty explanation in ${board.id}/${cat.id}/${q.points}`).toBeGreaterThan(10);
          }
        }
      }

      for (const fase of ['fase-a', 'fase-b', 'fase-c'] as const) {
        expect(getJeopardyBoardsByFase(fase).length, `${fase} must have >= 2 boards`).toBeGreaterThanOrEqual(2);
      }
      expect(getJeopardyBoardsByFase('all').length).toBe(JEOPARDY_BOARDS.length);
      expect(getJeopardyBoard('unknown-board-slug').id).toBe(JEOPARDY_BOARDS[0].id);
      expect(getJeopardyBoard(JEOPARDY_BOARDS[2].id).id).toBe(JEOPARDY_BOARDS[2].id);
    });

    it('strictly uses "murid" and contains zero "siswa" literals across Jeopardy files and games.js', () => {
      const files = [
        'public/static/js/pages/games/jeopardy-bank.js',
        'public/static/js/pages/games/jeopardy-bank.d.ts',
        'public/static/js/pages/games/jeopardy-quiz.js',
        'src/routes/games.ts',
        'public/static/js/pages/games.js',
      ];
      for (const relPath of files) {
        const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
        expect(src, `${relPath} must not contain "siswa"`).not.toMatch(/\bsiswa\b/i);
      }
      const allExplanations = JEOPARDY_BOARDS.flatMap((b) =>
        b.categories.flatMap((c) => c.questions.map((q) => q.explanation))
      ).join(' ');
      expect(allExplanations).toMatch(/\bmurid\b/i);
    });

    it('validates normalizeJeopardyBoard() on valid boards and rejects malformed payloads', () => {
      // Every curated board normalizes cleanly
      for (const board of JEOPARDY_BOARDS) {
        const normalized = normalizeJeopardyBoard(board);
        expect(normalized).not.toBeNull();
        expect(normalized!.categories.length).toBe(4);
        expect(normalized!.categories[0].questions.map((q) => q.points)).toEqual([100, 200, 300, 500]);
      }

      // Valid custom payload with unsorted point tiers and >22-char category title -> normalized & sorted
      const customRaw = {
        title: 'Papan IPAS Uji',
        categories: [1, 2, 3, 4].map((n) => ({
          title: `Kategori Sangat Panjang Sekali Nomor ${n}`,
          icon: '🌟',
          questions: [500, 100, 300, 200].map((pts) => ({
            points: pts,
            q: `Pertanyaan kategori ${n} level ${pts}?`,
            opts: ['Alfa', 'Beta', 'Gamma', 'Delta'],
            answer: 'Beta',
            explanation: 'Pembahasan singkat untuk murid.',
          })),
        })),
      };
      const normCustom = normalizeJeopardyBoard(customRaw, { fase: 'fase-c', isAI: true });
      expect(normCustom).not.toBeNull();
      expect(normCustom!.fase).toBe('fase-c');
      expect(normCustom!.isAI).toBe(true);
      for (const cat of normCustom!.categories) {
        expect(cat.title.length).toBeLessThanOrEqual(22);
        expect(cat.questions.map((q) => q.points)).toEqual([100, 200, 300, 500]);
      }

      // Reject malformed boards
      expect(normalizeJeopardyBoard(null)).toBeNull();
      expect(normalizeJeopardyBoard({})).toBeNull();
      // Fewer than 4 categories
      expect(
        normalizeJeopardyBoard({
          ...JEOPARDY_BOARDS[0],
          categories: JEOPARDY_BOARDS[0].categories.slice(0, 3),
        })
      ).toBeNull();
      // Category with fewer than 4 questions
      const badQCount = structuredClone(JEOPARDY_BOARDS[0]);
      badQCount.categories[0].questions.pop();
      expect(normalizeJeopardyBoard(badQCount)).toBeNull();
      // Duplicate option
      const badDupOpt = structuredClone(JEOPARDY_BOARDS[0]);
      badDupOpt.categories[0].questions[0].opts = ['Sama', 'sama', 'Beda 1', 'Beda 2'];
      badDupOpt.categories[0].questions[0].answer = 'Sama';
      expect(normalizeJeopardyBoard(badDupOpt)).toBeNull();
      // Answer not strictly in opts
      const badAnswer = structuredClone(JEOPARDY_BOARDS[0]);
      badAnswer.categories[0].questions[0].answer = 'Tidak Ada Di Opsi';
      expect(normalizeJeopardyBoard(badAnswer)).toBeNull();
    });

    it('honors enabled flag in assignMysterySurprises() and assigns valid 4×4 surprise keys', () => {
      const board = JEOPARDY_BOARDS[0];
      expect(assignMysterySurprises(board, false)).toEqual({});
      expect(assignMysterySurprises(null, true)).toEqual({});

      const map = assignMysterySurprises(board, true);
      const entries = Object.entries(map);
      expect(entries.length).toBe(4);

      const usedRows = new Set<number>();
      const usedCols = new Set<number>();
      const usedTypes = new Set<string>();

      for (const [key, type] of entries) {
        const match = key.match(/^([0-3])-([0-3])$/);
        expect(match, `invalid surprise coord key "${key}"`).not.toBeNull();
        usedCols.add(Number(match![1]));
        usedRows.add(Number(match![2]));
        expect(JEOPARDY_SURPRISE_TYPES).toContain(type);
        usedTypes.add(type);
      }

      // Latin permutation ensures 1 surprise per column, 1 per row, and all 4 surprise types present
      expect(usedCols.size).toBe(4);
      expect(usedRows.size).toBe(4);
      expect(usedTypes.size).toBe(4);
    });
  });

  describe('2. Backend AI Route Security & Validation (src/routes/games.ts & src/index.tsx)', () => {
    it('mounts /api/games in src/index.tsx', () => {
      const indexSrc = readFileSync(resolve(process.cwd(), 'src/index.tsx'), 'utf8');
      expect(indexSrc).toMatch(/import\s+gamesRoutes\s+from\s+['"]\.\/routes\/games['"]/);
      expect(indexSrc).toContain("app.route('/api/games', gamesRoutes)");
    });

    it('rejects unauthenticated POST /api/games/jeopardy/generate with 401', async () => {
      const mockDb = createMockGamesDb(false);
      const res = await gamesRoutes.request(
        '/jeopardy/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mataPelajaran: 'IPAS', topik: 'Ekosistem Sawah', fase: 'fase-b' }),
        },
        { DB: mockDb } as any
      );
      expect(res.status).toBe(401);
    });

    it('rejects empty or overly long topik with 400 when authenticated', async () => {
      const mockDb = createMockGamesDb(true);

      const emptyRes = await gamesRoutes.request(
        '/jeopardy/generate',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-jeopardy-session',
          },
          body: JSON.stringify({ mataPelajaran: 'IPAS', topik: '   ', fase: 'fase-b' }),
        },
        { DB: mockDb } as any
      );
      expect(emptyRes.status).toBe(400);
      const emptyJson: any = await emptyRes.json();
      expect(emptyJson.success).toBe(false);

      const longRes = await gamesRoutes.request(
        '/jeopardy/generate',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer valid-jeopardy-session',
          },
          body: JSON.stringify({ mataPelajaran: 'IPAS', topik: 'A'.repeat(205), fase: 'fase-b' }),
        },
        { DB: mockDb } as any
      );
      expect(longRes.status).toBe(400);
    });
  });

  describe('3. Engine DOM Behavior (jeopardy-quiz.js, happy-dom)', () => {
    let jeopardyMod: any;

    beforeEach(async () => {
      document.body.innerHTML = '';
      jeopardyMod = await importJs('../public/static/js/pages/games/jeopardy-quiz.js');
    });

    afterEach(() => {
      if (jeopardyMod && typeof jeopardyMod.cleanupJeopardyQuiz === 'function') {
        jeopardyMod.cleanupJeopardyQuiz();
      }
      vi.restoreAllMocks();
      document.body.innerHTML = '';
    });

    it('renders 16 tiles (4×4), switches team counts (2/3/4), and handles correct, wrong -> steal-pass, and reveal + explanation flows', () => {
      expect(typeof jeopardyMod.renderJeopardyQuiz).toBe('function');
      expect(typeof jeopardyMod.initJeopardyQuiz).toBe('function');
      expect(typeof jeopardyMod.cleanupJeopardyQuiz).toBe('function');
      expect(jeopardyMod.cleanup).toBe(jeopardyMod.cleanupJeopardyQuiz);

      document.body.innerHTML = `<div id="game-active-container">${jeopardyMod.renderJeopardyQuiz()}</div>`;
      jeopardyMod.initJeopardyQuiz();

      // 4 category headers + 16 question tiles
      expect(document.querySelectorAll('[data-jeopardy-cat-header]').length).toBe(4);
      expect(document.querySelectorAll('[data-jeopardy-tile="true"]').length).toBe(16);

      // Team count switch: 2 -> 3 -> 4 -> 2
      const teamCountSel = document.getElementById('jeopardy-team-count') as unknown as HTMLSelectElement;
      expect(document.querySelectorAll('[data-jeopardy-team="true"]').length).toBe(2);

      teamCountSel.value = '3';
      teamCountSel.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.querySelectorAll('[data-jeopardy-team="true"]').length).toBe(3);

      teamCountSel.value = '4';
      teamCountSel.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.querySelectorAll('[data-jeopardy-team="true"]').length).toBe(4);

      teamCountSel.value = '2';
      teamCountSel.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.querySelectorAll('[data-jeopardy-team="true"]').length).toBe(2);

      // Toggle mystery OFF for deterministic normal-tile point assertions
      const mysteryBtn = document.getElementById('btn-jeopardy-mystery-toggle') as HTMLButtonElement;
      if (mysteryBtn.getAttribute('aria-pressed') === 'true') {
        mysteryBtn.click();
      }
      expect(mysteryBtn.getAttribute('aria-pressed')).toBe('false');

      const board = getJeopardyBoard((document.getElementById('jeopardy-board-select') as unknown as HTMLSelectElement).value);

      // 1) Click tile (0, 0) -> opens modal -> answer correctly -> Tim Merah gets +100 & tile marked done
      const tile00 = document.querySelector('[data-jeopardy-tile="true"][data-cat-idx="0"][data-q-idx="0"]') as HTMLButtonElement;
      tile00.click();

      const qModal = document.getElementById('jeopardy-question-modal')!;
      expect(qModal.classList.contains('hidden')).toBe(false);
      const q00 = board.categories[0].questions[0];
      expect(document.getElementById('jeopardy-q-text')?.textContent).toBe(q00.q);

      const correctIdx00 = q00.opts.indexOf(q00.answer);
      const optButtons00 = document.querySelectorAll('#jeopardy-options-grid [data-jeopardy-opt="true"]');
      expect(optButtons00.length).toBe(4);
      (optButtons00[correctIdx00] as HTMLButtonElement).click();

      expect(document.getElementById('jeopardy-team-score-0')?.textContent).toBe('100');
      expect(document.getElementById('jeopardy-q-explanation-box')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('jeopardy-q-explanation')?.textContent).toContain(q00.explanation);

      (document.getElementById('btn-jeopardy-close-q') as HTMLButtonElement).click();
      expect(qModal.classList.contains('hidden')).toBe(true);

      const doneTile00 = document.querySelector('[data-jeopardy-tile="true"][data-cat-idx="0"][data-q-idx="0"]') as HTMLButtonElement;
      expect(doneTile00.disabled).toBe(true);
      expect(doneTile00.getAttribute('data-opened')).toBe('true');
      expect(doneTile00.textContent).toContain('✓');

      // Turn automatically moved to Tim Biru (idx 1)
      expect(document.getElementById('jeopardy-team-card-1')?.getAttribute('aria-pressed')).toBe('true');

      // 2) Click tile (1, 1) (200 pts) -> Tim Biru answers WRONG -> steal controls visible -> Steal Pass to Tim Merah -> Tim Merah answers RIGHT (+200 -> 300)
      const tile11 = document.querySelector('[data-jeopardy-tile="true"][data-cat-idx="1"][data-q-idx="1"]') as HTMLButtonElement;
      tile11.click();
      const q11 = board.categories[1].questions[1];
      const wrongIdx11 = q11.opts.findIndex((o) => o !== q11.answer);
      const rightIdx11 = q11.opts.indexOf(q11.answer);

      (document.querySelectorAll('#jeopardy-options-grid [data-jeopardy-opt="true"]')[wrongIdx11] as HTMLButtonElement).click();
      expect(document.getElementById('jeopardy-steal-controls')?.classList.contains('hidden')).toBe(false);

      const stealPassBtn = document.getElementById('btn-jeopardy-steal-pass') as HTMLButtonElement;
      expect(stealPassBtn.disabled).toBe(false);
      stealPassBtn.click();

      // Active answering team switched to Tim Merah (idx 0)
      expect(document.getElementById('jeopardy-q-active-team')?.textContent).toContain('Tim Merah');
      (document.querySelectorAll('#jeopardy-options-grid [data-jeopardy-opt="true"]')[rightIdx11] as HTMLButtonElement).click();
      expect(document.getElementById('jeopardy-team-score-0')?.textContent).toBe('300');
      (document.getElementById('btn-jeopardy-close-q') as HTMLButtonElement).click();

      // 3) Click tile (2, 0) -> wrong answer -> Reveal Answer & Discussion (#btn-jeopardy-reveal) -> explanation shown & tile marked done
      const tile20 = document.querySelector('[data-jeopardy-tile="true"][data-cat-idx="2"][data-q-idx="0"]') as HTMLButtonElement;
      tile20.click();
      const q20 = board.categories[2].questions[0];
      const wrongIdx20 = q20.opts.findIndex((o) => o !== q20.answer);

      (document.querySelectorAll('#jeopardy-options-grid [data-jeopardy-opt="true"]')[wrongIdx20] as HTMLButtonElement).click();
      expect(document.getElementById('jeopardy-steal-controls')?.classList.contains('hidden')).toBe(false);

      (document.getElementById('btn-jeopardy-reveal') as HTMLButtonElement).click();
      expect(document.getElementById('jeopardy-q-explanation-box')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('jeopardy-q-explanation')?.textContent).toContain(q20.explanation);

      (document.getElementById('btn-jeopardy-close-q') as HTMLButtonElement).click();
      const doneTile20 = document.querySelector('[data-jeopardy-tile="true"][data-cat-idx="2"][data-q-idx="0"]') as HTMLButtonElement;
      expect(doneTile20.disabled).toBe(true);
    });

    it('awards +150 cleanly on mystery bonus tile, opens/closes AI modal, copies formative recap, and executes idempotent cleanupJeopardyQuiz()', async () => {
      document.body.innerHTML = `<div id="game-active-container">${jeopardyMod.renderJeopardyQuiz()}</div>`;
      jeopardyMod.initJeopardyQuiz();

      // Ensure mystery surprises are ON
      const mysteryBtn = document.getElementById('btn-jeopardy-mystery-toggle') as HTMLButtonElement;
      if (mysteryBtn.getAttribute('aria-pressed') !== 'true') {
        mysteryBtn.click();
      }
      expect(mysteryBtn.getAttribute('aria-pressed')).toBe('true');

      // Reset board so all 4 surprise types (including 'bonus') are freshly placed across the 16 tiles
      (document.getElementById('btn-jeopardy-reset') as HTMLButtonElement).click();

      // Walk tiles until we discover the guaranteed 'bonus' surprise tile
      let bonusFound = false;
      for (let catIdx = 0; catIdx < 4 && !bonusFound; catIdx++) {
        for (let qIdx = 0; qIdx < 4 && !bonusFound; qIdx++) {
          // Ensure Tim Merah (idx 0) is active before opening so we can check exact score delta
          (document.getElementById('jeopardy-team-card-0') as HTMLButtonElement).click();
          const scoreBefore = Number(document.getElementById('jeopardy-team-score-0')?.textContent || '0');

          const tile = document.querySelector(
            `[data-jeopardy-tile="true"][data-cat-idx="${catIdx}"][data-q-idx="${qIdx}"]`
          ) as HTMLButtonElement;
          tile.click();

          const bonusPanel = document.getElementById('jeopardy-bonus-panel')!;
          if (!bonusPanel.classList.contains('hidden')) {
            bonusFound = true;
            const scoreAfter = Number(document.getElementById('jeopardy-team-score-0')?.textContent || '0');
            expect(scoreAfter - scoreBefore).toBe(150);
            expect(document.getElementById('jeopardy-bonus-headline')?.textContent).toContain('+150');
            (document.getElementById('btn-jeopardy-close-q') as HTMLButtonElement).click();
            expect(document.getElementById('jeopardy-question-modal')?.classList.contains('hidden')).toBe(true);
            const openedTile = document.querySelector(
              `[data-jeopardy-tile="true"][data-cat-idx="${catIdx}"][data-q-idx="${qIdx}"]`
            ) as HTMLButtonElement;
            expect(openedTile.disabled).toBe(true);
          } else {
            // Reveal & close non-bonus tiles quickly without altering Tim Merah's score
            (document.getElementById('btn-jeopardy-reveal') as HTMLButtonElement).click();
            (document.getElementById('btn-jeopardy-close-q') as HTMLButtonElement).click();
          }
        }
      }
      expect(bonusFound).toBe(true);

      // AI Modal open, empty topic error feedback, topic chip click, and close
      const aiModal = document.getElementById('jeopardy-ai-modal')!;
      expect(aiModal.classList.contains('hidden')).toBe(true);
      (document.getElementById('btn-jeopardy-ai-open') as HTMLButtonElement).click();
      expect(aiModal.classList.contains('hidden')).toBe(false);

      const topicInput = document.getElementById('jeopardy-ai-topik') as unknown as HTMLInputElement;
      topicInput.value = '   ';
      document.getElementById('jeopardy-ai-form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      expect(document.getElementById('jeopardy-ai-error')?.classList.contains('hidden')).toBe(false);

      const firstChip = document.querySelector('#jeopardy-ai-topic-chips [data-ai-topic-chip="true"]') as HTMLButtonElement;
      firstChip.click();
      expect(topicInput.value.length).toBeGreaterThan(3);

      (document.getElementById('btn-jeopardy-ai-close') as HTMLButtonElement).click();
      expect(aiModal.classList.contains('hidden')).toBe(true);

      // Open Victory Podium & copy formative recap
      (document.getElementById('btn-jeopardy-finish-early') as HTMLButtonElement).click();
      const victoryModal = document.getElementById('jeopardy-victory-modal')!;
      expect(victoryModal.classList.contains('hidden')).toBe(false);

      let copiedRecap = '';
      const writeTextMock = vi.fn(async (txt: string) => {
        copiedRecap = txt;
      });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      (document.getElementById('btn-jeopardy-copy-recap') as HTMLButtonElement).click();
      await Promise.resolve();
      await Promise.resolve();

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(copiedRecap).toContain('REKAP FORMATIF: KOTAK MISTERI CERDAS CERMAT');
      expect(copiedRecap).toContain('Tim Merah');
      expect(copiedRecap).toMatch(/\bmurid\b/i);
      expect(copiedRecap).not.toMatch(/\bsiswa\b/i);

      // Idempotent cleanupJeopardyQuiz()
      expect(() => jeopardyMod.cleanupJeopardyQuiz()).not.toThrow();
      expect(() => jeopardyMod.cleanupJeopardyQuiz()).not.toThrow();
    });
  });

  describe('4. Game Hub Registration & Lazy-Loading (games.js)', () => {
    let originalUser: any;
    let stateMod: any;

    beforeEach(async () => {
      stateMod = await importJs('../public/static/js/state.js');
      originalUser = stateMod.state.user;
    });

    afterEach(() => {
      if (stateMod) {
        stateMod.state.user = originalUser;
      }
    });

    it('renders data-game-id="jeopardy" card in Hub and updates locked-feature copy to >= 11 games', async () => {
      const gamesMod = await importJs('../public/static/js/pages/games.js');

      stateMod.state.user = null;
      const lockedHtml = gamesMod.renderGames({ tab: 'hub' });
      const gameCountMatch = lockedHtml.match(/(\d+)\s+game edukatif/);
      const permainanCountMatch = lockedHtml.match(/(\d+)\s+Permainan Edukasi/);
      expect(gameCountMatch).not.toBeNull();
      expect(permainanCountMatch).not.toBeNull();
      expect(Number(gameCountMatch![1])).toBeGreaterThanOrEqual(11);
      expect(Number(permainanCountMatch![1])).toBeGreaterThanOrEqual(11);
      expect(lockedHtml).not.toContain('9 game edukatif');
      expect(lockedHtml).not.toContain('9 Permainan Edukasi');

      stateMod.state.user = { id: 1, nama: 'Guru SD', role: 'guru' };
      const hubHtml = gamesMod.renderGames({ tab: 'hub' });
      expect(hubHtml).toContain('data-game-id="jeopardy"');
      expect(hubHtml).toContain('Kotak Misteri Cerdas Cermat');
      expect(hubHtml).toContain('Game Show Jeopardy 1 Kelas + AI');
      const semuaMatch = hubHtml.match(/Semua \((\d+)\)/);
      expect(semuaMatch).not.toBeNull();
      expect(Number(semuaMatch![1])).toBeGreaterThanOrEqual(11);
      expect(hubHtml).toContain('from-indigo-600 to-violet-700');
      expect(hubHtml).toContain('border-indigo-500/30');
      expect(hubHtml).toContain('fa-trophy');
    });

    it('lazy-loads jeopardy-quiz.js via dynamic import() with zero top-level static imports', () => {
      const gamesSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games.js'), 'utf8');
      expect(gamesSrc).toContain("import('./games/jeopardy-quiz.js')");
      expect(gamesSrc).not.toMatch(/^\s*import\s+.*from\s+['"]\.\/games\/jeopardy-(?:quiz|bank)\.js['"]/m);
    });
  });
});
