import { state } from '../../state.js';
import { api, apiFetch } from '../../api.js';
import { debounce, escapeHtml, sanitizeSafeUrl, confirm } from '../../utils.js';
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

    setVal('settings-vultr_api_key', s.vultr_api_key || '');
    updateOptionalApiKeyStatus('vultr_api_key', Boolean(s.vultr_api_key));
    setVal('profil-app_name', s.app_name || 'RuangKKG');
    setVal('profil-app_url', s.app_url || '');
    setVal('profil-gugus', s.gugus || '');
    setVal('profil-kode_surat_kkg', s.kode_surat_kkg || '');
    setVal('profil-region_profile', s.region_profile || 'custom');
    setVal('profil-muatan_lokal_list', s.muatan_lokal_list || '');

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
    if (window.loadCertSignerProfiles) {
      window.loadCertSignerProfiles();
    }

  } catch (e) { console.error('Failed to load settings:', e); }
}

let currentLogoPreviewUrl = '';

function setVal(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val || '';
}

const OPTIONAL_API_KEY_LABELS = {
  vultr_api_key: 'Vultr Serverless API Key',
  mistral_api_key: 'Mistral API Key',
  gemini_api_key: 'Gemini API Key',
  z_ai_api_key: 'Z.AI API Key',
  bedrock_api_key: 'Bedrock API Key',
  vertex_api_key: 'Vertex API Key',
};

function updateOptionalApiKeyStatus(keyName, isConfigured) {
  const badge = document.getElementById(`settings-${keyName}-status`);
  const clearBtn = document.getElementById(`btn-clear-${keyName}`);
  if (badge) {
    if (isConfigured) {
      badge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
      badge.textContent = 'Tersimpan (Terenkripsi)';
    } else {
      badge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
      badge.textContent = 'Belum disetel';
    }
  }
  if (clearBtn) {
    clearBtn.disabled = !isConfigured;
    clearBtn.classList.toggle('opacity-50', !isConfigured);
    clearBtn.classList.toggle('cursor-not-allowed', !isConfigured);
  }
}

window.clearOptionalApiKey = async function clearOptionalApiKey(keyName = 'vultr_api_key') {
  if (!Object.prototype.hasOwnProperty.call(OPTIONAL_API_KEY_LABELS, keyName)) {
    moduleToast('Profil', 'Kunci API tidak dikenali', 'warning');
    return;
  }
  const label = OPTIONAL_API_KEY_LABELS[keyName];
  const ok = await confirm(
    `Hapus / reset ${label} yang tersimpan di server?\n\nPengaturan organisasi lainnya (dan draf form yang belum disimpan) tidak akan berubah.`,
    `Reset ${label}`
  );
  if (!ok) return;

  const clearBtn = document.getElementById(`btn-clear-${keyName}`);
  if (clearBtn) clearBtn.disabled = true;
  try {
    await api('/admin/settings', {
      method: 'PUT',
      body: { [keyName]: '' },
    });
    setVal(`settings-${keyName}`, '');
    updateOptionalApiKeyStatus(keyName, false);
    moduleToast('Profil', `${label} berhasil dihapus dari pengaturan`, 'success');
  } catch (e) {
    moduleToast('Profil', e.message || `Gagal menghapus ${label}`, 'error');
    if (clearBtn) clearBtn.disabled = false;
  }
};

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
      kode_surat_kkg: (document.getElementById('profil-kode_surat_kkg')?.value || '').trim().toUpperCase(),
      nama_kkg: document.getElementById('profil-nama_kkg')?.value || '',
      tahun_ajaran: document.getElementById('profil-tahun_ajaran')?.value || '',
      npsn_sekolah_induk: document.getElementById('profil-npsn_sekolah_induk')?.value || '',
      nama_sekolah_induk: document.getElementById('profil-nama_sekolah_induk')?.value || '',
      region_profile: document.getElementById('profil-region_profile')?.value || undefined,
      muatan_lokal_list: document.getElementById('profil-muatan_lokal_list')?.value || '',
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
    };

    const rawVultrKey = (document.getElementById('settings-vultr_api_key')?.value || '').trim();
    if (rawVultrKey && !rawVultrKey.includes('****')) {
      data.vultr_api_key = rawVultrKey;
    }

    const strukturEl = document.getElementById('profil-struktur_organisasi');
    if (strukturEl) data.struktur_organisasi = strukturEl.value || '';
    const visiMisiEl = document.getElementById('profil-visi_misi');
    if (visiMisiEl) data.visi_misi = visiMisiEl.value || '';

    await api('/admin/settings', { method: 'PUT', body: data });

    if (data.vultr_api_key) {
      updateOptionalApiKeyStatus('vultr_api_key', true);
    }

    // Update global state without leaking secret API keys into window.state
    const { vultr_api_key: _ignoredSecret, ...publicSettings } = data;
    state.settings = { ...(state.settings || {}), ...publicSettings };
    if (window.state) {
      window.state.settings = { ...(window.state.settings || {}), ...publicSettings };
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
      // Update preview & live Kop Surat without reloading the page (preserves unsaved form drafts)
      previewContainer.innerHTML = `<img src="${escapeHtml(safeUploadedLogo)}" alt="Logo KKG" class="w-full h-full object-contain" onerror="this.src='/static/img/logo-kkg.png'">`;
      currentLogoPreviewUrl = safeUploadedLogo;
      renderLiveKopSuratPreview(safeUploadedLogo);

      // Update reactive state & browser/shell logo DOM
      state.settings = { ...(state.settings || {}), logo_url: safeUploadedLogo };
      if (window.state) {
        window.state.settings = { ...(window.state.settings || {}), logo_url: safeUploadedLogo };
      }
      const iconLink = document.querySelector("link[rel*='icon']");
      if (iconLink) iconLink.href = safeUploadedLogo;
      const appleIcon = document.querySelector("link[rel='apple-touch-icon']");
      if (appleIcon) appleIcon.href = safeUploadedLogo;
      document.querySelectorAll('[data-org-logo]').forEach((imgEl) => {
        if (imgEl.tagName === 'IMG') imgEl.src = safeUploadedLogo;
      });

      document.dispatchEvent(new CustomEvent('settings-updated', { detail: { logo_url: safeUploadedLogo } }));
      input.value = '';
      moduleToast('Profil', 'Logo berhasil diunggah tanpa me-reload halaman', 'success');

    } catch (e) {
      console.error(e);
      moduleToast('Profil', e.message || 'Gagal mengunggah logo', 'error');
      previewContainer.innerHTML = originalContent;
      input.value = '';
    }
  }
}

