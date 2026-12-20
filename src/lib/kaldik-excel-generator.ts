/**
 * Kaldik Excel Generator (OpenXML SpreadsheetML .xlsx Builder)
 * Menghasilkan file Microsoft Excel (.xlsx) Kalender Pendidikan Satuan Pendidikan (KPSP)
 * beracuan Single-Source-of-Truth dari kaldik-calendar-engine.ts (Permendikdasmen No. 13/2025 & Kaldik Dinas Pendidikan).
 *
 * Terdiri dari 3 Worksheet Resmi:
 * 1. "Tanggal Penting" - Matriks ringkas tanggal-tanggal penting Semester Gasal & Semester Genap
 * 2. "Kalender Pendidikan" - Matriks landscape 12 bulan (4 bulan x 3 baris) dengan KOP surat sekolah & legend warna
 * 3. "Kaldik Portrait" - Format portrait 12 bulan dengan rincian HK (Hari Kalender), HE (Hari Efektif), agenda bulanan, dan jadwal semester
 */

import JSZip from 'jszip';
import {
  generate12MonthGrid,
  calculateKaldikStats,
  mergeKaldikEvents,
  formatKaldikDateRange,
  parseCustomKaldikEvents,
  KaldikEventItem,
  MONTH_CONFIGS,
  isDateInEvent,
} from './kaldik-calendar-engine';
import { formatPemerintahLabel, isPurwakartaRegion } from './region-profile';

export interface KaldikExcelInput {
  metadata?: {
    nama_sekolah?: string;
    npsn?: string;
    tahun_ajaran?: string;
    kepala_sekolah?: string;
    nip_kepala_sekolah?: string;
    penyusun?: string;
    nip_penyusun?: string;
    kabupaten?: string;
    kecamatan?: string;
    kota?: string;
    alamat_sekolah?: string;
    instansi?: string;
    tanggal_pengesahan?: string;
    region_profile?: 'purwakarta' | 'custom' | string;
  };
  spesifik?: {
    sistemHariSekolah?: string;
    agendaKeagamaan?: string;
    agendaPurwakarta?: string;
    kegiatanKustomTambahan?: string;
  };
  customEvents?: KaldikEventItem[];
}

function escapeXml(str: any): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colToLetter(col: number): string {
  let temp = 0;
  let letter = '';
  let c = col;
  while (c > 0) {
    temp = (c - 1) % 26;
    letter = String.fromCharCode(temp + 65) + letter;
    c = Math.floor((c - temp - 1) / 26);
  }
  return letter;
}

function isNationalRedHoliday(ev: KaldikEventItem): boolean {
  const lower = `${ev.judul} ${ev.keterangan || ''} ${ev.badgeLabel || ''}`.toLowerCase();
  if (lower.includes('libur semester') || lower.includes('libur akhir') || lower.includes('libur awal ramadhan')) return false;
  return (
    lower.includes('hari libur nasional') ||
    lower.includes('tahun baru') ||
    lower.includes('hut proklamasi') ||
    lower.includes('natal') ||
    lower.includes('idul adha') ||
    lower.includes('hari buruh') ||
    lower.includes('kenaikan yesus') ||
    lower.includes('waisak') ||
    lower.includes('hari lahir pancasila') ||
    lower.includes('1 muharram') ||
    lower.includes('maulid') ||
    lower.includes('isra')
  );
}

function resolveEventStyleId(ev: KaldikEventItem): number {
  const badge = String(ev.badgeLabel || '').toLowerCase();
  const title = String(ev.judul || '').toLowerCase();
  if (badge === 'mpls' || title.includes('mpls')) return 10;
  if (badge.includes('psaj') || badge.includes('masuk smt') || title.includes('psaj')) return 15;
  if (badge.includes('rapor') || title.includes('rapor')) return 12;
  if (badge === 'idul fitri' || badge === 'awal ramadhan' || title.includes('idul fitri') || title.includes('awal ramadhan')) return 14;
  if (isNationalRedHoliday(ev)) return 16;
  if (ev.kategori === 'libur') return 13;
  if (ev.kategori === 'asesmen') return 11;
  if (badge === 'hjp' || title.includes('hari jadi')) return 17;
  return 18;
}

function findPrimaryEventForDate(dateStr: string, events: KaldikEventItem[]): KaldikEventItem | null {
  const matches = events.filter((ev) => isDateInEvent(dateStr, ev));
  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];
  // Prioritize red national holidays, then single-day events, then custom events, then assessment/school
  const sorted = [...matches].sort((a, b) => {
    const score = (ev: KaldikEventItem) => {
      if (isNationalRedHoliday(ev)) return 100;
      if (ev.badgeLabel === 'Kustom') return 90;
      const isSingleDay = !ev.tanggalSelesai || ev.tanggalSelesai === ev.tanggalMulai;
      if (isSingleDay) return 80;
      if (ev.kategori === 'asesmen') return 60;
      if (ev.kategori === 'libur') return 40;
      return 20;
    };
    return score(b) - score(a);
  });
  return sorted[0];
}

function isNonEffectiveEvent(ev: KaldikEventItem | null): boolean {
  if (!ev) return false;
  const styleId = resolveEventStyleId(ev);
  return ev.kategori === 'libur' || styleId === 13 || styleId === 14 || styleId === 16;
}

function countEffectiveSchoolDays(
  year: number,
  month: number,
  isFiveDaySchool: boolean,
  events: KaldikEventItem[]
): number {
  const daysInMonth = new Date(year, month, 0).getDate();
  let effective = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month - 1, d).getDay();
    if (dow === 0) continue; // Minggu
    if (isFiveDaySchool && dow === 6) continue; // Sabtu pada sistem 5 hari kerja
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const ev = findPrimaryEventForDate(dateStr, events);
    if (isNonEffectiveEvent(ev)) continue;
    effective++;
  }
  return effective;
}

