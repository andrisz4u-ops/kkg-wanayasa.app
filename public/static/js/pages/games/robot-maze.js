/**
 * robot-maze.js — Game #4: Robot Labirin — Koding Unplugged SD (72" IFP)
 * Permainan berpikir komputasional & algoritma Kurikulum Merdeka 2025
 * (Koding & Kecerdasan Artifisial SD — Fase A, B, C) untuk Interactive Flat Panel 72":
 * 1. Tiga Dunia Bioma Ekspedisi Nusantara: Taman Nusantara (Fase A), Pulau Sungai (Fase B), Taman Sci-Fi Garuda (Fase C).
 * 2. Mode Kolaborasi Kelas (grid adaptif 720p/1080p + blok Scratch-Jr 3D + Loop-Hug + Step Debug).
 * 3. Mode Duel 2 Tim anti-clipping (split-screen Tim Merah vs Tim Biru simultan, multi-touch pointerdown).
 * 4. Robot Garuda animasi SVG ekspresif (mata berkedip, lampu sorot arah, jetpack lompat, balon ucapan live).
 * 5. Tantangan Acak BFS tak terbatas + Baca Soal/Feedback ramah Fase A + Podium Kemenangan + Rekap Nilai Guru.
 */

import { sfx, launchConfetti } from './audio.js';
import {
  renderVictoryPodium,
  spawnBurst,
  spawnFloatText,
  cleanupArcadeFx
} from './arcade-fx.js';
import {
  ROBOT_COMMANDS,
  ROBOT_LEVELS,
  getRobotLevelsByFase,
  getRobotLevel,
  expandRobotCommands,
  simulateRobotProgram,
  generateRandomRobotLevel
} from './robot-levels.js';

// ============================================================================
// KONFIGURASI STATIS & 3 DUNIA BIOMA NUSANTARA (Zero arbitrary Tailwind [...])
// ============================================================================

const STEP_DURATION_MS = 360;
const VICTORY_DELAY_MS = 280;
const DUEL_WIN_POINTS = 100;
const DUEL_EFFICIENCY_BONUS = 30;

const FASE_LABELS = {
  'fase-a': 'Fase A (Kelas 1–2 SD)',
  'fase-b': 'Fase B (Kelas 3–4 SD)',
  'fase-c': 'Fase C (Kelas 5–6 SD)'
};

const FASE_ORDER = ['fase-a', 'fase-b', 'fase-c'];

const DIR_ANGLES = {
  N: 0,
  E: 90,
  S: 180,
  W: 270
};

const DIR_LABELS = {
  N: 'Atas (↑)',
  E: 'Kanan (→)',
  S: 'Bawah (↓)',
  W: 'Kiri (←)'
};

const GRID_COLS_CLASSES = {
  5: 'grid-cols-5',
  6: 'grid-cols-6',
  7: 'grid-cols-7'
};

const PRIMITIVE_CMD_SET = new Set(['FWD', 'LEFT', 'RIGHT', 'JUMP']);

const BIOME_THEMES = {
  'fase-a': {
    id: 'fase-a',
    icon: '🌿',
    name: 'Taman Nusantara',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    stageStyle:
      'background: radial-gradient(circle at 12% 10%, rgba(254, 240, 138, 0.58), transparent 36%), radial-gradient(circle at 88% 18%, rgba(167, 243, 208, 0.45), transparent 34%), linear-gradient(180deg, #dcfce7 0%, #fffdf7 48%, #d1fae5 100%);',
    boardStyle:
      'background: linear-gradient(145deg, #15803d, #166534); border-color: #86efac; box-shadow: inset 0 2px 6px rgba(0,0,0,0.22), 0 8px 20px rgba(21,128,61,0.22);',
    pathStyle:
      'background: linear-gradient(180deg, #fefce8 0%, #ecfccb 100%); border-color: #bef264;',
    startStyle:
      'background: linear-gradient(180deg, #d1fae5 0%, #a7f3d0 100%); border-color: #34d399;',
    rockStyle:
      'background: linear-gradient(180deg, #dcfce7 0%, #bbf7d0 100%); border-color: #4ade80;',
    waterStyle:
      'background: linear-gradient(180deg, #38bdf8 0%, #0284c7 100%); border-color: #7dd3fc;',
    starStyle:
      'background: linear-gradient(180deg, #fef9c3 0%, #fde68a 100%); border-color: #f59e0b;',
    goalStyle:
      'background: linear-gradient(180deg, #d1fae5 0%, #6ee7b7 100%); border-color: #10b981;',
    rockPrimary: '#78716c',
    rockShade: '#57534e',
    rockMoss: '#22c55e',
    waterDeep: '#0284c7',
    waterWave: '#bae6fd',
    starCore: '#facc15',
    starEdge: '#b45309',
    flagPrimary: '#ef4444',
    flagSecondary: '#ffffff'
  },
  'fase-b': {
    id: 'fase-b',
    icon: '🏝️',
    name: 'Pulau Sungai',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    stageStyle:
      'background: radial-gradient(circle at 86% 10%, rgba(253, 224, 71, 0.55), transparent 34%), radial-gradient(circle at 14% 20%, rgba(103, 232, 249, 0.42), transparent 34%), linear-gradient(180deg, #e0f2fe 0%, #fffbeb 50%, #cffafe 100%);',
    boardStyle:
      'background: linear-gradient(145deg, #0e7490, #155e75); border-color: #67e8f9; box-shadow: inset 0 2px 6px rgba(0,0,0,0.22), 0 8px 20px rgba(14,116,144,0.24);',
    pathStyle:
      'background: linear-gradient(180deg, #fffbeb 0%, #fde68a 100%); border-color: #fbbf24;',
    startStyle:
      'background: linear-gradient(180deg, #ccfbf1 0%, #99f6e4 100%); border-color: #14b8a6;',
    rockStyle:
      'background: linear-gradient(180deg, #fef3c7 0%, #fde68a 100%); border-color: #d97706;',
    waterStyle:
      'background: linear-gradient(180deg, #22d3ee 0%, #0284c7 100%); border-color: #a5f3fc;',
    starStyle:
      'background: linear-gradient(180deg, #fefce8 0%, #fcd34d 100%); border-color: #f59e0b;',
    goalStyle:
      'background: linear-gradient(180deg, #e0f2fe 0%, #7dd3fc 100%); border-color: #0284c7;',
    rockPrimary: '#854d0e',
    rockShade: '#713f12',
    rockMoss: '#10b981',
    waterDeep: '#0369a1',
    waterWave: '#e0f2fe',
    starCore: '#fbbf24',
    starEdge: '#b45309',
    flagPrimary: '#f97316',
    flagSecondary: '#fef08a'
  },
  'fase-c': {
    id: 'fase-c',
    icon: '✨',
    name: 'Taman Sci-Fi Garuda',
    badgeClass: 'bg-teal-100 text-teal-900 border-teal-300',
    stageStyle:
      'background: radial-gradient(circle at 50% 0%, rgba(45, 212, 191, 0.35), transparent 44%), radial-gradient(circle at 12% 88%, rgba(167, 139, 250, 0.25), transparent 36%), linear-gradient(180deg, #ecfeff 0%, #f0fdfa 52%, #e0e7ff 100%);',
    boardStyle:
      'background: linear-gradient(145deg, #0f766e, #115e59); border-color: #5eead4; box-shadow: inset 0 2px 6px rgba(0,0,0,0.22), 0 8px 20px rgba(15,118,110,0.26);',
    pathStyle:
      'background: linear-gradient(180deg, #f0fdfa 0%, #ccfbf1 100%); border-color: #5eead4;',
    startStyle:
      'background: linear-gradient(180deg, #dbeafe 0%, #a5f3fc 100%); border-color: #06b6d4;',
    rockStyle:
      'background: linear-gradient(180deg, #ccfbf1 0%, #99f6e4 100%); border-color: #14b8a6;',
    waterStyle:
      'background: linear-gradient(180deg, #06b6d4 0%, #0369a1 100%); border-color: #67e8f9;',
    starStyle:
      'background: linear-gradient(180deg, #fef9c3 0%, #fde047 100%); border-color: #eab308;',
    goalStyle:
      'background: linear-gradient(180deg, #ecfeff 0%, #a7f3d0 100%); border-color: #059669;',
    rockPrimary: '#0f766e',
    rockShade: '#134e4a',
    rockMoss: '#fbbf24',
    waterDeep: '#0e7490',
    waterWave: '#cffafe',
    starCore: '#fde047',
    starEdge: '#ca8a04',
    flagPrimary: '#10b981',
    flagSecondary: '#fef08a'
  }
};

const PILL_ACTIVE_MODE = 'bg-violet-600 text-white border-violet-700 shadow-sm';
const PILL_INACTIVE_MODE = 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100';

const CMD_META = {
  FWD: {
    code: 'FWD',
    icon: '⬆️',
    label: 'Maju',
    shortLabel: 'Maju',
    desc: 'Maju 1 petak ke depan',
    arcadeBtnVariant: 'arcade-btn-emerald',
    chipClass: 'bg-emerald-500 text-white border-emerald-700 shadow-sm hover:brightness-105'
  },
  LEFT: {
    code: 'LEFT',
    icon: '↩️',
    label: 'Kiri',
    shortLabel: 'Kiri',
    desc: 'Belok kiri 90° di tempat',
    arcadeBtnVariant: 'arcade-btn-sky',
    chipClass: 'bg-sky-500 text-white border-sky-700 shadow-sm hover:brightness-105'
  },
  RIGHT: {
    code: 'RIGHT',
    icon: '↪️',
    label: 'Kanan',
    shortLabel: 'Kanan',
    desc: 'Belok kanan 90° di tempat',
    arcadeBtnVariant: 'arcade-btn-blue',
    chipClass: 'bg-blue-600 text-white border-blue-800 shadow-sm hover:brightness-105'
  },
  JUMP: {
    code: 'JUMP',
    icon: '⚡',
    label: 'Lompat',
    shortLabel: 'Lompat',
    desc: 'Lompat 2 petak melewati air',
    arcadeBtnVariant: 'arcade-btn-amber',
    chipClass: 'bg-amber-400 text-slate-900 border-amber-600 shadow-sm hover:brightness-105'
  },
  LOOP2: {
    code: 'LOOP2',
    icon: '🔁',
    label: 'Ulangi 2×',
    shortLabel: '2×',
    desc: 'Ulangi perintah berikutnya 2×',
    arcadeBtnVariant: 'arcade-btn-violet',
    chipClass: 'bg-violet-600 text-white border-violet-800 shadow-sm hover:brightness-105'
  },
  LOOP3: {
    code: 'LOOP3',
    icon: '🔁',
    label: 'Ulangi 3×',
    shortLabel: '3×',
    desc: 'Ulangi perintah berikutnya 3×',
    arcadeBtnVariant: 'arcade-btn-violet',
    chipClass: 'bg-purple-600 text-white border-purple-800 shadow-sm hover:brightness-105'
  }
};

const COMMAND_ORDER = ['FWD', 'LEFT', 'RIGHT', 'JUMP', 'LOOP2', 'LOOP3'];

const LANE_THEMES = {
  coop: {
    name: 'Kolaborasi Kelas',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    robotBody: '#10b981',
    robotShade: '#047857',
    robotAccent: '#f59e0b',
    robotVisor: '#0f172a',
    robotGlow: 'rgba(16, 185, 129, 0.48)'
  },
  red: {
    name: 'Tim Merah',
    badgeClass: 'bg-rose-100 text-rose-900 border-rose-300',
    robotBody: '#f43f5e',
    robotShade: '#be123c',
    robotAccent: '#fbbf24',
    robotVisor: '#0f172a',
    robotGlow: 'rgba(244, 63, 94, 0.5)'
  },
  blue: {
    name: 'Tim Biru',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    robotBody: '#2563eb',
    robotShade: '#1d4ed8',
    robotAccent: '#38bdf8',
    robotVisor: '#0f172a',
    robotGlow: 'rgba(37, 99, 235, 0.5)'
  }
};

const STATUS_TONE_CLASSES = {
  neutral: 'bg-white/95 border-slate-300 text-slate-800',
  running: 'bg-sky-50 border-sky-400 text-sky-950',
  debug: 'bg-amber-50 border-amber-400 text-amber-950',
  success: 'bg-emerald-50 border-emerald-500 text-emerald-950',
  error: 'bg-rose-50 border-rose-400 text-rose-950'
};

// ============================================================================
// STATE & LIFECYCLE HANDLES
// ============================================================================

function getSafeInitialLevel(fase) {
  const byFase = typeof getRobotLevelsByFase === 'function' ? getRobotLevelsByFase(fase) : [];
  if (Array.isArray(byFase) && byFase.length > 0) return byFase[0];
  if (Array.isArray(ROBOT_LEVELS) && ROBOT_LEVELS.length > 0) return ROBOT_LEVELS[0];
  return {
    id: 'fallback-robot-level',
    fase: 'fase-a',
    number: 1,
    title: 'Langkah Pertama',
    story: 'Bantu Robot Garuda mengambil kristal surya dan mencapai bendera!',
    conceptTag: 'Urutan (Sekuens)',
    conceptHint: 'Susun perintah secara berurutan agar robot berjalan ke bintang lalu bendera.',
    rows: 5,
    cols: 5,
    grid: [
      '.....',
      '.###.',
      '..S.G',
      '.###.',
      '.....'
    ],
    start: { r: 2, c: 0, dir: 'E' },
    allowedCommands: ['FWD', 'LEFT', 'RIGHT'],
    maxBlocks: 10,
    optimalBlocks: 4,
    sampleSolution: ['FWD', 'FWD', 'FWD', 'FWD']
  };
}

function createLaneState(level) {
  const start = level && level.start ? level.start : { r: 0, c: 0, dir: 'E' };
  const dir = DIR_ANGLES[start.dir] !== undefined ? start.dir : 'E';
  return {
    queue: [],
    isRunning: false,
    stepSession: null, // { result, cursor }
    activeSourceIndex: -1,
    activeLoopIndex: -1,
    robotPos: { r: start.r, c: start.c, dir },
    visualAngle: DIR_ANGLES[dir] || 0,
    collectedStars: new Set(),
    isCrashed: false,
    isJumping: false,
    isHappy: false,
    speechText: 'Ayo jalan!',
    attempts: 0,
    statusTone: 'neutral',
    statusText: 'Susun blok perintah lalu sentuh ▶ Jalankan!',
    stepTimerId: null,
    victoryTimerId: null
  };
}

function createFreshGameState() {
  const firstLevel = getSafeInitialLevel('fase-a');
  return {
    mode: 'coop', // 'coop' | 'duel'
    fase: firstLevel.fase || 'fase-a',
    levelId: firstLevel.id,
    customLevel: null, // Terisi saat mode Tantangan Acak aktif
    activeDuelLane: 'red', // Jalur terakhir disentuh di Mode Duel
    demoTargetLane: 'red', // Target tombol "Muat Contoh Algoritma" pada Mode Duel ('red' | 'blue' | 'both')
    duelScores: { red: 0, blue: 0 },
    duelWins: { red: 0, blue: 0 },
    duelRoundWinner: null,
    duelRoundBreakdown: null,
    completedLevels: new Map(), // levelId -> { bestStars, bestBlocks, attempts }
    solutionRevealed: false,
    lastVictoryInfo: null,
    lanes: {
      coop: createLaneState(firstLevel),
      red: createLaneState(firstLevel),
      blue: createLaneState(firstLevel)
    }
  };
}

let gameState = createFreshGameState();
let robotAbortController = null;
const _pendingTimeouts = new Set();
const _pointerTimestamps = new WeakMap();

// ============================================================================
// UTILITAS AMAN (XSS Escape, Timer Terkelola, Multi-Touch Guard, Level Helper)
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

function clearAllPendingTimeouts() {
  for (const id of _pendingTimeouts) {
    clearTimeout(id);
  }
  _pendingTimeouts.clear();
}

const _fxRafIds = new Set();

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

function getCurrentLevel() {
  if (gameState.customLevel && gameState.customLevel.id === gameState.levelId) {
    return gameState.customLevel;
  }
  const resolved = typeof getRobotLevel === 'function' ? getRobotLevel(gameState.levelId) : null;
  return resolved || getSafeInitialLevel(gameState.fase);
}

function getBiomeForLevel(level) {
  const key = level?.fase || gameState.fase || 'fase-a';
  return BIOME_THEMES[key] || BIOME_THEMES['fase-a'];
}

function getValidCommandCodes() {
  if (Array.isArray(ROBOT_COMMANDS) && ROBOT_COMMANDS.length > 0) {
    return new Set(
      ROBOT_COMMANDS.map((entry) => (typeof entry === 'string' ? entry : entry?.code || entry?.id)).filter(Boolean)
    );
  }
  if (ROBOT_COMMANDS && typeof ROBOT_COMMANDS === 'object') {
    return new Set(Object.keys(ROBOT_COMMANDS));
  }
  return new Set(COMMAND_ORDER);
}

