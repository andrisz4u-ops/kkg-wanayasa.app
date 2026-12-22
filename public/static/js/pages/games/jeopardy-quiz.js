/**
 * jeopardy-quiz.js — Game #3: Kotak Misteri Cerdas Cermat (Jeopardy + AI)
 * Permainan kuis panggung TV edukasi 1 kelas Kurikulum Merdeka SD (Fase A, B, C)
 * dirancang khusus untuk Interactive Flat Panel (IFP) 72 inci:
 * 1. Top Control Toolbar ringkas (~12% atas): pilih Fase, Papan (12 kurasi & AI tersimpan),
 *    Jumlah Tim (2–4), Timer Soal (20 dtk / 30 dtk / Tanpa Timer), Kartu Kejutan ON/OFF,
 *    Generator Papan AI (Standar / HOTS + persistensi localStorage), Akhiri & Rekap, serta Reset.
 * 2. Podium Skor 2–4 Tim bermaskot ekspresif (🦁 Merah, 🐬 Biru, 🦅 Hijau, 🐯 Kuning)
 *    dengan mahkota 👑 pemimpin skor dinamis & kontrol pindah giliran 1-sentuhan.
 * 3. Papan Raksasa 4×4 Berbingkai Marquee Emas & Ubin 3D Metalik Bertingkat
 *    (Perunggu 100, Perak 200, Emas 300, Berlian-Emas 500) yang muat utuh di 720p/768p/1080p IFP.
 * 4. Modal Soal & Kartu Kejutan Dramatis dengan header baca soal (🔊 TTS id-ID/en-US),
 *    detak jantung countdown 5 detik terakhir, reaksi maskot SVG, peringatan bom saat lempar soal,
 *    dan footer sticky agar tombol Lanjut selalu terlihat tanpa terjebak scroll.
 * 5. Podium Juara TV 3-Tangga (renderVictoryPodium) + Lencana Harapan ke-4 + Rekap Formatif 1-klik.
 */

import { sfx, launchConfetti } from './audio.js';
import {
  renderMascot,
  renderVictoryPodium,
  spawnBurst,
  spawnFloatText,
  cleanupArcadeFx
} from './arcade-fx.js';
import { api } from '../../api.js';
import {
  JEOPARDY_POINT_TIERS,
  JEOPARDY_BOARDS,
  getJeopardyBoardsByFase,
  getJeopardyBoard,
  normalizeJeopardyBoard,
  assignMysterySurprises
} from './jeopardy-bank.js';

// ============================================================================
// KONFIGURASI STATIS (Hanya kelas standar Tailwind + .arcade-* + inline style)
// ============================================================================

const AI_BOARDS_STORAGE_KEY = 'kkg_jeopardy_ai_boards';
const MAX_SAVED_AI_BOARDS = 5;

const FASE_LABELS = {
  'fase-a': 'Fase A (Kelas 1–2 SD)',
  'fase-b': 'Fase B (Kelas 3–4 SD)',
  'fase-c': 'Fase C (Kelas 5–6 SD)'
};

const FASE_DEFAULT_JENJANG = {
  'fase-a': 'Kelas 1–2 SD',
  'fase-b': 'Kelas 3–4 SD',
  'fase-c': 'Kelas 5–6 SD'
};

const AI_SUBJECT_OPTIONS = [
  'IPAS',
  'Matematika',
  'Bahasa Indonesia',
  'Pendidikan Pancasila',
  'Bahasa Inggris',
  'Seni Budaya',
  'PJOK',
  'Koding & Kecerdasan Artifisial'
];

const AI_TOPIC_SUGGESTIONS = {
  'fase-a': ['Bagian Tubuh & Pancaindra', 'Penjumlahan & Pengurangan 1–20', 'Aturan di Rumah & Sekolah'],
  'fase-b': ['Siklus Hidup Hewan & Tumbuhan', 'Pecahan & Kelipatan', 'Keragaman Budaya Indonesia'],
  'fase-c': ['Ekosistem & Rantai Makanan', 'Sistem Tata Surya & Bumi', 'Sejarah Kemerdekaan Indonesia']
};

const TEAM_PRESETS = [
  {
    id: 'red',
    name: 'Tim Merah',
    shortName: 'Merah',
    icon: '🦁',
    hexColor: '#f43f5e',
    cardIdle: 'bg-rose-950/50 border-rose-500/40 hover:border-rose-400/80 text-white',
    cardActive: 'bg-gradient-to-br from-rose-600 via-rose-700 to-red-800 border-amber-300 ring-4 ring-amber-300/80 shadow-xl text-white',
    badgeIdle: 'bg-rose-950/80 text-rose-300 border-rose-500/40',
    badgeActive: 'bg-amber-300 text-slate-950 border-amber-100 shadow-sm animate-pulse',
    pillModal: 'bg-rose-500/20 text-rose-200 border-rose-400/60',
    solvedChip: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    podiumCard: 'bg-rose-950/50 border-rose-500/50',
    titleText: 'text-rose-300'
  },
  {
    id: 'blue',
    name: 'Tim Biru',
    shortName: 'Biru',
    icon: '🐬',
    hexColor: '#3b82f6',
    cardIdle: 'bg-blue-950/50 border-blue-500/40 hover:border-blue-400/80 text-white',
    cardActive: 'bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 border-amber-300 ring-4 ring-amber-300/80 shadow-xl text-white',
    badgeIdle: 'bg-blue-950/80 text-blue-300 border-blue-500/40',
    badgeActive: 'bg-amber-300 text-slate-950 border-amber-100 shadow-sm animate-pulse',
    pillModal: 'bg-blue-500/20 text-blue-200 border-blue-400/60',
    solvedChip: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
    podiumCard: 'bg-blue-950/50 border-blue-500/50',
    titleText: 'text-blue-300'
  },
  {
    id: 'green',
    name: 'Tim Hijau',
    shortName: 'Hijau',
    icon: '🦅',
    hexColor: '#10b981',
    cardIdle: 'bg-emerald-950/50 border-emerald-500/40 hover:border-emerald-400/80 text-white',
    cardActive: 'bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 border-amber-300 ring-4 ring-amber-300/80 shadow-xl text-white',
    badgeIdle: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40',
    badgeActive: 'bg-amber-300 text-slate-950 border-amber-100 shadow-sm animate-pulse',
    pillModal: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60',
    solvedChip: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    podiumCard: 'bg-emerald-950/50 border-emerald-500/50',
    titleText: 'text-emerald-300'
  },
  {
    id: 'yellow',
    name: 'Tim Kuning',
    shortName: 'Kuning',
    icon: '🐯',
    hexColor: '#f59e0b',
    cardIdle: 'bg-amber-950/45 border-amber-500/40 hover:border-amber-400/80 text-white',
    cardActive: 'bg-gradient-to-br from-amber-500 via-amber-600 to-orange-700 border-white ring-4 ring-amber-200/90 shadow-xl text-slate-950',
    badgeIdle: 'bg-amber-950/80 text-amber-300 border-amber-500/40',
    badgeActive: 'bg-slate-950 text-amber-300 border-amber-200 shadow-sm animate-pulse',
    pillModal: 'bg-amber-500/20 text-amber-200 border-amber-400/60',
    solvedChip: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    podiumCard: 'bg-amber-950/50 border-amber-500/50',
    titleText: 'text-amber-300'
  }
];

// P0 Fix: 4 tim tetap 1 baris pada IFP 1024px+ (md:grid-cols-4)
const TEAM_GRID_COLS = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4'
};

// 4 palet warna kolom kategori statis untuk header & pita aksen papan Jeopardy 4×4
const CATEGORY_THEMES = [
  {
    header: 'bg-gradient-to-b from-indigo-600 via-indigo-700 to-blue-900 border-indigo-300/75 text-white',
    accentHex: '#818cf8',
    modalBadge: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/50'
  },
  {
    header: 'bg-gradient-to-b from-emerald-600 via-teal-700 to-cyan-900 border-emerald-300/75 text-white',
    accentHex: '#34d399',
    modalBadge: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
  },
  {
    header: 'bg-gradient-to-b from-amber-500 via-orange-600 to-rose-800 border-amber-200/80 text-white',
    accentHex: '#fb923c',
    modalBadge: 'bg-amber-500/20 text-amber-200 border-amber-400/50'
  },
  {
    header: 'bg-gradient-to-b from-violet-600 via-purple-700 to-fuchsia-900 border-violet-300/75 text-white',
    accentHex: '#c084fc',
    modalBadge: 'bg-violet-500/20 text-violet-200 border-violet-400/50'
  }
];

// Ubin 3D Metalik Bertingkat: Perunggu (100), Perak (200), Emas (300), Berlian-Emas (500)
const POINT_TIER_META = {
  100: {
    tierLabel: 'PERUNGGU',
    stars: '★',
    extraClass: '',
    tileStyle: '--tile-edge:#7c2d12; background: linear-gradient(155deg, #ea8a3c 0%, #b45309 48%, #5c2408 100%); border-color: rgba(253, 186, 116, 0.78);',
    numClass: 'arcade-display font-black tracking-tight tabular-nums text-orange-50',
    numStyle: 'font-size: clamp(1rem, 3.2vh, 2.25rem); line-height: 1.05; text-shadow: 0 2px 6px rgba(67, 20, 7, 0.8);',
    subColor: 'text-orange-100/85'
  },
  200: {
    tierLabel: 'PERAK',
    stars: '★★',
    extraClass: '',
    tileStyle: '--tile-edge:#334155; background: linear-gradient(155deg, #f1f5f9 0%, #94a3b8 42%, #334155 100%); border-color: rgba(226, 232, 240, 0.88);',
    numClass: 'arcade-display font-black tracking-tight tabular-nums text-white',
    numStyle: 'font-size: clamp(1rem, 3.2vh, 2.25rem); line-height: 1.05; text-shadow: 0 2px 8px rgba(15, 23, 42, 0.85);',
    subColor: 'text-slate-100/90'
  },
  300: {
    tierLabel: 'EMAS',
    stars: '★★★',
    extraClass: '',
    tileStyle: '--tile-edge:#92400e; background: linear-gradient(155deg, #fef08a 0%, #f59e0b 48%, #854d0e 100%); border-color: rgba(254, 240, 138, 0.92);',
    numClass: 'arcade-display font-black tracking-tight tabular-nums text-amber-50',
    numStyle: 'font-size: clamp(1rem, 3.2vh, 2.25rem); line-height: 1.05; text-shadow: 0 2px 8px rgba(120, 53, 15, 0.9);',
    subColor: 'text-amber-100/95'
  },
  500: {
    tierLabel: 'BERLIAN',
    stars: '💎 ★★★★',
    extraClass: 'arcade-shine ring-2 ring-amber-300/80',
    tileStyle: '--tile-edge:#b45309; background: linear-gradient(145deg, #fef9c3 0%, #f59e0b 36%, #0ea5e9 74%, #312e81 100%); border-color: rgba(254, 249, 195, 0.96); box-shadow: inset 0 2px 0 rgba(255,255,255,0.6), 0 5px 0 #b45309, 0 0 20px rgba(251,191,36,0.42);',
    numClass: 'arcade-display font-black tracking-tight tabular-nums text-yellow-50',
    numStyle: 'font-size: clamp(1rem, 3.2vh, 2.25rem); line-height: 1.05; text-shadow: 0 2px 10px rgba(30, 27, 75, 0.9);',
    subColor: 'text-yellow-100'
  }
};

const TILE_DONE_CLASS = 'bg-slate-900/75 border-slate-800 text-slate-500 cursor-not-allowed opacity-60';

const SURPRISE_CONFIG = {
  bonus: {
    title: '🎁 BINTANG BONUS!',
    bannerClass: 'bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 text-slate-950 border-emerald-100 shadow-lg',
    desc: 'Kejutan spesial! Tim aktif langsung meraih +150 poin bonus tanpa perlu menjawab soal.'
  },
  double: {
    title: '🌟 POIN GANDA ×2',
    bannerClass: 'bg-gradient-to-r from-amber-400 via-yellow-300 to-orange-400 text-slate-950 border-amber-100 shadow-lg',
    desc: 'Peluang emas! Jawaban benar meraih 2× lipat poin kotak ini!'
  },
  steal: {
    title: '🔄 REBUT POIN!',
    bannerClass: 'bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 text-white border-violet-200 shadow-lg',
    desc: 'Jawaban benar meraih poin kotak sekaligus merebut 100 poin dari tim lawan teratas!'
  },
  bomb: {
    title: '💣 KOTAK ZONK — JINAKKAN!',
    bannerClass: 'bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 text-white border-rose-200 shadow-lg',
    desc: 'Waspada! Jawab BENAR untuk menjinakkan (+100 poin). Jika SALAH, skor berkurang 50 poin!'
  }
};

const MYSTERY_TOGGLE_ON_CLASS = 'bg-amber-400/20 text-amber-200 border-amber-400/60 hover:bg-amber-400/30';
const MYSTERY_TOGGLE_OFF_CLASS = 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700';

const OPT_LETTERS = ['A', 'B', 'C', 'D'];

const OPT_BASE_CLASS = 'w-full px-4 py-3 rounded-2xl border-2 text-left flex items-center gap-3.5 transition-all select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300';
const OPT_IDLE_CLASS = `${OPT_BASE_CLASS} bg-slate-800/95 hover:bg-indigo-900/75 border-slate-600 hover:border-amber-300 text-white active:scale-95 cursor-pointer shadow-md`;
const OPT_CORRECT_CLASS = `${OPT_BASE_CLASS} bg-emerald-600/35 border-emerald-400 text-emerald-100 ring-2 ring-emerald-400/70 shadow-lg cursor-default arcade-pop`;
const OPT_WRONG_CLASS = `${OPT_BASE_CLASS} bg-rose-600/35 border-rose-400 text-rose-100 opacity-85 cursor-not-allowed arcade-wiggle`;
const OPT_LOCKED_CLASS = `${OPT_BASE_CLASS} bg-slate-900/80 border-slate-700 text-slate-400 opacity-65 cursor-not-allowed`;

