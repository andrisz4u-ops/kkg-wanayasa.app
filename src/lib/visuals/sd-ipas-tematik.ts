/**
 * sd-ipas-tematik.ts
 * 10 Parametric SVG Visual Stimulus Renderers for Kurikulum Merdeka IPAS SD (Fase B-C, Kelas 3-6)
 * Crisp high-contrast diagrams with clear labels (B&W photocopy friendly, zero text overlaps).
 */

import { escapeXml } from './types';
import { svgCanvas, svgHeader, svgBottomPrompt } from './svg-primitives';

// 23. Bagian Tubuh Tumbuhan Makro SD
export function renderBagianTumbuhanSdSvg(params: Record<string, any> = {}): string {
  const pointer = String(params.pointer || 'daun').toLowerCase();
  const label = String(params.label || 'X');

  const parts: Array<{ key: string; name: string; x: number; y: number; lx: number; ly: number }> = [
    { key: 'bunga', name: 'Bunga', x: 205, y: 74, lx: 324, ly: 76 },
    { key: 'buah', name: 'Buah & Biji', x: 175, y: 102, lx: 84, ly: 96 },
    { key: 'daun', name: 'Daun', x: 244, y: 112, lx: 324, ly: 114 },
    { key: 'batang', name: 'Batang', x: 205, y: 136, lx: 84, ly: 138 },
    { key: 'akar', name: 'Akar', x: 205, y: 172, lx: 324, ly: 172 }
  ];

  let labelsSvg = '';
  parts.forEach((p) => {
    const isT = pointer.includes(p.key);
    labelsSvg += `<line x1="${p.x}" y1="${p.y}" x2="${p.lx > 205 ? p.lx - 38 : p.lx + 38}" y2="${p.ly}" stroke="${isT ? '#e11d48' : '#475569'}" stroke-width="${isT ? '2' : '1.3'}" stroke-dasharray="3,2"/>`;
    if (isT) {
      labelsSvg += `<circle cx="${p.lx}" cy="${p.ly}" r="13" fill="#e11d48" stroke="#ffffff" stroke-width="2"/><text x="${p.lx}" y="${p.ly + 4}" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#ffffff">[${escapeXml(label)}]</text>`;
    } else {
      labelsSvg += `<rect x="${p.lx - 38}" y="${p.ly - 11}" width="76" height="22" rx="6" fill="#f8fafc" stroke="#334155" stroke-width="1.2"/>`;
      labelsSvg += `<text x="${p.lx}" y="${p.ly + 4}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0f172a">${escapeXml(p.name)}</text>`;
    }
  });

  const content = `
    ${svgHeader({ title: 'Bagian Tubuh Tumbuhan', subtitle: 'Amati struktur utama tumbuhan dan fungsinya', badge: 'IPAS FASE B', cx: 210, startY: 12 })}
    <!-- Soil line -->
    <rect x="140" y="156" width="130" height="32" rx="6" fill="#fef3c7" stroke="#92400e" stroke-width="1.3"/>
    <!-- Roots -->
    <path d="M 205 156 L 205 182 M 205 162 L 182 178 M 205 165 L 228 180 M 205 170 L 190 183" fill="none" stroke="#78350f" stroke-width="2.2" stroke-linecap="round"/>
    <!-- Stem -->
    <rect x="200" y="84" width="10" height="72" rx="3" fill="#65a30d" stroke="#0f172a" stroke-width="1.4"/>
    <!-- Leaves -->
    <ellipse cx="234" cy="112" rx="26" ry="11" transform="rotate(-18 234 112)" fill="#4ade80" stroke="#0f172a" stroke-width="1.5"/>
    <ellipse cx="178" cy="124" rx="22" ry="10" transform="rotate(20 178 124)" fill="#4ade80" stroke="#0f172a" stroke-width="1.5"/>
    <!-- Fruit -->
    <circle cx="176" cy="100" r="10" fill="#fb923c" stroke="#0f172a" stroke-width="1.5"/>
    <!-- Flower -->
    <circle cx="205" cy="74" r="11" fill="#fde047" stroke="#0f172a" stroke-width="1.5"/>
    <circle cx="205" cy="74" r="5" fill="#f97316"/>
    ${labelsSvg}
    ${svgBottomPrompt(`Sebutkan nama dan fungsi bagian tumbuhan bertanda [${label}]!`, 420, 214)}
  `;

  return svgCanvas({ width: 420, height: 236, title: 'Bagian Tubuh Tumbuhan SD', desc: 'Struktur makro akar, batang, daun, bunga, dan buah untuk IPAS SD', content, ariaId: 'bagian-tumbuhan-sd' });
}