function getAllowedCommandsForLevel(level) {
  const validSet = getValidCommandCodes();
  const raw = Array.isArray(level?.allowedCommands) && level.allowedCommands.length > 0
    ? level.allowedCommands
    : ['FWD', 'LEFT', 'RIGHT'];
  const ordered = COMMAND_ORDER.filter((code) => raw.includes(code) && (validSet.has(code) || CMD_META[code]));
  return ordered.length > 0 ? ordered : ['FWD', 'LEFT', 'RIGHT'];
}

function countGridStars(level) {
  if (!level || !Array.isArray(level.grid)) return 0;
  let total = 0;
  for (let r = 0; r < level.grid.length; r += 1) {
    const row = String(level.grid[r] || '');
    for (let c = 0; c < row.length; c += 1) {
      if (row[c] === 'S') total += 1;
    }
  }
  return total;
}

function makeStarPosKey(r, c) {
  return `${r}-${c}`;
}

function resolveStarPosFromStep(step) {
  if (!step || !step.collectedStarKey) return null;
  const raw = String(step.collectedStarKey);
  const match = raw.match(/(\d+)\D+(\d+)/);
  if (match) {
    return makeStarPosKey(Number(match[1]), Number(match[2]));
  }
  return makeStarPosKey(step.r, step.c);
}

function computeNextVisualAngle(prevAngle, prevDir, nextDir, cmd) {
  if (cmd === 'LEFT') return prevAngle - 90;
  if (cmd === 'RIGHT') return prevAngle + 90;
  const prevBase = DIR_ANGLES[prevDir] ?? 0;
  const nextBase = DIR_ANGLES[nextDir] ?? prevBase;
  let delta = nextBase - prevBase;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return prevAngle + delta;
}

function getNextLevelInfo(currentLevel) {
  if (currentLevel?.isRandom) {
    const list = getRobotLevelsByFase(currentLevel.fase || gameState.fase);
    return Array.isArray(list) && list.length > 0 ? list[0] : ROBOT_LEVELS[0];
  }
  if (!Array.isArray(ROBOT_LEVELS) || ROBOT_LEVELS.length === 0) return null;
  const idx = ROBOT_LEVELS.findIndex((lvl) => lvl.id === currentLevel.id);
  if (idx >= 0 && idx + 1 < ROBOT_LEVELS.length) {
    return ROBOT_LEVELS[idx + 1];
  }
  return null;
}

function countExpandedSteps(queue) {
  if (!Array.isArray(queue) || queue.length === 0) return 0;
  try {
    if (typeof expandRobotCommands === 'function') {
      const expanded = expandRobotCommands(queue);
      if (Array.isArray(expanded)) return expanded.length;
    }
  } catch (_) {}
  return queue.length;
}

function speakMissionStory(level, force = true) {
  if (!level) return;
  const prefix = level.isRandom ? 'Tantangan Acak.' : `Level ${level.number},`;
  const text = `${prefix} ${level.title}. ${level.story}`;
  try {
    if (typeof sfx.speakId === 'function') {
      sfx.speakId(text, { force });
    }
  } catch (_) {}
}

function speakFeedbackIfEnabled(text) {
  if (!text) return;
  try {
    if (typeof sfx.isSpeechEnabled === 'function' && sfx.isSpeechEnabled() && typeof sfx.speakId === 'function') {
      sfx.speakId(text, { force: false });
    }
  } catch (_) {}
}

// Guard anti double-fire untuk tombol multi-touch pointerdown + fallback click & keyboard
function bindTouchAction(el, handler, signal) {
  if (!el) return;
  const opts = signal ? { signal } : undefined;
  el.setAttribute('data-keyboard-handled', 'true');

  el.addEventListener('pointerdown', (e) => {
    if (el.disabled) return;
    e.preventDefault();
    _pointerTimestamps.set(el, Date.now());
    handler(e);
  }, opts);

  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (el.disabled) return;
    e.preventDefault();
    _pointerTimestamps.set(el, Date.now());
    handler(e);
  }, opts);

  el.addEventListener('click', (e) => {
    if (el.disabled) return;
    const lastTs = _pointerTimestamps.get(el) || 0;
    if (Date.now() - lastTs < 450) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    handler(e);
  }, opts);
}

// ============================================================================
// CLEANUP LIFECYCLE
// ============================================================================

function teardownRuntime() {
  clearAllPendingTimeouts();
  cancelFxRafs();
  try {
    if (typeof sfx.stopSpeech === 'function') sfx.stopSpeech();
  } catch (_) {}
  try {
    cleanupArcadeFx(document);
  } catch (_) {}
  ['coop', 'red', 'blue'].forEach((laneKey) => {
    const lane = gameState.lanes[laneKey];
    if (lane) {
      lane.stepTimerId = null;
      lane.victoryTimerId = null;
      lane.isRunning = false;
      lane.stepSession = null;
    }
  });
  if (robotAbortController) {
    robotAbortController.abort();
    robotAbortController = null;
  }
}

export function cleanupRobotMaze() {
  teardownRuntime();
  try {
    cleanupArcadeFx(document);
  } catch (_) {}
  gameState = createFreshGameState();
}

export const cleanup = cleanupRobotMaze;

// ============================================================================
// ILUSTRASI SVG UBIN BIOMA & ROBOT GARUDA ANIMASI
// ============================================================================

function renderRockTileSvg(biome) {
  if (biome.id === 'fase-c') {
    // Monolit energi sci-fi bertatahkan kristal emas
    return `
      <svg viewBox="0 0 64 64" class="w-full h-full pointer-events-none select-none" style="width:86%;height:86%;" aria-label="Halangan energi">
        <ellipse cx="32" cy="54" rx="22" ry="6" fill="#0f172a" fill-opacity="0.18"/>
        <polygon points="14,50 18,18 32,8 46,18 50,50" fill="${biome.rockPrimary}" stroke="#0f172a" stroke-width="2.2" stroke-linejoin="round"/>
        <polygon points="32,8 46,18 50,50 32,50" fill="${biome.rockShade}" fill-opacity="0.45"/>
        <path d="M26 24 L32 16 L38 24 L32 38 Z" fill="${biome.rockMoss}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>
        <circle cx="32" cy="44" r="3" fill="#67e8f9"/>
      </svg>
    `;
  }
  // Batu lumut imut dengan pucuk daun Nusantara
  return `
    <svg viewBox="0 0 64 64" class="w-full h-full pointer-events-none select-none" style="width:88%;height:88%;" aria-label="Batu penghalang">
      <ellipse cx="32" cy="53" rx="23" ry="6" fill="#0f172a" fill-opacity="0.16"/>
      <path d="M10 48 C10 26, 20 15, 34 15 C47 15, 55 27, 54 48 C54 52, 46 53, 32 53 C18 53, 10 52, 10 48 Z" fill="${biome.rockPrimary}" stroke="#44403c" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M34 15 C47 15, 55 27, 54 48 C48 52, 39 52, 34 52 C40 42, 42 26, 34 15 Z" fill="${biome.rockShade}" fill-opacity="0.45"/>
      <path d="M17 24 C22 15, 36 14, 44 22 C38 25, 25 26, 17 24 Z" fill="${biome.rockMoss}" stroke="#15803d" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M28 16 Q25 8 19 10 Q23 15 28 16 Z" fill="#4ade80" stroke="#15803d" stroke-width="1.4"/>
      <path d="M32 16 Q36 7 42 10 Q38 15 32 16 Z" fill="#22c55e" stroke="#15803d" stroke-width="1.4"/>
      <ellipse cx="22" cy="34" rx="4" ry="2.2" fill="#ffffff" fill-opacity="0.32" transform="rotate(-18 22 34)"/>
    </svg>
  `;
}

function renderWaterTileSvg(biome) {
  return `
    <svg viewBox="0 0 64 64" class="w-full h-full pointer-events-none select-none" aria-label="Genangan air">
      <rect width="64" height="64" rx="8" fill="${biome.waterDeep}" fill-opacity="0.22"/>
      <g fill="none" stroke="${biome.waterWave}" stroke-width="3.2" stroke-linecap="round">
        <path d="M6 22 Q16 15 26 22 T46 22 T62 22">
          <animateTransform attributeName="transform" type="translate" values="-4 0; 4 0; -4 0" dur="2.6s" repeatCount="indefinite"/>
        </path>
        <path d="M2 37 Q14 30 26 37 T50 37 T66 37" opacity="0.88">
          <animateTransform attributeName="transform" type="translate" values="4 0; -4 0; 4 0" dur="2.2s" repeatCount="indefinite"/>
        </path>
        <path d="M10 51 Q20 46 30 51 T52 51" opacity="0.72"/>
      </g>
      <circle cx="16" cy="14" r="2.2" fill="#ffffff" fill-opacity="0.65"/>
      <circle cx="48" cy="45" r="2" fill="#ffffff" fill-opacity="0.55"/>
    </svg>
  `;
}

function renderStarTileSvg(biome) {
  return `
    <svg viewBox="0 0 64 64" class="w-full h-full pointer-events-none select-none arcade-bob-gentle drop-shadow" style="width:82%;height:82%;" aria-label="Kristal bintang target">
      <circle cx="32" cy="32" r="23" fill="#fef08a" fill-opacity="0.38"/>
      <path d="M32 7 L39.5 22.5 L57 25 L44.2 37.2 L47.4 54.5 L32 46.2 L16.6 54.5 L19.8 37.2 L7 25 L24.5 22.5 Z" fill="${biome.starCore}" stroke="${biome.starEdge}" stroke-width="2.6" stroke-linejoin="round"/>
      <polygon points="32,14 36.2,24.8 46.8,26.4 39,33.6 41,44 32,39" fill="#fef9c3" fill-opacity="0.65"/>
      <circle cx="24" cy="24" r="2.5" fill="#ffffff"/>
      <circle cx="51" cy="14" r="2.2" fill="#f59e0b"/>
      <circle cx="13" cy="16" r="1.8" fill="#fbbf24"/>
    </svg>
  `;
}

function renderGoalTileSvg(biome) {
  return `
    <svg viewBox="0 0 64 64" class="w-full h-full pointer-events-none select-none drop-shadow" style="width:86%;height:86%;" aria-label="Bendera tujuan">
      <ellipse cx="32" cy="54" rx="22" ry="6.5" fill="#059669" fill-opacity="0.35"/>
      <rect x="14" y="47" width="36" height="8" rx="4" fill="#ffffff" stroke="#047857" stroke-width="2"/>
      <rect x="18" y="49" width="6" height="4" fill="#0f172a"/>
      <rect x="29" y="49" width="6" height="4" fill="#0f172a"/>
      <rect x="40" y="49" width="6" height="4" fill="#0f172a"/>
      <line x1="21" y1="11" x2="21" y2="50" stroke="#78350f" stroke-width="3.8" stroke-linecap="round"/>
      <circle cx="21" cy="10" r="3.4" fill="#facc15" stroke="#92400e" stroke-width="1.6"/>
      <g>
        <path d="M23 13 Q34 9 43 14 Q49 17 54 14 L54 24 Q47 27 40 23 Q32 19 23 23 Z" fill="${biome.flagPrimary}" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M23 23 Q32 19 40 23 Q47 27 54 24 L54 33 Q47 36 40 32 Q32 28 23 32 Z" fill="${biome.flagSecondary}" stroke="#0f172a" stroke-width="1.8" stroke-linejoin="round"/>
        <animateTransform attributeName="transform" type="rotate" values="0 21 15; 3 21 15; -2 21 15; 0 21 15" dur="1.9s" repeatCount="indefinite"/>
      </g>
    </svg>
  `;
}

