/**
 * puzzle-race.js — Game 4: Peta Buta, Anatomi & 10 Set Puzzle Visual SD (Split-Screen Race)
 * Mode balapan simultan Tim Merah vs Tim Biru dengan 10 set visual Kurikulum Merdeka SD,
 * latar SVG penuh warna, multi-touch Drag-and-Drop + Tap + Keyboard, Mode Tantangan Clue
 * (Lokasi vs Fungsi HOTS), Kartu Fakta Seru + suara Web Speech, dan podium juara TV.
 */

import { sfx, launchConfetti } from './audio.js';
import {
  escapeArcadeHtml,
  renderMascot,
  spawnBurst,
  spawnFloatText,
  renderVictoryPodium,
  cleanupArcadeFx,
} from './arcade-fx.js';

const escapeHtml = escapeArcadeHtml;

const PUZZLE_SETS = {
  peta: {
    title: 'Peta Kepulauan Indonesia',
    shortTitle: 'Peta Nusantara',
    icon: '🗺️',
    fase: 'Fase B–C',
    mapel: 'IPAS · Geografi',
    group: 'utama',
    canvasBg: '#0ea5e9',
    slots: [
      {
        id: 'sumatera',
        name: 'Sumatera',
        targetClue: 'Pulau Barat Laut',
        functionClue: 'Pulau barat dengan Danau Toba & Hutan Leuser',
        funFact: 'Pulau Sumatera memiliki Danau Toba, danau vulkanik terbesar di dunia, serta habitat harimau dan orangutan Sumatera!',
        icon: '🏝️',
        x: 13, y: 38, w: 76, color: '#10b981',
      },
      {
        id: 'jawa',
        name: 'Jawa',
        targetClue: 'Pulau Selatan',
        functionClue: 'Pulau terpadat lokasi Candi Borobudur & Gunung Bromo',
        funFact: 'Pulau Jawa memiliki tanah vulkanik sangat subur dan banyak warisan budaya seperti Candi Borobudur dan Prambanan!',
        icon: '🏛️',
        x: 26, y: 78, w: 74, color: '#f59e0b',
      },
      {
        id: 'kalimantan',
        name: 'Kalimantan',
        targetClue: 'Pulau Tengah (Borneo)',
        functionClue: 'Paru-paru dunia dengan Sungai Kapuas terpanjang',
        funFact: 'Sungai Kapuas di Kalimantan Barat panjangnya lebih dari 1.143 km dan menjadi sungai terpanjang di Indonesia!',
        icon: '🌳',
        x: 37, y: 24, w: 78, color: '#06b6d4',
      },
      {
        id: 'sulawesi',
        name: 'Sulawesi',
        targetClue: 'Bentuk Huruf K',
        functionClue: 'Pulau mirip huruf K, habitat anoa dan burung maleo',
        funFact: 'Bentuk Pulau Sulawesi yang unik seperti huruf K membuatnya kaya teluk, terumbu karang, dan satwa endemik tarsius!',
        icon: '🐬',
        x: 59, y: 44, w: 76, color: '#8b5cf6',
      },
      {
        id: 'nusatenggara',
        name: 'Bali & Nusra',
        targetClue: 'Kepulauan Tenggara',
        functionClue: 'Gugusan pulau bahari & habitat kadal raksasa Komodo',
        funFact: 'Komodo di Nusa Tenggara Timur adalah kadal terbesar di dunia yang hidup alami hanya di kepulauan Indonesia!',
        icon: '🏖️',
        x: 54, y: 82, w: 78, color: '#ec4899',
      },
      {
        id: 'maluku',
        name: 'Kep. Maluku',
        targetClue: 'Kepulauan Rempah',
        functionClue: 'Gugusan pulau penghasil cengkih dan pala Nusantara',
        funFact: 'Kepulauan Maluku sejak dahulu terkenal ke seluruh dunia sebagai Kepulauan Rempah penghasil cengkih dan pala!',
        icon: '⛵',
        x: 75, y: 20, w: 76, color: '#14b8a6',
      },
      {
        id: 'papua',
        name: 'Papua',
        targetClue: 'Ujung Timur Nusantara',
        functionClue: 'Pulau timur rumah Cenderawasih & Puncak Jaya bersalju',
        funFact: 'Puncak Jaya di Papua adalah gunung tertinggi di Indonesia yang punya salju abadi meski dekat garis khatulistiwa!',
        icon: '🦅',
        x: 87, y: 62, w: 76, color: '#f43f5e',
      },
    ],
  },

  anatomi: {
    title: 'Anatomi Organ Tubuh Manusia',
    shortTitle: 'Anatomi Tubuh',
    icon: '🫀',
    fase: 'Fase B–C',
    mapel: 'IPAS · Biologi',
    group: 'utama',
    canvasBg: '#f0f9ff',
    // Posisi anatomis standar menghadap pengamat: sisi kanan tubuh di kiri gambar (x < 50), sisi kiri tubuh di kanan gambar (x > 50)
    slots: [
      {
        id: 'otak',
        name: 'Otak (Berpikir)',
        targetClue: 'Rongga Kepala',
        functionClue: 'Pusat kendali berpikir, belajar, & mengatur gerak tubuh',
        funFact: 'Otak manusia bekerja nonstop bahkan saat kita tidur, mengirim jutaan sinyal listrik ke seluruh tubuh setiap detik!',
        icon: '🧠',
        x: 50, y: 17, w: 80, color: '#ec4899',
      },
      {
        id: 'paruparu',
        name: 'Paru-paru (Napas)',
        targetClue: 'Rongga Dada Kanan',
        functionClue: 'Organ bernapas penghirup oksigen & pelepas karbon dioksida',
        funFact: 'Dalam sehari kita bernapas sekitar 20.000 kali! Paru-paru kiri sedikit lebih kecil agar memberi ruang untuk jantung.',
        icon: '🫁',
        x: 28, y: 39, w: 80, color: '#06b6d4',
      },
      {
        id: 'jantung',
        name: 'Jantung (Darah)',
        targetClue: 'Dada Kiri Tubuh',
        functionClue: 'Pompa otot pengalir darah kaya oksigen ke seluruh tubuh',
        funFact: 'Ukuran jantung kira-kira sebesar kepalan tanganmu sendiri dan berdetak sekitar 100.000 kali setiap hari!',
        icon: '❤️',
        x: 72, y: 39, w: 80, color: '#f43f5e',
      },
      {
        id: 'hati',
        name: 'Hati (Racun)',
        targetClue: 'Perut Kanan Atas',
        functionClue: 'Penetral racun, penyimpan energi, & penghasil empedu',
        funFact: 'Hati adalah organ dalam terbesar di tubuh manusia yang hebat menyaring zat berbahaya dari makanan dan minuman!',
        icon: '🟤',
        x: 28, y: 61, w: 78, color: '#8b5cf6',
      },
      {
        id: 'lambung',
        name: 'Lambung (Cerna)',
        targetClue: 'Perut Kiri Tubuh',
        functionClue: 'Kantong otot pengaduk makanan dengan enzim & asam cerna',
        funFact: 'Dinding lambung dilapisi lendir pelindung khusus agar asam pencerna makanan tidak melukai lambung kita sendiri!',
        icon: '🥣',
        x: 72, y: 61, w: 80, color: '#f59e0b',
      },
      {
        id: 'usus',
        name: 'Usus (Nutrisi)',
        targetClue: 'Bawah Rongga Perut',
        functionClue: 'Saluran panjang penyerap sari makanan dan air bagi tubuh',
        funFact: 'Jika direntangkan lurus, panjang usus halus dan usus besar manusia bisa mencapai lebih dari 7 meter di dalam perut!',
        icon: '🌀',
        x: 50, y: 83, w: 80, color: '#10b981',
      },
    ],
  },

  tatasurya: {
    title: 'Tata Surya & Urutan 8 Planet',
    shortTitle: 'Tata Surya',
    icon: '🪐',
    fase: 'Fase C',
    mapel: 'IPAS · Antariksa',
    group: 'utama',
    canvasBg: '#0f172a',
    slots: [
      {
        id: 'matahari',
        name: 'Matahari',
        targetClue: 'Pusat Tata Surya',
        functionClue: 'Bintang raksasa sumber cahaya dan panas utama planet',
        funFact: 'Matahari adalah bintang terdekat dengan Bumi! Cahayanya butuh sekitar 8 menit untuk sampai ke halaman sekolah kita.',
        icon: '☀️',
        x: 11, y: 50, w: 66, color: '#f59e0b',
      },
      {
        id: 'merkurius',
        name: 'Merkurius',
        targetClue: 'Orbit 1 · Terdekat',
        functionClue: 'Planet terkecil terdekat Matahari tanpa satelit alami',
        funFact: 'Merkurius mengelilingi Matahari paling cepat, hanya 88 hari Bumi untuk satu tahun penuh di sana!',
        icon: '🪨',
        x: 20, y: 24, w: 68, color: '#94a3b8',
      },
      {
        id: 'venus',
        name: 'Venus',
        targetClue: 'Orbit 2 · Kejora',
        functionClue: 'Planet terpanas yang bersinar terang saat fajar & senja',
        funFact: 'Venus berputar dari timur ke barat—kebalikan dari Bumi—sehingga di sana Matahari terbit dari arah barat!',
        icon: '🟡',
        x: 23, y: 76, w: 68, color: '#eab308',
      },
      {
        id: 'bumi',
        name: 'Bumi',
        targetClue: 'Orbit 3 · Hidup',
        functionClue: 'Planet biru kaya air cair dan oksigen tempat kita hidup',
        funFact: 'Sekitar 71% permukaan Bumi tertutup lautan air, membuat Bumi tampak biru berkilau seperti kelereng dari antariksa!',
        icon: '🌍',
        x: 42, y: 24, w: 68, color: '#0ea5e9',
      },
      {
        id: 'mars',
        name: 'Mars',
        targetClue: 'Orbit 4 · Merah',
        functionClue: 'Planet berdebu besi kemerahan lokasi gunung Olympus Mons',
        funFact: 'Warna merah Planet Mars berasal dari debu karat besi yang menyelimuti permukaan batu dan kawahnya!',
        icon: '🔴',
        x: 45, y: 76, w: 68, color: '#ef4444',
      },
      {
        id: 'jupiter',
        name: 'Jupiter',
        targetClue: 'Orbit 5 · Terbesar',
        functionClue: 'Raksasa gas terbesar dengan badai Bintik Merah Raksasa',
        funFact: 'Jupiter sangat besar hingga lebih dari 1.300 bola seukuran Bumi bisa masuk ke dalamnya!',
        icon: '🪐',
        x: 64, y: 24, w: 70, color: '#d97706',
      },
      {
        id: 'saturnus',
        name: 'Saturnus',
        targetClue: 'Orbit 6 · Cincin',
        functionClue: 'Raksasa gas bercincin terang dari jutaan es dan batuan',
        funFact: 'Cincin Saturnus tampak megah dan sangat lebar, tersusun dari jutaan potongan es berkilau yang mengorbit planet!',
        icon: '💫',
        x: 67, y: 76, w: 70, color: '#a855f7',
      },
      {
        id: 'uranus',
        name: 'Uranus',
        targetClue: 'Orbit 7 · Es Biru',
        functionClue: 'Raksasa es biru kehijauan yang berputar miring berguling',
        funFact: 'Sumbu putar Uranus miring sekitar 98 derajat sehingga planet es ini seperti roda yang berguling mengelilingi Matahari!',
        icon: '🧊',
        x: 86, y: 24, w: 68, color: '#06b6d4',
      },
      {
        id: 'neptunus',
        name: 'Neptunus',
        targetClue: 'Orbit 8 · Terjauh',
        functionClue: 'Planet biru tua terjauh dengan angin supersonik terkencang',
        funFact: 'Neptunus butuh 165 tahun Bumi untuk satu kali mengelilingi Matahari dan punya angin terkencang di Tata Surya!',
        icon: '🌊',
        x: 89, y: 76, w: 70, color: '#2563eb',
      },
    ],
  },

  pancasila: {
    title: 'Simbol 5 Sila Pancasila',
    shortTitle: 'Perisai Pancasila',
    icon: '🦅',
    fase: 'Fase A–C',
    mapel: 'Pendidikan Pancasila',
    group: 'utama',
    canvasBg: '#7f1d1d',
    // Posisi resmi perisai Garuda Pancasila (UU No. 24 Tahun 2009 Pasal 46-48, perspektif pengamat):
    // Tengah: Bintang (Sila 1), Kanan Bawah: Rantai (Sila 2), Kanan Atas: Beringin (Sila 3),
    // Kiri Atas: Kepala Banteng (Sila 4), Kiri Bawah: Padi & Kapas (Sila 5)
    slots: [
      {
        id: 'bintang',
        name: 'Sila 1: Bintang',
        targetClue: 'Perisai Tengah · Ketuhanan YME',
        functionClue: 'Rajin beribadah, bersyukur, & menghormati agama teman',
        funFact: 'Bintang emas bersudut lima di tengah perisai hitam melambangkan cahaya rohani Tuhan Yang Maha Esa bagi bangsa Indonesia!',
        icon: '⭐',
        x: 50, y: 50, w: 88, color: '#f59e0b',
      },
      {
        id: 'rantai',
        name: 'Sila 2: Rantai',
        targetClue: 'Kanan Bawah · Kemanusiaan Adil',
        functionClue: 'Saling menolong, bersikap sopan, & tidak membeda-bedakan',
        funFact: 'Rantai emas terdiri dari mata rantai persegi dan bulat yang saling terkait erat, melambangkan ikatan kemanusiaan!',
        icon: '⛓️',
        x: 76, y: 74, w: 88, color: '#eab308',
      },
      {
        id: 'beringin',
        name: 'Sila 3: Beringin',
        targetClue: 'Kanan Atas · Persatuan Indonesia',
        functionClue: 'Cinta tanah air, bangga budaya bangsa, & hidup rukun',
        funFact: 'Pohon beringin rindang berakar gantung banyak melambangkan beragam suku dan budaya yang bernaung dalam satu Indonesia!',
        icon: '🌳',
        x: 76, y: 26, w: 88, color: '#10b981',
      },
      {
        id: 'banteng',
        name: 'Sila 4: Banteng',
        targetClue: 'Kiri Atas · Kerakyatan & Musyawarah',
        functionClue: 'Berani berpendapat, mau mendengar, & bermusyawarah kelas',
        funFact: 'Banteng adalah hewan sosial yang suka berkumpul dan kuat bersama, mencerminkan semangat musyawarah mufakat!',
        icon: '🐂',
        x: 24, y: 26, w: 88, color: '#ef4444',
      },
      {
        id: 'padikapas',
        name: 'Sila 5: Padi Kapas',
        targetClue: 'Kiri Bawah · Keadilan Sosial',
        functionClue: 'Berbagi adil, gotong royong, & hidup hemat tidak boros',
        funFact: 'Padi melambangkan pangan dan kapas melambangkan sandang—kebutuhan pokok agar seluruh rakyat hidup makmur dan adil!',
        icon: '🌾',
        x: 24, y: 74, w: 88, color: '#06b6d4',
      },
    ],
  },

  daurair: {
    title: 'Daur Air & Siklus Hujan',
    shortTitle: 'Daur Air',
    icon: '🌧️',
    fase: 'Fase B–C',
    mapel: 'IPAS · Bumi',
    group: 'utama',
    canvasBg: '#bae6fd',
    slots: [
      {
        id: 'matahari',
        name: 'Matahari',
        targetClue: 'Sumber Energi Panas',
        functionClue: 'Memanaskan air laut & sungai agar memulai siklus hujan',
        funFact: 'Tanpa energi panas dari sinar Matahari, air di permukaan Bumi tidak akan menguap membentuk awan hujan!',
        icon: '☀️',
        x: 16, y: 22, w: 84, color: '#f59e0b',
      },
      {
        id: 'evaporasi',
        name: 'Evaporasi',
        targetClue: 'Penguapan Air Laut',
        functionClue: 'Air cair berubah menjadi uap air lalu naik ke langit',
        funFact: 'Selain dari laut dan sungai, daun tumbuhan juga melepas uap air ke udara dalam proses yang disebut transpirasi!',
        icon: '♨️',
        x: 26, y: 74, w: 86, color: '#06b6d4',
      },
      {
        id: 'kondensasi',
        name: 'Kondensasi',
        targetClue: 'Pembentukan Awan',
        functionClue: 'Uap air mendingin di langit lalu menggumpal jadi awan',
        funFact: 'Udara di langit tinggi sangat dingin, membuat uap air berubah menjadi jutaan tetes kecil pembentuk awan putih!',
        icon: '☁️',
        x: 50, y: 22, w: 88, color: '#6366f1',
      },
      {
        id: 'presipitasi',
        name: 'Presipitasi',
        targetClue: 'Turunnya Air Hujan',
        functionClue: 'Tetesan awan menjadi berat lalu jatuh sebagai air hujan',
        funFact: 'Air hujan yang turun hari ini adalah air yang terus berputar dalam daur air Bumi sejak jutaan tahun lalu!',
        icon: '🌧️',
        x: 78, y: 34, w: 78, color: '#2563eb',
      },
      {
        id: 'infiltrasi',
        name: 'Infiltrasi',
        targetClue: 'Penyerapan ke Tanah',
        functionClue: 'Air hujan meresap ke pori tanah & akar jadi air bersih',
        funFact: 'Menanam pohon dan membuat lubang biopori membantu infiltrasi agar tanah menyimpan air bersih dan mencegah banjir!',
        icon: '💧',
        x: 82, y: 78, w: 78, color: '#10b981',
      },
    ],
  },

  tumbuhan: {
    title: 'Bagian Tumbuhan & Fungsinya',
    shortTitle: 'Bagian Tumbuhan',
    icon: '🌱',
    fase: 'Fase A–B',
    mapel: 'IPAS · Hayati',
    group: 'baru',
    canvasBg: '#e0f2fe',
    slots: [
      {
        id: 'bunga',
        name: 'Bunga',
        targetClue: 'Pucuk Atas · Mekar',
        functionClue: 'Alat perkembangbiakan penarik lebah untuk penyerbukan',
        funFact: 'Warna cerah dan aroma harum bunga menarik kupu-kupu dan lebah untuk membantu proses penyerbukan!',
        icon: '🌸',
        x: 50, y: 18, w: 76, color: '#ec4899',
      },
      {
        id: 'daun',
        name: 'Daun',
        targetClue: 'Cabang Kiri · Hijau',
        functionClue: 'Dapur fotosintesis pengolah cahaya matahari jadi makanan',
        funFact: 'Zat hijau daun bernama klorofil! Saat berfotosintesis, daun menghasilkan oksigen segar untuk kita bernapas.',
        icon: '🍃',
        x: 20, y: 40, w: 76, color: '#10b981',
      },
      {
        id: 'buah',
        name: 'Buah',
        targetClue: 'Cabang Kanan · Matang',
        functionClue: 'Pelindung biji & tempat menyimpan cadangan makanan',
        funFact: 'Buah yang manis dan berwarna cerah melindungi biji di dalamnya sekaligus memberi vitamin sehat bagi murid!',
        icon: '🍎',
        x: 80, y: 40, w: 76, color: '#f97316',
      },
      {
        id: 'batang',
        name: 'Batang',
        targetClue: 'Tengah Tegak · Penopang',
        functionClue: 'Menegakkan tumbuhan & menyalurkan air dari akar ke daun',
        funFact: 'Di dalam batang terdapat pembuluh halus bagaikan sedotan mikro yang mengantarkan air ke puncak pohon!',
        icon: '🪵',
        x: 50, y: 54, w: 76, color: '#84cc16',
      },
      {
        id: 'biji',
        name: 'Biji',
        targetClue: 'Dalam Buah · Calon Tunas',
        functionClue: 'Bakal tumbuhan baru yang berkecambah saat disiram air',
        funFact: 'Di dalam sebutir biji kecil tersimpan calon akar, calon daun, dan bekal makanan awal untuk tumbuh jadi tunas!',
        icon: '🌰',
        x: 80, y: 78, w: 76, color: '#eab308',
      },
      {
        id: 'akar',
        name: 'Akar',
        targetClue: 'Bawah Tanah · Menancap',
        functionClue: 'Menyerap air & mineral tanah serta mengokohkan pohon',
        funFact: 'Akar tumbuhan bisa berbentuk serabut seperti padi atau tunggang kokoh seperti pohon mangga dan jambu!',
        icon: '🌿',
        x: 24, y: 80, w: 76, color: '#b45309',
      },
    ],
  },

  rantaimakanan: {
    title: 'Rantai Makanan Sawah',
    shortTitle: 'Rantai Makanan',
    icon: '🌾',
    fase: 'Fase B–C',
    mapel: 'IPAS · Ekosistem',
    group: 'baru',
    canvasBg: '#fef9c3',
    slots: [
      {
        id: 'matahari',
        name: 'Matahari',
        targetClue: 'Sumber Energi Awal',
        functionClue: 'Pemasok energi cahaya pertama agar tumbuhan berfotosintesis',
        funFact: 'Hampir semua energi dalam rantai makanan di Bumi bermula dari sinar Matahari yang ditangkap tumbuhan hijau!',
        icon: '☀️',
        x: 14, y: 22, w: 74, color: '#f59e0b',
      },
      {
        id: 'padi',
        name: 'Padi',
        targetClue: 'Produsen · Sawah',
        functionClue: 'Penghasil makanan sendiri di awal rantai makanan sawah',
        funFact: 'Padi adalah produsen utama ekosistem sawah yang bulir berasnya menjadi makanan pokok sebagian besar rakyat Indonesia!',
        icon: '🌾',
        x: 40, y: 22, w: 72, color: '#84cc16',
      },
      {
        id: 'belalang',
        name: 'Belalang',
        targetClue: 'Konsumen I · Herbivora',
        functionClue: 'Serangga pemakan daun padi sebagai konsumen tingkat 1',
        funFact: 'Belalang punya kaki belakang kuat seperti pegas yang mampu melompat hingga 20 kali panjang tubuhnya sendiri!',
        icon: '🦗',
        x: 66, y: 22, w: 76, color: '#10b981',
      },
      {
        id: 'katak',
        name: 'Katak',
        targetClue: 'Konsumen II · Amfibi',
        functionClue: 'Pemangsa serangga belalang penjaga populasi hama sawah',
        funFact: 'Katak membantu petani secara alami karena lidahnya yang lengket dapat menangkap banyak serangga hama dalam sekejap!',
        icon: '🐸',
        x: 87, y: 46, w: 74, color: '#06b6d4',
      },
      {
        id: 'ular',
        name: 'Ular',
        targetClue: 'Konsumen III · Karnivora',
        functionClue: 'Reptil sawah pemangsa katak dan tikus penjaga ekosistem',
        funFact: 'Ular sawah berperan penting menjaga keseimbangan alam dengan mengendalikan jumlah katak dan tikus di sawah!',
        icon: '🐍',
        x: 72, y: 78, w: 74, color: '#8b5cf6',
      },
      {
        id: 'elang',
        name: 'Elang',
        targetClue: 'Konsumen Puncak',
        functionClue: 'Burung pemangsa di puncak rantai makanan bermata tajam',
        funFact: 'Mata burung elang sangat tajam hingga mampu melihat mangsa kecil dari ketinggian ratusan meter di langit!',
        icon: '🦅',
        x: 45, y: 78, w: 74, color: '#ef4444',
      },
      {
        id: 'jamur',
        name: 'Jamur',
        targetClue: 'Pengurai · Tanah Subur',
        functionClue: 'Menguraikan sisa makhluk hidup jadi zat hara penyubur tanah',
        funFact: 'Jamur dan bakteri pengurai adalah pahlawan daur ulang alam yang mengembalikan nutrisi ke tanah untuk padi!',
        icon: '🍄',
        x: 17, y: 74, w: 74, color: '#d97706',
      },
    ],
  },

  metamorfosis: {
    title: 'Metamorfosis Kupu-Kupu',
    shortTitle: 'Metamorfosis',
    icon: '🦋',
    fase: 'Fase A–B',
    mapel: 'IPAS · Daur Hidup',
    group: 'baru',
    canvasBg: '#ecfdf5',
    slots: [
      {
        id: 'telur',
        name: 'Telur',
        targetClue: 'Tahap 1 · Bawah Daun',
        functionClue: 'Tahap awal mungil yang diletakkan induk kupu-kupu di daun',
        funFact: 'Induk kupu-kupu menempelkan telur di daun kesukaan ulat agar begitu menetas langsung mendapat makanan segar!',
        icon: '🥚',
        x: 24, y: 26, w: 92, color: '#f59e0b',
      },
      {
        id: 'ulat',
        name: 'Ulat (Larva)',
        targetClue: 'Tahap 2 · Pemakan Daun',
        functionClue: 'Fase makan daun dengan lahap & berganti kulit agar besar',
        funFact: 'Selama menjadi ulat (larva), berat tubuhnya bisa bertambah hingga ribuan kali lipat sebelum berkepompong!',
        icon: '🐛',
        x: 76, y: 26, w: 92, color: '#10b981',
      },
      {
        id: 'kepompong',
        name: 'Kepompong (Pupa)',
        targetClue: 'Tahap 3 · Gantung Ranting',
        functionClue: 'Fase tenang dalam selubung sambil membentuk sayap indah',
        funFact: 'Meski tampak diam menggantung di ranting, di dalam kepompong terjadi perubahan hebat membentuk sayap dan antena!',
        icon: '🫛',
        x: 76, y: 74, w: 94, color: '#8b5cf6',
      },
      {
        id: 'kupukupu',
        name: 'Kupu-Kupu Dewasa',
        targetClue: 'Tahap 4 · Bersayap Indah',
        functionClue: 'Fase dewasa pengisap nektar yang membantu penyerbukan bunga',
        funFact: 'Kupu-kupu mengecap rasa manis nektar bunga menggunakan sensor halus yang terdapat di ujung kakinya!',
        icon: '🦋',
        x: 24, y: 74, w: 94, color: '#ec4899',
      },
    ],
  },

  bangun: {
    title: 'Bangun Datar & Ruang',
    shortTitle: 'Bangun Datar/Ruang',
    icon: '📐',
    fase: 'Fase A–C',
    mapel: 'Matematika · Geometri',
    group: 'baru',
    canvasBg: '#f8fafc',
    slots: [
      {
        id: 'segitiga',
        name: 'Segitiga',
        targetClue: 'Datar 2D · 3 Sisi',
        functionClue: 'Bangun datar dengan 3 sisi lurus dan 3 titik sudut',
        funFact: 'Bentuk segitiga sangat kokoh dan tidak mudah goyah, sehingga banyak dipakai pada rangka jembatan dan atap rumah!',
        icon: '🔺',
        x: 20, y: 27, w: 84, color: '#ef4444',
      },
      {
        id: 'persegi',
        name: 'Persegi',
        targetClue: 'Datar 2D · 4 Sisi Sama',
        functionClue: 'Bangun datar dengan 4 sisi sama panjang & 4 sudut siku-siku',
        funFact: 'Papan catur, ubin lantai keramik, dan kertas origami adalah contoh benda berbentuk persegi di sekitar kita!',
        icon: '🟦',
        x: 50, y: 27, w: 84, color: '#3b82f6',
      },
      {
        id: 'lingkaran',
        name: 'Lingkaran',
        targetClue: 'Datar 2D · Sisi Lengkung',
        functionClue: 'Bangun datar bundar sempurna tanpa memiliki titik sudut',
        funFact: 'Karena tidak punya sudut yang mengganjal, roda sepeda dan jam dinding dibuat melingkar agar berputar mulus!',
        icon: '🟢',
        x: 80, y: 27, w: 84, color: '#10b981',
      },
      {
        id: 'kubus',
        name: 'Kubus',
        targetClue: 'Ruang 3D · Seperti Dadu',
        functionClue: 'Bangun ruang punya 6 sisi persegi sama besar & 12 rusuk sama',
        funFact: 'Dadu ular tangga dan mainan kubus rubik adalah contoh nyata bangun ruang kubus yang mudah dikenali murid!',
        icon: '🎲',
        x: 20, y: 74, w: 84, color: '#f59e0b',
      },
      {
        id: 'balok',
        name: 'Balok',
        targetClue: 'Ruang 3D · Seperti Kotak',
        functionClue: 'Bangun ruang 6 sisi persegi panjang yang berhadapan sama besar',
        funFact: 'Kotak pensil, penghapus, buku pelajaran, dan lemari kelas adalah contoh bangun ruang balok di sekolah!',
        icon: '📦',
        x: 50, y: 74, w: 84, color: '#8b5cf6',
      },
      {
        id: 'tabung',
        name: 'Tabung',
        targetClue: 'Ruang 3D · Alas Bundar',
        functionClue: 'Bangun ruang beralas & tutup lingkaran dengan selimut lengkung',
        funFact: 'Botol minum, celengan silinder, dan drum kentongan adalah contoh bangun ruang tabung di kehidupan sehari-hari!',
        icon: '🥫',
        x: 80, y: 74, w: 84, color: '#06b6d4',
      },
    ],
  },

  rumahadat: {
    title: 'Rumah Adat Nusantara',
    shortTitle: 'Rumah Adat',
    icon: '🏛️',
    fase: 'Fase B–C',
    mapel: 'Pancasila · Budaya',
    group: 'baru',
    canvasBg: '#0284c7',
    slots: [
      {
        id: 'gadang',
        name: 'Rumah Gadang',
        targetClue: 'Sumatera Barat · Gonjong',
        functionClue: 'Rumah Minangkabau beratap runcing mirip tanduk kerbau',
        funFact: 'Atap gonjong Rumah Gadang yang menjulang tajam dirancang agar air hujan deras cepat mengalir turun!',
        icon: '🏯',
        x: 15, y: 34, w: 78, color: '#ef4444',
      },
      {
        id: 'joglo',
        name: 'Rumah Joglo',
        targetClue: 'Jawa Tengah & DIY',
        functionClue: 'Rumah adat Jawa beratap bertingkat dengan 4 tiang soko guru',
        funFact: 'Bagian depan Rumah Joglo disebut pendopo yang luas dan terbuka untuk menyambut tamu serta bermusyawarah!',
        icon: '🏠',
        x: 26, y: 76, w: 76, color: '#f59e0b',
      },
      {
        id: 'panjang',
        name: 'Rumah Panjang',
        targetClue: 'Kalimantan · Panggung',
        functionClue: 'Rumah panggung panjang khas Dayak tempat tinggal bersama',
        funFact: 'Rumah Panjang (Betang) berdiri tinggi di atas tiang kayu ulin yang kuat untuk menghindari banjir sungai!',
        icon: '🪵',
        x: 44, y: 24, w: 78, color: '#10b981',
      },
      {
        id: 'gapurabali',
        name: 'Gapura Bali',
        targetClue: 'Bali · Candi Bentar',
        functionClue: 'Gerbang belah simetris khas arsitektur rumah adat Bali',
        funFact: 'Rumah adat Bali punya beberapa bangunan bale terpisah dengan gerbang Candi Bentar berukiran batu yang megah!',
        icon: '⛩️',
        x: 54, y: 78, w: 78, color: '#ec4899',
      },
      {
        id: 'tongkonan',
        name: 'Tongkonan',
        targetClue: 'Sulawesi Selatan · Toraja',
        functionClue: 'Rumah adat Toraja beratap melengkung panjang seperti perahu',
        funFact: 'Rumah Tongkonan selalu menghadap ke utara dan dihiasi ukiran bermotif alam berwarna merah, hitam, kuning, dan putih!',
        icon: '⛵',
        x: 70, y: 26, w: 78, color: '#8b5cf6',
      },
      {
        id: 'honai',
        name: 'Rumah Honai',
        targetClue: 'Papua · Atap Kubah Jerami',
        functionClue: 'Rumah bundar beratap jerami tebal penahan dingin pegunungan',
        funFact: 'Bentuk bundar dan atap jerami tebal Rumah Honai menjaga udara di dalamnya tetap hangat di pegunungan Papua!',
        icon: '🛖',
        x: 86, y: 62, w: 76, color: '#06b6d4',
      },
    ],
  },
};

