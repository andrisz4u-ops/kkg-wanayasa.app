/**
 * conveyor-sort.js — Game #2: Konveyor Pilah Kilat (Bengkel Pilah Ceria 72" IFP)
 * Permainan multi-touch pilah kategori Kurikulum Merdeka SD (Fase A, B, C)
 * dirancang khusus untuk Interactive Flat Panel (IFP) 72 inci di ruang kelas:
 * 1. Dua Mode Bermain: Duel 2 Tim (Merah vs Biru) & Kolaborasi Kelas (1–3 Bintang).
 * 2. Ergonomi Layar Penuh Anti-Terpotong (min-h-0 flex-1): cocok 720p/768p hingga IFP 4K.
 * 3. Visual Bengkel Pilah Ceria (.arcade-stage-day): roda gigi SVG berputar sinkron arus sabuk,
 *    corong pemasuk kiri, lampu peringatan kanan, kartu stiker 3D tebal, dan keranjang berkarakter
 *    dengan tutup berengsel (.arcade-bin-lid) serta wajah ekspresif.
 * 4. True Multi-Touch Drag & Drop berbasis Map<pointerId, DragSession> simultan
 *    + Quick-Tap + Aksesibilitas Keyboard penuh + Read-Aloud Web Speech (id-ID / en-US).
 * 5. Mode Mudah vs HOTS, Info Kilat non-blocking, Paket AI Guru (localStorage maks 5 paket),
 *    Mode Jeda & Bahas Guru, Podium Juara TV, dan Salin Rekap Nilai Formatif.
 */

import { api } from '../../api.js';
import { sfx, launchConfetti } from './audio.js';
import {
  renderMascot,
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  cleanupArcadeFx
} from './arcade-fx.js';
import {
  CONVEYOR_SORT_BANK,
  getConveyorPacksByFase,
  getConveyorPack,
  sampleConveyorItem,
  normalizeConveyorPack
} from './conveyor-bank.js';

// ============================================================================
// KONFIGURASI STATIS (Hanya utilitas Tailwind standar + .arcade-* + style inline)
// ============================================================================

const AI_PACKS_STORAGE_KEY = 'kkg_conveyor_ai_packs';
const MAX_SAVED_AI_PACKS = 5;

const FASE_LABELS = {
  'fase-a': 'Fase A (Kelas 1–2 SD)',
  'fase-b': 'Fase B (Kelas 3–4 SD)',
  'fase-c': 'Fase C (Kelas 5–6 SD)'
};

const SPEED_CONFIG = {
  slow: {
    label: 'Santai',
    duelBeltSpeed: 52,
    coopBeltSpeed: 64,
    duelSpawnSec: 2.55,
    coopSpawnSec: 1.7,
    duelMaxItems: 5,
    coopMaxItems: 8
  },
  normal: {
    label: 'Normal',
    duelBeltSpeed: 80,
    coopBeltSpeed: 98,
    duelSpawnSec: 1.85,
    coopSpawnSec: 1.22,
    duelMaxItems: 6,
    coopMaxItems: 10
  },
  fast: {
    label: 'Kilat',
    duelBeltSpeed: 116,
    coopBeltSpeed: 138,
    duelSpawnSec: 1.32,
    coopSpawnSec: 0.88,
    duelMaxItems: 7,
    coopMaxItems: 12
  }
};

const SUBJECT_BADGE_CLASSES = {
  Matematika: 'bg-amber-100 text-amber-900 border-amber-300',
  IPAS: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  'Bahasa Indonesia': 'bg-sky-100 text-sky-900 border-sky-300',
  'Bahasa Inggris': 'bg-violet-100 text-violet-900 border-violet-300',
  'Pendidikan Pancasila': 'bg-rose-100 text-rose-900 border-rose-300'
};

// Peta warna statis lengkap untuk seluruh 6 warna keranjang berkarakter
const BIN_COLOR_CLASSES = {
  emerald: {
    surface: 'bg-gradient-to-b from-emerald-400 via-emerald-500 to-emerald-600 border-emerald-700 text-white',
    hover: 'ring-4 ring-emerald-200 scale-105 brightness-110 border-white',
    badge: 'bg-emerald-900 text-emerald-100 border-emerald-300',
    hintText: 'text-emerald-50',
    legend: 'bg-emerald-50 border-emerald-300 text-emerald-950',
    lidTop: '#6ee7b7',
    lidRim: '#059669',
    lidStroke: '#065f46',
    edgeShadow: '#047857',
    glow: '0 6px 0 #047857, 0 12px 22px rgba(5, 150, 105, 0.28), inset 0 2px 0 rgba(255, 255, 255, 0.35)'
  },
  sky: {
    surface: 'bg-gradient-to-b from-sky-400 via-sky-500 to-sky-600 border-sky-700 text-white',
    hover: 'ring-4 ring-sky-200 scale-105 brightness-110 border-white',
    badge: 'bg-sky-900 text-sky-100 border-sky-300',
    hintText: 'text-sky-50',
    legend: 'bg-sky-50 border-sky-300 text-sky-950',
    lidTop: '#7dd3fc',
    lidRim: '#0284c7',
    lidStroke: '#075985',
    edgeShadow: '#0369a1',
    glow: '0 6px 0 #0369a1, 0 12px 22px rgba(2, 132, 199, 0.28), inset 0 2px 0 rgba(255, 255, 255, 0.35)'
  },
  amber: {
    surface: 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 border-amber-700 text-slate-950',
    hover: 'ring-4 ring-yellow-200 scale-105 brightness-110 border-white',
    badge: 'bg-amber-900 text-amber-100 border-amber-300',
    hintText: 'text-amber-950',
    legend: 'bg-amber-50 border-amber-300 text-amber-950',
    lidTop: '#fde68a',
    lidRim: '#d97706',
    lidStroke: '#92400e',
    edgeShadow: '#b45309',
    glow: '0 6px 0 #b45309, 0 12px 22px rgba(217, 119, 6, 0.28), inset 0 2px 0 rgba(255, 255, 255, 0.48)'
  },
  rose: {
    surface: 'bg-gradient-to-b from-rose-400 via-rose-500 to-rose-600 border-rose-700 text-white',
    hover: 'ring-4 ring-rose-200 scale-105 brightness-110 border-white',
    badge: 'bg-rose-900 text-rose-100 border-rose-300',
    hintText: 'text-rose-50',
    legend: 'bg-rose-50 border-rose-300 text-rose-950',
    lidTop: '#fda4af',
    lidRim: '#e11d48',
    lidStroke: '#9f1239',
    edgeShadow: '#be123c',
    glow: '0 6px 0 #be123c, 0 12px 22px rgba(225, 29, 72, 0.28), inset 0 2px 0 rgba(255, 255, 255, 0.35)'
  },
  violet: {
    surface: 'bg-gradient-to-b from-violet-400 via-violet-500 to-violet-600 border-violet-700 text-white',
    hover: 'ring-4 ring-violet-200 scale-105 brightness-110 border-white',
    badge: 'bg-violet-900 text-violet-100 border-violet-300',
    hintText: 'text-violet-50',
    legend: 'bg-violet-50 border-violet-300 text-violet-950',
    lidTop: '#c4b5fd',
    lidRim: '#7c3aed',
    lidStroke: '#5b21b6',
    edgeShadow: '#6d28d9',
    glow: '0 6px 0 #6d28d9, 0 12px 22px rgba(124, 58, 237, 0.28), inset 0 2px 0 rgba(255, 255, 255, 0.35)'
  },
  teal: {
    surface: 'bg-gradient-to-b from-teal-400 via-teal-500 to-teal-600 border-teal-700 text-white',
    hover: 'ring-4 ring-teal-200 scale-105 brightness-110 border-white',
    badge: 'bg-teal-900 text-teal-100 border-teal-300',
    hintText: 'text-teal-50',
    legend: 'bg-teal-50 border-teal-300 text-teal-950',
    lidTop: '#5eead4',
    lidRim: '#0d9488',
    lidStroke: '#115e59',
    edgeShadow: '#0f766e',
    glow: '0 6px 0 #0f766e, 0 12px 22px rgba(13, 148, 136, 0.28), inset 0 2px 0 rgba(255, 255, 255, 0.35)'
  }
};

const BIN_GRID_COLS = {
  2: 'grid-cols-2',
  3: 'grid-cols-3'
};

// Ukuran kartu ringkas khusus Duel agar tidak bertumpuk, dan lebih besar di mode Kolaborasi
const CARD_SIZE_PRESETS_DUEL = {
  short: { width: 138, height: 64, textClass: 'text-sm sm:text-base font-black' },
  medium: { width: 164, height: 68, textClass: 'text-xs sm:text-sm font-black' },
  long: { width: 188, height: 72, textClass: 'text-xs font-black' }
};

const CARD_SIZE_PRESETS_COOP = {
  short: { width: 156, height: 74, textClass: 'text-base sm:text-lg font-black' },
  medium: { width: 188, height: 78, textClass: 'text-sm sm:text-base font-black' },
  long: { width: 214, height: 84, textClass: 'text-xs sm:text-sm font-black' }
};

const PILL_ACTIVE_MODE = 'bg-emerald-500 text-white border-emerald-700 shadow-sm';
const PILL_INACTIVE_MODE = 'bg-amber-50 text-slate-700 border-amber-200 hover:bg-amber-100';

const CARD_BASE_CLASSES = 'absolute left-0 top-0 select-none cursor-grab active:cursor-grabbing touch-none pointer-events-auto rounded-2xl border-2 px-2.5 py-1.5 flex items-center justify-center gap-2 bg-white text-slate-900 border-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 transition-shadow duration-150';
const CARD_SELECTED_CLASSES = 'ring-4 ring-amber-400 border-amber-500 shadow-2xl z-30';
const CARD_DRAGGING_CLASSES = 'ring-4 ring-emerald-400 border-emerald-500 shadow-2xl z-50 cursor-grabbing';

const CARD_RESTING_SHADOW = '0 5px 0 #cbd5e1, 0 8px 14px rgba(15, 23, 42, 0.22)';
const CARD_DRAGGING_SHADOW = '0 14px 28px rgba(15, 23, 42, 0.34), 0 4px 0 #10b981';

const DRAG_START_PX = 8;
const TAP_THRESHOLD_PX = 14;
const BIN_HIT_TOLERANCE_PX = 24;
const SINGLE_ROW_BELT_THRESHOLD_PX = 210;

// ============================================================================
// PENYIMPANAN PAKET AI (localStorage: kkg_conveyor_ai_packs, maks 5 paket)
// ============================================================================

function loadSavedAiPacks() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(AI_PACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = [];
    const seenIds = new Set();
    for (let i = 0; i < parsed.length && valid.length < MAX_SAVED_AI_PACKS; i++) {
      const normalized = normalizeConveyorPack(parsed[i], { isAI: true });
      if (normalized && !seenIds.has(normalized.id)) {
        seenIds.add(normalized.id);
        valid.push(normalized);
      }
    }
    return valid;
  } catch (_) {
    return [];
  }
}

