/**
 * sd-literasi-koding.ts
 * 8 Parametric SVG Visual Stimulus Renderers for Kurikulum Merdeka SD:
 * Bahasa Indonesia, PPKn, Bahasa Inggris, Keselamatan Sekolah, & Koding Unplugged SD.
 */

import { escapeXml } from './types';
import { svgCanvas, svgHeader, svgBottomPrompt } from './svg-primitives';

// 33. Denah Tempat Duduk Kelas SD (Depan, Belakang, Kiri, Kanan)
export function renderDenahKelasSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'B2').toUpperCase();
  const label = String(params.label || 'X');

  const seats = [
    { id: 'A1', nama: 'Ani', r: 0, c: 0 },
    { id: 'A2', nama: 'Budi', r: 0, c: 1 },
    { id: 'A3', nama: 'Citra', r: 0, c: 2 },
    { id: 'B1', nama: 'Dedi', r: 1, c: 0 },
    { id: 'B2', nama: 'Eka', r: 1, c: 1 },
    { id: 'B3', nama: 'Fani', r: 1, c: 2 }
  ];

  let desks = '';
  seats.forEach((s) => {
    const x = 44 + s.c * 116;
    const y = 96 + s.r * 46;
    const isT = s.id === target;
    desks += `
      <rect x="${x}" y="${y}" width="96" height="34" rx="6" fill="${isT ? '#fee2e2' : '#f0f9ff'}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.5'}"/>
      <text x="${x + 48}" y="${y + 21}" text-anchor="middle" font-size="10.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : s.nama}</text>
    `;
  });

  const content = `
    ${svgHeader({ title: 'Denah Tempat Duduk Kelas', subtitle: 'Amati posisi duduk siswa (depan, belakang, sebelah kiri, kanan)', badge: 'LITERASI & POSISI SD', cx: 210, startY: 12 })}
    <rect x="110" y="60" width="200" height="22" rx="4" fill="#1e293b"/>
    <text x="210" y="75" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#ffffff">PAPAN TULIS (DEPAN)</text>
    ${desks}
    ${svgBottomPrompt(`Siapakah siswa yang duduk di meja bertanda [${label}]?`, 420, 206)}
  `;

  return svgCanvas({ width: 420, height: 228, title: 'Denah Tempat Duduk Kelas SD', desc: 'Denah posisi meja siswa di ruang kelas SD', content, ariaId: 'denah-kelas-sd' });
}

// 34. Rambu Keselamatan Sekolah Ramah Anak
export function renderRambuSekolahSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'evakuasi').toLowerCase();
  const label = String(params.label || 'X');

  const card = (x: number, title: string, key: string, bg: string, sym: string) => {
    const isT = target.includes(key);
    return `
      <rect x="${x}" y="68" width="92" height="106" rx="10" fill="${isT ? '#fee2e2' : '#f8fafc'}" stroke="${isT ? '#e11d48' : '#334155'}" stroke-width="${isT ? '2.2' : '1.4'}"/>
      <rect x="${x + 18}" y="80" width="56" height="56" rx="10" fill="${bg}" stroke="#0f172a" stroke-width="1.6"/>
      ${sym}
      <text x="${x + 46}" y="158" text-anchor="middle" font-size="8.8" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : title}</text>
    `;
  };

  const sEvak = `<text x="62" y="114" text-anchor="middle" font-size="16" font-weight="bold" fill="#ffffff">EXIT →</text>`;
  const sKumpul = `<circle cx="160" cy="108" r="14" fill="none" stroke="#ffffff" stroke-width="2.4"/><circle cx="160" cy="108" r="5" fill="#ffffff"/>`;
  const sCuci = `<circle cx="258" cy="104" r="10" fill="#ffffff"/><path d="M 248 118 Q 258 126 268 118" fill="none" stroke="#ffffff" stroke-width="2.5"/>`;
  const sLarang = `<circle cx="356" cy="108" r="16" fill="#ffffff" stroke="#dc2626" stroke-width="3"/><line x1="345" y1="97" x2="367" y2="119" stroke="#dc2626" stroke-width="3"/>`;

  const content = `
    ${svgHeader({ title: 'Rambu Keselamatan Sekolah', subtitle: 'Kenali arti tanda keselamatan dan kebersihan di lingkungan sekolah', badge: 'KESELAMATAN & PJOK SD', cx: 210, startY: 12 })}
    ${card(16, 'Jalur Evakuasi', 'evakuasi', '#16a34a', sEvak)}
    ${card(114, 'Titik Kumpul', 'kumpul', '#15803d', sKumpul)}
    ${card(212, 'Cuci Tangan', 'cuci', '#0284c7', sCuci)}
    ${card(310, 'Dilarang Berlari', 'lari', '#fee2e2', sLarang)}
    ${svgBottomPrompt(`Apa makna rambu keselamatan sekolah bertanda [${label}]?`, 420, 204)}
  `;

  return svgCanvas({ width: 420, height: 226, title: 'Rambu Keselamatan Sekolah SD', desc: 'Empat simbol keselamatan dan PHBS ramah anak di lingkungan SD', content, ariaId: 'rambu-sekolah-sd' });
}

