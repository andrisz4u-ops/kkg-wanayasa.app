import { renderEducatorDashboard } from './educator-dashboard.js';
export { initEducatorDashboard } from './educator-dashboard.js';
import { state } from '../state.js';
import { navigate } from '../router.js';
import { escapeHtml } from '../utils.js';
import { organizationIdentity, renderOrganizationContact } from '../organization.js';

// Global toggle for switching between Educator Dashboard and Public Landing
window.togglePublicLanding = function () {
  state.showPublicLanding = !state.showPublicLanding;
  if (window.renderApp) {
    window.renderApp();
  } else {
    navigate('home');
  }
};

/**
 * Main Home Page Renderer
 * Switches between Educator Dashboard (when logged in) and Public Landing Page.
 */
export async function renderHome() {
  if (state.user && !state.showPublicLanding) {
    return await renderEducatorDashboard();
  }
  return await renderPublicHome();
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'GR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const ID_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function parseIndoDateParts(raw) {
  if (!raw) return { day: '--', month: 'KKG', full: '-' };
  const s = String(raw).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  let d;
  if (isoMatch) {
    d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  } else {
    d = new Date(s);
  }
  if (!d || Number.isNaN(d.getTime())) return { day: '--', month: 'KKG', full: s };
  const day = String(d.getDate()).padStart(2, '0');
  const month = ID_MONTHS_SHORT[d.getMonth()] || 'KKG';
  return { day, month, full: `${d.getDate()} ${month} ${d.getFullYear()}` };
}

function stripPlainExcerpt(raw, maxLen = 150) {
  const text = String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen).trimEnd() + '…';
}

function getEventTypeLabel(type) {
  switch (String(type || '').toLowerCase()) {
    case 'meeting': return 'Rapat KKG';
    case 'training': return 'Pelatihan';
    case 'deadline': return 'Batas Waktu';
    case 'holiday': return 'Libur';
    default: return 'Agenda Gugus';
  }
}

/**
 * =========================================================================
 * PUBLIC HOME / LANDING PAGE (PAKET 1 REDESIGN)
 * =========================================================================
 */