// Note: window.clearAllCaches is provided by main.js; do not shadow it with a self-recursive wrapper.

// ============================================================================
// Profil Penandatangan Sertifikat, HTML5 Signature Pad & Aset TTD/Stempel PNG
// ============================================================================

const signaturePadStates = {};
const signaturePadCleanups = {};

function renderSignerAssetPreview(roleType, kind, hasAsset) {
  const previewId = kind === 'stamp'
    ? `signer-preview-stamp-${roleType}`
    : `signer-preview-sig-${roleType}`;
  const deleteBtnId = kind === 'stamp'
    ? `btn-del-stamp-${roleType}`
    : `btn-del-sig-${roleType}`;

  const previewEl = document.getElementById(previewId);
  const delBtn = document.getElementById(deleteBtnId);

  if (delBtn) delBtn.classList.toggle('hidden', !hasAsset);
  if (!previewEl) return;

  if (!hasAsset) {
    previewEl.innerHTML = `<span class="text-[11px] text-slate-400">${kind === 'stamp' ? 'Belum ada Stempel PNG' : 'Belum ada TTD PNG'}</span>`;
    return;
  }

  const cacheBust = Date.now();
  const safeRole = encodeURIComponent(roleType);
  const safeKind = encodeURIComponent(kind);
  const src = `/api/sertifikat/signers/${safeRole}/preview/${safeKind}?t=${cacheBust}`;
  previewEl.innerHTML = `<img src="${escapeHtml(src)}" alt="${kind === 'stamp' ? 'Stempel' : 'TTD'} ${escapeHtml(roleType)}" class="max-h-20 max-w-full object-contain" onerror="this.parentElement.innerHTML='<span class=&quot;text-[11px] text-rose-500&quot;>Gagal memuat pratinjau</span>'">`;
}

function updateSignerPinBadge(roleType, hasPin) {
  const badge = document.getElementById(`signer-${roleType}-pin-status`);
  if (!badge) return;
  if (hasPin) {
    badge.className = 'px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200';
    badge.innerHTML = '<i class="fas fa-shield-alt mr-1"></i>PIN 6-Digit Aktif';
  } else {
    badge.className = 'px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200';
    badge.textContent = 'PIN: Belum disetel';
  }
}

