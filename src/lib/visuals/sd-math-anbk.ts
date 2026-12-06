/**
 * sd-math-anbk.ts
 * 12 Parametric SVG Visual Stimulus Renderers for Kurikulum Merdeka SD Fase B-C (Kelas 3-6) & ANBK Numerasi
 * Crisp high-contrast strokes, B&W photocopy friendly, zero text overlaps.
 */

import { escapeXml, safeNum } from './types';
import { svgCanvas, svgHeader, svgBottomPrompt } from './svg-primitives';

// 11. Susunan Kubus Satuan 3D (Volume Kubus Satuan ANBK & PAS)
export function renderKubusSatuanSvg(params: Record<string, any> = {}): string {
  const p = Math.round(safeNum(params.p, 4, 2, 5));
  const l = Math.round(safeNum(params.l, 3, 1, 4));
  const t = Math.round(safeNum(params.t, 2, 1, 4));
  const label = String(params.label || 'X');

  const size = 24;
  const dx = 13;
  const dy = -8;
  const baseX = 148 - p * 8;
  const baseY = 154 + t * 5;

  const drawUnitCube = (x: number, y: number) => `
    <polygon points="${x},${y} ${x + size},${y} ${x + size + dx},${y + dy} ${x + dx},${y + dy}" fill="#bae6fd" stroke="#0f172a" stroke-width="1.2"/>
    <polygon points="${x + size},${y} ${x + size + dx},${y + dy} ${x + size + dx},${y + size + dy} ${x + size},${y + size}" fill="#38bdf8" stroke="#0f172a" stroke-width="1.2"/>
    <rect x="${x}" y="${y}" width="${size}" height="${size}" fill="#e0f2fe" stroke="#0f172a" stroke-width="1.2"/>
  `;

  let cubes = '';
  for (let row = l - 1; row >= 0; row--) {
    for (let z = 0; z < t; z++) {
      for (let col = 0; col < p; col++) {
        const cx = baseX + col * size + row * dx;
        const cy = baseY - z * size + row * dy;
        cubes += drawUnitCube(cx, cy);
      }
    }
  }

  const content = `
    ${svgHeader({ title: 'Susunan Kubus Satuan', subtitle: 'Hitung jumlah seluruh kubus satuan penyusun bangun ruang', badge: 'VOLUME & ANBK SD', cx: 210, startY: 12 })}
    ${cubes}
    <rect x="296" y="76" width="98" height="72" rx="8" fill="#f8fafc" stroke="#334155" stroke-width="1.4"/>
    <text x="345" y="96" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0f172a">Keterangan:</text>
    <polygon points="314,114 330,114 338,109 322,109" fill="#bae6fd" stroke="#0f172a" stroke-width="1"/>
    <rect x="314" y="114" width="16" height="16" fill="#e0f2fe" stroke="#0f172a" stroke-width="1"/>
    <polygon points="330,114 338,109 338,125 330,130" fill="#38bdf8" stroke="#0f172a" stroke-width="1"/>
    <text x="366" y="125" text-anchor="middle" font-size="9" font-weight="600" fill="#334155">= 1 satuan</text>
    ${svgBottomPrompt(`Volume bangun di atas = [${label}] kubus satuan`, 420, 214)}
  `;

  return svgCanvas({ width: 420, height: 236, title: 'Susunan Kubus Satuan', desc: 'Tumpukan kubus satuan 3D untuk menghitung volume bangun ruang SD', content, ariaId: 'kubus-satuan' });
}

