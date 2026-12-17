# PANDUAN ARSITEKTUR & FONDASI SISTEM RUANG KKG DIGITAL
> **Dokumen Panduan Teknis & Fondasi Konfigurasi Sistem ("1 untuk Semua")**  
> Dibuat untuk memudahkan AI, pengembang, dan operator memahami seluruh arsitektur, basis data, integrasi multi-tenant, serta aturan bisnis proyek tanpa membuang banyak waktu penelusuran (*token & time efficient*).

---

## 1. Filosofi Inti: "1 untuk Semua" (Single Codebase Multi-Tenant Fleet)

Proyek ini dibangun di atas prinsip **Satu Basis Kode untuk Seluruh Gugus/Kecamatan** (*Single Codebase Multi-Tenant Fleet Architecture*).
- **Satu Sumber Kode (*Source of Truth*):** Seluruh perbaikan logika bisnis, antarmuka (UI/UX), mesin pembuat dokumen Word (`.docx`), integrasi kecerdasan buatan (AI), dan manajemen kurikulum hanya ditulis satu kali di repositori ini.
- **Isolasi Database & Tenant:** Setiap gugus atau kecamatan memiliki instalasi mandiri di Cloudflare Pages dengan database Cloudflare D1 dan R2 Bucket yang terpisah secara fisik. Perubahan data di satu gugus tidak akan mencemari gugus lainnya.
- **Otomatisasi Deployment Fleet:** Sekali kode diperbaiki di repositori ini, skrip fleet (`scripts/fleet-deploy.mjs`) akan membangun bundle sekali (`npm run build`) dan mendistribusikannya ke seluruh situs gugus secara otomatis.

---

## 2. Aturan Wajib Alur Kerja Pengembangan (SOP: Local-First Workflow)

> [!IMPORTANT]
> **ATURAN MUTLAK BAGI AI & PENGEMBANG (WAJIB DIPATUHI):**
> 1. **Kerjakan & Uji di Lokal Terlebih Dahulu (Local-First):**
>    - Dilarang keras melakukan perbaikan atau eksperimen langsung pada situs *live production*.
>    - Semua perbaikan bug, penambahan fitur, perubahan styling CSS, maupun perbaikan API **wajib dikerjakan dan diverifikasi di server lokal (`http://localhost:5173`)**.
> 2. **Wajib Menjalankan Automated Test (`npm test`):**
>    - Sebelum menyatakan pekerjaan selesai, jalankan `npm test`.
>    - Seluruh 1.300+ pengujian unit dan integrasi wajib **100% PASS** tanpa ada regresi.
> 3. **Verifikasi Visual / Interaksi Lokal:**
>    - Pastikan fungsi yang diperbaiki sudah terbukti berjalan normal di browser lokal sebelum dilaporkan ke pengguna.
> 4. **Konfirmasi & Push ke Git (Otomatis Deploy ke Cloudflare Fleet):**
>    - Setelah hasil di lokal dipastikan sesuai dan disetujui, barulah kode di-*commit* dan di-*push* ke Git repository (`main`).
>    - **Otomatisasi Cloudflare via GitHub Actions:** Setiap `git push` ke branch `main` secara otomatis memicu workflow [`.github/workflows/deploy-fleet.yml`](.github/workflows/deploy-fleet.yml) yang menjalankan `npm run deploy:fleet` ke seluruh klaster Cloudflare Pages (primary + seluruh gugus). Jadi **tidak perlu menjalankan `node scripts/fleet-deploy.mjs` secara manual setelah push**, kecuali bila perlu deploy manual/darurat atau menjalankan migrasi D1 (`--migrate`).
>    - Ingat: **1 kali push ke `main` akan langsung memperbarui seluruh website KKG gugus secara serentak**. Oleh karena itu, kode lokal harus benar-benar bersih dan bebas bug sebelum di-push.

---

## 3. Peta Topologi Cluster & Hubungan Antar Web KKG

Setiap gugus/kecamatan didaftarkan dalam file konfigurasi JSON di folder `installations/<slug>.json`:

| Cluster / Gugus | Domain / URL Utama | Pages Project Name | Database D1 Name | Karakteristik Khusus |
| :--- | :--- | :--- | :--- | :--- |
| **KKG Gugus 3 Wanayasa** | `https://ruangkkg.my.id` | `kkg-wanayasa` (Primary) | `kkg-wanayasa-db` | Gugus utama Wanayasa, sekretariat SDN 2 Nangerang, profil Purwakarta |
| **KKG Kiarapedes (Gugus 1)** | `https://genthara.com` / `kkg-kiarapedes.pages.dev` | `kkg-kiarapedes` | `kkg-kiarapedes-db` | Gugus Kiarapedes, sekretariat SDN 1 Pusakamulya |
| **KKG Gugus 2 Kiarapedes** | `kkg-gugus2krp.pages.dev` | `kkg-gugus-2-kiarapedes` | `kkg-gugus-2-kiarapedes-db` | Klaster pecahan Kiarapedes |
| **KKG Gugus 1 Wanayasa** | `kkg-gugus1wny.pages.dev` | `kkg-gugus-1-wanayasa` | `kkg-gugus-1-wanayasa-db` | Klaster Gugus 1 Wanayasa |
| **KKG Gugus 2 Wanayasa** | `kkg-gugus2wny.pages.dev` | `kkg-gugus-2-wanayasa` | `kkg-gugus-2-wanayasa-db` | Klaster Gugus 2 Wanayasa |

### Mekanisme Personalisasi Organisasi Per Cluster
Setiap cluster memiliki tabel `settings` yang memuat identitas dinamis:
- `nama_kkg`, `gugus`, `kecamatan`, `kabupaten`, `provinsi`
- `alamat_sekretariat`, `email_kkg`, `nama_ketua`
- `theme_color` (misal `emerald`, `indigo`, `burgundy`)
- `region_profile` (misal `purwakarta` untuk muatan lokal TdBA)
- Logo KKG & Favicon dinamis

---

## 4. Arsitektur Database (Cloudflare D1 & SQLite)

Sistem menggunakan **Cloudflare D1** (berbasis SQLite terdistribusi di edge) di production, dan **Miniflare SQLite** di pengembangan lokal.

### A. Lokasi Database Lokal vs Remote
- **Remote (Cloudflare Edge):** Dikelola via binding `c.env.DB`.
- **Lokal (Dev Server Vite):** Disimpan di `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/`.

> [!IMPORTANT]
> **Peringatan Sinkronisasi Lokal vs Remote:**  
> Ketika menjalankan dev server lokal (`npm run dev`), sistem membaca database lokal di folder `.wrangler/`. Data guru, sekolah, dan kop surat yang diinput di situs *live production* **tidak otomatis berada di lokal**.  
> Untuk menyinkronkan data sekolah & kop surat dari remote ke lokal, jalankan:
> ```bash
> node scripts/sync-sekolah-to-local.js
> ```

### B. Tabel-Tabel Utama
1. `users`: Akun guru, admin, dan operator (`id`, `nama`, `email`, `password_hash`, `role`, `sekolah_id`, `is_approved`, `nip`).
2. `sekolah`: Master data sekolah anggota gugus (`id`, `nama`, `npsn`, `tipe`, `alamat`, `kepala_sekolah`, `nip_kepala_sekolah`, `jumlah_guru`, `kop_surat_url`).
3. `sessions`: Manajemen token & sesi autentikasi cookie.
4. `ai_providers`: Registry custom provider AI, model, API key terenkripsi, prioritas failover, dan batas token.
5. `ai_generation_logs`: Audit trail dan telemetri pemakaian AI untuk pemeringkatan sekolah.
6. `cp_master`: Master Capaian Pembelajaran Kurikulum Merdeka (BSKAP 046/2025 dan Mulok TdBA).
7. `settings`: Konfigurasi identitas organisasi dan parameter aplikasi per tenant.
8. `audit_logs`: Pencatatan aktivitas admin (hapus data, ubah role, reset sandi).

---

## 5. Manajemen Pengguna & Autentikasi

### A. Role & Hak Akses
- **`admin`**: Memiliki akses penuh ke panel kontrol (`/admin`), manajemen user, persetujuan guru baru, pengaturan AI provider, kurikulum master, dan penghapusan data.
- **`operator`**: Membantu administrasi operasional dan pelaporan tanpa akses destruktif ke provider AI / sistem inti.
- **`guru`**: Pengguna standar pendidik; dapat menggunakan semua modul kurikulum (Analisis CP, TP, ATP, Prota, Promes, RPP, Kisi-kisi/Asesmen, Bank Soal, Pembuat Slide, Game Edukasi).

