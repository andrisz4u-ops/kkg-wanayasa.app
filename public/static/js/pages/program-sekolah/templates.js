// public/static/js/pages/program-sekolah/templates.js
import { isPurwakartaRegion } from '../../lib/region-profile.js';

export const PROGRAM_TEMPLATES = [
  {
    id: 'kokurikuler-p5',
    title: 'Program Kokurikuler Profil Lulusan (8 Dimensi)',
    tag: 'Kokurikuler',
    icon: 'fa-seedling',
    color: 'emerald',
    gradient: 'from-emerald-500 to-teal-600',
    description: 'Rancangan pelaksanaan kegiatan kokurikuler penguatan 8 Dimensi Profil Lulusan (SK BSKAP No. 058/H/KR/2025 & Permendikdasmen No. 13/2025) dengan alokasi JP resmi dan asesmen 3 tingkat perkembangan.',
    defaultJudul: 'PROGRAM KERJA KOKURIKULER PENGUATAN 8 DIMENSI PROFIL LULUSAN',
    defaultSubjudul: 'Panduan Operasional Kokurikuler Penguatan Karakter Profil Lulusan Menuju Pembelajaran Mendalam (Deep Learning)',
    notesPlaceholder: 'Contoh: Fokuskan aksi projek pada pengolahan sampah organik kantin sekolah, libatkan paguyuban orang tua saat gelar karya akhir semester, tanpa pungutan biaya.',
    fields: [
      {
        id: 'tema',
        label: 'Tema Kokurikuler',
        type: 'select',
        options: [
          'Gaya Hidup Berkelanjutan',
          'Kearifan Lokal',
          'Bhinneka Tunggal Ika',
          'Bangunlah Jiwa dan Raganya',
          'Suara Demokrasi',
          'Rekayasa dan Teknologi',
          'Kewirausahaan',
        ],
        default: 'Gaya Hidup Berkelanjutan',
        hint: 'Pilih tema utama yang selaras dengan kalender akademik dan isu lingkungan sekolah.',
      },
      {
        id: 'alokasiJp',
        label: 'Alokasi Waktu Kokurikuler',
        type: 'select',
        options: [
          '108 JP per Tahun (Rata-rata Kelas 1-5 SD)',
          '96 JP per Tahun (Kelas 6 SD)',
        ],
        default: '108 JP per Tahun (Rata-rata Kelas 1-5 SD)',
        hint: 'Sesuai ketentuan alokasi 20-30% jam pelajaran intrakurikuler Permendikdasmen No. 13/2025.',
      },
      {
        id: 'modelJadwal',
        label: 'Model Jadwal Pelaksanaan',
        type: 'select',
        options: [
          'Model Blok (2-3 Pekan Penuh Berturut-turut di Akhir Semester)',
          'Model Reguler Mingguan (1 Hari Penuh Setiap Pekan / Hari Jumat)',
          'Model Parsial (1-2 Jam Pelajaran di Awal Setiap Hari Belajar)',
          'Model Parsial (1-2 Jam Pelajaran di Akhir Setiap Hari Belajar)',
        ],
        default: 'Model Blok (2-3 Pekan Penuh Berturut-turut di Akhir Semester)',
        hint: 'Pilih model distribusi jam kokurikuler yang paling efektif (5 hari sekolah Senin–Jumat).',
      },
      {
        id: 'dimensi',
        label: 'Fokus 8 Dimensi Profil Lulusan (SK BSKAP No. 058/H/KR/2025)',
        type: 'multiselect',
        options: [
          'Keimanan & Ketakwaan',
          'Kewargaan',
          'Penalaran Kritis',
          'Kreativitas',
          'Kolaborasi',
          'Kemandirian',
          'Kesehatan',
          'Komunikasi',
        ],
        default: [
          'Keimanan & Ketakwaan',
          'Kewargaan',
          'Penalaran Kritis',
          'Kolaborasi',
        ],
        hint: 'Klik untuk memilih 2–4 dimensi utama yang difokuskan pada projek semester ini.',
      },
    ],
  },
  {
    id: '7kaih',
    title: 'Program 7 Kebiasaan Anak Indonesia Hebat',
    tag: 'Pembiasaan Karakter',
    icon: 'fa-star',
    color: 'indigo',
    gradient: 'from-indigo-500 to-purple-600',
    description: 'Program pembiasaan 7 Kebiasaan Resmi: Bangun pagi, beribadah, berolahraga, makan sehat & bergizi, gemar belajar, bermasyarakat, dan tidur cepat.',
    defaultJudul: 'PROGRAM PEMBIASAAN 7 KEBIASAAN ANAK INDONESIA HEBAT (7 KAIH)',
    defaultSubjudul: 'Gerakan Penumbuhan Karakter dan Budaya Positif Murid Terintegrasi Rumah dan Sekolah',
    notesPlaceholder: 'Contoh: Penyambutan pagi 5S dimulai pukul 06.45, pembiasaan senam Pagi Ceria tiap Jumat, dan validasi jurnal orang tua tiap akhir pekan lewat grup kelas.',
    fields: [
      {
        id: 'fokusKebiasaan',
        label: 'Fokus Prioritas Pembiasaan',
        type: 'select',
        options: [
          'Seluruh 7 Kebiasaan Secara Terintegrasi Harian',
          'Fokus 1: Beribadah & Bangun Pagi Mandiri',
          'Fokus 2: Gemar Membaca & Rajin Belajar',
          'Fokus 3: Pola Hidup Sehat & Peduli Lingkungan',
        ],
        default: 'Seluruh 7 Kebiasaan Secara Terintegrasi Harian',
        hint: 'Prioritas kebiasaan yang akan dipantau intensif pada semester berjalan.',
      },
      {
        id: 'mekanismeJurnal',
        label: 'Mekanisme Jurnal Murid',
        type: 'select',
        options: [
          'Jurnal Karakter Harian Cetak (Buku Kendali Murid dengan Paraf Orang Tua & Wali Kelas)',
          'Jurnal Karakter Digital (Google Form / WhatsApp Komite Mingguan)',
          'Papan Bintang Kebaikan di Dinding Kelas',
        ],
        default: 'Jurnal Karakter Harian Cetak (Buku Kendali Murid dengan Paraf Orang Tua & Wali Kelas)',
        hint: 'Alat bukti autentik monitoring habituasi anak.',
      },
      {
        id: 'catatan',
        label: 'Inovasi / Pembiasaan Khas Satuan Pendidikan',
        type: 'text',
        default: 'Penyambutan 5S di gerbang sekolah, apel pembiasaan pagi, dan infaq Jumat berkah',
        hint: 'Tambahkan kearifan lokal atau tradisi positif khas sekolah Anda.',
      },
    ],
  },
  {
    id: 'hari-belajar-guru',
    title: 'Program Hari Belajar Guru (HBG)',
    tag: 'Komunitas Belajar',
    icon: 'fa-chalkboard-user',
    color: 'blue',
    gradient: 'from-blue-500 to-cyan-600',
    description: 'Program pengembangan keprofesian berkelanjutan pendidik melalui Komunitas Belajar (Kombel) intra sekolah ramah guru dan berpusat pada murid.',
    defaultJudul: 'PROGRAM HARI BELAJAR GURU (HBG) DAN KOMUNITAS BELAJAR',
    defaultSubjudul: 'Wahana Refleksi Kolektif, Berbagi Praktik Baik, dan Peningkatan Mutu Pembelajaran',
    notesPlaceholder: 'Contoh: Sesi HBG dilaksanakan pukul 13.00–14.30 setelah murid pulang, tiap pekan bergilir 1 guru berbagi praktik baik kelas rendah/tinggi, dan hasilnya diunggah ke PMM/Komunitas Belajar.',
    fields: [
      {
        id: 'frekuensi',
        label: 'Hari & Waktu Pelaksanaan HBG (1 Pekan Sekali)',
        type: 'select',
        options: [
          'Setiap Hari Senin Siang (Setelah Proses Belajar Selesai)',
          'Setiap Hari Selasa Siang (Setelah Proses Belajar Selesai)',
          'Setiap Hari Rabu Siang (Setelah Proses Belajar Selesai)',
          'Setiap Hari Kamis Siang (Setelah Proses Belajar Selesai)',
          'Setiap Hari Jumat Siang (Setelah Proses Belajar Selesai)',
        ],
        default: 'Setiap Hari Jumat Siang (Setelah Proses Belajar Selesai)',
        hint: 'Dilaksanakan rutin 1 pekan sekali pada hari belajar efektif (Senin–Jumat) siang setelah proses belajar murid selesai.',
      },
      {
        id: 'fokusMateri',
        label: 'Fokus Topik Pembelajaran Guru',
        type: 'text',
        default: 'Refleksi Asesmen Murid, Pembelajaran Terdiferensiasi, Pemanfaatan AI Edukasi, dan Pembuatan Media Interaktif',
        hint: 'Fokus materi berbasis hasil evaluasi Rapor Pendidikan sekolah.',
      },
      {
        id: 'narasumber',
        label: 'Narasumber / Fasilitator Belajar',
        type: 'text',
        default: 'Guru Penggerak Internal, Rekan Sejawat Bergantian, dan Pengawas Pembina',
        hint: 'Prioritaskan pemberdayaan rekan sejawat dan tutor sebaya.',
      },
    ],
  },
  {
    id: 'literasi',
    title: 'Program Gerakan Literasi Sekolah (GLS)',
    tag: 'Literasi Sekolah',
    icon: 'fa-book-open-reader',
    color: 'amber',
    gradient: 'from-amber-500 to-orange-600',
    description: 'Strategi pembiasaan literasi Selasa pagi (20–30 menit membaca bersama), membaca 15 menit, penataan pojok baca kelas, jurnal membaca, serta festival literasi tahunan sekolah.',
    defaultJudul: 'PROGRAM KERJA GERAKAN LITERASI SEKOLAH (GLS)',
    defaultSubjudul: 'Menumbuhkan Minat, Daya Analisis, dan Kecintaan Membaca Murid Sejak Dini',
    notesPlaceholder: 'Contoh: Setiap Selasa pagi pukul 07.00–07.30 seluruh murid dan guru duduk membaca bersama di halaman sekolah menggunakan buku cerita bergambar/perpustakaan, lalu 2 perwakilan murid menceritakan isi bacaan.',
    fields: [
      {
        id: 'fokus',
        label: 'Fokus Kegiatan Literasi (Pilih Satu atau Lebih)',
        type: 'multiselect',
        options: [
          'Pembiasaan Literasi Selasa Pagi (Membaca Bersama 20–30 Menit Sebelum Jam Pelajaran)',
          'Pembiasaan 15 Menit Membaca Senyap Sebelum Pelajaran Dimulai',
          'Optimalisasi Pojok Baca Ramah Anak di Setiap Ruang Kelas',
          'Pohon Geulis & Resensi Buku Mingguan',
          'Festival Literasi & Pemilihan Duta Baca Cilik Sekolah',
        ],
        default: [
          'Pembiasaan Literasi Selasa Pagi (Membaca Bersama 20–30 Menit Sebelum Jam Pelajaran)',
          'Optimalisasi Pojok Baca Ramah Anak di Setiap Ruang Kelas',
        ],
        hint: 'Klik untuk memilih satu atau lebih fokus kegiatan (termasuk pembiasaan Selasa pagi 20–30 menit membaca bersama khas Purwakarta).',
        customHint: 'Klik untuk memilih satu atau lebih fokus kegiatan pembiasaan literasi harian/mingguan di sekolah Anda.',
      },
      {
        id: 'targetBuku',
        label: 'Target Capaian Membaca Murid',
        type: 'text',
        default: 'Minimal 2 buku cerita bergizi per murid setiap bulan',
        hint: 'Menyesuaikan ketersediaan koleksi perpustakaan dan pojok baca.',
      },
    ],
  },
  {
    id: 'uks',
    title: 'Program UKS & Sekolah Sehat',
    tag: 'Kesehatan & Sanitasi',
    icon: 'fa-heart-pulse',
    color: 'rose',
    gradient: 'from-rose-500 to-pink-600',
    description: 'Pelaksanaan Trias UKS: Pendidikan kesehatan, pelayanan kesehatan rutin bekerjasama dengan Puskesmas, dan pembinaan lingkungan sehat.',
    defaultJudul: 'PROGRAM KERJA USAHA KESEHATAN SEKOLAH (UKS) DAN SEKOLAH SEHAT',
    defaultSubjudul: 'Mewujudkan Murid Sehat Bergizi, Sehat Fisik, Sehat Imunisasi, Sehat Jiwa, dan Sehat Lingkungan (GSS 5 Sehat)',
    notesPlaceholder: 'Contoh: Jadwalkan pemeriksaan gigi & gizi bersama Puskesmas setempat tiap Oktober dan April, plus gerakan membawa bekal sehat tiap Rabu.',
    fields: [
      {
        id: 'mitra',
        label: 'Puskesmas Mitra Pembina',
        type: 'text',
        default: 'Puskesmas Kecamatan Setempat',
        hint: 'Nama fasilitas kesehatan tingkat pertama yang mendampingi UKS.',
      },
      {
        id: 'fokus',
        label: 'Prioritas Aksi UKS',
        type: 'select',
        options: [
          'Pemeriksaan Berkala (Mata, Gigi, Berat/Tinggi Badan) & BIAS',
          'Kantin Sehat Sekolah & Sarapan Bersama Menu Bergizi Seimbang',
          'Pemberantasan Sarang Nyamuk & Sanitasi Kamar Mandi Bersih',
          'Edukasi Cuci Tangan Pakai Sabun (CTPS) & Sikat Gigi Massal',
        ],
        default: 'Pemeriksaan Berkala (Mata, Gigi, Berat/Tinggi Badan) & BIAS',
        hint: 'Program unggulan kesehatan semester berjalan.',
      },
    ],
  },
  {
    id: 'adiwiyata',
    title: 'Program Adiwiyata & Lingkungan Hidup',
    tag: 'Kelestarian Alam',
    icon: 'fa-tree',
    color: 'green',
    gradient: 'from-green-600 to-emerald-700',
    description: 'Gerakan peduli dan berbudaya lingkungan hidup di sekolah (PBLHS) mencakup pemilahan sampah, hemat energi, dan kebun sekolah tatanen.',
    customDescription: 'Gerakan peduli dan berbudaya lingkungan hidup di sekolah (PBLHS) mencakup pemilahan sampah, hemat energi, konservasi air, dan kebun edukasi sekolah.',
    defaultJudul: 'PROGRAM KERJA SEKOLAH ADIWIYATA DAN LINGKUNGAN HIDUP',
    defaultSubjudul: 'Gerakan Peduli dan Berbudaya Lingkungan Hidup di Satuan Pendidikan (PBLHS)',
    notesPlaceholder: 'Contoh: Lahan kebun TdBA terbatas sehingga menggunakan polybag/vertikultur di teras kelas, serta program piket komposter oleh kelas 4–6.',
    customNotesPlaceholder: 'Contoh: Lahan kebun sekolah terbatas sehingga menggunakan polybag/vertikultur di teras kelas, serta program piket komposter oleh kelas 4–6.',
    fields: [
      {
        id: 'targetLevel',
        label: 'Target Kategori Adiwiyata',
        type: 'select',
        options: [
          'Adiwiyata Tingkat Kabupaten',
          'Adiwiyata Tingkat Provinsi',
          'Adiwiyata Tingkat Nasional',
          'Adiwiyata Mandiri',
        ],
        default: 'Adiwiyata Tingkat Kabupaten',
        hint: 'Tahapan capaian sertifikasi sekolah berwawasan lingkungan.',
      },
      {
        id: 'aksiUtama',
        label: 'Program Aksi Lingkungan Unggulan',
        type: 'text',
        default: 'Bank Sampah Sekolah, Kebun Edukasi Sayur (Tatanen), dan Gerakan Bawa Tumbler Tanpa Plastik Sekali Pakai',
        customDefault: 'Bank Sampah Sekolah, Kebun Edukasi Sayur Organik, dan Gerakan Bawa Tumbler Tanpa Plastik Sekali Pakai',
        hint: 'Aksi nyata yang melibatkan seluruh ekosistem sekolah.',
      },
    ],
  },
  {
    id: 'keagamaan',
    title: 'Program Pembiasaan Keagamaan',
    tag: 'Budi Pekerti',
    icon: 'fa-mosque',
    color: 'teal',
    gradient: 'from-teal-600 to-cyan-700',
    description: 'Program pembiasaan ibadah rutin: Sholat Dhuha & Dzuhur berjamaah, tadarus Al-Qur\'an/surat pendek, doa bersama, dan penguatan nilai toleransi.',
    defaultJudul: 'PROGRAM PEMBIASAAN KEAGAMAAN DAN AKHLAK MULIA',
    defaultSubjudul: 'Penumbuhan Karakter Religius, Disiplin Ibadah, dan Penguatan Ukhuwah Murid',
    notesPlaceholder: 'Contoh: Sholat Dhuha berjamaah dilaksanakan bergilir kelas 1–3 dan 4–6 karena kapasitas mushola terbatas, dengan pendampingan guru PAI & wali kelas.',
    fields: [
      {
        id: 'jadwalIbadah',
        label: 'Pembiasaan Ibadah Rutin (Pilih Satu atau Lebih)',
        type: 'multiselect',
        options: [
          'Tadarus 10 Menit Sebelum Belajar',
          'Sholat Dzuhur Berjamaah Harian',
          'Sholat Dhuha Bersama Setiap Jumat Pagi',
          'Infaq Sukarela Jumat Berkah & Peduli Sesama',
          'Bimbingan Tartil Al-Qur\'an / Iqro',
        ],
        default: [
          'Tadarus 10 Menit Sebelum Belajar',
          'Sholat Dzuhur Berjamaah Harian',
          'Sholat Dhuha Bersama Setiap Jumat Pagi',
        ],
        hint: 'Pilih seluruh pembiasaan ibadah yang dijalankan rutin di lingkungan satuan pendidikan.',
      },
      {
        id: 'toleransi',
        label: 'Kebijakan Inklusivitas & Toleransi',
        type: 'text',
        default: 'Penyediaan ruang bimbingan ibadah khusus bagi murid non-muslim dan penanaman sikap toleransi',
        hint: 'Menjamin hak beribadah setiap anak sesuai keyakinannya.',
      },
    ],
  },
  {
    id: 'kalender-sekolah',
    title: 'Kalender Pendidikan Sekolah (Excel .xlsx)',
    tag: 'Khusus Excel (.xlsx)',
    icon: 'fa-file-excel',
    color: 'emerald',
    gradient: 'from-emerald-600 to-teal-700',
    description: 'Khusus Kalender Pendidikan bukan dokumen program kerja naratif (tanpa BAB I s.d. V). Menghasilkan file spreadsheet Microsoft Excel (.xlsx) 3-Sheet resmi (Tanggal Penting, Kalender Pendidikan Landscape, dan Kaldik Portrait) lengkap dengan KOP surat akun sekolah Anda.',
    defaultJudul: 'KALENDER PENDIDIKAN SATUAN PENDIDIKAN (KPSP)',
    defaultSubjudul: 'Format Spreadsheet Microsoft Excel (.xlsx) 3-Sheet Lengkap dengan KOP Satuan Pendidikan',
    isExcelOnly: true,
    fields: [
      {
        id: 'sistemHariSekolah',
        label: 'Sistem Hari Sekolah',
        type: 'select',
        options: [
          '5 Hari Kerja (Senin s.d. Jumat)',
          '6 Hari Kerja (Senin s.d. Sabtu)',
        ],
        default: '5 Hari Kerja (Senin s.d. Jumat)',
        hint: 'Sistem operasional belajar mingguan satuan pendidikan.',
      },
      {
        id: 'agendaKeagamaan',
        label: 'Penyesuaian Kegiatan Keagamaan (PHBI)',
        type: 'textarea',
        default: 'Peringatan Maulid Nabi Muhammad SAW 1448 H (25 Agustus 2026), Peringatan Isra Mi\'raj / Rajaban (5 Februari 2027), Program Masantren di Sakola Ramadhan 1448 H (11 Feb - 5 Mar 2027), Sholat Idul Adha & Latihan Qurban (17 Mei 2027)',
        customDefault: 'Peringatan Maulid Nabi Muhammad SAW 1448 H (25 Agustus 2026), Peringatan Isra Mi\'raj (5 Februari 2027), Program Pesantren Kilat Ramadhan 1448 H (11 Feb - 5 Mar 2027), Sholat Idul Adha & Latihan Qurban (17 Mei 2027)',
        hint: 'Dapat disesuaikan atau ditambahkan hari peringatan hari besar keagamaan di sekolah Anda.',
      },
      {
        id: 'agendaPurwakarta',
        label: 'Agenda Khas Dinas Pendidikan Purwakarta',
        type: 'text',
        purwakartaOnly: true,
        default: 'Peringatan Hari Jadi Purwakarta (20 Juli), Hari Bambu Sedunia TdBA (18 September), Hari Udara Bersih, dan Pembiasaan 7 Poé Atikan',
        hint: 'Harmonisasi kearifan lokal dan program karakter Kabupaten Purwakarta.',
      },
      {
        id: 'kegiatanKustomTambahan',
        label: 'Kegiatan Tambahan Khas Satuan Pendidikan',
        type: 'textarea',
        default: 'Porseni antarkelas / Classmeeting (Desember), Kemah Akbar Pramuka Gugus (Februari), Karyawisata Edukasi TdBA (Maret), dan Gelar Karya Pentas Seni Profil Lulusan / P5 (Juni)',
        customDefault: 'Porseni antarkelas / Classmeeting (Desember), Kemah Akbar Pramuka Gugus (Februari), Karyawisata Edukasi Lingkungan (Maret), dan Gelar Karya Pentas Seni Profil Lulusan (Juni)',
        hint: 'Tuliskan kegiatan khas sekolah Anda yang ingin dijadwalkan pada kalender pendidikan.',
      },
    ],
  },
  {
    id: 'kustom',
    title: 'Program Inovasi Kustom (Bebas)',
    tag: 'Kustom & Khusus',
    icon: 'fa-pen-nib',
    color: 'slate',
    gradient: 'from-slate-600 to-slate-800',
    description: 'Generator program universal fleksibel. Tuliskan judul, visi, dan target kegiatan sekolah sesuai kebutuhan spesifik Anda.',
    defaultJudul: 'PROGRAM KERJA PENGEMBANGAN BUDAYA POSITIF DAN INOVASI SEKOLAH',
    defaultSubjudul: 'Strategi Terpadu Peningkatan Mutu dan Prestasi Ekosistem Satuan Pendidikan',
    notesPlaceholder: 'Contoh: Sertakan jadwal pendampingan khusus, pembagian peran komite/mitra lokal, atau kondisi khusus sarana prasarana sekolah Anda.',
    presets: [
      {
        label: 'Sekolah Ramah Anak & TPPK',
        icon: 'fa-shield-heart',
        judulKustom: 'Program Pencegahan & Penanganan Kekerasan (TPPK) dan Sekolah Ramah Anak',
        deskripsiKustom: 'Program strategis implementasi Permendikbudristek Nomor 46 Tahun 2023 tentang PPKSP dan pembentukan Tim Pencegahan dan Penanganan Kekerasan (TPPK) untuk mewujudkan iklim sekolah aman, inklusif, bebas perundungan, serta ramah anak.',
        tujuanKustom: 'Mewujudkan 0 kasus perundungan, tersosialisasinya alur pelaporan aman kepada 100% warga sekolah, dan capaian Iklim Keamanan Rapor Pendidikan minimal kategori Baik',
      },
      {
        label: 'Ekstrakurikuler & Pramuka',
        icon: 'fa-campground',
        judulKustom: 'Program Kegiatan Ekstrakurikuler Pramuka dan Pengembangan Bakat Minat Murid',
        deskripsiKustom: 'Program pembinaan ekstrakurikuler kepramukaan dan pengembangan potensi bakat minat murid (olahraga, seni, keagamaan, dan sains) guna melatih kemandirian, kepemimpinan, kedisiplinan, dan prestasi non-akademik sekolah.',
        tujuanKustom: 'Meningkatkan partisipasi aktif murid minimal 90% dan menghasilkan prestasi atau gelar unjuk bakat murid pada setiap akhir semester',
      },
      {
        label: 'Digitalisasi & Koding/AI SD',
        icon: 'fa-laptop-code',
        judulKustom: 'Program Digitalisasi Pembelajaran, Literasi Digital, dan Pengenalan Koding & AI Dasar',
        deskripsiKustom: 'Program pemanfaatan perangkat TIK/Chromebook/IFP sekolah, penguatan etika dan keamanan digital murid, serta pengenalan berpikir komputasional dan koding/kecerdasan artifisial secara kontekstual sesuai fase SD.',
        tujuanKustom: 'Minimal 80% pendidik memanfaatkan media ajar digital interaktif tiap pekan dan seluruh kelas 5–6 melaksanakan praktik literasi digital & berpikir komputasional terstruktur',
      },
    ],
    fields: [
      {
        id: 'judulKustom',
        label: 'Judul Resmi Program Sekolah',
        type: 'text',
        default: 'Program Pengembangan Bakat dan Ekstrakurikuler Unggulan',
        hint: 'Tuliskan nama program kerja yang ingin Anda susun.',
      },
      {
        id: 'deskripsiKustom',
        label: 'Latar Belakang Singkat & Ruang Lingkup',
        type: 'textarea',
        default: 'Program ini dirancang untuk mewadahi minat, bakat, dan potensi kepemimpinan murid melalui pembinaan terstruktur yang melibatkan pelatih profesional dan sarana memadai.',
        hint: 'Jelaskan konteks dan alasan disusunnya program dalam 1–3 kalimat.',
      },
      {
        id: 'tujuanKustom',
        label: 'Target & Indikator Keberhasilan Utama',
        type: 'text',
        default: 'Meningkatkan partisipasi aktif murid minimal 85% dan melahirkan karya/prestasi nyata tiap semester',
        hint: 'Tuliskan target capaian terukur yang ingin dicapai sekolah.',
      },
    ],
  },
];