// 12. Tampak Depan, Atas & Samping (Proyeksi Spasial Kubus Kurmer Kls 6)
export function renderProyeksiKubusSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'atas').toLowerCase();
  const label = String(params.label || 'X');

  const drawGrid3x2 = (ox: number, oy: number, filled: [number, number][], title: string, isTarget: boolean) => {
    const cell = 22;
    let out = `<rect x="${ox - 10}" y="${oy - 10}" width="${cell * 3 + 20}" height="${cell * 2 + 34}" rx="8" fill="${isTarget ? '#fee2e2' : '#f8fafc'}" stroke="${isTarget ? '#e11d48' : '#334155'}" stroke-width="${isTarget ? '2' : '1.4'}"/>`;
    if (isTarget) {
      out += `<text x="${ox + cell * 1.5}" y="${oy + 24}" text-anchor="middle" font-size="16" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>`;
    } else {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const on = filled.some(([fr, fc]) => fr === r && fc === c);
          out += `<rect x="${ox + c * cell}" y="${oy + r * cell}" width="${cell}" height="${cell}" fill="${on ? '#38bdf8' : '#ffffff'}" stroke="#0f172a" stroke-width="1.3"/>`;
        }
      }
    }
    out += `<text x="${ox + cell * 1.5}" y="${oy + cell * 2 + 16}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0f172a">${escapeXml(title)}</text>`;
    return out;
  };

  const content = `
    ${svgHeader({ title: 'Visualisasi Spasial Bangun Kubus', subtitle: 'Amati tampilan bangun dari arah depan, atas, dan samping kanan', badge: 'SPASIAL FASE C', cx: 210, startY: 12 })}
    ${drawGrid3x2(34, 82, [[1, 0], [1, 1], [1, 2], [0, 0]], 'Tampak Depan', target === 'depan')}
    ${drawGrid3x2(174, 82, [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2]], 'Tampak Atas', target === 'atas')}
    ${drawGrid3x2(314, 82, [[0, 0], [1, 0], [1, 1]], 'Tampak Samping', target === 'samping')}
    ${svgBottomPrompt(`Tentukan gambar pola yang tepat untuk posisi [${label}]!`, 420, 198)}
  `;

  return svgCanvas({ width: 420, height: 220, title: 'Proyeksi Bangun Kubus SD', desc: 'Tampilan depan, atas, dan samping bangun susunan kubus', content, ariaId: 'proyeksi-kubus-sd' });
}

// 13. Luas & Keliling pada Kertas Berpetak (Persegi Satuan)
export function renderLuasPetakSatuanSvg(params: Record<string, any> = {}): string {
  const panjang = Math.round(safeNum(params.panjang, 5, 2, 7));
  const lebar = Math.round(safeNum(params.lebar, 3, 2, 4));
  const label = String(params.label || 'X');

  const cols = 9;
  const rows = 5;
  const cell = 24;
  const startX = 102;
  const startY = 64;
  const offC = Math.floor((cols - panjang) / 2);
  const offR = Math.floor((rows - lebar) / 2);

  let grid = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const inside = c >= offC && c < offC + panjang && r >= offR && r < offR + lebar;
      grid += `<rect x="${startX + c * cell}" y="${startY + r * cell}" width="${cell}" height="${cell}" fill="${inside ? 'url(#petakHatch)' : '#ffffff'}" stroke="${inside ? '#0f172a' : '#cbd5e1'}" stroke-width="${inside ? '1.6' : '1'}"/>`;
    }
  }
  grid += `<rect x="${startX + offC * cell}" y="${startY + offR * cell}" width="${panjang * cell}" height="${lebar * cell}" fill="none" stroke="#0f172a" stroke-width="2.4"/>`;

  const defs = `
    <pattern id="petakHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="#bae6fd"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="#0284c7" stroke-width="1.8"/>
    </pattern>
  `;

  const content = `
    ${svgHeader({ title: 'Luas Bangun pada Petak Satuan', subtitle: 'Setiap 1 kotak kecil menyatakan 1 persegi satuan', badge: 'GEOMETRI FASE B', cx: 210, startY: 12 })}
    ${grid}
    ${svgBottomPrompt(`Hitung luas atau keliling daerah terarsir [${label}] dalam satuan petak!`, 420, 210)}
  `;

  return svgCanvas({ width: 420, height: 232, title: 'Luas Petak Satuan', desc: 'Menghitung luas dan keliling bangun datar pada kertas berpetak', defs, content, ariaId: 'luas-petak-satuan' });
}

