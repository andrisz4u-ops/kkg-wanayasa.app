/**
 * robot-levels.js — Paket 24 Level Ekspedisi Nusantara, Simulator Deterministik & Generator BFS
 * Game #4: "Robot Labirin — Koding Unplugged SD"
 * Selaras Kurikulum Merdeka 2025 (Koding & Kecerdasan Artifisial — Fase A, B, C).
 *
 * Struktur Berjenjang (24 Level Terkurasi Optimal + Tantangan Acak BFS):
 * - Fase A (Kelas 1–2 SD): 8 level papan 5×5 — Bioma Taman Nusantara (Urutan, Belok, Arah, Debugging)
 * - Fase B (Kelas 3–4 SD): 8 level papan 6×6 — Bioma Pulau Sungai (Lompat rintangan air & Loop)
 * - Fase C (Kelas 5–6 SD): 8 level papan 7×7 — Bioma Taman Sci-Fi Garuda (Dekomposisi, Rute, Optimasi)
 *
 * Modul murni (pure deterministic): bebas DOM, bebas state global, siap uji otomatis.
 */

export const ROBOT_COMMANDS = {
  FWD: {
    id: 'FWD',
    label: 'Maju',
    shortLabel: 'Maju',
    icon: '⬆️',
    description: 'Melangkah 1 petak ke depan sesuai arah hadap robot.',
    category: 'move',
    color: 'emerald',
    isLoop: false,
    repeatCount: 1,
  },
  LEFT: {
    id: 'LEFT',
    label: 'Kiri',
    shortLabel: 'Kiri',
    icon: '↩️',
    description: 'Berbelok 90° ke kiri di tempat tanpa berpindah petak.',
    category: 'turn',
    color: 'sky',
    isLoop: false,
    repeatCount: 1,
  },
  RIGHT: {
    id: 'RIGHT',
    label: 'Kanan',
    shortLabel: 'Kanan',
    icon: '↪️',
    description: 'Berbelok 90° ke kanan di tempat tanpa berpindah petak.',
    category: 'turn',
    color: 'indigo',
    isLoop: false,
    repeatCount: 1,
  },
  JUMP: {
    id: 'JUMP',
    label: 'Lompat',
    shortLabel: 'Lompat',
    icon: '⚡',
    description: 'Melompat 2 petak ke depan melewati genangan air atau petak kosong.',
    category: 'action',
    color: 'amber',
    isLoop: false,
    repeatCount: 1,
  },
  LOOP2: {
    id: 'LOOP2',
    label: 'Ulangi 2×',
    shortLabel: '2×',
    icon: '🔁',
    description: 'Mengulang 1 blok perintah tepat setelahnya sebanyak 2 kali.',
    category: 'loop',
    color: 'violet',
    isLoop: true,
    repeatCount: 2,
  },
  LOOP3: {
    id: 'LOOP3',
    label: 'Ulangi 3×',
    shortLabel: '3×',
    icon: '🔁',
    description: 'Mengulang 1 blok perintah tepat setelahnya sebanyak 3 kali.',
    category: 'loop',
    color: 'violet',
    isLoop: true,
    repeatCount: 3,
  },
};

const PRIMITIVE_COMMANDS = new Set(['FWD', 'LEFT', 'RIGHT', 'JUMP']);

const LOOP_MULTIPLIERS = {
  LOOP2: 2,
  LOOP3: 3,
};

const DIR_LIST = ['N', 'E', 'S', 'W'];

const DIR_DELTAS = {
  N: { dr: -1, dc: 0 },
  E: { dr: 0, dc: 1 },
  S: { dr: 1, dc: 0 },
  W: { dr: 0, dc: -1 },
};

const TURN_LEFT_MAP = {
  N: 'W',
  W: 'S',
  S: 'E',
  E: 'N',
};

const TURN_RIGHT_MAP = {
  N: 'E',
  E: 'S',
  S: 'W',
  W: 'N',
};

const FASE_A_COMMANDS = ['FWD', 'LEFT', 'RIGHT'];
const FASE_BC_COMMANDS = ['FWD', 'LEFT', 'RIGHT', 'JUMP', 'LOOP2', 'LOOP3'];

