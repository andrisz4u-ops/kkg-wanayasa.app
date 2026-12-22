/**
 * games.js — Pusat Game Edukasi Interaktif (Dunia Bermain SD)
 * Mengakomodasi 11 permainan edukatif ramah sentuhan besar IFP / Smart Board.
 */

import { sfx } from './games/audio.js';
import { renderGameMiniScene, renderMascot, cleanupArcadeFx } from './games/arcade-fx.js';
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
  meteor: () => import('./games/meteor-tap.js').then(m => ({ render: m.renderMeteorTap, init: m.initMeteorTap, cleanup: m.cleanupMeteorTap || m.cleanup })),
  conveyor: () => import('./games/conveyor-sort.js').then(m => ({ render: m.renderConveyorSort, init: m.initConveyorSort, cleanup: m.cleanupConveyorSort || m.cleanup })),
  jeopardy: () => import('./games/jeopardy-quiz.js').then(m => ({ render: m.renderJeopardyQuiz, init: m.initJeopardyQuiz, cleanup: m.cleanupJeopardyQuiz || m.cleanup })),
  robot: () => import('./games/robot-maze.js').then(m => ({ render: m.renderRobotMaze, init: m.initRobotMaze, cleanup: m.cleanupRobotMaze || m.cleanup })),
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
  orange: {
    badge: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
    titleHover: 'group-hover:text-orange-600 dark:group-hover:text-orange-400',
  },
  lime: {
    badge: 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30',
    titleHover: 'group-hover:text-lime-600 dark:group-hover:text-lime-400',
  },
  indigo: {
    badge: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
    titleHover: 'group-hover:text-indigo-600 dark:group-hover:text-indigo-400',
  },
  fuchsia: {
    badge: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
    titleHover: 'group-hover:text-fuchsia-600 dark:group-hover:text-fuchsia-400',
  },
};

const FASE_QUICK_RECOMMENDATIONS = {
  'fase-a': {
    label: 'Fase A',
    kelas: 'Kelas 1–2',
    hint: '🗣️ Aktifkan Baca Soal untuk pembaca awal Kelas 1–2! Game bertanda bintang paling cocok untuk sentuhan besar & visual ceria.',
  },
  'fase-b': {
    label: 'Fase B',
    kelas: 'Kelas 3–4',
    hint: '🧭 Fokus eksplorasi literasi, peta, & logika dasar Kelas 3–4! Coba Duel Pinisi Kata, Konveyor Pilah, atau Robot Labirin.',
  },
  'fase-c': {
    label: 'Fase C',
    kelas: 'Kelas 5–6',
    hint: '🏆 Tantang nalar HOTS & algoritma Kelas 5–6! Coba Kotak Misteri Cerdas Cermat (AI), Robot Labirin (Loop), dan Duel Tim.',
  },
};

const MODE_FILTER_OPTIONS = [
  { id: 'all', label: 'Semua Mode' },
  { id: 'duel', label: '⚔️ Duel 2 Tim' },
  { id: 'kelas', label: '🏫 1 Kelas Penuh' },
  { id: 'kolaborasi', label: '🤝 Kolaborasi' },
  { id: 'lkm', label: '🖨️ Cetak LKM' },
];

function getSafeSpeechInfo() {
  if (sfx && typeof sfx.getSpeechInfo === 'function') {
    try {
      return sfx.getSpeechInfo();
    } catch (_) {}
  }
  return {
    enabled: false,
    supported: false,
    icon: 'fa-comment-slash text-slate-400',
    label: 'Baca: Mati',
  };
}

function renderSpeechButtonInner(info) {
  if (info && info.supported === false) {
    return `
      <span aria-hidden="true">🔇</span>
      <span class="hidden sm:inline">${info.label || 'Baca: Tidak Didukung'}</span>
    `;
  }
  const isOn = !!(info && info.enabled);
  const label = info && info.label ? info.label : (isOn ? 'Baca: Aktif' : 'Baca Soal');
  return `
    <span aria-hidden="true">🗣️</span>
    <span class="hidden sm:inline">${isOn ? label : 'Baca Soal'}</span>
  `;
}