// 14. Pembagian Bersusun (Porogapit)
export function renderPembagianPorogapitSvg(params: Record<string, any> = {}): string {
  const dibagi = Math.round(safeNum(params.dibagi, 84, 10, 999));
  const pembagi = Math.round(safeNum(params.pembagi, 4, 2, 9));
  const label = String(params.label || 'X');

  const content = `
    ${svgHeader({ title: 'Pembagian Bersusun (Porogapit)', subtitle: 'Lengkapi hasil bagi yang ditunjukkan pada kotak target', badge: 'OPERASI HITUNG FASE B', cx: 200, startY: 12 })}
    <rect x="176" y="64" width="76" height="28" rx="6" fill="#fee2e2" stroke="#e11d48" stroke-width="2" stroke-dasharray="4,2"/>
    <text x="214" y="83" text-anchor="middle" font-size="14" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>

    <path d="M 164 134 Q 174 114 166 98 L 266 98" fill="none" stroke="#0f172a" stroke-width="2.8" stroke-linecap="round"/>
    <text x="142" y="126" text-anchor="middle" font-size="22" font-weight="bold" fill="#0f172a">${pembagi}</text>
    <text x="214" y="126" text-anchor="middle" font-size="22" font-weight="bold" fill="#0f172a">${dibagi}</text>

    <text x="90" y="124" text-anchor="middle" font-size="9.5" font-weight="600" fill="#475569">Pembagi</text>
    <text x="310" y="124" text-anchor="middle" font-size="9.5" font-weight="600" fill="#475569">Bilangan Dibagi</text>
    <text x="310" y="82" text-anchor="middle" font-size="9.5" font-weight="600" fill="#be123c">Hasil Bagi</text>

    ${svgBottomPrompt(`Tentukan hasil pembagian ${dibagi} ÷ ${pembagi} untuk mengisi [${label}]!`, 400, 184)}
  `;

  return svgCanvas({ width: 400, height: 206, title: 'Pembagian Porogapit', desc: 'Format pembagian bersusun porogapit untuk siswa SD', content, ariaId: 'pembagian-porogapit' });
}

// 15. Perkalian Bersusun 2 Digit
export function renderPerkalianBersusunSvg(params: Record<string, any> = {}): string {
  const a = Math.round(safeNum(params.a, 24, 10, 999));
  const b = Math.round(safeNum(params.b, 13, 2, 99));
  const label = String(params.label || 'X');
  const satuanB = b % 10;
  const parsial1 = a * satuanB;

  const content = `
    ${svgHeader({ title: 'Perkalian Bersusun', subtitle: 'Amati langkah hasil perkalian satuan dan puluhan', badge: 'OPERASI HITUNG SD', cx: 200, startY: 12 })}
    <text x="220" y="84" text-anchor="end" font-size="18" font-weight="bold" fill="#0f172a">${a}</text>
    <text x="220" y="108" text-anchor="end" font-size="18" font-weight="bold" fill="#0f172a">${b}</text>
    <line x1="148" y1="116" x2="232" y2="116" stroke="#0f172a" stroke-width="2.2"/>
    <text x="246" y="121" font-size="18" font-weight="bold" fill="#0f172a">×</text>

    <text x="220" y="138" text-anchor="end" font-size="15" font-weight="600" fill="#334155">${parsial1}</text>
    <rect x="146" y="146" width="80" height="24" rx="4" fill="#fee2e2" stroke="#e11d48" stroke-width="1.8" stroke-dasharray="3,2"/>
    <text x="186" y="163" text-anchor="middle" font-size="13" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>
    <line x1="140" y1="176" x2="232" y2="176" stroke="#0f172a" stroke-width="2"/>
    <text x="246" y="180" font-size="16" font-weight="bold" fill="#0f172a">+</text>

    ${svgBottomPrompt(`Lengkapi baris perkalian bertanda [${label}] dan tentukan hasil akhirnya!`, 400, 212)}
  `;

  return svgCanvas({ width: 400, height: 234, title: 'Perkalian Bersusun', desc: 'Operasi perkalian bersusun ke bawah dengan hasil parsial', content, ariaId: 'perkalian-bersusun' });
}

