/**
 * word-search.js — Game 6: Cari Kata Raksasa ("Petualang Kata Cerah")
 * Duel cari kata 2 tim berjenjang (Fase A/B/C) ramah IFP 72":
 * - Tema siang cerah (.arcade-stage-day), ubin huruf 3D krem-putih kontras tinggi
 * - Rainbow Highlighter unik per kata (tidak menyatu saat kata bersebelahan/berpotongan)
 * - Multi-touch Drag-Swipe (per pointerId) + Tap Huruf Awal->Akhir + Aksesibilitas Keyboard penuh
 * - 2 Mode Main: Mode Kata (pembaca awal + sfx.speakId) & Mode Tebak Petunjuk (HOTS)
 * - Mini Kartu Makna Kata (non-blocking toast), Jeda & Glosarium Guru, dan Pengacak Grid ergonomis
 */

import { sfx, launchConfetti } from './audio.js';
import {
  escapeArcadeHtml,
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  renderTeacherDiscussModal,
  cleanupArcadeFx,
} from './arcade-fx.js';
import { WORD_SETS_BY_FASE } from './questions-bank.js';

const escapeHtml = escapeArcadeHtml;

const TAP_DEBOUNCE_MS = 140;
const MEANING_TOAST_DURATION_MS = 4200;
const WRONG_FLASH_MS = 380;
const DISTRACTOR_POOL = 'AAABCCDEEEGGHIIIJKLLMMNNNOOPRRRSSTTTUUWY';

/**
 * 6 warna highlighter pelangi kontras tinggi agar kata ditemukan selalu mudah dibedakan dari jarak 7m
 */
const RAINBOW_PALETTE = [
  {
    name: 'coral',
    bg: '#fb7185',
    bgTop: '#fda4af',
    edge: '#be123c',
    border: '#f43f5e',
    ink: '#ffffff',
    pillBg: '#ffe4e6',
    pillBorder: '#fda4af',
    pillText: '#9f1239',
  },
  {
    name: 'amber',
    bg: '#fbbf24',
    bgTop: '#fde68a',
    edge: '#b45309',
    border: '#f59e0b',
    ink: '#0f172a',
    pillBg: '#fef3c7',
    pillBorder: '#fcd34d',
    pillText: '#92400e',
  },
  {
    name: 'emerald',
    bg: '#34d399',
    bgTop: '#6ee7b7',
    edge: '#047857',
    border: '#10b981',
    ink: '#0f172a',
    pillBg: '#d1fae5',
    pillBorder: '#6ee7b7',
    pillText: '#065f46',
  },
  {
    name: 'sky',
    bg: '#38bdf8',
    bgTop: '#7dd3fc',
    edge: '#0369a1',
    border: '#0284c7',
    ink: '#0f172a',
    pillBg: '#e0f2fe',
    pillBorder: '#7dd3fc',
    pillText: '#075985',
  },
  {
    name: 'violet',
    bg: '#a78bfa',
    bgTop: '#c4b5fd',
    edge: '#6d28d9',
    border: '#8b5cf6',
    ink: '#ffffff',
    pillBg: '#ede9fe',
    pillBorder: '#c4b5fd',
    pillText: '#5b21b6',
  },
  {
    name: 'tangerine',
    bg: '#fb923c',
    bgTop: '#fdba74',
    edge: '#c2410c',
    border: '#f97316',
    ink: '#0f172a',
    pillBg: '#ffedd5',
    pillBorder: '#fdba74',
    pillText: '#9a3412',
  },
];

const DEFAULT_THEME_ICONS = {
  'fase-a': ['🎒', '👀', '🐾', '🍎', '🌈'],
  'fase-b': ['🌿', '💧', '🎭', '⚡', '🌱'],
  'fase-c': ['❤️', '🪐', '🔥', '🔋', '🇮🇩'],
};

const FASE_LABELS = {
  'fase-a': 'Fase A (Kelas 1–2 SD)',
  'fase-b': 'Fase B (Kelas 3–4 SD)',
  'fase-c': 'Fase C (Kelas 5–6 SD)',
};

/**
 * Fallback petunjuk ramah anak SD jika paket pada questions-bank belum menyertakan field clues.
 * Tidak pernah membocorkan kata target di dalam petunjuk.
 */
const FALLBACK_CLUES = {
  // Fase A
  BUKU: 'Kumpulan kertas berisi tulisan atau gambar yang kita baca di sekolah.',
  MEJA: 'Perabot berkaki tempat menaruh alat tulis saat belajar.',
  TAS: 'Wadah yang digendong untuk membawa perlengkapan sekolah.',
  BOLA: 'Mainan berbentuk bulat yang sering ditendang atau dilempar.',
  PENA: 'Alat tulis bertinta untuk menulis di kertas.',
  TOPI: 'Penutup kepala agar tidak kepanasan saat upacara.',
  JAM: 'Alat penunjuk waktu yang memiliki jarum atau angka.',
  PENSIL: 'Alat tulis berujung grafit yang tulisannya bisa dihapus.',
  MATA: 'Indra pada wajah yang digunakan untuk melihat.',
  KAKI: 'Anggota tubuh bagian bawah untuk berjalan dan berlari.',
  PIPI: 'Bagian wajah yang berada di kiri dan kanan hidung.',
  GIGI: 'Bagian putih keras di dalam mulut untuk mengunyah makanan.',
  DADA: 'Bagian tubuh depan antara leher dan perut.',
  LIDAH: 'Indra di dalam mulut untuk mengecap rasa manis dan asin.',
  KUKU: 'Bagian keras yang tumbuh di ujung jari tangan dan kaki.',
  LEHER: 'Bagian tubuh yang menghubungkan kepala dengan bahu.',
  AYAM: 'Unggas berkaki dua yang berkokok di pagi hari dan bertelur.',
  IKAN: 'Hewan air yang bernapas dengan insang dan bersirip.',
  KUDA: 'Hewan berkaki empat yang kuat berlari kencang.',
  SAPI: 'Hewan ternak pemakan rumput penghasil susu segar.',
  BEBEK: 'Unggas berselaput kaki yang pandai berenang di kolam.',
  KUCING: 'Hewan peliharaan berbulu lembut yang suka mengeong.',
  KATAK: 'Hewan amfibi yang pandai melompat dan hidup di dekat air.',
  BURUNG: 'Hewan bersayap dan berbulu yang bisa terbang di langit.',
  APEL: 'Buah renyah berkulit merah atau hijau yang manis segar.',
  JERUK: 'Buah berbulir kaya vitamin C dengan rasa manis asam.',
  MELON: 'Buah bulat besar berdaging hijau muda lembut dan berair.',
  SALAK: 'Buah berkulit sisik cokelat dengan daging putih renyah.',
  NANAS: 'Buah kuning bermahkota daun di atasnya dan bermata di kulitnya.',
  PISANG: 'Buah melengkung berkulit kuning saat matang, kesukaan monyet.',
  JAMBU: 'Buah berair berbiji banyak atau renyah berkulit hijau/merah muda.',
  MANGGA: 'Buah tropis beraroma harum dengan daging oranye manis.',
  MERAH: 'Warna berani seperti bagian atas bendera Indonesia.',
  PUTIH: 'Warna suci seperti awan cerah dan bagian bawah bendera kita.',
  HIJAU: 'Warna alami dedaunan segar di taman.',
  BIRU: 'Warna langit cerah di siang hari dan air laut dalam.',
  KUNING: 'Warna cerah seperti bunga matahari dan buah lemon.',
  BERSIH: 'Keadaan bebas dari kotoran dan sampah.',
  RAPI: 'Tertata dengan teratur dan tidak berantakan.',
  SOPAN: 'Sikap hormat serta bertutur kata lembut kepada semua orang.',
  // Fase B
  POHON: 'Tumbuhan berbatang kayu tinggi yang memberi keteduhan.',
  TANAH: 'Lapisan permukaan bumi tempat akar tumbuhan menancap.',
  HEWAN: 'Makhluk hidup yang dapat bergerak berpindah tempat secara aktif.',
  SUNGAI: 'Aliran air tawar alami yang mengalir dari hulu menuju laut.',
  DANAU: 'Cekungan daratan luas yang terisi genangan air tawar alami.',
  UDARA: 'Campuran gas di sekitar kita yang kita hirup untuk bernapas.',
  RUMPUT: 'Tumbuhan berdaun tipis pendek yang menutupi lapangan hijau.',
  HUTAN: 'Kawasan luas yang ditumbuhi banyak pepohonan lebat.',
  BATU: 'Benda alam keras dan padat yang banyak dijumpai di sungai dan gunung.',
  MATAHARI: 'Bintang pusat sumber cahaya dan panas utama bagi Bumi.',
  PADAT: 'Wujud benda yang bentuk dan volumenya tetap, seperti kayu.',
  CAIR: 'Wujud benda yang mengalir dan mengikuti bentuk wadahnya.',
  MENGUAP: 'Perubahan wujud benda cair menjadi gas karena pemanasan.',
  BEKU: 'Keadaan air yang berubah menjadi es padat saat sangat dingin.',
  EMBUN: 'Titik-titik air di daun pada pagi hari akibat udara dingin.',
  GAS: 'Wujud benda yang mengisi seluruh ruang wadahnya, seperti oksigen.',
  MENCAIR: 'Perubahan wujud benda padat menjadi zat yang mengalir karena panas, misalnya es meleleh.',
  SUBLIM: 'Perubahan langsung dari wujud padat menjadi gas, seperti kapur barus.',
  UAP: 'Wujud gas yang tampak mengepul dari air mendidih.',
  SUHU: 'Besaran yang menyatakan tingkat panas atau dingin suatu benda.',
  BATIK: 'Kain bermotif khas Nusantara yang digambar memakai malam dan canting.',
  JOGLO: 'Rumah adat khas Jawa dengan atap menjulang di bagian tengah.',
  ANGKLUNG: 'Alat musik tradisional bambu asal Jawa Barat yang digoyangkan.',
  TARI: 'Seni gerak tubuh berirama mengikuti alunan musik daerah.',
  SONGKET: 'Kain tenun tradisional indah berhias benang emas atau perak.',
  GAMELAN: 'Seperangkat alat musik perkusi tradisional Jawa dan Bali.',
  KERIS: 'Senjata tradisional berbilah lekuk warisan budaya Nusantara.',
  KEBAYA: 'Busana tradisional perempuan Indonesia yang anggun.',
  REOG: 'Kesenian tradisional Ponorogo bertopeng singa berhias bulu merak.',
  TENUN: 'Kain tradisional hasil silangan benang pakan dan lungsin.',
  MAGNET: 'Benda yang dapat menarik logam besi dan memiliki dua kutub.',
  PEGAS: 'Benda lentur berbentuk spiral yang dapat memantul kembali.',
  TARIK: 'Gaya yang membuat benda mendekat ke arah pemberi gaya.',
  PANAS: 'Bentuk energi kalor yang dapat menaikkan temperatur benda.',
  GERAK: 'Perpindahan posisi suatu benda dari satu tempat ke tempat lain.',
  GESEK: 'Gaya yang menghambat pergerakan saat dua permukaan bersentuhan.',
  LISTRIK: 'Energi yang menyalakan lampu, kipas, dan peralatan elektronik.',
  CAHAYA: 'Energi gelombang terang yang membantu mata melihat sekeliling.',
  KINETIK: 'Energi yang dimiliki oleh benda yang sedang bergerak.',
  DORONG: 'Gaya yang membuat benda menjauh dari pemberi gaya.',
  AKAR: 'Bagian tumbuhan di dalam tanah yang menyerap air dan mineral.',
  BATANG: 'Bagian tumbuhan penopang cabang, daun, dan penyalur air.',
  DAUN: 'Bagian hijau tumbuhan tempat utama berlangsungnya fotosintesis.',
  KLOROFIL: 'Zat pigmen hijau pada tumbuhan penangkap sinar matahari.',
  SERBUK: 'Butiran halus sari pada bunga yang membantu penyerbukan.',
  BUNGA: 'Bagian tumbuhan berwarna indah sebagai alat perkembangbiakan.',
  BUAH: 'Bagian tumbuhan berdaging yang melindungi bakal calon tanaman.',
  STOMATA: 'Mulut kecil pada permukaan daun tempat keluar masuknya gas.',
  TUNAS: 'Calon bagian baru tumbuhan yang mulai tumbuh dari batang atau biji.',
  PUTIK: 'Alat kelamin betina di tengah bunga untuk proses penyerbukan.',
  BIJI: 'Calon tumbuhan baru yang tersimpan di dalam daging buah.',
  XILEM: 'Pembuluh kayu pengangkut air dari tanah ke bagian atas tumbuhan.',
  FLOEM: 'Pembuluh tapis pengedar hasil fotosintesis ke seluruh tumbuhan.',
  // Fase C
  JANTUNG: 'Organ otot berongga yang memompa darah ke seluruh tubuh.',
  GINJAL: 'Sepasang organ berbentuk kacang penyaring zat sisa menjadi urine.',
  LAMBUNG: 'Organ pencernaan berbentuk kantong yang mengolah makanan dengan asam.',
  ARTERI: 'Pembuluh darah berdinding tebal yang mengalirkan darah keluar dari jantung.',
  TRAKEA: 'Saluran batang tenggorokan penghubung hidung dengan paru-paru.',
  PARU: 'Organ utama pernapasan manusia tempat pertukaran oksigen.',
  HATI: 'Organ kelenjar besar penetral racun dan penghasil cairan empedu.',
  USUS: 'Saluran pencernaan panjang tempat penyerapan sari-sari makanan.',
  AORTA: 'Pembuluh nadi terbesar yang keluar langsung dari bilik kiri jantung.',
  PLASMA: 'Bagian cair berwarna kekuningan penyusun utama darah.',
  BUMI: 'Planet ketiga dari pusat tata surya yang dihuni makhluk hidup.',
  JUPITER: 'Planet terbesar di tata surya yang berupa raksasa gas.',
  URANUS: 'Planet es biru muda ketujuh yang berotasi miring ekstrem.',
  KOMET: 'Benda langit es berekor bercahaya saat mendekati matahari.',
  PLANET: 'Benda langit besar yang mengorbit bintang tanpa cahaya sendiri.',
  VENUS: 'Planet kedua paling panas yang dijuluki bintang kejora.',
  MARS: 'Planet keempat berwarna kemerahan karena debu oksida besi.',
  SATURNUS: 'Planet raksasa yang terkenal dengan cincin es dan batuan megah.',
  NEPTUNUS: 'Planet terjauh berwarna biru gelap dengan angin sangat kencang.',
  BULAN: 'Satelit alami satu-satunya yang setia mengelilingi Bumi.',
  KONDUKSI: 'Perpindahan panas melalui zat padat tanpa disertai perpindahan partikel.',
  RADIASI: 'Perpindahan panas langsung lewat pancaran tanpa medium perantara.',
  ISOLATOR: 'Bahan yang sukar atau lambat menghantarkan panas dan listrik.',
  KALOR: 'Energi panas yang berpindah dari benda bersuhu tinggi ke rendah.',
  MEMUAI: 'Bertambahnya ukuran benda saat terkena pemanasan.',
  KONVEKSI: 'Perpindahan panas melalui aliran zat cair atau gas.',
  LOGAM: 'Bahan keras mengilap yang merupakan penghantar panas sangat baik.',
  CELSIUS: 'Satuan skala termometer umum di Indonesia dengan titik didih 100.',
  PARALEL: 'Susunan rangkaian listrik bercabang sehingga lampu menyala mandiri.',
  SAKELAR: 'Alat pemutus dan penyambung aliran arus listrik pada rangkaian.',
  SEKRING: 'Pengaman listrik yang memutus arus otomatis saat kelebihan beban.',
  VOLTASE: 'Beda potensial atau tegangan listrik yang diukur dengan satuan volt.',
  INDUKSI: 'Proses munculnya arus listrik akibat perubahan medan magnet.',
  SERI: 'Susunan rangkaian listrik berurutan tanpa cabang dalam satu jalur.',
  DINAMO: 'Alat pengubah energi gerak putaran menjadi energi listrik.',
  BATERAI: 'Sumber tegangan arus searah penyimpan energi kimia.',
  KUTUB: 'Dua ujung utama magnet bernama utara dan selatan.',
  ARUS: 'Aliran muatan elektron yang bergerak melalui penghantar listrik.',
  MERDEKA: 'Keadaan bangsa yang bebas berdiri sendiri tanpa penjajahan.',
  SOEKARNO: 'Presiden pertama RI sekaligus pembaca teks Proklamasi 1945.',
  BANGSA: 'Kesatuan masyarakat yang memiliki sejarah dan cita-cita bersama.',
  BENTENG: 'Bangunan pertahanan kuat pada masa perjuangan kemerdekaan.',
  GERILYA: 'Taktik perjuangan rakyat berpindah cepat di pedalaman melawan penjajah.',
  HATTA: 'Wakil Presiden pertama RI dan proklamator pendamping Bung Karno.',
  GARUDA: 'Burung lambang negara Indonesia yang mencengkeram pita Bhinneka.',
  SUMPAH: 'Ikrar persatuan 28 Oktober 1928 tentang satu tanah air dan bahasa.',
  PEMUDA: 'Kaum remaja dan dewasa awal pelopor kebangkitan dan persatuan Indonesia.',
  DAULAT: 'Kekuasaan tertinggi suatu negara yang diakui secara sah.',
};