function persistSavedAiPacks(packs) {
  try {
    if (typeof localStorage === 'undefined') return;
    const trimmed = Array.isArray(packs) ? packs.slice(0, MAX_SAVED_AI_PACKS) : [];
    localStorage.setItem(AI_PACKS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch (_) {}
}

// ============================================================================
// STATE & LIFECYCLE HANDLES
// ============================================================================

function getSafeInitialPack(fase) {
  const list = typeof getConveyorPacksByFase === 'function' ? getConveyorPacksByFase(fase) : [];
  if (Array.isArray(list) && list.length > 0) return list[0];
  if (Array.isArray(CONVEYOR_SORT_BANK) && CONVEYOR_SORT_BANK.length > 0) return CONVEYOR_SORT_BANK[0];
  return {
    id: 'fallback-conveyor-pack',
    fase: 'fase-a',
    subject: 'IPAS',
    title: 'Pilah Kategori Dasar',
    prompt: 'Seret kartu ke keranjang kategori yang tepat!',
    ruleHint: 'Bahas bersama murid ciri pembeda setiap keranjang kategori.',
    bins: [
      { id: 'bin-a', label: 'Kategori A', icon: '🟢', color: 'emerald', hint: 'Kelompok pertama' },
      { id: 'bin-b', label: 'Kategori B', icon: '🔵', color: 'sky', hint: 'Kelompok kedua' }
    ],
    items: [
      { label: 'Contoh A', binId: 'bin-a', icon: '📦', note: 'Termasuk Kategori A.' },
      { label: 'Contoh B', binId: 'bin-b', icon: '📦', note: 'Termasuk Kategori B.' }
    ]
  };
}

function createLaneState() {
  return {
    score: 0,
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    wrongCount: 0,
    missedCount: 0,
    sortedCount: 0,
    items: [],
    spawnAccumulator: 0,
    beltOffsetPx: 0,
    cogAngleDeg: 0,
    parityDeck: [],
    binCounts: {},
    selectedCardId: null,
    binHoverPointers: new Map(), // binId -> Set<pointerId>
    nextRowIdx: 0,
    infoToastTimerId: null
  };
}

const initialPack = getSafeInitialPack('fase-a');

const gameState = {
  mode: 'duel', // 'duel' | 'coop'
  fase: initialPack.fase || 'fase-a',
  packId: initialPack.id,
  difficulty: 'mudah', // 'mudah' | 'hots'
  speed: 'normal', // 'slow' | 'normal' | 'fast'
  duration: 90, // 60 | 90 | 120
  timeLeft: 90,
  phase: 'ready', // 'ready' | 'playing' | 'paused' | 'finished'
  isRunning: false,
  isPaused: false,
  isGeneratingAi: false,
  aiPausedGame: false,
  aiPacks: [],
  nextItemId: 1,
  coopStarsReached: 0,
  lanes: {
    red: createLaneState(),
    blue: createLaneState(),
    coop: createLaneState()
  },
  reviewLog: [] // [{ label, icon, chosenBinLabel, correctBinLabel, note, team, kind }]
};

let rafId = null;
let lastFrameTs = 0;
let conveyorAbortController = null;
let roundAbortController = null;
let aiRequestAbortController = null;
const dragSessions = new Map(); // pointerId -> DragSession
const _pendingTimeouts = new Set();
const _pendingFxTimeouts = new Set();
const _fxRafIds = new Set();

// ============================================================================
// UTILITAS AMAN (XSS Escape, Timer Terkelola, Bahasa Baca, Dimensi Sabuk)
// ============================================================================

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function scheduleTimeout(fn, delayMs) {
  const id = setTimeout(() => {
    _pendingTimeouts.delete(id);
    fn();
  }, delayMs);
  _pendingTimeouts.add(id);
  return id;
}

function cancelScheduledTimeout(id) {
  if (id !== null && id !== undefined) {
    clearTimeout(id);
    _pendingTimeouts.delete(id);
  }
}

function scheduleFxTimeout(fn, delayMs = 0) {
  const id = setTimeout(() => {
    _pendingFxTimeouts.delete(id);
    fn();
  }, delayMs);
  _pendingFxTimeouts.add(id);
  return id;
}

function clearPendingFxTimeouts() {
  for (const id of _pendingFxTimeouts) {
    clearTimeout(id);
  }
  _pendingFxTimeouts.clear();
}

function clearPendingTimeouts() {
  for (const id of _pendingTimeouts) {
    clearTimeout(id);
  }
  _pendingTimeouts.clear();
  clearPendingFxTimeouts();
}

function cancelFxRafs() {
  const cancelRaf = (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function')
    ? window.cancelAnimationFrame.bind(window)
    : (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null);
  for (const id of _fxRafIds) {
    if (cancelRaf) cancelRaf(id);
  }
  _fxRafIds.clear();
}

function runTrackedArcadeFx(fn) {
  const hasWinRaf = typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function';
  const origWinRaf = hasWinRaf ? window.requestAnimationFrame : null;
  const origSetTimeout = typeof globalThis.setTimeout === 'function' ? globalThis.setTimeout : null;

  const trackedRaf = hasWinRaf
    ? (cb) => {
      const id = origWinRaf.call(window, (ts) => {
        _fxRafIds.delete(id);
        const prev = window.requestAnimationFrame;
        window.requestAnimationFrame = trackedRaf;
        try {
          return cb(ts);
        } finally {
          window.requestAnimationFrame = prev;
        }
      });
      _fxRafIds.add(id);
      return id;
    }
    : null;

  const trackedSetTimeout = origSetTimeout
    ? (cb, delay, ...args) => {
      const id = origSetTimeout(() => {
        _pendingFxTimeouts.delete(id);
        if (typeof cb === 'function') cb(...args);
      }, delay);
      _pendingFxTimeouts.add(id);
      return id;
    }
    : null;

  if (hasWinRaf) window.requestAnimationFrame = trackedRaf;
  if (origSetTimeout) globalThis.setTimeout = trackedSetTimeout;
  try {
    return fn();
  } finally {
    if (hasWinRaf) window.requestAnimationFrame = origWinRaf;
    if (origSetTimeout) globalThis.setTimeout = origSetTimeout;
  }
}

function stopLoop() {
  if (rafId !== null) {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
  }
  cancelFxRafs();
  lastFrameTs = 0;
}

function getPackSpeechLang(pack) {
  const subject = String(pack?.subject || '').toLowerCase();
  return subject.includes('inggris') || subject.includes('english') ? 'en-US' : 'id-ID';
}

function getCurrentPack() {
  const aiMatch = Array.isArray(gameState.aiPacks)
    ? gameState.aiPacks.find((p) => p.id === gameState.packId)
    : null;
  if (aiMatch) return aiMatch;
  const resolved = typeof getConveyorPack === 'function' ? getConveyorPack(gameState.packId) : null;
  return resolved || getSafeInitialPack(gameState.fase);
}

function getActiveLaneKeys() {
  return gameState.mode === 'duel' ? ['red', 'blue'] : ['coop'];
}

function getLaneEl(laneKey) {
  return document.getElementById(`conveyor-lane-${laneKey}`);
}

function getBeltEl(laneKey) {
  return document.getElementById(`conveyor-belt-${laneKey}`);
}

function getCardsContainerEl(laneKey) {
  return document.getElementById(`conveyor-cards-${laneKey}`);
}

function getDragLayerEl(laneKey) {
  return document.getElementById(`conveyor-drag-layer-${laneKey}`);
}

function getBinsContainerEl(laneKey) {
  return document.getElementById(`conveyor-bins-${laneKey}`);
}

function getBeltSize(beltEl) {
  const fallbackW = gameState.mode === 'duel' ? 540 : 1120;
  const fallbackH = 250;
  const w = beltEl && beltEl.clientWidth > 80 ? beltEl.clientWidth : fallbackW;
  const h = beltEl && beltEl.clientHeight > 60 ? beltEl.clientHeight : fallbackH;
  return { width: w, height: h };
}

function getStarThresholds(durationSec) {
  const sec = Math.max(30, Number(durationSec) || 90);
  return {
    star1: Math.round(sec * 1.4),
    star2: Math.round(sec * 2.8),
    star3: Math.round(sec * 4.2)
  };
}

function formatTimer(secondsFloat) {
  const sec = Math.max(0, Math.ceil(secondsFloat));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getCardSizePreset(label) {
  const len = String(label || '').trim().length;
  const table = gameState.mode === 'duel' ? CARD_SIZE_PRESETS_DUEL : CARD_SIZE_PRESETS_COOP;
  if (len <= 10) return table.short;
  if (len <= 18) return table.medium;
  return table.long;
}

function getBinPalette(colorKey) {
  return BIN_COLOR_CLASSES[colorKey] || BIN_COLOR_CLASSES.emerald;
}

function getTeamLabel(laneKey) {
  if (laneKey === 'red') return 'Tim Merah';
  if (laneKey === 'blue') return 'Tim Biru';
  return 'Kelas';
}

function computeAccuracy(correct, wrong) {
  const total = correct + wrong;
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

function normalizePointerId(evt) {
  if (evt && evt.pointerId !== undefined && evt.pointerId !== null) {
    return evt.pointerId;
  }
  return 1;
}

// Deck seimbang berisi 3x salinan setiap keranjang agar distribusi kartu adil di kedua tim
function drawBalancedBinId(laneState, pack) {
  const bins = Array.isArray(pack.bins) && pack.bins.length > 0 ? pack.bins : [];
  if (bins.length === 0) return '';

  if (!laneState.parityDeck || laneState.parityDeck.length === 0) {
    const deck = [];
    for (let repeat = 0; repeat < 3; repeat++) {
      for (let i = 0; i < bins.length; i++) {
        deck.push(bins[i].id);
      }
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    for (let i = 2; i < deck.length; i++) {
      if (deck[i] === deck[i - 1] && deck[i] === deck[i - 2]) {
        const swapIdx = deck.findIndex((val, idx) => val !== deck[i] && idx > i);
        if (swapIdx !== -1) {
          const tmp = deck[i];
          deck[i] = deck[swapIdx];
          deck[swapIdx] = tmp;
        }
      }
    }
    laneState.parityDeck = deck;
  }
  return laneState.parityDeck.pop() || bins[0].id;
}

function sampleUniqueCardForLane(pack, laneState, preferredBinId) {
  const activeLabels = new Set(
    laneState.items.filter((it) => !it.sorted).map((it) => String(it.label).trim().toLowerCase())
  );
  let candidate = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const sampled = sampleConveyorItem(pack, preferredBinId);
    if (!sampled || !sampled.label) continue;
    candidate = sampled;
    if (!activeLabels.has(String(sampled.label).trim().toLowerCase())) {
      return sampled;
    }
  }
  if (candidate) return candidate;
  const fallbackBin = pack.bins?.[0]?.id || 'bin-a';
  return {
    label: 'Kartu Pilah',
    binId: preferredBinId || fallbackBin,
    icon: '📦',
    note: pack.ruleHint || '',
    packId: pack.id
  };
}

// ============================================================================
// CLEANUP LIFECYCLE (Reverse path: loop -> timer -> AI -> drag -> TTS -> FX -> DOM)
// ============================================================================

function clearAllDragSessions() {
  for (const [, session] of dragSessions.entries()) {
    if (session && session.item) {
      session.item.dragPointerId = null;
    }
  }
  dragSessions.clear();

  ['red', 'blue', 'coop'].forEach((laneKey) => {
    const lane = gameState.lanes[laneKey];
    if (lane && lane.binHoverPointers) {
      lane.binHoverPointers.clear();
    }
    const binsContainer = getBinsContainerEl(laneKey);
    if (binsContainer) {
      binsContainer.querySelectorAll('[data-conveyor-bin="true"]').forEach((binEl) => {
        applyBinVisualState(binEl, false);
      });
    }
  });
}

export function cleanupConveyorSort() {
  stopLoop();
  clearPendingTimeouts();
  clearAllDragSessions();

  if (aiRequestAbortController) {
    aiRequestAbortController.abort();
    aiRequestAbortController = null;
  }
  gameState.isGeneratingAi = false;
  gameState.aiPausedGame = false;

  try { sfx.stopSpeech(); } catch (_) {}
  cancelFxRafs();
  try { cleanupArcadeFx(document); } catch (_) {}

  if (roundAbortController) {
    roundAbortController.abort();
    roundAbortController = null;
  }
  if (conveyorAbortController) {
    conveyorAbortController.abort();
    conveyorAbortController = null;
  }

  ['red', 'blue', 'coop'].forEach((laneKey) => {
    const lane = gameState.lanes[laneKey];
    if (lane) {
      lane.items.forEach((item) => {
        if (item.el && item.el.parentNode) {
          item.el.remove();
        }
      });
      lane.items = [];
      lane.selectedCardId = null;
      lane.binHoverPointers.clear();
      lane.infoToastTimerId = null;
    }
    const laneEl = getLaneEl(laneKey);
    if (laneEl) {
      laneEl.querySelectorAll('[data-conveyor-card="true"], [data-conveyor-fx="true"]').forEach((n) => n.remove());
    }
  });

  gameState.isRunning = false;
  gameState.isPaused = false;
  gameState.phase = 'ready';
}

export const cleanup = cleanupConveyorSort;

// ============================================================================
// KOMPONEN SVG ILUSTRASI (Roda Gigi Berputar, Wajah Keranjang, Tutup Berengsel)
// ============================================================================

function buildCogwheelSvg(id, side) {
  const teeth = [];
  for (let i = 0; i < 8; i++) {
    const deg = i * 45;
    teeth.push(`<rect x="17" y="1" width="6" height="7" rx="2" fill="#f59e0b" stroke="#92400e" stroke-width="1.2" transform="rotate(${deg} 20 20)"/>`);
  }
  return `
    <svg
      id="${escapeHtml(id)}"
      data-cog-side="${escapeHtml(side)}"
      viewBox="0 0 40 40"
      width="32"
      height="32"
      class="pointer-events-none shrink-0 drop-shadow-sm"
      style="will-change: transform; transform-origin: 50% 50%;"
      aria-hidden="true"
    >
      ${teeth.join('')}
      <circle cx="20" cy="20" r="13" fill="#fbbf24" stroke="#92400e" stroke-width="2"/>
      <circle cx="20" cy="20" r="7.5" fill="#fef3c7" stroke="#b45309" stroke-width="1.6"/>
      <circle cx="20" cy="20" r="3.2" fill="#0f766e"/>
    </svg>
  `;
}

function buildBinFaceSvgInner(mood, isLightSurface) {
  const ink = isLightSurface ? '#1e293b' : '#ffffff';
  const cheek = isLightSurface ? '#f43f5e' : '#fecdd3';

  if (mood === 'hover') {
    // Mata lebar antusias + mulut :O siap menelan kartu
    return `
      <circle cx="20" cy="12" r="4.5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
      <circle cx="21" cy="12" r="2.2" fill="#0f172a"/>
      <circle cx="44" cy="12" r="4.5" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
      <circle cx="43" cy="12" r="2.2" fill="#0f172a"/>
      <ellipse cx="12" cy="17" rx="3.2" ry="2" fill="${cheek}" opacity="0.65"/>
      <ellipse cx="52" cy="17" rx="3.2" ry="2" fill="${cheek}" opacity="0.65"/>
      <ellipse cx="32" cy="21" rx="5.2" ry="5.5" fill="#0f172a" stroke="${ink}" stroke-width="1.5"/>
      <ellipse cx="32" cy="23.5" rx="2.6" ry="1.8" fill="#fb7185"/>
    `;
  }

  if (mood === 'happy') {
    // Mata ^_^ gembira + senyum chomp lebar
    return `
      <path d="M15 14 Q20 7 25 14" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M39 14 Q44 7 49 14" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>
      <ellipse cx="12" cy="17" rx="3.6" ry="2.2" fill="${cheek}" opacity="0.75"/>
      <ellipse cx="52" cy="17" rx="3.6" ry="2.2" fill="${cheek}" opacity="0.75"/>
      <path d="M22 17 Q32 28 42 17 Z" fill="#fef08a" stroke="#0f172a" stroke-width="1.6" stroke-linejoin="round"/>
    `;
  }

  if (mood === 'wrong') {
    // Mata >_< meringis ramah + mulut bergelombang
    return `
      <path d="M16 9 L23 13 L16 17" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M48 9 L41 13 L48 17" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M24 22 Q28 18 32 22 Q36 26 40 22" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round"/>
    `;
  }

  // Idle ceria ramah anak
  return `
    <circle cx="20" cy="12" r="3.4" fill="#0f172a"/>
    <circle cx="18.8" cy="10.8" r="1.3" fill="#ffffff"/>
    <circle cx="44" cy="12" r="3.4" fill="#0f172a"/>
    <circle cx="42.8" cy="10.8" r="1.3" fill="#ffffff"/>
    <ellipse cx="12" cy="16" rx="3" ry="1.8" fill="${cheek}" opacity="0.55"/>
    <ellipse cx="52" cy="16" rx="3" ry="1.8" fill="${cheek}" opacity="0.55"/>
    <path d="M25 18 Q32 24 39 18" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>
  `;
}

function setBinFaceMood(binEl, mood) {
  if (!binEl) return;
  const faceSvg = binEl.querySelector('[data-bin-face="true"]');
  if (!faceSvg) return;
  const colorKey = binEl.getAttribute('data-bin-color') || 'emerald';
  const isLightSurface = colorKey === 'amber';
  faceSvg.setAttribute('data-face-mood', mood);
  faceSvg.innerHTML = buildBinFaceSvgInner(mood, isLightSurface);
}

// ============================================================================
// RENDER MARKUP (Dropdown Paket, Keranjang Berkarakter, Kartu Stiker 3D, Jalur)
// ============================================================================

function buildPackOptionsHtml(fase, selectedPackId) {
  const builtinPacks = getConveyorPacksByFase(fase);
  const safeBuiltin = Array.isArray(builtinPacks) && builtinPacks.length > 0
    ? builtinPacks
    : [getSafeInitialPack(fase)];

  const builtinHtml = safeBuiltin.map((pack) => {
    const selected = pack.id === selectedPackId ? 'selected' : '';
    const binCount = Array.isArray(pack.bins) ? pack.bins.length : 2;
    const text = `[${pack.subject}] ${pack.title} (${binCount} Keranjang)`;
    return `<option value="${escapeHtml(pack.id)}" ${selected}>${escapeHtml(text)}</option>`;
  }).join('');

  const aiForFase = Array.isArray(gameState.aiPacks)
    ? gameState.aiPacks.filter((p) => p.fase === fase)
    : [];

  if (aiForFase.length === 0) {
    return builtinHtml;
  }

  const aiHtml = aiForFase.map((pack) => {
    const selected = pack.id === selectedPackId ? 'selected' : '';
    const binCount = Array.isArray(pack.bins) ? pack.bins.length : 2;
    const text = `✨ [${pack.subject}] ${pack.title} (${binCount} Keranjang)`;
    return `<option value="${escapeHtml(pack.id)}" ${selected}>${escapeHtml(text)}</option>`;
  }).join('');

  return `${builtinHtml}<optgroup label="✨ Paket AI Tersimpan">${aiHtml}</optgroup>`;
}

function getBinHintVisibilityClass(binCount) {
  if (gameState.difficulty === 'hots') return 'hidden';
  if (gameState.mode === 'duel' && binCount >= 3) return 'hidden xl:block';
  return 'block';
}

function buildBinButtonMarkup(bin, laneKey, count, totalBins) {
  const palette = getBinPalette(bin.color);
  const safeLabel = escapeHtml(bin.label);
  const safeHint = escapeHtml(bin.hint || '');
  const safeIcon = escapeHtml(bin.icon || '🧺');
  const safeBinId = escapeHtml(bin.id);
  const safeLane = escapeHtml(laneKey);
  const safeCount = Number(count) || 0;
  const isLightSurface = bin.color === 'amber';
  const hintVisCls = getBinHintVisibilityClass(totalBins);

  return `
    <button
      type="button"
      role="button"
      tabindex="0"
      data-keyboard-handled="true"
      data-conveyor-bin="true"
      data-bin-id="${safeBinId}"
      data-bin-color="${escapeHtml(bin.color || 'emerald')}"
      data-lane="${safeLane}"
      data-drop-hover="false"
      aria-label="Keranjang ${safeLabel}${safeHint ? ' — ' + safeHint : ''}"
      class="relative flex flex-col items-center justify-between w-full h-full min-h-0 rounded-2xl border-2 px-2 py-2 sm:px-3 sm:py-2.5 text-center select-none cursor-pointer touch-none transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${palette.surface}"
      style="min-height: 112px; box-shadow: ${palette.glow}; touch-action: none;"
    >
      <!-- Tutup keranjang berengsel SVG (membuka miring otomatis saat data-drop-hover="true") -->
      <span class="arcade-bin-lid pointer-events-none block w-full shrink-0 -mt-1">
        <svg viewBox="0 0 160 18" class="w-full h-3.5 sm:h-4 block overflow-visible" preserveAspectRatio="none" aria-hidden="true">
          <rect x="54" y="0" width="52" height="5" rx="2.5" fill="${palette.lidRim}" stroke="${palette.lidStroke}" stroke-width="1.4"/>
          <rect x="4" y="4" width="152" height="12" rx="6" fill="${palette.lidTop}" stroke="${palette.lidStroke}" stroke-width="1.8"/>
          <line x1="16" y1="8.5" x2="144" y2="8.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
          <circle cx="14" cy="10" r="2.2" fill="${palette.lidStroke}"/>
        </svg>
      </span>

      <!-- Karakter wajah keranjang + Ikon + Label tegas -->
      <span class="pointer-events-none flex flex-col items-center justify-center gap-0.5 my-auto w-full min-w-0">
        <span class="flex items-center justify-center gap-1.5">
          <span class="text-2xl sm:text-4xl leading-none drop-shadow-sm" aria-hidden="true">${safeIcon}</span>
          <svg
            data-bin-face="true"
            data-face-mood="idle"
            viewBox="0 0 64 28"
            class="w-12 h-6 sm:w-14 sm:h-7 shrink-0"
            aria-hidden="true"
          >
            ${buildBinFaceSvgInner('idle', isLightSurface)}
          </svg>
        </span>

        <span class="arcade-display text-xs sm:text-base lg:text-lg font-black uppercase tracking-tight leading-tight drop-shadow-sm truncate max-w-full px-1">
          ${safeLabel}
        </span>

        ${safeHint
          ? `<span data-bin-hint="true" class="${hintVisCls} text-xs font-semibold leading-snug line-clamp-2 opacity-95 ${palette.hintText}">${safeHint}</span>`
          : ''}
      </span>

      <!-- Badge jumlah kartu berhasil dipilah -->
      <span
        data-bin-count-badge="${safeBinId}"
        class="pointer-events-none inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full border shrink-0 ${palette.badge}"
      >
        ✓ <span data-bin-count-value="true" class="tabular-nums">${safeCount}</span> kartu
      </span>
    </button>
  `;
}

function buildBinsGridMarkup(pack, laneKey) {
  const bins = Array.isArray(pack.bins) ? pack.bins : [];
  const laneState = gameState.lanes[laneKey];
  const gridCols = BIN_GRID_COLS[bins.length] || 'grid-cols-2';
  const binButtons = bins.map((bin) => {
    const count = laneState?.binCounts?.[bin.id] || 0;
    return buildBinButtonMarkup(bin, laneKey, count, bins.length);
  }).join('');

  return `
    <div class="grid ${gridCols} gap-2 sm:gap-3 w-full h-full min-h-0">
      ${binButtons}
    </div>
  `;
}

function buildCardInnerMarkup(item) {
  const preset = getCardSizePreset(item.label);
  const safeLabel = escapeHtml(item.label);
  const safeIcon = escapeHtml(item.icon || '📦');

  return `
    <span class="pointer-events-none flex items-center justify-start gap-2 w-full h-full">
      <span
        class="flex items-center justify-center rounded-xl bg-amber-50 border border-amber-200 text-xl sm:text-2xl leading-none shrink-0 shadow-inner"
        style="width: 38px; height: 38px;"
        aria-hidden="true"
      >${safeIcon}</span>
      <span class="arcade-display ${preset.textClass} leading-tight text-left text-slate-900 tracking-tight break-words min-w-0 flex-1">
        ${safeLabel}
      </span>
    </span>
  `;
}

function renderLaneMarkup(laneKey, pack) {
  const isRed = laneKey === 'red';
  const isBlue = laneKey === 'blue';
  const laneAccent = isRed
    ? 'border-r-2 border-amber-200 bg-rose-50/60'
    : (isBlue ? 'bg-sky-50/60' : 'bg-emerald-50/40');
  const badgeText = isRed
    ? '🔴 Mesin Tim Merah'
    : (isBlue ? '🔵 Mesin Tim Biru' : '🤝 Mega-Konveyor Kelas — 2–4 Murid Pilah Bersama!');
  const badgeColor = isRed
    ? 'text-rose-800 bg-rose-100 border-rose-300'
    : (isBlue ? 'text-blue-800 bg-blue-100 border-blue-300' : 'text-emerald-900 bg-emerald-100 border-emerald-300');

  return `
    <div
      id="conveyor-lane-${laneKey}"
      data-lane="${laneKey}"
      class="relative flex flex-col w-full h-full min-h-0 overflow-hidden p-2 sm:p-3 gap-2 ${laneAccent}"
      style="touch-action: none;"
    >
      <!-- ZONA TENGAH: MESIN SABUK KONVEYOR BENGKEL CERIA -->
      <div
        id="conveyor-belt-${laneKey}"
        data-lane="${laneKey}"
        data-conveyor-belt="true"
        class="relative w-full min-h-0 rounded-2xl border-2 border-teal-700 overflow-hidden shadow-md flex flex-col justify-between"
        style="flex: 11 1 0%; min-height: 146px; background: linear-gradient(180deg, #1e293b 0%, #334155 50%, #1e293b 100%); box-shadow: inset 0 4px 14px rgba(15, 23, 42, 0.45), 0 4px 0 #0f766e; touch-action: none;"
      >
        <!-- Pola garis sabuk karet bergerak sinkron RAF -->
        <div
          id="conveyor-belt-stripes-${laneKey}"
          class="pointer-events-none absolute inset-0 opacity-40"
          style="background-image: repeating-linear-gradient(115deg, rgba(226, 232, 240, 0.25) 0px, rgba(226, 232, 240, 0.25) 16px, rgba(15, 23, 42, 0.2) 16px, rgba(15, 23, 42, 0.2) 48px); background-size: 96px 100%;"
        ></div>

        <!-- Rel atas bingkai kayu-teal bengkel + lampu peringatan kanan -->
        <div
          class="pointer-events-none relative z-10 w-full border-b-2 border-amber-700 flex items-center justify-between px-3 py-0.5 shrink-0"
          style="background: linear-gradient(180deg, #fbbf24 0%, #d97706 100%);"
        >
          <span class="text-xs font-black tracking-widest text-amber-950 uppercase truncate">
            ⚙ ARUS KONVEYOR ▶ ▶
          </span>
          <span
            id="conveyor-caution-lamp-${laneKey}"
            class="inline-flex items-center gap-1 text-xs font-black px-2 py-0.5 rounded-full bg-amber-950 text-amber-200 border border-amber-300 shrink-0"
          >
            <span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
            UJUNG SABUK
          </span>
        </div>

        <!-- Corong pemasuk kartu kartun (kiri) + Roda Gigi Kiri berputar -->
        <div
          class="pointer-events-none absolute left-0 z-10 flex flex-col items-center justify-between py-2 px-0.5"
          style="top: 26px; bottom: 20px; width: 38px; background: linear-gradient(90deg, #0f766e 0%, #14b8a6 72%, rgba(20, 184, 166, 0) 100%); border-right: 2px dashed rgba(254, 240, 138, 0.55);"
        >
          <span class="text-xs font-black text-amber-200 drop-shadow" aria-hidden="true">📥</span>
          ${buildCogwheelSvg(`conveyor-cog-left-${laneKey}`, 'left')}
          <span class="w-2 h-2 rounded-full bg-amber-300 border border-amber-800"></span>
        </div>

        <!-- Zona ujung kanan + Roda Gigi Kanan berputar -->
        <div
          class="pointer-events-none absolute right-0 z-10 flex flex-col items-center justify-between py-2 px-0.5"
          style="top: 26px; bottom: 20px; width: 42px; background: linear-gradient(270deg, rgba(245, 158, 11, 0.45) 0%, rgba(245, 158, 11, 0.14) 70%, rgba(245, 158, 11, 0) 100%); border-left: 2px dashed rgba(251, 191, 36, 0.55);"
        >
          <span class="w-3 h-3 rounded-full bg-amber-400 border-2 border-white shadow animate-pulse" aria-hidden="true"></span>
          ${buildCogwheelSvg(`conveyor-cog-right-${laneKey}`, 'right')}
          <span class="text-xs font-black text-amber-200" aria-hidden="true">⚠</span>
        </div>

        <!-- Baris indikator jalur, petunjuk Quick-Tap & Info Kilat non-blocking -->
        <div class="pointer-events-none relative z-20 flex items-center justify-between gap-2 px-10 pt-1 shrink-0">
          <span class="text-xs font-black uppercase tracking-wide px-2.5 py-0.5 rounded-full border shadow-sm truncate ${badgeColor}">
            ${badgeText}
          </span>
          <span
            id="conveyor-selected-hint-${laneKey}"
            class="hidden text-xs font-black px-2.5 py-0.5 rounded-full bg-amber-300 text-slate-950 border border-amber-600 shadow-sm truncate max-w-xs"
          >
            Sentuh keranjang tujuan di bawah!
          </span>
        </div>

        <!-- Micro-toast Info Kilat (menampilkan item.note secara non-blocking saat dipilah) -->
        <div
          id="conveyor-info-toast-${laneKey}"
          class="pointer-events-none hidden absolute left-10 right-10 bottom-5 z-30 justify-center"
        >
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border-2 border-amber-400 text-slate-900 text-xs font-bold shadow-md max-w-full truncate">
            <span>💡</span>
            <span data-info-toast-text="true" class="truncate"></span>
          </div>
        </div>

        <!-- Wadah kartu yang sedang melaju di atas sabuk -->
        <div
          id="conveyor-cards-${laneKey}"
          data-lane="${laneKey}"
          class="absolute inset-0 z-20 overflow-hidden pointer-events-none"
        ></div>

        <!-- Rel bawah bingkai kayu-teal bengkel -->
        <div
          class="pointer-events-none relative z-10 h-3.5 w-full border-t-2 border-amber-700 flex items-center justify-around px-8 shrink-0"
          style="background: linear-gradient(180deg, #d97706 0%, #92400e 100%);"
        >
          <span class="w-1.5 h-1.5 rounded-full bg-amber-200"></span>
          <span class="w-1.5 h-1.5 rounded-full bg-amber-200"></span>
          <span class="w-1.5 h-1.5 rounded-full bg-amber-200"></span>
          <span class="w-1.5 h-1.5 rounded-full bg-amber-200"></span>
        </div>
      </div>

      <!-- ZONA BAWAH: 2–3 KERANJANG BERKARAKTER RAMAH JANGKAUAN MURID SD -->
      <div
        id="conveyor-bins-${laneKey}"
        data-lane="${laneKey}"
        class="relative w-full min-h-0 z-20"
        style="flex: 10 1 0%; min-height: 116px; touch-action: none;"
      >
        ${buildBinsGridMarkup(pack, laneKey)}
      </div>

      <!-- Layer overlay khusus kartu yang sedang diseret melintasi sabuk -> keranjang -->
      <div
        id="conveyor-drag-layer-${laneKey}"
        data-lane="${laneKey}"
        class="pointer-events-none absolute inset-0 z-40 overflow-visible"
      ></div>
    </div>
  `;
}

// ============================================================================
// RENDER UTAMA (Stage Siang Bengkel Pilah Ceria — Anti-Terpotong 720p/768p/IFP)
// ============================================================================

export function renderConveyorSort() {
  gameState.aiPacks = loadSavedAiPacks();
  const pack = getCurrentPack();
  const subjectCls = SUBJECT_BADGE_CLASSES[pack.subject] || 'bg-emerald-100 text-emerald-900 border-emerald-300';
  const isDuel = gameState.mode === 'duel';
  const thresholds = getStarThresholds(gameState.duration);

  return `
    <div
      id="conveyor-sort-root"
      data-mode="${escapeHtml(gameState.mode)}"
      data-fase="${escapeHtml(gameState.fase)}"
      data-pack-id="${escapeHtml(pack.id)}"
      data-difficulty="${escapeHtml(gameState.difficulty)}"
      class="arcade-stage-day flex flex-col w-full h-full min-h-0 text-slate-900 select-none overflow-hidden relative font-sans"
    >
      <!-- 1. TOP TOOLBAR GURU (Ringkas, cerah, kontras tinggi) -->
      <div class="bg-white/95 px-3 sm:px-4 py-1.5 border-b-2 border-amber-200 shadow-sm flex flex-wrap items-center justify-between gap-2 shrink-0 z-30">
        <!-- Kiri: Lencana Bengkel + Toggle Mode -->
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span
            class="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center text-white text-base shadow-sm border border-emerald-700 shrink-0"
            aria-hidden="true"
          >
            📦
          </span>

          <div class="inline-flex items-center rounded-xl bg-amber-50 p-0.5 border border-amber-300" role="group" aria-label="Pilih Mode Permainan">
            <button
              type="button"
              id="btn-conveyor-mode-duel"
              data-mode="duel"
              class="arcade-display px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${isDuel ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}"
            >
              ⚔️ Duel 2 Tim
            </button>
            <button
              type="button"
              id="btn-conveyor-mode-coop"
              data-mode="coop"
              class="arcade-display px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${!isDuel ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}"
            >
              🤝 Kolaborasi Kelas
            </button>
          </div>
        </div>

        <!-- Kanan: Selector Fase, Topik, Mudah/HOTS, Kecepatan, Durasi, AI & Aksi Guru -->
        <div class="flex flex-wrap items-center gap-1.5">
          <select
            id="conveyor-fase-select"
            aria-label="Pilih Fase Belajar"
            class="bg-amber-50 hover:bg-amber-100 text-slate-900 text-xs px-2 py-1.5 rounded-xl border border-amber-300 font-bold cursor-pointer"
          >
            <option value="fase-a" ${gameState.fase === 'fase-a' ? 'selected' : ''}>Fase A (Kls 1–2)</option>
            <option value="fase-b" ${gameState.fase === 'fase-b' ? 'selected' : ''}>Fase B (Kls 3–4)</option>
            <option value="fase-c" ${gameState.fase === 'fase-c' ? 'selected' : ''}>Fase C (Kls 5–6)</option>
          </select>

          <select
            id="conveyor-pack-select"
            aria-label="Pilih Topik Pilah"
            class="bg-amber-50 hover:bg-amber-100 text-slate-900 text-xs px-2 py-1.5 rounded-xl border border-amber-300 font-bold cursor-pointer max-w-xs"
          >
            ${buildPackOptionsHtml(gameState.fase, pack.id)}
          </select>

          <select
            id="conveyor-diff-select"
            aria-label="Pilih Tingkat Tantangan"
            class="bg-sky-50 hover:bg-sky-100 text-sky-950 text-xs px-2 py-1.5 rounded-xl border border-sky-300 font-bold cursor-pointer"
            title="Mudah menampilkan petunjuk keranjang; HOTS menyembunyikan petunjuk agar murid menganalisis konsep sendiri"
          >
            <option value="mudah" ${gameState.difficulty === 'mudah' ? 'selected' : ''}>🌟 Mudah</option>
            <option value="hots" ${gameState.difficulty === 'hots' ? 'selected' : ''}>🧠 HOTS</option>
          </select>

          <select
            id="conveyor-speed-select"
            aria-label="Pilih Kecepatan Konveyor"
            class="bg-amber-50 hover:bg-amber-100 text-slate-900 text-xs px-2 py-1.5 rounded-xl border border-amber-300 font-bold cursor-pointer"
          >
            <option value="slow" ${gameState.speed === 'slow' ? 'selected' : ''}>🐢 Santai</option>
            <option value="normal" ${gameState.speed === 'normal' ? 'selected' : ''}>🚀 Normal</option>
            <option value="fast" ${gameState.speed === 'fast' ? 'selected' : ''}>⚡ Kilat</option>
          </select>

          <select
            id="conveyor-duration-select"
            aria-label="Pilih Durasi Ronde"
            class="bg-amber-50 hover:bg-amber-100 text-slate-900 text-xs px-2 py-1.5 rounded-xl border border-amber-300 font-bold cursor-pointer"
          >
            <option value="60" ${gameState.duration === 60 ? 'selected' : ''}>⏱️ 60 dtk</option>
            <option value="90" ${gameState.duration === 90 ? 'selected' : ''}>⏱️ 90 dtk</option>
            <option value="120" ${gameState.duration === 120 ? 'selected' : ''}>⏱️ 120 dtk</option>
          </select>

          <button
            type="button"
            id="btn-conveyor-ai-open"
            class="arcade-display px-2.5 py-1.5 rounded-xl text-xs font-black text-white bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:brightness-110 border border-violet-700 shadow-sm transition-all active:scale-95 flex items-center gap-1 cursor-pointer"
            title="Buat Paket Pilah Baru dengan Bantuan AI"
          >
            <span>✨</span> <span class="hidden sm:inline">Buat Paket AI</span>
          </button>

          <button
            type="button"
            id="btn-conveyor-pause"
            class="arcade-display px-2.5 py-1.5 rounded-xl text-xs font-black text-amber-950 bg-amber-200 hover:bg-amber-300 border border-amber-400 transition-all flex items-center gap-1.5 cursor-pointer"
            title="Jeda dan Bahas Bersama Guru"
          >
            <i class="fas fa-pause"></i> <span class="hidden md:inline">Jeda &amp; Bahas</span>
          </button>

          <button
            type="button"
            id="btn-conveyor-start"
            class="arcade-display px-3 py-1.5 rounded-xl text-xs font-black text-white bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 border border-emerald-700 shadow-sm transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            title="Mulai atau Ulangi Ronde"
          >
            <i class="fas fa-rotate-right"></i> <span>Mulai / Ulang</span>
          </button>
        </div>
      </div>

      <!-- 2. MISSION PROMPT BANNER & READ-ONLY HUD -->
      <div class="bg-white/85 px-3 sm:px-5 py-1.5 border-b-2 border-teal-200 shrink-0 z-20 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <span
              id="conveyor-subject-badge"
              class="arcade-pill text-xs font-black px-2.5 py-0.5 rounded-full border uppercase tracking-wider shrink-0 ${subjectCls}"
            >
              ${escapeHtml(pack.subject)}
            </span>

            <h3
              id="conveyor-prompt-text"
              class="arcade-display font-black text-slate-900 tracking-tight leading-tight truncate sm:whitespace-normal"
              style="font-size: clamp(0.95rem, 2vw, 1.5rem);"
            >
              🎯 ${escapeHtml(pack.prompt)}
            </h3>

            <button
              type="button"
              id="btn-conveyor-speak-prompt"
              class="arcade-speak-btn shrink-0"
              style="width: 34px; height: 34px;"
              aria-label="Bacakan misi pilah"
              title="Bacakan misi pilah dengan suara"
            >
              <span aria-hidden="true" class="text-sm">🔊</span>
            </button>
          </div>

          <div
            id="conveyor-timer-pill"
            class="flex items-center gap-2 px-3 py-0.5 rounded-2xl bg-amber-50 border-2 border-amber-300 shadow-sm shrink-0"
          >
            <span class="text-sm">⏱️</span>
            <span id="conveyor-timer-display" class="arcade-display text-lg sm:text-2xl font-black tabular-nums text-amber-900">
              ${formatTimer(gameState.timeLeft)}
            </span>
          </div>
        </div>

        <!-- Baris Skor HUD: Mode Duel 2 Tim -->
        <div id="conveyor-hud-duel" class="${isDuel ? 'grid' : 'hidden'} grid-cols-1 sm:grid-cols-3 items-center gap-2">
          <!-- Tim Merah -->
          <div class="flex items-center justify-between sm:justify-start gap-2.5 px-3 py-1 rounded-xl bg-rose-50 border-2 border-rose-300 shadow-sm">
            <span class="arcade-display text-xs sm:text-sm font-black text-rose-700 flex items-center gap-1.5">
              <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
              TIM MERAH
            </span>
            <span id="conveyor-score-red" class="arcade-display text-xl sm:text-2xl font-black tabular-nums text-slate-900">0</span>
            <span id="conveyor-combo-red" class="hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow-sm">
              ×2
            </span>
          </div>

          <!-- Progress Waktu Tengah -->
          <div class="hidden sm:flex flex-col justify-center px-2">
            <div class="w-full h-3 rounded-full bg-slate-200 border border-slate-300 overflow-hidden shadow-inner">
              <div
                id="conveyor-timer-bar-duel"
                class="h-full bg-gradient-to-r from-emerald-400 via-teal-400 to-amber-400 transition-all duration-200"
                style="width: 100%;"
              ></div>
            </div>
          </div>

          <!-- Tim Biru -->
          <div class="flex items-center justify-between sm:justify-end gap-2.5 px-3 py-1 rounded-xl bg-sky-50 border-2 border-sky-300 shadow-sm">
            <span id="conveyor-combo-blue" class="hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow-sm">
              ×2
            </span>
            <span id="conveyor-score-blue" class="arcade-display text-xl sm:text-2xl font-black tabular-nums text-slate-900">0</span>
            <span class="arcade-display text-xs sm:text-sm font-black text-blue-700 flex items-center gap-1.5">
              TIM BIRU
              <span class="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse"></span>
            </span>
          </div>
        </div>

        <!-- Baris Skor HUD: Mode Kolaborasi Kelas -->
        <div id="conveyor-hud-coop" class="${!isDuel ? 'flex' : 'hidden'} flex-wrap items-center justify-between gap-3 px-3 py-1 rounded-xl bg-emerald-50 border-2 border-emerald-300 shadow-sm">
          <div class="flex items-center gap-2.5">
            <span class="arcade-display text-xs sm:text-sm font-black text-emerald-800 uppercase tracking-wide">
              🤝 SKOR KELAS
            </span>
            <span id="conveyor-score-coop" class="arcade-display text-xl sm:text-2xl font-black tabular-nums text-slate-900">0</span>
            <span id="conveyor-combo-coop" class="hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
              ×2
            </span>
          </div>

          <!-- Target 1 / 2 / 3 Bintang -->
          <div class="flex-1 max-w-xl flex items-center gap-2.5" style="min-width: 180px;">
            <div class="flex-1 h-3.5 rounded-full bg-white border border-emerald-300 overflow-hidden relative shadow-inner">
              <div
                id="conveyor-star-progress-bar"
                class="h-full bg-gradient-to-r from-emerald-400 via-lime-400 to-amber-400 transition-all duration-300"
                style="width: 0%;"
              ></div>
            </div>
            <div class="flex items-center gap-1 text-base sm:text-lg shrink-0" aria-label="Bintang Kelas">
              <span id="conveyor-star-1" class="opacity-30 transition-all duration-300" title="1 Bintang (${thresholds.star1} poin)">⭐</span>
              <span id="conveyor-star-2" class="opacity-30 transition-all duration-300" title="2 Bintang (${thresholds.star2} poin)">⭐</span>
              <span id="conveyor-star-3" class="opacity-30 transition-all duration-300" title="3 Bintang (${thresholds.star3} poin)">⭐</span>
            </div>
          </div>

          <div id="conveyor-star-goal-text" class="text-xs font-bold text-emerald-900 shrink-0">
            Target 3⭐: ${thresholds.star3} poin
          </div>
        </div>
      </div>

      <!-- 3. INTERACTIVE ARENA (P0 FIX: min-h-0 flex-1 agar keranjang bawah tak pernah terpotong di 720p/768p) -->
      <div
        id="conveyor-arena-wrapper"
        class="flex-1 min-h-0 w-full relative overflow-hidden select-none"
        style="touch-action: none; user-select: none; -webkit-user-select: none;"
      >
        <!-- Stage A: Mode Duel 2 Tim (Kiri Merah vs Kanan Biru) -->
        <div
          id="conveyor-duel-stage"
          class="${isDuel ? 'grid' : 'hidden'} grid-cols-1 md:grid-cols-2 w-full h-full min-h-0 relative z-10"
        >
          ${renderLaneMarkup('red', pack)}
          ${renderLaneMarkup('blue', pack)}
        </div>

        <!-- Stage B: Mode Kolaborasi Kelas (Full 16:9 Mega-Konveyor) -->
        <div
          id="conveyor-coop-stage"
          class="${!isDuel ? 'block' : 'hidden'} w-full h-full min-h-0 relative z-10"
        >
          ${renderLaneMarkup('coop', pack)}
        </div>
      </div>

      <!-- 4. MODAL JEDA & BAHAS GURU (Cerah, Kontras Tinggi, Terbaca 7 Meter di IFP) -->
      <div
        id="conveyor-pause-modal"
        class="hidden absolute inset-0 bg-slate-950/65 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="conveyor-pause-title"
      >
        <div
          class="arcade-card bg-white border-4 border-amber-300 rounded-3xl p-5 sm:p-7 max-w-2xl w-full shadow-2xl arcade-pop space-y-4 overflow-y-auto text-slate-900"
          style="max-height: 92%;"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              ${renderMascot('idle', { theme: 'kancil', size: 54 })}
              <div class="min-w-0">
                <span class="arcade-pill bg-amber-100 text-amber-900 border border-amber-300 uppercase tracking-wider mb-1">
                  Jeda Belajar Kelas
                </span>
                <h3 id="conveyor-pause-title" class="arcade-display text-xl sm:text-2xl font-black text-slate-900 leading-tight">
                  Mode Jeda &amp; Bahas Guru
                </h3>
                <p id="conveyor-pause-prompt" class="text-xs sm:text-sm font-bold text-teal-800 mt-0.5">
                  🎯 ${escapeHtml(pack.prompt)}
                </p>
              </div>
            </div>

            <button
              type="button"
              id="btn-conveyor-pause-speak"
              class="arcade-speak-btn shrink-0"
              aria-label="Bacakan aturan pembahasan"
              title="Bacakan aturan pembahasan"
            >
              <span aria-hidden="true" class="text-lg">🔊</span>
            </button>
          </div>

          <!-- Aturan / Konsep Kunci -->
          <div class="bg-amber-50 p-4 rounded-2xl border-2 border-amber-200 space-y-1.5">
            <div class="text-xs font-black text-amber-800 uppercase tracking-widest">
              💡 Aturan &amp; Pembahasan Konsep
            </div>
            <p id="conveyor-pause-rule-hint" class="text-sm sm:text-base font-bold text-slate-800 leading-relaxed">
              ${escapeHtml(pack.ruleHint)}
            </p>
          </div>

          <!-- Legenda Keranjang Kategori -->
          <div class="bg-emerald-50/70 p-3.5 rounded-2xl border-2 border-emerald-200 space-y-2">
            <div class="text-xs font-black text-emerald-800 uppercase tracking-widest">
              🧺 Panduan Keranjang Pilah
            </div>
            <div id="conveyor-pause-bin-legend" class="grid grid-cols-1 sm:grid-cols-2 gap-2"></div>
          </div>

          <!-- Catatan Diskusi Kelas (Salah Pilah & Terlewat) -->
          <div class="bg-rose-50/70 p-3.5 rounded-2xl border-2 border-rose-200 space-y-2">
            <div class="text-xs font-black text-rose-800 uppercase tracking-widest">
              🔍 Catatan Diskusi Kelas (Salah Pilah &amp; Terlewat)
            </div>
            <div id="conveyor-pause-review-list" class="text-xs sm:text-sm text-slate-700">
              Belum ada kesalahan pilah — murid sudah sangat teliti!
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              id="btn-conveyor-resume"
              class="arcade-btn arcade-btn-emerald w-full text-sm sm:text-base"
            >
              ▶️ Lanjutkan Permainan
            </button>
            <button
              type="button"
              id="btn-conveyor-pause-restart"
              class="arcade-btn arcade-btn-white w-full text-sm sm:text-base"
            >
              🔄 Mulai Ulang Ronde
            </button>
          </div>
        </div>
      </div>

      <!-- 5. MODAL REKAP AKHIR & PODIUM JUARA (Diisi oleh renderVictoryPodium) -->
      <div
        id="conveyor-victory-modal"
        class="hidden absolute inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="conveyor-victory-title"
      >
        <div id="conveyor-victory-content" class="w-full max-w-3xl my-auto">
          <div class="arcade-card bg-white p-6 text-center space-y-3">
            <h2 id="conveyor-victory-title" class="arcade-display text-2xl font-black text-slate-900">RONDE SELESAI!</h2>
            <p id="conveyor-victory-subtitle" class="text-sm text-slate-600">Luar biasa! Murid telah menyelesaikan misi pilah kategori.</p>
            <div id="conveyor-victory-stats"></div>
            <div id="conveyor-victory-review"></div>
            <div class="flex flex-wrap justify-center gap-3 pt-2">
              <button type="button" id="btn-conveyor-play-again" class="arcade-btn arcade-btn-emerald">🔄 Mainkan Ronde Baru</button>
              <button type="button" id="btn-conveyor-copy-recap" class="arcade-btn arcade-btn-amber">📋 Salin Rekap Nilai Formatif</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 6. MODAL BUAT PAKET AI GURU (POST /api/games/conveyor/generate + localStorage) -->
      <div
        id="conveyor-ai-modal"
        class="hidden absolute inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="conveyor-ai-title"
      >
        <div
          class="arcade-card bg-white border-4 border-violet-300 rounded-3xl p-5 sm:p-6 max-w-xl w-full shadow-2xl arcade-pop space-y-4 overflow-y-auto text-slate-900"
          style="max-height: 92%;"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white text-2xl flex items-center justify-center shadow-sm shrink-0">
                ✨
              </span>
              <div>
                <h3 id="conveyor-ai-title" class="arcade-display text-lg sm:text-2xl font-black text-slate-900 leading-tight">
                  Buat Paket Pilah AI
                </h3>
                <p class="text-xs font-semibold text-slate-600">
                  Hasilkan paket 2 atau 3 keranjang sesuai materi ajar murid Anda hari ini.
                </p>
              </div>
            </div>
            <button
              type="button"
              id="btn-conveyor-ai-close"
              class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black text-base flex items-center justify-center cursor-pointer"
              aria-label="Tutup modal Buat Paket AI"
            >
              ✕
            </button>
          </div>

          <form id="conveyor-ai-form" class="space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label for="conveyor-ai-mapel" class="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1">
                  Mata Pelajaran
                </label>
                <select
                  id="conveyor-ai-mapel"
                  name="mataPelajaran"
                  class="w-full bg-slate-50 border-2 border-slate-200 focus:border-violet-400 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
                >
                  <option value="IPAS">IPAS</option>
                  <option value="Matematika">Matematika</option>
                  <option value="Bahasa Indonesia">Bahasa Indonesia</option>
                  <option value="Bahasa Inggris">Bahasa Inggris</option>
                  <option value="Pendidikan Pancasila">Pendidikan Pancasila</option>
                </select>
              </div>

              <div>
                <label for="conveyor-ai-fase" class="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1">
                  Fase Kurikulum Merdeka
                </label>
                <select
                  id="conveyor-ai-fase"
                  name="fase"
                  class="w-full bg-slate-50 border-2 border-slate-200 focus:border-violet-400 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
                >
                  <option value="fase-a">Fase A (Kelas 1–2 SD)</option>
                  <option value="fase-b" selected>Fase B (Kelas 3–4 SD)</option>
                  <option value="fase-c">Fase C (Kelas 5–6 SD)</option>
                </select>
              </div>
            </div>

            <div>
              <label for="conveyor-ai-topik" class="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1">
                Topik / Materi Pilah *
              </label>
              <input
                type="text"
                id="conveyor-ai-topik"
                name="topik"
                required
                maxlength="180"
                placeholder="Contoh: Hewan Ovipar, Vivipar & Ovovivipar atau Kalimat Aktif & Pasif"
                class="w-full bg-slate-50 border-2 border-slate-200 focus:border-violet-400 rounded-xl px-3 py-2 text-sm font-semibold text-slate-900"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label for="conveyor-ai-bins" class="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1">
                  Jumlah Keranjang
                </label>
                <select
                  id="conveyor-ai-bins"
                  name="binCount"
                  class="w-full bg-slate-50 border-2 border-slate-200 focus:border-violet-400 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
                >
                  <option value="2">2 Keranjang (Cepat &amp; Ramah Anak)</option>
                  <option value="3">3 Keranjang (Tantangan Lanjut)</option>
                </select>
              </div>

              <div>
                <label for="conveyor-ai-diff" class="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1">
                  Tingkat Soal
                </label>
                <select
                  id="conveyor-ai-diff"
                  name="difficulty"
                  class="w-full bg-slate-50 border-2 border-slate-200 focus:border-violet-400 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
                >
                  <option value="standar">🌟 Standar (Jelas &amp; Kontekstual)</option>
                  <option value="hots">🧠 HOTS (Analisis &amp; Penalaran)</option>
                </select>
              </div>
            </div>

            <div>
              <label for="conveyor-ai-instructions" class="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1">
                Catatan Tambahan Guru (Opsional)
              </label>
              <textarea
                id="conveyor-ai-instructions"
                name="instructions"
                rows="2"
                maxlength="350"
                placeholder="Contoh: Gunakan benda-benda yang dekat dengan lingkungan pedesaan di sekitar sekolah murid."
                class="w-full bg-slate-50 border-2 border-slate-200 focus:border-violet-400 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-900 resize-none"
              ></textarea>
            </div>

            <div
              id="conveyor-ai-error"
              class="hidden p-3 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-800 text-xs font-bold"
              role="alert"
            ></div>

            <button
              type="submit"
              id="btn-conveyor-ai-submit"
              class="arcade-btn arcade-btn-violet w-full text-sm sm:text-base"
            >
              ✨ Buat &amp; Langsung Mainkan Paket AI
            </button>
          </form>

          <!-- Daftar Paket AI Tersimpan di Perangkat (maks 5) -->
          <div class="border-t-2 border-slate-100 pt-3 space-y-2">
            <div class="text-xs font-black text-slate-600 uppercase tracking-wider">
              💾 Paket AI Tersimpan di Perangkat (Maks. 5 Terbaru)
            </div>
            <div id="conveyor-ai-saved-list" class="space-y-1.5 text-xs text-slate-600"></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// INISIALISASI & EVENT LISTENERS TOOLBAR, SPEAK, AI MODAL, VICTORY DELEGATION
// ============================================================================

export function initConveyorSort() {
  cleanupConveyorSort();

  gameState.aiPacks = loadSavedAiPacks();
  const currentPack = getCurrentPack();
  gameState.fase = currentPack.fase || gameState.fase;
  gameState.packId = currentPack.id;

  conveyorAbortController = new AbortController();
  setupToolbarListeners(conveyorAbortController.signal);
  syncPackDropdown();
  syncModeUI();
  renderSavedAiPacksList();
  startRound();
}

function setupToolbarListeners(signal) {
  const opts = signal ? { signal } : undefined;

  const btnDuel = document.getElementById('btn-conveyor-mode-duel');
  const btnCoop = document.getElementById('btn-conveyor-mode-coop');
  if (btnDuel) {
    btnDuel.addEventListener('click', () => {
      if (gameState.mode === 'duel') return;
      gameState.mode = 'duel';
      try { sfx.playClick(); } catch (_) {}
      syncModeUI();
      startRound();
    }, opts);
  }
  if (btnCoop) {
    btnCoop.addEventListener('click', () => {
      if (gameState.mode === 'coop') return;
      gameState.mode = 'coop';
      try { sfx.playClick(); } catch (_) {}
      syncModeUI();
      startRound();
    }, opts);
  }

  const faseSelect = document.getElementById('conveyor-fase-select');
  if (faseSelect) {
    faseSelect.addEventListener('change', (e) => {
      gameState.fase = e.target.value;
      const packs = getConveyorPacksByFase(gameState.fase);
      const nextPack = (Array.isArray(packs) && packs.length > 0) ? packs[0] : getSafeInitialPack(gameState.fase);
      gameState.packId = nextPack.id;
      try { sfx.playClick(); } catch (_) {}
      syncPackDropdown();
      syncModeUI();
      startRound();
    }, opts);
  }

  const packSelect = document.getElementById('conveyor-pack-select');
  if (packSelect) {
    packSelect.addEventListener('change', (e) => {
      gameState.packId = e.target.value;
      try { sfx.playClick(); } catch (_) {}
      syncModeUI();
      startRound();
    }, opts);
  }

  const diffSelect = document.getElementById('conveyor-diff-select');
  if (diffSelect) {
    diffSelect.addEventListener('change', (e) => {
      const val = e.target.value === 'hots' ? 'hots' : 'mudah';
      gameState.difficulty = val;
      try { sfx.playClick(); } catch (_) {}
      syncDifficultyUI();
    }, opts);
  }

  const speedSelect = document.getElementById('conveyor-speed-select');
  if (speedSelect) {
    speedSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      gameState.speed = SPEED_CONFIG[val] ? val : 'normal';
      try { sfx.playClick(); } catch (_) {}
    }, opts);
  }

  const durationSelect = document.getElementById('conveyor-duration-select');
  if (durationSelect) {
    durationSelect.addEventListener('change', (e) => {
      const parsed = parseInt(e.target.value, 10);
      gameState.duration = [60, 90, 120].includes(parsed) ? parsed : 90;
      try { sfx.playClick(); } catch (_) {}
      startRound();
    }, opts);
  }

  const speakPromptBtn = document.getElementById('btn-conveyor-speak-prompt');
  if (speakPromptBtn) {
    speakPromptBtn.addEventListener('click', () => {
      const pack = getCurrentPack();
      try {
        sfx.playClick();
        sfx.speakId(pack.prompt, { lang: getPackSpeechLang(pack), force: true });
      } catch (_) {}
    }, opts);
  }

  const pauseSpeakBtn = document.getElementById('btn-conveyor-pause-speak');
  if (pauseSpeakBtn) {
    pauseSpeakBtn.addEventListener('click', () => {
      const pack = getCurrentPack();
      try {
        sfx.playClick();
        sfx.speakId(`${pack.prompt}. ${pack.ruleHint}`, { lang: 'id-ID', force: true });
      } catch (_) {}
    }, opts);
  }

  const startBtn = document.getElementById('btn-conveyor-start');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      startRound();
    }, opts);
  }

  const pauseBtn = document.getElementById('btn-conveyor-pause');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      toggleTeacherPause();
    }, opts);
  }

  const resumeBtn = document.getElementById('btn-conveyor-resume');
  if (resumeBtn) {
    resumeBtn.addEventListener('click', () => {
      toggleTeacherPause(false);
    }, opts);
  }

  const pauseRestartBtn = document.getElementById('btn-conveyor-pause-restart');
  if (pauseRestartBtn) {
    pauseRestartBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      startRound();
    }, opts);
  }

  // Delegasi klik pada modal kemenangan agar tombol hasil renderVictoryPodium selalu aktif
  const victoryModal = document.getElementById('conveyor-victory-modal');
  if (victoryModal) {
    victoryModal.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest('#btn-conveyor-play-again')) {
        try { sfx.playClick(); } catch (_) {}
        startRound();
      } else if (target.closest('#btn-conveyor-copy-recap')) {
        copyFormativeRecap();
      }
    }, opts);
  }

  // Modal Buat Paket AI
  const aiOpenBtn = document.getElementById('btn-conveyor-ai-open');
  if (aiOpenBtn) {
    aiOpenBtn.addEventListener('click', () => {
      openAiModal();
    }, opts);
  }

  const aiCloseBtn = document.getElementById('btn-conveyor-ai-close');
  if (aiCloseBtn) {
    aiCloseBtn.addEventListener('click', () => {
      closeAiModal();
    }, opts);
  }

  const aiForm = document.getElementById('conveyor-ai-form');
  if (aiForm) {
    aiForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleAiPackGenerate();
    }, opts);
  }

  const aiSavedList = document.getElementById('conveyor-ai-saved-list');
  if (aiSavedList) {
    aiSavedList.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;
      const playBtn = target.closest('[data-ai-play-id]');
      if (playBtn) {
        const pid = playBtn.getAttribute('data-ai-play-id');
        const found = gameState.aiPacks.find((p) => p.id === pid);
        if (found) {
          gameState.fase = found.fase;
          gameState.packId = found.id;
          closeAiModal(false);
          syncPackDropdown();
          syncModeUI();
          try { sfx.playClick(); } catch (_) {}
          startRound();
        }
        return;
      }
      const delBtn = target.closest('[data-ai-delete-id]');
      if (delBtn) {
        const pid = delBtn.getAttribute('data-ai-delete-id');
        deleteSavedAiPack(pid);
      }
    }, opts);
  }
}

function syncPackDropdown() {
  const packSelect = document.getElementById('conveyor-pack-select');
  if (packSelect) {
    packSelect.innerHTML = buildPackOptionsHtml(gameState.fase, gameState.packId);
    packSelect.value = gameState.packId;
  }
  const faseSelect = document.getElementById('conveyor-fase-select');
  if (faseSelect) {
    faseSelect.value = gameState.fase;
  }
}

function syncDifficultyUI() {
  const root = document.getElementById('conveyor-sort-root');
  if (root) {
    root.setAttribute('data-difficulty', gameState.difficulty);
  }
  const diffSelect = document.getElementById('conveyor-diff-select');
  if (diffSelect) {
    diffSelect.value = gameState.difficulty;
  }

  const pack = getCurrentPack();
  const binCount = Array.isArray(pack.bins) ? pack.bins.length : 2;
  const visClasses = getBinHintVisibilityClass(binCount);

  ['red', 'blue', 'coop'].forEach((laneKey) => {
    const container = getBinsContainerEl(laneKey);
    if (!container) return;
    container.querySelectorAll('[data-bin-hint="true"]').forEach((hintEl) => {
      hintEl.classList.remove('hidden', 'block', 'xl:block');
      visClasses.split(' ').forEach((cls) => {
        if (cls) hintEl.classList.add(cls);
      });
    });
  });
}

function syncModeUI() {
  const pack = getCurrentPack();
  const root = document.getElementById('conveyor-sort-root');
  if (root) {
    root.setAttribute('data-mode', gameState.mode);
    root.setAttribute('data-fase', gameState.fase);
    root.setAttribute('data-pack-id', pack.id);
    root.setAttribute('data-difficulty', gameState.difficulty);
  }

  const isDuel = gameState.mode === 'duel';

  const btnDuel = document.getElementById('btn-conveyor-mode-duel');
  const btnCoop = document.getElementById('btn-conveyor-mode-coop');
  if (btnDuel) {
    btnDuel.className = `arcade-display px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${isDuel ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}`;
  }
  if (btnCoop) {
    btnCoop.className = `arcade-display px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${!isDuel ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}`;
  }

  const hudDuel = document.getElementById('conveyor-hud-duel');
  const hudCoop = document.getElementById('conveyor-hud-coop');
  if (hudDuel) {
    hudDuel.classList.toggle('hidden', !isDuel);
    hudDuel.classList.toggle('grid', isDuel);
  }
  if (hudCoop) {
    hudCoop.classList.toggle('hidden', isDuel);
    hudCoop.classList.toggle('flex', !isDuel);
  }

  const stageDuel = document.getElementById('conveyor-duel-stage');
  const stageCoop = document.getElementById('conveyor-coop-stage');
  if (stageDuel) {
    stageDuel.classList.toggle('hidden', !isDuel);
    stageDuel.classList.toggle('grid', isDuel);
  }
  if (stageCoop) {
    stageCoop.classList.toggle('hidden', isDuel);
    stageCoop.classList.toggle('block', !isDuel);
  }

  updateMissionPromptUI();
}

function updateMissionPromptUI() {
  const pack = getCurrentPack();
  const promptEl = document.getElementById('conveyor-prompt-text');
  const badgeEl = document.getElementById('conveyor-subject-badge');
  if (promptEl) {
    promptEl.textContent = `🎯 ${pack.prompt}`;
  }
  if (badgeEl) {
    const subjectCls = SUBJECT_BADGE_CLASSES[pack.subject] || 'bg-emerald-100 text-emerald-900 border-emerald-300';
    badgeEl.className = `arcade-pill text-xs font-black px-2.5 py-0.5 rounded-full border uppercase tracking-wider shrink-0 ${subjectCls}`;
    badgeEl.textContent = pack.isAI ? `✨ ${pack.subject}` : pack.subject;
  }
}

// ============================================================================
// AI PACK GENERATOR MODAL (POST /api/games/conveyor/generate + localStorage)
// ============================================================================

function openAiModal() {
  const modal = document.getElementById('conveyor-ai-modal');
  if (!modal) return;
  try { sfx.playClick(); } catch (_) {}

  // Jeda sabuk saat guru mengetik permintaan AI
  if (gameState.isRunning && !gameState.isPaused && gameState.phase === 'playing') {
    gameState.aiPausedGame = true;
    gameState.isPaused = true;
    gameState.phase = 'paused';
    stopLoop();
    Array.from(dragSessions.keys()).forEach((pid) => cancelSingleDragSession(pid));
  } else {
    gameState.aiPausedGame = false;
  }

  const faseInput = document.getElementById('conveyor-ai-fase');
  if (faseInput) faseInput.value = gameState.fase;
  const diffInput = document.getElementById('conveyor-ai-diff');
  if (diffInput) diffInput.value = gameState.difficulty === 'hots' ? 'hots' : 'standar';

  setAiErrorMessage('');
  renderSavedAiPacksList();
  modal.classList.remove('hidden');
}

function closeAiModal(resumeIfPaused = true) {
  const modal = document.getElementById('conveyor-ai-modal');
  if (modal) modal.classList.add('hidden');

  if (aiRequestAbortController) {
    aiRequestAbortController.abort();
    aiRequestAbortController = null;
  }
  gameState.isGeneratingAi = false;
  setAiLoadingUI(false);

  if (resumeIfPaused && gameState.aiPausedGame && gameState.phase === 'paused') {
    gameState.aiPausedGame = false;
    gameState.isPaused = false;
    gameState.phase = 'playing';
    gameState.isRunning = true;
    lastFrameTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }
  } else {
    gameState.aiPausedGame = false;
  }
}

function setAiErrorMessage(msg) {
  const el = document.getElementById('conveyor-ai-error');
  if (!el) return;
  if (msg) {
    el.textContent = msg;
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

function setAiLoadingUI(isLoading) {
  const btn = document.getElementById('btn-conveyor-ai-submit');
  if (!btn) return;
  btn.disabled = Boolean(isLoading);
  btn.textContent = isLoading
    ? '⏳ Sedang menyusun paket pilah dengan AI...'
    : '✨ Buat & Langsung Mainkan Paket AI';
}

function renderSavedAiPacksList() {
  const listEl = document.getElementById('conveyor-ai-saved-list');
  if (!listEl) return;

  if (!Array.isArray(gameState.aiPacks) || gameState.aiPacks.length === 0) {
    listEl.innerHTML = '<p class="text-slate-500 italic">Belum ada paket AI tersimpan. Buat paket pertama Anda di atas!</p>';
    return;
  }

  listEl.innerHTML = gameState.aiPacks.map((pack) => {
    const binCount = Array.isArray(pack.bins) ? pack.bins.length : 2;
    return `
      <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-violet-50 border border-violet-200">
        <div class="min-w-0 flex-1">
          <div class="font-black text-slate-900 truncate">✨ ${escapeHtml(pack.title)}</div>
          <div class="text-xs text-slate-600 truncate">
            ${escapeHtml(pack.subject)} • ${escapeHtml(FASE_LABELS[pack.fase] || pack.fase)} • ${binCount} Keranjang
          </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-ai-play-id="${escapeHtml(pack.id)}"
            class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs cursor-pointer"
          >
            ▶ Main
          </button>
          <button
            type="button"
            data-ai-delete-id="${escapeHtml(pack.id)}"
            class="px-2 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 font-black text-xs cursor-pointer"
            aria-label="Hapus paket ${escapeHtml(pack.title)}"
          >
            🗑
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function deleteSavedAiPack(packId) {
  if (!packId) return;
  gameState.aiPacks = gameState.aiPacks.filter((p) => p.id !== packId);
  persistSavedAiPacks(gameState.aiPacks);
  if (gameState.packId === packId) {
    const fallback = getSafeInitialPack(gameState.fase);
    gameState.packId = fallback.id;
  }
  syncPackDropdown();
  renderSavedAiPacksList();
}

async function handleAiPackGenerate() {
  if (gameState.isGeneratingAi) return;

  const mapelEl = document.getElementById('conveyor-ai-mapel');
  const faseEl = document.getElementById('conveyor-ai-fase');
  const topikEl = document.getElementById('conveyor-ai-topik');
  const binsEl = document.getElementById('conveyor-ai-bins');
  const diffEl = document.getElementById('conveyor-ai-diff');
  const instrEl = document.getElementById('conveyor-ai-instructions');

  const mataPelajaran = (mapelEl?.value || 'IPAS').trim();
  const fase = ['fase-a', 'fase-b', 'fase-c'].includes(faseEl?.value) ? faseEl.value : gameState.fase;
  const topik = (topikEl?.value || '').trim();
  const binCount = Number(binsEl?.value) === 3 ? 3 : 2;
  const difficulty = diffEl?.value === 'hots' ? 'hots' : 'standar';
  const instructions = (instrEl?.value || '').trim();

  if (!topik) {
    setAiErrorMessage('Mohon isi topik atau materi pilah terlebih dahulu.');
    return;
  }

  setAiErrorMessage('');
  gameState.isGeneratingAi = true;
  setAiLoadingUI(true);

  if (aiRequestAbortController) {
    aiRequestAbortController.abort();
  }
  aiRequestAbortController = new AbortController();

  try {
    const response = await api('/games/conveyor/generate', {
      method: 'POST',
      body: {
        mataPelajaran,
        topik,
        fase,
        jenjangKelas: FASE_LABELS[fase] || fase,
        binCount,
        difficulty,
        instructions
      },
      signal: aiRequestAbortController.signal
    });

    const rawPack = response?.data?.pack || response?.pack;
    const normalized = normalizeConveyorPack(rawPack, {
      fase,
      mataPelajaran,
      topik,
      isAI: true
    });

    if (!normalized) {
      throw new Error('Format paket dari AI belum lengkap (butuh 2–3 keranjang dan minimal 18 kartu seimbang). Silakan coba buat ulang.');
    }

    // Simpan maks 5 paket terbaru di localStorage
    const nextList = [normalized, ...gameState.aiPacks.filter((p) => p.id !== normalized.id)]
      .slice(0, MAX_SAVED_AI_PACKS);
    gameState.aiPacks = nextList;
    persistSavedAiPacks(nextList);

    gameState.fase = normalized.fase;
    gameState.packId = normalized.id;
    if (difficulty === 'hots') {
      gameState.difficulty = 'hots';
    }

    gameState.isGeneratingAi = false;
    aiRequestAbortController = null;
    setAiLoadingUI(false);

    closeAiModal(false);
    try { sfx.playCombo(5); } catch (_) {}
    syncPackDropdown();
    syncModeUI();
    syncDifficultyUI();
    renderSavedAiPacksList();
    startRound();
  } catch (err) {
    if (err?.name === 'AbortError') return;
    gameState.isGeneratingAi = false;
    aiRequestAbortController = null;
    setAiLoadingUI(false);
    try { sfx.playWrong(); } catch (_) {}
    setAiErrorMessage(
      err?.message || 'Gagal membuat paket AI. Periksa koneksi internet atau coba beberapa saat lagi.'
    );
  }
}

// ============================================================================
// RENDER KERANJANG & BINDING POINTER / KEYBOARD
// ============================================================================

function rebuildAllBinsDOM(pack) {
  const signal = roundAbortController ? roundAbortController.signal : undefined;
  const opts = signal ? { signal } : undefined;

  ['red', 'blue', 'coop'].forEach((laneKey) => {
    const container = getBinsContainerEl(laneKey);
    if (!container) return;
    container.innerHTML = buildBinsGridMarkup(pack, laneKey);

    container.querySelectorAll('[data-conveyor-bin="true"]').forEach((binEl) => {
      const binId = binEl.getAttribute('data-bin-id') || '';

      binEl.addEventListener('pointerdown', (e) => {
        if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') return;
        const laneState = gameState.lanes[laneKey];
        if (!laneState || !laneState.selectedCardId) return;
        const selected = laneState.items.find((it) => it.id === laneState.selectedCardId && !it.sorted && it.dragPointerId === null);
        if (!selected) return;
        e.preventDefault();
        binEl._lastPointerDownTs = Date.now();
        evaluateSort(selected, binId, laneKey);
      }, opts);

      binEl.addEventListener('click', (e) => {
        if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') return;
        if (Date.now() - (binEl._lastPointerDownTs || 0) < 400) return;
        const laneState = gameState.lanes[laneKey];
        if (!laneState || !laneState.selectedCardId) return;
        const selected = laneState.items.find((it) => it.id === laneState.selectedCardId && !it.sorted && it.dragPointerId === null);
        if (!selected) return;
        e.preventDefault();
        evaluateSort(selected, binId, laneKey);
      }, opts);

      binEl.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') return;
        const laneState = gameState.lanes[laneKey];
        if (!laneState || !laneState.selectedCardId) return;
        const selected = laneState.items.find((it) => it.id === laneState.selectedCardId && !it.sorted && it.dragPointerId === null);
        if (!selected) return;
        e.preventDefault();
        evaluateSort(selected, binId, laneKey);
      }, opts);
    });
  });
}

function applyBinVisualState(binEl, isHovered) {
  if (!binEl) return;
  const active = Boolean(isHovered);
  binEl.setAttribute('data-drop-hover', active ? 'true' : 'false');
  const colorKey = binEl.getAttribute('data-bin-color') || 'emerald';
  const palette = getBinPalette(colorKey);
  const hoverClasses = palette.hover.split(' ');
  hoverClasses.forEach((cls) => {
    if (cls) binEl.classList.toggle(cls, active);
  });

  // Ekspresi wajah keranjang merespons hover (kecuali sedang menampilkan reaksi senang/salah singkat)
  const faceSvg = binEl.querySelector('[data-bin-face="true"]');
  const currentMood = faceSvg?.getAttribute('data-face-mood') || 'idle';
  if (active) {
    setBinFaceMood(binEl, 'hover');
  } else if (currentMood === 'hover') {
    setBinFaceMood(binEl, 'idle');
  }
}

function updateBinHoverHighlight(laneKey, binId) {
  if (!binId) return;
  const laneState = gameState.lanes[laneKey];
  const container = getBinsContainerEl(laneKey);
  if (!laneState || !container) return;
  const binEl = container.querySelector(`[data-conveyor-bin="true"][data-bin-id="${binId}"]`);
  if (!binEl) return;
  const set = laneState.binHoverPointers.get(binId);
  applyBinVisualState(binEl, Boolean(set && set.size > 0));
}

function setSessionHoveredBin(session, nextBinId) {
  if (session.hoveredBinId === nextBinId) return;
  const laneState = gameState.lanes[session.laneKey];
  if (!laneState) return;

  if (session.hoveredBinId) {
    const prevSet = laneState.binHoverPointers.get(session.hoveredBinId);
    if (prevSet) {
      prevSet.delete(session.pointerId);
      if (prevSet.size === 0) laneState.binHoverPointers.delete(session.hoveredBinId);
    }
    updateBinHoverHighlight(session.laneKey, session.hoveredBinId);
  }

  session.hoveredBinId = nextBinId || null;

  if (session.hoveredBinId) {
    let nextSet = laneState.binHoverPointers.get(session.hoveredBinId);
    if (!nextSet) {
      nextSet = new Set();
      laneState.binHoverPointers.set(session.hoveredBinId, nextSet);
    }
    nextSet.add(session.pointerId);
    updateBinHoverHighlight(session.laneKey, session.hoveredBinId);
  }
}

function updateBinCountBadgeUI(laneKey, binId) {
  const laneState = gameState.lanes[laneKey];
  const container = getBinsContainerEl(laneKey);
  if (!laneState || !container) return;
  const badge = container.querySelector(`[data-bin-count-badge="${binId}"] [data-bin-count-value="true"]`);
  if (badge) {
    badge.textContent = String(laneState.binCounts[binId] || 0);
  }
}

// ============================================================================
// MULAI RONDE & SPAWN KARTU KONVEYOR (P1 FIX: Anti-Tumpuk Duel 1/2 Jalur)
// ============================================================================

function clearAllLaneDOM() {
  clearAllDragSessions();
  ['red', 'blue', 'coop'].forEach((laneKey) => {
    const lane = gameState.lanes[laneKey];
    lane.items.forEach((item) => {
      if (item.el && item.el.parentNode) item.el.remove();
    });
    const laneEl = getLaneEl(laneKey);
    if (laneEl) {
      laneEl.querySelectorAll('[data-conveyor-card="true"], [data-conveyor-fx="true"]').forEach((node) => node.remove());
    }
    const toastEl = document.getElementById(`conveyor-info-toast-${laneKey}`);
    if (toastEl) {
      toastEl.classList.add('hidden');
      toastEl.classList.remove('flex');
    }
    gameState.lanes[laneKey] = createLaneState();
    updateSelectionHintUI(laneKey);
  });
}

function attachGlobalDragListeners(signal) {
  const opts = signal ? { signal } : undefined;
  window.addEventListener('pointermove', handleGlobalPointerMove, opts);
  window.addEventListener('pointerup', handleGlobalPointerUp, opts);
  window.addEventListener('pointercancel', handleGlobalPointerCancel, opts);
}

function startRound() {
  stopLoop();
  clearPendingTimeouts();
  cancelFxRafs();
  try { cleanupArcadeFx(document); } catch (_) {}

  if (roundAbortController) {
    roundAbortController.abort();
  }
  roundAbortController = new AbortController();

  clearAllLaneDOM();

  const pack = getCurrentPack();
  gameState.timeLeft = gameState.duration;
  gameState.phase = 'playing';
  gameState.isRunning = true;
  gameState.isPaused = false;
  gameState.aiPausedGame = false;
  gameState.coopStarsReached = 0;
  gameState.reviewLog = [];

  document.getElementById('conveyor-pause-modal')?.classList.add('hidden');
  document.getElementById('conveyor-victory-modal')?.classList.add('hidden');
  document.getElementById('conveyor-ai-modal')?.classList.add('hidden');

  rebuildAllBinsDOM(pack);
  attachGlobalDragListeners(roundAbortController.signal);
  updatePauseButtonUI(false);
  updateMissionPromptUI();
  syncDifficultyUI();
  updateScoresAndHudUI();
  updateTimerUI();

  // Gelombang pembuka langsung di sabuk dengan jarak aman tanpa tumpang tindih
  const bins = Array.isArray(pack.bins) && pack.bins.length > 0 ? pack.bins : [{ id: 'bin-a' }];
  if (gameState.mode === 'duel') {
    ['red', 'blue'].forEach((laneKey) => {
      const { height: beltH } = getBeltSize(getBeltEl(laneKey));
      const singleRow = isSingleRowBelt(beltH, CARD_SIZE_PRESETS_DUEL.long.height);
      const starterFracs = singleRow ? [0.10, 0.56] : [0.07, 0.37, 0.67];
      starterFracs.forEach((xFrac, idx) => {
        const binId = bins[idx % bins.length].id;
        spawnCard(laneKey, { forcedBinId: binId, initialXFrac: xFrac, forcedRow: singleRow ? 0 : idx % 2 });
      });
    });
  } else {
    const { height: beltH } = getBeltSize(getBeltEl('coop'));
    const singleRow = isSingleRowBelt(beltH, CARD_SIZE_PRESETS_COOP.long.height);
    const starterFracs = singleRow ? [0.08, 0.40, 0.72] : [0.05, 0.24, 0.43, 0.62, 0.79];
    starterFracs.forEach((xFrac, idx) => {
      const binId = bins[idx % bins.length].id;
      spawnCard('coop', { forcedBinId: binId, initialXFrac: xFrac, forcedRow: singleRow ? 0 : idx % 2 });
    });
  }

  lastFrameTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tick);
  }
}

function isSingleRowBelt(beltH, cardH) {
  const topInset = 44; // rel atas + badge jalur
  const bottomInset = 18; // rel bawah
  const usableH = beltH - topInset - bottomInset;
  return beltH < SINGLE_ROW_BELT_THRESHOLD_PX || usableH < (cardH * 2 + 12);
}

function computeTrackRowY(beltH, cardH, rowIdx) {
  const topInset = 44;
  const bottomInset = 18;
  const usableH = Math.max(cardH + 4, beltH - topInset - bottomInset);

  if (!isSingleRowBelt(beltH, cardH)) {
    const rowGap = (usableH - cardH * 2) / 3;
    return rowIdx === 0
      ? Math.round(topInset + rowGap)
      : Math.round(topInset + rowGap * 2 + cardH);
  }

  // P1 FIX: Di bawah 210px, lebur rapi ke 1 jalur tunggal terpusat agar nol tumpang tindih
  return Math.round(topInset + Math.max(0, (usableH - cardH) * 0.5));
}

function findAvailableRow(laneState, cardW, beltH, cardH, forcedRow) {
  const singleRow = isSingleRowBelt(beltH, cardH);

  if (singleRow) {
    if (typeof forcedRow === 'number') return 0;
    // Periksa jarak terhadap SELURUH kartu aktif di atas sabuk
    const crowdedAll = laneState.items.some(
      (it) => !it.sorted && it.dragPointerId === null && it.x < cardW + 26
    );
    return crowdedAll ? -1 : 0;
  }

  if (typeof forcedRow === 'number') return forcedRow % 2;

  const preferred = laneState.nextRowIdx % 2;
  const order = [preferred, 1 - preferred];

  for (let i = 0; i < order.length; i++) {
    const row = order[i];
    const crowded = laneState.items.some(
      (it) => !it.sorted && it.dragPointerId === null && it.row === row && it.x < cardW + 26
    );
    if (!crowded) {
      laneState.nextRowIdx = (row + 1) % 2;
      return row;
    }
  }
  return -1;
}

function spawnCard(laneKey, spawnOpts = {}) {
  const beltEl = getBeltEl(laneKey);
  const cardsContainer = getCardsContainerEl(laneKey);
  const laneState = gameState.lanes[laneKey];
  if (!beltEl || !cardsContainer || !laneState) return null;

  const pack = getCurrentPack();
  const speedCfg = SPEED_CONFIG[gameState.speed] || SPEED_CONFIG.normal;
  const maxItems = gameState.mode === 'duel' ? speedCfg.duelMaxItems : speedCfg.coopMaxItems;
  const activeCount = laneState.items.filter((it) => !it.sorted).length;
  if (activeCount >= maxItems) return null;

  const preferredBinId = spawnOpts.forcedBinId || drawBalancedBinId(laneState, pack);
  const sampled = sampleUniqueCardForLane(pack, laneState, preferredBinId);
  const preset = getCardSizePreset(sampled.label);
  const { width: beltW, height: beltH } = getBeltSize(beltEl);

  const row = findAvailableRow(laneState, preset.width, beltH, preset.height, spawnOpts.forcedRow);
  if (row === -1) return null;

  let x;
  if (typeof spawnOpts.initialXFrac === 'number') {
    const singleRow = isSingleRowBelt(beltH, preset.height);
    const maxStart = Math.max(16, beltW - preset.width - 12);
    x = Math.round(Math.max(16, Math.min(maxStart, beltW * spawnOpts.initialXFrac)));

    // Cek jarak aman horizontal minimal 20px agar kartu pembuka tidak pernah saling menumpuk
    const MIN_CLEARANCE_PX = 20;
    const overlapsExisting = (candX) =>
      laneState.items.some((it) => {
        if (it.sorted || it.dragPointerId !== null) return false;
        if (!singleRow && it.row !== row) return false;
        return candX < it.x + it.width + MIN_CLEARANCE_PX && candX + preset.width + MIN_CLEARANCE_PX > it.x;
      });

    if (overlapsExisting(x)) {
      let rightmostEnd = -Infinity;
      for (let i = 0; i < laneState.items.length; i++) {
        const it = laneState.items[i];
        if (it.sorted || it.dragPointerId !== null) continue;
        if (!singleRow && it.row !== row) continue;
        if (it.x + it.width > rightmostEnd) rightmostEnd = it.x + it.width;
      }
      const shiftedX = Math.round(rightmostEnd + MIN_CLEARANCE_PX);
      if (shiftedX <= maxStart && !overlapsExisting(shiftedX)) {
        x = shiftedX;
      } else {
        return null;
      }
    }
  } else {
    x = Math.round(-preset.width * 0.15);
  }
  const y = computeTrackRowY(beltH, preset.height, row);

  const id = `conveyor-card-${gameState.nextItemId++}`;
  const item = {
    id,
    lane: laneKey,
    label: sampled.label,
    binId: sampled.binId,
    icon: sampled.icon || '📦',
    note: sampled.note || '',
    packId: sampled.packId || pack.id,
    x,
    y,
    row,
    width: preset.width,
    height: preset.height,
    sorted: false,
    dragPointerId: null,
    lastPointerDownTs: 0,
    el: null
  };

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('role', 'button');
  btn.setAttribute('tabindex', '0');
  btn.setAttribute('data-keyboard-handled', 'true');
  btn.setAttribute('data-conveyor-card', 'true');
  btn.setAttribute('data-card-id', item.id);
  btn.setAttribute('data-lane', laneKey);
  btn.setAttribute('data-bin-id', item.binId);
  btn.setAttribute('data-selected', 'false');
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', item.label);

  btn.className = CARD_BASE_CLASSES;
  btn.style.width = `${preset.width}px`;
  btn.style.minWidth = `${Math.min(132, preset.width)}px`;
  btn.style.height = `${preset.height}px`;
  btn.style.minHeight = `${preset.height}px`;
  btn.style.boxShadow = CARD_RESTING_SHADOW;
  btn.style.touchAction = 'none';
  btn.style.willChange = 'transform';
  btn.style.transform = `translate3d(${item.x}px, ${item.y}px, 0)`;
  btn.innerHTML = buildCardInnerMarkup(item);

  const listenerOpts = roundAbortController ? { signal: roundAbortController.signal } : undefined;

  btn.addEventListener('pointerdown', (e) => {
    handleCardPointerDown(item, e);
  }, listenerOpts);

  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleCardSelection(laneKey, item.id);
    }
  }, listenerOpts);

  btn.addEventListener('click', (e) => {
    if (item.sorted) return;
    if (Date.now() - item.lastPointerDownTs < 400) return;
    e.preventDefault();
    toggleCardSelection(laneKey, item.id);
  }, listenerOpts);

  item.el = btn;
  cardsContainer.appendChild(btn);
  laneState.items.push(item);
  return item;
}

