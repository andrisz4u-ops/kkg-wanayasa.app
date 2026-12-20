import { state } from '../state.js';
import { api } from '../api.js';
import { showToast, openAiLiveMonitor, hasActiveAiJob, streamPost, confirm as confirmDialog, detectUserDefaultKelas } from '../utils.js';
import { openUiDialog, closeUiDialog } from '../ui-dialog.js';
import { saveDocArchive, getDocArchiveById, openArchiveDrawer } from '../storage-archive.js';
import { slideTemplates, slideLayouts, getTemplate, resolveTemplateId } from '../slides/templates.js';
import { normalizeDeck, normalizeSlide, deckIssues, teacherNotes } from '../slides/lesson-model.js';
import { buildScene, sceneSvg, escapeXml as esc, sanitizeSlideImageUrl } from '../slides/scene.js';
import { exampleDeck } from '../slides/examples.js';
import { readDraft, writeDraft } from '../slides/draft.js';
import { createDraftSync, createDraftDocumentId } from '../slides/draft-sync.js';
import { fetchTeacherReview, fetchTeacherReviewHistory, submitTeacherReview } from '../slides/teacher-review.js';
import { exportPptx, htmlPresentation, download, safeName } from '../slides/export.js';
import { getRegionalMuatanLokal } from '../lib/region-profile.js';
export { slideTemplates, slideLayouts };

