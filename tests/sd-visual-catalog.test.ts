import { describe, it, expect } from 'vitest';
import {
  getVisualCatalog,
  generateVisualStimulus,
  detectStimulusFromSoalText,
  kelasToVisualFase,
  selectTopKVisualTemplatesForPrompt,
  formatTopKVisualPromptBlock
} from '../src/lib/visual-engine';
import { getSubjectImagePromptGuideline, resolveQuestionVisualStimulus, shouldEnableVisualStimulusForTopic } from '../src/routes/kisi';
import { sanitizeAssessmentSvg } from '../src/lib/assessment-package-svg';
import { validatedAssessmentVisualSpec } from '../src/lib/assessment-visual-spec';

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

    // Case 4: auto-detected single-fraction fallback diversifies to pecahan_persegi (grid) when circle was already used
    const q4: any = {
      no: 12,
      soal: 'Nyatakan nilai pecahan 5/8 berdasarkan gambar arsiran berikut!'
    };
    await resolveQuestionVisualStimulus(q4, 'Matematika', 'Pecahan', null, usedSigs);
    expect(q4.visual_stimulus?.type).toBe('pecahan_persegi');
    expect(q4.gambar?.svg).toContain('diagonalHatch');
  });

  it('surfaces previously under-selected SD templates via synonym expansion and keeps prompts slim without SMP leaks', () => {
    const ekosistem = selectTopKVisualTemplatesForPrompt('IPAS', 'Kelas 5', 'Harmoni dalam Ekosistem dan Rantai Makanan', 16).map(x => x.id);
    expect(ekosistem).toContain('simbiosis');

    const pancaindra = selectTopKVisualTemplatesForPrompt('IPAS', 'Kelas 4', 'Cahaya dan Pancaindra', 16).map(x => x.id);
    expect(pancaindra).toContain('indra_pengecap_lidah');
    expect(pancaindra).toContain('indra_pembau_hidung');

    const kalor = selectTopKVisualTemplatesForPrompt('IPAS', 'Kelas 5', 'Perpindahan Kalor dan Panas', 16).map(x => x.id);
    expect(kalor).toContain('perpindahan_panas_konduksi_konveksi_radiasi');
    expect(kalor).toContain('termos_air_panas');

    const tataSurya = selectTopKVisualTemplatesForPrompt('IPAS', 'Kelas 6', 'Tata Surya Rotasi Revolusi dan Gerhana', 16).map(x => x.id);
    expect(tataSurya).toContain('fase_bulan');
    expect(tataSurya).toContain('lapisan_bumi');

    const bangunDatar = selectTopKVisualTemplatesForPrompt('Matematika', 'Kelas 4', 'Luas dan Keliling Bangun Datar', 16).map(x => x.id);
    expect(bangunDatar).toContain('trapesium');
    expect(bangunDatar).toContain('jajar_genjang');

    const bangunRuang = selectTopKVisualTemplatesForPrompt('Matematika', 'Kelas 6', 'Kubus Balok dan Bangun Ruang', 16).map(x => x.id);
    expect(bangunRuang).toContain('balok');
    expect(bangunRuang).toContain('kubus');

    const mathGuideline = getSubjectImagePromptGuideline('Matematika', 'Kelas 5', 'Pecahan dan Bangun Ruang');
    expect(mathGuideline).not.toContain('diagram_venn');
    expect(mathGuideline).toContain('REKOMENDASI TOP-16');
    expect(mathGuideline.length).toBeLessThan(4600);

    const ipasGuideline = getSubjectImagePromptGuideline('IPAS', 'Kelas 5', 'Ekosistem dan Organ Manusia');
    expect(ipasGuideline).toContain('REKOMENDASI TOP-16');
    expect(ipasGuideline.length).toBeLessThan(4200);
  });

  it('unlocks visual stimulus for Bahasa Indonesia structural literacy topics and PPKn organisasi kelas/koperasi while guarding normative topics', async () => {
    expect(shouldEnableVisualStimulusForTopic('Bahasa Indonesia', 'Ide Pokok dan Gagasan Pendukung Paragraf', true)).toBe(true);
    expect(shouldEnableVisualStimulusForTopic('Bahasa Indonesia', 'Unsur Intrinsik Cerita Fabel', true)).toBe(true);
    expect(shouldEnableVisualStimulusForTopic('Bahasa Indonesia', 'Membaca Tabel Jadwal Piket Kelas', true)).toBe(true);
    expect(shouldEnableVisualStimulusForTopic('Bahasa Indonesia', 'Majas Metafora dan Hiperbola', true)).toBe(false);
    expect(shouldEnableVisualStimulusForTopic('Bahasa Indonesia', 'Kalimat Efektif dan Tanda Baca', true)).toBe(false);

    const pknOrg: any = {
      no: 1,
      soal: 'Perhatikan bagan struktur organisasi kelas dan pengurus kelas berikut! Siapakah yang bertugas mengelola uang kas kelas?'
    };
    await resolveQuestionVisualStimulus(pknOrg, 'Pendidikan Pancasila', 'Struktur Organisasi Kelas', null);
    expect(pknOrg.visual_stimulus?.type).toBe('struktur_kelas_desa');

    const pknNormative: any = {
      no: 2,
      soal: 'Manakah contoh perilaku gotong royong yang mencerminkan persatuan di lingkungan sekolah?'
    };
    await resolveQuestionVisualStimulus(pknNormative, 'Pendidikan Pancasila', 'Gotong Royong', null);
    expect(pknNormative.visual_stimulus).toBeUndefined();
  });

  it('enforces anti-copas variation in prompt and reconciles measurement SVGs to the answer key instead of staying stuck on sample defaults', async () => {
    const mathPrompt = getSubjectImagePromptGuideline('Matematika', 'Kelas 4', 'Pengukuran Sudut Busur Derajat');
    expect(mathPrompt).toContain('WAJIB VARIASIKAN NILAI');
    expect(mathPrompt).toContain('ANTI-SPOILER ALAT UKUR');

    // Auto-detection on fullContext must read "jawaban: 135°", NOT option A "30°" and NOT fallback 60°
    const det = detectStimulusFromSoalText(
      'Perhatikan busur derajat berikut! Besar sudut X adalah ... A. 30° B. 45° C. 120° D. 135° kunci: D jawaban: 135°',
      'Matematika'
    );
    expect(det?.type).toBe('busur_derajat');
    expect(det?.params?.derajat).toBe(135);

    // Even if AI lazily copied sampleParams { derajat: 60 } while making kunci C = 120°, reconciliation fixes the SVG to 120°
    const qBusur: any = {
      no: 1,
      soal: 'Perhatikan gambar busur derajat berikut! Besar sudut X yang ditunjukkan adalah ....',
      opsi: { A: '30°', B: '45°', C: '120°', D: '135°' },
      kunci: 'C',
      visual_stimulus: { type: 'busur_derajat', params: { derajat: 60, label: 'X' } }
    };
    await resolveQuestionVisualStimulus(qBusur, 'Matematika', 'Pengukuran Sudut', null);
    expect(qBusur.visual_stimulus?.params?.derajat).toBe(120);
    const svg60 = generateVisualStimulus({ type: 'busur_derajat', params: { derajat: 60, label: 'X' } })?.svg;
    expect(qBusur.gambar?.svg).not.toBe(svg60);

    // Clock & thermometer spoiler-free reading questions also reconcile to answer key
    const qJam: any = {
      no: 2,
      soal: 'Perhatikan jam dinding analog berikut! Pukul berapakah yang ditunjukkan jarum jam?',
      opsi: { A: '07.30', B: '09.15', C: '10.45', D: '11.20' },
      kunci: 'B',
      visual_stimulus: { type: 'jam_analog', params: { jam: 7, menit: 30 } }
    };
    await resolveQuestionVisualStimulus(qJam, 'Matematika', 'Waktu Jam Analog', null);
    expect(qJam.visual_stimulus?.params?.jam).toBe(9);
    expect(qJam.visual_stimulus?.params?.menit).toBe(15);

    const qSuhu: any = {
      no: 3,
      soal: 'Perhatikan termometer berikut! Berapakah suhu air yang ditunjukkan tanda X?',
      opsi: { A: '20°C', B: '28°C', C: '35°C', D: '42°C' },
      kunci: 'B',
      visual_stimulus: { type: 'termometer', params: { suhu: 35, unit: '°C', label: 'X' } }
    };
    await resolveQuestionVisualStimulus(qSuhu, 'IPAS', 'Suhu Termometer', null);
    expect(qSuhu.visual_stimulus?.params?.suhu).toBe(28);

    // Explicit stem angle must NOT be overwritten by a calculated answer key
    const qCalc: any = {
      no: 4,
      soal: 'Perhatikan sudut 45° pada busur berikut! Jika besar sudut ditambah 30°, hasil sudut barunya adalah ....',
      opsi: { A: '60°', B: '75°', C: '90°', D: '105°' },
      kunci: 'B',
      visual_stimulus: { type: 'busur_derajat', params: { derajat: 45, label: 'X' } }
    };
    await resolveQuestionVisualStimulus(qCalc, 'Matematika', 'Pengukuran Sudut', null);
    expect(qCalc.visual_stimulus?.params?.derajat).toBe(45);
  });

  it('keeps all 200 SD catalog templates dynamic, schema-valid, and reactive to parameter changes', () => {
    for (const item of catalog) {
      const sampleKeys = Object.keys(item.sampleParams || {});
      const nonLabelKeys = sampleKeys.filter(k => k !== 'label' && k !== 'judul' && k !== 'unit');
      expect(nonLabelKeys.length, `${item.id} must expose at least one dynamic non-label parameter`).toBeGreaterThan(0);

      const validated = validatedAssessmentVisualSpec({ type: item.id, params: item.sampleParams });
      expect(validated, `${item.id} sampleParams must pass validatedAssessmentVisualSpec`).not.toBeNull();
      for (const k of sampleKeys) {
        expect(k in validated!.params, `${item.id} param "${k}" must not be stripped by validator`).toBe(true);
      }

      const rendered = generateVisualStimulus({ type: item.id, params: item.sampleParams, caption: item.name });
      expect(rendered?.svg, `${item.id} must render valid SVG`).toContain('<svg');
      expect(rendered?.svg).not.toContain('NaN');
      expect(rendered?.svg).not.toContain('undefined');
      expect(sanitizeAssessmentSvg(rendered!.svg)).toContain('<svg');
    }

    // Spot-check real dynamic mutations across the 30 upgraded renderers
    const mutationPairs: Array<[string, Record<string, any>, Record<string, any>]> = [
      ['timbangan_digital', { massa: 450, unit: 'g' }, { massa: 820, unit: 'g' }],
      ['meteran_gulung', { panjang: 3.5, unit: 'm' }, { panjang: 6, unit: 'm' }],
      ['neraca_pasar', { bebanKg: 2, anakKg: 2 }, { bebanKg: 3, anakKg: 1.5 }],
      ['keliling_gabungan', { p: 14, l: 10 }, { p: 24, l: 16 }],
      ['segi_enam_beraturan', { s: 8 }, { s: 15 }],
      ['luas_permukaan_gabungan', { s: 8, tLimas: 6 }, { s: 12, tLimas: 9 }],
      ['koordinat_poligon', { titik: [{ x: 1, y: 1 }, { x: 5, y: 1 }, { x: 3, y: 5 }] }, { titik: [{ x: 2, y: 2 }, { x: 7, y: 2 }, { x: 6, y: 6 }] }],
      ['tabel_turus', { judul: 'Data A', targetField: 'frekuensi' }, { judul: 'Data B', targetField: 'turus' }],
      ['jam_digital_komparasi', { jamAwal: '07:30', jamAkhir: '09:15' }, { jamAwal: '10:00', jamAkhir: '12:45' }],
      ['jaring_limas_segiempat', { s: 8, t: 10 }, { s: 12, t: 15 }],
      ['jaring_limas_segitiga', { s: 8 }, { s: 14 }],
      ['jaring_prisma_segitiga', { a: 6, t: 8, p: 12 }, { a: 9, t: 10, p: 18 }],
      ['tabel_nilai_tempat', { angka: '47285', targetKolom: 'ratusan' }, { angka: '83619', targetKolom: 'ribuan' }],
      ['pita_pecahan', { pembilang: 1, penyebut: 2 }, { pembilang: 2, penyebut: 3 }],
      ['pola_ubin', { pola: [1, 3, 5] }, { pola: [2, 4, 6] }],
      ['matriks_nilai_uang', { pecahan: [50000, 20000, 1000] }, { pecahan: [10000, 5000, 500] }],
      ['diagram_batang_horizontal', { labels: ['A', 'B'], data: [10, 20] }, { labels: ['C', 'D'], data: [40, 80] }],
      ['diagram_batang_ganda', { labels: ['K1', 'K2'], dataA: [10, 20], dataB: [15, 25] }, { labels: ['K3', 'K4'], dataA: [30, 40], dataB: [35, 15] }],
      ['diagram_garis_ganda', { labels: ['Jan', 'Feb', 'Mar'], dataA: [10, 20, 30], dataB: [15, 25, 35] }, { labels: ['Apr', 'Mei', 'Jun'], dataA: [40, 20, 50], dataB: [10, 35, 25] }],
      ['diagram_lingkaran_derajat', { labels: ['A', 'B', 'C'], derajat: [120, 120, 120], targetIndex: 2 }, { labels: ['X', 'Y', 'Z'], derajat: [180, 90, 90], targetIndex: 0 }],
      ['energi_angin_pltb', { pointer: 'generator' }, { pointer: 'baling' }],
      ['pesawat_sederhana_bidang_miring', { h: 3, s: 5, pointer: 's' }, { h: 4, s: 10, pointer: 'h' }],
      ['pesawat_sederhana_roda_berporos', { pointer: 'roda' }, { pointer: 'poros' }],
      ['musim_dan_revolusi_bumi', { pointer: 'juni' }, { pointer: 'desember' }],
      ['koding_panah_sd', { pola: 1, missingStep: 5 }, { pola: 2, missingStep: 3 }],
      ['grid_maze_koding', { pola: 1, targetStep: 3 }, { pola: 3, targetStep: 2 }],
      ['daftar_harga_kantin', { items: [{ nama: 'Buku', harga: 'Rp4.000' }] }, { items: [{ nama: 'Spidol', harga: 'Rp8.500' }] }],
      ['pecahan_desimal_persen_senilai', { pecahan: '1/4', desimal: '0.25', persen: '25%', target: 'persen' }, { pecahan: '3/5', desimal: '0.6', persen: '60%', target: 'desimal' }],
      ['skala_peta_batang', { kmPerCm: 5 }, { kmPerCm: 15 }],
      ['koding_variabel_operator', { varName: 'skor', op: '+', nilai: 10 }, { varName: 'nyawa', op: '-', nilai: 2 }],
    ];

    for (const [type, p1, p2] of mutationPairs) {
      const s1 = generateVisualStimulus({ type, params: p1 })?.svg;
      const s2 = generateVisualStimulus({ type, params: p2 })?.svg;
      expect(s1 && s2 && s1 !== s2, `${type} must produce distinct SVGs when parameters change`).toBe(true);
    }
  });
});