const gameState = {
  selectedFase: 'fase-b',
  currentSetIdx: 0,
  playMode: 'kata', // 'kata' | 'clue'
  isPaused: false,
  isGameOver: false,
  isShuffled: false,
  winnerTeam: null,
  startedAt: 0,
  activeBoards: { red: null, blue: null },
  teams: {
    red: createEmptyTeamState(),
    blue: createEmptyTeamState(),
  },
};

function createEmptyTeamState() {
  return {
    foundWords: new Set(),
    selectedStart: null,
    lastTapAt: 0,
    streak: 0,
    bestStreak: 0,
    attempts: 0,
    wrongAttempts: 0,
  };
}

let activeAbortController = null;
const trackedTimeouts = new Set();
const activeDrags = new Map(); // pointerId -> { team, startR, startC, lastR, lastC, movedToOtherCell, previewCoords }
const cellMatrix = { red: [], blue: [] };
let meaningToastTimer = null;

function scheduleTimeout(fn, delayMs) {
  const id = setTimeout(() => {
    trackedTimeouts.delete(id);
    try {
      fn();
    } catch (_) {}
  }, delayMs);
  trackedTimeouts.add(id);
  return id;
}

function clearTrackedTimeouts() {
  for (const id of trackedTimeouts) {
    clearTimeout(id);
  }
  trackedTimeouts.clear();
  meaningToastTimer = null;
}

function getFaseSets(fase = gameState.selectedFase) {
  return WORD_SETS_BY_FASE[fase] || WORD_SETS_BY_FASE['fase-b'] || [];
}

function getCurrentSet() {
  const sets = getFaseSets(gameState.selectedFase);
  if (!sets.length) {
    return {
      topic: 'Paket 1: Kosakata SD',
      gridSize: 7,
      red: { words: [], grid: [], solutions: {} },
      blue: { words: [], grid: [], solutions: {} },
    };
  }
  const idx = ((gameState.currentSetIdx % sets.length) + sets.length) % sets.length;
  gameState.currentSetIdx = idx;
  return sets[idx];
}

function getThemeIcon(set, fase, idx) {
  if (set && typeof set.themeIcon === 'string' && set.themeIcon.trim()) {
    return set.themeIcon.trim();
  }
  const list = DEFAULT_THEME_ICONS[fase] || DEFAULT_THEME_ICONS['fase-b'];
  return list[idx % list.length] || '🔍';
}

function formatPaketOptionLabel(set, fase, idx) {
  const icon = getThemeIcon(set, fase, idx);
  const rawTopic = String(set?.topic || `Paket ${idx + 1}`).trim();
  const compactTopic = rawTopic.replace(/\s*\(Kelas[^)]*\)\s*$/i, '').trim();
  const hasPrefix = /^Paket\s+\d+\s*:/i.test(compactTopic);
  const finalTopic = hasPrefix ? compactTopic : `Paket ${idx + 1}: ${compactTopic}`;
  return `${icon} ${finalTopic}`;
}

function getWordClue(set, word) {
  const upper = String(word || '').toUpperCase().trim();
  if (set && set.clues && typeof set.clues === 'object') {
    const direct = set.clues[word] || set.clues[upper];
    if (typeof direct === 'string' && direct.trim()) {
      return direct.trim();
    }
  }
  if (FALLBACK_CLUES[upper]) {
    return FALLBACK_CLUES[upper];
  }
  const cleanTopic = String(set?.topic || 'Kurikulum SD')
    .replace(/^Paket\s+\d+\s*:\s*/i, '')
    .replace(/\s*\(Kelas[^)]*\)\s*$/i, '')
    .trim();
  return `Kosakata penting pada tema ${cleanTopic} sepanjang ${upper.length} huruf.`;
}

function formatLetterBlanks(word) {
  const len = String(word || '').length;
  const blanks = Array.from({ length: len }, () => '_').join(' ');
  return `${blanks} (${len})`;
}