// 24. Proses Fotosintesis Tumbuhan SD
export function renderFotosintesisSdSvg(params: Record<string, any> = {}): string {
  const pointer = String(params.pointer || 'oksigen').toLowerCase();
  const label = String(params.label || 'X');

  const node = (cx: number, cy: number, title: string, key: string, fill: string) => {
    const isT = pointer.includes(key);
    if (isT) {
      return `
        <rect x="${cx - 48}" y="${cy - 15}" width="96" height="30" rx="8" fill="#fee2e2" stroke="#e11d48" stroke-width="2.2"/>
        <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="12" font-weight="bold" fill="#be123c">[${escapeXml(label)}]</text>
      `;
    }
    return `
      <rect x="${cx - 48}" y="${cy - 15}" width="96" height="30" rx="8" fill="${fill}" stroke="#0f172a" stroke-width="1.4"/>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="9" font-weight="bold" fill="#0f172a">${escapeXml(title)}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: 'Proses Fotosintesis Tumbuhan', subtitle: 'Tumbuhan membuat makanan sendiri di daun dengan bantuan cahaya', badge: 'IPAS FASE B', cx: 210, startY: 12 })}
    <!-- Center Leaf -->
    <ellipse cx="210" cy="126" rx="44" ry="26" fill="#4ade80" stroke="#0f172a" stroke-width="2"/>
    <line x1="170" y1="126" x2="250" y2="126" stroke="#166534" stroke-width="1.6"/>
    <text x="210" y="122" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0f172a">Daun</text>
    <text x="210" y="135" text-anchor="middle" font-size="8.2" font-weight="600" fill="#14532d">(Klorofil)</text>

    <!-- Arrows IN -->
    <line x1="122" y1="88" x2="174" y2="112" stroke="#0f172a" stroke-width="2"/>
    <line x1="122" y1="126" x2="162" y2="126" stroke="#0f172a" stroke-width="2"/>
    <line x1="122" y1="164" x2="174" y2="140" stroke="#0f172a" stroke-width="2"/>
    <!-- Arrows OUT -->
    <line x1="252" y1="114" x2="298" y2="96" stroke="#0284c7" stroke-width="2.2"/>
    <line x1="252" y1="138" x2="298" y2="156" stroke="#0284c7" stroke-width="2.2"/>

    ${node(72, 84, 'Cahaya Matahari', 'cahaya', '#fef08a')}
    ${node(72, 126, 'Karbon Dioksida', 'co2', '#e2e8f0')}
    ${node(72, 168, 'Air (dari Akar)', 'air', '#bae6fd')}

    ${node(348, 96, 'Oksigen (O2)', 'oksigen', '#dcfce7')}
    ${node(348, 156, 'Karbohidrat', 'glukosa', '#fed7aa')}

    ${svgBottomPrompt(`Unsur atau hasil fotosintesis apakah yang ditandai [${label}]?`, 420, 212)}
  `;

  return svgCanvas({ width: 420, height: 234, title: 'Proses Fotosintesis SD', desc: 'Skema bahan masuk dan hasil proses fotosintesis pada tumbuhan hijau', content, ariaId: 'fotosintesis-sd' });
}

// 25. Jenis Tulang Daun & Akar Tumbuhan SD
export function renderTulangDaunAkarSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'menjari').toLowerCase();
  const label = String(params.label || 'X');

  const card = (x: number, title: string, key: string, graphic: string) => {
    const isT = target.includes(key);
    return `
      <rect x="${x}" y="68" width="92" height="106" rx="8" fill="${isT ? '#fee2e2' : '#f8fafc'}" stroke="${isT ? '#e11d48' : '#334155'}" stroke-width="${isT ? '2.2' : '1.4'}"/>
      ${graphic}
      <text x="${x + 46}" y="164" text-anchor="middle" font-size="9.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : title}</text>
    `;
  };

  const gMenyirip = `<ellipse cx="62" cy="110" rx="22" ry="30" fill="#86efac" stroke="#0f172a" stroke-width="1.5"/>
    <line x1="62" y1="84" x2="62" y2="144" stroke="#14532d" stroke-width="1.6"/>
    <line x1="62" y1="98" x2="48" y2="92" stroke="#14532d" stroke-width="1.2"/><line x1="62" y1="98" x2="76" y2="92" stroke="#14532d" stroke-width="1.2"/>
    <line x1="62" y1="112" x2="44" y2="105" stroke="#14532d" stroke-width="1.2"/><line x1="62" y1="112" x2="80" y2="105" stroke="#14532d" stroke-width="1.2"/>
    <line x1="62" y1="126" x2="48" y2="120" stroke="#14532d" stroke-width="1.2"/><line x1="62" y1="126" x2="76" y2="120" stroke="#14532d" stroke-width="1.2"/>`;

  const gMenjari = `<circle cx="160" cy="110" r="25" fill="#86efac" stroke="#0f172a" stroke-width="1.5"/>
    <line x1="160" y1="132" x2="160" y2="88" stroke="#14532d" stroke-width="1.6"/>
    <line x1="160" y1="132" x2="140" y2="96" stroke="#14532d" stroke-width="1.4"/>
    <line x1="160" y1="132" x2="180" y2="96" stroke="#14532d" stroke-width="1.4"/>
    <line x1="160" y1="132" x2="136" y2="116" stroke="#14532d" stroke-width="1.3"/>
    <line x1="160" y1="132" x2="184" y2="116" stroke="#14532d" stroke-width="1.3"/>`;

  const gMelengkung = `<ellipse cx="258" cy="110" rx="24" ry="28" fill="#86efac" stroke="#0f172a" stroke-width="1.5"/>
    <line x1="258" y1="84" x2="258" y2="138" stroke="#14532d" stroke-width="1.5"/>
    <path d="M 258 136 Q 238 110 258 84" fill="none" stroke="#14532d" stroke-width="1.3"/>
    <path d="M 258 136 Q 278 110 258 84" fill="none" stroke="#14532d" stroke-width="1.3"/>`;

  const gSejajar = `<rect x="342" y="80" width="28" height="60" rx="12" fill="#86efac" stroke="#0f172a" stroke-width="1.5"/>
    <line x1="350" y1="84" x2="350" y2="138" stroke="#14532d" stroke-width="1.2"/>
    <line x1="356" y1="82" x2="356" y2="138" stroke="#14532d" stroke-width="1.5"/>
    <line x1="362" y1="84" x2="362" y2="138" stroke="#14532d" stroke-width="1.2"/>`;

  const content = `
    ${svgHeader({ title: 'Empat Bentuk Tulang Daun', subtitle: 'Kenali pola tulang daun menyirip, menjari, melengkung, dan sejajar', badge: 'IPAS TUMBUHAN SD', cx: 210, startY: 12 })}
    ${card(16, 'Menyirip', 'menyirip', gMenyirip)}
    ${card(114, 'Menjari', 'menjari', gMenjari)}
    ${card(212, 'Melengkung', 'melengkung', gMelengkung)}
    ${card(310, 'Sejajar', 'sejajar', gSejajar)}
    ${svgBottomPrompt(`Tentukan nama jenis tulang daun yang ditandai huruf [${label}]!`, 420, 204)}
  `;

  return svgCanvas({ width: 420, height: 226, title: 'Jenis Tulang Daun SD', desc: 'Empat bentuk tulang daun pada tumbuhan untuk IPAS SD', content, ariaId: 'tulang-daun-akar' });
}

