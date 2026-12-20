/**
 * catalog.ts
 * Unified catalog of 200 100%-SD Kurikulum Merdeka visual stimulus SVG templates (Fase A, B, C)
 */

import { VisualCatalogItem, VisualCategory, VisualFase } from './types';

type RawCatalogEntry = Omit<VisualCatalogItem, 'fase' | 'mapel'> & {
  fase?: VisualFase[];
  mapel?: string[];
};

const DEFAULT_MAPEL_BY_CATEGORY: Record<VisualCategory, string[]> = {
  'Geometri 2D': ['Matematika'],
  'Geometri 3D': ['Matematika'],
  'Pecahan': ['Matematika'],
  'Matematika Bilangan': ['Matematika'],
  'Statistik': ['Matematika'],
  'Pengukuran': ['Matematika', 'IPAS'],
  'Sains / IPAS': ['IPAS'],
  'Literasi & Sosial': ['Bahasa Indonesia', 'IPAS', 'Pendidikan Pancasila'],
  'Koding & Komputasi': ['Koding dan KA', 'Matematika'],
  'PJOK & Kesehatan': ['PJOK', 'IPAS'],
  'Bahasa': ['Bahasa Indonesia', 'Bahasa Inggris'],
  'Seni & Budaya (SBdP)': ['Seni Budaya'],
  'Pancasila & Kewarganegaraan': ['Pendidikan Pancasila']
};

const DEFAULT_FASE_BY_CATEGORY: Record<VisualCategory, VisualFase[]> = {
  'Geometri 2D': ['B', 'C'],
  'Geometri 3D': ['B', 'C'],
  'Pecahan': ['B', 'C'],
  'Matematika Bilangan': ['A', 'B', 'C'],
  'Statistik': ['B', 'C'],
  'Pengukuran': ['A', 'B', 'C'],
  'Sains / IPAS': ['B', 'C'],
  'Literasi & Sosial': ['B', 'C'],
  'Koding & Komputasi': ['B', 'C'],
  'PJOK & Kesehatan': ['A', 'B', 'C'],
  'Bahasa': ['A', 'B', 'C'],
  'Seni & Budaya (SBdP)': ['A', 'B', 'C'],
  'Pancasila & Kewarganegaraan': ['A', 'B', 'C']
};