function getWordColor(teamBoard, word) {
  const idx = teamBoard && Array.isArray(teamBoard.words) ? teamBoard.words.indexOf(word) : 0;
  const safeIdx = idx >= 0 ? idx : 0;
  return RAINBOW_PALETTE[safeIdx % RAINBOW_PALETTE.length];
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

function getLineCells(r1, c1, r2, c2) {
  const dr = r2 - r1;
  const dc = c2 - c1;
  if (dr === 0 && dc === 0) return [{ r: r1, c: c1 }];
  const isHoriz = dr === 0;
  const isVert = dc === 0;
  const isDiag = Math.abs(dr) === Math.abs(dc);
  if (!isHoriz && !isVert && !isDiag) return null;

  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  const stepR = Math.sign(dr);
  const stepC = Math.sign(dc);
  const cells = [];
  for (let i = 0; i <= steps; i++) {
    cells.push({ r: r1 + i * stepR, c: c1 + i * stepC });
  }
  return cells;
}

function isInsideRange(r, c, r1, c1, r2, c2) {
  const dr = r2 - r1;
  const dc = c2 - c1;
  if (dr === 0 && r === r1 && c >= Math.min(c1, c2) && c <= Math.max(c1, c2)) return true;
  if (dc === 0 && c === c1 && r >= Math.min(r1, r2) && r <= Math.max(r1, r2)) return true;
  if (Math.abs(dr) === Math.abs(dc) && dr !== 0) {
    const minR = Math.min(r1, r2);
    const maxR = Math.max(r1, r2);
    const minC = Math.min(c1, c2);
    const maxC = Math.max(c1, c2);
    if (r < minR || r > maxR || c < minC || c > maxC) return false;
    return (r - r1) * Math.sign(dc) === (c - c1) * Math.sign(dr);
  }
  return false;
}

function snapLineEnd(startR, startC, hoverR, hoverC, gridSize, allowDiagonal) {
  const dr = hoverR - startR;
  const dc = hoverC - startC;
  if (dr === 0 && dc === 0) return { r: startR, c: startC };

  if (!allowDiagonal) {
    if (Math.abs(dc) >= Math.abs(dr)) {
      return { r: startR, c: Math.max(0, Math.min(gridSize - 1, hoverC)) };
    }
    return { r: Math.max(0, Math.min(gridSize - 1, hoverR)), c: startC };
  }

  const angle = Math.atan2(dr, dc);
  const octant = Math.round(angle / (Math.PI / 4));
  const dirs = {
    0: [0, 1],
    1: [1, 1],
    2: [1, 0],
    3: [1, -1],
    4: [0, -1],
    '-4': [0, -1],
    '-3': [-1, -1],
    '-2': [-1, 0],
    '-1': [-1, 1],
  };
  const [stepR, stepC] = dirs[octant] || [0, 1];
  const dist = Math.max(Math.abs(dr), Math.abs(dc));
  let maxSteps = dist;
  if (stepR > 0) maxSteps = Math.min(maxSteps, gridSize - 1 - startR);
  if (stepR < 0) maxSteps = Math.min(maxSteps, startR);
  if (stepC > 0) maxSteps = Math.min(maxSteps, gridSize - 1 - startC);
  if (stepC < 0) maxSteps = Math.min(maxSteps, startC);
  return {
    r: startR + stepR * Math.max(0, maxSteps),
    c: startC + stepC * Math.max(0, maxSteps),
  };
}

function boardHasDiagonal(solutions) {
  if (!solutions || typeof solutions !== 'object') return false;
  return Object.values(solutions).some(
    (sol) => sol && sol.r1 !== sol.r2 && sol.c1 !== sol.c2 && Math.abs(sol.r2 - sol.r1) === Math.abs(sol.c2 - sol.c1)
  );
}

function cloneBankTeamBoard(currentSet, team) {
  const src = currentSet[team] || currentSet;
  const words = Array.isArray(src.words) ? [...src.words] : [];
  const grid = Array.isArray(src.grid) ? src.grid.map((row) => [...row]) : [];
  const solutions = {};
  if (src.solutions && typeof src.solutions === 'object') {
    for (const [w, sol] of Object.entries(src.solutions)) {
      if (sol) solutions[w] = { r1: sol.r1, c1: sol.c1, r2: sol.r2, c2: sol.c2 };
    }
  }
  const gridSize = currentSet.gridSize || grid.length || 8;
  return {
    words,
    grid,
    solutions,
    gridSize,
    hasDiagonal: boardHasDiagonal(solutions),
    isShuffled: false,
  };
}

/**
 * Pindai seluruh baris, kolom, dan diagonal (maju & mundur) untuk mendeteksi
 * kemunculan ganda tidak disengaja dari kata target pada papan acak.
 */
function findDuplicateWordOccurrences(grid, size, words, solutions) {
  const axes = [
    { dr: 0, dc: 1 },
    { dr: 1, dc: 0 },
    { dr: 1, dc: 1 },
    { dr: -1, dc: 1 },
  ];
  const duplicates = [];

  for (let wIdx = 0; wIdx < words.length; wIdx++) {
    const word = words[wIdx];
    const len = word.length;
    const rev = word.split('').reverse().join('');
    const sol = solutions[word];

    for (let aIdx = 0; aIdx < axes.length; aIdx++) {
      const { dr, dc } = axes[aIdx];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const endR = r + dr * (len - 1);
          const endC = c + dc * (len - 1);
          if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;

          let str = '';
          for (let k = 0; k < len; k++) {
            str += grid[r + dr * k][c + dc * k];
          }
          if (str !== word && str !== rev) continue;

          const isOfficial =
            sol &&
            ((sol.r1 === r && sol.c1 === c && sol.r2 === endR && sol.c2 === endC) ||
              (sol.r1 === endR && sol.c1 === endC && sol.r2 === r && sol.c2 === c));
          if (!isOfficial) {
            const cells = [];
            for (let k = 0; k < len; k++) {
              cells.push({ r: r + dr * k, c: c + dc * k });
            }
            duplicates.push({ word, cells });
          }
        }
      }
    }
  }
  return duplicates;
}

/**
 * Pengacak posisi grid runtime ramah ergonomis IFP 72":
 * - Menyebar kata secara merata di seluruh baris dengan prioritas Lower-70% (mudah dijangkau murid SD)
 * - Mendukung kata diagonal opsional pada Fase C (Kelas 5-6)
 * - Menolak kemunculan kata target ganda secara acak dan memverifikasi 100% solusi; jatuh aman ke grid bank jika gagal
 */
function buildShuffledTeamBoard(currentSet, team, fase) {
  const fallback = cloneBankTeamBoard(currentSet, team);
  const words = fallback.words;
  const size = fallback.gridSize;
  if (!words.length || size < 5) return fallback;

  const allowDiagonal = fase === 'fase-c';
  const directions = allowDiagonal
    ? [
        { dr: 0, dc: 1, kind: 'H' },
        { dr: 1, dc: 0, kind: 'V' },
        { dr: 1, dc: 1, kind: 'D' },
        { dr: -1, dc: 1, kind: 'D' },
      ]
    : [
        { dr: 0, dc: 1, kind: 'H' },
        { dr: 1, dc: 0, kind: 'V' },
      ];

  const lowerRowStart = Math.floor(size * 0.3);
  const orderedWords = [...words].sort((a, b) => b.length - a.length);

  for (let attempt = 0; attempt < 28; attempt++) {
    const grid = Array.from({ length: size }, () => Array(size).fill(''));
    const locked = Array.from({ length: size }, () => Array(size).fill(false));
    const solutions = {};
    const rowUsage = new Array(size).fill(0);
    const kindCount = { H: 0, V: 0, D: 0 };
    let placedAll = true;

    for (let wIdx = 0; wIdx < orderedWords.length; wIdx++) {
      const word = orderedWords[wIdx];
      const len = word.length;
      if (len > size) {
        placedAll = false;
        break;
      }

      const candidates = [];
      for (const dir of directions) {
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            const endR = r + dir.dr * (len - 1);
            const endC = c + dir.dc * (len - 1);
            if (endR < 0 || endR >= size || endC < 0 || endC >= size) continue;

            let fits = true;
            let intersections = 0;
            let lowerCells = 0;
            let freshRows = 0;

            for (let k = 0; k < len; k++) {
              const cr = r + dir.dr * k;
              const cc = c + dir.dc * k;
              const existing = grid[cr][cc];
              if (existing !== '' && existing !== word[k]) {
                fits = false;
                break;
              }
              if (existing === word[k]) intersections += 1;
              if (cr >= lowerRowStart) lowerCells += 1;
              if (rowUsage[cr] === 0) freshRows += 1;
            }

            if (!fits) continue;

            // Skor ergonomis: utamakan zona Lower-70% & keragaman baris serta arah
            let score = (lowerCells / len) * 34 + freshRows * 10 + intersections * 14;
            if (dir.kind === 'H' && kindCount.H === 0) score += 26;
            if (dir.kind === 'V' && kindCount.V === 0) score += 26;
            if (allowDiagonal && dir.kind === 'D' && kindCount.D === 0 && len <= size - 1) score += 28;
            if (allowDiagonal && dir.kind === 'D' && kindCount.D >= 2) score -= 18;
            if (r === 0 && dir.kind === 'H' && rowUsage[0] > 0) score -= 22;
            score += Math.random() * 14;

            candidates.push({ r, c, endR, endC, dir, score });
          }
        }
      }

      if (!candidates.length) {
        placedAll = false;
        break;
      }

      candidates.sort((a, b) => b.score - a.score);
      const topSlice = fisherYatesShuffle(candidates.slice(0, Math.min(6, candidates.length)));
      const pick = topSlice[0];

      for (let k = 0; k < len; k++) {
        const cr = pick.r + pick.dir.dr * k;
        const cc = pick.c + pick.dir.dc * k;
        grid[cr][cc] = word[k];
        locked[cr][cc] = true;
        rowUsage[cr] += 1;
      }
      solutions[word] = { r1: pick.r, c1: pick.c, r2: pick.endR, c2: pick.endC };
      kindCount[pick.dir.kind] += 1;
    }

    if (!placedAll || kindCount.H === 0 || kindCount.V === 0) continue;

    // Isi sel kosong dengan huruf acak Indonesia yang natural
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!grid[r][c]) {
          grid[r][c] = DISTRACTOR_POOL[Math.floor(Math.random() * DISTRACTOR_POOL.length)];
        }
      }
    }

    // Bebaskan papan dari kemunculan kata target ganda secara acak (putar ulang huruf pengisi yang memicu duplikat)
    let unfixableDuplicate = false;
    for (let pass = 0; pass < 24; pass++) {
      const dups = findDuplicateWordOccurrences(grid, size, words, solutions);
      if (dups.length === 0) break;

      for (const dup of dups) {
        const unlockedCells = dup.cells.filter((pos) => !locked[pos.r][pos.c]);
        if (!unlockedCells.length) {
          unfixableDuplicate = true;
          break;
        }
        const targetCell = unlockedCells[Math.floor(Math.random() * unlockedCells.length)];
        const prevChar = grid[targetCell.r][targetCell.c];
        let nextChar = prevChar;
        for (let tries = 0; tries < 10 && nextChar === prevChar; tries++) {
          nextChar = DISTRACTOR_POOL[Math.floor(Math.random() * DISTRACTOR_POOL.length)];
        }
        grid[targetCell.r][targetCell.c] = nextChar === prevChar ? 'Z' : nextChar;
      }
      if (unfixableDuplicate) break;
    }

    if (unfixableDuplicate || findDuplicateWordOccurrences(grid, size, words, solutions).length > 0) {
      continue;
    }

    // Verifikasi ketat bahwa setiap kata cocok 100% dengan koordinat solusinya
    let verified = true;
    for (const w of words) {
      const sol = solutions[w];
      const cells = sol ? getLineCells(sol.r1, sol.c1, sol.r2, sol.c2) : null;
      if (!cells || cells.map((p) => grid[p.r][p.c]).join('') !== w) {
        verified = false;
        break;
      }
    }

    if (verified) {
      return {
        words,
        grid,
        solutions,
        gridSize: size,
        hasDiagonal: kindCount.D > 0,
        isShuffled: true,
      };
    }
  }

  return fallback;
}

function getTeamBoard(team) {
  if (!gameState.activeBoards[team]) {
    gameState.activeBoards[team] = cloneBankTeamBoard(getCurrentSet(), team);
  }
  return gameState.activeBoards[team];
}

function prepareBoards(shuffled = false) {
  const currentSet = getCurrentSet();
  gameState.isShuffled = Boolean(shuffled);
  if (shuffled) {
    gameState.activeBoards.red = buildShuffledTeamBoard(currentSet, 'red', gameState.selectedFase);
    gameState.activeBoards.blue = buildShuffledTeamBoard(currentSet, 'blue', gameState.selectedFase);
  } else {
    gameState.activeBoards.red = cloneBankTeamBoard(currentSet, 'red');
    gameState.activeBoards.blue = cloneBankTeamBoard(currentSet, 'blue');
  }
}

function renderPaketOptionsHtml(fase, activeIdx) {
  const sets = getFaseSets(fase);
  return sets
    .map((set, idx) => {
      const label = formatPaketOptionLabel(set, fase, idx);
      const selectedAttr = idx === activeIdx ? ' selected' : '';
      return `<option value="${idx}"${selectedAttr}>${escapeHtml(label)}</option>`;
    })
    .join('');
}

