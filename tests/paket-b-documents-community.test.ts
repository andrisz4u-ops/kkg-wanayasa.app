// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Hono } from 'hono';
import JSZip from 'jszip';
import { SqliteD1 } from './helpers/sqlite-d1';
import { getCurrentUser } from '../src/lib/auth';
import laporanRoutes from '../src/routes/laporan';
import prokerRoutes from '../src/routes/proker';
import suratRoutes from '../src/routes/surat';
import absensiRoutes from '../src/routes/absensi';
import pengumumanRoutes from '../src/routes/pengumuman';
import ttsRoutes from '../src/routes/tts';
import { generateLaporanBuffer } from '../src/lib/docx/laporan';
import { generateProkerBuffer, splitProkerFrontMatter } from '../src/lib/docx/proker';
import { generateSuratBuffer } from '../src/lib/docx/surat';
import { generateSppdBuffer } from '../src/lib/docx/sppd';
import { generateCapaianPembelajaranDocxBuffer } from '../src/lib/docx/capaian-pembelajaran';
import { generateAtpElemenDocxBuffer } from '../src/lib/docx/atp-elemen';
import { generatePromesDocxBuffer } from '../src/lib/docx/promes';
import { generateKktpDocxBuffer } from '../src/lib/docx/kktp';
import { generateCrossword } from '../src/lib/crossword';
import { attendanceSummary, csvCell } from '../src/lib/attendance-summary';
import { canAccessLaporan, canListAllLaporan } from '../src/lib/laporan-policy';
import { ANNOUNCEMENT_OUTBOX_CHUNK_SIZE } from '../src/lib/announcement-outbox';

vi.mock('../src/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/auth')>()),
  getCurrentUser: vi.fn(),
}));