// 26. Pengelompokan Hewan Berdasarkan Makanannya (Herbivora, Karnivora, Omnivora)
export function renderHerbivoraKarnivoraOmnivoraSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'karnivora').toLowerCase();
  const label = String(params.label || 'X');

  const col = (x: number, title: string, key: string, makanan: string, gigi: string, contoh: string, fill: string) => {
    const isT = target.includes(key);
    return `
      <rect x="${x}" y="66" width="122" height="114" rx="10" fill="${isT ? '#fee2e2' : fill}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.5'}"/>
      <text x="${x + 61}" y="86" text-anchor="middle" font-size="11" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : title}</text>
      <line x1="${x + 10}" y1="94" x2="${x + 112}" y2="94" stroke="#64748b" stroke-width="1"/>
      <text x="${x + 61}" y="112" text-anchor="middle" font-size="9" font-weight="700" fill="#334155">${escapeXml(makanan)}</text>
      <text x="${x + 61}" y="134" text-anchor="middle" font-size="8.5" fill="#475569">${escapeXml(gigi)}</text>
      <text x="${x + 61}" y="160" text-anchor="middle" font-size="8.5" font-weight="600" fill="#0f172a">${escapeXml(contoh)}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: 'Kelompok Hewan Berdasarkan Makanan', subtitle: 'Bandingkan jenis makanan dan ciri gigi hewan', badge: 'IPAS EKOSISTEM SD', cx: 210, startY: 12 })}
    ${col(18, 'Herbivora', 'herbivora', 'Pemakan Tumbuhan', 'Gigi seri & geraham', 'Sapi, Kambing, Kelinci', '#dcfce7')}
    ${col(149, 'Karnivora', 'karnivora', 'Pemakan Daging', 'Gigi taring tajam', 'Harimau, Elang, Singa', '#ffedd5')}
    ${col(280, 'Omnivora', 'omnivora', 'Pemakan Segalanya', 'Seri, taring, geraham', 'Ayam, Beruang, Tikus', '#dbeafe')}
    ${svgBottomPrompt(`Kelompok hewan apakah yang ditunjukkan pada kotak [${label}]?`, 420, 208)}
  `;

  return svgCanvas({ width: 420, height: 230, title: 'Herbivora Karnivora Omnivora', desc: 'Klasifikasi hewan berdasarkan jenis makanan dan susunan giginya', content, ariaId: 'herbivora-karnivora-omnivora' });
}

