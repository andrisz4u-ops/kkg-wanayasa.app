import { api } from '../api.js';
import { state } from '../state.js';
import { formatDate, formatDateTime, escapeHtml, showToast, promptDialog, sanitizeSafeUrl } from '../utils.js';
import { renderLoadFailure, renderEmptyState } from '../ui-load-state.js';
import { generateQrSvgDataUri } from '../lib/qrcode-svg.js';
import { openUiDialog, closeUiDialog } from '../ui-dialog.js';
import { ensureExternalLib } from '../lib/cdn-loader.js';
import { setPortfolioSummaryData, renderPortfolioTabsShell } from './sertifikat-p3.js';

const CERT_PAGE_WIDTH = 1123;
const CERT_PAGE_HEIGHT = 794;
const CERT_GOOGLE_FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';

export const CERT_THEMES = {
  classic_navy: {
    id: 'classic_navy',
    label: 'Klasik Navy',
    primary: '#1e3a8a',
    primaryDark: '#0f2454',
    accent: '#b4975a',
    accentLight: '#d6be86',
    paperBg: '#fffdfa',
    paperSubBg: '#f8f5ec',
    badgeBg: '#fef9ec',
    badgeBorder: '#dcc58e',
    tableHeadBg: '#eef2f9',
    tableHeadText: '#1e3a8a',
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    stampColor: '#1e3a8a',
  },
  merdeka_teal: {
    id: 'merdeka_teal',
    label: 'Kurikulum Merdeka',
    primary: '#0f766e',
    primaryDark: '#115e59',
    accent: '#c29b40',
    accentLight: '#dfc174',
    paperBg: '#f9fdfb',
    paperSubBg: '#edf8f4',
    badgeBg: '#f0fdf9',
    badgeBorder: '#99d5c9',
    tableHeadBg: '#e6f5f2',
    tableHeadText: '#0f766e',
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    stampColor: '#0f766e',
  },
  modern_charcoal: {
    id: 'modern_charcoal',
    label: 'Minimalis Modern',
    primary: '#1e293b',
    primaryDark: '#0f172a',
    accent: '#d97706',
    accentLight: '#f59e0b',
    paperBg: '#ffffff',
    paperSubBg: '#f8fafc',
    badgeBg: '#fffbeb',
    badgeBorder: '#fcd34d',
    tableHeadBg: '#f1f5f9',
    tableHeadText: '#1e293b',
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    stampColor: '#1e293b',
  },
};

let lastPreviewCertData = null;
let previewInFlight = false;
let previewZoomMode = 'fit'; // 'fit' | '0.75' | '1'
let previewPageMode = 'all'; // 'all' | '1' | '2'
let previewThemeId = 'classic_navy';
let previewResizeObserver = null;
let svgIdSeed = 0;

function resolveTheme(themeId, fallbackThemeId) {
  if (themeId && CERT_THEMES[themeId]) return CERT_THEMES[themeId];
  if (fallbackThemeId && CERT_THEMES[fallbackThemeId]) return CERT_THEMES[fallbackThemeId];
  return CERT_THEMES.classic_navy;
}