function renderPathDecorSvg(biome, r, c) {
  if (biome.id === 'fase-c') {
    return `
      <svg viewBox="0 0 40 40" class="w-full h-full pointer-events-none select-none opacity-45" aria-hidden="true">
        <circle cx="20" cy="20" r="2.2" fill="#0f766e"/>
        <path d="M20 12 V17 M20 23 V28 M12 20 H17 M23 20 H28" stroke="#14b8a6" stroke-width="1.4" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (biome.id === 'fase-b') {
    const offset = (r + c) % 2 === 0 ? 15 : 24;
    return `
      <svg viewBox="0 0 40 40" class="w-full h-full pointer-events-none select-none opacity-40" aria-hidden="true">
        <circle cx="${offset}" cy="22" r="2" fill="#b45309"/>
        <circle cx="${40 - offset}" cy="16" r="1.4" fill="#d97706"/>
      </svg>
    `;
  }
  const tuftX = (r + c) % 2 === 0 ? 14 : 25;
  return `
    <svg viewBox="0 0 40 40" class="w-full h-full pointer-events-none select-none opacity-45" aria-hidden="true">
      <path d="M${tuftX} 24 Q${tuftX - 3} 18 ${tuftX - 5} 19 M${tuftX} 24 V16 M${tuftX} 24 Q${tuftX + 3} 18 ${tuftX + 5} 19" fill="none" stroke="#65a30d" stroke-width="1.6" stroke-linecap="round"/>
    </svg>
  `;
}

function renderRobotSvg(laneKey, opts = {}) {
  const { isCrashed = false, isJumping = false, isHappy = false } = opts;
  const theme = LANE_THEMES[laneKey] || LANE_THEMES.coop;
  const visorFill = isCrashed ? '#7f1d1d' : theme.robotVisor;

  // Mata ekspresif: X + bintang pusing saat nabrak, bintang ceria saat senang, berkedip saat normal
  let eyesMarkup = '';
  if (isCrashed) {
    eyesMarkup = `
      <path d="M26 35 L33 42 M33 35 L26 42" stroke="#fca5a5" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M47 35 L54 42 M54 35 L47 42" stroke="#fca5a5" stroke-width="2.6" stroke-linecap="round"/>
      <g>
        <polygon points="24,18 26,22 30,23 27,26 28,30 24,28 20,30 21,26 18,23 22,22" fill="#facc15" stroke="#b45309" stroke-width="1"/>
        <polygon points="56,17 58,21 62,22 59,25 60,29 56,27 52,29 53,25 50,22 54,21" fill="#fde047" stroke="#b45309" stroke-width="1"/>
        <animateTransform attributeName="transform" type="rotate" values="0 40 24; 14 40 24; -14 40 24; 0 40 24" dur="0.7s" repeatCount="indefinite"/>
      </g>
    `;
  } else if (isHappy) {
    eyesMarkup = `
      <polygon points="30,33 31.8,37 36,37.6 32.8,40.4 33.7,44.4 30,42.3 26.3,44.4 27.2,40.4 24,37.6 28.2,37" fill="#fde047"/>
      <polygon points="50,33 51.8,37 56,37.6 52.8,40.4 53.7,44.4 50,42.3 46.3,44.4 47.2,40.4 44,37.6 48.2,37" fill="#fde047"/>
    `;
  } else {
    eyesMarkup = `
      <ellipse cx="30" cy="39" rx="3.8" ry="4" fill="#38bdf8">
        <animate attributeName="ry" values="4;4;0.4;4;4" keyTimes="0;0.88;0.92;0.96;1" dur="3.4s" repeatCount="indefinite"/>
      </ellipse>
      <circle cx="31.3" cy="37.4" r="1.3" fill="#ffffff"/>
      <ellipse cx="50" cy="39" rx="3.8" ry="4" fill="#38bdf8">
        <animate attributeName="ry" values="4;4;0.4;4;4" keyTimes="0;0.88;0.92;0.96;1" dur="3.4s" repeatCount="indefinite"/>
      </ellipse>
      <circle cx="51.3" cy="37.4" r="1.3" fill="#ffffff"/>
    `;
  }

  // Semburan jetpack api saat JUMP!
  const jetpackFlames = isJumping
    ? `
      <g>
        <path d="M23 70 L28 84 L33 70 Z" fill="#f97316"/>
        <path d="M25.5 70 L28 79 L30.5 70 Z" fill="#fef08a"/>
        <path d="M47 70 L52 84 L57 70 Z" fill="#f97316"/>
        <path d="M49.5 70 L52 79 L54.5 70 Z" fill="#fef08a"/>
      </g>
    `
    : '';

  const idleAnimCls = isCrashed ? 'arcade-wiggle' : (isJumping ? '' : 'arcade-bob-gentle');

  return `
    <svg viewBox="0 0 80 86" class="pointer-events-none select-none drop-shadow-md ${idleAnimCls}" style="width:92%;height:92%;" aria-hidden="true">
      <!-- Sorot Lampu Depan Arah Maju (Ujung Atas = Utara / 0 deg) -->
      <polygon points="40,1 22,22 58,22" fill="#fde047" fill-opacity="0.34"/>
      <!-- Panah Jambul Garuda Penunjuk Arah Maju -->
      <path d="M40 3 L50 16 L44 16 L44 23 L36 23 L36 16 L30 16 Z" fill="#fbbf24" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>
      <!-- Sayap Garuda Kiri & Kanan -->
      <path d="M17 34 L5 26 L9 46 L17 44 Z" fill="${theme.robotAccent}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
      <path d="M63 34 L75 26 L71 46 L63 44 Z" fill="${theme.robotAccent}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
      <!-- Semburan Jetpack saat Lompat -->
      ${jetpackFlames}
      <!-- Badan Utama Robot -->
      <rect x="16" y="22" width="48" height="44" rx="15" fill="${theme.robotBody}" stroke="#ffffff" stroke-width="2.6"/>
      <path d="M18 54 C24 62, 56 62, 62 54 L62 56 C62 62, 54 66, 40 66 C26 66, 18 62, 18 56 Z" fill="${theme.robotShade}" fill-opacity="0.45"/>
      <!-- Kilau Kepala -->
      <rect x="24" y="25" width="32" height="4.5" rx="2.2" fill="#ffffff" fill-opacity="0.38"/>
      <!-- Visor Wajah -->
      <rect x="21" y="30" width="38" height="17" rx="8.5" fill="${visorFill}" stroke="#e2e8f0" stroke-width="1.8"/>
      ${eyesMarkup}
      <!-- Pipi Merah Imut -->
      <ellipse cx="23" cy="49" rx="3.4" ry="2" fill="#fda4af" fill-opacity="0.72"/>
      <ellipse cx="57" cy="49" rx="3.4" ry="2" fill="#fda4af" fill-opacity="0.72"/>
      <!-- Indikator Senyum / Daya Dada -->
      <rect x="29" y="51" width="22" height="9" rx="4.5" fill="#0f172a" fill-opacity="0.38"/>
      <circle cx="35" cy="55.5" r="2.2" fill="#34d399"/>
      <circle cx="40" cy="55.5" r="2.2" fill="#fde047"/>
      <circle cx="45" cy="55.5" r="2.2" fill="#38bdf8"/>
      <!-- Kaki / Pendorong Jetpack -->
      <rect x="22" y="65" width="12" height="7" rx="3.2" fill="#334155" stroke="#cbd5e1" stroke-width="1.6"/>
      <rect x="46" y="65" width="12" height="7" rx="3.2" fill="#334155" stroke="#cbd5e1" stroke-width="1.6"/>
    </svg>
  `;
}

function buildMazeGridMarkup(level, laneKey) {
  const lane = gameState.lanes[laneKey];
  const biome = getBiomeForLevel(level);
  const rows = Number(level.rows) || level.grid.length || 5;
  const cols = Number(level.cols) || (level.grid[0] ? level.grid[0].length : 5);
  const colsCls = GRID_COLS_CLASSES[cols] || 'grid-cols-5';

  const cellsHtml = [];
  for (let r = 0; r < rows; r += 1) {
    const rowStr = String(level.grid[r] || '');
    for (let c = 0; c < cols; c += 1) {
      const ch = rowStr[c] || '.';
      const isStart = level.start && level.start.r === r && level.start.c === c;
      const posKey = makeStarPosKey(r, c);
      const isStarCollected = ch === 'S' && lane.collectedStars.has(posKey);

      let tileStyle = biome.pathStyle;
      let innerHtml = '';

      if (ch === '#') {
        tileStyle = biome.rockStyle;
        innerHtml = renderRockTileSvg(biome);
      } else if (ch === '~') {
        tileStyle = biome.waterStyle;
        innerHtml = `
          ${renderWaterTileSvg(biome)}
          <span class="absolute top-0.5 right-0.5 font-black text-amber-950 bg-amber-300 border border-amber-500 px-1 rounded leading-tight shadow-sm" style="font-size:0.65rem;">⚡</span>
        `;
      } else if (ch === 'G') {
        tileStyle = biome.goalStyle;
        innerHtml = renderGoalTileSvg(biome);
      } else if (ch === 'S') {
        tileStyle = isStarCollected ? biome.pathStyle : biome.starStyle;
        innerHtml = `
          <div
            data-star-pos="${posKey}"
            class="w-full h-full flex items-center justify-center transition-all duration-300 select-none ${isStarCollected ? 'opacity-0 scale-0' : 'opacity-100 scale-100'}"
          >
            ${renderStarTileSvg(biome)}
          </div>
        `;
      } else if (isStart) {
        tileStyle = biome.startStyle;
        innerHtml = '<span class="font-black text-emerald-900 bg-white/80 border border-emerald-400 px-1.5 py-0.5 rounded-full uppercase tracking-tight shadow-sm" style="font-size:0.62rem;">START</span>';
      } else {
        innerHtml = renderPathDecorSvg(biome, r, c);
      }

      cellsHtml.push(`
        <div
          data-tile="${escapeHtml(ch)}"
          data-r="${r}"
          data-c="${c}"
          class="relative aspect-square rounded-lg sm:rounded-xl border-2 flex items-center justify-center overflow-hidden shadow-sm"
          style="${tileStyle}"
        >
          ${innerHtml}
        </div>
      `);
    }
  }

  const pos = lane.robotPos || level.start;
  const leftPct = (pos.c / cols) * 100;
  const topPct = (pos.r / rows) * 100;
  const widthPct = 100 / cols;
  const heightPct = 100 / rows;
  const theme = LANE_THEMES[laneKey] || LANE_THEMES.coop;
  const jumpCls = lane.isJumping ? 'scale-125 -translate-y-2' : 'scale-100';
  const crashRingCls = lane.isCrashed ? 'ring-4 ring-rose-500 rounded-2xl bg-rose-500/25' : '';
  const speechTopOffset = pos.r === 0 ? 'top: 94%;' : 'bottom: 94%;';
  const speechToneCls = lane.isCrashed
    ? 'bg-rose-50 border-rose-400 text-rose-900'
    : (lane.isHappy ? 'bg-amber-50 border-amber-400 text-amber-950' : 'bg-white border-sky-300 text-slate-900');

  return `
    <div class="relative w-full h-full">
      <div
        class="grid ${colsCls} gap-1 sm:gap-1.5 w-full h-full"
        style="grid-template-columns: repeat(${cols}, minmax(0, 1fr));"
      >
        ${cellsHtml.join('')}
      </div>

      <!-- Layer FX partikel bintang -->
      <div id="robot-fx-layer-${laneKey}" class="pointer-events-none absolute inset-0 z-20 overflow-hidden"></div>

      <!-- Sprite Robot Garuda Berarah + Balon Ucapan Dinamis -->
      <div
        id="robot-sprite-${laneKey}"
        data-lane="${laneKey}"
        data-r="${pos.r}"
        data-c="${pos.c}"
        data-dir="${escapeHtml(pos.dir)}"
        class="pointer-events-none absolute z-30 flex items-center justify-center p-0.5 transition-all duration-300 ease-out"
        style="left: ${leftPct.toFixed(4)}%; top: ${topPct.toFixed(4)}%; width: ${widthPct.toFixed(4)}%; height: ${heightPct.toFixed(4)}%;"
      >
        <!-- Balon Ucapan Mini (Tidak ikut berputar agar selalu mudah dibaca murid!) -->
        <div
          id="robot-speech-${laneKey}"
          class="absolute left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full border-2 font-black whitespace-nowrap shadow-md z-40 transition-all duration-200 ${speechToneCls}"
          style="${speechTopOffset} font-size: 0.68rem; line-height: 1.15;"
        >
          ${escapeHtml(lane.speechText || 'Ayo jalan!')}
        </div>

        <div
          id="robot-sprite-rotator-${laneKey}"
          class="w-full h-full flex items-center justify-center transition-transform duration-200 ease-out ${jumpCls} ${crashRingCls}"
          style="transform: rotate(${lane.visualAngle}deg); filter: drop-shadow(0 3px 6px ${theme.robotGlow});"
        >
          ${renderRobotSvg(laneKey, { isCrashed: lane.isCrashed, isJumping: lane.isJumping, isHappy: lane.isHappy })}
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// PALET BLOK 3D SCRATCH-JR & ANTREAN LOOP-HUG CAPSULE
// ============================================================================

function buildCommandPaletteMarkup(level, laneKey) {
  const allowed = getAllowedCommandsForLevel(level);
  const isCompact = laneKey !== 'coop';

  return `
    <div class="grid grid-cols-3 ${isCompact ? 'gap-1' : 'gap-1.5'}">
      ${allowed.map((code) => {
        const meta = CMD_META[code];
        if (!meta) return '';
        const sizeCls = isCompact
          ? 'arcade-btn-sm min-h-0 py-1 px-1 flex-col gap-0.5 text-xs whitespace-nowrap'
          : 'min-h-0 py-1.5 px-2 flex-col gap-0.5 text-xs whitespace-nowrap';
        const btnStyle = isCompact
          ? 'min-height: 0; padding: 0.28rem 0.2rem; gap: 0.15rem;'
          : 'min-height: 0; padding: 0.38rem 0.45rem; gap: 0.2rem;';
        const labelStyle = isCompact
          ? 'font-size: 0.65rem; line-height: 1.05;'
          : 'font-size: 0.75rem; line-height: 1.1;';
        return `
          <button
            type="button"
            data-robot-cmd="${meta.code}"
            data-lane="${laneKey}"
            data-keyboard-handled="true"
            title="${escapeHtml(meta.desc)}"
            aria-label="${escapeHtml(meta.label)} — ${escapeHtml(meta.desc)}"
            style="${btnStyle}"
            class="arcade-btn ${meta.arcadeBtnVariant} ${sizeCls} w-full select-none touch-none overflow-hidden"
          >
            <span class="${isCompact ? 'text-base' : 'text-xl sm:text-2xl'} leading-none pointer-events-none">${meta.icon}</span>
            <span class="whitespace-nowrap tracking-tight pointer-events-none" style="${labelStyle}">${escapeHtml(meta.label)}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;
}

function buildSingleQueueChipMarkup(laneKey, cmd, idx, lane) {
  const meta = CMD_META[cmd] || CMD_META.FWD;
  const isActive = lane.activeSourceIndex === idx;
  const isActiveLoopPrefix = lane.activeLoopIndex === idx;
  const activeCls = isActive
    ? 'ring-4 ring-amber-400 scale-105 shadow-lg z-10'
    : (isActiveLoopPrefix ? 'ring-2 ring-amber-400' : '');

  return `
    <button
      type="button"
      data-queue-chip="true"
      data-lane="${laneKey}"
      data-cmd-idx="${idx}"
      data-cmd="${escapeHtml(cmd)}"
      data-keyboard-handled="true"
      title="Sentuh untuk menghapus langkah ${idx + 1}"
      aria-label="Langkah ${idx + 1}: ${escapeHtml(meta.label)}. Sentuh untuk hapus."
      class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-black transition-all cursor-pointer select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${meta.chipClass} ${activeCls}"
    >
      <span class="font-black opacity-80 tabular-nums" style="font-size:0.68rem;">${idx + 1}.</span>
      <span class="text-sm sm:text-base leading-none">${meta.icon}</span>
      <span>${escapeHtml(meta.shortLabel)}</span>
    </button>
  `;
}

function buildQueueStripMarkup(laneKey) {
  const lane = gameState.lanes[laneKey];
  if (!lane || lane.queue.length === 0) {
    return `
      <div class="w-full py-2.5 px-3 text-center text-xs sm:text-sm font-bold text-slate-500 italic">
        Sentuh blok perintah di bawah untuk menyusun algoritma Robot Garuda...
      </div>
    `;
  }

  const parts = [];
  let idx = 0;
  while (idx < lane.queue.length) {
    const cmd = lane.queue[idx];
    const nextCmd = idx + 1 < lane.queue.length ? lane.queue[idx + 1] : null;
    const isLoopPair = (cmd === 'LOOP2' || cmd === 'LOOP3') && nextCmd && PRIMITIVE_CMD_SET.has(nextCmd);

    if (isLoopPair) {
      const isPairActive = lane.activeSourceIndex === idx + 1 || lane.activeLoopIndex === idx;
      const hugActiveCls = isPairActive ? 'ring-2 ring-amber-400' : '';
      parts.push(`
        <div class="arcade-loop-hug ${hugActiveCls}" data-loop-hug="true">
          ${buildSingleQueueChipMarkup(laneKey, cmd, idx, lane)}
          <span class="text-violet-700 font-black text-xs select-none" aria-hidden="true">➜</span>
          ${buildSingleQueueChipMarkup(laneKey, nextCmd, idx + 1, lane)}
        </div>
      `);
      idx += 2;
    } else {
      parts.push(buildSingleQueueChipMarkup(laneKey, cmd, idx, lane));
      idx += 1;
    }
  }

  return parts.join('');
}

function buildLevelOptionsHtml(fase, selectedLevelId) {
  const levels = typeof getRobotLevelsByFase === 'function' ? getRobotLevelsByFase(fase) : [];
  const safeLevels = Array.isArray(levels) && levels.length > 0 ? levels : [getSafeInitialLevel(fase)];
  const options = safeLevels.map((lvl) => {
    const done = gameState.completedLevels.get(lvl.id);
    const starBadge = done && done.bestStars > 0 ? ` ${'⭐'.repeat(done.bestStars)}` : '';
    const selected = lvl.id === selectedLevelId ? 'selected' : '';
    const text = `Lv.${lvl.number}: ${lvl.title} (${lvl.conceptTag})${starBadge}`;
    return `<option value="${escapeHtml(lvl.id)}" ${selected}>${escapeHtml(text)}</option>`;
  });

  if (gameState.customLevel && gameState.customLevel.fase === fase) {
    const c = gameState.customLevel;
    const done = gameState.completedLevels.get(c.id);
    const starBadge = done && done.bestStars > 0 ? ` ${'⭐'.repeat(done.bestStars)}` : '';
    const selected = c.id === selectedLevelId ? 'selected' : '';
    options.unshift(
      `<option value="${escapeHtml(c.id)}" ${selected}>${escapeHtml(`🎲 Acak: ${c.title}${starBadge}`)}</option>`
    );
  }

  return options.join('');
}

function countCompletedInFase(fase) {
  const levels = typeof getRobotLevelsByFase === 'function' ? getRobotLevelsByFase(fase) : [];
  if (!Array.isArray(levels)) return { done: 0, total: 0 };
  let done = 0;
  for (const lvl of levels) {
    if (gameState.completedLevels.has(lvl.id)) done += 1;
  }
  return { done, total: levels.length };
}

// ============================================================================
// PANEL DUEL ANTI-CLIPPING (xl:grid-cols-12 pada 72" IFP, compact max-h-48 pada 720p)
// ============================================================================

function renderDuelTeamPanel(level, laneKey) {
  const isRed = laneKey === 'red';
  const lane = gameState.lanes[laneKey];
  const biome = getBiomeForLevel(level);
  const totalStars = countGridStars(level);
  const panelStyle = isRed
    ? 'bg-rose-50/90 border-rose-400'
    : 'bg-sky-50/90 border-sky-400';
  const headerBadge = isRed
    ? 'bg-rose-600 text-white border-rose-700'
    : 'bg-blue-600 text-white border-blue-700';
  const teamLabel = isRed ? '🔴 TIM MERAH' : '🔵 TIM BIRU';
  const runBtnVariant = isRed ? 'arcade-btn-red' : 'arcade-btn-blue';

  return `
    <div
      id="robot-arena-${laneKey}"
      data-lane="${laneKey}"
      class="flex flex-col rounded-2xl border-2 p-2 gap-1.5 min-h-0 h-full overflow-y-auto shadow-md ${panelStyle}"
      style="touch-action: manipulation;"
    >
      <!-- Header Tim + Bintang + Jumlah Blok -->
      <div class="flex items-center justify-between gap-1.5 shrink-0">
        <span style="padding: 0.15rem 0.55rem;" class="arcade-pill border font-black text-xs whitespace-nowrap ${headerBadge}">
          ${teamLabel}
        </span>
        <div class="flex items-center gap-1 text-xs font-black shrink-0">
          <span id="robot-stars-${laneKey}" class="px-1.5 py-0.5 rounded-lg bg-amber-100 border border-amber-400 text-amber-900 tabular-nums whitespace-nowrap">
            ⭐ ${lane.collectedStars.size}/${totalStars}
          </span>
          <span id="robot-block-count-${laneKey}" class="px-1.5 py-0.5 rounded-lg bg-white border border-slate-300 text-slate-800 tabular-nums whitespace-nowrap">
            ${lane.queue.length}/${level.maxBlocks} blok
          </span>
        </div>
      </div>

      <!-- Badan Responsif Anti-Clip: Labirin besar (7/12) vs Antrean & Kontrol proporsional (5/12) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 min-h-0 items-stretch">
        <!-- Kolom Labirin (Tempat Soal — besar, persegi murni, otomatis penuh ruang) & Status -->
        <div class="lg:col-span-7 flex flex-col items-center justify-center gap-2 min-h-0 min-w-0">
          <div class="flex-1 w-full min-h-0 flex items-center justify-center p-0.5" style="container-type: size; min-height: 11rem;">
            <div
              id="robot-grid-${laneKey}"
              data-lane="${laneKey}"
              class="aspect-square mx-auto p-1.5 rounded-2xl border-2 shadow-inner"
              style="${biome.boardStyle} width: min(100%, 56vh); width: min(100cqw, 100cqh); height: min(100cqw, 100cqh); max-width: 100%; max-height: 100%;"
            >
              ${buildMazeGridMarkup(level, laneKey)}
            </div>
          </div>

          <div
            id="robot-status-${laneKey}"
            class="w-full px-2.5 py-1.5 rounded-xl border text-xs font-bold leading-snug text-center shrink-0 whitespace-normal ${STATUS_TONE_CLASSES[lane.statusTone] || STATUS_TONE_CLASSES.neutral}"
            title="${escapeHtml(lane.statusText)}"
          >
            ${escapeHtml(lane.statusText)}
          </div>
        </div>

        <!-- Kolom Antrean + Palet Blok + Kontrol Jalankan (Proporsional & Lower-70% Reach Zone) -->
        <div class="lg:col-span-5 flex flex-col justify-end gap-2 min-h-0 min-w-0">
          <div
            class="bg-white/95 border-2 border-slate-200 rounded-xl p-2 flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden shadow-inner"
            style="min-height: 4rem; max-height: clamp(7.5rem, 36vh, 19rem);"
          >
            <div class="text-xs font-black text-slate-600 uppercase tracking-wider shrink-0 flex items-center justify-between">
              <span>📜 Susunan Blok</span>
              <span class="text-slate-400 font-bold normal-case">Sentuh untuk hapus</span>
            </div>
            <div id="robot-queue-${laneKey}" data-lane="${laneKey}" class="flex-1 min-h-0 overflow-y-auto flex flex-wrap content-start gap-1 items-center">
              ${buildQueueStripMarkup(laneKey)}
            </div>
          </div>

          <div id="robot-palette-${laneKey}" data-lane="${laneKey}" class="shrink-0">
            ${buildCommandPaletteMarkup(level, laneKey)}
          </div>

          <div class="grid grid-cols-12 gap-1.5 shrink-0 pb-1">
            <button
              type="button"
              id="btn-robot-run-${laneKey}"
              data-lane="${laneKey}"
              data-keyboard-handled="true"
              style="min-height: clamp(34px, 4.6vh, 46px); padding: 0.35rem 0.4rem;"
              class="col-span-6 arcade-btn arcade-btn-sm min-h-0 ${runBtnVariant} text-xs sm:text-sm whitespace-nowrap select-none touch-none"
            >
              ▶ Jalankan
            </button>
            <button
              type="button"
              id="btn-robot-undo-${laneKey}"
              data-lane="${laneKey}"
              data-keyboard-handled="true"
              style="min-height: clamp(34px, 4.6vh, 46px); padding: 0.35rem 0.25rem;"
              class="col-span-3 arcade-btn arcade-btn-sm min-h-0 arcade-btn-white text-xs whitespace-nowrap select-none touch-none"
              title="Hapus 1 blok terakhir"
            >
              ↩️<span class="hidden xl:inline"> 1</span>
            </button>
            <button
              type="button"
              id="btn-robot-clear-${laneKey}"
              data-lane="${laneKey}"
              data-keyboard-handled="true"
              style="min-height: clamp(34px, 4.6vh, 46px); padding: 0.35rem 0.25rem;"
              class="col-span-3 arcade-btn arcade-btn-sm min-h-0 arcade-btn-orange text-xs whitespace-nowrap select-none touch-none"
              title="Hapus semua blok"
              aria-label="Hapus semua blok"
            >
              <i class="fas fa-trash-can" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================================
// RENDER UTAMA (72" IFP Ergonomics — Bright Daylight Biome Stage)
// ============================================================================

export function renderRobotMaze() {
  const level = getCurrentLevel();
  const biome = getBiomeForLevel(level);
  const isCoop = gameState.mode === 'coop';
  const totalStars = countGridStars(level);
  const coopLane = gameState.lanes.coop;
  const faseProgress = countCompletedInFase(gameState.fase);
  const allowed = getAllowedCommandsForLevel(level);
  const hasLoops = allowed.includes('LOOP2') || allowed.includes('LOOP3');
  const hasJump = allowed.includes('JUMP');
  const levelBadgeLabel = level.isRandom ? '🎲 Tantangan Acak' : `Level ${level.number}`;

  return `
    <div
      id="robot-maze-root"
      data-mode="${escapeHtml(gameState.mode)}"
      data-fase="${escapeHtml(gameState.fase)}"
      data-level-id="${escapeHtml(level.id)}"
      class="arcade-stage-day flex flex-col w-full h-full text-slate-900 select-none overflow-hidden relative font-sans"
      style="${biome.stageStyle}"
    >
      <!-- 1. TOP TOOLBAR (1 baris ramping ~40px, anti-wrap di 1024px–1920px) -->
      <div
        class="bg-white/90 backdrop-blur-sm px-2 sm:px-3 py-1 border-b border-slate-200/90 flex items-center justify-between gap-1.5 shrink-0 z-20 shadow-sm overflow-x-auto"
        style="flex-wrap: nowrap;"
      >
        <!-- Kiri: Identitas + Switch Mode -->
        <div class="flex items-center gap-1.5 shrink-0" style="flex-wrap: nowrap;">
          <span class="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white text-sm shadow-sm shrink-0">
            🤖
          </span>

          <div class="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-300 shrink-0" role="group" aria-label="Pilih Mode Permainan">
            <button
              type="button"
              id="btn-robot-mode-coop"
              data-mode="coop"
              class="px-2 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer whitespace-nowrap ${isCoop ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}"
            >
              🤝 <span class="hidden xl:inline">Kolaborasi Kelas</span><span class="xl:hidden">Kelas</span>
            </button>
            <button
              type="button"
              id="btn-robot-mode-duel"
              data-mode="duel"
              class="px-2 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer whitespace-nowrap ${!isCoop ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}"
            >
              ⚔️ <span class="hidden xl:inline">Duel 2 Tim</span><span class="xl:hidden">Duel</span>
            </button>
          </div>

          <span id="robot-biome-badge" style="padding: 0.15rem 0.55rem;" class="arcade-pill border font-black hidden xl:inline whitespace-nowrap ${biome.badgeClass}">
            ${biome.icon} ${escapeHtml(biome.name)}
          </span>
        </div>

        <!-- Kanan: Fase, Level 1–8, Tantangan Acak, Petunjuk Guru & Reset -->
        <div class="flex items-center gap-1 shrink-0" style="flex-wrap: nowrap;">
          <select
            id="robot-fase-select"
            aria-label="Pilih Fase Belajar"
            class="bg-white hover:bg-slate-50 text-slate-900 text-xs px-2 py-1 rounded-xl border border-slate-300 font-extrabold cursor-pointer shadow-sm"
          >
            <option value="fase-a" ${gameState.fase === 'fase-a' ? 'selected' : ''}>🌿 Fase A (Kls 1–2)</option>
            <option value="fase-b" ${gameState.fase === 'fase-b' ? 'selected' : ''}>🏝️ Fase B (Kls 3–4)</option>
            <option value="fase-c" ${gameState.fase === 'fase-c' ? 'selected' : ''}>✨ Fase C (Kls 5–6)</option>
          </select>

          <select
            id="robot-level-select"
            aria-label="Pilih Level Labirin"
            style="max-width: clamp(155px, 16vw, 225px);"
            class="bg-white hover:bg-slate-50 text-slate-900 text-xs px-2 py-1 rounded-xl border border-slate-300 font-extrabold cursor-pointer shadow-sm"
          >
            ${buildLevelOptionsHtml(gameState.fase, level.id)}
          </select>

          <button
            type="button"
            id="btn-robot-random"
            style="min-height: 30px; padding: 0.25rem 0.5rem;"
            class="arcade-btn arcade-btn-sm min-h-0 arcade-btn-violet text-xs whitespace-nowrap"
            title="Buat Labirin Tantangan Acak Baru dengan Solver BFS Optimal"
          >
            <span>🎲</span> <span class="hidden xl:inline">Acak</span>
          </button>

          <button
            type="button"
            id="btn-robot-hint"
            style="min-height: 30px; padding: 0.25rem 0.5rem;"
            class="arcade-btn arcade-btn-sm min-h-0 arcade-btn-amber text-xs whitespace-nowrap"
            title="Buka Pembahasan Konsep & Petunjuk Guru"
          >
            <span>💡</span> <span class="hidden xl:inline">Petunjuk</span>
          </button>

          <button
            type="button"
            id="btn-robot-reset-level"
            style="min-height: 30px; padding: 0.25rem 0.5rem;"
            class="arcade-btn arcade-btn-sm min-h-0 arcade-btn-white text-xs whitespace-nowrap"
            title="Ulangi Level Ini"
          >
            <i class="fas fa-rotate-right"></i> <span class="hidden xl:inline">Ulang</span>
          </button>
        </div>
      </div>

      <!-- 2. MISSION BANNER & HUD (Misi tampil utuh tanpa terpotong "..." di IFP 72") -->
      <div
        class="bg-white/95 backdrop-blur-sm px-2.5 sm:px-3.5 py-1.5 border-b border-slate-200/90 shrink-0 z-20 flex flex-wrap lg:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5"
      >
        <div class="flex items-start sm:items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            id="btn-robot-speak"
            class="arcade-speak-btn shrink-0"
            style="width: 32px; height: 32px;"
            aria-label="Bacakan cerita misi"
            title="Bacakan cerita misi untuk murid"
          >
            <span class="text-sm leading-none" aria-hidden="true">🔊</span>
          </button>

          <div class="min-w-0 flex-1 flex flex-col gap-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                id="robot-concept-badge"
                style="padding: 0.1rem 0.45rem; font-size: 0.68rem;"
                class="arcade-pill bg-violet-100 text-violet-900 border-violet-300 uppercase tracking-wider shrink-0 whitespace-nowrap"
              >
                🧩 ${escapeHtml(level.conceptTag)}
              </span>
              <span
                id="robot-par-badge"
                style="padding: 0.1rem 0.45rem; font-size: 0.68rem;"
                class="arcade-pill bg-emerald-100 border-emerald-400 text-emerald-900 font-black shrink-0 whitespace-nowrap"
                title="Jumlah blok optimal untuk meraih 3 Bintang"
              >
                🎯 Par: ${level.optimalBlocks} blok
              </span>
              <h3
                id="robot-level-title"
                class="arcade-display text-xs sm:text-sm font-black text-slate-900 tracking-tight leading-snug whitespace-normal"
              >
                ${escapeHtml(levelBadgeLabel)}: ${escapeHtml(level.title)} — <span id="robot-level-story" class="font-bold text-slate-700">${escapeHtml(level.story)}</span>
              </h3>
            </div>
          </div>
        </div>

        <!-- HUD Kolaborasi Kelas (ringkas di kanan) -->
        <div id="robot-coop-hud" class="${isCoop ? 'flex' : 'hidden'} items-center gap-1.5 text-xs font-bold shrink-0">
          <span id="robot-stars-coop" style="padding: 0.12rem 0.5rem; font-size: 0.72rem;" class="arcade-pill bg-amber-100 border-amber-400 text-amber-950 font-black tabular-nums whitespace-nowrap">
            ⭐ ${coopLane.collectedStars.size}/${totalStars}
          </span>
          <span id="robot-dir-badge-coop" style="padding: 0.12rem 0.5rem; font-size: 0.72rem;" class="arcade-pill bg-emerald-100 border-emerald-400 text-emerald-950 font-black hidden lg:inline whitespace-nowrap">
            🧭 ${escapeHtml(DIR_LABELS[coopLane.robotPos.dir] || 'Kanan (→)')}
          </span>
          <span id="robot-fase-progress" style="padding: 0.12rem 0.5rem; font-size: 0.72rem;" class="arcade-pill bg-slate-100 border-slate-300 text-slate-700 font-bold tabular-nums hidden xl:inline whitespace-nowrap">
            ${escapeHtml(gameState.fase.toUpperCase())}: ${faseProgress.done}/${faseProgress.total}
          </span>
          <span id="robot-legend-water" class="hidden" aria-hidden="true">${hasJump ? '🌊 Air (lompat ⚡)' : ''}</span>
        </div>

        <!-- HUD Duel 2 Tim (ringkas agar tidak menghalangi pertanyaan misi) -->
        <div id="robot-duel-hud" class="${!isCoop ? 'flex' : 'hidden'} items-center gap-1.5 shrink-0">
          <div class="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-100 border border-rose-300 whitespace-nowrap" title="Skor Tim Merah">
            <span class="text-xs font-black text-rose-800">🔴</span>
            <span id="robot-duel-score-red" class="arcade-display text-sm font-black tabular-nums text-rose-950">${gameState.duelScores.red}</span>
            <span id="robot-duel-wins-red" class="hidden xl:inline text-xs font-bold text-rose-800">(${gameState.duelWins.red}m)</span>
          </div>

          <div class="hidden xl:inline text-xs font-black text-amber-950 bg-amber-100 border border-amber-300 rounded-lg py-0.5 px-2 whitespace-nowrap" title="Poin menang & bonus efisiensi blok">
            🏆 +${DUEL_WIN_POINTS} • ≤${level.optimalBlocks}: +${DUEL_EFFICIENCY_BONUS}
          </div>

          <div class="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-100 border border-sky-300 whitespace-nowrap" title="Skor Tim Biru">
            <span id="robot-duel-wins-blue" class="hidden xl:inline text-xs font-bold text-sky-800">(${gameState.duelWins.blue}m)</span>
            <span id="robot-duel-score-blue" class="arcade-display text-sm font-black tabular-nums text-sky-950">${gameState.duelScores.blue}</span>
            <span class="text-xs font-black text-sky-800">🔵</span>
          </div>
        </div>
      </div>

      <!-- 3. MAIN INTERACTIVE WORKSPACE (~85% layar IFP) -->
      <div class="flex-1 min-h-0 w-full relative overflow-y-auto lg:overflow-hidden">

        <!-- STAGE A: KOLABORASI KELAS (Grid Persegi Murni Kiri + Panel Blok Scratch-Jr Kanan) -->
        <div
          id="robot-coop-stage"
          class="${isCoop ? 'grid' : 'hidden'} grid-cols-1 lg:grid-cols-12 gap-2 p-2 sm:p-2.5 w-full h-full min-h-0"
        >
          <!-- Kiri: Papan Labirin Bioma (7/12 lebar — besar & persegi murni otomatis penuh ruang) -->
          <div class="lg:col-span-7 arcade-card flex flex-col items-center justify-between gap-2 p-2.5 sm:p-3 min-h-0 overflow-hidden bg-white/85">
            <div class="flex-1 w-full min-h-0 flex items-center justify-center overflow-hidden p-0.5" style="container-type: size; min-height: 12rem;">
              <div
                id="robot-grid-coop"
                data-lane="coop"
                class="aspect-square mx-auto p-1.5 sm:p-2 rounded-2xl border-4 shadow-xl"
                style="${biome.boardStyle} width: min(100%, 62vh); width: min(100cqw, 100cqh); height: min(100cqw, 100cqh); max-width: 100%; max-height: 100%;"
              >
                ${buildMazeGridMarkup(level, 'coop')}
              </div>
            </div>

            <!-- Live Status / Crash Feedback Banner -->
            <div
              id="robot-status-coop"
              class="w-full px-3 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold leading-snug text-center transition-all shrink-0 shadow-sm whitespace-normal ${STATUS_TONE_CLASSES[coopLane.statusTone] || STATUS_TONE_CLASSES.neutral}"
              title="${escapeHtml(coopLane.statusText)}"
            >
              ${escapeHtml(coopLane.statusText)}
            </div>
          </div>

          <!-- Kanan: Susunan Algoritma Loop-Hug + Blok Perintah 3D (5/12 proporsional, Lower-70% Reach) -->
          <div class="lg:col-span-5 arcade-card flex flex-col justify-end gap-2.5 p-2.5 sm:p-3 min-h-0 overflow-y-auto bg-white/90" style="touch-action: manipulation;">
            <!-- Susunan Algoritma (Program Queue Strip) -->
            <div class="flex flex-col flex-1 min-h-0 bg-slate-50 rounded-2xl border-2 border-slate-200 p-2.5 gap-1.5 overflow-hidden" style="min-height: 5rem; max-height: clamp(8.5rem, 38vh, 20rem);">
              <div class="flex items-center justify-between gap-2 shrink-0">
                <span class="text-xs font-black text-violet-800 uppercase tracking-wider flex items-center gap-1">
                  📜 Susunan Algoritma Murid
                </span>
                <div class="flex items-center gap-1.5 text-xs font-black">
                  <span id="robot-block-count-coop" class="px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-slate-800 tabular-nums">
                    ${coopLane.queue.length} / ${level.maxBlocks} blok
                  </span>
                  <span id="robot-expanded-count-coop" class="px-2 py-0.5 rounded-lg bg-violet-100 border border-violet-300 text-violet-900 tabular-nums hidden sm:inline-block">
                    ${countExpandedSteps(coopLane.queue)} langkah
                  </span>
                </div>
              </div>

              <div
                id="robot-queue-coop"
                data-lane="coop"
                class="flex-1 overflow-y-auto flex flex-wrap content-start items-center gap-2 pt-1"
              >
                ${buildQueueStripMarkup('coop')}
              </div>

              <div class="text-xs text-slate-600 font-bold flex flex-wrap items-center justify-between gap-1 shrink-0 pt-1 border-t border-slate-200">
                <span>💡 Sentuh blok di antrean untuk menghapusnya.</span>
                <span id="robot-loop-tip-coop" class="text-violet-700 ${hasLoops ? '' : 'hidden'}">🔁 2×/3× memeluk blok tepat setelahnya!</span>
              </div>
            </div>

            <!-- Palet Blok Perintah 3D -->
            <div class="space-y-1.5 shrink-0">
              <div class="text-xs font-black text-slate-700 uppercase tracking-wider">
                🧱 Blok Perintah 3D (Sentuh untuk Menambah)
              </div>
              <div id="robot-palette-coop" data-lane="coop">
                ${buildCommandPaletteMarkup(level, 'coop')}
              </div>
            </div>

            <!-- Kontrol Eksekusi: Jalankan, Step Debug, Hapus 1, Ulang -->
            <div class="grid grid-cols-12 gap-1.5 shrink-0 pt-0.5 pb-1">
              <button
                type="button"
                id="btn-robot-run-coop"
                data-lane="coop"
                data-keyboard-handled="true"
                style="min-height: 40px; padding: 0.4rem 0.6rem;"
                class="col-span-5 arcade-btn arcade-btn-sm min-h-0 arcade-btn-emerald text-xs sm:text-sm whitespace-nowrap select-none touch-none"
              >
                ▶ Jalankan
              </button>

              <button
                type="button"
                id="btn-robot-step-coop"
                data-lane="coop"
                data-keyboard-handled="true"
                style="min-height: 40px; padding: 0.4rem 0.45rem;"
                class="col-span-3 arcade-btn arcade-btn-sm min-h-0 arcade-btn-amber text-xs whitespace-nowrap select-none touch-none"
                title="Jalankan 1 langkah demi 1 langkah untuk diskusi debugging guru & murid"
              >
                👣 Langkah
              </button>

              <button
                type="button"
                id="btn-robot-undo-coop"
                data-lane="coop"
                data-keyboard-handled="true"
                style="min-height: 40px; padding: 0.4rem 0.3rem;"
                class="col-span-2 arcade-btn arcade-btn-sm min-h-0 arcade-btn-white text-xs whitespace-nowrap select-none touch-none"
                title="Hapus 1 perintah terakhir"
              >
                ↩️<span class="hidden xl:inline"> Hapus 1</span>
              </button>

              <button
                type="button"
                id="btn-robot-clear-coop"
                data-lane="coop"
                data-keyboard-handled="true"
                style="min-height: 40px; padding: 0.4rem 0.3rem;"
                class="col-span-2 arcade-btn arcade-btn-sm min-h-0 arcade-btn-orange text-xs whitespace-nowrap select-none touch-none"
                title="Bersihkan seluruh antrean"
              >
                🧹<span class="hidden xl:inline"> Ulang</span>
              </button>
            </div>
          </div>
        </div>

        <!-- STAGE B: DUEL 2 TIM ANTI-CLIPPING (Split-Screen Kiri Merah vs Kanan Biru Simultan) -->
        <div
          id="robot-duel-stage"
          class="${!isCoop ? 'grid' : 'hidden'} grid-cols-1 lg:grid-cols-2 gap-2 p-2 w-full h-full min-h-0 overflow-y-auto lg:overflow-hidden"
          style="touch-action: manipulation;"
        >
          ${renderDuelTeamPanel(level, 'red')}
          ${renderDuelTeamPanel(level, 'blue')}
        </div>
      </div>

      <!-- 4. MODAL BAHAS & PETUNJUK GURU -->
      <div
        id="robot-hint-modal"
        class="hidden absolute inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="robot-hint-modal-title"
      >
        <div class="arcade-card border-4 border-amber-300 p-5 sm:p-7 max-w-2xl w-full shadow-2xl space-y-4 overflow-y-auto arcade-pop" style="max-height: 92%; background: #fffdf7;">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="w-12 h-12 rounded-2xl bg-amber-100 border-2 border-amber-400 text-amber-700 text-2xl flex items-center justify-center shrink-0">
                💡
              </div>
              <div>
                <h3 id="robot-hint-modal-title" class="arcade-display text-lg sm:text-2xl font-black text-slate-900">
                  Bahas &amp; Petunjuk Guru
                </h3>
                <span id="robot-hint-concept-tag" class="arcade-pill mt-1 bg-violet-100 text-violet-900 border-violet-300">
                  🧩 ${escapeHtml(level.conceptTag)}
                </span>
              </div>
            </div>
            <button
              type="button"
              id="btn-robot-close-hint-x"
              class="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-black cursor-pointer"
              aria-label="Tutup jendela petunjuk"
            >
              ✕
            </button>
          </div>

          <!-- Penjelasan Konsep -->
          <div class="bg-amber-50 p-4 rounded-2xl border-2 border-amber-200 space-y-1.5">
            <div class="text-xs font-black text-amber-800 uppercase tracking-widest">
              📘 Panduan Diskusi Algoritma untuk Murid
            </div>
            <p id="robot-hint-concept-text" class="text-sm sm:text-base font-bold text-slate-800 leading-relaxed">
              ${escapeHtml(level.conceptHint)}
            </p>
          </div>

          <!-- Target Efisiensi Blok (Par) -->
          <div id="robot-hint-par" class="bg-emerald-50 p-3.5 rounded-2xl border-2 border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-extrabold text-emerald-900">
            <span>🎯 Target Optimal (3 Bintang): ≤ ${level.optimalBlocks} blok perintah</span>
            <span class="text-slate-600">Batas Maksimal: ${level.maxBlocks} blok</span>
          </div>

          <!-- Tombol Terkunci Guru: Tampilkan Contoh Algoritma -->
          <div class="bg-violet-50 p-4 rounded-2xl border-2 border-violet-200 space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-black text-violet-900 uppercase tracking-wider">
                🔑 Kunci Demo Guru (Opsional)
              </span>
              <button
                type="button"
                id="btn-robot-show-solution"
                class="arcade-btn arcade-btn-sm arcade-btn-violet text-xs"
              >
                👀 Tampilkan Contoh Algoritma
              </button>
            </div>

            <div id="robot-hint-solution-box" class="hidden space-y-3 pt-1">
              <div id="robot-hint-solution-chips" class="flex flex-wrap gap-1.5"></div>

              <!-- Pemilih Jalur Khusus Mode Duel agar Guru bebas memilih tim tujuan demo -->
              <div id="robot-demo-lane-picker" class="hidden flex-wrap items-center gap-2 bg-white p-2.5 rounded-xl border border-violet-200">
                <span class="text-xs font-black text-slate-700">Muat Demo ke:</span>
                <button type="button" data-demo-lane="red" class="px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer bg-rose-600 text-white border-rose-700">🔴 Tim Merah</button>
                <button type="button" data-demo-lane="blue" class="px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer bg-white text-slate-700 border-slate-300">🔵 Tim Biru</button>
                <button type="button" data-demo-lane="both" class="px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer bg-white text-slate-700 border-slate-300">⚔️ Kedua Tim</button>
              </div>

              <button
                type="button"
                id="btn-robot-load-solution"
                class="arcade-btn arcade-btn-emerald w-full text-xs sm:text-sm"
              >
                📥 Muat Contoh Algoritma ke Antrean (Untuk Demo Guru)
              </button>
            </div>
          </div>

          <button
            type="button"
            id="btn-robot-close-hint"
            class="arcade-btn arcade-btn-white w-full text-sm"
          >
            Tutup &amp; Kembali ke Labirin
          </button>
        </div>
      </div>

      <!-- 5. MODAL KEMENANGAN CERAH (PODIUM JUARA & REKAP FORMATIF) -->
      <div
        id="robot-victory-modal"
        class="hidden absolute inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="robot-victory-title"
      >
        <div id="robot-victory-content" class="w-full max-w-3xl overflow-y-auto" style="max-height: 94%;">
          <div class="arcade-card p-6 text-center space-y-4">
            <div id="robot-victory-stars" class="text-4xl tracking-wider">⭐⭐⭐</div>
            <h3 id="robot-victory-title" class="arcade-display text-2xl font-black text-emerald-700">MISI ROBOT BERHASIL!</h3>
            <p id="robot-victory-subtitle" class="text-sm font-bold text-slate-600">Algoritma murid sukses memandu Robot Garuda ke bendera tujuan!</p>
            <div id="robot-victory-stats"></div>
            <p id="robot-victory-concept-text" class="text-sm text-slate-700"></p>
            <div class="flex flex-wrap justify-center gap-2">
              <button type="button" id="btn-robot-next-level" class="arcade-btn arcade-btn-emerald">➡️ Lanjut ke Level Berikutnya</button>
              <button type="button" id="btn-robot-copy-recap" class="arcade-btn arcade-btn-amber">📋 Salin Rekap Nilai</button>
              <button type="button" id="btn-robot-replay-level" class="arcade-btn arcade-btn-sky">🔄 Coba Optimalkan Lagi</button>
              <button type="button" id="btn-robot-close-victory" class="arcade-btn arcade-btn-white arcade-btn-sm">Tutup Overlay</button>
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

export function initRobotMaze() {
  teardownRuntime();

  const level = getCurrentLevel();
  gameState.fase = level.fase || gameState.fase;
  gameState.levelId = level.id;

  robotAbortController = new AbortController();
  const signal = robotAbortController.signal;

  setupStaticListeners(signal);
  syncSelectorsUI();
  syncModeUI();
  loadLevelIntoAllLanes(level, { clearQueues: true });
}

function setupStaticListeners(signal) {
  const opts = signal ? { signal } : undefined;

  // Toggle Mode: Kolaborasi vs Duel 2 Tim
  const btnCoop = document.getElementById('btn-robot-mode-coop');
  const btnDuel = document.getElementById('btn-robot-mode-duel');

  if (btnCoop) {
    btnCoop.addEventListener('click', () => {
      if (gameState.mode === 'coop') return;
      gameState.mode = 'coop';
      try { sfx.playClick(); } catch (_) {}
      stopAllLanes();
      syncModeUI();
      loadLevelIntoAllLanes(getCurrentLevel(), { clearQueues: false });
    }, opts);
  }

  if (btnDuel) {
    btnDuel.addEventListener('click', () => {
      if (gameState.mode === 'duel') return;
      gameState.mode = 'duel';
      try { sfx.playClick(); } catch (_) {}
      stopAllLanes();
      syncModeUI();
      loadLevelIntoAllLanes(getCurrentLevel(), { clearQueues: false });
    }, opts);
  }

  // Selector Fase -> perbarui daftar Level 1–8 & Bioma Dunia
  const faseSelect = document.getElementById('robot-fase-select');
  if (faseSelect) {
    faseSelect.addEventListener('change', (e) => {
      gameState.fase = e.target.value;
      gameState.customLevel = null;
      const levels = typeof getRobotLevelsByFase === 'function' ? getRobotLevelsByFase(gameState.fase) : [];
      const nextLevel = Array.isArray(levels) && levels.length > 0 ? levels[0] : getSafeInitialLevel(gameState.fase);
      gameState.levelId = nextLevel.id;
      try { sfx.playClick(); } catch (_) {}
      syncSelectorsUI();
      loadLevelIntoAllLanes(nextLevel, { clearQueues: true });
    }, opts);
  }

  // Selector Level -> muat level terpilih
  const levelSelect = document.getElementById('robot-level-select');
  if (levelSelect) {
    levelSelect.addEventListener('change', (e) => {
      const selectedId = e.target.value;
      let nextLevel;
      if (gameState.customLevel && gameState.customLevel.id === selectedId) {
        nextLevel = gameState.customLevel;
      } else {
        gameState.customLevel = null;
        nextLevel = getRobotLevel(selectedId);
      }
      gameState.levelId = nextLevel.id;
      gameState.fase = nextLevel.fase || gameState.fase;
      try { sfx.playClick(); } catch (_) {}
      syncSelectorsUI();
      loadLevelIntoAllLanes(nextLevel, { clearQueues: true });
    }, opts);
  }

  // Tombol 🎲 Tantangan Acak (Generator Prosedural BFS)
  const randomBtn = document.getElementById('btn-robot-random');
  if (randomBtn) {
    randomBtn.addEventListener('click', () => {
      try { sfx.playDice(); } catch (_) {}
      const randLevel = generateRandomRobotLevel(gameState.fase);
      gameState.customLevel = randLevel;
      gameState.levelId = randLevel.id;
      gameState.fase = randLevel.fase;
      syncSelectorsUI();
      loadLevelIntoAllLanes(randLevel, { clearQueues: true });
      const activeKeys = gameState.mode === 'duel' ? ['red', 'blue'] : ['coop'];
      activeKeys.forEach((lk) => {
        setLaneStatus(
          lk,
          `🎲 Labirin Acak baru siap! Target optimal: ≤ ${randLevel.optimalBlocks} blok untuk 3 Bintang!`,
          'debug'
        );
      });
    }, opts);
  }

  // Tombol 🔊 Baca Cerita Misi (Web Speech id-ID)
  const speakBtn = document.getElementById('btn-robot-speak');
  if (speakBtn) {
    speakBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      speakMissionStory(getCurrentLevel(), true);
    }, opts);
  }

  // Tombol Reset Level di Toolbar
  const resetBtn = document.getElementById('btn-robot-reset-level');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      loadLevelIntoAllLanes(getCurrentLevel(), { clearQueues: true });
    }, opts);
  }

  // Tombol Modal Petunjuk Guru
  const hintBtn = document.getElementById('btn-robot-hint');
  if (hintBtn) {
    hintBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      openHintModal();
    }, opts);
  }

  const closeHintBtn = document.getElementById('btn-robot-close-hint');
  const closeHintX = document.getElementById('btn-robot-close-hint-x');
  if (closeHintBtn) closeHintBtn.addEventListener('click', closeHintModal, opts);
  if (closeHintX) closeHintX.addEventListener('click', closeHintModal, opts);

  const showSolutionBtn = document.getElementById('btn-robot-show-solution');
  if (showSolutionBtn) {
    showSolutionBtn.addEventListener('click', () => {
      try { sfx.playClick(); } catch (_) {}
      revealSampleSolutionInHintModal();
    }, opts);
  }

  const demoLanePicker = document.getElementById('robot-demo-lane-picker');
  if (demoLanePicker) {
    demoLanePicker.addEventListener('click', (e) => {
      const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-demo-lane]') : null;
      if (!btn) return;
      const laneChoice = btn.getAttribute('data-demo-lane');
      if (laneChoice === 'red' || laneChoice === 'blue' || laneChoice === 'both') {
        gameState.demoTargetLane = laneChoice;
        try { sfx.playClick(); } catch (_) {}
        syncDemoLanePickerUI();
      }
    }, opts);
  }

  const loadSolutionBtn = document.getElementById('btn-robot-load-solution');
  if (loadSolutionBtn) {
    loadSolutionBtn.addEventListener('click', () => {
      try { sfx.playPop(); } catch (_) {}
      loadSampleSolutionForDemo();
    }, opts);
  }

  // Delegasi klik untuk Modal Kemenangan (tetap aktif meski podium di-render ulang)
  const victoryModal = document.getElementById('robot-victory-modal');
  if (victoryModal) {
    victoryModal.addEventListener('click', (e) => {
      const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('button') : null;
      if (!btn) return;
      if (btn.id === 'btn-robot-next-level') {
        try { sfx.playClick(); } catch (_) {}
        advanceToNextLevel();
      } else if (btn.id === 'btn-robot-replay-level') {
        try { sfx.playClick(); } catch (_) {}
        victoryModal.classList.add('hidden');
        loadLevelIntoAllLanes(getCurrentLevel(), { clearQueues: true });
      } else if (btn.id === 'btn-robot-close-victory') {
        try { sfx.playClick(); } catch (_) {}
        victoryModal.classList.add('hidden');
      } else if (btn.id === 'btn-robot-copy-recap') {
        copyFormativeRecap();
      }
    }, opts);
  }

  // Kontrol per Lane (Run, Step Debug, Undo, Clear) dengan multi-touch pointerdown!
  ['coop', 'red', 'blue'].forEach((laneKey) => {
    const runBtn = document.getElementById(`btn-robot-run-${laneKey}`);
    const undoBtn = document.getElementById(`btn-robot-undo-${laneKey}`);
    const clearBtn = document.getElementById(`btn-robot-clear-${laneKey}`);

    bindTouchAction(runBtn, () => {
      if (laneKey === 'red' || laneKey === 'blue') gameState.activeDuelLane = laneKey;
      const lane = gameState.lanes[laneKey];
      if (lane && lane.isRunning) {
        stopLaneExecution(laneKey, true);
        try { sfx.playClick(); } catch (_) {}
      } else {
        runLaneProgram(laneKey);
      }
    }, signal);

    bindTouchAction(undoBtn, () => {
      if (laneKey === 'red' || laneKey === 'blue') gameState.activeDuelLane = laneKey;
      undoLastCommand(laneKey);
    }, signal);

    bindTouchAction(clearBtn, () => {
      if (laneKey === 'red' || laneKey === 'blue') gameState.activeDuelLane = laneKey;
      clearLaneQueue(laneKey);
    }, signal);
  });

  // Tombol Step Debug khusus Kolaborasi Kelas
  const stepBtn = document.getElementById('btn-robot-step-coop');
  bindTouchAction(stepBtn, () => {
    stepDebugLane('coop');
  }, signal);

  // Delegasi multi-touch pointerdown + keyboard + fallback click untuk Palet Blok & Chip Antrean
  ['coop', 'red', 'blue'].forEach((laneKey) => {
    const paletteEl = document.getElementById(`robot-palette-${laneKey}`);
    const queueEl = document.getElementById(`robot-queue-${laneKey}`);

    if (paletteEl) {
      setupDelegatedContainerEvents(paletteEl, '[data-robot-cmd]', (btn) => {
        const cmd = btn.getAttribute('data-robot-cmd');
        const lane = btn.getAttribute('data-lane') || laneKey;
        if (lane === 'red' || lane === 'blue') gameState.activeDuelLane = lane;
        if (cmd) addCommandToLane(lane, cmd);
      }, signal);
    }

    if (queueEl) {
      setupDelegatedContainerEvents(queueEl, '[data-queue-chip="true"]', (chip) => {
        const idx = parseInt(chip.getAttribute('data-cmd-idx') || '-1', 10);
        const lane = chip.getAttribute('data-lane') || laneKey;
        if (lane === 'red' || lane === 'blue') gameState.activeDuelLane = lane;
        if (idx >= 0) removeCommandAt(lane, idx);
      }, signal);
    }
  });
}