### B. Alur Pendaftaran & Verifikasi
1. Guru mendaftar secara mandiri melalui form registrasi (`/login` tab Daftar).
2. Guru memilih nama sekolah dari daftar sekolah yang terdaftar di database cluster tersebut.
3. Sistem menjalankan fungsi `findMatchingSchool` di `src/lib/school-normalizer.ts` untuk mengaitkan akun dengan `sekolah_id` yang valid.
4. Akun baru berstatus `is_approved = 0` (menunggu persetujuan admin), kecuali cluster disetel otomatis menerima atau user dibuat langsung oleh admin.
5. Admin dapat menyetujui, menolak (`reject`), mengubah role, atau mereset password di panel Admin -> Pengguna.

---

## 6. Master Data Sekolah & Sistem Kop Surat

### A. Data Sekolah
Setiap sekolah di gugus memiliki atribut lengkap:
- `nama`: Nama resmi sekolah (misal: `SDN 2 Nangerang`).
- `npsn`: Nomor Pokok Sekolah Nasional (8 digit).
- `tipe`: `negeri` atau `swasta`.
- `alamat`: Alamat lengkap sekolah (digunakan di kop surat dan cover dokumen).
- `kepala_sekolah` & `nip_kepala_sekolah`: Penandatangan resmi dokumen administrasi guru.
- `is_sekretariat`: Menandai sekolah tempat sekretariat KKG berada.
- `kop_surat_url`: Gambar kop surat resmi sekolah.

### B. Penyimpanan & Optimasi Kop Surat
- Pengguna mengunggah gambar kop surat (PNG/JPG) di modal Edit Sekolah.
- Browser secara otomatis mengompresi gambar via HTML5 Canvas (resolusi lebar maksimum 800px, JPEG quality 0.70) menjadi string **Base64 Data URL** berukuran ringkas (~25 KB – 35 KB).
- String ini disimpan pada kolom `kop_surat_url` di tabel `sekolah`.
- Generator dokumen Word (`src/lib/docx/*.ts`) otomatis menyematkan gambar ini pada bagian *Header* dokumen Word resmi.

> [!CAUTION]
> **Aturan Wajib Rendering Frontend (`sekolah.js`):**  
> DILARANG menyuntikkan objek sekolah lengkap atau string Base64 langsung ke dalam atribut inline HTML, contoh yang salah:  
> `❌ <button onclick='editSekolah(${JSON.stringify(s)})'>`  
> Karakter petik tunggal pada nama (seperti `H.Ujang Ma'mun`) dan ukuran Base64 kop surat akan merusak DOM parsing browser.  
> **Gunakan pola aman dengan Map:**  
> `✔️ <button onclick="editSekolahById('${s.id}')">`

---

## 7. Provider AI & Mesin Failover Otomatis

Aplikasi mendukung berbagai penyedia kecerdasan buatan (*AI Providers*) yang dapat dikonfigurasi melalui Admin -> Provider AI:
1. **Google Gemini:** Gemini 2.0 Flash, Gemini 1.5 Flash/Pro.
2. **OpenAI / Compatible:** GPT-4o, GPT-4o-mini.
3. **Anthropic Claude:** Claude 3.5 Sonnet / Haiku.
4. **Groq:** LLaMA 3.3 70B Versatile (latensi ultra-rendah).
5. **OpenRouter:** Agregator multi-model.
6. **Ollama:** Provider lokal/on-premise.
7. **Vultr Serverless / Unsplash:** Pembuatan visual ilustrasi soal & slide presentasi.

### Logika Failover (Keandalan Tinggi)
- Provider memiliki kolom `priority` (angka terkecil = prioritas tertinggi) dan `is_active`.
- Mesin pemanggil AI (`src/services/ai.ts`) secara otomatis mencoba provider prioritas pertama.
- Jika terjadi *rate limit* (HTTP 429), saldo habis, atau timeout, sistem otomatis melakukan **fallback langsung ke provider aktif berikutnya** tanpa memutus pengalaman guru.
- Kunci API disimpan dalam bentuk terenkripsi menggunakan kunci enkripsi internal aplikasi (`ENCRYPTION_KEY`).

---

## 8. Peringkat Penggunaan AI per Sekolah (AI Leaderboard & Telemetry)

Setiap kali modul kecerdasan buatan digunakan oleh guru (RPP, Asesmen, Pembuat Slide, Analisis CP, Soal TTS/Crossword), sebuah rekaman audit dicatat di tabel `ai_generation_logs`:
- Kolom: `user_id`, `user_nama`, `sekolah`, `feature_type`, `mata_pelajaran`, `topik`, `duration_ms`, `created_at`.

### Endpoint Analitik Sekolah (`GET /api/admin/analytics/schools`)
Menghasilkan leaderboard dan statistik agregasi:
1. **Total Aktivitas Per Sekolah:** Jumlah kumulatif pembuatan dokumen AI per sekolah.
2. **Distribusi per Fitur:** Rincian RPP, Asesmen/Soal, dan Slide Presentasi.
3. **Guru Teraktif (*Top Teacher*):** Nama guru yang paling produktif memanfaatkan AI di masing-masing sekolah.
4. **Filter Waktu:** Dapat difilter berdasarkan bulan aktif atau sepanjang waktu (`all`).
5. Ditampilkan di Admin Dashboard untuk memantau adopsi digital sekolah anggota gugus.

---

## 9. Arsitektur Admin Mode (Modular SPA)

Panel admin (`/admin`) dibangun dengan arsitektur Single Page Application modular yang bersih di `public/static/js/pages/admin-modules/`:
- `dashboard.js`: Menampilkan metrik utama, grafik adopsi, dan leaderboard sekolah.
- `users.js`: Manajemen user, filter sekolah, status persetujuan, penetapan role.
- `sekolah.js`: Tabel sekolah, modal edit sekolah, kompresi kop surat, bulk selection.
- `cp.js`: Manajemen Capaian Pembelajaran, tambah/edit CP BSKAP 046/2025 & Mulok TdBA.
- `ai-providers.js`: Kelola endpoint, uji latensi API secara langsung, quick presets.
- `settings.js`: Konfigurasi profil organisasi gugus, sekretariat, dan tema visual.
- `logs.js`: Monitoring log aktivitas administratif dan jejak audit sensitif.
- `shared-state.js`: Manajemen modal global yang aksesibel dan undo action bar.

---

## 10. Mesin Kurikulum & Generator Dokumen Word (.docx)

### A. Capaian Pembelajaran & Mulok Khusus Purwakarta (TdBA)
- **BSKAP No. 046 Tahun 2025:** Menjadi acuan standar seluruh mapel nasional Fase A hingga Fase C (SD).
- **Tatanen di Bale Atikan (TdBA):** Mapel muatan lokal khusus Kabupaten Purwakarta berbasis pertanian alami dan pembentukan karakter ekologis.
- **Elemen Resmi TdBA (Panca Niti):**
  1. *Niti Harti* (Memahami)
  2. *Niti Surti* (Merasakan/Menghayati)
  3. *Niti Bukti* (Membuktikan/Praktik Nyata)
  4. *Niti Bakti* (Mengabdi/Membaktikan Diri)
  5. *Sajati* (Menjadi Karakter Sejati)
  *(Catatan: Jangan mencampuradukkan TdBA dengan elemen Koding KA).*

### B. Generator Dokumen Word (`src/lib/docx/`)
Menghasilkan 7 ragam dokumen kurikulum siap cetak:
1. Analisis Capaian Pembelajaran & TP
2. Alur Tujuan Pembelajaran (ATP Elemen)
3. Program Tahunan (Prota)
4. Program Semester (Promes)
5. Rincian Pekan Efektif (RPE)
6. Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)
7. Modul Ajar / RPP Berdiferensiasi

> [!TIP]
> **Aturan Ceklis Dokumen Word:**  
> Untuk tabel interval KKTP, simbol ceklis (`✓` / Unicode `\u2713`) **wajib** menggunakan font `Segoe UI Symbol` berukuran 13pt tebal (*emerald color*), bukan `Times New Roman`, agar Microsoft Word desktop tidak menggantinya menjadi simbol aneh/karakter Arab.

---