const OPT_LETTER_IDLE = 'w-11 h-11 rounded-xl bg-indigo-500/25 border border-indigo-400/50 text-amber-200 font-black text-xl flex items-center justify-center shrink-0';
const OPT_LETTER_CORRECT = 'w-11 h-11 rounded-xl bg-emerald-500 text-slate-950 font-black text-xl flex items-center justify-center shrink-0';
const OPT_LETTER_WRONG = 'w-11 h-11 rounded-xl bg-rose-500 text-white font-black text-xl flex items-center justify-center shrink-0';
const OPT_LETTER_LOCKED = 'w-11 h-11 rounded-xl bg-slate-800 border border-slate-700 text-slate-500 font-black text-xl flex items-center justify-center shrink-0';

const BONUS_POINTS = 150;
const STEAL_POINTS = 100;
const BOMB_DEFUSE_POINTS = 100;
const BOMB_PENALTY_POINTS = 50;

// ============================================================================
// PERSISTENSI PAPAN AI DI LOCALSTORAGE (MAKS 5 PAPAN TERBARU)
// ============================================================================

function loadSavedAiBoards() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(AI_BOARDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const valid = [];
    const seenIds = new Set();
    for (const item of parsed) {
      const normalized = typeof normalizeJeopardyBoard === 'function'
        ? normalizeJeopardyBoard(item, { isAI: true })
        : null;
      if (!normalized || seenIds.has(normalized.id)) continue;
      seenIds.add(normalized.id);
      valid.push({
        ...normalized,
        isAI: true,
        isAiGenerated: true
      });
      if (valid.length >= MAX_SAVED_AI_BOARDS) break;
    }
    return valid;
  } catch (_) {
    return [];
  }
}

function saveAiBoardsToStorage(boards) {
  try {
    if (typeof localStorage === 'undefined') return;
    const trimmed = Array.isArray(boards)
      ? boards.slice(0, MAX_SAVED_AI_BOARDS).map((b) => ({
        id: b.id,
        fase: b.fase,
        title: b.title,
        subtitle: b.subtitle,
        categories: b.categories,
        isAI: true,
        ...(b.difficulty ? { difficulty: b.difficulty } : {})
      }))
      : [];
    localStorage.setItem(AI_BOARDS_STORAGE_KEY, JSON.stringify(trimmed));
  } catch (_) {}
}

// ============================================================================
// STATE & LIFECYCLE HANDLES
// ============================================================================

function buildEmergencyFallbackBoard(fase) {
  const tiers = Array.isArray(JEOPARDY_POINT_TIERS) && JEOPARDY_POINT_TIERS.length === 4
    ? JEOPARDY_POINT_TIERS
    : [100, 200, 300, 500];
  const fallbackCats = [
    { id: 'cat-1', title: 'Matematika', icon: '🔢' },
    { id: 'cat-2', title: 'IPAS', icon: '🌿' },
    { id: 'cat-3', title: 'Bahasa', icon: '📘' },
    { id: 'cat-4', title: 'Pancasila', icon: '🇮🇩' }
  ];
  return {
    id: 'fallback-jeopardy-board',
    fase: fase || 'fase-a',
    title: 'Papan Cerdas Cermat Dasar',
    subtitle: 'Review Tematik Kelas',
    categories: fallbackCats.map((cat) => ({
      ...cat,
      questions: tiers.map((pts, idx) => ({
        points: pts,
        q: `Contoh soal ${cat.title} tingkat ${pts} poin (#${idx + 1}).`,
        opts: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
        answer: 'Pilihan A',
        explanation: 'Bahas konsep utama soal ini bersama murid di kelas.'
      }))
    }))
  };
}

function getSafeInitialBoard(fase) {
  const list = typeof getJeopardyBoardsByFase === 'function' ? getJeopardyBoardsByFase(fase) : [];
  if (Array.isArray(list) && list.length > 0) return list[0];
  if (Array.isArray(JEOPARDY_BOARDS) && JEOPARDY_BOARDS.length > 0) return JEOPARDY_BOARDS[0];
  return buildEmergencyFallbackBoard(fase);
}

function createTeamStates() {
  return TEAM_PRESETS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    shortName: preset.shortName,
    icon: preset.icon,
    score: 0,
    correctCount: 0,
    wrongCount: 0,
    bonusCount: 0,
    stealCount: 0,
    streak: 0,
    bestStreak: 0
  }));
}

const initialBoard = getSafeInitialBoard('fase-a');

const gameState = {
  fase: initialBoard.fase || 'fase-a',
  boardId: initialBoard.id,
  customBoards: loadSavedAiBoards(), // Papan hasil Generator AI (tersimpan di localStorage maks 5)
  teamCount: 2, // 2 | 3 | 4
  activeTeamIdx: 0,
  timerDuration: 30, // 20 | 30 | 0 (Tanpa Timer)
  mysteryEnabled: true,
  teams: createTeamStates(),
  surprises: {}, // Record<"catIdx-qIdx", 'double' | 'steal' | 'bonus' | 'bomb'>
  openedTiles: new Map(), // "catIdx-qIdx" -> { solvedBy: number | null, kind: string, pointsAwarded: number }
  surprisesTriggered: 0,
  totalCorrect: 0,
  totalWrong: 0,
  activeTile: null, // State modal soal aktif
  isGeneratingAi: false
};

let jeopardyAbortController = null;
let aiRequestAbortController = null;
let questionTimerInterval = null;
let questionTimeRemaining = 0;
const _pendingTimeouts = new Set();
const _fxRafIds = new Set();

// ============================================================================
// UTILITAS AMAN (XSS Escape, Timer Terkelola, Resolusi Papan, Deteksi Bahasa)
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

function stopQuestionTimer() {
  if (questionTimerInterval !== null) {
    clearInterval(questionTimerInterval);
    questionTimerInterval = null;
  }
}

function isEnglishCategory(category) {
  if (!category) return false;
  const hay = `${category.title || ''} ${category.id || ''}`;
  return /\benglish\b|inggris/i.test(hay);
}

function getBoardsForFase(fase) {
  const curated = typeof getJeopardyBoardsByFase === 'function' ? getJeopardyBoardsByFase(fase) : [];
  const safeCurated = Array.isArray(curated) && curated.length > 0 ? curated : [getSafeInitialBoard(fase)];
  const customForFase = gameState.customBoards.filter((b) => b.fase === fase);
  return [...customForFase, ...safeCurated];
}

function getCurrentBoard() {
  const customMatch = gameState.customBoards.find((b) => b.id === gameState.boardId);
  if (customMatch) return customMatch;
  const curatedMatch = typeof getJeopardyBoard === 'function' ? getJeopardyBoard(gameState.boardId) : null;
  if (curatedMatch && curatedMatch.id === gameState.boardId) return curatedMatch;
  const faseBoards = getBoardsForFase(gameState.fase);
  return faseBoards[0] || getSafeInitialBoard(gameState.fase);
}

function getTotalTileCount(board) {
  if (!board || !Array.isArray(board.categories)) return 16;
  return board.categories.reduce(
    (sum, cat) => sum + (Array.isArray(cat.questions) ? cat.questions.length : 0),
    0
  ) || 16;
}