// 16. Skala Peluang Kualitatif SD (Kurikulum Merdeka Kls 6)
export function renderSkalaPeluangSdSvg(params: Record<string, any> = {}): string {
  const merah = Math.round(safeNum(params.merah, 7, 0, 10));
  const biru = Math.round(safeNum(params.biru, 2, 0, 10));
  const kuning = Math.round(safeNum(params.kuning, 1, 0, 10));
  const label = String(params.label || 'X');

  const skala = ['Tidak Mungkin', 'Kurang Mungkin', 'Mungkin', 'Sangat Mungkin', 'Pasti'];
  let ticks = `<line x1="36" y1="158" x2="384" y2="158" stroke="#0f172a" stroke-width="2.5"/>`;
  skala.forEach((s, i) => {
    const x = 36 + i * 87;
    ticks += `<circle cx="${x}" cy="158" r="5" fill="#0284c7" stroke="#0f172a" stroke-width="1.4"/>`;
    ticks += `<text x="${x}" y="176" text-anchor="middle" font-size="8.2" font-weight="bold" fill="#0f172a">${s}</text>`;
  });

  const balls: string[] = [
    ...Array(merah).fill('#ef4444'),
    ...Array(biru).fill('#3b82f6'),
    ...Array(kuning).fill('#facc15')
  ].slice(0, 12);

  let bagBalls = '';
  balls.forEach((color, idx) => {
    const c = idx % 6;
    const r = Math.floor(idx / 6);
    bagBalls += `<circle cx="${132 + c * 28}" cy="${90 + r * 24}" r="10" fill="${color}" stroke="#0f172a" stroke-width="1.5"/>`;
  });

  const content = `
    ${svgHeader({ title: 'Skala Peluang Kejadian (SD)', subtitle: 'Amati isi kantong kelereng dan tentukan skala peluangnya', badge: 'PELUANG FASE C', cx: 210, startY: 12 })}
    <rect x="106" y="68" width="208" height="64" rx="14" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
    ${bagBalls}
    <text x="58" y="96" text-anchor="middle" font-size="9" font-weight="bold" fill="#dc2626">Merah: ${merah}</text>
    <text x="58" y="114" text-anchor="middle" font-size="9" font-weight="bold" fill="#2563eb">Biru: ${biru}</text>
    <text x="362" y="104" text-anchor="middle" font-size="9" font-weight="bold" fill="#ca8a04">Kuning: ${kuning}</text>
    ${ticks}
    ${svgBottomPrompt(`Tentukan posisi skala peluang [${label}] pengambilan kelereng secara acak!`, 420, 208)}
  `;

  return svgCanvas({ width: 420, height: 230, title: 'Skala Peluang SD', desc: 'Skala peluang kualitatif Kurikulum Merdeka Kelas 6 SD', content, ariaId: 'skala-peluang-sd' });
}

// 17. Diagram Pita Rasio / Tape Diagram (Kurikulum Merdeka Kls 6)
export function renderPitaRasioSvg(params: Record<string, any> = {}): string {
  const labelA = String(params.labelA || 'Merah');
  const labelB = String(params.labelB || 'Biru');
  const rasioA = Math.round(safeNum(params.rasioA, 3, 1, 6));
  const rasioB = Math.round(safeNum(params.rasioB, 5, 1, 6));
  const label = String(params.label || 'X');

  const maxR = Math.max(rasioA, rasioB);
  const segW = Math.min(46, Math.floor(270 / maxR));

  const drawBar = (y: number, count: number, fill: string, name: string) => {
    let out = `<text x="92" y="${y + 18}" text-anchor="end" font-size="11" font-weight="bold" fill="#0f172a">${escapeXml(name)}</text>`;
    for (let i = 0; i < count; i++) {
      out += `<rect x="${104 + i * segW}" y="${y}" width="${segW}" height="28" fill="${fill}" stroke="#0f172a" stroke-width="1.8"/>`;
    }
    return out;
  };

  const content = `
    ${svgHeader({ title: 'Diagram Pita Rasio (Perbandingan)', subtitle: 'Setiap kotak memiliki nilai bagian yang sama besar', badge: 'RASIO FASE C', cx: 210, startY: 12 })}
    ${drawBar(76, rasioA, '#38bdf8', labelA)}
    ${drawBar(124, rasioB, '#fbbf24', labelB)}
    <text x="210" y="176" text-anchor="middle" font-size="11" font-weight="bold" fill="#0f172a">Rasio ${escapeXml(labelA)} : ${escapeXml(labelB)} = [${escapeXml(label)}]</text>
    ${svgBottomPrompt('Gunakan diagram pita di atas untuk menentukan rasio atau jumlah benda!', 420, 208)}
  `;

  return svgCanvas({ width: 420, height: 230, title: 'Diagram Pita Rasio', desc: 'Tape diagram perbandingan dan rasio senilai SD kelas 6', content, ariaId: 'pita-rasio' });
}

