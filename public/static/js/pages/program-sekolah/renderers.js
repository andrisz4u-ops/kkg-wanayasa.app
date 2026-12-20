// public/static/js/pages/program-sekolah/renderers.js

const EDITABLE_CLS = 'hover:bg-teal-50/60 focus:bg-amber-50/70 focus:outline-1 focus:outline-teal-500 rounded px-0.5 transition-colors';

const EYD_ITALIC_TERMS_REGEX = /\b(Das\s+Sollen|Das\s+Sein|Experiential\s+Learning|Deep\s+Learning|Community\s+of\s+Practice|Time\s+on\s+Task|Problem-Based\s+Learning|Project-Based\s+Learning|Inquiry-Based\s+Learning|Student-Centered\s+Learning|Mindful\s+Learning|Meaningful\s+Learning|Joyful\s+Learning|Action\s+Plan|Ing\s+Ngarso\s+Sung\s+Tulodo|Ing\s+Madyo\s+Mangun\s+Karso|Tut\s+Wuri\s+Handayani|Tatanen\s+di\s+Bale\s+Atikan|Masantren\s+di\s+Sakola|7\s+Po[eé]\s+Atikan|bullying|parenting|coaching|mentoring|feedback|outcome|baseline|checklist|workshop|mutaba['’]?ah\s+yaumiyah)\b/gi;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

function formatDinasRegion(kota) {
  const cleanKota = String(kota || '').trim();
  if (!cleanKota) return 'DINAS PENDIDIKAN';
  if (/^(kota|kabupaten|kab\.)\s+/i.test(cleanKota)) {
    return `DINAS PENDIDIKAN ${cleanKota.toUpperCase()}`;
  }
  return `DINAS PENDIDIKAN KABUPATEN ${cleanKota.toUpperCase()}`;
}

function stripLeadingListPrefix(text) {
  return String(text ?? '')
    .trim()
    .replace(/^(?:\d+\.\s+|[-•*]\s+|[a-z]\.\s+)/i, '')
    .trim();
}

function stripLeadingSubHeaderPrefix(text) {
  return String(text ?? '')
    .trim()
    .replace(/^[A-Z]\.\s+/, '')
    .trim();
}

function formatAcademicHtml(text) {
  const cleaned = String(text ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
  if (!cleaned) return '';

  const applyEyd = (seg) => {
    const escaped = escapeHtml(seg);
    return escaped.replace(EYD_ITALIC_TERMS_REGEX, '<em>$1</em>');
  };

  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*)/g;
  let result = '';
  let lastIndex = 0;
  let match;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      result += applyEyd(cleaned.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      result += `<strong>${applyEyd(token.slice(2, -2))}</strong>`;
    } else if (token.startsWith('*') && token.endsWith('*')) {
      result += `<em>${escapeHtml(token.slice(1, -1))}</em>`;
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < cleaned.length) {
    result += applyEyd(cleaned.slice(lastIndex));
  }
  return result;
}

/**
 * Parse angka Rupiah dari string seperti "Rp 2.500.000", "Rp 0 / Swadaya", "3.000.000"
 */
export function parseRupiahAmount(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/(?:rp\s*0\b|tanpa\s*biaya|nol\s*rupiah)/i.test(s) && !/[1-9]/.test(s)) return 0;
  const match = s.match(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+)/i);
  if (!match) return null;
  const num = parseInt(match[1].replace(/[.,]/g, ''), 10);
  return Number.isFinite(num) ? num : null;
}

/**
 * Evaluasi kelengkapan & kesiapan dokumen Program Sekolah sebelum dicetak / diunduh DOCX
 */
export function evaluateProgramQuality(data) {
  const meta = data?.metadata || {};
  const isInternal = meta.opsi_pengesahan === 'internal';
  const missingIdentity = [];
  if (!String(meta.nama_sekolah || '').trim()) missingIdentity.push('Nama Sekolah');
  if (!String(meta.kepala_sekolah || '').trim()) missingIdentity.push('Kepala Sekolah');
  if (!String(meta.nip_kepala_sekolah || '').trim()) missingIdentity.push('NIP KS');
  if (!isInternal && !String(meta.pengawas || '').trim()) missingIdentity.push('Pengawas Pembina');

  const chaptersPresent = [
    Boolean(data?.bab_1_pendahuluan?.latar_belakang?.length),
    Boolean(data?.bab_2_kajian_konseptual?.sub_bab?.length || data?.bab_2_kajian_konseptual?.isi?.length),
    Boolean(data?.bab_3_rencana_program?.kegiatan?.length),
    Boolean(data?.bab_4_monitoring_evaluasi?.indikator?.length),
    Boolean(data?.bab_5_penutup?.kesimpulan?.length),
  ].filter(Boolean).length;
  const isPartial = Boolean(data?._generation?.partial);
  const chaptersOk = chaptersPresent === 5 && !isPartial;

  const totalRabStr = data?.bab_3_rencana_program?.total_anggaran || '';
  const totalRabNum = parseRupiahAmount(totalRabStr);
  const paguRaw = String(meta.pagu_anggaran || '').trim();
  const paguNum = parseRupiahAmount(paguRaw);
  let rabStatus = 'ok';
  let rabDetail = totalRabStr ? `Total ${totalRabStr}` : 'RAB terisi';
  if (paguRaw && paguNum !== null && totalRabNum !== null) {
    if (totalRabNum > paguNum) {
      rabStatus = 'warn';
      rabDetail = `${totalRabStr} > Pagu Rp ${paguNum.toLocaleString('id-ID')}`;
    } else {
      rabStatus = 'ok';
      rabDetail = `${totalRabStr} (sesuai pagu)`;
    }
  }

  const actionPlan = Array.isArray(data?.bab_3_rencana_program?.action_plan) ? data.bab_3_rencana_program.action_plan : [];
  const coveredMonths = new Set();
  actionPlan.forEach((row) => {
    if (Array.isArray(row?.bulan)) {
      row.bulan.forEach((m) => {
        const n = Number(m);
        if (n >= 1 && n <= 12) coveredMonths.add(n);
      });
    }
  });
  const planOk = actionPlan.length >= 4 && coveredMonths.size >= 6;

  const checks = [
    {
      id: 'identity',
      label: 'Identitas & Pengesahan',
      ok: missingIdentity.length === 0,
      detail: missingIdentity.length === 0 ? (isInternal ? 'Lengkap (2 TTD)' : 'Lengkap (4 TTD)') : `Belum diisi: ${missingIdentity.join(', ')}`,
      actionLabel: missingIdentity.length > 0 ? 'Lengkapi' : '',
      actionJs: 'window.openProgramIdentityEditor && window.openProgramIdentityEditor()',
    },
    {
      id: 'chapters',
      label: 'Keutuhan Dokumen',
      ok: chaptersOk,
      detail: chaptersOk ? '5/5 BAB Utuh' : `${chaptersPresent}/5 BAB (${isPartial ? 'Draf parsial' : 'Belum lengkap'})`,
    },
    {
      id: 'rab',
      label: 'RAB & Pagu BOSP',
      ok: rabStatus === 'ok',
      detail: rabDetail,
      actionLabel: rabStatus === 'warn' ? 'Revisi BAB III' : '',
      actionJs: "window.regenerateProgramSection && window.regenerateProgramSection('bab3')",
    },
    {
      id: 'action_plan',
      label: 'Matriks 12 Bulan',
      ok: planOk,
      detail: planOk ? `${actionPlan.length} agenda · ${coveredMonths.size}/12 bln` : `${actionPlan.length} agenda (${coveredMonths.size} bln)`,
    },
  ];

  const passedCount = checks.filter((c) => c.ok).length;
  return { checks, passedCount, totalCount: checks.length, ready: passedCount === checks.length };
}

