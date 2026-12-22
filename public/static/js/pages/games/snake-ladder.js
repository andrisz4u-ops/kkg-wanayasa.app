/**
 * snake-ladder.js — Game 3: Ular Tangga Kelas ("Petualangan Nusantara Cerah" — 72" IFP Edition)
 * Papan bersama 100 kotak sunlit Nusantara, tangga bambu & ular kartun SVG ekspresif,
 * pion maskot melompat mulus, dadu 3D berputar, bank soal berjenjang anti-ulang,
 * pembahasan guru & podium juara formatif.
 */

import { sfx, launchConfetti } from './audio.js';
import { getQuestionsByFilter } from './questions-bank.js';
import {
  escapeArcadeHtml,
  renderMascot,
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  cleanupArcadeFx,
} from './arcade-fx.js';

const escapeHtml = escapeArcadeHtml;

// Konfigurasi Tangga & Ular (KONTRAK INTEGRITAS — JANGAN DIUBAH)
export const LADDERS = {
  4: 14,
  9: 31,
  21: 42,
  28: 84,
  51: 67,
  72: 91,
  80: 99,
};

export const SNAKES = {
  17: 7,
  54: 34,
  62: 19,
  64: 60,
  87: 36,
  93: 73,
  98: 79,
};

// Kotak Soal Tantangan (16 Kotak Ideal Tersebar Merata & Tidak Berjejer)
export const CHALLENGE_TILES = [6, 12, 18, 25, 30, 38, 44, 49, 55, 58, 65, 68, 75, 82, 85, 95];

const LADDER_DESTINATIONS = new Set(Object.values(LADDERS));
const SNAKE_DESTINATIONS = new Set(Object.values(SNAKES));
const CHALLENGE_TILE_SET = new Set(CHALLENGE_TILES);

