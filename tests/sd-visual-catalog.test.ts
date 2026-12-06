import { describe, it, expect } from 'vitest';
import {
  getVisualCatalog,
  generateVisualStimulus,
  detectStimulusFromSoalText,
  kelasToVisualFase,
  selectTopKVisualTemplatesForPrompt,
  formatTopKVisualPromptBlock
} from '../src/lib/visual-engine';
import { getSubjectImagePromptGuideline, resolveQuestionVisualStimulus } from '../src/routes/kisi';
import { sanitizeAssessmentSvg } from '../src/lib/assessment-package-svg';

const NEW_SD_IDS = [
  // Fase A (10)
  'ten_frame', 'number_bond', 'banding_benda', 'operasi_bersusun', 'kelompok_perkalian',
  'pola_berulang_sd', 'ukur_tidak_baku', 'timbangan_tidak_baku', 'kalender_bulan', 'selisih_waktu_jam',
  // Math Fase B-C & ANBK (12)
  'kubus_satuan', 'proyeksi_kubus_sd', 'luas_petak_satuan', 'pembagian_porogapit', 'perkalian_bersusun',
  'skala_peluang_sd', 'pita_rasio', 'segitiga_jkw_vdw', 'denah_rute_sd', 'daftar_harga_kantin',
  'jenis_sudut_sd', 'operasi_pecahan_visual', 'perbandingan_pecahan',
  // IPAS SD (10)
  'bagian_tumbuhan_sd', 'fotosintesis_sd', 'tulang_daun_akar', 'herbivora_karnivora_omnivora',
  'daur_hidup_tanpa_metamorfosis', 'pilah_sampah_sd', 'prakiraan_cuaca_sd', 'bagan_sda_sd',
  'rotasi_bumi_sd', 'sifat_benda_wujud',
  // Literasi, PPKn, Keselamatan Sekolah, English & Koding Unplugged SD (8)
  'denah_kelas_sd', 'rambu_sekolah_sd', 'struktur_kelas_desa', 'poster_pengumuman_sd',
  'koding_panah_sd', 'dekomposisi_koding_sd', 'jadwal_piket_sd', 'denah_rumah_english'
];

const REMOVED_SMP_SMA_IDS = [
  'jangka_sorong', 'teorema_pythagoras', 'vili_usus', 'lambung_detail', 'alveolus',
  'trias_politika', 'papan_galton_peluang', 'diagram_box_plot', 'diagram_sankey_energi',
  'piramida_penduduk', 'rambu_bahaya_lab', 'sel_hewan_tumbuhan', 'pemuaian_bimetal',
  'gelombang_bunyi', 'siklus_batuan', 'segitiga_pascal', 'diagram_batang_daun',
  'diagram_venn', 'dot_plot', 'tabel_kontingensi', 'garis_sejajar_transversal',
  'sudut_berpelurus_berpenyiku', 'sudut_luar_segitiga', 'skala_termometer_komparasi',
  'bagian_batang_dikotil_monokotil', 'bagian_daun_anatomi', 'alat_ekskresi_ginjal'
];

