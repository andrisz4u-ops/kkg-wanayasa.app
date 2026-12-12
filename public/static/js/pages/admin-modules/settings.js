import { state } from '../../state.js';
import { api, apiFetch } from '../../api.js';
import { debounce, escapeHtml, sanitizeSafeUrl } from '../../utils.js';
import { THEME_PRESETS, renderThemeCards, applyThemeColor } from '../../theme-color.js';
const moduleToast = (section, message, type = 'info') => window.showToast?.(message, type);

// Load Settings Data
window.loadAdminSettings = async function loadAdminSettings() {
  try {
    const res = await api('/admin/settings');
    const s = res.data;

    setVal('profil-nama_kkg', s.nama_kkg);
    setVal('profil-tahun_ajaran', s.tahun_ajaran);
    setVal('profil-npsn_sekolah_induk', s.npsn_sekolah_induk);
    setVal('profil-nama_sekolah_induk', s.nama_sekolah_induk);
    setVal('profil-alamat_sekretariat', s.alamat_sekretariat);
    setVal('profil-kecamatan', s.kecamatan);
    setVal('profil-kabupaten', s.kabupaten);
    setVal('profil-provinsi', s.provinsi);
    setVal('profil-kode_pos', s.kode_pos);
    setVal('profil-email_kkg', s.email_kkg);
    setVal('profil-telepon_kkg', s.telepon_kkg);
    setVal('profil-website_kkg', s.website_kkg);
    setVal('profil-nama_ketua', s.nama_ketua);
    setVal('profil-nip_ketua', s.nip_ketua);
    setVal('profil-pengawas_nama', s.pengawas_nama);
    setVal('profil-pengawas_nip', s.pengawas_nip);
    setVal('profil-pengawas_instansi', s.pengawas_instansi);
    setVal('profil-nama_sekretaris', s.nama_sekretaris);
    setVal('profil-nama_bendahara', s.nama_bendahara);
    setVal('profil-struktur_organisasi', s.struktur_organisasi);
    setVal('profil-visi_misi', s.visi_misi);

    // Landing Page Customization
    setVal('profil-hero_title', s.hero_title);
    setVal('profil-hero_deskripsi', s.hero_deskripsi);
    setVal('profil-visi', s.visi);
    setVal('profil-misi', s.misi);
    setVal('profil-pengawas_nama', s.pengawas_nama);
    setVal('profil-pengawas_instansi', s.pengawas_instansi);
    setVal('profil-kutipan_pengawas', s.kutipan_pengawas);
    setVal('profil-kutipan_ketua', s.kutipan_ketua);

    setVal('settings-mistral_api_key', s.mistral_api_key || '');
    setVal('settings-z_ai_api_key', s.z_ai_api_key || '');
    setVal('settings-gemini_api_key', s.gemini_api_key || '');
    setVal('settings-groq_api_key', s.groq_api_key || '');
    setVal('settings-vertex_api_key', s.vertex_api_key || '');
    setVal('settings-vertex_project_id', s.vertex_project_id || '');
    setVal('settings-vultr_api_key', s.vultr_api_key || '');
    setVal('profil-app_name', s.app_name || 'RuangKKG');
    setVal('profil-app_url', s.app_url || '');
    setVal('profil-gugus', s.gugus || '');

    const logoContainer = document.getElementById('logo-preview');
    const safeLogo = sanitizeSafeUrl(s.logo_url);
    if (logoContainer && safeLogo) {
      logoContainer.innerHTML = `<img src="${escapeHtml(safeLogo)}" alt="Logo KKG" class="w-full h-full object-contain" onerror="this.src='/static/img/logo-kkg.png'">`;
    }

    // Theme Color Presets
    const themeGrid = document.getElementById('theme-selector-grid');
    if (themeGrid) {
      const currentTheme = s.theme_color || (typeof localStorage !== 'undefined' ? localStorage.getItem('kkg_theme_color') : null) || 'teal';
      themeGrid.innerHTML = renderThemeCards(currentTheme);
      setVal('profil-theme_color', currentTheme);
      const labelEl = document.getElementById('current-theme-label');
      if (labelEl && THEME_PRESETS[currentTheme]) {
        labelEl.textContent = THEME_PRESETS[currentTheme].name;
      }
    }

    bindLiveKopPreview();
    renderLiveKopSuratPreview(safeLogo);

  } catch (e) { console.error('Failed to load settings:', e); }
}