window.loadCertSignerProfiles = async function () {
  if (!document.getElementById('cert-signers-section')) return;
  try {
    const res = await api('/sertifikat/signers');
    const data = res?.data || {};

    ['ketua_kkg', 'pengawas'].forEach((roleType) => {
      const profile = data[roleType] || {};
      setVal(`signer-${roleType}-nama_gelar`, profile.nama_gelar || '');
      setVal(`signer-${roleType}-nip`, profile.nip || '');
      setVal(`signer-${roleType}-jabatan`, profile.jabatan || '');
      setVal(`signer-${roleType}-instansi`, profile.instansi || '');
      setVal(`signer-${roleType}-pin`, '');
      const clearPinCb = document.getElementById(`signer-${roleType}-clear_pin`);
      if (clearPinCb) clearPinCb.checked = false;

      updateSignerPinBadge(roleType, Boolean(profile.has_pin));
      renderSignerAssetPreview(roleType, 'signature', Boolean(profile.has_signature));
      if (roleType === 'ketua_kkg') {
        renderSignerAssetPreview(roleType, 'stamp', Boolean(profile.has_stamp));
      }

      window.initSignaturePad(roleType);
    });
  } catch (e) {
    console.error('Failed to load cert signer profiles:', e);
    ['ketua_kkg', 'pengawas'].forEach((roleType) => window.initSignaturePad(roleType));
  }
};