// 18. Segitiga Rumus JKW (Jarak-Kecepatan-Waktu) & VDW (Debit)
export function renderSegitigaJkwVdwSvg(params: Record<string, any> = {}): string {
  const mode = String(params.mode || 'jkw').toLowerCase();
  const isDebit = mode === 'vdw' || mode === 'debit';
  const top = isDebit ? 'Volume (V)' : 'Jarak (J)';
  const left = isDebit ? 'Debit (D)' : 'Kecepatan (K)';
  const right = 'Waktu (W)';
  const target = String(params.target || 'kanan').toLowerCase();
  const label = String(params.label || 'X');

  const topTxt = target === 'atas' ? `[${label}]` : top;
  const leftTxt = target === 'kiri' ? `[${label}]` : left;
  const rightTxt = target === 'kanan' ? `[${label}]` : right;

  const content = `
    ${svgHeader({ title: isDebit ? 'Segitiga Rumus Debit (V-D-W)' : 'Segitiga Rumus Kecepatan (J-K-W)', subtitle: 'Hubungan jarak/volume, kecepatan/debit, dan waktu tempuh', badge: 'PENGUKURAN FASE C', cx: 200, startY: 12 })}
    <polygon points="200,66 106,184 294,184" fill="#f0f9ff" stroke="#0f172a" stroke-width="2.5"/>
    <line x1="153" y1="125" x2="247" y2="125" stroke="#0f172a" stroke-width="2.2"/>
    <line x1="200" y1="125" x2="200" y2="184" stroke="#0f172a" stroke-width="2.2"/>

    <text x="200" y="110" text-anchor="middle" font-size="11.5" font-weight="bold" fill="${target === 'atas' ? '#be123c' : '#0f172a'}">${escapeXml(topTxt)}</text>
    <text x="156" y="164" text-anchor="middle" font-size="10.5" font-weight="bold" fill="${target === 'kiri' ? '#be123c' : '#0f172a'}">${escapeXml(leftTxt)}</text>
    <text x="244" y="164" text-anchor="middle" font-size="10.5" font-weight="bold" fill="${target === 'kanan' ? '#be123c' : '#0f172a'}">${escapeXml(rightTxt)}</text>

    ${svgBottomPrompt(`Tentukan besaran atau rumus yang tepat untuk posisi [${label}]!`, 400, 214)}
  `;

  return svgCanvas({ width: 400, height: 236, title: 'Segitiga Rumus JKW / VDW', desc: 'Visualisasi segitiga rumus kecepatan atau debit untuk SD', content, ariaId: 'segitiga-jkw-vdw' });
}

// 19. Denah Rute Jalan & Sekolah 2D
export function renderDenahRuteSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'sekolah').toLowerCase();
  const label = String(params.label || 'X');

  const box = (x: number, y: number, w: number, h: number, name: string, key: string, fill: string) => {
    const isT = target === key;
    return `
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${isT ? '#fee2e2' : fill}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.6'}"/>
      <text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : escapeXml(name)}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: 'Denah Rute Lingkungan Sekolah', subtitle: 'Gunakan arah mata angin untuk membaca letak bangunan', badge: 'DENAH & ARAH SD', cx: 210, startY: 12 })}
    <!-- Roads -->
    <rect x="24" y="114" width="372" height="22" fill="#e2e8f0" stroke="#64748b" stroke-width="1"/>
    <rect x="192" y="64" width="24" height="122" fill="#e2e8f0" stroke="#64748b" stroke-width="1"/>
    <text x="108" y="128" text-anchor="middle" font-size="8.5" font-weight="700" fill="#334155">Jl. Merdeka</text>
    <text x="314" y="128" text-anchor="middle" font-size="8.5" font-weight="700" fill="#334155">Jl. Kartini</text>

    ${box(38, 70, 128, 34, 'SDN Nusantara', 'sekolah', '#dbeafe')}
    ${box(234, 70, 118, 34, 'Puskesmas', 'puskesmas', '#dcfce7')}
    ${box(38, 146, 128, 34, 'Rumah Budi', 'rumah', '#fef3c7')}
    ${box(234, 146, 118, 34, 'Pasar Desa', 'pasar', '#fce7f3')}

    <!-- Mini Kompas -->
    <circle cx="382" cy="86" r="16" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
    <text x="382" y="81" text-anchor="middle" font-size="8.5" font-weight="bold" fill="#e11d48">U</text>
    <line x1="382" y1="84" x2="382" y2="96" stroke="#0f172a" stroke-width="1.5"/>

    ${svgBottomPrompt('Tentukan arah mata angin atau rute perjalanan menuju lokasi tujuan!', 420, 210)}
  `;

  return svgCanvas({ width: 420, height: 232, title: 'Denah Rute Lingkungan Sekolah', desc: 'Denah jalan dan fasilitas umum sederhana untuk SD', content, ariaId: 'denah-rute-sd' });
}