async function renderPublicHome() {
  const organization = organizationIdentity(state.settings);
  const appName = escapeHtml(organization.appName);
  const orgName = escapeHtml(organization.name);
  const contact = renderOrganizationContact(organization);

  if (typeof document !== 'undefined') {
    document.body.classList.add('rk-landing');
  }

  setTimeout(() => {
    initPublicLandingRedesign();
  }, 50);

  return `
    <div class="rk-landing" id="landing-root">
      <!-- ================= HEADER ================= -->
<header class="site-head" id="top">
  <div class="wrap head-in">
    <a class="brand" href="#beranda" aria-label="${appName} — beranda">
      <span class="mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4.5h16a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H9.6L4 20.5Z"/><path d="M9.5 9.5l2 2 3.8-3.8"/></svg>
      </span>
      <span class="word">${appName}<small>${orgName}</small></span>
    </a>
    <nav class="nav" aria-label="Navigasi utama">
      <a href="#fitur">Modul AI</a>
      <a href="#ekosistem">Ekosistem</a>
      <a href="#verifikasi-cepat">Cek Sertifikat</a>
      <a href="#gugus">Gugus</a>
      <a href="#faq">FAQ</a>
    </nav>
    <div class="head-cta">
      ${state.user ? `
        <button onclick="window.togglePublicLanding()" class="btn btn-primary btn-sm" style="cursor:pointer;">
          <i class="fas fa-arrow-left" style="margin-right:4px;"></i> Workspace Saya
        </button>
      ` : `
        <button onclick="navigate('login')" class="btn btn-primary btn-sm" style="cursor:pointer;">Masuk Portal</button>
      `}
      <button class="menu-btn" id="menuBtn" aria-expanded="false" aria-controls="mobileNav" aria-label="Buka menu">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg>
      </button>
    </div>
  </div>
</header>
<nav class="mobile-nav" id="mobileNav" aria-label="Navigasi seluler">
  <a href="#fitur">Modul AI</a>
  <a href="#ekosistem">Ekosistem Sekolah &amp; KKG</a>
  <a href="#verifikasi-cepat">Cek Sertifikat</a>
  <a href="#gugus">Aktivitas &amp; Direktori Gugus</a>
  <a href="#tentang">Tentang</a>
  <a href="#faq">FAQ</a>
  ${state.user ? `
    <button onclick="window.togglePublicLanding()" class="btn btn-primary" style="width:100%; margin-top:0.8rem; cursor:pointer;">Kembali ke Workspace</button>
  ` : `
    <button onclick="navigate('login')" class="btn btn-primary" style="width:100%; margin-top:0.8rem; cursor:pointer;">Masuk atau Daftar</button>
  `}
</nav>

<main>
<!-- ================= HERO ================= -->
<section class="hero" id="beranda">
  <div class="wrap">
    <div class="hero-grid">
      <div class="hero-copy">
        <span class="pill rv"><span class="dot"></span> Gratis untuk Guru SD · BSKAP 046/2025 &amp; Deep Learning</span>
        <h1 class="rv rv-d1">Satu ruang untuk<br /><span class="hl">mengajar<svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M3 9c40-5 90-6.5 194-4" stroke="#e9a51b" stroke-width="5" stroke-linecap="round"/></svg></span> &amp; berkarya.</h1>
        <p class="lede rv rv-d2">Dari analisis CP, RPP Deep Learning, asesmen bergambar SVG, slide 16:9, hingga program sekolah, kaldik Excel, dan sertifikat digital KKG dalam satu portal.</p>
        <div class="hero-cta rv rv-d3">
          ${state.user ? `
            <button class="btn btn-primary" onclick="window.togglePublicLanding()" style="cursor:pointer;">Buka Workspace Saya
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </button>
          ` : `
            <button class="btn btn-primary" onclick="navigate('login')" style="cursor:pointer;">Masuk Portal
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </button>
          `}
          <a class="btn btn-ghost" href="#verifikasi-cepat">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>
            Cek Sertifikat</a>
        </div>
        <div class="hero-trust rv rv-d3">
          <div class="avatars" id="heroAvatars" aria-hidden="true">
            <span>GR</span>
            <span>SD</span>
            <span>KK</span>
          </div>
          <div>
            <span class="tt" id="heroLiveTitle">Ruang kerja resmi guru SD di <b>${orgName}</b></span>
            <span class="ts" id="heroLiveSub">Perangkat ajar AI, administrasi sekolah, dan sertifikat digital dalam satu portal.</span>
            <div class="hero-trust-pills">
              <span class="hero-trust-pill">200 Visual SVG SD</span>
              <span class="hero-trust-pill">9 Template Program</span>
              <span class="hero-trust-pill">100% Gratis Anggota</span>
            </div>
          </div>
        </div>
      </div>

      <div class="magic rv" id="magicDemo" data-phase="prompt" data-demo="demo-rpp">
        <div class="magic-glow" aria-hidden="true"></div>
        <div class="magic-dots" aria-hidden="true"></div>

        <div class="hero-demo-bar">
          <div class="hero-demo-tabs" role="tablist" aria-label="Pratinjau cepat fitur portal">
            <button type="button" class="hero-demo-tab is-active" data-demo-tab="demo-rpp" role="tab" aria-selected="true" aria-controls="demo-rpp">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
              RPP Deep Learning
            </button>
            <button type="button" class="hero-demo-tab" data-demo-tab="demo-asesmen" role="tab" aria-selected="false" aria-controls="demo-asesmen">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v9h9"/></svg>
              Asesmen + SVG
            </button>
            <button type="button" class="hero-demo-tab" data-demo-tab="demo-kaldik" role="tab" aria-selected="false" aria-controls="demo-kaldik">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
              Kaldik Excel
            </button>
          </div>
        </div>

        <!-- Pane 1: RPP Deep Learning -->
        <div class="m-stage m-pane" id="demo-rpp" role="tabpanel">
          <div class="m-card m-prompt">
            <div class="m-head"><span class="m-who"><span class="dot">GR</span>Anda · Guru Kelas 5</span><span class="m-tag">Modul: Buat RPP</span></div>
            <p class="m-text"><span id="mType">Buatkan RPP Deep Learning IPAS kelas 5 tentang ekosistem.</span><span class="m-caret"></span></p>
            <div class="m-foot"><span class="m-hint">Selaras BSKAP 046 &amp; 058/2025.</span><span class="m-send">Susun<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></div>
          </div>
          <div class="m-card m-result">
            <div class="m-head"><span class="m-who ai"><span class="dot">✶</span>RPP Deep Learning · IPAS 5</span><span class="m-tag hot">Siap Ditinjau</span></div>
            <ul class="m-sections">
              <li style="--i:0"><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>Identitas &amp; 8 Dimensi Profil Lulusan (BSKAP 058/2025)</li>
              <li style="--i:1"><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>Alur Memahami · Mengaplikasi · Merefleksi</li>
              <li style="--i:2"><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>Strategi diferensiasi &amp; LKM siap cetak</li>
              <li style="--i:3"><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>Asesmen formatif–sumatif &amp; rubrik KKTP</li>
            </ul>
            <div class="m-foot"><span class="m-hint">Kop sekolah otomatis · siap sunting</span><span class="m-send ghost">Ekspor .docx</span></div>
          </div>
        </div>

        <!-- Pane 2: Asesmen + Visual SVG SD -->
        <div class="m-stage m-pane" id="demo-asesmen" role="tabpanel" hidden>
          <div class="m-card">
            <div class="m-head"><span class="m-who ai"><span class="dot">✶</span>Asesmen · Matematika 5</span><span class="m-tag hot">200 Visual SVG</span></div>
            <div class="m-svg-row">
              <div class="m-svg-box" aria-hidden="true">
                <svg viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="44" fill="var(--surface-2)" stroke="var(--ink)" stroke-width="3"/>
                  <path d="M50 50 L50 6 A44 44 0 1 1 6 50 Z" fill="var(--brand)" opacity="0.88"/>
                  <line x1="50" y1="6" x2="50" y2="94" stroke="var(--ink)" stroke-width="2.5"/>
                  <line x1="6" y1="50" x2="94" y2="50" stroke="var(--ink)" stroke-width="2.5"/>
                  <circle cx="50" cy="50" r="3.5" fill="var(--ink)"/>
                </svg>
              </div>
              <div class="m-svg-copy">
                <b>1. Perhatikan bagian yang diarsir!</b>
                Nilai pecahan pada gambar di samping yang senilai adalah &hellip;
                <div class="m-svg-meta">
                  <span class="m-mini-chip">Kunci: D (6/8)</span>
                  <span class="m-mini-chip hot">Distribusi A–D Seimbang</span>
                </div>
              </div>
            </div>
            <ul class="m-sections" style="margin-bottom:.85rem;">
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>Kisi-kisi, naskah soal, kunci vertikal &amp; pedoman skor KKTP</li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>Mode Fotokopi B&amp;W siap cetak tanpa boros tinta</li>
            </ul>
            <div class="m-foot"><span class="m-hint">Opsi A–C (Kls 1–3) · A–D (Kls 4–6)</span><span class="m-send ghost">Unduh .docx</span></div>
          </div>
        </div>

        <!-- Pane 3: Program Sekolah & Kaldik Excel 3-Sheet -->
        <div class="m-stage m-pane" id="demo-kaldik" role="tabpanel" hidden>
          <div class="m-card">
            <div class="m-head"><span class="m-who ai"><span class="dot">✶</span>Program &amp; Kaldik SD</span><span class="m-tag hot">Excel 3-Sheet</span></div>
            <div class="kaldik-tabs" aria-hidden="true">
              <span class="kaldik-tab active">1. Kalender Visual</span>
              <span class="kaldik-tab">2. Hari Efektif</span>
              <span class="kaldik-tab">3. Agenda &amp; Libur</span>
            </div>
            <table class="kaldik-mini" aria-label="Ringkasan kalender pendidikan">
              <thead>
                <tr><th>Semester</th><th>Hari Efektif</th><th>Agenda Kunci</th></tr>
              </thead>
              <tbody>
                <tr><td>Ganjil</td><td>108 Hari</td><td><span class="kaldik-badge">MPLS · ANBK · SAS</span></td></tr>
                <tr><td>Genap</td><td>104 Hari</td><td><span class="kaldik-badge warn">US SD · SAT · Rapor</span></td></tr>
                <tr><td>Pembiasaan</td><td>Setiap Pekan</td><td><span class="kaldik-badge">Literasi Pagi 20–30m</span></td></tr>
              </tbody>
            </table>
            <div class="m-foot"><span class="m-hint">9 template program + RAB otomatis</span><span class="m-send ghost">Ekspor .xlsx &amp; .docx</span></div>
          </div>
        </div>
      </div>
    </div>

    <div class="stats">
      <div class="stat-item rv"><div class="n">5 <em>Modul AI</em></div><div class="l">Analisis CP, RPP, Asesmen SVG, Slide &amp; Game</div></div>
      <div class="stat-item rv rv-d1"><div class="n">9 <em>Program</em></div><div class="l">GLS, Kaldik Excel 3-Sheet, Ujian, Ekskul &amp; RAB</div></div>
      <div class="stat-item rv rv-d2"><div class="n">200 <em>Visual SVG</em></div><div class="l">Ilustrasi pecahan, bangun datar, jam &amp; diagram SD</div></div>
      <div class="stat-item rv rv-d3"><div class="n"><span id="statClusterCount">100%</span> <em id="statClusterUnit">Gratis</em></div><div class="l" id="statClusterLabel">Akses penuh untuk guru &amp; pengurus ${orgName}</div></div>
    </div>
  </div>
</section>

<!-- ================= VERIFIKASI SERTIFIKAT CEPAT ================= -->
<section class="verify-band" id="verifikasi-cepat" aria-labelledby="verifyHeading">
  <div class="wrap">
    <div class="verify-shell rv">
      <div class="verify-grid">
        <div class="verify-copy">
          <span class="pill"><span class="dot"></span> Layanan Publik · Tanpa Login</span>
          <h2 id="verifyHeading">Cek Keaslian Sertifikat KKG secara Instan.</h2>
          <p>Untuk Pengawas, Kepala Sekolah, Asesor PMM, dan Guru: masukkan nomor sertifikat atau token QR untuk memvalidasi tanda tangan digital Ketua KKG &amp; Pengawas Pembina.</p>
        </div>
        <div>
          <form class="verify-form" id="landingVerifyForm" novalidate>
            <input type="text" class="verify-input" id="landingVerifyInput" placeholder="Masukkan nomor sertifikat atau token QR (mis. 421.2/001/KKG/${new Date().getFullYear()})" autocomplete="off" aria-label="Nomor sertifikat atau token QR" />
            <button type="submit" class="btn btn-primary" id="landingVerifyBtn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              Verifikasi
            </button>
          </form>
          <div class="verify-hint-row">
            <span>Dilindungi segel kriptografi <b>HMAC-SHA256</b> &amp; nomor register resmi.</span>
            <a href="/verifikasi" onclick="window.navigate && window.navigate('verifikasi'); return false;">Buka halaman verifikasi penuh →</a>
          </div>
          <div class="verify-result" id="landingVerifyResult" hidden aria-live="polite"></div>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ================= FITUR AI (5 MODUL) ================= -->
<section class="section" id="fitur">
  <div class="wrap">
    <div class="section-head rv">
      <span class="pill">✶ Asisten AI · 5 Modul Terhubung</span>
      <h2>Dari regulasi BSKAP 046/2025 sampai kelas yang hidup — satu alur AI.</h2>
      <p class="lede">Setiap modul dapat dipakai mandiri maupun berurutan: Analisis CP menjadi fondasi RPP Deep Learning, RPP berlanjut ke Asesmen bervisual SVG dan Slide 16:9, lalu diakhiri Game Edukasi SD.</p>
    </div>

    <!-- Tab Buttons -->
    <div class="mod-strip rv" role="tablist" aria-label="Pilihan Modul AI">
      <button type="button" class="mod-chip is-active" data-mod-tab="mod-cp" role="tab" id="tab-mod-cp" aria-selected="true" aria-controls="mod-cp">
        <span class="mi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9Z"/><path d="M13 3v6h6"/><circle cx="11" cy="13" r="2.6"/><path d="M13 15l2.5 2.5"/></svg></span>
        <span><small>Modul 1</small>Analisis CP</span>
      </button>
      <button type="button" class="mod-chip" data-mod-tab="mod-rpp" role="tab" id="tab-mod-rpp" aria-selected="false" aria-controls="mod-rpp">
        <span class="mi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span>
        <span><small>Modul 2</small>RPP Deep Learning</span>
      </button>
      <button type="button" class="mod-chip" data-mod-tab="mod-asesmen" role="tab" id="tab-mod-asesmen" aria-selected="false" aria-controls="mod-asesmen">
        <span class="mi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 5H21M9.5 12H21M9.5 19H21"/><path d="M4 4.5l1 1 2-2"/><path d="M4 11.5l1 1 2-2"/><path d="M4 18.5l1 1 2-2"/></svg></span>
        <span><small>Modul 3</small>Asesmen + SVG</span>
      </button>
      <button type="button" class="mod-chip" data-mod-tab="mod-slide" role="tab" id="tab-mod-slide" aria-selected="false" aria-controls="mod-slide">
        <span class="mi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v3M8 21l4-2 4 2"/><path d="M7.5 11.5l2.6-2.6 2 2 3.2-3.6"/></svg></span>
        <span><small>Modul 4</small>Slide 16:9</span>
      </button>
      <button type="button" class="mod-chip" data-mod-tab="mod-game" role="tab" id="tab-mod-game" aria-selected="false" aria-controls="mod-game">
        <span class="mi"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7.5" width="19" height="10.5" rx="5"/><path d="M8 11v4M6 13h4"/><circle cx="16" cy="12" r="1"/><circle cx="18" cy="14.5" r="1"/></svg></span>
        <span><small>Modul 5</small>Game &amp; TTS AI</span>
      </button>
    </div>

    <!-- Tab Panels Container -->
    <div class="mod-tab-panels rv">
      <!-- Modul 1: Analisis CP -->
      <div class="mod-panel is-active" id="mod-cp" role="tabpanel" aria-labelledby="tab-mod-cp">
        <div class="feature">
          <div class="f-copy">
            <span class="f-tag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9Z"/><path d="M13 3v6h6"/><circle cx="11" cy="13" r="2.6"/><path d="M13 15l2.5 2.5"/></svg> Analisis CP <span class="ai-chip">BSKAP 046/2025</span></span>
            <h2>Database CP resmi &amp; PDF buku teks — dibedah otomatis.</h2>
            <p class="lede" style="margin-bottom:0">Pilih mata pelajaran SD dari database BSKAP 046/2025 atau unggah PDF buku teks. AI memetakan elemen, TP, ATP, hingga 6 dokumen administrasi pembelajaran siap unduh.</p>
            <ul class="checks">
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Database CP Fase A, B, C selaras BSKAP 046/H/KR/2025</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Ekspor 6 dokumen DOCX: Analisis CP, ATP, Prota, Promes, KKTP &amp; RPE</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Terhubung langsung ke Modul RPP dan Buat Asesmen</span></li>
            </ul>
          </div>
          <div class="f-visual">
            <div class="mock" role="img" aria-label="Hasil analisis CP BSKAP 046/2025 oleh AI menjadi TP dan 6 dokumen DOCX">
              <div class="mock-head"><span class="mt">✶ Analisis CP · BSKAP 046/2025</span><span class="ma">IPAS · Fase C</span></div>
              <div class="analyze">
                <div class="an-doc">
                  <div class="an-doct">CP Resmi &amp; Buku Teks PDF</div>
                  <div class="ln" style="width:92%"></div>
                  <div class="ln" style="width:100%"></div>
                  <div class="ln" style="width:85%"></div>
                  <div class="ln" style="width:96%"></div>
                  <div class="ln" style="width:58%"></div>
                  <span class="an-file">BSKAP 046/2025 · PDF</span>
                </div>
                <div class="an-arrow" aria-hidden="true"><span class="ar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></div>
                <div class="an-out">
                  <div class="an-row"><span class="an-ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><div><b>TP 1 · Pemahaman</b><span>Mengidentifikasi bagian tumbuhan yang berperan dalam fotosintesis.</span></div></div>
                  <div class="an-row"><span class="an-ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><div><b>TP 2 · Penalaran</b><span>Menganalisis hubungan cahaya, air, dan hasil fotosintesis.</span></div></div>
                  <div class="an-row"><span class="an-ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><div><b>6 Ekspor DOCX</b><span>ATP, Prota, Promes, KKTP &amp; RPE terisi otomatis.</span></div></div>
                  <div class="an-foot"><span class="chip">Prota &amp; Promes</span><span class="chip">KKTP &amp; RPE</span><span class="chip hot">✶ Siap Cetak</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="mod-workflow-bar">
          <div class="mod-wf-info">
            <span class="mod-wf-step">Langkah 1 dari 5 · Fondasi Kurikulum</span>
            <span class="mod-wf-title">Alur: Analisis CP → RPP Deep Learning</span>
          </div>
          <button type="button" class="btn btn-sm btn-primary mod-next-btn" data-next-tab="mod-rpp">
            Lanjut ke Modul 2: RPP Deep Learning
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
      </div>

      <!-- Modul 2: Buat RPP Deep Learning -->
      <div class="mod-panel" id="mod-rpp" role="tabpanel" aria-labelledby="tab-mod-rpp" hidden>
        <div class="feature">
          <div class="f-copy">
            <span class="f-tag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg> Buat RPP <span class="ai-chip">Deep Learning · UbD</span></span>
            <h2>Modul Ajar Pembelajaran Mendalam &amp; 8 Dimensi Profil Lulusan.</h2>
            <p class="lede" style="margin-bottom:0">Susun draf RPP berbasis Deep Learning (Berkesadaran, Bermakna, Menggembirakan) dan Understanding by Design, lengkap dengan pengalaman belajar Memahami–Mengaplikasi–Merefleksi serta LKM.</p>
            <ul class="checks">
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Integrasi 8 Dimensi Profil Lulusan sesuai BSKAP 058/2025</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Diferensiasi konten, proses &amp; produk sesuai kebutuhan kelas SD</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Ekspor Word (.docx) berkop sekolah &amp; tanda tangan siap supervisi</span></li>
            </ul>
          </div>
          <div class="f-visual">
            <div class="mock" role="img" aria-label="Ilustrasi contoh draf RPP Deep Learning dan 8 Dimensi Profil Lulusan">
              <div class="mock-head"><span class="mt">✶ RPP Deep Learning</span><span class="ai-badge">8 Dimensi · UbD</span></div>
              <div class="rppdoc">
                <div class="rd-head"><b>Modul Ajar — Fotosintesis (IPAS Kelas 4)</b><span>Berkesadaran · Bermakna · Menggembirakan · 2 × 35 menit</span></div>
                <div class="rd-sec"><b>1. Memahami (15 menit) · Penalaran Kritis</b><div class="ln" style="width:100%"></div><div class="ln" style="width:82%"></div></div>
                <div class="rd-sec"><b>2. Mengaplikasi (40 menit) · Kolaborasi &amp; LKM</b><div class="ln" style="width:96%"></div><div class="ln" style="width:100%"></div><div class="ln" style="width:74%"></div></div>
                <div class="rd-sec"><b>3. Merefleksi (15 menit) · Rubrik KKTP</b><div class="ln" style="width:88%"></div><div class="ln" style="width:64%"></div></div>
                <div class="rd-act"><span class="rd-btn">Unduh Word (.docx)</span><span class="rd-btn ghost">Sunting Draf</span></div>
              </div>
            </div>
          </div>
        </div>
        <div class="mod-workflow-bar">
          <div class="mod-wf-info">
            <span class="mod-wf-step">Langkah 2 dari 5 · Rencana Pembelajaran</span>
            <span class="mod-wf-title">Alur: RPP Deep Learning → Buat Asesmen + SVG</span>
          </div>
          <button type="button" class="btn btn-sm btn-primary mod-next-btn" data-next-tab="mod-asesmen">
            Lanjut ke Modul 3: Asesmen + SVG
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
      </div>

      <!-- Modul 3: Buat Asesmen + 200 Visual SVG SD -->
      <div class="mod-panel" id="mod-asesmen" role="tabpanel" aria-labelledby="tab-mod-asesmen" hidden>
        <div class="feature">
          <div class="f-copy">
            <span class="f-tag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 5H21M9.5 12H21M9.5 19H21"/><path d="M4 4.5l1 1 2-2"/><path d="M4 11.5l1 1 2-2"/><path d="M4 18.5l1 1 2-2"/></svg> Buat Asesmen <span class="ai-chip">200 Visual SVG SD</span></span>
            <h2>Naskah soal bergambar SVG tajam, kunci seimbang &amp; pedoman KKTP.</h2>
            <p class="lede" style="margin-bottom:0">Lengkapi asesmen Matematika &amp; IPAS SD dengan 200 generator ilustrasi SVG (pecahan, jam, bangun datar, diagram) yang tidak pecah saat dicetak, lengkap dengan kisi-kisi dan pedoman penskoran.</p>
            <ul class="checks">
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Opsi PG otomatis A–C (Kelas 1–3) &amp; distribusi A–D seimbang (Kelas 4–6)</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Kunci jawaban vertikal per 5 nomor + rumus skor &amp; predikat KKTP</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Mode Fotokopi B&amp;W dan ekspor Word (.docx) paket lengkap siap cetak</span></li>
            </ul>
          </div>
          <div class="f-visual">
            <div class="mock" role="img" aria-label="Paket asesmen SD dengan ilustrasi SVG pecahan dan kunci jawaban">
              <div class="mock-head"><span class="mt">✶ Buat Asesmen · Visual Engine</span><span class="ma">PG · Isian · Uraian</span></div>
              <div class="qz">
                <div class="m-svg-row">
                  <div class="m-svg-box" aria-hidden="true">
                    <svg viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="44" fill="var(--surface-2)" stroke="var(--ink)" stroke-width="3"/>
                      <path d="M50 50 L50 6 A44 44 0 1 1 6 50 Z" fill="var(--brand)" opacity="0.88"/>
                      <line x1="50" y1="6" x2="50" y2="94" stroke="var(--ink)" stroke-width="2.5"/>
                      <line x1="6" y1="50" x2="94" y2="50" stroke="var(--ink)" stroke-width="2.5"/>
                      <circle cx="50" cy="50" r="3.5" fill="var(--ink)"/>
                    </svg>
                  </div>
                  <div class="m-svg-copy">
                    <b>1. Perhatikan daerah yang diarsir!</b>
                    Manakah perbandingan pecahan yang tepat terhadap 5/8?
                  </div>
                </div>
                <div class="qz-opts">
                  <span>A · 3/4 &lt; 5/8</span>
                  <span class="ok">D · 3/4 &gt; 5/8<span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span></span>
                </div>
                <div class="qz-meta"><span class="chip">C3 · Aplikasi</span><span class="chip">SVG Vektor Tajam</span><span class="chip hot">Kunci: D</span></div>
                <div class="qz-more">+ Kisi-kisi, kunci vertikal 5-baris &amp; pedoman penskoran Kurikulum Merdeka</div>
              </div>
            </div>
          </div>
        </div>
        <div class="mod-workflow-bar">
          <div class="mod-wf-info">
            <span class="mod-wf-step">Langkah 3 dari 5 · Evaluasi Pembelajaran</span>
            <span class="mod-wf-title">Alur: Asesmen + SVG → Slide Presentasi 16:9</span>
          </div>
          <button type="button" class="btn btn-sm btn-primary mod-next-btn" data-next-tab="mod-slide">
            Lanjut ke Modul 4: Slide 16:9
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
      </div>

      <!-- Modul 4: Slide Presentasi -->
      <div class="mod-panel" id="mod-slide" role="tabpanel" aria-labelledby="tab-mod-slide" hidden>
        <div class="feature">
          <div class="f-copy">
            <span class="f-tag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v3M8 21l4-2 4 2"/><path d="M7.5 11.5l2.6-2.6 2 2 3.2-3.6"/></svg> Slide Presentasi <span class="ai-chip">Studio 16:9 · PPTX</span></span>
            <h2>Alur RPP berubah jadi slide kelas 16:9 siap tampil.</h2>
            <p class="lede" style="margin-bottom:0">AI merangkum RPP menjadi deretan slide mengajar dengan tipografi besar ramah proyektor: apersepsi, konsep inti, diskusi kelompok, hingga kuis penutup. Ekspor ke PowerPoint (.pptx) sekali klik.</p>
            <ul class="checks">
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Rasio layar lebar 16:9 dengan kontras tinggi untuk proyektor kelas</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Mode tayangan penuh langsung dari browser atau unduh .pptx</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Selaras dengan urutan kegiatan dan tujuan pembelajaran RPP</span></li>
            </ul>
          </div>
          <div class="f-visual">
            <div class="mock" role="img" aria-label="Studio slide presentasi kelas 16:9 siap ekspor PPTX">
              <div class="mock-head"><span class="mt">✶ Studio Slide Kelas 16:9</span><span class="ma">Ekspor .pptx</span></div>
              <div class="sld">
                <div class="sld-main"><b>Fotosintesis</b><span>Bagaimana tumbuhan membuat makanannya</span><span class="sld-no">1 / 8</span></div>
                <div class="sld-thumbs">
                  <span class="sld-t cur"><i></i>Apersepsi</span>
                  <span class="sld-t"><i></i>Konsep 1</span>
                  <span class="sld-t"><i></i>Konsep 2</span>
                  <span class="sld-t"><i></i>Diskusi</span>
                  <span class="sld-t"><i></i>Refleksi</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="mod-workflow-bar">
          <div class="mod-wf-info">
            <span class="mod-wf-step">Langkah 4 dari 5 · Media Mengajar</span>
            <span class="mod-wf-title">Alur: Slide 16:9 → 7 Game Edukasi &amp; TTS AI</span>
          </div>
          <button type="button" class="btn btn-sm btn-primary mod-next-btn" data-next-tab="mod-game">
            Lanjut ke Modul 5: Game &amp; TTS AI
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        </div>
      </div>

      <!-- Modul 5: 7 Game Edukasi SD & TTS Studio AI -->
      <div class="mod-panel" id="mod-game" role="tabpanel" aria-labelledby="tab-mod-game" hidden>
        <div class="feature">
          <div class="f-copy">
            <span class="f-tag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="7.5" width="19" height="10.5" rx="5"/><path d="M8 11v4M6 13h4"/><circle cx="16" cy="12" r="1"/><circle cx="18" cy="14.5" r="1"/></svg> Game Edukasi &amp; TTS <span class="ai-chip">7 Game + TTS AI</span></span>
            <h2>7 Game Edukasi SD &amp; Teka-Teki Silang AI siap main di kelas.</h2>
            <p class="lede" style="margin-bottom:0">Hidupkan suasana belajar tanpa instal aplikasi tambahan. Mainkan 7 game interaktif langsung di layar proyektor kelas atau buat lembar Teka-Teki Silang (TTS) AI lengkap dengan kunci jawaban siap cetak DOCX.</p>
            <ul class="checks">
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>7 Game SD interaktif: Kuis Cepat, Cocok Kata, Labirin Matematika &amp; lainnya</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>TTS Studio AI otomatis menyusun grid, petunjuk mendatar/menurun &amp; kunci</span></li>
              <li><span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span><span>Ekspor lembar kerja TTS ke Word (.docx) untuk penugasan cetak murid</span></li>
            </ul>
          </div>
          <div class="f-visual">
            <div class="mock" role="img" aria-label="Ilustrasi 7 Game Edukasi SD dan TTS Studio AI">
              <div class="mock-head"><span class="mt">✶ Arena Game SD &amp; TTS Studio</span><span class="ma">Siap Tayang</span></div>
              <div class="gm">
                <div class="gm-modes">
                  <div class="gm-mode is-hi"><b>TTS Studio AI</b><span>Grid otomatis + ekspor .docx</span></div>
                  <div class="gm-mode"><b>Kuis Cerdas Cermat</b><span>Mode papan skor kelas SD</span></div>
                  <div class="gm-mode"><b>Tebak &amp; Pasangkan</b><span>Kosakata, IPAS &amp; PPKn</span></div>
                  <div class="gm-mode"><b>Tantangan Berhitung</b><span>Operasi hitung &amp; pecahan</span></div>
                </div>
                <div class="gm-q">Petunjuk 1 Mendatar: Proses tumbuhan membuat makanan dengan cahaya &hellip;</div>
                <div class="gm-opts">
                  <span class="ok">FOTOSINTESIS<span class="ck"><svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span></span>
                  <span>RESPIRASI</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div class="mod-workflow-bar">
          <div class="mod-wf-info">
            <span class="mod-wf-step">Langkah 5 dari 5 · Kelas Hidup &amp; Interaktif</span>
            <span class="mod-wf-title">Alur Lengkap Selesai: Semua Modul Siap Digunakan Gratis</span>
          </div>
          ${state.user ? `
            <button type="button" onclick="window.togglePublicLanding()" class="btn btn-sm btn-accent mod-next-btn" style="cursor:pointer;">
              Buka Workspace Saya
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </button>
          ` : `
            <button type="button" onclick="navigate('login')" class="btn btn-sm btn-accent mod-next-btn" style="cursor:pointer;">
              Masuk &amp; Gunakan 5 Modul
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </button>
          `}
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ================= EKOSISTEM SEKOLAH & KKG (BENTO GRID) ================= -->
<section class="section" id="ekosistem" style="padding-top:0">
  <div class="wrap">
    <div class="section-head rv">
      <span class="pill"><span class="dot"></span> Ekosistem Sekolah &amp; KKG</span>
      <h2>Lebih dari generator RPP — tata kelola sekolah &amp; KKG dalam satu atap.</h2>
      <p class="lede">Selain 5 modul perangkat ajar AI, portal ini menyatukan penyusunan program sekolah, sertifikasi kegiatan gugus, persuratan dinas, dan bank berbagi perangkat antar guru SD.</p>
    </div>

    <div class="bento-grid rv">
      <!-- Card 1 (Wide): Program Sekolah & Kaldik Excel -->
      <article class="bento-card bento-wide">
        <div class="bento-top">
          <span class="bento-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/></svg>
          </span>
          <span class="bento-tag hot">9 Template + Excel 3-Sheet</span>
        </div>
        <h3>Program Sekolah &amp; Kalender Pendidikan Otomatis</h3>
        <p>Susun dokumen Program Gerakan Literasi Sekolah (termasuk pembiasaan membaca Selasa pagi 20–30 menit), Kegiatan Ujian, MPLS, Ramadhan, Ekstrakurikuler, hingga Kalender Pendidikan Excel 3-Sheet lengkap dengan analisis hari efektif, RAB, dan catatan khusus sekolah.</p>
        <div class="bento-pills">
          <span>Program GLS &amp; Literasi</span>
          <span>Kaldik .xlsx 3-Sheet</span>
          <span>RAB &amp; Kop Sekolah</span>
          <span>Quality Check Otomatis</span>
        </div>
      </article>

      <!-- Card 2 (Highlight): Sertifikat Digital TTD Ganda & QR HMAC -->
      <article class="bento-card bento-highlight">
        <div class="bento-top">
          <span class="bento-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>
          </span>
          <span class="bento-tag">HMAC-SHA256</span>
        </div>
        <h3>Sertifikat Digital TTD Ganda &amp; QR Resmi</h3>
        <p>Penerbitan sertifikat kegiatan KKG berbasis refleksi guru, disahkan Ketua KKG dan Pengawas Pembina, dengan QR publik yang dapat diverifikasi Kepala Sekolah dan Asesor PMM.</p>
        <div class="bento-pills">
          <span>TTD Ketua &amp; Pengawas</span>
          <span>QR Verifikasi Publik</span>
          <span>Rekap JP Otomatis</span>
        </div>
        <a href="#verifikasi-cepat" class="bento-link">Coba verifikasi sertifikat di atas
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </a>
      </article>

      <!-- Card 3: Administrasi KKG & Absensi QR -->
      <article class="bento-card">
        <div class="bento-top">
          <span class="bento-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>
          </span>
          <span class="bento-tag">Administrasi Gugus</span>
        </div>
        <h3>Surat Dinas, SPPD &amp; Absensi QR</h3>
        <p>Buat surat undangan pertemuan KKG, daftar hadir berbasis QR Code, laporan kegiatan, serta papan pengumuman dan kalender agenda gugus yang terarsip rapi.</p>
        <div class="bento-pills">
          <span>Surat Undangan DOCX</span>
          <span>Presensi QR</span>
          <span>Laporan Kegiatan</span>
        </div>
      </article>

      <!-- Card 4 (Wide): Bank Materi, Bank Soal & Forum Guru -->
      <article class="bento-card bento-wide">
        <div class="bento-top">
          <span class="bento-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </span>
          <span class="bento-tag">Kolaborasi Guru SD</span>
        </div>
        <h3>Bank Materi, Bank Soal &amp; Forum Praktik Baik</h3>
        <p>Simpan dan bagikan perangkat ajar, bahan bacaan, serta kumpulan soal lintas sekolah di lingkungan ${orgName}. Guru baru maupun wali kelas dapat berdiskusi dan saling mengadopsi praktik baik kelas.</p>
        <div class="bento-pills">
          <span>Repositori Perangkat</span>
          <span>Forum Diskusi KKG</span>
          <span>Direktori Guru &amp; Sekolah</span>
          <span>Arsip Berbasis Cloud</span>
        </div>
      </article>
    </div>
  </div>
</section>

<!-- ================= ALUR 3 LANGKAH ================= -->
<section class="section" id="alur" style="padding-top:0">
  <div class="wrap">
    <div class="section-head center rv">
      <span class="pill"><span class="dot"></span> Mulai dalam 3 Langkah</span>
      <h2>Dari masuk portal sampai perangkat siap pakai — tanpa ribet.</h2>
      <p class="lede">Alur sederhana yang mengikuti rutinitas guru SD dan pengurus KKG setiap awal semester, menjelang ujian, hingga kegiatan gugus.</p>
    </div>

    <div class="steps-grid rv">
      <article class="step-card">
        <span class="step-num" aria-hidden="true">01</span>
        <h3>Daftar &amp; Verifikasi Anggota</h3>
        <p>Buat akun guru SD sesuai sekolah asal di lingkungan ${orgName}. Setelah disetujui pengurus, seluruh fitur AI dan administrasi terbuka gratis 100%.</p>
        <div class="step-meta">Akun Resmi Gugus · Tanpa Biaya</div>
      </article>

      <article class="step-card">
        <span class="step-num" aria-hidden="true">02</span>
        <h3>Susun Perangkat Ajar &amp; Program</h3>
        <p>Pilih CP BSKAP 046/2025 lalu lanjutkan ke RPP Deep Learning, Asesmen + 200 Visual SVG, Slide 16:9, Game/TTS AI, atau Program Sekolah &amp; Kaldik Excel.</p>
        <div class="step-meta">Tersimpan Otomatis · Bisa Disunting</div>
      </article>

      <article class="step-card">
        <span class="step-num" aria-hidden="true">03</span>
        <h3>Unduh, Bagikan &amp; Sertifikasi</h3>
        <p>Ekspor dokumen siap cetak ke Word (.docx), Excel (.xlsx), atau PowerPoint (.pptx) berkop sekolah, arsipkan ke Bank Materi, dan ikuti kegiatan KKG bersertifikat QR.</p>
        <div class="step-meta">DOCX · XLSX · PPTX · Sertifikat QR</div>
      </article>
    </div>
  </div>
</section>

<!-- ================= AKTIVITAS & DIREKTORI LIVE GUGUS ================= -->
<section class="section" id="gugus" style="padding-top:0">
  <div class="wrap">
    <div class="section-head rv">
      <span class="pill"><span class="dot"></span> Data Langsung · ${orgName}</span>
      <h2>Pengumuman, agenda kegiatan, dan sekolah anggota aktif.</h2>
      <p class="lede">Informasi terkini langsung dari ruang kerja ${orgName} agar guru, kepala sekolah, dan pengawas selalu selaras dengan jadwal gugus.</p>
    </div>

    <div class="gugus-feed-grid rv">
      <!-- Pengumuman Terbaru -->
      <div class="gugus-panel">
        <div class="gugus-panel-head">
          <span class="gugus-panel-title">
            <span class="gugus-panel-ic" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
            </span>
            Pengumuman Terbaru
          </span>
          <span class="gugus-count" id="landingAnnCount">Memuat…</span>
        </div>
        <div class="feed-list" id="landingAnnouncements">
          <div class="feed-empty">Memuat pengumuman terbaru dari ${orgName}…</div>
        </div>
      </div>

      <!-- Agenda Kegiatan Terdekat -->
      <div class="gugus-panel">
        <div class="gugus-panel-head">
          <span class="gugus-panel-title">
            <span class="gugus-panel-ic" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
            </span>
            Agenda Kegiatan KKG
          </span>
          <span class="gugus-count" id="landingAgendaCount">Memuat…</span>
        </div>
        <div class="feed-list" id="landingAgenda">
          <div class="feed-empty">Memuat jadwal kegiatan terdekat ${orgName}…</div>
        </div>
      </div>
    </div>

    <!-- Direktori Sekolah Anggota -->
    <div class="school-directory rv rv-d1">
      <div class="gugus-panel-head">
        <span class="gugus-panel-title">
          <span class="gugus-panel-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 8-4 8 4"/><path d="m18 10 4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2"/><path d="M14 22v-4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v4"/><path d="M18 5v17"/><path d="M6 5v17"/></svg>
          </span>
          Sekolah Anggota ${orgName}
        </span>
        <span class="gugus-count" id="landingSchoolCount">Memuat…</span>
      </div>
      <div class="school-grid" id="landingSchools">
        <div class="feed-empty" style="grid-column: 1 / -1;">Memuat daftar sekolah anggota terdaftar…</div>
      </div>
    </div>
  </div>
</section>

<!-- ================= TENTANG RUANGKKG ================= -->
<section class="section" id="tentang" style="padding-top:0">
  <div class="wrap">
    <div class="section-head rv">
      <span class="pill"><span class="dot"></span> Tentang ${appName}</span>
      <h2>Ruang kerja guru SD, dari CP sampai tata kelola KKG.</h2>
      <p class="lede">Di ${appName}, guru SD dapat menganalisis CP, menyusun RPP dan asesmen, mengelola program sekolah, serta menerbitkan sertifikat kegiatan dalam satu alur. Setiap draf tetap perlu ditinjau dan disesuaikan dengan kondisi kelas.</p>
    </div>

    <div class="about-grid rv rv-d1">
      <!-- Card 1: Identitas & Perintis -->
      <div class="about-card">
        <div class="about-head">
          <div class="about-badge">AH</div>
          <div>
            <h3>Andris Hadiansyah</h3>
            <span class="about-role">Perintis RuangKKG</span>
          </div>
        </div>
        <p>Mengembangkan ${appName} sebagai ruang kerja digital praktis untuk membantu guru SD dan pengurus KKG menyiapkan perangkat ajar dan administrasi gugus tanpa biaya langganan.</p>
      </div>

      <!-- Card 2: Untuk Guru SD dan KKG -->
      <div class="about-card">
        <div class="about-head">
          <div class="about-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </div>
          <div>
            <h3>Untuk Guru SD &amp; ${orgName}</h3>
            <span class="about-role">Kelompok Kerja Guru SD</span>
          </div>
        </div>
        <p>Dirancang mengikuti ritme kerja guru kelas SD: mulai dari bedah CP resmi, susun RPP &amp; soal bergambar, hingga rekap kegiatan serta sertifikat resmi gugus.</p>
      </div>

      <!-- Card 3: Data dan Bantuan -->
      <div class="about-card">
        <div class="about-head">
          <div class="about-badge" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </div>
          <div>
            <h3>Data &amp; Bantuan Layanan</h3>
            <span class="about-role">Transparansi &amp; Privasi</span>
          </div>
        </div>
        <p>Baca <a href="/privacy-policy" onclick="window.navigate && window.navigate('privacy-policy'); return false;">Kebijakan Privasi</a> untuk informasi pengelolaan data. Untuk pertanyaan layanan pengurus ${orgName}, hubungi ${contact}.</p>
      </div>
    </div>
  </div>
</section>

<!-- ================= FAQ ================= -->
<section class="section" id="faq" style="padding-top:0">
  <div class="wrap">
    <div class="section-head center rv">
      <span class="pill"><span class="dot"></span> FAQ</span>
      <h2>Pertanyaan yang Sering Diajukan.</h2>
      <p class="lede">Semua jawaban seputar standar Kurikulum Merdeka, ekspor dokumen, verifikasi sertifikat, dan akses gratis bagi anggota.</p>
    </div>
    <div class="faq-wrap rv">
      <div class="faq">
        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Apakah hasil RPP dan Soal AI ini sah sesuai standar Kurikulum Merdeka?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p><b>Diselaraskan dengan Keputusan BSKAP No. 046/H/KR/2025 &amp; 058/H/KR/2025.</b> Seluruh generator modul ajar kami memuat komponen wajib Pembelajaran Mendalam (Deep Learning), 8 Dimensi Profil Lulusan, Berdiferensiasi, serta Asesmen Formatif &amp; Sumatif yang siap ditelaah dan disahkan oleh pendidik sesuai konteks kelas.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Apakah dokumen yang dihasilkan bisa langsung diunduh ke Word, Excel, dan PowerPoint?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p><b>Bisa langsung diunduh tanpa salin-tempel manual.</b> Modul Ajar/RPP, Matriks Kisi-Kisi, Naskah Soal SVG, Pedoman Penskoran KKTP, Program Sekolah, dan TTS dapat diunduh ke Microsoft Word (.docx) berkop sekolah resmi. Kalender Pendidikan mendukung Excel (.xlsx) 3-sheet, dan Slide Presentasi diekspor ke PowerPoint (.pptx).</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Apakah portal ini nyaman diakses melalui smartphone (HP Android / iPhone)?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p><b>Sangat nyaman dan ringan di HP.</b> Portal dirancang dengan tampilan terang ber-kontras tinggi yang ramah di mata, antarmuka mobile responsif, 6 pilihan tema warna, dan dukungan PWA sehingga dapat ditambahkan langsung ke layar utama HP tanpa perlu mengunduh aplikasi berat.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Bagaimana keamanan data pribadi guru dan sekolah?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p>Informasi tentang data akun dan dokumen yang Anda simpan tersedia dalam <a href="/privacy-policy" onclick="window.navigate && window.navigate('privacy-policy'); return false;">Kebijakan Privasi</a>. Jika ada pertanyaan tentang data Anda, hubungi ${contact}.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Bagaimana cara guru mendapatkan akun dan mulai menggunakan portal?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p>Tekan &ldquo;Masuk Portal&rdquo;, lalu pilih tab Daftar pada halaman akun. Setelah disetujui oleh pengurus ${orgName}, seluruh modul AI, program sekolah, dan fitur KKG langsung aktif untuk akun Anda.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Bagaimana cara Kepala Sekolah atau Pengawas mengecek keaslian sertifikat KKG?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p><b>Tanpa perlu login.</b> Cukup pindai QR Code pada lembar sertifikat atau masukkan nomor sertifikat di kolom <a href="#verifikasi-cepat">Cek Sertifikat</a> pada halaman ini untuk memverifikasi status sah, beban JP, pengesahan Ketua KKG &amp; Pengawas, serta segel kriptografi HMAC-SHA256.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Apakah seluruh fitur dan generator AI di portal ini gratis untuk guru anggota?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p><b>Ya, 100% gratis untuk guru anggota terdaftar di ${orgName}.</b> Seluruh modul AI (Analisis CP, RPP Deep Learning, Asesmen SVG, Slide Presentasi, Game &amp; TTS AI), penyusunan program sekolah, ekspor dokumen Word/PPTX/Excel, hingga layanan sertifikat digital dan verifikasi QR dapat dimanfaatkan penuh tanpa biaya tambahan apa pun.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Apakah portal ini mendukung pembuatan Program Sekolah dan Kalender Pendidikan Excel?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p><b>Ya, tersedia 9 template Program Sekolah lengkap.</b> Mencakup Program Gerakan Literasi Sekolah (termasuk pembiasaan membaca Selasa pagi 20–30 menit), Ujian Sekolah, MPLS, Pesantren Ramadhan, Ekstrakurikuler, hingga Kalender Pendidikan Excel (.xlsx) 3-sheet otomatis lengkap dengan analisis hari efektif dan RAB.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Bisakah tampilan warna portal disesuaikan dengan identitas sekolah atau gugus?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p><b>Bisa langsung diatur dari Panel Kontrol Admin.</b> Tersedia 6 pilihan tema warna resmi (Teal Emerald, Biru Pendidikan, Biru Safir, Salem Muda, Cokelat Cendana, dan Merah Marun) dalam tampilan terang yang nyaman dibaca dan otomatis selaras dari landing page hingga ruang kerja guru.</p>
          </div>
        </div>

        <div class="faq-item">
          <button class="faq-q" aria-expanded="false">
            <span>Apakah ada panduan penggunaan atau pelatihan bagi guru?</span>
            <span class="fx"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>
          </button>
          <div class="faq-a">
            <p>Panduan penggunaan dan bantuan layanan tersedia melalui pengurus ${orgName}: ${contact}.</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ================= CTA ================= -->
<section class="section" style="padding-top:0">
  <div class="wrap">
    <div class="cta-panel rv">
      <h2>Siap menyusun perangkat ajar &amp; program sekolah lebih cepat?</h2>
      <p>Masuk ke portal ${appName} untuk mengakses 5 modul AI, 9 template program sekolah, kalender pendidikan Excel, dan sertifikat digital KKG — 100% gratis bagi anggota.</p>
      <div class="row">
        ${state.user ? `
          <button onclick="window.togglePublicLanding()" class="btn btn-accent" style="cursor:pointer;">Buka Workspace Saya
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        ` : `
          <button onclick="navigate('login')" class="btn btn-accent" style="cursor:pointer;">Masuk Portal
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </button>
        `}
        <a class="btn btn-ghost" href="#verifikasi-cepat">Cek Sertifikat KKG</a>
      </div>
      <p class="cta-note">Akses penuh tanpa biaya untuk guru SD dan pengurus ${orgName}.</p>
    </div>
  </div>
</section>
</main>

<!-- ================= FOOTER ================= -->
<footer>
  <div class="wrap">
    <div class="foot-grid">
      <div class="foot-brand">
        <a class="brand" href="#beranda" aria-label="${appName} — beranda">
          <span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4.5h16a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1H9.6L4 20.5Z"/><path d="M9.5 9.5l2 2 3.8-3.8"/></svg></span>
          <span class="word">${appName}</span>
        </a>
        <p>Ruang kerja digital guru SD dan ${orgName}: perangkat ajar Deep Learning, asesmen visual SVG, program sekolah, dan sertifikat KKG dalam satu portal.</p>
      </div>
      <div class="foot-col">
        <h3>Portal</h3>
        <ul>
          <li><a href="#fitur">5 Modul AI</a></li>
          <li><a href="#ekosistem">Ekosistem KKG</a></li>
          <li><a href="#alur">Alur 3 Langkah</a></li>
          <li><a href="#gugus">Aktivitas &amp; Direktori Gugus</a></li>
          <li><a href="#verifikasi-cepat">Cek Sertifikat</a></li>
        </ul>
      </div>
      <div class="foot-col">
        <h3>Perangkat &amp; Tata Kelola</h3>
        <ul>
          <li><a href="#mod-cp">Analisis CP (BSKAP 046)</a></li>
          <li><a href="#mod-rpp">RPP Deep Learning</a></li>
          <li><a href="#mod-asesmen">Asesmen + 200 SVG</a></li>
          <li><a href="#mod-slide">Slide 16:9 &amp; Game Edukasi</a></li>
          <li><a href="#ekosistem">Program Sekolah &amp; Kaldik</a></li>
        </ul>
      </div>
      <div class="foot-col">
        <h3>Bantuan</h3>
        <ul>
          <li><a href="#faq">Pusat Bantuan (FAQ)</a></li>
          <li><a href="/verifikasi" onclick="window.navigate && window.navigate('verifikasi'); return false;">Verifikasi QR Sertifikat</a></li>
          <li>${contact}</li>
        </ul>
      </div>
    </div>
    <div class="foot-bottom">
      <span>© ${new Date().getFullYear()} ${appName} · ${orgName}</span>
      <div class="links"><a href="/terms" onclick="window.navigate && window.navigate('terms'); return false;">Syarat &amp; Ketentuan</a><a href="/privacy-policy" onclick="window.navigate && window.navigate('privacy-policy'); return false;">Kebijakan Privasi</a>${contact}</div>
    </div>
  </div>
</footer>

    </div>
  `;
}

