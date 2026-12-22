/**
 * tug-of-war.js — Game 5: Tarik Tambang Cerdas Cermat ("Festival Tarik Tambang 17-Agustusan")
 * Dilengkapi tema Festival 17-Agustusan Siang Cerah, tim kartun 3v3 SVG + kubangan lumpur tengah,
 * anti-repeat deck shuffling (Set), filter Mapel, tombol Baca Soal (Web Speech), Mode Bahas Singkat,
 * Mode Jeda & Bahas Guru, Podium Juara TV, dan Rekap Nilai Formatif.
 */

import { sfx, launchConfetti } from './audio.js';
import { getQuestionsByFilter } from './questions-bank.js';
import {
  escapeArcadeHtml,
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  renderTeacherDiscussModal,
  cleanupArcadeFx,
} from './arcade-fx.js';

let ropePosition = 0; // -WIN_THRESHOLD (Red win) to +WIN_THRESHOLD (Blue win)
let WIN_THRESHOLD = 80;
let isGameOver = false;
let isPaused = false;
let briefExplainEnabled = false;
let settingsDrawerOpen = false;
let lastMapelFallbackNote = '';

let selectedFase = 'fase-b';
let selectedTingkat = 'sedang';
let selectedPaket = 'all';
let selectedMapel = 'all';
let gameMode = 'sync'; // 'sync' (Ronde Serempak 1 Soal Bersama) | 'async' (Adu Cepat Bebas)

// Session-scoped anti-repeat question deck (resets only when full filtered pool is exhausted)
const usedQuestionKeys = new Set();

// Per-match formative telemetry
function createTugTeamStats() {
  return {
    correct: 0,
    wrong: 0,
    answered: 0,
    streak: 0,
    bestStreak: 0,
  };
}

let teamStats = {
  red: createTugTeamStats(),
  blue: createTugTeamStats(),
};
let missedQuestions = [];

// Lifecycle guard: AbortController & tracked timeouts
let tugAbortController = null;
const tugActiveTimeouts = new Set();
const tugPausableTasks = new Set();
const tugLastTapTime = { red: 0, blue: 0 };

// Sync & Async active question slots
let sharedQuestion = null;
let roundLocked = false;
let currentQRed = null;
let currentQBlue = null;

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const FASE_LABELS = {
  'fase-a': 'Fase A (Kelas 1–2)',
  'fase-b': 'Fase B (Kelas 3–4)',
  'fase-c': 'Fase C (Kelas 5–6)',
};

const TINGKAT_LABELS = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  hebat: 'Hebat',
};