function runActiveGameCleanup() {
  if (sfx && typeof sfx.stopSpeech === 'function') {
    try { sfx.stopSpeech(); } catch (_) {}
  }
  if (typeof cleanupArcadeFx === 'function') {
    try { cleanupArcadeFx(); } catch (_) {}
  }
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

let activeGameId = 'hub'; // 'hub' | 'tts' | 'math' | 'snake' | 'puzzle' | 'tug' | 'word' | 'pinisi' | 'meteor' | 'conveyor' | 'jeopardy' | 'robot'
let activeCatalogFilter = 'all'; // 'all' | 'fase-a' | 'fase-b' | 'fase-c'
let activeModeFilter = 'all'; // 'all' | 'duel' | 'kelas' | 'kolaborasi' | 'lkm'
let _switchToken = 0;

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
    btnEdge: '#4338ca',
    badges: ['AI Generator', 'Cetak LKM', 'Layar Sentuh'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: [],
    playModes: ['lkm', 'kelas'],
    mapel: ['Lintas Mapel'],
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
    btnEdge: '#9f1239',
    badges: ['Dua Area Tim', '+ − × ÷', 'Sentuhan Bersama'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-a'],
    playModes: ['duel'],
    mapel: ['Matematika'],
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
    gradient: 'from-emerald-600 to-cyan-700',
    border: 'border-emerald-500/30',
    btnEdge: '#047857',
    badges: ['Papan Bersama', 'Dadu Raksasa', 'Kartu Soal'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-a'],
    playModes: ['kelas', 'kolaborasi'],
    mapel: ['Lintas Mapel'],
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
    btnEdge: '#0e7490',
    badges: ['Dua Area Tim', 'Geografi & IPAS', 'Sentuhan Bersama'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-b', 'fase-c'],
    playModes: ['duel'],
    mapel: ['IPAS', 'Geografi'],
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
    btnEdge: '#b45309',
    badges: ['Dua Area Tim', 'Animasi Tali', 'Lintas Pelajaran'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-b', 'fase-c'],
    playModes: ['duel', 'kelas'],
    mapel: ['Lintas Mapel'],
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
    btnEdge: '#6d28d9',
    badges: ['Dua Area Tim', 'Kosakata Tematik', 'Grid 7x7/8x8'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-a'],
    playModes: ['duel'],
    mapel: ['Bahasa Indonesia', 'IPAS'],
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
    btnEdge: '#0369a1',
    badges: ['Dua Area Tim', 'Literasi Rumpang', '45 Paket Soal'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-b', 'fase-c'],
    playModes: ['duel'],
    mapel: ['Bahasa Indonesia'],
    faseLabel: 'Fase A, B, C',
    mode: 'Duel Tim (Kiri vs Kanan)'
  },
  {
    id: 'meteor',
    title: 'Tepuk Meteor & Balon Kategori',
    subtitle: 'Arkade Kategori Multi-Sentuh di Layar Besar',
    desc: 'Murid menepuk meteor angkasa atau balon ceria sesuai kategori kurikulum. Tersedia mode Duel 2 Tim dan Kolaborasi Kelas dengan jeda bahas guru.',
    icon: 'fa-meteor',
    color: 'orange',
    gradient: 'from-orange-500 to-rose-600',
    border: 'border-orange-500/30',
    btnEdge: '#c2410c',
    badges: ['Multi-Touch IFP', 'Duel & Kolaborasi', '18+ Kategori'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-a'],
    playModes: ['duel', 'kolaborasi', 'kelas'],
    mapel: ['Lintas Mapel'],
    faseLabel: 'Fase A, B, C',
    mode: 'Multi-Touch (Duel & Kelas)'
  },
  {
    id: 'conveyor',
    title: 'Konveyor Pilah Kilat',
    subtitle: 'Drag & Sort Kartu Raksasa',
    desc: 'Murid menyeret dan memilah kartu kurikulum dari ban berjalan ke 2–3 keranjang kategori. Mendukung multi-sentuh serentak untuk mode Duel Tim dan Kolaborasi Kelas.',
    icon: 'fa-boxes-packing',
    color: 'lime',
    gradient: 'from-lime-600 to-emerald-700',
    border: 'border-lime-500/30',
    btnEdge: '#15803d',
    badges: ['Seret & Pilah', '2–3 Keranjang', '18+ Topik'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-a', 'fase-b'],
    playModes: ['duel', 'kolaborasi', 'kelas'],
    mapel: ['Lintas Mapel'],
    faseLabel: 'Fase A, B, C',
    mode: 'Multi-Touch (Duel & Kelas)'
  },
  {
    id: 'jeopardy',
    title: 'Kotak Misteri Cerdas Cermat',
    subtitle: 'Game Show Jeopardy 1 Kelas + AI',
    desc: 'Kuis cerdas cermat bergaya papan 4×4 untuk 2–4 tim murid. Dilengkapi kartu kejutan poin ganda, curi poin, serta Generator AI untuk membuat papan soal sesuai topik pelajaran.',
    icon: 'fa-trophy',
    color: 'indigo',
    gradient: 'from-indigo-600 to-violet-700',
    border: 'border-indigo-500/30',
    btnEdge: '#4338ca',
    badges: ['Papan 4×4', 'Kartu Kejutan', 'Generator AI'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-c'],
    playModes: ['kelas'],
    mapel: ['Lintas Mapel'],
    faseLabel: 'Fase A, B, C',
    mode: 'Game Show (2–4 Tim)'
  },
  {
    id: 'robot',
    title: 'Robot Labirin: Koding SD',
    subtitle: 'Koding Unplugged & Algoritma',
    desc: 'Murid menyusun blok perintah gerak, belok, dan pengulangan (Loop) untuk memandu robot mengumpulkan bintang hingga garis finis dengan fitur Step Debug dan Duel Tim.',
    icon: 'fa-robot',
    color: 'fuchsia',
    gradient: 'from-fuchsia-600 to-pink-700',
    border: 'border-fuchsia-500/30',
    btnEdge: '#a21caf',
    badges: ['Koding & KA 2025', 'Blok Loop & Debug', '18 Level'],
    fases: ['fase-a', 'fase-b', 'fase-c'],
    recommendedFases: ['fase-b', 'fase-c'],
    playModes: ['kolaborasi', 'duel'],
    mapel: ['Koding & KA'],
    faseLabel: 'Fase A, B, C',
    mode: 'Kolaborasi & Duel Tim'
  }
];

function isGamesFullscreenElement(el) {
  if (!el) return false;
  if (el.id === 'ifp-game-stage' || el.id === 'game-hub-arcade') return true;
  if (typeof el.querySelector === 'function') {
    return Boolean(el.querySelector('#ifp-game-stage, #game-hub-arcade'));
  }
  return false;
}

export function isIfpFullscreen() {
  return (
    document.body.classList.contains('is-ifp-fullscreen') ||
    isGamesFullscreenElement(document.fullscreenElement)
  );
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
  if (isGamesFullscreenElement(document.fullscreenElement) && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
  updateFsButtons(false);
}

export function cleanupGames() {
  _switchToken += 1;
  runActiveGameCleanup();
  exitIfpFullscreen();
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

// Global listener for Esc key or native fullscreen exit (scoped strictly to Games surfaces)
if (!window.__ifpFsListenerAttached) {
  window.__ifpFsListenerAttached = true;
  document.addEventListener('fullscreenchange', () => {
    const fsEl = document.fullscreenElement;
    if (!fsEl) {
      if (document.body.classList.contains('is-ifp-fullscreen')) {
        document.body.classList.remove('is-ifp-fullscreen');
        updateFsButtons(false);
      }
      return;
    }
    if (isGamesFullscreenElement(fsEl)) {
      document.body.classList.add('is-ifp-fullscreen');
      updateFsButtons(true);
    }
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
      `Maaf, fitur Game Edukasi khusus untuk anggota guru terdaftar ${state.settings?.nama_kkg || 'KKG'}. Silakan masuk / login akun pendidik Anda terlebih dahulu untuk mengakses katalog dan memainkan seluruh 11 game edukatif kelas.`,
      [
        '11 Permainan Edukasi Kurikulum Merdeka (TTS, Berhitung, Ular Tangga, Pinisi, Tepuk Meteor, Konveyor Pilah, Kotak Misteri AI, Robot Labirin, dll)',
        'Permainan untuk layar sentuh kelas',
        'Bank Soal Otomatis Sesuai Fase Belajar (Fase A, Fase B, Fase C)',
        'Pertandingan Duel Tim Seru Lengkap dengan Audio SFX & Animasi'
      ]
    );
  }

  if (opts && opts.tab) {
    activeGameId = opts.tab;
  } else if (activeGameId === 'tts') {
    activeGameId = 'hub';
  }

  const isFs = isIfpFullscreen();
  const volInfo = sfx.getVolumeInfo();
  const speechInfo = getSafeSpeechInfo();

  // 1. HUB VIEW (Dunia Bermain SD — Compact Cheerful Arcade Hub)
  if (activeGameId === 'hub') {
    const mascotSvg = typeof renderMascot === 'function'
      ? renderMascot('idle', { theme: 'garuda', size: 58, className: 'shrink-0 drop-shadow-md arcade-bob-gentle' })
      : '';

    return `
      <div id="game-hub-arcade" class="arcade-hub w-full max-w-[1700px] mx-auto animate-fade-in select-none space-y-5">

        <!-- SINGLE CHEERFUL COMPACT ARCADE BANNER (<= 150px) -->
        <section
          class="relative rounded-3xl overflow-hidden text-white px-4 sm:px-6 py-4 shadow-xl border-2 border-white/25"
          style="background: linear-gradient(125deg, #0ea5e9 0%, #4f46e5 55%, #7c3aed 100%);"
        >
          <!-- Playful Decorative SVG Clouds & Stars -->
          <svg
            aria-hidden="true"
            viewBox="0 0 900 150"
            preserveAspectRatio="none"
            class="absolute inset-0 w-full h-full pointer-events-none select-none opacity-25"
          >
            <g fill="#ffffff">
              <circle cx="80" cy="128" r="34" />
              <circle cx="118" cy="122" r="42" />
              <circle cx="162" cy="130" r="30" />
              <circle cx="715" cy="134" r="36" />
              <circle cx="760" cy="122" r="46" />
              <circle cx="812" cy="132" r="34" />
            </g>
            <g fill="#fde047">
              <path d="M260 22l4 9 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" />
              <path d="M520 18l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" />
              <path d="M640 36l4 8 8 1-6 5 2 8-8-4-8 4 2-8-6-5 8-1z" />
              <circle cx="385" cy="30" r="4" />
              <circle cx="855" cy="32" r="5" />
            </g>
          </svg>

          <div class="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
            <!-- Brand + Garuda Mascot -->
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="w-[62px] h-[62px] rounded-2xl bg-white/15 backdrop-blur-sm border border-white/30 flex items-center justify-center shrink-0 shadow-inner">
                ${mascotSvg || '<i class="fas fa-gamepad text-2xl text-amber-300"></i>'}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <h1 class="arcade-display text-xl sm:text-2xl font-black tracking-tight text-white leading-tight">
                    Dunia Bermain SD
                  </h1>
                  <span class="arcade-pill text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-300/25 text-amber-100 border border-amber-200/40 uppercase tracking-wider">
                    <i class="fas fa-hand-pointer mr-1"></i>Layar Sentuh IFP • ${GAME_CATALOG.length} Game
                  </span>
                </div>
                <p class="text-xs sm:text-sm text-sky-50/90 mt-1 leading-snug line-clamp-2">
                  Pilih permainan interaktif sesuai fase belajar untuk aktivitas seru bersama murid di layar kelas.
                </p>
              </div>
            </div>

            <!-- Right-Aligned Quick Controls -->
            <div class="flex items-center flex-wrap gap-2 shrink-0">
              <!-- Volume Control -->
              <button
                type="button"
                id="btn-game-toggle-sfx"
                style="--btn-bg: rgba(255,255,255,0.2); --btn-edge: rgba(15,23,42,0.35); --btn-ink: #ffffff;"
                class="arcade-btn arcade-btn-sm px-3.5 py-2 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-sm border border-white/30 text-white text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                title="Atur Volume Suara Permainan"
              >
                <i class="fas ${volInfo.icon}"></i>
                <span class="hidden sm:inline">${volInfo.label}</span>
              </button>

              <!-- Speech Read-Aloud Control -->
              <button
                type="button"
                id="btn-game-toggle-speech"
                aria-pressed="${speechInfo.enabled ? 'true' : 'false'}"
                ${speechInfo.supported ? '' : 'disabled aria-disabled="true" data-speech-supported="false"'}
                style="--btn-bg: ${!speechInfo.supported ? 'rgba(255,255,255,0.12)' : (speechInfo.enabled ? '#fbbf24' : 'rgba(255,255,255,0.2)')}; --btn-edge: ${!speechInfo.supported ? 'rgba(15,23,42,0.25)' : (speechInfo.enabled ? '#b45309' : 'rgba(15,23,42,0.35)')}; --btn-ink: ${!speechInfo.supported ? 'rgba(255,255,255,0.75)' : (speechInfo.enabled ? '#0f172a' : '#ffffff')};"
                class="arcade-btn arcade-btn-sm px-3.5 py-2 rounded-2xl ${!speechInfo.supported ? 'bg-white/10 text-white/70 border-white/20 opacity-60 cursor-not-allowed' : (speechInfo.enabled ? 'bg-amber-400 text-slate-950 border-amber-200 cursor-pointer' : 'bg-white/20 hover:bg-white/30 text-white border-white/30 cursor-pointer')} backdrop-blur-sm border text-xs font-extrabold flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                title="${speechInfo.supported ? 'Aktifkan/Matikan Baca Soal Otomatis (Bahasa Indonesia)' : 'Baca: Tidak Didukung'}"
              >
                ${renderSpeechButtonInner(speechInfo)}
              </button>

              <!-- Fullscreen IFP Toggle Button -->
              <button
                type="button"
                id="btn-game-toggle-fullscreen"
                style="--btn-edge: #047857;"
                class="arcade-btn arcade-btn-sm px-4 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-600 hover:from-emerald-400 hover:to-cyan-500 text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all cursor-pointer shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200"
                title="Aktifkan layar penuh untuk permainan kelas"
              >
                <i class="fas ${isFs ? 'fa-compress' : 'fa-expand'} fs-btn-icon"></i>
                <span class="fs-btn-label">${isFs ? 'Keluar layar penuh' : 'Layar penuh'}</span>
              </button>
            </div>
          </div>
        </section>

        <!-- 11 Game Cards Grid & 2D Filters -->
        ${renderCatalogHub()}

      </div>
    `;
  }

  // 2. ACTIVE GAME VIEW (Normal embedded view with sleek 44px IFP Kiosk Header)
  const isTts = activeGameId === 'tts';

  return `
    <div id="ifp-game-stage" class="w-full ${isTts ? 'min-h-[700px] flex flex-col bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] rounded-3xl overflow-y-auto border-[var(--color-border-subtle)]' : 'min-h-[640px] md:h-[calc(100vh-150px)] flex flex-col bg-slate-950 text-white rounded-3xl overflow-y-auto md:overflow-hidden border-slate-800'} border shadow-2xl select-none relative transition-all duration-200">

      <!-- TOP SLIM 44px IFP KIOSK HEADER BAR -->
      <header id="ifp-game-header" class="min-h-[44px] py-1 bg-slate-900/95 backdrop-blur-md px-3 sm:px-5 border-b border-slate-800 flex flex-nowrap items-center justify-between gap-2 shrink-0 z-30">

        <div class="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            id="btn-game-back-to-hub"
            class="px-2.5 sm:px-3 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-sm shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <i class="fas fa-arrow-left text-amber-400"></i> <span class="hidden sm:inline">Katalog Game</span>
          </button>

          <div class="flex items-center gap-2 min-w-0">
            <h2 class="arcade-display text-sm sm:text-base font-black text-white tracking-tight truncate">
              ${getActiveGameTitle()}
            </h2>
            <span id="ifp-mode-badge" class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase tracking-widest hidden md:inline-block shrink-0">
              ${isFs ? 'Layar penuh' : 'Di halaman'}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <!-- Speech Read-Aloud Control (shown when supported) -->
          <button
            type="button"
            id="btn-game-toggle-speech"
            aria-pressed="${speechInfo.enabled ? 'true' : 'false'}"
            ${speechInfo.supported ? '' : 'disabled aria-disabled="true" data-speech-supported="false"'}
            class="${speechInfo.supported ? '' : 'hidden'} px-2.5 py-1 rounded-xl ${speechInfo.enabled ? 'bg-amber-400 text-slate-950 border-amber-300' : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'} border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            title="${speechInfo.supported ? 'Aktifkan/Matikan Baca Soal Otomatis' : 'Baca: Tidak Didukung'}"
          >
            ${renderSpeechButtonInner(speechInfo)}
          </button>

          <!-- Volume Control -->
          <button
            type="button"
            id="btn-game-toggle-sfx"
            class="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            title="Atur Volume Suara"
          >
            <i class="fas ${volInfo.icon}"></i>
            <span class="hidden sm:inline">${volInfo.label}</span>
          </button>

          <!-- Fullscreen Kiosk Mode Toggle -->
          <button
            type="button"
            id="btn-game-toggle-fullscreen"
            class="px-2.5 sm:px-3 py-1 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-700 hover:from-emerald-500 hover:to-cyan-600 text-white text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            title="Mode Kiosk Layar Penuh"
          >
            <i class="fas ${isFs ? 'fa-compress' : 'fa-expand'} fs-btn-icon"></i>
            <span class="fs-btn-label hidden sm:inline">${isFs ? 'Keluar layar penuh' : 'Layar penuh'}</span>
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

function getFilteredAndSortedGames() {
  const filtered = GAME_CATALOG.filter(g => {
    const matchFase = activeCatalogFilter === 'all' || (g.fases || []).includes(activeCatalogFilter);
    const matchMode = activeModeFilter === 'all' || (g.playModes || []).includes(activeModeFilter);
    return matchFase && matchMode;
  });

  if (activeCatalogFilter === 'all') {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    const aRec = (a.recommendedFases || []).includes(activeCatalogFilter) ? 0 : 1;
    const bRec = (b.recommendedFases || []).includes(activeCatalogFilter) ? 0 : 1;
    return aRec - bRec;
  });
}

function renderCatalogHub() {
  const visibleGames = getFilteredAndSortedGames();
  const activeFaseMeta = activeCatalogFilter !== 'all' ? FASE_QUICK_RECOMMENDATIONS[activeCatalogFilter] : null;

  return `
    <div class="space-y-5 animate-fade-in">

      <!-- 2D FILTER BAR (FASE + MODE MAIN) -->
      <div class="arcade-card bg-white dark:bg-slate-900/90 rounded-3xl p-3.5 sm:p-4 border-2 border-sky-200/80 dark:border-slate-700/80 shadow-sm space-y-3">

        <!-- Row 1: Fase Belajar Chips + Kurikulum Badge -->
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-0.5">
              Jenjang:
            </span>
            <div class="flex items-center gap-1.5 flex-wrap" id="game-catalog-filter-chips">
              <button type="button" data-filter="all" aria-pressed="${activeCatalogFilter === 'all' ? 'true' : 'false'}" class="arcade-pill px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${activeCatalogFilter === 'all' ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-md shadow-sky-500/25' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-slate-700'}">
                Semua (${GAME_CATALOG.length})
              </button>
              <button type="button" data-filter="fase-a" aria-pressed="${activeCatalogFilter === 'fase-a' ? 'true' : 'false'}" class="arcade-pill px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${activeCatalogFilter === 'fase-a' ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-amber-50 dark:hover:bg-slate-700'}">
                Fase A (Kls 1–2)
              </button>
              <button type="button" data-filter="fase-b" aria-pressed="${activeCatalogFilter === 'fase-b' ? 'true' : 'false'}" class="arcade-pill px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${activeCatalogFilter === 'fase-b' ? 'bg-gradient-to-r from-emerald-500 to-cyan-600 text-white shadow-md shadow-emerald-500/25' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'}">
                Fase B (Kls 3–4)
              </button>
              <button type="button" data-filter="fase-c" aria-pressed="${activeCatalogFilter === 'fase-c' ? 'true' : 'false'}" class="arcade-pill px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${activeCatalogFilter === 'fase-c' ? 'bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-700'}">
                Fase C (Kls 5–6)
              </button>
            </div>
          </div>

          <div class="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-500/15 px-3 py-1.5 rounded-xl border border-teal-200 dark:border-teal-500/30 shrink-0 self-start md:self-auto">
            <i class="fas fa-certificate text-teal-500 dark:text-teal-300"></i>
            <span>Standar BSKAP Kurikulum Merdeka 2025</span>
          </div>
        </div>

        <!-- Row 2: Mode Main Pills -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider mr-1">
              Mode Main:
            </span>
            <div class="flex items-center gap-1.5 flex-wrap" id="game-catalog-mode-chips">
              ${MODE_FILTER_OPTIONS.map(opt => `
                <button
                  type="button"
                  data-mode="${opt.id}"
                  aria-pressed="${activeModeFilter === opt.id ? 'true' : 'false'}"
                  class="arcade-pill px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${activeModeFilter === opt.id ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm' : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500'}"
                >
                  ${opt.label}
                </button>
              `).join('')}
            </div>
          </div>

          <span class="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Menampilkan <strong class="text-slate-800 dark:text-white">${visibleGames.length}</strong> permainan
          </span>
        </div>

        <!-- Smart Rekomendasi Cepat Hint Strip when a specific Fase is active -->
        ${activeFaseMeta ? `
          <div id="game-fase-recommendation-strip" class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-50 via-yellow-50 to-sky-50 dark:from-amber-500/15 dark:via-yellow-500/10 dark:to-sky-500/15 border border-amber-300/80 dark:border-amber-400/30 text-amber-950 dark:text-amber-100 text-xs font-semibold">
            <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-black uppercase tracking-wider shrink-0">
              ⭐ Rekomendasi Cepat
            </span>
            <p class="leading-snug">${activeFaseMeta.hint}</p>
          </div>
        ` : ''}

      </div>

      <!-- 11 ILLUSTRATED MINI-SCENE GAME CARDS GRID -->
      ${visibleGames.length === 0 ? `
        <div class="arcade-card bg-white dark:bg-slate-900 rounded-3xl p-10 text-center border-2 border-dashed border-slate-300 dark:border-slate-700">
          <p class="arcade-display text-lg font-extrabold text-slate-700 dark:text-slate-200 mb-2">
            Belum ada permainan pada kombinasi filter ini
          </p>
          <p class="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Ubah pilihan mode main atau tampilkan semua permainan.
          </p>
          <button
            type="button"
            id="btn-game-reset-filters"
            style="--btn-edge: #0284c7;"
            class="arcade-btn arcade-btn-sm px-5 py-2 rounded-2xl bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
          >
            Tampilkan Semua Permainan
          </button>
        </div>
      ` : `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          ${visibleGames.map((g) => {
            const palette = GAME_COLOR_CLASSES[g.color] || GAME_COLOR_CLASSES.emerald;
            const isRecommended = activeCatalogFilter !== 'all' && (g.recommendedFases || []).includes(activeCatalogFilter);
            const recLabel = activeFaseMeta ? `⭐ Rekomendasi ${activeFaseMeta.label}` : '';
            const miniSceneHtml = typeof renderGameMiniScene === 'function' ? renderGameMiniScene(g.id) : '';

            return `
            <article
              class="group arcade-card arcade-hub-card relative bg-white dark:bg-slate-900/95 rounded-3xl border-2 ${g.border} shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden"
            >
              <div>
                <!-- Illustrated Mini-Scene Thumbnail (118px) -->
                <div class="relative h-[118px] w-full overflow-hidden bg-slate-100 dark:bg-slate-800 border-b border-slate-200/70 dark:border-slate-800">
                  <div class="w-full h-full transition-transform duration-300 group-hover:scale-[1.04]">
                    ${miniSceneHtml}
                  </div>
                  <div class="absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-slate-950/50 to-transparent pointer-events-none"></div>
                  <div class="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/45 to-transparent pointer-events-none"></div>

                  <!-- Overlaid Mode Pill & Fase Badge -->
                  <div class="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-1.5">
                    <span class="arcade-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-950/75 text-white backdrop-blur-sm border border-white/20 shadow-sm">
                      <i class="fas ${g.icon}"></i> ${g.mode}
                    </span>
                    <span class="arcade-pill text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-white/90 text-slate-800 border border-white shadow-sm shrink-0">
                      ${g.faseLabel || 'Fase A, B, C'}
                    </span>
                  </div>

                  <!-- Golden Recommendation Ribbon -->
                  ${isRecommended ? `
                    <div class="absolute bottom-2 left-2.5">
                      <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-amber-950 border border-amber-200 shadow-md">
                        ${recLabel}
                      </span>
                    </div>
                  ` : ''}
                </div>

                <!-- Card Body -->
                <div class="p-5 pb-3">
                  <!-- Mapel Badges -->
                  <div class="flex flex-wrap items-center gap-1.5 mb-2">
                    ${(g.mapel || []).map(m => `
                      <span class="arcade-pill inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${palette.badge}">
                        ${m}
                      </span>
                    `).join('')}
                  </div>

                  <!-- Title & Subtitle -->
                  <h3 class="arcade-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug ${palette.titleHover} transition-colors">
                    ${g.title}
                  </h3>
                  <p class="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5 mb-2.5">
                    ${g.subtitle}
                  </p>

                  <!-- Description -->
                  <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-3.5">
                    ${g.desc}
                  </p>

                  <!-- Feature Tags -->
                  <div class="flex flex-wrap gap-1.5">
                    ${g.badges.map(b => `
                      <span class="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700/70">
                        ${b}
                      </span>
                    `).join('')}
                  </div>
                </div>
              </div>

              <!-- Chunky 3D Arcade Action Button -->
              <div class="px-5 pb-5 pt-2">
                <button
                  type="button"
                  data-game-id="${g.id}"
                  style="--btn-edge: ${g.btnEdge || '#0f766e'};"
                  class="btn-select-game arcade-btn w-full py-3 rounded-2xl bg-gradient-to-r ${g.gradient} hover:opacity-95 text-white font-extrabold text-xs sm:text-sm tracking-wide shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-sky-500"
                >
                  <i class="fas fa-play text-xs"></i>
                  <span>${g.id === 'tts' ? 'Buka Studio TTS' : 'Mulai Permainan'}</span>
                </button>
              </div>
            </article>
          `;
          }).join('')}
        </div>
      `}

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
  const myToken = _switchToken;
  const activeEl = document.getElementById('game-active-container');
  if (activeEl && activeEl.dataset.gameInitId === targetId) {
    return;
  }

  const cached = _loadedGameModules.get(targetId);
  if (cached && typeof cached.init === 'function') {
    if (activeEl) activeEl.dataset.gameInitId = targetId;
    cached.init();
    return;
  }

  ensureGameModule(targetId).then(mod => {
    if (!mod || myToken !== _switchToken || activeGameId !== targetId) return;
    const bodyEl = document.getElementById('game-active-container');
    if (bodyEl && bodyEl.dataset.gameInitId !== targetId) {
      bodyEl.innerHTML = mod.render();
      bodyEl.dataset.gameInitId = targetId;
      mod.init();
    }
  }).catch(err => {
    console.error('Failed to load game module:', err);
    if (myToken !== _switchToken || activeGameId !== targetId) return;
    const bodyEl = document.getElementById('game-active-container');
    if (bodyEl) {
      bodyEl.innerHTML = `<div class="p-8 text-center text-rose-400 text-sm font-bold">Gagal memuat modul permainan. Silakan muat ulang halaman.</div>`;
    }
  });
}

function updateSpeechButtons(info) {
  const isOn = !!(info && info.enabled);
  const isHub = activeGameId === 'hub';
  document.querySelectorAll('#btn-game-toggle-speech').forEach(btn => {
    btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    btn.innerHTML = renderSpeechButtonInner(info);
    if (isHub) {
      btn.style.setProperty('--btn-bg', isOn ? '#fbbf24' : 'rgba(255,255,255,0.2)');
      btn.style.setProperty('--btn-edge', isOn ? '#b45309' : 'rgba(15,23,42,0.35)');
      btn.style.setProperty('--btn-ink', isOn ? '#0f172a' : '#ffffff');
      btn.classList.toggle('bg-amber-400', isOn);
      btn.classList.toggle('text-slate-950', isOn);
      btn.classList.toggle('border-amber-200', isOn);
      btn.classList.toggle('bg-white/20', !isOn);
      btn.classList.toggle('hover:bg-white/30', !isOn);
      btn.classList.toggle('text-white', !isOn);
      btn.classList.toggle('border-white/30', !isOn);
    } else {
      btn.classList.toggle('bg-amber-400', isOn);
      btn.classList.toggle('text-slate-950', isOn);
      btn.classList.toggle('border-amber-300', isOn);
      btn.classList.toggle('bg-slate-800', !isOn);
      btn.classList.toggle('hover:bg-slate-700', !isOn);
      btn.classList.toggle('text-slate-200', !isOn);
      btn.classList.toggle('border-slate-700', !isOn);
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

  // Back to Hub Button
  const backBtn = document.getElementById('btn-game-back-to-hub');
  if (backBtn && backBtn.dataset.bound !== 'true') {
    backBtn.dataset.bound = 'true';
    backBtn.addEventListener('click', () => {
      sfx.playClick();
      exitIfpFullscreen();
      switchGame('hub');
    });
  }

  // SFX Multi-level Volume Cycle Button
  const sfxBtn = document.getElementById('btn-game-toggle-sfx');
  if (sfxBtn && sfxBtn.dataset.bound !== 'true') {
    sfxBtn.dataset.bound = 'true';
    sfxBtn.addEventListener('click', () => {
      const info = sfx.cycleVolume();
      sfx.playClick();
      sfxBtn.innerHTML = `
        <i class="fas ${info.icon}"></i>
        <span class="hidden sm:inline">${info.label}</span>
      `;
    });
  }

  // Speech Read-Aloud Toggle Button
  const speechBtn = document.getElementById('btn-game-toggle-speech');
  if (speechBtn && speechBtn.dataset.bound !== 'true') {
    speechBtn.dataset.bound = 'true';
    speechBtn.addEventListener('click', () => {
      if (speechBtn.disabled || (sfx && typeof sfx.isSpeechSupported === 'function' && !sfx.isSpeechSupported())) {
        return;
      }
      sfx.playClick();
      const info = (sfx && typeof sfx.toggleSpeech === 'function')
        ? sfx.toggleSpeech()
        : getSafeSpeechInfo();
      updateSpeechButtons(info);
      if (info && info.enabled && info.supported && typeof sfx.speakId === 'function') {
        sfx.speakId('Mode baca soal aktif', { force: true });
      }
    });
  }

  // Fullscreen IFP Toggle
  const fsBtn = document.getElementById('btn-game-toggle-fullscreen');
  if (fsBtn && fsBtn.dataset.bound !== 'true') {
    fsBtn.dataset.bound = 'true';
    fsBtn.addEventListener('click', () => {
      toggleIfpFullscreen();
    });
  }
}

function rerenderGamesStage() {
  const stage = document.getElementById('page-content-wrapper') || document.getElementById('main-content');
  if (stage) {
    stage.innerHTML = renderGames({ tab: activeGameId });
    initGames();
  }
}

function setupHubEvents() {
  document.querySelectorAll('.btn-select-game').forEach(btn => {
    if (btn.dataset.bound === 'true') return;
    btn.dataset.bound = 'true';
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-game-id');
      sfx.playClick();
      switchGame(id);
    });
  });

  document.querySelectorAll('#game-catalog-filter-chips button').forEach(btn => {
    if (btn.dataset.bound === 'true') return;
    btn.dataset.bound = 'true';
    btn.addEventListener('click', () => {
      activeCatalogFilter = btn.getAttribute('data-filter') || 'all';
      sfx.playClick();
      rerenderGamesStage();
    });
  });

  document.querySelectorAll('#game-catalog-mode-chips button').forEach(btn => {
    if (btn.dataset.bound === 'true') return;
    btn.dataset.bound = 'true';
    btn.addEventListener('click', () => {
      activeModeFilter = btn.getAttribute('data-mode') || 'all';
      sfx.playClick();
      rerenderGamesStage();
    });
  });

  const resetFiltersBtn = document.getElementById('btn-game-reset-filters');
  if (resetFiltersBtn && resetFiltersBtn.dataset.bound !== 'true') {
    resetFiltersBtn.dataset.bound = 'true';
    resetFiltersBtn.addEventListener('click', () => {
      activeCatalogFilter = 'all';
      activeModeFilter = 'all';
      sfx.playClick();
      rerenderGamesStage();
    });
  }
}

export async function switchGame(gameId) {
  if (!state.user) {
    if (window.navigate) window.navigate('login');
    return;
  }
  const myToken = ++_switchToken;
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
    if (myToken !== _switchToken || activeGameId !== gameId) return;
  }

  if (myToken !== _switchToken || activeGameId !== gameId) return;

  const container = document.getElementById('page-content-wrapper') || document.getElementById('main-content');
  if (container) {
    container.innerHTML = renderGames({ tab: gameId });
    initGames();
    return;
  }

  if (window.renderApp) {
    window.renderApp();
  } else {
    window.location.reload();
  }
}