// 27. Daur Hidup Hewan Tanpa Metamorfosis (Ayam / Kucing)
export function renderDaurHidupTanpaMetamorfosisSvg(params: Record<string, any> = {}): string {
  const hewan = String(params.hewan || 'ayam').toLowerCase();
  const pointer = String(params.pointer || 'tahap2').toLowerCase();
  const label = String(params.label || 'X');

  const stages = hewan === 'kucing'
    ? [
        { k: 'tahap1', t: 'Anak Kucing', sub: 'Baru lahir' },
        { k: 'tahap2', t: 'Kucing Muda', sub: 'Tumbuh besar' },
        { k: 'tahap3', t: 'Kucing Dewasa', sub: 'Siap berkembang biak' }
      ]
    : [
        { k: 'tahap1', t: 'Telur Ayam', sub: 'Dierami 21 hari' },
        { k: 'tahap2', t: 'Anak Ayam', sub: 'Bentuk mirip induk' },
        { k: 'tahap3', t: 'Ayam Dewasa', sub: 'Bertelur kembali' }
      ];

  let boxes = '';
  stages.forEach((st, i) => {
    const cx = 76 + i * 134;
    const isT = pointer.includes(st.k) || pointer.includes(st.t.toLowerCase());
    boxes += `
      <rect x="${cx - 52}" y="82" width="104" height="72" rx="12" fill="${isT ? '#fee2e2' : '#fef9c3'}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.6'}"/>
      <text x="${cx}" y="114" text-anchor="middle" font-size="11" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : escapeXml(st.t)}</text>
      <text x="${cx}" y="136" text-anchor="middle" font-size="8.5" fill="#475569">${escapeXml(st.sub)}</text>
    `;
    if (i < 2) {
      boxes += `<line x1="${cx + 54}" y1="118" x2="${cx + 76}" y2="118" stroke="#0f172a" stroke-width="2.2"/>`;
      boxes += `<polygon points="${cx + 80},118 ${cx + 71},112 ${cx + 71},124" fill="#0f172a"/>`;
    }
  });

  const content = `
    ${svgHeader({ title: `Daur Hidup Tanpa Metamorfosis (${hewan === 'kucing' ? 'Kucing' : 'Ayam'})`, subtitle: 'Bentuk tubuh sejak kecil sudah menyerupai induknya', badge: 'DAUR HIDUP SD', cx: 210, startY: 12 })}
    ${boxes}
    <path d="M 344 156 Q 210 186 76 156" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="4,3"/>
    ${svgBottomPrompt(`Identifikasi tahapan daur hidup yang ditandai [${label}]!`, 420, 206)}
  `;

  return svgCanvas({ width: 420, height: 228, title: 'Daur Hidup Tanpa Metamorfosis', desc: 'Siklus hidup hewan tanpa metamorfosis untuk IPAS SD', content, ariaId: 'daur-hidup-tanpa-metamorfosis' });
}

