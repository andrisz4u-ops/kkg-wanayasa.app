/**
 * jeopardy-bank.js — Bank Papan Kotak Misteri Cerdas Cermat (Kurikulum Merdeka SD 2025)
 * Dirancang untuk Game #3: "Kotak Misteri Cerdas Cermat" pada layar sentuh IFP 72 inci.
 *
 * Struktur Kurikulum Merdeka:
 * - 3 Fase: Fase A (Kelas 1–2), Fase B (Kelas 3–4), Fase C (Kelas 5–6)
 * - 12 Papan Kurasi Lengkap (4 papan per fase × 4 kategori × 4 soal = 192 soal terverifikasi)
 * - Progresi Taksonomi Bloom menaik: 100 (C1/C2) → 200 (C2/C3) → 300 (C3/C4 Cerita) → 500 (C4/C5 HOTS)
 * - Mencakup mata pelajaran inti SD: Matematika, IPAS, Bahasa Indonesia,
 *   Pendidikan Pancasila, Bahasa Inggris, dan Koding & Literasi AI SD.
 * - Normalizer ketat dengan case-insensitive answer snap untuk papan kustom / AI.
 */

export const JEOPARDY_POINT_TIERS = [100, 200, 300, 500];

export const JEOPARDY_SURPRISE_TYPES = ['double', 'steal', 'bonus', 'bomb'];

const VALID_FASES = new Set(['fase-a', 'fase-b', 'fase-c']);
const VALID_DIFFICULTIES = new Set(['standar', 'hots']);
const DEFAULT_CATEGORY_ICONS = ['🎯', '💡', '📚', '🌟'];