let currentTheme = 'peta';
let clueMode = 'lokasi'; // 'lokasi' | 'fungsi'
let isPaused = false;
let isGameOver = false;
let roundStartTime = 0;
let lastFunFact = null;

let puzzleAbortController = null;
const _pendingTimeouts = new Set();
const activeDrags = new Map();

let teamState = {
  red: { placed: new Set(), selectedPiece: null, order: [], streak: 0, mistakes: 0 },
  blue: { placed: new Set(), selectedPiece: null, order: [], streak: 0, mistakes: 0 },
};

function schedulePuzzleTimeout(fn, delayMs) {
  const id = setTimeout(() => {
    _pendingTimeouts.delete(id);
    try { fn(); } catch (_) {}
  }, delayMs);
  _pendingTimeouts.add(id);
  return id;
}

function clearPuzzleTimeouts() {
  for (const id of _pendingTimeouts) {
    clearTimeout(id);
  }
  _pendingTimeouts.clear();
}

function shuffleSlots(slots) {
  const arr = slots.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  if (arr.length >= 3 && arr.every((s, idx) => s.id === slots[idx].id)) {
    const first = arr[0];
    arr[0] = arr[1];
    arr[1] = first;
  }
  return arr;
}

function getSlotById(theme, slotId) {
  if (!theme || !slotId) return null;
  return theme.slots.find((s) => s.id === slotId) || null;
}

