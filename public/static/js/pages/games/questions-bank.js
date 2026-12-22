/**
 * questions-bank.js — Bank Soal Terstruktur Berjenjang (Kurikulum Merdeka)
 * Mendukung Fase A (Kelas 1–2), Fase B (Kelas 3–4), dan Fase C (Kelas 5–6)
 * Masing-masing memiliki 3 Tingkat (Mudah, Sedang, Hebat) dengan 5 Paket Soal Mandiri.
 * Dilengkapi pembahasan guru (explanation), soal kontekstual HOTS, pengacakan Fisher-Yates,
 * dek anti-ulang (excludeKeys), serta 30 grid Cari Kata ramah jangkauan murid di IFP.
 */

export const TIERED_QUESTION_BANK = {
  // ══════════════════════════════════════════════════════════════════════════
  // FASE A: KELAS 1–2 SD (Konkret, Visual, Pengenalan Diri & Alam Sekitar)
  // ══════════════════════════════════════════════════════════════════════════
  'fase-a': {
    'mudah': [
      // Paket 1
      [
        { q: "Hewan yang bersuara 'meong' dan berkaki empat adalah...", a: "Kucing", opts: ["Kucing","Ayam","Kambing","Bebek"], mapel: "B. Indonesia", explanation: "Kucing adalah hewan peliharaan berkaki empat yang khas dengan suara mengeong." },
        { q: "Berapakah hasil dari 3 + 2?", a: "5", opts: ["4","5","6","7"], mapel: "Matematika", explanation: "Menghitung maju 2 langkah dari angka 3 menghasilkan angka 5." },
        { q: "Mata kita berguna untuk...", a: "Melihat", opts: ["Melihat","Mendengar","Mencium","Meraba"], mapel: "PJOK", explanation: "Mata adalah indra penglihatan untuk mengenali bentuk, warna, dan cahaya." },
        { q: "Benda yang kita pakai untuk menulis di buku adalah...", a: "Pensil", opts: ["Pensil","Penggaris","Penghapus","Tas"], mapel: "B. Indonesia", explanation: "Pensil digunakan untuk menulis atau menggambar di buku dan mudah dihapus." },
        { q: "Warna bendera negara Indonesia adalah...", a: "Merah dan Putih", opts: ["Merah dan Putih","Merah dan Biru","Kuning dan Hijau","Putih dan Hitam"], mapel: "Pancasila", explanation: "Bendera Sang Saka Merah Putih melambangkan keberanian (merah) dan kesucian (putih)." },
        { q: "Berapakah hasil dari 6 - 2?", a: "4", opts: ["3","4","5","6"], mapel: "Matematika", explanation: "Jika 6 benda diambil 2 benda, maka tersisa 4 benda." }
      ],
      // Paket 2
      [
        { q: "Buah berkulit kuning dan manis yang baik untuk kesehatan adalah...", a: "Pisang", opts: ["Pisang","Apel","Semangka","Jeruk"], mapel: "PJOK", explanation: "Pisang berkulit kuning saat matang dan kaya kalium serta energi bagi tubuh." },
        { q: "Berapakah hasil dari 4 + 4?", a: "8", opts: ["6","7","8","9"], mapel: "Matematika", explanation: "Penjumlahan dua bilangan kembar 4 ditambah 4 sama dengan 8." },
        { q: "Telinga berguna untuk...", a: "Mendengar", opts: ["Mendengar","Melihat","Mengecap","Berlari"], mapel: "B. Indonesia", explanation: "Telinga adalah indra pendengaran untuk menangkap suara dan bunyi di sekitar." },
        { q: "Berapakah hasil dari 10 - 5?", a: "5", opts: ["4","5","6","7"], mapel: "Matematika", explanation: "Sepuluh dikurangi separuhnya yaitu 5 menyisakan tepat 5." },
        { q: "Sebelum makan, kebiasaan sehat yang harus kita lakukan adalah...", a: "Cuci Tangan", opts: ["Cuci Tangan","Langsung Tidur","Menangis","Bermain Bola"], mapel: "PJOK", explanation: "Mencuci tangan pakai sabun membunuh kuman agar makanan aman masuk ke tubuh." },
        { q: "Hewan bersirip yang hidup di air dan pandai berenang adalah...", a: "Ikan", opts: ["Ikan","Burung","Kucing","Kelinci"], mapel: "B. Indonesia", explanation: "Ikan hidup di air, bergerak dengan sirip, dan bernapas menggunakan insang." }
      ],
      // Paket 3
      [
        { q: "Ibu dari ayah atau ibu kita sebut...", a: "Nenek", opts: ["Nenek","Kakek","Tante","Paman"], mapel: "B. Indonesia", explanation: "Dalam silsilah keluarga, orang tua perempuan dari ayah atau ibu dipanggil nenek." },
        { q: "Berapakah hasil dari 5 + 3?", a: "8", opts: ["7","8","9","10"], mapel: "Matematika", explanation: "Menghitung maju 3 angka setelah 5 adalah 6, 7, lalu 8." },
        { q: "Ruangan di rumah tempat memasak makanan adalah...", a: "Dapur", opts: ["Dapur","Kamar Mandi","Kamar Tidur","Garasi"], mapel: "B. Indonesia", explanation: "Dapur adalah ruang khusus di rumah untuk menyiapkan dan memasak makanan." },
        { q: "Berapakah hasil dari 7 - 3?", a: "4", opts: ["3","4","5","6"], mapel: "Matematika", explanation: "Menghitung mundur 3 langkah dari 7 adalah 6, 5, lalu berhenti di 4." },
        { q: "Simbol sila ke-1 Pancasila adalah...", a: "Bintang", opts: ["Bintang","Rantai","Pohon Beringin","Kepala Banteng"], mapel: "Pancasila", explanation: "Bintang emas melambangkan sila pertama: Ketuhanan Yang Maha Esa." },
        { q: "Hewan bertubuh besar yang memiliki belalai panjang adalah...", a: "Gajah", opts: ["Gajah","Jerapah","Kuda","Sapi"], mapel: "B. Indonesia", explanation: "Gajah memiliki belalai panjang untuk mengambil makanan dan menyemprotkan air." }
      ],
      // Paket 4
      [
        { q: "Bentuk permukaan uang koin logam adalah...", a: "Lingkaran", opts: ["Lingkaran","Segitiga","Kotak","Bintang"], mapel: "Matematika", explanation: "Uang koin berbentuk lingkaran karena sisinya melengkung penuh tanpa sudut." },
        { q: "Matahari terbit menerangi bumi pada waktu...", a: "Pagi Hari", opts: ["Pagi Hari","Siang Hari","Malam Hari","Sore Hari"], mapel: "B. Indonesia", explanation: "Terbitnya matahari di ufuk timur menandai dimulainya pagi hari." },
        { q: "Berapakah hasil dari 2 + 7?", a: "9", opts: ["8","9","10","11"], mapel: "Matematika", explanation: "Kita dapat menghitung dari bilangan terbesar 7 ditambah 2 sehingga menjadi 9." },
        { q: "Daun pohon yang segar umumnya berwarna...", a: "Hijau", opts: ["Hijau","Merah","Biru","Hitam"], mapel: "Seni", explanation: "Warna hijau pada daun berasal dari zat hijau daun alami." },
        { q: "Berapakah hasil dari 9 - 4?", a: "5", opts: ["4","5","6","7"], mapel: "Matematika", explanation: "Karena 5 + 4 = 9, maka hasil pengurangan 9 - 4 adalah 5." },
        { q: "Sikap sopan saat bertemu guru di gerbang sekolah adalah...", a: "Memberi Salam", opts: ["Memberi Salam","Lari Menghindar","Berteriak","Diam Saja"], mapel: "Pancasila", explanation: "Memberi salam dan tersenyum adalah wujud budaya santun menghormati guru." }
      ],
      // Paket 5
      [
        { q: "Bagian tubuh yang berguna untuk mencium bau wangi adalah...", a: "Hidung", opts: ["Hidung","Telinga","Lidah","Mata"], mapel: "B. Indonesia", explanation: "Hidung adalah indra penciuman untuk mengenali berbagai aroma." },
        { q: "Agar gigi bersih dan tidak berlubang, kita menyikatnya dengan...", a: "Sikat & Pasta Gigi", opts: ["Sikat & Pasta Gigi","Sabun Mandi","Sampo","Minyak Goreng"], mapel: "PJOK", explanation: "Sikat gigi dan pasta gigi membersihkan sisa makanan yang menyebabkan gigi berlubang." },
        { q: "Berapakah hasil dari 6 + 3?", a: "9", opts: ["7","8","9","10"], mapel: "Matematika", explanation: "Menghitung maju 3 langkah dari 6 menghasilkan 7, 8, dan 9." },
        { q: "Berapakah hasil dari 8 - 5?", a: "3", opts: ["2","3","4","5"], mapel: "Matematika", explanation: "Jika 8 dikurangi 5, selisih atau sisanya adalah 3." },
        { q: "Lidah di dalam mulut kita berguna untuk...", a: "Mengecap Rasa", opts: ["Mengecap Rasa","Melihat","Mendengar","Meraba"], mapel: "B. Indonesia", explanation: "Lidah adalah indra pengecap untuk merasakan manis, asin, asam, dan pahit." },
        { q: "Bungkus jajanan setelah makan harus dibuang ke...", a: "Tempat Sampah", opts: ["Tempat Sampah","Sungai","Halaman Kelas","Bawah Meja"], mapel: "Pancasila", explanation: "Membuang sampah di tempatnya menjaga kebersihan kelas dan lingkungan sekolah." }
      ]
    ],
    'sedang': [
      // Paket 1
      [
        { q: "Sinta punya 12 krayon, lalu diberi Kakak 6 krayon lagi. Total krayon Sinta?", a: "18", opts: ["16","17","18","19"], mapel: "Matematika", explanation: "Penjumlahan 12 + 6 dilakukan dengan menjumlahkan satuan 2 + 6 = 8, hasilnya 18." },
        { q: "Pagi hari Rani menghadap matahari terbit di halaman. Rani menghadap arah...", a: "Timur", opts: ["Timur","Barat","Utara","Selatan"], mapel: "B. Indonesia", explanation: "Matahari selalu terbit di sebelah timur setiap pagi dan terbenam di barat." },
        { q: "Di rak kelas ada 15 buku cerita. Sebanyak 7 buku dipinjam murid. Sisanya?", a: "8", opts: ["6","7","8","9"], mapel: "Matematika", explanation: "Sisa buku dihitung dengan pengurangan 15 - 7 = 8 buku." },
        { q: "Hewan ternak yang menghasilkan telur dan berkokok di pagi hari adalah...", a: "Ayam", opts: ["Ayam","Bebek","Kambing","Kelinci"], mapel: "B. Indonesia", explanation: "Ayam jantan berkokok setiap pagi, sedangkan ayam betina bertelur." },
        { q: "Lambang sila ke-2 Pancasila pada perisai Garuda adalah...", a: "Rantai Emas", opts: ["Rantai Emas","Bintang","Pohon Beringin","Kepala Banteng"], mapel: "Pancasila", explanation: "Rantai emas melambangkan hubungan sesama manusia yang saling membantu." },
        { q: "Saat bermain di lapangan, temanmu terpeleset dan jatuh. Sikap terbaikmu adalah...", a: "Menolongnya", opts: ["Menolongnya","Menertawakannya","Membiarkannya","Mengejeknya"], mapel: "Pancasila", explanation: "Menolong teman yang jatuh mencerminkan rasa peduli sesuai sila ke-2 Pancasila." }
      ],
      // Paket 2
      [
        { q: "Saat mencabut rumput di kebun sekolah, bagian yang ada di dalam tanah adalah...", a: "Akar", opts: ["Akar","Daun","Bunga","Buah"], mapel: "B. Indonesia", explanation: "Akar tumbuh di dalam tanah agar tumbuhan berdiri kokoh dan menyerap air." },
        { q: "Berapakah hasil dari 14 + 8?", a: "22", opts: ["20","21","22","23"], mapel: "Matematika", explanation: "Tambahkan 14 + 6 = 20, lalu tambah sisa 2 sehingga hasilnya 22." },
        { q: "Ibu membeli 20 jeruk lalu membagikan 8 jeruk kepada tetangga. Sisa jeruk Ibu?", a: "12", opts: ["10","11","12","13"], mapel: "Matematika", explanation: "Pengurangan 20 - 8 menghasilkan sisa 12 buah jeruk." },
        { q: "Langit mendung gelap, lalu titik air hujan turun dari...", a: "Awan di Langit", opts: ["Awan di Langit","Tanah","Bawah Pohon","Batu"], mapel: "B. Indonesia", explanation: "Hujan turun dari gumpalan awan mendung yang jenuh berisi titik-titik air." },
        { q: "Di meja ada 2 piring dan setiap piring berisi 5 kue. Total kue semuanya?", a: "10", opts: ["8","10","12","15"], mapel: "Matematika", explanation: "Dua piring berisi 5 kue berarti 2 × 5 = 5 + 5 = 10 kue." },
        { q: "Pita bertuliskan Bhinneka Tunggal Ika dicengkeram oleh kaki...", a: "Burung Garuda", opts: ["Burung Garuda","Harimau","Gajah","Banteng"], mapel: "Pancasila", explanation: "Garuda Pancasila adalah lambang negara yang mencengkeram pita semboyan bangsa." }
      ],
      // Paket 3
      [
        { q: "Satu minggu penuh dari Senin sampai Minggu terdiri dari berapa hari?", a: "7 Hari", opts: ["5 Hari","6 Hari","7 Hari","8 Hari"], mapel: "Matematika", explanation: "Urutan 7 hari dalam seminggu adalah Senin, Selasa, Rabu, Kamis, Jumat, Sabtu, Minggu." },
        { q: "Hari ini Selasa ada jadwal piket Bayu. Besok hari apa?", a: "Rabu", opts: ["Rabu","Kamis","Senin","Jumat"], mapel: "B. Indonesia", explanation: "Dalam urutan kalender mingguan, hari tepat setelah Selasa adalah Rabu." },
        { q: "Berapakah hasil dari 9 + 8?", a: "17", opts: ["15","16","17","18"], mapel: "Matematika", explanation: "Ambil 1 dari 8 untuk melengkapi 9 jadi 10, lalu 10 + 7 = 17." },
        { q: "Agar tidak terlambat bangun pagi, Dito memasang benda yang berdering yaitu...", a: "Jam Weker", opts: ["Jam Weker","Kompor","Kipas Angin","Kulkas"], mapel: "B. Indonesia", explanation: "Jam weker dilengkapi alarm bunyi untuk membangunkan kita tepat waktu." },
        { q: "Berapakah hasil dari 18 - 9?", a: "9", opts: ["8","9","10","11"], mapel: "Matematika", explanation: "Karena 9 + 9 = 18, maka hasil dari 18 dikurangi 9 adalah 9." },
        { q: "Bunyi sila ke-3 Pancasila adalah...", a: "Persatuan Indonesia", opts: ["Persatuan Indonesia","Ketuhanan Yang Maha Esa","Kemanusiaan yang Adil","Keadilan Sosial"], mapel: "Pancasila", explanation: "Sila ke-3 Pancasila berbunyi 'Persatuan Indonesia' dengan lambang pohon beringin." }
      ],
      // Paket 4
      [
        { q: "Ayah naik pesawat menuju Makassar. Orang yang mengemudikan pesawat adalah...", a: "Pilot", opts: ["Pilot","Masinis","Nahkoda","Sopir"], mapel: "B. Indonesia", explanation: "Pilot bertugas menerbangkan pesawat, sedangkan masinis mengemudikan kereta api." },
        { q: "Saat demam tinggi, Ibu membawa Adik ke puskesmas untuk diperiksa oleh...", a: "Dokter", opts: ["Dokter","Polisi","Petani","Guru"], mapel: "B. Indonesia", explanation: "Dokter adalah tenaga kesehatan yang memeriksa pasien dan memberi resep obat." },
        { q: "Berapakah hasil dari 13 + 9?", a: "22", opts: ["21","22","23","24"], mapel: "Matematika", explanation: "Tambahkan 13 + 10 = 23 lalu kurangi 1 sehingga diperoleh 22." },
        { q: "Ada 25 balon hias di kelas, lalu 6 balon meletus. Berapa balon yang tersisa?", a: "19", opts: ["17","18","19","20"], mapel: "Matematika", explanation: "Pengurangan 25 - 6 menghasilkan 19 balon yang masih utuh." },
        { q: "Simbol sila ke-3 Pancasila adalah...", a: "Pohon Beringin", opts: ["Pohon Beringin","Bintang","Rantai","Padi dan Kapas"], mapel: "Pancasila", explanation: "Pohon beringin yang rindang melambangkan tempat berteduh dan persatuan rakyat." },
        { q: "Tiga pot bunga masing-masing memiliki 3 kuntum mawar. Total bunga mawar?", a: "9", opts: ["6","8","9","12"], mapel: "Matematika", explanation: "Tiga kelompok berisi 3 kuntum sama dengan 3 × 3 = 3 + 3 + 3 = 9." }
      ],
      // Paket 5
      [
        { q: "Hewan kecil bersayap yang hinggap di bunga dan menghasilkan madu adalah...", a: "Lebah", opts: ["Lebah","Kupu-kupu","Semut","Lalat"], mapel: "B. Indonesia", explanation: "Lebah mengumpulkan nektar bunga dan mengolahnya menjadi madu di sarangnya." },
        { q: "Saat pemanasan PJOK menirukan katak berpindah tempat, gerak yang dipakai adalah...", a: "Melompat", opts: ["Melompat","Terbang","Merayap","Diam di tempat"], mapel: "PJOK", explanation: "Gerak melompat menirukan katak melatih kekuatan otot kaki dan keseimbangan." },
        { q: "Berapakah hasil dari 16 + 7?", a: "23", opts: ["21","22","23","24"], mapel: "Matematika", explanation: "Tambahkan 16 + 4 = 20, lalu tambah sisa 3 sehingga menjadi 23." },
        { q: "Toko koperasi punya 30 penghapus dan terjual 12 buah. Sisa penghapusnya?", a: "18", opts: ["16","17","18","19"], mapel: "Matematika", explanation: "Kurangkan 30 - 10 = 20, lalu kurangi 2 lagi sehingga tersisa 18." },
        { q: "Berapakah hasil dari 4 × 2?", a: "8", opts: ["6","7","8","10"], mapel: "Matematika", explanation: "Perkalian 4 × 2 berarti menjumlahkan 2 sebanyak 4 kali: 2 + 2 + 2 + 2 = 8." },
        { q: "Dasar negara Republik Indonesia dinamakan...", a: "Pancasila", opts: ["Pancasila","UUD 1945","Garuda","Merah Putih"], mapel: "Pancasila", explanation: "Pancasila terdiri dari lima sila yang menjadi pedoman hidup bangsa Indonesia." }
      ]
    ],
    'hebat': [
      // Paket 1
      [
        { q: "Budi punya 12 permen, lalu diberi 8 permen oleh Ibu. Berapa permen Budi?", a: "20", opts: ["18","19","20","22"], mapel: "Matematika", explanation: "Jumlah permen Budi bertambah sehingga 12 + 8 = 20 permen." },
        { q: "Siti membawa 25 pensil warna dan dipinjam teman 7 buah. Sisa pensil Siti?", a: "18", opts: ["16","17","18","19"], mapel: "Matematika", explanation: "Pensil yang dipinjam mengurangi persediaan: 25 - 7 = 18 pensil." },
        { q: "Lani menulis kalimat 'Di mana rumahmu'. Tanda baca di akhir kalimat itu adalah...", a: "Tanda Tanya (?)", opts: ["Tanda Tanya (?)","Tanda Titik (.)","Tanda Koma (,)","Tanda Seru (!)"], mapel: "B. Indonesia", explanation: "Kalimat yang menanyakan informasi seperti 'di mana' selalu diakhiri tanda tanya (?)." },
        { q: "Ada 5 kotak kue dan tiap kotak berisi 4 donat. Berapa total donat semuanya?", a: "20", opts: ["15","18","20","24"], mapel: "Matematika", explanation: "Lima kotak berisi 4 donat dihitung dengan perkalian 5 × 4 = 20 donat." },
        { q: "Simbol sila ke-4 Pancasila yang melambangkan musyawarah adalah...", a: "Kepala Banteng", opts: ["Kepala Banteng","Pohon Beringin","Padi dan Kapas","Bintang"], mapel: "Pancasila", explanation: "Banteng adalah hewan sosial yang suka berkumpul, melambangkan musyawarah mufakat." },
        { q: "Hewan ternak pemakan rumput yang menghasilkan susu bergizi adalah...", a: "Sapi", opts: ["Sapi","Harimau","Kucing","Serigala"], mapel: "B. Indonesia", explanation: "Sapi perah menghasilkan susu segar yang kaya kalsium untuk pertumbuhan tulang." }
      ],
      // Paket 2
      [
        { q: "Bel pelajaran dimulai jam 07.00. Jika selesai 3 jam lagi, bel pulang jam...", a: "10.00", opts: ["09.00","10.00","11.00","12.00"], mapel: "Matematika", explanation: "Menghitung 3 jam setelah pukul 07.00 adalah 07 + 3 = pukul 10.00." },
        { q: "Edo membawa 2 lembar uang Rp 2.000 untuk jajan di kantin. Total uang Edo?", a: "Rp 4.000", opts: ["Rp 3.000","Rp 4.000","Rp 5.000","Rp 2.000"], mapel: "Matematika", explanation: "Dua lembar uang Rp 2.000 bernilai 2.000 + 2.000 = Rp 4.000." },
        { q: "Lawan kata (antonim) dari kata 'bersih' adalah...", a: "Kotor", opts: ["Kotor","Rapi","Wangi","Indah"], mapel: "B. Indonesia", explanation: "Lawan kata dari keadaan bersih tanpa noda adalah kotor." },
        { q: "Berapakah hasil dari 4 × 5?", a: "20", opts: ["16","20","24","25"], mapel: "Matematika", explanation: "Perkalian 4 × 5 berarti 5 + 5 + 5 + 5 = 20." },
        { q: "Sila ke-5 Pancasila disimbolkan dengan...", a: "Padi dan Kapas", opts: ["Padi dan Kapas","Bintang","Rantai Emas","Kepala Banteng"], mapel: "Pancasila", explanation: "Padi (pangan) dan kapas (sandang) melambangkan keadilan dan kemakmuran bersama." },
        { q: "Agar tubuh kuat dan tidak mudah sakit, menu bekal sekolah sebaiknya...", a: "Bergizi Seimbang", opts: ["Bergizi Seimbang","Berwarna Mencolok","Terlalu Manis","Sangat Pedas"], mapel: "PJOK", explanation: "Makanan bergizi seimbang memuat karbohidrat, lauk berprotein, sayur, dan buah." }
      ],
      // Paket 3
      [
        { q: "Raka tidak bisa mengangkat meja sendiri. Kata santun saat meminta bantuan teman?", a: "Tolong", opts: ["Tolong","Cepat","Diam","Pergi"], mapel: "B. Indonesia", explanation: "Kata 'tolong' adalah salah satu kata ajaib santun saat memerlukan bantuan orang lain." },
        { q: "Kota besar di Pulau Jawa yang terkenal dengan Monumen Nasional (Monas) adalah...", a: "Jakarta", opts: ["Jakarta","Surabaya","Bandung","Medan"], mapel: "Pancasila", explanation: "Monumen Nasional (Monas) berdiri di pusat kota Jakarta sebagai ikon sejarah bangsa." },
        { q: "Ada 3 baris kursi di kelas, setiap baris berisi 6 kursi. Total kursi di kelas?", a: "18", opts: ["15","16","18","21"], mapel: "Matematika", explanation: "Tiga baris berisi 6 kursi berarti 3 × 6 = 6 + 6 + 6 = 18 kursi." },
        { q: "Panitia menyiapkan 50 bendera kecil dan sudah dibagikan 15 buah. Sisanya?", a: "35", opts: ["30","35","40","45"], mapel: "Matematika", explanation: "Kurangkan 50 - 10 = 40, lalu kurangi 5 lagi sehingga tersisa 35 bendera." },
        { q: "Lagu kebangsaan yang kita nyanyikan saat upacara bendera Senin adalah...", a: "Indonesia Raya", opts: ["Indonesia Raya","Garuda Pancasila","Hari Merdeka","Bagimu Negeri"], mapel: "Pancasila", explanation: "Indonesia Raya ciptaan W.R. Soepratman adalah lagu kebangsaan resmi Indonesia." },
        { q: "Tiga warna primer (dasar) dalam seni rupa adalah merah, kuning, dan...", a: "Biru", opts: ["Biru","Hijau","Ungu","Cokelat"], mapel: "Seni", explanation: "Merah, kuning, dan biru adalah warna dasar yang bisa dicampur membentuk warna lain." }
      ],
      // Paket 4
      [
        { q: "Satu jam terdiri dari berapa menit?", a: "60 Menit", opts: ["30 Menit","50 Menit","60 Menit","100 Menit"], mapel: "Matematika", explanation: "Saat jarum panjang berputar satu putaran penuh, waktu berlalu 60 menit atau 1 jam." },
        { q: "Murid kelas 2A ada 28 anak dan kelas 2B ada 14 anak ikut senam. Totalnya?", a: "42", opts: ["40","41","42","44"], mapel: "Matematika", explanation: "Jumlahkan puluhan (20 + 10 = 30) dan satuan (8 + 4 = 12), total 30 + 12 = 42." },
        { q: "Tono ingin mengetahui panjang papan tulis di kelas. Alat ukur yang tepat adalah...", a: "Meteran / Penggaris", opts: ["Meteran / Penggaris","Timbangan","Termometer","Jam Tangan"], mapel: "Matematika", explanation: "Meteran atau penggaris adalah alat baku untuk mengukur panjang benda." },
        { q: "Berjalan, berlari, dan melompat termasuk gerak berpindah tempat yang disebut...", a: "Lokomotor", opts: ["Lokomotor","Diam","Tidur","Duduk"], mapel: "PJOK", explanation: "Gerak lokomotor adalah gerak dasar yang memindahkan tubuh dari satu posisi ke posisi lain." },
        { q: "Berapakah hasil dari 5 × 6?", a: "30", opts: ["25","28","30","35"], mapel: "Matematika", explanation: "Lima kelompok berisi 6 sama dengan 6 + 6 + 6 + 6 + 6 = 30." },
        { q: "Kelas 2 sepakat memilih ketua kelas lewat musyawarah. Keputusan bersama harus kita...", a: "Hormati & Laksanakan", opts: ["Hormati & Laksanakan","Tolak","Abaikan","Ubah Sendiri"], mapel: "Pancasila", explanation: "Hasil musyawarah mufakat wajib dihormati dan dilaksanakan dengan penuh tanggung jawab." }
      ],
      // Paket 5
      [
        { q: "Nadia tidak sengaja menjatuhkan kotak pensil teman. Kata santun yang ia ucapkan?", a: "Maaf", opts: ["Maaf","Halo","Sampai Jumpa","Ayo"], mapel: "B. Indonesia", explanation: "Mengucapkan 'maaf' menunjukkan keberanian mengakui kesalahan dan menghargai teman." },
        { q: "Berapakah hasil dari 45 - 18?", a: "27", opts: ["25","27","28","30"], mapel: "Matematika", explanation: "Kurangkan 45 - 20 = 25, lalu tambahkan kembali 2 sehingga hasilnya 27." },
        { q: "Menyiram tanaman di taman sekolah setiap pagi membuat lingkungan menjadi...", a: "Asri dan Bersih", opts: ["Asri dan Bersih","Kotor","Gersang","Berdebu"], mapel: "Pancasila", explanation: "Tanaman yang terawat tumbuh subur, menyejukkan udara, dan membuat sekolah asri." },
        { q: "Ibu membeli 4 ikat rambutan, tiap ikat berisi 7 buah. Berapa total rambutan?", a: "28", opts: ["24","26","28","32"], mapel: "Matematika", explanation: "Empat ikat berisi 7 buah dihitung dengan perkalian 4 × 7 = 28 buah." },
        { q: "Bintang emas pada perisai Garuda melambangkan sila ke...", a: "1 (Pertama)", opts: ["1 (Pertama)","2 (Kedua)","3 (Ketiga)","4 (Keempat)"], mapel: "Pancasila", explanation: "Bintang tunggal di tengah perisai melambangkan sila pertama Pancasila." },
        { q: "Udin dan Beni berbeda agama tetapi tetap rukun belajar bersama. Sikap ini disebut...", a: "Toleransi", opts: ["Toleransi","Egois","Sombong","Iri"], mapel: "Pancasila", explanation: "Toleransi berarti saling menghargai perbedaan agama, suku, dan kebiasaan antar teman." }
      ]
    ]
  },
  // ══════════════════════════════════════════════════════════════════════════
  // FASE B: KELAS 3–4 SD (Operasional, Alam Sekitar, Literasi & B. Inggris)
  // ══════════════════════════════════════════════════════════════════════════
  'fase-b': {
    'mudah': [
      // Paket 1
      [
        { q: "Benda padat seperti penghapus memiliki bentuk dan volume yang...", a: "Tetap", opts: ["Tetap","Berubah-ubah","Mengikuti wadah","Hilang"], mapel: "IPAS", explanation: "Partikel benda padat tersusun sangat rapat sehingga bentuk dan volumenya tetap." },
        { q: "Berapakah hasil dari 15 × 4?", a: "60", opts: ["50","55","60","65"], mapel: "Matematika", explanation: "Hitung 10 × 4 = 40 dan 5 × 4 = 20, lalu jumlahkan 40 + 20 = 60." },
        { q: "Hewan pemakan tumbuhan seperti sapi dan kelinci disebut...", a: "Herbivora", opts: ["Herbivora","Karnivora","Omnivora","Insektivora"], mapel: "IPAS", explanation: "Herbivora adalah kelompok hewan pemakan daun, rumput, biji, atau buah-buahan." },
        { q: "Semboyan persatuan bangsa Indonesia yang berarti berbeda-beda tetap satu adalah...", a: "Bhinneka Tunggal Ika", opts: ["Bhinneka Tunggal Ika","Tut Wuri Handayani","Pancasila Sakti","Garuda Emas"], mapel: "Pancasila", explanation: "Bhinneka Tunggal Ika menegaskan bahwa meski beragam suku dan budaya, kita tetap satu." },
        { q: "Berapakah hasil dari 120 ÷ 4?", a: "30", opts: ["25","30","35","40"], mapel: "Matematika", explanation: "Karena 12 ÷ 4 = 3, maka 120 ÷ 4 menghasilkan 30." },
        { q: "In English, what do we say when meeting a teacher at 07.30 AM?", a: "Good morning", opts: ["Good morning","Good night","Good evening","Good afternoon"], mapel: "B. Inggris", explanation: "'Good morning' adalah sapaan bahasa Inggris yang tepat untuk waktu pagi hari." }
      ],
      // Paket 2
      [
        { q: "Tarikan atau dorongan yang membuat benda bergerak dinamakan...", a: "Gaya", opts: ["Gaya","Energi","Daya","Usaha"], mapel: "IPAS", explanation: "Gaya berupa tarikan atau dorongan dapat mengubah posisi, arah, atau bentuk benda." },
        { q: "Berapakah keliling persegi dengan panjang sisi 6 cm?", a: "24 cm", opts: ["18 cm","24 cm","30 cm","36 cm"], mapel: "Matematika", explanation: "Keliling persegi adalah 4 × sisi, sehingga 4 × 6 cm = 24 cm." },
        { q: "Magnet memiliki dua kutub yang selalu berpasangan, yaitu...", a: "Utara dan Selatan", opts: ["Utara dan Selatan","Barat dan Timur","Atas dan Bawah","Positif dan Netral"], mapel: "IPAS", explanation: "Setiap magnet memiliki kutub utara (U/N) dan kutub selatan (S) di kedua ujungnya." },
        { q: "Persamaan kata (sinonim) dari kata 'rajin' adalah...", a: "Giat", opts: ["Giat","Malas","Lambat","Lelah"], mapel: "B. Indonesia", explanation: "Sinonim adalah kata yang bermakna sama; 'rajin' bersinonim dengan 'giat' atau 'tekun'." },
        { q: "Kitab kuno tempat asal semboyan Bhinneka Tunggal Ika adalah...", a: "Kitab Sutasoma", opts: ["Kitab Sutasoma","Kitab Negarakertagama","Kitab Ramayana","Kitab Mahabarata"], mapel: "Pancasila", explanation: "Semboyan Bhinneka Tunggal Ika ditulis oleh Mpu Tantular dalam Kitab Sutasoma." },
        { q: "Buah mangga matang jatuh ke tanah karena tarikan gaya...", a: "Gravitasi Bumi", opts: ["Gravitasi Bumi","Magnet","Gesek","Pegas"], mapel: "IPAS", explanation: "Gaya gravitasi bumi menarik semua benda menuju pusat bumi sehingga jatuh ke bawah." }
      ],
      // Paket 3
      [
        { q: "Jarum kompas selalu menunjuk ke arah...", a: "Utara dan Selatan", opts: ["Utara dan Selatan","Barat dan Timur","Timur Laut","Tenggara"], mapel: "IPAS", explanation: "Jarum magnet kompas tertarik oleh medan magnet bumi sehingga menunjuk utara-selatan." },
        { q: "Berapakah luas persegi panjang dengan panjang 8 cm dan lebar 5 cm?", a: "40 cm²", opts: ["26 cm²","35 cm²","40 cm²","45 cm²"], mapel: "Matematika", explanation: "Luas persegi panjang dihitung dengan panjang × lebar, yaitu 8 × 5 = 40 cm²." },
        { q: "Perubahan wujud benda cair menjadi padat seperti air menjadi es disebut...", a: "Membeku", opts: ["Membeku","Mencair","Mengembun","Menguap"], mapel: "IPAS", explanation: "Air melepaskan panas saat didinginkan hingga 0°C dan membeku menjadi es padat." },
        { q: "Kalimat 'Adik tidur pulas.' tidak memerlukan objek, sehingga disebut kalimat...", a: "Intransitif", opts: ["Intransitif","Transitif","Tanya","Perintah"], mapel: "B. Indonesia", explanation: "Kalimat intransitif memiliki predikat yang sudah utuh maknanya tanpa perlu objek." },
        { q: "Pemimpin pemerintahan di tingkat desa adalah...", a: "Kepala Desa", opts: ["Kepala Desa","Camat","Bupati","Gubernur"], mapel: "Pancasila", explanation: "Kepala Desa dipilih warga untuk memimpin jalannya pemerintahan dan musyawarah desa." },
        { q: "Hewan pemakan daging seperti harimau dan elang digolongkan sebagai...", a: "Karnivora", opts: ["Karnivora","Herbivora","Omnivora","Insektivora"], mapel: "IPAS", explanation: "Karnivora memiliki gigi taring tajam atau paruh bengkok untuk mencabik daging." }
      ],
      // Paket 4
      [
        { q: "Sila 'Kemanusiaan yang adil dan beradab' adalah sila ke...", a: "2", opts: ["1","2","3","4"], mapel: "Pancasila", explanation: "Sila ke-2 Pancasila mengajarkan persamaan derajat dan saling menyayangi sesama." },
        { q: "In English, the room at school where we borrow and read books is...", a: "Library", opts: ["Library","Canteen","Kitchen","Bathroom"], mapel: "B. Inggris", explanation: "'Library' berarti perpustakaan, tempat murid meminjam dan membaca buku." },
        { q: "Bagian tumbuhan yang menyerap air dan mineral dari tanah adalah...", a: "Akar", opts: ["Akar","Batang","Daun","Bunga"], mapel: "IPAS", explanation: "Rambut-rambut akar menyerap air dan unsur hara dari tanah lalu dialirkan ke batang." },
        { q: "Berapakah keliling segitiga sama sisi yang setiap sisinya 7 cm?", a: "21 cm", opts: ["14 cm","21 cm","28 cm","49 cm"], mapel: "Matematika", explanation: "Ketiga sisi segitiga sama sisi sama panjang, jadi kelilingnya 3 × 7 cm = 21 cm." },
        { q: "Rumah adat Tongkonan beratap melengkung berasal dari daerah...", a: "Toraja, Sulsel", opts: ["Toraja, Sulsel","Sumatera Barat","Papua","Jawa Tengah"], mapel: "IPAS", explanation: "Tongkonan adalah rumah adat masyarakat Toraja di Sulawesi Selatan." },
        { q: "Alat musik bambu angklung dari Jawa Barat dimainkan dengan cara...", a: "Digoyangkan", opts: ["Digoyangkan","Dipukul","Ditiup","Dipetik"], mapel: "Seni", explanation: "Tabung bambu angklung bergetar dan menghasilkan nada merdu saat digoyangkan." }
      ],
      // Paket 5
      [
        { q: "Bagian tumbuhan yang menjadi dapur utama fotosintesis adalah...", a: "Daun", opts: ["Daun","Akar","Batang","Biji"], mapel: "IPAS", explanation: "Daun memiliki klorofil untuk menangkap cahaya matahari dan membuat makanan." },
        { q: "Zat hijau alami pada daun tumbuhan dinamakan...", a: "Klorofil", opts: ["Klorofil","Stomata","Nektar","Serbuk Sari"], mapel: "IPAS", explanation: "Klorofil memberi warna hijau dan berfungsi menyerap energi cahaya matahari." },
        { q: "Penulisan huruf kapital yang tepat untuk nama hari adalah...", a: "hari Senin", opts: ["hari Senin","Hari senin","HARI senin","hari senin"], mapel: "B. Indonesia", explanation: "Sesuai EYD, nama hari (Senin) ditulis huruf kapital, sedangkan kata 'hari' huruf kecil." },
        { q: "Sebanyak 360 kue dibagi rata ke dalam 6 kardus. Tiap kardus berisi...", a: "60", opts: ["50","60","70","80"], mapel: "Matematika", explanation: "Karena 36 ÷ 6 = 6, maka pembagian 360 ÷ 6 menghasilkan 60 kue per kardus." },
        { q: "Sumber energi panas dan cahaya terbesar di bumi adalah...", a: "Matahari", opts: ["Matahari","Batu Bara","Minyak Bumi","Listrik"], mapel: "IPAS", explanation: "Matahari menyediakan cahaya untuk fotosintesis, siklus air, dan pembangkit listrik surya." },
        { q: "Pohon beringin melambangkan persatuan bangsa pada sila ke...", a: "3", opts: ["2","3","4","5"], mapel: "Pancasila", explanation: "Sila ke-3 'Persatuan Indonesia' dilambangkan dengan pohon beringin yang kokoh." }
      ]
    ],
    'sedang': [
      // Paket 1
      [
        { q: "Di kebun sekolah siang hari, tumbuhan hijau menyerap gas apa untuk fotosintesis?", a: "Karbondioksida (CO₂)", opts: ["Karbondioksida (CO₂)","Oksigen (O₂)","Nitrogen","Hidrogen"], mapel: "IPAS", explanation: "Tumbuhan menyerap CO₂ dan air lalu melepaskan oksigen (O₂) saat berfotosintesis." },
        { q: "Panitia membeli 35 kotak pensil berisi 6 buah tiap kotak. Total pensilnya?", a: "210", opts: ["180","200","210","225"], mapel: "Matematika", explanation: "Hitung 30 × 6 = 180 ditambah 5 × 6 = 30 sehingga totalnya 210 pensil." },
        { q: "Urutan daur hidup kupu-kupu yang benar dari awal hingga dewasa adalah...", a: "Telur-Ulat-Pupa-Kupu", opts: ["Telur-Ulat-Pupa-Kupu","Telur-Pupa-Ulat-Kupu","Ulat-Telur-Kupu-Pupa","Kupu-Pupa-Ulat-Telur"], mapel: "IPAS", explanation: "Kupu-kupu mengalami metamorfosis sempurna: telur → ulat → kepompong (pupa) → dewasa." },
        { q: "Ubin kelas berbentuk persegi bersisi 9 cm. Berapakah luas satu ubin?", a: "81 cm²", opts: ["36 cm²","72 cm²","81 cm²","90 cm²"], mapel: "Matematika", explanation: "Luas persegi adalah sisi × sisi, yaitu 9 cm × 9 cm = 81 cm²." },
        { q: "Salah satu hak murid di lingkungan sekolah adalah...", a: "Mendapat Pendidikan", opts: ["Mendapat Pendidikan","Merusak Kursi Kelas","Datang Terlambat","Mengatur Jadwal Ujian"], mapel: "Pancasila", explanation: "Setiap murid berhak memperoleh pembelajaran dan bimbingan guru secara adil." },
        { q: "Ayam memakan biji jagung sekaligus cacing tanah. Maka ayam tergolong...", a: "Omnivora", opts: ["Omnivora","Karnivora","Herbivora","Insektivora"], mapel: "IPAS", explanation: "Omnivora adalah hewan pemakan segala, baik tumbuhan maupun hewan lain." }
      ],
      // Paket 2
      [
        { q: "Lapangan sekolah berukuran panjang 12 m dan lebar 8 m. Keliling pagarnya?", a: "40 m", opts: ["32 m","40 m","48 m","96 m"], mapel: "Matematika", explanation: "Keliling persegi panjang = 2 × (p + l) = 2 × (12 + 8) = 2 × 20 = 40 m." },
        { q: "Lina memotong kue menjadi 4 bagian sama besar lalu makan 2 potong. Nilainya sama dengan...", a: "1/2", opts: ["1/2","1/4","2/3","3/4"], mapel: "Matematika", explanation: "Pecahan 2/4 disederhanakan dengan membagi pembilang dan penyebut dengan 2 menjadi 1/2." },
        { q: "Saat kipas angin kelas dinyalakan, energi listrik berubah menjadi energi...", a: "Energi Gerak", opts: ["Energi Gerak","Energi Kimia","Energi Panas","Energi Cahaya"], mapel: "IPAS", explanation: "Motor listrik memutar baling-baling kipas sehingga menghasilkan energi gerak." },
        { q: "Budi mendekatkan dua kutub Utara magnet batang. Yang akan terjadi adalah...", a: "Tolak-menolak", opts: ["Tolak-menolak","Tarik-menarik","Menempel kuat","Diam saja"], mapel: "IPAS", explanation: "Kutub magnet yang senama (Utara-Utara) selalu tolak-menolak saat didekatkan." },
        { q: "Rina: 'What time do you go to school?' Edo: 'I go to school at ... (06.30)'.", a: "Half past six", opts: ["Half past six","Six o'clock","Half past seven","Quarter past six"], mapel: "B. Inggris", explanation: "Dalam bahasa Inggris, menit ke-30 setelah jam 6 disebut 'half past six'." },
        { q: "Kata 'bisa' berarti mampu, tetapi juga berarti racun ular. Kata seperti ini disebut...", a: "Homonim", opts: ["Homonim","Antonim","Sinonim","Akronim"], mapel: "B. Indonesia", explanation: "Homonim adalah kata yang ejaan dan lafalnya sama persis namun berbeda makna." }
      ],
      // Paket 3
      [
        { q: "Di ekosistem sawah: padi → tikus → ular → elang. Padi berperan sebagai...", a: "Produsen", opts: ["Produsen","Konsumen I","Konsumen II","Pengurai"], mapel: "IPAS", explanation: "Tumbuhan hijau seperti padi mampu membuat makanan sendiri sehingga disebut produsen." },
        { q: "Jika populasi ular sawah menurun drastis, populasi tikus kemungkinan besar akan...", a: "Meningkat Pesat", opts: ["Meningkat Pesat","Ikut Punah","Tidak Berubah","Menjadi Produsen"], mapel: "IPAS", explanation: "Karena pemangsanya (ular) berkurang, jumlah tikus sebagai mangsa akan bertambah banyak." },
        { q: "Bakteri dan cacing tanah yang menguraikan daun gugur berperan sebagai...", a: "Pengurai (Dekomposer)", opts: ["Pengurai (Dekomposer)","Produsen","Konsumen Puncak","Parasit"], mapel: "IPAS", explanation: "Dekomposer menguraikan sisa makhluk hidup menjadi zat hara yang menyuburkan tanah." },
        { q: "Bingkai foto panjangnya 15 cm dan lebarnya 10 cm. Panjang pita sekelilingnya?", a: "50 cm", opts: ["45 cm","50 cm","60 cm","150 cm"], mapel: "Matematika", explanation: "Panjang pita sama dengan keliling bingkai: 2 × (15 + 10) = 2 × 25 = 50 cm." },
        { q: "Murid kelas 4 bermusyawarah memilih tujuan wisata sekolah. Ini sesuai sila ke...", a: "4", opts: ["2","3","4","5"], mapel: "Pancasila", explanation: "Musyawarah untuk mencapai mufakat adalah pengamalan inti sila ke-4 Pancasila." },
        { q: "Gagasan utama yang menjadi inti pembahasan sebuah paragraf disebut...", a: "Ide Pokok", opts: ["Ide Pokok","Kata Sifat","Tanda Baca","Latar Belakang"], mapel: "B. Indonesia", explanation: "Ide pokok adalah gagasan inti yang dikembangkan oleh kalimat-kalimat pendukung." }
      ],
      // Paket 4
      [
        { q: "Tari Saman yang dimainkan kompak sambil duduk berderet berasal dari...", a: "Aceh", opts: ["Aceh","Sumatera Barat","Bali","Papua"], mapel: "Seni", explanation: "Tari Saman khas Suku Gayo Aceh telah diakui UNESCO sebagai warisan budaya dunia." },
        { q: "Alat musik petik berdawai dari daun lontar bernama Sasando berasal dari...", a: "NTT", opts: ["NTT","Sulawesi Utara","Maluku","Papua"], mapel: "Seni", explanation: "Sasando adalah alat musik tradisional khas Pulau Rote, Nusa Tenggara Timur." },
        { q: "Look at the sentence: 'The cat is sleeping ___ the table.' (di bawah meja)", a: "under", opts: ["under","on","above","between"], mapel: "B. Inggris", explanation: "Preposisi 'under' menyatakan posisi di bawah suatu benda." },
        { q: "Sebanyak 560 bibit pohon dibagikan rata ke 8 sekolah. Tiap sekolah mendapat...", a: "70 bibit", opts: ["60 bibit","65 bibit","70 bibit","75 bibit"], mapel: "Matematika", explanation: "Karena 56 ÷ 8 = 7, maka pembagian 560 ÷ 8 menghasilkan 70 bibit per sekolah." },
        { q: "Pohon bakau ditanam di pinggir pantai agar daratan tidak terkikis ombak atau...", a: "Abrasi", opts: ["Abrasi","Erosi","Korosi","Sedimentasi"], mapel: "IPAS", explanation: "Abrasi adalah pengikisan daratan pantai oleh gelombang laut yang dicegah oleh bakau." },
        { q: "Saat bel pulang berbunyi dan kelas kosong, tindakan hemat energi yang tepat adalah...", a: "Mematikan lampu & kipas", opts: ["Mematikan lampu & kipas","Menyalakan AC terus","Membiarkan keran buka","Menutup jendela saja"], mapel: "Pancasila", explanation: "Mematikan lampu dan kipas saat tidak dipakai menghemat listrik dan menjaga bumi." }
      ],
      // Paket 5
      [
        { q: "Ban sepeda Doni sudah gundul sehingga licin saat hujan karena berkurangnya gaya...", a: "Gaya Gesek", opts: ["Gaya Gesek","Gaya Magnet","Gaya Pegas","Gaya Listrik"], mapel: "IPAS", explanation: "Alur kasar pada ban memperbesar gaya gesek dengan aspal agar sepeda tidak tergelincir." },
        { q: "Bendera hias berbentuk segitiga memiliki alas 10 cm dan tinggi 6 cm. Luasnya?", a: "30 cm²", opts: ["20 cm²","30 cm²","45 cm²","60 cm²"], mapel: "Matematika", explanation: "Luas segitiga = 1/2 × alas × tinggi = 1/2 × 10 × 6 = 30 cm²." },
        { q: "Gagang panci dibuat dari plastik atau kayu karena bahan tersebut bersifat...", a: "Isolator", opts: ["Isolator","Konduktor","Magnetis","Transparan"], mapel: "IPAS", explanation: "Isolator menghambat aliran panas sehingga tangan tidak melepuh saat memegang panci." },
        { q: "Kalimat majemuk 'Rani suka melukis, tetapi Dodi suka bernyanyi.' memakai konjungsi...", a: "Pertentangan", opts: ["Pertentangan","Sebab-akibat","Pilihan","Urutan waktu"], mapel: "B. Indonesia", explanation: "Kata hubung 'tetapi' menghubungkan dua pernyataan yang berbeda atau bertentangan." },
        { q: "Koperasi sekolah menjual 28 bungkus pensil berisi 7 buah tiap bungkus. Totalnya?", a: "196", opts: ["186","194","196","204"], mapel: "Matematika", explanation: "Hitung 20 × 7 = 140 ditambah 8 × 7 = 56, sehingga totalnya 196 pensil." },
        { q: "Kewajiban utama seorang murid saat mengikuti pelajaran di kelas adalah...", a: "Belajar sungguh-sungguh", opts: ["Belajar sungguh-sungguh","Mengatur ruang guru","Menentukan nilai rapor","Bermain saat ulangan"], mapel: "Pancasila", explanation: "Belajar dengan tekun dan menghormati guru adalah kewajiban utama murid di sekolah." }
      ]
    ],
    'hebat': [
      // Paket 1
      [
        { q: "Hewan berikut yang mengalami metamorfosis TIDAK sempurna (tanpa pupa) adalah...", a: "Belalang & Kecoak", opts: ["Belalang & Kecoak","Kupu-kupu & Lalat","Nyamuk & Katak","Kumbang & Lebah"], mapel: "IPAS", explanation: "Belalang dan kecoak berkembang dari telur → nimfa → dewasa tanpa tahap kepompong." },
        { q: "Kolam ikan sekolah berukuran panjang 20 m dan lebar 8 m. Luas permukaannya?", a: "160 m²", opts: ["140 m²","150 m²","160 m²","180 m²"], mapel: "Matematika", explanation: "Luas persegi panjang = 20 m × 8 m = 160 m²." },
        { q: "Tiga per empat (3/4) bagian kebun ditanami sayur. Dalam bentuk persen (%) adalah...", a: "75%", opts: ["50%","60%","75%","80%"], mapel: "Matematika", explanation: "Kalikan pembilang dan penyebut 3/4 dengan 25 menjadi 75/100 atau 75%." },
        { q: "Kalimat 'Ibu memasak sayur bayam.' memerlukan objek, maka disebut kalimat...", a: "Transitif", opts: ["Transitif","Intransitif","Seruan","Tanya"], mapel: "B. Indonesia", explanation: "Kalimat transitif memiliki kata kerja aktif yang diikuti objek ('sayur bayam')." },
        { q: "Tokoh pahlawan perempuan yang menjahit bendera pusaka Merah Putih adalah...", a: "Ibu Fatmawati", opts: ["Ibu Fatmawati","R.A. Kartini","Cut Nyak Dien","Dewi Sartika"], mapel: "Pancasila", explanation: "Ibu Fatmawati menjahit Sang Saka Merah Putih yang dikibarkan pada 17 Agustus 1945." },
        { q: "Bima makan 2/3 bagian roti. Pecahan berikut yang nilainya senilai dengan 2/3?", a: "4/6", opts: ["3/4","4/6","5/6","2/5"], mapel: "Matematika", explanation: "Jika pembilang dan penyebut 2/3 dikalikan 2, hasilnya menjadi pecahan senilai 4/6." }
      ],
      // Paket 2
      [
        { q: "Pojok buku tulis membentuk sudut tepat 90 derajat yang dinamakan sudut...", a: "Siku-siku", opts: ["Siku-siku","Lancip","Tumpul","Lurus"], mapel: "Matematika", explanation: "Sudut siku-siku besarnya tepat 90°, sedangkan lancip < 90° dan tumpul > 90°." },
        { q: "Kata dasar 'tulis' jika diberi awalan me- huruf t-nya luluh menjadi...", a: "Menulis", opts: ["Mentulis","Menulis","Metulis","Mengtulis"], mapel: "B. Indonesia", explanation: "Huruf awal k, t, s, p pada kata dasar luluh saat bertemu awalan me-, jadi 'menulis'." },
        { q: "Saat anak melompat di atas trampolin lalu memantul naik, bekerja gaya...", a: "Gaya Pegas", opts: ["Gaya Pegas","Gaya Gesek","Gaya Magnet","Gaya Gravitasi"], mapel: "IPAS", explanation: "Per dan kain elastis trampolin menyimpan lalu melepaskan gaya pegas ke atas." },
        { q: "Kalimat yang menjelaskan rincian untuk memperkuat ide pokok paragraf disebut...", a: "Ide Pendukung", opts: ["Ide Pendukung","Judul Buku","Daftar Isi","Kata Pengantar"], mapel: "B. Indonesia", explanation: "Ide pendukung berupa contoh, alasan, atau fakta rinci yang memperjelas ide pokok." },
        { q: "Nisa: 'Does Beni like fried rice?' Sita: 'No, he ...'", a: "doesn't", opts: ["doesn't","don't","isn't","aren't"], mapel: "B. Inggris", explanation: "Untuk subjek tunggal 'he/she/it' pada simple present, jawaban negatif memakai 'doesn't'." },
        { q: "Tali pramuka panjangnya 3 meter dipotong menjadi ukuran sentimeter. Panjangnya?", a: "300 cm", opts: ["30 cm","300 cm","3.000 cm","30.000 cm"], mapel: "Matematika", explanation: "Karena 1 meter sama dengan 100 cm, maka 3 meter = 3 × 100 = 300 cm." }
      ],
      // Paket 3
      [
        { q: "Candi Borobudur di Magelang, Jawa Tengah adalah warisan budaya bercorak...", a: "Buddha", opts: ["Buddha","Hindu","Islam","Konghucu"], mapel: "IPAS", explanation: "Candi Borobudur dibangun pada masa Wangsa Syailendra sebagai candi Buddha terbesar." },
        { q: "Patih Majapahit yang mengucapkan Sumpah Palapa demi persatuan Nusantara adalah...", a: "Gajah Mada", opts: ["Gajah Mada","Hayam Wuruk","Raden Wijaya","Kertanegara"], mapel: "IPAS", explanation: "Mahapatih Gajah Mada bertekad mempersatukan seluruh wilayah Nusantara di bawah Majapahit." },
        { q: "Taman hias segitiga di depan kelas beralas 14 cm dan tinggi 10 cm. Luasnya?", a: "70 cm²", opts: ["60 cm²","70 cm²","140 cm²","280 cm²"], mapel: "Matematika", explanation: "Luas segitiga = 1/2 × 14 × 10 = 7 × 10 = 70 cm²." },
        { q: "Pakaian basah yang dijemur di terik matahari menjadi kering karena proses...", a: "Evaporasi", opts: ["Evaporasi","Kondensasi","Presipitasi","Infiltrasi"], mapel: "IPAS", explanation: "Evaporasi adalah penguapan air dari permukaan benda atau laut akibat panas matahari." },
        { q: "Tidak mengejek teman dan bersikap tenggang rasa mencerminkan sila ke...", a: "2", opts: ["1","2","3","5"], mapel: "Pancasila", explanation: "Sila ke-2 mengajarkan penghormatan terhadap martabat dan perasaan sesama manusia." },
        { q: "Manakah kalimat berikut yang menggunakan kata baku sesuai KBBI?", a: "Apotek itu buka pagi", opts: ["Apotek itu buka pagi","Apotik itu buka pagi","Praktek dokter ramai","Atlit lari cepat"], mapel: "B. Indonesia", explanation: "Bentuk baku KBBI adalah 'apotek', 'praktik', dan 'atlet' (bukan apotik/praktek/atlit)." }
      ],
      // Paket 4
      [
        { q: "Ibu menyetrika seragam sekolah agar rapi. Perubahan energi yang terjadi adalah...", a: "Listrik → Panas", opts: ["Listrik → Panas","Listrik → Gerak","Listrik → Bunyi","Kimia → Panas"], mapel: "IPAS", explanation: "Elemen pemanas di dalam setrika mengubah arus listrik menjadi energi panas." },
        { q: "Kata yang ejaannya sesuai pedoman Kamus Besar Bahasa Indonesia (KBBI) disebut...", a: "Kata Baku", opts: ["Kata Baku","Kata Sapaan","Kata Kiasan","Kata Ulang"], mapel: "B. Indonesia", explanation: "Kata baku digunakan dalam penulisan resmi, pelajaran sekolah, dan buku teks." },
        { q: "Kebun sekolah berbentuk persegi bersisi 12 m akan dipagari kawat. Panjang pagar?", a: "48 m", opts: ["24 m","36 m","48 m","144 m"], mapel: "Matematika", explanation: "Panjang pagar sama dengan keliling persegi: 4 × 12 m = 48 m." },
        { q: "Rafi minum 3/5 liter air pagi ini dan 1/5 liter saat istirahat. Total airnya?", a: "4/5 liter", opts: ["3/10 liter","4/10 liter","4/5 liter","1 liter"], mapel: "Matematika", explanation: "Penyebut sudah sama (5), jadi cukup jumlahkan pembilangnya: 3 + 1 = 4, hasil 4/5." },
        { q: "Read: 'Rina is sweeping the floor and Budi is cleaning the board.' Where are they?", a: "In the classroom", opts: ["In the classroom","At the beach","In the market","At the zoo"], mapel: "B. Inggris", explanation: "'Sweeping the floor' dan 'cleaning the board' adalah aktivitas piket di ruang kelas." },
        { q: "Pelestarian Komodo di habitat aslinya Pulau Komodo disebut pelestarian...", a: "In-situ", opts: ["In-situ","Ex-situ","Cagar Buatan","Suaka Tiruan"], mapel: "IPAS", explanation: "Pelestarian in-situ melindungi flora dan fauna langsung di habitat aslinya." }
      ],
      // Paket 5
      [
        { q: "Kalimat 'Tutuplah pintu kelas itu' merupakan kalimat perintah yang diakhiri...", a: "Tanda Seru (!)", opts: ["Tanda Seru (!)","Tanda Tanya (?)","Tanda Koma (,)","Titik Dua (:)"], mapel: "B. Indonesia", explanation: "Kalimat perintah atau seruan selalu diakhiri tanda seru (!) agar tegas maknanya." },
        { q: "Kita harus hemat BBM karena sumber daya yang TIDAK dapat diperbarui adalah...", a: "Minyak Bumi & Batu Bara", opts: ["Minyak Bumi & Batu Bara","Air & Angin","Tumbuhan & Hewan","Sinar Matahari"], mapel: "IPAS", explanation: "Minyak bumi dan batu bara terbentuk jutaan tahun sehingga cepat habis jika boros." },
        { q: "Pesan moral yang ingin disampaikan penulis dalam cerita dongeng disebut...", a: "Amanat", opts: ["Amanat","Alur","Latar","Tokoh"], mapel: "B. Indonesia", explanation: "Amanat adalah nasihat atau nilai kebaikan yang dapat dipetik pembaca dari cerita." },
        { q: "Perpustakaan punya 125 buku baru yang disusun rata di 5 rak. Isi tiap rak?", a: "25 buku", opts: ["15 buku","20 buku","25 buku","30 buku"], mapel: "Matematika", explanation: "Pembagian 125 ÷ 5 menghasilkan 25 buku untuk setiap rak." },
        { q: "Presiden pertama Republik Indonesia yang membacakan Proklamasi adalah...", a: "Ir. Soekarno", opts: ["Ir. Soekarno","Drs. Moh. Hatta","Jenderal Soedirman","Ki Hajar Dewantara"], mapel: "Pancasila", explanation: "Ir. Soekarno dipilih oleh PPKI pada 18 Agustus 1945 sebagai Presiden RI pertama." },
        { q: "Sebagian besar warga pesisir pantai memanfaatkan hasil laut dengan bekerja sebagai...", a: "Nelayan", opts: ["Nelayan","Petani Teh","Penambang Batu Bara","Perajin Kayu Hutan"], mapel: "IPAS", explanation: "Kondisi geografis pesisir laut mendukung mata pencaharian utama sebagai nelayan." }
      ]
    ]
  },
  // ══════════════════════════════════════════════════════════════════════════
  // FASE C: KELAS 5–6 SD (Analisis, HOTS, Sains Sistemik, Literasi & B. Inggris)
  // ══════════════════════════════════════════════════════════════════════════
  'fase-c': {
    'mudah': [
      // Paket 1
      [
        { q: "Organ pernapasan tempat pertukaran oksigen dan karbondioksida adalah...", a: "Paru-paru", opts: ["Paru-paru","Jantung","Hati","Lambung"], mapel: "IPAS", explanation: "Di dalam alveolus paru-paru, oksigen diikat darah dan CO₂ dikeluarkan saat mengembus." },
        { q: "Tas seharga Rp 200.000 mendapat diskon 25%. Besar potongan harganya adalah...", a: "Rp 50.000", opts: ["Rp 25.000","Rp 40.000","Rp 50.000","Rp 75.000"], mapel: "Matematika", explanation: "Diskon 25% sama dengan 1/4 bagian, sehingga 1/4 × Rp 200.000 = Rp 50.000." },
        { q: "Organ berotot di dada yang memompa darah ke seluruh tubuh adalah...", a: "Jantung", opts: ["Jantung","Ginjal","Usus","Paru-paru"], mapel: "IPAS", explanation: "Jantung terus berdetak memompa darah kaya oksigen dan nutrisi ke seluruh sel tubuh." },
        { q: "In English, lemon and tamarind taste very ...", a: "sour", opts: ["sour","sweet","salty","spicy"], mapel: "B. Inggris", explanation: "'Sour' berarti asam, cocok untuk menggambarkan rasa buah lemon dan asam jawa." },
        { q: "Teks proklamasi kemerdekaan Indonesia dibacakan pada tanggal...", a: "17 Agustus 1945", opts: ["17 Agustus 1945","1 Juni 1945","28 Oktober 1928","20 Mei 1908"], mapel: "Pancasila", explanation: "Proklamasi dibacakan Soekarno-Hatta di Jalan Pegangsaan Timur 56 pada 17 Agustus 1945." },
        { q: "Planet yang jaraknya paling dekat dengan Matahari adalah...", a: "Merkurius", opts: ["Merkurius","Venus","Bumi","Mars"], mapel: "IPAS", explanation: "Urutan planet terdekat dari Matahari adalah Merkurius, Venus, Bumi, lalu Mars." }
      ],
      // Paket 2
      [
        { q: "Berapakah hasil dari 3/4 + 1/2?", a: "1 1/4", opts: ["4/6","1 1/4","1","3/6"], mapel: "Matematika", explanation: "Samakan penyebut menjadi 4: 3/4 + 2/4 = 5/4 = 1 1/4." },
        { q: "Berapakah hasil dari 150 - 25 × 4?", a: "50", opts: ["50","100","500","200"], mapel: "Matematika", explanation: "Dahulukan perkalian 25 × 4 = 100, lalu hitung pengurangan 150 - 100 = 50." },
        { q: "Organ pencernaan penghasil asam klorida (HCl) untuk membunuh kuman adalah...", a: "Lambung", opts: ["Lambung","Mulut","Usus Halus","Kerongkongan"], mapel: "IPAS", explanation: "Asam lambung (HCl) membunuh kuman yang ikut masuk bersama makanan dan mengaktifkan pepsin." },
        { q: "Penyerapan sari-sari makanan ke dalam darah berlangsung di...", a: "Usus Halus", opts: ["Usus Halus","Lambung","Usus Besar","Kerongkongan"], mapel: "IPAS", explanation: "Jonjot (vili) pada dinding usus halus menyerap sari makanan secara maksimal." },
        { q: "Hari Lahir Pancasila diperingati setiap tanggal...", a: "1 Juni", opts: ["1 Juni","17 Agustus","1 Oktober","28 Oktober"], mapel: "Pancasila", explanation: "Pada 1 Juni 1945, Ir. Soekarno menyampaikan pidato gagasan Pancasila di sidang BPUPKI." },
        { q: "Kalimat 'Pena menari-nari di atas kertas' memakai majas yang menginsankan benda yaitu...", a: "Personifikasi", opts: ["Personifikasi","Hiperbola","Metafora","Simile"], mapel: "B. Indonesia", explanation: "Majas personifikasi memberi sifat atau gerakan manusia ('menari') pada benda mati." }
      ],
      // Paket 3
      [
        { q: "Tokoh pemuda yang mengetik naskah proklamasi kemerdekaan adalah...", a: "Sayuti Melik", opts: ["Sayuti Melik","Sukarni","B.M. Diah","Wikana"], mapel: "IPAS", explanation: "Sayuti Melik mengetik ulang naskah proklamasi tulisan tangan Ir. Soekarno secara rapi." },
        { q: "Wakil Presiden pertama RI yang dijuluki Bapak Koperasi Indonesia adalah...", a: "Drs. Mohammad Hatta", opts: ["Drs. Mohammad Hatta","Adam Malik","Hamengkubuwono IX","Sutan Sjahrir"], mapel: "Pancasila", explanation: "Bung Hatta mendampingi Soekarno memproklamasikan kemerdekaan dan memajukan koperasi." },
        { q: "Berapakah volume kubus dengan panjang rusuk 8 cm?", a: "512 cm³", opts: ["64 cm³","256 cm³","512 cm³","1024 cm³"], mapel: "Matematika", explanation: "Volume kubus = r × r × r = 8 × 8 × 8 = 512 cm³." },
        { q: "Berapakah KPK dari bilangan 15 dan 20?", a: "60", opts: ["30","45","60","100"], mapel: "Matematika", explanation: "Kelipatan 15 (15, 30, 45, 60) dan 20 (20, 40, 60) bertemu paling kecil di 60." },
        { q: "Panas matahari sampai ke bumi melewati ruang hampa secara...", a: "Radiasi", opts: ["Radiasi","Konduksi","Konveksi","Evaporasi"], mapel: "IPAS", explanation: "Radiasi adalah perpindahan kalor lewat pancaran gelombang tanpa zat perantara." },
        { q: "Hubungan timbal balik antara makhluk hidup dan lingkungannya disebut...", a: "Ekosistem", opts: ["Ekosistem","Habitat","Populasi","Komunitas"], mapel: "IPAS", explanation: "Ekosistem mencakup komponen biotik (makhluk hidup) dan abiotik (air, tanah, cahaya)." }
      ],
      // Paket 4
      [
        { q: "Planet terbesar dalam sistem tata surya kita adalah...", a: "Jupiter", opts: ["Jupiter","Saturnus","Uranus","Neptunus"], mapel: "IPAS", explanation: "Jupiter adalah planet gas raksasa terbesar dengan diameter 11 kali diameter Bumi." },
        { q: "Choose the correct past tense: 'Yesterday, my family ___ to Bandung.'", a: "went", opts: ["went","go","goes","going"], mapel: "B. Inggris", explanation: "Kata keterangan waktu 'yesterday' memakai verb-2 (past tense) dari 'go', yaitu 'went'." },
        { q: "Berapakah hasil dari 2,4 × 1,5?", a: "3,6", opts: ["3,2","3,4","3,6","4,0"], mapel: "Matematika", explanation: "Hitung 24 × 15 = 360, lalu geser koma 2 angka ke kiri sehingga menjadi 3,6." },
        { q: "Lawan kata dari 'optimis' dalam teks bacaan adalah...", a: "Pesimis", opts: ["Pesimis","Yakin","Percaya diri","Semangat"], mapel: "B. Indonesia", explanation: "Optimis berarti berpengharapan baik, sedangkan antonimnya 'pesimis' berarti mudah putus asa." },
        { q: "Organisasi kerja sama negara-negara di kawasan Asia Tenggara adalah...", a: "ASEAN", opts: ["ASEAN","PBB","APEC","NATO"], mapel: "IPAS", explanation: "ASEAN berdiri pada 8 Agustus 1967 di Bangkok untuk memperkuat kerja sama Asia Tenggara." },
        { q: "Sikap cinta tanah air dan rela berkorban demi bangsa disebut...", a: "Patriotisme", opts: ["Patriotisme","Chauvinisme","Individualisme","Konsumerisme"], mapel: "Pancasila", explanation: "Patriotisme diwujudkan murid dengan belajar tekun, disiplin, dan menjaga persatuan." }
      ],
      // Paket 5
      [
        { q: "Pemilu di Indonesia berasaskan Luber dan Jurdil. Kepanjangan Jurdil adalah...", a: "Jujur dan Adil", opts: ["Jujur dan Adil","Jujur dan Disiplin","Jelas dan Nyata","Jujur dan Damai"], mapel: "Pancasila", explanation: "Jurdil berarti pemilu harus dilaksanakan secara jujur dan adil bagi seluruh warga." },
        { q: "Lembaga negara yang berwenang membentuk undang-undang adalah...", a: "DPR bersama Presiden", opts: ["DPR bersama Presiden","MA","MK","BPK"], mapel: "Pancasila", explanation: "Sesuai UUD 1945, DPR memegang kekuasaan membentuk UU dengan persetujuan Presiden." },
        { q: "Sebuah lantai persegi luasnya 625 cm². Panjang sisi lantai (√625) adalah...", a: "25 cm", opts: ["15 cm","25 cm","35 cm","45 cm"], mapel: "Matematika", explanation: "Karena 25 × 25 = 625, maka akar kuadrat dari 625 adalah 25 cm." },
        { q: "Bus wisata menempuh jarak 120 km dalam 2 jam. Kecepatan rata-ratanya?", a: "60 km/jam", opts: ["50 km/jam","60 km/jam","70 km/jam","80 km/jam"], mapel: "Matematika", explanation: "Kecepatan = Jarak ÷ Waktu = 120 km ÷ 2 jam = 60 km/jam." },
        { q: "Sendi pada bahu yang bisa digerakkan bebas ke segala arah disebut...", a: "Sendi Peluru", opts: ["Sendi Peluru","Sendi Engsel","Sendi Putar","Sendi Pelana"], mapel: "IPAS", explanation: "Sendi peluru terdapat di bahu dan panggul sehingga lengan dapat memutar ke segala arah." },
        { q: "Pertanyaan 'Mengapa sungai bisa meluap saat hujan?' menanyakan unsur...", a: "Sebab atau Alasan", opts: ["Sebab atau Alasan","Waktu Kejadian","Pelaku Peristiwa","Jumlah Korban"], mapel: "B. Indonesia", explanation: "Kata tanya 'mengapa' digunakan dalam wawancara dan bacaan untuk menggali sebab." }
      ]
    ],
    'sedang': [
      // Paket 1
      [
        { q: "Aliran darah dari jantung ke paru-paru lalu kembali ke jantung disebut...", a: "Peredaran Darah Kecil", opts: ["Peredaran Darah Kecil","Peredaran Darah Besar","Peredaran Terbuka","Peredaran Limfa"], mapel: "IPAS", explanation: "Peredaran darah kecil khusus menukar CO₂ dengan O₂ di paru-paru lalu kembali ke jantung." },
        { q: "Organ yang menyaring zat sisa metabolisme darah menjadi urine adalah...", a: "Ginjal", opts: ["Ginjal","Hati","Paru-paru","Kulit"], mapel: "IPAS", explanation: "Sepasang ginjal menyaring darah dan membuang kelebihan garam serta racun lewat urine." },
        { q: "Ibu membeli 2 1/2 kg beras dan 1 3/4 kg gula. Total berat belanjaan Ibu?", a: "4 1/4 kg", opts: ["3 4/6 kg","4 1/4 kg","4 1/2 kg","5 1/4 kg"], mapel: "Matematika", explanation: "Jumlahkan bilangan bulat 2 + 1 = 3 dan pecahan 2/4 + 3/4 = 1 1/4, total 4 1/4 kg." },
        { q: "Peta berskala 1 : 500.000. Jika jarak dua kota di peta 2 cm, jarak aslinya?", a: "10 km", opts: ["5 km","10 km","25 km","50 km"], mapel: "Matematika", explanation: "Jarak asli = 2 × 500.000 cm = 1.000.000 cm = 10 km (dibagi 100.000)." },
        { q: "Saat merebus air, air panas di dasar naik dan air dingin turun. Ini perpindahan...", a: "Konveksi", opts: ["Konveksi","Konduksi","Radiasi","Evaporasi"], mapel: "IPAS", explanation: "Konveksi adalah perpindahan panas yang disertai aliran partikel zat cair atau gas." },
        { q: "Ikrar satu nusa, satu bangsa, dan satu bahasa diperingati setiap tanggal...", a: "28 Oktober", opts: ["28 Oktober","10 November","20 Mei","17 Agustus"], mapel: "Pancasila", explanation: "Sumpah Pemuda dicetuskan pada Kongres Pemuda II tanggal 28 Oktober 1928." }
      ],
      // Paket 2
      [
        { q: "Keran taman sekolah mengalirkan 60 liter air dalam 2 menit. Debit air keran?", a: "30 liter/menit", opts: ["20 liter/menit","30 liter/menit","60 liter/menit","120 liter/menit"], mapel: "Matematika", explanation: "Debit = Volume ÷ Waktu = 60 liter ÷ 2 menit = 30 liter/menit." },
        { q: "Ibu membagi 24 jeruk, 36 apel, dan 48 salak ke bingkisan terbanyak (FPB). Berapa?", a: "12 bingkisan", opts: ["6 bingkisan","8 bingkisan","12 bingkisan","24 bingkisan"], mapel: "Matematika", explanation: "Faktor persekutuan terbesar (FPB) dari 24, 36, dan 48 adalah 12." },
        { q: "Saat siku menekuk mengambil buku, sendi yang bergerak satu arah itu adalah...", a: "Sendi Engsel", opts: ["Sendi Engsel","Sendi Peluru","Sendi Putar","Sendi Geser"], mapel: "IPAS", explanation: "Sendi engsel di siku dan lutut bekerja satu arah seperti engsel pintu." },
        { q: "Agar tidak cepat kehilangan air di gurun, tumbuhan kaktus beradaptasi dengan...", a: "Daun duri & batang tebal", opts: ["Daun duri & batang tebal","Daun lebar tipis","Akar sangat pendek","Batang berongga udara"], mapel: "IPAS", explanation: "Daun berbentuk duri mengurangi penguapan, sedangkan batang tebal menyimpan cadangan air." },
        { q: "Compare two animals: 'An elephant is ___ than a rabbit.'", a: "bigger", opts: ["bigger","biggest","more big","small"], mapel: "B. Inggris", explanation: "Perbandingan 2 benda (comparative) kata pendek 'big' menjadi 'bigger than'." },
        { q: "Kalimat efektif yang paling hemat dan jelas untuk pengumuman kelas adalah...", a: "Para murid harap berkumpul", opts: ["Para murid harap berkumpul","Para murid-murid harap kumpul","Semua para murid berkumpul","Murid-murid sekalian semua"], mapel: "B. Indonesia", explanation: "Kata 'para' sudah bermakna jamak sehingga tidak boleh diulang menjadi 'para murid-murid'." }
      ],
      // Paket 3
      [
        { q: "Rangkaian listrik yang disusun bercabang sejajar seperti instalasi rumah adalah...", a: "Rangkaian Paralel", opts: ["Rangkaian Paralel","Rangkaian Seri","Rangkaian Campuran","Rangkaian Terbuka"], mapel: "IPAS", explanation: "Pada rangkaian paralel, setiap lampu memiliki jalur arus sendiri sehingga nyalanya terang merata." },
        { q: "Satu lampu kamar padam, tetapi lampu ruang tamu tetap menyala. Ini keunggulan...", a: "Rangkaian Paralel", opts: ["Rangkaian Paralel","Rangkaian Seri","Kabel Tipis","Baterai Lemah"], mapel: "IPAS", explanation: "Karena jalur bercabang, putusnya satu lampu paralel tidak memutus arus lampu lainnya." },
        { q: "Layar mini perahu berbentuk segitiga alas 16 cm dan tinggi 10 cm. Luasnya?", a: "80 cm²", opts: ["26 cm²","52 cm²","80 cm²","160 cm²"], mapel: "Matematika", explanation: "Luas segitiga = 1/2 × 16 × 10 = 8 × 10 = 80 cm²." },
        { q: "Nilai kuis 5 murid adalah 7, 8, 8, 9, dan 8. Rata-rata (mean) nilai mereka?", a: "8", opts: ["7,5","8","8,2","8,5"], mapel: "Matematika", explanation: "Jumlah nilai = 7 + 8 + 8 + 9 + 8 = 40, lalu dibagi 5 murid sehingga rata-ratanya 8." },
        { q: "Bapak Pendidikan Nasional pencetus semboyan 'Tut Wuri Handayani' adalah...", a: "Ki Hajar Dewantara", opts: ["Ki Hajar Dewantara","R.A. Kartini","K.H. Ahmad Dahlan","Moh. Yamin"], mapel: "Pancasila", explanation: "Ki Hajar Dewantara adalah pelopor pendidikan nasional yang hari lahirnya 2 Mei diperingati sebagai Hardiknas." },
        { q: "Lampu merah menyala, ___ semua pengendara harus berhenti. Konjungsi yang tepat?", a: "sehingga", opts: ["sehingga","meskipun","tetapi","sedangkan"], mapel: "B. Indonesia", explanation: "Konjungsi 'sehingga' menyatakan hubungan akibat dari peristiwa sebelumnya." }
      ],
      // Paket 4
      [
        { q: "Deklarasi pendirian ASEAN tahun 1967 ditandatangani oleh 5 negara di kota...", a: "Bangkok, Thailand", opts: ["Bangkok, Thailand","Jakarta, Indonesia","Kuala Lumpur","Manila, Filipina"], mapel: "IPAS", explanation: "Deklarasi Bangkok ditandatangani Indonesia, Malaysia, Singapura, Thailand, dan Filipina." },
        { q: "Read: 'It is raining heavily outside. Don't forget to bring your ...'", a: "umbrella", opts: ["umbrella","sunglasses","pillow","eraser"], mapel: "B. Inggris", explanation: "Saat hujan deras ('raining heavily'), benda yang tepat dibawa adalah 'umbrella' (payung)." },
        { q: "Ungkapan 'Ayah banting tulang demi keluarga' menggunakan makna kata...", a: "Konotatif (Kiasan)", opts: ["Konotatif (Kiasan)","Denotatif (Asli)","Antonim","Akronim"], mapel: "B. Indonesia", explanation: "'Banting tulang' adalah ungkapan bermakna kiasan (konotatif) yang artinya bekerja sangat keras." },
        { q: "Perjalanan karyawisata memakan waktu 3,5 jam. Dalam satuan menit sama dengan...", a: "210 Menit", opts: ["180 Menit","190 Menit","210 Menit","240 Menit"], mapel: "Matematika", explanation: "3 jam = 180 menit ditambah 0,5 jam = 30 menit, sehingga totalnya 210 menit." },
        { q: "Lembaga pemegang kekuasaan kehakiman tertinggi di Indonesia adalah...", a: "Mahkamah Agung (MA)", opts: ["Mahkamah Agung (MA)","DPR","Presiden","BPK"], mapel: "Pancasila", explanation: "Mahkamah Agung (MA) memimpin peradilan tertinggi dan mengadili tingkat kasasi." },
        { q: "Kadal dan ikan pari bertelur di dalam tubuh lalu melahirkannya. Ini disebut...", a: "Ovovivipar", opts: ["Ovovivipar","Ovipar","Vivipar","Fragmentasi"], mapel: "IPAS", explanation: "Hewan ovovivipar menyimpan telur hingga menetas di dalam tubuh induk sebelum dilahirkan." }
      ],
      // Paket 5
      [
        { q: "Malam purnama tiba-tiba gelap karena bumi menghalangi cahaya matahari ke bulan. Ini...", a: "Gerhana Bulan", opts: ["Gerhana Bulan","Gerhana Matahari","Rotasi Bumi","Revolusi Bulan"], mapel: "IPAS", explanation: "Gerhana bulan terjadi saat Matahari–Bumi–Bulan segaris sehingga bulan masuk bayangan bumi." },
        { q: "Waktu yang dibutuhkan bumi untuk satu kali revolusi mengelilingi matahari adalah...", a: "365 1/4 Hari", opts: ["24 Jam","30 Hari","365 1/4 Hari","100 Hari"], mapel: "IPAS", explanation: "Satu revolusi bumi memakan waktu 365 1/4 hari atau 1 tahun kalender Masehi." },
        { q: "Nilai ulangan 7 murid: 6, 7, 8, 8, 8, 9, 10. Nilai yang paling sering muncul (modus)?", a: "8", opts: ["7","8","9","10"], mapel: "Matematika", explanation: "Modus adalah data berfrekuensi tertinggi; nilai 8 muncul 3 kali (paling banyak)." },
        { q: "Paragraf yang kalimat utamanya terletak di awal paragraf disebut paragraf...", a: "Deduktif", opts: ["Deduktif","Induktif","Narasi","Deskriptif"], mapel: "B. Indonesia", explanation: "Paragraf deduktif membuka dengan gagasan umum di awal lalu diikuti kalimat penjelas." },
        { q: "Tari Pendet yang awalnya tarian penyambut tamu berasal dari provinsi...", a: "Bali", opts: ["Bali","Lombok","Jawa Timur","Sulawesi Selatan"], mapel: "Seni", explanation: "Tari Pendet khas Bali dibawakan penari membawa bokor berisi bunga sebagai tanda syukur." },
        { q: "Lagu kebangsaan 'Indonesia Raya' diciptakan oleh komponis pejuang...", a: "W.R. Soepratman", opts: ["W.R. Soepratman","Ismail Marzuki","Kusbini","C. Simanjuntak"], mapel: "Pancasila", explanation: "Wage Rudolf Soepratman pertama kali memainkan Indonesia Raya dengan biola tahun 1928." }
      ]
    ],
    'hebat': [
      // Paket 1
      [
        { q: "Pak Tani mengupas kulit dahan mangga lalu membungkusnya tanah agar berakar. Cara ini...", a: "Mencangkok", opts: ["Mencangkok","Menyetek","Merunduk","Okulasi"], mapel: "IPAS", explanation: "Mencangkok menghasilkan tanaman baru yang cepat berbuah dan sifatnya sama persis dengan induk." },
        { q: "Rata-rata nilai 4 murid adalah 80. Masuk 1 murid baru, rata-rata jadi 82. Nilainya?", a: "90", opts: ["86","88","90","92"], mapel: "Matematika", explanation: "Total 5 murid = 5 × 82 = 410, total 4 murid = 4 × 80 = 320, selisihnya 410 - 320 = 90." },
        { q: "Jika 5 kg beras harganya Rp 60.000, maka uang yang harus dibayar untuk 8 kg beras?", a: "Rp 96.000", opts: ["Rp 84.000","Rp 90.000","Rp 96.000","Rp 100.000"], mapel: "Matematika", explanation: "Harga 1 kg = Rp 60.000 ÷ 5 = Rp 12.000, maka 8 kg = 8 × Rp 12.000 = Rp 96.000." },
        { q: "Bagian surat resmi yang berisi nama instansi, alamat, dan logo di paling atas adalah...", a: "Kop Surat", opts: ["Kop Surat","Salam Pembuka","Tembusan","Lampiran"], mapel: "B. Indonesia", explanation: "Kop surat atau kepala surat menunjukkan identitas resmi lembaga pengirim surat." },
        { q: "Tokoh yang mengusulkan nama 'Pancasila' pada sidang BPUPKI 1 Juni 1945 adalah...", a: "Ir. Soekarno", opts: ["Ir. Soekarno","Prof. Dr. Soepomo","Mr. Moh. Yamin","K.H. Wahid Hasyim"], mapel: "Pancasila", explanation: "Ir. Soekarno memaparkan lima asas dasar negara bernama Pancasila pada 1 Juni 1945." },
        { q: "Planet gas raksasa yang terkenal memiliki cincin es paling jelas dan lebar adalah...", a: "Saturnus", opts: ["Saturnus","Jupiter","Uranus","Neptunus"], mapel: "IPAS", explanation: "Cincin Saturnus tersusun dari miliaran bongkahan es dan batuan yang memantulkan cahaya." }
      ],
      // Paket 2
      [
        { q: "Data nilai: 6, 7, 7, 8, 8, 9, 9, 10. Berapakah nilai tengah (median) data itu?", a: "8", opts: ["7,5","8","8,5","9"], mapel: "Matematika", explanation: "Ada 8 data terurut; median adalah rata-rata data ke-4 dan ke-5 yaitu (8 + 8) ÷ 2 = 8." },
        { q: "Bak air balok berukuran 1 m × 0,8 m × 0,5 m diisi penuh. Volume airnya (liter)?", a: "400 Liter", opts: ["300 Liter","400 Liter","500 Liter","800 Liter"], mapel: "Matematika", explanation: "Volume = 10 dm × 8 dm × 5 dm = 400 dm³ = 400 liter (1 dm³ = 1 liter)." },
        { q: "Serbuk sari bunga mangga jatuh ke putik pohon mangga lain yang sejenis. Penyerbukan...", a: "Silang (Alogami)", opts: ["Silang (Alogami)","Sendiri (Autogami)","Tetangga (Geitonogami)","Bastar"], mapel: "IPAS", explanation: "Penyerbukan silang terjadi antar bunga dari dua pohon berbeda yang masih satu jenis." },
        { q: "Buyer: '___ is this pencil case?' Seller: 'It is twenty thousand rupiahs.'", a: "How much", opts: ["How much","How many","How old","How long"], mapel: "B. Inggris", explanation: "Ungkapan 'How much' digunakan dalam bahasa Inggris untuk menanyakan harga barang." },
        { q: "Kerja sama ekonomi negara ASEAN untuk menghapus hambatan tarif dagang disebut...", a: "AFTA", opts: ["AFTA","SEA Games","Pertukaran Pelajar","ZOPFAN"], mapel: "IPAS", explanation: "AFTA (ASEAN Free Trade Area) adalah kawasan perdagangan bebas antar negara ASEAN." },
        { q: "UUD 1945 disahkan secara resmi sebagai konstitusi negara oleh PPKI pada tanggal...", a: "18 Agustus 1945", opts: ["17 Agustus 1945","18 Agustus 1945","19 Agustus 1945","22 Agustus 1945"], mapel: "Pancasila", explanation: "Sehari setelah Proklamasi, sidang PPKI 18 Agustus 1945 mengesahkan UUD 1945." }
      ],
      // Paket 3
      [
        { q: "Pembangkit Listrik Tenaga Air (PLTA) memanfaatkan urutan perubahan energi...", a: "Air → Turbin → Listrik", opts: ["Air → Turbin → Listrik","Kimia → Listrik","Panas → Gerak → Listrik","Cahaya → Kimia"], mapel: "IPAS", explanation: "Aliran air menggerakkan turbin lalu memutar generator sehingga menghasilkan listrik." },
        { q: "Saat terjadi korsleting di rumah, arus listrik diputus otomatis oleh alat bernama...", a: "Sekring (Fuse)", opts: ["Sekring (Fuse)","Sakelar","Transformator","Dinamo"], mapel: "IPAS", explanation: "Sekring atau MCB memutus aliran listrik seketika saat arus berlebih demi mencegah kebakaran." },
        { q: "Dina membuat kotak kado kubus berusuk 5 cm. Luas kertas karton pembungkusnya?", a: "150 cm²", opts: ["100 cm²","125 cm²","150 cm²","175 cm²"], mapel: "Matematika", explanation: "Kubus punya 6 sisi persegi; luas permukaan = 6 × (5 × 5) = 6 × 25 = 150 cm²." },
        { q: "Berapakah hasil sederhana dari perkalian pecahan 3/8 × 4/9?", a: "1/6", opts: ["1/6","1/4","7/17","2/9"], mapel: "Matematika", explanation: "Kalikan 3×4 = 12 dan 8×9 = 72, lalu sederhanakan 12/72 (dibagi 12) menjadi 1/6." },
        { q: "Peristiwa Rengasdengklok terjadi karena golongan muda mendesak percepatan...", a: "Waktu Proklamasi", opts: ["Waktu Proklamasi","Pemilihan Menteri","Pencetakan Uang","Nama Ibu Kota"], mapel: "IPAS", explanation: "Golongan muda menginginkan proklamasi segera dilakukan tanpa menunggu janji Jepang." },
        { q: "Menumpuknya gas rumah kaca akibat asap kendaraan dan pembakaran hutan memicu...", a: "Pemanasan Global", opts: ["Pemanasan Global","Zaman Es","Tsunami","Gempa Bumi"], mapel: "IPAS", explanation: "Gas karbon memerangkap panas matahari di atmosfer sehingga suhu rata-rata bumi naik." }
      ],
      // Paket 4
      [
        { q: "Perundingan diplomasi Indonesia–Belanda di atas kapal perang AS disebut Perjanjian...", a: "Renville", opts: ["Renville","Linggarjati","Roem-Royen","KMB"], mapel: "IPAS", explanation: "Perjanjian Renville (1948) dinamai sesuai nama kapal perang USS Renville tempat sidang." },
        { q: "Panglima Besar TNI yang memimpin perang gerilya walau sedang sakit paru-paru adalah...", a: "Jenderal Soedirman", opts: ["Jenderal Soedirman","Jenderal Ahmad Yani","Bung Tomo","Gatot Soebroto"], mapel: "Pancasila", explanation: "Jenderal Soedirman rela ditandu menyusuri hutan demi mempertahankan kemerdekaan RI." },
        { q: "Kalimat 'Gunung Semeru berada di Jawa Timur' dapat dibuktikan data, sehingga berupa...", a: "Fakta", opts: ["Fakta","Opini","Majas","Fiksi"], mapel: "B. Indonesia", explanation: "Fakta adalah informasi objektif yang benar-benar terjadi dan dapat diverifikasi." },
        { q: "Read: 'Look at the dark clouds! I think it is ___ rain soon.'", a: "going to", opts: ["going to","went to","gone to","goes to"], mapel: "B. Inggris", explanation: "Pola 'is going to + verb-1' dipakai untuk memprediksi kejadian dekat berdasarkan tanda." },
        { q: "Kalimat 'Menurutku, jus mangga lebih enak dari jus alpukat' termasuk pernyataan...", a: "Opini", opts: ["Opini","Fakta","Berita Baku","Instruksi"], mapel: "B. Indonesia", explanation: "Opini adalah pendapat pribadi yang belum tentu sama menurut orang lain." },
        { q: "Lembaga negara yang berwenang menguji undang-undang terhadap UUD 1945 adalah...", a: "Mahkamah Konstitusi", opts: ["Mahkamah Konstitusi","Mahkamah Agung","Komisi Yudisial","DPR"], mapel: "Pancasila", explanation: "Mahkamah Konstitusi (MK) menjaga agar setiap UU sejalan dengan konstitusi UUD 1945." }
      ],
      // Paket 5
      [
        { q: "Ibu menaburkan ragi pada singkong rebus hingga menjadi tapai manis. Proses ini...", a: "Fermentasi", opts: ["Fermentasi","Sterilisasi","Pasteurisasi","Kristalisasi"], mapel: "IPAS", explanation: "Fermentasi memanfaatkan mikroorganisme seperti ragi untuk mengubah zat makanan secara alami." },
        { q: "Lapisan ozon di atmosfer sangat penting karena menyaring bahaya...", a: "Sinar Ultraviolet (UV)", opts: ["Sinar Ultraviolet (UV)","Hantaman Asteroid","Angin Puting Beliung","Gempa Tektonik"], mapel: "IPAS", explanation: "Lapisan ozon menahan radiasi sinar UV berlebih agar kulit dan ekosistem bumi terlindungi." },
        { q: "Teks yang memaparkan informasi dan pengetahuan faktual secara runtut disebut teks...", a: "Eksposisi", opts: ["Eksposisi","Dongeng","Puisi","Pantun"], mapel: "B. Indonesia", explanation: "Teks eksposisi bertujuan menambah wawasan pembaca melalui paparan data yang jelas." },
        { q: "Di koperasi, harga 3 buku tulis Rp 12.000. Jika Rina membeli 7 buku yang sama?", a: "Rp 28.000", opts: ["Rp 24.000","Rp 26.000","Rp 28.000","Rp 32.000"], mapel: "Matematika", explanation: "Harga 1 buku = Rp 12.000 ÷ 3 = Rp 4.000, sehingga 7 buku = 7 × Rp 4.000 = Rp 28.000." },
        { q: "Membawa botol minum sendiri untuk mengurangi sampah plastik menerapkan prinsip...", a: "Reduce (Mengurangi)", opts: ["Reduce (Mengurangi)","Recycle (Daur Ulang)","Reboisasi","Reformasi"], mapel: "IPAS", explanation: "Dalam prinsip 3R, Reduce berarti mengurangi timbulan sampah sejak awal pemakaian." },
        { q: "Cita-cita bangsa Indonesia (merdeka, bersatu, berdaulat, adil, dan makmur) ada di Pembukaan UUD 1945 alinea ke...", a: "2", opts: ["1","2","3","4"], mapel: "Pancasila", explanation: "Alinea ke-2 Pembukaan UUD 1945 memuat cita-cita negara merdeka, bersatu, berdaulat, adil, dan makmur." }
      ]
    ]
  }
};