// 20. Daftar Harga Kantin / Struk Belanja SD (ANBK Numerasi)
export function renderDaftarHargaKantinSvg(params: Record<string, any> = {}): string {
  const items = Array.isArray(params.items) && params.items.length > 0
    ? params.items.slice(0, 4)
    : [
        { nama: 'Buku Tulis', harga: 'Rp4.500' },
        { nama: 'Pensil 2B', harga: 'Rp2.500' },
        { nama: 'Penghapus', harga: 'Rp1.500' },
        { nama: 'Penggaris', harga: 'Rp3.000' }
      ];
  const judul = String(params.judul || 'Daftar Harga Koperasi Sekolah');

  let rows = '';
  items.forEach((it: any, idx: number) => {
    const y = 96 + idx * 24;
    rows += `<rect x="52" y="${y - 16}" width="316" height="24" fill="${idx % 2 === 0 ? '#f8fafc' : '#ffffff'}" stroke="#cbd5e1" stroke-width="1"/>`;
    rows += `<text x="66" y="${y}" font-size="10.5" font-weight="600" fill="#0f172a">${escapeXml(String(it.nama || `Barang ${idx + 1}`))}</text>`;
    rows += `<text x="354" y="${y}" text-anchor="end" font-size="10.5" font-weight="bold" fill="#0369a1">${escapeXml(String(it.harga || 'Rp2.000'))}</text>`;
  });

  const content = `
    ${svgHeader({ title: judul, subtitle: 'Perhatikan daftar harga barang berikut untuk menghitung belanja', badge: 'NUMERASI UANG SD', cx: 210, startY: 12 })}
    <rect x="52" y="60" width="316" height="20" fill="#0f172a"/>
    <text x="66" y="74" font-size="9.5" font-weight="bold" fill="#ffffff">Nama Barang</text>
    <text x="354" y="74" text-anchor="end" font-size="9.5" font-weight="bold" fill="#ffffff">Harga Satuan</text>
    ${rows}
    ${svgBottomPrompt('Hitung total belanja atau uang kembalian sesuai soal cerita!', 420, 210)}
  `;

  return svgCanvas({ width: 420, height: 232, title: judul, desc: 'Tabel daftar harga koperasi atau kantin sekolah untuk numerasi uang SD', content, ariaId: 'daftar-harga-kantin' });
}

// 21. Komparasi 4 Jenis Sudut SD (Lancip, Siku-siku, Tumpul, Lurus)
export function renderJenisSudutSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'tumpul').toLowerCase();
  const label = String(params.label || 'X');

  const drawPanel = (x: number, title: string, key: string, ray2X: number, ray2Y: number, isRight: boolean) => {
    const isT = target === key;
    const vx = x + 22;
    const vy = 136;
    return `
      <rect x="${x}" y="68" width="90" height="106" rx="8" fill="${isT ? '#fee2e2' : '#f8fafc'}" stroke="${isT ? '#e11d48' : '#334155'}" stroke-width="${isT ? '2.2' : '1.4'}"/>
      <line x1="${vx}" y1="${vy}" x2="${vx + 56}" y2="${vy}" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="${vx}" y1="${vy}" x2="${ray2X}" y2="${ray2Y}" stroke="#0284c7" stroke-width="2.4" stroke-linecap="round"/>
      ${isRight ? `<polyline points="${vx + 12},${vy} ${vx + 12},${vy - 12} ${vx},${vy - 12}" fill="none" stroke="#e11d48" stroke-width="1.6"/>` : ''}
      <circle cx="${vx}" cy="${vy}" r="3" fill="#0f172a"/>
      <text x="${x + 45}" y="164" text-anchor="middle" font-size="9.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : title}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: 'Empat Jenis Sudut Dasar', subtitle: 'Kenali sudut lancip, siku-siku, tumpul, dan lurus', badge: 'GEOMETRI FASE B', cx: 210, startY: 12 })}
    ${drawPanel(16, 'Lancip', 'lancip', 70, 96, false)}
    ${drawPanel(114, 'Siku-siku', 'siku', 136, 86, true)}
    ${drawPanel(212, 'Tumpul', 'tumpul', 218, 96, false)}
    ${drawPanel(310, 'Lurus', 'lurus', 314, 136, false)}
    ${svgBottomPrompt(`Sebutkan nama jenis sudut yang ditandai dengan huruf [${label}]!`, 420, 204)}
  `;

  return svgCanvas({ width: 420, height: 226, title: 'Empat Jenis Sudut SD', desc: 'Perbandingan sudut lancip, siku-siku, tumpul, dan lurus', content, ariaId: 'jenis-sudut-sd' });
}