// Peta Warna & Ikon Mata Pelajaran (termasuk PJOK, Seni, B. Inggris)
const MAPEL_LABELS = {
  'Matematika': { label: '📐 Matematika', bg: '#e0f2fe', color: '#0369a1', border: '#7dd3fc' },
  'IPAS': { label: '🌿 IPAS', bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  'B. Indonesia': { label: '📖 Bahasa Indonesia', bg: '#fef3c7', color: '#b45309', border: '#fcd34d' },
  'Pancasila': { label: '🦅 Pendidikan Pancasila', bg: '#ffe4e6', color: '#be123c', border: '#fda4af' },
  'PJOK': { label: '🏃 PJOK', bg: '#ffedd5', color: '#c2410c', border: '#fdba74' },
  'Seni': { label: '🎨 Seni Budaya', bg: '#f3e8ff', color: '#7e22ce', border: '#d8b4fe' },
  'B. Inggris': { label: '🌍 Bahasa Inggris', bg: '#e0e7ff', color: '#4338ca', border: '#a5b4fc' },
};

// Palet Ular Kartun Ceria (tiap ular berbeda warna agar jelas dari 7 meter)
const SNAKE_PALETTES = [
  { body: '#10b981', outline: '#047857', spot: '#fef08a', belly: '#a7f3d0', cheek: '#fb7185' },
  { body: '#f43f5e', outline: '#9f1239', spot: '#fde68a', belly: '#fecdd3', cheek: '#fdba74' },
  { body: '#8b5cf6', outline: '#5b21b6', spot: '#fbcfe8', belly: '#ddd6fe', cheek: '#fb7185' },
  { body: '#f97316', outline: '#c2410c', spot: '#fef9c3', belly: '#fed7aa', cheek: '#f43f5e' },
  { body: '#06b6d4', outline: '#0e7490', spot: '#fef08a', belly: '#cffafe', cheek: '#fb7185' },
  { body: '#ec4899', outline: '#9d174d', spot: '#fde047', belly: '#fbcfe8', cheek: '#fdba74' },
  { body: '#84cc16', outline: '#4d7c0f', spot: '#fef3c7', belly: '#d9f99d', cheek: '#fb7185' },
];

// Palet Kotak Papan Sunlit Nusantara (Krem, Mint, Langit, Matahari)
const TILE_PASTELS = [
  { bg: '#fffdf4', border: '#fde68a' }, // krem hangat
  { bg: '#ecfdf5', border: '#a7f3d0' }, // mint cerah
  { bg: '#f0f9ff', border: '#bae6fd' }, // biru langit
  { bg: '#fefce8', border: '#fde047' }, // kuning matahari
];

// Template 4 Tim Maskot Nusantara
const TEAM_TEMPLATES = [
  {
    id: 'red',
    name: 'Singa Merah',
    shortName: 'Merah',
    icon: '🦁',
    color: '#ef4444',
    edge: '#b91c1c',
    softBg: '#fef2f2',
    softBorder: '#fca5a5',
    textDark: '#991b1b',
  },
  {
    id: 'blue',
    name: 'Lumba Biru',
    shortName: 'Biru',
    icon: '🐬',
    color: '#2563eb',
    edge: '#1d4ed8',
    softBg: '#eff6ff',
    softBorder: '#93c5fd',
    textDark: '#1e40af',
  },
  {
    id: 'green',
    name: 'Penyu Hijau',
    shortName: 'Hijau',
    icon: '🐢',
    color: '#10b981',
    edge: '#047857',
    softBg: '#ecfdf5',
    softBorder: '#6ee7b7',
    textDark: '#065f46',
  },
  {
    id: 'yellow',
    name: 'Garuda Kuning',
    shortName: 'Kuning',
    icon: '🦅',
    color: '#f59e0b',
    edge: '#b45309',
    softBg: '#fffbeb',
    softBorder: '#fcd34d',
    textDark: '#92400e',
  },
];

// Pola Titik Dadu 3×3 (indeks 0..8)
const DICE_PIP_PATTERNS = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// Preferensi Filter Kurikulum & Mode Guru
let selectedFase = 'fase-b';       // 'fase-a' | 'fase-b' | 'fase-c'
let selectedTingkat = 'sedang';    // 'mudah' | 'sedang' | 'hebat'
let selectedPaket = 'all';         // 'all' | '1'..'5'
let selectedMapel = 'all';         // 'all' | 'Matematika' | 'IPAS' | ...
let teacherHoldMode = false;       // true = Tahan & Bahas Guru; false = auto-lanjut 2.2 dtk

// Deck anti-ulang pertanyaan
const usedQuestionKeys = new Set();

// Lifecycle & Async Guard
let sessionToken = 0;
let abortController = null;
let boardResizeObserver = null;
const activeTimers = new Set();
let pauseResumeResolvers = [];
let pendingModalCleanup = null;
const visualPosOverrides = new Map();

function getDisplayPos(team) {
  if (!team) return 1;
  return visualPosOverrides.has(team.id) ? visualPosOverrides.get(team.id) : team.pos;
}

function createInitialTeams() {
  return TEAM_TEMPLATES.map((tpl) => ({
    ...tpl,
    pos: 1,
    rolls: 0,
    challengesAttempted: 0,
    challengesCorrect: 0,
    laddersClimbed: 0,
    snakesBitten: 0,
    snakesDodged: 0,
  }));
}

let gameState = {
  teamCount: 2,
  teams: createInitialTeams(),
  currentTurn: 0,
  isRolling: false,
  isMoving: false,
  diceValue: 1,
  gameWon: false,
  isPaused: false,
  hasExtraRoll: false,
  bonusReason: '',
  winnerIndex: -1,
};

// ════════════════════════════════════════════════════════════════════════════
// LIFECYCLE HELPERS (Tracked Timers, Pause Waiters, Modal Cancel, Safe Copy)
// ════════════════════════════════════════════════════════════════════════════

function clearAllTimers() {
  for (const id of activeTimers) {
    clearTimeout(id);
  }
  activeTimers.clear();
}

function scheduleTimer(fn, delayMs, token) {
  if (token !== sessionToken) return null;
  const id = setTimeout(() => {
    activeTimers.delete(id);
    if (token !== sessionToken) return;
    try {
      fn();
    } catch (_) {}
  }, delayMs);
  activeTimers.add(id);
  return id;
}

function waitMs(delayMs, token) {
  return new Promise((resolve) => {
    if (token !== sessionToken) {
      resolve(false);
      return;
    }
    const id = setTimeout(() => {
      activeTimers.delete(id);
      resolve(token === sessionToken);
    }, delayMs);
    activeTimers.add(id);
  });
}

function flushPauseWaiters() {
  const list = pauseResumeResolvers.splice(0, pauseResumeResolvers.length);
  for (let i = 0; i < list.length; i++) {
    try {
      list[i]();
    } catch (_) {}
  }
}

async function waitWhilePaused(token) {
  while (gameState.isPaused) {
    if (token !== sessionToken) return false;
    await new Promise((resolve) => {
      pauseResumeResolvers.push(resolve);
    });
    if (token !== sessionToken) return false;
  }
  return token === sessionToken;
}

function closePendingChallengeModal() {
  if (typeof pendingModalCleanup === 'function') {
    const fn = pendingModalCleanup;
    pendingModalCleanup = null;
    try {
      fn();
    } catch (_) {}
  }
  const modal = document.getElementById('snake-challenge-modal');
  if (modal) modal.classList.add('hidden');
}

function hideAllModals() {
  closePendingChallengeModal();
  const pauseOverlay = document.getElementById('snake-pause-overlay');
  const winnerModal = document.getElementById('snake-winner-modal');
  if (pauseOverlay) pauseOverlay.classList.add('hidden');
  if (winnerModal) winnerModal.classList.add('hidden');
}

async function copyTextSafe(text) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {}

  try {
    if (typeof document === 'undefined' || !document.body) return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    ta.remove();
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

export function cleanupSnakeLadder() {
  sessionToken += 1;

  if (abortController) {
    try {
      abortController.abort();
    } catch (_) {}
    abortController = null;
  }

  if (boardResizeObserver) {
    try {
      boardResizeObserver.disconnect();
    } catch (_) {}
    boardResizeObserver = null;
  }

  clearAllTimers();
  visualPosOverrides.clear();

  gameState.isPaused = false;
  gameState.isRolling = false;
  gameState.isMoving = false;

  flushPauseWaiters();
  hideAllModals();

  try {
    if (sfx && typeof sfx.stopSpeech === 'function') {
      sfx.stopSpeech();
    }
  } catch (_) {}

  try {
    if (typeof cleanupArcadeFx === 'function') {
      cleanupArcadeFx();
    }
  } catch (_) {}
}

export const cleanup = cleanupSnakeLadder;

// ════════════════════════════════════════════════════════════════════════════
// DICE PIP RENDERING
// ════════════════════════════════════════════════════════════════════════════

function renderDicePipsHtml(value) {
  const safeVal = Math.max(1, Math.min(6, Math.round(Number(value) || 1)));
  const activeSet = new Set(DICE_PIP_PATTERNS[safeVal] || DICE_PIP_PATTERNS[1]);
  const isSingle = safeVal === 1;

  let html = '';
  for (let i = 0; i < 9; i++) {
    if (activeSet.has(i)) {
      const pipPct = isSingle ? '72%' : '58%';
      const pipBg = isSingle
        ? 'radial-gradient(circle at 35% 30%, #fb7185, #e11d48 65%, #9f1239)'
        : 'radial-gradient(circle at 35% 30%, #334155, #0f172a 70%)';
      html += `
        <span class="flex items-center justify-center">
          <span
            class="rounded-full block"
            style="width:${pipPct};height:${pipPct};background:${pipBg};box-shadow:inset 0 2px 3px rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.8);"
          ></span>
        </span>`;
    } else {
      html += '<span></span>';
    }
  }
  return html;
}

// ════════════════════════════════════════════════════════════════════════════
// MAIN VIEW RENDER
// ════════════════════════════════════════════════════════════════════════════

export function renderSnakeLadder() {
  const holdActive = teacherHoldMode;
  return `
    <div id="snake-stage-root" class="arcade-stage-day flex flex-col lg:flex-row w-full h-full select-none overflow-y-auto lg:overflow-hidden relative">

      <!-- LEFT: PAPAN PETUALANGAN NUSANTARA CERAH (10x10 + SVG + OVERLAY PION) -->
      <div
        id="snake-board-stage"
        class="flex-1 min-w-0 min-h-0 flex items-center justify-center p-2 sm:p-3 overflow-hidden relative"
      >
        <div
          id="snake-board-wrapper"
          class="relative max-w-full max-h-full aspect-square rounded-3xl p-2 sm:p-2.5 shrink-0"
          style="height:100%;aspect-ratio:1 / 1;background:linear-gradient(145deg,#fef3c7,#fde68a 45%,#f59e0b);border:4px solid #b45309;box-shadow:0 8px 0 rgba(146,64,14,0.32),0 18px 32px rgba(15,23,42,0.18);"
        >
          <!-- DEDICATED INNER COORDINATE CONTAINER (Grid + SVG + Pawns share exact 0..100% bounds) -->
          <div id="snake-board-inner" class="relative w-full h-full rounded-2xl overflow-hidden" style="background:#fffbeb;">

            <!-- GRID KOTAK 1-100 -->
            <div
              id="snake-board-grid"
              class="w-full h-full grid grid-cols-10 grid-rows-10"
              style="gap:2px;padding:1px;"
            ></div>

            <!-- SVG VISUAL CONNECTOR (TANGGA BAMBU & ULAR KARTUN EKSPRESIF) -->
            <svg
              id="snake-svg-overlay"
              class="absolute inset-0 w-full h-full pointer-events-none z-10"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
            ></svg>

            <!-- OVERLAY PION MASKOT NUSANTARA (SMOOTH ARC-HOP) -->
            <div
              id="snake-pawns-layer"
              class="absolute inset-0 w-full h-full pointer-events-none z-20"
            ></div>

            <!-- FLOATING ACTION BANNER LAYER (NAIK TANGGA / AWAS ULAR / +1 BONUS) -->
            <div
              id="snake-board-banner-layer"
              class="absolute inset-0 w-full h-full pointer-events-none z-30 flex items-center justify-center p-4"
            ></div>

          </div>
        </div>
      </div>

      <!-- RIGHT: PANEL KONTROL GURU (ATAS 30%) & DOCK DADU RAKSASA MURID (BAWAH 70%) -->
      <div
        id="snake-control-panel"
        role="region"
        aria-label="Panel Kontrol Ular Tangga"
        class="w-full lg:w-96 xl:w-96 bg-white/95 border-t-2 lg:border-t-0 lg:border-l-2 border-sky-200 p-2.5 sm:p-3 flex flex-col justify-between gap-2 z-20 shrink-0 lg:h-full overflow-y-auto text-slate-800"
        style="box-shadow:-6px 0 24px rgba(15,23,42,0.06);"
      >

        <!-- TOP TEACHER ZONE: Judul, Jumlah Tim, Filter Kurikulum & Mode Bahas Guru -->
        <div class="flex flex-col gap-1.5 shrink-0">
          <div class="flex items-center justify-between gap-2">
            <span
              class="arcade-pill text-xs font-black"
              style="background:#dcfce7;color:#065f46;border-color:#6ee7b7;"
            >
              🌴 Petualangan Nusantara
            </span>
            <div class="flex items-center gap-1.5">
              <label for="snake-team-count-select" class="text-xs font-extrabold text-slate-600">Tim:</label>
              <select
                id="snake-team-count-select"
                class="bg-sky-50 text-slate-800 text-xs font-extrabold px-2 py-1 rounded-xl border-2 border-sky-200 cursor-pointer focus:outline-none focus:border-sky-500"
              >
                <option value="2">2 Tim</option>
                <option value="3">3 Tim</option>
                <option value="4">4 Tim</option>
              </select>
            </div>
          </div>

          <!-- Filter Kurikulum Merdeka + Toggle Bahas Guru -->
          <div class="rounded-2xl p-2 border-2 border-sky-200 flex flex-col gap-1.5" style="background:#f0f9ff;">
            <div class="grid grid-cols-2 gap-1.5">
              <div>
                <label for="snake-fase-select" class="block text-xs font-extrabold text-sky-900 leading-tight mb-0.5">
                  Jenjang
                </label>
                <select
                  id="snake-fase-select"
                  class="w-full bg-white text-slate-800 text-xs font-bold px-2 py-1 rounded-xl border border-sky-300 cursor-pointer"
                >
                  <option value="fase-a">Fase A (Kls 1–2)</option>
                  <option value="fase-b" selected>Fase B (Kls 3–4)</option>
                  <option value="fase-c">Fase C (Kls 5–6)</option>
                </select>
              </div>
              <div>
                <label for="snake-tingkat-select" class="block text-xs font-extrabold text-sky-900 leading-tight mb-0.5">
                  Tingkat
                </label>
                <select
                  id="snake-tingkat-select"
                  class="w-full bg-white text-slate-800 text-xs font-bold px-2 py-1 rounded-xl border border-sky-300 cursor-pointer"
                >
                  <option value="mudah">🟢 Mudah</option>
                  <option value="sedang" selected>🟡 Sedang</option>
                  <option value="hebat">🔴 Hebat</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-1.5">
              <div>
                <label for="snake-mapel-select" class="block text-xs font-extrabold text-sky-900 leading-tight mb-0.5">
                  Mata Pelajaran
                </label>
                <select
                  id="snake-mapel-select"
                  class="w-full bg-white text-slate-800 text-xs font-bold px-2 py-1 rounded-xl border border-sky-300 cursor-pointer"
                >
                  <option value="all" selected>🌈 Semua Mapel</option>
                  <option value="Matematika">📐 Matematika</option>
                  <option value="IPAS">🌿 IPAS</option>
                  <option value="B. Indonesia">📖 B. Indonesia</option>
                  <option value="Pancasila">🦅 Pancasila</option>
                  <option value="PJOK">🏃 PJOK</option>
                  <option value="Seni">🎨 Seni</option>
                  <option value="B. Inggris">🌍 B. Inggris</option>
                </select>
              </div>
              <div>
                <label for="snake-paket-select" class="block text-xs font-extrabold text-sky-900 leading-tight mb-0.5">
                  Paket Soal
                </label>
                <select
                  id="snake-paket-select"
                  class="w-full bg-white text-slate-800 text-xs font-bold px-2 py-1 rounded-xl border border-sky-300 cursor-pointer"
                >
                  <option value="all" selected>🎲 Acak Semua</option>
                  <option value="1">Paket 1</option>
                  <option value="2">Paket 2</option>
                  <option value="3">Paket 3</option>
                  <option value="4">Paket 4</option>
                  <option value="5">Paket 5</option>
                </select>
              </div>
            </div>

            <!-- Toggle Mode Tahan & Bahas Guru -->
            <button
              type="button"
              id="btn-snake-teacher-hold"
              aria-pressed="${holdActive ? 'true' : 'false'}"
              class="w-full flex items-center justify-between gap-2 px-2.5 py-1 rounded-xl border-2 text-xs font-extrabold transition-all cursor-pointer"
              style="${holdActive
                ? 'background:#fef3c7;border-color:#f59e0b;color:#92400e;'
                : 'background:#ffffff;border-color:#cbd5e1;color:#475569;'}"
              title="Jika aktif, kartu soal menunggu guru menekan Lanjut Permainan setelah selesai membahas"
            >
              <span>🧑‍🏫 Tahan &amp; Bahas Guru</span>
              <span id="snake-teacher-hold-pill" class="px-2 py-0.5 rounded-full text-xs font-black" style="${holdActive ? 'background:#f59e0b;color:#ffffff;' : 'background:#e2e8f0;color:#334155;'}">
                ${holdActive ? 'AKTIF' : 'AUTO 2,2 dtk'}
              </span>
            </button>
          </div>

          <!-- Papan Posisi & Skor Tim -->
          <div id="snake-team-positions-list" class="grid grid-cols-2 gap-1.5">
            <!-- Dirender dinamis oleh updateControlPanel() -->
          </div>
        </div>

        <!-- LOWER 70% CHILD-REACHABLE ZONE: Indikator Giliran & Dadu 3D Raksasa -->
        <div
          id="snake-dice-dock"
          class="flex-1 min-h-0 flex flex-col items-center justify-center rounded-3xl p-2 sm:p-2.5 border-2 transition-all"
          style="background:linear-gradient(180deg,#fffdf7,#fef9c3 120%);border-color:#fcd34d;"
        >
          <div class="text-center mb-1.5">
            <div class="text-xs font-extrabold uppercase tracking-wider text-slate-500 leading-tight">
              Giliran Melempar:
            </div>
            <div
              id="snake-current-turn-label"
              class="arcade-display text-lg sm:text-xl font-black mt-0.5 leading-tight"
              style="color:#ef4444;"
            >
              🦁 Singa Merah
            </div>
          </div>

          <!-- GIANT 3D TUMBLING PIP DICE BUTTON -->
          <button
            id="btn-snake-roll-dice"
            type="button"
            aria-label="Kocok Dadu Raksasa"
            class="group relative flex flex-col items-center justify-center rounded-3xl p-1.5 cursor-pointer select-none focus:outline-none transition-transform"
            style="touch-action:manipulation;"
          >
            <!-- Active Team Glowing Aura Ring -->
            <div
              id="snake-dice-aura"
              class="rounded-3xl p-1.5 transition-all duration-300"
              style="background:rgba(239,68,68,0.16);box-shadow:0 0 0 4px rgba(239,68,68,0.28),0 10px 22px rgba(239,68,68,0.24);"
            >
              <!-- 3D Tactile White Die Cube -->
              <div
                id="snake-dice-cube"
                class="w-24 h-24 xl:w-32 xl:h-32 rounded-3xl grid grid-cols-3 grid-rows-3 p-2.5 transition-transform duration-100"
                style="background:linear-gradient(155deg,#ffffff 0%,#f8fafc 65%,#e2e8f0 100%);border:3px solid #cbd5e1;box-shadow:inset 0 4px 0 #ffffff, 0 7px 0 #94a3b8, 0 12px 18px rgba(15,23,42,0.24);transform-style:preserve-3d;"
              >
                ${renderDicePipsHtml(gameState.diceValue)}
              </div>
            </div>

            <span
              id="snake-dice-cta-label"
              class="arcade-btn arcade-btn-amber arcade-btn-sm mt-2 px-4 text-sm font-black uppercase tracking-wide"
            >
              🎲 Kocok Dadu!
            </span>
          </button>

          <p class="text-xs text-slate-600 font-bold mt-1 leading-tight text-center">
            Sentuh dadu agar maskot melompat!
          </p>
        </div>

        <!-- FOOTER CONTROLS: Jeda Guru & Reset -->
        <div class="pt-1.5 border-t-2 border-sky-100 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            id="btn-snake-pause"
            class="arcade-btn arcade-btn-amber arcade-btn-sm flex-1 text-xs font-extrabold"
          >
            <i class="fas fa-pause"></i> Jeda Guru
          </button>
          <button
            type="button"
            id="btn-snake-reset"
            class="arcade-btn arcade-btn-white arcade-btn-sm flex-1 text-xs font-extrabold"
          >
            <i class="fas fa-rotate-right"></i> Reset
          </button>
        </div>

      </div>

      <!-- KARTU TANTANGAN SOAL MODAL (LEBAR, CERAH, KONTRAS TINGGI 72" IFP) -->
      <div
        id="snake-challenge-modal"
        class="absolute inset-0 bg-slate-950/65 backdrop-blur-sm z-40 flex items-center justify-center p-3 sm:p-5 hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="snake-challenge-question"
      >
        <div
          class="arcade-card w-full max-w-3xl p-5 sm:p-7 shadow-2xl space-y-4 max-h-full overflow-y-auto arcade-pop"
          style="background:#fffdf7;border:4px solid #fbbf24;color:#0f172a;"
        >
          <!-- Modal Header -->
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div
                id="snake-challenge-team-avatar"
                class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center text-2xl sm:text-3xl shrink-0 border-2 border-white shadow-md"
                style="background:#ef4444;"
              >
                🦁
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    id="snake-challenge-mapel-badge"
                    class="arcade-pill text-xs font-black uppercase tracking-wide"
                    style="background:#e0f2fe;color:#0369a1;border-color:#7dd3fc;"
                  >
                    📐 Matematika
                  </span>
                  <span
                    id="snake-challenge-tile-badge"
                    class="arcade-pill text-xs font-black"
                    style="background:#fef3c7;color:#92400e;border-color:#fcd34d;"
                  >
                    ⭐ Kotak Tantangan
                  </span>
                </div>
                <div id="snake-challenge-team-label" class="text-xs sm:text-sm font-extrabold text-slate-600 mt-1">
                  Tantangan untuk Singa Merah — Benar: +1 langkah &amp; lempar lagi!
                </div>
              </div>
            </div>

            <!-- Tombol Mode Tahan Guru & Baca Soal (Web Speech id-ID untuk Fase A) -->
            <div class="flex items-center gap-2 shrink-0">
              <button
                type="button"
                id="btn-snake-modal-hold-toggle"
                aria-pressed="${holdActive ? 'true' : 'false'}"
                class="arcade-pill text-xs font-black cursor-pointer transition-all"
                style="${holdActive
                  ? 'background:#fef3c7;color:#92400e;border-color:#f59e0b;'
                  : 'background:#f1f5f9;color:#475569;border-color:#cbd5e1;'}"
                title="Aktifkan agar soal ditahan sampai guru menekan Lanjut Permainan"
              >
                🧑‍🏫 ${holdActive ? 'Tahan: ON' : 'Auto 2,2d'}
              </button>
              <button
                type="button"
                id="btn-snake-challenge-speak"
                class="arcade-speak-btn shrink-0"
                aria-label="Bacakan pertanyaan dengan suara"
                title="Bacakan soal untuk murid"
              >
                <i class="fas fa-volume-high text-lg" aria-hidden="true"></i>
              </button>
            </div>
          </div>

          <!-- Kotak Pertanyaan -->
          <div class="rounded-2xl bg-white border-2 border-amber-200 px-4 py-4 sm:px-6 sm:py-5 shadow-sm">
            <h3
              id="snake-challenge-question"
              class="arcade-display text-xl sm:text-2xl font-black text-slate-900 leading-snug"
            >
              Pertanyaan akan muncul di sini...
            </h3>
          </div>

          <!-- 4 Pilihan Jawaban Chunky 3D A/B/C/D -->
          <div id="snake-challenge-options" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <!-- Dirender dinamis -->
          </div>

          <!-- Panel Feedback & Pembahasan Guru -->
          <div id="snake-challenge-feedback" class="hidden rounded-2xl p-4 border-2 text-left space-y-2">
            <!-- Dirender dinamis -->
          </div>

          <!-- Tombol Lanjut (muncul setelah menjawab) -->
          <div id="snake-challenge-footer" class="hidden flex flex-wrap items-center justify-between gap-3 pt-1">
            <span id="snake-challenge-timer-hint" class="text-xs sm:text-sm font-bold text-slate-500"></span>
            <button
              type="button"
              id="btn-snake-challenge-continue"
              class="arcade-btn arcade-btn-emerald arcade-btn-lg px-7 text-base sm:text-lg"
            >
              ▶ Lanjut Permainan
            </button>
          </div>
        </div>
      </div>

      <!-- TEACHER PAUSE OVERLAY (CERAH & RAMAH KELAS) -->
      <div
        id="snake-pause-overlay"
        class="absolute inset-0 bg-slate-950/65 backdrop-blur-sm z-50 flex items-center justify-center p-4 hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Mode Diskusi Guru Aktif"
      >
        <div
          class="arcade-card max-w-lg w-full p-6 sm:p-8 text-center space-y-4 arcade-pop"
          style="background:#fffdf7;border:4px solid #fbbf24;color:#0f172a;"
        >
          <div class="flex justify-center">
            ${renderMascot('idle', { theme: 'kancil', size: 74, label: 'Yuk bahas bersama guru dulu!' })}
          </div>
          <h3 class="arcade-display text-2xl sm:text-3xl font-black text-slate-900">
            Mode Diskusi Guru Aktif
          </h3>
          <p class="text-sm sm:text-base font-semibold text-slate-600 leading-relaxed">
            Permainan dijeda sementara agar guru dapat mengajak murid berdiskusi atau membahas materi soal.
          </p>
          <button
            type="button"
            id="btn-snake-resume"
            class="arcade-btn arcade-btn-emerald arcade-btn-lg px-8 text-base sm:text-lg"
          >
            <i class="fas fa-play"></i> Lanjutkan Permainan
          </button>
        </div>
      </div>

      <!-- WINNER PODIUM MODAL (renderVictoryPodium + REKAP FORMATIF) -->
      <div
        id="snake-winner-modal"
        class="absolute inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5 hidden overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Podium Juara Ular Tangga Kelas"
      >
        <div id="snake-winner-content" class="w-full max-w-3xl my-auto">
          <!-- Dirender oleh renderVictoryPodium() -->
        </div>
      </div>

    </div>
  `;
}

// ════════════════════════════════════════════════════════════════════════════
// COORDINATE GEOMETRY & RESPONSIVE SQUARE SIZING
// ════════════════════════════════════════════════════════════════════════════

function getTileCenterPercent(tileNumber) {
  const safeNum = Math.max(1, Math.min(100, Number(tileNumber) || 1));
  const rowFromBottom = Math.floor((safeNum - 1) / 10); // 0..9
  const colFromLeft =
    rowFromBottom % 2 === 0
      ? (safeNum - 1) % 10
      : 9 - ((safeNum - 1) % 10);

  // Pitch grid 10x10 dengan gap tipis (2px pada papan ~600px ≈ 0.35%)
  const gapPct = 0.34;
  const cellPct = (100 - 9 * gapPct) / 10; // 9.694%
  const x = colFromLeft * (cellPct + gapPct) + cellPct * 0.5;
  const y = (9 - rowFromBottom) * (cellPct + gapPct) + cellPct * 0.5;
  return { x, y };
}

function fitBoardSquare() {
  const stage = document.getElementById('snake-board-stage');
  const wrapper = document.getElementById('snake-board-wrapper');
  if (!stage || !wrapper) return;

  const rect = stage.getBoundingClientRect();
  if (!rect || rect.width < 80) return;

  const pad = rect.width >= 640 ? 20 : 12;
  const isStacked = typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 1024;
  const maxH = isStacked
    ? Math.max(300, Math.floor((window.innerHeight || 720) * 0.62))
    : rect.height;
  if (maxH < 80) return;

  const side = Math.max(220, Math.floor(Math.min(rect.width - pad, maxH - pad)));
  wrapper.style.width = `${side}px`;
  wrapper.style.height = `${side}px`;
}

// ════════════════════════════════════════════════════════════════════════════
// SVG BAMBOO/WOODEN LADDERS & EXPRESSIVE CARTOON SNAKES
// ════════════════════════════════════════════════════════════════════════════

function drawSvgConnectors() {
  const svg = document.getElementById('snake-svg-overlay');
  if (!svg) return;

  const parts = [];
  parts.push(`
    <defs>
      <filter id="snakeDropShadow" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0.4" dy="0.65" stdDeviation="0.55" flood-color="#0f172a" flood-opacity="0.28" />
      </filter>
      <linearGradient id="bambooRailGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fde68a" />
        <stop offset="45%" stop-color="#f59e0b" />
        <stop offset="100%" stop-color="#b45309" />
      </linearGradient>
      <linearGradient id="bambooRungGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#fbbf24" />
        <stop offset="50%" stop-color="#fef08a" />
        <stop offset="100%" stop-color="#d97706" />
      </linearGradient>
    </defs>
  `);

  // 1. TANGGA BAMBU / KAYU NUSANTARA (2 Rel + Anak Tangga + Simpul + Bayangan)
  Object.entries(LADDERS).forEach(([fromStr, toStr]) => {
    const from = parseInt(fromStr, 10);
    const to = parseInt(toStr, 10);
    const p1 = getTileCenterPercent(from);
    const p2 = getTileCenterPercent(to);

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.01) return;

    // Sedikit menjorok dari pusat kotak agar nomor kotak tetap terbaca
    const inset = Math.min(2.2, len * 0.12);
    const ux = dx / len;
    const uy = dy / len;
    const sx = p1.x + ux * inset;
    const sy = p1.y + uy * inset;
    const ex = p2.x - ux * inset;
    const ey = p2.y - uy * inset;

    const spanX = ex - sx;
    const spanY = ey - sy;
    const spanLen = Math.sqrt(spanX * spanX + spanY * spanY);

    // Vektor normal tegak lurus rel (lebar tangga ±1.55%)
    const halfW = 1.55;
    const nx = (-uy) * halfW;
    const ny = ux * halfW;

    const rungCount = Math.max(3, Math.floor(spanLen / 3.3));
    let rungsMarkup = '';
    for (let i = 1; i <= rungCount; i++) {
      const t = i / (rungCount + 1);
      const cx = sx + t * spanX;
      const cy = sy + t * spanY;
      const rx1 = (cx + nx).toFixed(2);
      const ry1 = (cy + ny).toFixed(2);
      const rx2 = (cx - nx).toFixed(2);
      const ry2 = (cy - ny).toFixed(2);

      rungsMarkup += `
        <line x1="${rx1}" y1="${ry1}" x2="${rx2}" y2="${ry2}" stroke="#78350f" stroke-width="1.05" stroke-linecap="round" />
        <line x1="${rx1}" y1="${ry1}" x2="${rx2}" y2="${ry2}" stroke="url(#bambooRungGrad)" stroke-width="0.6" stroke-linecap="round" />
        <circle cx="${rx1}" cy="${ry1}" r="0.45" fill="#92400e" />
        <circle cx="${rx2}" cy="${ry2}" r="0.45" fill="#92400e" />
      `;
    }

    const lx1 = (sx + nx).toFixed(2);
    const ly1 = (sy + ny).toFixed(2);
    const lx2 = (ex + nx).toFixed(2);
    const ly2 = (ey + ny).toFixed(2);
    const rx1 = (sx - nx).toFixed(2);
    const ry1 = (sy - ny).toFixed(2);
    const rx2 = (ex - nx).toFixed(2);
    const ry2 = (ey - ny).toFixed(2);

    parts.push(`
      <g filter="url(#snakeDropShadow)" opacity="0.95">
        ${rungsMarkup}
        <!-- Rel Kiri -->
        <line x1="${lx1}" y1="${ly1}" x2="${lx2}" y2="${ly2}" stroke="#78350f" stroke-width="1.35" stroke-linecap="round" />
        <line x1="${lx1}" y1="${ly1}" x2="${lx2}" y2="${ly2}" stroke="url(#bambooRailGrad)" stroke-width="0.82" stroke-linecap="round" />
        <line x1="${lx1}" y1="${ly1}" x2="${lx2}" y2="${ly2}" stroke="#fef9c3" stroke-width="0.22" stroke-linecap="round" opacity="0.7" />
        <!-- Rel Kanan -->
        <line x1="${rx1}" y1="${ry1}" x2="${rx2}" y2="${ry2}" stroke="#78350f" stroke-width="1.35" stroke-linecap="round" />
        <line x1="${rx1}" y1="${ry1}" x2="${rx2}" y2="${ry2}" stroke="url(#bambooRailGrad)" stroke-width="0.82" stroke-linecap="round" />
        <line x1="${rx1}" y1="${ry1}" x2="${rx2}" y2="${ry2}" stroke="#fef9c3" stroke-width="0.22" stroke-linecap="round" opacity="0.7" />
      </g>
    `);
  });

  // 2. ULAR KARTUN EKSPRESIF (Kurva S, Sisik Bintik, Mata Ceria, Pipi Merona, Ekor Melingkar)
  Object.entries(SNAKES).forEach(([fromStr, toStr], idx) => {
    const from = parseInt(fromStr, 10);
    const to = parseInt(toStr, 10);
    const pHead = getTileCenterPercent(from);
    const pTail = getTileCenterPercent(to);
    const pal = SNAKE_PALETTES[idx % SNAKE_PALETTES.length];

    const dx = pTail.x - pHead.x;
    const dy = pTail.y - pHead.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.01) return;

    const ux = dx / dist;
    const uy = dy / dist;
    // Vektor normal untuk gelombang tubuh S-curve
    const nx = -uy;
    const ny = ux;
    const waveSign = idx % 2 === 0 ? 1 : -1;
    const amp = Math.min(8.5, Math.max(4.0, dist * 0.24)) * waveSign;

    const c1x = pHead.x + dx * 0.32 + nx * amp;
    const c1y = pHead.y + dy * 0.32 + ny * amp;
    const c2x = pHead.x + dx * 0.68 - nx * amp;
    const c2y = pHead.y + dy * 0.68 - ny * amp;

    // Ekor melingkar manis di ujung ekor
    const curlCtrlX = pTail.x + ux * 2.2 - nx * (2.6 * waveSign);
    const curlCtrlY = pTail.y + uy * 2.2 - ny * (2.6 * waveSign);
    const curlEndX = pTail.x - ux * 0.5 - nx * (2.8 * waveSign);
    const curlEndY = pTail.y - uy * 0.5 - ny * (2.8 * waveSign);

    const bodyD = `M ${pHead.x.toFixed(2)} ${pHead.y.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${pTail.x.toFixed(2)} ${pTail.y.toFixed(2)}`;
    const tailCurlD = `M ${pTail.x.toFixed(2)} ${pTail.y.toFixed(2)} Q ${curlCtrlX.toFixed(2)} ${curlCtrlY.toFixed(2)} ${curlEndX.toFixed(2)} ${curlEndY.toFixed(2)}`;

    // Arah kepala menghadap sedikit berlawanan dari leher agar tampak lucu menyapa murid
    const headAngleDeg = (Math.atan2(pHead.y - c1y, pHead.x - c1x) * 180) / Math.PI;

    parts.push(`
      <g filter="url(#snakeDropShadow)" opacity="0.96">
        <!-- Ekor melingkar -->
        <path d="${tailCurlD}" fill="none" stroke="${pal.outline}" stroke-width="1.5" stroke-linecap="round" />
        <path d="${tailCurlD}" fill="none" stroke="${pal.body}" stroke-width="0.9" stroke-linecap="round" />

        <!-- Tubuh utama ular -->
        <path d="${bodyD}" fill="none" stroke="${pal.outline}" stroke-width="2.95" stroke-linecap="round" />
        <path d="${bodyD}" fill="none" stroke="${pal.body}" stroke-width="2.2" stroke-linecap="round" />

        <!-- Pola sisik bintik-bintik ceria -->
        <path d="${bodyD}" fill="none" stroke="${pal.spot}" stroke-width="0.95" stroke-dasharray="0.2 2.35" stroke-linecap="round" />
        <path d="${bodyD}" fill="none" stroke="${pal.belly}" stroke-width="0.45" stroke-dasharray="1.0 2.6" stroke-linecap="round" opacity="0.7" />

        <!-- Kepala ular kartun tersenyum -->
        <g transform="translate(${pHead.x.toFixed(2)} ${pHead.y.toFixed(2)}) rotate(${headAngleDeg.toFixed(1)})">
          <!-- Lidah mungil bercabang -->
          <path d="M 2.0 0 L 3.4 0 M 3.4 0 L 4.0 -0.55 M 3.4 0 L 4.0 0.55" fill="none" stroke="#f43f5e" stroke-width="0.34" stroke-linecap="round" />
          <!-- Bentuk kepala lonjong imut -->
          <ellipse cx="0.2" cy="0" rx="2.35" ry="1.95" fill="${pal.body}" stroke="${pal.outline}" stroke-width="0.48" />
          <!-- Pipi merona -->
          <circle cx="0.8" cy="-1.1" r="0.36" fill="${pal.cheek}" opacity="0.75" />
          <circle cx="0.8" cy="1.1" r="0.36" fill="${pal.cheek}" opacity="0.75" />
          <!-- Mata besar ekspresif -->
          <circle cx="0.25" cy="-0.85" r="0.72" fill="#ffffff" stroke="${pal.outline}" stroke-width="0.22" />
          <circle cx="0.25" cy="0.85" r="0.72" fill="#ffffff" stroke="${pal.outline}" stroke-width="0.22" />
          <circle cx="0.48" cy="-0.82" r="0.36" fill="#0f172a" />
          <circle cx="0.48" cy="0.82" r="0.36" fill="#0f172a" />
          <circle cx="0.58" cy="-0.96" r="0.14" fill="#ffffff" />
          <circle cx="0.58" cy="0.68" r="0.14" fill="#ffffff" />
          <!-- Senyum jahil lucu -->
          <path d="M 1.35 -0.55 Q 1.95 0 1.35 0.55" fill="none" stroke="#ffffff" stroke-width="0.28" stroke-linecap="round" />
        </g>
      </g>
    `);
  });

  svg.innerHTML = parts.join('');
}

