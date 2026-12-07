// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  isEarlyGradeAssessment,
  hasOrderedOptions,
  classifyOptionOrdering,
  rebalancePgAnswerKeys
} from '../src/lib/assessment-validator';
import { buildAssessmentPrompt, buildBatchRegeneratePrompt } from '../src/routes/kisi';
import {
  chunkPgKeyColumns,
  computePgKeyDistribution,
  extractUraianMaxScore,
  buildPedomanPenskoran,
} from '../public/static/js/lib/asesmen-scoring.js';

function makeBiasedUpperGradeDeck(count: number) {
  const biasedKeys = ['A', 'B', 'C']; // Simulasi positional bias LLM: 0% kunci D
  return Array.from({ length: count }, (_, idx) => {
    const key = biasedKeys[idx % biasedKeys.length];
    return {
      no: idx + 1,
      soal: `Pertanyaan konseptual nomor ${idx + 1} tentang perubahan wujud zat dan energi.`,
      opsi: {
        A: `Pilihan konsep Alpha ${idx + 1}`,
        B: `Pilihan konsep Beta ${idx + 1}`,
        C: `Pilihan konsep Gamma ${idx + 1}`,
        D: `Pilihan konsep Delta ${idx + 1}`,
      },
      kunci: key,
    };
  });
}

function maxConsecutiveStreak(keys: string[]): number {
  let best = 0;
  let cur = 0;
  let prev = '';
  for (const k of keys) {
    if (k === prev) cur++;
    else { cur = 1; prev = k; }
    if (cur > best) best = cur;
  }
  return best;
}