let currentLogoPreviewUrl = '';

function setVal(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val || '';
}

function renderLiveKopSuratPreview(overrideLogo) {
  const box = document.getElementById('kop-surat-live-preview');
  if (!box) return;
  if (overrideLogo !== undefined) currentLogoPreviewUrl = overrideLogo || '';

  const namaKkg = document.getElementById('profil-nama_kkg')?.value?.trim() || 'KELOMPOK KERJA GURU (KKG)';
  const kec = document.getElementById('profil-kecamatan')?.value?.trim() || '';
  const kab = document.getElementById('profil-kabupaten')?.value?.trim() || '';
  const alamat = document.getElementById('profil-alamat_sekretariat')?.value?.trim() || [kec ? `Kec. ${kec}` : '', kab ? `Kab. ${kab}` : ''].filter(Boolean).join(', ') || 'Alamat sekretariat belum diisi';
  const email = document.getElementById('profil-email_kkg')?.value?.trim() || '';
  const telp = document.getElementById('profil-telepon_kkg')?.value?.trim() || '';
  const web = document.getElementById('profil-website_kkg')?.value?.trim() || '';
  const kontak = [telp ? `Telp. ${telp}` : '', email ? `Email: ${email}` : '', web].filter(Boolean).join(' · ');
  const namaKetua = document.getElementById('profil-nama_ketua')?.value?.trim() || 'Nama Ketua KKG';
  const nipKetua = document.getElementById('profil-nip_ketua')?.value?.trim() || '........................';
  const namaPengawas = document.getElementById('profil-pengawas_nama')?.value?.trim() || 'Nama Pengawas Pembina';
  const nipPengawas = document.getElementById('profil-pengawas_nip')?.value?.trim() || '........................';
  const logoSrc = sanitizeSafeUrl(currentLogoPreviewUrl || window.state?.settings?.logo_url || '');

  box.innerHTML = `
    <div class="flex items-center gap-4 pb-3 border-b-2 border-double border-slate-900">
      <div class="w-14 h-14 shrink-0 flex items-center justify-center rounded-xl bg-slate-50 border border-slate-200 overflow-hidden">
        ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" alt="Logo" class="w-full h-full object-contain">` : '<i class="fas fa-school text-slate-300 text-xl"></i>'}
      </div>
      <div class="flex-1 text-center min-w-0">
        <div class="text-sm sm:text-base font-bold uppercase tracking-wide text-slate-900 truncate">${escapeHtml(namaKkg)}</div>
        ${kab || kec ? `<div class="text-xs font-semibold uppercase text-slate-700">${escapeHtml([kec ? 'KECAMATAN ' + kec : '', kab ? 'KABUPATEN ' + kab : ''].filter(Boolean).join(' · '))}</div>` : ''}
        <div class="text-[11px] text-slate-600 italic mt-0.5">${escapeHtml(alamat)}</div>
        ${kontak ? `<div class="text-[10px] text-slate-500 font-sans mt-0.5">${escapeHtml(kontak)}</div>` : ''}
      </div>
    </div>
    <div class="grid grid-cols-2 gap-4 pt-4 text-center text-[11px] font-sans text-slate-700">
      <div>
        <div class="text-slate-400">Mengetahui, Pengawas Pembina</div>
        <div class="font-bold underline text-slate-900 mt-6">${escapeHtml(namaPengawas)}</div>
        <div class="text-[10px] text-slate-500 font-mono">NIP. ${escapeHtml(nipPengawas)}</div>
      </div>
      <div>
        <div class="text-slate-400">Ketua Organisasi</div>
        <div class="font-bold underline text-slate-900 mt-6">${escapeHtml(namaKetua)}</div>
        <div class="text-[10px] text-slate-500 font-mono">NIP. ${escapeHtml(nipKetua)}</div>
      </div>
    </div>
  `;
}

function bindLiveKopPreview() {
  const form = document.getElementById('form-profil-kkg');
  if (!form || form.dataset.kopPreviewBound === 'true') return;
  form.dataset.kopPreviewBound = 'true';
  form.addEventListener('input', () => renderLiveKopSuratPreview());
}

window.removeLogo = async function () {
  if (!await confirm('Hapus logo KKG saat ini dan kembali ke logo default?')) return;
  try {
    await api('/admin/settings', { method: 'PUT', body: { logo_url: '' } });
    currentLogoPreviewUrl = '';
    if (window.state?.settings) window.state.settings.logo_url = '';
    const previewContainer = document.getElementById('logo-preview');
    if (previewContainer) {
      previewContainer.innerHTML = '<span class="text-slate-500 text-sm font-medium tracking-tight">Pratinjau Logo</span>';
    }
    renderLiveKopSuratPreview('');
    const iconLink = document.querySelector("link[rel*='icon']");
    if (iconLink) iconLink.href = '/static/img/logo-kkg.png';
    document.dispatchEvent(new CustomEvent('settings-updated', { detail: { logo_url: '' } }));
    moduleToast('Profil', 'Logo berhasil dihapus', 'success');
  } catch (e) {
    moduleToast('Profil', e.message || 'Gagal menghapus logo', 'error');
  }
};

window.quickSaveCurrentTheme = async function () {
  const themeColor = document.getElementById('profil-theme_color')?.value || 'teal';
  try {
    await api('/admin/settings', { method: 'PUT', body: { theme_color: themeColor } });
    if (window.state?.settings) window.state.settings.theme_color = themeColor;
    applyThemeColor(themeColor, true);
    document.dispatchEvent(new CustomEvent('settings-updated', { detail: { theme_color: themeColor } }));
    moduleToast('Tema', 'Tema warna berhasil disimpan', 'success');
  } catch (e) {
    moduleToast('Tema', e.message || 'Gagal menyimpan tema warna', 'error');
  }
};





window.saveSettings = async function (e) {
  e.preventDefault();
  const form = e.target;
  try {
    await api('/admin/settings', {
      method: 'PUT',
      body: { mistral_api_key: form.mistral_api_key.value }
    });
    moduleToast('Sistem', 'Pengaturan berhasil disimpan', 'success');
  } catch (e) { moduleToast('Sistem', e.message || 'Gagal menyimpan pengaturan', 'error'); }
}

window.saveProfilKKG = async function () {
  try {
    const data = {
      app_name: document.getElementById('profil-app_name')?.value || 'RuangKKG',
      app_url: document.getElementById('profil-app_url')?.value || '',
      gugus: document.getElementById('profil-gugus')?.value || '',
      nama_kkg: document.getElementById('profil-nama_kkg')?.value || '',
      tahun_ajaran: document.getElementById('profil-tahun_ajaran')?.value || '',
      npsn_sekolah_induk: document.getElementById('profil-npsn_sekolah_induk')?.value || '',
      nama_sekolah_induk: document.getElementById('profil-nama_sekolah_induk')?.value || '',
      alamat_sekretariat: document.getElementById('profil-alamat_sekretariat')?.value || '',
      kecamatan: document.getElementById('profil-kecamatan')?.value || '',
      kabupaten: document.getElementById('profil-kabupaten')?.value || '',
      provinsi: document.getElementById('profil-provinsi')?.value || '',
      kode_pos: document.getElementById('profil-kode_pos')?.value || '',
      nama_ketua: document.getElementById('profil-nama_ketua')?.value || '',
      nip_ketua: document.getElementById('profil-nip_ketua')?.value || '',
      pengawas_nama: document.getElementById('profil-pengawas_nama')?.value || '',
      pengawas_nip: document.getElementById('profil-pengawas_nip')?.value || '',
      pengawas_instansi: document.getElementById('profil-pengawas_instansi')?.value || '',
      nama_sekretaris: document.getElementById('profil-nama_sekretaris')?.value || '',
      nama_bendahara: document.getElementById('profil-nama_bendahara')?.value || '',
      email_kkg: document.getElementById('profil-email_kkg')?.value || '',
      telepon_kkg: document.getElementById('profil-telepon_kkg')?.value || '',
      website_kkg: document.getElementById('profil-website_kkg')?.value || '',
      hero_title: document.getElementById('profil-hero_title')?.value || '',
      hero_deskripsi: document.getElementById('profil-hero_deskripsi')?.value || '',
      visi: document.getElementById('profil-visi')?.value || '',
      misi: document.getElementById('profil-misi')?.value || '',
      kutipan_pengawas: document.getElementById('profil-kutipan_pengawas')?.value || '',
      kutipan_ketua: document.getElementById('profil-kutipan_ketua')?.value || '',
      theme_color: document.getElementById('profil-theme_color')?.value || 'teal',
      vultr_api_key: document.getElementById('settings-vultr_api_key')?.value || '',
    };

    const strukturEl = document.getElementById('profil-struktur_organisasi');
    if (strukturEl) data.struktur_organisasi = strukturEl.value || '';
    const visiMisiEl = document.getElementById('profil-visi_misi');
    if (visiMisiEl) data.visi_misi = visiMisiEl.value || '';

    await api('/admin/settings', { method: 'PUT', body: data });

    // Update global state without leaking secret API keys into window.state
    const { vultr_api_key: _ignoredSecret, ...publicSettings } = data;
    if (window.state) {
      window.state.settings = { ...window.state.settings, ...publicSettings };
    }
    if (data.theme_color) {
      applyThemeColor(data.theme_color, true);
    }
    document.dispatchEvent(new CustomEvent('settings-updated', { detail: publicSettings }));

    moduleToast('Profil', 'Konfigurasi berhasil disimpan', 'success');
  } catch (e) { moduleToast('Profil', e.message || 'Gagal menyimpan konfigurasi', 'error'); }
}

function compressLogoImage(file, maxDimension = 512, maxBytes = 280 * 1024) {
  return new Promise((resolve) => {
    if (!file || !file.type.startsWith('image/') || file.type.includes('svg')) return resolve(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (blob && blob.size <= maxBytes) {
            resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.png'), { type: 'image/png' }));
          } else {
            // Prefer WebP to preserve PNG alpha transparency instead of turning transparent background black
            canvas.toBlob((webpBlob) => {
              if (webpBlob && webpBlob.size > 0) {
                resolve(new File([webpBlob], file.name.replace(/\.[^.]+$/, '.webp'), { type: 'image/webp' }));
              } else {
                resolve(file);
              }
            }, 'image/webp', 0.9);
          }
        }, 'image/png');
      };
      img.onerror = () => resolve(file);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

window.uploadLogo = async function (input) {
  if (input.files && input.files[0]) {
    let file = input.files[0];
    try { file = await compressLogoImage(file); } catch {}

    // Validate size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      moduleToast('Profil', 'Ukuran file maksimal 2MB', 'error');
      input.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('logo', file);

    const previewContainer = document.getElementById('logo-preview');
    const originalContent = previewContainer.innerHTML;
    previewContainer.innerHTML = '<div class="flex items-center justify-center h-full"><i class="fas fa-spinner fa-spin text-2xl text-[var(--color-primary)]"></i></div>';

    try {
      const res = await apiFetch('/api/admin/settings/logo', {
        method: 'POST',
        body: formData
      });

      const data = await res.json();

      if (!data.success) throw new Error(data.error?.message || data.message || 'Gagal upload logo');

      const safeUploadedLogo = sanitizeSafeUrl(data.data?.logo_url) || '/static/img/logo-kkg.png';
      // Update preview
      previewContainer.innerHTML = `<img src="${escapeHtml(safeUploadedLogo)}" alt="Logo KKG" class="w-full h-full object-contain" onerror="this.src='/static/img/logo-kkg.png'">`;

      // Update state
      if (window.state && window.state.settings) {
        window.state.settings.logo_url = safeUploadedLogo;
        const iconLink = document.querySelector("link[rel*='icon']");
        if (iconLink) iconLink.href = safeUploadedLogo;
        const appleIcon = document.querySelector("link[rel='apple-touch-icon']");
        if (appleIcon) appleIcon.href = safeUploadedLogo;
      }

      moduleToast('Profil', 'Logo berhasil diunggah', 'success');

      // Reload to update logo everywhere
      setTimeout(() => window.location.reload(), 1500);

    } catch (e) {
      console.error(e);
      moduleToast('Profil', e.message || 'Gagal mengunggah logo', 'error');
      previewContainer.innerHTML = originalContent;
      input.value = '';
    }
  }
}

// Note: window.clearAllCaches is provided by main.js; do not shadow it with a self-recursive wrapper.

// [Dashboard Stats] - Consolidated into loadAdminDashboard
// window.loadAdminStats removed to avoid redundancy

