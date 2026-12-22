/**
 * meteor-tap.js — Game #1: Tepuk Meteor & Balon Kategori (72" IFP Arcade)
 * Permainan multi-touch Kurikulum Merdeka SD (Fase A, B, C) dirancang khusus
 * untuk Interactive Flat Panel (IFP) 72 inci di kelas:
 * 1. Dua Mode Bermain: Duel 2 Tim (Merah vs Biru) & Kolaborasi Kelas (1–3 Bintang).
 * 2. Dua Tema Visual WOW: Meteor Angkasa (asteroid SVG + ekor api + maskot Astro)
 *    & Balon Ceria (langit cerah + balon helium 3D SVG + pita melambai).
 * 3. Ergonomi Zona Jangkauan 70% Bawah + cek tumbukan 2D (dx, dy) anti tumpang tindih.
 * 4. Jenjang Kesulitan (Mudah / Sedang / HOTS) + Generator Paket Kustom AI.
 * 5. Multi-Touch simultan berbasis pointerdown + aksesibilitas keyboard + baca suara TTS.
 * 6. Mode Jeda & Bahas Guru + Podium Juara + Salin Rekap Nilai Formatif.
 */

import { sfx, launchConfetti } from './audio.js';
import {
  renderMascot,
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  renderTeacherDiscussModal,
  cleanupArcadeFx
} from './arcade-fx.js';
import { api } from '../../api.js';
import {
  METEOR_CATEGORY_BANK,
  getMeteorPacksByFase,
  getMeteorPack,
  sampleMeteorItem,
  normalizeMeteorPack
} from './meteor-bank.js';

// ============================================================================
// KONFIGURASI STATIS
// ============================================================================

const AI_PACKS_STORAGE_KEY = 'kkg_meteor_ai_packs';
const MAX_STORED_AI_PACKS = 5;

const FASE_LABELS = {
  'fase-a': 'Fase A (Kelas 1–2 SD)',
  'fase-b': 'Fase B (Kelas 3–4 SD)',
  'fase-c': 'Fase C (Kelas 5–6 SD)'
};

const DIFFICULTY_LABELS = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  hots: 'HOTS'
};

// Kapasitas item seimbang agar kartu panjang pada Mode Duel tidak saling bertumpuk
const SPEED_CONFIG = {
  slow: {
    label: 'Santai',
    speedScale: 0.68,
    duelSpawnSec: 1.95,
    coopSpawnSec: 1.30,
    duelMaxItems: 4,
    coopMaxItems: 7
  },
  normal: {
    label: 'Normal',
    speedScale: 1.0,
    duelSpawnSec: 1.32,
    coopSpawnSec: 0.90,
    duelMaxItems: 5,
    coopMaxItems: 9
  },
  fast: {
    label: 'Kilat',
    speedScale: 1.35,
    duelSpawnSec: 1.02,
    coopSpawnSec: 0.66,
    duelMaxItems: 6,
    coopMaxItems: 11
  }
};

const SUBJECT_BADGE_NIGHT = {
  Matematika: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  IPAS: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  'Bahasa Indonesia': 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  'Bahasa Inggris': 'bg-violet-500/20 text-violet-200 border-violet-400/40',
  'Pendidikan Pancasila': 'bg-rose-500/20 text-rose-200 border-rose-400/40'
};

const SUBJECT_BADGE_DAY = {
  Matematika: 'bg-amber-100 text-amber-900 border-amber-400',
  IPAS: 'bg-emerald-100 text-emerald-900 border-emerald-400',
  'Bahasa Indonesia': 'bg-sky-100 text-sky-900 border-sky-400',
  'Bahasa Inggris': 'bg-violet-100 text-violet-900 border-violet-400',
  'Pendidikan Pancasila': 'bg-rose-100 text-rose-900 border-rose-400'
};

// Palet acak bersama untuk target & pengecoh (warna tidak membocorkan jawaban)
const METEOR_ROCK_PALETTES = [
  {
    rockLight: '#fb923c',
    rockMid: '#ea580c',
    rockDark: '#7c2d12',
    crater: '#9a3412',
    rim: '#fed7aa',
    tailOuter: '#ea580c',
    tailMid: '#fb923c',
    tailCore: '#fef08a',
    burst: ['#fef08a', '#fb923c', '#f97316', '#fde047']
  },
  {
    rockLight: '#c084fc',
    rockMid: '#9333ea',
    rockDark: '#4c1d95',
    crater: '#581c87',
    rim: '#f3e8ff',
    tailOuter: '#9333ea',
    tailMid: '#e879f9',
    tailCore: '#fdf4ff',
    burst: ['#f5d0fe', '#e879f9', '#a855f7', '#fde047']
  },
  {
    rockLight: '#38bdf8',
    rockMid: '#0284c7',
    rockDark: '#0c4a6e',
    crater: '#075985',
    rim: '#e0f2fe',
    tailOuter: '#0284c7',
    tailMid: '#38bdf8',
    tailCore: '#e0f2fe',
    burst: ['#bae6fd', '#38bdf8', '#0ea5e9', '#fde047']
  },
  {
    rockLight: '#34d399',
    rockMid: '#059669',
    rockDark: '#064e3b',
    crater: '#065f46',
    rim: '#d1fae5',
    tailOuter: '#059669',
    tailMid: '#34d399',
    tailCore: '#ecfdf5',
    burst: ['#a7f3d0', '#34d399', '#10b981', '#fde047']
  },
  {
    rockLight: '#fb7185',
    rockMid: '#e11d48',
    rockDark: '#881337',
    crater: '#9f1239',
    rim: '#ffe4e6',
    tailOuter: '#e11d48',
    tailMid: '#fb7185',
    tailCore: '#fef08a',
    burst: ['#fecdd3', '#fb7185', '#f43f5e', '#fde047']
  }
];

// 3 bentuk batu asteroid bergerigi agar meteor terasa hidup & bergaya ilustrasi
const METEOR_ROCK_SHAPES = [
  {
    path: 'M 32 14 L 68 8 L 104 12 L 136 28 L 148 56 L 142 88 L 118 108 L 78 114 L 38 106 L 16 84 L 12 50 L 20 26 Z',
    craters: [
      { cx: 40, cy: 36, r: 9 },
      { cx: 120, cy: 40, r: 7 },
      { cx: 112, cy: 88, r: 8 },
      { cx: 46, cy: 86, r: 6 }
    ]
  },
  {
    path: 'M 26 20 L 62 10 L 98 10 L 132 22 L 148 48 L 144 82 L 124 106 L 84 114 L 42 110 L 18 90 L 10 58 L 16 32 Z',
    craters: [
      { cx: 36, cy: 44, r: 8 },
      { cx: 124, cy: 48, r: 9 },
      { cx: 52, cy: 92, r: 7 },
      { cx: 108, cy: 90, r: 6 }
    ]
  },
  {
    path: 'M 34 12 L 76 6 L 116 14 L 142 36 L 150 64 L 136 94 L 106 112 L 66 114 L 30 102 L 14 78 L 14 44 L 22 24 Z',
    craters: [
      { cx: 44, cy: 32, r: 7 },
      { cx: 116, cy: 34, r: 8 },
      { cx: 120, cy: 84, r: 7 },
      { cx: 40, cy: 82, r: 8 }
    ]
  }
];

const BALLOON_PALETTES = [
  {
    light: '#fda4af',
    mid: '#f43f5e',
    deep: '#be123c',
    knot: '#9f1239',
    ribbon: '#fff1f2',
    text: '#ffffff',
    textShadow: '0 2px 4px rgba(136, 19, 55, 0.55)',
    burst: ['#fda4af', '#f43f5e', '#fde047', '#ffffff']
  },
  {
    light: '#fde68a',
    mid: '#f59e0b',
    deep: '#b45309',
    knot: '#92400e',
    ribbon: '#fffbeb',
    text: '#1e293b',
    textShadow: '0 1px 0 rgba(255, 255, 255, 0.7)',
    burst: ['#fef08a', '#f59e0b', '#fb923c', '#ffffff']
  },
  {
    light: '#7dd3fc',
    mid: '#0284c7',
    deep: '#075985',
    knot: '#0c4a6e',
    ribbon: '#f0f9ff',
    text: '#ffffff',
    textShadow: '0 2px 4px rgba(12, 74, 110, 0.55)',
    burst: ['#bae6fd', '#38bdf8', '#0284c7', '#fde047']
  },
  {
    light: '#6ee7b7',
    mid: '#10b981',
    deep: '#047857',
    knot: '#065f46',
    ribbon: '#ecfdf5',
    text: '#ffffff',
    textShadow: '0 2px 4px rgba(6, 78, 59, 0.55)',
    burst: ['#a7f3d0', '#34d399', '#10b981', '#fde047']
  },
  {
    light: '#d8b4fe',
    mid: '#9333ea',
    deep: '#6b21a8',
    knot: '#581c87',
    ribbon: '#faf5ff',
    text: '#ffffff',
    textShadow: '0 2px 4px rgba(88, 28, 135, 0.55)',
    burst: ['#e9d5ff', '#a855f7', '#ec4899', '#fde047']
  },
  {
    light: '#fdba74',
    mid: '#f97316',
    deep: '#c2410c',
    knot: '#9a3412',
    ribbon: '#fff7ed',
    text: '#ffffff',
    textShadow: '0 2px 4px rgba(124, 45, 18, 0.55)',
    burst: ['#fed7aa', '#fb923c', '#f97316', '#fde047']
  }
];

const ITEM_SIZE_PRESETS = {
  short: {
    meteorW: 118,
    meteorH: 96,
    balloonW: 116,
    balloonH: 138,
    textClass: 'text-lg sm:text-2xl font-black'
  },
  medium: {
    meteorW: 142,
    meteorH: 102,
    balloonW: 138,
    balloonH: 146,
    textClass: 'text-base sm:text-xl font-black'
  },
  long: {
    meteorW: 168,
    meteorH: 108,
    balloonW: 162,
    balloonH: 152,
    textClass: 'text-sm sm:text-base font-black'
  }
};

// ============================================================================
// STATE & LIFECYCLE HANDLES
// ============================================================================

function getSafeInitialPack(fase) {
  const list = typeof getMeteorPacksByFase === 'function' ? getMeteorPacksByFase(fase) : [];
  if (Array.isArray(list) && list.length > 0) return list[0];
  if (Array.isArray(METEOR_CATEGORY_BANK) && METEOR_CATEGORY_BANK.length > 0) return METEOR_CATEGORY_BANK[0];
  return {
    id: 'fallback-pack',
    fase: 'fase-a',
    subject: 'IPAS',
    title: 'Kategori Dasar',
    prompt: 'Tepuk objek yang sesuai kategori!',
    ruleHint: 'Bahas bersama murid alasan setiap pilihan yang benar dan pengecoh.',
    visualDefault: 'meteor',
    targets: ['Target'],
    decoys: ['Pengecoh']
  };
}

function createLaneState() {
  return {
    score: 0,
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    wrongCount: 0,
    missedTargets: 0,
    items: [],
    spawnAccumulator: 0,
    parityDeck: []
  };
}

const initialPack = getSafeInitialPack('fase-a');

const gameState = {
  mode: 'duel', // 'duel' | 'coop'
  skin: initialPack.visualDefault === 'balloon' ? 'balloon' : 'meteor',
  fase: initialPack.fase || 'fase-a',
  packId: initialPack.id,
  difficulty: 'sedang', // 'mudah' | 'sedang' | 'hots'
  speed: 'normal', // 'slow' | 'normal' | 'fast'
  duration: 90, // 60 | 90 | 120
  timeLeft: 90,
  phase: 'ready', // 'ready' | 'playing' | 'paused' | 'finished'
  isRunning: false,
  isPaused: false,
  wasRunningBeforeAiModal: false,
  nextItemId: 1,
  coopStarsReached: 0,
  mascotMood: 'idle',
  mascotLabel: 'Ayo tepuk!',
  aiPacks: [],
  lanes: {
    red: createLaneState(),
    blue: createLaneState(),
    coop: createLaneState()
  },
  mistappedDecoys: new Map(), // label -> { label, count, lastTeam }
  missedTargetsLog: new Map() // label -> { label, count }
};

let rafId = null;
let lastFrameTs = 0;
let meteorAbortController = null;
let roundAbortController = null;
let aiRequestAbortController = null;
let mascotResetTimerId = null;
const _pendingTimeouts = new Set();
const _fxRafIds = new Set();

// ============================================================================
// UTILITAS AMAN (XSS Escape, Storage AI Packs, Timer Terkelola, Parity Deck)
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

function clearPendingTimeouts() {
  for (const id of _pendingTimeouts) {
    clearTimeout(id);
  }
  _pendingTimeouts.clear();
  mascotResetTimerId = null;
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
        _pendingTimeouts.delete(id);
        if (typeof cb === 'function') cb(...args);
      }, delay);
      _pendingTimeouts.add(id);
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

function loadStoredAiPacks() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(AI_PACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = [];
    const seenIds = new Set();
    for (const entry of parsed) {
      const normalized = normalizeMeteorPack(entry);
      if (!normalized || seenIds.has(normalized.id)) continue;
      seenIds.add(normalized.id);
      valid.push(normalized);
      if (valid.length >= MAX_STORED_AI_PACKS) break;
    }
    return valid;
  } catch (_) {
    return [];
  }
}