// 28. Pemilahan Sampah 3 Warna (Organik, Anorganik, B3)
export function renderPilahSampahSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'anorganik').toLowerCase();
  const label = String(params.label || 'X');

  const bin = (x: number, title: string, key: string, warna: string, examples: string, fill: string) => {
    const isT = target.includes(key);
    return `
      <rect x="${x + 8}" y="68" width="96" height="14" rx="4" fill="${fill}" stroke="#0f172a" stroke-width="1.6"/>
      <rect x="${x + 14}" y="82" width="84" height="84" rx="6" fill="${isT ? '#fee2e2' : fill}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.4' : '1.6'}"/>
      <text x="${x + 56}" y="114" text-anchor="middle" font-size="10.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : title}</text>
      <text x="${x + 56}" y="134" text-anchor="middle" font-size="8.5" font-weight="600" fill="#334155">${warna}</text>
      <text x="${x + 56}" y="152" text-anchor="middle" font-size="8" fill="#475569">${escapeXml(examples)}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: 'Pemilahan Sampah Sekolah (3 Warna)', subtitle: 'Kenali tempat sampah organik, anorganik, dan bahan berbahaya (B3)', badge: 'IPAS & ADIWIYATA SD', cx: 210, startY: 12 })}
    ${bin(24, 'Organik', 'organik', 'Tempat Hijau', 'Daun, sisa sayur', '#bbf7d0')}
    ${bin(154, 'Anorganik', 'anorganik', 'Tempat Kuning', 'Plastik, botol, kaleng', '#fef08a')}
    ${bin(284, 'Sampah B3', 'b3', 'Tempat Merah', 'Baterai, kaca, obat', '#fecaca')}
    ${svgBottomPrompt(`Jenis sampah apakah yang dimasukkan ke tempat bertanda [${label}]?`, 420, 200)}
  `;

  return svgCanvas({ width: 420, height: 222, title: 'Pemilahan Sampah 3 Warna', desc: 'Tiga kategori tempat sampah hijau organik, kuning anorganik, dan merah B3', content, ariaId: 'pilah-sampah-sd' });
}