function formatDateFormal(dateStr) {
  if (!dateStr) return '-';
  try {
    const raw = String(dateStr).trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00`) : new Date(raw);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (_) {
    return String(dateStr);
  }
}

function formatPemerintahDaerah(kabupatenRaw) {
  const kab = String(kabupatenRaw || '').trim();
  if (!kab) return 'DINAS PENDIDIKAN';
  if (/^(kabupaten|kota)\s+/i.test(kab)) {
    return `PEMERINTAH ${kab.toUpperCase()} · DINAS PENDIDIKAN`;
  }
  return `PEMERINTAH KABUPATEN ${kab.toUpperCase()} · DINAS PENDIDIKAN`;
}

function formatWilayahFooter(kecamatanRaw, kabupatenRaw) {
  const kec = String(kecamatanRaw || '').trim();
  const kab = String(kabupatenRaw || '').trim();
  const parts = [];
  if (kec) parts.push(/^kecamatan\s+/i.test(kec) ? kec : `Kecamatan ${kec}`);
  if (kab) parts.push(/^(kabupaten|kota)\s+/i.test(kab) ? kab : `Kabupaten ${kab}`);
  return parts.join(', ');
}

function isSafeSvgDataUri(uri) {
  return typeof uri === 'string' && /^data:image\/svg\+xml;utf8,/i.test(uri.trim());
}

function truncateClean(text, maxLen = 230) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

function buildGuillocheCornerSvg(theme, rotationDeg = 0) {
  return `
    <svg viewBox="0 0 88 88" width="68" height="68" aria-hidden="true" style="display:block; transform: rotate(${rotationDeg}deg);">
      <path d="M4 84 L4 12 C4 7.5 7.5 4 12 4 L84 4" fill="none" stroke="${theme.accent}" stroke-width="2.4"/>
      <path d="M12 76 L12 20 C12 15.5 15.5 12 20 12 L76 12" fill="none" stroke="${theme.primary}" stroke-width="1.2" opacity="0.85"/>
      <path d="M4 36 C18 36 36 18 36 4" fill="none" stroke="${theme.accent}" stroke-width="1.3"/>
      <path d="M4 50 C24 48 48 24 50 4" fill="none" stroke="${theme.accentLight}" stroke-width="1"/>
      <path d="M16 16 C28 16 32 24 24 30 C18 34 14 28 16 16 Z" fill="${theme.accent}" opacity="0.22"/>
      <circle cx="19" cy="19" r="3.2" fill="${theme.primary}"/>
      <circle cx="19" cy="19" r="1.4" fill="${theme.paperBg}"/>
      <circle cx="38" cy="10" r="1.6" fill="${theme.accent}"/>
      <circle cx="10" cy="38" r="1.6" fill="${theme.accent}"/>
    </svg>
  `;
}

function buildCurvedStampSvg(theme, orgInfo, tanggalStr, sizePx = 88) {
  svgIdSeed += 1;
  const topArcId = `cert-stamp-top-${svgIdSeed}`;
  const botArcId = `cert-stamp-bot-${svgIdSeed}`;

  const topRaw = orgInfo.gugus
    ? `KKG GUGUS ${orgInfo.gugus}`
    : (orgInfo.namaKkg || 'KELOMPOK KERJA GURU');
  const topLabel = String(topRaw).toUpperCase().slice(0, 28);

  const botRaw = [orgInfo.kecamatan, orgInfo.kabupaten].filter(Boolean).join(' · ') || 'DINAS PENDIDIKAN';
  const botLabel = String(botRaw).toUpperCase().slice(0, 28);

  const yearMatch = String(tanggalStr || '').match(/\b(20\d{2})\b/);
  const yearLabel = yearMatch ? yearMatch[1] : String(new Date().getFullYear());

  return `
    <svg viewBox="0 0 120 120" width="${sizePx}" height="${sizePx}" aria-label="Stempel Resmi KKG" style="display:block; overflow:visible;">
      <defs>
        <path id="${topArcId}" d="M 18,60 A 42,42 0 1,1 102,60" fill="none"/>
        <path id="${botArcId}" d="M 102,62 A 42,42 0 1,1 18,62" fill="none"/>
      </defs>
      <circle cx="60" cy="60" r="56" fill="none" stroke="${theme.stampColor}" stroke-width="2.4" opacity="0.82"/>
      <circle cx="60" cy="60" r="51" fill="none" stroke="${theme.stampColor}" stroke-width="0.9" stroke-dasharray="2.5 2" opacity="0.72"/>
      <circle cx="60" cy="60" r="34" fill="none" stroke="${theme.stampColor}" stroke-width="1.4" opacity="0.78"/>
      <line x1="27" y1="53" x2="93" y2="53" stroke="${theme.stampColor}" stroke-width="0.9" opacity="0.65"/>
      <line x1="27" y1="67" x2="93" y2="67" stroke="${theme.stampColor}" stroke-width="0.9" opacity="0.65"/>
      <text fill="${theme.stampColor}" font-size="8.2" font-weight="700" font-family="'Plus Jakarta Sans', Arial, sans-serif" letter-spacing="1.1" opacity="0.86">
        <textPath href="#${topArcId}" startOffset="50%" text-anchor="middle">${escapeHtml(topLabel)}</textPath>
      </text>
      <text fill="${theme.stampColor}" font-size="7.2" font-weight="700" font-family="'Plus Jakarta Sans', Arial, sans-serif" letter-spacing="0.9" opacity="0.82">
        <textPath href="#${botArcId}" startOffset="50%" text-anchor="middle">${escapeHtml(botLabel)}</textPath>
      </text>
      <text x="15" y="63" fill="${theme.stampColor}" font-size="7" text-anchor="middle" opacity="0.8">★</text>
      <text x="105" y="63" fill="${theme.stampColor}" font-size="7" text-anchor="middle" opacity="0.8">★</text>
      <text x="60" y="62.5" fill="${theme.stampColor}" font-size="9.5" font-weight="800" font-family="'Cinzel', Georgia, serif" text-anchor="middle" letter-spacing="1.2" opacity="0.88">KKG · ${escapeHtml(yearLabel)}</text>
      <text x="60" y="48" fill="${theme.stampColor}" font-size="5.6" font-weight="700" font-family="'Plus Jakarta Sans', Arial, sans-serif" text-anchor="middle" letter-spacing="1" opacity="0.72">TERVERIFIKASI</text>
      <text x="60" y="75" fill="${theme.stampColor}" font-size="5.6" font-weight="700" font-family="'Plus Jakarta Sans', Arial, sans-serif" text-anchor="middle" letter-spacing="0.8" opacity="0.72">RESMI</text>
    </svg>
  `;
}

function buildTteFallbackBadge(theme, signerName, signedAt, compact = false) {
  const dateLabel = signedAt ? formatDateFormal(signedAt) : 'Sah Elektronik';
  return `
    <div style="border: 1px dashed ${theme.accent}; background: ${theme.badgeBg}; padding: ${compact ? '4px 10px' : '6px 12px'}; text-align: center; max-width: ${compact ? '176px' : '196px'};">
      <div style="font-size: ${compact ? '7.5px' : '8px'}; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: ${theme.primary}; line-height: 1.2;">
        Ditandatangani Elektronik
      </div>
      <div style="font-family: 'Playfair Display', Georgia, serif; font-style: italic; font-size: ${compact ? '12.5px' : '14px'}; font-weight: 600; color: ${theme.primaryDark}; margin: 2px 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: ${compact ? '156px' : '174px'};">
        ${escapeHtml(signerName)}
      </div>
      <div style="font-size: 7.5px; color: ${theme.textSecondary}; font-family: monospace;">
        TTE · ${escapeHtml(dateLabel)}
      </div>
    </div>
  `;
}

/**
 * Render Halaman Sertifikat KKG Guru (Portofolio)
 */
export async function renderSertifikat() {
  let loadFailed = false;

  try {
    const res = await api('/sertifikat/saya/summary');
    setPortfolioSummaryData(res.data || {});
  } catch (e) {
    try {
      const legacyRes = await api('/sertifikat/saya');
      const items = legacyRes.data || [];
      setPortfolioSummaryData({
        issued: items,
        pending: [],
        total_jp: items.reduce((sum, s) => sum + (Number(s.alokasi_jp) || 4), 0),
        total_certificates: items.length,
        pending_count: 0,
        years: Array.from(new Set(items.map(s => String(s.tanggal || '').slice(0, 4)).filter(Boolean))),
      });
    } catch (_) {
      loadFailed = true;
    }
  }

  return `
  <div class="fade-in max-w-6xl mx-auto py-8 px-4 sm:px-6">
    <!-- Header Portofolio -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
      <div>
        <div class="inline-flex items-center gap-2 px-3 py-1 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 rounded-full text-xs font-semibold mb-2 border border-teal-500/20 dark:border-teal-800">
          <i class="fas fa-certificate text-teal-500"></i>
          <span>Pengembangan Kompetensi Guru (PMM & E-Kinerja)</span>
        </div>
        <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
          <span class="w-10 h-10 rounded-2xl bg-gradient-to-tr from-teal-500 to-teal-600 text-white flex items-center justify-center text-lg shadow-md shadow-teal-500/20">
            <i class="fas fa-award"></i>
          </span>
          Sertifikat & Portofolio KKG
        </h1>
        <p class="text-slate-600 dark:text-slate-400 text-sm mt-1 max-w-2xl">
          Arsip bukti dukung kegiatan ${escapeHtml(state.settings?.nama_kkg || 'KKG')} bertanda tangan Ketua KKG dan Pengawas Pembina.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <a href="/absensi" onclick="event.preventDefault(); window.navigate('absensi')" class="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-sm font-semibold transition flex items-center gap-2">
          <i class="fas fa-clipboard-check text-teal-500"></i>
          <span>Presensi Kegiatan</span>
        </a>
      </div>
    </div>

    <!-- Alert / Infobox Standar PMM -->
    <div class="bg-teal-50 dark:bg-teal-950/30 border border-teal-500/20 dark:border-teal-800/60 rounded-2xl p-4 sm:p-5 mb-6 flex items-start gap-3.5 shadow-sm">
      <div class="w-8 h-8 rounded-xl bg-teal-500 text-white flex items-center justify-center shrink-0 text-sm shadow-sm">
        <i class="fas fa-shield-halved"></i>
      </div>
      <div class="text-xs sm:text-sm text-teal-950 dark:text-teal-200/90 leading-relaxed">
        <strong class="font-bold block mb-0.5 text-teal-900 dark:text-teal-100">Jaminan Keabsahan Kedinasan & Anti-Pemalsuan</strong>
        Setiap sertifikat diterbitkan dengan nomor register resmi, tanda tangan kriptografi HMAC-SHA256, dan QR token verifikasi yang dapat diperiksa secara publik oleh Asesor PMM, Kepala Sekolah, atau Tim Penilai Angka Kredit.
      </div>
    </div>

    <!-- Kontainer Portofolio & Manajemen Sertifikat (P3) -->
    <div id="sertifikat-list-container">
      ${loadFailed ? renderLoadFailure('Gagal memuat sertifikat', 'sertifikat') : renderPortfolioTabsShell(renderSertifikatCard)}
    </div>
  </div>
  `;
}

/**
 * Render Kartu Sertifikat di Dashboard
 */
function renderSertifikatCard(s) {
  const jp = Math.max(1, Math.round(Number(s.alokasi_jp) || 4));
  return `
    <div class="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200/80 dark:border-slate-700/80 shadow-sm hover:shadow-xl hover:border-teal-500 dark:hover:border-teal-500/60 transition duration-300 flex flex-col justify-between group">
      <div>
        <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span class="px-2.5 py-1 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-500/20 dark:border-teal-800 text-[11px] font-mono font-bold rounded-lg tracking-wide break-words">
            ${escapeHtml(s.nomor_sertifikat)}
          </span>
          <span class="shrink-0 whitespace-nowrap inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
            <i class="fas fa-check-circle"></i> Sah Terverifikasi
          </span>
        </div>

        <h3 class="font-bold text-slate-800 dark:text-slate-100 text-base leading-snug line-clamp-2 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition">
          ${escapeHtml(s.nama_kegiatan)}
        </h3>
        ${s.recipient_role && s.recipient_role !== 'PESERTA AKTIF' ? `
          <span class="inline-block mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
            ${escapeHtml(s.recipient_role)}
          </span>
        ` : s.source === 'series' ? `
          <span class="inline-block mt-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
            Program Seri (${jp} JP)
          </span>
        ` : ''}

        <div class="mt-4 space-y-2 text-xs text-slate-500 dark:text-slate-400">
          <div class="flex items-center gap-2">
            <i class="fas fa-calendar-day w-4 text-slate-400"></i>
            <span>${escapeHtml(formatDateFormal(s.tanggal))}</span>
          </div>
          <div class="flex items-center gap-2">
            <i class="fas fa-clock w-4 text-slate-400"></i>
            <span>Beban Waktu: <strong>${jp} Jam Pelajaran (JP)</strong></span>
          </div>
          <div class="flex items-center gap-2">
            <i class="fas fa-map-marker-alt w-4 text-slate-400"></i>
            <span>${escapeHtml(s.tempat || state.settings?.alamat_sekretariat || 'Sekretariat KKG')}</span>
          </div>
        </div>

        <!-- Tanda Tangan Ganda Badges -->
        <div class="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700/60 grid grid-cols-2 gap-2 text-[11px]">
          <div class="bg-slate-50 dark:bg-slate-700/40 p-2 rounded-xl">
            <span class="block text-slate-400 text-[10px] font-medium">Ketua KKG</span>
            <span class="font-semibold text-slate-700 dark:text-slate-200 truncate block">${escapeHtml(s.ttd_ketua_nama || 'Pengurus KKG')}</span>
          </div>
          <div class="bg-slate-50 dark:bg-slate-700/40 p-2 rounded-xl">
            <span class="block text-slate-400 text-[10px] font-medium">Pengawas Pembina</span>
            <span class="font-semibold text-slate-700 dark:text-slate-200 truncate block">${escapeHtml(s.ttd_pengawas_nama || 'Pengawas SD')}</span>
          </div>
        </div>
      </div>

      <div class="mt-6 pt-4 border-t border-slate-100 dark:border-slate-700/60 flex items-center gap-2">
        <button type="button" data-cert-action="preview" data-cert-token="${escapeHtml(s.token_hash)}" onclick="window.handleCertAction(this)" class="flex-1 py-2.5 px-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold shadow-md shadow-teal-500/20 transition flex items-center justify-center gap-2">
          <i class="fas fa-award"></i>
          <span>Lihat & Cetak</span>
        </button>
        <button type="button" data-cert-action="copy" data-cert-token="${escapeHtml(s.token_hash)}" onclick="window.handleCertAction(this)" aria-label="Salin Tautan Verifikasi Publik" title="Salin Tautan Verifikasi Publik" class="p-2.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-200 rounded-xl text-xs transition">
          <i class="fas fa-share-alt"></i>
        </button>
      </div>
    </div>
  `;
}

/**
 * Halaman Verifikasi Publik (Dipanggil saat Asesor/Pengguna membuka /verifikasi?token=...)
 */
export async function renderVerifikasi() {
  const urlParams = new URLSearchParams(window.location.search);
  const token = (urlParams.get('token') || urlParams.get('q') || '').trim();

  if (!token) {
    return `
      <div class="max-w-xl mx-auto py-16 px-4 text-center">
        <div class="w-16 h-16 bg-teal-100 dark:bg-teal-900/40 text-teal-600 rounded-3xl mx-auto flex items-center justify-center text-2xl mb-4">
          <i class="fas fa-qrcode"></i>
        </div>
        <h1 class="text-2xl font-bold text-slate-800 dark:text-slate-100">Verifikasi Keaslian Sertifikat KKG</h1>
        <p class="text-sm text-slate-500 mt-2">Pindai QR Code pada lembar sertifikat resmi, atau masukkan Nomor Registrasi / Token Keamanan di bawah ini:</p>
        <form onsubmit="event.preventDefault(); const v = this.elements.token.value.trim(); if (v) window.location.href = '/verifikasi?token=' + encodeURIComponent(v);" class="mt-6 flex flex-col sm:flex-row gap-2 max-w-md mx-auto">
          <input name="token" type="text" required placeholder="Contoh: 421.2/001/${escapeHtml(state.settings?.kode_surat_kkg || 'KKG')}/X/${new Date().getFullYear()}" class="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500" />
          <button type="submit" class="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm transition">Periksa</button>
        </form>
        <a href="/" class="mt-6 inline-block text-xs font-semibold text-slate-500 hover:text-teal-600">← Kembali ke Beranda Portal</a>
      </div>
    `;
  }

  let verifyData = null;
  let isFailed = false;

  try {
    const res = await api(`/sertifikat/verify?q=${encodeURIComponent(token)}`);
    verifyData = res.data;
  } catch (e) {
    isFailed = true;
  }

  if (isFailed || !verifyData || !verifyData.valid) {
    const isRevoked = verifyData?.status === 'revoked';
    const revokedReason = verifyData?.revoked_reason || '';
    const revokedAt = verifyData?.revoked_at || '';
    return `
      <div class="max-w-xl mx-auto py-16 px-4 text-center animate-fade-in">
        <div class="w-20 h-20 bg-rose-100 dark:bg-rose-950/40 text-rose-600 border border-rose-300 dark:border-rose-800 rounded-3xl mx-auto flex items-center justify-center text-3xl mb-4 shadow-lg shadow-rose-500/10">
          <i class="fas ${isRevoked ? 'fa-ban' : 'fa-times-circle'}"></i>
        </div>
        <h1 class="text-2xl font-extrabold text-slate-800 dark:text-slate-100">
          ${isRevoked ? 'Sertifikat Telah Dicabut (Revoked)' : 'Sertifikat Tidak Terverifikasi'}
        </h1>
        <p class="text-sm text-rose-600 dark:text-rose-400 font-medium mt-2">
          ${escapeHtml(verifyData?.message || 'Nomor registrasi atau token tanda tangan tidak ditemukan dalam database organisasi ini.')}
        </p>

        ${isRevoked && (revokedReason || revokedAt) ? `
          <div class="mt-5 p-4 bg-rose-50 dark:bg-rose-950/30 rounded-2xl border border-rose-200 dark:border-rose-800/70 text-left space-y-2 text-xs">
            <div class="font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider flex items-center gap-1.5">
              <i class="fas fa-circle-exclamation"></i>
              <span>Rincian Pencabutan Resmi</span>
            </div>
            ${revokedReason ? `
              <div>
                <span class="text-rose-700/80 dark:text-rose-400/80 block">Alasan Pencabutan:</span>
                <span class="font-semibold text-rose-950 dark:text-rose-100">${escapeHtml(revokedReason)}</span>
              </div>
            ` : ''}
            ${revokedAt ? `
              <div>
                <span class="text-rose-700/80 dark:text-rose-400/80 block">Waktu Pencabutan:</span>
                <span class="font-mono font-semibold text-rose-950 dark:text-rose-100">${escapeHtml(formatDateTime(revokedAt))}</span>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <div class="mt-6 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
          ${isRevoked
        ? 'Sertifikat ini dinyatakan tidak berlaku oleh pengurus KKG / Pengawas Pembina.'
        : 'Dokumen ini mungkin belum disahkan oleh Pengawas Pembina dan Ketua KKG, atau nomor/token telah dimodifikasi.'}
        </div>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a href="/verifikasi" class="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-semibold text-sm transition">Periksa Sertifikat Lain</a>
          <a href="/" class="px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-semibold text-sm transition">Ke Beranda Portal</a>
        </div>
      </div>
    `;
  }

  const cert = verifyData.sertifikat;
  const jp = Math.max(1, Math.round(Number(cert.alokasi_jp) || 4));
  const wilayahFooter = formatWilayahFooter(state.settings?.kecamatan, state.settings?.kabupaten);
  const cryptoVerified = verifyData.crypto_verified === true || cert.crypto_verified === true;
  const fingerprintRaw = String(verifyData.fingerprint || cert.fingerprint || verifyData.payload_sha256 || '').trim();
  const fingerprint16 = fingerprintRaw.slice(0, 16);

  return `
    <div class="fade-in max-w-2xl mx-auto py-12 px-4 sm:px-6">
      <div class="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-700 overflow-hidden">
        <!-- Top Status Banner -->
        <div class="bg-gradient-to-r from-emerald-500 to-teal-600 p-6 text-white text-center">
          <div class="w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl mx-auto flex items-center justify-center text-3xl mb-3 shadow-inner">
            <i class="fas fa-shield-halved"></i>
          </div>
          <span class="inline-block px-3 py-1 bg-white/20 text-white rounded-full text-xs font-bold tracking-wider uppercase mb-1">
            Status: Asli & Terdaftar
          </span>
          <h2 class="text-xl font-extrabold">DOKUMEN RESMI TERVERIFIKASI</h2>
          <p class="text-xs text-white/80 mt-1">Sistem Registrasi Portofolio Digital ${escapeHtml(state.settings?.nama_kkg || 'KKG')}</p>
        </div>

        <!-- Detail Verifikasi -->
        <div class="p-6 sm:p-8 space-y-6">
          <div class="bg-teal-50 dark:bg-teal-950/30 border border-teal-500/20 dark:border-teal-800/50 rounded-2xl p-4 text-center">
            <span class="text-xs text-teal-700 dark:text-teal-400 font-medium block">Nomor Registrasi Sertifikat</span>
            <span class="font-mono font-bold text-base sm:text-lg text-teal-900 dark:text-teal-200 tracking-wider break-words">
              ${escapeHtml(cert.nomor_sertifikat)}
            </span>
          </div>

          ${cryptoVerified ? `
            <div class="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-base shrink-0 shadow-sm">
                  <i class="fas fa-fingerprint"></i>
                </div>
                <div>
                  <div class="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800 dark:text-emerald-300 uppercase tracking-wide">
                    <i class="fas fa-circle-check"></i>
                    <span>HMAC-SHA256 Valid</span>
                  </div>
                  <p class="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                    Snapshot dokumen tersegel secara kriptografi dan belum pernah diubah.
                  </p>
                </div>
              </div>
              ${fingerprint16 ? `
                <div class="sm:text-right shrink-0 bg-white/80 dark:bg-slate-900/50 px-3 py-1.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/50">
                  <span class="block text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 font-semibold">Fingerprint</span>
                  <span class="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">${escapeHtml(fingerprint16)}</span>
                </div>
              ` : ''}
            </div>
          ` : ''}

          <!-- Peserta Info -->
          <div class="space-y-3">
            <h4 class="text-xs font-bold text-slate-400 uppercase tracking-wider">Identitas Peserta</h4>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div class="p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl">
                <span class="text-xs text-slate-400 block">Nama Lengkap</span>
                <span class="font-bold text-slate-800 dark:text-slate-100">${escapeHtml(cert.nama_peserta)}</span>
              </div>
              <div class="p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl">
                <span class="text-xs text-slate-400 block">NIP / NUPTK (Terlindungi)</span>
                <span class="font-bold font-mono text-slate-800 dark:text-slate-100">${escapeHtml(cert.nip_peserta)}</span>
              </div>
              <div class="sm:col-span-2 p-3 bg-slate-50 dark:bg-slate-700/40 rounded-xl">
                <span class="text-xs text-slate-400 block">Unit Kerja / Pangkalan</span>
                <span class="font-bold text-slate-800 dark:text-slate-100">${escapeHtml(cert.unit_kerja)}</span>
              </div>
            </div>
          </div>

          <!-- Kegiatan Info -->
          <div class="space-y-3">
            <h4 class="text-xs font-bold text-slate-400 uppercase tracking-wider">Rincian Kegiatan</h4>
            <div class="p-4 bg-slate-50 dark:bg-slate-700/40 rounded-xl space-y-2 text-sm">
              ${cert.jenis_kegiatan ? `
                <div>
                  <span class="inline-block px-2 py-0.5 rounded-md bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-300 text-[11px] font-semibold">
                    ${escapeHtml(cert.jenis_kegiatan)}
                  </span>
                </div>
              ` : ''}
              <div>
                <span class="text-xs text-slate-400 block">Nama Kegiatan</span>
                <span class="font-bold text-slate-800 dark:text-slate-100">${escapeHtml(cert.nama_kegiatan)}</span>
              </div>
              <div class="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-600/60 text-xs">
                <div>
                  <span class="text-slate-400 block">Tanggal Pelaksanaan</span>
                  <span class="font-semibold text-slate-700 dark:text-slate-200">${escapeHtml(formatDateFormal(cert.tanggal))}</span>
                </div>
                <div>
                  <span class="text-slate-400 block">Alokasi Waktu</span>
                  <span class="font-semibold text-slate-700 dark:text-slate-200">${jp} Jam Pelajaran (JP)</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Tanda Tangan Ganda Sah -->
          <div class="space-y-3">
            <h4 class="text-xs font-bold text-slate-400 uppercase tracking-wider">Otoritas Pengesahan (Dual Sign-Off)</h4>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div class="p-3.5 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 rounded-2xl">
                <div class="flex items-center gap-2 mb-1.5 text-emerald-700 dark:text-emerald-300 font-bold">
                  <i class="fas fa-signature"></i>
                  <span>Ketua ${escapeHtml(state.settings?.nama_kkg || 'KKG')}</span>
                </div>
                <div class="font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(cert.disahkan_oleh.ketua_kkg.nama)}</div>
                <div class="text-[11px] font-mono text-slate-500">NIP: ${escapeHtml(cert.disahkan_oleh.ketua_kkg.nip)}</div>
                <div class="mt-2 text-[10px] text-emerald-600 dark:text-emerald-400">
                  <i class="fas fa-check-double mr-1"></i>TTD Digital Sah (${escapeHtml(formatDateTime(cert.disahkan_oleh.ketua_kkg.waktu_ttd))})
                </div>
              </div>

              <div class="p-3.5 bg-teal-50/50 dark:bg-teal-950/20 border border-teal-200/80 dark:border-teal-800/50 rounded-2xl">
                <div class="flex items-center gap-2 mb-1.5 text-teal-700 dark:text-teal-300 font-bold">
                  <i class="fas fa-stamp"></i>
                  <span>Pengawas SD Pembina</span>
                </div>
                <div class="font-semibold text-slate-800 dark:text-slate-100">${escapeHtml(cert.disahkan_oleh.pengawas_pembina.nama)}</div>
                <div class="text-[11px] font-mono text-slate-500">NIP: ${escapeHtml(cert.disahkan_oleh.pengawas_pembina.nip)}</div>
                <div class="mt-2 text-[10px] text-teal-600 dark:text-teal-400">
                  <i class="fas fa-check-double mr-1"></i>Pengesahan Sah (${escapeHtml(formatDateTime(cert.disahkan_oleh.pengawas_pembina.waktu_ttd))})
                </div>
              </div>
            </div>
          </div>

          <div class="pt-2 flex justify-center">
            <a href="/verifikasi" class="px-5 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition">
              <i class="fas fa-search mr-1.5"></i>Verifikasi Sertifikat Lain
            </a>
          </div>
        </div>

        <!-- Footer -->
        <div class="px-8 py-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-100 dark:border-slate-700 text-center text-xs text-slate-400">
          ${escapeHtml(state.settings?.nama_kkg || 'Kelompok Kerja Guru (KKG)')}${wilayahFooter ? ` · ${escapeHtml(wilayahFooter)}` : ''}
        </div>
      </div>
    </div>
  `;
}

// -------------------------------------------------------------
// Halaman Magic Approval Pengawas / Ketua (/pengesahan-sertifikat?token=...)
// -------------------------------------------------------------

let activeMagicApprovalState = null;

export async function renderPengesahanSertifikat() {
  const urlParams = new URLSearchParams(window.location.search);
  const token = (urlParams.get('token') || state.pageParams?.token || '').trim();
  const namaKkg = state.settings?.nama_kkg || 'Kelompok Kerja Guru (KKG)';

  if (!token) {
    return `
      <div class="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-12">
        <div class="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <div class="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 mx-auto flex items-center justify-center text-2xl mb-4">
            <i class="fas fa-link-slash"></i>
          </div>
          <h1 class="text-xl font-extrabold text-slate-900 dark:text-white">Tautan Pengesahan Tidak Lengkap</h1>
          <p class="text-sm text-slate-500 dark:text-slate-400 mt-2">
            Token pengesahan sertifikat tidak ditemukan pada alamat URL. Silakan buka kembali tautan resmi yang dikirimkan pengurus KKG melalui WhatsApp.
          </p>
          <a href="/" class="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-sm font-semibold transition">
            <i class="fas fa-home"></i>
            <span>Kembali ke Beranda</span>
          </a>
        </div>
      </div>
    `;
  }

  let approvalData = null;
  let errorMsg = '';
  try {
    const res = await api(`/sertifikat/approve/${encodeURIComponent(token)}`);
    approvalData = res.data;
  } catch (e) {
    errorMsg = e?.message || 'Tautan pengesahan tidak valid, sudah digunakan, atau telah kedaluwarsa.';
  }

  if (!approvalData) {
    return `
      <div class="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-4 py-12">
        <div class="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-rose-200 dark:border-rose-900/60 p-8 text-center">
          <div class="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-950/50 text-rose-600 mx-auto flex items-center justify-center text-2xl mb-4">
            <i class="fas fa-circle-xmark"></i>
          </div>
          <h1 class="text-xl font-extrabold text-slate-900 dark:text-white">Tautan Tidak Dapat Digunakan</h1>
          <p class="text-sm text-rose-600 dark:text-rose-400 font-medium mt-2">${escapeHtml(errorMsg)}</p>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-3">
            Hubungi Pengurus / Admin ${escapeHtml(namaKkg)} untuk meminta tautan pengesahan baru jika diperlukan.
          </p>
          <a href="/" class="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-sm font-semibold transition">
            <i class="fas fa-arrow-left"></i>
            <span>Ke Beranda Portal</span>
          </a>
        </div>
      </div>
    `;
  }

  activeMagicApprovalState = {
    token,
    roleType: approvalData.role_type || 'pengawas',
    requiresPin: Boolean(approvalData.requires_pin),
    kegiatan: approvalData.kegiatan || {},
  };

  const kegiatan = approvalData.kegiatan || {};
  const materiList = Array.isArray(approvalData.materi_list) ? approvalData.materi_list : [];
  const totalJp = Math.max(1, Math.round(Number(kegiatan.alokasi_jp) || 4));
  const roleType = approvalData.role_type || 'pengawas';
  const isPengawas = roleType === 'pengawas';
  const roleTitle = isPengawas ? 'Pengawas SD Pembina' : `Ketua ${namaKkg}`;
  const signer = approvalData.signer_profile || {};
  const defaultSignerNama = signer.nama_gelar || signer.nama || (isPengawas ? (kegiatan.ttd_pengawas_nama || state.settings?.pengawas_nama || '') : (kegiatan.ttd_ketua_nama || state.settings?.nama_ketua || ''));
  const defaultSignerNip = signer.nip || (isPengawas ? (kegiatan.ttd_pengawas_nip || state.settings?.pengawas_nip || '') : (kegiatan.ttd_ketua_nip || state.settings?.nip_ketua || ''));
  const hadirCount = Number(approvalData.hadir_count || 0);
  const readyCount = Number(approvalData.ready_reflection_count || 0);
  const alreadySigned = Boolean(approvalData.already_signed);

  return `
    <div class="min-h-screen bg-slate-100 dark:bg-slate-950 py-6 sm:py-10 px-3 sm:px-6 fade-in">
      <div class="max-w-2xl mx-auto space-y-5">
        <!-- Header Brand -->
        <div class="bg-gradient-to-br from-[#0f2454] via-[#1e3a8a] to-[#0f766e] text-white rounded-3xl p-6 shadow-xl relative overflow-hidden">
          <div class="flex items-center gap-3 mb-3">
            <div class="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center text-xl shrink-0">
              <i class="fas fa-stamp"></i>
            </div>
            <div>
              <span class="inline-block px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[11px] font-bold uppercase tracking-wider">
                Pengesahan Sertifikat Resmi
              </span>
              <h1 class="text-lg sm:text-xl font-extrabold leading-tight mt-0.5">${escapeHtml(namaKkg)}</h1>
            </div>
          </div>
          <p class="text-xs sm:text-sm text-white/85 leading-relaxed">
            Halaman pengesahan cepat untuk <strong>${escapeHtml(roleTitle)}</strong>. Periksa rincian kegiatan dan struktur JP di bawah ini sebelum membubuhkan tanda tangan elektronik resmi.
          </p>
        </div>

        <!-- Ringkasan Kegiatan -->
        <div class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6 space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="text-[11px] font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                ${escapeHtml(kegiatan.jenis_kegiatan || 'Pengembangan Keprofesian Berkelanjutan (PKB)')}
              </span>
              <h2 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-0.5 leading-snug">
                ${escapeHtml(kegiatan.nama_kegiatan || 'Kegiatan KKG')}
              </h2>
            </div>
            <span class="shrink-0 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
              ${totalJp} JP
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/60">
              <span class="text-slate-400 block mb-0.5"><i class="fas fa-calendar-day mr-1"></i>Tanggal Pelaksanaan</span>
              <strong class="text-slate-800 dark:text-slate-100">${escapeHtml(formatDateFormal(kegiatan.tanggal))}</strong>
            </div>
            <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/60">
              <span class="text-slate-400 block mb-0.5"><i class="fas fa-map-marker-alt mr-1"></i>Tempat / Lokasi</span>
              <strong class="text-slate-800 dark:text-slate-100">${escapeHtml(kegiatan.tempat || state.settings?.alamat_sekretariat || 'Sekretariat KKG')}</strong>
            </div>
          </div>

          <!-- Statistik Peserta -->
          <div class="grid grid-cols-2 gap-3">
            <div class="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50">
              <span class="text-[11px] font-semibold text-blue-700 dark:text-blue-300 block">Peserta Hadir</span>
              <span class="text-2xl font-black text-blue-900 dark:text-blue-100">${hadirCount}</span>
              <span class="text-[11px] text-blue-700/70 dark:text-blue-300/70 ml-1">guru</span>
            </div>
            <div class="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50">
              <span class="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 block">Siap Terbit (Refleksi)</span>
              <span class="text-2xl font-black text-emerald-900 dark:text-emerald-100">${readyCount}</span>
              <span class="text-[11px] text-emerald-700/70 dark:text-emerald-300/70 ml-1">sertifikat</span>
            </div>
          </div>

          <!-- Tabel Struktur Materi -->
          <div>
            <h3 class="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Struktur Program & Alokasi JP
            </h3>
            <div class="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
              <table class="w-full text-xs text-left border-collapse">
                <thead>
                  <tr class="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    <th class="px-3 py-2 text-center w-10">No</th>
                    <th class="px-3 py-2">Materi Pokok</th>
                    <th class="px-3 py-2 hidden sm:table-cell">Narasumber</th>
                    <th class="px-3 py-2 text-center w-16">JP</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200 dark:divide-slate-700">
                  ${materiList.length > 0 ? materiList.map((m, idx) => `
                    <tr class="bg-white dark:bg-slate-900">
                      <td class="px-3 py-2 text-center text-slate-500">${idx + 1}</td>
                      <td class="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                        ${escapeHtml(m.materi || '')}
                        <span class="block sm:hidden text-[11px] text-slate-400 mt-0.5">${escapeHtml(m.narasumber || kegiatan.narasumber || '-')}</span>
                      </td>
                      <td class="px-3 py-2 text-slate-600 dark:text-slate-300 hidden sm:table-cell">${escapeHtml(m.narasumber || kegiatan.narasumber || '-')}</td>
                      <td class="px-3 py-2 text-center font-bold text-slate-800 dark:text-slate-100">${Math.max(1, Math.round(Number(m.jp) || 1))}</td>
                    </tr>
                  `).join('') : `
                    <tr class="bg-white dark:bg-slate-900">
                      <td colspan="4" class="px-3 py-3 text-center text-slate-500">Struktur materi mengikuti alokasi standar ${totalJp} JP.</td>
                    </tr>
                  `}
                  <tr class="bg-slate-50 dark:bg-slate-800/80 font-extrabold">
                    <td colspan="2" class="px-3 py-2 text-right uppercase text-slate-600 dark:text-slate-300 sm:hidden">Total</td>
                    <td colspan="3" class="px-3 py-2 text-right uppercase text-slate-600 dark:text-slate-300 hidden sm:table-cell">Total Beban Belajar</td>
                    <td class="px-3 py-2 text-center text-teal-700 dark:text-teal-300">${totalJp} JP</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Panel Aksi Persetujuan -->
        <div id="magic-approval-action-card" class="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 sm:p-6">
          ${alreadySigned ? `
            <div class="text-center py-4 space-y-3">
              <div class="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 mx-auto flex items-center justify-center text-3xl">
                <i class="fas fa-circle-check"></i>
              </div>
              <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">Pengesahan Sudah Tercatat</h3>
              <p class="text-sm text-slate-600 dark:text-slate-400">
                Kegiatan ini telah ditandatangani oleh <strong>${escapeHtml(roleTitle)}</strong>. Anda tidak perlu melakukan tindakan tambahan.
              </p>
            </div>
          ` : `
            <div class="flex items-center gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div class="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 flex items-center justify-center">
                <i class="fas fa-user-tie"></i>
              </div>
              <div>
                <h3 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">Konfirmasi Penandatangan</h3>
                <p class="text-xs text-slate-500 dark:text-slate-400">Sebagai ${escapeHtml(roleTitle)}${signer.instansi ? ` · ${escapeHtml(signer.instansi)}` : ''}</p>
              </div>
            </div>

            <form id="magic-approval-form" onsubmit="window.submitMagicApproval(event, 'approve')" class="space-y-4">
              <div>
                <label for="magic-ttd-nama" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  Nama Lengkap & Gelar Penandatangan <span class="text-rose-500">*</span>
                </label>
                <input
                  id="magic-ttd-nama"
                  name="ttd_nama"
                  type="text"
                  required
                  maxlength="150"
                  value="${escapeHtml(defaultSignerNama)}"
                  placeholder="Contoh: H. Ahmad Fauzi, M.Pd."
                  class="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label for="magic-ttd-nip" class="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  NIP Penandatangan
                </label>
                <input
                  id="magic-ttd-nip"
                  name="ttd_nip"
                  type="text"
                  maxlength="50"
                  value="${escapeHtml(defaultSignerNip)}"
                  placeholder="197001011995031001"
                  class="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              ${approvalData.requires_pin ? `
                <div class="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
                  <label for="magic-approval-pin" class="block text-xs font-extrabold text-amber-900 dark:text-amber-200 mb-1.5">
                    <i class="fas fa-key mr-1"></i>PIN Pengesahan 6-Digit <span class="text-rose-500">*</span>
                  </label>
                  <input
                    id="magic-approval-pin"
                    name="pin"
                    type="password"
                    inputmode="numeric"
                    autocomplete="one-time-code"
                    maxlength="6"
                    pattern="\\d{6}"
                    required
                    placeholder="••••••"
                    class="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-lg tracking-[0.4em] text-center font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <p class="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-1.5">
                    Masukkan PIN 6 digit yang telah terdaftar pada Profil Penandatangan untuk memverifikasi otoritas Anda.
                  </p>
                </div>
              ` : ''}

              <button
                id="btn-magic-approve"
                type="submit"
                class="w-full min-h-[50px] px-5 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-2xl font-extrabold text-sm shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <i class="fas fa-check-double"></i>
                <span>Setujui & Sahkan Sertifikat</span>
              </button>
            </form>

            <!-- Opsi Tolak & Minta Revisi -->
            <div class="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onclick="document.getElementById('magic-reject-box')?.classList.toggle('hidden')"
                class="w-full py-2.5 px-4 rounded-xl border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <i class="fas fa-rotate-left"></i>
                <span>Ada Kekeliruan? Tolak & Minta Revisi</span>
              </button>

              <div id="magic-reject-box" class="hidden mt-3 p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/60 space-y-3">
                <label for="magic-rejection-note" class="block text-xs font-bold text-rose-900 dark:text-rose-200">
                  Catatan Revisi untuk Pengurus KKG <span class="text-rose-500">*</span>
                </label>
                <textarea
                  id="magic-rejection-note"
                  rows="3"
                  minlength="5"
                  maxlength="500"
                  placeholder="Contoh: Mohon perbaiki rincian JP pada materi ke-2 dan lengkapi nama narasumber."
                  class="w-full px-3.5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
                ></textarea>
                <button
                  id="btn-magic-reject"
                  type="button"
                  onclick="window.submitMagicApproval(event, 'reject')"
                  class="w-full min-h-[44px] px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <i class="fas fa-ban"></i>
                  <span>Tolak & Minta Revisi</span>
                </button>
              </div>
            </div>
          `}
        </div>

        <div class="text-center text-xs text-slate-400 pb-4">
          <a href="/" class="hover:text-teal-600 font-semibold">Portal Digital ${escapeHtml(namaKkg)}</a>
        </div>
      </div>
    </div>
  `;
}

export async function submitMagicApproval(event, action) {
  if (event && typeof event.preventDefault === 'function') event.preventDefault();
  if (!activeMagicApprovalState?.token) {
    showToast('Sesi pengesahan tidak ditemukan. Muat ulang halaman.', 'error');
    return;
  }

  const { token, requiresPin } = activeMagicApprovalState;
  const namaInput = document.getElementById('magic-ttd-nama');
  const nipInput = document.getElementById('magic-ttd-nip');
  const pinInput = document.getElementById('magic-approval-pin');
  const noteInput = document.getElementById('magic-rejection-note');
  const approveBtn = document.getElementById('btn-magic-approve');
  const rejectBtn = document.getElementById('btn-magic-reject');

  const ttdNama = String(namaInput?.value || '').trim();
  const ttdNip = String(nipInput?.value || '').trim();
  const pin = String(pinInput?.value || '').trim();
  const rejectionNote = String(noteInput?.value || '').trim();

  if (requiresPin && !/^\d{6}$/.test(pin)) {
    showToast('PIN Pengesahan wajib diisi tepat 6 digit angka.', 'warning');
    pinInput?.focus();
    return;
  }

  if (action === 'approve' && !ttdNama) {
    showToast('Nama penandatangan wajib diisi.', 'warning');
    namaInput?.focus();
    return;
  }

  if (action === 'reject' && rejectionNote.length < 5) {
    showToast('Tuliskan catatan revisi minimal 5 karakter.', 'warning');
    noteInput?.focus();
    return;
  }

  const payload = action === 'reject'
    ? { action: 'reject', rejection_note: rejectionNote, ...(pin ? { pin } : {}) }
    : { action: 'approve', ttd_nama: ttdNama, ttd_nip: ttdNip, ...(pin ? { pin } : {}) };

  if (approveBtn) approveBtn.disabled = true;
  if (rejectBtn) rejectBtn.disabled = true;

  try {
    const res = await api(`/sertifikat/approve/${encodeURIComponent(token)}`, {
      method: 'POST',
      body: payload,
    });
    const result = res.data || {};
    const card = document.getElementById('magic-approval-action-card');

    if (action === 'approve') {
      const issued = Number(result.sertifikat_issued || 0);
      showToast(res.message || 'Pengesahan berhasil disimpan!', 'success');
      if (card) {
        card.innerHTML = `
          <div class="text-center py-6 space-y-3 animate-fade-in">
            <div class="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 mx-auto flex items-center justify-center text-3xl shadow-sm">
              <i class="fas fa-circle-check"></i>
            </div>
            <h3 class="text-xl font-extrabold text-slate-900 dark:text-white">Sertifikat Berhasil Disahkan!</h3>
            <p class="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              ${escapeHtml(res.message || 'Tanda tangan elektronik Anda telah tercatat secara sah pada sistem.')}
            </p>
            ${issued > 0 ? `
              <div class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold">
                <i class="fas fa-award"></i>
                <span>${issued} sertifikat peserta langsung diterbitkan otomatis</span>
              </div>
            ` : ''}
          </div>
        `;
      }
    } else {
      showToast(res.message || 'Permintaan revisi telah dikirim ke pengurus KKG.', 'info');
      if (card) {
        card.innerHTML = `
          <div class="text-center py-6 space-y-3 animate-fade-in">
            <div class="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-600 mx-auto flex items-center justify-center text-3xl">
              <i class="fas fa-rotate-left"></i>
            </div>
            <h3 class="text-lg font-extrabold text-slate-900 dark:text-white">Permintaan Revisi Tercatat</h3>
            <p class="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Status pengesahan dikembalikan ke pengurus KKG dengan catatan:
            </p>
            <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-950 dark:text-amber-200 max-w-md mx-auto">
              "${escapeHtml(rejectionNote)}"
            </div>
          </div>
        `;
      }
    }
  } catch (e) {
    showToast(e?.message || 'Gagal memproses pengesahan sertifikat.', 'error');
    if (approveBtn) approveBtn.disabled = false;
    if (rejectBtn) rejectBtn.disabled = false;
  }
}

// -------------------------------------------------------------
// Singleton Scaled A4 Landscape Preview Viewer (WYSIWYG)
// -------------------------------------------------------------

function disconnectPreviewObserver() {
  if (previewResizeObserver) {
    try { previewResizeObserver.disconnect(); } catch (_) { }
    previewResizeObserver = null;
  }
}

function applyScaledPreviewLayout() {
  const viewport = document.getElementById('sertifikat-preview-viewport');
  const stage = document.getElementById('sertifikat-paper-content');
  if (!viewport || !stage) return;

  const availW = Math.max(260, viewport.clientWidth - 32);
  let scale = 1;
  if (previewZoomMode === 'fit') {
    scale = Math.min(1, availW / CERT_PAGE_WIDTH);
  } else {
    const numeric = parseFloat(previewZoomMode);
    scale = Number.isFinite(numeric) && numeric > 0 ? numeric : 1;
  }

  const slots = stage.querySelectorAll('.cert-scale-slot');
  slots.forEach((slot) => {
    const pageNum = slot.dataset.certPage;
    const visible = previewPageMode === 'all' || previewPageMode === pageNum;
    slot.style.display = visible ? 'block' : 'none';
    if (!visible) return;

    slot.style.width = `${Math.round(CERT_PAGE_WIDTH * scale)}px`;
    slot.style.height = `${Math.round(CERT_PAGE_HEIGHT * scale)}px`;

    const inner = slot.querySelector('.cert-scale-inner');
    if (inner) {
      inner.style.transform = `scale(${scale})`;
      inner.style.transformOrigin = 'top left';
    }
  });

  const zoomLabel = document.getElementById('cert-zoom-indicator');
  if (zoomLabel) {
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  }
}

function syncToolbarControls() {
  const zoomBtns = document.querySelectorAll('[data-cert-zoom]');
  zoomBtns.forEach((btn) => {
    const active = btn.dataset.certZoom === previewZoomMode;
    btn.className = active
      ? 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-teal-600 text-white shadow-xs transition cursor-pointer'
      : 'px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition cursor-pointer';
  });

  const pageBtns = document.querySelectorAll('[data-cert-page-tab]');
  pageBtns.forEach((btn) => {
    const active = btn.dataset.certPageTab === previewPageMode;
    btn.className = active
      ? 'px-2.5 py-1.5 rounded-lg text-xs font-bold bg-teal-600 text-white shadow-xs transition cursor-pointer'
      : 'px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition cursor-pointer';
  });

  const themeSelect = document.getElementById('cert-theme-switcher');
  if (themeSelect && themeSelect.value !== previewThemeId) {
    themeSelect.value = previewThemeId;
  }
}

function renderPreviewPagesIntoModal() {
  const container = document.getElementById('sertifikat-paper-content');
  if (!container || !lastPreviewCertData) return;

  const html = buildSertifikatPaperHTML(lastPreviewCertData, previewThemeId);
  const temp = document.createElement('div');
  temp.innerHTML = html;

  const styleEl = temp.querySelector('style');
  const page1 = temp.querySelector('.cert-page-1');
  const page2 = temp.querySelector('.cert-page-2');

  container.innerHTML = '';
  if (styleEl) container.appendChild(styleEl);

  const mountSlot = (pageEl, pageNum, label) => {
    if (!pageEl) return;
    const slot = document.createElement('div');
    slot.className = 'cert-scale-slot relative mx-auto shadow-2xl border border-slate-300/80 dark:border-slate-700 bg-white overflow-hidden';
    slot.dataset.certPage = String(pageNum);
    slot.setAttribute('aria-label', label);

    const inner = document.createElement('div');
    inner.className = 'cert-scale-inner';
    inner.style.width = `${CERT_PAGE_WIDTH}px`;
    inner.style.height = `${CERT_PAGE_HEIGHT}px`;
    inner.appendChild(pageEl);

    slot.appendChild(inner);
    container.appendChild(slot);
  };

  mountSlot(page1, 1, 'Halaman 1 — Piagam Sertifikat');
  mountSlot(page2, 2, 'Halaman 2 — Lampiran Struktur JP');

  // Attach safe JS image fallbacks without inline onerror attributes
  container.querySelectorAll('img[data-hide-on-error], img[data-fallback-src]').forEach((img) => {
    img.addEventListener('error', () => {
      const fb = img.dataset.fallbackSrc;
      if (fb && img.getAttribute('src') !== fb) {
        img.removeAttribute('data-fallback-src');
        img.src = fb;
      } else {
        img.style.display = 'none';
      }
    });
  });

  syncToolbarControls();
  applyScaledPreviewLayout();
}

function attachPreviewObserver() {
  disconnectPreviewObserver();
  const viewport = document.getElementById('sertifikat-preview-viewport');
  if (!viewport) return;

  if (typeof ResizeObserver !== 'undefined') {
    previewResizeObserver = new ResizeObserver(() => {
      applyScaledPreviewLayout();
    });
    previewResizeObserver.observe(viewport);
  }
  applyScaledPreviewLayout();
}

function ensurePreviewModal() {
  let modal = document.getElementById('modal-sertifikat-preview');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'modal-sertifikat-preview';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'sertifikat-preview-title');
  modal.className = 'hidden fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-hidden animate-fade-in';
  modal.innerHTML = `
    <div class="bg-white dark:bg-slate-900 w-full max-w-7xl rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col max-h-[95vh]">
      <!-- Top Bar -->
      <div class="px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          <span class="w-9 h-9 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center text-sm shrink-0">
            <i class="fas fa-award"></i>
          </span>
          <div class="min-w-0">
            <h3 id="sertifikat-preview-title" class="font-bold text-slate-800 dark:text-slate-100 text-sm sm:text-base truncate">Pratinjau Dokumen Sertifikat Resmi</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">WYSIWYG A4 Landscape (297 × 210 mm) · Skala <span id="cert-zoom-indicator" class="font-mono font-bold">100%</span></p>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button id="btn-download-pdf-sertifikat" type="button" onclick="window.downloadSertifikatPdf()" class="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-teal-600/20 flex items-center gap-1.5 transition cursor-pointer">
            <i class="fas fa-file-pdf"></i>
            <span>Unduh PDF</span>
          </button>
          <button id="btn-download-png-sertifikat" type="button" onclick="window.downloadSertifikatPng()" class="px-3 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-sm flex items-center gap-1.5 transition cursor-pointer">
            <i class="fas fa-image"></i>
            <span class="hidden sm:inline">PNG</span>
          </button>
          <button id="btn-print-sertifikat" type="button" onclick="window.printSertifikat()" class="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs sm:text-sm font-semibold shadow-xs flex items-center gap-1.5 transition cursor-pointer">
            <i class="fas fa-print"></i>
            <span class="hidden md:inline">Cetak</span>
          </button>
          <button type="button" onclick="window.closeSertifikatModal()" aria-label="Tutup pratinjau sertifikat" class="w-9 h-9 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 flex items-center justify-center transition cursor-pointer">
            <i class="fas fa-times"></i>
          </button>
        </div>
      </div>

      <!-- Secondary Controls Toolbar -->
      <div class="px-4 sm:px-6 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <!-- Page Switcher -->
        <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800" role="group" aria-label="Pilih halaman sertifikat">
          <button type="button" data-cert-page-tab="all" onclick="window.setCertPreviewPage('all')">Semua</button>
          <button type="button" data-cert-page-tab="1" onclick="window.setCertPreviewPage('1')">Hal. 1 (Piagam)</button>
          <button type="button" data-cert-page-tab="2" onclick="window.setCertPreviewPage('2')">Hal. 2 (Lampiran JP)</button>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <!-- Theme Preview Switcher -->
          <label class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <i class="fas fa-palette text-teal-600"></i>
            <select id="cert-theme-switcher" onchange="window.setCertPreviewTheme(this.value)" aria-label="Tema sertifikat" class="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer">
              <option value="classic_navy">Klasik Navy</option>
              <option value="merdeka_teal">Kurikulum Merdeka</option>
              <option value="modern_charcoal">Minimalis Modern</option>
            </select>
          </label>

          <!-- Zoom Selector -->
          <div class="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800" role="group" aria-label="Skala tampilan">
            <button type="button" data-cert-zoom="fit" onclick="window.setCertPreviewZoom('fit')">Fit</button>
            <button type="button" data-cert-zoom="0.75" onclick="window.setCertPreviewZoom('0.75')">75%</button>
            <button type="button" data-cert-zoom="1" onclick="window.setCertPreviewZoom('1')">100%</button>
          </div>
        </div>
      </div>

      <!-- Scaled WYSIWYG Viewport -->
      <div id="sertifikat-preview-viewport" class="flex-1 overflow-auto bg-slate-200/80 dark:bg-slate-950 p-4 sm:p-6">
        <div id="sertifikat-paper-content" class="flex flex-col items-center gap-6 min-w-fit"></div>
      </div>
    </div>
  `;
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeSertifikatModal();
  });
  document.body.appendChild(modal);
  return modal;
}

export function setCertPreviewZoom(mode) {
  previewZoomMode = ['fit', '0.75', '1'].includes(String(mode)) ? String(mode) : 'fit';
  syncToolbarControls();
  applyScaledPreviewLayout();
}

export function setCertPreviewPage(mode) {
  previewPageMode = ['all', '1', '2'].includes(String(mode)) ? String(mode) : 'all';
  syncToolbarControls();
  applyScaledPreviewLayout();
}

export function setCertPreviewTheme(themeId) {
  previewThemeId = CERT_THEMES[themeId] ? themeId : 'classic_navy';
  renderPreviewPagesIntoModal();
}

export async function previewSertifikat(tokenHash) {
  if (!tokenHash || previewInFlight) return;
  previewInFlight = true;
  try {
    const res = await api(`/sertifikat/detail/${encodeURIComponent(tokenHash)}`);
    const data = res.data;
    if (!data || !data.is_valid) {
      throw new Error('Sertifikat belum sah atau tidak tersedia untuk dicetak');
    }

    lastPreviewCertData = data;
    previewZoomMode = 'fit';
    previewPageMode = 'all';
    previewThemeId = CERT_THEMES[data.cert_theme] ? data.cert_theme : 'classic_navy';

    const modal = ensurePreviewModal();
    openUiDialog(modal, {
      initialFocus: '#btn-print-sertifikat',
      onClose: () => disconnectPreviewObserver(),
    });
    renderPreviewPagesIntoModal();
    requestAnimationFrame(() => attachPreviewObserver());
  } catch (e) {
    showToast(e.message || 'Gagal memuat pratinjau sertifikat', 'error');
  } finally {
    previewInFlight = false;
  }
}

export function closeSertifikatModal() {
  disconnectPreviewObserver();
  const modal = document.getElementById('modal-sertifikat-preview');
  if (modal) closeUiDialog(modal);
}

/**
 * Isolated A4 Landscape Print Engine using hidden iframe.
 * Immune to global `.fixed { display: none }` and global `@page portrait 3cm/4cm`.
 */
export function printSertifikat() {
  const container = document.getElementById('sertifikat-paper-content');
  const paperHtml = lastPreviewCertData
    ? buildSertifikatPaperHTML(lastPreviewCertData, previewThemeId)
    : (container?.innerHTML || '');

  if (!paperHtml.trim()) {
    showToast('Dokumen sertifikat belum siap untuk dicetak.', 'warning');
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  const cleanup = () => {
    try { iframe.remove(); } catch (_) { }
  };

  let printed = false;
  const triggerPrint = async () => {
    if (printed) return;
    printed = true;
    try {
      const win = iframe.contentWindow;
      if (!win) { cleanup(); return; }
      if (win.document?.fonts?.ready) {
        await Promise.race([
          win.document.fonts.ready.catch(() => { }),
          new Promise((resolve) => setTimeout(resolve, 900)),
        ]);
      }
      win.onafterprint = cleanup;
      win.focus();
      win.print();
      setTimeout(cleanup, 60000);
    } catch (_) {
      cleanup();
      window.print();
    }
  };

  // Bind onload BEFORE opening document so fast/cached loads never miss the event
  iframe.onload = () => setTimeout(() => { triggerPrint(); }, 250);
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    cleanup();
    showToast('Browser memblokir jendela cetak sertifikat.', 'error');
    return;
  }

  const titleText = escapeHtml(
    lastPreviewCertData?.nomor_sertifikat
      ? `Sertifikat ${lastPreviewCertData.nomor_sertifikat}`
      : 'Sertifikat Resmi KKG'
  );

  doc.open();
  doc.write(`<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>${titleText}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="${CERT_GOOGLE_FONTS_HREF}" rel="stylesheet">
  <link rel="stylesheet" href="/static/style.css">
  <style>
    @page {
      size: A4 landscape !important;
      margin: 0 !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .cert-print-root {
      width: 297mm;
      margin: 0 auto;
    }
    .certificate-page {
      width: 297mm !important;
      height: 210mm !important;
      min-height: 210mm !important;
      max-height: 210mm !important;
      margin: 0 !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      overflow: hidden !important;
      box-sizing: border-box !important;
      page-break-after: always !important;
      break-after: page !important;
    }
    .certificate-page:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
  </style>
</head>
<body>
  <div class="cert-print-root">${paperHtml}</div>
</body>
</html>`);
  doc.close();

  // Safety fallback if stylesheet/font load event stalls
  setTimeout(() => { triggerPrint(); }, 1800);
}

async function inlineImagesForSvgExport(rootEl) {
  const imgs = Array.from(rootEl.querySelectorAll('img'));
  await Promise.all(imgs.map(async (img) => {
    const src = img.getAttribute('src') || '';
    if (!src || src.startsWith('data:')) return;
    try {
      const resp = await fetch(src, { credentials: 'include' });
      if (!resp.ok) {
        img.remove();
        return;
      }
      const blob = await resp.blob();
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      if (dataUrl) img.setAttribute('src', dataUrl);
    } catch (_) {
      img.remove();
    }
  }));
}

async function renderCertificatePageToCanvas(pageEl, theme, scale = 2) {
  const clone = pageEl.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
  await inlineImagesForSvgExport(clone);

  const serialized = new XMLSerializer().serializeToString(clone);
  const embeddedStyles = `
    .certificate-page { width: ${CERT_PAGE_WIDTH}px; height: ${CERT_PAGE_HEIGHT}px; background: ${theme.paperBg}; color: ${theme.textPrimary}; position: relative; overflow: hidden; box-sizing: border-box; font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, Arial, sans-serif; }
    .certificate-page * { box-sizing: border-box; }
    .cert-serif-title { font-family: 'Cinzel', 'Playfair Display', Georgia, 'Times New Roman', serif; }
    .cert-serif-name { font-family: 'Playfair Display', Georgia, 'Times New Roman', serif; }
  `.trim();
  const svgString = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${CERT_PAGE_WIDTH}" height="${CERT_PAGE_HEIGHT}" viewBox="0 0 ${CERT_PAGE_WIDTH} ${CERT_PAGE_HEIGHT}">
      <foreignObject x="0" y="0" width="100%" height="100%">
        <div xmlns="http://www.w3.org/1999/xhtml" style="width:${CERT_PAGE_WIDTH}px;height:${CERT_PAGE_HEIGHT}px;font-family:'Plus Jakarta Sans',Arial,sans-serif;">
          <style xmlns="http://www.w3.org/1999/xhtml">${embeddedStyles}</style>
          ${serialized}
        </div>
      </foreignObject>
    </svg>
  `.trim();

  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
  const img = new Image();
  img.decoding = 'async';

  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error('SVG_FOREIGN_OBJECT_BLOCKED'));
    img.src = svgDataUrl;
  });

  const canvas = document.createElement('canvas');
  canvas.width = CERT_PAGE_WIDTH * scale;
  canvas.height = CERT_PAGE_HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  ctx.fillStyle = theme.paperBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, CERT_PAGE_WIDTH, CERT_PAGE_HEIGHT);
  return canvas;
}