function formatMonthDayRangeForMonth(ev: KaldikEventItem, year: number, month: number): string {
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const monthEnd = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  const start = ev.tanggalMulai < monthStart ? monthStart : ev.tanggalMulai;
  const rawEnd = ev.tanggalSelesai || ev.tanggalMulai;
  const end = rawEnd > monthEnd ? monthEnd : rawEnd;
  const d1 = parseInt(start.slice(8, 10), 10);
  const d2 = parseInt(end.slice(8, 10), 10);
  return d1 === d2 ? String(d1) : `${d1} - ${d2}`;
}

function buildKopHeaderLine(kabupaten: string, instansi: string): string {
  const pemda = formatPemerintahLabel(kabupaten);
  const inst = (instansi || 'DINAS PENDIDIKAN').toUpperCase();
  if (pemda) {
    return `${pemda.toUpperCase()} • ${inst}`;
  }
  return inst;
}

/**
 * Membangun buffer file Microsoft Excel (.xlsx) untuk Kalender Pendidikan
 * dengan 3 worksheet dan KOP surat otomatis sesuai akun masing-masing sekolah.
 */
export async function generateKaldikExcelBuffer(input: KaldikExcelInput = {}): Promise<Uint8Array> {
  const meta = input.metadata || {};
  const spesifik = input.spesifik || {};
  const namaSekolah = meta.nama_sekolah || 'SD NEGERI';
  const npsn = meta.npsn || '';
  const tahunAjaran = meta.tahun_ajaran || '2026/2027';
  const kepalaSekolah = meta.kepala_sekolah || '';
  const nipKepalaSekolah = meta.nip_kepala_sekolah || '';
  const penyusun = meta.penyusun || 'Tim Pengembang Kurikulum';
  const nipPenyusun = meta.nip_penyusun || '-';
  const kabupaten = String(meta.kabupaten || meta.kota || '').trim();
  const kecamatan = String(meta.kecamatan || '').trim();
  const alamatParts = [
    kecamatan ? `Kecamatan ${kecamatan}` : '',
    kabupaten ? (/^(kabupaten|kota)\b/i.test(kabupaten) ? kabupaten : `Kabupaten ${kabupaten}`) : '',
  ].filter(Boolean);
  const alamat = meta.alamat_sekolah || alamatParts.join(', ') || '-';
  const instansi = meta.instansi || 'DINAS PENDIDIKAN';
  const startYear = tahunAjaran.split('/')[0] || '2026';
  const tanggalPengesahan = meta.tanggal_pengesahan || `13 Juli ${startYear}`;
  const rawSistem = String(spesifik.sistemHariSekolah || '5 Hari Kerja (Senin s.d. Jumat)');
  const isFiveDaySchool = !/6\s*hari/i.test(rawSistem);
  const sistemHariLabel = isFiveDaySchool ? '5 Hari Kerja (Senin s.d. Jumat)' : '6 Hari Kerja (Senin s.d. Sabtu)';
  const agendaKeagamaan = String(spesifik.agendaKeagamaan || '').trim();
  const agendaPurwakarta = String(spesifik.agendaPurwakarta || '').trim();
  const kegiatanKustomTambahan = String(spesifik.kegiatanKustomTambahan || '').trim();

  const regionProfile: 'purwakarta' | 'custom' =
    meta.region_profile === 'custom'
      ? 'custom'
      : meta.region_profile === 'purwakarta'
        ? 'purwakarta'
        : isPurwakartaRegion(kabupaten)
          ? 'purwakarta'
          : 'custom';

  const parsedCustomFromText = parseCustomKaldikEvents(kegiatanKustomTambahan);
  const combinedCustomEvents: KaldikEventItem[] = [
    ...(Array.isArray(input.customEvents) ? input.customEvents : []),
    ...parsedCustomFromText,
  ];
  const mergedEvents = mergeKaldikEvents(combinedCustomEvents, true, regionProfile);
  const grid12 = generate12MonthGrid(mergedEvents, {
    sistemHariSekolah: isFiveDaySchool ? '5-hari' : '6-hari',
  });
  const stats = calculateKaldikStats(grid12, {
    sistemHariSekolah: isFiveDaySchool ? '5-hari' : '6-hari',
    regionProfile,
    kabupatenLabel: kabupaten,
  });

  const zip = new JSZip();

  // 1. [Content_Types].xml
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`
  );

  // 2. _rels/.rels
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  // 3. xl/_rels/workbook.xml.rels
  zip.file(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
</Relationships>`
  );

  // 4. xl/workbook.xml - 3 Lembar Kerja Standar Kaldik SD
  zip.file(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Tanggal Penting" sheetId="1" r:id="rId2"/>
    <sheet name="Kalender Pendidikan" sheetId="2" r:id="rId3"/>
    <sheet name="Kaldik Portrait" sheetId="3" r:id="rId4"/>
  </sheets>
</workbook>`
  );

  // 5. xl/styles.xml
  zip.file('xl/styles.xml', buildKaldikStylesXml());

  // 6. Worksheets
  const ctx: SheetContext = {
    namaSekolah,
    npsn,
    tahunAjaran,
    kepalaSekolah,
    nipKepalaSekolah,
    penyusun,
    nipPenyusun,
    kabupaten,
    kecamatan,
    alamat,
    instansi,
    tanggalPengesahan,
    isFiveDaySchool,
    sistemHariLabel,
    agendaKeagamaan,
    agendaPurwakarta,
    kegiatanKustomTambahan,
    regionProfile,
    events: mergedEvents,
    totalPekanEfektifTahun: stats.totalPekanEfektifTahun,
  };

  zip.file('xl/worksheets/sheet1.xml', buildTanggalPentingSheetXml(ctx));
  zip.file('xl/worksheets/sheet2.xml', buildKalenderLandscapeSheetXml(ctx));
  zip.file('xl/worksheets/sheet3.xml', buildKaldikPortraitSheetXml(ctx));

  const arrayBuffer = await zip.generateAsync({
    type: 'uint8array',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  return arrayBuffer;
}

/**
 * Stylesheet XML builder standar Kaldik SD
 */
function buildKaldikStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="15">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/></font>
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFF00"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="9"/><color rgb="FFFF0000"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FFFF0000"/><name val="Calibri"/></font>
    <font><b/><sz val="8"/><name val="Calibri"/></font>
    <font><sz val="8"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF002060"/><name val="Calibri"/></font>
    <font><b/><sz val="15"/><color rgb="FF002060"/><name val="Calibri"/></font>
    <font><i/><sz val="9"/><color rgb="FF475569"/><name val="Calibri"/></font>
    <font><b/><sz val="9"/><name val="Calibri"/></font>
    <font><sz val="9"/><name val="Calibri"/></font>
  </fonts>

  <fills count="20">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF006600"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF00B0F0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF00CC00"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFF66FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFC000"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF92D050"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFF0000"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF472B6"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFA7F3D0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F5E9"/></patternFill></fill>
  </fills>

  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD9D9D9"/></left>
      <right style="thin"><color rgb="FFD9D9D9"/></right>
      <top style="thin"><color rgb="FFD9D9D9"/></top>
      <bottom style="thin"><color rgb="FFD9D9D9"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFBFBFBF"/></left>
      <right style="thin"><color rgb="FFBFBFBF"/></right>
      <top style="thin"><color rgb="FFBFBFBF"/></top>
      <bottom style="medium"><color rgb="FF006600"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/><top/>
      <bottom style="double"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
  </borders>

  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>

  <cellXfs count="30">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="11" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="12" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="4" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="13" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="10" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="11" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="12" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="9" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="14" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

interface SheetContext {
  namaSekolah: string;
  npsn: string;
  tahunAjaran: string;
  kepalaSekolah: string;
  nipKepalaSekolah: string;
  penyusun: string;
  nipPenyusun: string;
  kabupaten: string;
  kecamatan: string;
  alamat: string;
  instansi: string;
  tanggalPengesahan: string;
  isFiveDaySchool: boolean;
  sistemHariLabel: string;
  agendaKeagamaan: string;
  agendaPurwakarta: string;
  kegiatanKustomTambahan: string;
  regionProfile: 'purwakarta' | 'custom';
  events: KaldikEventItem[];
  totalPekanEfektifTahun: number;
}

function getSemesterEvents(events: KaldikEventItem[], semester: 1 | 2): KaldikEventItem[] {
  return events.filter((ev) => {
    const month = parseInt(ev.tanggalMulai.slice(5, 7), 10);
    return semester === 1 ? month >= 7 : month <= 6;
  });
}

function getRegulasiAcuanLabel(ctx: SheetContext): string {
  if (ctx.regionProfile === 'purwakarta') {
    return 'SE Kadisdik Purwakarta No. 400.3.5/2367-Dikdas/2026';
  }
  const pemda = formatPemerintahLabel(ctx.kabupaten);
  return pemda
    ? `Pedoman Kalender Pendidikan ${ctx.instansi} ${pemda}`
    : `Pedoman Kalender Pendidikan ${ctx.instansi} TA ${ctx.tahunAjaran}`;
}

/**
 * SHEET 1: Tanggal Penting (Single-Source-of-Truth dari kaldik-calendar-engine)
 */
function buildTanggalPentingSheetXml(ctx: SheetContext): string {
  const rows: string[] = [];
  const kopSub = `${ctx.namaSekolah.toUpperCase()} • ${buildKopHeaderLine(ctx.kabupaten, ctx.instansi)}`;

  rows.push(`
    <row r="1" ht="24" customHeight="1">
      <c r="B1" s="3" t="inlineStr"><is><t>Tanggal-tanggal Penting dalam Kalender Pendidikan Satuan Pendidikan ${escapeXml(ctx.tahunAjaran)}</t></is></c>
    </row>
    <row r="2" ht="18" customHeight="1">
      <c r="B2" s="12" t="inlineStr"><is><t>${escapeXml(kopSub)}</t></is></c>
    </row>
    <row r="3" ht="22" customHeight="1">
      <c r="B3" s="3" t="inlineStr"><is><t>Semester Gasal</t></is></c>
    </row>
    <row r="4" ht="22" customHeight="1">
      <c r="B4" s="19" t="inlineStr"><is><t>Tanggal</t></is></c>
      <c r="C4" s="19" t="inlineStr"><is><t>Keterangan</t></is></c>
    </row>
  `);

  const gasalEvents = getSemesterEvents(ctx.events, 1);
  let cur = 5;
  gasalEvents.forEach((ev) => {
    const tgl = formatKaldikDateRange(ev.tanggalMulai, ev.tanggalSelesai);
    rows.push(`
      <row r="${cur}" ht="20" customHeight="1">
        <c r="B${cur}" s="20" t="inlineStr"><is><t>${escapeXml(tgl)}</t></is></c>
        <c r="C${cur}" s="20" t="inlineStr"><is><t>${escapeXml(ev.judul)}</t></is></c>
      </row>
    `);
    cur++;
  });

  cur++;

  rows.push(`
    <row r="${cur}" ht="22" customHeight="1">
      <c r="B${cur}" s="3" t="inlineStr"><is><t>Semester Genap</t></is></c>
    </row>
  `);
  cur++;

  rows.push(`
    <row r="${cur}" ht="22" customHeight="1">
      <c r="B${cur}" s="19" t="inlineStr"><is><t>Tanggal</t></is></c>
      <c r="C${cur}" s="19" t="inlineStr"><is><t>Keterangan</t></is></c>
    </row>
  `);
  cur++;

  const genapEvents = getSemesterEvents(ctx.events, 2);
  genapEvents.forEach((ev) => {
    const tgl = formatKaldikDateRange(ev.tanggalMulai, ev.tanggalSelesai);
    rows.push(`
      <row r="${cur}" ht="20" customHeight="1">
        <c r="B${cur}" s="20" t="inlineStr"><is><t>${escapeXml(tgl)}</t></is></c>
        <c r="C${cur}" s="20" t="inlineStr"><is><t>${escapeXml(ev.judul)}</t></is></c>
      </row>
    `);
    cur++;
  });

  // Ringkasan Penyesuaian Sistem & Agenda Khas Satuan Pendidikan (dari Form)
  cur++;
  rows.push(`
    <row r="${cur}" ht="22" customHeight="1">
      <c r="B${cur}" s="3" t="inlineStr"><is><t>Penyesuaian Sistem &amp; Agenda Satuan Pendidikan</t></is></c>
    </row>
  `);
  cur++;
  rows.push(`
    <row r="${cur}" ht="22" customHeight="1">
      <c r="B${cur}" s="19" t="inlineStr"><is><t>Komponen</t></is></c>
      <c r="C${cur}" s="19" t="inlineStr"><is><t>Ketentuan / Agenda Terpilih</t></is></c>
    </row>
  `);
  cur++;

  const customSummaryRows = [
    { label: 'Sistem Hari Sekolah', val: ctx.sistemHariLabel },
    { label: 'Acuan Regulasi', val: `${getRegulasiAcuanLabel(ctx)} & Permendikdasmen No. 13 Tahun 2025` },
    ...(ctx.agendaKeagamaan ? [{ label: 'Penyesuaian PHBI / Keagamaan', val: ctx.agendaKeagamaan }] : []),
    ...(ctx.agendaPurwakarta ? [{ label: 'Agenda Khas Daerah / Karakter', val: ctx.agendaPurwakarta }] : []),
    ...(ctx.kegiatanKustomTambahan ? [{ label: 'Kegiatan Tambahan Sekolah', val: ctx.kegiatanKustomTambahan }] : []),
  ];

  customSummaryRows.forEach((item) => {
    rows.push(`
      <row r="${cur}" ht="24" customHeight="1">
        <c r="B${cur}" s="20" t="inlineStr"><is><t>${escapeXml(item.label)}</t></is></c>
        <c r="C${cur}" s="20" t="inlineStr"><is><t>${escapeXml(item.val)}</t></is></c>
      </row>
    `);
    cur++;
  });

  const colsXml = `
    <cols>
      <col min="1" max="1" width="3" customWidth="1"/>
      <col min="2" max="2" width="35" customWidth="1"/>
      <col min="3" max="3" width="75" customWidth="1"/>
      <col min="4" max="4" width="10" customWidth="1"/>
    </cols>
  `;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="0" workbookViewId="0" showGridLines="1"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  ${colsXml}
  <sheetData>
    ${rows.join('\n')}
  </sheetData>
</worksheet>`;
}