export function renderWordSearch() {
  const currentSet = getCurrentSet();
  const sets = getFaseSets(gameState.selectedFase);
  const safeIdx = sets.length ? gameState.currentSetIdx % sets.length : 0;
  const icon = getThemeIcon(currentSet, gameState.selectedFase, safeIdx);
  const redLen = currentSet.red ? currentSet.red.words.length : (currentSet.words || []).length;
  const blueLen = currentSet.blue ? currentSet.blue.words.length : (currentSet.words || []).length;
  const isClueMode = gameState.playMode === 'clue';

  return `
    <div id="ws-stage-root" class="arcade-stage-day flex flex-col w-full h-full min-h-0 select-none overflow-hidden relative">

      <!-- TOP CONTROLS BAR (1-Baris Kompak untuk IFP 720p/768p+) -->
      <div class="shrink-0 bg-white/90 backdrop-blur-md px-2 py-1 border-b-2 border-sky-200 flex flex-wrap items-center justify-between gap-1 z-20 shadow-sm">
        <div class="flex items-center flex-wrap gap-1 min-w-0">
          <span class="arcade-pill bg-violet-100 text-violet-800 border-violet-200 font-black" style="padding: 0.2rem 0.55rem;">
            🔍 Cari Kata
          </span>

          <select
            id="ws-fase-select"
            aria-label="Pilih Fase Belajar"
            class="bg-sky-50 text-slate-800 text-xs px-2 py-1 rounded-xl border-2 border-sky-200 font-extrabold cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
          >
            <option value="fase-a"${gameState.selectedFase === 'fase-a' ? ' selected' : ''}>Fase A (Kls 1–2)</option>
            <option value="fase-b"${gameState.selectedFase === 'fase-b' ? ' selected' : ''}>Fase B (Kls 3–4)</option>
            <option value="fase-c"${gameState.selectedFase === 'fase-c' ? ' selected' : ''}>Fase C (Kls 5–6)</option>
          </select>

          <select
            id="ws-paket-select"
            aria-label="Pilih Paket Materi"
            class="bg-amber-50 text-slate-800 text-xs px-2 py-1 rounded-xl border-2 border-amber-200 font-extrabold cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
            style="max-width: 160px;"
          >
            ${renderPaketOptionsHtml(gameState.selectedFase, safeIdx)}
          </select>

          <span
            id="ws-topic-title"
            class="hidden items-center gap-1 px-2 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-extrabold truncate"
            style="max-width: 190px;"
          >
            ${escapeHtml(icon)} ${escapeHtml(currentSet.topic || '')}
          </span>
        </div>

        <!-- MODE TOGGLE + SCORE + ACTIONS -->
        <div class="flex items-center flex-wrap gap-1">
          <!-- 2 Play Modes: Mode Kata vs Tebak Petunjuk (HOTS) -->
          <div class="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200" role="group" aria-label="Mode Bermain Cari Kata">
            <button
              type="button"
              id="btn-ws-mode-kata"
              aria-pressed="${!isClueMode ? 'true' : 'false'}"
              class="px-2 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 ${!isClueMode ? 'bg-sky-500 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}"
              title="Mode Kata: Menampilkan daftar kata langsung (ideal pembaca awal Fase A)"
            >
              📖 Kata
            </button>
            <button
              type="button"
              id="btn-ws-mode-clue"
              aria-pressed="${isClueMode ? 'true' : 'false'}"
              class="px-2 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 ${isClueMode ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-600 hover:bg-white'}"
              title="Mode Tebak Petunjuk (HOTS): Murid menalar makna kata terlebih dahulu"
            >
              🧠 Petunjuk
            </button>
          </div>

          <div class="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-rose-50 border border-rose-200 text-xs font-black text-rose-700">
            <span>🔴</span>
            <span id="ws-red-count">0</span>/<span id="ws-red-total" class="ws-total-words">${redLen}</span>
          </div>

          <div class="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-blue-50 border border-blue-200 text-xs font-black text-blue-700">
            <span>🔵</span>
            <span id="ws-blue-count">0</span>/<span id="ws-blue-total" class="ws-total-words">${blueLen}</span>
          </div>

          <button
            type="button"
            id="btn-ws-shuffle"
            class="arcade-btn arcade-btn-sm arcade-btn-violet text-xs font-extrabold"
            style="min-height: 32px; padding: 0.15rem 0.45rem; gap: 0.25rem;"
            title="Acak posisi kata secara merata di papan (termasuk diagonal pada Fase C)"
          >
            🎲 <span class="hidden sm:inline">Acak Grid</span>
          </button>

          <button
            type="button"
            id="btn-ws-pause"
            class="arcade-btn arcade-btn-sm arcade-btn-amber text-xs font-extrabold"
            style="min-height: 32px; padding: 0.15rem 0.45rem; gap: 0.25rem;"
            title="Jeda permainan & buka Glosarium Kosakata Guru"
          >
            ⏸️ <span class="hidden sm:inline">Glosarium</span>
          </button>

          <button
            type="button"
            id="btn-ws-reset"
            class="arcade-btn arcade-btn-sm arcade-btn-white text-xs font-extrabold"
            style="min-height: 32px; padding: 0.15rem 0.45rem; gap: 0.25rem;"
            title="Ulangi paket ini dari awal"
          >
            🔄 <span class="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      <!-- MAIN SPLIT SCREEN: TWO WORD SEARCH GRIDS -->
      <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 overflow-hidden relative">
        <!-- TIM MERAH (KIRI) -->
        <section
          id="ws-red-zone"
          aria-label="Area Tim Merah"
          class="flex flex-col min-h-0 h-full p-1.5 sm:p-2 overflow-hidden relative border-b md:border-b-0 md:border-r border-sky-200"
          style="background: linear-gradient(180deg, rgba(254, 226, 226, 0.58) 0%, rgba(255, 253, 247, 0.65) 100%);"
        ></section>

        <!-- TIM BIRU (KANAN) -->
        <section
          id="ws-blue-zone"
          aria-label="Area Tim Biru"
          class="flex flex-col min-h-0 h-full p-1.5 sm:p-2 overflow-hidden relative"
          style="background: linear-gradient(180deg, rgba(224, 242, 254, 0.62) 0%, rgba(240, 253, 244, 0.65) 100%);"
        ></section>
      </div>

      <!-- MINI KARTU MAKNA KATA (NON-BLOCKING TOAST) -->
      <div
        id="ws-meaning-toast"
        class="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3 hidden"
        style="z-index: 35;"
        aria-live="polite"
      ></div>

      <!-- TEACHER PAUSE & GLOSSARY OVERLAY HOST -->
      <div id="ws-pause-overlay" class="hidden"></div>

      <!-- WINNER PODIUM MODAL -->
      <div
        id="ws-winner-modal"
        class="fixed inset-0 bg-slate-950/65 backdrop-blur-md z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto hidden"
        style="z-index: 120;"
        role="dialog"
        aria-modal="true"
        aria-label="Podium Juara Cari Kata"
      >
        <div id="ws-winner-podium-host" class="w-full max-w-3xl my-auto"></div>
      </div>

    </div>
  `;
}

function getCoveringFoundWords(team, r, c) {
  const board = getTeamBoard(team);
  const state = gameState.teams[team];
  const covered = [];
  for (let i = 0; i < board.words.length; i++) {
    const w = board.words[i];
    if (!state.foundWords.has(w)) continue;
    const sol = board.solutions[w];
    if (sol && isInsideRange(r, c, sol.r1, sol.c1, sol.r2, sol.c2)) {
      covered.push({ word: w, palette: RAINBOW_PALETTE[i % RAINBOW_PALETTE.length] });
    }
  }
  return covered;
}

function isCoordInActivePreview(team, r, c) {
  for (const drag of activeDrags.values()) {
    if (drag.team !== team || !drag.movedToOtherCell) continue;
    for (let i = 0; i < drag.previewCoords.length; i++) {
      if (drag.previewCoords[i].r === r && drag.previewCoords[i].c === c) return true;
    }
  }
  return false;
}

function getCellFontSizeStyle(gridSize) {
  return gridSize <= 7
    ? 'clamp(1.05rem, 2.75vh, 1.95rem)'
    : 'clamp(0.92rem, 2.3vh, 1.65rem)';
}

/**
 * Pembaruan bedah (surgical) pada 1 sel .ws-cell tanpa membongkar ulang 49/64 tombol DOM
 */
function applyCellVisual(team, r, c, extraAnim = '') {
  const row = cellMatrix[team] && cellMatrix[team][r];
  const cellBtn = row ? row[c] : null;
  if (!cellBtn) return;

  const board = getTeamBoard(team);
  const state = gameState.teams[team];
  const isRed = team === 'red';
  const isStart = Boolean(state.selectedStart && state.selectedStart.r === r && state.selectedStart.c === c);
  const inPreview = isCoordInActivePreview(team, r, c);
  const covered = getCoveringFoundWords(team, r, c);

  cellBtn.classList.remove('arcade-pop', 'arcade-wiggle');
  cellBtn.style.fontSize = getCellFontSizeStyle(board.gridSize);
  cellBtn.style.touchAction = 'none';

  if (inPreview) {
    const previewBg = isRed
      ? 'linear-gradient(180deg, #fecdd3 0%, #fb7185 100%)'
      : 'linear-gradient(180deg, #bae6fd 0%, #38bdf8 100%)';
    const previewEdge = isRed ? '#be123c' : '#0369a1';
    const previewRing = isRed ? '#f43f5e' : '#0284c7';
    cellBtn.style.background = previewBg;
    cellBtn.style.color = '#0f172a';
    cellBtn.style.borderColor = previewRing;
    cellBtn.style.boxShadow = `0 0 0 3px ${previewRing}, 0 3px 0 ${previewEdge}`;
    cellBtn.style.transform = 'scale(1.05)';
    cellBtn.setAttribute('aria-pressed', 'true');
    cellBtn.dataset.cellState = 'preview';
  } else if (isStart) {
    cellBtn.style.background = 'linear-gradient(180deg, #fef08a 0%, #facc15 100%)';
    cellBtn.style.color = '#0f172a';
    cellBtn.style.borderColor = '#d97706';
    cellBtn.style.boxShadow = '0 0 0 4px #fde047, 0 4px 0 #b45309, 0 6px 12px rgba(180,83,9,0.28)';
    cellBtn.style.transform = 'scale(1.06)';
    cellBtn.setAttribute('aria-pressed', 'true');
    cellBtn.dataset.cellState = 'selected';
  } else if (covered.length >= 2) {
    const p1 = covered[0].palette;
    const p2 = covered[covered.length - 1].palette;
    cellBtn.style.background = `linear-gradient(135deg, ${p1.bg} 49%, ${p2.bg} 51%)`;
    cellBtn.style.color = '#0f172a';
    cellBtn.style.borderColor = '#ffffff';
    cellBtn.style.boxShadow = `inset 0 0 0 2px rgba(255,255,255,0.75), 0 4px 0 ${p2.edge}`;
    cellBtn.style.transform = 'scale(1)';
    cellBtn.setAttribute('aria-pressed', 'true');
    cellBtn.dataset.cellState = 'found';
  } else if (covered.length === 1) {
    const p = covered[0].palette;
    cellBtn.style.background = `linear-gradient(180deg, ${p.bgTop} 0%, ${p.bg} 100%)`;
    cellBtn.style.color = p.ink;
    cellBtn.style.borderColor = p.border;
    cellBtn.style.boxShadow = `inset 0 2px 0 rgba(255,255,255,0.45), 0 4px 0 ${p.edge}`;
    cellBtn.style.transform = 'scale(1)';
    cellBtn.setAttribute('aria-pressed', 'true');
    cellBtn.dataset.cellState = 'found';
  } else {
    cellBtn.style.background = 'linear-gradient(180deg, #ffffff 0%, #fffdf7 100%)';
    cellBtn.style.color = '#0f172a';
    cellBtn.style.borderColor = isRed ? '#fecdd3' : '#bae6fd';
    cellBtn.style.boxShadow = isRed
      ? 'inset 0 2px 0 #ffffff, 0 4px 0 #fda4af, 0 5px 10px rgba(15,23,42,0.07)'
      : 'inset 0 2px 0 #ffffff, 0 4px 0 #7dd3fc, 0 5px 10px rgba(15,23,42,0.07)';
    cellBtn.style.transform = 'scale(1)';
    cellBtn.setAttribute('aria-pressed', 'false');
    cellBtn.dataset.cellState = 'idle';
  }

  if (extraAnim === 'pop') {
    void cellBtn.offsetWidth;
    cellBtn.classList.add('arcade-pop');
  } else if (extraAnim === 'wrong') {
    cellBtn.style.background = 'linear-gradient(180deg, #ffe4e6 0%, #fda4af 100%)';
    cellBtn.style.borderColor = '#e11d48';
    cellBtn.style.boxShadow = '0 0 0 3px #fb7185, 0 3px 0 #be123c';
    void cellBtn.offsetWidth;
    cellBtn.classList.add('arcade-wiggle');
  }
}

