import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Window } from 'happy-dom';
import {
  METEOR_CATEGORY_BANK,
  getMeteorPacksByFase,
  getMeteorPack,
  sampleMeteorItem,
} from '../public/static/js/pages/games/meteor-bank.js';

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

function isPrimeNumber(n: number): boolean {
  if (!Number.isInteger(n) || n < 2) return false;
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) return false;
  }
  return true;
}

function evalSimpleSum(expr: string): number {
  return expr
    .split('+')
    .map((part) => Number(part.trim()))
    .reduce((acc, val) => acc + val, 0);
}

function dispatchPointerDown(el: Element, pointerId = 1) {
  const EvtCtor = typeof PointerEvent === 'function' ? PointerEvent : Event;
  const evt = new EvtCtor('pointerdown', { bubbles: true, cancelable: true });
  try {
    Object.defineProperty(evt, 'pointerId', { value: pointerId, configurable: true });
  } catch (_) {}
  el.dispatchEvent(evt);
}

describe('Game #1: Tepuk Meteor & Balon Kategori — Data Integrity, Engine & Hub Registration', () => {
  describe('1. Category Bank Data Integrity (meteor-bank.js)', () => {
    it('contains at least 18 unique packs with at least 6 packs per fase (fase-a, fase-b, fase-c)', () => {
      expect(METEOR_CATEGORY_BANK.length).toBeGreaterThanOrEqual(18);

      const ids = new Set<string>();
      for (const pack of METEOR_CATEGORY_BANK) {
        expect(ids.has(pack.id)).toBe(false);
        ids.add(pack.id);
        expect(['fase-a', 'fase-b', 'fase-c']).toContain(pack.fase);
        expect([
          'Matematika',
          'IPAS',
          'Bahasa Indonesia',
          'Bahasa Inggris',
          'Pendidikan Pancasila',
        ]).toContain(pack.subject);
        expect(['balloon', 'meteor']).toContain(pack.visualDefault);
        expect(pack.title.trim().length).toBeGreaterThan(2);
        expect(pack.prompt.trim().length).toBeGreaterThan(8);
        expect(pack.ruleHint.trim().length).toBeGreaterThan(20);
      }

      expect(getMeteorPacksByFase('fase-a').length).toBeGreaterThanOrEqual(6);
      expect(getMeteorPacksByFase('fase-b').length).toBeGreaterThanOrEqual(6);
      expect(getMeteorPacksByFase('fase-c').length).toBeGreaterThanOrEqual(6);
      expect(getMeteorPacksByFase('all').length).toBe(METEOR_CATEGORY_BANK.length);
    });

    it('enforces >= 12 unique targets, >= 12 unique decoys, zero case-insensitive overlap, and concise IFP labels', () => {
      for (const pack of METEOR_CATEGORY_BANK) {
        expect(pack.targets.length).toBeGreaterThanOrEqual(12);
        expect(pack.decoys.length).toBeGreaterThanOrEqual(12);

        const targetSet = new Set<string>();
        for (const label of pack.targets) {
          const trimmed = label.trim();
          expect(trimmed.length, `empty target in ${pack.id}`).toBeGreaterThan(0);
          expect(trimmed.length, `target "${trimmed}" too long for 72" IFP in ${pack.id}`).toBeLessThanOrEqual(20);
          const norm = trimmed.toLowerCase();
          expect(targetSet.has(norm), `duplicate target "${trimmed}" in ${pack.id}`).toBe(false);
          targetSet.add(norm);
        }

        const decoySet = new Set<string>();
        for (const label of pack.decoys) {
          const trimmed = label.trim();
          expect(trimmed.length, `empty decoy in ${pack.id}`).toBeGreaterThan(0);
          expect(trimmed.length, `decoy "${trimmed}" too long for 72" IFP in ${pack.id}`).toBeLessThanOrEqual(20);
          const norm = trimmed.toLowerCase();
          expect(decoySet.has(norm), `duplicate decoy "${trimmed}" in ${pack.id}`).toBe(false);
          expect(targetSet.has(norm), `overlap "${trimmed}" between targets and decoys in ${pack.id}`).toBe(false);
          decoySet.add(norm);
        }
      }
    });

    it('uses strictly "murid" and contains zero "siswa" literals across meteor-bank.js, meteor-tap.js, and games.js', () => {
      const files = [
        'public/static/js/pages/games/meteor-bank.js',
        'public/static/js/pages/games/meteor-tap.js',
        'public/static/js/pages/games.js',
      ];
      for (const relPath of files) {
        const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
        expect(src, `${relPath} must not contain "siswa"`).not.toMatch(/\bsiswa\b/i);
      }
      // Verify bank hints actively use "murid"
      const hintsCombined = METEOR_CATEGORY_BANK.map((p) => p.ruleHint).join(' ');
      expect(hintsCombined).toMatch(/\bmurid\b/i);
    });

    it('resolves packs via getMeteorPack() with safe fallback and samples valid curated & procedural items', () => {
      const fallbackPack = getMeteorPack('non-existent-pack-id');
      expect(fallbackPack.id).toBe(METEOR_CATEGORY_BANK[0].id);

      const herbivoraPack = getMeteorPack('fb-herbivora');
      expect(herbivoraPack.id).toBe('fb-herbivora');

      // Curated pack sampling
      for (let i = 0; i < 20; i++) {
        const t = sampleMeteorItem(herbivoraPack, true);
        expect(t.isTarget).toBe(true);
        expect(t.packId).toBe('fb-herbivora');
        expect(herbivoraPack.targets).toContain(t.label);

        const d = sampleMeteorItem(herbivoraPack, false);
        expect(d.isTarget).toBe(false);
        expect(d.packId).toBe('fb-herbivora');
        expect(herbivoraPack.decoys).toContain(d.label);
      }

      // Procedural packs: verify strict mathematical accuracy across 40 samples each
      const proceduralPacks = METEOR_CATEGORY_BANK.filter((p) => p.procedural);
      expect(proceduralPacks.length).toBeGreaterThanOrEqual(3);

      for (const pack of proceduralPacks) {
        for (let i = 0; i < 40; i++) {
          const targetItem = sampleMeteorItem(pack, true);
          const decoyItem = sampleMeteorItem(pack, false);

          expect(targetItem).toMatchObject({ isTarget: true, packId: pack.id });
          expect(decoyItem).toMatchObject({ isTarget: false, packId: pack.id });
          expect(targetItem.label.length).toBeGreaterThan(0);
          expect(targetItem.label.length).toBeLessThanOrEqual(18);
          expect(decoyItem.label.length).toBeGreaterThan(0);
          expect(decoyItem.label.length).toBeLessThanOrEqual(18);

          if (pack.id === 'fa-bilangan-genap') {
            expect(Number(targetItem.label) % 2).toBe(0);
            expect(Number(decoyItem.label) % 2).not.toBe(0);
          } else if (pack.id === 'fa-penjumlahan-10') {
            expect(evalSimpleSum(targetItem.label)).toBe(10);
            expect(evalSimpleSum(decoyItem.label)).not.toBe(10);
          } else if (pack.id === 'fb-kelipatan-6') {
            expect(Number(targetItem.label) % 6).toBe(0);
            expect(Number(decoyItem.label) % 6).not.toBe(0);
          } else if (pack.id === 'fc-bilangan-prima') {
            expect(isPrimeNumber(Number(targetItem.label))).toBe(true);
            expect(Number(targetItem.label)).not.toBe(1);
            expect(isPrimeNumber(Number(decoyItem.label))).toBe(false);
          } else if (pack.id === 'fc-pecahan-setengah') {
            const [tNum, tDen] = targetItem.label.split('/').map(Number);
            const [dNum, dDen] = decoyItem.label.split('/').map(Number);
            expect(tNum * 2).toBe(tDen);
            expect(dNum * 2).not.toBe(dDen);
          }
        }
      }
    });
  });

  describe('2. Engine & IFP DOM Behavior (meteor-tap.js & audio.js)', () => {
    let meteorMod: any;
    let audioMod: any;
    let rafCallbacks: Array<{ id: number; cb: FrameRequestCallback }>;
    let nextRafId: number;
    let cancelledRafIds: number[];

    beforeEach(async () => {
      document.body.innerHTML = '';
      rafCallbacks = [];
      nextRafId = 1;
      cancelledRafIds = [];

      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
        const id = nextRafId++;
        rafCallbacks.push({ id, cb });
        return id;
      });
      vi.stubGlobal('cancelAnimationFrame', (id: number) => {
        cancelledRafIds.push(id);
        rafCallbacks = rafCallbacks.filter((entry) => entry.id !== id);
      });

      audioMod = await importJs('../public/static/js/pages/games/audio.js');
      meteorMod = await importJs('../public/static/js/pages/games/meteor-tap.js');
    });

    afterEach(() => {
      if (meteorMod && typeof meteorMod.cleanupMeteorTap === 'function') {
        meteorMod.cleanupMeteorTap();
      }
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      document.body.innerHTML = '';
    });

    it('exposes required exports and audio SFX helpers playPop() / playCombo()', () => {
      expect(typeof meteorMod.renderMeteorTap).toBe('function');
      expect(typeof meteorMod.initMeteorTap).toBe('function');
      expect(typeof meteorMod.cleanupMeteorTap).toBe('function');
      expect(meteorMod.cleanup).toBe(meteorMod.cleanupMeteorTap);
      expect(typeof audioMod.sfx.playPop).toBe('function');
      expect(typeof audioMod.sfx.playCombo).toBe('function');
      // Must not throw in headless environment without Web Audio API
      expect(() => audioMod.sfx.playPop()).not.toThrow();
      expect(() => audioMod.sfx.playCombo(3)).not.toThrow();
      expect(() => audioMod.sfx.playCombo(6)).not.toThrow();
    });

    it('renders toolbar, switches mode/skin/fase/pack, and spawns accessible items on init', () => {
      document.body.innerHTML = `<div id="game-active-container">${meteorMod.renderMeteorTap()}</div>`;
      meteorMod.initMeteorTap();

      const root = document.getElementById('meteor-tap-root');
      expect(root).not.toBeNull();
      expect(document.getElementById('btn-meteor-mode-duel')).not.toBeNull();
      expect(document.getElementById('btn-meteor-mode-coop')).not.toBeNull();
      expect(document.getElementById('btn-meteor-skin-meteor')).not.toBeNull();
      expect(document.getElementById('btn-meteor-skin-balloon')).not.toBeNull();
      expect(document.getElementById('meteor-fase-select')).not.toBeNull();
      expect(document.getElementById('meteor-pack-select')).not.toBeNull();
      expect(document.getElementById('btn-meteor-start')).not.toBeNull();
      expect(document.getElementById('btn-meteor-pause')).not.toBeNull();

      // Duel starter wave spawns both target and decoy items on Red & Blue lanes
      const redItems = document.querySelectorAll('#meteor-arena-red [data-meteor-item="true"]');
      const blueItems = document.querySelectorAll('#meteor-arena-blue [data-meteor-item="true"]');
      expect(redItems.length).toBeGreaterThanOrEqual(2);
      expect(blueItems.length).toBeGreaterThanOrEqual(2);

      // Verify keyboard accessibility attributes
      const firstItem = redItems[0];
      expect(firstItem.getAttribute('role')).toBe('button');
      expect(firstItem.getAttribute('tabindex')).toBe('0');
      expect(firstItem.getAttribute('data-keyboard-handled')).toBe('true');
      expect(firstItem.getAttribute('aria-label')).toBeTruthy();

      // Fase selector updates pack dropdown & mission prompt
      const faseSelect = document.getElementById('meteor-fase-select') as unknown as HTMLSelectElement;
      const packSelect = document.getElementById('meteor-pack-select') as unknown as HTMLSelectElement;
      faseSelect.value = 'fase-c';
      faseSelect.dispatchEvent(new Event('change', { bubbles: true }));

      const faseCPacks = getMeteorPacksByFase('fase-c');
      expect(packSelect.options.length).toBe(faseCPacks.length);
      expect(document.getElementById('meteor-prompt-text')?.textContent).toContain(faseCPacks[0].prompt);

      // Switch pack explicitly
      const kataBaku = getMeteorPack('fc-kata-baku');
      packSelect.value = kataBaku.id;
      packSelect.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.getElementById('meteor-prompt-text')?.textContent).toContain(kataBaku.prompt);

      // Switch skin live (meteor <-> balloon)
      (document.getElementById('btn-meteor-skin-balloon') as HTMLButtonElement).click();
      expect(root?.getAttribute('data-skin')).toBe('balloon');
      (document.getElementById('btn-meteor-skin-meteor') as HTMLButtonElement).click();
      expect(root?.getAttribute('data-skin')).toBe('meteor');

      // Switch mode to Kolaborasi Kelas
      (document.getElementById('btn-meteor-mode-coop') as HTMLButtonElement).click();
      expect(root?.getAttribute('data-mode')).toBe('coop');
      expect(document.getElementById('meteor-hud-coop')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('meteor-hud-duel')?.classList.contains('hidden')).toBe(true);
      const coopItems = document.querySelectorAll('#meteor-arena-coop [data-meteor-item="true"]');
      expect(coopItems.length).toBeGreaterThanOrEqual(3);

      // Switch back to Duel
      (document.getElementById('btn-meteor-mode-duel') as HTMLButtonElement).click();
      expect(root?.getAttribute('data-mode')).toBe('duel');
    });

    it('handles simultaneous multi-touch pointerdown taps, updates scores/combos/review log, pauses/resumes with ruleHint, and cleans up safely', () => {
      document.body.innerHTML = `<div id="game-active-container">${meteorMod.renderMeteorTap()}</div>`;
      meteorMod.initMeteorTap();

      // Ensure Duel mode
      (document.getElementById('btn-meteor-mode-duel') as HTMLButtonElement).click();
      const activePackId = (document.getElementById('meteor-pack-select') as unknown as HTMLSelectElement).value;
      const activePack = getMeteorPack(activePackId);

      // Simultaneous multi-touch: Red taps a target (+10), Blue taps a target (+10), then Blue taps a decoy (-5 -> 5)
      const redTargets = Array.from(document.querySelectorAll('#meteor-arena-red [data-is-target="true"]'));
      const blueTarget = document.querySelector('#meteor-arena-blue [data-is-target="true"]');
      const blueDecoy = document.querySelector('#meteor-arena-blue [data-is-target="false"]');

      expect(redTargets.length).toBeGreaterThanOrEqual(2);
      expect(blueTarget).not.toBeNull();
      expect(blueDecoy).not.toBeNull();

      const mistappedLabel = blueDecoy!.getAttribute('aria-label') || '';

      dispatchPointerDown(redTargets[0], 101);
      dispatchPointerDown(blueTarget!, 202);
      expect(document.getElementById('meteor-score-red')?.textContent).toBe('10');
      expect(document.getElementById('meteor-score-blue')?.textContent).toBe('10');

      // Keyboard Enter on second Red target (+10 -> 20)
      redTargets[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      expect(document.getElementById('meteor-score-red')?.textContent).toBe('20');

      // Tap decoy on Blue lane (-5 -> 5, recorded in Teacher Review Log)
      dispatchPointerDown(blueDecoy!, 203);
      expect(document.getElementById('meteor-score-blue')?.textContent).toBe('5');

      // Advance rAF frames from current performance.now() so dt > 0 and fresh targets spawn to trigger 3x combo
      let ts = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 45;
      for (let i = 0; i < 60; i++) {
        ts += 45;
        const pending = [...rafCallbacks];
        rafCallbacks = [];
        pending.forEach(({ cb }) => cb(ts));
        const extraRedTarget = document.querySelector('#meteor-arena-red [data-is-target="true"]');
        if (extraRedTarget) {
          dispatchPointerDown(extraRedTarget, 104);
          break;
        }
      }
      expect(Number(document.getElementById('meteor-score-red')?.textContent)).toBeGreaterThanOrEqual(40);
      expect(document.getElementById('meteor-combo-red')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('meteor-combo-red')?.textContent).toContain('×2');

      // Live skin switch mid-round preserves scores
      const scoreBeforeSkin = document.getElementById('meteor-score-red')?.textContent;
      const nextSkinBtnId = document.getElementById('meteor-tap-root')?.getAttribute('data-skin') === 'meteor'
        ? 'btn-meteor-skin-balloon'
        : 'btn-meteor-skin-meteor';
      (document.getElementById(nextSkinBtnId) as HTMLButtonElement).click();
      expect(document.getElementById('meteor-score-red')?.textContent).toBe(scoreBeforeSkin);

      // Pause -> Teacher Discussion modal shows ruleHint & mistapped decoy review log, stops rAF
      const pauseBtn = document.getElementById('btn-meteor-pause') as HTMLButtonElement;
      pauseBtn.click();

      const pauseModal = document.getElementById('meteor-pause-modal');
      expect(pauseModal?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('meteor-pause-rule-hint')?.textContent).toContain(activePack.ruleHint);
      expect(document.getElementById('meteor-pause-review-list')?.textContent).toContain(mistappedLabel);
      expect(rafCallbacks.length).toBe(0);

      // Resume -> hides modal & restarts animation frame loop
      (document.getElementById('btn-meteor-resume') as HTMLButtonElement).click();
      expect(pauseModal?.classList.contains('hidden')).toBe(true);
      expect(rafCallbacks.length).toBeGreaterThan(0);

      // Cleanup stops animation frame & clears arena cleanly without throwing
      const cancelCountBefore = cancelledRafIds.length;
      expect(() => meteorMod.cleanupMeteorTap()).not.toThrow();
      expect(cancelledRafIds.length).toBeGreaterThan(cancelCountBefore);
      expect(rafCallbacks.length).toBe(0);
      // Idempotent second cleanup
      expect(() => meteorMod.cleanupMeteorTap()).not.toThrow();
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

    it('renders data-game-id="meteor" card in Hub and displays updated locked-feature game count (>= 8)', async () => {
      const gamesMod = await importJs('../public/static/js/pages/games.js');

      // Logged-out locked copy (count-resilient as new games join the Hub)
      stateMod.state.user = null;
      const lockedHtml = gamesMod.renderGames({ tab: 'hub' });
      const gameCountMatch = lockedHtml.match(/(\d+)\s+game edukatif/);
      const permainanCountMatch = lockedHtml.match(/(\d+)\s+Permainan Edukasi/);
      expect(gameCountMatch).not.toBeNull();
      expect(permainanCountMatch).not.toBeNull();
      expect(Number(gameCountMatch![1])).toBeGreaterThanOrEqual(8);
      expect(Number(permainanCountMatch![1])).toBeGreaterThanOrEqual(8);
      expect(lockedHtml).not.toContain('7 game edukatif');
      expect(lockedHtml).not.toContain('7 Permainan Edukasi');

      // Logged-in Hub view
      stateMod.state.user = { id: 1, nama: 'Guru SD', role: 'guru' };
      const hubHtml = gamesMod.renderGames({ tab: 'hub' });
      expect(hubHtml).toContain('data-game-id="meteor"');
      expect(hubHtml).toContain('Tepuk Meteor & Balon Kategori');
      const semuaMatch = hubHtml.match(/Semua \((\d+)\)/);
      expect(semuaMatch).not.toBeNull();
      expect(Number(semuaMatch![1])).toBeGreaterThanOrEqual(8);
      expect(hubHtml).toContain('from-orange-500 to-rose-600');
      expect(hubHtml).toContain('border-orange-500/30');
      expect(hubHtml).toContain('fa-meteor');
    });

    it('lazy-loads meteor-tap.js via dynamic import() with zero top-level static imports', () => {
      const gamesSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games.js'), 'utf8');
      expect(gamesSrc).toContain("import('./games/meteor-tap.js')");
      expect(gamesSrc).not.toMatch(/^\s*import\s+.*from\s+['"]\.\/games\/meteor-(?:tap|bank)\.js['"]/m);
    });
  });
});