const MAPEL_CONFIG = {
  'Matematika': { icon: '📐', cls: 'bg-cyan-100 text-cyan-900 border-cyan-300' },
  'IPAS': { icon: '🌿', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  'B. Indonesia': { icon: '📖', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  'Pancasila': { icon: '🦅', cls: 'bg-rose-100 text-rose-900 border-rose-300' },
  'B. Inggris': { icon: '🌍', cls: 'bg-indigo-100 text-indigo-900 border-indigo-300' },
  'PJOK': { icon: '⚽', cls: 'bg-orange-100 text-orange-900 border-orange-300' },
  'Seni': { icon: '🎨', cls: 'bg-purple-100 text-purple-900 border-purple-300' },
};

function escapeTugHtml(str) {
  return escapeArcadeHtml(str);
}

function fisherYatesShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function getMapelBadgeHtml(mapelName) {
  const label = mapelName || 'Umum';
  const cfg = MAPEL_CONFIG[label] || { icon: '⭐', cls: 'bg-teal-100 text-teal-900 border-teal-300' };
  return `<span class="arcade-pill border ${cfg.cls}"><span>${escapeTugHtml(cfg.icon)}</span> <span>${escapeTugHtml(label)}</span></span>`;
}

function scheduleTugTimeout(fn, delayMs) {
  const id = setTimeout(() => {
    tugActiveTimeouts.delete(id);
    fn();
  }, delayMs);
  tugActiveTimeouts.add(id);
  return id;
}

function clearTugTimeouts() {
  for (const id of tugActiveTimeouts) {
    clearTimeout(id);
  }
  tugActiveTimeouts.clear();
  for (const task of tugPausableTasks) {
    task.done = true;
    task.timerId = null;
  }
  tugPausableTasks.clear();
}

function schedulePausableTugTimeout(fn, delayMs) {
  const task = {
    fn,
    remainingMs: Math.max(0, Number(delayMs) || 0),
    startedAt: Date.now(),
    timerId: null,
    done: false,
    arm: null,
  };

  task.arm = () => {
    if (task.done || isGameOver || isPaused) return;
    task.startedAt = Date.now();
    task.timerId = scheduleTugTimeout(() => {
      task.timerId = null;
      if (task.done || isGameOver) {
        tugPausableTasks.delete(task);
        return;
      }
      if (isPaused) {
        task.remainingMs = 0;
        return;
      }
      task.done = true;
      tugPausableTasks.delete(task);
      fn();
    }, task.remainingMs);
  };

  tugPausableTasks.add(task);
  if (!isPaused) {
    task.arm();
  }
  return task;
}

function cancelPausableTugTask(task) {
  if (!task) return;
  task.done = true;
  if (task.timerId !== null) {
    clearTimeout(task.timerId);
    tugActiveTimeouts.delete(task.timerId);
    task.timerId = null;
  }
  tugPausableTasks.delete(task);
}

function pauseTugPendingTasks() {
  const now = Date.now();
  for (const task of tugPausableTasks) {
    if (task.done) continue;
    if (task.timerId !== null) {
      clearTimeout(task.timerId);
      tugActiveTimeouts.delete(task.timerId);
      task.timerId = null;
      const elapsed = Math.max(0, now - task.startedAt);
      task.remainingMs = Math.max(0, task.remainingMs - elapsed);
    }
  }
}

function resumeTugPendingTasks() {
  for (const task of Array.from(tugPausableTasks)) {
    if (task.done || isGameOver) {
      tugPausableTasks.delete(task);
      continue;
    }
    if (task.timerId === null) {
      if (task.remainingMs <= 0) {
        task.done = true;
        tugPausableTasks.delete(task);
        task.fn();
      } else {
        task.arm();
      }
    }
  }
}

export function cleanupTugOfWar() {
  if (tugAbortController) {
    tugAbortController.abort();
    tugAbortController = null;
  }
  clearTugTimeouts();
  sfx.stopSpeech();
  cleanupArcadeFx();
  usedQuestionKeys.clear();
  sharedQuestion = null;
  currentQRed = null;
  currentQBlue = null;
  roundLocked = false;
  isPaused = false;
  isGameOver = true;
}

export const cleanup = cleanupTugOfWar;

// ════════════════════════════════════════════════════════════════════════════
// Anti-Repeat Deck Fetching (compatible with upgraded & legacy questions-bank)
// ════════════════════════════════════════════════════════════════════════════

function makeQuestionKey(item) {
  return String(item?.q || '');
}

function getNextQuestion() {
  const fallbackItem = {
    q: 'Fotosintesis tumbuhan hijau di siang hari menghasilkan...',
    a: 'Oksigen',
    opts: ['Oksigen', 'Karbondioksida', 'Nitrogen', 'Minyak'],
    mapel: 'IPAS',
    explanation: 'Tumbuhan hijau menyerap karbondioksida dan melepaskan oksigen saat berfotosintesis.',
  };

  // Request generous batch so we can enforce local Mapel filter & anti-repeat Set even across upgrades
  const rawPool = getQuestionsByFilter(selectedFase, selectedTingkat, selectedPaket, 90, {
    mapel: selectedMapel,
    excludeKeys: usedQuestionKeys,
  });

  let pool = Array.isArray(rawPool) && rawPool.length > 0 ? rawPool : [fallbackItem];
  lastMapelFallbackNote = '';

  if (selectedMapel !== 'all') {
    const mapelMatched = pool.filter((q) => q && q.mapel === selectedMapel);
    if (mapelMatched.length > 0) {
      pool = mapelMatched;
    } else {
      lastMapelFallbackNote = `Mapel ${selectedMapel} belum tersedia di pilihan paket ini — menampilkan semua mapel.`;
    }
  }

  let unused = pool.filter((item) => !usedQuestionKeys.has(makeQuestionKey(item)));

  // Reset anti-repeat deck ONLY when the full filtered pool is exhausted,
  // avoiding immediate repeat of any currently displayed question when pool has >1 item.
  if (unused.length === 0) {
    for (const item of pool) {
      usedQuestionKeys.delete(makeQuestionKey(item));
    }
    const activeKeys = new Set(
      [sharedQuestion, currentQRed, currentQBlue]
        .filter(Boolean)
        .map((q) => makeQuestionKey(q))
    );
    const nonRepeating = pool.filter((item) => !activeKeys.has(makeQuestionKey(item)));
    unused = nonRepeating.length > 0 ? nonRepeating : pool;
  }

  const picked = fisherYatesShuffle(unused)[0] || fallbackItem;
  usedQuestionKeys.add(makeQuestionKey(picked));

  return {
    q: picked.q,
    a: picked.a,
    opts: fisherYatesShuffle(Array.isArray(picked.opts) ? picked.opts : [picked.a]),
    mapel: picked.mapel || 'Umum',
    explanation: picked.explanation || '',
  };
}

// ════════════════════════════════════════════════════════════════════════════
// 3v3 Cartoon Festival Tug Teams SVG + Central Mud Pit + Bunting Pennants
// ════════════════════════════════════════════════════════════════════════════

function renderCartoonKid(x, team, idx) {
  const isRed = team === 'red';
  const jersey = isRed ? (idx === 1 ? '#e11d48' : '#ef4444') : (idx === 1 ? '#1d4ed8' : '#2563eb');
  const band = isRed ? '#fef08a' : '#bae6fd';
  const skin = idx === 1 ? '#f5cba7' : '#fcd5b5';
  const hair = idx === 2 ? '#451a03' : '#1e293b';
  // Red leans left (-14deg), Blue leans right (+14deg) pulling hard!
  const lean = isRed ? -14 : 14;
  const dir = isRed ? 1 : -1;

  return `
    <g transform="translate(${x} 42) rotate(${lean} 0 18)">
      <!-- Kaki menjejak kuat -->
      <path d="M${-4 * dir} 26 L${-11 * dir} 42 M${4 * dir} 26 L${11 * dir} 42" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round"/>
      <!-- Badan & kaus tim -->
      <rect x="-8" y="8" width="16" height="20" rx="6" fill="${jersey}" stroke="#ffffff" stroke-width="1.6"/>
      <!-- Kepala -->
      <circle cx="0" cy="-2" r="10" fill="${skin}" stroke="#78350f" stroke-width="1.5"/>
      <!-- Rambut -->
      <path d="M-10 -4 Q0 -15 10 -4 Z" fill="${hair}"/>
      <!-- Ikat kepala 17-Agustusan -->
      <rect x="-10" y="-7" width="20" height="4" rx="2" fill="${band}" stroke="${jersey}" stroke-width="1"/>
      <!-- Mata semangat -->
      <circle cx="${3 * dir}" cy="-1" r="1.6" fill="#0f172a"/>
      <path d="M${1 * dir} 3 Q${4 * dir} 5 ${6 * dir} 2" fill="none" stroke="#991b1b" stroke-width="1.4" stroke-linecap="round"/>
      <!-- Lengan menggenggam tali -->
      <path d="M${2 * dir} 14 L${14 * dir} 17" stroke="${skin}" stroke-width="4" stroke-linecap="round"/>
      <circle cx="${14 * dir}" cy="17" r="3" fill="${skin}" stroke="#78350f" stroke-width="1.2"/>
    </g>`;
}

function renderTugTeamsSvg() {
  return `
    <svg viewBox="0 0 640 94" class="h-full w-auto max-w-none block select-none" style="width: 580px;" role="img" aria-label="Dua tim murid 3 lawan 3 menarik tambang">
      <!-- Tali tambang kepang panjang -->
      <line x1="68" y1="59" x2="572" y2="59" stroke="#92400e" stroke-width="9" stroke-linecap="round"/>
      <line x1="68" y1="59" x2="572" y2="59" stroke="#f59e0b" stroke-width="4.5" stroke-dasharray="9 6" stroke-linecap="round"/>

      <!-- Pita Bendera Merah Putih di Tengah Tali -->
      <g transform="translate(320 59)">
        <rect x="-6" y="-5" width="12" height="10" rx="2" fill="#fbbf24" stroke="#78350f" stroke-width="1.5"/>
        <path d="M-5 5 L5 5 L8 28 L0 22 L-8 28 Z" fill="#ef4444" stroke="#991b1b" stroke-width="1.3"/>
        <path d="M-6 16 L6 16 L8 28 L0 22 L-8 28 Z" fill="#ffffff"/>
      </g>

      <!-- 3v3 Tim Merah (Kiri) -->
      ${renderCartoonKid(96, 'red', 0)}
      ${renderCartoonKid(142, 'red', 1)}
      ${renderCartoonKid(188, 'red', 2)}

      <!-- Tetes keringat & debu tarik Tim Merah -->
      <g id="tug-fx-red" opacity="0" style="transition: opacity 220ms ease;">
        <path d="M180 20 Q185 11 188 20 Q184 25 180 20 Z" fill="#38bdf8"/>
        <circle cx="80" cy="82" r="5" fill="#fef3c7" opacity="0.85"/>
        <circle cx="70" cy="79" r="3.5" fill="#fef3c7" opacity="0.75"/>
      </g>

      <!-- 3v3 Tim Biru (Kanan) -->
      ${renderCartoonKid(452, 'blue', 2)}
      ${renderCartoonKid(498, 'blue', 1)}
      ${renderCartoonKid(544, 'blue', 0)}

      <!-- Tetes keringat & debu tarik Tim Biru -->
      <g id="tug-fx-blue" opacity="0" style="transition: opacity 220ms ease;">
        <path d="M460 20 Q455 11 452 20 Q456 25 460 20 Z" fill="#38bdf8"/>
        <circle cx="560" cy="82" r="5" fill="#fef3c7" opacity="0.85"/>
        <circle cx="570" cy="79" r="3.5" fill="#fef3c7" opacity="0.75"/>
      </g>
    </svg>`;
}

function renderBuntingPennantsSvg() {
  return `
    <svg viewBox="0 0 800 28" preserveAspectRatio="none" class="absolute top-0 left-0 right-0 w-full h-7 pointer-events-none z-10" aria-hidden="true">
      <path d="M0 4 Q200 18 400 6 Q600 18 800 4" fill="none" stroke="#92400e" stroke-width="2"/>
      <polygon points="30,6 54,8 42,24" fill="#ef4444"/>
      <polygon points="78,9 102,11 90,26" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
      <polygon points="126,11 150,12 138,27" fill="#ef4444"/>
      <polygon points="174,12 198,12 186,27" fill="#facc15"/>
      <polygon points="222,12 246,11 234,26" fill="#3b82f6"/>
      <polygon points="270,10 294,9 282,25" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
      <polygon points="318,8 342,7 330,23" fill="#ef4444"/>
      <polygon points="458,7 482,8 470,23" fill="#ef4444"/>
      <polygon points="506,9 530,10 518,25" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
      <polygon points="554,11 578,12 566,26" fill="#10b981"/>
      <polygon points="602,12 626,12 614,27" fill="#facc15"/>
      <polygon points="650,12 674,11 662,27" fill="#ef4444"/>
      <polygon points="698,11 722,9 710,26" fill="#ffffff" stroke="#e2e8f0" stroke-width="1"/>
      <polygon points="746,8 770,6 758,24" fill="#3b82f6"/>
    </svg>`;
}

// ════════════════════════════════════════════════════════════════════════════
// Input Binding & Rope UI Physics
// ════════════════════════════════════════════════════════════════════════════

function bindTeamAnswerButtons(container, team, onSelect) {
  const signal = tugAbortController?.signal;
  const opts = signal ? { signal } : undefined;

  container.querySelectorAll(`.tug-btn-${team}`).forEach((btn) => {
    let handledByPointer = false;
    const trigger = () => {
      const now = Date.now();
      if (now - (tugLastTapTime[team] || 0) < 140) return;
      tugLastTapTime[team] = now;
      const choice = decodeURIComponent(btn.getAttribute('data-opt') || '');
      onSelect(team, choice, btn);
    };

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handledByPointer = true;
      trigger();
    }, opts);

    btn.addEventListener('click', () => {
      if (handledByPointer) {
        handledByPointer = false;
        return;
      }
      trigger();
    }, opts);

    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handledByPointer = false;
        trigger();
      }
    }, opts);
  });

  container.querySelectorAll('.tug-speak-btn').forEach((speakBtn) => {
    speakBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const text = speakBtn.getAttribute('data-speak-text') || '';
      sfx.speakId(text, { force: true });
    }, opts);
  });
}