function renderWordPillInnerHtml(team, word, wordIdx, isFound) {
  const currentSet = getCurrentSet();
  const palette = RAINBOW_PALETTE[wordIdx % RAINBOW_PALETTE.length];
  const safeWord = escapeHtml(word);
  const safeClue = escapeHtml(getWordClue(currentSet, word));

  if (gameState.playMode === 'clue') {
    const blanks = escapeHtml(formatLetterBlanks(word));
    return `
      <div class="flex items-start justify-between gap-1.5 w-full">
        <div class="flex items-start gap-1.5 min-w-0">
          <span
            class="shrink-0 inline-flex items-center justify-center rounded-lg text-xs font-black"
            style="width: 20px; height: 20px; background: ${palette.bg}; color: ${palette.ink}; border: 1.5px solid ${palette.border};"
          >${isFound ? '✓' : wordIdx + 1}</span>
          <div class="min-w-0 leading-snug">
            <div class="text-xs font-bold text-slate-800">${safeClue}</div>
            <div class="mt-0.5 text-xs font-black tracking-wide" style="color: ${isFound ? palette.pillText : '#475569'};">
              ${isFound ? `✓ ${safeWord}` : blanks}
            </div>
          </div>
        </div>
        <button
          type="button"
          class="ws-speak-clue-btn shrink-0 inline-flex items-center justify-center rounded-full bg-sky-100 text-sky-800 border border-sky-200 hover:bg-sky-200 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
          style="width: 26px; height: 26px; font-size: 12px;"
          data-ws-speak="${safeClue}"
          aria-label="Bacakan petunjuk nomor ${wordIdx + 1}"
          title="Bacakan petunjuk"
        >🔊</button>
      </div>
    `;
  }

  return `
    <span
      class="inline-block rounded-full shrink-0"
      style="width: 10px; height: 10px; background: ${palette.bg}; border: 1.5px solid ${palette.edge};"
      aria-hidden="true"
    ></span>
    <span class="${isFound ? 'line-through' : ''}">${isFound ? '✓ ' : ''}${safeWord}</span>
  `;
}

function updateWordPillVisual(team, word) {
  const container = document.getElementById(`ws-${team}-zone`);
  if (!container) return;
  const board = getTeamBoard(team);
  const wordIdx = board.words.indexOf(word);
  if (wordIdx < 0) return;

  const pillEl = container.querySelector(`[data-ws-word-idx="${wordIdx}"]`);
  if (!pillEl) return;

  const isFound = gameState.teams[team].foundWords.has(word);
  const palette = RAINBOW_PALETTE[wordIdx % RAINBOW_PALETTE.length];

  if (gameState.playMode === 'clue') {
    pillEl.style.background = isFound ? palette.pillBg : '#ffffff';
    pillEl.style.borderColor = isFound ? palette.border : '#e2e8f0';
  } else {
    pillEl.style.background = isFound ? palette.pillBg : '#ffffff';
    pillEl.style.borderColor = isFound ? palette.border : (team === 'red' ? '#fecdd3' : '#bfdbfe');
    pillEl.style.color = isFound ? palette.pillText : '#1e293b';
    pillEl.style.boxShadow = isFound ? `0 2px 0 ${palette.pillBorder}` : '0 2px 0 #e2e8f0';
  }

  pillEl.innerHTML = renderWordPillInnerHtml(team, word, wordIdx, isFound);
  if (isFound) {
    pillEl.classList.remove('arcade-pop');
    void pillEl.offsetWidth;
    pillEl.classList.add('arcade-pop');
  }
}

function buildSideStructure(team) {
  const container = document.getElementById(`ws-${team}-zone`);
  if (!container) return;

  const board = getTeamBoard(team);
  const state = gameState.teams[team];
  const isRed = team === 'red';
  const gridSize = board.gridSize || 8;
  const gridColsClass = gridSize === 7 ? 'grid-cols-7' : 'grid-cols-8';
  const gridRowsClass = gridSize === 7 ? 'grid-rows-7' : 'grid-rows-8';
  const isClueMode = gameState.playMode === 'clue';
  const hintText = board.hasDiagonal
    ? 'Seret/sentuh awal→akhir (Mendatar, Menurun, ↗️ Diagonal)'
    : 'Seret jari atau sentuh huruf awal → akhir';

  const wordTrayHtml = isClueMode
    ? `
      <div
        class="shrink-0 flex flex-col gap-1 mb-1 bg-white/90 p-1.5 rounded-2xl border-2 ${isRed ? 'border-rose-200' : 'border-blue-200'} shadow-sm max-h-20 overflow-y-auto"
        style="max-height: clamp(72px, 11.5vh, 108px);"
        aria-label="Daftar Petunjuk HOTS ${isRed ? 'Tim Merah' : 'Tim Biru'}"
      >
        ${board.words
          .map((w, idx) => {
            const isFound = state.foundWords.has(w);
            const palette = RAINBOW_PALETTE[idx % RAINBOW_PALETTE.length];
            return `
              <div
                data-ws-word-idx="${idx}"
                class="px-2 py-1 rounded-xl border-2 transition-all"
                style="background: ${isFound ? palette.pillBg : '#ffffff'}; border-color: ${isFound ? palette.border : '#e2e8f0'};"
              >
                ${renderWordPillInnerHtml(team, w, idx, isFound)}
              </div>
            `;
          })
          .join('')}
      </div>
    `
    : `
      <div
        class="shrink-0 flex flex-wrap items-center gap-1.5 mb-1 bg-white/90 p-1.5 rounded-2xl border-2 ${isRed ? 'border-rose-200' : 'border-blue-200'} shadow-sm"
        aria-label="Daftar Kata ${isRed ? 'Tim Merah' : 'Tim Biru'}"
      >
        ${board.words
          .map((w, idx) => {
            const isFound = state.foundWords.has(w);
            const palette = RAINBOW_PALETTE[idx % RAINBOW_PALETTE.length];
            return `
              <span
                data-ws-word-idx="${idx}"
                class="arcade-display inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border-2 text-xs sm:text-sm font-black transition-all"
                style="background: ${isFound ? palette.pillBg : '#ffffff'}; border-color: ${isFound ? palette.border : (isRed ? '#fecdd3' : '#bfdbfe')}; color: ${isFound ? palette.pillText : '#1e293b'}; box-shadow: 0 2px 0 ${isFound ? palette.pillBorder : '#e2e8f0'};"
              >
                ${renderWordPillInnerHtml(team, w, idx, isFound)}
              </span>
            `;
          })
          .join('')}
      </div>
    `;

  container.innerHTML = `
    <!-- Team Header -->
    <div class="shrink-0 flex items-center justify-between gap-2 mb-1">
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="arcade-pill ${isRed ? 'bg-rose-600 text-white border-rose-300' : 'bg-blue-600 text-white border-blue-300'} font-black uppercase tracking-wider shrink-0">
          ${isRed ? '🔴 Tim Merah' : '🔵 Tim Biru'}
        </span>
        <span
          id="ws-${team}-streak"
          class="arcade-pill bg-amber-100 text-amber-900 border-amber-300 font-black hidden"
        >🔥 ×2</span>
        ${board.hasDiagonal ? '<span class="arcade-pill bg-violet-100 text-violet-800 border-violet-200 font-extrabold hidden sm:inline-flex">↗️ Diagonal</span>' : ''}
      </div>
      <span class="text-xs font-bold text-slate-600 truncate">${escapeHtml(hintText)}</span>
    </div>

    <!-- Word / Clue Tray -->
    <div class="ws-word-tray shrink-0">${wordTrayHtml}</div>

    <!-- Responsive Square Grid Wrapper (anti-clipping 720p/768p+) -->
    <div class="ws-grid-wrap flex-1 min-h-0 w-full flex items-center justify-center p-1 overflow-hidden">
      <div
        class="ws-grid grid ${gridColsClass} ${gridRowsClass} gap-1 p-1.5 sm:p-2 rounded-3xl border-2 ${isRed ? 'border-rose-300' : 'border-blue-300'} shadow-lg aspect-square"
        data-team="${team}"
        role="grid"
        aria-label="Papan Cari Kata ${isRed ? 'Tim Merah' : 'Tim Biru'}"
        style="width: min(100%, ${isClueMode ? '48vh' : '54vh'}, 490px); height: min(100%, ${isClueMode ? '48vh' : '54vh'}, 490px); background: ${isRed ? 'rgba(255, 241, 242, 0.92)' : 'rgba(240, 249, 255, 0.92)'}; touch-action: none;"
      >
        ${board.grid
          .map((row, r) =>
            row
              .map((char, c) => {
                const safeChar = escapeHtml(char);
                return `
                  <button
                    type="button"
                    tabindex="0"
                    data-team="${team}"
                    data-r="${r}"
                    data-c="${c}"
                    data-pointerdown-only="true"
                    aria-label="Baris ${r + 1} Kolom ${c + 1} huruf ${safeChar}"
                    aria-pressed="false"
                    class="ws-cell ws-cell-${team} arcade-display w-full h-full min-w-0 min-h-0 leading-none rounded-xl border-2 font-black flex items-center justify-center cursor-pointer select-none transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
                    style="touch-action: none; font-size: ${getCellFontSizeStyle(gridSize)};"
                  >${safeChar}</button>
                `;
              })
              .join('')
          )
          .join('')}
      </div>
    </div>
  `;

  // Cache 2D cell references for O(1) surgical DOM updates
  cellMatrix[team] = Array.from({ length: gridSize }, () => Array(gridSize).fill(null));
  container.querySelectorAll(`.ws-cell-${team}`).forEach((btn) => {
    const r = parseInt(btn.getAttribute('data-r'), 10);
    const c = parseInt(btn.getAttribute('data-c'), 10);
    if (cellMatrix[team][r]) {
      cellMatrix[team][r][c] = btn;
      applyCellVisual(team, r, c);
    }
  });

  bindSideInteractions(team, container);
}

