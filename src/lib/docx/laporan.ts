/**
 * DOCX Document Generator for Laporan Kegiatan (LPJ)
 * Uses docx library to generate official A4 Word documents with Cover, Kop Surat,
 * 2-column LPJ Signature Block, and embedded Documentation Photo Attachments.
 */

import {
    Document,
    Paragraph,
    TextRun,
    AlignmentType,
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
    VerticalAlign,
    ImageRun,
} from 'docx';

import {
    LaporanData,
    LaporanPhotoItem,
    KKGSettings,
    FONT_FAMILY,
    FONT_SIZE_NORMAL,
    FONT_SIZE_SMALL,
    FONT_SIZE_HEADER,
} from './types';
import {
    sanitizeText,
    createParagraph,
    parseContentToParagraphs,
    getHeaderWithLogo,
    base64ToBytes,
} from './helpers';
import { fetchSafeRasterImage, detectRasterImageMagic } from '../url-safety';

const A4_PAGE_SIZE = { width: 11906, height: 16838 };
const LPJ_MARGIN = {
    top: convertInchesToTwip(1),
    right: convertInchesToTwip(1),
    bottom: convertInchesToTwip(1),
    left: convertInchesToTwip(1.25),
};

const NO_CELL_BORDERS = {
    top: { style: BorderStyle.NONE, size: 0, color: 'auto' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'auto' },
    left: { style: BorderStyle.NONE, size: 0, color: 'auto' },
    right: { style: BorderStyle.NONE, size: 0, color: 'auto' },
};

const PHOTO_CELL_BORDERS = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
};

export interface ResolvedLaporanPhoto {
    url: string;
    caption: string;
    bytes?: Uint8Array;
    imageType?: 'png' | 'jpg';
    width: number;
    height: number;
}

function formatRegionLine(kabupaten?: string): string {
    const clean = String(kabupaten || '').trim();
    if (!clean) return '';
    if (/^(kota|kabupaten|kab\.)\s+/i.test(clean)) return clean.toUpperCase();
    return `KABUPATEN ${clean.toUpperCase()}`;
}

function detectImageDimensions(bytes: Uint8Array): { width: number; height: number } {
    let w = 480;
    let h = 320;
    if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const pw = view.getUint32(16, false);
        const ph = view.getUint32(20, false);
        if (pw > 0 && ph > 0) { w = pw; h = ph; }
    } else if (bytes.length >= 10 && bytes[0] === 0xFF && bytes[1] === 0xD8) {
        let offset = 2;
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        while (offset < bytes.length - 8) {
            if (bytes[offset] !== 0xFF) break;
            const marker = bytes[offset + 1];
            if (marker === 0xC0 || marker === 0xC2) {
                const jh = view.getUint16(offset + 5, false);
                const jw = view.getUint16(offset + 7, false);
                if (jw > 0 && jh > 0) { w = jw; h = jh; }
                break;
            } else if (marker === 0xD9 || marker === 0xDA) {
                break;
            } else {
                const len = view.getUint16(offset + 2, false);
                if (len < 2) break;
                offset += 2 + len;
            }
        }
    }
    const maxW = 260;
    const maxH = 195;
    const scale = Math.min(maxW / w, maxH / h, 1);
    return {
        width: Math.max(80, Math.round(w * scale)),
        height: Math.max(60, Math.round(h * scale)),
    };
}

function normalizePhotoList(raw: LaporanData['lampiran_foto']): LaporanPhotoItem[] {
    if (!Array.isArray(raw)) return [];
    const items: LaporanPhotoItem[] = [];
    for (let i = 0; i < raw.length; i++) {
        const entry = raw[i];
        if (typeof entry === 'string' && entry.trim()) {
            items.push({ url: entry.trim(), caption: `Dokumentasi Kegiatan ${i + 1}` });
        } else if (entry && typeof entry === 'object' && typeof entry.url === 'string' && entry.url.trim()) {
            items.push({
                url: entry.url.trim(),
                caption: String(entry.caption || '').trim() || `Dokumentasi Kegiatan ${i + 1}`,
            });
        }
    }
    return items;
}