function pulsePullEffect(team) {
  const fxEl = document.getElementById(`tug-fx-${team}`);
  if (fxEl) {
    fxEl.setAttribute('opacity', '1');
    scheduleTugTimeout(() => {
      fxEl.setAttribute('opacity', '0');
    }, 360);
  }
}

function updateRopeUI() {
  const track = document.getElementById('tug-rope-track');
  if (track) {
    const clamped = Math.max(-WIN_THRESHOLD, Math.min(WIN_THRESHOLD, ropePosition));
    const pctShift = (clamped / WIN_THRESHOLD) * 38;
    track.style.transform = `translateX(${pctShift.toFixed(2)}%)`;
  }

  const redStatEl = document.getElementById('tug-red-stat');
  const blueStatEl = document.getElementById('tug-blue-stat');
  const noteEl = document.getElementById('tug-mapel-note');

  if (redStatEl) {
    redStatEl.textContent = `${teamStats.red.correct} Benar${teamStats.red.streak >= 2 ? ` • 🔥${teamStats.red.streak}x` : ''}`;
  }
  if (blueStatEl) {
    blueStatEl.textContent = `${teamStats.blue.correct} Benar${teamStats.blue.streak >= 2 ? ` • 🔥${teamStats.blue.streak}x` : ''}`;
  }
  if (noteEl) {
    if (lastMapelFallbackNote) {
      noteEl.textContent = lastMapelFallbackNote;
      noteEl.classList.remove('hidden');
    } else {
      noteEl.classList.add('hidden');
    }
  }
}

function checkWinCondition() {
  if (isGameOver) return true;
  if (ropePosition <= -WIN_THRESHOLD) {
    ropePosition = -WIN_THRESHOLD;
    updateRopeUI();
    endGame('red');
    return true;
  }
  if (ropePosition >= WIN_THRESHOLD) {
    ropePosition = WIN_THRESHOLD;
    updateRopeUI();
    endGame('blue');
    return true;
  }
  return false;
}

