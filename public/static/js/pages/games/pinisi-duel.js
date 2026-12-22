/**
 * pinisi-duel.js — Game 7: Duel Pinisi Kata (Pelayaran Nusantara Siang Cerah)
 * Diadaptasi dan disempurnakan untuk Layar Sentuh IFP 72" Kurikulum Merdeka SD.
 *
 * Keunggulan Arsitektur:
 * 1. 100% Native KKG (Instan, Bebas Iframe, 100% Offline-First).
 * 2. 45 Paket Soal Literasi Berjenjang (270 Kalimat Rumpang: Fase A, B, C x Mudah, Sedang, Hebat)
 *    dengan pengacakan Fisher-Yates & lanjutan otomatis paket saudara tanpa pengulangan.
 * 3. Split-Screen Anti-Contek dengan tombol 3D taktil A/B/C/D & multi-touch independen.
 * 4. Pembahasan terlihat langsung (mode Auto-Bahas 3 dtk / Lanjut Manual) + Read-Aloud Fase A.
 * 5. Mode Jeda & Bahas Guru (renderTeacherDiscussModal) & Podium Juara + Rekap Formatif 1-klik.
 */

import { sfx, launchConfetti } from './audio.js';
import {
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  renderTeacherDiscussModal,
  cleanupArcadeFx
} from './arcade-fx.js';
import {
  getPinisiQuestions,
  getPinisiContinuationQuestions,
  shuffleFisherYates
} from './pinisi-bank.js';

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];
const AUTO_BAHAS_DELAY_MS = 3000;
const POINTS_CORRECT = 125;
const POINTS_WRONG = 50;

const FASE_LABELS = {
  'fase-a': 'Fase A (Kelas 1–2 SD)',
  'fase-b': 'Fase B (Kelas 3–4 SD)',
  'fase-c': 'Fase C (Kelas 5–6 SD)'
};

const FASE_LITERACY_TIPS = {
  'fase-a': 'Ajak murid membaca kalimat utuh dengan suara lantang agar terbiasa mengenali kosakata sehari-hari.',
  'fase-b': 'Minta murid menemukan kata kunci konteks di sebelum dan sesudah bagian rumpang sebelum memilih jawaban.',
  'fase-c': 'Diskusikan alasan ketepatan makna, kata hubung, atau ejaan baku KBBI bersama seluruh kelas.'
};

const DIFF_LABELS = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  hebat: 'Hebat'
};

// Pelacak global seluruh timer agar 100% bersih saat cleanup maupun mulai ronde baru
const activeTimers = new Set();

const gameState = {
  active: false,
  gameWon: false,
  isPaused: false,
  fase: 'fase-a', // 'fase-a' | 'fase-b' | 'fase-c'
  difficulty: 'mudah', // 'mudah' | 'sedang' | 'hebat'
  paket: 'all', // 'all' | '1' | '2' | '3' | '4' | '5'
  targetScore: 1000,
  bahasMode: 'auto', // 'auto' (3 detik) | 'manual'
  redScore: 0,
  blueScore: 0,
  redStreak: 0,
  blueStreak: 0,
  redBestCombo: 0,
  blueBestCombo: 0,
  redCorrect: 0,
  redAttempts: 0,
  blueCorrect: 0,
  blueAttempts: 0,
  questions: [],
  seenQuestions: new Set(),
  answeredHistory: [],
  isContinuation: false,
  primaryPaketTotal: 6,
  totalAnswered: 0,
  currentQIndex: 0,
  answerLocked: false,
  waitingForNext: false,
  teamAttempted: { red: false, blue: false },
  advanceTimeout: null,
  winModalTimeout: null,
  copyRecapTimeout: null,
  shipBoostTimers: { red: null, blue: null },
  consoleRingTimers: { red: null, blue: null },
  wasWaitingToAdvance: false,
  lastTapTime: { red: 0, blue: 0 }
};

let pinisiAbortController = null;

function trackTimeout(fn, delayMs) {
  const id = setTimeout(() => {
    activeTimers.delete(id);
    fn();
  }, delayMs);
  activeTimers.add(id);
  return id;
}

function cancelTrackedTimeout(id) {
  if (id !== null && id !== undefined) {
    clearTimeout(id);
    activeTimers.delete(id);
  }
  return null;
}

function clearAllTimers() {
  for (const id of activeTimers) {
    clearTimeout(id);
  }
  activeTimers.clear();
  gameState.advanceTimeout = null;
  gameState.winModalTimeout = null;
  gameState.copyRecapTimeout = null;
  gameState.shipBoostTimers.red = null;
  gameState.shipBoostTimers.blue = null;
  gameState.consoleRingTimers.red = null;
  gameState.consoleRingTimers.blue = null;
}

function escapePinisiHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function formatClozeHtml(questionObj, blankMarkup) {
  const safeSentence = escapePinisiHtml(questionObj?.q || '');
  return safeSentence.replace('_____', () => blankMarkup);
}

function buildCompletePlainSentence(questionObj) {
  const rawQ = String(questionObj?.q || '');
  const rawA = String(questionObj?.a || '');
  return rawQ.replace('_____', rawA);
}

// SVG Kapal Tim Merah: Pinisi Garuda Merah (Layar Merah-Emas + Buih Ombak + Garis Angin Turbo)
const PINISI_SHIP_RED_SVG = `
  <svg viewBox="0 0 184 96" class="block drop-shadow-md" style="width: clamp(72px, 7.2vw, 84px); height: clamp(36px, 3.6vw, 42px);" role="img" aria-label="Kapal Pinisi Garuda Merah">
    <!-- Garis Angin Turbo (muncul saat Wind-Gust Boost) -->
    <g class="pinisi-wind-gust" style="opacity: 0; transition: opacity 0.18s ease;">
      <line x1="2" y1="24" x2="30" y2="24" stroke="#fef08a" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="6" y1="38" x2="38" y2="38" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="0" y1="52" x2="28" y2="52" stroke="#fde047" stroke-width="3" stroke-linecap="round"/>
    </g>
    <!-- Buih ombak putih buritan -->
    <path d="M12 80 Q28 73 42 80 T74 82" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.92"/>
    <circle cx="16" cy="74" r="3" fill="#ffffff" opacity="0.85"/>
    <circle cx="28" cy="85" r="2.4" fill="#e0f2fe" opacity="0.85"/>
    <!-- Tiang layar ganda Pinisi -->
    <line x1="84" y1="68" x2="84" y2="12" stroke="#451a03" stroke-width="4" stroke-linecap="round"/>
    <line x1="122" y1="68" x2="122" y2="22" stroke="#451a03" stroke-width="3.4" stroke-linecap="round"/>
    <!-- Bendera Merah Putih di puncak tiang utama -->
    <rect x="84" y="9" width="22" height="5.5" fill="#ef4444" rx="1"/>
    <rect x="84" y="14.5" width="22" height="5.5" fill="#ffffff" rx="1"/>
    <!-- Layar belakang (emas-krem) -->
    <path d="M44 26 Q66 20 82 24 L80 62 Q64 56 42 62 Z" fill="#fde047" stroke="#b45309" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M52 38 Q66 34 78 37" fill="none" stroke="#dc2626" stroke-width="3" stroke-linecap="round"/>
    <!-- Layar utama Pinisi (merah garuda + pita emas) -->
    <path d="M86 18 Q106 16 120 28 L118 63 Q102 57 86 63 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M88 38 Q104 34 118 40 L118 49 Q104 43 88 47 Z" fill="#fbbf24"/>
    <!-- Layar haluan (jib merah muda cerah) -->
    <path d="M124 26 Q146 38 164 58 L124 62 Z" fill="#fb7185" stroke="#9f1239" stroke-width="2" stroke-linejoin="round"/>
    <!-- Haluan cucur Pinisi (bowsprit) -->
    <line x1="146" y1="68" x2="178" y2="52" stroke="#7c2d12" stroke-width="4" stroke-linecap="round"/>
    <!-- Kabin kayu dek -->
    <rect x="56" y="59" width="26" height="10" rx="3" fill="#b45309" stroke="#451a03" stroke-width="1.8"/>
    <circle cx="64" cy="64" r="2" fill="#fef08a"/>
    <circle cx="74" cy="64" r="2" fill="#fef08a"/>
    <!-- Lambung kayu mahoni khas Pinisi + lis emas -->
    <path d="M34 65 Q96 72 158 64 L144 82 Q94 87 46 82 Z" fill="#7c2d12" stroke="#451a03" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M40 71 Q96 77 151 70" fill="none" stroke="#fbbf24" stroke-width="2.8" stroke-linecap="round"/>
    <!-- Buih cipratan haluan -->
    <path d="M142 82 Q158 76 172 82" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.9"/>
  </svg>
`;