// ════════════════════════════════════════════════════════════════════════════
// BOARD GRID BUILDER (100 SUNLIT TILES + ZIGZAG HINTS + STAR HALO + CROWN)
// ════════════════════════════════════════════════════════════════════════════

function buildBoardGrid() {
  const grid = document.getElementById('snake-board-grid');
  if (!grid) return;

  const cellsHtml = [];

  for (let r = 10; r >= 1; r--) {
    for (let c = 1; c <= 10; c++) {
      const num = r % 2 === 0 ? r * 10 - c + 1 : (r - 1) * 10 + c;
      const isLadderStart = Boolean(LADDERS[num]);
      const isLadderEnd = LADDER_DESTINATIONS.has(num);
      const isSnakeStart = Boolean(SNAKES[num]);
      const isSnakeEnd = SNAKE_DESTINATIONS.has(num);
      const isChallenge = CHALLENGE_TILE_SET.has(num);
      const isTurnUp = num < 100 && num % 10 === 0;
      const isRowStart = num > 1 && num % 10 === 1;

      const pastel = TILE_PASTELS[(r + c) % TILE_PASTELS.length];
      let bgStyle = `background:${pastel.bg};border-color:${pastel.border};`;
      let numColor = '#334155';
      let extraClass = '';
      let cornerBadge = '';
      let centerDeco = '';

      if (num === 100) {
        bgStyle = 'background:linear-gradient(135deg,#fef08a,#f59e0b);border-color:#b45309;border-width:2px;box-shadow:inset 0 2px 0 rgba(255,255,255,0.7);';
        numColor = '#78350f';
        extraClass = 'arcade-shine';
        cornerBadge = '<span class="leading-none" style="font-size:13px;" aria-hidden="true">👑</span>';
        centerDeco = '<span class="leading-none font-black uppercase" style="font-size:8px;color:#78350f;">JUARA</span>';
      } else if (num === 1) {
        bgStyle = 'background:linear-gradient(135deg,#bbf7d0,#4ade80);border-color:#15803d;border-width:2px;';
        numColor = '#14532d';
        cornerBadge = '<span class="leading-none" style="font-size:11px;" aria-hidden="true">🚩</span>';
        centerDeco = '<span class="leading-none font-black uppercase" style="font-size:8px;color:#14532d;">MULAI →</span>';
      } else if (isChallenge) {
        bgStyle = 'background:linear-gradient(145deg,#fef9c3,#fde68a 60%,#bae6fd);border-color:#0284c7;border-width:2px;';
        numColor = '#0c4a6e';
        cornerBadge = '<span class="inline-flex items-center justify-center rounded-full animate-pulse" style="width:16px;height:16px;background:rgba(250,204,21,0.45);box-shadow:0 0 8px rgba(245,158,11,0.7);font-size:10px;" aria-hidden="true">⭐</span>';
        centerDeco = '<span class="font-black uppercase tracking-tight leading-none" style="font-size:8px;color:#0369a1;">SOAL</span>';
      } else if (isLadderStart) {
        bgStyle = 'background:linear-gradient(145deg,#dcfce7,#bbf7d0);border-color:#10b981;border-width:2px;';
        numColor = '#065f46';
        cornerBadge = `<span class="font-black leading-none" style="font-size:9px;color:#047857;">🪜${LADDERS[num]}</span>`;
      } else if (isSnakeStart) {
        bgStyle = 'background:linear-gradient(145deg,#ffe4e6,#fecdd3);border-color:#f43f5e;border-width:2px;';
        numColor = '#9f1239';
        cornerBadge = `<span class="font-black leading-none" style="font-size:9px;color:#be123c;">🐍${SNAKES[num]}</span>`;
      } else if (isLadderEnd) {
        bgStyle = 'background:#ecfdf5;border-color:#6ee7b7;';
        numColor = '#047857';
      } else if (isSnakeEnd) {
        bgStyle = 'background:#fff1f2;border-color:#fda4af;';
        numColor = '#9f1239';
      }

      // Panah arah zigzag halus (10→11, 20→21, ..., dan awal baris)
      let dirHint = '';
      if (isTurnUp) {
        dirHint = '<span class="absolute bottom-0.5 right-1 font-black pointer-events-none" style="font-size:10px;color:#0284c7;opacity:0.75;" aria-hidden="true">↑</span>';
      } else if (isRowStart) {
        const arrow = r % 2 === 0 ? '←' : '→';
        dirHint = `<span class="absolute bottom-0.5 right-1 font-black pointer-events-none" style="font-size:9px;color:#64748b;opacity:0.65;" aria-hidden="true">${arrow}</span>`;
      }

      cellsHtml.push(`
        <div
          id="snake-tile-${num}"
          class="rounded-lg border flex flex-col justify-between p-1 relative overflow-hidden ${extraClass}"
          style="${bgStyle}"
        >
          <div class="flex items-start justify-between gap-0.5 leading-none">
            <span class="arcade-display font-black" style="font-size:clamp(9px,1.25vmin,13px);color:${numColor};">${num}</span>
            ${cornerBadge}
          </div>
          ${centerDeco ? `<div class="mt-auto text-center">${centerDeco}</div>` : ''}
          ${dirHint}
        </div>
      `);
    }
  }

  grid.innerHTML = cellsHtml.join('');
  drawSvgConnectors();
  ensurePawnElements();
  positionAllPawns(false);
  updateControlPanel();
}