function recordMiss(qObj) {
  if (!qObj) return;
  if (missedQuestions.length < 6 && !missedQuestions.some((m) => m.q === qObj.q)) {
    missedQuestions.push({
      mapel: qObj.mapel || 'Umum',
      q: qObj.q,
      a: qObj.a,
      explanation: qObj.explanation || '',
    });
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Question Board Renderers (Sync & Async Modes)
// ════════════════════════════════════════════════════════════════════════════

function renderQuestionCardHtml(team, qObj, optionsList) {
  const isRed = team === 'red';
  const letterChipCls = isRed ? 'bg-rose-500 text-white' : 'bg-blue-600 text-white';
  const cardBorder = isRed ? 'border-rose-300' : 'border-blue-300';
  const pillCls = isRed
    ? 'bg-rose-100 text-rose-800 border-rose-300'
    : 'bg-blue-100 text-blue-800 border-blue-300';
  const streak = teamStats[team].streak;

  return `
    <div class="w-full max-w-2xl mx-auto px-1.5 sm:px-3 space-y-2.5 sm:space-y-3 my-auto">
      <div class="flex flex-wrap items-center justify-between gap-1.5">
        <div class="flex items-center gap-1.5">
          <span class="arcade-pill border ${pillCls}">
            ${isRed ? '🔴 Tim Merah' : '🔵 Tim Biru'}
          </span>
          ${streak >= 2 ? `<span class="arcade-pill bg-amber-100 text-amber-900 border border-amber-300 arcade-pop">🔥 ${streak}x</span>` : ''}
        </div>
        <div class="flex items-center gap-1.5">
          ${getMapelBadgeHtml(qObj.mapel)}
          <button
            type="button"
            class="arcade-speak-btn tug-speak-btn"
            data-speak-text="${escapeTugHtml(qObj.q)}"
            aria-label="Bacakan soal untuk ${isRed ? 'Tim Merah' : 'Tim Biru'}"
            title="Bacakan soal"
            style="width:36px;height:36px;"
          >
            <i class="fas fa-volume-high text-sm" aria-hidden="true"></i>
          </button>
        </div>
      </div>

      <!-- Kartu Soal Cerah Cream/Putih Berkontras Tinggi -->
      <div class="arcade-card ${cardBorder} p-3.5 sm:p-5" style="background: #fffdf7;">
        <p class="arcade-display text-base sm:text-xl xl:text-2xl font-black text-slate-900 leading-snug break-words">
          ${escapeTugHtml(qObj.q)}
        </p>
      </div>

      <!-- 4 Tombol Jawaban 3D Berlabel A / B / C / D -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
        ${optionsList.map((opt, idx) => `
          <button
            type="button"
            data-opt="${encodeURIComponent(opt)}"
            data-keyboard-handled="true"
            class="tug-btn-${team} arcade-btn arcade-btn-lg arcade-btn-white w-full justify-start text-left px-3 py-2.5 focus-visible:ring-4 focus-visible:ring-amber-400"
            style="touch-action: manipulation;"
          >
            <span class="w-8 h-8 sm:w-9 sm:h-9 rounded-xl ${letterChipCls} arcade-display font-black text-base sm:text-lg flex items-center justify-center shrink-0 shadow-sm">
              ${OPTION_LETTERS[idx] || String(idx + 1)}
            </span>
            <span class="break-words text-sm sm:text-base xl:text-lg font-extrabold text-slate-900 leading-tight flex-1">
              ${escapeTugHtml(opt)}
            </span>
          </button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderBoards() {
  if (gameMode === 'sync') {
    renderTeamQuestionSync('red');
    renderTeamQuestionSync('blue');
  } else {
    renderTeamQuestionAsync('red');
    renderTeamQuestionAsync('blue');
  }
}

function renderTeamQuestionSync(team) {
  const container = document.getElementById(`tug-${team}-zone`);
  if (!container || !sharedQuestion) return;
  const teamOpts = fisherYatesShuffle(sharedQuestion.opts);
  container.innerHTML = renderQuestionCardHtml(team, sharedQuestion, teamOpts);
  bindTeamAnswerButtons(container, team, handleSyncAnswer);
}

function renderTeamQuestionAsync(team) {
  const container = document.getElementById(`tug-${team}-zone`);
  if (!container) return;
  const qObj = team === 'red' ? currentQRed : currentQBlue;
  if (!qObj) return;
  container.innerHTML = renderQuestionCardHtml(team, qObj, qObj.opts);
  bindTeamAnswerButtons(container, team, handleAsyncAnswer);
}

function showBriefExplainStrip(qObj, winnerTeam, onNext) {
  const strip = document.getElementById('tug-brief-strip');
  if (!strip) {
    onNext();
    return;
  }
  const expText = qObj.explanation || `Jawaban tepat adalah ${qObj.a}.`;
  const teamBadge = winnerTeam === 'red' ? '🔴 Tim Merah menarik kuat!' : '🔵 Tim Biru menarik kuat!';
  strip.innerHTML = `
    <div class="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-slate-900 shadow-md arcade-pop">
      <div class="flex-1 min-w-0 text-xs sm:text-sm font-bold leading-snug">
        <span class="font-black text-emerald-800 mr-1.5">${escapeTugHtml(teamBadge)}</span>
        <span class="font-black text-slate-900">✅ ${escapeTugHtml(qObj.a)}</span>
        <span class="text-slate-700"> — ${escapeTugHtml(expText)}</span>
      </div>
      <button type="button" id="btn-tug-brief-next" class="arcade-btn arcade-btn-emerald arcade-btn-sm shrink-0">
        Lanjut ▶
      </button>
    </div>
  `;
  strip.classList.remove('hidden');

  let advanced = false;
  let briefTask = null;
  const advance = () => {
    if (advanced || isGameOver) return;
    if (isPaused) return;
    advanced = true;
    cancelPausableTugTask(briefTask);
    strip.classList.add('hidden');
    strip.innerHTML = '';
    onNext();
  };

  const nextBtn = document.getElementById('btn-tug-brief-next');
  const signal = tugAbortController?.signal;
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (isPaused || isGameOver) return;
      sfx.playClick();
      advance();
    }, signal ? { signal } : undefined);
  }
  briefTask = schedulePausableTugTimeout(advance, 2600);
}

function handleSyncAnswer(team, choice, btn) {
  if (isGameOver || isPaused || roundLocked || !sharedQuestion) return;
  const isRed = team === 'red';
  const isCorrect = choice === sharedQuestion.a;
  teamStats[team].answered += 1;

  if (isCorrect) {
    roundLocked = true;
    teamStats[team].correct += 1;
    teamStats[team].streak += 1;
    teamStats[team].bestStreak = Math.max(teamStats[team].bestStreak, teamStats[team].streak);

    sfx.playTug();
    if (teamStats[team].streak >= 3) {
      sfx.playCombo(teamStats[team].streak);
    } else {
      sfx.playCorrect();
    }

    pulsePullEffect(team);
    spawnBurst(btn, {
      kind: teamStats[team].streak >= 3 ? 'stars' : 'sparkles',
      count: teamStats[team].streak >= 3 ? 16 : 10,
      colors: isRed ? ['#ef4444', '#facc15', '#ffffff'] : ['#2563eb', '#38bdf8', '#facc15'],
    });
    spawnFloatText(
      btn,
      teamStats[team].streak >= 3 ? 'TARIK SUPER! 🔥' : 'TARIK KUAT! 💪',
      { tone: teamStats[team].streak >= 3 ? 'combo' : 'good' }
    );

    btn.classList.remove('arcade-btn-white');
    btn.classList.add('arcade-btn-emerald', 'arcade-pop');

    ropePosition = isRed
      ? Math.max(-WIN_THRESHOLD, ropePosition - 24)
      : Math.min(WIN_THRESHOLD, ropePosition + 24);
    updateRopeUI();

    if (checkWinCondition()) return;

    const answeredQ = sharedQuestion;
    const loadNextSync = () => {
      if (isGameOver || isPaused) return;
      sharedQuestion = getNextQuestion();
      roundLocked = false;
      renderBoards();
    };

    if (briefExplainEnabled) {
      showBriefExplainStrip(answeredQ, team, loadNextSync);
    } else {
      schedulePausableTugTimeout(loadNextSync, 460);
    }
  } else {
    sfx.playWrong();
    teamStats[team].wrong += 1;
    teamStats[team].streak = 0;
    recordMiss(sharedQuestion);

    spawnFloatText(btn, 'Tali meleset!', { tone: 'oops' });
    btn.classList.remove('arcade-btn-white');
    btn.classList.add('arcade-btn-red', 'arcade-wiggle');

    // Penalti salah: tali bergeser ke lawan — WAJIB cek kondisi menang agar tidak macet!
    ropePosition = isRed
      ? Math.min(WIN_THRESHOLD, ropePosition + 8)
      : Math.max(-WIN_THRESHOLD, ropePosition - 8);
    updateRopeUI();

    if (checkWinCondition()) return;

    scheduleTugTimeout(() => {
      btn.classList.remove('arcade-btn-red', 'arcade-wiggle');
      btn.classList.add('arcade-btn-white');
    }, 420);
  }
}