function saveStoredAiPacks(packs) {
  try {
    if (typeof localStorage === 'undefined') return;
    const trimmed = Array.isArray(packs) ? packs.slice(0, MAX_STORED_AI_PACKS) : [];
    localStorage.setItem(AI_PACKS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch (_) {}
}

function persistAiPack(normalizedPack) {
  if (!normalizedPack) return;
  const filtered = gameState.aiPacks.filter((p) => p.id !== normalizedPack.id);
  gameState.aiPacks = [normalizedPack, ...filtered].slice(0, MAX_STORED_AI_PACKS);
  saveStoredAiPacks(gameState.aiPacks);
}

function removeAiPackById(packId) {
  gameState.aiPacks = gameState.aiPacks.filter((p) => p.id !== packId);
  saveStoredAiPacks(gameState.aiPacks);
}

function getAiPacksForFase(fase) {
  return gameState.aiPacks.filter((p) => p.fase === fase);
}

function getCurrentPack() {
  const aiMatch = gameState.aiPacks.find((p) => p.id === gameState.packId);
  if (aiMatch) return aiMatch;
  const resolved = typeof getMeteorPack === 'function' ? getMeteorPack(gameState.packId) : null;
  return resolved || getSafeInitialPack(gameState.fase);
}

function isEnglishPack(pack) {
  return String(pack?.subject || '').toLowerCase().includes('inggris');
}

function getActiveLaneKeys() {
  return gameState.mode === 'duel' ? ['red', 'blue'] : ['coop'];
}

function getArenaEl(laneKey) {
  return document.getElementById(`meteor-arena-${laneKey}`);
}

function getArenaSize(arenaEl) {
  const fallbackW = gameState.mode === 'duel' ? 540 : 1120;
  const fallbackH = 520;
  const w = arenaEl && arenaEl.clientWidth > 80 ? arenaEl.clientWidth : fallbackW;
  const h = arenaEl && arenaEl.clientHeight > 80 ? arenaEl.clientHeight : fallbackH;
  return { width: w, height: h };
}

function getStarThresholds(durationSec) {
  const sec = Math.max(30, Number(durationSec) || 90);
  return {
    star1: Math.round(sec * 1.5),
    star2: Math.round(sec * 3.0),
    star3: Math.round(sec * 4.5)
  };
}

function formatTimer(secondsFloat) {
  const sec = Math.max(0, Math.ceil(secondsFloat));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getSizePreset(label) {
  const len = String(label || '').trim().length;
  if (len <= 6) return ITEM_SIZE_PRESETS.short;
  if (len <= 12) return ITEM_SIZE_PRESETS.medium;
  return ITEM_SIZE_PRESETS.long;
}

function getItemDimensions(label, skin, arenaW) {
  const preset = getSizePreset(label);
  const baseW = skin === 'balloon' ? preset.balloonW : preset.meteorW;
  const baseH = skin === 'balloon' ? preset.balloonH : preset.meteorH;
  // Skalakan proporsional di jalur sempit agar 2–3 kartu tetap leluasa tanpa bertumpuk
  const maxAllowedW = Math.max(96, Math.floor(arenaW * 0.38));
  if (baseW <= maxAllowedW) {
    return { width: baseW, height: baseH, textClass: preset.textClass };
  }
  const scale = Math.max(0.76, maxAllowedW / baseW);
  return {
    width: Math.round(baseW * scale),
    height: Math.round(baseH * scale),
    textClass: preset.textClass
  };
}

// Deck 11-slot (6 target + 5 pengecoh = 54.5% target) agar kedua tim adil & tidak kehabisan target
function drawParityTarget(laneState) {
  if (!laneState.parityDeck || laneState.parityDeck.length === 0) {
    const deck = [true, true, true, true, true, true, false, false, false, false, false];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    for (let i = 2; i < deck.length; i++) {
      if (!deck[i] && !deck[i - 1] && !deck[i - 2]) {
        const swapIdx = deck.findIndex((v, idx) => v === true && idx > i);
        if (swapIdx !== -1) {
          deck[i] = true;
          deck[swapIdx] = false;
        }
      }
    }
    laneState.parityDeck = deck;
  }
  return Boolean(laneState.parityDeck.pop());
}

function sampleUniqueItemForLane(pack, laneState, wantTarget) {
  const activeLabels = new Set(
    laneState.items.filter((it) => !it.tapped).map((it) => String(it.label).trim().toLowerCase())
  );
  let candidate = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const sampled = sampleMeteorItem(pack, wantTarget, gameState.difficulty);
    if (!sampled || !sampled.label) continue;
    candidate = sampled;
    if (!activeLabels.has(String(sampled.label).trim().toLowerCase())) {
      return sampled;
    }
  }
  return candidate || { label: wantTarget ? 'Benar' : 'Salah', isTarget: wantTarget, packId: pack.id };
}

function computeAccuracy(correct, wrong) {
  const total = correct + wrong;
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

// ============================================================================
// CLEANUP LIFECYCLE
// ============================================================================

export function cleanupMeteorTap() {
  stopLoop();
  clearPendingTimeouts();

  if (aiRequestAbortController) {
    aiRequestAbortController.abort();
    aiRequestAbortController = null;
  }
  if (roundAbortController) {
    roundAbortController.abort();
    roundAbortController = null;
  }
  if (meteorAbortController) {
    meteorAbortController.abort();
    meteorAbortController = null;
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
    }
  });

  try {
    cleanupArcadeFx(document);
  } catch (_) {}

  try { sfx.stopSpeech(); } catch (_) {}

  gameState.isRunning = false;
  gameState.isPaused = false;
  gameState.phase = 'ready';
}

export const cleanup = cleanupMeteorTap;

// ============================================================================
// VISUAL WOW: BACKDROP, BALON HELIUM 3D SVG, ASTEROID SVG & MASKOT ASTRO
// ============================================================================

function renderBackdropMarkup(skin) {
  if (skin === 'balloon') {
    return `
      <div
        class="arcade-stage-day absolute inset-0 pointer-events-none select-none overflow-hidden"
        style="background: linear-gradient(180deg, #38bdf8 0%, #bae6fd 58%, #fef3c7 100%);"
      >
        <!-- Matahari tersenyum ceria di kanan atas -->
        <svg
          viewBox="0 0 180 180"
          class="absolute top-2 right-4 sm:right-10 w-28 h-28 sm:w-36 sm:h-36 arcade-bob-gentle opacity-95"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="mb-sun-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
              <stop offset="65%" stop-color="#fde047" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
            </radialGradient>
            <radialGradient id="mb-sun-core" cx="40%" cy="35%" r="60%">
              <stop offset="0%" stop-color="#fef9c3"/>
              <stop offset="55%" stop-color="#facc15"/>
              <stop offset="100%" stop-color="#f59e0b"/>
            </radialGradient>
          </defs>
          <circle cx="90" cy="90" r="84" fill="url(#mb-sun-glow)"/>
          <g stroke="#fbbf24" stroke-width="6" stroke-linecap="round" opacity="0.9">
            <line x1="90" y1="14" x2="90" y2="28"/>
            <line x1="90" y1="152" x2="90" y2="166"/>
            <line x1="14" y1="90" x2="28" y2="90"/>
            <line x1="152" y1="90" x2="166" y2="90"/>
            <line x1="36" y1="36" x2="46" y2="46"/>
            <line x1="134" y1="134" x2="144" y2="144"/>
            <line x1="144" y1="36" x2="134" y2="46"/>
            <line x1="46" y1="134" x2="36" y2="144"/>
          </g>
          <circle cx="90" cy="90" r="42" fill="url(#mb-sun-core)" stroke="#f59e0b" stroke-width="3"/>
          <!-- Wajah matahari ramah -->
          <circle cx="77" cy="84" r="4" fill="#78350f"/>
          <circle cx="103" cy="84" r="4" fill="#78350f"/>
          <circle cx="75.8" cy="82.5" r="1.4" fill="#ffffff"/>
          <circle cx="101.8" cy="82.5" r="1.4" fill="#ffffff"/>
          <ellipse cx="69" cy="92" rx="5.5" ry="3.2" fill="#fb7185" opacity="0.5"/>
          <ellipse cx="111" cy="92" rx="5.5" ry="3.2" fill="#fb7185" opacity="0.5"/>
          <path d="M78 96 Q90 107 102 96" fill="none" stroke="#78350f" stroke-width="3.2" stroke-linecap="round"/>
        </svg>

        <!-- Awan lembut berlapis -->
        <svg viewBox="0 0 1200 220" preserveAspectRatio="none" class="absolute top-4 left-0 w-full h-36 opacity-85" aria-hidden="true">
          <g fill="#ffffff">
            <ellipse cx="140" cy="86" rx="76" ry="26" opacity="0.9"/>
            <ellipse cx="185" cy="70" rx="52" ry="28" opacity="0.95"/>
            <ellipse cx="106" cy="76" rx="38" ry="20" opacity="0.88"/>

            <ellipse cx="540" cy="56" rx="92" ry="26" opacity="0.85"/>
            <ellipse cx="592" cy="42" rx="58" ry="26" opacity="0.92"/>
            <ellipse cx="496" cy="48" rx="44" ry="20" opacity="0.82"/>

            <ellipse cx="900" cy="108" rx="74" ry="22" opacity="0.72"/>
            <ellipse cx="944" cy="96" rx="46" ry="22" opacity="0.8"/>
          </g>
        </svg>

        <!-- Perbukitan hijau bergelombang di cakrawala bawah -->
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          class="absolute bottom-0 left-0 w-full h-28 sm:h-36"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="mb-hill-back" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#86efac"/>
              <stop offset="100%" stop-color="#22c55e"/>
            </linearGradient>
            <linearGradient id="mb-hill-front" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#4ade80"/>
              <stop offset="100%" stop-color="#15803d"/>
            </linearGradient>
          </defs>
          <path d="M0 112 Q240 36 520 96 T1060 88 T1440 104 L1440 200 L0 200 Z" fill="url(#mb-hill-back)" opacity="0.88"/>
          <path d="M0 144 Q320 82 680 132 T1240 118 T1440 138 L1440 200 L0 200 Z" fill="url(#mb-hill-front)"/>
          <!-- Bunga-bunga kecil ceria -->
          <g opacity="0.9">
            <circle cx="180" cy="166" r="4" fill="#fef08a"/>
            <circle cx="420" cy="158" r="4.5" fill="#fda4af"/>
            <circle cx="760" cy="168" r="4" fill="#ffffff"/>
            <circle cx="1040" cy="154" r="4.5" fill="#fef08a"/>
            <circle cx="1270" cy="166" r="4" fill="#fda4af"/>
          </g>
        </svg>

        <!-- Garis panduan halus zona jangkauan 70% bawah -->
        <div class="absolute inset-x-0 border-t border-dashed border-sky-700/25" style="top: 24%;"></div>
      </div>
    `;
  }

  return `
    <div
      class="arcade-stage-night absolute inset-0 pointer-events-none select-none overflow-hidden"
      style="background: linear-gradient(180deg, #070b1e 0%, #1e1b4b 54%, #0f172a 100%);"
    >
      <!-- Nebula kosmik bercahaya -->
      <div class="absolute top-10 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl" style="left: 12%;"></div>
      <div class="absolute bottom-14 w-80 h-80 rounded-full bg-orange-500/15 blur-3xl" style="right: 10%;"></div>

      <!-- Bintang berkelip + Planet Saturnus Bercincin + Bulan Sabit -->
      <svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" class="absolute inset-0 w-full h-full" aria-hidden="true">
        <defs>
          <radialGradient id="mc-saturn-body" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#fef08a"/>
            <stop offset="55%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#9a3412"/>
          </radialGradient>
          <linearGradient id="mc-saturn-ring" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#fde68a" stop-opacity="0.2"/>
            <stop offset="35%" stop-color="#fbbf24" stop-opacity="0.85"/>
            <stop offset="65%" stop-color="#fef3c7" stop-opacity="0.9"/>
            <stop offset="100%" stop-color="#f59e0b" stop-opacity="0.2"/>
          </linearGradient>
          <radialGradient id="mc-moon-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#e0f2fe" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
          </radialGradient>
        </defs>

        <!-- Lapisan bintang -->
        <g fill="#f8fafc">
          <circle cx="72" cy="58" r="2.1" opacity="0.9"/>
          <circle cx="185" cy="145" r="1.5" opacity="0.65"/>
          <circle cx="310" cy="82" r="2.3" opacity="0.9"/>
          <circle cx="436" cy="186" r="1.6" opacity="0.65"/>
          <circle cx="565" cy="52" r="2.5" opacity="0.85"/>
          <circle cx="695" cy="134" r="1.7" opacity="0.7"/>
          <circle cx="820" cy="68" r="2.2" opacity="0.88"/>
          <circle cx="952" cy="162" r="1.8" opacity="0.7"/>
          <circle cx="1115" cy="92" r="2.4" opacity="0.9"/>
          <circle cx="128" cy="312" r="1.7" opacity="0.6"/>
          <circle cx="272" cy="418" r="2.1" opacity="0.75"/>
          <circle cx="486" cy="336" r="1.5" opacity="0.65"/>
          <circle cx="642" cy="442" r="2.2" opacity="0.78"/>
          <circle cx="814" cy="328" r="1.7" opacity="0.65"/>
          <circle cx="988" cy="408" r="2.1" opacity="0.78"/>
          <circle cx="1138" cy="296" r="1.8" opacity="0.68"/>
          <circle cx="215" cy="495" r="1.9" opacity="0.7"/>
          <circle cx="534" cy="505" r="1.6" opacity="0.58"/>
          <circle cx="892" cy="488" r="2.2" opacity="0.8"/>
        </g>

        <!-- Bintang kilau emas -->
        <g fill="#fde68a" class="animate-pulse">
          <polygon points="368,112 371,120 379,123 371,126 368,134 365,126 357,123 365,120"/>
          <polygon points="755,205 758,212 765,215 758,218 755,225 752,218 745,215 752,212"/>
          <polygon points="1032,228 1035,235 1042,238 1035,241 1032,248 1029,241 1022,238 1029,235"/>
        </g>

        <!-- Planet Saturnus Bercincin (Kiri Atas) -->
        <g transform="translate(155 112) rotate(-18)" opacity="0.88">
          <ellipse cx="0" cy="0" rx="74" ry="18" fill="none" stroke="url(#mc-saturn-ring)" stroke-width="10"/>
          <circle cx="0" cy="0" r="34" fill="url(#mc-saturn-body)"/>
          <path d="M-32 -6 Q0 4 32 -6" fill="none" stroke="#fed7aa" stroke-width="3" opacity="0.45"/>
          <path d="M-33 8 Q0 18 33 8" fill="none" stroke="#7c2d12" stroke-width="3" opacity="0.35"/>
          <!-- Bagian depan cincin melewati planet -->
          <path d="M-74 0 A74 18 0 0 0 74 0" fill="none" stroke="url(#mc-saturn-ring)" stroke-width="10" stroke-linecap="round"/>
        </g>

        <!-- Bulan Sabit Bercahaya (Kanan Atas) -->
        <g transform="translate(1062 110)" opacity="0.92">
          <circle cx="0" cy="0" r="56" fill="url(#mc-moon-glow)"/>
          <path d="M 12 -32 A 34 34 0 1 0 12 32 A 25 25 0 1 1 12 -32 Z" fill="#fef3c7" stroke="#fde68a" stroke-width="1.5"/>
          <circle cx="-14" cy="-6" r="4" fill="#fcd34d" opacity="0.55"/>
          <circle cx="-6" cy="14" r="3" fill="#fcd34d" opacity="0.45"/>
        </g>
      </svg>

      <!-- Cakrawala Perisai Bumi Bercahaya di Bagian Bawah -->
      <svg
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
        class="absolute bottom-0 left-0 w-full h-24 sm:h-32"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mc-earth-shield" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.42"/>
            <stop offset="45%" stop-color="#0284c7" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#0c4a6e" stop-opacity="0.72"/>
          </linearGradient>
        </defs>
        <path d="M 0 112 Q 720 12 1440 112 L 1440 160 L 0 160 Z" fill="url(#mc-earth-shield)"/>
        <path d="M 0 112 Q 720 12 1440 112" fill="none" stroke="#7dd3fc" stroke-width="3.5" opacity="0.85"/>
        <path d="M 0 126 Q 720 34 1440 126" fill="none" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="10 10" opacity="0.55"/>
      </svg>

      <!-- Garis panduan halus zona jangkauan 70% bawah -->
      <div class="absolute inset-x-0 border-t border-dashed border-amber-400/20" style="top: 24%;"></div>
    </div>
  `;
}

function buildBalloonSvgMarkup(item, textClass) {
  const palette = BALLOON_PALETTES[item.colorIdx % BALLOON_PALETTES.length];
  const safeLabel = escapeHtml(item.label);
  const uid = `bln-${item.id}`;

  return `
    <span class="relative block w-full h-full pointer-events-none select-none">
      <svg viewBox="0 0 160 176" class="w-full h-full overflow-visible drop-shadow-lg" aria-hidden="true">
        <defs>
          <radialGradient id="${uid}-grad" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stop-color="${palette.light}"/>
            <stop offset="48%" stop-color="${palette.mid}"/>
            <stop offset="100%" stop-color="${palette.deep}"/>
          </radialGradient>
        </defs>
        <!-- Pita balon yang melambai sinkron swayPhase -->
        <g data-balloon-ribbon="true" style="transform-origin: 80px 134px;">
          <path
            d="M 80 134 C 92 145, 68 156, 82 167 C 86 170, 77 174, 79 176"
            fill="none"
            stroke="${palette.ribbon}"
            stroke-width="3.2"
            stroke-linecap="round"
            opacity="0.92"
          />
        </g>
        <!-- Simpul balon -->
        <polygon points="73,134 87,134 80,124" fill="${palette.knot}"/>
        <!-- Badan balon helium 3D glossy -->
        <path
          d="M 80 8 C 126 8, 152 36, 152 72 C 152 106, 118 128, 80 129 C 42 128, 8 106, 8 72 C 8 36, 34 8, 80 8 Z"
          fill="url(#${uid}-grad)"
          stroke="rgba(255,255,255,0.65)"
          stroke-width="3"
        />
        <!-- Kilau spekular ganda (Double Specular Highlight) -->
        <ellipse cx="44" cy="40" rx="13" ry="22" transform="rotate(-26 44 40)" fill="#ffffff" opacity="0.46"/>
        <circle cx="33" cy="65" r="5" fill="#ffffff" opacity="0.52"/>
        <!-- Rim light bawah lembut -->
        <path d="M 46 116 Q 80 126 114 116" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.28"/>
        <!-- Mata tersenyum lucu & pipi merona di lengkungan atas (tidak menghalangi teks) -->
        <g opacity="0.92">
          <path d="M 60 32 Q 64 26 68 32" fill="none" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M 92 32 Q 96 26 100 32" fill="none" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round"/>
          <ellipse cx="53" cy="36" rx="5.5" ry="3" fill="#fda4af" opacity="0.7"/>
          <ellipse cx="107" cy="36" rx="5.5" ry="3" fill="#fda4af" opacity="0.7"/>
          <path d="M 74 34 Q 80 39 86 34" fill="none" stroke="#1e293b" stroke-width="2.3" stroke-linecap="round"/>
        </g>
      </svg>
      <!-- Label Kategori Besar & Kontras Tinggi -->
      <span
        class="absolute inset-x-3 flex items-center justify-center text-center leading-tight break-words ${textClass}"
        style="top: 26%; bottom: 28%; color: ${palette.text}; text-shadow: ${palette.textShadow};"
      >
        ${safeLabel}
      </span>
    </span>
  `;
}

function getMeteorTailAngleDeg(vx, vy) {
  // Ekor api menunjuk berlawanan arah gerak (atan2(-vy, -vx))
  return Math.atan2(-vy, -vx) * (180 / Math.PI);
}

function buildMeteorSvgMarkup(item, textClass) {
  const palette = METEOR_ROCK_PALETTES[item.colorIdx % METEOR_ROCK_PALETTES.length];
  const shape = METEOR_ROCK_SHAPES[item.colorIdx % METEOR_ROCK_SHAPES.length];
  const safeLabel = escapeHtml(item.label);
  const uid = `mtr-${item.id}`;
  const tailAngle = getMeteorTailAngleDeg(item.vx, item.vy);

  const cratersSvg = shape.craters
    .map((c) => `
      <circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" fill="${palette.crater}" opacity="0.58"/>
      <circle cx="${c.cx - 1.5}" cy="${c.cy - 1.5}" r="${Math.max(2, c.r * 0.45)}" fill="${palette.rim}" opacity="0.18"/>
    `)
    .join('');

  return `
    <span class="relative block w-full h-full pointer-events-none select-none">
      <!-- Ekor Api Meteor Dinamis Berputar Mengikuti Vektor Gerak -->
      <span
        data-meteor-tail="true"
        class="absolute pointer-events-none"
        style="left: 50%; top: 50%; width: 118px; height: 64px; margin-top: -32px; transform-origin: 0% 50%; transform: rotate(${tailAngle.toFixed(1)}deg);"
      >
        <svg viewBox="0 0 120 64" class="w-full h-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-tail" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stop-color="${palette.tailCore}" stop-opacity="0.95"/>
              <stop offset="42%" stop-color="${palette.tailMid}" stop-opacity="0.72"/>
              <stop offset="100%" stop-color="${palette.tailOuter}" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M 10 10 Q 56 12 118 32 Q 56 52 10 54 Z" fill="url(#${uid}-tail)"/>
          <path d="M 12 20 Q 48 24 88 32 Q 48 40 12 44 Z" fill="${palette.tailCore}" opacity="0.65"/>
        </svg>
      </span>

      <!-- Batu Asteroid Ilustrasi Bergerigi dengan Kawah -->
      <svg viewBox="0 0 160 120" class="relative w-full h-full drop-shadow-xl" aria-hidden="true">
        <defs>
          <radialGradient id="${uid}-rock" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stop-color="${palette.rockLight}"/>
            <stop offset="56%" stop-color="${palette.rockMid}"/>
            <stop offset="100%" stop-color="${palette.rockDark}"/>
          </radialGradient>
        </defs>
        <path
          d="${shape.path}"
          fill="url(#${uid}-rock)"
          stroke="${palette.rim}"
          stroke-width="3.2"
          stroke-linejoin="round"
        />
        ${cratersSvg}
        <!-- Kilau tepi kosmik -->
        <path d="M 38 22 Q 70 14 102 20" fill="none" stroke="${palette.rim}" stroke-width="3" stroke-linecap="round" opacity="0.45"/>
      </svg>

      <!-- Label Kategori Kontras Tinggi di Inti Meteor -->
      <span
        class="absolute inset-0 px-3 py-2 flex items-center justify-center text-center leading-tight tracking-tight break-words text-white ${textClass}"
        style="text-shadow: 0 2px 6px rgba(2, 6, 23, 0.85), 0 0 2px rgba(2, 6, 23, 0.95);"
      >
        ${safeLabel}
      </span>
    </span>
  `;
}

function buildItemInnerMarkup(item, skin, textClass) {
  const cls = textClass || getSizePreset(item.label).textClass;
  return skin === 'balloon'
    ? buildBalloonSvgMarkup(item, cls)
    : buildMeteorSvgMarkup(item, cls);
}

function updateAstronautMascot(mood, label) {
  gameState.mascotMood = mood || 'idle';
  gameState.mascotLabel = label || '';
  const dock = document.getElementById('meteor-mascot-dock');
  if (dock) {
    dock.innerHTML = renderMascot(gameState.mascotMood, {
      theme: 'astro',
      size: 62,
      label: gameState.mascotLabel
    });
  }
  if (mascotResetTimerId) {
    clearTimeout(mascotResetTimerId);
    _pendingTimeouts.delete(mascotResetTimerId);
    mascotResetTimerId = null;
  }
  if (mood && mood !== 'idle') {
    mascotResetTimerId = scheduleTimeout(() => {
      mascotResetTimerId = null;
      if (gameState.phase === 'playing') {
        gameState.mascotMood = 'idle';
        gameState.mascotLabel = 'Ayo tepuk!';
        const d = document.getElementById('meteor-mascot-dock');
        if (d) {
          d.innerHTML = renderMascot('idle', {
            theme: 'astro',
            size: 62,
            label: 'Ayo tepuk!'
          });
        }
      }
    }, 1450);
  }
}

function buildPackOptionsHtml(fase, selectedPackId) {
  const curated = getMeteorPacksByFase(fase);
  const safeCurated = Array.isArray(curated) && curated.length > 0 ? curated : [getSafeInitialPack(fase)];
  const aiForFase = getAiPacksForFase(fase);

  const renderOption = (pack, prefix = '') => {
    const selected = pack.id === selectedPackId ? 'selected' : '';
    const text = `${prefix}[${pack.subject}] ${pack.title}`;
    return `<option value="${escapeHtml(pack.id)}" ${selected}>${escapeHtml(text)}</option>`;
  };

  if (aiForFase.length === 0) {
    return safeCurated.map((p) => renderOption(p)).join('');
  }

  return `
    <optgroup label="✨ Paket AI Tersimpan">
      ${aiForFase.map((p) => renderOption(p, '✨ ')).join('')}
    </optgroup>
    <optgroup label="📚 Kurikulum Merdeka SD">
      ${safeCurated.map((p) => renderOption(p)).join('')}
    </optgroup>
  `;
}

function buildSettingsSummaryText() {
  const speedLabel = SPEED_CONFIG[gameState.speed]?.label || 'Normal';
  return `${speedLabel} · ${gameState.duration}d`;
}

// ============================================================================
// RENDER UTAMA (Ergonomi 72" IFP: Slim Toolbar + HUD + min-h-0 flex-1 Arena)
// ============================================================================

export function renderMeteorTap() {
  const pack = getCurrentPack();
  const isDuel = gameState.mode === 'duel';
  const isMeteor = gameState.skin === 'meteor';
  const isDay = !isMeteor;
  const subjectMap = isDay ? SUBJECT_BADGE_DAY : SUBJECT_BADGE_NIGHT;
  const subjectCls = subjectMap[pack.subject] || (isDay
    ? 'bg-amber-100 text-amber-900 border-amber-400'
    : 'bg-orange-500/20 text-orange-200 border-orange-400/40');
  const thresholds = getStarThresholds(gameState.duration);

  const rootThemeCls = isDay ? 'arcade-stage-day text-slate-900' : 'arcade-stage-night text-white';
  const toolbarCls = isDay
    ? 'bg-white/90 border-sky-200 text-slate-900'
    : 'bg-slate-900/95 border-slate-800 text-white';
  const hudWrapCls = isDay
    ? 'bg-sky-50/90 border-sky-200 text-slate-900'
    : 'bg-slate-900/90 border-slate-800 text-white';
  const selectCls = isDay
    ? 'bg-white hover:bg-sky-50 text-slate-900 border-sky-300'
    : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700';

  const modeGroupCls = isDay ? 'bg-sky-100 border-sky-200' : 'bg-slate-950 border-slate-800';
  const modeActiveCls = 'bg-orange-500 text-white border-orange-400 shadow-sm';
  const modeInactiveCls = isDay
    ? 'bg-transparent text-slate-700 border-transparent hover:bg-white'
    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700';
  const skinActiveCls = 'bg-sky-500 text-white border-sky-400 shadow-sm';
  const skinInactiveCls = modeInactiveCls;

  return `
    <div
      id="meteor-tap-root"
      data-mode="${escapeHtml(gameState.mode)}"
      data-skin="${escapeHtml(gameState.skin)}"
      class="flex flex-col w-full h-full select-none overflow-hidden relative font-sans ${rootThemeCls}"
    >
      <!-- 1. SLIM TOP TOOLBAR (Ringkas, satu baris rapi di layar IFP 720p/1080p) -->
      <div
        id="meteor-toolbar"
        class="px-3 sm:px-4 py-1.5 border-b flex flex-wrap items-center justify-between gap-1.5 shrink-0 z-30 ${toolbarCls}"
      >
        <!-- Kiri: Identitas Game + Switch Mode & Tema -->
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 flex items-center justify-center text-white text-sm shadow-sm shrink-0">
            ${isMeteor ? '☄️' : '🎈'}
          </span>

          <!-- Mode Toggle: Duel vs Kolaborasi -->
          <div id="meteor-mode-group" class="inline-flex items-center rounded-xl p-0.5 border ${modeGroupCls}" role="group" aria-label="Pilih Mode Permainan">
            <button
              type="button"
              id="btn-meteor-mode-duel"
              data-mode="duel"
              class="px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${isDuel ? modeActiveCls : modeInactiveCls}"
            >
              ⚔️ Duel
            </button>
            <button
              type="button"
              id="btn-meteor-mode-coop"
              data-mode="coop"
              class="px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${!isDuel ? modeActiveCls : modeInactiveCls}"
            >
              🤝 Kelas
            </button>
          </div>

          <!-- Tema Visual Toggle: Meteor vs Balon -->
          <div id="meteor-skin-group" class="inline-flex items-center rounded-xl p-0.5 border ${modeGroupCls}" role="group" aria-label="Pilih Tema Visual">
            <button
              type="button"
              id="btn-meteor-skin-meteor"
              data-skin="meteor"
              class="px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${isMeteor ? skinActiveCls : skinInactiveCls}"
            >
              ☄️ Meteor
            </button>
            <button
              type="button"
              id="btn-meteor-skin-balloon"
              data-skin="balloon"
              class="px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${!isMeteor ? skinActiveCls : skinInactiveCls}"
            >
              🎈 Balon
            </button>
          </div>
        </div>

        <!-- Kanan: Fase, Paket, Kesulitan, Popover Kecepatan/Durasi, AI & Aksi Guru -->
        <div class="flex flex-wrap items-center gap-1.5">
          <select
            id="meteor-fase-select"
            aria-label="Pilih Fase Belajar"
            class="text-xs px-2 py-1.5 rounded-xl border font-bold cursor-pointer ${selectCls}"
          >
            <option value="fase-a" ${gameState.fase === 'fase-a' ? 'selected' : ''}>Fase A (1–2)</option>
            <option value="fase-b" ${gameState.fase === 'fase-b' ? 'selected' : ''}>Fase B (3–4)</option>
            <option value="fase-c" ${gameState.fase === 'fase-c' ? 'selected' : ''}>Fase C (5–6)</option>
          </select>

          <select
            id="meteor-pack-select"
            aria-label="Pilih Topik Kategori"
            class="text-xs px-2 py-1.5 rounded-xl border font-bold cursor-pointer ${selectCls}"
            style="max-width: 215px;"
          >
            ${buildPackOptionsHtml(gameState.fase, pack.id)}
          </select>

          <select
            id="meteor-diff-select"
            aria-label="Pilih Tingkat Kesulitan"
            class="text-xs px-2 py-1.5 rounded-xl border font-bold cursor-pointer ${selectCls}"
          >
            <option value="mudah" ${gameState.difficulty === 'mudah' ? 'selected' : ''}>🌱 Mudah</option>
            <option value="sedang" ${gameState.difficulty === 'sedang' ? 'selected' : ''}>🎯 Sedang</option>
            <option value="hots" ${gameState.difficulty === 'hots' ? 'selected' : ''}>🔥 HOTS</option>
          </select>

          <!-- Popover Ringkas Kecepatan & Durasi -->
          <div class="relative">
            <button
              type="button"
              id="btn-meteor-settings-toggle"
              aria-expanded="false"
              aria-controls="meteor-settings-popover"
              class="px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${selectCls}"
              title="Atur Kecepatan & Durasi Ronde"
            >
              <span>⚙️</span>
              <span id="meteor-settings-summary" class="hidden sm:inline">${escapeHtml(buildSettingsSummaryText())}</span>
            </button>

            <div
              id="meteor-settings-popover"
              class="hidden absolute right-0 mt-1.5 w-60 rounded-2xl border-2 border-sky-300 bg-white text-slate-900 shadow-2xl p-3 space-y-2.5 z-50"
            >
              <div class="text-xs font-black uppercase tracking-wider text-slate-500">
                ⚙️ Pengaturan Ronde
              </div>
              <label class="block space-y-1">
                <span class="text-xs font-bold text-slate-700">Kecepatan Gerak</span>
                <select
                  id="meteor-speed-select"
                  aria-label="Pilih Kecepatan"
                  class="w-full bg-slate-50 hover:bg-sky-50 text-slate-900 text-xs px-2.5 py-2 rounded-xl border border-slate-300 font-bold cursor-pointer"
                >
                  <option value="slow" ${gameState.speed === 'slow' ? 'selected' : ''}>🐢 Santai</option>
                  <option value="normal" ${gameState.speed === 'normal' ? 'selected' : ''}>🚀 Normal</option>
                  <option value="fast" ${gameState.speed === 'fast' ? 'selected' : ''}>⚡ Kilat</option>
                </select>
              </label>
              <label class="block space-y-1">
                <span class="text-xs font-bold text-slate-700">Durasi Bermain</span>
                <select
                  id="meteor-duration-select"
                  aria-label="Pilih Durasi"
                  class="w-full bg-slate-50 hover:bg-sky-50 text-slate-900 text-xs px-2.5 py-2 rounded-xl border border-slate-300 font-bold cursor-pointer"
                >
                  <option value="60" ${gameState.duration === 60 ? 'selected' : ''}>⏱️ 60 detik</option>
                  <option value="90" ${gameState.duration === 90 ? 'selected' : ''}>⏱️ 90 detik</option>
                  <option value="120" ${gameState.duration === 120 ? 'selected' : ''}>⏱️ 120 detik</option>
                </select>
              </label>
            </div>
          </div>

          <button
            type="button"
            id="btn-meteor-ai-open"
            class="arcade-btn arcade-btn-violet arcade-btn-sm px-2.5 text-xs font-black"
            style="min-height: 34px; padding: 0.3rem 0.7rem;"
            title="Buat Paket Kategori Kustom dengan AI"
          >
            <span>✨</span> <span class="hidden sm:inline">Buat Paket AI</span>
          </button>

          <button
            type="button"
            id="btn-meteor-pause"
            class="arcade-btn arcade-btn-amber arcade-btn-sm px-2.5 text-xs font-black"
            style="min-height: 34px; padding: 0.3rem 0.7rem;"
            title="Jeda dan Bahas Bersama Guru"
          >
            <i class="fas fa-pause"></i> <span class="hidden md:inline">Jeda &amp; Bahas</span>
          </button>

          <button
            type="button"
            id="btn-meteor-start"
            class="arcade-btn arcade-btn-orange arcade-btn-sm px-2.5 text-xs font-black"
            style="min-height: 34px; padding: 0.3rem 0.75rem;"
            title="Mulai atau Ulangi Ronde"
          >
            <i class="fas fa-rotate-right"></i> <span>Mulai</span>
          </button>
        </div>
      </div>

      <!-- 2. MISSION PROMPT BANNER & SKY/COSMOS-TINTED HUD -->
      <div id="meteor-hud-banner" class="px-3 sm:px-5 py-1.5 border-b shrink-0 z-20 space-y-1.5 ${hudWrapCls}">
        <!-- Baris Misi Utama + Tombol Baca Suara + Timer -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            <span
              id="meteor-subject-badge"
              class="arcade-pill text-xs font-black border uppercase tracking-wider shrink-0 ${subjectCls}"
            >
              ${escapeHtml(pack.subject)}
            </span>
            <h3
              id="meteor-prompt-text"
              class="arcade-display font-black tracking-tight leading-tight truncate sm:whitespace-normal ${isDay ? 'text-slate-900' : 'text-white'}"
              style="font-size: clamp(1rem, 2.15vw, 1.7rem);"
            >
              🎯 ${escapeHtml(pack.prompt)}
            </h3>
            <button
              type="button"
              id="btn-meteor-speak-prompt"
              class="arcade-speak-btn shrink-0"
              style="width: 36px; height: 36px;"
              aria-label="Bacakan instruksi misi"
              title="Bacakan instruksi misi"
            >
              <span class="text-sm" aria-hidden="true">🔊</span>
            </button>
          </div>

          <div
            id="meteor-timer-pill"
            class="flex items-center gap-1.5 px-3 py-0.5 rounded-2xl border shrink-0 ${isDay ? 'bg-white border-sky-300 shadow-sm' : 'bg-slate-950 border-slate-700'}"
          >
            <span class="text-sm">⏱️</span>
            <span id="meteor-timer-display" class="text-lg sm:text-2xl font-black tabular-nums ${isDay ? 'text-amber-600' : 'text-amber-300'}">
              ${formatTimer(gameState.timeLeft)}
            </span>
          </div>
        </div>

        <!-- Baris Skor HUD: Mode Duel 2 Tim -->
        <div id="meteor-hud-duel" class="${isDuel ? 'grid' : 'hidden'} grid-cols-1 sm:grid-cols-3 items-center gap-2">
          <!-- Tim Merah -->
          <div id="meteor-card-red" class="flex items-center justify-between sm:justify-start gap-2.5 px-3 py-1 rounded-xl border ${isDay ? 'bg-rose-50 border-rose-300 shadow-sm' : 'bg-rose-950/50 border-rose-500/40'}">
            <span class="text-xs sm:text-sm font-black flex items-center gap-1.5 ${isDay ? 'text-rose-700' : 'text-rose-300'}">
              <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
              TIM MERAH
            </span>
            <span id="meteor-score-red" class="text-xl sm:text-2xl font-black tabular-nums ${isDay ? 'text-slate-900' : 'text-white'}">0</span>
            <span id="meteor-combo-red" class="hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow-sm">
              ×2
            </span>
          </div>

          <!-- Progress Waktu Tengah -->
          <div class="hidden sm:flex flex-col justify-center px-2">
            <div class="w-full h-2.5 rounded-full border overflow-hidden ${isDay ? 'bg-sky-100 border-sky-300' : 'bg-slate-950 border-slate-800'}">
              <div
                id="meteor-timer-bar-duel"
                class="h-full bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-400 transition-all duration-200"
                style="width: 100%;"
              ></div>
            </div>
          </div>

          <!-- Tim Biru -->
          <div id="meteor-card-blue" class="flex items-center justify-between sm:justify-end gap-2.5 px-3 py-1 rounded-xl border ${isDay ? 'bg-blue-50 border-blue-300 shadow-sm' : 'bg-blue-950/50 border-blue-500/40'}">
            <span id="meteor-combo-blue" class="hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow-sm">
              ×2
            </span>
            <span id="meteor-score-blue" class="text-xl sm:text-2xl font-black tabular-nums ${isDay ? 'text-slate-900' : 'text-white'}">0</span>
            <span class="text-xs sm:text-sm font-black flex items-center gap-1.5 ${isDay ? 'text-blue-700' : 'text-blue-300'}">
              TIM BIRU
              <span class="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse"></span>
            </span>
          </div>
        </div>

        <!-- Baris Skor HUD: Mode Kolaborasi Kelas -->
        <div id="meteor-hud-coop" class="${!isDuel ? 'flex' : 'hidden'} flex-wrap items-center justify-between gap-3 px-3 py-1 rounded-xl border ${isDay ? 'bg-white border-amber-300 shadow-sm' : 'bg-slate-950/80 border-amber-500/30'}">
          <div class="flex items-center gap-2.5">
            <span class="text-xs sm:text-sm font-black uppercase tracking-wide ${isDay ? 'text-amber-700' : 'text-amber-300'}">
              🤝 SKOR KELAS
            </span>
            <span id="meteor-score-coop" class="text-xl sm:text-2xl font-black tabular-nums ${isDay ? 'text-slate-900' : 'text-white'}">0</span>
            <span id="meteor-combo-coop" class="hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950">
              ×2
            </span>
          </div>

          <!-- Target 1 / 2 / 3 Bintang -->
          <div class="flex-1 max-w-xl flex items-center gap-2.5" style="min-width: 180px;">
            <div class="flex-1 h-3 rounded-full border overflow-hidden relative ${isDay ? 'bg-sky-100 border-sky-300' : 'bg-slate-900 border-slate-700'}">
              <div
                id="meteor-star-progress-bar"
                class="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 transition-all duration-300"
                style="width: 0%;"
              ></div>
            </div>
            <div class="flex items-center gap-1 text-base sm:text-lg shrink-0" aria-label="Bintang Kelas">
              <span id="meteor-star-1" class="opacity-30 transition-all duration-300" title="1 Bintang (${thresholds.star1} poin)">⭐</span>
              <span id="meteor-star-2" class="opacity-30 transition-all duration-300" title="2 Bintang (${thresholds.star2} poin)">⭐</span>
              <span id="meteor-star-3" class="opacity-30 transition-all duration-300" title="3 Bintang (${thresholds.star3} poin)">⭐</span>
            </div>
          </div>

          <div id="meteor-star-goal-text" class="text-xs font-bold shrink-0 ${isDay ? 'text-slate-600' : 'text-slate-300'}">
            Target 3⭐: ${thresholds.star3} poin
          </div>
        </div>
      </div>

      <!-- 3. INTERACTIVE TOUCH ARENA (P0 fix: min-h-0 flex-1 agar tidak terpotong di 720p/768p IFP) -->
      <div
        id="meteor-arena-wrapper"
        class="flex-1 min-h-0 w-full relative overflow-hidden select-none"
        style="touch-action: none; user-select: none; -webkit-user-select: none;"
      >
        <!-- Backdrop Dinamis (Meteor Angkasa / Balon Ceria) -->
        <div id="meteor-backdrop-layer" class="absolute inset-0 z-0 pointer-events-none">
          ${renderBackdropMarkup(gameState.skin)}
        </div>

        <!-- Stage A: Mode Duel 2 Tim (Split Kiri Merah vs Kanan Biru) -->
        <div
          id="meteor-duel-stage"
          class="${isDuel ? 'grid' : 'hidden'} grid-cols-2 w-full h-full relative z-10"
        >
          <!-- Arena Kiri: Tim Merah -->
          <div
            id="meteor-arena-red"
            data-lane="red"
            class="relative w-full h-full overflow-hidden border-r-2 border-white/30 bg-rose-500/5 transition-shadow duration-200"
            style="touch-action: none;"
          >
            <div id="meteor-fever-red" class="hidden pointer-events-none absolute top-2 left-3 z-20 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow-md animate-pulse">
              ⚡ FEVER ×3!
            </div>
            <div class="pointer-events-none absolute bottom-2 left-3 text-xs font-black tracking-widest uppercase text-rose-100/80 bg-rose-950/35 px-2.5 py-0.5 rounded-full">
              🔴 Area Tim Merah
            </div>
          </div>

          <!-- Arena Kanan: Tim Biru -->
          <div
            id="meteor-arena-blue"
            data-lane="blue"
            class="relative w-full h-full overflow-hidden bg-blue-500/5 transition-shadow duration-200"
            style="touch-action: none;"
          >
            <div id="meteor-fever-blue" class="hidden pointer-events-none absolute top-2 right-3 z-20 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow-md animate-pulse">
              ⚡ FEVER ×3!
            </div>
            <div class="pointer-events-none absolute bottom-2 right-3 text-xs font-black tracking-widest uppercase text-blue-100/80 bg-blue-950/35 px-2.5 py-0.5 rounded-full">
              Area Tim Biru 🔵
            </div>
          </div>
        </div>

        <!-- Stage B: Mode Kolaborasi Kelas (Full 16:9 Multi-Murid) -->
        <div
          id="meteor-coop-stage"
          class="${!isDuel ? 'block' : 'hidden'} w-full h-full relative z-10"
        >
          <div
            id="meteor-arena-coop"
            data-lane="coop"
            class="relative w-full h-full overflow-hidden transition-shadow duration-200"
            style="touch-action: none;"
          >
            <div id="meteor-fever-coop" class="hidden pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-20 px-3 py-0.5 rounded-full bg-amber-400 text-slate-950 text-xs font-black shadow-md animate-pulse">
              ⚡ FEVER KELAS ×3!
            </div>
            <div class="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 text-xs font-black tracking-widest uppercase text-white/90 bg-slate-950/45 px-3 py-0.5 rounded-full">
              🤝 Zona Kolaborasi — 2–4 Murid Tepuk Bersama!
            </div>
          </div>
        </div>

        <!-- Maskot Astronot Penyemangat di Sudut (reaktif idle/correct/combo/wrong, tidak menghalangi sentuhan) -->
        <div
          id="meteor-mascot-dock"
          class="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 z-20 hidden sm:flex items-center"
          aria-live="polite"
        >
          ${renderMascot('idle', { theme: 'astro', size: 62, label: 'Ayo tepuk!' })}
        </div>
      </div>

      <!-- 4. MODAL JEDA & BAHAS GURU (Ditenagai renderTeacherDiscussModal — kontras tinggi 7m) -->
      <div
        id="meteor-pause-modal"
        class="hidden absolute inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="meteor-pause-title"
      >
        <div id="meteor-pause-body" class="w-full max-w-2xl" style="max-height: 92%;">
          ${buildInitialPauseCardHtml(pack)}
        </div>
      </div>

      <!-- 5. MODAL REKAP AKHIR & PODIUM KEMENANGAN (renderVictoryPodium) -->
      <div
        id="meteor-victory-modal"
        class="hidden absolute inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Rekap Akhir dan Podium Kemenangan"
      >
        <div id="meteor-victory-body" class="w-full max-w-3xl" style="max-height: 94%;"></div>
      </div>

      <!-- 6. MODAL BUAT PAKET KUSTOM AI (#meteor-ai-modal) -->
      <div
        id="meteor-ai-modal"
        class="hidden absolute inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="meteor-ai-modal-title"
      >
        <div class="arcade-card w-full max-w-xl bg-white text-slate-900 border-violet-300 p-5 sm:p-6 shadow-2xl space-y-4 overflow-y-auto" style="max-height: 92%;">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white text-xl flex items-center justify-center shadow-md shrink-0">
                ✨
              </div>
              <div>
                <h3 id="meteor-ai-modal-title" class="arcade-display text-lg sm:text-xl font-black text-slate-900">
                  Buat Paket Kategori dengan AI
                </h3>
                <p class="text-xs font-semibold text-slate-600">
                  Otomatis menyusun 16 target benar &amp; 16 pengecoh ramah layar sentuh murid SD.
                </p>
              </div>
            </div>
            <button
              type="button"
              id="btn-meteor-ai-close"
              aria-label="Tutup modal AI"
              class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-black flex items-center justify-center cursor-pointer"
            >
              ✕
            </button>
          </div>

          <form id="meteor-ai-form" class="space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label class="block space-y-1">
                <span class="text-xs font-black text-slate-700">Fase Belajar</span>
                <select
                  id="meteor-ai-fase"
                  class="w-full bg-slate-50 text-slate-900 text-xs sm:text-sm px-3 py-2 rounded-xl border border-slate-300 font-bold"
                >
                  <option value="fase-a">Fase A (Kelas 1–2 SD)</option>
                  <option value="fase-b">Fase B (Kelas 3–4 SD)</option>
                  <option value="fase-c">Fase C (Kelas 5–6 SD)</option>
                </select>
              </label>

              <label class="block space-y-1">
                <span class="text-xs font-black text-slate-700">Mata Pelajaran</span>
                <select
                  id="meteor-ai-subject"
                  class="w-full bg-slate-50 text-slate-900 text-xs sm:text-sm px-3 py-2 rounded-xl border border-slate-300 font-bold"
                >
                  <option value="IPAS">IPAS</option>
                  <option value="Matematika">Matematika</option>
                  <option value="Bahasa Indonesia">Bahasa Indonesia</option>
                  <option value="Bahasa Inggris">Bahasa Inggris</option>
                  <option value="Pendidikan Pancasila">Pendidikan Pancasila</option>
                  <option value="Tematik SD">Tematik SD</option>
                </select>
              </label>
            </div>

            <label class="block space-y-1">
              <span class="text-xs font-black text-slate-700">Topik / Kategori Target <span class="text-rose-600">*</span></span>
              <input
                type="text"
                id="meteor-ai-topic"
                maxlength="200"
                required
                placeholder="Contoh: Sumber Energi Terbarukan, Hewan Karnivora, atau Pecahan Senilai 1/4"
                class="w-full bg-slate-50 text-slate-900 text-sm px-3.5 py-2.5 rounded-xl border-2 border-slate-300 focus:border-violet-500 focus:outline-none font-semibold"
              />
            </label>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label class="block space-y-1">
                <span class="text-xs font-black text-slate-700">Tingkat Kesulitan</span>
                <select
                  id="meteor-ai-difficulty"
                  class="w-full bg-slate-50 text-slate-900 text-xs sm:text-sm px-3 py-2 rounded-xl border border-slate-300 font-bold"
                >
                  <option value="standar">🎯 Standar (Ramah SD)</option>
                  <option value="hots">🔥 HOTS (Pengecoh Menantang)</option>
                </select>
              </label>

              <label class="block space-y-1">
                <span class="text-xs font-black text-slate-700">Tema Visual Default</span>
                <select
                  id="meteor-ai-visual"
                  class="w-full bg-slate-50 text-slate-900 text-xs sm:text-sm px-3 py-2 rounded-xl border border-slate-300 font-bold"
                >
                  <option value="auto">Otomatis sesuai Fase</option>
                  <option value="balloon">🎈 Balon Ceria</option>
                  <option value="meteor">☄️ Meteor Angkasa</option>
                </select>
              </label>
            </div>

            <label class="block space-y-1">
              <span class="text-xs font-black text-slate-700">Catatan Tambahan Guru (Opsional)</span>
              <input
                type="text"
                id="meteor-ai-instructions"
                maxlength="400"
                placeholder="Misal: Fokus hewan asli Indonesia atau gunakan angka di bawah 50"
                class="w-full bg-slate-50 text-slate-900 text-xs sm:text-sm px-3 py-2 rounded-xl border border-slate-300 focus:border-violet-500 focus:outline-none font-medium"
              />
            </label>

            <div
              id="meteor-ai-error"
              class="hidden rounded-xl bg-rose-50 border border-rose-300 text-rose-800 px-3 py-2 text-xs font-bold"
              role="alert"
            ></div>

            <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                id="btn-meteor-ai-cancel"
                class="arcade-btn arcade-btn-white arcade-btn-sm px-4 text-xs font-black"
              >
                Batal
              </button>
              <button
                type="submit"
                id="btn-meteor-ai-submit"
                class="arcade-btn arcade-btn-violet arcade-btn-sm px-5 text-xs sm:text-sm font-black"
              >
                ✨ Buat &amp; Mainkan Sekarang
              </button>
            </div>
          </form>

          <!-- Daftar Paket AI Tersimpan Lokal -->
          <div id="meteor-ai-recent-wrap" class="border-t border-slate-200 pt-3 space-y-2">
            <div class="text-xs font-black uppercase tracking-wider text-slate-500">
              🗂️ Paket AI Tersimpan (Maks. 5 Terbaru)
            </div>
            <div id="meteor-ai-recent-list" class="space-y-1.5 text-xs text-slate-600">
              Belum ada paket AI tersimpan di perangkat ini.
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// INISIALISASI & EVENT LISTENERS
// ============================================================================

export function initMeteorTap() {
  cleanupMeteorTap();

  // Muat paket AI lokal dengan validasi ketat normalizeMeteorPack
  gameState.aiPacks = loadStoredAiPacks();

  const currentPack = getCurrentPack();
  gameState.fase = currentPack.fase || gameState.fase;
  gameState.packId = currentPack.id;

  meteorAbortController = new AbortController();
  setupToolbarListeners(meteorAbortController.signal);
  syncPackDropdown();
  syncModeAndSkinUI();
  renderAiRecentList();
  startRound();
}

function closeSettingsPopover() {
  const pop = document.getElementById('meteor-settings-popover');
  const toggleBtn = document.getElementById('btn-meteor-settings-toggle');
  if (pop) pop.classList.add('hidden');
  if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
}

function updateSettingsSummaryUI() {
  const summaryEl = document.getElementById('meteor-settings-summary');
  if (summaryEl) {
    summaryEl.textContent = buildSettingsSummaryText();
  }
}

function setupToolbarListeners(signal) {
  const opts = signal ? { signal } : undefined;

  // Mode toggle: Duel vs Kolaborasi
  const btnDuel = document.getElementById('btn-meteor-mode-duel');
  const btnCoop = document.getElementById('btn-meteor-mode-coop');
  if (btnDuel) {
    btnDuel.addEventListener('click', () => {
      if (gameState.mode === 'duel') return;
      gameState.mode = 'duel';
      try { sfx.playClick(); } catch (_) {}
      syncModeAndSkinUI();
      startRound();
    }, opts);
  }
  if (btnCoop) {
    btnCoop.addEventListener('click', () => {
      if (gameState.mode === 'coop') return;
      gameState.mode = 'coop';
      try { sfx.playClick(); } catch (_) {}
      syncModeAndSkinUI();
      startRound();
    }, opts);
  }

  // Skin toggle: Meteor vs Balon (live mid-round tanpa reset skor!)
  const btnSkinMeteor = document.getElementById('btn-meteor-skin-meteor');
  const btnSkinBalloon = document.getElementById('btn-meteor-skin-balloon');
  if (btnSkinMeteor) {
    btnSkinMeteor.addEventListener('click', () => {
      switchSkinLive('meteor');
    }, opts);
  }
  if (btnSkinBalloon) {
    btnSkinBalloon.addEventListener('click', () => {
      switchSkinLive('balloon');
    }, opts);
  }

  // Fase selector
  const faseSelect = document.getElementById('meteor-fase-select');
  if (faseSelect) {
    faseSelect.addEventListener('change', (e) => {
      gameState.fase = e.target.value;
      const packs = getMeteorPacksByFase(gameState.fase);
      const nextPack = (Array.isArray(packs) && packs.length > 0) ? packs[0] : getSafeInitialPack(gameState.fase);
      gameState.packId = nextPack.id;
      gameState.skin = nextPack.visualDefault === 'balloon' ? 'balloon' : 'meteor';
      try { sfx.playClick(); } catch (_) {}
      syncPackDropdown();
      syncModeAndSkinUI();
      startRound();
    }, opts);
  }

  // Paket selector
  const packSelect = document.getElementById('meteor-pack-select');
  if (packSelect) {
    packSelect.addEventListener('change', (e) => {
      gameState.packId = e.target.value;
      const nextPack = getCurrentPack();
      gameState.skin = nextPack.visualDefault === 'balloon' ? 'balloon' : 'meteor';
      try { sfx.playClick(); } catch (_) {}
      syncModeAndSkinUI();
      startRound();
    }, opts);
  }

  // Kesulitan selector (#meteor-diff-select)
  const diffSelect = document.getElementById('meteor-diff-select');
  if (diffSelect) {
    diffSelect.addEventListener('change', (e) => {
      const val = String(e.target.value || 'sedang').toLowerCase();
      gameState.difficulty = DIFFICULTY_LABELS[val] ? val : 'sedang';
      try { sfx.playClick(); } catch (_) {}
      startRound();
    }, opts);
  }

  // Settings popover toggle (Kecepatan & Durasi)
  const settingsBtn = document.getElementById('btn-meteor-settings-toggle');
  const settingsPop = document.getElementById('meteor-settings-popover');
  if (settingsBtn && settingsPop) {
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willShow = settingsPop.classList.contains('hidden');
      settingsPop.classList.toggle('hidden', !willShow);
      settingsBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      try { sfx.playClick(); } catch (_) {}
    }, opts);

    document.addEventListener('click', (e) => {
      if (settingsPop.classList.contains('hidden')) return;
      if (!settingsPop.contains(e.target) && !settingsBtn.contains(e.target)) {
        closeSettingsPopover();
      }
    }, opts);
  }

  // Kecepatan selector
  const speedSelect = document.getElementById('meteor-speed-select');
  if (speedSelect) {
    speedSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      gameState.speed = SPEED_CONFIG[val] ? val : 'normal';
      updateSettingsSummaryUI();
      try { sfx.playClick(); } catch (_) {}
    }, opts);
  }

  // Durasi selector
  const durationSelect = document.getElementById('meteor-duration-select');
  if (durationSelect) {
    durationSelect.addEventListener('change', (e) => {
      const parsed = parseInt(e.target.value, 10);
      gameState.duration = [60, 90, 120].includes(parsed) ? parsed : 90;
      updateSettingsSummaryUI();
      closeSettingsPopover();
      try { sfx.playClick(); } catch (_) {}
      startRound();
    }, opts);
  }

  // Tombol Baca Suara Misi (#btn-meteor-speak-prompt)
  const speakPromptBtn = document.getElementById('btn-meteor-speak-prompt');
  if (speakPromptBtn) {
    speakPromptBtn.addEventListener('click', () => {
      const pack = getCurrentPack();
      try {
        sfx.speakId(pack.prompt, { lang: 'id-ID', force: true, interrupt: true });
      } catch (_) {}
    }, opts);
  }

  // Tombol Mulai / Ulang
  const startBtn = document.getElementById('btn-meteor-start');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      closeSettingsPopover();
      try { sfx.playClick(); } catch (_) {}
      startRound();
    }, opts);
  }

  // Tombol Jeda & Bahas Guru
  const pauseBtn = document.getElementById('btn-meteor-pause');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      closeSettingsPopover();
      toggleTeacherPause();
    }, opts);
  }

  // Delegasi klik di dalam Modal Jeda & Bahas (#meteor-pause-modal)
  const pauseModal = document.getElementById('meteor-pause-modal');
  if (pauseModal) {
    pauseModal.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      if (target.closest('#btn-meteor-resume')) {
        toggleTeacherPause(false);
        return;
      }
      if (target.closest('#btn-meteor-pause-restart')) {
        try { sfx.playClick(); } catch (_) {}
        startRound();
        return;
      }
      const speakBtn = target.closest('[data-arcade-speak]');
      if (speakBtn) {
        const text = speakBtn.getAttribute('data-arcade-speak') || '';
        const lang = speakBtn.getAttribute('data-speak-lang') || 'id-ID';
        try { sfx.speakId(text, { lang, force: true, interrupt: true }); } catch (_) {}
      }
    }, opts);
  }

  // Delegasi klik di dalam Modal Victory (#meteor-victory-modal)
  const victoryModal = document.getElementById('meteor-victory-modal');
  if (victoryModal) {
    victoryModal.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      if (target.closest('#btn-meteor-play-again')) {
        try { sfx.playClick(); } catch (_) {}
        startRound();
        return;
      }
      if (target.closest('#btn-meteor-copy-recap')) {
        copyFormativeRecap();
      }
    }, opts);
  }

  // Tombol & Form Modal AI (#meteor-ai-modal)
  const aiOpenBtn = document.getElementById('btn-meteor-ai-open');
  const aiCloseBtn = document.getElementById('btn-meteor-ai-close');
  const aiCancelBtn = document.getElementById('btn-meteor-ai-cancel');
  const aiForm = document.getElementById('meteor-ai-form');
  const aiRecentList = document.getElementById('meteor-ai-recent-list');

  if (aiOpenBtn) {
    aiOpenBtn.addEventListener('click', () => {
      closeSettingsPopover();
      openAiPackModal();
    }, opts);
  }
  if (aiCloseBtn) {
    aiCloseBtn.addEventListener('click', () => closeAiPackModal(true), opts);
  }
  if (aiCancelBtn) {
    aiCancelBtn.addEventListener('click', () => closeAiPackModal(true), opts);
  }
  if (aiForm) {
    aiForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleAiPackGenerate();
    }, opts);
  }
  if (aiRecentList) {
    aiRecentList.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      const loadBtn = target.closest('[data-ai-load-id]');
      if (loadBtn) {
        const id = loadBtn.getAttribute('data-ai-load-id');
        const found = gameState.aiPacks.find((p) => p.id === id);
        if (found) {
          gameState.fase = found.fase;
          gameState.packId = found.id;
          gameState.skin = found.visualDefault === 'balloon' ? 'balloon' : 'meteor';
          closeAiPackModal(false);
          syncPackDropdown();
          syncModeAndSkinUI();
          try { sfx.playCorrect(); } catch (_) {}
          startRound();
        }
        return;
      }

      const delBtn = target.closest('[data-ai-delete-id]');
      if (delBtn) {
        const id = delBtn.getAttribute('data-ai-delete-id');
        removeAiPackById(id);
        if (gameState.packId === id) {
          const fallback = getSafeInitialPack(gameState.fase);
          gameState.packId = fallback.id;
        }
        syncPackDropdown();
        renderAiRecentList();
        try { sfx.playClick(); } catch (_) {}
      }
    }, opts);
  }

  // Escape menutup popover atau modal AI
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeSettingsPopover();
    const aiModal = document.getElementById('meteor-ai-modal');
    if (aiModal && !aiModal.classList.contains('hidden')) {
      closeAiPackModal(true);
    }
  }, opts);
}

function syncPackDropdown() {
  const packSelect = document.getElementById('meteor-pack-select');
  if (packSelect) {
    packSelect.innerHTML = buildPackOptionsHtml(gameState.fase, gameState.packId);
    packSelect.value = gameState.packId;
  }
  const faseSelect = document.getElementById('meteor-fase-select');
  if (faseSelect) {
    faseSelect.value = gameState.fase;
  }
  const diffSelect = document.getElementById('meteor-diff-select');
  if (diffSelect) {
    diffSelect.value = gameState.difficulty;
  }
}

function syncModeAndSkinUI() {
  const isDuel = gameState.mode === 'duel';
  const isMeteor = gameState.skin === 'meteor';
  const isDay = !isMeteor;

  const root = document.getElementById('meteor-tap-root');
  if (root) {
    root.setAttribute('data-mode', gameState.mode);
    root.setAttribute('data-skin', gameState.skin);
    root.classList.toggle('arcade-stage-day', isDay);
    root.classList.toggle('arcade-stage-night', isMeteor);
    root.classList.toggle('text-slate-900', isDay);
    root.classList.toggle('text-white', isMeteor);
  }

  // Sinkronkan warna terang/gelap toolbar & HUD mengikuti skin (Balon = langit cerah, Meteor = kosmos)
  const toolbar = document.getElementById('meteor-toolbar');
  if (toolbar) {
    toolbar.className = `px-3 sm:px-4 py-1.5 border-b flex flex-wrap items-center justify-between gap-1.5 shrink-0 z-30 ${
      isDay ? 'bg-white/90 border-sky-200 text-slate-900' : 'bg-slate-900/95 border-slate-800 text-white'
    }`;
  }

  const hudBanner = document.getElementById('meteor-hud-banner');
  if (hudBanner) {
    hudBanner.className = `px-3 sm:px-5 py-1.5 border-b shrink-0 z-20 space-y-1.5 ${
      isDay ? 'bg-sky-50/90 border-sky-200 text-slate-900' : 'bg-slate-900/90 border-slate-800 text-white'
    }`;
  }

  const selectCls = isDay
    ? 'bg-white hover:bg-sky-50 text-slate-900 border-sky-300'
    : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700';
  ['meteor-fase-select', 'meteor-pack-select', 'meteor-diff-select'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.className = `text-xs px-2 py-1.5 rounded-xl border font-bold cursor-pointer ${selectCls}`;
  });
  const settingsBtn = document.getElementById('btn-meteor-settings-toggle');
  if (settingsBtn) {
    settingsBtn.className = `px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${selectCls}`;
  }

  const modeGroupCls = isDay ? 'bg-sky-100 border-sky-200' : 'bg-slate-950 border-slate-800';
  const modeGroup = document.getElementById('meteor-mode-group');
  const skinGroup = document.getElementById('meteor-skin-group');
  if (modeGroup) modeGroup.className = `inline-flex items-center rounded-xl p-0.5 border ${modeGroupCls}`;
  if (skinGroup) skinGroup.className = `inline-flex items-center rounded-xl p-0.5 border ${modeGroupCls}`;

  const modeActiveCls = 'bg-orange-500 text-white border-orange-400 shadow-sm';
  const modeInactiveCls = isDay
    ? 'bg-transparent text-slate-700 border-transparent hover:bg-white'
    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700';
  const skinActiveCls = 'bg-sky-500 text-white border-sky-400 shadow-sm';

  const btnDuel = document.getElementById('btn-meteor-mode-duel');
  const btnCoop = document.getElementById('btn-meteor-mode-coop');
  if (btnDuel) btnDuel.className = `px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${isDuel ? modeActiveCls : modeInactiveCls}`;
  if (btnCoop) btnCoop.className = `px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${!isDuel ? modeActiveCls : modeInactiveCls}`;

  const btnSkinMeteor = document.getElementById('btn-meteor-skin-meteor');
  const btnSkinBalloon = document.getElementById('btn-meteor-skin-balloon');
  if (btnSkinMeteor) btnSkinMeteor.className = `px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${isMeteor ? skinActiveCls : modeInactiveCls}`;
  if (btnSkinBalloon) btnSkinBalloon.className = `px-2.5 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer ${!isMeteor ? skinActiveCls : modeInactiveCls}`;

  const hudDuel = document.getElementById('meteor-hud-duel');
  const hudCoop = document.getElementById('meteor-hud-coop');
  if (hudDuel) {
    hudDuel.classList.toggle('hidden', !isDuel);
    hudDuel.classList.toggle('grid', isDuel);
  }
  if (hudCoop) {
    hudCoop.classList.toggle('hidden', isDuel);
    hudCoop.classList.toggle('flex', !isDuel);
    hudCoop.classList.toggle('bg-white', isDay);
    hudCoop.classList.toggle('border-amber-300', isDay);
    hudCoop.classList.toggle('bg-slate-950/80', !isDay);
    hudCoop.classList.toggle('border-amber-500/30', !isDay);
  }

  const cardRed = document.getElementById('meteor-card-red');
  const cardBlue = document.getElementById('meteor-card-blue');
  if (cardRed) {
    cardRed.className = `flex items-center justify-between sm:justify-start gap-2.5 px-3 py-1 rounded-xl border ${
      isDay ? 'bg-rose-50 border-rose-300 shadow-sm' : 'bg-rose-950/50 border-rose-500/40'
    }`;
  }
  if (cardBlue) {
    cardBlue.className = `flex items-center justify-between sm:justify-end gap-2.5 px-3 py-1 rounded-xl border ${
      isDay ? 'bg-blue-50 border-blue-300 shadow-sm' : 'bg-blue-950/50 border-blue-500/40'
    }`;
  }

  ['meteor-score-red', 'meteor-score-blue', 'meteor-score-coop'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('text-slate-900', isDay);
    el.classList.toggle('text-white', !isDay);
  });

  const stageDuel = document.getElementById('meteor-duel-stage');
  const stageCoop = document.getElementById('meteor-coop-stage');
  if (stageDuel) {
    stageDuel.classList.toggle('hidden', !isDuel);
    stageDuel.classList.toggle('grid', isDuel);
  }
  if (stageCoop) {
    stageCoop.classList.toggle('hidden', isDuel);
    stageCoop.classList.toggle('block', !isDuel);
  }

  const backdrop = document.getElementById('meteor-backdrop-layer');
  if (backdrop) {
    backdrop.innerHTML = renderBackdropMarkup(gameState.skin);
  }

  updateMissionPromptUI();
  updateTimerUI();
}

function switchSkinLive(nextSkin) {
  if (gameState.skin === nextSkin) return;
  gameState.skin = nextSkin;
  try { sfx.playWhoosh(); } catch (_) {}
  syncModeAndSkinUI();

  // Ubah tampilan & arah gerak item aktif secara mulus tanpa mereset skor
  const speedCfg = SPEED_CONFIG[gameState.speed] || SPEED_CONFIG.normal;
  getActiveLaneKeys().forEach((laneKey) => {
    const lane = gameState.lanes[laneKey];
    const arenaEl = getArenaEl(laneKey);
    const { width: arenaW, height } = getArenaSize(arenaEl);
    lane.items.forEach((item) => {
      if (item.tapped || !item.el) return;
      const dims = getItemDimensions(item.label, nextSkin, arenaW);
      item.width = dims.width;
      item.height = dims.height;
      item.el.style.width = `${dims.width}px`;
      item.el.style.height = `${dims.height}px`;
      const baseV = Math.max(46, height * (nextSkin === 'balloon' ? 0.125 : 0.135)) * speedCfg.speedScale;
      item.vy = nextSkin === 'balloon' ? -baseV : baseV;
      item.el.innerHTML = buildItemInnerMarkup(item, nextSkin, dims.textClass);
      item.tailEl = item.el.querySelector('[data-meteor-tail="true"]');
      item.ribbonEl = item.el.querySelector('[data-balloon-ribbon="true"]');
    });
  });
}

function updateMissionPromptUI() {
  const pack = getCurrentPack();
  const isDay = gameState.skin === 'balloon';
  const promptEl = document.getElementById('meteor-prompt-text');
  const badgeEl = document.getElementById('meteor-subject-badge');

  if (promptEl) {
    promptEl.textContent = `🎯 ${pack.prompt}`;
    promptEl.classList.toggle('text-slate-900', isDay);
    promptEl.classList.toggle('text-white', !isDay);
  }
  if (badgeEl) {
    const subjectMap = isDay ? SUBJECT_BADGE_DAY : SUBJECT_BADGE_NIGHT;
    const subjectCls = subjectMap[pack.subject] || (isDay
      ? 'bg-amber-100 text-amber-900 border-amber-400'
      : 'bg-orange-500/20 text-orange-200 border-orange-400/40');
    badgeEl.className = `arcade-pill text-xs font-black border uppercase tracking-wider shrink-0 ${subjectCls}`;
    badgeEl.textContent = pack.isAI ? `✨ ${pack.subject}` : pack.subject;
  }
}

// ============================================================================
// MULAI RONDE & SPAWN OBJEK (Cek Tumbukan 2D (dx, dy) Anti Tumpang Tindih)
// ============================================================================

function clearAllLaneDOM() {
  ['red', 'blue', 'coop'].forEach((laneKey) => {
    const lane = gameState.lanes[laneKey];
    lane.items.forEach((item) => {
      if (item.el && item.el.parentNode) item.el.remove();
    });
    const arenaEl = getArenaEl(laneKey);
    if (arenaEl) {
      arenaEl.querySelectorAll('[data-meteor-item="true"], [data-meteor-fx="true"]').forEach((node) => node.remove());
      arenaEl.style.boxShadow = '';
    }
    const feverBadge = document.getElementById(`meteor-fever-${laneKey}`);
    if (feverBadge) feverBadge.classList.add('hidden');
    gameState.lanes[laneKey] = createLaneState();
  });

  try {
    cleanupArcadeFx(document);
  } catch (_) {}
}

function startRound() {
  stopLoop();
  clearPendingTimeouts();

  if (roundAbortController) {
    roundAbortController.abort();
  }
  roundAbortController = new AbortController();

  clearAllLaneDOM();

  gameState.timeLeft = gameState.duration;
  gameState.phase = 'playing';
  gameState.isRunning = true;
  gameState.isPaused = false;
  gameState.coopStarsReached = 0;
  gameState.mistappedDecoys.clear();
  gameState.missedTargetsLog.clear();

  document.getElementById('meteor-pause-modal')?.classList.add('hidden');
  document.getElementById('meteor-victory-modal')?.classList.add('hidden');

  updatePauseButtonUI(false);
  updateMissionPromptUI();
  updateScoresAndHudUI();
  updateTimerUI();
  updateAstronautMascot('idle', 'Ayo tepuk!');

  try { sfx.playWhoosh(); } catch (_) {}

  // Gelombang pembuka langsung di zona jangkauan anak (target & pengecoh tersusun rapi tanpa tumpang tindih)
  if (gameState.mode === 'duel') {
    ['red', 'blue'].forEach((laneKey) => {
      spawnItem(laneKey, { forcedTarget: true, initialYFrac: 0.30, slotIndex: 0, slotTotal: 3, isStarter: true });
      spawnItem(laneKey, { forcedTarget: false, initialYFrac: 0.50, slotIndex: 1, slotTotal: 3, isStarter: true });
      spawnItem(laneKey, { forcedTarget: true, initialYFrac: 0.68, slotIndex: 2, slotTotal: 3, isStarter: true });
    });
  } else {
    const starterPlan = [true, false, true, false, true];
    starterPlan.forEach((wantTarget, idx) => {
      const yFrac = 0.30 + (idx % 3) * 0.18;
      spawnItem('coop', { forcedTarget: wantTarget, initialYFrac: yFrac, slotIndex: idx, slotTotal: starterPlan.length, isStarter: true });
    });
  }

  lastFrameTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (typeof requestAnimationFrame === 'function') {
    rafId = requestAnimationFrame(tick);
  }
}

/**
 * Menghitung jarak elips ter-normalisasi 2D (dx, dy) terhadap seluruh objek aktif.
 * Nilai >= 1.0 berarti bebas tumbukan dengan bantalan aman di sumbu X maupun Y.
 */
function computeMin2DClearance(candX, candY, itemW, itemH, activeItems) {
  if (!activeItems || activeItems.length === 0) return Infinity;
  const cx = candX + itemW * 0.5;
  const cy = candY + itemH * 0.5;
  let minNorm = Infinity;

  for (let i = 0; i < activeItems.length; i++) {
    const other = activeItems[i];
    const ox = other.x + other.width * 0.5;
    const oy = other.y + other.height * 0.5;
    const dx = cx - ox;
    const dy = cy - oy;
    const reqX = (itemW + other.width) * 0.5 + 14;
    const reqY = (itemH + other.height) * 0.5 + 14;
    const normDist = Math.hypot(dx / reqX, dy / reqY);
    if (normDist < minNorm) minNorm = normDist;
  }
  return minNorm;
}

function chooseNonOverlappingPosition(laneState, arenaW, arenaH, itemW, itemH, baseY, spawnOpts) {
  const padX = 12;
  const maxX = Math.max(padX, arenaW - itemW - padX);
  const active = laneState.items.filter((it) => !it.tapped);

  // Untuk gelombang pembuka, sebar berdasarkan slot lalu cek 2D terhadap yang sudah terpasang
  if (typeof spawnOpts.slotIndex === 'number' && typeof spawnOpts.slotTotal === 'number' && spawnOpts.slotTotal > 0) {
    const usable = Math.max(1, maxX - padX);
    const step = usable / Math.max(1, spawnOpts.slotTotal - 1);
    const baseSlotX = Math.min(maxX, Math.max(padX, padX + spawnOpts.slotIndex * step));
    let bestPos = { x: baseSlotX, y: baseY };
    let bestClear = computeMin2DClearance(baseSlotX, baseY, itemW, itemH, active);

    if (bestClear < 1.0) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const candX = padX + Math.random() * Math.max(1, maxX - padX);
        const candY = Math.max(16, Math.min(arenaH - itemH - 22, baseY + (Math.random() - 0.5) * 44));
        const clr = computeMin2DClearance(candX, candY, itemW, itemH, active);
        if (clr > bestClear) {
          bestClear = clr;
          bestPos = { x: candX, y: candY };
        }
      }
    }
    return bestPos;
  }

  // Spawn reguler: uji 16 kandidat 2D (x, y) dan pilih ruang paling lega
  let bestPos = null;
  let bestClear = -1;
  const isBalloon = gameState.skin === 'balloon';

  for (let i = 0; i < 16; i++) {
    const candX = padX + Math.random() * Math.max(1, maxX - padX);
    const yJitter = isBalloon ? (Math.random() * 28) : (-Math.random() * 28);
    const candY = baseY + yJitter;
    const clr = computeMin2DClearance(candX, candY, itemW, itemH, active);
    if (clr > bestClear) {
      bestClear = clr;
      bestPos = { x: candX, y: candY };
    }
  }

  // Jika jalur masih terlalu padat di area masuk (kecuali jalur hampir kosong), tunda spawn sejenak
  if (bestClear < 0.92 && active.length >= 2) {
    return null;
  }

  return bestPos || { x: padX + Math.random() * Math.max(1, maxX - padX), y: baseY };
}

function spawnItem(laneKey, spawnOpts = {}) {
  const arenaEl = getArenaEl(laneKey);
  const laneState = gameState.lanes[laneKey];
  if (!arenaEl || !laneState) return null;

  const pack = getCurrentPack();
  const speedCfg = SPEED_CONFIG[gameState.speed] || SPEED_CONFIG.normal;
  const maxItems = gameState.mode === 'duel' ? speedCfg.duelMaxItems : speedCfg.coopMaxItems;
  if (laneState.items.length >= maxItems) return null;

  const hasActiveTarget = laneState.items.some((it) => !it.tapped && it.isTarget);
  const wantTarget = typeof spawnOpts.forcedTarget === 'boolean'
    ? spawnOpts.forcedTarget
    : (!hasActiveTarget ? true : drawParityTarget(laneState));

  const sampled = sampleUniqueItemForLane(pack, laneState, wantTarget);
  const { width: arenaW, height: arenaH } = getArenaSize(arenaEl);
  const isBalloon = gameState.skin === 'balloon';
  const dims = getItemDimensions(sampled.label, gameState.skin, arenaW);

  const itemW = dims.width;
  const itemH = dims.height;

  let baseY;
  if (typeof spawnOpts.initialYFrac === 'number') {
    baseY = Math.max(14, Math.min(arenaH - itemH - 20, arenaH * spawnOpts.initialYFrac));
  } else {
    baseY = isBalloon ? (arenaH - itemH * 0.25) : (-itemH * 0.22);
  }

  const pos = chooseNonOverlappingPosition(laneState, arenaW, arenaH, itemW, itemH, baseY, spawnOpts);
  if (!pos) return null;

  const baseSpeed = Math.max(46, arenaH * (isBalloon ? 0.125 : 0.135)) * speedCfg.speedScale;
  const speedJitter = 0.86 + Math.random() * 0.28;
  const vy = (isBalloon ? -1 : 1) * baseSpeed * speedJitter;
  const vx = (Math.random() < 0.5 ? -1 : 1) * (15 + Math.random() * 22) * speedCfg.speedScale;

  const id = `meteor-item-${gameState.nextItemId++}`;
  const item = {
    id,
    lane: laneKey,
    label: sampled.label,
    isTarget: Boolean(sampled.isTarget),
    packId: sampled.packId || pack.id,
    x: pos.x,
    y: pos.y,
    vx,
    vy,
    width: itemW,
    height: itemH,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: isBalloon ? (14 + Math.random() * 14) : (6 + Math.random() * 8),
    swayFreq: isBalloon ? (1.45 + Math.random() * 0.7) : (1.0 + Math.random() * 0.6),
    colorIdx: Math.floor(Math.random() * 30),
    tapped: false,
    el: null,
    tailEl: null,
    ribbonEl: null
  };

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('role', 'button');
  btn.setAttribute('tabindex', '0');
  btn.setAttribute('data-keyboard-handled', 'true');
  btn.setAttribute('data-meteor-item', 'true');
  btn.setAttribute('data-item-id', item.id);
  btn.setAttribute('data-lane', laneKey);
  btn.setAttribute('data-is-target', item.isTarget ? 'true' : 'false');
  btn.setAttribute('aria-label', item.label);

  btn.className = 'absolute left-0 top-0 select-none cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 rounded-full transition-transform duration-75 active:scale-90';
  btn.style.width = `${itemW}px`;
  btn.style.height = `${itemH}px`;
  btn.style.transform = `translate3d(${Math.round(item.x)}px, ${Math.round(item.y)}px, 0)`;
  btn.style.willChange = 'transform';
  btn.innerHTML = buildItemInnerMarkup(item, gameState.skin, dims.textClass);

  const listenerOpts = roundAbortController ? { signal: roundAbortController.signal } : undefined;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleItemTap(item, e.pointerId ?? 'pointer');
  }, listenerOpts);

  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleItemTap(item, 'keyboard');
    }
  }, listenerOpts);

  btn.addEventListener('click', (e) => {
    if (item.tapped) return;
    e.preventDefault();
    handleItemTap(item, 'click');
  }, listenerOpts);

  item.el = btn;
  item.tailEl = btn.querySelector('[data-meteor-tail="true"]');
  item.ribbonEl = btn.querySelector('[data-balloon-ribbon="true"]');
  arenaEl.appendChild(btn);
  laneState.items.push(item);
  return item;
}

// ============================================================================
// LOOP ANIMASI & FISIKA (requestAnimationFrame, clamped dt <= 0.05s)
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

  // 1. Timer hitung mundur + detik mendesak di 5 detik terakhir
  const prevSec = Math.ceil(gameState.timeLeft);
  gameState.timeLeft = Math.max(0, gameState.timeLeft - dt);
  const nextSec = Math.ceil(gameState.timeLeft);
  if (nextSec !== prevSec || gameState.timeLeft === 0) {
    updateTimerUI();
    if (nextSec > 0 && nextSec <= 5 && nextSec < prevSec) {
      try { sfx.playTick(true); } catch (_) {}
    }
  }

  if (gameState.timeLeft <= 0) {
    finishRound();
    return;
  }

  // 2. Spawn & fisika per jalur
  const speedCfg = SPEED_CONFIG[gameState.speed] || SPEED_CONFIG.normal;
  const spawnInterval = gameState.mode === 'duel' ? speedCfg.duelSpawnSec : speedCfg.coopSpawnSec;
  const isBalloon = gameState.skin === 'balloon';

  getActiveLaneKeys().forEach((laneKey) => {
    const laneState = gameState.lanes[laneKey];
    const arenaEl = getArenaEl(laneKey);
    if (!arenaEl || !laneState) return;

    const { width: arenaW, height: arenaH } = getArenaSize(arenaEl);
    const padX = 10;

    laneState.spawnAccumulator += dt;
    if (laneState.spawnAccumulator >= spawnInterval) {
      laneState.spawnAccumulator -= spawnInterval;
      spawnItem(laneKey);
    }

    if (laneState.items.length < (gameState.mode === 'duel' ? 2 : 4)) {
      spawnItem(laneKey);
    }

    // Pemisahan lembut 2D agar dua kartu aktif tidak saling menindih saat berpapasan
    const activeCount = laneState.items.length;
    for (let a = 0; a < activeCount; a++) {
      const ia = laneState.items[a];
      if (ia.tapped) continue;
      for (let b = a + 1; b < activeCount; b++) {
        const ib = laneState.items[b];
        if (ib.tapped) continue;
        const dx = (ia.x + ia.width * 0.5) - (ib.x + ib.width * 0.5);
        const dy = (ia.y + ia.height * 0.5) - (ib.y + ib.height * 0.5);
        const minX = (ia.width + ib.width) * 0.5 + 8;
        const minY = (ia.height + ib.height) * 0.5 + 8;
        if (Math.abs(dx) < minX && Math.abs(dy) < minY) {
          const pushDir = dx >= 0 ? 1 : -1;
          const push = 42 * dt;
          ia.x += pushDir * push;
          ib.x -= pushDir * push;
        }
      }
    }

    const nextItems = [];
    for (let i = 0; i < laneState.items.length; i++) {
      const item = laneState.items[i];
      if (item.tapped) continue;

      const yFrac = item.y / Math.max(1, arenaH);
      const zoneMultiplier = isBalloon
        ? (yFrac < 0.22 ? 1.65 : 0.78)
        : (yFrac < 0.22 ? 1.45 : 0.78);

      item.swayPhase += dt * item.swayFreq;
      const effVx = item.vx + Math.sin(item.swayPhase) * item.swayAmp;
      const effVy = item.vy * zoneMultiplier;

      item.y += effVy * dt;
      item.x += effVx * dt;

      const itemMaxX = Math.max(padX, arenaW - item.width - padX);
      if (item.x < padX) {
        item.x = padX;
        item.vx = Math.abs(item.vx);
      } else if (item.x > itemMaxX) {
        item.x = itemMaxX;
        item.vx = -Math.abs(item.vx);
      }

      const exited = isBalloon
        ? (item.y + item.height < -24)
        : (item.y > arenaH + 24);

      if (exited) {
        if (item.isTarget) {
          laneState.missedTargets += 1;
          recordMissedTarget(item.label);
        }
        if (item.el && item.el.parentNode) {
          item.el.remove();
        }
      } else {
        if (item.el) {
          item.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0)`;
        }
        // Sinkronisasi animasi pita balon & rotasi ekor api meteor sesuai vektor gerak
        if (isBalloon && item.ribbonEl) {
          const swingDeg = Math.sin(item.swayPhase * 1.45) * 14;
          item.ribbonEl.style.transform = `rotate(${swingDeg.toFixed(1)}deg)`;
        } else if (!isBalloon && item.tailEl) {
          const tailDeg = getMeteorTailAngleDeg(effVx, effVy);
          item.tailEl.style.transform = `rotate(${tailDeg.toFixed(1)}deg)`;
        }
        nextItems.push(item);
      }
    }
    laneState.items = nextItems;
  });

  rafId = requestAnimationFrame(tick);
}

