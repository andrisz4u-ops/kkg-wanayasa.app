import { beforeEach, describe, expect, it, vi } from 'vitest';

const enumValues = new Proxy({}, { get: (_target, key) => String(key) });
const capturedDocs: Array<Record<string, unknown>> = [];
const toBlob = vi.fn(async (doc: Record<string, unknown>) => {
  capturedDocs.push(doc);
  return new Blob(['docx']);
});

class FakeNode {
  options: Record<string, unknown>;
  constructor(options: Record<string, unknown> = {}) {
    this.options = options;
  }
}

function extractText(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(extractText).filter(Boolean).join('\n');
  if (typeof node === 'object') {
    const opts = (node as FakeNode).options || (node as Record<string, unknown>);
    const parts: string[] = [];
    if (typeof opts.text === 'string') parts.push(opts.text);
    if (opts.children) parts.push(extractText(opts.children));
    if (opts.rows) parts.push(extractText(opts.rows));
    return parts.filter(Boolean).join('\n');
  }
  return '';
}

function installDocxRuntime() {
  capturedDocs.length = 0;
  toBlob.mockClear();
  Object.assign(window, {
    docx: {
      TextRun: FakeNode,
      Paragraph: FakeNode,
      Table: FakeNode,
      TableRow: FakeNode,
      TableCell: FakeNode,
      ImageRun: FakeNode,
      Document: FakeNode,
      Header: FakeNode,
      Footer: FakeNode,
      PageBreak: FakeNode,
      Packer: { toBlob },
      AlignmentType: enumValues,
      BorderStyle: enumValues,
      VerticalAlign: enumValues,
      WidthType: enumValues,
      TabStopType: enumValues,
      TabStopPosition: enumValues,
      PageNumber: enumValues,
      UnderlineType: enumValues,
      HeightRule: enumValues,
      TableLayoutType: enumValues,
    },
    state: { settings: {} },
  });
}

describe('Kisi-Kisi 9-column table (Elemen & CP + TP)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
    installDocxRuntime();
  });

  it('builds a 9-column DOCX Kisi-Kisi table with Elemen & CP and TP before Materi Pokok', async () => {
    const { generateAsesmenDocx } = await import('../public/static/js/asesmen-docx.js');
    const data = {
      pg: [
        {
          no: 1,
          elemen: 'Bilangan',
          cp: 'Murid dapat membandingkan dan mengurutkan berbagai pecahan.',
          tp: 'Murid mampu mengurutkan pecahan campuran dari terkecil ke terbesar.',
          materi: 'Pecahan Campuran',
          indikator: 'Disajikan tabel pecahan, murid dapat mengurutkan pecahan.',
          level: 'L1',
          bentuk: 'Pilihan Ganda',
          soal: 'Urutkan pecahan berikut!',
          opsi: { A: '1/2', B: '1/3', C: '1/4', D: '1/5' },
          kunci: 'A',
        },
        {
          no: 2,
          // Legacy item without elemen or tp
          cp: 'Murid dapat mengubah pecahan menjadi desimal.',
          materi: 'Pecahan Desimal',
          indikator: 'Disajikan pecahan biasa, murid dapat mengubah ke desimal.',
          level: 'L2',
          bentuk: 'Pilihan Ganda',
          soal: 'Bentuk desimal dari 1/2 adalah...',
          opsi: { A: '0,2', B: '0,5', C: '0,25', D: '0,75' },
          kunci: 'B',
        },
      ],
    };

    const blob = await generateAsesmenDocx(data as never, {
      mataPelajaran: 'Matematika',
      jenjangKelas: 'Kelas 5',
      semester: 'Ganjil',
    }, undefined, { allowMissingImages: true });

    expect(blob).toBeDefined();
    expect(capturedDocs).toHaveLength(1);

    const sections = (capturedDocs[0] as unknown as FakeNode).options.sections as Array<{ properties?: any; children: FakeNode[] }>;
    const allChildren = sections.flatMap((section) => section.children || []);
    const kisiTable = allChildren.find((node) => {
      const rows = node?.options?.rows as FakeNode[] | undefined;
      if (!Array.isArray(rows) || rows.length < 2) return false;
      return extractText(rows[0]).includes('Elemen & Capaian Pembelajaran (CP)');
    });

    expect(kisiTable).toBeDefined();
    const rows = kisiTable!.options.rows as FakeNode[];
    const headerCells = rows[0].options.children as FakeNode[];
    expect(headerCells).toHaveLength(9);
    expect(headerCells.map((cell) => extractText(cell).trim())).toEqual([
      'No',
      'Elemen & Capaian Pembelajaran (CP)',
      'Tujuan Pembelajaran (TP)',
      'Materi Pokok',
      'Indikator Soal',
      'Level',
      'Bentuk',
      'No.Soal',
      'Kunci',
    ]);

    const row1Cells = rows[1].options.children as FakeNode[];
    expect(row1Cells).toHaveLength(9);
    expect(extractText(row1Cells[1])).toContain('Elemen: Bilangan');
    expect(extractText(row1Cells[1])).toContain('Murid dapat membandingkan dan mengurutkan berbagai pecahan.');
    expect(extractText(row1Cells[2])).toContain('Murid mampu mengurutkan pecahan campuran dari terkecil ke terbesar.');
    expect(extractText(row1Cells[3])).toContain('Pecahan Campuran');

    const row2Cells = rows[2].options.children as FakeNode[];
    expect(extractText(row2Cells[1])).not.toContain('Elemen:');
    expect(extractText(row2Cells[1])).toContain('Murid dapat mengubah pecahan menjadi desimal.');
    expect(extractText(row2Cells[2]).trim()).toBe('-');
  });
});