// SVG Kapal Tim Biru: Pinisi Bahari Biru (Layar Biru-Toska + Buih Ombak + Garis Angin Turbo)
const PINISI_SHIP_BLUE_SVG = `
  <svg viewBox="0 0 184 96" class="block drop-shadow-md" style="width: clamp(72px, 7.2vw, 84px); height: clamp(36px, 3.6vw, 42px);" role="img" aria-label="Kapal Pinisi Bahari Biru">
    <!-- Garis Angin Turbo (muncul saat Wind-Gust Boost) -->
    <g class="pinisi-wind-gust" style="opacity: 0; transition: opacity 0.18s ease;">
      <line x1="2" y1="24" x2="30" y2="24" stroke="#bae6fd" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="6" y1="38" x2="38" y2="38" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="0" y1="52" x2="28" y2="52" stroke="#fef08a" stroke-width="3" stroke-linecap="round"/>
    </g>
    <!-- Buih ombak putih buritan -->
    <path d="M12 80 Q28 73 42 80 T74 82" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.92"/>
    <circle cx="16" cy="74" r="3" fill="#ffffff" opacity="0.85"/>
    <circle cx="28" cy="85" r="2.4" fill="#cffafe" opacity="0.85"/>
    <!-- Tiang layar ganda Pinisi -->
    <line x1="84" y1="68" x2="84" y2="12" stroke="#1e293b" stroke-width="4" stroke-linecap="round"/>
    <line x1="122" y1="68" x2="122" y2="22" stroke="#1e293b" stroke-width="3.4" stroke-linecap="round"/>
    <!-- Bendera Merah Putih di puncak tiang utama -->
    <rect x="84" y="9" width="22" height="5.5" fill="#ef4444" rx="1"/>
    <rect x="84" y="14.5" width="22" height="5.5" fill="#ffffff" rx="1"/>
    <!-- Layar belakang (aqua-toska cerah) -->
    <path d="M44 26 Q66 20 82 24 L80 62 Q64 56 42 62 Z" fill="#22d3ee" stroke="#0e7490" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M52 38 Q66 34 78 37" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
    <!-- Layar utama Pinisi (biru kobalt + pita emas-langit) -->
    <path d="M86 18 Q106 16 120 28 L118 63 Q102 57 86 63 Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M88 38 Q104 34 118 40 L118 49 Q104 43 88 47 Z" fill="#38bdf8"/>
    <!-- Layar haluan (jib biru mutiara) -->
    <path d="M124 26 Q146 38 164 58 L124 62 Z" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="2" stroke-linejoin="round"/>
    <!-- Haluan cucur Pinisi (bowsprit) -->
    <line x1="146" y1="68" x2="178" y2="52" stroke="#1e3a8a" stroke-width="4" stroke-linecap="round"/>
    <!-- Kabin kayu jati dek -->
    <rect x="56" y="59" width="26" height="10" rx="3" fill="#0369a1" stroke="#0f172a" stroke-width="1.8"/>
    <circle cx="64" cy="64" r="2" fill="#fde047"/>
    <circle cx="74" cy="64" r="2" fill="#fde047"/>
    <!-- Lambung kayu bahari + lis aqua-emas -->
    <path d="M34 65 Q96 72 158 64 L144 82 Q94 87 46 82 Z" fill="#1e3a8a" stroke="#0f172a" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M40 71 Q96 77 151 70" fill="none" stroke="#38bdf8" stroke-width="2.8" stroke-linecap="round"/>
    <!-- Buih cipratan haluan -->
    <path d="M142 82 Q158 76 172 82" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity="0.9"/>
  </svg>
`;

export function cleanupPinisiDuel() {
  clearAllTimers();
  if (pinisiAbortController) {
    pinisiAbortController.abort();
    pinisiAbortController = null;
  }
  try { sfx.stopSpeech(); } catch (_) {}
  try { cleanupArcadeFx(); } catch (_) {}
  gameState.active = false;
  gameState.gameWon = false;
  gameState.isPaused = false;
  gameState.waitingForNext = false;
  gameState.wasWaitingToAdvance = false;
}

export const cleanup = cleanupPinisiDuel;

function getBahasModeButtonMarkup() {
  if (gameState.bahasMode === 'manual') {
    return '<i class="fas fa-hand"></i> <span>Lanjut Manual</span>';
  }
  return '<i class="fas fa-stopwatch"></i> <span>Auto-Bahas (3 dtk)</span>';
}