## 11. Peta Struktur Direktori Proyek

```text
├── .installations/        # Konfigurasi wrangler hasil build fleet (CI/CD)
├── installations/         # Profil JSON tiap cluster gugus (Wanayasa, Kiarapedes, dll)
├── migrations/            # File SQL skema D1 (0001 s.d. 0044)
├── public/                # Aset statis & SPA Client
│   └── static/
│       ├── css/           # Styling kustom
│       └── js/
│           ├── pages/     # Halaman aplikasi (admin.js, analisis-cp.js, kisi.js, dll)
│           │   └── admin-modules/ # Modul panel kontrol admin
│           ├── api.js     # HTTP client wrapper & CSRF handler
│           └── state.js   # Client-side state store
├── scripts/               # Utilitas deployment, sync, dan audit
│   ├── fleet-deploy.mjs   # Skrip deployment seluruh cluster Pages
│   ├── sync-sekolah-to-local.js # Sinkronisasi master sekolah remote ke lokal
│   └── sync-curriculum.mjs# Sinkronisasi master CP antar database
├── src/                   # Backend Hono.js (Cloudflare Workers/Pages)
│   ├── lib/               # Helper (auth, docx, crypto, normalizer, ratelimit)
│   ├── routes/            # Endpoint REST API (admin, auth, analisis-cp, sekolah, rpp)
│   ├── services/          # Layanan eksternal (ai.ts, unsplash.ts, docx)
│   └── index.tsx          # Entrypoint server Hono & SSR router
├── tests/                 # Rangkaian automated unit & integration tests (Vitest)
├── wrangler.jsonc         # Konfigurasi Cloudflare Pages project utama
└── package.json           # Dependensi & skrip NPM
```

---

## 12. Panduan Cepat Menjalankan & Memelihara Proyek

### 1. Menjalankan Server Lokal (Development)
```bash
npm run dev
```
Aplikasi berjalan pada: `http://localhost:5173`

### 2. Menjalankan Seluruh Rangkaian Uji Otomatis
```bash
npm test
```
*(Seluruh 1365+ skenario pengujian wajib lulus sebelum perubahan di-deploy).*

### 3. Menyinkronkan Data Sekolah Remote ke Lokal
Jika data sekolah di lokal kosong setelah clone baru:
```bash
node scripts/sync-sekolah-to-local.js
```

### 4. Deploy Pembaruan ke Seluruh Gugus (Fleet Deployment)
- **Otomatis (Default):** Cukup `git push origin main`. Workflow GitHub Actions [`.github/workflows/deploy-fleet.yml`](.github/workflows/deploy-fleet.yml) otomatis menjalankan `npm run deploy:fleet` ke seluruh proyek Cloudflare Pages armada KKG — tidak perlu deploy manual lagi setelah push.
- **Manual / Migrasi D1 (Opsional):** Hanya dijalankan bila perlu deploy manual dari lokal atau menerapkan migrasi D1 ke seluruh database gugus (dengan flag `--migrate`):
```bash
node scripts/fleet-deploy.mjs
# atau dengan migrasi D1:
node scripts/fleet-deploy.mjs --migrate
```

---

## 13. Modul Asesmen / Kisi-Kisi & Catatan Solusi Masalah Kritis

Modul pembuatan soal asesmen (`/kisi`) merupakan salah satu modul dengan integrasi AI, validasi standar Puspendik, sinkronisasi state live-edit, dan generator Word (`.docx`) yang paling kompleks. Berikut adalah jejak teknis dan arsitektur penting yang telah diselesaikan agar AI/developer berikutnya memahami alurnya:

### A. Dukungan Opsi Fleksibel Kelas Bawah (Fase A - Kelas 1, 2, 3)
- **Problem:** Pembuatan soal untuk kelas bawah (Kelas 1, 2, 3) yang meminta PG dan Isian menyebabkan seluruh butir PG hilang dari kanvas (hanya isian yang muncul).
- **Akar Masalah:** Di [src/lib/assessment-validator.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/assessment-validator.ts), validator Puspendik sebelumnya mengunci bahwa setiap butir soal PG wajib memiliki 4 opsi (`A, B, C, D`). Padahal secara regulasi pedagogis nasional, soal Fase A (Kelas 1–3) hanya memiliki 3 opsi (`A, B, C`). Akibatnya seluruh PG kelas rendah didiskualifikasi oleh validator server.
- **Solusi Arsitektur:** Diperbarui agar mendeteksi jenjang kelas (`Fase A` / `Kelas 1`, `Kelas 2`, `Kelas 3`) secara dinamis. Jika kelas rendah, validator menerima 3 opsi (`A, B, C`). Untuk Kelas 4–6, tetap mewajibkan 4 opsi (`A, B, C, D`). Dilindungi oleh unit test di [tests/assessment-validator-earlygrade.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/assessment-validator-earlygrade.test.ts).

### B. Pembersihan Halusinasi Teks Stimulus Gambar (*Phantom Image Prefix*)
- **Problem:** Butir soal isian atau uraian yang tidak memiliki gambar sering diawali teks halusinasi model AI seperti *"Look at the picture! ..."* atau *"Perhatikan gambar di bawah! ..."*.
- **Akar Masalah:** Model bahasa sering menambahkan frasa klise konteks visual ke dalam teks stem soal meskipun stimulus gambar tidak disertakan atau gagal dibuat.
- **Solusi Arsitektur:** Di [src/routes/kisi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/kisi.ts), ditambahkan sanitasi pembersihan frasa halusinasi gambar pada teks soal teks murni (`stripPhantomImagePrefixes`), sehingga soal tetap terbaca logis dan rapi bagi siswa.

### C. Eliminasi Dialog Konfirmasi Tertunda yang Mengganggu (*Pending Modal*)
- **Problem:** Pengguna sering mendapati dialog modal peringatan merah bertuliskan: *"Konfirmasi: Masih ada proses asesmen sebelumnya yang hasilnya belum dipastikan. Mulai proses baru dengan biaya AI terpisah? (Batal / Ya, Lanjutkan)"*. Hal ini membuat guru bingung karena proses sebelumnya sebenarnya sudah gagal/selesai.
- **Akar Masalah:** Penyimpanan jejak percobaan (`pendingAttempt`) di `localStorage` tidak terhapus saat terjadi kegagalan jaringan atau pembatalan, sehingga memblokir pembuatan soal berikutnya.
- **Solusi Arsitektur:** Di [public/static/js/pages/kisi.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/kisi.js), modal konfirmasi yang menghambat tersebut dihilangkan. Sistem sekarang secara otomatis membersihkan draf usang yang gagal di latar belakang (`clearPendingGeneration`) dan langsung memproses pembuatan soal baru tanpa menghalangi alur kerja guru.

### D. Ekspor & Unduh Berkas DOCX Tangguh (*Graceful Image Failure*)
- **Problem:** Jika satu saja gambar soal gagal dibuat atau tidak dapat dimuat (misal tautan usang atau timeout), tombol **Unduh .docx** macet dan menampilkan pesan kesalahan merah: *"File belum dibuat karena gambar pada Soal ... nomor ... tidak tersedia..."*.
- **Akar Masalah:** Fungsi `generateAsesmenDocx` di [public/static/js/asesmen-docx.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/asesmen-docx.js) menerima opsi `allowMissingImages: true` dari `kisi.js`. Namun pada baris akhir tepat sebelum pengemasan berkas (`Packer.toBlob(doc)`), fungsi `validatePreparedAssessmentImages` dipanggil tanpa memeriksa `allowMissingImages`, sehingga `AssessmentImagePreflightError` dilempar secara prematur.
- **Solusi Arsitektur:** Baris validasi akhir dibungkus dengan `if (!allowMissingImages) { ... }`. Ketika `allowMissingImages: true`, berkas `.docx` akan langsung dihasilkan tanpa melempar error. Butir soal yang gambarnya gagal tetap memiliki nomor, teks soal, dan opsi yang utuh di Word, sementara gambar yang berhasil tetap disematkan dengan sempurna. Dilindungi oleh unit test di [tests/assessment-docx-image-preflight.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/assessment-docx-image-preflight.test.ts).