// 29. Simbol & Tabel Prakiraan Cuaca Mingguan SD
export function renderPrakiraanCuacaSdSvg(params: Record<string, any> = {}): string {
  const targetHari = String(params.targetHari || 'Rabu').toLowerCase();
  const label = String(params.label || 'X');

  const days = [
    { d: 'Senin', c: 'Cerah', icon: '<circle cx="0" cy="0" r="10" fill="#facc15" stroke="#0f172a" stroke-width="1.5"/>' },
    { d: 'Selasa', c: 'Berawan', icon: '<circle cx="-4" cy="-3" r="7" fill="#facc15" stroke="#0f172a" stroke-width="1.2"/><rect x="-8" y="-1" width="22" height="11" rx="5" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.4"/>' },
    { d: 'Rabu', c: 'Hujan', icon: '<rect x="-12" y="-8" width="24" height="12" rx="6" fill="#94a3b8" stroke="#0f172a" stroke-width="1.4"/><line x1="-6" y1="7" x2="-8" y2="13" stroke="#0284c7" stroke-width="1.6"/><line x1="0" y1="7" x2="-2" y2="13" stroke="#0284c7" stroke-width="1.6"/><line x1="6" y1="7" x2="4" y2="13" stroke="#0284c7" stroke-width="1.6"/>' },
    { d: 'Kamis', c: 'Mendung', icon: '<rect x="-13" y="-6" width="26" height="13" rx="6" fill="#64748b" stroke="#0f172a" stroke-width="1.4"/>' },
    { d: 'Jumat', c: 'Cerah', icon: '<circle cx="0" cy="0" r="10" fill="#facc15" stroke="#0f172a" stroke-width="1.5"/>' }
  ];

  let cards = '';
  days.forEach((item, idx) => {
    const x = 18 + idx * 78;
    const isT = item.d.toLowerCase() === targetHari;
    cards += `
      <rect x="${x}" y="70" width="72" height="102" rx="8" fill="${isT ? '#fee2e2' : '#f8fafc'}" stroke="${isT ? '#e11d48' : '#334155'}" stroke-width="${isT ? '2.2' : '1.4'}"/>
      <text x="${x + 36}" y="88" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0f172a">${item.d}</text>
      <g transform="translate(${x + 36}, 118)">${item.icon}</g>
      <text x="${x + 36}" y="158" text-anchor="middle" font-size="9" font-weight="bold" fill="${isT ? '#be123c' : '#334155'}">${isT ? `[${escapeXml(label)}]` : item.c}</text>
    `;
  });

  const content = `
    ${svgHeader({ title: 'Tabel Prakiraan Cuaca Mingguan', subtitle: 'Amati simbol keadaan cuaca dari hari Senin sampai Jumat', badge: 'CUACA FASE B', cx: 210, startY: 12 })}
    ${cards}
    ${svgBottomPrompt(`Sebutkan keadaan cuaca pada hari bertanda [${label}]!`, 420, 202)}
  `;

  return svgCanvas({ width: 420, height: 224, title: 'Prakiraan Cuaca SD', desc: 'Simbol prakiraan cuaca mingguan cerah, berawan, mendung, dan hujan', content, ariaId: 'prakiraan-cuaca-sd' });
}