export function renderPinisiDuel() {
  const bahasBtnColor = gameState.bahasMode === 'manual' ? 'arcade-btn-amber' : 'arcade-btn-sky';

  return `
    <div id="pinisi-stage-root" class="arcade-stage-day flex flex-col w-full h-full select-none overflow-y-auto relative font-sans text-slate-900">

      <!-- 1. TOP HEADER & CONTROL TOOLBAR (Terang & Ramah Guru IFP) -->
      <div class="bg-white/90 backdrop-blur-md px-3 sm:px-5 py-1.5 border-b-2 border-sky-200 flex flex-wrap items-center justify-between gap-2 shrink-0 z-20 shadow-sm">

        <!-- Left: Game Title & Packet Pill -->
        <div class="flex items-center gap-2">
          <span class="w-8 h-8 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-white text-base shadow-md border-2 border-sky-200">
            ⛵
          </span>
          <div>
            <h2 class="arcade-display text-sm sm:text-base font-black text-slate-900 tracking-tight flex items-center gap-1.5 leading-tight">
              Duel Pinisi Kata
              <span id="pinisi-packet-badge" class="arcade-pill bg-sky-100 text-sky-900 border-sky-300 font-extrabold hidden sm:inline-flex">
                Pelayaran Nusantara
              </span>
            </h2>
          </div>
        </div>

        <!-- Center/Right: Filter Dropdowns & Teacher Controls -->
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">

          <!-- Jenjang / Fase Select -->
          <select id="pinisi-fase-select" aria-label="Pilih Fase Belajar" class="bg-sky-50 hover:bg-sky-100 text-slate-800 text-xs sm:text-sm px-2 py-1 rounded-xl border-2 border-sky-200 font-bold cursor-pointer">
            <option value="fase-a" ${gameState.fase === 'fase-a' ? 'selected' : ''}>Fase A (Kls 1–2)</option>
            <option value="fase-b" ${gameState.fase === 'fase-b' ? 'selected' : ''}>Fase B (Kls 3–4)</option>
            <option value="fase-c" ${gameState.fase === 'fase-c' ? 'selected' : ''}>Fase C (Kls 5–6)</option>
          </select>

          <!-- Tingkat Kesulitan Select -->
          <select id="pinisi-tingkat-select" aria-label="Pilih Tingkat Kesulitan" class="bg-sky-50 hover:bg-sky-100 text-slate-800 text-xs sm:text-sm px-2 py-1 rounded-xl border-2 border-sky-200 font-bold cursor-pointer">
            <option value="mudah" ${gameState.difficulty === 'mudah' ? 'selected' : ''}>🟢 Mudah</option>
            <option value="sedang" ${gameState.difficulty === 'sedang' ? 'selected' : ''}>🟡 Sedang</option>
            <option value="hebat" ${gameState.difficulty === 'hebat' ? 'selected' : ''}>🔴 Hebat</option>
          </select>

          <!-- Paket Soal Select (1–5) -->
          <select id="pinisi-paket-select" aria-label="Pilih Paket Soal" class="bg-sky-50 hover:bg-sky-100 text-slate-800 text-xs sm:text-sm px-2 py-1 rounded-xl border-2 border-sky-200 font-bold cursor-pointer">
            <option value="all" ${gameState.paket === 'all' ? 'selected' : ''}>🎲 Acak Semua</option>
            <option value="1" ${gameState.paket === '1' ? 'selected' : ''}>Paket 1</option>
            <option value="2" ${gameState.paket === '2' ? 'selected' : ''}>Paket 2</option>
            <option value="3" ${gameState.paket === '3' ? 'selected' : ''}>Paket 3</option>
            <option value="4" ${gameState.paket === '4' ? 'selected' : ''}>Paket 4</option>
            <option value="5" ${gameState.paket === '5' ? 'selected' : ''}>Paket 5</option>
          </select>

          <!-- Target Skor Select -->
          <select id="pinisi-target-select" aria-label="Pilih Target Skor" class="bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs sm:text-sm px-2 py-1 rounded-xl border-2 border-amber-300 font-bold cursor-pointer">
            <option value="750" ${gameState.targetScore === 750 ? 'selected' : ''}>🎯 750 Poin</option>
            <option value="1000" ${gameState.targetScore === 1000 ? 'selected' : ''}>🎯 1.000 Poin</option>
            <option value="1500" ${gameState.targetScore === 1500 ? 'selected' : ''}>🎯 1.500 Poin</option>
          </select>

          <!-- Pembahasan Mode Toggle: Auto-Bahas (3 dtk) / Lanjut Manual -->
          <button
            type="button"
            id="btn-pinisi-bahas-mode"
            class="arcade-btn arcade-btn-sm ${bahasBtnColor} text-xs"
            title="Ubah mode jeda pembahasan setelah soal dijawab"
          >
            ${getBahasModeButtonMarkup()}
          </button>

          <!-- Teacher Pause Mode Button -->
          <button
            type="button"
            id="btn-pinisi-pause"
            class="arcade-btn arcade-btn-sm arcade-btn-amber text-xs"
            title="Jeda dan Bahas Bersama Guru"
          >
            <i class="fas fa-pause"></i> <span class="hidden sm:inline">Jeda Guru</span>
          </button>

          <!-- Reset / Restart Button -->
          <button
            type="button"
            id="btn-pinisi-restart"
            class="arcade-btn arcade-btn-sm arcade-btn-white text-xs"
            title="Ulangi Pertandingan"
            aria-label="Ulangi Pertandingan"
          >
            <i class="fas fa-rotate-right"></i>
          </button>
        </div>

      </div>

      <!-- 2. SUNLIT NUSANTARA TROPICAL OCEAN ARENA -->
      <div
        class="px-3 sm:px-5 pt-1.5 pb-2 border-b-4 border-sky-500/40 shrink-0 relative overflow-hidden"
        style="background: linear-gradient(180deg, #38bdf8 0%, #7dd3fc 26%, #22d3ee 48%, #0284c7 84%, #0369a1 100%);"
      >
        <!-- Sunlit Tropical Sky Decoration: Sun, Clouds & Distant Nusantara Islands -->
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" class="absolute inset-x-0 top-0 w-full h-14 pointer-events-none select-none z-0" aria-hidden="true">
          <!-- Matahari Tropis Hangat -->
          <circle cx="96" cy="24" r="24" fill="#fef08a" opacity="0.9"/>
          <circle cx="96" cy="24" r="36" fill="#fef08a" opacity="0.28"/>
          <!-- Awan Siang Cerah -->
          <g fill="#ffffff" opacity="0.88">
            <ellipse cx="260" cy="24" rx="44" ry="11"/>
            <ellipse cx="288" cy="20" rx="28" ry="10"/>
            <ellipse cx="620" cy="18" rx="52" ry="12"/>
            <ellipse cx="656" cy="16" rx="30" ry="9"/>
            <ellipse cx="970" cy="24" rx="48" ry="11"/>
            <ellipse cx="1002" cy="21" rx="28" ry="9"/>
          </g>
          <!-- Siluet Pulau Tropis Nusantara di Cakrawala -->
          <path d="M0 120 Q90 88 180 120 Z" fill="#0d9488" opacity="0.32"/>
          <path d="M430 120 Q530 78 640 120 Z" fill="#0f766e" opacity="0.28"/>
          <path d="M980 120 Q1090 74 1200 120 Z" fill="#0d9488" opacity="0.35"/>
        </svg>

        <!-- Vivid Cyan-Turquoise Multi-Layer Ocean Waves (Animated SVG) -->
        <div class="absolute inset-x-0 bottom-0 h-8 pointer-events-none overflow-hidden select-none z-0 opacity-55">
          <svg viewBox="0 0 360 28" preserveAspectRatio="none" class="h-full" style="width: 200%; animation: pinisi-wave-scroll 7s linear infinite;">
            <path d="M0,12 C30,4 60,20 90,12 C120,4 150,20 180,12 C210,4 240,20 270,12 C300,4 330,20 360,12 L360,28 L0,28 Z" fill="#67e8f9" opacity="0.65"/>
            <path d="M0,18 C45,10 90,26 135,18 C180,10 225,26 270,18 C315,10 345,22 360,18 L360,28 L0,28 Z" fill="#ffffff" opacity="0.35"/>
          </svg>
        </div>

        <div class="max-w-6xl mx-auto flex flex-col gap-1.5 relative z-10">

          <!-- Golden Compass Milestones Header -->
          <div class="flex items-center gap-3">
            <div class="w-32 sm:w-40 shrink-0 hidden sm:flex items-center gap-1.5 text-xs font-black text-white drop-shadow-sm">
              <span>🧭</span>
              <span class="uppercase tracking-wider">Rute Pelayaran</span>
            </div>
            <div class="flex-1 flex items-center justify-between text-xs font-black px-2 py-0.5 rounded-full bg-sky-950/35 border border-amber-300/60 text-amber-100 backdrop-blur-sm leading-tight">
              <span>⚓ Start</span>
              <span class="text-amber-200">🧭 25%</span>
              <span class="text-amber-200">🧭 50%</span>
              <span class="text-amber-200">🧭 75%</span>
              <span class="text-amber-300 flex items-center gap-1">🏁 Pelabuhan Nusantara</span>
            </div>
          </div>

          <!-- Track 1: Jalur Tim Merah (Pinisi Garuda Merah) -->
          <div class="flex items-center gap-2 sm:gap-3">
            <div class="w-32 sm:w-40 shrink-0 flex flex-col gap-0.5 bg-white/95 rounded-2xl px-2 py-1 border-2 border-rose-400 shadow-md">
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-black text-rose-700 flex items-center gap-1">
                  <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
                  MERAH
                </span>
                <span id="pinisi-score-red" class="arcade-display text-sm sm:text-base font-black text-white bg-rose-600 px-2 py-0.5 rounded-lg leading-none">
                  0
                </span>
              </div>
              <div id="pinisi-streak-red" class="hidden text-xs font-black text-orange-600 leading-none truncate">
                🔥 KOMBO x3
              </div>
            </div>

            <!-- Track Bar Merah (overflow-visible pada lane agar bendera kapal tidak terpotong saat boost scale 1.22) -->
            <div
              class="flex-1 h-11 sm:h-12 rounded-2xl border-2 border-white/75 relative overflow-visible shadow-inner"
              style="background: linear-gradient(180deg, rgba(14,165,233,0.55) 0%, rgba(3,105,161,0.72) 100%);"
            >
              <!-- Clipped water surface & trail wrapper -->
              <div class="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none z-0">
                <!-- Compass Milestone Vertical Markers -->
                <div class="absolute inset-y-0 left-0 right-10 sm:right-12">
                  <div class="absolute inset-y-1 border-l border-dashed border-amber-200/60" style="left: 25%;"></div>
                  <div class="absolute inset-y-1 border-l border-dashed border-amber-200/60" style="left: 50%;"></div>
                  <div class="absolute inset-y-1 border-l border-dashed border-amber-200/60" style="left: 75%;"></div>
                </div>
                <!-- Foam Water Trail -->
                <div
                  id="pinisi-trail-red"
                  class="absolute left-0 top-0 bottom-0 rounded-2xl transition-all duration-700 ease-out"
                  style="width: 0%; background: linear-gradient(90deg, rgba(244,63,94,0.35), rgba(251,113,133,0.6), rgba(254,240,138,0.7)); border-right: 3px solid rgba(255,255,255,0.85);"
                ></div>
              </div>
              <!-- Sailing Lane (ruang vertikal ekstra agar scale(1.22) boost tidak memotong bendera puncak) -->
              <div class="absolute inset-y-0 left-0 right-10 sm:right-12 z-20 pointer-events-none overflow-visible">
                <div
                  id="pinisi-ship-red"
                  class="absolute flex items-center pinisi-ship-animate"
                  style="left: calc(3% - 0px); top: 50%; transform: translateY(-50%);"
                >
                  <div
                    id="pinisi-ship-boost-red"
                    class="pinisi-ship-boost flex items-center"
                    style="transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.28s ease;"
                  >
                    ${PINISI_SHIP_RED_SVG}
                  </div>
                </div>
              </div>
              <!-- Pelabuhan Nusantara Finish Flag -->
              <div class="absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-xl bg-amber-300/90 border-2 border-white flex items-center justify-center text-base shadow-sm" title="Pelabuhan Nusantara">
                🏁
              </div>
            </div>
          </div>

          <!-- Track 2: Jalur Tim Biru (Pinisi Bahari Biru) -->
          <div class="flex items-center gap-2 sm:gap-3">
            <div class="w-32 sm:w-40 shrink-0 flex flex-col gap-0.5 bg-white/95 rounded-2xl px-2 py-1 border-2 border-blue-400 shadow-md">
              <div class="flex items-center justify-between gap-1">
                <span class="text-xs font-black text-blue-700 flex items-center gap-1">
                  <span class="w-2.5 h-2.5 rounded-full bg-blue-600 animate-pulse"></span>
                  BIRU
                </span>
                <span id="pinisi-score-blue" class="arcade-display text-sm sm:text-base font-black text-white bg-blue-600 px-2 py-0.5 rounded-lg leading-none">
                  0
                </span>
              </div>
              <div id="pinisi-streak-blue" class="hidden text-xs font-black text-orange-600 leading-none truncate">
                🔥 KOMBO x3
              </div>
            </div>

            <!-- Track Bar Biru (overflow-visible pada lane agar bendera kapal tidak terpotong saat boost scale 1.22) -->
            <div
              class="flex-1 h-11 sm:h-12 rounded-2xl border-2 border-white/75 relative overflow-visible shadow-inner"
              style="background: linear-gradient(180deg, rgba(6,182,212,0.55) 0%, rgba(12,74,110,0.72) 100%);"
            >
              <!-- Clipped water surface & trail wrapper -->
              <div class="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none z-0">
                <!-- Compass Milestone Vertical Markers -->
                <div class="absolute inset-y-0 left-0 right-10 sm:right-12">
                  <div class="absolute inset-y-1 border-l border-dashed border-amber-200/60" style="left: 25%;"></div>
                  <div class="absolute inset-y-1 border-l border-dashed border-amber-200/60" style="left: 50%;"></div>
                  <div class="absolute inset-y-1 border-l border-dashed border-amber-200/60" style="left: 75%;"></div>
                </div>
                <!-- Foam Water Trail -->
                <div
                  id="pinisi-trail-blue"
                  class="absolute left-0 top-0 bottom-0 rounded-2xl transition-all duration-700 ease-out"
                  style="width: 0%; background: linear-gradient(90deg, rgba(37,99,235,0.38), rgba(56,189,248,0.62), rgba(207,250,254,0.75)); border-right: 3px solid rgba(255,255,255,0.85);"
                ></div>
              </div>
              <!-- Sailing Lane -->
              <div class="absolute inset-y-0 left-0 right-10 sm:right-12 z-20 pointer-events-none overflow-visible">
                <div
                  id="pinisi-ship-blue"
                  class="absolute flex items-center pinisi-ship-animate-delayed"
                  style="left: calc(3% - 0px); top: 50%; transform: translateY(-50%);"
                >
                  <div
                    id="pinisi-ship-boost-blue"
                    class="pinisi-ship-boost flex items-center"
                    style="transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.28s ease;"
                  >
                    ${PINISI_SHIP_BLUE_SVG}
                  </div>
                </div>
              </div>
              <!-- Pelabuhan Nusantara Finish Flag -->
              <div class="absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-xl bg-amber-300/90 border-2 border-white flex items-center justify-center text-base shadow-sm" title="Pelabuhan Nusantara">
                🏁
              </div>
            </div>
          </div>

        </div>
      </div>

      <!-- 3. STORYBOOK SCROLL SENTENCE BOARD + VISIBLE PEMBAHASAN STRIP -->
      <div class="shrink-0 px-3 sm:px-5 py-1.5 sm:py-2">
        <div
          class="arcade-card max-w-6xl mx-auto px-3.5 sm:px-5 py-2 sm:py-2.5 relative"
          style="background: linear-gradient(180deg, #fffdf7 0%, #fef9e7 100%); border: 3px solid #f59e0b;"
        >
          <!-- Card Header Row: Prompt Badge + Read-Aloud Speaker Button -->
          <div class="flex items-center justify-between gap-2 mb-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="arcade-pill bg-amber-100 text-amber-950 border-amber-300 font-black uppercase tracking-wider">
                📜 Lengkapi Kalimat Rumpang
              </span>
              <span id="pinisi-q-progress" class="arcade-pill bg-white text-slate-700 border-slate-200 font-bold">
                Soal 1
              </span>
            </div>

            <!-- Read-Aloud Button (Sangat membantu pembaca awal Fase A) -->
            <button
              type="button"
              id="btn-pinisi-speak"
              class="arcade-speak-btn"
              style="width: 34px; height: 34px;"
              title="Bacakan kalimat dengan suara (Bahasa Indonesia)"
              aria-label="Bacakan kalimat soal"
            >
              <i class="fas fa-volume-high text-sm" aria-hidden="true"></i>
            </button>
          </div>

          <!-- Giant High-Contrast Cloze Sentence (Terbaca dari jarak 7m IFP) -->
          <div
            id="pinisi-question-text"
            class="arcade-display text-center font-black text-slate-900 leading-snug tracking-tight break-words py-0.5"
            style="font-size: clamp(1rem, 2.25vw, 1.7rem);"
          >
            Memuat kalimat petualangan Nusantara...
          </div>

          <!-- Visible Pembahasan Strip (currentQ.exp tampil jelas setelah soal terjawab!) -->
          <div
            id="pinisi-exp-strip"
            class="hidden mt-1.5 pt-1.5 border-t-2 border-amber-200 arcade-pop"
          >
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-sky-50 border-2 border-sky-200 rounded-2xl px-3 py-1.5">
              <div class="min-w-0 flex-1 text-left">
                <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span id="pinisi-exp-outcome" class="arcade-pill bg-emerald-100 text-emerald-900 border-emerald-300 font-black">
                    ✅ Tepat!
                  </span>
                  <span class="text-xs font-black uppercase tracking-wider text-sky-800">
                    💡 Pembahasan Kalimat:
                  </span>
                </div>
                <p id="pinisi-exp-text" class="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                  -
                </p>
              </div>
              <button
                type="button"
                id="btn-pinisi-next-q"
                class="arcade-btn arcade-btn-emerald arcade-btn-sm shrink-0 text-xs sm:text-sm"
              >
                Soal Berikutnya ➡️
              </button>
            </div>
            <!-- Auto-Bahas 3-Second Countdown Progress Bar -->
            <div id="pinisi-exp-progress-wrap" class="mt-1 h-1.5 w-full rounded-full bg-amber-100 overflow-hidden">
              <div
                id="pinisi-exp-progress-bar"
                class="h-full bg-gradient-to-r from-sky-500 to-emerald-500 rounded-full"
                style="width: 100%;"
              ></div>
            </div>
          </div>

        </div>
      </div>

      <!-- 4. SPLIT-SCREEN TOUCH CONSOLES: TIM MERAH (Kiri) vs TIM BIRU (Kanan) -->
      <div class="flex-1 w-full flex flex-col md:flex-row min-h-0 px-3 sm:px-5 pb-2 gap-2.5 overflow-y-auto">

        <!-- Red Team Console -->
        <div
          id="pinisi-console-red"
          class="w-full md:w-1/2 flex flex-col p-2.5 sm:p-3 rounded-3xl border-2 border-rose-300 shadow-md transition-all duration-300 relative min-h-0"
          style="background: linear-gradient(180deg, #fff1f2 0%, #ffe4e6 100%);"
        >
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="arcade-display text-xs sm:text-sm font-black text-rose-700 tracking-wide flex items-center gap-1.5 uppercase">
              🔴 Pinisi Garuda Merah
            </span>
            <span id="pinisi-status-red" class="arcade-pill bg-white text-rose-700 border-rose-200 font-extrabold">
              Siap Berlayar
            </span>
          </div>

          <div id="pinisi-choices-red" class="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 min-h-0">
            <!-- Chunky 3D A/B/C/D buttons dynamically populated -->
          </div>
        </div>

        <!-- Blue Team Console -->
        <div
          id="pinisi-console-blue"
          class="w-full md:w-1/2 flex flex-col p-2.5 sm:p-3 rounded-3xl border-2 border-blue-300 shadow-md transition-all duration-300 relative min-h-0"
          style="background: linear-gradient(180deg, #eff6ff 0%, #dbeafe 100%);"
        >
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <span class="arcade-display text-xs sm:text-sm font-black text-blue-700 tracking-wide flex items-center gap-1.5 uppercase">
              🔵 Pinisi Bahari Biru
            </span>
            <span id="pinisi-status-blue" class="arcade-pill bg-white text-blue-700 border-blue-200 font-extrabold">
              Siap Berlayar
            </span>
          </div>

          <div id="pinisi-choices-blue" class="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 min-h-0">
            <!-- Chunky 3D A/B/C/D buttons dynamically populated -->
          </div>
        </div>

      </div>

      <!-- 5. TEACHER DISCUSSION MODAL HOST (renderTeacherDiscussModal) -->
      <div id="pinisi-pause-host" class="hidden"></div>

      <!-- 6. VICTORY PODIUM OVERLAY HOST (renderVictoryPodium) -->
      <div
        id="pinisi-winner-modal"
        class="hidden absolute inset-0 bg-sky-950/75 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      >
        <div id="pinisi-winner-host" class="w-full max-w-3xl my-auto animate-scale-in"></div>
      </div>

    </div>
  `;
}