/**
 * Unduh sertifikat lengkap (Hal. 1 Piagam + Hal. 2 Lampiran JP) langsung sebagai PDF A4 Landscape 1-klik.
 * Menggunakan jsPDF yang dimuat on-demand via CDN, dengan fallback aman ke jendela Cetak bila browser/jaringan membatasi.
 */
export async function downloadSertifikatPdf() {
  if (!lastPreviewCertData) {
    showToast('Dokumen sertifikat belum siap untuk diunduh.', 'warning');
    return;
  }

  const btn = document.getElementById('btn-download-pdf-sertifikat');
  const prevHtml = btn?.innerHTML || '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>Membuat PDF...</span>';
  }

  try {
    await ensureExternalLib('jspdf');
    const jsPDFCtor = window.jspdf?.jsPDF;
    if (!jsPDFCtor) throw new Error('JSPDF_UNAVAILABLE');

    const pages = Array.from(document.querySelectorAll('#sertifikat-paper-content .cert-page-1, #sertifikat-paper-content .cert-page-2'));
    if (!pages.length) throw new Error('CERT_PAGES_MISSING');

    const theme = resolveTheme(previewThemeId, lastPreviewCertData.cert_theme);
    const pdf = new jsPDFCtor({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    for (let i = 0; i < pages.length; i++) {
      const canvas = await renderCertificatePageToCanvas(pages[i], theme, 2);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
      if (i > 0) pdf.addPage('a4', 'landscape');
      pdf.addImage(dataUrl, 'JPEG', 0, 0, 297, 210, undefined, 'FAST');
    }

    const safeNomor = String(lastPreviewCertData.nomor_sertifikat || 'KKG').replace(/[^a-zA-Z0-9_-]+/g, '-');
    pdf.save(`Sertifikat-${safeNomor}.pdf`);
    showToast(`PDF Sertifikat (${pages.length} halaman A4 Landscape) berhasil diunduh!`, 'success');
  } catch (err) {
    console.warn('Direct PDF export fallback to print:', err);
    showToast('Mengalihkan ke jendela Cetak / Simpan PDF bawaan browser...', 'info');
    await printSertifikat();
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  }
}

/**
 * Unduh halaman aktif sertifikat sebagai PNG beresolusi tinggi (2x / 2246x1588px)
 * via SVG foreignObject -> Canvas, dengan fallback aman ke Cetak PDF bila dibatasi browser.
 */
export async function downloadSertifikatPng() {
  if (!lastPreviewCertData) {
    showToast('Dokumen sertifikat belum siap untuk diunduh.', 'warning');
    return;
  }

  const activePageNum = previewPageMode === '2' ? 2 : 1;
  const pageEl = document.querySelector(`#sertifikat-paper-content .cert-page-${activePageNum}`);
  if (!pageEl) {
    showToast('Halaman sertifikat tidak ditemukan di pratinjau.', 'warning');
    return;
  }

  const btn = document.getElementById('btn-download-png-sertifikat');
  const prevHtml = btn?.innerHTML || '';
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span class="hidden sm:inline">Memproses...</span>';
  }

  try {
    const theme = resolveTheme(previewThemeId, lastPreviewCertData.cert_theme);
    const scale = 2;
    const canvas = await renderCertificatePageToCanvas(pageEl, theme, scale);

    const pngBlob = await new Promise((resolve, reject) => {
      try {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('CANVAS_TO_BLOB_FAILED'));
        }, 'image/png');
      } catch (err) {
        reject(err);
      }
    });

    const safeNomor = String(lastPreviewCertData.nomor_sertifikat || 'KKG').replace(/[^a-zA-Z0-9_-]+/g, '-');
    const filename = `Sertifikat-${safeNomor}-Hal${activePageNum}.png`;
    const objectUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

    showToast(`PNG Halaman ${activePageNum} (${CERT_PAGE_WIDTH * scale}×${CERT_PAGE_HEIGHT * scale}px) berhasil diunduh!`, 'success');
  } catch (_) {
    showToast('Browser membatasi ekspor PNG langsung. Gunakan tombol "Unduh PDF" atau "Cetak".', 'warning');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = prevHtml;
    }
  }
}