// 30. Klasifikasi Sumber Daya Alam (Dapat Diperbarui vs Tidak Dapat Diperbarui)
export function renderBaganSdaSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'tidak_diperbarui').toLowerCase();
  const label = String(params.label || 'X');
  const isLeft = target.includes('dapat') && !target.includes('tidak');

  const content = `
    ${svgHeader({ title: 'Klasifikasi Sumber Daya Alam (SDA)', subtitle: 'Pengelompokan kekayaan alam berdasarkan sifat kelestariannya', badge: 'IPAS & IPS SD', cx: 210, startY: 12 })}
    <rect x="130" y="64" width="160" height="28" rx="8" fill="#0f172a"/>
    <text x="210" y="82" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#ffffff">Sumber Daya Alam</text>

    <line x1="210" y1="92" x2="112" y2="114" stroke="#0f172a" stroke-width="2"/>
    <line x1="210" y1="92" x2="308" y2="114" stroke="#0f172a" stroke-width="2"/>

    <rect x="24" y="114" width="176" height="66" rx="8" fill="${isLeft ? '#fee2e2' : '#dcfce7'}" stroke="${isLeft ? '#e11d48' : '#0f172a'}" stroke-width="${isLeft ? '2.2' : '1.6'}"/>
    <text x="112" y="134" text-anchor="middle" font-size="10" font-weight="bold" fill="${isLeft ? '#be123c' : '#0f172a'}">${isLeft ? `[${escapeXml(label)}]` : 'SDA Dapat Diperbarui'}</text>
    <text x="112" y="154" text-anchor="middle" font-size="8.8" fill="#334155">Air, Angin, Matahari,</text>
    <text x="112" y="168" text-anchor="middle" font-size="8.8" fill="#334155">Tumbuhan, Hewan</text>

    <rect x="220" y="114" width="176" height="66" rx="8" fill="${!isLeft ? '#fee2e2' : '#fef3c7'}" stroke="${!isLeft ? '#e11d48' : '#0f172a'}" stroke-width="${!isLeft ? '2.2' : '1.6'}"/>
    <text x="308" y="134" text-anchor="middle" font-size="10" font-weight="bold" fill="${!isLeft ? '#be123c' : '#0f172a'}">${!isLeft ? `[${escapeXml(label)}]` : 'Tidak Dapat Diperbarui'}</text>
    <text x="308" y="154" text-anchor="middle" font-size="8.8" fill="#334155">Minyak Bumi, Batu Bara,</text>
    <text x="308" y="168" text-anchor="middle" font-size="8.8" fill="#334155">Emas, Gas Alam</text>

    ${svgBottomPrompt(`Identifikasi kelompok SDA dan contohnya pada kotak [${label}]!`, 420, 208)}
  `;

  return svgCanvas({ width: 420, height: 230, title: 'Bagan Sumber Daya Alam SD', desc: 'Klasifikasi SDA dapat diperbarui dan tidak dapat diperbarui', content, ariaId: 'bagan-sda-sd' });
}

// 31. Rotasi Bumi & Terjadinya Siang-Malam Versi SD
export function renderRotasiBumiSdSvg(params: Record<string, any> = {}): string {
  const pointer = String(params.pointer || 'malam').toLowerCase();
  const label = String(params.label || 'X');
  const isSiang = pointer.includes('siang');

  const content = `
    ${svgHeader({ title: 'Rotasi Bumi: Siang dan Malam', subtitle: 'Bumi berputar pada porosnya dari barat ke timur (24 jam)', badge: 'ANTARIKSA FASE C', cx: 210, startY: 12 })}
    <!-- Sun -->
    <circle cx="62" cy="126" r="30" fill="#fde047" stroke="#ca8a04" stroke-width="2.2"/>
    <text x="62" y="130" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#713f12">Matahari</text>

    <!-- Rays -->
    <line x1="100" y1="104" x2="178" y2="104" stroke="#f59e0b" stroke-width="2" stroke-dasharray="5,3"/>
    <line x1="102" y1="126" x2="174" y2="126" stroke="#f59e0b" stroke-width="2" stroke-dasharray="5,3"/>
    <line x1="100" y1="148" x2="178" y2="148" stroke="#f59e0b" stroke-width="2" stroke-dasharray="5,3"/>

    <!-- Earth: left half lit, right half dark -->
    <path d="M 244 82 A 44 44 0 0 0 244 170 Z" fill="#38bdf8" stroke="#0f172a" stroke-width="2"/>
    <path d="M 244 82 A 44 44 0 0 1 244 170 Z" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
    <!-- Axis -->
    <line x1="252" y1="70" x2="236" y2="182" stroke="#e11d48" stroke-width="2" stroke-dasharray="3,2"/>

    <text x="150" y="88" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#0369a1">${isSiang ? `[${escapeXml(label)}]` : 'Bagian Siang'}</text>
    <text x="342" y="128" text-anchor="middle" font-size="10" font-weight="bold" fill="${!isSiang ? '#be123c' : '#0f172a'}">${!isSiang ? `[${escapeXml(label)}]` : 'Bagian Malam'}</text>
    <line x1="278" y1="126" x2="306" y2="126" stroke="#475569" stroke-width="1.5"/>

    ${svgBottomPrompt(`Peristiwa apa yang dialami wilayah bertanda [${label}] akibat rotasi bumi?`, 420, 210)}
  `;

  return svgCanvas({ width: 420, height: 232, title: 'Rotasi Bumi Siang Malam', desc: 'Ilustrasi terjadinya siang dan malam akibat rotasi bumi', content, ariaId: 'rotasi-bumi-sd' });
}