### E. Tabel Kisi-Kisi 9 Kolom (Elemen & CP + Tujuan Pembelajaran / TP)
- **Problem:** Tabel matriks Kisi-Kisi sebelumnya hanya memiliki 8 kolom (`No, CP, Materi Pokok, ...`) tanpa menampilkan **Elemen CP** dan belum memiliki kolom **Tujuan Pembelajaran (TP)**.
- **Solusi Arsitektur:**
  - Prompt AI di [src/routes/kisi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/kisi.ts) (baik `buildAssessmentPrompt` maupun `buildBatchRegeneratePrompt`) kini mewajibkan field `elemen` dan `tp` untuk seluruh butir PG, Isian, dan Uraian.
  - Kanvas Kisi-Kisi & modal Live Edit di [public/static/js/pages/kisi.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/kisi.js) serta tabel Word di [public/static/js/asesmen-docx.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/asesmen-docx.js) ditingkatkan menjadi **9 kolom**: `No | Elemen & Capaian Pembelajaran (CP) | Tujuan Pembelajaran (TP) | Materi Pokok | Indikator Soal | Level | Bentuk | No.Soal | Kunci` (lebar proporsional `4/20/17/12/20/6/7/6/8%`, kompatibel mundur untuk paket lama tanpa `elemen`/`tp`).
  - Dilindungi unit test di [tests/kisi-kisi-table.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/kisi-kisi-table.test.ts).

### F. Perbaikan Ekspor Lokal, Cetak/PDF, Escape Kanvas & Menjodohkan Deterministik (Paket 1)
- **Buka Blokir Ekspor & Cetak Draf Lokal:** [public/static/js/pages/kisi.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/kisi.js) (`createAssessmentDocx` & `#btn-print`) kini mengizinkan unduh `.docx` dan cetak langsung untuk paket yang dibuka dari *Riwayat Lokal* / salinan offline (saat `packageId` kosong dan tidak dalam status gagal/konflik), sambil tetap menjalankan `flush()` sebelum ekspor untuk paket server.
- **Layout Cetak/PDF Bersih:** Banner `#kisi-print-warning` diberi `print:hidden` dan aturan `@media print` agar tidak pernah tercetak ke kertas siswa; halaman 1 kosong saat mencetak tab *Kisi-Kisi* atau *Kunci & Rubrik* dihilangkan dengan menonaktifkan `page-break-before` pada mode tab tunggal.
- **Escape HTML & Konsistensi Menjodohkan/DOCX:** Opsi PG, kolom Menjodohkan, petunjuk TTS, Kunci Jawaban, dan Rubrik kini melewati `escapeHtml()` (menutup celah XSS sekaligus mencegah simbol matematika `<` / `>` lenyap di kanvas). Urutan kolom kanan Menjodohkan disatukan lewat helper deterministik [public/static/js/menjodohkan-order.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/menjodohkan-order.js) agar urutan layar, cetak, Word, dan huruf kunci (`C (jawaban)`) selalu identik. Instruksi PG di `.docx` juga otomatis `A, B, atau C` untuk soal 3 opsi (Kelas 1–3). Dilindungi unit test di [tests/assessment-paket1.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/assessment-paket1.test.ts).

### G. Efisiensi AI, Chunking Quality Gate, Paralelisasi Gambar & `cleanPromptDebris` Aman (Paket 2)
- **Delta PG Refill & Opsi A–C Kelas Bawah:** Di [src/routes/kisi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/kisi.ts), `refillMissingPG` kini hanya mengaudit butir tambahan baru (*delta draft*) tanpa mengaudit ulang seluruh PG yang sudah lolos, dan `pgRefillPrompt` otomatis meminta `A-C` untuk Kelas 1–3.
- **Chunking AI Verifier & Fix Double-Count:** Di [src/lib/assessment-validator.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/assessment-validator.ts), Tier 2 AI Verifier memecah paket besar menjadi maksimal **15 soal per panggilan** dengan remapping index per-chunk agar output JSON tidak terpotong di batas 8.192 token, serta menghilangkan perhitungan ganda `flagged_count`.
- **Paralelisasi Gambar + Retry Bentrok + Timeout Wikimedia:** Pengambilan stimulus gambar PG di [src/routes/kisi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/kisi.ts) berjalan paralel (`IMAGE_CONCURRENCY = 3`) dengan retry berurutan 1x apabila terjadi bentrokan URL duplikat. Seluruh panggilan Wikipedia/Wikimedia di [src/services/unsplash.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/services/unsplash.ts) dipasangi timeout 10 detik (`AbortController`).
- **Sanitasi `cleanPromptDebris` Selektif:** Di [src/routes/kisi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/kisi.ts), [public/static/js/pages/kisi.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/kisi.js), dan [public/static/js/asesmen-docx.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/asesmen-docx.js), regex sapu jagat `[...]` dihapus dan diganti pembersihan spesifik tag prompt Indonesia & Inggris (`[gambar: ...]`, `[image: ...]`, `[picture: ...]`, `[diagram: ...]`, dll.) agar interval matematika `[0, 5]`, rumpang `[...]`, dan soal Bahasa Inggris `He [go] to school` tetap utuh. Dilindungi unit test di [tests/assessment-paket2.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/assessment-paket2.test.ts).

### H. Pengamanan Endpoint `GET /api/kisi/proxy-image` (Paket 3 Ringan)
- **Lokasi:** [src/routes/kisi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/kisi.ts) (`isBlockedProxyHost` & `GET /proxy-image`).
- **Solusi Arsitektur:**
  - Wajib autentikasi sesi (`requireSession` ➔ `401` jika tanpa login).
  - Perlindungan SSRF penuh: memblokir `localhost`, `*.local`, `*.internal`, seluruh rentang IPv4 privat (`0.*`, `10.*`, `127.*`, `169.254.*`, `172.16–31.*`, `192.168.*`, `100.64–127.*`), IPv6 loopback/link-local `fe80::/10`/ULA/IPv4-mapped, serta menolak HTTP redirect (`redirect: 'manual'` ➔ `403`).
  - Whitelist ketat hanya untuk gambar raster (`image/png`, `image/jpeg`, `image/webp`, `image/gif`; menolak HTML/SVG dengan `415`), batas ukuran streaming **5 MiB** lewat `ReadableStream` reader (`413` tanpa OOM pada respons *chunked*), timeout 10 detik, `X-Content-Type-Options: nosniff`, dan `Cache-Control: private, max-age=86400`.
  - Dilindungi unit test keamanan di [tests/kisi-assessment.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/kisi-assessment.test.ts).

---

## 14. Modul Program Sekolah & Program Kerja KKG — Standar Akademis, Paritas Preview & Keamanan (Paket A–E Ringan)

Pembaruan menyeluruh pada fitur **Program Sekolah** (`/program-sekolah`) dan **Program Kerja KKG** (`/proker`) agar luaran DOCX, pratinjau kanvas, cetak/PDF, serta alur penyimpanan memenuhi standar penulisan akademis Indonesia, Tata Naskah Dinas Pendidikan, dan keamanan akses multi-pengguna:

### A. Standar Penulisan Akademis & Tata Naskah Dinas DOCX (Paket A)
- **Tata Letak Multi-Section A4 4-4-3-3 cm:** [src/lib/docx/program-sekolah.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/docx/program-sekolah.ts) diubah menjadi 5 section terstruktur: (1) Cover formal tanpa label literal `"COVER"` & deteksi otomatis `DINAS PENDIDIKAN KOTA/KABUPATEN`, (2) Bagian Awal bernomor Romawi kecil (`i–iv`) meliputi Lembar Pengesahan sejajar, Kata Pengantar dinamis, Daftar Isi, serta Daftar Tabel & Daftar Lampiran, (3) BAB I–III(A,B) bernomor Arab mulai `1` dengan `Heading 1/2` & `keepNext`, (4) Matriks Action Plan 12 Bulan berorientasi **A4 Landscape**, dan (5) BAB III(D) RAB, BAB IV–V, **DAFTAR PUSTAKA** hanging-indent, serta **Lampiran 1 SK Dinas** (`Menimbang`, `Mengingat`, `MEMUTUSKAN: KESATU–KETIGA`, TTD Kepala Sekolah) dan Lampiran 2–3 siap isi tanpa klaim angka fiktif.
- **Kaidah Tipografi & EYD V:** `createAcademicRuns` merender inline `**bold**` / `*italic*`, cetak miring otomatis istilah asing/Latin akademis, menghapus prefiks ganda (`A. A.`, `1. 1.`), penomoran caption tabel (`Tabel 3.1–3.3`), serta border tabel kontras cetak monokrom.