export function initPinisiDuel() {
  cleanupPinisiDuel();
  pinisiAbortController = new AbortController();
  setupEventListeners(pinisiAbortController.signal);
  startNewRound();
}

function setupEventListeners(signal) {
  const opts = signal ? { signal } : undefined;

  // Jenjang / Fase Change
  const faseSelect = document.getElementById('pinisi-fase-select');
  if (faseSelect) {
    faseSelect.addEventListener('change', (e) => {
      gameState.fase = e.target.value;
      sfx.playClick();
      startNewRound();
    }, opts);
  }

  // Tingkat Kesulitan Change
  const tingkatSelect = document.getElementById('pinisi-tingkat-select');
  if (tingkatSelect) {
    tingkatSelect.addEventListener('change', (e) => {
      gameState.difficulty = e.target.value;
      sfx.playClick();
      startNewRound();
    }, opts);
  }

  // Paket Change
  const paketSelect = document.getElementById('pinisi-paket-select');
  if (paketSelect) {
    paketSelect.addEventListener('change', (e) => {
      gameState.paket = e.target.value;
      sfx.playClick();
      startNewRound();
    }, opts);
  }

  // Target Score Change (segera cek kemenangan jika tim sudah mencapai target lebih rendah!)
  const targetSelect = document.getElementById('pinisi-target-select');
  if (targetSelect) {
    targetSelect.addEventListener('change', (e) => {
      gameState.targetScore = parseInt(e.target.value, 10) || 1000;
      sfx.playClick();
      updateShipPositions();
      if (gameState.active && !gameState.isPaused) {
        checkWinCondition();
      }
    }, opts);
  }

  // Pembahasan Mode Toggle: Auto-Bahas (3 dtk) <-> Lanjut Manual
  const bahasModeBtn = document.getElementById('btn-pinisi-bahas-mode');
  if (bahasModeBtn) {
    bahasModeBtn.addEventListener('click', () => {
      sfx.playClick();
      gameState.bahasMode = gameState.bahasMode === 'auto' ? 'manual' : 'auto';
      updateBahasModeButtonUI();

      if (gameState.waitingForNext && gameState.active && !gameState.isPaused) {
        if (gameState.bahasMode === 'manual') {
          gameState.advanceTimeout = cancelTrackedTimeout(gameState.advanceTimeout);
          stopExpCountdownBar();
        } else {
          scheduleAutoAdvance(AUTO_BAHAS_DELAY_MS);
        }
      }
    }, opts);
  }

  // Read-Aloud Speaker Button on Sentence Board
  const speakBtn = document.getElementById('btn-pinisi-speak');
  if (speakBtn) {
    speakBtn.addEventListener('click', () => {
      const q = gameState.questions[gameState.currentQIndex];
      if (!q) return;
      const speechText = gameState.answerLocked
        ? `${buildCompletePlainSentence(q)} ${q.exp || ''}`
        : q.q;
      sfx.speakId(speechText, { force: true });
    }, opts);
  }

  // Next Question Button inside Visible Pembahasan Strip
  const nextBtn = document.getElementById('btn-pinisi-next-q');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (!gameState.active || gameState.isPaused || !gameState.waitingForNext) return;
      sfx.playClick();
      gameState.advanceTimeout = cancelTrackedTimeout(gameState.advanceTimeout);
      advanceToNextQuestion();
    }, opts);
  }

  // Teacher Pause Toggle
  const pauseBtn = document.getElementById('btn-pinisi-pause');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      toggleTeacherPause();
    }, opts);
  }

  // Restart Button
  const restartBtn = document.getElementById('btn-pinisi-restart');
  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      sfx.playClick();
      startNewRound();
    }, opts);
  }

  // Event delegation pada #pinisi-choices-red & #pinisi-choices-blue (bound 1x per sesi via AbortSignal)
  ['red', 'blue'].forEach((team) => {
    const container = document.getElementById(`pinisi-choices-${team}`);
    if (!container) return;

    let lastPointerBtn = null;

    const triggerBtn = (btn) => {
      const now = Date.now();
      if (now - (gameState.lastTapTime[team] || 0) < 150) return;
      gameState.lastTapTime[team] = now;
      const selectedOpt = decodeURIComponent(btn.getAttribute('data-option') || '');
      handleTeamAnswer(team, selectedOpt, btn);
    };

    container.addEventListener('pointerdown', (e) => {
      const btn = e.target instanceof Element ? e.target.closest(`.pinisi-btn-${team}`) : null;
      if (!btn || !container.contains(btn)) return;
      e.preventDefault();
      lastPointerBtn = btn;
      triggerBtn(btn);
    }, opts);

    container.addEventListener('click', (e) => {
      const btn = e.target instanceof Element ? e.target.closest(`.pinisi-btn-${team}`) : null;
      if (!btn || !container.contains(btn)) return;
      if (lastPointerBtn === btn) {
        lastPointerBtn = null;
        return;
      }
      lastPointerBtn = null;
      triggerBtn(btn);
    }, opts);

    container.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const btn = e.target instanceof Element ? e.target.closest(`.pinisi-btn-${team}`) : null;
      if (!btn || !container.contains(btn)) return;
      e.preventDefault();
      lastPointerBtn = null;
      triggerBtn(btn);
    }, opts);
  });
}