function fitGridSquares() {
  if (typeof document === 'undefined') return;
  const wraps = document.querySelectorAll('#ws-stage-root .ws-grid-wrap');
  wraps.forEach((wrap) => {
    const grid = wrap.querySelector('.ws-grid');
    if (!grid) return;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w > 120 && h > 160) {
      const side = Math.max(210, Math.min(Math.floor(w - 8), Math.floor(h - 8), 540));
      grid.style.width = `${side}px`;
      grid.style.height = `${side}px`;
    }
  });
}

function bindSideInteractions(team, container) {
  const signal = activeAbortController ? activeAbortController.signal : undefined;
  const gridEl = container.querySelector('.ws-grid');
  const trayEl = container.querySelector('.ws-word-tray');

  // Delegated speaker buttons inside Mode Petunjuk clue cards (bound to replaced tray node -> zero duplicate listeners)
  if (trayEl) {
    trayEl.addEventListener(
      'click',
      (e) => {
        const speakBtn = e.target && e.target.closest ? e.target.closest('[data-ws-speak]') : null;
        if (!speakBtn) return;
        e.preventDefault();
        e.stopPropagation();
        const text = speakBtn.getAttribute('data-ws-speak') || '';
        if (text && typeof sfx.speakId === 'function') {
          sfx.speakId(text, { force: true });
        }
      },
      { signal }
    );
  }

  if (!gridEl) return;

  // Pointerdown on grid cells (supports multi-touch per pointerId, tap start->end, and keyboard bridge)
  gridEl.addEventListener(
    'pointerdown',
    (e) => {
      const cellBtn = e.target && e.target.closest ? e.target.closest(`.ws-cell-${team}`) : null;
      if (!cellBtn) return;
      e.preventDefault();
      if (gameState.isPaused || gameState.isGameOver) return;

      const r = parseInt(cellBtn.getAttribute('data-r'), 10);
      const c = parseInt(cellBtn.getAttribute('data-c'), 10);
      if (Number.isNaN(r) || Number.isNaN(c)) return;

      handleCellPointerDown(team, r, c, e);
    },
    { signal }
  );

  // Keyboard arrow navigation + Escape deselect + standalone Enter/Space fallback
  gridEl.addEventListener(
    'keydown',
    (e) => {
      const cellBtn = e.target && e.target.closest ? e.target.closest(`.ws-cell-${team}`) : null;
      if (!cellBtn) return;
      if (gameState.isPaused || gameState.isGameOver) return;

      const r = parseInt(cellBtn.getAttribute('data-r'), 10);
      const c = parseInt(cellBtn.getAttribute('data-c'), 10);
      const size = getTeamBoard(team).gridSize;

      if (e.key === 'Escape') {
        const prev = gameState.teams[team].selectedStart;
        if (prev) {
          e.preventDefault();
          gameState.teams[team].selectedStart = null;
          applyCellVisual(team, prev.r, prev.c);
          sfx.playClick();
        }
        return;
      }

      let nextR = r;
      let nextC = c;
      if (e.key === 'ArrowUp') nextR = Math.max(0, r - 1);
      else if (e.key === 'ArrowDown') nextR = Math.min(size - 1, r + 1);
      else if (e.key === 'ArrowLeft') nextC = Math.max(0, c - 1);
      else if (e.key === 'ArrowRight') nextC = Math.min(size - 1, c + 1);
      else if (e.key === 'Enter' || e.key === ' ') {
        // Jika berjalan di luar shell games.js (mis. pengujian unit standalone), jalankan pointerdown langsung
        const hasGamesBridge = Boolean(document.getElementById('game-active-container')?.dataset?.kbdDelegateAttached);
        if (!hasGamesBridge) {
          e.preventDefault();
          handleCellPointerDown(team, r, c, { pointerType: 'keyboard', pointerId: null });
        }
        return;
      } else {
        return;
      }

      if (nextR !== r || nextC !== c) {
        e.preventDefault();
        const nextBtn = cellMatrix[team]?.[nextR]?.[nextC];
        if (nextBtn && typeof nextBtn.focus === 'function') {
          nextBtn.focus();
        }
      }
    },
    { signal }
  );
}

function resolveCellFromPointerEvent(e, team) {
  let targetEl = null;
  if (
    typeof document !== 'undefined' &&
    typeof document.elementFromPoint === 'function' &&
    Number.isFinite(e.clientX) &&
    Number.isFinite(e.clientY) &&
    (e.clientX !== 0 || e.clientY !== 0)
  ) {
    try {
      targetEl = document.elementFromPoint(e.clientX, e.clientY);
    } catch (_) {}
  }
  if (!targetEl || !(targetEl.closest && targetEl.closest(`.ws-cell-${team}`))) {
    targetEl = e.target;
  }
  const cellBtn = targetEl && targetEl.closest ? targetEl.closest(`.ws-cell-${team}`) : null;
  if (!cellBtn) return null;
  const r = parseInt(cellBtn.getAttribute('data-r'), 10);
  const c = parseInt(cellBtn.getAttribute('data-c'), 10);
  if (Number.isNaN(r) || Number.isNaN(c)) return null;
  return { r, c };
}

function handleGlobalPointerMove(e) {
  if (gameState.isPaused || gameState.isGameOver) return;
  const pid = e.pointerId ?? 1;
  const drag = activeDrags.get(pid);
  if (!drag) return;

  const hovered = resolveCellFromPointerEvent(e, drag.team);
  if (!hovered) return;

  const board = getTeamBoard(drag.team);
  const allowDiag = board.hasDiagonal || gameState.selectedFase === 'fase-c';
  const snapped = snapLineEnd(drag.startR, drag.startC, hovered.r, hovered.c, board.gridSize, allowDiag);

  if (snapped.r === drag.lastR && snapped.c === drag.lastC) return;

  const prevCoords = drag.previewCoords;
  drag.lastR = snapped.r;
  drag.lastC = snapped.c;
  if (snapped.r !== drag.startR || snapped.c !== drag.startC) {
    drag.movedToOtherCell = true;
  }
  drag.previewCoords = getLineCells(drag.startR, drag.startC, snapped.r, snapped.c) || [{ r: drag.startR, c: drag.startC }];

  // Surgical diff refresh on only previously and newly previewed cells
  const touched = new Set();
  for (const p of prevCoords) touched.add(`${p.r},${p.c}`);
  for (const p of drag.previewCoords) touched.add(`${p.r},${p.c}`);
  for (const key of touched) {
    const [rr, cc] = key.split(',').map(Number);
    applyCellVisual(drag.team, rr, cc);
  }
}

function handleGlobalPointerUpOrCancel(e, isCancel) {
  const pid = e.pointerId ?? 1;
  const drag = activeDrags.get(pid);
  if (!drag) return;

  activeDrags.delete(pid);
  const { team, startR, startC, lastR, lastC, movedToOtherCell, previewCoords } = drag;

  if (!movedToOtherCell || isCancel || gameState.isPaused || gameState.isGameOver) {
    // Jika tidak diseret ke sel lain, biarkan selectedStart tetap aktif untuk pola Tap Awal -> Tap Akhir
    for (const p of previewCoords) {
      applyCellVisual(team, p.r, p.c);
    }
    return;
  }

  // Selesaikan gesture Drag-Swipe (jika kembali ke sel awal -> batal lembut tanpa playWrong)
  gameState.teams[team].selectedStart = null;
  for (const p of previewCoords) {
    applyCellVisual(team, p.r, p.c);
  }
  if (startR === lastR && startC === lastC) {
    sfx.playClick();
    return;
  }
  evaluateSelection(team, { r: startR, c: startC }, { r: lastR, c: lastC });
}

function handleCellPointerDown(team, r, c, e) {
  const state = gameState.teams[team];
  const now = Date.now();

  // 140ms per-team anti-double-tap debounce (independen antara Tim Merah & Tim Biru)
  if (now - state.lastTapAt < TAP_DEBOUNCE_MS) {
    return;
  }
  state.lastTapAt = now;

  // Kasus 1: Belum ada huruf awal -> pilih sel ini & mulai pelacakan drag-swipe
  if (!state.selectedStart) {
    state.selectedStart = { r, c };
    sfx.playClick();
    applyCellVisual(team, r, c);

    if (e && e.pointerType !== 'keyboard') {
      const pid = e.pointerId ?? 1;
      activeDrags.set(pid, {
        team,
        startR: r,
        startC: c,
        lastR: r,
        lastC: c,
        movedToOtherCell: false,
        previewCoords: [{ r, c }],
      });
    }
    return;
  }

  const start = state.selectedStart;

  // Kasus 2: Menyentuh sel awal yang SAMA untuk kedua kali -> batal pilih dengan lembut (tanpa playWrong!)
  if (start.r === r && start.c === c) {
    state.selectedStart = null;
    sfx.playClick();
    applyCellVisual(team, r, c);
    return;
  }

  // Kasus 3: Menyentuh huruf akhir -> evaluasi kata
  state.selectedStart = null;
  applyCellVisual(team, start.r, start.c);
  evaluateSelection(team, start, { r, c });
}

function evaluateSelection(team, start, end) {
  if (gameState.isPaused || gameState.isGameOver) return;

  const board = getTeamBoard(team);
  const state = gameState.teams[team];
  state.attempts += 1;

  let matchedWord = null;
  let matchedSol = null;

  for (let i = 0; i < board.words.length; i++) {
    const w = board.words[i];
    if (state.foundWords.has(w)) continue;
    const sol = board.solutions[w];
    if (!sol) continue;

    const matchForward = sol.r1 === start.r && sol.c1 === start.c && sol.r2 === end.r && sol.c2 === end.c;
    const matchReverse = sol.r1 === end.r && sol.c1 === end.c && sol.r2 === start.r && sol.c2 === start.c;
    if (matchForward || matchReverse) {
      matchedWord = w;
      matchedSol = sol;
      break;
    }
  }

  // Terima juga pilihan garis lurus mana pun yang rangkaian huruf maju/mundurnya cocok dengan kata target belum ditemukan
  if (!matchedWord) {
    const selCells = getLineCells(start.r, start.c, end.r, end.c);
    if (selCells && selCells.length >= 2) {
      const extracted = selCells.map((p) => board.grid[p.r]?.[p.c] || '').join('');
      const reversed = extracted.split('').reverse().join('');
      for (let i = 0; i < board.words.length; i++) {
        const w = board.words[i];
        if (state.foundWords.has(w)) continue;
        if (extracted === w || reversed === w) {
          matchedWord = w;
          matchedSol = { r1: start.r, c1: start.c, r2: end.r, c2: end.c };
          board.solutions[w] = matchedSol;
          break;
        }
      }
    }
  }

  if (matchedWord && matchedSol) {
    state.foundWords.add(matchedWord);
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;

    if (state.streak >= 2) {
      sfx.playCombo(state.streak);
    } else {
      sfx.playPop();
    }

    // Pembaruan bedah sel kata ditemukan + animasi pop
    const lineCells = getLineCells(matchedSol.r1, matchedSol.c1, matchedSol.r2, matchedSol.c2) || [];
    for (const pos of lineCells) {
      applyCellVisual(team, pos.r, pos.c, 'pop');
    }

    updateWordPillVisual(team, matchedWord);
    updateScoreUI();

    // Partikel burst & skor melayang dari sel tengah kata
    const midPos = lineCells[Math.floor(lineCells.length / 2)] || start;
    const midBtn = cellMatrix[team]?.[midPos.r]?.[midPos.c];
    const stageEl = document.getElementById('ws-stage-root') || document.body;
    const palette = getWordColor(board, matchedWord);

    spawnBurst(midBtn, {
      kind: 'stars',
      count: 14,
      colors: [palette.bg, '#facc15', '#ffffff', palette.bgTop],
      container: stageEl,
    });
    spawnFloatText(midBtn, state.streak >= 2 ? `+1 ⭐ KOMBO ×${state.streak}` : '+1 ⭐', {
      tone: state.streak >= 2 ? 'combo' : 'good',
      container: stageEl,
    });

    // Mode Kata: ucapkan kata ditemukan melalui Web Speech API (mengikuti pengaturan Baca Soal)
    if (gameState.playMode === 'kata' && typeof sfx.speakId === 'function') {
      sfx.speakId(matchedWord);
    }

    showMeaningToast(team, matchedWord, palette);

    if (state.foundWords.size >= board.words.length) {
      endGame(team);
    }
  } else {
    state.streak = 0;
    state.wrongAttempts += 1;
    sfx.playWrong();
    updateScoreUI();

    const flashCells = getLineCells(start.r, start.c, end.r, end.c) || [start, end];
    for (const pos of flashCells) {
      applyCellVisual(team, pos.r, pos.c, 'wrong');
    }
    scheduleTimeout(() => {
      for (const pos of flashCells) {
        applyCellVisual(team, pos.r, pos.c);
      }
    }, WRONG_FLASH_MS);
  }
}