function setupDelegatedContainerEvents(container, selector, onActivate, signal) {
  const opts = signal ? { signal } : undefined;

  container.addEventListener('pointerdown', (e) => {
    const target = e.target && typeof e.target.closest === 'function' ? e.target.closest(selector) : null;
    if (!target || target.disabled) return;
    e.preventDefault();
    _pointerTimestamps.set(target, Date.now());
    onActivate(target);
  }, opts);

  container.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const target = e.target && typeof e.target.closest === 'function' ? e.target.closest(selector) : null;
    if (!target || target.disabled) return;
    e.preventDefault();
    _pointerTimestamps.set(target, Date.now());
    onActivate(target);
  }, opts);

  container.addEventListener('click', (e) => {
    const target = e.target && typeof e.target.closest === 'function' ? e.target.closest(selector) : null;
    if (!target || target.disabled) return;
    const lastTs = _pointerTimestamps.get(target) || 0;
    if (Date.now() - lastTs < 450) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    onActivate(target);
  }, opts);
}

// ============================================================================
// SINKRONISASI UI, BIOMA & PEMUATAN LEVEL
// ============================================================================

function syncSelectorsUI() {
  const faseSelect = document.getElementById('robot-fase-select');
  if (faseSelect) faseSelect.value = gameState.fase;

  const levelSelect = document.getElementById('robot-level-select');
  if (levelSelect) {
    levelSelect.innerHTML = buildLevelOptionsHtml(gameState.fase, gameState.levelId);
    levelSelect.value = gameState.levelId;
  }

  const progressEl = document.getElementById('robot-fase-progress');
  if (progressEl) {
    const prog = countCompletedInFase(gameState.fase);
    progressEl.textContent = `Progres ${gameState.fase.toUpperCase()}: ${prog.done}/${prog.total} level`;
  }
}