// 35. Struktur Organisasi Kelas / Pemerintahan Desa (PPKn SD)
export function renderStrukturKelasDesaSvg(params: Record<string, any> = {}): string {
  const mode = String(params.mode || 'kelas').toLowerCase();
  const target = String(params.target || 'bendahara').toLowerCase();
  const label = String(params.label || 'X');

  const isDesa = mode === 'desa';
  const topTitle = isDesa ? 'Kepala Desa' : 'Wali Kelas';
  const midTitle = isDesa ? 'Sekretaris Desa' : 'Ketua Kelas';
  const leftTitle = isDesa ? 'Kaur Keuangan' : 'Sekretaris';
  const rightTitle = isDesa ? 'Kepala Dusun' : 'Bendahara';

  const box = (x: number, y: number, w: number, text: string, key: string, fill: string) => {
    const isT = target.includes(key);
    return `
      <rect x="${x}" y="${y}" width="${w}" height="28" rx="6" fill="${isT ? '#fee2e2' : fill}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.5'}"/>
      <text x="${x + w / 2}" y="${y + 18}" text-anchor="middle" font-size="10" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : text}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: isDesa ? 'Struktur Pemerintahan Desa' : 'Struktur Organisasi Kelas', subtitle: 'Bagan pembagian tugas dan tanggung jawab bersama', badge: 'PPKn FASE B', cx: 210, startY: 12 })}
    ${box(140, 62, 140, topTitle, 'atas', '#dbeafe')}
    <line x1="210" y1="90" x2="210" y2="108" stroke="#0f172a" stroke-width="2"/>
    ${box(140, 108, 140, midTitle, 'ketua', '#dcfce7')}
    <line x1="210" y1="136" x2="210" y2="148" stroke="#0f172a" stroke-width="2"/>
    <line x1="112" y1="148" x2="308" y2="148" stroke="#0f172a" stroke-width="2"/>
    <line x1="112" y1="148" x2="112" y2="158" stroke="#0f172a" stroke-width="2"/>
    <line x1="308" y1="148" x2="308" y2="158" stroke="#0f172a" stroke-width="2"/>
    ${box(42, 158, 140, leftTitle, 'sekretaris', '#fef3c7')}
    ${box(238, 158, 140, rightTitle, 'bendahara', '#fef3c7')}
    ${svgBottomPrompt(`Sebutkan jabatan dan tugas pengurus pada kotak [${label}]!`, 420, 212)}
  `;

  return svgCanvas({ width: 420, height: 234, title: 'Struktur Organisasi Kelas / Desa', desc: 'Bagan struktur organisasi kelas atau pemerintahan desa untuk PPKn SD', content, ariaId: 'struktur-kelas-desa' });
}

// 36. Komponen Poster & Pengumuman Sekolah SD
export function renderPosterPengumumanSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'ajakan').toLowerCase();
  const label = String(params.label || 'X');

  const callout = (y: number, name: string, key: string) => {
    const isT = target.includes(key);
    return `
      <line x1="248" y1="${y}" x2="278" y2="${y}" stroke="${isT ? '#e11d48' : '#334155'}" stroke-width="${isT ? '2' : '1.4'}" stroke-dasharray="3,2"/>
      <rect x="280" y="${y - 12}" width="118" height="24" rx="6" fill="${isT ? '#fee2e2' : '#f8fafc'}" stroke="${isT ? '#e11d48' : '#334155'}" stroke-width="${isT ? '2' : '1.3'}"/>
      <text x="339" y="${y + 4}" text-anchor="middle" font-size="9.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : name}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: 'Bagian-Bagian Poster Sekolah', subtitle: 'Amati susunan teks dan visual pada poster layanan sekolah', badge: 'BAHASA INDONESIA SD', cx: 210, startY: 12 })}
    <rect x="34" y="64" width="212" height="122" rx="8" fill="#fefce8" stroke="#0f172a" stroke-width="2"/>
    <rect x="48" y="74" width="184" height="24" rx="4" fill="#0284c7"/>
    <text x="140" y="90" text-anchor="middle" font-size="10.5" font-weight="bold" fill="#ffffff">HEMAT AIR, HEMAT ENERGI!</text>

    <rect x="58" y="106" width="164" height="36" rx="4" fill="#bae6fd" stroke="#0369a1" stroke-width="1.2"/>
    <text x="140" y="128" text-anchor="middle" font-size="9.5" font-weight="600" fill="#0f172a">Ilustrasi Keran Air Tertutup</text>

    <rect x="48" y="150" width="184" height="26" rx="4" fill="#dcfce7" stroke="#15803d" stroke-width="1.2"/>
    <text x="140" y="167" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#14532d">Ayo tutup keran selesai dipakai!</text>

    ${callout(86, 'Judul Poster', 'judul')}
    ${callout(124, 'Gambar Ilustrasi', 'gambar')}
    ${callout(163, 'Kalimat Ajakan', 'ajakan')}

    ${svgBottomPrompt(`Bagian poster apakah yang ditunjukkan oleh kotak [${label}]?`, 420, 212)}
  `;

  return svgCanvas({ width: 420, height: 234, title: 'Komponen Poster Sekolah SD', desc: 'Identifikasi judul, ilustrasi, dan kalimat ajakan pada poster SD', content, ariaId: 'poster-pengumuman-sd' });
}