function getClueText(slot) {
  if (!slot) return 'Target';
  return clueMode === 'fungsi'
    ? (slot.functionClue || slot.targetClue || 'Target')
    : (slot.targetClue || 'Target');
}

function cancelDrag(pointerId) {
  const drag = activeDrags.get(pointerId);
  if (!drag) return;
  activeDrags.delete(pointerId);
  try {
    if (drag.pieceEl && typeof drag.pieceEl.releasePointerCapture === 'function') {
      drag.pieceEl.releasePointerCapture(pointerId);
    }
  } catch (_) {}
  if (drag.pieceEl) {
    drag.pieceEl.style.opacity = '';
  }
  if (drag.ghostEl && drag.ghostEl.parentNode) {
    drag.ghostEl.remove();
  }
  if (drag.hoveredSlotEl) {
    setSlotHoverState(drag.hoveredSlotEl, false);
  }
}

function cancelAllDrags() {
  const ids = Array.from(activeDrags.keys());
  for (let i = 0; i < ids.length; i++) {
    cancelDrag(ids[i]);
  }
}

export function cleanupPuzzleRace() {
  clearPuzzleTimeouts();
  cancelAllDrags();
  if (puzzleAbortController) {
    puzzleAbortController.abort();
    puzzleAbortController = null;
  }
  if (sfx && typeof sfx.stopSpeech === 'function') {
    try { sfx.stopSpeech(); } catch (_) {}
  }
  cleanupArcadeFx();
  isPaused = false;
  isGameOver = false;
}

export const cleanup = cleanupPuzzleRace;

// =============================================================================
// Vivid Full-Color Illustrated Inline SVG Worlds (10 Sets, team-scoped IDs)
// =============================================================================