/**
 * Array datar untuk kompatibilitas mundur jika ada modul yang memanggil QUESTION_BANK['fase-a']
 */
export const QUESTION_BANK = {
  'fase-a': flattenFase('fase-a'),
  'fase-b': flattenFase('fase-b'),
  'fase-c': flattenFase('fase-c')
};

function flattenFase(fase) {
  const faseObj = TIERED_QUESTION_BANK[fase];
  if (!faseObj) return [];
  const list = [];
  ['mudah', 'sedang', 'hebat'].forEach(tingkat => {
    (faseObj[tingkat] || []).forEach(packet => {
      list.push(...packet);
    });
  });
  return list;
}

/**
 * Pengacakan Fisher-Yates yang adil tanpa bias urutan.
 * @template T
 * @param {T[]} items
 * @returns {T[]}
 */
function fisherYatesShuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Mengambil soal acak atau per paket dari jenjang dan tingkat yang dipilih.
 * Mendukung filter mapel dan dek anti-ulang (excludeKeys) secara opsional.
 * @param {string} fase - 'fase-a' | 'fase-b' | 'fase-c'
 * @param {string} tingkat - 'mudah' | 'sedang' | 'hebat' | 'all'
 * @param {number|string} paket - 1..5 atau 'all'
 * @param {number} count - jumlah soal
 * @param {{ mapel?: string, excludeKeys?: Set<string> | string[] }} [opts]
 */