function handleAsyncAnswer(team, choice, btn) {
  if (isGameOver || isPaused) return;
  const isRed = team === 'red';
  const qObj = isRed ? currentQRed : currentQBlue;
  if (!qObj) return;

  const isCorrect = choice === qObj.a;
  teamStats[team].answered += 1;

  if (isCorrect) {
    teamStats[team].correct += 1;
    teamStats[team].streak += 1;
    teamStats[team].bestStreak = Math.max(teamStats[team].bestStreak, teamStats[team].streak);

    sfx.playTug();
    if (teamStats[team].streak >= 3) {
      sfx.playCombo(teamStats[team].streak);
    } else {
      sfx.playCorrect();
    }

    pulsePullEffect(team);
    spawnBurst(btn, {
      kind: teamStats[team].streak >= 3 ? 'stars' : 'sparkles',
      count: 12,
      colors: isRed ? ['#ef4444', '#facc15', '#ffffff'] : ['#2563eb', '#38bdf8', '#facc15'],
    });
    spawnFloatText(btn, 'TARIK KUAT! 💪', { tone: teamStats[team].streak >= 3 ? 'combo' : 'good' });

    btn.classList.remove('arcade-btn-white');
    btn.classList.add('arcade-btn-emerald', 'arcade-pop');

    ropePosition = isRed
      ? Math.max(-WIN_THRESHOLD, ropePosition - 20)
      : Math.min(WIN_THRESHOLD, ropePosition + 20);
    updateRopeUI();

    if (checkWinCondition()) return;

    schedulePausableTugTimeout(() => {
      if (isGameOver || isPaused) return;
      if (isRed) currentQRed = getNextQuestion();
      else currentQBlue = getNextQuestion();
      renderTeamQuestionAsync(team);
    }, 260);
  } else {
    sfx.playWrong();
    teamStats[team].wrong += 1;
    teamStats[team].streak = 0;
    recordMiss(qObj);

    spawnFloatText(btn, 'Tali meleset!', { tone: 'oops' });
    btn.classList.remove('arcade-btn-white');
    btn.classList.add('arcade-btn-red', 'arcade-wiggle');

    // Penalti salah — WAJIB cek kondisi menang!
    ropePosition = isRed
      ? Math.min(WIN_THRESHOLD, ropePosition + 6)
      : Math.max(-WIN_THRESHOLD, ropePosition - 6);
    updateRopeUI();

    if (checkWinCondition()) return;

    scheduleTugTimeout(() => {
      btn.classList.remove('arcade-btn-red', 'arcade-wiggle');
      btn.classList.add('arcade-btn-white');
    }, 420);
  }
}

// ════════════════════════════════════════════════════════════════════════════
// Teacher Discuss Modal, Mud Splash & Victory Podium
// ════════════════════════════════════════════════════════════════════════════

function openTeacherPauseModal() {
  if (isGameOver) return;
  const pauseOverlay = document.getElementById('tug-pause-overlay');
  if (!pauseOverlay) return;

  isPaused = true;
  pauseTugPendingTasks();
  sfx.playClick();

  const activeQ = gameMode === 'sync' ? sharedQuestion : currentQRed;
  const secondQ = gameMode === 'async' ? currentQBlue : null;

  const fallbackExp = activeQ
    ? `Ajak murid mendiskusikan konsep ${activeQ.mapel || 'materi'} di balik jawaban "${activeQ.a}".`
    : 'Guru dapat membahas konsep soal yang sedang tampil sebelum lomba dilanjutkan.';

  const questionStr = activeQ ? activeQ.q : 'Pertandingan tarik tambang sedang dijeda.';
  const answerStr = activeQ
    ? `${activeQ.a}${secondQ ? `   |   🔵 Tim Biru: ${secondQ.a}` : ''}`
    : '';
  const explanationStr = activeQ?.explanation || fallbackExp;
  const tipStr = secondQ
    ? `Soal Tim Biru: "${secondQ.q}" → ${secondQ.explanation || secondQ.a}`
    : 'Tanyakan kepada murid alasan memilih jawabannya agar pemahaman makin kuat!';

  pauseOverlay.innerHTML = renderTeacherDiscussModal({
    id: 'tug-discuss-dialog',
    title: 'Mode Jeda & Bahas Guru',
    badge: `${FASE_LABELS[selectedFase] || 'SD'} • ${activeQ?.mapel || 'Cerdas Cermat'}`,
    question: questionStr,
    answer: answerStr,
    explanation: explanationStr,
    tip: tipStr,
    speakText: activeQ ? `${activeQ.q} Jawabannya adalah ${activeQ.a}. ${explanationStr}` : '',
    resumeId: 'btn-tug-resume',
    resumeLabel: '▶ Lanjutkan Tarik Tambang',
  });
  pauseOverlay.classList.remove('hidden');

  const signal = tugAbortController?.signal;
  const opts = signal ? { signal } : undefined;

  const resumeBtn = document.getElementById('btn-tug-resume');
  if (resumeBtn) {
    resumeBtn.addEventListener('click', () => {
      isPaused = false;
      pauseOverlay.classList.add('hidden');
      pauseOverlay.innerHTML = '';
      sfx.stopSpeech();
      sfx.playClick();
      resumeTugPendingTasks();
    }, opts);
  }

  pauseOverlay.querySelectorAll('[data-arcade-speak]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = btn.getAttribute('data-arcade-speak') || '';
      sfx.speakId(text, { force: true });
    }, opts);
  });
}

function getTeamAccuracy(stats) {
  if (!stats || stats.answered <= 0) return 0;
  return Math.round((stats.correct / stats.answered) * 100);
}

function triggerMudSplashVisual() {
  const mudPit = document.getElementById('tug-mud-pit');
  const mudSplash = document.getElementById('tug-mud-splash');
  if (mudSplash) {
    mudSplash.classList.remove('hidden');
    mudSplash.classList.add('arcade-pop');
  }
  if (mudPit) {
    spawnBurst(mudPit, {
      kind: 'confetti',
      count: 18,
      colors: ['#78350f', '#92400e', '#d97706', '#38bdf8', '#fde68a'],
    });
    spawnFloatText(mudPit, 'BYUR! 💦 LUMPUR!', { tone: 'combo' });
  }
}

