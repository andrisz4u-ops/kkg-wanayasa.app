import { describe, it, expect, vi } from 'vitest';
import programSekolah, {
  buildProgramPrompt,
  buildSectionPrompt,
  validateAndRepairProgramResult,
  regulasiProgramDatabase,
  ensureProgramSekolahTables,
  getLegalListForProgram,
  parseAcademicMonths,
  harmonizeProgramTerminology,
} from '../src/routes/program-sekolah';
import { generateProgramDocxBuffer, generateProgramLampiranOnlyDocxBuffer } from '../src/lib/docx/program-sekolah';
import { generateKaldikExcelBuffer } from '../src/lib/kaldik-excel-generator';
import JSZip from 'jszip';

describe('Program Sekolah Universal (AI) Tests', () => {
  describe('Prompt Builder & Regulatory Foundations', () => {
    it('should include correct regulations for Kokurikuler Profil Lulusan', () => {
      const prompt = buildProgramPrompt({
        template: 'kokurikuler-p5',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          tahunAjaran: '2025/2026',
          jenjang: 'Sekolah Dasar (SD)',
          penyusun: 'Siti Rahmawati, S.Pd.',
        },
        spesifik: {
          tema: 'Kearifan Lokal',
          alokasiJp: '108 JP per Tahun',
        },
      });

      expect(prompt).toContain('SDN 1 Wanayasa');
      expect(prompt).toContain('2025/2026');
      expect(prompt).toContain('Kearifan Lokal');
      expect(prompt).toContain('108 JP');
      expect(prompt).toContain('Permendikbudristek Nomor 12 Tahun 2024');
      expect(prompt).toContain('Permendikdasmen Nomor 13 Tahun 2025');
    });

    it('should include correct regulations and focus for 7 KAIH', () => {
      const prompt = buildProgramPrompt({
        template: '7kaih',
        identitas: {
          namaSekolah: 'SDN 2 Wanayasa',
          tahunAjaran: '2025/2026',
          jenjang: 'Sekolah Dasar (SD)',
          penyusun: 'Budi Santoso, M.Pd.',
        },
        spesifik: {
          fokusKebiasaan: 'Seluruh 7 Kebiasaan Secara Terintegrasi Harian',
        },
      });

      expect(prompt).toContain('7 Kebiasaan Anak Indonesia Hebat');
      expect(prompt).toContain('Peraturan Presiden Republik Indonesia Nomor 87 Tahun 2017');
      expect(prompt).toContain('Asta Cita ke-4 Kabinet Merah Putih');
      // Paket B: Official 7 KAIH habits + SEB 1/2025 & SE Sesjen 14/2025
      expect(prompt).toContain('Makan Sehat dan Bergizi');
      expect(prompt).toContain('Gemar Belajar');
      expect(prompt).toContain('Bermasyarakat');
      expect(prompt).toContain('Nomor 1 Tahun 2025');
      expect(prompt).toContain('Nomor 14 Tahun 2025');
    });

    it('should filter Purwakarta regional regulations for non-Purwakarta schools and keep them for Purwakarta', () => {
      const pwkLegal = getLegalListForProgram('7kaih', 'Purwakarta');
      expect(pwkLegal.some(l => /Purwakarta/i.test(l))).toBe(true);

      const bdgLegal = getLegalListForProgram('7kaih', 'Kota Bandung');
      expect(bdgLegal.some(l => /Purwakarta/i.test(l))).toBe(false);
      expect(bdgLegal.some(l => /Nomor 14 Tahun 2025/i.test(l))).toBe(true);
    });

    it('should parse academic months accurately from numbers, Indonesian month names, and ranges', () => {
      expect(parseAcademicMonths('Juli')).toEqual([1]);
      expect(parseAcademicMonths('Desember')).toEqual([6]);
      expect(parseAcademicMonths('Januari')).toEqual([7]);
      expect(parseAcademicMonths('Juni')).toEqual([12]);
      expect(parseAcademicMonths('Agustus - Oktober')).toEqual([2, 3, 4]);
      expect(parseAcademicMonths('Sepanjang Tahun')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(parseAcademicMonths([1, 7, 12])).toEqual([1, 7, 12]);
    });

    it('should inject previous chapters context into buildSectionPrompt for cross-chapter coherence', () => {
      const currentData = {
        bab_1_pendahuluan: {
          tujuan: ['Meningkatkan indeks literasi murid minimal 15% dalam satu tahun ajaran.'],
        },
        bab_2_kajian_konseptual: {
          sub_bab: [{ judul: 'Konsep Balanced Literacy di Sekolah Dasar' }],
        },
        bab_3_rencana_program: {
          kegiatan: [{ nama: 'Tantangan Membaca 15 Menit Pagi', waktu: 'Setiap Hari Senin-Jumat' }],
          total_anggaran: 'Rp 3.200.000',
        },
      };

      const bab3Prompt = buildSectionPrompt('bab3', {
        template: 'literasi',
        identitas: { namaSekolah: 'SDN 1 Bandung', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Tim', kota: 'Kota Bandung' },
        spesifik: {},
        currentData,
      });
      expect(bab3Prompt).toContain('KONTEKS BAB SEBELUMNYA');
      expect(bab3Prompt).toContain('Meningkatkan indeks literasi murid minimal 15%');
      expect(bab3Prompt).toContain('Konsep Balanced Literacy');
      expect(bab3Prompt).toContain('"action_plan"');

      const bab45Prompt = buildSectionPrompt('bab4_5', {
        template: 'literasi',
        identitas: { namaSekolah: 'SDN 1 Bandung', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Tim', kota: 'Kota Bandung' },
        spesifik: {},
        currentData,
      });
      expect(bab45Prompt).toContain('Tantangan Membaca 15 Menit Pagi');
      expect(bab45Prompt).toContain('Rp 3.200.000');
    });

    it('should compute deterministic RAB total_anggaran and harmonize siswa->murid without altering dasar_hukum titles', () => {
      const result = validateAndRepairProgramResult({
        bab_1_pendahuluan: {
          dasar_hukum: ['Permendikbud tentang Perlindungan Peserta Didik dan Siswa di Sekolah'],
          tujuan: ['Membentuk karakter siswa dan peserta didik secara menyeluruh.'],
        },
        bab_3_rencana_program: {
          tabel_anggaran: [
            { no: 1, uraian: 'Buku Jurnal', volume: '1', satuan: 'Paket', total: 'Rp 1.000.000', sumber: 'BOSP' },
            { no: 2, uraian: 'Poster Edukasi', volume: '1', satuan: 'Paket', total: 'Rp 500.000', sumber: 'BOSP' },
          ],
          total_anggaran: 'Rp 9.999.999', // Intentional AI arithmetic error
        },
      }, {
        template: 'literasi',
        identitas: { namaSekolah: 'SDN 1 Uji', tahunAjaran: '2026/2027' },
      });

      // Deterministic sum overrides wrong AI total
      expect(result.bab_3_rencana_program.total_anggaran).toBe('Rp 1.500.000');
      expect(result.metadata.tanggal_pengesahan).toBe('Juli 2026');
      // Legal citation preserved verbatim; narrative harmonized to Murid
      expect(result.bab_1_pendahuluan.dasar_hukum[0]).toContain('Peserta Didik dan Siswa');
      expect(result.bab_1_pendahuluan.tujuan[0]).not.toMatch(/\bsiswa\b/i);
      expect(result.bab_1_pendahuluan.tujuan[0]).toContain('murid');
      expect(harmonizeProgramTerminology({ text: 'Siswa belajar' }).text).toBe('Murid belajar');
    });

    it('should include correct regulations for Hari Belajar Guru (HBG)', () => {
      const prompt = buildProgramPrompt({
        template: 'hari-belajar-guru',
        identitas: {
          namaSekolah: 'SDN 3 Wanayasa',
          tahunAjaran: '2025/2026',
          jenjang: 'Sekolah Dasar (SD)',
          penyusun: 'Ahmad Fauzi, S.Pd.',
        },
        spesifik: {
          frekuensi: '1 Pekan Sekali (Setiap Hari Jumat Siang)',
        },
      });

      expect(prompt).toContain('Hari Belajar Guru');
      expect(prompt).toContain('Undang-Undang Republik Indonesia Nomor 14 Tahun 2005');
      expect(prompt).toContain('Komunitas Belajar');
    });
  });

  describe('Validator and Self-Repair Mechanism', () => {
    it('should repair empty or malformed AI output into complete BAB I-V and Lampiran structure', () => {
      const repaired = validateAndRepairProgramResult({}, {
        template: '7kaih',
        identitas: {
          namaSekolah: 'SD Negeri Purwakarta',
          tahunAjaran: '2025/2026',
          penyusun: 'Guru Hebat',
        },
      });

      expect(repaired).toBeDefined();
      expect(repaired.metadata.nama_sekolah).toBe('SD Negeri Purwakarta');
      expect(repaired.metadata.template_id).toBe('7kaih');

      // BAB I
      expect(repaired.bab_1_pendahuluan.latar_belakang.length).toBeGreaterThan(0);
      expect(repaired.bab_1_pendahuluan.dasar_hukum.length).toBeGreaterThanOrEqual(4);
      expect(repaired.bab_1_pendahuluan.tujuan.length).toBeGreaterThanOrEqual(3);
      expect(repaired.bab_1_pendahuluan.manfaat.length).toBeGreaterThanOrEqual(3);

      // BAB II
      expect(repaired.bab_2_kajian_konseptual.judul_bab).toBeDefined();
      expect(repaired.bab_2_kajian_konseptual.sub_bab?.length).toBeGreaterThanOrEqual(2);

      // BAB III
      expect(repaired.bab_3_rencana_program.kegiatan.length).toBeGreaterThanOrEqual(4);
      expect(repaired.bab_3_rencana_program.tim_pelaksana.length).toBeGreaterThanOrEqual(4);
      expect(repaired.bab_3_rencana_program.action_plan.length).toBeGreaterThanOrEqual(4);

      // BAB IV
      expect(repaired.bab_4_monitoring_evaluasi.indikator.length).toBeGreaterThanOrEqual(3);

      // BAB V
      expect(repaired.bab_5_penutup.kesimpulan.length).toBeGreaterThan(0);
      expect(repaired.bab_5_penutup.saran.length).toBeGreaterThan(0);
    });

    it('should preserve custom AI generated content when present', () => {
      const customRaw = {
        metadata: {
          judul_program: 'PROGRAM INOVATIF BUDAYA SEHAT SEKOLAH',
          subjudul: 'Subjudul Khusus',
          nama_sekolah: 'SD Unggulan',
        },
        bab_1_pendahuluan: {
          latar_belakang: ['Paragraf kustom 1', 'Paragraf kustom 2'],
          dasar_hukum: ['Peraturan Khusus A'],
          tujuan: ['Tujuan Khusus 1'],
        },
      };

      const repaired = validateAndRepairProgramResult(customRaw, {
        template: 'uks',
        identitas: {
          namaSekolah: 'SD Unggulan',
        },
      });

      expect(repaired.metadata.judul_program).toBe('PROGRAM INOVATIF BUDAYA SEHAT SEKOLAH');
      expect(repaired.bab_1_pendahuluan.latar_belakang).toEqual(['Paragraf kustom 1', 'Paragraf kustom 2']);
      expect(repaired.bab_1_pendahuluan.dasar_hukum).toEqual(['Peraturan Khusus A']);
      expect(repaired.bab_1_pendahuluan.tujuan).toEqual(['Tujuan Khusus 1']);
    });
  });

  describe('DOCX Generation Engine', () => {
    it('should generate valid Uint8Array buffer containing complete document with cover without kop and all lampiran in one file', async () => {
      const data = validateAndRepairProgramResult({}, {
        template: '7kaih',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          tahunAjaran: '2025/2026',
          penyusun: 'Siti Rahmawati, S.Pd.',
          kepalaSekolah: 'Drs. H. Mulyadi, M.Pd.',
          kota: 'Purwakarta',
        },
      });

      const buffer = await generateProgramDocxBuffer(data);

      expect(buffer).toBeInstanceOf(Uint8Array);
      expect(buffer.length).toBeGreaterThan(10000); // Valid non-empty DOCX zip
      // Check standard ZIP signature (PK\x03\x04)
      expect(buffer[0]).toBe(0x50); // 'P'
      expect(buffer[1]).toBe(0x4b); // 'K'
      expect(buffer[2]).toBe(0x03);
      expect(buffer[3]).toBe(0x04);
    });

    it('should generate valid DOCX with internal 2-signature format', async () => {
      const data = validateAndRepairProgramResult({}, {
        template: '7kaih',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          opsiPengesahan: 'internal',
          penyusun: 'Siti Rahmawati, S.Pd.',
          kepalaSekolah: 'Drs. H. Mulyadi, M.Pd.',
        },
      });

      expect(data.metadata.opsi_pengesahan).toBe('internal');
      const buffer = await generateProgramDocxBuffer(data);
      expect(buffer).toBeInstanceOf(Uint8Array);
      expect(buffer.length).toBeGreaterThan(10000);
    });

    it('should generate valid DOCX across multiple templates with their specific attachments and total RAB', async () => {
      const templates = ['kokurikuler-p5', 'hari-belajar-guru', 'literasi', 'uks', 'adiwiyata', 'keagamaan', 'kustom'];
      
      for (const tmpl of templates) {
        const data = validateAndRepairProgramResult({}, {
          template: tmpl,
          identitas: {
            namaSekolah: `SDN Percontohan ${tmpl}`,
            opsiPengesahan: 'lengkap',
            faseKelas: 'Fase B (Kelas 3-4)',
          },
        });

        // Ensure default RAB table is populated and total is computed
        expect(data.bab_3_rencana_program.tabel_anggaran).toBeDefined();
        expect(data.bab_3_rencana_program.tabel_anggaran?.length).toBeGreaterThanOrEqual(5);
        expect(data.bab_3_rencana_program.total_anggaran).toBeDefined();
        expect(data.bab_3_rencana_program.total_anggaran).toContain('Rp');

        // Check template-specific theoretical framework in BAB II
        expect(data.bab_2_kajian_konseptual.sub_bab?.length).toBeGreaterThanOrEqual(2);

        // Check 3-tier indicators in BAB IV
        expect(data.bab_4_monitoring_evaluasi.indikator.length).toBeGreaterThanOrEqual(3);
        const indText = data.bab_4_monitoring_evaluasi.indikator.join(' ');
        expect(indText).toContain('Indikator Proses');
        expect(indText).toContain('Indikator Output');
        expect(indText).toContain('Indikator Dampak');

        const buffer = await generateProgramDocxBuffer(data);
        expect(buffer).toBeInstanceOf(Uint8Array);
        expect(buffer.length).toBeGreaterThan(10000);
      }
    });

    it('should verify template-specific theoretical foundations for all 8 templates', () => {
      const p5 = validateAndRepairProgramResult({}, { template: 'kokurikuler-p5' });
      expect(p5.bab_2_kajian_konseptual.judul_bab).toContain('8 DIMENSI PROFIL LULUSAN');
      expect(p5.bab_2_kajian_konseptual.sub_bab?.[0].judul).toContain('Experiential Learning');

      const hbg = validateAndRepairProgramResult({}, { template: 'hari-belajar-guru' });
      expect(hbg.bab_2_kajian_konseptual.judul_bab).toContain('KOMUNITAS BELAJAR');
      expect(hbg.bab_2_kajian_konseptual.sub_bab?.[0].judul).toContain('Community of Practice');

      const lit = validateAndRepairProgramResult({}, { template: 'literasi' });
      expect(lit.bab_2_kajian_konseptual.judul_bab).toContain('GERAKAN LITERASI');
      expect(lit.bab_2_kajian_konseptual.sub_bab?.[0].judul).toContain('Tiga Tahap Gerakan Literasi');

      const uks = validateAndRepairProgramResult({}, { template: 'uks' });
      expect(uks.bab_2_kajian_konseptual.judul_bab).toContain('TRIAS UKS');

      const adw = validateAndRepairProgramResult({}, { template: 'adiwiyata' });
      expect(adw.bab_2_kajian_konseptual.judul_bab).toContain('PBLHS');

      const agm = validateAndRepairProgramResult({}, { template: 'keagamaan' });
      expect(agm.bab_2_kajian_konseptual.judul_bab).toContain('KEAGAMAAN');
    });

    it('should provide Kokurikuler-specific default activities, team, and action plan instead of 7KAIH fallback', () => {
      const kokur = validateAndRepairProgramResult({}, { template: 'kokurikuler-p5' });
      expect(kokur.bab_3_rencana_program.kegiatan[0].nama).toContain('Tahap Pengenalan Tema');
      expect(kokur.bab_3_rencana_program.kegiatan[0].tahapan).toBeDefined();
      expect(kokur.bab_3_rencana_program.kegiatan[0].tahapan?.length).toBe(3);
      expect(kokur.bab_3_rencana_program.tim_pelaksana[1].jabatan).toContain('Koordinator Utama Kokurikuler');
      expect(kokur.bab_3_rencana_program.action_plan[0].kegiatan).toContain('Asesmen Diagnostik');
    });

    it('should generate DOCX for kokurikuler-p5 with academic multi-section layout, synced Daftar Isi, Daftar Pustaka, and official SK Dinas', async () => {
      const kokur = validateAndRepairProgramResult({}, {
        template: 'kokurikuler-p5',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          tahunAjaran: '2026/2027',
          penyusun: 'Tim Kokurikuler',
          kepalaSekolah: 'Hj. Nenden Laila, M.Pd.',
          kota: 'Kota Bandung',
        },
      });

      // Inject edge cases to verify Paket A guarantees: duplicate "A. " prefix, EYD V foreign terms, missing optional sasaran
      kokur.bab_2_kajian_konseptual.sub_bab = [
        { judul: 'A. Landasan Experiential Learning dan Deep Learning', isi: ['Pendekatan Das Sollen dan Das Sein dalam pendidikan dasar.'] },
      ];
      kokur.bab_3_rencana_program.kegiatan = [
        {
          nama: '1. Proyek Ekologi Sekolah',
          deskripsi: 'Implementasi *Project-Based Learning* di lingkungan sekolah.',
          tujuan: 'Meningkatkan kepedulian murid terhadap lingkungan.',
          waktu: 'Agustus 2026',
          pic: 'Koordinator Kokurikuler',
          tahapan: ['1. Sosialisasi program', '2. Pelaksanaan aksi nyata'],
        },
      ];

      const buffer = await generateProgramDocxBuffer(kokur);
      const zip = await JSZip.loadAsync(buffer);
      const docXml = await zip.file('word/document.xml')!.async('string');

      // 1. Formal academic Cover (no literal "COVER" tag, proper Kota detection)
      expect(docXml).not.toContain('>COVER<');
      expect(docXml).toContain('DOKUMEN PROGRAM SATUAN PENDIDIKAN');
      expect(docXml).toContain('DINAS PENDIDIKAN KOTA BANDUNG');
      expect(docXml).not.toContain('KABUPATEN KOTA BANDUNG');

      // 2. Multi-section academic pagination (lowerRoman + decimal) & Landscape Action Plan & 4-4-3-3 cm margins
      expect(docXml).toContain('w:fmt="lowerRoman"');
      expect(docXml).toContain('w:fmt="decimal"');
      expect(docXml).toContain('w:orient="landscape"');
      expect(docXml).toContain('w:top="2268"');
      expect(docXml).toContain('w:left="2268"');
      expect(docXml).toContain('w:keepNext');

      // 3. Synced Daftar Isi, Daftar Tabel/Lampiran, Daftar Pustaka, and numbered table captions
      expect(docXml).toContain('Rubrik Asesmen Autentik 8 Dimensi Profil Lulusan');
      expect(docXml).toContain('Lembar Refleksi Diri Murid (Kokurikuler Profil Lulusan)');
      expect(docXml).toContain('w:leader="dot"');
      expect(docXml).toContain('LAMPIRAN-LAMPIRAN');
      expect(docXml).not.toContain('(TERINTEGRASI 1 FILE)');
      expect(docXml).toContain('DAFTAR TABEL DAN DAFTAR LAMPIRAN');
      expect(docXml).toContain('DAFTAR PUSTAKA');
      expect(docXml).toContain('Tabel 3.1 ');
      expect(docXml).toContain('Tabel 3.2 ');
      expect(docXml).toContain('Tabel 3.3 ');

      // 4. No duplicate numbering in BAB II / reflection statements, sequential letters in BAB III, and EYD V italicization
      expect(docXml).not.toContain('A. A.');
      expect(docXml).not.toContain('1. 1. Proyek Ekologi');
      expect(docXml).not.toContain('1. 1. Saya memahami');
      expect(docXml).toContain('Saya memahami');
      expect(docXml).toContain('<w:i/>');
      // Since sasaran was omitted, waktu should be labeled "b." (not skipped to "c.")
      expect(docXml).toContain('>b. <');
      expect(docXml).toContain('Waktu Pelaksanaan: ');

      // 5. Official SK Dinas Lampiran 1 (Permendagri 83/2022 code 400.3.5 + Menimbang/Mengingat/MEMUTUSKAN)
      expect(docXml).toContain('KEPUTUSAN KEPALA SDN 1 WANAYASA');
      expect(docXml).toContain('400.3.5/2026/SK-PROG/01');
      expect(docXml).toContain('Menimbang');
      expect(docXml).toContain('Mengingat');
      expect(docXml).toContain('MEMUTUSKAN:');
      expect(docXml).toContain('KESATU');
      expect(docXml).toContain('KEDUA');
      expect(docXml).toContain('KETIGA');
    });

    it('should generate DOCX for 7kaih with fillable Lampiran 3 supervision sheet and clean headers in Lampiran 2', async () => {
      const kaih = validateAndRepairProgramResult({}, {
        template: '7kaih',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          tahunAjaran: '2026/2027',
          penyusun: 'Siti Rahmawati, S.Pd.',
          kepalaSekolah: 'Hj. Nenden Laila, M.Pd.',
          kota: 'Purwakarta',
        },
      });

      const buffer = await generateProgramDocxBuffer(kaih);
      const zip = await JSZip.loadAsync(buffer);
      const docXml = await zip.file('word/document.xml')!.async('string');

      // Check dynamic Daftar Isi for 7kaih
      expect(docXml).toContain('Jurnal Mingguan 7 Kebiasaan Anak Indonesia Hebat (7 KAIH)');
      expect(docXml).toContain('Lembar Observasi dan Monitoring Supervisi Pembiasaan Murid');

      // Check Lampiran 2 headers contain 7 Poe Atikan sub-labels
      expect(docXml).toContain('Ajeg');
      expect(docXml).toContain('Mapag');
      expect(docXml).toContain('Maneuh');
      expect(docXml).toContain('Nyanding');
      expect(docXml).toContain('Nyucikeun');

      // Check no duplicate numbering in 7kaih rows
      expect(docXml).not.toContain('1. 1. Bangun Pagi');
      expect(docXml).toContain('Bangun Pagi Mandiri');

      // Check Lampiran 3 is a clean fillable observation instrument (no fabricated 95%/92% audit results)
      expect(docXml).not.toContain('Guru piket mencatat 95% siswa hadir tepat waktu');
      expect(docXml).not.toContain('rata-rata 92%');
      expect(docXml).toContain('Fakta &amp; Temuan Lapangan');
      expect(docXml).toContain('[  ] Sangat Baik');
      expect(docXml).toContain('[  ] Perlu Pembinaan');
    });
  });

  describe('Database Self-Healing Schema', () => {
    it('should execute ensureProgramSekolahTables without error', async () => {
      const mockDb: any = {
        prepare: vi.fn().mockImplementation((query: string) => {
          if (query.includes('SELECT 1 FROM program_sekolah_history')) {
            throw new Error('no such table');
          }
          return {
            bind: vi.fn().mockReturnThis(),
            first: vi.fn(),
            run: vi.fn(),
          };
        }),
        batch: vi.fn().mockResolvedValue([]),
      };

      await ensureProgramSekolahTables(mockDb);
      expect(mockDb.batch).toHaveBeenCalledTimes(1);
    });
  });

  describe('Authenticated Educator Access & Protection', () => {
    it('should reject unauthenticated requests with 401', async () => {
      const res = await programSekolah.request('/history', {
        method: 'GET',
      }, { DB: {} } as any);
      expect(res.status).toBe(401);
      const json = await res.json() as any;
      expect(json.success).toBe(false);
    });

    it('should allow regular authenticated teacher (role: user) to access Program Sekolah', async () => {
      const mockDb: any = {
        prepare: vi.fn().mockImplementation((q: string) => ({
          first: vi.fn().mockResolvedValue(
            q.includes('SELECT 1 FROM program_sekolah_history') ? { '1': 1 } : null
          ),
          bind: vi.fn().mockReturnValue({
            first: vi.fn().mockResolvedValue({
              id: 99,
              role: 'user',
              nama: 'Guru Biasa',
            }),
            all: vi.fn().mockResolvedValue({ results: [] }),
            run: vi.fn().mockResolvedValue({}),
          }),
        })),
        batch: vi.fn().mockResolvedValue([]),
      };

      const res = await programSekolah.request('/history', {
        method: 'GET',
        headers: {
          Authorization: 'Bearer regular-user-token',
        },
      }, { DB: mockDb } as any);

      expect(res.status).toBe(200);
      const json = await res.json() as any;
      expect(json.success).toBe(true);
    });

    it('should allow administrator or operator user', async () => {
      const mockDb: any = {
        prepare: vi.fn().mockImplementation((q: string) => ({
          first: vi.fn().mockResolvedValue(
            q.includes('SELECT 1 FROM program_sekolah_history') ? { '1': 1 } : null
          ),
          bind: vi.fn().mockReturnValue({
            first: vi.fn().mockResolvedValue(
              q.includes('SELECT 1 FROM program_sekolah_history')
                ? { '1': 1 }
                : { id: 1, role: 'admin', nama: 'Admin Wanayasa' }
            ),
            all: vi.fn().mockResolvedValue({ results: [] }),
            run: vi.fn().mockResolvedValue({}),
          }),
        })),
        batch: vi.fn().mockResolvedValue([]),
      };

      const res = await programSekolah.request('/history', {
        method: 'GET',
        headers: {
          Authorization: 'Bearer admin-token',
        },
      }, { DB: mockDb } as any);

      expect(res.status).toBe(200);
      const json = await res.json() as any;
      expect(json.success).toBe(true);
    });

    it('should reject oversized archive payload above 1.5MB on POST /save', async () => {
      const mockDb: any = {
        prepare: vi.fn().mockImplementation((q: string) => ({
          first: vi.fn().mockResolvedValue(
            q.includes('SELECT 1 FROM program_sekolah_history') ? { '1': 1 } : null
          ),
          bind: vi.fn().mockReturnValue({
            first: vi.fn().mockResolvedValue({ id: 99, role: 'user', nama: 'Guru Biasa' }),
            run: vi.fn().mockResolvedValue({ meta: { last_row_id: 1 } }),
          }),
        })),
        batch: vi.fn().mockResolvedValue([]),
      };

      const res = await programSekolah.request('/save', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer regular-user-token',
        },
        body: JSON.stringify({
          data: {
            metadata: { judul_program: 'Oversized' },
            filler: 'A'.repeat(1_600_000),
          },
        }),
      }, { DB: mockDb } as any);

      expect(res.status).toBe(400);
    });
  });

  describe('Granular Chapter Generation & Standalone Reflection Sheet Export', () => {
    const mockAdminDb: any = {
      prepare: vi.fn().mockImplementation((q: string) => ({
        bind: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({ id: 1, role: 'admin', nama: 'Admin Wanayasa' }),
          all: vi.fn().mockResolvedValue({ results: [] }),
          run: vi.fn().mockResolvedValue({}),
        }),
      })),
      batch: vi.fn().mockResolvedValue([]),
    };

    it('should build specific, focused prompts for each section', () => {
      const pBab1 = buildSectionPrompt('bab1', {
        template: 'kokurikuler-p5',
        identitas: { namaSekolah: 'SDN 1 Cibogogirang', tahunAjaran: '2025/2026', jenjang: 'Sekolah Dasar (SD)', penyusun: 'Tim Kurikulum' },
        spesifik: { tema: 'Bangunlah Jiwa dan Raganya' },
      });
      expect(pBab1).toContain('BAGIAN YANG HARUS DISUSUN: BAB I PENDAHULUAN');
      expect(pBab1).toContain('SDN 1 Cibogogirang');
      expect(pBab1).toContain('latar_belakang');

      const pBab2 = buildSectionPrompt('bab2', {
        template: 'kokurikuler-p5',
        identitas: { namaSekolah: 'SDN 1 Cibogogirang', tahunAjaran: '2025/2026', jenjang: 'Sekolah Dasar (SD)', penyusun: 'Tim Kurikulum' },
        spesifik: {},
      });
      expect(pBab2).toContain('BAGIAN YANG HARUS DISUSUN: BAB II KAJIAN KONSEPTUAL');
      expect(pBab2).toContain('8 Dimensi Profil Lulusan');

      const pBab3 = buildSectionPrompt('bab3', {
        template: '7kaih',
        identitas: { namaSekolah: 'SDN 1 Cibogogirang', tahunAjaran: '2025/2026', jenjang: 'Sekolah Dasar (SD)', penyusun: 'Tim Kurikulum' },
        spesifik: {},
      });
      expect(pBab3).toContain('BAGIAN YANG HARUS DISUSUN: BAB III RENCANA PROGRAM');
      expect(pBab3).toContain('rincian_biaya');

      const pBab4 = buildSectionPrompt('bab4_5', {
        template: 'literasi',
        identitas: { namaSekolah: 'SDN 1 Cibogogirang', tahunAjaran: '2025/2026', jenjang: 'Sekolah Dasar (SD)', penyusun: 'Tim Kurikulum' },
        spesifik: {},
      });
      expect(pBab4).toContain('BAGIAN YANG HARUS DISUSUN: BAB IV (MONITORING');
      expect(pBab4).toContain('BAB V (PENUTUP)');
    });

    it('should generate valid standalone reflection and assessment rubric DOCX', async () => {
      const data = validateAndRepairProgramResult({}, {
        template: 'kokurikuler-p5',
        identitas: {
          namaSekolah: 'SDN Percontohan Refleksi',
          tahunAjaran: '2025/2026',
          penyusun: 'Ibu Ratna, S.Pd.',
        },
      });

      const buffer = await generateProgramLampiranOnlyDocxBuffer(data);
      expect(buffer).toBeInstanceOf(Uint8Array);
      expect(buffer.length).toBeGreaterThan(5000);
    });

    it('should export standalone reflection DOCX via /docx-lampiran endpoint', async () => {
      const data = validateAndRepairProgramResult({}, {
        template: '7kaih',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          tahunAjaran: '2025/2026',
        },
      });

      const res = await programSekolah.request('/docx-lampiran', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify(data),
      }, { DB: mockAdminDb } as any);

      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toContain('officedocument.wordprocessingml');
      expect(res.headers.get('Content-Disposition')).toContain('Refleksi_dan_Rubrik');
      const ab = await res.arrayBuffer();
      expect(ab.byteLength).toBeGreaterThan(5000);
    });

    it('should validate section parameter in /generate-section endpoint', async () => {
      // Invalid section parameter
      const resBad = await programSekolah.request('/generate-section', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({
          template: 'kokurikuler-p5',
          section: 'invalid_section',
        }),
      }, { DB: mockAdminDb } as any);

      expect(resBad.status).toBe(400);
      const jsonBad = await resBad.json() as any;
      expect(jsonBad.success).toBe(false);
      expect(jsonBad.error?.message || jsonBad.error).toContain('Parameter section tidak valid');
    });

    it('should call loadProviders with DB in /generate-section endpoint', async () => {
      let queryExecuted = false;
      const mockDbWithProviders: any = {
        prepare: vi.fn().mockImplementation((sql: string) => {
          if (sql.includes('ai_providers')) {
            queryExecuted = true;
          }
          return {
            bind: vi.fn().mockReturnValue({
              first: vi.fn().mockResolvedValue({ id: 1, role: 'admin', nama: 'Admin Wanayasa' }),
              all: vi.fn().mockResolvedValue({ results: [] }),
              run: vi.fn().mockResolvedValue({}),
            }),
            first: vi.fn().mockResolvedValue({ id: 1, role: 'admin', nama: 'Admin Wanayasa' }),
            all: vi.fn().mockResolvedValue({ results: [] }),
            run: vi.fn().mockResolvedValue({}),
          };
        }),
        batch: vi.fn().mockResolvedValue([]),
      };

      await programSekolah.request('/generate-section', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({
          template: 'kalender-sekolah',
          section: 'bab1',
          identitas: { namaSekolah: 'SDN 1 Test' },
        }),
      }, { DB: mockDbWithProviders } as any);

      expect(queryExecuted).toBe(true);
    });
  });

  describe('Kalender Pendidikan Excel (.xlsx) Generation & Export Tests', () => {
    it('should generate a valid 3-sheet OpenXML .xlsx buffer with professional formatting', async () => {
      const buffer = await generateKaldikExcelBuffer({
        metadata: {
          nama_sekolah: 'SDN 1 Wanayasa',
          tahun_ajaran: '2026/2027',
          kepala_sekolah: 'Hj. Nenden Laila, M.Pd.',
          nip_kepala_sekolah: '19760314 200501 2 006',
          penyusun: 'Tim Pengembang Kurikulum',
          kota: 'Purwakarta',
        },
        spesifik: {
          sistemHariSekolah: '5 Hari Kerja (Senin s.d. Jumat)',
        },
      });

      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(3000);

      // Verify that it is a valid ZIP archive containing required OpenXML parts
      const zip = await JSZip.loadAsync(buffer);
      expect(zip.file('[Content_Types].xml')).not.toBeNull();
      expect(zip.file('xl/workbook.xml')).not.toBeNull();
      expect(zip.file('xl/styles.xml')).not.toBeNull();
      expect(zip.file('xl/worksheets/sheet1.xml')).not.toBeNull();
      expect(zip.file('xl/worksheets/sheet2.xml')).not.toBeNull();
      expect(zip.file('xl/worksheets/sheet3.xml')).not.toBeNull();

      // Verify workbook sheet names persis contoh Kaldik Pendis
      const workbookXml = await zip.file('xl/workbook.xml')!.async('string');
      expect(workbookXml).toContain('Tanggal Penting');
      expect(workbookXml).toContain('Kalender Pendidikan');
      expect(workbookXml).toContain('Kaldik Portrait');

      // Verify sheet 1 contents (Tanggal-tanggal Penting)
      const sheet1Xml = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
      expect(sheet1Xml).toContain('Tanggal-tanggal Penting');
      expect(sheet1Xml).toContain('Semester Gasal');
      expect(sheet1Xml).toContain('Semester Genap');
      expect(sheet1Xml).toContain('SDN 1 WANAYASA');

      // Verify sheet 2 contents (Kalender Pendidikan Landscape dengan KOP surat sekolah)
      const sheet2Xml = await zip.file('xl/worksheets/sheet2.xml')!.async('string');
      expect(sheet2Xml).toContain('SDN 1 WANAYASA');
      expect(sheet2Xml).toContain('PEDOMAN KALENDER PENDIDIKAN');
      expect(sheet2Xml).toContain('JULI 2026');
      expect(sheet2Xml).toContain('AGUSTUS 2026');
      expect(sheet2Xml).toContain('KETERANGAN');

      // Verify sheet 3 contents (Kaldik Portrait dengan HK & HE dan KOP sekolah)
      const sheet3Xml = await zip.file('xl/worksheets/sheet3.xml')!.async('string');
      expect(sheet3Xml).toContain('SDN 1 WANAYASA');
      expect(sheet3Xml).toContain('HK : 31');
      expect(sheet3Xml).toContain('HE :');
      expect(sheet3Xml).toContain('SEMESTER GENAP');
    });

    it('should serve .xlsx export via POST /api/program-sekolah/kaldik-excel with correct headers and KOP', async () => {
      const mockDb: any = {
        prepare: vi.fn().mockImplementation((sql: string) => ({
          bind: vi.fn().mockReturnValue({
            first: vi.fn().mockResolvedValue({
              id: 1,
              role: 'admin',
              nama: 'Admin Wanayasa',
              sekolah: 'SDN 1 Wanayasa',
              kepala_sekolah: 'Hj. Nenden Laila, M.Pd.',
              nip_kepala_sekolah: '19760314 200501 2 006',
              alamat: 'Jl. Raya Wanayasa No. 12',
              npsn: '20205812',
            }),
            all: vi.fn().mockResolvedValue({ results: [{ key: 'kabupaten', value: 'Purwakarta' }] }),
            run: vi.fn().mockResolvedValue({}),
          }),
          first: vi.fn().mockResolvedValue({
            id: 1,
            role: 'admin',
            nama: 'Admin Wanayasa',
            sekolah: 'SDN 1 Wanayasa',
            kepala_sekolah: 'Hj. Nenden Laila, M.Pd.',
            nip_kepala_sekolah: '19760314 200501 2 006',
            alamat: 'Jl. Raya Wanayasa No. 12',
            npsn: '20205812',
          }),
          all: vi.fn().mockResolvedValue({ results: [{ key: 'kabupaten', value: 'Purwakarta' }] }),
          run: vi.fn().mockResolvedValue({}),
        })),
      };

      const res = await programSekolah.request('/kaldik-excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({
          data: {
            metadata: {
              nama_sekolah: 'SDN 1 Wanayasa',
              tahun_ajaran: '2026/2027',
              template_id: 'kalender-sekolah',
            },
          },
        }),
      }, { DB: mockDb } as any);

      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(res.headers.get('Content-Disposition')).toContain('Kaldik_SDN_1_Wanayasa_2026-2027.xlsx');

      const arrayBuffer = await res.arrayBuffer();
      expect(arrayBuffer.byteLength).toBeGreaterThan(3000);

      // Ensure buffer can be read back by JSZip
      const zip = await JSZip.loadAsync(arrayBuffer);
      expect(zip.file('xl/workbook.xml')).not.toBeNull();
      const wbXml = await zip.file('xl/workbook.xml')!.async('string');
      expect(wbXml).toContain('Tanggal Penting');
      expect(wbXml).toContain('Kalender Pendidikan');
      expect(wbXml).toContain('Kaldik Portrait');
    });
  });

  describe('Paket C — Preview Parity, XSS Escaping, Real Live-Edit & Archive PUT', () => {
    it('should render academic preview matching Paket A DOCX, escape XSS, and expose genuine contenteditable fields across BAB I-V', async () => {
      const { renderProgramCanvas } = await import('../public/static/js/pages/program-sekolah/renderers.js');
      const data = validateAndRepairProgramResult({}, {
        template: '7kaih',
        identitas: {
          namaSekolah: 'SDN 1 <script>alert(1)</script> Bandung',
          tahunAjaran: '2026/2027',
          kota: 'Kota Bandung',
          penyusun: 'Budi Santoso, S.Pd.',
          jabatanPenyusun: 'Koordinator Pembiasaan',
          tanggalPengesahan: '14 Juli 2026',
          kepalaSekolah: 'Hj. Sari Dewi, M.Pd.',
          komiteSekolah: 'H. Ahmad',
          pengawas: 'Drs. Dedi Mulyadi',
          nipPengawas: '19680101 199501 1 001',
          opsiPengesahan: 'lengkap',
        },
      });
      (data as any).kata_pengantar = [
        'Puji syukur ke hadirat Tuhan Yang Maha Esa atas tersusunnya **Program 7 KAIH** dengan pendekatan *Experiential Learning*.',
      ];
      data.bab_1_pendahuluan.latar_belakang = [
        'Kesenjangan antara Das Sollen dan Das Sein memerlukan <img src=x onerror=alert(1)> tindak lanjut nyata.',
      ];
      data.bab_3_rencana_program.action_plan = [
        { no: 1, kegiatan: 'Sosialisasi Awal Tahun', bulan: [1], pic: 'Koordinator' },
      ];

      const html = renderProgramCanvas(data, 'all');

      // 1. Cover parity & no literal COVER label
      expect(html).toContain('DOKUMEN PROGRAM SATUAN PENDIDIKAN');
      expect(html).not.toContain('>\n            COVER\n');
      expect(html).toContain('DINAS PENDIDIKAN KOTA BANDUNG');
      expect(html).not.toContain('KABUPATEN KOTA BANDUNG');

      // 2. XSS escaping in metadata & body
      expect(html).not.toContain('<script>alert(1)</script>');
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(html).not.toContain('<img src=x onerror=alert(1)>');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');

      // 3. Inline academic markdown & EYD V italicization
      expect(html).toContain('<strong>Program 7 KAIH</strong>');
      expect(html).toContain('<em>Experiential Learning</em>');
      expect(html).toContain('<em>Das Sollen</em>');
      expect(html).toContain('<em>Das Sein</em>');

      // 4. Pengesahan lengkap fields rendered
      expect(html).toContain('14 Juli 2026');
      expect(html).toContain('H. Ahmad');
      expect(html).toContain('Drs. Dedi Mulyadi');
      expect(html).toContain('19680101 199501 1 001');
      expect(html).toContain('Koordinator Pembiasaan');

      // 5. Daftar Tabel, Daftar Pustaka, Tabel 3.1-3.3, Official SK Lampiran 1 & clean fillable Lampiran 3
      expect(html).toContain('DAFTAR TABEL DAN DAFTAR LAMPIRAN');
      expect(html).toContain('DAFTAR PUSTAKA');
      expect(html).toContain('Tabel 3.1');
      expect(html).toContain('Tabel 3.2');
      expect(html).toContain('Tabel 3.3');
      expect(html).toContain('400.3.5/2026/SK-PROG/01');
      expect(html).toContain('MEMUTUSKAN:');
      expect(html).not.toContain('mencatat 95% siswa');
      expect(html).not.toContain('rata-rata 92%');
      expect(html).toContain('Makan Sehat dan Bergizi');
      expect(html).toContain('Tidur Cepat');

      // 6. Real live-edit attributes across chapters + RAB grand total marker
      expect(html).toContain('data-path="kata_pengantar.0"');
      expect(html).toContain('data-path="bab_1_pendahuluan.latar_belakang.0"');
      expect(html).toContain('data-path="bab_2_kajian_konseptual.sub_bab.0.isi.0"');
      expect(html).toContain('data-path="bab_3_rencana_program.tim_pelaksana.0.nama"');
      expect(html).toContain('data-path="bab_3_rencana_program.tabel_anggaran.0.total"');
      expect(html).toContain('data-rab-grand-total="true"');
      expect(html).toContain('data-path="bab_4_monitoring_evaluasi.mekanisme.0"');
      expect(html).toContain('data-path="bab_5_penutup.kesimpulan.0"');

      // 7. Action Plan single month [1] renders exactly 1 checkmark (no double-tick on month 7)
      const apRowMatch = html.match(/Sosialisasi Awal Tahun[\s\S]*?<\/tr>/);
      expect(apRowMatch).not.toBeNull();
      const checkCount = (apRowMatch![0].match(/✓/g) || []).length;
      expect(checkCount).toBe(1);
    });

    it('should update existing archive via PUT /program-sekolah/:id and enforce ownership', async () => {
      const updateRun = vi.fn().mockResolvedValue({ success: true });
      const makeMockDb = (userRole: string, userId: number, ownerId: number) => ({
        prepare: vi.fn().mockImplementation((sql: string) => ({
          bind: vi.fn().mockReturnValue({
            first: vi.fn().mockImplementation(async () => {
              if (sql.includes('FROM sessions') || sql.includes('FROM users')) {
                return { id: userId, role: userRole, nama: 'User Uji', sekolah: 'SDN 1 Uji' };
              }
              if (sql.includes('SELECT id, user_id FROM program_sekolah_history')) {
                return { id: 42, user_id: ownerId };
              }
              return { ok: 1 };
            }),
            run: updateRun,
          }),
          first: vi.fn().mockResolvedValue({ ok: 1 }),
          run: updateRun,
        })),
      });

      const payload = {
        data: {
          metadata: {
            template_id: 'kokurikuler-p5',
            judul_program: 'Program Revisi Live Edit',
            nama_sekolah: 'SDN 1 Uji',
            tahun_ajaran: '2026/2027',
            penyusun: 'User Uji',
          },
        },
      };

      // Owner updates own archive -> 200
      const resOk = await programSekolah.request('/42', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-owner' },
        body: JSON.stringify(payload),
      }, { DB: makeMockDb('operator', 10, 10) } as any);
      expect(resOk.status).toBe(200);
      const jsonOk: any = await resOk.json();
      expect(jsonOk.success).toBe(true);
      expect(jsonOk.data.updated).toBe(true);
      expect(updateRun).toHaveBeenCalled();

      // Different operator (non-owner, non-admin) -> 403
      const resForbidden = await programSekolah.request('/42', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-other' },
        body: JSON.stringify(payload),
      }, { DB: makeMockDb('operator', 99, 10) } as any);
      expect(resForbidden.status).toBe(403);
    });
  });

  describe('Paket D — Security Hardening (IDOR, super_admin) & Proker KKG Academic Upgrade', () => {
    it('should prevent IDOR on GET /program-sekolah/:id (403 for non-owner operator, 200 for owner and super_admin)', async () => {
      const makeMockDb = (userRole: string, userId: number, ownerId: number) => ({
        prepare: vi.fn().mockImplementation((sql: string) => ({
          bind: vi.fn().mockReturnValue({
            first: vi.fn().mockImplementation(async () => {
              if (sql.includes('FROM sessions') || sql.includes('FROM users')) {
                return { id: userId, role: userRole, nama: 'User Uji', sekolah: 'SDN 1 Uji' };
              }
              if (sql.includes('SELECT * FROM program_sekolah_history WHERE id = ?')) {
                return {
                  id: 77,
                  user_id: ownerId,
                  judul_program: 'Rahasia Sekolah A',
                  content_json: JSON.stringify({ metadata: { judul_program: 'Rahasia Sekolah A' } }),
                };
              }
              return { ok: 1 };
            }),
            run: vi.fn().mockResolvedValue({ success: true }),
          }),
          first: vi.fn().mockResolvedValue({ ok: 1 }),
        })),
      });

      // Non-owner operator -> 403 Forbidden (IDOR blocked)
      const resBlocked = await programSekolah.request('/77', {
        method: 'GET',
        headers: { Authorization: 'Bearer tok-intruder' },
      }, { DB: makeMockDb('operator', 99, 10) } as any);
      expect(resBlocked.status).toBe(403);

      // Owner operator -> 200 OK
      const resOwner = await programSekolah.request('/77', {
        method: 'GET',
        headers: { Authorization: 'Bearer tok-owner' },
      }, { DB: makeMockDb('operator', 10, 10) } as any);
      expect(resOwner.status).toBe(200);

      // super_admin -> 200 OK
      const resSuper = await programSekolah.request('/77', {
        method: 'GET',
        headers: { Authorization: 'Bearer tok-super' },
      }, { DB: makeMockDb('super_admin', 1, 10) } as any);
      expect(resSuper.status).toBe(200);
    });

    it('should allow super_admin on proker PUT/DELETE and reject invalid non-numeric ID', async () => {
      const { default: proker } = await import('../src/routes/proker');
      const makeMockDb = (userRole: string, userId: number) => ({
        prepare: vi.fn().mockImplementation((sql: string) => ({
          bind: vi.fn().mockReturnValue({
            first: vi.fn().mockImplementation(async () => {
              if (sql.includes('FROM sessions') || sql.includes('FROM users')) {
                return { id: userId, role: userRole, nama: 'Super Admin' };
              }
              if (sql.includes('SELECT id FROM program_kerja')) {
                return { id: 5 };
              }
              return null;
            }),
            run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
          }),
        })),
      });

      const resPut = await proker.request('/5/content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-super' },
        body: JSON.stringify({ isi_dokumen: 'BAB I PENDAHULUAN\nIsi diperbarui.' }),
      }, { DB: makeMockDb('super_admin', 1) } as any);
      expect(resPut.status).toBe(200);

      const resInvalid = await proker.request('/abc/content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer tok-super' },
        body: JSON.stringify({ isi_dokumen: 'Test' }),
      }, { DB: makeMockDb('super_admin', 1) } as any);
      expect(resInvalid.status).toBe(400);

      const resDel = await proker.request('/5', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer tok-super' },
      }, { DB: makeMockDb('super_admin', 1) } as any);
      expect(resDel.status).toBe(200);
    });

    it('should generate academic Proker KKG DOCX (4-4-3-3 cm, lowerRoman+decimal, Kota formatting, bold Ketua name) and updated 2025 regulations prompt', async () => {
      const { generateProkerBuffer } = await import('../src/lib/docx/proker');
      const { buildProkerPrompt } = await import('../src/lib/mistral');

      const prompt = buildProkerPrompt({
        tahun_ajaran: '2026/2027',
        visi: 'Guru unggul dan reflektif',
        misi: '1. Meningkatkan kolaborasi KKG',
        kegiatan: '1. Workshop Asesmen | Waktu: Agustus 2026',
        settings: { nama_kkg: 'KKG Gugus 3', kecamatan: 'Wanayasa', kabupaten: 'Kota Bandung' },
      });
      expect(prompt).toContain('Peraturan Pemerintah Nomor 4 Tahun 2022');
      expect(prompt).toContain('Permendikbudristek Nomor 12 Tahun 2024');
      expect(prompt).toContain('Peraturan Menteri Pendidikan Dasar dan Menengah Nomor 13 Tahun 2025');
      expect(prompt).toContain('2626/B/HK.04.01/2023');
      expect(prompt).toContain('DAFTAR PUSTAKA');
      expect(prompt).not.toContain('Peraturan Pemerintah Nomor 19 Tahun 2005');
      expect(prompt).not.toContain('Nomor 22 Tahun 2020');

      const buffer = await generateProkerBuffer({
        tahun_ajaran: '2026/2027',
        visi: 'Guru unggul',
        misi: 'Kolaborasi',
        kegiatan: [{ nama_kegiatan: 'Workshop Kurikulum', waktu_pelaksanaan: 'Agustus 2026', penanggung_jawab: 'Ketua', anggaran: 'Rp 500.000', indikator: '90% hadir', sumber_dana: 'Iuran' }],
        isi_dokumen: 'KATA PENGANTAR\nPuji syukur ke hadirat Tuhan Yang Maha Esa.\n\nBAB I PENDAHULUAN\nA. Latar Belakang\nPengembangan kompetensi guru sangat penting.',
        created_at: '2026-07-14T00:00:00.000Z',
      }, {
        nama_kkg: 'KKG Gugus 3',
        kecamatan: 'Coblong',
        kabupaten: 'Kota Bandung',
        nama_ketua: 'Andris Hadiansyah, S.Pd.',
      } as any);

      const zip = await JSZip.loadAsync(buffer);
      const docXml = await zip.file('word/document.xml')!.async('string');

      expect(docXml).toContain('w:top="2268"');
      expect(docXml).toContain('w:left="2268"');
      expect(docXml).toContain('w:fmt="lowerRoman"');
      expect(docXml).toContain('w:fmt="decimal"');
      expect(docXml).toContain('DINAS PENDIDIKAN KOTA BANDUNG');
      expect(docXml).not.toContain('KABUPATEN KOTA BANDUNG');
      expect(docXml).toContain('Andris Hadiansyah, S.Pd.');
    });
  });

  describe('Paket E Ringan — Automatic Word TOC, Lossless Live-Edit, Clean Signer Placeholders & Spesifik Persistence', () => {
    it('should open silently in Word without updateFields popup, render clean dot-leader Daftar Isi with Heading 1-2, and skip duplicate Proker Lembar Pengesahan', async () => {
      const prog = validateAndRepairProgramResult({}, {
        template: 'kokurikuler-p5',
        identitas: { namaSekolah: 'SDN 1 Uji', tahunAjaran: '2026/2027', kota: 'Purwakarta', penyusun: 'Guru Uji' },
        spesifik: { tema: 'Rekayasa Teknologi', alokasiJp: '108 JP/Tahun' },
      });

      // Verify spesifik persistence & empty signer defaults (no fake "Ketua Komite Sekolah" name)
      expect(prog.metadata.komite_sekolah).toBe('');
      expect(prog.metadata.pengawas).toBe('');
      expect(prog.metadata.kepala_sekolah).toBe('');
      expect((prog.metadata as any).spesifik_input?.tema).toBe('Rekayasa Teknologi');

      const progBuf = await generateProgramDocxBuffer(prog);
      const progZip = await JSZip.loadAsync(progBuf);
      const progDocXml = await progZip.file('word/document.xml')!.async('string');
      const progSettingsXml = await progZip.file('word/settings.xml')!.async('string');

      // Zero Word "update fields" warning dialog on open, yet Heading 1-2 & populated dot-leader Daftar Isi remain clean
      expect(progSettingsXml).not.toContain('updateFields');
      expect(progDocXml).toContain('DAFTAR ISI');
      expect(progDocXml).toContain('Heading1');
      expect(progDocXml).toContain('w:leader="dot"');

      // Proker DOCX: silent open (no updateFields popup) + skip legacy duplicate LEMBAR PENGESAHAN
      const { generateProkerBuffer } = await import('../src/lib/docx/proker');
      const prokerBuf = await generateProkerBuffer({
        tahun_ajaran: '2026/2027',
        visi: 'Visi',
        misi: 'Misi',
        kegiatan: [],
        isi_dokumen: 'DAFTAR ISI\nBAB I PENDAHULUAN .... 1\n\nBAB I PENDAHULUAN\nA. Latar Belakang\nNarasi.\n\nLEMBAR PENGESAHAN\nDuplikat yang harus dilewati.',
        created_at: '2026-07-14T00:00:00.000Z',
      }, { nama_kkg: 'KKG Uji', kecamatan: 'Wanayasa', kabupaten: 'Purwakarta' } as any);

      const prokerZip = await JSZip.loadAsync(prokerBuf);
      const prokerDocXml = await prokerZip.file('word/document.xml')!.async('string');
      const prokerSettingsXml = await prokerZip.file('word/settings.xml')!.async('string');

      expect(prokerSettingsXml).not.toContain('updateFields');
      expect(prokerDocXml).toContain('DAFTAR ISI');
      expect(prokerDocXml).toContain('Heading1');
      expect(prokerDocXml).not.toContain('Duplikat yang harus dilewati');
      // 1x Section 2 official Lembar Pengesahan + 1x entry in Daftar Isi (duplicate trailing block skipped)
      const pengesahanCount = (prokerDocXml.match(/LEMBAR PENGESAHAN/g) || []).length;
      expect(pengesahanCount).toBe(2);
    });

    it('should preserve inline **bold**/*italic* on live-edit sync and never write signer placeholder dots into metadata', async () => {
      const { renderProgramCanvas, serializeEditableElementToMarkdown } = await import('../public/static/js/pages/program-sekolah/renderers.js');
      const data = validateAndRepairProgramResult({}, {
        template: 'kokurikuler-p5',
        identitas: { namaSekolah: 'SDN 1 Uji', tahunAjaran: '2026/2027', kota: 'Purwakarta', penyusun: 'Guru Uji' },
      });

      const html = renderProgramCanvas(data, 'all');

      // Empty editable signers use data-placeholder attribute and empty inner content (no literal dots leaked)
      expect(html).toContain('data-path="metadata.komite_sekolah" data-placeholder="..........................................."');
      expect(html).toContain('data-path="metadata.pengawas" data-placeholder="..........................................."');
      expect(html).not.toContain('data-path="metadata.komite_sekolah" class="font-bold underline text-slate-900 hover:bg-indigo-50/40 focus:bg-amber-50/70 focus:outline-1 focus:outline-indigo-400 rounded px-0.5 transition-colors inline-block">...........................................');

      // Preview Daftar Isi uses "—" instead of fake hardcoded body page numbers
      expect(html).toContain('Heading 1–2 resmi Microsoft Word');

      // Mock DOM tree for serializeEditableElementToMarkdown: **bold** & *italic* survive round-trip, dots become ''
      const fakeRichEl = {
        childNodes: [
          { nodeType: 3, nodeValue: 'Program ' },
          { nodeType: 1, tagName: 'STRONG', childNodes: [{ nodeType: 3, nodeValue: '7 KAIH' }] },
          { nodeType: 3, nodeValue: ' berbasis ' },
          { nodeType: 1, tagName: 'EM', childNodes: [{ nodeType: 3, nodeValue: 'Deep Learning' }] },
          { nodeType: 3, nodeValue: '.' },
        ],
      };
      expect(serializeEditableElementToMarkdown(fakeRichEl)).toBe('Program **7 KAIH** berbasis *Deep Learning*.');

      const fakeDotsEl = {
        childNodes: [{ nodeType: 3, nodeValue: '...........................................' }],
      };
      expect(serializeEditableElementToMarkdown(fakeDotsEl)).toBe('');
    });

    it('should render Dedicated Document Studio workspace with left Outline Sidebar, section anchors, and separated Form/Result views', async () => {
      const { renderProgramCanvas } = await import('../public/static/js/pages/program-sekolah/renderers.js');
      const { readFileSync } = await import('node:fs');
      const { resolve } = await import('node:path');

      const data = validateAndRepairProgramResult({}, {
        template: 'kokurikuler-p5',
        identitas: { namaSekolah: 'SDN 1 Uji', tahunAjaran: '2026/2027', kota: 'Purwakarta', penyusun: 'Guru Uji' },
      });

      const html = renderProgramCanvas(data, 'all');
      expect(html).toContain('id="program-outline-sidebar"');
      expect(html).toContain('Navigasi Dokumen');
      expect(html).toContain('jumpToProgramSection');
      expect(html).toContain('id="doc-sec-cover"');
      expect(html).toContain('id="doc-sec-pengesahan"');
      expect(html).toContain('id="doc-sec-bab1"');
      expect(html).toContain('id="doc-sec-bab3"');
      expect(html).toContain('id="doc-sec-pustaka"');
      expect(html).toContain('id="doc-sec-lampiran"');

      // Verify separated Form View vs Dedicated Studio View in program-sekolah.js & proker.js
      const progSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/program-sekolah.js'), 'utf8');
      expect(progSrc).toContain('id="program-form-view"');
      expect(progSrc).toContain('id="program-active-doc-bar"');
      expect(progSrc).toContain('id="btn-open-archive-studio"');
      expect(progSrc).toContain("formView?.classList.add('hidden')");

      const prokerSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/proker.js'), 'utf8');
      expect(prokerSrc).toContain('id="proker-form-view"');
      expect(prokerSrc).toContain('id="proker-outline-sidebar"');
      expect(prokerSrc).toContain('id="proker-active-doc-bar"');
      expect(prokerSrc).toContain("getElementById('proker-form-view')?.classList.add('hidden')");
    });
  });

  describe('Priority 1 — Prompt Wiring, Kaldik Dynamic Fields & 5-Day Consistency', () => {
    it('wires previously disconnected spesifik fields into full prompts (literasi, adiwiyata, keagamaan)', () => {
      const litPrompt = buildProgramPrompt({
        template: 'literasi',
        identitas: { namaSekolah: 'SDN 2 Nangerang', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Guru' },
        spesifik: { fokus: 'Pojok Baca', targetBuku: '3 buku cerita tiap bulan' },
      });
      expect(litPrompt).toContain('3 buku cerita tiap bulan');

      const adwPrompt = buildProgramPrompt({
        template: 'adiwiyata',
        identitas: { namaSekolah: 'SDN 2 Nangerang', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Guru' },
        spesifik: { targetLevel: 'Adiwiyata Tingkat Provinsi', aksiUtama: 'Biopori & Komposter Mandiri' },
      });
      expect(adwPrompt).toContain('Adiwiyata Tingkat Provinsi');
      expect(adwPrompt).toContain('Biopori & Komposter Mandiri');

      const agamaPrompt = buildProgramPrompt({
        template: 'keagamaan',
        identitas: { namaSekolah: 'SDN 2 Nangerang', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Guru' },
        spesifik: {
          jadwalIbadah: 'Tadarus 10 Menit Sebelum Belajar, Sholat Dhuha Jumat Pagi',
          toleransi: 'Pendampingan ibadah lintas agama khusus hari Jumat',
        },
      });
      expect(agamaPrompt).toContain('Tadarus 10 Menit Sebelum Belajar, Sholat Dhuha Jumat Pagi');
      expect(agamaPrompt).toContain('Pendampingan ibadah lintas agama khusus hari Jumat');
    });

    it('renders Kaldik Excel dynamically with sistemHariSekolah (5 vs 6 hari), custom agenda, and tanggal_pengesahan', async () => {
      const { generateKaldikExcelBuffer } = await import('../src/lib/kaldik-excel-generator');
      const JSZip = (await import('jszip')).default;

      const buf5 = await generateKaldikExcelBuffer({
        metadata: {
          nama_sekolah: 'SDN 2 Nangerang',
          tahun_ajaran: '2026/2027',
          kabupaten: 'Purwakarta',
          tanggal_pengesahan: '14 Juli 2026',
        },
        spesifik: {
          sistemHariSekolah: '5 Hari Kerja (Senin s.d. Jumat)',
          kegiatanKustomTambahan: 'Festival Literasi Gugus 3 (November)',
        },
      });
      const buf6 = await generateKaldikExcelBuffer({
        metadata: {
          nama_sekolah: 'SDN 2 Nangerang',
          tahun_ajaran: '2026/2027',
          kabupaten: 'Purwakarta',
          tanggal_pengesahan: '14 Juli 2026',
        },
        spesifik: {
          sistemHariSekolah: '6 Hari Kerja (Senin s.d. Sabtu)',
        },
      });

      const zip5 = await JSZip.loadAsync(buf5);
      const sheet1_5 = await zip5.file('xl/worksheets/sheet1.xml')!.async('string');
      const sheet2_5 = await zip5.file('xl/worksheets/sheet2.xml')!.async('string');
      const sheet3_5 = await zip5.file('xl/worksheets/sheet3.xml')!.async('string');

      const zip6 = await JSZip.loadAsync(buf6);
      const sheet3_6 = await zip6.file('xl/worksheets/sheet3.xml')!.async('string');

      expect(sheet1_5).toContain('5 Hari Kerja (Senin s.d. Jumat)');
      expect(sheet1_5).toContain('Festival Literasi Gugus 3 (November)');
      expect(sheet2_5).toContain('Purwakarta, 14 Juli 2026');
      expect(sheet3_5).toContain('Purwakarta, 14 Juli 2026');
      // 5-day school week must yield strictly fewer effective days (HE) than 6-day school week
      const sumHE = (xml: string) => [...xml.matchAll(/HE : (\d+)/g)].reduce((acc, m) => acc + Number(m[1]), 0);
      expect(sumHE(sheet3_5)).toBeLessThan(sumHE(sheet3_6));
    });
  });

  describe('Priority 2 — PBD Rapor Pendidikan, Pagu BOSP, Enriched HBG/PRLH Lampiran & SK Kop Surat', () => {
    it('injects Rapor Pendidikan and Pagu BOSP into both full and section prompts', () => {
      const identitas = {
        namaSekolah: 'SDN 2 Nangerang',
        tahunAjaran: '2026/2027',
        jenjang: 'SD',
        penyusun: 'Guru PBD',
        kondisiRaporPendidikan: 'Kemampuan Literasi Sedang 68%, Numerasi Kurang 52%',
        paguAnggaran: 'Rp 3.000.000 (BOSP Reguler)',
      };
      const fullPrompt = buildProgramPrompt({ template: 'literasi', identitas, spesifik: {} });
      expect(fullPrompt).toContain('Kemampuan Literasi Sedang 68%, Numerasi Kurang 52%');
      expect(fullPrompt).toContain('Rp 3.000.000 (BOSP Reguler)');

      const secPrompt = buildSectionPrompt('bab3', { template: 'literasi', identitas, spesifik: {} });
      expect(secPrompt).toContain('Kemampuan Literasi Sedang 68%, Numerasi Kurang 52%');
      expect(secPrompt).toContain('Rp 3.000.000 (BOSP Reguler)');
    });

    it('renders HBG Lampiran 3 with 10 rows + Notula/RTL and Adiwiyata Lampiran 2 with 6 PRLH aspects in DOCX', async () => {
      const JSZip = (await import('jszip')).default;

      const hbgData = validateAndRepairProgramResult({}, {
        template: 'hari-belajar-guru',
        identitas: { namaSekolah: 'SDN 2 Nangerang', tahunAjaran: '2026/2027', kota: 'Purwakarta', penyusun: 'Guru HBG' },
      });
      const hbgBuf = await generateProgramDocxBuffer(hbgData);
      const hbgXml = await (await JSZip.loadAsync(hbgBuf)).file('word/document.xml')!.async('string');
      expect(hbgXml).toContain('NOTULA &amp; RENCANA TINDAK LANJUT (RTL)');
      expect(hbgXml).toContain('Fasilitator / Pemantik');
      expect(hbgXml).toContain('Kesepakatan Aksi di Kelas (RTL)');
      // Must NEVER have two adjacent <w:tbl> elements (prevents Microsoft Word auto-merging Susunan Personalia with SK TTD)
      expect(hbgXml).not.toMatch(/<\/w:tbl>\s*<w:tbl\b/);
      // Portrait tables must lock to fixed DXA layout across full 14cm (7938 twips) printable width
      expect(hbgXml).toContain('w:type="fixed"');
      expect(hbgXml).toContain('w:type="dxa" w:w="7938"');
      // HBG must include 4-week-per-month Semester 1 (3.2a) & Semester 2 (3.2b) matrices with weekly session totals
      expect(hbgXml).toContain('Tabel 3.2a');
      expect(hbgXml).toContain('Tabel 3.2b');
      expect(hbgXml).toContain('Jumlah Pertemuan HBG per Bulan');
      expect(hbgXml).toContain('4×');
      expect(hbgData.bab_3_rencana_program.action_plan.length).toBeGreaterThanOrEqual(16);
      expect(hbgData.bab_3_rencana_program.action_plan[1].jadwal_pekan).toEqual(['Agu-1', 'Agu-2']);

      const adwData = validateAndRepairProgramResult({}, {
        template: 'adiwiyata',
        identitas: { namaSekolah: 'SDN 1 Bandung', tahunAjaran: '2026/2027', kota: 'Bandung', penyusun: 'Guru Adiwiyata' },
      });
      const adwBuf = await generateProgramDocxBuffer(adwData);
      const adwXml = await (await JSZip.loadAsync(adwBuf)).file('word/document.xml')!.async('string');
      expect(adwXml).toContain('Kebersihan, Fungsi Sanitasi');
      expect(adwXml).toContain('Konservasi Air');
      expect(adwXml).toContain('Konservasi Energi');
      expect(adwXml).toContain('Inovasi PRLH');
      // Non-Purwakarta school should not have TdBA in Lampiran 2 & 3
      expect(adwXml).not.toContain('TATANEN DI BALE ATIKAN');
    });
  });

  describe('Paket A — Literasi Selasa Pagi Purwakarta, Catatan Tambahan Universal, Sasaran Fase & Perbaikan Prompt', () => {
    it('includes Purwakarta Perbup 69/2015 Salasa Mapag Buana for literasi in Purwakarta and filters it outside Purwakarta', () => {
      const pwkLegal = getLegalListForProgram('literasi', 'Purwakarta');
      expect(pwkLegal.some(l => /Salasa Mapag Buana/i.test(l))).toBe(true);

      const nonPwkLegal = getLegalListForProgram('literasi', 'Kota Bekasi');
      expect(nonPwkLegal.some(l => /Purwakarta/i.test(l))).toBe(false);
    });

    it('generates Selasa Pagi 20-30 menit membaca bersama protocol in prompts and DOCX Lampiran 2 without forcing 15 menit', async () => {
      const fokusSelasa = 'Pembiasaan Literasi Selasa Pagi (Membaca Bersama 20–30 Menit Sebelum Jam Pelajaran), Optimalisasi Pojok Baca Ramah Anak di Setiap Ruang Kelas';
      const identitas = {
        namaSekolah: 'SDN 2 Nangerang',
        tahunAjaran: '2026/2027',
        jenjang: 'Sekolah Dasar (SD)',
        faseKelas: 'Fase A, B, dan C (Kelas 1 - 6)',
        penyusun: 'Koordinator Literasi',
        kota: 'Purwakarta',
      };

      const fullPrompt = buildProgramPrompt({ template: 'literasi', identitas, spesifik: { fokus: fokusSelasa } });
      expect(fullPrompt).toContain('Pembiasaan Literasi Selasa Pagi');
      expect(fullPrompt).toContain('20–30 menit');
      expect(fullPrompt).toContain('Salasa Mapag Buana');
      expect(fullPrompt).not.toContain('Aktivitas Inti: 15 Menit Membaca');

      const secPrompt = buildSectionPrompt('bab3', { template: 'literasi', identitas, spesifik: { fokus: fokusSelasa } });
      expect(secPrompt).toContain('Pembiasaan Literasi Selasa Pagi');
      expect(secPrompt).toContain('Salasa Mapag Buana');

      const repaired = validateAndRepairProgramResult({}, {
        template: 'literasi',
        identitas,
        spesifik: { fokus: fokusSelasa },
      });
      const docxBuf = await generateProgramDocxBuffer(repaired);
      const xml = await (await JSZip.loadAsync(docxBuf)).file('word/document.xml')!.async('string');
      expect(xml).toContain('PEMBIASAAN LITERASI SELASA PAGI');
      expect(xml).toContain('20–30 menit sebelum jam pelajaran dimulai');
    });

    it('propagates universal catatanTambahan, faseKelas, and honors paguAnggaran without Rp 1.5-5M conflict', () => {
      const identitas = {
        namaSekolah: 'SDN 1 Wanayasa',
        tahunAjaran: '2026/2027',
        jenjang: 'Sekolah Dasar (SD)',
        faseKelas: 'Fase C (Kelas 5 - 6)',
        penyusun: 'Tim Program',
        kota: 'Purwakarta',
        paguAnggaran: 'Rp 0 (Swadaya & Optimalisasi Aset Sekolah)',
        catatanTambahan: 'Membaca bersama dilaksanakan di halaman sekolah tiap Selasa pukul 07.00-07.30 melibatkan kakak kelas membimbing adik kelas.',
      };

      const fullPrompt = buildProgramPrompt({ template: 'literasi', identitas, spesifik: {} });
      expect(fullPrompt).toContain('Fase C (Kelas 5 - 6)');
      expect(fullPrompt).toContain('INSTRUKSI & CATATAN KHUSUS SEKOLAH');
      expect(fullPrompt).toContain('melibatkan kakak kelas membimbing adik kelas');
      expect(fullPrompt).toContain('Rp 0 (Swadaya & Optimalisasi Aset Sekolah)');
      expect(fullPrompt).not.toContain('Rp 1.500.000 s.d Rp 5.000.000');

      const bab3Prompt = buildSectionPrompt('bab3', { template: 'literasi', identitas, spesifik: {} });
      expect(bab3Prompt).toContain('melibatkan kakak kelas membimbing adik kelas');
      expect(bab3Prompt).not.toContain('Rp 1.500.000 s.d Rp 5.000.000');
      expect(bab3Prompt).not.toContain('"Nama Guru"');

      const repaired = validateAndRepairProgramResult({}, { template: 'literasi', identitas, spesifik: {} });
      expect(repaired.metadata.catatan_tambahan).toContain('kakak kelas membimbing adik kelas');
      expect(repaired.metadata.fase_jenjang).toBe('Fase C (Kelas 5 - 6)');
    });

    it('verifies Paket A frontend contracts in templates.js, program-sekolah.js, and renderers.js', async () => {
      const { readFileSync } = await import('node:fs');
      const tmplSrc = readFileSync('public/static/js/pages/program-sekolah/templates.js', 'utf8');
      expect(tmplSrc).toContain('Pembiasaan Literasi Selasa Pagi (Membaca Bersama 20–30 Menit Sebelum Jam Pelajaran)');
      expect(tmplSrc).toContain('notesPlaceholder');

      const pageSrc = readFileSync('public/static/js/pages/program-sekolah.js', 'utf8');
      expect(pageSrc).toContain('id="inp-catatan-tambahan"');
      expect(pageSrc).toContain('id="inp-fase-kelas"');
      expect(pageSrc).toContain('catatanTambahan: currentProgramData.metadata?.catatan_tambahan');
      expect(pageSrc).toContain('paguAnggaran: currentProgramData.metadata?.pagu_anggaran');
      expect(pageSrc).not.toContain('btnGen.className = \'inline-flex');

      const rendSrc = readFileSync('public/static/js/pages/program-sekolah/renderers.js', 'utf8');
      expect(rendSrc).toContain('Literasi Selasa Pagi 20–30 Menit');
    });
  });

  describe('Paket B — Revision Instruction Modal, Quality Check Strip & Theme-Adaptive UI', () => {
    it('injects revisionInstruction with high priority into buildSectionPrompt when provided', () => {
      const promptWithRev = buildSectionPrompt('bab3', {
        template: 'literasi',
        identitas: { namaSekolah: 'SDN 1 Wanayasa', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Tim' },
        spesifik: {},
        revisionInstruction: 'Tambahkan lomba mendongeng Bulan Bahasa Oktober dan batasi total RAB maksimal Rp 1.500.000',
      });
      expect(promptWithRev).toContain('ARAHAN REVISI KHUSUS PENYUSUN UNTUK BAB INI');
      expect(promptWithRev).toContain('Tambahkan lomba mendongeng Bulan Bahasa Oktober');

      const promptWithoutRev = buildSectionPrompt('bab3', {
        template: 'literasi',
        identitas: { namaSekolah: 'SDN 1 Wanayasa', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Tim' },
        spesifik: {},
      });
      expect(promptWithoutRev).not.toContain('ARAHAN REVISI KHUSUS PENYUSUN UNTUK BAB INI');
    });

    it('evaluates Quality Check Strip readiness accurately (identity, 5 BAB, RAB vs Pagu BOSP, action plan)', async () => {
      const { evaluateProgramQuality, parseRupiahAmount, renderProgramQualityStrip } = await import('../public/static/js/pages/program-sekolah/renderers.js');

      expect(parseRupiahAmount('Rp 2.500.000')).toBe(2500000);
      expect(parseRupiahAmount('Rp 0 / Swadaya')).toBe(0);
      expect(parseRupiahAmount('')).toBeNull();

      // Incomplete identity + RAB exceeding Pagu
      const warnDoc = validateAndRepairProgramResult({
        bab_3_rencana_program: {
          tabel_anggaran: [{ no: 1, uraian: 'Item', volume: '1', satuan: 'Paket', total: 'Rp 3.000.000', sumber: 'BOSP' }],
        },
      }, {
        template: 'literasi',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          paguAnggaran: 'Rp 1.500.000',
          opsiPengesahan: 'lengkap',
        },
      });
      const warnEval = evaluateProgramQuality(warnDoc);
      expect(warnEval.ready).toBe(false);
      expect(warnEval.checks.find((c: any) => c.id === 'identity')?.ok).toBe(false);
      expect(warnEval.checks.find((c: any) => c.id === 'rab')?.ok).toBe(false);
      const warnHtml = renderProgramQualityStrip(warnDoc);
      expect(warnHtml).toContain('Perlu Cek');
      expect(warnHtml).toContain('Revisi BAB III');
      expect(warnHtml).toContain('openProgramIdentityEditor');

      // Complete identity + RAB within Pagu -> 4/4 Siap Cetak
      const okDoc = validateAndRepairProgramResult({
        bab_3_rencana_program: {
          tabel_anggaran: [{ no: 1, uraian: 'Item', volume: '1', satuan: 'Paket', total: 'Rp 1.200.000', sumber: 'BOSP' }],
        },
      }, {
        template: 'literasi',
        identitas: {
          namaSekolah: 'SDN 1 Wanayasa',
          kepalaSekolah: 'Drs. Kepala Sekolah',
          nipKepalaSekolah: '197001011995011001',
          pengawas: 'Pengawas Pembina, M.Pd',
          paguAnggaran: 'Rp 1.500.000',
          opsiPengesahan: 'lengkap',
        },
      });
      const okEval = evaluateProgramQuality(okDoc);
      expect(okEval.ready).toBe(true);
      expect(okEval.passedCount).toBe(4);
      expect(renderProgramQualityStrip(okDoc)).toContain('4/4 Siap Cetak');
    });

    it('enforces Paket B frontend contracts: revision modal (zero native confirm), theme-adaptive teal chrome, zero FA Pro icons', async () => {
      const { readFileSync } = await import('node:fs');
      const pageSrc = readFileSync('public/static/js/pages/program-sekolah.js', 'utf8');
      expect(pageSrc).toContain('openProgramRevisionModal');
      expect(pageSrc).toContain('revisionInstruction');
      expect(pageSrc).toContain('openProgramIdentityEditor');
      expect(pageSrc).not.toMatch(/\bif\s*\(\s*!\s*confirm\s*\(/);
      expect(pageSrc).not.toContain('indigo-');

      const rendSrc = readFileSync('public/static/js/pages/program-sekolah/renderers.js', 'utf8');
      expect(rendSrc).toContain('renderProgramQualityStrip');
      expect(rendSrc).not.toContain('fa-shield-check');

      const cssSrc = readFileSync('src/styles/feature-composition.css', 'utf8');
      expect(cssSrc).toContain('var(--fw-accent');
      expect(cssSrc).toContain('var(--fw-soft');
    });
  });
});