/**
 * Interactive behaviors for Paket 1 Landing Page
 */
let _landingCleanup = null;

function initPublicLandingRedesign() {
  const root = document.getElementById('landing-root');
  if (!root || root.dataset.landingInit === '1') return;
  if (typeof _landingCleanup === 'function') {
    try { _landingCleanup(); } catch {}
    _landingCleanup = null;
  }
  root.dataset.landingInit = '1';

  const ac = new AbortController();
  const { signal } = ac;
  const observers = [];
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Sticky Header Scroll Effect
  const head = document.querySelector('.site-head');
  if (head) {
    const onScroll = () => {
      if (!root.isConnected) { ac.abort(); return; }
      head.classList.toggle('scrolled', window.scrollY > 12);
    };
    window.addEventListener('scroll', onScroll, { passive: true, signal });
    onScroll();
  }

  // 2. Mobile Menu Toggle
  const menuBtn = document.getElementById('menuBtn');
  const mobileNav = document.getElementById('mobileNav');
  if (menuBtn && mobileNav) {
    menuBtn.onclick = () => {
      const open = mobileNav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
  }

  // 3. Smooth Scrolling for hash links
  document.querySelectorAll('#landing-root a[href^="#"]').forEach(link => {
    link.addEventListener('click', (e) => {
      const targetId = (link.getAttribute('href') || '').substring(1);
      if (!targetId) return;
      if (['mod-cp', 'mod-rpp', 'mod-asesmen', 'mod-slide', 'mod-game'].includes(targetId)) {
        e.preventDefault();
        switchModTab(targetId, true);
        if (history.replaceState) {
          history.replaceState(history.state || { page: 'home', params: {} }, '', '#' + targetId);
        }
        return;
      }
      const target = document.getElementById(targetId);
      if (target) {
        e.preventDefault();
        if (window.location.hash !== '#' + targetId) {
          history.pushState(history.state || { page: 'home', params: {} }, '', '#' + targetId);
        }
        target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
        if (mobileNav && mobileNav.classList.contains('open') && link.closest('.mobile-nav')) {
          mobileNav.classList.remove('open');
          if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
        }
      }
    });
  });

  // 3.1. Scrollspy
  const navLinks = Array.from(document.querySelectorAll('.site-head .nav a'));
  const spySections = ['verifikasi-cepat', 'fitur', 'ekosistem', 'alur', 'gugus', 'tentang', 'faq']
    .map(id => document.getElementById(id))
    .filter(Boolean);
  if ('IntersectionObserver' in window && navLinks.length && spySections.length) {
    const spy = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          const id = e.target.id;
          navLinks.forEach(a => {
            a.classList.toggle('active', a.getAttribute('href') === '#' + id);
          });
        }
      });
    }, { rootMargin: '-28% 0px -55% 0px' });
    spySections.forEach(s => spy.observe(s));
    observers.push(spy);
  }

  // 3.2. Hero 3-Tab Interactive Demo
  const magic = document.getElementById('magicDemo');
  const demoTabs = Array.from(document.querySelectorAll('.hero-demo-tab[data-demo-tab]'));
  const demoPanes = Array.from(document.querySelectorAll('#magicDemo .m-pane'));
  const typeEl = document.getElementById('mType');
  const PROMPT = 'Buatkan RPP Deep Learning IPAS kelas 5 tentang ekosistem.';
  let typingTimer = null;
  let resultTimer = null;

  _landingCleanup = () => {
    ac.abort();
    if (typingTimer) { clearInterval(typingTimer); typingTimer = null; }
    if (resultTimer) { clearTimeout(resultTimer); resultTimer = null; }
    observers.forEach(io => { try { io.disconnect(); } catch {} });
  };

  function runRppTypingDemo() {
    if (!magic || !typeEl) return;
    if (typingTimer) clearInterval(typingTimer);
    if (resultTimer) clearTimeout(resultTimer);
    if (reduceMotion) {
      typeEl.textContent = PROMPT;
      magic.setAttribute('data-phase', 'result');
      return;
    }
    let i = 0;
    typeEl.textContent = '';
    magic.setAttribute('data-phase', 'prompt');
    typingTimer = setInterval(() => {
      i += 1;
      typeEl.textContent = PROMPT.slice(0, i);
      if (i >= PROMPT.length) {
        clearInterval(typingTimer);
        typingTimer = null;
        resultTimer = setTimeout(() => {
          magic.setAttribute('data-phase', 'result');
        }, 650);
      }
    }, 34);
  }

  function switchHeroDemo(tabId) {
    if (!magic || !tabId) return;
    magic.setAttribute('data-demo', tabId);
    demoTabs.forEach(btn => {
      const active = btn.getAttribute('data-demo-tab') === tabId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    demoPanes.forEach(pane => {
      const match = pane.id === tabId;
      if (match) pane.removeAttribute('hidden');
      else pane.setAttribute('hidden', '');
    });
    if (tabId === 'demo-rpp') {
      runRppTypingDemo();
    }
  }

  demoTabs.forEach(btn => {
    btn.addEventListener('click', () => {
      switchHeroDemo(btn.getAttribute('data-demo-tab'));
    });
  });

  if (magic && typeEl) {
    if ('IntersectionObserver' in window) {
      let started = false;
      new IntersectionObserver((entries, io) => {
        entries.forEach(e => {
          if (e.isIntersecting && !started) {
            started = true;
            runRppTypingDemo();
            io.disconnect();
          }
        });
      }, { threshold: 0.2 }).observe(magic);
    } else {
      runRppTypingDemo();
    }
  }

  // 3.3. Modul AI Interactive Tabs Showcase
  const modChips = Array.from(document.querySelectorAll('.mod-chip[data-mod-tab]'));
  const modPanels = Array.from(document.querySelectorAll('.mod-panel'));

  function switchModTab(targetId, shouldScroll) {
    if (!targetId) return;
    let found = false;
    modChips.forEach(chip => {
      const isMatch = chip.getAttribute('data-mod-tab') === targetId;
      chip.classList.toggle('is-active', isMatch);
      chip.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      if (isMatch) found = true;
    });
    if (!found) return;

    modPanels.forEach(panel => {
      const isMatch = panel.id === targetId;
      panel.classList.toggle('is-active', isMatch);
      if (isMatch) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });

    if (shouldScroll) {
      const strip = document.querySelector('.mod-strip');
      if (strip) {
        const topPos = strip.getBoundingClientRect().top + window.pageYOffset - 90;
        window.scrollTo({ top: topPos, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    }
  }

  modChips.forEach((chip, idx) => {
    chip.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = chip.getAttribute('data-mod-tab');
      switchModTab(targetId, false);
      if (history.replaceState) {
        history.replaceState(history.state || { page: 'home', params: {} }, '', '#' + targetId);
      }
    });

    chip.addEventListener('keydown', (e) => {
      let targetIndex = -1;
      if (e.key === 'ArrowRight') targetIndex = (idx + 1) % modChips.length;
      else if (e.key === 'ArrowLeft') targetIndex = (idx - 1 + modChips.length) % modChips.length;
      if (targetIndex !== -1) {
        e.preventDefault();
        const nextChip = modChips[targetIndex];
        nextChip.focus();
        const targetId = nextChip.getAttribute('data-mod-tab');
        switchModTab(targetId, false);
        if (history.replaceState) {
          history.replaceState(history.state || { page: 'home', params: {} }, '', '#' + targetId);
        }
      }
    });
  });

  document.querySelectorAll('.mod-next-btn[data-next-tab]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const nextId = btn.getAttribute('data-next-tab');
      switchModTab(nextId, true);
      if (history.replaceState) {
        history.replaceState(history.state || { page: 'home', params: {} }, '', '#' + nextId);
      }
    });
  });

  if (window.location.hash) {
    const hash = window.location.hash.substring(1);
    if (['mod-cp', 'mod-rpp', 'mod-asesmen', 'mod-slide', 'mod-game'].includes(hash)) {
      switchModTab(hash, false);
      requestAnimationFrame(() => document.getElementById('fitur')?.scrollIntoView({ behavior: 'auto' }));
    } else if (['beranda', 'verifikasi-cepat', 'fitur', 'ekosistem', 'alur', 'gugus', 'tentang', 'faq'].includes(hash)) {
      requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'auto' }));
    }
  }

  // 4. Inline Quick Certificate Verification Widget
  const verifyForm = document.getElementById('landingVerifyForm');
  const verifyInput = document.getElementById('landingVerifyInput');
  const verifyBtn = document.getElementById('landingVerifyBtn');
  const verifyResult = document.getElementById('landingVerifyResult');

  if (verifyForm && verifyInput && verifyResult) {
    verifyForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = (verifyInput.value || '').trim();
      if (!q) {
        verifyResult.hidden = false;
        verifyResult.className = 'verify-result is-error';
        verifyResult.innerHTML = `<div class="verify-res-head"><span class="verify-badge invalid">Masukkan Nomor / Token</span></div><p style="margin:0; font-size:.88rem;">Ketik nomor sertifikat resmi atau token QR untuk memulai verifikasi.</p>`;
        verifyInput.focus();
        return;
      }

      if (verifyBtn) {
        verifyBtn.disabled = true;
        verifyBtn.dataset.orig = verifyBtn.innerHTML;
        verifyBtn.textContent = 'Memeriksa...';
      }

      try {
        const res = await fetch('/api/sertifikat/verify?q=' + encodeURIComponent(q), {
          headers: { Accept: 'application/json' }
        });
        const json = await res.json().catch(() => null);
        const payload = json?.data || json || {};

        verifyResult.hidden = false;
        if (res.ok && payload.valid && payload.sertifikat) {
          const s = payload.sertifikat;
          const ketua = s.disahkan_oleh?.ketua_kkg?.nama || '-';
          const pengawas = s.disahkan_oleh?.pengawas_pembina?.nama || '-';
          const cryptoBadge = payload.crypto_verified
            ? `<span class="verify-badge crypto">HMAC-SHA256 Verified${payload.fingerprint ? ' · ' + escapeHtml(payload.fingerprint.slice(0, 8)) : ''}</span>`
            : '';
          const detailUrl = '/verifikasi?token=' + encodeURIComponent(q);

          verifyResult.className = 'verify-result is-valid';
          verifyResult.innerHTML = `
            <div class="verify-res-head">
              <span class="verify-badge valid">Sah Terverifikasi</span>
              ${cryptoBadge}
            </div>
            <div class="verify-meta-grid">
              <div class="verify-meta-item"><small>Nama Penerima</small><strong>${escapeHtml(s.nama_peserta || '-')}</strong></div>
              <div class="verify-meta-item"><small>Unit Kerja</small><strong>${escapeHtml(s.unit_kerja || '-')}</strong></div>
              <div class="verify-meta-item"><small>Kegiatan &amp; Beban</small><strong>${escapeHtml(s.nama_kegiatan || '-')} (${escapeHtml(String(s.alokasi_jp || 4))} JP)</strong></div>
              <div class="verify-meta-item"><small>Nomor Sertifikat</small><strong>${escapeHtml(s.nomor_sertifikat || q)}</strong></div>
            </div>
            <div class="verify-res-foot">
              <span>Disahkan oleh <b>${escapeHtml(ketua)}</b> (Ketua KKG) &amp; <b>${escapeHtml(pengawas)}</b> (Pengawas)</span>
              <a href="${detailUrl}" data-verify-token="${escapeHtml(q)}" onclick="window.navigate && window.navigate('verifikasi', { token: this.dataset.verifyToken }); return false;" style="font-weight:800;">Lihat Detail Lengkap →</a>
            </div>
          `;
        } else if (payload.status === 'revoked') {
          verifyResult.className = 'verify-result is-revoked';
          verifyResult.innerHTML = `
            <div class="verify-res-head">
              <span class="verify-badge invalid">Sertifikat Dicabut</span>
            </div>
            <p style="margin:0; font-size:.88rem;">${escapeHtml(payload.message || 'Sertifikat ini telah dicabut dan tidak lagi berlaku.')}${payload.revoked_reason ? ' Alasan: <b>' + escapeHtml(payload.revoked_reason) + '</b>.' : ''}</p>
          `;
        } else {
          verifyResult.className = 'verify-result is-error';
          verifyResult.innerHTML = `
            <div class="verify-res-head">
              <span class="verify-badge invalid">Tidak Ditemukan</span>
            </div>
            <p style="margin:0; font-size:.88rem;">${escapeHtml(payload.message || json?.error?.message || 'Nomor atau token sertifikat tidak terdaftar atau belum disahkan resmi.')}</p>
          `;
        }
      } catch (_err) {
        verifyResult.hidden = false;
        verifyResult.className = 'verify-result is-error';
        verifyResult.innerHTML = `
          <div class="verify-res-head"><span class="verify-badge invalid">Gagal Memeriksa</span></div>
          <p style="margin:0; font-size:.88rem;">Koneksi ke layanan verifikasi terganggu. Silakan coba lagi beberapa saat.</p>
        `;
      } finally {
        if (verifyBtn && verifyBtn.dataset.orig) {
          verifyBtn.innerHTML = verifyBtn.dataset.orig;
          verifyBtn.disabled = false;
        }
      }
    });
  }

  // 5. Non-blocking Live Cluster Proof Bar + Gugus Hub Hydration
  if (typeof fetch === 'function') {
    const todayIso = new Date().toISOString().slice(0, 10);
    Promise.allSettled([
      fetch('/api/guru/public-summary', { headers: { Accept: 'application/json' } }).then(r => r.ok ? r.json() : null),
      fetch('/api/sekolah', { headers: { Accept: 'application/json' } }).then(r => r.ok ? r.json() : null),
      fetch('/api/pengumuman?limit=3', { headers: { Accept: 'application/json' } }).then(r => r.ok ? r.json() : null),
      fetch('/api/calendar/events', { headers: { Accept: 'application/json' } }).then(r => r.ok ? r.json() : null)
    ]).then(([guruRes, sekolahRes, annRes, calRes]) => {
      const guruData = guruRes.status === 'fulfilled' ? (guruRes.value?.data || guruRes.value) : null;
      const sekolahRaw = sekolahRes.status === 'fulfilled' ? (sekolahRes.value?.data || sekolahRes.value) : null;
      const sekolahList = Array.isArray(sekolahRaw) ? sekolahRaw : (Array.isArray(sekolahRaw?.sekolah) ? sekolahRaw.sekolah : []);

      const guruTotal = Number(guruData?.total) || 0;
      const sekolahTotal = sekolahList.length;
      const samples = Array.isArray(guruData?.samples) ? guruData.samples : [];

      if (samples.length > 0) {
        const avatarWrap = document.getElementById('heroAvatars');
        if (avatarWrap) {
          const items = samples.slice(0, 3).map(member => {
            const safeName = escapeHtml(member.nama || 'Guru');
            if (member.foto_url && /^https?:\/\/|^\/(?!\/)/.test(String(member.foto_url))) {
              return `<img src="${escapeHtml(member.foto_url)}" alt="${safeName}" loading="lazy" />`;
            }
            return `<span>${escapeHtml(getInitials(member.nama))}</span>`;
          });
          if (guruTotal > 3) {
            items.push(`<span class="more">+${guruTotal - 3}</span>`);
          }
          avatarWrap.innerHTML = items.join('');
        }
      }

      if (guruTotal > 0 || sekolahTotal > 0) {
        const liveTitle = document.getElementById('heroLiveTitle');
        const liveSub = document.getElementById('heroLiveSub');
        const statCount = document.getElementById('statClusterCount');
        const statUnit = document.getElementById('statClusterUnit');
        const statLabel = document.getElementById('statClusterLabel');

        if (liveTitle && guruTotal > 0 && sekolahTotal > 0) {
          liveTitle.innerHTML = `Dipercaya <b>${guruTotal} guru SD</b> dari <b>${sekolahTotal} sekolah</b> aktif`;
        } else if (liveTitle && guruTotal > 0) {
          liveTitle.innerHTML = `Dipercaya <b>${guruTotal} guru SD</b> anggota aktif portal`;
        }
        if (liveSub && sekolahTotal > 0) {
          liveSub.textContent = 'Data guru & sekolah terhubung langsung dengan pangkalan data gugus.';
        }
        if (statCount && statUnit && statLabel && guruTotal > 0) {
          statCount.textContent = String(guruTotal);
          statUnit.textContent = sekolahTotal > 0 ? `Guru · ${sekolahTotal} SD` : 'Guru Aktif';
          statLabel.textContent = '100% gratis untuk seluruh pendidik & pengurus anggota';
        }
      }

      // 5a. Render Live Schools Directory
      const schoolContainer = document.getElementById('landingSchools');
      const schoolCountEl = document.getElementById('landingSchoolCount');
      if (schoolContainer && schoolCountEl) {
        if (sekolahList.length > 0) {
          schoolCountEl.textContent = `${sekolahList.length} Sekolah Terdaftar`;
          schoolContainer.innerHTML = sekolahList.map(sk => {
            const nama = escapeHtml(sk.nama || 'Sekolah');
            const isSekretariat = Number(sk.is_sekretariat) === 1;
            const isPenggerak = Number(sk.is_sekolah_penggerak) === 1;
            const tipeLabel = String(sk.tipe || '').toLowerCase() === 'swasta' ? 'Swasta' : 'Negeri';
            const badgeHtml = [
              isSekretariat ? '<span class="school-tag sekretariat">Sekretariat</span>' : '',
              isPenggerak ? '<span class="school-tag penggerak">Penggerak</span>' : '',
              `<span class="school-tag">${escapeHtml(tipeLabel)}</span>`
            ].filter(Boolean).join('');
            return `
              <div class="school-chip">
                <span class="school-ic" aria-hidden="true">${escapeHtml(getInitials(sk.nama || 'SD'))}</span>
                <div class="school-info">
                  <b title="${nama}">${nama}</b>
                  <div class="school-tags">${badgeHtml}</div>
                </div>
              </div>
            `;
          }).join('');
        } else {
          schoolCountEl.textContent = 'Direktori Gugus';
          schoolContainer.innerHTML = '<div class="feed-empty" style="grid-column: 1 / -1;">Daftar sekolah anggota akan tampil otomatis setelah data sekolah dilengkapi pengurus.</div>';
        }
      }

      // 5b. Render Live Announcements
      const annRaw = annRes.status === 'fulfilled' ? (annRes.value?.data || annRes.value) : null;
      const annList = Array.isArray(annRaw) ? annRaw.slice(0, 3) : [];
      const annContainer = document.getElementById('landingAnnouncements');
      const annCountEl = document.getElementById('landingAnnCount');
      if (annContainer && annCountEl) {
        if (annList.length > 0) {
          annCountEl.textContent = `${annList.length} Terbaru`;
          annContainer.innerHTML = annList.map(item => {
            const pinned = Number(item.is_pinned) === 1;
            const kat = escapeHtml(item.kategori || 'Informasi');
            const dt = parseIndoDateParts(item.created_at);
            const excerpt = stripPlainExcerpt(item.isi || '', 140);
            return `
              <article class="feed-item">
                <div class="feed-item-top">
                  <span class="feed-badge${pinned ? ' pinned' : ''}">${pinned ? 'Disematkan · ' : ''}${kat}</span>
                  <span class="feed-date">${escapeHtml(dt.full)}</span>
                </div>
                <h4>${escapeHtml(item.judul || 'Pengumuman KKG')}</h4>
                ${excerpt ? `<p>${escapeHtml(excerpt)}</p>` : ''}
              </article>
            `;
          }).join('');
        } else {
          annCountEl.textContent = 'Informasi Gugus';
          annContainer.innerHTML = '<div class="feed-empty">Belum ada pengumuman publik terbaru. Masuk ke portal untuk melihat seluruh informasi internal gugus.</div>';
        }
      }

      // 5c. Render Live Upcoming Agenda (fallback to latest 3 events if no future dates)
      const calRaw = calRes.status === 'fulfilled' ? (calRes.value?.data || calRes.value) : null;
      const allEvents = Array.isArray(calRaw) ? calRaw : [];
      const upcoming = allEvents.filter(ev => String(ev.start_date || '').slice(0, 10) >= todayIso);
      const displayEvents = upcoming.length > 0 ? upcoming.slice(0, 3) : allEvents.slice(-3).reverse();
      const agendaContainer = document.getElementById('landingAgenda');
      const agendaCountEl = document.getElementById('landingAgendaCount');
      if (agendaContainer && agendaCountEl) {
        if (displayEvents.length > 0) {
          agendaCountEl.textContent = upcoming.length > 0 ? `${upcoming.length} Terjadwal` : `${displayEvents.length} Terakhir`;
          agendaContainer.innerHTML = displayEvents.map(ev => {
            const dt = parseIndoDateParts(ev.start_date);
            const title = escapeHtml(ev.title || ev.nama_kegiatan || 'Agenda KKG');
            const loc = ev.location ? escapeHtml(ev.location) : '';
            const time = ev.start_time ? escapeHtml(String(ev.start_time).slice(0, 5)) : '';
            const typeLabel = getEventTypeLabel(ev.event_type);
            return `
              <article class="agenda-item">
                <div class="agenda-date-box" aria-hidden="true">
                  <b>${escapeHtml(dt.day)}</b>
                  <span>${escapeHtml(dt.month)}</span>
                </div>
                <div class="agenda-body">
                  <h4>${title}</h4>
                  <div class="agenda-meta">
                    <span class="feed-badge">${escapeHtml(typeLabel)}</span>
                    ${time ? `<span>${time} WIB</span>` : ''}
                    ${loc ? `<span>${loc}</span>` : ''}
                  </div>
                </div>
              </article>
            `;
          }).join('');
        } else {
          agendaCountEl.textContent = 'Kalender KKG';
          agendaContainer.innerHTML = '<div class="feed-empty">Belum ada agenda kegiatan terdaftar pada kalender gugus saat ini.</div>';
        }
      }
    }).catch(() => {});
  }

  // 6. FAQ Accordion
  document.querySelectorAll('.faq-item').forEach(item => {
    const q = item.querySelector('.faq-q');
    const a = item.querySelector('.faq-a');
    if (q && a) {
      q.onclick = () => {
        const open = item.classList.toggle('open');
        q.setAttribute('aria-expanded', open ? 'true' : 'false');
        a.style.maxHeight = open ? a.scrollHeight + 'px' : '0px';
      };
    }
  });
}