// 22. Operasi Penjumlahan/Pengurangan Pecahan Visual (Mendukung Penyebut Sama & Berbeda)
export function renderOperasiPecahanVisualSvg(params: Record<string, any> = {}): string {
  const penyebut1 = Math.round(safeNum(params.penyebut1 ?? params.penyebut, 6, 2, 12));
  const penyebut2 = Math.round(safeNum(params.penyebut2 ?? params.penyebut, penyebut1, 2, 12));
  const pembilang1 = Math.round(safeNum(params.pembilang1, Math.min(2, penyebut1 - 1), 1, penyebut1));
  const pembilang2 = Math.round(safeNum(params.pembilang2, Math.min(3, penyebut2), 1, penyebut2));
  const op = String(params.operasi || '+') === '-' ? '-' : '+';
  const label = String(params.label || 'X');
  const sama = penyebut1 === penyebut2;

  const drawBar = (x: number, y: number, den: number, filled: number, fillPattern: string) => {
    const w = 132;
    const cw = w / den;
    let out = '';
    for (let i = 0; i < den; i++) {
      out += `<rect x="${(x + i * cw).toFixed(1)}" y="${y}" width="${cw.toFixed(1)}" height="32" fill="${i < filled ? fillPattern : '#ffffff'}" stroke="#0f172a" stroke-width="1.5"/>`;
    }
    return out;
  };

  const defs = `
    <pattern id="pecahanH1" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="#38bdf8"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="#0369a1" stroke-width="1.6"/>
    </pattern>
    <pattern id="pecahanH2" width="6" height="6" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="#fde047"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="#a16207" stroke-width="1.6"/>
    </pattern>
  `;

  const content = `
    ${svgHeader({ title: sama ? 'Operasi Pecahan Berpenyebut Sama' : 'Operasi Pecahan Berpenyebut Berbeda', subtitle: 'Amati dua batang pecahan yang diarsir berikut ini', badge: 'PECAHAN FASE B-C', cx: 210, startY: 12 })}
    ${drawBar(24, 96, penyebut1, pembilang1, 'url(#pecahanH1)')}
    <text x="90" y="148" text-anchor="middle" font-size="10" font-weight="bold" fill="#0f172a">Bagian 1</text>

    <text x="174" y="118" text-anchor="middle" font-size="22" font-weight="bold" fill="#0f172a">${op === '+' ? '+' : '−'}</text>

    ${drawBar(192, 96, penyebut2, pembilang2, 'url(#pecahanH2)')}
    <text x="258" y="148" text-anchor="middle" font-size="10" font-weight="bold" fill="#0f172a">Bagian 2</text>

    <text x="342" y="118" text-anchor="middle" font-size="20" font-weight="bold" fill="#0f172a">=</text>
    <rect x="358" y="96" width="46" height="32" rx="6" fill="#fee2e2" stroke="#e11d48" stroke-width="2" stroke-dasharray="3,2"/>
    <text x="381" y="117" text-anchor="middle" font-size="13" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>

    ${svgBottomPrompt(`Tentukan hasil operasi pecahan yang dinyatakan oleh [${label}]!`, 420, 196)}
  `;

  return svgCanvas({ width: 420, height: 218, title: 'Operasi Pecahan Visual', desc: 'Visualisasi penjumlahan atau pengurangan dua batang pecahan', defs, content, ariaId: 'operasi-pecahan-visual' });
}