function getIllustratedBackdropSvg(themeKey, team) {
  const uid = `pz-${team}-${themeKey}`;

  switch (themeKey) {
    case 'peta':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-sea" x1="0" y1="0" x2="0.4" y2="1">
              <stop offset="0%" stop-color="#38bdf8"/>
              <stop offset="55%" stop-color="#0ea5e9"/>
              <stop offset="100%" stop-color="#0369a1"/>
            </linearGradient>
            <radialGradient id="${uid}-sun" cx="12%" cy="14%" r="36%">
              <stop offset="0%" stop-color="#fef08a" stop-opacity="0.5"/>
              <stop offset="100%" stop-color="#fef08a" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-sea)"/>
          <rect width="400" height="260" fill="url(#${uid}-sun)"/>
          <!-- Kilau ombak tropis -->
          <path d="M0 54 Q45 46 90 54 T180 54 T270 54 T360 54 T400 54" fill="none" stroke="#bae6fd" stroke-width="1.6" opacity="0.3"/>
          <path d="M0 168 Q50 160 100 168 T200 168 T300 168 T400 168" fill="none" stroke="#bae6fd" stroke-width="1.8" opacity="0.28"/>
          <path d="M0 228 Q40 220 80 228 T160 228 T240 228 T320 228 T400 228" fill="none" stroke="#e0f2fe" stroke-width="1.5" opacity="0.25"/>
          <!-- Garis Khatulistiwa 0 derajat -->
          <line x1="0" y1="114" x2="400" y2="114" stroke="#fef08a" stroke-width="1.6" stroke-dasharray="6 5" opacity="0.8"/>
          <rect x="8" y="99" width="76" height="13" rx="6" fill="#0c4a6e" fill-opacity="0.65"/>
          <text x="14" y="108" fill="#fef08a" font-size="8" font-weight="800" font-family="system-ui,sans-serif">Khatulistiwa 0°</text>
          <!-- Sumatera -->
          <path d="M20 42 L38 40 L60 72 L86 112 L94 148 L74 156 L50 124 L26 84 Z" fill="#34d399" stroke="#ecfdf5" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Jawa -->
          <path d="M88 182 L134 186 L168 194 L166 208 L122 204 L84 196 Z" fill="#fbbf24" stroke="#fffbeb" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Kalimantan -->
          <path d="M132 54 L178 44 L204 68 L198 118 L174 134 L138 126 L124 88 Z" fill="#22d3ee" stroke="#ecfeff" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Sulawesi (bentuk K khas) -->
          <path d="M224 72 L262 68 L266 80 L238 86 L246 108 L266 102 L270 116 L244 126 L252 154 L236 156 L228 126 L216 146 L206 138 L220 104 Z" fill="#a78bfa" stroke="#f5f3ff" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Bali & Nusa Tenggara -->
          <path d="M174 196 L190 198 L188 210 L172 208 Z M196 198 L222 200 L220 212 L195 210 Z M228 202 L254 206 L250 218 L226 214 Z" fill="#f472b6" stroke="#fdf2f8" stroke-width="2" stroke-linejoin="round"/>
          <!-- Kepulauan Maluku -->
          <path d="M280 56 L296 50 L302 72 L288 80 Z M276 92 L294 94 L290 110 L274 106 Z M304 82 L316 88 L308 102 L298 94 Z" fill="#2dd4bf" stroke="#f0fdfa" stroke-width="2" stroke-linejoin="round"/>
          <!-- Papua -->
          <path d="M312 126 L342 122 L382 138 L386 174 L356 178 L328 158 L308 144 Z" fill="#fb7185" stroke="#fff1f2" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Kompas Emas -->
          <g transform="translate(364 34)">
            <circle r="18" fill="#fffbeb" fill-opacity="0.92" stroke="#f59e0b" stroke-width="2.2"/>
            <polygon points="0,-13 3.5,0 0,13 -3.5,0" fill="#ef4444"/>
            <polygon points="-13,0 0,-3.5 13,0 0,3.5" fill="#0284c7"/>
            <text x="0" y="-14" text-anchor="middle" fill="#fef08a" font-size="8" font-weight="900">U</text>
          </g>
        </svg>
      `;

    case 'anatomi':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#e0f2fe"/>
              <stop offset="55%" stop-color="#f8fafc"/>
              <stop offset="100%" stop-color="#ecfeff"/>
            </linearGradient>
            <linearGradient id="${uid}-skin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fed7aa"/>
              <stop offset="100%" stop-color="#fdba74"/>
            </linearGradient>
            <linearGradient id="${uid}-body" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ffffff"/>
              <stop offset="100%" stop-color="#e0f2fe"/>
            </linearGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-bg)"/>
          <!-- Grid poster klinis ramah anak -->
          <g stroke="#bae6fd" stroke-width="0.8" opacity="0.55">
            <line x1="200" y1="10" x2="200" y2="250" stroke-dasharray="4 4"/>
            <line x1="20" y1="90" x2="380" y2="90"/>
            <line x1="20" y1="150" x2="380" y2="150"/>
          </g>
          <!-- Siluet ramah anak menghadap pengamat -->
          <!-- Telinga & Kepala -->
          <circle cx="170" cy="36" r="6" fill="url(#${uid}-skin)" stroke="#ea580c" stroke-width="1.6"/>
          <circle cx="230" cy="36" r="6" fill="url(#${uid}-skin)" stroke="#ea580c" stroke-width="1.6"/>
          <ellipse cx="200" cy="36" rx="28" ry="25" fill="url(#${uid}-skin)" stroke="#ea580c" stroke-width="2.2"/>
          <!-- Leher & Bahu & Torso -->
          <rect x="188" y="57" width="24" height="16" rx="6" fill="url(#${uid}-skin)"/>
          <path d="M138 82 Q165 66 200 68 Q235 66 262 82 L274 146 L254 150 L248 112 L248 228 Q200 242 152 228 L152 112 L146 150 L126 146 Z" fill="url(#${uid}-body)" stroke="#0284c7" stroke-width="2.4" stroke-linejoin="round"/>
          <!-- Ilustrasi organ lembut di dalam tubuh -->
          <!-- Otak -->
          <ellipse cx="200" cy="31" rx="18" ry="12" fill="#f9a8d4" stroke="#db2777" stroke-width="1.6" opacity="0.85"/>
          <!-- Paru-paru kanan & kiri -->
          <ellipse cx="180" cy="96" rx="15" ry="20" fill="#67e8f9" stroke="#0891b2" stroke-width="1.6" opacity="0.8"/>
          <ellipse cx="220" cy="96" rx="14" ry="19" fill="#67e8f9" stroke="#0891b2" stroke-width="1.6" opacity="0.8"/>
          <!-- Jantung di sisi kiri tubuh (kanan pengamat, x > 200) -->
          <path d="M214 94 C214 86, 226 86, 226 95 C226 104, 214 111, 212 113 C210 111, 198 104, 198 95 C198 86, 210 86, 214 94 Z" fill="#fb7185" stroke="#e11d48" stroke-width="1.6"/>
          <!-- Hati di perut kanan atas tubuh (kiri pengamat, x < 200) -->
          <path d="M164 134 Q188 124 202 136 Q196 154 166 150 Z" fill="#c4b5fd" stroke="#7c3aed" stroke-width="1.6" opacity="0.85"/>
          <!-- Lambung di perut kiri tubuh (kanan pengamat, x > 200) -->
          <path d="M208 134 Q232 132 232 150 Q230 164 212 160 Q202 154 208 134 Z" fill="#fcd34d" stroke="#d97706" stroke-width="1.6" opacity="0.88"/>
          <!-- Usus di perut bawah -->
          <path d="M168 182 Q200 172 232 182 Q236 196 200 198 Q164 200 168 214 Q200 224 232 214" fill="none" stroke="#34d399" stroke-width="10" stroke-linecap="round" opacity="0.72"/>
          <!-- Garis penunjuk putus-putus ke tiap slot -->
          <g stroke="#64748b" stroke-width="1.6" stroke-dasharray="4 3" stroke-linecap="round">
            <line x1="120" y1="101" x2="168" y2="96"/>
            <line x1="280" y1="101" x2="226" y2="98"/>
            <line x1="120" y1="158" x2="170" y2="144"/>
            <line x1="280" y1="158" x2="228" y2="148"/>
          </g>
          <!-- Label penanda sisi anatomis -->
          <rect x="12" y="236" width="114" height="18" rx="9" fill="#0284c7" fill-opacity="0.14" stroke="#38bdf8" stroke-width="1.2"/>
          <text x="69" y="248" text-anchor="middle" fill="#0369a1" font-size="9" font-weight="800" font-family="system-ui,sans-serif">← Sisi Kanan Tubuh</text>
          <rect x="274" y="236" width="114" height="18" rx="9" fill="#e11d48" fill-opacity="0.14" stroke="#fb7185" stroke-width="1.2"/>
          <text x="331" y="248" text-anchor="middle" fill="#be123c" font-size="9" font-weight="800" font-family="system-ui,sans-serif">Sisi Kiri Tubuh →</text>
        </svg>
      `;

    case 'tatasurya':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-sky" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#0f172a"/>
              <stop offset="50%" stop-color="#1e1b4b"/>
              <stop offset="100%" stop-color="#0c4a6e"/>
            </linearGradient>
            <radialGradient id="${uid}-sun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="55%" stop-color="#f59e0b"/>
              <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
            </radialGradient>
            <radialGradient id="${uid}-neb" cx="72%" cy="32%" r="42%">
              <stop offset="0%" stop-color="#a855f7" stop-opacity="0.28"/>
              <stop offset="100%" stop-color="#a855f7" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-sky)"/>
          <rect width="400" height="260" fill="url(#${uid}-neb)"/>
          <!-- Bintang berkilau -->
          <g fill="#fef9c3">
            <circle cx="26" cy="24" r="1.8"/><circle cx="72" cy="18" r="1.4"/><circle cx="118" cy="36" r="2"/>
            <circle cx="182" cy="18" r="1.5"/><circle cx="242" cy="26" r="2.1"/><circle cx="324" cy="20" r="1.7"/>
            <circle cx="374" cy="36" r="2"/><circle cx="34" cy="232" r="1.8"/><circle cx="110" cy="242" r="1.4"/>
            <circle cx="212" cy="236" r="2"/><circle cx="294" cy="242" r="1.6"/><circle cx="378" cy="226" r="2"/>
            <circle cx="152" cy="130" r="1.3"/><circle cx="266" cy="130" r="1.6"/><circle cx="352" cy="132" r="1.4"/>
          </g>
          <!-- Lintasan Orbit 8 Planet -->
          <g fill="none" stroke-dasharray="4 4" opacity="0.65">
            <ellipse cx="48" cy="130" rx="54" ry="74" stroke="#94a3b8" stroke-width="1.3"/>
            <ellipse cx="48" cy="130" rx="88" ry="90" stroke="#fde047" stroke-width="1.3"/>
            <ellipse cx="48" cy="130" rx="124" ry="102" stroke="#38bdf8" stroke-width="1.5"/>
            <ellipse cx="48" cy="130" rx="160" ry="112" stroke="#f87171" stroke-width="1.3"/>
            <ellipse cx="48" cy="130" rx="198" ry="120" stroke="#fb923c" stroke-width="1.5"/>
            <ellipse cx="48" cy="130" rx="236" ry="128" stroke="#c084fc" stroke-width="1.4"/>
            <ellipse cx="48" cy="130" rx="276" ry="136" stroke="#22d3ee" stroke-width="1.4"/>
            <ellipse cx="48" cy="130" rx="314" ry="144" stroke="#60a5fa" stroke-width="1.4"/>
          </g>
          <!-- Cahaya Matahari raksasa di kiri -->
          <circle cx="48" cy="130" r="52" fill="url(#${uid}-sun)"/>
          <circle cx="48" cy="130" r="28" fill="#fde047" stroke="#f97316" stroke-width="3"/>
          <!-- Garis panduan urutan tengah -->
          <line x1="78" y1="130" x2="380" y2="130" stroke="#e2e8f0" stroke-width="1" stroke-dasharray="2 6" opacity="0.4"/>
        </svg>
      `;

    case 'pancasila':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <radialGradient id="${uid}-halo" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="48%" stop-color="#b91c1c"/>
              <stop offset="100%" stop-color="#450a0a"/>
            </radialGradient>
            <linearGradient id="${uid}-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="50%" stop-color="#f59e0b"/>
              <stop offset="100%" stop-color="#b45309"/>
            </linearGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-halo)"/>
          <!-- Sayap Garuda Emas bergaya megah di belakang perisai -->
          <g fill="url(#${uid}-gold)" opacity="0.34">
            <path d="M92 60 L20 34 L34 62 L14 70 L38 94 L18 106 L48 128 L28 144 L66 164 L96 150 Z"/>
            <path d="M308 60 L380 34 L366 62 L386 70 L362 94 L382 106 L352 128 L372 144 L334 164 L304 150 Z"/>
          </g>
          <!-- 4 Ruang Perisai Merah-Putih (UU No. 24 Tahun 2009) -->
          <clipPath id="${uid}-shield-clip">
            <path d="M68 18 L332 18 Q342 152 200 246 Q58 152 68 18 Z"/>
          </clipPath>
          <g clip-path="url(#${uid}-shield-clip)">
            <!-- Kiri Atas (Sila 4): Merah -->
            <rect x="60" y="16" width="140" height="114" fill="#dc2626"/>
            <!-- Kanan Atas (Sila 3): Putih -->
            <rect x="200" y="16" width="140" height="114" fill="#f8fafc"/>
            <!-- Kiri Bawah (Sila 5): Putih -->
            <rect x="60" y="130" width="140" height="122" fill="#f8fafc"/>
            <!-- Kanan Bawah (Sila 2): Merah -->
            <rect x="200" y="130" width="140" height="122" fill="#dc2626"/>
          </g>
          <!-- Garis Pembagi Vertikal & Garis Khatulistiwa Tebal -->
          <line x1="200" y1="18" x2="200" y2="244" stroke="#1e293b" stroke-width="3.5"/>
          <line x1="68" y1="130" x2="332" y2="130" stroke="#0f172a" stroke-width="6.5"/>
          <!-- Bingkai Perisai Emas -->
          <path d="M68 18 L332 18 Q342 152 200 246 Q58 152 68 18 Z" fill="none" stroke="url(#${uid}-gold)" stroke-width="6" stroke-linejoin="round"/>
          <!-- Perisai Tengah Hitam (Ruang Bintang Sila 1) -->
          <path d="M150 92 L250 92 Q254 146 200 176 Q146 146 150 92 Z" fill="#0f172a" stroke="url(#${uid}-gold)" stroke-width="4" stroke-linejoin="round"/>
        </svg>
      `;

    case 'daurair':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#38bdf8"/>
              <stop offset="65%" stop-color="#bae6fd"/>
              <stop offset="100%" stop-color="#fef9c3"/>
            </linearGradient>
            <linearGradient id="${uid}-sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0284c7"/>
              <stop offset="100%" stop-color="#0c4a6e"/>
            </linearGradient>
            <linearGradient id="${uid}-hill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#22c55e"/>
              <stop offset="100%" stop-color="#15803d"/>
            </linearGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-sky)"/>
          <!-- Matahari hangat di kiri atas -->
          <circle cx="64" cy="56" r="32" fill="#fde047" opacity="0.45"/>
          <circle cx="64" cy="56" r="20" fill="#facc15" stroke="#f59e0b" stroke-width="2.5"/>
          <!-- Awan kondensasi putih-biru -->
          <g fill="#ffffff" stroke="#cbd5e1" stroke-width="2">
            <ellipse cx="182" cy="58" rx="34" ry="18"/>
            <ellipse cx="212" cy="52" rx="38" ry="22"/>
            <ellipse cx="238" cy="60" rx="28" ry="16"/>
          </g>
          <!-- Awan hujan gelap di kanan atas -->
          <g fill="#94a3b8" stroke="#64748b" stroke-width="2">
            <ellipse cx="282" cy="76" rx="32" ry="16"/>
            <ellipse cx="310" cy="72" rx="30" ry="18"/>
          </g>
          <!-- Tetesan hujan (presipitasi) -->
          <g stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" opacity="0.8">
            <line x1="274" y1="98" x2="268" y2="116"/><line x1="294" y1="100" x2="288" y2="118"/>
            <line x1="314" y1="98" x2="308" y2="116"/><line x1="284" y1="126" x2="278" y2="144"/>
            <line x1="304" y1="126" x2="298" y2="144"/>
          </g>
          <!-- Pegunungan & perbukitan hijau -->
          <path d="M210 198 L286 112 L348 158 L400 118 L400 260 L210 260 Z" fill="url(#${uid}-hill)"/>
          <!-- Lapisan tanah & air bawah tanah (infiltrasi) -->
          <path d="M225 212 Q310 194 400 202 L400 260 L225 260 Z" fill="#92400e" opacity="0.88"/>
          <path d="M225 236 Q310 226 400 232 L400 260 L225 260 Z" fill="#0284c7" opacity="0.65"/>
          <!-- Laut biru berombak -->
          <path d="M0 184 Q45 174 90 184 T180 184 T245 190 L245 260 L0 260 Z" fill="url(#${uid}-sea)"/>
          <path d="M12 204 Q55 196 98 204 T184 204" fill="none" stroke="#7dd3fc" stroke-width="2" opacity="0.6"/>
          <!-- Panah lengkung uap naik (evaporasi) -->
          <g fill="none" stroke="#0284c7" stroke-width="2.6" stroke-linecap="round">
            <path d="M96 172 Q88 142 104 114" stroke-dasharray="5 4"/>
            <path d="M118 172 Q110 142 126 114" stroke-dasharray="5 4"/>
            <path d="M100 119 L105 111 L111 120"/>
          </g>
          <!-- Panah angin dari awan putih ke hujan -->
          <path d="M242 56 Q266 56 274 66" fill="none" stroke="#0369a1" stroke-width="2.4" stroke-linecap="round"/>
          <!-- Panah infiltrasi masuk tanah -->
          <path d="M326 184 L326 226 M320 218 L326 228 L332 218" fill="none" stroke="#6ee7b7" stroke-width="2.6" stroke-linecap="round"/>
        </svg>
      `;

    case 'tumbuhan':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#7dd3fc"/>
              <stop offset="70%" stop-color="#e0f2fe"/>
              <stop offset="100%" stop-color="#dcfce7"/>
            </linearGradient>
            <linearGradient id="${uid}-soil" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#92400e"/>
              <stop offset="100%" stop-color="#451a03"/>
            </linearGradient>
          </defs>
          <rect width="400" height="190" fill="url(#${uid}-sky)"/>
          <circle cx="46" cy="40" r="22" fill="#fde047"/>
          <ellipse cx="336" cy="36" rx="34" ry="12" fill="#ffffff" opacity="0.9"/>
          <!-- Rumput & Lapisan Tanah -->
          <rect y="182" width="400" height="14" fill="#22c55e"/>
          <rect y="192" width="400" height="68" fill="url(#${uid}-soil)"/>
          <!-- Akar bercabang di dalam tanah -->
          <g fill="none" stroke="#fcd34d" stroke-linecap="round">
            <path d="M200 190 Q196 218 184 248" stroke-width="6"/>
            <path d="M196 206 Q160 214 114 218" stroke-width="4.5"/>
            <path d="M198 220 Q158 234 128 246" stroke-width="3.5"/>
            <path d="M204 206 Q234 216 266 226" stroke-width="4"/>
            <path d="M200 222 Q226 238 250 248" stroke-width="3"/>
          </g>
          <!-- Batang utama hijau kokoh -->
          <path d="M194 192 Q196 122 200 58 Q204 122 208 192 Z" fill="#16a34a" stroke="#14532d" stroke-width="2.2"/>
          <!-- Cabang & Daun hijau lebar di kiri -->
          <path d="M196 130 Q148 118 106 102" fill="none" stroke="#15803d" stroke-width="5" stroke-linecap="round"/>
          <path d="M148 116 C110 80, 62 94, 72 118 C82 140, 128 136, 148 116 Z" fill="#22c55e" stroke="#14532d" stroke-width="2"/>
          <path d="M168 148 C134 134, 110 152, 124 166 C140 176, 162 162, 168 148 Z" fill="#4ade80" stroke="#15803d" stroke-width="1.8"/>
          <!-- Cabang & Buah apel/tomat matang di kanan -->
          <path d="M204 124 Q252 110 296 104" fill="none" stroke="#15803d" stroke-width="5" stroke-linecap="round"/>
          <circle cx="304" cy="106" r="24" fill="#fb7185" stroke="#be123c" stroke-width="2.4"/>
          <ellipse cx="296" cy="98" rx="6" ry="9" fill="#ffffff" opacity="0.35"/>
          <path d="M304 82 Q314 70 326 76 Q318 86 304 82 Z" fill="#22c55e"/>
          <!-- Belahan biji di kanan bawah -->
          <ellipse cx="312" cy="198" rx="22" ry="15" fill="#fef3c7" stroke="#d97706" stroke-width="2"/>
          <ellipse cx="306" cy="198" rx="5" ry="7" fill="#92400e"/>
          <ellipse cx="318" cy="198" rx="5" ry="7" fill="#92400e"/>
          <!-- Bunga mekar warna-warni di pucuk -->
          <g transform="translate(200 46)">
            <circle cx="0" cy="-16" r="12" fill="#f472b6" stroke="#be185d" stroke-width="1.8"/>
            <circle cx="15" cy="-5" r="12" fill="#f472b6" stroke="#be185d" stroke-width="1.8"/>
            <circle cx="10" cy="12" r="12" fill="#f472b6" stroke="#be185d" stroke-width="1.8"/>
            <circle cx="-10" cy="12" r="12" fill="#f472b6" stroke="#be185d" stroke-width="1.8"/>
            <circle cx="-15" cy="-5" r="12" fill="#f472b6" stroke="#be185d" stroke-width="1.8"/>
            <circle cx="0" cy="0" r="10" fill="#fde047" stroke="#ca8a04" stroke-width="2"/>
          </g>
        </svg>
      `;

    case 'rantaimakanan':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#38bdf8"/>
              <stop offset="52%" stop-color="#fef9c3"/>
              <stop offset="100%" stop-color="#bbf7d0"/>
            </linearGradient>
            <linearGradient id="${uid}-field" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#84cc16"/>
              <stop offset="100%" stop-color="#15803d"/>
            </linearGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-sky)"/>
          <!-- Siluet bukit & sawah terasering -->
          <path d="M0 142 Q100 112 200 136 T400 124 L400 260 L0 260 Z" fill="#4ade80" opacity="0.65"/>
          <path d="M0 170 Q120 154 240 168 T400 162 L400 260 L0 260 Z" fill="url(#${uid}-field)"/>
          <!-- Alur energi siklus rantai makanan (panah emas ceria) -->
          <g fill="none" stroke="#f59e0b" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
            <!-- Matahari -> Padi -->
            <path d="M84 60 L134 62"/><path d="M126 56 L136 62 L126 68"/>
            <!-- Padi -> Belalang -->
            <path d="M184 62 L232 62"/><path d="M224 56 L234 62 L224 68"/>
            <!-- Belalang -> Katak -->
            <path d="M282 68 Q318 76 328 96"/><path d="M320 92 L329 98 L331 87"/>
            <!-- Katak -> Ular -->
            <path d="M332 130 Q324 168 302 186"/><path d="M304 176 L300 187 L311 186"/>
            <!-- Ular -> Elang -->
            <path d="M254 198 L204 198"/><path d="M212 192 L202 198 L212 204"/>
            <!-- Elang -> Jamur Pengurai -->
            <path d="M150 196 L102 188"/><path d="M111 183 L100 188 L109 195"/>
            <!-- Jamur -> Nutrisi kembali ke Padi -->
            <path d="M82 158 Q106 116 146 84" stroke="#10b981" stroke-dasharray="6 4"/>
            <path d="M137 83 L148 82 L145 92" stroke="#10b981"/>
          </g>
          <!-- Label Alur Energi di tengah -->
          <rect x="136" y="114" width="128" height="24" rx="12" fill="#ffffff" fill-opacity="0.88" stroke="#f59e0b" stroke-width="2"/>
          <text x="200" y="130" text-anchor="middle" fill="#92400e" font-size="10" font-weight="900" font-family="system-ui,sans-serif">⚡ Alur Energi Sawah</text>
        </svg>
      `;

    case 'metamorfosis':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#dcfce7"/>
              <stop offset="50%" stop-color="#fef9c3"/>
              <stop offset="100%" stop-color="#fce7f3"/>
            </linearGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-bg)"/>
          <!-- Bunga dekoratif taman -->
          <circle cx="34" cy="228" r="14" fill="#fbcfe8" opacity="0.65"/>
          <circle cx="368" cy="36" r="16" fill="#fde68a" opacity="0.65"/>
          <!-- Cincin siklus searah jarum jam -->
          <ellipse cx="200" cy="130" rx="112" ry="78" fill="none" stroke="#10b981" stroke-width="5" stroke-dasharray="10 7" opacity="0.72"/>
          <!-- 4 Panah arah siklus -->
          <g fill="#059669">
            <!-- Atas (1 -> 2) -->
            <polygon points="212,52 196,44 196,60"/>
            <!-- Kanan (2 -> 3) -->
            <polygon points="312,140 304,124 320,124"/>
            <!-- Bawah (3 -> 4) -->
            <polygon points="188,208 204,200 204,216"/>
            <!-- Kiri (4 -> 1) -->
            <polygon points="88,120 80,136 96,136"/>
          </g>
          <!-- Medali tengah -->
          <circle cx="200" cy="130" r="44" fill="#ffffff" stroke="#34d399" stroke-width="3"/>
          <text x="200" y="124" text-anchor="middle" font-size="22">🦋</text>
          <text x="200" y="142" text-anchor="middle" fill="#065f46" font-size="9.5" font-weight="900" font-family="system-ui,sans-serif">SIKLUS HIDUP</text>
          <text x="200" y="154" text-anchor="middle" fill="#047857" font-size="8.5" font-weight="800" font-family="system-ui,sans-serif">4 TAHAP</text>
        </svg>
      `;

    case 'bangun':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-top" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#e0f2fe"/>
              <stop offset="100%" stop-color="#ede9fe"/>
            </linearGradient>
            <linearGradient id="${uid}-bot" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#fef3c7"/>
              <stop offset="100%" stop-color="#d1fae5"/>
            </linearGradient>
          </defs>
          <!-- Zona Atas: Bangun Datar (2D) -->
          <rect x="0" y="0" width="400" height="128" fill="url(#${uid}-top)"/>
          <line x1="0" y1="128" x2="400" y2="128" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 4"/>
          <rect x="12" y="8" width="114" height="18" rx="9" fill="#2563eb"/>
          <text x="69" y="20" text-anchor="middle" fill="#ffffff" font-size="9" font-weight="900" font-family="system-ui,sans-serif">BANGUN DATAR (2D)</text>
          <!-- Siluet 2D: Segitiga, Persegi, Lingkaran -->
          <polygon points="80,32 114,96 46,96" fill="#fca5a5" stroke="#ef4444" stroke-width="2.5" stroke-linejoin="round" opacity="0.65"/>
          <rect x="168" y="38" width="64" height="60" rx="4" fill="#93c5fd" stroke="#2563eb" stroke-width="2.5" opacity="0.65"/>
          <circle cx="320" cy="68" r="31" fill="#6ee7b7" stroke="#059669" stroke-width="2.5" opacity="0.65"/>

          <!-- Zona Bawah: Bangun Ruang (3D) -->
          <rect x="0" y="130" width="400" height="130" fill="url(#${uid}-bot)"/>
          <rect x="12" y="136" width="116" height="18" rx="9" fill="#d97706"/>
          <text x="70" y="148" text-anchor="middle" fill="#ffffff" font-size="9" font-weight="900" font-family="system-ui,sans-serif">BANGUN RUANG (3D)</text>
          <!-- Kubus 3D -->
          <g transform="translate(80 192)" opacity="0.72">
            <polygon points="0,-28 28,-14 0,0 -28,-14" fill="#fde68a" stroke="#d97706" stroke-width="2"/>
            <polygon points="-28,-14 0,0 0,30 -28,16" fill="#fbbf24" stroke="#d97706" stroke-width="2"/>
            <polygon points="28,-14 0,0 0,30 28,16" fill="#f59e0b" stroke="#b45309" stroke-width="2"/>
          </g>
          <!-- Balok 3D -->
          <g transform="translate(200 194)" opacity="0.72">
            <polygon points="-34,-20 12,-28 38,-14 -8,-6" fill="#ddd6fe" stroke="#7c3aed" stroke-width="2"/>
            <polygon points="-34,-20 -8,-6 -8,24 -34,10" fill="#a78bfa" stroke="#7c3aed" stroke-width="2"/>
            <polygon points="-8,-6 38,-14 38,16 -8,24" fill="#8b5cf6" stroke="#5b21b6" stroke-width="2"/>
          </g>
          <!-- Tabung 3D -->
          <g transform="translate(320 192)" opacity="0.72">
            <path d="M-24,-18 L-24,18 A24,10 0 0,0 24,18 L24,-18 Z" fill="#22d3ee" stroke="#0891b2" stroke-width="2"/>
            <ellipse cx="0" cy="-18" rx="24" ry="10" fill="#a5f3fc" stroke="#0891b2" stroke-width="2"/>
          </g>
        </svg>
      `;

    case 'rumahadat':
      return `
        <svg class="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}-sea" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#0ea5e9"/>
              <stop offset="55%" stop-color="#0284c7"/>
              <stop offset="100%" stop-color="#1e3a8a"/>
            </linearGradient>
          </defs>
          <rect width="400" height="260" fill="url(#${uid}-sea)"/>
          <!-- Peta Nusantara lembut sebagai latar budaya -->
          <g fill="#fde68a" fill-opacity="0.34" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round">
            <path d="M24 44 L44 42 L88 118 L92 152 L72 156 L30 88 Z"/>
            <path d="M88 184 L168 194 L166 208 L84 198 Z"/>
            <path d="M136 52 L198 54 L196 122 L142 124 L126 88 Z"/>
            <path d="M174 198 L244 204 L240 216 L172 210 Z"/>
            <path d="M236 74 L274 74 L268 148 L234 146 L224 108 Z"/>
            <path d="M310 128 L382 140 L386 178 L322 162 Z"/>
          </g>
          <!-- Ornamen ikon atap adat khas Nusantara -->
          <!-- Atap Gonjong (Sumbar) -->
          <path d="M40 84 Q56 94 68 72 Q80 94 96 84 L90 100 L46 100 Z" fill="#ef4444" stroke="#fef08a" stroke-width="1.6" opacity="0.8"/>
          <!-- Atap Joglo (Jawa) -->
          <path d="M86 196 L112 174 L138 196 Z M98 186 L112 166 L126 186 Z" fill="#f59e0b" stroke="#fffbeb" stroke-width="1.5" opacity="0.8"/>
          <!-- Rumah Panjang (Kalimantan) -->
          <rect x="148" y="66" width="64" height="16" rx="4" fill="#10b981" stroke="#ecfdf5" stroke-width="1.5" opacity="0.8"/>
          <!-- Gapura Bali -->
          <path d="M198 206 L208 180 L212 180 L212 206 Z M220 206 L220 180 L224 180 L234 206 Z" fill="#ec4899" stroke="#fdf2f8" stroke-width="1.4" opacity="0.85"/>
          <!-- Atap Tongkonan (Toraja) -->
          <path d="M244 96 Q272 114 300 96 L292 112 L252 112 Z" fill="#8b5cf6" stroke="#f5f3ff" stroke-width="1.5" opacity="0.85"/>
          <!-- Atap Kubah Honai (Papua) -->
          <path d="M316 164 Q336 134 356 164 Z" fill="#06b6d4" stroke="#ecfeff" stroke-width="1.6" opacity="0.85"/>
          <!-- Pita Bhinneka -->
          <rect x="122" y="8" width="156" height="18" rx="9" fill="#0f172a" fill-opacity="0.55" stroke="#fde047" stroke-width="1.2"/>
          <text x="200" y="20" text-anchor="middle" fill="#fef08a" font-size="9" font-weight="800" font-family="system-ui,sans-serif">🏛️ Ragam Budaya Nusantara</text>
        </svg>
      `;

    default:
      return '';
  }
}

// =============================================================================
// Render Root Layout
// =============================================================================

function buildThemeOptionsHtml() {
  const utamaKeys = Object.keys(PUZZLE_SETS).filter((k) => PUZZLE_SETS[k].group === 'utama');
  const baruKeys = Object.keys(PUZZLE_SETS).filter((k) => PUZZLE_SETS[k].group === 'baru');

  const renderOpts = (keys) =>
    keys
      .map((k) => {
        const s = PUZZLE_SETS[k];
        const sel = k === currentTheme ? ' selected' : '';
        return `<option value="${escapeHtml(k)}"${sel}>${escapeHtml(s.icon)} ${escapeHtml(s.title)} (${escapeHtml(s.fase)})</option>`;
      })
      .join('');

  return `
    <optgroup label="Set Visual Utama">
      ${renderOpts(utamaKeys)}
    </optgroup>
    <optgroup label="5 Set Baru Kurikulum Merdeka SD">
      ${renderOpts(baruKeys)}
    </optgroup>
  `;
}

export function renderPuzzleRace() {
  const theme = PUZZLE_SETS[currentTheme] || PUZZLE_SETS.peta;
  const totalCount = theme.slots.length;

  return `
    <div id="puzzle-race-root" class="arcade-stage-day flex flex-col w-full h-full select-none overflow-hidden relative min-h-0">

      <!-- TOP CONTROLS -->
      <div class="flex-none bg-white/90 backdrop-blur-md px-3 sm:px-4 py-2 border-b-2 border-sky-200 flex flex-wrap items-center justify-between gap-2 z-20 shadow-sm">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="arcade-pill bg-sky-100 text-sky-900 border-sky-300 font-black">
            🧩 Balap Puzzle Visual
          </span>
          <select id="puzzle-theme-select" aria-label="Pilih tema puzzle visual" class="bg-white text-slate-900 text-xs sm:text-sm px-3 py-1.5 rounded-xl border-2 border-sky-300 font-extrabold cursor-pointer shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400" style="max-width: 280px;">
            ${buildThemeOptionsHtml()}
          </select>

          <!-- Mode Tantangan Clue: Lokasi vs Fungsi HOTS -->
          <div class="inline-flex items-center rounded-xl bg-slate-100 p-0.5 border border-slate-300" role="group" aria-label="Mode tantangan petunjuk">
            <button type="button" id="btn-puzzle-mode-lokasi" data-clue-mode="lokasi" class="px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${clueMode === 'lokasi' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-700 hover:bg-white'}">
              📍 Lokasi
            </button>
            <button type="button" id="btn-puzzle-mode-fungsi" data-clue-mode="fungsi" class="px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${clueMode === 'fungsi' ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-700 hover:bg-white'}">
              🧠 Fungsi (HOTS)
            </button>
          </div>
        </div>

        <div class="flex items-center gap-2 sm:gap-3">
          <div class="arcade-pill bg-rose-100 text-rose-800 border-rose-300 font-black">
            🔴 <span id="puzzle-red-count">0</span>/<span class="puzzle-total-count">${totalCount}</span>
          </div>
          <div class="arcade-pill bg-blue-100 text-blue-800 border-blue-300 font-black">
            🔵 <span id="puzzle-blue-count">0</span>/<span class="puzzle-total-count">${totalCount}</span>
          </div>
          <button type="button" id="btn-puzzle-pause" class="arcade-btn arcade-btn-amber arcade-btn-sm">
            <i class="fas fa-pause" aria-hidden="true"></i>
            <span class="hidden sm:inline">Jeda Guru</span>
          </button>
          <button type="button" id="btn-puzzle-reset" class="arcade-btn arcade-btn-white arcade-btn-sm">
            <i class="fas fa-rotate-right" aria-hidden="true"></i>
            <span class="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      <!-- KARTU FAKTA SERU (Non-blocking docked learning strip) -->
      <div id="puzzle-fact-banner" class="flex-none bg-amber-50/95 border-b-2 border-amber-200 px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 z-10">
        <div class="flex items-center gap-2 min-w-0">
          <span id="puzzle-fact-badge" class="arcade-pill shrink-0 bg-amber-200 text-amber-950 border-amber-400 font-black">
            ✨ Fakta Seru
          </span>
          <p id="puzzle-fact-text" class="text-xs sm:text-sm font-bold text-slate-800 truncate">
            Seret potongan ke targetnya (atau sentuh potongan lalu sentuh target) untuk membuka Fakta Seru!
          </p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span id="puzzle-theme-meta" class="hidden md:inline-flex arcade-pill bg-white text-slate-700 border-slate-200 font-bold">
            ${escapeHtml(theme.fase)} · ${escapeHtml(theme.mapel)}
          </span>
          <button type="button" id="btn-puzzle-speak-fact" class="arcade-speak-btn" style="width: 34px; height: 34px;" aria-label="Bacakan Fakta Seru" title="Bacakan Fakta Seru">
            <span aria-hidden="true" style="font-size: 15px;">🔊</span>
          </button>
        </div>
      </div>

      <!-- MAIN SPLIT SCREEN -->
      <div class="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-3 p-2 sm:p-3 overflow-hidden relative">

        <!-- TIM MERAH (KIRI) -->
        <section class="bg-white/85 rounded-3xl border-2 border-rose-300 shadow-md flex flex-col p-2.5 sm:p-3 min-h-0 overflow-hidden relative" id="puzzle-red-side" data-team="red" aria-label="Area Tim Merah">
          <div class="flex-none flex items-center justify-between gap-2 mb-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="arcade-pill bg-rose-600 text-white border-rose-700 font-black uppercase tracking-wider">
                🔴 Tim Merah
              </span>
              <span id="puzzle-red-hint" class="text-xs text-rose-700 font-bold truncate">
                Seret atau sentuh potongan!
              </span>
            </div>
            <span id="puzzle-red-pct" class="text-xs font-black text-rose-700 shrink-0">0%</span>
          </div>

          <!-- Progress Bar Tim Merah -->
          <div class="flex-none w-full h-2.5 bg-rose-100 rounded-full overflow-hidden border border-rose-200 mb-2">
            <div id="puzzle-red-progress" class="h-full rounded-full transition-all duration-300" style="width: 0%; background: linear-gradient(90deg, #fb7185, #e11d48);"></div>
          </div>

          <!-- Illustrated Visual Canvas -->
          <div class="flex-1 min-h-0 relative rounded-2xl border-2 border-rose-300 overflow-hidden mb-2 shadow-inner" id="puzzle-canvas-red" style="min-height: 190px; background-color: ${escapeHtml(theme.canvasBg)};">
            <!-- Illustrated SVG + target slots -->
          </div>

          <!-- Lower-70% Chunky Piece Tray -->
          <div class="flex-none bg-rose-50/90 rounded-2xl p-2 border-2 border-rose-200 flex flex-wrap gap-1.5 sm:gap-2 justify-center items-center" id="puzzle-tray-red" style="min-height: 62px;">
            <!-- Shuffled piece buttons -->
          </div>
        </section>

        <!-- TIM BIRU (KANAN) -->
        <section class="bg-white/85 rounded-3xl border-2 border-blue-300 shadow-md flex flex-col p-2.5 sm:p-3 min-h-0 overflow-hidden relative" id="puzzle-blue-side" data-team="blue" aria-label="Area Tim Biru">
          <div class="flex-none flex items-center justify-between gap-2 mb-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="arcade-pill bg-blue-600 text-white border-blue-700 font-black uppercase tracking-wider">
                🔵 Tim Biru
              </span>
              <span id="puzzle-blue-hint" class="text-xs text-blue-700 font-bold truncate">
                Seret atau sentuh potongan!
              </span>
            </div>
            <span id="puzzle-blue-pct" class="text-xs font-black text-blue-700 shrink-0">0%</span>
          </div>

          <!-- Progress Bar Tim Biru -->
          <div class="flex-none w-full h-2.5 bg-blue-100 rounded-full overflow-hidden border border-blue-200 mb-2">
            <div id="puzzle-blue-progress" class="h-full rounded-full transition-all duration-300" style="width: 0%; background: linear-gradient(90deg, #60a5fa, #2563eb);"></div>
          </div>

          <!-- Illustrated Visual Canvas -->
          <div class="flex-1 min-h-0 relative rounded-2xl border-2 border-blue-300 overflow-hidden mb-2 shadow-inner" id="puzzle-canvas-blue" style="min-height: 190px; background-color: ${escapeHtml(theme.canvasBg)};">
            <!-- Illustrated SVG + target slots -->
          </div>

          <!-- Lower-70% Chunky Piece Tray -->
          <div class="flex-none bg-blue-50/90 rounded-2xl p-2 border-2 border-blue-200 flex flex-wrap gap-1.5 sm:gap-2 justify-center items-center" id="puzzle-tray-blue" style="min-height: 62px;">
            <!-- Shuffled piece buttons -->
          </div>
        </section>

      </div>

      <!-- TEACHER PAUSE OVERLAY -->
      <div id="puzzle-pause-overlay" class="absolute inset-0 bg-slate-950/75 backdrop-blur-md z-40 flex flex-col items-center justify-center p-4 sm:p-6 text-center hidden" role="dialog" aria-modal="true" aria-labelledby="puzzle-pause-title">
        <div class="arcade-card max-w-lg w-full p-6 text-center border-amber-300 arcade-pop">
          <div class="flex justify-center mb-3">
            ${renderMascot('idle', { theme: 'kancil', size: 68 })}
          </div>
          <span class="arcade-pill bg-amber-100 text-amber-900 border-amber-300 font-black uppercase tracking-wider mb-2">
            ⏸️ Jeda Diskusi Kelas
          </span>
          <h3 id="puzzle-pause-title" class="arcade-display text-2xl font-black text-slate-900 mb-2">
            Mode Diskusi Guru Aktif
          </h3>
          <p id="puzzle-pause-desc" class="text-sm font-bold text-slate-600 mb-5">
            Sesi balap susun puzzle dijeda. Guru dapat mengajak murid mengamati letak dan fungsi setiap bagian pada gambar.
          </p>
          <div class="flex flex-wrap items-center justify-center gap-3">
            <button type="button" id="btn-puzzle-resume" class="arcade-btn arcade-btn-emerald px-6 text-base">
              <i class="fas fa-play" aria-hidden="true"></i> Lanjutkan Permainan
            </button>
          </div>
        </div>
      </div>

      <!-- WINNER PODIUM MODAL -->
      <div id="puzzle-winner-modal" class="absolute inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-start sm:items-center justify-center p-3 sm:p-5 overflow-y-auto hidden" role="dialog" aria-modal="true" aria-label="Podium Juara Balap Puzzle">
        <div id="puzzle-winner-content" class="w-full max-w-3xl my-auto"></div>
      </div>

    </div>
  `;
}

// =============================================================================
// Board Initialization & Surgical DOM Helpers (Zero Full Wipe on Tap/Snap)
// =============================================================================

function renderSlotMarkup(team, slot) {
  const clue = getClueText(slot);
  const clampedX = Math.max(10, Math.min(90, Number(slot.x) || 50));
  const clampedY = Math.max(12, Math.min(88, Number(slot.y) || 50));
  const pillMinW = Math.min(80, Math.max(60, Number(slot.w) || 72));

  return `
    <div
      id="slot-${team}-${escapeHtml(slot.id)}"
      data-slot="${escapeHtml(slot.id)}"
      data-team="${team}"
      data-pointerdown-only="true"
      data-keyboard-handled="true"
      role="button"
      tabindex="0"
      aria-label="Target ${escapeHtml(clue)}"
      class="puzzle-slot absolute select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-xl"
      style="left: ${clampedX}%; top: ${clampedY}%; transform: translate(-50%, -50%); min-width: ${pillMinW}px; max-width: clamp(82px, 16.5%, 108px); z-index: 5; touch-action: none;"
    >
      <div
        class="puzzle-slot-body text-xs leading-tight px-1.5 py-1 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center transition-all shadow-md"
        style="background-color: rgba(15, 23, 42, 0.8); border-color: rgba(255, 255, 255, 0.78); color: #f8fafc; backdrop-filter: blur(4px);"
      >
        <span class="flex items-center justify-center gap-1 leading-none">
          <span class="puzzle-slot-icon leading-none" style="font-size: 11px;">🎯</span>
          <span class="puzzle-slot-sub font-bold opacity-90 leading-none" style="font-size: 8.5px; color: #fde68a;">
            ${clueMode === 'fungsi' ? 'Fungsi' : 'Target'}
          </span>
        </span>
        <span class="puzzle-slot-label font-extrabold leading-tight mt-0.5 w-full" style="font-size: 9.5px; line-height: 1.12; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
          ${escapeHtml(clue)}
        </span>
      </div>
    </div>
  `;
}

function renderPieceMarkup(team, slot) {
  const isRed = team === 'red';
  const btnTone = isRed ? 'arcade-btn-red' : 'arcade-btn-blue';

  return `
    <button
      type="button"
      id="piece-${team}-${escapeHtml(slot.id)}"
      data-piece="${escapeHtml(slot.id)}"
      data-team="${team}"
      data-pointerdown-only="true"
      data-keyboard-handled="true"
      class="puzzle-piece arcade-btn arcade-btn-sm ${btnTone} font-extrabold"
      style="min-height: 38px; padding: 0.32rem 0.72rem; border-radius: 14px; font-size: 12px; touch-action: none;"
    >
      <span aria-hidden="true" style="font-size: 15px;">${escapeHtml(slot.icon)}</span>
      <span>${escapeHtml(slot.name)}</span>
    </button>
  `;
}

function setSlotHoverState(slotEl, isHovered) {
  if (!slotEl || slotEl.dataset.placed === 'true') return;
  const body = slotEl.querySelector('.puzzle-slot-body');
  if (!body) return;

  if (isHovered) {
    slotEl.style.zIndex = '15';
    body.style.borderStyle = 'solid';
    body.style.borderColor = '#fbbf24';
    body.style.backgroundColor = 'rgba(245, 158, 11, 0.92)';
    body.style.color = '#0f172a';
    body.style.transform = 'scale(1.1)';
    body.style.boxShadow = '0 0 0 4px rgba(251, 191, 36, 0.45), 0 10px 20px rgba(15, 23, 42, 0.35)';
  } else {
    slotEl.style.zIndex = '5';
    body.style.borderStyle = 'dashed';
    body.style.borderColor = 'rgba(255, 255, 255, 0.75)';
    body.style.backgroundColor = 'rgba(15, 23, 42, 0.78)';
    body.style.color = '#f8fafc';
    body.style.transform = '';
    body.style.boxShadow = '';
  }
}

function applySlotPlacedState(slotEl, slot) {
  if (!slotEl || !slot) return;
  slotEl.dataset.placed = 'true';
  slotEl.setAttribute('aria-label', `${slot.name} sudah terpasang tepat`);
  slotEl.style.zIndex = '8';

  const body = slotEl.querySelector('.puzzle-slot-body');
  if (!body) return;

  const accent = slot.color || '#10b981';
  body.classList.remove('border-dashed', 'arcade-wiggle');
  body.classList.add('arcade-pop');
  body.style.borderStyle = 'solid';
  body.style.borderColor = '#ffffff';
  body.style.backgroundColor = accent;
  body.style.color = '#ffffff';
  body.style.transform = '';
  body.style.boxShadow = `0 4px 0 rgba(15, 23, 42, 0.32), 0 0 0 3px ${accent}66, 0 10px 18px rgba(15, 23, 42, 0.28)`;

  const iconEl = body.querySelector('.puzzle-slot-icon');
  const labelEl = body.querySelector('.puzzle-slot-label');
  const subEl = body.querySelector('.puzzle-slot-sub');

  if (iconEl) {
    iconEl.textContent = slot.icon;
    iconEl.style.fontSize = '13px';
  }
  if (labelEl) {
    labelEl.textContent = slot.name;
    labelEl.style.fontSize = '9.5px';
    labelEl.style.textShadow = '0 1px 2px rgba(15,23,42,0.45)';
  }
  if (subEl) {
    subEl.textContent = '✓ Tepat';
    subEl.style.color = '#fef9c3';
    subEl.style.opacity = '1';
  }
}

function syncPieceSelectionDom(team) {
  const tray = document.getElementById(`puzzle-tray-${team}`);
  if (!tray) return;
  const selectedId = teamState[team].selectedPiece;
  const isRed = team === 'red';
  const baseClass = isRed ? 'arcade-btn-red' : 'arcade-btn-blue';

  tray.querySelectorAll('.puzzle-piece').forEach((btn) => {
    const isSelected = btn.getAttribute('data-piece') === selectedId;
    btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    btn.classList.toggle('arcade-btn-amber', isSelected);
    btn.classList.toggle(baseClass, !isSelected);
    btn.style.boxShadow = isSelected
      ? '0 0 0 3px #f59e0b, 0 5px 0 #b45309, 0 10px 18px rgba(15,23,42,0.28)'
      : '';
    btn.style.transform = isSelected ? 'translateY(-2px) scale(1.05)' : '';
  });

  const hintEl = document.getElementById(`puzzle-${team}-hint`);
  if (hintEl) {
    const theme = PUZZLE_SETS[currentTheme];
    const slot = getSlotById(theme, selectedId);
    if (slot) {
      hintEl.textContent = `Dipilih: ${slot.icon} ${slot.name} → sentuh targetnya!`;
    } else {
      hintEl.textContent = 'Seret atau sentuh potongan!';
    }
  }
}

function selectPiece(team, pieceId) {
  if (isPaused || isGameOver) return;
  if (teamState[team].placed.has(pieceId)) return;
  teamState[team].selectedPiece = pieceId;
  syncPieceSelectionDom(team);
}

function updateFunFactBanner(slot, team) {
  const badgeEl = document.getElementById('puzzle-fact-badge');
  const textEl = document.getElementById('puzzle-fact-text');
  if (!slot) {
    lastFunFact = null;
    if (badgeEl) {
      badgeEl.textContent = '✨ Fakta Seru';
      badgeEl.style.backgroundColor = '';
      badgeEl.style.color = '';
    }
    if (textEl) {
      textEl.textContent = 'Seret potongan ke targetnya (atau sentuh potongan lalu sentuh target) untuk membuka Fakta Seru!';
    }
    return;
  }

  const teamLabel = team === 'red' ? '🔴 Merah' : '🔵 Biru';
  lastFunFact = {
    title: slot.name,
    fact: slot.funFact || slot.functionClue || slot.targetClue,
    speak: `${slot.name}. ${slot.funFact || slot.functionClue || ''}`,
  };

  if (badgeEl) {
    badgeEl.textContent = `${slot.icon} ${slot.name} (${teamLabel})`;
    badgeEl.style.backgroundColor = slot.color || '#f59e0b';
    badgeEl.style.color = '#ffffff';
  }
  if (textEl) {
    textEl.textContent = lastFunFact.fact;
  }

  const banner = document.getElementById('puzzle-fact-banner');
  if (banner) {
    banner.classList.remove('arcade-pop');
    void banner.offsetWidth;
    banner.classList.add('arcade-pop');
  }
}

function updateScore() {
  const theme = PUZZLE_SETS[currentTheme];
  const total = theme ? theme.slots.length : 1;
  const redCount = teamState.red.placed.size;
  const blueCount = teamState.blue.placed.size;
  const redPct = Math.round((redCount / total) * 100);
  const bluePct = Math.round((blueCount / total) * 100);

  const redEl = document.getElementById('puzzle-red-count');
  const blueEl = document.getElementById('puzzle-blue-count');
  const redBar = document.getElementById('puzzle-red-progress');
  const blueBar = document.getElementById('puzzle-blue-progress');
  const redPctEl = document.getElementById('puzzle-red-pct');
  const bluePctEl = document.getElementById('puzzle-blue-pct');

  if (redEl) redEl.textContent = String(redCount);
  if (blueEl) blueEl.textContent = String(blueCount);
  if (redBar) redBar.style.width = `${redPct}%`;
  if (blueBar) blueBar.style.width = `${bluePct}%`;
  if (redPctEl) redPctEl.textContent = `${redPct}%`;
  if (bluePctEl) bluePctEl.textContent = `${bluePct}%`;
}

function syncClueModeButtons() {
  const lokasiBtn = document.getElementById('btn-puzzle-mode-lokasi');
  const fungsiBtn = document.getElementById('btn-puzzle-mode-fungsi');

  if (lokasiBtn) {
    const active = clueMode === 'lokasi';
    lokasiBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    lokasiBtn.className = `px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
      active ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-700 hover:bg-white'
    }`;
  }
  if (fungsiBtn) {
    const active = clueMode === 'fungsi';
    fungsiBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    fungsiBtn.className = `px-2.5 py-1 rounded-lg text-xs font-extrabold cursor-pointer transition-all ${
      active ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-700 hover:bg-white'
    }`;
  }
}

function buildTeamSide(team) {
  const theme = PUZZLE_SETS[currentTheme];
  const canvas = document.getElementById(`puzzle-canvas-${team}`);
  const tray = document.getElementById(`puzzle-tray-${team}`);
  if (!theme || !canvas || !tray) return;

  canvas.style.backgroundColor = theme.canvasBg || '#0f172a';
  const backdropSvg = getIllustratedBackdropSvg(currentTheme, team);
  const slotsHtml = theme.slots.map((slot) => renderSlotMarkup(team, slot)).join('');
  canvas.innerHTML = `${backdropSvg}${slotsHtml}`;

  const shuffled = shuffleSlots(theme.slots);
  teamState[team].order = shuffled.map((s) => s.id);
  tray.innerHTML = shuffled.map((slot) => renderPieceMarkup(team, slot)).join('');

  syncPieceSelectionDom(team);
}

function buildPuzzleBoards() {
  const theme = PUZZLE_SETS[currentTheme];
  if (!theme) return;

  clearPuzzleTimeouts();
  cancelAllDrags();
  isPaused = false;
  isGameOver = false;
  roundStartTime = Date.now();

  teamState.red = { placed: new Set(), selectedPiece: null, order: [], streak: 0, mistakes: 0 };
  teamState.blue = { placed: new Set(), selectedPiece: null, order: [], streak: 0, mistakes: 0 };

  const pauseOverlay = document.getElementById('puzzle-pause-overlay');
  const winnerModal = document.getElementById('puzzle-winner-modal');
  if (pauseOverlay) pauseOverlay.classList.add('hidden');
  if (winnerModal) winnerModal.classList.add('hidden');

  document.querySelectorAll('.puzzle-total-count').forEach((el) => {
    el.textContent = String(theme.slots.length);
  });

  const metaEl = document.getElementById('puzzle-theme-meta');
  if (metaEl) {
    metaEl.textContent = `${theme.fase} · ${theme.mapel}`;
  }

  syncClueModeButtons();
  updateFunFactBanner(null, null);
  updateScore();

  buildTeamSide('red');
  buildTeamSide('blue');
}

// =============================================================================
// Placement, Multi-Touch Drag-and-Drop & Tap / Keyboard Interaction
// =============================================================================

function createDragGhost(slot, clientX, clientY) {
  const ghost = document.createElement('div');
  ghost.className = 'arcade-fx-node arcade-display flex items-center gap-1.5 px-3 py-2 rounded-2xl border-2 text-white font-black';
  ghost.setAttribute('aria-hidden', 'true');
  const accent = slot.color || '#f59e0b';
  ghost.style.cssText = `
    position: fixed;
    left: 0;
    top: 0;
    z-index: 9990;
    pointer-events: none;
    font-size: 13px;
    white-space: nowrap;
    background-color: ${accent};
    border-color: #ffffff;
    box-shadow: 0 0 0 4px ${accent}55, 0 14px 28px rgba(15, 23, 42, 0.42);
    will-change: transform;
    transform: translate3d(${clientX.toFixed(1)}px, ${clientY.toFixed(1)}px, 0) translate(-50%, -50%) scale(1.1);
  `;
  ghost.innerHTML = `<span style="font-size:17px;">${escapeHtml(slot.icon)}</span><span>${escapeHtml(slot.name)}</span>`;
  document.body.appendChild(ghost);
  return ghost;
}

function findHoveredSlot(team, clientX, clientY) {
  const canvas = document.getElementById(`puzzle-canvas-${team}`);
  if (!canvas) return null;

  const pad = 16;
  const slots = canvas.querySelectorAll('.puzzle-slot');
  let bestSlot = null;
  let bestDist = Infinity;

  for (let i = 0; i < slots.length; i++) {
    const el = slots[i];
    if (el.dataset.placed === 'true') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    if (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    ) {
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dist = Math.hypot(clientX - cx, clientY - cy);
      if (dist < bestDist) {
        bestDist = dist;
        bestSlot = el;
      }
    }
  }
  return bestSlot;
}

function attemptPlacement(team, pieceId, slotEl, fxAnchor, fromKeyboard = false) {
  if (isPaused || isGameOver || !slotEl) return;
  const theme = PUZZLE_SETS[currentTheme];
  if (!theme) return;

  const slotId = slotEl.getAttribute('data-slot');
  if (!slotId || teamState[team].placed.has(slotId)) return;

  if (pieceId === slotId) {
    const slot = getSlotById(theme, slotId);
    if (!slot) return;

    teamState[team].placed.add(slotId);
    teamState[team].selectedPiece = null;
    teamState[team].streak += 1;

    if (typeof sfx.playSnap === 'function') {
      sfx.playSnap();
    } else {
      sfx.playCorrect();
    }

    // Surgical update: update ONLY the matched slot & remove ONLY the matched piece
    applySlotPlacedState(slotEl, slot);

    const pieceEl = document.getElementById(`piece-${team}-${slotId}`);
    if (pieceEl && pieceEl.parentNode) {
      pieceEl.remove();
    }

    syncPieceSelectionDom(team);

    const tray = document.getElementById(`puzzle-tray-${team}`);
    if (tray && teamState[team].placed.size === theme.slots.length) {
      tray.innerHTML = `<span class="arcade-pill bg-emerald-100 text-emerald-800 border-emerald-300 font-black">🌟 Semua potongan terpasang tepat!</span>`;
    } else if (fromKeyboard && tray) {
      const nextPiece = tray.querySelector('.puzzle-piece');
      if (nextPiece && typeof nextPiece.focus === 'function') {
        nextPiece.focus();
      }
    }

    const isCombo = teamState[team].streak >= 3;
    spawnBurst(fxAnchor || slotEl, {
      kind: isCombo ? 'sparkles' : 'stars',
      count: isCombo ? 16 : 12,
      colors: [slot.color || '#10b981', '#facc15', '#ffffff', '#38bdf8'],
    });
    spawnFloatText(fxAnchor || slotEl, isCombo ? `+1 🔥` : '+1 ✨', {
      tone: isCombo ? 'combo' : 'good',
    });

    updateFunFactBanner(slot, team);
    if (sfx && typeof sfx.isSpeechEnabled === 'function' && sfx.isSpeechEnabled()) {
      sfx.speakId(`${slot.name}. ${slot.funFact || ''}`);
    }

    updateScore();

    if (teamState[team].placed.size === theme.slots.length && !isGameOver) {
      endGame(team);
    }
  } else {
    teamState[team].streak = 0;
    teamState[team].mistakes += 1;
    sfx.playWrong();
    spawnFloatText(fxAnchor || slotEl, 'Coba lagi!', { tone: 'oops' });

    const body = slotEl.querySelector('.puzzle-slot-body');
    if (body) {
      body.classList.remove('arcade-wiggle');
      void body.offsetWidth;
      body.classList.add('arcade-wiggle');
      body.style.borderStyle = 'solid';
      body.style.borderColor = '#f43f5e';
      body.style.backgroundColor = 'rgba(225, 29, 72, 0.85)';

      schedulePuzzleTimeout(() => {
        if (slotEl.dataset.placed === 'true') return;
        body.classList.remove('arcade-wiggle');
        setSlotHoverState(slotEl, false);
      }, 420);
    }
  }
}

function handlePiecePointerDown(e, pieceEl, team) {
  if (isPaused || isGameOver) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;

  const pieceId = pieceEl.getAttribute('data-piece');
  if (!pieceId || teamState[team].placed.has(pieceId)) return;

  e.preventDefault();

  // Synthetic keyboard pointerdown fallback (e.g., from games.js or tests)
  if (e.pointerType === 'keyboard') {
    sfx.playClick();
    selectPiece(team, pieceId);
    return;
  }

  sfx.playClick();
  selectPiece(team, pieceId);

  if (typeof e.pointerId !== 'number') return;
  if (activeDrags.has(e.pointerId)) {
    cancelDrag(e.pointerId);
  }

  try {
    if (typeof pieceEl.setPointerCapture === 'function') {
      pieceEl.setPointerCapture(e.pointerId);
    }
  } catch (_) {}

  activeDrags.set(e.pointerId, {
    pointerId: e.pointerId,
    team,
    pieceId,
    pieceEl,
    startX: Number(e.clientX) || 0,
    startY: Number(e.clientY) || 0,
    dragging: false,
    ghostEl: null,
    hoveredSlotEl: null,
  });
}

function handleGlobalPointerMove(e) {
  const drag = activeDrags.get(e.pointerId);
  if (!drag) return;

  if (isPaused || isGameOver) {
    cancelDrag(e.pointerId);
    return;
  }

  const cx = Number(e.clientX) || 0;
  const cy = Number(e.clientY) || 0;

  if (!drag.dragging) {
    if (Math.hypot(cx - drag.startX, cy - drag.startY) < 8) return;
    const theme = PUZZLE_SETS[currentTheme];
    const slot = getSlotById(theme, drag.pieceId);
    if (!slot) {
      cancelDrag(e.pointerId);
      return;
    }
    drag.dragging = true;
    drag.pieceEl.style.opacity = '0.35';
    drag.ghostEl = createDragGhost(slot, cx, cy);
  }

  if (drag.ghostEl) {
    drag.ghostEl.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(1.1)`;
  }

  const nextHovered = findHoveredSlot(drag.team, cx, cy);
  if (nextHovered !== drag.hoveredSlotEl) {
    if (drag.hoveredSlotEl) setSlotHoverState(drag.hoveredSlotEl, false);
    if (nextHovered) setSlotHoverState(nextHovered, true);
    drag.hoveredSlotEl = nextHovered;
  }
}