describe('100% Kurikulum Merdeka SD Visual Catalog (Stage 1)', () => {
  const catalog = getVisualCatalog();

  it('contains exactly 200 unique SD templates with fase and mapel metadata', () => {
    expect(catalog.length).toBe(200);
    const ids = new Set(catalog.map((c) => c.id));
    expect(ids.size).toBe(200);

    for (const item of catalog) {
      expect(Array.isArray(item.fase) && item.fase.length > 0, `${item.id} missing fase`).toBe(true);
      expect(Array.isArray(item.mapel) && item.mapel.length > 0, `${item.id} missing mapel`).toBe(true);
      for (const f of item.fase || []) {
        expect(['A', 'B', 'C']).toContain(f);
      }
    }

    const faseACount = catalog.filter((c) => c.fase?.includes('A')).length;
    expect(faseACount).toBeGreaterThanOrEqual(25);
  });

  it('excludes SMP/SMA templates from the active SD catalog', () => {
    const ids = new Set(catalog.map((c) => c.id));
    for (const smpId of REMOVED_SMP_SMA_IDS) {
      expect(ids.has(smpId), `SMP/SMA template "${smpId}" should not be in SD catalog`).toBe(false);
    }
  });

  it('includes and renders all 40 new SD-exclusive templates cleanly with sanitizer acceptance', () => {
    expect(NEW_SD_IDS.length).toBe(41);
    const catalogMap = new Map(catalog.map((c) => [c.id, c]));

    for (const id of NEW_SD_IDS) {
      const item = catalogMap.get(id);
      expect(item, `New SD template "${id}" must exist in catalog`).toBeDefined();
      const res = generateVisualStimulus({ type: id, params: item!.sampleParams, caption: item!.name });
      expect(res, `Failed rendering "${id}"`).not.toBeNull();
      expect(res!.svg).toContain('<svg');
      expect(res!.svg).toContain('</svg>');
      expect(res!.svg).not.toContain('NaN');
      expect(sanitizeAssessmentSvg(res!.svg)).toContain('<svg');
    }
  });

  it('detects representative new SD question stems accurately', () => {
    const cases: Array<[string, string, string]> = [
      ['Hitunglah jumlah titik pada bingkai sepuluh (ten frame) berikut ini!', 'Matematika', 'ten_frame'],
      ['Lengkapi diagram ikatan bilangan (number bond) berikut!', 'Matematika', 'number_bond'],
      ['Hitung volume susunan kubus satuan berikut ini!', 'Matematika', 'kubus_satuan'],
      ['Hitunglah hasil pembagian bersusun porogapit 84 : 4 berikut!', 'Matematika', 'pembagian_porogapit'],
      ['Tentukan skala peluang pengambilan kelereng tidak mungkin, sangat mungkin, atau pasti!', 'Matematika', 'skala_peluang_sd'],
      ['Perhatikan diagram pita rasio perbandingan kelereng merah dan biru!', 'Matematika', 'pita_rasio'],
      ['Perhatikan gambar proses fotosintesis tumbuhan hijau berikut!', 'IPAS', 'fotosintesis_sd'],
      ['Perhatikan gambar jenis tulang daun menyirip dan menjari berikut!', 'IPAS', 'tulang_daun_akar'],
      ['Lengkapi pemilahan sampah organik, anorganik, dan B3 pada tiga warna tempat sampah!', 'IPAS', 'pilah_sampah_sd'],
      ['Susun arah panah pada koding unplugged peta panah algoritma berikut!', 'Koding dan KA', 'koding_panah_sd'],
      ['Perhatikan denah tempat duduk kelas berikut untuk mengetahui posisi siswa!', 'Bahasa Indonesia', 'denah_kelas_sd'],
      ['Look at the rooms in a house floor plan with living room, kitchen, and bedroom!', 'Bahasa Inggris', 'denah_rumah_english']
    ];

    for (const [stem, mapel, expected] of cases) {
      const det = detectStimulusFromSoalText(stem, mapel);
      expect(det?.type, `Stem "${stem}" should detect "${expected}"`).toBe(expected);
    }
  });

  it('has zero pairwise text overlap across all 40 new SD SVG templates', () => {
    const catalogMap = new Map(catalog.map((c) => [c.id, c]));

    for (const id of NEW_SD_IDS) {
      const item = catalogMap.get(id)!;
      const res = generateVisualStimulus({ type: id, params: item.sampleParams, caption: item.name });
      expect(res).not.toBeNull();
      const svg = res!.svg;

      const textRegex = /<text([^>]*)>([\s\S]*?)<\/text>/gi;
      const boxes: Array<{ text: string; minX: number; maxX: number; minY: number; maxY: number }> = [];
      let m: RegExpExecArray | null;
      while ((m = textRegex.exec(svg)) !== null) {
        const attrs = m[1] || '';
        const text = (m[2] || '').replace(/<[^>]+>/g, '').trim();
        if (!text) continue;
        const xm = attrs.match(/x=["']([0-9.-]+)["']/);
        const ym = attrs.match(/y=["']([0-9.-]+)["']/);
        const am = attrs.match(/text-anchor=["']([^"']+)["']/);
        const fm = attrs.match(/font-size=["']([0-9.]+)["']/);
        const x = xm ? parseFloat(xm[1]) : 0;
        const y = ym ? parseFloat(ym[1]) : 0;
        const anchor = am ? am[1] : 'start';
        const fs = fm ? parseFloat(fm[1]) : 10;
        const w = text.length * fs * 0.48;
        const minX = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
        const maxX = anchor === 'middle' ? x + w / 2 : anchor === 'end' ? x : x + w;
        boxes.push({ text, minX, maxX, minY: y - fs * 0.7, maxY: y + fs * 0.15 });
      }

      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const ox = (a.minX + 1) < (b.maxX - 1) && (a.maxX - 1) > (b.minX + 1);
          const oy = (a.minY + 1) < (b.maxY - 1) && (a.maxY - 1) > (b.minY + 1);
          expect(ox && oy, `Overlap in ${id}: "${a.text}" vs "${b.text}"`).toBe(false);
        }
      }
    }
  });

  it('routes Top-K SD visual templates accurately by mapel, kelas/fase, and topik', () => {
    expect(kelasToVisualFase('Kelas 1')).toBe('A');
    expect(kelasToVisualFase('Kelas 4')).toBe('B');
    expect(kelasToVisualFase('Kelas 6')).toBe('C');

    // Matematika Kelas 1 Fase A topik penjumlahan/bilangan -> should prioritize Fase A templates
    const mathA = selectTopKVisualTemplatesForPrompt('Matematika', 'Kelas 1', 'Bingkai sepuluh dan ikatan bilangan penjumlahan bersusun', 10);
    const mathAIds = mathA.map((x) => x.id);
    expect(mathAIds).toContain('ten_frame');
    expect(mathAIds).toContain('number_bond');
    expect(mathAIds).toContain('operasi_bersusun');
    // Matematika routing must stay pure Matematika
    for (const item of mathA) {
      expect(item.mapel?.some((m) => m.toLowerCase().includes('matematika'))).toBe(true);
    }

    // Matematika Kelas 6 Fase C topik rasio & peluang -> should surface pita_rasio, skala_peluang_sd, kubus_satuan
    const mathC = selectTopKVisualTemplatesForPrompt('Matematika', 'Kelas 6', 'Rasio perbandingan dan skala peluang kubus satuan', 12);
    const mathCIds = mathC.map((x) => x.id);
    expect(mathCIds).toContain('pita_rasio');
    expect(mathCIds).toContain('skala_peluang_sd');
    expect(mathCIds).toContain('kubus_satuan');

    // IPAS Kelas 4 Fase B topik fotosintesis & tulang daun
    const ipasB = selectTopKVisualTemplatesForPrompt('IPAS', 'Kelas 4', 'Fotosintesis tumbuhan dan bentuk tulang daun', 10);
    const ipasBIds = ipasB.map((x) => x.id);
    expect(ipasBIds).toContain('fotosintesis_sd');
    expect(ipasBIds).toContain('tulang_daun_akar');

    // Koding & KA Kelas 2 Fase A topik panah unplugged
    const kodingA = selectTopKVisualTemplatesForPrompt('Koding dan Kecerdasan Artifisial', 'Kelas 2', 'Koding unplugged peta panah algoritma', 8);
    expect(kodingA.map((x) => x.id)).toContain('koding_panah_sd');

    // Prompt block & guideline integration
    const promptBlock = formatTopKVisualPromptBlock('IPAS', 'Kelas 4', 'Fotosintesis tumbuhan', 8);
    expect(promptBlock).toContain('FASE B');
    expect(promptBlock).toContain('fotosintesis_sd');

    const guideline = getSubjectImagePromptGuideline('Matematika', 'Kelas 6', 'Rasio dan skala peluang');
    expect(guideline).toContain('REKOMENDASI TOP-');
    expect(guideline).toContain('pita_rasio');
  });

  it('upgrades and diversifies fraction SVGs instead of repeating identical 3/4 circles', async () => {
    const usedSigs = new Set<string>();

    // Exact Case 1 from user screenshot: comparison of 3/4 and 5/8 where AI lazily picked pecahan_lingkaran
    const q1: any = {
      no: 1,
      soal: 'Manakah pernyataan yang benar tentang perbandingan pecahan 3/4 dan 5/8?',
      visual_stimulus: { type: 'pecahan_lingkaran', params: { pembagi: 4, diarsir: 3 } }
    };
    await resolveQuestionVisualStimulus(q1, 'Matematika', 'Pecahan', null, usedSigs);
    expect(q1.visual_stimulus?.type).toBe('perbandingan_pecahan');
    expect(q1.visual_stimulus?.params?.pembilang1).toBe(3);
    expect(q1.visual_stimulus?.params?.penyebut1).toBe(4);
    expect(q1.visual_stimulus?.params?.pembilang2).toBe(5);
    expect(q1.visual_stimulus?.params?.penyebut2).toBe(8);
    expect(q1.gambar?.svg).toContain('Perbandingan Dua Pecahan');

    // Case 2: single circle fraction question uses pecahan_lingkaran
    const q2: any = {
      no: 5,
      soal: 'Perhatikan gambar lingkaran berikut. Berapakah nilai pecahan bagian yang diarsir (3/4)?',
      visual_stimulus: { type: 'pecahan_lingkaran', params: { pembagi: 4, diarsir: 3 } }
    };
    await resolveQuestionVisualStimulus(q2, 'Matematika', 'Pecahan', null, usedSigs);
    expect(q2.visual_stimulus?.type).toBe('pecahan_lingkaran');

    // Exact Case 3 from user screenshot: Soal 10 mentions adding 2 more parts after circle was already used
    const q3: any = {
      no: 10,
      soal: 'Sebuah lingkaran dibagi menjadi 4 bagian sama besar. Tiga bagian diarsir. Jika ditambahkan lagi 2 bagian yang sama besar, maka total bagian yang diarsir adalah ....',
      visual_stimulus: { type: 'pecahan_lingkaran', params: { pembagi: 4, diarsir: 3 } }
    };
    await resolveQuestionVisualStimulus(q3, 'Matematika', 'Pecahan', null, usedSigs);
    expect(q3.visual_stimulus?.type).toBe('operasi_pecahan_visual');

    // Case 4: another generic single-fraction question auto-diversifies to pecahan_persegi (grid)
    const q4: any = {
      no: 12,
      soal: 'Nyatakan nilai pecahan 5/8 berdasarkan gambar arsiran berikut!',
      visual_stimulus: { type: 'pecahan_lingkaran', params: { pembagi: 8, diarsir: 5 } }
    };
    await resolveQuestionVisualStimulus(q4, 'Matematika', 'Pecahan', null, usedSigs);
    expect(q4.visual_stimulus?.type).toBe('pecahan_persegi');
    expect(q4.gambar?.svg).toContain('diagonalHatch');
  });
});
