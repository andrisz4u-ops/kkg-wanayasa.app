import {
  Document,
  Paragraph,
  TextRun,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  TableLayoutType,
  WidthType,
  BorderStyle,
  Packer,
  VerticalAlign,
  ShadingType,
  PageOrientation,
  TabStopType,
  LeaderType,
  Footer,
  PageNumber,
  NumberFormat,
  HeadingLevel,
} from 'docx';
import { sanitizeText, cleanMarkdownSymbols, generateKopSuratDocx } from './helpers';
import { isPurwakartaRegion } from '../region-profile';

export interface ProgramSekolahData {
  metadata: {
    template_id: string;
    judul_program: string;
    subjudul?: string;
    nama_sekolah: string;
    tahun_ajaran: string;
    jenjang?: string;
    fase_kelas?: string;
    fase_jenjang: string;
    penyusun: string;
    nip_penyusun?: string;
    jabatan_penyusun?: string;
    kepala_sekolah?: string;
    nip_kepala_sekolah?: string;
    komite_sekolah?: string;
    pengawas?: string;
    nip_pengawas?: string;
    tanggal_pengesahan?: string;
    kota?: string;
    region_profile?: string;
    opsi_pengesahan?: 'internal' | 'lengkap';
    kondisi_rapor_pendidikan?: string;
    pagu_anggaran?: string;
    catatan_tambahan?: string;
    kop_surat_url?: string;
    spesifik_input?: Record<string, any>;
  };
  bab_1_pendahuluan: {
    latar_belakang: string | string[];
    dasar_hukum: string[];
    tujuan: string[];
    sasaran: string | string[];
    manfaat: string[];
  };
  bab_2_kajian_konseptual: {
    judul_bab?: string;
    sub_bab?: Array<{ judul: string; isi: string | string[] }>;
    isi?: string | string[];
  };
  bab_3_rencana_program: {
    kegiatan: Array<{
      nama: string;
      deskripsi?: string;
      tujuan?: string;
      waktu?: string;
      sasaran?: string;
      pic?: string;
      anggaran?: string;
      tahapan?: string[];
    }>;
    tim_pelaksana: Array<{
      no?: number;
      jabatan: string;
      nama: string;
      tugas: string;
    }>;
    action_plan: Array<{
      no?: number;
      kegiatan: string;
      bulan: number[]; // 1..12 or months Jul..Jun
      jadwal_pekan?: string[]; // Opsional (khusus HBG): ["Jul-3", "Jul-4", "Agu-1", ...]
      pic: string;
    }>;
    sarana_anggaran?: string | string[];
    tabel_anggaran?: Array<{
      no?: number;
      uraian: string;
      volume: string;
      satuan: string;
      total: string;
      sumber: string;
    }>;
    total_anggaran: string;
  };
  bab_4_monitoring_evaluasi: {
    mekanisme: string | string[];
    indikator: string[];
    evaluasi: string | string[];
    tindak_lanjut: string | string[];
  };
  bab_5_penutup: {
    kesimpulan: string | string[];
    saran: string[];
  };
  lampiran?: {
    sk_tim?: {
      nomor_sk?: string;
      tentang?: string;
      isi?: string | string[];
    };
    instrumen_jurnal?: {
      judul?: string;
      deskripsi?: string;
      tipe?: '7kaih' | 'kokurikuler' | 'hbg' | 'umum';
      headers?: string[];
      rows?: any[];
    };
    catatan_tambahan?: string;
  };
}

// Styling Constants (Standar Penulisan Akademis & Kedinasan A4: 4-4-3-3 cm)
const FONT_NAME = 'Times New Roman';
const SIZE_TITLE = 32; // 16pt
const SIZE_SUBTITLE = 26; // 13pt
const SIZE_BAB_HEADER = 28; // 14pt
const SIZE_SUB_HEADER = 24; // 12pt bold
const SIZE_BODY = 24; // 12pt
const SIZE_TABLE_HEADER = 19; // 9.5pt
const SIZE_TABLE = 18; // 9pt (standar cetak tabel akademis)
const LINE_SPACING = 360; // 1.5 baris (240 twips = 1.0, 360 = 1.5)

// Margin Akademis Standar Indonesia (1 cm = 567 twips): Atas 4cm, Kiri 4cm, Bawah 3cm, Kanan 3cm
const MARGIN_ACADEMIC_PORTRAIT = {
  top: 2268,
  bottom: 1701,
  left: 2268,
  right: 1701,
};

const MARGIN_ACADEMIC_LANDSCAPE = {
  top: 1701,
  bottom: 1701,
  left: 1701,
  right: 1701,
};

// Standard Print-Safe Academic Table Borders (tetap jelas saat dicetak/fotokopi monokrom)
const borderLight = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '475569' },
};

// Istilah asing/Latin/daerah akademis yang wajib dicetak miring sesuai kaidah EYD V
const EYD_ITALIC_TERMS_REGEX = /\b(Das\s+Sollen|Das\s+Sein|Experiential\s+Learning|Deep\s+Learning|Community\s+of\s+Practice|Time\s+on\s+Task|Problem-Based\s+Learning|Project-Based\s+Learning|Inquiry-Based\s+Learning|Student-Centered\s+Learning|Mindful\s+Learning|Meaningful\s+Learning|Joyful\s+Learning|Action\s+Plan|Ing\s+Ngarso\s+Sung\s+Tulodo|Ing\s+Madyo\s+Mangun\s+Karso|Tut\s+Wuri\s+Handayani|Tatanen\s+di\s+Bale\s+Atikan|Masantren\s+di\s+Sakola|7\s+Po[eé]\s+Atikan|bullying|parenting|coaching|mentoring|feedback|outcome|baseline|checklist|workshop|mutaba['’]?ah\s+yaumiyah)\b/gi;

function stripMarkdownBlockMarkers(text: string): string {
  return String(text || '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function splitEydItalicRuns(
  segment: string,
  opts: { font?: string; size?: number; bold?: boolean; italics?: boolean; color?: string }
): TextRun[] {
  if (!segment) return [];
  if (opts.italics) {
    return [new TextRun({ text: segment, font: opts.font || FONT_NAME, size: opts.size || SIZE_BODY, bold: opts.bold, italics: true, color: opts.color })];
  }
  const runs: TextRun[] = [];
  let lastIndex = 0;
  EYD_ITALIC_TERMS_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = EYD_ITALIC_TERMS_REGEX.exec(segment)) !== null) {
    if (match.index > lastIndex) {
      runs.push(new TextRun({
        text: segment.slice(lastIndex, match.index),
        font: opts.font || FONT_NAME,
        size: opts.size || SIZE_BODY,
        bold: opts.bold,
        color: opts.color,
      }));
    }
    runs.push(new TextRun({
      text: match[0],
      font: opts.font || FONT_NAME,
      size: opts.size || SIZE_BODY,
      bold: opts.bold,
      italics: true,
      color: opts.color,
    }));
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < segment.length) {
    runs.push(new TextRun({
      text: segment.slice(lastIndex),
      font: opts.font || FONT_NAME,
      size: opts.size || SIZE_BODY,
      bold: opts.bold,
      color: opts.color,
    }));
  }
  return runs;
}

// Helper: Parse inline **bold**, *italic*, dan kaidah EYD V cetak miring untuk istilah asing/daerah
function createAcademicRuns(
  text: string,
  options: { font?: string; size?: number; bold?: boolean; italics?: boolean; color?: string } = {}
): TextRun[] {
  const cleaned = stripMarkdownBlockMarkers(text);
  if (!cleaned) return [];
  const runs: TextRun[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      runs.push(...splitEydItalicRuns(cleaned.slice(lastIndex, match.index), options));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      runs.push(...splitEydItalicRuns(token.slice(2, -2), { ...options, bold: true }));
    } else if (token.startsWith('*') && token.endsWith('*')) {
      runs.push(...splitEydItalicRuns(token.slice(1, -1), { ...options, italics: true }));
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < cleaned.length) {
    runs.push(...splitEydItalicRuns(cleaned.slice(lastIndex), options));
  }
  return runs;
}

function formatDinasRegion(kota?: string): string {
  const cleanKota = String(kota || '').trim();
  if (!cleanKota) return 'DINAS PENDIDIKAN';
  if (/^(kota|kabupaten|kab\.)\s+/i.test(cleanKota)) {
    return `DINAS PENDIDIKAN ${cleanKota.toUpperCase()}`;
  }
  return `DINAS PENDIDIKAN KABUPATEN ${cleanKota.toUpperCase()}`;
}

function createPageNumberFooter(): Footer {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 0 },
        children: [
          new TextRun({
            children: [PageNumber.CURRENT],
            font: FONT_NAME,
            size: 20, // 10pt standar nomor halaman akademis
            color: '334155',
          }),
        ],
      }),
    ],
  });
}

function createFrontMatterHeader(title: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    alignment: AlignmentType.CENTER,
    keepNext: true,
    spacing: { before: 120, after: 240 },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        font: FONT_NAME,
        size: SIZE_BAB_HEADER,
        color: '0F172A',
      }),
    ],
  });
}

function createTableCaption(tableNumber: string, title: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.LEFT,
    keepNext: true,
    spacing: { before: 180, after: 80, line: 280 },
    children: [
      new TextRun({
        text: `Tabel ${tableNumber} `,
        bold: true,
        font: FONT_NAME,
        size: 22, // 11pt
        color: '0F172A',
      }),
      ...createAcademicRuns(title, { bold: true, size: 22, color: '0F172A' }),
    ],
  });
}

function toArray(val: string | string[] | undefined): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  return String(val)
    .split(/\n\n+/)
    .map(s => s.trim())
    .filter(Boolean);
}

// Helper: Justified Paragraph with 1.5 line spacing and first line indent (1.27 cm = 720 twips)
function createBodyParagraph(text: string, indent: boolean = true): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: indent ? { firstLine: 720 } : undefined,
    spacing: { before: 60, after: 120, line: LINE_SPACING },
    children: createAcademicRuns(text, { size: SIZE_BODY }),
  });
}

// Helper: Numbered / Bullet list item with hanging indent (auto-strip duplicate leading prefix)
function createListItem(numberPrefix: string, text: string): Paragraph {
  const stripped = String(text || '')
    .trim()
    .replace(/^(?:\d+\.\s+|[-•*]\s+|[a-z]\.\s+)/i, '')
    .trim();
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { left: 720, hanging: 360 },
    spacing: { before: 50, after: 80, line: LINE_SPACING },
    children: [
      new TextRun({
        text: numberPrefix + ' ',
        bold: true,
        font: FONT_NAME,
        size: SIZE_BODY,
      }),
      ...createAcademicRuns(stripped, { size: SIZE_BODY }),
    ],
  });
}

// Helper: Scientific hierarchical sub-item (Level 3: a., b., c... with bold label and justified body)
function createScientificSubItem(letterPrefix: string, label: string, value: string): Paragraph {
  const cleanVal = String(value || '')
    .trim()
    .replace(/^(Tujuan|Sasaran|Waktu Pelaksanaan|Waktu|Penanggung Jawab|PIC)\s*:\s*/i, '')
    .trim();
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    indent: { left: 720, hanging: 360 },
    spacing: { before: 30, after: 40, line: LINE_SPACING },
    children: [
      new TextRun({
        text: `${letterPrefix} `,
        bold: true,
        font: FONT_NAME,
        size: SIZE_BODY,
      }),
      new TextRun({
        text: `${label}: `,
        bold: true,
        font: FONT_NAME,
        size: SIZE_BODY,
      }),
      ...createAcademicRuns(cleanVal, { size: SIZE_BODY }),
    ],
  });
}

// Helper: BAB Heading (Centered, Bold, Uppercase, single Heading 1 with line break so Word TOC shows "BAB I PENDAHULUAN")
function createBabHeader(babRoman: string, babTitle: string): Paragraph[] {
  const cleanTitle = cleanMarkdownSymbols(babTitle).replace(/^BAB\s+[IVX]+\s*[:.-]?\s*/i, '').trim();
  return [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 120, after: 240, line: 280 },
      children: [
        new TextRun({
          text: `BAB ${babRoman}`,
          bold: true,
          font: FONT_NAME,
          size: SIZE_BAB_HEADER,
          color: '0F172A',
        }),
        new TextRun({
          text: cleanTitle.toUpperCase(),
          break: 1,
          bold: true,
          font: FONT_NAME,
          size: SIZE_BAB_HEADER,
          color: '0F172A',
        }),
      ],
    }),
  ];
}

// Helper: Sub-heading (A. Latar Belakang, etc. — auto-strip duplicate "A. " / "1. " prefix + Heading 2 + keepNext)
function createSubHeader(code: string, title: string): Paragraph {
  const cleanTitle = cleanMarkdownSymbols(title)
    .replace(/^[A-Z]\.\s+/i, '')
    .replace(/^\d+\.\s+/, '')
    .trim();
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    alignment: AlignmentType.LEFT,
    keepNext: true,
    spacing: { before: 220, after: 100 },
    children: [
      new TextRun({
        text: `${code}. `,
        bold: true,
        font: FONT_NAME,
        size: SIZE_SUB_HEADER,
        color: '0F172A',
      }),
      ...createAcademicRuns(cleanTitle, { bold: true, size: SIZE_SUB_HEADER, color: '0F172A' }),
    ],
  });
}

// Helper: Page Break
function createPageBreak(): Paragraph {
  return new Paragraph({
    children: [],
    pageBreakBefore: true,
  });
}

// Helper: Uniform TableCell with print-readable margins and exact DXA widths for Microsoft Word
const PORTRAIT_TABLE_WIDTH_TWIPS = 7938;   // A4 Portrait (210mm) - 4cm left - 3cm right = 140mm
const LANDSCAPE_TABLE_WIDTH_TWIPS = 13436; // A4 Landscape (297mm) - 3cm left - 3cm right = 237mm

function pctWidthsToDxa(colPercents: number[], totalTwips: number = PORTRAIT_TABLE_WIDTH_TWIPS): number[] {
  const widths = colPercents.map(p => Math.round((totalTwips * p) / 100));
  const diff = totalTwips - widths.reduce((a, b) => a + b, 0);
  if (widths.length > 0 && diff !== 0) {
    widths[widths.length - 1] += diff;
  }
  return widths;
}

function createFixedTable(
  colPercents: number[],
  rows: TableRow[],
  borders: any,
  totalTwips: number = PORTRAIT_TABLE_WIDTH_TWIPS
): Table {
  const colWidths = pctWidthsToDxa(colPercents, totalTwips);
  return new Table({
    width: { size: totalTwips, type: WidthType.DXA },
    columnWidths: colWidths,
    layout: TableLayoutType.FIXED,
    alignment: AlignmentType.LEFT,
    borders,
    rows,
  });
}

// Mencegah Microsoft Word menggabungkan dua <w:tbl> yang bersebelahan langsung
function createTableSpacer(before: number = 100, after: number = 100): Paragraph {
  return new Paragraph({
    spacing: { before, after },
    children: [],
  });
}

interface TableCellOptions {
  width: number;
  totalTwips?: number;
  text?: string;
  bold?: boolean;
  italics?: boolean;
  size?: number;
  color?: string;
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  shading?: string;
  vAlign?: 'top' | 'center' | 'bottom';
  margins?: { top: number; bottom: number; left: number; right: number };
  colSpan?: number;
  rowSpan?: number;
  children?: Paragraph[];
}

function createStyledTableCell(opts: TableCellOptions): TableCell {
  const cellMargins = opts.margins || { top: 70, bottom: 70, left: 85, right: 85 };
  const fontSize = Math.max(16, opts.size || SIZE_TABLE);
  const totalTwips = opts.totalTwips || PORTRAIT_TABLE_WIDTH_TWIPS;
  const cellWidthDxa = Math.round((totalTwips * opts.width) / 100);
  const cellChildren = opts.children || [
    new Paragraph({
      alignment: opts.align || AlignmentType.LEFT,
      spacing: { before: 20, after: 20, line: 260 },
      children: opts.text !== undefined
        ? createAcademicRuns(opts.text, {
          bold: opts.bold,
          italics: opts.italics,
          size: fontSize,
          color: opts.color,
        })
        : [],
    }),
  ];

  return new TableCell({
    width: { size: cellWidthDxa, type: WidthType.DXA },
    columnSpan: opts.colSpan,
    rowSpan: opts.rowSpan,
    shading: opts.shading ? { fill: opts.shading, type: ShadingType.CLEAR } : undefined,
    verticalAlign: opts.vAlign || VerticalAlign.CENTER,
    margins: cellMargins,
    children: cellChildren,
  });
}