function handleGlobalPointerEnd(e) {
  const drag = activeDrags.get(e.pointerId);
  if (!drag) return;

  const wasDragging = drag.dragging;
  const targetSlot = drag.hoveredSlotEl;
  const team = drag.team;
  const pieceId = drag.pieceId;
  const dropXY = { x: Number(e.clientX) || drag.startX, y: Number(e.clientY) || drag.startY };

  cancelDrag(e.pointerId);

  if (e.type === 'pointerup' && wasDragging && !isPaused && !isGameOver) {
    if (targetSlot) {
      attemptPlacement(team, pieceId, targetSlot, dropXY, false);
    } else if (typeof sfx.playBounce === 'function') {
      sfx.playBounce();
    }
  }
}

function handleSlotActivation(slotEl, team, fromKeyboard = false) {
  if (isPaused || isGameOver) return;
  const slotId = slotEl.getAttribute('data-slot');
  if (!slotId) return;

  const theme = PUZZLE_SETS[currentTheme];
  if (teamState[team].placed.has(slotId)) {
    const placedSlot = getSlotById(theme, slotId);
    if (placedSlot) {
      sfx.playClick();
      updateFunFactBanner(placedSlot, team);
      if (sfx && typeof sfx.isSpeechEnabled === 'function' && sfx.isSpeechEnabled()) {
        sfx.speakId(`${placedSlot.name}. ${placedSlot.funFact || ''}`);
      }
    }
    return;
  }

  const selected = teamState[team].selectedPiece;
  if (!selected) {
    sfx.playClick();
    const tray = document.getElementById(`puzzle-tray-${team}`);
    if (tray) {
      tray.classList.remove('arcade-wiggle');
      void tray.offsetWidth;
      tray.classList.add('arcade-wiggle');
      schedulePuzzleTimeout(() => tray.classList.remove('arcade-wiggle'), 420);
    }
    return;
  }

  attemptPlacement(team, selected, slotEl, slotEl, fromKeyboard);
}

