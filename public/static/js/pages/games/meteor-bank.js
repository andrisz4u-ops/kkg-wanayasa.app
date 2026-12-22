/**
 * meteor-bank.js — Bank Kategori Kurikulum Merdeka SD 2025
 * Dirancang untuk Game #1: "Tepuk Meteor & Balon Kategori" pada layar sentuh IFP 72 inci.
 *
 * Struktur Berjenjang Kurikulum Merdeka:
 * - 3 Fase: Fase A (Kelas 1–2), Fase B (Kelas 3–4), Fase C (Kelas 5–6)
 * - 24 Paket Kategori Kurasi (8 paket per fase) lintas 5 mata pelajaran:
 *   Matematika, IPAS, Bahasa Indonesia, Bahasa Inggris, dan Pendidikan Pancasila.
 * - Generator prosedural berjenjang ('mudah' | 'sedang' | 'hots') untuk paket Matematika.
 * - Normalisasi & validasi ketat paket buatan AI melalui normalizeMeteorPack().
 */

const VALID_FASES = new Set(['fase-a', 'fase-b', 'fase-c']);
const VALID_VISUALS = new Set(['balloon', 'meteor']);
const VALID_DIFFICULTIES = new Set(['mudah', 'sedang', 'hots']);

export const METEOR_CATEGORY_BANK = [
  // ══════════════════════════════════════════════════════════════════════════
  // FASE A: KELAS 1–2 SD (Visual Default: Balon Ceria) — 8 Paket
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fa-bilangan-genap',
    fase: 'fase-a',
    subject: 'Matematika',
    title: 'Bilangan Genap',
    prompt: 'Tepuk Bilangan GENAP (Habis Dibagi 2)!',
    ruleHint:
      'Bilangan genap adalah bilangan yang habis dibagi 2 tanpa sisa dan berakhiran angka 0, 2, 4, 6, atau 8. Ajak murid mengecek angka satuannya terlebih dahulu.',
    visualDefault: 'balloon',
    procedural: true,
    targets: ['2', '4', '6', '8', '10', '12', '14', '16', '18', '20', '22', '24', '26', '28', '30', '32'],
    decoys: ['1', '3', '5', '7', '9', '11', '13', '15', '17', '19', '21', '23', '25', '27', '29', '31'],
  },
  {
    id: 'fa-penjumlahan-10',
    fase: 'fase-a',
    subject: 'Matematika',
    title: 'Penjumlahan Hasil 10',
    prompt: 'Tepuk Penjumlahan yang Hasilnya 10!',
    ruleHint:
      'Pasangan bilangan berjumlah 10 membantu murid berhitung cepat, seperti 1+9, 2+8, 3+7, 4+6, dan 5+5. Bimbing murid menghitung memakai jari atau garis bilangan.',
    visualDefault: 'balloon',
    procedural: true,
    targets: [
      '1 + 9',
      '2 + 8',
      '3 + 7',
      '4 + 6',
      '5 + 5',
      '6 + 4',
      '7 + 3',
      '8 + 2',
      '9 + 1',
      '10 + 0',
      '0 + 10',
      '2 + 3 + 5',
      '4 + 4 + 2',
      '1 + 4 + 5',
      '3 + 3 + 4',
      '6 + 2 + 2',
    ],
    decoys: [
      '2 + 6',
      '3 + 5',
      '4 + 4',
      '5 + 3',
      '6 + 5',
      '7 + 2',
      '8 + 3',
      '9 + 2',
      '1 + 7',
      '4 + 5',
      '6 + 6',
      '7 + 4',
      '3 + 6',
      '5 + 4',
      '2 + 7',
      '8 + 1',
    ],
  },
  {
    id: 'fa-operasi-hasil-20',
    fase: 'fase-a',
    subject: 'Matematika',
    title: 'Operasi Hasil 20',
    prompt: 'Tepuk Hitungan yang Hasilnya 20!',
    ruleHint:
      'Latihan pasangan penjumlahan dan pengurangan yang menghasilkan 20 melatih kepekaan bilangan murid, seperti 12+8, 15+5, atau 25-5. Ajak murid mencocokkan angka satuan agar genap menjadi dua puluhan.',
    visualDefault: 'balloon',
    procedural: true,
    targets: [
      '10 + 10',
      '11 + 9',
      '12 + 8',
      '13 + 7',
      '14 + 6',
      '15 + 5',
      '16 + 4',
      '17 + 3',
      '18 + 2',
      '19 + 1',
      '20 + 0',
      '22 - 2',
      '25 - 5',
      '28 - 8',
      '30 - 10',
      '5 + 5 + 10',
    ],
    decoys: [
      '10 + 8',
      '11 + 7',
      '12 + 9',
      '13 + 6',
      '14 + 5',
      '15 + 4',
      '16 + 5',
      '17 + 2',
      '18 + 3',
      '9 + 9',
      '22 - 4',
      '25 - 3',
      '27 - 6',
      '30 - 8',
      '24 - 6',
      '8 + 8 + 2',
    ],
  },
  {
    id: 'fa-makhluk-hidup',
    fase: 'fase-a',
    subject: 'IPAS',
    title: 'Makhluk Hidup',
    prompt: 'Tepuk MAKHLUK HIDUP (Hewan & Tumbuhan)!',
    ruleHint:
      'Makhluk hidup memiliki ciri bernapas, tumbuh, bergerak, makan, dan berkembang biak. Ajak murid membandingkan hewan atau tumbuhan dengan benda tak hidup di sekitar kelas.',
    visualDefault: 'balloon',
    targets: [
      'Kucing',
      'Sapi',
      'Ayam',
      'Kelinci',
      'Ikan Mas',
      'Burung Pipit',
      'Kupu-kupu',
      'Katak',
      'Kambing',
      'Lebah',
      'Kura-kura',
      'Pohon Mangga',
      'Bunga Mawar',
      'Pohon Pisang',
      'Padi',
      'Rumput',
    ],
    decoys: [
      'Batu',
      'Kursi',
      'Meja',
      'Pensil',
      'Sepatu',
      'Buku',
      'Gelas',
      'Piring',
      'Bola',
      'Payung',
      'Topi',
      'Sendok',
      'Lampu',
      'Tas',
      'Pintu',
      'Jam Dinding',
    ],
  },
  {
    id: 'fa-huruf-vokal-awal',
    fase: 'fase-a',
    subject: 'Bahasa Indonesia',
    title: 'Awalan Huruf Vokal',
    prompt: 'Tepuk Kata Berawalan HURUF VOKAL (A, I, U, E, O)!',
    ruleHint:
      'Huruf vokal dalam bahasa Indonesia terdiri atas lima huruf, yaitu A, I, U, E, dan O. Minta murid melafalkan huruf pertama setiap kata secara nyaring bersama-sama.',
    visualDefault: 'balloon',
    targets: [
      'Apel',
      'Ayam',
      'Awan',
      'Anggur',
      'Ikan',
      'Ibu',
      'Itik',
      'Ular',
      'Udang',
      'Ulat',
      'Elang',
      'Ember',
      'Ekor',
      'Obat',
      'Ombak',
      'Obor',
    ],
    decoys: [
      'Bola',
      'Buku',
      'Meja',
      'Sapi',
      'Kuda',
      'Topi',
      'Pintu',
      'Roda',
      'Nasi',
      'Gelas',
      'Daun',
      'Kaki',
      'Lampu',
      'Payung',
      'Rumah',
      'Sepatu',
    ],
  },
  {
    id: 'fa-english-animals',
    fase: 'fase-a',
    subject: 'Bahasa Inggris',
    title: 'English: Animals',
    prompt: 'Tap the ANIMALS (Nama Hewan Bahasa Inggris)!',
    ruleHint:
      'Kata Animals berarti nama-nama hewan dalam bahasa Inggris seperti Cat, Bird, dan Elephant. Ajak murid menyebutkan arti bahasa Indonesianya agar kosakata cepat melekat.',
    visualDefault: 'balloon',
    targets: [
      'Cat',
      'Dog',
      'Bird',
      'Fish',
      'Cow',
      'Duck',
      'Goat',
      'Horse',
      'Rabbit',
      'Tiger',
      'Lion',
      'Monkey',
      'Frog',
      'Snake',
      'Chicken',
      'Elephant',
    ],
    decoys: [
      'Apple',
      'Book',
      'Chair',
      'Table',
      'Pencil',
      'Banana',
      'Red',
      'Blue',
      'Bag',
      'Shoe',
      'Ball',
      'House',
      'Door',
      'Milk',
      'Water',
      'Hat',
    ],
  },
  {
    id: 'fa-perilaku-baik',
    fase: 'fase-a',
    subject: 'Pendidikan Pancasila',
    title: 'Sikap Baik di Sekolah',
    prompt: 'Tepuk SIKAP BAIK dan Tertib di Sekolah!',
    ruleHint:
      'Sikap baik di sekolah mencerminkan ketaatan pada aturan serta rasa hormat kepada guru dan teman. Diskusikan bersama murid mengapa tertib membuat kelas terasa nyaman.',
    visualDefault: 'balloon',
    targets: [
      'Jujur',
      'Sopan',
      'Antre Rapi',
      'Ucap Salam',
      'Hormat Guru',
      'Bantu Teman',
      'Rajin Piket',
      'Berdoa Pagi',
      'Mau Berbagi',
      'Ucap Maaf',
      'Terima Kasih',
      'Simak Guru',
      'Datang Tepat',
      'Hidup Rukun',
      'Jaga Bersih',
      'Buang di Tong',
    ],
    decoys: [
      'Menyontek',
      'Berbohong',
      'Mengejek',
      'Memukul',
      'Berebut',
      'Terlambat',
      'Coret Meja',
      'Sombong',
      'Curang',
      'Dorong Teman',
      'Malas Piket',
      'Rusak Buku',
      'Teriak Kasar',
      'Tidak Antre',
      'Lawan Guru',
      'Sampah di Lantai',
    ],
  },
  {
    id: 'fa-hak-murid',
    fase: 'fase-a',
    subject: 'Pendidikan Pancasila',
    title: 'Hak Murid di Sekolah',
    prompt: 'Tepuk HAK MURID yang Diperoleh di Sekolah!',
    ruleHint:
      'Hak adalah sesuatu yang pantas diterima murid di sekolah, seperti memperoleh ilmu, bimbingan guru, dan rasa aman. Bedakan dengan kewajiban yaitu tugas yang harus dilaksanakan murid setiap hari.',
    visualDefault: 'balloon',
    targets: [
      'Dapat Ilmu',
      'Bertanya Guru',
      'Pakai Perpus',
      'Kelas Bersih',
      'Dapat Nilai',
      'Istirahat',
      'Bimbingan Guru',
      'Rasa Aman',
      'Dapat Pujian',
      'Punya Teman',
      'Ikut Ekskul',
      'Pakai UKS',
      'Dapat Rapor',
      'Didengar Guru',
      'Main di Lapang',
      'Dapat Buku',
    ],
    decoys: [
      'Piket Kelas',
      'Kerjakan PR',
      'Pakai Seragam',
      'Datang Tepat',
      'Ikut Upacara',
      'Patuh Aturan',
      'Hormat Guru',
      'Jaga Kebersihan',
      'Antre Rapi',
      'Simak Pelajaran',
      'Rawat Meja',
      'Bawa Alat Tulis',
      'Buang Sampah',
      'Izin Bila Sakit',
      'Belajar Rajin',
      'Tertib Berbaris',
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE B: KELAS 3–4 SD (Visual Default: Meteor Angkasa) — 8 Paket
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fb-kelipatan-6',
    fase: 'fase-b',
    subject: 'Matematika',
    title: 'Kelipatan 6',
    prompt: 'Tepuk Bilangan KELIPATAN 6!',
    ruleHint:
      'Bilangan kelipatan 6 diperoleh dari perkalian 6 dengan bilangan asli (6, 12, 18, 24, dst.) dan selalu habis dibagi 2 serta 3 sekaligus. Ajak murid memeriksa hasil baginya dengan 6.',
    visualDefault: 'meteor',
    procedural: true,
    targets: ['6', '12', '18', '24', '30', '36', '42', '48', '54', '60', '66', '72', '78', '84', '90', '96'],
    decoys: ['8', '9', '14', '15', '16', '20', '21', '25', '27', '28', '32', '35', '40', '45', '49', '56'],
  },
  {
    id: 'fb-herbivora',
    fase: 'fase-b',
    subject: 'IPAS',
    title: 'Hewan Herbivora',
    prompt: 'Tepuk Hewan HERBIVORA (Pemakan Tumbuhan)!',
    ruleHint:
      'Herbivora adalah hewan yang hanya memakan tumbuhan seperti rumput, daun, atau buah. Bedakan dengan karnivora (pemakan daging) dan omnivora (pemakan tumbuhan serta daging) agar murid tidak tertukar.',
    visualDefault: 'meteor',
    targets: [
      'Sapi',
      'Kambing',
      'Kerbau',
      'Kuda',
      'Kelinci',
      'Gajah',
      'Jerapah',
      'Rusa',
      'Domba',
      'Zebra',
      'Kijang',
      'Unta',
      'Koala',
      'Kanguru',
      'Badak',
      'Banteng',
    ],
    decoys: [
      'Harimau',
      'Singa',
      'Elang',
      'Buaya',
      'Hiu',
      'Komodo',
      'Serigala',
      'Ular Kobra',
      'Macan Tutul',
      'Kucing',
      'Anjing',
      'Beruang',
      'Ayam',
      'Tikus',
      'Lumba-lumba',
      'Burung Hantu',
    ],
  },
  {
    id: 'fb-ovipar-vivipar',
    fase: 'fase-b',
    subject: 'IPAS',
    title: 'Hewan Ovipar (Telur)',
    prompt: 'Tepuk Hewan OVIPAR (Berkembang Biak Bertelur)!',
    ruleHint:
      'Hewan ovipar berkembang biak dengan bertelur dan umumnya tidak memiliki daun telinga, seperti ayam, bebek, penyu, dan penguin. Ingatkan murid bahwa paus, lumba-lumba, dan kelelawar termasuk vivipar (melahirkan).',
    visualDefault: 'meteor',
    targets: [
      'Ayam',
      'Bebek',
      'Angsa',
      'Katak',
      'Ikan Mas',
      'Ikan Lele',
      'Kupu-kupu',
      'Semut',
      'Cicak',
      'Kura-kura',
      'Penyu',
      'Merpati',
      'Elang',
      'Buaya',
      'Burung Unta',
      'Penguin',
    ],
    decoys: [
      'Sapi',
      'Kambing',
      'Kucing',
      'Anjing',
      'Kelinci',
      'Gajah',
      'Kuda',
      'Kerbau',
      'Harimau',
      'Singa',
      'Monyet',
      'Jerapah',
      'Kanguru',
      'Paus',
      'Lumba-lumba',
      'Kelelawar',
    ],
  },
  {
    id: 'fb-wujud-cair',
    fase: 'fase-b',
    subject: 'IPAS',
    title: 'Benda Wujud Cair',
    prompt: 'Tepuk Benda BERWUJUD CAIR!',
    ruleHint:
      'Benda cair memiliki volume tetap tetapi bentuknya selalu mengikuti wadah dan mengalir ke tempat lebih rendah. Minta murid membedakannya dari benda padat yang bentuknya tetap serta gas yang memenuhi ruang.',
    visualDefault: 'meteor',
    targets: [
      'Air Putih',
      'Minyak Goreng',
      'Susu Cair',
      'Kecap',
      'Sirup',
      'Madu',
      'Cuka',
      'Bensin',
      'Solar',
      'Air Teh',
      'Air Kopi',
      'Jus Jeruk',
      'Air Kelapa',
      'Sabun Cair',
      'Tinta',
      'Air Hujan',
    ],
    decoys: [
      'Batu Kali',
      'Balok Kayu',
      'Besi',
      'Gelas Kaca',
      'Es Batu',
      'Pasir',
      'Garam Dapur',
      'Kapur Tulis',
      'Oksigen',
      'Asap',
      'Uap Air',
      'Angin',
      'Gas Elpiji',
      'Kertas',
      'Plastik',
      'Karet',
    ],
  },
  {
    id: 'fb-kata-kerja',
    fase: 'fase-b',
    subject: 'Bahasa Indonesia',
    title: 'Kata Kerja (Verba)',
    prompt: 'Tepuk KATA KERJA (Menyatakan Tindakan)!',
    ruleHint:
      'Kata kerja (verba) menyatakan tindakan, kegiatan, atau proses yang dilakukan subjek, sering berimbuhan me- atau ber-. Ajak murid memperagakan gerakan kata tersebut untuk membedakannya dari kata benda dan sifat.',
    visualDefault: 'meteor',
    targets: [
      'Membaca',
      'Menulis',
      'Berlari',
      'Melompat',
      'Memasak',
      'Menyapu',
      'Berenang',
      'Menanam',
      'Menggambar',
      'Menyanyi',
      'Berjalan',
      'Mencuci',
      'Menolong',
      'Memotong',
      'Belajar',
      'Menghitung',
    ],
    decoys: [
      'Meja',
      'Pensil',
      'Sepeda',
      'Rumah',
      'Pohon',
      'Bunga',
      'Gunung',
      'Lautan',
      'Tinggi',
      'Cepat',
      'Indah',
      'Bersih',
      'Dingin',
      'Manis',
      'Besar',
      'Pintar',
    ],
  },
  {
    id: 'fb-sinonim-antonim',
    fase: 'fase-b',
    subject: 'Bahasa Indonesia',
    title: 'Pasangan Sinonim',
    prompt: 'Tepuk Pasangan SINONIM (Persamaan Makna)!',
    ruleHint:
      'Sinonim adalah dua kata yang memiliki makna sama atau sangat dekat, seperti Pintar • Pandai dan Surya • Matahari. Ajak murid membedakannya dari antonim yang berlawanan arti seperti Besar • Kecil.',
    visualDefault: 'meteor',
    targets: [
      'Pintar • Pandai',
      'Indah • Elok',
      'Senang • Bahagia',
      'Teman • Sahabat',
      'Hemat • Irit',
      'Cepat • Gesit',
      'Lelah • Letih',
      'Kecil • Mungil',
      'Lihat • Pandang',
      'Asli • Murni',
      'Berani • Tangguh',
      'Besar • Raya',
      'Haus • Dahaga',
      'Surya • Matahari',
      'Flora • Tumbuhan',
      'Fauna • Hewan',
    ],
    decoys: [
      'Besar • Kecil',
      'Tinggi • Rendah',
      'Panas • Dingin',
      'Siang • Malam',
      'Rajin • Malas',
      'Cepat • Lambat',
      'Terang • Gelap',
      'Panjang • Pendek',
      'Kaya • Miskin',
      'Baru • Lama',
      'Jauh • Dekat',
      'Berat • Ringan',
      'Keras • Lunak',
      'Maju • Mundur',
      'Naik • Turun',
      'Asli • Palsu',
    ],
  },
  {
    id: 'fb-english-verbs',
    fase: 'fase-b',
    subject: 'Bahasa Inggris',
    title: 'English: Action Verbs',
    prompt: 'Tap the ACTION VERBS (Kata Kerja Inggris)!',
    ruleHint:
      'Action verbs adalah kata kerja bahasa Inggris yang menyatakan kegiatan nyata seperti Eat, Read, Swim, dan Climb. Ajak murid membedakannya dari kata benda (Table, School) dan kata sifat (Tall, Happy).',
    visualDefault: 'meteor',
    targets: [
      'Eat',
      'Read',
      'Write',
      'Swim',
      'Sing',
      'Draw',
      'Listen',
      'Speak',
      'Study',
      'Sweep',
      'Wash',
      'Climb',
      'Carry',
      'Learn',
      'Throw',
      'Jump',
    ],
    decoys: [
      'Table',
      'Pencil',
      'Window',
      'School',
      'Teacher',
      'Garden',
      'Kitchen',
      'Pillow',
      'Happy',
      'Tall',
      'Small',
      'Green',
      'Yellow',
      'Heavy',
      'Soft',
      'Cold',
    ],
  },
  {
    id: 'fb-sila-persatuan',
    fase: 'fase-b',
    subject: 'Pendidikan Pancasila',
    title: 'Sikap Persatuan (Sila 3)',
    prompt: 'Tepuk Sikap PERSATUAN INDONESIA (Sila Ke-3)!',
    ruleHint:
      'Sila ketiga Pancasila berbunyi Persatuan Indonesia yang diwujudkan lewat gotong royong, cinta tanah air, dan rukun dalam keberagaman. Ajak murid memberi contoh sikap menjaga persatuan di kelas.',
    visualDefault: 'meteor',
    targets: [
      'Gotong Royong',
      'Kerja Bakti',
      'Cinta Budaya',
      'Ikut Upacara',
      'Bela Negara',
      'Produk Lokal',
      'Rukun Berbeda',
      'Jaga Persatuan',
      'Hormati Adat',
      'Bahasa Persatuan',
      'Cinta Tanah Air',
      'Piket Bersama',
      'Teman Semua Suku',
      'Bantu Warga',
      'Tari Nusantara',
      'Lagu Daerah',
    ],
    decoys: [
      'Pilih-pilih Teman',
      'Ejek Suku Lain',
      'Tawuran',
      'Adu Domba',
      'Egois',
      'Membeda-bedakan',
      'Hina Budaya',
      'Buat Keributan',
      'Saling Bermusuhan',
      'Malas Kerja Bakti',
      'Hina Bendera',
      'Merusak Fasilitas',
      'Menang Sendiri',
      'Tolak Kerja Sama',
      'Mengucilkan Teman',
      'Pecah Belah',
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // FASE C: KELAS 5–6 SD (Visual Default: Meteor Angkasa) — 8 Paket
  // ══════════════════════════════════════════════════════════════════════════
  {
    id: 'fc-bilangan-prima',
    fase: 'fase-c',
    subject: 'Matematika',
    title: 'Bilangan Prima',
    prompt: 'Tepuk BILANGAN PRIMA (Tepat 2 Faktor)!',
    ruleHint:
      'Bilangan prima adalah bilangan asli lebih dari 1 yang hanya habis dibagi 1 dan dirinya sendiri. Ingatkan murid bahwa angka 1 bukan bilangan prima karena hanya memiliki satu faktor, sedangkan 2 adalah satu-satunya bilangan prima genap.',
    visualDefault: 'meteor',
    procedural: true,
    targets: ['2', '3', '5', '7', '11', '13', '17', '19', '23', '29', '31', '37', '41', '43', '47', '53'],
    decoys: ['1', '4', '9', '15', '21', '25', '27', '33', '35', '39', '49', '51', '57', '63', '77', '91'],
  },
  {
    id: 'fc-pecahan-setengah',
    fase: 'fase-c',
    subject: 'Matematika',
    title: 'Pecahan Senilai 1/2',
    prompt: 'Tepuk Pecahan yang SENILAI dengan 1/2!',
    ruleHint:
      'Pecahan senilai dengan 1/2 selalu memiliki penyebut tepat dua kali lipat dari pembilangnya, seperti 3/6 atau 5/10. Ajak murid menyederhanakan pembilang dan penyebut menggunakan FPB.',
    visualDefault: 'meteor',
    procedural: true,
    targets: [
      '1/2',
      '2/4',
      '3/6',
      '4/8',
      '5/10',
      '6/12',
      '7/14',
      '8/16',
      '9/18',
      '10/20',
      '11/22',
      '12/24',
      '15/30',
      '20/40',
      '25/50',
      '50/100',
    ],
    decoys: [
      '1/3',
      '2/3',
      '2/5',
      '3/5',
      '3/8',
      '4/6',
      '5/8',
      '5/12',
      '6/10',
      '7/12',
      '8/14',
      '9/16',
      '10/18',
      '12/20',
      '15/25',
      '30/50',
    ],
  },
  {
    id: 'fc-konduktor-panas',
    fase: 'fase-c',
    subject: 'IPAS',
    title: 'Konduktor Panas',
    prompt: 'Tepuk KONDUKTOR PANAS (Penghantar Panas Baik)!',
    ruleHint:
      'Konduktor panas adalah bahan yang menghantarkan kalor dengan baik, umumnya terbuat dari logam seperti besi, tembaga, dan aluminium. Ajak murid membedakannya dari isolator (kayu, plastik, karet, kain) yang menghambat panas.',
    visualDefault: 'meteor',
    targets: [
      'Besi',
      'Baja',
      'Tembaga',
      'Aluminium',
      'Emas',
      'Perak',
      'Timah',
      'Seng',
      'Nikel',
      'Kuningan',
      'Perunggu',
      'Krom',
      'Panci Logam',
      'Wajan Besi',
      'Sendok Baja',
      'Kawat Tembaga',
    ],
    decoys: [
      'Kayu',
      'Plastik',
      'Karet',
      'Kain Wol',
      'Kapas',
      'Gabus',
      'Kertas',
      'Kardus',
      'Ebonit',
      'Bambu',
      'Spons',
      'Busa',
      'Kulit',
      'Serat Rami',
      'Sarung Kain',
      'Gagang Kayu',
    ],
  },
  {
    id: 'fc-benda-magnetis',
    fase: 'fase-c',
    subject: 'IPAS',
    title: 'Benda Magnetis',
    prompt: 'Tepuk BENDA MAGNETIS (Ditarik Kuat oleh Magnet)!',
    ruleHint:
      'Benda magnetis (feromagnetik) ditarik kuat oleh magnet karena mengandung besi, baja, nikel, atau kobalt. Ingatkan murid bahwa tidak semua logam magnetis: aluminium, tembaga, emas, dan perak termasuk nonmagnetis.',
    visualDefault: 'meteor',
    targets: [
      'Paku Besi',
      'Jarum Jahit',
      'Klip Kertas',
      'Peniti Baja',
      'Gunting Baja',
      'Obeng Besi',
      'Baut Baja',
      'Palu Besi',
      'Rantai Besi',
      'Kawat Besi',
      'Serbuk Besi',
      'Sendok Baja',
      'Pisau Baja',
      'Kaleng Besi',
      'Logam Nikel',
      'Logam Kobalt',
    ],
    decoys: [
      'Penggaris Kayu',
      'Penghapus Karet',
      'Kertas HVS',
      'Botol Plastik',
      'Gelas Kaca',
      'Pensil Kayu',
      'Kain Katun',
      'Batu Kerikil',
      'Kapur Tulis',
      'Sendok Plastik',
      'Tali Rami',
      'Aluminium',
      'Kawat Tembaga',
      'Cincin Emas',
      'Gelang Perak',
      'Koin Kuningan',
    ],
  },
  {
    id: 'fc-kata-baku',
    fase: 'fase-c',
    subject: 'Bahasa Indonesia',
    title: 'Kata Baku (KBBI)',
    prompt: 'Tepuk KATA BAKU Sesuai Ejaan KBBI!',
    ruleHint:
      'Kata baku ditulis sesuai kaidah EYD V dan KBBI, seperti Apotek, Antre, Praktik, Nasihat, dan Risiko. Ajak murid membandingkan ejaan baku dengan bentuk tidak baku yang sering diucapkan sehari-hari.',
    visualDefault: 'meteor',
    targets: [
      'Apotek',
      'Aktif',
      'Antre',
      'Atlet',
      'Praktik',
      'Nasihat',
      'Ijazah',
      'Jadwal',
      'Kualitas',
      'Sistem',
      'Teknik',
      'Risiko',
      'Objek',
      'Subjek',
      'Zaman',
      'Kreatif',
    ],
    decoys: [
      'Apotik',
      'Aktip',
      'Antri',
      'Atlit',
      'Praktek',
      'Nasehat',
      'Ijasah',
      'Jadual',
      'Kwalitas',
      'Sistim',
      'Tehnik',
      'Resiko',
      'Obyek',
      'Subyek',
      'Jaman',
      'Kreatip',
    ],
  },
  {
    id: 'fc-kata-serapan-baku',
    fase: 'fase-c',
    subject: 'Bahasa Indonesia',
    title: 'Kata Serapan Baku',
    prompt: 'Tepuk KATA SERAPAN BAKU Sesuai EYD V & KBBI!',
    ruleHint:
      'Kata serapan baku telah disesuaikan dengan kaidah ejaan bahasa Indonesia (EYD V), seperti Analisis, Diagnosis, Februari, dan Aksesori. Ajak murid mencermati akhiran dan konsonan serapan yang sering keliru.',
    visualDefault: 'meteor',
    targets: [
      'Februari',
      'November',
      'Fotokopi',
      'Museum',
      'Baterai',
      'Efektif',
      'Teknologi',
      'Karier',
      'Kompleks',
      'Atmosfer',
      'Frekuensi',
      'Analisis',
      'Diagnosis',
      'Hipotesis',
      'Aksesori',
      'Objektif',
    ],
    decoys: [
      'Pebruari',
      'Nopember',
      'Foto Copy',
      'Musium',
      'Batere',
      'Efektip',
      'Tehnologi',
      'Karir',
      'Komplek',
      'Atmosfir',
      'Frekwensi',
      'Analisa',
      'Diagnosa',
      'Hipotesa',
      'Aksesoris',
      'Obyektif',
    ],
  },
  {
    id: 'fc-english-past-tense',
    fase: 'fase-c',
    subject: 'Bahasa Inggris',
    title: 'English: Past Tense',
    prompt: 'Tap PAST TENSE Verbs (Kata Kerja Lampau V2)!',
    ruleHint:
      'Simple Past Tense memakai kata kerja bentuk kedua (V2), baik beraturan berakhiran -ed (Played, Visited) maupun tidak beraturan (Went, Ate, Wrote). Ajak murid menyebutkan bentuk V1 dari setiap kata yang ditepuk.',
    visualDefault: 'meteor',
    targets: [
      'Went',
      'Ate',
      'Saw',
      'Wrote',
      'Drank',
      'Slept',
      'Bought',
      'Took',
      'Made',
      'Gave',
      'Played',
      'Visited',
      'Studied',
      'Watched',
      'Cooked',
      'Walked',
    ],
    decoys: [
      'Go',
      'Eat',
      'See',
      'Write',
      'Drink',
      'Sleep',
      'Buy',
      'Take',
      'Make',
      'Give',
      'Playing',
      'Visiting',
      'Studying',
      'Watching',
      'Cooking',
      'Walking',
    ],
  },
  {
    id: 'fc-warisan-budaya',
    fase: 'fase-c',
    subject: 'Pendidikan Pancasila',
    title: 'Budaya Asli Nusantara',
    prompt: 'Tepuk WARISAN BUDAYA Asli Nusantara!',
    ruleHint:
      'Keragaman budaya Nusantara mulai dari batik, angklung, rumah adat, hingga tarian daerah merupakan kekayaan bangsa dalam semboyan Bhinneka Tunggal Ika. Ajak murid menyebutkan daerah asal budaya yang ditepuk.',
    visualDefault: 'meteor',
    targets: [
      'Batik',
      'Wayang Kulit',
      'Angklung',
      'Gamelan',
      'Tari Saman',
      'Tari Kecak',
      'Tari Piring',
      'Rumah Gadang',
      'Rumah Joglo',
      'Rumah Honai',
      'Kapal Pinisi',
      'Keris',
      'Sasando',
      'Kolintang',
      'Reog Ponorogo',
      'Songket',
    ],
    decoys: [
      'Kimono',
      'Origami',
      'Hanbok',
      'Taekwondo',
      'Kabuki',
      'Flamenco',
      'Tango',
      'Balet',
      'Piramida',
      'Menara Eiffel',
      'Colosseum',
      'Sombrero',
      'Matryoshka',
      'Bagpipe',
      'Sushi',
      'Pizza',
    ],
  },
];

// ── Internal Procedural Math Helpers ─────────────────────────────────────────

const PRIMES_EASY = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31];
const NON_PRIMES_EASY = [1, 4, 6, 8, 9, 10, 12, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 28, 30, 32, 34, 36];

const PRIMES_UNDER_100 = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97,
];

