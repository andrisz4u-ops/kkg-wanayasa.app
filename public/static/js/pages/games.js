/**
 * games.js — Pusat Game Edukasi Interaktif (Game Hub)
 * Mengakomodasi 6 permainan edukatif ramah sentuhan besar IFP / Smart Board.
 */

import { sfx } from './games/audio.js';
import { state } from '../state.js';
import { renderLockedFeature } from '../components.js';

// Lazy-loaded game modules (code-split on demand: saves >370 KB of game engines & question banks on Hub load)
const _loadedGameModules = new Map();
const GAME_MODULE_LOADERS = {
  tts: () => import('./tts.js').then(m => ({ render: m.renderTts, init: m.initTts, cleanup: m.cleanupTts || m.cleanup })),
  math: () => import('./games/math-duel.js').then(m => ({ render: m.renderMathDuel, init: m.initMathDuel, cleanup: m.cleanupMathDuel || m.cleanup })),
  snake: () => import('./games/snake-ladder.js').then(m => ({ render: m.renderSnakeLadder, init: m.initSnakeLadder, cleanup: m.cleanupSnakeLadder || m.cleanup })),
  puzzle: () => import('./games/puzzle-race.js').then(m => ({ render: m.renderPuzzleRace, init: m.initPuzzleRace, cleanup: m.cleanupPuzzleRace || m.cleanup })),
  tug: () => import('./games/tug-of-war.js').then(m => ({ render: m.renderTugOfWar, init: m.initTugOfWar, cleanup: m.cleanupTugOfWar || m.cleanup })),
  word: () => import('./games/word-search.js').then(m => ({ render: m.renderWordSearch, init: m.initWordSearch, cleanup: m.cleanupWordSearch || m.cleanup })),
  pinisi: () => import('./games/pinisi-duel.js').then(m => ({ render: m.renderPinisiDuel, init: m.initPinisiDuel, cleanup: m.cleanupPinisiDuel || m.cleanup })),
};

// Explicit static Tailwind color lookup map (prevents Tailwind JIT purge of dynamic classes)
const GAME_COLOR_CLASSES = {
  purple: {
    badge: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
    titleHover: 'group-hover:text-purple-600 dark:group-hover:text-purple-400',
  },
  rose: {
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    titleHover: 'group-hover:text-rose-600 dark:group-hover:text-rose-400',
  },
  emerald: {
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    titleHover: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
  },
  cyan: {
    badge: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
    titleHover: 'group-hover:text-cyan-600 dark:group-hover:text-cyan-400',
  },
  amber: {
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    titleHover: 'group-hover:text-amber-600 dark:group-hover:text-amber-400',
  },
  violet: {
    badge: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
    titleHover: 'group-hover:text-violet-600 dark:group-hover:text-violet-400',
  },
  sky: {
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    titleHover: 'group-hover:text-sky-600 dark:group-hover:text-sky-400',
  },
};

function runActiveGameCleanup() {
  if (!activeGameId || activeGameId === 'hub') return;
  const mod = _loadedGameModules.get(activeGameId);
  if (mod && typeof mod.cleanup === 'function') {
    try { mod.cleanup(); } catch (err) { console.warn('Game cleanup error:', err); }
  }
}

async function ensureGameModule(gameId) {
  if (!gameId || gameId === 'hub') return null;
  if (_loadedGameModules.has(gameId)) return _loadedGameModules.get(gameId);
  const loader = GAME_MODULE_LOADERS[gameId];
  if (!loader) return null;
  const mod = await loader();
  _loadedGameModules.set(gameId, mod);
  return mod;
}

let activeGameId = 'hub'; // 'hub' | 'tts' | 'math' | 'snake' | 'puzzle' | 'tug' | 'word' | 'pinisi'
let activeCatalogFilter = 'all'; // 'all' | 'fase-a' | 'fase-b' | 'fase-c'