// =============================================================================
// Victory Podium, "Ulas Semua Fakta" & Safe Clipboard Copy
// =============================================================================

function formatElapsed(ms) {
  const secs = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? `${m} menit ${s} detik` : `${s} detik`;
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {}

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

function buildAllFactsDrawerHtml(theme) {
  const cards = theme.slots
    .map((slot, idx) => {
      const speakPayload = `${slot.name}. ${slot.funFact || slot.functionClue || ''}`;
      return `
        <div class="flex items-start justify-between gap-2 p-2.5 rounded-2xl bg-white border-2 border-slate-200 text-left shadow-sm">
          <div class="flex items-start gap-2.5 min-w-0">
            <span class="shrink-0 w-8 h-8 rounded-xl flex items-center justify-center text-white font-black shadow-sm" style="background-color: ${escapeHtml(slot.color || '#0ea5e9')}; font-size: 16px;">
              ${escapeHtml(slot.icon)}
            </span>
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-black text-slate-900">
                ${idx + 1}. ${escapeHtml(slot.name)}
                <span class="text-xs font-bold text-slate-500">· ${escapeHtml(slot.targetClue)}</span>
              </div>
              <p class="text-xs font-semibold text-slate-700 mt-0.5 leading-snug">
                ${escapeHtml(slot.funFact || slot.functionClue)}
              </p>
            </div>
          </div>
          <button
            type="button"
            class="puzzle-speak-item arcade-speak-btn shrink-0"
            style="width: 34px; height: 34px;"
            data-speak-text="${escapeHtml(speakPayload)}"
            aria-label="Bacakan fakta ${escapeHtml(slot.name)}"
            title="Bacakan fakta ${escapeHtml(slot.name)}"
          >
            <span aria-hidden="true" style="font-size: 14px;">🔊</span>
          </button>
        </div>
      `;
    })
    .join('');

  return `
    <div class="flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold">
      <span class="arcade-pill bg-sky-100 text-sky-900 border-sky-300">
        ${escapeHtml(theme.icon)} ${escapeHtml(theme.title)}
      </span>
      <span class="arcade-pill bg-violet-100 text-violet-900 border-violet-300">
        ${clueMode === 'fungsi' ? '🧠 Mode Fungsi (HOTS)' : '📍 Mode Lokasi'}
      </span>
      <span class="arcade-pill bg-emerald-100 text-emerald-900 border-emerald-300">
        ⏱️ ${escapeHtml(formatElapsed(Date.now() - roundStartTime))}
      </span>
    </div>
    <div id="puzzle-all-facts-drawer" class="hidden mt-4 text-left bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-3 sm:p-4">
      <div class="flex items-center justify-between gap-2 mb-2.5">
        <span class="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-900">
          📖 Ulas Semua Fakta (${theme.slots.length} Bagian)
        </span>
        <span class="text-xs font-bold text-amber-800">Sentuh 🔊 untuk membacakan</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        ${cards}
      </div>
    </div>
  `;
}

function endGame(winnerTeam) {
  if (isGameOver) return;
  isGameOver = true;
  cancelAllDrags();

  sfx.playVictory();
  launchConfetti();

  const theme = PUZZLE_SETS[currentTheme];
  const isRed = winnerTeam === 'red';
  const total = theme.slots.length;
  const winnerMistakes = teamState[winnerTeam].mistakes;
  const stars = winnerMistakes <= 1 ? 3 : (winnerMistakes <= 4 ? 2 : 1);

  const redEntry = {
    rank: isRed ? 1 : 2,
    name: 'Tim Merah',
    score: `${teamState.red.placed.size} / ${total}`,
    color: '#ef4444',
    emoji: '🔴',
  };
  const blueEntry = {
    rank: isRed ? 2 : 1,
    name: 'Tim Biru',
    score: `${teamState.blue.placed.size} / ${total}`,
    color: '#2563eb',
    emoji: '🔵',
  };

  const modal = document.getElementById('puzzle-winner-modal');
  const content = document.getElementById('puzzle-winner-content');
  if (!modal || !content) return;

  content.innerHTML = renderVictoryPodium({
    title: isRed ? 'TIM MERAH MENANG!' : 'TIM BIRU MENANG!',
    subtitle: `Hebat! Berhasil menuntaskan ${theme.title} dengan cepat dan tepat!`,
    podium: isRed ? [redEntry, blueEntry] : [blueEntry, redEntry],
    stars,
    statsHtml: buildAllFactsDrawerHtml(theme),
    primaryBtnId: 'btn-puzzle-play-again',
    primaryLabel: '🔄 Main Lagi',
    secondaryBtnId: 'btn-puzzle-review-facts',
    secondaryLabel: '📖 Ulas Semua Fakta',
    copyBtnId: 'btn-puzzle-copy-summary',
    copyLabel: '📋 Salin Rekap',
  });

  modal.classList.remove('hidden');

  const signal = puzzleAbortController ? puzzleAbortController.signal : undefined;

  const againBtn = document.getElementById('btn-puzzle-play-again');
  if (againBtn) {
    againBtn.addEventListener('click', () => {
      sfx.playClick();
      modal.classList.add('hidden');
      buildPuzzleBoards();
    }, { signal });
  }

  const reviewBtn = document.getElementById('btn-puzzle-review-facts');
  const drawer = document.getElementById('puzzle-all-facts-drawer');
  if (reviewBtn && drawer) {
    reviewBtn.addEventListener('click', () => {
      sfx.playClick();
      const willOpen = drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !willOpen);
      reviewBtn.textContent = willOpen ? '🔽 Tutup Fakta' : '📖 Ulas Semua Fakta';
      if (willOpen && typeof drawer.scrollIntoView === 'function') {
        drawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, { signal });
  }

  content.querySelectorAll('.puzzle-speak-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const text = btn.getAttribute('data-speak-text') || '';
      sfx.playClick();
      if (text && typeof sfx.speakId === 'function') {
        sfx.speakId(text, { force: true });
      }
    }, { signal });
  });

  const copyBtn = document.getElementById('btn-puzzle-copy-summary');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const winnerLabel = isRed ? 'Tim Merah' : 'Tim Biru';
      const kkgName = window.state?.settings?.nama_kkg || 'Portal KKG';
      const modeLabel = clueMode === 'fungsi' ? 'Mode Fungsi (HOTS)' : 'Mode Lokasi';
      const text = [
        `🏆 Rekap Balap Puzzle Visual (${kkgName})`,
        `Juara: ${winnerLabel}`,
        `Tema: ${theme.title} (${theme.fase})`,
        `Mode: ${modeLabel}`,
        `Skor: Merah ${teamState.red.placed.size}/${total} vs Biru ${teamState.blue.placed.size}/${total}`,
        `Durasi: ${formatElapsed(Date.now() - roundStartTime)}`,
      ].join('\n');

      const ok = await copyTextSafe(text);
      copyBtn.textContent = ok ? '✅ Tersalin!' : '⚠️ Gagal Salin';
      schedulePuzzleTimeout(() => {
        if (copyBtn.isConnected) copyBtn.textContent = '📋 Salin Rekap';
      }, 2000);
    }, { signal });
  }
}