const PRIMES_HOTS = [
  17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97,
];

const NON_PRIMES_UNDER_100 = [
  1, 4, 6, 8, 9, 10, 12, 14, 15, 16, 18, 20, 21, 22, 24, 25, 26, 27, 28, 30, 32, 33, 34, 35, 36, 38,
  39, 40, 42, 44, 45, 46, 48, 49, 50, 51, 52, 54, 55, 56, 57, 58, 60, 62, 63, 64, 65, 66, 68, 69,
  70, 72, 74, 75, 76, 77, 78, 80, 81, 82, 84, 85, 86, 87, 88, 90, 91, 92, 93, 94, 95, 96, 98, 99,
];

// Komposit ganjil pengecoh HOTS (mis. 51 = 3x17, 57 = 3x19, 87 = 3x29, 91 = 7x13)
const NON_PRIMES_HOTS = [
  1, 9, 15, 21, 25, 27, 33, 35, 39, 45, 49, 51, 55, 57, 63, 65, 69, 75, 77, 81, 85, 87, 91, 93, 95, 99,
];

const OPS_20_HOTS_TARGETS = [
  '4 × 5',
  '5 × 4',
  '2 × 10',
  '10 × 2',
  '40 ÷ 2',
  '60 ÷ 3',
  '80 ÷ 4',
  '100 ÷ 5',
];