// ============================================================================
// TRUE MULTI-TOUCH DRAG & DROP (Map<pointerId, DragSession>) + QUICK-TAP + TTS
// ============================================================================

function speakCardLabel(item) {
  if (!item || !item.label) return;
  try {
    const pack = getCurrentPack();
    sfx.speakId(item.label, { lang: getPackSpeechLang(pack), interrupt: true });
  } catch (_) {}
}

function handleCardPointerDown(item, evt) {
  if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') return;
  if (!item || item.sorted || item.dragPointerId !== null) return;

  const pointerId = normalizePointerId(evt);
  if (dragSessions.has(pointerId)) return;

  evt.preventDefault();
  item.lastPointerDownTs = Date.now();
  item.dragPointerId = pointerId;

  speakCardLabel(item);

  const laneEl = getLaneEl(item.lane);
  const beltEl = getBeltEl(item.lane);

  let originLaneX = item.x;
  let originLaneY = item.y;
  if (laneEl && item.el && typeof laneEl.getBoundingClientRect === 'function' && typeof item.el.getBoundingClientRect === 'function') {
    const laneRect = laneEl.getBoundingClientRect();
    const cardRect = item.el.getBoundingClientRect();
    if (laneRect.width > 0 && cardRect.width > 0) {
      originLaneX = cardRect.left - laneRect.left;
      originLaneY = cardRect.top - laneRect.top;
    }
  }

  const startX = Number.isFinite(evt.clientX) ? evt.clientX : 0;
  const startY = Number.isFinite(evt.clientY) ? evt.clientY : 0;

  const session = {
    pointerId,
    item,
    laneKey: item.lane,
    startClientX: startX,
    startClientY: startY,
    lastClientX: startX,
    lastClientY: startY,
    originLaneX,
    originLaneY,
    hasDragged: false,
    hoveredBinId: null,
    beltEl,
    laneEl
  };

  dragSessions.set(pointerId, session);
}