export function getQuestionsByFilter(fase = 'fase-b', tingkat = 'sedang', paket = 'all', count = 10, opts = {}) {
  const faseData = TIERED_QUESTION_BANK[fase] || TIERED_QUESTION_BANK['fase-b'];
  const safeOpts = opts && typeof opts === 'object' ? opts : {};
  let pool = [];

  const targetTingkat = (tingkat === 'all' || !faseData[tingkat])
    ? ['mudah', 'sedang', 'hebat']
    : [tingkat];

  targetTingkat.forEach(t => {
    const packets = faseData[t] || [];
    if (paket === 'all' || paket === 0 || paket === '0') {
      packets.forEach(p => pool.push(...p));
    } else {
      const pIdx = Math.max(0, Math.min(packets.length - 1, parseInt(paket, 10) - 1));
      if (packets[pIdx]) {
        pool.push(...packets[pIdx]);
      }
    }
  });

  if (pool.length === 0) {
    pool = QUESTION_BANK[fase] || QUESTION_BANK['fase-b'];
  }

  // Filter opsional berdasarkan mata pelajaran (fallback mulus ke semua mapel bila kosong)
  const wantedMapel = typeof safeOpts.mapel === 'string' ? safeOpts.mapel.trim() : '';
  if (wantedMapel && wantedMapel.toLowerCase() !== 'all') {
    const lowerWanted = wantedMapel.toLowerCase();
    const filtered = pool.filter(item => String(item.mapel || '').toLowerCase() === lowerWanted);
    if (filtered.length > 0) {
      pool = filtered;
    }
  }

  // Prioritaskan soal yang belum pernah ditanyakan (dek anti-ulang)
  let excludeSet = null;
  if (safeOpts.excludeKeys instanceof Set) {
    excludeSet = safeOpts.excludeKeys;
  } else if (Array.isArray(safeOpts.excludeKeys)) {
    excludeSet = new Set(safeOpts.excludeKeys);
  }

  let ordered;
  if (excludeSet && excludeSet.size > 0) {
    const unasked = [];
    const asked = [];
    for (const item of pool) {
      if (excludeSet.has(item.q) || excludeSet.has(`${item.q}::${item.a}`)) {
        asked.push(item);
      } else {
        unasked.push(item);
      }
    }
    ordered = [...fisherYatesShuffle(unasked), ...fisherYatesShuffle(asked)];
  } else {
    ordered = fisherYatesShuffle(pool);
  }

  const safeCount = Math.max(0, Number.isFinite(Number(count)) ? Number(count) : 10);
  const defaultMapel = fase === 'fase-a' ? 'B. Indonesia' : 'IPAS';

  return ordered.slice(0, safeCount).map(item => ({
    q: item.q,
    a: item.a,
    opts: fisherYatesShuffle(item.opts),
    mapel: item.mapel || defaultMapel,
    explanation: item.explanation || ''
  }));
}