function updateBahasModeButtonUI() {
  const btn = document.getElementById('btn-pinisi-bahas-mode');
  if (!btn) return;
  btn.innerHTML = getBahasModeButtonMarkup();
  btn.classList.remove('arcade-btn-sky', 'arcade-btn-amber');
  btn.classList.add(gameState.bahasMode === 'manual' ? 'arcade-btn-amber' : 'arcade-btn-sky');
}

function startNewRound() {
  clearAllTimers();
  try { sfx.stopSpeech(); } catch (_) {}
  try { cleanupArcadeFx(); } catch (_) {}

  gameState.active = true;
  gameState.gameWon = false;
  gameState.isPaused = false;
  gameState.waitingForNext = false;
  gameState.wasWaitingToAdvance = false;
  gameState.redScore = 0;
  gameState.blueScore = 0;
  gameState.redStreak = 0;
  gameState.blueStreak = 0;
  gameState.redBestCombo = 0;
  gameState.blueBestCombo = 0;
  gameState.redCorrect = 0;
  gameState.redAttempts = 0;
  gameState.blueCorrect = 0;
  gameState.blueAttempts = 0;
  gameState.seenQuestions = new Set();
  gameState.answeredHistory = [];
  gameState.isContinuation = false;
  gameState.totalAnswered = 0;
  gameState.currentQIndex = 0;
  gameState.answerLocked = false;
  gameState.teamAttempted = { red: false, blue: false };

  // Reset modal & pembahasan strip
  const pauseHost = document.getElementById('pinisi-pause-host');
  if (pauseHost) {
    pauseHost.innerHTML = '';
    pauseHost.classList.add('hidden');
  }
  const winnerModal = document.getElementById('pinisi-winner-modal');
  if (winnerModal) winnerModal.classList.add('hidden');
  const winnerHost = document.getElementById('pinisi-winner-host');
  if (winnerHost) winnerHost.innerHTML = '';

  const pauseBtn = document.getElementById('btn-pinisi-pause');
  if (pauseBtn) {
    pauseBtn.innerHTML = '<i class="fas fa-pause"></i> <span class="hidden sm:inline">Jeda Guru</span>';
    pauseBtn.classList.remove('arcade-btn-emerald');
    pauseBtn.classList.add('arcade-btn-amber');
  }

  hidePembahasanStrip();
  resetShipBoostVisual('red');
  resetShipBoostVisual('blue');

  // Ambil soal awal: jika paket 1–5 dipilih, mainkan dulu seluruh 6 soal paket utama
  // lalu sambung otomatis dari paket saudara tanpa pengulangan ketika habis!
  if (gameState.paket !== 'all') {
    gameState.questions = getPinisiQuestions(gameState.fase, gameState.difficulty, gameState.paket, 6);
    gameState.primaryPaketTotal = gameState.questions.length;
  } else {
    gameState.questions = getPinisiQuestions(gameState.fase, gameState.difficulty, 'all', 30);
    gameState.primaryPaketTotal = gameState.questions.length;
  }

  updateScoresUI();
  updateStreakUI();
  updateShipPositions();
  loadCurrentQuestion();
}

function loadCurrentQuestion() {
  if (!gameState.active || gameState.isPaused) return;

  if (gameState.currentQIndex >= gameState.questions.length) {
    // Paket 6-soal habis di tengah balapan -> sambung mulus dari paket saudara pada fase+tingkat yang sama!
    const cont = getPinisiContinuationQuestions(
      gameState.fase,
      gameState.difficulty,
      gameState.paket,
      gameState.seenQuestions,
      24
    );
    if (cont.recycled) {
      gameState.seenQuestions.clear();
    }
    gameState.questions = cont.questions;
    gameState.isContinuation = cont.isContinuation;
    gameState.currentQIndex = 0;
  }

  const q = gameState.questions[gameState.currentQIndex];
  if (!q) return;

  gameState.seenQuestions.add(q.q);
  gameState.answerLocked = false;
  gameState.waitingForNext = false;
  gameState.teamAttempted = { red: false, blue: false };

  hidePembahasanStrip();
  resetConsoleFeedback();
  setTeamStatus('red', gameState.redStreak >= 2 ? `🔥 Kombo x${gameState.redStreak}` : 'Siap Berlayar');
  setTeamStatus('blue', gameState.blueStreak >= 2 ? `🔥 Kombo x${gameState.blueStreak}` : 'Siap Berlayar');
  updatePacketBadges();

  // Render kalimat rumpang di Storybook Scroll Board
  const qEl = document.getElementById('pinisi-question-text');
  if (qEl) {
    const rawLen = String(q.q || '').length;
    qEl.style.fontSize = rawLen > 105
      ? 'clamp(0.95rem, 1.95vw, 1.45rem)'
      : 'clamp(1rem, 2.25vw, 1.7rem)';

    const glowingBlank = '<span class="inline-block px-3 py-0.5 mx-1 rounded-xl font-black text-amber-800 bg-amber-100 border-2 border-dashed border-amber-500 shadow-sm animate-pulse">______</span>';
    qEl.innerHTML = formatClozeHtml(q, glowingBlank);
  }

  // Baca otomatis di Fase A hanya jika guru mengaktifkan fitur suara baca global
  if (gameState.fase === 'fase-a' && sfx.isSpeechEnabled()) {
    try { sfx.speakId(q.q); } catch (_) {}
  }

  // Populasi tombol 3D A/B/C/D independen (Anti-Contek)
  renderTeamChoices('red', q);
  renderTeamChoices('blue', q);
}

function updatePacketBadges() {
  const pktBadge = document.getElementById('pinisi-packet-badge');
  const qProg = document.getElementById('pinisi-q-progress');
  const qNumber = gameState.totalAnswered + 1;

  if (pktBadge) {
    if (gameState.paket === 'all') {
      pktBadge.textContent = '🎲 Acak Semua Paket';
    } else if (gameState.isContinuation) {
      pktBadge.textContent = `⛵ Lanjutan Paket ${gameState.paket}`;
    } else {
      pktBadge.textContent = `📦 Paket ${gameState.paket}`;
    }
  }

  if (qProg) {
    if (gameState.paket !== 'all' && !gameState.isContinuation) {
      qProg.textContent = `Soal ${gameState.currentQIndex + 1}/${gameState.primaryPaketTotal}`;
    } else if (gameState.isContinuation) {
      qProg.textContent = `Soal #${qNumber} • Lanjutan`;
    } else {
      qProg.textContent = `Soal #${qNumber}`;
    }
  }
}

function renderTeamChoices(team, q) {
  const container = document.getElementById(`pinisi-choices-${team}`);
  if (!container) return;

  // Acak opsi secara independen memakai Fisher-Yates murni (Anti-Contek)
  const shuffledOpts = shuffleFisherYates(q.opts);
  const btnTone = team === 'red' ? 'arcade-btn-red' : 'arcade-btn-blue';

  container.innerHTML = shuffledOpts.map((opt, idx) => {
    const letter = CHOICE_LETTERS[idx] || String(idx + 1);
    return `
      <button
        type="button"
        data-option="${encodeURIComponent(opt)}"
        data-keyboard-handled="true"
        class="pinisi-btn-${team} arcade-btn ${btnTone} w-full h-full min-h-0 justify-start text-left px-3 sm:px-3.5 py-2.5 whitespace-normal break-words"
        style="min-height: 44px; font-size: clamp(0.9rem, 2vh, 1.35rem);"
      >
        <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/25 border border-white/40 flex items-center justify-center font-black text-xs sm:text-sm shrink-0">
          ${letter}
        </span>
        <span class="flex-1 text-center font-extrabold leading-snug pr-1">
          ${escapePinisiHtml(opt)}
        </span>
      </button>
    `;
  }).join('');
}

