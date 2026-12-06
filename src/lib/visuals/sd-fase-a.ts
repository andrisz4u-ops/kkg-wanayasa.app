/**
 * sd-fase-a.ts
 * 10 Parametric SVG Visual Stimulus Renderers for Kurikulum Merdeka SD Fase A (Kelas 1-2)
 * Crisp high-contrast strokes & explicit labels (B&W photocopy friendly).
 */

import { escapeXml, safeNum } from './types';
import { svgCanvas, svgHeader, svgTargetBadge, svgBottomPrompt } from './svg-primitives';

// 1. Bingkai Sepuluh (Ten-Frame 1-20)
export function renderTenFrameSvg(params: Record<string, any> = {}): string {
  const jumlah = Math.round(safeNum(params.jumlah, 13, 1, 20));
  const tambah = Math.round(safeNum(params.tambah, 0, 0, 20 - jumlah));
  const label = String(params.label || 'X');
  const showTwo = jumlah + tambah > 10;

  const drawFrame = (startX: number, startY: number, filledA: number, filledB: number) => {
    const cellW = 36;
    const cellH = 36;
    let out = `<rect x="${startX}" y="${startY}" width="${cellW * 5}" height="${cellH * 2}" rx="4" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>`;
    for (let c = 1; c < 5; c++) {
      out += `<line x1="${startX + c * cellW}" y1="${startY}" x2="${startX + c * cellW}" y2="${startY + cellH * 2}" stroke="#334155" stroke-width="1.4"/>`;
    }
    out += `<line x1="${startX}" y1="${startY + cellH}" x2="${startX + cellW * 5}" y2="${startY + cellH}" stroke="#334155" stroke-width="1.4"/>`;

    for (let i = 0; i < 10; i++) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const cx = startX + col * cellW + cellW / 2;
      const cy = startY + row * cellH + cellH / 2;
      if (i < filledA) {
        out += `<circle cx="${cx}" cy="${cy}" r="11" fill="#0284c7" stroke="#0f172a" stroke-width="1.6"/>`;
      } else if (i < filledA + filledB) {
        out += `<circle cx="${cx}" cy="${cy}" r="11" fill="#f59e0b" stroke="#0f172a" stroke-width="1.6" stroke-dasharray="3,2"/>`;
        out += `<circle cx="${cx}" cy="${cy}" r="4" fill="#0f172a"/>`;
      }
    }
    return out;
  };

  const f1A = Math.min(10, jumlah);
  const f1B = Math.min(10 - f1A, tambah);
  const f2A = Math.max(0, jumlah - 10);
  const f2B = Math.max(0, tambah - f1B);

  const frames = showTwo
    ? drawFrame(22, 68, f1A, f1B) + drawFrame(218, 68, f2A, f2B)
    : drawFrame(120, 68, f1A, f1B);

  const content = `
    ${svgHeader({ title: 'Bingkai Sepuluh (Ten-Frame)', subtitle: 'Hitung banyaknya lingkaran pada kotak bingkai sepuluh', badge: 'MATEMATIKA FASE A', cx: 210, startY: 12 })}
    ${frames}
    ${tambah > 0
      ? `<circle cx="110" cy="164" r="6" fill="#0284c7" stroke="#0f172a" stroke-width="1.2"/>
         <text x="122" y="168" font-size="10" font-weight="600" fill="#0f172a">Kelompok 1</text>
         <circle cx="240" cy="164" r="6" fill="#f59e0b" stroke="#0f172a" stroke-width="1.2"/>
         <text x="252" y="168" font-size="10" font-weight="600" fill="#0f172a">Kelompok 2</text>`
      : `<text x="210" y="168" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">Total bilangan yang ditunjukkan = [${escapeXml(label)}]</text>`}
    ${svgBottomPrompt('Tentukan bilangan yang sesuai dengan gambar bingkai sepuluh di atas!', 420, 202)}
  `;

  return svgCanvas({ width: 420, height: 224, title: 'Bingkai Sepuluh (Ten-Frame)', desc: 'Visualisasi bilangan 1 sampai 20 menggunakan bingkai sepuluh', content, ariaId: 'ten-frame' });
}

// 2. Ikatan Bilangan (Number Bond)
export function renderNumberBondSvg(params: Record<string, any> = {}): string {
  const total = Math.round(safeNum(params.total, 15, 2, 100));
  const bagianA = Math.round(safeNum(params.bagianA, Math.floor(total / 2), 0, total));
  const bagianB = total - bagianA;
  const target = String(params.target || 'bagianB').toLowerCase();
  const label = String(params.label || 'X');

  const valTotal = target === 'total' ? `[${label}]` : String(total);
  const valA = target === 'bagiana' ? `[${label}]` : String(bagianA);
  const valB = target === 'bagianb' || (target !== 'total' && target !== 'bagiana') ? `[${label}]` : String(bagianB);

  const isTarget = (k: string) => (k === 'total' && target === 'total') || (k === 'a' && target === 'bagiana') || (k === 'b' && target !== 'total' && target !== 'bagiana');

  const content = `
    ${svgHeader({ title: 'Diagram Ikatan Bilangan', subtitle: 'Hubungan bilangan keseluruhan dengan dua bagiannya', badge: 'BILANGAN FASE A', cx: 200, startY: 12 })}
    <line x1="200" y1="92" x2="120" y2="152" stroke="#0f172a" stroke-width="2.5"/>
    <line x1="200" y1="92" x2="280" y2="152" stroke="#0f172a" stroke-width="2.5"/>

    <circle cx="200" cy="86" r="28" fill="${isTarget('total') ? '#fee2e2' : '#e0f2fe'}" stroke="${isTarget('total') ? '#e11d48' : '#0f172a'}" stroke-width="2.5"/>
    <text x="200" y="92" text-anchor="middle" font-size="16" font-weight="bold" fill="${isTarget('total') ? '#be123c' : '#0f172a'}">${escapeXml(valTotal)}</text>
    <text x="268" y="88" font-size="9.5" font-weight="600" fill="#475569">Keseluruhan</text>

    <circle cx="120" cy="156" r="25" fill="${isTarget('a') ? '#fee2e2' : '#f0fdf4'}" stroke="${isTarget('a') ? '#e11d48' : '#0f172a'}" stroke-width="2.2"/>
    <text x="120" y="162" text-anchor="middle" font-size="15" font-weight="bold" fill="${isTarget('a') ? '#be123c' : '#0f172a'}">${escapeXml(valA)}</text>
    <text x="56" y="160" text-anchor="middle" font-size="9.5" font-weight="600" fill="#475569">Bagian 1</text>

    <circle cx="280" cy="156" r="25" fill="${isTarget('b') ? '#fee2e2' : '#fef3c7'}" stroke="${isTarget('b') ? '#e11d48' : '#0f172a'}" stroke-width="2.2"/>
    <text x="280" y="162" text-anchor="middle" font-size="15" font-weight="bold" fill="${isTarget('b') ? '#be123c' : '#0f172a'}">${escapeXml(valB)}</text>
    <text x="344" y="160" text-anchor="middle" font-size="9.5" font-weight="600" fill="#475569">Bagian 2</text>

    ${svgBottomPrompt(`Berapakah bilangan yang tepat untuk mengganti [${label}]?`, 400, 212)}
  `;

  return svgCanvas({ width: 400, height: 234, title: 'Diagram Ikatan Bilangan', desc: 'Komposisi dan dekomposisi bilangan pada diagram ikatan bilangan', content, ariaId: 'number-bond' });
}

// 3. Perbandingan Kumpulan Benda (>, <, =)
export function renderBandingBendaSvg(params: Record<string, any> = {}): string {
  const kiri = Math.round(safeNum(params.kiri, 7, 1, 15));
  const kanan = Math.round(safeNum(params.kanan, 5, 1, 15));
  const benda = String(params.benda || 'bintang');
  const label = String(params.label || 'X');

  const drawItems = (count: number, bx: number, by: number, fill: string) => {
    let out = '';
    const cols = 5;
    for (let i = 0; i < count; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const cx = bx + 20 + c * 26;
      const cy = by + 22 + r * 26;
      if (benda === 'kubus') {
        out += `<rect x="${cx - 8}" y="${cy - 8}" width="16" height="16" rx="2" fill="${fill}" stroke="#0f172a" stroke-width="1.4"/>`;
      } else {
        out += `<circle cx="${cx}" cy="${cy}" r="8.5" fill="${fill}" stroke="#0f172a" stroke-width="1.4"/>`;
        out += `<circle cx="${cx - 2.5}" cy="${cy - 2.5}" r="2" fill="#ffffff" fill-opacity="0.7"/>`;
      }
    }
    return out;
  };

  const content = `
    ${svgHeader({ title: 'Perbandingan Banyak Benda', subtitle: 'Bandingkan banyaknya benda di Kotak A dan Kotak B', badge: 'BILANGAN FASE A', cx: 210, startY: 12 })}
    <rect x="20" y="64" width="150" height="104" rx="8" fill="#f8fafc" stroke="#0f172a" stroke-width="1.8"/>
    <text x="95" y="184" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#0f172a">Kotak A</text>
    ${drawItems(kiri, 20, 66, '#38bdf8')}

    <circle cx="210" cy="116" r="20" fill="#fee2e2" stroke="#e11d48" stroke-width="2"/>
    <text x="210" y="121" text-anchor="middle" font-size="13" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>

    <rect x="250" y="64" width="150" height="104" rx="8" fill="#f8fafc" stroke="#0f172a" stroke-width="1.8"/>
    <text x="325" y="184" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#0f172a">Kotak B</text>
    ${drawItems(kanan, 250, 66, '#fbbf24')}

    ${svgBottomPrompt('Bandingkan jumlah Kotak A dan B (lebih banyak / lebih sedikit / sama banyak)', 420, 212)}
  `;

  return svgCanvas({ width: 420, height: 234, title: 'Perbandingan Banyak Benda', desc: 'Membandingkan dua kumpulan benda secara visual', content, ariaId: 'banding-benda' });
}

// 4. Operasi Penjumlahan / Pengurangan Bersusun
export function renderOperasiBersusunSvg(params: Record<string, any> = {}): string {
  const a = Math.round(safeNum(params.a, 47, 1, 999));
  const b = Math.round(safeNum(params.b, 28, 1, 999));
  const op = String(params.operasi || '+') === '-' ? '-' : '+';
  const topVal = op === '-' ? Math.max(a, b) : a;
  const botVal = op === '-' ? Math.min(a, b) : b;
  const label = String(params.label || 'X');

  const s1 = String(topVal).padStart(3, ' ');
  const s2 = String(botVal).padStart(3, ' ');

  const digitRow = (str: string, y: number) => {
    let out = '';
    const xs = [155, 195, 235];
    for (let i = 0; i < 3; i++) {
      const ch = str[i];
      if (ch !== ' ') {
        out += `<rect x="${xs[i] - 15}" y="${y - 22}" width="30" height="30" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>`;
        out += `<text x="${xs[i]}" y="${y}" text-anchor="middle" font-size="18" font-weight="bold" fill="#0f172a">${escapeXml(ch)}</text>`;
      }
    }
    return out;
  };

  const content = `
    ${svgHeader({ title: op === '+' ? 'Penjumlahan Bersusun' : 'Pengurangan Bersusun', subtitle: 'Perhatikan nilai tempat ratusan, puluhan, dan satuan', badge: 'OPERASI HITUNG SD', cx: 200, startY: 12 })}
    <text x="155" y="72" text-anchor="middle" font-size="9" font-weight="bold" fill="#64748b">R</text>
    <text x="195" y="72" text-anchor="middle" font-size="9" font-weight="bold" fill="#64748b">P</text>
    <text x="235" y="72" text-anchor="middle" font-size="9" font-weight="bold" fill="#64748b">S</text>

    ${digitRow(s1, 102)}
    ${digitRow(s2, 138)}

    <line x1="130" y1="152" x2="262" y2="152" stroke="#0f172a" stroke-width="2.5"/>
    <text x="278" y="157" text-anchor="middle" font-size="20" font-weight="bold" fill="#0f172a">${op === '+' ? '+' : '−'}</text>

    <rect x="140" y="160" width="110" height="32" rx="6" fill="#fee2e2" stroke="#e11d48" stroke-width="2" stroke-dasharray="4,2"/>
    <text x="195" y="182" text-anchor="middle" font-size="16" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>

    ${svgBottomPrompt('Hitung hasil operasi hitung bersusun di atas dengan teliti!', 400, 218)}
  `;

  return svgCanvas({ width: 400, height: 240, title: 'Operasi Hitung Bersusun', desc: 'Format penjumlahan atau pengurangan bersusun ke bawah untuk siswa SD', content, ariaId: 'operasi-bersusun' });
}

// 5. Kelompok Perkalian (Penjumlahan Berulang)
export function renderKelompokPerkalianSvg(params: Record<string, any> = {}): string {
  const kelompok = Math.round(safeNum(params.kelompok, 4, 2, 6));
  const isi = Math.round(safeNum(params.isi, 3, 1, 6));
  const label = String(params.label || 'X');

  const cardW = Math.min(82, Math.floor(360 / kelompok) - 8);
  const totalW = kelompok * cardW + (kelompok - 1) * 10;
  const startX = (420 - totalW) / 2;

  let boxes = '';
  for (let g = 0; g < kelompok; g++) {
    const bx = startX + g * (cardW + 10);
    boxes += `<rect x="${bx}" y="70" width="${cardW}" height="86" rx="10" fill="#f0f9ff" stroke="#0f172a" stroke-width="1.8"/>`;
    boxes += `<text x="${bx + cardW / 2}" y="172" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">Wadah ${g + 1}</text>`;
    const cols = isi <= 2 ? isi : isi <= 4 ? 2 : 3;
    const rows = Math.ceil(isi / cols);
    for (let i = 0; i < isi; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const cx = bx + ((c + 1) * cardW) / (cols + 1);
      const cy = 70 + ((r + 1) * 86) / (rows + 1);
      boxes += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="8" fill="#f97316" stroke="#0f172a" stroke-width="1.4"/>`;
    }
  }

  const content = `
    ${svgHeader({ title: 'Perkalian sebagai Penjumlahan Berulang', subtitle: 'Amati banyak wadah dan isi benda pada setiap wadah', badge: 'PERKALIAN FASE A', cx: 210, startY: 12 })}
    ${boxes}
    ${svgBottomPrompt(`Tuliskan kalimat perkalian yang sesuai: [${label}] × ... = ...`, 420, 206)}
  `;

  return svgCanvas({ width: 420, height: 228, title: 'Kelompok Perkalian', desc: 'Visualisasi konsep perkalian sebagai penjumlahan berulang', content, ariaId: 'kelompok-perkalian' });
}

// 6. Pola Bentuk & Warna Berulang (ABAB / AABB / ABC)
export function renderPolaBerulangSdSvg(params: Record<string, any> = {}): string {
  const tipe = String(params.tipe || 'ABC').toUpperCase();
  const label = String(params.label || 'X');

  const seq = tipe === 'ABAB'
    ? ['circle', 'square', 'circle', 'square', 'circle', 'target']
    : tipe === 'AABB'
      ? ['circle', 'circle', 'triangle', 'triangle', 'circle', 'target']
      : ['circle', 'square', 'triangle', 'circle', 'square', 'target'];

  let items = '';
  const startX = 32;
  const step = 62;
  seq.forEach((shape, idx) => {
    const cx = startX + idx * step + 22;
    const cy = 114;
    items += `<rect x="${cx - 24}" y="${cy - 28}" width="48" height="56" rx="8" fill="${shape === 'target' ? '#fee2e2' : '#f8fafc'}" stroke="${shape === 'target' ? '#e11d48' : '#334155'}" stroke-width="${shape === 'target' ? '2.2' : '1.5'}" ${shape === 'target' ? 'stroke-dasharray="4,2"' : ''}/>`;
    items += `<text x="${cx}" y="160" text-anchor="middle" font-size="9" font-weight="600" fill="#64748b">Ke-${idx + 1}</text>`;
    if (shape === 'circle') {
      items += `<circle cx="${cx}" cy="${cy}" r="14" fill="#38bdf8" stroke="#0f172a" stroke-width="1.8"/>`;
    } else if (shape === 'square') {
      items += `<rect x="${cx - 13}" y="${cy - 13}" width="26" height="26" fill="#fbbf24" stroke="#0f172a" stroke-width="1.8"/>`;
    } else if (shape === 'triangle') {
      items += `<polygon points="${cx},${cy - 15} ${cx - 15},${cy + 13} ${cx + 15},${cy + 13}" fill="#4ade80" stroke="#0f172a" stroke-width="1.8"/>`;
    } else {
      items += `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="15" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>`;
    }
  });

  const content = `
    ${svgHeader({ title: 'Pola Bangun Berulang', subtitle: 'Temukan urutan pola gambar untuk melengkapi kotak kosong', badge: 'POLA FASE A', cx: 210, startY: 12 })}
    ${items}
    ${svgBottomPrompt(`Bangun apakah yang tepat untuk mengisi kotak ke-6 bertanda [${label}]?`, 420, 200)}
  `;

  return svgCanvas({ width: 420, height: 222, title: 'Pola Bangun Berulang', desc: 'Deret pola bentuk geometri berulang untuk SD kelas 1-2', content, ariaId: 'pola-berulang-sd' });
}

// 7. Pengukuran Panjang Satuan Tidak Baku (Klip Kertas / Stik)
export function renderUkurTidakBakuSvg(params: Record<string, any> = {}): string {
  const jumlahSatuan = Math.round(safeNum(params.jumlah, 5, 2, 8));
  const satuan = String(params.satuan || 'klip kertas');
  const benda = String(params.benda || 'Pensil');
  const label = String(params.label || 'X');

  const unitW = 42;
  const totalW = jumlahSatuan * unitW;
  const startX = (420 - totalW) / 2;

  let clips = '';
  for (let i = 0; i < jumlahSatuan; i++) {
    const x = startX + i * unitW;
    clips += `
      <rect x="${x + 2}" y="128" width="${unitW - 4}" height="16" rx="8" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.8"/>
      <rect x="${x + 8}" y="132" width="${unitW - 18}" height="8" rx="4" fill="none" stroke="#475569" stroke-width="1.2"/>
    `;
  }

  const content = `
    ${svgHeader({ title: 'Pengukuran Satuan Tidak Baku', subtitle: `Mengukur panjang ${benda.toLowerCase()} dengan ${satuan}`, badge: 'PENGUKURAN FASE A', cx: 210, startY: 12 })}
    <!-- Pensil -->
    <rect x="${startX}" y="82" width="${Math.max(40, totalW - 22)}" height="24" rx="3" fill="#fde047" stroke="#0f172a" stroke-width="1.8"/>
    <rect x="${startX}" y="82" width="16" height="24" rx="2" fill="#fda4af" stroke="#0f172a" stroke-width="1.6"/>
    <polygon points="${startX + totalW - 22},82 ${startX + totalW},94 ${startX + totalW - 22},106" fill="#fed7aa" stroke="#0f172a" stroke-width="1.8"/>
    <polygon points="${startX + totalW - 7},90 ${startX + totalW},94 ${startX + totalW - 7},98" fill="#0f172a"/>
    <line x1="${startX}" y1="74" x2="${startX}" y2="152" stroke="#e11d48" stroke-width="1.4" stroke-dasharray="3,2"/>
    <line x1="${startX + totalW}" y1="74" x2="${startX + totalW}" y2="152" stroke="#e11d48" stroke-width="1.4" stroke-dasharray="3,2"/>
    ${clips}
    <text x="210" y="168" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">Panjang ${escapeXml(benda)} = [${escapeXml(label)}] ${escapeXml(satuan)}</text>
    ${svgBottomPrompt(`Hitung banyak ${satuan} yang sejajar dengan panjang ${benda.toLowerCase()}!`, 420, 202)}
  `;

  return svgCanvas({ width: 420, height: 224, title: 'Pengukuran Satuan Tidak Baku', desc: 'Mengukur panjang benda menggunakan satuan tidak baku klip kertas', content, ariaId: 'ukur-tidak-baku' });
}

// 8. Timbangan Perbandingan Tidak Baku (Jungkat-Jungkit / Neraca Sederhana)
export function renderTimbanganTidakBakuSvg(params: Record<string, any> = {}): string {
  const jumlahKanan = Math.round(safeNum(params.jumlahKanan, 4, 1, 8));
  const bendaKiri = String(params.bendaKiri || '1 Semangka');
  const bendaKanan = String(params.bendaKanan || 'Apel');
  const kondisi = String(params.kondisi || 'seimbang');

  const tilt = kondisi === 'kiri_berat' ? -8 : kondisi === 'kanan_berat' ? 8 : 0;

  let apples = '';
  const cols = Math.min(4, jumlahKanan);
  for (let i = 0; i < jumlahKanan; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    const ax = 266 + c * 20;
    const ay = 104 - r * 18;
    apples += `<circle cx="${ax}" cy="${ay}" r="8" fill="#ef4444" stroke="#0f172a" stroke-width="1.4"/>`;
  }

  const content = `
    ${svgHeader({ title: 'Perbandingan Berat Tidak Baku', subtitle: 'Amati keseimbangan timbangan benda di kiri dan kanan', badge: 'PENGUKURAN FASE A', cx: 210, startY: 12 })}
    <polygon points="210,126 184,174 236,174" fill="#94a3b8" stroke="#0f172a" stroke-width="2"/>
    <g transform="rotate(${tilt}, 210, 126)">
      <rect x="70" y="120" width="280" height="10" rx="4" fill="#334155" stroke="#0f172a" stroke-width="1.5"/>
      <rect x="78" y="112" width="84" height="8" rx="2" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.4"/>
      <rect x="254" y="112" width="90" height="8" rx="2" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.4"/>
      <ellipse cx="120" cy="94" rx="26" ry="18" fill="#22c55e" stroke="#0f172a" stroke-width="2"/>
      ${apples}
    </g>
    <text x="120" y="186" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">${escapeXml(bendaKiri)}</text>
    <text x="300" y="186" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">Kumpulan ${escapeXml(bendaKanan)}</text>
    ${svgBottomPrompt('Bandingkan berat benda pada sisi kiri dan sisi kanan timbangan!', 420, 214)}
  `;

  return svgCanvas({ width: 420, height: 236, title: 'Timbangan Tidak Baku', desc: 'Membandingkan berat benda dengan satuan tidak baku', content, ariaId: 'timbangan-tidak-baku' });
}

// 9. Kalender Bulanan SD
export function renderKalenderBulanSvg(params: Record<string, any> = {}): string {
  const bulan = String(params.bulan || 'Oktober 2026');
  const mulaiHari = Math.round(safeNum(params.mulaiHari, 3, 0, 6)); // 0=Min..6=Sab
  const jumlahHari = Math.round(safeNum(params.jumlahHari, 31, 28, 31));
  const sorot = Math.round(safeNum(params.sorot, 14, 1, jumlahHari));
  const label = String(params.label || 'X');

  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const startX = 48;
  const colW = 46;
  const startY = 74;
  const rowH = 22;

  let grid = `<rect x="${startX}" y="${startY - 20}" width="${colW * 7}" height="20" rx="4" fill="#0f172a"/>`;
  days.forEach((d, idx) => {
    grid += `<text x="${startX + idx * colW + colW / 2}" y="${startY - 6}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="${idx === 0 ? '#fca5a5' : '#ffffff'}">${d}</text>`;
  });

  let cells = '';
  for (let day = 1; day <= jumlahHari; day++) {
    const pos = mulaiHari + (day - 1);
    const col = pos % 7;
    const row = Math.floor(pos / 7);
    const cx = startX + col * colW;
    const cy = startY + row * rowH;
    const isTarget = day === sorot;
    cells += `<rect x="${cx}" y="${cy}" width="${colW}" height="${rowH}" fill="${isTarget ? '#fee2e2' : (col === 0 ? '#fef2f2' : '#ffffff')}" stroke="#cbd5e1" stroke-width="1"/>`;
    if (isTarget) {
      cells += `<circle cx="${cx + colW / 2}" cy="${cy + rowH / 2}" r="9" fill="#e11d48"/>`;
      cells += `<text x="${cx + colW / 2}" y="${cy + 14.5}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#ffffff">${day}</text>`;
    } else {
      cells += `<text x="${cx + colW / 2}" y="${cy + 14.5}" text-anchor="middle" font-size="9.5" font-weight="${col === 0 ? 'bold' : '600'}" fill="${col === 0 ? '#dc2626' : '#0f172a'}">${day}</text>`;
    }
  }

  const content = `
    ${svgHeader({ title: `Kalender Bulan ${bulan}`, subtitle: `Tanggal bertanda lingkaran merah ditandai sebagai [${label}]`, badge: 'WAKTU & KALENDER SD', cx: 210, startY: 10 })}
    ${grid}
    ${cells}
    ${svgBottomPrompt('Gunakan kalender di atas untuk menentukan hari atau jarak waktu!', 420, 224)}
  `;

  return svgCanvas({ width: 420, height: 244, title: `Kalender ${bulan}`, desc: 'Kalender bulanan standar untuk soal satuan waktu hari dan minggu SD', content, ariaId: 'kalender-bulan' });
}

