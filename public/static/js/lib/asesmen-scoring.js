/**
 * Shared helper for Kunci Jawaban PG (vertical 5-per-column) &
 * Pedoman Penskoran (Kurikulum Merdeka PPA / Puspendik SD).
 * Consumed by both HTML/Print preview (kisi.js) and Word export (asesmen-docx.js).
 */

export const KKTP_INTERVALS = [
  { interval: '86 – 100', kategori: 'Sudah Mencapai Ketuntasan', tindakLanjut: 'Perlu pengayaan atau tantangan lebih' },
  { interval: '66 – 85', kategori: 'Sudah Mencapai Ketuntasan', tindakLanjut: 'Tidak perlu remedial' },
  { interval: '41 – 65', kategori: 'Belum Mencapai Ketuntasan', tindakLanjut: 'Remedial di bagian yang diperlukan' },
  { interval: '0 – 40', kategori: 'Belum Mencapai Ketuntasan', tindakLanjut: 'Remedial di seluruh bagian' },
];

export function toRomanNumeral(num) {
  const map = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
  return map[num] || String(num);
}

/**
 * Susun kunci PG menurun tiap 5 soal per kolom (column-major):
 * Kolom 1: No. 1–5 ke bawah
 * Kolom 2: No. 6–10 ke bawah
 * Maksimal 5 kolom (25 soal) per blok baris agar tetap rapi di kertas A4.
 */
export function chunkPgKeyColumns(pgItems = [], rowsPerCol = 5, maxColsPerBlock = 5) {
  if (!Array.isArray(pgItems) || pgItems.length === 0) return [];
  const sorted = [...pgItems].sort((a, b) => (Number(a?.no) || 0) - (Number(b?.no) || 0));
  const perBlock = rowsPerCol * maxColsPerBlock;
  const blocks = [];

  for (let offset = 0; offset < sorted.length; offset += perBlock) {
    const slice = sorted.slice(offset, offset + perBlock);
    const colCount = Math.ceil(slice.length / rowsPerCol);
    const columns = [];
    for (let c = 0; c < colCount; c++) {
      columns.push(slice.slice(c * rowsPerCol, (c + 1) * rowsPerCol));
    }
    blocks.push(columns);
  }
  return blocks;
}

export function computePgKeyDistribution(pgItems = []) {
  if (!Array.isArray(pgItems) || pgItems.length === 0) {
    return { keys: [], counts: {}, summary: '' };
  }
  const hasD = pgItems.some(q => q?.opsi && String(q.opsi.D || '').trim() !== '' && q.opsi.D !== '-');
  const keys = hasD ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C'];
  const counts = Object.fromEntries(keys.map(k => [k, 0]));
  for (const q of pgItems) {
    const k = String(q?.kunci || '').trim().toUpperCase();
    if (Object.prototype.hasOwnProperty.call(counts, k)) counts[k]++;
  }
  const summary = keys.map(k => `${k} = ${counts[k]}`).join('  |  ');
  return { keys, counts, summary };
}

export function extractUraianMaxScore(q) {
  if (q && typeof q.skor_maks === 'number' && q.skor_maks > 0) return q.skor_maks;
  const rubrik = q?.rubrik_skor;
  if (rubrik && typeof rubrik === 'object') {
    const nums = Object.keys(rubrik)
      .map(k => {
        const m = String(k).match(/(\d+)/);
        return m ? Number(m[1]) : NaN;
      })
      .filter(n => Number.isFinite(n) && n > 0);
    if (nums.length > 0) return Math.max(...nums);
  }
  return 4;
}

export function buildPedomanPenskoran(data = {}, formData = {}) {
  const pgCount = Array.isArray(data?.pg) ? data.pg.length : 0;
  const isianData = Array.isArray(data?.isian?.data) ? data.isian.data : [];
  const isianCount = isianData.length;
  const isianType = data?.isian?.type || formData?.isianType || 'Standard';
  const uraianList = Array.isArray(data?.uraian) ? data.uraian : [];
  const uraianCount = uraianList.length;

  const rows = [];
  let romanIdx = 1;

  if (pgCount > 0) {
    rows.push({
      bagian: toRomanNumeral(romanIdx++),
      bentuk: 'Pilihan Ganda',
      kriteria: 'Jawaban benar = 1; Jawaban salah / tidak dijawab = 0',
      bobotPerButir: 1,
      bobotLabel: '1',
      jumlahSoal: pgCount,
      skorMaksimal: pgCount * 1,
    });
  }

  if (isianCount > 0) {
    const isObjectiveIsian = isianType === 'Crossword' || isianType === 'Menjodohkan';
    const bobot = isObjectiveIsian ? 1 : 2;
    const bentukLabel = isianType === 'Crossword'
      ? 'Teka-Teki Silang'
      : isianType === 'Menjodohkan'
        ? 'Menjodohkan'
        : 'Isian Singkat';
    const kriteriaLabel = isObjectiveIsian
      ? 'Jawaban tepat = 1; Jawaban salah / kosong = 0'
      : 'Jawaban tepat & lengkap = 2; Mendekati / kurang lengkap = 1; Salah / kosong = 0';
    rows.push({
      bagian: toRomanNumeral(romanIdx++),
      bentuk: bentukLabel,
      kriteria: kriteriaLabel,
      bobotPerButir: bobot,
      bobotLabel: String(bobot),
      jumlahSoal: isianCount,
      skorMaksimal: isianCount * bobot,
    });
  }

  if (uraianCount > 0) {
    const maxScores = uraianList.map(extractUraianMaxScore);
    const totalUraianMax = maxScores.reduce((acc, s) => acc + s, 0);
    const uniqueScores = [...new Set(maxScores)];
    const bobotLabel = uniqueScores.length === 1
      ? String(uniqueScores[0])
      : `${Math.min(...uniqueScores)}–${Math.max(...uniqueScores)}`;
    rows.push({
      bagian: toRomanNumeral(romanIdx++),
      bentuk: 'Uraian',
      kriteria: 'Mengacu rubrik 4 tingkat skor (Skor 1–4 sesuai kelengkapan analisis & argumen)',
      bobotPerButir: uniqueScores.length === 1 ? uniqueScores[0] : 4,
      bobotLabel,
      jumlahSoal: uraianCount,
      skorMaksimal: totalUraianMax,
    });
  }

  const totalQuestions = rows.reduce((sum, r) => sum + r.jumlahSoal, 0);
  const totalMaxScore = rows.reduce((sum, r) => sum + r.skorMaksimal, 0);

  // Tabel Konversi Cepat hanya untuk paket PG murni <= 20 soal agar ringkas & praktis saat koreksi
  let quickConversion = null;
  if (pgCount > 0 && isianCount === 0 && uraianCount === 0 && pgCount <= 20) {
    quickConversion = [];
    for (let benar = pgCount; benar >= 0; benar--) {
      const nilaiRaw = (benar / pgCount) * 100;
      const nilai = Number.isInteger(nilaiRaw) ? String(nilaiRaw) : nilaiRaw.toFixed(1).replace(/\.0$/, '');
      quickConversion.push({ benar, nilai });
    }
  }

  return {
    rows,
    totalQuestions,
    totalMaxScore,
    formulaText: 'Nilai Akhir = (Skor Perolehan / Skor Maksimal) × 100',
    quickConversion,
    kktpIntervals: KKTP_INTERVALS,
  };
}
