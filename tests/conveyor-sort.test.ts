import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Window } from 'happy-dom';
import {
  CONVEYOR_SORT_BANK,
  getConveyorPacksByFase,
  getConveyorPack,
  sampleConveyorItem,
} from '../public/static/js/pages/games/conveyor-bank.js';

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

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  opts: { pointerId?: number; clientX?: number; clientY?: number } = {}
) {
  const EvtCtor = typeof PointerEvent === 'function' ? PointerEvent : Event;
  const evt = new EvtCtor(type, { bubbles: true, cancelable: true });
  const props: Record<string, number> = {
    pointerId: opts.pointerId ?? 1,
    clientX: opts.clientX ?? 0,
    clientY: opts.clientY ?? 0,
  };
  for (const [key, val] of Object.entries(props)) {
    try {
      Object.defineProperty(evt, key, { value: val, configurable: true });
    } catch (_) {}
  }
  target.dispatchEvent(evt);
}

function mockElementRect(el: Element, rect: { left: number; top: number; width: number; height: number }) {
  const fullRect = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    x: rect.left,
    y: rect.top,
    toJSON: () => ({}),
  };
  Object.defineProperty(el, 'getBoundingClientRect', {
    value: () => fullRect,
    configurable: true,
  });
}

const VALID_BIN_COLORS = new Set(['emerald', 'sky', 'amber', 'rose', 'violet', 'teal']);
const VALID_SUBJECTS = new Set([
  'Matematika',
  'IPAS',
  'Bahasa Indonesia',
  'Bahasa Inggris',
  'Pendidikan Pancasila',
]);