// 22b. Perbandingan Dua Pecahan Berdampingan (Batang / Lingkaran — Tanpa Spoiler)
export function renderPerbandinganPecahanSvg(params: Record<string, any> = {}): string {
  const q1 = Math.round(safeNum(params.penyebut1 ?? params.q1, 4, 2, 12));
  const p1 = Math.round(safeNum(params.pembilang1 ?? params.p1, Math.min(3, q1 - 1), 1, q1));
  const q2 = Math.round(safeNum(params.penyebut2 ?? params.q2, 8, 2, 12));
  const p2 = Math.round(safeNum(params.pembilang2 ?? params.p2, Math.min(5, q2 - 1), 1, q2));
  const bentuk = String(params.bentuk || 'batang').toLowerCase();
  const label = String(params.label || '?');

  const defs = `
    <pattern id="cmpHatchA" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="#38bdf8"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="#0369a1" stroke-width="1.6"/>
    </pattern>
    <pattern id="cmpHatchB" width="6" height="6" patternTransform="rotate(-45 0 0)" patternUnits="userSpaceOnUse">
      <rect width="6" height="6" fill="#fbbf24"/>
      <line x1="0" y1="0" x2="0" y2="6" stroke="#b45309" stroke-width="1.6"/>
    </pattern>
  `;

  let body = '';
  if (bentuk === 'lingkaran') {
    const drawPie = (cx: number, cy: number, r: number, den: number, num: number, fill: string) => {
      let out = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>`;
      for (let i = 0; i < den; i++) {
        const a1 = (i * 360 / den - 90) * (Math.PI / 180);
        const a2 = ((i + 1) * 360 / den - 90) * (Math.PI / 180);
        const x1 = cx + r * Math.cos(a1);
        const y1 = cy + r * Math.sin(a1);
        const x2 = cx + r * Math.cos(a2);
        const y2 = cy + r * Math.sin(a2);
        const largeArc = (360 / den) > 180 ? 1 : 0;
        out += `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${i < num ? fill : '#ffffff'}" stroke="#0f172a" stroke-width="1.4"/>`;
      }
      return out;
    };
    body = `
      ${drawPie(108, 118, 44, q1, p1, 'url(#cmpHatchA)')}
      <text x="108" y="178" text-anchor="middle" font-size="11" font-weight="bold" fill="#0f172a">Pecahan A</text>

      <circle cx="210" cy="118" r="20" fill="#fee2e2" stroke="#e11d48" stroke-width="2"/>
      <text x="210" y="123" text-anchor="middle" font-size="14" font-weight="bold" fill="#be123c">${escapeXml(label)}</text>

      ${drawPie(312, 118, 44, q2, p2, 'url(#cmpHatchB)')}
      <text x="312" y="178" text-anchor="middle" font-size="11" font-weight="bold" fill="#0f172a">Pecahan B</text>
    `;
  } else {
    // Stacked equal-length fraction bars (paling akurat secara pedagogis untuk membandingkan ukuran pecahan SD!)
    const drawEqualBar = (x: number, y: number, w: number, den: number, num: number, fill: string, tag: string) => {
      const cw = w / den;
      let out = `<text x="${x - 10}" y="${y + 20}" text-anchor="end" font-size="11" font-weight="bold" fill="#0f172a">${tag}</text>`;
      for (let i = 0; i < den; i++) {
        out += `<rect x="${(x + i * cw).toFixed(1)}" y="${y}" width="${cw.toFixed(1)}" height="30" fill="${i < num ? fill : '#ffffff'}" stroke="#0f172a" stroke-width="1.6"/>`;
      }
      return out;
    };
    body = `
      ${drawEqualBar(92, 76, 256, q1, p1, 'url(#cmpHatchA)', 'Pecahan A')}
      ${drawEqualBar(92, 124, 256, q2, p2, 'url(#cmpHatchB)', 'Pecahan B')}
      <rect x="358" y="96" width="44" height="36" rx="8" fill="#fee2e2" stroke="#e11d48" stroke-width="2"/>
      <text x="380" y="119" text-anchor="middle" font-size="14" font-weight="bold" fill="#be123c">${escapeXml(label)}</text>
      <text x="220" y="176" text-anchor="middle" font-size="9.5" font-weight="600" fill="#475569">Bandingkan panjang daerah yang diarsir antara Pecahan A dan Pecahan B</text>
    `;
  }

  const content = `
    ${svgHeader({ title: 'Perbandingan Dua Pecahan', subtitle: 'Amati luas atau panjang bagian yang diarsir dari kedua pecahan', badge: 'PECAHAN FASE B-C', cx: 210, startY: 12 })}
    ${body}
    ${svgBottomPrompt('Tentukan tanda perbandingan yang tepat (<, >, atau =) untuk kedua pecahan!', 420, 206)}
  `;

  return svgCanvas({ width: 420, height: 228, title: 'Perbandingan Dua Pecahan', desc: 'Visualisasi perbandingan dua pecahan secara proporsional untuk siswa SD', defs, content, ariaId: 'perbandingan-pecahan' });
}