const ONE_PIXEL_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Paket B — DOCX Outputs (Laporan, Proker, Surat, SPPD, CP/ATP/Promes/KKTP, TTS)', () => {
  it('generates A4 2-section Laporan LPJ DOCX with Kop Surat, 2-col LPJ TTD (no Tembusan), and embedded photo + caption', async () => {
    const buffer = await generateLaporanBuffer(
      {
        judul_laporan: 'Workshop Deep Learning SD',
        periode: 'Sabtu, 14 Maret 2026',
        waktu: '08.30 - 12.00 WIB',
        tempat: 'SDN 1 Wanayasa',
        tema: 'Pembelajaran Mendalam',
        narasumber: 'Dr. Budi Santoso, M.Pd',
        pendahuluan_latar_belakang: 'Latar belakang kegiatan.',
        pendahuluan_tujuan: 'Tujuan kegiatan.',
        pendahuluan_manfaat: 'Manfaat kegiatan.',
        pelaksanaan_waktu_tempat: 'Sabtu, 14 Maret 2026 di SDN 1 Wanayasa.',
        pelaksanaan_materi: 'Materi utama.',
        pelaksanaan_peserta: '30 guru kelas.',
        hasil_uraian: 'Kegiatan berjalan lancar.',
        hasil_tindak_lanjut: 'Pengimbasan di sekolah.',
        hasil_dampak: 'Peningkatan mutu ajar.',
        penutup_simpulan: 'Simpulan kegiatan.',
        penutup_saran: 'Saran perbaikan.',
        lampiran_foto: [
          { url: `data:image/png;base64,${ONE_PIXEL_PNG_B64}`, caption: 'Sesi Diskusi Kelompok Guru' },
        ],
        created_at: '2026-03-14T08:00:00.000Z',
      },
      {
        nama_kkg: 'KKG Gugus 3',
        kecamatan: 'Wanayasa',
        kabupaten: 'Purwakarta',
        nama_ketua: 'Andris Hadiansyah, S.Pd.',
        nip_ketua: '198801012019031001',
      } as any
    );

    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');
    const mediaFiles = Object.keys(zip.files).filter((f) => f.startsWith('word/media/'));

    expect(docXml).toContain('w:w="11906"');
    expect(docXml).toContain('w:h="16838"');
    expect(docXml).toContain('w:titlePg');
    expect(docXml).toContain('Pelaksana Kegiatan / Sekretaris');
    expect(docXml).not.toContain('Tembusan:');
    expect(docXml).toContain('Sesi Diskusi Kelompok Guru');
    expect(docXml).toContain('08.30 - 12.00 WIB');
    expect(mediaFiles.length).toBeGreaterThanOrEqual(1);
  });

  it('generates Proker DOCX with 7-column Kegiatan table (no duplicate Markdown table) and Roman front-matter before Arabic BAB I', async () => {
    const buffer = await generateProkerBuffer(
      {
        tahun_ajaran: '2026/2027',
        visi: 'Visi KKG',
        misi: 'Misi KKG',
        kegiatan: [
          {
            nama_kegiatan: 'Workshop Asesmen',
            waktu_pelaksanaan: 'Agustus 2026',
            penanggung_jawab: 'Bidang Kurikulum',
            anggaran: 'Rp 750.000',
            indikator: '95% hadir',
            sumber_dana: 'Dana BOS &amp; Iuran',
          },
        ],
        isi_dokumen: [
          'KATA PENGANTAR',
          'Puji syukur ke hadirat Tuhan.',
          '',
          'DAFTAR ISI',
          'BAB I PENDAHULUAN .... 1',
          '',
          'BAB I PENDAHULUAN',
          'A. Latar Belakang',
          'Narasi latar belakang.',
          '',
          'BAB IV PROGRAM KEGIATAN',
          'C. Rincian Kegiatan',
          '[TABEL_KEGIATAN]',
          '| No | Nama Kegiatan | Waktu | PJ | Anggaran | Indikator | Sumber Dana |',
          '|----|---|---|---|---|---|---|',
          '| 1 | DUPLICATE_ROW_SHOULD_SKIP | Aug | PJ | 0 | Ok | BOS |',
        ].join('\n'),
        created_at: '2026-07-14T00:00:00.000Z',
      },
      { nama_kkg: 'KKG Gugus 3', kecamatan: 'Wanayasa', kabupaten: 'Purwakarta' } as any
    );

    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');

    expect(docXml).toContain('Sumber Dana');
    expect(docXml).toContain('Workshop Asesmen');
    expect(docXml).not.toContain('DUPLICATE_ROW_SHOULD_SKIP');

    const idxKataPengantar = docXml.indexOf('KATA PENGANTAR');
    const idxLowerRoman = docXml.indexOf('w:fmt="lowerRoman"');
    const idxBab1 = docXml.indexOf('BAB I PENDAHULUAN', idxLowerRoman);
    expect(idxKataPengantar).toBeGreaterThan(-1);
    expect(idxLowerRoman).toBeGreaterThan(idxKataPengantar);
    expect(idxBab1).toBeGreaterThan(idxLowerRoman);
  });

  it('handles exact buildProkerPrompt DAFTAR ISI format (no dots, KATA PENGANTAR & BAB I (A. ...) inside TOC, and markdown prefixes) without splitting or duplicating headings', async () => {
    const realisticProkerDoc = [
      '---',
      '## KATA PENGANTAR',
      '---',
      'Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya Program Kerja KKG.',
      '',
      '---',
      '## **DAFTAR ISI**',
      '---',
      'LEMBAR PENGESAHAN',
      'KATA PENGANTAR',
      'DAFTAR ISI',
      'BAB I PENDAHULUAN (A. Latar Belakang, B. Dasar Hukum, C. Tujuan, D. Sasaran, E. Hasil yang Diharapkan)',
      'BAB II PROFIL KKG GUGUS 3 (A. Identitas KKG, B. Struktur Organisasi, C. Daftar Sekolah Anggota, D. Data Keanggotaan)',
      'BAB III ANALISIS KONDISI DAN SWOT (A. Analisis Kondisi Saat Ini, B. Analisis SWOT)',
      'BAB IV PROGRAM KEGIATAN (A. Program Rutin, B. Program Pengembangan, C. Rincian Kegiatan, D. Jadwal Pelaksanaan)',
      'BAB V ANGGARAN (A. Sumber Dana, B. Rencana Anggaran Biaya)',
      'BAB VI PENUTUP (A. Kesimpulan, B. Harapan, C. Penutup)',
      'DAFTAR PUSTAKA',
      '',
      '---',
      '## **BAB I PENDAHULUAN**',
      '---',
      '',
      '### A. Latar Belakang',
      'Pengembangan kompetensi guru SD merupakan prioritas strategis di Kecamatan Wanayasa.',
      '',
      'B. Dasar Hukum',
      '1. Undang-Undang Republik Indonesia Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional',
      '',
      '---',
      'BAB II PROFIL KKG GUGUS 3',
      '---',
      '',
      'A. Identitas KKG',
      'KKG Gugus 3 beranggotakan delapan sekolah dasar negeri.',
      '',
      '---',
      'DAFTAR PUSTAKA',
      '---',
      'Kemendikdasmen RI. 2025. Permendikdasmen Nomor 13 Tahun 2025.',
    ].join('\n');

    // 1. splitProkerFrontMatter must split at the REAL BAB I, not the TOC summary line
    const split = splitProkerFrontMatter(realisticProkerDoc);
    expect(split.frontMatter).toContain('KATA PENGANTAR');
    expect(split.frontMatter).toContain('DAFTAR ISI');
    expect(split.frontMatter).toContain('BAB I PENDAHULUAN (A. Latar Belakang');
    expect(split.mainBody.startsWith('## **BAB I PENDAHULUAN**')).toBe(true);
    expect(split.mainBody).not.toContain('BAB I PENDAHULUAN (A. Latar Belakang');

    // Also handles plain TOC without dots AND without parenthesized (A. ...)
    const plainTocDoc = [
      'KATA PENGANTAR',
      'Pengantar singkat program kerja.',
      '',
      'DAFTAR ISI',
      'LEMBAR PENGESAHAN',
      'KATA PENGANTAR',
      'DAFTAR ISI',
      'BAB I PENDAHULUAN',
      'BAB II PROFIL KKG',
      'DAFTAR PUSTAKA',
      '',
      'BAB I PENDAHULUAN',
      'A. Latar Belakang',
      'Narasi panjang mengenai latar belakang penyusunan program kerja.',
    ].join('\n');
    const plainSplit = splitProkerFrontMatter(plainTocDoc);
    expect(plainSplit.frontMatter).toContain('DAFTAR ISI');
    expect(plainSplit.frontMatter).toContain('DAFTAR PUSTAKA');
    expect(plainSplit.mainBody.startsWith('BAB I PENDAHULUAN\nA. Latar Belakang')).toBe(true);

    // 2. Generated DOCX must keep KATA PENGANTAR + DAFTAR ISI in Section 2 (lowerRoman)
    //    and real BAB I..DAFTAR PUSTAKA in Section 3 (decimal), with zero duplicate Heading1 or static TOC leaks
    const buffer = await generateProkerBuffer(
      {
        tahun_ajaran: '2026/2027',
        visi: 'Visi KKG',
        misi: 'Misi KKG',
        kegiatan: [],
        isi_dokumen: realisticProkerDoc,
        created_at: '2026-07-14T00:00:00.000Z',
      },
      { nama_kkg: 'KKG Gugus 3', kecamatan: 'Wanayasa', kabupaten: 'Purwakarta' } as any
    );

    const zip = await JSZip.loadAsync(buffer);
    const docXml = await zip.file('word/document.xml')!.async('string');

    expect(docXml).not.toContain('BAB I PENDAHULUAN (A. Latar Belakang');
    expect(docXml).not.toContain('<w:t>---</w:t>');

    const heading1Matches = (docXml.match(/<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*?<\/w:p>/g) || [])
      .filter((p) => p.includes('<w:pStyle w:val="Heading1"'))
      .map((p) => [...p.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((t) => t[1]).join(''));

    expect(heading1Matches).toEqual([
      'KATA PENGANTAR',
      'DAFTAR ISI',
      'BAB I PENDAHULUAN',
      'BAB II PROFIL KKG GUGUS 3',
      'DAFTAR PUSTAKA',
    ]);

    const idxLowerRoman = docXml.indexOf('w:fmt="lowerRoman"');
    const idxDecimal = docXml.indexOf('w:fmt="decimal"');
    const idxDaftarIsiHeading = docXml.indexOf('>DAFTAR ISI</w:t>');
    const idxBab1Body = docXml.indexOf('Pengembangan kompetensi guru SD merupakan prioritas');
    const idxDaftarPustakaHeading = docXml.lastIndexOf('>DAFTAR PUSTAKA</w:t>');

    expect(idxDaftarIsiHeading).toBeGreaterThan(-1);
    expect(idxLowerRoman).toBeGreaterThan(idxDaftarIsiHeading);
    expect(idxBab1Body).toBeGreaterThan(idxLowerRoman);
    expect(idxDaftarPustakaHeading).toBeGreaterThan(idxLowerRoman);
    expect(idxDecimal).toBeGreaterThan(idxBab1Body);

    // 3. Web preview parseProkerAcademicDocument must not emit <h2> or duplicate outline for static TOC rows
    const prevWindow = (globalThis as any).window;
    const prevDocument = (globalThis as any).document;
    (globalThis as any).window = (globalThis as any).window || {};
    (globalThis as any).document = (globalThis as any).document || {
      addEventListener: () => {},
      getElementById: () => null,
      querySelectorAll: () => [],
    };
    try {
      // @ts-expect-error -- browser JS module without .d.ts declaration
      const prokerMod = await import('../public/static/js/pages/proker.js');
      const parsed = prokerMod.parseProkerAcademicDocument(realisticProkerDoc, []);
      expect(parsed.headings.map((h: any) => h.label)).toEqual([
        'KATA PENGANTAR',
        'DAFTAR ISI',
        'BAB I PENDAHULUAN',
        'BAB II PROFIL KKG GUGUS 3',
        'DAFTAR PUSTAKA',
      ]);
      const h2Count = (parsed.html.match(/<h2\b/g) || []).length;
      expect(h2Count).toBe(5);
      expect(parsed.html).toContain('BAB I PENDAHULUAN (A. Latar Belakang');
    } finally {
      if (prevWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = prevWindow;
      if (prevDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = prevDocument;
    }
  });

  it('generates Surat Undangan & Surat Tugas DOCX with lampiran, clean Tembusan Arsip, titlePage KOP, and SPPD SPD KOP + biaya_transport', async () => {
    const undanganBuf = await generateSuratBuffer(
      {
        nomor_surat: '005/KKG-G3/UND/03/2026',
        lampiran: '1 (satu) berkas',
        jenis_kegiatan: 'Rapat Koordinasi Bulanan',
        tanggal_kegiatan: '2026-03-20',
        waktu_kegiatan: '08.00 WIB',
        tempat_kegiatan: 'SDN 1 Wanayasa',
        agenda: 'Evaluasi KBM',
        penanggung_jawab: 'Ketua KKG',
        isi_surat: 'Dengan hormat, kami mengundang Bapak/Ibu hadir.',
        created_at: '2026-03-14T00:00:00.000Z',
      },
      { nama_kkg: 'KKG Gugus 3', kecamatan: 'Wanayasa', kabupaten: 'Purwakarta' } as any
    );
    const undXml = await (await JSZip.loadAsync(undanganBuf)).file('word/document.xml')!.async('string');
    expect(undXml).toContain('1 (satu) berkas');
    expect(undXml).toContain('2. Arsip');
    expect(undXml).not.toContain('2. Ketua KKG Gugus 3');
    expect(undXml).toContain('w:titlePg');

    const tugasBuf = await generateSuratBuffer(
      {
        nomor_surat: '006/KKG-G3/ST/03/2026',
        jenis_kegiatan: 'Surat Tugas Kegiatan Bimtek',
        tanggal_kegiatan: '2026-03-21',
        waktu_kegiatan: '08.00 WIB',
        tempat_kegiatan: 'Dinas Pendidikan',
        agenda: 'Penugasan Bimtek',
        penanggung_jawab: 'Ketua KKG',
        isi_surat: 'Menugaskan guru berikut untuk mengikuti bimtek.',
        created_at: '2026-03-14T00:00:00.000Z',
      },
      { nama_kkg: 'KKG Gugus 3', kecamatan: 'Wanayasa', kabupaten: 'Purwakarta' } as any
    );
    const tugasXml = await (await JSZip.loadAsync(tugasBuf)).file('word/document.xml')!.async('string');
    expect(tugasXml).toContain('SURAT TUGAS');
    expect(tugasXml).not.toContain('Undangan Surat Tugas');

    const sppdBuf = await generateSppdBuffer(
      {
        sekolah_asal_nama: 'SDN 1 Wanayasa',
        kepala_sekolah_asal: 'Kepala Sekolah',
        nip_kepala_sekolah_asal: '197001012000031001',
        sekolah_tujuan_nama: 'SDN 2 Nangerang',
        daftar_guru: [{ nama: 'Guru Uji', nip: '199001012020031001', jabatan: 'Guru Kelas' }],
        tanggal_kegiatan: '2026-03-21',
        tempat_kegiatan: 'SDN 2 Nangerang',
        agenda: 'Workshop Kurikulum',
        biaya_transport: 'Rp 50.000',
        mata_anggaran: 'Dana BOS',
      },
      { nama_kkg: 'KKG Gugus 3', kecamatan: 'Wanayasa', kabupaten: 'Purwakarta' } as any
    );
    const sppdXml = await (await JSZip.loadAsync(sppdBuf)).file('word/document.xml')!.async('string');
    expect(sppdXml).toContain('Estimasi Biaya Transport');
    expect(sppdXml).toContain('Rp 50.000');
    // KOP table now appears 3 times: SPT (Sec 1), SPD Lembar I (Sec 2), and LHP (Sec 4)
    const kopCount = (sppdXml.match(/SATUAN PENDIDIKAN FORMAL/g) || []).length;
    expect(kopCount).toBe(3);
  });

  it('produces valid A4 CP DOCX, clean ATP-Elemen signature without NIP -, and safe Promes/KKTP DOCX on empty semesters', async () => {
    const cpBuf = await generateCapaianPembelajaranDocxBuffer({
      metadata: {
        mata_pelajaran: 'Matematika',
        kelas: 'Kelas 5',
        fase: 'C',
        nama_sekolah: 'SDN 1 Uji',
        tahun_pembelajaran: '2026/2027',
      },
      semesters: [],
    } as any);
    const cpXml = await (await JSZip.loadAsync(cpBuf)).file('word/document.xml')!.async('string');
    expect(cpXml).toContain('w:w="11906"');
    expect(cpXml).toContain('w:h="16838"');

    const atpBuf = await generateAtpElemenDocxBuffer({
      metadata: {
        mata_pelajaran: 'Matematika',
        kelas: 'Kelas 5',
        fase: 'C',
        nama_sekolah: 'SDN 1 Uji',
        tahun_pembelajaran: '2026/2027',
      },
      semesters: [],
    } as any);
    const atpXml = await (await JSZip.loadAsync(atpBuf)).file('word/document.xml')!.async('string');
    expect(atpXml).not.toContain('NIP. -');

    const promesBuf = await generatePromesDocxBuffer({
      metadata: { mata_pelajaran: 'Matematika', kelas: 'Kelas 5', fase: 'C', nama_sekolah: 'SDN 1 Uji', tahun_pembelajaran: '2026/2027' },
      semesters: [],
    } as any);
    expect(promesBuf.byteLength).toBeGreaterThan(1000);

    const kktpBuf = await generateKktpDocxBuffer({
      metadata: { mata_pelajaran: 'Matematika', kelas: 'Kelas 5', fase: 'C', nama_sekolah: 'SDN 1 Uji', tahun_pembelajaran: '2026/2027' },
      semesters: [],
    } as any);
    expect(kktpBuf.byteLength).toBeGreaterThan(1000);
  });

  it('deduplicates crossword words, populates unplaced list, and bounds custom TTS words', async () => {
    const cw = generateCrossword(['KLOROFIL', 'KLOROFIL', 'AKAR', 'DAUN', 'QXZJV'], 1);
    expect(cw.success).toBe(true);
    const placedWords = cw.placements.map((p) => p.word);
    expect(new Set(placedWords).size).toBe(placedWords.length);
    expect(cw.unplaced).toContain('QXZJV');

    vi.mocked(getCurrentUser).mockResolvedValue({ id: 1, role: 'user', nama: 'Guru' } as any);
    const ttsApp = new Hono().route('/tts', ttsRoutes);
    const tooManyWords = Array.from({ length: 21 }, (_, idx) => ({ word: `KATA${String.fromCharCode(65 + idx)}`, clue: `Clue ${idx}` }));
    const res = await ttsApp.request('/tts/custom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Session-Id': 'sess' },
      body: JSON.stringify({ words: tooManyWords }),
    }, { DB: {} as any });
    expect(res.status).toBe(400);
  });
});