function syncModeUI() {
  const isCoop = gameState.mode === 'coop';
  const root = document.getElementById('robot-maze-root');
  if (root) root.setAttribute('data-mode', gameState.mode);

  const btnCoop = document.getElementById('btn-robot-mode-coop');
  const btnDuel = document.getElementById('btn-robot-mode-duel');
  if (btnCoop) btnCoop.className = `px-2 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer whitespace-nowrap ${isCoop ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}`;
  if (btnDuel) btnDuel.className = `px-2 py-1 rounded-lg text-xs font-black border transition-all cursor-pointer whitespace-nowrap ${!isCoop ? PILL_ACTIVE_MODE : PILL_INACTIVE_MODE}`;

  const coopHud = document.getElementById('robot-coop-hud');
  const duelHud = document.getElementById('robot-duel-hud');
  if (coopHud) {
    coopHud.classList.toggle('hidden', !isCoop);
    coopHud.classList.toggle('flex', isCoop);
  }
  if (duelHud) {
    duelHud.classList.toggle('hidden', isCoop);
    duelHud.classList.toggle('flex', !isCoop);
  }

  const coopStage = document.getElementById('robot-coop-stage');
  const duelStage = document.getElementById('robot-duel-stage');
  if (coopStage) {
    coopStage.classList.toggle('hidden', !isCoop);
    coopStage.classList.toggle('grid', isCoop);
  }
  if (duelStage) {
    duelStage.classList.toggle('hidden', isCoop);
    duelStage.classList.toggle('grid', !isCoop);
  }

  updateDuelScoreHUD();
}