### B. Akurasi Substansi, Regulasi 2025/2026 & Koherensi Antar-Bab (Paket B)
- **Pembaruan Regulasi & 7 KAIH Resmi:** [src/routes/program-sekolah.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/program-sekolah.ts) menyelaraskan daftar resmi **7 KAIH** (*SEB 3 Menteri No. 1/2025* & *SE Sesjen Kemendikdasmen No. 14/2025*), menambahkan *Permendikdasmen No. 10/2025* & *GSS 5 Sehat*, serta memfilter regulasi lokal Purwakarta otomatis via `getLegalListForProgram(template, kota)` bagi sekolah di luar Purwakarta.
- **Koherensi Lintas Bab & Fix Action Plan/RAB:** `buildPreviousChaptersContext` meneruskan ringkasan BAB I–III ke prompt bab berikutnya; `parseAcademicMonths` mendukung angka/nama/rentang bulan Indonesia; bug double-checkmark Action Plan di [renderers.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah/renderers.js) dihapus; `total_anggaran` dihitung deterministik dari penjumlahan baris RAB; harmonisasi istilah `siswa`/`peserta didik` ➔ `murid` menjaga judul regulasi pada `dasar_hukum` tetap utuh.

### C. Paritas Preview ↔ DOCX, Form Pengesahan Lengkap, Live Edit & Anti-Duplikasi Arsip (Paket C)
- **Form Pengesahan & Arsip `PUT /:id`:** [program-sekolah.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah.js) dan [downloaders.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah/downloaders.js) menyediakan 5 input pengesahan lengkap (Jabatan Penyusun, Tanggal Pengesahan, Ketua Komite, Pengawas, NIP Pengawas), tombol **Perbarui Arsip** via `PUT /api/program-sekolah/:id` agar revisi tidak menduplikasi arsip, live recalculation total RAB saat kolom biaya diedit, serta auto-save draf lokal dengan pemulihan otomatis.
- **Paritas Preview, XSS & Cetak/PDF:** [renderers.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah/renderers.js) dan [src/styles/input.css](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/styles/input.css) menyamakan tampilan kanvas dengan DOCX (termasuk Daftar Pustaka, Tabel 3.1–3.3, SK Dinas, escaping XSS penuh, atribut `contenteditable` nyata di seluruh BAB I–V) serta memperbaiki `@media print` A4 tanpa double-padding maupun halaman kosong terakhir.

### D. Hardening Keamanan (IDOR) & Upgrade Proker KKG (Paket D)
- **Anti-IDOR & Rate Limit:** `GET /api/program-sekolah/:id` kini menegakkan kepemilikan (`user_id` atau `admin`/`super_admin` ➔ `403` untuk operator lain), dilengkapi `AbortSignal`, sanitasi `Content-Disposition`, dan rate limit khusus mode penuh (`15/jam`) & mode 4-bab (`40/jam`).
- **Proker KKG Akademis:** [src/routes/proker.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/proker.ts), [src/lib/docx/proker.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/docx/proker.ts), [src/lib/docx/helpers.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/docx/helpers.ts), [src/lib/mistral.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/mistral.ts), dan [public/static/js/pages/proker.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/proker.js) mendukung peran `super_admin` & Bearer token, memperbarui regulasi 2025/2026 (*PP 4/2022*, *Permendikdasmen 13/2025*, *Perdirjen GTK 2626/2023*), menerapkan margin A4 4-4-3-3 cm + Romawi/Arab + spasi 1,5, memperbaiki bold/underline nama Ketua pada tanda tangan, serta menambahkan pratinjau akademis HTML & Cetak/PDF terformat rapi.

### E. Daftar Isi Bersih Tanpa Pop-up Word, Live-Edit Lossless, Dedicated Studio View & Isolasi Draf Per-Akun
- **DOCX Tanpa Pop-up Peringatan Word:** DOCX Program Sekolah & Proker KKG menghilangkan `updateFields: true` agar file terbuka langsung di Microsoft Word tanpa dialog kuning *"This document contains fields..."*, sambil tetap mempertahankan kerangka Daftar Isi dot-leader yang terisi rapi (tanpa angka fiktif pada bab isi), gaya `Heading 1/2` resmi, serta melewati duplikasi blok `LEMBAR PENGESAHAN` pada arsip Proker lama.
- **Dedicated Document Studio View (Opsi 1):** [program-sekolah.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah.js), [renderers.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah/renderers.js), dan [proker.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/proker.js) memisahkan penuh Form View dan Document Studio View, dilengkapi **Document Outline Sidebar** di sisi kiri (desktop), lembaran kertas A4 di atas desk surface, serta bar pemulihan dokumen aktif saat kembali ke form.
- **Lossless Live-Edit & Placeholder Bersih:** `serializeEditableElementToMarkdown()` + `onlyDirty: true` menjaga format `**bold**` / `*italic*` saat sinkronisasi; kolom tanda tangan kosong memakai `data-placeholder` + CSS `:empty::before` dengan default backend `''` agar titik-titik tidak pernah masuk ke data.
- **Persistensi `spesifik_input` & Draf Per-Akun:** Parameter spesifik Step 3 tersimpan di `metadata.spesifik_input` dan terpulihkan penuh saat dokumen dibuka dari Arsip; draf `localStorage` dipisahkan per `user.id` (`kkg_program_sekolah_draft_v1_u<id>`), ditandai `synced: true` usai masuk Arsip, dan dibersihkan otomatis saat `logout()` di [public/static/js/main.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/main.js).
- Seluruh paket dilindungi unit & integration test di [tests/program-sekolah.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/program-sekolah.test.ts) (40 test lulus).

### F. Publikasi untuk Seluruh Guru, Layout Master-Detail 1 Layar (Opsi 1A) & Auto-Prefill Organisasi (2026-12-06 — `a497a8f`, `9a038c1`)
- **Layout Master-Detail Satu Layar Penuh (Opsi 1A):** [program-sekolah.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah.js) dan [src/styles/feature-composition.css](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/styles/feature-composition.css) merampingkan banner atas, memindahkan *Identitas Sekolah & Pengesahan* ke bar lipat penuh di atas (`<details id="program-identity-disclosure">`, 3 kolom lega saat dibuka + ringkasan status otomatis), serta menyusun area utama menjadi 2 kolom seimbang (`1.55fr : 1fr`) — kiri berisi grid 3×3 seluruh 9 kartu Program (langsung terlihat tanpa scroll), kanan berisi panel Parameter Khusus sticky & tombol Generate.
- **Auto-Prefill Pengawas & NIP dari Organisasi + Fix Radio Card Pengesahan:** Nama Pengawas, NIP Pengawas, dan Kabupaten otomatis terisi dari pengaturan Organisasi (`state.settings` + fallback `/api/settings/public`) pada Program Sekolah maupun Lembar Pengesahan Proker KKG ([src/lib/docx/helpers.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/docx/helpers.ts)). Pilihan kartu **Dinas (4 TTD)** vs **Internal (2 TTD)** diperbaiki agar kebal dari override `.fw-action`/`.fw-badge` & FontAwesome (hanya kartu aktif bercentang biru solid, kartu non-aktif berlingkaran kosong, plus catatan informatif mode Internal).
- **Publikasi Penuh untuk Semua Pendidik (Non-Beta):**
  - Middleware [src/routes/program-sekolah.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/program-sekolah.ts) dibuka untuk seluruh pengguna terautentikasi (guru, operator, admin, super admin) sambil mempertahankan anti-IDOR arsip pribadi, rate limit ekspor (`40/jam/user`) untuk `/docx`, `/docx-lampiran`, `/kaldik-excel`, serta batas ukuran arsip `1,5 MB`.
  - [public/static/js/main.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/main.js), [public/static/js/layouts/workspace.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/layouts/workspace.js), dan [public/static/js/pages/educator-dashboard.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/educator-dashboard.js) melepas batasan admin & label `Beta`, membuka akses di sidebar utama, top nav, Mobile AI Sheet, serta menambahkan kartu pintasan **Program Sekolah** di Beranda Pendidik (grid responsif 4 kolom tablet / 2×2 ponsel).
  - Halaman menampilkan `renderLockedFeature` bagi tamu belum login, tidak mengisi nama sekolah fiktif jika profil guru belum lengkap (otomatis membuka panel Identitas & fokus input saat validasi), dan Kata Pengantar mode bertahap adaptif wilayah (Purwakarta vs non-Purwakarta).
  - [src/routes/admin.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/admin.ts) mendeduplikasi baris `PROGRAM_SEKOLAH_SECTION` agar 1 dokumen mode bertahap (4 bab) dihitung sebagai 1 dokumen pada analitik & peringkat sekolah/guru.