function buildTemplateSpecificLampiran(templateId: string, meta: any, tahun: string): (Paragraph | Table)[] {
  const elements: (Paragraph | Table)[] = [];
  const isPurwakartaDoc = isPurwakartaRegion(meta?.kota || meta?.kabupaten, meta?.region_profile);

  if (templateId === 'kokurikuler-p5' || templateId === 'kokurikuler-profil-lulusan') {
    // Lampiran 2: Rubrik 8 Dimensi Profil Lulusan
    elements.push(
      new Paragraph({
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 2: RUBRIK ASESMEN AUTENTIK 8 DIMENSI PROFIL LULUSAN (SK BSKAP NO. 058/H/KR/2025)',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Format rubrik asesmen autentik 3 tahapan perkembangan berikut digunakan oleh pendidik/fasilitator untuk memetakan capaian dimensi dan subdimensi Profil Lulusan murid sepanjang kegiatan kokurikuler:'
      )
    );

    const rubrikHeader = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 28, text: 'Dimensi & Subdimensi Sasaran', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 22, text: 'Berkembang (Menuju Standar)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 16 }),
        createStyledTableCell({ width: 22, text: 'Cakap (Standar Kelulusan / SKL)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 16 }),
        createStyledTableCell({ width: 22, text: 'Mahir (Melampaui Standar)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 16 }),
      ],
    });

    const rubrikData = [
      {
        no: 1,
        dimensi: 'Keimanan & Ketakwaan (Hubungan dengan Alam)',
        berkembang: 'Menunjukkan pemahaman tentang pentingnya menjaga kebersihan lingkungan dengan bimbingan.',
        cakap: 'Membiasakan menjaga kebersihan lingkungan dan kelestarian alam secara konsisten dan mandiri.',
        mahir: 'Menjadi contoh bagi teman dalam kepedulian lingkungan serta berinisiatif menjaga kelestarian alam.',
      },
      {
        no: 2,
        dimensi: 'Kewargaan (Kewargaan Lokal & Nasional)',
        berkembang: 'Mengenal aturan dan norma sosial yang berlaku di lingkungan keluarga, sekolah, dan masyarakat.',
        cakap: 'Menaati aturan sosial dan berperilaku sesuai norma kebangsaan secara konsisten.',
        mahir: 'Menaati aturan serta mengajak teman sebaya mematuhi tata tertib dan bangga beridentitas Indonesia.',
      },
      {
        no: 3,
        dimensi: 'Penalaran Kritis (Penyelesaian Masalah)',
        berkembang: 'Menyelesaikan masalah sederhana dan menghasilkan solusi namun masih kurang tepat.',
        cakap: 'Menyelesaikan masalah sederhana dan menghasilkan solusi yang tepat sesuai konteks kegiatan.',
        mahir: 'Mengidentifikasi masalah, menghasilkan solusi inovatif yang tepat, serta merefleksikan prosesnya.',
      },
      {
        no: 4,
        dimensi: 'Kreativitas (Gagasan Baru & Karya)',
        berkembang: 'Membuat tindakan atau karya sederhana yang kreatif dengan meniru contoh fasilitator.',
        cakap: 'Membuat karya sederhana yang kreatif dengan memadukan berbagai ide sesuai minatnya.',
        mahir: 'Membuat karya inovatif berdampak nyata serta mampu mengapresiasi dan mengkritisi karya secara konstruktif.',
      },
      {
        no: 5,
        dimensi: 'Kolaborasi (Kerja Sama & Berbagi)',
        berkembang: 'Mulai bekerja sama dengan teman sebaya dalam kelompok dengan bimbingan dan arahan guru.',
        cakap: 'Bekerjasama dengan teman, membagi tugas secara adil, dan bertanggung jawab atas hasil tim.',
        mahir: 'Membangun koordinasi tim yang efektif, menjaga kekompakan, dan mendorong tercapainya tujuan kelompok.',
      },
      {
        no: 6,
        dimensi: 'Kemandirian (Bertanggung Jawab)',
        berkembang: 'Melakukan upaya mencapai target tugas kokurikuler sesuai arahan yang diberikan guru.',
        cakap: 'Menetapkan target kerja mandiri dan berusaha menuntaskan tugas kelompok tepat waktu.',
        mahir: 'Menetapkan tujuan belajar mandiri, tuntas mengerjakannya, dan bertanggung jawab penuh atas hasilnya.',
      },
      {
        no: 7,
        dimensi: 'Kesehatan (Pola Hidup Bersih & Lingkungan)',
        berkembang: 'Mengenal kebiasaan hidup bersih dan pentingnya menjaga kebersihan tempat kegiatan.',
        cakap: 'Membiasakan hidup bersih dan berperan aktif memilah sampah di area kegiatan sekolah.',
        mahir: 'Menjadi teladan hidup sehat, menginisiasi kebersihan lingkungan, dan menjaga kebugaran tim.',
      },
      {
        no: 8,
        dimensi: 'Komunikasi (Menyimak & Berbicara)',
        berkembang: 'Menyimak instruksi kegiatan dan menyampaikan pendapat sederhana namun belum terstruktur.',
        cakap: 'Menyampaikan gagasan kelompok dengan lafal jelas, runtut, santun, dan menanggapi pertanyaan secara tepat.',
        mahir: 'Mempresentasikan hasil karya secara percaya diri, persuasif, komunikatif, dan memfasilitasi diskusi tim.',
      },
    ];

    const rubrikRows = rubrikData.map(r => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(r.no), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 28, text: r.dimensi, bold: true, size: 16 }),
        createStyledTableCell({ width: 22, text: r.berkembang, size: 15 }),
        createStyledTableCell({ width: 22, text: r.cakap, size: 15 }),
        createStyledTableCell({ width: 22, text: r.mahir, size: 15 }),
      ],
    }));

    elements.push(
      createFixedTable([6, 28, 22, 22, 22], [rubrikHeader, ...rubrikRows], borderLight)
    );

    // Lampiran 3: Lembar Refleksi Diri Kokurikuler
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: LEMBAR REFLEKSI DIRI MURID (KOKURIKULER PROFIL LULUSAN)',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Lembar refleksi ini diisi oleh setiap murid pada akhir gelaran aksi kegiatan kokurikuler untuk mengevaluasi pemahaman bermakna dan kontribusi belajarnya:'
      )
    );

    const refHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 54, text: 'Pernyataan Refleksi Murid', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 10, text: 'Sangat Setuju', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 14 }),
        createStyledTableCell({ width: 10, text: 'Setuju', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 14 }),
        createStyledTableCell({ width: 10, text: 'Ragu-ragu', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 14 }),
        createStyledTableCell({ width: 10, text: 'Tidak Setuju', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 14 }),
      ],
    });

    const refQuestions = [
      'Saya memahami tujuan dan kebermanfaatan tema projek ini bagi diri dan lingkungan.',
      'Saya aktif terlibat dan membagi tugas secara adil bersama teman satu kelompok.',
      'Saya berani mengemukakan ide dan mendengarkan masukan dari anggota kelompok lain.',
      'Saya bangga dengan produk/aksi nyata yang dihasilkan oleh kelompok saya.',
      'Saya bertekad melanjutkan kebiasaan positif yang dipelajari selama projek di kehidupan sehari-hari.',
    ];

    const refRows = refQuestions.map((q, idx) => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(idx + 1), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 54, text: q, size: 16 }),
        createStyledTableCell({ width: 10, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 10, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 10, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 10, text: '○', align: AlignmentType.CENTER, size: 16 }),
      ],
    }));

    elements.push(
      createFixedTable([6, 54, 10, 10, 10, 10], [refHeaders, ...refRows], borderLight)
    );

  } else if (templateId === '7kaih') {
    // Lampiran 2: Jurnal 7 KAIH (+ 7 Poé Atikan khusus Purwakarta)
    const dayHeader = (day: string, sub?: string) => createStyledTableCell({
      width: 8,
      align: AlignmentType.CENTER,
      shading: 'F1F5F9',
      margins: { top: 50, bottom: 50, left: 25, right: 25 },
      children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: sub
          ? [new TextRun({ text: day, bold: true, font: FONT_NAME, size: 17 }), new TextRun({ text: sub, italics: true, font: FONT_NAME, size: 15, color: '475569', break: 1 })]
          : [new TextRun({ text: day, bold: true, font: FONT_NAME, size: 17 })],
      })],
    });

    elements.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: isPurwakartaDoc
              ? 'LAMPIRAN 2: JURNAL MINGGUAN 7 KEBIASAAN ANAK INDONESIA HEBAT (7 KAIH) & 7 POÉ ATIKAN'
              : 'LAMPIRAN 2: JURNAL MINGGUAN 7 KEBIASAAN ANAK INDONESIA HEBAT (7 KAIH)',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        isPurwakartaDoc
          ? 'Format instrumen berikut memadukan 7 Kebiasaan Anak Indonesia Hebat dengan kearifan lokal 7 Poé Atikan Purwakarta Istimewa sebagai sarana kendali habituasi harian murid:'
          : 'Format instrumen berikut digunakan sebagai sarana kendali habituasi harian 7 Kebiasaan Anak Indonesia Hebat bagi murid di sekolah dan di rumah:'
      )
    );

    const jurnalHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: SIZE_TABLE }),
        createStyledTableCell({ width: 34, text: isPurwakartaDoc ? 'Fokus Pembiasaan (7 KAIH & 7 Poé Atikan)' : 'Fokus Pembiasaan (7 KAIH Nasional)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: SIZE_TABLE }),
        dayHeader('Sen', isPurwakartaDoc ? 'Ajeg' : undefined),
        dayHeader('Sel', isPurwakartaDoc ? 'Mapag' : undefined),
        dayHeader('Rab', isPurwakartaDoc ? 'Maneuh' : undefined),
        dayHeader('Kam', isPurwakartaDoc ? 'Nyanding' : undefined),
        dayHeader('Jum', isPurwakartaDoc ? 'Nyucikeun' : undefined),
        createStyledTableCell({ width: 20, text: 'Catatan & Paraf Guru', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: SIZE_TABLE }),
      ],
    });

    const kaihRows = isPurwakartaDoc
      ? [
          'Bangun Pagi Mandiri (Senin Ajeg Nusantara)',
          'Beribadah Tepat Waktu & Khusyuk (Jumat Nyucikeun Diri)',
          'Berolahraga Teratur & Senam Anak Indonesia Hebat (Selasa Mapag Buana)',
          'Makan Sehat dan Bergizi Seimbang (Kamis Nyanding Wawangi)',
          'Gemar Belajar & Membaca 15 Menit (Rabu Maneuh di Sunda)',
          'Bermasyarakat, Gotong Royong & Peduli Lingkungan (TdBA Karakter)',
          'Tidur Cepat & Istirahat Teratur (Sabtu–Minggu Betah di Imah)',
        ]
      : [
          'Bangun Pagi Mandiri dan Persiapan Sekolah Tepat Waktu',
          'Beribadah Tepat Waktu dan Khusyuk Sesuai Keyakinan',
          'Berolahraga Teratur & Senam Anak Indonesia Hebat',
          'Makan Sehat dan Bergizi Seimbang (Bekal & Air Putih)',
          'Gemar Belajar & Membaca Mandiri Minimal 15 Menit',
          'Bermasyarakat, Gotong Royong & Peduli Lingkungan Sekolah',
          'Tidur Cepat & Istirahat Teratur Bersama Keluarga',
        ];

    const kaihTableRows = kaihRows.map((kb, idx) => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(idx + 1), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 34, text: kb, size: 15 }),
        createStyledTableCell({ width: 8, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 8, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 8, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 8, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 8, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 20, text: 'Paraf: .........', align: AlignmentType.CENTER, size: 14 }),
      ],
    }));

    elements.push(
      createFixedTable([6, 34, 8, 8, 8, 8, 8, 20], [jurnalHeaders, ...kaihTableRows], borderLight),
      new Paragraph({
        spacing: { before: 120, after: 180 },
        children: [
          new TextRun({
            text: 'Petunjuk: Berikan tanda centang (✓) pada hari anak mempraktikkan kebiasaan secara mandiri. Paraf orang tua dibubuhkan setiap akhir pekan.',
            italics: true,
            font: FONT_NAME,
            size: 16,
            color: '64748B',
          }),
        ],
      })
    );

    // Lampiran 3: Lembar Observasi Supervisi (Format Kosong Siap Isi untuk Wali Kelas / KS / Pengawas)
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: LEMBAR OBSERVASI DAN MONITORING SUPERVISI PEMBIASAAN MURID',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Instrumen ini digunakan dalam supervisi berkala oleh Wali Kelas, Kepala Sekolah, dan Pengawas Pembina untuk mencatat temuan lapangan aktual serta merumuskan rencana tindak lanjut pembiasaan positif:',
        false
      ),
      new Paragraph({
        spacing: { before: 40, after: 120 },
        children: [
          new TextRun({
            text: 'Hari/Tanggal : ......................................   Kelas/Semester : ........................   Observer : ......................................',
            font: FONT_NAME,
            size: SIZE_TABLE,
          }),
        ],
      })
    );

    const supHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 28, text: 'Aspek Observasi Karakter', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: SIZE_TABLE }),
        createStyledTableCell({ width: 20, text: 'Keterlaksanaan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: SIZE_TABLE }),
        createStyledTableCell({ width: 27, text: 'Fakta & Temuan Lapangan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: SIZE_TABLE }),
        createStyledTableCell({ width: 25, text: 'Rencana Tindak Lanjut', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: SIZE_TABLE }),
      ],
    });

    const supAspectsData = [
      '1. Ketertiban & Pembiasaan 5S di Gerbang Sekolah',
      '2. Konsistensi Pengisian Jurnal 7 KAIH Mandiri',
      '3. Keterlibatan & Kolaborasi Orang Tua Setiap Pekan',
      '4. Iklim Kelas Kondusif & Pencegahan Perundungan',
    ];

    const supRows = supAspectsData.map(aspek => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 28, text: aspek, bold: true, size: SIZE_TABLE }),
        createStyledTableCell({
          width: 20,
          children: [
            new Paragraph({ spacing: { before: 20, after: 20 }, children: [new TextRun({ text: '[  ] Sangat Baik', font: FONT_NAME, size: 16 })] }),
            new Paragraph({ spacing: { before: 20, after: 20 }, children: [new TextRun({ text: '[  ] Baik', font: FONT_NAME, size: 16 })] }),
            new Paragraph({ spacing: { before: 20, after: 20 }, children: [new TextRun({ text: '[  ] Perlu Pembinaan', font: FONT_NAME, size: 16 })] }),
          ],
        }),
        createStyledTableCell({
          width: 27,
          children: [
            new Paragraph({ spacing: { before: 40, after: 40 }, children: [new TextRun({ text: '..............................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
            new Paragraph({ spacing: { before: 40, after: 40 }, children: [new TextRun({ text: '..............................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
          ],
        }),
        createStyledTableCell({
          width: 25,
          children: [
            new Paragraph({ spacing: { before: 40, after: 40 }, children: [new TextRun({ text: '..........................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
            new Paragraph({ spacing: { before: 40, after: 40 }, children: [new TextRun({ text: '..........................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
          ],
        }),
      ],
    }));

    elements.push(
      createFixedTable([28, 20, 27, 25], [supHeaders, ...supRows], borderLight)
    );

  } else if (templateId === 'hari-belajar-guru') {
    // Lampiran 2: Jurnal Refleksi Kombel
    elements.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 2: JURNAL REFLEKSI KOMUNITAS BELAJAR (KOMBEL) GURU',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Instrumen siklus inkuiri Komunitas Belajar guru dalam mendiagnosis kebutuhan belajar murid, berbagi praktik baik, dan evaluasi pengajaran:',
        false
      )
    );

    const kombelHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 22, text: 'Tahapan Siklus Kombel', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 26, text: 'Fokus Topik Pembelajaran', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 34, text: 'Temuan Masalah & Solusi Disepakati', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 12, text: 'PIC / RTL', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const kombelData = [
      { no: 1, siklus: 'Siklus 1: Rencanakan (Plan)', topik: 'Diferensiasi Pembelajaran & Asesmen Awal', solusi: 'Murid memiliki rentang kesiapan beragam; guru menyiapkan scaffolding materi bertingkat.', pic: 'Tim Guru Fase' },
      { no: 2, siklus: 'Siklus 2: Terapkan (Do)', topik: 'Pemanfaatan Media Visual Interaktif & AI', solusi: 'Meningkatkan antusiasme dan pemahaman konsep sains/matematika secara konkret.', pic: 'Guru Penggerak' },
      { no: 3, siklus: 'Siklus 3: Evaluasi (Check)', topik: 'Analisis Hasil Formatif & Penilaian Karakter', solusi: 'Mendeteksi miskonsepsi dasar membaca pemahaman dan numerasi soal cerita.', pic: 'Semua Guru' },
      { no: 4, siklus: 'Siklus 4: Refleksi (Act)', topik: 'Penyusunan Praktik Baik & Modifikasi Modul', solusi: 'Menyusun bank soal reflektif dan modul ajar yang lebih ramah gaya belajar anak.', pic: 'Koord. Kurikulum' },
    ];

    const kombelRows = kombelData.map(k => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(k.no), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 22, text: k.siklus, bold: true, size: 16 }),
        createStyledTableCell({ width: 26, text: k.topik, size: 16 }),
        createStyledTableCell({ width: 34, text: k.solusi, size: 16 }),
        createStyledTableCell({ width: 12, text: k.pic, align: AlignmentType.CENTER, size: 16 }),
      ],
    }));

    elements.push(
      createFixedTable([6, 22, 26, 34, 12], [kombelHeaders, ...kombelRows], borderLight)
    );

    // Lampiran 3: Daftar Hadir (10 Baris Guru) & Blok Notula + RTL Siap Fotokopi
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: FORMAT DAFTAR HADIR DAN NOTULA SESI HARI BELAJAR GURU (HBG)',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Format daftar hadir dan notula pertemuan rutin Komunitas Belajar (Kombel) sebagai bukti fisik keterlaksanaan sesi Hari Belajar Guru:',
        false
      ),
      new Paragraph({
        spacing: { before: 40, after: 120 },
        children: [
          new TextRun({
            text: 'Hari/Tanggal : ......................................   Waktu : ................................   Topik Sesi : ................................................',
            font: FONT_NAME,
            size: SIZE_TABLE,
          }),
        ],
      })
    );

    const hadirHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 7, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 35, text: 'Nama Pendidik / NIP', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 22, text: 'Jabatan / Kelas', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 18, text: 'Peran Sesi', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 18, text: 'Tanda Tangan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const sampleHadir = Array.from({ length: 10 }, (_, i) => i + 1);
    const hadirRows = sampleHadir.map(n => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 7, text: String(n), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 35, text: '' }),
        createStyledTableCell({ width: 22, text: '' }),
        createStyledTableCell({ width: 18, text: '' }),
        createStyledTableCell({ width: 18, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([7, 35, 22, 18, 18], [hadirHeaders, ...hadirRows], borderLight),
      new Paragraph({
        keepNext: true,
        spacing: { before: 220, after: 80 },
        children: [
          new TextRun({
            text: 'NOTULA & RENCANA TINDAK LANJUT (RTL) SESI KOMUNITAS BELAJAR',
            bold: true,
            font: FONT_NAME,
            size: SIZE_TABLE,
          }),
        ],
      }),
      createFixedTable(
        [30, 70],
        [
          new TableRow({
            cantSplit: true,
            children: [
              createStyledTableCell({ width: 30, text: 'Fasilitator / Pemantik', bold: true, shading: 'F8FAFC', size: 16 }),
              createStyledTableCell({ width: 70, text: '....................................................................................', size: 16 }),
            ],
          }),
          new TableRow({
            cantSplit: true,
            children: [
              createStyledTableCell({ width: 30, text: 'Ringkasan Diskusi & Praktik Baik', bold: true, shading: 'F8FAFC', size: 16 }),
              createStyledTableCell({
                width: 70,
                children: [
                  new Paragraph({ spacing: { before: 30, after: 30 }, children: [new TextRun({ text: '....................................................................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
                  new Paragraph({ spacing: { before: 30, after: 30 }, children: [new TextRun({ text: '....................................................................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
                ],
              }),
            ],
          }),
          new TableRow({
            cantSplit: true,
            children: [
              createStyledTableCell({ width: 30, text: 'Kesepakatan Aksi di Kelas (RTL)', bold: true, shading: 'F8FAFC', size: 16 }),
              createStyledTableCell({
                width: 70,
                children: [
                  new Paragraph({ spacing: { before: 30, after: 30 }, children: [new TextRun({ text: '....................................................................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
                  new Paragraph({ spacing: { before: 30, after: 30 }, children: [new TextRun({ text: '....................................................................................', color: '64748B', font: FONT_NAME, size: 16 })] }),
                ],
              }),
            ],
          }),
          new TableRow({
            cantSplit: true,
            children: [
              createStyledTableCell({ width: 30, text: 'Jadwal & Agenda Sesi Berikutnya', bold: true, shading: 'F8FAFC', size: 16 }),
              createStyledTableCell({ width: 70, text: '....................................................................................', size: 16 }),
            ],
          }),
        ],
        borderLight
      )
    );

  } else if (templateId === 'literasi') {
    const fokusLiterasiRaw = Array.isArray(meta?.spesifik_input?.fokus)
      ? meta.spesifik_input.fokus.join(', ')
      : String(meta?.spesifik_input?.fokus || '');
    const isSelasaPagi = /selasa|20\s*[-–]\s*30|membaca bersama/i.test(fokusLiterasiRaw);
    // Lampiran 2: Jurnal Membaca Murid
    elements.push(
      new Paragraph({
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: isSelasaPagi
              ? 'LAMPIRAN 2: JURNAL MEMBACA MURID (PEMBIASAAN LITERASI SELASA PAGI & POHON GEULIS)'
              : 'LAMPIRAN 2: JURNAL MEMBACA HARIAN MURID (POHON GEULIS LITERASI)',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        isSelasaPagi
          ? 'Kartu kendali kegiatan Pembiasaan Literasi Selasa Pagi (membaca bersama 20–30 menit sebelum jam pelajaran dimulai) serta pemanfaatan pojok baca kelas:'
          : 'Kartu kendali membaca sebelum pelajaran dimulai dan pemanfaatan pojok baca kelas:'
      )
    );

    const litHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 16, text: 'Hari / Tanggal', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 30, text: 'Judul Buku & Pengarang', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 12, text: 'Hal. Dibaca', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 24, text: 'Nilai Moral / Budi Pekerti', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 12, text: 'Paraf Guru', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const litSampleRows = [1, 2, 3, 4, 5].map(idx => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(idx), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 16, text: '' }),
        createStyledTableCell({ width: 30, text: '' }),
        createStyledTableCell({ width: 12, text: '' }),
        createStyledTableCell({ width: 24, text: '' }),
        createStyledTableCell({ width: 12, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([6, 16, 30, 12, 24, 12], [litHeaders, ...litSampleRows], borderLight)
    );

    // Lampiran 3: Rubrik Asesmen Literasi
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: RUBRIK ASESMEN KEMAMPUAN RESENSI & PRESENTASI BACAAN MURID',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Format penilaian saat kegiatan berbagi intisari buku cerita di hadapan rekan sekelas / festival literasi:'
      )
    );

    const rubLitHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 25, text: 'Aspek Keterampilan Literasi', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 25, text: 'Kriteria Sangat Baik (SB)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 25, text: 'Kriteria Berkembang (B)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 25, text: 'Catatan & Rekomendasi Guru', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const rubLitRowsData = [
      { aspek: '1. Kelancaran & Keberanian Bercerita', sb: 'Menyampaikan alur cerita secara runtut, ekspresif, dan percaya diri tinggi.', b: 'Menceritakan garis besar cerita dengan bimbingan dan arahan sesekali.' },
      { aspek: '2. Pemahaman Isi & Watak Tokoh', sb: 'Menganalisis konflik utama serta watak tokoh secara tepat dan mendalam.', b: 'Menyebutkan nama-nama tokoh dan alur sederhana secara umum.' },
      { aspek: '3. Penerapan Pesan Budi Pekerti', sb: 'Mampu menghubungkan hikmah bacaan ke dalam teladan perilaku sehari-hari.', b: 'Menyebutkan pesan moral cerita namun belum mengaitkannya ke diri sendiri.' },
    ];

    const rubLitRows = rubLitRowsData.map(r => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 25, text: r.aspek, bold: true, size: 16 }),
        createStyledTableCell({ width: 25, text: r.sb, size: 14 }),
        createStyledTableCell({ width: 25, text: r.b, size: 14 }),
        createStyledTableCell({ width: 25, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([25, 25, 25, 25], [rubLitHeaders, ...rubLitRows], borderLight)
    );

  } else if (templateId === 'uks') {
    // Lampiran 2: Skrining UKS
    elements.push(
      new Paragraph({
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 2: FORMAT SKRINING KESEHATAN BERKALA MURID',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Format rekam pemeriksaan kesehatan fisik sederhana murid berkala bekerja sama dengan Puskesmas:'
      )
    );

    const uksHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 24, text: 'Nama Murid', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 18, text: 'TB (cm) / BB (kg)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 16, text: 'Status Gizi', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 20, text: 'Kesehatan Gigi & Mata', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 16, text: 'Catatan / Rujukan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const uksSampleRows = [1, 2, 3, 4, 5].map(n => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(n), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 24, text: '' }),
        createStyledTableCell({ width: 18, text: '' }),
        createStyledTableCell({ width: 16, text: '' }),
        createStyledTableCell({ width: 20, text: '' }),
        createStyledTableCell({ width: 16, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([6, 24, 18, 16, 20, 16], [uksHeaders, ...uksSampleRows], borderLight)
    );

    // Lampiran 3: Kontrol Kantin & Sanitasi
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: LEMBAR INSPEKSI KESEHATAN LINGKUNGAN & KANTIN SEHAT SEKOLAH',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Instrumen audit berkala higienitas lingkungan sekolah, sanitasi jamban, dan makanan kantin:'
      )
    );

    const sanitasiHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 28, text: 'Komponen Lingkungan Sehat', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 42, text: 'Standar Kelayakan UKS', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 20, text: 'Hasil Temuan Lapangan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 10, text: 'Status', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const sanRowsData = [
      { komp: '1. Sarana Cuci Tangan Pakai Sabun (CTPS)', std: 'Air bersih mengalir lancar, sabun cuci tangan selalu tersedia di depan tiap ruang kelas.' },
      { komp: '2. Sanitasi Jamban / Kamar Mandi Murid', std: 'Kering, bersih, tidak berbau, tersedia air bersih cukup, terpisah murid laki-laki dan perempuan.' },
      { komp: '3. Higienitas Makanan Kantin Sekolah', std: 'Makanan tertutup rapat, bergizi seimbang, bebas bahan pengawet/pewarna sintetis berbahaya.' },
      { komp: '4. Pengelolaan Wadah Sampah Tertutup', std: 'Tersedia tempat sampah pilah tertutup dan dilakukan pengosongan berkala setiap hari.' },
    ];

    const sanRows = sanRowsData.map(s => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 28, text: s.komp, bold: true, size: 16 }),
        createStyledTableCell({ width: 42, text: s.std, size: 14 }),
        createStyledTableCell({ width: 20, text: '' }),
        createStyledTableCell({ width: 10, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([28, 42, 20, 10], [sanitasiHeaders, ...sanRows], borderLight)
    );

  } else if (templateId === 'adiwiyata') {
    // Lampiran 2: Monitoring PBLHS (+ TdBA khusus Purwakarta)
    elements.push(
      new Paragraph({
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: isPurwakartaDoc
              ? 'LAMPIRAN 2: LEMBAR MONITORING AKSI PBLHS & TATANEN DI BALE ATIKAN (TdBA)'
              : 'LAMPIRAN 2: LEMBAR MONITORING AKSI GERAKAN PBLHS & SEKOLAH ADIWIYATA',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Instrumen pemantauan aksi peduli lingkungan hidup, budidaya kebun organik, dan konservasi alam berbasis kearifan lokal:'
      )
    );

    const adwHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 24, text: 'Area Aksi Lingkungan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 36, text: 'Indikator Keterlaksanaan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 20, text: 'Kondisi Lapangan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 14, text: 'RTL Perawatan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const adwRowsData = [
      { no: 1, area: 'Kebersihan, Fungsi Sanitasi & Drainase', ind: 'Jamban, tempat cuci tangan, drainase, dan ruang kelas bersih, bebas genangan, serta terawat harian.' },
      { no: 2, area: 'Pengelolaan Sampah 3R & Reduksi Plastik', ind: 'Pemilahan sampah organik/anorganik/residu berjalan rutin serta budaya tumbler & wadah bekal ulang (Zero Waste).' },
      { no: 3, area: isPurwakartaDoc ? 'Penanaman Pohon & Kebun TdBA Organik' : 'Penanaman Pohon & Kebun Sekolah', ind: 'Penanaman pohon peneduh, sayur organik, tanaman obat (TOGA), dan pemupukan kompos mandiri terawat.' },
      { no: 4, area: 'Konservasi Air (Biopori & Hemat Air)', ind: 'Pemanfaatan lubang biopori/sumur resapan, pemeliharaan kran air, dan kebiasaan mematikan air setelah dipakai.' },
      { no: 5, area: 'Konservasi Energi (Hemat Listrik)', ind: 'Optimalisasi pencahayaan/ventilasi alami ruang kelas dan disiplin mematikan lampu/perangkat listrik tak terpakai.' },
      { no: 6, area: 'Inovasi PRLH & Kampanye Lingkungan', ind: 'Karya daur ulang murid, integrasi PRLH dalam pembelajaran, serta pelibatan orang tua/mitra lingkungan.' },
    ];

    const adwRows = adwRowsData.map(a => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(a.no), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 24, text: a.area, bold: true, size: 16 }),
        createStyledTableCell({ width: 36, text: a.ind, size: 14 }),
        createStyledTableCell({ width: 20, text: '' }),
        createStyledTableCell({ width: 14, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([6, 24, 36, 20, 14], [adwHeaders, ...adwRows], borderLight)
    );

    // Lampiran 3: Formulir Kosong Siap Isi Inventarisasi Sampah
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: FORMULIR INVENTARISASI REDUKSI TIMBULAN SAMPAH SEKOLAH',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Formulir pencatatan aktual volume dan pengolahan timbulan sampah satuan pendidikan setiap pekan (siap diisi oleh Pokja Lingkungan):'
      )
    );

    const sampahHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 30, text: 'Kategori Sampah Sekolah', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 20, text: 'Volume Aktual / Pekan (Kg)', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 32, text: 'Metode Pengolahan / Reduksi', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 18, text: 'Penanggung Jawab', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const sampahData = [
      { kat: '1. Sampah Organik (Daun & Sisa Makanan)', met: isPurwakartaDoc ? 'Diolah menjadi kompos organik kebun TdBA' : 'Diolah menjadi pupuk kompos kebun sekolah', pic: 'Pokja Kompos' },
      { kat: '2. Kertas & Kardus Bekas', met: 'Dikumpulkan di Bank Sampah untuk didaur ulang', pic: 'Pokja Bank Sampah' },
      { kat: '3. Botol & Kemasan Plastik', met: 'Reduksi lewat budaya tumbler & wadah bekal ulang', pic: 'Seluruh Pendidik' },
      { kat: '4. Residu / Lainnya', met: 'Ditampung tertutup & diangkut berkala ke TPS', pic: 'Petugas Kebersihan' },
    ];

    const sampahRows = sampahData.map(s => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 30, text: s.kat, bold: true, size: 16 }),
        createStyledTableCell({ width: 20, text: '......... Kg', align: AlignmentType.CENTER, size: 14 }),
        createStyledTableCell({ width: 32, text: s.met, size: 14 }),
        createStyledTableCell({ width: 18, text: s.pic, size: 14 }),
      ],
    }));

    elements.push(
      createFixedTable([30, 20, 32, 18], [sampahHeaders, ...sampahRows], borderLight)
    );

  } else if (templateId === 'keagamaan') {
    // Lampiran 2: Buku Mutaba'ah Ibadah Harian
    elements.push(
      new Paragraph({
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: "LAMPIRAN 2: BUKU KENDALI IBADAH HARIAN MURID (MUTABA'AH YAUMIYAH)",
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Instrumen pemantauan ibadah wajib, sholat dhuha, tadarus Al-Qur’an / surat pendek, dan amal sholeh harian murid:'
      )
    );

    const relHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 16, text: 'Hari / Tanggal', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 28, text: 'Sholat Fardhu 5 Waktu', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 14, text: 'Sholat Dhuha', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 22, text: 'Tadarus / Hafalan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 14, text: 'Paraf Ortu', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const relSampleRows = [1, 2, 3, 4, 5].map(idx => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(idx), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 16, text: '' }),
        createStyledTableCell({ width: 28, text: 'Sub / Dzu / Ash / Mag / Isy', align: AlignmentType.CENTER, color: '94A3B8', size: 14 }),
        createStyledTableCell({ width: 14, text: '○', align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 22, text: '' }),
        createStyledTableCell({ width: 14, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([6, 16, 28, 14, 22, 14], [relHeaders, ...relSampleRows], borderLight)
    );

    // Lampiran 3: Evaluasi Akhlak Mulia
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: LEMBAR EVALUASI PEMBIASAAN AKHLAK MULIA & PERILAKU SOSIAL',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Format pemantauan budi pekerti, kejujuran, dan kesantunan anak dalam pergaulan di sekolah:'
      )
    );

    const akhlakHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 30, text: 'Indikator Akhlak Mulia', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 42, text: 'Bentuk Perilaku Nyata yang Diamati', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 28, text: 'Catatan Guru Pembimbing', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const akhlakData = [
      { ind: '1. Adab & Kesantunan Bertutur Kata', bentuk: 'Membiasakan kata tolong, maaf, terima kasih, dan permisi saat berinteraksi.' },
      { ind: '2. Kejujuran & Sportivitas', bentuk: 'Berani berkata jujur saat berbuat salah dan tidak menyontek saat asesmen berlangsung.' },
      { ind: '3. Kepedulian Sosial & Kedermawanan', bentuk: 'Rutin menyisihkan infaq Jumat serta memiliki kepekaan membantu teman yang kesulitan.' },
    ];

    const akhlakRows = akhlakData.map(a => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 30, text: a.ind, bold: true, size: 16 }),
        createStyledTableCell({ width: 42, text: a.bentuk, size: 14 }),
        createStyledTableCell({ width: 28, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([30, 42, 28], [akhlakHeaders, ...akhlakRows], borderLight)
    );

  } else if (templateId === 'kalender-sekolah') {
    // Lampiran 2: Matriks Rincian Pekan Efektif (RPE)
    elements.push(
      new Paragraph({
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: `LAMPIRAN 2: MATRIKS RINCIAN PEKAN EFEKTIF (RPE) RESMI TAHUN AJARAN ${meta?.tahun_ajaran || '2026/2027'}`,
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        isPurwakartaDoc
          ? 'Rekapitulasi pekan kalender, pekan efektif KBM, dan pekan tidak efektif mengacu pada Surat Edaran Kadisdik Purwakarta No. 400.3.5/2367-Dikdas/2026 (Aturan minimal 3 hari efektif KBM per pekan):'
          : 'Rekapitulasi pekan kalender, pekan efektif KBM, dan pekan tidak efektif mengacu pada Permendikdasmen No. 13 Tahun 2025 dan pedoman kalender pendidikan Dinas Pendidikan setempat (Aturan minimal 3 hari efektif KBM per pekan):'
      )
    );

    const rpeHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 24, text: 'Bulan / Semester', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 14, text: 'Total Pekan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 14, text: 'Pekan Efektif', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 14, text: 'Tidak Efektif', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 28, text: 'Keterangan Agenda Utama', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const rpeRowsData = [
      // SEMESTER 1
      { no: '1', bulan: 'Juli 2026', total: '5', kbm: '2', non: '3', ket: 'MPLS Ramah Anak & Libur TP Lalu' },
      { no: '2', bulan: 'Agustus 2026', total: '5', kbm: '4', non: '1', ket: 'HUT RI ke-81 & Maulid Nabi SAW' },
      { no: '3', bulan: 'September 2026', total: '5', kbm: '4', non: '1', ket: 'Sumatif Tengah Semester (STS) 1' },
      { no: '4', bulan: 'Oktober 2026', total: '5', kbm: '4', non: '1', ket: 'Hari Sumpah Pemuda & Cadangan' },
      { no: '5', bulan: 'November 2026', total: '5', kbm: '4', non: '1', ket: 'Hari Guru Nasional & Mulai SAS 1' },
      { no: '6', bulan: 'Desember 2026', total: '5', kbm: '0', non: '5', ket: 'SAS 1, Rapor & Libur Semester 1' },
      { no: 'Σ1', bulan: 'SEMESTER 1 (GANJIL)', total: '30', kbm: '18', non: '12', ket: '18 Pekan Efektif KBM Terpilih' },
      // SEMESTER 2
      { no: '7', bulan: 'Januari 2027', total: '5', kbm: '3', non: '2', ket: 'Lanjutan Libur & Masuk 11 Jan' },
      { no: '8', bulan: 'Februari 2027', total: '5', kbm: '3', non: '2', ket: isPurwakartaDoc ? 'Rajaban, Libur Ramadhan & Masantren' : 'Isra Mi\'raj, Libur Ramadhan & Pesantren Kilat' },
      { no: '9', bulan: 'Maret 2027', total: '5', kbm: '3', non: '2', ket: isPurwakartaDoc ? 'Masantren di Sakola & Libur Idul Fitri' : 'Pesantren Kilat Ramadhan & Libur Idul Fitri' },
      { no: '10', bulan: 'April 2027', total: '5', kbm: '4', non: '1', ket: 'KBM Efektif Penuh & Hari Kartini' },
      { no: '11', bulan: 'Mei 2027', total: '5', kbm: '5', non: '0', ket: 'KBM / PSAJ Khusus Kelas 6' },
      { no: '12', bulan: 'Juni 2027', total: '5', kbm: '0', non: '5', ket: 'ASAT Kenaikan Kelas, Rapor, Libur TP' },
      { no: 'Σ2', bulan: 'SEMESTER 2 (GENAP)', total: '30', kbm: '18', non: '12', ket: '18 Pekan Efektif KBM (16 Kls 6)' },
      { no: 'TOTAL', bulan: 'TAHUN AJARAN 2026/2027', total: '60', kbm: '36', non: '24', ket: 'Standar Min. 36 Pekan BSKAP/Pusat' },
    ];

    const rpeRows = rpeRowsData.map(r => {
      const isSubtotal = r.no.startsWith('Σ') || r.no === 'TOTAL';
      const bgColor = r.no === 'TOTAL' ? 'E0E7FF' : (isSubtotal ? 'F1F5F9' : undefined);
      return new TableRow({
        cantSplit: true,
        children: [
          createStyledTableCell({ width: 6, text: r.no, bold: isSubtotal, align: AlignmentType.CENTER, shading: bgColor, size: 16 }),
          createStyledTableCell({ width: 24, text: r.bulan, bold: isSubtotal, shading: bgColor, size: 16 }),
          createStyledTableCell({ width: 14, text: r.total, bold: isSubtotal, align: AlignmentType.CENTER, shading: bgColor, size: 16 }),
          createStyledTableCell({ width: 14, text: r.kbm, bold: isSubtotal, color: isSubtotal ? '4338CA' : undefined, align: AlignmentType.CENTER, shading: bgColor, size: 16 }),
          createStyledTableCell({ width: 14, text: r.non, bold: isSubtotal, align: AlignmentType.CENTER, shading: bgColor, size: 16 }),
          createStyledTableCell({ width: 28, text: r.ket, bold: isSubtotal, shading: bgColor, size: 14 }),
        ],
      });
    });

    elements.push(
      createFixedTable([6, 24, 14, 14, 14, 28], [rpeHeaders, ...rpeRows], borderLight)
    );

    // Lampiran 3: Agenda Kegiatan Keagamaan (PHBI) & Karakter Sekolah
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: isPurwakartaDoc
              ? 'LAMPIRAN 3: DAFTAR PERINGATAN HARI BESAR ISLAM (PHBI) & KEGIATAN KARAKTER PURWAKARTA'
              : 'LAMPIRAN 3: DAFTAR PERINGATAN HARI BESAR ISLAM (PHBI) & KEGIATAN KARAKTER SEKOLAH',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Jadwal pelaksanaan kegiatan keagamaan, peringatan hari besar Islam, dan pembiasaan budaya kearifan lokal satuan pendidikan:'
      )
    );

    const phbiHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 22, text: 'Hari / Tanggal', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 34, text: 'Nama Kegiatan / Peringatan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 18, text: 'Kategori Agenda', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 20, text: 'Penanggung Jawab', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const phbiData = [
      ...(isPurwakartaDoc
        ? [{ no: 1, tgl: '20 Juli 2026', nama: 'Peringatan Hari Jadi Purwakarta (HJP ke-195) & 7 Poé Atikan', kat: 'Kearifan Lokal', pic: 'Koord. 7 Poé Atikan' }]
        : [{ no: 1, tgl: '13 - 17 Juli 2026', nama: 'Masa Pengenalan Lingkungan Sekolah (MPLS) & Pembiasaan Karakter', kat: 'Kegiatan Sekolah', pic: 'Panitia MPLS' }]),
      { no: 2, tgl: '14 Agustus 2026', nama: 'Peringatan Hari Pramuka Nasional ke-65', kat: 'Karakter/Pramuka', pic: 'Pembina Pramuka' },
      { no: 3, tgl: '17 Agustus 2026', nama: 'HUT Kemerdekaan Republik Indonesia ke-81', kat: 'Nasional', pic: 'Panitia HUT RI' },
      { no: 4, tgl: '25 Agustus 2026', nama: 'Peringatan Maulid Nabi Muhammad SAW 1448 H (PHBI)', kat: 'Keagamaan (PHBI)', pic: 'Guru PAI & DKM' },
      ...(isPurwakartaDoc
        ? [{ no: 5, tgl: '18 September 2026', nama: 'Peringatan Hari Bambu Sedunia (World Bamboo Day - TdBA)', kat: 'Kearifan Lokal TdBA', pic: 'Pokja TdBA' }]
        : [{ no: 5, tgl: '28 Oktober 2026', nama: 'Peringatan Hari Sumpah Pemuda & Bulan Bahasa Sekolah', kat: 'Nasional/Literasi', pic: 'Tim Literasi Sekolah' }]),
      { no: 6, tgl: '25 November 2026', nama: 'Hari Guru Nasional (HGN) & HUT PGRI ke-81', kat: 'Kegiatan Sekolah', pic: 'Tim Kombel Guru' },
      { no: 7, tgl: '5 Februari 2027', nama: 'Peringatan Isra Mi\'raj Nabi Muhammad SAW / Rajaban 1448 H', kat: 'Keagamaan (PHBI)', pic: 'Guru PAI & DKM' },
      {
        no: 8,
        tgl: '11 Feb - 5 Mar 2027',
        nama: isPurwakartaDoc
          ? 'Program Pembiasaan Karakter "Masantren di Sakola" Ramadhan'
          : 'Program Pembiasaan Karakter & Pesantren Kilat Ramadhan',
        kat: 'Keagamaan/Karakter',
        pic: isPurwakartaDoc ? 'Tim Masantren Ramadhan' : 'Tim Pembiasaan Ramadhan',
      },
      { no: 9, tgl: '17 Mei 2027', nama: 'Hari Raya Idul Adha 1448 H & Latihan Ibadah Qurban', kat: 'Keagamaan (PHBI)', pic: 'Guru PAI & Komite' },
      { no: 10, tgl: '21 - 25 Juni 2027', nama: 'Pentas Seni / Gelar Karya Profil Lulusan & Pembagian Rapor', kat: 'Kokurikuler & Rapor', pic: 'Wali Kelas & Tim P5' },
    ];

    const phbiRows = phbiData.map(p => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(p.no), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 22, text: p.tgl, size: 14 }),
        createStyledTableCell({ width: 34, text: p.nama, bold: true, size: 16 }),
        createStyledTableCell({ width: 18, text: p.kat, align: AlignmentType.CENTER, size: 14 }),
        createStyledTableCell({ width: 20, text: p.pic, size: 14 }),
      ],
    }));

    elements.push(
      createFixedTable([6, 22, 34, 18, 20], [phbiHeaders, ...phbiRows], borderLight)
    );

  } else {
    // Kustom / Generic
    // Lampiran 2: Monitoring Keterlaksanaan
    elements.push(
      new Paragraph({
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 2: INSTRUMEN MONITORING KETERLAKSANAAN PROGRAM SEKOLAH',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Format kendali verifikasi keterlaksanaan tahapan program kerja di lingkungan satuan pendidikan:'
      )
    );

    const kustomHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 34, text: 'Uraian Aksi Program', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 20, text: 'Sasaran Peserta', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 16, text: 'Keterlaksanaan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 24, text: 'Bukti Fisik / Dokumentasi', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const kustomSampleRows = [1, 2, 3, 4].map(idx => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(idx), align: AlignmentType.CENTER, size: 16 }),
        createStyledTableCell({ width: 34, text: `Kegiatan Program ${idx}`, size: 16 }),
        createStyledTableCell({ width: 20, text: 'Murid & Guru', align: AlignmentType.CENTER, size: 14 }),
        createStyledTableCell({ width: 16, text: 'Ya / Tidak', align: AlignmentType.CENTER, color: '94A3B8', size: 14 }),
        createStyledTableCell({ width: 24, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([6, 34, 20, 16, 24], [kustomHeaders, ...kustomSampleRows], borderLight)
    );

    // Lampiran 3: Evaluasi Target
    elements.push(
      createPageBreak(),
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        keepNext: true,
        spacing: { before: 120, after: 100 },
        children: [
          new TextRun({
            text: 'LAMPIRAN 3: LEMBAR EVALUASI CAPAIAN INDIKATOR KEBERHASILAN PROGRAM',
            bold: true,
            font: FONT_NAME,
            size: SIZE_SUB_HEADER,
          }),
        ],
      }),
      createBodyParagraph(
        'Matriks evaluasi berkala untuk mengukur pencapaian target mutu dan perumusan tindak lanjut:'
      )
    );

    const evHeaders = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 32, text: 'Indikator Keberhasilan Program', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 20, text: 'Target Capaian', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 24, text: 'Realisasi Lapangan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
        createStyledTableCell({ width: 24, text: 'Rekomendasi Keberlanjutan', bold: true, align: AlignmentType.CENTER, shading: 'F1F5F9', size: 17 }),
      ],
    });

    const evRowsData = [
      '1. Partisipasi Aktif Sasaran Program (Minimal 90%)',
      '2. Ketersediaan Sarana Pendukung dan Dokumentasi',
      '3. Peningkatan Nilai Iklim Karakter Rapor Pendidikan',
    ];

    const evRows = evRowsData.map(ev => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 32, text: ev, size: 16 }),
        createStyledTableCell({ width: 20, text: '' }),
        createStyledTableCell({ width: 24, text: '' }),
        createStyledTableCell({ width: 24, text: '' }),
      ],
    }));

    elements.push(
      createFixedTable([32, 20, 24, 24], [evHeaders, ...evRows], borderLight)
    );
  }

  return elements;
}