function syncBiomeVisuals(level) {
  const biome = getBiomeForLevel(level);
  const root = document.getElementById('robot-maze-root');
  if (root) {
    root.setAttribute('style', biome.stageStyle);
  }

  const biomeBadge = document.getElementById('robot-biome-badge');
  if (biomeBadge) {
    biomeBadge.className = `arcade-pill border font-black hidden xl:inline whitespace-nowrap ${biome.badgeClass}`;
    biomeBadge.textContent = `${biome.icon} ${biome.name}`;
  }

  ['coop', 'red', 'blue'].forEach((laneKey) => {
    const gridEl = document.getElementById(`robot-grid-${laneKey}`);
    if (gridEl) {
      const fallbackWidth = laneKey === 'coop' ? 'min(100%, 62vh)' : 'min(100%, 56vh)';
      const sizeStyle = `width: ${fallbackWidth}; width: min(100cqw, 100cqh); height: min(100cqw, 100cqh); max-width: 100%; max-height: 100%;`;
      gridEl.setAttribute('style', `${biome.boardStyle} ${sizeStyle}`);
    }
  });
}

function loadLevelIntoAllLanes(level, options = {}) {
  const clearQueues = options.clearQueues !== false;
  stopAllLanes();
  try {
    if (typeof sfx.stopSpeech === 'function') sfx.stopSpeech();
  } catch (_) {}

  gameState.levelId = level.id;
  gameState.fase = level.fase || gameState.fase;
  gameState.duelRoundWinner = null;
  gameState.duelRoundBreakdown = null;
  gameState.solutionRevealed = false;

  document.getElementById('robot-victory-modal')?.classList.add('hidden');
  document.getElementById('robot-hint-modal')?.classList.add('hidden');

  const root = document.getElementById('robot-maze-root');
  if (root) {
    root.setAttribute('data-fase', gameState.fase);
    root.setAttribute('data-level-id', level.id);
  }

  syncBiomeVisuals(level);

  // Perbarui Banner Misi & Target Optimal
  const conceptBadge = document.getElementById('robot-concept-badge');
  const titleEl = document.getElementById('robot-level-title');
  const parEl = document.getElementById('robot-par-badge');
  const levelBadgeLabel = level.isRandom ? '🎲 Tantangan Acak' : `Level ${level.number}`;

  if (conceptBadge) conceptBadge.textContent = `🧩 ${level.conceptTag}`;
  if (titleEl) {
    titleEl.innerHTML = `${escapeHtml(levelBadgeLabel)}: ${escapeHtml(level.title)} — <span id="robot-level-story" class="font-bold text-slate-700">${escapeHtml(level.story)}</span>`;
  }
  if (parEl) parEl.textContent = `🎯 Par: ${level.optimalBlocks} blok`;

  const duelHudCenter = document.querySelector('#robot-duel-hud > div:nth-child(2)');
  if (duelHudCenter) {
    duelHudCenter.textContent = `🏆 +${DUEL_WIN_POINTS} • ≤${level.optimalBlocks}: +${DUEL_EFFICIENCY_BONUS}`;
  }

  const allowed = getAllowedCommandsForLevel(level);
  const hasLoops = allowed.includes('LOOP2') || allowed.includes('LOOP3');
  const hasJump = allowed.includes('JUMP');
  document.getElementById('robot-loop-tip-coop')?.classList.toggle('hidden', !hasLoops);
  document.getElementById('robot-legend-water')?.classList.toggle('hidden', !hasJump);

  // Reset setiap jalur & render ulang papan + palet + antrean
  ['coop', 'red', 'blue'].forEach((laneKey) => {
    const prevQueue = !clearQueues && gameState.lanes[laneKey]
      ? gameState.lanes[laneKey].queue.filter((cmd) => allowed.includes(cmd)).slice(0, level.maxBlocks)
      : [];
    const fresh = createLaneState(level);
    fresh.queue = prevQueue;
    gameState.lanes[laneKey] = fresh;

    const paletteEl = document.getElementById(`robot-palette-${laneKey}`);
    if (paletteEl) {
      paletteEl.innerHTML = buildCommandPaletteMarkup(level, laneKey);
    }

    renderLaneGrid(laneKey);
    renderLaneQueueAndCounts(laneKey);
    updateLaneRunButtonUI(laneKey);
    updateLaneStatusUI(laneKey);
  });

  syncSelectorsUI();
  updateDuelScoreHUD();
}

function resetLaneRobotToStart(laneKey) {
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane) return;
  const start = level.start || { r: 0, c: 0, dir: 'E' };
  const dir = DIR_ANGLES[start.dir] !== undefined ? start.dir : 'E';

  lane.robotPos = { r: start.r, c: start.c, dir };
  lane.visualAngle = DIR_ANGLES[dir] || 0;
  lane.collectedStars = new Set();
  lane.isCrashed = false;
  lane.isJumping = false;
  lane.isHappy = false;
  lane.speechText = 'Ayo jalan!';
  lane.activeSourceIndex = -1;
  lane.activeLoopIndex = -1;
  lane.stepSession = null;

  renderLaneGrid(laneKey);
  renderLaneQueueAndCounts(laneKey);
}

function renderLaneGrid(laneKey) {
  const level = getCurrentLevel();
  const gridEl = document.getElementById(`robot-grid-${laneKey}`);
  if (gridEl) {
    gridEl.innerHTML = buildMazeGridMarkup(level, laneKey);
  }
  updateLaneStarsAndDirectionUI(laneKey);
}

function updateRobotSpriteDOM(laneKey) {
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane) return;

  const spriteEl = document.getElementById(`robot-sprite-${laneKey}`);
  const rotatorEl = document.getElementById(`robot-sprite-rotator-${laneKey}`);
  if (!spriteEl || !rotatorEl) {
    renderLaneGrid(laneKey);
    return;
  }

  const rows = Number(level.rows) || level.grid.length || 5;
  const cols = Number(level.cols) || (level.grid[0] ? level.grid[0].length : 5);
  const pos = lane.robotPos;
  const theme = LANE_THEMES[laneKey] || LANE_THEMES.coop;

  spriteEl.setAttribute('data-r', String(pos.r));
  spriteEl.setAttribute('data-c', String(pos.c));
  spriteEl.setAttribute('data-dir', pos.dir);
  spriteEl.style.left = `${((pos.c / cols) * 100).toFixed(4)}%`;
  spriteEl.style.top = `${((pos.r / rows) * 100).toFixed(4)}%`;

  // Perbarui balon ucapan dinamis
  const speechEl = document.getElementById(`robot-speech-${laneKey}`);
  if (speechEl) {
    const speechToneCls = lane.isCrashed
      ? 'bg-rose-50 border-rose-400 text-rose-900'
      : (lane.isHappy ? 'bg-amber-50 border-amber-400 text-amber-950' : 'bg-white border-sky-300 text-slate-900');
    speechEl.className = `absolute left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full border-2 font-black whitespace-nowrap shadow-md z-40 transition-all duration-200 ${speechToneCls}`;
    speechEl.style.top = pos.r === 0 ? '94%' : '';
    speechEl.style.bottom = pos.r === 0 ? '' : '94%';
    speechEl.style.fontSize = '0.68rem';
    speechEl.style.lineHeight = '1.15';
    speechEl.textContent = lane.speechText || 'Ayo jalan!';
  }

  const jumpCls = lane.isJumping ? 'scale-125 -translate-y-2' : 'scale-100';
  const crashRingCls = lane.isCrashed ? 'ring-4 ring-rose-500 rounded-2xl bg-rose-500/25' : '';
  rotatorEl.className = `w-full h-full flex items-center justify-center transition-transform duration-200 ease-out ${jumpCls} ${crashRingCls}`;
  rotatorEl.style.transform = `rotate(${lane.visualAngle}deg)`;
  rotatorEl.style.filter = `drop-shadow(0 3px 6px ${theme.robotGlow})`;
  rotatorEl.innerHTML = renderRobotSvg(laneKey, {
    isCrashed: lane.isCrashed,
    isJumping: lane.isJumping,
    isHappy: lane.isHappy
  });

  updateLaneStarsAndDirectionUI(laneKey);
}

function updateLaneStarsAndDirectionUI(laneKey) {
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane) return;
  const totalStars = countGridStars(level);

  const starsEl = document.getElementById(`robot-stars-${laneKey}`);
  if (starsEl) {
    starsEl.textContent = `⭐ ${lane.collectedStars.size}/${totalStars}`;
  }

  if (laneKey === 'coop') {
    const dirBadge = document.getElementById('robot-dir-badge-coop');
    if (dirBadge) {
      dirBadge.textContent = `🧭 ${DIR_LABELS[lane.robotPos.dir] || 'Kanan (→)'}`;
    }
  }
}

function renderLaneQueueAndCounts(laneKey) {
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane) return;

  const queueEl = document.getElementById(`robot-queue-${laneKey}`);
  if (queueEl) {
    queueEl.innerHTML = buildQueueStripMarkup(laneKey);
  }

  const countEl = document.getElementById(`robot-block-count-${laneKey}`);
  if (countEl) {
    const isOverPar = lane.queue.length > level.optimalBlocks;
    const isFull = lane.queue.length >= level.maxBlocks;
    countEl.textContent = laneKey === 'coop'
      ? `${lane.queue.length} / ${level.maxBlocks} blok`
      : `${lane.queue.length}/${level.maxBlocks} blok`;
    countEl.className = isFull
      ? 'px-2 py-0.5 rounded-lg bg-rose-100 border border-rose-400 text-rose-900 tabular-nums'
      : (isOverPar
        ? 'px-2 py-0.5 rounded-lg bg-amber-100 border border-amber-400 text-amber-900 tabular-nums'
        : 'px-2 py-0.5 rounded-lg bg-white border border-slate-300 text-slate-800 tabular-nums');
  }

  const expandedEl = document.getElementById(`robot-expanded-count-${laneKey}`);
  if (expandedEl) {
    expandedEl.textContent = `${countExpandedSteps(lane.queue)} langkah`;
  }
}

function setLaneStatus(laneKey, text, tone = 'neutral') {
  const lane = gameState.lanes[laneKey];
  if (!lane) return;
  lane.statusText = text;
  lane.statusTone = tone;
  updateLaneStatusUI(laneKey);
}

function updateLaneStatusUI(laneKey) {
  const lane = gameState.lanes[laneKey];
  const el = document.getElementById(`robot-status-${laneKey}`);
  if (!lane || !el) return;
  const toneCls = STATUS_TONE_CLASSES[lane.statusTone] || STATUS_TONE_CLASSES.neutral;
  const baseCls = laneKey === 'coop'
    ? 'w-full px-3 py-1.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold leading-snug text-center transition-all shrink-0 shadow-sm whitespace-normal'
    : 'w-full px-2.5 py-1.5 rounded-xl border text-xs font-bold leading-snug text-center shrink-0 whitespace-normal';
  el.className = `${baseCls} ${toneCls}`;
  el.title = lane.statusText || '';
  el.textContent = lane.statusText;
}

function updateLaneRunButtonUI(laneKey) {
  const lane = gameState.lanes[laneKey];
  const btn = document.getElementById(`btn-robot-run-${laneKey}`);
  if (!lane || !btn) return;

  if (lane.isRunning) {
    btn.textContent = '⏹ Berhenti';
    btn.className = laneKey === 'coop'
      ? 'col-span-5 arcade-btn arcade-btn-sm min-h-0 arcade-btn-red text-xs sm:text-sm whitespace-nowrap select-none touch-none'
      : 'col-span-6 arcade-btn arcade-btn-sm min-h-0 arcade-btn-amber text-xs whitespace-nowrap select-none touch-none';
  } else {
    btn.textContent = '▶ Jalankan';
    if (laneKey === 'coop') {
      btn.className = 'col-span-5 arcade-btn arcade-btn-sm min-h-0 arcade-btn-emerald text-xs sm:text-sm whitespace-nowrap select-none touch-none';
    } else if (laneKey === 'red') {
      btn.className = 'col-span-6 arcade-btn arcade-btn-sm min-h-0 arcade-btn-red text-xs whitespace-nowrap select-none touch-none';
    } else {
      btn.className = 'col-span-6 arcade-btn arcade-btn-sm min-h-0 arcade-btn-blue text-xs whitespace-nowrap select-none touch-none';
    }
  }
}

function updateDuelScoreHUD() {
  const redScore = document.getElementById('robot-duel-score-red');
  const blueScore = document.getElementById('robot-duel-score-blue');
  const redWins = document.getElementById('robot-duel-wins-red');
  const blueWins = document.getElementById('robot-duel-wins-blue');

  if (redScore) redScore.textContent = String(gameState.duelScores.red);
  if (blueScore) blueScore.textContent = String(gameState.duelScores.blue);
  if (redWins) redWins.textContent = `(${gameState.duelWins.red}m)`;
  if (blueWins) blueWins.textContent = `(${gameState.duelWins.blue}m)`;
}

