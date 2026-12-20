/**
 * DOCX Document Generator for Surat and Program Kerja
 * Uses docx library to generate Word documents
 */

import {
    Document,
    Paragraph,
    TextRun,
    AlignmentType,
    HeadingLevel,
    PageBreak,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    Packer,
    Header,
    Footer,
    PageNumber,
    NumberFormat,
    convertInchesToTwip,
    TabStopType,
    LeaderType,
    HeightRule,
    VerticalAlign,
    ImageRun,
} from 'docx';


import { SuratData, ProkerData, LaporanData, KKGSettings, Kegiatan, RppInputData, RppContentData, FONT_FAMILY, FONT_SIZE_NORMAL, FONT_SIZE_SMALL, FONT_SIZE_HEADER, FONT_SIZE_TITLE } from './types';

import { sanitizeText, cleanMarkdownSymbols, parseMarkdownToTextRuns, createRichParagraph, createParagraph, parseMarkdownTable, createKegiatanTable, createTableCell, createLembarPengesahan, createSignatureCell, parseContentToParagraphs, createAgendaTable, createLampiranStruktur, base64toBuffer, getHeaderWithLogo, createMetadataTable, createSignatureBlock, base64ToBytes, findRealMainBodyStartIndex } from './helpers';

// Standar Margin Akademis Indonesia A4: Atas 4cm, Kiri 4cm, Bawah 3cm, Kanan 3cm (1 cm = 567 twips)
const PROKER_ACADEMIC_MARGIN = {
    top: 2268,
    right: 1701,
    bottom: 1701,
    left: 2268,
};

function formatProkerRegion(kabupaten?: string): string {
    const clean = String(kabupaten || '').trim();
    if (!clean) return '';
    if (/^(kota|kabupaten|kab\.)\s+/i.test(clean)) {
        return clean.toUpperCase();
    }
    return `KABUPATEN ${clean.toUpperCase()}`;
}

export function splitProkerFrontMatter(rawText: string): { frontMatter: string; mainBody: string } {
    const text = String(rawText || '');
    const lines = text.split(/\r?\n/);
    const babIdx = findRealMainBodyStartIndex(lines);
    if (babIdx <= 0) {
        return { frontMatter: '', mainBody: text };
    }
    return {
        frontMatter: lines.slice(0, babIdx).join('\n').trim(),
        mainBody: lines.slice(babIdx).join('\n').trim(),
    };
}