async function resolveLaporanPhotos(
    rawPhotos: LaporanData['lampiran_foto'],
    storage?: R2Bucket
): Promise<ResolvedLaporanPhoto[]> {
    const items = normalizePhotoList(rawPhotos).slice(0, 12);
    const resolved: ResolvedLaporanPhoto[] = [];

    for (const item of items) {
        let bytes: Uint8Array | undefined;
        let imageType: 'png' | 'jpg' | undefined;

        try {
            if (item.url.startsWith('/api/files/') && storage) {
                const key = decodeURIComponent(item.url.replace(/^\/api\/files\//, '').split('?')[0]).replace(/^\/+/, '');
                if (key && !key.includes('..') && !key.startsWith('private/')) {
                    const obj = await storage.get(key);
                    if (obj) {
                        const ab = await obj.arrayBuffer();
                        if (ab.byteLength > 0 && ab.byteLength <= 5 * 1024 * 1024) {
                            const buf = new Uint8Array(ab);
                            const magic = detectRasterImageMagic(buf);
                            if (magic === 'png' || magic === 'jpg') {
                                bytes = buf;
                                imageType = magic;
                            }
                        }
                    }
                }
            } else if (item.url.startsWith('data:image/')) {
                const commaIdx = item.url.indexOf(',');
                if (commaIdx !== -1) {
                    const header = item.url.slice(0, commaIdx);
                    const b64 = item.url.slice(commaIdx + 1);
                    if (/^data:image\/(png|jpeg|jpg);base64$/i.test(header.trim())) {
                        const buf = base64ToBytes(b64);
                        const magic = detectRasterImageMagic(buf);
                        if (buf.byteLength > 0 && buf.byteLength <= 5 * 1024 * 1024 && (magic === 'png' || magic === 'jpg')) {
                            bytes = buf;
                            imageType = magic;
                        }
                    }
                }
            } else if (/^https?:\/\//i.test(item.url)) {
                const fetched = await fetchSafeRasterImage(item.url, {
                    maxBytes: 5 * 1024 * 1024,
                    timeoutMs: 4000,
                    allowedTypes: ['png', 'jpg'],
                });
                if (fetched && (fetched.imageType === 'png' || fetched.imageType === 'jpg')) {
                    bytes = fetched.bytes;
                    imageType = fetched.imageType;
                }
            }
        } catch (err) {
            console.warn('Could not load LPJ photo for DOCX:', item.url, err);
        }

        const dims = bytes ? detectImageDimensions(bytes) : { width: 240, height: 160 };
        resolved.push({
            url: item.url,
            caption: sanitizeText(item.caption || 'Dokumentasi Kegiatan'),
            bytes,
            imageType,
            width: dims.width,
            height: dims.height,
        });
    }

    return resolved;
}

function createLpjSignatureBlock(data: LaporanData, settings: KKGSettings): (Paragraph | Table)[] {
    const parsedDate = data.created_at ? new Date(data.created_at) : new Date();
    const safeDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const formattedDate = safeDate.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
    const tempat = String(settings.kecamatan || settings.kabupaten || '').trim();
    const tanggalText = data.periode && /\d{4}/.test(data.periode) ? sanitizeText(data.periode) : formattedDate;
    const titimangsa = tempat ? `${tempat}, ${tanggalText}` : tanggalText;
    const namaSekretaris = sanitizeText(settings.nama_sekretaris || data.narasumber || 'Sekretaris / Pelaksana Kegiatan');
    const nipSekretaris = sanitizeText(settings.nip_sekretaris || '');
    const namaKetua = sanitizeText(settings.nama_ketua || 'Ketua KKG');
    const nipKetua = sanitizeText(settings.nip_ketua || '');
    const namaKkg = sanitizeText(settings.nama_kkg || settings.nama_organisasi || 'KKG');

    return [
        new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 360, after: 200 },
            children: [
                new TextRun({ text: titimangsa, font: FONT_FAMILY, size: FONT_SIZE_NORMAL }),
            ],
        }),
        new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
                ...NO_CELL_BORDERS,
                insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'auto' },
                insideVertical: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            },
            rows: [
                new TableRow({
                    children: [
                        new TableCell({
                            width: { size: 50, type: WidthType.PERCENTAGE },
                            borders: NO_CELL_BORDERS,
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [new TextRun({ text: 'Pelaksana Kegiatan / Sekretaris,', font: FONT_FAMILY, size: FONT_SIZE_NORMAL })],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    spacing: { after: 720 },
                                    children: [new TextRun({ text: namaKkg, font: FONT_FAMILY, size: FONT_SIZE_SMALL })],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [new TextRun({ text: namaSekretaris, font: FONT_FAMILY, size: FONT_SIZE_NORMAL, bold: true, underline: {} })],
                                }),
                                ...(nipSekretaris ? [
                                    new Paragraph({
                                        alignment: AlignmentType.CENTER,
                                        children: [new TextRun({ text: `NIP. ${nipSekretaris}`, font: FONT_FAMILY, size: FONT_SIZE_SMALL })],
                                    }),
                                ] : []),
                            ],
                        }),
                        new TableCell({
                            width: { size: 50, type: WidthType.PERCENTAGE },
                            borders: NO_CELL_BORDERS,
                            children: [
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [new TextRun({ text: 'Mengetahui,', font: FONT_FAMILY, size: FONT_SIZE_NORMAL })],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    spacing: { after: 720 },
                                    children: [new TextRun({ text: `Ketua ${namaKkg}`, font: FONT_FAMILY, size: FONT_SIZE_NORMAL, bold: true })],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [new TextRun({ text: namaKetua, font: FONT_FAMILY, size: FONT_SIZE_NORMAL, bold: true, underline: {} })],
                                }),
                                new Paragraph({
                                    alignment: AlignmentType.CENTER,
                                    children: [new TextRun({ text: `NIP. ${nipKetua || '..............................'}`, font: FONT_FAMILY, size: FONT_SIZE_SMALL })],
                                }),
                            ],
                        }),
                    ],
                }),
            ],
        }),
    ];
}