const OPS_20_HOTS_DECOYS = [
  '3 × 7',
  '4 × 6',
  '3 × 6',
  '2 × 9',
  '36 ÷ 2',
  '54 ÷ 3',
  '72 ÷ 4',
  '90 ÷ 5',
];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function normalizeDifficulty(difficulty) {
  const key = String(difficulty || 'sedang').trim().toLowerCase();
  return VALID_DIFFICULTIES.has(key) ? key : 'sedang';
}

function compactSpaces(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function slugifyPackId(text) {
  const cleaned = compactSpaces(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return cleaned || 'paket-ai';
}

const PROCEDURAL_GENERATORS = {
  'fa-bilangan-genap'(wantTarget, difficulty) {
    if (difficulty === 'mudah') {
      return wantTarget ? String(randInt(1, 10) * 2) : String(randInt(1, 10) * 2 - 1);
    }
    if (difficulty === 'hots') {
      return wantTarget ? String(randInt(10, 50) * 2) : String(randInt(11, 50) * 2 - 1);
    }
    return wantTarget ? String(randInt(1, 25) * 2) : String(randInt(1, 25) * 2 - 1);
  },

  'fa-penjumlahan-10'(wantTarget, difficulty) {
    if (wantTarget) {
      if (difficulty === 'mudah') {
        const a = randInt(1, 9);
        return `${a} + ${10 - a}`;
      }
      const threeTermChance = difficulty === 'hots' ? 0.55 : 0.25;
      if (Math.random() < threeTermChance) {
        const a = randInt(1, 7);
        const b = randInt(1, 8 - a);
        const c = 10 - a - b;
        return `${a} + ${b} + ${c}`;
      }
      const a = randInt(0, 10);
      return `${a} + ${10 - a}`;
    }

    if (difficulty === 'hots') {
      // Pengecoh tipis: jumlah 9 atau 11 (termasuk 3 suku)
      const targetSum = Math.random() < 0.5 ? 9 : 11;
      if (Math.random() < 0.45) {
        const a = randInt(1, 5);
        const b = randInt(1, Math.max(1, targetSum - a - 1));
        const c = targetSum - a - b;
        if (c >= 1) return `${a} + ${b} + ${c}`;
      }
      const a = randInt(1, targetSum - 1);
      return `${a} + ${targetSum - a}`;
    }

    const a = randInt(1, 9);
    let b = randInt(1, 9);
    if (a + b === 10) {
      b = b === 9 ? 8 : b + 1;
    }
    return `${a} + ${b}`;
  },

  'fa-operasi-hasil-20'(wantTarget, difficulty) {
    if (wantTarget) {
      if (difficulty === 'mudah') {
        const a = randInt(1, 19);
        return `${a} + ${20 - a}`;
      }
      if (difficulty === 'hots') {
        const roll = Math.random();
        if (roll < 0.34) {
          return pickRandom(OPS_20_HOTS_TARGETS);
        }
        if (roll < 0.68) {
          const a = randInt(2, 12);
          const b = randInt(2, 18 - a);
          const c = 20 - a - b;
          return `${a} + ${b} + ${c}`;
        }
        const start = randInt(26, 50);
        return `${start} - ${start - 20}`;
      }
      if (Math.random() < 0.5) {
        const a = randInt(1, 19);
        return `${a} + ${20 - a}`;
      }
      const start = randInt(21, 35);
      return `${start} - ${start - 20}`;
    }

    if (difficulty === 'mudah') {
      const a = randInt(4, 15);
      let b = randInt(3, 12);
      if (a + b === 20) b += 1;
      return `${a} + ${b}`;
    }
    if (difficulty === 'hots') {
      const roll = Math.random();
      if (roll < 0.36) {
        return pickRandom(OPS_20_HOTS_DECOYS);
      }
      const nearSum = pickRandom([18, 19, 21, 22]);
      if (roll < 0.68) {
        const a = randInt(2, 10);
        const b = randInt(2, Math.max(2, nearSum - a - 2));
        const c = nearSum - a - b;
        if (c >= 1) return `${a} + ${b} + ${c}`;
      }
      const start = randInt(26, 50);
      const sub = start - nearSum;
      return `${start} - ${sub}`;
    }

    const nearSum = pickRandom([17, 18, 19, 21, 22, 23]);
    if (Math.random() < 0.5) {
      const a = randInt(4, nearSum - 3);
      return `${a} + ${nearSum - a}`;
    }
    const start = randInt(24, 38);
    return `${start} - ${start - nearSum}`;
  },

  'fb-kelipatan-6'(wantTarget, difficulty) {
    if (difficulty === 'mudah') {
      if (wantTarget) return String(randInt(1, 10) * 6);
      const base = randInt(1, 9) * 6;
      return String(base + pickRandom([2, 3, 4]));
    }
    if (difficulty === 'hots') {
      if (wantTarget) return String(randInt(8, 25) * 6);
      const base = randInt(8, 24) * 6;
      const offset = pickRandom([-2, -1, 1, 2]);
      return String(base + offset);
    }
    if (wantTarget) {
      return String(randInt(1, 16) * 6);
    }
    const base = randInt(1, 15) * 6;
    const offset = pickRandom([1, 2, 3, 4, 5]);
    return String(base + offset);
  },

  'fc-bilangan-prima'(wantTarget, difficulty) {
    if (difficulty === 'mudah') {
      return String(pickRandom(wantTarget ? PRIMES_EASY : NON_PRIMES_EASY));
    }
    if (difficulty === 'hots') {
      return String(pickRandom(wantTarget ? PRIMES_HOTS : NON_PRIMES_HOTS));
    }
    return String(pickRandom(wantTarget ? PRIMES_UNDER_100 : NON_PRIMES_UNDER_100));
  },

  'fc-pecahan-setengah'(wantTarget, difficulty) {
    if (difficulty === 'mudah') {
      if (wantTarget) {
        const k = randInt(1, 8);
        return `${k}/${k * 2}`;
      }
      const den = randInt(3, 12);
      let num = randInt(1, den - 1);
      if (num * 2 === den) num = num === 1 ? 2 : num - 1;
      return `${num}/${den}`;
    }

    if (difficulty === 'hots') {
      if (wantTarget) {
        const k = Math.random() < 0.15 ? pickRandom([25, 35, 45, 50]) : randInt(7, 36);
        return `${k}/${k * 2}`;
      }
      // Pengecoh HOTS mendekati 1/2 (seperti 13/25, 15/32, 19/37, 24/50)
      const den = randInt(11, 56);
      let num = den % 2 === 1 ? Math.floor(den / 2) : (den / 2) + pickRandom([-1, 1]);
      if (num < 1) num = 1;
      if (num >= den) num = den - 1;
      if (num * 2 === den) num = Math.max(1, num - 1);
      return `${num}/${den}`;
    }

    if (wantTarget) {
      const k = Math.random() < 0.1 ? 50 : randInt(1, 25);
      return `${k}/${k * 2}`;
    }
    const den = randInt(3, 24);
    let num = randInt(1, den - 1);
    if (num * 2 === den) {
      num = num === 1 ? 2 : num - 1;
    }
    return `${num}/${den}`;
  },
};

function pickByDifficulty(pool, difficulty) {
  if (!Array.isArray(pool) || pool.length === 0) return '';
  if (pool.length <= 4 || difficulty === 'sedang') {
    return pickRandom(pool);
  }
  const splitIdx = Math.max(2, Math.floor(pool.length * 0.5));
  if (difficulty === 'mudah') {
    const easySlice = pool.slice(0, Math.min(pool.length, Math.ceil(pool.length * 0.65)));
    return Math.random() < 0.8 ? pickRandom(easySlice) : pickRandom(pool);
  }
  // HOTS: prioritaskan separuh atas (butir lebih menantang) sambil tetap menjaga variasi
  const hotsSlice = pool.slice(splitIdx);
  return Math.random() < 0.75 ? pickRandom(hotsSlice) : pickRandom(pool);
}

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Mengembalikan daftar paket kategori berdasarkan fase ('fase-a' | 'fase-b' | 'fase-c' | 'all').
 */
export function getMeteorPacksByFase(fase = 'all') {
  if (!fase || fase === 'all') {
    return [...METEOR_CATEGORY_BANK];
  }
  return METEOR_CATEGORY_BANK.filter((pack) => pack.fase === fase);
}

/**
 * Mengembalikan paket kategori berdasarkan packId, atau paket pertama sebagai fallback.
 */
export function getMeteorPack(packId) {
  if (!packId) return METEOR_CATEGORY_BANK[0];
  return METEOR_CATEGORY_BANK.find((pack) => pack.id === packId) || METEOR_CATEGORY_BANK[0];
}

/**
 * Memvalidasi & menormalisasi paket kategori buatan AI (atau tersimpan di localStorage).
 * Mengembalikan objek paket valid atau null jika tidak memenuhi syarat minimal
 * (>= 12 target unik & >= 12 pengecoh unik, <= 20 karakter, nol tumpang tindih).
 */
export function normalizeMeteorPack(rawPack, fallbackMeta = {}) {
  if (!rawPack || typeof rawPack !== 'object') return null;

  const rawTargets = Array.isArray(rawPack.targets) ? rawPack.targets : null;
  const rawDecoys = Array.isArray(rawPack.decoys) ? rawPack.decoys : null;
  if (!rawTargets || !rawDecoys) return null;

  const targets = [];
  const targetLower = new Set();
  for (const item of rawTargets) {
    const label = compactSpaces(item);
    if (!label || label.length > 20) continue;
    const norm = label.toLowerCase();
    if (targetLower.has(norm)) continue;
    targetLower.add(norm);
    targets.push(label);
    if (targets.length >= 24) break;
  }

  const decoys = [];
  const decoyLower = new Set();
  for (const item of rawDecoys) {
    const label = compactSpaces(item);
    if (!label || label.length > 20) continue;
    const norm = label.toLowerCase();
    if (targetLower.has(norm) || decoyLower.has(norm)) continue;
    decoyLower.add(norm);
    decoys.push(label);
    if (decoys.length >= 24) break;
  }

  if (targets.length < 12 || decoys.length < 12) return null;

  const meta = fallbackMeta && typeof fallbackMeta === 'object' ? fallbackMeta : {};
  const candidateFase = (compactSpaces(rawPack.fase) || compactSpaces(meta.fase)).toLowerCase();
  const fase = VALID_FASES.has(candidateFase) ? candidateFase : 'fase-b';

  const rawVisual = (compactSpaces(rawPack.visualDefault) || compactSpaces(meta.visualDefault)).toLowerCase();
  const visualDefault = VALID_VISUALS.has(rawVisual)
    ? rawVisual
    : (fase === 'fase-a' ? 'balloon' : 'meteor');

  const subject = compactSpaces(rawPack.subject) || compactSpaces(meta.subject) || compactSpaces(meta.mataPelajaran) || 'IPAS';
  const rawTitle = compactSpaces(rawPack.title) || compactSpaces(meta.title) || compactSpaces(meta.topik) || 'Paket Kategori AI';
  const title = rawTitle.length <= 42 ? rawTitle : `${rawTitle.slice(0, 41).trimEnd()}…`;
  const prompt = compactSpaces(rawPack.prompt) || `Tepuk Kategori ${title}!`;
  const ruleHint =
    compactSpaces(rawPack.ruleHint) ||
    `Ajak murid mengamati ciri utama "${title}" dan membandingkannya dengan contoh pengecoh bersama kelas.`;

  const existingId = compactSpaces(rawPack.id) || compactSpaces(meta.id);
  const id = existingId || `ai-meteor-${slugifyPackId(title)}-${Date.now().toString(36)}`;

  return {
    id,
    fase,
    subject,
    title,
    prompt,
    ruleHint,
    visualDefault,
    targets,
    decoys,
    procedural: false,
    isAI: true,
  };
}

/**
 * Mengambil satu butir item target atau pengecoh dari paket.
 * Mendukung tingkat kesulitan ('mudah' | 'sedang' | 'hots') untuk paket prosedural & kurasi.
 */
export function sampleMeteorItem(pack, wantTarget, difficulty = 'sedang') {
  const resolvedPack =
    pack && typeof pack === 'object' ? pack : getMeteorPack(typeof pack === 'string' ? pack : undefined);
  const isTarget = wantTarget === undefined ? Math.random() < 0.55 : Boolean(wantTarget);
  const diff = normalizeDifficulty(difficulty);

  if (resolvedPack.procedural && typeof PROCEDURAL_GENERATORS[resolvedPack.id] === 'function') {
    return {
      label: PROCEDURAL_GENERATORS[resolvedPack.id](isTarget, diff),
      isTarget,
      packId: resolvedPack.id,
    };
  }

  const pool = isTarget ? resolvedPack.targets : resolvedPack.decoys;
  const label = pickByDifficulty(pool, diff);
  return {
    label,
    isTarget,
    packId: resolvedPack.id,
  };
}