function showMeaningToast(team, word, palette) {
  const host = document.getElementById('ws-meaning-toast');
  if (!host) return;

  if (meaningToastTimer) {
    clearTimeout(meaningToastTimer);
    trackedTimeouts.delete(meaningToastTimer);
    meaningToastTimer = null;
  }

  const currentSet = getCurrentSet();
  const meaning = getWordClue(currentSet, word);
  const isRed = team === 'red';
  const safeWord = escapeHtml(word);
  const safeMeaning = escapeHtml(meaning);
  const speakPayload = escapeHtml(`${word}. ${meaning}`);

  host.innerHTML = `
    <div
      class="pointer-events-auto arcade-card arcade-pop bg-white/95 border-2 px-3.5 py-2 shadow-xl flex items-center gap-2.5"
      style="max-width: 620px; border-color: ${palette.border};"
    >
      <span
        class="arcade-pill shrink-0 font-black uppercase"
        style="background: ${palette.bg}; color: ${palette.ink}; border-color: ${palette.edge};"
      >${isRed ? '🔴' : '🔵'} ${safeWord}</span>
      <p class="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
        ${safeMeaning}
      </p>
      <button
        type="button"
        class="ws-toast-speak shrink-0 inline-flex items-center justify-center rounded-full bg-sky-100 text-sky-800 border border-sky-200 hover:bg-sky-200 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400"
        style="width: 30px; height: 30px; font-size: 13px;"
        data-ws-toast-speak="${speakPayload}"
        aria-label="Bacakan arti kata ${safeWord}"
        title="Bacakan arti kata"
      >🔊</button>
    </div>
  `;
  host.classList.remove('hidden');

  const speakBtn = host.querySelector('.ws-toast-speak');
  if (speakBtn) {
    speakBtn.addEventListener(
      'click',
      (ev) => {
        ev.preventDefault();
        if (typeof sfx.speakId === 'function') {
          sfx.speakId(speakBtn.getAttribute('data-ws-toast-speak') || '', { force: true });
        }
      },
      { signal: activeAbortController ? activeAbortController.signal : undefined }
    );
  }

  meaningToastTimer = scheduleTimeout(() => {
    host.classList.add('hidden');
    host.innerHTML = '';
    meaningToastTimer = null;
  }, MEANING_TOAST_DURATION_MS);
}

function updateScoreUI() {
  const redCount = document.getElementById('ws-red-count');
  const blueCount = document.getElementById('ws-blue-count');
  if (redCount) redCount.textContent = String(gameState.teams.red.foundWords.size);
  if (blueCount) blueCount.textContent = String(gameState.teams.blue.foundWords.size);

  (['red', 'blue']).forEach((team) => {
    const streakEl = document.getElementById(`ws-${team}-streak`);
    if (!streakEl) return;
    const streak = gameState.teams[team].streak;
    if (streak >= 2) {
      streakEl.textContent = `🔥 KOMBO ×${streak}`;
      streakEl.classList.remove('hidden');
    } else {
      streakEl.classList.add('hidden');
    }
  });
}

function openTeacherGlossaryModal() {
  if (gameState.isGameOver) return;
  gameState.isPaused = true;
  activeDrags.clear();
  sfx.playClick();

  const host = document.getElementById('ws-pause-overlay');
  if (!host) return;

  const currentSet = getCurrentSet();
  const redBoard = getTeamBoard('red');
  const blueBoard = getTeamBoard('blue');
  const icon = getThemeIcon(currentSet, gameState.selectedFase, gameState.currentSetIdx);
  const faseLabel = FASE_LABELS[gameState.selectedFase] || gameState.selectedFase.toUpperCase();

  host.innerHTML = renderTeacherDiscussModal({
    id: 'ws-glossary-dialog',
    title: `${icon} Glosarium & Diskusi Kosakata`,
    badge: `Mode Jeda Guru • ${faseLabel}`,
    question: `${currentSet.topic || 'Cari Kata Raksasa'} (${gameState.playMode === 'clue' ? 'Mode Tebak Petunjuk HOTS' : 'Mode Kata'})`,
    tip: 'Ajak murid menyebutkan makna dan contoh kalimat sederhana dari kosakata yang telah ditemukan.',
    speakText: `Mode diskusi guru untuk materi ${currentSet.topic || 'Cari Kata Raksasa'}. Mari bahas arti kosakata bersama murid.`,
    resumeId: 'btn-ws-resume',
    resumeLabel: '▶ Lanjutkan Permainan',
  });

  // Sisipkan daftar glosarium lengkap kedua tim ke dalam modal sebelum tombol Lanjutkan
  const card = host.querySelector('.arcade-card');
  const resumeBtn = host.querySelector('#btn-ws-resume');
  if (card && resumeBtn && resumeBtn.parentElement) {
    const renderTeamGlossary = (team, label, board, badgeCls) => {
      const foundSet = gameState.teams[team].foundWords;
      const rows = board.words
        .map((w, idx) => {
          const p = RAINBOW_PALETTE[idx % RAINBOW_PALETTE.length];
          const isFound = foundSet.has(w);
          const def = getWordClue(currentSet, w);
          const safeW = escapeHtml(w);
          const safeDef = escapeHtml(def);
          const say = escapeHtml(`${w}. ${def}`);
          return `
            <li class="flex items-start justify-between gap-2 p-2 rounded-xl border bg-white" style="border-color: ${isFound ? p.border : '#e2e8f0'};">
              <div class="min-w-0">
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-black"
                  style="background: ${p.pillBg}; color: ${p.pillText}; border: 1px solid ${p.pillBorder};"
                >${isFound ? '✓ ' : ''}${safeW}</span>
                <p class="text-xs font-semibold text-slate-700 mt-1 leading-snug">${safeDef}</p>
              </div>
              <button
                type="button"
                class="shrink-0 inline-flex items-center justify-center rounded-full bg-sky-100 text-sky-800 border border-sky-200 hover:bg-sky-200 cursor-pointer"
                style="width: 28px; height: 28px; font-size: 12px;"
                data-arcade-speak="${say}"
                aria-label="Bacakan definisi ${safeW}"
                title="Bacakan definisi"
              >🔊</button>
            </li>
          `;
        })
        .join('');

      return `
        <div class="rounded-2xl bg-slate-50 border border-slate-200 p-2.5">
          <div class="text-xs font-black uppercase tracking-wider mb-2 ${badgeCls}">${label} (${foundSet.size}/${board.words.length})</div>
          <ul class="space-y-1.5">${rows}</ul>
        </div>
      `;
    };

    const glossarySection = document.createElement('div');
    glossarySection.className = 'grid grid-cols-1 md:grid-cols-2 gap-2.5 mb-3 text-left';
    glossarySection.style.maxHeight = '36vh';
    glossarySection.style.overflowY = 'auto';
    glossarySection.innerHTML =
      renderTeamGlossary('red', '🔴 Kosakata Tim Merah', redBoard, 'text-rose-700') +
      renderTeamGlossary('blue', '🔵 Kosakata Tim Biru', blueBoard, 'text-blue-700');

    card.insertBefore(glossarySection, resumeBtn.parentElement);
  }

  host.classList.remove('hidden');

  const signal = activeAbortController ? activeAbortController.signal : undefined;
  host.querySelectorAll('[data-arcade-speak]').forEach((btn) => {
    btn.addEventListener(
      'click',
      (ev) => {
        ev.preventDefault();
        const phrase = btn.getAttribute('data-arcade-speak') || '';
        if (phrase && typeof sfx.speakId === 'function') {
          sfx.speakId(phrase, { force: true });
        }
      },
      { signal }
    );
  });

  if (resumeBtn) {
    resumeBtn.addEventListener(
      'click',
      () => {
        closeTeacherGlossaryModal();
      },
      { signal }
    );
  }
}

function closeTeacherGlossaryModal() {
  gameState.isPaused = false;
  if (sfx && typeof sfx.stopSpeech === 'function') {
    sfx.stopSpeech();
  }
  sfx.playClick();
  const host = document.getElementById('ws-pause-overlay');
  if (host) {
    host.classList.add('hidden');
    host.innerHTML = '';
  }
}

function copyTextSafely(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(text).catch(() => fallbackExecCommandCopy(text));
  }
  return Promise.resolve(fallbackExecCommandCopy(text));
}

function fallbackExecCommandCopy(text) {
  if (typeof document === 'undefined' || !document.body) return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}