// ════════════════════════════════════════════════════════════════════════════
// PERSISTENT MASCOT PAWN OVERLAY (SMOOTH ARC-HOP, ZERO DOM FLICKER)
// ════════════════════════════════════════════════════════════════════════════

function ensurePawnElements() {
  const layer = document.getElementById('snake-pawns-layer');
  if (!layer) return;

  layer.innerHTML = '';
  const activeTeams = gameState.teams.slice(0, gameState.teamCount);

  activeTeams.forEach((team, idx) => {
    const pawn = document.createElement('div');
    pawn.id = `snake-pawn-${team.id}`;
    pawn.dataset.teamIdx = String(idx);
    pawn.className = 'absolute flex items-center justify-center';
    pawn.style.cssText =
      'left:5%;top:95%;transform:translate(-50%,-50%);transition:left 210ms cubic-bezier(.34,1.2,.64,1),top 210ms cubic-bezier(.34,1.2,.64,1);will-change:left,top;z-index:22;';

    pawn.innerHTML = `
      <div
        class="snake-pawn-body rounded-full flex items-center justify-center relative"
        style="width:clamp(28px,4.2vmin,40px);height:clamp(28px,4.2vmin,40px);background:${team.color};border:3px solid #ffffff;box-shadow:0 4px 0 ${team.edge}, 0 6px 14px rgba(15,23,42,0.34);transition:transform 130ms cubic-bezier(.34,1.56,.64,1), box-shadow 200ms ease;"
        title="${escapeHtml(team.name)}"
      >
        <span class="leading-none" style="font-size:clamp(15px,2.3vmin,22px);filter:drop-shadow(0 1px 1px rgba(0,0,0,0.25));" aria-hidden="true">${team.icon}</span>
      </div>
    `;
    layer.appendChild(pawn);
  });
}