// 37. Koding Unplugged SD: Peta Panah Algoritma
export function renderKodingPanahSdSvg(params: Record<string, any> = {}): string {
  const label = String(params.label || 'X');
  const polaNum = Math.max(1, Math.min(4, Math.round(Number(params.pola || 1))));
  const presets = [
    { start: [3, 0], goal: [0, 3], walls: [[1, 1], [2, 2]], steps: ['↑', '↑', '→', '→', '↑', '→'], defaultMissing: 5 },
    { start: [0, 0], goal: [3, 3], walls: [[0, 2], [2, 1]], steps: ['↓', '↓', '→', '→', '↓', '→'], defaultMissing: 4 },
    { start: [3, 3], goal: [0, 0], walls: [[2, 2], [1, 1]], steps: ['←', '←', '↑', '↑', '←', '↑'], defaultMissing: 3 },
    { start: [3, 0], goal: [0, 2], walls: [[2, 0], [1, 2]], steps: ['→', '↑', '↑', '↑', '→', '✓'], defaultMissing: 2 },
  ];
  const preset = presets[polaNum - 1] || presets[0];
  const missingIdx = Math.max(1, Math.min(preset.steps.length, Math.round(Number(params.missingStep || preset.defaultMissing)))) - 1;
  const cell = 30;
  const gx = 36;
  const gy = 68;

  let grid = '';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const isWall = preset.walls.some(([wr, wc]) => wr === r && wc === c);
      const isStart = r === preset.start[0] && c === preset.start[1];
      const isGoal = r === preset.goal[0] && c === preset.goal[1];
      const fill = isWall ? '#475569' : isStart ? '#dbeafe' : isGoal ? '#fef08a' : '#ffffff';
      grid += `<rect x="${gx + c * cell}" y="${gy + r * cell}" width="${cell}" height="${cell}" fill="${fill}" stroke="#0f172a" stroke-width="1.4"/>`;
      if (isStart) grid += `<text x="${gx + c * cell + 15}" y="${gy + r * cell + 19}" text-anchor="middle" font-size="9" font-weight="bold" fill="#0369a1">Start</text>`;
      if (isGoal) grid += `<text x="${gx + c * cell + 15}" y="${gy + r * cell + 19}" text-anchor="middle" font-size="9" font-weight="bold" fill="#a16207">Goal</text>`;
    }
  }

  const arrows = preset.steps.map((step, i) => (i === missingIdx ? `[${label}]` : step));
  let seq = '';
  arrows.forEach((a, i) => {
    const ax = 188 + (i % 3) * 68;
    const ay = 86 + Math.floor(i / 3) * 48;
    const isT = a.startsWith('[');
    seq += `<rect x="${ax}" y="${ay}" width="56" height="34" rx="8" fill="${isT ? '#fee2e2' : '#f0fdf4'}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.5'}"/>`;
    seq += `<text x="${ax + 28}" y="${ay + 22}" text-anchor="middle" font-size="14" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${escapeXml(a)}</text>`;
  });

  const content = `
    ${svgHeader({ title: 'Koding Unplugged: Peta Panah Algoritma', subtitle: 'Susun langkah panah dari Start menuju Goal menghindari kotak gelap', badge: `KODING & KA SD • P${polaNum}`, cx: 210, startY: 12 })}
    ${grid}
    <text x="290" y="76" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#334155">Urutan Kode Langkah:</text>
    ${seq}
    ${svgBottomPrompt(`Arah panah apakah yang tepat untuk mengisi langkah [${label}]?`, 420, 212)}
  `;

  return svgCanvas({ width: 420, height: 234, title: 'Koding Panah Unplugged SD', desc: 'Grid algoritma panah arah untuk pelajaran Koding dan KA SD', content, ariaId: 'koding-panah-sd' });
}