function computeAccuracy(correct, wrong) {
  const total = correct + wrong;
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

function getActiveTeams() {
  return gameState.teams.slice(0, gameState.teamCount);
}

function isCorrectOption(optionText, answerText) {
  const a = String(optionText ?? '');
  const b = String(answerText ?? '');
  if (a === b) return true;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function buildBoardOptionsHtml(fase, selectedBoardId) {
  const boards = getBoardsForFase(fase);
  return boards.map((board) => {
    const isAi = Boolean(board.isAI || board.isAiGenerated);
    const diffTag = isAi && board.difficulty === 'hots' ? ' [HOTS]' : '';
    const label = isAi ? `✨ AI${diffTag}: ${board.title}` : board.title;
    const selected = board.id === selectedBoardId ? 'selected' : '';
    return `<option value="${escapeHtml(board.id)}" ${selected}>${escapeHtml(label)}</option>`;
  }).join('');
}

function syncQuestionModalFooterVisibility() {
  const footer = document.getElementById('jeopardy-q-footer');
  if (!footer) return;
  const stealVisible = !document.getElementById('jeopardy-steal-controls')?.classList.contains('hidden');
  const closeVisible = !document.getElementById('btn-jeopardy-close-q')?.classList.contains('hidden');
  footer.classList.toggle('hidden', !stealVisible && !closeVisible);
}

function setQuestionMascot(mood, theme, label) {
  const el = document.getElementById('jeopardy-q-mascot');
  if (!el) return;
  el.innerHTML = renderMascot(mood, { theme, size: 52, label });
}

// ============================================================================
// CLEANUP LIFECYCLE (Idempoten)
// ============================================================================

export function cleanupJeopardyQuiz() {
  stopQuestionTimer();
  clearPendingTimeouts();
  cancelFxRafs();

  try { sfx.stopSpeech(); } catch (_) {}
  try { cleanupArcadeFx(document); } catch (_) {}

  if (aiRequestAbortController) {
    aiRequestAbortController.abort();
    aiRequestAbortController = null;
  }
  if (jeopardyAbortController) {
    jeopardyAbortController.abort();
    jeopardyAbortController = null;
  }

  gameState.activeTile = null;
  gameState.isGeneratingAi = false;
}

export const cleanup = cleanupJeopardyQuiz;

// ============================================================================
// RENDER SUB-BAGIAN (Podium Tim, Papan 4×4 Metalik, Modal Soal, AI, Podium TV)
// ============================================================================

function renderPodiumCardsHtml() {
  const activeTeams = getActiveTeams();
  const topScore = activeTeams.reduce((max, t) => Math.max(max, t.score), 0);

  return activeTeams.map((team, idx) => {
    const preset = TEAM_PRESETS[idx] || TEAM_PRESETS[0];
    const isActive = idx === gameState.activeTeamIdx;
    const isLeader = topScore > 0 && team.score === topScore;
    const cardCls = isActive ? preset.cardActive : preset.cardIdle;
    const badgeCls = isActive ? preset.badgeActive : preset.badgeIdle;
    const acc = computeAccuracy(team.correctCount, team.wrongCount);
    const isYellowActive = isActive && preset.id === 'yellow';
    const subTextCls = isYellowActive ? 'text-slate-900/80' : 'text-slate-200/85';
    const scoreTextCls = isYellowActive ? 'text-slate-950' : 'text-white';
    const activeTransform = isActive ? 'transform: scale(1.01);' : '';

    return `
      <button
        type="button"
        id="jeopardy-team-card-${idx}"
        data-jeopardy-team="true"
        data-team-idx="${idx}"
        aria-pressed="${isActive ? 'true' : 'false'}"
        title="Klik untuk memindahkan giliran ke ${escapeHtml(team.name)}"
        style="${activeTransform}"
        class="relative rounded-xl border-2 px-2.5 py-1.5 flex items-center justify-between gap-2 transition-all cursor-pointer select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${cardCls}"
      >
        <div class="flex flex-col items-start min-w-0">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-base sm:text-lg leading-none shrink-0">${team.icon}</span>
            <span class="arcade-display text-xs sm:text-sm font-black tracking-wide uppercase truncate">
              ${escapeHtml(team.name)}
            </span>
            ${isLeader ? '<span class="text-sm leading-none shrink-0 arcade-pop" title="Pemimpin skor sementara" aria-label="Pemimpin skor">👑</span>' : ''}
          </div>
          <div class="flex items-center gap-1.5 mt-0.5">
            <span
              data-turn-badge="true"
              style="font-size: 0.62rem;"
              class="font-black px-1.5 py-0.5 rounded-full border uppercase tracking-wider leading-none ${badgeCls}"
            >
              ${isActive ? '⭐ GILIRAN' : 'Pilih Giliran'}
            </span>
            <span style="font-size: 0.65rem;" class="hidden sm:inline font-bold ${subTextCls}">
              ${team.correctCount} benar${team.correctCount + team.wrongCount > 0 ? ` • ${acc}%` : ''}
            </span>
          </div>
        </div>

        <div class="text-right shrink-0">
          <div id="jeopardy-team-score-${idx}" class="arcade-display font-black tabular-nums leading-none ${scoreTextCls}" style="font-size: clamp(1.25rem, 3.2vh, 2.25rem);">${team.score}</div>
          <div style="font-size: 0.62rem;" class="font-bold uppercase tracking-wider leading-tight ${subTextCls}">poin</div>
        </div>
      </button>
    `;
  }).join('');
}

function renderBoardGridHtml(board) {
  const categories = Array.isArray(board.categories) ? board.categories.slice(0, 4) : [];
  const tiers = Array.isArray(JEOPARDY_POINT_TIERS) && JEOPARDY_POINT_TIERS.length === 4
    ? JEOPARDY_POINT_TIERS
    : [100, 200, 300, 500];

  // Baris 1: 4 Header Kategori panggung kuis TV penuh warna (ringkas 1 baris agar ubin lega di 518px)
  const headersHtml = categories.map((cat, catIdx) => {
    const theme = CATEGORY_THEMES[catIdx % CATEGORY_THEMES.length];
    return `
      <div
        data-jeopardy-cat-header="${catIdx}"
        class="rounded-xl border-2 px-2 py-1.5 flex items-center justify-center gap-1.5 text-center shadow-lg min-w-0 ${theme.header}"
      >
        <span class="text-sm sm:text-base leading-none shrink-0" aria-hidden="true">${escapeHtml(cat.icon || '📚')}</span>
        <span class="arcade-display text-xs sm:text-sm font-black tracking-tight leading-tight truncate">
          ${escapeHtml(cat.title)}
        </span>
      </div>
    `;
  }).join('');

  // Baris 2–5: 16 Ubin 3D Metalik Bertingkat (100 Perunggu → 200 Perak → 300 Emas → 500 Berlian)
  const rowsHtml = [];
  for (let qIdx = 0; qIdx < 4; qIdx++) {
    for (let catIdx = 0; catIdx < categories.length; catIdx++) {
      const cat = categories[catIdx];
      const q = Array.isArray(cat.questions) ? cat.questions[qIdx] : null;
      const pts = q ? Number(q.points) || tiers[qIdx] : tiers[qIdx];
      const tileKey = `${catIdx}-${qIdx}`;
      const openedInfo = gameState.openedTiles.get(tileKey);
      const isOpened = Boolean(openedInfo);
      const theme = CATEGORY_THEMES[catIdx % CATEGORY_THEMES.length];
      const tierMeta = POINT_TIER_META[pts] || POINT_TIER_META[100];

      if (isOpened) {
        const solverTeam = typeof openedInfo.solvedBy === 'number'
          ? gameState.teams[openedInfo.solvedBy]
          : null;
        const solverPreset = typeof openedInfo.solvedBy === 'number'
          ? TEAM_PRESETS[openedInfo.solvedBy]
          : null;
        const chipHtml = solverTeam && solverPreset
          ? `<span style="font-size: 0.68rem;" class="font-bold px-2 py-0.5 rounded-full border ${solverPreset.solvedChip}">${solverTeam.icon} ${escapeHtml(solverTeam.shortName)}</span>`
          : '<span style="font-size: 0.68rem;" class="font-bold text-slate-500">Selesai</span>';

        rowsHtml.push(`
          <button
            type="button"
            disabled
            data-jeopardy-tile="true"
            data-cat-idx="${catIdx}"
            data-q-idx="${qIdx}"
            data-points="${pts}"
            data-opened="true"
            aria-label="Kotak ${escapeHtml(cat.title)} ${pts} poin sudah dibuka"
            class="h-full min-h-0 rounded-xl border-2 px-2 py-1 flex flex-col items-center justify-center gap-0.5 select-none transition-all overflow-hidden ${TILE_DONE_CLASS}"
          >
            <span class="text-base sm:text-xl font-black text-emerald-400/75 leading-none" aria-hidden="true">✓</span>
            ${chipHtml}
          </button>
        `);
      } else {
        rowsHtml.push(`
          <button
            type="button"
            data-jeopardy-tile="true"
            data-keyboard-handled="true"
            data-cat-idx="${catIdx}"
            data-q-idx="${qIdx}"
            data-points="${pts}"
            data-opened="false"
            aria-label="Buka kotak ${escapeHtml(cat.title)} bernilai ${pts} poin"
            style="${tierMeta.tileStyle}"
            class="arcade-3d-tile group relative h-full min-h-0 px-2 py-1 flex flex-col items-center justify-center gap-0.5 select-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 overflow-hidden ${tierMeta.extraClass}"
          >
            <span
              class="pointer-events-none absolute top-0 inset-x-0 h-1 opacity-90"
              style="background:${theme.accentHex};"
              aria-hidden="true"
            ></span>
            <span
              style="font-size: 0.6rem;"
              class="pointer-events-none absolute top-1 right-1.5 font-black text-amber-100/90 tracking-wider leading-none"
              aria-hidden="true"
            >${tierMeta.stars}</span>
            <span class="${tierMeta.numClass} group-hover:scale-105 transition-transform" style="${tierMeta.numStyle}">${pts}</span>
            <span style="font-size: 0.6rem; line-height: 1.05;" class="font-extrabold uppercase tracking-widest ${tierMeta.subColor}">
              ${tierMeta.tierLabel}
            </span>
          </button>
        `);
      }
    }
  }

  return `${headersHtml}${rowsHtml.join('')}`;
}

function renderAiTopicChipsHtml(fase) {
  const suggestions = AI_TOPIC_SUGGESTIONS[fase] || AI_TOPIC_SUGGESTIONS['fase-b'];
  return suggestions.map((topic) => `
    <button
      type="button"
      data-ai-topic-chip="true"
      data-topic="${escapeHtml(topic)}"
      class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600/40 text-slate-200 hover:text-white border border-slate-700 hover:border-indigo-400/60 text-xs font-bold transition-all cursor-pointer"
    >
      + ${escapeHtml(topic)}
    </button>
  `).join('');
}

function renderVictoryShellHtml() {
  return renderVictoryPodium({
    title: 'PODIUM JUARA KOTAK MISTERI!',
    subtitle: 'Semangat belajar seluruh murid luar biasa!',
    podium: [],
    statsHtml: '',
    primaryBtnId: 'btn-jeopardy-play-again',
    primaryLabel: '🔄 Mainkan Papan Baru',
    secondaryBtnId: 'btn-jeopardy-victory-close',
    secondaryLabel: 'Kembali ke Papan',
    copyBtnId: 'btn-jeopardy-copy-recap',
    copyLabel: '📋 Salin Rekap Nilai Formatif'
  });
}

// ============================================================================
// RENDER UTAMA (72" IFP Ergonomics: Toolbar Ringkas, Podium 1-Baris, Papan Utuh)
// ============================================================================

export function renderJeopardyQuiz() {
  const board = getCurrentBoard();
  const totalTiles = getTotalTileCount(board);
  const remainingTiles = Math.max(0, totalTiles - gameState.openedTiles.size);
  const teamGridCls = TEAM_GRID_COLS[gameState.teamCount] || TEAM_GRID_COLS[2];
  const mysteryBtnCls = gameState.mysteryEnabled ? MYSTERY_TOGGLE_ON_CLASS : MYSTERY_TOGGLE_OFF_CLASS;

  return `
    <div
      id="jeopardy-quiz-root"
      class="arcade-stage-night arcade-spotlight flex flex-col w-full h-full text-white select-none overflow-hidden relative font-sans"
    >
      <!-- 1. TOP CONTROL TOOLBAR (1 baris ramping anti-wrap agar papan lega di 518px) -->
      <div
        class="bg-slate-950/85 px-2.5 sm:px-4 py-1 border-b border-amber-400/25 flex items-center justify-between gap-1.5 shrink-0 z-20 backdrop-blur-sm overflow-x-auto"
        style="flex-wrap: nowrap;"
      >
        <!-- Kiri: Identitas + Selector Fase & Papan -->
        <div class="flex items-center gap-1.5 shrink-0" style="flex-wrap: nowrap;">
          <span class="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-400 via-orange-500 to-rose-600 flex items-center justify-center text-slate-950 text-xs font-black shadow-md shrink-0">
            🏆
          </span>

          <select
            id="jeopardy-fase-select"
            aria-label="Pilih Fase Belajar"
            class="bg-slate-900 hover:bg-slate-800 text-slate-100 text-xs px-2 py-1 rounded-xl border border-slate-700 font-bold cursor-pointer"
          >
            <option value="fase-a" ${gameState.fase === 'fase-a' ? 'selected' : ''}>Fase A (Kls 1–2)</option>
            <option value="fase-b" ${gameState.fase === 'fase-b' ? 'selected' : ''}>Fase B (Kls 3–4)</option>
            <option value="fase-c" ${gameState.fase === 'fase-c' ? 'selected' : ''}>Fase C (Kls 5–6)</option>
          </select>

          <select
            id="jeopardy-board-select"
            aria-label="Pilih Papan Cerdas Cermat"
            style="max-width: 170px;"
            class="bg-slate-900 hover:bg-slate-800 text-slate-100 text-xs px-2 py-1 rounded-xl border border-slate-700 font-bold cursor-pointer"
          >
            ${buildBoardOptionsHtml(gameState.fase, board.id)}
          </select>

          <select
            id="jeopardy-team-count"
            aria-label="Pilih Jumlah Tim"
            class="bg-slate-900 hover:bg-slate-800 text-slate-100 text-xs px-2 py-1 rounded-xl border border-slate-700 font-bold cursor-pointer"
          >
            <option value="2" ${gameState.teamCount === 2 ? 'selected' : ''}>👥 2 Tim</option>
            <option value="3" ${gameState.teamCount === 3 ? 'selected' : ''}>👥 3 Tim</option>
            <option value="4" ${gameState.teamCount === 4 ? 'selected' : ''}>👥 4 Tim</option>
          </select>

          <select
            id="jeopardy-timer-select"
            aria-label="Pilih Timer Soal"
            class="bg-slate-900 hover:bg-slate-800 text-slate-100 text-xs px-2 py-1 rounded-xl border border-slate-700 font-bold cursor-pointer"
          >
            <option value="20" ${gameState.timerDuration === 20 ? 'selected' : ''}>⏱️ 20 dtk</option>
            <option value="30" ${gameState.timerDuration === 30 ? 'selected' : ''}>⏱️ 30 dtk</option>
            <option value="0" ${gameState.timerDuration === 0 ? 'selected' : ''}>∞ Tanpa Timer</option>
          </select>
        </div>

        <!-- Kanan: Toggle Kartu Kejutan, Generator AI, Rekap Awal & Reset -->
        <div class="flex items-center gap-1.5 shrink-0" style="flex-wrap: nowrap;">
          <button
            type="button"
            id="btn-jeopardy-mystery-toggle"
            aria-pressed="${gameState.mysteryEnabled ? 'true' : 'false'}"
            class="px-2 py-1 rounded-xl text-xs font-black border transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${mysteryBtnCls}"
            title="Aktifkan atau nonaktifkan Kartu Kejutan tersembunyi di papan"
          >
            <span>🎁 Kejutan: ${gameState.mysteryEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            id="btn-jeopardy-ai-open"
            class="px-2.5 py-1 rounded-xl text-xs font-black text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 border border-violet-300/40 shadow-md transition-all active:scale-95 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Buat papan 16 soal kustom dengan AI sesuai topik hari ini"
          >
            <span>✨ Buat Papan AI</span>
          </button>

          <button
            type="button"
            id="btn-jeopardy-finish-early"
            class="px-2 py-1 rounded-xl text-xs font-bold text-sky-300 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Akhiri sesi lebih awal dan buka Podium Juara serta Rekap Formatif"
          >
            <i class="fas fa-flag-checkered"></i> <span class="hidden xl:inline">Akhiri &amp; Rekap</span>
          </button>

          <button
            type="button"
            id="btn-jeopardy-reset"
            class="px-2 py-1 rounded-xl text-xs font-black text-amber-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-all active:scale-95 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Mulai ulang papan dan skor semua tim"
          >
            <i class="fas fa-rotate-right"></i> <span class="hidden xl:inline">Ulang Papan</span>
          </button>
        </div>
      </div>

      <!-- 2. TEAM SCORE PODIUM BAR (2–4 Tim bermaskot + mahkota pemimpin) -->
      <div class="bg-slate-950/65 px-2.5 sm:px-4 py-1 border-b border-slate-800/90 shrink-0 z-10">
        <div
          id="jeopardy-podium-bar"
          class="grid gap-1.5 sm:gap-2 ${teamGridCls}"
          role="group"
          aria-label="Podium Skor dan Giliran Tim"
        >
          ${renderPodiumCardsHtml()}
        </div>
      </div>

      <!-- 3. GIANT 4×4 TV QUIZ SHOW BOARD WITH GOLDEN MARQUEE BORDER -->
      <div class="flex-1 min-h-0 flex flex-col px-2.5 sm:px-4 py-1.5 gap-1 overflow-hidden">
        <!-- Info Bar Papan Aktif -->
        <div class="flex items-center justify-between gap-2 shrink-0 px-1" style="flex-wrap: nowrap;">
          <div class="flex items-center gap-2 min-w-0">
            <h3
              id="jeopardy-board-title"
              class="arcade-display text-xs sm:text-sm font-black text-amber-200 tracking-tight truncate"
            >
              ${(board.isAI || board.isAiGenerated) ? '✨ ' : '🎯 '}${escapeHtml(board.title)}
            </h3>
            <span
              id="jeopardy-board-subtitle"
              class="hidden md:inline text-xs font-semibold text-slate-300/80 truncate"
            >
              — ${escapeHtml(board.subtitle || FASE_LABELS[gameState.fase] || '')}
            </span>
          </div>

          <div class="flex items-center gap-2 text-xs font-bold shrink-0">
            <span
              id="jeopardy-progress-badge"
              style="padding: 0.15rem 0.6rem; font-size: 0.7rem;"
              class="arcade-pill bg-slate-900/90 border border-amber-400/40 text-amber-300 whitespace-nowrap"
            >
              📦 Sisa ${remainingTiles}/${totalTiles} Kotak
            </span>
            <span class="hidden xl:inline text-xs text-slate-300/75 whitespace-nowrap">
              Sentuh ubin poin di bawah untuk mulai!
            </span>
          </div>
        </div>

        <!-- Bingkai Marquee Emas Panggung TV + Grid 4×4 Fleksibel (anti terpotong 720p/768p/1080p) -->
        <div
          class="flex-1 min-h-0 flex flex-col rounded-2xl p-1.5 sm:p-2 overflow-hidden"
          style="border: 2px solid rgba(251, 191, 36, 0.72); box-shadow: 0 0 24px rgba(251, 191, 36, 0.18), inset 0 0 20px rgba(15, 23, 42, 0.75); background: linear-gradient(180deg, rgba(15, 23, 42, 0.72), rgba(2, 6, 23, 0.88));"
        >
          <!-- Lampu Marquee Emas Mini -->
          <div class="flex items-center justify-between px-2 pb-1 shrink-0" aria-hidden="true">
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-300 shadow"></span>
              <span class="w-1.5 h-1.5 rounded-full bg-amber-200/70"></span>
              <span class="w-1.5 h-1.5 rounded-full bg-sky-300/80"></span>
            </div>
            <span style="font-size: 0.6rem; line-height: 1;" class="arcade-display uppercase tracking-widest text-amber-300/90 font-black">
              ★ PANGGUNG KOTAK MISTERI CERDAS CERMAT ★
            </span>
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-sky-300/80"></span>
              <span class="w-1.5 h-1.5 rounded-full bg-amber-200/70"></span>
              <span class="w-1.5 h-1.5 rounded-full bg-amber-300 shadow"></span>
            </div>
          </div>

          <div
            id="jeopardy-board-grid"
            class="flex-1 min-h-0 grid grid-cols-4 gap-1.5 sm:gap-2"
            style="grid-template-rows: auto repeat(4, minmax(0, 1fr));"
          >
            ${renderBoardGridHtml(board)}
          </div>
        </div>
      </div>

      <!-- 4. DRAMATIC QUESTION & SURPRISE MODAL (Sticky Header + Scrollable Body + Sticky Footer) -->
      <div
        id="jeopardy-question-modal"
        class="hidden absolute inset-0 bg-slate-950/90 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-3"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jeopardy-q-title"
      >
        <div
          id="jeopardy-q-card"
          class="bg-slate-900 border-2 border-amber-400/55 rounded-3xl max-w-4xl w-full shadow-2xl flex flex-col overflow-hidden"
          style="max-height: 96%; box-shadow: 0 24px 60px rgba(2, 6, 23, 0.85), 0 0 32px rgba(99, 102, 241, 0.25);"
        >
          <!-- Modal Sticky Header: Kategori, Poin, Tim Aktif, Bacakan Soal & Timer -->
          <div class="shrink-0 px-4 sm:px-5 pt-2.5 sm:pt-3 pb-2 border-b border-slate-800 space-y-1.5 bg-slate-900/95">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span
                  id="jeopardy-q-cat-badge"
                  class="text-xs sm:text-sm font-black px-3 py-1 rounded-full border bg-indigo-500/20 text-indigo-200 border-indigo-400/50"
                >
                  📚 Kategori
                </span>
                <span
                  id="jeopardy-q-points-badge"
                  class="arcade-display text-xs sm:text-sm font-black px-3 py-1 rounded-full bg-amber-400 text-slate-950 shadow-sm"
                >
                  100 POIN
                </span>
                <span
                  id="jeopardy-q-active-team"
                  class="text-xs sm:text-sm font-black px-3 py-1 rounded-full border bg-rose-500/20 text-rose-200 border-rose-400/60"
                >
                  🦁 Tim Merah
                </span>
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  id="btn-jeopardy-speak"
                  class="arcade-btn arcade-btn-sky arcade-btn-sm text-xs font-black px-3"
                  title="Bacakan pertanyaan dengan suara (otomatis English pada kategori bahasa Inggris)"
                >
                  <span>🔊 Bacakan Soal</span>
                </button>

                <div
                  id="jeopardy-q-timer-wrap"
                  class="flex items-center gap-1.5 px-3 py-1 rounded-2xl bg-slate-950 border border-slate-700"
                >
                  <span class="text-sm">⏱️</span>
                  <span id="jeopardy-q-timer-text" class="arcade-display text-lg sm:text-2xl font-black tabular-nums text-amber-300">30 dtk</span>
                </div>
              </div>
            </div>

            <!-- Timer Bar -->
            <div id="jeopardy-q-timer-bar-track" class="w-full h-2.5 rounded-full bg-slate-950 border border-slate-800 overflow-hidden">
              <div
                id="jeopardy-q-timer-bar"
                class="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-300"
                style="width: 100%;"
              ></div>
            </div>
          </div>

          <!-- Modal Scrollable Body -->
          <div class="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-3.5 space-y-3">
            <!-- Banner Kartu Kejutan (spin 3D & kilau 0.45 dtk saat terbuka) -->
            <div
              id="jeopardy-surprise-banner"
              class="hidden rounded-2xl border-2 px-4 py-3 text-center space-y-0.5"
            >
              <div id="jeopardy-surprise-title" class="arcade-display text-lg sm:text-2xl font-black tracking-tight">
                🎁 BINTANG BONUS!
              </div>
              <div id="jeopardy-surprise-desc" class="text-xs sm:text-sm font-bold opacity-95"></div>
            </div>

            <!-- Panel A: Kartu Instan Bintang Bonus -->
            <div
              id="jeopardy-bonus-panel"
              class="hidden bg-slate-950/90 border-2 border-emerald-400/60 rounded-3xl p-5 sm:p-7 text-center space-y-3"
            >
              <div class="flex justify-center">
                ${renderMascot('victory', { theme: 'star', size: 78 })}
              </div>
              <h3 id="jeopardy-bonus-headline" class="arcade-display text-2xl sm:text-4xl font-black text-emerald-300">
                +${BONUS_POINTS} POIN BONUS!
              </h3>
              <p id="jeopardy-bonus-subtext" class="text-sm sm:text-lg font-bold text-slate-200">
                Selamat! Poin bonus langsung ditambahkan ke skor tim aktif.
              </p>
            </div>

            <!-- Panel B: Pertanyaan, Reaksi Maskot & 4 Pilihan Jawaban A/B/C/D -->
            <div id="jeopardy-question-panel" class="space-y-3">
              <!-- Soal Raksasa terbaca dari 7 meter + Maskot Reaksi -->
              <div class="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-2.5">
                <div class="flex items-center justify-center">
                  <div id="jeopardy-q-mascot" class="inline-flex items-center justify-center"></div>
                </div>
                <h3 id="jeopardy-q-title" class="sr-only">
                  Pertanyaan Kotak Misteri
                </h3>
                <p
                  id="jeopardy-q-text"
                  class="arcade-display font-black text-white leading-snug tracking-tight text-center"
                  style="font-size: clamp(1.15rem, 2.4vw, 2rem);"
                ></p>
              </div>

              <!-- Umpan Balik Hasil Jawaban -->
              <div
                id="jeopardy-q-feedback"
                class="hidden rounded-2xl border px-4 py-2.5 text-center text-sm sm:text-base font-black"
              ></div>

              <!-- 4 Tombol Pilihan Raksasa A/B/C/D -->
              <div
                id="jeopardy-options-grid"
                class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3"
              ></div>

              <!-- Kotak Pembahasan Guru -->
              <div
                id="jeopardy-q-explanation-box"
                class="hidden bg-emerald-950/50 border border-emerald-500/45 rounded-2xl p-4 space-y-1.5"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-black text-emerald-300 uppercase tracking-widest">
                    💡 Pembahasan Guru
                  </span>
                  <span
                    id="jeopardy-q-correct-answer-chip"
                    class="text-xs font-black px-2.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/50"
                  ></span>
                </div>
                <p
                  id="jeopardy-q-explanation"
                  class="text-sm sm:text-base font-semibold text-slate-100 leading-relaxed"
                ></p>
              </div>
            </div>
          </div>

          <!-- Modal Sticky Footer (shrink-0: kontrol lempar soal & tombol Lanjut tak pernah terpotong!) -->
          <div
            id="jeopardy-q-footer"
            class="hidden shrink-0 px-4 sm:px-5 py-2.5 border-t border-slate-800 bg-slate-950/95 space-y-2"
          >
            <!-- Kontrol Mode Lempar Soal & Buka Jawaban -->
            <div
              id="jeopardy-steal-controls"
              class="hidden grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              <button
                type="button"
                id="btn-jeopardy-steal-pass"
                class="arcade-btn arcade-btn-violet w-full text-sm sm:text-base"
              >
                <span>🔄 Lempar ke Tim Lain</span>
              </button>
              <button
                type="button"
                id="btn-jeopardy-reveal"
                class="arcade-btn arcade-btn-amber w-full text-sm sm:text-base"
              >
                <span>📖 Buka Jawaban &amp; Bahas</span>
              </button>
            </div>

            <!-- Tombol Tutup & Lanjut Papan -->
            <button
              type="button"
              id="btn-jeopardy-close-q"
              class="hidden arcade-btn arcade-btn-emerald w-full text-base sm:text-lg tracking-wide"
            >
              ✅ Tutup &amp; Lanjut Papan
            </button>
          </div>
        </div>
      </div>

      <!-- 5. MODAL GENERATOR PAPAN AI (+ Tingkat Kesulitan Standar/HOTS + Info Persistensi) -->
      <div
        id="jeopardy-ai-modal"
        class="hidden absolute inset-0 bg-slate-950/90 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-3"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jeopardy-ai-title"
      >
        <div
          class="bg-slate-900 border border-violet-500/45 rounded-3xl p-4 sm:p-5 max-w-xl w-full shadow-2xl arcade-pop space-y-3 overflow-y-auto"
          style="max-height: 96%;"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white text-xl flex items-center justify-center shadow-lg shrink-0">
                ✨
              </div>
              <div>
                <h3 id="jeopardy-ai-title" class="arcade-display text-lg sm:text-2xl font-black text-white">
                  Buat Papan Cerdas Cermat AI
                </h3>
                <p class="text-xs text-slate-400 mt-0.5">
                  Susun 4 sub-kategori × 4 soal (16 kotak) Kurikulum Merdeka &amp; tersimpan otomatis (maks 5 papan AI).
                </p>
              </div>
            </div>
            <button
              type="button"
              id="btn-jeopardy-ai-close"
              aria-label="Tutup modal generator AI"
              class="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center cursor-pointer"
            >
              <i class="fas fa-times"></i>
            </button>
          </div>

          <form id="jeopardy-ai-form" class="space-y-3">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="jeopardy-ai-mapel" class="block text-xs font-bold text-slate-300 mb-1">
                  Mata Pelajaran
                </label>
                <select
                  id="jeopardy-ai-mapel"
                  name="mataPelajaran"
                  class="w-full bg-slate-950 text-white text-sm px-3 py-2 rounded-xl border border-slate-700 font-semibold focus:outline-none focus:border-violet-400"
                >
                  ${AI_SUBJECT_OPTIONS.map((subj) => `<option value="${escapeHtml(subj)}">${escapeHtml(subj)}</option>`).join('')}
                </select>
              </div>

              <div>
                <label for="jeopardy-ai-fase" class="block text-xs font-bold text-slate-300 mb-1">
                  Fase Belajar
                </label>
                <select
                  id="jeopardy-ai-fase"
                  name="fase"
                  class="w-full bg-slate-950 text-white text-sm px-3 py-2 rounded-xl border border-slate-700 font-semibold focus:outline-none focus:border-violet-400"
                >
                  <option value="fase-a" ${gameState.fase === 'fase-a' ? 'selected' : ''}>Fase A (Kelas 1–2 SD)</option>
                  <option value="fase-b" ${gameState.fase === 'fase-b' ? 'selected' : ''}>Fase B (Kelas 3–4 SD)</option>
                  <option value="fase-c" ${gameState.fase === 'fase-c' ? 'selected' : ''}>Fase C (Kelas 5–6 SD)</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label for="jeopardy-ai-kelas" class="block text-xs font-bold text-slate-300 mb-1">
                  Jenjang Kelas (Opsional)
                </label>
                <input
                  type="text"
                  id="jeopardy-ai-kelas"
                  name="jenjangKelas"
                  maxlength="40"
                  value="${escapeHtml(FASE_DEFAULT_JENJANG[gameState.fase] || 'Kelas 3–4 SD')}"
                  placeholder="Contoh: Kelas 4 SD"
                  class="w-full bg-slate-950 text-white text-sm px-3 py-2 rounded-xl border border-slate-700 font-semibold focus:outline-none focus:border-violet-400"
                />
              </div>

              <div>
                <label for="jeopardy-ai-difficulty" class="block text-xs font-bold text-slate-300 mb-1">
                  Tingkat Kesulitan
                </label>
                <select
                  id="jeopardy-ai-difficulty"
                  name="difficulty"
                  class="w-full bg-slate-950 text-white text-sm px-3 py-2 rounded-xl border border-slate-700 font-semibold focus:outline-none focus:border-violet-400"
                >
                  <option value="standar" selected>Standar (Seimbang C1–C4)</option>
                  <option value="hots">HOTS (Penalaran Kritis C4–C5)</option>
                </select>
              </div>
            </div>

            <div>
              <label for="jeopardy-ai-topik" class="block text-xs font-bold text-slate-300 mb-1">
                Topik Materi Utama <span class="text-rose-400">*</span>
              </label>
              <input
                type="text"
                id="jeopardy-ai-topik"
                name="topik"
                maxlength="200"
                required
                placeholder="Contoh: Ekosistem, Rantai Makanan, dan Pelestarian Alam"
                class="w-full bg-slate-950 text-white text-sm px-3 py-2 rounded-xl border border-slate-700 font-semibold focus:outline-none focus:border-violet-400"
              />
              <div id="jeopardy-ai-topic-chips" class="flex flex-wrap gap-1.5 mt-2">
                ${renderAiTopicChipsHtml(gameState.fase)}
              </div>
            </div>

            <div>
              <label for="jeopardy-ai-instructions" class="block text-xs font-bold text-slate-300 mb-1">
                Catatan Tambahan Guru (Opsional)
              </label>
              <textarea
                id="jeopardy-ai-instructions"
                name="instructions"
                rows="2"
                maxlength="300"
                placeholder="Contoh: Gunakan bahasa ceria dengan konteks sehari-hari murid."
                class="w-full bg-slate-950 text-white text-sm px-3 py-2 rounded-xl border border-slate-700 font-medium focus:outline-none focus:border-violet-400 resize-none"
              ></textarea>
            </div>

            <!-- Pesan Error Ramah -->
            <div
              id="jeopardy-ai-error"
              role="alert"
              class="hidden rounded-xl bg-rose-950/70 border border-rose-500/50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-200"
            ></div>

            <!-- Indikator Loading -->
            <div
              id="jeopardy-ai-loading"
              class="hidden rounded-xl bg-violet-950/60 border border-violet-500/40 px-4 py-3 flex items-center gap-3 text-xs sm:text-sm font-bold text-violet-200"
            >
              <i class="fas fa-circle-notch fa-spin text-lg text-violet-300"></i>
              <span>AI sedang menyusun 16 soal Kotak Misteri beserta pembahasan guru...</span>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                id="btn-jeopardy-ai-cancel"
                class="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm border border-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                id="btn-jeopardy-ai-submit"
                class="arcade-btn arcade-btn-violet w-full text-sm"
              >
                <span>✨ Buat 16 Soal Sekarang</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- 6. VICTORY PODIUM MODAL (Podium TV 3-Tangga via renderVictoryPodium) -->
      <div
        id="jeopardy-victory-modal"
        class="hidden absolute inset-0 bg-slate-950/90 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-3"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jeopardy-victory-title"
      >
        <div id="jeopardy-victory-body" class="w-full max-w-3xl overflow-y-auto" style="max-height: 96%;">
          ${renderVictoryShellHtml()}
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// INISIALISASI & EVENT LISTENERS
// ============================================================================

export function initJeopardyQuiz() {
  cleanupJeopardyQuiz();

  // Muat ulang papan AI tersimpan dari localStorage bila ada
  gameState.customBoards = loadSavedAiBoards();

  const currentBoard = getCurrentBoard();
  gameState.fase = currentBoard.fase || gameState.fase;
  gameState.boardId = currentBoard.id;

  jeopardyAbortController = new AbortController();
  setupListeners(jeopardyAbortController.signal);
  syncBoardSelectUI();
  resetBoardState({ preserveTeamCount: true });
}

function setupListeners(signal) {
  const opts = signal ? { signal } : undefined;

  // 1. Fase selector
  const faseSelect = document.getElementById('jeopardy-fase-select');
  if (faseSelect) {
    faseSelect.addEventListener('change', (e) => {
      gameState.fase = e.target.value;
      const faseBoards = getBoardsForFase(gameState.fase);
      gameState.boardId = faseBoards[0]?.id || getSafeInitialBoard(gameState.fase).id;
      try { sfx.playClick(); } catch (_) {}
      syncBoardSelectUI();
      resetBoardState({ preserveTeamCount: true });
    }, opts);
  }

  // 2. Board selector
  const boardSelect = document.getElementById('jeopardy-board-select');
  if (boardSelect) {
    boardSelect.addEventListener('change', (e) => {
      gameState.boardId = e.target.value;
      try { sfx.playClick(); } catch (_) {}
      resetBoardState({ preserveTeamCount: true });
    }, opts);
  }

  // 3. Team count selector (2, 3, 4 Tim)
  const teamCountSelect = document.getElementById('jeopardy-team-count');
  if (teamCountSelect) {
    teamCountSelect.addEventListener('change', (e) => {
      const parsed = parseInt(e.target.value, 10);
      gameState.teamCount = [2, 3, 4].includes(parsed) ? parsed : 2;
      if (gameState.activeTeamIdx >= gameState.teamCount) {
        gameState.activeTeamIdx = 0;
      }
      try { sfx.playClick(); } catch (_) {}
      refreshPodiumUI();
    }, opts);
  }

  // 4. Timer selector (20, 30, 0)
  const timerSelect = document.getElementById('jeopardy-timer-select');
  if (timerSelect) {
    timerSelect.addEventListener('change', (e) => {
      const parsed = parseInt(e.target.value, 10);
      gameState.timerDuration = [0, 20, 30].includes(parsed) ? parsed : 30;
      try { sfx.playClick(); } catch (_) {}
    }, opts);
  }

  // 5. Mystery surprise toggle
  const mysteryBtn = document.getElementById('btn-jeopardy-mystery-toggle');
  if (mysteryBtn) {
    mysteryBtn.addEventListener('click', () => {
      gameState.mysteryEnabled = !gameState.mysteryEnabled;
      const board = getCurrentBoard();
      if (gameState.mysteryEnabled) {
        const nextMap = typeof assignMysterySurprises === 'function'
          ? assignMysterySurprises(board, true) || {}
          : {};
        const filtered = {};
        for (const [k, v] of Object.entries(nextMap)) {
          if (!gameState.openedTiles.has(k)) {
            filtered[k] = v;
          }
        }
        gameState.surprises = filtered;
      } else {
        gameState.surprises = {};
      }
      try { sfx.playClick(); } catch (_) {}
      syncMysteryToggleUI();
    }, opts);
  }

  // 6. Reset papan
  const resetBtn = document.getElementById('btn-jeopardy-reset');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      resetBoardState({ preserveTeamCount: true });
    }, opts);
  }

  // 7. Akhiri & Rekap awal
  const finishEarlyBtn = document.getElementById('btn-jeopardy-finish-early');
  if (finishEarlyBtn) {
    finishEarlyBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      openVictoryModal();
    }, opts);
  }

  // 8. Podium Bar — klik tim mana saja untuk langsung pindah giliran
  const podiumBar = document.getElementById('jeopardy-podium-bar');
  if (podiumBar) {
    podiumBar.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-jeopardy-team="true"]');
      if (!btn) return;
      const idx = parseInt(btn.getAttribute('data-team-idx'), 10);
      if (Number.isNaN(idx) || idx < 0 || idx >= gameState.teamCount) return;
      gameState.activeTeamIdx = idx;
      if (gameState.activeTile && !gameState.activeTile.resolved) {
        gameState.activeTile.answeringTeamIdx = idx;
        updateQuestionModalTeamBadge();
      }
      try { sfx.playClick(); } catch (_) {}
      refreshPodiumUI();
    }, opts);
  }

  // 9. Papan 4×4 — delegasi klik + keyboard Enter/Space pada kotak soal
  const boardGrid = document.getElementById('jeopardy-board-grid');
  if (boardGrid) {
    boardGrid.addEventListener('click', (e) => {
      const tile = e.target?.closest?.('[data-jeopardy-tile="true"]');
      if (!tile || tile.disabled) return;
      const catIdx = parseInt(tile.getAttribute('data-cat-idx'), 10);
      const qIdx = parseInt(tile.getAttribute('data-q-idx'), 10);
      openTileModal(catIdx, qIdx, tile);
    }, opts);

    boardGrid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tile = e.target?.closest?.('[data-jeopardy-tile="true"]');
      if (!tile || tile.disabled) return;
      e.preventDefault();
      const catIdx = parseInt(tile.getAttribute('data-cat-idx'), 10);
      const qIdx = parseInt(tile.getAttribute('data-q-idx'), 10);
      openTileModal(catIdx, qIdx, tile);
    }, opts);
  }

  // 10. Modal Soal — tombol Bacakan Soal (TTS) & 4 pilihan A/B/C/D
  const speakBtn = document.getElementById('btn-jeopardy-speak');
  if (speakBtn) {
    speakBtn.addEventListener('click', () => {
      speakCurrentQuestion();
    }, opts);
  }

  const optionsGrid = document.getElementById('jeopardy-options-grid');
  if (optionsGrid) {
    optionsGrid.addEventListener('click', (e) => {
      const optBtn = e.target?.closest?.('[data-jeopardy-opt="true"]');
      if (!optBtn || optBtn.disabled) return;
      const optIdx = parseInt(optBtn.getAttribute('data-opt-idx'), 10);
      handleOptionAnswer(optIdx, optBtn);
    }, opts);

    optionsGrid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const optBtn = e.target?.closest?.('[data-jeopardy-opt="true"]');
      if (!optBtn || optBtn.disabled) return;
      e.preventDefault();
      const optIdx = parseInt(optBtn.getAttribute('data-opt-idx'), 10);
      handleOptionAnswer(optIdx, optBtn);
    }, opts);
  }

  // 11. Tombol Lempar ke Tim Lain, Buka Jawaban, & Tutup Modal Soal
  const stealPassBtn = document.getElementById('btn-jeopardy-steal-pass');
  if (stealPassBtn) {
    stealPassBtn.addEventListener('click', () => {
      handleStealPass();
    }, opts);
  }

  const revealBtn = document.getElementById('btn-jeopardy-reveal');
  if (revealBtn) {
    revealBtn.addEventListener('click', () => {
      handleRevealAnswer();
    }, opts);
  }

  const closeQBtn = document.getElementById('btn-jeopardy-close-q');
  if (closeQBtn) {
    closeQBtn.addEventListener('click', () => {
      closeQuestionModal();
    }, opts);
  }

  // 12. Modal Generator Papan AI
  const aiOpenBtn = document.getElementById('btn-jeopardy-ai-open');
  const aiCloseBtn = document.getElementById('btn-jeopardy-ai-close');
  const aiCancelBtn = document.getElementById('btn-jeopardy-ai-cancel');
  const aiForm = document.getElementById('jeopardy-ai-form');
  const aiFaseSelect = document.getElementById('jeopardy-ai-fase');
  const aiTopicChips = document.getElementById('jeopardy-ai-topic-chips');

  if (aiOpenBtn) {
    aiOpenBtn.addEventListener('click', () => {
      openAiModal();
    }, opts);
  }
  if (aiCloseBtn) {
    aiCloseBtn.addEventListener('click', () => {
      closeAiModal();
    }, opts);
  }
  if (aiCancelBtn) {
    aiCancelBtn.addEventListener('click', () => {
      closeAiModal();
    }, opts);
  }
  if (aiFaseSelect) {
    aiFaseSelect.addEventListener('change', (e) => {
      const nextFase = e.target.value;
      const kelasInput = document.getElementById('jeopardy-ai-kelas');
      if (kelasInput && FASE_DEFAULT_JENJANG[nextFase]) {
        kelasInput.value = FASE_DEFAULT_JENJANG[nextFase];
      }
      if (aiTopicChips) {
        aiTopicChips.innerHTML = renderAiTopicChipsHtml(nextFase);
      }
    }, opts);
  }
  if (aiTopicChips) {
    aiTopicChips.addEventListener('click', (e) => {
      const chip = e.target?.closest?.('[data-ai-topic-chip="true"]');
      if (!chip) return;
      const topicVal = chip.getAttribute('data-topic') || '';
      const topikInput = document.getElementById('jeopardy-ai-topik');
      if (topikInput) {
        topikInput.value = topicVal;
        topikInput.focus();
      }
      try { sfx.playClick(); } catch (_) {}
    }, opts);
  }
  if (aiForm) {
    aiForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleAiGenerateSubmit();
    }, opts);
  }

  // 13. Modal Victory Podium (delegasi klik karena isi dirender ulang lewat renderVictoryPodium)
  const victoryModal = document.getElementById('jeopardy-victory-modal');
  if (victoryModal) {
    victoryModal.addEventListener('click', (e) => {
      if (e.target?.closest?.('#btn-jeopardy-copy-recap')) {
        copyFormativeRecap();
        return;
      }
      if (e.target?.closest?.('#btn-jeopardy-play-again')) {
        try { sfx.playClick(); } catch (_) {}
        resetBoardState({ preserveTeamCount: true });
        return;
      }
      if (e.target?.closest?.('#btn-jeopardy-victory-close')) {
        try { sfx.playClick(); } catch (_) {}
        victoryModal.classList.add('hidden');
      }
    }, opts);
  }

  // 14. Escape untuk menutup modal AI atau modal soal yang sudah selesai dibahas
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const aiModal = document.getElementById('jeopardy-ai-modal');
    if (aiModal && !aiModal.classList.contains('hidden')) {
      e.preventDefault();
      closeAiModal();
      return;
    }
    const qModal = document.getElementById('jeopardy-question-modal');
    if (qModal && !qModal.classList.contains('hidden') && gameState.activeTile?.resolved) {
      e.preventDefault();
      closeQuestionModal();
    }
  }, opts);
}

// ============================================================================
// RESET & PEMBARUAN UI PAPAN / PODIUM
// ============================================================================

function syncBoardSelectUI() {
  const faseSelect = document.getElementById('jeopardy-fase-select');
  if (faseSelect) faseSelect.value = gameState.fase;

  const boardSelect = document.getElementById('jeopardy-board-select');
  if (boardSelect) {
    boardSelect.innerHTML = buildBoardOptionsHtml(gameState.fase, gameState.boardId);
    boardSelect.value = gameState.boardId;
  }
}

function syncMysteryToggleUI() {
  const btn = document.getElementById('btn-jeopardy-mystery-toggle');
  if (!btn) return;
  const cls = gameState.mysteryEnabled ? MYSTERY_TOGGLE_ON_CLASS : MYSTERY_TOGGLE_OFF_CLASS;
  btn.setAttribute('aria-pressed', gameState.mysteryEnabled ? 'true' : 'false');
  btn.className = `px-2 py-1 rounded-xl text-xs font-black border transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap ${cls}`;
  btn.innerHTML = `<span>🎁 Kejutan: ${gameState.mysteryEnabled ? 'ON' : 'OFF'}</span>`;
}

function resetBoardState({ preserveTeamCount = true } = {}) {
  stopQuestionTimer();
  clearPendingTimeouts();
  cancelFxRafs();
  try { sfx.stopSpeech(); } catch (_) {}
  try { cleanupArcadeFx(document); } catch (_) {}

  const board = getCurrentBoard();
  gameState.fase = board.fase || gameState.fase;
  gameState.boardId = board.id;
  if (!preserveTeamCount) {
    gameState.teamCount = 2;
  }
  gameState.activeTeamIdx = 0;
  gameState.teams = createTeamStates();
  gameState.openedTiles = new Map();
  gameState.surprisesTriggered = 0;
  gameState.totalCorrect = 0;
  gameState.totalWrong = 0;
  gameState.activeTile = null;
  gameState.surprises = typeof assignMysterySurprises === 'function'
    ? (assignMysterySurprises(board, gameState.mysteryEnabled) || {})
    : {};

  document.getElementById('jeopardy-question-modal')?.classList.add('hidden');
  document.getElementById('jeopardy-victory-modal')?.classList.add('hidden');

  syncBoardSelectUI();
  syncMysteryToggleUI();
  refreshPodiumUI();
  refreshBoardUI();
}

function refreshPodiumUI() {
  const podiumBar = document.getElementById('jeopardy-podium-bar');
  if (!podiumBar) return;
  const teamGridCls = TEAM_GRID_COLS[gameState.teamCount] || TEAM_GRID_COLS[2];
  podiumBar.className = `grid gap-1.5 sm:gap-2 ${teamGridCls}`;
  podiumBar.innerHTML = renderPodiumCardsHtml();
}

function refreshBoardUI() {
  const board = getCurrentBoard();
  const totalTiles = getTotalTileCount(board);
  const remainingTiles = Math.max(0, totalTiles - gameState.openedTiles.size);

  const titleEl = document.getElementById('jeopardy-board-title');
  if (titleEl) {
    titleEl.textContent = `${(board.isAI || board.isAiGenerated) ? '✨ ' : '🎯 '}${board.title}`;
  }
  const subEl = document.getElementById('jeopardy-board-subtitle');
  if (subEl) {
    subEl.textContent = `— ${board.subtitle || FASE_LABELS[gameState.fase] || ''}`;
  }
  const progressEl = document.getElementById('jeopardy-progress-badge');
  if (progressEl) {
    progressEl.textContent = `📦 Sisa ${remainingTiles}/${totalTiles} Kotak`;
  }

  const gridEl = document.getElementById('jeopardy-board-grid');
  if (gridEl) {
    gridEl.innerHTML = renderBoardGridHtml(board);
  }
}

// ============================================================================
// READ-ALOUD SOAL (Web Speech API id-ID / en-US)
// ============================================================================

function speakCurrentQuestion() {
  const activeTile = gameState.activeTile;
  if (!activeTile || !activeTile.question?.q) return;
  const qText = activeTile.question.q;
  const lang = isEnglishCategory(activeTile.category) ? 'en-US' : 'id-ID';
  try {
    sfx.speakId(qText, { force: true, lang });
  } catch (_) {}
}

// ============================================================================
// MODAL SOAL, KARTU KEJUTAN, TIMER HEARTBEAT & MODE LEMPAR SOAL
// ============================================================================

function openTileModal(catIdx, qIdx, tileEl = null) {
  if (gameState.activeTile) return;

  const board = getCurrentBoard();
  const category = board?.categories?.[catIdx];
  const question = category?.questions?.[qIdx];
  if (!category || !question) return;

  const tileKey = `${catIdx}-${qIdx}`;
  if (gameState.openedTiles.has(tileKey)) return;

  // Efek suara balik kartu 3D & kelas animasi flip pada ubin yang disentuh
  try { sfx.playFlip(); } catch (_) {}
  if (tileEl && tileEl.classList) {
    tileEl.classList.add('arcade-tile-flip');
  }

  const rawSurprise = gameState.mysteryEnabled ? gameState.surprises[tileKey] : null;
  const surprise = rawSurprise && SURPRISE_CONFIG[rawSurprise] ? rawSurprise : null;
  const turnOwnerBeforeOpen = gameState.activeTeamIdx;

  gameState.activeTile = {
    catIdx,
    qIdx,
    tileKey,
    surprise,
    category,
    question,
    turnOwnerBeforeOpen,
    answeringTeamIdx: turnOwnerBeforeOpen,
    attemptedTeams: new Set(),
    eliminatedOpts: new Set(),
    resolved: false,
    awaitingStealDecision: false
  };

  if (surprise) {
    gameState.surprisesTriggered += 1;
  }

  const modal = document.getElementById('jeopardy-question-modal');
  const qCard = document.getElementById('jeopardy-q-card');
  const catBadge = document.getElementById('jeopardy-q-cat-badge');
  const ptsBadge = document.getElementById('jeopardy-q-points-badge');
  const speakBtn = document.getElementById('btn-jeopardy-speak');
  const surpriseBanner = document.getElementById('jeopardy-surprise-banner');
  const surpriseTitle = document.getElementById('jeopardy-surprise-title');
  const surpriseDesc = document.getElementById('jeopardy-surprise-desc');
  const bonusPanel = document.getElementById('jeopardy-bonus-panel');
  const questionPanel = document.getElementById('jeopardy-question-panel');
  const timerWrap = document.getElementById('jeopardy-q-timer-wrap');
  const timerTrack = document.getElementById('jeopardy-q-timer-bar-track');
  const closeBtn = document.getElementById('btn-jeopardy-close-q');
  const rootEl = document.getElementById('jeopardy-quiz-root');

  const theme = CATEGORY_THEMES[catIdx % CATEGORY_THEMES.length];
  if (catBadge) {
    catBadge.className = `text-xs sm:text-sm font-black px-3 py-1 rounded-full border ${theme.modalBadge}`;
    catBadge.textContent = `${category.icon || '📚'} ${category.title}`;
  }

  if (ptsBadge) {
    if (surprise === 'double') {
      ptsBadge.textContent = `${question.points * 2} POIN (×2)`;
    } else if (surprise === 'bonus') {
      ptsBadge.textContent = `+${BONUS_POINTS} BONUS`;
    } else if (surprise === 'bomb') {
      ptsBadge.textContent = `💣 +${BOMB_DEFUSE_POINTS} / −${BOMB_PENALTY_POINTS}`;
    } else {
      ptsBadge.textContent = `${question.points} POIN`;
    }
  }

  updateQuestionModalTeamBadge();

  // Animasi masuk kartu soal: spin 3D & kilau 0.45 dtk untuk kartu kejutan, pop untuk kotak normal
  if (qCard) {
    qCard.classList.remove('arcade-pop', 'arcade-tile-flip');
    qCard.classList.add(surprise ? 'arcade-tile-flip' : 'arcade-pop');
    scheduleTimeout(() => {
      qCard.classList.remove('arcade-tile-flip', 'arcade-pop');
    }, 480);
  }

  // Tampilkan banner kejutan dengan animasi spin & kilau dramatis 0.45 dtk
  if (surprise && surpriseBanner) {
    const cfg = SURPRISE_CONFIG[surprise];
    surpriseBanner.className = `rounded-2xl border-2 px-4 py-3 text-center space-y-0.5 arcade-tile-flip arcade-shine ${cfg.bannerClass}`;
    surpriseBanner.style.boxShadow = '0 0 28px rgba(251, 191, 36, 0.55)';
    if (surpriseTitle) surpriseTitle.textContent = cfg.title;
    if (surpriseDesc) surpriseDesc.textContent = cfg.desc;
    surpriseBanner.classList.remove('hidden');
    scheduleTimeout(() => {
      surpriseBanner.classList.remove('arcade-tile-flip');
    }, 480);

    try {
      runTrackedArcadeFx(() => {
        spawnBurst(tileEl || qCard, {
          kind: 'sparkles',
          count: 16,
          container: rootEl || document.body
        });
      });
    } catch (_) {}
  } else if (surpriseBanner) {
    surpriseBanner.classList.add('hidden');
    surpriseBanner.style.boxShadow = '';
  }

  // KASUS 1: Kartu Kejutan Instan BINTANG BONUS (+150 langsung ke tim aktif)
  if (surprise === 'bonus') {
    stopQuestionTimer();
    const activeTeam = gameState.teams[turnOwnerBeforeOpen];
    if (activeTeam) {
      activeTeam.score += BONUS_POINTS;
      activeTeam.bonusCount += 1;
    }
    gameState.openedTiles.set(tileKey, {
      solvedBy: turnOwnerBeforeOpen,
      kind: 'bonus',
      pointsAwarded: BONUS_POINTS
    });
    gameState.activeTile.resolved = true;

    try { sfx.playCombo(4); } catch (_) {}

    const bonusHeadline = document.getElementById('jeopardy-bonus-headline');
    const bonusSub = document.getElementById('jeopardy-bonus-subtext');
    if (bonusHeadline) {
      bonusHeadline.textContent = `+${BONUS_POINTS} POIN untuk ${activeTeam ? activeTeam.name : 'Tim Aktif'}!`;
    }
    if (bonusSub) {
      bonusSub.textContent = `${activeTeam ? activeTeam.icon : '🎁'} Bintang Bonus berhasil dibuka! Poin langsung masuk ke podium skor.`;
    }

    bonusPanel?.classList.remove('hidden');
    questionPanel?.classList.add('hidden');
    timerWrap?.classList.add('hidden');
    timerTrack?.classList.add('hidden');
    speakBtn?.classList.add('hidden');
    document.getElementById('jeopardy-steal-controls')?.classList.add('hidden');

    if (closeBtn) {
      closeBtn.textContent = '🎉 Lanjut Papan';
      closeBtn.classList.remove('hidden');
    }

    syncQuestionModalFooterVisibility();
    refreshPodiumUI();
    refreshBoardUI();
    modal?.classList.remove('hidden');

    try {
      const teamCardEl = document.getElementById(`jeopardy-team-card-${turnOwnerBeforeOpen}`);
      runTrackedArcadeFx(() => {
        spawnFloatText(teamCardEl || qCard, `+${BONUS_POINTS} BONUS!`, {
          tone: 'combo',
          container: rootEl || document.body
        });
      });
    } catch (_) {}
    return;
  }

  // KASUS 2: Soal Normal / Poin Ganda / Rebut Poin / Kotak Zonk (Bom)
  try {
    if (surprise) {
      sfx.playCombo(3);
    }
  } catch (_) {}

  bonusPanel?.classList.add('hidden');
  questionPanel?.classList.remove('hidden');
  timerWrap?.classList.remove('hidden');
  speakBtn?.classList.remove('hidden');

  if (surprise === 'bomb') {
    setQuestionMascot('wrong', 'kancil', 'Hati-hati Kotak Zonk! Jawab tepat untuk menjinakkan!');
  } else if (surprise) {
    setQuestionMascot('combo', 'star', 'Wah, Kartu Kejutan! Semangat diskusi tim!');
  } else {
    setQuestionMascot('idle', 'garuda', 'Ayo berdiskusi dan pilih jawaban terbaik!');
  }

  const qTextEl = document.getElementById('jeopardy-q-text');
  if (qTextEl) {
    qTextEl.textContent = question.q;
  }

  const feedbackEl = document.getElementById('jeopardy-q-feedback');
  if (feedbackEl) {
    feedbackEl.classList.add('hidden');
    feedbackEl.textContent = '';
  }

  document.getElementById('jeopardy-steal-controls')?.classList.add('hidden');
  document.getElementById('jeopardy-q-explanation-box')?.classList.add('hidden');

  if (closeBtn) {
    closeBtn.textContent = '✅ Tutup & Lanjut Papan';
    closeBtn.classList.add('hidden');
  }

  syncQuestionModalFooterVisibility();
  renderQuestionOptionsUI();
  startQuestionTimer();
  modal?.classList.remove('hidden');
}

function updateQuestionModalTeamBadge() {
  const badge = document.getElementById('jeopardy-q-active-team');
  if (!badge || !gameState.activeTile) return;
  const idx = gameState.activeTile.answeringTeamIdx;
  const team = gameState.teams[idx];
  const preset = TEAM_PRESETS[idx] || TEAM_PRESETS[0];
  if (!team) return;
  const isStealAttempt = gameState.activeTile.attemptedTeams.size > 0 && !gameState.activeTile.resolved;
  badge.className = `text-xs sm:text-sm font-black px-3 py-1 rounded-full border ${preset.pillModal}`;
  badge.textContent = isStealAttempt
    ? `🔄 Lempar Soal: ${team.icon} ${team.name}`
    : `Giliran: ${team.icon} ${team.name}`;
}

function renderQuestionOptionsUI() {
  const grid = document.getElementById('jeopardy-options-grid');
  const activeTile = gameState.activeTile;
  if (!grid || !activeTile) return;

  const opts = Array.isArray(activeTile.question.opts) ? activeTile.question.opts : [];
  const resolved = activeTile.resolved;
  const locked = resolved || activeTile.awaitingStealDecision;

  grid.innerHTML = opts.map((optText, idx) => {
    const letter = OPT_LETTERS[idx] || String(idx + 1);
    const isRight = isCorrectOption(optText, activeTile.question.answer);
    const isEliminated = activeTile.eliminatedOpts.has(idx);

    let btnCls = OPT_IDLE_CLASS;
    let letterCls = OPT_LETTER_IDLE;
    let disabledAttr = '';

    if (resolved && isRight) {
      btnCls = OPT_CORRECT_CLASS;
      letterCls = OPT_LETTER_CORRECT;
      disabledAttr = 'disabled';
    } else if (isEliminated) {
      btnCls = OPT_WRONG_CLASS;
      letterCls = OPT_LETTER_WRONG;
      disabledAttr = 'disabled';
    } else if (locked) {
      btnCls = OPT_LOCKED_CLASS;
      letterCls = OPT_LETTER_LOCKED;
      disabledAttr = 'disabled';
    }

    return `
      <button
        type="button"
        ${disabledAttr}
        data-jeopardy-opt="true"
        data-keyboard-handled="true"
        data-opt-idx="${idx}"
        aria-label="Pilihan ${letter}: ${escapeHtml(optText)}"
        style="min-height: 74px;"
        class="${btnCls}"
      >
        <span class="${letterCls}">${letter}</span>
        <span class="text-base sm:text-lg lg:text-xl font-black leading-snug break-words flex-1">
          ${escapeHtml(optText)}
        </span>
      </button>
    `;
  }).join('');
}

function startQuestionTimer() {
  stopQuestionTimer();

  const timerText = document.getElementById('jeopardy-q-timer-text');
  const timerWrap = document.getElementById('jeopardy-q-timer-wrap');
  const timerTrack = document.getElementById('jeopardy-q-timer-bar-track');

  if (gameState.timerDuration <= 0) {
    if (timerText) {
      timerText.textContent = 'Tanpa Timer';
      timerText.className = 'text-sm sm:text-base font-black text-slate-300';
    }
    if (timerWrap) {
      timerWrap.className = 'flex items-center gap-1.5 px-3 py-1 rounded-2xl bg-slate-950 border border-slate-700';
    }
    timerTrack?.classList.add('hidden');
    return;
  }

  timerTrack?.classList.remove('hidden');
  questionTimeRemaining = gameState.timerDuration;
  updateQuestionTimerDisplay();

  questionTimerInterval = setInterval(() => {
    if (!gameState.activeTile || gameState.activeTile.resolved || gameState.activeTile.awaitingStealDecision) {
      stopQuestionTimer();
      return;
    }
    questionTimeRemaining = Math.max(0, questionTimeRemaining - 1);
    updateQuestionTimerDisplay();

    // Dramatic countdown heartbeat selama 5 detik terakhir
    if (questionTimeRemaining > 0 && questionTimeRemaining <= 5) {
      try { sfx.playTick(true); } catch (_) {}
    }

    if (questionTimeRemaining <= 0) {
      stopQuestionTimer();
      handleQuestionTimeout();
    }
  }, 1000);
}

function updateQuestionTimerDisplay() {
  const timerText = document.getElementById('jeopardy-q-timer-text');
  const timerWrap = document.getElementById('jeopardy-q-timer-wrap');
  const timerBar = document.getElementById('jeopardy-q-timer-bar');
  const isUrgent = questionTimeRemaining > 0 && questionTimeRemaining <= 5;

  if (timerText) {
    timerText.textContent = `${questionTimeRemaining} dtk`;
    timerText.className = isUrgent
      ? 'arcade-display text-lg sm:text-2xl font-black tabular-nums text-rose-400'
      : 'arcade-display text-lg sm:text-2xl font-black tabular-nums text-amber-300';
  }
  if (timerWrap) {
    timerWrap.className = isUrgent
      ? 'arcade-heartbeat flex items-center gap-1.5 px-3 py-1 rounded-2xl bg-rose-950/85 border-2 border-rose-400 shadow-lg'
      : 'flex items-center gap-1.5 px-3 py-1 rounded-2xl bg-slate-950 border border-slate-700';
  }
  if (timerBar && gameState.timerDuration > 0) {
    const pct = Math.max(0, Math.min(100, (questionTimeRemaining / gameState.timerDuration) * 100));
    timerBar.style.width = `${pct.toFixed(1)}%`;
  }
}

function findNextUntriedTeamIdx(activeTile) {
  for (let offset = 1; offset < gameState.teamCount; offset++) {
    const candIdx = (activeTile.answeringTeamIdx + offset) % gameState.teamCount;
    if (!activeTile.attemptedTeams.has(candIdx)) {
      return candIdx;
    }
  }
  return -1;
}

function showStealOrRevealControls(activeTile) {
  const controls = document.getElementById('jeopardy-steal-controls');
  const stealBtn = document.getElementById('btn-jeopardy-steal-pass');
  if (!controls) return;

  controls.classList.remove('hidden');

  if (stealBtn) {
    const nextIdx = findNextUntriedTeamIdx(activeTile);
    if (nextIdx !== -1) {
      const nextTeam = gameState.teams[nextIdx];
      const isBomb = activeTile.surprise === 'bomb';
      stealBtn.disabled = false;
      stealBtn.className = isBomb
        ? 'arcade-btn arcade-btn-orange w-full text-xs sm:text-sm flex-col gap-0.5 py-2'
        : 'arcade-btn arcade-btn-violet w-full text-sm sm:text-base';
      stealBtn.innerHTML = isBomb
        ? `<span>🔄 Lempar ke ${escapeHtml(nextTeam.name)} (${nextTeam.icon})</span> <span style="font-size: 0.72rem;" class="font-black text-amber-100">💣 Hati-hati −${BOMB_PENALTY_POINTS} jika salah!</span>`
        : `<span>🔄 Lempar ke ${escapeHtml(nextTeam.name)} (${nextTeam.icon})</span>`;
    } else {
      stealBtn.disabled = true;
      stealBtn.className = 'w-full py-3 px-4 rounded-2xl bg-slate-800 text-slate-500 font-bold text-sm sm:text-base border border-slate-700 cursor-not-allowed flex items-center justify-center gap-2';
      stealBtn.innerHTML = '<span>Semua Tim Sudah Mencoba</span>';
    }
  }

  syncQuestionModalFooterVisibility();
}

function showQuestionFeedback(text, tone) {
  const el = document.getElementById('jeopardy-q-feedback');
  if (!el) return;
  const toneCls = tone === 'emerald'
    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
    : (tone === 'amber'
      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
      : 'bg-rose-500/20 border-rose-400/60 text-rose-200');
  el.className = `rounded-2xl border px-4 py-2.5 text-center text-sm sm:text-base font-black arcade-pop ${toneCls}`;
  el.textContent = text;
  el.classList.remove('hidden');
}

function showExplanationAndClose(activeTile) {
  const box = document.getElementById('jeopardy-q-explanation-box');
  const expEl = document.getElementById('jeopardy-q-explanation');
  const ansChip = document.getElementById('jeopardy-q-correct-answer-chip');
  const closeBtn = document.getElementById('btn-jeopardy-close-q');

  if (expEl) {
    expEl.textContent = activeTile.question.explanation || 'Bahas alasan jawaban yang tepat bersama murid.';
  }
  if (ansChip) {
    ansChip.textContent = `Jawaban Benar: ${activeTile.question.answer}`;
  }
  box?.classList.remove('hidden');
  document.getElementById('jeopardy-steal-controls')?.classList.add('hidden');

  if (closeBtn) {
    closeBtn.textContent = '✅ Tutup & Lanjut Papan';
    closeBtn.classList.remove('hidden');
  }

  syncQuestionModalFooterVisibility();
}

function findHighestScoringRival(excludeIdx) {
  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < gameState.teamCount; i++) {
    if (i === excludeIdx) continue;
    const sc = gameState.teams[i].score;
    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function handleOptionAnswer(optIdx, optBtn = null) {
  const activeTile = gameState.activeTile;
  if (!activeTile || activeTile.resolved || activeTile.awaitingStealDecision) return;
  if (activeTile.eliminatedOpts.has(optIdx)) return;

  const chosenText = activeTile.question.opts?.[optIdx];
  if (typeof chosenText !== 'string') return;

  stopQuestionTimer();
  document.getElementById('jeopardy-q-timer-wrap')?.classList.remove('arcade-heartbeat');

  const teamIdx = activeTile.answeringTeamIdx;
  const team = gameState.teams[teamIdx];
  const isRight = isCorrectOption(chosenText, activeTile.question.answer);
  const rootEl = document.getElementById('jeopardy-quiz-root');

  if (isRight) {
    activeTile.resolved = true;
    gameState.totalCorrect += 1;

    let awarded = Number(activeTile.question.points) || 100;
    let feedbackMsg = `🎉 BENAR! ${team.name} meraih +${awarded} poin!`;

    if (activeTile.surprise === 'double') {
      awarded = (Number(activeTile.question.points) || 100) * 2;
      feedbackMsg = `🌟 POIN GANDA ×2! ${team.name} meraih +${awarded} poin!`;
    } else if (activeTile.surprise === 'steal') {
      const basePts = Number(activeTile.question.points) || 100;
      const rivalIdx = findHighestScoringRival(teamIdx);
      let stolen = 0;
      let rivalName = '';
      if (rivalIdx !== -1) {
        const rival = gameState.teams[rivalIdx];
        const prevRivalScore = rival.score;
        rival.score = Math.max(0, prevRivalScore - STEAL_POINTS);
        stolen = prevRivalScore - rival.score;
        rivalName = rival.name;
      }
      awarded = basePts + stolen;
      if (stolen > 0) {
        team.stealCount += 1;
        feedbackMsg = `🔄 REBUT POIN! ${team.name} meraih +${basePts} poin & merebut ${stolen} poin dari ${rivalName}!`;
      } else {
        feedbackMsg = `🔄 BENAR! ${team.name} meraih +${basePts} poin (skor lawan masih 0 untuk direbut).`;
      }
    } else if (activeTile.surprise === 'bomb') {
      awarded = BOMB_DEFUSE_POINTS;
      feedbackMsg = `💣 BOM BERHASIL DIJINAKKAN! ${team.name} meraih +${BOMB_DEFUSE_POINTS} poin!`;
    }

    team.score += awarded;
    team.correctCount += 1;
    team.streak += 1;
    if (team.streak > team.bestStreak) {
      team.bestStreak = team.streak;
    }

    gameState.openedTiles.set(activeTile.tileKey, {
      solvedBy: teamIdx,
      kind: activeTile.surprise || 'normal',
      pointsAwarded: awarded
    });

    try {
      if (activeTile.surprise || team.streak >= 2) {
        sfx.playCombo(Math.max(3, team.streak + 1));
      } else {
        sfx.playCorrect();
      }
    } catch (_) {}

    setQuestionMascot(
      team.streak >= 2 || activeTile.surprise ? 'combo' : 'correct',
      team.streak >= 2 ? 'star' : 'garuda',
      team.streak >= 2 ? `Kombo ${team.streak}×! Luar biasa, ${team.name}!` : `Mantap, ${team.name}! Jawaban tepat!`
    );

    try {
      const anchor = optBtn || document.getElementById('jeopardy-q-card');
      runTrackedArcadeFx(() => {
        spawnBurst(anchor, {
          kind: activeTile.surprise ? 'confetti' : 'stars',
          count: 14,
          container: rootEl || document.body
        });
        spawnFloatText(anchor, `+${awarded} POIN!`, {
          tone: activeTile.surprise || team.streak >= 2 ? 'combo' : 'good',
          container: rootEl || document.body
        });
      });
    } catch (_) {}

    renderQuestionOptionsUI();
    showQuestionFeedback(feedbackMsg, 'emerald');
    showExplanationAndClose(activeTile);
    refreshPodiumUI();
    refreshBoardUI();
  } else {
    activeTile.eliminatedOpts.add(optIdx);
    activeTile.attemptedTeams.add(teamIdx);
    activeTile.awaitingStealDecision = true;

    gameState.totalWrong += 1;
    team.wrongCount += 1;
    team.streak = 0;

    let wrongMsg = `❌ Belum tepat, ${team.name}! Guru dapat melempar soal ke tim lain atau membuka pembahasan.`;

    if (activeTile.surprise === 'bomb') {
      const prevScore = team.score;
      team.score = Math.max(0, prevScore - BOMB_PENALTY_POINTS);
      const lost = prevScore - team.score;
      wrongMsg = `💥 KOTAK ZONK MELEDAK! ${team.name} kehilangan ${lost} poin. Lempar ke tim lain atau buka pembahasan!`;
    }

    try { sfx.playWrong(); } catch (_) {}

    setQuestionMascot(
      'wrong',
      'kancil',
      activeTile.surprise === 'bomb'
        ? 'Ups, Kotak Zonk meledak! Tetap semangat ya!'
        : 'Belum tepat, ayo coba lagi atau lempar ke tim lain!'
    );

    if (activeTile.surprise === 'bomb') {
      try {
        runTrackedArcadeFx(() => {
          spawnFloatText(optBtn || document.getElementById('jeopardy-q-card'), `−${BOMB_PENALTY_POINTS} POIN`, {
            tone: 'oops',
            container: rootEl || document.body
          });
        });
      } catch (_) {}
    }

    renderQuestionOptionsUI();
    showQuestionFeedback(wrongMsg, 'rose');
    showStealOrRevealControls(activeTile);
    refreshPodiumUI();
  }
}

function handleQuestionTimeout() {
  const activeTile = gameState.activeTile;
  if (!activeTile || activeTile.resolved) return;

  document.getElementById('jeopardy-q-timer-wrap')?.classList.remove('arcade-heartbeat');

  const teamIdx = activeTile.answeringTeamIdx;
  const team = gameState.teams[teamIdx];
  activeTile.attemptedTeams.add(teamIdx);
  activeTile.awaitingStealDecision = true;

  gameState.totalWrong += 1;
  team.wrongCount += 1;
  team.streak = 0;

  let msg = `⏰ Waktu habis untuk ${team.name}! Lempar ke tim lain atau buka pembahasan guru.`;
  if (activeTile.surprise === 'bomb') {
    const prevScore = team.score;
    team.score = Math.max(0, prevScore - BOMB_PENALTY_POINTS);
    const lost = prevScore - team.score;
    msg = `⏰💥 Waktu habis pada Kotak Zonk! ${team.name} kehilangan ${lost} poin.`;
  }

  try { sfx.playWrong(); } catch (_) {}

  setQuestionMascot('wrong', 'kancil', 'Waktu habis! Guru bisa melempar soal atau membahasnya.');
  renderQuestionOptionsUI();
  showQuestionFeedback(msg, 'amber');
  showStealOrRevealControls(activeTile);
  refreshPodiumUI();
}

function handleStealPass() {
  const activeTile = gameState.activeTile;
  if (!activeTile || activeTile.resolved) return;

  const nextIdx = findNextUntriedTeamIdx(activeTile);
  if (nextIdx === -1) return;

  activeTile.answeringTeamIdx = nextIdx;
  activeTile.awaitingStealDecision = false;
  gameState.activeTeamIdx = nextIdx;

  const nextTeam = gameState.teams[nextIdx];
  try { sfx.playClick(); } catch (_) {}

  document.getElementById('jeopardy-steal-controls')?.classList.add('hidden');
  syncQuestionModalFooterVisibility();
  updateQuestionModalTeamBadge();
  renderQuestionOptionsUI();
  setQuestionMascot(
    'idle',
    'astro',
    activeTile.surprise === 'bomb'
      ? `Hati-hati ${nextTeam.name}, ini Kotak Zonk (−${BOMB_PENALTY_POINTS} jika salah)!`
      : `Kesempatan emas untuk ${nextTeam.name}!`
  );
  showQuestionFeedback(`🔄 Kesempatan Lempar Soal untuk ${nextTeam.icon} ${nextTeam.name}! Silakan pilih jawaban.`, 'amber');
  refreshPodiumUI();
  startQuestionTimer();
}

function handleRevealAnswer() {
  const activeTile = gameState.activeTile;
  if (!activeTile || activeTile.resolved) return;

  stopQuestionTimer();
  document.getElementById('jeopardy-q-timer-wrap')?.classList.remove('arcade-heartbeat');
  activeTile.resolved = true;
  activeTile.awaitingStealDecision = false;

  gameState.openedTiles.set(activeTile.tileKey, {
    solvedBy: null,
    kind: 'revealed',
    pointsAwarded: 0
  });

  try { sfx.playClick(); } catch (_) {}

  setQuestionMascot('idle', 'kancil', 'Mari kita simak pembahasan bersama guru!');
  renderQuestionOptionsUI();
  showQuestionFeedback(`📖 Jawaban dibuka: "${activeTile.question.answer}" — Mari kita bahas bersama murid!`, 'amber');
  showExplanationAndClose(activeTile);
  refreshBoardUI();
}

function closeQuestionModal() {
  stopQuestionTimer();
  try { sfx.stopSpeech(); } catch (_) {}

  const activeTile = gameState.activeTile;
  document.getElementById('jeopardy-question-modal')?.classList.add('hidden');

  if (activeTile) {
    gameState.activeTeamIdx = (activeTile.turnOwnerBeforeOpen + 1) % gameState.teamCount;
    gameState.activeTile = null;
  }

  try { sfx.playClick(); } catch (_) {}

  refreshPodiumUI();
  refreshBoardUI();

  // Buka Podium Juara otomatis jika seluruh 16 kotak sudah selesai
  const totalTiles = getTotalTileCount(getCurrentBoard());
  if (gameState.openedTiles.size >= totalTiles) {
    openVictoryModal();
  }
}

// ============================================================================
// GENERATOR PAPAN AI (POST /api/games/jeopardy/generate + localStorage)
// ============================================================================

function openAiModal() {
  try { sfx.playClick(); } catch (_) {}

  const modal = document.getElementById('jeopardy-ai-modal');
  const faseSelect = document.getElementById('jeopardy-ai-fase');
  const kelasInput = document.getElementById('jeopardy-ai-kelas');
  const chipsEl = document.getElementById('jeopardy-ai-topic-chips');

  if (faseSelect) faseSelect.value = gameState.fase;
  if (kelasInput && FASE_DEFAULT_JENJANG[gameState.fase]) {
    kelasInput.value = FASE_DEFAULT_JENJANG[gameState.fase];
  }
  if (chipsEl) {
    chipsEl.innerHTML = renderAiTopicChipsHtml(gameState.fase);
  }

  setAiErrorMessage('');
  setAiLoadingUI(false);
  modal?.classList.remove('hidden');
  document.getElementById('jeopardy-ai-topik')?.focus();
}

function closeAiModal() {
  if (aiRequestAbortController) {
    aiRequestAbortController.abort();
    aiRequestAbortController = null;
  }
  gameState.isGeneratingAi = false;
  setAiLoadingUI(false);
  try { sfx.playClick(); } catch (_) {}
  document.getElementById('jeopardy-ai-modal')?.classList.add('hidden');
}

function setAiErrorMessage(msg) {
  const errEl = document.getElementById('jeopardy-ai-error');
  if (!errEl) return;
  if (!msg) {
    errEl.textContent = '';
    errEl.classList.add('hidden');
  } else {
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  }
}

function setAiLoadingUI(loading) {
  const loadingEl = document.getElementById('jeopardy-ai-loading');
  const submitBtn = document.getElementById('btn-jeopardy-ai-submit');
  if (loadingEl) {
    loadingEl.classList.toggle('hidden', !loading);
  }
  if (submitBtn) {
    submitBtn.disabled = loading;
    submitBtn.innerHTML = loading
      ? '<i class="fas fa-circle-notch fa-spin"></i> <span>Menyusun 16 Soal...</span>'
      : '<span>✨ Buat 16 Soal Sekarang</span>';
  }
}

async function handleAiGenerateSubmit() {
  if (gameState.isGeneratingAi) return;

  const mapel = String(document.getElementById('jeopardy-ai-mapel')?.value || 'IPAS').trim();
  const fase = String(document.getElementById('jeopardy-ai-fase')?.value || gameState.fase).trim();
  const jenjangKelas = String(document.getElementById('jeopardy-ai-kelas')?.value || FASE_DEFAULT_JENJANG[fase] || '').trim();
  const rawDifficulty = String(document.getElementById('jeopardy-ai-difficulty')?.value || 'standar').trim().toLowerCase();
  const difficulty = rawDifficulty === 'hots' ? 'hots' : 'standar';
  const topik = String(document.getElementById('jeopardy-ai-topik')?.value || '').trim();
  const instructions = String(document.getElementById('jeopardy-ai-instructions')?.value || '').trim();

  if (!topik) {
    setAiErrorMessage('Mohon isi Topik Materi Utama terlebih dahulu sebelum membuat papan AI.');
    try { sfx.playWrong(); } catch (_) {}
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
    const response = await api('/games/jeopardy/generate', {
      method: 'POST',
      body: {
        mataPelajaran: mapel,
        topik,
        fase,
        jenjangKelas,
        difficulty,
        instructions
      },
      signal: aiRequestAbortController.signal
    });

    const rawBoard = response?.data?.board || response?.board;
    const normalized = typeof normalizeJeopardyBoard === 'function'
      ? normalizeJeopardyBoard(rawBoard, {
        id: `ai-${Date.now()}`,
        fase,
        title: `${mapel}: ${topik}`,
        subtitle: `Papan AI (${difficulty === 'hots' ? 'HOTS' : 'Standar'}) • ${jenjangKelas || FASE_LABELS[fase] || fase}`,
        isAI: true,
        difficulty
      })
      : null;

    if (!normalized) {
      throw new Error('Format papan dari AI belum lengkap (harus 4 kategori × 4 soal). Silakan coba buat ulang.');
    }

    const aiBoard = {
      ...normalized,
      id: normalized.id && !gameState.customBoards.some((b) => b.id === normalized.id)
        ? normalized.id
        : `ai-${Date.now()}`,
      fase: ['fase-a', 'fase-b', 'fase-c'].includes(normalized.fase) ? normalized.fase : fase,
      difficulty,
      isAI: true,
      isAiGenerated: true
    };

    // Simpan hingga 5 papan AI terbaru di state & localStorage
    gameState.customBoards = [
      aiBoard,
      ...gameState.customBoards.filter((b) => b.id !== aiBoard.id)
    ].slice(0, MAX_SAVED_AI_BOARDS);
    saveAiBoardsToStorage(gameState.customBoards);

    gameState.fase = aiBoard.fase;
    gameState.boardId = aiBoard.id;

    gameState.isGeneratingAi = false;
    aiRequestAbortController = null;
    setAiLoadingUI(false);

    document.getElementById('jeopardy-ai-modal')?.classList.add('hidden');
    try { sfx.playCombo(5); } catch (_) {}
    syncBoardSelectUI();
    resetBoardState({ preserveTeamCount: true });
  } catch (err) {
    if (err?.name === 'AbortError') return;
    gameState.isGeneratingAi = false;
    aiRequestAbortController = null;
    setAiLoadingUI(false);
    try { sfx.playWrong(); } catch (_) {}
    const friendlyMsg = err?.message || 'Gagal membuat papan AI. Periksa koneksi internet atau coba beberapa saat lagi.';
    setAiErrorMessage(friendlyMsg);
  }
}

// ============================================================================
// PODIUM JUARA TV 3-TANGGA & SALIN REKAP FORMATIF 1-KLIK
// ============================================================================

function getRankedTeams() {
  const active = getActiveTeams().map((team, idx) => ({
    ...team,
    teamIdx: idx,
    preset: TEAM_PRESETS[idx] || TEAM_PRESETS[0]
  }));
  active.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.correctCount - a.correctCount;
  });

  // Hitung peringkat dengan dukungan seri
  let currentRank = 1;
  return active.map((entry, pos) => {
    if (pos > 0 && entry.score < active[pos - 1].score) {
      currentRank = pos + 1;
    }
    return { ...entry, rank: currentRank };
  });
}

function getRankMedal(rank) {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return '🏅';
}

function openVictoryModal() {
  stopQuestionTimer();
  try { sfx.stopSpeech(); } catch (_) {}
  try { sfx.playCrowdCheer(); } catch (_) {}
  try { sfx.playVictory(); } catch (_) {}
  try { runTrackedArcadeFx(() => launchConfetti()); } catch (_) {}

  const board = getCurrentBoard();
  const ranked = getRankedTeams();
  const topScore = ranked[0]?.score ?? 0;
  const topWinners = ranked.filter((t) => t.score === topScore);
  const totalTiles = getTotalTileCount(board);
  const classAcc = computeAccuracy(gameState.totalCorrect, gameState.totalWrong);

  let titleText = 'PODIUM JUARA KOTAK MISTERI!';
  if (topScore === 0 && gameState.openedTiles.size === 0) {
    titleText = 'REKAP PAPAN KOTAK MISTERI';
  } else if (topWinners.length > 1) {
    titleText = `🤝 JUARA BERSAMA: ${topWinners.map((w) => w.name.toUpperCase()).join(' & ')}!`;
  } else if (topWinners[0]) {
    titleText = `🏆 ${topWinners[0].name.toUpperCase()} JUARA!`;
  }

  const subtitleText = `Papan: ${board.title} (${FASE_LABELS[gameState.fase] || gameState.fase}) — Semangat belajar seluruh murid luar biasa!`;

  // Podium TV 3-tangga (2nd perak kiri, 1st emas bermahkota tengah, 3rd perunggu kanan)
  const podiumEntries = ranked.slice(0, 3).map((entry, slotPos) => ({
    rank: slotPos + 1,
    name: entry.name,
    score: `${entry.score} poin`,
    color: entry.preset.hexColor,
    emoji: entry.icon
  }));

  // Lencana Harapan untuk peringkat ke-4 (bila bermain 4 tim)
  const fourth = ranked[3] || null;
  const fourthHtml = fourth
    ? `
      <div class="mb-3 px-4 py-2.5 rounded-2xl bg-indigo-50 border-2 border-indigo-200 flex items-center justify-between gap-3 text-left">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="text-2xl leading-none shrink-0">🏅</span>
          <div class="min-w-0">
            <div class="text-xs font-black uppercase tracking-wider text-indigo-700">Juara Harapan (Peringkat 4)</div>
            <div class="text-sm sm:text-base font-black text-slate-900 truncate">${fourth.icon} ${escapeHtml(fourth.name)}</div>
          </div>
        </div>
        <span class="arcade-pill bg-indigo-600 text-white font-black shrink-0">${fourth.score} poin</span>
      </div>
    `
    : '';

  // Rincian akurasi tiap tim
  const teamBreakdownHtml = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3 text-left">
      ${ranked.map((entry) => {
        const medal = getRankMedal(entry.rank);
        const acc = computeAccuracy(entry.correctCount, entry.wrongCount);
        return `
          <div class="px-3 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 shadow-sm">
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-black text-slate-900 truncate">
                ${medal} ${entry.icon} ${escapeHtml(entry.name)}
              </div>
              <div class="text-xs font-semibold text-slate-600">
                Benar ${entry.correctCount} • Salah ${entry.wrongCount} • Akurasi ${acc}%${entry.bestStreak >= 2 ? ` • Kombo ${entry.bestStreak}×` : ''}
              </div>
            </div>
            <span class="arcade-display text-base sm:text-lg font-black text-amber-700 tabular-nums shrink-0">${entry.score}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;

  // Ringkasan statistik kelas
  const statsHtml = `
    ${fourthHtml}
    ${teamBreakdownHtml}
    <div class="grid grid-cols-3 gap-2 text-center">
      <div class="p-2.5 rounded-2xl bg-white border-2 border-indigo-200 shadow-sm">
        <div class="text-xs font-extrabold text-indigo-700">KOTAK DIBUKA</div>
        <div class="arcade-display text-xl sm:text-2xl font-black text-slate-900 tabular-nums mt-0.5">${gameState.openedTiles.size}/${totalTiles}</div>
      </div>
      <div class="p-2.5 rounded-2xl bg-white border-2 border-emerald-200 shadow-sm">
        <div class="text-xs font-extrabold text-emerald-700">AKURASI KELAS</div>
        <div class="arcade-display text-xl sm:text-2xl font-black text-slate-900 tabular-nums mt-0.5">${classAcc}%</div>
      </div>
      <div class="p-2.5 rounded-2xl bg-white border-2 border-amber-200 shadow-sm">
        <div class="text-xs font-extrabold text-amber-700">KARTU KEJUTAN</div>
        <div class="arcade-display text-xl sm:text-2xl font-black text-slate-900 tabular-nums mt-0.5">${gameState.surprisesTriggered}</div>
      </div>
    </div>
  `;

  const victoryBody = document.getElementById('jeopardy-victory-body');
  if (victoryBody) {
    victoryBody.innerHTML = renderVictoryPodium({
      title: titleText,
      subtitle: subtitleText,
      podium: podiumEntries,
      statsHtml,
      primaryBtnId: 'btn-jeopardy-play-again',
      primaryLabel: '🔄 Mainkan Papan Baru',
      secondaryBtnId: 'btn-jeopardy-victory-close',
      secondaryLabel: 'Kembali ke Papan',
      copyBtnId: 'btn-jeopardy-copy-recap',
      copyLabel: '📋 Salin Rekap Nilai Formatif'
    });
    const heading = victoryBody.querySelector('h2');
    if (heading) heading.id = 'jeopardy-victory-title';
  }

  document.getElementById('jeopardy-victory-modal')?.classList.remove('hidden');
}

function buildFormativeRecapText() {
  const board = getCurrentBoard();
  const totalTiles = getTotalTileCount(board);
  const ranked = getRankedTeams();
  const classAcc = computeAccuracy(gameState.totalCorrect, gameState.totalWrong);
  const dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const rankingLines = ranked.map((entry) => {
    const medal = getRankMedal(entry.rank);
    const acc = computeAccuracy(entry.correctCount, entry.wrongCount);
    return `${medal} Peringkat ${entry.rank}: ${entry.icon} ${entry.name} — ${entry.score} Poin (Benar ${entry.correctCount}, Salah ${entry.wrongCount}, Akurasi ${acc}%)`;
  }).join('\n');

  const categoriesLine = (board.categories || []).map((c) => `${c.icon || '📚'} ${c.title}`).join(' | ');
  const orgName = (typeof window !== 'undefined' && window.state?.settings?.nama_kkg)
    ? window.state.settings.nama_kkg
    : 'Portal KKG';

  return [
    '🏆 REKAP FORMATIF: KOTAK MISTERI CERDAS CERMAT (JEOPARDY)',
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    `📅 Tanggal: ${dateStr}`,
    `🎓 Jenjang: ${FASE_LABELS[gameState.fase] || gameState.fase}`,
    `🎯 Papan: ${board.title}${(board.isAI || board.isAiGenerated) ? ' (Dibuat dengan AI)' : ''}`,
    `📚 Kategori: ${categoriesLine}`,
    `📦 Progres Murid: ${gameState.openedTiles.size}/${totalTiles} kotak dibuka | Akurasi Kelas: ${classAcc}% | Kartu Kejutan: ${gameState.surprisesTriggered}`,
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    rankingLines,
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    'Catatan: Seluruh murid telah berpartisipasi aktif dalam diskusi cerdas cermat kelas.',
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
  const btn = document.getElementById('btn-jeopardy-copy-recap');
  if (btn) {
    btn.innerHTML = '✅ Rekap Nilai Berhasil Disalin!';
    scheduleTimeout(() => {
      const currentBtn = document.getElementById('btn-jeopardy-copy-recap');
      if (currentBtn) {
        currentBtn.innerHTML = '📋 Salin Rekap Nilai Formatif';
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