// ============================================================================
// PENANGANAN SENTUHAN MULTI-TOUCH, PARTIKEL GPU, FEVER & BACA SUARA INGGRIS
// ============================================================================

function toViewportPoint(arenaEl, localX, localY) {
  try {
    const rect = arenaEl.getBoundingClientRect();
    return { x: rect.left + localX, y: rect.top + localY };
  } catch (_) {
    return { x: localX, y: localY };
  }
}

function handleItemTap(item) {
  if (!gameState.isRunning || gameState.isPaused || gameState.phase !== 'playing') return;
  if (!item || item.tapped) return;

  item.tapped = true;

  const laneState = gameState.lanes[item.lane];
  const arenaEl = getArenaEl(item.lane);
  if (!laneState) return;

  const pack = getCurrentPack();
  const cx = item.x + item.width * 0.5;
  const cy = item.y + item.height * 0.5;

  if (item.isTarget) {
    laneState.correctCount += 1;
    laneState.streak += 1;
    if (laneState.streak > laneState.bestStreak) {
      laneState.bestStreak = laneState.streak;
    }

    let points = 10;
    let popLabel = '+10';
    let floatTone = 'good';

    if (laneState.streak >= 6) {
      points = 30;
      popLabel = '+30 ⚡ FEVER!';
      floatTone = 'combo';
    } else if (laneState.streak >= 3) {
      points = 20;
      popLabel = '+20 🔥';
      floatTone = 'combo';
    }

    laneState.score += points;

    try {
      if (laneState.streak >= 3) {
        sfx.playCombo(laneState.streak);
      } else {
        sfx.playPop();
      }
    } catch (_) {}

    // Ucapkan kosakata bahasa Inggris dengan lang: 'en-US' saat ditepuk benar
    if (isEnglishPack(pack)) {
      try {
        if (!sfx.isMuted()) {
          sfx.speakId(item.label, { lang: 'en-US', force: true, interrupt: true, rate: 0.9 });
        }
      } catch (_) {}
    }

    if (item.el && item.el.parentNode) {
      item.el.remove();
    }
    laneState.items = laneState.items.filter((it) => it.id !== item.id);

    if (arenaEl) {
      const vp = toViewportPoint(arenaEl, cx, cy);
      const pal = gameState.skin === 'balloon'
        ? BALLOON_PALETTES[item.colorIdx % BALLOON_PALETTES.length]
        : METEOR_ROCK_PALETTES[item.colorIdx % METEOR_ROCK_PALETTES.length];
      runTrackedArcadeFx(() => {
        spawnBurst(vp, {
          kind: laneState.streak >= 3 ? 'stars' : 'sparkles',
          count: laneState.streak >= 6 ? 18 : 12,
          colors: pal.burst,
          container: arenaEl
        });
        spawnFloatText(vp, popLabel, { tone: floatTone, container: arenaEl });
      });
    }

    // Reaksi Maskot Astronot
    if (laneState.streak >= 6) {
      updateAstronautMascot('combo', 'FEVER ×3! Luar biasa!');
    } else if (laneState.streak >= 3) {
      updateAstronautMascot('combo', `Kombo ${laneState.streak}×! Keren!`);
    } else {
      updateAstronautMascot('correct', `Tepat! +${points}`);
    }

    if (gameState.mode === 'coop') {
      checkCoopStarMilestones(laneState.score);
    }
  } else {
    laneState.wrongCount += 1;
    laneState.streak = 0;
    laneState.score = Math.max(0, laneState.score - 5);
    recordMistappedDecoy(item.label, item.lane);

    try { sfx.playWrong(); } catch (_) {}

    if (item.el) {
      item.el.style.pointerEvents = 'none';
      item.el.classList.add('ring-4', 'ring-rose-500', 'opacity-75', 'arcade-wiggle');
      const elToRemove = item.el;
      scheduleTimeout(() => {
        if (elToRemove.parentNode) elToRemove.remove();
      }, 240);
    }
    laneState.items = laneState.items.filter((it) => it.id !== item.id);

    if (arenaEl) {
      const vp = toViewportPoint(arenaEl, cx, cy);
      runTrackedArcadeFx(() => {
        spawnFloatText(vp, '−5', { tone: 'oops', container: arenaEl });
      });
      triggerArenaShake(arenaEl);
    }

    updateAstronautMascot('wrong', 'Ups! Cek lagi ya!');
  }

  updateScoresAndHudUI();
}

