/**
 * DOCX Document Generator for Surat and Program Kerja
 * Uses docx library to generate Word documents
 */

import { fetchSafeRasterImage, detectRasterImageMagic } from '../url-safety';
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



export function replacePesertaDidik(text: any): string {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/lembar\s+kerja\s+peserta\s+didik\s*\((?:lkpd|lkm)\)/gi, 'Lembar Kerja Murid (LKM)')
        .replace(/lembar\s+kerja\s+peserta\s+didik/gi, 'Lembar Kerja Murid')
        .replace(/peserta\s+didik/gi, (match) => {
            if (match === 'PESERTA DIDIK') return 'MURID';
            if (match === 'peserta didik') return 'murid';
            return 'Murid';
        });
}

export function sanitizeText(text: any): string {
    if (text === null || text === undefined) return '';
    const replaced = replacePesertaDidik(text);
    // Remove control characters that are invalid in XML and can cause DOCX corruption
    // This allows: tab (\t), line feed (\n), carriage return (\r)
    return replaced.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u10000-\u10FFFF]/g, '');
}

export function cleanMarkdownSymbols(text: string): string {
    const sanitized = sanitizeText(text);
    return sanitized
        // Remove bold markers **text** or __text__
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        // Remove italic markers *text* or _text_
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/_([^_]+)_/g, '$1')
        // Remove headers ###
        .replace(/^#{1,6}\s+/gm, '')
        // Remove bullet markers at start
        .replace(/^[\*\-•]\s+/gm, '• ')
        // Remove markdown links [text](url) -> text
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        // Remove code backticks
        .replace(/`([^`]+)`/g, '$1')
        // Clean up multiple spaces
        .replace(/\s+/g, ' ')
        .trim();
}

// Parse markdown text into TextRun array with formatting
export function parseMarkdownToTextRuns(text: string, baseFontSize: number = FONT_SIZE_NORMAL): TextRun[] {
    const sanitizedText = sanitizeText(text);
    const runs: TextRun[] = [];
    let remaining = sanitizedText;

    // Pattern to match bold (**text**) and italic (*text*)
    const pattern = /(\*\*([^*]+)\*\*|\*([^*]+)\*|__([^_]+)__|_([^_]+)_)/;

    while (remaining.length > 0) {
        const match = remaining.match(pattern);

        if (!match || match.index === undefined) {
            // No more formatting, add remaining as plain text
            if (remaining.trim()) {
                runs.push(new TextRun({
                    text: remaining,
                    font: FONT_FAMILY,
                    size: baseFontSize,
                }));
            }
            break;
        }

        // Add text before the match as plain text
        if (match.index > 0) {
            runs.push(new TextRun({
                text: remaining.substring(0, match.index),
                font: FONT_FAMILY,
                size: baseFontSize,
            }));
        }

        // Determine if it's bold or italic
        const fullMatch = match[0];
        const isBold = fullMatch.startsWith('**') || fullMatch.startsWith('__');
        const content = match[2] || match[3] || match[4] || match[5] || '';

        runs.push(new TextRun({
            text: content,
            font: FONT_FAMILY,
            size: baseFontSize,
            bold: isBold,
            italics: !isBold,
        }));

        // Move past the match
        remaining = remaining.substring(match.index + fullMatch.length);
    }

    return runs.length > 0 ? runs : [new TextRun({ text: text, font: FONT_FAMILY, size: baseFontSize })];
}

// Create paragraph with rich text (markdown parsed)
export function createRichParagraph(text: string, options: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    alignment?: typeof AlignmentType[keyof typeof AlignmentType];
    spacing?: { before?: number; after?: number; line?: number };
    indent?: { left?: number; right?: number; firstLine?: number };
    fontSize?: number;
    color?: string;
    parseMarkdown?: boolean;
} = {}): Paragraph {
    const parseMarkdown = options.parseMarkdown !== false; // Default true

    let children: TextRun[];

    if (parseMarkdown && !options.bold) {
        // Parse markdown formatting
        children = parseMarkdownToTextRuns(text, options.fontSize || FONT_SIZE_NORMAL);
    } else {
        // Use plain text with options
        const cleanedText = cleanMarkdownSymbols(text);
        children = [
            new TextRun({
                text: cleanedText,
                font: FONT_FAMILY,
                size: options.fontSize || FONT_SIZE_NORMAL,
                bold: options.bold,
                italics: options.italic,
                underline: options.underline ? {} : undefined,
                color: options.color,
            }),
        ];
    }

    return new Paragraph({
        alignment: options.alignment || AlignmentType.JUSTIFIED,
        spacing: options.spacing || { after: 120, line: 276 },
        indent: options.indent,
        children: children,
    });
}

export function createParagraph(text: string, options: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    alignment?: typeof AlignmentType[keyof typeof AlignmentType];
    spacing?: { before?: number; after?: number; line?: number };
    indent?: { left?: number; right?: number; firstLine?: number };
    fontSize?: number;
    color?: string;
} = {}): Paragraph {
    // Clean markdown symbols from text
    const cleanedText = cleanMarkdownSymbols(text);

    return new Paragraph({
        alignment: options.alignment || AlignmentType.JUSTIFIED,
        spacing: options.spacing || { after: 120, line: 276 },
        indent: options.indent,
        children: [
            new TextRun({
                text: cleanedText,
                font: FONT_FAMILY,
                size: options.fontSize || FONT_SIZE_NORMAL,
                bold: options.bold,
                italics: options.italic,
                underline: options.underline ? {} : undefined,
                color: options.color,
            }),
        ],
    });
}

// Parse markdown table to DOCX Table
export function parseMarkdownTable(lines: string[]): Table | null {
    if (lines.length < 2) return null;

    const rows: string[][] = [];
    for (const line of lines) {
        if (line.includes('---')) continue; // Skip separator line
        const cells = line.split('|').map(c => c.trim()).filter(c => c);
        if (cells.length > 0) {
            rows.push(cells);
        }
    }

    if (rows.length === 0) return null;

    const tableRows = rows.map((row, rowIndex) => {
        const isHeader = rowIndex === 0;
        return new TableRow({
            tableHeader: isHeader,
            children: row.map(cellText => new TableCell({
                shading: isHeader ? { fill: '2E7D32', type: 'clear', color: 'auto' } : undefined,
                margins: {
                    top: convertInchesToTwip(0.05),
                    bottom: convertInchesToTwip(0.05),
                    left: convertInchesToTwip(0.1),
                    right: convertInchesToTwip(0.1),
                },
                children: [
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                            new TextRun({
                                text: cleanMarkdownSymbols(cellText),
                                font: FONT_FAMILY,
                                size: FONT_SIZE_SMALL,
                                bold: isHeader,
                                color: isHeader ? 'FFFFFF' : '000000',
                            }),
                        ],
                    }),
                ],
            })),
        });
    });

    return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tableRows,
    });
}

// Create Kegiatan Table from structured data (7 columns including Sumber Dana)
export function createKegiatanTable(kegiatan: any[]): Table {
    const headerRow = new TableRow({
        tableHeader: true,
        children: ['No', 'Nama Kegiatan', 'Waktu', 'Penanggung Jawab', 'Anggaran', 'Indikator', 'Sumber Dana'].map(text =>
            new TableCell({
                shading: { fill: '1565C0', type: 'clear', color: 'auto' },
                margins: {
                    top: convertInchesToTwip(0.08),
                    bottom: convertInchesToTwip(0.08),
                    left: convertInchesToTwip(0.08),
                    right: convertInchesToTwip(0.08),
                },
                children: [
                    new Paragraph({
                        alignment: AlignmentType.CENTER,
                        children: [
                            new TextRun({
                                text: text,
                                font: FONT_FAMILY,
                                size: 20,
                                bold: true,
                                color: 'FFFFFF',
                            }),
                        ],
                    }),
                ],
            })
        ),
    });

    const dataRows = kegiatan.map((k, i) =>
        new TableRow({
            children: [
                createTableCell(String(i + 1), AlignmentType.CENTER),
                createTableCell(sanitizeText(k.nama_kegiatan || '-'), AlignmentType.LEFT),
                createTableCell(sanitizeText(k.waktu_pelaksanaan || '-'), AlignmentType.CENTER),
                createTableCell(sanitizeText(k.penanggung_jawab || '-'), AlignmentType.LEFT),
                createTableCell(sanitizeText(k.anggaran || '-'), AlignmentType.RIGHT),
                createTableCell(sanitizeText(k.indikator || '-'), AlignmentType.LEFT),
                createTableCell(sanitizeText(k.sumber_dana || '-'), AlignmentType.CENTER),
            ],
        })
    );

    return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [headerRow, ...dataRows],
    });
}

export function createTableCell(text: string, alignment: typeof AlignmentType[keyof typeof AlignmentType]): TableCell {
    return new TableCell({
        margins: {
            top: convertInchesToTwip(0.05),
            bottom: convertInchesToTwip(0.05),
            left: convertInchesToTwip(0.1),
            right: convertInchesToTwip(0.1),
        },
        children: [
            new Paragraph({
                alignment: alignment,
                children: [
                    new TextRun({
                        text: text,
                        font: FONT_FAMILY,
                        size: FONT_SIZE_SMALL,
                    }),
                ],
            }),
        ],
    });
}

// Create Lembar Pengesahan
export function createLembarPengesahan(
    settings: KKGSettings,
    createdAt: string,
    options: { includeLeadingPageBreak?: boolean } = {}
): (Paragraph | Table)[] {
    const parsedDate = createdAt ? new Date(createdAt) : new Date();
    const safeDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const dateStr = safeDate.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    const namaKkg = (settings.nama_kkg || settings.nama_organisasi || 'KELOMPOK KERJA GURU (KKG)').toUpperCase();
    const kec = (settings.kecamatan || '').trim().toUpperCase();
    const rawKab = (settings.kabupaten || '').trim();
    const kabText = rawKab
        ? (/^(kota|kabupaten|kab\.)\s+/i.test(rawKab) ? rawKab.toUpperCase() : `KABUPATEN ${rawKab.toUpperCase()}`)
        : '';
    const kecTitle = (settings.kecamatan || '').trim();
    const wilayahLine = [kec ? `KECAMATAN ${kec}` : '', kabText].filter(Boolean).join(' ');
    const nipKetua = (settings as any).nip_ketua ? `NIP. ${(settings as any).nip_ketua}` : 'NIP. ......................';
    const namaPengawas = (settings as any).pengawas_nama ? String((settings as any).pengawas_nama).trim() : '';
    const nipPengawas = (settings as any).pengawas_nip ? `NIP. ${String((settings as any).pengawas_nip).trim()}` : 'NIP. ......................';

    return [
        ...(options.includeLeadingPageBreak !== false ? [new Paragraph({ children: [new PageBreak()] })] : []),
        new Paragraph({ spacing: { before: 240 } }),
        createParagraph('LEMBAR PENGESAHAN', {
            bold: true,
            alignment: AlignmentType.CENTER,
            fontSize: FONT_SIZE_TITLE,
            spacing: { after: 360 }
        }),
        createParagraph('PROGRAM KERJA TAHUNAN', {
            bold: true,
            alignment: AlignmentType.CENTER,
            fontSize: FONT_SIZE_HEADER,
            spacing: { after: 100 }
        }),
        createParagraph(namaKkg, {
            bold: true,
            alignment: AlignmentType.CENTER,
            fontSize: FONT_SIZE_HEADER,
            spacing: { after: 100 }
        }),
        ...(wilayahLine ? [createParagraph(wilayahLine, {
            bold: true,
            alignment: AlignmentType.CENTER,
            fontSize: FONT_SIZE_HEADER,
            spacing: { after: 360 }
        })] : []),
        new Paragraph({ spacing: { after: 200 } }),
        createParagraph(`Disahkan di ${kecTitle || rawKab || 'Tempat'}, pada tanggal ${dateStr}`, {
            alignment: AlignmentType.CENTER,
            spacing: { after: 480 }
        }),
        // Signature Table
        new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
                top: { style: BorderStyle.NONE },
                bottom: { style: BorderStyle.NONE },
                left: { style: BorderStyle.NONE },
                right: { style: BorderStyle.NONE },
                insideHorizontal: { style: BorderStyle.NONE },
                insideVertical: { style: BorderStyle.NONE },
            },
            rows: [
                new TableRow({
                    children: [
                        createSignatureCell(`Mengetahui,\nKoordinator Wilayah / Kepala UPT\n${kecTitle ? `Kec. ${kecTitle}` : ''}`.trim()),
                        createSignatureCell(`Pembina,\n${settings.pengawas_instansi || 'Pengawas Pembina'}`),
                        createSignatureCell(`Ketua ${settings.nama_kkg || 'KKG'}`),
                    ],
                }),
                new TableRow({
                    children: [
                        createSignatureCell('\n\n\n\n'),
                        createSignatureCell('\n\n\n\n'),
                        createSignatureCell('\n\n\n\n'),
                    ],
                }),
                new TableRow({
                    children: [
                        createSignatureCell('_____________________\nNIP. ......................', true),
                        createSignatureCell(namaPengawas ? `${namaPengawas}\n${nipPengawas}` : '_____________________\nNIP. ......................', true),
                        createSignatureCell(settings.nama_ketua ? `${settings.nama_ketua}\n${nipKetua}` : '_____________________\nNIP. ......................', true),
                    ],
                }),
            ],
        }),
    ];
}

export function createSignatureCell(text: string, underline: boolean = false): TableCell {
    const lines = text.split('\n');
    return new TableCell({
        borders: {
            top: { style: BorderStyle.NONE },
            bottom: { style: BorderStyle.NONE },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE },
        },
        children: lines.map((line, idx) => {
            const isNameLine = underline && idx === 0 && !line.includes('NIP') && !line.includes('_');
            return new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: [
                    new TextRun({
                        text: line,
                        font: FONT_FAMILY,
                        size: FONT_SIZE_NORMAL,
                        bold: isNameLine,
                        underline: isNameLine ? {} : undefined,
                    }),
                ],
            });
        }),
    });
}

// Placeholder for createLampiranStruktur removed (duplicate)

// Normalize markdown heading/emphasis wrappers (#, *, _) before detecting Proker headings
export function normalizeProkerHeadingLine(line: string): string {
    let s = String(line || '').trim();
    s = s.replace(/^#{1,6}\s+/, '').trim();
    let prev = '';
    while (s !== prev) {
        prev = s;
        s = s
            .replace(/^\*\*([\s\S]+)\*\*$/, '$1')
            .replace(/^__([\s\S]+)__$/, '$1')
            .replace(/^\*([^*\s][\s\S]*?)\*$/, '$1')
            .replace(/^_([^_\s][\s\S]*?)_$/, '$1')
            .trim();
    }
    return s
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}

export function isTocSummaryBabLine(normalizedLine: string): boolean {
    const s = String(normalizedLine || '').trim();
    if (!s) return false;
    // Dotted TOC entry (e.g. "BAB I PENDAHULUAN .... 1")
    if (/\.{3,}/.test(s)) return true;
    // Parenthesized sub-bab summary from buildProkerPrompt:
    // "BAB I PENDAHULUAN (A. Latar Belakang, B. Dasar Hukum, ...)"
    if (/\(\s*[A-Z]\.\s+/i.test(s)) return true;
    // Trailing page number after tab or multiple spaces
    if (/(?:\t|\s{2,})(?:\d+|[ivx]+)\s*$/i.test(s)) return true;
    return false;
}

function isHorizontalRuleLine(line: string): boolean {
    return /^[-_=*]{3,}$/.test(String(line || '').trim());
}

export function hasBodyContentAfterBab(lines: string[], babIndex: number): boolean {
    let sawNonRuleLine = false;
    for (let j = babIndex + 1; j < lines.length; j++) {
        const raw = lines[j].trim();
        if (!raw || isHorizontalRuleLine(raw)) continue;

        if ((raw.startsWith('|') && raw.endsWith('|')) || raw === '[TABEL_KEGIATAN]' || raw === '[LAMPIRAN_STRUKTUR]') {
            return true;
        }

        const norm = normalizeProkerHeadingLine(raw);
        if (!norm) continue;

        // Reached the next BAB or back-matter section before seeing any body content -> TOC entry
        if (/^BAB\s+[IVX\d]+\b/i.test(norm)) return false;
        if (/^(?:DAFTAR PUSTAKA|LAMPIRAN)$/i.test(norm)) return false;
        if (/^(?:LEMBAR PENGESAHAN|KATA PENGANTAR|DAFTAR ISI)$/i.test(norm)) return false;

        // Dotted TOC line inside a TOC block
        if (isTocSummaryBabLine(norm) || /\.{3,}\s*(?:\d+|[ivx]+)\s*$/i.test(norm)) continue;

        // Optional all-caps BAB subtitle line right after "BAB I" (e.g. "PENDAHULUAN")
        if (!sawNonRuleLine && norm === norm.toUpperCase() && /[A-Z]/.test(norm) && norm.length < 60 && !/[.,;:]/.test(norm) && !/^[A-Z]\.\s+/.test(norm)) {
            sawNonRuleLine = true;
            continue;
        }

        sawNonRuleLine = true;

        // Sub-bab heading (A. Latar Belakang) can appear in both detailed TOC and real chapter; keep scanning for actual content
        if (/^[A-Z]\.\s+/.test(norm)) continue;

        // Short outline item without sentence punctuation could still be an outline entry
        if (/^(?:\d+\.|[a-z]\.|[-•])\s+/.test(norm) && norm.length < 45 && !/[.?!]$/.test(norm)) {
            continue;
        }

        // Found actual prose paragraph or substantial numbered content
        return true;
    }
    return false;
}

export function findRealMainBodyStartIndex(lines: string[]): number {
    const tocIdx = lines.findIndex((line) => /^DAFTAR ISI$/i.test(normalizeProkerHeadingLine(line)));
    const startSearch = tocIdx >= 0 ? tocIdx + 1 : 0;

    const candidates: Array<{ idx: number; norm: string; isBabOne: boolean }> = [];
    let daftarPustakaInTocIdx = -1;

    for (let idx = startSearch; idx < lines.length; idx++) {
        const norm = normalizeProkerHeadingLine(lines[idx]);
        if (!norm) continue;
        if (tocIdx >= 0 && daftarPustakaInTocIdx === -1 && /^DAFTAR PUSTAKA$/i.test(norm) && !hasBodyContentAfterBab(lines, idx)) {
            daftarPustakaInTocIdx = idx;
            continue;
        }
        if (/^BAB\s+[IVX\d]+\b/i.test(norm) && !isTocSummaryBabLine(norm)) {
            candidates.push({
                idx,
                norm,
                isBabOne: /^BAB\s+(?:I|1)\b(?![IVX\d])/i.test(norm),
            });
        }
    }

    if (candidates.length === 0) return -1;

    // Priority 1: candidate BAB that actually contains body content (preferring BAB I)
    const withBody = candidates.filter((c) => hasBodyContentAfterBab(lines, c.idx));
    if (withBody.length > 0) {
        const babOneWithBody = withBody.find((c) => c.isBabOne);
        return (babOneWithBody || withBody[0]).idx;
    }

    // Priority 2 (when inside a document with DAFTAR ISI): only accept a BAB that clearly appears
    // after the TOC block (after TOC's DAFTAR PUSTAKA, or a repeated BAB I occurrence)
    if (tocIdx >= 0) {
        if (daftarPustakaInTocIdx >= 0) {
            const afterToc = candidates.find((c) => c.idx > daftarPustakaInTocIdx);
            if (afterToc) return afterToc.idx;
        }
        const babOnes = candidates.filter((c) => c.isBabOne);
        if (babOnes.length >= 2) {
            return babOnes[babOnes.length - 1].idx;
        }
        return -1;
    }

    // No DAFTAR ISI present: take the first BAB candidate (preferring BAB I)
    const firstBabOne = candidates.find((c) => c.isBabOne);
    return (firstBabOne || candidates[0]).idx;
}

export function parseContentToParagraphs(
    content: string,
    kegiatan: Kegiatan[] = [],
    settings?: KKGSettings,
    options: { suppressFirstPageBreak?: boolean } = {}
): (Paragraph | Table)[] {
    const elements: (Paragraph | Table)[] = [];
    const lines = content.split(/\r?\n/);
    const realMainBodyStartIdx = findRealMainBodyStartIndex(lines);

    let i = 0;
    let tableLines: string[] = [];
    let inTable = false;
    let agendaBuffer: { key: string; value: string }[] = [];
    let skipStaticToc = false;
    let skipDuplicatePengesahan = false;
    let skipNextMarkdownTable = false;
    let suppressedFirstBreak = false;

    // Skip any cover page content that AI might have written at the BEGINNING
    // (Cover page is generated separately by the system)
    // Only skip the first few lines that match cover page patterns
    let skippedCoverLines = 0;
    const maxCoverLinesToSkip = 15; // Maximum lines to check for cover content

    while (i < lines.length && skippedCoverLines < maxCoverLinesToSkip) {
        const trimmed = normalizeProkerHeadingLine(lines[i]).toUpperCase();

        // Skip empty lines at the very beginning
        if (trimmed === '' && skippedCoverLines === 0) {
            i++;
            continue;
        }

        // Check if this line looks like cover page content
        const isCoverContent = (
            trimmed === 'PROGRAM KERJA' ||
            trimmed === 'PROGRAM KERJA TAHUNAN' ||
            trimmed.startsWith('KELOMPOK KERJA GURU') ||
            trimmed.startsWith('KKG') ||
            trimmed.startsWith('GUGUS') ||
            trimmed.startsWith('KECAMATAN') ||
            trimmed.startsWith('KABUPATEN') ||
            trimmed.match(/^TAHUN\s+(AJARAN|PELAJARAN)/i) !== null ||
            trimmed.match(/^\d{4}\/\d{4}$/) !== null ||
            trimmed === 'DINAS PENDIDIKAN'
        );

        if (isCoverContent) {
            skippedCoverLines++;
            i++;
            continue;
        }

        // Found actual content (like KATA PENGANTAR), stop skipping
        break;
    }

    while (i < lines.length) {
        const line = lines[i];
        const trimmedLine = line.trim();
        const normalizedHeading = normalizeProkerHeadingLine(trimmedLine);

        // Detect table start (only outside skipped static TOC / duplicate pengesahan blocks)
        if (!skipStaticToc && !skipDuplicatePengesahan && trimmedLine.startsWith('|') && trimmedLine.endsWith('|')) {
            inTable = true;
            tableLines.push(trimmedLine);
            i++;
            continue;
        }

        // End of table
        if (inTable && !trimmedLine.startsWith('|')) {
            if (skipNextMarkdownTable) {
                skipNextMarkdownTable = false;
            } else {
                const table = parseMarkdownTable(tableLines);
                if (table) {
                    elements.push(table);
                }
            }
            tableLines = [];
            inTable = false;
        }

        // Skip static TOC block generated by AI after DAFTAR ISI until the real BAB I heading
        if (skipStaticToc) {
            if (realMainBodyStartIdx >= 0 && i >= realMainBodyStartIdx) {
                skipStaticToc = false;
            } else {
                i++;
                continue;
            }
        }

        // Skip duplicate trailing LEMBAR PENGESAHAN block from legacy Proker drafts (official one is Section 2)
        if (skipDuplicatePengesahan) {
            if (
                normalizedHeading.match(/^(BAB\s+[IVX\d]+|KATA PENGANTAR|DAFTAR ISI|DAFTAR PUSTAKA|LAMPIRAN)$/i) &&
                !isTocSummaryBabLine(normalizedHeading)
            ) {
                skipDuplicatePengesahan = false;
            } else {
                i++;
                continue;
            }
        }

        if (!trimmedLine) {
            elements.push(new Paragraph({ spacing: { after: 0 } }));
            i++;
            continue;
        }
        // Check for special markers
        if (trimmedLine === '[TABEL_KEGIATAN]' && kegiatan && kegiatan.length > 0) {
            // Flush agenda buffer if needed
            if (agendaBuffer.length > 0) {
                elements.push(createAgendaTable(agendaBuffer));
                agendaBuffer = [];
            }
            elements.push(createKegiatanTable(kegiatan));
            // Skip any duplicate Markdown table immediately following [TABEL_KEGIATAN]
            skipNextMarkdownTable = true;
            i++;
            continue;
        }

        // Non-empty non-table line cancels pending duplicate-table skip
        if (skipNextMarkdownTable && !trimmedLine.startsWith('|')) {
            skipNextMarkdownTable = false;
        }

        // Agenda Detection Logic
        const cleanedLine = cleanMarkdownSymbols(trimmedLine);
        const agendaMatch = cleanedLine.match(/^(Hari\/Tanggal|Waktu|Tempat|Acara|Agenda)\s*[:]\s*(.*)$/i);

        if (agendaMatch) {
            let key = agendaMatch![1];
            const value = agendaMatch[2];

            // Normalize Key Case
            key = key.charAt(0).toUpperCase() + key.slice(1).toLowerCase();
            if (key.toLowerCase() === 'hari/tanggal') key = 'Hari/Tanggal'; // Special Case

            agendaBuffer.push({ key, value });
            i++;
            continue;
        } else if (agendaBuffer.length > 0) {
            // End of agenda block, flush it
            elements.push(createAgendaTable(agendaBuffer));
            agendaBuffer = [];
        }

        if (trimmedLine === '[LAMPIRAN_STRUKTUR]') {
            elements.push(...createLampiranStruktur(settings || {}));
            i++;
            continue;
        }

        if (trimmedLine === '[TABEL_RAB]') {
            // Skip RAB marker, AI should generate actual table
            i++;
            continue;
        }

        // Section markers (---, ***, ___)
        if (isHorizontalRuleLine(trimmedLine)) {
            i++;
            continue;
        }

        // IMPORTANT: Detect legacy Table of Contents entries with dots (outside DAFTAR ISI block)
        const tocMatch = normalizedHeading.match(/^(.+?)\s*\.{3,}\s*(\d+|[ivxIVX]+)$/);
        if (tocMatch) {
            i++;
            continue;
        }

        // BAB headers - add page break before each BAB (Heading 1 for Word automatic TOC)
        if (normalizedHeading.match(/^BAB\s+[IVX\d]+\b/i) && !isTocSummaryBabLine(normalizedHeading)) {
            if (options.suppressFirstPageBreak && !suppressedFirstBreak && elements.length === 0) {
                suppressedFirstBreak = true;
            } else {
                elements.push(new Paragraph({ children: [new PageBreak()] }));
            }
            const babFirstLine = cleanMarkdownSymbols(normalizedHeading);

            // Check if next line is the BAB subtitle (like PENDAHULUAN) — ignore --- horizontal rules
            let babSecondLine = '';
            if (i + 1 < lines.length) {
                const nextRaw = lines[i + 1].trim();
                const nextNorm = normalizeProkerHeadingLine(nextRaw);
                if (
                    nextNorm &&
                    !isHorizontalRuleLine(nextRaw) &&
                    /[A-Z]/.test(nextNorm) &&
                    !nextNorm.match(/^[A-Z]\.\s+/) &&
                    !nextNorm.match(/^BAB\s+/i) &&
                    !nextNorm.match(/^\d+\./) &&
                    nextNorm === nextNorm.toUpperCase() &&
                    nextNorm.length < 50
                ) {
                    babSecondLine = cleanMarkdownSymbols(nextNorm);
                    i += 2;
                } else {
                    i++;
                }
            } else {
                i++;
            }

            elements.push(new Paragraph({
                heading: HeadingLevel.HEADING_1,
                alignment: AlignmentType.CENTER,
                keepNext: true,
                spacing: { before: 240, after: 280 },
                children: [
                    new TextRun({
                        text: babFirstLine,
                        font: FONT_FAMILY,
                        size: FONT_SIZE_HEADER,
                        bold: true,
                    }),
                    ...(babSecondLine ? [new TextRun({
                        text: babSecondLine,
                        break: 1,
                        font: FONT_FAMILY,
                        size: FONT_SIZE_HEADER,
                        bold: true,
                    })] : []),
                ],
            }));
            continue;
        }

        // Duplicate LEMBAR PENGESAHAN in AI body -> skip (Section 2 already renders official Lembar Pengesahan)
        if (normalizedHeading.match(/^LEMBAR PENGESAHAN$/i)) {
            skipDuplicatePengesahan = true;
            i++;
            continue;
        }

        // DAFTAR ISI -> kerangka bersih tanpa pop-up updateFields Word dan tanpa angka halaman fiktif
        if (normalizedHeading.match(/^DAFTAR ISI$/i)) {
            elements.push(new Paragraph({ children: [new PageBreak()] }));
            elements.push(new Paragraph({
                heading: HeadingLevel.HEADING_1,
                alignment: AlignmentType.CENTER,
                keepNext: true,
                spacing: { before: 120, after: 240 },
                children: [
                    new TextRun({
                        text: 'DAFTAR ISI',
                        font: FONT_FAMILY,
                        size: FONT_SIZE_HEADER,
                        bold: true,
                    }),
                ],
            }));
            const prokerTocEntries = [
                { text: 'LEMBAR PENGESAHAN', page: 'i', bold: false },
                { text: 'KATA PENGANTAR', page: 'ii', bold: false },
                { text: 'DAFTAR ISI', page: 'iii', bold: false },
                { text: 'BAB I PENDAHULUAN', page: '1', bold: true },
                { text: 'BAB II PROFIL ORGANISASI KKG', page: '', bold: true },
                { text: 'BAB III ANALISIS KONDISI DAN SWOT', page: '', bold: true },
                { text: 'BAB IV PROGRAM KEGIATAN', page: '', bold: true },
                { text: 'BAB V ANGGARAN', page: '', bold: true },
                { text: 'BAB VI PENUTUP', page: '', bold: true },
                { text: 'DAFTAR PUSTAKA', page: '', bold: true },
            ];
            prokerTocEntries.forEach(entry => {
                elements.push(new Paragraph({
                    alignment: AlignmentType.LEFT,
                    spacing: { before: entry.bold ? 60 : 30, after: 40 },
                    tabStops: [{ type: TabStopType.RIGHT, position: 7930, leader: LeaderType.DOT }],
                    children: [
                        new TextRun({ text: entry.text, font: FONT_FAMILY, size: FONT_SIZE_NORMAL, bold: entry.bold }),
                        new TextRun({ text: `\t${entry.page}`, font: FONT_FAMILY, size: FONT_SIZE_NORMAL, bold: entry.bold }),
                    ],
                }));
            });
            elements.push(new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 180, after: 120 },
                children: [
                    new TextRun({
                        text: 'Catatan: Seluruh judul bab dan subbab telah memakai gaya Heading 1 & Heading 2 Microsoft Word (siap pakai atau diperbarui lewat References → Table of Contents).',
                        italics: true,
                        font: FONT_FAMILY,
                        size: 18,
                        color: '64748B',
                    }),
                ],
            }));
            skipStaticToc = true;
            i++;
            continue;
        }

        // Sub-section headers (KATA PENGANTAR, DAFTAR PUSTAKA, LAMPIRAN) -> Heading 1
        if (normalizedHeading.match(/^(KATA PENGANTAR|DAFTAR PUSTAKA|LAMPIRAN)$/i)) {
            elements.push(new Paragraph({ children: [new PageBreak()] }));
            elements.push(new Paragraph({
                heading: HeadingLevel.HEADING_1,
                alignment: AlignmentType.CENTER,
                keepNext: true,
                spacing: { before: 120, after: 240 },
                children: [
                    new TextRun({
                        text: cleanMarkdownSymbols(normalizedHeading).toUpperCase(),
                        font: FONT_FAMILY,
                        size: FONT_SIZE_HEADER,
                        bold: true,
                    }),
                ],
            }));
            i++;
            continue;
        }

        // Sub-BAB headers (A. B. C.) -> Heading 2 + keepNext
        if (normalizedHeading.match(/^[A-Z]\.\s+/)) {
            elements.push(new Paragraph({
                heading: HeadingLevel.HEADING_2,
                alignment: AlignmentType.LEFT,
                keepNext: true,
                spacing: { before: 240, after: 120 },
                children: [
                    new TextRun({
                        text: cleanMarkdownSymbols(normalizedHeading),
                        font: FONT_FAMILY,
                        size: FONT_SIZE_NORMAL,
                        bold: true,
                    }),
                ],
            }));
            i++;
            continue;
        }

        // Numbered list
        if (trimmedLine.match(/^\d+\.\s+/)) {
            elements.push(createParagraph(cleanMarkdownSymbols(trimmedLine), {
                alignment: AlignmentType.JUSTIFIED,
                indent: { left: convertInchesToTwip(0.3) },
                spacing: { after: 80 }
            }));
            i++;
            continue;
        }

        // Bullet list
        if (trimmedLine.match(/^[-•]\s+/)) {
            elements.push(createParagraph(cleanMarkdownSymbols(trimmedLine), {
                alignment: AlignmentType.JUSTIFIED,
                indent: { left: convertInchesToTwip(0.5) },
                spacing: { after: 80 }
            }));
            i++;
            continue;
        }

        // Indented sub-items
        if (trimmedLine.match(/^\s+[-•]\s+/) || line.match(/^\s{3,}/)) {
            elements.push(createParagraph(cleanMarkdownSymbols(trimmedLine), {
                alignment: AlignmentType.JUSTIFIED,
                indent: { left: convertInchesToTwip(0.75) },
                spacing: { after: 80 }
            }));
            i++;
            continue;
        }

        // Normal paragraph
        elements.push(createParagraph(cleanMarkdownSymbols(trimmedLine), {
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 60, line: 276 }
        }));
        i++;
    }

    // Handle remaining table lines
    if (tableLines.length > 0 && !skipNextMarkdownTable) {
        const table = parseMarkdownTable(tableLines);
        if (table) {
            elements.push(table);
        }
    }

    // Handle remaining agenda buffer
    if (agendaBuffer.length > 0) {
        elements.push(createAgendaTable(agendaBuffer));
    }

    return elements;
}

// Helper to create Agenda Table (Key : Value aligned)
export function createAgendaTable(agendaItems: { key: string; value: string }[]): Table {
    return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
            top: { style: BorderStyle.NONE, size: 0, color: "auto" },
            bottom: { style: BorderStyle.NONE, size: 0, color: "auto" },
            left: { style: BorderStyle.NONE, size: 0, color: "auto" },
            right: { style: BorderStyle.NONE, size: 0, color: "auto" },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "auto" },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: "auto" },
        },
        rows: agendaItems.map((item, index) => {
            const isLast = index === agendaItems.length - 1;
            // Add extra spacing after the last item to separate from "Kehadiran..."
            const spacing = isLast ? { after: 240, line: 276 } : { after: 60, line: 276 };

            return new TableRow({
                children: [
                    new TableCell({
                        width: { size: 25, type: WidthType.PERCENTAGE },
                        borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                        children: [createParagraph(item.key, { spacing: spacing })],
                    }),
                    new TableCell({
                        width: { size: 2, type: WidthType.PERCENTAGE },
                        borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                        children: [createParagraph(":", { spacing: spacing, alignment: AlignmentType.CENTER })],
                    }),
                    new TableCell({
                        width: { size: 73, type: WidthType.PERCENTAGE },
                        borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
                        children: [createParagraph(item.value, { spacing: spacing })],
                    }),
                ],
            });
        }),
    });
}

// Helper to create Organizational Structure Attachment
export function createLampiranStruktur(settings: KKGSettings): (Paragraph | Table)[] {
    const elements: (Paragraph | Table)[] = [];

    // Page Break & Header
    elements.push(new Paragraph({
        children: [new PageBreak()],
    }));
    elements.push(createParagraph('LAMPIRAN', {
        bold: true,
        alignment: AlignmentType.CENTER,
        fontSize: FONT_SIZE_HEADER,
        spacing: { after: 120 }
    }));
    elements.push(createParagraph(`STRUKTUR ORGANISASI ${(settings.nama_kkg || settings.nama_organisasi || 'KELOMPOK KERJA GURU').toUpperCase()}`, {
        bold: true,
        alignment: AlignmentType.CENTER,
        fontSize: FONT_SIZE_TITLE,
        spacing: { after: 360 }
    }));

    // TABLE 1: PENGURUS INTI
    elements.push(createParagraph('A. PENGURUS INTI', {
        bold: true,
        alignment: AlignmentType.LEFT,
        fontSize: FONT_SIZE_NORMAL,
        spacing: { after: 120 }
    }));

    const intiData = [
        ['Ketua KKG', settings.nama_ketua || '_______________________'],
        ['Sekretaris', settings.nama_sekretaris || '_______________________'],
        ['Bendahara', settings.nama_bendahara || '_______________________'],
        ['Sarana Prasarana', settings.nama_sarpras || '_______________________'],
        ['Humas', settings.nama_humas || '_______________________'],
    ];

    const intiRows = intiData.map(row =>
        new TableRow({
            children: [
                new TableCell({
                    children: [new Paragraph({ text: row[0], spacing: { after: 60 } })],
                    width: { size: 40, type: WidthType.PERCENTAGE },
                }),
                new TableCell({
                    children: [new Paragraph({
                        children: [new TextRun({ text: row[1], bold: true, font: FONT_FAMILY, size: FONT_SIZE_NORMAL })],
                        spacing: { after: 60 }
                    })],
                    width: { size: 60, type: WidthType.PERCENTAGE },
                }),
            ],
        })
    );

    elements.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: intiRows,
        borders: {
            top: { style: BorderStyle.NONE },
            bottom: { style: BorderStyle.NONE },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE },
            insideHorizontal: { style: BorderStyle.NONE },
            insideVertical: { style: BorderStyle.NONE },
        }
    }));

    elements.push(new Paragraph({ spacing: { after: 360 } }));

    // TABLE 2: GURU PENDAMPING
    elements.push(createParagraph('B. GURU PENDAMPING KELAS', {
        bold: true,
        alignment: AlignmentType.LEFT,
        fontSize: FONT_SIZE_NORMAL,
        spacing: { after: 120 }
    }));

    const pendampingData = [
        ['1', 'Kelas 1', settings.guru_kelas_1 || 'Guru Pendamping Kelas 1', settings.sekolah_kelas_1 || '-'],
        ['2', 'Kelas 2', settings.guru_kelas_2 || 'Guru Pendamping Kelas 2', settings.sekolah_kelas_2 || '-'],
        ['3', 'Kelas 3', settings.guru_kelas_3 || 'Guru Pendamping Kelas 3', settings.sekolah_kelas_3 || '-'],
        ['4', 'Kelas 4', settings.guru_kelas_4 || 'Guru Pendamping Kelas 4', settings.sekolah_kelas_4 || '-'],
        ['5', 'Kelas 5', settings.guru_kelas_5 || 'Guru Pendamping Kelas 5', settings.sekolah_kelas_5 || '-'],
        ['6', 'Kelas 6', settings.guru_kelas_6 || 'Guru Pendamping Kelas 6', settings.sekolah_kelas_6 || '-'],
        ['7', 'PAI (KKGA)', settings.guru_pai || 'Guru Pendamping PAI', settings.sekolah_pai || '-'],
        ['8', 'PJOK (KKGO)', settings.guru_pjok || 'Guru Pendamping PJOK', settings.sekolah_pjok || '-'],
    ];

    const pendampingRows = [
        new TableRow({
            tableHeader: true,
            children: [
                { text: 'No', width: 5 },
                { text: 'Kelas/Jabatan', width: 20 },
                { text: 'Nama', width: 35 },
                { text: 'Sekolah', width: 40 }
            ].map(col =>
                new TableCell({
                    width: { size: col.width, type: WidthType.PERCENTAGE },
                    children: [new Paragraph({
                        children: [new TextRun({ text: col.text, bold: true, font: FONT_FAMILY, size: FONT_SIZE_NORMAL })],
                        alignment: AlignmentType.CENTER
                    })],
                    verticalAlign: VerticalAlign.CENTER,
                    shading: { fill: "E0E0E0" }
                })
            )
        }),
        ...pendampingData.map(row =>
            new TableRow({
                children: [
                    new TableCell({ width: { size: 5, type: WidthType.PERCENTAGE }, children: [new Paragraph({ text: row[0], alignment: AlignmentType.CENTER })] }),
                    new TableCell({ width: { size: 20, type: WidthType.PERCENTAGE }, children: [new Paragraph({ text: row[1] })] }),
                    new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: row[2], bold: true })] })] }),
                    new TableCell({ width: { size: 40, type: WidthType.PERCENTAGE }, children: [new Paragraph({ text: row[3] })] }),
                ],
            })
        )
    ];

    elements.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: pendampingRows,
    }));

    return elements;
}

// Duplicate interfaces removed


import { LOGO_KKG_BASE64, LOGO_PEMDA_BASE64 } from '../logos';

// Helper function to decode Base64 string to Uint8Array (Node.js & Browser compatible)
export function base64toBuffer(base64: string): Uint8Array {
    if (typeof atob === 'undefined') {
        return new Uint8Array(Buffer.from(base64, 'base64'));
    }
    const binary_string = atob(base64);
    const len = binary_string.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binary_string.charCodeAt(i);
    }
    return bytes;
}

export async function getHeaderWithLogo(settings: KKGSettings): Promise<Header> {
    // 1. Prepare Logo Buffers
    let pemdaBuffer: Uint8Array | null = null;
    let kkgBuffer: Uint8Array | null = null;

    try {
        if (settings.legacy_logo_assets !== false && LOGO_PEMDA_BASE64) {
            pemdaBuffer = base64toBuffer(LOGO_PEMDA_BASE64);
        }
        if (settings.logo_image instanceof Uint8Array) {
            kkgBuffer = settings.logo_image;
        } else if (settings.legacy_logo_assets !== false && LOGO_KKG_BASE64) {
            kkgBuffer = base64toBuffer(LOGO_KKG_BASE64);
        }
    } catch (e) {
        console.error('Failed to process logos:', e);
    }

    // 2. Prepare Header Text
    const kab = (settings.kabupaten || '').toUpperCase();
    const kec = (settings.kecamatan || '').toUpperCase();
    const namaKkg = (settings.nama_kkg || settings.nama_organisasi || 'KELOMPOK KERJA GURU (KKG)').toUpperCase();

    const titleText = [
        { text: `PEMERINTAH KABUPATEN ${kab}`, size: 24, bold: true }, // 12pt
        { text: 'DINAS PENDIDIKAN', size: 28, bold: true }, // 14pt (Main Title)
        { text: namaKkg, size: 24, bold: true }, // 12pt
        { text: `KECAMATAN ${kec}`, size: 24, bold: true }, // 12pt
        { text: settings.alamat_sekretariat || `Kecamatan ${kec}, Kabupaten ${kab}`, size: 22, bold: false, italic: true }, // 11pt
    ];

    const imageSize = { width: 70, height: 80 };

    return new Header({
        children: [
            new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                    top: { style: BorderStyle.NONE, size: 0, color: "auto" },
                    bottom: { style: BorderStyle.THICK, size: 24, color: "000000" },
                    left: { style: BorderStyle.NONE, size: 0, color: "auto" },
                    right: { style: BorderStyle.NONE, size: 0, color: "auto" },
                    insideVertical: { style: BorderStyle.NONE, size: 0, color: "auto" },
                },
                rows: [
                    new TableRow({
                        children: [
                            // LEFT COLUMN: Logo Pemda
                            new TableCell({
                                width: { size: 15, type: WidthType.PERCENTAGE },
                                verticalAlign: VerticalAlign.CENTER,
                                children: [
                                    new Paragraph({
                                        alignment: AlignmentType.CENTER,
                                        children: pemdaBuffer ? [
                                            new ImageRun({
                                                data: pemdaBuffer,
                                                transformation: imageSize,
                                                type: 'png',
                                            })
                                        ] : [],
                                    }),
                                ],
                                borders: { top: { style: BorderStyle.NONE, size: 0, color: "auto" }, bottom: { style: BorderStyle.NONE, size: 0, color: "auto" }, left: { style: BorderStyle.NONE, size: 0, color: "auto" }, right: { style: BorderStyle.NONE, size: 0, color: "auto" } },
                            }),
                            // CENTER COLUMN: Teks
                            new TableCell({
                                width: { size: 70, type: WidthType.PERCENTAGE },
                                verticalAlign: VerticalAlign.CENTER,
                                children: titleText.map(t => new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    spacing: { after: 0, before: 0 },
                                    children: [
                                        new TextRun({
                                            text: t.text,
                                            font: FONT_FAMILY,
                                            size: t.size,
                                            bold: t.bold,
                                            italics: t.italic,
                                        }),
                                    ],
                                })),
                                borders: { top: { style: BorderStyle.NONE, size: 0, color: "auto" }, bottom: { style: BorderStyle.NONE, size: 0, color: "auto" }, left: { style: BorderStyle.NONE, size: 0, color: "auto" }, right: { style: BorderStyle.NONE, size: 0, color: "auto" } },
                            }),
                            // RIGHT COLUMN: Logo KKG
                            new TableCell({
                                width: { size: 15, type: WidthType.PERCENTAGE },
                                verticalAlign: VerticalAlign.CENTER,
                                children: [
                                    new Paragraph({
                                        alignment: AlignmentType.CENTER,
                                        children: kkgBuffer ? [
                                            new ImageRun({
                                                data: kkgBuffer,
                                                transformation: imageSize,
                                                type: settings.logo_image_type || 'png',
                                            })
                                        ] : [],
                                    }),
                                ],
                                borders: { top: { style: BorderStyle.NONE, size: 0, color: "auto" }, bottom: { style: BorderStyle.NONE, size: 0, color: "auto" }, left: { style: BorderStyle.NONE, size: 0, color: "auto" }, right: { style: BorderStyle.NONE, size: 0, color: "auto" } },
                            }),
                        ],
                    }),
                ],
            }),
            new Paragraph({ spacing: { after: 240 } }), // Spacing after header
        ],
    });
}

// Helper function to create the metadata table (Nomor, Lampiran, Perihal) using 3 columns
export function createMetadataTable(data: SuratData): Table {
    const commonBorders = { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } };
    const cleanJenis = sanitizeText(data.jenis_kegiatan || 'Kegiatan KKG').trim();
    const isSuratTugas = /tugas|spt|penugasan/i.test(cleanJenis) || /\/ST\//i.test(data.nomor_surat || '');
    const perihalText = isSuratTugas
        ? (/^surat\s+tugas/i.test(cleanJenis) ? cleanJenis : `Surat Tugas ${cleanJenis}`)
        : (/^undangan\b/i.test(cleanJenis) ? cleanJenis : `Undangan ${cleanJenis}`);
    const lampiranText = sanitizeText(data.lampiran || '-').trim() || '-';

    return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
            top: { style: BorderStyle.NONE, size: 0, color: "auto" },
            bottom: { style: BorderStyle.NONE, size: 0, color: "auto" },
            left: { style: BorderStyle.NONE, size: 0, color: "auto" },
            right: { style: BorderStyle.NONE, size: 0, color: "auto" },
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "auto" },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: "auto" },
        },
        rows: [
            // Row 1: Nomor
            new TableRow({
                children: [
                    new TableCell({ width: { size: 15, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph('Nomor', { spacing: { after: 0 } })] }),
                    new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph(':', { spacing: { after: 0 }, alignment: AlignmentType.CENTER })] }),
                    new TableCell({ width: { size: 83, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph(data.nomor_surat, { spacing: { after: 0 } })] }),
                ]
            }),
            // Row 2: Lampiran
            new TableRow({
                children: [
                    new TableCell({ width: { size: 15, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph('Lampiran', { spacing: { after: 0 } })] }),
                    new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph(':', { spacing: { after: 0 }, alignment: AlignmentType.CENTER })] }),
                    new TableCell({ width: { size: 83, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph(lampiranText, { spacing: { after: 0 } })] }),
                ]
            }),
            // Row 3: Perihal
            new TableRow({
                children: [
                    new TableCell({ width: { size: 15, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph('Perihal', { spacing: { after: 240 } })] }),
                    new TableCell({ width: { size: 2, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph(':', { spacing: { after: 240 }, alignment: AlignmentType.CENTER })] }),
                    new TableCell({ width: { size: 83, type: WidthType.PERCENTAGE }, borders: commonBorders, children: [createParagraph(perihalText, { bold: true, spacing: { after: 240 } })] }),
                ]
            }),
        ],
    });
}

// Helper function to create the signature block
export function createSignatureBlock(data: SuratData, settings: KKGSettings): (Paragraph | Table)[] {
    const dateStr = `${settings.kecamatan || settings.kabupaten || ''}, ${new Date(data.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`;

    return [
        new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
                top: { style: BorderStyle.NONE, size: 0, color: "auto" },
                bottom: { style: BorderStyle.NONE, size: 0, color: "auto" },
                left: { style: BorderStyle.NONE, size: 0, color: "auto" },
                right: { style: BorderStyle.NONE, size: 0, color: "auto" },
                insideVertical: { style: BorderStyle.NONE, size: 0, color: "auto" },
                insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "auto" },
            },
            rows: [
                new TableRow({
                    children: [
                        new TableCell({
                            width: { size: 60, type: WidthType.PERCENTAGE },
                            children: []
                        }),
                        new TableCell({
                            width: { size: 40, type: WidthType.PERCENTAGE },
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [
                                        new TextRun({ text: dateStr, font: FONT_FAMILY, size: FONT_SIZE_NORMAL }),
                                    ],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [
                                        new TextRun({ text: `Ketua ${settings.nama_kkg || 'KKG'}`, font: FONT_FAMILY, size: FONT_SIZE_NORMAL }),
                                    ],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    spacing: { before: 720 }, // Reduced space
                                    children: [
                                        new TextRun({
                                            text: settings.nama_ketua || data.penanggung_jawab || 'Ketua KKG',
                                            font: FONT_FAMILY,
                                            size: FONT_SIZE_NORMAL,
                                            bold: true,
                                            underline: {},
                                        }),
                                    ],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [
                                        new TextRun({
                                            text: settings.nip_ketua ? `NIP. ${settings.nip_ketua}` : 'NIP. ................................',
                                            font: FONT_FAMILY,
                                            size: FONT_SIZE_SMALL
                                        }),
                                    ],
                                }),
                            ],
                        }),
                    ],
                }),
            ],
        }),
        // Add Tembusan Section
        new Paragraph({ spacing: { before: 240 } }),
        new Paragraph({
            children: [new TextRun({ text: 'Tembusan:', font: FONT_FAMILY, size: FONT_SIZE_SMALL, underline: {} })],
        }),
        new Paragraph({
            children: [new TextRun({ text: `1. Pengawas Pembina ${settings.nama_kkg || 'Gugus'}`, font: FONT_FAMILY, size: FONT_SIZE_SMALL })],
        }),
        new Paragraph({
            children: [new TextRun({ text: '2. Arsip', font: FONT_FAMILY, size: FONT_SIZE_SMALL })],
        }),
    ];
}

// ============================================
// Surat Generator
// ============================================


export function base64ToBytes(base64: string): Uint8Array {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
}

interface KopSuratCacheEntry {
    arrBuf: ArrayBuffer;
    contentType: string;
    expiresAt: number;
}
const kopSuratCache = new Map<string, KopSuratCacheEntry>();

/**
 * Helper untuk menyisipkan Kop Surat pada berkas DOCX dengan proporsi aman dan tidak terpotong
 * @param kopSuratUrl URL gambar kop surat
 * @param isLandscape Apakah halaman berorientasi mendatar (Landscape)
 */
export async function generateKopSuratDocx(kopSuratUrl?: string | null, isLandscape: boolean = false): Promise<(Paragraph | Table)[]> {
    const content: (Paragraph | Table)[] = [];
    if (!kopSuratUrl) return content;

    try {
        let arrBuf: ArrayBuffer | null = null;
        let contentType = '';
        const now = Date.now();

        const cached = kopSuratCache.get(kopSuratUrl);
        if (cached && cached.expiresAt > now) {
            arrBuf = cached.arrBuf;
            contentType = cached.contentType;
        } else {
            if (kopSuratUrl.startsWith('data:')) {
                const commaIdx = kopSuratUrl.indexOf(',');
                if (commaIdx !== -1) {
                    const header = kopSuratUrl.slice(0, commaIdx);
                    const base64Str = kopSuratUrl.slice(commaIdx + 1);
                    if (/^data:image\/(png|jpeg|jpg);base64$/i.test(header.trim())) {
                        const bytes = base64ToBytes(base64Str);
                        const magic = detectRasterImageMagic(bytes);
                        if (bytes.byteLength <= 2 * 1024 * 1024 && (magic === 'png' || magic === 'jpg')) {
                            contentType = magic === 'jpg' ? 'image/jpeg' : 'image/png';
                            arrBuf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
                        }
                    }
                }
            } else {
                const fetched = await fetchSafeRasterImage(kopSuratUrl, { maxBytes: 2 * 1024 * 1024, timeoutMs: 3500, allowedTypes: ['png', 'jpg'] });
                if (fetched) {
                    contentType = fetched.contentType;
                    arrBuf = fetched.bytes.buffer.slice(fetched.bytes.byteOffset, fetched.bytes.byteOffset + fetched.bytes.byteLength) as ArrayBuffer;
                }
            }

            if (arrBuf && arrBuf.byteLength > 100) {
                if (kopSuratCache.size > 20) kopSuratCache.clear();
                kopSuratCache.set(kopSuratUrl, {
                    arrBuf,
                    contentType,
                    expiresAt: now + 5 * 60 * 1000
                });
            }
        }

        if (arrBuf && arrBuf.byteLength > 100) {
            const isJpg = contentType.includes('jpeg') || contentType.includes('jpg') || kopSuratUrl.includes('jpg');
            const uint8 = new Uint8Array(arrBuf);

            // Deteksi rasio aspek asli gambar secara dinamis
            let imgWidth = 927;
            let imgHeight = 224;

            if (uint8[0] === 0x89 && uint8[1] === 0x50 && uint8[2] === 0x4E && uint8[3] === 0x47 && uint8.length >= 24) {
                const view = new DataView(uint8.buffer, uint8.byteOffset, uint8.byteLength);
                const w = view.getUint32(16, false);
                const h = view.getUint32(20, false);
                if (w > 0 && h > 0) { imgWidth = w; imgHeight = h; }
            } else if (uint8[0] === 0xFF && uint8[1] === 0xD8) {
                let offset = 2;
                const view = new DataView(uint8.buffer, uint8.byteOffset, uint8.byteLength);
                while (offset < uint8.length - 8) {
                    if (uint8[offset] !== 0xFF) break;
                    const marker = uint8[offset + 1];
                    if (marker === 0xC0 || marker === 0xC2) {
                        const h = view.getUint16(offset + 5, false);
                        const w = view.getUint16(offset + 7, false);
                        if (w > 0 && h > 0) { imgWidth = w; imgHeight = h; }
                        break;
                    } else if (marker === 0xD9 || marker === 0xDA) {
                        break;
                    } else {
                        const len = view.getUint16(offset + 2, false);
                        offset += 2 + len;
                    }
                }
            }

            const aspectRatio = imgWidth / imgHeight;

            // Target lebar aman agar logo kiri dan kanan kop surat tidak terpotong margin printer/Word:
            // Portrait printable area: ~660px - 697px -> gunakan 620px
            // Landscape printable area: ~990px - 1026px -> gunakan 720px
            const targetWidth = isLandscape ? 720 : 620;
            const targetHeight = Math.round(targetWidth / (aspectRatio > 0 ? aspectRatio : 4.14));

            content.push(new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: [
                    new ImageRun({
                        data: arrBuf,
                        transformation: { width: targetWidth, height: targetHeight },
                        type: isJpg ? 'jpg' : 'png',
                    })
                ]
            }));

            content.push(new Paragraph({
                spacing: { after: 120 },
                border: {
                    bottom: { style: BorderStyle.DOUBLE, size: 6, color: '000000', space: 2 }
                }
            }));
        }
    } catch (e) {
        console.warn('Could not load KOP image in DOCX:', e);
    }

    return content;
}

/**
 * Helper untuk menentukan titimangsa berdasarkan tahun pembelajaran, semester, dan profil wilayah
 * Prota & Sem 1: [Kabupaten], 13 Juli [startYear]
 * Sem 2: [Kabupaten], 11 Januari [endYear]
 */
export function getKaldikTitimangsa(
    tahunStr?: string,
    semester: number = 1,
    locationOrOpts?: string | { kabupaten?: string; regionProfile?: string }
): string {
    const now = new Date();
    const defaultStart = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
    let startYear = String(defaultStart);
    let endYear = String(defaultStart + 1);
    if (tahunStr) {
        const match = String(tahunStr).match(/(\d{4})\s*[\/-]\s*(\d{4})/);
        if (match) {
            startYear = match[1];
            endYear = match[2];
        } else {
            const singleMatch = String(tahunStr).match(/(\d{4})/);
            if (singleMatch) {
                startYear = singleMatch[1];
                endYear = String(parseInt(startYear, 10) + 1);
            }
        }
    }

    let city = '';
    if (typeof locationOrOpts === 'string') {
        city = locationOrOpts.trim();
    } else if (locationOrOpts && typeof locationOrOpts === 'object') {
        const explicitKab = String(locationOrOpts.kabupaten || '').trim();
        if (explicitKab) {
            city = explicitKab.replace(/^(?:Kabupaten|Kota)\s+/i, '').trim();
        } else if (locationOrOpts.regionProfile !== 'custom') {
            city = 'Purwakarta';
        }
    } else {
        city = 'Purwakarta';
    }

    const isSem2 = semester === 2 || String(semester).includes('2');
    const datePart = isSem2 ? `11 Januari ${endYear}` : `13 Juli ${startYear}`;
    return city ? `${city}, ${datePart}` : datePart;
}

/**
 * Helper untuk membuat Tabel Tanda Tangan resmi (Kepala Sekolah & Guru)
 * dengan teks yang rapi dan terpusat (center alignment) di masing-masing kolom
 */
export function createSignatureTable({
    kepalaSekolah,
    nipKepalaSekolah,
    guru,
    nipGuru,
    titimangsa = 'Purwakarta, 13 Juli 2026',
    jabatanGuru = 'Guru Mata Pelajaran'
}: {
    kepalaSekolah?: string;
    nipKepalaSekolah?: string;
    guru?: string;
    nipGuru?: string;
    titimangsa?: string;
    jabatanGuru?: string;
}): Table {
    return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
            top: { style: BorderStyle.NONE },
            bottom: { style: BorderStyle.NONE },
            left: { style: BorderStyle.NONE },
            right: { style: BorderStyle.NONE },
            insideHorizontal: { style: BorderStyle.NONE },
            insideVertical: { style: BorderStyle.NONE },
        },
        rows: [
            new TableRow({
                children: [
                    new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: {
                            top: { style: BorderStyle.NONE },
                            bottom: { style: BorderStyle.NONE },
                            left: { style: BorderStyle.NONE },
                            right: { style: BorderStyle.NONE },
                        },
                        children: [
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                spacing: { before: 140, after: 40 },
                                children: [new TextRun({ text: 'Mengetahui,', size: 20, font: 'Times New Roman' })]
                            }),
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                spacing: { after: 650 },
                                children: [new TextRun({ text: 'Kepala Sekolah', bold: true, size: 20, font: 'Times New Roman' })]
                            }),
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                children: [new TextRun({ text: kepalaSekolah || '..........................................', bold: true, underline: {}, size: 20, font: 'Times New Roman' })]
                            }),
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                spacing: { after: 60 },
                                children: [new TextRun({ text: `NIP. ${nipKepalaSekolah || '................................'}`, size: 19, font: 'Times New Roman' })]
                            }),
                        ]
                    }),
                    new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: {
                            top: { style: BorderStyle.NONE },
                            bottom: { style: BorderStyle.NONE },
                            left: { style: BorderStyle.NONE },
                            right: { style: BorderStyle.NONE },
                        },
                        children: [
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                spacing: { before: 140, after: 40 },
                                children: [new TextRun({ text: titimangsa, size: 20, font: 'Times New Roman' })]
                            }),
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                spacing: { after: 650 },
                                children: [new TextRun({ text: jabatanGuru, bold: true, size: 20, font: 'Times New Roman' })]
                            }),
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                children: [new TextRun({ text: guru || '..........................................', bold: true, underline: {}, size: 20, font: 'Times New Roman' })]
                            }),
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                spacing: { after: 60 },
                                children: [new TextRun({ text: `NIP. ${nipGuru || '................................'}`, size: 19, font: 'Times New Roman' })]
                            }),
                        ]
                    }),
                ]
            })
        ]
    });
}



