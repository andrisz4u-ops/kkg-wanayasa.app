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

import { sanitizeText, cleanMarkdownSymbols, parseMarkdownToTextRuns, createRichParagraph, createParagraph, parseMarkdownTable, createKegiatanTable, createTableCell, createLembarPengesahan, createSignatureCell, parseContentToParagraphs, createAgendaTable, createLampiranStruktur, base64toBuffer, getHeaderWithLogo, createMetadataTable, createSignatureBlock, base64ToBytes } from './helpers';

export async function generateSuratDocx(data: SuratData, settings: KKGSettings): Promise<Document> {
    // Content parsing moved inside sections to handle Lampiran splitting
    const header = await getHeaderWithLogo(settings);
    const isSuratTugas = /tugas|spt|penugasan/i.test(data.jenis_kegiatan || '') || /\/ST\//i.test(data.nomor_surat || '');
    const docLabel = isSuratTugas ? 'Surat Tugas' : 'Surat Undangan';

    const doc = new Document({
        creator: `Portal Digital ${settings.nama_kkg || 'KKG'}`,
        title: `${docLabel} - ${data.jenis_kegiatan}`,
        description: `${docLabel} untuk ${data.jenis_kegiatan}`,
        features: {
            updateFields: false,
        },
        styles: {
            default: {
                document: {
                    run: {
                        font: FONT_FAMILY,
                        size: FONT_SIZE_NORMAL,
                    },
                    paragraph: {
                        spacing: { line: 276 }, // 1.15 line spacing
                    },
                },
            },
        },
        sections: [
            {
                properties: {
                    titlePage: true,
                    page: {
                        size: { width: 11906, height: 16838 },
                        margin: {
                            top: convertInchesToTwip(1),
                            right: convertInchesToTwip(1),
                            bottom: convertInchesToTwip(1),
                            left: convertInchesToTwip(1.25),
                        },
                    },
                },
                headers: {
                    first: header,
                    default: new Header({ children: [] }),
                },
                children: [
                    ...(isSuratTugas ? [
                        createParagraph('SURAT TUGAS', {
                            bold: true,
                            alignment: AlignmentType.CENTER,
                            fontSize: FONT_SIZE_HEADER,
                            spacing: { after: 60 },
                        }),
                        createParagraph(`Nomor: ${data.nomor_surat}`, {
                            alignment: AlignmentType.CENTER,
                            spacing: { after: 200 },
                        }),
                    ] : [
                        // Metadata Table (Nomor, Lampiran, Perihal)
                        createMetadataTable(data),
                    ]),

                    // Body Content (Part 1)
                    ...parseContentToParagraphs(data.isi_surat.split('[LAMPIRAN_STRUKTUR]')[0], [], settings),

                    // Signature Block (Immediately after body)
                    ...createSignatureBlock(data, settings),

                    // Lampiran (if marker exists)
                    ...(data.isi_surat.includes('[LAMPIRAN_STRUKTUR]') ? createLampiranStruktur(settings) : []),
                ],
            },
        ],
    });

    return doc;
}




// ============================================
// Program Kerja Generator
// ============================================


export async function generateSuratBuffer(data: SuratData, settings: KKGSettings): Promise<Uint8Array> {
    try {
        const doc = await generateSuratDocx(data, settings);
        const base64 = await Packer.toBase64String(doc);
        return base64ToBytes(base64);
    } catch (err: any) {
        console.error('generateSuratBuffer error:', err);
        throw new Error(`Gagal membuat dokumen surat: ${err.message}`);
    }
}