// 10. Durasi Waktu 2 Jam Analog (Mulai -> Selesai)
export function renderSelisihWaktuJamSvg(params: Record<string, any> = {}): string {
  const jamMulai = Math.round(safeNum(params.jamMulai, 7, 1, 12));
  const menitMulai = Math.round(safeNum(params.menitMulai, 15, 0, 59));
  const jamSelesai = Math.round(safeNum(params.jamSelesai, 8, 1, 12));
  const menitSelesai = Math.round(safeNum(params.menitSelesai, 45, 0, 59));

  const drawClock = (cx: number, cy: number, jam: number, menit: number, caption: string) => {
    const r = 46;
    let out = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>`;
    for (let h = 1; h <= 12; h++) {
      const ang = (h * 30 - 90) * (Math.PI / 180);
      const tx = cx + Math.cos(ang) * (r - 11);
      const ty = cy + Math.sin(ang) * (r - 11) + 3.5;
      out += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="bold" fill="#0f172a">${h}</text>`;
    }
    const minAng = (menit * 6 - 90) * (Math.PI / 180);
    const hrAng = (((jam % 12) + menit / 60) * 30 - 90) * (Math.PI / 180);
    out += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(minAng) * 30).toFixed(1)}" y2="${(cy + Math.sin(minAng) * 30).toFixed(1)}" stroke="#0284c7" stroke-width="2.2" stroke-linecap="round"/>`;
    out += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(hrAng) * 20).toFixed(1)}" y2="${(cy + Math.sin(hrAng) * 20).toFixed(1)}" stroke="#0f172a" stroke-width="3.2" stroke-linecap="round"/>`;
    out += `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#e11d48"/>`;
    out += `<text x="${cx}" y="${cy + r + 16}" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#0f172a">${escapeXml(caption)}</text>`;
    return out;
  };

  const content = `
    ${svgHeader({ title: 'Lama Waktu Kegiatan', subtitle: 'Amati waktu mulai dan waktu selesai pada kedua jam dinding', badge: 'PENGUKURAN WAKTU SD', cx: 210, startY: 12 })}
    ${drawClock(112, 114, jamMulai, menitMulai, 'Waktu Mulai')}
    <line x1="176" y1="114" x2="236" y2="114" stroke="#0f172a" stroke-width="2.5"/>
    <polygon points="244,114 232,107 232,121" fill="#0f172a"/>
    <text x="210" y="102" text-anchor="middle" font-size="9.5" font-weight="700" fill="#e11d48">Lama = ...</text>
    ${drawClock(308, 114, jamSelesai, menitSelesai, 'Waktu Selesai')}
    ${svgBottomPrompt('Hitung lama waktu kegiatan dari waktu mulai hingga selesai!', 420, 206)}
  `;

  return svgCanvas({ width: 420, height: 228, title: 'Selisih Waktu Jam Analog', desc: 'Dua jam analog untuk menghitung durasi atau lama kegiatan SD', content, ariaId: 'selisih-waktu-jam' });
}