export function generateProkerDocx(data: ProkerData, settings: KKGSettings): Document {
    // Split front matter (KATA PENGANTAR & DAFTAR ISI -> Section 2 Lower Roman ii-iii)
    // from Main Body (BAB I onward -> Section 3 Arabic 1+)
    const { frontMatter, mainBody } = splitProkerFrontMatter(data.isi_dokumen);
    const frontMatterElements = frontMatter
        ? parseContentToParagraphs(frontMatter, data.kegiatan, settings)
        : [];
    const contentElements = parseContentToParagraphs(mainBody, data.kegiatan, settings, {
        suppressFirstPageBreak: true,
    });

    // Create lembar pengesahan (Section 2 page i, followed by Kata Pengantar ii & Daftar Isi iii)
    const lembarPengesahan = createLembarPengesahan(settings, data.created_at, { includeLeadingPageBreak: false });

    const regionUpper = formatProkerRegion(settings.kabupaten);
    const kecUpper = String(settings.kecamatan || '').trim().toUpperCase();
    const parsedYear = new Date(data.created_at || Date.now()).getFullYear();
    const coverYear = isNaN(parsedYear) ? String(data.tahun_ajaran || '').split('/')[0] || String(new Date().getFullYear()) : String(parsedYear);

    const doc = new Document({
        creator: `Portal Digital ${settings.nama_kkg || 'KKG'}`,
        title: `Program Kerja KKG - Tahun Ajaran ${data.tahun_ajaran}`,
        description: `Program Kerja Tahunan ${settings.nama_kkg || 'KKG'}`,
        styles: {
            default: {
                document: {
                    run: {
                        font: FONT_FAMILY,
                        size: FONT_SIZE_NORMAL,
                    },
                    paragraph: {
                        spacing: { line: 360 }, // 1.5 line spacing standar akademis
                    },
                },
            },
        },
        sections: [
            // Section 1: Cover Page (A4 4-4-3-3 cm, tanpa nomor halaman)
            {
                properties: {
                    page: {
                        size: { width: 11906, height: 16838 },
                        margin: PROKER_ACADEMIC_MARGIN,
                    },
                    titlePage: true,
                },
                children: [
                    new Paragraph({ spacing: { before: 1200 } }),
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 240 },
                        children: [
                            new TextRun({
                                text: 'PROGRAM KERJA TAHUNAN',
                                font: FONT_FAMILY,
                                size: 48, // 24pt
                                bold: true,
                            }),
                        ],
                    }),
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 120 },
                        children: [
                            new TextRun({
                                text: (settings.nama_kkg || settings.nama_organisasi || 'KELOMPOK KERJA GURU (KKG)').toUpperCase(),
                                font: FONT_FAMILY,
                                size: 36, // 18pt
                                bold: true,
                            }),
                        ],
                    }),
                    ...(kecUpper ? [
                        new Paragraph({
                            alignment: AlignmentType.CENTER,
                            spacing: { after: 100 },
                            children: [
                                new TextRun({
                                    text: `KECAMATAN ${kecUpper}`,
                                    font: FONT_FAMILY,
                                    size: 32, // 16pt
                                    bold: true,
                                }),
                            ],
                        }),
                    ] : []),
                    ...(regionUpper ? [
                        new Paragraph({
                            alignment: AlignmentType.CENTER,
                            spacing: { after: 480 },
                            children: [
                                new TextRun({
                                    text: regionUpper,
                                    font: FONT_FAMILY,
                                    size: 32, // 16pt
                                    bold: true,
                                }),
                            ],
                        }),
                    ] : []),
                    new Paragraph({ spacing: { before: 360 } }),
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        border: {
                            top: { style: BorderStyle.DOUBLE, size: 6, color: '000000' },
                            bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000' },
                            left: { style: BorderStyle.DOUBLE, size: 6, color: '000000' },
                            right: { style: BorderStyle.DOUBLE, size: 6, color: '000000' },
                        },
                        spacing: { before: 120, after: 120 },
                        children: [
                            new TextRun({
                                text: `TAHUN AJARAN ${data.tahun_ajaran}`,
                                font: FONT_FAMILY,
                                size: 34, // 17pt
                                bold: true,
                            }),
                        ],
                    }),
                    new Paragraph({ spacing: { before: 1200 } }),
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                            new TextRun({
                                text: regionUpper ? `DINAS PENDIDIKAN ${regionUpper}` : 'DINAS PENDIDIKAN',
                                font: FONT_FAMILY,
                                size: FONT_SIZE_HEADER,
                                bold: true,
                            }),
                        ],
                    }),
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 120 },
                        children: [
                            new TextRun({
                                text: `TAHUN ${coverYear}`,
                                font: FONT_FAMILY,
                                size: FONT_SIZE_HEADER,
                                bold: true,
                            }),
                        ],
                    }),
                ],
            },
            // Section 2: Front Matter — Lembar Pengesahan (i), Kata Pengantar (ii), Daftar Isi (iii)
            {
                properties: {
                    page: {
                        size: { width: 11906, height: 16838 },
                        margin: PROKER_ACADEMIC_MARGIN,
                        pageNumbers: {
                            start: 1,
                            formatType: NumberFormat.LOWER_ROMAN,
                        },
                    },
                },
                children: [...lembarPengesahan, ...frontMatterElements],
                footers: {
                    default: new Footer({
                        children: [
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                children: [
                                    new TextRun({
                                        children: [PageNumber.CURRENT],
                                        font: FONT_FAMILY,
                                        size: 20,
                                    }),
                                ],
                            }),
                        ],
                    }),
                },
            },
            // Section 3: Main Content (Angka Arab mulai 1, 4-4-3-3 cm)
            {
                properties: {
                    page: {
                        size: { width: 11906, height: 16838 },
                        margin: PROKER_ACADEMIC_MARGIN,
                        pageNumbers: {
                            start: 1,
                            formatType: NumberFormat.DECIMAL,
                        },
                    },
                },
                children: [...contentElements],
                footers: {
                    default: new Footer({
                        children: [
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                children: [
                                    new TextRun({
                                        text: `Program Kerja ${settings.nama_kkg || 'KKG'} - `,
                                        font: FONT_FAMILY,
                                        size: 20,
                                    }),
                                    new TextRun({
                                        children: [PageNumber.CURRENT],
                                        font: FONT_FAMILY,
                                        size: 20,
                                    }),
                                ],
                            }),
                        ],
                    }),
                },
            },
        ],
    });

    return doc;
}

// ============================================
// Export to Buffer (Cloudflare Workers compatible)
// ============================================

// Helper: Convert base64 string to Uint8Array (works in all JS runtimes)

export async function generateProkerBuffer(data: ProkerData, settings: KKGSettings): Promise<Uint8Array> {
    try {
        const doc = generateProkerDocx(data, settings);
        const base64 = await Packer.toBase64String(doc);
        return base64ToBytes(base64);
    } catch (err: any) {
        console.error('generateProkerBuffer error:', err);
        throw new Error(`Gagal membuat dokumen proker: ${err.message}`);
    }
}

// ============================================
// Laporan Kegiatan Generator
// ============================================