describe('Paket B — RBAC, Absensi Integrity, Pengumuman Outbox & Frontend Contract', () => {
  let db: SqliteD1;

  beforeEach(() => {
    db = new SqliteD1();
    db.sqlite.exec('PRAGMA foreign_keys = ON;');
    db.sqlite.exec(readFileSync('migrations/0001_initial_schema.sql', 'utf8'));
    db.sqlite.exec(readFileSync('migrations/0008_laporan_kegiatan.sql', 'utf8'));
    db.sqlite.exec(readFileSync('migrations/0009_notifications.sql', 'utf8'));
    db.sqlite.exec(readFileSync('migrations/0036_announcement_outbox.sql', 'utf8'));
    db.sqlite.exec(readFileSync('migrations/0050_paket_b_laporan_surat_fields.sql', 'utf8'));
    db.sqlite.exec('ALTER TABLE users ADD COLUMN is_active INTEGER DEFAULT 1;');
    db.sqlite.exec('ALTER TABLE users ADD COLUMN is_approved INTEGER DEFAULT 1;');
    db.sqlite.exec('ALTER TABLE users ADD COLUMN role_extended TEXT;');
    db.sqlite.exec('ALTER TABLE kegiatan ADD COLUMN is_locked INTEGER DEFAULT 0;');
  });

  afterEach(() => {
    db.close();
    vi.clearAllMocks();
  });

  it('enforces Laporan super_admin/ketua_kkg RBAC, safe JSON parse, and persists waktu/tempat/narasumber/tema + photo captions', async () => {
    expect(canListAllLaporan({ role: 'super_admin' })).toBe(true);
    expect(canAccessLaporan({ id: 9, role: 'user', role_extended: 'ketua_kkg' }, 1)).toBe(true);

    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role) VALUES (1, 'Guru 1', 'g1@test.id', 'h', 'user')").run();
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, role_extended) VALUES (2, 'Ketua', 'k@test.id', 'h', 'user', 'ketua_kkg')").run();
    // Corrupt lampiran_foto JSON row
    db.sqlite.prepare("INSERT INTO laporan_kegiatan(user_id, judul_laporan, periode, lampiran_foto, status) VALUES (1, 'Corrupt Row', '2026', '{bad json', 'draft')").run();

    vi.mocked(getCurrentUser).mockResolvedValue({ id: 2, role: 'user', role_extended: 'ketua_kkg' } as any);
    const app = new Hono().route('/laporan', laporanRoutes);

    const listRes = await app.request('/laporan', { headers: { Authorization: 'Bearer tok' } }, { DB: db as any });
    expect(listRes.status).toBe(200);
    const listJson: any = await listRes.json();
    expect(listJson.data[0].lampiran_foto).toEqual([]);

    const createRes = await app.request('/laporan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok' },
      body: JSON.stringify({
        judul_laporan: 'LPJ Lengkap',
        periode: '14 Maret 2026',
        waktu: '08.00 - 12.00 WIB',
        tempat: 'SDN 1 Wanayasa',
        narasumber: 'Pengawas Pembina',
        tema: 'Kurikulum Merdeka',
        lampiran_foto: [{ url: '/api/files/foto1.jpg', caption: 'Foto Pembukaan' }],
        status: 'draft',
      }),
    }, { DB: db as any });
    expect(createRes.status).toBe(201);
    const createdId = ((await createRes.json()) as any).data.id;

    const detailRes = await app.request(`/laporan/${createdId}`, { headers: { Authorization: 'Bearer tok' } }, { DB: db as any });
    const detailJson: any = await detailRes.json();
    expect(detailJson.data).toMatchObject({
      waktu: '08.00 - 12.00 WIB',
      tempat: 'SDN 1 Wanayasa',
      narasumber: 'Pengawas Pembina',
      tema: 'Kurikulum Merdeka',
      lampiran_foto: [{ url: '/api/files/foto1.jpg', caption: 'Foto Pembukaan' }],
    });

    // Regular user & pengawas are blocked (403) on POST /laporan and POST /laporan/generate-content
    for (const blockedRole of ['user', 'pengawas']) {
      vi.mocked(getCurrentUser).mockResolvedValue({ id: 1, role: blockedRole, role_extended: blockedRole } as any);
      const deniedCreate = await app.request('/laporan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok' },
        body: JSON.stringify({ judul_laporan: 'Unauthorized LPJ', periode: '2026' }),
      }, { DB: db as any });
      expect(deniedCreate.status).toBe(403);

      const deniedAi = await app.request('/laporan/generate-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Session-Id': 'sess-blocked' },
        body: JSON.stringify({ judul_laporan: 'Unauthorized AI LPJ', periode: '2026' }),
      }, { DB: db as any });
      expect(deniedAi.status).toBe(403);
    }
  });

  it('aligns Proker and Surat RBAC so regular users cannot waste AI on Proker while operator/ketua_kkg access their own Surat', async () => {
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role) VALUES (1, 'Operator', 'op@test.id', 'h', 'operator')").run();
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role) VALUES (2, 'Guru', 'g@test.id', 'h', 'user')").run();
    db.sqlite.prepare("INSERT INTO surat_undangan(id, user_id, nomor_surat, lampiran, jenis_kegiatan, tanggal_kegiatan, waktu_kegiatan, tempat_kegiatan, agenda, isi_surat) VALUES (10, 1, '001/KKG/UND/03/2026', '2 lembar', 'Rapat', '2026-03-20', '08.00', 'SDN 1', 'Agenda', 'Isi awal')").run();

    const app = new Hono().route('/proker', prokerRoutes).route('/surat', suratRoutes);

    // Regular user blocked at POST /proker/generate
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 2, role: 'user' } as any);
    const prokerDenied = await app.request('/proker/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Session-Id': 's' },
      body: JSON.stringify({ tahun_ajaran: '2026/2027', visi: 'Visi', misi: 'Misi', kegiatan: [{ nama_kegiatan: 'A' }] }),
    }, { DB: db as any });
    expect(prokerDenied.status).toBe(403);

    // Operator can GET and PUT own surat
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 1, role: 'operator' } as any);
    const getSurat = await app.request('/surat/10', { headers: { Authorization: 'Bearer tok' } }, { DB: db as any });
    expect(getSurat.status).toBe(200);
    expect(((await getSurat.json()) as any).data.lampiran).toBe('2 lembar');

    const putSurat = await app.request('/surat/10', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok' },
      body: JSON.stringify({ isi_surat: 'Isi diperbarui oleh operator' }),
    }, { DB: db as any });
    expect(putSurat.status).toBe(200);
  });

  it('hardens Absensi summary, CSV formula guard + BOM, /verify-qr auth, and off-date self-checkin guard', async () => {
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, is_active, is_approved) VALUES (1, '=CMD()', 'op@test.id', 'h', 'operator', 1, 1)").run();
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, is_active, is_approved) VALUES (2, 'Pending User', 'p@test.id', 'h', 'user', 1, 0)").run();
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, is_active, is_approved) VALUES (3, 'Guru Biasa', 'g@test.id', 'h', 'user', 1, 1)").run();
    db.sqlite.prepare("INSERT INTO kegiatan(id, nama_kegiatan, tanggal, waktu_mulai, waktu_selesai, is_locked) VALUES (5, 'Rapat Lalu', '2020-01-01', '08:00', '10:00', 0)").run();

    // CSV formula guard
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+cmd')).toBe("'+cmd");
    expect(csvCell('-10')).toBe("'-10");
    expect(csvCell('@hack')).toBe("'@hack");

    // attendanceSummary includes active operator, excludes unapproved user
    const sumQ = attendanceSummary();
    const sumRows = db.sqlite.prepare(sumQ.sql).all(...sumQ.params) as any[];
    expect(sumRows.map((r) => r.id)).toEqual([1, 3]);

    const app = new Hono().route('/absensi', absensiRoutes);

    // /verify-qr requires session
    vi.mocked(getCurrentUser).mockResolvedValue(null);
    const anonVerify = await app.request('/absensi/verify-qr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qr_data: 'abc' }),
    }, { DB: db as any });
    expect(anonVerify.status).toBe(401);

    // Regular user cannot self-checkin "hadir" on past date without QR, but CAN submit "izin"
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 3, role: 'user' } as any);
    const offDateHadir = await app.request('/absensi/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kegiatan_id: 5, status: 'hadir' }),
    }, { DB: db as any });
    expect(offDateHadir.status).toBe(400);

    const offDateIzin = await app.request('/absensi/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kegiatan_id: 5, status: 'izin', keterangan: 'Sakit' }),
    }, { DB: db as any });
    expect(offDateIzin.status).toBe(200);

    // Export CSV starts with UTF-8 BOM bytes (0xEF 0xBB 0xBF) and neutralizes '=CMD()'
    vi.mocked(getCurrentUser).mockResolvedValue({ id: 1, role: 'operator' } as any);
    const csvRes = await app.request('/absensi/rekap/export?format=csv', {
      headers: { 'X-Session-Id': 's' },
    }, { DB: db as any });
    const csvBytes = new Uint8Array(await csvRes.arrayBuffer());
    expect([csvBytes[0], csvBytes[1], csvBytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const csvText = new TextDecoder('utf-8').decode(csvBytes);
    expect(csvText).toContain("'=CMD()");
  });

  it('drains >40 Pengumuman notifications via waitUntil while skipping pending/inactive users', async () => {
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, is_active, is_approved) VALUES (1, 'Admin', 'a@t.id', 'h', 'admin', 1, 1)").run();
    for (let i = 2; i <= ANNOUNCEMENT_OUTBOX_CHUNK_SIZE + 8; i++) {
      db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, is_active, is_approved) VALUES (?, ?, ?, 'h', 'user', 1, 1)").run(i, `G${i}`, `g${i}@t.id`);
    }
    // Add 1 pending & 1 inactive user that must NOT receive notifications
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, is_active, is_approved) VALUES (90, 'Pending', 'p@t.id', 'h', 'user', 1, 0)").run();
    db.sqlite.prepare("INSERT INTO users(id, nama, email, password_hash, role, is_active, is_approved) VALUES (91, 'Inactive', 'i@t.id', 'h', 'user', 0, 1)").run();

    vi.mocked(getCurrentUser).mockResolvedValue({ id: 1, role: 'admin' } as any);
    const pendingTasks: Promise<unknown>[] = [];
    const execCtx = { waitUntil: (p: Promise<unknown>) => { pendingTasks.push(p); }, passThroughOnException: () => {} } as any;

    const app = new Hono().route('/pengumuman', pengumumanRoutes);
    const res = await app.request('/pengumuman', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer adm' },
      body: JSON.stringify({ judul: 'Info Besar', isi: 'Isi lengkap' }),
    }, { DB: db as any }, execCtx);
    expect(res.status).toBe(201);
    await Promise.all(pendingTasks);

    const deliveredCount = Number((db.sqlite.prepare('SELECT COUNT(*) AS c FROM notifications').get() as any)?.c || 0);
    expect(deliveredCount).toBe(ANNOUNCEMENT_OUTBOX_CHUNK_SIZE + 7);
    const blockedCount = Number((db.sqlite.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id IN (90, 91)').get() as any)?.c || 0);
    expect(blockedCount).toBe(0);
  });

  it('verifies frontend Paket B fixes across asesmen-docx, kisi, absensi, pengumuman, kalender, surat, main, and input.css', () => {
    const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

    const asesmenDocx = read('public/static/js/asesmen-docx.js');
    expect(asesmenDocx).toContain('cellOpts.columnSpan = columnSpan');
    expect(asesmenDocx).toContain('PageOrientation?.LANDSCAPE');
    expect(asesmenDocx).toContain('/api/kisi/proxy-image');
    expect(asesmenDocx).toContain('grayscale(100%)');
    expect(asesmenDocx).not.toContain('Â°C');

    const kisiSrc = read('public/static/js/pages/kisi.js');
    expect(kisiSrc).not.toContain('onclick="activeBankSoalRefresh?.()"');
    expect(kisiSrc).toContain('Tetap Cetak Tanpa Gambar Bermasalah');
    expect(kisiSrc).toContain('rebuildAssessmentCrosswordIfNeeded');
    expect(kisiSrc).toContain('isKisiAdminUser');

    const absensiSrc = read('public/static/js/pages/absensi.js');
    expect(absensiSrc).toContain('r.total_hadir');
    expect(absensiSrc).toContain('BarcodeDetector');
    expect(absensiSrc).toContain("ensureExternalLib('html5qrcode')");

    const pengumumanSrc = read('public/static/js/pages/pengumuman.js');
    expect(pengumumanSrc).not.toContain('nl2br(escapeHtml(');
    expect(pengumumanSrc).toContain('isPengumumanAdminUser');

    const kalenderSrc = read('public/static/js/pages/kalender.js');
    expect(kalenderSrc).toContain('formatLocalDateYmd');
    expect(kalenderSrc).toContain('eventCoversDate');
    expect(kalenderSrc).toContain('deleteCurrentEvent');
    expect(kalenderSrc).not.toContain('toISOString().split');
    expect(kalenderSrc).not.toContain('setTimeout(() => {\n    if (document.getElementById(\'calendar-body\'))');

    const suratSrc = read('public/static/js/pages/surat.js');
    expect(suratSrc).toContain('/static/style.css');
    expect(suratSrc).toContain('buildUndanganOfficialHtml');
    expect(suratSrc).toContain("sanitizeSafeUrl(state.settings?.logo_url || '/static/icons/icon-192x192.png')");
    expect(suratSrc).toContain("'Surat_Tugas'");

    const mainSrc = read('public/static/js/main.js');
    expect(mainSrc).toContain("const docManagerPages = ['surat', 'proker', 'laporan']");
    expect(mainSrc).toContain("{ page: 'surat', label: 'Generator Surat', icon: 'fa-envelope-open-text', docManager: true }");
    expect(mainSrc).toContain("{ page: 'proker', label: 'Program Kerja', icon: 'fa-tasks', docManager: true }");
    expect(mainSrc).toContain("{ page: 'laporan', label: 'Laporan KKG', icon: 'fa-file-contract', docManager: true }");
    expect(mainSrc).toContain("{ page: 'admin', label: 'Panel Kontrol', icon: 'fa-cog', admin: true }");
    expect(mainSrc).toContain("lkpd: { title: 'Lembar Kerja Murid (LKM)'");
    expect(mainSrc).not.toContain('Lembar Kerja Peserta Didik');

    const workspaceSrc = read('public/static/js/layouts/workspace.js');
    expect(workspaceSrc).toContain('canManageDocs');
    expect(workspaceSrc).toContain('section.docManager');
    expect(workspaceSrc).toContain('item.docManager && canManageDocs');

    const forumSrc = read('public/static/js/pages/forum.js');
    expect(forumSrc).not.toMatch(/\bpink-\d+/);
    expect(forumSrc).not.toContain('window.location.reload');
    expect(forumSrc).not.toMatch(/onclick="[^"]*escapeHtml/);
    expect(forumSrc).toContain('forum-search-input');
    expect(forumSrc).toContain('forum-category-filter');
    expect(forumSrc).toContain('/forum/threads/${id}/pin');
    expect(forumSrc).toContain("method: 'DELETE'");
    expect(forumSrc).toContain('isCreatingThread');
    expect(forumSrc).toContain('isReplyingThread');

    const laporanJsSrc = read('public/static/js/pages/laporan.js');
    expect(laporanJsSrc).toContain('resetInlineEditingState()');

    expect(absensiSrc).toContain('const canOpenPengesahan = isManager || isSigner');

    const ttsDocxSrc = read('public/static/js/tts-docx.js');
    expect(ttsDocxSrc).not.toMatch(/\bitalic\s*[,:]/);
    expect(ttsDocxSrc).toContain('italics: true');

    const cssSrc = read('src/styles/input.css');
    expect(cssSrc).toContain('table:not(.tts-grid-table)');
    expect(cssSrc).toContain('@page program-doc');
  });

  it('shows Administrasi document items (surat, proker, laporan) to ketua_kkg while keeping Panel Kontrol exclusive to admin/operator', async () => {
    const prevWindow = (globalThis as any).window;
    const prevDocument = (globalThis as any).document;
    const prevLocalStorage = (globalThis as any).localStorage;
    (globalThis as any).window = { addEventListener: () => {} };
    (globalThis as any).document = { addEventListener: () => {}, querySelectorAll: () => [], getElementById: () => null };
    (globalThis as any).localStorage = { getItem: () => null, setItem: () => {} };

    try {
      const { state } = await import('../public/static/js/state.js');
      const { renderWorkspaceTopNavigation, renderWorkspaceNavigation } = await import('../public/static/js/layouts/workspace.js');

      const navSections: any[] = [
        { id: 'ruang-kerja', title: 'Ruang Kerja', items: [{ page: 'home', label: 'Beranda', icon: 'fa-home', public: true }] },
        {
          id: 'administrasi',
          title: 'Administrasi',
          docManager: true,
          items: [
            { page: 'surat', label: 'Generator Surat', icon: 'fa-envelope-open-text', docManager: true },
            { page: 'proker', label: 'Program Kerja', icon: 'fa-tasks', docManager: true },
            { page: 'laporan', label: 'Laporan KKG', icon: 'fa-file-contract', docManager: true },
            { page: 'admin', label: 'Panel Kontrol', icon: 'fa-cog', admin: true },
          ],
        },
      ];

      // ketua_kkg sees surat, proker, laporan — NOT Panel Kontrol
      state.user = { id: 10, role: 'user', role_extended: 'ketua_kkg', nama: 'Ketua' } as any;
      const ketuaTop = renderWorkspaceTopNavigation(navSections, 'home');
      const ketuaMobile = renderWorkspaceNavigation(navSections, 'home', {}, 'mobile');
      for (const html of [ketuaTop, ketuaMobile]) {
        expect(html).toContain("navigate('surat')");
        expect(html).toContain("navigate('proker')");
        expect(html).toContain("navigate('laporan')");
        expect(html).not.toContain("navigate('admin')");
      }

      // operator sees all 4 including Panel Kontrol
      state.user = { id: 11, role: 'operator', role_extended: 'operator', nama: 'Operator' } as any;
      const opTop = renderWorkspaceTopNavigation(navSections, 'home');
      expect(opTop).toContain("navigate('surat')");
      expect(opTop).toContain("navigate('laporan')");
      expect(opTop).toContain("navigate('admin')");

      // regular user sees none of Administrasi
      state.user = { id: 12, role: 'user', role_extended: 'user', nama: 'Guru' } as any;
      const userTop = renderWorkspaceTopNavigation(navSections, 'home');
      expect(userTop).not.toContain('Administrasi');
      expect(userTop).not.toContain("navigate('surat')");
      expect(userTop).not.toContain("navigate('proker')");
      expect(userTop).not.toContain("navigate('laporan')");
    } finally {
      if (prevWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = prevWindow;
      if (prevDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = prevDocument;
      if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
      else (globalThis as any).localStorage = prevLocalStorage;
    }
  });
});