function liftCardIntoDragLayer(session) {
  const { item, laneKey } = session;
  const dragLayer = getDragLayerEl(laneKey);
  if (!item.el || !dragLayer) return;

  if (item.el.parentNode !== dragLayer) {
    dragLayer.appendChild(item.el);
  }
  CARD_DRAGGING_CLASSES.split(' ').forEach((cls) => {
    if (cls) item.el.classList.add(cls);
  });
  item.el.style.boxShadow = CARD_DRAGGING_SHADOW;
}

function returnCardToBeltLayer(session) {
  const { item, laneKey, beltEl } = session;
  const cardsContainer = getCardsContainerEl(laneKey);
  if (!item.el) return;

  CARD_DRAGGING_CLASSES.split(' ').forEach((cls) => {
    if (cls) item.el.classList.remove(cls);
  });
  item.el.style.boxShadow = CARD_RESTING_SHADOW;

  if (cardsContainer && item.el.parentNode !== cardsContainer) {
    cardsContainer.appendChild(item.el);
  }

  const { width: beltW } = getBeltSize(beltEl);
  item.x = Math.max(8, Math.min(Math.max(8, beltW - item.width - 8), item.x));
  item.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0)`;
}

function findBinAtPoint(laneKey, clientX, clientY, eventTarget) {
  const container = getBinsContainerEl(laneKey);
  if (!container) return null;

  const bins = Array.from(container.querySelectorAll('[data-conveyor-bin="true"]'));
  let bestBinId = null;
  let bestDistSq = Infinity;
  let anyMeasuredRect = false;

  for (let i = 0; i < bins.length; i++) {
    const binEl = bins[i];
    if (typeof binEl.getBoundingClientRect !== 'function') continue;
    const rect = binEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    anyMeasuredRect = true;

    const withinX = clientX >= rect.left - BIN_HIT_TOLERANCE_PX && clientX <= rect.right + BIN_HIT_TOLERANCE_PX;
    const withinY = clientY >= rect.top - BIN_HIT_TOLERANCE_PX && clientY <= rect.bottom + BIN_HIT_TOLERANCE_PX;
    if (withinX && withinY) {
      const cx = (rect.left + rect.right) * 0.5;
      const cy = (rect.top + rect.bottom) * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestBinId = binEl.getAttribute('data-bin-id');
      }
    }
  }

  if (bestBinId) return bestBinId;

  if (eventTarget && typeof eventTarget.closest === 'function') {
    const directBin = eventTarget.closest('[data-conveyor-bin="true"]');
    if (directBin && directBin.getAttribute('data-lane') === laneKey) {
      return directBin.getAttribute('data-bin-id');
    }
  }

  if (!anyMeasuredRect && typeof document.elementsFromPoint === 'function') {
    try {
      const els = document.elementsFromPoint(clientX, clientY);
      for (let i = 0; i < els.length; i++) {
        const directBin = els[i].closest?.('[data-conveyor-bin="true"]');
        if (directBin && directBin.getAttribute('data-lane') === laneKey) {
          return directBin.getAttribute('data-bin-id');
        }
      }
    } catch (_) {}
  }

  return null;
}

function handleGlobalPointerMove(evt) {
  const pointerId = normalizePointerId(evt);
  const session = dragSessions.get(pointerId);
  if (!session) return;

  if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing' || session.item.sorted) {
    cancelSingleDragSession(pointerId);
    return;
  }

  const clientX = Number.isFinite(evt.clientX) ? evt.clientX : session.lastClientX;
  const clientY = Number.isFinite(evt.clientY) ? evt.clientY : session.lastClientY;
  session.lastClientX = clientX;
  session.lastClientY = clientY;

  const dx = clientX - session.startClientX;
  const dy = clientY - session.startClientY;
  const dist = Math.hypot(dx, dy);

  if (!session.hasDragged && dist >= DRAG_START_PX) {
    session.hasDragged = true;
    liftCardIntoDragLayer(session);
  }

  if (session.hasDragged && session.item.el) {
    const dragX = session.originLaneX + dx;
    const dragY = session.originLaneY + dy;
    const tiltDeg = Math.max(-6, Math.min(6, dx * 0.035));
    session.item.el.style.transform = `translate3d(${dragX.toFixed(1)}px, ${dragY.toFixed(1)}px, 0) scale(1.07) rotate(${tiltDeg.toFixed(1)}deg)`;
    const hitBinId = findBinAtPoint(session.laneKey, clientX, clientY, evt.target);
    setSessionHoveredBin(session, hitBinId);
  }
}

function handleGlobalPointerUp(evt) {
  const pointerId = normalizePointerId(evt);
  const session = dragSessions.get(pointerId);
  if (!session) return;

  dragSessions.delete(pointerId);
  const { item, laneKey } = session;

  const clientX = Number.isFinite(evt.clientX) ? evt.clientX : session.lastClientX;
  const clientY = Number.isFinite(evt.clientY) ? evt.clientY : session.lastClientY;
  const dist = Math.hypot(clientX - session.startClientX, clientY - session.startClientY);

  const hitBinId = findBinAtPoint(laneKey, clientX, clientY, evt.target) || session.hoveredBinId;
  setSessionHoveredBin(session, null);

  if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing' || item.sorted) {
    item.dragPointerId = null;
    if (!item.sorted) returnCardToBeltLayer(session);
    return;
  }

  if ((session.hasDragged || dist >= TAP_THRESHOLD_PX) && hitBinId) {
    item.dragPointerId = null;
    evaluateSort(item, hitBinId, laneKey);
    return;
  }

  if (!session.hasDragged && dist < TAP_THRESHOLD_PX) {
    item.dragPointerId = null;
    toggleCardSelection(laneKey, item.id);
    return;
  }

  item.dragPointerId = null;
  returnCardToBeltLayer(session);
  selectCardForLane(laneKey, item.id);
}

function handleGlobalPointerCancel(evt) {
  const pointerId = normalizePointerId(evt);
  cancelSingleDragSession(pointerId);
}

function cancelSingleDragSession(pointerId) {
  const session = dragSessions.get(pointerId);
  if (!session) return;
  dragSessions.delete(pointerId);
  setSessionHoveredBin(session, null);
  session.item.dragPointerId = null;
  if (!session.item.sorted) {
    returnCardToBeltLayer(session);
  }
}

function applyCardSelectedVisual(item, isSelected) {
  if (!item || !item.el) return;
  item.el.setAttribute('data-selected', isSelected ? 'true' : 'false');
  item.el.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
  CARD_SELECTED_CLASSES.split(' ').forEach((cls) => {
    if (cls) item.el.classList.toggle(cls, Boolean(isSelected));
  });
}

function updateSelectionHintUI(laneKey) {
  const hintEl = document.getElementById(`conveyor-selected-hint-${laneKey}`);
  const laneState = gameState.lanes[laneKey];
  if (!hintEl || !laneState) return;

  const selected = laneState.selectedCardId
    ? laneState.items.find((it) => it.id === laneState.selectedCardId && !it.sorted)
    : null;

  if (selected) {
    hintEl.textContent = `👆 "${selected.label}" → Sentuh keranjang!`;
    hintEl.classList.remove('hidden');
  } else {
    hintEl.classList.add('hidden');
  }
}

function selectCardForLane(laneKey, cardId) {
  const laneState = gameState.lanes[laneKey];
  if (!laneState) return;

  if (laneState.selectedCardId && laneState.selectedCardId !== cardId) {
    const prev = laneState.items.find((it) => it.id === laneState.selectedCardId);
    if (prev) applyCardSelectedVisual(prev, false);
  }

  laneState.selectedCardId = cardId;
  const current = laneState.items.find((it) => it.id === cardId && !it.sorted);
  if (current) {
    applyCardSelectedVisual(current, true);
    speakCardLabel(current);
  } else {
    laneState.selectedCardId = null;
  }
  updateSelectionHintUI(laneKey);
}

function toggleCardSelection(laneKey, cardId) {
  if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') return;
  const laneState = gameState.lanes[laneKey];
  if (!laneState) return;

  try { sfx.playClick(); } catch (_) {}

  if (laneState.selectedCardId === cardId) {
    const prev = laneState.items.find((it) => it.id === cardId);
    if (prev) applyCardSelectedVisual(prev, false);
    laneState.selectedCardId = null;
    updateSelectionHintUI(laneKey);
  } else {
    selectCardForLane(laneKey, cardId);
  }
}

// ============================================================================
// INFO KILAT MICRO-TOAST (Non-Blocking Pembelajaran "Mengapa" Saat Pilah)
// ============================================================================

function showInfoKilatToast(laneKey, noteText) {
  const cleanNote = String(noteText || '').trim();
  if (!cleanNote) return;

  const laneState = gameState.lanes[laneKey];
  const toastWrap = document.getElementById(`conveyor-info-toast-${laneKey}`);
  if (!laneState || !toastWrap) return;

  const textSpan = toastWrap.querySelector('[data-info-toast-text="true"]');
  if (textSpan) {
    textSpan.textContent = `Info Kilat: ${cleanNote}`;
  }

  if (laneState.infoToastTimerId !== null) {
    cancelScheduledTimeout(laneState.infoToastTimerId);
    laneState.infoToastTimerId = null;
  }

  toastWrap.classList.remove('hidden');
  toastWrap.classList.add('flex');

  laneState.infoToastTimerId = scheduleTimeout(() => {
    laneState.infoToastTimerId = null;
    toastWrap.classList.add('hidden');
    toastWrap.classList.remove('flex');
  }, 2600);
}

// ============================================================================
// EVALUASI PILAH, SKOR, UMPAN BALIK KARAKTER & REVIEW LOG
// ============================================================================

function findBinMeta(pack, binId) {
  if (!pack || !Array.isArray(pack.bins)) return null;
  return pack.bins.find((b) => b.id === binId) || null;
}

function evaluateSort(item, chosenBinId, laneKey) {
  if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') return;
  if (!item || item.sorted) return;

  item.sorted = true;
  item.dragPointerId = null;

  const laneState = gameState.lanes[laneKey];
  const laneEl = getLaneEl(laneKey);
  const binsContainer = getBinsContainerEl(laneKey);
  if (!laneState) return;

  if (laneState.selectedCardId === item.id) {
    laneState.selectedCardId = null;
    updateSelectionHintUI(laneKey);
  }

  const pack = getCurrentPack();
  const chosenBinEl = binsContainer
    ? binsContainer.querySelector(`[data-conveyor-bin="true"][data-bin-id="${chosenBinId}"]`)
    : null;

  const isCorrect = chosenBinId === item.binId;

  if (isCorrect) {
    laneState.correctCount += 1;
    laneState.sortedCount += 1;
    laneState.streak += 1;
    if (laneState.streak > laneState.bestStreak) {
      laneState.bestStreak = laneState.streak;
    }
    laneState.binCounts[chosenBinId] = (laneState.binCounts[chosenBinId] || 0) + 1;

    let points = 10;
    let popLabel = '+10';
    let fxTone = 'good';

    if (laneState.streak >= 6) {
      points = 30;
      popLabel = '+30 ⚡ TURBO!';
      fxTone = 'combo';
    } else if (laneState.streak >= 3) {
      points = 20;
      popLabel = '+20 🔥';
      fxTone = 'combo';
    }

    laneState.score += points;

    try {
      if (laneState.streak >= 3) {
        sfx.playCombo(laneState.streak);
      } else {
        sfx.playPop();
      }
    } catch (_) {}

    if (item.el && item.el.parentNode) {
      item.el.remove();
    }
    laneState.items = laneState.items.filter((it) => it.id !== item.id);

    updateBinCountBadgeUI(laneKey, chosenBinId);

    if (chosenBinEl) {
      triggerBinHappyFx(chosenBinEl, laneKey, chosenBinId);
      const burstKind = laneState.streak >= 3 ? 'stars' : 'sparkles';
      const burstCount = laneState.streak >= 3 ? 14 : 9;
      const targetContainer = laneEl || document.body;
      scheduleFxTimeout(() => {
        if (!gameState.isRunning || gameState.isPaused || !chosenBinEl.isConnected) return;
        try {
          runTrackedArcadeFx(() => {
            spawnBurst(chosenBinEl, {
              kind: burstKind,
              count: burstCount,
              container: targetContainer
            });
            spawnFloatText(chosenBinEl, popLabel, {
              tone: fxTone,
              container: targetContainer
            });
          });
        } catch (_) {}
      }, 0);
    }

    if (item.note) {
      showInfoKilatToast(laneKey, item.note);
    }

    if (gameState.mode === 'coop') {
      checkCoopStarMilestones(laneState.score);
    }
  } else {
    laneState.wrongCount += 1;
    laneState.streak = 0;
    laneState.score = Math.max(0, laneState.score - 5);

    const chosenMeta = findBinMeta(pack, chosenBinId);
    const correctMeta = findBinMeta(pack, item.binId);

    gameState.reviewLog.push({
      label: item.label,
      icon: item.icon || '📦',
      chosenBinLabel: chosenMeta ? chosenMeta.label : chosenBinId,
      correctBinLabel: correctMeta ? correctMeta.label : item.binId,
      note: item.note || pack.ruleHint || '',
      team: laneKey,
      kind: 'wrong'
    });

    try { sfx.playWrong(); } catch (_) {}

    if (item.el) {
      item.el.style.pointerEvents = 'none';
      item.el.classList.add('ring-4', 'ring-rose-500', 'opacity-70');
      const elToRemove = item.el;
      scheduleTimeout(() => {
        if (elToRemove.parentNode) elToRemove.remove();
      }, 220);
    }
    laneState.items = laneState.items.filter((it) => it.id !== item.id);

    if (chosenBinEl) {
      triggerBinWrongFx(chosenBinEl, laneKey, chosenBinId);
      const targetContainer = laneEl || document.body;
      scheduleFxTimeout(() => {
        if (!gameState.isRunning || gameState.isPaused || !chosenBinEl.isConnected) return;
        try {
          runTrackedArcadeFx(() => {
            spawnFloatText(chosenBinEl, '−5', {
              tone: 'oops',
              container: targetContainer
            });
          });
        } catch (_) {}
      }, 0);
    }

    if (item.note) {
      showInfoKilatToast(laneKey, item.note);
    }
  }

  updateScoresAndHudUI();
}

function handleCardOverflow(item, laneKey) {
  if (!item || item.sorted) return;
  item.sorted = true;
  item.dragPointerId = null;

  const laneState = gameState.lanes[laneKey];
  const beltEl = getBeltEl(laneKey);
  const pack = getCurrentPack();

  if (laneState) {
    laneState.missedCount += 1;
    laneState.streak = 0;
    if (laneState.selectedCardId === item.id) {
      laneState.selectedCardId = null;
      updateSelectionHintUI(laneKey);
    }
  }

  const correctMeta = findBinMeta(pack, item.binId);
  gameState.reviewLog.push({
    label: item.label,
    icon: item.icon || '📦',
    chosenBinLabel: 'Terlewat',
    correctBinLabel: correctMeta ? correctMeta.label : item.binId,
    note: item.note || pack.ruleHint || '',
    team: laneKey,
    kind: 'missed'
  });

  if (item.el && item.el.parentNode) {
    item.el.remove();
  }

  if (beltEl) {
    spawnOverflowToastFx(beltEl);
  }

  updateScoresAndHudUI();
}

// ============================================================================
// EFEK VISUAL KARAKTER KERANJANG (Happy Chomp ^_^, Wrong Wince >_<, Toast)
// ============================================================================

function triggerBinHappyFx(binEl, laneKey, binId) {
  setBinFaceMood(binEl, 'happy');
  binEl.classList.remove('arcade-pop');
  binEl.classList.add('arcade-pop', 'scale-105', 'ring-4', 'ring-white', 'brightness-110');
  scheduleTimeout(() => {
    binEl.classList.remove('arcade-pop', 'scale-105', 'ring-4', 'ring-white', 'brightness-110');
    setBinFaceMood(binEl, 'idle');
    if (laneKey && binId) updateBinHoverHighlight(laneKey, binId);
  }, 420);
}

function triggerBinWrongFx(binEl, laneKey, binId) {
  setBinFaceMood(binEl, 'wrong');
  binEl.classList.remove('arcade-wiggle');
  binEl.classList.add('ring-4', 'ring-rose-500', 'arcade-wiggle');
  scheduleTimeout(() => {
    binEl.classList.remove('ring-4', 'ring-rose-500', 'arcade-wiggle');
    setBinFaceMood(binEl, 'idle');
    if (laneKey && binId) updateBinHoverHighlight(laneKey, binId);
  }, 460);
}

function spawnOverflowToastFx(beltEl) {
  const toast = document.createElement('div');
  toast.setAttribute('data-conveyor-fx', 'true');
  toast.className = 'pointer-events-none absolute right-12 bottom-5 z-30 text-xs sm:text-sm font-black px-2.5 py-1 rounded-full bg-amber-100 border-2 border-amber-500 text-amber-950 shadow-md transition-all duration-500 ease-out';
  toast.textContent = '⚠ Terlewat';
  toast.style.opacity = '0.95';
  toast.style.transform = 'translate3d(0, 0, 0)';
  beltEl.appendChild(toast);

  scheduleTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translate3d(0, -24px, 0)';
  }, 24);

  scheduleTimeout(() => {
    if (toast.parentNode) toast.remove();
  }, 560);
}

function checkCoopStarMilestones(score) {
  const { star1, star2, star3 } = getStarThresholds(gameState.duration);
  let stars = 0;
  if (score >= star3) stars = 3;
  else if (score >= star2) stars = 2;
  else if (score >= star1) stars = 1;

  if (stars > gameState.coopStarsReached) {
    gameState.coopStarsReached = stars;
    try { sfx.playCombo(stars * 3); } catch (_) {}
  }
}

// ============================================================================
// LOOP ANIMASI & FISIKA KONVEYOR (Clamped dt <= 0.05s + Roda Gigi SVG Berputar)
// ============================================================================

function tick(now) {
  if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') {
    rafId = null;
    return;
  }

  const ts = typeof now === 'number' ? now : (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const rawDt = lastFrameTs > 0 ? (ts - lastFrameTs) / 1000 : 0.016;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  lastFrameTs = ts;

  const prevSec = Math.ceil(gameState.timeLeft);
  gameState.timeLeft = Math.max(0, gameState.timeLeft - dt);
  if (Math.ceil(gameState.timeLeft) !== prevSec || gameState.timeLeft === 0) {
    updateTimerUI();
  }

  if (gameState.timeLeft <= 0) {
    finishRound();
    return;
  }

  const speedCfg = SPEED_CONFIG[gameState.speed] || SPEED_CONFIG.normal;
  const isDuel = gameState.mode === 'duel';
  const beltSpeed = isDuel ? speedCfg.duelBeltSpeed : speedCfg.coopBeltSpeed;
  const spawnInterval = isDuel ? speedCfg.duelSpawnSec : speedCfg.coopSpawnSec;
  const minActive = isDuel ? 2 : 4;

  getActiveLaneKeys().forEach((laneKey) => {
    const laneState = gameState.lanes[laneKey];
    const beltEl = getBeltEl(laneKey);
    if (!beltEl || !laneState) return;

    const { width: beltW } = getBeltSize(beltEl);

    // Animasikan garis sabuk + putar kedua roda gigi SVG seirama beltOffsetPx
    laneState.beltOffsetPx = (laneState.beltOffsetPx + beltSpeed * dt) % 96;
    laneState.cogAngleDeg = (laneState.cogAngleDeg + beltSpeed * dt * 2.4) % 360;

    const stripesEl = document.getElementById(`conveyor-belt-stripes-${laneKey}`);
    if (stripesEl) {
      stripesEl.style.backgroundPosition = `${laneState.beltOffsetPx.toFixed(1)}px 0`;
    }

    const cogTransform = `rotate(${laneState.cogAngleDeg.toFixed(1)}deg)`;
    const leftCog = document.getElementById(`conveyor-cog-left-${laneKey}`);
    const rightCog = document.getElementById(`conveyor-cog-right-${laneKey}`);
    if (leftCog) leftCog.style.transform = cogTransform;
    if (rightCog) rightCog.style.transform = cogTransform;

    // Spawn terjadwal & jaga sabuk tidak pernah kosong
    laneState.spawnAccumulator += dt;
    if (laneState.spawnAccumulator >= spawnInterval) {
      const spawned = spawnCard(laneKey);
      if (spawned) {
        laneState.spawnAccumulator -= spawnInterval;
      } else {
        laneState.spawnAccumulator = spawnInterval * 0.75;
      }
    }

    const activeCount = laneState.items.filter((it) => !it.sorted).length;
    if (activeCount < minActive) {
      spawnCard(laneKey);
    }

    let hasCardNearExit = false;
    const nextItems = [];
    for (let i = 0; i < laneState.items.length; i++) {
      const item = laneState.items[i];
      if (item.sorted) continue;

      if (item.dragPointerId !== null) {
        nextItems.push(item);
        continue;
      }

      item.x += beltSpeed * dt;

      if (item.x + item.width > beltW * 0.78) {
        hasCardNearExit = true;
      }

      if (item.x > beltW + 18) {
        handleCardOverflow(item, laneKey);
      } else {
        if (item.el) {
          item.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0)`;
        }
        nextItems.push(item);
      }
    }
    laneState.items = nextItems;

    const lampEl = document.getElementById(`conveyor-caution-lamp-${laneKey}`);
    if (lampEl) {
      lampEl.classList.toggle('bg-rose-600', hasCardNearExit);
      lampEl.classList.toggle('text-white', hasCardNearExit);
      lampEl.classList.toggle('bg-amber-950', !hasCardNearExit);
      lampEl.classList.toggle('text-amber-200', !hasCardNearExit);
    }
  });

  rafId = requestAnimationFrame(tick);
}