// 38. Koding Unplugged SD: Dekomposisi Langkah Kegiatan Harian
export function renderDekomposisiKodingSdSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'step3').toLowerCase();
  const label = String(params.label || 'X');

  const steps = [
    { k: 'step1', n: '1', t: 'Siapkan gelas', sub: '& teh celup' },
    { k: 'step2', n: '2', t: 'Tuang air', sub: 'hangat' },
    { k: 'step3', n: '3', t: 'Tambahkan gula', sub: 'secukupnya' },
    { k: 'step4', n: '4', t: 'Aduk merata', sub: 'siap minum' }
  ];

  let flow = '';
  steps.forEach((st, i) => {
    const x = 16 + i * 100;
    const isT = target.includes(st.k);
    flow += `
      <rect x="${x}" y="82" width="88" height="80" rx="10" fill="${isT ? '#fee2e2' : '#f0f9ff'}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.5'}"/>
      <circle cx="${x + 44}" cy="98" r="10" fill="${isT ? '#e11d48' : '#0284c7'}"/>
      <text x="${x + 44}" y="102" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#ffffff">${st.n}</text>
      <text x="${x + 44}" y="126" text-anchor="middle" font-size="9" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : escapeXml(st.t)}</text>
      <text x="${x + 44}" y="144" text-anchor="middle" font-size="8.2" fill="#475569">${isT ? '...' : escapeXml(st.sub)}</text>
    `;
    if (i < 3) {
      flow += `<line x1="${x + 89}" y1="122" x2="${x + 98}" y2="122" stroke="#0f172a" stroke-width="2"/>`;
    }
  });

  const content = `
    ${svgHeader({ title: 'Berpikir Komputasional: Dekomposisi', subtitle: 'Memecah kegiatan menjadi urutan langkah kecil yang logis', badge: 'KODING & KA SD', cx: 210, startY: 12 })}
    ${flow}
    ${svgBottomPrompt(`Langkah urutan apakah yang tepat untuk melengkapi kotak [${label}]?`, 420, 200)}
  `;

  return svgCanvas({ width: 420, height: 222, title: 'Dekomposisi Koding SD', desc: 'Urutan langkah dekomposisi berpikir komputasional SD', content, ariaId: 'dekomposisi-koding-sd' });
}