function getCoOccupancyOffset(slotIdx, totalOnTile) {
  if (totalOnTile <= 1) return { ox: 0, oy: 0 };
  if (totalOnTile === 2) {
    return slotIdx === 0 ? { ox: -1.65, oy: 0.4 } : { ox: 1.65, oy: -0.4 };
  }
  const quad = [
    { ox: -1.75, oy: -1.45 },
    { ox: 1.75, oy: -1.45 },
    { ox: -1.75, oy: 1.55 },
    { ox: 1.75, oy: 1.55 },
  ];
  return quad[slotIdx % 4];
}

function positionAllPawns(glideMode = false) {
  const activeTeams = gameState.teams.slice(0, gameState.teamCount);
  const byTile = new Map();

  activeTeams.forEach((t, idx) => {
    const pos = getDisplayPos(t);
    const list = byTile.get(pos) || [];
    list.push(idx);
    byTile.set(pos, list);
  });

  const moveMs = glideMode ? 620 : 210;
  const easing = glideMode ? 'cubic-bezier(.22,1,.36,1)' : 'cubic-bezier(.34,1.2,.64,1)';

  activeTeams.forEach((t, idx) => {
    const el = document.getElementById(`snake-pawn-${t.id}`);
    if (!el) return;

    const pos = getDisplayPos(t);
    const tileGroup = byTile.get(pos) || [idx];
    const slotIdx = tileGroup.indexOf(idx);
    const { x, y } = getTileCenterPercent(pos);
    const { ox, oy } = getCoOccupancyOffset(slotIdx, tileGroup.length);
    const isCurrent = idx === gameState.currentTurn;

    el.style.transition = `left ${moveMs}ms ${easing}, top ${moveMs}ms ${easing}`;
    el.style.left = `${(x + ox).toFixed(2)}%`;
    el.style.top = `${(y + oy).toFixed(2)}%`;
    el.style.zIndex = isCurrent ? '28' : '22';

    const body = el.querySelector('.snake-pawn-body');
    if (body) {
      body.title = `${t.name} — Kotak ${pos}`;
      body.style.boxShadow = isCurrent
        ? `0 0 0 4px #fde047, 0 4px 0 ${t.edge}, 0 8px 18px rgba(15,23,42,0.38)`
        : `0 4px 0 ${t.edge}, 0 6px 12px rgba(15,23,42,0.28)`;
    }
  });
}

async function hopPawnTo(team, nextPos, hopIdx, token, opts = {}) {
  const { isBounce = false, glide = false, visualOnly = false } = opts;
  if (visualOnly) {
    visualPosOverrides.set(team.id, nextPos);
  } else {
    visualPosOverrides.delete(team.id);
    team.pos = nextPos;
  }

  const pawnEl = document.getElementById(`snake-pawn-${team.id}`);
  const bodyEl = pawnEl ? pawnEl.querySelector('.snake-pawn-body') : null;

  if (bodyEl && !glide) {
    bodyEl.style.transform = isBounce
      ? 'translateY(-18px) scale(1.18) rotate(-8deg)'
      : 'translateY(-15px) scale(1.14)';
  }

  positionAllPawns(glide);
  updateTeamPositionsList();

  if (isBounce) {
    sfx.playBounce();
  } else if (!glide) {
    sfx.playStep(hopIdx);
  }

  if (glide) {
    if (!(await waitMs(660, token))) return false;
    return true;
  }

  if (!(await waitMs(115, token))) return false;
  if (bodyEl) {
    bodyEl.style.transform = 'translateY(1px) scale(1.08, 0.92)';
  }
  if (!(await waitMs(95, token))) return false;
  if (bodyEl) {
    bodyEl.style.transform = 'translateY(0) scale(1)';
  }
  return token === sessionToken;
}

function showBoardBanner(text, tone = 'good', token = sessionToken) {
  const layer = document.getElementById('snake-board-banner-layer');
  if (!layer) return;

  const palettes = {
    ladder: 'background:linear-gradient(135deg,#10b981,#059669);color:#ffffff;border:3px solid #fef08a;box-shadow:0 8px 0 #047857,0 16px 28px rgba(4,120,87,0.45);',
    snake: 'background:linear-gradient(135deg,#f43f5e,#e11d48);color:#ffffff;border:3px solid #fecdd3;box-shadow:0 8px 0 #9f1239,0 16px 28px rgba(159,18,57,0.42);',
    bonus: 'background:linear-gradient(135deg,#f59e0b,#ea580c);color:#ffffff;border:3px solid #fef9c3;box-shadow:0 8px 0 #b45309,0 16px 28px rgba(180,83,9,0.45);',
    bounce: 'background:linear-gradient(135deg,#7c3aed,#4f46e5);color:#ffffff;border:3px solid #ddd6fe;box-shadow:0 8px 0 #4338ca,0 16px 28px rgba(67,56,202,0.42);',
    good: 'background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#ffffff;border:3px solid #bae6fd;box-shadow:0 8px 0 #1d4ed8,0 16px 28px rgba(29,78,216,0.42);',
  };

  layer.innerHTML = `
    <div
      class="arcade-display arcade-pop px-6 py-3 rounded-3xl text-xl sm:text-2xl font-black tracking-wide text-center"
      style="${palettes[tone] || palettes.good}"
    >
      ${escapeHtml(text)}
    </div>
  `;

  scheduleTimer(() => {
    const target = document.getElementById('snake-board-banner-layer');
    if (target) target.innerHTML = '';
  }, 1150, token);
}

// ════════════════════════════════════════════════════════════════════════════
// CONTROL PANEL & TEAM SCOREBOARD SYNC
// ════════════════════════════════════════════════════════════════════════════

function updateTeamPositionsList() {
  const list = document.getElementById('snake-team-positions-list');
  if (!list) return;

  const activeTeams = gameState.teams.slice(0, gameState.teamCount);
  list.innerHTML = activeTeams
    .map((t, idx) => {
      const isCurrent = idx === gameState.currentTurn;
      const borderStyle = isCurrent
        ? `background:${t.softBg};border-color:${t.color};box-shadow:0 3px 0 ${t.softBorder};`
        : 'background:#f8fafc;border-color:#e2e8f0;';
      const starBadge =
        t.challengesCorrect > 0
          ? `<span class="text-xs font-black" style="color:#d97706;">⭐${t.challengesCorrect}</span>`
          : '';
      const displayPos = getDisplayPos(t);
      return `
        <div
          class="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl border-2 transition-all"
          style="${borderStyle}"
        >
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-base leading-none shrink-0" aria-hidden="true">${t.icon}</span>
            <span class="text-xs font-extrabold truncate" style="color:${isCurrent ? t.textDark : '#334155'};">
              ${escapeHtml(t.shortName)}
            </span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            ${starBadge}
            <span
              class="arcade-display text-xs font-black px-2 py-0.5 rounded-lg text-white"
              style="background:${t.color};"
            >
              ${displayPos}
            </span>
          </div>
        </div>
      `;
    })
    .join('');
}

function updateControlPanel() {
  const currentTeam = gameState.teams[gameState.currentTurn] || gameState.teams[0];
  const turnLabel = document.getElementById('snake-current-turn-label');
  const diceCta = document.getElementById('snake-dice-cta-label');
  const diceAura = document.getElementById('snake-dice-aura');
  const diceDock = document.getElementById('snake-dice-dock');
  const diceBtn = document.getElementById('btn-snake-roll-dice');

  if (turnLabel && currentTeam) {
    const safeName = escapeHtml(currentTeam.name);
    if (gameState.hasExtraRoll) {
      const safeBonus = escapeHtml(gameState.bonusReason || 'Bonus Lempar Dadu Lagi!');
      turnLabel.innerHTML = `
        <div class="flex items-center justify-center gap-1.5">
          <span aria-hidden="true">${currentTeam.icon}</span>
          <span>${safeName}</span>
        </div>
        <div
          class="mt-1.5 text-xs font-black px-3 py-1 rounded-full inline-block animate-pulse border"
          style="background:#fef3c7;color:#92400e;border-color:#f59e0b;"
        >
          ⭐ ${safeBonus}
        </div>
      `;
    } else {
      turnLabel.textContent = `${currentTeam.icon} ${currentTeam.name}`;
    }
    turnLabel.style.color = currentTeam.textDark;
  }

  if (diceAura && currentTeam) {
    diceAura.style.background = `${currentTeam.color}24`;
    diceAura.style.boxShadow = `0 0 0 5px ${currentTeam.color}42, 0 14px 28px ${currentTeam.color}38`;
  }

  if (diceDock && currentTeam) {
    diceDock.style.borderColor = currentTeam.softBorder;
    diceDock.style.background = `linear-gradient(180deg, #fffdf7, ${currentTeam.softBg})`;
  }

  if (diceCta) {
    if (gameState.hasExtraRoll) {
      diceCta.textContent = '⭐ Kocok Lagi! (Bonus)';
      diceCta.className = 'arcade-btn arcade-btn-emerald arcade-btn-sm mt-2 px-4 text-sm font-black uppercase tracking-wide arcade-heartbeat';
    } else {
      diceCta.textContent = '🎲 Kocok Dadu!';
      diceCta.className = 'arcade-btn arcade-btn-amber arcade-btn-sm mt-2 px-4 text-sm font-black uppercase tracking-wide';
    }
  }

  if (diceBtn) {
    const busy = gameState.isRolling || gameState.isMoving || gameState.gameWon;
    diceBtn.disabled = busy;
    diceBtn.style.opacity = busy ? '0.82' : '1';
  }

  updateTeamPositionsList();
  positionAllPawns(false);
}

function syncTeacherHoldButton() {
  const btn = document.getElementById('btn-snake-teacher-hold');
  const pill = document.getElementById('snake-teacher-hold-pill');
  if (!btn) return;
  btn.setAttribute('aria-pressed', teacherHoldMode ? 'true' : 'false');
  btn.style.background = teacherHoldMode ? '#fef3c7' : '#ffffff';
  btn.style.borderColor = teacherHoldMode ? '#f59e0b' : '#cbd5e1';
  btn.style.color = teacherHoldMode ? '#92400e' : '#475569';
  if (pill) {
    pill.textContent = teacherHoldMode ? 'AKTIF' : 'AUTO 2,2 dtk';
    pill.style.background = teacherHoldMode ? '#f59e0b' : '#e2e8f0';
    pill.style.color = teacherHoldMode ? '#ffffff' : '#334155';
  }
}