function createPhotoAttachmentElements(photos: ResolvedLaporanPhoto[]): (Paragraph | Table)[] {
    if (photos.length === 0) return [];

    const elements: (Paragraph | Table)[] = [
        new Paragraph({ children: [new PageBreak()] }),
        createParagraph('LAMPIRAN', {
            bold: true,
            alignment: AlignmentType.CENTER,
            fontSize: FONT_SIZE_HEADER,
            spacing: { before: 120, after: 80 },
        }),
        createParagraph('DOKUMENTASI KEGIATAN', {
            bold: true,
            alignment: AlignmentType.CENTER,
            fontSize: FONT_SIZE_NORMAL,
            spacing: { after: 280 },
        }),
    ];

    const rows: TableRow[] = [];
    for (let i = 0; i < photos.length; i += 2) {
        const pair = [photos[i], photos[i + 1]];
        rows.push(new TableRow({
            children: pair.map(photo => {
                if (!photo) {
                    return new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: NO_CELL_BORDERS,
                        children: [new Paragraph({})],
                    });
                }
                const cellChildren: Paragraph[] = [];
                if (photo.bytes && photo.imageType) {
                    cellChildren.push(new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 80, after: 80 },
                        children: [
                            new ImageRun({
                                data: photo.bytes,
                                transformation: { width: photo.width, height: photo.height },
                                type: photo.imageType,
                            }),
                        ],
                    }));
                } else {
                    cellChildren.push(new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 240, after: 240 },
                        children: [
                            new TextRun({
                                text: '[Foto dokumentasi tidak dapat dimuat ke DOCX]',
                                font: FONT_FAMILY,
                                size: 18,
                                italics: true,
                                color: '64748B',
                            }),
                        ],
                    }));
                }
                cellChildren.push(new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 80 },
                    children: [
                        new TextRun({
                            text: photo.caption,
                            font: FONT_FAMILY,
                            size: 20,
                            italics: true,
                        }),
                    ],
                }));
                return new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    verticalAlign: VerticalAlign.CENTER,
                    borders: PHOTO_CELL_BORDERS,
                    margins: { top: 100, bottom: 100, left: 100, right: 100 },
                    children: cellChildren,
                });
            }),
        }));
    }

    elements.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
            ...NO_CELL_BORDERS,
            insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'auto' },
            insideVertical: { style: BorderStyle.NONE, size: 0, color: 'auto' },
        },
        rows,
    }));

    return elements;
}

