import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildMenjodohkanRightColumn } from '../public/static/js/menjodohkan-order.js';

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
    if (opts.sections) parts.push(extractText(opts.sections));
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

describe('Paket 1: Menjodohkan determinism & DOCX PG early-grade instruction', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
    installDocxRuntime();
  });

  it('produces deterministic, non-identity right-column order and exact letter mapping', () => {
    const items = [
      { no: 1, soal: 'Ibu kota Jawa Barat', kunci: 'Bandung' },
      { no: 2, soal: 'Ibu kota Jawa Tengah', kunci: 'Semarang' },
      { no: 3, soal: 'Ibu kota Jawa Timur', kunci: 'Surabaya' },
      { no: 4, soal: 'Ibu kota Bali', kunci: 'Denpasar' },
    ];
    const run1 = buildMenjodohkanRightColumn(items);
    const run2 = buildMenjodohkanRightColumn(items);

    expect(run1).toEqual(run2);
    expect(run1.rightCol).toHaveLength(4);
    expect([...run1.rightCol].sort()).toEqual(['Bandung', 'Denpasar', 'Semarang', 'Surabaya']);
    // Every original item's letter points to its exact kunci in rightCol
    items.forEach((item, idx) => {
      const letter = run1.letterByOriginalIndex[idx];
      const pos = letter.charCodeAt(0) - 65;
      expect(run1.rightCol[pos]).toBe(item.kunci);
    });
  });

  it('uses A, B, atau C instruction in DOCX for 3-option PG and matches Menjodohkan key letters', async () => {
    const { generateAsesmenDocx } = await import('../public/static/js/asesmen-docx.js');
    const menjodohkanItems = [
      { no: 2, soal: 'Hewan pemakan tumbuhan', kunci: 'Herbivora' },
      { no: 3, soal: 'Hewan pemakan daging', kunci: 'Karnivora' },
      { no: 4, soal: 'Hewan pemakan segalanya', kunci: 'Omnivora' },
    ];
    const expectedOrder = buildMenjodohkanRightColumn(menjodohkanItems);

    await generateAsesmenDocx({
      pg: [
        {
          no: 1,
          soal: '2 + 3 = ...',
          opsi: { A: '4', B: '5', C: '6' },
          kunci: 'B',
        },
      ],
      isian: {
        type: 'Menjodohkan',
        data: menjodohkanItems,
      },
    } as never, {
      mataPelajaran: 'Matematika',
      jenjangKelas: 'Kelas 2',
      semester: 'Ganjil',
    }, undefined, { allowMissingImages: true });

    const docText = extractText(capturedDocs[0]);
    expect(docText).toContain('huruf A, B, atau C pada jawaban yang paling benar');
    expect(docText).not.toContain('A, B, C, atau D');
    expect(docText).toContain('II. KUNCI JAWABAN MENJODOHKAN');
    expect(docText).toContain(`${expectedOrder.letterByOriginalIndex[0]} (Herbivora)`);
    expect(docText).toContain(`${expectedOrder.letterByOriginalIndex[1]} (Karnivora)`);
    expect(docText).toContain(`${expectedOrder.letterByOriginalIndex[2]} (Omnivora)`);
  });
});