// 39. Tabel Jadwal Pelajaran / Piket Kelas SD
export function renderJadwalPiketSdSvg(params: Record<string, any> = {}): string {
  const targetHari = String(params.targetHari || 'Rabu').toLowerCase();
  const label = String(params.label || 'X');

  const rows = [
    { hari: 'Senin', petugas: 'Ani, Budi, Candra' },
    { hari: 'Selasa', petugas: 'Dina, Eko, Fajar' },
    { hari: 'Rabu', petugas: 'Gita, Hadi, Intan' },
    { hari: 'Kamis', petugas: 'Joko, Kiki, Lina' }
  ];

  let body = '';
  rows.forEach((r, idx) => {
    const y = 98 + idx * 24;
    const isT = r.hari.toLowerCase() === targetHari;
    body += `<rect x="44" y="${y - 16}" width="332" height="24" fill="${isT ? '#fee2e2' : (idx % 2 === 0 ? '#f8fafc' : '#ffffff')}" stroke="#cbd5e1" stroke-width="1"/>`;
    body += `<text x="64" y="${y}" font-size="10" font-weight="bold" fill="#0f172a">${r.hari}</text>`;
    body += `<text x="160" y="${y}" font-size="10" font-weight="${isT ? 'bold' : '500'}" fill="${isT ? '#be123c' : '#334155'}">${isT ? `[${escapeXml(label)}]` : r.petugas}</text>`;
  });

  const content = `
    ${svgHeader({ title: 'Tabel Jadwal Piket Kelas SD', subtitle: 'Bacalah informasi tabel jadwal tugas kebersihan kelas berikut', badge: 'LITERASI TABEL SD', cx: 210, startY: 12 })}
    <rect x="44" y="62" width="332" height="20" fill="#0f172a"/>
    <text x="64" y="76" font-size="9.5" font-weight="bold" fill="#ffffff">Hari</text>
    <text x="160" y="76" font-size="9.5" font-weight="bold" fill="#ffffff">Petugas Piket</text>
    ${body}
    ${svgBottomPrompt('Gunakan tabel jadwal di atas untuk menjawab pertanyaan literasi!', 420, 212)}
  `;

  return svgCanvas({ width: 420, height: 234, title: 'Tabel Jadwal Piket Kelas SD', desc: 'Stimulus tabel jadwal piket kelas untuk membaca informasi SD', content, ariaId: 'jadwal-piket-sd' });
}

// 40. Denah Ruangan Rumah (Bahasa Inggris SD - Rooms in a House)
export function renderDenahRumahEnglishSvg(params: Record<string, any> = {}): string {
  const target = String(params.target || 'kitchen').toLowerCase();
  const label = String(params.label || 'X');

  const room = (x: number, y: number, w: number, h: number, title: string, key: string, fill: string, hint: string) => {
    const isT = target.includes(key);
    return `
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${isT ? '#fee2e2' : fill}" stroke="${isT ? '#e11d48' : '#0f172a'}" stroke-width="${isT ? '2.2' : '1.8'}"/>
      <text x="${x + w / 2}" y="${y + h / 2 - 2}" text-anchor="middle" font-size="10.5" font-weight="bold" fill="${isT ? '#be123c' : '#0f172a'}">${isT ? `[${escapeXml(label)}]` : escapeXml(title)}</text>
      <text x="${x + w / 2}" y="${y + h / 2 + 14}" text-anchor="middle" font-size="8.2" fill="#475569">${escapeXml(hint)}</text>
    `;
  };

  const content = `
    ${svgHeader({ title: 'Rooms in a House (Denah Rumah)', subtitle: 'Identify each room in English based on its position and function', badge: 'ENGLISH FOR SD', cx: 210, startY: 12 })}
    ${room(46, 66, 164, 58, 'Living Room', 'living', '#dbeafe', 'Sofa & TV')}
    ${room(210, 66, 164, 58, 'Bedroom', 'bedroom', '#fef3c7', 'Bed & Pillow')}
    ${room(46, 124, 164, 58, 'Kitchen', 'kitchen', '#dcfce7', 'Stove & Pan')}
    ${room(210, 124, 164, 58, 'Bathroom', 'bathroom', '#e0e7ff', 'Shower & Soap')}
    ${svgBottomPrompt(`What is the name of the room marked [${label}] in English?`, 420, 210)}
  `;

  return svgCanvas({ width: 420, height: 232, title: 'Rooms in a House', desc: 'Floor plan of four common rooms for elementary English vocabulary', content, ariaId: 'denah-rumah-english' });
}