// ============================================================================
// EDIT ANTREAN ALGORITMA (Tambah, Hapus 1, Hapus Chip, Ulang)
// ============================================================================

function addCommandToLane(laneKey, cmd) {
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane || !CMD_META[cmd]) return;

  const allowed = getAllowedCommandsForLevel(level);
  if (!allowed.includes(cmd)) return;

  // Jika sedang jalan atau step-debug, hentikan jalur ini saja (tidak mengganggu tim lawan!)
  if (lane.isRunning || lane.stepSession) {
    stopLaneExecution(laneKey, true);
  }

  if (lane.queue.length >= level.maxBlocks) {
    try { sfx.playWrong(); } catch (_) {}
    setLaneStatus(laneKey, `⚠️ Maksimal ${level.maxBlocks} blok perintah! Hapus sebagian atau pakai blok 🔁 Ulangi.`, 'error');
    return;
  }

  lane.queue.push(cmd);
  lane.speechText = cmd === 'LOOP2' || cmd === 'LOOP3' ? 'Pilih blok! 🔁' : 'Siap jalan!';
  try {
    if (typeof sfx.playSnap === 'function') sfx.playSnap();
    else sfx.playClick();
  } catch (_) {}
  renderLaneQueueAndCounts(laneKey);
  updateRobotSpriteDOM(laneKey);

  if (cmd === 'LOOP2' || cmd === 'LOOP3') {
    setLaneStatus(laneKey, `🔁 Blok ${CMD_META[cmd].label} siap memeluk — sentuh perintah yang ingin diulang!`, 'debug');
  } else {
    setLaneStatus(laneKey, `✅ ${lane.queue.length} blok tersusun. Sentuh ▶ Jalankan untuk menguji!`, 'neutral');
  }
}

function removeCommandAt(laneKey, idx) {
  const lane = gameState.lanes[laneKey];
  if (!lane || idx < 0 || idx >= lane.queue.length) return;

  if (lane.isRunning || lane.stepSession) {
    stopLaneExecution(laneKey, true);
  }

  lane.queue.splice(idx, 1);
  try { sfx.playClick(); } catch (_) {}
  renderLaneQueueAndCounts(laneKey);
  setLaneStatus(
    laneKey,
    lane.queue.length > 0
      ? `Blok langkah ke-${idx + 1} dihapus (${lane.queue.length} blok tersisa).`
      : 'Antrean kosong. Susun blok perintah untuk mulai!',
    'neutral'
  );
}

function undoLastCommand(laneKey) {
  const lane = gameState.lanes[laneKey];
  if (!lane) return;
  if (lane.queue.length === 0) {
    try { sfx.playClick(); } catch (_) {}
    return;
  }
  removeCommandAt(laneKey, lane.queue.length - 1);
}

function clearLaneQueue(laneKey) {
  const lane = gameState.lanes[laneKey];
  if (!lane) return;

  stopLaneExecution(laneKey, false);
  lane.queue = [];
  resetLaneRobotToStart(laneKey);
  try { sfx.playClick(); } catch (_) {}
  setLaneStatus(laneKey, '🧹 Algoritma dibersihkan. Ayo susun rencana baru!', 'neutral');
}

// ============================================================================
// EKSEKUSI ALGORITMA (ANIMASI LANGKAH-PER-LANGKAH, RICH SFX & STEP DEBUG)
// ============================================================================

function stopLaneExecution(laneKey, resetRobot = false) {
  const lane = gameState.lanes[laneKey];
  if (!lane) return;

  cancelScheduledTimeout(lane.stepTimerId);
  cancelScheduledTimeout(lane.victoryTimerId);
  lane.stepTimerId = null;
  lane.victoryTimerId = null;
  lane.isRunning = false;
  lane.stepSession = null;

  updateLaneRunButtonUI(laneKey);
  if (resetRobot) {
    resetLaneRobotToStart(laneKey);
  }
}

function stopAllLanes() {
  ['coop', 'red', 'blue'].forEach((laneKey) => {
    stopLaneExecution(laneKey, false);
  });
}

function findActiveLoopPrefixIndex(queue, sourceIndex) {
  if (!Array.isArray(queue) || sourceIndex <= 0) return -1;
  const prev = queue[sourceIndex - 1];
  if (prev === 'LOOP2' || prev === 'LOOP3') {
    return sourceIndex - 1;
  }
  return -1;
}

function spawnStarBurstFx(laneKey, r, c) {
  const level = getCurrentLevel();
  const fxLayer = document.getElementById(`robot-fx-layer-${laneKey}`);
  if (!fxLayer) return;

  const rows = Number(level.rows) || level.grid.length || 5;
  const cols = Number(level.cols) || (level.grid[0] ? level.grid[0].length : 5);
  const cxPct = ((c + 0.5) / cols) * 100;
  const cyPct = ((r + 0.5) / rows) * 100;

  const burst = document.createElement('div');
  burst.className = 'absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border-4 border-amber-400 bg-amber-300/35 transition-all duration-300 ease-out';
  burst.style.left = `${cxPct.toFixed(2)}%`;
  burst.style.top = `${cyPct.toFixed(2)}%`;
  burst.style.transform = 'translate(-50%, -50%) scale(0.4)';
  burst.style.opacity = '1';
  fxLayer.appendChild(burst);

  scheduleTimeout(() => {
    burst.style.transform = 'translate(-50%, -50%) scale(1.9)';
    burst.style.opacity = '0';
  }, 16);

  scheduleTimeout(() => {
    if (burst.parentNode) burst.remove();
  }, 360);

  // Partikel bintang GPU & teks +⭐ dari arcade-fx
  const spriteEl = document.getElementById(`robot-sprite-${laneKey}`);
  if (spriteEl) {
    try {
      runTrackedArcadeFx(() => {
        spawnBurst(spriteEl, { kind: 'stars', count: 10 });
        spawnFloatText(spriteEl, '+⭐', { tone: 'combo' });
      });
    } catch (_) {}
  }
}

function triggerGridShake(laneKey) {
  const gridEl = document.getElementById(`robot-grid-${laneKey}`);
  if (!gridEl) return;
  gridEl.classList.remove('arcade-wiggle');
  gridEl.classList.add('ring-4', 'ring-rose-500', 'arcade-wiggle');
  scheduleTimeout(() => {
    gridEl.classList.remove('ring-4', 'ring-rose-500', 'arcade-wiggle');
  }, 440);
}

function resolveSpeechForStep(step) {
  if (step.crashed) {
    const reason = String(step.crashReason || '');
    if (/air/i.test(reason)) return 'Byur! Air!';
    if (/batas/i.test(reason)) return 'Ups, tepi!';
    return 'Ups, batu!';
  }
  if (step.collectedStarKey) return 'Hore! ⭐';
  if (step.reachedGoal) return 'Sampai! 🏁';
  if (step.cmd === 'JUMP') return 'Lompat! ⚡';
  if (step.cmd === 'LEFT') return 'Belok kiri!';
  if (step.cmd === 'RIGHT') return 'Belok kanan!';
  return 'Maju! ⬆️';
}

function applySimulationStep(laneKey, step, totalSteps) {
  const lane = gameState.lanes[laneKey];
  if (!lane || !step) return;

  const prevPos = lane.robotPos;
  const stepIdx = typeof step.stepIndex === 'number' ? step.stepIndex : 0;

  lane.activeSourceIndex = typeof step.sourceIndex === 'number' ? step.sourceIndex : -1;
  lane.activeLoopIndex = findActiveLoopPrefixIndex(lane.queue, lane.activeSourceIndex);
  lane.visualAngle = computeNextVisualAngle(lane.visualAngle, prevPos.dir, step.dir, step.cmd);
  lane.robotPos = { r: step.r, c: step.c, dir: step.dir };
  lane.isCrashed = Boolean(step.crashed);
  lane.isJumping = step.cmd === 'JUMP' && !step.crashed;
  lane.isHappy = !step.crashed && Boolean(step.collectedStarKey || step.reachedGoal);
  lane.speechText = resolveSpeechForStep(step);

  // Efek suara kaya & partikel
  if (step.crashed) {
    const isWaterCrash = /air/i.test(String(step.crashReason || ''));
    try {
      if (isWaterCrash && typeof sfx.playSplash === 'function') {
        sfx.playSplash();
      } else {
        sfx.playWrong();
      }
    } catch (_) {}
    triggerGridShake(laneKey);
  } else {
    try {
      if (step.cmd === 'JUMP' && typeof sfx.playBounce === 'function') {
        sfx.playBounce();
      } else if (typeof sfx.playStep === 'function') {
        sfx.playStep(stepIdx);
      } else {
        sfx.playClick();
      }
    } catch (_) {}

    if (step.collectedStarKey) {
      const posKey = resolveStarPosFromStep(step);
      if (posKey && !lane.collectedStars.has(posKey)) {
        lane.collectedStars.add(posKey);
        const starEl = document.querySelector(`#robot-grid-${laneKey} [data-star-pos="${posKey}"]`);
        if (starEl) {
          starEl.classList.remove('opacity-100', 'scale-100');
          starEl.classList.add('opacity-0', 'scale-0');
        }
        spawnStarBurstFx(laneKey, step.r, step.c);
        try {
          if (lane.collectedStars.size >= 2) {
            sfx.playCombo(lane.collectedStars.size + 1);
          } else {
            sfx.playPop();
          }
        } catch (_) {}
      }
    }
  }

  updateRobotSpriteDOM(laneKey);
  renderLaneQueueAndCounts(laneKey);

  // Kembalikan skala lompat & semburan jetpack setelah mendarat
  if (lane.isJumping) {
    scheduleTimeout(() => {
      const current = gameState.lanes[laneKey];
      if (!current) return;
      current.isJumping = false;
      updateRobotSpriteDOM(laneKey);
    }, 220);
  }

  const cmdInfo = CMD_META[step.cmd] || { icon: '🤖', label: step.cmd };
  const stepNum = stepIdx + 1;

  if (step.crashed) {
    const reason = step.crashReason || 'Robot menabrak rintangan!';
    setLaneStatus(laneKey, `💥 ${reason} (Langkah ke-${stepNum} — Ayo perbaiki algoritmanya!)`, 'error');
  } else if (step.collectedStarKey) {
    setLaneStatus(laneKey, `⭐ Hebat! Kristal bintang terkumpul pada langkah ${stepNum}/${totalSteps}!`, 'success');
  } else {
    setLaneStatus(laneKey, `🤖 Langkah ${stepNum}/${totalSteps}: ${cmdInfo.icon} ${cmdInfo.label}`, lane.stepSession ? 'debug' : 'running');
  }
}

function finalizeLaneOutcome(laneKey, result, options = {}) {
  const immediateModal = Boolean(options.immediateModal);
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane || !result) return;

  lane.isRunning = false;
  lane.stepTimerId = null;
  lane.stepSession = null;
  updateLaneRunButtonUI(laneKey);

  if (result.crashed) {
    const reason = result.crashReason || 'Robot menabrak rintangan!';
    setLaneStatus(laneKey, `💥 ${reason} Coba periksa blok yang menyala kuning lalu perbaiki susunannya!`, 'error');
    speakFeedbackIfEnabled(`Ups! ${reason} Ayo kita perbaiki blok perintahnya bersama!`);
    return;
  }

  if (result.won) {
    const blocksUsed = lane.queue.length;
    const starRating = Math.max(1, Math.min(3, Number(result.starRating) || 1));
    lane.isHappy = true;
    lane.speechText = 'Berhasil! 🎉';
    updateRobotSpriteDOM(laneKey);

    // Simpan progres terbaik level
    const prevRecord = gameState.completedLevels.get(level.id);
    gameState.completedLevels.set(level.id, {
      bestStars: Math.max(prevRecord ? prevRecord.bestStars : 0, starRating),
      bestBlocks: prevRecord ? Math.min(prevRecord.bestBlocks, blocksUsed) : blocksUsed,
      attempts: (prevRecord ? prevRecord.attempts : 0) + 1
    });
    syncSelectorsUI();

    if (gameState.mode === 'duel') {
      if (gameState.duelRoundWinner === null) {
        const isEfficient = blocksUsed <= level.optimalBlocks;
        const gained = DUEL_WIN_POINTS + (isEfficient ? DUEL_EFFICIENCY_BONUS : 0);
        gameState.duelRoundWinner = laneKey;
        gameState.duelScores[laneKey] += gained;
        gameState.duelWins[laneKey] += 1;
        gameState.duelRoundBreakdown = {
          winner: laneKey,
          base: DUEL_WIN_POINTS,
          bonus: isEfficient ? DUEL_EFFICIENCY_BONUS : 0,
          total: gained,
          blocksUsed,
          starRating
        };
        updateDuelScoreHUD();

        const rivalKey = laneKey === 'red' ? 'blue' : 'red';
        stopLaneExecution(rivalKey, false);

        setLaneStatus(
          laneKey,
          `🏆 ${LANE_THEMES[laneKey].name} MENANG RONDE! +${gained} poin (${blocksUsed} blok)`,
          'success'
        );

        try { sfx.playVictory(); } catch (_) {}
        try { if (typeof sfx.playCrowdCheer === 'function') sfx.playCrowdCheer(); } catch (_) {}
        try { runTrackedArcadeFx(() => launchConfetti()); } catch (_) {}
        speakFeedbackIfEnabled(`Hore! ${LANE_THEMES[laneKey].name} menang ronde dengan ${blocksUsed} blok perintah!`);

        lane.victoryTimerId = scheduleTimeout(() => {
          openVictoryModal({
            mode: 'duel',
            winnerLane: laneKey,
            level,
            result,
            blocksUsed,
            starRating,
            breakdown: gameState.duelRoundBreakdown
          });
        }, VICTORY_DELAY_MS);
      }
      return;
    }

    // Mode Kolaborasi Kelas
    setLaneStatus(
      laneKey,
      `🎉 BERHASIL! Semua kristal terkumpul & sampai 🏁 dengan ${blocksUsed} blok (${'⭐'.repeat(starRating)})!`,
      'success'
    );

    try { sfx.playVictory(); } catch (_) {}
    try { if (typeof sfx.playCrowdCheer === 'function') sfx.playCrowdCheer(); } catch (_) {}
    try { runTrackedArcadeFx(() => launchConfetti()); } catch (_) {}
    speakFeedbackIfEnabled(`Hore! Misi berhasil dengan ${starRating} bintang!`);

    const victoryPayload = {
      mode: 'coop',
      winnerLane: 'coop',
      level,
      result,
      blocksUsed,
      starRating
    };
    if (immediateModal) {
      openVictoryModal(victoryPayload);
    } else {
      lane.victoryTimerId = scheduleTimeout(() => {
        openVictoryModal(victoryPayload);
      }, VICTORY_DELAY_MS);
    }
    return;
  }

  // Tidak menabrak, tetapi belum menang
  try { sfx.playWrong(); } catch (_) {}
  if (result.reachedGoal && !result.collectedAllStars) {
    lane.speechText = 'Bintangnya? ⭐';
    updateRobotSpriteDOM(laneKey);
    const msg = `🏁 Robot sampai bendera, tapi masih ada ⭐ kristal (${result.collectedStars}/${result.totalStars}) yang belum diambil!`;
    setLaneStatus(laneKey, msg, 'error');
    speakFeedbackIfEnabled('Robot sudah sampai bendera, tetapi masih ada bintang yang belum diambil!');
  } else {
    lane.speechText = 'Belum sampai!';
    updateRobotSpriteDOM(laneKey);
    setLaneStatus(
      laneKey,
      '🤖 Robot berhenti sebelum bendera 🏁. Tambah atau atur ulang blok perintah lalu coba lagi!',
      'error'
    );
    speakFeedbackIfEnabled('Robot berhenti sebelum bendera. Ayo tambah blok perintahnya!');
  }
}

function runLaneProgram(laneKey) {
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane) return;

  if (lane.queue.length === 0) {
    try { sfx.playWrong(); } catch (_) {}
    setLaneStatus(laneKey, '⚠️ Susun minimal 1 blok perintah terlebih dahulu!', 'error');
    return;
  }

  stopLaneExecution(laneKey, true);
  lane.attempts += 1;

  const result = simulateRobotProgram(level, [...lane.queue]);
  const steps = Array.isArray(result?.steps) ? result.steps : [];

  if (steps.length === 0) {
    try { sfx.playWrong(); } catch (_) {}
    setLaneStatus(laneKey, '🔁 Blok Ulangi perlu diikuti perintah (misal: 🔁 2× lalu ⬆️ Maju)!', 'error');
    return;
  }

  lane.isRunning = true;
  updateLaneRunButtonUI(laneKey);

  let cursor = 0;
  const runNextStep = () => {
    const activeLane = gameState.lanes[laneKey];
    if (!activeLane || !activeLane.isRunning) return;

    const step = steps[cursor];
    applySimulationStep(laneKey, step, steps.length);
    cursor += 1;

    if (step.crashed || cursor >= steps.length) {
      finalizeLaneOutcome(laneKey, result);
      return;
    }

    activeLane.stepTimerId = scheduleTimeout(runNextStep, STEP_DURATION_MS);
  };

  runNextStep();
}