// ════════════════════════════════════════════════════════════════════════════
// DICE ROLL & PAWN MOVEMENT ENGINE (SESSION-TOKEN GUARDED)
// ════════════════════════════════════════════════════════════════════════════

async function rollDice() {
  if (gameState.isRolling || gameState.isMoving || gameState.gameWon || gameState.isPaused) return;

  const token = sessionToken;
  gameState.isRolling = true;
  gameState.hasExtraRoll = false;
  gameState.bonusReason = '';
  updateControlPanel();

  sfx.playDice();

  const cubeEl = document.getElementById('snake-dice-cube');
  const tumbleTransforms = [
    'rotate(-16deg) scale(1.08) translateY(-6px)',
    'rotate(18deg) scale(1.1) translateY(-10px)',
    'rotate(-22deg) scale(1.06) translateY(-4px)',
    'rotate(14deg) scale(1.12) translateY(-8px)',
    'rotate(-12deg) scale(1.05) translateY(-5px)',
    'rotate(20deg) scale(1.08) translateY(-7px)',
    'rotate(-8deg) scale(1.04) translateY(-3px)',
    'rotate(6deg) scale(1.02) translateY(-1px)',
  ];

  for (let i = 0; i < tumbleTransforms.length; i++) {
    if (!(await waitMs(62, token))) return;
    const tempVal = Math.floor(Math.random() * 6) + 1;
    if (cubeEl) {
      cubeEl.innerHTML = renderDicePipsHtml(tempVal);
      cubeEl.style.transform = tumbleTransforms[i];
    }
  }

  if (token !== sessionToken) return;

  const finalRoll = Math.floor(Math.random() * 6) + 1;
  gameState.diceValue = finalRoll;
  const currentTeam = gameState.teams[gameState.currentTurn];
  if (currentTeam) currentTeam.rolls += 1;

  if (cubeEl) {
    cubeEl.innerHTML = renderDicePipsHtml(finalRoll);
    cubeEl.style.transform = 'rotate(0deg) scale(1.14)';
    scheduleTimer(() => {
      if (cubeEl && cubeEl.isConnected) {
        cubeEl.style.transform = 'rotate(0deg) scale(1)';
      }
    }, 150, token);
  }

  if (finalRoll === 6 && cubeEl) {
    sfx.playBounce();
    spawnBurst(cubeEl, { kind: 'stars', count: 14 });
    spawnFloatText(cubeEl, '🎲 ANGKA 6!', { tone: 'combo' });
  }

  gameState.isRolling = false;
  await movePawn(finalRoll, token);
}

async function movePawn(steps, token) {
  if (token !== sessionToken) return;
  gameState.isMoving = true;
  updateControlPanel();

  const team = gameState.teams[gameState.currentTurn];
  if (!team) {
    gameState.isMoving = false;
    return;
  }

  // Bangun lintasan langkah eksplisit: bila melewati 100, maju sampai 100 dulu lalu memantul mundur!
  const stepPath = [];
  const willBounce = team.pos + steps > 100;
  if (!willBounce) {
    for (let p = team.pos + 1; p <= team.pos + steps; p++) {
      stepPath.push({ pos: p, isBounce: false });
    }
  } else {
    const overshoot = team.pos + steps - 100;
    for (let p = team.pos + 1; p <= 100; p++) {
      stepPath.push({ pos: p, isBounce: false });
    }
    for (let p = 99; p >= 100 - overshoot; p--) {
      stepPath.push({ pos: p, isBounce: true });
    }
  }

  const targetPos = stepPath.length > 0 ? stepPath[stepPath.length - 1].pos : team.pos;
  const dodgedSnakesThisRoll = new Set();
  let bounceBannerShown = false;

  for (let i = 0; i < stepPath.length; i++) {
    if (!(await waitWhilePaused(token))) return;

    const step = stepPath[i];
    const isIntermediate = i < stepPath.length - 1;

    if (step.isBounce && !bounceBannerShown) {
      bounceBannerShown = true;
      showBoardBanner('MEMANTUL DARI 100! ↩️', 'bounce', token);
      if (!(await waitMs(140, token))) return;
    }

    // Selama animasi memantul dari 100, render lompatan perantara (termasuk puncak 100) secara visual saja
    // agar cleanup di tengah animasi tidak pernah meninggalkan team.pos = 100 dengan gameWon = false.
    const isBounceVisualHop = willBounce && isIntermediate;
    const ok = await hopPawnTo(team, step.pos, i, token, {
      isBounce: step.isBounce,
      visualOnly: isBounceVisualHop,
    });
    if (!ok) return;

    // Catat ular yang berhasil dilompati dengan aman pada langkah perantara (bukan kotak mendarat akhir)
    if (isIntermediate && SNAKES[step.pos] && step.pos !== targetPos && !dodgedSnakesThisRoll.has(step.pos)) {
      dodgedSnakesThisRoll.add(step.pos);
      team.snakesDodged += 1;
    }

    if (!(await waitMs(35, token))) return;
  }

  // Pastikan override visual bersih dan posisi akhir targetPos terkunci rapi
  visualPosOverrides.delete(team.id);
  team.pos = targetPos;

  if (token !== sessionToken) return;
  if (!(await waitWhilePaused(token))) return;

  // 1. Cek Menang di Kotak 100
  if (team.pos === 100) {
    handleGameWon(team, token);
    return;
  }

  let getsExtraRoll = false;
  const pawnAnchor = document.getElementById(`snake-pawn-${team.id}`);

  // 2. Cek Kaki Tangga
  if (LADDERS[team.pos]) {
    const dest = LADDERS[team.pos];
    team.laddersClimbed += 1;
    sfx.playLadder();
    showBoardBanner(`NAIK TANGGA! 🪜 ▲ ${dest}`, 'ladder', token);
    if (pawnAnchor) {
      spawnBurst(pawnAnchor, { kind: 'stars', count: 16, colors: ['#10b981', '#fde047', '#34d399', '#fbbf24'] });
      spawnFloatText(pawnAnchor, `🪜 NAIK KE ${dest}!`, { tone: 'good' });
    }
    if (!(await waitMs(280, token))) return;
    if (!(await waitWhilePaused(token))) return;
    if (!(await hopPawnTo(team, dest, 0, token, { glide: true }))) return;

    if (team.pos === 100) {
      handleGameWon(team, token);
      return;
    }
    if (gameState.diceValue === 6) {
      getsExtraRoll = true;
      gameState.hasExtraRoll = true;
      gameState.bonusReason = 'Dapat Angka 6! Bonus Kocok Lagi 🎲';
    }
  }
  // 3. Cek Kepala Ular
  else if (SNAKES[team.pos]) {
    const dest = SNAKES[team.pos];
    team.snakesBitten += 1;
    sfx.playSlide();
    showBoardBanner(`AWAS ULAR! 🐍 ▼ ${dest}`, 'snake', token);
    if (pawnAnchor) {
      spawnFloatText(pawnAnchor, `🐍 TURUN KE ${dest}`, { tone: 'oops' });
    }
    if (!(await waitMs(300, token))) return;
    if (!(await waitWhilePaused(token))) return;
    if (!(await hopPawnTo(team, dest, 0, token, { glide: true }))) return;

    if (gameState.diceValue === 6) {
      getsExtraRoll = true;
      gameState.hasExtraRoll = true;
      gameState.bonusReason = 'Dapat Angka 6! Bonus Kocok Lagi 🎲';
    }
  }
  // 4. Cek Kotak Tantangan Soal
  else if (CHALLENGE_TILE_SET.has(team.pos)) {
    const result = await showChallengeModal(team, token);
    if (!result || result.aborted || token !== sessionToken) return;

    if (result.isCorrect) {
      showBoardBanner('+1 BONUS! ⭐', 'bonus', token);
      if (!(await waitMs(220, token))) return;
      if (!(await waitWhilePaused(token))) return;

      const bonusPos = Math.min(100, team.pos + 1);
      if (!(await hopPawnTo(team, bonusPos, 2, token, { isBounce: true }))) return;

      const updatedAnchor = document.getElementById(`snake-pawn-${team.id}`);
      if (updatedAnchor) {
        spawnBurst(updatedAnchor, { kind: 'sparkles', count: 14 });
        spawnFloatText(updatedAnchor, '+1 BONUS! ⭐', { tone: 'combo' });
      }
      if (!(await waitMs(300, token))) return;

      if (team.pos === 100) {
        handleGameWon(team, token);
        return;
      }

      // Jika langkah +1 mendarat di kaki tangga
      if (LADDERS[team.pos]) {
        const dest = LADDERS[team.pos];
        team.laddersClimbed += 1;
        sfx.playLadder();
        showBoardBanner(`NAIK TANGGA! 🪜 ▲ ${dest}`, 'ladder', token);
        if (!(await waitMs(260, token))) return;
        if (!(await hopPawnTo(team, dest, 0, token, { glide: true }))) return;
        if (team.pos === 100) {
          handleGameWon(team, token);
          return;
        }
      }

      getsExtraRoll = true;
      gameState.hasExtraRoll = true;
      gameState.bonusReason = 'Jawaban Benar! Bonus Lempar Lagi 🎲';
    } else {
      getsExtraRoll = false;
      gameState.hasExtraRoll = false;
      gameState.bonusReason = '';
    }
  }
  // 5. Kotak Biasa
  else {
    if (gameState.diceValue === 6) {
      getsExtraRoll = true;
      gameState.hasExtraRoll = true;
      gameState.bonusReason = 'Dapat Angka 6! Bonus Kocok Lagi 🎲';
      showBoardBanner('ANGKA 6! LEMPAR LAGI! 🎲', 'good', token);
    }
  }

  if (token !== sessionToken) return;
  gameState.isMoving = false;

  if (!getsExtraRoll) {
    gameState.hasExtraRoll = false;
    gameState.bonusReason = '';
    gameState.currentTurn = (gameState.currentTurn + 1) % gameState.teamCount;
  }

  updateControlPanel();
}

// ════════════════════════════════════════════════════════════════════════════
// CHALLENGE MODAL (UPGRADED PEDAGOGY, READ-ALOUD, PEMBAHASAN & HOLD MODE)
// ════════════════════════════════════════════════════════════════════════════

function fetchNextChallengeQuestion() {
  let list = [];
  try {
    list = getQuestionsByFilter(selectedFase, selectedTingkat, selectedPaket, 1, {
      mapel: selectedMapel,
      excludeKeys: usedQuestionKeys,
    });
  } catch (_) {
    list = [];
  }

  const item =
    (Array.isArray(list) && list[0]) || {
      q: 'Berapakah hasil dari 7 + 8?',
      a: '15',
      opts: ['14', '15', '16', '17'],
      mapel: 'Matematika',
      explanation: '7 ditambah 8 menghasilkan 15 (7 + 3 = 10, lalu 10 + 5 = 15).',
    };

  if (item.q) {
    if (usedQuestionKeys.has(item.q)) {
      usedQuestionKeys.clear();
    }
    usedQuestionKeys.add(item.q);
  }

  return item;
}