function handleTeamAnswer(team, selectedOpt, btnElement) {
  if (!gameState.active || gameState.isPaused || gameState.answerLocked) return;
  if (gameState.teamAttempted[team]) return;

  gameState.teamAttempted[team] = true;

  const qItem = gameState.questions[gameState.currentQIndex];
  if (!qItem) return;

  if (team === 'red') {
    gameState.redAttempts += 1;
  } else {
    gameState.blueAttempts += 1;
  }

  const isCorrect = selectedOpt.trim().toLowerCase() === qItem.a.trim().toLowerCase();
  const consoleEl = document.getElementById(`pinisi-console-${team}`);
  const otherTeam = team === 'red' ? 'blue' : 'red';
  const stageRoot = document.getElementById('pinisi-stage-root') || document.body;

  if (isCorrect) {
    // 1. JAWABAN BENAR (+125 Poin): Kunci ronde, beri turbo angin & kombo!
    gameState.answerLocked = true;
    gameState.waitingForNext = true;
    gameState.totalAnswered += 1;

    let currentStreak = 1;
    if (team === 'red') {
      gameState.redScore += POINTS_CORRECT;
      gameState.redCorrect += 1;
      gameState.redStreak += 1;
      gameState.blueStreak = 0;
      if (gameState.redStreak > gameState.redBestCombo) {
        gameState.redBestCombo = gameState.redStreak;
      }
      currentStreak = gameState.redStreak;
    } else {
      gameState.blueScore += POINTS_CORRECT;
      gameState.blueCorrect += 1;
      gameState.blueStreak += 1;
      gameState.redStreak = 0;
      if (gameState.blueStreak > gameState.blueBestCombo) {
        gameState.blueBestCombo = gameState.blueStreak;
      }
      currentStreak = gameState.blueStreak;
    }

    // Audio pelayaran penuh energi: Correct + Whoosh angin + Splash ombak (+ Combo jika beruntun!)
    try { sfx.playCorrect(); } catch (_) {}
    try { sfx.playWhoosh(); } catch (_) {}
    try { sfx.playSplash(); } catch (_) {}
    if (currentStreak >= 2) {
      try { sfx.playCombo(currentStreak); } catch (_) {}
    }

    // Pop kata yang benar ke bagian rumpang pada Storybook Scroll Board
    const qEl = document.getElementById('pinisi-question-text');
    if (qEl) {
      const filledBlank = `<span id="pinisi-filled-blank" class="inline-block px-3 py-0.5 mx-1 rounded-xl font-black text-emerald-950 bg-emerald-200 border-2 border-emerald-500 shadow-sm arcade-pop">${escapePinisiHtml(qItem.a)}</span>`;
      qEl.innerHTML = formatClozeHtml(qItem, filledBlank);
      const filledEl = document.getElementById('pinisi-filled-blank');
      if (filledEl) {
        spawnBurst(filledEl, {
          kind: 'sparkles',
          count: 12,
          colors: ['#10b981', '#fbbf24', '#38bdf8', '#fde047'],
          container: stageRoot
        });
      }
    }

    // Kunci semua tombol pilihan dan sorot pemenang
    document.querySelectorAll('.pinisi-btn-red, .pinisi-btn-blue').forEach(b => {
      b.style.pointerEvents = 'none';
      if (b !== btnElement) {
        b.classList.add('opacity-55');
      }
    });

    btnElement.classList.remove('arcade-btn-red', 'arcade-btn-blue', 'opacity-55');
    btnElement.classList.add('arcade-btn-emerald', 'arcade-pop');

    if (consoleEl) {
      consoleEl.classList.add('ring-4', 'ring-emerald-400');
    }

    const teamName = team === 'red' ? 'Tim Merah' : 'Tim Biru';
    setTeamStatus(team, currentStreak >= 3 ? `🔥 KOMBO x${currentStreak}!` : '⚡ +125 Melaju!');
    setTeamStatus(otherTeam, 'Siap Soal Berikutnya');

    // Wind-Gust Turbo Boost pada inner wrapper (.pinisi-ship-boost) agar tidak bentrok dengan pinisi-bob!
    triggerShipBoost(team, currentStreak);

    // Catat riwayat pembelajaran untuk Podium Review
    recordAnsweredItem(qItem, teamName);

    updateScoresUI();
    updateStreakUI();
    updateShipPositions();

    const outcomeLabel = currentStreak >= 3
      ? `🔥 ${teamName} +${POINTS_CORRECT} • KOMBO x${currentStreak}!`
      : `✅ ${teamName} +${POINTS_CORRECT} Poin!`;
    showPembahasanStrip(qItem, outcomeLabel, 'emerald');

    const hasWon = checkWinCondition();
    if (hasWon) return;

    if (gameState.bahasMode === 'auto') {
      scheduleAutoAdvance(AUTO_BAHAS_DELAY_MS);
    } else {
      stopExpCountdownBar();
    }
  } else {
    // 2. JAWABAN SALAH (-50 Poin): Kunci HANYA tim yang salah, beri kesempatan tim lawan
    try { sfx.playWrong(); } catch (_) {}

    if (team === 'red') {
      gameState.redScore = Math.max(0, gameState.redScore - POINTS_WRONG);
      gameState.redStreak = 0;
    } else {
      gameState.blueScore = Math.max(0, gameState.blueScore - POINTS_WRONG);
      gameState.blueStreak = 0;
    }

    btnElement.classList.add('arcade-wiggle', 'animate-shake');
    btnElement.style.filter = 'grayscale(0.35) brightness(0.85)';
    spawnFloatText(btnElement, `-${POINTS_WRONG}`, { tone: 'oops', container: stageRoot });

    // Kunci tombol tim yang salah untuk soal ini
    document.querySelectorAll(`.pinisi-btn-${team}`).forEach(b => {
      b.style.pointerEvents = 'none';
      b.classList.add('opacity-50');
    });

    if (consoleEl) {
      consoleEl.classList.add('ring-4', 'ring-rose-500');
      gameState.consoleRingTimers[team] = cancelTrackedTimeout(gameState.consoleRingTimers[team]);
      gameState.consoleRingTimers[team] = trackTimeout(() => {
        consoleEl.classList.remove('ring-4', 'ring-rose-500');
        gameState.consoleRingTimers[team] = null;
      }, 800);
    }

    setTeamStatus(team, `Ups! -${POINTS_WRONG} • Tunggu Lawan`);
    updateScoresUI();
    updateStreakUI();
    updateShipPositions();

    // Periksa apakah tim lawan sudah mencoba juga
    if (gameState.teamAttempted[otherTeam]) {
      // Kedua tim telah salah! Kunci ronde & tampilkan pembahasan agar murid belajar
      gameState.answerLocked = true;
      gameState.waitingForNext = true;
      gameState.totalAnswered += 1;

      const qEl = document.getElementById('pinisi-question-text');
      if (qEl) {
        const revealedBlank = `<span id="pinisi-filled-blank" class="inline-block px-3 py-0.5 mx-1 rounded-xl font-black text-amber-950 bg-amber-200 border-2 border-amber-500 shadow-sm arcade-pop">${escapePinisiHtml(qItem.a)}</span>`;
        qEl.innerHTML = formatClozeHtml(qItem, revealedBlank);
      }

      // Sorot tombol jawaban benar di kedua konsol
      ['red', 'blue'].forEach(t => {
        const targetConsole = document.getElementById(`pinisi-choices-${t}`);
        if (targetConsole) {
          targetConsole.querySelectorAll('button').forEach(b => {
            const val = decodeURIComponent(b.getAttribute('data-option') || '');
            if (val.trim().toLowerCase() === qItem.a.trim().toLowerCase()) {
              b.classList.remove('opacity-50', 'arcade-btn-red', 'arcade-btn-blue');
              b.classList.add('arcade-btn-emerald', 'arcade-pop');
              b.style.filter = '';
            }
          });
        }
      });

      setTeamStatus('red', 'Yuk Simak Pembahasan!');
      setTeamStatus('blue', 'Yuk Simak Pembahasan!');
      recordAnsweredItem(qItem, 'Bahas Bersama');
      showPembahasanStrip(qItem, '💡 Jawaban Tepat Terungkap', 'amber');

      if (gameState.bahasMode === 'auto') {
        scheduleAutoAdvance(AUTO_BAHAS_DELAY_MS);
      } else {
        stopExpCountdownBar();
      }
    }
  }
}

function triggerShipBoost(team, streak) {
  const boostEl = document.getElementById(`pinisi-ship-boost-${team}`);
  const shipEl = document.getElementById(`pinisi-ship-${team}`);
  const stageRoot = document.getElementById('pinisi-stage-root') || document.body;

  if (boostEl) {
    const glowColor = team === 'red' ? 'rgba(251, 191, 36, 0.9)' : 'rgba(56, 189, 248, 0.95)';
    boostEl.style.transform = 'scale(1.22) translateX(6px)';
    boostEl.style.filter = `drop-shadow(0 0 12px ${glowColor})`;
    const gustEl = boostEl.querySelector('.pinisi-wind-gust');
    if (gustEl) gustEl.style.opacity = '1';

    gameState.shipBoostTimers[team] = cancelTrackedTimeout(gameState.shipBoostTimers[team]);
    gameState.shipBoostTimers[team] = trackTimeout(() => {
      resetShipBoostVisual(team);
      gameState.shipBoostTimers[team] = null;
    }, 700);
  }

  if (shipEl) {
    const isCombo = streak >= 3;
    const burstColors = isCombo
      ? ['#fbbf24', '#f97316', '#fde047', '#ef4444', '#ffffff']
      : (team === 'red'
        ? ['#f43f5e', '#fbbf24', '#ffffff', '#fde047']
        : ['#38bdf8', '#2563eb', '#ffffff', '#67e8f9']);

    spawnBurst(shipEl, {
      kind: isCombo ? 'stars' : 'sparkles',
      count: isCombo ? 18 : 12,
      colors: burstColors,
      container: stageRoot
    });

    const floatLabel = isCombo
      ? `🔥 KOMBO x${streak} +${POINTS_CORRECT}!`
      : `💨 +${POINTS_CORRECT}!`;

    spawnFloatText(shipEl, floatLabel, {
      tone: isCombo ? 'combo' : 'good',
      container: stageRoot
    });
  }
}