function endGame(winnerTeam) {
  isGameOver = true;
  isPaused = false;
  clearTugTimeouts();

  const pauseOverlay = document.getElementById('tug-pause-overlay');
  if (pauseOverlay) {
    pauseOverlay.classList.add('hidden');
    pauseOverlay.innerHTML = '';
  }

  // Hilarious splash when the losing team falls into the central mud pit!
  sfx.playSplash();
  triggerMudSplashVisual();

  scheduleTugTimeout(() => {
    sfx.playVictory();
    sfx.playCrowdCheer();
    launchConfetti();

    const isRed = winnerTeam === 'red';
    const modal = document.getElementById('tug-winner-modal');
    const modalBody = document.getElementById('tug-winner-body');
    if (!modal || !modalBody) return;

    const redAcc = getTeamAccuracy(teamStats.red);
    const blueAcc = getTeamAccuracy(teamStats.blue);

    const podium = isRed
      ? [
          { rank: 1, name: 'Tim Merah', score: `${teamStats.red.correct} Tarikan`, color: '#ef4444', emoji: '🚩' },
          { rank: 2, name: 'Tim Biru', score: `${teamStats.blue.correct} Tarikan`, color: '#2563eb', emoji: '💦' },
        ]
      : [
          { rank: 1, name: 'Tim Biru', score: `${teamStats.blue.correct} Tarikan`, color: '#2563eb', emoji: '🚩' },
          { rank: 2, name: 'Tim Merah', score: `${teamStats.red.correct} Tarikan`, color: '#ef4444', emoji: '💦' },
        ];

    const statsHtml = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left max-w-2xl mx-auto">
        <div class="rounded-2xl bg-rose-50 border-2 border-rose-200 p-3.5">
          <div class="text-xs font-black uppercase tracking-wider text-rose-700 mb-1">🔴 Tim Merah</div>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="bg-white rounded-xl p-2 border border-rose-100">
              <div class="text-xs text-slate-500 font-bold">Benar</div>
              <div class="arcade-display text-lg font-black text-rose-700">${teamStats.red.correct}</div>
            </div>
            <div class="bg-white rounded-xl p-2 border border-rose-100">
              <div class="text-xs text-slate-500 font-bold">Akurasi</div>
              <div class="arcade-display text-lg font-black text-emerald-700">${redAcc}%</div>
            </div>
            <div class="bg-white rounded-xl p-2 border border-rose-100">
              <div class="text-xs text-slate-500 font-bold">Streak</div>
              <div class="arcade-display text-lg font-black text-amber-600">${teamStats.red.bestStreak}x</div>
            </div>
          </div>
        </div>
        <div class="rounded-2xl bg-blue-50 border-2 border-blue-200 p-3.5">
          <div class="text-xs font-black uppercase tracking-wider text-blue-700 mb-1">🔵 Tim Biru</div>
          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="bg-white rounded-xl p-2 border border-blue-100">
              <div class="text-xs text-slate-500 font-bold">Benar</div>
              <div class="arcade-display text-lg font-black text-blue-700">${teamStats.blue.correct}</div>
            </div>
            <div class="bg-white rounded-xl p-2 border border-blue-100">
              <div class="text-xs text-slate-500 font-bold">Akurasi</div>
              <div class="arcade-display text-lg font-black text-emerald-700">${blueAcc}%</div>
            </div>
            <div class="bg-white rounded-xl p-2 border border-blue-100">
              <div class="text-xs text-slate-500 font-bold">Streak</div>
              <div class="arcade-display text-lg font-black text-amber-600">${teamStats.blue.bestStreak}x</div>
            </div>
          </div>
        </div>
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-slate-600">
        <span class="arcade-pill bg-white border-slate-200">${escapeTugHtml(FASE_LABELS[selectedFase] || selectedFase)}</span>
        <span class="arcade-pill bg-white border-slate-200">${escapeTugHtml(selectedMapel === 'all' ? 'Semua Mapel' : selectedMapel)}</span>
        <span class="arcade-pill bg-white border-slate-200">${escapeTugHtml(gameMode === 'sync' ? 'Mode Serempak' : 'Mode Bebas')}</span>
      </div>
    `;

    const reviewItems = missedQuestions.slice(0, 4).map((m) => ({
      question: `[${m.mapel}] ${m.q}`,
      answer: `${m.a}${m.explanation ? ` — ${m.explanation}` : ''}`,
    }));

    modalBody.innerHTML = renderVictoryPodium({
      title: isRed ? '🏆 TIM MERAH JUARA 17-AGUSTUSAN!' : '🏆 TIM BIRU JUARA 17-AGUSTUSAN!',
      subtitle: `${isRed ? 'Tim Biru' : 'Tim Merah'} nyemplung ke kubangan lumpur! Kompak dan cerdas sekali!`,
      podium,
      statsHtml,
      reviewItems,
      primaryBtnId: 'btn-tug-play-again',
      primaryLabel: '🔄 Main Lagi',
      copyBtnId: 'btn-tug-copy-summary',
      copyLabel: '📋 Salin Rekap Nilai',
    });

    modal.classList.remove('hidden');

    const signal = tugAbortController?.signal;
    const opts = signal ? { signal } : undefined;

    const againBtn = document.getElementById('btn-tug-play-again');
    if (againBtn) {
      againBtn.addEventListener('click', () => {
        sfx.playClick();
        resetTugRound();
      }, opts);
    }

    const copyBtn = document.getElementById('btn-tug-copy-summary');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const missedSummary = missedQuestions.length > 0
          ? `\nTopik Perlu Dibahas:\n${missedQuestions.slice(0, 5).map((m) => `- [${m.mapel}] ${m.q} → ${m.a}`).join('\n')}`
          : '\nTopik Perlu Dibahas: Tidak ada (Semua jawaban akurat!)';

        const text = [
          `🏆 Rekap Tarik Tambang 17-Agustusan IFP (${window.state?.settings?.nama_kkg || 'Portal KKG'})`,
          `Juara: ${isRed ? 'Tim Merah' : 'Tim Biru'}`,
          `Jenjang: ${FASE_LABELS[selectedFase] || selectedFase} | Tingkat: ${TINGKAT_LABELS[selectedTingkat] || selectedTingkat} | Mapel: ${selectedMapel === 'all' ? 'Semua Mapel' : selectedMapel}`,
          `Mode: ${gameMode === 'sync' ? 'Ronde Serempak' : 'Adu Cepat Bebas'} | Target Tarikan: ${WIN_THRESHOLD} Poin`,
          `🔴 Tim Merah: ${teamStats.red.correct} benar (${redAcc}%) | Streak terbaik ${teamStats.red.bestStreak}x`,
          `🔵 Tim Biru: ${teamStats.blue.correct} benar (${blueAcc}%) | Streak terbaik ${teamStats.blue.bestStreak}x`,
        ].join('\n') + missedSummary;

        const onCopied = () => {
          copyBtn.textContent = '✅ Tersalin!';
          scheduleTugTimeout(() => {
            copyBtn.textContent = '📋 Salin Rekap Nilai';
          }, 2000);
        };
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(text).then(onCopied).catch(() => {
            window.showToast?.('Gagal menyalin rekap ke clipboard.', 'error');
          });
        } else {
          window.showToast?.('Browser tidak mendukung salin otomatis di koneksi non-HTTPS.', 'info');
        }
      }, opts);
    }
  }, 520);
}

function setSettingsDrawer(open) {
  settingsDrawerOpen = Boolean(open);
  const drawer = document.getElementById('tug-settings-drawer');
  const toggleBtn = document.getElementById('btn-tug-settings-toggle');
  if (drawer) {
    drawer.classList.toggle('hidden', !settingsDrawerOpen);
  }
  if (toggleBtn) {
    toggleBtn.setAttribute('aria-expanded', settingsDrawerOpen ? 'true' : 'false');
  }
}

function syncBriefToggleUI() {
  const btn = document.getElementById('btn-tug-brief-toggle');
  if (!btn) return;
  const isAsync = gameMode === 'async';
  btn.disabled = isAsync;
  btn.classList.toggle('hidden', isAsync);
  btn.setAttribute('aria-hidden', isAsync ? 'true' : 'false');
  btn.setAttribute('aria-pressed', !isAsync && briefExplainEnabled ? 'true' : 'false');
  btn.classList.toggle('arcade-btn-emerald', !isAsync && briefExplainEnabled);
  btn.classList.toggle('arcade-btn-white', isAsync || !briefExplainEnabled);
  btn.title = isAsync
    ? 'Bahas Singkat hanya tersedia di Mode Ronde Serempak'
    : 'Tampilkan pembahasan singkat setelah jawaban benar';
  btn.innerHTML = briefExplainEnabled
    ? '<i class="fas fa-lightbulb" aria-hidden="true"></i><span>Bahas: ON</span>'
    : '<i class="fas fa-lightbulb" aria-hidden="true"></i><span>Bahas: OFF</span>';
}

function releaseUnplayedPreviewQuestions() {
  if (teamStats.red.answered > 0 || teamStats.blue.answered > 0) return;
  for (const q of [sharedQuestion, currentQRed, currentQBlue]) {
    if (q) usedQuestionKeys.delete(makeQuestionKey(q));
  }
}

function resetTugRound(opts = {}) {
  if (opts && opts.filterChanged) {
    releaseUnplayedPreviewQuestions();
  }
  clearTugTimeouts();
  sfx.stopSpeech();
  cleanupArcadeFx();

  ropePosition = 0;
  isGameOver = false;
  isPaused = false;
  roundLocked = false;
  teamStats = {
    red: createTugTeamStats(),
    blue: createTugTeamStats(),
  };
  missedQuestions = [];

  const pauseOverlay = document.getElementById('tug-pause-overlay');
  if (pauseOverlay) {
    pauseOverlay.classList.add('hidden');
    pauseOverlay.innerHTML = '';
  }
  document.getElementById('tug-winner-modal')?.classList.add('hidden');
  const briefStrip = document.getElementById('tug-brief-strip');
  if (briefStrip) {
    briefStrip.classList.add('hidden');
    briefStrip.innerHTML = '';
  }
  const mudSplash = document.getElementById('tug-mud-splash');
  if (mudSplash) {
    mudSplash.classList.add('hidden');
    mudSplash.classList.remove('arcade-pop');
  }

  if (gameMode === 'sync') {
    sharedQuestion = getNextQuestion();
    currentQRed = null;
    currentQBlue = null;
  } else {
    sharedQuestion = null;
    currentQRed = getNextQuestion();
    currentQBlue = getNextQuestion();
  }

  syncBriefToggleUI();
  updateRopeUI();
  renderBoards();
}

export function renderTugOfWar() {
  return `
    <div class="arcade-stage-day flex flex-col w-full h-full select-none overflow-y-auto md:overflow-hidden relative">

      <!-- SLIM 1-ROW TOP BAR (Maksimal Tinggi Layar 72" IFP!) -->
      <div class="bg-white/95 backdrop-blur-md px-3 sm:px-5 py-2 border-b-2 border-amber-200 shadow-sm relative z-30 shrink-0">
        <div class="flex flex-wrap items-center justify-between gap-2">

          <!-- Left: Red Win Indicator & Live Stat -->
          <div class="flex items-center gap-2">
            <span class="arcade-pill bg-rose-100 text-rose-800 border border-rose-300">
              🚩 Menang Merah
            </span>
            <span id="tug-red-stat" class="text-xs font-extrabold text-rose-700 hidden sm:inline">0 Benar</span>
          </div>

          <!-- Center: Compact Primary Controls + Atur Lomba Drawer Trigger -->
          <div class="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
            <select id="tug-fase-select" aria-label="Pilih Fase" class="bg-sky-50 text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-sky-200 font-extrabold cursor-pointer">
              <option value="fase-a">🌱 Fase A (Kls 1–2)</option>
              <option value="fase-b" selected>🌿 Fase B (Kls 3–4)</option>
              <option value="fase-c">🌳 Fase C (Kls 5–6)</option>
            </select>

            <select id="tug-mapel-select" aria-label="Filter Mata Pelajaran" class="bg-emerald-50 text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-emerald-200 font-extrabold cursor-pointer">
              <option value="all" selected>📚 Semua Mapel</option>
              <option value="Matematika">📐 Matematika</option>
              <option value="IPAS">🌿 IPAS</option>
              <option value="B. Indonesia">📖 B. Indonesia</option>
              <option value="Pancasila">🦅 Pancasila</option>
              <option value="B. Inggris">🌍 B. Inggris</option>
              <option value="PJOK">⚽ PJOK</option>
              <option value="Seni">🎨 Seni</option>
            </select>

            <button type="button" id="btn-tug-settings-toggle" aria-expanded="false" aria-controls="tug-settings-drawer" class="arcade-btn arcade-btn-white arcade-btn-sm">
              <span>⚙️ Atur Lomba</span>
            </button>

            <button type="button" id="btn-tug-brief-toggle" aria-pressed="false" class="arcade-btn arcade-btn-white arcade-btn-sm" title="Tampilkan pembahasan singkat setelah jawaban benar">
              <i class="fas fa-lightbulb" aria-hidden="true"></i>
              <span>Bahas: OFF</span>
            </button>

            <button type="button" id="btn-tug-pause" class="arcade-btn arcade-btn-amber arcade-btn-sm">
              <i class="fas fa-pause" aria-hidden="true"></i>
              <span>Jeda &amp; Bahas</span>
            </button>
          </div>

          <!-- Right: Live Stat & Blue Win Indicator -->
          <div class="flex items-center gap-2">
            <span id="tug-blue-stat" class="text-xs font-extrabold text-blue-700 hidden sm:inline">0 Benar</span>
            <span class="arcade-pill bg-blue-100 text-blue-800 border border-blue-300">
              Menang Biru 🚩
            </span>
          </div>
        </div>

        <!-- Secondary Settings Popover ("⚙️ Atur Lomba") -->
        <div id="tug-settings-drawer" class="hidden mt-2.5 p-3 rounded-2xl bg-amber-50 border-2 border-amber-300 shadow-lg">
          <div class="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            <label class="flex items-center gap-1.5 text-xs font-black text-slate-700">
              <span>Tingkat:</span>
              <select id="tug-tingkat-select" class="bg-white text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-slate-200 font-extrabold cursor-pointer">
                <option value="mudah">🟢 Mudah</option>
                <option value="sedang" selected>🟡 Sedang</option>
                <option value="hebat">🔴 Hebat</option>
              </select>
            </label>

            <label class="flex items-center gap-1.5 text-xs font-black text-slate-700">
              <span>Paket:</span>
              <select id="tug-paket-select" class="bg-white text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-slate-200 font-extrabold cursor-pointer">
                <option value="all" selected>🎲 Acak Semua</option>
                <option value="1">Paket 1</option>
                <option value="2">Paket 2</option>
                <option value="3">Paket 3</option>
                <option value="4">Paket 4</option>
                <option value="5">Paket 5</option>
              </select>
            </label>

            <label class="flex items-center gap-1.5 text-xs font-black text-slate-700">
              <span>Mode:</span>
              <select id="tug-mode-select" class="bg-white text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-slate-200 font-extrabold cursor-pointer">
                <option value="sync" selected>🤝 Ronde Serempak</option>
                <option value="async">⚡ Adu Cepat Bebas</option>
              </select>
            </label>

            <label class="flex items-center gap-1.5 text-xs font-black text-slate-700">
              <span>Target:</span>
              <select id="tug-target-select" class="bg-white text-slate-800 text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border-2 border-slate-200 font-extrabold cursor-pointer" title="Target Jarak Tarikan Menang">
                <option value="60">⚡ Cepat (60 Poin)</option>
                <option value="80" selected>⚖️ Standar (80 Poin)</option>
                <option value="100">🔥 Panjang (100 Poin)</option>
              </select>
            </label>

            <button type="button" id="btn-tug-restart-round" class="arcade-btn arcade-btn-sky arcade-btn-sm">
              🔄 Mulai Ulang
            </button>
          </div>
        </div>

        <p id="tug-mapel-note" class="hidden text-center text-xs font-bold text-amber-800 bg-amber-100 border border-amber-300 rounded-xl px-3 py-1 mt-1.5"></p>
      </div>

      <!-- FESTIVAL 17-AGUSTUSAN ARENA: SKY, BUNTING, GRASS, CENTRAL MUD PIT & 3v3 TUG TEAMS -->
      <div class="px-3 sm:px-5 pt-2 pb-1 shrink-0 z-20">
        <div class="relative rounded-2xl border-2 border-emerald-500 overflow-hidden shadow-md flex items-center" style="height: 108px; background: linear-gradient(180deg, #7dd3fc 0%, #e0f2fe 52%, #4ade80 52%, #22c55e 100%);">

          <!-- Bendera Karnaval 17-Agustusan -->
          ${renderBuntingPennantsSvg()}

          <!-- Matahari Ceria -->
          <div class="absolute top-2 right-10 w-8 h-8 rounded-full pointer-events-none" style="background: radial-gradient(circle, #fef08a 0%, #facc15 70%, #f59e0b 100%);"></div>

          <!-- Garis Menang Kiri (12% - Tim Merah) -->
          <div class="absolute top-0 bottom-0 w-1.5 border-r-2 border-dashed border-rose-600 z-10 pointer-events-none" style="left: 12%; background: rgba(239, 68, 68, 0.25);"></div>

          <!-- Garis Menang Kanan (88% - Tim Biru) -->
          <div class="absolute top-0 bottom-0 w-1.5 border-l-2 border-dashed border-blue-600 z-10 pointer-events-none" style="right: 12%; background: rgba(37, 99, 235, 0.25);"></div>

          <!-- Kubangan Lumpur Lucu di Tengah Lapangan -->
          <div id="tug-mud-pit" class="absolute bottom-1 left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center">
            <div id="tug-mud-splash" class="hidden text-xl sm:text-2xl leading-none -mb-2">💦🟤💦</div>
            <svg viewBox="0 0 140 34" width="132" height="32" aria-hidden="true">
              <ellipse cx="70" cy="21" rx="64" ry="12" fill="#78350f" stroke="#451a03" stroke-width="2"/>
              <ellipse cx="70" cy="19" rx="52" ry="8" fill="#92400e"/>
              <ellipse cx="48" cy="18" rx="10" ry="3" fill="#b45309" opacity="0.7"/>
              <circle cx="88" cy="19" r="3" fill="#d97706" opacity="0.8"/>
              <circle cx="96" cy="15" r="2" fill="#fde68a" opacity="0.75"/>
            </svg>
          </div>

          <!-- Trek Tali Tambang & 3v3 Tim Kartun -->
          <div id="tug-rope-track" class="absolute inset-0 flex items-center justify-center z-20 pointer-events-none" style="transform: translateX(0%); transition: transform 320ms cubic-bezier(.22,1,.36,1);">
            ${renderTugTeamsSvg()}
          </div>

        </div>
      </div>

      <!-- OPTIONAL BRIEF EXPLANATION STRIP ("Bahas Singkat") -->
      <div id="tug-brief-strip" class="hidden px-3 sm:px-5 pt-1 shrink-0 z-20"></div>

      <!-- MAIN SPLIT SCREEN: DUAL QUESTION BOARDS -->
      <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 divide-y-2 md:divide-y-0 md:divide-x-2 divide-amber-200 relative overflow-y-auto md:overflow-hidden">
        <div id="tug-red-zone" class="flex flex-col justify-center p-2 sm:p-4 relative overflow-y-auto h-full min-h-0" style="background: linear-gradient(180deg, #fff1f2 0%, #ffe4e6 100%);"></div>
        <div id="tug-blue-zone" class="flex flex-col justify-center p-2 sm:p-4 relative overflow-y-auto h-full min-h-0" style="background: linear-gradient(180deg, #eff6ff 0%, #dbeafe 100%);"></div>
      </div>

      <!-- TEACHER DISCUSS MODAL MOUNT -->
      <div id="tug-pause-overlay" class="hidden"></div>

      <!-- BRIGHT VICTORY PODIUM OVERLAY -->
      <div id="tug-winner-modal" class="fixed inset-0 bg-slate-950/65 backdrop-blur-sm z-50 flex items-center justify-center p-4 hidden overflow-y-auto">
        <div class="w-full max-w-3xl my-auto" id="tug-winner-body"></div>
      </div>

    </div>
  `;
}

export function initTugOfWar() {
  cleanupTugOfWar();
  tugAbortController = typeof AbortController === 'function' ? new AbortController() : null;
  const opts = tugAbortController ? { signal: tugAbortController.signal } : undefined;

  settingsDrawerOpen = false;
  setSettingsDrawer(false);
  syncBriefToggleUI();
  resetTugRound();

  const faseSelect = document.getElementById('tug-fase-select');
  if (faseSelect) {
    faseSelect.value = selectedFase;
    faseSelect.addEventListener('change', (e) => {
      selectedFase = e.target.value;
      sfx.playClick();
      resetTugRound({ filterChanged: true });
    }, opts);
  }

  const mapelSelect = document.getElementById('tug-mapel-select');
  if (mapelSelect) {
    mapelSelect.value = selectedMapel;
    mapelSelect.addEventListener('change', (e) => {
      selectedMapel = e.target.value;
      sfx.playClick();
      resetTugRound({ filterChanged: true });
    }, opts);
  }

  const settingsToggleBtn = document.getElementById('btn-tug-settings-toggle');
  if (settingsToggleBtn) {
    settingsToggleBtn.addEventListener('click', () => {
      sfx.playClick();
      setSettingsDrawer(!settingsDrawerOpen);
    }, opts);
  }

  const briefToggleBtn = document.getElementById('btn-tug-brief-toggle');
  if (briefToggleBtn) {
    briefToggleBtn.addEventListener('click', () => {
      if (gameMode === 'async') return;
      briefExplainEnabled = !briefExplainEnabled;
      sfx.playClick();
      syncBriefToggleUI();
    }, opts);
  }

  const tingkatSelect = document.getElementById('tug-tingkat-select');
  if (tingkatSelect) {
    tingkatSelect.value = selectedTingkat;
    tingkatSelect.addEventListener('change', (e) => {
      selectedTingkat = e.target.value;
      sfx.playClick();
      resetTugRound({ filterChanged: true });
    }, opts);
  }

  const paketSelect = document.getElementById('tug-paket-select');
  if (paketSelect) {
    paketSelect.value = selectedPaket;
    paketSelect.addEventListener('change', (e) => {
      selectedPaket = e.target.value;
      sfx.playClick();
      resetTugRound({ filterChanged: true });
    }, opts);
  }

  const modeSelect = document.getElementById('tug-mode-select');
  if (modeSelect) {
    modeSelect.value = gameMode;
    modeSelect.addEventListener('change', (e) => {
      gameMode = e.target.value;
      sfx.playClick();
      syncBriefToggleUI();
      resetTugRound({ filterChanged: true });
    }, opts);
  }

  const targetSelect = document.getElementById('tug-target-select');
  if (targetSelect) {
    targetSelect.value = String(WIN_THRESHOLD);
    targetSelect.addEventListener('change', (e) => {
      const parsed = parseInt(e.target.value, 10);
      WIN_THRESHOLD = Number.isFinite(parsed) && parsed > 0 ? parsed : 80;
      sfx.playClick();
      // Clamp & evaluate win immediately so mid-game target lowering never stalls or overflows!
      ropePosition = Math.max(-WIN_THRESHOLD, Math.min(WIN_THRESHOLD, ropePosition));
      updateRopeUI();
      checkWinCondition();
    }, opts);
  }

  const restartBtn = document.getElementById('btn-tug-restart-round');
  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      sfx.playClick();
      setSettingsDrawer(false);
      resetTugRound();
    }, opts);
  }

  const pauseBtn = document.getElementById('btn-tug-pause');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      setSettingsDrawer(false);
      openTeacherPauseModal();
    }, opts);
  }
}