// ============================================================================
// PEMBARUAN HUD (SKOR, KOMBO, TIMER, BINTANG KOLABORASI)
// ============================================================================

function updateComboBadge(elId, streak) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (streak >= 6) {
    el.textContent = `×3 TURBO! (${streak})`;
    el.className = 'arcade-display text-xs font-black px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 border border-amber-600 shadow-sm animate-pulse';
  } else if (streak >= 3) {
    el.textContent = `×2 COMBO (${streak})`;
    el.className = 'arcade-display text-xs font-black px-2 py-0.5 rounded-full bg-amber-300 text-slate-950 border border-amber-500 shadow-sm';
  } else {
    el.className = 'hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-300 text-slate-950';
  }
}

function updateScoresAndHudUI() {
  const redScoreEl = document.getElementById('conveyor-score-red');
  const blueScoreEl = document.getElementById('conveyor-score-blue');
  const coopScoreEl = document.getElementById('conveyor-score-coop');

  if (redScoreEl) redScoreEl.textContent = String(gameState.lanes.red.score);
  if (blueScoreEl) blueScoreEl.textContent = String(gameState.lanes.blue.score);
  if (coopScoreEl) coopScoreEl.textContent = String(gameState.lanes.coop.score);

  updateComboBadge('conveyor-combo-red', gameState.lanes.red.streak);
  updateComboBadge('conveyor-combo-blue', gameState.lanes.blue.streak);
  updateComboBadge('conveyor-combo-coop', gameState.lanes.coop.streak);

  const { star1, star2, star3 } = getStarThresholds(gameState.duration);
  const coopScore = gameState.lanes.coop.score;
  const pct = Math.min(100, Math.round((coopScore / Math.max(1, star3)) * 100));

  const bar = document.getElementById('conveyor-star-progress-bar');
  if (bar) bar.style.width = `${pct}%`;

  const goalText = document.getElementById('conveyor-star-goal-text');
  if (goalText) goalText.textContent = `Target 3⭐: ${star3} poin`;

  const starEls = [
    { id: 'conveyor-star-1', threshold: star1 },
    { id: 'conveyor-star-2', threshold: star2 },
    { id: 'conveyor-star-3', threshold: star3 }
  ];
  starEls.forEach(({ id, threshold }) => {
    const el = document.getElementById(id);
    if (!el) return;
    const unlocked = coopScore >= threshold;
    el.className = unlocked
      ? 'opacity-100 scale-125 drop-shadow transition-all duration-300'
      : 'opacity-30 transition-all duration-300';
  });
}