/**
 * Mengembalikan template program sekolah yang telah diselaraskan dengan profil wilayah aktif.
 * Pada profil wilayah non-Purwakarta (region_profile === 'custom'), seluruh field, default,
 * deskripsi, dan petunjuk khas Purwakarta/TdBA/Masantren otomatis disembunyikan atau dinetralkan.
 */
export function resolveTemplateForRegion(tmpl, overrideSettings) {
  if (!tmpl) return null;
  const isPwk = isPurwakartaRegion(overrideSettings);
  if (isPwk) return tmpl;

  const fields = (tmpl.fields || [])
    .filter(f => !f.purwakartaOnly)
    .map(f => ({
      ...f,
      default: f.customDefault !== undefined ? f.customDefault : f.default,
      hint: f.customHint !== undefined ? f.customHint : f.hint,
    }));

  return {
    ...tmpl,
    description: tmpl.customDescription !== undefined ? tmpl.customDescription : tmpl.description,
    notesPlaceholder: tmpl.customNotesPlaceholder !== undefined ? tmpl.customNotesPlaceholder : tmpl.notesPlaceholder,
    fields,
  };
}

export function getRegionalProgramTemplates(overrideSettings) {
  return PROGRAM_TEMPLATES.map(t => resolveTemplateForRegion(t, overrideSettings));
}

export function getRegionalProgramTemplateById(tmplId, overrideSettings) {
  const base = PROGRAM_TEMPLATES.find(t => t.id === tmplId) || PROGRAM_TEMPLATES[0];
  return resolveTemplateForRegion(base, overrideSettings);
}
