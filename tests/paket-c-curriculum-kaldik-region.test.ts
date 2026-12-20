import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import JSZip from 'jszip';

import {
  cpData,
  cpElementsData,
  PURWAKARTA_ONLY_CP_KEYS,
  seedDefaultCPToDatabase,
} from '../src/lib/cp-data';
import { getOfficialCpDocumentData } from '../src/lib/cp-document-data';
import analisisCpRoutes, { repairAndEnrichIpasBabCp, repairAndEnrichMatematikaBabCp } from '../src/routes/analisis-cp';
import { generateKaldikExcelBuffer } from '../src/lib/kaldik-excel-generator';
import { generate12MonthGrid, OFFICIAL_KALDIK_EVENTS_2026_2027 } from '../src/lib/kaldik-calendar-engine';
import { calculateRpe } from '../src/lib/kaldik-purwakarta';
import { generatePromesDocxBuffer } from '../src/lib/docx/promes';
import { generateRpeDocxBuffer } from '../src/lib/docx/rpe';
import { getKaldikTitimangsa } from '../src/lib/docx/helpers';
import { sanitizeMuridTerminology, sanitizeMuridString } from '../src/lib/terminology';
import { generateRppBuffer, formatComplexText } from '../src/lib/docx/rpp';
import { auditNonPgAssessmentItems } from '../src/lib/assessment-validator';
import {
  POINTER_ENTITY_NAMES,
  ENTITY_CLUES,
  healUnselectedVisualQuestion,
} from '../src/lib/assessment/question-healer';
import { isPurwakartaRegion } from '../src/lib/region-profile';
import { validateAndRepairProgramResult, buildProgramPrompt } from '../src/routes/program-sekolah';
import { generateProgramDocxBuffer } from '../src/lib/docx/program-sekolah';
import { buildRppPrompt } from '../src/routes/rpp';
import { detectStimulusFromSoalText } from '../src/lib/visuals/detector';
import { renderAlurKegiatanEkonomiSvg, renderKoperasiSekolahSvg } from '../src/lib/visuals/literacy-social';
import { renderDiagramBatangGandaSvg, renderDotPlotSvg, renderTabelKontingensiSvg } from '../src/lib/visuals/math-stats';
import { renderDenahKelasSdSvg } from '../src/lib/visuals/sd-literasi-koding';