let S, timer, syncClient;
let _slideVisualCatalog = null;
let _pendingBridgeNotice = '';
const initialGlobalConfirm = typeof globalThis !== 'undefined' ? globalThis.confirm : undefined;
async function askConfirm(message, title = 'Konfirmasi') {
  if (
    typeof globalThis !== 'undefined' &&
    typeof globalThis.confirm === 'function' &&
    globalThis.confirm !== initialGlobalConfirm &&
    globalThis.confirm !== confirmDialog &&
    !/\[native code\]/.test(String(globalThis.confirm))
  ) {
    return Boolean(await globalThis.confirm(message, title));
  }
  return confirmDialog(message, title);
}
const shouldStripRasterDataUrl = url => typeof url === 'string' && url.startsWith('data:image/') && !url.startsWith('data:image/svg+xml');
function slideProviderMeta(image) {
  if (!image || typeof image !== 'object') return null;
  const p = String(image.provider || '').toLowerCase();
  const s = String(image.source || '').toLowerCase();
  const c = String(image.creditName || image.credit || '');
  if (p === 'scope' || s === 'modelscope-ai' || /modelscope/i.test(c)) {
    return { tag: 'scope', bg: '#0d9488', label: c || 'ModelScope (Z-Image-Turbo)' };
  }
  if (p === 'vultr' || s === 'vultr-ai' || /vultr|z-image/i.test(c)) {
    return { tag: 'vultr', bg: '#4f46e5', label: c || 'Vultr Serverless' };
  }
  if (p === 'wiki' || s === 'wikimedia' || /wikimedia|wikipedia/i.test(c)) {
    return { tag: 'wiki', bg: '#334155', label: c || 'Wikimedia Commons' };
  }
  return null;
}
function slideCanvasImageBadge(scene, image) {
  const meta = slideProviderMeta(image);
  if (!meta) return '';
  const imgNode = scene?.nodes?.find(n => n.kind === 'image');
  if (!imgNode) return '';
  const leftPct = Math.max(1, ((imgNode.x / scene.width) * 100) + 0.8).toFixed(2);
  const bottomPct = Math.max(1, (((scene.height - (imgNode.y + imgNode.h)) / scene.height) * 100) + 1.2).toFixed(2);
  return `<span class="ss-image-provider-badge" title="${esc(meta.label)}" style="position:absolute;left:${leftPct}%;bottom:${bottomPct}%;z-index:5;pointer-events:none;user-select:none;display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.02em;color:#fff;background:${meta.bg};box-shadow:0 2px 6px rgba(0,0,0,0.28);border:1px solid rgba(255,255,255,0.45);line-height:1.3;">${esc(meta.tag)}</span>`;
}
const selected = (a, b) => a === b ? ' selected' : '';
const BASE_SLIDE_SUBJECTS = [
  'Pendidikan Agama dan Budi Pekerti', 'Pendidikan Pancasila', 'Bahasa Indonesia', 'Matematika',
  'Ilmu Pengetahuan Alam dan Sosial (IPAS)', 'Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)',
  'Bahasa Inggris', 'Seni Rupa', 'Koding dan Kecerdasan Artifisial',
];
function getSlideSubjects() {
  return [...BASE_SLIDE_SUBJECTS, ...getRegionalMuatanLokal().map(m => m.value)];
}
const slideSubjectAliases = {
  'Pendidikan Agama': 'Pendidikan Agama dan Budi Pekerti',
  IPAS: 'Ilmu Pengetahuan Alam dan Sosial (IPAS)',
  'Seni Budaya': 'Seni Rupa',
  PJOK: 'Pendidikan Jasmani, Olahraga, dan Kesehatan (PJOK)',
};
const canonicalSlideSubject = value => slideSubjectAliases[value] || value;
const isFaseAKelas = jenjangKelas => {
  const num = Number(String(jenjangKelas || '').match(/[1-6]/)?.[0] || 0);
  return num === 1 || num === 2;
};
const defaultSubjectForKelas = jenjangKelas => (
  isFaseAKelas(jenjangKelas) ? 'Bahasa Indonesia' : 'Ilmu Pengetahuan Alam dan Sosial (IPAS)'
);
function resolveSlideSubject(rawValue, jenjangKelas) {
  const available = getSlideSubjects();
  const raw = String(rawValue || '').trim();
  if (!raw) return defaultSubjectForKelas(jenjangKelas);
  const canonical = canonicalSlideSubject(raw);
  if (available.includes(canonical)) return canonical;
  const lower = canonical.toLowerCase();
  const matched = available.find(s => s.toLowerCase() === lower)
    || available.find(s => s.toLowerCase().includes(lower) || lower.includes(s.toLowerCase()));
  return matched || defaultSubjectForKelas(jenjangKelas);
}
function normalizeBridgeKelas(rawKelas) {
  const text = String(rawKelas || '').trim();
  if (!text) return '';
  const digit = text.match(/[1-6]/);
  if (digit) return `Kelas ${digit[0]}`;
  if (/fase\s*a/i.test(text)) return 'Kelas 1';
  if (/fase\s*b/i.test(text)) return 'Kelas 3';
  if (/fase\s*c/i.test(text)) return 'Kelas 5';
  return '';
}
function normalizeBridgeSemester(rawSem) {
  const text = String(rawSem ?? '').trim().toLowerCase();
  if (!text) return '';
  if (text === '2' || text.includes('2') || text.includes('genap')) return '2';
  if (text === '1' || text.includes('1') || text.includes('ganjil')) return '1';
  return '';
}
function formatBridgeText(value) {
  if (!value) return '';
  if (Array.isArray(value)) return value.map(v => formatBridgeText(v)).filter(Boolean).join('; ');
  if (typeof value === 'object') return String(value.text || value.deskripsi || value.tujuan || value.cp || '').trim();
  return String(value).trim();
}
function readAndClearBridgePayload() {
  const stores = [];
  try { if (typeof sessionStorage !== 'undefined') stores.push(sessionStorage); } catch {}
  try { if (typeof localStorage !== 'undefined') stores.push(localStorage); } catch {}
  for (const store of stores) {
    let raw = null;
    try { raw = store.getItem('kkg_bridge_data'); } catch { raw = null; }
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        try { store.removeItem('kkg_bridge_data'); } catch {}
        continue;
      }
      const target = String(parsed.target || '').trim().toLowerCase();
      if (target && target !== 'slide') continue;
      // Consume and remove from both stores to prevent stale replay
      for (const s of stores) {
        try { s.removeItem('kkg_bridge_data'); } catch {}
      }
      return parsed;
    } catch {
      try { store.removeItem('kkg_bridge_data'); } catch {}
    }
  }
  return null;
}
function consumeSlideBridge() {
  if (!S) return false;
  const bridge = readAndClearBridgePayload();
  if (!bridge) return false;

  const topik = formatBridgeText(bridge.topik || bridge.bab || bridge.judul || bridge.materi);
  const kelas = normalizeBridgeKelas(bridge.jenjangKelas || bridge.kelas || bridge.fase);
  const semester = normalizeBridgeSemester(bridge.semester);
  const mapelRaw = formatBridgeText(bridge.mataPelajaran || bridge.mapel);

  const noteParts = [];
  const cpText = formatBridgeText(bridge.capaian || bridge.cp || bridge.capaianPembelajaran);
  const tpText = formatBridgeText(bridge.tujuanPembelajaran || bridge.tujuan_pembelajaran || bridge.tp || bridge.tujuan);
  const strategiText = formatBridgeText(bridge.strategi);
  const extraText = formatBridgeText(bridge.extraInstructions);
  if (cpText) noteParts.push(`Capaian Pembelajaran (CP): ${cpText}`);
  if (tpText) noteParts.push(`Tujuan Pembelajaran: ${tpText}`);
  if (strategiText) noteParts.push(`Strategi Pembelajaran: ${strategiText}`);
  if (extraText) noteParts.push(extraText);

  if (S.deck?.slides?.length) {
    if (owner()) preserveCurrentDraft();
    S.deck = { title: '', slides: [] };
    S.index = 0;
    S.reveal = false;
    S.serverDocumentId = createDraftDocumentId();
    S.serverRevision = 0;
    initializeSyncClient();
  }

  if (kelas) S.config.jenjangKelas = kelas;
  if (mapelRaw) {
    S.config.mataPelajaran = resolveSlideSubject(mapelRaw, S.config.jenjangKelas);
  } else if (isFaseAKelas(S.config.jenjangKelas) && canonicalSlideSubject(S.config.mataPelajaran) === 'Ilmu Pengetahuan Alam dan Sosial (IPAS)') {
    S.config.mataPelajaran = defaultSubjectForKelas(S.config.jenjangKelas);
  }
  if (topik) S.config.topik = topik.slice(0, 2000);
  if (semester) S.config.semester = semester;
  if (noteParts.length) S.config.extraInstructions = noteParts.join('\n').slice(0, 2000);

  S.outline = [];
  S.view = 'brief';
  const sourceLabel = bridge.source === 'analisis-cp' ? 'Analisis CP' : bridge.source === 'rpp' ? 'RPP' : 'modul sebelumnya';
  _pendingBridgeNotice = `Data pembelajaran dari ${sourceLabel} otomatis dimuat ke Slide Studio.`;
  return true;
}
const owner = () => String(state.user?.id || '');
function materialConfig(config) {
  const { tujuanPembelajaran, tujuan_pembelajaran, tujuanBelajar, ...material } = config || {};
  return material;
}
function initial() {
  const defaultKelas = `Kelas ${detectUserDefaultKelas(state.user)}`;
  return { owner: owner(), view: 'brief', template: 'kelas-ceria', outline: [], deck: { title: '', slides: [] }, index: 0, reveal: false, busy: false, providers: [], ready: false, saveStatus: 'Draf belum disimpan', serverDocumentId: '', serverRevision: 0, reviewStatus: 'needs-review', reviewAction: null, reviewDirty: false, reviewBusy: false, reviewEditVersion: 0, reviewReadToken: 0, reviewLoadedKey: '', pendingReviewAction: null, config: { topik: '', mataPelajaran: defaultSubjectForKelas(defaultKelas), jenjangKelas: defaultKelas, slideCount: 8, aspectRatio: '16:9', aiProvider: '', semester: '1', alokasiWaktu: '2 x 35 menit', extraInstructions: '', usePhotos: true } };
}
const snapshot = () => ({ config: S.config, deck: S.deck, template: S.template, outline: S.outline, index: S.index, serverDocumentId: syncClient?.documentId || S.serverDocumentId, serverRevision: syncClient?.revision ?? S.serverRevision, reviewEditVersion: S.reviewEditVersion, reviewDirty: S.reviewDirty, pendingReviewAction: S.pendingReviewAction });
function save() {
  invalidateTeacherReview();
  const currentOwner = owner();
  if (!currentOwner) {
    S.saveStatus = 'Draf lokal aktif (masuk untuk sinkronisasi server)';
    document.querySelectorAll('.ss-save-status').forEach(badge => { badge.textContent = S.saveStatus; badge.dataset.error = 'false'; });
    return true;
  }
  const ok = writeDraft(snapshot(), S.owner); S.saveStatus = ok ? 'Draf tersimpan di perangkat ini; menyinkronkan…' : 'Draf belum tersimpan; unduh atau simpan ke Riwayat';
  document.querySelectorAll('.ss-save-status').forEach(badge => { badge.textContent = S.saveStatus; badge.dataset.error = String(!ok); });
  if (ok && syncClient && currentOwner === S.owner) syncServer();
  return ok;
}
function syncServer() {
  if (!syncClient || owner() !== S.owner) return;
  const client = syncClient;
  const data = snapshot();
  client.sync({ config: data.config, deck: data.deck, template: data.template, outline: data.outline, index: data.index }, data.deck.title || data.config.topik || 'Presentasi tanpa judul').then(ok => {
    if (owner() !== S.owner || syncClient !== client || !ok) return;
    S.serverDocumentId = client.documentId; S.serverRevision = client.revision;
    writeDraft(snapshot(), S.owner);
    if (S.reviewEditVersion === data.reviewEditVersion) {
      S.reviewDirty = false;
      S.reviewStatus = 'needs-review';
      S.reviewAction = null;
      S.reviewRevision = client.revision;
      S.reviewLoadedKey = `${S.owner}:${client.documentId}:${client.revision}`;
      updateTeacherReviewUi();
    }
  });
}
function initializeSyncClient() {
  const client = createDraftSync(api, S.owner, owner, (message, error) => {
    if (!S || S.owner !== owner() || syncClient !== client) return;
    S.saveStatus = message;
    document.querySelectorAll('.ss-save-status').forEach(badge => { badge.textContent = message; badge.dataset.error = String(error); });
    if (syncClient?.conflict?.documentId === syncClient?.documentId) showConflictActions();
  });
  syncClient = client;
  client.restoreIdentity(S.serverDocumentId, S.serverRevision);
}
function buildArchiveFallbackDeck(deck) {
  let strippedCount = 0;
  const fallbackSlides = deck.slides.map(s => {
    if (!shouldStripRasterDataUrl(s.image?.url)) return s;
    strippedCount++;
    const queryFallback = s.imageQuery || s.image?.alt || s.title || '';
    return {
      ...s,
      imageQuery: queryFallback,
      image: { ...s.image, url: '', archivedStripped: true },
    };
  });
  return {
    deck: {
      ...deck,
      slides: fallbackSlides,
      meta: { ...(deck.meta || {}), archivedPhotosStripped: strippedCount },
    },
    strippedCount,
  };
}
function archiveDeck(deck = S.deck, config = S.config, template = S.template, outline = S.outline, { notify = false } = {}) {
  if (!deck || !Array.isArray(deck.slides) || !deck.slides.length) return null;
  const rasterCount = deck.slides.filter(s => shouldStripRasterDataUrl(s.image?.url)).length;
  const saved = saveDocArchive({
    module: 'slide',
    title: deck.title || config?.topik || 'Presentasi Pembelajaran',
    subtitle: `${config?.jenjangKelas || 'Kelas'} • ${deck.slides.length} slide`,
    inputData: config,
    content: { ...deck, deck, template, outline, config }
  });
  if (!saved) {
    if (rasterCount > 0) {
      const { deck: fallbackDeck, strippedCount } = buildArchiveFallbackDeck(deck);
      const fallbackSaved = saveDocArchive({
        module: 'slide',
        title: deck.title || config?.topik || 'Presentasi Pembelajaran',
        subtitle: `${config?.jenjangKelas || 'Kelas'} • ${deck.slides.length} slide`,
        inputData: config,
        content: { ...fallbackDeck, deck: fallbackDeck, template, outline, config }
      });
      if (fallbackSaved) {
        if (notify) {
          showToast(`Arsip disimpan tanpa ${strippedCount} foto AI karena batas penyimpanan browser. Unduh PPTX/HTML untuk menyimpan foto penuh.`, 'warning');
        }
        return { ...fallbackSaved, strippedPhotos: strippedCount };
      }
    }
    return null;
  }

  let strippedPhotos = 0;
  if (rasterCount > 0) {
    const persisted = getDocArchiveById('slide', saved.id);
    const persistedSlides = persisted?.content?.deck?.slides || persisted?.content?.slides || [];
    const remainingRaster = persistedSlides.filter(s => shouldStripRasterDataUrl(s.image?.url)).length;
    if (remainingRaster < rasterCount) {
      strippedPhotos = rasterCount - remainingRaster;
      // Enrich stripped entry with imageQuery fallbacks & explicit marker so restore warns cleanly
      const { deck: fallbackDeck } = buildArchiveFallbackDeck(deck);
      try {
        const key = `kkg_archive_slide_${state.user?.id || 'guest'}`;
        const raw = localStorage.getItem(key);
        if (raw) {
          const items = JSON.parse(raw);
          const idx = Array.isArray(items) ? items.findIndex(item => item.id === saved.id) : -1;
          if (idx >= 0) {
            items[idx].content = { ...fallbackDeck, deck: fallbackDeck, template, outline, config };
            localStorage.setItem(key, JSON.stringify(items));
          }
        }
      } catch {}
      if (notify) {
        showToast(`Arsip disimpan tanpa ${strippedPhotos} foto AI karena batas penyimpanan browser. Unduh PPTX/HTML untuk menyimpan foto penuh.`, 'warning');
      }
    }
  }
  return { ...saved, strippedPhotos };
}
function preserveCurrentDraft() {
  const currentOwner = owner() || S.owner;
  if (currentOwner) S.owner = currentOwner;
  const snap = snapshot();
  let ok = writeDraft(snap, currentOwner);
  if (!ok && snap.deck?.slides) {
    const trimmedSnap = {
      ...snap,
      deck: {
        ...snap.deck,
        slides: snap.deck.slides.map(s => (shouldStripRasterDataUrl(s.image?.url) ? { ...s, image: { ...s.image, url: '' } } : s))
      }
    };
    ok = writeDraft(trimmedSnap, currentOwner);
  }
  if (!S.deck.slides.length && !S.config.topik && !S.outline.length) return true;
  archiveDeck(S.deck, S.config, S.template, S.outline);
  return ok;
}
function changed() {
  invalidateTeacherReview();
  clearTimeout(timer); S.saveStatus = 'Menyimpan di perangkat ini…';
  document.querySelectorAll('.ss-save-status').forEach(badge => { badge.textContent = S.saveStatus; });
  const id = S.owner; timer = setTimeout(() => { if (owner() === id && S.owner === id) save(); }, 450);
}
function teacherReviewLabel(status) {
  return status === 'reviewed' ? 'Sudah ditinjau' : status === 'rejected' ? 'Ditandai perlu perbaikan' : 'Perlu ditinjau';
}
function invalidateTeacherReview() {
  if (!S) return;
  S.reviewEditVersion++;
  S.reviewReadToken++;
  S.reviewDirty = true;
  S.reviewStatus = 'needs-review';
  S.reviewAction = null;
  S.reviewLoadedKey = '';
  S.pendingReviewAction = null;
  updateTeacherReviewUi();
}
function updateTeacherReviewUi() {
  const status = document.querySelector('#sg-teacher-review-status');
  const detail = document.querySelector('#sg-teacher-review-detail');
  if (status) {
    status.textContent = syncClient?.conflict
      ? 'Konflik versi: pulihkan versi server atau simpan salinan lokal sebelum meninjau.'
      : S.reviewDirty
        ? 'Perubahan belum dinilai sebagai tinjauan. Simpan versi terbaru ke server terlebih dahulu.'
        : S.reviewRevision
          ? `${teacherReviewLabel(S.reviewStatus)} · revisi server ${S.reviewRevision}`
          : 'Draf belum tersimpan di server; tinjauan belum dapat dicatat.';
  }
  if (detail) detail.textContent = S.reviewBusy
    ? 'Mencatat tinjauan untuk versi tersimpan…'
    : 'Ini catatan tinjauan Anda untuk versi tersebut, bukan pengesahan resmi atau jaminan kebenaran materi.';
  const blocked = S.reviewBusy || !!syncClient?.conflict || owner() !== S.owner;
  document.querySelectorAll('[data-teacher-review-action]').forEach(button => { button.disabled = blocked; });
  const history = document.querySelector('#sg-review-history');
  if (history) history.disabled = !syncClient?.revision || owner() !== S.owner;
}
function teacherReviewMarkup() {
  return `<section class="ss-panel" id="sg-teacher-review" aria-labelledby="sg-teacher-review-title" style="display:none;" aria-hidden="true"><h2 id="sg-teacher-review-title">Tinjauan guru</h2><p id="sg-teacher-review-status" role="status">${esc(syncClient?.conflict ? 'Konflik versi: pulihkan versi server atau simpan salinan lokal sebelum meninjau.' : S.reviewDirty ? 'Perubahan belum dinilai sebagai tinjauan. Simpan versi terbaru ke server terlebih dahulu.' : S.reviewRevision ? `${teacherReviewLabel(S.reviewStatus)} · revisi server ${S.reviewRevision}` : 'Draf belum tersimpan di server; tinjauan belum dapat dicatat.')}</p><p id="sg-teacher-review-detail">Ini catatan tinjauan Anda untuk versi tersebut, bukan pengesahan resmi atau jaminan kebenaran materi.</p><div class="ss-actions"><button type="button" data-teacher-review-action="reviewed" ${S.reviewBusy || syncClient?.conflict ? 'disabled' : ''}>Saya sudah meninjau</button><button type="button" data-teacher-review-action="rejected" ${S.reviewBusy || syncClient?.conflict ? 'disabled' : ''}>Tandai perlu perbaikan</button><button type="button" id="sg-review-history" ${!syncClient?.revision ? 'disabled' : ''}>Riwayat tinjauan</button></div></section>`;
}
async function loadTeacherReview() {
  const client = syncClient;
  const revision = client?.revision || 0;
  if (!client || !revision || client.conflict || S.reviewDirty) return;
  const key = `${S.owner}:${client.documentId}:${revision}`;
  if (S.reviewLoadedKey === key) return;
  S.reviewLoadedKey = key;
  const readToken = ++S.reviewReadToken;
  const editVersion = S.reviewEditVersion;
  try {
    const result = await fetchTeacherReview(api, 'presentation', client.documentId);
    if (S.owner !== owner() || client !== syncClient || client.revision !== revision || S.reviewEditVersion !== editVersion || S.reviewReadToken !== readToken || Number(result.revision) !== revision) return;
    S.reviewStatus = result.status === 'reviewed' || result.status === 'rejected' ? result.status : 'needs-review';
    S.reviewAction = result.action || null;
    S.reviewRevision = revision;
    updateTeacherReviewUi();
  } catch (_) {
    if (client === syncClient && S.owner === owner() && S.reviewEditVersion === editVersion && S.reviewReadToken === readToken) {
      S.reviewLoadedKey = '';
      const status = document.querySelector('#sg-teacher-review-status');
      if (status) status.textContent = 'Status tinjauan belum dapat dimuat. Coba muat ulang halaman sebelum meninjau.';
    }
  }
}
async function performTeacherReview(status) {
  const currentOwner = owner();
  if (!currentOwner) {
    showToast('Masuk dengan akun guru terlebih dahulu untuk mencatat tinjauan.', 'info');
    return;
  }
  const client = syncClient;
  const reviewOwner = S.owner;
  const documentId = client?.documentId;
  const editVersion = S.reviewEditVersion;
  if (!client || !documentId || currentOwner !== reviewOwner) return;
  clearTimeout(timer);
  const data = snapshot();
  if (!writeDraft(data, reviewOwner)) { showToast('Draf lokal belum tersimpan. Tinjauan ditunda.', 'error'); return; }
  const oldAction = S.pendingReviewAction;
  const pending = oldAction && oldAction.owner === reviewOwner && oldAction.documentId === documentId && oldAction.status === status && oldAction.editVersion === editVersion
    ? oldAction
    : { owner: reviewOwner, documentId, status, editVersion, mutationId: createDraftDocumentId() };
  S.pendingReviewAction = pending;
  S.reviewReadToken++;
  S.reviewBusy = true; updateTeacherReviewUi();
  writeDraft(snapshot(), reviewOwner);
  try {
    const action = await submitTeacherReview(api, {
      client, currentOwner: owner, ownerId: reviewOwner, module: 'presentation', documentId,
      payload: { config: data.config, deck: data.deck, template: data.template, outline: data.outline, index: data.index },
      title: data.deck.title || data.config.topik || 'Presentasi tanpa judul', status, mutationId: pending.mutationId,
      isCurrent: () => S.owner === reviewOwner && owner() === reviewOwner && syncClient === client && S.reviewEditVersion === editVersion,
    });
    S.pendingReviewAction = null;
    S.reviewAction = action; S.reviewStatus = action.status; S.reviewRevision = action.revision; S.reviewDirty = false;
    writeDraft(snapshot(), reviewOwner);
    showToast('Catatan tinjauan versi ini tersimpan. Ini bukan pengesahan resmi.', 'success');
  } catch (error) {
    if (error.code === 'REVISION_CONFLICT') { S.pendingReviewAction = null; S.reviewStatus = 'needs-review'; S.reviewDirty = true; writeDraft(snapshot(), reviewOwner); }
    showToast(error.message || 'Tinjauan belum tersimpan.', 'warning');
  } finally {
    S.reviewBusy = false;
    updateTeacherReviewUi();
  }
}
async function openTeacherReviewHistory() {
  const client = syncClient; const reviewOwner = S.owner;
  if (!client || owner() !== reviewOwner || !client.revision) return;
  const root = document.createElement('section'); root.className = 'ss-panel'; root.id = 'sg-review-history-dialog';
  root.innerHTML = '<h2 id="sg-review-history-title">Riwayat tinjauan guru</h2><p role="status">Memuat riwayat…</p>';
  document.body.append(root); openUiDialog(root, { labelledBy: 'sg-review-history-title', initialFocus: 'h2', onClose: () => root.remove() });
  try {
    const history = await fetchTeacherReviewHistory(api, 'presentation', client.documentId);
    if (!root.isConnected || client !== syncClient || owner() !== reviewOwner) return;
    root.innerHTML = `<h2 id="sg-review-history-title">Riwayat tinjauan guru</h2><p>Catatan ini berlaku per versi dan bukan pengesahan resmi.</p>${history.length ? `<ol>${history.map(item => `<li>Revisi ${Number(item.revision)} · ${esc(teacherReviewLabel(item.status))} · ${esc(item.created_at || '')}</li>`).join('')}</ol>` : '<p>Belum ada catatan tinjauan.</p>'}<button id="sg-review-history-close" type="button">Tutup</button>`;
    root.querySelector('#sg-review-history-close')?.addEventListener('click', () => closeUiDialog(root));
  } catch (error) { if (root.isConnected) root.querySelector('[role="status"]')?.replaceChildren(document.createTextNode(error.message || 'Riwayat tinjauan belum dapat dimuat.')); }
}
export function renderSlide() {
  if (!state.user) return '<div class="ss-panel"><h1>Media presentasi kelas SD</h1><p>Masuk untuk menyusun dan menyimpan slide pembelajaran.</p><a id="sg-login-link" href="/login" class="ss-primary" style="display:inline-flex;align-items:center;padding:10px 18px;border-radius:10px;text-decoration:none;background:var(--color-brand-primary,#176b4b);color:#fff;font-weight:600;">Masuk</a></div>';
  if (!S || S.owner !== owner()) {
    clearTimeout(timer); S = initial(); const draft = readDraft();
    if (draft) { S.config = materialConfig({ ...S.config, ...draft.config }); S.deck = normalizeDeck(draft.deck); S.template = resolveTemplateId(draft.template); S.outline = draft.outline || []; S.index = Math.max(0, Math.min(draft.index || 0, S.deck.slides.length - 1)); S.view = S.deck.slides.length ? 'editor' : 'brief'; S.saveStatus = 'Draf terakhir dimuat dari perangkat ini'; S.serverDocumentId = draft.serverDocumentId || ''; S.serverRevision = draft.serverRevision || 0; S.reviewEditVersion = draft.reviewEditVersion || 0; S.reviewDirty = !!draft.reviewDirty; S.pendingReviewAction = draft.pendingReviewAction || null; }
    initializeSyncClient();
  }
  consumeSlideBridge();
  window.slideGenState = S;
  return markup();
}
function header(title, description) {
  return `<header class="ss-header"><div><h1>${title}</h1><p>${description}</p><span class="ss-save-status" role="status">${esc(S.saveStatus)}</span></div><div class="ss-actions"><button id="sg-history">Riwayat Slide</button><button id="sg-server-drafts" style="display:none;" aria-hidden="true" tabindex="-1">Draf di server</button>${S.deck.slides.length ? '<button id="sg-save-checkpoint">Simpan checkpoint</button><button id="sg-new">Presentasi baru</button>' : ''}</div></header>`;
}
function modelSelect() {
  return `<div style="margin-top:10px;"><div style="display:flex;align-items:flex-end;gap:10px;"><div style="flex:1;"><label style="margin-bottom:0">Model AI<select id="sg-model-select" aria-describedby="sg-model-status" style="margin-top:4px;">${S.providers.length ? S.providers.map(p => `<option value="${esc(p.slug)}"${selected(p.slug, S.config.aiProvider)}${Number(p.configured) === 0 ? ' disabled' : ''}>${esc(p.name)}${Number(p.configured) === 0 ? ' (belum dikonfigurasi)' : ''}</option>`).join('') : '<option value="">Memuat pilihan model…</option>'}</select></label></div><button id="sg-reload-model" type="button" class="ss-btn-subtle" style="min-height:42px;padding:6px 14px;font-size:12px;white-space:nowrap;border:1px solid var(--ss-line,var(--color-border-default,#cbd5e1));background:var(--ss-paper,var(--color-bg-elevated,#ffffff));color:var(--ss-ink,var(--color-text-primary,#1e293b));border-radius:8px;cursor:pointer;" title="Muat ulang model AI">↻ Muat ulang</button></div><p id="sg-model-status" class="ss-model-status" role="status" style="margin:4px 0 10px 0;font-size:12px;">${S.ready ? 'Model yang dipilih akan digunakan untuk permintaan ini.' : 'Memeriksa model yang tersedia…'}</p></div>`;
}
function briefView() {
  return `${header('Studio Kelas Hidup', 'Mulai dari topik atau materi. Susun konsep, contoh konkret dan aktivitas dalam slide yang dapat dibaca di kelas.')}
    <div class="ss-brief"><form id="sg-brief-form" class="ss-panel" style="padding:24px;border-radius:18px;"><h2>Pelajaran yang akan diajarkan</h2>
      <div class="ss-fields"><label>Kelas<select name="jenjangKelas">${[1, 2, 3, 4, 5, 6].map(i => `<option value="Kelas ${i}"${selected(`Kelas ${i}`, S.config.jenjangKelas)}>Kelas ${i}</option>`).join('')}</select></label><label>Mata pelajaran<select name="mataPelajaran">${getSlideSubjects().map(v => `<option value="${esc(v)}"${selected(v, canonicalSlideSubject(S.config.mataPelajaran))}>${esc(v)}</option>`).join('')}</select></label></div>
      <label>Topik / materi<textarea id="sg-main-prompt" name="topik" rows="4" required maxlength="2000" placeholder="Contoh: pecahan sederhana dengan membagi kertas menjadi bagian sama besar">${esc(S.config.topik)}</textarea></label>
      <div class="ss-fields"><label>Jumlah slide<select name="slideCount">${[4, 6, 8, 10, 12, 15, 20].map(n => `<option value="${n}"${selected(n, Number(S.config.slideCount))}>${n} slide</option>`).join('')}</select></label><label>Format layar<select name="aspectRatio"><option value="16:9"${selected('16:9', S.config.aspectRatio)}>Lebar 16:9</option><option value="4:3"${selected('4:3', S.config.aspectRatio)}>Klasik 4:3</option></select></label></div>
      <label style="margin-top:12px;">Pilihan Tema & Desain Slide
        <select id="sg-theme-select" name="template" style="margin-top:4px;">
          ${Object.entries(slideTemplates).map(([id, t]) => `<option value="${id}" data-brief-template="${id}"${selected(id, S.template)}>${esc(t.name)} — ${esc(t.description)}</option>`).join('')}
        </select>
      </label>
      ${modelSelect()}<details><summary>Instruksi dan konteks tambahan</summary><div class="ss-fields"><label>Semester<select name="semester"><option value="1"${selected('1', S.config.semester)}>1</option><option value="2"${selected('2', S.config.semester)}>2</option></select></label><label>Alokasi waktu<input name="alokasiWaktu" value="${esc(S.config.alokasiWaktu)}" maxlength="100"></label></div><label>Instruksi tambahan<textarea name="extraInstructions" maxlength="2000" placeholder="Misalnya: alat hanya kertas; murid belum memahami istilah pembilang">${esc(S.config.extraInstructions)}</textarea></label><label style="display:flex;align-items:center;gap:8px;font-weight:500;margin-top:6px;cursor:pointer"><input type="checkbox" name="usePhotos"${S.config.usePhotos ? ' checked' : ''}> Sertakan ilustrasi & foto visual materi pembelajaran (AI ModelScope / Vultr / Wikimedia)</label></details>
      <div class="ss-actions" style="display:none;" aria-hidden="true">
        <button type="button" id="sg-direct-generate" class="ss-primary" data-requires-ai style="font-weight:700;display:inline-flex;align-items:center;gap:6px"><span>✨ Buat slide langsung jadi</span></button>
        <button type="submit" class="ss-btn-subtle" data-requires-ai style="padding:8px 14px;border:1px solid var(--ss-line,var(--color-border-default,#cbd5e1));background:var(--ss-paper,var(--color-bg-elevated,#ffffff));color:var(--ss-ink,var(--color-text-primary,#1e293b));border-radius:6px;cursor:pointer">Buat slide dengan kerangka (opsional)</button>
      </div>
    </form>
    <aside class="ss-panel" style="padding:22px;border-radius:18px;background:var(--ss-paper,var(--color-bg-elevated,#ffffff));border:1px solid var(--ss-line,var(--color-border-subtle,#e2e8f0));box-shadow:0 4px 20px rgba(0,0,0,0.04);position:sticky;top:16px;align-self:start;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <strong style="font-size:14px;color:var(--ss-ink,var(--color-text-primary,#1e293b));display:flex;align-items:center;gap:6px"><span>🎨</span> Pratinjau Tema Terpilih</strong>
        <span style="font-size:11px;font-weight:700;padding:2px 8px;border-radius:12px;background:var(--ss-soft,var(--color-bg-tertiary,#f1f5f9));color:var(--color-brand-primary,var(--ss-ink,#176b4b))">${esc(getTemplate(S.template).name)}</span>
      </div>
      <div style="border-radius:12px;overflow:hidden;border:1px solid var(--ss-line,var(--color-border-default,#cbd5e1));margin-bottom:14px;background:var(--ss-paper,var(--color-bg-elevated,#ffffff));box-shadow:0 2px 8px rgba(0,0,0,0.04)">
        ${preview(exampleDeck(S.template).slides[1] || exampleDeck(S.template).slides[0], S.template, 1, Number(S.config.slideCount))}
      </div>
      <div style="background:var(--ss-soft,var(--color-bg-tertiary,#f8fafc));border:1px solid var(--ss-line,var(--color-border-subtle,#e2e8f0));border-radius:10px;padding:12px;margin-bottom:12px;font-size:12px;color:var(--ss-muted,var(--color-text-secondary,#64748b));line-height:1.6">
        <div style="display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px solid var(--ss-line,var(--color-border-subtle,#e2e8f0))">
          <span>Rasio Layar:</span>
          <strong style="color:var(--ss-ink,var(--color-text-primary,#1e293b))">${esc(S.config.aspectRatio || '16:9')}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;padding:3px 0;border-bottom:1px solid var(--ss-line,var(--color-border-subtle,#e2e8f0))">
          <span>Target Slide:</span>
          <strong style="color:var(--ss-ink,var(--color-text-primary,#1e293b))">${Number(S.config.slideCount)} Slide</strong>
        </div>
        <div style="display:flex;justify-content:space-between;padding:3px 0">
          <span>Stimulus Visual:</span>
          <strong style="color:${S.config.usePhotos ? 'var(--color-success,#16a34a)' : 'var(--ss-muted,var(--color-text-secondary,#64748b))'}">${S.config.usePhotos ? 'Multimodal (AI / Wiki)' : 'Teks & Diagram'}</strong>
        </div>
      </div>
      <div style="background:var(--ss-soft,var(--color-bg-tertiary,#f8fafc));border:1px solid var(--ss-line,var(--color-border-subtle,#e2e8f0));border-radius:10px;padding:10px;font-size:11px;color:var(--ss-ink,var(--color-text-primary,#1e293b));line-height:1.4;margin-bottom:14px">
        <strong>💡 Tips Pengajaran:</strong> Gunakan topik konkret dan relevan dengan lingkungan murid untuk alur belajar dan analogi yang hidup.
      </div>
      <button type="button" id="sg-aside-direct-generate" class="ss-primary" data-requires-ai style="width:100%;font-weight:700;padding:11px 14px;display:flex;justify-content:center;align-items:center;gap:6px;border-radius:10px">
        <span>✨ Buat Slide Langsung Jadi</span>
      </button>
    </aside>
  </div>`;
}
function preview(slide, template, index = 0, total = 8) { return sceneSvg(buildScene(slide, template, { index, total }), `Contoh ${getTemplate(template).name}: ${slide.title}`); }
function templatesView() {
  return `${header('Pilih desain untuk pelajaran', `${esc(S.config.jenjangKelas)} • ${esc(S.config.mataPelajaran)} • ${esc(S.config.topik)}`)}<div class="ss-actions" style="margin-bottom:18px"><button id="sg-back">Kembali ke brief</button>${S.outline.length ? '<button id="sg-edit-outline" type="button">Ubah kerangka</button>' : ''}</div><div class="ss-gallery">${Object.entries(slideTemplates).map(([id, t]) => {
    const demo = exampleDeck(id);
    return `<button class="ss-template" data-template="${id}" aria-pressed="${S.template === id}"><div class="ss-template-previews"><div class="ss-template-preview">${preview(demo.slides[0], id)}</div><div class="ss-template-preview">${preview(demo.slides[1], id, 1)}</div><div class="ss-template-preview">${preview(demo.slides[4], id, 4)}</div></div><strong>${t.name}</strong><p>${t.description}</p><p style="margin-top:8px">Contoh pembuka, konsep dan latihan</p></button>`;
  }).join('')}</div><div class="ss-panel ss-generation-bar"><div>${modelSelect()}</div><div><p id="sg-design-summary" style="margin-bottom:10px">${S.config.slideCount} slide • ${getTemplate(S.template).name}</p><button id="sg-generate" class="ss-primary" data-requires-ai>Buat slide pembelajaran</button></div></div>`;
}
function outlineView() {
  return `${header('Tinjau urutan pembelajaran', 'Perbaiki judul, materi setiap slide dan rencana visual sebelum memilih desain.')}<button id="sg-back-to-design">Kembali ke desain</button><form id="sg-outline-form" class="ss-panel" style="margin-top:18px">${S.outline.map((row, i) => `<div class="ss-outline-row" data-outline="${i}"><div class="ss-fields"><label>Judul slide ${i + 1}<input name="title" value="${esc(row.title)}" maxlength="85" required></label><label>Jenis slide<select name="layout">${slideLayouts.map(l => `<option value="${l.id}"${selected(l.id, row.layout)}>${l.name}</option>`).join('')}</select></label></div><label>Konsep atau kegiatan<input name="focus" value="${esc(row.focus)}" maxlength="500" required></label><label>Rencana visual<input name="visualConcept" value="${esc(row.visualConcept || '')}" maxlength="200"></label></div>`).join('')}<button type="submit" class="ss-primary" style="margin-top:18px">Simpan kerangka dan kembali ke desain</button></form>`;
}
const field = (name, label, value, area = false) => `<label>${label}${area ? `<textarea data-field="${name}">${esc(value)}</textarea>` : `<input data-field="${name}" value="${esc(value)}">`}</label>`;
function editorFields(slide) {
  let result = field('title', 'Judul', slide.title) + field('subtitle', 'Subjudul / refleksi', slide.subtitle);
  if (['content', 'summary', 'imageText', 'title', 'thankyou'].includes(slide.layout)) result += field('content', 'Poin materi (satu baris per poin)', slide.content.join('\n'), true);
  if (['twoColumn', 'comparison'].includes(slide.layout)) result += field('leftTitle', 'Judul kolom kiri', slide.leftTitle) + field('leftContent', 'Isi kiri (satu baris per poin)', slide.leftContent.join('\n'), true) + field('rightTitle', 'Judul kolom kanan', slide.rightTitle) + field('rightContent', 'Isi kanan', slide.rightContent.join('\n'), true);
  if (slide.layout === 'quiz') result += field('question', 'Pertanyaan', slide.question, true) + field('quizOptions', 'Pilihan (satu baris per pilihan)', slide.quizOptions.join('\n'), true) + field('quizAnswer', 'Jawaban, untuk guru (A, B, C atau D)', slide.quizAnswer) + field('quizExplanation', 'Pembahasan, untuk guru', slide.quizExplanation, true);
  if (slide.layout === 'activity') result += field('instruction', 'Instruksi aktivitas', slide.instruction, true) + field('time', 'Waktu', slide.time) + field('groupSize', 'Cara berkelompok', slide.groupSize) + field('materials', 'Alat / bahan', slide.materials);
  if (slide.layout === 'quote') result += field('quote', 'Definisi / kutipan', slide.quote, true) + field('author', 'Sumber kutipan (jika ada)', slide.author);
  if (['timeline', 'stats', 'flipcard', 'gridCards'].includes(slide.layout)) {
    const isTimeline = slide.layout === 'timeline';
    const isStats = slide.layout === 'stats';
    const isCards = slide.layout === 'gridCards';
    const fieldName = isTimeline ? 'timeline' : isStats ? 'stats' : isCards ? 'cards' : 'flipcards';
    const fieldLabel = isTimeline
      ? 'Tahap, format judul | penjelasan per baris'
      : isStats
        ? 'Angka, format nilai | label | penjelasan'
        : isCards
          ? 'Kartu konsep, format judul | penjelasan | badge per baris'
          : 'Kartu, format istilah | jawaban per baris';
    const val = isTimeline
      ? slide.timeline.map(r => `${r.title} | ${r.desc}`).join('\n')
      : isStats
        ? slide.stats.map(r => `${r.value} | ${r.label} | ${r.desc}`).join('\n')
        : isCards
          ? (slide.cards || []).map(r => [r.title, r.desc, r.badge].filter(Boolean).join(' | ')).join('\n')
          : slide.flipcards.map(r => `${r.front} | ${r.back}`).join('\n');
    result += field(fieldName, fieldLabel, val, true);
  }
  result += `<details${slide.visual ? ' open' : ''}><summary>Diagram pembelajaran</summary><label>Jenis diagram<select id="sg-visual-type">${[['', 'Tanpa diagram'], ['fraction', 'Pecahan'], ['numberLine', 'Garis bilangan'], ['process', 'Urutan proses'], ['cycle', 'Siklus'], ['concept', 'Konsep terkait']].map(([id, name]) => `<option value="${id}"${selected(id, slide.visual?.type || '')}>${name}</option>`).join('')}</select></label>${field('visual-label', 'Label diagram', slide.visual?.label || '')}${slide.visual?.type === 'fraction' ? field('visual-numerator', 'Pembilang', slide.visual.numerator) + field('visual-denominator', 'Penyebut (2 sampai 12)', slide.visual.denominator) : slide.visual?.type === 'numberLine' ? field('visual-min', 'Nilai awal', slide.visual.min) + field('visual-max', 'Nilai akhir', slide.visual.max) + field('visual-value', 'Posisi nilai', slide.visual.value) : slide.visual ? field('visual-nodes', 'Label tahap (satu baris per tahap)', slide.visual.nodes.map(n => n.label).join('\n'), true) : ''}</details>`;
  result += `<details id="sg-catalog-svg-panel"><summary>📐 Katalog 200 Diagram SVG SD${slide.image?.svgSpec?.type ? ` (${esc(slide.image.svgSpec.type)})` : ''}</summary><div style="margin-top:8px;display:grid;gap:8px"><input id="sg-catalog-svg-search" type="search" placeholder="Cari pecahan, jam, bangun ruang, siklus, rantai makanan…" style="font-size:12px;padding:6px 10px"><select id="sg-catalog-svg-select" style="font-size:12px"><option value="${esc(slide.image?.svgSpec?.type || '')}">${slide.image?.svgSpec?.type ? `Aktif: ${esc(slide.image.svgSpec.type)}` : 'Buka panel untuk memuat 200 diagram SVG SD…'}</option></select><div id="sg-catalog-svg-params" style="display:grid;gap:6px"></div><button type="button" id="sg-apply-catalog-svg" class="ss-primary" style="font-size:12px;padding:7px 12px">Pasang Diagram SVG ke Slide</button></div></details>`;
  if (slide.image) {
    const safeImageUrl = sanitizeSlideImageUrl(slide.image.url);
    const providerMeta = slideProviderMeta(slide.image);
    const thumbBadge = providerMeta && safeImageUrl
      ? `<span class="ss-image-provider-badge" title="${esc(providerMeta.label)}" style="position:absolute;bottom:4px;left:4px;pointer-events:none;user-select:none;padding:1px 6px;border-radius:999px;font-size:9px;font-weight:700;letter-spacing:0.02em;color:#fff;background:${providerMeta.bg};box-shadow:0 1px 4px rgba(0,0,0,0.28);border:1px solid rgba(255,255,255,0.45);line-height:1.3;">${esc(providerMeta.tag)}</span>`
      : '';
    const thumbPreview = safeImageUrl
      ? `<div style="position:relative;width:72px;height:72px;flex-shrink:0"><img src="${esc(safeImageUrl)}" alt="${esc(slide.image.alt || '')}" style="width:72px;height:72px;object-fit:cover;border-radius:6px;border:1px solid var(--ss-line,var(--color-border-default,#cbd5e1));display:block" onerror="this.style.display='none'">${thumbBadge}</div>`
      : '';
    result += `<details open><summary>Foto / Ilustrasi Pembelajaran</summary><div style="display:flex;gap:12px;align-items:center;margin:8px 0;background:var(--ss-soft,var(--color-bg-tertiary,#f8fafc));padding:10px;border-radius:8px;border:1px solid var(--ss-line,var(--color-border-subtle,#e2e8f0))">${thumbPreview}<div style="flex:1;min-width:0;font-size:12px;color:var(--ss-ink,var(--color-text-primary,#1e293b))"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(slide.image.alt || slide.title)}</div>${!providerMeta ? `<div style="color:var(--ss-muted,var(--color-text-secondary,#64748b));font-size:11px;margin-top:2px">Sumber: ${esc(slide.image.creditName || 'RuangKKG Visual')}</div>` : ''}<button type="button" id="sg-remove-image" class="ss-btn-subtle" style="margin-top:6px;font-size:11px;padding:3px 8px;color:var(--color-danger,#ef4444);border:1px solid var(--color-danger,#ef4444);background:var(--ss-paper,var(--color-bg-elevated,#ffffff));border-radius:4px;cursor:pointer">Hapus Gambar</button></div></div></details>`;
  } else {
    result += `<details${slide.imageQuery ? ' open' : ''}><summary>Cari / Pasang Gambar</summary>${field('imageQuery', 'Kata kunci gambar (Inggris/Indonesia)', slide.imageQuery || '')}</details>`;
  }
  return result + field('speakerNotes', 'Catatan guru (tidak tampil kepada murid)', slide.speakerNotes, true);
}
function qualityMarkup() {
  const issues = [...new Set([...deckIssues(S.deck), ...S.deck.slides.flatMap((s, i) => [false, ...(['quiz', 'flipcard'].includes(s.layout) ? [true] : [])].flatMap(reveal => buildScene(s, S.template, { aspectRatio: S.config.aspectRatio, reveal }).warnings.map(w => `Slide ${i + 1}: ${w}`)))])];
  const countNote = S.deck.meta?.requestedSlideCount && S.deck.meta.requestedSlideCount !== S.deck.slides.length ? `<p>Hasil berisi ${S.deck.slides.length} slide, dari target ${S.deck.meta.requestedSlideCount}. Sesuaikan jumlahnya di editor bila diperlukan.</p>` : '';
  return `<div class="ss-quality" id="sg-quality" role="status">${issues.length ? `<strong>Draf perlu dilengkapi: ${issues.length} hal perlu ditinjau sebelum ekspor</strong><ul>${issues.slice(0, 6).map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : 'Struktur dan bidang teks sudah diperiksa. Tinjau kebenaran materi dan kesesuaian kelas sebelum mengajar.'}${countNote}</div>`;
}
function issuesMarkup() {
  return `${qualityMarkup()}${teacherReviewMarkup()}`;
}
function editorView() {
  const slide = S.deck.slides[S.index]; if (!slide) { S.view = 'brief'; return briefView(); }
  const scene = buildScene(slide, S.template, { aspectRatio: S.config.aspectRatio, index: S.index, total: S.deck.slides.length, reveal: S.reveal });
  return `${header(esc(S.deck.title), 'Sunting satu slide, periksa catatan guru, lalu gunakan presenter atau unduh hasilnya.')}<div class="ss-actions" style="margin-bottom:12px"><button id="sg-open-presenter" class="ss-primary">Mulai mengajar</button><button id="sg-export-pptx">Unduh PPTX editable</button><button id="sg-export-html">Unduh HTML offline</button><button id="sg-save-archive">Simpan Riwayat</button><button id="sg-change-design">Ganti desain</button><span id="sg-save-status" class="ss-save-status" role="status">${esc(S.saveStatus)}</span></div>${issuesMarkup()}<div class="ss-editor"><div><div class="ss-canvas" id="sg-slide-render-area"><div style="position:relative">${sceneSvg(scene, slide.title)}${slideCanvasImageBadge(scene, slide.image)}</div></div><div class="ss-slide-control"><button id="sg-prev"${S.index === 0 ? ' disabled' : ''}>Sebelumnya</button><span>${S.index + 1} / ${S.deck.slides.length}</span><button id="sg-next"${S.index === S.deck.slides.length - 1 ? ' disabled' : ''}>Berikutnya</button>${['quiz', 'flipcard'].includes(slide.layout) ? `<button id="sg-reveal" aria-pressed="${S.reveal}">${S.reveal ? 'Tutup jawaban' : 'Buka jawaban dalam pratinjau'}</button>` : ''}</div><div class="ss-slide-strip" aria-label="Pilih slide">${S.deck.slides.map((row, i) => `<button data-slide="${i}" aria-current="${S.index === i}" aria-label="Slide ${i + 1}: ${esc(row.title)}">${preview(row, S.template, i, S.deck.slides.length)}<span>${i + 1}. ${esc(row.title)}</span></button>`).join('')}</div><div class="ss-actions"><button id="sg-move-left"${S.index === 0 ? ' disabled' : ''}>Geser ke kiri</button><button id="sg-move-right"${S.index === S.deck.slides.length - 1 ? ' disabled' : ''}>Geser ke kanan</button><button id="sg-add-slide">Tambah slide</button><button id="sg-delete-slide"${S.deck.slides.length <= 1 ? ' disabled' : ''}>Hapus slide ini</button></div></div><aside class="ss-panel"><h2>Sunting slide ${S.index + 1}</h2><label>Jenis slide<select id="sg-layout-select">${slideLayouts.map(l => `<option value="${l.id}"${selected(l.id, slide.layout)}>${l.name}</option>`).join('')}</select></label>${editorFields(slide)}<details><summary>Revisi dengan AI</summary>${modelSelect()}<label>Permintaan revisi<textarea id="sg-revision-instruction" placeholder="Contoh: gunakan benda di rumah dan sederhanakan istilah untuk kelas 3"></textarea></label><button id="sg-revise" data-requires-ai>Revisi slide ini</button></details></aside></div>`;
}
function markup() { return `<div id="slidegen-container" class="slide-classroom-studio">${S.view === 'brief' ? briefView() : S.view === 'templates' ? templatesView() : S.view === 'outline' ? outlineView() : editorView()}</div>`; }
function render() {
  const root = document.querySelector('#slidegen-container'); if (!root || S.owner !== owner()) return;
  root.outerHTML = markup(); initSlide();
}
function readBriefChange(event) {
  const input = event.target;
  if (!input.name) return;
  S.config[input.name] = input.type === 'checkbox' ? input.checked : input.name === 'slideCount' ? Number(input.value) : input.value;
  if (input.name === 'jenjangKelas' && isFaseAKelas(S.config.jenjangKelas) && canonicalSlideSubject(S.config.mataPelajaran) === 'Ilmu Pengetahuan Alam dan Sosial (IPAS)') {
    S.config.mataPelajaran = defaultSubjectForKelas(S.config.jenjangKelas);
    const subjectSelect = document.querySelector('#sg-brief-form [name="mataPelajaran"]');
    if (subjectSelect) subjectSelect.value = S.config.mataPelajaran;
    showToast('Fase A (Kelas 1–2) tidak memiliki mapel IPAS; otomatis disesuaikan ke Bahasa Indonesia.', 'info');
  }
  S.outline = []; changed();
}
function actionsReady() { document.querySelectorAll('[data-requires-ai]').forEach(b => { b.disabled = S.busy || !S.ready; }); }
async function models() {
  const select = document.querySelector('#sg-model-select'); if (!select) return;
  try {
    const res = await api('/ai-providers/active'); if (!select.isConnected || S.owner !== owner()) return;
    S.providers = Array.isArray(res.data) ? res.data : [];
    const usable = S.providers.filter(p => Number(p.configured) !== 0);
    if (!usable.some(p => p.slug === S.config.aiProvider)) S.config.aiProvider = usable[0]?.slug || '';
    S.ready = !!S.config.aiProvider;
    select.innerHTML = S.providers.length ? S.providers.map(p => `<option value="${esc(p.slug)}"${selected(p.slug, S.config.aiProvider)}${Number(p.configured) === 0 ? ' disabled' : ''}>${esc(p.name)}${Number(p.configured) === 0 ? ' (belum dikonfigurasi)' : ''}</option>`).join('') : '<option value="">Tidak ada model aktif</option>';
    select.value = S.config.aiProvider;
    const message = document.querySelector('#sg-model-status'); message.textContent = S.ready ? 'Model yang dipilih akan digunakan untuk permintaan ini.' : 'Belum ada model siap pakai. Minta admin mengaktifkan dan mengonfigurasi model di Panel Kontrol.'; message.dataset.error = String(!S.ready); actionsReady();
  } catch { if (select.isConnected) { S.ready = false; const msg = document.querySelector('#sg-model-status'); msg.textContent = 'Pilihan model belum dapat dimuat. Gunakan Muat ulang model untuk mencoba lagi.'; msg.dataset.error = 'true'; actionsReady(); } }
}
function readBrief() {
  const form = document.querySelector('#sg-brief-form'); if (!form?.reportValidity()) return false;
  const data = Object.fromEntries(new FormData(form)); S.config = { ...S.config, ...data, aiProvider: document.querySelector('#sg-model-select').value, slideCount: Number(data.slideCount), usePhotos: form.elements.usePhotos.checked }; S.outline = []; changed(); return true;
}
async function aiAction(title, fn) {
  if (S.busy || hasActiveAiJob()) { showToast('Tinjau hasil atau selesaikan proses AI yang masih terbuka terlebih dahulu.', 'info'); document.querySelector('#ai-job-status-button')?.click(); return; }
  if (!S.ready || !S.config.aiProvider) { showToast('Pilih model AI yang sudah dikonfigurasi.', 'error'); return; }
  S.busy = true; actionsReady();
  const monitor = openAiLiveMonitor({ title, subtitle: `${S.config.jenjangKelas} • ${S.config.mataPelajaran}. Draf perlu ditinjau guru.`, modelName: S.providers.find(p => p.slug === S.config.aiProvider)?.name, steps: [{ id: 1, label: 'Menyiapkan brief' }, { id: 2, label: 'Menyusun materi' }, { id: 3, label: 'Memeriksa struktur dan teks' }, { id: 4, label: 'Menyiapkan hasil' }] });
  try { await fn(monitor); } catch (error) { if (!monitor.signal.aborted) monitor.fail(error); } finally { S.busy = false; actionsReady(); }
}
async function generate() {
  await aiAction('Menyusun slide pembelajaran', async monitor => {
    let result;
    await streamPost('/presentation/generate-stream', { ...S.config, template: S.template, customOutline: S.outline.length ? S.outline : undefined }, (event, data) => {
      if (event === 'step') monitor.updateStep(data.step, data.title, data.message);
      if (event === 'token') monitor.appendToken(data.text);
      if (event === 'reset') monitor.reset(data.message);
      if (event === 'done') result = data.data;
    }, { signal: monitor.signal, jobId: monitor.id });
    if (!result) throw new Error('Hasil slide belum tersedia.');
    const quality = result.meta?.quality || {};
    const warnings = [...(quality.contentIssues || []), quality.countWarning, ...(quality.layoutWarnings || [])].filter(Boolean);
    const message = quality.partial ? 'Sebagian materi sudah tersedia. Lengkapi slide yang ditandai di editor sebelum ekspor.' : quality.layoutWarnings?.length ? 'Draf materi sudah tersedia. Rapikan bidang teks yang ditandai di editor sebelum ekspor.' : 'Draf materi tersedia untuk ditinjau.';
    monitor.complete(() => { S.deck = normalizeDeck(result, S.config.topik); S.index = 0; S.reveal = false; S.view = 'editor'; save(); archiveDeck(S.deck, S.config, S.template, S.outline, { notify: true }); render(); }, { partial: !!quality.partial, warnings: warnings.length ? [message, ...warnings.slice(0, 4)] : [], autoReview: true });
  });
}
async function outline() {
  if (!readBrief()) return;
  await aiAction('Menyusun kerangka slide', async monitor => {
    monitor.updateStep(2, '', 'Menyusun urutan konsep dan kegiatan.');
    const res = await api('/presentation/outline', { method: 'POST', body: JSON.stringify(S.config), signal: monitor.signal, timeout: 180000 });
    const rows = res?.data?.outline;
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('Kerangka slide belum tersedia. brief tetap tersimpan; periksa topik lalu coba lagi.');
    monitor.complete(() => { S.outline = rows; S.view = 'templates'; save(); render(); }, { autoReview: true });
  });
}
async function revise() {
  const instruction = document.querySelector('#sg-revision-instruction')?.value.trim(); if (!instruction) { showToast('Tuliskan perubahan yang diinginkan.', 'info'); return; }
  const index = S.index;
  await aiAction('Merevisi satu slide', async monitor => {
    const res = await api('/presentation/patch-slide', { method: 'POST', body: JSON.stringify({ currentSlide: S.deck.slides[index], instruction, topik: S.config.topik.slice(0, 200), mataPelajaran: S.config.mataPelajaran, jenjangKelas: S.config.jenjangKelas, aiProvider: S.config.aiProvider }), signal: monitor.signal, timeout: 180000 });
    monitor.complete(() => { S.deck.slides[index] = normalizeSlide(res.data, index); S.reveal = false; save(); render(); }, { autoReview: true });
  });
}
function updateField(name, value) {
  const s = S.deck.slides[S.index];
  if (!s) return;
  if (['content', 'leftContent', 'rightContent', 'quizOptions'].includes(name)) s[name] = value.split('\n').filter(v => v.trim());
  else if (['timeline', 'stats', 'flipcards', 'cards'].includes(name)) s[name] = value.split('\n').filter(v => v.trim()).map(row => { const [a = '', b = '', c = ''] = row.split('|').map(v => v.trim()); return name === 'timeline' ? { title: a, desc: b } : name === 'stats' ? { value: a, label: b, desc: c } : name === 'cards' ? { title: a, desc: b, badge: c } : { front: a, back: b }; });
  else if (name.startsWith('visual-')) { if (!s.visual) return; const key = name.slice(7); s.visual[key] = key === 'nodes' ? value.split('\n').filter(Boolean).map(label => ({ label })) : ['numerator', 'denominator', 'min', 'max', 'value'].includes(key) ? Number(value) : value; }
  else s[name] = value;
  const scene = buildScene(s, S.template, { aspectRatio: S.config.aspectRatio, index: S.index, total: S.deck.slides.length, reveal: false });
  const canvas = document.querySelector('#sg-slide-render-area');
  if (canvas) canvas.innerHTML = `<div style="position:relative">${sceneSvg(scene, s.title)}${slideCanvasImageBadge(scene, s.image)}</div>`;
  const qualityEl = document.querySelector('#sg-quality');
  if (qualityEl) qualityEl.outerHTML = qualityMarkup();
  S.reveal = false; changed();
}
function move(delta) { S.index = Math.max(0, Math.min(S.deck.slides.length - 1, S.index + delta)); S.reveal = false; changed(); render(); }
function presenter() {
  const slides = S.deck.slides.map(s => normalizeSlide(s)); let index = S.index, reveal = false, blackout = false, whiteout = false;
  let timerSeconds = 180, timerRunning = false, timerInterval = null;
  const root = document.createElement('div'); root.id = 'sg-fullscreen-container'; root.className = 'ss-presenter hidden';
  root.innerHTML = '<h2 id="ss-presenter-title" class="sr-only">Presentasi kelas</h2><div id="ss-stage" class="ss-presenter-stage" style="position:relative;width:100%;height:100%;"></div><div id="ss-curtain" style="display:none;position:absolute;inset:0;z-index:50;cursor:pointer;"></div><aside id="ss-notes" class="ss-presenter-notes" hidden></aside><nav aria-label="Kontrol presentasi" style="display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:8px;"><button id="ss-close" title="Keluar (Esc)">Keluar</button><button id="ss-prev" title="Sebelumnya (← / PgUp)">Sebelumnya</button><span id="ss-position" aria-live="polite" style="padding:0 6px;font-weight:600;"></span><button id="ss-next" title="Berikutnya (→ / Space / PgDn)">Berikutnya</button><button id="ss-answer" aria-pressed="false" title="Buka Jawaban (A)">Buka jawaban</button><button id="ss-teacher" aria-pressed="false" title="Catatan Guru (T)">Catatan guru</button><button id="ss-blackout" aria-pressed="false" title="Layar Gelap (B)">Layar Gelap</button><div class="ss-timer-control" style="display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,0.12);padding:2px 8px;border-radius:20px;margin-left:6px;"><span id="ss-timer-display" style="font-family:monospace;font-size:14px;font-weight:700;padding:0 4px;min-width:44px;text-align:center;">03:00</span><button type="button" id="ss-timer-toggle" style="min-height:30px;padding:2px 8px;font-size:12px;background:#256756;color:#fff;" title="Mulai / Jeda (M)">▶</button><button type="button" id="ss-timer-reset" style="min-height:30px;padding:2px 8px;font-size:12px;background:#374151;color:#fff;" title="Reset Timer">↺</button><button type="button" class="ss-timer-add" data-add="60" style="min-height:30px;padding:2px 6px;font-size:11px;background:#475569;color:#fff;">+1m</button><button type="button" class="ss-timer-add" data-add="180" style="min-height:30px;padding:2px 6px;font-size:11px;background:#475569;color:#fff;">+3m</button><button type="button" class="ss-timer-add" data-add="300" style="min-height:30px;padding:2px 6px;font-size:11px;background:#475569;color:#fff;">+5m</button></div></nav>';
  const listeners = new AbortController(); document.body.append(root);
  const curtain = root.querySelector('#ss-curtain');
  const formatTime = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const updateTimerDisplay = () => {
    const el = root.querySelector('#ss-timer-display');
    if (el) {
      el.textContent = formatTime(timerSeconds);
      if (timerSeconds === 0) { el.style.color = '#facc15'; el.style.textShadow = '0 0 8px rgba(250,204,21,0.8)'; }
      else { el.style.color = '#ffffff'; el.style.textShadow = 'none'; }
    }
  };
  const beep = () => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc.start(); osc.stop(ctx.currentTime + 0.35);
    } catch { }
  };
  const toggleTimer = () => {
    if (timerRunning) {
      clearInterval(timerInterval); timerRunning = false;
      const btn = root.querySelector('#ss-timer-toggle'); if (btn) btn.textContent = '▶';
    } else {
      if (timerSeconds <= 0) timerSeconds = 180;
      timerRunning = true;
      const btn = root.querySelector('#ss-timer-toggle'); if (btn) btn.textContent = '⏸';
      timerInterval = setInterval(() => {
        if (timerSeconds > 0) {
          timerSeconds--; updateTimerDisplay();
          if (timerSeconds === 0) {
            clearInterval(timerInterval); timerRunning = false;
            const b = root.querySelector('#ss-timer-toggle'); if (b) b.textContent = '▶';
            beep();
          }
        }
      }, 1000);
    }
  };
  const toggleBlackout = () => {
    whiteout = false; blackout = !blackout;
    if (curtain) { curtain.style.display = blackout ? 'block' : 'none'; curtain.style.background = '#000000'; }
    root.querySelector('#ss-blackout')?.setAttribute('aria-pressed', String(blackout));
  };
  const toggleWhiteout = () => {
    blackout = false; whiteout = !whiteout;
    if (curtain) { curtain.style.display = whiteout ? 'block' : 'none'; curtain.style.background = '#ffffff'; }
  };
  if (curtain) curtain.onclick = () => {
    blackout = false; whiteout = false; curtain.style.display = 'none';
    root.querySelector('#ss-blackout')?.setAttribute('aria-pressed', 'false');
  };
  const draw = () => {
    const slide = slides[index];
    root.querySelector('#ss-stage').innerHTML = sceneSvg(buildScene(slide, S.template, { aspectRatio: S.config.aspectRatio, index, total: slides.length, reveal }), slide.title);
    root.querySelector('#ss-position').textContent = `${index + 1} / ${slides.length}`;
    root.querySelector('#ss-prev').disabled = index === 0;
    root.querySelector('#ss-next').disabled = index === slides.length - 1;
    const answer = root.querySelector('#ss-answer');
    answer.hidden = !['quiz', 'flipcard'].includes(slide.layout);
    answer.textContent = reveal ? 'Tutup jawaban' : 'Buka jawaban';
    answer.setAttribute('aria-pressed', String(reveal));
    root.querySelector('#ss-notes').textContent = teacherNotes(slide) || 'Tidak ada catatan guru.';
    if (slide.time) {
      const match = slide.time.match(/(\d+)\s*(?:menit|m\b|min)/i);
      if (match && Number(match[1]) > 0 && !timerRunning) {
        timerSeconds = Number(match[1]) * 60;
        updateTimerDisplay();
      }
    }
  };
  const next = d => { index = Math.max(0, Math.min(slides.length - 1, index + d)); reveal = false; draw(); };
  root.querySelector('#ss-close').onclick = () => closeUiDialog(root);
  root.querySelector('#ss-prev').onclick = () => next(-1);
  root.querySelector('#ss-next').onclick = () => next(1);
  root.querySelector('#ss-answer').onclick = () => { reveal = !reveal; draw(); };
  root.querySelector('#ss-teacher').onclick = () => { const notes = root.querySelector('#ss-notes'); notes.hidden = !notes.hidden; root.querySelector('#ss-teacher').setAttribute('aria-pressed', String(!notes.hidden)); };
  root.querySelector('#ss-blackout').onclick = toggleBlackout;
  root.querySelector('#ss-timer-toggle').onclick = toggleTimer;
  root.querySelector('#ss-timer-reset').onclick = () => {
    clearInterval(timerInterval); timerRunning = false; timerSeconds = 180;
    root.querySelector('#ss-timer-toggle').textContent = '▶'; updateTimerDisplay();
  };
  root.querySelectorAll('.ss-timer-add').forEach(btn => btn.addEventListener('click', () => {
    timerSeconds += Number(btn.dataset.add || 60); updateTimerDisplay();
  }));
  document.addEventListener('keydown', event => {
    const key = event.key;
    if (['ArrowRight', 'PageDown', ' '].includes(key) && !event.target.closest('input, textarea, select')) {
      event.preventDefault(); if (blackout || whiteout) { curtain?.click(); return; } next(1);
    } else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(key) && !event.target.closest('input, textarea, select')) {
      event.preventDefault(); if (blackout || whiteout) { curtain?.click(); return; } next(-1);
    } else if ((key === 'b' || key === 'B') && !event.target.closest('input, textarea, select')) {
      event.preventDefault(); toggleBlackout();
    } else if ((key === 'w' || key === 'W') && !event.target.closest('input, textarea, select')) {
      event.preventDefault(); toggleWhiteout();
    } else if ((key === 'a' || key === 'A') && !event.target.closest('input, textarea, select')) {
      if (['quiz', 'flipcard'].includes(slides[index].layout)) { event.preventDefault(); reveal = !reveal; draw(); }
    } else if ((key === 't' || key === 'T') && !event.target.closest('input, textarea, select')) {
      event.preventDefault(); const notes = root.querySelector('#ss-notes'); notes.hidden = !notes.hidden; root.querySelector('#ss-teacher')?.setAttribute('aria-pressed', String(!notes.hidden));
    } else if ((key === 'm' || key === 'M') && !event.target.closest('input, textarea, select')) {
      event.preventDefault(); toggleTimer();
    }
  }, { signal: listeners.signal });
  openUiDialog(root, {
    labelledBy: 'ss-presenter-title', initialFocus: '#ss-close', onClose: () => {
      clearInterval(timerInterval);
      listeners.abort();
      if (document.fullscreenElement === root) document.exitFullscreen?.();
      root.remove();
    }
  });
  draw();
  updateTimerDisplay();
  root.requestFullscreen?.().catch(() => { });
}
function showConflictActions() {
  if (!syncClient?.conflict || syncClient.conflict.documentId !== syncClient.documentId || document.querySelector('#sg-conflict-actions')) return;
  const status = document.querySelector('.ss-save-status');
  if (!status) return;
  const actions = document.createElement('div'); actions.id = 'sg-conflict-actions'; actions.className = 'ss-actions';
  actions.innerHTML = '<button type="button" id="sg-use-server-copy">Gunakan versi server</button><button type="button" id="sg-save-local-copy">Simpan draf lokal sebagai salinan baru</button>';
  status.after(actions);
  actions.querySelector('#sg-use-server-copy').addEventListener('click', async () => {
    try { const client = syncClient; const saved = await client.read(client.conflict.documentId); if (!await askConfirm('Ganti draf di layar dengan versi server? Perubahan lokal tetap ada di perangkat ini.', 'Pulihkan Versi Server')) return; await restoreServerDraft(saved, client); }
    catch (error) { showToast(error.message || 'Tidak dapat memuat versi server.', 'error'); }
  });
  actions.querySelector('#sg-save-local-copy').addEventListener('click', () => { actions.remove(); S.serverDocumentId = createDraftDocumentId(); S.serverRevision = 0; initializeSyncClient(); save(); });
}
async function restoreServerDraft(saved, client = syncClient) {
  const activeOwner = S?.owner;
  await client.settled();
  if (!S || S.owner !== activeOwner || owner() !== activeOwner || syncClient !== client) return false;
  if (S && !preserveCurrentDraft()) return false;
  const payload = saved.payload || {};
  syncClient.adopt(saved); S.serverDocumentId = saved.document_id; S.serverRevision = saved.revision;
  S.config = materialConfig({ ...S.config, ...(payload.config || {}) });
  S.deck = normalizeDeck(payload.deck || { title: saved.title, slides: [] }, saved.title);
  S.template = resolveTemplateId(payload.template); S.outline = payload.outline || []; S.index = Math.max(0, Math.min(payload.index || 0, S.deck.slides.length - 1));
  S.view = S.deck.slides.length ? 'editor' : 'brief'; S.saveStatus = 'Draf server dipulihkan'; S.reviewDirty = false; S.reviewLoadedKey = ''; S.reviewStatus = 'needs-review'; S.reviewAction = null; S.reviewRevision = Number(saved.revision) || 0; S.pendingReviewAction = null; S.reviewReadToken++; writeDraft(snapshot(), S.owner); render(); return true;
}
async function flushAndCheckpoint() {
  const currentOwner = owner();
  if (!currentOwner) throw new Error('Masuk dengan akun guru terlebih dahulu untuk menyimpan checkpoint server.');
  const client = syncClient;
  const draftOwner = S.owner;
  clearTimeout(timer);
  const data = snapshot();
  if (!client || currentOwner !== draftOwner || !writeDraft(data, draftOwner)) throw new Error('Draf lokal belum tersimpan; checkpoint belum dibuat.');
  const saved = await client.sync({ config: data.config, deck: data.deck, template: data.template, outline: data.outline, index: data.index }, data.deck.title || data.config.topik || 'Presentasi tanpa judul');
  if (!saved || owner() !== draftOwner || S.owner !== draftOwner || syncClient !== client) throw new Error('Draf terbaru belum tersimpan di server. Checkpoint belum dibuat.');
  const checkpoint = await client.checkpoint();
  if (owner() !== draftOwner || S.owner !== draftOwner || syncClient !== client) throw new Error('Akun berubah sebelum checkpoint selesai.');
  return checkpoint;
}
async function openServerDrafts() {
  const client = syncClient;
  const root = document.createElement('section'); root.className = 'ss-panel'; root.id = 'sg-server-drafts-dialog';
  root.innerHTML = '<h2 id="sg-server-drafts-title">Draf presentasi di server</h2><p role="status">Memuat draf akun ini…</p>';
  document.body.append(root); openUiDialog(root, { labelledBy: 'sg-server-drafts-title', initialFocus: 'h2', onClose: () => root.remove() });
  try {
    const drafts = await client.list();
    if (client !== syncClient) { closeUiDialog(root); return; }
    if (!root.isConnected) return;
    root.innerHTML = `<h2 id="sg-server-drafts-title">Draf presentasi di server</h2><p>Hanya draf milik akun ini. Memulihkan draf akan mengganti isi yang sedang dibuka; draf lokal tetap tersimpan.</p><div>${drafts.length ? drafts.map((draft, index) => `<button type="button" class="ss-server-draft" data-index="${index}">${esc(draft.title)} · Revisi ${Number(draft.revision)} · ${esc(draft.server_updated_at || '')}</button>`).join('') : '<p>Belum ada draf presentasi di server.</p>'}</div><button type="button" id="sg-close-server-drafts">Tutup</button>`;
    root.querySelector('#sg-close-server-drafts').addEventListener('click', () => closeUiDialog(root));
    root.querySelectorAll('.ss-server-draft').forEach(button => button.addEventListener('click', async () => {
      if (!await askConfirm('Buka draf server ini? Isi yang sedang terbuka akan diganti; draf lokal tetap tersimpan.', 'Buka Draf Server')) return;
      try { if (client === syncClient && await restoreServerDraft(await client.read(drafts[Number(button.dataset.index)].document_id), client)) closeUiDialog(root); }
      catch (error) { showToast(error.message || 'Tidak dapat membuka draf server.', 'error'); }
    }));
  } catch (error) { if (root.isConnected) root.querySelector('[role="status"]')?.replaceChildren(document.createTextNode(`${error.message || 'Gagal memuat draf server.'} Draf lokal tidak berubah.`)); }
}
export function initSlide() {
  const loginLink = document.querySelector('#sg-login-link');
  if (loginLink) {
    loginLink.addEventListener('click', event => {
      if (typeof window.navigate === 'function') {
        event.preventDefault();
        window.navigate('login');
      }
    });
  }
  if (!S || !document.querySelector('#slidegen-container')) return;
  if (consumeSlideBridge()) {
    render();
    return;
  }
  if (_pendingBridgeNotice) {
    const notice = _pendingBridgeNotice;
    _pendingBridgeNotice = '';
    showToast(notice, 'success');
    save();
  }
  const kelasSelect = document.querySelector('#sg-brief-form [name="jenjangKelas"]');
  if (kelasSelect && S.config.jenjangKelas) kelasSelect.value = S.config.jenjangKelas;
  const semesterSelect = document.querySelector('#sg-brief-form [name="semester"]');
  if (semesterSelect && S.config.semester) semesterSelect.value = String(S.config.semester);
  const subjectSelect = document.querySelector('#sg-brief-form [name="mataPelajaran"]');
  if (subjectSelect) {
    const subject = canonicalSlideSubject(S.config.mataPelajaran);
    const availableSubjects = getSlideSubjects();
    subjectSelect.value = availableSubjects.includes(subject) ? subject : defaultSubjectForKelas(S.config.jenjangKelas);
  }
  document.querySelector('.ss-slide-strip')?.setAttribute('role', 'group');
  if (syncClient?.conflict) showConflictActions();
  if (S.view === 'editor') loadTeacherReview();
  const on = (id, handler) => document.querySelector(`#${id}`)?.addEventListener('click', handler);
  on('sg-server-drafts', openServerDrafts);
  on('sg-history', () => openArchiveDrawer({ module: 'slide', moduleName: 'Slide', onSelect: item => {
    const content = item.content || {};
    const rawDeck = content.deck || content;
    const rawSlides = Array.isArray(rawDeck?.slides) ? rawDeck.slides : [];
    let strippedCount = Number(rawDeck?.meta?.archivedPhotosStripped || content.meta?.archivedPhotosStripped || 0);
    const deck = normalizeDeck(rawDeck, item.title);
    if (!deck.slides.length) return showToast('Riwayat ini tidak mempunyai slide yang dapat dibuka.', 'error');
    rawSlides.forEach((rawSlide, idx) => {
      if (rawSlide?.image && !rawSlide.image.url && deck.slides[idx]) {
        if (!rawDeck?.meta?.archivedPhotosStripped) strippedCount++;
        if (!deck.slides[idx].imageQuery) {
          deck.slides[idx].imageQuery = rawSlide.imageQuery || rawSlide.image.alt || deck.slides[idx].title || '';
        }
      }
    });
    if (owner() && !preserveCurrentDraft()) return;
    S.serverDocumentId = createDraftDocumentId(); S.serverRevision = 0; S.deck = deck; S.template = resolveTemplateId(content.template); S.config = materialConfig({ ...S.config, ...item.inputData, ...content.config }); S.outline = content.outline || []; S.index = 0; S.view = 'editor'; initializeSyncClient(); save(); render();
    if (strippedCount > 0) {
      showToast(`${strippedCount} foto AI pada arsip ini tidak tersimpan karena batas penyimpanan browser. Kata kunci gambar disiapkan sebagai fallback.`, 'warning');
    }
    queueMicrotask(() => document.querySelector('#sg-open-presenter')?.focus());
  } }));
  on('sg-new', async () => {
    const agreed = await askConfirm('Mulai presentasi baru? Draf saat ini tetap tersimpan sebagai draf terpisah.', 'Presentasi Baru');
    if (!agreed) return;
    if (owner()) preserveCurrentDraft();
    clearTimeout(timer);
    S = initial();
    S.serverDocumentId = createDraftDocumentId();
    initializeSyncClient();
    save();
    render();
  });
  document.querySelector('#sg-brief-form')?.addEventListener('submit', event => { event.preventDefault(); outline(); });
  document.querySelector('#sg-brief-form')?.addEventListener('input', readBriefChange);
  on('sg-direct-generate', async () => { if (!readBrief()) return; await generate(); });
  on('sg-aside-direct-generate', async () => { if (!readBrief()) return; await generate(); });
  document.querySelector('#sg-theme-select')?.addEventListener('change', event => {
    S.template = event.target.value;
    changed();
    render();
  });
  document.querySelectorAll('[data-brief-template]').forEach(chip => chip.addEventListener('click', () => {
    S.template = chip.dataset.briefTemplate || chip.value;
    changed();
    render();
  }));
  on('sg-back', () => { S.view = 'brief'; render(); });
  on('sg-edit-outline', () => { S.view = 'outline'; render(); });
  on('sg-back-to-design', () => { S.view = 'templates'; render(); });
  document.querySelector('#sg-outline-form')?.addEventListener('submit', event => { event.preventDefault(); const form = event.currentTarget; if (!form.reportValidity()) return; S.outline = [...form.querySelectorAll('[data-outline]')].map((row, i) => ({ index: i + 1, title: row.querySelector('[name=title]').value, layout: row.querySelector('[name=layout]').value, focus: row.querySelector('[name=focus]').value, visualConcept: row.querySelector('[name=visualConcept]').value })); S.view = 'templates'; changed(); render(); });
  document.querySelectorAll('[data-template]').forEach(button => button.addEventListener('click', () => { S.template = button.dataset.template; if (S.deck.slides.length) { S.view = 'editor'; save(); render(); } else { document.querySelectorAll('[data-template]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); document.querySelector('#sg-design-summary').textContent = `${S.config.slideCount} slide • ${getTemplate(S.template).name}`; changed(); } }));
  document.querySelector('#sg-model-select')?.addEventListener('change', event => { S.config.aiProvider = event.target.value; S.ready = !!S.config.aiProvider; changed(); actionsReady(); });
  on('sg-reload-model', models); if (document.querySelector('#sg-model-select')) models(); actionsReady();
  on('sg-generate', generate); on('sg-revise', revise); on('sg-prev', () => move(-1)); on('sg-next', () => move(1)); on('sg-reveal', () => { S.reveal = !S.reveal; render(); });
  on('sg-change-design', () => { S.view = 'templates'; render(); });
  document.querySelectorAll('[data-slide]').forEach(button => button.addEventListener('click', () => { S.index = Number(button.dataset.slide); S.reveal = false; changed(); render(); }));
  document.querySelectorAll('[data-field]').forEach(input => input.addEventListener('input', event => updateField(input.dataset.field, event.target.value)));
  document.querySelector('#sg-layout-select')?.addEventListener('change', event => { S.deck.slides[S.index].layout = event.target.value; changed(); render(); });
  document.querySelector('#sg-visual-type')?.addEventListener('change', event => { const type = event.target.value; S.deck.slides[S.index].visual = type ? { type, label: '', numerator: 1, denominator: 4, min: 0, max: 10, value: 3, nodes: [{ label: '' }, { label: '' }] } : undefined; changed(); render(); });
  on('sg-remove-image', () => { delete S.deck.slides[S.index].image; delete S.deck.slides[S.index].svgStimulus; changed(); render(); });
  const svgPanel = document.querySelector('#sg-catalog-svg-panel');
  if (svgPanel) {
    const renderCatalogParams = (type, currentParams = {}) => {
      const box = document.querySelector('#sg-catalog-svg-params');
      if (!box || !_slideVisualCatalog) return;
      const item = _slideVisualCatalog.find(c => c.id === type);
      const defaults = item?.defaultParams && typeof item.defaultParams === 'object' ? item.defaultParams : {};
      const entries = Object.entries(defaults).filter(([, v]) => ['number', 'string', 'boolean'].includes(typeof v) || Array.isArray(v)).slice(0, 6);
      if (!entries.length) {
        box.innerHTML = '<small style="color:var(--ss-muted,var(--color-text-secondary,#64748b));font-size:11px">Diagram siap dipasang langsung ke slide.</small>';
        return;
      }
      box.innerHTML = entries.map(([k, defVal]) => {
        const cur = currentParams[k] !== undefined ? currentParams[k] : defVal;
        const valStr = Array.isArray(cur) ? cur.map(x => typeof x === 'object' ? JSON.stringify(x) : x).join(', ') : String(cur ?? '');
        const isNum = typeof defVal === 'number';
        return `<label style="font-size:11px;margin:0">${esc(k)}<input data-svg-param="${esc(k)}" data-svg-kind="${Array.isArray(defVal) ? 'array' : typeof defVal}" type="${isNum ? 'number' : 'text'}" value="${esc(valStr)}" style="font-size:12px;padding:4px 8px;margin-top:2px"></label>`;
      }).join('');
    };
    const populateCatalogOptions = (query = '') => {
      const sel = document.querySelector('#sg-catalog-svg-select');
      if (!sel || !_slideVisualCatalog) return;
      const activeType = sel.value || S.deck.slides[S.index]?.image?.svgSpec?.type || '';
      const q = query.trim().toLowerCase();
      const filtered = _slideVisualCatalog.filter(item => !q || `${item.id} ${item.label} ${item.category} ${(item.keywords || []).join(' ')}`.toLowerCase().includes(q));
      sel.innerHTML = filtered.length
        ? filtered.map(item => `<option value="${esc(item.id)}"${selected(item.id, activeType)}>[${esc(item.category)}] ${esc(item.label)}</option>`).join('')
        : '<option value="">Tidak ada diagram yang cocok</option>';
      renderCatalogParams(sel.value, S.deck.slides[S.index]?.image?.svgSpec?.type === sel.value ? (S.deck.slides[S.index]?.image?.svgSpec?.params || {}) : {});
    };
    svgPanel.addEventListener('toggle', async () => {
      if (!svgPanel.open) return;
      if (!_slideVisualCatalog) {
        try {
          const res = await api('/kisi/visual-catalog');
          _slideVisualCatalog = Array.isArray(res?.data) ? res.data : [];
        } catch {
          showToast('Katalog diagram SVG belum dapat dimuat.', 'warning');
          return;
        }
      }
      populateCatalogOptions(document.querySelector('#sg-catalog-svg-search')?.value || '');
    });
    document.querySelector('#sg-catalog-svg-search')?.addEventListener('input', e => populateCatalogOptions(e.target.value));
    document.querySelector('#sg-catalog-svg-select')?.addEventListener('change', e => renderCatalogParams(e.target.value, {}));
    on('sg-apply-catalog-svg', async () => {
      const type = document.querySelector('#sg-catalog-svg-select')?.value;
      if (!type) return showToast('Pilih jenis diagram SVG terlebih dahulu.', 'info');
      const params = {};
      document.querySelectorAll('#sg-catalog-svg-params [data-svg-param]').forEach(inp => {
        const key = inp.dataset.svgParam;
        const kind = inp.dataset.svgKind;
        if (kind === 'number') params[key] = Number(inp.value);
        else if (kind === 'boolean') params[key] = inp.value === 'true' || inp.value === '1';
        else if (kind === 'array') params[key] = inp.value.split(',').map(s => s.trim()).filter(Boolean).map(s => Number.isFinite(Number(s)) ? Number(s) : s);
        else params[key] = inp.value;
      });
      try {
        const res = await api('/kisi/visual-render', { method: 'POST', body: { type, params } });
        if (!res?.data?.dataUri) throw new Error('Gagal merender diagram SVG.');
        const curSlide = S.deck.slides[S.index];
        curSlide.image = {
          url: res.data.dataUri,
          alt: res.data.title || curSlide.title,
          creditName: 'Examplate Visual Engine (SVG SD)',
          source: 'Examplate Visual Engine',
          svgSpec: { type, params }
        };
        delete curSlide.visual;
        if (!['imageText', 'content', 'quiz', 'summary'].includes(curSlide.layout)) curSlide.layout = 'imageText';
        changed();
        render();
        showToast(`Diagram "${res.data.title}" dipasang ke slide.`, 'success');
      } catch (err) {
        showToast(err.message || 'Gagal memasang diagram SVG.', 'error');
      }
    });
  }
  [['sg-move-left', -1], ['sg-move-right', 1]].forEach(([id, delta]) => on(id, () => { const target = S.index + delta;[S.deck.slides[S.index], S.deck.slides[target]] = [S.deck.slides[target], S.deck.slides[S.index]]; S.index = target; changed(); render(); }));
  on('sg-add-slide', () => { S.deck.slides.splice(S.index + 1, 0, normalizeSlide({ title: 'Gagasan baru', content: [], layout: 'content' })); S.index++; changed(); render(); });
  on('sg-delete-slide', () => { S.deck.slides.splice(S.index, 1); S.index = Math.min(S.index, S.deck.slides.length - 1); changed(); render(); });
  on('sg-save-archive', () => {
    save();
    const saved = archiveDeck(S.deck, S.config, S.template, S.outline, { notify: false });
    if (!saved) {
      showToast('Riwayat belum tersimpan. Unduh hasil untuk menyimpan salinan.', 'error');
    } else if (saved.strippedPhotos > 0) {
      showToast(`Slide disimpan ke Riwayat tanpa ${saved.strippedPhotos} foto AI karena batas penyimpanan browser. Unduh PPTX/HTML untuk menyimpan foto penuh.`, 'warning');
    } else {
      showToast('Versi slide disimpan ke Riwayat perangkat ini.', 'success');
    }
  });
  on('sg-save-checkpoint', async () => { try { await flushAndCheckpoint(); showToast('Checkpoint server berhasil disimpan.', 'success'); } catch (error) { showToast(error.message || 'Checkpoint belum tersimpan.', 'error'); } });
  document.querySelectorAll('[data-teacher-review-action]').forEach(button => button.addEventListener('click', () => performTeacherReview(button.dataset.teacherReviewAction)));
  on('sg-review-history', openTeacherReviewHistory);
  on('sg-open-presenter', presenter);
  on('sg-export-pptx', async event => { const button = event.currentTarget; button.disabled = true; try { await exportPptx(S.deck, S.template, S.config); showToast('PPTX siap diunduh. Jawaban dan pembahasan tersedia dalam catatan guru.', 'success'); } catch (error) { showToast(error.message, 'error'); } finally { button.disabled = false; } });
  on('sg-export-html', async event => { const button = event.currentTarget; button.disabled = true; try { const html = await htmlPresentation(S.deck, S.template, S.config); download(html, `${safeName(S.deck.title)}.html`, 'text/html;charset=utf-8'); showToast('HTML offline siap diunduh.', 'success'); } catch (error) { showToast(error.message, 'error'); } finally { button.disabled = false; } });
}