// =============================================================================
// Init & Event Wiring (AbortController-managed)
// =============================================================================

export function initPuzzleRace() {
  cleanupPuzzleRace();
  puzzleAbortController = new AbortController();
  const { signal } = puzzleAbortController;

  const themeSelect = document.getElementById('puzzle-theme-select');
  if (themeSelect) {
    themeSelect.value = currentTheme;
    themeSelect.addEventListener('change', (e) => {
      const next = e.target.value;
      if (PUZZLE_SETS[next]) {
        currentTheme = next;
        sfx.playClick();
        buildPuzzleBoards();
      }
    }, { signal });
  }

  ['btn-puzzle-mode-lokasi', 'btn-puzzle-mode-fungsi'].forEach((btnId) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', () => {
      const nextMode = btn.getAttribute('data-clue-mode') === 'fungsi' ? 'fungsi' : 'lokasi';
      if (nextMode === clueMode) return;
      clueMode = nextMode;
      sfx.playClick();
      buildPuzzleBoards();
    }, { signal });
  });

  const speakFactBtn = document.getElementById('btn-puzzle-speak-fact');
  if (speakFactBtn) {
    speakFactBtn.addEventListener('click', () => {
      sfx.playClick();
      const text = lastFunFact
        ? lastFunFact.speak
        : `Balap Puzzle Visual tema ${PUZZLE_SETS[currentTheme]?.title || ''}. Seret atau sentuh potongan ke target yang tepat!`;
      if (typeof sfx.speakId === 'function') {
        sfx.speakId(text, { force: true });
      }
    }, { signal });
  }

  const pauseBtn = document.getElementById('btn-puzzle-pause');
  const pauseOverlay = document.getElementById('puzzle-pause-overlay');
  const resumeBtn = document.getElementById('btn-puzzle-resume');

  if (pauseBtn && pauseOverlay) {
    pauseBtn.addEventListener('click', () => {
      if (isGameOver) return;
      isPaused = true;
      cancelAllDrags();
      pauseOverlay.classList.remove('hidden');
      sfx.playClick();
    }, { signal });
  }

  if (resumeBtn && pauseOverlay) {
    resumeBtn.addEventListener('click', () => {
      isPaused = false;
      pauseOverlay.classList.add('hidden');
      sfx.playClick();
    }, { signal });
  }

  const resetBtn = document.getElementById('btn-puzzle-reset');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      sfx.playClick();
      buildPuzzleBoards();
    }, { signal });
  }

  // Delegated team pointer & keyboard handlers (preserves focus, zero listener leaks)
  ['red', 'blue'].forEach((team) => {
    const sideEl = document.getElementById(`puzzle-${team}-side`);
    if (!sideEl) return;

    sideEl.addEventListener('pointerdown', (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;

      const pieceEl = target.closest('.puzzle-piece');
      if (pieceEl && sideEl.contains(pieceEl)) {
        handlePiecePointerDown(e, pieceEl, team);
        return;
      }

      const slotEl = target.closest('.puzzle-slot');
      if (slotEl && sideEl.contains(slotEl)) {
        e.preventDefault();
        handleSlotActivation(slotEl, team, false);
      }
    }, { signal });

    sideEl.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const target = e.target;
      if (!(target instanceof Element)) return;

      const pieceEl = target.closest('.puzzle-piece');
      if (pieceEl && sideEl.contains(pieceEl)) {
        e.preventDefault();
        const pieceId = pieceEl.getAttribute('data-piece');
        if (pieceId && !teamState[team].placed.has(pieceId)) {
          sfx.playClick();
          selectPiece(team, pieceId);
        }
        return;
      }

      const slotEl = target.closest('.puzzle-slot');
      if (slotEl && sideEl.contains(slotEl)) {
        e.preventDefault();
        handleSlotActivation(slotEl, team, true);
      }
    }, { signal });
  });

  // Global multi-touch drag tracking (simultaneous independent pointerIds)
  window.addEventListener('pointermove', handleGlobalPointerMove, { signal });
  window.addEventListener('pointerup', handleGlobalPointerEnd, { signal });
  window.addEventListener('pointercancel', handleGlobalPointerEnd, { signal });

  buildPuzzleBoards();
}