const GAME_CATALOG = [
  {
    id: 'tts',
    title: 'Teka-Teki Silang (TTS)',
    subtitle: 'LKM Cetak & Mode Interaktif Kelas',
    desc: 'Generator otomatis teka-teki silang berbasis kurikulum dengan bantuan AI atau kata kustom untuk pengayaan materi ajar.',
    icon: 'fa-puzzle-piece',
    color: 'purple',
    gradient: 'from-purple-600 to-indigo-700',
    border: 'border-purple-500/30',
    badges: ['AI Generator', 'Cetak LKM', 'Layar Sentuh'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    faseLabel: 'Fase A, B, C',
    mode: 'Papan Bersama'
  },
  {
    id: 'math',
    title: 'Si Jago Berhitung',
    subtitle: 'Duel Hitung Cepat (+, −, ×, ÷)',
    desc: 'Adu cepat berhitung untuk kelas rendah hingga atas. Pilihan operasi Penjumlahan, Pengurangan, Perkalian, dan Campuran dengan balapan mobil real-time.',
    icon: 'fa-calculator',
    color: 'rose',
    gradient: 'from-rose-600 to-red-700',
    border: 'border-rose-500/30',
    badges: ['Dua Area Tim', '+ − × ÷', 'Sentuhan Bersama'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    faseLabel: 'Fase A, B, C',
    mode: 'Duel Tim (Kiri vs Kanan)'
  },
  {
    id: 'snake',
    title: 'Ular Tangga Kelas',
    subtitle: 'Papan Bersama 1-100',
    desc: 'Papan ular tangga 100 kotak dengan dadu digital raksasa, visual rel tangga & tubuh ular, serta kartu soal tantangan saat mendarat.',
    icon: 'fa-dice',
    color: 'emerald',
    gradient: 'from-teal-600 to-emerald-700',
    border: 'border-teal-500/30',
    badges: ['Papan Bersama', 'Dadu Raksasa', 'Kartu Soal'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    faseLabel: 'Fase A, B, C',
    mode: 'Papan Bersama (2-4 Tim)'
  },
  {
    id: 'puzzle',
    title: 'Peta Buta & Puzzle Anatomi',
    subtitle: 'Balap Susun Bentuk Dua Tim',
    desc: 'Balapan menyusun potongan pulau Indonesia atau organ vital tubuh manusia ke siluet yang tepat dengan sistem snap-in interaktif.',
    icon: 'fa-shapes',
    color: 'cyan',
    gradient: 'from-cyan-600 to-blue-700',
    border: 'border-cyan-500/30',
    badges: ['Dua Area Tim', 'Geografi & IPAS', 'Sentuhan Bersama'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    faseLabel: 'Fase A, B, C',
    mode: 'Balapan (Kiri vs Kanan)'
  },
  {
    id: 'tug',
    title: 'Tarik Tambang Cerdas Cermat',
    subtitle: 'Duel Tarik Tali Dua Tim',
    desc: 'Kubu Merah dan Kubu Biru bersaing menjawab pertanyaan cerdas cermat. Jawaban benar menarik tali tambang melintasi garis batas lawan.',
    icon: 'fa-people-pulling',
    color: 'amber',
    gradient: 'from-amber-600 to-orange-700',
    border: 'border-amber-500/30',
    badges: ['Dua Area Tim', 'Animasi Tali', 'Lintas Pelajaran'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    faseLabel: 'Fase A, B, C',
    mode: 'Duel Tim (Kiri vs Kanan)'
  },
  {
    id: 'word',
    title: 'Cari Kata Raksasa',
    subtitle: 'Duel Cari Kata di Layar Lebar',
    desc: 'Dua kotak grid huruf besar di kiri dan kanan. Murid balapan menyentuh huruf awal dan akhir untuk menemukan kata sains & kurikulum.',
    icon: 'fa-magnifying-glass',
    color: 'violet',
    gradient: 'from-violet-600 to-fuchsia-700',
    border: 'border-violet-500/30',
    badges: ['Dua Area Tim', 'Kosakata Tematik', 'Grid 7x7/8x8'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    faseLabel: 'Fase A, B, C',
    mode: 'Balapan (Kiri vs Kanan)'
  },
  {
    id: 'pinisi',
    title: 'Duel Pinisi Kata',
    subtitle: 'Balap Literasi Kalimat Rumpang',
    desc: 'Lomba membaca dan melengkapi kalimat rumpang Bahasa Indonesia di layar sentuh. Balapan kapal pinisi Nusantara dengan 45 paket soal berjenjang.',
    icon: 'fa-ship',
    color: 'sky',
    gradient: 'from-sky-600 to-blue-700',
    border: 'border-sky-500/30',
    badges: ['Dua Area Tim', 'Literasi Rumpang', '45 Paket Soal'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    faseLabel: 'Fase A, B, C',
    mode: 'Duel Tim (Kiri vs Kanan)'
  }
];

export function isIfpFullscreen() {
  return document.body.classList.contains('is-ifp-fullscreen') || !!document.fullscreenElement;
}

export function toggleIfpFullscreen() {
  sfx.playClick();
  if (!isIfpFullscreen()) {
    enterIfpFullscreen();
  } else {
    exitIfpFullscreen();
  }
}

export function enterIfpFullscreen() {
  document.body.classList.add('is-ifp-fullscreen');
  const stage = document.getElementById('ifp-game-stage') || document.documentElement;
  if (!document.fullscreenElement) {
    if (stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    } else if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }
  updateFsButtons(true);
}

export function exitIfpFullscreen() {
  document.body.classList.remove('is-ifp-fullscreen');
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
  updateFsButtons(false);
}

function updateFsButtons(isFs) {
  document.querySelectorAll('.fs-btn-label').forEach(el => {
    el.textContent = isFs ? 'Keluar layar penuh' : 'Layar penuh';
  });
  document.querySelectorAll('.fs-btn-icon').forEach(el => {
    el.className = `fas ${isFs ? 'fa-compress' : 'fa-expand'} fs-btn-icon`;
  });
  const badge = document.getElementById('ifp-mode-badge');
  if (badge) {
    badge.textContent = isFs ? 'Layar penuh' : 'Di halaman';
  }
}

// Global listener for Esc key or native fullscreen exit
if (!window.__ifpFsListenerAttached) {
  window.__ifpFsListenerAttached = true;
  document.addEventListener('fullscreenchange', () => {
    const isFs = !!document.fullscreenElement;
    if (!isFs) {
      document.body.classList.remove('is-ifp-fullscreen');
    } else {
      document.body.classList.add('is-ifp-fullscreen');
    }
    updateFsButtons(isFs || document.body.classList.contains('is-ifp-fullscreen'));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('is-ifp-fullscreen') && !document.fullscreenElement) {
      exitIfpFullscreen();
    }
  });
}

export function renderGames(opts = {}) {
  if (!state.user) {
    return renderLockedFeature(
      'Game Edukasi Kelas',
      `Maaf, fitur Game Edukasi khusus untuk anggota guru terdaftar ${state.settings?.nama_kkg || 'KKG'}. Silakan masuk / login akun pendidik Anda terlebih dahulu untuk mengakses katalog dan memainkan seluruh 7 game edukatif kelas.`,
      [
        '7 Permainan Edukasi Kurikulum Merdeka (TTS, Berhitung, Ular Tangga, Pinisi, dll)',
        'Permainan untuk layar sentuh kelas',
        'Bank Soal Otomatis Sesuai Fase Belajar (Fase A, Fase B, Fase C)',
        'Pertandingan Duel Tim Seru Lengkap dengan Audio SFX & Animasi'
      ]
    );
  }

  if (opts && opts.tab) {
    activeGameId = opts.tab;
  }

  const isFs = isIfpFullscreen();

  // 1. HUB VIEW (Katalog Game Edukasi)
  if (activeGameId === 'hub') {
    return `
      <div class="w-full max-w-[1700px] mx-auto animate-fade-in select-none">
        
        <!-- TOP CATALOG TOOLBAR -->
        <div class="flex flex-wrap items-center justify-between gap-3 mb-6 p-4 rounded-3xl bg-slate-900 text-white border border-slate-800 shadow-xl">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center text-white text-lg shadow-md">
              <i class="fas fa-gamepad"></i>
            </div>
            <div>
              <h1 class="text-base sm:text-lg font-black font-display tracking-tight text-white flex items-center gap-2">
                Pusat Game Edukasi Interaktif
                <span class="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 uppercase tracking-widest hidden sm:inline-block">
                  Layar sentuh
                </span>
              </h1>
              <p class="text-[11px] text-slate-400">
                Pilih permainan dan fase belajar untuk kegiatan bersama di kelas.
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2">
            <!-- Volume Control -->
            <button 
              type="button"
              id="btn-game-toggle-sfx" 
              class="px-3.5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              title="Atur Volume Suara Permainan"
            >
              <i class="fas ${sfx.getVolumeInfo().icon}"></i>
              <span class="hidden sm:inline">${sfx.getVolumeInfo().label}</span>
            </button>

            <!-- Fullscreen IFP Toggle Button -->
            <button 
              type="button"
              id="btn-game-toggle-fullscreen" 
              class="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
              title="Aktifkan layar penuh untuk permainan kelas"
            >
              <i class="fas ${isFs ? 'fa-compress' : 'fa-expand'} fs-btn-icon"></i>
              <span class="fs-btn-label">${isFs ? 'Keluar layar penuh' : 'Layar penuh'}</span>
            </button>
          </div>
        </div>

        <!-- 6 Game Cards Grid -->
        ${renderCatalogHub()}

      </div>
    `;
  }

  // 2. ACTIVE GAME VIEW (Normal embedded view with IFP Fullscreen capability)
  const isTts = activeGameId === 'tts';

  return `
    <div id="ifp-game-stage" class="w-full ${isTts ? 'min-h-[700px] flex flex-col bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] rounded-3xl overflow-y-auto border-[var(--color-border-subtle)]' : 'min-h-[640px] md:h-[calc(100vh-150px)] flex flex-col bg-slate-950 text-white rounded-3xl overflow-y-auto md:overflow-hidden border-slate-800'} border shadow-2xl select-none relative transition-all duration-200">
      
      <!-- TOP SLIM IFP HEADER BAR (Compact 52px, 100% width) -->
      <header id="ifp-game-header" class="min-h-[52px] py-1.5 bg-slate-900/95 backdrop-blur-md px-4 sm:px-6 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0 z-30">
        
        <div class="flex items-center gap-3">
          <button 
            type="button"
            id="btn-game-back-to-hub" 
            class="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <i class="fas fa-arrow-left text-amber-400"></i> <span>Katalog Game</span>
          </button>
          
          <div class="flex items-center gap-2">
            <h2 class="text-sm sm:text-base font-black font-display text-white tracking-tight">
              ${getActiveGameTitle()}
            </h2>
            <span id="ifp-mode-badge" class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30 uppercase tracking-widest hidden md:inline-block">
              ${isFs ? 'Layar penuh' : 'Di halaman'}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <!-- Volume Control -->
          <button 
            type="button"
            id="btn-game-toggle-sfx" 
            class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
            title="Atur Volume Suara"
          >
            <i class="fas ${sfx.getVolumeInfo().icon}"></i>
            <span class="hidden sm:inline">${sfx.getVolumeInfo().label}</span>
          </button>

          <!-- Fullscreen Kiosk Mode Toggle -->
          <button 
            type="button"
            id="btn-game-toggle-fullscreen" 
            class="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
            title="Mode Kiosk Layar Penuh"
          >
            <i class="fas ${isFs ? 'fa-compress' : 'fa-expand'} fs-btn-icon"></i>
            <span class="fs-btn-label">${isFs ? 'Keluar layar penuh' : 'Layar penuh'}</span>
          </button>
        </div>

      </header>

      <!-- ACTIVE GAME BODY (Fills remaining height; scrollable on mobile to prevent split-screen clipping) -->
      <div class="flex-1 w-full ${isTts ? 'overflow-y-auto' : 'overflow-y-auto md:overflow-hidden flex flex-col'} relative" id="game-active-container">
        ${renderActiveGameContent()}
      </div>

    </div>
  `;
}

function getActiveGameTitle() {
  const item = GAME_CATALOG.find(g => g.id === activeGameId);
  return item ? item.title : 'Game Edukasi';
}

function renderActiveGameContent() {
  if (activeGameId === 'hub') {
    return renderCatalogHub();
  }
  const mod = _loadedGameModules.get(activeGameId);
  if (mod && typeof mod.render === 'function') {
    return mod.render();
  }
  if (!GAME_MODULE_LOADERS[activeGameId]) {
    return renderCatalogHub();
  }
  return `
    <div class="flex-1 flex flex-col items-center justify-center py-24 text-slate-300">
      <i class="fas fa-circle-notch fa-spin text-3xl text-teal-500 mb-3"></i>
      <p class="text-sm font-bold tracking-wide">Memuat permainan...</p>
    </div>
  `;
}

function renderCatalogHub() {
  const visibleGames = activeCatalogFilter === 'all'
    ? GAME_CATALOG
    : GAME_CATALOG.filter(g => (g.fases || []).includes(activeCatalogFilter));

  return `
    <div class="space-y-6 animate-fade-in">
      
      <!-- HERO BANNER -->
      <div class="relative rounded-3xl overflow-hidden bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 border border-teal-500/30 p-6 sm:p-10 shadow-2xl">
        <div class="relative z-10 max-w-2xl">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 text-teal-300 text-xs font-bold uppercase tracking-wider mb-3 border border-teal-500/30">
            <i class="fas fa-chalkboard-user"></i> Pembelajaran Aktif & Interaktif
          </div>
          <h2 class="text-2xl sm:text-4xl font-extrabold text-white font-display tracking-tight leading-tight">
            Game Edukasi Layar Sentuh
          </h2>
          <p class="text-sm sm:text-base text-teal-100/80 mt-2.5 leading-relaxed">
            Pilih permainan untuk berlatih bersama. Beberapa permainan membagi layar menjadi dua area untuk pertandingan antarkelompok.
          </p>
        </div>

        <!-- Floating Abstract Background -->
        <div class="absolute -right-10 -bottom-10 opacity-20 text-[180px] pointer-events-none select-none">
          🎮
        </div>
      </div>

      <!-- FILTER BAR & KURIKULUM MERDEKA BADGE -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/80 rounded-2xl p-3 sm:p-4 border border-slate-800">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-xs font-bold text-slate-400 uppercase tracking-wider mr-1">Jenjang:</span>
          <div class="flex items-center gap-1.5 flex-wrap" id="game-catalog-filter-chips">
            <button type="button" data-filter="all" aria-pressed="${activeCatalogFilter === 'all' ? 'true' : 'false'}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${activeCatalogFilter === 'all' ? 'bg-teal-500 text-white shadow-md shadow-teal-500/20' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">
              Semua (${GAME_CATALOG.length})
            </button>
            <button type="button" data-filter="fase-a" aria-pressed="${activeCatalogFilter === 'fase-a' ? 'true' : 'false'}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${activeCatalogFilter === 'fase-a' ? 'bg-teal-500 text-white shadow-md shadow-teal-500/20' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">
              Fase A (Kls 1–2)
            </button>
            <button type="button" data-filter="fase-b" aria-pressed="${activeCatalogFilter === 'fase-b' ? 'true' : 'false'}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${activeCatalogFilter === 'fase-b' ? 'bg-teal-500 text-white shadow-md shadow-teal-500/20' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">
              Fase B (Kls 3–4)
            </button>
            <button type="button" data-filter="fase-c" aria-pressed="${activeCatalogFilter === 'fase-c' ? 'true' : 'false'}" class="px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${activeCatalogFilter === 'fase-c' ? 'bg-teal-500 text-white shadow-md shadow-teal-500/20' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}">
              Fase C (Kls 5–6)
            </button>
          </div>
        </div>

        <div class="inline-flex items-center gap-1.5 text-xs font-bold text-teal-400 bg-teal-500/10 px-3 py-1.5 rounded-xl border border-teal-500/20 shrink-0">
          <i class="fas fa-certificate text-teal-300"></i>
          <span>Standar BSKAP Kurikulum Merdeka 2025</span>
        </div>
      </div>

      <!-- 7 GAME CARDS GRID -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        ${visibleGames.map((g) => {
          const palette = GAME_COLOR_CLASSES[g.color] || GAME_COLOR_CLASSES.emerald;
          return `
          <div 
            class="group relative bg-[var(--color-bg-elevated)] rounded-3xl p-6 border ${g.border} shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between hover:-translate-y-1 overflow-hidden"
          >
            <!-- Background Glow on Hover -->
            <div class="absolute -right-8 -top-8 w-32 h-32 bg-gradient-to-br ${g.gradient} opacity-10 rounded-full blur-2xl group-hover:opacity-25 transition-opacity"></div>

            <div>
              <!-- Top Badges & Mode -->
              <div class="flex items-center justify-between gap-2 mb-4">
                <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${palette.badge}">
                  <i class="fas ${g.icon}"></i> ${g.mode}
                </span>
                <span class="text-xs font-bold px-2 py-0.5 rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-500/30">
                  ${g.faseLabel || 'Fase A, B, C'}
                </span>
              </div>

              <!-- Title & Subtitle -->
              <h3 class="text-xl font-extrabold text-[var(--color-text-primary)] font-display tracking-tight ${palette.titleHover} transition-colors">
                ${g.title}
              </h3>
              <p class="text-xs font-semibold text-[var(--color-text-secondary)] mt-0.5 mb-3">
                ${g.subtitle}
              </p>

              <!-- Description -->
              <p class="text-xs text-[var(--color-text-secondary)] leading-relaxed mb-4">
                ${g.desc}
              </p>

              <!-- Feature Tags -->
              <div class="flex flex-wrap gap-1.5 mb-6">
                ${g.badges.map(b => `
                  <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    ${b}
                  </span>
                `).join('')}
              </div>
            </div>

            <!-- Action Button -->
            <button 
              type="button"
              data-game-id="${g.id}"
              class="btn-select-game w-full py-3 rounded-2xl bg-gradient-to-r ${g.gradient} hover:opacity-95 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-md flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              <i class="fas fa-play text-xs"></i>
              <span>${g.id === 'tts' ? 'Buka Studio TTS' : 'Mulai Permainan'}</span>
            </button>
          </div>
        `;
        }).join('')}
      </div>

    </div>
  `;
}

export function initGames() {
  if (!state.user) return;
  setupToolbarEvents();

  if (activeGameId === 'hub') {
    setupHubEvents();
    return;
  }

  const targetId = activeGameId;
  const cached = _loadedGameModules.get(targetId);
  if (cached && typeof cached.init === 'function') {
    cached.init();
    return;
  }

  ensureGameModule(targetId).then(mod => {
    if (!mod || activeGameId !== targetId) return;
    const bodyEl = document.getElementById('game-active-container');
    if (bodyEl) {
      bodyEl.innerHTML = mod.render();
      mod.init();
    }
  }).catch(err => {
    console.error('Failed to load game module:', err);
    const bodyEl = document.getElementById('game-active-container');
    if (bodyEl) {
      bodyEl.innerHTML = `<div class="p-8 text-center text-rose-400 text-sm font-bold">Gagal memuat modul permainan. Silakan muat ulang halaman.</div>`;
    }
  });
}

function setupToolbarEvents() {
  // Keyboard fallback for games that attach pointerdown-only buttons inside #game-active-container
  const activeContainer = document.getElementById('game-active-container');
  if (activeContainer && !activeContainer.dataset.kbdDelegateAttached) {
    activeContainer.dataset.kbdDelegateAttached = 'true';
    activeContainer.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      const isButtonLike = target instanceof HTMLButtonElement || target.getAttribute('role') === 'button';
      if (!isButtonLike) return;
      if (target.dataset.keyboardHandled === 'true') return;
      // Only bridge game-pad buttons known to listen to pointerdown without native click handlers
      if (target.matches('.math-opt-btn, .puzzle-piece, .puzzle-slot, .ws-cell, [data-pointerdown-only="true"]')) {
        e.preventDefault();
        if (typeof PointerEvent === 'function') {
          target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'keyboard' }));
        } else {
          target.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
        }
      }
    });
  }

  // Back to Portal (Home) Button
  const portalBtn = document.getElementById('btn-game-back-to-portal');
  if (portalBtn) {
    portalBtn.addEventListener('click', () => {
      sfx.playClick();
      runActiveGameCleanup();
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      activeGameId = 'hub';
      if (window.navigate) {
        window.navigate('home');
      }
    });
  }

  // Back to Hub Button
  const backBtn = document.getElementById('btn-game-back-to-hub');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      sfx.playClick();
      exitIfpFullscreen();
      switchGame('hub');
    });
  }

  // SFX Multi-level Volume Cycle Button
  const sfxBtn = document.getElementById('btn-game-toggle-sfx');
  if (sfxBtn) {
    sfxBtn.addEventListener('click', () => {
      const info = sfx.cycleVolume();
      sfx.playClick();
      sfxBtn.innerHTML = `
        <i class="fas ${info.icon}"></i>
        <span class="hidden sm:inline">${info.label}</span>
      `;
    });
  }

  // Fullscreen IFP Toggle
  const fsBtn = document.getElementById('btn-game-toggle-fullscreen');
  if (fsBtn) {
    fsBtn.addEventListener('click', () => {
      toggleIfpFullscreen();
    });
  }
}