function showChallengeModal(team, token) {
  return new Promise((resolve) => {
    if (token !== sessionToken) {
      resolve({ aborted: true, isCorrect: false });
      return;
    }

    const modal = document.getElementById('snake-challenge-modal');
    const qEl = document.getElementById('snake-challenge-question');
    const optsEl = document.getElementById('snake-challenge-options');
    const feedEl = document.getElementById('snake-challenge-feedback');
    const footerEl = document.getElementById('snake-challenge-footer');
    const timerHintEl = document.getElementById('snake-challenge-timer-hint');
    const continueBtn = document.getElementById('btn-snake-challenge-continue');
    const mapelBadge = document.getElementById('snake-challenge-mapel-badge');
    const tileBadge = document.getElementById('snake-challenge-tile-badge');
    const teamAvatar = document.getElementById('snake-challenge-team-avatar');
    const teamLabel = document.getElementById('snake-challenge-team-label');
    const speakBtn = document.getElementById('btn-snake-challenge-speak');
    const modalHoldBtn = document.getElementById('btn-snake-modal-hold-toggle');

    if (!modal || !qEl || !optsEl) {
      resolve({ aborted: false, isCorrect: false });
      return;
    }

    const item = fetchNextChallengeQuestion();
    const options = Array.isArray(item.opts) ? item.opts : [item.a];
    const mapelInfo = MAPEL_LABELS[item.mapel] || {
      label: `📚 ${item.mapel || 'Kurikulum Merdeka'}`,
      bg: '#f0fdfa',
      color: '#0f766e',
      border: '#5eead4',
    };

    qEl.textContent = item.q;

    if (mapelBadge) {
      mapelBadge.textContent = `${mapelInfo.label} • ${selectedTingkat.toUpperCase()}`;
      mapelBadge.style.background = mapelInfo.bg;
      mapelBadge.style.color = mapelInfo.color;
      mapelBadge.style.borderColor = mapelInfo.border;
    }
    if (tileBadge) {
      tileBadge.textContent = `⭐ Kotak ${team.pos}`;
    }
    if (teamAvatar) {
      teamAvatar.textContent = team.icon;
      teamAvatar.style.background = team.color;
    }
    if (teamLabel) {
      teamLabel.textContent = `Tantangan untuk ${team.name} — Benar: maju +1 langkah & lempar dadu lagi!`;
    }
    if (feedEl) {
      feedEl.classList.add('hidden');
      feedEl.innerHTML = '';
    }
    if (footerEl) {
      footerEl.classList.add('hidden');
    }

    const letterBadges = [
      { ch: 'A', bg: '#0ea5e9' },
      { ch: 'B', bg: '#10b981' },
      { ch: 'C', bg: '#f59e0b' },
      { ch: 'D', bg: '#8b5cf6' },
    ];

    optsEl.innerHTML = options
      .map((opt, idx) => {
        const letter = letterBadges[idx] || { ch: String(idx + 1), bg: '#64748b' };
        return `
          <button
            type="button"
            data-opt-idx="${idx}"
            class="snake-opt-btn arcade-btn arcade-btn-white arcade-btn-lg justify-start text-left w-full px-4 py-3 text-base sm:text-lg font-extrabold"
          >
            <span
              class="w-9 h-9 rounded-xl flex items-center justify-center text-white text-sm sm:text-base font-black shrink-0 shadow-sm"
              style="background:${letter.bg};"
            >
              ${letter.ch}
            </span>
            <span class="leading-snug flex-1">${escapeHtml(opt)}</span>
          </button>
        `;
      })
      .join('');

    modal.classList.remove('hidden');

    const modalAbort = new AbortController();
    let isSettled = false;
    let hasAnswered = false;
    let answeredCorrect = false;
    let autoCloseTimerId = null;

    const clearAutoCloseTimer = () => {
      if (autoCloseTimerId !== null) {
        clearTimeout(autoCloseTimerId);
        activeTimers.delete(autoCloseTimerId);
        autoCloseTimerId = null;
      }
    };

    const finish = (outcome) => {
      if (isSettled) return;
      isSettled = true;
      clearAutoCloseTimer();
      try {
        modalAbort.abort();
      } catch (_) {}
      try {
        if (sfx && typeof sfx.stopSpeech === 'function') sfx.stopSpeech();
      } catch (_) {}
      modal.classList.add('hidden');
      if (pendingModalCleanup === cancelHandler) {
        pendingModalCleanup = null;
      }
      resolve(outcome);
    };

    const startAutoContinue = () => {
      clearAutoCloseTimer();
      if (timerHintEl) {
        timerHintEl.textContent = '⚡ Melanjutkan otomatis dalam 2,2 detik...';
      }
      autoCloseTimerId = scheduleTimer(
        () => {
          finish({ aborted: false, isCorrect: answeredCorrect });
        },
        2200,
        token
      );
    };

    const cancelHandler = () => {
      finish({ aborted: true, isCorrect: false });
    };
    pendingModalCleanup = cancelHandler;

    // Sinkronisasi tombol Tahan & Bahas Guru di dalam modal (bisa di-klik ON<->OFF bahkan setelah soal dijawab!)
    const syncModalHoldBtn = () => {
      if (!modalHoldBtn) return;
      modalHoldBtn.setAttribute('aria-pressed', teacherHoldMode ? 'true' : 'false');
      modalHoldBtn.textContent = teacherHoldMode ? '🧑‍🏫 Tahan: ON' : '🧑‍🏫 Auto 2,2d';
      modalHoldBtn.style.background = teacherHoldMode ? '#fef3c7' : '#f1f5f9';
      modalHoldBtn.style.color = teacherHoldMode ? '#92400e' : '#475569';
      modalHoldBtn.style.borderColor = teacherHoldMode ? '#f59e0b' : '#cbd5e1';
    };
    syncModalHoldBtn();

    if (modalHoldBtn) {
      modalHoldBtn.addEventListener(
        'click',
        () => {
          if (token !== sessionToken || isSettled) return;
          teacherHoldMode = !teacherHoldMode;
          syncTeacherHoldButton();
          syncModalHoldBtn();
          sfx.playClick();
          if (teacherHoldMode) {
            clearAutoCloseTimer();
            if (hasAnswered && timerHintEl) {
              timerHintEl.textContent = '🧑‍🏫 Mode Tahan & Bahas Guru aktif — tekan tombol saat siap lanjut.';
            }
          } else if (hasAnswered) {
            startAutoContinue();
          }
        },
        { signal: modalAbort.signal }
      );
    }

    // Tombol Baca Soal (dan baca Pembahasan setelah dijawab)
    if (speakBtn) {
      speakBtn.addEventListener(
        'click',
        () => {
          if (token !== sessionToken || isSettled) return;
          const textToRead = hasAnswered
            ? `${item.q}. Jawabannya adalah ${item.a}. ${item.explanation || ''}`
            : item.q;
          if (sfx && typeof sfx.speakId === 'function') {
            sfx.speakId(textToRead, { force: true });
          }
        },
        { signal: modalAbort.signal }
      );
    }

    // Jika guru mengaktifkan Baca Soal di toolbar Hub (terutama Fase A), bacakan soal otomatis
    if (sfx && typeof sfx.isSpeechEnabled === 'function' && sfx.isSpeechEnabled()) {
      sfx.speakId(item.q);
    }

    const handleAnswer = (btn, optIdx) => {
      if (hasAnswered || isSettled || token !== sessionToken) return;
      hasAnswered = true;

      const selectedVal = options[optIdx];
      const isCorrect = selectedVal === item.a;
      answeredCorrect = isCorrect;

      team.challengesAttempted += 1;
      if (isCorrect) team.challengesCorrect += 1;

      const allBtns = optsEl.querySelectorAll('.snake-opt-btn');
      allBtns.forEach((b) => {
        b.disabled = true;
      });

      const explanationText =
        item.explanation && String(item.explanation).trim()
          ? String(item.explanation).trim()
          : `Jawaban yang tepat adalah "${item.a}". Guru dapat mengajak murid mengulas kembali konsep ini.`;

      if (isCorrect) {
        sfx.playCorrect();
        btn.classList.remove('arcade-btn-white');
        btn.classList.add('arcade-btn-emerald', 'arcade-pop');
        spawnBurst(btn, { kind: 'stars', count: 16 });
        spawnFloatText(btn, '+1 BONUS! ⭐', { tone: 'combo' });

        if (feedEl) {
          feedEl.style.background = '#ecfdf5';
          feedEl.style.borderColor = '#34d399';
          feedEl.style.color = '#065f46';
          feedEl.innerHTML = `
            <div class="flex items-center gap-2 text-base sm:text-lg font-black text-emerald-800">
              <span>🎉</span>
              <span>Hebat, Jawaban Benar! Maju +1 langkah &amp; lempar dadu lagi!</span>
            </div>
            <div class="rounded-xl bg-white/90 border border-emerald-200 px-3.5 py-2.5 text-sm sm:text-base font-bold text-slate-800 leading-relaxed">
              <span class="text-emerald-700 font-black">📘 Pembahasan Guru:</span> ${escapeHtml(explanationText)}
            </div>
          `;
          feedEl.classList.remove('hidden');
        }
      } else {
        sfx.playWrong();
        btn.classList.remove('arcade-btn-white');
        btn.classList.add('arcade-btn-red', 'arcade-wiggle');

        allBtns.forEach((b) => {
          const bIdx = parseInt(b.getAttribute('data-opt-idx'), 10);
          if (options[bIdx] === item.a) {
            b.classList.remove('arcade-btn-white');
            b.classList.add('arcade-btn-emerald');
          }
        });

        if (feedEl) {
          feedEl.style.background = '#fff1f2';
          feedEl.style.borderColor = '#fb7185';
          feedEl.style.color = '#9f1239';
          feedEl.innerHTML = `
            <div class="flex items-center gap-2 text-base sm:text-lg font-black text-rose-800">
              <span>💡</span>
              <span>Belum tepat! Jawaban benar: <span class="underline">${escapeHtml(item.a)}</span></span>
            </div>
            <div class="rounded-xl bg-white/90 border border-rose-200 px-3.5 py-2.5 text-sm sm:text-base font-bold text-slate-800 leading-relaxed">
              <span class="text-sky-800 font-black">📘 Pembahasan Guru:</span> ${escapeHtml(explanationText)}
            </div>
          `;
          feedEl.classList.remove('hidden');
        }
      }

      if (footerEl) {
        footerEl.classList.remove('hidden');
      }

      if (continueBtn) {
        continueBtn.addEventListener(
          'click',
          () => {
            sfx.playClick();
            finish({ aborted: false, isCorrect });
          },
          { signal: modalAbort.signal, once: true }
        );
      }

      if (teacherHoldMode) {
        if (timerHintEl) {
          timerHintEl.textContent = '🧑‍🏫 Mode Tahan & Bahas Guru aktif — tekan tombol saat siap lanjut.';
        }
      } else {
        startAutoContinue();
      }
    };

    optsEl.querySelectorAll('.snake-opt-btn').forEach((btn) => {
      const idx = parseInt(btn.getAttribute('data-opt-idx'), 10);
      btn.addEventListener(
        'click',
        () => {
          handleAnswer(btn, idx);
        },
        { signal: modalAbort.signal }
      );
    });
  });
}

// ════════════════════════════════════════════════════════════════════════════
// VICTORY PODIUM & FORMATIVE RECAP COPY
// ════════════════════════════════════════════════════════════════════════════