// 32. Sifat Benda Padat, Cair, dan Gas
export function renderSifatBendaWujudSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'cair').toLowerCase();
  const label = String(params.label || 'X');

  const panel = (x: number, title: string, key: string, desc1: string, desc2: string, icon: string) => {
    const isT = target.includes(key);
    return `
      <rect x="${x}" y="66" width="122" height="114" rx="10" fill="${isT ? '#fee2e2' : '#f8fafc'}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.5'}"/>
      <text x="${x + 61}" y="84" text-anchor="middle" font-size="10.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : title}</text>
      ${icon}
      <text x="${x + 61}" y="152" text-anchor="middle" font-size="8.5" font-weight="600" fill="#334155">${desc1}</text>
      <text x="${x + 61}" y="168" text-anchor="middle" font-size="8.5" fill="#475569">${desc2}</text>
    `;
  };

  const iPadat = `<rect x="58" y="96" width="42" height="36" rx="4" fill="#94a3b8" stroke="#0f172a" stroke-width="1.6"/>`;
  const iCair = `<path d="M 186 96 L 192 134 L 228 134 L 234 96" fill="none" stroke="#0f172a" stroke-width="1.8"/><polygon points="190,112 230,112 228,134 192,134" fill="#38bdf8"/>`;
  const iGas = `<ellipse cx="341" cy="112" rx="22" ry="18" fill="#fef08a" stroke="#0f172a" stroke-width="1.6"/><line x1="341" y1="130" x2="341" y2="140" stroke="#0f172a" stroke-width="1.4"/>`;

  const content = `
    ${svgHeader({ title: 'Sifat Wujud Benda (Padat, Cair, Gas)', subtitle: 'Perbandingan bentuk dan volume ketiga wujud zat', badge: 'IPAS ZAT FASE B', cx: 210, startY: 12 })}
    ${panel(18, 'Benda Padat', 'padat', 'Bentuk tetap', 'Volume tetap', iPadat)}
    ${panel(149, 'Benda Cair', 'cair', 'Ikuti wadah', 'Volume tetap', iCair)}
    ${panel(280, 'Benda Gas', 'gas', 'Isi seluruh ruang', 'Volume berubah', iGas)}
    ${svgBottomPrompt(`Wujud benda apakah yang memiliki sifat pada kotak [${label}]?`, 420, 208)}
  `;

  return svgCanvas({ width: 420, height: 230, title: 'Sifat Benda Padat Cair Gas', desc: 'Perbandingan sifat benda padat, cair, dan gas untuk IPAS SD', content, ariaId: 'sifat-benda-wujud' });
}