function setupHubEvents() {
  document.querySelectorAll('.btn-select-game').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-game-id');
      sfx.playClick();
      switchGame(id);
    });
  });

  document.querySelectorAll('#game-catalog-filter-chips button').forEach(btn => {
    btn.addEventListener('click', () => {
      activeCatalogFilter = btn.getAttribute('data-filter') || 'all';
      sfx.playClick();
      const stage = document.getElementById('page-content-wrapper') || document.getElementById('main-content');
      if (stage) {
        stage.innerHTML = renderGames();
        initGames();
      }
    });
  });
}

export async function switchGame(gameId) {
  if (!state.user) {
    if (window.navigate) window.navigate('login');
    return;
  }
  runActiveGameCleanup();
  activeGameId = gameId;

  if (gameId === 'hub') {
    exitIfpFullscreen();
  } else if (!_loadedGameModules.has(gameId)) {
    try {
      await ensureGameModule(gameId);
    } catch (err) {
      console.error('Failed loading game:', err);
    }
    if (activeGameId !== gameId) return;
  }

  const container = document.getElementById('page-content-wrapper') || document.getElementById('main-content');
  if (container) {
    container.innerHTML = renderGames();
    initGames();
    return;
  }

  if (window.renderApp) {
    window.renderApp();
  } else {
    window.location.reload();
  }
}
