/**
 * conveyor-bank.js — Bank Pilah Kategori Kurikulum Merdeka SD 2025
 * Dirancang untuk Game #2: "Konveyor Pilah Kilat" pada layar sentuh IFP 72 inci.
 *
 * Struktur Berjenjang Kurikulum Merdeka:
 * - 3 Fase: Fase A (Kelas 1–2), Fase B (Kelas 3–4), Fase C (Kelas 5–6)
 * - 18 Paket Pilah Kurasi (6 paket per fase) lintas 5 mata pelajaran:
 *   Matematika, IPAS, Bahasa Indonesia, Bahasa Inggris, dan Pendidikan Pancasila.
 * - Fase A menggunakan 2 keranjang ramah anak; Fase B & C mencakup paket 2 & 3 keranjang.
 * - Generator prosedural akurat untuk paket Matematika (Genap/Ganjil, Jenis Sudut,
 *   dan Perbandingan Pecahan 1/2).
 */

export const CONVEYOR_SORT_BANK = [
  // ══════════════════════════════════════════════════════════════════════════
  // FASE A: KELAS 1–2 SD (2 Keranjang Besar Ramah Anak)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fa-genap-ganjil',
    fase: 'fase-a',
    subject: 'Matematika',
    title: 'Genap & Ganjil',
    prompt: 'Pilah Bilangan ke Keranjang GENAP atau GANJIL!',
    ruleHint:
      'Bilangan genap habis dibagi 2 tanpa sisa dan berakhiran angka 0, 2, 4, 6, atau 8. Bilangan ganjil bersisa 1 jika dibagi 2 dan berakhiran 1, 3, 5, 7, atau 9; ajak murid melihat angka satuannya.',
    procedural: true,
    bins: [
      {
        id: 'genap',
        label: 'Genap',
        icon: '2️⃣',
        color: 'sky',
        hint: 'Habis dibagi 2 (satuan 0, 2, 4, 6, 8)',
      },
      {
        id: 'ganjil',
        label: 'Ganjil',
        icon: '1️⃣',
        color: 'amber',
        hint: 'Bersisa 1 jika dibagi 2 (satuan 1, 3, 5, 7, 9)',
      },
    ],
    items: [
      { label: '2', binId: 'genap', icon: '🔢', note: '2 habis dibagi 2 (2 ÷ 2 = 1), termasuk bilangan genap.' },
      { label: '4', binId: 'genap', icon: '🔢', note: '4 habis dibagi 2 (4 ÷ 2 = 2), termasuk bilangan genap.' },
      { label: '6', binId: 'genap', icon: '🔢', note: '6 habis dibagi 2 (6 ÷ 2 = 3), termasuk bilangan genap.' },
      { label: '8', binId: 'genap', icon: '🔢', note: '8 habis dibagi 2 (8 ÷ 2 = 4), termasuk bilangan genap.' },
      { label: '10', binId: 'genap', icon: '🔢', note: '10 berakhiran 0 dan habis dibagi 2, maka bilangan genap.' },
      { label: '12', binId: 'genap', icon: '🔢', note: '12 memiliki satuan 2 dan habis dibagi 2, maka bilangan genap.' },
      { label: '14', binId: 'genap', icon: '🔢', note: '14 memiliki satuan 4 dan habis dibagi 2, maka bilangan genap.' },
      { label: '18', binId: 'genap', icon: '🔢', note: '18 memiliki satuan 8 dan habis dibagi 2, maka bilangan genap.' },
      { label: '20', binId: 'genap', icon: '🔢', note: '20 berakhiran 0 dan habis dibagi 2, maka bilangan genap.' },
      { label: '24', binId: 'genap', icon: '🔢', note: '24 memiliki satuan 4 dan habis dibagi 2, maka bilangan genap.' },
      { label: '1', binId: 'ganjil', icon: '🔢', note: '1 tidak habis dibagi 2, termasuk bilangan ganjil.' },
      { label: '3', binId: 'ganjil', icon: '🔢', note: '3 dibagi 2 bersisa 1, termasuk bilangan ganjil.' },
      { label: '5', binId: 'ganjil', icon: '🔢', note: '5 dibagi 2 bersisa 1, termasuk bilangan ganjil.' },
      { label: '7', binId: 'ganjil', icon: '🔢', note: '7 dibagi 2 bersisa 1, termasuk bilangan ganjil.' },
      { label: '9', binId: 'ganjil', icon: '🔢', note: '9 dibagi 2 bersisa 1, termasuk bilangan ganjil.' },
      { label: '11', binId: 'ganjil', icon: '🔢', note: '11 memiliki satuan 1 sehingga termasuk bilangan ganjil.' },
      { label: '15', binId: 'ganjil', icon: '🔢', note: '15 memiliki satuan 5 sehingga termasuk bilangan ganjil.' },
      { label: '19', binId: 'ganjil', icon: '🔢', note: '19 memiliki satuan 9 sehingga termasuk bilangan ganjil.' },
      { label: '21', binId: 'ganjil', icon: '🔢', note: '21 memiliki satuan 1 sehingga termasuk bilangan ganjil.' },
      { label: '25', binId: 'ganjil', icon: '🔢', note: '25 memiliki satuan 5 sehingga termasuk bilangan ganjil.' },
    ],
  },

  {
    id: 'fa-hidup-tak-hidup',
    fase: 'fase-a',
    subject: 'IPAS',
    title: 'Hidup & Tak Hidup',
    prompt: 'Pilah Benda: MAKHLUK HIDUP atau BENDA TAK HIDUP!',
    ruleHint:
      'Makhluk hidup dapat bernapas, makan, tumbuh, dan berkembang biak seperti hewan dan tumbuhan. Ajak murid membandingkan cirinya dengan benda tak hidup yang sering dijumpai di sekitar sekolah.',
    bins: [
      {
        id: 'hidup',
        label: 'Makhluk Hidup',
        icon: '🌱',
        color: 'emerald',
        hint: 'Bernapas, tumbuh, makan, dan berkembang biak',
      },
      {
        id: 'tak-hidup',
        label: 'Benda Tak Hidup',
        icon: '🪨',
        color: 'amber',
        hint: 'Tidak bernapas, tidak makan, dan tidak tumbuh',
      },
    ],
    items: [
      { label: 'Kucing', binId: 'hidup', icon: '🐱', note: 'Kucing bernapas, makan, bergerak, dan beranak sehingga makhluk hidup.' },
      { label: 'Ayam', binId: 'hidup', icon: '🐔', note: 'Ayam makan biji-bijian, tumbuh besar, dan bertelur.' },
      { label: 'Ikan Mas', binId: 'hidup', icon: '🐟', note: 'Ikan mas bernapas memakai insang dan hidup di air.' },
      { label: 'Kupu-kupu', binId: 'hidup', icon: '🦋', note: 'Kupu-kupu mengalami pertumbuhan dari ulat hingga dewasa.' },
      { label: 'Kelinci', binId: 'hidup', icon: '🐰', note: 'Kelinci makan tumbuhan, bernapas, dan berkembang biak.' },
      { label: 'Burung Pipit', binId: 'hidup', icon: '🐦', note: 'Burung pipit bernapas, terbang mencari makan, dan bertelur.' },
      { label: 'Pohon Mangga', binId: 'hidup', icon: '🌳', note: 'Pohon mangga tumbuh tinggi, menyerap air, dan berbuah.' },
      { label: 'Bunga Mawar', binId: 'hidup', icon: '🌹', note: 'Bunga mawar adalah tumbuhan yang tumbuh dan membutuhkan air.' },
      { label: 'Padi', binId: 'hidup', icon: '🌾', note: 'Tanaman padi tumbuh dari benih dan menghasilkan bulir beras.' },
      { label: 'Kura-kura', binId: 'hidup', icon: '🐢', note: 'Kura-kura bernapas, makan, dan berkembang biak dengan bertelur.' },
      { label: 'Batu Kali', binId: 'tak-hidup', icon: '⛰️', note: 'Batu kali tidak bernapas, tidak makan, dan tidak tumbuh.' },
      { label: 'Meja Kayu', binId: 'tak-hidup', icon: '🪑', note: 'Meja kayu adalah perabot buatan yang tidak bernapas.' },
      { label: 'Pensil', binId: 'tak-hidup', icon: '✏️', note: 'Pensil adalah alat tulis tak hidup yang digerakkan tangan.' },
      { label: 'Buku Tulis', binId: 'tak-hidup', icon: '📘', note: 'Buku tulis tidak dapat tumbuh atau berkembang biak.' },
      { label: 'Sepatu', binId: 'tak-hidup', icon: '👟', note: 'Sepatu adalah benda tak hidup buatan pabrik untuk alas kaki.' },
      { label: 'Gelas Kaca', binId: 'tak-hidup', icon: '🥛', note: 'Gelas kaca adalah wadah tak hidup yang tidak bernapas.' },
      { label: 'Bola Karet', binId: 'tak-hidup', icon: '⚽', note: 'Bola hanya bergerak jika ditendang dan bukan makhluk hidup.' },
      { label: 'Jam Dinding', binId: 'tak-hidup', icon: '🕰️', note: 'Jarum jam bergerak memakai baterai, bukan karena hidup.' },
      { label: 'Payung', binId: 'tak-hidup', icon: '☂️', note: 'Payung tidak membutuhkan makanan dan tidak bertumbuh.' },
      { label: 'Sendok', binId: 'tak-hidup', icon: '🥄', note: 'Sendok adalah benda logam tak hidup untuk membantu makan.' },
    ],
  },

  {
    id: 'fa-sampah-organik',
    fase: 'fase-a',
    subject: 'IPAS',
    title: 'Sampah Organik & Anorganik',
    prompt: 'Pilah Sampah ke Keranjang ORGANIK atau ANORGANIK!',
    ruleHint:
      'Sampah organik berasal dari sisa makhluk hidup yang mudah terurai alami menjadi kompos. Sampah anorganik berasal dari bahan buatan seperti plastik, kaca, atau logam yang sulit membusuk; bimbing murid membiasakan pilah sampah di sekolah.',
    bins: [
      {
        id: 'organik',
        label: 'Organik',
        icon: '🍃',
        color: 'emerald',
        hint: 'Sisa tumbuhan/hewan yang mudah membusuk alami',
      },
      {
        id: 'anorganik',
        label: 'Anorganik',
        icon: '♻️',
        color: 'sky',
        hint: 'Plastik, kaca, karet, dan kaleng yang sulit terurai',
      },
    ],
    items: [
      { label: 'Kulit Pisang', binId: 'organik', icon: '🍌', note: 'Kulit pisang berasal dari buah dan cepat terurai menjadi kompos.' },
      { label: 'Daun Kering', binId: 'organik', icon: '🍂', note: 'Daun kering berasal dari tumbuhan sehingga termasuk sampah organik.' },
      { label: 'Sisa Nasi', binId: 'organik', icon: '🍚', note: 'Sisa nasi adalah bahan makanan alami yang mudah membusuk.' },
      { label: 'Kulit Jeruk', binId: 'organik', icon: '🍊', note: 'Kulit jeruk merupakan sisa buah yang dapat diolah jadi pupuk.' },
      { label: 'Tulang Ikan', binId: 'organik', icon: '🐟', note: 'Tulang ikan berasal dari sisa hewan sehingga tergolong organik.' },
      { label: 'Ranting Pohon', binId: 'organik', icon: '🌿', note: 'Ranting pohon adalah bagian tumbuhan yang dapat lapuk alami.' },
      { label: 'Potongan Sayur', binId: 'organik', icon: '🥬', note: 'Potongan sayur mudah membusuk dan baik untuk bahan kompos.' },
      { label: 'Kulit Telur', binId: 'organik', icon: '🥚', note: 'Cangkang telur berasal dari bahan alami dan termasuk organik.' },
      { label: 'Ampas Teh', binId: 'organik', icon: '🍵', note: 'Ampas teh adalah sisa daun teh yang menyuburkan tanah.' },
      { label: 'Biji Mangga', binId: 'organik', icon: '🥭', note: 'Biji mangga berasal dari buah alami sehingga sampah organik.' },
      { label: 'Botol Plastik', binId: 'anorganik', icon: '🧴', note: 'Botol plastik sulit terurai di tanah dan perlu didaur ulang.' },
      { label: 'Kaleng Minuman', binId: 'anorganik', icon: '🥫', note: 'Kaleng terbuat dari logam sehingga termasuk sampah anorganik.' },
      { label: 'Kantong Kresek', binId: 'anorganik', icon: '🛍️', note: 'Kantong plastik kresek membutuhkan waktu lama untuk terurai.' },
      { label: 'Sedotan Plastik', binId: 'anorganik', icon: '🥤', note: 'Sedotan plastik adalah bahan sintetis yang tergolong anorganik.' },
      { label: 'Pecahan Kaca', binId: 'anorganik', icon: '🪟', note: 'Kaca tidak dapat membusuk alami sehingga sampah anorganik.' },
      { label: 'Tutup Botol', binId: 'anorganik', icon: '⭕', note: 'Tutup botol plastik termasuk limbah anorganik daur ulang.' },
      { label: 'Kemasan Plastik', binId: 'anorganik', icon: '📦', note: 'Kemasan plastik jajanan tidak mudah lapuk di tanah.' },
      { label: 'Ban Karet', binId: 'anorganik', icon: '🚗', note: 'Ban karet bekas berbahan sintetis yang sangat sulit terurai.' },
      { label: 'Pipa Plastik', binId: 'anorganik', icon: '🔧', note: 'Pipa plastik tidak bisa menjadi kompos dan termasuk anorganik.' },
      { label: 'Paku Besi', binId: 'anorganik', icon: '🔩', note: 'Paku besi adalah limbah logam yang termasuk sampah anorganik.' },
    ],
  },

  {
    id: 'fa-vokal-konsonan',
    fase: 'fase-a',
    subject: 'Bahasa Indonesia',
    title: 'Awalan Vokal & Konsonan',
    prompt: 'Pilah Kata Berawalan HURUF VOKAL atau KONSONAN!',
    ruleHint:
      'Huruf vokal dalam bahasa Indonesia terdiri atas lima huruf: A, I, U, E, dan O. Huruf lainnya adalah konsonan; ajak murid mengeja huruf pertama setiap kartu bersama-sama.',
    bins: [
      {
        id: 'vokal',
        label: 'Awalan Vokal',
        icon: '🔤',
        color: 'violet',
        hint: 'Diawali huruf A, I, U, E, atau O',
      },
      {
        id: 'konsonan',
        label: 'Awalan Konsonan',
        icon: '🔡',
        color: 'teal',
        hint: 'Diawali huruf selain A, I, U, E, O',
      },
    ],
    items: [
      { label: 'Apel', binId: 'vokal', icon: '🍎', note: 'Kata "Apel" diawali huruf A yang merupakan huruf vokal.' },
      { label: 'Awan', binId: 'vokal', icon: '☁️', note: 'Kata "Awan" diawali huruf A yang merupakan huruf vokal.' },
      { label: 'Ikan', binId: 'vokal', icon: '🐠', note: 'Kata "Ikan" diawali huruf I yang merupakan huruf vokal.' },
      { label: 'Ibu', binId: 'vokal', icon: '👩', note: 'Kata "Ibu" diawali huruf I yang merupakan huruf vokal.' },
      { label: 'Ular', binId: 'vokal', icon: '🐍', note: 'Kata "Ular" diawali huruf U yang merupakan huruf vokal.' },
      { label: 'Udang', binId: 'vokal', icon: '🦐', note: 'Kata "Udang" diawali huruf U yang merupakan huruf vokal.' },
      { label: 'Elang', binId: 'vokal', icon: '🦅', note: 'Kata "Elang" diawali huruf E yang merupakan huruf vokal.' },
      { label: 'Ember', binId: 'vokal', icon: '🪣', note: 'Kata "Ember" diawali huruf E yang merupakan huruf vokal.' },
      { label: 'Obat', binId: 'vokal', icon: '💊', note: 'Kata "Obat" diawali huruf O yang merupakan huruf vokal.' },
      { label: 'Ombak', binId: 'vokal', icon: '🌊', note: 'Kata "Ombak" diawali huruf O yang merupakan huruf vokal.' },
      { label: 'Bola', binId: 'konsonan', icon: '⚽', note: 'Kata "Bola" diawali huruf B yang merupakan huruf konsonan.' },
      { label: 'Buku', binId: 'konsonan', icon: '📖', note: 'Kata "Buku" diawali huruf B yang merupakan huruf konsonan.' },
      { label: 'Meja', binId: 'konsonan', icon: '🪑', note: 'Kata "Meja" diawali huruf M yang merupakan huruf konsonan.' },
      { label: 'Sapi', binId: 'konsonan', icon: '🐄', note: 'Kata "Sapi" diawali huruf S yang merupakan huruf konsonan.' },
      { label: 'Topi', binId: 'konsonan', icon: '🧢', note: 'Kata "Topi" diawali huruf T yang merupakan huruf konsonan.' },
      { label: 'Pintu', binId: 'konsonan', icon: '🚪', note: 'Kata "Pintu" diawali huruf P yang merupakan huruf konsonan.' },
      { label: 'Roda', binId: 'konsonan', icon: '⚙️', note: 'Kata "Roda" diawali huruf R yang merupakan huruf konsonan.' },
      { label: 'Nasi', binId: 'konsonan', icon: '🍚', note: 'Kata "Nasi" diawali huruf N yang merupakan huruf konsonan.' },
      { label: 'Gelas', binId: 'konsonan', icon: '🥛', note: 'Kata "Gelas" diawali huruf G yang merupakan huruf konsonan.' },
      { label: 'Daun', binId: 'konsonan', icon: '🍃', note: 'Kata "Daun" diawali huruf D yang merupakan huruf konsonan.' },
    ],
  },

  {
    id: 'fa-fruits-animals',
    fase: 'fase-a',
    subject: 'Bahasa Inggris',
    title: 'Fruits & Animals',
    prompt: 'Pilah Kosakata: FRUITS (Buah) atau ANIMALS (Hewan)!',
    ruleHint:
      'Latih murid mengenali kosakata dasar bahasa Inggris tentang buah (Fruits) dan hewan (Animals). Minta murid mengucapkan setiap kata dengan pelafalan lantang setelah memilah.',
    bins: [
      {
        id: 'fruits',
        label: 'Fruits (Buah)',
        icon: '🍎',
        color: 'rose',
        hint: 'Nama buah-buahan dalam bahasa Inggris',
      },
      {
        id: 'animals',
        label: 'Animals (Hewan)',
        icon: '🐾',
        color: 'emerald',
        hint: 'Nama hewan dalam bahasa Inggris',
      },
    ],
    items: [
      { label: 'Apple', binId: 'fruits', icon: '🍏', note: 'Apple berarti apel, termasuk nama buah (Fruits).' },
      { label: 'Banana', binId: 'fruits', icon: '🍌', note: 'Banana berarti pisang, termasuk nama buah (Fruits).' },
      { label: 'Mango', binId: 'fruits', icon: '🥭', note: 'Mango berarti mangga, termasuk nama buah (Fruits).' },
      { label: 'Orange', binId: 'fruits', icon: '🍊', note: 'Orange berarti jeruk, termasuk nama buah (Fruits).' },
      { label: 'Grape', binId: 'fruits', icon: '🍇', note: 'Grape berarti anggur, termasuk nama buah (Fruits).' },
      { label: 'Papaya', binId: 'fruits', icon: '🍈', note: 'Papaya berarti pepaya, termasuk nama buah (Fruits).' },
      { label: 'Watermelon', binId: 'fruits', icon: '🍉', note: 'Watermelon berarti semangka, termasuk nama buah (Fruits).' },
      { label: 'Pineapple', binId: 'fruits', icon: '🍍', note: 'Pineapple berarti nanas, termasuk nama buah (Fruits).' },
      { label: 'Melon', binId: 'fruits', icon: '🍈', note: 'Melon berarti buah melon, termasuk kategori Fruits.' },
      { label: 'Guava', binId: 'fruits', icon: '🍐', note: 'Guava berarti jambu biji, termasuk nama buah (Fruits).' },
      { label: 'Cat', binId: 'animals', icon: '🐱', note: 'Cat berarti kucing, termasuk nama hewan (Animals).' },
      { label: 'Dog', binId: 'animals', icon: '🐶', note: 'Dog berarti anjing, termasuk nama hewan (Animals).' },
      { label: 'Bird', binId: 'animals', icon: '🐦', note: 'Bird berarti burung, termasuk nama hewan (Animals).' },
      { label: 'Fish', binId: 'animals', icon: '🐟', note: 'Fish berarti ikan, termasuk nama hewan (Animals).' },
      { label: 'Rabbit', binId: 'animals', icon: '🐰', note: 'Rabbit berarti kelinci, termasuk nama hewan (Animals).' },
      { label: 'Duck', binId: 'animals', icon: '🦆', note: 'Duck berarti bebek, termasuk nama hewan (Animals).' },
      { label: 'Cow', binId: 'animals', icon: '🐄', note: 'Cow berarti sapi, termasuk nama hewan (Animals).' },
      { label: 'Goat', binId: 'animals', icon: '🐐', note: 'Goat berarti kambing, termasuk nama hewan (Animals).' },
      { label: 'Tiger', binId: 'animals', icon: '🐯', note: 'Tiger berarti harimau, termasuk nama hewan (Animals).' },
      { label: 'Elephant', binId: 'animals', icon: '🐘', note: 'Elephant berarti gajah, termasuk nama hewan (Animals).' },
    ],
  },

  {
    id: 'fa-tertib-langgar',
    fase: 'fase-a',
    subject: 'Pendidikan Pancasila',
    title: 'Tertib & Melanggar Aturan',
    prompt: 'Pilah Sikap di Sekolah: TERTIB atau MELANGGAR!',
    ruleHint:
      'Aturan sekolah dibuat agar belajar berlangsung aman, bersih, dan nyaman bagi semua murid. Ajak murid mendiskusikan dampak baik sikap tertib serta cara memperbaiki perilaku yang melanggar.',
    bins: [
      {
        id: 'tertib',
        label: 'Tertib Aturan',
        icon: '✅',
        color: 'emerald',
        hint: 'Perilaku disiplin yang menjaga ketertiban sekolah',
      },
      {
        id: 'melanggar',
        label: 'Melanggar',
        icon: '🚫',
        color: 'rose',
        hint: 'Perilaku tidak disiplin yang mengganggu bersama',
      },
    ],
    items: [
      { label: 'Antre dengan Rapi', binId: 'tertib', icon: '🧍', note: 'Mengantre dengan rapi menunjukkan sikap tertib dan sabar.' },
      { label: 'Buang Sampah di Tong', binId: 'tertib', icon: '🗑️', note: 'Membuang sampah pada tempatnya menjaga kelas tetap bersih.' },
      { label: 'Datang Tepat Waktu', binId: 'tertib', icon: '⏰', note: 'Datang sebelum bel masuk adalah bentuk disiplin murid.' },
      { label: 'Piket Kelas Bersama', binId: 'tertib', icon: '🧹', note: 'Melaksanakan piket kelas menjaga kenyamanan belajar bersama.' },
      { label: 'Angkat Tangan Bicara', binId: 'tertib', icon: '🙋', note: 'Mengangkat tangan sebelum berbicara membuat diskusi teratur.' },
      { label: 'Salam kepada Guru', binId: 'tertib', icon: '🤝', note: 'Memberi salam kepada guru mencerminkan sopan santun.' },
      { label: 'Merapikan Kursi', binId: 'tertib', icon: '🪑', note: 'Merapikan kursi setelah belajar menjaga kerapian ruang kelas.' },
      { label: 'Berdoa Sebelum Belajar', binId: 'tertib', icon: '🙏', note: 'Berdoa bersama mengawali pelajaran dengan tertib dan khidmat.' },
      { label: 'Menjaga Kebersihan', binId: 'tertib', icon: '✨', note: 'Menjaga kebersihan sekolah adalah aturan penting bersama.' },
      { label: 'Duduk Tenang Belajar', binId: 'tertib', icon: '📖', note: 'Duduk tenang saat guru menjelaskan membantu semua fokus.' },
      { label: 'Buang Sampah Sembarangan', binId: 'melanggar', icon: '🚯', note: 'Membuang sampah sembarangan mengotori lingkungan sekolah.' },
      { label: 'Menyerobot Antrean', binId: 'melanggar', icon: '⚠️', note: 'Menyerobot antrean melanggar ketertiban dan tidak adil.' },
      { label: 'Datang Terlambat', binId: 'melanggar', icon: '⌛', note: 'Datang terlambat melanggar aturan kedisiplinan waktu.' },
      { label: 'Mencoret Meja Kelas', binId: 'melanggar', icon: '🖍️', note: 'Mencoret meja merusak fasilitas belajar milik bersama.' },
      { label: 'Berlari di Dalam Kelas', binId: 'melanggar', icon: '🏃', note: 'Berlari di dalam kelas berbahaya dan mengganggu teman.' },
      { label: 'Memotong Pembicaraan', binId: 'melanggar', icon: '🗣️', note: 'Memotong pembicaraan melanggar sopan santun berdiskusi.' },
      { label: 'Bertengkar di Kelas', binId: 'melanggar', icon: '💢', note: 'Bertengkar merusak kerukunan dan melanggar tata tertib.' },
      { label: 'Tidak Ikut Piket', binId: 'melanggar', icon: '🙅', note: 'Menghindari jadwal piket melanggar tanggung jawab kelas.' },
      { label: 'Berteriak Saat Belajar', binId: 'melanggar', icon: '📢', note: 'Berteriak saat pelajaran mengganggu konsentrasi murid lain.' },
      { label: 'Mendorong Teman', binId: 'melanggar', icon: '🚨', note: 'Mendorong teman dapat melukai orang lain dan dilarang.' },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE B: KELAS 3–4 SD (Termasuk Paket 3 Keranjang)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fb-jenis-sudut',
    fase: 'fase-b',
    subject: 'Matematika',
    title: 'Jenis Sudut (3 Keranjang)',
    prompt: 'Pilah Besar Sudut: LANCIP, SIKU-SIKU, atau TUMPUL!',
    ruleHint:
      'Sudut lancip besarnya kurang dari 90°, sudut siku-siku tepat 90°, dan sudut tumpul lebih dari 90° serta kurang dari 180°. Ajak murid membandingkan besar derajat dengan patokan 90°.',
    procedural: true,
    bins: [
      {
        id: 'lancip',
        label: 'Lancip (<90°)',
        icon: '🔺',
        color: 'sky',
        hint: 'Besar sudut antara 0° sampai kurang dari 90°',
      },
      {
        id: 'siku',
        label: 'Siku-Siku (90°)',
        icon: '📏',
        color: 'emerald',
        hint: 'Besar sudut tepat 90° (seperempat putaran)',
      },
      {
        id: 'tumpul',
        label: 'Tumpul (>90°)',
        icon: '🧭',
        color: 'amber',
        hint: 'Besar sudut lebih dari 90° dan kurang dari 180°',
      },
    ],
    items: [
      { label: '15°', binId: 'lancip', icon: '📐', note: '15° lebih kecil dari 90°, termasuk sudut lancip.' },
      { label: '30°', binId: 'lancip', icon: '📐', note: '30° lebih kecil dari 90°, termasuk sudut lancip.' },
      { label: '45°', binId: 'lancip', icon: '📐', note: '45° adalah setengah dari 90°, termasuk sudut lancip.' },
      { label: '60°', binId: 'lancip', icon: '📐', note: '60° lebih kecil dari 90°, termasuk sudut lancip.' },
      { label: '70°', binId: 'lancip', icon: '📐', note: '70° lebih kecil dari 90°, termasuk sudut lancip.' },
      { label: '75°', binId: 'lancip', icon: '📐', note: '75° lebih kecil dari 90°, termasuk sudut lancip.' },
      { label: '85°', binId: 'lancip', icon: '📐', note: '85° masih di bawah 90°, maka termasuk sudut lancip.' },
      { label: '90°', binId: 'siku', icon: '📐', note: 'Sudut tepat 90° adalah sudut siku-siku.' },
      { label: 'Sudut 90°', binId: 'siku', icon: '📐', note: 'Besar sudut 90° membentuk tegak lurus (siku-siku).' },
      { label: 'Siku 90°', binId: 'siku', icon: '📐', note: 'Sudut siku 90° besarnya seperempat putaran penuh.' },
      { label: 'Pojok Buku (90°)', binId: 'siku', icon: '📐', note: 'Pojok buku berbentuk tegak lurus tepat 90° (siku-siku).' },
      { label: 'Pojok Meja (90°)', binId: 'siku', icon: '📐', note: 'Pojok meja persegi panjang membentuk sudut siku-siku 90°.' },
      { label: 'Jam 03.00 (90°)', binId: 'siku', icon: '📐', note: 'Pukul 03.00 jarum pendek dan panjang membentuk sudut 90°.' },
      { label: 'Jam 09.00 (90°)', binId: 'siku', icon: '📐', note: 'Pukul 09.00 kedua jarum jam membentuk sudut siku-siku 90°.' },
      { label: '95°', binId: 'tumpul', icon: '📐', note: '95° lebih besar dari 90° dan kurang dari 180° (tumpul).' },
      { label: '105°', binId: 'tumpul', icon: '📐', note: '105° lebih besar dari 90° dan kurang dari 180° (tumpul).' },
      { label: '120°', binId: 'tumpul', icon: '📐', note: '120° berada di antara 90° dan 180°, maka sudut tumpul.' },
      { label: '130°', binId: 'tumpul', icon: '📐', note: '130° berada di antara 90° dan 180°, maka sudut tumpul.' },
      { label: '145°', binId: 'tumpul', icon: '📐', note: '145° lebih besar dari 90° dan kurang dari 180° (tumpul).' },
      { label: '160°', binId: 'tumpul', icon: '📐', note: '160° berada di antara 90° dan 180°, maka sudut tumpul.' },
      { label: '175°', binId: 'tumpul', icon: '📐', note: '175° lebih dari 90° dan masih di bawah 180° (tumpul).' },
    ],
  },

  {
    id: 'fb-wujud-benda',
    fase: 'fase-b',
    subject: 'IPAS',
    title: 'Wujud Benda (Padat/Cair/Gas)',
    prompt: 'Pilah Wujud Benda: PADAT, CAIR, atau GAS!',
    ruleHint:
      'Benda padat memiliki bentuk dan volume tetap, benda cair mengalir mengikuti wadahnya, sedangkan benda gas mengisi seluruh ruang. Ajak murid mengamati sifat tiap contoh di kehidupan sehari-hari.',
    bins: [
      {
        id: 'padat',
        label: 'Padat',
        icon: '🧱',
        color: 'amber',
        hint: 'Bentuk dan volumenya tetap meski dipindah',
      },
      {
        id: 'cair',
        label: 'Cair',
        icon: '💧',
        color: 'sky',
        hint: 'Mengalir dan mengikuti bentuk wadahnya',
      },
      {
        id: 'gas',
        label: 'Gas',
        icon: '💨',
        color: 'violet',
        hint: 'Mengisi seluruh ruang dan menekan segala arah',
      },
    ],
    items: [
      { label: 'Batu Bata', binId: 'padat', icon: '🪵', note: 'Batu bata keras dengan bentuk dan volume tetap (padat).' },
      { label: 'Balok Kayu', binId: 'padat', icon: '🪵', note: 'Balok kayu tidak berubah bentuk saat dipindahkan (padat).' },
      { label: 'Kelereng Kaca', binId: 'padat', icon: '🔮', note: 'Kelereng kaca mempertahankan bentuk bulatnya (padat).' },
      { label: 'Es Batu', binId: 'padat', icon: '🧊', note: 'Es batu adalah wujud padat dari air yang membeku.' },
      { label: 'Sendok Besi', binId: 'padat', icon: '🥄', note: 'Sendok besi berwujud padat dengan bentuk tetap.' },
      { label: 'Kapur Tulis', binId: 'padat', icon: '🖍️', note: 'Kapur tulis memiliki bentuk dan volume tetap (padat).' },
      { label: 'Uang Logam', binId: 'padat', icon: '🪙', note: 'Uang logam terbuat dari logam keras berwujud padat.' },
      { label: 'Air Mineral', binId: 'cair', icon: '🥤', note: 'Air mineral mengalir dan menyesuaikan bentuk gelas (cair).' },
      { label: 'Minyak Goreng', binId: 'cair', icon: '🫙', note: 'Minyak goreng dapat mengalir dan berwujud cair.' },
      { label: 'Kecap Manis', binId: 'cair', icon: '🍶', note: 'Kecap manis mengalir dan mengikuti bentuk botolnya (cair).' },
      { label: 'Susu Cair', binId: 'cair', icon: '🥛', note: 'Susu cair mengisi wadah dari bawah ke atas (cair).' },
      { label: 'Madu Murni', binId: 'cair', icon: '🍯', note: 'Meski kental, madu tetap mengalir mengikuti wadah (cair).' },
      { label: 'Air Kelapa', binId: 'cair', icon: '🥥', note: 'Air kelapa berwujud cair dengan permukaan mendatar.' },
      { label: 'Sirup Melon', binId: 'cair', icon: '🧃', note: 'Sirup melon mengalir dan mengikuti bentuk wadahnya (cair).' },
      { label: 'Oksigen', binId: 'gas', icon: '🌬️', note: 'Oksigen adalah zat gas di udara yang kita hirup.' },
      { label: 'Karbon Dioksida', binId: 'gas', icon: '☁️', note: 'Karbon dioksida adalah gas yang diembuskan saat bernapas.' },
      { label: 'Uap Air', binId: 'gas', icon: '♨️', note: 'Uap air adalah air yang berubah menjadi wujud gas.' },
      { label: 'Gas Helium', binId: 'gas', icon: '🎈', note: 'Gas helium mengisi ruang balon dan lebih ringan dari udara.' },
      { label: 'Gas Nitrogen', binId: 'gas', icon: '🌫️', note: 'Nitrogen adalah gas penyusun terbesar atmosfer bumi.' },
      { label: 'Udara di Balon', binId: 'gas', icon: '🎈', note: 'Udara yang ditiup ke balon menekan dinding balon (gas).' },
      { label: 'Udara di Ban', binId: 'gas', icon: '🚲', note: 'Udara di dalam ban sepeda berwujud gas yang mengisi ruang.' },
    ],
  },

  {
    id: 'fb-pemakan-hewan',
    fase: 'fase-b',
    subject: 'IPAS',
    title: 'Herbivora, Karnivora, Omnivora',
    prompt: 'Pilah Hewan: HERBIVORA, KARNIVORA, atau OMNIVORA!',
    ruleHint:
      'Herbivora memakan tumbuhan, karnivora memakan daging atau hewan lain, dan omnivora memakan tumbuhan sekaligus hewan. Ajak murid mengaitkan jenis makanan dengan bentuk gigi atau paruh hewan.',
    bins: [
      {
        id: 'herbivora',
        label: 'Herbivora',
        icon: '🌿',
        color: 'emerald',
        hint: 'Pemakan tumbuhan (rumput, daun, buah)',
      },
      {
        id: 'karnivora',
        label: 'Karnivora',
        icon: '🥩',
        color: 'rose',
        hint: 'Pemakan daging atau hewan lain',
      },
      {
        id: 'omnivora',
        label: 'Omnivora',
        icon: '🍽️',
        color: 'amber',
        hint: 'Pemakan tumbuhan dan hewan sekaligus',
      },
    ],
    items: [
      { label: 'Sapi', binId: 'herbivora', icon: '🐄', note: 'Sapi memakan rumput dan dedaunan sehingga herbivora.' },
      { label: 'Kambing', binId: 'herbivora', icon: '🐐', note: 'Kambing memakan daun dan rumput segar (herbivora).' },
      { label: 'Kelinci', binId: 'herbivora', icon: '🐰', note: 'Kelinci memakan sayuran dan rumput sehingga herbivora.' },
      { label: 'Kuda', binId: 'herbivora', icon: '🐴', note: 'Kuda memakan rumput dan biji tumbuhan (herbivora).' },
      { label: 'Jerapah', binId: 'herbivora', icon: '🦒', note: 'Jerapah memakan pucuk daun pohon tinggi (herbivora).' },
      { label: 'Gajah', binId: 'herbivora', icon: '🐘', note: 'Gajah memakan dedaunan, ranting, dan buah (herbivora).' },
      { label: 'Rusa', binId: 'herbivora', icon: '🦌', note: 'Rusa memakan rumput dan tunas tumbuhan (herbivora).' },
      { label: 'Harimau', binId: 'karnivora', icon: '🐯', note: 'Harimau berburu hewan lain dengan taring tajam (karnivora).' },
      { label: 'Singa', binId: 'karnivora', icon: '🦁', note: 'Singa adalah pemangsa pemakan daging (karnivora).' },
      { label: 'Elang', binId: 'karnivora', icon: '🦅', note: 'Elang memangsa ular, tikus, dan ikan (karnivora).' },
      { label: 'Buaya', binId: 'karnivora', icon: '🐊', note: 'Buaya memakan ikan dan hewan lain di perairan (karnivora).' },
      { label: 'Komodo', binId: 'karnivora', icon: '🦎', note: 'Komodo adalah kadal besar pemakan daging (karnivora).' },
      { label: 'Hiu', binId: 'karnivora', icon: '🦈', note: 'Hiu memangsa ikan dan hewan laut lainnya (karnivora).' },
      { label: 'Serigala', binId: 'karnivora', icon: '🐺', note: 'Serigala berburu hewan untuk dimakan dagingnya (karnivora).' },
      { label: 'Ayam', binId: 'omnivora', icon: '🐔', note: 'Ayam memakan biji tumbuhan sekaligus cacing dan serangga.' },
      { label: 'Bebek', binId: 'omnivora', icon: '🦆', note: 'Bebek memakan tanaman air serta siput dan cacing kecil.' },
      { label: 'Beruang', binId: 'omnivora', icon: '🐻', note: 'Beruang memakan buah, madu, dan ikan (omnivora).' },
      { label: 'Monyet', binId: 'omnivora', icon: '🐒', note: 'Monyet memakan buah-buahan sekaligus serangga kecil.' },
      { label: 'Tikus', binId: 'omnivora', icon: '🐭', note: 'Tikus memakan biji-bijian, buah, dan serangga (omnivora).' },
      { label: 'Burung Gagak', binId: 'omnivora', icon: '🦅', note: 'Gagak memakan biji, buah, serta serangga dan hewan kecil.' },
      { label: 'Musang', binId: 'omnivora', icon: '🦝', note: 'Musang memakan buah-buahan sekaligus hewan kecil (omnivora).' },
    ],
  },

  {
    id: 'fb-benda-kerja-sifat',
    fase: 'fase-b',
    subject: 'Bahasa Indonesia',
    title: 'Kata Benda, Kerja & Sifat',
    prompt: 'Pilah Kelas Kata: BENDA, KERJA, atau SIFAT!',
    ruleHint:
      'Kata benda (nomina) menyebut nama benda atau tempat, kata kerja (verba) menyatakan tindakan, dan kata sifat (adjektiva) menerangkan keadaan. Ajak murid membuat contoh kalimat singkat dari kata yang dipilah.',
    bins: [
      {
        id: 'benda',
        label: 'Kata Benda',
        icon: '📦',
        color: 'sky',
        hint: 'Nama benda, orang, atau tempat (nomina)',
      },
      {
        id: 'kerja',
        label: 'Kata Kerja',
        icon: '🏃',
        color: 'emerald',
        hint: 'Menyatakan tindakan atau aktivitas (verba)',
      },
      {
        id: 'sifat',
        label: 'Kata Sifat',
        icon: '✨',
        color: 'violet',
        hint: 'Menerangkan sifat atau keadaan (adjektiva)',
      },
    ],
    items: [
      { label: 'Meja', binId: 'benda', icon: '🪑', note: '"Meja" menyebut nama perabot sehingga termasuk kata benda.' },
      { label: 'Sekolah', binId: 'benda', icon: '🏫', note: '"Sekolah" menyebut nama tempat sehingga termasuk kata benda.' },
      { label: 'Buku', binId: 'benda', icon: '📚', note: '"Buku" menyebut nama benda bacaan (kata benda).' },
      { label: 'Sepeda', binId: 'benda', icon: '🚲', note: '"Sepeda" menyebut nama kendaraan sehingga kata benda.' },
      { label: 'Gunung', binId: 'benda', icon: '⛰️', note: '"Gunung" menyebut nama bentang alam (kata benda).' },
      { label: 'Kursi', binId: 'benda', icon: '🪑', note: '"Kursi" menyebut nama tempat duduk (kata benda).' },
      { label: 'Jendela', binId: 'benda', icon: '🪟', note: '"Jendela" menyebut bagian bangunan sehingga kata benda.' },
      { label: 'Membaca', binId: 'kerja', icon: '📖', note: '"Membaca" menyatakan kegiatan melihat dan memahami tulisan.' },
      { label: 'Menulis', binId: 'kerja', icon: '✍️', note: '"Menulis" menyatakan tindakan membuat tulisan (kata kerja).' },
      { label: 'Berlari', binId: 'kerja', icon: '⚡', note: '"Berlari" menyatakan tindakan bergerak cepat (kata kerja).' },
      { label: 'Melompat', binId: 'kerja', icon: '🦘', note: '"Melompat" menyatakan perbuatan menolakkan tubuh ke atas.' },
      { label: 'Memasak', binId: 'kerja', icon: '🍳', note: '"Memasak" menyatakan aktivitas mengolah makanan (kata kerja).' },
      { label: 'Menyapu', binId: 'kerja', icon: '🧹', note: '"Menyapu" menyatakan tindakan membersihkan lantai.' },
      { label: 'Menggambar', binId: 'kerja', icon: '🎨', note: '"Menggambar" menyatakan tindakan membuat gambar (kata kerja).' },
      { label: 'Rajin', binId: 'sifat', icon: '🌟', note: '"Rajin" menerangkan sifat suka bekerja atau belajar.' },
      { label: 'Tinggi', binId: 'sifat', icon: '📏', note: '"Tinggi" menerangkan ukuran keadaan suatu benda/orang.' },
      { label: 'Bersih', binId: 'sifat', icon: '🧼', note: '"Bersih" menerangkan keadaan bebas dari kotoran.' },
      { label: 'Ramah', binId: 'sifat', icon: '😊', note: '"Ramah" menerangkan watak baik hati dan manis tutur kata.' },
      { label: 'Cerdas', binId: 'sifat', icon: '💡', note: '"Cerdas" menerangkan sifat tajam pikiran (kata sifat).' },
      { label: 'Luas', binId: 'sifat', icon: '🏞️', note: '"Luas" menerangkan keadaan lapang suatu ruang atau tempat.' },
      { label: 'Harum', binId: 'sifat', icon: '🌸', note: '"Harum" menerangkan bau wangi yang sedap (kata sifat).' },
    ],
  },

  {
    id: 'fb-noun-verb-adj',
    fase: 'fase-b',
    subject: 'Bahasa Inggris',
    title: 'Noun, Verb & Adjective',
    prompt: 'Pilah Kata Inggris: NOUN, VERB, atau ADJECTIVE!',
    ruleHint:
      'Noun adalah kata benda, Verb adalah kata kerja (tindakan), dan Adjective adalah kata sifat dalam bahasa Inggris. Ajak murid menyebutkan artinya dalam bahasa Indonesia setelah memilah.',
    bins: [
      {
        id: 'noun',
        label: 'Noun (Benda)',
        icon: '🏷️',
        color: 'sky',
        hint: 'Nama orang, benda, atau tempat',
      },
      {
        id: 'verb',
        label: 'Verb (Kerja)',
        icon: '⚡',
        color: 'emerald',
        hint: 'Kata tindakan yang dilakukan seseorang',
      },
      {
        id: 'adjective',
        label: 'Adjective (Sifat)',
        icon: '🌟',
        color: 'amber',
        hint: 'Kata sifat yang menggambarkan benda/orang',
      },
    ],
    items: [
      { label: 'Teacher', binId: 'noun', icon: '🎓', note: 'Teacher (guru) adalah nama profesi orang -> Noun.' },
      { label: 'Pencil', binId: 'noun', icon: '✏️', note: 'Pencil (pensil) adalah nama alat tulis -> Noun.' },
      { label: 'Classroom', binId: 'noun', icon: '🏫', note: 'Classroom (ruang kelas) adalah nama tempat -> Noun.' },
      { label: 'Window', binId: 'noun', icon: '🪟', note: 'Window (jendela) adalah nama benda -> Noun.' },
      { label: 'Mountain', binId: 'noun', icon: '🏔️', note: 'Mountain (gunung) adalah nama tempat alam -> Noun.' },
      { label: 'Bicycle', binId: 'noun', icon: '🚲', note: 'Bicycle (sepeda) adalah nama benda kendaraan -> Noun.' },
      { label: 'Library', binId: 'noun', icon: '📚', note: 'Library (perpustakaan) adalah nama tempat -> Noun.' },
      { label: 'Write', binId: 'verb', icon: '✍️', note: 'Write (menulis) adalah kata tindakan -> Verb.' },
      { label: 'Eat', binId: 'verb', icon: '🍽️', note: 'Eat (makan) adalah kata tindakan -> Verb.' },
      { label: 'Speak', binId: 'verb', icon: '🗣️', note: 'Speak (berbicara) adalah kata tindakan -> Verb.' },
      { label: 'Sing', binId: 'verb', icon: '🎤', note: 'Sing (bernyanyi) adalah kata tindakan -> Verb.' },
      { label: 'Listen', binId: 'verb', icon: '👂', note: 'Listen (mendengarkan) adalah kata tindakan -> Verb.' },
      { label: 'Learn', binId: 'verb', icon: '📖', note: 'Learn (belajar) adalah kata tindakan -> Verb.' },
      { label: 'Teach', binId: 'verb', icon: '📚', note: 'Teach (mengajar) adalah kata tindakan -> Verb.' },
      { label: 'Happy', binId: 'adjective', icon: '😄', note: 'Happy (senang) menggambarkan perasaan -> Adjective.' },
      { label: 'Tall', binId: 'adjective', icon: '📏', note: 'Tall (tinggi) menggambarkan ukuran -> Adjective.' },
      { label: 'Smart', binId: 'adjective', icon: '💡', note: 'Smart (pintar) menggambarkan kepandaian -> Adjective.' },
      { label: 'Kind', binId: 'adjective', icon: '💛', note: 'Kind (baik hati) menggambarkan watak -> Adjective.' },
      { label: 'Big', binId: 'adjective', icon: '🐘', note: 'Big (besar) menggambarkan ukuran benda -> Adjective.' },
      { label: 'Small', binId: 'adjective', icon: '🐜', note: 'Small (kecil) menggambarkan ukuran benda -> Adjective.' },
      { label: 'Friendly', binId: 'adjective', icon: '🤝', note: 'Friendly (ramah) menggambarkan sifat seseorang -> Adjective.' },
    ],
  },

  {
    id: 'fb-sila-1-2-3',
    fase: 'fase-b',
    subject: 'Pendidikan Pancasila',
    title: 'Penerapan Sila 1, 2 & 3',
    prompt: 'Pilah Sikap: SILA 1, SILA 2, atau SILA 3 Pancasila!',
    ruleHint:
      'Sila 1 berkaitan dengan ketuhanan dan toleransi beragama, Sila 2 dengan kemanusiaan dan saling menolong, sedangkan Sila 3 dengan persatuan dan cinta tanah air. Ajak murid menghubungkan tiap sikap dengan lambang silanya.',
    bins: [
      {
        id: 'sila-1',
        label: 'Sila 1 (Bintang)',
        icon: '⭐',
        color: 'amber',
        hint: 'Beribadah, berdoa, dan toleransi antaragama',
      },
      {
        id: 'sila-2',
        label: 'Sila 2 (Rantai)',
        icon: '⛓️',
        color: 'rose',
        hint: 'Saling menolong, sopan, dan menghargai sesama',
      },
      {
        id: 'sila-3',
        label: 'Sila 3 (Beringin)',
        icon: '🌳',
        color: 'emerald',
        hint: 'Cinta tanah air, gotong royong, dan persatuan',
      },
    ],
    items: [
      { label: 'Berdoa Sebelum Makan', binId: 'sila-1', icon: '🙏', note: 'Berdoa kepada Tuhan adalah pengamalan Sila 1 Pancasila.' },
      { label: 'Rajin Beribadah', binId: 'sila-1', icon: '🕌', note: 'Menjalankan ibadah sesuai agama termasuk pengamalan Sila 1.' },
      { label: 'Hormat Ibadah Teman', binId: 'sila-1', icon: '🕊️', note: 'Menghormati teman yang beribadah mencerminkan Sila 1.' },
      { label: 'Syukur Nikmat Tuhan', binId: 'sila-1', icon: '✨', note: 'Bersyukur kepada Tuhan adalah sikap sesuai Sila 1.' },
      { label: 'Rukun Antarumat Agama', binId: 'sila-1', icon: '🤝', note: 'Hidup rukun meski berbeda agama mengamalkan Sila 1.' },
      { label: 'Berdoa Sebelum Belajar', binId: 'sila-1', icon: '📿', note: 'Mengawali belajar dengan doa termasuk pengamalan Sila 1.' },
      { label: 'Tidak Ejek Agama Lain', binId: 'sila-1', icon: '💛', note: 'Saling menghargai keyakinan lain sesuai nilai Sila 1.' },
      { label: 'Menjenguk Teman Sakit', binId: 'sila-2', icon: '💐', note: 'Menjenguk teman sakit wujud kasih sayang kemanusiaan (Sila 2).' },
      { label: 'Menolong Korban Banjir', binId: 'sila-2', icon: '🆘', note: 'Membantu korban bencana mencerminkan kepedulian Sila 2.' },
      { label: 'Sopan pada Orang Tua', binId: 'sila-2', icon: '🙇', note: 'Bersikap sopan dan beradab kepada sesama sesuai Sila 2.' },
      { label: 'Berbagi Bekal ke Teman', binId: 'sila-2', icon: '🍱', note: 'Berbagi kepada teman yang membutuhkan mencerminkan Sila 2.' },
      { label: 'Tidak Merundung Teman', binId: 'sila-2', icon: '🛡️', note: 'Menghormati martabat teman tanpa merundung sesuai Sila 2.' },
      { label: 'Bantu Nenek Menyeberang', binId: 'sila-2', icon: '🚶', note: 'Menolong lansia adalah tindakan kemanusiaan Sila 2.' },
      { label: 'Mengakui Kesalahan', binId: 'sila-2', icon: '💬', note: 'Berani jujur dan meminta maaf wujud sikap beradab (Sila 2).' },
      { label: 'Ikut Upacara Bendera', binId: 'sila-3', icon: '🇮🇩', note: 'Mengikuti upacara bendera menumbuhkan cinta tanah air (Sila 3).' },
      { label: 'Bangga Produk Indonesia', binId: 'sila-3', icon: '🛍️', note: 'Mencintai produk dalam negeri wujud nasionalisme Sila 3.' },
      { label: 'Gotong Royong Bersih', binId: 'sila-3', icon: '🧹', note: 'Gotong royong mempererat persatuan warga sekolah (Sila 3).' },
      { label: 'Cinta Budaya Nusantara', binId: 'sila-3', icon: '🎭', note: 'Menghargai budaya daerah menjaga persatuan bangsa (Sila 3).' },
      { label: 'Rukun Semua Suku', binId: 'sila-3', icon: '🌏', note: 'Berteman tanpa membedakan suku mengamalkan Sila 3.' },
      { label: 'Menjaga Persatuan Kelas', binId: 'sila-3', icon: '🤲', note: 'Menjaga kekompakan kelas adalah wujud Persatuan Indonesia.' },
      { label: 'Memakai Batik Sekolah', binId: 'sila-3', icon: '👕', note: 'Bangga mengenakan batik melestarikan identitas bangsa (Sila 3).' },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE C: KELAS 5–6 SD (Campuran 2 & 3 Keranjang)
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fc-banding-pecahan',
    fase: 'fase-c',
    subject: 'Matematika',
    title: 'Perbandingan Pecahan 1/2',
    prompt: 'Pilah Pecahan: KURANG 1/2, SAMA 1/2, atau LEBIH 1/2!',
    ruleHint:
      'Cara cepat membandingkan pecahan dengan 1/2 adalah mengalikan pembilang dengan 2 lalu membandingkannya dengan penyebut: jika lebih kecil berarti < 1/2, jika sama berarti = 1/2, dan jika lebih besar berarti > 1/2.',
    procedural: true,
    bins: [
      {
        id: 'kurang',
        label: 'Kurang (< 1/2)',
        icon: '⬇️',
        color: 'sky',
        hint: 'Pembilang × 2 lebih kecil dari penyebut',
      },
      {
        id: 'sama',
        label: 'Sama (= 1/2)',
        icon: '⚖️',
        color: 'emerald',
        hint: 'Penyebut tepat 2 kali pembilang',
      },
      {
        id: 'lebih',
        label: 'Lebih (> 1/2)',
        icon: '⬆️',
        color: 'amber',
        hint: 'Pembilang × 2 lebih besar dari penyebut',
      },
    ],
    items: [
      { label: '1/3', binId: 'kurang', icon: '🧩', note: '1 × 2 = 2 < 3, jadi 1/3 lebih kecil dari 1/2.' },
      { label: '1/4', binId: 'kurang', icon: '🧩', note: '1 × 2 = 2 < 4, jadi 1/4 lebih kecil dari 1/2.' },
      { label: '1/5', binId: 'kurang', icon: '🧩', note: '1 × 2 = 2 < 5, jadi 1/5 lebih kecil dari 1/2.' },
      { label: '2/5', binId: 'kurang', icon: '🧩', note: '2 × 2 = 4 < 5, jadi 2/5 lebih kecil dari 1/2.' },
      { label: '1/6', binId: 'kurang', icon: '🧩', note: '1 × 2 = 2 < 6, jadi 1/6 lebih kecil dari 1/2.' },
      { label: '3/8', binId: 'kurang', icon: '🧩', note: '3 × 2 = 6 < 8, jadi 3/8 lebih kecil dari 1/2.' },
      { label: '4/10', binId: 'kurang', icon: '🧩', note: '4 × 2 = 8 < 10, jadi 4/10 lebih kecil dari 1/2.' },
      { label: '1/2', binId: 'sama', icon: '🧩', note: '1/2 adalah nilai acuan setengah itu sendiri.' },
      { label: '2/4', binId: 'sama', icon: '🧩', note: '2 × 2 = 4, sehingga 2/4 senilai dengan 1/2.' },
      { label: '3/6', binId: 'sama', icon: '🧩', note: '3 × 2 = 6, sehingga 3/6 senilai dengan 1/2.' },
      { label: '4/8', binId: 'sama', icon: '🧩', note: '4 × 2 = 8, sehingga 4/8 senilai dengan 1/2.' },
      { label: '5/10', binId: 'sama', icon: '🧩', note: '5 × 2 = 10, sehingga 5/10 senilai dengan 1/2.' },
      { label: '6/12', binId: 'sama', icon: '🧩', note: '6 × 2 = 12, sehingga 6/12 senilai dengan 1/2.' },
      { label: '10/20', binId: 'sama', icon: '🧩', note: '10 × 2 = 20, sehingga 10/20 senilai dengan 1/2.' },
      { label: '2/3', binId: 'lebih', icon: '🧩', note: '2 × 2 = 4 > 3, jadi 2/3 lebih besar dari 1/2.' },
      { label: '3/4', binId: 'lebih', icon: '🧩', note: '3 × 2 = 6 > 4, jadi 3/4 lebih besar dari 1/2.' },
      { label: '3/5', binId: 'lebih', icon: '🧩', note: '3 × 2 = 6 > 5, jadi 3/5 lebih besar dari 1/2.' },
      { label: '4/5', binId: 'lebih', icon: '🧩', note: '4 × 2 = 8 > 5, jadi 4/5 lebih besar dari 1/2.' },
      { label: '5/6', binId: 'lebih', icon: '🧩', note: '5 × 2 = 10 > 6, jadi 5/6 lebih besar dari 1/2.' },
      { label: '5/8', binId: 'lebih', icon: '🧩', note: '5 × 2 = 10 > 8, jadi 5/8 lebih besar dari 1/2.' },
      { label: '7/10', binId: 'lebih', icon: '🧩', note: '7 × 2 = 14 > 10, jadi 7/10 lebih besar dari 1/2.' },
    ],
  },

  {
    id: 'fc-konduktor-isolator',
    fase: 'fase-c',
    subject: 'IPAS',
    title: 'Konduktor & Isolator Panas',
    prompt: 'Pilah Bahan: KONDUKTOR atau ISOLATOR Panas!',
    ruleHint:
      'Konduktor panas adalah bahan yang menghantarkan kalor dengan baik, terutama logam seperti besi, tembaga, dan aluminium. Isolator panas menghambat perpindahan kalor, seperti kayu, plastik, karet, dan kain.',
    bins: [
      {
        id: 'konduktor',
        label: 'Konduktor Panas',
        icon: '🔥',
        color: 'rose',
        hint: 'Penghantar panas baik (bahan logam)',
      },
      {
        id: 'isolator',
        label: 'Isolator Panas',
        icon: '🧤',
        color: 'teal',
        hint: 'Penghambat panas (kayu, plastik, karet, kain)',
      },
    ],
    items: [
      { label: 'Besi', binId: 'konduktor', icon: '⛓️', note: 'Besi adalah logam yang cepat menghantarkan panas.' },
      { label: 'Tembaga', binId: 'konduktor', icon: '🪙', note: 'Tembaga merupakan salah satu konduktor panas terbaik.' },
      { label: 'Aluminium', binId: 'konduktor', icon: '🍳', note: 'Aluminium ringan dan cepat menghantarkan panas untuk panci.' },
      { label: 'Baja', binId: 'konduktor', icon: '🔩', note: 'Baja adalah logam paduan yang menghantarkan kalor baik.' },
      { label: 'Perak', binId: 'konduktor', icon: '🥈', note: 'Perak termasuk logam penghantar panas yang sangat baik.' },
      { label: 'Emas', binId: 'konduktor', icon: '🥇', note: 'Emas adalah logam murni yang bersifat konduktor panas.' },
      { label: 'Kuningan', binId: 'konduktor', icon: '🔔', note: 'Kuningan adalah logam campuran tembaga-seng (konduktor).' },
      { label: 'Seng', binId: 'konduktor', icon: '🛡️', note: 'Seng adalah bahan logam yang mudah menghantarkan panas.' },
      { label: 'Wajan Besi', binId: 'konduktor', icon: '🍳', note: 'Wajan besi menghantarkan panas kompor ke masakan.' },
      { label: 'Panci Aluminium', binId: 'konduktor', icon: '🍲', note: 'Badan panci aluminium dibuat dari logam konduktor panas.' },
      { label: 'Kayu', binId: 'isolator', icon: '🪵', note: 'Kayu menghambat panas sehingga aman untuk gagang spatula.' },
      { label: 'Plastik', binId: 'isolator', icon: '🧴', note: 'Plastik tahan panas dipakai melapisi pegangan panci (isolator).' },
      { label: 'Karet', binId: 'isolator', icon: '🎈', note: 'Karet menghambat perpindahan kalor sehingga isolator panas.' },
      { label: 'Kain Wol', binId: 'isolator', icon: '🧶', note: 'Kain wol menahan panas tubuh sehingga bersifat isolator.' },
      { label: 'Kapas', binId: 'isolator', icon: '☁️', note: 'Serat kapas memerangkap udara dan menghambat panas.' },
      { label: 'Gabus', binId: 'isolator', icon: '🍾', note: 'Gabus memiliki rongga udara yang menahan aliran panas.' },
      { label: 'Kardus', binId: 'isolator', icon: '📦', note: 'Kardus berbahan serat kertas yang menghambat panas.' },
      { label: 'Bambu', binId: 'isolator', icon: '🎋', note: 'Bambu adalah bahan alami penghambat panas (isolator).' },
      { label: 'Ebonit', binId: 'isolator', icon: '🔌', note: 'Ebonit adalah karet keras khusus pelapis pegangan setrika.' },
      { label: 'Gagang Kayu', binId: 'isolator', icon: '🥄', note: 'Gagang kayu melindungi tangan dari panas wajan (isolator).' },
    ],
  },

  {
    id: 'fc-energi-terbarukan',
    fase: 'fase-c',
    subject: 'IPAS',
    title: 'Energi Terbarukan & Fosil',
    prompt: 'Pilah Sumber Energi: TERBARUKAN atau TAK TERBARUKAN!',
    ruleHint:
      'Energi terbarukan tersedia terus-menerus di alam dan ramah lingkungan seperti matahari, angin, air, dan panas bumi. Energi tak terbarukan berasal dari fosil yang jumlahnya terbatas dan bisa habis.',
    bins: [
      {
        id: 'terbarukan',
        label: 'Terbarukan',
        icon: '☀️',
        color: 'emerald',
        hint: 'Dapat diperbarui alami secara berkelanjutan',
      },
      {
        id: 'tak-terbarukan',
        label: 'Tak Terbarukan',
        icon: '⛽',
        color: 'amber',
        hint: 'Bahan bakar fosil terbatas yang dapat habis',
      },
    ],
    items: [
      { label: 'Sinar Matahari', binId: 'terbarukan', icon: '🌞', note: 'Cahaya matahari bersinar terus setiap hari (terbarukan).' },
      { label: 'Tenaga Angin', binId: 'terbarukan', icon: '🌬️', note: 'Angin selalu bergerak di atmosfer dan memutar turbin.' },
      { label: 'Aliran Air Sungai', binId: 'terbarukan', icon: '🌊', note: 'Air sungai terus mengalir lewat siklus air (PLTA).' },
      { label: 'Panas Bumi', binId: 'terbarukan', icon: '🌋', note: 'Panas dari perut bumi (geotermal) bersifat terbarukan.' },
      { label: 'Gelombang Laut', binId: 'terbarukan', icon: '🌊', note: 'Gerakan ombak laut tersedia terus-menerus di samudra.' },
      { label: 'Pasang Surut Laut', binId: 'terbarukan', icon: '🌙', note: 'Pasang surut air laut berlangsung alami setiap hari.' },
      { label: 'Biogas Ternak', binId: 'terbarukan', icon: '🐄', note: 'Biogas diolah dari kotoran ternak yang dapat diperbarui.' },
      { label: 'Biodiesel Sawit', binId: 'terbarukan', icon: '🌴', note: 'Biodiesel berasal dari minyak tumbuhan yang dapat ditanam lagi.' },
      { label: 'Bioetanol Tebu', binId: 'terbarukan', icon: '🌿', note: 'Bioetanol dihasilkan dari fermentasi tanaman tebu.' },
      { label: 'Arus Air Terjun', binId: 'terbarukan', icon: '💧', note: 'Energi gerak air terjun dapat diperbarui lewat siklus hujan.' },
      { label: 'Batu Bara', binId: 'tak-terbarukan', icon: '🪨', note: 'Batu bara terbentuk jutaan tahun dari fosil tumbuhan.' },
      { label: 'Minyak Bumi', binId: 'tak-terbarukan', icon: '🛢️', note: 'Minyak bumi adalah sumber fosil yang cadangannya terbatas.' },
      { label: 'Gas Alam', binId: 'tak-terbarukan', icon: '🔥', note: 'Gas alam berasal dari endapan fosil bawah tanah.' },
      { label: 'Bensin', binId: 'tak-terbarukan', icon: '🛢️', note: 'Bensin diolah dari minyak bumi sehingga tak terbarukan.' },
      { label: 'Solar', binId: 'tak-terbarukan', icon: '🚛', note: 'Solar adalah bahan bakar hasil penyulingan minyak bumi.' },
      { label: 'Avtur', binId: 'tak-terbarukan', icon: '✈️', note: 'Avtur adalah bahan bakar pesawat dari minyak bumi.' },
      { label: 'Minyak Tanah', binId: 'tak-terbarukan', icon: '🪔', note: 'Minyak tanah merupakan produk olahan minyak bumi fosil.' },
      { label: 'Gas Elpiji', binId: 'tak-terbarukan', icon: '🔵', note: 'Elpiji diolah dari minyak bumi dan gas alam terbatas.' },
      { label: 'Briket Batu Bara', binId: 'tak-terbarukan', icon: '⬛', note: 'Briket batu bara berbahan dasar fosil batu bara.' },
      { label: 'Minyak Mentah', binId: 'tak-terbarukan', icon: '🛢️', note: 'Minyak mentah membutuhkan jutaan tahun untuk terbentuk.' },
    ],
  },

  {
    id: 'fc-fakta-opini',
    fase: 'fase-c',
    subject: 'Bahasa Indonesia',
    title: 'Kalimat Fakta & Opini',
    prompt: 'Pilah Pernyataan: FAKTA atau OPINI!',
    ruleHint:
      'Fakta adalah kenyataan objektif yang dapat dibuktikan kebenarannya secara ilmiah atau sejarah. Opini adalah pendapat, selera, atau penilaian pribadi yang bisa berbeda antarorang.',
    bins: [
      {
        id: 'fakta',
        label: 'Fakta',
        icon: '📌',
        color: 'sky',
        hint: 'Kenyataan objektif yang bisa dibuktikan',
      },
      {
        id: 'opini',
        label: 'Opini',
        icon: '💬',
        color: 'violet',
        hint: 'Pendapat, selera, atau penilaian pribadi',
      },
    ],
    items: [
      { label: 'Matahari terbit di timur', binId: 'fakta', icon: '🌅', note: 'Matahari selalu terbit dari arah timur — kenyataan objektif.' },
      { label: 'Air mendidih pada 100°C', binId: 'fakta', icon: '♨️', note: 'Pada tekanan normal, air mendidih pada suhu 100°C (fakta).' },
      { label: 'Air membeku pada 0°C', binId: 'fakta', icon: '🧊', note: 'Pada tekanan normal, air murni membeku di suhu 0°C (fakta).' },
      { label: 'Satu minggu ada 7 hari', binId: 'fakta', icon: '📅', note: 'Jumlah hari dalam satu minggu pasti tujuh — fakta kalender.' },
      { label: 'Satu tahun ada 12 bulan', binId: 'fakta', icon: '🗓️', note: 'Satu tahun kalender terdiri atas 12 bulan — dapat dibuktikan.' },
      { label: 'Indonesia merdeka 1945', binId: 'fakta', icon: '🇮🇩', note: 'Proklamasi kemerdekaan RI terjadi 17 Agustus 1945 (fakta).' },
      { label: 'Segitiga punya tiga sisi', binId: 'fakta', icon: '🔺', note: 'Setiap bangun segitiga selalu memiliki tepat tiga sisi.' },
      { label: 'Bumi mengorbit Matahari', binId: 'fakta', icon: '🌍', note: 'Revolusi Bumi mengelilingi Matahari adalah fakta ilmiah.' },
      { label: 'Kucing termasuk mamalia', binId: 'fakta', icon: '🐱', note: 'Kucing menyusui anaknya sehingga terbukti mamalia (fakta).' },
      { label: 'Satu meter adalah 100 cm', binId: 'fakta', icon: '📏', note: 'Satuan panjang 1 meter setara 100 sentimeter (fakta ukur).' },
      { label: 'Bakso makanan terenak', binId: 'opini', icon: '🍜', note: 'Selera makanan terenak berbeda-beda tiap orang (opini).' },
      { label: 'Matematika paling mudah', binId: 'opini', icon: '🧮', note: 'Tingkat kemudahan pelajaran bersifat penilaian pribadi.' },
      { label: 'Warna biru paling indah', binId: 'opini', icon: '🎨', note: 'Keindahan warna bergantung pada selera masing-masing.' },
      { label: 'Liburan ke pantai seru', binId: 'opini', icon: '🏖️', note: 'Kata "seru" adalah ungkapan perasaan pribadi (opini).' },
      { label: 'Mangga buah paling enak', binId: 'opini', icon: '🥭', note: 'Penilaian buah paling enak berbeda bagi setiap orang.' },
      { label: 'Film kartun sangat lucu', binId: 'opini', icon: '🎬', note: 'Penilaian "sangat lucu" bersifat subjektif (opini).' },
      { label: 'Hujan membuat hari sedih', binId: 'opini', icon: '🌧️', note: 'Perasaan saat hujan tidak sama bagi semua orang (opini).' },
      { label: 'Sepak bola paling seru', binId: 'opini', icon: '⚽', note: 'Olahraga terseru adalah pilihan selera pribadi (opini).' },
      { label: 'Kucing hewan terlucu', binId: 'opini', icon: '🐾', note: 'Kata "terlucu" merupakan penilaian subjektif seseorang.' },
      { label: 'Musim kemarau lebih asyik', binId: 'opini', icon: '☀️', note: 'Kata "lebih asyik" menyatakan pendapat pribadi (opini).' },
    ],
  },

  {
    id: 'fc-present-past-future',
    fase: 'fase-c',
    subject: 'Bahasa Inggris',
    title: 'Present, Past & Future',
    prompt: 'Pilah Penanda Waktu: PRESENT, PAST, atau FUTURE!',
    ruleHint:
      'Present menyatakan kebiasaan atau kejadian sekarang (every day, always), Past menyatakan waktu lampau (yesterday, last week, verb-ed/V2), dan Future menyatakan rencana mendatang (tomorrow, next week, will).',
    bins: [
      {
        id: 'present',
        label: 'Present (Kini)',
        icon: '🟢',
        color: 'emerald',
        hint: 'Kebiasaan atau sekarang (every day, always, now)',
      },
      {
        id: 'past',
        label: 'Past (Lampau)',
        icon: '⏪',
        color: 'sky',
        hint: 'Sudah berlalu (yesterday, last week, V2)',
      },
      {
        id: 'future',
        label: 'Future (Nanti)',
        icon: '⏩',
        color: 'violet',
        hint: 'Akan datang (tomorrow, next week, will)',
      },
    ],
    items: [
      { label: 'Every morning', binId: 'present', icon: '🌅', note: 'Every morning (setiap pagi) menandakan kebiasaan -> Present.' },
      { label: 'Every day', binId: 'present', icon: '📆', note: 'Every day (setiap hari) menunjukkan rutinitas -> Present.' },
      { label: 'Always', binId: 'present', icon: '🔁', note: 'Always (selalu) dipakai untuk kebiasaan masa kini -> Present.' },
      { label: 'Usually', binId: 'present', icon: '🕒', note: 'Usually (biasanya) menunjukkan kebiasaan rutin -> Present.' },
      { label: 'Right now', binId: 'present', icon: '⚡', note: 'Right now (sekarang juga) terjadi saat ini -> Present.' },
      { label: 'Every week', binId: 'present', icon: '🗓️', note: 'Every week (setiap minggu) menandakan rutinitas -> Present.' },
      { label: 'She studies daily', binId: 'present', icon: '📖', note: 'Verb "studies" + "daily" menunjukkan Present Tense.' },
      { label: 'Yesterday', binId: 'past', icon: '📅', note: 'Yesterday (kemarin) sudah berlalu -> Past.' },
      { label: 'Last night', binId: 'past', icon: '🌙', note: 'Last night (tadi malam) adalah waktu lampau -> Past.' },
      { label: 'Last week', binId: 'past', icon: '📅', note: 'Last week (minggu lalu) sudah terjadi -> Past.' },
      { label: 'Two days ago', binId: 'past', icon: '⏳', note: 'Kata "ago" (yang lalu) menandakan waktu lampau -> Past.' },
      { label: 'Last month', binId: 'past', icon: '🗓️', note: 'Last month (bulan lalu) adalah waktu lampau -> Past.' },
      { label: 'She went home', binId: 'past', icon: '🏠', note: '"Went" adalah bentuk lampau (V2) dari "go" -> Past.' },
      { label: 'They played games', binId: 'past', icon: '🎮', note: '"Played" berakhiran -ed (bentuk lampau) -> Past.' },
      { label: 'Tomorrow', binId: 'future', icon: '📆', note: 'Tomorrow (besok) menunjukkan waktu mendatang -> Future.' },
      { label: 'Next week', binId: 'future', icon: '📆', note: 'Next week (minggu depan) akan datang -> Future.' },
      { label: 'Next month', binId: 'future', icon: '🗓️', note: 'Next month (bulan depan) adalah waktu mendatang -> Future.' },
      { label: 'Next year', binId: 'future', icon: '🎆', note: 'Next year (tahun depan) menunjukkan rencana -> Future.' },
      { label: 'Soon', binId: 'future', icon: '🚀', note: 'Soon (segera nanti) mengacu pada waktu mendatang -> Future.' },
      { label: 'She will study', binId: 'future', icon: '✏️', note: 'Kata bantu "will" menandakan kegiatan akan datang -> Future.' },
      { label: 'We will go home', binId: 'future', icon: '🚌', note: '"Will go" menyatakan rencana di masa depan -> Future.' },
    ],
  },

  {
    id: 'fc-hak-kewajiban',
    fase: 'fase-c',
    subject: 'Pendidikan Pancasila',
    title: 'Hak & Kewajiban Murid',
    prompt: 'Pilah Pernyataan: HAK atau KEWAJIBAN Murid!',
    ruleHint:
      'Hak murid adalah segala sesuatu yang pantas diterima di sekolah, sedangkan kewajiban adalah tugas yang wajib dijalankan dengan penuh tanggung jawab. Ajak murid memahami keseimbangan pelaksanaan kewajiban sebelum menuntut hak.',
    bins: [
      {
        id: 'hak',
        label: 'Hak Murid',
        icon: '🎁',
        color: 'sky',
        hint: 'Sesuatu yang pantas diterima murid di sekolah',
      },
      {
        id: 'kewajiban',
        label: 'Kewajiban Murid',
        icon: '📋',
        color: 'emerald',
        hint: 'Tugas yang wajib dilaksanakan oleh murid',
      },
    ],
    items: [
      { label: 'Mendapat Pelajaran', binId: 'hak', icon: '📚', note: 'Setiap murid berhak menerima pengajaran dengan baik.' },
      { label: 'Menggunakan Perpustakaan', binId: 'hak', icon: '🏫', note: 'Mengakses buku perpustakaan sekolah adalah hak murid.' },
      { label: 'Bertanya kepada Guru', binId: 'hak', icon: '🙋', note: 'Murid berhak bertanya saat belum memahami materi.' },
      { label: 'Mendapat Nilai Adil', binId: 'hak', icon: '📝', note: 'Penilaian objektif dari guru merupakan hak setiap murid.' },
      { label: 'Belajar di Kelas Nyaman', binId: 'hak', icon: '🪟', note: 'Murid berhak memperoleh suasana belajar yang nyaman.' },
      { label: 'Bermain Saat Istirahat', binId: 'hak', icon: '⚽', note: 'Beristirahat dan bermain saat jeda belajar adalah hak murid.' },
      { label: 'Menyampaikan Pendapat', binId: 'hak', icon: '💬', note: 'Murid berhak mengemukakan gagasan secara santun.' },
      { label: 'Mendapat Bimbingan Guru', binId: 'hak', icon: '🎓', note: 'Memperoleh bimbingan belajar adalah hak setiap murid.' },
      { label: 'Memiliki Banyak Teman', binId: 'hak', icon: '🤝', note: 'Murid berhak bergaul dan berteman tanpa diskriminasi.' },
      { label: 'Merasa Aman di Sekolah', binId: 'hak', icon: '🛡️', note: 'Perlindungan dari perundungan adalah hak dasar murid.' },
      { label: 'Menaati Tata Tertib', binId: 'kewajiban', icon: '📜', note: 'Mematuhi aturan sekolah adalah kewajiban setiap murid.' },
      { label: 'Mengerjakan Tugas Tepat', binId: 'kewajiban', icon: '✍️', note: 'Menyelesaikan tugas tepat waktu merupakan kewajiban belajar.' },
      { label: 'Menghormati Guru', binId: 'kewajiban', icon: '🙏', note: 'Bersikap santun dan menghormati guru adalah kewajiban murid.' },
      { label: 'Menjaga Kebersihan Kelas', binId: 'kewajiban', icon: '🧹', note: 'Ikut merawat kebersihan kelas merupakan kewajiban bersama.' },
      { label: 'Memakai Seragam Rapi', binId: 'kewajiban', icon: '👕', note: 'Berpakaian seragam sesuai jadwal adalah kewajiban sekolah.' },
      { label: 'Mengikuti Upacara', binId: 'kewajiban', icon: '🇮🇩', note: 'Mengikuti upacara bendera dengan khidmat adalah kewajiban.' },
      { label: 'Merawat Fasilitas Sekolah', binId: 'kewajiban', icon: '🪑', note: 'Menjaga meja, kursi, dan buku pinjaman adalah kewajiban.' },
      { label: 'Datang Sebelum Bel Masuk', binId: 'kewajiban', icon: '⏰', note: 'Hadir tepat waktu sebelum pelajaran dimulai adalah kewajiban.' },
      { label: 'Mendengarkan Penjelasan', binId: 'kewajiban', icon: '👂', note: 'Menyimak penjelasan guru dengan saksama adalah kewajiban.' },
      { label: 'Melaksanakan Piket Kelas', binId: 'kewajiban', icon: '🧽', note: 'Menjalankan jadwal piket adalah kewajiban murid di kelas.' },
    ],
  },
];

// ── Internal Procedural Math Helpers ─────────────────────────────────────────

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const PROCEDURAL_GENERATORS = {
  'fa-genap-ganjil'(targetBinId) {
    if (targetBinId === 'genap') {
      const value = randInt(1, 25) * 2;
      const lastDigit = value % 10;
      return {
        label: String(value),
        binId: 'genap',
        icon: '🔢',
        note: `${value} berakhiran ${lastDigit} dan habis dibagi 2 (${value} ÷ 2 = ${value / 2}), maka bilangan genap.`,
      };
    }
    const value = randInt(1, 25) * 2 - 1;
    const lastDigit = value % 10;
    return {
      label: String(value),
      binId: 'ganjil',
      icon: '🔢',
      note: `${value} berakhiran ${lastDigit} dan bersisa 1 jika dibagi 2, maka bilangan ganjil.`,
    };
  },

  'fb-jenis-sudut'(targetBinId) {
    if (targetBinId === 'lancip') {
      const deg = randInt(10, 85);
      return {
        label: `${deg}°`,
        binId: 'lancip',
        icon: '📐',
        note: `Sudut ${deg}° kurang dari 90°, sehingga termasuk sudut lancip.`,
      };
    }
    if (targetBinId === 'siku') {
      return {
        label: '90°',
        binId: 'siku',
        icon: '📐',
        note: 'Sudut tepat 90° membentuk garis tegak lurus (sudut siku-siku).',
      };
    }
    const deg = randInt(95, 175);
    return {
      label: `${deg}°`,
      binId: 'tumpul',
      icon: '📐',
      note: `Sudut ${deg}° lebih dari 90° dan kurang dari 180°, termasuk sudut tumpul.`,
    };
  },

  'fc-banding-pecahan'(targetBinId) {
    if (targetBinId === 'kurang') {
      const den = randInt(3, 20);
      const maxNum = Math.floor((den - 1) / 2);
      const num = randInt(1, maxNum);
      return {
        label: `${num}/${den}`,
        binId: 'kurang',
        icon: '🧩',
        note: `${num} × 2 = ${num * 2} < ${den}, jadi ${num}/${den} lebih kecil dari 1/2.`,
      };
    }
    if (targetBinId === 'sama') {
      const num = Math.random() < 0.1 ? pickRandom([20, 25, 50]) : randInt(1, 15);
      const den = num * 2;
      return {
        label: `${num}/${den}`,
        binId: 'sama',
        icon: '🧩',
        note: `${num} × 2 = ${den}, jadi ${num}/${den} senilai dengan 1/2.`,
      };
    }
    const den = randInt(3, 20);
    const minNum = Math.floor(den / 2) + 1;
    const num = randInt(minNum, den - 1);
    return {
      label: `${num}/${den}`,
      binId: 'lebih',
      icon: '🧩',
      note: `${num} × 2 = ${num * 2} > ${den}, jadi ${num}/${den} lebih besar dari 1/2.`,
    };
  },
};

// ── Normalizer Paket AI / Kustom Guru ────────────────────────────────────────

const VALID_CONVEYOR_FASES = ['fase-a', 'fase-b', 'fase-c'];
const VALID_BIN_COLORS = ['emerald', 'sky', 'amber', 'rose', 'violet', 'teal'];
const BIN_COLOR_ALIASES = {
  emerald: 'emerald',
  green: 'emerald',
  hijau: 'emerald',
  lime: 'emerald',
  sky: 'sky',
  blue: 'sky',
  biru: 'sky',
  cyan: 'sky',
  amber: 'amber',
  yellow: 'amber',
  orange: 'amber',
  kuning: 'amber',
  jingga: 'amber',
  rose: 'rose',
  red: 'rose',
  pink: 'rose',
  merah: 'rose',
  violet: 'violet',
  purple: 'violet',
  indigo: 'violet',
  ungu: 'violet',
  teal: 'teal',
  toska: 'teal',
};
const DEFAULT_AI_BIN_ICONS = ['📦', '🧺', '🗂️'];
const NEUTRAL_AI_ITEM_ICON = '🏷️';
const LEAKING_COLOR_EMOJI_RE = /[🔴🟠🟡🟢🔵🟣🟤⚫⚪🟥🟧🟨🟩🟦🟪🔹🔸🔺🔻]/u;

function compactText(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function slugifyId(value, fallback) {
  const slug = compactText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

/**
 * Memvalidasi & menormalkan paket Konveyor Pilah hasil AI atau tersimpan di localStorage.
 * Menjamin 2–3 keranjang valid, >= 18 kartu unik (<= 28 karakter, >= 6 kartu per keranjang),
 * dan mencegah kebocoran ikon jawaban pada kartu.
 */
export function normalizeConveyorPack(rawPack, fallbackMeta = {}) {
  if (!rawPack || typeof rawPack !== 'object') return null;

  const rawBins = Array.isArray(rawPack.bins) ? rawPack.bins : null;
  const rawItems = Array.isArray(rawPack.items) ? rawPack.items : null;
  if (!rawBins || rawBins.length < 2 || !rawItems || rawItems.length < 18) {
    return null;
  }

  const bins = [];
  const usedBinIds = new Set();
  const usedColors = new Set();
  const binLookup = new Map();
  const binIcons = new Set();

  for (let idx = 0; idx < rawBins.length && bins.length < 3; idx++) {
    const rawBin = rawBins[idx];
    if (!rawBin || typeof rawBin !== 'object') continue;

    const rawLabel = compactText(rawBin.label);
    if (!rawLabel) continue;
    const label = rawLabel.length <= 24 ? rawLabel : `${rawLabel.slice(0, 23).trimEnd()}…`;

    const rawId = compactText(rawBin.id);
    const baseId = slugifyId(rawId || label, `bin-${idx + 1}`);
    let binId = baseId;
    let suffix = 2;
    while (usedBinIds.has(binId)) {
      binId = `${baseId}-${suffix++}`;
    }
    usedBinIds.add(binId);

    const colorKey = compactText(rawBin.color).toLowerCase();
    let color = BIN_COLOR_ALIASES[colorKey];
    if (!color || usedColors.has(color)) {
      color = VALID_BIN_COLORS.find((c) => !usedColors.has(c)) || VALID_BIN_COLORS[idx % VALID_BIN_COLORS.length];
    }
    usedColors.add(color);

    const rawBinIcon = compactText(rawBin.icon);
    const icon = rawBinIcon && rawBinIcon.length <= 8
      ? rawBinIcon
      : DEFAULT_AI_BIN_ICONS[idx % DEFAULT_AI_BIN_ICONS.length];

    const rawHint = compactText(rawBin.hint);
    const hint = rawHint.length >= 5
      ? rawHint
      : `Kelompok ${label} untuk dibahas bersama murid`;

    bins.push({ id: binId, label, icon, color, hint });
    binIcons.add(icon);

    binLookup.set(binId.toLowerCase(), binId);
    if (rawId) binLookup.set(rawId.toLowerCase(), binId);
    binLookup.set(rawLabel.toLowerCase(), binId);
    binLookup.set(label.toLowerCase(), binId);
  }

  if (bins.length < 2 || bins.length > 3) return null;

  const items = [];
  const seenLabels = new Set();
  const binItemCounts = new Map(bins.map((b) => [b.id, 0]));
  const binLabelById = new Map(bins.map((b) => [b.id, b.label]));

  for (let i = 0; i < rawItems.length; i++) {
    const rawItem = rawItems[i];
    if (!rawItem || typeof rawItem !== 'object') continue;

    const label = compactText(rawItem.label);
    if (!label || label.length > 28) continue;

    const normLabel = label.toLowerCase();
    if (seenLabels.has(normLabel)) continue;

    const rawBinRef = compactText(rawItem.binId).toLowerCase();
    const canonicalBinId = binLookup.get(rawBinRef) || binLookup.get(slugifyId(rawBinRef, ''));
    if (!canonicalBinId) continue;

    const rawNote = compactText(rawItem.note);
    const note = rawNote.length > 5
      ? rawNote
      : `${label} termasuk kelompok ${binLabelById.get(canonicalBinId) || canonicalBinId}.`;

    const candidateIcon = compactText(rawItem.icon);
    const isLeaking =
      !candidateIcon ||
      candidateIcon.length > 8 ||
      binIcons.has(candidateIcon) ||
      LEAKING_COLOR_EMOJI_RE.test(candidateIcon);
    const icon = isLeaking ? NEUTRAL_AI_ITEM_ICON : candidateIcon;

    seenLabels.add(normLabel);
    items.push({ label, binId: canonicalBinId, icon, note });
    binItemCounts.set(canonicalBinId, (binItemCounts.get(canonicalBinId) || 0) + 1);
  }

  if (items.length < 18) return null;
  for (let i = 0; i < bins.length; i++) {
    if ((binItemCounts.get(bins[i].id) || 0) < 6) return null;
  }

  // Cegah kebocoran sidik jari 1 ikon seragam (penuh maupun parsial, mis. 2-dari-3 keranjang)
  const perBinIcons = new Map(bins.map((b) => [b.id, new Set()]));
  for (let i = 0; i < items.length; i++) {
    perBinIcons.get(items[i].binId)?.add(items[i].icon);
  }
  const hasUniformLeak = bins.some((b) => {
    const icons = perBinIcons.get(b.id);
    if (!icons || icons.size !== 1) return false;
    const soleIcon = Array.from(icons)[0];
    return bins.some((other) => other.id !== b.id && !perBinIcons.get(other.id)?.has(soleIcon));
  });
  if (hasUniformLeak) {
    for (let i = 0; i < items.length; i++) {
      items[i].icon = NEUTRAL_AI_ITEM_ICON;
    }
  }

  const meta = fallbackMeta && typeof fallbackMeta === 'object' ? fallbackMeta : {};
  const rawFase = (compactText(rawPack.fase) || compactText(meta.fase)).toLowerCase();
  const fase = VALID_CONVEYOR_FASES.includes(rawFase) ? rawFase : 'fase-b';

  const rawSubject = compactText(rawPack.subject) || compactText(meta.subject) || compactText(meta.mataPelajaran) || 'IPAS';
  const subject = rawSubject.slice(0, 80);

  const rawTitle = compactText(rawPack.title) || compactText(meta.title) || compactText(meta.topik) || 'Paket Pilah AI';
  const title = rawTitle.length <= 42 ? rawTitle : `${rawTitle.slice(0, 41).trimEnd()}…`;

  const rawPrompt = compactText(rawPack.prompt) || compactText(meta.prompt);
  const prompt = rawPrompt.length > 10
    ? rawPrompt
    : `Pilah Kartu ke Keranjang ${bins.map((b) => b.label.toUpperCase()).join(' atau ')}!`;

  const rawRuleHint = compactText(rawPack.ruleHint) || compactText(meta.ruleHint);
  const ruleHint = rawRuleHint.length > 20
    ? rawRuleHint
    : `Ajak murid mengelompokkan setiap kartu ke keranjang (${bins.map((b) => b.label).join(', ')}) dan bahas konsepnya bersama kelas.`;

  const rawId = compactText(rawPack.id) || compactText(meta.id);
  const id = rawId && rawId.length >= 3
    ? rawId
    : `ai-conveyor-${slugifyId(title, 'pack').slice(0, 24)}-${Date.now().toString(36)}`;

  return {
    id,
    fase,
    subject,
    title,
    prompt,
    ruleHint,
    bins,
    items,
    procedural: false,
    isAI: Boolean(rawPack.isAI ?? meta.isAI ?? true),
  };
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Mengembalikan daftar paket pilah berdasarkan fase ('fase-a' | 'fase-b' | 'fase-c' | 'all').
 */
export function getConveyorPacksByFase(fase = 'all') {
  if (!fase || fase === 'all') {
    return [...CONVEYOR_SORT_BANK];
  }
  return CONVEYOR_SORT_BANK.filter((pack) => pack.fase === fase);
}

/**
 * Mengembalikan paket pilah berdasarkan packId, atau paket pertama sebagai fallback.
 */
export function getConveyorPack(packId) {
  if (!packId) return CONVEYOR_SORT_BANK[0];
  return CONVEYOR_SORT_BANK.find((pack) => pack.id === packId) || CONVEYOR_SORT_BANK[0];
}

/**
 * Mengambil satu kartu pilah dari paket (mendukung kurasi & generator prosedural Matematika).
 * Bila preferredBinId cocok dengan salah satu keranjang paket, hasil dijamin masuk ke keranjang tersebut.
 */
export function sampleConveyorItem(pack, preferredBinId) {
  const resolvedPack =
    pack && typeof pack === 'object'
      ? pack
      : getConveyorPack(typeof pack === 'string' ? pack : undefined);

  const bins = Array.isArray(resolvedPack.bins) && resolvedPack.bins.length > 0
    ? resolvedPack.bins
    : CONVEYOR_SORT_BANK[0].bins;

  const matchedBin = preferredBinId
    ? bins.find((bin) => bin.id === preferredBinId)
    : undefined;
  const targetBin = matchedBin || pickRandom(bins);

  if (
    resolvedPack.procedural &&
    typeof PROCEDURAL_GENERATORS[resolvedPack.id] === 'function'
  ) {
    const generated = PROCEDURAL_GENERATORS[resolvedPack.id](targetBin.id, resolvedPack);
    return {
      label: generated.label,
      binId: targetBin.id,
      icon: generated.icon || '📦',
      note: generated.note || '',
      packId: resolvedPack.id,
    };
  }

  const allItems = Array.isArray(resolvedPack.items) ? resolvedPack.items : [];
  const binItems = allItems.filter((item) => item.binId === targetBin.id);
  const chosen = binItems.length > 0 ? pickRandom(binItems) : pickRandom(allItems);

  if (!chosen) {
    return {
      label: '',
      binId: targetBin.id,
      icon: '📦',
      note: '',
      packId: resolvedPack.id,
    };
  }

  return {
    label: chosen.label,
    binId: chosen.binId,
    icon: chosen.icon || '📦',
    note: chosen.note || '',
    packId: resolvedPack.id,
  };
}