function recordMistappedDecoy(label, laneKey) {
  const key = String(label || '').trim();
  if (!key) return;
  const existing = gameState.mistappedDecoys.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastTeam = laneKey;
  } else {
    gameState.mistappedDecoys.set(key, { label: key, count: 1, lastTeam: laneKey });
  }
}

function recordMissedTarget(label) {
  const key = String(label || '').trim();
  if (!key) return;
  const existing = gameState.missedTargetsLog.get(key);
  if (existing) {
    existing.count += 1;
  } else {
    gameState.missedTargetsLog.set(key, { label: key, count: 1 });
  }
}

function triggerArenaShake(arenaEl) {
  arenaEl.classList.remove('arcade-wiggle');
  arenaEl.classList.add('ring-4', 'ring-inset', 'ring-rose-500/70', 'arcade-wiggle');
  scheduleTimeout(() => {
    arenaEl.classList.remove('ring-4', 'ring-inset', 'ring-rose-500/70', 'arcade-wiggle');
  }, 380);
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
// PEMBARUAN HUD (SKOR, KOMBO, GLOW FEVER EMAS, TIMER, BINTANG KOLABORASI)
// ============================================================================

function updateComboBadge(elId, streak) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (streak >= 6) {
    el.textContent = `×3 FEVER! (${streak})`;
    el.className = 'text-xs font-black px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-md animate-pulse';
  } else if (streak >= 3) {
    el.textContent = `×2 COMBO (${streak})`;
    el.className = 'text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow-sm';
  } else {
    el.className = 'hidden text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950';
  }
}