export const ROBOT_LEVELS = [
  // ══════════════════════════════════════════════════════════════════════════
  // FASE A: KELAS 1–2 SD (8 Level, Grid 5×5 — Bioma 🌿 Taman Nusantara)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fa-1-jalan-lurus',
    fase: 'fase-a',
    number: 1,
    title: 'Bibit Pertama di Taman Nusantara',
    story: 'Antar bibit pohon berjalan lurus, ambil 1 kristal surya, lalu berhenti tepat di bendera taman.',
    conceptTag: 'Urutan (Sekuens)',
    conceptHint:
      'Ajak murid menghitung jumlah petak di depan robot satu per satu sebelum menyusun blok. Tekankan bahwa komputer menjalankan perintah secara berurutan dari awal sampai akhir.',
    rows: 5,
    cols: 5,
    grid: [
      '##.##',
      '.....',
      '..S.G',
      '.....',
      '##.##',
    ],
    start: { r: 2, c: 0, dir: 'E' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 9,
    optimalBlocks: 4,
    sampleSolution: ['FWD', 'FWD', 'FWD', 'FWD'],
  },
  {
    id: 'fa-2-belok-kanan',
    fase: 'fase-a',
    number: 2,
    title: 'Belok Kanan ke Kebun Rempah',
    story: 'Ambil kristal embun di lorong atas lalu belok kanan mengantar bibit ke pos kebun.',
    conceptTag: 'Belok & Arah',
    conceptHint:
      'Minta murid memeragakan gerakan robot dengan tubuh mereka sendiri: blok Kanan hanya memutar arah hadap di tempat, belum melangkah ke petak berikutnya.',
    rows: 5,
    cols: 5,
    grid: [
      '#####',
      '#.S.#',
      '###.#',
      '#..G#',
      '#####',
    ],
    start: { r: 1, c: 1, dir: 'E' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 10,
    optimalBlocks: 5,
    sampleSolution: ['FWD', 'FWD', 'RIGHT', 'FWD', 'FWD'],
  },
  {
    id: 'fa-3-belok-kiri',
    fase: 'fase-a',
    number: 3,
    title: 'Belok Kiri Menuju Taman Anggrek',
    story: 'Kumpulkan kedua kristal surya di sudut kebun dan belok kiri menuju bendera Taman Anggrek.',
    conceptTag: 'Belok & Arah',
    conceptHint:
      'Diskusikan perbedaan belok kiri dan belok kanan saat robot menghadap ke timur. Tunjukkan bagaimana lampu sorot depan robot membantu murid memprediksi langkah selanjutnya.',
    rows: 5,
    cols: 5,
    grid: [
      '###G#',
      '#.#.#',
      '#.#S#',
      '#.S.#',
      '#####',
    ],
    start: { r: 3, c: 1, dir: 'E' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 11,
    optimalBlocks: 6,
    sampleSolution: ['FWD', 'FWD', 'LEFT', 'FWD', 'FWD', 'FWD'],
  },
  {
    id: 'fa-4-tangga-bintang',
    fase: 'fase-a',
    number: 4,
    title: 'Terasering Bibit Nusantara',
    story: 'Ikuti jalan bertangga seperti sawah terasering dengan belok kanan lalu kiri untuk meraih 2 kristal.',
    conceptTag: 'Urutan (Sekuens)',
    conceptHint:
      'Pecah lintasan menjadi tiga potongan kecil bersama murid: maju ke pojok pertama, turun ke pojok kedua, lalu maju ke bendera. Gunakan mode Langkah untuk mengecek tiap tikungan.',
    rows: 5,
    cols: 5,
    grid: [
      '.S.##',
      '##.##',
      '##S.G',
      '#...#',
      '#####',
    ],
    start: { r: 0, c: 0, dir: 'E' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 13,
    optimalBlocks: 8,
    sampleSolution: ['FWD', 'FWD', 'RIGHT', 'FWD', 'FWD', 'LEFT', 'FWD', 'FWD'],
  },
  {
    id: 'fa-5-hindari-batu',
    fase: 'fase-a',
    number: 5,
    title: 'Memutar Batu Lumut Raksasa',
    story: 'Batu lumut besar menghalangi jalur tengah. Ajak Robot Garuda naik dulu, memutar, dan ambil 2 kristal!',
    conceptTag: 'Pemecahan Masalah',
    conceptHint:
      'Di level ini robot mulai menghadap ke utara. Ajak murid melihat arah hadap awal sebelum menyusun perintah agar tidak langsung menabrak batu lumut.',
    rows: 5,
    cols: 5,
    grid: [
      '#####',
      '#.S.#',
      '#.#S#',
      '#.#G#',
      '#####',
    ],
    start: { r: 3, c: 1, dir: 'N' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 13,
    optimalBlocks: 8,
    sampleSolution: ['FWD', 'FWD', 'RIGHT', 'FWD', 'FWD', 'RIGHT', 'FWD', 'FWD'],
  },
  {
    id: 'fa-6-misi-gerbang-utama',
    fase: 'fase-a',
    number: 6,
    title: 'Misi Gerbang Taman Sekolah',
    story: 'Robot menghadap ke bawah! Pikirkan kiri dan kanan dari sudut pandang robot menuju gerbang taman.',
    conceptTag: 'Debugging & Arah',
    conceptHint:
      'Saat robot menghadap ke selatan (bawah), sisi kiri robot berada di sebelah kanan layar. Ajak murid berdiri menghadap kelas untuk merasakan langsung orientasi kiri-kanan robot.',
    rows: 5,
    cols: 5,
    grid: [
      '#.#.#',
      '#S#.#',
      '#...#',
      '###S#',
      '###G#',
    ],
    start: { r: 0, c: 1, dir: 'S' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 14,
    optimalBlocks: 8,
    sampleSolution: ['FWD', 'FWD', 'LEFT', 'FWD', 'FWD', 'RIGHT', 'FWD', 'FWD'],
  },
  {
    id: 'fa-7-antar-bibit-pohon',
    fase: 'fase-a',
    number: 7,
    title: 'Antar Bibit Trembesi Zig-Zag',
    story: 'Antar bibit pohon trembesi menyusuri jalan zig-zag Taman Nusantara sambil mengambil 2 kristal embun!',
    conceptTag: 'Zig-Zag & Urutan',
    conceptHint:
      'Ajak murid membagi jalur zig-zag menjadi 4 ruas pendek (naik, kanan, naik, kanan). Mencoba satu ruas dulu lewat tombol Langkah membantu murid mendeteksi salah belok lebih cepat.',
    rows: 5,
    cols: 5,
    grid: [
      '##S.G',
      '##.##',
      'S..##',
      '.####',
      '.####',
    ],
    start: { r: 4, c: 0, dir: 'N' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 15,
    optimalBlocks: 11,
    sampleSolution: ['FWD', 'FWD', 'RIGHT', 'FWD', 'FWD', 'LEFT', 'FWD', 'FWD', 'RIGHT', 'FWD', 'FWD'],
  },
  {
    id: 'fa-8-mercusuar-taman',
    fase: 'fase-a',
    number: 8,
    title: 'Nyalakan Mercusuar Taman',
    story: 'Misi puncak Taman Nusantara! Robot menghadap ke barat — kumpulkan 3 kristal surya untuk menyalakan mercusuar.',
    conceptTag: 'Pola & Orientasi',
    conceptHint:
      'Tantang murid menyadari pola berulang pada jalur ini: 3 langkah maju, belok kiri, 3 langkah maju, belok kiri, 3 langkah maju! Ini jembatan alami menuju konsep Loop di Fase B.',
    rows: 5,
    cols: 5,
    grid: [
      '#.S..',
      '#.###',
      '#S###',
      '#..SG',
      '#####',
    ],
    start: { r: 0, c: 4, dir: 'W' },
    allowedCommands: [...FASE_A_COMMANDS],
    maxBlocks: 16,
    optimalBlocks: 11,
    sampleSolution: ['FWD', 'FWD', 'FWD', 'LEFT', 'FWD', 'FWD', 'FWD', 'LEFT', 'FWD', 'FWD', 'FWD'],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE B: KELAS 3–4 SD (8 Level, Grid 6×6 — Bioma 🏝️ Pulau Sungai)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fb-1-lompat-sungai',
    fase: 'fase-b',
    number: 1,
    title: 'Lompat Sungai Pulau Pertama',
    story: 'Ekspedisi tiba di Pulau Sungai! Gunakan blok Lompat melewati tiga aliran air dan raih semua kristal!',
    conceptTag: 'Lompat Rintangan',
    conceptHint:
      'Jelaskan bahwa blok Lompat memindahkan robot 2 petak ke depan sekaligus melewati 1 petak air sungai. Pastikan petak pendaratan aman dan bukan air atau batu.',
    rows: 6,
    cols: 6,
    grid: [
      '######',
      '.~S~.#',
      '####~#',
      '####S#',
      '####G#',
      '######',
    ],
    start: { r: 1, c: 0, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 10,
    optimalBlocks: 5,
    sampleSolution: ['JUMP', 'JUMP', 'RIGHT', 'JUMP', 'FWD'],
  },
  {
    id: 'fb-2-kekuatan-loop',
    fase: 'fase-b',
    number: 2,
    title: 'Jembatan Kayu Berpola 3×',
    story: 'Jembatan Pulau Sungai penuh pola 3 langkah! Ringkas algoritmamu memakai blok Ulangi 3×.',
    conceptTag: 'Perulangan (Loop)',
    conceptHint:
      'Bandingkan program tanpa loop (11 blok) dengan program memakai Ulangi 3× (8 blok). Ajak murid menemukan pola perintah yang sama berulang berturut-turut.',
    rows: 6,
    cols: 6,
    grid: [
      '######',
      '#..S.#',
      '####.#',
      '####S#',
      '#GS..#',
      '######',
    ],
    start: { r: 1, c: 1, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 14,
    optimalBlocks: 8,
    sampleSolution: ['LOOP3', 'FWD', 'RIGHT', 'LOOP3', 'FWD', 'RIGHT', 'LOOP3', 'FWD'],
  },
  {
    id: 'fb-3-taman-berair',
    fase: 'fase-b',
    number: 3,
    title: 'Dermaga Laguna Kristal',
    story: 'Gabungkan blok Ulangi dengan Lompat dan Maju untuk mengelilingi laguna Pulau Sungai.',
    conceptTag: 'Lompat & Loop',
    conceptHint:
      'Tunjukkan bahwa blok Ulangi tidak hanya untuk Maju, tetapi juga bisa mengulang blok Lompat. Ini melatih murid menggabungkan dua konsep perintah dalam satu algoritma.',
    rows: 6,
    cols: 6,
    grid: [
      '######',
      'G~S~.#',
      '####S#',
      '####.#',
      '.~S~.#',
      '######',
    ],
    start: { r: 4, c: 0, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 14,
    optimalBlocks: 8,
    sampleSolution: ['LOOP2', 'JUMP', 'LEFT', 'LOOP3', 'FWD', 'LEFT', 'LOOP2', 'JUMP'],
  },
  {
    id: 'fb-4-batu-tinggi',
    fase: 'fase-b',
    number: 4,
    title: 'Awas Karang Sungai Tinggi!',
    story: 'Robot tidak bisa melompati karang tinggi di depan! Cari jalur lewat jembatan air di sisi atas.',
    conceptTag: 'Debugging & Logika',
    conceptHint:
      'Biarkan murid mencoba melompati batu dulu jika penasaran, lalu bahas pesan kesalahannya bersama kelas. Membedakan batasan tiap rintangan adalah inti berpikir komputasional.',
    rows: 6,
    cols: 6,
    grid: [
      '######',
      '.~S~.#',
      '.###.#',
      '####~#',
      '####S#',
      '####G#',
    ],
    start: { r: 2, c: 0, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 15,
    optimalBlocks: 9,
    sampleSolution: ['LEFT', 'FWD', 'RIGHT', 'LOOP2', 'JUMP', 'RIGHT', 'FWD', 'JUMP', 'FWD'],
  },
  {
    id: 'fb-5-spiral-cepat',
    fase: 'fase-b',
    number: 5,
    title: 'Putaran Muara Sungai',
    story: 'Susuri tepian muara dengan pola Ulangi 3× lalu akhiri dengan satu lompatan penutup ke dermaga bendera!',
    conceptTag: 'Perulangan (Loop)',
    conceptHint:
      'Ajak murid melihat kesamaan tiga sisi pertama (3 langkah + belok kanan), lalu perhatikan mengapa sisi terakhir cukup memakai satu blok Lompat melewati genangan.',
    rows: 6,
    cols: 6,
    grid: [
      '######',
      '#.S..#',
      '#G##.#',
      '#~##S#',
      '#..S.#',
      '######',
    ],
    start: { r: 1, c: 1, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 16,
    optimalBlocks: 10,
    sampleSolution: ['LOOP3', 'FWD', 'RIGHT', 'LOOP3', 'FWD', 'RIGHT', 'LOOP3', 'FWD', 'RIGHT', 'JUMP'],
  },
  {
    id: 'fb-6-jembatan-bintang',
    fase: 'fase-b',
    number: 6,
    title: 'Jembatan Tiga Anak Sungai',
    story: 'Susun kombinasi Maju, Lompat, dan Ulangi untuk menaklukkan tiga jalur sungai Pulau Nusantara.',
    conceptTag: 'Kombinasi Algoritma',
    conceptHint:
      'Minta murid mengecek setiap kristal surya sebelum menyentuh bendera tujuan. Jika robot sampai di bendera tetapi masih ada kristal tersisa, misi belum selesai dan perlu diperbaiki.',
    rows: 6,
    cols: 6,
    grid: [
      '.~S~S.',
      '~####~',
      '.####G',
      '.#~~##',
      'S#..##',
      '.#####',
    ],
    start: { r: 5, c: 0, dir: 'N' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 15,
    optimalBlocks: 9,
    sampleSolution: ['LOOP3', 'FWD', 'JUMP', 'RIGHT', 'LOOP2', 'JUMP', 'FWD', 'RIGHT', 'JUMP'],
  },
  {
    id: 'fb-7-jembatan-sungai-kapuas',
    fase: 'fase-b',
    number: 7,
    title: 'Jembatan Sungai Kapuas',
    story: 'Seberangi anak Sungai Kapuas! Padukan Ulangi 3× Maju dan Ulangi 2× Lompat menuju pos desa tepi sungai.',
    conceptTag: 'Pola Jembatan & Loop',
    conceptHint:
      'Ajak murid membandingkan panjang sisi utara dan selatan (sama-sama 3 petak jalan berbatu) dengan sisi timur yang berisi dua arus sungai berurutan.',
    rows: 6,
    cols: 6,
    grid: [
      '#..S.#',
      '####~#',
      '####S#',
      '####~#',
      '#.S..#',
      '#G####',
    ],
    start: { r: 0, c: 1, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 15,
    optimalBlocks: 10,
    sampleSolution: ['LOOP3', 'FWD', 'RIGHT', 'LOOP2', 'JUMP', 'RIGHT', 'LOOP3', 'FWD', 'LEFT', 'FWD'],
  },
  {
    id: 'fb-8-mercusuar-pulau-sungai',
    fase: 'fase-b',
    number: 8,
    title: 'Mercusuar Pulau Sungai',
    story: 'Misi pamungkas Pulau Sungai! Lompati arus deras, kumpulkan 4 kristal surya, dan nyalakan mercusuar dermaga.',
    conceptTag: 'Efisiensi Loop & Lompat',
    conceptHint:
      'Diskusikan bersama murid bahwa ada lebih dari satu cara optimal mencapai 12 blok — misal memakai Ulangi 3× Maju atau Maju + Lompat di sisi barat. Keduanya sama-sama efisien!',
    rows: 6,
    cols: 6,
    grid: [
      '#.~S~.',
      '#S###.',
      '#.###~',
      '#S###S',
      '#~###~',
      '#.~G#.',
    ],
    start: { r: 5, c: 5, dir: 'N' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 18,
    optimalBlocks: 12,
    sampleSolution: ['LOOP2', 'JUMP', 'FWD', 'LEFT', 'LOOP2', 'JUMP', 'LEFT', 'LOOP3', 'FWD', 'JUMP', 'LEFT', 'JUMP'],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE C: KELAS 5–6 SD (8 Level, Grid 7×7 — Bioma ✨ Taman Sci-Fi Garuda)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fc-1-efisiensi-loop',
    fase: 'fase-c',
    number: 1,
    title: 'Gerbang Energi Taman Garuda',
    story: 'Selamat datang di Taman Sci-Fi Garuda! Lintasi 18 petak dan 9 kanal energi hanya dengan 8 blok!',
    conceptTag: 'Optimasi Algoritma',
    conceptHint:
      'Satu pasang blok Ulangi 3× + Lompat mampu menggerakkan robot sejauh 6 petak sekaligus! Diskusikan dengan murid mengapa algoritma yang ringkas lebih efisien dibaca dan dijalankan.',
    rows: 7,
    cols: 7,
    grid: [
      '.~S~.~.',
      '######~',
      '#~~~~#S',
      '#~##~#~',
      '#~~~~#.',
      '######~',
      'G~S~.~.',
    ],
    start: { r: 0, c: 0, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 14,
    optimalBlocks: 8,
    sampleSolution: ['LOOP3', 'JUMP', 'RIGHT', 'LOOP3', 'JUMP', 'RIGHT', 'LOOP3', 'JUMP'],
  },
  {
    id: 'fc-2-persimpangan-cerdas',
    fase: 'fase-c',
    number: 2,
    title: 'Persimpangan Panel Surya',
    story: 'Ada jalan pintas di tengah taman, tetapi hati-hati! Pilih urutan rute agar 4 kristal surya terambil tanpa bolak-balik.',
    conceptTag: 'Pemilihan Rute',
    conceptHint:
      'Tanyakan pada murid: apa yang terjadi jika langsung menyeberang lewat jalur tengah? Merencanakan urutan kunjungan tujuan sebelum menulis kode mencegah langkah terbuang.',
    rows: 7,
    cols: 7,
    grid: [
      '#######',
      '#.S~S.#',
      '#~###~#',
      '#S...S#',
      '#~###~#',
      '#.##.G#',
      '#######',
    ],
    start: { r: 5, c: 1, dir: 'N' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 15,
    optimalBlocks: 9,
    sampleSolution: ['LOOP2', 'JUMP', 'RIGHT', 'FWD', 'JUMP', 'FWD', 'RIGHT', 'LOOP2', 'JUMP'],
  },
  {
    id: 'fc-3-pola-tangga-loop',
    fase: 'fase-c',
    number: 3,
    title: 'Jalur Kanal Surya Berpola',
    story: 'Pecah jalur sirkuit ini menjadi 3 segmen rapi untuk meraih 4 kristal surya tepat dalam 8 blok!',
    conceptTag: 'Dekomposisi Pola',
    conceptHint:
      'Latih dekomposisi: bagi masalah besar menjadi 3 sub-tugas jelas (turun kiri, lompat tengah, turun kanan). Perhatikan arah belok kiri saat robot menghadap selatan.',
    rows: 7,
    cols: 7,
    grid: [
      '.######',
      '.######',
      'S######',
      '.~S~S~.',
      '######.',
      '######S',
      '######G',
    ],
    start: { r: 0, c: 0, dir: 'S' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 14,
    optimalBlocks: 8,
    sampleSolution: ['LOOP3', 'FWD', 'LEFT', 'LOOP3', 'JUMP', 'RIGHT', 'LOOP3', 'FWD'],
  },
  {
    id: 'fc-4-labirin-bercabang',
    fase: 'fase-c',
    number: 4,
    title: 'Labirin Sirkuit & Kanal',
    story: 'Robot menghadap ke barat! Hindari lorong buntu, kumpulkan 4 kristal surya, dan temukan menara di puncak.',
    conceptTag: 'Debugging & Optimasi',
    conceptHint:
      'Gunakan tombol Langkah (Step Debug) bersama kelas saat murid tersesat di persimpangan. Memeriksa posisi robot tiap langkah melatih keterampilan melacak bug secara sistematis.',
    rows: 7,
    cols: 7,
    grid: [
      '..SG###',
      '~######',
      '.S..###',
      '###~###',
      '###S..#',
      '###~#.#',
      '###.S..',
    ],
    start: { r: 6, c: 6, dir: 'W' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 19,
    optimalBlocks: 13,
    sampleSolution: [
      'LOOP3', 'FWD', 'RIGHT',
      'LOOP2', 'JUMP', 'LEFT',
      'LOOP3', 'FWD', 'RIGHT',
      'JUMP', 'RIGHT',
      'LOOP3', 'FWD',
    ],
  },
  {
    id: 'fc-5-putaran-berlian',
    fase: 'fase-c',
    number: 5,
    title: 'Orbit Empat Sisi Garuda',
    story: 'Mulai dari pusat taman, keluar menuju tepi, lalu sapu keempat kristal surya dengan empat loop berurutan.',
    conceptTag: 'Perulangan & Pola',
    conceptHint:
      'Ajak murid melihat bagaimana setiap segmen lurus di papan ini selalu bisa diringkas memakai blok Ulangi. Coba tantang tim mana yang bisa mencapai target par 11 blok!',
    rows: 7,
    cols: 7,
    grid: [
      '###..S.',
      '###.##~',
      '###S##S',
      '###.##~',
      '######.',
      '######~',
      '##G~S~.',
    ],
    start: { r: 3, c: 3, dir: 'N' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 17,
    optimalBlocks: 11,
    sampleSolution: [
      'LOOP3', 'FWD', 'RIGHT',
      'LOOP3', 'FWD', 'RIGHT',
      'LOOP3', 'JUMP', 'RIGHT',
      'LOOP2', 'JUMP',
    ],
  },
  {
    id: 'fc-6-tantangan-arsitek',
    fase: 'fase-c',
    number: 6,
    title: 'Arsitek Jaringan Nusantara',
    story: 'Padukan semua blok perintah untuk menaklukkan labirin ular Sci-Fi Garuda dan raih 3 bintang efisiensi!',
    conceptTag: 'Optimasi Algoritma',
    conceptHint:
      'Tanpa loop, lintasan ini butuh 20 blok! Dengan menggabungkan Ulangi 3×, Ulangi 2×, Maju, dan Lompat, murid bisa memangkasnya menjadi 14 blok — contoh nyata efisiensi algoritma.',
    rows: 7,
    cols: 7,
    grid: [
      '..S.###',
      '~##~###',
      '.##S##G',
      '~##~##~',
      'S##.##.',
      '~##~##~',
      '.##..S.',
    ],
    start: { r: 6, c: 0, dir: 'N' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 22,
    optimalBlocks: 14,
    sampleSolution: [
      'LOOP3', 'JUMP', 'RIGHT',
      'LOOP3', 'FWD', 'RIGHT',
      'LOOP3', 'JUMP', 'LEFT',
      'LOOP3', 'FWD', 'LEFT',
      'LOOP2', 'JUMP',
    ],
  },
  {
    id: 'fc-7-sirkuit-kristal-surya',
    fase: 'fase-c',
    number: 7,
    title: 'Sirkuit Spiral Kristal Surya',
    story: 'Aktifkan sirkuit spiral Taman Garuda! Manfaatkan dua lompatan 3× beruntun untuk menyusup ke pusat energi.',
    conceptTag: 'Dekomposisi Spiral',
    conceptHint:
      'Ajak murid memecah spiral ke dalam 5 ruas jelas (utara, barat, selatan, timur, lompatan akhir). Menulis sub-rencana di papan tulis melatih abstraksi algoritma.',
    rows: 7,
    cols: 7,
    grid: [
      '.~.~S~.',
      '.#####~',
      'S#####.',
      '.~S~.#~',
      '####~#S',
      '####G#~',
      '######.',
    ],
    start: { r: 6, c: 6, dir: 'N' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 20,
    optimalBlocks: 13,
    sampleSolution: [
      'LOOP3', 'JUMP', 'LEFT',
      'LOOP3', 'JUMP', 'LEFT',
      'LOOP3', 'FWD', 'LEFT',
      'LOOP2', 'JUMP', 'RIGHT',
      'JUMP',
    ],
  },
  {
    id: 'fc-8-puncak-taman-garuda',
    fase: 'fase-c',
    number: 8,
    title: 'Ekspedisi Puncak Taman Garuda',
    story: 'Misi pamungkas Ekspedisi Nusantara! Sapu 5 kristal surya mengelilingi Taman Sci-Fi Garuda dan nyalakan Menara Pusat!',
    conceptTag: 'Mahakarya Algoritma',
    conceptHint:
      'Tanpa perulangan, misi puncak ini membutuhkan 25 blok! Dengan pola spiral kiri berulang (3×, 3×, 3×, 2×, 2×, 1×), murid menaklukkannya cukup dalam 16 blok yang elegan.',
    rows: 7,
    cols: 7,
    grid: [
      '.~S~.~.',
      '~#####~',
      'S###G#.',
      '~###~#~',
      '.~S~.#S',
      '######~',
      '.~S~.~.',
    ],
    start: { r: 6, c: 0, dir: 'E' },
    allowedCommands: [...FASE_BC_COMMANDS],
    maxBlocks: 24,
    optimalBlocks: 16,
    sampleSolution: [
      'LOOP3', 'JUMP', 'LEFT',
      'LOOP3', 'JUMP', 'LEFT',
      'LOOP3', 'JUMP', 'LEFT',
      'LOOP2', 'JUMP', 'LEFT',
      'LOOP2', 'JUMP', 'LEFT',
      'JUMP',
    ],
  },
];

/**
 * Ambil daftar level berdasarkan fase Kurikulum Merdeka ('fase-a' | 'fase-b' | 'fase-c' | 'all').
 */
export function getRobotLevelsByFase(fase = 'all') {
  if (!fase || fase === 'all') {
    return ROBOT_LEVELS;
  }
  return ROBOT_LEVELS.filter((level) => level.fase === fase);
}

/**
 * Ambil satu level berdasarkan ID, fallback ke level pertama jika tidak ditemukan.
 */
export function getRobotLevel(levelId) {
  if (!levelId) return ROBOT_LEVELS[0];
  return ROBOT_LEVELS.find((level) => level.id === levelId) || ROBOT_LEVELS[0];
}

/**
 * Ekspansi urutan blok perintah (termasuk prefix LOOP2 / LOOP3) menjadi daftar langkah atomik.
 *
 * Semantik ramah anak SD:
 * - LOOP2 / LOOP3 menggandakan 1 perintah primitif (FWD/LEFT/RIGHT/JUMP) tepat setelahnya.
 * - Jika LOOP2 / LOOP3 berada di akhir tanpa perintah berikutnya, atau diikuti loop lain,
 *   diperlakukan sebagai no-op aman agar program murid tidak pernah error/crash.
 */
export function expandRobotCommands(commands) {
  if (!Array.isArray(commands) || commands.length === 0) {
    return [];
  }

  const expanded = [];
  let i = 0;

  while (i < commands.length) {
    const token = commands[i];

    if (token === 'LOOP2' || token === 'LOOP3') {
      const repeatTotal = LOOP_MULTIPLIERS[token];
      const nextToken = i + 1 < commands.length ? commands[i + 1] : null;

      if (nextToken && PRIMITIVE_COMMANDS.has(nextToken)) {
        const targetIndex = i + 1;
        for (let r = 1; r <= repeatTotal; r += 1) {
          expanded.push({
            cmd: nextToken,
            sourceIndex: targetIndex,
            repeatIndex: r,
            repeatTotal,
          });
        }
        i += 2;
      } else {
        // Loop tanpa pasangan primitif (di akhir atau diikuti loop lain): no-op aman.
        i += 1;
      }
      continue;
    }

    if (PRIMITIVE_COMMANDS.has(token)) {
      expanded.push({
        cmd: token,
        sourceIndex: i,
        repeatIndex: 1,
        repeatTotal: 1,
      });
    }

    i += 1;
  }

  return expanded;
}

/**
 * Hitung total bintang ('S') pada papan level.
 */
function countTotalStars(grid) {
  let count = 0;
  for (let r = 0; r < grid.length; r += 1) {
    const row = grid[r];
    for (let c = 0; c < row.length; c += 1) {
      if (row[c] === 'S') count += 1;
    }
  }
  return count;
}

/**
 * Cek apakah koordinat berada di dalam batas grid.
 */
function isInBounds(r, c, rows, cols) {
  return r >= 0 && r < rows && c >= 0 && c < cols;
}

/**
 * Simulator murni & deterministik untuk menjalankan algoritma murid pada suatu level.
 */
export function simulateRobotProgram(level, commands) {
  const lvl = typeof level === 'string' ? getRobotLevel(level) : level;
  const grid = lvl.grid;
  const rows = lvl.rows;
  const cols = lvl.cols;
  const totalStars = countTotalStars(grid);

  const safeCommands = Array.isArray(commands) ? commands : [];
  const expanded = expandRobotCommands(safeCommands);

  let r = lvl.start.r;
  let c = lvl.start.c;
  let dir = lvl.start.dir;

  const collectedStarSet = new Set();
  const steps = [];
  let crashed = false;
  let crashReason = null;

  for (let idx = 0; idx < expanded.length; idx += 1) {
    const { cmd, sourceIndex } = expanded[idx];
    let stepCrashed = false;
    let stepCrashReason = null;
    let collectedStarKey = null;

    if (cmd === 'LEFT') {
      dir = TURN_LEFT_MAP[dir];
    } else if (cmd === 'RIGHT') {
      dir = TURN_RIGHT_MAP[dir];
    } else if (cmd === 'FWD') {
      const { dr, dc } = DIR_DELTAS[dir];
      const nr = r + dr;
      const nc = c + dc;

      if (!isInBounds(nr, nc, rows, cols)) {
        stepCrashed = true;
        stepCrashReason = 'Robot keluar dari batas labirin!';
      } else {
        const targetTile = grid[nr][nc];
        if (targetTile === '#') {
          stepCrashed = true;
          stepCrashReason = 'Robot menabrak batu penghalang!';
        } else if (targetTile === '~') {
          stepCrashed = true;
          stepCrashReason = 'Robot tercebur ke genangan air! Coba gunakan blok Lompat.';
        } else {
          r = nr;
          c = nc;
        }
      }
    } else if (cmd === 'JUMP') {
      const { dr, dc } = DIR_DELTAS[dir];
      const mr = r + dr;
      const mc = c + dc;
      const lr = r + dr * 2;
      const lc = c + dc * 2;

      if (!isInBounds(mr, mc, rows, cols)) {
        stepCrashed = true;
        stepCrashReason = 'Robot melompat keluar dari batas labirin!';
      } else if (grid[mr][mc] === '#') {
        stepCrashed = true;
        stepCrashReason = 'Robot tidak bisa melompati batu yang tinggi!';
      } else if (!isInBounds(lr, lc, rows, cols)) {
        stepCrashed = true;
        stepCrashReason = 'Robot melompat keluar dari batas labirin!';
      } else {
        const landingTile = grid[lr][lc];
        if (landingTile === '#') {
          stepCrashed = true;
          stepCrashReason = 'Robot mendarat menabrak batu penghalang!';
        } else if (landingTile === '~') {
          stepCrashed = true;
          stepCrashReason = 'Robot mendarat di genangan air!';
        } else {
          r = lr;
          c = lc;
        }
      }
    }

    if (!stepCrashed && grid[r][c] === 'S') {
      const key = `${r},${c}`;
      if (!collectedStarSet.has(key)) {
        collectedStarSet.add(key);
        collectedStarKey = key;
      }
    }

    const stepReachedGoal = !stepCrashed && grid[r][c] === 'G';

    steps.push({
      stepIndex: idx,
      sourceIndex,
      cmd,
      r,
      c,
      dir,
      collectedStarKey,
      crashed: stepCrashed,
      crashReason: stepCrashReason,
      reachedGoal: stepReachedGoal,
    });

    if (stepCrashed) {
      crashed = true;
      crashReason = stepCrashReason;
      break;
    }
  }

  const collectedStars = collectedStarSet.size;
  const collectedAllStars = collectedStars === totalStars;
  const reachedGoal = !crashed && isInBounds(r, c, rows, cols) && grid[r][c] === 'G';
  const won = !crashed && reachedGoal && collectedAllStars;

  const blockCount = safeCommands.length;
  let starRating = 0;
  if (won) {
    if (blockCount <= lvl.optimalBlocks) {
      starRating = 3;
    } else if (blockCount <= lvl.optimalBlocks + 2) {
      starRating = 2;
    } else {
      starRating = 1;
    }
  }

  return {
    won,
    crashed,
    crashReason,
    collectedStars,
    totalStars,
    collectedAllStars,
    reachedGoal,
    starRating,
    steps,
    finalPos: { r, c, dir },
  };
}

// ============================================================================
// SOLVER BFS OPTIMAL (2-BUCKET SHORTEST BLOCK COUNT) & GENERATOR TANTANGAN ACAK
// ============================================================================

const RANDOM_STORIES = {
  'fase-a': [
    {
      title: 'Tantangan Acak Taman Nusantara',
      story: 'Misi baru di Taman Nusantara! Kumpulkan semua kristal surya dan antar bibit ke bendera taman.',
      conceptTag: 'Tantangan Acak (Sekuens)',
      conceptHint: 'Ajak murid menelusuri jalur dengan jari dari petak START ke setiap kristal lalu ke bendera sebelum menekan tombol blok.',
    },
    {
      title: 'Ekspedisi Kebun Rempah Acak',
      story: 'Peta taman baru terbuka! Bantu Robot Garuda berbelok tepat dan raih seluruh kristal embun.',
      conceptTag: 'Tantangan Acak (Arah)',
      conceptHint: 'Perhatikan arah hadap awal Robot Garuda di papan, lalu uji satu per satu menggunakan tombol Langkah bila ada tikungan menantang.',
    },
  ],
  'fase-b': [
    {
      title: 'Tantangan Acak Pulau Sungai',
      story: 'Aliran sungai baru terbentuk! Gabungkan Lompat dan Ulangi untuk meraih semua kristal surya.',
      conceptTag: 'Tantangan Acak (Loop & Lompat)',
      conceptHint: 'Cari petak air yang harus dilompati dengan blok Lompat, lalu ringkas langkah berulang memakai blok Ulangi 2× atau 3×.',
    },
    {
      title: 'Ekspedisi Dermaga Acak',
      story: 'Susun algoritma paling ringkas melewati jembatan dan arus Pulau Sungai menuju bendera!',
      conceptTag: 'Tantangan Acak (Algoritma)',
      conceptHint: 'Tantang murid membandingkan jumlah blok sebelum dan sesudah memakai blok Ulangi agar berhasil meraih 3 Bintang!',
    },
  ],
  'fase-c': [
    {
      title: 'Tantangan Acak Taman Garuda',
      story: 'Sirkuit baru Taman Sci-Fi Garuda aktif! Temukan rute paling efisien mengumpulkan semua kristal surya.',
      conceptTag: 'Tantangan Acak (Optimasi)',
      conceptHint: 'Latih murid melakukan dekomposisi: bagi lintasan acak ini menjadi beberapa segmen lurus, lalu optimalkan setiap segmen dengan blok Ulangi.',
    },
    {
      title: 'Misi Sirkuit Surya Acak',
      story: 'Rancang kode terbaik melintasi kanal energi Taman Garuda untuk menyalakan menara bendera!',
      conceptTag: 'Tantangan Acak (Dekomposisi)',
      conceptHint: 'Diskusikan beberapa alternatif rute bersama kelas, lalu bandingkan rute mana yang memerlukan blok perintah paling sedikit.',
    },
  ],
};

function randomInt(maxExclusive) {
  return Math.floor(Math.random() * maxExclusive);
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Simulasi satu aksi blok (primitif berbiaya 1 blok, atau LOOP2/LOOP3 + primitif berbiaya 2 blok)
 * dari state (r, c, dirIdx, starMask). Mengembalikan null jika crash.
 */
function simulateBlockAction(grid, rows, cols, starBitMap, r, c, dirIdx, starMask, cmd, repeatCount) {
  let cr = r;
  let cc = c;
  let cdir = dirIdx;
  let mask = starMask;

  for (let k = 0; k < repeatCount; k += 1) {
    if (cmd === 'LEFT') {
      cdir = (cdir + 3) & 3;
    } else if (cmd === 'RIGHT') {
      cdir = (cdir + 1) & 3;
    } else if (cmd === 'FWD') {
      const delta = DIR_DELTAS[DIR_LIST[cdir]];
      const nr = cr + delta.dr;
      const nc = cc + delta.dc;
      if (!isInBounds(nr, nc, rows, cols)) return null;
      const tile = grid[nr][nc];
      if (tile === '#' || tile === '~') return null;
      cr = nr;
      cc = nc;
    } else if (cmd === 'JUMP') {
      const delta = DIR_DELTAS[DIR_LIST[cdir]];
      const mr = cr + delta.dr;
      const mc = cc + delta.dc;
      const lr = cr + delta.dr * 2;
      const lc = cc + delta.dc * 2;
      if (!isInBounds(mr, mc, rows, cols) || grid[mr][mc] === '#') return null;
      if (!isInBounds(lr, lc, rows, cols)) return null;
      const landTile = grid[lr][lc];
      if (landTile === '#' || landTile === '~') return null;
      cr = lr;
      cc = lc;
    }

    const starBit = starBitMap[cr * cols + cc];
    if (starBit !== 0) {
      mask |= starBit;
    }
  }

  return { r: cr, c: cc, dirIdx: cdir, mask };
}

/**
 * Solver BFS 2-bucket deterministik (Dial's algorithm biaya 1 & 2 blok)
 * Menemukan program berjumlah blok MINIMUM yang mengumpulkan seluruh bintang dan berhenti di 'G'.
 */
function solveRobotGridOptimal(grid, rows, cols, start, allowedCommands, maxBlockCap = 24) {
  const starBitMap = new Int32Array(rows * cols);
  let starCount = 0;
  let goalIndex = -1;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const ch = grid[r][c];
      if (ch === 'S') {
        if (starCount >= 6) return null; // Cap bitmask untuk kecepatan
        starBitMap[r * cols + c] = 1 << starCount;
        starCount += 1;
      } else if (ch === 'G') {
        goalIndex = r * cols + c;
      }
    }
  }

  if (starCount === 0 || goalIndex < 0) return null;

  const allStarsMask = (1 << starCount) - 1;
  const maskStates = 1 << starCount;
  const cellCount = rows * cols;
  const totalStates = cellCount * 4 * maskStates;

  const allowedSet = new Set(allowedCommands);
  const actions = [];
  if (allowedSet.has('FWD')) actions.push({ tokens: ['FWD'], cmd: 'FWD', repeat: 1, cost: 1 });
  if (allowedSet.has('LEFT')) actions.push({ tokens: ['LEFT'], cmd: 'LEFT', repeat: 1, cost: 1 });
  if (allowedSet.has('RIGHT')) actions.push({ tokens: ['RIGHT'], cmd: 'RIGHT', repeat: 1, cost: 1 });
  if (allowedSet.has('JUMP')) actions.push({ tokens: ['JUMP'], cmd: 'JUMP', repeat: 1, cost: 1 });
  if (allowedSet.has('LOOP3') && allowedSet.has('FWD')) {
    actions.push({ tokens: ['LOOP3', 'FWD'], cmd: 'FWD', repeat: 3, cost: 2 });
  }
  if (allowedSet.has('LOOP2') && allowedSet.has('FWD')) {
    actions.push({ tokens: ['LOOP2', 'FWD'], cmd: 'FWD', repeat: 2, cost: 2 });
  }
  if (allowedSet.has('LOOP3') && allowedSet.has('JUMP')) {
    actions.push({ tokens: ['LOOP3', 'JUMP'], cmd: 'JUMP', repeat: 3, cost: 2 });
  }
  if (allowedSet.has('LOOP2') && allowedSet.has('JUMP')) {
    actions.push({ tokens: ['LOOP2', 'JUMP'], cmd: 'JUMP', repeat: 2, cost: 2 });
  }

  const startDirIdx = Math.max(0, DIR_LIST.indexOf(start.dir));
  const startCellIdx = start.r * cols + start.c;
  const encode = (cellIdx, dirIdx, mask) => (cellIdx * 4 + dirIdx) * maskStates + mask;
  const startState = encode(startCellIdx, startDirIdx, 0);

  const dist = new Uint8Array(totalStates);
  dist.fill(255);
  const parentState = new Int32Array(totalStates);
  parentState.fill(-1);
  const parentAction = new Int8Array(totalStates);
  parentAction.fill(-1);

  const buckets = Array.from({ length: maxBlockCap + 1 }, () => []);
  dist[startState] = 0;
  buckets[0].push(startState);

  let winningState = -1;

  for (let d = 0; d <= maxBlockCap; d += 1) {
    const queue = buckets[d];
    for (let qi = 0; qi < queue.length; qi += 1) {
      const state = queue[qi];
      if (dist[state] !== d) continue;

      const mask = state % maskStates;
      const cellDir = (state - mask) / maskStates;
      const dirIdx = cellDir & 3;
      const cellIdx = cellDir >> 2;

      if (cellIdx === goalIndex && mask === allStarsMask) {
        winningState = state;
        break;
      }

      const cr = Math.floor(cellIdx / cols);
      const cc = cellIdx % cols;

      for (let ai = 0; ai < actions.length; ai += 1) {
        const act = actions[ai];
        const nd = d + act.cost;
        if (nd > maxBlockCap) continue;

        const next = simulateBlockAction(grid, rows, cols, starBitMap, cr, cc, dirIdx, mask, act.cmd, act.repeat);
        if (!next) continue;

        const nextState = encode(next.r * cols + next.c, next.dirIdx, next.mask);
        if (nd < dist[nextState]) {
          dist[nextState] = nd;
          parentState[nextState] = state;
          parentAction[nextState] = ai;
          buckets[nd].push(nextState);
        }
      }
    }
    if (winningState >= 0) break;
  }

  if (winningState < 0) return null;

  const solutionBlocks = [];
  let cur = winningState;
  while (cur !== startState && cur >= 0) {
    const actIdx = parentAction[cur];
    if (actIdx < 0) return null;
    const tokens = actions[actIdx].tokens;
    for (let t = tokens.length - 1; t >= 0; t -= 1) {
      solutionBlocks.push(tokens[t]);
    }
    cur = parentState[cur];
  }
  solutionBlocks.reverse();
  return solutionBlocks;
}

/**
 * Ukir jalur acak aman pada grid dim×dim (jalan kaki untuk Fase A, jalan + lompat air untuk Fase B/C).
 */
function carveRandomCandidate(dim, allowJump, targetStars, targetSteps) {
  const board = Array.from({ length: dim }, () => Array(dim).fill('#'));
  const startR = randomInt(dim);
  const startC = randomInt(dim);
  const startDir = DIR_LIST[randomInt(4)];

  board[startR][startC] = '.';
  const visitedLandings = [{ r: startR, c: startC }];
  const landingSet = new Set([`${startR},${startC}`]);
  const waterSet = new Set();

  let cr = startR;
  let cc = startC;
  let curDir = startDir;

  const maxWalkAttempts = targetSteps * 5;
  for (let step = 0; step < maxWalkAttempts && visitedLandings.length < targetSteps; step += 1) {
    // Prioritaskan lurus atau belok 90° agar jalur terasa seperti labirin edukatif
    const dirChoices = [curDir, TURN_LEFT_MAP[curDir], TURN_RIGHT_MAP[curDir]];
    if (Math.random() < 0.45) {
      // Pertahankan lurus dulu agar muncul peluang Loop!
      const tail = dirChoices.slice(1);
      shuffleInPlace(tail);
      dirChoices[1] = tail[0];
      dirChoices[2] = tail[1];
    } else {
      shuffleInPlace(dirChoices);
    }

    let moved = false;
    for (const candidateDir of dirChoices) {
      const { dr, dc } = DIR_DELTAS[candidateDir];

      // Coba lompatan air untuk Fase B/C (sekitar 42% peluang)
      if (allowJump && Math.random() < 0.42) {
        const mr = cr + dr;
        const mc = cc + dc;
        const lr = cr + dr * 2;
        const lc = cc + dc * 2;
        const midKey = `${mr},${mc}`;
        const landKey = `${lr},${lc}`;

        if (
          isInBounds(lr, lc, dim, dim) &&
          !landingSet.has(midKey) &&
          !landingSet.has(landKey) &&
          !waterSet.has(landKey)
        ) {
          board[mr][mc] = '~';
          waterSet.add(midKey);
          board[lr][lc] = '.';
          landingSet.add(landKey);
          visitedLandings.push({ r: lr, c: lc });
          cr = lr;
          cc = lc;
          curDir = candidateDir;
          moved = true;
          break;
        }
      }

      // Langkah biasa 1 petak
      const nr = cr + dr;
      const nc = cc + dc;
      const nextKey = `${nr},${nc}`;
      if (isInBounds(nr, nc, dim, dim) && !landingSet.has(nextKey) && !waterSet.has(nextKey)) {
        board[nr][nc] = '.';
        landingSet.add(nextKey);
        visitedLandings.push({ r: nr, c: nc });
        cr = nr;
        cc = nc;
        curDir = candidateDir;
        moved = true;
        break;
      }
    }

    if (!moved) break;
  }

  if (visitedLandings.length < targetStars + 2) {
    return null;
  }

  // Tempatkan Goal ('G') di ujung akhir lintasan
  const goalCell = visitedLandings[visitedLandings.length - 1];
  board[goalCell.r][goalCell.c] = 'G';

  // Tempatkan bintang ('S') tersebar merata di titik tengah lintasan (bukan start, bukan goal)
  const interior = visitedLandings.slice(1, visitedLandings.length - 1);
  const starCount = Math.min(targetStars, interior.length);
  const pickedIndices = new Set();
  for (let s = 0; s < starCount; s += 1) {
    const ideal = Math.floor(((s + 0.5) * interior.length) / starCount);
    let idx = Math.max(0, Math.min(interior.length - 1, ideal));
    while (pickedIndices.has(idx) && idx + 1 < interior.length) idx += 1;
    while (pickedIndices.has(idx) && idx - 1 >= 0) idx -= 1;
    if (!pickedIndices.has(idx)) {
      pickedIndices.add(idx);
      const cell = interior[idx];
      board[cell.r][cell.c] = 'S';
    }
  }

  // Tambahkan beberapa petak dekoratif terbuka agar taman tidak terasa sempit (BFS akan memastikan optimal!)
  const extraOpenTarget = dim === 5 ? 3 : (dim === 6 ? 4 : 5);
  let opened = 0;
  for (let tries = 0; tries < 20 && opened < extraOpenTarget; tries += 1) {
    const rr = randomInt(dim);
    const cc2 = randomInt(dim);
    if (board[rr][cc2] !== '#') continue;
    // Hanya buka petak yang bertetangga dengan jalur agar alami
    const hasOpenNeighbor = DIR_LIST.some((d) => {
      const nr = rr + DIR_DELTAS[d].dr;
      const nc = cc2 + DIR_DELTAS[d].dc;
      return isInBounds(nr, nc, dim, dim) && board[nr][nc] === '.';
    });
    if (hasOpenNeighbor) {
      board[rr][cc2] = allowJump && Math.random() < 0.25 ? '~' : '.';
      opened += 1;
    }
  }

  return {
    grid: board.map((row) => row.join('')),
    start: { r: startR, c: startC, dir: startDir },
  };
}

/**
 * Transformasi rotasi 90° searah jarum jam pada level kurasi untuk fallback deterministik-bervariasi.
 */
function rotateLevel90CW(grid, start, times) {
  const dim = grid.length;
  let curGrid = grid.map((r) => r.split(''));
  let sr = start.r;
  let sc = start.c;
  let sdir = start.dir;

  const steps = ((times % 4) + 4) % 4;
  for (let t = 0; t < steps; t += 1) {
    const nextGrid = Array.from({ length: dim }, () => Array(dim).fill('#'));
    for (let r = 0; r < dim; r += 1) {
      for (let c = 0; c < dim; c += 1) {
        nextGrid[c][dim - 1 - r] = curGrid[r][c];
      }
    }
    const nsr = sc;
    const nsc = dim - 1 - sr;
    sr = nsr;
    sc = nsc;
    sdir = TURN_RIGHT_MAP[sdir];
    curGrid = nextGrid;
  }

  return {
    grid: curGrid.map((row) => row.join('')),
    start: { r: sr, c: sc, dir: sdir },
  };
}

let _randomLevelCounter = 0;

/**
 * Generator prosedural murni & cepat ("🎲 Tantangan Acak") dengan Solver BFS Optimal.
 * Menjamin 100% labirin valid, dapat diselesaikan, dengan sampleSolution & optimalBlocks
 * terverifikasi meraih 3 Bintang melalui simulateRobotProgram pada setiap pemanggilan.
 */
export function generateRandomRobotLevel(fase = 'fase-b') {
  const normalizedFase = fase === 'fase-a' || fase === 'fase-b' || fase === 'fase-c' ? fase : 'fase-b';
  const dim = normalizedFase === 'fase-a' ? 5 : (normalizedFase === 'fase-b' ? 6 : 7);
  const allowedCommands = normalizedFase === 'fase-a' ? [...FASE_A_COMMANDS] : [...FASE_BC_COMMANDS];
  const allowJump = normalizedFase !== 'fase-a';
  const targetStars = normalizedFase === 'fase-a' ? 2 : (normalizedFase === 'fase-b' ? 3 : 3);
  const targetSteps = normalizedFase === 'fase-a' ? 8 : (normalizedFase === 'fase-b' ? 9 : 11);
  const minOptimalBlocks = normalizedFase === 'fase-a' ? 5 : (normalizedFase === 'fase-b' ? 6 : 7);
  const maxBlockCap = normalizedFase === 'fase-a' ? 14 : (normalizedFase === 'fase-b' ? 16 : 18);

  const stories = RANDOM_STORIES[normalizedFase] || RANDOM_STORIES['fase-b'];
  const meta = stories[randomInt(stories.length)];
  _randomLevelCounter += 1;
  const randomId = `rand-${normalizedFase}-${Date.now().toString(36)}-${_randomLevelCounter}`;

  const MAX_ATTEMPTS = 28;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const candidate = carveRandomCandidate(dim, allowJump, targetStars, targetSteps);
    if (!candidate) continue;

    // Pastikan start berada di '.'
    if (candidate.grid[candidate.start.r][candidate.start.c] !== '.') continue;

    const optimalSolution = solveRobotGridOptimal(
      candidate.grid,
      dim,
      dim,
      candidate.start,
      allowedCommands,
      maxBlockCap
    );

    if (!optimalSolution || optimalSolution.length < minOptimalBlocks) continue;

    const optimalBlocks = optimalSolution.length;
    const maxBlocks = Math.min(26, optimalBlocks + (normalizedFase === 'fase-a' ? 5 : 6));

    const levelObj = {
      id: randomId,
      fase: normalizedFase,
      number: 99,
      title: meta.title,
      story: meta.story,
      conceptTag: meta.conceptTag,
      conceptHint: meta.conceptHint,
      rows: dim,
      cols: dim,
      grid: candidate.grid,
      start: candidate.start,
      allowedCommands,
      maxBlocks,
      optimalBlocks,
      sampleSolution: optimalSolution,
      isRandom: true,
    };

    const sim = simulateRobotProgram(levelObj, optimalSolution);
    if (sim.won && sim.collectedAllStars && !sim.crashed && sim.starRating === 3) {
      return levelObj;
    }
  }

  // Fallback terjamin: rotasi acak 90°/180°/270° dari level terkurasi fase terkait + verifikasi BFS
  const pool = getRobotLevelsByFase(normalizedFase);
  const template = pool[randomInt(pool.length)] || ROBOT_LEVELS[0];
  const rotated = rotateLevel90CW(template.grid, template.start, 1 + randomInt(3));
  const fallbackSolution =
    solveRobotGridOptimal(rotated.grid, dim, dim, rotated.start, allowedCommands, 24) ||
    [...template.sampleSolution];
  const optimalBlocks = fallbackSolution.length;
  const maxBlocks = Math.max(template.maxBlocks, optimalBlocks + 5);

  return {
    id: randomId,
    fase: normalizedFase,
    number: 99,
    title: meta.title,
    story: meta.story,
    conceptTag: meta.conceptTag,
    conceptHint: meta.conceptHint,
    rows: dim,
    cols: dim,
    grid: rotated.grid,
    start: rotated.start,
    allowedCommands,
    maxBlocks,
    optimalBlocks,
    sampleSolution: fallbackSolution,
    isRandom: true,
  };
}
