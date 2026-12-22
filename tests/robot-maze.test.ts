import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Window } from 'happy-dom';
import {
  ROBOT_COMMANDS,
  ROBOT_LEVELS,
  getRobotLevelsByFase,
  getRobotLevel,
  expandRobotCommands,
  simulateRobotProgram,
} from '../public/static/js/pages/games/robot-levels.js';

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

function dispatchPointerDown(el: Element, pointerId = 1) {
  const EvtCtor = typeof PointerEvent === 'function' ? PointerEvent : Event;
  const evt = new EvtCtor('pointerdown', { bubbles: true, cancelable: true });
  try {
    Object.defineProperty(evt, 'pointerId', { value: pointerId, configurable: true });
  } catch (_) {}
  el.dispatchEvent(evt);
}

const VALID_TILES = new Set(['.', '#', '~', 'S', 'G']);
const VALID_DIRS = new Set(['N', 'E', 'S', 'W']);

describe('Game #4: Robot Labirin: Koding SD — Levels, Simulator, Engine & Hub', () => {
  describe('1. Level Pack & Deterministic Simulator Integrity (robot-levels.js)', () => {
    it('contains >= 18 unique levels (>= 6 per fase) with valid grid dimensions (5×5, 6×6, 7×7) and valid start tiles', () => {
      expect(Object.keys(ROBOT_COMMANDS)).toEqual(
        expect.arrayContaining(['FWD', 'LEFT', 'RIGHT', 'JUMP', 'LOOP2', 'LOOP3'])
      );
      expect(ROBOT_LEVELS.length).toBeGreaterThanOrEqual(18);

      const ids = new Set<string>();
      const expectedDims: Record<string, number> = {
        'fase-a': 5,
        'fase-b': 6,
        'fase-c': 7,
      };

      for (const lvl of ROBOT_LEVELS) {
        expect(ids.has(lvl.id), `duplicate level id "${lvl.id}"`).toBe(false);
        ids.add(lvl.id);

        expect(['fase-a', 'fase-b', 'fase-c']).toContain(lvl.fase);
        const dim = expectedDims[lvl.fase];
        expect(lvl.rows, `${lvl.id} rows mismatch`).toBe(dim);
        expect(lvl.cols, `${lvl.id} cols mismatch`).toBe(dim);
        expect(lvl.grid.length).toBe(dim);

        let starCount = 0;
        let goalCount = 0;
        for (const row of lvl.grid) {
          expect(row.length, `${lvl.id} row length mismatch`).toBe(dim);
          for (const ch of row) {
            expect(VALID_TILES.has(ch), `invalid tile "${ch}" in ${lvl.id}`).toBe(true);
            if (ch === 'S') starCount++;
            if (ch === 'G') goalCount++;
          }
        }
        expect(starCount, `${lvl.id} must have >= 1 star`).toBeGreaterThanOrEqual(1);
        expect(goalCount, `${lvl.id} must have >= 1 goal`).toBeGreaterThanOrEqual(1);

        // Valid start tile strictly on open path '.'
        expect(lvl.start.r).toBeGreaterThanOrEqual(0);
        expect(lvl.start.r).toBeLessThan(lvl.rows);
        expect(lvl.start.c).toBeGreaterThanOrEqual(0);
        expect(lvl.start.c).toBeLessThan(lvl.cols);
        expect(VALID_DIRS.has(lvl.start.dir)).toBe(true);
        expect(lvl.grid[lvl.start.r][lvl.start.c], `${lvl.id} start must sit on '.'`).toBe('.');

        expect(lvl.title.trim().length).toBeGreaterThan(2);
        expect(lvl.story.trim().length).toBeGreaterThan(10);
        expect(lvl.conceptTag.trim().length).toBeGreaterThan(2);
        expect(lvl.conceptHint.trim().length).toBeGreaterThan(15);
      }

      for (const fase of ['fase-a', 'fase-b', 'fase-c'] as const) {
        expect(getRobotLevelsByFase(fase).length, `${fase} must have >= 6 levels`).toBeGreaterThanOrEqual(6);
      }
      expect(getRobotLevelsByFase('all').length).toBe(ROBOT_LEVELS.length);
      expect(getRobotLevel('non-existent-level').id).toBe(ROBOT_LEVELS[0].id);
      expect(getRobotLevel(ROBOT_LEVELS[5].id).id).toBe(ROBOT_LEVELS[5].id);
    });

    it('strictly uses "murid" and contains zero "siswa" literals across robot files and games.js', () => {
      const files = [
        'public/static/js/pages/games/robot-levels.js',
        'public/static/js/pages/games/robot-levels.d.ts',
        'public/static/js/pages/games/robot-maze.js',
        'public/static/js/pages/games.js',
      ];
      for (const relPath of files) {
        const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
        expect(src, `${relPath} must not contain "siswa"`).not.toMatch(/\bsiswa\b/i);
      }
      const combinedHints = ROBOT_LEVELS.map((l) => l.conceptHint).join(' ');
      expect(combinedHints).toMatch(/\bmurid\b/i);
    });

    it('proves ALL 18 sampleSolution algorithms win with 3 stars, all stars collected, and zero crashes', () => {
      for (const lvl of ROBOT_LEVELS) {
        expect(lvl.sampleSolution.length).toBeLessThanOrEqual(lvl.maxBlocks);
        expect(lvl.sampleSolution.length).toBeLessThanOrEqual(lvl.optimalBlocks);
        for (const cmd of lvl.sampleSolution) {
          expect(lvl.allowedCommands, `cmd ${cmd} not allowed in ${lvl.id}`).toContain(cmd);
        }

        const res = simulateRobotProgram(lvl, lvl.sampleSolution);
        expect(res.won, `${lvl.id} sampleSolution must win`).toBe(true);
        expect(res.collectedAllStars, `${lvl.id} must collect all stars`).toBe(true);
        expect(res.crashed, `${lvl.id} must not crash: ${res.crashReason}`).toBe(false);
        expect(res.reachedGoal, `${lvl.id} must reach goal`).toBe(true);
        expect(res.starRating, `${lvl.id} sampleSolution must earn 3 stars`).toBe(3);
      }
    });

    it('detects crashes on walls, puddles, OOB, tall-rock jump blocks, and expands LOOP2/LOOP3 accurately', () => {
      // Wall crash (fa-2-belok-kanan: start (1,1) facing E; LEFT faces N into wall row 0)
      const fa2 = getRobotLevel('fa-2-belok-kanan');
      const wallCrash = simulateRobotProgram(fa2, ['LEFT', 'FWD']);
      expect(wallCrash.crashed).toBe(true);
      expect(wallCrash.won).toBe(false);
      expect(wallCrash.crashReason).toBeTruthy();

      // Puddle crash via FWD (fb-1-lompat-sungai: start (1,0) facing E, tile (1,1) is '~')
      const fb1 = getRobotLevel('fb-1-lompat-sungai');
      const puddleCrash = simulateRobotProgram(fb1, ['FWD']);
      expect(puddleCrash.crashed).toBe(true);
      expect(puddleCrash.won).toBe(false);
      expect(puddleCrash.crashReason).toMatch(/air/i);

      // Tall-rock jump block (fb-4-batu-tinggi: start (2,0) facing E, tile (2,1) is '#')
      const fb4 = getRobotLevel('fb-4-batu-tinggi');
      const rockJumpCrash = simulateRobotProgram(fb4, ['JUMP']);
      expect(rockJumpCrash.crashed).toBe(true);
      expect(rockJumpCrash.won).toBe(false);
      expect(rockJumpCrash.crashReason).toMatch(/batu/i);

      // Out-of-bounds crash (fa-1-jalan-lurus: start (2,0) facing E -> LEFT, LEFT faces W -> FWD out of bounds)
      const fa1 = getRobotLevel('fa-1-jalan-lurus');
      const oobCrash = simulateRobotProgram(fa1, ['LEFT', 'LEFT', 'FWD']);
      expect(oobCrash.crashed).toBe(true);
      expect(oobCrash.won).toBe(false);

      // Loop expansion: LOOP2 and LOOP3 + safe no-op for trailing/chained loops
      const expanded = expandRobotCommands(['LOOP2', 'FWD', 'RIGHT', 'LOOP3', 'JUMP', 'LOOP2', 'LOOP3', 'LEFT', 'LOOP2']);
      expect(expanded).toEqual([
        { cmd: 'FWD', sourceIndex: 1, repeatIndex: 1, repeatTotal: 2 },
        { cmd: 'FWD', sourceIndex: 1, repeatIndex: 2, repeatTotal: 2 },
        { cmd: 'RIGHT', sourceIndex: 2, repeatIndex: 1, repeatTotal: 1 },
        { cmd: 'JUMP', sourceIndex: 4, repeatIndex: 1, repeatTotal: 3 },
        { cmd: 'JUMP', sourceIndex: 4, repeatIndex: 2, repeatTotal: 3 },
        { cmd: 'JUMP', sourceIndex: 4, repeatIndex: 3, repeatTotal: 3 },
        // Index 5 (LOOP2 before LOOP3) is harmless no-op; index 6 (LOOP3) multiplies index 7 (LEFT) 3x
        { cmd: 'LEFT', sourceIndex: 7, repeatIndex: 1, repeatTotal: 3 },
        { cmd: 'LEFT', sourceIndex: 7, repeatIndex: 2, repeatTotal: 3 },
        { cmd: 'LEFT', sourceIndex: 7, repeatIndex: 3, repeatTotal: 3 },
        // Trailing LOOP2 at index 8 is harmless no-op
      ]);
    });
  });

  describe('2. Engine DOM Behavior (robot-maze.js, happy-dom)', () => {
    let robotMod: any;

    beforeEach(async () => {
      document.body.innerHTML = '';
      robotMod = await importJs('../public/static/js/pages/games/robot-maze.js');
    });

    afterEach(() => {
      if (robotMod && typeof robotMod.cleanupRobotMaze === 'function') {
        robotMod.cleanupRobotMaze();
      }
      vi.useRealTimers();
      vi.restoreAllMocks();
      document.body.innerHTML = '';
    });

    it('renders maze & block dock, edits command queue, executes Step Debug (#btn-robot-step-coop), and wins via animated Run', async () => {
      vi.useFakeTimers();

      expect(typeof robotMod.renderRobotMaze).toBe('function');
      expect(typeof robotMod.initRobotMaze).toBe('function');
      expect(typeof robotMod.cleanupRobotMaze).toBe('function');
      expect(robotMod.cleanup).toBe(robotMod.cleanupRobotMaze);

      document.body.innerHTML = `<div id="game-active-container">${robotMod.renderRobotMaze()}</div>`;
      robotMod.initRobotMaze();

      const level1 = getRobotLevel('fa-1-jalan-lurus');
      expect(document.getElementById('robot-maze-root')?.getAttribute('data-mode')).toBe('coop');
      expect(document.querySelectorAll('#robot-grid-coop [data-tile]').length).toBe(25);
      expect(document.getElementById('robot-sprite-coop')).not.toBeNull();
      expect(document.querySelectorAll('#robot-palette-coop [data-robot-cmd]').length).toBe(3);

      // Add 2 commands, remove first chip, undo, then build sampleSolution
      const fwdBtn = document.querySelector('#robot-palette-coop [data-robot-cmd="FWD"]') as HTMLButtonElement;
      const rightBtn = document.querySelector('#robot-palette-coop [data-robot-cmd="RIGHT"]') as HTMLButtonElement;
      dispatchPointerDown(fwdBtn, 1);
      dispatchPointerDown(rightBtn, 2);
      expect(document.querySelectorAll('#robot-queue-coop [data-queue-chip="true"]').length).toBe(2);

      // Tap chip index 1 (RIGHT) to remove it
      const rightChip = document.querySelector('#robot-queue-coop [data-cmd-idx="1"]') as HTMLButtonElement;
      dispatchPointerDown(rightChip, 3);
      expect(document.querySelectorAll('#robot-queue-coop [data-queue-chip="true"]').length).toBe(1);

      // Clear queue
      dispatchPointerDown(document.getElementById('btn-robot-clear-coop')!, 4);
      expect(document.querySelectorAll('#robot-queue-coop [data-queue-chip="true"]').length).toBe(0);

      // Populate level 1 sampleSolution (4x FWD) and test Step Debug (#btn-robot-step-coop)
      for (const cmd of level1.sampleSolution) {
        const btn = document.querySelector(`#robot-palette-coop [data-robot-cmd="${cmd}"]`) as HTMLButtonElement;
        dispatchPointerDown(btn, 10);
      }
      expect(document.querySelectorAll('#robot-queue-coop [data-queue-chip="true"]').length).toBe(4);

      const stepBtn = document.getElementById('btn-robot-step-coop')!;
      dispatchPointerDown(stepBtn, 20);
      expect(document.getElementById('robot-sprite-coop')?.getAttribute('data-c')).toBe('1');
      expect(
        document.querySelector('#robot-queue-coop [data-cmd-idx="0"]')?.className
      ).toContain('ring-amber-400');

      dispatchPointerDown(stepBtn, 21);
      expect(document.getElementById('robot-sprite-coop')?.getAttribute('data-c')).toBe('2');
      expect(document.getElementById('robot-stars-coop')?.textContent).toContain('1/1');

      dispatchPointerDown(stepBtn, 22);
      dispatchPointerDown(stepBtn, 23);
      // Final step wins immediately & displays 3 stars in Victory modal
      expect(document.getElementById('robot-victory-modal')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('robot-victory-stars')?.textContent).toBe('⭐⭐⭐');

      // Close victory, switch to Fase B (6×6 with JUMP/LOOP2/LOOP3) and run full animated sampleSolution
      (document.getElementById('btn-robot-close-victory') as HTMLButtonElement).click();
      const faseSel = document.getElementById('robot-fase-select') as unknown as HTMLSelectElement;
      faseSel.value = 'fase-b';
      faseSel.dispatchEvent(new Event('change', { bubbles: true }));

      expect(document.querySelectorAll('#robot-grid-coop [data-tile]').length).toBe(36);
      expect(document.querySelectorAll('#robot-palette-coop [data-robot-cmd]').length).toBe(6);

      const fb1 = getRobotLevelsByFase('fase-b')[0];
      for (const cmd of fb1.sampleSolution) {
        const btn = document.querySelector(`#robot-palette-coop [data-robot-cmd="${cmd}"]`) as HTMLButtonElement;
        dispatchPointerDown(btn, 30);
      }

      dispatchPointerDown(document.getElementById('btn-robot-run-coop')!, 31);
      // Advance timers past all animation steps + victory modal delay
      vi.advanceTimersByTime(4000);

      expect(document.getElementById('robot-victory-modal')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('robot-victory-stars')?.textContent).toBe('⭐⭐⭐');
      expect(document.getElementById('robot-level-select')?.innerHTML).toContain('⭐⭐⭐');

      // Verify formative recap copy (strictly "murid", zero "siswa")
      let copiedText = '';
      const writeTextMock = vi.fn(async (txt: string) => {
        copiedText = txt;
      });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      (document.getElementById('btn-robot-copy-recap') as HTMLButtonElement).click();
      await Promise.resolve();
      await Promise.resolve();

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(copiedText).toContain('REKAP FORMATIF: ROBOT LABIRIN');
      expect(copiedText).toMatch(/\bmurid\b/i);
      expect(copiedText).not.toMatch(/\bsiswa\b/i);
    });

    it('switches to Duel mode (#btn-robot-mode-duel) with independent Red/Blue arenas, opens Teacher Hint modal, and cleans up idempotently', () => {
      vi.useFakeTimers();

      document.body.innerHTML = `<div id="game-active-container">${robotMod.renderRobotMaze()}</div>`;
      robotMod.initRobotMaze();

      const level1 = getRobotLevel('fa-1-jalan-lurus');

      // Teacher Hint Modal -> shows conceptHint + teacher-gated sample solution preview + load into queue
      const hintModal = document.getElementById('robot-hint-modal')!;
      expect(hintModal.classList.contains('hidden')).toBe(true);
      (document.getElementById('btn-robot-hint') as HTMLButtonElement).click();
      expect(hintModal.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('robot-hint-concept-text')?.textContent).toContain(level1.conceptHint);
      expect(document.getElementById('robot-hint-solution-box')?.classList.contains('hidden')).toBe(true);

      (document.getElementById('btn-robot-show-solution') as HTMLButtonElement).click();
      expect(document.getElementById('robot-hint-solution-box')?.classList.contains('hidden')).toBe(false);
      expect(document.querySelectorAll('#robot-hint-solution-chips > span').length).toBe(level1.sampleSolution.length);

      (document.getElementById('btn-robot-load-solution') as HTMLButtonElement).click();
      expect(hintModal.classList.contains('hidden')).toBe(true);
      expect(document.querySelectorAll('#robot-queue-coop [data-queue-chip="true"]').length).toBe(level1.sampleSolution.length);

      // Switch to Duel 2 Tim mode (#btn-robot-mode-duel)
      (document.getElementById('btn-robot-mode-duel') as HTMLButtonElement).click();
      expect(document.getElementById('robot-maze-root')?.getAttribute('data-mode')).toBe('duel');
      expect(document.getElementById('robot-duel-stage')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('robot-coop-stage')?.classList.contains('hidden')).toBe(true);
      expect(document.getElementById('robot-arena-red')).not.toBeNull();
      expect(document.getElementById('robot-arena-blue')).not.toBeNull();

      // Independent simultaneous input: Red gets full sampleSolution, Blue gets 1 LEFT turn only
      for (const cmd of level1.sampleSolution) {
        const redCmdBtn = document.querySelector(`#robot-palette-red [data-robot-cmd="${cmd}"]`) as HTMLButtonElement;
        dispatchPointerDown(redCmdBtn, 101);
      }
      const blueLeftBtn = document.querySelector('#robot-palette-blue [data-robot-cmd="LEFT"]') as HTMLButtonElement;
      dispatchPointerDown(blueLeftBtn, 202);

      expect(document.querySelectorAll('#robot-queue-red [data-queue-chip="true"]').length).toBe(4);
      expect(document.querySelectorAll('#robot-queue-blue [data-queue-chip="true"]').length).toBe(1);

      // Run both lanes simultaneously; Red wins (+100 base + +30 efficiency bonus = 130), Blue stays 0
      dispatchPointerDown(document.getElementById('btn-robot-run-red')!, 102);
      dispatchPointerDown(document.getElementById('btn-robot-run-blue')!, 203);
      vi.advanceTimersByTime(3000);

      expect(document.getElementById('robot-duel-score-red')?.textContent).toBe('130');
      expect(document.getElementById('robot-duel-score-blue')?.textContent).toBe('0');
      expect(document.getElementById('robot-victory-modal')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('robot-victory-title')?.textContent).toContain('TIM MERAH MENANG');

      // Idempotent cleanupRobotMaze()
      expect(() => robotMod.cleanupRobotMaze()).not.toThrow();
      expect(() => robotMod.cleanupRobotMaze()).not.toThrow();
    });
  });

  describe('3. Game Hub Registration & Lazy-Loading (games.js)', () => {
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

    it('renders data-game-id="robot" card in Hub and updates locked-feature copy to >= 11 games', async () => {
      const gamesMod = await importJs('../public/static/js/pages/games.js');

      stateMod.state.user = null;
      const lockedHtml = gamesMod.renderGames({ tab: 'hub' });
      const gameCountMatch = lockedHtml.match(/(\d+)\s+game edukatif/);
      const permainanCountMatch = lockedHtml.match(/(\d+)\s+Permainan Edukasi/);
      expect(gameCountMatch).not.toBeNull();
      expect(permainanCountMatch).not.toBeNull();
      expect(Number(gameCountMatch![1])).toBeGreaterThanOrEqual(11);
      expect(Number(permainanCountMatch![1])).toBeGreaterThanOrEqual(11);

      stateMod.state.user = { id: 1, nama: 'Guru SD', role: 'guru' };
      const hubHtml = gamesMod.renderGames({ tab: 'hub' });
      expect(hubHtml).toContain('data-game-id="robot"');
      expect(hubHtml).toContain('Robot Labirin: Koding SD');
      expect(hubHtml).toContain('Koding Unplugged & Algoritma');
      const semuaMatch = hubHtml.match(/Semua \((\d+)\)/);
      expect(semuaMatch).not.toBeNull();
      expect(Number(semuaMatch![1])).toBeGreaterThanOrEqual(11);
      expect(hubHtml).toContain('from-fuchsia-600 to-pink-700');
      expect(hubHtml).toContain('border-fuchsia-500/30');
      expect(hubHtml).toContain('fa-robot');
    });

    it('lazy-loads robot-maze.js via dynamic import() with zero top-level static imports', () => {
      const gamesSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games.js'), 'utf8');
      expect(gamesSrc).toContain("import('./games/robot-maze.js')");
      expect(gamesSrc).not.toMatch(/^\s*import\s+.*from\s+['"]\.\/games\/robot-(?:maze|levels)\.js['"]/m);
    });
  });
});