### G. Penyempurnaan 9 Template, Kaldik Excel Dinamis, Standar PBD & Kop Surat SK (Prioritas 1 & 2)
- **Konektivitas Penuh Input Form ke Prompt AI & Kaldik Excel:** Seluruh input spesifik (`targetBuku` GLS, `targetLevel` & `aksiUtama` Adiwiyata, `jadwalIbadah` & `toleransi` Keagamaan, `narasumber` HBG, `tujuanKustom` Kustom) kini tersambung penuh pada mode penuh & per bab. Pada [src/lib/kaldik-excel-generator.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/kaldik-excel-generator.ts), pilihan **5 Hari vs 6 Hari Kerja** kini mengatur penandaan akhir pekan Sabtu serta perhitungan **Hari Efektif (`HE`)** dinamis di Sheet 2 & 3, mencetak tabel penyesuaian PHBI/daerah/kustom di Sheet 1, dan mengikuti `tanggal_pengesahan`.
- **Multi-Pilih Chip, Konsistensi 5 Hari Kerja & Preset Cepat:** [templates.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah/templates.js) mengubah **8 Dimensi Profil Lulusan** (Kokurikuler) dan **Pembiasaan Ibadah Rutin** (Keagamaan) menjadi chip multi-pilih interaktif, menyelaraskan jadwal **HBG** ke pola 1 pekan sekali **Senin–Jumat siang setelah KBM selesai**, memperbaiki teks **7 KAIH** (memasukkan *Berolahraga* & *Tidur Cepat*) serta subjudul **UKS GSS 5 Sehat**, mengganti `Sabtu Bersih` ➔ `Jumat Bersih`, dan menambahkan 3 **Preset Cepat** pada kartu *Program Inovasi Kustom* (*Sekolah Ramah Anak & TPPK*, *Ekstrakurikuler & Pramuka*, *Digitalisasi & Koding/AI SD*).
- **Konteks Berbasis Data (Rapor Pendidikan & Pagu BOSP), Kop Surat SK & Lampiran Praktis:** Menambahkan panel opsional **Konteks Rapor Pendidikan & Pagu BOSP/ARKAS** yang disuntikkan ke prompt BAB I–IV; menyisipkan **Kop Surat resmi sekolah** (`kop_surat_url`) pada bagian atas **Lampiran 1 SK Kepala Sekolah** di DOCX (Cover tetap bersih); memperkaya **HBG Lampiran 3** menjadi 10 baris Daftar Hadir + kotak **Notula & RTL**; serta melengkapi **Adiwiyata Lampiran 2** dengan seluruh **6 Aspek PRLH resmi (PermenLHK P.52/2019)** dan Lampiran 3 formulir kosong siap isi adaptif wilayah.

### H. Perbaikan Tabel DOCX Microsoft Word & Matriks Mingguan HBG 4 Pekan/Bulan
- **Fix Penggabungan Tabel & Lebar DXA Fixed di Word:** [src/lib/docx/program-sekolah.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/docx/program-sekolah.ts) menambahkan `createTableSpacer()` di antara seluruh tabel berdekatan (memperbaiki bug Word yang sebelumnya menggabungkan tabel *Susunan Personalia Tim Pelaksana* dengan *Blok TTD SK* sehingga tabel bergeser ke kanan), mengunci seluruh tabel Portrait (`7938 twips` = 14 cm penuh) & Landscape (`13436 twips`) dengan `TableLayoutType.FIXED` + `WidthType.DXA` (`createFixedTable`), mengubah perataan sel *Tugas Pokok* ke rata kiri agar bebas spasi renggang, serta memberi `pageBreak` sebelum Lampiran 2 dan Lampiran 3.
- **Matriks Jadwal Mingguan HBG (4 Pekan/Bulan):** Khusus `hari-belajar-guru`, Action Plan di [src/routes/program-sekolah.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/program-sekolah.ts), [renderers.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/program-sekolah/renderers.js), dan [src/lib/docx/program-sekolah.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/docx/program-sekolah.ts) menampilkan **Tabel 3.2a (Semester Ganjil: Jul–Des)** dan **Tabel 3.2b (Semester Genap: Jan–Jun)** dengan **4 sub-kolom pekan (`1 | 2 | 3 | 4`)** per bulan, 16–18 topik progresif mingguan (`jadwal_pekan`), serta baris rekap **Jumlah Pertemuan HBG per Bulan (`2×` / `4×`)** dan total sesi per semester (~36–40 sesi/tahun).

---

## 15. Audit Menyeluruh 20 Fitur: Quick Wins Prioritas 1 & Eksekusi Prioritas 2 (Poin 3 & 4)

### A. Prioritas 1 — Keamanan, Performa, CI/CD Gate & Pembukaan Program Sekolah Non-Purwakarta
- **Quality Gate CI/CD Fleet:** [.github/workflows/deploy-fleet.yml](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/.github/workflows/deploy-fleet.yml) menjalankan `npm test` penuh sebelum `npm run deploy:fleet` ke 5 klaster Cloudflare Pages.
- **Pembukaan 8 Template Umum Program Sekolah Lintas Daerah:** [src/index.tsx](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/index.tsx) mempersempit blokade regional `409` hanya pada Kaldik Purwakarta (`/api/program-sekolah/kaldik-events|kaldik-excel` & `/api/analisis-cp/docx/prota|promes|rpe`) sehingga instalasi `REGION_PROFILE='custom'` dapat menikmati 8 template umum Program Sekolah.
- **Hardening Data Publik & Privasi Sesi:** `GET /api/sekolah` pada [src/routes/sekolah.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/sekolah.ts) memangkas kolom sensitif/berat (`nip_kepala_sekolah`, `kop_surat_url` Base64, `alamat`) untuk akses anonim dropdown registrasi, sementara `GET /api/absensi/kegiatan` pada [src/routes/absensi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/absensi.ts) diproteksi dengan `requireSession`.
- **Optimasi Performa Runtime & Frontend:** `ensureBankSoalTables(db)` di [src/routes/banksoal.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/banksoal.ts) di-*cache* per instance `D1Database` (`WeakSet`/`WeakMap`), dan [public/static/js/pages/games.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/games.js) mengubah 7 modul game + bank soal statis (>370 KB) menjadi *on-demand dynamic `import()`*.

### B. Prioritas 2 (Poin 3 & 4) — 200 SVG SD Lintas Modul, QR Sertifikat Mandiri & Broadcast WhatsApp
- **200 SVG SD di Slide Presentasi (`/slide`) & Lampiran LKM RPP (`/rpp`):**
  - [src/routes/presentation.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/presentation.ts), [public/static/js/slides/scene.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/slides/scene.js), [public/static/js/slides/export.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/slides/export.js), dan [public/static/js/pages/slide.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/slide.js) menyematkan rekomendasi Top-8 katalog SVG SD, merender `svgStimulus` dengan bingkai proporsional (`contain`), mengekspor diagram SVG menjadi PNG tajam di PowerPoint `.pptx`, serta menyediakan panel interaktif **Katalog 200 Diagram SVG SD** di editor slide.
  - [src/routes/rpp.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/rpp.ts), [public/static/js/pages/rpp.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/rpp.js), dan [src/lib/docx/rpp.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/docx/rpp.ts) merender stimulus visual otomatis maupun manual pada Bagian B (*Masalah / Kasus*) LKM setiap pertemuan dan menyisipkannya ke dalam dokumen Word `.docx`.
- **QR Code Verifikasi Publik Mandiri & Salin Broadcast WhatsApp:**
  - [public/static/js/lib/qrcode-svg.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/lib/qrcode-svg.js), [public/static/js/pages/sertifikat.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/sertifikat.js), dan [src/routes/sertifikat.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/sertifikat.ts) menggantikan API pihak ketiga `api.qrserver.com` dengan encoder QR vektor ISO/IEC 18004 mandiri (*offline-capable*) serta mendukung pencarian publik `/verifikasi` menggunakan Nomor Sertifikat maupun Token Hash.
  - [public/static/js/lib/wa-broadcast.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/lib/wa-broadcast.js) menghadirkan tombol **Salin Broadcast WA** / **Salin WA** 1-klik di [pengumuman.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/pengumuman.js), [kalender.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/kalender.js), dan [absensi.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/absensi.js).