describe('PG Answer Key Rebalancer (Kelas 1-3 A-C vs Kelas 4-6 A-D)', () => {
  it('accurately detects early grades (Kelas 1-3 / Fase A) without false-matching Kelas 4-6 or 10', () => {
    expect(isEarlyGradeAssessment('Kelas 1')).toBe(true);
    expect(isEarlyGradeAssessment('Kelas 2')).toBe(true);
    expect(isEarlyGradeAssessment('Kelas 3')).toBe(true);
    expect(isEarlyGradeAssessment('Fase A')).toBe(true);
    expect(isEarlyGradeAssessment('Kelas 4')).toBe(false);
    expect(isEarlyGradeAssessment('Kelas 5')).toBe(false);
    expect(isEarlyGradeAssessment('Kelas 6')).toBe(false);
    expect(isEarlyGradeAssessment('Kelas 10')).toBe(false);
  });

  it('balances 20 biased Kelas 5 PG items into exact 5A/5B/5C/5D while preserving every correct answer text', () => {
    const items = makeBiasedUpperGradeDeck(20);
    const expectedAnswerTexts = items.map(q => q.opsi[q.kunci as keyof typeof q.opsi]);
    const expectedOptionSets = items.map(q => new Set(Object.values(q.opsi)));

    const res = rebalancePgAnswerKeys(items, 'Kelas 5');

    expect(res.distribution).toEqual({ A: 5, B: 5, C: 5, D: 5 });
    expect(res.rebalancedCount).toBeGreaterThan(0);

    items.forEach((q, idx) => {
      // Teks jawaban benar wajib tetap identik 100%
      expect(q.opsi[q.kunci as keyof typeof q.opsi]).toBe(expectedAnswerTexts[idx]);
      // Keempat opsi pengecoh + kunci tidak ada yang hilang/rusak
      expect(new Set(Object.values(q.opsi))).toEqual(expectedOptionSets[idx]);
    });

    // Tidak boleh ada rentetan lebih dari 2 kunci sama berturut-turut
    expect(maxConsecutiveStreak(items.map(q => q.kunci))).toBeLessThanOrEqual(2);
  });

  it('guarantees kunci D appears proportionally (2-3 items) on a 10-question Kelas 4/6 exam', () => {
    for (const kelas of ['Kelas 4', 'Kelas 5', 'Kelas 6']) {
      const items = makeBiasedUpperGradeDeck(10);
      const res = rebalancePgAnswerKeys(items, kelas);
      expect(res.distribution.D).toBeGreaterThanOrEqual(2);
      expect(res.distribution.D).toBeLessThanOrEqual(3);
      expect(res.distribution.A + res.distribution.B + res.distribution.C + res.distribution.D).toBe(10);
      expect(maxConsecutiveStreak(items.map(q => q.kunci))).toBeLessThanOrEqual(2);
    }
  });

  it('balances Kelas 1-3 strictly across A, B, C with zero D keys', () => {
    const items = Array.from({ length: 15 }, (_, idx) => ({
      no: idx + 1,
      soal: `Soal Bahasa Indonesia Fase A nomor ${idx + 1}`,
      opsi: {
        A: `Jawaban satu ${idx + 1}`,
        B: `Jawaban dua ${idx + 1}`,
        C: `Jawaban tiga ${idx + 1}`,
      },
      kunci: 'B', // Semua awalnya menumpuk di B
    }));
    const expectedTexts = items.map(q => q.opsi.B);

    const res = rebalancePgAnswerKeys(items, 'Kelas 2');
    expect(res.distribution).toEqual({ A: 5, B: 5, C: 5 });
    expect(res.distribution).not.toHaveProperty('D');
    items.forEach((q, i) => {
      expect(['A', 'B', 'C']).toContain(q.kunci);
      expect(q.opsi[q.kunci as 'A' | 'B' | 'C']).toBe(expectedTexts[i]);
    });
    expect(maxConsecutiveStreak(items.map(q => q.kunci))).toBeLessThanOrEqual(2);
  });

  it('protects Puspendik-ordered options (numeric, fraction, statement pairs, letter refs) while compensating D on mutable items', () => {
    expect(hasOrderedOptions({ A: '12 cm', B: '15 cm', C: '18 cm', D: '24 cm' }, ['A', 'B', 'C', 'D'])).toBe(true);
    expect(hasOrderedOptions({ A: '1/4', B: '1/2', C: '3/4', D: '1' }, ['A', 'B', 'C', 'D'])).toBe(true);
    expect(hasOrderedOptions({ A: '07.00 WIB', B: '07.30 WIB', C: '08.00 WIB', D: '08.30 WIB' }, ['A', 'B', 'C', 'D'])).toBe(true);
    expect(hasOrderedOptions({ A: '(1) dan (2)', B: '(1) dan (3)', C: '(2) dan (3)', D: '(2) dan (4)' }, ['A', 'B', 'C', 'D'])).toBe(true);
    expect(hasOrderedOptions({ A: 'Gambar A', B: 'Gambar B', C: 'Gambar C', D: 'Gambar D' }, ['A', 'B', 'C', 'D'])).toBe(true);
    expect(hasOrderedOptions({ A: 'Evaporasi', B: 'Kondensasi', C: 'Presipitasi', D: 'Infiltrasi' }, ['A', 'B', 'C', 'D'])).toBe(false);

    const mixedDeck: any[] = [
      {
        no: 1,
        soal: 'Berapakah keliling persegi bersisi 6 cm?',
        opsi: { A: '12 cm', B: '18 cm', C: '24 cm', D: '36 cm' },
        kunci: 'C', // Locked ordered numeric
      },
      {
        no: 2,
        soal: 'Pernyataan yang benar ditunjukkan nomor...',
        opsi: { A: '(1) dan (2)', B: '(1) dan (3)', C: '(2) dan (3)', D: '(2) dan (4)' },
        kunci: 'B', // Locked statement pair
      },
      ...makeBiasedUpperGradeDeck(6).map((q, idx) => ({ ...q, no: idx + 3 })),
    ];

    const res = rebalancePgAnswerKeys(mixedDeck, 'Kelas 5');
    // Soal 1 & 2 tidak diubah urutan opsinya
    expect(res.lockedCount).toBe(2);
    expect(mixedDeck[0].opsi).toEqual({ A: '12 cm', B: '18 cm', C: '24 cm', D: '36 cm' });
    expect(mixedDeck[0].kunci).toBe('C');
    expect(mixedDeck[1].opsi).toEqual({ A: '(1) dan (2)', B: '(1) dan (3)', C: '(2) dan (3)', D: '(2) dan (4)' });
    expect(mixedDeck[1].kunci).toBe('B');

    // Total 8 soal tetap seimbang 2A, 2B, 2C, 2D karena soal mutable mengisi kuota D dan A
    expect(res.distribution).toEqual({ A: 2, B: 2, C: 2, D: 2 });
  });

  it('uses existingKeyCounts during single-item regeneration and updates letter references in pembahasan', () => {
    const replacement = [{
      no: 5,
      soal: 'Mengapa tumbuhan memerlukan cahaya matahari?',
      opsi: {
        A: 'Untuk proses fotosintesis menghasilkan makanan',
        B: 'Untuk mempercepat pelapukan batuan',
        C: 'Untuk membekukan air di dalam akar',
        D: 'Untuk menghentikan penyerapan mineral'
      },
      kunci: 'A',
      pembahasan: 'Jawaban yang benar adalah A karena klorofil memanfaatkan cahaya matahari.'
    }];

    const res = rebalancePgAnswerKeys(replacement, 'Kelas 5', {
      existingKeyCounts: { A: 3, B: 3, C: 3, D: 0 }
    });

    expect(replacement[0].kunci).toBe('D');
    expect(replacement[0].opsi.D).toBe('Untuk proses fotosintesis menghasilkan makanan');
    expect(replacement[0].pembahasan).toContain('Jawaban yang benar adalah D');
    expect(res.rebalancedCount).toBe(1);
  });

  it('prompts explicitly require proportional D keys for Kelas 4-6 and remove hardcoded kunci A in batch regenerate', () => {
    const upperPrompt = buildAssessmentPrompt({
      type: 'pg',
      startNo: 1,
      count: 10,
      mataPelajaran: 'IPAS',
      topik: 'Ekosistem',
      jenjangKelas: 'Kelas 5',
      resolvedCP: 'CP IPAS',
    });
    expect(upperPrompt).toContain('WAJIB menyertakan kunci jawaban D secara proporsional');

    const regenPrompt = buildBatchRegeneratePrompt({
      mataPelajaran: 'Matematika',
      topik: 'Pecahan',
      jenjangKelas: 'Kelas 6',
      semester: '1',
      capaianPembelajaran: 'CP Matematika',
      itemsToReplace: [{ type: 'pg', no: 3, level: 'L2' }]
    });
    expect(regenPrompt).toContain('"kunci": "A/B/C/D"');
    expect(regenPrompt).not.toContain('"kunci": "A"');
  });

  it('reverses monotonic numeric Math options (ascending -> descending) to balance D keys while staying strictly monotonic', () => {
    const mathDeck = Array.from({ length: 8 }, (_, idx) => ({
      no: idx + 1,
      soal: `Hasil perhitungan matematika nomor ${idx + 1} adalah...`,
      opsi: {
        A: `${10 + idx} cm`,
        B: `${20 + idx} cm`,
        C: `${30 + idx} cm`,
        D: `${40 + idx} cm`,
      },
      kunci: idx < 4 ? 'A' : 'B', // 4A, 4B, 0C, 0D
    }));
    const expectedTexts = mathDeck.map(q => q.opsi[q.kunci as keyof typeof q.opsi]);

    const res = rebalancePgAnswerKeys(mathDeck, 'Kelas 5');
    expect(res.distribution).toEqual({ A: 2, B: 2, C: 2, D: 2 });
    mathDeck.forEach((q, i) => {
      // Teks jawaban benar wajib tetap sama
      expect(q.opsi[q.kunci as keyof typeof q.opsi]).toBe(expectedTexts[i]);
      // Opsi wajib tetap monoton (naik ATAU turun)
      expect(classifyOptionOrdering(q.opsi, ['A', 'B', 'C', 'D'])).toBe('monotonic_numeric');
    });
  });

  it('chunks PG answer keys vertically 5 per column and wraps cleanly after 25 items', () => {
    const pg10 = Array.from({ length: 10 }, (_, i) => ({ no: i + 1, kunci: ['A', 'B', 'C', 'D'][i % 4], opsi: { A: '1', B: '2', C: '3', D: '4' } }));
    const blocks10 = chunkPgKeyColumns(pg10, 5, 5);
    expect(blocks10).toHaveLength(1);
    expect(blocks10[0]).toHaveLength(2);
    expect(blocks10[0][0].map((q: any) => q.no)).toEqual([1, 2, 3, 4, 5]);
    expect(blocks10[0][1].map((q: any) => q.no)).toEqual([6, 7, 8, 9, 10]);

    const pg30 = Array.from({ length: 30 }, (_, i) => ({ no: i + 1, kunci: 'A' }));
    const blocks30 = chunkPgKeyColumns(pg30, 5, 5);
    expect(blocks30).toHaveLength(2);
    expect(blocks30[0]).toHaveLength(5);
    expect(blocks30[0][4].map((q: any) => q.no)).toEqual([21, 22, 23, 24, 25]);
    expect(blocks30[1]).toHaveLength(1);
    expect(blocks30[1][0].map((q: any) => q.no)).toEqual([26, 27, 28, 29, 30]);

    const dist = computePgKeyDistribution(pg10);
    expect(dist.summary).toBe('A = 3  |  B = 3  |  C = 2  |  D = 2');
  });

  it('builds complete Kurikulum Merdeka Pedoman Penskoran, quick conversion table, and real Uraian max scores (zero TBD)', () => {
    // 1. Paket PG murni 10 soal
    const pgOnly = buildPedomanPenskoran({
      pg: Array.from({ length: 10 }, (_, i) => ({ no: i + 1, kunci: 'A' }))
    });
    expect(pgOnly.rows).toHaveLength(1);
    expect(pgOnly.totalQuestions).toBe(10);
    expect(pgOnly.totalMaxScore).toBe(10);
    expect(pgOnly.quickConversion).toHaveLength(11); // 10 down to 0
    expect(pgOnly.quickConversion![0]).toEqual({ benar: 10, nilai: '100' });
    expect(pgOnly.quickConversion![1]).toEqual({ benar: 9, nilai: '90' });
    expect(pgOnly.kktpIntervals).toHaveLength(4);

    // 2. Paket Lengkap 20 PG + 5 Isian + 5 Uraian (4-level rubrik)
    const full = buildPedomanPenskoran({
      pg: Array.from({ length: 20 }, (_, i) => ({ no: i + 1, kunci: 'A' })),
      isian: { type: 'Standard', data: Array.from({ length: 5 }, (_, i) => ({ no: 21 + i, kunci: 'X' })) },
      uraian: Array.from({ length: 5 }, (_, i) => ({
        no: 26 + i,
        kunci: 'Pembahasan lengkap',
        rubrik_skor: { 'Skor 4': 'Sangat baik', 'Skor 3': 'Baik', 'Skor 2': 'Cukup', 'Skor 1': 'Kurang' }
      }))
    });
    expect(full.rows).toHaveLength(3);
    expect(full.totalQuestions).toBe(30);
    expect(full.totalMaxScore).toBe(50); // 20*1 + 5*2 + 5*4
    expect(full.quickConversion).toBeNull();
    expect(extractUraianMaxScore({ rubrik_skor: { 'Skor 4': 'A', 'Skor 1': 'B' } })).toBe(4);
  });
});