function updateTimerUI() {
  const timerEl = document.getElementById('conveyor-timer-display');
  const timerPill = document.getElementById('conveyor-timer-pill');
  const barDuel = document.getElementById('conveyor-timer-bar-duel');
  const secLeft = Math.ceil(gameState.timeLeft);

  if (timerEl) {
    timerEl.textContent = formatTimer(gameState.timeLeft);
    timerEl.className = secLeft <= 10
      ? 'arcade-display text-lg sm:text-2xl font-black tabular-nums text-rose-700 animate-pulse'
      : 'arcade-display text-lg sm:text-2xl font-black tabular-nums text-amber-900';
  }
  if (timerPill) {
    timerPill.className = secLeft <= 10
      ? 'flex items-center gap-2 px-3 py-0.5 rounded-2xl bg-rose-100 border-2 border-rose-400 shadow-sm shrink-0'
      : 'flex items-center gap-2 px-3 py-0.5 rounded-2xl bg-amber-50 border-2 border-amber-300 shadow-sm shrink-0';
  }
  if (barDuel) {
    const pct = Math.max(0, Math.min(100, (gameState.timeLeft / Math.max(1, gameState.duration)) * 100));
    barDuel.style.width = `${pct.toFixed(1)}%`;
  }
}

// ============================================================================
// MODE JEDA & BAHAS GURU
// ============================================================================

