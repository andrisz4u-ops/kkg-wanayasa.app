export declare const KKTP_INTERVALS: Array<{ interval: string; kategori: string; tindakLanjut: string }>;
export declare function toRomanNumeral(num: number): string;
export declare function chunkPgKeyColumns<T = Record<string, any>>(pgItems?: T[], rowsPerCol?: number, maxColsPerBlock?: number): T[][][];
export declare function computePgKeyDistribution(pgItems?: Array<Record<string, any>>): {
  keys: string[];
  counts: Record<string, number>;
  summary: string;
};
export declare function extractUraianMaxScore(q: Record<string, any>): number;
export declare function buildPedomanPenskoran(data?: Record<string, any>, formData?: Record<string, any>): {
  rows: Array<{
    bagian: string;
    bentuk: string;
    kriteria: string;
    bobotPerButir: number;
    bobotLabel: string;
    jumlahSoal: number;
    skorMaksimal: number;
  }>;
  totalQuestions: number;
  totalMaxScore: number;
  formulaText: string;
  quickConversion: Array<{ benar: number; nilai: string }> | null;
  kktpIntervals: Array<{ interval: string; kategori: string; tindakLanjut: string }>;
};