function buildLiveSummaryText() {
  const currentSet = getCurrentSet();
  const redBoard = getTeamBoard('red');
  const blueBoard = getTeamBoard('blue');
  const redFound = gameState.teams.red.foundWords.size;
  const blueFound = gameState.teams.blue.foundWords.size;
  const winner =
    gameState.winnerTeam === 'red'
      ? 'Tim Merah'
      : gameState.winnerTeam === 'blue'
        ? 'Tim Biru'
        : redFound >= blueFound
          ? 'Tim Merah'
          : 'Tim Biru';
  const durationSec = gameState.startedAt ? Math.max(1, Math.round((Date.now() - gameState.startedAt) / 1000)) : 0;
  const modeLabel = gameState.playMode === 'clue' ? 'Tebak Petunjuk (HOTS)' : 'Mode Kata';
  const kkgName = (typeof window !== 'undefined' && window.state?.settings?.nama_kkg) || 'Portal KKG';

  return [
    `🏆 Rekap Cari Kata Raksasa (${kkgName})`,
    `Juara: ${winner}`,
    `Jenjang: ${FASE_LABELS[gameState.selectedFase] || gameState.selectedFase.toUpperCase()}`,
    `Materi: ${currentSet.topic || '-'}`,
    `Mode: ${modeLabel}${gameState.isShuffled ? ' (Grid Acak)' : ''}`,
    `Skor: Tim Merah ${redFound}/${redBoard.words.length} (Kombo terbaik ×${gameState.teams.red.bestStreak}) | Tim Biru ${blueFound}/${blueBoard.words.length} (Kombo terbaik ×${gameState.teams.blue.bestStreak})`,
    durationSec > 0 ? `Durasi: ${durationSec} detik` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function endGame(winnerTeam) {
  if (gameState.isGameOver) return;
  gameState.isGameOver = true;
  gameState.winnerTeam = winnerTeam;
  activeDrags.clear();

  sfx.playVictory();
  if (typeof sfx.playCrowdCheer === 'function') sfx.playCrowdCheer();
  launchConfetti();

  const currentSet = getCurrentSet();
  const redBoard = getTeamBoard('red');
  const blueBoard = getTeamBoard('blue');
  const isRed = winnerTeam === 'red';
  const redScore = gameState.teams.red.foundWords.size;
  const blueScore = gameState.teams.blue.foundWords.size;

  const firstTeam = isRed
    ? { rank: 1, name: 'Tim Merah', score: `${redScore}/${redBoard.words.length} Kata`, color: '#ef4444', emoji: '🔴' }
    : { rank: 1, name: 'Tim Biru', score: `${blueScore}/${blueBoard.words.length} Kata`, color: '#2563eb', emoji: '🔵' };
  const secondTeam = isRed
    ? { rank: 2, name: 'Tim Biru', score: `${blueScore}/${blueBoard.words.length} Kata`, color: '#2563eb', emoji: '🔵' }
    : { rank: 2, name: 'Tim Merah', score: `${redScore}/${redBoard.words.length} Kata`, color: '#ef4444', emoji: '🔴' };

  const reviewWords = [...redBoard.words.slice(0, 3), ...blueBoard.words.slice(0, 3)];
  const reviewItems = reviewWords.map((w) => ({
    question: w,
    answer: getWordClue(currentSet, w),
  }));

  const statsHtml = `
    <div class="inline-flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold">
      <span class="arcade-pill bg-amber-100 text-amber-900 border-amber-300">
        📚 ${escapeHtml(currentSet.topic || '')}
      </span>
      <span class="arcade-pill bg-violet-100 text-violet-800 border-violet-200">
        ${gameState.playMode === 'clue' ? '🧠 Mode Tebak Petunjuk (HOTS)' : '📖 Mode Kata'}
      </span>
      <span class="arcade-pill bg-emerald-100 text-emerald-800 border-emerald-300">
        🔥 Kombo Terbaik: 🔴 ×${gameState.teams.red.bestStreak} • 🔵 ×${gameState.teams.blue.bestStreak}
      </span>
    </div>
  `;

  const modal = document.getElementById('ws-winner-modal');
  const host = document.getElementById('ws-winner-podium-host');
  if (host) {
    host.innerHTML = renderVictoryPodium({
      title: isRed ? 'TIM MERAH JUARA CARI KATA!' : 'TIM BIRU JUARA CARI KATA!',
      subtitle: 'Luar biasa! Semua murid berhasil menuntaskan petualangan kosakata hari ini!',
      podium: [firstTeam, secondTeam],
      statsHtml,
      reviewItems,
      primaryBtnId: 'btn-ws-play-again',
      primaryLabel: '🔄 Main Lagi',
      secondaryBtnId: 'btn-ws-next-paket',
      secondaryLabel: '➡️ Paket Berikutnya',
      copyBtnId: 'btn-ws-copy-summary',
      copyLabel: '📋 Salin Rekap',
    });

    const signal = activeAbortController ? activeAbortController.signal : undefined;

    const againBtn = document.getElementById('btn-ws-play-again');
    if (againBtn) {
      againBtn.addEventListener(
        'click',
        () => {
          sfx.playClick();
          initWordSearch({ shuffled: false });
        },
        { signal }
      );
    }

    const nextBtn = document.getElementById('btn-ws-next-paket');
    if (nextBtn) {
      nextBtn.addEventListener(
        'click',
        () => {
          sfx.playClick();
          const sets = getFaseSets(gameState.selectedFase);
          if (sets.length) {
            gameState.currentSetIdx = (gameState.currentSetIdx + 1) % sets.length;
          }
          initWordSearch({ shuffled: false });
        },
        { signal }
      );
    }

    // Membaca live gameState saat diklik (bebas bug stale closure!)
    const copyBtn = document.getElementById('btn-ws-copy-summary');
    if (copyBtn) {
      copyBtn.addEventListener(
        'click',
        () => {
          const summaryText = buildLiveSummaryText();
          copyTextSafely(summaryText).finally(() => {
            copyBtn.textContent = '✅ Tersalin!';
            scheduleTimeout(() => {
              if (copyBtn.isConnected) {
                copyBtn.textContent = '📋 Salin Rekap';
              }
            }, 2000);
          });
        },
        { signal }
      );
    }
  }

  if (modal) modal.classList.remove('hidden');
}

function syncHeaderControls() {
  const currentSet = getCurrentSet();
  const sets = getFaseSets(gameState.selectedFase);
  const safeIdx = sets.length ? gameState.currentSetIdx % sets.length : 0;
  const icon = getThemeIcon(currentSet, gameState.selectedFase, safeIdx);

  const faseSelect = document.getElementById('ws-fase-select');
  if (faseSelect) faseSelect.value = gameState.selectedFase;

  const paketSelect = document.getElementById('ws-paket-select');
  if (paketSelect) {
    paketSelect.innerHTML = renderPaketOptionsHtml(gameState.selectedFase, safeIdx);
    paketSelect.value = String(safeIdx);
  }

  const topicTitle = document.getElementById('ws-topic-title');
  if (topicTitle) {
    topicTitle.textContent = `${icon} ${currentSet.topic || ''}`;
  }

  const redBoard = getTeamBoard('red');
  const blueBoard = getTeamBoard('blue');
  const redTotalEl = document.getElementById('ws-red-total');
  const blueTotalEl = document.getElementById('ws-blue-total');
  if (redTotalEl) redTotalEl.textContent = String(redBoard.words.length);
  if (blueTotalEl) blueTotalEl.textContent = String(blueBoard.words.length);

  const isClue = gameState.playMode === 'clue';
  const kataBtn = document.getElementById('btn-ws-mode-kata');
  const clueBtn = document.getElementById('btn-ws-mode-clue');
  if (kataBtn) {
    kataBtn.setAttribute('aria-pressed', isClue ? 'false' : 'true');
    kataBtn.className = `px-2 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 ${
      !isClue ? 'bg-sky-500 text-white shadow-sm' : 'text-slate-600 hover:bg-white'
    }`;
  }
  if (clueBtn) {
    clueBtn.setAttribute('aria-pressed', isClue ? 'true' : 'false');
    clueBtn.className = `px-2 py-1 rounded-lg text-xs font-extrabold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 ${
      isClue ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-600 hover:bg-white'
    }`;
  }

  const winnerModal = document.getElementById('ws-winner-modal');
  if (winnerModal) winnerModal.classList.add('hidden');
  const winnerHost = document.getElementById('ws-winner-podium-host');
  if (winnerHost) winnerHost.innerHTML = '';

  const pauseHost = document.getElementById('ws-pause-overlay');
  if (pauseHost) {
    pauseHost.classList.add('hidden');
    pauseHost.innerHTML = '';
  }

  const toastHost = document.getElementById('ws-meaning-toast');
  if (toastHost) {
    toastHost.classList.add('hidden');
    toastHost.innerHTML = '';
  }
}

function teardownRuntime() {
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch (_) {}
    activeAbortController = null;
  }
  clearTrackedTimeouts();
  activeDrags.clear();
  cellMatrix.red = [];
  cellMatrix.blue = [];

  if (sfx && typeof sfx.stopSpeech === 'function') {
    try {
      sfx.stopSpeech();
    } catch (_) {}
  }
  cleanupArcadeFx();

  if (typeof document !== 'undefined') {
    const pauseHost = document.getElementById('ws-pause-overlay');
    if (pauseHost) {
      pauseHost.classList.add('hidden');
      pauseHost.innerHTML = '';
    }
    const toastHost = document.getElementById('ws-meaning-toast');
    if (toastHost) {
      toastHost.classList.add('hidden');
      toastHost.innerHTML = '';
    }
  }
}

export function cleanupWordSearch() {
  teardownRuntime();
  gameState.isPaused = false;
  gameState.isGameOver = false;
  gameState.winnerTeam = null;
}

export const cleanup = cleanupWordSearch;

export function initWordSearch(opts = {}) {
  const { shuffled = false } = opts || {};

  teardownRuntime();
  activeAbortController = new AbortController();
  const signal = activeAbortController.signal;

  gameState.isPaused = false;
  gameState.isGameOver = false;
  gameState.winnerTeam = null;
  gameState.startedAt = Date.now();
  gameState.teams.red = createEmptyTeamState();
  gameState.teams.blue = createEmptyTeamState();

  prepareBoards(shuffled);
  syncHeaderControls();
  updateScoreUI();

  buildSideStructure('red');
  buildSideStructure('blue');

  // Hitung ukuran kotak grid agar pas tanpa terpotong di IFP 720p/768p/1080p
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => fitGridSquares());
  } else {
    fitGridSquares();
  }

  // Listener global pointermove/up/cancel untuk Multi-Touch Drag-Swipe
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', handleGlobalPointerMove, { signal });
    window.addEventListener('pointerup', (e) => handleGlobalPointerUpOrCancel(e, false), { signal });
    window.addEventListener('pointercancel', (e) => handleGlobalPointerUpOrCancel(e, true), { signal });
    window.addEventListener('resize', fitGridSquares, { signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && gameState.isPaused && !gameState.isGameOver) {
          closeTeacherGlossaryModal();
        }
      },
      { signal }
    );
  }

  const faseSelect = document.getElementById('ws-fase-select');
  if (faseSelect) {
    faseSelect.addEventListener(
      'change',
      (e) => {
        gameState.selectedFase = e.target.value;
        gameState.currentSetIdx = 0;
        sfx.playClick();
        initWordSearch({ shuffled: false });
      },
      { signal }
    );
  }

  const paketSelect = document.getElementById('ws-paket-select');
  if (paketSelect) {
    paketSelect.addEventListener(
      'change',
      (e) => {
        const parsed = parseInt(e.target.value, 10);
        gameState.currentSetIdx = Number.isNaN(parsed) ? 0 : parsed;
        sfx.playClick();
        initWordSearch({ shuffled: false });
      },
      { signal }
    );
  }

  const kataBtn = document.getElementById('btn-ws-mode-kata');
  if (kataBtn) {
    kataBtn.addEventListener(
      'click',
      () => {
        if (gameState.playMode === 'kata' || gameState.isGameOver || gameState.isPaused) return;
        gameState.playMode = 'kata';
        activeDrags.clear();
        sfx.playClick();
        syncHeaderControls();
        buildSideStructure('red');
        buildSideStructure('blue');
        updateScoreUI();
        fitGridSquares();
      },
      { signal }
    );
  }

  const clueBtn = document.getElementById('btn-ws-mode-clue');
  if (clueBtn) {
    clueBtn.addEventListener(
      'click',
      () => {
        if (gameState.playMode === 'clue' || gameState.isGameOver || gameState.isPaused) return;
        gameState.playMode = 'clue';
        activeDrags.clear();
        sfx.playClick();
        syncHeaderControls();
        buildSideStructure('red');
        buildSideStructure('blue');
        updateScoreUI();
        fitGridSquares();
      },
      { signal }
    );
  }

  const shuffleBtn = document.getElementById('btn-ws-shuffle');
  if (shuffleBtn) {
    shuffleBtn.addEventListener(
      'click',
      () => {
        sfx.playDice();
        initWordSearch({ shuffled: true });
      },
      { signal }
    );
  }

  const resetBtn = document.getElementById('btn-ws-reset');
  if (resetBtn) {
    resetBtn.addEventListener(
      'click',
      () => {
        sfx.playClick();
        initWordSearch({ shuffled: false });
      },
      { signal }
    );
  }

  const pauseBtn = document.getElementById('btn-ws-pause');
  if (pauseBtn) {
    pauseBtn.addEventListener(
      'click',
      () => {
        openTeacherGlossaryModal();
      },
      { signal }
    );
  }
}