export function generateLaporanDocx(
    data: LaporanData,
    settings: KKGSettings,
    resolvedPhotos: ResolvedLaporanPhoto[] = [],
    kopHeader?: Header
): Document {
    const createSection = (title: string, content: string) => {
        return [
            createParagraph(title, {
                bold: true,
                alignment: AlignmentType.LEFT,
                spacing: { before: 240, after: 120 },
            }),
            ...parseContentToParagraphs(content || '-', [], settings),
        ];
    };

    const createChapterTitle = (title: string, subtitle?: string, withPageBreak = true) => {
        const els: Paragraph[] = [];
        if (withPageBreak) {
            els.push(new Paragraph({ children: [new PageBreak()] }));
        }
        els.push(createParagraph(title, {
            bold: true,
            alignment: AlignmentType.CENTER,
            fontSize: FONT_SIZE_HEADER,
            spacing: { before: 120, after: subtitle ? 80 : 280 },
        }));
        if (subtitle) {
            els.push(createParagraph(subtitle, {
                bold: true,
                alignment: AlignmentType.CENTER,
                fontSize: FONT_SIZE_HEADER,
                spacing: { after: 280 },
            }));
        }
        return els;
    };

    const namaOrgUpper = sanitizeText(settings.nama_kkg || settings.nama_organisasi || 'KELOMPOK KERJA GURU (KKG)').toUpperCase();
    const kecUpper = sanitizeText(settings.kecamatan || '').trim().toUpperCase();
    const regionUpper = formatRegionLine(settings.kabupaten);

    const summaryLines: Array<[string, string]> = [];
    if (data.periode) summaryLines.push(['Tanggal / Periode', sanitizeText(data.periode)]);
    if (data.waktu) summaryLines.push(['Waktu Pelaksanaan', sanitizeText(data.waktu)]);
    if (data.tempat) summaryLines.push(['Tempat Kegiatan', sanitizeText(data.tempat)]);
    if (data.tema) summaryLines.push(['Tema / Fokus', sanitizeText(data.tema)]);
    if (data.narasumber) summaryLines.push(['Narasumber', sanitizeText(data.narasumber)]);

    const summaryTable = summaryLines.length > 0 ? [
        new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: summaryLines.map(([label, val]) => new TableRow({
                children: [
                    new TableCell({
                        width: { size: 30, type: WidthType.PERCENTAGE },
                        shading: { fill: 'F1F5F9', type: 'clear', color: 'auto' },
                        margins: { top: 60, bottom: 60, left: 100, right: 100 },
                        children: [createParagraph(label, { bold: true, fontSize: FONT_SIZE_SMALL, spacing: { after: 0 } })],
                    }),
                    new TableCell({
                        width: { size: 70, type: WidthType.PERCENTAGE },
                        margins: { top: 60, bottom: 60, left: 100, right: 100 },
                        children: [createParagraph(val, { fontSize: FONT_SIZE_SMALL, spacing: { after: 0 } })],
                    }),
                ],
            })),
        }),
        new Paragraph({ spacing: { after: 200 } }),
    ] : [];

    return new Document({
        creator: `Portal Digital ${settings.nama_kkg || 'KKG'}`,
        title: sanitizeText(data.judul_laporan || 'Laporan Kegiatan KKG'),
        styles: {
            default: {
                document: {
                    run: { font: FONT_FAMILY, size: FONT_SIZE_NORMAL },
                    paragraph: { spacing: { line: 276 } }, // 1.15 spacing
                },
            },
        },
        sections: [
            // Section 1: Cover Page (A4, titlePage without header/page number)
            {
                properties: {
                    page: {
                        size: A4_PAGE_SIZE,
                        margin: LPJ_MARGIN,
                    },
                    titlePage: true,
                },
                children: [
                    new Paragraph({ spacing: { before: 1200 } }),
                    createParagraph('LAPORAN PERTANGGUNGJAWABAN KEGIATAN', { alignment: AlignmentType.CENTER, fontSize: 44, bold: true, spacing: { after: 240 } }),
                    createParagraph(sanitizeText(data.judul_laporan || '').toUpperCase(), { alignment: AlignmentType.CENTER, fontSize: 34, bold: true, spacing: { after: 240 } }),
                    createParagraph(`Periode: ${sanitizeText(data.periode || '-')}`, { alignment: AlignmentType.CENTER, fontSize: 26, bold: true, spacing: { after: 720 } }),

                    new Paragraph({ spacing: { before: 960 } }),
                    createParagraph(namaOrgUpper, { alignment: AlignmentType.CENTER, fontSize: 36, bold: true, spacing: { after: 100 } }),
                    ...(kecUpper ? [createParagraph(`KECAMATAN ${kecUpper}`, { alignment: AlignmentType.CENTER, fontSize: 32, bold: true, spacing: { after: 100 } })] : []),
                    ...(regionUpper ? [createParagraph(regionUpper, { alignment: AlignmentType.CENTER, fontSize: 32, bold: true, spacing: { after: 480 } })] : []),
                ],
            },
            // Section 2: Body + 2-Column LPJ Signature + Photo Attachments (A4, Kop Surat Header, numbered from 1)
            {
                properties: {
                    page: {
                        size: A4_PAGE_SIZE,
                        margin: LPJ_MARGIN,
                        pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
                    },
                },
                ...(kopHeader ? { headers: { default: kopHeader } } : {}),
                children: [
                    ...summaryTable,

                    // BAB I (starts directly on page 1 of Section 2)
                    ...createChapterTitle('BAB I', 'PENDAHULUAN', false),
                    ...createSection('A. Latar Belakang', data.pendahuluan_latar_belakang),
                    ...createSection('B. Tujuan', data.pendahuluan_tujuan),
                    ...createSection('C. Manfaat', data.pendahuluan_manfaat),

                    // BAB II
                    ...createChapterTitle('BAB II', 'PELAKSANAAN KEGIATAN'),
                    ...createSection('A. Waktu dan Tempat', data.pelaksanaan_waktu_tempat),
                    ...createSection('B. Materi Kegiatan', data.pelaksanaan_materi),
                    ...createSection('C. Narasumber dan Peserta', data.pelaksanaan_peserta),

                    // BAB III
                    ...createChapterTitle('BAB III', 'HASIL KEGIATAN'),
                    ...createSection('A. Uraian Jalannya Kegiatan', data.hasil_uraian),
                    ...createSection('B. Tindak Lanjut', data.hasil_tindak_lanjut),
                    ...createSection('C. Dampak', data.hasil_dampak),

                    // BAB IV
                    ...createChapterTitle('BAB IV', 'PENUTUP'),
                    ...createSection('A. Simpulan', data.penutup_simpulan),
                    ...createSection('B. Saran', data.penutup_saran),

                    // 2-COLUMN LPJ SIGNATURE BLOCK (Sekretaris/Pelaksana + Ketua KKG, tanpa Tembusan)
                    ...createLpjSignatureBlock(data, settings),

                    // LAMPIRAN FOTO DOKUMENTASI
                    ...createPhotoAttachmentElements(resolvedPhotos),
                ],
                footers: {
                    default: new Footer({
                        children: [
                            new Paragraph({
                                alignment: AlignmentType.CENTER,
                                children: [
                                    new TextRun({ text: `Laporan Kegiatan ${sanitizeText(settings.nama_kkg || 'KKG')} - Halaman `, font: FONT_FAMILY, size: 20 }),
                                    new TextRun({ children: [PageNumber.CURRENT], font: FONT_FAMILY, size: 20 }),
                                ],
                            }),
                        ],
                    }),
                },
            },
        ],
    });
}

export async function generateLaporanBuffer(
    data: LaporanData,
    settings: KKGSettings,
    storage?: R2Bucket
): Promise<Uint8Array> {
    try {
        const [resolvedPhotos, kopHeader] = await Promise.all([
            resolveLaporanPhotos(data.lampiran_foto, storage),
            getHeaderWithLogo(settings),
        ]);
        const doc = generateLaporanDocx(data, settings, resolvedPhotos, kopHeader);
        const base64 = await Packer.toBase64String(doc);
        return base64ToBytes(base64);
    } catch (err: any) {
        console.error('generateLaporanBuffer error:', err);
        throw new Error(`Gagal membuat dokumen laporan: ${err.message}`);
    }
}