export function getRandomQuestions(fase = 'fase-b', count = 10) {
  return getQuestionsByFilter(fase, 'sedang', 'all', count);
}

function makeWordPack(pkg) {
  return {
    topic: pkg.topic,
    themeIcon: pkg.themeIcon,
    gridSize: pkg.gridSize,
    clues: pkg.clues,
    red: pkg.red,
    blue: pkg.blue,
    words: pkg.red.words,
    grid: pkg.red.grid,
    solutions: pkg.red.solutions
  };
}

// ════════════════════════════════════════════════════════════════════════════
// 15 SET KATA UNIK BERJENJANG UNTUK CARI KATA RAKSASA (5 PAKET × 3 FASE)
// Setiap grid didistribusikan merata ke baris tengah & bawah (Lower-70% IFP)
// ════════════════════════════════════════════════════════════════════════════
export const WORD_SETS_BY_FASE = {
  'fase-a': [
    makeWordPack({
      topic: "Paket 1: Benda di Sekitar (Kelas 1–2)",
      themeIcon: "🎒",
      gridSize: 7,
      clues: {
        "BUKU": "Kumpulan lembar kertas tempat kita membaca cerita atau mencatat",
        "MEJA": "Perabot berkaki empat untuk meletakkan alat tulis saat belajar",
        "TAS": "Wadah yang digendong di punggung untuk membawa perlengkapan sekolah",
        "BOLA": "Benda bulat yang ditendang atau dilempar saat berolahraga",
        "PENA": "Alat tulis bertinta yang digunakan untuk menulis di kertas",
        "TOPI": "Penutup kepala yang dipakai saat upacara agar tidak kepanasan",
        "JAM": "Alat penunjuk waktu yang memiliki jarum angka dan berdetak",
        "PENSIL": "Alat tulis berujung grafit yang tulisannya bisa dihapus karet"
      },
      red: {
        words: ["BUKU","MEJA","TAS","BOLA"],
        grid: [
          ["M","R","E","E","N","M","T"],
          ["W","F","N","P","H","D","A"],
          ["B","U","K","U","C","Z","S"],
          ["D","D","P","T","P","B","L"],
          ["R","D","E","P","N","O","Y"],
          ["M","E","J","A","G","L","D"],
          ["I","M","P","L","M","A","F"]
        ],
        solutions: {
          "BUKU": { r1: 2, c1: 0, r2: 2, c2: 3 },
          "MEJA": { r1: 5, c1: 0, r2: 5, c2: 3 },
          "TAS": { r1: 0, c1: 6, r2: 2, c2: 6 },
          "BOLA": { r1: 3, c1: 5, r2: 6, c2: 5 }
        }
      },
      blue: {
        words: ["PENA","TOPI","JAM","PENSIL"],
        grid: [
          ["U","J","A","M","L","E","B"],
          ["N","W","W","I","P","F","R"],
          ["T","T","K","N","E","W","G"],
          ["H","G","H","F","N","R","T"],
          ["C","B","C","A","S","U","O"],
          ["L","H","Y","O","I","B","P"],
          ["P","E","N","A","L","Z","I"]
        ],
        solutions: {
          "PENA": { r1: 6, c1: 0, r2: 6, c2: 3 },
          "TOPI": { r1: 3, c1: 6, r2: 6, c2: 6 },
          "JAM": { r1: 0, c1: 1, r2: 0, c2: 3 },
          "PENSIL": { r1: 1, c1: 4, r2: 6, c2: 4 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 2: Anggota Tubuh (Kelas 1–2)",
      themeIcon: "🖐️",
      gridSize: 7,
      clues: {
        "MATA": "Indra di wajah yang digunakan untuk melihat warna dan benda",
        "KAKI": "Anggota tubuh bagian bawah untuk berjalan, berlari, dan melompat",
        "PIPI": "Bagian wajah di kanan dan kiri hidung yang tampak saat tersenyum",
        "GIGI": "Bagian putih keras di dalam mulut untuk mengunyah makanan",
        "DADA": "Bagian tubuh depan tempat jantung dan paru-paru terlindungi",
        "LIDAH": "Indra di dalam mulut yang mengecap rasa manis, asin, dan asam",
        "KUKU": "Lapisan keras di ujung jari yang harus dipotong agar bersih",
        "LEHER": "Bagian tubuh yang menghubungkan kepala dengan bahu"
      },
      red: {
        words: ["MATA","KAKI","PIPI","GIGI"],
        grid: [
          ["K","K","H","C","F","M","U"],
          ["G","C","S","G","L","O","I"],
          ["H","J","J","J","T","K","M"],
          ["K","J","O","U","A","G","A"],
          ["D","O","P","I","P","I","T"],
          ["K","A","K","I","E","G","A"],
          ["T","S","L","A","S","I","C"]
        ],
        solutions: {
          "MATA": { r1: 2, c1: 6, r2: 5, c2: 6 },
          "KAKI": { r1: 5, c1: 0, r2: 5, c2: 3 },
          "PIPI": { r1: 4, c1: 2, r2: 4, c2: 5 },
          "GIGI": { r1: 3, c1: 5, r2: 6, c2: 5 }
        }
      },
      blue: {
        words: ["DADA","LIDAH","KUKU","LEHER"],
        grid: [
          ["D","R","B","H","K","T","C"],
          ["A","O","J","D","K","S","W"],
          ["D","E","L","I","D","A","H"],
          ["A","T","Z","M","U","U","K"],
          ["J","W","N","K","A","H","U"],
          ["L","E","H","E","R","H","K"],
          ["Y","G","M","W","H","U","U"]
        ],
        solutions: {
          "DADA": { r1: 0, c1: 0, r2: 3, c2: 0 },
          "LIDAH": { r1: 2, c1: 2, r2: 2, c2: 6 },
          "KUKU": { r1: 3, c1: 6, r2: 6, c2: 6 },
          "LEHER": { r1: 5, c1: 0, r2: 5, c2: 4 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 3: Hewan Peliharaan (Kelas 1–2)",
      themeIcon: "🐾",
      gridSize: 7,
      clues: {
        "AYAM": "Unggas berkaki dua yang berkokok di pagi hari dan bertelur",
        "IKAN": "Hewan bersirip yang bernapas dengan insang dan berenang di air",
        "KUDA": "Hewan berkaki empat yang berlari kencang dan menarik delman",
        "SAPI": "Hewan ternak pemakan rumput yang menghasilkan susu segar",
        "BEBEK": "Unggas berparuh lebar yang suka berenang dan bersuara kwek-kwek",
        "KUCING": "Hewan berbulu lembut berkaki empat yang suka mengeong",
        "KATAK": "Hewan amfibi yang melompat lincah di dekat kolam saat hujan",
        "BURUNG": "Hewan bersayap dan berbulu yang bisa terbang tinggi di langit"
      },
      red: {
        words: ["AYAM","IKAN","KUDA","SAPI"],
        grid: [
          ["L","T","Y","E","P","T","F"],
          ["H","R","A","D","R","J","K"],
          ["K","U","D","A","F","S","I"],
          ["I","K","A","N","A","A","I"],
          ["P","Z","B","J","Y","P","I"],
          ["C","T","B","M","A","I","E"],
          ["N","W","S","N","M","M","U"]
        ],
        solutions: {
          "AYAM": { r1: 3, c1: 4, r2: 6, c2: 4 },
          "IKAN": { r1: 3, c1: 0, r2: 3, c2: 3 },
          "KUDA": { r1: 2, c1: 0, r2: 2, c2: 3 },
          "SAPI": { r1: 2, c1: 5, r2: 5, c2: 5 }
        }
      },
      blue: {
        words: ["BEBEK","KUCING","KATAK","BURUNG"],
        grid: [
          ["K","J","O","Z","B","U","K"],
          ["B","G","P","H","T","S","U"],
          ["E","N","O","H","C","I","C"],
          ["B","F","U","Z","E","B","I"],
          ["E","G","P","G","P","M","N"],
          ["K","B","U","R","U","N","G"],
          ["K","A","T","A","K","A","D"]
        ],
        solutions: {
          "BEBEK": { r1: 1, c1: 0, r2: 5, c2: 0 },
          "KUCING": { r1: 0, c1: 6, r2: 5, c2: 6 },
          "KATAK": { r1: 6, c1: 0, r2: 6, c2: 4 },
          "BURUNG": { r1: 5, c1: 1, r2: 5, c2: 6 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 4: Nama Buah Segar (Kelas 1–2)",
      themeIcon: "🍎",
      gridSize: 7,
      clues: {
        "APEL": "Buah bulat berkulit merah atau hijau dengan daging renyah dan manis",
        "JERUK": "Buah berwarna oranye kaya vitamin C yang rasanya manis segar",
        "MELON": "Buah bulat besar berkulit jaring dengan daging hijau lembut",
        "SALAK": "Buah khas Indonesia berkulit cokelat bersisik seperti ular",
        "NANAS": "Buah berwarna kuning bermahkota daun berduri di bagian atasnya",
        "PISANG": "Buah lonjong berkulit kuning yang disukai monyet dan bergizi",
        "JAMBU": "Buah segar yang ada jenis air dan bijinya, kaya vitamin C",
        "MANGGA": "Buah tropis berdaging kuning oranye yang harum dan berbiji pipih"
      },
      red: {
        words: ["APEL","JERUK","MELON","SALAK"],
        grid: [
          ["S","O","J","A","E","G","M"],
          ["A","F","K","A","C","K","P"],
          ["L","J","E","R","U","K","M"],
          ["A","F","M","P","I","W","E"],
          ["K","T","Z","Y","R","G","L"],
          ["I","O","Y","R","U","O","O"],
          ["J","A","P","E","L","M","N"]
        ],
        solutions: {
          "APEL": { r1: 6, c1: 1, r2: 6, c2: 4 },
          "JERUK": { r1: 2, c1: 1, r2: 2, c2: 5 },
          "MELON": { r1: 2, c1: 6, r2: 6, c2: 6 },
          "SALAK": { r1: 0, c1: 0, r2: 4, c2: 0 }
        }
      },
      blue: {
        words: ["NANAS","PISANG","JAMBU","MANGGA"],
        grid: [
          ["T","R","B","T","F","P","H"],
          ["W","J","G","A","E","I","J"],
          ["N","A","N","A","S","S","A"],
          ["J","I","D","G","T","A","M"],
          ["S","Z","Y","N","D","N","B"],
          ["U","S","Y","N","S","G","U"],
          ["M","A","N","G","G","A","N"]
        ],
        solutions: {
          "NANAS": { r1: 2, c1: 0, r2: 2, c2: 4 },
          "PISANG": { r1: 0, c1: 5, r2: 5, c2: 5 },
          "JAMBU": { r1: 1, c1: 6, r2: 5, c2: 6 },
          "MANGGA": { r1: 6, c1: 0, r2: 6, c2: 5 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 5: Warna & Adab Baik (Kelas 1–2)",
      themeIcon: "🎨",
      gridSize: 7,
      clues: {
        "MERAH": "Warna bagian atas bendera Indonesia yang melambangkan keberanian",
        "PUTIH": "Warna awan cerah dan bagian bawah bendera kita yang berarti suci",
        "HIJAU": "Warna daun segar dan rumput subur di halaman sekolah",
        "BIRU": "Warna langit cerah di siang hari dan air laut yang dalam",
        "KUNING": "Warna cerah seperti buah lemon, bunga matahari, dan bintang",
        "BERSIH": "Keadaan bebas dari kotoran dan sampah sehingga terasa nyaman",
        "RAPI": "Tertata teratur pada tempatnya, seperti seragam dan meja belajar",
        "SOPAN": "Sikap hormat dan berbicara santun kepada orang tua serta guru"
      },
      red: {
        words: ["MERAH","PUTIH","HIJAU","BIRU"],
        grid: [
          ["G","E","Y","B","I","R","U"],
          ["U","M","H","D","R","H","S"],
          ["N","E","E","O","M","I","U"],
          ["K","R","G","B","N","J","C"],
          ["C","A","D","U","A","A","E"],
          ["H","H","E","F","E","U","T"],
          ["P","U","T","I","H","E","M"]
        ],
        solutions: {
          "MERAH": { r1: 1, c1: 1, r2: 5, c2: 1 },
          "PUTIH": { r1: 6, c1: 0, r2: 6, c2: 4 },
          "HIJAU": { r1: 1, c1: 5, r2: 5, c2: 5 },
          "BIRU": { r1: 0, c1: 3, r2: 0, c2: 6 }
        }
      },
      blue: {
        words: ["KUNING","BERSIH","RAPI","SOPAN"],
        grid: [
          ["K","U","N","I","N","G","N"],
          ["F","R","M","G","S","L","E"],
          ["O","A","G","P","O","Y","H"],
          ["U","P","W","G","P","K","U"],
          ["U","I","C","G","A","P","E"],
          ["A","H","P","E","N","G","F"],
          ["B","E","R","S","I","H","B"]
        ],
        solutions: {
          "KUNING": { r1: 0, c1: 0, r2: 0, c2: 5 },
          "BERSIH": { r1: 6, c1: 0, r2: 6, c2: 5 },
          "RAPI": { r1: 1, c1: 1, r2: 4, c2: 1 },
          "SOPAN": { r1: 1, c1: 4, r2: 5, c2: 4 }
        }
      }
    })
  ],
  'fase-b': [
    makeWordPack({
      topic: "Paket 1: Ekosistem & Lingkungan (Kelas 3–4)",
      themeIcon: "🌿",
      gridSize: 8,
      clues: {
        "POHON": "Tumbuhan berkayu tinggi yang memberi keteduhan dan oksigen",
        "TANAH": "Lapisan bumi tempat akar tumbuhan menancap dan menyerap hara",
        "HEWAN": "Makhluk hidup yang dapat bergerak aktif mencari makanannya",
        "SUNGAI": "Aliran air tawar alami yang mengalir dari gunung menuju laut",
        "DANAU": "Cekungan luas di daratan yang digenangi air tawar tenang",
        "UDARA": "Campuran gas tak terlihat yang selalu kita hirup untuk bernapas",
        "RUMPUT": "Tumbuhan pendek berdaun sempit yang tumbuh di lapangan hijau",
        "HUTAN": "Kawasan luas penuh pepohonan lebat yang menjadi paru-paru dunia",
        "BATU": "Benda padat alami yang keras dan banyak ditemukan di pegunungan",
        "MATAHARI": "Bintang terdekat yang menjadi sumber panas dan cahaya utama bumi"
      },
      red: {
        words: ["POHON","TANAH","HEWAN","SUNGAI","DANAU"],
        grid: [
          ["R","A","R","P","G","I","W","C"],
          ["A","P","H","D","P","T","E","L"],
          ["T","O","B","H","S","I","S","S"],
          ["C","H","D","A","N","A","U","U"],
          ["J","O","J","G","R","D","B","N"],
          ["R","N","W","G","J","U","L","G"],
          ["C","H","T","A","N","A","H","A"],
          ["U","F","H","E","W","A","N","I"]
        ],
        solutions: {
          "POHON": { r1: 1, c1: 1, r2: 5, c2: 1 },
          "TANAH": { r1: 6, c1: 2, r2: 6, c2: 6 },
          "HEWAN": { r1: 7, c1: 2, r2: 7, c2: 6 },
          "SUNGAI": { r1: 2, c1: 7, r2: 7, c2: 7 },
          "DANAU": { r1: 3, c1: 2, r2: 3, c2: 6 }
        }
      },
      blue: {
        words: ["UDARA","RUMPUT","HUTAN","BATU","MATAHARI"],
        grid: [
          ["L","M","S","G","L","F","O","A"],
          ["I","A","N","S","U","R","O","N"],
          ["R","T","B","A","T","U","J","Z"],
          ["H","A","I","U","C","M","G","D"],
          ["U","H","H","L","C","P","J","P"],
          ["T","A","C","N","S","U","N","L"],
          ["A","R","A","T","D","T","K","J"],
          ["N","I","J","U","D","A","R","A"]
        ],
        solutions: {
          "UDARA": { r1: 7, c1: 3, r2: 7, c2: 7 },
          "RUMPUT": { r1: 1, c1: 5, r2: 6, c2: 5 },
          "HUTAN": { r1: 3, c1: 0, r2: 7, c2: 0 },
          "BATU": { r1: 2, c1: 2, r2: 2, c2: 5 },
          "MATAHARI": { r1: 0, c1: 1, r2: 7, c2: 1 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 2: Wujud Zat & Benda (Kelas 3–4)",
      themeIcon: "💧",
      gridSize: 8,
      clues: {
        "PADAT": "Wujud benda yang bentuk dan volumenya tetap, seperti kayu",
        "CAIR": "Wujud benda yang mengalir dan bentuknya mengikuti wadahnya",
        "MENGUAP": "Perubahan wujud cair menjadi gas saat air dipanaskan hingga habis",
        "BEKU": "Keadaan air yang mengeras menjadi es di dalam lemari pendingin",
        "EMBUN": "Titik-titik air pagi di daun hasil pendinginan udara malam",
        "GAS": "Wujud zat yang mengisi seluruh ruangan, seperti isi balon",
        "MENCAIR": "Perubahan wujud es padat menjadi air karena terkena panas",
        "SUBLIM": "Perubahan wujud padat langsung menjadi gas seperti kapur barus",
        "UAP": "Wujud air berbentuk gas putih yang keluar dari ketel mendidih",
        "SUHU": "Ukuran tingkat panas atau dingin suatu benda yang diukur termometer"
      },
      red: {
        words: ["PADAT","CAIR","MENGUAP","BEKU","EMBUN"],
        grid: [
          ["U","W","B","F","H","O","N","U"],
          ["B","W","U","P","C","J","A","P"],
          ["E","N","N","K","J","H","K","A"],
          ["M","E","N","G","U","A","P","D"],
          ["B","W","K","C","H","D","M","A"],
          ["U","I","Y","A","P","D","P","T"],
          ["N","U","M","I","B","E","K","U"],
          ["D","J","E","R","M","R","F","W"]
        ],
        solutions: {
          "PADAT": { r1: 1, c1: 7, r2: 5, c2: 7 },
          "CAIR": { r1: 4, c1: 3, r2: 7, c2: 3 },
          "MENGUAP": { r1: 3, c1: 0, r2: 3, c2: 6 },
          "BEKU": { r1: 6, c1: 4, r2: 6, c2: 7 },
          "EMBUN": { r1: 2, c1: 0, r2: 6, c2: 0 }
        }
      },
      blue: {
        words: ["GAS","MENCAIR","SUBLIM","UAP","SUHU"],
        grid: [
          ["M","W","C","M","R","Z","I","K"],
          ["E","F","A","G","G","Y","J","C"],
          ["N","I","B","L","J","C","H","S"],
          ["C","O","W","W","F","G","I","P"],
          ["A","M","G","F","O","T","L","O"],
          ["I","A","A","S","U","H","U","N"],
          ["R","N","S","U","B","L","I","M"],
          ["E","U","A","P","Y","O","N","I"]
        ],
        solutions: {
          "GAS": { r1: 4, c1: 2, r2: 6, c2: 2 },
          "MENCAIR": { r1: 0, c1: 0, r2: 6, c2: 0 },
          "SUBLIM": { r1: 6, c1: 2, r2: 6, c2: 7 },
          "UAP": { r1: 7, c1: 1, r2: 7, c2: 3 },
          "SUHU": { r1: 5, c1: 3, r2: 5, c2: 6 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 3: Budaya Nusantara (Kelas 3–4)",
      themeIcon: "🥁",
      gridSize: 8,
      clues: {
        "BATIK": "Kain bermotif indah khas Indonesia yang digambar memakai malam",
        "JOGLO": "Rumah adat beratap limas megah khas Jawa Tengah dan Yogyakarta",
        "ANGKLUNG": "Alat musik bambu dari Jawa Barat yang berbunyi saat digoyang",
        "TARI": "Seni gerak tubuh berirama yang mencerminkan budaya daerah",
        "SONGKET": "Kain tradisional mewah berbenang emas khas Palembang dan Melayu",
        "GAMELAN": "Seperangkat alat musik tradisional Jawa dan Bali seperti gong",
        "KERIS": "Senjata tradisional berbilah lekuk yang menjadi warisan budaya",
        "KEBAYA": "Busana tradisional perempuan Indonesia yang dipadukan kain jarik",
        "REOG": "Kesenian tradisional berkepala singa berhias bulu merak dari Ponorogo",
        "TENUN": "Kerajinan kain tradisional yang dibuat dengan menyilangkan benang"
      },
      red: {
        words: ["BATIK","JOGLO","ANGKLUNG","TARI","SONGKET"],
        grid: [
          ["K","W","C","U","W","Y","Y","T"],
          ["G","E","U","R","J","S","M","A"],
          ["C","J","O","G","L","O","P","R"],
          ["B","K","E","O","O","W","J","I"],
          ["A","N","G","K","L","U","N","G"],
          ["T","F","L","T","R","U","T","T"],
          ["I","S","O","N","G","K","E","T"],
          ["K","I","W","I","F","L","H","F"]
        ],
        solutions: {
          "BATIK": { r1: 3, c1: 0, r2: 7, c2: 0 },
          "JOGLO": { r1: 2, c1: 1, r2: 2, c2: 5 },
          "ANGKLUNG": { r1: 4, c1: 0, r2: 4, c2: 7 },
          "TARI": { r1: 0, c1: 7, r2: 3, c2: 7 },
          "SONGKET": { r1: 6, c1: 1, r2: 6, c2: 7 }
        }
      },
      blue: {
        words: ["GAMELAN","KERIS","KEBAYA","REOG","TENUN"],
        grid: [
          ["G","A","M","E","L","A","N","N"],
          ["I","J","Y","K","J","M","Y","Y"],
          ["N","Y","K","U","C","T","W","K"],
          ["J","D","F","R","K","E","F","K"],
          ["D","L","P","E","T","N","O","E"],
          ["N","F","M","O","R","U","U","R"],
          ["P","M","A","G","I","N","R","I"],
          ["K","E","B","A","Y","A","K","S"]
        ],
        solutions: {
          "GAMELAN": { r1: 0, c1: 0, r2: 0, c2: 6 },
          "KERIS": { r1: 3, c1: 7, r2: 7, c2: 7 },
          "KEBAYA": { r1: 7, c1: 0, r2: 7, c2: 5 },
          "REOG": { r1: 3, c1: 3, r2: 6, c2: 3 },
          "TENUN": { r1: 2, c1: 5, r2: 6, c2: 5 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 4: Gaya & Energi (Kelas 3–4)",
      themeIcon: "🧲",
      gridSize: 8,
      clues: {
        "MAGNET": "Benda berkutub utara-selatan yang mampu menarik besi dan baja",
        "PEGAS": "Gaya lentur pada karet ketapel atau per kasur yang memantul",
        "TARIK": "Gaya menggerakkan benda agar mendekat ke arah tubuh kita",
        "PANAS": "Bentuk energi yang membuat air mendidih dan setrika menghangat",
        "GERAK": "Perpindahan posisi suatu benda dari satu tempat ke tempat lain",
        "GESEK": "Gaya penghambat antara dua permukaan kasar agar ban tidak licin",
        "LISTRIK": "Energi yang mengalir melalui kabel untuk menyalakan lampu rumah",
        "CAHAYA": "Energi pancaran terang yang merambat lurus dan menembus kaca bening",
        "KINETIK": "Nama lain energi yang dimiliki benda saat sedang melaju cepat",
        "DORONG": "Gaya menekan benda agar menjauh, seperti menggeser meja kelas"
      },
      red: {
        words: ["MAGNET","PEGAS","TARIK","PANAS","GERAK"],
        grid: [
          ["Y","T","W","F","O","I","K","C"],
          ["C","A","O","H","P","Y","A","B"],
          ["A","R","B","P","O","D","D","F"],
          ["G","I","W","E","J","W","E","G"],
          ["E","K","C","G","D","Y","R","T"],
          ["R","M","M","A","G","N","E","T"],
          ["A","J","O","S","Z","C","J","H"],
          ["K","Y","P","A","N","A","S","W"]
        ],
        solutions: {
          "MAGNET": { r1: 5, c1: 2, r2: 5, c2: 7 },
          "PEGAS": { r1: 2, c1: 3, r2: 6, c2: 3 },
          "TARIK": { r1: 0, c1: 1, r2: 4, c2: 1 },
          "PANAS": { r1: 7, c1: 2, r2: 7, c2: 6 },
          "GERAK": { r1: 3, c1: 0, r2: 7, c2: 0 }
        }
      },
      blue: {
        words: ["GESEK","LISTRIK","CAHAYA","KINETIK","DORONG"],
        grid: [
          ["B","J","H","L","L","J","Z","W"],
          ["S","C","P","I","I","D","U","M"],
          ["T","A","G","E","S","E","K","I"],
          ["O","H","Y","L","T","I","U","L"],
          ["L","A","D","O","R","O","N","G"],
          ["I","Y","C","A","I","J","N","O"],
          ["K","A","M","O","K","I","F","J"],
          ["B","K","I","N","E","T","I","K"]
        ],
        solutions: {
          "GESEK": { r1: 2, c1: 2, r2: 2, c2: 6 },
          "LISTRIK": { r1: 0, c1: 4, r2: 6, c2: 4 },
          "CAHAYA": { r1: 1, c1: 1, r2: 6, c2: 1 },
          "KINETIK": { r1: 7, c1: 1, r2: 7, c2: 7 },
          "DORONG": { r1: 4, c1: 2, r2: 4, c2: 7 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 5: Tumbuhan & Hijau Daun (Kelas 3–4)",
      themeIcon: "🌱",
      gridSize: 8,
      clues: {
        "AKAR": "Bagian tumbuhan di dalam tanah yang menyerap air dan mineral",
        "BATANG": "Bagian penopang tumbuhan yang menyalurkan air menuju ranting",
        "DAUN": "Bagian hijau tumbuhan tempat berlangsungnya proses fotosintesis",
        "KLOROFIL": "Zat hijau alami yang menangkap sinar matahari untuk memasak makanan",
        "SERBUK": "Butiran halus sari dari benang sari yang membantu penyerbukan",
        "BUNGA": "Bagian indah tumbuhan yang menjadi alat perkembangbiakan biji",
        "BUAH": "Bagian tumbuhan berdaging yang melindungi biji di dalamnya",
        "STOMATA": "Mulut kecil di permukaan daun tempat keluar masuknya udara",
        "TUNAS": "Bakal tumbuhan baru yang muncul dari pangkal pisang atau bambu",
        "PUTIK": "Alat kelamin betina di tengah bunga yang menerima serbuk sari"
      },
      red: {
        words: ["AKAR","BATANG","DAUN","KLOROFIL","SERBUK"],
        grid: [
          ["H","C","B","M","R","O","L","U"],
          ["D","F","F","S","U","O","O","O"],
          ["O","A","B","A","T","A","N","G"],
          ["D","K","H","F","D","W","B","Z"],
          ["A","A","P","E","S","T","G","N"],
          ["U","R","Z","H","S","C","O","Z"],
          ["N","H","S","E","R","B","U","K"],
          ["K","L","O","R","O","F","I","L"]
        ],
        solutions: {
          "AKAR": { r1: 2, c1: 1, r2: 5, c2: 1 },
          "BATANG": { r1: 2, c1: 2, r2: 2, c2: 7 },
          "DAUN": { r1: 3, c1: 0, r2: 6, c2: 0 },
          "KLOROFIL": { r1: 7, c1: 0, r2: 7, c2: 7 },
          "SERBUK": { r1: 6, c1: 2, r2: 6, c2: 7 }
        }
      },
      blue: {
        words: ["BUNGA","BUAH","STOMATA","TUNAS","PUTIK"],
        grid: [
          ["S","L","F","C","M","H","A","C"],
          ["T","B","I","G","R","G","G","O"],
          ["O","R","B","B","M","B","W","T"],
          ["M","B","U","A","H","D","Y","U"],
          ["A","W","N","U","Z","U","D","N"],
          ["T","W","G","O","B","O","O","A"],
          ["A","N","A","C","G","I","L","S"],
          ["C","T","A","P","U","T","I","K"]
        ],
        solutions: {
          "BUNGA": { r1: 2, c1: 2, r2: 6, c2: 2 },
          "BUAH": { r1: 3, c1: 1, r2: 3, c2: 4 },
          "STOMATA": { r1: 0, c1: 0, r2: 6, c2: 0 },
          "TUNAS": { r1: 2, c1: 7, r2: 6, c2: 7 },
          "PUTIK": { r1: 7, c1: 3, r2: 7, c2: 7 }
        }
      }
    })
  ],
  'fase-c': [
    makeWordPack({
      topic: "Paket 1: Organ Vital Tubuh (Kelas 5–6)",
      themeIcon: "🫀",
      gridSize: 8,
      clues: {
        "JANTUNG": "Organ berotot di dada yang memompa darah ke seluruh tubuh",
        "GINJAL": "Sepasang organ berbentuk kacang yang menyaring zat sisa jadi urine",
        "LAMBUNG": "Organ pencernaan penghasil asam klorida untuk membunuh kuman",
        "ARTERI": "Pembuluh nadi yang mengalirkan darah kaya oksigen keluar dari pompa darah",
        "TRAKEA": "Batang tenggorokan saluran udara menuju cabang bronkus",
        "PARU": "Sepasang organ pernapasan tempat pertukaran oksigen dan CO2",
        "HATI": "Organ besar penawar racun sekaligus penghasil cairan empedu",
        "USUS": "Saluran panjang tempat penyerapan sari makanan dan air",
        "AORTA": "Pembuluh darah nadi paling besar yang keluar langsung dari bilik kiri",
        "PLASMA": "Bagian cair darah berwarna kekuningan pengangkut nutrisi tubuh"
      },
      red: {
        words: ["JANTUNG","GINJAL","LAMBUNG","ARTERI","TRAKEA"],
        grid: [
          ["A","I","R","K","A","G","P","J"],
          ["M","L","T","R","A","K","E","A"],
          ["A","A","R","T","E","R","I","N"],
          ["L","M","S","D","H","P","O","T"],
          ["U","B","Z","O","I","I","D","U"],
          ["Y","U","B","F","M","M","Z","N"],
          ["Z","N","I","M","D","L","A","G"],
          ["C","G","G","I","N","J","A","L"]
        ],
        solutions: {
          "JANTUNG": { r1: 0, c1: 7, r2: 6, c2: 7 },
          "GINJAL": { r1: 7, c1: 2, r2: 7, c2: 7 },
          "LAMBUNG": { r1: 1, c1: 1, r2: 7, c2: 1 },
          "ARTERI": { r1: 2, c1: 1, r2: 2, c2: 6 },
          "TRAKEA": { r1: 1, c1: 2, r2: 1, c2: 7 }
        }
      },
      blue: {
        words: ["PARU","HATI","USUS","AORTA","PLASMA"],
        grid: [
          ["T","A","D","M","J","U","P","A"],
          ["U","S","U","S","L","Y","J","O"],
          ["N","A","P","L","P","C","R","R"],
          ["I","O","L","J","G","J","I","T"],
          ["U","U","A","P","I","T","T","A"],
          ["E","O","S","A","U","O","C","U"],
          ["O","S","M","R","F","F","A","Y"],
          ["I","F","A","U","H","A","T","I"]
        ],
        solutions: {
          "PARU": { r1: 4, c1: 3, r2: 7, c2: 3 },
          "HATI": { r1: 7, c1: 4, r2: 7, c2: 7 },
          "USUS": { r1: 1, c1: 0, r2: 1, c2: 3 },
          "AORTA": { r1: 0, c1: 7, r2: 4, c2: 7 },
          "PLASMA": { r1: 2, c1: 2, r2: 7, c2: 2 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 2: Tata Surya & Planet (Kelas 5–6)",
      themeIcon: "🪐",
      gridSize: 8,
      clues: {
        "BUMI": "Urutan ketiga dari matahari yang memiliki air cair dan kehidupan",
        "JUPITER": "Benda langit raksasa paling besar di sistem tata surya kita",
        "URANUS": "Raksasa es biru pucat ketujuh dari matahari yang berotasi miring",
        "KOMET": "Benda langit berekor cahaya yang tersusun dari es dan debu",
        "PLANET": "Benda langit gelap yang beredar mengelilingi bintang induknya",
        "VENUS": "Bintang fajar terpanas kedua dari matahari dengan atmosfer tebal",
        "MARS": "Tetangga bumi yang dijuluki Si Merah karena tanah berkarat besi",
        "SATURNUS": "Raksasa gas yang terkenal memiliki cincin es paling indah dan jelas",
        "NEPTUNUS": "Raksasa biru paling jauh kedelapan dari matahari dengan angin kencang",
        "BULAN": "Satelit alami pengiring bumi yang memantulkan cahaya matahari malam"
      },
      red: {
        words: ["BUMI","JUPITER","URANUS","KOMET","PLANET"],
        grid: [
          ["S","B","U","M","I","D","J","D"],
          ["I","U","P","K","A","E","U","N"],
          ["R","W","L","N","U","C","P","W"],
          ["W","P","A","H","J","D","I","K"],
          ["W","U","N","Y","L","E","T","O"],
          ["A","I","E","J","E","Z","E","M"],
          ["W","M","T","Y","C","G","R","E"],
          ["U","R","A","N","U","S","C","T"]
        ],
        solutions: {
          "BUMI": { r1: 0, c1: 1, r2: 0, c2: 4 },
          "JUPITER": { r1: 0, c1: 6, r2: 6, c2: 6 },
          "URANUS": { r1: 7, c1: 0, r2: 7, c2: 5 },
          "KOMET": { r1: 3, c1: 7, r2: 7, c2: 7 },
          "PLANET": { r1: 1, c1: 2, r2: 6, c2: 2 }
        }
      },
      blue: {
        words: ["VENUS","MARS","SATURNUS","NEPTUNUS","BULAN"],
        grid: [
          ["S","W","P","B","U","H","S","E"],
          ["A","I","U","U","J","S","R","O"],
          ["T","R","P","L","G","Y","U","K"],
          ["U","H","D","A","N","W","L","A"],
          ["R","O","R","N","M","J","J","R"],
          ["N","E","P","T","U","N","U","S"],
          ["U","P","V","E","N","U","S","F"],
          ["S","C","K","I","M","A","R","S"]
        ],
        solutions: {
          "VENUS": { r1: 6, c1: 2, r2: 6, c2: 6 },
          "MARS": { r1: 7, c1: 4, r2: 7, c2: 7 },
          "SATURNUS": { r1: 0, c1: 0, r2: 7, c2: 0 },
          "NEPTUNUS": { r1: 5, c1: 0, r2: 5, c2: 7 },
          "BULAN": { r1: 0, c1: 3, r2: 4, c2: 3 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 3: Kalor & Perpindahan Panas (Kelas 5–6)",
      themeIcon: "🔥",
      gridSize: 8,
      clues: {
        "KONDUKSI": "Perpindahan panas melalui zat padat tanpa ikut berpindahnya partikel",
        "RADIASI": "Perpindahan panas secara pancaran tanpa memerlukan zat perantara",
        "ISOLATOR": "Bahan penghambat panas seperti kayu, plastik, dan kain lap",
        "KALOR": "Bentuk energi panas yang mengalir dari benda bersuhu tinggi ke rendah",
        "MEMUAI": "Bertambahnya ukuran benda seperti rel kereta saat terkena terik",
        "KONVEKSI": "Perpindahan panas disertai aliran zat perantara seperti air mendidih",
        "LOGAM": "Bahan konduktor kuat seperti besi dan aluminium untuk wajan masak",
        "SUHU": "Besaran derajat panas atau dingin benda yang diukur dengan termometer",
        "CELSIUS": "Skala pengukur derajat panas yang titik didih airnya seratus derajat",
        "MENCAIR": "Perubahan wujud benda padat menjadi zat yang mengalir karena panas"
      },
      red: {
        words: ["KONDUKSI","RADIASI","ISOLATOR","KALOR","MEMUAI"],
        grid: [
          ["L","I","K","A","L","O","R","H"],
          ["K","S","R","K","O","R","R","G"],
          ["J","O","M","E","M","U","A","I"],
          ["N","L","W","G","C","S","D","A"],
          ["S","A","E","B","B","E","I","J"],
          ["H","T","B","W","E","U","A","M"],
          ["K","O","N","D","U","K","S","I"],
          ["P","R","L","E","Z","Y","I","O"]
        ],
        solutions: {
          "KONDUKSI": { r1: 6, c1: 0, r2: 6, c2: 7 },
          "RADIASI": { r1: 1, c1: 6, r2: 7, c2: 6 },
          "ISOLATOR": { r1: 0, c1: 1, r2: 7, c2: 1 },
          "KALOR": { r1: 0, c1: 2, r2: 0, c2: 6 },
          "MEMUAI": { r1: 2, c1: 2, r2: 2, c2: 7 }
        }
      },
      blue: {
        words: ["KONVEKSI","LOGAM","SUHU","CELSIUS","MENCAIR"],
        grid: [
          ["K","D","F","H","Z","M","K","T"],
          ["C","C","K","P","M","G","O","B"],
          ["Z","P","D","F","E","Y","N","L"],
          ["S","U","H","U","N","W","V","O"],
          ["G","L","T","A","C","M","E","G"],
          ["H","D","H","B","A","I","K","A"],
          ["C","E","L","S","I","U","S","M"],
          ["C","W","T","J","R","N","I","Z"]
        ],
        solutions: {
          "KONVEKSI": { r1: 0, c1: 6, r2: 7, c2: 6 },
          "LOGAM": { r1: 2, c1: 7, r2: 6, c2: 7 },
          "SUHU": { r1: 3, c1: 0, r2: 3, c2: 3 },
          "CELSIUS": { r1: 6, c1: 0, r2: 6, c2: 6 },
          "MENCAIR": { r1: 1, c1: 4, r2: 7, c2: 4 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 4: Listrik & Magnet (Kelas 5–6)",
      themeIcon: "⚡",
      gridSize: 8,
      clues: {
        "PARALEL": "Rangkaian bercabang agar lampu lain tetap menyala bila satu padam",
        "SAKELAR": "Alat pemutus dan penyambung aliran listrik saat menyalakan lampu",
        "SEKRING": "Alat pengaman yang memutus aliran otomatis saat terjadi korsleting",
        "VOLTASE": "Besarnya beda potensial atau tegangan listrik dalam satuan volt",
        "INDUKSI": "Cara membuat magnet dengan mendekatkan besi pada magnet kuat",
        "SERI": "Rangkaian listrik berderet satu jalur tanpa cabang kabel",
        "DINAMO": "Generator kecil pada sepeda yang mengubah gerak roda menjadi listrik",
        "BATERAI": "Sumber energi kimia portabel yang sering dipasang di senter",
        "KUTUB": "Dua ujung magnet bagian utara dan selatan tempat gaya terkuat",
        "ARUS": "Aliran muatan listrik yang bergerak melalui kawat penghantar"
      },
      red: {
        words: ["PARALEL","SAKELAR","SEKRING","VOLTASE","INDUKSI"],
        grid: [
          ["T","V","S","E","M","G","S","S"],
          ["E","O","A","I","S","H","A","E"],
          ["A","L","N","Z","C","K","K","K"],
          ["J","T","R","T","N","D","E","R"],
          ["P","A","R","A","L","E","L","I"],
          ["R","S","Z","K","W","I","A","N"],
          ["O","E","N","I","F","C","R","G"],
          ["I","N","D","U","K","S","I","H"]
        ],
        solutions: {
          "PARALEL": { r1: 4, c1: 0, r2: 4, c2: 6 },
          "SAKELAR": { r1: 0, c1: 6, r2: 6, c2: 6 },
          "SEKRING": { r1: 0, c1: 7, r2: 6, c2: 7 },
          "VOLTASE": { r1: 0, c1: 1, r2: 6, c2: 1 },
          "INDUKSI": { r1: 7, c1: 0, r2: 7, c2: 6 }
        }
      },
      blue: {
        words: ["SERI","DINAMO","BATERAI","KUTUB","ARUS"],
        grid: [
          ["A","A","A","G","P","H","B","F"],
          ["B","A","T","E","R","A","I","M"],
          ["S","M","D","S","D","U","O","N"],
          ["E","E","I","Z","T","O","K","H"],
          ["R","J","N","U","D","O","N","R"],
          ["I","I","A","W","I","T","U","N"],
          ["R","E","M","K","U","T","U","B"],
          ["Z","F","O","A","R","U","S","B"]
        ],
        solutions: {
          "SERI": { r1: 2, c1: 0, r2: 5, c2: 0 },
          "DINAMO": { r1: 2, c1: 2, r2: 7, c2: 2 },
          "BATERAI": { r1: 1, c1: 0, r2: 1, c2: 6 },
          "KUTUB": { r1: 6, c1: 3, r2: 6, c2: 7 },
          "ARUS": { r1: 7, c1: 3, r2: 7, c2: 6 }
        }
      }
    }),
    makeWordPack({
      topic: "Paket 5: Sejarah Proklamasi (Kelas 5–6)",
      themeIcon: "🦅",
      gridSize: 8,
      clues: {
        "MERDEKA": "Bebas dari penjajahan dan berhak menentukan nasib negara sendiri",
        "SOEKARNO": "Proklamator sekaligus Presiden pertama Republik Indonesia",
        "BANGSA": "Sekelompok besar rakyat yang bersatu oleh sejarah dan cita-cita sama",
        "BENTENG": "Bangunan pertahanan kuat yang dibangun pada masa perjuangan",
        "GERILYA": "Strategi perang berpindah sembunyi yang dipimpin Jenderal Soedirman",
        "HATTA": "Proklamator sekaligus Wakil Presiden pertama dan Bapak Koperasi",
        "GARUDA": "Burung mitologi lambang negara Indonesia yang mencengkeram pita",
        "SUMPAH": "Ikrar suci persatuan para pejuang pada tanggal 28 Oktober 1928",
        "PEMUDA": "Kaum remaja dan dewasa awal yang berikrar pada 28 Oktober 1928",
        "DAULAT": "Kekuasaan tertinggi suatu negara yang mandiri tanpa campur tangan asing"
      },
      red: {
        words: ["MERDEKA","SOEKARNO","BANGSA","BENTENG","GERILYA"],
        grid: [
          ["B","F","O","K","S","F","H","G"],
          ["E","A","E","Z","W","B","G","E"],
          ["N","B","A","N","G","S","A","R"],
          ["T","C","A","P","N","Z","F","I"],
          ["E","N","C","Y","N","T","P","L"],
          ["N","R","J","I","L","Z","Z","Y"],
          ["G","M","E","R","D","E","K","A"],
          ["S","O","E","K","A","R","N","O"]
        ],
        solutions: {
          "MERDEKA": { r1: 6, c1: 1, r2: 6, c2: 7 },
          "SOEKARNO": { r1: 7, c1: 0, r2: 7, c2: 7 },
          "BANGSA": { r1: 2, c1: 1, r2: 2, c2: 6 },
          "BENTENG": { r1: 0, c1: 0, r2: 6, c2: 0 },
          "GERILYA": { r1: 0, c1: 7, r2: 6, c2: 7 }
        }
      },
      blue: {
        words: ["HATTA","GARUDA","SUMPAH","PEMUDA","DAULAT"],
        grid: [
          ["K","U","B","T","W","R","O","N"],
          ["M","D","T","U","N","C","S","O"],
          ["H","A","T","T","A","R","U","P"],
          ["H","U","F","M","D","R","M","E"],
          ["T","L","P","F","W","C","P","M"],
          ["G","A","R","U","D","A","A","U"],
          ["S","T","S","P","Y","N","H","D"],
          ["B","R","F","T","D","R","H","A"]
        ],
        solutions: {
          "HATTA": { r1: 2, c1: 0, r2: 2, c2: 4 },
          "GARUDA": { r1: 5, c1: 0, r2: 5, c2: 5 },
          "SUMPAH": { r1: 1, c1: 6, r2: 6, c2: 6 },
          "PEMUDA": { r1: 2, c1: 7, r2: 7, c2: 7 },
          "DAULAT": { r1: 1, c1: 1, r2: 6, c2: 1 }
        }
      }
    })
  ]
};