const RAW_SD_CATALOG: RawCatalogEntry[] = [
  // =========================================================================
  // 1. GEOMETRI 3D (SD FASE B & C)
  // =========================================================================
  { id: 'balok', category: 'Geometri 3D', name: 'Balok 3D', description: 'Balok isometrik dengan p, l, t dan rusuk putus-putus', sampleParams: { p: 12, l: 8, t: 6, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'kubus', category: 'Geometri 3D', name: 'Kubus 3D', description: 'Kubus isometrik dengan panjang rusuk s', sampleParams: { s: 10, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'tabung', category: 'Geometri 3D', name: 'Tabung 3D', description: 'Silinder tabung dengan jari-jari r dan tinggi t', sampleParams: { r: 7, t: 14, unit: 'cm' }, fase: ['C'] },
  { id: 'kerucut', category: 'Geometri 3D', name: 'Kerucut 3D', description: 'Kerucut dengan jari-jari r, tinggi t, garis pelukis s', sampleParams: { r: 7, t: 12, s: 15, unit: 'cm' }, fase: ['C'] },
  { id: 'bola', category: 'Geometri 3D', name: 'Bola 3D', description: 'Bola berarsir radial dengan jari-jari r', sampleParams: { r: 14, unit: 'cm' }, fase: ['C'] },
  { id: 'prisma', category: 'Geometri 3D', name: 'Prisma Segitiga 3D', description: 'Prisma segitiga isometrik dengan alas, tinggi, panjang', sampleParams: { alas: 10, tinggiSegitiga: 8, panjang: 15, unit: 'cm' }, fase: ['C'] },
  { id: 'limas', category: 'Geometri 3D', name: 'Limas Segiempat 3D', description: 'Limas piramida dengan alas persegi s dan tinggi t', sampleParams: { s: 10, t: 12, unit: 'cm' }, fase: ['C'] },
  { id: 'jaring_kubus', category: 'Geometri 3D', name: 'Jaring-jaring Kubus', description: 'Pola jaring-jaring 6 muka kubus (variasi salib, tangga, atau pola T)', sampleParams: { s: 5, unit: 'cm', pola: 'salib' }, fase: ['C'] },
  { id: 'jaring_balok', category: 'Geometri 3D', name: 'Jaring-jaring Balok', description: 'Pola unfolded balok p × l × t berlabel muka', sampleParams: { p: 6, l: 4, t: 3, unit: 'cm' }, fase: ['C'] },
  { id: 'jaring_limas_segiempat', category: 'Geometri 3D', name: 'Jaring-jaring Limas Segiempat', description: 'Pola unfolded limas alas persegi dengan 4 segitiga tegak berlabel', sampleParams: { s: 8, t: 10 }, fase: ['C'] },
  { id: 'jaring_limas_segitiga', category: 'Geometri 3D', name: 'Jaring-jaring Limas Segitiga', description: 'Pola unfolded limas segitiga dengan 4 bidang segitiga', sampleParams: { s: 8 }, fase: ['C'] },
  { id: 'jaring_prisma_segitiga', category: 'Geometri 3D', name: 'Jaring-jaring Prisma Segitiga', description: 'Pola unfolded prisma segitiga (3 persegi panjang dan 2 segitiga)', sampleParams: { a: 6, t: 8, p: 12 }, fase: ['C'] },
  { id: 'jaring_kerucut', category: 'Geometri 3D', name: 'Jaring-Jaring Kerucut', description: 'Bentangan selimut juring kerucut dan lingkaran alas berjari-jari r', sampleParams: { r: 7, s: 20, label: 'X' }, fase: ['C'] },
  { id: 'jaring_tabung', category: 'Geometri 3D', name: 'Jaring-Jaring Tabung', description: 'Bentangan dua lingkaran tutup/alas dan persegi panjang selimut tabung', sampleParams: { r: 5, t: 12, label: 'X' }, fase: ['C'] },
  { id: 'luas_permukaan_gabungan', category: 'Geometri 3D', name: 'Bangun Ruang Gabungan (Balok + Limas)', description: 'Bangun ruang gabungan balok/kubus beratap limas dengan dimensi jelas', sampleParams: { s: 8, tLimas: 6, label: 'X' }, fase: ['C'] },
  { id: 'kubus_satuan', category: 'Geometri 3D', name: 'Susunan Kubus Satuan 3D', description: 'Tumpukan kubus satuan untuk menghitung volume bangun ruang SD dan ANBK', sampleParams: { p: 4, l: 3, t: 2, label: 'X' }, fase: ['B', 'C'] },
  { id: 'proyeksi_kubus_sd', category: 'Geometri 3D', name: 'Tampak Depan, Atas & Samping Kubus', description: 'Visualisasi spasial susunan kubus dilihat dari depan, atas, dan samping (Kurmer Kls 6)', sampleParams: { target: 'atas', label: 'X' }, fase: ['C'] },

  // =========================================================================
  // 2. GEOMETRI 2D (SD FASE A, B, C)
  // =========================================================================
  { id: 'persegi_panjang', category: 'Geometri 2D', name: 'Persegi Panjang', description: 'Persegi panjang ABCD berdimensi p & l dan tanda sudut siku-siku', sampleParams: { p: 12, l: 8, unit: 'cm' }, fase: ['A', 'B', 'C'] },
  { id: 'segitiga_sama_sisi', category: 'Geometri 2D', name: 'Segitiga Sama Sisi', description: 'Segitiga 3 sisi sama berlabel s dan sudut 60°', sampleParams: { s: 10, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'segitiga_sama_kaki', category: 'Geometri 2D', name: 'Segitiga Sama Kaki', description: 'Segitiga dengan 2 kaki sama dan garis tinggi putus-putus', sampleParams: { kaki: 10, alas: 8, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'segitiga_siku', category: 'Geometri 2D', name: 'Segitiga Siku-siku', description: 'Segitiga siku-siku berlabel alas, tinggi, dan sisi miring', sampleParams: { alas: 6, tinggi: 8, miring: 10, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'lingkaran', category: 'Geometri 2D', name: 'Lingkaran (2D)', description: 'Bangun datar lingkaran dengan jari-jari r dan diameter d', sampleParams: { r: 14, unit: 'cm' }, fase: ['C'] },
  { id: 'trapesium', category: 'Geometri 2D', name: 'Trapesium', description: 'Trapesium dengan sisi sejajar atas, bawah, dan garis tinggi', sampleParams: { atasAlas: 8, bawahAlas: 14, tinggi: 10, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'jajar_genjang', category: 'Geometri 2D', name: 'Jajar Genjang', description: 'Jajar genjang dengan alas, tinggi, dan garis tinggi proyeksi', sampleParams: { alas: 15, tinggi: 10, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'belah_ketupat', category: 'Geometri 2D', name: 'Belah Ketupat', description: 'Belah ketupat dengan diagonal d1 dan d2', sampleParams: { d1: 12, d2: 16, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'layang_layang', category: 'Geometri 2D', name: 'Layang-layang', description: 'Layang-layang dengan persilangan diagonal d1 dan d2', sampleParams: { d1: 10, d2: 18, unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'sudut', category: 'Geometri 2D', name: 'Pengukuran Sudut', description: 'Sudut dasar dengan besar derajat tertentu', sampleParams: { derajat: 60 }, fase: ['B', 'C'] },
  { id: 'jenis_sudut_sd', category: 'Geometri 2D', name: 'Empat Jenis Sudut Dasar SD', description: 'Perbandingan sudut lancip, siku-siku, tumpul, dan lurus', sampleParams: { target: 'tumpul', label: 'X' }, fase: ['B'] },
  { id: 'sudut_jarum_jam', category: 'Geometri 2D', name: 'Sudut Dua Jarum Jam', description: 'Besar sudut yang dibentuk jarum jam dan jarum menit pada jam dinding', sampleParams: { jam: 3, menit: 0 }, fase: ['B', 'C'] },
  { id: 'simetri_lipat', category: 'Geometri 2D', name: 'Simetri Lipat', description: 'Bangun datar dengan sumbu simetri lipat putus-putus', sampleParams: { bangun: 'persegi' }, fase: ['B'] },
  { id: 'bangun_gabungan', category: 'Geometri 2D', name: 'Bangun Gabungan L / T', description: 'Bangun datar gabungan poligon bentuk L atau T untuk menghitung luas & keliling', sampleParams: { bentuk: 'L', segmen: [{ p: 10, l: 4 }, { p: 6, l: 4 }], unit: 'cm' }, fase: ['B', 'C'] },
  { id: 'keliling_gabungan', category: 'Geometri 2D', name: 'Keliling Bangun Datar Gabungan', description: 'Bangun datar gabungan persegi panjang dan setengah lingkaran/segitiga', sampleParams: { p: 14, l: 10 }, fase: ['C'] },
  { id: 'luas_petak_satuan', category: 'Geometri 2D', name: 'Luas & Keliling Petak Satuan', description: 'Menghitung luas dan keliling bangun datar pada kertas berpetak (persegi satuan)', sampleParams: { panjang: 5, lebar: 3, label: 'X' }, fase: ['B'] },
  { id: 'segi_enam_beraturan', category: 'Geometri 2D', name: 'Segi Enam Beraturan (Heksagon)', description: 'Segi banyak beraturan dengan 6 sisi sama panjang', sampleParams: { s: 8 }, fase: ['B'] },
  { id: 'koordinat', category: 'Geometri 2D', name: 'Sistem Koordinat Bidang', description: 'Bidang koordinat dengan titik lokasi berlabel P dan Q', sampleParams: { titik: [{ x: 3, y: 4, label: 'P' }, { x: -2, y: 3, label: 'Q' }] }, fase: ['C'] },
  { id: 'koordinat_poligon', category: 'Geometri 2D', name: 'Bangun Datar pada Koordinat', description: 'Menentukan titik sudut segitiga atau segiempat pada bidang koordinat', sampleParams: { titik: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 3, y: 5 }] }, fase: ['C'] },
  { id: 'mata_angin', category: 'Geometri 2D', name: 'Arah Mata Angin & Denah', description: 'Kompas 8 arah mata angin serta denah berpetak antar lokasi berlabel target X', sampleParams: { mode: 'kompas', targetArah: 'TL', label: 'X' }, fase: ['B', 'C'], mapel: ['Matematika', 'IPAS', 'Bahasa Indonesia'] },
  { id: 'denah_rute_sd', category: 'Geometri 2D', name: 'Denah Rute Jalan & Sekolah', description: 'Peta rute jalan lingkungan sekolah, rumah, pasar, dan kompas arah utara', sampleParams: { target: 'sekolah', label: 'X' }, fase: ['B', 'C'], mapel: ['Matematika', 'Bahasa Indonesia', 'IPAS'] },
  { id: 'pola_gambar', category: 'Geometri 2D', name: 'Barisan Pola Gambar Geometri', description: 'Barisan pola titik/bintang 4 suku teratur dengan suku target X', sampleParams: { counts: [1, 3, 5, 7], targetSuku: 4, label: 'X' }, fase: ['B', 'C'] },
  { id: 'pola_berulang_sd', category: 'Geometri 2D', name: 'Pola Bangun Berulang (Fase A)', description: 'Deret pola bentuk lingkaran, persegi, segitiga berulang (ABAB/AABB/ABC)', sampleParams: { tipe: 'ABC', label: 'X' }, fase: ['A'] },

  // =========================================================================
  // 3. PECAHAN (SD FASE B & C)
  // =========================================================================
  { id: 'pecahan_lingkaran', category: 'Pecahan', name: 'Pecahan Lingkaran', description: 'Pecahan juring lingkaran terarsir (pecahan biasa & campuran)', sampleParams: { pembagi: 4, diarsir: 3, utuh: 0 }, fase: ['A', 'B', 'C'] },
  { id: 'pecahan_persegi', category: 'Pecahan', name: 'Pecahan Persegi (Grid)', description: 'Matriks grid kotak terarsir proporsional dengan pola arsiran ramah fotokopi', sampleParams: { kolom: 4, baris: 2, diarsir: 3 }, fase: ['A', 'B', 'C'] },
  { id: 'grid_matriks_100', category: 'Pecahan', name: 'Grid 100 Desimal & Persen', description: 'Matriks petak 10×10 (100 sel) terarsir representasi nilai desimal dan persen', sampleParams: { diarsir: 35, label: 'X' }, fase: ['B', 'C'] },
  { id: 'garis_bilangan_pecahan', category: 'Pecahan', name: 'Garis Bilangan Pecahan', description: 'Garis bilangan bersubdivisi pecahan dengan titik target [X]', sampleParams: { penyebut: 4, target: 3 }, fase: ['B', 'C'] },
  { id: 'garis_bilangan_desimal', category: 'Pecahan', name: 'Garis Bilangan Desimal', description: 'Garis bilangan desimal dengan skala persepuluhan dan target [X]', sampleParams: { min: 1.0, max: 2.0, target: 1.7 }, fase: ['B', 'C'] },
  { id: 'pita_pecahan', category: 'Pecahan', name: 'Pita Pecahan Senilai (Fraction Strips)', description: 'Batang pecahan 1, 1/2, 1/4, 1/8 bertumpuk sejajar untuk mencari pecahan senilai', sampleParams: { pembilang: 1, penyebut: 2, label: 'X' }, fase: ['B', 'C'] },
  { id: 'operasi_pecahan_visual', category: 'Pecahan', name: 'Operasi Penjumlahan & Pengurangan Pecahan', description: 'Visualisasi dua batang pecahan berarsir (penyebut sama maupun berbeda) untuk operasi hitung pecahan SD', sampleParams: { penyebut1: 3, pembilang1: 2, penyebut2: 4, pembilang2: 3, operasi: '+', label: 'X' }, fase: ['B', 'C'] },
  { id: 'perbandingan_pecahan', category: 'Pecahan', name: 'Perbandingan Dua Pecahan', description: 'Dua batang/lingkaran pecahan sejajar untuk membandingkan ukuran pecahan (<, >, =) tanpa spoiler', sampleParams: { pembilang1: 3, penyebut1: 4, pembilang2: 5, penyebut2: 8, bentuk: 'batang', label: '?' }, fase: ['B', 'C'] },

  // =========================================================================
  // 4. MATEMATIKA BILANGAN (SD FASE A, B, C)
  // =========================================================================
  { id: 'ten_frame', category: 'Matematika Bilangan', name: 'Bingkai Sepuluh (Ten-Frame)', description: 'Representasi bilangan 1-20 menggunakan kotak bingkai sepuluh untuk Fase A', sampleParams: { jumlah: 13, tambah: 0, label: 'X' }, fase: ['A'] },
  { id: 'number_bond', category: 'Matematika Bilangan', name: 'Diagram Ikatan Bilangan', description: 'Komposisi dan dekomposisi bilangan keseluruhan dengan dua bagiannya', sampleParams: { total: 15, bagianA: 8, target: 'bagianB', label: 'X' }, fase: ['A'] },
  { id: 'banding_benda', category: 'Matematika Bilangan', name: 'Perbandingan Banyak Benda', description: 'Dua kotak benda konkret untuk membandingkan lebih banyak, lebih sedikit, atau sama banyak', sampleParams: { kiri: 7, kanan: 5, benda: 'bintang', label: 'X' }, fase: ['A'] },
  { id: 'operasi_bersusun', category: 'Matematika Bilangan', name: 'Penjumlahan & Pengurangan Bersusun', description: 'Format hitung bersusun ke bawah dengan nilai tempat ratusan, puluhan, satuan', sampleParams: { a: 47, b: 28, operasi: '+', label: 'X' }, fase: ['A', 'B'] },
  { id: 'kelompok_perkalian', category: 'Matematika Bilangan', name: 'Perkalian sebagai Penjumlahan Berulang', description: 'Visualisasi wadah berisi benda sama banyak untuk pengenalan konsep perkalian', sampleParams: { kelompok: 4, isi: 3, label: 'X' }, fase: ['A', 'B'] },
  { id: 'perkalian_bersusun', category: 'Matematika Bilangan', name: 'Perkalian Bersusun 2 Digit', description: 'Langkah perkalian bersusun ke bawah dengan baris hasil parsial rumpang [X]', sampleParams: { a: 24, b: 13, label: 'X' }, fase: ['B', 'C'] },
  { id: 'pembagian_porogapit', category: 'Matematika Bilangan', name: 'Pembagian Bersusun (Porogapit)', description: 'Format pembagian bersusun porogapit dengan kotak hasil bagi [X]', sampleParams: { dibagi: 84, pembagi: 4, label: 'X' }, fase: ['B', 'C'] },
  { id: 'pohon_faktor', category: 'Matematika Bilangan', name: 'Pohon Faktor (KPK & FPB)', description: 'Bagan pohon faktorisasi prima untuk menentukan KPK dan FPB SD', sampleParams: { bilangan: 24, targetNode: 'prima3', label: 'X' }, fase: ['B', 'C'] },
  { id: 'blok_dienes', category: 'Matematika Bilangan', name: 'Blok Dienes (Nilai Tempat)', description: 'Representasi blok kubus ribuan, lempeng ratusan, batang puluhan, dan satuan', sampleParams: { ribuan: 1, ratusan: 2, puluhan: 4, satuan: 5 }, fase: ['A', 'B'] },
  { id: 'tabel_nilai_tempat', category: 'Matematika Bilangan', name: 'Tabel Nilai Tempat Bilangan', description: 'Tabel kolom nilai tempat bilangan dari ratus ribuan hingga satuan', sampleParams: { angka: '47285', targetKolom: 'ratusan', label: 'X' }, fase: ['B', 'C'] },
  { id: 'pola_ubin', category: 'Matematika Bilangan', name: 'Pola Barisan Ubin Geometris', description: 'Barisan visual ubin bertingkat Pola 1 hingga Pola 4 untuk mengenali pola bilangan', sampleParams: { pola: [1, 3, 5], label: 'X' }, fase: ['B', 'C'] },
  { id: 'matriks_nilai_uang', category: 'Matematika Bilangan', name: 'Kombinasi Pecahan Uang Rupiah', description: 'Kumpulan uang kertas dan koin logam Rupiah untuk menghitung nilai uang & kembalian', sampleParams: { pecahan: [50000, 20000, 10000, 1000, 500, 500], label: 'X' }, fase: ['A', 'B', 'C'] },
  { id: 'daftar_harga_kantin', category: 'Matematika Bilangan', name: 'Daftar Harga Koperasi / Kantin Sekolah', description: 'Tabel daftar harga barang sekolah untuk soal cerita uang, belanja, dan kembalian ANBK', sampleParams: { judul: 'Daftar Harga Koperasi Sekolah', items: [{ nama: 'Buku Tulis', harga: 'Rp4.500' }, { nama: 'Pensil 2B', harga: 'Rp2.500' }, { nama: 'Penghapus', harga: 'Rp1.500' }, { nama: 'Penggaris', harga: 'Rp3.000' }] }, fase: ['B', 'C'] },
  { id: 'pita_rasio', category: 'Matematika Bilangan', name: 'Diagram Pita Rasio (Perbandingan)', description: 'Tape diagram perbandingan senilai dan rasio untuk Matematika Kurikulum Merdeka Kls 6', sampleParams: { labelA: 'Merah', labelB: 'Biru', rasioA: 3, rasioB: 5, label: 'X' }, fase: ['C'] },
  { id: 'garis_bilangan_bulat_operasi', category: 'Matematika Bilangan', name: 'Operasi Garis Bilangan Bulat', description: 'Penjumlahan dan pengurangan bilangan bulat positif-negatif dengan panah berarah', sampleParams: { a: 3, b: -5, label: 'X' }, fase: ['C'] },
  { id: 'pecahan_desimal_persen_senilai', category: 'Matematika Bilangan', name: 'Nilai Senilai Pecahan, Desimal & Persen', description: 'Tabel ekuivalensi pecahan biasa, desimal, dan persen %', sampleParams: { pecahan: '1/4', desimal: '0.25', persen: '25%', target: 'persen', label: 'X' }, fase: ['C'] },

  // =========================================================================
  // 5. STATISTIK & PELUANG SD (FASE A, B, C)
  // =========================================================================
  { id: 'diagram_batang', category: 'Statistik', name: 'Diagram Batang', description: 'Diagram batang vertikal dengan label sumbu X & Y', sampleParams: { judul: 'Data Penjualan', labels: ['Senin', 'Selasa', 'Rabu'], data: [20, 35, 30] }, fase: ['B', 'C'] },
  { id: 'diagram_batang_horizontal', category: 'Statistik', name: 'Diagram Batang Mendatar', description: 'Diagram batang horizontal untuk perbandingan data siswa atau panen', sampleParams: { judul: 'Hasil Panen Desa', labels: ['Singkong', 'Kedelai', 'Jagung', 'Padi'], data: [25, 40, 60, 85], unit: 'Ton' }, fase: ['B', 'C'] },
  { id: 'diagram_batang_ganda', category: 'Statistik', name: 'Diagram Batang Ganda', description: 'Perbandingan 2 kelompok data berdampingan per kategori dengan legenda', sampleParams: { judul: 'Jumlah Siswa', labels: ['Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'], seriesA: 'Laki-laki', seriesB: 'Perempuan', dataA: [24, 28, 20, 32], dataB: [26, 22, 25, 30] }, fase: ['C'] },
  { id: 'diagram_garis', category: 'Statistik', name: 'Diagram Garis', description: 'Diagram garis tren dengan titik data berurutan', sampleParams: { judul: 'Suhu Udara', labels: ['06.00', '12.00', '18.00'], data: [24, 32, 28] }, fase: ['C'] },
  { id: 'diagram_garis_ganda', category: 'Statistik', name: 'Diagram Garis Ganda', description: 'Perbandingan 2 tren perubahan data waktu dengan legenda', sampleParams: { judul: 'Tren Penjualan', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei'], seriesA: '2023', seriesB: '2024', dataA: [15, 25, 20, 35, 30], dataB: [10, 18, 28, 24, 38] }, fase: ['C'] },
  { id: 'diagram_lingkaran', category: 'Statistik', name: 'Diagram Lingkaran (Persen)', description: 'Pie chart statistik dengan persentase dan legenda', sampleParams: { judul: 'Data Hobi', labels: ['Membaca', 'Olahraga', 'Musik'], data: [40, 35, 25] }, fase: ['C'] },
  { id: 'diagram_lingkaran_derajat', category: 'Statistik', name: 'Diagram Lingkaran Derajat (360°)', description: 'Pie chart dengan pembagian juring berbasis sudut derajat 360° dan target [X]', sampleParams: { judul: 'Minat Olahraga', labels: ['Sepak Bola', 'Bulu Tangkis', 'Renang', 'Basket'], derajat: [120, 90, 60, 90], targetIndex: 3, label: 'X' }, fase: ['C'] },
  { id: 'pictogram', category: 'Statistik', name: 'Pictogram / Diagram Gambar', description: 'Tabel diagram gambar dengan baris ikon dan legenda nilai ikon', sampleParams: { judul: 'Data Penjualan Buah', labels: ['Apel', 'Jeruk', 'Mangga'], data: [4, 3, 5], ikon: '●', nilaiIkon: 2 }, fase: ['A', 'B'] },
  { id: 'tabel_turus', category: 'Statistik', name: 'Tabel Turus (Tally Chart)', description: 'Tabel frekuensi data dengan garis turus kelompok 5 berlabel target X', sampleParams: { judul: 'Data Kegemaran Siswa', targetField: 'frekuensi', label: 'X' }, fase: ['A', 'B'] },
  { id: 'spinner_peluang', category: 'Statistik', name: 'Roda Putar Peluang (Spinner)', description: 'Spinner lingkaran multi-juring berwarna untuk peluang kejadian sederhana SD', sampleParams: { bagian: 6, jarumKe: 1, label: 'X' }, fase: ['C'] },
  { id: 'skala_peluang_sd', category: 'Statistik', name: 'Skala Peluang Kualitatif SD', description: 'Garis skala Tidak Mungkin hingga Pasti dengan kantong kelereng (Kurmer Kls 6)', sampleParams: { merah: 7, biru: 2, kuning: 1, label: 'X' }, fase: ['C'] },

  // =========================================================================
  // 6. PENGUKURAN (SD FASE A, B, C)
  // =========================================================================
  { id: 'jam_analog', category: 'Pengukuran', name: 'Jam Analog', description: 'Jam dinding analog dengan jarum jam dan menit presisi', sampleParams: { jam: 7, menit: 30 }, fase: ['A', 'B'], mapel: ['Matematika', 'Bahasa Indonesia', 'Bahasa Inggris'] },
  { id: 'jam_digital_komparasi', category: 'Pengukuran', name: 'Komparasi Jam Digital (Durasi Waktu)', description: 'Perbandingan waktu mulai dan waktu selesai pada jam digital format 24 jam', sampleParams: { jamAwal: '07:30', jamAkhir: '09:15', label: 'X' }, fase: ['A', 'B'] },
  { id: 'selisih_waktu_jam', category: 'Pengukuran', name: 'Durasi Waktu Dua Jam Analog', description: 'Dua jam analog (waktu mulai & selesai) untuk menghitung lama kegiatan SD', sampleParams: { jamMulai: 7, menitMulai: 15, jamSelesai: 8, menitSelesai: 45 }, fase: ['A', 'B'] },
  { id: 'kalender_bulan', category: 'Pengukuran', name: 'Kalender Bulanan SD', description: 'Kalender 1 bulan untuk soal hari, jumlah minggu, dan perhitungan tanggal', sampleParams: { bulan: 'Oktober 2026', mulaiHari: 3, jumlahHari: 31, sorot: 14, label: 'X' }, fase: ['A', 'B'] },
  { id: 'stopwatch_analog', category: 'Pengukuran', name: 'Stopwatch Analog', description: 'Stopwatch analog dengan jarum detik dan menit untuk membaca waktu tempuh', sampleParams: { detik: 35, menit: 2 }, fase: ['B', 'C'] },
  { id: 'garis_bilangan', category: 'Pengukuran', name: 'Garis Bilangan', description: 'Garis bilangan bulat/cacah berlabel titik P', sampleParams: { min: -5, max: 5, titik: [{ x: 2, label: 'P' }] }, fase: ['A', 'B', 'C'] },
  { id: 'ukur_tidak_baku', category: 'Pengukuran', name: 'Pengukuran Panjang Satuan Tidak Baku', description: 'Mengukur panjang pensil menggunakan klip kertas sejajar (Fase A)', sampleParams: { jumlah: 5, satuan: 'klip kertas', benda: 'Pensil', label: 'X' }, fase: ['A'] },
  { id: 'timbangan_tidak_baku', category: 'Pengukuran', name: 'Timbangan Perbandingan Tidak Baku', description: 'Membandingkan berat dua jenis benda pada jungkat-jungkit sederhana (Fase A)', sampleParams: { jumlahKanan: 4, bendaKiri: '1 Semangka', bendaKanan: 'Apel', kondisi: 'seimbang' }, fase: ['A'] },
  { id: 'mistar', category: 'Pengukuran', name: 'Pengukuran Panjang Mistar', description: 'Penggaris berskala milimeter dengan benda offset berlabel panjang', sampleParams: { start: 3, end: 8.5, objectType: 'pensil', label: 'Panjang = ... cm' }, fase: ['A', 'B', 'C'] },
  { id: 'meteran_gulung', category: 'Pengukuran', name: 'Meteran Gulung / Pita', description: 'Pita meteran gulung dengan angka skala cm dan m', sampleParams: { panjang: 3.5, unit: 'm' }, fase: ['B'] },
  { id: 'busur_derajat', category: 'Pengukuran', name: 'Busur Derajat (Pengukuran Sudut)', description: 'Busur derajat transparan setengah lingkaran 0°-180° untuk membaca sudut', sampleParams: { derajat: 60, label: 'X' }, fase: ['B', 'C'] },
  { id: 'timbangan_neraca', category: 'Pengukuran', name: 'Neraca Dua Lengan (Timbangan)', description: 'Pengukuran massa dan keseimbangan beban vs anak timbangan berlabel target X', sampleParams: { status: 'seimbang', pointer: 'kiri', label: 'X' }, fase: ['B', 'C'] },
  { id: 'neraca_pasar', category: 'Pengukuran', name: 'Neraca Pasar (Timbangan Bebek)', description: 'Timbangan pasar tradisional dengan anak timbangan logam (kg & ons)', sampleParams: { bebanKg: 2, anakKg: 2 }, fase: ['A', 'B'] },
  { id: 'timbangan_digital', category: 'Pengukuran', name: 'Timbangan Digital Presisi', description: 'Layar digital untuk menimbang massa benda dengan satuan gram/kilogram', sampleParams: { massa: 450, unit: 'g' }, fase: ['A', 'B'] },
  { id: 'bejana_literan', category: 'Pengukuran', name: 'Bejana Literan Takaran Beras', description: 'Takaran volume 1 liter dan 1/2 liter dalam kehidupan sehari-hari', sampleParams: { kapasitas: 1, terisi: 0.75 }, fase: ['B'] },
  { id: 'gelas_ukur', category: 'Pengukuran', name: 'Gelas Ukur & Volume Cairan', description: 'Pengukuran volume cairan dan kenaikan volume benda tak beraturan', sampleParams: { mode: 'batu', v1: 50, v2: 75, label: 'X' }, fase: ['B', 'C'] },
  { id: 'termometer', category: 'Pengukuran', name: 'Termometer Suhu (°C)', description: 'Termometer skala Celsius dengan kolom cairan dan target X', sampleParams: { suhu: 35, unit: '°C', label: 'X' }, fase: ['B', 'C'] },
  { id: 'tangga_satuan_panjang', category: 'Pengukuran', name: 'Tangga Satuan Panjang', description: 'Tangga 7 anak tangga konversi satuan panjang (km sampai mm)', sampleParams: { dari: 'm', ke: 'cm' }, fase: ['B', 'C'] },
  { id: 'tangga_satuan_massa', category: 'Pengukuran', name: 'Tangga Satuan Massa', description: 'Tangga 7 anak tangga konversi satuan massa (kg, ons/hg, g, mg)', sampleParams: { dari: 'kg', ke: 'g' }, fase: ['B', 'C'] },
  { id: 'tangga_satuan_volume', category: 'Pengukuran', name: 'Tangga Satuan Volume (Liter)', description: 'Tangga 7 anak tangga konversi volume (kl sampai ml)', sampleParams: { dari: 'l', ke: 'ml' }, fase: ['B', 'C'] },
  { id: 'segitiga_jkw_vdw', category: 'Pengukuran', name: 'Segitiga Rumus Kecepatan (J-K-W) & Debit', description: 'Visualisasi segitiga rumus Jarak-Kecepatan-Waktu dan Volume-Debit-Waktu SD', sampleParams: { mode: 'jkw', target: 'kanan', label: 'X' }, fase: ['C'] },
  { id: 'skala_peta_batang', category: 'Pengukuran', name: 'Skala Grafis Peta Batang', description: 'Skala batang peta konversi jarak peta (cm) ke jarak sebenarnya (km)', sampleParams: { kmPerCm: 5, label: 'X' }, fase: ['C'], mapel: ['Matematika', 'IPAS'] },

  // =========================================================================
  // 7. SAINS / IPAS SD (FASE B & C — BIOLOGI, FISIKA, ENERGI, BUMI)
  // =========================================================================
  { id: 'bagian_tumbuhan_sd', category: 'Sains / IPAS', name: 'Bagian Tubuh Tumbuhan Makro', description: 'Struktur makro akar, batang, daun, bunga, dan buah beserta fungsinya', sampleParams: { pointer: 'daun', label: 'X' }, fase: ['B'] },
  { id: 'fotosintesis_sd', category: 'Sains / IPAS', name: 'Proses Fotosintesis Tumbuhan SD', description: 'Skema cahaya matahari, air, dan CO2 menghasilkan oksigen dan karbohidrat di daun', sampleParams: { pointer: 'oksigen', label: 'X' }, fase: ['B'] },
  { id: 'tulang_daun_akar', category: 'Sains / IPAS', name: 'Empat Bentuk Tulang Daun', description: 'Pola tulang daun menyirip, menjari, melengkung, dan sejajar untuk IPAS Kls 4', sampleParams: { target: 'menjari', label: 'X' }, fase: ['B'] },
  { id: 'bagian_bunga', category: 'Sains / IPAS', name: 'Bagian Bunga Sempurna', description: 'Penampang putik, benang sari, mahkota, kelopak berlabel X', sampleParams: { pointer: 'putik', label: 'X' }, fase: ['B', 'C'] },
  { id: 'bagian_akar_tumbuhan', category: 'Sains / IPAS', name: 'Struktur Bagian Akar Tumbuhan', description: 'Bagian akar tumbuhan (rambut akar, tudung akar, batang akar) berlabel X', sampleParams: { pointer: 'tudung_akar', label: 'X' }, fase: ['B'] },
  { id: 'perkembangbiakan_tumbuhan', category: 'Sains / IPAS', name: 'Perkembangbiakan Vegetatif Tumbuhan', description: '5 metode vegetatif alami (tunas, umbi batang, rizoma, geragih, spora)', sampleParams: { pointer: 'rhizoma', label: 'X' }, fase: ['C'] },
  { id: 'adaptasi_tumbuhan', category: 'Sains / IPAS', name: 'Adaptasi Morfologi Tumbuhan', description: 'Adaptasi tumbuhan xerofit (kaktus), hidrofit (teratai), dan kantong semar', sampleParams: { pointer: 'kaktus', label: 'X' }, fase: ['C'] },
  { id: 'herbivora_karnivora_omnivora', category: 'Sains / IPAS', name: 'Kelompok Hewan Berdasarkan Makanan', description: 'Perbandingan Herbivora, Karnivora, dan Omnivora beserta susunan giginya', sampleParams: { target: 'karnivora', label: 'X' }, fase: ['B', 'C'] },
  { id: 'daur_hidup_tanpa_metamorfosis', category: 'Sains / IPAS', name: 'Daur Hidup Tanpa Metamorfosis', description: 'Siklus hidup hewan tanpa metamorfosis (Ayam atau Kucing) untuk IPAS SD', sampleParams: { hewan: 'ayam', pointer: 'tahap2', label: 'X' }, fase: ['B'] },
  { id: 'metamorfosis', category: 'Sains / IPAS', name: 'Metamorfosis Sempurna Kupu-kupu', description: 'Daur hidup telur, ulat, kepompong, dan kupu-kupu berlabel X', sampleParams: { pointer: 'kepompong', label: 'X' }, fase: ['B'] },
  { id: 'metamorfosis_katak', category: 'Sains / IPAS', name: 'Metamorfosis Sempurna Katak', description: 'Daur hidup katak dari telur, berudu, berudu berkaki, katak muda, hingga dewasa', sampleParams: { pointer: 'berudu', label: 'X' }, fase: ['B'] },
  { id: 'metamorfosis_nyamuk', category: 'Sains / IPAS', name: 'Metamorfosis Sempurna Nyamuk', description: 'Daur hidup nyamuk (telur, jentik/larva, pupa, nyamuk dewasa)', sampleParams: { pointer: 'jentik', label: 'X' }, fase: ['B'] },
  { id: 'daur_hidup_belalang', category: 'Sains / IPAS', name: 'Metamorfosis Tidak Sempurna Belalang', description: 'Daur hidup belalang dari telur, nimfa, hingga belalang dewasa', sampleParams: { pointer: 'nimfa', label: 'X' }, fase: ['B'] },
  { id: 'daur_hidup_kecoa', category: 'Sains / IPAS', name: 'Metamorfosis Tidak Sempurna Kecoa', description: 'Daur hidup kecoa dari telur, nimfa muda, hingga kecoa dewasa', sampleParams: { pointer: 'ooteka', label: 'X' }, fase: ['B'] },
  { id: 'paruh_burung', category: 'Sains / IPAS', name: 'Bentuk Adaptasi Paruh Burung', description: '4 macam paruh burung (elang, pipit, kolibri, bebek) sesuai makanannya', sampleParams: { pointer: 'elang', label: 'X' }, fase: ['C'] },
  { id: 'kaki_burung', category: 'Sains / IPAS', name: 'Bentuk Adaptasi Kaki & Cakar Burung', description: '4 tipe adaptasi kaki burung (pencengkeram, berselaput, pemanjat, pengais)', sampleParams: { pointer: 'cengkeram', label: 'X' }, fase: ['C'] },
  { id: 'pernapasan_hewan', category: 'Sains / IPAS', name: 'Alat Pernapasan Khusus Hewan', description: '4 macam alat napas (trakea serangga, insang ikan, kulit cacing, paru/pundi burung)', sampleParams: { pointer: 'insang', label: 'X' }, fase: ['C'] },
  { id: 'simbiosis', category: 'Sains / IPAS', name: 'Pola Interaksi Simbiosis', description: 'Simbiosis mutualisme (+/+), komensalisme (+/0), dan parasitisme (+/-)', sampleParams: { tipe: 'mutualisme', label: 'X' }, fase: ['C'] },
  { id: 'rantai_makanan', category: 'Sains / IPAS', name: 'Rantai Makanan Ekosistem Sawah', description: 'Alur produsen -> konsumen 1, 2, 3 -> pengurai berlabel X', sampleParams: { pointer: 'produsen', label: 'X' }, fase: ['C'] },
  { id: 'jaring_makanan_sawah', category: 'Sains / IPAS', name: 'Jaring-Jaring Makanan Sawah', description: 'Jaring-jaring makanan multi-rantai sawah dengan produsen dan predator puncak', sampleParams: { pointer: 'katak', label: 'X' }, fase: ['C'] },
  { id: 'rantai_makanan_laut', category: 'Sains / IPAS', name: 'Rantai Makanan Ekosistem Laut', description: 'Rantai makanan laut (fitoplankton, zooplankton, ikan kecil, ikan besar)', sampleParams: { pointer: 'ikan_kecil', label: 'X' }, fase: ['C'] },
  { id: 'rantai_makanan_hutan', category: 'Sains / IPAS', name: 'Rantai Makanan Ekosistem Hutan', description: 'Rantai makanan ekosistem hutan (rumput, rusa, harimau, pengurai)', sampleParams: { pointer: 'harimau', label: 'X' }, fase: ['C'] },
  { id: 'piramida_makanan_ekologi', category: 'Sains / IPAS', name: 'Piramida Makanan Ekosistem', description: 'Tingkatan piramida makanan (Produsen, Konsumen I, II, III)', sampleParams: { pointer: 'konsumen1', label: 'X' }, fase: ['C'] },
  { id: 'organ_pencernaan', category: 'Sains / IPAS', name: 'Sistem Pencernaan Manusia', description: 'Organ pencernaan makro manusia berlabel target X', sampleParams: { pointer: 'lambung', label: 'X' }, fase: ['C'] },
  { id: 'struktur_gigi', category: 'Sains / IPAS', name: 'Struktur & Jenis Gigi Manusia', description: 'Gigi seri, taring, dan geraham dengan fungsinya', sampleParams: { pointer: 'taring', label: 'X' }, fase: ['B', 'C'] },
  { id: 'organ_pernapasan', category: 'Sains / IPAS', name: 'Sistem Pernapasan Manusia', description: 'Organ pernapasan manusia (hidung, trakea, bronkus, paru-paru, diafragma)', sampleParams: { pointer: 'trakea', label: 'X' }, fase: ['C'] },
  { id: 'peredaran_darah', category: 'Sains / IPAS', name: 'Peredaran Darah & Jantung', description: 'Skema peredaran darah besar & kecil serta 4 ruang jantung berlabel X', sampleParams: { pointer: 'bilik_kiri', label: 'X' }, fase: ['C'] },
  { id: 'rangka_manusia', category: 'Sains / IPAS', name: 'Sistem Rangka Manusia', description: 'Anatomi tulang rangka manusia (tengkorak, rusuk, paha, lengan, panggul)', sampleParams: { pointer: 'tengkorak', label: 'X' }, fase: ['C'] },
  { id: 'sendi_gerak', category: 'Sains / IPAS', name: 'Macam-Macam Sendi Gerak', description: '4 jenis sendi gerak (engsel, peluru, putar, pelana) dan arah geraknya', sampleParams: { pointer: 'engsel', label: 'X' }, fase: ['C'] },
  { id: 'pancaindra', category: 'Sains / IPAS', name: 'Pancaindra (Mata & Telinga)', description: 'Penampang anatomi bola mata dan telinga pendengaran berlabel target X', sampleParams: { organ: 'mata', pointer: 'kornea', label: 'X' }, fase: ['B', 'C'] },
  { id: 'indra_pengecap_lidah', category: 'Sains / IPAS', name: 'Peta Rasa Indra Pengecap Lidah', description: 'Zona kepekaan rasa manis, asin, asam, dan pahit pada lidah', sampleParams: { pointer: 'pahit', label: 'X' }, fase: ['B'] },
  { id: 'indra_pembau_hidung', category: 'Sains / IPAS', name: 'Struktur Indra Pembau (Hidung)', description: 'Rongga hidung, saraf pembau, dan jalur rangsang aroma ke otak', sampleParams: { pointer: 'olfaktori', label: 'X' }, fase: ['B'] },
  { id: 'sifat_benda_wujud', category: 'Sains / IPAS', name: 'Sifat Benda Padat, Cair & Gas', description: 'Perbandingan sifat bentuk dan volume benda padat, cair, dan gas SD', sampleParams: { target: 'cair', label: 'X' }, fase: ['B'] },
  { id: 'perubahan_wujud', category: 'Sains / IPAS', name: 'Perubahan Wujud Zat', description: 'Diagram segitiga wujud padat, cair, gas dengan 6 proses perubahan wujud', sampleParams: { pointer: '1', label: 'X' }, fase: ['B', 'C'] },
  { id: 'siklus_air', category: 'Sains / IPAS', name: 'Siklus Air / Daur Air', description: 'Daur air lengkap (Evaporasi, Kondensasi, Presipitasi, Infiltrasi) berlabel X', sampleParams: { pointer: 'evaporasi', label: 'X' }, fase: ['B', 'C'] },
  { id: 'siklus_karbon_oksigen', category: 'Sains / IPAS', name: 'Keseimbangan Oksigen & Karbon Dioksida', description: 'Hubungan fotosintesis tumbuhan hijau dan pernapasan makhluk hidup', sampleParams: { pointer: 'fotosintesis', label: 'X' }, fase: ['C'] },
  { id: 'macam_macam_gaya', category: 'Sains / IPAS', name: 'Macam-Macam Gaya Sehari-hari', description: '4 ilustrasi ragam gaya: otot, pegas, gesek, dan gravitasi', sampleParams: { pointer: 'otot', label: 'X' }, fase: ['B'] },
  { id: 'magnet', category: 'Sains / IPAS', name: 'Kutub & Gaya Magnet', description: 'Dua batang magnet interaksi tarik-menarik / tolak-menolak berlabel kutub X', sampleParams: { interaksi: 'tarik', pointer: 'kanan2', label: 'X' }, fase: ['B', 'C'] },
  { id: 'sifat_cahaya', category: 'Sains / IPAS', name: 'Sifat Cahaya (Pembiasan & Pemantulan)', description: 'Diagram pembiasan medium udara-air atau pemantulan cermin berlabel X', sampleParams: { peristiwa: 'pembiasan', pointer: 'X', label: 'X' }, fase: ['B', 'C'] },
  { id: 'optik_periskop', category: 'Sains / IPAS', name: 'Prinsip Pemantulan pada Periskop', description: 'Tabung periskop dengan dua cermin datar miring 45° memantulkan cahaya', sampleParams: { pointer: 'cermin', label: 'X' }, fase: ['B', 'C'] },
  { id: 'rangkaian_listrik', category: 'Sains / IPAS', name: 'Rangkaian Listrik (Seri/Paralel)', description: 'Baterai, saklar, dan lampu rangkaian seri, paralel, atau campuran', sampleParams: { model: 'campuran', s1: true, s2: false, pointer: 'L1', label: 'X' }, fase: ['C'] },
  { id: 'baterai_buah', category: 'Sains / IPAS', name: 'Percobaan Listrik Alternatif Buah', description: 'Percobaan energi alternatif buah lemon menyalakan lampu LED', sampleParams: { pointer: 'led', label: 'X' }, fase: ['B', 'C'] },
  { id: 'perubahan_energi', category: 'Sains / IPAS', name: 'Perubahan Bentuk Energi Peralatan', description: '4 panel perubahan energi (panel surya, turbin air, setrika, kipas angin)', sampleParams: { pointer: 'surya', label: 'X' }, fase: ['B', 'C'] },
  { id: 'pembangkit_listrik_plta', category: 'Sains / IPAS', name: 'Skema Pembangkit Listrik Tenaga Air (PLTA)', description: 'Alur energi air bendungan memutar turbin dan generator listrik', sampleParams: { pointer: 'turbin', label: 'X' }, fase: ['C'] },
  { id: 'panel_surya_plts', category: 'Sains / IPAS', name: 'Skema Panel Surya (PLTS)', description: 'Alur sel surya menangkap cahaya matahari menjadi energi listrik rumah', sampleParams: { pointer: 'inverter', label: 'X' }, fase: ['C'] },
  { id: 'energi_angin_pltb', category: 'Sains / IPAS', name: 'Skema Pembangkit Listrik Tenaga Angin (PLTB)', description: 'Kincir angin memutar rotor dan generator listrik', sampleParams: { pointer: 'generator', label: 'X' }, fase: ['C'] },
  { id: 'perpindahan_panas_konduksi_konveksi_radiasi', category: 'Sains / IPAS', name: 'Perpindahan Panas (Konduksi, Konveksi, Radiasi)', description: 'Ilustrasi memasak air yang menunjukkan tiga cara perpindahan panas', sampleParams: { pointer: 'konveksi', label: 'X' }, fase: ['C'] },
  { id: 'termos_air_panas', category: 'Sains / IPAS', name: 'Konduktor & Isolator pada Termos', description: 'Lapisan cermin, ruang hampa, dan tutup gabus penahan panas pada termos', sampleParams: { pointer: 'vakum', label: 'X' }, fase: ['C'] },
  { id: 'pesawat_sederhana', category: 'Sains / IPAS', name: 'Pesawat Sederhana (Tuas & Katrol)', description: 'Tuas jenis 1, 2, 3 dan katrol tetap/bebas dengan titik tumpu, beban, kuasa', sampleParams: { jenis: 'tuas', tipeTuas: 1, pointer: 'tumpu', label: 'X' }, fase: ['C'] },
  { id: 'pesawat_sederhana_bidang_miring', category: 'Sains / IPAS', name: 'Pesawat Sederhana Bidang Miring', description: 'Prinsip papan bidang miring untuk memindahkan beban ke tempat tinggi', sampleParams: { h: 3, s: 5, pointer: 's', label: 'X' }, fase: ['C'] },
  { id: 'pesawat_sederhana_roda_berporos', category: 'Sains / IPAS', name: 'Pesawat Sederhana Roda Berporos', description: 'Prinsip roda berporos pada gir sepeda dan gerobak', sampleParams: { pointer: 'roda', label: 'X' }, fase: ['C'] },
  { id: 'tata_surya', category: 'Sains / IPAS', name: 'Sistem Tata Surya & 8 Planet', description: 'Matahari dan 8 planet dalam orbit dengan penunjuk planet target X', sampleParams: { pointer: 'bumi', label: 'X' }, fase: ['C'] },
  { id: 'rotasi_bumi_sd', category: 'Sains / IPAS', name: 'Rotasi Bumi: Siang dan Malam', description: 'Ilustrasi terjadinya siang dan malam akibat bumi berputar pada porosnya', sampleParams: { pointer: 'malam', label: 'X' }, fase: ['C'] },
  { id: 'gerhana', category: 'Sains / IPAS', name: 'Gerhana Matahari & Bulan', description: 'Posisi matahari, bumi, bulan serta bayangan umbra dan penumbra', sampleParams: { jenis: 'matahari', pointer: 'umbra', label: 'X' }, fase: ['C'] },
  { id: 'fase_bulan', category: 'Sains / IPAS', name: 'Fase-Fase Bulan', description: 'Perubahan penampakan fase bulan mengelilingi bumi', sampleParams: { pointer: 'purnama', label: 'X' }, fase: ['C'] },
  { id: 'lapisan_bumi', category: 'Sains / IPAS', name: 'Struktur Lapisan Bumi', description: 'Irisan lapisan kerak bumi, mantel, inti luar, dan inti dalam', sampleParams: { pointer: 'mantel', label: 'X' }, fase: ['C'] },
  { id: 'gerak_semu_matahari', category: 'Sains / IPAS', name: 'Gerak Semu Matahari', description: 'Lintasan semu matahari dari khatulistiwa menuju utara dan selatan', sampleParams: { pointer: 'utara', label: 'X' }, fase: ['C'] },
  { id: 'musim_dan_revolusi_bumi', category: 'Sains / IPAS', name: 'Revolusi Bumi & Pergantian Musim', description: 'Posisi bumi mengelilingi matahari yang menyebabkan pergantian musim', sampleParams: { pointer: 'juni', label: 'X' }, fase: ['C'] },
  { id: 'peta_indonesia', category: 'Sains / IPAS', name: 'Peta Kepulauan Indonesia', description: 'Peta siluet kepulauan Indonesia berlabel pulau target X', sampleParams: { pointer: 'jawa', label: 'X' }, fase: ['B', 'C'], mapel: ['IPAS', 'Pendidikan Pancasila'] },
  { id: 'zona_waktu_indonesia', category: 'Sains / IPAS', name: 'Pembagian Tiga Zona Waktu Indonesia', description: 'Peta wilayah dan perbandingan waktu WIB, WITA, dan WIT', sampleParams: { zona: 'wita', label: 'X' }, fase: ['C'] },
  { id: 'prakiraan_cuaca_sd', category: 'Sains / IPAS', name: 'Simbol & Tabel Prakiraan Cuaca', description: 'Simbol cuaca cerah, berawan, mendung, dan hujan dalam jadwal mingguan SD', sampleParams: { targetHari: 'Rabu', label: 'X' }, fase: ['B'], mapel: ['IPAS', 'Bahasa Indonesia'] },
  { id: 'bagan_sda_sd', category: 'Sains / IPAS', name: 'Klasifikasi Sumber Daya Alam (SDA)', description: 'Pengelompokan SDA dapat diperbarui dan tidak dapat diperbarui beserta contohnya', sampleParams: { target: 'tidak_diperbarui', label: 'X' }, fase: ['B', 'C'] },
  { id: 'pilah_sampah_sd', category: 'Sains / IPAS', name: 'Pemilahan Sampah 3 Warna', description: 'Tempat sampah Hijau (Organik), Kuning (Anorganik), dan Merah (B3)', sampleParams: { target: 'anorganik', label: 'X' }, fase: ['A', 'B', 'C'], mapel: ['IPAS', 'TDBA', 'Pendidikan Pancasila'] },

  // =========================================================================
  // 8. LITERASI, IPS, BUDAYA & BAHASA SD (FASE A, B, C)
  // =========================================================================
  { id: 'simbol_kartografi', category: 'Literasi & Sosial', name: 'Simbol Standar Peta (Legenda)', description: '6 simbol peta dasar (gunung, sungai, danau, bandara, rel kereta api)', sampleParams: { pointer: 'gunung_aktif', label: 'X' }, fase: ['B', 'C'], mapel: ['IPAS'] },
  { id: 'garis_lintang_bujur', category: 'Literasi & Sosial', name: 'Garis Lintang, Bujur & Khatulistiwa', description: 'Globe bola dunia dengan garis khatulistiwa (0°) dan letak geografis Indonesia', sampleParams: { pointer: 'khatulistiwa', label: 'X' }, fase: ['C'], mapel: ['IPAS'] },
  { id: 'garis_wallace_weber', category: 'Literasi & Sosial', name: 'Garis Wallace & Weber (Persebaran Fauna)', description: 'Peta zona fauna Asiatis, Peralihan, dan Australis di Indonesia', sampleParams: { pointer: 'peralihan', label: 'X' }, fase: ['C'], mapel: ['IPAS'] },
  { id: 'alur_kegiatan_ekonomi', category: 'Literasi & Sosial', name: 'Alur Kegiatan Ekonomi Masyarakat', description: 'Rantai kegiatan produksi (produsen), distribusi (distributor), dan konsumsi', sampleParams: { pointer: 'distribusi', label: 'X' }, fase: ['B', 'C'], mapel: ['IPAS'] },
  { id: 'koperasi_sekolah', category: 'Literasi & Sosial', name: 'Struktur & Nilai Koperasi Sekolah', description: 'Bagan sederhana organisasi dan manfaat koperasi sekolah', sampleParams: { pointer: 'pengurus', label: 'X' }, fase: ['C'], mapel: ['IPAS', 'Pendidikan Pancasila'] },
  { id: 'pohon_keluarga_genealogi', category: 'Literasi & Sosial', name: 'Pohon Silsilah Keluarga', description: 'Silsilah garis keturunan tiga generasi (kakek/nenek, orang tua, anak, sepupu)', sampleParams: { pointer: 'ayah', label: 'X' }, fase: ['A', 'B'], mapel: ['Bahasa Indonesia', 'IPAS', 'Bahasa Inggris'] },
  { id: 'denah_kelas_sd', category: 'Literasi & Sosial', name: 'Denah Tempat Duduk Kelas SD', description: 'Denah meja siswa untuk memahami posisi depan, belakang, kiri, dan kanan', sampleParams: { target: 'B2', label: 'X' }, fase: ['A', 'B'], mapel: ['Bahasa Indonesia', 'Matematika'] },
  { id: 'jadwal_piket_sd', category: 'Literasi & Sosial', name: 'Tabel Jadwal Piket Kelas SD', description: 'Stimulus tabel jadwal petugas kebersihan kelas untuk literasi membaca tabel', sampleParams: { targetHari: 'Rabu', label: 'X' }, fase: ['A', 'B'], mapel: ['Bahasa Indonesia', 'Pendidikan Pancasila'] },
  { id: 'diagram_mindmap_paragraf', category: 'Literasi & Sosial', name: 'Peta Pikiran Gagasan Pokok Paragraf', description: 'Mind map gagasan pokok (ide utama) di tengah dan 4 gagasan pendukung', sampleParams: { pointer: 'pokok', label: 'X' }, fase: ['B', 'C'], mapel: ['Bahasa Indonesia'] },
  { id: 'struktur_fabel_alur_cerita', category: 'Literasi & Sosial', name: 'Alur Cerita Fabel / Narasi', description: 'Bagan alur cerita: Orientasi, Komplikasi, Resolusi, dan Amanat', sampleParams: { pointer: 'komplikasi', label: 'X' }, fase: ['B', 'C'], mapel: ['Bahasa Indonesia'] },
  { id: 'jenis_paragraf_induktif_deduktif', category: 'Literasi & Sosial', name: 'Paragraf Deduktif, Induktif & Campuran', description: 'Letak kalimat utama di awal, akhir, atau awal & akhir paragraf', sampleParams: { pointer: 'deduktif', label: 'X' }, fase: ['C'], mapel: ['Bahasa Indonesia'] },
  { id: 'unsur_iklan_media_cetak', category: 'Literasi & Sosial', name: 'Unsur-Unsur Iklan Media Cetak', description: 'Komponen iklan: judul, gambar ilustrasi, keunggulan produk, dan ajakan', sampleParams: { pointer: 'headline', label: 'X' }, fase: ['C'], mapel: ['Bahasa Indonesia'] },
  { id: 'poster_pengumuman_sd', category: 'Literasi & Sosial', name: 'Bagian Poster & Pengumuman Sekolah', description: 'Identifikasi judul, gambar ilustrasi, dan kalimat ajakan pada poster SD', sampleParams: { target: 'ajakan', label: 'X' }, fase: ['B', 'C'], mapel: ['Bahasa Indonesia'] },
  { id: 'candi_dan_peninggalan_sejarah', category: 'Literasi & Sosial', name: 'Peninggalan Sejarah Candi Hindu & Buddha', description: 'Perbedaan ciri arsitektur candi Hindu dan candi Buddha di Nusantara', sampleParams: { pointer: 'stupa', label: 'X' }, fase: ['B', 'C'], mapel: ['IPAS'] },
  { id: 'rumah_adat_nusantara', category: 'Literasi & Sosial', name: 'Rumah Adat Tradisional Nusantara', description: '4 ragam rumah adat (Rumah Gadang, Joglo, Tongkonan, Honai)', sampleParams: { pointer: 'gadang', label: 'X' }, fase: ['B', 'C'], mapel: ['IPAS', 'Pendidikan Pancasila', 'Seni Budaya'] },

  // =========================================================================
  // 9. BAHASA INDONESIA & BAHASA INGGRIS SD
  // =========================================================================
  { id: 'rambu_lalu_lintas', category: 'Bahasa', name: 'Rambu Lalu Lintas', description: 'Simbol rambu larangan (merah), perintah (biru), peringatan (kuning), petunjuk', sampleParams: { kategori: 'larangan', jenis: 'dilarang_parkir', label: 'X' }, fase: ['A', 'B'], mapel: ['Bahasa Indonesia', 'Pendidikan Pancasila'] },
  { id: 'preposition_place', category: 'Bahasa', name: 'Prepositions of Place (English)', description: 'Visualisasi posisi benda (in, on, under, between) dalam Bahasa Inggris SD', sampleParams: { posisi: 'on', label: 'X' }, fase: ['B', 'C'], mapel: ['Bahasa Inggris'] },
  { id: 'denah_rumah_english', category: 'Bahasa', name: 'Rooms in a House (English)', description: 'Denah ruangan rumah (Living Room, Bedroom, Kitchen, Bathroom) Bahasa Inggris SD', sampleParams: { target: 'kitchen', label: 'X' }, fase: ['B', 'C'], mapel: ['Bahasa Inggris'] },

  // =========================================================================
  // 10. PANCASILA & KEWARGANEGARAAN SD
  // =========================================================================
  { id: 'perisai_pancasila', category: 'Pancasila & Kewarganegaraan', name: 'Perisai Garuda Pancasila', description: 'Perisai 5 ruang simbol sila Pancasila dengan penunjuk sila target X', sampleParams: { sila: 1, label: 'X' }, fase: ['A', 'B', 'C'] },
  { id: 'struktur_kelas_desa', category: 'Pancasila & Kewarganegaraan', name: 'Struktur Organisasi Kelas & Desa', description: 'Bagan pengurus kelas (Wali Kelas, Ketua, Sekretaris, Bendahara) atau Desa', sampleParams: { mode: 'kelas', target: 'bendahara', label: 'X' }, fase: ['B'] },
  { id: 'struktur_pemda', category: 'Pancasila & Kewarganegaraan', name: 'Struktur Hirarki Pemerintahan Daerah', description: 'Bagan hirarki pemerintahan dari Provinsi, Kabupaten, Kecamatan hingga RT', sampleParams: { targetLevel: 'kecamatan', label: 'X' }, fase: ['B', 'C'] },
  { id: 'norma_masyarakat', category: 'Pancasila & Kewarganegaraan', name: 'Empat Norma Kehidupan Masyarakat', description: 'Norma agama, kesusilaan, kesopanan, dan hukum beserta sumbernya', sampleParams: { pointer: 'hukum', label: 'X' }, fase: ['B', 'C'] },

  // =========================================================================
  // 11. PJOK & KESEHATAN SD
  // =========================================================================
  { id: 'piring_gizi_seimbang', category: 'PJOK & Kesehatan', name: 'Isi Piringku (Gizi Seimbang)', description: 'Bagan piring makan 4 porsi gizi seimbang (pokok, sayur, lauk, buah) & air putih', sampleParams: { pointer: 'makanan_pokok', label: 'X' }, fase: ['A', 'B', 'C'], mapel: ['PJOK', 'IPAS'] },
  { id: 'piramida_aktivitas_fisik', category: 'PJOK & Kesehatan', name: 'Piramida Aktivitas Fisik Anak SD', description: 'Tingkatan aktivitas gerak jasmani harian anak SD hingga pembatasan gawai', sampleParams: { pointer: 'dasar', label: 'X' }, fase: ['B', 'C'], mapel: ['PJOK'] },
  { id: 'lapangan_olahraga', category: 'PJOK & Kesehatan', name: 'Denah Lapangan Olahraga', description: 'Denah garis batas dan zona lapangan sepak bola atau bola voli', sampleParams: { olahraga: 'sepak_bola', label: 'X' }, fase: ['B', 'C'], mapel: ['PJOK'] },
  { id: 'lapangan_atletik', category: 'PJOK & Kesehatan', name: 'Denah Lintasan Atletik', description: 'Denah lintasan lari oval, sektor tolak peluru, dan bak lompat jauh', sampleParams: { pointer: 'lari', label: 'X' }, fase: ['C'], mapel: ['PJOK'] },
  { id: 'rambu_sekolah_sd', category: 'PJOK & Kesehatan', name: 'Rambu Keselamatan Sekolah Ramah Anak', description: 'Simbol jalur evakuasi, titik kumpul gempa, cuci tangan, dan dilarang berlari', sampleParams: { target: 'evakuasi', label: 'X' }, fase: ['A', 'B', 'C'], mapel: ['PJOK', 'Bahasa Indonesia', 'Pendidikan Pancasila'] },

  // =========================================================================
  // 12. SENI & BUDAYA (SBdP) SD
  // =========================================================================
  { id: 'tangga_nada', category: 'Seni & Budaya (SBdP)', name: 'Garis Paranada & Tangga Nada', description: '5 garis paranada, kunci G, dan not balok diatonis C4 sampai C5', sampleParams: { nadaTarget: 'G', label: 'X' }, fase: ['B', 'C'] },
  { id: 'lingkaran_warna', category: 'Seni & Budaya (SBdP)', name: 'Lingkaran Warna Primer & Sekunder', description: 'Roda 6 warna percampuran warna primer dan sekunder', sampleParams: { pointer: 'sekunder', label: 'X' }, fase: ['A', 'B'] },
  { id: 'alat_musik_tradisional', category: 'Seni & Budaya (SBdP)', name: 'Alat Musik Tradisional & Cara Main', description: '4 instrumen musik daerah (Angklung, Sasando, Tifa, Kolintang)', sampleParams: { pointer: 'angklung', label: 'X' }, fase: ['B', 'C'] },
  { id: 'motif_batik_nusantara', category: 'Seni & Budaya (SBdP)', name: 'Ragam Motif Batik Nusantara', description: '4 pola batik klasik Indonesia (Parang, Mega Mendung, Kawung, Ceplok)', sampleParams: { pointer: 'megamendung', label: 'X' }, fase: ['B', 'C'] },
  { id: 'senjata_tradisional_nusantara', category: 'Seni & Budaya (SBdP)', name: 'Ragam Senjata Tradisional Nusantara', description: '4 senjata adat daerah (Keris, Rencong, Kujang, Mandau)', sampleParams: { pointer: 'keris', label: 'X' }, fase: ['B', 'C'] },
  { id: 'tarian_daerah_nusantara', category: 'Seni & Budaya (SBdP)', name: 'Ragam Tarian Tradisional Nusantara', description: '4 tarian daerah (Tari Saman, Tari Piring, Tari Pendet, Tari Jaipong)', sampleParams: { pointer: 'saman', label: 'X' }, fase: ['B', 'C'] },

  // =========================================================================
  // 13. KODING & KOMPUTASI SD (KURIKULUM KODING & KA SD)
  // =========================================================================
  { id: 'koding_panah_sd', category: 'Koding & Komputasi', name: 'Koding Unplugged: Peta Panah Algoritma', description: 'Grid algoritma panah arah ↑ ↓ ← → dari Start menuju Goal untuk Koding SD', sampleParams: { pola: 1, missingStep: 5, label: 'X' }, fase: ['A', 'B'] },
  { id: 'dekomposisi_koding_sd', category: 'Koding & Komputasi', name: 'Berpikir Komputasional: Dekomposisi', description: 'Memecah aktivitas harian menjadi 4 urutan langkah logis terstruktur', sampleParams: { target: 'step3', label: 'X' }, fase: ['B', 'C'] },
  { id: 'grid_maze_koding', category: 'Koding & Komputasi', name: 'Grid Maze Robot Koding', description: 'Labirin grid 4×4 dengan rintangan batu, goal bintang, dan kartu blok perintah', sampleParams: { pola: 1, targetStep: 3, label: 'X' }, fase: ['B', 'C'] },
  { id: 'flowchart', category: 'Koding & Komputasi', name: 'Diagram Alir Sederhana (Flowchart)', description: 'Bagan alir algoritma sederhana (mulai, input, keputusan ya/tidak, selesai)', sampleParams: { pointer: 'kondisi', label: 'X' }, fase: ['C'] },
  { id: 'koding_blok_percabangan', category: 'Koding & Komputasi', name: 'Koding Scratch: Blok Percabangan (If-Else)', description: 'Visual blok Scratch logika jika ... maka ... jika tidak ...', sampleParams: { kondisi: 'nilai ≥ 75', label: 'X' }, fase: ['C'] },
  { id: 'koding_blok_perulangan', category: 'Koding & Komputasi', name: 'Koding Scratch: Blok Perulangan (Repeat)', description: 'Visual blok Scratch loop repeat (ulangi N kali) untuk menggambar pola', sampleParams: { loopCount: 4, label: 'X' }, fase: ['C'] },
  { id: 'koding_variabel_operator', category: 'Koding & Komputasi', name: 'Koding Scratch: Blok Variabel & Skor', description: 'Visual balok Scratch operasi hitung dan variabel skor permainan', sampleParams: { varName: 'skor', op: '+', nilai: 10, label: 'X' }, fase: ['C'] }
];

/**
 * Katalog lengkap 200 template visual stimulus SVG 100% Kurikulum Merdeka SD (Fase A, B, C)
 */
export function getVisualCatalog(): VisualCatalogItem[] {
  return RAW_SD_CATALOG.map((item) => ({
    ...item,
    fase: item.fase || DEFAULT_FASE_BY_CATEGORY[item.category],
    mapel: item.mapel || DEFAULT_MAPEL_BY_CATEGORY[item.category]
  }));
}

/**
 * Konversi string/angka kelas SD (1-6) ke Fase Kurikulum Merdeka (A, B, C)
 */
export function kelasToVisualFase(kelas?: string | number): VisualFase | null {
  const raw = String(kelas || '').trim().toUpperCase();
  if (!raw) return null;
  if (raw.includes('FASE A') || raw === 'A') return 'A';
  if (raw.includes('FASE B') || raw === 'B') return 'B';
  if (raw.includes('FASE C') || raw === 'C') return 'C';
  const m = raw.match(/\b([1-6])\b/) || raw.match(/\b(I|II|III|IV|V|VI)\b/);
  if (!m) return null;
  const v = m[1];
  if (v === '1' || v === '2' || v === 'I' || v === 'II') return 'A';
  if (v === '3' || v === '4' || v === 'III' || v === 'IV') return 'B';
  return 'C';
}

function normalizeMapelBucket(mapel?: string): string {
  const m = (mapel || '').toLowerCase();
  if (m.includes('matematika')) return 'matematika';
  if (m.includes('ipas') || m.includes('ipa') || m.includes('sains') || m.includes('ips')) return 'ipas';
  if (m.includes('pancasila') || m.includes('pkn') || m.includes('ppkn')) return 'pancasila';
  if (m.includes('inggris') || m.includes('english')) return 'bahasa inggris';
  if (m.includes('bahasa indonesia') || m.includes('literasi')) return 'bahasa indonesia';
  if (m.includes('koding') || m.includes('komputasi') || m.includes('informatika') || m.includes('kecerdasan')) return 'koding dan ka';
  if (m.includes('pjok') || m.includes('jasmani') || m.includes('olahraga')) return 'pjok';
  if (m.includes('seni') || m.includes('sbdp') || m.includes('budaya') || m.includes('sunda')) return 'seni budaya';
  if (m.includes('tdba') || m.includes('tatanen') || m.includes('lingkungan')) return 'tdba';
  return m.trim();
}

const SD_TOPIC_STOPWORDS = new Set([
  'dan', 'yang', 'untuk', 'pada', 'dari', 'dalam', 'kelas', 'sd', 'bab', 'tema',
  'materi', 'tentang', 'dengan', 'atau', 'serta', 'secara', 'siswa', 'murid',
  'sekitar', 'kita', 'hidup', 'sehari', 'hari', 'dasar', 'sederhana'
]);

const SD_SHORT_TOKENS = new Set(['ai', 'ka', 'b3', '2d', '3d', 'rt', 'rw']);

/**
 * Kamus ekspansi konsep & sinonim Kurikulum Merdeka SD agar topik/bab nyata guru
 * tetap menjangkau seluruh 200 template SVG SD tanpa bias ke urutan atas katalog.
 */
const SD_TOPIC_SYNONYMS: Record<string, string[]> = {
  ekosistem: ['rantai', 'jaring', 'simbiosis', 'piramida', 'makanan', 'trofik'],
  tumbuhan: ['akar', 'batang', 'daun', 'bunga', 'fotosintesis', 'vegetatif', 'tulang'],
  tanaman: ['tumbuhan', 'akar', 'daun', 'bunga', 'fotosintesis', 'vegetatif'],
  hewan: ['metamorfosis', 'daur', 'paruh', 'kaki', 'pernapasan', 'herbivora', 'karnivora', 'omnivora'],
  adaptasi: ['paruh', 'kaki', 'burung', 'kaktus', 'xerofit', 'hidrofit'],
  pancaindra: ['indra', 'mata', 'telinga', 'lidah', 'hidung', 'pengecap', 'pembau'],
  indra: ['pancaindra', 'mata', 'telinga', 'lidah', 'hidung', 'pengecap', 'pembau'],
  panas: ['kalor', 'konduksi', 'konveksi', 'radiasi', 'termos', 'suhu', 'termometer'],
  kalor: ['panas', 'konduksi', 'konveksi', 'radiasi', 'termos', 'suhu', 'wujud'],
  energi: ['listrik', 'plta', 'plts', 'pltb', 'surya', 'angin', 'panas', 'termos', 'konduksi', 'baterai'],
  surya: ['planet', 'bumi', 'bulan', 'gerhana', 'rotasi', 'revolusi', 'fase', 'lapisan'],
  antariksa: ['tata', 'surya', 'planet', 'bulan', 'fase', 'gerhana', 'rotasi', 'revolusi'],
  bumi: ['lapisan', 'rotasi', 'revolusi', 'musim', 'gerhana', 'fase', 'bulan', 'khatulistiwa', 'lintang'],
  geografis: ['peta', 'indonesia', 'kartografi', 'legenda', 'simbol', 'lintang', 'bujur', 'wallace', 'zona', 'skala'],
  peta: ['indonesia', 'kartografi', 'legenda', 'simbol', 'skala', 'denah', 'kompas', 'lintang', 'zona'],
  gaya: ['otot', 'pegas', 'gesek', 'gravitasi', 'magnet', 'pesawat', 'tuas', 'katrol', 'miring', 'poros'],
  datar: ['persegi', 'segitiga', 'trapesium', 'jajar', 'belah', 'layang', 'lingkaran', 'heksagon', 'gabungan', 'simetri', 'petak'],
  ruang: ['kubus', 'balok', 'tabung', 'kerucut', 'bola', 'prisma', 'limas', 'jaring', 'satuan'],
  jaring: ['kubus', 'balok', 'limas', 'prisma', 'kerucut', 'tabung'],
  pecahan: ['desimal', 'persen', 'pita', 'operasi', 'perbandingan', 'grid', 'garis'],
  bilangan: ['ten', 'bond', 'dienes', 'tempat', 'bersusun', 'porogapit', 'faktor', 'garis', 'uang'],
  operasi: ['bersusun', 'perkalian', 'pembagian', 'porogapit', 'pecahan', 'bulat', 'garis'],
  perkalian: ['kelompok', 'bersusun', 'faktor'],
  pembagian: ['porogapit', 'faktor'],
  pengukuran: ['mistar', 'meteran', 'timbangan', 'neraca', 'gelas', 'literan', 'jam', 'kalender', 'stopwatch', 'busur', 'tangga', 'satuan', 'baku'],
  waktu: ['jam', 'digital', 'selisih', 'kalender', 'stopwatch', 'kecepatan'],
  data: ['diagram', 'batang', 'garis', 'lingkaran', 'pictogram', 'turus', 'tabel'],
  statistik: ['diagram', 'batang', 'garis', 'lingkaran', 'pictogram', 'turus'],
  peluang: ['spinner', 'skala', 'kelereng'],
  paragraf: ['mindmap', 'gagasan', 'ide', 'deduktif', 'induktif'],
  ide: ['pokok', 'gagasan', 'mindmap', 'paragraf'],
  gagasan: ['pokok', 'mindmap', 'paragraf', 'deduktif', 'induktif'],
  cerita: ['fabel', 'alur', 'orientasi', 'komplikasi', 'resolusi'],
  fabel: ['alur', 'cerita', 'narasi'],
  iklan: ['poster', 'pengumuman', 'media', 'cetak'],
  poster: ['iklan', 'pengumuman'],
  budaya: ['rumah', 'adat', 'musik', 'batik', 'senjata', 'tarian', 'candi'],
  seni: ['tangga', 'nada', 'warna', 'musik', 'batik', 'tarian', 'rumah'],
  pemerintahan: ['pemda', 'desa', 'kelas', 'struktur', 'koperasi'],
  organisasi: ['kelas', 'desa', 'koperasi', 'pemda', 'struktur'],
  algoritma: ['koding', 'panah', 'dekomposisi', 'maze', 'flowchart', 'percabangan', 'perulangan', 'variabel'],
  komputasional: ['dekomposisi', 'koding', 'panah', 'maze', 'flowchart'],
  scratch: ['percabangan', 'perulangan', 'variabel', 'blok', 'koding'],
  lingkungan: ['sampah', 'sda', 'siklus', 'ekosistem', 'tumbuhan'],
  olahraga: ['lapangan', 'atletik', 'aktivitas', 'fisik', 'piramida', 'gizi'],
  kesehatan: ['gizi', 'piring', 'aktivitas', 'fisik', 'rambu', 'gigi', 'organ'],
  house: ['rumah', 'rooms', 'kitchen', 'bedroom'],
  preposition: ['place', 'posisi', 'under', 'between'],
  time: ['jam', 'analog', 'clock']
};

/**
 * Routing Top-K dinamis: pilih K kandidat SVG SD paling relevan dari seluruh 200 katalog
 * berdasarkan mata pelajaran, kelas/fase (A/B/C), dan topik/materi soal.
 */
export function selectTopKVisualTemplatesForPrompt(
  mapel: string,
  kelas?: string | number,
  topik?: string,
  k = 16
): VisualCatalogItem[] {
  const catalog = getVisualCatalog();
  const bucket = normalizeMapelBucket(mapel);
  const fase = kelasToVisualFase(kelas);
  const rawTokens = Array.from(new Set(
    (topik || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => (w.length >= 3 || SD_SHORT_TOKENS.has(w)) && !SD_TOPIC_STOPWORDS.has(w))
  ));

  const synonymTokens = new Set<string>();
  for (const tok of rawTokens) {
    const syns = SD_TOPIC_SYNONYMS[tok];
    if (!syns) continue;
    for (const s of syns) {
      if (!rawTokens.includes(s)) synonymTokens.add(s);
    }
  }
  const expandedTokens = Array.from(synonymTokens);

  const scored = catalog.map((item) => {
    let score = 0;
    let directHits = 0;
    let synonymHits = 0;
    const itemMapels = (item.mapel || []).map((x) => normalizeMapelBucket(x));
    const primaryMatched = bucket
      ? (itemMapels[0] === bucket || (itemMapels[0] && (itemMapels[0].includes(bucket) || bucket.includes(itemMapels[0]))))
      : false;
    const secondaryMatched = !primaryMatched && bucket
      ? itemMapels.slice(1).some((im) => im === bucket || im.includes(bucket) || bucket.includes(im))
      : false;

    if (bucket === 'matematika') {
      if (primaryMatched) score += 14;
      else if (secondaryMatched) score += 9;
      else score -= 30;
    } else if (bucket) {
      if (primaryMatched) score += 12;
      else if (secondaryMatched) score += 8;
      else score -= 5;
    }

    if (fase && item.fase) {
      if (item.fase.includes(fase)) {
        score += 6;
        if (fase === 'A' && item.fase.length === 1) score += 2;
      } else if (fase === 'A' && item.fase.includes('B')) {
        score += 1;
      } else if (fase === 'B') {
        score += 1;
      } else if (fase === 'C' && item.fase.includes('B')) {
        score += 1;
      }
    }

    const idNameHaystack = `${item.id.replace(/_/g, ' ')} ${item.name}`.toLowerCase();
    const descHaystack = `${item.description} ${item.category}`.toLowerCase();

    for (const tok of rawTokens) {
      if (idNameHaystack.includes(tok)) {
        score += 12;
        directHits++;
      } else if (descHaystack.includes(tok)) {
        score += 7;
        directHits++;
      }
    }

    let synonymBoost = 0;
    for (const syn of expandedTokens) {
      if (idNameHaystack.includes(syn)) {
        synonymBoost += 5;
        synonymHits++;
      } else if (descHaystack.includes(syn)) {
        synonymBoost += 3;
        synonymHits++;
      }
    }
    score += Math.min(15, synonymBoost);

    if (rawTokens.includes('datar') && !rawTokens.includes('ruang') && item.category === 'Geometri 3D') {
      score -= 8;
    } else if (rawTokens.includes('ruang') && !rawTokens.includes('datar') && item.category === 'Geometri 2D') {
      score -= 8;
    }

    return { item, score, directHits, synonymHits, mapelSpan: item.mapel?.length || 1 };
  });

  scored.sort((a, b) =>
    (b.score - a.score)
    || (b.directHits - a.directHits)
    || (b.synonymHits - a.synonymHits)
    || (a.mapelSpan - b.mapelSpan)
  );
  const positive = scored.filter((s) => s.score > 0);
  const picked = (positive.length >= Math.min(6, k) ? positive : scored).slice(0, Math.max(1, k));
  return picked.map((s) => s.item);
}

/**
 * Format daftar Top-K SVG SD menjadi blok panduan ringkas untuk disuntikkan ke prompt AI.
 */
export function formatTopKVisualPromptBlock(
  mapel: string,
  kelas?: string | number,
  topik?: string,
  k = 16
): string {
  const top = selectTopKVisualTemplatesForPrompt(mapel, kelas, topik, k);
  if (top.length === 0) return '';
  const faseLabel = kelasToVisualFase(kelas);
  const header = `REKOMENDASI TOP-${top.length} TEMPLATE SVG SD PALING RELEVAN${faseLabel ? ` (FASE ${faseLabel})` : ''}${topik ? ` UNTUK TOPIK "${topik.slice(0, 80)}"` : ''} (IKUTI NAMA "type" & FIELD "params", TETAPI WAJIB VARIASIKAN NILAI ANGKA/TARGETNYA — JANGAN COPY-PASTE ANGKA CONTOH!):`;
  const lines = top.map((it) => `            - ${it.name}: { "type": "${it.id}", "params": ${JSON.stringify(it.sampleParams || {})} }`);
  return `\n          * ${header}\n${lines.join('\n')}`;
}