function updateLaneFeverGlow(laneKey, streak) {
  const arenaEl = getArenaEl(laneKey);
  const badgeEl = document.getElementById(`meteor-fever-${laneKey}`);
  const isFever = streak >= 6;
  if (arenaEl) {
    arenaEl.style.boxShadow = isFever
      ? 'inset 0 0 38px rgba(251, 191, 36, 0.72), inset 0 0 12px rgba(250, 204, 21, 0.95)'
      : '';
  }
  if (badgeEl) {
    badgeEl.classList.toggle('hidden', !isFever);
  }
}

function updateScoresAndHudUI() {
  const redScoreEl = document.getElementById('meteor-score-red');
  const blueScoreEl = document.getElementById('meteor-score-blue');
  const coopScoreEl = document.getElementById('meteor-score-coop');

  if (redScoreEl) redScoreEl.textContent = String(gameState.lanes.red.score);
  if (blueScoreEl) blueScoreEl.textContent = String(gameState.lanes.blue.score);
  if (coopScoreEl) coopScoreEl.textContent = String(gameState.lanes.coop.score);

  updateComboBadge('meteor-combo-red', gameState.lanes.red.streak);
  updateComboBadge('meteor-combo-blue', gameState.lanes.blue.streak);
  updateComboBadge('meteor-combo-coop', gameState.lanes.coop.streak);

  updateLaneFeverGlow('red', gameState.lanes.red.streak);
  updateLaneFeverGlow('blue', gameState.lanes.blue.streak);
  updateLaneFeverGlow('coop', gameState.lanes.coop.streak);

  const { star1, star2, star3 } = getStarThresholds(gameState.duration);
  const coopScore = gameState.lanes.coop.score;
  const pct = Math.min(100, Math.round((coopScore / Math.max(1, star3)) * 100));

  const bar = document.getElementById('meteor-star-progress-bar');
  if (bar) bar.style.width = `${pct}%`;

  const goalText = document.getElementById('meteor-star-goal-text');
  if (goalText) goalText.textContent = `Target 3⭐: ${star3} poin`;

  [
    { id: 'meteor-star-1', threshold: star1 },
    { id: 'meteor-star-2', threshold: star2 },
    { id: 'meteor-star-3', threshold: star3 }
  ].forEach(({ id, threshold }) => {
    const el = document.getElementById(id);
    if (!el) return;
    const unlocked = coopScore >= threshold;
    el.className = unlocked
      ? 'opacity-100 scale-125 drop-shadow transition-all duration-300'
      : 'opacity-30 transition-all duration-300';
  });
}