function resetShipBoostVisual(team) {
  const boostEl = document.getElementById(`pinisi-ship-boost-${team}`);
  if (!boostEl) return;
  boostEl.style.transform = '';
  boostEl.style.filter = '';
  const gustEl = boostEl.querySelector('.pinisi-wind-gust');
  if (gustEl) gustEl.style.opacity = '0';
}

function showPembahasanStrip(questionObj, outcomeLabel, tone = 'emerald') {
  const strip = document.getElementById('pinisi-exp-strip');
  const outcomeEl = document.getElementById('pinisi-exp-outcome');
  const textEl = document.getElementById('pinisi-exp-text');
  if (!strip) return;

  if (outcomeEl) {
    outcomeEl.textContent = outcomeLabel;
    outcomeEl.className = tone === 'amber'
      ? 'arcade-pill bg-amber-100 text-amber-950 border-amber-300 font-black'
      : 'arcade-pill bg-emerald-100 text-emerald-900 border-emerald-300 font-black';
  }
  if (textEl) {
    textEl.textContent = questionObj.exp || 'Kalimat lengkap membantu kita memahami makna kata secara tepat.';
  }

  strip.classList.remove('hidden');
}

function hidePembahasanStrip() {
  const strip = document.getElementById('pinisi-exp-strip');
  if (strip) strip.classList.add('hidden');
  stopExpCountdownBar();
}

function startExpCountdownBar(durationMs) {
  const wrap = document.getElementById('pinisi-exp-progress-wrap');
  const bar = document.getElementById('pinisi-exp-progress-bar');
  if (!wrap || !bar) return;

  wrap.classList.remove('hidden');
  bar.style.transition = 'none';
  bar.style.width = '100%';
  // Force reflow agar transisi CSS mulai mulus dari 100% ke 0%
  void bar.offsetWidth;
  bar.style.transition = `width ${durationMs}ms linear`;
  bar.style.width = '0%';
}

function stopExpCountdownBar() {
  const wrap = document.getElementById('pinisi-exp-progress-wrap');
  const bar = document.getElementById('pinisi-exp-progress-bar');
  if (wrap) wrap.classList.add('hidden');
  if (bar) {
    bar.style.transition = 'none';
    bar.style.width = '100%';
  }
}

function scheduleAutoAdvance(delayMs = AUTO_BAHAS_DELAY_MS) {
  gameState.advanceTimeout = cancelTrackedTimeout(gameState.advanceTimeout);
  startExpCountdownBar(delayMs);
  gameState.advanceTimeout = trackTimeout(() => {
    gameState.advanceTimeout = null;
    advanceToNextQuestion();
  }, delayMs);
}

function recordAnsweredItem(questionObj, winnerLabel) {
  gameState.answeredHistory.push({
    question: `${buildCompletePlainSentence(questionObj)} (${winnerLabel})`,
    answer: questionObj.exp || `Kata tepat: ${questionObj.a}`
  });
  if (gameState.answeredHistory.length > 6) {
    gameState.answeredHistory.shift();
  }
}

function resetConsoleFeedback() {
  ['red', 'blue'].forEach(t => {
    gameState.consoleRingTimers[t] = cancelTrackedTimeout(gameState.consoleRingTimers[t]);
    const el = document.getElementById(`pinisi-console-${t}`);
    if (el) el.classList.remove('ring-4', 'ring-emerald-400', 'ring-rose-500');
  });
}

function setTeamStatus(team, label) {
  const el = document.getElementById(`pinisi-status-${team}`);
  if (el) el.textContent = label;
}

function advanceToNextQuestion() {
  if (!gameState.active || gameState.isPaused) return;
  resetConsoleFeedback();
  gameState.waitingForNext = false;
  gameState.currentQIndex += 1;
  loadCurrentQuestion();
}

function updateScoresUI() {
  const redScoreEl = document.getElementById('pinisi-score-red');
  const blueScoreEl = document.getElementById('pinisi-score-blue');
  if (redScoreEl) redScoreEl.textContent = String(gameState.redScore);
  if (blueScoreEl) blueScoreEl.textContent = String(gameState.blueScore);
}

function updateStreakUI() {
  const redEl = document.getElementById('pinisi-streak-red');
  const blueEl = document.getElementById('pinisi-streak-blue');

  if (redEl) {
    if (gameState.redStreak >= 2) {
      redEl.textContent = gameState.redStreak >= 3
        ? `🔥 KOMBO x${gameState.redStreak}`
        : `⚡ Beruntun x${gameState.redStreak}`;
      redEl.classList.remove('hidden');
      redEl.classList.add('arcade-pop');
    } else {
      redEl.classList.add('hidden');
      redEl.classList.remove('arcade-pop');
    }
  }

  if (blueEl) {
    if (gameState.blueStreak >= 2) {
      blueEl.textContent = gameState.blueStreak >= 3
        ? `🔥 KOMBO x${gameState.blueStreak}`
        : `⚡ Beruntun x${gameState.blueStreak}`;
      blueEl.classList.remove('hidden');
      blueEl.classList.add('arcade-pop');
    } else {
      blueEl.classList.add('hidden');
      blueEl.classList.remove('arcade-pop');
    }
  }
}

function updateShipPositions() {
  const target = Math.max(500, gameState.targetScore);
  const redPct = Math.min(100, Math.round((gameState.redScore / target) * 100));
  const bluePct = Math.min(100, Math.round((gameState.blueScore / target) * 100));

  const shipRed = document.getElementById('pinisi-ship-red');
  const shipBlue = document.getElementById('pinisi-ship-blue');
  const trailRed = document.getElementById('pinisi-trail-red');
  const trailBlue = document.getElementById('pinisi-trail-blue');

  // Formula presisi anti-clipping (flat calc kompatibel semua browser/IFP WebView):
  // ekuivalen 3% + (97% - 92px) * (pct / 100) agar kapal 76-88px bersandar rapi tepat di samping 🏁 Pelabuhan Nusantara
  const calcShipLeft = (pct) => {
    const pctPart = (3 + pct * 0.97).toFixed(2);
    const pxPart = (92 * (pct / 100)).toFixed(1);
    return `calc(${pctPart}% - ${pxPart}px)`;
  };

  if (shipRed) shipRed.style.left = calcShipLeft(redPct);
  if (shipBlue) shipBlue.style.left = calcShipLeft(bluePct);
  if (trailRed) trailRed.style.width = `${redPct}%`;
  if (trailBlue) trailBlue.style.width = `${bluePct}%`;
}

function getAccuracyPct(correct, attempts) {
  if (!attempts) return 0;
  return Math.round((correct / attempts) * 100);
}

function checkWinCondition() {
  const target = gameState.targetScore;
  if (gameState.redScore >= target || gameState.blueScore >= target) {
    gameState.active = false;
    gameState.gameWon = true;
    gameState.waitingForNext = false;
    gameState.advanceTimeout = cancelTrackedTimeout(gameState.advanceTimeout);
    stopExpCountdownBar();

    let winner = 'red';
    if (gameState.blueScore > gameState.redScore) winner = 'blue';
    else if (gameState.blueScore === gameState.redScore) winner = 'tie';

    gameState.winModalTimeout = cancelTrackedTimeout(gameState.winModalTimeout);
    gameState.winModalTimeout = trackTimeout(() => {
      gameState.winModalTimeout = null;
      showWinnerModal(winner);
    }, 600);
    return true;
  }
  return false;
}