function updatePauseButtonUI(paused) {
  const btn = document.getElementById('btn-conveyor-pause');
  if (!btn) return;
  if (paused) {
    btn.innerHTML = '<i class="fas fa-play"></i> <span class="hidden md:inline">Lanjut</span>';
    btn.className = 'arcade-display px-2.5 py-1.5 rounded-xl text-xs font-black text-emerald-950 bg-emerald-200 hover:bg-emerald-300 border border-emerald-400 transition-all flex items-center gap-1.5 cursor-pointer';
  } else {
    btn.innerHTML = '<i class="fas fa-pause"></i> <span class="hidden md:inline">Jeda &amp; Bahas</span>';
    btn.className = 'arcade-display px-2.5 py-1.5 rounded-xl text-xs font-black text-amber-950 bg-amber-200 hover:bg-amber-300 border border-amber-400 transition-all flex items-center gap-1.5 cursor-pointer';
  }
}

function buildBinLegendHtml(pack) {
  const bins = Array.isArray(pack.bins) ? pack.bins : [];
  return bins.map((bin) => {
    const palette = getBinPalette(bin.color);
    return `
      <div class="p-2.5 rounded-xl border-2 flex items-start gap-2.5 ${palette.legend}">
        <span class="text-2xl leading-none shrink-0" aria-hidden="true">${escapeHtml(bin.icon || '🧺')}</span>
        <div class="min-w-0">
          <div class="arcade-display text-xs sm:text-sm font-black uppercase tracking-tight">${escapeHtml(bin.label)}</div>
          <div class="text-xs font-semibold opacity-90 leading-snug mt-0.5">${escapeHtml(bin.hint || '')}</div>
        </div>
      </div>
    `;
  }).join('');
}