/**
 * SHEET 2: Kalender Pendidikan (Landscape 4 Bulan x 3 Baris)
 */
function buildKalenderLandscapeSheetXml(ctx: SheetContext): string {
  const rows: string[] = [];
  const merges: string[] = [];
  const kopHeader = buildKopHeaderLine(ctx.kabupaten, ctx.instansi);
  const regulasiAcuan = getRegulasiAcuanLabel(ctx);
  const titimangsaPrefix = ctx.kabupaten ? `${ctx.kabupaten}, ` : '';

  rows.push(`
    <row r="1" ht="18" customHeight="1">
      <c r="C1" s="2" t="inlineStr"><is><t>${escapeXml(kopHeader)}</t></is></c>
      <c r="U1" s="12" t="inlineStr"><is><t>${escapeXml(regulasiAcuan)}</t></is></c>
    </row>
    <row r="2" ht="24" customHeight="1">
      <c r="C2" s="1" t="inlineStr"><is><t>${escapeXml(ctx.namaSekolah.toUpperCase())}</t></is></c>
      <c r="U2" s="12" t="inlineStr"><is><t>Permendikdasmen No. 13 Tahun 2025 (Min. 36 Pekan Efektif KBM)</t></is></c>
    </row>
    <row r="3" ht="16" customHeight="1">
      <c r="C3" s="3" t="inlineStr"><is><t>${escapeXml(ctx.alamat)}${ctx.npsn ? ' • NPSN: ' + escapeXml(ctx.npsn) : ''}</t></is></c>
    </row>
    <row r="4" ht="22" customHeight="1">
      <c r="C4" s="3" t="inlineStr"><is><t>PEDOMAN KALENDER PENDIDIKAN SATUAN PENDIDIKAN TAHUN AJARAN ${escapeXml(ctx.tahunAjaran)}</t></is></c>
    </row>
    <row r="5" ht="10" customHeight="1"/>
  `);

  merges.push('C1:T1', 'U1:AG1', 'C2:T2', 'U2:AG2', 'C3:AG3', 'C4:AG4');

  const monthRows = [
    {
      startRow: 6,
      months: [
        { name: 'JULI 2026', year: 2026, month: 7, startCol: 3 },
        { name: 'AGUSTUS 2026', year: 2026, month: 8, startCol: 11 },
        { name: 'SEPTEMBER 2026', year: 2026, month: 9, startCol: 19 },
        { name: 'OKTOBER 2026', year: 2026, month: 10, startCol: 27 }
      ]
    },
    {
      startRow: 16,
      months: [
        { name: 'NOVEMBER 2026', year: 2026, month: 11, startCol: 3 },
        { name: 'DESEMBER 2026', year: 2026, month: 12, startCol: 11 },
        { name: 'JANUARI 2027', year: 2027, month: 1, startCol: 19 },
        { name: 'FEBRUARI 2027', year: 2027, month: 2, startCol: 27 }
      ]
    },
    {
      startRow: 26,
      months: [
        { name: 'MARET 2027', year: 2027, month: 3, startCol: 3 },
        { name: 'APRIL 2027', year: 2027, month: 4, startCol: 11 },
        { name: 'MEI 2027', year: 2027, month: 5, startCol: 19 },
        { name: 'JUNI 2027', year: 2027, month: 6, startCol: 27 }
      ]
    }
  ];

  monthRows.forEach((mrow) => {
    const sRow = mrow.startRow;

    let rTitle = `<row r="${sRow}" ht="20" customHeight="1">`;
    mrow.months.forEach((m) => {
      const cLetterStart = colToLetter(m.startCol);
      const cLetterEnd = colToLetter(m.startCol + 6);
      rTitle += `<c r="${cLetterStart}${sRow}" s="5" t="inlineStr"><is><t>${m.name}</t></is></c>`;
      for (let c = m.startCol + 1; c <= m.startCol + 6; c++) {
        rTitle += `<c r="${colToLetter(c)}${sRow}" s="5"/>`;
      }
      merges.push(`${cLetterStart}${sRow}:${cLetterEnd}${sRow}`);
    });
    rTitle += `</row>`;
    rows.push(rTitle);

    const dayNames = ['Aha', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    let rDays = `<row r="${sRow + 1}" ht="18" customHeight="1">`;
    mrow.months.forEach((m) => {
      dayNames.forEach((dName, dIdx) => {
        const cLetter = colToLetter(m.startCol + dIdx);
        const style = dIdx === 0 || (ctx.isFiveDaySchool && dIdx === 6) ? 6 : 7;
        rDays += `<c r="${cLetter}${sRow + 1}" s="${style}" t="inlineStr"><is><t>${dName}</t></is></c>`;
      });
    });
    rDays += `</row>`;
    rows.push(rDays);

    for (let w = 0; w < 6; w++) {
      const curR = sRow + 2 + w;
      let rWeek = `<row r="${curR}" ht="18" customHeight="1">`;

      mrow.months.forEach((m) => {
        const daysInMonth = new Date(m.year, m.month, 0).getDate();
        const firstDow = new Date(m.year, m.month - 1, 1).getDay();

        for (let dow = 0; dow < 7; dow++) {
          const colLetter = colToLetter(m.startCol + dow);
          const cellIndex = w * 7 + dow;
          const dayNum = cellIndex - firstDow + 1;

          if (dayNum >= 1 && dayNum <= daysInMonth) {
            const dateStr = `${m.year}-${String(m.month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const ev = findPrimaryEventForDate(dateStr, ctx.events);
            let style = dow === 0 || (ctx.isFiveDaySchool && dow === 6) ? 9 : 8;
            if (ev) {
              style = resolveEventStyleId(ev);
            }
            rWeek += `<c r="${colLetter}${curR}" s="${style}"><v>${dayNum}</v></c>`;
          } else {
            rWeek += `<c r="${colLetter}${curR}" s="8"/>`;
          }
        }
      });

      rWeek += `</row>`;
      rows.push(rWeek);
    }
  });

  rows.push('<row r="35" ht="12" customHeight="1"/>');

  rows.push(`
    <row r="36" ht="20" customHeight="1">
      <c r="C36" s="26" t="inlineStr"><is><t>KETERANGAN WARNA AGENDA &amp; KEGIATAN</t></is></c>
      <c r="D36" s="26"/><c r="E36" s="26"/><c r="F36" s="26"/><c r="G36" s="26"/><c r="H36" s="26"/><c r="I36" s="26"/>
      <c r="U36" s="0" t="inlineStr"><is><t>${escapeXml(titimangsaPrefix)}${escapeXml(ctx.tanggalPengesahan)}</t></is></c>
    </row>
  `);
  merges.push('C36:I36');

  const legendItems = [
    { fillStyle: 10, text: 'Masa Pengenalan Lingkungan Sekolah (MPLS) Ramah Anak' },
    { fillStyle: 11, text: 'Asesmen Sumatif Tengah/Akhir Semester (STS, SAS & ASAT)' },
    { fillStyle: 12, text: 'Titimangsa & Penyerahan Laporan Hasil Belajar (Rapor) Murid' },
    { fillStyle: 13, text: 'Libur Semester Gasal dan Libur Akhir Tahun Ajaran' },
    { fillStyle: 14, text: 'Libur Awal Ramadhan & Hari Raya Idul Fitri 1448 H' },
    { fillStyle: 15, text: 'Penilaian Sumatif Akhir Jenjang (PSAJ) Kelas 6 & Awal KBM Smt 2' },
    { fillStyle: 16, text: 'Hari Libur Nasional / Keagamaan Resmi' },
    {
      fillStyle: 18,
      text: ctx.regionProfile === 'purwakarta'
        ? 'Agenda Karakter Daerah (HJP, TdBA, Masantren) & Kegiatan Sekolah'
        : 'Hari Besar Nasional, Agenda Karakter & Kegiatan Satuan Pendidikan',
    },
  ];

  legendItems.forEach((leg, idx) => {
    const lRow = 37 + idx;
    let rLeg = `<row r="${lRow}" ht="18" customHeight="1">`;
    rLeg += `<c r="C${lRow}" s="${leg.fillStyle}"/>`;
    rLeg += `<c r="D${lRow}" s="${leg.fillStyle}"/>`;
    rLeg += `<c r="E${lRow}" s="27" t="inlineStr"><is><t>${escapeXml(leg.text)}</t></is></c>`;
    for (let c = 6; c <= 18; c++) rLeg += `<c r="${colToLetter(c)}${lRow}" s="0"/>`;
    merges.push(`C${lRow}:D${lRow}`, `E${lRow}:R${lRow}`);

    if (idx === 0) {
      rLeg += `<c r="U${lRow}" s="1" t="inlineStr"><is><t>Mengetahui,</t></is></c>`;
      rLeg += `<c r="AA${lRow}" s="1" t="inlineStr"><is><t>Kepala Sekolah,</t></is></c>`;
    } else if (idx === 1) {
      rLeg += `<c r="U${lRow}" s="1" t="inlineStr"><is><t>Ketua Tim Pengembang Kurikulum,</t></is></c>`;
      rLeg += `<c r="AA${lRow}" s="1" t="inlineStr"><is><t>${escapeXml(ctx.namaSekolah)},</t></is></c>`;
    } else if (idx === 5) {
      rLeg += `<c r="U${lRow}" s="28" t="inlineStr"><is><t>${escapeXml(ctx.penyusun)}</t></is></c>`;
      rLeg += `<c r="AA${lRow}" s="28" t="inlineStr"><is><t>${escapeXml(ctx.kepalaSekolah)}</t></is></c>`;
    } else if (idx === 6) {
      rLeg += `<c r="U${lRow}" s="29" t="inlineStr"><is><t>NIP. ${escapeXml(ctx.nipPenyusun)}</t></is></c>`;
      rLeg += `<c r="AA${lRow}" s="29" t="inlineStr"><is><t>NIP. ${escapeXml(ctx.nipKepalaSekolah)}</t></is></c>`;
    }

    rLeg += `</row>`;
    rows.push(rLeg);
  });

  merges.push(
    'U37:X37', 'AA37:AE37',
    'U38:X38', 'AA38:AE38',
    'U42:X42', 'AA42:AE42',
    'U43:X43', 'AA43:AE43'
  );

  let colsXml = '<cols>';
  colsXml += '<col min="1" max="2" width="2" customWidth="1"/>';
  for (let m = 0; m < 4; m++) {
    const sCol = 3 + m * 8;
    colsXml += `<col min="${sCol}" max="${sCol + 6}" width="5.3" customWidth="1"/>`;
    if (m < 3) {
      colsXml += `<col min="${sCol + 7}" max="${sCol + 7}" width="3.2" customWidth="1"/>`;
    }
  }
  colsXml += '</cols>';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0" showGridLines="1">
      <pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml}
  <sheetData>
    ${rows.join('\n')}
  </sheetData>
  <mergeCells count="${merges.length}">
    ${merges.map((m) => `<mergeCell ref="${m}"/>`).join('\n')}
  </mergeCells>
</worksheet>`;
}

/**
 * SHEET 3: Kaldik Portrait (Format Portrait 12 Bulan dengan HK, HE & Agenda Bulanan dari Engine Tunggal)
 */
function buildKaldikPortraitSheetXml(ctx: SheetContext): string {
  const rows: string[] = [];
  const merges: string[] = [];
  const kopHeader = buildKopHeaderLine(ctx.kabupaten, ctx.instansi);
  const regulasiAcuan = getRegulasiAcuanLabel(ctx);
  const titimangsaPrefix = ctx.kabupaten ? `${ctx.kabupaten}, ` : '';

  rows.push(`
    <row r="1" ht="18" customHeight="1">
      <c r="A1" s="2" t="inlineStr"><is><t>${escapeXml(kopHeader)}</t></is></c>
      <c r="AA1" s="12" t="inlineStr"><is><t>${escapeXml(regulasiAcuan)}</t></is></c>
    </row>
    <row r="2" ht="24" customHeight="1">
      <c r="A2" s="1" t="inlineStr"><is><t>${escapeXml(ctx.namaSekolah.toUpperCase())}</t></is></c>
      <c r="AA2" s="12" t="inlineStr"><is><t>Permendikdasmen No. 13 Tahun 2025 (Min. 36 Pekan KBM)</t></is></c>
    </row>
    <row r="3" ht="16" customHeight="1">
      <c r="A3" s="3" t="inlineStr"><is><t>${escapeXml(ctx.alamat)}${ctx.npsn ? ' • NPSN: ' + escapeXml(ctx.npsn) : ''}</t></is></c>
    </row>
    <row r="4" ht="8" customHeight="1"/>
    <row r="5" ht="22" customHeight="1">
      <c r="A5" s="3" t="inlineStr"><is><t>KALENDER PENDIDIKAN SATUAN PENDIDIKAN TAHUN AJARAN ${escapeXml(ctx.tahunAjaran)}</t></is></c>
    </row>
    <row r="6" ht="8" customHeight="1"/>
    <row r="7" ht="22" customHeight="1">
      <c r="A7" s="26" t="inlineStr"><is><t>SEMESTER GASAL (GANJIL)</t></is></c>
      <c r="B7" s="26"/><c r="C7" s="26"/><c r="D7" s="26"/><c r="E7" s="26"/><c r="F7" s="26"/><c r="G7" s="26"/>
    </row>
  `);

  merges.push('A1:O1', 'AA1:AE1', 'A2:O2', 'AA2:AE2', 'A3:O3', 'A5:O5', 'A7:G7');

  const getMonthAgendas = (year: number, month: number) => {
    const daysInMonth = new Date(year, month, 0).getDate();
    const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
    const monthEnd = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
    return ctx.events
      .filter((ev) => {
        const end = ev.tanggalSelesai || ev.tanggalMulai;
        return ev.tanggalMulai <= monthEnd && end >= monthStart;
      })
      .map((ev) => ({
        tgl: formatMonthDayRangeForMonth(ev, year, month),
        desc: ev.judul,
      }));
  };

  const pairStartRows = [9, 24, 39, 54, 69, 84];
  const monthPairs = pairStartRows.map((sRow, idx) => {
    const c1 = MONTH_CONFIGS[idx * 2];
    const c2 = MONTH_CONFIGS[idx * 2 + 1];
    return {
      sRow,
      m1: {
        name: c1.name.toUpperCase(),
        year: c1.year,
        month: c1.monthNum,
        startCol: 1,
        hk: new Date(c1.year, c1.monthNum, 0).getDate(),
      },
      m2: {
        name: c2.name.toUpperCase(),
        year: c2.year,
        month: c2.monthNum,
        startCol: 9,
        hk: new Date(c2.year, c2.monthNum, 0).getDate(),
      },
      agendas1: getMonthAgendas(c1.year, c1.monthNum),
      agendas2: getMonthAgendas(c2.year, c2.monthNum),
    };
  });

  // Kolom Kanan: Tabel Semester Genap dari Engine Tunggal
  rows.push(`
    <row r="9" ht="22" customHeight="1">
      <c r="AA9" s="26" t="inlineStr"><is><t>SEMESTER GENAP</t></is></c>
      <c r="AB9" s="26"/><c r="AC9" s="26"/><c r="AD9" s="26"/><c r="AE9" s="26"/>
    </row>
    <row r="10" ht="20" customHeight="1">
      <c r="AA10" s="19" t="inlineStr"><is><t>TANGGAL</t></is></c>
      <c r="AB10" s="19"/><c r="AC10" s="19"/>
      <c r="AD10" s="19" t="inlineStr"><is><t>KETERANGAN</t></is></c>
      <c r="AE10" s="19"/>
    </row>
  `);
  merges.push('AA9:AE9', 'AA10:AC10', 'AD10:AE10');

  const genapEvents = getSemesterEvents(ctx.events, 2);
  genapEvents.forEach((ev, gIdx) => {
    const gRow = 11 + gIdx;
    const tgl = formatKaldikDateRange(ev.tanggalMulai, ev.tanggalSelesai);
    rows.push(`
      <row r="${gRow}" ht="19" customHeight="1">
        <c r="AA${gRow}" s="21" t="inlineStr"><is><t>${escapeXml(tgl)}</t></is></c>
        <c r="AB${gRow}" s="21"/><c r="AC${gRow}" s="21"/>
        <c r="AD${gRow}" s="20" t="inlineStr"><is><t>${escapeXml(ev.judul)}</t></is></c>
        <c r="AE${gRow}" s="20"/>
      </row>
    `);
    merges.push(`AA${gRow}:AC${gRow}`, `AD${gRow}:AE${gRow}`);
  });

  monthPairs.forEach((pair) => {
    const sRow = pair.sRow;

    let rTitle = `<row r="${sRow}" ht="20" customHeight="1">`;
    rTitle += `<c r="A${sRow}" s="5" t="inlineStr"><is><t>${pair.m1.name}</t></is></c>`;
    for (let c = 2; c <= 7; c++) rTitle += `<c r="${colToLetter(c)}${sRow}" s="5"/>`;
    merges.push(`A${sRow}:G${sRow}`);

    rTitle += `<c r="I${sRow}" s="5" t="inlineStr"><is><t>${pair.m2.name}</t></is></c>`;
    for (let c = 10; c <= 15; c++) rTitle += `<c r="${colToLetter(c)}${sRow}" s="5"/>`;
    merges.push(`I${sRow}:O${sRow}`);
    rTitle += `</row>`;
    rows.push(rTitle);

    const dayNames = ['Aha', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    let rDays = `<row r="${sRow + 1}" ht="18" customHeight="1">`;
    dayNames.forEach((dName, dIdx) => {
      const colLetter = colToLetter(1 + dIdx);
      const isWeekendCol = dIdx === 0 || (ctx.isFiveDaySchool && dIdx === 6);
      rDays += `<c r="${colLetter}${sRow + 1}" s="${isWeekendCol ? 6 : 7}" t="inlineStr"><is><t>${dName}</t></is></c>`;
    });
    dayNames.forEach((dName, dIdx) => {
      const colLetter = colToLetter(9 + dIdx);
      const isWeekendCol = dIdx === 0 || (ctx.isFiveDaySchool && dIdx === 6);
      rDays += `<c r="${colLetter}${sRow + 1}" s="${isWeekendCol ? 6 : 7}" t="inlineStr"><is><t>${dName}</t></is></c>`;
    });
    rDays += `</row>`;
    rows.push(rDays);

    for (let w = 0; w < 6; w++) {
      const curR = sRow + 2 + w;
      let rWeek = `<row r="${curR}" ht="18" customHeight="1">`;

      [pair.m1, pair.m2].forEach((m) => {
        const daysInMonth = new Date(m.year, m.month, 0).getDate();
        const firstDow = new Date(m.year, m.month - 1, 1).getDay();

        for (let dow = 0; dow < 7; dow++) {
          const colLetter = colToLetter(m.startCol + dow);
          const cellIndex = w * 7 + dow;
          const dayNum = cellIndex - firstDow + 1;

          if (dayNum >= 1 && dayNum <= daysInMonth) {
            const dateStr = `${m.year}-${String(m.month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const ev = findPrimaryEventForDate(dateStr, ctx.events);
            let style = dow === 0 || (ctx.isFiveDaySchool && dow === 6) ? 9 : 8;
            if (ev) style = resolveEventStyleId(ev);
            rWeek += `<c r="${colLetter}${curR}" s="${style}"><v>${dayNum}</v></c>`;
          } else {
            rWeek += `<c r="${colLetter}${curR}" s="8"/>`;
          }
        }
      });

      rWeek += `</row>`;
      rows.push(rWeek);
    }

    const hkRow = sRow + 8;
    const he1 = countEffectiveSchoolDays(pair.m1.year, pair.m1.month, ctx.isFiveDaySchool, ctx.events);
    const he2 = countEffectiveSchoolDays(pair.m2.year, pair.m2.month, ctx.isFiveDaySchool, ctx.events);
    rows.push(`
      <row r="${hkRow}" ht="18" customHeight="1">
        <c r="A${hkRow}" s="24" t="inlineStr"><is><t>HK : ${pair.m1.hk}</t></is></c>
        <c r="B${hkRow}" s="24"/>
        <c r="C${hkRow}" s="24"/><c r="D${hkRow}" s="24"/><c r="E${hkRow}" s="24"/>
        <c r="F${hkRow}" s="25" t="inlineStr"><is><t>HE : ${he1}</t></is></c>
        <c r="G${hkRow}" s="25"/>
        <c r="I${hkRow}" s="24" t="inlineStr"><is><t>HK : ${pair.m2.hk}</t></is></c>
        <c r="J${hkRow}" s="24"/>
        <c r="K${hkRow}" s="24"/><c r="L${hkRow}" s="24"/><c r="M${hkRow}" s="24"/>
        <c r="N${hkRow}" s="25" t="inlineStr"><is><t>HE : ${he2}</t></is></c>
        <c r="O${hkRow}" s="25"/>
      </row>
    `);
    merges.push(
      `A${hkRow}:B${hkRow}`, `F${hkRow}:G${hkRow}`,
      `I${hkRow}:J${hkRow}`, `N${hkRow}:O${hkRow}`
    );

    for (let agIdx = 0; agIdx < 4; agIdx++) {
      const aRow = sRow + 9 + agIdx;
      const ag1 = pair.agendas1[agIdx];
      const ag2 = pair.agendas2[agIdx];
      if (!ag1 && !ag2) continue;

      let rAg = `<row r="${aRow}" ht="16" customHeight="1">`;
      if (ag1) {
        rAg += `<c r="A${aRow}" s="25" t="inlineStr"><is><t>${escapeXml(ag1.tgl)}</t></is></c>`;
        rAg += `<c r="B${aRow}" s="20" t="inlineStr"><is><t>${escapeXml(ag1.desc)}</t></is></c>`;
        for (let c = 3; c <= 7; c++) rAg += `<c r="${colToLetter(c)}${aRow}" s="20"/>`;
        merges.push(`B${aRow}:G${aRow}`);
      }
      if (ag2) {
        rAg += `<c r="I${aRow}" s="25" t="inlineStr"><is><t>${escapeXml(ag2.tgl)}</t></is></c>`;
        rAg += `<c r="J${aRow}" s="20" t="inlineStr"><is><t>${escapeXml(ag2.desc)}</t></is></c>`;
        for (let c = 11; c <= 15; c++) rAg += `<c r="${colToLetter(c)}${aRow}" s="20"/>`;
        merges.push(`J${aRow}:O${aRow}`);
      }
      rAg += `</row>`;
      rows.push(rAg);
    }
  });

  const signRow = 101;
  rows.push(`
    <row r="${signRow}" ht="18" customHeight="1">
      <c r="B${signRow}" s="1" t="inlineStr"><is><t>Mengetahui,</t></is></c>
      <c r="J${signRow}" s="1" t="inlineStr"><is><t>${escapeXml(titimangsaPrefix)}${escapeXml(ctx.tanggalPengesahan)}</t></is></c>
    </row>
    <row r="${signRow + 1}" ht="18" customHeight="1">
      <c r="B${signRow + 1}" s="1" t="inlineStr"><is><t>Ketua Tim Pengembang Kurikulum,</t></is></c>
      <c r="J${signRow + 1}" s="1" t="inlineStr"><is><t>Kepala ${escapeXml(ctx.namaSekolah)},</t></is></c>
    </row>
    <row r="${signRow + 5}" ht="18" customHeight="1">
      <c r="B${signRow + 5}" s="28" t="inlineStr"><is><t>${escapeXml(ctx.penyusun)}</t></is></c>
      <c r="J${signRow + 5}" s="28" t="inlineStr"><is><t>${escapeXml(ctx.kepalaSekolah)}</t></is></c>
    </row>
    <row r="${signRow + 6}" ht="18" customHeight="1">
      <c r="B${signRow + 6}" s="29" t="inlineStr"><is><t>NIP. ${escapeXml(ctx.nipPenyusun)}</t></is></c>
      <c r="J${signRow + 6}" s="29" t="inlineStr"><is><t>NIP. ${escapeXml(ctx.nipKepalaSekolah)}</t></is></c>
    </row>
  `);

  merges.push(
    `B${signRow}:E${signRow}`, `J${signRow}:N${signRow}`,
    `B${signRow + 1}:E${signRow + 1}`, `J${signRow + 1}:N${signRow + 1}`,
    `B${signRow + 5}:E${signRow + 5}`, `J${signRow + 5}:N${signRow + 5}`,
    `B${signRow + 6}:E${signRow + 6}`, `J${signRow + 6}:N${signRow + 6}`
  );

  let colsXml = '<cols>';
  colsXml += '<col min="1" max="7" width="5.8" customWidth="1"/>';
  colsXml += '<col min="8" max="8" width="3.2" customWidth="1"/>';
  colsXml += '<col min="9" max="15" width="5.8" customWidth="1"/>';
  colsXml += '<col min="16" max="26" width="2.5" customWidth="1"/>';
  colsXml += '<col min="27" max="29" width="7" customWidth="1"/>';
  colsXml += '<col min="30" max="31" width="35" customWidth="1"/>';
  colsXml += '</cols>';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView tabSelected="0" workbookViewId="0" showGridLines="1"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml}
  <sheetData>
    ${rows.join('\n')}
  </sheetData>
  <mergeCells count="${merges.length}">
    ${merges.map((m) => `<mergeCell ref="${m}"/>`).join('\n')}
  </mergeCells>
</worksheet>`;
}