window.saveCertSignerProfile = async function (roleType) {
  const btn = document.getElementById(`btn-save-profile-${roleType}`);
  const namaGelar = (document.getElementById(`signer-${roleType}-nama_gelar`)?.value || '').trim();
  const nip = (document.getElementById(`signer-${roleType}-nip`)?.value || '').trim();
  const jabatan = (document.getElementById(`signer-${roleType}-jabatan`)?.value || '').trim();
  const instansi = (document.getElementById(`signer-${roleType}-instansi`)?.value || '').trim();
  const pin = (document.getElementById(`signer-${roleType}-pin`)?.value || '').trim();
  const clearPin = Boolean(document.getElementById(`signer-${roleType}-clear_pin`)?.checked);

  if (!namaGelar) {
    moduleToast('Penandatangan', 'Nama lengkap & gelar wajib diisi', 'warning');
    return;
  }
  if (pin && !/^\d{6}$/.test(pin)) {
    moduleToast('Penandatangan', 'PIN pengesahan harus terdiri dari tepat 6 digit angka', 'warning');
    return;
  }

  const payload = {
    nama_gelar: namaGelar,
    nip,
    jabatan,
    instansi,
  };
  if (clearPin) {
    payload.clear_pin = true;
  } else if (pin) {
    payload.pin = pin;
  }

  if (btn) btn.disabled = true;
  try {
    const res = await api(`/sertifikat/signers/${encodeURIComponent(roleType)}`, {
      method: 'PUT',
      body: payload,
    });
    moduleToast('Penandatangan', res?.message || 'Profil penandatangan berhasil disimpan', 'success');
    await window.loadCertSignerProfiles();
  } catch (e) {
    moduleToast('Penandatangan', e.message || 'Gagal menyimpan profil penandatangan', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

window.initSignaturePad = function (roleType) {
  const canvas = document.getElementById(`sig-canvas-${roleType}`);
  if (!canvas) return;
  if (canvas.dataset.padBound === 'true') return;
  if (typeof signaturePadCleanups[roleType] === 'function') {
    signaturePadCleanups[roleType]();
    delete signaturePadCleanups[roleType];
  }
  canvas.dataset.padBound = 'true';

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const padState = {
    drawing: false,
    hasInk: false,
    lastX: 0,
    lastY: 0,
    lastMidX: 0,
    lastMidY: 0,
  };
  signaturePadStates[roleType] = padState;

  const getPoint = (ev) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / (rect.width || canvas.width);
    const scaleY = canvas.height / (rect.height || canvas.height);
    const clientX = ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX;
    const clientY = ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const getInkColor = () => document.getElementById(`sig-ink-${roleType}`)?.value || '#0f2964';

  const startStroke = (ev) => {
    if (ev.cancelable) ev.preventDefault();
    const pt = getPoint(ev);
    padState.drawing = true;
    padState.hasInk = true;
    padState.lastX = pt.x;
    padState.lastY = pt.y;
    padState.lastMidX = pt.x;
    padState.lastMidY = pt.y;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = getInkColor();
    ctx.fillStyle = getInkColor();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
    ctx.fill();
  };

  const moveStroke = (ev) => {
    if (!padState.drawing) return;
    if (ev.cancelable) ev.preventDefault();
    const pt = getPoint(ev);
    const midX = (padState.lastX + pt.x) / 2;
    const midY = (padState.lastY + pt.y) / 2;

    ctx.strokeStyle = getInkColor();
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(padState.lastMidX, padState.lastMidY);
    ctx.quadraticCurveTo(padState.lastX, padState.lastY, midX, midY);
    ctx.stroke();

    padState.lastX = pt.x;
    padState.lastY = pt.y;
    padState.lastMidX = midX;
    padState.lastMidY = midY;
  };

  const endStroke = () => {
    if (!canvas.isConnected) {
      cleanupPad();
      return;
    }
    padState.drawing = false;
  };

  const cleanupPad = () => {
    window.removeEventListener('mouseup', endStroke);
    if (signaturePadCleanups[roleType] === cleanupPad) {
      delete signaturePadCleanups[roleType];
    }
  };
  signaturePadCleanups[roleType] = cleanupPad;

  canvas.addEventListener('mousedown', startStroke);
  canvas.addEventListener('mousemove', moveStroke);
  window.addEventListener('mouseup', endStroke);

  canvas.addEventListener('touchstart', startStroke, { passive: false });
  canvas.addEventListener('touchmove', moveStroke, { passive: false });
  canvas.addEventListener('touchend', endStroke);
  canvas.addEventListener('touchcancel', endStroke);
};

window.clearSignaturePad = function (roleType) {
  const canvas = document.getElementById(`sig-canvas-${roleType}`);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (signaturePadStates[roleType]) {
    signaturePadStates[roleType].hasInk = false;
    signaturePadStates[roleType].drawing = false;
  }
};

function trimTransparentCanvas(srcCanvas, padding = 10) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d');
  if (!ctx) return srcCanvas;
  const imgData = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = imgData[(y * w + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(w - cropX, (maxX - minX + 1) + padding * 2);
  const cropH = Math.min(h - cropY, (maxY - minY + 1) + padding * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(24, cropW);
  out.height = Math.max(24, cropH);
  const outCtx = out.getContext('2d');
  outCtx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return out;
}

async function uploadSignerAssetBlob(roleType, kind, blob, filename) {
  if (!blob || blob.size === 0) {
    throw new Error('Berkas gambar kosong atau tidak valid');
  }
  if (blob.size > 512 * 1024) {
    throw new Error('Ukuran PNG hasil proses melebihi batas 512KB. Gunakan gambar beresolusi lebih kecil.');
  }

  const formData = new FormData();
  formData.append('kind', kind);
  formData.append('file', new File([blob], filename, { type: 'image/png' }));

  const res = await apiFetch(`/api/sertifikat/signers/${encodeURIComponent(roleType)}/asset`, {
    method: 'POST',
    body: formData,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || json?.message || 'Gagal mengunggah aset PNG');
  }
  return json;
}

window.saveCanvasSignature = async function (roleType) {
  const canvas = document.getElementById(`sig-canvas-${roleType}`);
  const btn = document.getElementById(`btn-save-canvas-${roleType}`);
  if (!canvas) return;

  const padState = signaturePadStates[roleType];
  if (!padState?.hasInk) {
    moduleToast('TTD Digital', 'Silakan gambar tanda tangan di kanvas terlebih dahulu', 'warning');
    return;
  }

  const trimmed = trimTransparentCanvas(canvas, 12);
  if (!trimmed) {
    moduleToast('TTD Digital', 'Kanvas tanda tangan masih kosong', 'warning');
    return;
  }

  if (btn) btn.disabled = true;
  try {
    const blob = await new Promise((resolve) => trimmed.toBlob(resolve, 'image/png'));
    const json = await uploadSignerAssetBlob(roleType, 'signature', blob, `${roleType}-signature.png`);
    moduleToast('TTD Digital', json?.message || 'TTD transparan berhasil disimpan!', 'success');
    window.clearSignaturePad(roleType);
    renderSignerAssetPreview(roleType, 'signature', true);
  } catch (e) {
    moduleToast('TTD Digital', e.message || 'Gagal menyimpan TTD dari kanvas', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

function processSignatureImageRemoveWhiteBg(file, maxWidth = 800, maxHeight = 360) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a === 0) continue;

          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const sat = maxC - minC;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          // Bright white/gray paper background -> transparent
          if (lum >= 220 && sat <= 42) {
            data[i + 3] = 0;
          } else if (lum > 175 && sat <= 48) {
            // Smooth edge feathering around pen strokes
            const factor = (220 - lum) / (220 - 175);
            data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
            data[i] = Math.max(0, Math.round(r * 0.85));
            data[i + 1] = Math.max(0, Math.round(g * 0.85));
            data[i + 2] = Math.max(0, Math.round(b * 0.9));
          } else {
            // Sharpen ink contrast slightly
            data[i] = Math.max(0, Math.round(r * 0.82));
            data[i + 1] = Math.max(0, Math.round(g * 0.82));
            data[i + 2] = Math.max(0, Math.round(b * 0.88));
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const trimmed = trimTransparentCanvas(canvas, 10) || canvas;
        trimmed.toBlob((blob) => {
          if (!blob) return reject(new Error('Gagal mengonversi gambar TTD ke PNG transparan'));
          resolve(blob);
        }, 'image/png');
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.readAsDataURL(file);
  });
}

window.uploadProcessedSignatureFile = async function (roleType, input) {
  const file = input?.files?.[0];
  if (!file) return;
  try {
    if (!file.type.startsWith('image/')) {
      throw new Error('Pilih file gambar PNG, JPG, atau WebP');
    }
    if (file.size > 4 * 1024 * 1024) {
      throw new Error('Ukuran foto terlalu besar (maksimal 4MB sebelum diproses)');
    }

    moduleToast('TTD Digital', 'Memproses penghapusan latar putih & merapikan tinta...', 'info');
    let blob = await processSignatureImageRemoveWhiteBg(file, 760, 320);
    if (blob.size > 512 * 1024) {
      blob = await processSignatureImageRemoveWhiteBg(file, 520, 220);
    }

    const json = await uploadSignerAssetBlob(roleType, 'signature', blob, `${roleType}-signature-clean.png`);
    moduleToast('TTD Digital', json?.message || 'Foto TTD berhasil dibersihkan & disimpan!', 'success');
    renderSignerAssetPreview(roleType, 'signature', true);
  } catch (e) {
    moduleToast('TTD Digital', e.message || 'Gagal memproses/mengunggah TTD', 'error');
  } finally {
    if (input) input.value = '';
  }
};

function resizeTransparentPngIfNeeded(file, maxDim = 560) {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/png' && file.size <= 480 * 1024) {
      return resolve(file);
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxDim / width, maxDim / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (!blob) return reject(new Error('Gagal memproses stempel PNG'));
          resolve(blob);
        }, 'image/png');
      };
      img.onerror = () => reject(new Error('File stempel tidak dapat dibaca'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file stempel'));
    reader.readAsDataURL(file);
  });
}

window.uploadStampPng = async function (roleType, input) {
  const file = input?.files?.[0];
  if (!file) return;
  try {
    if (file.type !== 'image/png' && !file.name.toLowerCase().endsWith('.png')) {
      throw new Error('Stempel KKG harus berformat PNG transparan (.png)');
    }
    const blob = await resizeTransparentPngIfNeeded(file, 520);
    const json = await uploadSignerAssetBlob(roleType, 'stamp', blob, `${roleType}-stamp.png`);
    moduleToast('Stempel KKG', json?.message || 'Stempel PNG transparan berhasil disimpan!', 'success');
    renderSignerAssetPreview(roleType, 'stamp', true);
  } catch (e) {
    moduleToast('Stempel KKG', e.message || 'Gagal mengunggah stempel PNG', 'error');
  } finally {
    if (input) input.value = '';
  }
};

window.deleteSignerAsset = async function (roleType, kind) {
  const label = kind === 'stamp' ? 'Stempel KKG' : (roleType === 'pengawas' ? 'TTD Pengawas' : 'TTD Ketua KKG');
  if (!await confirm(`Hapus aset ${label} dari server?`)) return;
  try {
    const res = await api(`/sertifikat/signers/${encodeURIComponent(roleType)}/asset/${encodeURIComponent(kind)}`, {
      method: 'DELETE',
    });
    moduleToast('Aset Sertifikat', res?.message || `${label} berhasil dihapus`, 'success');
    renderSignerAssetPreview(roleType, kind, false);
  } catch (e) {
    moduleToast('Aset Sertifikat', e.message || `Gagal menghapus ${label}`, 'error');
  }
};

// [Dashboard Stats] - Consolidated into loadAdminDashboard
// window.loadAdminStats removed to avoid redundancy