export const JEOPARDY_BOARDS = [
  // ══════════════════════════════════════════════════════════════════════════
  // FASE A: KELAS 1–2 SD (4 Papan × 16 Soal = 64 Soal)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fa-ceria-1',
    fase: 'fase-a',
    title: 'Review Tematik Kelas 1–2 (Set 1)',
    subtitle: 'Matematika, IPAS, Bahasa Indonesia, dan Pendidikan Pancasila untuk Fase A',
    categories: [
      {
        id: 'fa1-matematika',
        title: 'Hitung Cepat',
        icon: '🔢',
        questions: [
          {
            points: 100,
            q: 'Berapakah hasil dari 7 + 5?',
            opts: ['10', '12', '13', '14'],
            answer: '12',
            explanation: '7 ditambah 3 menjadi 10, lalu ditambah sisa 2 menjadi 12. Ajak murid berlatih strategi membuat puluhan.',
          },
          {
            points: 200,
            q: 'Berapakah hasil dari 24 − 9?',
            opts: ['13', '14', '15', '16'],
            answer: '15',
            explanation: '24 dikurangi 4 menjadi 20, lalu dikurangi 5 lagi hasilnya 15. Murid dapat mengeceknya kembali dengan 15 + 9 = 24.',
          },
          {
            points: 300,
            q: 'Dito menyusun 3 ikat sedotan (masing-masing 10 batang) dan 8 batang sedotan lepas. Jika Dito menambah 1 ikat sedotan lagi, berapa jumlah sedotan Dito sekarang?',
            opts: ['28 batang', '38 batang', '39 batang', '48 batang'],
            answer: '48 batang',
            explanation: '3 ikat puluhan + 8 satuan = 38. Menambah 1 ikat puluhan berarti nilai tempat puluhan bertambah 1 menjadi 4 puluhan dan 8 satuan (48). Ajak murid membedakan penambahan puluhan dan satuan.',
          },
          {
            points: 500,
            q: 'Ibu membeli 3 kantong jeruk berisi 6 buah tiap kantong. Sebanyak 4 jeruk langsung dimakan bersama keluarga. Berapa sisa jeruk Ibu sekarang?',
            opts: ['12 buah', '14 buah', '16 buah', '18 buah'],
            answer: '14 buah',
            explanation: 'Langkah 1: hitung total jeruk 6 + 6 + 6 = 18 buah (3 × 6). Langkah 2: kurangi yang dimakan 18 − 4 = 14 buah. Latih murid membaca soal cerita dua langkah dengan teliti.',
          },
        ],
      },
      {
        id: 'fa1-ipas',
        title: 'Alam Sekitar',
        icon: '🌱',
        questions: [
          {
            points: 100,
            q: 'Bagian tubuh yang kita gunakan untuk mencium aroma bunga melati adalah ...',
            opts: ['Hidung', 'Telinga', 'Kulit', 'Lidah'],
            answer: 'Hidung',
            explanation: 'Hidung merupakan indra penciuman (pembau) pada manusia. Ajak murid menyebutkan fungsi kelima pancaindra lainnya.',
          },
          {
            points: 200,
            q: 'Bagian tumbuhan yang berada di dalam tanah untuk menyerap air adalah ...',
            opts: ['Daun', 'Bunga', 'Akar', 'Buah'],
            answer: 'Akar',
            explanation: 'Akar menopang tumbuhan agar berdiri tegak sekaligus menyerap air dan zat hara dari tanah untuk pertumbuhan.',
          },
          {
            points: 300,
            q: 'Siti melihat robot mainan yang berjalan memakai baterai dan ulat kecil yang merayap di daun. Mengapa hanya ulat yang termasuk makhluk hidup?',
            opts: [
              'Karena ulat berwarna hijau cerah',
              'Karena ulat bernapas, makan, dan tumbuh besar',
              'Karena ulat memakai baterai di dalam tubuhnya',
              'Karena robot lebih berat daripada ulat',
            ],
            answer: 'Karena ulat bernapas, makan, dan tumbuh besar',
            explanation: 'Robot hanya bergerak karena energi baterai, sedangkan makhluk hidup seperti ulat bernapas, memerlukan makanan, tumbuh, dan berkembang biak. Ajak murid membandingkan ciri benda hidup dan tak hidup.',
          },
          {
            points: 500,
            q: 'Rafa menjemur dua handuk basah yang sama: handuk A di halaman terik matahari dan handuk B di ruangan teduh tertutup. Mengapa handuk A jauh lebih cepat kering?',
            opts: [
              'Air di handuk A membeku menjadi es',
              'Panas matahari dan angin mempercepat penguapan air',
              'Handuk A kehilangan kainnya saat dijemur',
              'Handuk B menyerap air hujan dari atap',
            ],
            answer: 'Panas matahari dan angin mempercepat penguapan air',
            explanation: 'Energi panas matahari dan aliran udara membuat air pada handuk A lebih cepat menguap menjadi uap air dibanding ruang tertutup. Ajak murid mengamati contoh penguapan lain di sekitar rumah.',
          },
        ],
      },
      {
        id: 'fa1-bindo',
        title: 'Kata & Kalimat',
        icon: '📖',
        questions: [
          {
            points: 100,
            q: 'Manakah kelompok huruf yang semuanya merupakan huruf vokal?',
            opts: ['a, i, u, e, o', 'b, c, d, f, g', 'a, b, c, d, e', 'k, l, m, n, p'],
            answer: 'a, i, u, e, o',
            explanation: 'Huruf vokal dalam abjad Bahasa Indonesia terdiri dari lima huruf, yaitu a, i, u, e, dan o. Ajak murid melafalkannya dengan jelas.',
          },
          {
            points: 200,
            q: 'Tanda baca yang tepat di akhir kalimat "Di mana rumahmu..." adalah ...',
            opts: ['Tanda titik (.)', 'Tanda seru (!)', 'Tanda tanya (?)', 'Tanda koma (,)'],
            answer: 'Tanda tanya (?)',
            explanation: 'Kalimat yang menanyakan sesuatu dengan kata tanya seperti "di mana" selalu diakhiri tanda tanya (?).',
          },
          {
            points: 300,
            q: 'Bacalah kalimat: "Pohon kelapa di kebun sangat tinggi, sedangkan tanaman stroberi di pot tumbuh ...". Kata berlawanan makna yang paling tepat melengkapi kalimat tersebut adalah ...',
            opts: ['Besar', 'Rendah', 'Jauh', 'Tebal'],
            answer: 'Rendah',
            explanation: 'Kata "sedangkan" menunjukkan perbandingan berlawanan (antonim); lawan kata tinggi yang tepat dalam konteks ukuran tumbuhan adalah rendah. Latih murid memakai antonim di kalimat lengkap.',
          },
          {
            points: 500,
            q: 'Lani menulis catatan: "hari minggu aku dan budi pergi ke kota bandung." Kata mana saja yang wajib diperbaiki memakai huruf kapital?',
            opts: [
              'Hanya kata hari di awal saja',
              'Hari, Minggu, Budi, dan Bandung',
              'Hanya kata kota dan pergi saja',
              'Aku, pergi, dan kota saja',
            ],
            answer: 'Hari, Minggu, Budi, dan Bandung',
            explanation: 'Huruf kapital digunakan pada awal kalimat ("Hari"), nama hari ("Minggu"), nama orang ("Budi"), dan nama kota ("Bandung"). Ajak murid menyunting kalimat sederhana bersama.',
          },
        ],
      },
      {
        id: 'fa1-pancasila',
        title: 'Anak Pancasila',
        icon: '🇮🇩',
        questions: [
          {
            points: 100,
            q: 'Bendera negara Indonesia berwarna ...',
            opts: ['Merah dan Putih', 'Merah dan Kuning', 'Biru dan Putih', 'Hijau dan Putih'],
            answer: 'Merah dan Putih',
            explanation: 'Bendera Sang Saka Merah Putih memiliki makna merah berarti berani dan putih berarti suci. Ajak murid menjaga sikap hormat saat upacara.',
          },
          {
            points: 200,
            q: 'Lambang sila pertama Pancasila "Ketuhanan Yang Maha Esa" adalah ...',
            opts: ['Rantai emas', 'Pohon beringin', 'Bintang emas', 'Kepala banteng'],
            answer: 'Bintang emas',
            explanation: 'Bintang emas bersudut lima di tengah perisai Garuda melambangkan sila pertama, Ketuhanan Yang Maha Esa.',
          },
          {
            points: 300,
            q: 'Saat diskusi kelompok, Edo mengusulkan warna biru untuk poster kelas, padahal kamu lebih suka warna hijau. Sikap anak Pancasila yang paling bijak adalah ...',
            opts: [
              'Langsung mencoret gambar Edo',
              'Mendengarkan alasan Edo lalu berdiskusi memilih bersama',
              'Keluar dari kelompok sambil marah',
              'Memaksa semua teman memilih hijau',
            ],
            answer: 'Mendengarkan alasan Edo lalu berdiskusi memilih bersama',
            explanation: 'Mendengarkan pendapat teman dengan tenang dan mengambil keputusan bersama menunjukkan sikap saling menghargai sesuai kesepakatan kelas yang dibangun murid.',
          },
          {
            points: 500,
            q: 'Di kelas 2 ada murid dari suku Jawa, Sunda, Batak, dan Bugis yang bermain lompat tali bersama dengan rukun. Perilaku tersebut sesuai sila ketiga berlambang pohon beringin karena ...',
            opts: [
              'Semua murid wajib memakai bahasa daerah yang sama di rumah',
              'Persatuan Indonesia menyatukan keragaman seperti rindangnya pohon beringin',
              'Hanya ketua kelas yang boleh bermain di lapangan',
              'Pohon beringin hanya tumbuh di satu provinsi saja',
            ],
            answer: 'Persatuan Indonesia menyatukan keragaman seperti rindangnya pohon beringin',
            explanation: 'Pohon beringin melambangkan sila ketiga, Persatuan Indonesia—tempat berteduh bersama seluruh rakyat dari beragam suku dan budaya. Ajak murid merawat kerukunan setiap hari.',
          },
        ],
      },
    ],
  },

  {
    id: 'fa-ceria-2',
    fase: 'fase-a',
    title: 'Eksplorasi Ceria Kelas 1–2 (Set 2)',
    subtitle: 'Bentuk & Waktu, Hewan & Tubuh, Bahasa Inggris Dasar, dan Hidup Rukun',
    categories: [
      {
        id: 'fa2-bangun-waktu',
        title: 'Bentuk & Waktu',
        icon: '🕒',
        questions: [
          {
            points: 100,
            q: 'Bangun datar segitiga memiliki berapa buah sisi?',
            opts: ['2 sisi', '3 sisi', '4 sisi', '5 sisi'],
            answer: '3 sisi',
            explanation: 'Segitiga selalu dibatasi oleh 3 ruas garis lurus (sisi) dan memiliki 3 titik sudut. Ajak murid mencari benda berbentuk segitiga di kelas.',
          },
          {
            points: 200,
            q: 'Jika jarum pendek menunjuk angka 8 dan jarum panjang menunjuk angka 12, jam menunjukkan pukul ...',
            opts: ['08.00', '12.00', '08.12', '04.00'],
            answer: '08.00',
            explanation: 'Saat jarum panjang tepat di angka 12, waktu menunjukkan jam tepat sesuai angka yang ditunjuk jarum pendek, yaitu pukul 08.00.',
          },
          {
            points: 300,
            q: 'Rani membawa 2 lembar uang Rp2.000 dan 1 keping uang Rp1.000 ke kantin. Ia membeli roti seharga Rp3.500. Berapa uang kembalian Rani?',
            opts: ['Rp1.000', 'Rp1.500', 'Rp2.000', 'Rp2.500'],
            answer: 'Rp1.500',
            explanation: 'Total uang Rani = Rp2.000 + Rp2.000 + Rp1.000 = Rp5.000. Uang kembalian = Rp5.000 − Rp3.500 = Rp1.500. Latih murid menghitung transaksi belanja sederhana.',
          },
          {
            points: 500,
            q: 'Bima mengukur tiga benda: pensil 15 cm, penghapus 4 cm, dan krayon 9 cm. Jika penghapus dan krayon disambung sejajar, manakah yang lebih panjang dan berapa selisihnya?',
            opts: [
              'Pensil lebih panjang 2 cm',
              'Sambungan krayon dan penghapus lebih panjang 2 cm',
              'Keduanya sama panjang tepat 15 cm',
              'Pensil lebih panjang 6 cm',
            ],
            answer: 'Pensil lebih panjang 2 cm',
            explanation: 'Panjang sambungan penghapus + krayon = 4 cm + 9 cm = 13 cm. Dibandingkan dengan pensil 15 cm, pensil masih lebih panjang 15 − 13 = 2 cm. Melatih perbandingan ukuran bertahap pada murid.',
          },
        ],
      },
      {
        id: 'fa2-hewan-tubuh',
        title: 'Hewan & Tubuh',
        icon: '🐾',
        questions: [
          {
            points: 100,
            q: 'Ikan bernapas dan hidup di habitat ...',
            opts: ['Air', 'Udara', 'Pohon', 'Pasir gurun'],
            answer: 'Air',
            explanation: 'Ikan hidup di air (air tawar maupun laut) dan bernapas menggunakan insang untuk mengambil oksigen terlarut.',
          },
          {
            points: 200,
            q: 'Kelinci termasuk hewan pemakan tumbuhan. Makanan kesukaan kelinci adalah ...',
            opts: ['Daging ayam', 'Wortel dan sayuran hijau', 'Batu kerikil', 'Ikan asin'],
            answer: 'Wortel dan sayuran hijau',
            explanation: 'Kelinci adalah hewan herbivora yang memakan tumbuhan seperti rumput, bayam, kangkung, dan wortel.',
          },
          {
            points: 300,
            q: 'Nino sering makan cokelat manis malam hari lalu langsung tidur tanpa menggosok gigi. Mengapa kebiasaan itu dapat membuat gigi sakit berlubang?',
            opts: [
              'Cokelat langsung membekukan gusi',
              'Sisa gula diubah kuman menjadi asam yang merusak lapisan gigi',
              'Gigi hanya tumbuh jika minum minuman bersoda',
              'Tidur malam membuat gigi lepas sendiri',
            ],
            answer: 'Sisa gula diubah kuman menjadi asam yang merusak lapisan gigi',
            explanation: 'Menggosok gigi sebelum tidur membersihkan sisa makanan dan gula sehingga kuman tidak merusak email gigi. Ajak murid membiasakan gosok gigi dua kali sehari.',
          },
          {
            points: 500,
            q: 'Petani melihat daun jeruk berlubang dimakan ulat. Jika daur hidupnya berlanjut alami, setelah berpuasa di dalam kepompong, ulat itu akan berubah menjadi ...',
            opts: [
              'Katak dewasa pemakan serangga',
              'Kupu-kupu yang membantu penyerbukan bunga',
              'Jentik nyamuk di dalam kolam',
              'Anak burung pemakan biji',
            ],
            answer: 'Kupu-kupu yang membantu penyerbukan bunga',
            explanation: 'Daur hidup kupu-kupu berlangsung dari telur → ulat (larva) → kepompong (pupa) → kupu-kupu dewasa yang justru bermanfaat membantu penyerbukan bunga.',
          },
        ],
      },
      {
        id: 'fa2-inggris',
        title: 'English Ceria',
        icon: '🇬🇧',
        questions: [
          {
            points: 100,
            q: 'Arti kata bahasa Inggris "Red" dalam bahasa Indonesia adalah ...',
            opts: ['Biru', 'Kuning', 'Merah', 'Hijau'],
            answer: 'Merah',
            explanation: '"Red" berarti merah, sedangkan blue = biru, yellow = kuning, dan green = hijau. Ajak murid menunjuk benda berwarna merah di kelas.',
          },
          {
            points: 200,
            q: 'Bilangan 7 dalam bahasa Inggris adalah ...',
            opts: ['Five', 'Six', 'Seven', 'Eight'],
            answer: 'Seven',
            explanation: 'Urutan angka bahasa Inggris 5–8 adalah five (5), six (6), seven (7), dan eight (8).',
          },
          {
            points: 300,
            q: 'Matahari baru terbit pukul 06.30 saat Dira berpapasan dengan Bu Guru di gerbang sekolah. Sapaan bahasa Inggris paling tepat yang diucapkan Dira adalah ...',
            opts: ['Good morning, Teacher!', 'Good night, Teacher!', 'Good evening, Teacher!', 'Happy birthday, Teacher!'],
            answer: 'Good morning, Teacher!',
            explanation: '"Good morning" digunakan untuk menyapa pada pagi hari, sedangkan "Good night" untuk ucapan selamat tidur. Biasakan murid menyapa dengan ramah.',
          },
          {
            points: 500,
            q: 'Read carefully: "Alya has three red pencils and two blue books in her bag." Berapa banyak pensil merah di dalam tas Alya?',
            opts: ['Dua pensil merah', 'Tiga pensil merah', 'Lima pensil merah', 'Dua buku merah'],
            answer: 'Tiga pensil merah',
            explanation: 'Frasa "three red pencils" berarti tiga pensil berwarna merah, sedangkan "two blue books" adalah dua buku biru. Melatih murid memilah informasi warna dan jumlah.',
          },
        ],
      },
      {
        id: 'fa2-rukun',
        title: 'Hidup Rukun',
        icon: '🤝',
        questions: [
          {
            points: 100,
            q: 'Ketika tidak sengaja menjatuhkan pensil teman, kata ajaib yang sebaiknya segera kita ucapkan adalah ...',
            opts: ['Maaf', 'Sampai jumpa', 'Selamat pagi', 'Permisi dulu'],
            answer: 'Maaf',
            explanation: 'Mengucapkan "maaf" saat berbuat salah melatih tanggung jawab dan menjaga persahabatan antarmurid.',
          },
          {
            points: 200,
            q: 'Membersihkan ruang kelas bersama-sama saat jadwal piket merupakan contoh sikap ...',
            opts: ['Egois', 'Gotong royong', 'Bermalas-malasan', 'Memilih-milih teman'],
            answer: 'Gotong royong',
            explanation: 'Gotong royong membuat pekerjaan berat menjadi ringan, cepat selesai, dan mempererat kekompakan seluruh murid di kelas.',
          },
          {
            points: 300,
            q: 'Kaki Arman terkilir saat bermain di lapangan, lalu teman-temannya segera memapah Arman ke UKS. Sikap saling menolong ini sesuai simbol rantai emas pada Pancasila sila ke-...',
            opts: ['Satu', 'Dua', 'Empat', 'Lima'],
            answer: 'Dua',
            explanation: 'Mata rantai emas yang saling mengait melambangkan sila kedua, "Kemanusiaan yang Adil dan Beradab", yang mendorong murid peka dan sigap menolong sesama.',
          },
          {
            points: 500,
            q: 'Murid baru di kelasmu berbicara dengan logat daerah yang berbeda, lalu beberapa teman mulai menirukannya sambil tertawa. Apa tindakan paling bijak yang sebaiknya kamu lakukan?',
            opts: [
              'Ikut menertawakan supaya dianggap lucu',
              'Mengingatkan teman dengan sopan dan mengajak murid baru bermain bersama',
              'Membiarkan saja dan menjauh dari murid baru',
              'Melarang murid baru berbicara di kelas',
            ],
            answer: 'Mengingatkan teman dengan sopan dan mengajak murid baru bermain bersama',
            explanation: 'Keberagaman logat dan budaya adalah kekayaan bangsa Indonesia. Membela teman dengan santun dan bersikap inklusif mencegah perundungan di sekolah.',
          },
        ],
      },
    ],
  },

  {
    id: 'fa-numerasi-bahasa-3',
    fase: 'fase-a',
    title: 'Numerasi & Bahasa Kelas 1–2 (Set 3)',
    subtitle: 'Pola Bilangan, Ukur & Bangun Datar, Pemahaman Cerita, dan Kosakata Ceria',
    categories: [
      {
        id: 'fa3-pola-hitung',
        title: 'Pola & Berhitung',
        icon: '🎲',
        questions: [
          {
            points: 100,
            q: 'Perhatikan urutan bilangan loncat 2 berikut: 2, 4, 6, 8, ... Bilangan berikutnya adalah ...',
            opts: ['9', '10', '11', '12'],
            answer: '10',
            explanation: 'Bilangan loncat 2 selalu bertambah 2 pada setiap langkah, sehingga 8 + 2 = 10. Ajak murid menepuk tangan saat menghitung loncat.',
          },
          {
            points: 200,
            q: 'Lengkapilah pola bilangan loncat 5 berikut: 5, 10, 15, ..., 25.',
            opts: ['18', '19', '20', '22'],
            answer: '20',
            explanation: 'Setiap langkah bertambah 5: 15 + 5 = 20, dan 20 + 5 = 25. Pola loncat 5 sangat membantu murid saat belajar membaca menit pada jam.',
          },
          {
            points: 300,
            q: 'Dina merangkai manik-manik dengan pola berulang: Merah, Biru, Kuning, Merah, Biru, Kuning, ... Warna manik-manik pada urutan ke-8 adalah ...',
            opts: ['Merah', 'Biru', 'Kuning', 'Hijau'],
            answer: 'Biru',
            explanation: 'Pola berulang tiap 3 warna: urutan 1–3 (Merah, Biru, Kuning), 4–6 (Merah, Biru, Kuning), 7 = Merah, dan 8 = Biru. Ajak murid menggambar pola berulang di papan.',
          },
          {
            points: 500,
            q: 'Di rak kelas terdapat 16 buku cerita dan 19 buku gambar. Sebanyak 8 buku dipinjam murid untuk dibaca di rumah. Berapa buku yang masih tersisa di rak kelas?',
            opts: ['25 buku', '27 buku', '29 buku', '35 buku'],
            answer: '27 buku',
            explanation: 'Jumlah buku mula-mula = 16 + 19 = 35 buku. Setelah dipinjam 8 buku, sisanya = 35 − 8 = 27 buku. Ingatkan murid menyelesaikan dua operasi secara runtut.',
          },
        ],
      },
      {
        id: 'fa3-ukur-bangun',
        title: 'Ukur & Bangun Datar',
        icon: '📏',
        questions: [
          {
            points: 100,
            q: 'Permukaan uang logam dan roda sepeda berbentuk bangun datar ...',
            opts: ['Segitiga', 'Persegi', 'Lingkaran', 'Trapesium'],
            answer: 'Lingkaran',
            explanation: 'Lingkaran berbentuk bulat dengan satu sisi lengkung tanpa titik sudut, sehingga roda mudah berputar mulus.',
          },
          {
            points: 200,
            q: 'Jika 1 buah semangka lebih berat daripada 1 buah apel, maka saat ditimbang di timbangan jungkat-jungkit, sisi berisi semangka akan ...',
            opts: ['Naik lebih tinggi', 'Turun lebih rendah', 'Melayang di udara', 'Tetap sejajar rata'],
            answer: 'Turun lebih rendah',
            explanation: 'Pada timbangan jungkat-jungkit, benda yang lebih berat selalu menarik sisi timbangan turun ke bawah. Ajak murid mempraktikkannya dengan benda kelas.',
          },
          {
            points: 300,
            q: 'Mira menyusun dua potong kertas berbentuk persegi yang sama besar secara bersebelahan dan rapat tanpa celah. Bangun datar baru yang terbentuk adalah ...',
            opts: ['Segitiga', 'Lingkaran', 'Persegi panjang', 'Segi lima'],
            answer: 'Persegi panjang',
            explanation: 'Menggabungkan dua persegi kongruen sejajar membuat panjangnya menjadi dua kali sisi awal sementara lebarnya tetap, sehingga terbentuk persegi panjang.',
          },
          {
            points: 500,
            q: 'Koko mengukur panjang meja memakai jengkal tangannya dan mendapat 6 jengkal, sedangkan Pak Guru mendapat 4 jengkal. Mengapa hasil pengukuran mereka berbeda pada meja yang sama?',
            opts: [
              'Meja menyusut tiba-tiba saat diukur Pak Guru',
              'Ukuran jengkal setiap orang berbeda karena satuan tidak baku',
              'Koko salah melihat bentuk permukaan meja',
              'Satuan jengkal selalu sama dengan sentimeter',
            ],
            answer: 'Ukuran jengkal setiap orang berbeda karena satuan tidak baku',
            explanation: 'Jengkal adalah satuan tidak baku karena panjang telapak tangan murid lebih kecil dari orang dewasa. Untuk hasil yang seragam, kita memakai satuan baku seperti penggaris (cm).',
          },
        ],
      },
      {
        id: 'fa3-baca-cerita',
        title: 'Paham Cerita Pendek',
        icon: '📘',
        questions: [
          {
            points: 100,
            q: 'Tokoh hewan yang terkenal cerdik dalam cerita rakyat Nusantara adalah ...',
            opts: ['Si Kancil', 'Batu Karang', 'Awan Putih', 'Kursi Kayu'],
            answer: 'Si Kancil',
            explanation: 'Si Kancil adalah tokoh fabel Nusantara yang kerap menggunakan kecerdikan akalnya untuk keluar dari kesulitan.',
          },
          {
            points: 200,
            q: 'Bacalah kalimat: "Sore itu langit mendung gelap, lalu Nisa bergegas mengangkat jemuran." Kapan peristiwa tersebut terjadi?',
            opts: ['Pagi hari', 'Siang bolong', 'Sore hari', 'Tengah malam'],
            answer: 'Sore hari',
            explanation: 'Keterangan waktu tersurat jelas di awal kalimat, yaitu "Sore itu". Latih murid menemukan kata kunci siapa, di mana, dan kapan dalam bacaan.',
          },
          {
            points: 300,
            q: 'Bacalah cerita: "Tomi lupa membawa bekal makan siang. Melihat perut Tomi berbunyi, Bagas langsung membagi separuh rotinya untuk Tomi." Sifat terpuji Bagas adalah ...',
            opts: [
              'Pelit dan pemalu',
              'Peduli dan suka berbagi',
              'Ceroboh dan tergesa-gesa',
              'Sombong kepada teman',
            ],
            answer: 'Peduli dan suka berbagi',
            explanation: 'Tindakan Bagas membagikan bekalnya tanpa diminta menunjukkan empati dan kepedulian tinggi. Ajak murid menceritakan pengalaman berbagi di kelas.',
          },
          {
            points: 500,
            q: 'Bacalah cerita: "Lila menanam bibit cabai di pot, tetapi ia sering lupa menyiramnya berhari-hari hingga daunnya layu dan menguning." Pesan utama cerita tersebut adalah ...',
            opts: [
              'Tanaman tidak membutuhkan air sama sekali',
              'Merawat tanaman membutuhkan tanggung jawab rutin setiap hari',
              'Bibit cabai hanya bisa tumbuh di dalam lemari gelap',
              'Daun kuning berarti cabai siap dipanen',
            ],
            answer: 'Merawat tanaman membutuhkan tanggung jawab rutin setiap hari',
            explanation: 'Murid belajar menyimpulkan hubungan sebab-akibat dari cerita: lalai menyiram membuat tanaman layu, sehingga memelihara makhluk hidup menuntut kedisiplinan.',
          },
        ],
      },
      {
        id: 'fa3-kosakata',
        title: 'Kosakata & Ejaan',
        icon: '✏️',
        questions: [
          {
            points: 100,
            q: 'Kata "se-ko-lah" terdiri atas berapa suku kata?',
            opts: ['2 suku kata', '3 suku kata', '4 suku kata', '5 suku kata'],
            answer: '3 suku kata',
            explanation: 'Pemenggalan suku kata "sekolah" adalah se-ko-lah (3 suku kata). Ajak murid menghitung suku kata namanya sendiri dengan tepuk tangan.',
          },
          {
            points: 200,
            q: 'Kalimat perintah sopan seperti "Tolong rapikan buku di rak ini!" diakhiri dengan tanda baca ...',
            opts: ['Tanda tanya (?)', 'Tanda koma (,)', 'Tanda seru (!)', 'Tanda hubung (-)'],
            answer: 'Tanda seru (!)',
            explanation: 'Kalimat perintah, ajakan, atau seruan perasaan kuat selalu diakhiri tanda seru (!).',
          },
          {
            points: 300,
            q: 'Bacalah kalimat rumpang: "Hujan turun sangat deras, ... Edo memakai jas hujan agar bajunya tidak basah." Kata penghubung paling tepat adalah ...',
            opts: ['sehingga', 'atau', 'kecuali', 'melainkan'],
            answer: 'sehingga',
            explanation: 'Kata hubung "sehingga" menghubungkan sebab (hujan sangat deras) dengan akibat atau tindakan yang diambil (Edo memakai jas hujan).',
          },
          {
            points: 500,
            q: 'Manakah kalimat berikut yang penulisan huruf kapital dan tanda bacanya sudah benar seluruhnya?',
            opts: [
              'pada hari senin sinta belajar di SDN Merdeka.',
              'Pada hari Senin, Sinta belajar di SDN Merdeka.',
              'Pada Hari senin Sinta Belajar di sdn merdeka?',
              'pada Hari Senin, sinta belajar Di SDN Merdeka!',
            ],
            answer: 'Pada hari Senin, Sinta belajar di SDN Merdeka.',
            explanation: 'Awal kalimat ("Pada"), nama hari ("Senin"), nama orang ("Sinta"), dan nama sekolah ("SDN Merdeka") memakai huruf kapital serta diakhiri tanda titik (.) karena kalimat berita.',
          },
        ],
      },
    ],
  },

  {
    id: 'fa-sains-pancasila-4',
    fase: 'fase-a',
    title: 'Sains & Pancasila Kelas 1–2 (Set 4)',
    subtitle: 'Cuaca & Benda Langit, Hidup Sehat & Aman, Cinta Tanah Air, serta Aturan & Toleransi',
    categories: [
      {
        id: 'fa4-cuaca-alam',
        title: 'Cuaca & Benda Langit',
        icon: '☀️',
        questions: [
          {
            points: 100,
            q: 'Benda langit yang memancarkan cahaya terang pada siang hari dan menghangatkan Bumi adalah ...',
            opts: ['Bulan', 'Matahari', 'Awan hujan', 'Pelangi'],
            answer: 'Matahari',
            explanation: 'Matahari adalah bintang terdekat dengan Bumi yang menjadi sumber energi cahaya dan panas utama bagi seluruh makhluk hidup.',
          },
          {
            points: 200,
            q: 'Di Indonesia, musim ketika hujan sering turun hampir setiap hari disebut musim ...',
            opts: ['Musim salju', 'Musim kemarau', 'Musim hujan', 'Musim gugur'],
            answer: 'Musim hujan',
            explanation: 'Indonesia beriklim tropis sehingga memiliki dua musim utama, yaitu musim hujan dan musim kemarau.',
          },
          {
            points: 300,
            q: 'Pagi ini langit terlihat berawan gelap, angin bertiup kencang, dan udara terasa sejuk. Perlengkapan terbaik yang sebaiknya dibawa murid ke sekolah adalah ...',
            opts: [
              'Kacamata renang dan pelampung',
              'Payung atau jas hujan',
              'Kipas tangan kertas saja',
              'Baju tipis tanpa jaket',
            ],
            answer: 'Payung atau jas hujan',
            explanation: 'Awan gelap dan angin kencang merupakan tanda cuaca akan turun hujan. Membawa payung atau jas hujan menjaga murid tetap kering dan sehat.',
          },
          {
            points: 500,
            q: 'Setelah hujan reda dan matahari bersinar dari belakang kita, sering muncul pelangi melengkung warna-warni di langit. Mengapa pelangi bisa terbentuk?',
            opts: [
              'Cat warna jatuh dari pesawat terbang',
              'Cahaya matahari dibiaskan oleh titik-titik air hujan di udara',
              'Bulan memantulkan warna daun di hutan',
              'Angin membawa pasir berwarna ke awan',
            ],
            answer: 'Cahaya matahari dibiaskan oleh titik-titik air hujan di udara',
            explanation: 'Titik-titik air hujan di udara bertindak seperti prisma kecil yang membiaskan dan menguraikan cahaya putih matahari menjadi spektrum warna pelangi.',
          },
        ],
      },
      {
        id: 'fa4-sehat-aman',
        title: 'Hidup Sehat & Aman',
        icon: '🧼',
        questions: [
          {
            points: 100,
            q: 'Sebelum makan siang di sekolah, cara terbaik membersihkan kuman dari tangan adalah mencuci tangan dengan ...',
            opts: ['Air mengalir dan sabun', 'Tisu kering saja', 'Kain seragam sekolah', 'Lap meja kelas'],
            answer: 'Air mengalir dan sabun',
            explanation: 'Sabun meluruhkan kotoran, minyak, dan kuman lalu dibilas bersih oleh air mengalir. Ajak murid mempraktikkan 6 langkah cuci tangan.',
          },
          {
            points: 200,
            q: 'Makanan bergizi yang kaya vitamin untuk menjaga daya tahan tubuh dan kesehatan mata murid adalah ...',
            opts: ['Permen warna-warni', 'Sayuran dan buah segar', 'Keripik terlalu asin', 'Minuman bersoda dingin'],
            answer: 'Sayuran dan buah segar',
            explanation: 'Sayuran hijau dan buah-buahan mengandung vitamin, mineral, dan serat penting agar tubuh murid kuat serta tidak mudah sakit.',
          },
          {
            points: 300,
            q: 'Tangan Aldi masih basah setelah mencuci tangan, lalu ia hendak mencolokkan steker kipas angin ke stopkontak listrik. Mengapa tindakan itu sangat berbahaya?',
            opts: [
              'Kipas angin langsung berubah menjadi dingin',
              'Air menghantarkan listrik sehingga dapat menyebabkan tersetrum',
              'Stopkontak akan berbau wangi sabun',
              'Steker menjadi terlalu licin untuk dilihat',
            ],
            answer: 'Air menghantarkan listrik sehingga dapat menyebabkan tersetrum',
            explanation: 'Air adalah penghantar listrik yang baik. Ingatkan murid untuk selalu mengeringkan tangan dulu dan meminta bantuan orang dewasa saat menyentuh stopkontak.',
          },
          {
            points: 500,
            q: 'Di halaman sekolah ada kaleng bekas terbuka yang menampung genangan air hujan. Mengapa murid dan guru harus segera menguras atau membuangnya?',
            opts: [
              'Agar halaman terlihat kosong tanpa benda',
              'Mencegah nyamuk demam berdarah bertelur di genangan air',
              'Supaya air hujan cepat berubah menjadi es batu',
              'Agar rumput tidak tumbuh di dekat pagar',
            ],
            answer: 'Mencegah nyamuk demam berdarah bertelur di genangan air',
            explanation: 'Nyamuk Aedes aegypti pembawa demam berdarah berkembang biak di genangan air bersih yang diam. Gerakan 3M (Menguras, Menutup, Mendaur ulang) melindungi kesehatan sekolah.',
          },
        ],
      },
      {
        id: 'fa4-tanah-air',
        title: 'Cinta Tanah Air',
        icon: '🦅',
        questions: [
          {
            points: 100,
            q: 'Lagu kebangsaan negara Indonesia yang dinyanyikan saat upacara bendera hari Senin adalah ...',
            opts: ['Indonesia Raya', 'Balonku Ada Lima', 'Pelangi-Pelangi', 'Naik Delman'],
            answer: 'Indonesia Raya',
            explanation: 'Lagu "Indonesia Raya" diciptakan oleh Wage Rudolf Supratman dan dinyanyikan dengan sikap sempurna penuh hormat.',
          },
          {
            points: 200,
            q: 'Lambang negara Indonesia yang gagah mencengkeram pita bertuliskan Bhinneka Tunggal Ika adalah ...',
            opts: ['Garuda Pancasila', 'Cendrawasih Putih', 'Harimau Sumatera', 'Komodo Raksasa'],
            answer: 'Garuda Pancasila',
            explanation: 'Burung Garuda Pancasila melambangkan kekuatan dan keagungan bangsa Indonesia dengan perisai lima sila di dadanya.',
          },
          {
            points: 300,
            q: 'Saat upacara bendera berlangsung khidmat, beberapa teman di belakangmu mengajak mengobrol dan bercanda. Sikap cinta tanah air yang tepat adalah ...',
            opts: [
              'Ikut tertawa keras agar tidak dianggap sombong',
              'Tetap berdiri tegak khidmat dan mengingatkan teman dengan isyarat tenang',
              'Duduk di lapangan sebelum upacara selesai',
              'Berlari kembali ke dalam ruang kelas',
            ],
            answer: 'Tetap berdiri tegak khidmat dan mengingatkan teman dengan isyarat tenang',
            explanation: 'Mengikuti upacara dengan tertib adalah wujud rasa syukur dan hormat murid kepada jasa para pahlawan kemerdekaan.',
          },
          {
            points: 500,
            q: 'Di pameran budaya sekolah, kelas lain menampilkan pakaian adat dan makanan tradisional dari daerah yang belum pernah kamu kenal. Cara terbaik menunjukkan bangga berbudaya Indonesia adalah ...',
            opts: [
              'Menolak berkunjung karena hanya menyukai budaya sendiri',
              'Mengunjungi dengan antusias, menghargai keunikannya, dan belajar mengenal maknanya',
              'Menyebut makanan tradisional daerah lain terasa aneh',
              'Menertawakan bentuk hiasan pakaian adat teman',
            ],
            answer: 'Mengunjungi dengan antusias, menghargai keunikannya, dan belajar mengenal maknanya',
            explanation: 'Rasa ingin tahu yang santun terhadap budaya Nusantara menumbuhkan rasa bangga dan persatuan di hati murid sejak kelas awal.',
          },
        ],
      },
      {
        id: 'fa4-aku-teman',
        title: 'Aturan & Toleransi',
        icon: '💛',
        questions: [
          {
            points: 100,
            q: 'Saat teman sedang beribadah sesuai ajaran agamanya, sikap kita sebaiknya ...',
            opts: [
              'Membuat suara bising di dekatnya',
              'Menjaga ketenangan dan menghormatinya',
              'Mengganggu perlengkapan ibadahnya',
              'Mengajak berteriak bersama-sama',
            ],
            answer: 'Menjaga ketenangan dan menghormatinya',
            explanation: 'Toleransi antarumat beragama merupakan pengamalan sila pertama Pancasila yang wajib dibiasakan murid setiap hari.',
          },
          {
            points: 200,
            q: 'Ketika hendak berjalan melewati depan guru yang sedang duduk, ungkapan santun yang tepat diucapkan adalah ...',
            opts: ['Minggir cepat!', 'Permisi, Bu/Pak', 'Diam saja sambil berlari', 'Halo kawan lama'],
            answer: 'Permisi, Bu/Pak',
            explanation: 'Mengucapkan "permisi" sambil sedikit membungkuk merupakan tata krama sopan santun budaya Indonesia.',
          },
          {
            points: 300,
            q: 'Di taman sekolah hanya ada satu ayunan, padahal 4 murid ingin bermain bersama. Cara paling adil agar semua senang tanpa bertengkar adalah ...',
            opts: [
              'Berlomba mendorong siapa yang paling kuat',
              'Membuat antrean dan bergantian bermain dengan waktu yang sama',
              'Menguasai ayunan sendirian sampai bel pulang',
              'Melarang murid kelas lain mendekati ayunan',
            ],
            answer: 'Membuat antrean dan bergantian bermain dengan waktu yang sama',
            explanation: 'Budaya antre melatih kesabaran, keadilan, dan pengendalian diri murid saat menggunakan fasilitas umum bersama.',
          },
          {
            points: 500,
            q: 'Saat bel pulang berbunyi, kamu melihat sampah bungkus jajanan di bawah mejamu, padahal bukan kamu yang membuangnya. Keputusan terbaik seorang murid yang bertanggung jawab adalah ...',
            opts: [
              'Membiarkannya karena bukan sampah milikmu',
              'Menendangnya ke bawah meja teman di sebelah',
              'Tetap membuangnya ke tempat sampah agar kelas bersih untuk semua',
              'Menyembunyikannya di dalam laci buku',
            ],
            answer: 'Tetap membuangnya ke tempat sampah agar kelas bersih untuk semua',
            explanation: 'Kepedulian terhadap kebersihan lingkungan sekolah tidak menunggu disuruh; inisiatif kecil murid menciptakan ruang belajar yang nyaman bagi seluruh kelas.',
          },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE B: KELAS 3–4 SD (4 Papan × 16 Soal = 64 Soal)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fb-petualang-1',
    fase: 'fase-b',
    title: 'Cerdas Cermat Kelas 3–4 (Set 1)',
    subtitle: 'Bilangan & Pecahan, Energi & Zat, Bahasa Indonesia, serta Norma & Keragaman',
    categories: [
      {
        id: 'fb1-matematika',
        title: 'Bilangan & Pecahan',
        icon: '➗',
        questions: [
          {
            points: 100,
            q: 'Berapakah hasil perkalian 8 × 7?',
            opts: ['48', '54', '56', '64'],
            answer: '56',
            explanation: '8 × 7 = 56 (dapat dihitung dari 8 × 5 = 40 ditambah 8 × 2 = 16). Strategi sifat distributif membantu murid menghafal perkalian.',
          },
          {
            points: 200,
            q: 'Manakah pecahan berikut yang senilai dengan 1/2?',
            opts: ['2/5', '3/6', '2/6', '3/4'],
            answer: '3/6',
            explanation: 'Pembilang dan penyebut 1/2 sama-sama dikalikan 3 menghasilkan 3/6. Ajak murid membuktikannya lewat lipatan kertas.',
          },
          {
            points: 300,
            q: 'Perpustakaan kelas menerima 72 buku cerita baru untuk dibagi sama rata ke 8 kelompok murid. Jika tiap kelompok sudah punya 3 buku lama, berapa jumlah buku tiap kelompok sekarang?',
            opts: ['9 buku', '11 buku', '12 buku', '15 buku'],
            answer: '12 buku',
            explanation: 'Buku baru per kelompok = 72 ÷ 8 = 9 buku. Ditambah 3 buku lama: 9 + 3 = 12 buku. Melatih murid menyelesaikan soal campuran pembagian dan penjumlahan.',
          },
          {
            points: 500,
            q: 'Kebun sekolah berbentuk persegi panjang berukuran 12 m × 8 m akan dipagari bambu di sekeliling tepinya, kecuali celah 2 m untuk pintu masuk. Berapa panjang pagar bambu yang dibutuhkan?',
            opts: ['38 m', '40 m', '42 m', '94 m'],
            answer: '38 m',
            explanation: 'Keliling penuh = 2 × (12 + 8) = 40 m. Karena ada celah pintu masuk sepanjang 2 m, pagar yang dibutuhkan = 40 m − 2 m = 38 m. Ingatkan murid membaca konteks soal secara utuh.',
          },
        ],
      },
      {
        id: 'fb1-ipas',
        title: 'Energi & Wujud Zat',
        icon: '⚡',
        questions: [
          {
            points: 100,
            q: 'Es batu yang dibiarkan di ruang terbuka lama-kelamaan berubah menjadi air. Peristiwa perubahan wujud ini disebut ...',
            opts: ['Membeku', 'Mencair', 'Mengembun', 'Menyublim'],
            answer: 'Mencair',
            explanation: 'Mencair adalah perubahan wujud benda padat menjadi cair karena menyerap energi panas dari lingkungan sekitar.',
          },
          {
            points: 200,
            q: 'Zat hijau daun yang berperan menangkap cahaya matahari pada proses fotosintesis disebut ...',
            opts: ['Klorofil', 'Oksigen', 'Karbon dioksida', 'Nektar'],
            answer: 'Klorofil',
            explanation: 'Klorofil memberi warna hijau pada daun dan berfungsi menyerap energi cahaya matahari untuk mengolah air serta karbon dioksida menjadi makanan.',
          },
          {
            points: 300,
            q: 'Nisa menjatuhkan bola kasti dan selembar kertas terbuka dari ketinggian yang sama. Mengapa bola kasti tiba lebih dulu di lantai padahal keduanya ditarik gaya gravitasi?',
            opts: [
              'Kertas tidak terkena gaya gravitasi bumi sama sekali',
              'Hambatan gaya gesek udara pada kertas terbuka lebih besar',
              'Bola kasti memiliki gaya magnet di dalamnya',
              'Kertas berubah wujud menjadi gas saat jatuh',
            ],
            answer: 'Hambatan gaya gesek udara pada kertas terbuka lebih besar',
            explanation: 'Permukaan kertas yang lebar menahan lebih banyak udara sehingga gaya gesek udaranya besar dan memperlambat jatuh. Coba uji di kelas bersama murid dengan meremas kertas menjadi bola.',
          },
          {
            points: 500,
            q: 'Di sebuah kebun stroberi, populasi lebah berkurang drastis karena penyemprotan pestisida berlebih. Mengapa hasil panen buah stroberi ikut menurun tajam?',
            opts: [
              'Akar stroberi tidak lagi menyerap air tanah',
              'Proses penyerbukan serbuk sari dari benang sari ke kepala putik terhambat',
              'Daun stroberi kehilangan seluruh zat klorofilnya',
              'Batang stroberi tidak bisa berdiri tegak tanpa lebah',
            ],
            answer: 'Proses penyerbukan serbuk sari dari benang sari ke kepala putik terhambat',
            explanation: 'Lebah membantu memindahkan serbuk sari dari benang sari (jantan) ke putik (betina) agar terjadi pembuahan menjadi buah. Ajak murid melihat keterkaitan hewan dan tumbuhan.',
          },
        ],
      },
      {
        id: 'fb1-bindo',
        title: 'Bahasa Indonesia',
        icon: '✍️',
        questions: [
          {
            points: 100,
            q: 'Gagasan utama yang menjadi inti pembahasan dalam sebuah paragraf disebut ...',
            opts: ['Ide pokok', 'Kalimat penjelas', 'Kata sapaan', 'Daftar pustaka'],
            answer: 'Ide pokok',
            explanation: 'Ide pokok berada di dalam kalimat utama dan dikembangkan oleh beberapa kalimat penjelas. Latih murid menemukannya pada bacaan singkat.',
          },
          {
            points: 200,
            q: 'Manakah kalimat berikut yang merupakan kalimat transitif (memerlukan objek)?',
            opts: [
              'Adik tidur pulas di kamar.',
              'Burung terbang tinggi di langit.',
              'Sinta membaca buku dongeng.',
              'Air sungai mengalir deras.',
            ],
            answer: 'Sinta membaca buku dongeng.',
            explanation: 'Kalimat transitif memiliki objek langsung yang dikenai tindakan: "Sinta" (subjek) + "membaca" (predikat) + "buku dongeng" (objek).',
          },
          {
            points: 300,
            q: 'Manakah kalimat yang penulisan kata berimbuhan me- pada kata dasar berawalan k, t, s, p sudah BENAR semua?',
            opts: [
              'Ibu mensapu halaman dan menpotong buah.',
              'Ibu menyapu halaman dan memotong buah.',
              'Ibu mesapu halaman dan mempotong buah.',
              'Ibu menyapu halaman dan menpotong buah.',
            ],
            answer: 'Ibu menyapu halaman dan memotong buah.',
            explanation: 'Huruf k, t, s, p yang diikuti vokal luluh saat bertemu awalan me-: me- + sapu = menyapu, me- + potong = memotong. Ajak murid berlatih kata dasar lain seperti tulis dan kupas.',
          },
          {
            points: 500,
            q: 'Bacalah kutipan: "Bel istirahat menjerit nyaring, sementara awan kelabu mulai menangis membasahi lapangan." Mengapa penulis menggunakan majas personifikasi tersebut?',
            opts: [
              'Agar laporan percobaan sains terlihat kaku',
              'Menghidupkan suasana cerita dengan memberi sifat manusia pada benda dan alam',
              'Karena awan benar-benar memiliki mata untuk menangis',
              'Untuk menyembunyikan informasi utama cerita',
            ],
            answer: 'Menghidupkan suasana cerita dengan memberi sifat manusia pada benda dan alam',
            explanation: 'Majas personifikasi ("menjerit", "menangis") membuat pembaca lebih mudah membayangkan suasana cerita secara emosional dan ekspresif.',
          },
        ],
      },
      {
        id: 'fb1-pancasila',
        title: 'Norma & Keragaman',
        icon: '🏛️',
        questions: [
          {
            points: 100,
            q: 'Semboyan negara Indonesia "Bhinneka Tunggal Ika" memiliki arti ...',
            opts: [
              'Bersatu kita teguh bercerai kita runtuh',
              'Berbeda-beda tetapi tetap satu jua',
              'Maju tak gentar membela yang benar',
              'Satu nusa satu bangsa satu bahasa',
            ],
            answer: 'Berbeda-beda tetapi tetap satu jua',
            explanation: 'Bhinneka Tunggal Ika berasal dari Kitab Sutasoma karya Mpu Tantular, mengingatkan murid bahwa keberagaman justru menyatukan bangsa.',
          },
          {
            points: 200,
            q: 'Manakah yang merupakan contoh kewajiban murid di lingkungan sekolah?',
            opts: [
              'Mendapat bimbingan dari guru',
              'Menggunakan perpustakaan sekolah',
              'Menaati tata tertib dan menjaga kebersihan kelas',
              'Memperoleh nilai hasil belajar',
            ],
            answer: 'Menaati tata tertib dan menjaga kebersihan kelas',
            explanation: 'Kewajiban adalah sesuatu yang harus dilaksanakan dengan penuh tanggung jawab, sedangkan tiga pilihan lain merupakan hak murid di sekolah.',
          },
          {
            points: 300,
            q: 'Hasil musyawarah kelas menyepakati karya wisata ke museum, padahal kamu tadi mengusulkan kebun raya. Sikap yang mencerminkan Pancasila sila keempat adalah ...',
            opts: [
              'Menolak ikut karya wisata sebagai bentuk protes',
              'Menerima keputusan bersama dengan lapang dada dan ikut menyukseskannya',
              'Mengajak teman membatalkan kesepakatan kelas',
              'Meminta voting diulang sampai pilihanmu menang',
            ],
            answer: 'Menerima keputusan bersama dengan lapang dada dan ikut menyukseskannya',
            explanation: 'Sila keempat menanamkan jiwa demokratis: bebas menyampaikan usul saat musyawarah, lalu kompak menjalankan hasil keputusan bersama.',
          },
          {
            points: 500,
            q: 'Saat mengerjakan kuis tanpa diawasi guru, Bagas tergoda menyontek buku di laci, tetapi ia mengurungkan niat karena merasa tidak jujur pada dirinya sendiri. Sikap Bagas menaati norma ...',
            opts: [
              'Norma hukum tertulis',
              'Norma kesusilaan yang bersumber dari hati nurani',
              'Norma lalu lintas jalan raya',
              'Norma adat istiadat daerah',
            ],
            answer: 'Norma kesusilaan yang bersumber dari hati nurani',
            explanation: 'Norma kesusilaan berakar dari suara hati nurani untuk berbuat jujur dan benar meski tidak ada orang lain yang mengawasi. Ajak murid meneladani integritas Bagas.',
          },
        ],
      },
    ],
  },

  {
    id: 'fb-petualang-2',
    fase: 'fase-b',
    title: 'Petualang Pintar Kelas 3–4 (Set 2)',
    subtitle: 'Sudut & Pengukuran, Ekosistem & Bumi, Everyday English, dan Budaya Nusantara',
    categories: [
      {
        id: 'fb2-geometri',
        title: 'Sudut & Pengukuran',
        icon: '📐',
        questions: [
          {
            points: 100,
            q: 'Besar sudut siku-siku yang sering kita lihat pada pojok buku tulis adalah ...',
            opts: ['45°', '60°', '90°', '180°'],
            answer: '90°',
            explanation: 'Sudut siku-siku tepat berukuran 90°. Sudut kurang dari 90° disebut lancip, sedangkan sudut antara 90° dan 180° disebut tumpul.',
          },
          {
            points: 200,
            q: 'Panjang pita Dara adalah 3 meter. Jika diubah ke satuan sentimeter (cm), panjang pita tersebut adalah ...',
            opts: ['30 cm', '300 cm', '3.000 cm', '30.000 cm'],
            answer: '300 cm',
            explanation: '1 meter = 100 cm, sehingga 3 meter = 3 × 100 cm = 300 cm. Ajak murid mengingat tangga satuan panjang meter ke sentimeter turun 2 tingkat.',
          },
          {
            points: 300,
            q: 'Pak Tukang ingin menutup lantai musala kecil seluas 324 cm² dengan ubin persegi bersisi 9 cm. Berapa banyak ubin yang diperlukan?',
            opts: ['3 ubin', '4 ubin', '6 ubin', '9 ubin'],
            answer: '4 ubin',
            explanation: 'Luas satu ubin = 9 cm × 9 cm = 81 cm². Banyak ubin yang diperlukan = 324 ÷ 81 = 4 ubin. Ajak murid menerapkan konsep luas persegi dalam persoalan nyata.',
          },
          {
            points: 500,
            q: 'Lomba menggambar di aula dimulai pukul 08.15 dan berlangsung 2 jam 15 menit. Setelah itu ada istirahat 20 menit sebelum pengumuman juara. Pukul berapa pengumuman juara dimulai?',
            opts: ['10.30', '10.45', '10.50', '11.00'],
            answer: '10.50',
            explanation: 'Selesai lomba: 08.15 + 2 jam 15 menit = 10.30. Ditambah istirahat 20 menit: 10.30 + 20 menit = 10.50. Latih murid menjumlahkan durasi jam dan menit secara terpisah.',
          },
        ],
      },
      {
        id: 'fb2-ekosistem',
        title: 'Ekosistem & Bumi',
        icon: '🌍',
        questions: [
          {
            points: 100,
            q: 'Dalam rantai makanan di sawah (padi → tikus → ular → elang), makhluk hidup yang berperan sebagai produsen adalah ...',
            opts: ['Padi', 'Tikus', 'Ular', 'Elang'],
            answer: 'Padi',
            explanation: 'Tumbuhan hijau seperti padi disebut produsen karena mampu menghasilkan makanan sendiri melalui proses fotosintesis.',
          },
          {
            points: 200,
            q: 'Pada peta konvensional, arah mata angin yang berlawanan langsung dengan arah Timur adalah ...',
            opts: ['Utara', 'Selatan', 'Barat', 'Tenggara'],
            answer: 'Barat',
            explanation: 'Empat arah mata angin utama saling berpasangan: Utara berlawanan dengan Selatan, sedangkan Timur berlawanan dengan Barat.',
          },
          {
            points: 300,
            q: 'Air termasuk sumber daya alam yang dapat diperbarui lewat siklus air, namun kekeringan tetap bisa terjadi saat kemarau. Langkah pelestarian terbaik di sekolah adalah ...',
            opts: [
              'Menutup seluruh halaman sekolah dengan beton rapat',
              'Membuat lubang biopori, menanam pohon, dan menghemat air keran',
              'Membiarkan keran mengalir terus agar pipa bersih',
              'Menebang pohon besar di sekitar sekolah',
            ],
            answer: 'Membuat lubang biopori, menanam pohon, dan menghemat air keran',
            explanation: 'Lubang biopori dan akar pohon membantu air hujan meresap menjadi cadangan air tanah, sementara hemat air mencegah pemborosan.',
          },
          {
            points: 500,
            q: 'Saat mengamati kebun, Tari melihat nimfa belalang sudah mirip induknya tanpa sayap penuh, sedangkan ulat kupu-kupu sangat berbeda dari induknya. Kesimpulan tepat pengamatan Tari adalah ...',
            opts: [
              'Belalang tidak pernah mengalami perubahan ukuran tubuh',
              'Belalang mengalami metamorfosis tidak sempurna tanpa fase kepompong',
              'Kupu-kupu tidak memiliki tahap telur dalam daur hidupnya',
              'Ulat dan nimfa sama-sama langsung bisa terbang tinggi',
            ],
            answer: 'Belalang mengalami metamorfosis tidak sempurna tanpa fase kepompong',
            explanation: 'Metamorfosis tidak sempurna (telur → nimfa → dewasa) menghasilkan hewan muda yang mirip induk, berbeda dengan metamorfosis sempurna kupu-kupu yang melewati tahap larva dan kepompong.',
          },
        ],
      },
      {
        id: 'fb2-inggris',
        title: 'Everyday English',
        icon: '🗣️',
        questions: [
          {
            points: 100,
            q: 'Hari Rabu dalam bahasa Inggris disebut ...',
            opts: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'],
            answer: 'Wednesday',
            explanation: 'Urutan hari sekolah dalam bahasa Inggris: Monday (Senin), Tuesday (Selasa), Wednesday (Rabu), Thursday (Kamis), Friday (Jumat).',
          },
          {
            points: 200,
            q: 'Lengkapi kalimat berikut: "Dina is ... a storybook in the library."',
            opts: ['reading', 'cooking', 'swimming', 'sleeping'],
            answer: 'reading',
            explanation: 'Di perpustakaan ("library"), aktivitas yang tepat bersama buku cerita ("storybook") adalah "reading" (sedang membaca).',
          },
          {
            points: 300,
            q: 'Read the clue: "The red book is on the desk. The ruler is under the red book." Di manakah posisi penggaris (ruler)?',
            opts: [
              'Di dalam tas sekolah',
              'Di antara meja dan buku merah (di bawah buku merah)',
              'Di atas lemari kelas',
              'Di belakang papan tulis',
            ],
            answer: 'Di antara meja dan buku merah (di bawah buku merah)',
            explanation: 'Preposisi "on" berarti menempel di atas permukaan dan "under" berarti di bawah. Jadi penggaris berada tepat di bawah buku merah di atas meja.',
          },
          {
            points: 500,
            q: 'English class starts at "half past seven" (07.30) and finishes 45 minutes later. Pukul berapa pelajaran Bahasa Inggris berakhir?',
            opts: ['07.45', '08.00', '08.15', '08.30'],
            answer: '08.15',
            explanation: '"Half past seven" adalah 07.30. Tambah 30 menit menjadi 08.00, lalu tambah sisa 15 menit menjadi 08.15 (a quarter past eight). Latih murid menggabungkan literasi bahasa dan waktu.',
          },
        ],
      },
      {
        id: 'fb2-budaya',
        title: 'Budaya Nusantara',
        icon: '🎭',
        questions: [
          {
            points: 100,
            q: 'Kain bermotif khas Indonesia yang dibuat dengan malam/lilin dan diakui UNESCO sebagai warisan dunia adalah ...',
            opts: ['Batik', 'Denim', 'Flanel', 'Wol'],
            answer: 'Batik',
            explanation: 'Batik Indonesia ditetapkan UNESCO sebagai Warisan Budaya Takbenda pada 2 Oktober 2009, yang diperingati setiap tahun sebagai Hari Batik Nasional.',
          },
          {
            points: 200,
            q: 'Alat musik tradisional dari bambu yang dimainkan dengan cara digoyangkan dan berasal dari Jawa Barat adalah ...',
            opts: ['Sasando', 'Angklung', 'Tifa', 'Kolintang'],
            answer: 'Angklung',
            explanation: 'Angklung berasal dari tanah Sunda (Jawa Barat). Setiap angklung menghasilkan satu nada sehingga memerlukan kerja sama tim saat dimainkan.',
          },
          {
            points: 300,
            q: 'Rumah Gadang di Sumatera Barat dibangun berbentuk rumah panggung dengan atap gonjong runcing curam. Selain nilai budaya Minangkabau, manfaat praktis atap curam tersebut adalah ...',
            opts: [
              'Menahan tumpukan salju musim dingin',
              'Air hujan deras cepat mengalir turun dan ruang dalam tetap sejuk',
              'Memudahkan rumah dipindahkan ke tengah laut',
              'Menghalangi seluruh udara masuk ke rumah',
            ],
            answer: 'Air hujan deras cepat mengalir turun dan ruang dalam tetap sejuk',
            explanation: 'Arsitektur rumah adat Nusantara sarat kearifan lokal tropis: atap curam mencegah kebocoran saat hujan lebat dan rongga atap membantu sirkulasi udara.',
          },
          {
            points: 500,
            q: 'Tari Saman dari Aceh dipentaskan berbaris rapat tanpa alat musik, hanya mengandalkan syair dan tepukan serempak yang kian cepat. Nilai karakter utama yang dilatih murid adalah ...',
            opts: [
              'Berlomba menonjolkan gerakan sendiri-sendiri',
              'Kekompakan tim, disiplin ritme, dan saling mendengar satu sama lain',
              'Bergerak pelan tanpa mengikuti aba-aba pemimpin',
              'Menghindari kerja sama dengan teman sebelah',
            ],
            answer: 'Kekompakan tim, disiplin ritme, dan saling mendengar satu sama lain',
            explanation: 'Tari Saman diakui UNESCO sebagai Warisan Budaya Dunia; keindahannya lahir dari harmoni kolektif, konsentrasi, dan saling menghormati antarmurid.',
          },
        ],
      },
    ],
  },

  {
    id: 'fb-ipas-matematika-3',
    fase: 'fase-b',
    title: 'Eksplorasi IPAS & Mat Kelas 3–4 (Set 3)',
    subtitle: 'Pecahan & Desimal, Diagram & Pola, Gaya & Bunyi, serta Bentang Alam & Iklim',
    categories: [
      {
        id: 'fb3-pecahan-desimal',
        title: 'Pecahan & Desimal',
        icon: '🍕',
        questions: [
          {
            points: 100,
            q: 'Bentuk bilangan desimal dari pecahan 3/10 adalah ...',
            opts: ['0,03', '0,3', '3,0', '3,10'],
            answer: '0,3',
            explanation: 'Penyebut 10 berarti satu angka di belakang koma (persepuluhan), sehingga 3/10 = 0,3. Ajak murid membandingkannya dengan 3/100 = 0,03.',
          },
          {
            points: 200,
            q: 'Urutan pecahan berikut dari yang terkecil hingga terbesar adalah ...',
            opts: ['1/2, 1/4, 1/8', '1/4, 1/8, 1/2', '1/8, 1/4, 1/2', '1/8, 1/2, 1/4'],
            answer: '1/8, 1/4, 1/2',
            explanation: 'Jika pembilangnya sama (1), semakin besar penyebutnya maka potongan pecahannya semakin kecil. Jadi 1/8 < 1/4 < 1/2.',
          },
          {
            points: 300,
            q: 'Sebuah loyang martabak dipotong menjadi 8 bagian sama besar. Ayah memakan 3 potong dan Ibu memakan 2 potong. Bagian martabak yang masih tersisa adalah ...',
            opts: ['2/8 bagian', '3/8 bagian', '5/8 bagian', '6/8 bagian'],
            answer: '3/8 bagian',
            explanation: 'Total yang dimakan = 3/8 + 2/8 = 5/8 bagian. Sisa martabak = 8/8 − 5/8 = 3/8 bagian. Ajak murid memvisualisasikan potongan kue bersama.',
          },
          {
            points: 500,
            q: 'Dita minum 0,6 liter air pada pagi hari dan 0,75 liter air pada siang hari. Jika target minum Dita 2 liter sehari, berapa liter air lagi yang perlu diminum Dita?',
            opts: ['0,55 liter', '0,65 liter', '0,75 liter', '1,35 liter'],
            answer: '0,65 liter',
            explanation: 'Total diminum = 0,60 + 0,75 = 1,35 liter. Sisa target = 2,00 − 1,35 = 0,65 liter. Ingatkan murid menyejajarkan tanda koma saat menjumlah dan mengurang desimal.',
          },
        ],
      },
      {
        id: 'fb3-data-pola',
        title: 'Diagram & Pola',
        icon: '📈',
        questions: [
          {
            points: 100,
            q: 'Pada diagram gambar (piktogram), jika 1 gambar apel mewakili 2 buah apel, maka 4 gambar apel mewakili ...',
            opts: ['4 buah apel', '6 buah apel', '8 buah apel', '10 buah apel'],
            answer: '8 buah apel',
            explanation: '4 gambar × 2 apel per gambar = 8 buah apel. Selalu ingatkan murid memeriksa keterangan skala pada diagram gambar.',
          },
          {
            points: 200,
            q: 'Perhatikan pola bilangan berikut: 4, 9, 14, 19, ... Bilangan selanjutnya adalah ...',
            opts: ['22', '23', '24', '25'],
            answer: '24',
            explanation: 'Selisih antarbilangan tetap +5 (4+5=9, 9+5=14, 14+5=19), maka bilangan berikutnya adalah 19 + 5 = 24.',
          },
          {
            points: 300,
            q: 'Data peminjaman buku kelas 4: Senin 12 buku, Selasa 18 buku, Rabu 15 buku, dan Kamis 21 buku. Berapa selisih peminjaman antara hari paling ramai dan paling sepi?',
            opts: ['6 buku', '9 buku', '12 buku', '33 buku'],
            answer: '9 buku',
            explanation: 'Hari paling ramai adalah Kamis (21 buku) dan paling sepi Senin (12 buku). Selisihnya = 21 − 12 = 9 buku. Melatih murid menafsirkan jangkauan data.',
          },
          {
            points: 500,
            q: 'Panitia menyusun kursi aula berpola: baris ke-1 ada 6 kursi, baris ke-2 ada 9 kursi, baris ke-3 ada 12 kursi, bertambah 3 kursi tiap baris. Berapa banyak kursi pada baris ke-6?',
            opts: ['15 kursi', '18 kursi', '21 kursi', '24 kursi'],
            answer: '21 kursi',
            explanation: 'Urutan kursi tiap baris: b1=6, b2=9, b3=12, b4=15, b5=18, b6=21 kursi. Ajak murid menuliskan tabel pola agar tidak melompati urutan baris.',
          },
        ],
      },
      {
        id: 'fb3-gaya-bunyi',
        title: 'Gaya, Magnet & Bunyi',
        icon: '🧲',
        questions: [
          {
            points: 100,
            q: 'Benda berikut yang paling kuat ditarik oleh magnet adalah ...',
            opts: ['Penghapus karet', 'Paku besi', 'Penggaris plastik', 'Sedotan kertas'],
            answer: 'Paku besi',
            explanation: 'Benda magnetis terbuat dari logam tertentu seperti besi, baja, atau nikel, sedangkan karet, plastik, dan kertas bersifat nonmagnetis.',
          },
          {
            points: 200,
            q: 'Jika dua kutub magnet yang senama (kutub Utara didekatkan dengan kutub Utara) saling berhadapan, keduanya akan ...',
            opts: ['Saling tarik-menarik', 'Saling tolak-menolak', 'Melebur menjadi satu', 'Berhenti bersifat magnet'],
            answer: 'Saling tolak-menolak',
            explanation: 'Sifat dasar magnet: kutub senama (U–U atau S–S) tolak-menolak, sedangkan kutub berlawanan (U–S) saling tarik-menarik.',
          },
          {
            points: 300,
            q: 'Mengapa permukaan sol sepatu olahraga dan ban sepeda dibuat beralur kasar, tidak dibuat licin rata?',
            opts: [
              'Menghilangkan gaya gravitasi bumi',
              'Memperbesar gaya gesek agar murid tidak mudah terpeleset',
              'Agar sepatu menghasilkan bunyi sangat nyaring',
              'Mengurangi berat tubuh pemakainya',
            ],
            answer: 'Memperbesar gaya gesek agar murid tidak mudah terpeleset',
            explanation: 'Alur kasar memperbesar gaya gesek antara sepatu/ban dan lantai sehingga cengkeraman kuat dan aman saat berlari atau mengerem.',
          },
          {
            points: 500,
            q: 'Teriakan di dekat tebing batu memantul terdengar kembali sebagai gema, sedangkan di studio rekaman berlapis busa tidak bergema. Mengapa demikian?',
            opts: [
              'Udara di studio tidak mengandung oksigen',
              'Tebing keras memantulkan gelombang bunyi, sedangkan busa empuk menyerap bunyi',
              'Bunyi hanya bisa merambat di luar ruangan terbuka',
              'Busa memantulkan bunyi lebih keras dari batu tebing',
            ],
            answer: 'Tebing keras memantulkan gelombang bunyi, sedangkan busa empuk menyerap bunyi',
            explanation: 'Benda keras dan rapat memantulkan bunyi, sedangkan benda lunak berpori seperti busa, karpet, dan kain meredam bunyi agar suara di ruangan tetap jernih.',
          },
        ],
      },
      {
        id: 'fb3-peta-iklim',
        title: 'Bentang Alam & Iklim',
        icon: '⛰️',
        questions: [
          {
            points: 100,
            q: 'Wilayah daratan luas yang berada lebih tinggi dari permukaan laut dengan udara sejuk dan cocok untuk perkebunan teh disebut ...',
            opts: ['Pantai', 'Dataran tinggi', 'Rawa bakau', 'Teluk'],
            answer: 'Dataran tinggi',
            explanation: 'Dataran tinggi bersuhu sejuk sehingga banyak dimanfaatkan untuk pertanian sayuran, buah stroberi, dan perkebunan teh.',
          },
          {
            points: 200,
            q: 'Pada peta kenampakan alam, warna biru umumnya melambangkan wilayah ...',
            opts: [
              'Gunung berapi aktif',
              'Hutan lindung lebat',
              'Perairan seperti laut, danau, dan sungai',
              'Jalan raya antarkota',
            ],
            answer: 'Perairan seperti laut, danau, dan sungai',
            explanation: 'Simbol warna pada peta membantu murid membaca ketinggian dan bentang alam: biru untuk perairan, hijau untuk dataran rendah, dan cokelat untuk pegunungan.',
          },
          {
            points: 300,
            q: 'Banyak warga pesisir pantai bekerja sebagai nelayan dan petani garam, sedangkan warga pegunungan menjadi petani sayuran. Hal ini menunjukkan bahwa ...',
            opts: [
              'Semua daerah wajib memiliki pekerjaan persis sama',
              'Kondisi bentang alam memengaruhi kegiatan ekonomi masyarakat setempat',
              'Warga pegunungan tidak boleh mengonsumsi ikan laut',
              'Garam hanya dapat diproduksi di puncak gunung',
            ],
            answer: 'Kondisi bentang alam memengaruhi kegiatan ekonomi masyarakat setempat',
            explanation: 'Manusia beradaptasi memanfaatkan potensi sumber daya alam di lingkungannya, lalu saling melengkapi kebutuhan melalui perdagangan antardaerah.',
          },
          {
            points: 500,
            q: 'Hutan bakau (mangrove) di tepi pantai banyak ditebang tanpa penanaman pengganti. Dampak lingkungan paling serius bagi warga pesisir adalah ...',
            opts: [
              'Air laut berubah menjadi air tawar',
              'Abrasi pantai meningkat dan tempat berlindung ikan-ikan kecil rusak',
              'Suhu puncak gunung menjadi jauh lebih dingin',
              'Matahari terbit dari arah barat',
            ],
            answer: 'Abrasi pantai meningkat dan tempat berlindung ikan-ikan kecil rusak',
            explanation: 'Akar rapat hutan bakau memecah energi ombak untuk menahan pengikisan pantai (abrasi) sekaligus menjadi rumah bagi kepiting, udang, dan bibit ikan.',
          },
        ],
      },
    ],
  },

  {
    id: 'fb-literasi-english-4',
    fase: 'fase-b',
    title: 'Literasi & English Kelas 3–4 (Set 4)',
    subtitle: 'Teks Prosedur, Fabel & Pantun, English Around Us, serta Hak & Musyawarah',
    categories: [
      {
        id: 'fb4-prosedur',
        title: 'Teks Prosedur & Info',
        icon: '📝',
        questions: [
          {
            points: 100,
            q: 'Teks yang berisi tahapan langkah-langkah berurutan untuk membuat atau melakukan sesuatu disebut ...',
            opts: ['Teks prosedur', 'Teks dongeng', 'Teks pantun', 'Teks biografi'],
            answer: 'Teks prosedur',
            explanation: 'Teks prosedur memandu pembaca melakukan kegiatan secara sistematis, misalnya resep minuman sehat atau cara mencuci tangan yang benar.',
          },
          {
            points: 200,
            q: 'Kata kerja perintah seperti "Tuangkan", "Aduklah", dan "Potong" paling banyak ditemukan pada ...',
            opts: [
              'Daftar isi kamus',
              'Langkah-langkah resep atau petunjuk pembuatan',
              'Judul puisi sedih',
              'Peta buta kepulauan',
            ],
            answer: 'Langkah-langkah resep atau petunjuk pembuatan',
            explanation: 'Ciri kebahasaan teks prosedur adalah penggunaan kalimat perintah (imperatif) yang jelas, ringkas, dan mudah diikuti murid.',
          },
          {
            points: 300,
            q: 'Perhatikan langkah acak membuat teh hangat: (1) Aduk hingga gula larut, (2) Masukkan kantong teh dan gula ke gelas, (3) Tuangkan air panas secukupnya, (4) Sajikan selagi hangat. Urutan prosedur yang tepat adalah ...',
            opts: ['1 – 2 – 3 – 4', '2 – 3 – 1 – 4', '3 – 1 – 2 – 4', '2 – 1 – 4 – 3'],
            answer: '2 – 3 – 1 – 4',
            explanation: 'Urutan logis: siapkan teh dan gula di gelas (2), tuang air panas (3), aduk sampai larut (1), lalu sajikan (4). Melatih penalaran sekuensial murid.',
          },
          {
            points: 500,
            q: 'Pada label vitamin tertulis: "Aturan pakai: Anak 6–12 tahun diminum 1 sendok takar, 2 kali sehari sesudah makan." Jika Rani berusia 9 tahun, aturan minum yang tepat adalah ...',
            opts: [
              'Sekaligus 4 sendok takar sebelum tidur',
              'Total 2 sendok takar sehari, masing-masing 1 sendok sesudah makan',
              'Minum setiap satu jam sebelum sarapan',
              'Boleh diminum sesuka hati tanpa takaran',
            ],
            answer: 'Total 2 sendok takar sehari, masing-masing 1 sendok sesudah makan',
            explanation: 'Membaca informasi kemasan secara cermat adalah keterampilan literasi fungsional penting agar murid aman mengikuti petunjuk dosis.',
          },
        ],
      },
      {
        id: 'fb4-fabel-puisi',
        title: 'Fabel, Pantun & Puisi',
        icon: '🦊',
        questions: [
          {
            points: 100,
            q: 'Cerita fiksi yang tokoh utamanya hewan yang dapat berbicara dan berperilaku seperti manusia disebut ...',
            opts: ['Fabel', 'Berita harian', 'Laporan cuaca', 'Kamus bahasa'],
            answer: 'Fabel',
            explanation: 'Fabel menggunakan karakter hewan (seperti kancil, semut, atau kelinci) untuk menyampaikan pesan moral yang menyenangkan bagi murid.',
          },
          {
            points: 200,
            q: 'Dalam pantun empat baris bersajak a-b-a-b, baris ketiga dan keempat disebut bagian ...',
            opts: ['Sampiran', 'Isi pantun', 'Judul buku', 'Daftar pustaka'],
            answer: 'Isi pantun',
            explanation: 'Baris ke-1 dan ke-2 adalah sampiran pembuka rima, sedangkan baris ke-3 dan ke-4 merupakan isi yang memuat pesan utama pantun.',
          },
          {
            points: 300,
            q: 'Bacalah pantun: "Jalan-jalan ke Kota Blitar / Jangan lupa membeli duku / Jika ingin menjadi pintar / Rajin-rajinlah membaca buku." Amanat utama pantun tersebut adalah ...',
            opts: [
              'Semua murid wajib membeli buah duku',
              'Rajin membaca buku membantu murid menambah ilmu pengetahuan',
              'Kota Blitar adalah satu-satunya tempat belajar',
              'Membaca buku hanya dilakukan saat liburan',
            ],
            answer: 'Rajin membaca buku membantu murid menambah ilmu pengetahuan',
            explanation: 'Amanat pantun selalu digali dari bagian isi (baris 3 dan 4), bukan dari sampirannya. Ajak murid mencoba membuat satu bait pantun nasihat.',
          },
          {
            points: 500,
            q: 'Dalam fabel "Semut dan Belalang", Semut tekun menyimpan makanan di musim panas sementara Belalang terus bermain hingga kelaparan saat musim hujan. Mengapa pengarang memakai dua karakter kontras tersebut?',
            opts: [
              'Karena belalang tidak suka suara hujan',
              'Agar murid mudah membandingkan akibat sikap tekun dan sikap menunda pekerjaan',
              'Karena semut tidak membutuhkan makanan saat hujan',
              'Agar cerita berakhir tanpa pesan moral apa pun',
            ],
            answer: 'Agar murid mudah membandingkan akibat sikap tekun dan sikap menunda pekerjaan',
            explanation: 'Tokoh berwatak kontras (protagonis tekun vs. tokoh lalai) memperjelas nilai ketekunan dan perencanaan sejak dini bagi murid.',
          },
        ],
      },
      {
        id: 'fb4-english-vocab',
        title: 'English Around Us',
        icon: '🇬🇧',
        questions: [
          {
            points: 100,
            q: 'Which room in a school has many bookshelves for students to borrow storybooks?',
            opts: ['Kitchen', 'Library', 'Garage', 'Bedroom'],
            answer: 'Library',
            explanation: '"Library" berarti perpustakaan tempat murid membaca dan meminjam buku cerita dengan tenang.',
          },
          {
            points: 200,
            q: 'Choose the correct English sentence to describe a ripe banana:',
            opts: [
              'A banana is yellow and sweet.',
              'A banana are blue and sour.',
              'A banana am square and salty.',
              'A banana is fly in the sky.',
            ],
            answer: 'A banana is yellow and sweet.',
            explanation: 'Subjek tunggal "A banana" berpasangan dengan to be "is", dan kata sifat yang tepat adalah "yellow" (kuning) serta "sweet" (manis).',
          },
          {
            points: 300,
            q: 'Read the classroom sign: "Keep the classroom clean! Put your trash in the bin." What should students do after eating snacks?',
            opts: [
              'Leave the wrappers under the desk',
              'Throw the wrappers into the trash bin',
              'Hide the wrappers inside a library book',
              'Drop the wrappers on the playground',
            ],
            answer: 'Throw the wrappers into the trash bin',
            explanation: 'Frasa "Put your trash in the bin" adalah imbauan membuang sampah bungkus makanan ke tempat sampah agar kelas selalu bersih.',
          },
          {
            points: 500,
            q: 'Read carefully: "Budi has Math on Monday and Wednesday. He has Art on Thursday. Today is Tuesday." Tomorrow Budi will bring his Math notebook because tomorrow is ...',
            opts: ['Monday', 'Wednesday', 'Thursday', 'Friday'],
            answer: 'Wednesday',
            explanation: 'Jika hari ini Selasa ("Tuesday"), maka besok adalah Rabu ("Wednesday"). Sesuai jadwal, Budi memiliki pelajaran Matematika pada hari Rabu.',
          },
        ],
      },
      {
        id: 'fb4-musyawarah',
        title: 'Hak & Musyawarah',
        icon: '⚖️',
        questions: [
          {
            points: 100,
            q: 'Pemimpin diskusi yang bertugas menjaga jalannya musyawarah kelas tetap tertib dan adil disebut ...',
            opts: [
              'Penonton pasif',
              'Moderator atau ketua musyawarah',
              'Juri lomba lari',
              'Petugas parkir',
            ],
            answer: 'Moderator atau ketua musyawarah',
            explanation: 'Pemimpin musyawarah memberi kesempatan bicara secara adil dan merangkum kesepakatan bersama seluruh murid.',
          },
          {
            points: 200,
            q: 'Jika hak murid di sekolah adalah menikmati ruang kelas yang bersih dan nyaman, kewajiban yang seimbang dengannya adalah ...',
            opts: [
              'Menunggu petugas kebersihan saja',
              'Ikut melaksanakan jadwal piket kebersihan kelas',
              'Mencoret dinding kelas dengan spidol',
              'Membiarkan papan tulis tetap penuh coretan',
            ],
            answer: 'Ikut melaksanakan jadwal piket kebersihan kelas',
            explanation: 'Menjalankan piket bersama adalah kewajiban agar hak belajar di kelas bersih dapat dirasakan oleh semua murid.',
          },
          {
            points: 300,
            q: 'Saat rapat pemilihan lomba 17 Agustus, dua usulan mendapat dukungan hampir sama dan kelas mulai gaduh. Langkah terbaik ketua musyawarah agar keputusan tetap adil adalah ...',
            opts: [
              'Langsung memutuskan sendiri tanpa mendengar teman',
              'Menenangkan peserta, mendengar alasan tiap usulan, lalu mencari mufakat bersama',
              'Membubarkan rapat dan membatalkan lomba kelas',
              'Hanya mengizinkan sahabat dekatnya berbicara',
            ],
            answer: 'Menenangkan peserta, mendengar alasan tiap usulan, lalu mencari mufakat bersama',
            explanation: 'Musyawarah mengedepankan akal sehat, suasana tertib, dan semangat persatuan sebelum mengambil suara terbanyak bila mufakat belum tercapai.',
          },
          {
            points: 500,
            q: 'Seorang murid menuntut haknya bermain bola lebih lama, tetapi selalu menolak merapikan kembali bola ke gudang olahraga. Mengapa sikap tersebut keliru?',
            opts: [
              'Murid tidak memiliki hak berolahraga di sekolah',
              'Pelaksanaan hak harus selalu seimbang dengan tanggung jawab menjalankan kewajiban',
              'Bola olahraga sebaiknya tidak pernah digunakan',
              'Kewajiban merapikan alat hanya berlaku untuk guru',
            ],
            answer: 'Pelaksanaan hak harus selalu seimbang dengan tanggung jawab menjalankan kewajiban',
            explanation: 'Keseimbangan hak dan kewajiban menumbuhkan karakter warga sekolah yang bertanggung jawab dan menghargai fasilitas bersama.',
          },
        ],
      },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE C: KELAS 5–6 SD (4 Papan × 16 Soal = 64 Soal)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fc-juara-1',
    fase: 'fase-c',
    title: 'Olimpiade Kelas 5–6 (Set 1)',
    subtitle: 'Pecahan & KPK/FPB, Tubuh & Tata Surya, Literasi Bahasa, dan Sejarah NKRI',
    categories: [
      {
        id: 'fc1-matematika',
        title: 'Pecahan, KPK & FPB',
        icon: '🧮',
        questions: [
          {
            points: 100,
            q: 'Berapakah hasil penjumlahan pecahan 1/2 + 1/4?',
            opts: ['2/6', '2/4', '3/4', '4/6'],
            answer: '3/4',
            explanation: 'Samakan penyebut menjadi 4 terlebih dahulu: 1/2 = 2/4, sehingga 2/4 + 1/4 = 3/4. Ingatkan murid tidak langsung menjumlahkan penyebut.',
          },
          {
            points: 200,
            q: 'Kelipatan Persekutuan Terkecil (KPK) dari bilangan 6 dan 8 adalah ...',
            opts: ['12', '16', '24', '48'],
            answer: '24',
            explanation: 'Kelipatan 6 = 6, 12, 18, 24, ... dan kelipatan 8 = 8, 16, 24, ... Maka kelipatan persekutuan terkecilnya adalah 24.',
          },
          {
            points: 300,
            q: 'Bu Guru menyiapkan 24 pensil dan 36 buku tulis untuk dikemas menjadi paket hadiah terbanyak dengan isi sama rata. Berapa jumlah paket dan isi setiap paketnya?',
            opts: [
              '6 paket (4 pensil, 6 buku)',
              '12 paket (2 pensil, 3 buku)',
              '8 paket (3 pensil, 4 buku)',
              '12 paket (3 pensil, 2 buku)',
            ],
            answer: '12 paket (2 pensil, 3 buku)',
            explanation: 'Jumlah paket terbanyak dicari dengan FPB(24, 36) = 12 paket. Isi tiap paket: 24 ÷ 12 = 2 pensil dan 36 ÷ 12 = 3 buku tulis. Ajak murid mengecek balik hasil perkaliannya.',
          },
          {
            points: 500,
            q: 'Toko A menjual tas Rp200.000 dengan diskon 25%. Toko B menjual tas yang sama Rp180.000 dengan diskon 10%. Di toko mana harga akhirnya lebih hemat dan berapa selisihnya?',
            opts: [
              'Toko A lebih hemat Rp12.000',
              'Toko B lebih hemat Rp12.000',
              'Toko A lebih hemat Rp20.000',
              'Harga akhir kedua toko sama persis',
            ],
            answer: 'Toko A lebih hemat Rp12.000',
            explanation: 'Toko A: Rp200.000 − (25% × Rp200.000) = Rp150.000. Toko B: Rp180.000 − (10% × Rp180.000) = Rp162.000. Jadi Toko A lebih hemat Rp162.000 − Rp150.000 = Rp12.000.',
          },
        ],
      },
      {
        id: 'fc1-ipas',
        title: 'Tubuh & Tata Surya',
        icon: '🚀',
        questions: [
          {
            points: 100,
            q: 'Organ pada sistem peredaran darah manusia yang bertugas memompa darah ke seluruh tubuh adalah ...',
            opts: ['Paru-paru', 'Jantung', 'Lambung', 'Ginjal'],
            answer: 'Jantung',
            explanation: 'Jantung berfungsi memompa darah berisi oksigen dan sari makanan melalui pembuluh darah ke seluruh sel tubuh manusia.',
          },
          {
            points: 200,
            q: 'Pertukaran gas oksigen dan karbon dioksida di dalam paru-paru manusia terjadi pada bagian ...',
            opts: ['Trakea', 'Bronkus', 'Alveolus', 'Kerongkongan'],
            answer: 'Alveolus',
            explanation: 'Alveolus adalah gelembung-gelembung halus berdinding tipis di ujung paru-paru tempat berlangsungnya pertukaran O₂ dan CO₂ dengan darah.',
          },
          {
            points: 300,
            q: 'Jupiter dan Saturnus termasuk planet luar (raksasa gas), berbeda dari Bumi yang berada lebih dekat dengan Matahari. Mengapa waktu revolusi Jupiter mengelilingi Matahari jauh lebih lama dari Bumi?',
            opts: [
              'Karena Jupiter tidak berotasi pada porosnya',
              'Karena lintasan orbit Jupiter jauh lebih panjang dan letaknya lebih jauh dari Matahari',
              'Karena Jupiter tidak memiliki gaya gravitasi',
              'Karena Matahari lebih dekat ke Jupiter dibanding Bumi',
            ],
            answer: 'Karena lintasan orbit Jupiter jauh lebih panjang dan letaknya lebih jauh dari Matahari',
            explanation: 'Semakin jauh jarak planet dari Matahari, semakin panjang lintasan orbitnya dan semakin lambat kelajuan orbitnya sehingga kala revolusi Jupiter mencapai sekitar 11,9 tahun Bumi.',
          },
          {
            points: 500,
            q: 'Saat murid di Papua (WIT) sudah pukul 09.00 pagi, murid di Jakarta (WIB) baru pukul 07.00 pagi. Perbedaan zona waktu di Indonesia tersebut membuktikan dampak dari ...',
            opts: [
              'Revolusi Bulan mengelilingi Bumi',
              'Rotasi Bumi dari barat ke timur pada porosnya',
              'Gerhana Matahari cincin setiap bulan',
              'Perubahan jarak Bumi ke planet Mars',
            ],
            answer: 'Rotasi Bumi dari barat ke timur pada porosnya',
            explanation: 'Karena Bumi berotasi dari barat ke timur, wilayah timur Indonesia (WIT) menerima sinar Matahari lebih dulu 2 jam dibanding wilayah barat (WIB). Ajak murid mengaitkannya dengan 3 zona waktu RI.',
          },
        ],
      },
      {
        id: 'fc1-bindo',
        title: 'Literasi & Kaidah',
        icon: '📚',
        questions: [
          {
            points: 100,
            q: 'Manakah penulisan kata baku yang benar sesuai Kamus Besar Bahasa Indonesia (KBBI)?',
            opts: ['Apotik', 'Apotek', 'Apotheek', 'Apoteq'],
            answer: 'Apotek',
            explanation: 'Bentuk baku dalam KBBI adalah "apotek" (bukan apotik), selaras dengan kata bakunya seperti "praktik" dan "nasihat".',
          },
          {
            points: 200,
            q: 'Teks yang menjelaskan proses terjadinya suatu fenomena alam atau sosial secara ilmiah disebut teks ...',
            opts: ['Teks eksplanasi', 'Teks pantun', 'Teks fabel', 'Teks iklan'],
            answer: 'Teks eksplanasi',
            explanation: 'Teks eksplanasi disusun untuk menjawab pertanyaan "mengapa" dan "bagaimana" suatu fenomena terjadi, misalnya proses terjadinya hujan atau pelangi.',
          },
          {
            points: 300,
            q: 'Ubahlah kalimat tidak langsung berikut menjadi kalimat langsung yang tepat: Ibu berpesan kepada Raka agar ia membawa payung sebelum hujan.',
            opts: [
              'Ibu berpesan, "Raka, jangan lupa membawa payung sebelum hujan!"',
              'Ibu berpesan, Raka membawa payung sebelum hujan.',
              '"Ibu berpesan kepada Raka membawa payung," kata hujan.',
              'Raka berkata, "Ibu lupa membawa payung sebelum hujan."',
            ],
            answer: 'Ibu berpesan, "Raka, jangan lupa membawa payung sebelum hujan!"',
            explanation: 'Kalimat langsung menuliskan tuturan asli pembicara dengan tanda koma setelah pengiring dan tanda petik ganda ("...") mengapit ucapan langsung.',
          },
          {
            points: 500,
            q: 'Di sebuah tulisan tertulis: "Suara sorak pendukung lomba menggelegar membelah angkasa." Mengapa kalimat tersebut TIDAK cocok ditulis sebagai data fakta dalam laporan ilmiah?',
            opts: [
              'Karena diawali huruf kapital di awal kalimat',
              'Karena memakai majas hiperbola yang melebih-lebihkan kenyataan',
              'Karena tidak menggunakan tanda koma',
              'Karena menceritakan kegiatan sekolah',
            ],
            answer: 'Karena memakai majas hiperbola yang melebih-lebihkan kenyataan',
            explanation: 'Majas hiperbola ("membelah angkasa") indah untuk karya sastra, tetapi laporan ilmiah menuntut bahasa lugas dan terukur berdasarkan data nyata. Ajak murid membedakan gaya bahasa fiksi dan nonfiksi.',
          },
        ],
      },
      {
        id: 'fc1-pancasila',
        title: 'NKRI & Sejarah',
        icon: '⭐',
        questions: [
          {
            points: 100,
            q: 'Hari Lahir Pancasila diperingati oleh bangsa Indonesia setiap tanggal ...',
            opts: ['20 Mei', '1 Juni', '17 Agustus', '28 Oktober'],
            answer: '1 Juni',
            explanation: 'Pada tanggal 1 Juni 1945, Ir. Soekarno menyampaikan pidato gagasan dasar negara yang dinamai Pancasila dalam sidang pertama BPUPKI.',
          },
          {
            points: 200,
            q: 'Tokoh proklamator yang membacakan naskah Proklamasi Kemerdekaan Indonesia pada 17 Agustus 1945 adalah ...',
            opts: ['Ir. Soekarno', 'Ki Hajar Dewantara', 'Jenderal Soedirman', 'R.A. Kartini'],
            answer: 'Ir. Soekarno',
            explanation: 'Ir. Soekarno membacakan teks Proklamasi Kemerdekaan RI dengan didampingi Drs. Mohammad Hatta di Jalan Pegangsaan Timur No. 56, Jakarta.',
          },
          {
            points: 300,
            q: 'Dalam proyek mading kelompok, 4 murid bekerja keras sementara 1 teman hanya bermain. Agar selaras dengan sila kelima (Keadilan Sosial), langkah paling bijak sebelum presentasi adalah ...',
            opts: [
              'Membiarkannya tanpa pernah mengajak berdiskusi',
              'Mengajaknya berbicara baik-baik dan membagi peran kerja yang jelas',
              'Mengeluarkannya dari ruang kelas tanpa izin guru',
              'Merusak mading yang sudah susah payah dibuat',
            ],
            answer: 'Mengajaknya berbicara baik-baik dan membagi peran kerja yang jelas',
            explanation: 'Sila kelima mendorong pembagian tanggung jawab yang adil sekaligus menjaga penghargaan dan komunikasi santun antarmurid di dalam tim.',
          },
          {
            points: 500,
            q: 'Pada Sumpah Pemuda 28 Oktober 1928, para pemuda lintas suku sepakat menjunjung Bahasa Indonesia sebagai bahasa persatuan. Mengapa keputusan ini sangat strategis bagi perjuangan kemerdekaan?',
            opts: [
              'Menghapus seluruh bahasa daerah agar tidak dipakai lagi',
              'Memudahkan komunikasi dan menyatukan perjuangan lintas daerah di Nusantara',
              'Membuat semua negara Eropa memakai Bahasa Indonesia',
              'Menggantikan seluruh simbol angka dalam matematika',
            ],
            answer: 'Memudahkan komunikasi dan menyatukan perjuangan lintas daerah di Nusantara',
            explanation: 'Bahasa Indonesia menjadi jembatan komunikasi nasional yang menyatukan perjuangan dari Sabang sampai Merauke tanpa menghilangkan kekayaan bahasa daerah.',
          },
        ],
      },
    ],
  },

  {
    id: 'fc-juara-2',
    fase: 'fase-c',
    title: 'Tantangan Juara Kelas 5–6 (Set 2)',
    subtitle: 'Bangun Ruang & Data, Listrik & Lingkungan, English Challenge, serta Wawasan & Logika',
    categories: [
      {
        id: 'fc2-ruang-data',
        title: 'Bangun Ruang & Data',
        icon: '📊',
        questions: [
          {
            points: 100,
            q: 'Sebuah kotak kubus memiliki panjang rusuk 5 cm. Berapakah volume kubus tersebut?',
            opts: ['25 cm³', '75 cm³', '100 cm³', '125 cm³'],
            answer: '125 cm³',
            explanation: 'Volume kubus = rusuk × rusuk × rusuk = 5 × 5 × 5 = 125 cm³. Tegaskan pada murid perbedaan antara luas permukaan (cm²) dan volume (cm³).',
          },
          {
            points: 200,
            q: 'Nilai kuis Matematika empat murid adalah 70, 80, 90, dan 80. Rata-rata (mean) nilai mereka adalah ...',
            opts: ['75', '80', '82', '85'],
            answer: '80',
            explanation: 'Rata-rata (mean) = jumlah seluruh data ÷ banyak data = (70 + 80 + 90 + 80) ÷ 4 = 320 ÷ 4 = 80.',
          },
          {
            points: 300,
            q: 'Akuarium balok berukuran panjang 10 cm, lebar 6 cm, dan tinggi 4 cm baru terisi air 3/4 bagian. Berapa volume air di dalam akuarium tersebut?',
            opts: ['120 cm³', '160 cm³', '180 cm³', '240 cm³'],
            answer: '180 cm³',
            explanation: 'Volume penuh akuarium = 10 × 6 × 4 = 240 cm³. Volume air 3/4 bagian = 3/4 × 240 = 180 cm³. Melatih murid menggabungkan bangun ruang dan pecahan.',
          },
          {
            points: 500,
            q: 'Taman sekolah berbentuk lingkaran berjari-jari 14 m (π = 22/7). Di sekeliling tepinya dipasang lampu hias berjarak tepat 4 m antar lampu. Berapa banyak lampu yang dibutuhkan?',
            opts: ['11 lampu', '22 lampu', '44 lampu', '88 lampu'],
            answer: '22 lampu',
            explanation: 'Keliling lingkaran = 2 × (22/7) × 14 = 88 m. Pada lintasan tertutup lingkaran, banyak lampu = keliling ÷ jarak = 88 ÷ 4 = 22 lampu.',
          },
        ],
      },
      {
        id: 'fc2-listrik-alam',
        title: 'Listrik & Lingkungan',
        icon: '💡',
        questions: [
          {
            points: 100,
            q: 'Bahan yang dapat menghantarkan arus listrik dengan baik seperti tembaga di dalam kabel disebut ...',
            opts: ['Isolator', 'Konduktor', 'Reflektor', 'Komposter'],
            answer: 'Konduktor',
            explanation: 'Konduktor menghantarkan arus listrik (misalnya tembaga dan aluminium), sedangkan pembungkus kabel dari plastik atau karet adalah isolator demi keamanan.',
          },
          {
            points: 200,
            q: 'Jika satu lampu di rumah padam tetapi lampu di ruangan lain tetap menyala, instalasi rumah tersebut menggunakan rangkaian ...',
            opts: ['Rangkaian seri', 'Rangkaian paralel', 'Rangkaian terbuka', 'Rangkaian putus'],
            answer: 'Rangkaian paralel',
            explanation: 'Pada rangkaian paralel, arus listrik memiliki cabang jalur terpisah sehingga padamnya satu lampu tidak memutus aliran ke lampu lainnya.',
          },
          {
            points: 300,
            q: 'Saat melihat ikan di kolam jernih dari atas permukaan air, posisi ikan tampak lebih dangkal dari kedalaman sebenarnya. Fenomena ini terjadi karena cahaya ...',
            opts: [
              'Diserap seluruhnya oleh sisik ikan',
              'Mengalami pembiasan saat merambat dari air ke udara',
              'Merambat melingkar tanpa arah pasti',
              'Berhenti memantul di dalam air bening',
            ],
            answer: 'Mengalami pembiasan saat merambat dari air ke udara',
            explanation: 'Pembiasan cahaya terjadi ketika cahaya melewati dua medium berbeda kerapatannya (air ke udara) sehingga arah rambatnya berbelok dan menimbulkan ilusi dangkal.',
          },
          {
            points: 500,
            q: 'Sebuah desa di lereng bukit sering dilanda banjir bandang setelah hutan di hulu ditebangi liar. Mengapa program reboisasi efektif mencegah banjir jangka panjang?',
            opts: [
              'Daun pohon mengubah air hujan menjadi batu',
              'Akar pohon menahan tanah dari erosi dan memperbesar resapan air hujan',
              'Batang pohon menghentikan turunnya hujan sepenuhnya',
              'Pohon baru langsung menutup seluruh aliran sungai',
            ],
            answer: 'Akar pohon menahan tanah dari erosi dan memperbesar resapan air hujan',
            explanation: 'Reboisasi (penanaman kembali hutan gundul) memulihkan struktur tanah sehingga air hujan meresap perlahan menjadi air tanah dan tidak mengalir deras sekaligus.',
          },
        ],
      },
      {
        id: 'fc2-inggris',
        title: 'English Challenge',
        icon: '🌟',
        questions: [
          {
            points: 100,
            q: 'Lengkapi kalimat masa lampau (past tense): "Yesterday, my family ... to the museum."',
            opts: ['go', 'goes', 'went', 'going'],
            answer: 'went',
            explanation: 'Keterangan waktu "Yesterday" (kemarin) memerlukan kata kerja bentuk kedua (Verb 2). Bentuk lampau dari "go" adalah "went".',
          },
          {
            points: 200,
            q: 'Kalimat perbandingan (comparative) yang tepat untuk "Jerapah lebih tinggi daripada kuda" adalah ...',
            opts: [
              'A giraffe is tall than a horse.',
              'A giraffe is taller than a horse.',
              'A giraffe is tallest than a horse.',
              'A giraffe is more tall than a horse.',
            ],
            answer: 'A giraffe is taller than a horse.',
            explanation: 'Untuk kata sifat pendek bersuku kata satu seperti "tall", bentuk perbandingan "lebih ... daripada" menggunakan akhiran -er + than ("taller than").',
          },
          {
            points: 300,
            q: 'Read the dialogue: Edo says, "I forgot my ruler at home. May I borrow yours, please?" Respon bahasa Inggris paling santun dan tepat dari Sinta adalah ...',
            opts: [
              'No, go away right now!',
              'Sure, here you are. Please return it after class.',
              'My ruler is a blue pencil.',
              'Yesterday I went to school.',
            ],
            answer: 'Sure, here you are. Please return it after class.',
            explanation: '"Sure, here you are" adalah respon sopan ketika meminjamkan barang kepada teman, lengkap dengan pengingat tanggung jawab mengembalikannya.',
          },
          {
            points: 500,
            q: 'Read carefully: "Raka wakes up at 5 a.m., waters the plants, and walks 15 minutes to school. He arrives at 6:45 a.m." Pukul berapa Raka berangkat berjalan kaki dari rumah?',
            opts: ['06.15', '06.30', '06.45', '07.00'],
            answer: '06.30',
            explanation: 'Raka tiba pukul 06.45 setelah berjalan kaki selama 15 menit ("walks 15 minutes"), maka waktu berangkatnya adalah 06.45 − 15 menit = 06.30. Melatih penalaran bacaan bahasa Inggris murid.',
          },
        ],
      },
      {
        id: 'fc2-asean-koding',
        title: 'Wawasan & Logika',
        icon: '🌐',
        questions: [
          {
            points: 100,
            q: 'Manakah kelompok negara berikut yang seluruhnya termasuk 5 negara pendiri ASEAN pada 8 Agustus 1967?',
            opts: [
              'Indonesia, Malaysia, Singapura, Thailand, Filipina',
              'Indonesia, Jepang, Korea Selatan, Thailand, Filipina',
              'Malaysia, Singapura, Australia, Brunei, Vietnam',
              'Indonesia, India, Tiongkok, Thailand, Laos',
            ],
            answer: 'Indonesia, Malaysia, Singapura, Thailand, Filipina',
            explanation: 'ASEAN didirikan lewat Deklarasi Bangkok pada 8 Agustus 1967 oleh 5 negara: Indonesia, Malaysia, Singapura, Thailand, dan Filipina.',
          },
          {
            points: 200,
            q: 'Dalam pelajaran Koding SD, urutan langkah-langkah logis yang sistematis untuk menyelesaikan suatu masalah disebut ...',
            opts: ['Algoritma', 'Baterai', 'Layar sentuh', 'Kabel data'],
            answer: 'Algoritma',
            explanation: 'Algoritma adalah rangkaian langkah terurut dan jelas—seperti resep masakan atau urutan perintah robot—agar tujuan tercapai dengan tepat.',
          },
          {
            points: 300,
            q: 'Kamu menerima pesan berantai berisi tautan hadiah pulsa gratis yang meminta nama lengkap, tanggal lahir, dan kata sandi akun belajar. Langkah keamanan digital paling tepat adalah ...',
            opts: [
              'Segera mengisi data agar tidak kehabisan hadiah',
              'Tidak mengklik tautan, menjaga rahasia akun, dan melapor ke guru atau orang tua',
              'Meneruskan tautan tersebut ke seluruh grup teman',
              'Mengganti kata sandi menjadi tanggal lahir sendiri',
            ],
            answer: 'Tidak mengklik tautan, menjaga rahasia akun, dan melapor ke guru atau orang tua',
            explanation: 'Tautan iming-iming hadiah yang meminta kata sandi adalah modus penipuan digital (phishing). Lindungi selalu data pribadi murid saat berselancar daring.',
          },
          {
            points: 500,
            q: 'Robot koding bergerak mengikuti pola langkah per ronde: 3, 6, 12, 24, ... Jika robot harus melangkah 2 ronde lagi setelah 24, berapa langkah robot pada ronde ke-6?',
            opts: ['48 langkah', '72 langkah', '96 langkah', '120 langkah'],
            answer: '96 langkah',
            explanation: 'Pola berlipat dua tiap ronde: ronde 1 = 3, ronde 2 = 6, ronde 3 = 12, ronde 4 = 24, ronde 5 = 48, dan ronde 6 = 48 × 2 = 96 langkah. Melatih pengenalan pola komputasional murid.',
          },
        ],
      },
    ],
  },

  {
    id: 'fc-sumatif-hots-3',
    fase: 'fase-c',
    title: 'Persiapan Sumatif HOTS Kls 5–6 (Set 3)',
    subtitle: 'Rasio & Skala Peta, Statistik & Peluang, Sistem Organ Manusia, dan Analisis Teks Kritis',
    categories: [
      {
        id: 'fc3-rasio-skala',
        title: 'Rasio & Skala Peta',
        icon: '🗺️',
        questions: [
          {
            points: 100,
            q: 'Di kebun sekolah terdapat 6 pohon mangga dan 9 pohon jambu. Perbandingan paling sederhana pohon mangga terhadap pohon jambu adalah ...',
            opts: ['2 : 3', '3 : 2', '3 : 4', '6 : 3'],
            answer: '2 : 3',
            explanation: 'Sederhanakan 6 : 9 dengan membagi kedua bilangan oleh FPB-nya (3), sehingga 6÷3 : 9÷3 = 2 : 3.',
          },
          {
            points: 200,
            q: 'Sebuah mobil melaju dengan kecepatan tetap 60 km/jam selama 2,5 jam. Berapa jarak yang ditempuh mobil tersebut?',
            opts: ['120 km', '135 km', '150 km', '180 km'],
            answer: '150 km',
            explanation: 'Jarak = kecepatan × waktu = 60 km/jam × 2,5 jam = 150 km (2 jam = 120 km ditambah setengah jam = 30 km).',
          },
          {
            points: 300,
            q: 'Pada peta berskala 1 : 500.000, jarak dua kota adalah 6 cm. Jika bus melaju rata-rata 60 km/jam tanpa macet, berapa waktu tempuh perjalanan tersebut?',
            opts: ['20 menit', '30 menit', '45 menit', '60 menit'],
            answer: '30 menit',
            explanation: 'Jarak sebenarnya = 6 × 500.000 cm = 3.000.000 cm = 30 km. Waktu tempuh = 30 km ÷ 60 km/jam = 0,5 jam = 30 menit. Ajak murid teliti mengonversi cm ke km.',
          },
          {
            points: 500,
            q: 'Resep wedang jahe memakai rasio air dan sirup jahe 4 : 1. Panitia ingin membuat 25 liter minuman dengan rasa persis sama. Berapa liter air dan sirup jahe yang diperlukan?',
            opts: [
              '15 liter air dan 10 liter sirup',
              '20 liter air dan 5 liter sirup',
              '18 liter air dan 7 liter sirup',
              '21 liter air dan 4 liter sirup',
            ],
            answer: '20 liter air dan 5 liter sirup',
            explanation: 'Jumlah perbandingan = 4 + 1 = 5 bagian. Nilai 1 bagian = 25 ÷ 5 = 5 liter. Maka air = 4 × 5 = 20 liter dan sirup jahe = 1 × 5 = 5 liter.',
          },
        ],
      },
      {
        id: 'fc3-statistik',
        title: 'Statistik & Peluang',
        icon: '📊',
        questions: [
          {
            points: 100,
            q: 'Data atau nilai yang paling sering muncul dalam suatu kumpulan data disebut ...',
            opts: ['Mean', 'Median', 'Modus', 'Jangkauan'],
            answer: 'Modus',
            explanation: 'Modus adalah nilai dengan frekuensi kemunculan tertinggi, berbeda dengan mean (rata-rata) dan median (nilai tengah).',
          },
          {
            points: 200,
            q: 'Urutan nilai ulangan 5 murid adalah 65, 70, 80, 85, dan 95. Nilai tengah (median) data tersebut adalah ...',
            opts: ['70', '75', '80', '85'],
            answer: '80',
            explanation: 'Setelah data diurutkan dari terkecil ke terbesar, nilai yang tepat berada di posisi tengah (urutan ke-3 dari 5 data) adalah 80.',
          },
          {
            points: 300,
            q: 'Di dalam kantong tertutup ada 5 kelereng merah, 3 kelereng biru, dan 2 kelereng hijau berukuran sama. Jika diambil 1 kelereng acak, warna apa yang paling mungkin terambil dan berapa peluangnya?',
            opts: [
              'Merah dengan peluang 5/10 (50%)',
              'Biru dengan peluang 3/10 (30%)',
              'Hijau dengan peluang 2/10 (20%)',
              'Semua warna memiliki peluang sama 1/3',
            ],
            answer: 'Merah dengan peluang 5/10 (50%)',
            explanation: 'Total kelereng = 5 + 3 + 2 = 10. Kelereng merah paling banyak (5 buah) sehingga peluang terambilnya paling besar, yaitu 5/10 = 1/2 atau 50%.',
          },
          {
            points: 500,
            q: 'Rata-rata nilai 4 kali kuis Dimas adalah 80. Agar rata-rata setelah kuis ke-5 naik menjadi 82, berapa nilai yang harus diraih Dimas pada kuis ke-5?',
            opts: ['84', '86', '88', '90'],
            answer: '90',
            explanation: 'Jumlah 4 kuis awal = 4 × 80 = 320. Target jumlah 5 kuis = 5 × 82 = 410. Nilai kuis ke-5 yang dibutuhkan = 410 − 320 = 90. Soal klasik penalaran rata-rata untuk murid kelas 6.',
          },
        ],
      },
      {
        id: 'fc3-organ-tubuh',
        title: 'Sistem Organ Manusia',
        icon: '🫀',
        questions: [
          {
            points: 100,
            q: 'Enzim ptialin yang mulai mengubah zat tepung (karbohidrat) menjadi gula sederhana terdapat di dalam ...',
            opts: ['Air liur di rongga mulut', 'Paru-paru', 'Pembuluh nadi', 'Tulang belakang'],
            answer: 'Air liur di rongga mulut',
            explanation: 'Pencernaan kimiawi dimulai sejak di mulut berkat enzim ptialin (amilase) pada air liur, itulah mengapa nasi terasa sedikit manis jika dikunyah lama.',
          },
          {
            points: 200,
            q: 'Organ pencernaan yang berperan utama menyerap sari-sari makanan ke dalam pembuluh darah adalah ...',
            opts: ['Kerongkongan', 'Usus halus', 'Tenggorokan', 'Hidung'],
            answer: 'Usus halus',
            explanation: 'Dinding usus halus memiliki jonjot halus (vili) yang memperluas bidang penyerapan sari makanan untuk diedarkan darah ke seluruh tubuh.',
          },
          {
            points: 300,
            q: 'Setelah berlari keliling lapangan selama 5 menit, napas dan detak jantung Farhan menjadi jauh lebih cepat. Mengapa tubuh merespons demikian?',
            opts: [
              'Paru-paru berhenti menukar gas oksigen',
              'Otot membutuhkan pasokan oksigen dan aliran darah lebih banyak untuk menghasilkan energi',
              'Lambung sedang mencerna makanan sangat cepat',
              'Tulang kaki kehilangan kalsium saat berlari',
            ],
            answer: 'Otot membutuhkan pasokan oksigen dan aliran darah lebih banyak untuk menghasilkan energi',
            explanation: 'Aktivitas otot berat menuntut oksigen lebih banyak untuk pembakaran energi, sehingga paru-paru dan jantung bekerja lebih cepat dan kompak.',
          },
          {
            points: 500,
            q: 'Kebiasaan sering menahan haus dan jarang minum air putih sementara gemar minuman tinggi gula dapat membebani organ penyaring darah manusia, yaitu ...',
            opts: [
              'Ginjal karena bekerja lebih berat menyaring zat sisa dengan cairan terbatas',
              'Telinga karena cairan berkurang',
              'Tulang rusuk karena kekurangan oksigen',
              'Rambut karena tidak terkena sinar matahari',
            ],
            answer: 'Ginjal karena bekerja lebih berat menyaring zat sisa dengan cairan terbatas',
            explanation: 'Ginjal menyaring limbah metabolisme dari darah menjadi urine. Membiasakan murid minum air putih cukup setiap hari menjaga kesehatan ginjal jangka panjang.',
          },
        ],
      },
      {
        id: 'fc3-analisis-teks',
        title: 'Analisis Teks Kritis',
        icon: '🔍',
        questions: [
          {
            points: 100,
            q: 'Pernyataan yang benar-benar terjadi dan dapat dibuktikan kebenarannya dengan data disebut ...',
            opts: ['Opini', 'Fakta', 'Imajinasi', 'Sindiran'],
            answer: 'Fakta',
            explanation: 'Fakta bersifat objektif dan dapat diverifikasi melalui pengamatan atau data, sedangkan opini adalah pendapat pribadi.',
          },
          {
            points: 200,
            q: 'Manakah kalimat berikut yang merupakan OPINI (pendapat pribadi), bukan fakta?',
            opts: [
              'Air mendidih pada suhu 100°C di tekanan normal.',
              'Indonesia merdeka pada 17 Agustus 1945.',
              'Menurutku, jus mangga adalah minuman paling enak di dunia.',
              'Matahari terbit di sebelah timur setiap pagi.',
            ],
            answer: 'Menurutku, jus mangga adalah minuman paling enak di dunia.',
            explanation: 'Kata "menurutku" dan penilaian selera "paling enak" menandakan opini subjektif yang dapat berbeda bagi setiap orang.',
          },
          {
            points: 300,
            q: 'Bacalah paragraf: "Penggunaan botol minum isi ulang di SDN Harapan menurunkan sampah plastik kantin hingga 60% dalam sebulan. Kini halaman sekolah jauh lebih bersih." Simpulan paling tepat adalah ...',
            opts: [
              'Kantin sekolah tidak lagi menjual makanan',
              'Kebiasaan membawa botol isi ulang efektif menurunkan sampah plastik di sekolah',
              'Sampah plastik sekolah bertambah 60% setiap bulan',
              'Murid dilarang minum air saat jam istirahat',
            ],
            answer: 'Kebiasaan membawa botol isi ulang efektif menurunkan sampah plastik di sekolah',
            explanation: 'Simpulan yang baik merangkum gagasan inti serta bukti data pada teks tanpa melebih-lebihkan atau menyimpang dari isi bacaan.',
          },
          {
            points: 500,
            q: 'Di media sosial beredar poster berjudul "Minum Air Es Sekali Langsung Membuat Otak Membeku!" tanpa mencantumkan sumber dokter atau lembaga resmi. Sikap literasi kritis paling tepat adalah ...',
            opts: [
              'Segera meneruskan ke semua grup keluarga',
              'Memeriksa kebenarannya lewat sumber kesehatan tepercaya dan tidak langsung menyebarkannya',
              'Langsung percaya karena huruf judulnya besar semua',
              'Menghapus seluruh catatan IPA di buku sekolah',
            ],
            answer: 'Memeriksa kebenarannya lewat sumber kesehatan tepercaya dan tidak langsung menyebarkannya',
            explanation: 'Melatih murid melakukan cek fakta (saring sebelum sharing) mencegah penyebaran hoaks dan membangun nalar ilmiah sejak SD.',
          },
        ],
      },
    ],
  },

  {
    id: 'fc-sains-koding-4',
    fase: 'fase-c',
    title: 'Sains, Budaya & Koding SD (Set 4)',
    subtitle: 'Energi & Perubahan, Ekonomi & Warisan RI, English Reading HOTS, serta Koding & Literasi AI',
    categories: [
      {
        id: 'fc4-energi-bumi',
        title: 'Energi & Perubahan',
        icon: '🔋',
        questions: [
          {
            points: 100,
            q: 'Panel surya yang dipasang di atap sekolah mengubah energi cahaya matahari menjadi ...',
            opts: ['Energi bunyi', 'Energi listrik', 'Energi kimia batu bara', 'Energi nuklir'],
            answer: 'Energi listrik',
            explanation: 'Sel fotovoltaik pada panel surya menangkap cahaya matahari dan mengubahnya langsung menjadi arus listrik bersih.',
          },
          {
            points: 200,
            q: 'Mengapa energi angin dan air termasuk energi terbarukan yang ramah lingkungan?',
            opts: [
              'Persediaannya akan habis dalam satu bulan',
              'Tersedia terus-menerus di alam dan tidak menghasilkan asap polusi',
              'Harus dibakar memakai bensin terlebih dahulu',
              'Hanya ditemukan jauh di bawah lapisan batu bara',
            ],
            answer: 'Tersedia terus-menerus di alam dan tidak menghasilkan asap polusi',
            explanation: 'Energi terbarukan diperbarui secara alami melalui siklus alam sehingga jauh lebih berkelanjutan dibanding bahan bakar fosil.',
          },
          {
            points: 300,
            q: 'Di sebuah ruang kelas kosong saat istirahat, 4 lampu dan 2 kipas angin dibiarkan menyala terus. Selain boros biaya, dampak global dari pemborosan listrik berbahan fosil adalah ...',
            opts: [
              'Persediaan air laut langsung membeku',
              'Emisi gas rumah kaca meningkat dan mempercepat pemanasan global',
              'Bumi berhenti berotasi lebih cepat',
              'Panel surya tidak lagi bisa menangkap cahaya',
            ],
            answer: 'Emisi gas rumah kaca meningkat dan mempercepat pemanasan global',
            explanation: 'Sebagian besar listrik masih dibangkitkan dari bahan bakar fosil; mematikan lampu dan kipas saat kelas kosong adalah aksi nyata murid menjaga iklim Bumi.',
          },
          {
            points: 500,
            q: 'Sebuah pulau kecil terpencil cerah hampir sepanjang tahun dan bertiup angin laut kencang, namun tidak memiliki sungai deras. Kombinasi pembangkit listrik paling tepat untuk pulau tersebut adalah ...',
            opts: [
              'PLTA sungai deras dan tambang batu bara',
              'Panel surya (PLTS) dan turbin angin (PLTB)',
              'Generator diesel berbahan bakar minyak penuh',
              'Pembangkit panas bumi tanpa gunung berapi',
            ],
            answer: 'Panel surya (PLTS) dan turbin angin (PLTB)',
            explanation: 'Memilih teknologi energi sesuai potensi geografis lokal (cahaya matahari dan angin laut) merupakan contoh penerapan sains untuk solusi berkelanjutan.',
          },
        ],
      },
      {
        id: 'fc4-ekonomi-budaya',
        title: 'Ekonomi & Warisan RI',
        icon: '🏺',
        questions: [
          {
            points: 100,
            q: 'Kegiatan menjual produk unggulan Indonesia seperti kopi, rempah, dan batik ke luar negeri disebut ...',
            opts: ['Impor', 'Ekspor', 'Barter lokal', 'Konsumsi'],
            answer: 'Ekspor',
            explanation: 'Ekspor mengirim barang buatan dalam negeri ke pasar luar negeri sehingga menambah devisa negara, sedangkan impor mendatangkan barang dari luar negeri.',
          },
          {
            points: 200,
            q: 'Peninggalan candi Buddha terbesar di dunia yang terletak di Magelang, Jawa Tengah adalah ...',
            opts: ['Candi Borobudur', 'Candi Prambanan', 'Istana Maimun', 'Benteng Rotterdam'],
            answer: 'Candi Borobudur',
            explanation: 'Candi Borobudur dibangun pada masa Wangsa Syailendra abad ke-8 hingga ke-9 dan diakui UNESCO sebagai Situs Warisan Dunia.',
          },
          {
            points: 300,
            q: 'Sebuah desa pengrajin tenun tradisional mulai memasarkan kainnya lewat toko daring nasional sambil menceritakan filosofi motif leluhurnya. Manfaat ganda langkah kreatif tersebut adalah ...',
            opts: [
              'Motif tenun tradisional hilang diganti plastik',
              'Pendapatan pengrajin meningkat sekaligus warisan budaya dikenal lebih luas',
              'Warga desa tidak perlu lagi belajar menenun',
              'Harga bahan baku benang otomatis menjadi gratis',
            ],
            answer: 'Pendapatan pengrajin meningkat sekaligus warisan budaya dikenal lebih luas',
            explanation: 'Pemanfaatan teknologi digital secara bijak membantu pelestarian warisan budaya sekaligus menggerakkan kesejahteraan ekonomi masyarakat lokal.',
          },
          {
            points: 500,
            q: 'Mengapa bangga membeli dan memakai produk UMKM lokal buatan pengrajin Indonesia berdampak positif bagi perekonomian bangsa?',
            opts: [
              'Membuat seluruh negara lain berhenti berdagang',
              'Perputaran uang menggerakkan usaha rakyat, membuka lapangan kerja, dan memperkuat ekonomi nasional',
              'Menghilangkan kebutuhan bersekolah bagi anak-anak',
              'Mengurangi mutu kerajinan tradisional Nusantara',
            ],
            answer: 'Perputaran uang menggerakkan usaha rakyat, membuka lapangan kerja, dan memperkuat ekonomi nasional',
            explanation: 'Cinta produk dalam negeri membantu pelaku usaha kecil berkembang dan berinovasi. Ajak murid menyebutkan contoh produk lokal unggulan di daerahnya.',
          },
        ],
      },
      {
        id: 'fc4-english-story',
        title: 'English Reading HOTS',
        icon: '🌍',
        questions: [
          {
            points: 100,
            q: 'Which English sentence correctly describes a future plan using "will"?',
            opts: [
              'We will planting ten trees tomorrow.',
              'We will plant ten trees tomorrow.',
              'We will planted ten trees tomorrow.',
              'We will plants ten trees tomorrow.',
            ],
            answer: 'We will plant ten trees tomorrow.',
            explanation: 'Kata bantu "will" selalu diikuti kata kerja bentuk dasar (Verb 1 tanpa akhiran -s/-ing/-ed), yaitu "will plant".',
          },
          {
            points: 200,
            q: 'What does the English word "recycle" mean in environmental care?',
            opts: [
              'Membuang sampah plastik ke aliran sungai',
              'Mengolah kembali barang bekas menjadi benda baru yang bermanfaat',
              'Membakar tumpukan kertas di halaman sekolah',
              'Membeli kantong plastik baru setiap jam',
            ],
            answer: 'Mengolah kembali barang bekas menjadi benda baru yang bermanfaat',
            explanation: 'Prinsip 3R (Reduce, Reuse, Recycle) mengajak murid mengurangi sampah, memakai ulang, dan mendaur ulang bahan bekas secara kreatif.',
          },
          {
            points: 300,
            q: 'Read carefully: "Nadia forgot her umbrella, yet she arrived home dry because her neighbor offered her a ride." Why did Nadia stay dry?',
            opts: [
              'It did not rain at all that afternoon',
              'Her neighbor drove her home safely',
              'She bought three new umbrellas at school',
              'She stayed at school until midnight',
            ],
            answer: 'Her neighbor drove her home safely',
            explanation: 'Frasa "offered her a ride" berarti menawarkan tumpangan kendaraan sehingga Nadia pulang dalam keadaan kering ("dry") meski lupa membawa payung.',
          },
          {
            points: 500,
            q: 'Read carefully: "Our class collected 40 plastic bottles on Monday and twice as many on Friday. We donated all of them to the craft workshop." How many bottles did the class donate in total?',
            opts: ['60 bottles', '80 bottles', '120 bottles', '160 bottles'],
            answer: '120 bottles',
            explanation: 'Senin = 40 botol; Jumat "twice as many" (dua kali lipat) = 80 botol. Total yang disumbangkan = 40 + 80 = 120 botol. Melatih pemahaman lintas literasi English dan numerasi.',
          },
        ],
      },
      {
        id: 'fc4-koding-ka',
        title: 'Koding & Literasi AI',
        icon: '🤖',
        questions: [
          {
            points: 100,
            q: 'Dalam pemrograman blok seperti Scratch, blok "Ulangi 4 kali" (Repeat) menerapkan konsep koding bernama ...',
            opts: ['Perulangan (Looping)', 'Penghapusan data', 'Pengisian daya', 'Pencetakan kertas'],
            answer: 'Perulangan (Looping)',
            explanation: 'Perulangan (loop) membuat kode jauh lebih ringkas dan rapi ketika robot atau karakter perlu menjalankan langkah berulang yang sama.',
          },
          {
            points: 200,
            q: 'Saat murid memecah masalah besar "Mengatur Pameran Kelas" menjadi tugas kecil (dekorasi, pameran karya, penerimaan tamu), mereka menerapkan pilar berpikir komputasional bernama ...',
            opts: ['Dekomposisi', 'Enkripsi', 'Kompilasi', 'Evaporasi'],
            answer: 'Dekomposisi',
            explanation: 'Dekomposisi adalah teknik memecah persoalan kompleks menjadi sub-bagian kecil yang lebih mudah diselesaikan secara terstruktur.',
          },
          {
            points: 300,
            q: 'Murid menyusun kode robot: "Maju 2 langkah → Belok Kanan → Maju 2 langkah", tetapi robot menabrak dinding karena jarak ke dinding hanya 1 kotak. Proses melacak dan memperbaiki kesalahan kode ini disebut ...',
            opts: [
              'Mengunduh aplikasi permainan baru',
              'Debugging (menemukan dan memperbaiki kesalahan perintah)',
              'Menghapus seluruh sistem komputer',
              'Mematikan layar papan interaktif',
            ],
            answer: 'Debugging (menemukan dan memperbaiki kesalahan perintah)',
            explanation: 'Debugging adalah kebiasaan penting programmer: menguji langkah demi langkah, menemukan baris yang keliru ("bug"), lalu memperbaikinya dengan sabar.',
          },
          {
            points: 500,
            q: 'Seorang murid memakai asisten Kecerdasan Artifisial (AI) untuk memahami fotosintesis, lalu mengecek ulang faktanya di buku paket IPAS dan menulis kesimpulan dengan kalimatnya sendiri. Mengapa cara ini disebut penggunaan AI yang bijak?',
            opts: [
              'Karena AI selalu 100% benar tanpa perlu dicek ulang',
              'AI dipakai sebagai pendamping belajar, faktanya diverifikasi, dan melatih kejujuran berpikir',
              'Karena murid menyalin seluruh teks AI tanpa membacanya',
              'Agar buku pelajaran dan diskusi guru tidak diperlukan lagi',
            ],
            answer: 'AI dipakai sebagai pendamping belajar, faktanya diverifikasi, dan melatih kejujuran berpikir',
            explanation: 'Literasi AI untuk murid SD menekankan etika: AI adalah alat bantu memahami konsep, bukan pengganti berpikir mandiri—jawaban AI selalu perlu diperiksa ulang kebenarannya.',
          },
        ],
      },
    ],
  },
];

function cleanStr(val) {
  return typeof val === 'string' ? val.trim() : '';
}

function slugify(text, fallback) {
  const base = cleanStr(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || fallback;
}

function truncateCategoryTitle(title) {
  const clean = cleanStr(title).replace(/\s+/g, ' ');
  if (clean.length <= 22) return clean;
  return `${clean.slice(0, 21).trimEnd()}…`;
}

function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Ambil daftar papan berdasarkan fase ('fase-a' | 'fase-b' | 'fase-c' | 'all').
 */
export function getJeopardyBoardsByFase(fase = 'all') {
  const normalized = cleanStr(String(fase || 'all')).toLowerCase();
  if (!normalized || normalized === 'all') {
    return [...JEOPARDY_BOARDS];
  }
  return JEOPARDY_BOARDS.filter((board) => board.fase === normalized);
}

/**
 * Ambil satu papan berdasarkan id, fallback ke JEOPARDY_BOARDS[0].
 */
export function getJeopardyBoard(boardId) {
  if (boardId) {
    const found = JEOPARDY_BOARDS.find((board) => board.id === boardId);
    if (found) return found;
  }
  return JEOPARDY_BOARDS[0];
}

/**
 * Validasi dan normalisasi papan kustom / hasil AI menjadi struktur JeopardyBoard utuh.
 * Mengembalikan null bila kategori valid < 4 atau ada kategori yang tidak memiliki
 * 4 soal valid dengan 4 opsi berbeda dan answer yang cocok (case-insensitive snap ke opsi kanonik).
 */
export function normalizeJeopardyBoard(rawBoard, fallbackMeta = {}) {
  if (!rawBoard || typeof rawBoard !== 'object') return null;

  const rawCategories = Array.isArray(rawBoard.categories) ? rawBoard.categories : null;
  if (!rawCategories || rawCategories.length < 4) return null;

  const normalizedCategories = [];
  const usedCatIds = new Set();

  for (let catIdx = 0; catIdx < 4; catIdx++) {
    const rawCat = rawCategories[catIdx];
    if (!rawCat || typeof rawCat !== 'object') return null;

    const rawTitle = cleanStr(rawCat.title);
    if (!rawTitle) return null;
    const title = truncateCategoryTitle(rawTitle);

    const rawQuestions = Array.isArray(rawCat.questions) ? rawCat.questions : null;
    if (!rawQuestions || rawQuestions.length < 4) return null;

    const parsedQuestions = [];
    for (let qIdx = 0; qIdx < 4; qIdx++) {
      const rawQ = rawQuestions[qIdx];
      if (!rawQ || typeof rawQ !== 'object') return null;

      if (typeof rawQ.q !== 'string') return null;
      const qText = cleanStr(rawQ.q);
      if (!qText) return null;

      if (!Array.isArray(rawQ.opts) || rawQ.opts.length !== 4) return null;
      if (rawQ.opts.some((opt) => typeof opt !== 'string')) return null;
      const opts = rawQ.opts.map((opt) => cleanStr(opt));
      if (opts.some((opt) => !opt)) return null;

      // Wajib 4 opsi unik (case-insensitive)
      const uniqueOptKeys = new Set(opts.map((opt) => opt.toLowerCase()));
      if (uniqueOptKeys.size !== 4) return null;

      // Case-insensitive snap ke opsi kanonik sebelum menolak
      if (typeof rawQ.answer !== 'string') return null;
      const rawAnswer = cleanStr(rawQ.answer);
      if (!rawAnswer) return null;
      const matchedOpt = opts.find((opt) => opt.toLowerCase() === rawAnswer.toLowerCase());
      if (!matchedOpt) return null;
      const answer = matchedOpt;

      const rawExplanation = cleanStr(rawQ.explanation);
      const explanation =
        rawExplanation ||
        `Jawaban yang tepat adalah "${answer}". Diskusikan kembali langkah pemahamannya bersama murid.`;

      const numericPoints = Number(rawQ.points);
      parsedQuestions.push({
        rawPoints: Number.isFinite(numericPoints) && numericPoints > 0 ? numericPoints : JEOPARDY_POINT_TIERS[qIdx],
        origIdx: qIdx,
        q: qText,
        opts,
        answer,
        explanation,
      });
    }

    // Urutkan berdasarkan poin menaik agar tingkat kesulitan selaras dengan [100, 200, 300, 500]
    parsedQuestions.sort((a, b) => (a.rawPoints - b.rawPoints) || (a.origIdx - b.origIdx));

    const questions = parsedQuestions.map((item, idx) => ({
      points: JEOPARDY_POINT_TIERS[idx],
      q: item.q,
      opts: item.opts,
      answer: item.answer,
      explanation: item.explanation,
    }));

    const baseCatId = slugify(rawCat.id || title, `cat-${catIdx + 1}`);
    let catId = baseCatId;
    let suffix = 2;
    while (usedCatIds.has(catId)) {
      catId = `${baseCatId}-${suffix++}`;
    }
    usedCatIds.add(catId);

    const icon = cleanStr(rawCat.icon) || DEFAULT_CATEGORY_ICONS[catIdx % DEFAULT_CATEGORY_ICONS.length];

    normalizedCategories.push({
      id: catId,
      title,
      icon,
      questions,
    });
  }

  const candidateFase = (cleanStr(rawBoard.fase) || cleanStr(fallbackMeta?.fase)).toLowerCase();
  const fase = VALID_FASES.has(candidateFase) ? candidateFase : 'fase-b';

  const id = cleanStr(rawBoard.id) || cleanStr(fallbackMeta?.id) || `ai-board-${Date.now()}`;
  const title = cleanStr(rawBoard.title) || cleanStr(fallbackMeta?.title) || 'Papan Kotak Misteri';
  const subtitle =
    cleanStr(rawBoard.subtitle) ||
    cleanStr(fallbackMeta?.subtitle) ||
    'Papan Cerdas Cermat Kurikulum Merdeka SD';

  const board = {
    id,
    fase,
    title,
    subtitle,
    categories: normalizedCategories,
  };

  if (rawBoard.isAI || fallbackMeta?.isAI) {
    board.isAI = true;
  }

  const candidateDiff = (cleanStr(rawBoard.difficulty) || cleanStr(fallbackMeta?.difficulty)).toLowerCase();
  if (VALID_DIFFICULTIES.has(candidateDiff)) {
    board.difficulty = candidateDiff;
  }

  return board;
}

/**
 * Menempatkan 4 Kartu Kejutan ('double', 'steal', 'bonus', 'bomb') secara merata
 * pada papan 4×4 (1 kejutan per kolom dan 1 per baris) bila enabled === true,
 * atau mengembalikan {} bila enabled === false.
 * Kunci peta berformat "catIdx-qIdx".
 */
export function assignMysterySurprises(board, enabled = true) {
  if (!enabled || !board || !Array.isArray(board.categories) || board.categories.length === 0) {
    return {};
  }

  const categories = board.categories;
  const surpriseMap = {};

  // Jalur utama papan standar 4×4: permutasi Latin (1 kejutan tiap kategori & tiap baris poin)
  const isStandard4x4 =
    categories.length === 4 &&
    categories.every((cat) => Array.isArray(cat?.questions) && cat.questions.length === 4);

  if (isStandard4x4) {
    const shuffledRows = shuffleArray([0, 1, 2, 3]);
    const shuffledTypes = shuffleArray(JEOPARDY_SURPRISE_TYPES);
    for (let catIdx = 0; catIdx < 4; catIdx++) {
      const qIdx = shuffledRows[catIdx];
      surpriseMap[`${catIdx}-${qIdx}`] = shuffledTypes[catIdx];
    }
    return surpriseMap;
  }

  // Fallback untuk papan ukuran non-standar
  const coords = [];
  categories.forEach((cat, catIdx) => {
    if (!Array.isArray(cat?.questions)) return;
    cat.questions.forEach((_q, qIdx) => {
      coords.push(`${catIdx}-${qIdx}`);
    });
  });

  if (coords.length === 0) return {};

  const selectedCoords = shuffleArray(coords).slice(0, Math.min(JEOPARDY_SURPRISE_TYPES.length, coords.length));
  const selectedTypes = shuffleArray(JEOPARDY_SURPRISE_TYPES);

  selectedCoords.forEach((coordKey, idx) => {
    surpriseMap[coordKey] = selectedTypes[idx % selectedTypes.length];
  });

  return surpriseMap;
}