function updateTimerUI() {
  const timerEl = document.getElementById('meteor-timer-display');
  const timerPill = document.getElementById('meteor-timer-pill');
  const barDuel = document.getElementById('meteor-timer-bar-duel');
  const secLeft = Math.ceil(gameState.timeLeft);
  const isDay = gameState.skin === 'balloon';

  if (timerEl) {
    timerEl.textContent = formatTimer(gameState.timeLeft);
    timerEl.className = secLeft <= 10
      ? 'text-lg sm:text-2xl font-black tabular-nums text-rose-500 animate-pulse'
      : `text-lg sm:text-2xl font-black tabular-nums ${isDay ? 'text-amber-600' : 'text-amber-300'}`;
  }
  if (timerPill) {
    timerPill.className = secLeft <= 10
      ? `flex items-center gap-1.5 px-3 py-0.5 rounded-2xl border shrink-0 ${isDay ? 'bg-rose-50 border-rose-400' : 'bg-rose-950/70 border-rose-500/60'}`
      : `flex items-center gap-1.5 px-3 py-0.5 rounded-2xl border shrink-0 ${isDay ? 'bg-white border-sky-300 shadow-sm' : 'bg-slate-950 border-slate-700'}`;
  }
  if (barDuel) {
    const pct = Math.max(0, Math.min(100, (gameState.timeLeft / Math.max(1, gameState.duration)) * 100));
    barDuel.style.width = `${pct.toFixed(1)}%`;
  }
}