function buildReviewLogHtml() {
  if (!Array.isArray(gameState.reviewLog) || gameState.reviewLog.length === 0) {
    return '<p class="text-xs sm:text-sm text-emerald-800 font-bold">👏 Belum ada kesalahan pilah — murid sudah sangat teliti!</p>';
  }

  const recent = gameState.reviewLog.slice(-10).reverse();
  return `
    <div class="space-y-2 max-h-52 overflow-y-auto pr-1">
      ${recent.map((entry) => {
        const isMissed = entry.kind === 'missed' || entry.chosenBinLabel === 'Terlewat';
        const cardCls = isMissed
          ? 'bg-amber-50 border-amber-300'
          : 'bg-rose-50 border-rose-300';
        const statusBadge = isMissed
          ? '<span class="px-2 py-0.5 rounded-md bg-amber-200 text-amber-950 font-black text-xs">⚠ Terlewat</span>'
          : `<span class="px-2 py-0.5 rounded-md bg-rose-200 text-rose-950 font-black text-xs">❌ ${escapeHtml(entry.chosenBinLabel)}</span>`;
        const teamTag = getTeamLabel(entry.team);

        return `
          <div class="p-2.5 rounded-xl border ${cardCls} space-y-1 text-left">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="font-black text-slate-900 text-xs sm:text-sm">
                ${escapeHtml(entry.icon || '📦')} ${escapeHtml(entry.label)}
                <span class="text-xs font-semibold text-slate-500 ml-1">(${escapeHtml(teamTag)})</span>
              </span>
              <div class="flex items-center gap-1.5">
                ${statusBadge}
                <span class="px-2 py-0.5 rounded-md bg-emerald-200 text-emerald-950 font-black text-xs">
                  ✅ ${escapeHtml(entry.correctBinLabel)}
                </span>
              </div>
            </div>
            ${entry.note ? `<p class="text-xs text-slate-700 font-medium leading-snug">💬 ${escapeHtml(entry.note)}</p>` : ''}
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function toggleTeacherPause(forceState) {
  if (gameState.phase === 'finished') return;

  const nextPaused = typeof forceState === 'boolean' ? forceState : !gameState.isPaused;
  gameState.isPaused = nextPaused;
  try { sfx.playClick(); } catch (_) {}

  const modal = document.getElementById('conveyor-pause-modal');
  updatePauseButtonUI(nextPaused);

  if (nextPaused) {
    stopLoop();
    clearPendingFxTimeouts();
    Array.from(dragSessions.keys()).forEach((pid) => cancelSingleDragSession(pid));
    gameState.phase = 'paused';

    const pack = getCurrentPack();
    const promptEl = document.getElementById('conveyor-pause-prompt');
    const hintEl = document.getElementById('conveyor-pause-rule-hint');
    const legendEl = document.getElementById('conveyor-pause-bin-legend');
    const reviewEl = document.getElementById('conveyor-pause-review-list');

    if (promptEl) promptEl.textContent = `🎯 ${pack.prompt}`;
    if (hintEl) hintEl.textContent = pack.ruleHint || 'Bahas aturan pengelompokan bersama murid di kelas.';
    if (legendEl) legendEl.innerHTML = buildBinLegendHtml(pack);
    if (reviewEl) reviewEl.innerHTML = buildReviewLogHtml();

    if (modal) modal.classList.remove('hidden');
  } else {
    if (modal) modal.classList.add('hidden');
    gameState.phase = 'playing';
    gameState.isRunning = true;
    lastFrameTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }
  }
}

// ============================================================================
// AKHIR RONDE, PODIUM JUARA TV (renderVictoryPodium) & SALIN REKAP FORMATIF
// ============================================================================

function finishRound() {
  stopLoop();
  Array.from(dragSessions.keys()).forEach((pid) => cancelSingleDragSession(pid));
  gameState.isRunning = false;
  gameState.isPaused = false;
  gameState.phase = 'finished';

  try { sfx.playVictory(); } catch (_) {}
  try { sfx.playCrowdCheer(); } catch (_) {}
  try { runTrackedArcadeFx(() => launchConfetti()); } catch (_) {}

  const modal = document.getElementById('conveyor-victory-modal');
  const contentEl = document.getElementById('conveyor-victory-content');
  const pack = getCurrentPack();

  let title = 'RONDE SELESAI!';
  let subtitle = '';
  let podium = [];
  let stars = 0;
  let innerStatsHtml = '';

  if (gameState.mode === 'duel') {
    const red = gameState.lanes.red;
    const blue = gameState.lanes.blue;
    const redAcc = computeAccuracy(red.correctCount, red.wrongCount);
    const blueAcc = computeAccuracy(blue.correctCount, blue.wrongCount);

    if (red.score > blue.score) {
      title = '🏆 TIM MERAH MENANG!';
      podium = [
        { rank: 1, name: 'Tim Merah', score: `${red.score} Poin`, color: '#ef4444', emoji: '🔴' },
        { rank: 2, name: 'Tim Biru', score: `${blue.score} Poin`, color: '#2563eb', emoji: '🔵' }
      ];
    } else if (blue.score > red.score) {
      title = '🏆 TIM BIRU MENANG!';
      podium = [
        { rank: 1, name: 'Tim Biru', score: `${blue.score} Poin`, color: '#2563eb', emoji: '🔵' },
        { rank: 2, name: 'Tim Merah', score: `${red.score} Poin`, color: '#ef4444', emoji: '🔴' }
      ];
    } else {
      title = '🤝 HASIL SERI!';
      podium = [
        { rank: 1, name: 'Tim Merah', score: `${red.score} Poin`, color: '#ef4444', emoji: '🔴' },
        { rank: 2, name: 'Tim Biru', score: `${blue.score} Poin`, color: '#2563eb', emoji: '🔵' }
      ];
    }

    subtitle = `Topik: ${pack.title} (${pack.subject}) — Pertandingan pilah kartu penuh semangat dari seluruh murid!`;
    innerStatsHtml = `
      <div id="conveyor-victory-stats" class="grid grid-cols-2 gap-3 text-center">
        <div class="p-3 rounded-2xl bg-rose-50 border-2 border-rose-200 space-y-1">
          <div class="arcade-display text-xs font-black text-rose-700">🔴 TIM MERAH</div>
          <div class="arcade-display text-3xl font-black text-slate-900 tabular-nums">${red.score}</div>
          <div class="text-xs text-slate-700 font-bold">
            Akurasi ${redAcc}% • Kombo ${red.bestStreak}×
          </div>
          <div class="text-xs text-slate-500 font-semibold">
            Terpilah ${red.sortedCount} • Salah ${red.wrongCount} • Terlewat ${red.missedCount}
          </div>
        </div>
        <div class="p-3 rounded-2xl bg-sky-50 border-2 border-sky-200 space-y-1">
          <div class="arcade-display text-xs font-black text-blue-700">🔵 TIM BIRU</div>
          <div class="arcade-display text-3xl font-black text-slate-900 tabular-nums">${blue.score}</div>
          <div class="text-xs text-slate-700 font-bold">
            Akurasi ${blueAcc}% • Kombo ${blue.bestStreak}×
          </div>
          <div class="text-xs text-slate-500 font-semibold">
            Terpilah ${blue.sortedCount} • Salah ${blue.wrongCount} • Terlewat ${blue.missedCount}
          </div>
        </div>
      </div>
    `;
  } else {
    const coop = gameState.lanes.coop;
    const acc = computeAccuracy(coop.correctCount, coop.wrongCount);
    const { star1, star2, star3 } = getStarThresholds(gameState.duration);
    stars = coop.score >= star3 ? 3 : (coop.score >= star2 ? 2 : (coop.score >= star1 ? 1 : 0));

    title = stars >= 3
      ? 'KOLABORASI 3 BINTANG!'
      : (stars === 2 ? 'HEBAT! 2 BINTANG KELAS!' : (stars === 1 ? 'BAGUS! 1 BINTANG KELAS!' : 'TERUS BERLATIH BERSAMA!'));
    subtitle = `Topik: ${pack.title} (${pack.subject}) — Kerja sama pilah kategori murid sangat mengagumkan!`;

    innerStatsHtml = `
      <div id="conveyor-victory-stats" class="space-y-2">
        <div class="grid grid-cols-3 gap-2.5 text-center">
          <div class="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200">
            <div class="text-xs font-black text-emerald-800">SKOR KELAS</div>
            <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${coop.score}</div>
          </div>
          <div class="p-3 rounded-2xl bg-sky-50 border-2 border-sky-200">
            <div class="text-xs font-black text-sky-800">AKURASI</div>
            <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${acc}%</div>
          </div>
          <div class="p-3 rounded-2xl bg-amber-50 border-2 border-amber-200">
            <div class="text-xs font-black text-amber-800">KOMBO TERBAIK</div>
            <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${coop.bestStreak}×</div>
          </div>
        </div>
        <div class="text-xs text-slate-600 font-bold">
          Kartu terpilah: ${coop.sortedCount} • Salah keranjang: ${coop.wrongCount} • Terlewat: ${coop.missedCount} • Bintang: ${stars}/3
        </div>
      </div>
    `;
  }

  const reviewBlockHtml = `
    <div id="conveyor-victory-review" class="mt-4 bg-white p-3.5 rounded-2xl border-2 border-amber-200 text-left space-y-2 shadow-sm">
      <div class="text-xs font-black text-amber-800 uppercase tracking-widest">
        📚 Catatan Refleksi Guru
      </div>
      <div class="text-xs sm:text-sm text-slate-700 font-semibold">${escapeHtml(pack.ruleHint)}</div>
      <div class="pt-1">${buildReviewLogHtml()}</div>
    </div>
  `;

  if (contentEl) {
    contentEl.innerHTML = renderVictoryPodium({
      title,
      subtitle,
      podium,
      stars,
      statsHtml: `${innerStatsHtml}${reviewBlockHtml}`,
      primaryBtnId: 'btn-conveyor-play-again',
      primaryLabel: '🔄 Mainkan Ronde Baru',
      copyBtnId: 'btn-conveyor-copy-recap',
      copyLabel: '📋 Salin Rekap Nilai Formatif'
    });

    const heading = contentEl.querySelector('h2');
    if (heading) heading.id = 'conveyor-victory-title';
    const sub = contentEl.querySelector('p');
    if (sub && !sub.id) sub.id = 'conveyor-victory-subtitle';
  }

  if (modal) modal.classList.remove('hidden');
}

function buildFormativeRecapText() {
  const pack = getCurrentPack();
  const dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const speedLabel = SPEED_CONFIG[gameState.speed]?.label || 'Normal';
  const diffLabel = gameState.difficulty === 'hots' ? 'HOTS' : 'Mudah';
  const binNames = (pack.bins || []).map((b) => b.label).join(' / ');

  let resultBlock = '';
  if (gameState.mode === 'duel') {
    const red = gameState.lanes.red;
    const blue = gameState.lanes.blue;
    const winner = red.score > blue.score
      ? 'Tim Merah (🔴)'
      : (blue.score > red.score ? 'Tim Biru (🔵)' : 'Seri (🤝)');
    resultBlock = [
      `🔴 Tim Merah: ${red.score} Poin (Terpilah ${red.sortedCount}, Akurasi ${computeAccuracy(red.correctCount, red.wrongCount)}%, Kombo ${red.bestStreak}×)`,
      `🔵 Tim Biru: ${blue.score} Poin (Terpilah ${blue.sortedCount}, Akurasi ${computeAccuracy(blue.correctCount, blue.wrongCount)}%, Kombo ${blue.bestStreak}×)`,
      `🥇 Pemenang: ${winner}`
    ].join('\n');
  } else {
    const coop = gameState.lanes.coop;
    const { star1, star2, star3 } = getStarThresholds(gameState.duration);
    const stars = coop.score >= star3 ? 3 : (coop.score >= star2 ? 2 : (coop.score >= star1 ? 1 : 0));
    resultBlock = [
      `🤝 Skor Kolaborasi Murid: ${coop.score} Poin (${coop.sortedCount} kartu terpilah)`,
      `⭐ Pencapaian Bintang Kelas: ${stars}/3 Bintang`,
      `🎯 Akurasi: ${computeAccuracy(coop.correctCount, coop.wrongCount)}% | Kombo Terbaik: ${coop.bestStreak}×`
    ].join('\n');
  }

  const wrongEntries = gameState.reviewLog
    .filter((entry) => entry.kind === 'wrong')
    .slice(-5)
    .map((entry) => `${entry.label} (seharusnya ${entry.correctBinLabel})`);
  const missedCountTotal = gameState.reviewLog.filter((entry) => entry.kind === 'missed').length;

  const reviewLine = wrongEntries.length > 0
    ? `🔍 Materi Penguatan Murid (Salah Pilah): ${wrongEntries.join('; ')}${missedCountTotal > 0 ? ` | Terlewat: ${missedCountTotal}` : ''}`
    : (missedCountTotal > 0
      ? `✅ Akurasi Murid Sangat Baik (tanpa salah keranjang; kartu terlewat: ${missedCountTotal}).`
      : '✅ Ketelitian Murid: Sangat baik, semua kartu terpilah tepat tanpa kesalahan.');

  const orgName = (typeof window !== 'undefined' && window.state?.settings?.nama_kkg)
    ? window.state.settings.nama_kkg
    : 'Portal KKG';

  return [
    '📦 REKAP FORMATIF: KONVEYOR PILAH KILAT',
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    `📅 Tanggal: ${dateStr}`,
    `🎓 Jenjang: ${FASE_LABELS[gameState.fase] || gameState.fase}`,
    `📘 Mata Pelajaran: ${pack.subject}`,
    `🎯 Topik: ${pack.title} (${binNames})`,
    `🕹️ Mode: ${gameState.mode === 'duel' ? 'Duel 2 Tim' : 'Kolaborasi Kelas'} (${diffLabel} • ${speedLabel} • ${gameState.duration} dtk)`,
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    resultBlock,
    reviewLine,
    `💡 Konsep Kunci: ${pack.ruleHint}`,
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    `Pusat Game Edukasi ${orgName}`
  ].join('\n');
}

function fallbackCopyText(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

function showCopySuccessUI() {
  try { sfx.playCorrect(); } catch (_) {}
  const btn = document.getElementById('btn-conveyor-copy-recap');
  if (btn) {
    btn.textContent = '✅ Rekap Nilai Berhasil Disalin!';
    scheduleTimeout(() => {
      const currentBtn = document.getElementById('btn-conveyor-copy-recap');
      if (currentBtn) {
        currentBtn.textContent = '📋 Salin Rekap Nilai Formatif';
      }
    }, 2500);
  }
}

function copyFormativeRecap() {
  const text = buildFormativeRecapText();
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).then(() => {
      showCopySuccessUI();
    }).catch(() => {
      if (fallbackCopyText(text)) {
        showCopySuccessUI();
      } else if (typeof window !== 'undefined' && window.showToast) {
        window.showToast('Gagal menyalin rekap. Silakan salin secara manual.', 'error');
      }
    });
  } else if (fallbackCopyText(text)) {
    showCopySuccessUI();
  }
}