function stepDebugLane(laneKey) {
  const level = getCurrentLevel();
  const lane = gameState.lanes[laneKey];
  if (!lane) return;

  if (lane.queue.length === 0) {
    try { sfx.playWrong(); } catch (_) {}
    setLaneStatus(laneKey, '⚠️ Susun blok perintah dulu sebelum mencoba 👣 Langkah (Debug)!', 'error');
    return;
  }

  if (lane.isRunning) {
    stopLaneExecution(laneKey, true);
  }

  if (!lane.stepSession) {
    resetLaneRobotToStart(laneKey);
    const result = simulateRobotProgram(level, [...lane.queue]);
    const steps = Array.isArray(result?.steps) ? result.steps : [];
    if (steps.length === 0) {
      try { sfx.playWrong(); } catch (_) {}
      setLaneStatus(laneKey, '🔁 Blok Ulangi perlu diikuti perintah untuk di-debug langkah demi langkah!', 'error');
      return;
    }
    lane.attempts += 1;
    lane.stepSession = { result, cursor: 0 };
  }

  const session = lane.stepSession;
  const steps = session.result.steps;
  const step = steps[session.cursor];
  if (!step) {
    finalizeLaneOutcome(laneKey, session.result);
    return;
  }

  applySimulationStep(laneKey, step, steps.length);
  session.cursor += 1;

  if (step.crashed || session.cursor >= steps.length) {
    finalizeLaneOutcome(laneKey, session.result, { immediateModal: true });
  }
}

// ============================================================================
// MODAL PETUNJUK GURU (CONCEPT HINT & SAMPLE SOLUTION DEMO TARGET)
// ============================================================================

function syncDemoLanePickerUI() {
  const picker = document.getElementById('robot-demo-lane-picker');
  if (!picker) return;

  const isDuel = gameState.mode === 'duel';
  picker.classList.toggle('hidden', !isDuel);
  picker.classList.toggle('flex', isDuel);

  const buttons = picker.querySelectorAll('[data-demo-lane]');
  buttons.forEach((btn) => {
    const val = btn.getAttribute('data-demo-lane');
    const isSelected = val === gameState.demoTargetLane;
    if (val === 'red') {
      btn.className = `px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer ${isSelected ? 'bg-rose-600 text-white border-rose-700' : 'bg-white text-slate-700 border-slate-300'}`;
    } else if (val === 'blue') {
      btn.className = `px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer ${isSelected ? 'bg-blue-600 text-white border-blue-700' : 'bg-white text-slate-700 border-slate-300'}`;
    } else {
      btn.className = `px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer ${isSelected ? 'bg-violet-600 text-white border-violet-700' : 'bg-white text-slate-700 border-slate-300'}`;
    }
  });
}

function openHintModal() {
  const level = getCurrentLevel();
  gameState.solutionRevealed = false;
  gameState.demoTargetLane = gameState.activeDuelLane || 'red';

  const tagEl = document.getElementById('robot-hint-concept-tag');
  const textEl = document.getElementById('robot-hint-concept-text');
  const parEl = document.getElementById('robot-hint-par');
  const solBox = document.getElementById('robot-hint-solution-box');
  const showBtn = document.getElementById('btn-robot-show-solution');

  if (tagEl) tagEl.textContent = `🧩 ${level.conceptTag}`;
  if (textEl) textEl.textContent = level.conceptHint || 'Ajak murid menelusuri jalur robot langkah demi langkah.';
  if (parEl) {
    parEl.innerHTML = `
      <span>🎯 Target Optimal (3 Bintang): ≤ ${level.optimalBlocks} blok perintah</span>
      <span class="text-slate-600">Batas Maksimal: ${level.maxBlocks} blok</span>
    `;
  }
  if (solBox) solBox.classList.add('hidden');
  if (showBtn) showBtn.textContent = '👀 Tampilkan Contoh Algoritma';
  syncDemoLanePickerUI();

  document.getElementById('robot-hint-modal')?.classList.remove('hidden');
}

function closeHintModal() {
  try { sfx.playClick(); } catch (_) {}
  document.getElementById('robot-hint-modal')?.classList.add('hidden');
}

function revealSampleSolutionInHintModal() {
  const level = getCurrentLevel();
  const solBox = document.getElementById('robot-hint-solution-box');
  const chipsEl = document.getElementById('robot-hint-solution-chips');
  const showBtn = document.getElementById('btn-robot-show-solution');

  gameState.solutionRevealed = !gameState.solutionRevealed;

  if (!gameState.solutionRevealed) {
    if (solBox) solBox.classList.add('hidden');
    if (showBtn) showBtn.textContent = '👀 Tampilkan Contoh Algoritma';
    return;
  }

  const solution = Array.isArray(level.sampleSolution) ? level.sampleSolution : [];
  if (chipsEl) {
    chipsEl.innerHTML = solution.map((cmd, idx) => {
      const meta = CMD_META[cmd] || CMD_META.FWD;
      return `
        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border-2 text-xs font-black ${meta.chipClass}">
          <span class="opacity-80">${idx + 1}.</span>
          <span>${meta.icon}</span>
          <span>${escapeHtml(meta.shortLabel)}</span>
        </span>
      `;
    }).join('');
  }
  syncDemoLanePickerUI();
  if (solBox) solBox.classList.remove('hidden');
  if (showBtn) showBtn.textContent = '🙈 Sembunyikan Contoh';
}

function loadSampleSolutionForDemo() {
  const level = getCurrentLevel();
  const solution = Array.isArray(level.sampleSolution) ? [...level.sampleSolution] : [];
  const targets = gameState.mode === 'duel'
    ? (gameState.demoTargetLane === 'both'
      ? ['red', 'blue']
      : [gameState.demoTargetLane === 'blue' ? 'blue' : 'red'])
    : ['coop'];

  targets.forEach((targetLane) => {
    stopLaneExecution(targetLane, true);
    gameState.lanes[targetLane].queue = solution.slice(0, level.maxBlocks);
    gameState.lanes[targetLane].speechText = 'Demo siap!';
    renderLaneQueueAndCounts(targetLane);
    updateRobotSpriteDOM(targetLane);
    setLaneStatus(
      targetLane,
      `📥 Contoh algoritma guru (${solution.length} blok) dimuat! Sentuh ▶ Jalankan untuk demo kelas.`,
      'debug'
    );
  });

  document.getElementById('robot-hint-modal')?.classList.add('hidden');
}

// ============================================================================
// MODAL KEMENANGAN CERAH (renderVictoryPodium) & SALIN REKAP FORMATIF
// ============================================================================

function openVictoryModal(info) {
  gameState.lastVictoryInfo = info;
  const { mode, winnerLane, level, blocksUsed, starRating, breakdown } = info;
  const modal = document.getElementById('robot-victory-modal');
  const contentEl = document.getElementById('robot-victory-content');
  if (!modal || !contentEl) return;

  const starText = '⭐'.repeat(starRating) + '☆'.repeat(Math.max(0, 3 - starRating));
  const nextLvl = getNextLevelInfo(level);
  const nextLabel = nextLvl
    ? `➡️ Lanjut: Lv.${nextLvl.number} — ${nextLvl.title}${nextLvl.fase !== level.fase ? ` (${nextLvl.fase.toUpperCase()})` : ''}`
    : '🔄 Kembali ke Level 1 (Fase A)';

  let podiumHtml = '';

  if (mode === 'duel' && breakdown) {
    const isRed = winnerLane === 'red';
    const winTitle = isRed ? '🏆 TIM MERAH MENANG RONDE!' : '🏆 TIM BIRU MENANG RONDE!';
    const winColorCls = isRed ? 'text-rose-700' : 'text-blue-700';
    const bonusNote = breakdown.bonus > 0
      ? `Menang +${breakdown.base} & Bonus Efisien +${breakdown.bonus}`
      : `Menang +${breakdown.base} (Par optimal ≤ ${level.optimalBlocks} blok)`;

    const podiumEntries = gameState.duelScores.blue > gameState.duelScores.red
      ? [
        { rank: 1, name: 'Tim Biru', score: `${gameState.duelScores.blue} poin`, color: '#2563eb', emoji: '🔵' },
        { rank: 2, name: 'Tim Merah', score: `${gameState.duelScores.red} poin`, color: '#e11d48', emoji: '🔴' }
      ]
      : [
        { rank: 1, name: 'Tim Merah', score: `${gameState.duelScores.red} poin`, color: '#e11d48', emoji: '🔴' },
        { rank: 2, name: 'Tim Biru', score: `${gameState.duelScores.blue} poin`, color: '#2563eb', emoji: '🔵' }
      ];

    const statsHtml = `
      <div class="space-y-2.5">
        <div id="robot-victory-stars" class="text-3xl sm:text-4xl tracking-wider">${starText}</div>
        <h3 id="robot-victory-title" class="arcade-display text-xl sm:text-2xl font-black tracking-tight ${winColorCls}">${winTitle}</h3>
        <p id="robot-victory-subtitle" class="text-xs sm:text-sm font-bold text-slate-600">
          ${level.isRandom ? 'Tantangan Acak' : `Level ${level.number}`}: ${escapeHtml(level.title)} — Algoritma tercepat dan tepat dari murid!
        </p>
        <div id="robot-victory-stats" class="bg-white border-2 border-amber-200 rounded-2xl p-3 max-w-xl mx-auto">
          <div class="text-xs sm:text-sm font-extrabold text-amber-900">
            +${breakdown.total} poin • ${escapeHtml(bonusNote)} • ${blocksUsed} blok dipakai
          </div>
        </div>
        <p id="robot-victory-concept-text" class="hidden">${escapeHtml(level.conceptTag)}: ${escapeHtml(level.conceptHint)}</p>
      </div>
    `;

    podiumHtml = renderVictoryPodium({
      title: 'PODIUM DUEL ROBOT',
      subtitle: 'Kolaborasi & kecepatan berpikir komputasional kelas!',
      podium: podiumEntries,
      stars: 0,
      statsHtml,
      reviewItems: [{ title: `🧩 ${level.conceptTag}`, note: level.conceptHint }],
      primaryBtnId: 'btn-robot-next-level',
      primaryLabel: nextLabel,
      secondaryBtnId: 'btn-robot-replay-level',
      secondaryLabel: '🔄 Ulangi Ronde',
      copyBtnId: 'btn-robot-copy-recap',
      copyLabel: '📋 Salin Rekap Nilai'
    });
  } else {
    const coopTitle = starRating >= 3
      ? '🌟 ALGORITMA SUPER EFISIEN!'
      : (starRating === 2 ? '🎉 MISI ROBOT BERHASIL!' : '✅ ROBOT SAMPAI TUJUAN!');
    const efficiencyMsg = blocksUsed <= level.optimalBlocks
      ? '🏆 Mencapai target optimal (3 Bintang)!'
      : `💡 Bisa lebih ringkas hingga ${level.optimalBlocks} blok untuk 3 Bintang!`;

    const statsHtml = `
      <div class="space-y-3">
        <div id="robot-victory-stars" class="text-2xl sm:text-3xl tracking-wider">${starText}</div>
        <h3 id="robot-victory-title" class="arcade-display text-xl sm:text-2xl font-black tracking-tight text-emerald-700">${coopTitle}</h3>
        <p id="robot-victory-subtitle" class="text-xs sm:text-sm font-bold text-slate-600">
          ${level.isRandom ? '🎲 Tantangan Acak' : `Level ${level.number}`}: ${escapeHtml(level.title)} (${escapeHtml(level.conceptTag)})
        </p>
        <div id="robot-victory-stats" class="grid grid-cols-3 gap-2.5 max-w-xl mx-auto text-center">
          <div class="p-3 rounded-2xl bg-white border-2 border-violet-200 shadow-sm">
            <div class="text-xs font-black text-violet-700">BLOK DIPAKAI</div>
            <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${blocksUsed}</div>
          </div>
          <div class="p-3 rounded-2xl bg-white border-2 border-emerald-200 shadow-sm">
            <div class="text-xs font-black text-emerald-700">TARGET PAR</div>
            <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${level.optimalBlocks}</div>
          </div>
          <div class="p-3 rounded-2xl bg-white border-2 border-amber-200 shadow-sm">
            <div class="text-xs font-black text-amber-700">BINTANG</div>
            <div class="arcade-display text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-0.5">${starRating}/3</div>
          </div>
        </div>
        <div class="text-xs sm:text-sm font-extrabold text-amber-800">${escapeHtml(efficiencyMsg)}</div>
        <p id="robot-victory-concept-text" class="hidden">${escapeHtml(level.conceptTag)}: ${escapeHtml(level.conceptHint)}</p>
      </div>
    `;

    podiumHtml = renderVictoryPodium({
      title: 'EKSPEDISI NUSANTARA TUNTAS!',
      subtitle: 'Semua murid telah menyusun algoritma dengan hebat!',
      stars: starRating,
      statsHtml,
      reviewItems: [{ title: `🧩 ${level.conceptTag}`, note: level.conceptHint }],
      primaryBtnId: 'btn-robot-next-level',
      primaryLabel: nextLabel,
      secondaryBtnId: 'btn-robot-replay-level',
      secondaryLabel: '🔄 Coba Optimalkan Lagi',
      copyBtnId: 'btn-robot-copy-recap',
      copyLabel: '📋 Salin Rekap Nilai'
    });
  }

  contentEl.innerHTML = `
    <div class="space-y-2">
      ${podiumHtml}
      <div class="text-center">
        <button
          type="button"
          id="btn-robot-close-victory"
          class="px-5 py-2 rounded-xl bg-white/90 hover:bg-white text-slate-700 text-xs font-black border border-slate-300 shadow cursor-pointer transition-all"
        >
          Tutup Overlay
        </button>
      </div>
    </div>
  `;

  modal.classList.remove('hidden');
}

function advanceToNextLevel() {
  const current = getCurrentLevel();
  gameState.customLevel = null;
  const nextLvl = getNextLevelInfo(current) || getSafeInitialLevel(FASE_ORDER[0]);
  gameState.fase = nextLvl.fase || 'fase-a';
  gameState.levelId = nextLvl.id;
  syncSelectorsUI();
  loadLevelIntoAllLanes(nextLvl, { clearQueues: true });
}

function buildFormativeRecapText() {
  const level = getCurrentLevel();
  const dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const faseProg = countCompletedInFase(gameState.fase);
  const completedSummary = Array.from(gameState.completedLevels.entries())
    .map(([lvlId, rec]) => {
      const lvl = (gameState.customLevel && gameState.customLevel.id === lvlId)
        ? gameState.customLevel
        : getRobotLevel(lvlId);
      const name = lvl ? (lvl.isRandom ? `🎲 ${lvl.title}` : `Lv.${lvl.number} ${lvl.title}`) : lvlId;
      return `• ${name}: ${rec.bestStars}/3⭐ (${rec.bestBlocks} blok)`;
    })
    .slice(0, 10);

  const modeBlock = gameState.mode === 'duel'
    ? [
      `🔴 Tim Merah: ${gameState.duelScores.red} Poin (${gameState.duelWins.red} ronde menang)`,
      `🔵 Tim Biru: ${gameState.duelScores.blue} Poin (${gameState.duelWins.blue} ronde menang)`,
      `🥇 Pemimpin Sementara: ${gameState.duelScores.red > gameState.duelScores.blue ? 'Tim Merah (🔴)' : (gameState.duelScores.blue > gameState.duelScores.red ? 'Tim Biru (🔵)' : 'Seri (🤝)')}`
    ].join('\n')
    : [
      '🤝 Mode: Kolaborasi Kelas — Koding Unplugged SD',
      `⭐ Level Selesai (${gameState.fase.toUpperCase()}): ${faseProg.done}/${faseProg.total} level`,
      `📊 Total Level Tuntas Murid: ${gameState.completedLevels.size}/${Array.isArray(ROBOT_LEVELS) ? ROBOT_LEVELS.length : 24}`
    ].join('\n');

  const orgName = (typeof window !== 'undefined' && window.state?.settings?.nama_kkg)
    ? window.state.settings.nama_kkg
    : 'Portal KKG';

  return [
    '🤖 REKAP FORMATIF: ROBOT LABIRIN — KODING UNPLUGGED SD',
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    `📅 Tanggal: ${dateStr}`,
    `🎓 Jenjang: ${FASE_LABELS[gameState.fase] || gameState.fase}`,
    '📘 Mata Pelajaran: Koding & Kecerdasan Artifisial (Kurikulum Merdeka 2025)',
    `🎯 Level Aktif: ${level.isRandom ? 'Tantangan Acak' : `Level ${level.number}`} — ${level.title} (${level.conceptTag})`,
    '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
    modeBlock,
    completedSummary.length > 0
      ? `🏅 Catatan Pencapaian Murid:\n${completedSummary.join('\n')}`
      : '🏅 Catatan Pencapaian Murid: Sesi latihan algoritma sedang berlangsung.',
    `💡 Konsep Kunci: ${level.conceptHint}`,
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
  const btn = document.getElementById('btn-robot-copy-recap');
  if (btn) {
    btn.textContent = '✅ Rekap Disalin!';
    scheduleTimeout(() => {
      const currentBtn = document.getElementById('btn-robot-copy-recap');
      if (currentBtn) {
        currentBtn.textContent = '📋 Salin Rekap Nilai';
      }
    }, 2400);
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