function showWinnerModal(winner) {
  try { sfx.playVictory(); } catch (_) {}
  try { sfx.playCrowdCheer(); } catch (_) {}
  launchConfetti();

  const pauseHost = document.getElementById('pinisi-pause-host');
  if (pauseHost) {
    pauseHost.innerHTML = '';
    pauseHost.classList.add('hidden');
  }
  gameState.isPaused = false;

  const modal = document.getElementById('pinisi-winner-modal');
  const host = document.getElementById('pinisi-winner-host');
  if (!modal || !host) return;

  const redAcc = getAccuracyPct(gameState.redCorrect, gameState.redAttempts);
  const blueAcc = getAccuracyPct(gameState.blueCorrect, gameState.blueAttempts);

  let title = '🏆 Pinisi Garuda Merah Menang!';
  let subtitle = 'Tim Merah tiba lebih dulu di Pelabuhan Nusantara dengan literasi yang tajam!';
  let podium = [
    { rank: 1, name: 'Tim Merah', score: `${gameState.redScore} Poin`, color: '#ef4444', emoji: '⛵' },
    { rank: 2, name: 'Tim Biru', score: `${gameState.blueScore} Poin`, color: '#2563eb', emoji: '⛵' }
  ];

  if (winner === 'blue') {
    title = '🏆 Pinisi Bahari Biru Menang!';
    subtitle = 'Tim Biru tiba lebih dulu di Pelabuhan Nusantara dengan literasi yang tajam!';
    podium = [
      { rank: 1, name: 'Tim Biru', score: `${gameState.blueScore} Poin`, color: '#2563eb', emoji: '⛵' },
      { rank: 2, name: 'Tim Merah', score: `${gameState.redScore} Poin`, color: '#ef4444', emoji: '⛵' }
    ];
  } else if (winner === 'tie') {
    title = '🤝 Pelayaran Seri Hebat!';
    subtitle = 'Kedua kapal Pinisi berlabuh bersamaan di Pelabuhan Nusantara!';
    podium = [
      { rank: 1, name: 'Tim Merah', score: `${gameState.redScore} Poin`, color: '#ef4444', emoji: '⛵' },
      { rank: 1, name: 'Tim Biru', score: `${gameState.blueScore} Poin`, color: '#2563eb', emoji: '⛵' }
    ];
  }

  const statsHtml = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl mx-auto text-left">
      <div class="rounded-2xl bg-rose-50 border-2 border-rose-200 p-3.5">
        <div class="text-xs font-black uppercase tracking-wider text-rose-700 mb-1.5">🔴 Pinisi Garuda Merah</div>
        <div class="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-800">
          <span class="arcade-pill bg-white border-rose-200">🎯 Akurasi: ${redAcc}% (${gameState.redCorrect}/${gameState.redAttempts})</span>
          <span class="arcade-pill bg-white border-amber-300">🔥 Kombo Terbaik: x${gameState.redBestCombo}</span>
        </div>
      </div>
      <div class="rounded-2xl bg-blue-50 border-2 border-blue-200 p-3.5">
        <div class="text-xs font-black uppercase tracking-wider text-blue-700 mb-1.5">🔵 Pinisi Bahari Biru</div>
        <div class="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-800">
          <span class="arcade-pill bg-white border-blue-200">🎯 Akurasi: ${blueAcc}% (${gameState.blueCorrect}/${gameState.blueAttempts})</span>
          <span class="arcade-pill bg-white border-amber-300">🔥 Kombo Terbaik: x${gameState.blueBestCombo}</span>
        </div>
      </div>
    </div>
  `;

  host.innerHTML = renderVictoryPodium({
    title,
    subtitle,
    podium,
    stars: 3,
    statsHtml,
    reviewItems: gameState.answeredHistory.slice(-4),
    primaryBtnId: 'btn-pinisi-play-again',
    primaryLabel: '🔄 Mainkan Ronde Baru',
    copyBtnId: 'btn-pinisi-copy-recap',
    copyLabel: '📋 Salin Rekap Nilai'
  });

  const signal = pinisiAbortController?.signal;
  const listenerOpts = signal ? { signal } : undefined;

  const playAgainBtn = document.getElementById('btn-pinisi-play-again');
  if (playAgainBtn) {
    playAgainBtn.addEventListener('click', () => {
      modal.classList.add('hidden');
      sfx.playClick();
      startNewRound();
    }, listenerOpts);
  }

  const copyRecapBtn = document.getElementById('btn-pinisi-copy-recap');
  if (copyRecapBtn) {
    copyRecapBtn.addEventListener('click', () => {
      copyMatchRecap();
    }, listenerOpts);
  }

  modal.classList.remove('hidden');
}

function toggleTeacherPause(forceState) {
  if (!gameState.active || gameState.gameWon) {
    if (gameState.winModalTimeout && !gameState.gameWon) {
      gameState.winModalTimeout = cancelTrackedTimeout(gameState.winModalTimeout);
    }
    return;
  }
  const nextPaused = typeof forceState === 'boolean' ? forceState : !gameState.isPaused;
  if (nextPaused === gameState.isPaused) return;
  gameState.isPaused = nextPaused;
  if (gameState.isPaused && gameState.winModalTimeout) {
    gameState.winModalTimeout = cancelTrackedTimeout(gameState.winModalTimeout);
  }
  sfx.playClick();

  const pauseHost = document.getElementById('pinisi-pause-host');
  const pauseBtn = document.getElementById('btn-pinisi-pause');

  if (gameState.isPaused) {
    if (gameState.advanceTimeout) {
      gameState.advanceTimeout = cancelTrackedTimeout(gameState.advanceTimeout);
      stopExpCountdownBar();
      gameState.wasWaitingToAdvance = true;
    } else {
      gameState.wasWaitingToAdvance = false;
    }

    const qItem = gameState.questions[gameState.currentQIndex];
    if (pauseHost && qItem) {
      const completePlain = buildCompletePlainSentence(qItem);
      pauseHost.innerHTML = renderTeacherDiscussModal({
        id: 'pinisi-pause-modal',
        title: 'Bahas Kalimat Rumpang Bersama Guru',
        badge: `${FASE_LABELS[gameState.fase] || gameState.fase} • ${DIFF_LABELS[gameState.difficulty] || gameState.difficulty}`,
        question: qItem.q,
        answer: qItem.a,
        explanation: qItem.exp || 'Ajak murid memahami konteks kalimat secara utuh.',
        tip: FASE_LITERACY_TIPS[gameState.fase] || FASE_LITERACY_TIPS['fase-a'],
        speakText: `${completePlain} ${qItem.exp || ''}`,
        resumeId: 'btn-pinisi-resume',
        resumeLabel: '▶️ Lanjutkan Pelayaran'
      });
      pauseHost.classList.remove('hidden');

      const signal = pinisiAbortController?.signal;
      const listenerOpts = signal ? { signal } : undefined;

      const resumeBtn = document.getElementById('btn-pinisi-resume');
      if (resumeBtn) {
        resumeBtn.addEventListener('click', () => {
          toggleTeacherPause(false);
        }, listenerOpts);
      }

      const modalSpeakBtn = pauseHost.querySelector('[data-arcade-speak]');
      if (modalSpeakBtn) {
        modalSpeakBtn.addEventListener('click', () => {
          const textToSpeak = modalSpeakBtn.getAttribute('data-arcade-speak') || '';
          sfx.speakId(textToSpeak, { force: true });
        }, listenerOpts);
      }
    }

    if (pauseBtn) {
      pauseBtn.innerHTML = '<i class="fas fa-play"></i> <span class="hidden sm:inline">Lanjut</span>';
      pauseBtn.classList.remove('arcade-btn-amber');
      pauseBtn.classList.add('arcade-btn-emerald');
    }
  } else {
    try { sfx.stopSpeech(); } catch (_) {}
    if (pauseHost) {
      pauseHost.innerHTML = '';
      pauseHost.classList.add('hidden');
    }
    if (pauseBtn) {
      pauseBtn.innerHTML = '<i class="fas fa-pause"></i> <span class="hidden sm:inline">Jeda Guru</span>';
      pauseBtn.classList.remove('arcade-btn-emerald');
      pauseBtn.classList.add('arcade-btn-amber');
    }

    if (gameState.wasWaitingToAdvance && gameState.active) {
      gameState.wasWaitingToAdvance = false;
      if (gameState.bahasMode === 'auto') {
        scheduleAutoAdvance(1200);
      }
    }
  }
}

function copyMatchRecap() {
  const dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const redAcc = getAccuracyPct(gameState.redCorrect, gameState.redAttempts);
  const blueAcc = getAccuracyPct(gameState.blueCorrect, gameState.blueAttempts);

  const winnerStr = gameState.redScore > gameState.blueScore
    ? 'Tim Merah — Pinisi Garuda Merah (🔴)'
    : (gameState.blueScore > gameState.redScore
      ? 'Tim Biru — Pinisi Bahari Biru (🔵)'
      : 'Seri (🤝)');

  const paketInfo = gameState.paket === 'all'
    ? 'Acak Semua Paket'
    : (gameState.isContinuation ? `Paket ${gameState.paket} (+ Lanjutan Paket Saudara)` : `Paket ${gameState.paket}`);

  const text = `🏆 REKAP FORMATIF: DUEL PINISI KATA (LITERASI RUMPANG)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📅 Tanggal: ${dateStr}
🎓 Jenjang: ${FASE_LABELS[gameState.fase] || gameState.fase}
📊 Tingkat: ${DIFF_LABELS[gameState.difficulty] || gameState.difficulty}
📦 Paket Soal: ${paketInfo}
🎯 Target Skor: ${gameState.targetScore} Poin • Total Soal: ${gameState.totalAnswered}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔴 Tim Merah (Pinisi Garuda Merah):
   • Skor: ${gameState.redScore} Poin
   • Akurasi: ${redAcc}% (${gameState.redCorrect}/${gameState.redAttempts} benar)
   • Kombo Terbaik: x${gameState.redBestCombo}
🔵 Tim Biru (Pinisi Bahari Biru):
   • Skor: ${gameState.blueScore} Poin
   • Akurasi: ${blueAcc}% (${gameState.blueCorrect}/${gameState.blueAttempts} benar)
   • Kombo Terbaik: x${gameState.blueBestCombo}
🥇 Pemenang: ${winnerStr}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Pusat Game Edukasi ${window.state?.settings?.nama_kkg || 'Portal KKG'}`;

  const onCopySuccess = () => {
    try { sfx.playCorrect(); } catch (_) {}
    const btn = document.getElementById('btn-pinisi-copy-recap');
    if (btn) {
      btn.textContent = '✅ Rekap Berhasil Disalin!';
      gameState.copyRecapTimeout = cancelTrackedTimeout(gameState.copyRecapTimeout);
      gameState.copyRecapTimeout = trackTimeout(() => {
        if (btn.isConnected) {
          btn.textContent = '📋 Salin Rekap Nilai';
        }
        gameState.copyRecapTimeout = null;
      }, 2500);
    }
  };

  const fallbackCopy = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
      ta.remove();
      if (ok) {
        onCopySuccess();
        return;
      }
    } catch (_) {}
    window.showToast?.('Gagal menyalin rekap. Silakan salin secara manual.', 'error');
  };

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).then(onCopySuccess).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
}