// ============================================================================
// MODE JEDA & BAHAS GURU (Menggunakan renderTeacherDiscussModal)
// ============================================================================

function updatePauseButtonUI(paused) {
  const btn = document.getElementById('btn-meteor-pause');
  if (!btn) return;
  if (paused) {
    btn.innerHTML = '<i class="fas fa-play"></i> <span class="hidden md:inline">Lanjut</span>';
    btn.className = 'arcade-btn arcade-btn-emerald arcade-btn-sm px-2.5 text-xs font-black';
  } else {
    btn.innerHTML = '<i class="fas fa-pause"></i> <span class="hidden md:inline">Jeda &amp; Bahas</span>';
    btn.className = 'arcade-btn arcade-btn-amber arcade-btn-sm px-2.5 text-xs font-black';
  }
}

function buildReviewItemsHtml() {
  const wrongList = Array.from(gameState.mistappedDecoys.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);
  const missedList = Array.from(gameState.missedTargetsLog.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  if (wrongList.length === 0 && missedList.length === 0) {
    return '<p class="text-xs sm:text-sm text-emerald-800 font-bold">👏 Belum ada kesalahan sentuh — murid sudah sangat teliti!</p>';
  }

  let html = '<div class="space-y-2">';
  if (wrongList.length > 0) {
    html += `
      <div>
        <div class="text-xs font-extrabold text-rose-700 mb-1">Pengecoh yang sempat ditepuk murid:</div>
        <div class="flex flex-wrap gap-1.5">
          ${wrongList.map((entry) => `
            <span class="px-2.5 py-1 rounded-lg bg-rose-100 border border-rose-300 text-rose-900 text-xs font-extrabold">
              ❌ ${escapeHtml(entry.label)} <span class="opacity-75">(${entry.count}×)</span>
            </span>
          `).join('')}
        </div>
      </div>
    `;
  }
  if (missedList.length > 0) {
    html += `
      <div>
        <div class="text-xs font-extrabold text-amber-800 mb-1">Target benar yang sempat terlewat:</div>
        <div class="flex flex-wrap gap-1.5">
          ${missedList.map((entry) => `
            <span class="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-xs font-extrabold">
              ⚡ ${escapeHtml(entry.label)} <span class="opacity-75">(${entry.count}×)</span>
            </span>
          `).join('')}
        </div>
      </div>
    `;
  }
  html += '</div>';
  return html;
}

function buildPauseExamplesHtml(pack) {
  const sampleTargets = Array.isArray(pack.targets) ? pack.targets.slice(0, 8) : [];
  const speakLang = isEnglishPack(pack) ? 'en-US' : 'id-ID';
  return sampleTargets.map((lbl) => `
    <button
      type="button"
      data-arcade-speak="${escapeHtml(lbl)}"
      data-speak-lang="${speakLang}"
      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-400 text-emerald-950 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
      title="Klik untuk mendengar pelafalan"
    >
      <span>🔊</span> <span>${escapeHtml(lbl)}</span>
    </button>
  `).join('');
}

function buildInitialPauseCardHtml(pack) {
  return `
    <div class="arcade-card w-full bg-white text-slate-900 border-amber-300 p-5 sm:p-6 shadow-2xl space-y-4">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          ${renderMascot('idle', { theme: 'kancil', size: 52 })}
          <div>
            <span class="arcade-pill bg-amber-100 text-amber-900 border-amber-300 text-xs font-black uppercase">Mode Jeda &amp; Bahas Guru</span>
            <h3 id="meteor-pause-title" class="arcade-display text-xl sm:text-2xl font-black text-slate-900 mt-1">
              🎯 ${escapeHtml(pack.prompt)}
            </h3>
          </div>
        </div>
        <button
          type="button"
          class="arcade-speak-btn"
          data-arcade-speak="${escapeHtml(`${pack.prompt} ${pack.ruleHint}`)}"
          aria-label="Bacakan pembahasan"
        >
          <span aria-hidden="true">🔊</span>
        </button>
      </div>
      <div class="rounded-2xl bg-sky-50 border-2 border-sky-200 px-4 py-3">
        <div class="text-xs font-black uppercase tracking-wider text-sky-700 mb-1">💡 Aturan &amp; Pembahasan Konsep</div>
        <p id="meteor-pause-rule-hint" class="text-base font-bold text-slate-800 leading-relaxed">${escapeHtml(pack.ruleHint)}</p>
      </div>
      <div class="rounded-2xl bg-emerald-50 border-2 border-emerald-200 px-4 py-3 space-y-2">
        <div class="text-xs font-black uppercase tracking-wider text-emerald-700">✅ Contoh Jawaban Benar (Ketuk untuk dengar suara)</div>
        <div id="meteor-pause-examples" class="flex flex-wrap gap-1.5">${buildPauseExamplesHtml(pack)}</div>
      </div>
      <div class="rounded-2xl bg-rose-50 border-2 border-rose-200 px-4 py-3 space-y-2">
        <div class="text-xs font-black uppercase tracking-wider text-rose-700">🔍 Catatan Diskusi Kelas (Salah Tepuk &amp; Terlewat)</div>
        <div id="meteor-pause-review-list">${buildReviewItemsHtml()}</div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <button type="button" id="btn-meteor-resume" class="arcade-btn arcade-btn-emerald w-full text-base">▶️ Lanjutkan Permainan</button>
        <button type="button" id="btn-meteor-pause-restart" class="arcade-btn arcade-btn-white w-full text-base">🔄 Mulai Ulang Ronde</button>
      </div>
    </div>
  `;
}

function renderPolishedPauseModalContent(pack) {
  const bodyHost = document.getElementById('meteor-pause-body');
  if (!bodyHost) return;

  // Bangun kartu dasar dari renderTeacherDiscussModal agar tampilan konsisten dengan Arcade Kit
  const temp = document.createElement('div');
  temp.innerHTML = renderTeacherDiscussModal({
    id: 'meteor-pause-discuss-shell',
    title: 'Mode Jeda & Bahas Guru',
    badge: `${pack.subject} • ${FASE_LABELS[pack.fase] || pack.fase}`,
    question: `🎯 ${pack.prompt}`,
    explanation: pack.ruleHint || 'Bahas aturan kategori bersama murid di kelas.',
    speakText: `${pack.prompt}. ${pack.ruleHint}`,
    resumeId: 'btn-meteor-resume',
    resumeLabel: '▶️ Lanjutkan Permainan'
  });

  const card = temp.querySelector('.arcade-card');
  if (!card) {
    bodyHost.innerHTML = buildInitialPauseCardHtml(pack);
    return;
  }

  // Sematkan ID #meteor-pause-title & #meteor-pause-rule-hint secara eksplisit
  const h3 = card.querySelector('h3');
  if (h3) h3.id = 'meteor-pause-title';

  const explanationBox = card.querySelector('.bg-sky-50 p');
  if (explanationBox) {
    explanationBox.id = 'meteor-pause-rule-hint';
  } else {
    const fallbackHint = document.createElement('p');
    fallbackHint.id = 'meteor-pause-rule-hint';
    fallbackHint.className = 'text-base font-bold text-slate-800 mb-3';
    fallbackHint.textContent = pack.ruleHint || '';
    card.appendChild(fallbackHint);
  }

  // Sisipkan panel Contoh Jawaban Benar + Catatan Diskusi Murid (#meteor-pause-review-list) sebelum tombol aksi
  const extras = document.createElement('div');
  extras.className = 'space-y-3 mb-3';
  extras.innerHTML = `
    <div class="rounded-2xl bg-emerald-50 border-2 border-emerald-200 px-4 py-3 space-y-2">
      <div class="text-xs font-black uppercase tracking-wider text-emerald-700">
        ✅ Contoh Jawaban Benar (Ketuk 🔊 untuk dengar)
      </div>
      <div id="meteor-pause-examples" class="flex flex-wrap gap-1.5">
        ${buildPauseExamplesHtml(pack)}
      </div>
    </div>
    <div class="rounded-2xl bg-rose-50 border-2 border-rose-200 px-4 py-3 space-y-2">
      <div class="text-xs font-black uppercase tracking-wider text-rose-700">
        🔍 Catatan Diskusi Kelas (Salah Tepuk &amp; Terlewat)
      </div>
      <div id="meteor-pause-review-list">
        ${buildReviewItemsHtml()}
      </div>
    </div>
  `;

  const resumeBtn = card.querySelector('#btn-meteor-resume');
  const actionsRow = resumeBtn ? resumeBtn.parentElement : null;
  if (actionsRow) {
    actionsRow.className = 'mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5';
    card.insertBefore(extras, actionsRow);

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.id = 'btn-meteor-pause-restart';
    restartBtn.className = 'arcade-btn arcade-btn-white arcade-btn-lg w-full text-base';
    restartBtn.textContent = '🔄 Mulai Ulang Ronde';
    actionsRow.appendChild(restartBtn);
  } else {
    card.appendChild(extras);
  }

  bodyHost.innerHTML = '';
  bodyHost.appendChild(card);
}

function toggleTeacherPause(forceState) {
  if (gameState.phase === 'finished') return;

  const nextPaused = typeof forceState === 'boolean' ? forceState : !gameState.isPaused;
  gameState.isPaused = nextPaused;
  try { sfx.playClick(); } catch (_) {}

  const modal = document.getElementById('meteor-pause-modal');
  updatePauseButtonUI(nextPaused);

  if (nextPaused) {
    stopLoop();
    gameState.phase = 'paused';
    renderPolishedPauseModalContent(getCurrentPack());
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
// MODAL PAKET KUSTOM AI (POST /api/games/meteor/generate + localStorage)
// ============================================================================

function renderAiRecentList() {
  const listEl = document.getElementById('meteor-ai-recent-list');
  if (!listEl) return;

  if (!gameState.aiPacks.length) {
    listEl.innerHTML = '<p class="text-xs text-slate-500 font-medium">Belum ada paket AI tersimpan di perangkat ini.</p>';
    return;
  }

  listEl.innerHTML = gameState.aiPacks.map((pack) => `
    <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-violet-50 border border-violet-200">
      <div class="min-w-0 flex-1">
        <div class="text-xs font-black text-slate-900 truncate">✨ ${escapeHtml(pack.title)}</div>
        <div class="text-xs text-slate-600 font-semibold">
          ${escapeHtml(pack.subject)} • ${escapeHtml(pack.fase.toUpperCase())} • ${pack.targets.length} target
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-ai-load-id="${escapeHtml(pack.id)}"
          class="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-black cursor-pointer"
        >
          Mainkan
        </button>
        <button
          type="button"
          data-ai-delete-id="${escapeHtml(pack.id)}"
          aria-label="Hapus paket AI ${escapeHtml(pack.title)}"
          class="px-2 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-black cursor-pointer"
        >
          🗑️
        </button>
      </div>
    </div>
  `).join('');
}

function openAiPackModal() {
  const modal = document.getElementById('meteor-ai-modal');
  if (!modal) return;

  gameState.wasRunningBeforeAiModal = gameState.isRunning && !gameState.isPaused && gameState.phase === 'playing';
  if (gameState.wasRunningBeforeAiModal) {
    stopLoop();
    gameState.isPaused = true;
    gameState.phase = 'paused';
  }

  const faseEl = document.getElementById('meteor-ai-fase');
  const diffEl = document.getElementById('meteor-ai-difficulty');
  const errEl = document.getElementById('meteor-ai-error');
  if (faseEl) faseEl.value = gameState.fase;
  if (diffEl) diffEl.value = gameState.difficulty === 'hots' ? 'hots' : 'standar';
  if (errEl) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  }

  renderAiRecentList();
  modal.classList.remove('hidden');
  try { sfx.playClick(); } catch (_) {}

  const topicEl = document.getElementById('meteor-ai-topic');
  if (topicEl && typeof topicEl.focus === 'function') {
    topicEl.focus();
  }
}

function closeAiPackModal(resumeIfNeeded = true) {
  if (aiRequestAbortController) {
    aiRequestAbortController.abort();
    aiRequestAbortController = null;
  }
  const modal = document.getElementById('meteor-ai-modal');
  if (modal) modal.classList.add('hidden');

  if (resumeIfNeeded && gameState.wasRunningBeforeAiModal && gameState.phase === 'paused') {
    gameState.wasRunningBeforeAiModal = false;
    gameState.isPaused = false;
    gameState.phase = 'playing';
    gameState.isRunning = true;
    lastFrameTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(tick);
    }
  } else {
    gameState.wasRunningBeforeAiModal = false;
  }
}

async function handleAiPackGenerate() {
  const topicEl = document.getElementById('meteor-ai-topic');
  const subjectEl = document.getElementById('meteor-ai-subject');
  const faseEl = document.getElementById('meteor-ai-fase');
  const diffEl = document.getElementById('meteor-ai-difficulty');
  const visualEl = document.getElementById('meteor-ai-visual');
  const instrEl = document.getElementById('meteor-ai-instructions');
  const errEl = document.getElementById('meteor-ai-error');
  const submitBtn = document.getElementById('btn-meteor-ai-submit');

  const topik = String(topicEl?.value || '').trim();
  const mataPelajaran = String(subjectEl?.value || 'IPAS').trim();
  const fase = String(faseEl?.value || gameState.fase).trim();
  const difficulty = String(diffEl?.value || 'standar').trim();
  const visualChoice = String(visualEl?.value || 'auto').trim();
  const instructions = String(instrEl?.value || '').trim();

  const showError = (msg) => {
    if (!errEl) return;
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  };

  if (!topik) {
    showError('Silakan isi topik / kategori target terlebih dahulu.');
    return;
  }

  if (errEl) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  }

  const resolvedVisual = visualChoice === 'balloon' || visualChoice === 'meteor'
    ? visualChoice
    : (fase === 'fase-a' ? 'balloon' : 'meteor');

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = '⏳ Menyusun Paket AI...';
  }

  if (aiRequestAbortController) aiRequestAbortController.abort();
  aiRequestAbortController = new AbortController();

  try {
    const res = await api('/games/meteor/generate', {
      method: 'POST',
      body: {
        mataPelajaran,
        topik,
        fase,
        visualDefault: resolvedVisual,
        difficulty: difficulty === 'hots' ? 'hots' : 'standar',
        instructions
      },
      signal: aiRequestAbortController.signal
    });

    const rawPack = res?.data?.pack || res?.pack || null;
    const normalized = normalizeMeteorPack(rawPack, {
      fase,
      mataPelajaran,
      topik,
      visualDefault: resolvedVisual
    });

    if (!normalized) {
      showError('Hasil AI belum memenuhi syarat minimal 12 target & 12 pengecoh unik (≤ 20 karakter). Silakan coba lagi.');
      return;
    }

    persistAiPack(normalized);
    gameState.fase = normalized.fase;
    gameState.packId = normalized.id;
    gameState.skin = normalized.visualDefault === 'balloon' ? 'balloon' : 'meteor';
    gameState.difficulty = difficulty === 'hots' ? 'hots' : 'sedang';

    if (topicEl) topicEl.value = '';
    if (instrEl) instrEl.value = '';

    closeAiPackModal(false);
    syncPackDropdown();
    syncModeAndSkinUI();
    renderAiRecentList();
    try { sfx.playCorrect(); } catch (_) {}
    startRound();
  } catch (err) {
    if (err?.name === 'AbortError') return;
    showError(err?.message || 'Gagal membuat paket kategori AI. Pastikan koneksi internet & login guru aktif.');
  } finally {
    aiRequestAbortController = null;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = '✨ Buat & Mainkan Sekarang';
    }
  }
}