export function copyVerifyLink(tokenHash) {
  if (!tokenHash) return;
  const url = `${window.location.origin}/verifikasi?token=${encodeURIComponent(tokenHash)}`;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(url).then(() => {
      showToast('Tautan verifikasi publik berhasil disalin ke clipboard!', 'success');
    }).catch(() => fallbackCopyText(url));
  } else {
    fallbackCopyText(url);
  }
}

function fallbackCopyText(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) {
      showToast('Tautan verifikasi publik berhasil disalin ke clipboard!', 'success');
      return;
    }
  } catch (_) { }
  promptDialog({
    title: 'Salin Tautan Verifikasi',
    message: 'Salin tautan verifikasi sertifikat di bawah ini:',
    confirmText: 'Tutup',
    hideCancel: true,
    fields: [{ name: 'url', label: 'Tautan Verifikasi Publik', value: text, readOnly: true }]
  });
}

window.handleCertAction = function (btn) {
  const action = btn?.dataset?.certAction;
  const token = btn?.dataset?.certToken;
  if (!token) return;
  if (action === 'preview') previewSertifikat(token);
  else if (action === 'copy') copyVerifyLink(token);
};

window.previewSertifikat = previewSertifikat;
window.closeSertifikatModal = closeSertifikatModal;
window.printSertifikat = printSertifikat;
window.downloadSertifikatPdf = downloadSertifikatPdf;
window.downloadSertifikatPng = downloadSertifikatPng;
window.copyVerifyLink = copyVerifyLink;
window.setCertPreviewZoom = setCertPreviewZoom;
window.setCertPreviewPage = setCertPreviewPage;
window.setCertPreviewTheme = setCertPreviewTheme;
window.submitMagicApproval = submitMagicApproval;