### C. Penyeimbang Kunci PG (A–C / A–D), Kunci Menurun per 5 Soal & Pedoman Penskoran KKTP
- **Balanced Key Rebalancer ([src/lib/assessment-validator.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/assessment-validator.ts), [src/routes/kisi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/kisi.ts)):** Menyeimbangkan distribusi kunci jawaban pasca-*AI Verifier* (`A, B, C` merata untuk Kelas 1–3/Fase A; `A, B, C, D` merata ~25% termasuk kunci `D` untuk Kelas 4–6/Fase B–C), dilengkapi *Smart Puspendik Order Guard* (melindungi pasangan pernyataan/rujukan huruf, serta mendukung pembalikan penuh deret angka monoton naik↔turun untuk Matematika), *Anti-Streak Guard* (maks 2 huruf sama berturut-turut), dan sinkronisasi `existingKeyCounts` saat regenerasi butir.
- **Kunci PG Menurun per 5 Soal & Pedoman Penskoran KKTP ([public/static/js/lib/asesmen-scoring.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/lib/asesmen-scoring.js), [public/static/js/pages/kisi.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/kisi.js), [public/static/js/asesmen-docx.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/asesmen-docx.js)):** Menyusun kunci PG secara vertikal tiap 5 nomor per kolom disertai rekap sebaran kunci, menghapus placeholder `TBD` pada skor maksimal uraian, serta menambahkan 4 blok Pedoman Penskoran baku Kurikulum Merdeka (Tabel Rekapitulasi Bobot & Skor Maksimal, Rumus Nilai Akhir, Tabel Konversi Cepat Nilai untuk PG murni ≤ 20 butir, dan Tabel 4 Interval KKTP + Tindak Lanjut) secara serentak di HTML/Print dan Word `.docx`.


---

## 16. Ringkasan Pekerjaan & Pembaruan Besar — 13 Desember 2026

Seluruh pekerjaan hari ini (**9 commit**: `cfaa412` s.d. `ed427f4`) telah terverifikasi penuh (`1.494/1.494` unit & integration test lulus, `47/47` migrasi D1 lulus, *build budget* & *secret check* bersih) dan ter-deploy merata ke seluruh **5 klaster Cloudflare Pages KKG** (`kkg-wanayasa`, `kkg-kiarapedes`, `kkg-gugus1wny`, `kkg-gugus2wny`, `kkg-gugus2krp`).

### Daftar Commit Hari Ini (13 Desember 2026)

| Commit | Jam | Ringkasan Perubahan |
| :--- | :--- | :--- |
| `cfaa412` | 12:28 | Overhaul Sertifikat Digital P0–P3 (dual sign-off Ketua & Pengawas, R2 TTD/stempel, WA magic link, HMAC snapshot, 3 tema A4, portofolio/manual/seri) & auto-migrate fleet CI |
| `27f464d` | 12:41 | Penyesuaian warna UI portal sertifikat mengikuti tema aktif klaster (menggantikan aksen kuning-emas hardcoded) & perbaikan wrap badge nomor sertifikat |
| `19f989d` | 19:21 | Program Sekolah Paket A+B (opsi **Literasi Selasa Pagi Purwakarta 20–30 menit**, kotak catatan universal, pemilih Fase, modal revisi, quality strip) & penyelarasan warna loading AI lintas semua generator |
| `60088a8` | 20:12 | Perbaikan error online Panel Kontrol Admin → Pengguna dengan fallback pra-migrasi `0045` untuk kolom `users.role_extended` pada `GET /api/admin/users` |
| `cce9295` | 20:37 | Redesign Landing Page Paket 1+2: hapus salinan *Upgrade Paket Pro* (100% gratis), sinkron penuh 6 tema warna portal & identitas dinamis lintas gugus |
| `826e351` | 20:51 | Rapikan header landing page (hapus tombol duplikat *Cek Sertifikat* di samping *Masuk Portal*) & padatkan headline hero menjadi *"Satu ruang untuk mengajar & berkarya."* |
| `cca0561` | 22:05 | Implementasi penuh **Audit 5 Pilar (Paket 1–5)**: hardening keamanan, stabilitas AI, lonjakan performa, kunci Light Mode ramah mata 40+, dan hygiene repo + tes integrasi |
| `43e97bd` | 22:14 | Fix CI/CD Fleet: hapus flag `--yes` yang tidak didukung Wrangler v4 pada `wrangler d1 migrations apply` |
| `ed427f4` | 22:23 | Fix CI/CD Fleet: stabilkan urutan assertion paralel pada `tests/assessment-docx-image-preflight.test.ts` & jadikan `--strict-migrate` opt-in agar deploy Pages seluruh klaster berjalan lancar |

---

### A. Sertifikat Digital (P0–P3) & Sinkronisasi Tema (`cfaa412`, `27f464d`)
- **Pengesahan Ganda & Verifikasi Kriptografi:** Alur tanda tangan berjenjang **Ketua KKG** dan **Pengawas Pembina**, penyimpanan aset TTD/stempel di R2, *magic link* WhatsApp untuk persetujuan cepat, *snapshot* penandatanganan HMAC-SHA256, 3 tema cetak A4, penerbitan portofolio/manual/program berseri, serta sinkronisasi skema migrasi hingga `0047`.
- **UI Adaptif Tema:** Seluruh elemen aksen kuning-emas *hardcoded* pada halaman Sertifikat diganti mengikuti 6 warna tema portal aktif, disertai perbaikan *line wrap* pada lencana nomor sertifikat.

### B. Program Sekolah (Paket A & B) & Warna Loading AI Lintas Generator (`19f989d`)
- **Konteks Purwakarta & Fleksibilitas Guru:** Menambahkan opsi pembiasaan **Literasi Selasa Pagi (20–30 menit membaca bersama sebelum KBM)** pada fokus kegiatan Gerakan Literasi Sekolah (GLS), serta **kotak catatan tambahan universal** yang bisa diketik bebas di seluruh template program agar guru dapat menyisipkan instruksi/konteks khusus.
- **Kualitas Output & Kendali Revisi:** Penambahan pemilih Fase, modal revisi terarah, dan *quality strip* indikator kelengkapan dokumen.
- **Konsistensi Visual Proses Generate AI:** Seluruh layar tunggu (*waiting/progress screen*) saat generator AI menyusun **Program Sekolah, RPP, Asesmen, Slide, dan Analisis CP** kini mengikuti warna tema aktif klaster secara seragam.

### C. Perbaikan Panel Kontrol Admin Online (`60088a8`)
- Memperbaiki kendala tab **Pengguna** di Panel Kontrol Admin yang berjalan normal di lokal namun gagal (*Terjadi kesalahan internal*) di situs online dengan menambahkan fallback aman terhadap kolom `users.role_extended` untuk database yang belum menjalankan migrasi `0045`.

### D. Redesign Landing Page Gratis & Dinamis Lintas Gugus (`cce9295`, `826e351`)
- **100% Gratis & Dinamis per Klaster:** Menghapus seluruh teks *Upgrade Paket Pro* dari FAQ maupun bagian promosi. Seluruh identitas landing page (nama KKG, gugus, jumlah sekolah/guru, kontak, warna tema) dirender dinamis dari `settings` klaster masing-masing — otomatis menyesuaikan untuk seluruh web KKG gugus lain tanpa *hardcode*.
- **Tata Letak & Fitur Baru:** Sinkronisasi SSR ([src/templates/layout.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/templates/layout.ts)) + SPA ([public/static/js/pages/home.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/home.js)) dengan demo interaktif Hero 3 tab, *live cluster proof bar*, verifikator sertifikat HMAC langsung (`#verifikasi-cepat`), 5 tab Modul AI, grid Bento 4 kartu (`#ekosistem`), alur kerja 3 langkah (`#alur`), dan hub gugus (`#gugus`).
- **Polish Header & Hero:** Menghilangkan tombol duplikat *Cek Sertifikat* di header sebelah *Masuk Portal* dan memadatkan judul utama hero menjadi **"Satu ruang untuk mengajar & berkarya."**.