// ============================================================================
// AKHIR RONDE, PODIUM KEMENANGAN CERAH & SALIN REKAP NILAI FORMATIF
// ============================================================================

function finishRound() {
  stopLoop();
  gameState.isRunning = false;
  gameState.isPaused = false;
  gameState.phase = 'finished';

  try { sfx.playVictory(); } catch (_) {}
  try { sfx.playCrowdCheer(); } catch (_) {}
  try { runTrackedArcadeFx(() => launchConfetti()); } catch (_) {}

  const modal = document.getElementById('meteor-victory-modal');
  const bodyHost = document.getElementById('meteor-victory-body');
  const pack = getCurrentPack();

  const wrongEntries = Array.from(gameState.mistappedDecoys.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map((entry) => ({
      question: `Pengecoh yang sempat ditepuk: "${entry.label}" (${entry.count}×)`,
      answer: 'Ajak murid mendiskusikan mengapa item ini bukan termasuk kategori target.'
    }));

  const reviewItems = [
    { question: `💡 Konsep Kunci: ${pack.title}`, answer: pack.ruleHint },
    ...wrongEntries
  ];

  let podiumHtml = '';

  if (gameState.mode === 'duel') {
    const red = gameState.lanes.red;
    const blue = gameState.lanes.blue;
    const redAcc = computeAccuracy(red.correctCount, red.wrongCount);
    const blueAcc = computeAccuracy(blue.correctCount, blue.wrongCount);

    let title = '🤝 HASIL SERI HEBAT!';
    let podium = [
      { rank: 1, name: 'Tim Merah', score: `${red.score} poin`, color: '#f43f5e', emoji: '🔴' },
      { rank: 2, name: 'Tim Biru', score: `${blue.score} poin`, color: '#2563eb', emoji: '🔵' }
    ];

    if (red.score > blue.score) {
      title = '🏆 TIM MERAH MENANG!';
    } else if (blue.score > red.score) {
      title = '🏆 TIM BIRU MENANG!';
      podium = [
        { rank: 1, name: 'Tim Biru', score: `${blue.score} poin`, color: '#2563eb', emoji: '🔵' },
        { rank: 2, name: 'Tim Merah', score: `${red.score} poin`, color: '#f43f5e', emoji: '🔴' }
      ];
    }

    const statsHtml = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl mx-auto text-left">
        <div class="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 space-y-1">
          <div class="text-xs font-black text-rose-700">🔴 TIM MERAH</div>
          <div class="text-2xl font-black text-slate-900 tabular-nums">${red.score} Poin</div>
          <div class="text-xs text-slate-700 font-bold">Akurasi ${redAcc}% • Kombo ${red.bestStreak}×</div>
          <div class="text-xs text-slate-500 font-semibold">Benar ${red.correctCount} • Salah ${red.wrongCount}</div>
        </div>
        <div class="p-3.5 rounded-2xl bg-blue-50 border-2 border-blue-200 space-y-1">
          <div class="text-xs font-black text-blue-700">🔵 TIM BIRU</div>
          <div class="text-2xl font-black text-slate-900 tabular-nums">${blue.score} Poin</div>
          <div class="text-xs text-slate-700 font-bold">Akurasi ${blueAcc}% • Kombo ${blue.bestStreak}×</div>
          <div class="text-xs text-slate-500 font-semibold">Benar ${blue.correctCount} • Salah ${blue.wrongCount}</div>
        </div>
      </div>
    `;

    podiumHtml = renderVictoryPodium({
      title,
      subtitle: `Topik: ${pack.title} (${pack.subject} • ${DIFFICULTY_LABELS[gameState.difficulty] || 'Sedang'}) — Luar biasa semangat seluruh murid!`,
      podium,
      statsHtml,
      reviewItems,
      primaryBtnId: 'btn-meteor-play-again',
      primaryLabel: '🔄 Mainkan Ronde Baru',
      copyBtnId: 'btn-meteor-copy-recap',
      copyLabel: '📋 Salin Rekap Nilai Formatif'
    });
  } else {
    const coop = gameState.lanes.coop;
    const acc = computeAccuracy(coop.correctCount, coop.wrongCount);
    const { star1, star2, star3 } = getStarThresholds(gameState.duration);
    const stars = coop.score >= star3 ? 3 : (coop.score >= star2 ? 2 : (coop.score >= star1 ? 1 : 0));

    const title = stars >= 3
      ? 'KOLABORASI 3 BINTANG!'
      : (stars === 2 ? 'HEBAT! 2 BINTANG KELAS!' : (stars === 1 ? 'BAGUS! 1 BINTANG KELAS!' : 'TERUS BERLATIH BERSAMA!'));

    const statsHtml = `
      <div class="grid grid-cols-3 gap-2.5 max-w-xl mx-auto text-center">
        <div class="p-3 rounded-2xl bg-amber-50 border-2 border-amber-200">
          <div class="text-xs font-black text-amber-800">SKOR KELAS</div>
          <div class="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${coop.score}</div>
        </div>
        <div class="p-3 rounded-2xl bg-emerald-50 border-2 border-emerald-200">
          <div class="text-xs font-black text-emerald-800">AKURASI</div>
          <div class="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${acc}%</div>
        </div>
        <div class="p-3 rounded-2xl bg-orange-50 border-2 border-orange-200">
          <div class="text-xs font-black text-orange-800">KOMBO</div>
          <div class="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${coop.bestStreak}×</div>
        </div>
      </div>
      <div class="text-xs text-slate-600 font-bold mt-2">
        Target benar: ${coop.correctCount} • Salah tepuk: ${coop.wrongCount} • Bintang kelas: ${stars}/3
      </div>
    `;

    podiumHtml = renderVictoryPodium({
      title,
      subtitle: `Topik: ${pack.title} (${pack.subject} • ${DIFFICULTY_LABELS[gameState.difficulty] || 'Sedang'}) — Kerja sama murid sangat mengagumkan!`,
      stars,
      statsHtml,
      reviewItems,
      primaryBtnId: 'btn-meteor-play-again',
      primaryLabel: '🔄 Mainkan Ronde Baru',
      copyBtnId: 'btn-meteor-copy-recap',
      copyLabel: '📋 Salin Rekap Nilai Formatif'
    });
  }

  if (bodyHost) {
    bodyHost.innerHTML = podiumHtml;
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
  const diffLabel = DIFFICULTY_LABELS[gameState.difficulty] || 'Sedang';
  const skinLabel = gameState.skin === 'balloon' ? 'Balon Ceria' : 'Meteor Angkasa';
  const mistapped = Array.from(gameState.mistappedDecoys.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)
    .map((entry) => `${entry.label} (${entry.count}×)`);

  let resultBlock = '';
  if (gameState.mode === 'duel') {
    const red = gameState.lanes.red;
    const blue = gameState.lanes.blue;
    const winner = red.score > blue.score
      ? 'Tim Merah (🔴)'
      : (blue.score > red.score ? 'Tim Biru (🔵)' : 'Seri (🤝)');
    resultBlock = [
      `🔴 Tim Merah: ${red.score} Poin (Akurasi ${computeAccuracy(red.correctCount, red.wrongCount)}%, Kombo ${red.bestStreak}×)`,
      `🔵 Tim Biru: ${blue.score} Poin (Akurasi ${computeAccuracy(blue.correctCount, blue.wrongCount)}%, Kombo ${blue.bestStreak}×)`,
      `🥇 Pemenang: ${winner}`
    ].join('\n');
  } else {
    const coop = gameState.lanes.coop;
    const { star1, star2, star3 } = getStarThresholds(gameState.duration);
    const stars = coop.score >= star3 ? 3 : (coop.score >= star2 ? 2 : (coop.score >= star1 ? 1 : 0));
    resultBlock = [
      `🤝 Skor Kolaborasi Murid: ${coop.score} Poin`,
      `⭐ Pencapaian Bintang Kelas: ${stars}/3 Bintang`,
      `🎯 Akurasi: ${computeAccuracy(coop.correctCount, coop.wrongCount)}% | Kombo Terbaik: ${coop.bestStreak}×`
    ].join('\n');
  }

  const reviewLine = mistapped.length > 0
    ? `🔍 Materi Penguatan Murid (Salah Tepuk): ${mistapped.join(', ')}`
    : '✅ Ketelitian Murid: Sangat baik, tanpa kesalahan pengecoh.';

  const orgName = (typeof window !== 'undefined' && window.state?.settings?.nama_kkg)
    ? window.state.settings.nama_kkg
    : 'Portal KKG';

  return [
    '☄️ REKAP FORMATIF: TEPUK METEOR & BALON KATEGORI',
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    `📅 Tanggal: ${dateStr}`,
    `🎓 Jenjang: ${FASE_LABELS[gameState.fase] || gameState.fase}`,
    `📘 Mata Pelajaran: ${pack.subject}`,
    `🎯 Topik: ${pack.title}${pack.isAI ? ' (Paket AI)' : ''}`,
    `🕹️ Mode: ${gameState.mode === 'duel' ? 'Duel 2 Tim' : 'Kolaborasi Kelas'} (${skinLabel} • ${diffLabel} • ${speedLabel} • ${gameState.duration} dtk)`,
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
  const btn = document.getElementById('btn-meteor-copy-recap');
  if (btn) {
    btn.textContent = '✅ Rekap Nilai Berhasil Disalin!';
    scheduleTimeout(() => {
      const currentBtn = document.getElementById('btn-meteor-copy-recap');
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