/**
 * Generator HTML Sertifikat 2 Halaman Standar Emas (1123px × 794px A4 Landscape)
 */
export function buildSertifikatPaperHTML(data, themeOverride) {
  const theme = resolveTheme(themeOverride, data?.cert_theme);
  const verifyTarget = data.verify_url || `${typeof window !== 'undefined' ? window.location.origin : 'https://ruangkkg.id'}/verifikasi?token=${encodeURIComponent(data.token_hash || '')}`;

  let qrUrl = isSafeSvgDataUri(data.qr_svg_data_uri) ? data.qr_svg_data_uri.trim() : '';
  if (!qrUrl) {
    try {
      const generated = generateQrSvgDataUri(verifyTarget, { margin: 4, dark: '#000000', light: '#ffffff' });
      qrUrl = isSafeSvgDataUri(generated) ? generated : '';
    } catch (_) {
      qrUrl = '';
    }
  }

  const org = data.org || {};
  const namaKkg = org.nama_kkg || state.settings?.nama_kkg || 'Kelompok Kerja Guru (KKG)';
  const kabupaten = org.kabupaten || state.settings?.kabupaten || '';
  const kecamatan = org.kecamatan || state.settings?.kecamatan || '';
  const gugus = org.gugus || state.settings?.gugus || '';
  const alamatSekretariat = String(org.alamat_sekretariat || state.settings?.alamat_sekretariat || '').trim();
  const webUrl = String(state.settings?.app_url || state.settings?.website_kkg || '').trim();
  const sekretariatLine = [
    alamatSekretariat ? `Sekretariat: ${alamatSekretariat}` : '',
    webUrl,
  ].filter(Boolean).join(' · ');

  const pemdaHeading = formatPemerintahDaerah(kabupaten);
  const kkgLogoUrl = sanitizeSafeUrl(org.logo_url || state.settings?.logo_url) || '/static/img/logo-kkg.png';
  const isPurwakartaOrg = state.settings?.region_profile === 'purwakarta' || /purwakarta/i.test(String(kabupaten || ''));
  const pemdaLogoUrl = sanitizeSafeUrl(org.pemda_logo_url || state.settings?.pemda_logo_url || '') || (isPurwakartaOrg ? '/static/img/logo-kabupaten.png' : '');
  const totalJp = Math.max(1, Math.round(Number(data.alokasi_jp) || 4));
  const tanggalFormal = formatDateFormal(data.tanggal);
  const tempat = data.tempat || alamatSekretariat || 'Sekretariat KKG';

  const recipientRole = data.recipient_role || 'PESERTA AKTIF';
  const jenisKegiatan = data.jenis_kegiatan || 'Workshop Pengembangan Keprofesian Berkelanjutan (PKB)';
  const pengawasInstansi = data.pengawas_instansi || state.settings?.pengawas_instansi || 'Pengawas SD Pembina';
  const pengawasNama = data.ttd_pengawas_nama || 'Pengawas Pembina';
  const pengawasNip = data.ttd_pengawas_nip || '-';
  const ketuaNama = data.ttd_ketua_nama || 'Ketua KKG';
  const ketuaNip = data.ttd_ketua_nip || '-';

  const safePengawasTtd = sanitizeSafeUrl(data.assets?.pengawas_ttd || '');
  const safeKetuaTtd = sanitizeSafeUrl(data.assets?.ketua_ttd || '');
  const safeKetuaStamp = sanitizeSafeUrl(data.assets?.ketua_stamp || '');

  const fingerprintHex = String(data.payload_sha256 || '').trim();
  const fingerprint16 = fingerprintHex ? fingerprintHex.slice(0, 16) : String(data.token_hash || '').slice(0, 16);
  const cryptoVerified = data.crypto_verified === true;

  const materiList = Array.isArray(data.materi_list) ? data.materi_list : [];
  const defaultNarasumber = data.narasumber || `Pengawas Pembina & Tim Fasilitator ${namaKkg}`;
  const isDenseTable = materiList.length > 6;
  const isUltraDenseTable = materiList.length > 9;
  const p2Padding = isUltraDenseTable ? '26px 46px 20px 46px' : (isDenseTable ? '30px 50px 22px 50px' : '34px 52px 26px 52px');
  const p2BioPadding = isUltraDenseTable ? '6px 12px' : (isDenseTable ? '8px 14px' : '10px 16px');
  const p2BioFont = isUltraDenseTable ? '10.2px' : (isDenseTable ? '10.8px' : '11.5px');
  const p2TableFont = isUltraDenseTable ? '9.4px' : (isDenseTable ? '10.2px' : '11.8px');
  const p2CellPad = isUltraDenseTable ? '2.5px 6px' : (isDenseTable ? '3.8px 8px' : '6.5px 10px');
  const p2HeadPad = isUltraDenseTable ? '3.5px 6px' : (isDenseTable ? '4.5px 8px' : '7px 10px');
  const p2SigHeight = isUltraDenseTable ? '42px' : (isDenseTable ? '46px' : '54px');
  const p2EvalMargin = isUltraDenseTable ? '6px' : (isDenseTable ? '8px' : '12px');
  const p2EvalPad = isUltraDenseTable ? '5px 10px' : (isDenseTable ? '7px 12px' : '9px 14px');
  const refleksiAksi = truncateClean(data.refleksi_rencana_aksi, isUltraDenseTable ? 140 : 235);
  const evaluasiText = refleksiAksi
    || 'Peserta telah memenuhi kehadiran penuh, menuntaskan mikro-refleksi pembelajaran berkelanjutan, serta menyusun Rencana Tindak Lanjut (RTL) implementasi di satuan pendidikan.';

  const orgStampInfo = { namaKkg, gugus, kecamatan, kabupaten };
  const stampHtmlPage1 = safeKetuaStamp
    ? `<img src="${escapeHtml(safeKetuaStamp)}" alt="Stempel KKG" data-hide-on-error="1" style="width: 86px; height: 86px; object-fit: contain; mix-blend-mode: multiply; opacity: 0.85;">`
    : buildCurvedStampSvg(theme, orgStampInfo, data.tanggal, 88);
  const stampHtmlPage2 = safeKetuaStamp
    ? `<img src="${escapeHtml(safeKetuaStamp)}" alt="Stempel KKG" data-hide-on-error="1" style="width: 68px; height: 68px; object-fit: contain; mix-blend-mode: multiply; opacity: 0.85;">`
    : buildCurvedStampSvg(theme, orgStampInfo, data.tanggal, 70);

  return `
    <style>
      .certificate-page {
        width: ${CERT_PAGE_WIDTH}px;
        height: ${CERT_PAGE_HEIGHT}px;
        background: ${theme.paperBg};
        color: ${theme.textPrimary};
        position: relative;
        overflow: hidden;
        box-sizing: border-box;
        border-radius: 0;
        font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      }
      .certificate-page * {
        box-sizing: border-box;
      }
      .cert-serif-title {
        font-family: 'Cinzel', 'Playfair Display', Georgia, serif;
      }
      .cert-serif-name {
        font-family: 'Playfair Display', Georgia, serif;
      }
    </style>

    <!-- ================= HALAMAN 1: PIAGAM PENGHARGAAN ================= -->
    <div class="certificate-page cert-page-1" style="width: 1123px; height: 794px; background: ${theme.paperBg}; color: ${theme.textPrimary};">
      <!-- Double Hairline Formal Border (Sudut Siku Tajam) -->
      <div style="position: absolute; inset: 16px; border: 3px solid ${theme.primary}; pointer-events: none; z-index: 1;"></div>
      <div style="position: absolute; inset: 24px; border: 1.25px solid ${theme.accent}; pointer-events: none; z-index: 1;"></div>
      <div style="position: absolute; inset: 28px; border: 0.75px solid ${theme.accentLight}; pointer-events: none; z-index: 1;"></div>

      <!-- 4 Ornamen Sudut Guilloche SVG -->
      <div style="position: absolute; top: 20px; left: 20px; pointer-events: none; z-index: 2;">${buildGuillocheCornerSvg(theme, 0)}</div>
      <div style="position: absolute; top: 20px; right: 20px; pointer-events: none; z-index: 2;">${buildGuillocheCornerSvg(theme, 90)}</div>
      <div style="position: absolute; bottom: 20px; right: 20px; pointer-events: none; z-index: 2;">${buildGuillocheCornerSvg(theme, 180)}</div>
      <div style="position: absolute; bottom: 20px; left: 20px; pointer-events: none; z-index: 2;">${buildGuillocheCornerSvg(theme, 270)}</div>

      <!-- Watermark Samar Logo KKG di Tengah Kertas -->
      <div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 0;">
        <img src="${escapeHtml(kkgLogoUrl)}" alt="" data-hide-on-error="1" style="width: 340px; height: 340px; object-fit: contain; opacity: 0.04; filter: grayscale(100%);">
      </div>

      <!-- Konten Halaman 1 -->
      <div style="position: relative; z-index: 3; width: 100%; height: 100%; padding: 38px 56px 30px 56px; display: flex; flex-direction: column; justify-content: space-between; text-align: center;">

        <!-- KOP DUAL-LOGO RESMI -->
        <div>
          <div style="display: grid; grid-template-columns: 76px 1fr 76px; align-items: center; gap: 16px;">
            <div style="display: flex; align-items: center; justify-content: center;">
              ${pemdaLogoUrl ? `<img src="${escapeHtml(pemdaLogoUrl)}" alt="Logo Pemerintah Daerah" data-hide-on-error="1" style="width: 62px; height: 62px; object-fit: contain;">` : ''}
            </div>
            <div>
              <div style="font-size: 11px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: ${theme.textSecondary}; line-height: 1.3;">
                ${escapeHtml(pemdaHeading)}
              </div>
              <h2 style="font-size: 16px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: ${theme.primary}; margin: 2px 0 0; line-height: 1.25;">
                ${escapeHtml(namaKkg)}
              </h2>
              ${sekretariatLine ? `<div style="font-size: 10.5px; color: ${theme.textSecondary}; margin-top: 2px;">${escapeHtml(sekretariatLine)}</div>` : ''}
            </div>
            <div style="display: flex; align-items: center; justify-content: center;">
              <img src="${escapeHtml(kkgLogoUrl)}" alt="Logo KKG" data-fallback-src="/static/img/logo-kkg.png" style="width: 62px; height: 62px; object-fit: contain;">
            </div>
          </div>

          <!-- Garis Pemisah Emas Geometris -->
          <div style="display: flex; align-items: center; justify-content: center; gap: 10px; margin: 10px 0 6px;">
            <div style="flex: 1; height: 1.5px; background: linear-gradient(90deg, transparent, ${theme.accent});"></div>
            <svg viewBox="0 0 24 12" width="24" height="12" aria-hidden="true">
              <polygon points="12,1 22,6 12,11 2,6" fill="${theme.accent}"/>
              <polygon points="12,3.2 17.5,6 12,8.8 6.5,6" fill="${theme.primary}"/>
            </svg>
            <div style="flex: 1; height: 1.5px; background: linear-gradient(90deg, ${theme.accent}, transparent);"></div>
          </div>
        </div>

        <!-- JUDUL & PENERIMA -->
        <div>
          <h1 class="cert-serif-title" style="font-family: 'Cinzel', 'Playfair Display', Georgia, serif; font-size: 36px; font-weight: 800; letter-spacing: 0.22em; color: ${theme.primary}; text-transform: uppercase; margin: 0; line-height: 1.1;">
            SERTIFIKAT
          </h1>
          <div style="display: inline-block; margin-top: 6px; padding: 3px 16px; background: ${theme.badgeBg}; border: 1px solid ${theme.badgeBorder}; font-family: monospace; font-size: 12px; color: ${theme.primaryDark}; letter-spacing: 0.05em;">
            Nomor: <strong>${escapeHtml(data.nomor_sertifikat)}</strong>
          </div>

          <p class="cert-serif-name" style="font-family: 'Playfair Display', Georgia, serif; font-style: italic; font-size: 13px; color: ${theme.textSecondary}; margin: 12px 0 4px;">
            Diberikan dengan hormat kepada:
          </p>

          <div class="cert-serif-name" style="font-family: 'Playfair Display', Georgia, serif; font-size: 30px; font-weight: 700; color: ${theme.primaryDark}; line-height: 1.18; max-width: 840px; margin: 0 auto;">
            ${escapeHtml(data.nama_guru)}
          </div>
          <hr style="width: 390px; height: 2px; border: 0; background: linear-gradient(90deg, transparent, ${theme.accent}, transparent); margin: 7px auto 6px;">
          <div style="font-size: 12px; color: ${theme.textSecondary}; font-weight: 500;">
            NIP/NUPTK: <strong style="color: ${theme.textPrimary};">${escapeHtml(data.nip_guru || '-')}</strong>
            &nbsp;·&nbsp; Unit Kerja: <strong style="color: ${theme.textPrimary};">${escapeHtml(data.sekolah_guru || '-')}</strong>${data.mata_pelajaran ? ` &nbsp;·&nbsp; <strong style="color: ${theme.textPrimary};">${escapeHtml(data.mata_pelajaran)}</strong>` : ''}
          </div>
        </div>

        <!-- PERAN & KEGIATAN -->
        <div>
          <p style="font-size: 12.5px; color: ${theme.textSecondary}; margin: 0 auto 6px; max-width: 860px; line-height: 1.45;">
            Sebagai <strong style="color: ${theme.primary}; letter-spacing: 0.04em;">${escapeHtml(recipientRole)}</strong> dalam kegiatan <strong style="color: ${theme.textPrimary};">${escapeHtml(jenisKegiatan)}</strong> dengan topik:
          </p>
          <div style="padding: 8px 24px; background: ${theme.badgeBg}; border: 1px solid ${theme.badgeBorder}; border-left: 4px solid ${theme.accent}; border-right: 4px solid ${theme.accent}; max-width: 840px; margin: 0 auto 7px;">
            <div style="font-size: 15.5px; font-weight: 800; color: ${theme.textPrimary}; line-height: 1.32;">
              "${escapeHtml(data.nama_kegiatan)}"
            </div>
          </div>
          <p style="font-size: 11.8px; color: ${theme.textSecondary}; margin: 0;">
            Diselenggarakan pada tanggal <strong style="color: ${theme.textPrimary};">${escapeHtml(tanggalFormal)}</strong> bertempat di <strong style="color: ${theme.textPrimary};">${escapeHtml(tempat)}</strong> dengan total beban belajar setara <strong style="color: ${theme.primary};">${totalJp} Jam Pelajaran (JP)</strong>.
          </p>
        </div>

        <!-- BLOK TANDA TANGAN GANDA SESUAI TATA NASKAH DINAS -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 64px; align-items: end; padding: 0 36px; margin-top: 4px;">
          <!-- KIRI: Mengetahui / Mengesahkan — Pengawas Pembina -->
          <div style="display: flex; flex-direction: column; align-items: center;">
            <div style="font-size: 11.5px; color: ${theme.textSecondary}; line-height: 1.35;">
              Mengetahui / Mengesahkan,<br>
              <strong style="color: ${theme.textPrimary}; font-size: 12.2px;">${escapeHtml(pengawasInstansi)}</strong>
            </div>

            <div style="position: relative; height: 68px; width: 220px; display: flex; align-items: center; justify-content: center; margin: 4px 0;">
              ${safePengawasTtd
      ? `<img src="${escapeHtml(safePengawasTtd)}" data-hide-on-error="1" class="max-h-16 max-w-[160px] object-contain" style="max-height: 64px; max-width: 160px; object-fit: contain; mix-blend-mode: multiply;" alt="TTD Pengawas">`
      : buildTteFallbackBadge(theme, pengawasNama, data.ttd_pengawas_at, false)}
            </div>

            <div>
              <div style="font-size: 12.8px; font-weight: 800; color: ${theme.textPrimary}; border-bottom: 1.5px solid ${theme.textPrimary}; display: inline-block; padding-bottom: 2px; min-width: 196px;">
                ${escapeHtml(pengawasNama)}
              </div>
              <div style="font-size: 10.8px; color: ${theme.textSecondary}; margin-top: 2px; font-family: monospace;">
                NIP. ${escapeHtml(pengawasNip)}
              </div>
            </div>
          </div>

          <!-- KANAN: Titimangsa + Ketua KKG + Stempel -->
          <div style="display: flex; flex-direction: column; align-items: center;">
            <div style="font-size: 11.5px; color: ${theme.textSecondary}; line-height: 1.35;">
              ${kecamatan ? `${escapeHtml(kecamatan)}, ` : ''}${escapeHtml(tanggalFormal)}<br>
              <strong style="color: ${theme.textPrimary}; font-size: 12.2px;">Ketua ${escapeHtml(namaKkg)}</strong>
            </div>

            <div style="position: relative; height: 68px; width: 240px; display: flex; align-items: center; justify-content: center; margin: 4px 0;">
              <div style="position: absolute; left: -10px; top: 50%; transform: translateY(-50%) rotate(-10deg); pointer-events: none; z-index: 1;">
                ${stampHtmlPage1}
              </div>
              <div style="position: relative; z-index: 2;">
                ${safeKetuaTtd
      ? `<img src="${escapeHtml(safeKetuaTtd)}" data-hide-on-error="1" class="max-h-16 max-w-[160px] object-contain" style="max-height: 64px; max-width: 160px; object-fit: contain; mix-blend-mode: multiply;" alt="TTD Ketua KKG">`
      : buildTteFallbackBadge(theme, ketuaNama, data.ttd_ketua_at, false)}
              </div>
            </div>

            <div>
              <div style="font-size: 12.8px; font-weight: 800; color: ${theme.textPrimary}; border-bottom: 1.5px solid ${theme.textPrimary}; display: inline-block; padding-bottom: 2px; min-width: 196px;">
                ${escapeHtml(ketuaNama)}
              </div>
              <div style="font-size: 10.8px; color: ${theme.textSecondary}; margin-top: 2px; font-family: monospace;">
                NIP. ${escapeHtml(ketuaNip)}
              </div>
            </div>
          </div>
        </div>

        <!-- FOOTER VERIFIKASI & KRIPTOGRAFI -->
        <div style="border-top: 1px solid ${theme.accentLight}; padding-top: 8px; display: flex; align-items: center; justify-content: space-between; gap: 16px; text-align: left;">
          <div style="display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1;">
            ${qrUrl ? `<img src="${escapeHtml(qrUrl)}" alt="QR Verifikasi Sertifikat" style="width: 84px; height: 84px; background: #ffffff; border: 1px solid #cbd5e1; padding: 2px; flex-shrink: 0;">` : ''}
            <div style="font-size: 9.8px; color: ${theme.textSecondary}; line-height: 1.38; min-width: 0;">
              <div style="font-weight: 800; color: ${theme.textPrimary}; font-size: 10.5px;">Verifikasi Keaslian Dokumen Elektronik</div>
              <div>Pindai QR Code di samping atau kunjungi tautan resmi verifikasi publik:</div>
              <div class="break-all" style="font-family: monospace; color: ${theme.primary}; font-weight: 600; word-break: break-all; margin-top: 1px;">${escapeHtml(verifyTarget)}</div>
            </div>
          </div>

          <div style="text-align: right; flex-shrink: 0; padding: 6px 10px; background: ${theme.paperSubBg}; border: 1px solid ${theme.badgeBorder};">
            <div style="font-size: 8.8px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: ${cryptoVerified ? '#047857' : theme.primary};">
              ${cryptoVerified ? '✓ HMAC-SHA256 Verified' : 'Dokumen Terdaftar Resmi'}
            </div>
            <div style="font-size: 9px; color: ${theme.textSecondary}; margin-top: 2px;">
              Digital Fingerprint:
            </div>
            <div style="font-family: monospace; font-size: 10.5px; font-weight: 700; color: ${theme.textPrimary}; letter-spacing: 0.04em;">
              ${escapeHtml(fingerprint16 || '-')}
            </div>
            <div style="font-size: 8.5px; color: ${theme.textSecondary}; margin-top: 2px;">
              Halaman 1 dari 2
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ================= HALAMAN 2: LAMPIRAN STRUKTUR PROGRAM & JP ================= -->
    <div class="certificate-page cert-page-2" style="width: 1123px; height: 794px; background: ${theme.paperBg}; color: ${theme.textPrimary};">
      <!-- Bingkai Serasi Tema Halaman 1 -->
      <div style="position: absolute; inset: 16px; border: 2.5px solid ${theme.primary}; pointer-events: none; z-index: 1;"></div>
      <div style="position: absolute; inset: 23px; border: 1px solid ${theme.accent}; pointer-events: none; z-index: 1;"></div>

      <!-- Konten Halaman 2 -->
      <div style="position: relative; z-index: 3; width: 100%; height: 100%; padding: ${p2Padding}; display: flex; flex-direction: column; justify-content: space-between;">

        <!-- Kop Mini Lampiran -->
        <div style="min-height: 0; overflow: hidden;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: ${isUltraDenseTable ? '6px' : '10px'}; border-bottom: 2px solid ${theme.accent};">
            <div style="display: flex; align-items: center; gap: 12px;">
              <img src="${escapeHtml(kkgLogoUrl)}" alt="Logo KKG" data-fallback-src="/static/img/logo-kkg.png" style="width: ${isUltraDenseTable ? '34px' : '40px'}; height: ${isUltraDenseTable ? '34px' : '40px'}; object-fit: contain;">
              <div>
                <div class="cert-serif-title" style="font-family: 'Cinzel', 'Playfair Display', Georgia, serif; font-size: ${isUltraDenseTable ? '14px' : '16px'}; font-weight: 800; letter-spacing: 0.12em; color: ${theme.primary};">
                  LAMPIRAN SERTIFIKAT
                </div>
                <div style="font-size: ${isUltraDenseTable ? '9.5px' : '10.5px'}; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: ${theme.textSecondary};">
                  STRUKTUR PROGRAM, MATERI POKOK & ALOKASI WAKTU (JP)
                </div>
              </div>
            </div>
            <div style="text-align: right; padding: 5px 12px; background: ${theme.badgeBg}; border: 1px solid ${theme.badgeBorder};">
              <div style="font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; color: ${theme.textSecondary};">Nomor Registrasi</div>
              <div style="font-family: monospace; font-size: 11.5px; font-weight: 800; color: ${theme.primaryDark};">${escapeHtml(data.nomor_sertifikat)}</div>
            </div>
          </div>

          <!-- Biodata Peserta Lengkap -->
          <div style="margin-top: ${isUltraDenseTable ? '7px' : '10px'}; padding: ${p2BioPadding}; background: ${theme.paperSubBg}; border: 1px solid ${theme.badgeBorder}; display: grid; grid-template-columns: 1fr 1fr; gap: ${isUltraDenseTable ? '3px 18px' : '5px 24px'}; font-size: ${p2BioFont};">
            <div style="display: flex; gap: 8px;">
              <span style="color: ${theme.textSecondary}; width: 126px; flex-shrink: 0;">Nama Peserta</span>
              <span style="font-weight: 700; color: ${theme.textPrimary};">: ${escapeHtml(data.nama_guru)}</span>
            </div>
            <div style="display: flex; gap: 8px;">
              <span style="color: ${theme.textSecondary}; width: 126px; flex-shrink: 0;">NIP / NUPTK</span>
              <span style="font-weight: 700; font-family: monospace; color: ${theme.textPrimary};">: ${escapeHtml(data.nip_guru || '-')}</span>
            </div>
            <div style="display: flex; gap: 8px;">
              <span style="color: ${theme.textSecondary}; width: 126px; flex-shrink: 0;">Mata Pelajaran</span>
              <span style="font-weight: 700; color: ${theme.textPrimary};">: ${escapeHtml(data.mata_pelajaran || 'Guru Kelas / Mata Pelajaran')}</span>
            </div>
            <div style="display: flex; gap: 8px;">
              <span style="color: ${theme.textSecondary}; width: 126px; flex-shrink: 0;">Unit Kerja / Sekolah</span>
              <span style="font-weight: 700; color: ${theme.textPrimary};">: ${escapeHtml(data.sekolah_guru || '-')}</span>
            </div>
          </div>

          <!-- Tabel 4 Kolom Struktur Materi -->
          <div style="margin-top: ${isUltraDenseTable ? '7px' : '10px'};">
            <table style="width: 100%; border-collapse: collapse; font-size: ${p2TableFont};">
              <thead>
                <tr style="background: ${theme.tableHeadBg}; color: ${theme.tableHeadText};">
                  <th style="border: 1px solid #cbd5e1; padding: ${p2HeadPad}; text-align: center; width: 44px; font-weight: 800;">No</th>
                  <th style="border: 1px solid #cbd5e1; padding: ${p2HeadPad}; text-align: left; font-weight: 800;">Materi Pokok / Pokok Bahasan</th>
                  <th style="border: 1px solid #cbd5e1; padding: ${p2HeadPad}; text-align: left; width: 240px; font-weight: 800;">Narasumber / Fasilitator</th>
                  <th style="border: 1px solid #cbd5e1; padding: ${p2HeadPad}; text-align: center; width: 104px; font-weight: 800;">Alokasi (JP)</th>
                </tr>
              </thead>
              <tbody>
                ${materiList.map((m, idx) => {
        const itemJp = Math.max(1, Math.round(Number(m?.jp) || 1));
        const itemNarasumber = (m?.narasumber && String(m.narasumber).trim()) || defaultNarasumber;
        return `
                    <tr style="background: ${idx % 2 === 1 ? theme.paperSubBg : '#ffffff'};">
                      <td style="border: 1px solid #cbd5e1; padding: ${p2CellPad}; text-align: center; color: ${theme.textSecondary};">${idx + 1}</td>
                      <td style="border: 1px solid #cbd5e1; padding: ${p2CellPad}; font-weight: 500; color: ${theme.textPrimary};">${escapeHtml(m?.materi || '')}</td>
                      <td style="border: 1px solid #cbd5e1; padding: ${p2CellPad}; color: ${theme.textSecondary};">${escapeHtml(itemNarasumber)}</td>
                      <td style="border: 1px solid #cbd5e1; padding: ${p2CellPad}; text-align: center; font-weight: 700; color: ${theme.textPrimary};">${itemJp} JP</td>
                    </tr>
                  `;
      }).join('')}
                <tr style="background: ${theme.tableHeadBg}; font-weight: 800;">
                  <td colspan="3" style="border: 1px solid #cbd5e1; padding: ${p2HeadPad}; text-align: right; text-transform: uppercase; letter-spacing: 0.05em; color: ${theme.primaryDark};">
                    Total Alokasi Waktu
                  </td>
                  <td style="border: 1px solid #cbd5e1; padding: ${p2HeadPad}; text-align: center; color: ${theme.primary}; font-size: ${isUltraDenseTable ? '10.5px' : '12px'};">
                    ${totalJp} JP
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Kotak Ringkas Evaluasi & Rencana Aksi Nyata -->
          <div style="margin-top: ${p2EvalMargin}; padding: ${p2EvalPad}; background: ${theme.badgeBg}; border: 1px solid ${theme.badgeBorder}; border-left: 4px solid ${theme.primary};">
            <div style="font-size: ${isUltraDenseTable ? '9.5px' : '10.5px'}; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: ${theme.primary}; margin-bottom: 2px;">
              Evaluasi & Rencana Aksi Nyata
            </div>
            <div style="font-size: ${isUltraDenseTable ? '9.8px' : '10.8px'}; color: ${theme.textPrimary}; line-height: 1.35;">
              ${escapeHtml(evaluasiText)}
            </div>
          </div>
        </div>

        <!-- Blok Pengesahan Ganda Halaman 2 -->
        <div style="flex-shrink: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 56px; align-items: end; padding: 0 36px; text-align: center;">
          <div style="display: flex; flex-direction: column; align-items: center;">
            <div style="font-size: ${isUltraDenseTable ? '10px' : '11px'}; color: ${theme.textSecondary}; line-height: 1.25;">
              Mengetahui / Mengesahkan,<br>
              <strong style="color: ${theme.textPrimary};">${escapeHtml(pengawasInstansi)}</strong>
            </div>
            <div style="height: ${p2SigHeight}; width: 200px; display: flex; align-items: center; justify-content: center; margin: 2px 0;">
              ${safePengawasTtd
      ? `<img src="${escapeHtml(safePengawasTtd)}" data-hide-on-error="1" class="max-h-14 max-w-[145px] object-contain" style="max-height: ${p2SigHeight}; max-width: 145px; object-fit: contain; mix-blend-mode: multiply;" alt="TTD Pengawas">`
      : buildTteFallbackBadge(theme, pengawasNama, data.ttd_pengawas_at, true)}
            </div>
            <div style="font-size: ${isUltraDenseTable ? '11px' : '12px'}; font-weight: 800; color: ${theme.textPrimary}; border-bottom: 1.5px solid ${theme.textPrimary}; display: inline-block; padding-bottom: 1px; min-width: 184px;">
              ${escapeHtml(pengawasNama)}
            </div>
            <div style="font-size: ${isUltraDenseTable ? '9.5px' : '10.2px'}; color: ${theme.textSecondary}; margin-top: 2px; font-family: monospace;">
              NIP. ${escapeHtml(pengawasNip)}
            </div>
          </div>

          <div style="display: flex; flex-direction: column; align-items: center;">
            <div style="font-size: ${isUltraDenseTable ? '10px' : '11px'}; color: ${theme.textSecondary}; line-height: 1.25;">
              ${kecamatan ? `${escapeHtml(kecamatan)}, ` : ''}${escapeHtml(tanggalFormal)}<br>
              <strong style="color: ${theme.textPrimary};">Ketua ${escapeHtml(namaKkg)}</strong>
            </div>
            <div style="position: relative; height: ${p2SigHeight}; width: 210px; display: flex; align-items: center; justify-content: center; margin: 2px 0;">
              <div style="position: absolute; left: -4px; top: 50%; transform: translateY(-50%) rotate(-10deg); pointer-events: none; z-index: 1;">
                ${stampHtmlPage2}
              </div>
              <div style="position: relative; z-index: 2;">
                ${safeKetuaTtd
      ? `<img src="${escapeHtml(safeKetuaTtd)}" data-hide-on-error="1" class="max-h-14 max-w-[145px] object-contain" style="max-height: ${p2SigHeight}; max-width: 145px; object-fit: contain; mix-blend-mode: multiply;" alt="TTD Ketua KKG">`
      : buildTteFallbackBadge(theme, ketuaNama, data.ttd_ketua_at, true)}
              </div>
            </div>
            <div style="font-size: ${isUltraDenseTable ? '11px' : '12px'}; font-weight: 800; color: ${theme.textPrimary}; border-bottom: 1.5px solid ${theme.textPrimary}; display: inline-block; padding-bottom: 1px; min-width: 184px;">
              ${escapeHtml(ketuaNama)}
            </div>
            <div style="font-size: ${isUltraDenseTable ? '9.5px' : '10.2px'}; color: ${theme.textSecondary}; margin-top: 2px; font-family: monospace;">
              NIP. ${escapeHtml(ketuaNip)}
            </div>
          </div>
        </div>

        <!-- Footer Halaman 2 dengan Mini-QR -->
        <div style="flex-shrink: 0; border-top: 1px solid ${theme.accentLight}; padding-top: 6px; display: flex; align-items: center; justify-content: space-between; gap: 12px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            ${qrUrl ? `<img src="${escapeHtml(qrUrl)}" alt="Mini QR Verifikasi" style="width: 48px; height: 48px; background: #ffffff; border: 1px solid #cbd5e1; padding: 2px; flex-shrink: 0;">` : ''}
            <div style="font-size: 9.8px; color: ${theme.textSecondary}; line-height: 1.35;">
              <div style="font-weight: 700; color: ${theme.textPrimary};">Halaman 2 dari 2 — Dokumen terverifikasi secara elektronik</div>
              <div style="font-family: monospace; font-size: 9.2px;">${escapeHtml(data.nomor_sertifikat)} · ${escapeHtml(namaKkg)}</div>
            </div>
          </div>
          <div style="text-align: right; font-size: 9.2px; color: ${theme.textSecondary}; font-family: monospace;">
            ${cryptoVerified ? `<span style="color: #047857; font-weight: 700;">HMAC-SHA256 Verified</span> · ` : ''}FP: ${escapeHtml(fingerprint16 || '-')}
          </div>
        </div>
      </div>
    </div>
  `;
}