function buildFormativeRecapText(rankedTeams, winnerTeam) {
  const kkgName =
    (typeof window !== 'undefined' && window.state?.settings?.nama_kkg) || 'Portal KKG';
  const faseLabel =
    selectedFase === 'fase-a'
      ? 'Fase A (Kelas 1–2 SD)'
      : selectedFase === 'fase-c'
        ? 'Fase C (Kelas 5–6 SD)'
        : 'Fase B (Kelas 3–4 SD)';
  const mapelLabel = selectedMapel === 'all' ? 'Semua Mapel' : selectedMapel;
  const paketLabel = selectedPaket === 'all' ? 'Acak Semua' : `Paket ${selectedPaket}`;

  let totalAttempt = 0;
  let totalCorrect = 0;

  const teamLines = rankedTeams.map((t, i) => {
    totalAttempt += t.challengesAttempted;
    totalCorrect += t.challengesCorrect;
    const accStr =
      t.challengesAttempted > 0
        ? `${t.challengesCorrect}/${t.challengesAttempted} benar (${Math.round((t.challengesCorrect / t.challengesAttempted) * 100)}%)`
        : 'Belum kena kotak soal';
    return `${i + 1}. ${t.icon} ${t.name} — Kotak ${t.pos} | Soal: ${accStr} | Tangga: ${t.laddersClimbed} | Ular Dihindari: ${t.snakesDodged}`;
  });

  const classAccStr =
    totalAttempt > 0
      ? `${totalCorrect}/${totalAttempt} (${Math.round((totalCorrect / totalAttempt) * 100)}%)`
      : 'Belum ada soal tantangan terjawab';

  return [
    `🏆 Rekap Nilai Formatif — Ular Tangga Kelas (${kkgName})`,
    `Juara 1: ${winnerTeam.icon} ${winnerTeam.name} (Kotak ${winnerTeam.pos})`,
    `Jenjang: ${faseLabel} | Tingkat: ${selectedTingkat.toUpperCase()} | Mapel: ${mapelLabel} | ${paketLabel}`,
    `Akurasi Tantangan Kelas: ${classAccStr}`,
    '',
    'Rincian Per Tim Murid:',
    ...teamLines,
  ].join('\n');
}

function handleGameWon(team, token) {
  if (token !== sessionToken) return;

  gameState.gameWon = true;
  gameState.isMoving = false;
  gameState.isRolling = false;
  gameState.hasExtraRoll = false;
  gameState.bonusReason = '';
  gameState.winnerIndex = gameState.teams.indexOf(team);

  sfx.playVictory();
  if (typeof sfx.playCrowdCheer === 'function') {
    scheduleTimer(() => sfx.playCrowdCheer(), 320, token);
  }
  launchConfetti();

  const activeTeams = gameState.teams.slice(0, gameState.teamCount);
  const ranked = [...activeTeams].sort((a, b) => {
    if (b.pos !== a.pos) return b.pos - a.pos;
    if (b.challengesCorrect !== a.challengesCorrect) return b.challengesCorrect - a.challengesCorrect;
    return b.laddersClimbed - a.laddersClimbed;
  });

  const podiumData = ranked.slice(0, 3).map((t, idx) => ({
    rank: idx + 1,
    name: `${t.icon} ${t.name}`,
    score: `Kotak ${t.pos}`,
    color: t.color,
    emoji: t.icon,
  }));

  const statsRowsHtml = ranked
    .map((t, idx) => {
      const acc =
        t.challengesAttempted > 0
          ? `${Math.round((t.challengesCorrect / t.challengesAttempted) * 100)}% (${t.challengesCorrect}/${t.challengesAttempted})`
          : '—';
      return `
        <div
          class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs sm:text-sm font-bold"
          style="background:${idx === 0 ? '#fefce8' : '#ffffff'};border-color:${idx === 0 ? '#facc15' : '#e2e8f0'};"
        >
          <div class="flex items-center gap-2">
            <span class="font-black text-slate-500">#${idx + 1}</span>
            <span aria-hidden="true">${t.icon}</span>
            <span class="font-extrabold" style="color:${t.textDark};">${escapeHtml(t.name)}</span>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs font-extrabold text-slate-700">
            <span class="px-2 py-0.5 rounded-lg bg-sky-100 text-sky-900">📍 Kotak ${t.pos}</span>
            <span class="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900">⭐ Akurasi ${escapeHtml(acc)}</span>
            <span class="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-900">🪜 ${t.laddersClimbed}</span>
            <span class="px-2 py-0.5 rounded-lg bg-violet-100 text-violet-900">🛡️ ${t.snakesDodged} ular dihindari</span>
          </div>
        </div>
      `;
    })
    .join('');

  const statsHtml = `
    <div class="w-full max-w-2xl mx-auto text-left space-y-1.5">
      <div class="text-xs font-black uppercase tracking-wider text-slate-500 text-center mb-1">
        📊 Rangkuman Formatif Tim Murid
      </div>
      ${statsRowsHtml}
    </div>
  `;

  const modal = document.getElementById('snake-winner-modal');
  const content = document.getElementById('snake-winner-content');
  if (content) {
    content.innerHTML = renderVictoryPodium({
      title: `${team.icon} ${team.name.toUpperCase()} JUARA!`,
      subtitle: 'Berhasil mendarat tepat di Kotak 100 Petualangan Nusantara!',
      podium: podiumData,
      statsHtml,
      primaryBtnId: 'btn-snake-play-again',
      primaryLabel: '🔄 Main Lagi',
      copyBtnId: 'btn-snake-copy-summary',
      copyLabel: '📋 Salin Rekap Nilai',
    });

    const signal = abortController ? abortController.signal : undefined;
    const againBtn = document.getElementById('btn-snake-play-again');
    if (againBtn) {
      againBtn.addEventListener(
        'click',
        () => {
          sfx.playClick();
          resetGame();
        },
        signal ? { signal } : undefined
      );
    }

    const copyBtn = document.getElementById('btn-snake-copy-summary');
    if (copyBtn) {
      copyBtn.addEventListener(
        'click',
        async () => {
          const recapText = buildFormativeRecapText(ranked, team);
          const ok = await copyTextSafe(recapText);
          sfx.playClick();
          copyBtn.textContent = ok ? '✅ Rekap Tersalin!' : '⚠️ Gagal Menyalin';
          scheduleTimer(
            () => {
              if (copyBtn && copyBtn.isConnected) {
                copyBtn.textContent = '📋 Salin Rekap Nilai';
              }
            },
            2200,
            sessionToken
          );
        },
        signal ? { signal } : undefined
      );
    }
  }

  if (modal) {
    modal.classList.remove('hidden');
  }
  updateControlPanel();
}

// ════════════════════════════════════════════════════════════════════════════
// INIT & RESET
// ════════════════════════════════════════════════════════════════════════════

function resetGame() {
  sessionToken += 1;
  clearAllTimers();
  visualPosOverrides.clear();
  flushPauseWaiters();
  hideAllModals();

  try {
    if (sfx && typeof sfx.stopSpeech === 'function') sfx.stopSpeech();
    if (typeof cleanupArcadeFx === 'function') cleanupArcadeFx();
  } catch (_) {}

  gameState.teams = createInitialTeams();
  gameState.currentTurn = 0;
  gameState.gameWon = false;
  gameState.isMoving = false;
  gameState.isRolling = false;
  gameState.isPaused = false;
  gameState.hasExtraRoll = false;
  gameState.bonusReason = '';
  gameState.diceValue = 1;
  gameState.winnerIndex = -1;

  const cubeEl = document.getElementById('snake-dice-cube');
  if (cubeEl) {
    cubeEl.innerHTML = renderDicePipsHtml(1);
    cubeEl.style.transform = 'rotate(0deg) scale(1)';
  }
  const bannerLayer = document.getElementById('snake-board-banner-layer');
  if (bannerLayer) bannerLayer.innerHTML = '';

  buildBoardGrid();
  fitBoardSquare();
}

export function initSnakeLadder() {
  // Bersihkan sesi lama secara tuntas saat re-entry
  cleanupSnakeLadder();

  abortController = new AbortController();
  const { signal } = abortController;

  // Reset status gerak bila masuk ulang dari Hub; mulai baru bila sesi sebelumnya sudah selesai menang
  if (gameState.gameWon) {
    gameState.teams = createInitialTeams();
    gameState.currentTurn = 0;
    gameState.gameWon = false;
    gameState.hasExtraRoll = false;
    gameState.bonusReason = '';
    gameState.diceValue = 1;
    gameState.winnerIndex = -1;
  }
  gameState.isRolling = false;
  gameState.isMoving = false;
  gameState.isPaused = false;

  buildBoardGrid();
  fitBoardSquare();

  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => fitBoardSquare());
  }

  // Pantau perubahan ukuran layar / Fullscreen IFP agar papan selalu persegi sempurna tanpa terpotong
  const stage = document.getElementById('snake-board-stage');
  if (stage && typeof ResizeObserver === 'function') {
    boardResizeObserver = new ResizeObserver(() => fitBoardSquare());
    boardResizeObserver.observe(stage);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', fitBoardSquare, { signal });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('fullscreenchange', fitBoardSquare, { signal });
  }

  // Tombol Kocok Dadu Raksasa
  const rollBtn = document.getElementById('btn-snake-roll-dice');
  if (rollBtn) {
    rollBtn.addEventListener(
      'click',
      () => {
        rollDice();
      },
      { signal }
    );
  }

  // Sinkronkan jumlah tim saat re-entry
  const teamSelect = document.getElementById('snake-team-count-select');
  if (teamSelect) {
    teamSelect.value = String(gameState.teamCount);
    teamSelect.addEventListener(
      'change',
      (e) => {
        const nextCount = parseInt(e.target.value, 10);
        gameState.teamCount = Math.max(2, Math.min(4, Number.isFinite(nextCount) ? nextCount : 2));
        sfx.playClick();
        resetGame();
      },
      { signal }
    );
  }

  // Sinkronkan Filter Fase, Tingkat, Mapel & Paket
  const faseSelect = document.getElementById('snake-fase-select');
  if (faseSelect) {
    faseSelect.value = selectedFase;
    faseSelect.addEventListener(
      'change',
      (e) => {
        selectedFase = e.target.value;
        usedQuestionKeys.clear();
        sfx.playClick();
      },
      { signal }
    );
  }

  const tingkatSelect = document.getElementById('snake-tingkat-select');
  if (tingkatSelect) {
    tingkatSelect.value = selectedTingkat;
    tingkatSelect.addEventListener(
      'change',
      (e) => {
        selectedTingkat = e.target.value;
        usedQuestionKeys.clear();
        sfx.playClick();
      },
      { signal }
    );
  }

  const mapelSelect = document.getElementById('snake-mapel-select');
  if (mapelSelect) {
    mapelSelect.value = selectedMapel;
    mapelSelect.addEventListener(
      'change',
      (e) => {
        selectedMapel = e.target.value;
        usedQuestionKeys.clear();
        sfx.playClick();
      },
      { signal }
    );
  }

  const paketSelect = document.getElementById('snake-paket-select');
  if (paketSelect) {
    paketSelect.value = selectedPaket;
    paketSelect.addEventListener(
      'change',
      (e) => {
        selectedPaket = e.target.value;
        usedQuestionKeys.clear();
        sfx.playClick();
      },
      { signal }
    );
  }

  // Toggle Tahan & Bahas Guru
  const holdBtn = document.getElementById('btn-snake-teacher-hold');
  if (holdBtn) {
    syncTeacherHoldButton();
    holdBtn.addEventListener(
      'click',
      () => {
        teacherHoldMode = !teacherHoldMode;
        syncTeacherHoldButton();
        sfx.playClick();
      },
      { signal }
    );
  }

  // Jeda & Lanjutkan Guru
  const pauseBtn = document.getElementById('btn-snake-pause');
  const pauseOverlay = document.getElementById('snake-pause-overlay');
  const resumeBtn = document.getElementById('btn-snake-resume');

  if (pauseBtn && pauseOverlay) {
    pauseBtn.addEventListener(
      'click',
      () => {
        if (gameState.gameWon) return;
        gameState.isPaused = true;
        pauseOverlay.classList.remove('hidden');
        sfx.playClick();
      },
      { signal }
    );
  }

  if (resumeBtn && pauseOverlay) {
    resumeBtn.addEventListener(
      'click',
      () => {
        gameState.isPaused = false;
        pauseOverlay.classList.add('hidden');
        flushPauseWaiters();
        sfx.playClick();
      },
      { signal }
    );
  }

  // Reset Permainan
  const resetBtn = document.getElementById('btn-snake-reset');
  if (resetBtn) {
    resetBtn.addEventListener(
      'click',
      () => {
        sfx.playClick();
        resetGame();
      },
      { signal }
    );
  }
}