export function renderProgramQualityStrip(data) {
  const { checks, passedCount, totalCount, ready } = evaluateProgramQuality(data);
  return `
    <div id="program-quality-strip" class="no-print print:hidden mb-4 bg-white rounded-2xl border ${ready ? 'border-emerald-200/90' : 'border-amber-200/90'} px-4 py-3 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div class="flex items-center gap-2">
          <span class="w-6 h-6 rounded-lg ${ready ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'} flex items-center justify-center text-xs">
            <i class="fa-solid ${ready ? 'fa-shield-halved' : 'fa-clipboard-check'}"></i>
          </span>
          <span class="text-xs font-bold text-slate-900">Pemeriksaan Kesiapan Cetak &amp; DOCX</span>
        </div>
        <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full ${ready ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'}">
          ${passedCount}/${totalCount} ${ready ? 'Siap Cetak' : 'Perlu Cek'}
        </span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        ${checks.map((chk) => `
          <div class="flex items-start justify-between gap-2 px-3 py-2 rounded-xl border text-[11px] ${chk.ok ? 'bg-slate-50/70 border-slate-200/80 text-slate-700' : 'bg-amber-50/70 border-amber-200/80 text-amber-950'}">
            <div class="min-w-0">
              <div class="font-bold flex items-center gap-1.5">
                <i class="fa-solid ${chk.ok ? 'fa-circle-check text-emerald-600' : 'fa-triangle-exclamation text-amber-600'} text-[11px] shrink-0"></i>
                <span class="truncate">${escapeHtml(chk.label)}</span>
              </div>
              <p class="text-[10px] ${chk.ok ? 'text-slate-500' : 'text-amber-800'} mt-0.5 leading-snug">${escapeHtml(chk.detail)}</p>
            </div>
            ${chk.actionLabel ? `
              <button type="button" onclick="${chk.actionJs}" class="shrink-0 px-2 py-1 rounded-lg bg-white hover:bg-teal-50 text-teal-700 border border-teal-500/20 text-[10px] font-bold transition-colors cursor-pointer">
                ${escapeHtml(chk.actionLabel)}
              </button>
            ` : ''}
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/**
 * Render the complete Program Sekolah canvas preview
 * @param {Object} data - Program data object
 * @param {string} activeTab - 'all' | 'cover' | 'bab' | 'lampiran'
 */
export function renderProgramCanvas(data, activeTab = 'all') {
  if (!data || !data.metadata) {
    return `<div class="p-12 text-center text-slate-400">
      <i class="fa-solid fa-file-circle-question text-4xl mb-3 text-slate-300"></i>
      <p>Data program sekolah belum tersedia.</p>
    </div>`;
  }

  // Khusus Kalender Pendidikan: bukan dokumen program BAB I-V, tampilkan pratinjau khusus spreadsheet Excel
  if (data.metadata?.template_id === 'kalender-sekolah' || data.metadata?.is_excel_only) {
    return renderKaldikExcelCanvas(data, activeTab);
  }

  const meta = data.metadata || {};
  const kota = String(meta.kota || meta.kabupaten || '').trim();
  const tahun = meta.tahun_ajaran ? meta.tahun_ajaran.split('/')[0] : String(new Date().getFullYear());

  const outlineItems = [
    { id: 'doc-sec-cover', label: 'Halaman Sampul', icon: 'fa-book', group: 'cover' },
    { id: 'doc-sec-pengesahan', label: 'Lembar Pengesahan', icon: 'fa-signature', group: 'cover' },
    { id: 'doc-sec-pengantar', label: 'Kata Pengantar', icon: 'fa-quote-left', group: 'cover' },
    { id: 'doc-sec-daftar-isi', label: 'Daftar Isi & Tabel', icon: 'fa-list', group: 'cover' },
    { id: 'doc-sec-bab1', label: 'BAB I Pendahuluan', icon: 'fa-1', group: 'bab' },
    { id: 'doc-sec-bab2', label: 'BAB II Kajian Konseptual', icon: 'fa-2', group: 'bab' },
    { id: 'doc-sec-bab3', label: 'BAB III Rencana & RAB', icon: 'fa-3', group: 'bab' },
    { id: 'doc-sec-bab4', label: 'BAB IV Monev', icon: 'fa-4', group: 'bab' },
    { id: 'doc-sec-bab5', label: 'BAB V Penutup', icon: 'fa-5', group: 'bab' },
    { id: 'doc-sec-pustaka', label: 'Daftar Pustaka', icon: 'fa-bookmark', group: 'bab' },
    { id: 'doc-sec-lampiran', label: 'Lampiran & SK Tim', icon: 'fa-paperclip', group: 'lampiran' },
  ];

  return `
    <div class="program-document-wrapper print:border-0 print:shadow-none">

      ${renderProgramQualityStrip(data)}

      <!-- Mobile/Tablet Compact Filter Tabs (Hanya tampil di layar < lg) -->
      <div class="no-print lg:hidden mb-4 bg-white border border-slate-200/90 rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div class="flex items-center gap-1 overflow-x-auto text-xs font-semibold">
          <button type="button" onclick="window.switchProgramTab('all')"
            class="px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${activeTab === 'all' ? 'bg-teal-600 text-white shadow-xs font-bold' : 'text-slate-600 hover:bg-slate-100'}">
            Lengkap
          </button>
          <button type="button" onclick="window.switchProgramTab('cover')"
            class="px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${activeTab === 'cover' ? 'bg-teal-600 text-white shadow-xs font-bold' : 'text-slate-600 hover:bg-slate-100'}">
            Bagian Awal
          </button>
          <button type="button" onclick="window.switchProgramTab('bab')"
            class="px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${activeTab === 'bab' ? 'bg-teal-600 text-white shadow-xs font-bold' : 'text-slate-600 hover:bg-slate-100'}">
            BAB I–V
          </button>
          <button type="button" onclick="window.switchProgramTab('lampiran')"
            class="px-3 py-1.5 rounded-lg whitespace-nowrap transition-all cursor-pointer ${activeTab === 'lampiran' ? 'bg-teal-600 text-white shadow-xs font-bold' : 'text-slate-600 hover:bg-slate-100'}">
            Lampiran
          </button>
        </div>
        <span class="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
          <i class="fa-solid fa-pen-to-square mr-1"></i>Klik teks untuk edit
        </span>
      </div>

      <!-- Dedicated Document Studio Grid: Left Outline Sidebar (Desktop) + Desk Surface A4 Sheets -->
      <div class="grid grid-cols-1 lg:grid-cols-[236px_minmax(0,1fr)] gap-6 items-start print:block">

        <!-- Left Document Outline Sidebar (Desktop) -->
        <aside id="program-outline-sidebar" class="no-print hidden lg:flex lg:flex-col sticky top-24 bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden max-h-[calc(100vh-7.5rem)]">
          <div class="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
            <div class="flex items-center justify-between gap-2 mb-2.5">
              <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">Navigasi Dokumen</span>
              <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Live Edit</span>
            </div>
            <div class="grid grid-cols-4 gap-1 bg-slate-200/60 p-0.5 rounded-lg text-[10px] font-semibold">
              <button type="button" onclick="window.switchProgramTab('all')" class="py-1 rounded-md transition-all cursor-pointer ${activeTab === 'all' ? 'bg-white text-teal-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}">Semua</button>
              <button type="button" onclick="window.switchProgramTab('cover')" class="py-1 rounded-md transition-all cursor-pointer ${activeTab === 'cover' ? 'bg-white text-teal-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}">Awal</button>
              <button type="button" onclick="window.switchProgramTab('bab')" class="py-1 rounded-md transition-all cursor-pointer ${activeTab === 'bab' ? 'bg-white text-teal-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}">BAB</button>
              <button type="button" onclick="window.switchProgramTab('lampiran')" class="py-1 rounded-md transition-all cursor-pointer ${activeTab === 'lampiran' ? 'bg-white text-teal-700 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}">Lamp</button>
            </div>
          </div>

          <nav class="flex-1 overflow-y-auto p-2 space-y-0.5" aria-label="Kerangka dokumen program">
            ${outlineItems.map((item, idx) => `
              <button type="button" data-target="${item.id}" onclick="window.jumpToProgramSection && window.jumpToProgramSection('${item.id}')"
                class="program-outline-link w-full text-left flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${idx === 0 ? 'bg-teal-50 text-teal-700 font-bold' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}">
                <span class="w-5 h-5 rounded-md bg-slate-100 text-slate-500 flex items-center justify-center text-[10px] shrink-0">
                  <i class="fa-solid ${item.icon}"></i>
                </span>
                <span class="truncate">${item.label}</span>
              </button>
            `).join('')}
          </nav>

          <div class="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500 leading-snug">
            <i class="fa-solid fa-pen-to-square text-emerald-600 mr-1"></i>
            Klik langsung teks pada kertas A4 untuk menyunting.
          </div>
        </aside>

        <!-- Desk Surface hosting Distinct White A4 Paper Sheets -->
        <div class="bg-slate-100/80 border border-slate-200/80 rounded-2xl p-3 sm:p-7 print:bg-white print:border-0 print:p-0">
          <div id="program-canvas-content" class="space-y-7 font-serif text-slate-900 leading-relaxed text-[14px] select-text print:space-y-0"
               style="font-family: 'Times New Roman', Times, serif;">
            
            ${(activeTab === 'all' || activeTab === 'cover') ? renderCoverSection(meta, kota, tahun) : ''}
            ${(activeTab === 'all' || activeTab === 'cover') ? renderPengesahanSection(meta, kota, tahun) : ''}
            ${(activeTab === 'all' || activeTab === 'cover') ? renderKataPengantar(meta, kota, tahun, data.kata_pengantar) : ''}
            ${(activeTab === 'all' || activeTab === 'cover') ? renderDaftarIsi(meta, data) : ''}

            ${(activeTab === 'all' || activeTab === 'bab') ? renderBab1(data.bab_1_pendahuluan) : ''}
            ${(activeTab === 'all' || activeTab === 'bab') ? renderBab2(data.bab_2_kajian_konseptual) : ''}
            ${(activeTab === 'all' || activeTab === 'bab') ? renderBab3(data.bab_3_rencana_program, meta, data) : ''}
            ${(activeTab === 'all' || activeTab === 'bab') ? renderBab4(data.bab_4_monitoring_evaluasi) : ''}
            ${(activeTab === 'all' || activeTab === 'bab') ? renderBab5(data.bab_5_penutup) : ''}
            ${(activeTab === 'all' || activeTab === 'bab') ? renderDaftarPustaka(data) : ''}

            ${(activeTab === 'all' || activeTab === 'lampiran') ? renderLampiran(data, meta, tahun) : ''}

          </div>
        </div>

      </div>
    </div>
  `;
}

// ============================================================================
// KHUSUS KALENDER PENDIDIKAN: FORMAT SPREADSHEET EXCEL (.XLSX) TANPA BAB I-V
// ============================================================================
function escapeKaldikIdentity(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function renderKaldikExcelCanvas(data, activeTab = 'all') {
  const meta = data.metadata || {};
  const spesifik = data.spesifik || {};
  const namaSekolah = escapeKaldikIdentity(meta.nama_sekolah || '[Nama sekolah belum diisi]');
  const kotaValue = String(meta.kabupaten || meta.kota || '').trim();
  const kota = escapeKaldikIdentity(kotaValue);
  const instansi = escapeKaldikIdentity(meta.instansi || 'DINAS PENDIDIKAN');
  const tahunAjaran = escapeKaldikIdentity(meta.tahun_ajaran || '2026/2027');
  const npsn = escapeKaldikIdentity(meta.npsn || '—');
  const alamat = escapeKaldikIdentity(
    meta.alamat_sekolah ||
    meta.alamat ||
    [
      meta.kecamatan ? `Kecamatan ${meta.kecamatan}` : '',
      kotaValue ? (/^(kabupaten|kota)\b/i.test(kotaValue) ? kotaValue : `Kabupaten ${kotaValue}`) : '',
    ].filter(Boolean).join(', ')
  );
  const kepalaSekolah = escapeKaldikIdentity(meta.kepala_sekolah || '[Nama kepala sekolah belum diisi]');
  const nipKs = escapeKaldikIdentity(meta.nip_kepala_sekolah || '—');
  const isPurwakarta = meta.region_profile === 'custom'
    ? false
    : (meta.region_profile === 'purwakarta' || /purwakarta/i.test(kotaValue));
  const rawSistem = String(spesifik.sistemHariSekolah || '5 Hari Kerja (Senin s.d. Jumat)');
  const isFiveDay = !/6\s*hari/i.test(rawSistem);
  const sistemHariLabel = escapeKaldikIdentity(isFiveDay ? '5 Hari Kerja (Senin s.d. Jumat)' : '6 Hari Kerja (Senin s.d. Sabtu)');
  const pemdaHeader = kotaValue
    ? escapeKaldikIdentity(`PEMERINTAH DAERAH ${/^(kabupaten|kota)\b/i.test(kotaValue) ? kotaValue : `KABUPATEN ${kotaValue}`}`)
    : 'PEMERINTAH DAERAH';

  const missingFields = [['nama_sekolah', 'nama sekolah'], ['npsn', 'NPSN'], ['kepala_sekolah', 'nama kepala sekolah'], ['nip_kepala_sekolah', 'NIP kepala sekolah']]
    .filter(([key]) => !String(meta[key] || '').trim()).map(([, label]) => label);

  // Sinkron 100% dengan Single-Source-of-Truth OFFICIAL_KALDIK_EVENTS_2026_2027
  const rawAgendaGasal = [
    { tanggal: '1 – 10 Juli 2026', uraian: 'Libur Akhir Tahun Ajaran 2025/2026' },
    { tanggal: '13 – 17 Juli 2026', uraian: 'Hari Pertama Masuk Sekolah & Masa Pengenalan Lingkungan Sekolah (MPLS) Ramah Anak' },
    ...(isPurwakarta ? [{ tanggal: '20 Juli 2026', uraian: 'Peringatan Hari Jadi Purwakarta (HJP) ke-195 & Kabupaten ke-58' }] : []),
    { tanggal: '14 Agustus 2026', uraian: 'Peringatan Hari Pramuka Nasional ke-65' },
    { tanggal: '17 Agustus 2026', uraian: 'HUT Proklamasi Kemerdekaan Republik Indonesia ke-81' },
    { tanggal: '25 Agustus 2026', uraian: 'Peringatan Maulid Nabi Muhammad saw. (12 Rabiul Awal 1448 H)' },
    ...(isPurwakarta ? [
      { tanggal: '7 September 2026', uraian: 'Peringatan Hari Udara Bersih Internasional (Gerakan TdBA)' },
      { tanggal: '18 September 2026', uraian: 'Peringatan Hari Bambu Sedunia (World Bamboo Day - TdBA)' },
    ] : []),
    { tanggal: '21 – 25 September 2026', uraian: 'Prakiraan Asesmen Sumatif Tengah Semester (STS) Ganjil' },
    { tanggal: '1 Oktober 2026', uraian: 'Peringatan Hari Kesaktian Pancasila' },
    { tanggal: '28 Oktober 2026', uraian: 'Peringatan Hari Sumpah Pemuda ke-98' },
    { tanggal: '10 November 2026', uraian: 'Peringatan Hari Pahlawan Nasional' },
    { tanggal: '25 November 2026', uraian: 'Hari Guru Nasional (HGN) & HUT PGRI ke-81' },
    { tanggal: '30 November – 11 Desember 2026', uraian: 'Penilaian Sumatif Akhir Semester (SAS) Ganjil' },
    { tanggal: '14 – 18 Desember 2026', uraian: 'Pengolahan Nilai, Remedial & Pekan Olahraga/Classmeeting' },
    { tanggal: '21 Desember 2026', uraian: 'Titimangsa Resmi Buku Rapor Semester 1' },
    { tanggal: '22 – 23 Desember 2026', uraian: 'Pembagian Buku Laporan Hasil Belajar (Rapor) Semester 1' },
    { tanggal: '24 – 25 Desember 2026', uraian: 'Hari Raya Natal & Cuti Bersama' },
    { tanggal: '28 Desember 2026 – 8 Januari 2027', uraian: 'Libur Akhir Semester 1 (Ganjil) TP 2026/2027' },
  ];

  const rawAgendaGenap = [
    { tanggal: '1 Januari 2027', uraian: 'Tahun Baru Masehi 2027' },
    { tanggal: '11 Januari 2027', uraian: 'Hari Pertama Masuk KBM Semester 2 (Genap)' },
    { tanggal: '5 Februari 2027', uraian: 'Peringatan Isra Mi\'raj Nabi Muhammad saw. (27 Rajab 1448 H)' },
    { tanggal: '8 – 10 Februari 2027', uraian: 'Prakiraan Libur Awal Ramadhan 1448 H' },
    {
      tanggal: '11 Februari – 5 Maret 2027',
      uraian: isPurwakarta
        ? 'Program Pembiasaan Karakter "Masantren di Sakola" Ramadhan 1448 H'
        : 'Program Pembiasaan Karakter & Pesantren Kilat Ramadhan 1448 H',
    },
    { tanggal: '8 – 12 Maret 2027', uraian: 'Prakiraan Libur Hari Raya Idul Fitri 1448 H & Hari Suci Nyepi' },
    { tanggal: '22 – 26 Maret 2027', uraian: 'Prakiraan Asesmen Sumatif Tengah Semester (STS) Genap' },
    { tanggal: '21 April 2027', uraian: 'Peringatan Hari Kartini' },
    { tanggal: '1 Mei 2027', uraian: 'Hari Buruh Internasional' },
    { tanggal: '2 Mei 2027', uraian: 'Hari Pendidikan Nasional (Hardiknas)' },
    { tanggal: '6 Mei 2027', uraian: 'Kenaikan Yesus Kristus' },
    { tanggal: '10 – 15 Mei 2027', uraian: 'Penilaian Sumatif Akhir Jenjang (PSAJ) Khusus Kelas 6 SD' },
    { tanggal: '17 Mei 2027', uraian: 'Hari Raya Idul Adha 1448 H (10 Dzulhijjah 1448 H)' },
    { tanggal: '20 Mei 2027', uraian: 'Hari Kebangkitan Nasional / Hari Raya Waisak' },
    { tanggal: '1 Juni 2027', uraian: 'Hari Lahir Pancasila' },
    { tanggal: '7 – 18 Juni 2027', uraian: 'Penilaian Sumatif Akhir Tahun (ASAT) Kenaikan Kelas' },
    { tanggal: '16 Juni 2027', uraian: 'Tahun Baru Islam 1 Muharram 1449 H' },
    { tanggal: '21 – 23 Juni 2027', uraian: 'Pengolahan Nilai & Gelar Karya Pentas Seni Kokurikuler' },
    { tanggal: '24 Juni 2027', uraian: 'Titimangsa Resmi Buku Rapor Semester 2' },
    { tanggal: '25 Juni 2027', uraian: 'Pembagian Buku Laporan Hasil Belajar (Rapor) Kenaikan Kelas' },
    { tanggal: '28 Juni – 9 Juli 2027', uraian: 'Libur Akhir Tahun Ajaran 2026/2027' },
  ];

  // Gabungkan agenda kustom pengguna bila diisi di form
  const customLines = String(spesifik.kegiatanKustomTambahan || '')
    .split(/\r?\n|;/)
    .map(l => l.trim())
    .filter(Boolean);
  const customNotes = [
    ...(spesifik.agendaKeagamaan ? [{ label: 'Penyesuaian PHBI / Keagamaan', val: spesifik.agendaKeagamaan }] : []),
    ...(spesifik.agendaPurwakarta ? [{ label: 'Agenda Khas Daerah / Karakter', val: spesifik.agendaPurwakarta }] : []),
    ...customLines.map((line, i) => ({ label: `Agenda Kustom Sekolah #${i + 1}`, val: line })),
  ];

  const agendaGasal = rawAgendaGasal.map((item, idx) => ({ no: idx + 1, ...item }));
  const agendaGenap = rawAgendaGenap.map((item, idx) => ({ no: idx + 1, ...item }));

  return `
    <div class="program-document-wrapper bg-white shadow-xl border border-slate-200/90 rounded-2xl overflow-hidden print:border-0 print:shadow-none">
      
      <!-- Toolbar Navigation Tabs (Khusus Kalender: Tanpa BAB I-V) -->
      <div class="no-print bg-slate-50 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl text-xs font-semibold">
          <button type="button" onclick="window.switchProgramTab('all')" 
            class="px-3.5 py-1.5 rounded-lg transition-all ${activeTab === 'all' ? 'bg-white text-emerald-800 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'}">
            <i class="fa-solid fa-file-excel text-emerald-600 mr-1.5"></i>Pratinjau Spreadsheet
          </button>
          <button type="button" onclick="window.switchProgramTab('tanggal')" 
            class="px-3.5 py-1.5 rounded-lg transition-all ${activeTab === 'tanggal' ? 'bg-white text-emerald-800 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'}">
            <i class="fa-solid fa-calendar-check text-emerald-600 mr-1.5"></i>Tanggal Penting
          </button>
          <button type="button" onclick="window.switchProgramTab('rekap')" 
            class="px-3.5 py-1.5 rounded-lg transition-all ${activeTab === 'rekap' ? 'bg-white text-emerald-800 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'}">
            <i class="fa-solid fa-chart-simple text-emerald-600 mr-1.5"></i>Rekapitulasi HK & HE
          </button>
        </div>

        <div class="flex items-center gap-2 text-xs font-medium">
          <button type="button" onclick="window.downloadKaldikExcel && window.downloadKaldikExcel()"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer">
            <i class="fa-solid fa-file-excel text-sm"></i>
            <span>Unduh Kalender (Excel .xlsx)</span>
          </button>
          <span class="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 px-2.5 py-1.5 rounded-md border border-emerald-200 text-[11px]">
            <i class="fa-solid fa-check-double text-emerald-600"></i> ${sistemHariLabel}
          </span>
        </div>
      </div>

      <!-- Canvas Body (A4 Paper emulation with serif typography & justified alignment) -->
      <div id="program-canvas-content" class="p-8 sm:p-14 font-serif text-slate-900 leading-relaxed text-[14px] bg-white min-h-screen select-text" 
           style="font-family: 'Times New Roman', Times, serif;">
        
        <!-- KOP SURAT RESMI SEKOLAH -->
        <div class="border-b-4 border-double border-slate-900 pb-4 mb-8 text-center">
          <p class="text-xs sm:text-sm font-bold tracking-widest uppercase text-slate-700 leading-tight">${pemdaHeader}</p>
          <p class="text-xs sm:text-sm font-bold tracking-wider uppercase text-slate-700 leading-tight">${instansi}</p>
          <h2 class="text-lg sm:text-xl font-black uppercase tracking-wide text-slate-900 mt-1 leading-snug">${namaSekolah}</h2>
          <p class="text-[11px] sm:text-xs text-slate-600 mt-0.5">${alamat}${alamat ? ' • ' : ''}NPSN: ${npsn}</p>
        </div>

        ${missingFields.length ? `<p role="status" class="no-print mb-4 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">Data belum lengkap: ${missingFields.join(', ')}. Lengkapi atau isi tanda — bila tidak berlaku, lalu tinjau sebelum digunakan sebagai dokumen resmi.</p>` : ''}

        <!-- JUDUL KALENDER PENDIDIKAN -->
        <div class="text-center mb-8">
          <h1 class="text-xl sm:text-2xl font-black uppercase tracking-wide text-slate-900 mb-1">
            KALENDER PENDIDIKAN SATUAN PENDIDIKAN (KPSP)
          </h1>
          <p class="text-sm font-bold text-slate-700">TAHUN AJARAN ${tahunAjaran} • ${sistemHariLabel.toUpperCase()}</p>
          <div class="inline-flex items-center gap-2 mt-2 px-3.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-sans font-semibold">
            <i class="fa-solid fa-file-excel text-emerald-600"></i>
            <span>Format Microsoft Excel (.xlsx) • Acuan Kaldik SD Kemendikdasmen & Dinas Pendidikan (3 Sheet Lengkap)</span>
          </div>
        </div>

        ${customNotes.length > 0 ? `
          <div class="mb-6 p-4 rounded-xl bg-sky-50/70 border border-sky-200 font-sans text-xs">
            <p class="font-bold text-sky-900 mb-2"><i class="fa-solid fa-sliders mr-1.5"></i>Penyesuaian Sistem & Agenda Kustom Sekolah:</p>
            <ul class="space-y-1 text-slate-700 list-disc pl-5">
              <li><strong>Sistem Hari Sekolah:</strong> ${sistemHariLabel}</li>
              ${customNotes.map(n => `<li><strong>${escapeKaldikIdentity(n.label)}:</strong> ${escapeKaldikIdentity(n.val)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        <!-- ELEGANT EXCEL 3-SHEET OVERVIEW SHOWCASE -->
        <div class="no-print mb-8 font-sans">
          <div class="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white p-6 rounded-2xl shadow-md border border-emerald-500/30">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 pb-4 border-b border-white/15">
              <div class="flex items-center gap-3">
                <div class="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 text-2xl shrink-0">
                  <i class="fa-solid fa-file-excel"></i>
                </div>
                <div>
                  <h3 class="font-bold text-white text-base">Spreadsheet Kalender Pendidikan Siap Digunakan</h3>
                  <p class="text-xs text-emerald-200">File telah disesuaikan secara otomatis dengan KOP Surat resmi ${namaSekolah}.</p>
                </div>
              </div>
              <button type="button" onclick="window.downloadKaldikExcel && window.downloadKaldikExcel()"
                      class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-bold text-xs shadow-md transition-all cursor-pointer">
                <i class="fa-solid fa-download"></i>
                <span>Unduh File Excel (.xlsx)</span>
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div class="bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 rounded-xl backdrop-blur-xs transition-all">
                <div class="flex items-center gap-2 mb-1.5">
                  <span class="w-6 h-6 rounded-lg bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center">1</span>
                  <h4 class="font-bold text-xs text-white">Sheet 1: Tanggal Penting</h4>
                </div>
                <p class="text-[11px] text-emerald-100/80 leading-relaxed">
                  Daftar agenda lengkap Semester Gasal & Genap: MPLS, STS/SAS, PSAJ, Libur Semester, Idul Fitri & Ramadhan.
                </p>
              </div>

              <div class="bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 rounded-xl backdrop-blur-xs transition-all">
                <div class="flex items-center gap-2 mb-1.5">
                  <span class="w-6 h-6 rounded-lg bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center">2</span>
                  <h4 class="font-bold text-xs text-white">Sheet 2: Kalender Pendidikan</h4>
                </div>
                <p class="text-[11px] text-emerald-100/80 leading-relaxed">
                  Matriks 12 Bulan Landscape (4x3 grid) dengan header hijau tua (#006600), font kuning tebal, hari Minggu merah, dan kode warna acara.
                </p>
              </div>

              <div class="bg-white/10 hover:bg-white/15 border border-white/10 p-3.5 rounded-xl backdrop-blur-xs transition-all">
                <div class="flex items-center gap-2 mb-1.5">
                  <span class="w-6 h-6 rounded-lg bg-emerald-400 text-slate-950 text-xs font-black flex items-center justify-center">3</span>
                  <h4 class="font-bold text-xs text-white">Sheet 3: Kaldik Portrait</h4>
                </div>
                <p class="text-[11px] text-emerald-100/80 leading-relaxed">
                  Format vertikal 2 kolom per semester dengan statistik Hari Kalender (HK) & Hari Efektif (HE) di bawah tiap bulan.
                </p>
              </div>
            </div>
          </div>
        </div>

        ${(activeTab === 'all' || activeTab === 'tanggal') ? `
          <!-- TABEL TANGGAL PENTING: SEMESTER GASAL -->
          <div class="mb-8">
            <h3 class="font-bold text-sm text-slate-900 uppercase tracking-wide mb-2 pb-1 border-b border-slate-300">
              A. DAFTAR TANGGAL PENTING SEMESTER GASAL (GANJIL) TAHUN AJARAN ${tahunAjaran}
            </h3>
            <div class="overflow-x-auto">
              <table class="w-full text-xs text-left border-collapse border border-slate-400">
                <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-400">
                  <tr>
                    <th class="p-2 border-r border-slate-400 w-10 text-center">No</th>
                    <th class="p-2 border-r border-slate-400 w-48 text-center">Hari / Tanggal</th>
                    <th class="p-2">Uraian Kegiatan / Agenda Pendidikan</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-300">
                  ${agendaGasal.map(item => `
                    <tr class="hover:bg-slate-50">
                      <td class="p-2 border-r border-slate-300 text-center font-mono">${item.no}</td>
                      <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">${item.tanggal}</td>
                      <td class="p-2 text-slate-800">${item.uraian}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- TABEL TANGGAL PENTING: SEMESTER GENAP -->
          <div class="mb-8">
            <h3 class="font-bold text-sm text-slate-900 uppercase tracking-wide mb-2 pb-1 border-b border-slate-300">
              B. DAFTAR TANGGAL PENTING SEMESTER GENAP TAHUN AJARAN ${tahunAjaran}
            </h3>
            <div class="overflow-x-auto">
              <table class="w-full text-xs text-left border-collapse border border-slate-400">
                <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-400">
                  <tr>
                    <th class="p-2 border-r border-slate-400 w-10 text-center">No</th>
                    <th class="p-2 border-r border-slate-400 w-48 text-center">Hari / Tanggal</th>
                    <th class="p-2">Uraian Kegiatan / Agenda Pendidikan</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-300">
                  ${agendaGenap.map(item => `
                    <tr class="hover:bg-slate-50">
                      <td class="p-2 border-r border-slate-300 text-center font-mono">${item.no}</td>
                      <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">${item.tanggal}</td>
                      <td class="p-2 text-slate-800">${item.uraian}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}

        ${(activeTab === 'all' || activeTab === 'rekap') ? `
          <!-- TABEL REKAPITULASI ALOKASI WAKTU (RPE) -->
          <div class="mb-10">
            <h3 class="font-bold text-sm text-slate-900 uppercase tracking-wide mb-2 pb-1 border-b border-slate-300">
              C. REKAPITULASI ALOKASI PEKAN EFEKTIF BELAJAR (RPE)
            </h3>
            <p class="text-xs text-slate-600 mb-3">
              Perhitungan alokasi waktu efektif berdasarkan Permendikdasmen No. 13 Tahun 2025 (Standar Nasional 36 Pekan Efektif per Tahun Ajaran):
            </p>
            <div class="overflow-x-auto">
              <table class="w-full text-xs text-left border-collapse border border-slate-400">
                <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-400">
                  <tr>
                    <th class="p-2 border-r border-slate-400 text-center">Semester</th>
                    <th class="p-2 border-r border-slate-400 text-center">Jumlah Pekan Kalender</th>
                    <th class="p-2 border-r border-slate-400 text-center">Pekan Tidak Efektif</th>
                    <th class="p-2 border-r border-slate-400 text-center font-bold text-emerald-800">Pekan Efektif Belajar</th>
                    <th class="p-2 text-center font-bold text-slate-800">Keterangan Standar</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-300 text-center">
                  <tr>
                    <td class="p-2.5 border-r border-slate-300 font-bold text-slate-900">Semester Gasal (Ganjil)</td>
                    <td class="p-2.5 border-r border-slate-300 font-mono">30 Pekan</td>
                    <td class="p-2.5 border-r border-slate-300 font-mono">12 Pekan</td>
                    <td class="p-2.5 border-r border-slate-300 font-mono font-bold text-emerald-700 bg-emerald-50">18 Pekan</td>
                    <td class="p-2.5 text-slate-600 text-xs">Memenuhi Standar Kurikulum</td>
                  </tr>
                  <tr>
                    <td class="p-2.5 border-r border-slate-300 font-bold text-slate-900">Semester Genap</td>
                    <td class="p-2.5 border-r border-slate-300 font-mono">30 Pekan</td>
                    <td class="p-2.5 border-r border-slate-300 font-mono">12 Pekan</td>
                    <td class="p-2.5 border-r border-slate-300 font-mono font-bold text-emerald-700 bg-emerald-50">18 Pekan</td>
                    <td class="p-2.5 text-slate-600 text-xs">Memenuhi Standar Kurikulum (Kelas 6: 16 Pekan)</td>
                  </tr>
                  <tr class="bg-slate-100 font-bold">
                    <td class="p-2.5 border-r border-slate-400 text-slate-900">Jumlah Total 1 Tahun</td>
                    <td class="p-2.5 border-r border-slate-400 font-mono">60 Pekan</td>
                    <td class="p-2.5 border-r border-slate-400 font-mono">24 Pekan</td>
                    <td class="p-2.5 border-r border-slate-400 font-mono text-emerald-800 bg-emerald-100">36 Pekan Efektif</td>
                    <td class="p-2.5 text-emerald-800">100% Sesuai Standar BSKAP</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}

        <!-- PENGESAHAN RESMI KEPALA SEKOLAH -->
        <div class="mt-12 pt-6 border-t border-slate-300">
          <div class="flex justify-end">
            <div class="w-72 text-center text-xs">
              <p class="text-slate-800 mb-1">${kota}, 13 Juli ${tahunAjaran.split('/')[0] || '2026'}</p>
              <p class="font-bold text-slate-900 mb-16">Mengetahui,<br>Kepala ${namaSekolah}</p>
              <p class="font-bold underline text-slate-900 text-sm">${kepalaSekolah}</p>
              <p class="text-slate-600 mt-0.5">NIP. ${nipKs}</p>
            </div>
          </div>
        </div>

      </div>
    </div>
  `;
}

// 1. COVER SECTION (STANDAR HALAMAN SAMPUL AKADEMIS RESMI — TANPA LABEL LITERAL "COVER")
function renderCoverSection(meta, kota, tahun) {
  const dinasText = formatDinasRegion(kota);
  return `
    <div id="doc-sec-cover" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="text-center max-w-2xl mx-auto pt-8 pb-8">
        
        <!-- Klasifikasi Dokumen Formal -->
        <div class="mb-6">
          <p class="text-xs sm:text-sm font-bold tracking-[0.22em] text-slate-700 uppercase">
            DOKUMEN PROGRAM SATUAN PENDIDIKAN
          </p>
          <div class="w-40 mx-auto mt-3 border-b-4 border-double border-slate-900"></div>
        </div>

        <div class="h-10"></div>

        <!-- Judul Program -->
        <h1 contenteditable="true" data-path="metadata.judul_program" 
            class="text-2xl sm:text-3xl font-bold uppercase tracking-wide text-slate-900 mb-4 leading-snug ${EDITABLE_CLS}">
          ${escapeHtml(meta.judul_program || 'PROGRAM KERJA KOKURIKULER PENGUATAN 8 DIMENSI PROFIL LULUSAN')}
        </h1>

        <!-- Subjudul -->
        <p contenteditable="true" data-path="metadata.subjudul" 
           class="text-base sm:text-lg font-medium text-slate-700 italic mb-6 leading-relaxed ${EDITABLE_CLS}">
          ${escapeHtml(meta.subjudul || 'Panduan Operasional Penumbuhan Karakter dan Budaya Positif Satuan Pendidikan')}
        </p>

        <!-- Tahun Ajaran -->
        <p class="text-lg font-bold text-slate-900 uppercase tracking-wider mb-3">
          TAHUN AJARAN ${escapeHtml(meta.tahun_ajaran || '2025/2026')}
        </p>

        <!-- Fase / Jenjang Sasaran -->
        ${meta.fase_jenjang ? `
          <div class="mb-10">
            <p class="text-xs sm:text-sm font-semibold text-slate-700 tracking-wide uppercase">
              Sasaran: ${escapeHtml(meta.fase_jenjang)}
            </p>
          </div>
        ` : '<div class="h-10"></div>'}

        <div class="h-10"></div>

        <!-- Penyusun Block -->
        <div class="mb-14">
          <p class="text-sm uppercase tracking-widest text-slate-600 mb-2">Disusun Oleh:</p>
          <p contenteditable="true" data-path="metadata.penyusun" class="text-lg font-bold text-slate-900 ${EDITABLE_CLS} inline-block">
            ${escapeHtml(meta.penyusun || 'Tim Pengembang Kurikulum')}
          </p>
          ${meta.nip_penyusun ? `
            <p class="text-sm text-slate-700">NIP. ${escapeHtml(meta.nip_penyusun)}</p>
          ` : ''}
        </div>

        <div class="h-12"></div>

        <!-- Satuan Pendidikan & Instansi -->
        <div class="space-y-1 text-slate-900">
          <p contenteditable="true" data-path="metadata.nama_sekolah" class="text-xl font-bold uppercase ${EDITABLE_CLS} inline-block">
            ${escapeHtml(meta.nama_sekolah || 'SATUAN PENDIDIKAN SEKOLAH DASAR')}
          </p>
          <p class="text-base font-semibold uppercase">
            ${escapeHtml(dinasText)}
          </p>
          <p class="text-base font-bold">
            TAHUN ${escapeHtml(tahun)}
          </p>
        </div>

      </div>
    </div>
  `;
}

// 2. LEMBAR PENGESAHAN
function renderPengesahanSection(meta, kota, tahun) {
  const PLACEHOLDER_DOTS = '...........................................';
  const cleanSigner = (val) => {
    const s = String(val || '').trim();
    if (!s || /^\.{5,}$/.test(s)) return '';
    return s;
  };
  const ksName = cleanSigner(meta.kepala_sekolah);
  const ksNip = meta.nip_kepala_sekolah ? `NIP. ${meta.nip_kepala_sekolah}` : 'NIP. .....................................';
  const penName = cleanSigner(meta.penyusun) || PLACEHOLDER_DOTS;
  const penNip = meta.nip_penyusun ? `NIP. ${meta.nip_penyusun}` : 'NIP. .....................................';
  const pengawasName = cleanSigner(meta.pengawas);
  const pengawasNip = meta.nip_pengawas ? `NIP. ${meta.nip_pengawas}` : 'NIP. .....................................';
  const komiteName = cleanSigner(meta.komite_sekolah);
  const tglPengesahan = meta.tanggal_pengesahan || `Juli ${tahun}`;

  return `
    <div id="doc-sec-pengesahan" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="text-center mb-8">
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">LEMBAR PENGESAHAN</h2>
        <h3 class="text-base font-semibold uppercase text-slate-800 mt-1">${escapeHtml(meta.judul_program || 'PROGRAM KERJA SEKOLAH')}</h3>
      </div>

      <p class="text-justify text-base leading-relaxed mb-6 indent-10">
        Dokumen <strong>${escapeHtml(meta.judul_program || 'Program Kerja')}</strong> Tahun Ajaran ${escapeHtml(meta.tahun_ajaran || '2025/2026')} ini telah disusun dan disepakati bersama oleh tim pengembang kurikulum dan segenap pendidik, serta diperiksa dan disahkan untuk diberlakukan secara resmi di ${escapeHtml(meta.nama_sekolah || 'satuan pendidikan')}.
      </p>

      <div class="flex justify-end text-sm mb-8 text-slate-800">
        <div class="inline-grid grid-cols-[auto_auto_auto] gap-x-2 text-left">
          <span>Ditetapkan di</span><span>:</span><span>${escapeHtml(kota)}</span>
          <span>Pada tanggal</span><span>:</span><span contenteditable="true" data-path="metadata.tanggal_pengesahan" class="${EDITABLE_CLS}">${escapeHtml(tglPengesahan)}</span>
        </div>
      </div>

      ${meta.opsi_pengesahan === 'internal' ? `
        <!-- 2 Kolom Tanda Tangan Internal Satuan Pendidikan -->
        <div class="grid grid-cols-2 gap-8 text-center text-sm pt-4">
          <div>
            <p class="font-medium text-slate-700 mb-20">Penyusun / Koordinator Program,<br>${escapeHtml(meta.jabatan_penyusun || 'Koordinator Program')}</p>
            <p class="font-bold underline text-slate-900">${escapeHtml(penName)}</p>
            <p class="text-xs text-slate-600">${escapeHtml(penNip)}</p>
          </div>

          <div>
            <p class="font-medium text-slate-700 mb-20">Mengesahkan,<br>Kepala ${escapeHtml(meta.nama_sekolah || 'Sekolah')}</p>
            <p contenteditable="true" data-path="metadata.kepala_sekolah" data-placeholder="${PLACEHOLDER_DOTS}" class="font-bold underline text-slate-900 ${EDITABLE_CLS} inline-block min-w-[160px]">${escapeHtml(ksName)}</p>
            <p class="text-xs text-slate-600">${escapeHtml(ksNip)}</p>
          </div>
        </div>
      ` : `
        <!-- 4 Kolom Tanda Tangan Kedinasan Lengkap -->
        <div class="grid grid-cols-2 gap-8 text-center text-sm pt-4">
          <div>
            <p class="font-medium text-slate-700 mb-20">Menyetujui,<br>Ketua Komite Sekolah</p>
            <p contenteditable="true" data-path="metadata.komite_sekolah" data-placeholder="${PLACEHOLDER_DOTS}" class="font-bold underline text-slate-900 ${EDITABLE_CLS} inline-block min-w-[160px]">${escapeHtml(komiteName)}</p>
          </div>

          <div>
            <p class="font-medium text-slate-700 mb-20">Penyusun / Koordinator Program,<br>${escapeHtml(meta.jabatan_penyusun || 'Koordinator Program')}</p>
            <p class="font-bold underline text-slate-900">${escapeHtml(penName)}</p>
            <p class="text-xs text-slate-600">${escapeHtml(penNip)}</p>
          </div>

          <div class="pt-8">
            <p class="font-medium text-slate-700 mb-20">Mengetahui,<br>Pengawas Pembina</p>
            <p contenteditable="true" data-path="metadata.pengawas" data-placeholder="${PLACEHOLDER_DOTS}" class="font-bold underline text-slate-900 ${EDITABLE_CLS} inline-block min-w-[160px]">${escapeHtml(pengawasName)}</p>
            <p class="text-xs text-slate-600">${escapeHtml(pengawasNip)}</p>
          </div>

          <div class="pt-8">
            <p class="font-medium text-slate-700 mb-20">Mengesahkan,<br>Kepala ${escapeHtml(meta.nama_sekolah || 'Sekolah')}</p>
            <p contenteditable="true" data-path="metadata.kepala_sekolah" data-placeholder="${PLACEHOLDER_DOTS}" class="font-bold underline text-slate-900 ${EDITABLE_CLS} inline-block min-w-[160px]">${escapeHtml(ksName)}</p>
            <p class="text-xs text-slate-600">${escapeHtml(ksNip)}</p>
          </div>
        </div>
      `}
    </div>
  `;
}

// 3. KATA PENGANTAR (DINAMIS DARI DATA.KATA_PENGANTAR + FALLBACK INKLUSIF)
function renderKataPengantar(meta, kota, tahun, kataPengantarInput) {
  const customParagraphs = Array.isArray(kataPengantarInput)
    ? kataPengantarInput.filter(Boolean)
    : (typeof kataPengantarInput === 'string' && kataPengantarInput.trim() ? [kataPengantarInput.trim()] : []);

  const paragraphs = customParagraphs.length > 0 ? customParagraphs : [
    `Puji dan syukur senantiasa kita panjatkan ke hadirat Tuhan Yang Maha Esa atas limpahan rahmat dan karunia-Nya sehingga penyusunan Dokumen **${meta.judul_program || 'Program Kerja'}** Tahun Ajaran ${meta.tahun_ajaran || '2025/2026'} di ${meta.nama_sekolah || 'satuan pendidikan'} ini dapat diselesaikan dengan baik dan terencana.`,
    'Dokumen program ini disusun sebagai pedoman operasional terpadu dalam menumbuhkembangkan pembiasaan positif, karakter unggul, serta ketercapaian kompetensi esensial murid. Muatan di dalamnya disusun secara berjenjang, memadukan landasan yuridis formal, kajian teoritis, matriks aksi nyata 12 bulan, hingga sistem evaluasi berkelanjutan.',
    'Ucapan terima kasih dan apresiasi kami sampaikan kepada Kepala Sekolah, dewan guru, pengawas pembina, komite sekolah, dan segenap orang tua/wali murid yang senantiasa berkolaborasi menyukseskan program ini.',
    'Kami menyadari masih terdapat keterbatasan dalam penyusunan dokumen ini. Kritik dan saran konstruktif sangat diharapkan demi penyempurnaan program kerja di masa mendatang.'
  ];

  const tglPengantar = meta.tanggal_pengesahan || `Juli ${tahun}`;

  return `
    <div id="doc-sec-pengantar" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="text-center mb-8">
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">KATA PENGANTAR</h2>
      </div>

      <div class="space-y-4 text-justify text-base leading-relaxed">
        ${paragraphs.map((p, idx) => `
          <p contenteditable="true" data-path="kata_pengantar.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(p)}</p>
        `).join('')}
      </div>

      <div class="text-right text-sm pt-8 text-slate-800">
        <p>${escapeHtml(kota)}, ${escapeHtml(tglPengantar)}</p>
        <p class="font-bold mt-2">Tim Penyusun</p>
      </div>
    </div>
  `;
}

// 4. DAFTAR ISI, DAFTAR TABEL & DAFTAR LAMPIRAN (SINKRON DENGAN DOCX PAKET A)
function renderDaftarIsi(meta = {}, data = {}) {
  const templateId = meta?.template_id || '';
  const isKaldik = templateId === 'kalender-sekolah';
  
  let lampiran2Title = '    Lampiran 2: Instrumen Monitoring Keterlaksanaan Program Sekolah';
  let lampiran3Title = '    Lampiran 3: Lembar Evaluasi Capaian Indikator Keberhasilan Program';

  if (templateId === 'kokurikuler-p5' || templateId === 'kokurikuler-profil-lulusan') {
    lampiran2Title = '    Lampiran 2: Rubrik Asesmen Autentik 8 Dimensi Profil Lulusan (SK BSKAP 058/2025)';
    lampiran3Title = '    Lampiran 3: Lembar Refleksi Diri Murid (Kokurikuler Profil Lulusan)';
  } else if (templateId === '7kaih') {
    lampiran2Title = '    Lampiran 2: Jurnal Mingguan 7 Kebiasaan Anak Indonesia Hebat (7 KAIH)';
    lampiran3Title = '    Lampiran 3: Lembar Observasi & Monitoring Supervisi Pembiasaan Murid';
  } else if (templateId === 'hari-belajar-guru') {
    lampiran2Title = '    Lampiran 2: Jurnal Refleksi Komunitas Belajar (Kombel) Guru';
    lampiran3Title = '    Lampiran 3: Format Daftar Hadir & Notula Sesi Hari Belajar Guru (HBG)';
  } else if (templateId === 'literasi') {
    lampiran2Title = '    Lampiran 2: Jurnal Membaca Harian Murid (Gerakan Literasi Sekolah)';
    lampiran3Title = '    Lampiran 3: Rubrik Asesmen Resensi & Presentasi Bacaan';
  } else if (templateId === 'uks') {
    lampiran2Title = '    Lampiran 2: Lembar Skrining Kesehatan Fisik & Kebiasaan Sehat';
    lampiran3Title = '    Lampiran 3: Instrumen Monitoring Sanitasi Lingkungan & Kantin';
  } else if (templateId === 'adiwiyata') {
    lampiran2Title = '    Lampiran 2: Lembar Monitoring Aksi PBLHS & Kebun Sekolah';
    lampiran3Title = '    Lampiran 3: Formulir Inventarisasi Reduksi Timbulan Sampah';
  } else if (templateId === 'keagamaan') {
    lampiran2Title = '    Lampiran 2: Buku Kendali Ibadah Harian Murid (Mutaba\'ah Yaumiyah)';
    lampiran3Title = '    Lampiran 3: Lembar Evaluasi Pembiasaan Akhlak Mulia & Perilaku Sosial';
  } else if (isKaldik) {
    lampiran2Title = '    Lampiran 2: Matriks Rincian Pekan Efektif (RPE) 12 Bulan';
    lampiran3Title = '    Lampiran 3: Jadwal Hari Besar Keagamaan & Kegiatan Sekolah';
  }

  const subBabs2 = Array.isArray(data?.bab_2_kajian_konseptual?.sub_bab) ? data.bab_2_kajian_konseptual.sub_bab : [];
  const bab2Items = subBabs2.map((sb, idx) => ({
    title: `    ${String.fromCharCode(65 + idx)}. ${stripLeadingSubHeaderPrefix(sb.judul || '')}`,
    page: '—',
  }));

  const items = [
    { title: 'LEMBAR PENGESAHAN', page: 'i' },
    { title: 'KATA PENGANTAR', page: 'ii' },
    { title: 'DAFTAR ISI', page: 'iii' },
    { title: 'DAFTAR TABEL DAN DAFTAR LAMPIRAN', page: 'iv' },
    { title: 'BAB I PENDAHULUAN', page: '1', bold: true },
    { title: '    A. Latar Belakang', page: '—' },
    { title: '    B. Dasar Hukum', page: '—' },
    { title: '    C. Tujuan Program', page: '—' },
    { title: '    D. Sasaran dan Ruang Lingkup', page: '—' },
    { title: '    E. Manfaat Program', page: '—' },
    { title: `BAB II ${String(data?.bab_2_kajian_konseptual?.judul_bab || 'KAJIAN KONSEPTUAL DAN LANDASAN TEORITIS').toUpperCase()}`, page: '—', bold: true },
    ...bab2Items,
    { title: 'BAB III RENCANA PROGRAM DAN STRATEGI PELAKSANAAN', page: '—', bold: true },
    { title: isKaldik ? '    A. Kalender Satuan Pendidikan & Agenda Kegiatan' : '    A. Rincian Kegiatan dan Aksi Nyata', page: '—' },
    { title: '    B. Struktur Organisasi dan Tim Pelaksana', page: '—' },
    { title: isKaldik ? '    C. Matriks Rincian Pekan & Hari Efektif Belajar (RPE)' : '    C. Matriks Rencana Aksi (Action Plan 12 Bulan)', page: '—' },
    { title: '    D. Dukungan Sarana, Prasarana, dan Anggaran', page: '—' },
    { title: 'BAB IV MONITORING, EVALUASI, DAN TINDAK LANJUT', page: '—', bold: true },
    { title: '    A. Mekanisme Pemantauan Program', page: '—' },
    { title: '    B. Indikator Keberhasilan', page: '—' },
    { title: '    C. Sistem Evaluasi dan Refleksi Berkala', page: '—' },
    { title: '    D. Tindak Lanjut dan Sistem Apresiasi', page: '—' },
    { title: 'BAB V PENUTUP', page: '—', bold: true },
    { title: '    A. Kesimpulan', page: '—' },
    { title: '    B. Saran dan Rekomendasi', page: '—' },
    { title: 'DAFTAR PUSTAKA', page: '—', bold: true },
    { title: 'LAMPIRAN-LAMPIRAN', page: '—', bold: true },
    { title: '    Lampiran 1: Surat Keputusan (SK) Tim Pelaksana', page: '—' },
    { title: lampiran2Title, page: '—' },
    { title: lampiran3Title, page: '—' },
  ];

  const daftarTabel = [
    { label: 'Tabel 3.1', title: 'Struktur Organisasi dan Tim Pelaksana Program' },
    { label: 'Tabel 3.2', title: 'Matriks Rencana Aksi (Action Plan 12 Bulan)' },
    { label: 'Tabel 3.3', title: 'Estimasi Rencana Anggaran Biaya (RAB) Program' },
  ];

  return `
    <div id="doc-sec-daftar-isi" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="text-center mb-8">
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">DAFTAR ISI</h2>
      </div>

      <div class="space-y-1.5 text-sm max-w-2xl mx-auto">
        ${items.map(it => `
          <div class="flex items-center justify-between ${it.bold ? 'font-bold text-slate-900 mt-2' : 'text-slate-700'}">
            <span class="truncate pr-2 whitespace-pre">${escapeHtml(it.title)}</span>
            <span class="border-b border-dotted border-slate-400 flex-1 mx-2"></span>
            <span class="font-mono text-xs">${escapeHtml(it.page)}</span>
          </div>
        `).join('')}
        <p class="no-print text-[11px] italic text-slate-500 pt-3">
          *Seluruh bab dan subbab memakai gaya Heading 1–2 resmi Microsoft Word (buka langsung tanpa pop-up; nomor halaman bab dapat dilengkapi atau diperbarui lewat References → Table of Contents).
        </p>
      </div>

      <div class="mt-10 pt-8 border-t border-slate-200 max-w-2xl mx-auto">
        <h3 class="text-base font-bold uppercase tracking-wider text-slate-900 text-center mb-4">DAFTAR TABEL DAN DAFTAR LAMPIRAN</h3>
        <div class="space-y-1.5 text-sm text-slate-700">
          ${daftarTabel.map(tb => `
            <div class="flex items-center justify-between">
              <span class="pr-2"><strong>${escapeHtml(tb.label)}</strong> ${escapeHtml(tb.title)}</span>
              <span class="border-b border-dotted border-slate-400 flex-1 mx-2"></span>
              <span class="font-mono text-xs">BAB III</span>
            </div>
          `).join('')}
          <div class="flex items-center justify-between pt-2">
            <span class="pr-2"><strong>Lampiran 1</strong> Surat Keputusan (SK) Tim Pelaksana Program</span>
            <span class="border-b border-dotted border-slate-400 flex-1 mx-2"></span>
            <span class="font-mono text-xs">Lampiran</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="pr-2"><strong>Lampiran 2</strong> ${escapeHtml(lampiran2Title.replace(/^\s*Lampiran\s*2:\s*/i, ''))}</span>
            <span class="border-b border-dotted border-slate-400 flex-1 mx-2"></span>
            <span class="font-mono text-xs">Lampiran</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="pr-2"><strong>Lampiran 3</strong> ${escapeHtml(lampiran3Title.replace(/^\s*Lampiran\s*3:\s*/i, ''))}</span>
            <span class="border-b border-dotted border-slate-400 flex-1 mx-2"></span>
            <span class="font-mono text-xs">Lampiran</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

// 5. BAB I PENDAHULUAN
function renderBab1(b1 = {}) {
  const latar = Array.isArray(b1.latar_belakang) ? b1.latar_belakang : (b1.latar_belakang ? [b1.latar_belakang] : []);
  const dasar = Array.isArray(b1.dasar_hukum) ? b1.dasar_hukum : [];
  const tujuan = Array.isArray(b1.tujuan) ? b1.tujuan : [];
  const sasaran = Array.isArray(b1.sasaran) ? b1.sasaran : (b1.sasaran ? [b1.sasaran] : []);
  const manfaat = Array.isArray(b1.manfaat) ? b1.manfaat : [];

  return `
    <div id="doc-sec-bab1" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="relative text-center mb-8">
        <div class="no-print absolute right-0 top-0">
          <button type="button" onclick="window.regenerateProgramSection && window.regenerateProgramSection('bab1')" 
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-semibold bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-500/20 transition-colors shadow-2xs cursor-pointer"
            title="Generate ulang Bab I secara mendalam dengan AI">
            <i class="fa-solid fa-arrows-rotate text-teal-500"></i>
            <span>Regenerate Bab I</span>
          </button>
        </div>
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">BAB I</h2>
        <h3 class="text-lg font-bold uppercase tracking-wide text-slate-900">PENDAHULUAN</h3>
      </div>

      <!-- A. Latar Belakang -->
      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">A. Latar Belakang</h4>
        <div class="space-y-3 text-justify leading-relaxed">
          ${latar.map((p, idx) => `<p contenteditable="true" data-path="bab_1_pendahuluan.latar_belakang.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(p)}</p>`).join('')}
        </div>
      </div>

      <!-- B. Dasar Hukum -->
      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">B. Dasar Hukum</h4>
        <ol class="list-decimal list-outside pl-6 space-y-1.5 text-justify leading-relaxed">
          ${dasar.map((d, idx) => `<li contenteditable="true" data-path="bab_1_pendahuluan.dasar_hukum.${idx}" class="${EDITABLE_CLS}">${formatAcademicHtml(stripLeadingListPrefix(d))}</li>`).join('')}
        </ol>
      </div>

      <!-- C. Tujuan Program -->
      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">C. Tujuan Program</h4>
        <ol class="list-decimal list-outside pl-6 space-y-1.5 text-justify leading-relaxed">
          ${tujuan.map((t, idx) => `<li contenteditable="true" data-path="bab_1_pendahuluan.tujuan.${idx}" class="${EDITABLE_CLS}">${formatAcademicHtml(stripLeadingListPrefix(t))}</li>`).join('')}
        </ol>
      </div>

      <!-- D. Sasaran dan Ruang Lingkup -->
      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">D. Sasaran dan Ruang Lingkup</h4>
        <div class="space-y-2 text-justify leading-relaxed">
          ${sasaran.map((s, idx) => `<p contenteditable="true" data-path="bab_1_pendahuluan.sasaran.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(s)}</p>`).join('')}
        </div>
      </div>

      <!-- E. Manfaat Program -->
      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">E. Manfaat Program</h4>
        <ol class="list-decimal list-outside pl-6 space-y-1.5 text-justify leading-relaxed">
          ${manfaat.map((m, idx) => `<li contenteditable="true" data-path="bab_1_pendahuluan.manfaat.${idx}" class="${EDITABLE_CLS}">${formatAcademicHtml(stripLeadingListPrefix(m))}</li>`).join('')}
        </ol>
      </div>

    </div>
  `;
}

// 6. BAB II KAJIAN KONSEPTUAL
function renderBab2(b2 = {}) {
  const judulBab = b2.judul_bab || 'KAJIAN KONSEPTUAL DAN LANDASAN TEORITIS';
  const subBab = Array.isArray(b2.sub_bab) ? b2.sub_bab : [];
  const isiP = Array.isArray(b2.isi) ? b2.isi : (b2.isi ? [b2.isi] : []);

  return `
    <div id="doc-sec-bab2" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="relative text-center mb-8">
        <div class="no-print absolute right-0 top-0">
          <button type="button" onclick="window.regenerateProgramSection && window.regenerateProgramSection('bab2')" 
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-semibold bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-500/20 transition-colors shadow-2xs cursor-pointer"
            title="Generate ulang Bab II secara mendalam dengan AI">
            <i class="fa-solid fa-arrows-rotate text-teal-500"></i>
            <span>Regenerate Bab II</span>
          </button>
        </div>
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">BAB II</h2>
        <h3 contenteditable="true" data-path="bab_2_kajian_konseptual.judul_bab" class="text-lg font-bold uppercase tracking-wide text-slate-900 ${EDITABLE_CLS} inline-block">${escapeHtml(judulBab)}</h3>
      </div>

      ${subBab.length > 0 ? subBab.map((sb, idx) => {
        const char = String.fromCharCode(65 + idx);
        const cleanTitle = stripLeadingSubHeaderPrefix(sb.judul || `Sub Kajian ${idx + 1}`);
        const subIsi = Array.isArray(sb.isi) ? sb.isi : (sb.isi ? [sb.isi] : []);
        return `
          <div class="mb-6">
            <h4 class="font-bold text-base text-slate-900 mb-2">
              ${char}. <span contenteditable="true" data-path="bab_2_kajian_konseptual.sub_bab.${idx}.judul" class="${EDITABLE_CLS}">${formatAcademicHtml(cleanTitle)}</span>
            </h4>
            <div class="space-y-3 text-justify leading-relaxed">
              ${subIsi.map((p, pIdx) => `<p contenteditable="true" data-path="bab_2_kajian_konseptual.sub_bab.${idx}.isi.${pIdx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(p)}</p>`).join('')}
            </div>
          </div>
        `;
      }).join('') : `
        <div class="space-y-3 text-justify leading-relaxed">
          ${isiP.map((p, pIdx) => `<p contenteditable="true" data-path="bab_2_kajian_konseptual.isi.${pIdx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(p)}</p>`).join('')}
        </div>
      `}
    </div>
  `;
}

// 7. BAB III RENCANA PROGRAM DAN MEKANISME PELAKSANAAN
function renderBab3(b3 = {}, meta = {}) {
  const kegiatan = Array.isArray(b3.kegiatan) ? b3.kegiatan : [];
  const tim = Array.isArray(b3.tim_pelaksana) ? b3.tim_pelaksana : [];
  const actionPlan = Array.isArray(b3.action_plan) ? b3.action_plan : [];
  const sarana = Array.isArray(b3.sarana_anggaran) ? b3.sarana_anggaran : (b3.sarana_anggaran ? [b3.sarana_anggaran] : []);

  const monthLabels = ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'];

  return `
    <div id="doc-sec-bab3" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="relative text-center mb-8">
        <div class="no-print absolute right-0 top-0">
          <button type="button" onclick="window.regenerateProgramSection && window.regenerateProgramSection('bab3')" 
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-semibold bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-500/20 transition-colors shadow-2xs cursor-pointer"
            title="Generate ulang Bab III (Kegiatan, Tim, Matriks & RAB) secara mendalam dengan AI">
            <i class="fa-solid fa-arrows-rotate text-teal-500"></i>
            <span>Regenerate Bab III</span>
          </button>
        </div>
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">BAB III</h2>
        <h3 class="text-lg font-bold uppercase tracking-wide text-slate-900">RENCANA PROGRAM DAN STRATEGI PELAKSANAAN</h3>
      </div>

      <!-- A. Rincian Kegiatan dan Aksi Nyata (Sistematika Ilmiah Kedinasan) -->
      <div class="mb-8">
        <h4 class="font-bold text-base text-slate-900 mb-3">A. Rincian Kegiatan dan Aksi Nyata</h4>
        <div class="space-y-6">
          ${kegiatan.map((kg, i) => {
            const subItems = [];
            if (kg.tujuan) subItems.push({ label: 'Tujuan Kegiatan', field: 'tujuan', val: String(kg.tujuan).replace(/^tujuan\s*:\s*/i, '') });
            if (kg.sasaran) subItems.push({ label: 'Sasaran Peserta', field: 'sasaran', val: String(kg.sasaran).replace(/^sasaran\s*:\s*/i, '') });
            if (kg.waktu) subItems.push({ label: 'Waktu Pelaksanaan', field: 'waktu', val: String(kg.waktu).replace(/^waktu\s*:\s*/i, '') });
            if (kg.pic) subItems.push({ label: 'Penanggung Jawab (PIC)', field: 'pic', val: String(kg.pic).replace(/^(penanggung jawab|pic)\s*:\s*/i, '') });
            const hasTahapan = Array.isArray(kg.tahapan) && kg.tahapan.length > 0;
            const tahapanLetter = String.fromCharCode(97 + subItems.length);

            return `
            <div class="text-sm text-slate-800 space-y-2">
              <h5 class="font-bold text-slate-900 text-[15px]">
                ${i + 1}. <span contenteditable="true" data-path="bab_3_rencana_program.kegiatan.${i}.nama" class="${EDITABLE_CLS}">${formatAcademicHtml(stripLeadingListPrefix(kg.nama))}</span>
              </h5>
              ${kg.deskripsi ? `<p contenteditable="true" data-path="bab_3_rencana_program.kegiatan.${i}.deskripsi" class="text-slate-700 text-justify indent-8 leading-relaxed ${EDITABLE_CLS}">${formatAcademicHtml(kg.deskripsi)}</p>` : ''}
              
              <div class="space-y-1.5 pl-4 sm:pl-6 text-sm text-slate-800 leading-relaxed">
                ${subItems.map((si, sIdx) => `
                  <div class="flex items-start gap-2">
                    <span class="font-bold shrink-0 w-5">${String.fromCharCode(97 + sIdx)}.</span>
                    <div><span class="font-bold">${si.label}:</span> <span contenteditable="true" data-path="bab_3_rencana_program.kegiatan.${i}.${si.field}" class="${EDITABLE_CLS}">${formatAcademicHtml(si.val)}</span></div>
                  </div>
                `).join('')}
                ${hasTahapan ? `
                  <div class="pt-1">
                    <div class="flex items-start gap-2">
                      <span class="font-bold shrink-0 w-5">${tahapanLetter}.</span>
                      <span class="font-bold">Tahapan Pelaksanaan Kegiatan:</span>
                    </div>
                    <div class="pl-7 space-y-1.5 mt-1 text-slate-700">
                      ${kg.tahapan.map((th, thIdx) => {
                        const cleanTh = String(th || '').replace(/^[-–•*\d.)\s]+(?=[A-Za-z])/, '').trim();
                        return `
                          <div class="flex items-start gap-2 text-justify">
                            <span class="font-bold shrink-0 w-5 text-slate-900">${thIdx + 1})</span>
                            <span contenteditable="true" data-path="bab_3_rencana_program.kegiatan.${i}.tahapan.${thIdx}" class="${EDITABLE_CLS}">${formatAcademicHtml(cleanTh)}</span>
                          </div>
                        `;
                      }).join('')}
                    </div>
                  </div>
                ` : ''}
              </div>
            </div>
          `;
          }).join('')}
        </div>
      </div>

      <!-- B. Tim Pelaksana Table -->
      <div class="mb-8">
        <h4 class="font-bold text-base text-slate-900 mb-3">B. Struktur Organisasi dan Tim Pelaksana</h4>
        <p class="text-justify text-sm mb-2">Struktur dan rincian tugas tim pelaksana program disajikan pada Tabel 3.1 berikut:</p>
        <p class="font-bold text-xs text-slate-900 mb-2">Tabel 3.1 Struktur Organisasi dan Tim Pelaksana Program</p>
        
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left border border-slate-700 border-collapse">
            <thead class="bg-slate-100 uppercase font-bold text-slate-800 border-b border-slate-700">
              <tr>
                <th class="p-2 border-r border-slate-500 w-10 text-center">No</th>
                <th class="p-2 border-r border-slate-500 w-1/4">Jabatan dalam Tim</th>
                <th class="p-2 border-r border-slate-500 w-1/4">Nama Pelaksana</th>
                <th class="p-2">Tugas Pokok</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-400">
              ${tim.map((t, idx) => `
                <tr class="hover:bg-slate-50/60">
                  <td class="p-2 border-r border-slate-400 text-center font-mono">${escapeHtml(t.no || idx + 1)}</td>
                  <td contenteditable="true" data-path="bab_3_rencana_program.tim_pelaksana.${idx}.jabatan" class="p-2 border-r border-slate-400 font-bold text-slate-900 ${EDITABLE_CLS}">${formatAcademicHtml(t.jabatan)}</td>
                  <td contenteditable="true" data-path="bab_3_rencana_program.tim_pelaksana.${idx}.nama" class="p-2 border-r border-slate-400 text-slate-800 ${EDITABLE_CLS}">${escapeHtml(t.nama)}</td>
                  <td contenteditable="true" data-path="bab_3_rencana_program.tim_pelaksana.${idx}.tugas" class="p-2 text-justify text-slate-700 leading-snug ${EDITABLE_CLS}">${formatAcademicHtml(t.tugas)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- C. Matriks Rencana Aksi (Action Plan 12 Bulan / Matriks Mingguan 4 Pekan untuk HBG) -->
      ${meta?.template_id === 'hari-belajar-guru' ? (() => {
        const hbgJadwal = meta?.spesifik_input?.frekuensi || 'Setiap Hari Jumat Siang (Setelah Proses Belajar Selesai)';
        const monthAliasMap = {
          jul: 'Jul', juli: 'Jul', agu: 'Agu', agt: 'Agu', agustus: 'Agu',
          sep: 'Sep', sept: 'Sep', september: 'Sep', okt: 'Okt', oktober: 'Okt',
          nov: 'Nov', november: 'Nov', des: 'Des', desember: 'Des',
          jan: 'Jan', januari: 'Jan', feb: 'Feb', februari: 'Feb',
          mar: 'Mar', maret: 'Mar', apr: 'Apr', april: 'Apr',
          mei: 'Mei', jun: 'Jun', juni: 'Jun',
        };
        const resolveSlots = (item) => {
          const set = new Set();
          if (Array.isArray(item?.jadwal_pekan) && item.jadwal_pekan.length > 0) {
            item.jadwal_pekan.forEach(entry => {
              const m = String(entry || '').trim().match(/([a-zA-Z]+)\s*[-_/pP\s]*([1-4])/);
              if (m) {
                const mc = monthAliasMap[m[1].toLowerCase()];
                if (mc) set.add(`${mc}-${m[2]}`);
              }
            });
          }
          if (set.size > 0) return set;
          const months = Array.isArray(item?.bulan) && item.bulan.length > 0 ? item.bulan : [1];
          const pekanMatch = String(item?.kegiatan || '').match(/pekan\s*(?:ke-?)?([1-4])/i);
          const weeks = pekanMatch ? [Number(pekanMatch[1])] : [1, 2, 3, 4];
          months.forEach(mNum => {
            const mc = monthLabels[mNum - 1];
            if (!mc) return;
            weeks.forEach(w => {
              if (mc === 'Jul' && w < 3 && !pekanMatch) return;
              if ((mc === 'Des' || mc === 'Jun') && w > 2 && !pekanMatch) return;
              set.add(`${mc}-${w}`);
            });
          });
          return set;
        };

        const indexed = actionPlan.map((ap, origIdx) => ({ ap, origIdx, slots: resolveSlots(ap) }));
        const renderHbgSem = (caption, semMonths) => {
          const filtered = indexed.filter(({ slots }) => semMonths.some(m => [1, 2, 3, 4].some(w => slots.has(`${m}-${w}`))));
          const rows = filtered.length > 0 ? filtered : indexed;
          const hitByMonth = Object.fromEntries(semMonths.map(m => [m, new Set()]));
          rows.forEach(({ slots }) => {
            semMonths.forEach(m => {
              [1, 2, 3, 4].forEach(w => { if (slots.has(`${m}-${w}`)) hitByMonth[m].add(w); });
            });
          });
          const totalSesi = semMonths.reduce((acc, m) => acc + hitByMonth[m].size, 0);
          return `
            <div class="mb-5">
              <p class="font-bold text-xs text-slate-900 mb-2">${caption}</p>
              <div class="overflow-x-auto">
                <table class="w-full text-[11px] text-left border border-slate-700 border-collapse">
                  <thead class="bg-slate-100 uppercase font-bold text-slate-800 border-b border-slate-700">
                    <tr>
                      <th class="p-1.5 border-r border-slate-500 w-7 text-center" rowspan="2">No</th>
                      <th class="p-1.5 border-r border-slate-500 min-w-[180px]" rowspan="2">Topik / Materi Pertemuan HBG</th>
                      ${semMonths.map(m => `<th class="p-1 border-r border-b border-slate-500 text-center" colspan="4">${m}</th>`).join('')}
                      <th class="p-1.5 border-l border-slate-500 w-24 text-center" rowspan="2">PIC</th>
                    </tr>
                    <tr class="text-[9px] bg-slate-200/70 text-slate-700">
                      ${semMonths.map(() => [1, 2, 3, 4].map(w => `<th class="p-0.5 text-center border-r border-slate-400 w-4">${w}</th>`).join('')).join('')}
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-400">
                    ${rows.map(({ ap, origIdx, slots }, rIdx) => `
                      <tr class="hover:bg-slate-50/60">
                        <td class="p-1 border-r border-slate-400 text-center font-mono">${rIdx + 1}</td>
                        <td contenteditable="true" data-path="bab_3_rencana_program.action_plan.${origIdx}.kegiatan" class="p-1.5 border-r border-slate-400 font-medium text-slate-800 ${EDITABLE_CLS}">${formatAcademicHtml(ap.kegiatan)}</td>
                        ${semMonths.map(m => [1, 2, 3, 4].map(w => {
                          const isAct = slots.has(`${m}-${w}`);
                          return `<td class="p-0.5 border-r border-slate-400 text-center ${isAct ? 'bg-emerald-50 font-bold text-emerald-700' : ''}">${isAct ? '✓' : ''}</td>`;
                        }).join('')).join('')}
                        <td contenteditable="true" data-path="bab_3_rencana_program.action_plan.${origIdx}.pic" class="p-1 text-center text-[10px] text-slate-700 font-medium ${EDITABLE_CLS}">${escapeHtml(ap.pic || 'Tim Kombel')}</td>
                      </tr>
                    `).join('')}
                    <tr class="bg-slate-100 font-bold text-slate-800">
                      <td colspan="2" class="p-1.5 border-r border-slate-500 text-right">Jumlah Pertemuan HBG / Bulan (1×/Pekan)</td>
                      ${semMonths.map(m => `<td colspan="4" class="p-1 border-r border-slate-500 text-center">${hitByMonth[m].size}×</td>`).join('')}
                      <td class="p-1 text-center bg-emerald-50 text-emerald-800">Total: ${totalSesi} Sesi</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          `;
        };

        return `
          <div class="mb-8">
            <h4 class="font-bold text-base text-slate-900 mb-2">C. Matriks Jadwal Mingguan Hari Belajar Guru (1 Pekan Sekali / 4 Pekan per Bulan)</h4>
            <p class="text-justify text-sm mb-3">
              Program Hari Belajar Guru (HBG) dilaksanakan rutin setiap pekan pada <strong>${escapeHtml(hbgJadwal)}</strong>. Angka <strong>1–4</strong> pada setiap bulan menunjukkan <strong>Pekan ke-1 s.d. Pekan ke-4</strong> (4× pertemuan HBG per bulan efektif):
            </p>
            ${renderHbgSem('Tabel 3.2a Matriks Jadwal Mingguan HBG — Semester Ganjil (Juli – Desember)', ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'])}
            ${renderHbgSem('Tabel 3.2b Matriks Jadwal Mingguan HBG — Semester Genap (Januari – Juni)', ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun'])}
          </div>
        `;
      })() : `
      <div class="mb-8">
        <h4 class="font-bold text-base text-slate-900 mb-3">C. Matriks Rencana Aksi (<em>Action Plan</em> 12 Bulan)</h4>
        <p class="text-justify text-sm mb-2">Peta sebaran kegiatan program kerja selama 12 bulan (Tahun Ajaran) disajikan pada Tabel 3.2 berikut:</p>
        <p class="font-bold text-xs text-slate-900 mb-2">Tabel 3.2 Matriks Rencana Aksi (<em>Action Plan</em> 12 Bulan)</p>
        
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left border border-slate-700 border-collapse">
            <thead class="bg-slate-100 uppercase font-bold text-slate-800 border-b border-slate-700">
              <tr>
                <th class="p-2 border-r border-slate-500 w-8 text-center" rowspan="2">No</th>
                <th class="p-2 border-r border-slate-500 w-1/3" rowspan="2">Nama Kegiatan</th>
                <th class="p-1 border-b border-slate-500 text-center" colspan="12">Bulan Pelaksanaan</th>
                <th class="p-2 border-l border-slate-500 w-24 text-center" rowspan="2">PIC</th>
              </tr>
              <tr class="text-[10px] bg-slate-200/70 text-slate-700">
                ${monthLabels.map(m => `<th class="p-1 text-center border-r border-slate-400 w-6">${m}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-400">
              ${actionPlan.map((ap, idx) => {
                const bArr = Array.isArray(ap.bulan) ? ap.bulan : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
                return `
                  <tr class="hover:bg-slate-50/60">
                    <td class="p-1.5 border-r border-slate-400 text-center font-mono">${escapeHtml(ap.no || idx + 1)}</td>
                    <td contenteditable="true" data-path="bab_3_rencana_program.action_plan.${idx}.kegiatan" class="p-1.5 border-r border-slate-400 font-medium text-slate-800 ${EDITABLE_CLS}">${formatAcademicHtml(ap.kegiatan)}</td>
                    ${monthLabels.map((_, mIdx) => {
                      const isAct = bArr.includes(mIdx + 1) || bArr.length === 12;
                      return `
                        <td class="p-1 border-r border-slate-400 text-center ${isAct ? 'bg-indigo-50 font-bold text-indigo-700' : ''}">
                          ${isAct ? '✓' : ''}
                        </td>
                      `;
                    }).join('')}
                    <td contenteditable="true" data-path="bab_3_rencana_program.action_plan.${idx}.pic" class="p-1.5 text-center text-[11px] text-slate-700 font-medium ${EDITABLE_CLS}">${escapeHtml(ap.pic || 'Tim')}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
      `}

      <!-- D. Dukungan Sarana & Anggaran -->
      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">D. Dukungan Sarana, Prasarana, dan Anggaran</h4>
        <div class="space-y-3 text-justify leading-relaxed mb-4">
          ${sarana.map((p, idx) => `<p contenteditable="true" data-path="bab_3_rencana_program.sarana_anggaran.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(p)}</p>`).join('')}
        </div>

        ${Array.isArray(b3.tabel_anggaran) && b3.tabel_anggaran.length > 0 ? (() => {
          let calculatedTotal = 0;
          b3.tabel_anggaran.forEach(item => {
            if (item && item.total) {
              const num = parseInt(String(item.total).replace(/[^0-9]/g, ''), 10);
              if (!isNaN(num)) calculatedTotal += num;
            }
          });
          const displayTotal = calculatedTotal > 0 ? 'Rp ' + calculatedTotal.toLocaleString('id-ID') : (b3.total_anggaran || '-');

          return `
          <div class="mt-4">
            <p class="font-bold text-xs text-slate-900 mb-2">Tabel 3.3 Estimasi Rencana Anggaran Biaya (RAB) Program</p>
            <div class="overflow-x-auto">
              <table class="w-full text-xs text-left border border-slate-700 border-collapse">
                <thead class="bg-slate-100 uppercase font-bold text-slate-800 border-b border-slate-700">
                  <tr>
                    <th class="p-2 border-r border-slate-500 w-10 text-center">No</th>
                    <th class="p-2 border-r border-slate-500">Uraian Kebutuhan / Kegiatan</th>
                    <th class="p-2 border-r border-slate-500 w-16 text-center">Vol</th>
                    <th class="p-2 border-r border-slate-500 w-20 text-center">Satuan</th>
                    <th class="p-2 border-r border-slate-500 w-28 text-right">Estimasi Biaya</th>
                    <th class="p-2 w-24 text-center">Sumber</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-400">
                  ${b3.tabel_anggaran.map((item, idx) => `
                    <tr class="hover:bg-slate-50/60">
                      <td class="p-2 border-r border-slate-400 text-center font-mono">${escapeHtml(item.no || idx + 1)}</td>
                      <td contenteditable="true" data-path="bab_3_rencana_program.tabel_anggaran.${idx}.uraian" class="p-2 border-r border-slate-400 font-medium text-slate-800 ${EDITABLE_CLS}">${formatAcademicHtml(item.uraian)}</td>
                      <td contenteditable="true" data-path="bab_3_rencana_program.tabel_anggaran.${idx}.volume" class="p-2 border-r border-slate-400 text-center ${EDITABLE_CLS}">${escapeHtml(item.volume)}</td>
                      <td contenteditable="true" data-path="bab_3_rencana_program.tabel_anggaran.${idx}.satuan" class="p-2 border-r border-slate-400 text-center ${EDITABLE_CLS}">${escapeHtml(item.satuan)}</td>
                      <td contenteditable="true" data-path="bab_3_rencana_program.tabel_anggaran.${idx}.total" class="p-2 border-r border-slate-400 text-right font-bold text-slate-900 ${EDITABLE_CLS}">${escapeHtml(item.total)}</td>
                      <td contenteditable="true" data-path="bab_3_rencana_program.tabel_anggaran.${idx}.sumber" class="p-2 text-center text-slate-600 ${EDITABLE_CLS}">${escapeHtml(item.sumber)}</td>
                    </tr>
                  `).join('')}
                </tbody>
                <tfoot class="bg-slate-100 font-bold border-t-2 border-slate-700">
                  <tr>
                    <td colspan="4" class="p-2 text-right border-r border-slate-500 uppercase tracking-wider text-slate-800 font-bold">
                      TOTAL ESTIMASI ANGGARAN:
                    </td>
                    <td data-rab-grand-total="true" class="p-2 text-right border-r border-slate-500 text-indigo-900 font-black text-[13px]">
                      ${escapeHtml(displayTotal)}
                    </td>
                    <td class="p-2 text-center text-slate-600 text-[11px] font-medium">
                      BOSP / Swadaya
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          `;
        })() : ''}
      </div>

    </div>
  `;
}

// 8. BAB IV MONITORING, EVALUASI, DAN TINDAK LANJUT
function renderBab4(b4 = {}) {
  const mekanisme = Array.isArray(b4.mekanisme) ? b4.mekanisme : (b4.mekanisme ? [b4.mekanisme] : []);
  const indikator = Array.isArray(b4.indikator) ? b4.indikator : [];
  const evaluasi = Array.isArray(b4.evaluasi) ? b4.evaluasi : (b4.evaluasi ? [b4.evaluasi] : []);
  const tindakLanjut = Array.isArray(b4.tindak_lanjut) ? b4.tindak_lanjut : (b4.tindak_lanjut ? [b4.tindak_lanjut] : []);

  return `
    <div id="doc-sec-bab4" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="relative text-center mb-8">
        <div class="no-print absolute right-0 top-0">
          <button type="button" onclick="window.regenerateProgramSection && window.regenerateProgramSection('bab4_5')" 
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-sans font-semibold bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-500/20 transition-colors shadow-2xs cursor-pointer"
            title="Generate ulang Bab IV (Monev) & Bab V (Penutup) secara mendalam dengan AI">
            <i class="fa-solid fa-arrows-rotate text-teal-500"></i>
            <span>Regenerate Bab IV & V</span>
          </button>
        </div>
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">BAB IV</h2>
        <h3 class="text-lg font-bold uppercase tracking-wide text-slate-900">MONITORING, EVALUASI, DAN TINDAK LANJUT</h3>
      </div>

      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">A. Mekanisme Pemantauan Program</h4>
        <div class="space-y-3 text-justify leading-relaxed">
          ${mekanisme.map((m, idx) => `<p contenteditable="true" data-path="bab_4_monitoring_evaluasi.mekanisme.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(m)}</p>`).join('')}
        </div>
      </div>

      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">B. Indikator Keberhasilan</h4>
        <ol class="list-decimal list-outside pl-6 space-y-2 text-justify leading-relaxed">
          ${indikator.map((ind, idx) => {
            const raw = stripLeadingListPrefix(ind);
            const colonIdx = raw.indexOf(':');
            if (colonIdx > 0 && colonIdx < 45) {
              const prefix = raw.slice(0, colonIdx).trim();
              const rest = raw.slice(colonIdx + 1).trim();
              return `<li contenteditable="true" data-path="bab_4_monitoring_evaluasi.indikator.${idx}" class="${EDITABLE_CLS}"><strong class="text-slate-900">${formatAcademicHtml(prefix)}:</strong> ${formatAcademicHtml(rest)}</li>`;
            }
            return `<li contenteditable="true" data-path="bab_4_monitoring_evaluasi.indikator.${idx}" class="${EDITABLE_CLS}">${formatAcademicHtml(raw)}</li>`;
          }).join('')}
        </ol>
      </div>

      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">C. Sistem Evaluasi dan Refleksi Berkala</h4>
        <div class="space-y-3 text-justify leading-relaxed">
          ${evaluasi.map((e, idx) => `<p contenteditable="true" data-path="bab_4_monitoring_evaluasi.evaluasi.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(e)}</p>`).join('')}
        </div>
      </div>

      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">D. Tindak Lanjut dan Sistem Apresiasi</h4>
        <div class="space-y-3 text-justify leading-relaxed">
          ${tindakLanjut.map((tl, idx) => {
            const raw = String(tl || '').trim();
            const colonIdx = raw.indexOf(':');
            if (colonIdx > 0 && colonIdx < 45) {
              const prefix = raw.slice(0, colonIdx).trim();
              const rest = raw.slice(colonIdx + 1).trim();
              return `<p contenteditable="true" data-path="bab_4_monitoring_evaluasi.tindak_lanjut.${idx}" class="indent-10 ${EDITABLE_CLS}"><strong class="text-slate-900">${formatAcademicHtml(prefix)}:</strong> ${formatAcademicHtml(rest)}</p>`;
            }
            return `<p contenteditable="true" data-path="bab_4_monitoring_evaluasi.tindak_lanjut.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(raw)}</p>`;
          }).join('')}
        </div>
      </div>

    </div>
  `;
}

// 9. BAB V PENUTUP
function renderBab5(b5 = {}) {
  const kesimpulan = Array.isArray(b5.kesimpulan) ? b5.kesimpulan : (b5.kesimpulan ? [b5.kesimpulan] : []);
  const saran = Array.isArray(b5.saran) ? b5.saran : [];

  return `
    <div id="doc-sec-bab5" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="text-center mb-8">
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">BAB V</h2>
        <h3 class="text-lg font-bold uppercase tracking-wide text-slate-900">PENUTUP</h3>
      </div>

      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">A. Kesimpulan</h4>
        <div class="space-y-3 text-justify leading-relaxed">
          ${kesimpulan.map((k, idx) => `<p contenteditable="true" data-path="bab_5_penutup.kesimpulan.${idx}" class="indent-10 ${EDITABLE_CLS}">${formatAcademicHtml(k)}</p>`).join('')}
        </div>
      </div>

      <div class="mb-6">
        <h4 class="font-bold text-base text-slate-900 mb-2">B. Saran dan Rekomendasi</h4>
        <ol class="list-decimal list-outside pl-6 space-y-1.5 text-justify leading-relaxed">
          ${saran.map((s, idx) => `<li contenteditable="true" data-path="bab_5_penutup.saran.${idx}" class="${EDITABLE_CLS}">${formatAcademicHtml(stripLeadingListPrefix(s))}</li>`).join('')}
        </ol>
      </div>

    </div>
  `;
}

// 9b. DAFTAR PUSTAKA (STANDAR PENULISAN AKADEMIS — HANGING INDENT)
function renderDaftarPustaka(data = {}) {
  const tId = data?.metadata?.template_id || '';
  const dasarHukum = Array.isArray(data?.bab_1_pendahuluan?.dasar_hukum) ? data.bab_1_pendahuluan.dasar_hukum : [];
  const corpus = JSON.stringify({ b1: data?.bab_1_pendahuluan, b2: data?.bab_2_kajian_konseptual }).toLowerCase();

  const entries = [];
  const seen = new Set();
  const addRef = (entry) => {
    const clean = stripLeadingListPrefix(entry);
    if (!clean) return;
    const key = clean.toLowerCase().slice(0, 60);
    if (!seen.has(key)) {
      seen.add(key);
      entries.push(clean);
    }
  };

  dasarHukum.forEach(dh => addRef(dh));
  addRef('Kementerian Pendidikan Dasar dan Menengah Republik Indonesia. (2025). *Panduan Implementasi Kurikulum Merdeka dan Penguatan Profil Lulusan Satuan Pendidikan*. Jakarta: Kemendikdasmen RI.');
  if (corpus.includes('kolb') || corpus.includes('experiential')) {
    addRef('Kolb, D. A. (2015). *Experiential Learning: Experience as the Source of Learning and Development* (2nd ed.). Upper Saddle River, NJ: Pearson Education.');
  }
  if (corpus.includes('bandura') || tId === '7kaih' || tId === 'keagamaan') {
    addRef('Bandura, A. (1977). *Social Learning Theory*. Englewood Cliffs, NJ: Prentice-Hall.');
  }
  if (corpus.includes('wenger') || corpus.includes('knowles') || tId === 'hari-belajar-guru') {
    addRef('Wenger, E. (1998). *Communities of Practice: Learning, Meaning, and Identity*. Cambridge: Cambridge University Press.');
  }
  if (corpus.includes('dewantara') || corpus.includes('ing ngarso') || tId === 'kokurikuler-p5' || tId === '7kaih') {
    addRef('Dewantara, K. H. (2011). *Karya Ki Hadjar Dewantara Bagian Pertama: Pendidikan*. Yogyakarta: Majelis Luhur Persatuan Tamansiswa.');
  }

  entries.sort((a, b) => a.localeCompare(b, 'id'));

  return `
    <div id="doc-sec-pustaka" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0 print:break-after-page">
      <div class="text-center mb-8">
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">DAFTAR PUSTAKA</h2>
      </div>
      <div class="space-y-2.5 text-justify text-sm leading-relaxed">
        ${entries.map(ref => `<p class="pl-8 -indent-8">${formatAcademicHtml(ref)}</p>`).join('')}
      </div>
    </div>
  `;
}

// 10. LAMPIRAN-LAMPIRAN (TATA NASKAH DINAS RESMI & SPESIFIK TIAP TEMPLATE)
function renderLampiran(data, meta, tahun) {
  const templateId = meta.template_id || data.metadata?.template_id || 'kokurikuler-p5';
  const kota = String(meta.kota || meta.kabupaten || '').trim();
  const tglSk = meta.tanggal_pengesahan || `Juli ${tahun}`;
  const ksName = meta.kepala_sekolah || '...........................................';
  const ksNip = meta.nip_kepala_sekolah ? `NIP. ${meta.nip_kepala_sekolah}` : 'NIP. .....................................';
  const dasarSk = Array.isArray(data.bab_1_pendahuluan?.dasar_hukum)
    ? data.bab_1_pendahuluan.dasar_hukum.slice(0, 4)
    : [];

  return `
    <div id="doc-sec-lampiran" class="program-page-sheet bg-white shadow-sm border border-slate-200/90 rounded-sm px-6 py-10 sm:px-14 sm:py-14 scroll-mt-24 print:shadow-none print:border-0 print:rounded-none print:p-0 print:mb-0">
      <div class="text-center mb-8 pt-2">
        <h2 class="text-xl font-bold uppercase tracking-wider text-slate-900">LAMPIRAN-LAMPIRAN</h2>
        <h3 class="text-sm font-medium uppercase text-slate-600 mt-1">Surat Keputusan Tim Pelaksana dan Instrumen Operasional Program</h3>
      </div>

      <!-- Lampiran 1: SK Tim Pelaksana (Tata Naskah Dinas Resmi) -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-3">LAMPIRAN 1: SURAT KEPUTUSAN (SK) TIM PELAKSANA PROGRAM</h4>
        <div class="text-xs text-slate-800 space-y-2.5 text-justify leading-relaxed">
          <div class="font-bold text-center text-slate-900 space-y-0.5 pb-2 border-b border-slate-400">
            <p>KEPUTUSAN KEPALA ${escapeHtml(String(meta.nama_sekolah || 'SEKOLAH').toUpperCase())}</p>
            <p>Nomor: 400.3.5/${escapeHtml(tahun)}/SK-PROG/01</p>
            <p class="pt-1">TENTANG</p>
            <p>PEMBENTUKAN TIM PELAKSANA ${escapeHtml(String(meta.judul_program || 'PROGRAM SEKOLAH').toUpperCase())}</p>
            <p>TAHUN AJARAN ${escapeHtml(meta.tahun_ajaran || '2025/2026')}</p>
          </div>

          <p class="text-center font-bold text-slate-900 pt-1">KEPALA ${escapeHtml(String(meta.nama_sekolah || 'SEKOLAH').toUpperCase())},</p>

          <div class="grid grid-cols-[90px_12px_1fr] gap-y-1">
            <span class="font-bold">Menimbang</span><span>:</span>
            <span>bahwa demi kelancaran, akuntabilitas, dan kesinambungan pelaksanaan ${escapeHtml(meta.judul_program || 'program kerja')} Tahun Ajaran ${escapeHtml(meta.tahun_ajaran || '2025/2026')} di ${escapeHtml(meta.nama_sekolah || 'satuan pendidikan')}, dipandang perlu menetapkan susunan Tim Pelaksana melalui Keputusan Kepala Sekolah;</span>

            <span class="font-bold">Mengingat</span><span>:</span>
            <ol class="list-decimal list-outside pl-4 space-y-0.5">
              ${dasarSk.length > 0
                ? dasarSk.map(dh => `<li>${formatAcademicHtml(stripLeadingListPrefix(dh))};</li>`).join('')
                : '<li>Undang-Undang Nomor 20 Tahun 2003 tentang Sistem Pendidikan Nasional;</li><li>Permendikdasmen Nomor 13 Tahun 2025 tentang Kurikulum pada Satuan Pendidikan;</li>'}
            </ol>
          </div>

          <p class="text-center font-bold text-slate-900 tracking-wider pt-2">MEMUTUSKAN:</p>

          <div class="grid grid-cols-[90px_12px_1fr] gap-y-1">
            <span class="font-bold">Menetapkan</span><span>:</span>
            <span class="font-bold">KEPUTUSAN KEPALA SEKOLAH TENTANG TIM PELAKSANA ${escapeHtml(String(meta.judul_program || 'PROGRAM SEKOLAH').toUpperCase())} TAHUN AJARAN ${escapeHtml(meta.tahun_ajaran || '2025/2026')}.</span>
            <span class="font-bold">KESATU</span><span>:</span>
            <span>Membentuk dan menetapkan susunan personalia Tim Pelaksana Program sebagaimana tercantum dalam tabel lampiran keputusan ini.</span>
            <span class="font-bold">KEDUA</span><span>:</span>
            <span>Tim Pelaksana bertugas merencanakan, melaksanakan, memantau, mengevaluasi, serta melaporkan ketercapaian program secara berkala kepada Kepala Sekolah.</span>
            <span class="font-bold">KETIGA</span><span>:</span>
            <span>Keputusan ini mulai berlaku pada tanggal ditetapkan, dan apabila di kemudian hari terdapat kekeliruan akan dilakukan perbaikan sebagaimana mestinya.</span>
          </div>

          ${Array.isArray(data.bab_3_rencana_program?.tim_pelaksana) && data.bab_3_rencana_program.tim_pelaksana.length > 0 ? `
            <div class="mt-4 pt-3 border-t border-slate-300">
              <p class="font-bold text-slate-900 mb-2">Susunan Personalia Tim Pelaksana:</p>
              <div class="overflow-x-auto">
                <table class="w-full text-xs text-left border border-slate-700 border-collapse bg-white">
                  <thead class="bg-slate-100 uppercase font-bold text-slate-800 border-b border-slate-700">
                    <tr>
                      <th class="p-2 border-r border-slate-500 w-10 text-center">No</th>
                      <th class="p-2 border-r border-slate-500 w-1/4">Jabatan dalam Tim</th>
                      <th class="p-2 border-r border-slate-500 w-1/4">Nama Pelaksana</th>
                      <th class="p-2">Tugas Pokok</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-400">
                    ${data.bab_3_rencana_program.tim_pelaksana.map((t, idx) => `
                      <tr class="hover:bg-slate-50/60">
                        <td class="p-2 border-r border-slate-400 text-center font-mono">${escapeHtml(t.no || idx + 1)}</td>
                        <td class="p-2 border-r border-slate-400 font-bold text-slate-900">${formatAcademicHtml(t.jabatan)}</td>
                        <td class="p-2 border-r border-slate-400 text-slate-800">${escapeHtml(t.nama)}</td>
                        <td class="p-2 text-justify text-slate-700 leading-snug">${formatAcademicHtml(t.tugas)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}

          <div class="flex justify-end pt-6">
            <div class="w-64 text-left text-xs space-y-0.5">
              <div class="grid grid-cols-[90px_10px_1fr]">
                <span>Ditetapkan di</span><span>:</span><span>${escapeHtml(kota)}</span>
                <span>Pada tanggal</span><span>:</span><span>${escapeHtml(tglSk)}</span>
              </div>
              <p class="font-bold text-slate-900 pt-2 pb-14">Kepala ${escapeHtml(meta.nama_sekolah || 'Sekolah')},</p>
              <p class="font-bold underline text-slate-900">${escapeHtml(ksName)}</p>
              <p class="text-slate-600">${escapeHtml(ksNip)}</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Lampiran 2 & 3: Template-Specific Dynamic Attachments -->
      ${renderTemplateSpecificLampiranHtml(templateId, meta)}

    </div>
  `;
}

/**
 * Render dynamic HTML for Lampiran 2 & 3 tailored to each of the 8 templates
 */
export function renderTemplateSpecificLampiranHtml(templateId, meta) {
  const kotaVal = String(meta?.kota || meta?.kabupaten || '').trim();
  const isPurwakarta = meta?.region_profile === 'custom'
    ? false
    : (meta?.region_profile === 'purwakarta' || /purwakarta/i.test(kotaVal));
  if (templateId === 'kokurikuler-p5') {
    return `
      <!-- Lampiran 2: Rubrik Asesmen 8 Dimensi Profil Lulusan -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">LAMPIRAN 2: RUBRIK ASESMEN AUTENTIK 8 DIMENSI PROFIL LULUSAN (SK BSKAP NO. 058/H/KR/2025)</h4>
          <span class="text-xs bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-medium">Rubrik 3 Tingkat SK BSKAP 058/2025</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Format rubrik asesmen autentik 3 tahapan perkembangan berikut digunakan oleh guru/fasilitator untuk memetakan capaian dimensi dan subdimensi Profil Lulusan murid sepanjang kegiatan kokurikuler:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Dimensi &amp; Subdimensi Sasaran</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Berkembang (Menuju Standar)</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Cakap (Standar Kelulusan / SKL)</th>
                <th class="p-2 w-1/4">Mahir (Melampaui Standar)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Keimanan &amp; Ketakwaan (Hubungan dengan Alam)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menunjukkan pemahaman tentang pentingnya menjaga kebersihan lingkungan dengan bimbingan.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Membiasakan menjaga kebersihan lingkungan dan kelestarian alam secara konsisten dan mandiri.</td>
                <td class="p-2 text-slate-600">Menjadi contoh bagi teman dalam kepedulian lingkungan serta berinisiatif menjaga kelestarian alam.</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">2</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Kewargaan (Kewargaan Lokal &amp; Nasional)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Mengenal aturan dan norma sosial yang berlaku di lingkungan keluarga, sekolah, dan masyarakat.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menaati aturan sosial dan berperilaku sesuai norma kebangsaan secara konsisten.</td>
                <td class="p-2 text-slate-600">Menaati aturan serta mengajak teman sebaya mematuhi tata tertib dan bangga beridentitas Indonesia.</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Penalaran Kritis (Penyelesaian Masalah)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyelesaikan masalah sederhana dan menghasilkan solusi namun masih kurang tepat.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyelesaikan masalah sederhana dan menghasilkan solusi yang tepat sesuai konteks kegiatan.</td>
                <td class="p-2 text-slate-600">Mengidentifikasi masalah, menghasilkan solusi inovatif yang tepat, serta merefleksikan prosesnya.</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">4</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Kreativitas (Gagasan Baru &amp; Karya)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Membuat tindakan atau karya sederhana yang kreatif dengan meniru contoh fasilitator.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Membuat karya sederhana yang kreatif dengan memadukan berbagai ide sesuai minatnya.</td>
                <td class="p-2 text-slate-600">Membuat karya inovatif berdampak nyata serta mampu mengapresiasi dan mengkritisi karya secara konstruktif.</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">5</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Kolaborasi (Kerja Sama &amp; Berbagi)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Mulai bekerja sama dengan teman sebaya dalam kelompok dengan bimbingan dan arahan guru.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Bekerjasama dengan teman, membagi tugas secara adil, dan bertanggung jawab atas hasil tim.</td>
                <td class="p-2 text-slate-600">Membangun koordinasi tim yang efektif, menjaga kekompakan, dan mendorong tercapainya tujuan kelompok.</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">6</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Kemandirian (Bertanggung Jawab)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Melakukan upaya mencapai target tugas kokurikuler sesuai arahan yang diberikan guru.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menetapkan target kerja mandiri dan berusaha menuntaskan tugas kelompok tepat waktu.</td>
                <td class="p-2 text-slate-600">Menetapkan tujuan belajar mandiri, tuntas mengerjakannya, dan bertanggung jawab penuh atas hasilnya.</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">7</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Kesehatan (Pola Hidup Bersih &amp; Lingkungan)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Mengenal kebiasaan hidup bersih dan pentingnya menjaga kebersihan tempat kegiatan.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Membiasakan hidup bersih dan berperan aktif memilah sampah di area kegiatan sekolah.</td>
                <td class="p-2 text-slate-600">Menjadi teladan hidup sehat, menginisiasi kebersihan lingkungan, dan menjaga kebugaran tim.</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">8</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Komunikasi (Menyimak &amp; Berbicara)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyimak instruksi kegiatan dan menyampaikan pendapat sederhana namun belum terstruktur.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyampaikan gagasan kelompok dengan lafal jelas, runtut, santun, dan menanggapi pertanyaan secara tepat.</td>
                <td class="p-2 text-slate-600">Mempresentasikan hasil karya secara percaya diri, persuasif, komunikatif, dan memfasilitasi diskusi tim.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lampiran 3: Lembar Refleksi Diri Murid -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: LEMBAR REFLEKSI DIRI MURID (KOKURIKULER PROFIL LULUSAN)</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Lembar refleksi ini diisi oleh setiap murid pada akhir gelaran aksi kegiatan untuk mengevaluasi pemahaman bermakna dan kontribusi belajarnya:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300">Pernyataan Refleksi Murid</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center">Sangat Setuju</th>
                <th class="p-2 border-r border-slate-300 w-20 text-center">Setuju</th>
                <th class="p-2 border-r border-slate-300 w-20 text-center">Ragu-ragu</th>
                <th class="p-2 w-24 text-center">Tidak Setuju</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300">Saya memahami tujuan dan kebermanfaatan tema projek ini bagi diri dan lingkungan.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 text-center text-slate-300">○</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">2</td>
                <td class="p-2 border-r border-slate-300">Saya aktif terlibat dan membagi tugas secara adil bersama teman satu kelompok.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 text-center text-slate-300">○</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300">Saya berani mengemukakan ide dan mendengarkan masukan dari anggota kelompok lain.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 text-center text-slate-300">○</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">4</td>
                <td class="p-2 border-r border-slate-300">Saya bangga dengan produk/aksi nyata yang dihasilkan oleh kelompok saya.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 text-center text-slate-300">○</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">5</td>
                <td class="p-2 border-r border-slate-300">Saya bertekad melanjutkan kebiasaan positif yang dipelajari selama projek di kehidupan sehari-hari.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                <td class="p-2 text-center text-slate-300">○</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (templateId === '7kaih') {
    const kebiasaanList = [
      'Bangun Pagi (Mandiri tepat waktu & merapikan tempat tidur)',
      'Beribadah (Melaksanakan ibadah harian & berdoa dengan tertib)',
      'Berolahraga (Senam Anak Indonesia Hebat / aktivitas fisik bugar)',
      'Makan Sehat dan Bergizi (Sarapan bergizi seimbang & bawa bekal/tumbler)',
      'Gemar Belajar (Membaca mandiri 15 menit & menuntaskan tugas belajar)',
      'Bermasyarakat (Budaya 5S, berbakti pada orang tua & peduli lingkungan)',
      'Tidur Cepat (Istirahat malam tepat waktu & membatasi layar gawai)',
    ];

    return `
      <!-- Lampiran 2: Jurnal 7 KAIH -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">${isPurwakarta ? 'LAMPIRAN 2: JURNAL MINGGUAN 7 KEBIASAAN ANAK INDONESIA HEBAT (7 KAIH) &amp; 7 POÉ ATIKAN' : 'LAMPIRAN 2: JURNAL MINGGUAN 7 KEBIASAAN ANAK INDONESIA HEBAT (7 KAIH)'}</h4>
          <span class="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-medium">Buku Kendali Harian</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          ${isPurwakarta
            ? 'Format instrumen berikut memadukan 7 Kebiasaan Anak Indonesia Hebat dengan kearifan lokal 7 Poé Atikan Purwakarta Istimewa sebagai sarana kendali habituasi harian murid:'
            : 'Format instrumen berikut digunakan sebagai sarana kendali habituasi harian 7 Kebiasaan Anak Indonesia Hebat bagi murid di sekolah dan di rumah:'}
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-1/3">${isPurwakarta ? 'Fokus Pembiasaan (7 KAIH &amp; 7 Poé Atikan)' : 'Fokus Pembiasaan (7 KAIH Nasional)'}</th>
                <th class="p-1 border-r border-slate-300 w-12 text-center">Sen${isPurwakarta ? '<br><span class="text-[10px] font-normal text-slate-500">Ajeg</span>' : ''}</th>
                <th class="p-1 border-r border-slate-300 w-12 text-center">Sel${isPurwakarta ? '<br><span class="text-[10px] font-normal text-slate-500">Mapag</span>' : ''}</th>
                <th class="p-1 border-r border-slate-300 w-12 text-center">Rab${isPurwakarta ? '<br><span class="text-[10px] font-normal text-slate-500">Maneuh</span>' : ''}</th>
                <th class="p-1 border-r border-slate-300 w-12 text-center">Kam${isPurwakarta ? '<br><span class="text-[10px] font-normal text-slate-500">Nyanding</span>' : ''}</th>
                <th class="p-1 border-r border-slate-300 w-12 text-center">Jum${isPurwakarta ? '<br><span class="text-[10px] font-normal text-slate-500">Nyucikeun</span>' : ''}</th>
                <th class="p-2 text-center">Catatan &amp; Paraf Guru</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${kebiasaanList.map((kb, idx) => `
                <tr>
                  <td class="p-2 border-r border-slate-300 text-center font-mono">${idx + 1}</td>
                  <td class="p-2 border-r border-slate-300 font-medium text-slate-800">${kb}</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                  <td class="p-2 text-center text-slate-400 text-[11px]">Paraf: .........</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <p class="text-[11px] text-slate-500 italic mt-2">
          *Petunjuk: Berikan tanda centang (✓) pada hari anak mempraktikkan kebiasaan secara mandiri. Paraf orang tua dibubuhkan setiap akhir pekan.
        </p>
      </div>

      <!-- Lampiran 3: Lembar Observasi Supervisi -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: LEMBAR OBSERVASI DAN MONITORING SUPERVISI PEMBIASAAN MURID</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Digunakan dalam supervisi berkala oleh Wali Kelas, Kepala Sekolah, dan Pengawas Pembina untuk mengevaluasi habituasi positif:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-1/4">Aspek Observasi Karakter</th>
                <th class="p-2 border-r border-slate-300 w-1/2">Fakta & Catatan Pelaksanaan</th>
                <th class="p-2">Rencana Tindak Lanjut & Apresiasi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">1. Ketertiban &amp; Pembiasaan 5S di Gerbang Sekolah</td>
                <td class="p-2 border-r border-slate-300 text-slate-400 italic text-xs">[Isi fakta hasil observasi lapangan: persentase ketepatan waktu &amp; praktik 5S]</td>
                <td class="p-2 text-slate-400 italic text-xs">[Isi rencana tindak lanjut &amp; apresiasi kelas/murid]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">2. Konsistensi Pengisian Jurnal 7 KAIH Mandiri</td>
                <td class="p-2 border-r border-slate-300 text-slate-400 italic text-xs">[Isi rekap persentase jurnal terisi &amp; divalidasi paraf orang tua]</td>
                <td class="p-2 text-slate-400 italic text-xs">[Isi tindak lanjut pembinaan &amp; apresiasi bintang kebaikan]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">3. Keterlibatan &amp; Kolaborasi Orang Tua Setiap Pekan</td>
                <td class="p-2 border-r border-slate-300 text-slate-400 italic text-xs">[Isi catatan partisipasi paguyuban kelas &amp; pendampingan rumah]</td>
                <td class="p-2 text-slate-400 italic text-xs">[Isi rencana pertemuan parenting / komunikasi lanjutan]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">4. Iklim Kelas Kondusif &amp; Penumbuhan Empati Murid</td>
                <td class="p-2 border-r border-slate-300 text-slate-400 italic text-xs">[Isi catatan kondisi interaksi sosial &amp; pencegahan perundungan]</td>
                <td class="p-2 text-slate-400 italic text-xs">[Isi rencana penguatan refleksi empati &amp; pendampingan]</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (templateId === 'hari-belajar-guru') {
    return `
      <!-- Lampiran 2: Jurnal Refleksi Kombel -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">LAMPIRAN 2: JURNAL REFLEKSI KOMUNITAS BELAJAR (KOMBEL) GURU</h4>
          <span class="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-medium">Siklus Inkuiri Guru</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Instrumen siklus inkuiri Komunitas Belajar guru dalam mendiagnosis kebutuhan belajar murid, berbagi praktik baik, dan evaluasi pengajaran:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Tahapan Siklus Kombel</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Fokus Topik Pembelajaran</th>
                <th class="p-2 border-r border-slate-300 w-1/3">Temuan Masalah & Solusi Disepakati</th>
                <th class="p-2 text-center">PIC / RTL</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Siklus 1: Rencanakan (Plan)</td>
                <td class="p-2 border-r border-slate-300">Diferensiasi Pembelajaran & Asesmen Awal</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Murid memiliki rentang kesiapan beragam; guru menyiapkan scaffolding materi bertingkat.</td>
                <td class="p-2 text-center text-slate-700 font-medium">Tim Guru Fase</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">2</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Siklus 2: Terapkan (Do)</td>
                <td class="p-2 border-r border-slate-300">Pemanfaatan Media Visual Interaktif & AI</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Meningkatkan antusiasme dan pemahaman konsep sains/matematika secara konkret.</td>
                <td class="p-2 text-center text-slate-700 font-medium">Guru Penggerak</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Siklus 3: Evaluasi (Check)</td>
                <td class="p-2 border-r border-slate-300">Analisis Hasil Formatif & Penilaian Karakter</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Mendeteksi miskonsepsi dasar membaca pemahaman dan numerasi soal cerita.</td>
                <td class="p-2 text-center text-slate-700 font-medium">Semua Guru</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">4</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Siklus 4: Refleksi (Act)</td>
                <td class="p-2 border-r border-slate-300">Penyusunan Praktik Baik & Modifikasi Modul</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyusun bank soal reflektif dan modul ajar yang lebih ramah gaya belajar anak.</td>
                <td class="p-2 text-center text-slate-700 font-medium">Koord. Kurikulum</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lampiran 3: Daftar Hadir Kombel -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: FORMAT DAFTAR HADIR DAN NOTULA SESI HARI BELAJAR GURU (HBG)</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Format daftar hadir pertemuan rutin komunitas belajar pendidik sebagai dokumen bukti fisik keterlaksanaan program:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Hari / Tanggal</th>
                <th class="p-2 border-r border-slate-300 w-1/3">Nama Pendidik / NIP</th>
                <th class="p-2 border-r border-slate-300 w-1/5">Jabatan / Kelas</th>
                <th class="p-2 text-center">Tanda Tangan</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${[1, 2, 3, 4, 5].map(n => `
                <tr>
                  <td class="p-2 border-r border-slate-300 text-center font-mono">${n}</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">........................</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">........................</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">........................</td>
                  <td class="p-2 text-center text-slate-400 italic">........................</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (templateId === 'literasi') {
    const fokusLiterasiRaw = Array.isArray(meta?.spesifik_input?.fokus)
      ? meta.spesifik_input.fokus.join(', ')
      : String(meta?.spesifik_input?.fokus || '');
    const isSelasaPagi = /selasa|20\s*[-–]\s*30|membaca bersama/i.test(fokusLiterasiRaw);
    return `
      <!-- Lampiran 2: Jurnal Membaca Pohon Geulis / Literasi Selasa Pagi -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">${isSelasaPagi ? 'LAMPIRAN 2: JURNAL MEMBACA MURID (PEMBIASAAN LITERASI SELASA PAGI &amp; POHON GEULIS)' : 'LAMPIRAN 2: JURNAL MEMBACA HARIAN MURID (POHON GEULIS LITERASI)'}</h4>
          <span class="text-xs bg-teal-50 text-teal-700 border border-teal-500/20 px-2 py-0.5 rounded font-medium">${isSelasaPagi ? 'Literasi Selasa Pagi 20–30 Menit' : 'Kartu Literasi Rutin'}</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          ${isSelasaPagi
            ? 'Kartu kendali kegiatan Pembiasaan Literasi Selasa Pagi (membaca bersama 20–30 menit sebelum jam pelajaran dimulai) serta pemanfaatan pojok baca kelas:'
            : 'Kartu kendali membaca sebelum pelajaran dimulai dan pemanfaatan pojok baca kelas:'}
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center">Hari / Tanggal</th>
                <th class="p-2 border-r border-slate-300 w-1/3">Judul Buku & Pengarang</th>
                <th class="p-2 border-r border-slate-300 w-20 text-center">Hal. Dibaca</th>
                <th class="p-2 border-r border-slate-300">Nilai Moral / Budi Pekerti</th>
                <th class="p-2 w-20 text-center">Paraf Guru</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${[1, 2, 3, 4, 5].map(idx => `
                <tr>
                  <td class="p-2 border-r border-slate-300 text-center font-mono">${idx}</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic text-center">... / ... / 2025</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">................................................</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">Hal. ... - ...</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">................................................</td>
                  <td class="p-2 text-center text-slate-400 italic">______</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lampiran 3: Rubrik Asesmen Literasi -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: RUBRIK ASESMEN KEMAMPUAN RESENSI & PRESENTASI BACAAN MURID</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Format penilaian saat kegiatan berbagi intisari buku cerita di hadapan rekan sekelas / festival literasi:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-1/4">Aspek Keterampilan Literasi</th>
                <th class="p-2 border-r border-slate-300 w-1/3">Kriteria Sangat Baik (SB)</th>
                <th class="p-2 border-r border-slate-300 w-1/3">Kriteria Berkembang (B)</th>
                <th class="p-2">Catatan Guru</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">1. Kelancaran & Keberanian Bercerita</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyampaikan alur cerita secara runtut, ekspresif, dan percaya diri tinggi.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menceritakan garis besar cerita dengan bimbingan dan arahan sesekali.</td>
                <td class="p-2 text-slate-400 italic">.............</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">2. Pemahaman Isi & Watak Tokoh</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menganalisis konflik utama serta watak tokoh secara tepat dan mendalam.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyebutkan nama-nama tokoh dan alur sederhana secara umum.</td>
                <td class="p-2 text-slate-400 italic">.............</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">3. Penerapan Pesan Budi Pekerti</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Mampu menghubungkan hikmah bacaan ke dalam teladan perilaku sehari-hari.</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Menyebutkan pesan moral cerita namun belum mengaitkannya ke diri sendiri.</td>
                <td class="p-2 text-slate-400 italic">.............</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (templateId === 'uks') {
    return `
      <!-- Lampiran 2: Skrining UKS -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">LAMPIRAN 2: FORMAT SKRINING KESEHATAN BERKALA MURID</h4>
          <span class="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-medium">Rekam Medis Sederhana UKS</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Format rekam pemeriksaan kesehatan fisik sederhana murid berkala bekerja sama dengan Puskesmas:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Nama Murid</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center">TB (cm) / BB (kg)</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center">Status Gizi</th>
                <th class="p-2 border-r border-slate-300">Kesehatan Gigi & Mata</th>
                <th class="p-2 text-center">Catatan / Rujukan</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${[1, 2, 3, 4, 5].map(n => `
                <tr>
                  <td class="p-2 border-r border-slate-300 text-center font-mono">${n}</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">....................................</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">... cm / ... kg</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">Baik / Cukup</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">Gigi bersih / Penglihatan normal</td>
                  <td class="p-2 text-center text-slate-400 italic">-</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lampiran 3: Inspeksi Sanitasi & Kantin -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: LEMBAR INSPEKSI KESEHATAN LINGKUNGAN & KANTIN SEHAT SEKOLAH</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Instrumen audit berkala higienitas lingkungan sekolah, sanitasi jamban, dan makanan kantin:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-1/4">Komponen Lingkungan Sehat</th>
                <th class="p-2 border-r border-slate-300 w-1/2">Standar Kelayakan UKS</th>
                <th class="p-2 border-r border-slate-300 w-1/6 text-center">Temuan Lapangan</th>
                <th class="p-2 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">1. Sarana Cuci Tangan Pakai Sabun (CTPS)</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Air bersih mengalir lancar, sabun cuci tangan selalu tersedia di depan tiap ruang kelas.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">Berfungsi baik</td>
                <td class="p-2 text-center text-emerald-600 font-semibold">Memenuhi</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">2. Sanitasi Jamban / Toilet Murid</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Kering, bersih, tidak berbau, tersedia air bersih cukup, terpisah laki-laki dan perempuan.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">Bersih & higienis</td>
                <td class="p-2 text-center text-emerald-600 font-semibold">Memenuhi</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">3. Higienitas Makanan Kantin Sekolah</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Makanan tertutup rapat, bergizi seimbang, bebas bahan pengawet/pewarna sintetis berbahaya.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">Bebas 5P sintetis</td>
                <td class="p-2 text-center text-emerald-600 font-semibold">Memenuhi</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">4. Pengelolaan Wadah Sampah Tertutup</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Tersedia tempat sampah pilah tertutup dan dilakukan pengosongan berkala setiap hari.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">Pilah 3 warna</td>
                <td class="p-2 text-center text-emerald-600 font-semibold">Memenuhi</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (templateId === 'adiwiyata') {
    return `
      <!-- Lampiran 2: Monitoring PBLHS -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">${isPurwakarta ? 'LAMPIRAN 2: LEMBAR MONITORING AKSI PBLHS &amp; TATANEN DI BALE ATIKAN (TdBA)' : 'LAMPIRAN 2: LEMBAR MONITORING AKSI PEDULI DAN BERBUDAYA LINGKUNGAN HIDUP (PBLHS)'}</h4>
          <span class="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-medium">${isPurwakarta ? 'Aksi Lingkungan &amp; TdBA' : 'Aksi Lingkungan PBLHS'}</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Instrumen pemantauan aksi peduli lingkungan hidup, budidaya kebun organik, dan konservasi alam berbasis kearifan lokal:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-1/4">Area Aksi Lingkungan</th>
                <th class="p-2 border-r border-slate-300 w-1/2">Indikator Keterlaksanaan</th>
                <th class="p-2 border-r border-slate-300 text-center">Kondisi Lapangan</th>
                <th class="p-2 text-center">RTL Perawatan</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300 font-semibold">${isPurwakarta ? 'Kebun Sekolah &amp; TdBA Organik' : 'Kebun Edukasi &amp; Penghijauan Sekolah'}</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Penanaman sayur organik, toga, pemupukan kompos mandiri, dan edukasi ketahanan pangan.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">[Isi kondisi lapangan]</td>
                <td class="p-2 text-center text-slate-400 italic">[Isi rencana tindak lanjut]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">2</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Reduksi Sampah Plastik</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Budaya membawa wadah bekal dan tumbler minum sendiri (Zero Waste School).</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">[Isi persentase bawa tumbler]</td>
                <td class="p-2 text-center text-slate-400 italic">[Isi tindak lanjut kantin sehat]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Pemilahan Sampah 3R</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Ketersediaan dan pemilahan tempat sampah organik, anorganik, dan residu terawat baik.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">[Isi status ketersediaan]</td>
                <td class="p-2 text-center text-slate-400 italic">[Isi tindak lanjut bank sampah]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">4</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Konservasi Energi & Air</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Pemanfaatan ventilasi alami, mematikan kran air setelah digunakan, dan sumur resapan/biopori.</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">[Isi kondisi lapangan]</td>
                <td class="p-2 text-center text-slate-400 italic">[Isi rencana pemeliharaan]</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lampiran 3: Inventarisasi Sampah -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: FORMULIR INVENTARISASI REDUKSI TIMBULAN SAMPAH SEKOLAH</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Pencatatan estimasi reduksi timbulan sampah satuan pendidikan melalui aksi pemilahan dan daur ulang:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-1/3">Kategori Sampah Sekolah</th>
                <th class="p-2 border-r border-slate-300 w-1/5 text-center">Estimasi Vol / Pekan</th>
                <th class="p-2 border-r border-slate-300 w-1/3">Metode Pengolahan / Reduksi</th>
                <th class="p-2 text-center">Penanggung Jawab</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">1. Daun & Ranting Kering</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono">± 15 Kg</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">${isPurwakarta ? 'Diolah menjadi pupuk kompos organik kebun TdBA' : 'Diolah menjadi pupuk kompos organik kebun sekolah'}</td>
                <td class="p-2 text-center text-slate-700 font-medium">${isPurwakarta ? 'Pokja Kompos &amp; TdBA' : 'Pokja Kompos &amp; Kebun Sekolah'}</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">2. Kertas & Kardus Bekas</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono">± 5 Kg</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Dikumpulkan di Bank Sampah untuk didaur ulang</td>
                <td class="p-2 text-center text-slate-700 font-medium">Pokja Bank Sampah</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">3. Botol Plastik & Kemasan</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono">± 2 Kg</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Diminimalisir lewat himbauan bekal ramah lingkungan</td>
                <td class="p-2 text-center text-slate-700 font-medium">Seluruh Pendidik</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (templateId === 'keagamaan') {
    return `
      <!-- Lampiran 2: Buku Mutaba'ah Yaumiyah -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">LAMPIRAN 2: BUKU KENDALI IBADAH HARIAN MURID (MUTABA'AH YAUMIYAH)</h4>
          <span class="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-medium">Mutaba'ah Yaumiyah</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Instrumen pemantauan ibadah wajib, sholat dhuha, tadarus Al-Qur’an / surat pendek, dan amal sholeh harian murid:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center">Hari / Tgl</th>
                <th class="p-2 border-r border-slate-300 w-1/3 text-center">Sholat Fardhu 5 Waktu</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center">Sholat Dhuha</th>
                <th class="p-2 border-r border-slate-300">Tadarus / Hafalan</th>
                <th class="p-2 w-20 text-center">Paraf Ortu</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${[1, 2, 3, 4, 5].map(idx => `
                <tr>
                  <td class="p-2 border-r border-slate-300 text-center font-mono">${idx}</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic text-center">Hari ke-${idx}</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-500 text-[11px]">Sub / Dzu / Ash / Mag / Isy</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-300">○</td>
                  <td class="p-2 border-r border-slate-300 text-slate-400 italic">Juz 'Amma / Doa Harian</td>
                  <td class="p-2 text-center text-slate-400 italic">______</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lampiran 3: Evaluasi Akhlak Mulia -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: LEMBAR EVALUASI PEMBIASAAN AKHLAK MULIA & PERILAKU SOSIAL</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Format pemantauan budi pekerti, kejujuran, dan kesantunan anak dalam pergaulan di sekolah:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-1/4">Indikator Akhlak Mulia</th>
                <th class="p-2 border-r border-slate-300 w-1/2">Bentuk Perilaku Nyata yang Diamati</th>
                <th class="p-2">Catatan Guru Pembimbing</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">1. Adab & Kesantunan Bertutur Kata</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Membiasakan kata tolong, maaf, terima kasih, dan permisi saat berinteraksi.</td>
                <td class="p-2 text-slate-400 italic">Konsisten diterapkan</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">2. Kejujuran & Sportivitas</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Berani berkata jujur saat berbuat salah dan tidak menyontek saat asesmen berlangsung.</td>
                <td class="p-2 text-slate-400 italic">Sangat baik</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">3. Kepedulian Sosial & Kedermawanan</td>
                <td class="p-2 border-r border-slate-300 text-slate-600">Rutin menyisihkan infaq Jumat serta memiliki kepekaan membantu teman yang kesulitan.</td>
                <td class="p-2 text-slate-400 italic">Aktif berinfaq</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else if (templateId === 'kalender-sekolah') {
    return `
      <!-- KARTU SHOWCASE TEMPLATE EXCEL RESMI KALENDER PENDIDIKAN -->
      <div class="mb-10 no-print relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 p-6 sm:p-7 text-white shadow-xl border border-emerald-500/30">
        <div class="absolute -right-8 -bottom-8 w-56 h-56 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none"></div>
        <div class="absolute right-1/3 -top-10 w-44 h-44 bg-teal-500/10 rounded-full blur-2xl pointer-events-none"></div>

        <div class="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div class="space-y-2">
            <div class="inline-flex items-center gap-2 bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 rounded-full text-xs font-semibold text-emerald-300 backdrop-blur-xs">
              <i class="fa-solid fa-file-excel text-emerald-400"></i>
              <span>Template Microsoft Excel Resmi (.xlsx)</span>
              <span class="bg-emerald-500/30 text-[10px] px-1.5 py-0.5 rounded-full font-mono">3 Worksheet Lengkap</span>
            </div>
            <h3 class="text-xl sm:text-2xl font-black tracking-tight text-white">
              Kalender Pendidikan Format Spreadsheet Excel (.xlsx)
            </h3>
            <p class="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
              Dokumen kalender pendidikan satuan pendidikan resmi berformat Microsoft Excel (.xlsx) siap pakai dengan desain rapi, palet warna elegan, dan panel beku (freeze panes). Terbagi menjadi 3 sheet: Tanggal Penting, Matriks Kalender Pendidikan 12 Bulan (Juli–Juni), serta Kaldik Portrait lengkap dengan perhitungan Hari Kalender (HK) dan Hari Efektif (HE)${isPurwakarta ? ' yang diselaraskan dengan agenda karakter Purwakarta (7 Poé Atikan / TdBA)' : ''}.
            </p>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <span class="text-[11px] bg-white/10 text-emerald-200 px-2.5 py-1 rounded-lg border border-white/10"><i class="fa-solid fa-table-cells mr-1.5 text-emerald-400"></i>Sheet 1: Tanggal Penting</span>
              <span class="text-[11px] bg-white/10 text-emerald-200 px-2.5 py-1 rounded-lg border border-white/10"><i class="fa-solid fa-calculator mr-1.5 text-emerald-400"></i>Sheet 2: Kalender Pendidikan</span>
              <span class="text-[11px] bg-white/10 text-emerald-200 px-2.5 py-1 rounded-lg border border-white/10"><i class="fa-solid fa-calendar-days mr-1.5 text-emerald-400"></i>Sheet 3: Kaldik Portrait</span>
            </div>
          </div>

          <div class="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button type="button" onclick="window.downloadKaldikExcel &amp;&amp; window.downloadKaldikExcel()"
                    class="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-95 text-slate-950 font-black text-xs sm:text-sm shadow-xl shadow-emerald-950/50 transition-all cursor-pointer">
              <i class="fa-solid fa-file-excel text-base text-emerald-950"></i>
              <span>Unduh Kalender Excel (.xlsx)</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Lampiran 2: Matriks Rincian Pekan Efektif (RPE) 12 Bulan -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h4 class="font-bold text-base text-slate-900">LAMPIRAN 2: MATRIKS RINCIAN PEKAN EFEKTIF (RPE) 12 BULAN TAHUN AJARAN ${meta.tahun_ajaran || '2026/2027'}</h4>
            <p class="text-xs text-slate-500 font-sans mt-0.5">
              ${isPurwakarta
                ? 'Acuan Yuridis: Surat Edaran Kadisdik Purwakarta No. 400.3.5/2367-Dikdas/2026 &amp; Permendikdasmen RI No. 13 Tahun 2025'
                : 'Acuan Yuridis: Pedoman Kalender Pendidikan Dinas Pendidikan Setempat &amp; Permendikdasmen RI No. 13 Tahun 2025'}
            </p>
          </div>
          <span class="text-xs bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded font-semibold font-sans">
            Total 36 Pekan Efektif Belajar
          </span>
        </div>
        <p class="text-xs text-slate-600 mb-4 text-justify">
          ${isPurwakarta
            ? 'Berdasarkan ketentuan Disdik Purwakarta, perhitungan pekan efektif mensyaratkan minimal 3 hari belajar efektif dalam satu pekan kalender. Matriks berikut merinci perhitungan pekan efektif per semester untuk Tahun Ajaran 2026/2027:'
            : 'Berdasarkan pedoman kalender pendidikan Dinas Pendidikan setempat, perhitungan pekan efektif mensyaratkan minimal 3 hari belajar efektif dalam satu pekan kalender. Matriks berikut merinci perhitungan pekan efektif per semester untuk Tahun Ajaran 2026/2027:'}
        </p>

        <!-- Tabel RPE Semester 1 (Ganjil) -->
        <div class="mb-5 overflow-x-auto bg-white rounded-lg border border-slate-300 shadow-2xs">
          <div class="bg-indigo-900 text-white px-3 py-1.5 text-xs font-bold font-sans flex items-center justify-between">
            <span>SEMESTER 1 (GANJIL) • JULI - DESEMBER 2026</span>
            <span class="text-indigo-200 font-normal">Target: 18 Pekan Efektif</span>
          </div>
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-28">Bulan</th>
                <th class="p-2 border-r border-slate-300 w-20 text-center">Jml Pekan</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center text-emerald-800 bg-emerald-50/60">Pekan Efektif</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center text-rose-800 bg-rose-50/60">Tdk Efektif</th>
                <th class="p-2">Keterangan Agenda &amp; Alasan Tidak Efektif</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Juli 2026</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">2</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">3</td>
                <td class="p-2 text-slate-600 text-[11px]">${isPurwakarta ? 'Libur Akhir TP 2025/2026 (1–10 Jul), MPLS Ramah Anak (13–17 Jul), Peringatan Hari Jadi Purwakarta ke-195 (20 Jul)' : 'Libur Akhir TP 2025/2026 (1–10 Jul), MPLS Ramah Anak (13–17 Jul), Penguatan Budaya Positif Awal Tahun'}</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">2</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Agustus 2026</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">4</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">1</td>
                <td class="p-2 text-slate-600 text-[11px]">KBM Efektif; Hari Pramuka ke-65 (14 Agu), HUT RI ke-81 (17 Agu), Maulid Nabi Muhammad SAW (25 Agu), 1 pekan cadangan</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300 font-semibold">September 2026</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">4</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">1</td>
                <td class="p-2 text-slate-600 text-[11px]">${isPurwakarta ? 'Hari Udara Bersih TdBA (7 Sep), Hari Bambu TdBA (18 Sep), Asesmen Sumatif Tengah Semester / STS Ganjil (21–25 Sep)' : 'Aksi Lingkungan Sekolah, Asesmen Sumatif Tengah Semester / STS Ganjil (21–25 Sep)'}</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">4</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Oktober 2026</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">4</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">1</td>
                <td class="p-2 text-slate-600 text-[11px]">KBM Efektif; Hari Kesaktian Pancasila (1 Okt), Peringatan Hari Sumpah Pemuda (28 Okt), 1 pekan cadangan</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">5</td>
                <td class="p-2 border-r border-slate-300 font-semibold">November 2026</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">4</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">1</td>
                <td class="p-2 text-slate-600 text-[11px]">KBM Efektif; Hari Pahlawan Nasional (10 Nov), Hari Guru Nasional &amp; HUT PGRI ke-81 (25 Nov), Mulai SAS Ganjil (30 Nov)</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">6</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Desember 2026</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-slate-400 bg-emerald-50/30">0</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">5</td>
                <td class="p-2 text-slate-600 text-[11px]">Asesmen Sumatif Akhir Semester / SAS Ganjil (30 Nov–11 Des), Pengolahan Nilai (14–18 Des), Titimangsa (21 Des), Pembagian Rapor (22–23 Des), Natal (24–25 Des), Libur Smt 1 (28 Des–8 Jan)</td>
              </tr>
            </tbody>
            <tfoot class="bg-indigo-50 font-bold border-t-2 border-indigo-200">
              <tr>
                <td colspan="2" class="p-2 text-right border-r border-slate-300 uppercase tracking-wider text-indigo-900">JUMLAH SEMESTER 1 (GANJIL):</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono font-black text-indigo-900">30</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono font-black text-emerald-800 bg-emerald-100/70 text-sm">18 PEKAN</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono font-black text-rose-800 bg-rose-100/70 text-sm">12 PEKAN</td>
                <td class="p-2 text-slate-700 text-[11px] font-semibold">Target minimal 18 pekan efektif semester ganjil terpenuhi (100%)</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Tabel RPE Semester 2 (Genap) -->
        <div class="mb-4 overflow-x-auto bg-white rounded-lg border border-slate-300 shadow-2xs">
          <div class="bg-indigo-900 text-white px-3 py-1.5 text-xs font-bold font-sans flex items-center justify-between">
            <span>SEMESTER 2 (GENAP) • JANUARI - JUNI 2027</span>
            <span class="text-indigo-200 font-normal">Target: 18 Pekan Efektif (16 Pekan Kelas 6)</span>
          </div>
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-28">Bulan</th>
                <th class="p-2 border-r border-slate-300 w-20 text-center">Jml Pekan</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center text-emerald-800 bg-emerald-50/60">Pekan Efektif</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center text-rose-800 bg-rose-50/60">Tdk Efektif</th>
                <th class="p-2">Keterangan Agenda &amp; Alasan Tidak Efektif</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Januari 2027</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">3</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">2</td>
                <td class="p-2 text-slate-600 text-[11px]">Tahun Baru 2027 (1 Jan), Lanjutan Libur Smt 1 (1–8 Jan), Hari Pertama KBM Smt 2 (11 Jan), 1 pekan cadangan</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">2</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Februari 2027</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">3</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">2</td>
                <td class="p-2 text-slate-600 text-[11px]">${isPurwakarta ? 'Peringatan Isra Mi\'raj / Rajaban (5 Feb), Libur Awal Ramadhan 1448 H (8–10 Feb), Masantren di Sakola Ramadhan (11–28 Feb), 1 pekan cadangan' : 'Peringatan Isra Mi\'raj (5 Feb), Libur Awal Ramadhan 1448 H (8–10 Feb), Pesantren Kilat Ramadhan (11–28 Feb), 1 pekan cadangan'}</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Maret 2027</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">3</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">2</td>
                <td class="p-2 text-slate-600 text-[11px]">${isPurwakarta ? 'Lanjutan Masantren Ramadhan (1–5 Mar), Libur Idul Fitri 1448 H &amp; Nyepi (8–12 Mar), STS Genap (22–26 Mar)' : 'Lanjutan Pesantren Kilat Ramadhan (1–5 Mar), Libur Idul Fitri 1448 H &amp; Nyepi (8–12 Mar), STS Genap (22–26 Mar)'}</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">4</td>
                <td class="p-2 border-r border-slate-300 font-semibold">April 2027</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">4</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">1</td>
                <td class="p-2 text-slate-600 text-[11px]">${isPurwakarta ? 'KBM Efektif; Peringatan Hari Kartini (21 Apr), Peringatan Hari Bumi Sedunia TdBA (22 Apr), 1 pekan cadangan' : 'KBM Efektif; Peringatan Hari Kartini (21 Apr), Peringatan Hari Bumi Sedunia (22 Apr), 1 pekan cadangan'}</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">5</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Mei 2027</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-emerald-700 bg-emerald-50/30">5</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 bg-rose-50/30">0</td>
                <td class="p-2 text-slate-600 text-[11px]">KBM Efektif (Kelas 1–5); Hardiknas (2 Mei), PSAJ Khusus Kelas 6 (10–15 Mei), Hari Raya Idul Adha 1448 H (17 Mei), Harkitnas/Waisak (20 Mei)</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">6</td>
                <td class="p-2 border-r border-slate-300 font-semibold">Juni 2027</td>
                <td class="p-2 border-r border-slate-300 text-center">5</td>
                <td class="p-2 border-r border-slate-300 text-center font-bold text-slate-400 bg-emerald-50/30">0</td>
                <td class="p-2 border-r border-slate-300 text-center text-rose-600 bg-rose-50/30">5</td>
                <td class="p-2 text-slate-600 text-[11px]">Hari Lahir Pancasila (1 Jun), ASAT Genap (7–18 Jun), 1 Muharram 1449 H (16 Jun), Pengolahan Nilai (21–23 Jun), Titimangsa (24 Jun), Pembagian Rapor (25 Jun), Libur Akhir TP (28 Jun–9 Jul)</td>
              </tr>
            </tbody>
            <tfoot class="bg-indigo-50 font-bold border-t-2 border-indigo-200">
              <tr>
                <td colspan="2" class="p-2 text-right border-r border-slate-300 uppercase tracking-wider text-indigo-900">JUMLAH SEMESTER 2 (GENAP):</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono font-black text-indigo-900">30</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono font-black text-emerald-800 bg-emerald-100/70 text-sm">18 PEKAN</td>
                <td class="p-2 border-r border-slate-300 text-center font-mono font-black text-rose-800 bg-rose-100/70 text-sm">12 PEKAN</td>
                <td class="p-2 text-slate-700 text-[11px] font-semibold">Target 18 pekan terpenuhi (Kelas 6: 16 pekan efektif karena PSAJ &amp; kelulusan)</td>
              </tr>
              <tr class="bg-indigo-900 text-white font-black">
                <td colspan="2" class="p-2 text-right border-r border-indigo-700 uppercase tracking-wider">TOTAL 1 TAHUN AJARAN:</td>
                <td class="p-2 border-r border-indigo-700 text-center font-mono">60</td>
                <td class="p-2 border-r border-indigo-700 text-center font-mono text-emerald-300 text-sm">36 PEKAN EFEKTIF</td>
                <td class="p-2 border-r border-indigo-700 text-center font-mono text-rose-300 text-sm">24 PEKAN</td>
                <td class="p-2 text-indigo-100 text-[11px] font-bold">100% Memenuhi Standar Nasional Kemendikdasmen (Min. 36 Pekan Efektif)</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Alokasi Beban Jam Pelajaran (JP) -->
        <div class="mt-4 p-3 bg-indigo-50/70 rounded-lg border border-indigo-200 text-xs text-indigo-950">
          <div class="font-bold mb-1">Distribusi Alokasi Jam Belajar Efektif (Kurikulum Merdeka 2026/2027):</div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
            <div>• <strong>Fase A (Kelas 1-2):</strong> 32 JP/Pekan × 36 Pekan = <strong>1.152 JP/Tahun</strong></div>
            <div>• <strong>Fase B (Kelas 3-4):</strong> 36 JP/Pekan × 36 Pekan = <strong>1.296 JP/Tahun</strong></div>
            <div>• <strong>Fase C (Kelas 5-6):</strong> 36 JP/Pekan × 36 Pekan = <strong>1.296 JP/Tahun</strong></div>
          </div>
        </div>
      </div>

      <!-- Lampiran 3: Jadwal PHBI & Kegiatan Karakter Sekolah -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h4 class="font-bold text-base text-slate-900">${isPurwakarta ? 'LAMPIRAN 3: JADWAL PERINGATAN HARI BESAR ISLAM (PHBI) &amp; KARAKTER PURWAKARTA ISTIMEWA' : 'LAMPIRAN 3: JADWAL PERINGATAN HARI BESAR ISLAM (PHBI) &amp; KARAKTER SEKOLAH'}</h4>
            <p class="text-xs text-slate-500 font-sans mt-0.5">
              ${isPurwakarta ? 'Integrasi Kalender Hijriah 1448 H, Muatan Karakter 7 Poé Atikan, dan Gerakan Tatanen di Bale Atikan (TdBA)' : 'Integrasi Kalender Hijriah 1448 H, Pembiasaan Karakter Nasional, dan Budaya Positif Satuan Pendidikan'}
            </p>
          </div>
          <span class="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded font-semibold font-sans">
            Agenda Karakter &amp; Spiritual
          </span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          ${isPurwakarta ? 'Matriks jadwal peringatan hari besar keagamaan dan kegiatan pembiasaan karakter khas Kabupaten Purwakarta sepanjang Tahun Ajaran 2026/2027:' : 'Matriks jadwal peringatan hari besar keagamaan dan kegiatan pembiasaan karakter satuan pendidikan sepanjang Tahun Ajaran 2026/2027:'}
        </p>

        <div class="overflow-x-auto bg-white rounded-lg border border-slate-300 shadow-2xs">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-44">Nama Kegiatan &amp; Tanggal</th>
                <th class="p-2 border-r border-slate-300 w-28 text-center">Kategori</th>
                <th class="p-2 border-r border-slate-300">Bentuk Edukasi &amp; Pembiasaan Murid</th>
                <th class="p-2 w-32 text-center">Sasaran &amp; PIC</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${isPurwakarta ? `
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  Peringatan Hari Jadi Purwakarta (HJP ke-195)<br>
                  <span class="text-[11px] font-normal text-indigo-700">20 Juli 2026</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800">Purwakarta</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Pawai budaya Sunda, mengenakan busana adat khas Purwakarta (Kamis Nyanding Wawangi), dan penguatan nilai 7 Poé Atikan Purwakarta Istimewa.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid &amp; Guru<br><span class="font-medium text-slate-800">Koord. Kesiswaan</span></td>
              </tr>` : `
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">1</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  MPLS Ramah Anak &amp; Penguatan Budaya Positif<br>
                  <span class="text-[11px] font-normal text-indigo-700">13 - 17 Juli 2026</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800">Sekolah</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Pengenalan ekosistem sekolah aman, pembiasaan 7 KAIH, dan pengenalan kearifan lokal budaya daerah setempat.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid &amp; Guru<br><span class="font-medium text-slate-800">Panitia MPLS</span></td>
              </tr>`}
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">2</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  Peringatan Maulid Nabi Muhammad SAW<br>
                  <span class="text-[11px] font-normal text-emerald-700">25 Agustus 2026 (12 Rabiul Awal 1448 H)</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">PHBI Islam</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Tabligh akbar murid, pembacaan sholawat barzanji, lomba adzan, pildacil bertema keteladanan akhlak Rasulullah SAW, serta infaq peduli sesama.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid Muslim<br><span class="font-medium text-slate-800">Guru PAI &amp; DKM</span></td>
              </tr>
              ${isPurwakarta ? `
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  Hari Udara Bersih &amp; Hari Bambu TdBA<br>
                  <span class="text-[11px] font-normal text-sky-700">7 &amp; 18 September 2026</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800">TdBA Purwakarta</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Aksi menanam pohon peneduh, pemanfaatan tanaman bambu ramah lingkungan, dan pembuatan anyaman kerajinan tangan khas Sunda di kebun TdBA sekolah.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Murid Fase B &amp; C<br><span class="font-medium text-slate-800">Tim TdBA Sekolah</span></td>
              </tr>` : `
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">3</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  Hari Sumpah Pemuda &amp; Bulan Bahasa Sekolah<br>
                  <span class="text-[11px] font-normal text-sky-700">28 Oktober 2026</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-100 text-sky-800">Nasional/Literasi</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Lomba baca puisi, mendongeng, pojok baca kreatif, dan pameran karya literasi murid.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid<br><span class="font-medium text-slate-800">Tim Literasi Sekolah</span></td>
              </tr>`}
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">4</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  ${isPurwakarta ? "Peringatan Isra Mi'raj Nabi / Rajaban" : "Peringatan Isra Mi'raj Nabi Muhammad SAW"}<br>
                  <span class="text-[11px] font-normal text-emerald-700">5 Februari 2027 (27 Rajab 1448 H)</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">PHBI Islam</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Kajian sirah keagungan perintah sholat 5 waktu, praktek sholat khusyuk berjamaah di sekolah, santunan anak yatim piatu dhuafa sekolah.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid &amp; Guru<br><span class="font-medium text-slate-800">Guru PAI</span></td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">5</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  ${isPurwakarta ? 'Masantren di Sakola Ramadhan 1448 H' : 'Pesantren Kilat Ramadhan 1448 H'}<br>
                  <span class="text-[11px] font-normal text-emerald-700">11 Feb - 5 Maret 2027</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">Keagamaan Khusus</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Tadarus Al-Qur’an bersama, pembiasaan sholat Dhuha harian, kajian fiqih puasa, buka puasa bersama ceria, serta pengelolaan dan penyaluran Zakat Fitrah sekolah.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Komunitas Sekolah<br><span class="font-medium text-slate-800">Panitia Ramadhan</span></td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">6</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  Idul Fitri &amp; Halal Bihalal Satuan Pendidikan<br>
                  <span class="text-[11px] font-normal text-indigo-700">8 – 12 Maret 2027</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 text-indigo-800">Silaturahmi</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Libur Hari Raya Idul Fitri 1448 H &amp; Nyepi dilanjutkan apel Halal Bihalal, budaya saling memaafkan antarwarga sekolah, dan penguatan harmoni kebersamaan.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid, Guru &amp; Ortu<br><span class="font-medium text-slate-800">Kepala Sekolah &amp; Komite</span></td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">7</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  ${isPurwakarta ? 'Hari Kartini &amp; Hari Bumi (Aksi TdBA)' : 'Hari Kartini &amp; Hari Bumi Sedunia'}<br>
                  <span class="text-[11px] font-normal text-rose-700">21 - 22 April 2027</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800">Nasional &amp; Lingkungan</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Lomba busana nusantara &amp; literasi biografi tokoh perempuan, aksi nyata pemilahan sampah organik/anorganik dan konservasi air di sekolah.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid<br><span class="font-medium text-slate-800">${isPurwakarta ? 'Wali Kelas &amp; Pokja TdBA' : 'Wali Kelas &amp; Pokja Lingkungan'}</span></td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">8</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  Peringatan Hari Raya Idul Adha 1448 H<br>
                  <span class="text-[11px] font-normal text-emerald-700">17 Mei 2027 (10 Dzulhijjah 1448 H)</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">PHBI Islam</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Penyembelihan hewan qurban edukatif, pemaknaan keikhlasan dan kepedulian sosial Nabi Ibrahim &amp; Ismail AS, pembagian daging qurban bagi warga sekitar sekolah yang membutuhkan.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Komite, Guru, &amp; Murid<br><span class="font-medium text-slate-800">Panitia Qurban</span></td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">9</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  Peringatan Tahun Baru Islam 1449 H<br>
                  <span class="text-[11px] font-normal text-emerald-700">16 Juni 2027 (1 Muharram 1449 H)</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">PHBI Islam</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">Pawai ta'aruf obor elektrik murid, muhasabah pergantian tahun hijriah, penetapan resolusi ibadah baru, dan santunan yatim piatu Muharram ceria.</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Warga Sekolah<br><span class="font-medium text-slate-800">Guru PAI</span></td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 text-center font-mono">10</td>
                <td class="p-2 border-r border-slate-300 font-semibold text-slate-900">
                  ${isPurwakarta ? 'Gelar Karya Panen Belajar &amp; Pentas Seni Sunda' : 'Gelar Karya Panen Belajar &amp; Pentas Seni Sekolah'}<br>
                  <span class="text-[11px] font-normal text-purple-700">Juni 2027 (Pekan Pembagian Rapor)</span>
                </td>
                <td class="p-2 border-r border-slate-300 text-center"><span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800">Gelar Budaya &amp; Kokurikuler</span></td>
                <td class="p-2 border-r border-slate-300 text-slate-600 text-[11px]">${isPurwakarta ? 'Pameran produk inovasi murid hasil kokurikuler 8 Dimensi Profil Lulusan / 7 Poé Atikan, pementasan seni tari Jaipong, degung Sunda, kaulinan barudak lembur, serta apresiasi murid berprestasi.' : 'Pameran produk inovasi murid hasil kokurikuler 8 Dimensi Profil Lulusan, pementasan seni tari, musik, dan budaya kearifan lokal daerah setempat, serta apresiasi murid berprestasi.'}</td>
                <td class="p-2 text-center text-slate-600 text-[11px]">Seluruh Murid, Ortu, Komite<br><span class="font-medium text-slate-800">Tim Kokurikuler &amp; Kesenian</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  } else {
    // Kustom / Default Generic
    return `
      <!-- Lampiran 2: Monitoring Keterlaksanaan -->
      <div class="mb-10 bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <div class="flex items-center justify-between mb-3">
          <h4 class="font-bold text-base text-slate-900">LAMPIRAN 2: INSTRUMEN MONITORING KETERLAKSANAAN PROGRAM SEKOLAH</h4>
          <span class="text-xs bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded font-medium">Monitoring Operasional</span>
        </div>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Format kendali verifikasi keterlaksanaan tahapan program kerja di lingkungan satuan pendidikan:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-8 text-center">No</th>
                <th class="p-2 border-r border-slate-300 w-1/3">Uraian Aksi Program</th>
                <th class="p-2 border-r border-slate-300 w-1/4 text-center">Sasaran Peserta</th>
                <th class="p-2 border-r border-slate-300 w-24 text-center">Keterlaksanaan</th>
                <th class="p-2">Bukti Fisik / Dokumentasi</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${[1, 2, 3, 4].map(idx => `
                <tr>
                  <td class="p-2 border-r border-slate-300 text-center font-mono">${idx}</td>
                  <td class="p-2 border-r border-slate-300 font-medium text-slate-800">Kegiatan Aksi Program ${idx}</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-600">Murid & Guru</td>
                  <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">Ya / Tidak</td>
                  <td class="p-2 text-slate-400 italic">[Foto / Notula / Daftar Hadir]</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Lampiran 3: Evaluasi Target Mutu -->
      <div class="bg-slate-50 p-6 rounded-xl border border-slate-200 print:bg-white print:border-0 print:p-0">
        <h4 class="font-bold text-base text-slate-900 mb-2">LAMPIRAN 3: LEMBAR EVALUASI CAPAIAN INDIKATOR KEBERHASILAN PROGRAM</h4>
        <p class="text-xs text-slate-600 mb-3 text-justify">
          Matriks evaluasi berkala untuk mengukur pencapaian target mutu dan perumusan tindak lanjut:
        </p>

        <div class="overflow-x-auto bg-white rounded border border-slate-300">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
              <tr>
                <th class="p-2 border-r border-slate-300 w-1/3">Indikator Keberhasilan Program</th>
                <th class="p-2 border-r border-slate-300 w-1/4 text-center">Target Capaian</th>
                <th class="p-2 border-r border-slate-300 w-1/4 text-center">Realisasi Lapangan</th>
                <th class="p-2">Rekomendasi Keberlanjutan</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">1. Partisipasi Aktif Sasaran Program</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-600 font-medium">Minimal 90%</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">[Isi realisasi %]</td>
                <td class="p-2 text-slate-400 italic">[Isi rekomendasi keberlanjutan]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">2. Ketersediaan Sarana Pendukung &amp; Dokumen</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-600 font-medium">100% Siap</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">[Isi kondisi aktual]</td>
                <td class="p-2 text-slate-400 italic">[Isi tindak lanjut pemeliharaan]</td>
              </tr>
              <tr>
                <td class="p-2 border-r border-slate-300 font-semibold">3. Peningkatan Iklim Karakter Rapor Pendidikan</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-600 font-medium">Kategori Baik</td>
                <td class="p-2 border-r border-slate-300 text-center text-slate-400 italic">[Isi capaian Rapor]</td>
                <td class="p-2 text-slate-400 italic">[Isi strategi penguatan]</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
}

/**
 * Serialize contenteditable DOM back into inline Markdown (**bold**, *italic*)
 * so untouched inline emphasis is never stripped when syncing back to data model.
 */
export function serializeEditableElementToMarkdown(el) {
  if (!el) return '';
  const walk = (node) => {
    if (!node) return '';
    if (node.nodeType === 3) {
      return node.nodeValue || '';
    }
    if (node.nodeType !== 1) return '';
    const tag = String(node.tagName || '').toUpperCase();
    if (tag === 'BR') return '\n';
    const inner = Array.from(node.childNodes || []).map(walk).join('');
    if (!inner.trim()) return inner;
    if (tag === 'STRONG' || tag === 'B') return `**${inner}**`;
    if (tag === 'EM' || tag === 'I') return `*${inner}*`;
    return inner;
  };
  const raw = Array.from(el.childNodes || []).map(walk).join('').trim();
  // Jangan pernah simpan titik-titik placeholder tanda tangan sebagai nilai data
  if (/^\.{5,}$/.test(raw)) return '';
  return raw;
}

/**
 * Sync contenteditable changes back into data model.
 * @param {Object} data - Program data object
 * @param {{ onlyDirty?: boolean }} options - When onlyDirty is true, only elements with data-dirty="1" are written back.
 */
export function syncCanvasToProgramData(data, options = {}) {
  if (!data) return;
  const { onlyDirty = false } = options;
  const elements = document.querySelectorAll('#program-canvas-content [contenteditable="true"], #program-canvas [contenteditable="true"]');
  elements.forEach(el => {
    const path = el.getAttribute('data-path');
    if (!path) return;
    if (onlyDirty && el.dataset?.dirty !== '1') return;

    const val = serializeEditableElementToMarkdown(el);
    const parts = path.split('.');
    let cur = data;
    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];
      const nextKey = parts[i + 1];
      const isNextNumeric = /^\d+$/.test(nextKey);
      if (isNextNumeric && !Array.isArray(cur[key])) {
        cur[key] = cur[key] ? [cur[key]] : [];
      } else if (!cur[key] || typeof cur[key] !== 'object') {
        cur[key] = isNextNumeric ? [] : {};
      }
      cur = cur[key];
    }
    const lastKey = parts[parts.length - 1];
    if (/^\d+$/.test(lastKey) && Array.isArray(cur)) {
      cur[parseInt(lastKey, 10)] = val;
    } else {
      cur[lastKey] = val;
    }
  });
}