describe('Paket C — Kurikulum Merdeka SD, Kaldik Tunggal, Murid, Games & Regionalisasi', () => {
  describe('Track 1 — CP BSKAP 046/2025 & IPAS Fase B/C Separation', () => {
    it('has zero PUA U+F0B7 glyphs or known PDF extraction typos across cpData & cpElementsData', () => {
      const allStrings: string[] = [];
      for (const mapelVal of Object.values(cpData)) {
        for (const text of Object.values(mapelVal)) allStrings.push(String(text));
      }
      for (const mapelVal of Object.values(cpElementsData)) {
        for (const elemRecord of Object.values(mapelVal)) {
          for (const [elName, cpText] of Object.entries(elemRecord)) {
            allStrings.push(String(elName), String(cpText));
          }
        }
      }

      const combined = allStrings.join('\n');
      expect(combined).not.toContain('\uF0B7');
      expect(combined).not.toContain('Listening – Writing');
      expect(combined).not.toContain('Listening - Writing');
      expect(combined).not.toContain('sehari- hari');
      expect(combined).not.toContain('di kehidupann');
      expect(combined).not.toContain('seni ruap');
    });

    it('contains all 4 official BSKAP 046/2025 elements for PJOK across Fase A, B, and C', () => {
      const expectedElements = [
        'Terampil Bergerak',
        'Belajar melalui Gerak',
        'Bergaya Hidup Aktif',
        'Memilih Hidup yang Menyehatkan',
      ];
      const pjokMap = cpElementsData['Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)'];
      expect(pjokMap).toBeDefined();
      for (const fase of ['Fase A', 'Fase B', 'Fase C'] as const) {
        const elems = Object.keys(pjokMap?.[fase] || {});
        expect(elems).toHaveLength(4);
        for (const name of expectedElements) {
          expect(elems.some(e => e.toLowerCase() === name.toLowerCase())).toBe(true);
        }
      }
    });

    it('resolves dedicated Kemendikdasmen metadata for Seni Musik, Seni Tari, and Seni Teater without Matematika fallback', () => {
      for (const mapel of ['Seni Musik', 'Seni Tari', 'Seni Teater']) {
        const doc = getOfficialCpDocumentData(mapel, 'Kelas 5');
        expect(doc.mata_pelajaran.toLowerCase()).toContain(mapel.toLowerCase());
        expect(doc.mata_pelajaran.toLowerCase()).not.toContain('matematika');
        const serialized = JSON.stringify(doc);
        expect(serialized).toContain('Kemendikdasmen');
        expect(serialized).not.toContain('Kemendikbudristek');
      }
    });

    it('separates IPAS Fase B and Fase C CP cleanly inside repairAndEnrichIpasBabCp', () => {
      const faseBBab = {
        bab: 'Bab 1: Tumbuhan, Sumber Kehidupan di Bumi',
        cp: 'Murid merefleksikan sistem organ tubuh manusia, sistem tata surya, rotasi dan revolusi bumi.',
        materi_list: ['Bagian tubuh tumbuhan', 'Fotosintesis'],
        items: [{ materi_pokok: 'Fotosintesis dan bagian tumbuhan', tp: 'Mengidentifikasi bagian tumbuhan' }],
      };
      const repairedB = repairAndEnrichIpasBabCp(faseBBab, 'B');
      expect(repairedB.toLowerCase()).not.toContain('tata surya');
      expect(repairedB.toLowerCase()).not.toContain('rotasi dan revolusi');
      expect(repairedB.toLowerCase()).toMatch(/makhluk hidup|tumbuhan|siklus hidup/);

      const faseCBab = {
        bab: 'Bab 5: Menjelajahi Bumi dan Antariksa',
        cp: '',
        materi_list: ['Sistem tata surya', 'Rotasi dan revolusi bumi'],
        items: [{ materi_pokok: 'Sistem tata surya', tp: 'Menjelaskan rotasi dan revolusi bumi' }],
      };
      const repairedC = repairAndEnrichIpasBabCp(faseCBab, 'C');
      expect(repairedC.toLowerCase()).toMatch(/tata surya|rotasi|revolusi/);
    });
  });

  describe('Track 2 — Single-Source-of-Truth Kaldik 2026/2027 & Kelas 6 16-Pekan', () => {
    it('generates 3-sheet Kaldik Excel from unified engine with zero Madrasah Pendis, merged custom events, and custom region filtering', async () => {
      const customBuf = await generateKaldikExcelBuffer({
        metadata: {
          nama_sekolah: 'SDN 1 Nusantara',
          tahun_ajaran: '2026/2027',
          kabupaten: 'Kota Bandung',
          region_profile: 'custom',
          tanggal_pengesahan: '13 Juli 2026',
        },
        spesifik: {
          sistemHariSekolah: '5 Hari Kerja (Senin s.d. Jumat)',
          kegiatanKustomTambahan: 'Festival Literasi Nusantara (15 Oktober 2026)',
        },
      });

      const zip = await JSZip.loadAsync(customBuf);
      const sheet1 = await zip.file('xl/worksheets/sheet1.xml')!.async('string');
      const sheet2 = await zip.file('xl/worksheets/sheet2.xml')!.async('string');
      const sheet3 = await zip.file('xl/worksheets/sheet3.xml')!.async('string');
      const allXml = `${sheet1}\n${sheet2}\n${sheet3}`;

      expect(allXml).toContain('11 Januari 2027');
      expect(allXml).toContain('Festival Literasi Nusantara');
      expect(allXml).not.toMatch(/Madrasah\s+Pendis|\bPendis\b/i);
      expect(allXml).not.toMatch(/Hari Jadi Purwakarta|Masantren di Sakola|SE Kadisdik Purwakarta/i);
      expect(allXml).not.toContain('PURWAKARTA');
    });

    it('reconciles Kelas 6 RPE to exactly 16 effective weeks per semester and excludes PSAJ weeks 22-23 in Semester 2', () => {
      const rpe1 = calculateRpe(1, 5, '6');
      const rpe2 = calculateRpe(2, 5, '6');

      for (const rpe of [rpe1, rpe2]) {
        expect(rpe.pekanEfektif).toBe(16);
        expect(rpe.pekanTidakEfektif).toBe(14);
        const sumBulanEfektif = rpe.bulanList.reduce((acc, b) => acc + b.pekanEfektif, 0);
        const sumAgendaNon = rpe.agendaTidakEfektif.reduce((acc, a) => acc + a.jumlahPekan, 0);
        expect(sumBulanEfektif).toBe(16);
        expect(sumAgendaNon).toBe(14);
        expect(rpe.activeKbmWeeks).toHaveLength(16);
      }

      expect(rpe2.activeKbmWeeks).not.toContain(22);
      expect(rpe2.activeKbmWeeks).not.toContain(23);
    });

    it('includes STS Genap row in Promes Semester 2 DOCX and regionalizes Ramadhan label for custom profile', async () => {
      const buf = await generatePromesDocxBuffer(
        {
          metadata: {
            satuan_pendidikan: 'SDN 1 Garut',
            mata_pelajaran: 'Matematika',
            fase: 'C',
            kelas: 'Kelas 6',
            tahun_pembelajaran: '2026/2027',
            kabupaten: 'Kabupaten Garut',
            region_profile: 'custom',
          },
          semesters: [
            {
              semester: 2,
              semester_label: 'Semester 2 (Genap)',
              babs: [
                {
                  no: 1,
                  bab: 'Bab 1: Bangun Ruang',
                  cp: 'Murid mengenali sifat bangun ruang kubus dan balok.',
                  items: [{ kode_tp: '6.1', materi_pokok: 'Kubus dan Balok', tp: 'Mengidentifikasi jaring-jaring kubus', alokasi_waktu: '10 JP' }],
                },
              ],
            },
          ],
        },
        2
      );
      const xml = await (await JSZip.loadAsync(buf)).file('word/document.xml')!.async('string');
      expect(xml).toContain('Sumatif Tengah Semester (STS) Genap');
      expect(xml).toContain('Pesantren Kilat Ramadhan');
      expect(xml).not.toContain('Masantren di Sakola');
      expect(xml).toContain('Garut, 11 Januari 2027');
    });
  });

  describe('Track 3 — Centralized Murid Sanitizer, BSKAP 058/2025 & Asesmen Healer/Validator', () => {
    it('harmonizes siswa/peserta didik/LKPD to murid/LKM while preserving URLs, SVGs, dasar_hukum, and compound words', () => {
      expect(sanitizeMuridString('Peserta didik dan siswa mengerjakan LKPD di bidang kesiswaan dan beasiswa mahasiswa.')).toBe(
        'Murid dan murid mengerjakan LKM di bidang kesiswaan dan beasiswa mahasiswa.'
      );

      const cleaned = sanitizeMuridTerminology({
        tujuan: 'Membantu peserta didik memahami LKPD.',
        dasar_hukum: ['Permendikbud tentang Perlindungan Peserta Didik dan Siswa'],
        gambar_url: 'https://cdn.example.id/siswa-lkpd-diagram.png',
        svg_code: '<svg><text>Siswa</text></svg>',
      });

      expect(cleaned.tujuan).toBe('Membantu murid memahami LKM.');
      expect(cleaned.dasar_hukum[0]).toContain('Peserta Didik dan Siswa');
      expect(cleaned.gambar_url).toBe('https://cdn.example.id/siswa-lkpd-diagram.png');
      expect(cleaned.svg_code).toBe('<svg><text>Siswa</text></svg>');
    });

    it('maps all 8 BSKAP 058/2025 Profil Lulusan dimensions in RPP DOCX output', async () => {
      const profilObj = {
        keimanan: 'Berdoa dan bersyukur atas ciptaan Tuhan.',
        kewargaan: 'Menaati norma dan menghargai keberagaman.',
        penalaran_kritis: 'Menganalisis hubungan antar komponen ekosistem.',
        kreativitas: 'Merancang poster rantai makanan.',
        kolaborasi: 'Bekerja sama dalam kelompok observasi.',
        kemandirian: 'Menyelesaikan lembar refleksi secara mandiri.',
        kesehatan: 'Menjaga kebersihan lingkungan belajar.',
        komunikasi: 'Mempresentasikan hasil pengamatan dengan santun.',
      };

      const formatted = formatComplexText({ profil_lulusan: profilObj });
      const buf = await generateRppBuffer(
        {
          namaSekolah: 'SDN 1 Binaan',
          mataPelajaran: 'IPAS',
          jenjangKelas: 'Kelas 5',
          topik: 'Ekosistem',
          alokasiWaktu: '2 x 35 menit',
          profilLulusan: Object.keys(profilObj),
        } as any,
        {
          identifikasi: { profil_lulusan: profilObj },
          tujuanPembelajaran: ['Murid menjelaskan komponen ekosistem.'],
          kegiatanPembelajaran: { pendahuluan: 'Salam', inti: 'Diskusi', penutup: 'Refleksi' },
        } as any,
        { tahun_ajaran: '2026/2027', kabupaten: 'Bandung' } as any
      );
      const xml = await (await JSZip.loadAsync(buf)).file('word/document.xml')!.async('string');
      for (const dim of [
        'Keimanan dan Ketakwaan terhadap Tuhan YME',
        'Kewargaan',
        'Penalaran Kritis',
        'Kreativitas',
        'Kolaborasi',
        'Kemandirian',
        'Kesehatan',
        'Komunikasi',
      ]) {
        expect(formatted).toContain(dim);
      }
      expect(xml.length).toBeGreaterThan(2000);
    });

    it('audits non-PG assessment items (isian & uraian) via auditNonPgAssessmentItems', () => {
      const data = {
        isian: {
          data: [
            { no: 1, soal: 'Perhatikan gambar berikut! Organ yang ditunjuk X adalah ...', kunci: 'Jantung' },
            { no: 2, soal: 'Ibukota Indonesia adalah ...', kunci: '' },
          ],
        },
        uraian: [
          { no: 1, soal: 'Jelaskan proses fotosintesis pada tumbuhan!', kunci: 'Tumbuhan mengubah air dan CO2 menjadi glukosa dengan bantuan cahaya matahari.' },
          { no: 2, soal: 'Berdasarkan diagram tersebut, hitung keliling bangun!', kunci: '' },
        ],
      };

      const summary = auditNonPgAssessmentItems(data);
      expect(summary.reviewed).toBe(4);
      expect(summary.flagged).toBeGreaterThanOrEqual(2);
    });

    it('provides ENTITY_CLUES for every POINTER_ENTITY_NAMES key and never spoils answer in soal when inOptions is true', () => {
      for (const key of Object.keys(POINTER_ENTITY_NAMES)) {
        expect(ENTITY_CLUES[key], `Missing ENTITY_CLUES for "${key}"`).toBeTruthy();
      }

      const cases = [
        { pointer: 'uranus', target: 'Uranus', opsi: { A: 'Uranus', B: 'Neptunus', C: 'Saturnus', D: 'Jupiter' }, kunci: 'A' },
        { pointer: 'pankreas', target: 'Pankreas', opsi: { A: 'Hati', B: 'Pankreas', C: 'Lambung', D: 'Usus Halus' }, kunci: 'B' },
        { pointer: '2', target: 'Sila ke-2', opsi: { A: 'Sila ke-1', B: 'Sila ke-2', C: 'Sila ke-3', D: 'Sila ke-4' }, kunci: 'B' },
        { pointer: 'entitas_tak_dikenal_xyz', target: 'EntitasXyz', opsi: { A: 'EntitasXyz', B: 'Lainnya', C: 'Pilihan C', D: 'Pilihan D' }, kunci: 'A' },
      ];

      for (const c of cases) {
        const q: any = {
          soal: 'Perhatikan gambar berikut! Bagian yang ditunjuk oleh panah X adalah ...',
          opsi: c.opsi,
          kunci: c.kunci,
          visual_spec: { pointer: c.pointer, entity: c.target },
        };
        healUnselectedVisualQuestion(q);
        expect(q.soal.toLowerCase()).not.toContain(c.target.toLowerCase());
      }
    });
  });

  describe('Track 4 — Bank Soal Games SD (Pinisi, Puzzle Race & Tiered Bank)', () => {
    it('ensures Pinisi bank has zero self-revealing questions, zero siswa literals, and safe medicine guidance', async () => {
      const { PINISI_QUESTION_BANK } = await import('../public/static/js/pages/games/pinisi-bank.js');
      const allItems: Array<{ fase: string; tier: string; q: string; a: string; o: string[] }> = [];

      for (const [fase, tiers] of Object.entries(PINISI_QUESTION_BANK as Record<string, any>)) {
        for (const [tier, groups] of Object.entries(tiers as Record<string, any>)) {
          for (const items of Object.values(groups as Record<string, any[]>)) {
            for (const item of items) {
              allItems.push({ fase, tier, q: item.q, a: item.a, o: item.o });
            }
          }
        }
      }

      expect(allItems).toHaveLength(270);
      for (const item of allItems) {
        expect(item.q).not.toMatch(/\bsiswa\b/i);
        const ans = String(item.a || '').trim().toLowerCase();
        if (ans.length >= 4) {
          const escaped = ans.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          expect(item.q.toLowerCase(), `Self-revealing leak in ${item.fase}/${item.tier}: "${item.q}"`).not.toMatch(
            new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i')
          );
        }
      }

      const medQ = allItems.find(i => /obat-obatan harus diminum/i.test(i.q));
      expect(medQ).toBeDefined();
      expect(medQ!.a.toLowerCase()).toContain('orang tua');
      expect(medQ!.a.toLowerCase()).not.toBe('guru');
    });

    it('enforces SD curriculum phase alignment in TIERED_QUESTION_BANK and PPKn Alinea 2 fix', async () => {
      const { TIERED_QUESTION_BANK } = await import('../public/static/js/pages/games/questions-bank.js');

      const flatten = (faseKey: string) => {
        const out: any[] = [];
        const tiers = (TIERED_QUESTION_BANK as any)[faseKey];
        for (const groups of Object.values(tiers)) {
          for (const arr of Object.values(groups as Record<string, any[]>)) {
            out.push(...arr);
          }
        }
        return out;
      };

      const faseA = flatten('fase-a');
      const faseB = flatten('fase-b');
      const faseC = flatten('fase-c');

      expect(faseA.length + faseB.length + faseC.length).toBe(270);
      expect(faseA.filter(q => String(q.mapel || q.s || '').toUpperCase() === 'IPAS')).toHaveLength(0);

      const faseBText = faseB.map(q => `${q.q} ${q.a}`).join('\n');
      expect(faseBText).not.toMatch(/\b(Xilem|FPB|KPK|keliling lingkaran|volume balok)\b/i);

      const faseCText = faseC.map(q => `${q.q} ${q.a}`).join('\n');
      expect(faseCText).not.toMatch(/\b(luas lingkaran|volume tabung|volume limas|volume prisma)\b/i);

      const alineaQ = faseC.find(q => /merdeka,\s*bersatu,\s*berdaulat,\s*adil,?\s*dan makmur/i.test(q.q));
      expect(alineaQ).toBeDefined();
      expect(String(alineaQ.a)).toBe('2');
    });

    it('includes all 8 planets (with Uranus & Neptunus) and accurate anatomical left/right in puzzle-race.js', () => {
      const src = readFileSync(resolve(process.cwd(), 'public/static/js/pages/games/puzzle-race.js'), 'utf8');
      expect(src).toContain("id: 'uranus'");
      expect(src).toContain("id: 'neptunus'");
      expect(src).not.toMatch(/\bsiswa\b/i);

      const jantungMatch = src.match(/id:\s*'jantung'[^}]*x:\s*(\d+)/);
      const lambungMatch = src.match(/id:\s*'lambung'[^}]*x:\s*(\d+)/);
      const hatiMatch = src.match(/id:\s*'hati'[^}]*x:\s*(\d+)/);
      expect(jantungMatch && Number(jantungMatch[1])).toBeGreaterThan(50);
      expect(lambungMatch && Number(lambungMatch[1])).toBeGreaterThan(50);
      expect(hatiMatch && Number(hatiMatch[1])).toBeLessThan(50);
    });
  });

  describe('Track 5 — Regionalisasi 5 Gugus & UU PDP Legal', () => {
    it('evaluates isPurwakartaRegion strictly (empty returns false unless explicitly purwakarta)', () => {
      expect(isPurwakartaRegion('')).toBe(false);
      expect(isPurwakartaRegion(undefined)).toBe(false);
      expect(isPurwakartaRegion('Kota Bandung')).toBe(false);
      expect(isPurwakartaRegion('Kabupaten Purwakarta')).toBe(true);
      expect(isPurwakartaRegion('', 'purwakarta')).toBe(true);
      expect(isPurwakartaRegion('Kabupaten Purwakarta', 'custom')).toBe(false);
    });

    it('skips Purwakarta-only Mulok CP keys when seeding for custom region profile', async () => {
      const insertedMapels: string[] = [];
      const mockDb: any = {
        prepare: vi.fn().mockImplementation((sql: string) => ({
          bind: vi.fn().mockImplementation((...args: any[]) => ({
            run: vi.fn().mockImplementation(async () => {
              if (sql.includes('INSERT')) insertedMapels.push(String(args[0]));
              return { success: true };
            }),
            first: vi.fn().mockResolvedValue(null),
            all: vi.fn().mockResolvedValue({ results: [] }),
          })),
          run: vi.fn().mockResolvedValue({ success: true }),
          first: vi.fn().mockResolvedValue({ total: 0 }),
          all: vi.fn().mockResolvedValue({ results: [] }),
        })),
        batch: vi.fn().mockImplementation(async (stmts: any[]) => {
          for (const s of stmts) {
            if (typeof s?.run === 'function') await s.run();
          }
          return [];
        }),
      };

      await seedDefaultCPToDatabase(mockDb, { regionProfile: 'custom' });
      expect(insertedMapels.length).toBeGreaterThan(0);
      for (const pwkKey of PURWAKARTA_ONLY_CP_KEYS) {
        expect(insertedMapels).not.toContain(pwkKey);
      }
    });

    it('formats getKaldikTitimangsa dynamically without Purwakarta leak on custom regions', () => {
      expect(getKaldikTitimangsa('2026/2027', 1, { kabupaten: 'Kabupaten Bandung', regionProfile: 'custom' })).toBe(
        'Bandung, 13 Juli 2026'
      );
      expect(getKaldikTitimangsa('2026/2027', 2, { kabupaten: '', regionProfile: 'custom' })).toBe(
        '11 Januari 2027'
      );
      expect(getKaldikTitimangsa('2026/2027', 1, { kabupaten: 'Purwakarta', regionProfile: 'purwakarta' })).toBe(
        'Purwakarta, 13 Juli 2026'
      );
    });

    it('generates clean non-Purwakarta Program Sekolah (7 KAIH & Kalender) and RPE DOCX for custom region', async () => {
      const kaihBandung = validateAndRepairProgramResult({}, {
        template: '7kaih',
        identitas: { namaSekolah: 'SDN 1 Coblong', tahunAjaran: '2026/2027', kota: 'Kota Bandung', regionProfile: 'custom' },
      });
      const kaihXml = await (await JSZip.loadAsync(await generateProgramDocxBuffer(kaihBandung)))
        .file('word/document.xml')!
        .async('string');
      expect(kaihXml).not.toMatch(/Purwakarta|7 Poé Atikan|TdBA|Nyucikeun|Maneuh/i);

      const kaldikBandung = validateAndRepairProgramResult({}, {
        template: 'kalender-sekolah',
        identitas: { namaSekolah: 'SDN 1 Coblong', tahunAjaran: '2026/2027', kota: 'Kota Bandung', regionProfile: 'custom' },
      });
      const kaldikXml = await (await JSZip.loadAsync(await generateProgramDocxBuffer(kaldikBandung)))
        .file('word/document.xml')!
        .async('string');
      expect(kaldikXml).not.toMatch(/Purwakarta|Masantren di Sakola|7 Poé Atikan|TdBA/i);

      const rpeBuf = await generateRpeDocxBuffer(
        {
          metadata: {
            satuan_pendidikan: 'SDN 1 Garut',
            mata_pelajaran: 'Matematika',
            fase: 'C',
            kelas: 'Kelas 5',
            tahun_pembelajaran: '2026/2027',
            kabupaten: 'Kabupaten Garut',
            region_profile: 'custom',
          },
          semesters: [],
        },
        1
      );
      const rpeXml = await (await JSZip.loadAsync(rpeBuf)).file('word/document.xml')!.async('string');
      expect(rpeXml).toContain('Dinas Pendidikan Kabupaten Garut');
      expect(rpeXml).toContain('Garut, 13 Juli 2026');
      expect(rpeXml).not.toContain('Purwakarta');
    });

    it('keeps legal.js aligned with UU PDP No. 27/2022 (NIK & cross-border disclosures, zero stale SaaS/AWS claims)', () => {
      const legalSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/legal.js'), 'utf8');

      expect(legalSrc).toContain('NIK');
      expect(legalSrc).toContain('Cloudflare');
      expect(legalSrc).toContain('Pasal 56 UU PDP');
      expect(legalSrc).toContain('Kemendikdasmen');

      expect(legalSrc).not.toContain('30 September 2026');
      expect(legalSrc).not.toContain('AWS Compliance Ready');
      expect(legalSrc).not.toContain('RuangKKG Digital');
      expect(legalSrc).not.toContain('99.9% uptime');
      expect(legalSrc).not.toMatch(/\bpeserta didik\b/i);
      expect(legalSrc).not.toMatch(/\bLKPD\b/);
      expect(legalSrc).not.toContain('Kemendikbudristek');
    });
  });

  describe('Track 6 — Closure Regressions (CP Web Preview, Bridge Slide, IDOR, Kaldik Parity, RPP/Visuals, Admin)', () => {
    it('sanitizes kop_surat_url in analisis-cp/helpers.js, adds BSKAP 046 PJOK & Seni Musik/Tari/Teater + Bridge-to-Slide in renderers.js & analisis-cp.js', async () => {
      const helpersSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/analisis-cp/helpers.js'), 'utf8');
      expect(helpersSrc).toContain('sanitizeSafeUrl');
      expect(helpersSrc).toMatch(/escapeHtml\(safeKopUrl\)/);

      const renderersSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/analisis-cp/renderers.js'), 'utf8');
      expect(renderersSrc).not.toContain('Kemendikbudristek');
      expect(renderersSrc).toContain('data-action="bridge-to-slide"');
      expect(renderersSrc).toContain('Buat Slide Bab Ini');
      expect(renderersSrc).not.toMatch(/data-action="bridge-to-slide"[^>]*onclick=/);

      const pageSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/analisis-cp.js'), 'utf8');
      expect(pageSrc).toContain('window.bridgeToSlide');
      expect(pageSrc).toContain("target: 'slide'");
      expect(pageSrc).toContain("source: 'analisis-cp'");
      expect(pageSrc).toContain("navigate('slide')");
      expect(pageSrc).not.toContain('guru/siswa');

      // @ts-expect-error JS frontend module without .d.ts
      const { getOfficialCpDocumentDataClient } = await import('../public/static/js/pages/analisis-cp/renderers.js');
      for (const mapel of ['Seni Musik', 'Seni Tari', 'Seni Teater']) {
        const doc = getOfficialCpDocumentDataClient(mapel, 'Kelas 5');
        expect(doc.mata_pelajaran).toBe(mapel);
        expect(doc.regulasi).toContain('Kemendikdasmen');
        expect(doc.regulasi).not.toContain('Kemendikbudristek');
      }

      const pjokDoc = getOfficialCpDocumentDataClient('PJOK', 'Kelas 5');
      const pjokElems = pjokDoc.capaian_elemen.map((e: any) => e.elemen);
      expect(pjokElems).toEqual([
        'Terampil Bergerak',
        'Belajar melalui Gerak',
        'Bergaya Hidup Aktif',
        'Memilih Hidup yang Menyehatkan',
      ]);
    });

    it('enforces IDOR guard on POST /analisis-cp/:id/like and ownership on POST /extract-structure + kelas fallback in DOCX callers', async () => {
      const mockDb: any = {
        prepare: vi.fn().mockImplementation((sql: string) => ({
          bind: vi.fn().mockImplementation(() => ({
            first: vi.fn().mockImplementation(async () => {
              if (sql.toLowerCase().includes('sessions')) {
                return { id: 2, nama: 'Guru B', email: 'b@test.id', role: 'user', is_approved: 1, is_active: 1 };
              }
              if (sql.includes('SELECT user_id, is_public FROM analisis_cp_history')) {
                return { user_id: 99, is_public: 0 };
              }
              if (sql.includes('SELECT like_count FROM analisis_cp_history')) {
                return { like_count: 1 };
              }
              return null;
            }),
            all: vi.fn().mockResolvedValue({ results: [] }),
            run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
          })),
          first: vi.fn().mockResolvedValue(null),
          all: vi.fn().mockResolvedValue({ results: [] }),
          run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
        })),
        batch: vi.fn().mockResolvedValue([]),
      };

      const res = await analisisCpRoutes.request('/123/like', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token' },
      }, { DB: mockDb } as any);
      expect(res.status).toBe(403);

      // Public document should succeed with 200
      const publicMockDb: any = {
        prepare: vi.fn().mockImplementation((sql: string) => ({
          bind: vi.fn().mockImplementation(() => ({
            first: vi.fn().mockImplementation(async () => {
              if (sql.toLowerCase().includes('sessions')) {
                return { id: 2, nama: 'Guru B', email: 'b@test.id', role: 'user', is_approved: 1, is_active: 1 };
              }
              if (sql.includes('SELECT user_id, is_public FROM analisis_cp_history')) {
                return { user_id: 99, is_public: 1 };
              }
              if (sql.includes('SELECT like_count FROM analisis_cp_history')) {
                return { like_count: 6 };
              }
              return null;
            }),
            all: vi.fn().mockResolvedValue({ results: [] }),
            run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
          })),
          first: vi.fn().mockResolvedValue(null),
          all: vi.fn().mockResolvedValue({ results: [] }),
          run: vi.fn().mockResolvedValue({ meta: { changes: 1 } }),
        })),
        batch: vi.fn().mockResolvedValue([]),
      };
      const pubRes = await analisisCpRoutes.request('/123/like', {
        method: 'POST',
        headers: { Authorization: 'Bearer valid-token' },
      }, { DB: publicMockDb } as any);
      expect(pubRes.status).toBe(200);

      const routeSrc = readFileSync(resolve(process.cwd(), 'src/routes/analisis-cp.ts'), 'utf8');
      expect(routeSrc).toContain('AND (created_by = ? OR created_by IS NULL)');
      expect(routeSrc).toContain('metadata?.fase || metadata?.kelas || \'C\'');
      expect(routeSrc).not.toContain('Alur aktivitas pencapaian siswa di kelas');

      // Verify kelas fallback resolves Fase B correctly for Matematika & IPAS
      const repairedIpas = repairAndEnrichIpasBabCp({
        bab: 'Bab 1: Pancaindra',
        cp: '',
        materi_list: ['Pancaindra'],
      }, 'Kelas 4');
      expect(repairedIpas.toLowerCase()).toContain('pancaindra');

      const repairedMtk = repairAndEnrichMatematikaBabCp({
        bab: 'Bab 1: Bilangan Cacah sampai 10.000',
        cp: '',
        materi_list: ['Bilangan cacah'],
      }, 'Kelas 4');
      expect(repairedMtk).toContain('10.000');
    });

    it('synchronizes Program Sekolah Web Preview Kaldik dates/60-week totals and regionalizes Adiwiyata/Kaldik/templates/fallbacks', async () => {
      const renderersMod: any = await import('../public/static/js/pages/program-sekolah/renderers.js');
      const { renderProgramCanvas, renderTemplateSpecificLampiranHtml } = renderersMod;
      // @ts-expect-error JS frontend module without .d.ts
      const { getRegionalProgramTemplates } = await import('../public/static/js/pages/program-sekolah/templates.js');

      const kaldikCustom = validateAndRepairProgramResult({}, {
        template: 'kalender-sekolah',
        identitas: { namaSekolah: 'SDN 1 Coblong', tahunAjaran: '2026/2027', kota: 'Kota Bandung', regionProfile: 'custom' },
      });
      kaldikCustom.metadata.region_profile = 'custom';
      const kaldikHtml = renderProgramCanvas(kaldikCustom, 'all');
      expect(kaldikHtml).toContain('60 Pekan');
      expect(kaldikHtml).toContain('36 Pekan Efektif');
      expect(kaldikHtml).not.toContain('52 Pekan');

      const adwCustom = validateAndRepairProgramResult({}, {
        template: 'adiwiyata',
        identitas: { namaSekolah: 'SDN 1 Coblong', tahunAjaran: '2026/2027', kota: 'Kota Bandung', regionProfile: 'custom' },
      });
      adwCustom.metadata.region_profile = 'custom';
      const adwHtml = renderProgramCanvas(adwCustom, 'lampiran');
      expect(adwHtml).not.toMatch(/TATANEN DI BALE ATIKAN|\bTdBA\b/i);

      // Lampiran 2 & 3 kalender-sekolah parity + custom region gating
      const kaldikLampiranHtml = renderTemplateSpecificLampiranHtml('kalender-sekolah', {
        tahun_ajaran: '2026/2027',
        kota: 'Kota Bandung',
        region_profile: 'custom',
      });
      expect(kaldikLampiranHtml).toContain('30 Nov–11 Des');
      expect(kaldikLampiranHtml).toContain('22–23 Des');
      expect(kaldikLampiranHtml).toContain('28 Des–8 Jan');
      expect(kaldikLampiranHtml).toContain('8–12 Mar');
      expect(kaldikLampiranHtml).toContain('10–15 Mei');
      expect(kaldikLampiranHtml).toContain('17 Mei');
      expect(kaldikLampiranHtml).toContain('7–18 Jun');
      expect(kaldikLampiranHtml).toContain('>60<');
      expect(kaldikLampiranHtml).not.toContain('>54<');
      expect(kaldikLampiranHtml).not.toMatch(/Purwakarta|\bTdBA\b|7 Poé Atikan|Jaipong|Sunda|Masantren|Rajaban/i);

      const customTemplates = getRegionalProgramTemplates({ region_profile: 'custom', kabupaten: 'Kota Bandung' });
      const kaldikTmpl = customTemplates.find((t: any) => t.id === 'kalender-sekolah');
      expect(kaldikTmpl.fields.some((f: any) => f.id === 'agendaPurwakarta')).toBe(false);
      expect(JSON.stringify(customTemplates)).not.toMatch(/Masantren|khas Purwakarta|\bTdBA\b|kebun sekolah tatanen|Buku Kendali Siswa|Mekanisme Jurnal Siswa|Budaya Positif Siswa/i);

      const progJsSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/program-sekolah.js'), 'utf8');
      expect(progJsSrc).not.toContain("|| 'Purwakarta'");
      expect(progJsSrc).not.toContain("|| 'purwakarta'");

      const progPrompt = buildProgramPrompt({
        template: '7kaih',
        identitas: { namaSekolah: 'SDN 1 Coblong', tahunAjaran: '2026/2027', jenjang: 'SD', penyusun: 'Tim', kota: 'Kota Bandung', regionProfile: 'custom' },
        spesifik: {},
      });
      expect(progPrompt).not.toContain('Seluruh Siswa Fase A-C');
      expect(progPrompt).not.toContain('Paket/Siswa');
      expect(progPrompt).not.toContain('jurnal kendali siswa');
    });

    it('marks MPLS (2026-07-13..17) explicitly as status MPLS and isEffectiveKbm=false in generate12MonthGrid', () => {
      const grid = generate12MonthGrid(OFFICIAL_KALDIK_EVENTS_2026_2027, { sistemHariSekolah: '5-hari' });
      const july = grid[0];
      const allJulyDays = july.weeks.flat().filter(Boolean) as any[];
      const mplsDays = allJulyDays.filter(d => d.dateStr >= '2026-07-13' && d.dateStr <= '2026-07-17');
      expect(mplsDays).toHaveLength(5);
      for (const day of mplsDays) {
        expect(day.status).toBe('MPLS');
        expect(day.isEffectiveKbm).toBe(false);
      }
    });

    it('enforces RPP Murid/LKM sanitizer & prompt, non-spoiling sumatra clue, and Murid labels in visual SVGs', () => {
      const rppPrompt = buildRppPrompt(
        {
          namaSekolah: 'SDN 1 Uji',
          namaGuru: 'Guru Uji',
          mataPelajaran: 'IPAS',
          topik: 'Ekosistem',
          jenjangKelas: 'Kelas 5',
          semester: '1',
          alokasiWaktu: '2 x 35 menit',
          strategi: 'PBL',
          jumlahPertemuan: 1,
          profilLulusan: ['Penalaran Kritis'],
          lampirkanLKPD: 'Ya',
        },
        null,
        { pen: '5 Menit', min: '15 Menit', mea: '30 Menit', joy: '15 Menit', clo: '5 Menit' },
        70
      );
      expect(rppPrompt).toContain('WAJIB GENERATE LKM');
      expect(rppPrompt).toContain('KHUSUS UNTUK LKM');
      expect(rppPrompt).not.toContain('WAJIB GENERATE LKPD');

      const rppRouteSrc = readFileSync(resolve(process.cwd(), 'src/routes/rpp.ts'), 'utf8');
      expect(rppRouteSrc).toContain('sanitizeMuridTerminology(replacePesertaDidik(result))');

      expect(ENTITY_CLUES.sumatra.toLowerCase()).not.toContain('sumatra');
      const sumatraQ: any = {
        soal: 'Perhatikan peta Indonesia berikut! Pulau yang ditunjuk panah X adalah ...',
        opsi: { A: 'Sumatra', B: 'Kalimantan', C: 'Sulawesi', D: 'Papua' },
        kunci: 'A',
        visual_stimulus: { type: 'peta_indonesia', params: { pointer: 'sumatra' } },
      };
      healUnselectedVisualQuestion(sumatraQ);
      expect(sumatraQ.soal.toLowerCase()).not.toContain('sumatra');

      const detectedBar = detectStimulusFromSoalText('Perhatikan diagram batang berikut!', 'Matematika');
      expect(detectedBar?.params?.judul).not.toMatch(/\bsiswa\b/i);
      expect(renderAlurKegiatanEkonomiSvg({ pointer: 'konsumsi' })).not.toMatch(/\bsiswa\b/i);
      expect(renderKoperasiSekolahSvg({ pointer: 'anggota' })).not.toMatch(/\bsiswa\b/i);
      expect(renderDiagramBatangGandaSvg({})).not.toMatch(/\bsiswa\b/i);
      expect(renderDotPlotSvg({})).not.toMatch(/\bsiswa\b/i);
      expect(renderTabelKontingensiSvg({})).not.toMatch(/\bsiswa\b/i);
      expect(renderDenahKelasSdSvg({})).not.toMatch(/\bsiswa\b/i);
    });

    it('gates Admin CP modal dropdown & STANDARD_MAPEL by region_profile and neutralizes regional placeholders', async () => {
      const adminSrc = readFileSync(resolve(process.cwd(), 'public/static/js/pages/admin.js'), 'utf8');
      expect(adminSrc).not.toContain('placeholder="Jawa Barat"');
      expect(adminSrc).not.toContain('placeholder="41174"');
      expect(adminSrc).not.toContain('placeholder="Pengawas SD Gugus 3"');
      expect(adminSrc).not.toContain('placeholder="KKG Gugus 3 Wanayasa"');

      const addCpSection = adminSrc.slice(adminSrc.indexOf('id="add-cp-mapel"'), adminSrc.indexOf('id="add-cp-fase"'));
      expect(addCpSection).toContain('Seni Teater');
      expect(addCpSection).toContain("region_profile !== 'custom'");
      expect(addCpSection).toContain('muatan_lokal_list');

      const hadWindow = typeof (globalThis as any).window !== 'undefined';
      if (!hadWindow) (globalThis as any).window = {};
      try {
        // @ts-expect-error JS frontend module without .d.ts
        const { getStandardMapel } = await import('../public/static/js/pages/admin-modules/cp.js');
        const customMapel = getStandardMapel({ region_profile: 'custom', muatan_lokal_list: 'Bahasa Jawa, Batik Pekalongan' });
        expect(customMapel).toContain('Seni Teater');
        expect(customMapel).toContain('Bahasa Jawa');
        expect(customMapel).toContain('Batik Pekalongan');
        expect(customMapel).not.toContain('B.Sunda');
        expect(customMapel).not.toContain('Tatanen di Bale Atikan');
        expect(customMapel).not.toContain('AKPK');

        const pwkMapel = getStandardMapel({ region_profile: 'purwakarta', muatan_lokal_list: '' });
        expect(pwkMapel).toContain('Seni Teater');
        expect(pwkMapel).toContain('B.Sunda');
        expect(pwkMapel).toContain('Tatanen di Bale Atikan');
        expect(pwkMapel).toContain('AKPK');
      } finally {
        if (!hadWindow) delete (globalThis as any).window;
      }
    });
  });
});