describe('Game #2: Konveyor Pilah Kilat — Data Integrity, Engine & Hub Registration', () => {
  describe('1. Sorting Bank Data Integrity (conveyor-bank.js)', () => {
    it('contains at least 18 unique packs (>= 6 per fase) covering all 5 subjects in every fase', () => {
      expect(CONVEYOR_SORT_BANK.length).toBeGreaterThanOrEqual(18);

      const ids = new Set<string>();
      for (const pack of CONVEYOR_SORT_BANK) {
        expect(ids.has(pack.id), `duplicate pack id "${pack.id}"`).toBe(false);
        ids.add(pack.id);
        expect(['fase-a', 'fase-b', 'fase-c']).toContain(pack.fase);
        expect(VALID_SUBJECTS.has(pack.subject), `invalid subject "${pack.subject}" in ${pack.id}`).toBe(true);
        expect(pack.title.trim().length).toBeGreaterThan(2);
        expect(pack.prompt.trim().length).toBeGreaterThan(10);
        expect(pack.ruleHint.trim().length).toBeGreaterThan(20);
      }

      for (const fase of ['fase-a', 'fase-b', 'fase-c'] as const) {
        const packs = getConveyorPacksByFase(fase);
        expect(packs.length, `${fase} should have >= 6 packs`).toBeGreaterThanOrEqual(6);
        const subjectsInFase = new Set(packs.map((p) => p.subject));
        for (const subject of VALID_SUBJECTS) {
          expect(subjectsInFase.has(subject as any), `${fase} missing subject "${subject}"`).toBe(true);
        }
      }

      expect(getConveyorPacksByFase('all').length).toBe(CONVEYOR_SORT_BANK.length);
    });

    it('validates 2–3 unique bins with valid color keys, >= 18 distinct items (>= 6/bin), zero duplicate labels, valid binId, and <= 28-char labels', () => {
      let twoBinPackCount = 0;
      let threeBinPackCount = 0;

      for (const pack of CONVEYOR_SORT_BANK) {
        expect(pack.bins.length, `${pack.id} must have 2 or 3 bins`).toBeGreaterThanOrEqual(2);
        expect(pack.bins.length, `${pack.id} must have 2 or 3 bins`).toBeLessThanOrEqual(3);
        if (pack.bins.length === 2) twoBinPackCount++;
        if (pack.bins.length === 3) threeBinPackCount++;

        const binIds = new Set<string>();
        const binItemCounts = new Map<string, number>();
        for (const bin of pack.bins) {
          expect(bin.id.trim().length).toBeGreaterThan(0);
          expect(binIds.has(bin.id), `duplicate bin id "${bin.id}" in ${pack.id}`).toBe(false);
          binIds.add(bin.id);
          binItemCounts.set(bin.id, 0);
          expect(bin.label.trim().length).toBeGreaterThan(0);
          expect(bin.icon.trim().length).toBeGreaterThan(0);
          expect(bin.hint.trim().length).toBeGreaterThan(4);
          expect(VALID_BIN_COLORS.has(bin.color), `invalid color "${bin.color}" in ${pack.id}/${bin.id}`).toBe(true);
        }

        expect(pack.items.length, `${pack.id} must have >= 18 items`).toBeGreaterThanOrEqual(18);
        const labelSet = new Set<string>();
        for (const item of pack.items) {
          const trimmed = item.label.trim();
          expect(trimmed.length, `empty item label in ${pack.id}`).toBeGreaterThan(0);
          expect(trimmed.length, `label "${trimmed}" exceeds 28 chars in ${pack.id}`).toBeLessThanOrEqual(28);
          const norm = trimmed.toLowerCase();
          expect(labelSet.has(norm), `duplicate label "${trimmed}" in ${pack.id}`).toBe(false);
          labelSet.add(norm);

          expect(binIds.has(item.binId), `item "${trimmed}" has unknown binId "${item.binId}" in ${pack.id}`).toBe(true);
          expect(item.note.trim().length, `missing pedagogical note for "${trimmed}" in ${pack.id}`).toBeGreaterThan(5);
          binItemCounts.set(item.binId, (binItemCounts.get(item.binId) || 0) + 1);
        }

        for (const [binId, count] of binItemCounts.entries()) {
          expect(count, `bin "${binId}" in ${pack.id} must have >= 6 items`).toBeGreaterThanOrEqual(6);
        }
      }

      expect(twoBinPackCount).toBeGreaterThanOrEqual(6);
      expect(threeBinPackCount).toBeGreaterThanOrEqual(4);
    });

    it('uses strictly "murid" and contains zero "siswa" literals across conveyor-bank, conveyor-sort, and games.js', () => {
      const files = [
        'public/static/js/pages/games/conveyor-bank.js',
        'public/static/js/pages/games/conveyor-bank.d.ts',
        'public/static/js/pages/games/conveyor-sort.js',
        'public/static/js/pages/games.js',
      ];
      for (const relPath of files) {
        const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
        expect(src, `${relPath} must not contain "siswa"`).not.toMatch(/\bsiswa\b/i);
      }
      const hintsCombined = CONVEYOR_SORT_BANK.map((p) => p.ruleHint).join(' ');
      expect(hintsCombined).toMatch(/\bmurid\b/i);
    });

    it('resolves packs via getConveyorPack() and guarantees preferredBinId + mathematical accuracy in sampleConveyorItem()', () => {
      const fallback = getConveyorPack('non-existent-conveyor-pack');
      expect(fallback.id).toBe(CONVEYOR_SORT_BANK[0].id);

      // Curated 2-bin and 3-bin packs respect preferredBinId
      const curatedPacks = CONVEYOR_SORT_BANK.filter((p) => !p.procedural);
      const curatedTwoBin = curatedPacks.find((p) => p.bins.length === 2)!;
      const curatedThreeBin = curatedPacks.find((p) => p.bins.length === 3)!;
      expect(curatedTwoBin).toBeDefined();
      expect(curatedThreeBin).toBeDefined();

      for (const pack of [curatedTwoBin, curatedThreeBin]) {
        const itemLabelsByBin = new Map<string, Set<string>>();
        for (const bin of pack.bins) {
          itemLabelsByBin.set(bin.id, new Set(pack.items.filter((i) => i.binId === bin.id).map((i) => i.label)));
        }

        for (const bin of pack.bins) {
          for (let i = 0; i < 15; i++) {
            const sampled = sampleConveyorItem(pack, bin.id);
            expect(sampled.packId).toBe(pack.id);
            expect(sampled.binId).toBe(bin.id);
            expect(itemLabelsByBin.get(bin.id)?.has(sampled.label)).toBe(true);
            expect(sampled.icon.length).toBeGreaterThan(0);
            expect(sampled.note.length).toBeGreaterThan(0);
          }
        }

        // Also supports packId string & omitted preferredBinId
        const randomSample = sampleConveyorItem(pack.id);
        expect(randomSample.packId).toBe(pack.id);
        expect(pack.bins.some((b) => b.id === randomSample.binId)).toBe(true);
      }

      // Procedural math packs: verify strict preferredBinId & mathematical accuracy
      const proceduralPacks = CONVEYOR_SORT_BANK.filter((p) => p.procedural);
      expect(proceduralPacks.length).toBeGreaterThanOrEqual(3);

      for (const pack of proceduralPacks) {
        for (const bin of pack.bins) {
          for (let i = 0; i < 40; i++) {
            const sampled = sampleConveyorItem(pack, bin.id);
            expect(sampled.packId).toBe(pack.id);
            expect(sampled.binId).toBe(bin.id);
            expect(sampled.label.trim().length).toBeGreaterThan(0);
            expect(sampled.label.trim().length).toBeLessThanOrEqual(28);
            expect(sampled.note.trim().length).toBeGreaterThan(5);

            if (pack.id === 'fa-genap-ganjil') {
              const val = Number(sampled.label);
              expect(Number.isInteger(val)).toBe(true);
              if (bin.id === 'genap') expect(val % 2).toBe(0);
              if (bin.id === 'ganjil') expect(Math.abs(val % 2)).toBe(1);
            } else if (pack.id === 'fb-jenis-sudut') {
              const degMatch = sampled.label.match(/^(\d+)°$/);
              expect(degMatch, `unexpected angle label "${sampled.label}"`).not.toBeNull();
              const deg = Number(degMatch![1]);
              if (bin.id === 'lancip') {
                expect(deg).toBeGreaterThan(0);
                expect(deg).toBeLessThan(90);
              } else if (bin.id === 'siku') {
                expect(deg).toBe(90);
              } else if (bin.id === 'tumpul') {
                expect(deg).toBeGreaterThan(90);
                expect(deg).toBeLessThan(180);
              }
            } else if (pack.id === 'fc-banding-pecahan') {
              const fracMatch = sampled.label.match(/^(\d+)\/(\d+)$/);
              expect(fracMatch, `unexpected fraction label "${sampled.label}"`).not.toBeNull();
              const num = Number(fracMatch![1]);
              const den = Number(fracMatch![2]);
              expect(den).toBeGreaterThan(0);
              if (bin.id === 'kurang') expect(num * 2).toBeLessThan(den);
              if (bin.id === 'sama') expect(num * 2).toBe(den);
              if (bin.id === 'lebih') expect(num * 2).toBeGreaterThan(den);
            }
          }
        }
      }
    });
  });

  describe('2. Engine & IFP DOM Behavior (conveyor-sort.js)', () => {
    let conveyorMod: any;
    let rafCallbacks: Array<{ id: number; cb: FrameRequestCallback }>;
    let nextRafId: number;
    let cancelledRafIds: number[];

    function stepFrames(count: number, stepMs = 45, startTs?: number) {
      let ts = startTs ?? ((typeof performance !== 'undefined' ? performance.now() : Date.now()) + stepMs);
      for (let i = 0; i < count; i++) {
        ts += stepMs;
        const pending = [...rafCallbacks];
        rafCallbacks = [];
        pending.forEach(({ cb }) => cb(ts));
        if (rafCallbacks.length === 0) break;
      }
      return ts;
    }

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

      conveyorMod = await importJs('../public/static/js/pages/games/conveyor-sort.js');
    });

    afterEach(() => {
      if (conveyorMod && typeof conveyorMod.cleanupConveyorSort === 'function') {
        conveyorMod.cleanupConveyorSort();
      }
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
      document.body.innerHTML = '';
    });

    it('exposes required exports and renders toolbar, mode switches, and 2-bin vs 3-bin pack switches', () => {
      expect(typeof conveyorMod.renderConveyorSort).toBe('function');
      expect(typeof conveyorMod.initConveyorSort).toBe('function');
      expect(typeof conveyorMod.cleanupConveyorSort).toBe('function');
      expect(conveyorMod.cleanup).toBe(conveyorMod.cleanupConveyorSort);

      document.body.innerHTML = `<div id="game-active-container">${conveyorMod.renderConveyorSort()}</div>`;
      conveyorMod.initConveyorSort();

      const root = document.getElementById('conveyor-sort-root');
      expect(root).not.toBeNull();
      expect(document.getElementById('btn-conveyor-mode-duel')).not.toBeNull();
      expect(document.getElementById('btn-conveyor-mode-coop')).not.toBeNull();
      expect(document.getElementById('conveyor-fase-select')).not.toBeNull();
      expect(document.getElementById('conveyor-pack-select')).not.toBeNull();
      expect(document.getElementById('conveyor-speed-select')).not.toBeNull();
      expect(document.getElementById('conveyor-duration-select')).not.toBeNull();
      expect(document.getElementById('btn-conveyor-start')).not.toBeNull();
      expect(document.getElementById('btn-conveyor-pause')).not.toBeNull();

      // Default Fase A pack is 2-bin in Duel mode
      expect(document.querySelectorAll('#conveyor-bins-red [data-conveyor-bin="true"]').length).toBe(2);
      expect(document.querySelectorAll('#conveyor-bins-blue [data-conveyor-bin="true"]').length).toBe(2);
      expect(document.querySelectorAll('#conveyor-cards-red [data-conveyor-card="true"]').length).toBeGreaterThanOrEqual(3);
      expect(document.querySelectorAll('#conveyor-cards-blue [data-conveyor-card="true"]').length).toBeGreaterThanOrEqual(3);

      // Verify keyboard a11y attributes on cards and bins
      const sampleCard = document.querySelector('#conveyor-cards-red [data-conveyor-card="true"]')!;
      expect(sampleCard.getAttribute('role')).toBe('button');
      expect(sampleCard.getAttribute('tabindex')).toBe('0');
      expect(sampleCard.getAttribute('data-keyboard-handled')).toBe('true');

      const sampleBin = document.querySelector('#conveyor-bins-red [data-conveyor-bin="true"]')!;
      expect(sampleBin.getAttribute('role')).toBe('button');
      expect(sampleBin.getAttribute('tabindex')).toBe('0');
      expect(sampleBin.getAttribute('data-keyboard-handled')).toBe('true');

      // Switch to Fase B and select a 3-bin pack (fb-jenis-sudut)
      const faseSelect = document.getElementById('conveyor-fase-select') as unknown as HTMLSelectElement;
      const packSelect = document.getElementById('conveyor-pack-select') as unknown as HTMLSelectElement;
      faseSelect.value = 'fase-b';
      faseSelect.dispatchEvent(new Event('change', { bubbles: true }));
      expect(packSelect.options.length).toBe(getConveyorPacksByFase('fase-b').length);

      const threeBinPack = getConveyorPacksByFase('fase-b').find((p) => p.bins.length === 3)!;
      expect(threeBinPack).toBeDefined();
      packSelect.value = threeBinPack.id;
      packSelect.dispatchEvent(new Event('change', { bubbles: true }));

      expect(document.getElementById('conveyor-prompt-text')?.textContent).toContain(threeBinPack.prompt);
      expect(document.querySelectorAll('#conveyor-bins-red [data-conveyor-bin="true"]').length).toBe(3);
      expect(document.querySelectorAll('#conveyor-bins-blue [data-conveyor-bin="true"]').length).toBe(3);
      expect(document.getElementById('conveyor-bins-red')?.innerHTML).toContain('grid-cols-3');

      // Switch to Fase C and select a 2-bin pack -> bin count returns to 2
      faseSelect.value = 'fase-c';
      faseSelect.dispatchEvent(new Event('change', { bubbles: true }));
      const twoBinFaseC = getConveyorPacksByFase('fase-c').find((p) => p.bins.length === 2)!;
      packSelect.value = twoBinFaseC.id;
      packSelect.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.querySelectorAll('#conveyor-bins-red [data-conveyor-bin="true"]').length).toBe(2);

      // Switch mode to Kolaborasi Kelas (coop)
      (document.getElementById('btn-conveyor-mode-coop') as HTMLButtonElement).click();
      expect(root?.getAttribute('data-mode')).toBe('coop');
      expect(document.getElementById('conveyor-hud-coop')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('conveyor-hud-duel')?.classList.contains('hidden')).toBe(true);
      expect(document.querySelectorAll('#conveyor-bins-coop [data-conveyor-bin="true"]').length).toBe(2);
      expect(document.querySelectorAll('#conveyor-cards-coop [data-conveyor-card="true"]').length).toBeGreaterThanOrEqual(4);

      // Switch back to Duel
      (document.getElementById('btn-conveyor-mode-duel') as HTMLButtonElement).click();
      expect(root?.getAttribute('data-mode')).toBe('duel');
    });

    it('supports simultaneous multi-touch drag-and-drop AND quick-tap/keyboard sorting with combos, wrong-bin review log, and empty-air snap-back', () => {
      document.body.innerHTML = `<div id="game-active-container">${conveyorMod.renderConveyorSort()}</div>`;
      conveyorMod.initConveyorSort();

      (document.getElementById('btn-conveyor-mode-duel') as HTMLButtonElement).click();

      // Switch to a 3-bin pack (Fase C fc-banding-pecahan) so multi-bin targeting is exercised too
      const faseSelect = document.getElementById('conveyor-fase-select') as unknown as HTMLSelectElement;
      const packSelect = document.getElementById('conveyor-pack-select') as unknown as HTMLSelectElement;
      faseSelect.value = 'fase-c';
      faseSelect.dispatchEvent(new Event('change', { bubbles: true }));
      packSelect.value = 'fc-banding-pecahan';
      packSelect.dispatchEvent(new Event('change', { bubbles: true }));

      // Give Red & Blue lanes and bins deterministic geometry for multi-touch hit-testing
      const redLane = document.getElementById('conveyor-lane-red')!;
      const blueLane = document.getElementById('conveyor-lane-blue')!;
      mockElementRect(redLane, { left: 0, top: 0, width: 600, height: 500 });
      mockElementRect(blueLane, { left: 600, top: 0, width: 600, height: 500 });

      const redBins = Array.from(document.querySelectorAll('#conveyor-bins-red [data-conveyor-bin="true"]'));
      const blueBins = Array.from(document.querySelectorAll('#conveyor-bins-blue [data-conveyor-bin="true"]'));
      expect(redBins.length).toBe(3);
      expect(blueBins.length).toBe(3);

      redBins.forEach((bin, idx) => mockElementRect(bin, { left: idx * 200, top: 300, width: 190, height: 180 }));
      blueBins.forEach((bin, idx) => mockElementRect(bin, { left: 600 + idx * 200, top: 300, width: 190, height: 180 }));

      // 1) Simultaneous multi-touch drag: Red drags card 1 to its CORRECT bin, Blue drags card 1 to a WRONG bin
      const redCard1 = document.querySelector('#conveyor-cards-red [data-conveyor-card="true"]')!;
      const blueCard1 = document.querySelector('#conveyor-cards-blue [data-conveyor-card="true"]')!;
      mockElementRect(redCard1, { left: 40, top: 80, width: 152, height: 78 });
      mockElementRect(blueCard1, { left: 640, top: 80, width: 152, height: 78 });

      const redTargetBinId = redCard1.getAttribute('data-bin-id')!;
      const redTargetBin = redBins.find((b) => b.getAttribute('data-bin-id') === redTargetBinId)!;
      const redTargetIdx = redBins.indexOf(redTargetBin);

      const blueCorrectBinId = blueCard1.getAttribute('data-bin-id')!;
      const blueWrongBin = blueBins.find((b) => b.getAttribute('data-bin-id') !== blueCorrectBinId)!;
      const blueWrongIdx = blueBins.indexOf(blueWrongBin);
      const blueWrongCardLabel = blueCard1.getAttribute('aria-label') || '';

      // Interleave pointerdown -> pointermove -> pointerup across pointerId 101 (Red) & 202 (Blue)
      dispatchPointer(redCard1, 'pointerdown', { pointerId: 101, clientX: 80, clientY: 110 });
      dispatchPointer(blueCard1, 'pointerdown', { pointerId: 202, clientX: 680, clientY: 110 });

      dispatchPointer(window, 'pointermove', { pointerId: 101, clientX: redTargetIdx * 200 + 95, clientY: 380 });
      dispatchPointer(window, 'pointermove', { pointerId: 202, clientX: 600 + blueWrongIdx * 200 + 95, clientY: 380 });

      // Both cards lifted into their own drag overlays & hovered bins highlighted simultaneously
      expect(redCard1.parentElement?.id).toBe('conveyor-drag-layer-red');
      expect(blueCard1.parentElement?.id).toBe('conveyor-drag-layer-blue');
      expect(redTargetBin.getAttribute('data-drop-hover')).toBe('true');
      expect(blueWrongBin.getAttribute('data-drop-hover')).toBe('true');

      dispatchPointer(window, 'pointerup', { pointerId: 101, clientX: redTargetIdx * 200 + 95, clientY: 380 });
      dispatchPointer(window, 'pointerup', { pointerId: 202, clientX: 600 + blueWrongIdx * 200 + 95, clientY: 380 });

      expect(document.getElementById('conveyor-score-red')?.textContent).toBe('10');
      expect(document.getElementById('conveyor-score-blue')?.textContent).toBe('0'); // clamped at 0 after -5
      expect(redTargetBin.querySelector('[data-bin-count-value="true"]')?.textContent).toBe('1');
      expect(redTargetBin.getAttribute('data-drop-hover')).toBe('false');
      expect(blueWrongBin.getAttribute('data-drop-hover')).toBe('false');

      // 2) Dragging to empty air snaps card back to belt container & selects it
      const redCard2 = document.querySelector('#conveyor-cards-red [data-conveyor-card="true"]')!;
      mockElementRect(redCard2, { left: 120, top: 80, width: 152, height: 78 });
      dispatchPointer(redCard2, 'pointerdown', { pointerId: 105, clientX: 150, clientY: 110 });
      dispatchPointer(window, 'pointermove', { pointerId: 105, clientX: 180, clientY: 150 });
      dispatchPointer(window, 'pointerup', { pointerId: 105, clientX: 180, clientY: 150 });
      expect(redCard2.parentElement?.id).toBe('conveyor-cards-red');
      expect(redCard2.getAttribute('data-selected')).toBe('true');

      // Quick-tap the matching bin to sort the already-selected redCard2 (+10 -> 20, streak 2)
      const redCard2Bin = redBins.find((b) => b.getAttribute('data-bin-id') === redCard2.getAttribute('data-bin-id'))!;
      dispatchPointer(redCard2Bin, 'pointerdown', { pointerId: 106, clientX: 10, clientY: 350 });
      expect(document.getElementById('conveyor-score-red')?.textContent).toBe('20');

      // 3) Keyboard Enter on 3rd Red card + Space on matching bin -> streak 3 -> +20 🔥 & combo badge ×2
      const redCard3 = document.querySelector('#conveyor-cards-red [data-conveyor-card="true"]')!;
      redCard3.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      expect(redCard3.getAttribute('data-selected')).toBe('true');
      const redCard3Bin = redBins.find((b) => b.getAttribute('data-bin-id') === redCard3.getAttribute('data-bin-id'))!;
      redCard3Bin.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));

      expect(document.getElementById('conveyor-score-red')?.textContent).toBe('40');
      expect(document.getElementById('conveyor-combo-red')?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('conveyor-combo-red')?.textContent).toContain('×2');

      // 4) Blue quick-tap correct (+10), then wrong (-5 -> 5) via short tap + bin tap
      const blueCard2 = document.querySelector('#conveyor-cards-blue [data-conveyor-card="true"]')!;
      dispatchPointer(blueCard2, 'pointerdown', { pointerId: 205, clientX: 700, clientY: 110 });
      dispatchPointer(window, 'pointerup', { pointerId: 205, clientX: 702, clientY: 112 });
      expect(blueCard2.getAttribute('data-selected')).toBe('true');
      const blueCard2CorrectBin = blueBins.find((b) => b.getAttribute('data-bin-id') === blueCard2.getAttribute('data-bin-id'))!;
      dispatchPointer(blueCard2CorrectBin, 'pointerdown', { pointerId: 206 });
      expect(document.getElementById('conveyor-score-blue')?.textContent).toBe('10');

      const blueCard3 = document.querySelector('#conveyor-cards-blue [data-conveyor-card="true"]')!;
      blueCard3.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      const blueCard3WrongBin = blueBins.find((b) => b.getAttribute('data-bin-id') !== blueCard3.getAttribute('data-bin-id'))!;
      blueCard3WrongBin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      expect(document.getElementById('conveyor-score-blue')?.textContent).toBe('5');

      // 5) Teacher Pause modal shows ruleHint, bin legend, and logged wrong-bin card
      const activePack = getConveyorPack('fc-banding-pecahan');
      (document.getElementById('btn-conveyor-pause') as HTMLButtonElement).click();

      const pauseModal = document.getElementById('conveyor-pause-modal');
      expect(pauseModal?.classList.contains('hidden')).toBe(false);
      expect(rafCallbacks.length).toBe(0);
      expect(document.getElementById('conveyor-pause-rule-hint')?.textContent).toContain(activePack.ruleHint);
      for (const bin of activePack.bins) {
        expect(document.getElementById('conveyor-pause-bin-legend')?.textContent).toContain(bin.label);
      }
      expect(document.getElementById('conveyor-pause-review-list')?.textContent).toContain(blueWrongCardLabel);

      // Resume restarts animation loop & hides pause modal
      (document.getElementById('btn-conveyor-resume') as HTMLButtonElement).click();
      expect(pauseModal?.classList.contains('hidden')).toBe(true);
      expect(rafCallbacks.length).toBeGreaterThan(0);
    });

    it('finishes round on timer expiry, shows Victory modal + copies formative recap, and executes idempotent cleanupConveyorSort()', async () => {
      document.body.innerHTML = `<div id="game-active-container">${conveyorMod.renderConveyorSort()}</div>`;
      conveyorMod.initConveyorSort();

      // Set 60s duration so timer expiry completes briskly via clamped 50ms rAF ticks
      const durationSelect = document.getElementById('conveyor-duration-select') as unknown as HTMLSelectElement;
      durationSelect.value = '60';
      durationSelect.dispatchEvent(new Event('change', { bubbles: true }));

      // Score 1 correct card on Red so Red wins clearly
      const redCard = document.querySelector('#conveyor-cards-red [data-conveyor-card="true"]')!;
      redCard.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      const redCorrectBin = document.querySelector(
        `#conveyor-bins-red [data-conveyor-bin="true"][data-bin-id="${redCard.getAttribute('data-bin-id')}"]`
      )!;
      redCorrectBin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      expect(document.getElementById('conveyor-score-red')?.textContent).toBe('10');

      // Step 1,210 frames at 50ms each (= 60.5s) to exhaust the 60s timer (also exercises belt overflow "Terlewat")
      stepFrames(1210, 50);

      const victoryModal = document.getElementById('conveyor-victory-modal');
      expect(victoryModal?.classList.contains('hidden')).toBe(false);
      expect(document.getElementById('conveyor-victory-title')?.textContent).toContain('TIM MERAH MENANG');
      expect(document.getElementById('conveyor-victory-stats')?.textContent).toContain('10');
      expect(document.getElementById('conveyor-victory-review')?.textContent).toContain('Terlewat');
      expect(rafCallbacks.length).toBe(0);

      // Copy formative recap via clipboard API
      let copiedText = '';
      const writeTextMock = vi.fn(async (txt: string) => {
        copiedText = txt;
      });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      (document.getElementById('btn-conveyor-copy-recap') as HTMLButtonElement).click();
      await Promise.resolve();
      await Promise.resolve();

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(copiedText).toContain('REKAP FORMATIF: KONVEYOR PILAH KILAT');
      expect(copiedText).toContain('Tim Merah');
      expect(copiedText).toMatch(/\bmurid\b/i);
      expect(copiedText).not.toMatch(/\bsiswa\b/i);

      // Start fresh round via Play Again, then verify idempotent cleanupConveyorSort()
      (document.getElementById('btn-conveyor-play-again') as HTMLButtonElement).click();
      expect(victoryModal?.classList.contains('hidden')).toBe(true);
      expect(rafCallbacks.length).toBeGreaterThan(0);

      const cancelledBefore = cancelledRafIds.length;
      expect(() => conveyorMod.cleanupConveyorSort()).not.toThrow();
      expect(cancelledRafIds.length).toBeGreaterThan(cancelledBefore);
      expect(rafCallbacks.length).toBe(0);
      expect(document.querySelectorAll('[data-conveyor-card="true"]').length).toBe(0);

      // Idempotent second call
      expect(() => conveyorMod.cleanupConveyorSort()).not.toThrow();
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

    it('renders data-game-id="conveyor" card in Hub and updates locked-feature copy to >= 9 games', async () => {
      const gamesMod = await importJs('../public/static/js/pages/games.js');

      // Logged-out locked copy (count-resilient for future games)
      stateMod.state.user = null;
      const lockedHtml = gamesMod.renderGames({ tab: 'hub' });
      const gameCountMatch = lockedHtml.match(/(\d+)\s+game edukatif/);
      const permainanCountMatch = lockedHtml.match(/(\d+)\s+Permainan Edukasi/);
      expect(gameCountMatch).not.toBeNull();
      expect(permainanCountMatch).not.toBeNull();
      expect(Number(gameCountMatch![1])).toBeGreaterThanOrEqual(9);
      expect(Number(permainanCountMatch![1])).toBeGreaterThanOrEqual(9);
      expect(lockedHtml).not.toContain('8 game edukatif');
      expect(lockedHtml).not.toContain('8 Permainan Edukasi');

      // Logged-in Hub view
      stateMod.state.user = { id: 1, nama: 'Guru SD', role: 'guru' };
      const hubHtml = gamesMod.renderGames({ tab: 'hub' });
      expect(hubHtml).toContain('data-game-id="conveyor"');
      expect(hubHtml).toContain('Konveyor Pilah Kilat');
      expect(hubHtml).toContain('Drag & Sort Kartu Raksasa');
      const semuaMatch = hubHtml.match(/Semua \((\d+)\)/);
      expect(semuaMatch).not.toBeNull();
      expect(Number(semuaMatch![1])).toBeGreaterThanOrEqual(9);
      expect(hubHtml).toContain('from-lime-600 to-emerald-700');
      expect(hubHtml).toContain('border-lime-500/30');
      expect(hubHtml).toContain('fa-boxes-packing');
    });

    it('lazy-loads conveyor-sort.js via dynamic import() with zero top-level static imports', () => {
      const gamesSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games.js'), 'utf8');
      expect(gamesSrc).toContain("import('./games/conveyor-sort.js')");
      expect(gamesSrc).not.toMatch(/^\s*import\s+.*from\s+['"]\.\/games\/conveyor-(?:sort|bank)\.js['"]/m);
    });
  });
});