### E. Audit Menyeluruh 5 Pilar & Eksekusi Paket 1–5 (`cca0561`)
1. **Paket 1 — Keamanan & Cegah Hilang Data:**
   - Memperbaiki seluruh **21 pemanggilan `confirm()` async tanpa `await`** di 12 file JS frontend agar aksi hapus tidak langsung tereksekusi sebelum dikonfirmasi.
   - Menutup celah **Stored XSS & DOM XSS**: validasi *magic bytes* `validateUpload()` pada `POST /api/materi`, header `Content-Security-Policy: default-src 'none'; sandbox` + `Content-Disposition: attachment` di [src/routes/files.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/files.ts), pengetatan `isAllowedFileType()` (`||` ➔ `&&`) di [src/lib/upload.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/upload.ts), serta `escapeHtml()` + validasi skema URL penuh di [public/static/js/pages/rpp.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/rpp.js).
   - Menutup celah **SSRF** pada `kop_surat_url` DOCX & `/api/kisi/proxy-image` lewat `detectRasterImageMagic()` & `fetchSafeRasterImage()` di [src/lib/url-safety.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/url-safety.ts).
   - Pengamanan sertifikat & peran: `approval-link` lintas peran wajib PIN aktif 6 digit (`pin_hash`), pemisahan izin `canIssueManualCerts` vs `canCreateSeriesProgram`, *fail-closed* `resolveCertSigningSecret()` di `ENVIRONMENT === 'production'`, pemusatan `isAdminRole()` di [src/lib/auth.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/auth.ts) untuk menghilangkan `403` pada `super_admin` di 9 route, serta hardening `src/routes/auth.ts` (registrasi tidak menyisipkan sekolah liar, `forgot-password` tidak mencetak token di luar `development`, `reset-password` wajib `validatePassword()` & atomik).
2. **Paket 2 — Stabilitas AI & Logika Generator:**
   - [src/services/ai.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/services/ai.ts): `DEFAULT_SUBREQUEST_TIMEOUT_MS = 85000`, isolasi `api_keys: [apiKey]` pada `checkLive()`, tanpa fallback non-stream saat `401/402/403/429/529`/`Timeout`/`AbortError`, *smart key cooldown* (`10 menit` untuk `401/403`, `60 detik` untuk `429`), `waitUntil` untuk penulisan telemetri/health, batas durasi total stream + `reader.releaseLock()`, perbaikan `repairTruncatedJSON` (`\\"` escape & `escapeControlCharsInJsonStrings` `O(n)` anti-ReDoS).
   - Menambahkan header `X-CSRF-Token` pada pembatalan stream AI ([ai-live-monitor.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/ai-live-monitor.js)), mengunci `X-AI-Force-New` hanya saat diminta eksplisit, menyambungkan propagasi `AbortSignal` & `ExecutionContext` di `rpp.ts`, `kisi.ts`, `analisis-cp.ts`, `tts.ts`, memperbaiki *duplicate-option hard gate* di [assessment-validator.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/assessment-validator.ts), serta menghapus blok duplikat kontradiktif pada `buildProkerPrompt()` ([mistral.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/mistral.ts)).
3. **Paket 3 — Lonjakan Performa:**
   - Mengganti cache-buster `Date.now()` per-request dengan `__BUILD_VERSION__` deterministik waktu build ([vite.config.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/vite.config.ts), [layout.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/templates/layout.ts)), menambah [public/_headers](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/_headers), dan memperbarui Service Worker [public/sw.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/sw.js) ke `2026-12-13-pwa-v3`.
   - Kompresi aset ikon berat: `public/favicon.png` (**1.434,6 KB ➔ 36,2 KB**) dan `public/static/img/logo-kkg.png` (**1.434,6 KB ➔ 61,0 KB**) — hemat **~2,77 MB** per kunjungan awal.
   - Memindahkan 4 skrip CDN pemblokir render (`docx`, `FileSaver`, `pdf.js`, `chart.js`) dari `<head>` menjadi *on-demand* via [public/static/js/lib/cdn-loader.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/lib/cdn-loader.js), menghapus import mati `components.js` di `main.js` (bundle awal turun **244,5 KB ➔ 225,7 KB**), dan menyederhanakan `/api/dashboard/summary` menjadi 7 query SARGable dalam 1 `Promise.all` + guard `WeakSet<D1Database>` untuk runtime DDL.
4. **Paket 4 — Kunci Light Mode Ramah Mata 40+, 6 Tema & Aksesibilitas:**
   - **Light Mode Permanen:** Mengunci seluruh portal ke mode terang yang nyaman bagi guru usia 40+ ([theme.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/theme.js), menghapus 32 blok `@media (prefers-color-scheme: dark)` & `html.dark` di [landing-redesign.css](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/landing-redesign.css), menetapkan `data-theme="light"` + `<meta name="color-scheme" content="light">` di `layout.ts`).
   - Penyelarasan 6 tema portal, tombol *show/hide password* di [auth.js](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/public/static/js/pages/auth.js), penggantian ikon berbayar `fa-sparkles` ➔ `fa-wand-magic-sparkles` (FA Free), penggantian seluruh dialog `alert()`/`prompt()` bawaan browser dengan modal aksesibel `promptDialog()`, serta `aria-label` Bahasa Indonesia pada tombol ikon dan breadcrumb *Ruang kerja* yang bisa diklik ke Beranda.
5. **Paket 5 — Hygiene Repo, Fleet Safety & 2 Bug Produksi yang Terjaring Test:**
   - Menambah 3 rangkaian integration test baru ([materi-routes.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/materi-routes.test.ts), [forum-routes.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/forum-routes.test.ts), [notifications-routes.test.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/tests/notifications-routes.test.ts)) yang langsung menjaring & memperbaiki **2 bug produksi nyata**:
     1. Ketidakcocokan kolom tabel `materi_reviews` (`comment` vs `komentar`/`updated_at` di [src/routes/materi.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/routes/materi.ts)) yang sebelumnya menyebabkan error `500` saat guru mengirim ulasan materi.
     2. Bug *statement reuse* pada `createBulkNotifications()` di [src/lib/notification.ts](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/src/lib/notification.ts).
   - Pembersihan repo: menghapus 3 file JS yatim tanpa referensi (`lazy-load.js`, `components/skeleton.js`, `image-utils.js`), menghapus 2 dependensi tak terpakai (`@aws-sdk/client-s3`, `file-saver`), serta mengeluarkan 40 file *gitignored* dari indeks Git (`git rm --cached`).

### F. Perbaikan CI/CD Fleet Deploy & Validasi Akhir (`43e97bd`, `ed427f4`)
- Memperbaiki kegagalan GitHub Actions `Deploy Fleet` akibat flag `--yes` yang sudah tidak diterima Wrangler v4 pada `d1 migrations apply` (`43e97bd`).
- Menstabilkan urutan assertion fetch paralel pada `tests/assessment-docx-image-preflight.test.ts` (`toHaveBeenNthCalledWith` ➔ `toHaveBeenCalledWith`) dan menjadikan `--strict-migrate` opt-in pada [scripts/fleet-deploy.mjs](file:///c:/Users/Andris%20PC/Music/MyGPT/MY%20KKG/scripts/fleet-deploy.mjs) (`ed427f4`).
- **Status Akhir:** Seluruh **5 web KKG** di Cloudflare Pages telah ter-deploy ke commit `ed427f4` dengan `1.494/1.494` test lulus dan verifikasi browser Playwright (`0` error, Light Mode terkunci meski OS dalam dark mode).

### G. Catatan Penting untuk Pemeliharaan Berikutnya
> [!NOTE]
> 1. **Light Mode Permanen:** Jangan menambahkan kembali tombol *dark mode* atau media query `prefers-color-scheme: dark`; portal sengaja dikunci ke Light Mode dengan 6 tema warna demi kenyamanan baca guru usia 40+.
> 2. **Tanpa Migrasi Baru di Paket 1–5:** Jumlah migrasi D1 tetap **47 file** (`0001` s.d. `0047`), dengan guard prefix unik di `scripts/check-migrations.mjs`.
> 3. **Ikon Wajib FA 6.5 Free:** Jangan gunakan kelas Pro seperti `fa-sparkles`; gunakan `fa-wand-magic-sparkles` atau ikon Free lainnya.
> 4. **Secret Produksi Sertifikat:** Pastikan `CERT_SIGNING_SECRET` / `ENCRYPTION_KEY` terpasang di environment Cloudflare Pages saat `ENVIRONMENT=production` (kini *fail-closed* demi keamanan sertifikat).