export async function generateProgramDocxBuffer(data: ProgramSekolahData): Promise<Uint8Array> {
  const meta = data.metadata || ({} as any);
  const kota = String(meta.kota || '').trim();
  const isPurwakartaDoc = isPurwakartaRegion(kota, meta.region_profile);
  const kotaDisplay = kota || '....................................';
  const tahun = meta.tahun_ajaran ? meta.tahun_ajaran.split('/')[0] : String(new Date().getFullYear());
  const tanggalPengesahan = meta.tanggal_pengesahan || `Juli ${tahun}`;
  const tId = meta.template_id || '';

  const coverChildren: any[] = [];
  const frontMatterChildren: any[] = [];
  const mainPart1Children: any[] = [];
  const landscapeActionChildren: any[] = [];
  const mainPart2Children: any[] = [];

  // =========================================================================
  // SECTION 1: HALAMAN SAMPUL (COVER AKADEMIS RESMI — TANPA NOMOR HALAMAN)
  // =========================================================================
  coverChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 160 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 12, color: '1E293B', space: 8 },
      },
      children: [
        new TextRun({
          text: 'DOKUMEN PROGRAM SATUAN PENDIDIKAN',
          bold: true,
          font: FONT_NAME,
          size: SIZE_SUBTITLE,
          color: '1E293B',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 900, after: 200 },
      children: [
        new TextRun({
          text: cleanMarkdownSymbols(meta.judul_program || 'DOKUMEN PROGRAM KERJA SEKOLAH').toUpperCase(),
          bold: true,
          font: FONT_NAME,
          size: SIZE_TITLE,
          color: '0F172A',
        }),
      ],
    })
  );

  if (meta.subjudul) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 360 },
        children: createAcademicRuns(meta.subjudul, {
          size: SIZE_SUBTITLE,
          italics: true,
          color: '334155',
        }),
      })
    );
  }

  coverChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 180 },
      children: [
        new TextRun({
          text: `TAHUN AJARAN ${meta.tahun_ajaran || '2025/2026'}`,
          bold: true,
          font: FONT_NAME,
          size: SIZE_SUBTITLE,
        }),
      ],
    })
  );

  if (meta.fase_jenjang) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 420 },
        children: [
          new TextRun({
            text: `SASARAN: ${cleanMarkdownSymbols(meta.fase_jenjang).toUpperCase()}`,
            font: FONT_NAME,
            size: SIZE_BODY,
            color: '475569',
          }),
        ],
      })
    );
  }

  coverChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 1100, after: 120 },
      children: [
        new TextRun({
          text: 'Disusun Oleh:',
          font: FONT_NAME,
          size: SIZE_BODY,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 60 },
      children: [
        new TextRun({
          text: cleanMarkdownSymbols(meta.penyusun || 'Tim Pengembang Kurikulum'),
          bold: true,
          font: FONT_NAME,
          size: SIZE_SUBTITLE,
        }),
      ],
    })
  );

  if (meta.nip_penyusun) {
    coverChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 40, after: 600 },
        children: [
          new TextRun({
            text: `NIP. ${meta.nip_penyusun}`,
            font: FONT_NAME,
            size: SIZE_BODY,
          }),
        ],
      })
    );
  } else {
    coverChildren.push(new Paragraph({ spacing: { after: 600 }, children: [] }));
  }

  coverChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 1200, after: 80 },
      children: [
        new TextRun({
          text: sanitizeText(meta.nama_sekolah || 'SATUAN PENDIDIKAN DASAR').toUpperCase(),
          bold: true,
          font: FONT_NAME,
          size: SIZE_SUBTITLE,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 80 },
      children: [
        new TextRun({
          text: formatDinasRegion(kota),
          bold: true,
          font: FONT_NAME,
          size: SIZE_BODY,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 0 },
      children: [
        new TextRun({
          text: `TAHUN ${tahun}`,
          bold: true,
          font: FONT_NAME,
          size: SIZE_BODY,
        }),
      ],
    })
  );

  // =========================================================================
  // SECTION 2: BAGIAN AWAL (HALAMAN ROMAWI i, ii, iii, iv)
  // 2.1 LEMBAR PENGESAHAN
  // =========================================================================
  const ttdBorder = {
    top: { style: BorderStyle.NONE },
    bottom: { style: BorderStyle.NONE },
    left: { style: BorderStyle.NONE },
    right: { style: BorderStyle.NONE },
    insideHorizontal: { style: BorderStyle.NONE },
    insideVertical: { style: BorderStyle.NONE },
  };

  frontMatterChildren.push(
    createFrontMatterHeader('LEMBAR PENGESAHAN'),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 0, after: 260 },
      children: [
        new TextRun({
          text: cleanMarkdownSymbols(meta.judul_program || 'PROGRAM KERJA SEKOLAH').toUpperCase(),
          bold: true,
          font: FONT_NAME,
          size: SIZE_SUBTITLE,
        }),
      ],
    }),
    createBodyParagraph(
      `Dokumen ${cleanMarkdownSymbols(meta.judul_program || 'Program Kerja')} ini telah disusun melalui koordinasi tim pengembang kurikulum dan pendidik, diperiksa, disetujui, dan disahkan untuk diberlakukan sebagai pedoman operasional pelaksanaan kegiatan pada Tahun Ajaran ${meta.tahun_ajaran || '2025/2026'} di ${meta.nama_sekolah || 'satuan pendidikan'}.`,
      false
    ),
    // Blok Ditetapkan di / Pada tanggal rata-kiri di sisi kanan agar tanda titik dua sejajar vertikal
    createFixedTable(
      [52, 48],
      [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: pctWidthsToDxa([52, 48])[0], type: WidthType.DXA }, children: [new Paragraph({ children: [] })] }),
            new TableCell({
              width: { size: pctWidthsToDxa([52, 48])[1], type: WidthType.DXA },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 160, after: 40 },
                  tabStops: [{ type: TabStopType.LEFT, position: 1900 }],
                  children: [
                    new TextRun({ text: 'Ditetapkan di', font: FONT_NAME, size: SIZE_BODY }),
                    new TextRun({ text: `\t: ${kotaDisplay}`, font: FONT_NAME, size: SIZE_BODY }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 200 },
                  tabStops: [{ type: TabStopType.LEFT, position: 1900 }],
                  children: [
                    new TextRun({ text: 'Pada tanggal', font: FONT_NAME, size: SIZE_BODY }),
                    new TextRun({ text: `\t: ${tanggalPengesahan}`, font: FONT_NAME, size: SIZE_BODY }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
      ttdBorder
    ),
    createTableSpacer(40, 40)
  );

  // Signature Table (2 tanda tangan internal vs 4 tanda tangan dinas lengkap)
  const ksName = meta.kepala_sekolah || '...........................................';
  const ksNip = meta.nip_kepala_sekolah ? `NIP. ${meta.nip_kepala_sekolah}` : 'NIP. .....................................';
  const penName = meta.penyusun || '...........................................';
  const penNip = meta.nip_penyusun ? `NIP. ${meta.nip_penyusun}` : 'NIP. .....................................';
  const komiteName = meta.komite_sekolah || '...........................................';
  const pengawasName = meta.pengawas || '...........................................';
  const pengawasNip = meta.nip_pengawas ? `NIP. ${meta.nip_pengawas}` : 'NIP. .....................................';

  let ttdRows: TableRow[] = [];

  if (meta.opsi_pengesahan === 'internal') {
    // 2 Tanda Tangan: Penyusun (kiri) & Kepala Sekolah (kanan)
    ttdRows = [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 800 },
                children: [
                  new TextRun({
                    text: 'Penyusun / Koordinator Program,',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                  new TextRun({
                    text: meta.jabatan_penyusun || 'Guru / Tim Pengembang Kurikulum',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                    break: 1,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: penName,
                    bold: true,
                    underline: {},
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: penNip,
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 800 },
                children: [
                  new TextRun({
                    text: 'Mengesahkan,',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                  new TextRun({
                    text: `Kepala ${meta.nama_sekolah || 'Sekolah'}`,
                    font: FONT_NAME,
                    size: SIZE_BODY,
                    break: 1,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: ksName,
                    bold: true,
                    underline: {},
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: ksNip,
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ];
  } else {
    // Format Dinas Lengkap: 4 Tanda Tangan (Komite, Penyusun, Pengawas, Kepala Sekolah)
    ttdRows = [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 800 },
                children: [
                  new TextRun({
                    text: 'Menyetujui,',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                  new TextRun({
                    text: 'Ketua Komite Sekolah',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                    break: 1,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: komiteName,
                    bold: true,
                    underline: {},
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 800 },
                children: [
                  new TextRun({
                    text: 'Penyusun / Koordinator Program,',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                  new TextRun({
                    text: meta.jabatan_penyusun || 'Guru / Tim Pengembang Kurikulum',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                    break: 1,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: penName,
                    bold: true,
                    underline: {},
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: penNip,
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 400, after: 800 },
                children: [
                  new TextRun({
                    text: 'Mengetahui,',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                  new TextRun({
                    text: 'Pengawas Pembina',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                    break: 1,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: pengawasName,
                    bold: true,
                    underline: {},
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: pengawasNip,
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 400, after: 800 },
                children: [
                  new TextRun({
                    text: 'Mengesahkan,',
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                  new TextRun({
                    text: `Kepala ${meta.nama_sekolah || 'Sekolah'}`,
                    font: FONT_NAME,
                    size: SIZE_BODY,
                    break: 1,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: ksName,
                    bold: true,
                    underline: {},
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: ksNip,
                    font: FONT_NAME,
                    size: SIZE_BODY,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ];
  }

  const ttdTable = createFixedTable([50, 50], ttdRows, ttdBorder);

  frontMatterChildren.push(ttdTable);

  // =========================================================================
  // 2.2 KATA PENGANTAR
  // =========================================================================
  frontMatterChildren.push(createPageBreak());
  frontMatterChildren.push(createFrontMatterHeader('KATA PENGANTAR'));

  const customKataPengantar = toArray((data as any).kata_pengantar);
  if (customKataPengantar.length > 0) {
    customKataPengantar.forEach(p => frontMatterChildren.push(createBodyParagraph(p)));
  } else {
    frontMatterChildren.push(
      createBodyParagraph(
        `Puji dan syukur kami panjatkan ke hadirat Tuhan Yang Maha Esa atas rahmat dan karunia-Nya, sehingga Dokumen ${cleanMarkdownSymbols(meta.judul_program || 'Program Kerja')} Tahun Ajaran ${meta.tahun_ajaran || '2025/2026'} di ${meta.nama_sekolah || 'satuan pendidikan kami'} dapat diselesaikan dengan baik.`
      ),
      createBodyParagraph(
        `Program ini disusun sebagai pedoman terencana, terarah, dan sistematis dalam rangka mengimplementasikan kurikulum dan pembiasaan positif di lingkungan satuan pendidikan. Dokumen ini memuat landasan pemikiran, tujuan strategis, rencana aksi nyata, hingga mekanisme monitoring dan evaluasi terpadu.`
      ),
      createBodyParagraph(
        `Kami menyampaikan penghargaan dan terima kasih yang setinggi-tingginya kepada Kepala Sekolah, Dewan Guru, Tenaga Kependidikan, Komite Sekolah, serta Pengawas Pembina atas bimbingan, masukan, dan dedikasi yang diberikan dalam penyusunan program kerja ini.`
      ),
      createBodyParagraph(
        `Kami menyadari bahwa dokumen ini masih memiliki ruang penyempurnaan. Oleh karena itu, masukan konstruktif sangat kami harapkan guna efektivitas pelaksanaan program di lapangan. Semoga dokumen ini membawa kebermanfaatan nyata bagi kemajuan murid dan mutu pendidikan sekolah.`
      )
    );
  }

  frontMatterChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ttdBorder,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: 58, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [] })] }),
            new TableCell({
              width: { size: 42, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 280, after: 40 },
                  children: [
                    new TextRun({
                      text: kota ? `${kota}, ${tanggalPengesahan}` : tanggalPengesahan,
                      font: FONT_NAME,
                      size: SIZE_BODY,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 200 },
                  children: [
                    new TextRun({
                      text: 'Tim Penyusun',
                      bold: true,
                      font: FONT_NAME,
                      size: SIZE_BODY,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  // =========================================================================
  // 2.3 DAFTAR ISI (TERSINKRONISASI UNTUK SELURUH 9 TEMPLATE + BAB II DINAMIS)
  // =========================================================================
  frontMatterChildren.push(createPageBreak());
  frontMatterChildren.push(createFrontMatterHeader('DAFTAR ISI'));

  let lampiran2Short = 'Instrumen Monitoring Keterlaksanaan Program Sekolah';
  let lampiran3Short = 'Lembar Evaluasi Capaian Indikator Keberhasilan Program';

  if (tId === 'kokurikuler-p5' || tId === 'kokurikuler-profil-lulusan') {
    lampiran2Short = 'Rubrik Asesmen Autentik 8 Dimensi Profil Lulusan (SK BSKAP 058/2025)';
    lampiran3Short = 'Lembar Refleksi Diri Murid (Kokurikuler Profil Lulusan)';
  } else if (tId === '7kaih') {
    lampiran2Short = isPurwakartaDoc
      ? 'Jurnal Mingguan 7 Kebiasaan Anak Indonesia Hebat (7 KAIH) & 7 Poé Atikan'
      : 'Jurnal Mingguan 7 Kebiasaan Anak Indonesia Hebat (7 KAIH)';
    lampiran3Short = 'Lembar Observasi dan Monitoring Supervisi Pembiasaan Murid';
  } else if (tId === 'hari-belajar-guru') {
    lampiran2Short = 'Jurnal Refleksi Komunitas Belajar (Kombel) Guru';
    lampiran3Short = 'Format Daftar Hadir dan Notula Sesi Hari Belajar Guru (HBG)';
  } else if (tId === 'literasi') {
    lampiran2Short = 'Jurnal Membaca Harian Murid';
    lampiran3Short = 'Rubrik Asesmen Kemampuan Resensi & Presentasi Bacaan Murid';
  } else if (tId === 'uks') {
    lampiran2Short = 'Format Skrining Kesehatan Berkala Murid';
    lampiran3Short = 'Lembar Inspeksi Kesehatan Lingkungan & Kantin Sehat Sekolah';
  } else if (tId === 'adiwiyata') {
    lampiran2Short = isPurwakartaDoc
      ? 'Lembar Monitoring Aksi PBLHS & Tatanen di Bale Atikan (TdBA)'
      : 'Lembar Monitoring Aksi Gerakan Peduli & Berbudaya Lingkungan Hidup (PBLHS)';
    lampiran3Short = 'Formulir Inventarisasi Reduksi Timbulan Sampah Sekolah';
  } else if (tId === 'keagamaan') {
    lampiran2Short = "Buku Kendali Ibadah Harian Murid (Mutaba'ah Yaumiyah)";
    lampiran3Short = 'Lembar Evaluasi Pembiasaan Akhlak Mulia & Perilaku Sosial';
  } else if (tId === 'kalender-sekolah') {
    lampiran2Short = `Matriks Rincian Pekan Efektif (RPE) Tahun Ajaran ${meta.tahun_ajaran || '2026/2027'}`;
    lampiran3Short = 'Daftar Peringatan Hari Besar Islam (PHBI) & Agenda Karakter';
  }

  const b1 = data.bab_1_pendahuluan || ({} as any);
  const b2 = data.bab_2_kajian_konseptual || ({} as any);
  const b2Title = cleanMarkdownSymbols(b2.judul_bab || 'KAJIAN KONSEPTUAL DAN LANDASAN TEORITIS').replace(/^BAB\s+II\s*[:.-]?\s*/i, '').trim();
  const b2SubBabItems = Array.isArray(b2.sub_bab)
    ? b2.sub_bab.map((sub, sIdx) => ({
      text: `    ${String.fromCharCode(65 + sIdx)}. ${cleanMarkdownSymbols(sub.judul).replace(/^[A-Z]\.\s+/i, '').trim()}`,
      page: '',
    }))
    : [];
  const b3 = data.bab_3_rencana_program || ({} as any);
  const timList = Array.isArray(b3.tim_pelaksana) ? b3.tim_pelaksana : [];
  const actionList = Array.isArray(b3.action_plan) ? b3.action_plan : [];
  const anggaranList = Array.isArray(b3.tabel_anggaran) ? b3.tabel_anggaran : [];

  // Daftar Isi siap cetak langsung tanpa pop-up peringatan Word (tanpa angka fiktif pada bab isi; Heading 1–2 tetap aktif untuk References -> Table of Contents bila diinginkan)
  const daftarIsiItems: Array<{ text: string; page: string; bold?: boolean }> = [
    { text: 'LEMBAR PENGESAHAN', page: 'i' },
    { text: 'KATA PENGANTAR', page: 'ii' },
    { text: 'DAFTAR ISI', page: 'iii' },
    { text: 'DAFTAR TABEL DAN DAFTAR LAMPIRAN', page: 'iv' },
    { text: 'BAB I PENDAHULUAN', page: '1', bold: true },
    { text: '    A. Latar Belakang', page: '' },
    { text: '    B. Dasar Hukum', page: '' },
    { text: '    C. Tujuan Program', page: '' },
    { text: '    D. Sasaran dan Ruang Lingkup', page: '' },
    { text: '    E. Manfaat Program', page: '' },
    { text: `BAB II ${b2Title.toUpperCase()}`, page: '', bold: true },
    ...b2SubBabItems,
    { text: 'BAB III RENCANA PROGRAM DAN STRATEGI PELAKSANAAN', page: '', bold: true },
    { text: '    A. Rincian Kegiatan dan Aksi Nyata', page: '' },
    { text: '    B. Struktur Organisasi dan Tim Pelaksana', page: '' },
    { text: '    C. Matriks Rencana Aksi (Action Plan 12 Bulan)', page: '' },
    { text: '    D. Dukungan Sarana, Prasarana, dan Anggaran', page: '' },
    { text: 'BAB IV MONITORING, EVALUASI, DAN TINDAK LANJUT', page: '', bold: true },
    { text: '    A. Mekanisme Pemantauan Program', page: '' },
    { text: '    B. Indikator Keberhasilan', page: '' },
    { text: '    C. Sistem Evaluasi dan Refleksi Berkala', page: '' },
    { text: '    D. Tindak Lanjut dan Sistem Apresiasi', page: '' },
    { text: 'BAB V PENUTUP', page: '', bold: true },
    { text: '    A. Kesimpulan', page: '' },
    { text: '    B. Saran dan Rekomendasi', page: '' },
    { text: 'DAFTAR PUSTAKA', page: '', bold: true },
    { text: 'LAMPIRAN-LAMPIRAN', page: '', bold: true },
    { text: '    Lampiran 1: Surat Keputusan (SK) Tim Pelaksana Program', page: '' },
    { text: `    Lampiran 2: ${lampiran2Short}`, page: '' },
    { text: `    Lampiran 3: ${lampiran3Short}`, page: '' },
  ];

  daftarIsiItems.forEach(item => {
    const isSub = item.text.startsWith('    ') || /^\s*Lampiran\s+\d/i.test(item.text.trim());
    const displayText = item.text.trim();

    frontMatterChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: item.bold ? 70 : 25, after: item.bold ? 45 : 25, line: 260 },
        indent: isSub ? { left: 360 } : undefined,
        tabStops: [
          {
            type: TabStopType.RIGHT,
            position: 7930,
            leader: LeaderType.DOT,
          },
        ],
        children: [
          ...createAcademicRuns(displayText, { bold: !!item.bold, size: SIZE_BODY }),
          new TextRun({
            text: `\t${item.page || ''}`,
            bold: !!item.bold,
            font: FONT_NAME,
            size: SIZE_BODY,
          }),
        ],
      })
    );
  });

  frontMatterChildren.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 180, after: 0 },
      children: [
        new TextRun({
          text: 'Catatan: Seluruh judul bab dan subbab telah memakai gaya Heading 1 & Heading 2 resmi Microsoft Word. Nomor halaman bab dapat dilengkapi langsung atau diperbarui otomatis lewat menu References → Table of Contents.',
          italics: true,
          font: FONT_NAME,
          size: 18,
          color: '64748B',
        }),
      ],
    })
  );

  // =========================================================================
  // 2.4 DAFTAR TABEL DAN DAFTAR LAMPIRAN
  // =========================================================================
  frontMatterChildren.push(createPageBreak());
  frontMatterChildren.push(createFrontMatterHeader('DAFTAR TABEL DAN DAFTAR LAMPIRAN'));

  frontMatterChildren.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: 80, after: 100 },
      children: [new TextRun({ text: 'A. Daftar Tabel', bold: true, font: FONT_NAME, size: SIZE_SUB_HEADER })],
    })
  );

  const daftarTabelEntries: string[] = [];
  if (timList.length > 0) daftarTabelEntries.push('Tabel 3.1 Struktur Organisasi dan Pembagian Tugas Tim Pelaksana');
  if (actionList.length > 0) daftarTabelEntries.push('Tabel 3.2 Matriks Rencana Aksi (Action Plan 12 Bulan)');
  if (anggaranList.length > 0) daftarTabelEntries.push('Tabel 3.3 Estimasi Rencana Anggaran Biaya (RAB) Program');
  if (daftarTabelEntries.length === 0) daftarTabelEntries.push('Tabel 3.1 Matriks Pelaksanaan Program Satuan Pendidikan');

  daftarTabelEntries.forEach(entry => {
    frontMatterChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: { left: 360 },
        spacing: { before: 30, after: 40, line: 280 },
        tabStops: [{ type: TabStopType.RIGHT, position: 7930, leader: LeaderType.DOT }],
        children: [
          ...createAcademicRuns(entry, { size: SIZE_BODY }),
          new TextRun({ text: '\t', font: FONT_NAME, size: SIZE_BODY }),
        ],
      })
    );
  });

  frontMatterChildren.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: 220, after: 100 },
      children: [new TextRun({ text: 'B. Daftar Lampiran', bold: true, font: FONT_NAME, size: SIZE_SUB_HEADER })],
    })
  );

  [
    'Lampiran 1. Surat Keputusan (SK) Tim Pelaksana Program',
    `Lampiran 2. ${lampiran2Short}`,
    `Lampiran 3. ${lampiran3Short}`,
  ].forEach(entry => {
    frontMatterChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        indent: { left: 360 },
        spacing: { before: 30, after: 40, line: 280 },
        tabStops: [{ type: TabStopType.RIGHT, position: 7930, leader: LeaderType.DOT }],
        children: [
          ...createAcademicRuns(entry, { size: SIZE_BODY }),
          new TextRun({ text: '\t', font: FONT_NAME, size: SIZE_BODY }),
        ],
      })
    );
  });

  // =========================================================================
  // SECTION 3: ISI UTAMA (ANGKA ARAB MULAI HALAMAN 1) — BAB I, BAB II, BAB III (A & B)
  // =========================================================================
  mainPart1Children.push(...createBabHeader('I', 'PENDAHULUAN'));

  mainPart1Children.push(createSubHeader('A', 'Latar Belakang'));
  toArray(b1.latar_belakang).forEach(p => {
    mainPart1Children.push(createBodyParagraph(p));
  });

  mainPart1Children.push(createSubHeader('B', 'Dasar Hukum'));
  const dasarHukumList = Array.isArray(b1.dasar_hukum) ? b1.dasar_hukum : [];
  dasarHukumList.forEach((dh, idx) => {
    mainPart1Children.push(createListItem(`${idx + 1}.`, dh));
  });

  mainPart1Children.push(createSubHeader('C', 'Tujuan Program'));
  const tujuanList = Array.isArray(b1.tujuan) ? b1.tujuan : [];
  tujuanList.forEach((tj, idx) => {
    mainPart1Children.push(createListItem(`${idx + 1}.`, tj));
  });

  mainPart1Children.push(createSubHeader('D', 'Sasaran dan Ruang Lingkup'));
  toArray(b1.sasaran).forEach(ss => {
    mainPart1Children.push(createBodyParagraph(ss));
  });

  mainPart1Children.push(createSubHeader('E', 'Manfaat Program'));
  const manfaatList = Array.isArray(b1.manfaat) ? b1.manfaat : [];
  manfaatList.forEach((mf, idx) => {
    mainPart1Children.push(createListItem(`${idx + 1}.`, mf));
  });

  // BAB II KAJIAN KONSEPTUAL
  mainPart1Children.push(createPageBreak());
  mainPart1Children.push(...createBabHeader('II', b2Title));

  if (Array.isArray(b2.sub_bab) && b2.sub_bab.length > 0) {
    b2.sub_bab.forEach((sub, sIdx) => {
      const charCode = String.fromCharCode(65 + sIdx); // A, B, C...
      mainPart1Children.push(createSubHeader(charCode, sub.judul));
      toArray(sub.isi).forEach(p => {
        mainPart1Children.push(createBodyParagraph(p));
      });
    });
  } else {
    toArray(b2.isi).forEach(p => {
      mainPart1Children.push(createBodyParagraph(p));
    });
  }

  // BAB III RENCANA PROGRAM DAN STRATEGI PELAKSANAAN
  mainPart1Children.push(createPageBreak());
  mainPart1Children.push(...createBabHeader('III', 'RENCANA PROGRAM DAN STRATEGI PELAKSANAAN'));

  mainPart1Children.push(createSubHeader('A', 'Rincian Kegiatan dan Aksi Nyata'));
  if (Array.isArray(b3.kegiatan) && b3.kegiatan.length > 0) {
    b3.kegiatan.forEach((kg, idx) => {
      // Tingkat 2: 1. Nama Kegiatan (keepNext agar judul tidak yatim di bawah halaman)
      mainPart1Children.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 160, after: 60 },
          children: [
            new TextRun({
              text: `${idx + 1}. `,
              bold: true,
              font: FONT_NAME,
              size: SIZE_BODY,
            }),
            ...createAcademicRuns(
              cleanMarkdownSymbols(kg.nama).replace(/^\d+\.\s+/, '').trim(),
              { bold: true, size: SIZE_BODY }
            ),
          ],
        })
      );

      if (kg.deskripsi) mainPart1Children.push(createBodyParagraph(kg.deskripsi, true));

      // Tingkat 3: Penomoran dinamis a., b., c., d., e. (tidak pernah loncat jika ada field kosong)
      let subLetterIdx = 0;
      const nextSubLetter = () => `${String.fromCharCode(97 + subLetterIdx++)}.`;

      if (kg.tujuan) {
        mainPart1Children.push(createScientificSubItem(nextSubLetter(), 'Tujuan Kegiatan', kg.tujuan));
      }
      if (kg.sasaran) {
        mainPart1Children.push(createScientificSubItem(nextSubLetter(), 'Sasaran Peserta', kg.sasaran));
      }
      if (kg.waktu) {
        mainPart1Children.push(createScientificSubItem(nextSubLetter(), 'Waktu Pelaksanaan', kg.waktu));
      }
      if (kg.pic) {
        mainPart1Children.push(createScientificSubItem(nextSubLetter(), 'Penanggung Jawab (PIC)', kg.pic));
      }

      if (Array.isArray(kg.tahapan) && kg.tahapan.length > 0) {
        mainPart1Children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            keepNext: true,
            indent: { left: 720, hanging: 360 },
            spacing: { before: 40, after: 30, line: LINE_SPACING },
            children: [
              new TextRun({
                text: `${nextSubLetter()} `,
                bold: true,
                font: FONT_NAME,
                size: SIZE_BODY,
              }),
              new TextRun({
                text: 'Tahapan Pelaksanaan Kegiatan:',
                bold: true,
                font: FONT_NAME,
                size: SIZE_BODY,
              }),
            ],
          })
        );

        kg.tahapan.forEach((th: string, thIdx: number) => {
          const cleanTh = String(th || '')
            .trim()
            .replace(/^[-–•*\d.)\s]+(?=[A-Za-z])/, '')
            .trim();

          mainPart1Children.push(
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              indent: { left: 1080, hanging: 360 },
              spacing: { before: 30, after: 40, line: LINE_SPACING },
              children: [
                new TextRun({
                  text: `${thIdx + 1}) `,
                  bold: true,
                  font: FONT_NAME,
                  size: SIZE_BODY,
                }),
                ...createAcademicRuns(cleanTh, { size: SIZE_BODY }),
              ],
            })
          );
        });
      }
    });
  }

  mainPart1Children.push(createSubHeader('B', 'Struktur Organisasi dan Tim Pelaksana'));
  mainPart1Children.push(
    createBodyParagraph(
      'Guna menjamin kelancaran, akuntabilitas, dan kesinambungan program kerja, dibentuk tim pelaksana dengan pembagian tugas sebagai berikut:'
    )
  );

  if (timList.length > 0) {
    mainPart1Children.push(createTableCaption('3.1', 'Struktur Organisasi dan Pembagian Tugas Tim Pelaksana'));

    const timHeaderRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 25, text: 'Jabatan dalam Tim', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 23, text: 'Nama / Pelaksana', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 46, text: 'Tugas Pokok & Tanggung Jawab', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
      ],
    });

    const timRows = timList.map((t, i) => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(t.no || i + 1), align: AlignmentType.CENTER, size: SIZE_TABLE }),
        createStyledTableCell({ width: 25, text: t.jabatan, bold: true, size: SIZE_TABLE }),
        createStyledTableCell({ width: 23, text: t.nama, size: SIZE_TABLE }),
        createStyledTableCell({ width: 46, text: t.tugas, align: AlignmentType.LEFT, size: SIZE_TABLE }),
      ],
    }));

    mainPart1Children.push(
      createFixedTable([6, 25, 23, 46], [timHeaderRow, ...timRows], borderLight)
    );
  }

  // =========================================================================
  // SECTION 4: MATRIKS RENCANA AKSI 12 BULAN (A4 LANDSCAPE — LEGA & RAPI)
  // =========================================================================
  if (actionList.length > 0 && meta.template_id === 'hari-belajar-guru') {
    const hbgJadwal = meta.spesifik_input?.frekuensi || 'Setiap Hari Jumat Siang (Setelah Proses Belajar Selesai)';
    const allMonthCodes = ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];
    const monthAliasMap: Record<string, string> = {
      jul: 'Jul', juli: 'Jul',
      agu: 'Agu', agt: 'Agu', agustus: 'Agu',
      sep: 'Sep', sept: 'Sep', september: 'Sep',
      okt: 'Okt', oktober: 'Okt',
      nov: 'Nov', november: 'Nov',
      des: 'Des', desember: 'Des',
      jan: 'Jan', januari: 'Jan',
      feb: 'Feb', februari: 'Feb',
      mar: 'Mar', maret: 'Mar',
      apr: 'Apr', april: 'Apr',
      mei: 'Mei',
      jun: 'Jun', juni: 'Jun',
    };

    const resolveWeeklySlotSet = (item: any): Set<string> => {
      const set = new Set<string>();
      const rawPekan = item?.jadwal_pekan;
      if (Array.isArray(rawPekan) && rawPekan.length > 0) {
        rawPekan.forEach((entry: any) => {
          const s = String(entry || '').trim();
          const m1 = s.match(/([a-zA-Z]+)\s*[-_/pP\s]*([1-4])/);
          if (m1) {
            const mCode = monthAliasMap[m1[1].toLowerCase()];
            if (mCode) set.add(`${mCode}-${m1[2]}`);
          }
        });
      }
      if (set.size > 0) return set;

      // Fallback cerdas jika data lama belum memiliki jadwal_pekan
      const months = Array.isArray(item?.bulan) && item.bulan.length > 0 ? item.bulan : [1];
      const pekanInTitle = String(item?.kegiatan || '').match(/pekan\s*(?:ke-?)?([1-4])/i);
      const weeksForRow = pekanInTitle ? [Number(pekanInTitle[1])] : [1, 2, 3, 4];
      months.forEach((mNum: number) => {
        const mCode = allMonthCodes[mNum - 1];
        if (!mCode) return;
        weeksForRow.forEach(w => {
          if (mCode === 'Jul' && w < 3 && !pekanInTitle) return;
          if ((mCode === 'Des' || mCode === 'Jun') && w > 2 && !pekanInTitle) return;
          set.add(`${mCode}-${w}`);
        });
      });
      return set;
    };

    const buildHbgSemesterTable = (semTitle: string, captionNo: string, semMonths: string[], semItems: Array<{ item: any; slots: Set<string> }>) => {
      // Total 100%: No (4%) + Topik (34%) + 24 pekan (24 * 2% = 48%) + PIC (14%)
      const colPcts = [4, 34, ...Array(24).fill(2), 14];
      const dxaCols = pctWidthsToDxa(colPcts, LANDSCAPE_TABLE_WIDTH_TWIPS);
      const weekCellDxa = dxaCols[2];

      const headerRow1 = new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: [
          createStyledTableCell({ width: 4, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, rowSpan: 2, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: 17, margins: { top: 50, bottom: 50, left: 30, right: 30 } }),
          createStyledTableCell({ width: 34, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, rowSpan: 2, text: 'Topik / Materi Pertemuan HBG', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: 17 }),
          ...semMonths.map(m =>
            createStyledTableCell({ width: 8, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, colSpan: 4, text: m, bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: 17, margins: { top: 40, bottom: 40, left: 10, right: 10 } })
          ),
          createStyledTableCell({ width: 14, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, rowSpan: 2, text: 'PIC / Fasilitator', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: 17 }),
        ],
      });

      const headerRow2 = new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: semMonths.flatMap(() =>
          [1, 2, 3, 4].map(w =>
            createStyledTableCell({
              width: 2,
              totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS,
              text: String(w),
              bold: true,
              align: AlignmentType.CENTER,
              shading: 'F1F5F9',
              size: 16,
              margins: { top: 30, bottom: 30, left: 10, right: 10 },
            })
          )
        ),
      });

      const monthWeekHit: Record<string, Set<number>> = {};
      semMonths.forEach(m => { monthWeekHit[m] = new Set<number>(); });

      const bodyRows = semItems.map(({ item, slots }, idx) => new TableRow({
        cantSplit: true,
        children: [
          createStyledTableCell({ width: 4, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: String(idx + 1), align: AlignmentType.CENTER, size: 16, margins: { top: 45, bottom: 45, left: 30, right: 30 } }),
          createStyledTableCell({ width: 34, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: item.kegiatan, align: AlignmentType.LEFT, size: 16, margins: { top: 45, bottom: 45, left: 70, right: 70 } }),
          ...semMonths.flatMap(m =>
            [1, 2, 3, 4].map(w => {
              const checked = slots.has(`${m}-${w}`);
              if (checked) monthWeekHit[m].add(w);
              return new TableCell({
                width: { size: weekCellDxa, type: WidthType.DXA },
                shading: checked ? { fill: 'DCFCE7', type: ShadingType.CLEAR } : undefined,
                verticalAlign: VerticalAlign.CENTER,
                margins: { top: 40, bottom: 40, left: 10, right: 10 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [new TextRun({ text: checked ? '✓' : '', bold: true, font: 'Segoe UI Symbol', size: 18, color: '15803D' })],
                  }),
                ],
              });
            })
          ),
          createStyledTableCell({ width: 14, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: item.pic || 'Tim Kombel', align: AlignmentType.CENTER, size: 16, margins: { top: 45, bottom: 45, left: 50, right: 50 } }),
        ],
      }));

      const totalSemSesi = semMonths.reduce((acc, m) => acc + monthWeekHit[m].size, 0);
      const summaryRow = new TableRow({
        cantSplit: true,
        children: [
          createStyledTableCell({ width: 38, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, colSpan: 2, text: 'Jumlah Pertemuan HBG per Bulan (1×/Pekan)', bold: true, align: AlignmentType.RIGHT, shading: 'E2E8F0', size: 16 }),
          ...semMonths.map(m =>
            createStyledTableCell({ width: 8, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, colSpan: 4, text: `${monthWeekHit[m].size}×`, bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: 16 })
          ),
          createStyledTableCell({ width: 14, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: `Total: ${totalSemSesi} Sesi`, bold: true, align: AlignmentType.CENTER, shading: 'DCFCE7', size: 16, color: '166534' }),
        ],
      });

      return [
        createTableCaption(captionNo, semTitle),
        createFixedTable(colPcts, [headerRow1, headerRow2, ...bodyRows, summaryRow], borderLight, LANDSCAPE_TABLE_WIDTH_TWIPS),
      ];
    };

    const enrichedHbg = actionList.map(item => ({ item, slots: resolveWeeklySlotSet(item) }));
    const smt1Months = ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const smt2Months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];
    const smt1Items = enrichedHbg.filter(({ slots }) => smt1Months.some(m => [1, 2, 3, 4].some(w => slots.has(`${m}-${w}`))));
    const smt2Items = enrichedHbg.filter(({ slots }) => smt2Months.some(m => [1, 2, 3, 4].some(w => slots.has(`${m}-${w}`))));

    landscapeActionChildren.push(
      createSubHeader('C', 'Matriks Jadwal Mingguan Hari Belajar Guru (1 Pekan Sekali / 4 Pekan per Bulan)'),
      createBodyParagraph(
        `Program Hari Belajar Guru (HBG) dilaksanakan secara rutin setiap pekan pada ${hbgJadwal}. Distribusi topik pertemuan mingguan sepanjang Semester Ganjil dan Semester Genap (angka 1–4 menunjukkan Pekan ke-1 s.d. Pekan ke-4 setiap bulan) disajikan sebagai berikut:`,
        false
      ),
      ...buildHbgSemesterTable(
        'Matriks Jadwal Mingguan HBG — Semester Ganjil (Juli – Desember)',
        '3.2a',
        smt1Months,
        smt1Items.length > 0 ? smt1Items : enrichedHbg
      ),
      createPageBreak(),
      ...buildHbgSemesterTable(
        'Matriks Jadwal Mingguan HBG — Semester Genap (Januari – Juni)',
        '3.2b',
        smt2Months,
        smt2Items.length > 0 ? smt2Items : enrichedHbg
      )
    );
  } else if (actionList.length > 0) {
    landscapeActionChildren.push(createSubHeader('C', 'Matriks Rencana Aksi (Action Plan 12 Bulan)'));
    landscapeActionChildren.push(
      createBodyParagraph(
        'Matriks berikut merangkum jadwal distribusi implementasi program kerja sepanjang 12 bulan Tahun Ajaran berjalan:'
      )
    );
    landscapeActionChildren.push(createTableCaption('3.2', 'Matriks Rencana Aksi (Action Plan 12 Bulan)'));

    const monthHeaders = ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];

    // Lebar kolom persentase bulat total 100%: 4 + 34 + (12 * 4 = 48) + 14 = 100% (A4 Landscape 13436 twips)
    const actColPcts = [4, 34, ...monthHeaders.map(() => 4), 14];
    const actHeaderRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 4, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE, margins: { top: 60, bottom: 60, left: 40, right: 40 } }),
        createStyledTableCell({ width: 34, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: 'Nama Kegiatan Program', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE }),
        ...monthHeaders.map(m =>
          createStyledTableCell({
            width: 4,
            totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS,
            text: m,
            bold: true,
            align: AlignmentType.CENTER,
            shading: 'E2E8F0',
            size: 17,
            margins: { top: 50, bottom: 50, left: 20, right: 20 },
          })
        ),
        createStyledTableCell({ width: 14, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: 'Penanggung Jawab', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE }),
      ],
    });

    const actRows = actionList.map((a, i) => {
      const activeMonths = Array.isArray(a.bulan) ? a.bulan : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
      return new TableRow({
        cantSplit: true,
        children: [
          createStyledTableCell({ width: 4, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: String(a.no || i + 1), align: AlignmentType.CENTER, size: SIZE_TABLE, margins: { top: 50, bottom: 50, left: 40, right: 40 } }),
          createStyledTableCell({ width: 34, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: a.kegiatan, size: SIZE_TABLE }),
          ...monthHeaders.map((_, mIdx) => {
            const isChecked = activeMonths.includes(mIdx + 1) || activeMonths.length === 12;
            return new TableCell({
              width: { size: Math.round((LANDSCAPE_TABLE_WIDTH_TWIPS * 4) / 100), type: WidthType.DXA },
              shading: isChecked ? { fill: 'DCFCE7', type: ShadingType.CLEAR } : undefined,
              verticalAlign: VerticalAlign.CENTER,
              margins: { top: 50, bottom: 50, left: 20, right: 20 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: isChecked ? '✓' : '', bold: true, font: 'Segoe UI Symbol', size: 20, color: '15803D' })],
                }),
              ],
            });
          }),
          createStyledTableCell({ width: 14, totalTwips: LANDSCAPE_TABLE_WIDTH_TWIPS, text: a.pic || 'Tim', align: AlignmentType.CENTER, size: 17 }),
        ],
      });
    });

    landscapeActionChildren.push(
      createFixedTable(actColPcts, [actHeaderRow, ...actRows], borderLight, LANDSCAPE_TABLE_WIDTH_TWIPS)
    );
  } else {
    mainPart1Children.push(createSubHeader('C', 'Matriks Rencana Aksi (Action Plan 12 Bulan)'));
    mainPart1Children.push(
      createBodyParagraph('Jadwal pelaksanaan program disesuaikan dengan kalender pendidikan satuan pendidikan.')
    );
  }

  // =========================================================================
  // SECTION 5: LANJUTAN PORTRAIT — BAB III (D), BAB IV, BAB V, DAFTAR PUSTAKA, LAMPIRAN
  // =========================================================================
  mainPart2Children.push(createSubHeader('D', 'Dukungan Sarana, Prasarana, dan Anggaran'));
  toArray(b3.sarana_anggaran).forEach(p => {
    mainPart2Children.push(createBodyParagraph(p));
  });

  if (anggaranList.length > 0) {
    mainPart2Children.push(createTableCaption('3.3', 'Estimasi Rencana Anggaran Biaya (RAB) Program'));

    const rabHeaderRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 40, text: 'Uraian Kebutuhan / Kegiatan', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 10, text: 'Vol', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 12, text: 'Satuan', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 18, text: 'Estimasi Biaya', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 14, text: 'Sumber Dana', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
      ],
    });

    let calculatedSum = 0;
    const rabRows = anggaranList.map((item, idx) => {
      if (item && item.total) {
        const n = parseInt(String(item.total).replace(/[^0-9]/g, ''), 10);
        if (!isNaN(n)) calculatedSum += n;
      }
      return new TableRow({
        cantSplit: true,
        children: [
          createStyledTableCell({ width: 6, text: String(item.no || idx + 1), align: AlignmentType.CENTER, size: SIZE_TABLE }),
          createStyledTableCell({ width: 40, text: item.uraian, size: SIZE_TABLE }),
          createStyledTableCell({ width: 10, text: String(item.volume || '1'), align: AlignmentType.CENTER, size: SIZE_TABLE }),
          createStyledTableCell({ width: 12, text: String(item.satuan || 'Paket'), align: AlignmentType.CENTER, size: SIZE_TABLE }),
          createStyledTableCell({ width: 18, text: String(item.total || '-'), bold: true, align: AlignmentType.RIGHT, size: SIZE_TABLE }),
          createStyledTableCell({ width: 14, text: String(item.sumber || 'BOSP'), align: AlignmentType.CENTER, size: SIZE_TABLE }),
        ],
      });
    });

    const totalAnggaranDisplay = calculatedSum > 0
      ? `Rp ${calculatedSum.toLocaleString('id-ID')}`
      : (b3.total_anggaran || '-');

    const rabTotalRow = new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 68, colSpan: 4, text: 'TOTAL ESTIMASI ANGGARAN:', bold: true, align: AlignmentType.RIGHT, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 18, text: totalAnggaranDisplay, bold: true, align: AlignmentType.RIGHT, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 14, text: 'BOSP / RKAS', align: AlignmentType.CENTER, shading: 'E2E8F0', size: 16 }),
      ],
    });

    mainPart2Children.push(
      createFixedTable([6, 40, 10, 12, 18, 14], [rabHeaderRow, ...rabRows, rabTotalRow], borderLight)
    );
  }

  // BAB IV MONITORING, EVALUASI, DAN TINDAK LANJUT
  mainPart2Children.push(createPageBreak());
  mainPart2Children.push(...createBabHeader('IV', 'MONITORING, EVALUASI, DAN TINDAK LANJUT'));

  const b4 = data.bab_4_monitoring_evaluasi || ({} as any);

  mainPart2Children.push(createSubHeader('A', 'Mekanisme Pemantauan Program'));
  toArray(b4.mekanisme).forEach(p => {
    mainPart2Children.push(createBodyParagraph(p));
  });

  mainPart2Children.push(createSubHeader('B', 'Indikator Keberhasilan'));
  const indList = Array.isArray(b4.indikator) ? b4.indikator : [];
  indList.forEach((ind, idx) => {
    mainPart2Children.push(createListItem(`${idx + 1}.`, ind));
  });

  mainPart2Children.push(createSubHeader('C', 'Sistem Evaluasi dan Refleksi Berkala'));
  toArray(b4.evaluasi).forEach(p => {
    mainPart2Children.push(createBodyParagraph(p));
  });

  mainPart2Children.push(createSubHeader('D', 'Tindak Lanjut dan Sistem Apresiasi'));
  toArray(b4.tindak_lanjut).forEach(p => {
    mainPart2Children.push(createBodyParagraph(p));
  });

  // BAB V PENUTUP
  mainPart2Children.push(createPageBreak());
  mainPart2Children.push(...createBabHeader('V', 'PENUTUP'));

  const b5 = data.bab_5_penutup || ({} as any);

  mainPart2Children.push(createSubHeader('A', 'Kesimpulan'));
  toArray(b5.kesimpulan).forEach(p => {
    mainPart2Children.push(createBodyParagraph(p));
  });

  mainPart2Children.push(createSubHeader('B', 'Saran dan Rekomendasi'));
  const saranList = Array.isArray(b5.saran) ? b5.saran : [];
  saranList.forEach((sr, idx) => {
    mainPart2Children.push(createListItem(`${idx + 1}.`, sr));
  });

  // =========================================================================
  // DAFTAR PUSTAKA (STANDAR PENULISAN AKADEMIS — HANGING INDENT)
  // =========================================================================
  mainPart2Children.push(createPageBreak());
  mainPart2Children.push(createFrontMatterHeader('DAFTAR PUSTAKA'));

  const bibliographyEntries: string[] = [];
  const seenBib = new Set<string>();
  const addBib = (entry: string) => {
    const clean = cleanMarkdownSymbols(entry).replace(/^\d+\.\s+/, '').trim();
    if (!clean) return;
    const key = clean.toLowerCase().slice(0, 60);
    if (!seenBib.has(key)) {
      seenBib.add(key);
      bibliographyEntries.push(clean);
    }
  };

  // Rujukan regulasi dari BAB I Dasar Hukum
  dasarHukumList.forEach(dh => addBib(dh));

  // Rujukan akademis & kebijakan nasional inti (disesuaikan dengan konteks dokumen)
  const fullTextCorpus = JSON.stringify({ b1, b2 }).toLowerCase();
  addBib('Kementerian Pendidikan Dasar dan Menengah Republik Indonesia. (2025). *Panduan Implementasi Kurikulum Merdeka dan Penguatan Profil Lulusan Satuan Pendidikan*. Jakarta: Kemendikdasmen RI.');
  if (fullTextCorpus.includes('kolb') || fullTextCorpus.includes('experiential')) {
    addBib('Kolb, D. A. (2015). *Experiential Learning: Experience as the Source of Learning and Development* (2nd ed.). Upper Saddle River, NJ: Pearson Education.');
  }
  if (fullTextCorpus.includes('bandura') || tId === '7kaih' || tId === 'keagamaan') {
    addBib('Bandura, A. (1977). *Social Learning Theory*. Englewood Cliffs, NJ: Prentice-Hall.');
  }
  if (fullTextCorpus.includes('wenger') || fullTextCorpus.includes('knowles') || tId === 'hari-belajar-guru') {
    addBib('Wenger, E. (1998). *Communities of Practice: Learning, Meaning, and Identity*. Cambridge: Cambridge University Press.');
  }
  if (fullTextCorpus.includes('dewantara') || fullTextCorpus.includes('ing ngarso') || tId === 'kokurikuler-p5' || tId === '7kaih') {
    addBib('Dewantara, K. H. (2011). *Karya Ki Hadjar Dewantara Bagian Pertama: Pendidikan*. Yogyakarta: Majelis Luhur Persatuan Tamansiswa.');
  }

  bibliographyEntries.sort((a, b) => a.localeCompare(b, 'id'));
  bibliographyEntries.forEach(ref => {
    mainPart2Children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        indent: { left: 720, hanging: 720 },
        spacing: { before: 40, after: 100, line: LINE_SPACING },
        children: createAcademicRuns(ref, { size: SIZE_BODY }),
      })
    );
  });

  // =========================================================================
  // LAMPIRAN-LAMPIRAN (TATA NASKAH DINAS RESMI)
  // =========================================================================
  mainPart2Children.push(createPageBreak());
  mainPart2Children.push(
    createFrontMatterHeader('LAMPIRAN-LAMPIRAN'),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 0, after: 260 },
      children: [
        new TextRun({
          text: 'SURAT KEPUTUSAN TIM PELAKSANA, INSTRUMEN OPERASIONAL, DAN JURNAL KEGIATAN',
          font: FONT_NAME,
          size: SIZE_SUBTITLE,
          color: '475569',
        }),
      ],
    })
  );

  // Lampiran 1: SK Tim Pelaksana Resmi (Tata Naskah Dinas Permendagri 1/2023 & 83/2022)
  const skNomor = data.lampiran?.sk_tim?.nomor_sk || `400.3.5/${tahun}/SK-PROG/01`;
  const skTentang = data.lampiran?.sk_tim?.tentang
    || `PEMBENTUKAN TIM PELAKSANA ${cleanMarkdownSymbols(meta.judul_program || 'PROGRAM SEKOLAH').toUpperCase()}`;

  const skKopElements = meta.kop_surat_url
    ? await generateKopSuratDocx(meta.kop_surat_url, false).catch(() => [])
    : [];

  mainPart2Children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      keepNext: true,
      spacing: { before: 120, after: 120 },
      children: [
        new TextRun({
          text: 'LAMPIRAN 1: SURAT KEPUTUSAN (SK) TIM PELAKSANA PROGRAM',
          bold: true,
          font: FONT_NAME,
          size: SIZE_SUB_HEADER,
        }),
      ],
    }),
    ...skKopElements,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 80, after: 140 },
      children: [
        new TextRun({
          text: `KEPUTUSAN KEPALA ${sanitizeText(meta.nama_sekolah || 'SATUAN PENDIDIKAN').toUpperCase()}`,
          bold: true,
          font: FONT_NAME,
          size: SIZE_BODY,
        }),
        new TextRun({
          text: `Nomor: ${skNomor}`,
          font: FONT_NAME,
          size: SIZE_BODY,
          break: 1,
        }),
        new TextRun({
          text: 'TENTANG',
          bold: true,
          font: FONT_NAME,
          size: SIZE_BODY,
          break: 1,
        }),
        new TextRun({
          text: skTentang,
          bold: true,
          font: FONT_NAME,
          size: SIZE_BODY,
          break: 1,
        }),
        new TextRun({
          text: `TAHUN AJARAN ${meta.tahun_ajaran || '2025/2026'}`,
          bold: true,
          font: FONT_NAME,
          size: SIZE_BODY,
          break: 1,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 60, after: 120 },
      children: [
        new TextRun({
          text: `KEPALA ${sanitizeText(meta.nama_sekolah || 'SATUAN PENDIDIKAN').toUpperCase()},`,
          bold: true,
          font: FONT_NAME,
          size: SIZE_BODY,
        }),
      ],
    })
  );

  // Konsiderans Menimbang & Mengingat dalam tabel 2 kolom tanpa border sesuai Tata Naskah Dinas
  const mengingatItems = (dasarHukumList.length > 0
    ? dasarHukumList.slice(0, 5)
    : [
      'Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;',
      'Peraturan Pemerintah Nomor 4 Tahun 2022 tentang Perubahan atas PP Nomor 57 Tahun 2021 tentang Standar Nasional Pendidikan;',
      'Peraturan Menteri Pendidikan Dasar dan Menengah terkait implementasi kurikulum dan penguatan karakter satuan pendidikan.',
    ]
  ).map((dh, idx) => createListItem(`${idx + 1}.`, dh));

  const skConsWidths = pctWidthsToDxa([18, 4, 78]);
  mainPart2Children.push(
    createFixedTable(
      [18, 4, 78],
      [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: skConsWidths[0], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              children: [new Paragraph({ spacing: { line: LINE_SPACING }, children: [new TextRun({ text: 'Menimbang', bold: true, font: FONT_NAME, size: SIZE_BODY })] })],
            }),
            new TableCell({
              width: { size: skConsWidths[1], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: LINE_SPACING }, children: [new TextRun({ text: ':', font: FONT_NAME, size: SIZE_BODY })] })],
            }),
            new TableCell({
              width: { size: skConsWidths[2], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              children: [
                createListItem('a.', `bahwa demi kelancaran, akuntabilitas, dan kesinambungan pelaksanaan ${cleanMarkdownSymbols(meta.judul_program || 'Program Sekolah')} Tahun Ajaran ${meta.tahun_ajaran || '2025/2026'}, perlu dibentuk Tim Pelaksana Program;`),
                createListItem('b.', 'bahwa pendidik dan tenaga kependidikan yang namanya tercantum dalam lampiran keputusan ini dipandang cakap dan memenuhi syarat untuk melaksanakan tugas dimaksud.'),
              ],
            }),
          ],
        }),
        new TableRow({
          children: [
            new TableCell({
              width: { size: skConsWidths[0], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              children: [new Paragraph({ spacing: { before: 80, line: LINE_SPACING }, children: [new TextRun({ text: 'Mengingat', bold: true, font: FONT_NAME, size: SIZE_BODY })] })],
            }),
            new TableCell({
              width: { size: skConsWidths[1], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, line: LINE_SPACING }, children: [new TextRun({ text: ':', font: FONT_NAME, size: SIZE_BODY })] })],
            }),
            new TableCell({
              width: { size: skConsWidths[2], type: WidthType.DXA },
              verticalAlign: VerticalAlign.TOP,
              children: mengingatItems,
            }),
          ],
        }),
      ],
      ttdBorder
    ),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 160, after: 100 },
      children: [new TextRun({ text: 'MEMUTUSKAN:', bold: true, font: FONT_NAME, size: SIZE_BODY })],
    }),
    createFixedTable(
      [18, 4, 78],
      [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: skConsWidths[0], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ spacing: { line: LINE_SPACING }, children: [new TextRun({ text: 'Menetapkan', bold: true, font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[1], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: LINE_SPACING }, children: [new TextRun({ text: ':', font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[2], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [createBodyParagraph(`KEPUTUSAN KEPALA ${sanitizeText(meta.nama_sekolah || 'SATUAN PENDIDIKAN').toUpperCase()} TENTANG ${skTentang} TAHUN AJARAN ${meta.tahun_ajaran || '2025/2026'}.`, false)] }),
          ],
        }),
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: skConsWidths[0], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ spacing: { line: LINE_SPACING }, children: [new TextRun({ text: 'KESATU', bold: true, font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[1], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: LINE_SPACING }, children: [new TextRun({ text: ':', font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[2], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [createBodyParagraph('Menetapkan susunan Tim Pelaksana Program beserta uraian tugas pokok dan tanggung jawab sebagaimana tercantum pada tabel di bawah ini.', false)] }),
          ],
        }),
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: skConsWidths[0], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ spacing: { line: LINE_SPACING }, children: [new TextRun({ text: 'KEDUA', bold: true, font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[1], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: LINE_SPACING }, children: [new TextRun({ text: ':', font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[2], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [createBodyParagraph('Tim Pelaksana sebagaimana dimaksud pada Diktum KESATU wajib melaksanakan tugas secara profesional dan melaporkan perkembangan pelaksanaan program secara berkala kepada Kepala Sekolah.', false)] }),
          ],
        }),
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: skConsWidths[0], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ spacing: { line: LINE_SPACING }, children: [new TextRun({ text: 'KETIGA', bold: true, font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[1], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: LINE_SPACING }, children: [new TextRun({ text: ':', font: FONT_NAME, size: SIZE_BODY })] })] }),
            new TableCell({ width: { size: skConsWidths[2], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, children: [createBodyParagraph('Keputusan ini mulai berlaku sejak tanggal ditetapkan, dan apabila di kemudian hari terdapat kekeliruan akan dilakukan perbaikan sebagaimana mestinya.', false)] }),
          ],
        }),
      ],
      ttdBorder
    )
  );

  if (timList.length > 0) {
    mainPart2Children.push(
      new Paragraph({
        keepNext: true,
        spacing: { before: 140, after: 80 },
        children: [
          new TextRun({
            text: 'Susunan Personalia Tim Pelaksana:',
            bold: true,
            font: FONT_NAME,
            size: SIZE_BODY,
          }),
        ],
      })
    );

    const timSkHeaderRow = new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: 'No', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 25, text: 'Jabatan dalam Tim', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 23, text: 'Nama Pelaksana', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
        createStyledTableCell({ width: 46, text: 'Tugas Pokok & Tanggung Jawab', bold: true, align: AlignmentType.CENTER, shading: 'E2E8F0', size: SIZE_TABLE_HEADER }),
      ],
    });

    const timSkRows = timList.map((t, i) => new TableRow({
      cantSplit: true,
      children: [
        createStyledTableCell({ width: 6, text: String(t.no || i + 1), align: AlignmentType.CENTER, size: SIZE_TABLE }),
        createStyledTableCell({ width: 25, text: t.jabatan, bold: true, size: SIZE_TABLE }),
        createStyledTableCell({ width: 23, text: t.nama, size: SIZE_TABLE }),
        createStyledTableCell({ width: 46, text: t.tugas, size: SIZE_TABLE, align: AlignmentType.LEFT }),
      ],
    }));

    mainPart2Children.push(
      createFixedTable([6, 25, 23, 46], [timSkHeaderRow, ...timSkRows], borderLight)
    );
  }

  // Paragraf pemisah wajib agar Microsoft Word tidak menggabungkan tabel Susunan Personalia dengan tabel TTD
  mainPart2Children.push(createTableSpacer(140, 80));

  // Blok Penetapan & Tanda Tangan Kepala Sekolah pada SK Lampiran 1
  const skTtdWidths = pctWidthsToDxa([52, 48]);
  mainPart2Children.push(
    createFixedTable(
      [52, 48],
      [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({ width: { size: skTtdWidths[0], type: WidthType.DXA }, children: [new Paragraph({ children: [] })] }),
            new TableCell({
              width: { size: skTtdWidths[1], type: WidthType.DXA },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 120, after: 40 },
                  tabStops: [{ type: TabStopType.LEFT, position: 1900 }],
                  children: [
                    new TextRun({ text: 'Ditetapkan di', font: FONT_NAME, size: SIZE_BODY }),
                    new TextRun({ text: `\t: ${kotaDisplay}`, font: FONT_NAME, size: SIZE_BODY }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 120 },
                  tabStops: [{ type: TabStopType.LEFT, position: 1900 }],
                  children: [
                    new TextRun({ text: 'Pada tanggal', font: FONT_NAME, size: SIZE_BODY }),
                    new TextRun({ text: `\t: ${tanggalPengesahan}`, font: FONT_NAME, size: SIZE_BODY }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 40, after: 760 },
                  children: [
                    new TextRun({ text: `Kepala ${meta.nama_sekolah || 'Sekolah'},`, bold: true, font: FONT_NAME, size: SIZE_BODY }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  children: [
                    new TextRun({ text: ksName, bold: true, underline: {}, font: FONT_NAME, size: SIZE_BODY }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  children: [
                    new TextRun({ text: ksNip, font: FONT_NAME, size: SIZE_BODY }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
      ttdBorder
    )
  );

  // Lampiran 2 & 3: Dimulai di halaman baru agar tidak menumpuk di bawah SK Lampiran 1
  const dynamicLampiranElements = buildTemplateSpecificLampiran(meta.template_id || 'kokurikuler-p5', meta, tahun);
  if (dynamicLampiranElements.length > 0) {
    mainPart2Children.push(createPageBreak(), ...dynamicLampiranElements);
  }

  // =========================================================================
  // Document Configuration: Multi-Section Standar Akademis Indonesia
  // - Section 1: Cover (A4 Portrait 4-4-3-3 cm, tanpa nomor halaman)
  // - Section 2: Bagian Awal (A4 Portrait 4-4-3-3 cm, Romawi kecil i, ii, iii, iv)
  // - Section 3: BAB I–III(A,B) (A4 Portrait 4-4-3-3 cm, Angka Arab mulai 1)
  // - Section 4: Matriks Action Plan 12 Bulan (A4 Landscape 3-3-3-3 cm, Angka Arab lanjutan)
  // - Section 5: BAB III(D)–Lampiran (A4 Portrait 4-4-3-3 cm, Angka Arab lanjutan)
  // =========================================================================
  const portraitPageSize = {
    orientation: PageOrientation.PORTRAIT,
    width: 11906, // A4 Portrait width (210mm)
    height: 16838, // A4 Portrait height (297mm)
  };

  const landscapePageSize = {
    orientation: PageOrientation.LANDSCAPE,
    width: 11906, // docx swaps width & height when orientation is LANDSCAPE -> w=16838, h=11906
    height: 16838,
  };

  const sections: any[] = [
    // Section 1: Cover (tanpa nomor halaman)
    {
      properties: {
        page: {
          size: portraitPageSize,
          margin: MARGIN_ACADEMIC_PORTRAIT,
        },
      },
      children: coverChildren,
    },
    // Section 2: Bagian Awal (nomor halaman Romawi kecil: i, ii, iii, iv)
    {
      properties: {
        page: {
          size: portraitPageSize,
          margin: MARGIN_ACADEMIC_PORTRAIT,
          pageNumbers: {
            start: 1,
            formatType: NumberFormat.LOWER_ROMAN,
          },
        },
      },
      footers: {
        default: createPageNumberFooter(),
      },
      children: frontMatterChildren,
    },
    // Section 3: Isi Utama Bagian 1 (nomor halaman Arab mulai dari 1)
    {
      properties: {
        page: {
          size: portraitPageSize,
          margin: MARGIN_ACADEMIC_PORTRAIT,
          pageNumbers: {
            start: 1,
            formatType: NumberFormat.DECIMAL,
          },
        },
      },
      footers: {
        default: createPageNumberFooter(),
      },
      children: mainPart1Children,
    },
  ];

  if (landscapeActionChildren.length > 0) {
    // Section 4: Matriks Action Plan 12 Bulan (A4 Landscape, penomoran Arab berlanjut)
    sections.push({
      properties: {
        page: {
          size: landscapePageSize,
          margin: MARGIN_ACADEMIC_LANDSCAPE,
          pageNumbers: {
            formatType: NumberFormat.DECIMAL,
          },
        },
      },
      footers: {
        default: createPageNumberFooter(),
      },
      children: landscapeActionChildren,
    });
  }

  // Section 5: Lanjutan BAB III(D) RAB, BAB IV, BAB V, Daftar Pustaka, Lampiran 1–3
  sections.push({
    properties: {
      page: {
        size: portraitPageSize,
        margin: MARGIN_ACADEMIC_PORTRAIT,
        pageNumbers: {
          formatType: NumberFormat.DECIMAL,
        },
      },
    },
    footers: {
      default: createPageNumberFooter(),
    },
    children: mainPart2Children,
  });

  const doc = new Document({ sections });

  const buffer = await Packer.toBuffer(doc);
  return new Uint8Array(buffer);
}

/**
 * Unduh Lembar Refleksi & Rubrik Saja (DOCX Terpisah untuk Murid & Fasilitator)
 * Berisi Lampiran 2 (Rubrik Asesmen) dan Lampiran 3 (Lembar Refleksi / Jurnal) siap cetak dan fotokopi.
 */
export async function generateProgramLampiranOnlyDocxBuffer(
  data: ProgramSekolahData
): Promise<Uint8Array> {
  const meta = data.metadata || ({} as any);
  const tahun = meta.tahun_ajaran ? meta.tahun_ajaran.split('/')[0] : String(new Date().getFullYear());
  const kota = String(meta.kota || '').trim();

  const children: (Paragraph | Table)[] = [];

  // Header Identitas Berkas Lampiran
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 60 },
      children: [
        new TextRun({
          text: sanitizeText((meta.nama_sekolah || 'SATUAN PENDIDIKAN').toUpperCase()),
          bold: true,
          font: FONT_NAME,
          size: SIZE_BAB_HEADER,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 80 },
      children: [
        new TextRun({
          text: 'INSTRUMEN ASESMEN AUTENTIK & LEMBAR REFLEKSI DIRI MURID',
          bold: true,
          font: FONT_NAME,
          size: SIZE_SUB_HEADER,
          color: '1E293B',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 120 },
      children: [
        new TextRun({
          text: sanitizeText(`${meta.judul_program || 'Program Sekolah'} - Tahun Ajaran ${meta.tahun_ajaran || '2025/2026'}`),
          italics: true,
          font: FONT_NAME,
          size: SIZE_BODY,
          color: '475569',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 200 },
      border: {
        bottom: {
          style: BorderStyle.SINGLE,
          size: 12,
          color: '94A3B8',
        },
      },
    })
  );

  // Lampiran 2 & 3: Template-Specific Dynamic Attachments
  const dynamicLampiranElements = buildTemplateSpecificLampiran(meta.template_id || 'kokurikuler-p5', meta, tahun);
  children.push(...dynamicLampiranElements);

  // Kolom Tanda Tangan & Paraf (3 Kolom: Orang Tua, Murid, Guru / Fasilitator)
  const ttdBorder = {
    top: { style: BorderStyle.NONE },
    bottom: { style: BorderStyle.NONE },
    left: { style: BorderStyle.NONE },
    right: { style: BorderStyle.NONE },
    insideHorizontal: { style: BorderStyle.NONE },
    insideVertical: { style: BorderStyle.NONE },
  };

  children.push(
    new Paragraph({
      spacing: { before: 300, after: 100 },
      children: [
        new TextRun({
          text: `${kota ? `${kota}, ` : ''}.................................... ${tahun}`,
          font: FONT_NAME,
          size: SIZE_BODY,
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: ttdBorder,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({ text: 'Mengetahui,', font: FONT_NAME, size: SIZE_BODY }),
                    new TextRun({ text: 'Orang Tua / Wali Murid', font: FONT_NAME, size: SIZE_BODY, break: 1 }),
                  ],
                }),
                new Paragraph({ spacing: { before: 700 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: '( ........................................ )', font: FONT_NAME, size: SIZE_BODY })] }),
              ],
            }),
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: 'Murid yang Bersangkutan', font: FONT_NAME, size: SIZE_BODY })],
                }),
                new Paragraph({ spacing: { before: 700 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: '( ........................................ )', font: FONT_NAME, size: SIZE_BODY })] }),
              ],
            }),
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [new TextRun({ text: 'Guru / Fasilitator Pendamping', font: FONT_NAME, size: SIZE_BODY })],
                }),
                new Paragraph({ spacing: { before: 700 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: `( ${meta.penyusun || '........................................'} )`, bold: true, font: FONT_NAME, size: SIZE_BODY })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: meta.nip_penyusun ? `NIP. ${meta.nip_penyusun}` : '', font: FONT_NAME, size: SIZE_BODY })] }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.PORTRAIT,
              width: 11906,
              height: 16838,
            },
            margin: {
              top: 1701,
              bottom: 1701,
              left: 2268,
              right: 1701,
            },
          },
        },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  return new Uint8Array(buffer);
}
