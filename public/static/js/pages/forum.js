import { api } from '../api.js';
import { state } from '../state.js';
import { formatDateTime, escapeHtml, nl2br, showToast, confirm, debounce } from '../utils.js';
import { navigate } from '../router.js';
import { renderLockedFeature } from '../components.js';
import { renderLoadFailure, renderEmptyState } from '../ui-load-state.js';

const FORUM_CATEGORIES = [
    { value: '', label: 'Semua Kategori' },
    { value: 'umum', label: 'Umum' },
    { value: 'best-practice', label: 'Best Practice' },
    { value: 'kurikulum', label: 'Kurikulum' },
    { value: 'teknologi', label: 'Teknologi' },
    { value: 'tanya-jawab', label: 'Tanya Jawab' },
];

const CATEGORY_LABEL_MAP = Object.fromEntries(
    FORUM_CATEGORIES.filter((c) => c.value).map((c) => [c.value, c.label])
);

let forumSearch = '';
let forumCategory = '';
let activeThreadId = null;
let isCreatingThread = false;
let isReplyingThread = false;
let latestListRequestId = 0;
const pendingThreadActions = new Set();

function getEffectiveRole(user) {
    return String(user?.role_extended || user?.role_label || user?.role || '').trim().toLowerCase();
}

function isForumAdmin(user = state.user) {
    if (!user) return false;
    const effectiveRole = getEffectiveRole(user);
    const baseRole = String(user?.role || '').trim().toLowerCase();
    return ['super_admin', 'admin'].includes(effectiveRole) || ['super_admin', 'admin'].includes(baseRole);
}

function canDeleteThread(thread, user = state.user) {
    if (!user || !thread) return false;
    return Number(thread.user_id) === Number(user.id) || isForumAdmin(user);
}

function getCategoryLabel(value) {
    const key = String(value || '').trim().toLowerCase();
    return CATEGORY_LABEL_MAP[key] || value || 'Umum';
}

function buildThreadsQueryPath(search = forumSearch, kategori = forumCategory) {
    const params = new URLSearchParams();
    const cleanSearch = String(search || '').trim();
    const cleanKategori = String(kategori || '').trim();
    if (cleanSearch) params.set('search', cleanSearch);
    if (cleanKategori) params.set('kategori', cleanKategori);
    const qs = params.toString();
    return `/forum/threads${qs ? `?${qs}` : ''}`;
}

function renderThreadActionButtons(thread) {
    const threadId = Number(thread.id);
    const canPin = isForumAdmin();
    const canDelete = canDeleteThread(thread);
    if (!canPin && !canDelete) return '';

    const isPinned = Boolean(thread.is_pinned);
    return `
      <div class="flex items-center gap-1.5 flex-shrink-0">
        ${canPin ? `
          <button
            type="button"
            data-forum-action="pin"
            data-thread-id="${threadId}"
            title="${isPinned ? 'Lepas sematan topik' : 'Sematkan topik di atas'}"
            aria-label="${isPinned ? 'Lepas sematan topik' : 'Sematkan topik'}"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              isPinned
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-700 hover:text-teal-700 dark:hover:text-teal-300'
            }"
          >
            <i class="fas fa-thumbtack text-[11px]" aria-hidden="true"></i>
            <span>${isPinned ? 'Lepas Pin' : 'Pin'}</span>
          </button>
        ` : ''}
        ${canDelete ? `
          <button
            type="button"
            data-forum-action="delete"
            data-thread-id="${threadId}"
            title="Hapus topik diskusi"
            aria-label="Hapus topik diskusi"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
          >
            <i class="fas fa-trash-alt text-[11px]" aria-hidden="true"></i>
            <span>Hapus</span>
          </button>
        ` : ''}
      </div>
    `;
}

function renderThreadCard(t) {
    const threadId = Number(t.id);
    const rawBody = String(t.isi || '');
    const snippet = rawBody.length > 160 ? `${rawBody.substring(0, 160).trim()}...` : rawBody;
    const isPinned = Boolean(t.is_pinned);

    return `
      <article class="fs-collection-item bg-white dark:bg-slate-800/90 rounded-xl p-5 border border-slate-200 dark:border-slate-700 hover:border-teal-300 dark:hover:border-teal-600 transition shadow-sm" data-thread-card="${threadId}">
        <div class="flex items-start gap-4">
          <div class="w-10 h-10 bg-teal-50 dark:bg-teal-950/50 border border-teal-100 dark:border-teal-900/60 rounded-full flex items-center justify-center flex-shrink-0">
            <i class="fas fa-comment-dots text-teal-600 dark:text-teal-400" aria-hidden="true"></i>
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-1.5">
              <div class="flex flex-wrap items-center gap-2">
                ${isPinned ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold rounded-full"><i class="fas fa-thumbtack text-[10px]" aria-hidden="true"></i>Disematkan</span>' : ''}
                ${t.kategori ? `<span class="px-2.5 py-0.5 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70 text-xs font-medium rounded-full">${escapeHtml(getCategoryLabel(t.kategori))}</span>` : ''}
              </div>
              ${renderThreadActionButtons(t)}
            </div>
            <h3 class="font-bold text-slate-800 dark:text-slate-100">
              <button type="button" data-forum-action="view" data-thread-id="${threadId}" class="fw-thread-title text-left hover:text-teal-700 dark:hover:text-teal-300 transition cursor-pointer">${escapeHtml(t.judul)}</button>
            </h3>
            <p class="text-sm text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">${escapeHtml(snippet)}</p>
            <div class="flex flex-wrap items-center gap-4 mt-3 text-xs text-slate-500 dark:text-slate-400">
              <span><i class="fas fa-user mr-1 text-slate-400 dark:text-slate-500" aria-hidden="true"></i>${escapeHtml(t.author_name || '-')}</span>
              <span><i class="fas fa-clock mr-1 text-slate-400 dark:text-slate-500" aria-hidden="true"></i>${formatDateTime(t.created_at)}</span>
              <span><i class="fas fa-reply mr-1 text-slate-400 dark:text-slate-500" aria-hidden="true"></i>${Number(t.reply_count) || 0} balasan</span>
            </div>
          </div>
        </div>
      </article>
    `;
}

function renderThreadListMarkup(threads, loadFailed) {
    if (loadFailed) {
        return renderLoadFailure('Forum belum dapat dimuat', 'forum');
    }
    if (Array.isArray(threads) && threads.length > 0) {
        return threads.map(renderThreadCard).join('');
    }
    const hasFilter = Boolean(forumSearch.trim() || forumCategory);
    if (hasFilter) {
        return `
          <div class="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center">
            <div class="w-12 h-12 mx-auto mb-3 rounded-full bg-slate-100 dark:bg-slate-700/70 flex items-center justify-center text-slate-500 dark:text-slate-300">
              <i class="fas fa-search text-lg" aria-hidden="true"></i>
            </div>
            <h3 class="font-bold text-slate-800 dark:text-slate-100 text-base">Topik tidak ditemukan</h3>
            <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">Coba kata kunci lain atau ubah filter kategori diskusi.</p>
            <button type="button" data-forum-action="clear-filters" class="mt-4 px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition cursor-pointer">
              Tampilkan Semua Topik
            </button>
          </div>
        `;
    }
    return renderEmptyState('Mulai percakapan pertama', 'Bagikan pengalaman mengajar atau pertanyaan melalui Topik Baru.');
}

function updateFilterResetButton() {
    const clearBtn = document.getElementById('forum-clear-filters-btn');
    if (!clearBtn) return;
    const hasFilter = Boolean(forumSearch.trim() || forumCategory);
    clearBtn.classList.toggle('hidden', !hasFilter);
}

async function refreshForumThreads() {
    const listEl = document.getElementById('thread-list');
    if (!listEl) return;

    const reqId = ++latestListRequestId;
    updateFilterResetButton();

    try {
        const res = await api(buildThreadsQueryPath());
        if (reqId !== latestListRequestId) return;
        const threads = Array.isArray(res?.data) ? res.data : [];
        listEl.innerHTML = renderThreadListMarkup(threads, false);
    } catch (err) {
        if (reqId !== latestListRequestId) return;
        listEl.innerHTML = renderThreadListMarkup([], true);
        showToast(err?.message || 'Gagal memuat daftar diskusi', 'error');
    }
}

const debouncedForumSearch = debounce(() => {
    refreshForumThreads();
}, 300);

function ensureForumDelegatedEvents() {
    if (window.__forumDelegatedBound) return;
    window.__forumDelegatedBound = true;

    document.addEventListener('click', (event) => {
        const target = event.target instanceof Element ? event.target.closest('#forum-page-root [data-forum-action]') : null;
        if (!target) return;

        const action = target.getAttribute('data-forum-action');
        const threadId = Number(target.getAttribute('data-thread-id'));

        if (action === 'new') {
            window.showNewThread();
        } else if (action === 'close-new') {
            window.closeNewThread();
        } else if (action === 'close-detail') {
            activeThreadId = null;
            document.getElementById('thread-detail')?.classList.add('hidden');
        } else if (action === 'clear-filters') {
            forumSearch = '';
            forumCategory = '';
            const searchEl = document.getElementById('forum-search-input');
            const catEl = document.getElementById('forum-category-filter');
            if (searchEl) searchEl.value = '';
            if (catEl) catEl.value = '';
            refreshForumThreads();
        } else if (action === 'view' && Number.isFinite(threadId) && threadId > 0) {
            window.viewThread(threadId);
        } else if (action === 'pin' && Number.isFinite(threadId) && threadId > 0) {
            window.togglePinThread(threadId, target);
        } else if (action === 'delete' && Number.isFinite(threadId) && threadId > 0) {
            window.deleteThread(threadId, target);
        } else if (action === 'login') {
            navigate('login');
        }
    });

    document.addEventListener('input', (event) => {
        const el = event.target instanceof Element ? event.target.closest('#forum-search-input') : null;
        if (!el) return;
        forumSearch = el.value || '';
        updateFilterResetButton();
        debouncedForumSearch();
    });

    document.addEventListener('change', (event) => {
        const el = event.target instanceof Element ? event.target.closest('#forum-category-filter') : null;
        if (!el) return;
        forumCategory = el.value || '';
        refreshForumThreads();
    });

    document.addEventListener('submit', (event) => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement)) return;
        if (form.id === 'forum-create-form') {
            window.createThread(event);
        } else if (form.id === 'forum-reply-form') {
            const threadId = Number(form.getAttribute('data-thread-id'));
            if (Number.isFinite(threadId) && threadId > 0) {
                window.replyThread(event, threadId);
            }
        }
    });
}

export async function renderForum() {
    if (!state.user) {
        return renderLockedFeature(
            'Forum Diskusi',
            'Forum diskusi internal KKG hanya dapat dibaca dan diikuti oleh pendidik yang telah masuk akun.'
        );
    }

    ensureForumDelegatedEvents();

    forumSearch = '';
    forumCategory = '';
    activeThreadId = null;

    let threads = [];
    let loadFailed = false;
    try {
        const res = await api(buildThreadsQueryPath());
        threads = Array.isArray(res?.data) ? res.data : [];
    } catch (e) {
        loadFailed = true;
    }

    return `
  <div id="forum-page-root" class="fade-in max-w-4xl mx-auto py-8 px-4">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-slate-800 dark:text-slate-100"><i class="fas fa-comments text-teal-600 dark:text-teal-400 mr-2" aria-hidden="true"></i>Forum Diskusi</h1>
        <p class="text-slate-500 dark:text-slate-400 text-sm mt-1">Ruang diskusi dan sharing praktik baik antar pendidik</p>
      </div>
      ${state.user ? `<button type="button" id="new-thread-trigger" data-forum-action="new" class="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-medium transition shadow-sm cursor-pointer"><i class="fas fa-plus mr-1.5" aria-hidden="true"></i>Topik Baru</button>` : ''}
    </div>

    <div id="forum-filter-bar" class="mb-6 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
      <div class="relative flex-1">
        <i class="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-sm" aria-hidden="true"></i>
        <input
          id="forum-search-input"
          type="search"
          value="${escapeHtml(forumSearch)}"
          placeholder="Cari judul atau isi diskusi..."
          aria-label="Cari topik diskusi"
          class="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition"
        >
      </div>
      <div class="flex items-center gap-2 sm:w-auto">
        <select
          id="forum-category-filter"
          aria-label="Filter kategori diskusi"
          class="flex-1 sm:w-48 px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition cursor-pointer"
        >
          ${FORUM_CATEGORIES.map((c) => `<option value="${escapeHtml(c.value)}" ${forumCategory === c.value ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
        </select>
        <button
          type="button"
          id="forum-clear-filters-btn"
          data-forum-action="clear-filters"
          class="hidden px-3 py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-600 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition cursor-pointer shrink-0"
        >
          Reset
        </button>
      </div>
    </div>

    <div id="new-thread-modal" class="hidden mb-6"></div>

    <div id="thread-list" class="space-y-4">
      ${renderThreadListMarkup(threads, loadFailed)}
    </div>

    <div id="thread-detail" class="hidden mt-8"></div>
  </div>`;
}

// Global functions (kept exposed for compatibility alongside delegated handlers)
window.refreshForumThreads = refreshForumThreads;

window.showNewThread = function () {
    const container = document.getElementById('new-thread-modal');
    if (!container) return;
    container.classList.remove('hidden');
    container.innerHTML = `
    <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-lg p-6 border border-teal-200 dark:border-teal-800">
      <div class="flex items-center justify-between gap-2 mb-4">
        <h3 class="font-bold text-slate-800 dark:text-slate-100"><i class="fas fa-plus-circle text-teal-600 dark:text-teal-400 mr-2" aria-hidden="true"></i>Buat Topik Baru</h3>
        <button type="button" data-forum-action="close-new" aria-label="Tutup form topik baru" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer">
          <i class="fas fa-times" aria-hidden="true"></i>
        </button>
      </div>
      <form id="forum-create-form">
        <label for="forum-topic-title" class="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Judul topik</label>
        <input id="forum-topic-title" type="text" name="judul" required placeholder="Judul Topik" class="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-xl mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500">
        <label for="forum-topic-category" class="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Kategori</label>
        <select id="forum-topic-category" name="kategori" class="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-xl mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500">
          ${FORUM_CATEGORIES.filter((c) => c.value).map((c) => `<option value="${escapeHtml(c.value)}">${escapeHtml(c.label)}</option>`).join('')}
        </select>
        <label for="forum-topic-body" class="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Isi diskusi</label>
        <textarea id="forum-topic-body" name="isi" required rows="4" placeholder="Tulis isi diskusi Anda..." class="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-xl mb-4 focus:outline-none focus:ring-2 focus:ring-teal-500"></textarea>
        <div class="flex gap-2">
          <button type="submit" id="forum-create-submit-btn" class="px-6 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-lg font-medium transition cursor-pointer">Posting</button>
          <button type="button" data-forum-action="close-new" class="px-6 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg font-medium transition cursor-pointer">Batal</button>
        </div>
      </form>
    </div>`;
    document.getElementById('forum-topic-title')?.focus();
};

window.closeNewThread = function () {
    const modal = document.getElementById('new-thread-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.innerHTML = '';
    }
    document.getElementById('new-thread-trigger')?.focus();
};

window.createThread = async function (e) {
    e.preventDefault();
    if (isCreatingThread) return;

    const form = e.target;
    const submitBtn = form?.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;

    const judul = String(form?.judul?.value || '').trim();
    const isi = String(form?.isi?.value || '').trim();
    const kategori = String(form?.kategori?.value || 'umum').trim();

    if (!judul || !isi) {
        showToast('Judul dan isi diskusi tidak boleh kosong', 'warning');
        return;
    }

    isCreatingThread = true;
    const originalHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1.5" aria-hidden="true"></i>Memposting...';
    }

    try {
        await api('/forum/threads', {
            method: 'POST',
            body: { judul, isi, kategori }
        });
        showToast('Topik berhasil dibuat!', 'success');
        window.closeNewThread();
        await refreshForumThreads();
    } catch (err) {
        showToast(err?.message || 'Gagal membuat topik diskusi', 'error');
    } finally {
        isCreatingThread = false;
        if (submitBtn && submitBtn.isConnected) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalHtml;
        }
    }
};

window.viewThread = async function (id, options = {}) {
    const threadId = Number(id);
    if (!Number.isFinite(threadId) || threadId <= 0) return;

    try {
        const res = await api(`/forum/threads/${threadId}`);
        const { thread, replies } = res.data;
        activeThreadId = Number(thread.id);
        const container = document.getElementById('thread-detail');
        if (!container) return;

        container.classList.remove('hidden');
        container.innerHTML = `
      <div class="bg-white dark:bg-slate-800 rounded-2xl shadow-lg p-6 border border-slate-200 dark:border-slate-700">
        <div class="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div class="flex flex-wrap items-center gap-2">
            ${thread.is_pinned ? '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold rounded-full"><i class="fas fa-thumbtack text-[10px]" aria-hidden="true"></i>Disematkan</span>' : ''}
            ${thread.kategori ? `<span class="px-2.5 py-0.5 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70 text-xs font-medium rounded-full">${escapeHtml(getCategoryLabel(thread.kategori))}</span>` : ''}
          </div>
          <div class="flex items-center gap-2">
            ${renderThreadActionButtons(thread)}
            <button type="button" data-forum-action="close-detail" aria-label="Tutup detail diskusi" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition cursor-pointer">
              <i class="fas fa-times text-base" aria-hidden="true"></i>
            </button>
          </div>
        </div>
        <h2 class="font-bold text-xl text-slate-800 dark:text-slate-100 mb-2">${escapeHtml(thread.judul)}</h2>
        <div class="text-xs text-slate-500 dark:text-slate-400 mb-4 flex flex-wrap items-center gap-3">
          <span><i class="fas fa-user mr-1" aria-hidden="true"></i>${escapeHtml(thread.author_name || '-')}</span>
          <span><i class="fas fa-clock mr-1" aria-hidden="true"></i>${formatDateTime(thread.created_at)}</span>
        </div>
        <div class="bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 rounded-xl p-4 mb-6 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">${nl2br(thread.isi)}</div>
        
        <h3 class="font-bold text-slate-700 dark:text-slate-200 mb-4">Balasan (${Array.isArray(replies) ? replies.length : 0})</h3>
        <div class="space-y-3 mb-6">
          ${(Array.isArray(replies) && replies.length > 0) ? replies.map((r) => `
            <div class="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-4 border-l-4 border-teal-500 dark:border-teal-400">
              <div class="text-xs text-slate-500 dark:text-slate-400 mb-2"><strong class="text-slate-700 dark:text-slate-200">${escapeHtml(r.author_name || '-')}</strong> | ${formatDateTime(r.created_at)}</div>
              <div class="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">${nl2br(r.isi)}</div>
            </div>
          `).join('') : '<p class="text-slate-400 dark:text-slate-500 text-sm">Belum ada balasan.</p>'}
        </div>

        ${state.user ? `
          <form id="forum-reply-form" data-thread-id="${Number(thread.id)}" class="border-t border-slate-200 dark:border-slate-700 pt-4">
            <label for="forum-reply-body" class="sr-only">Tulis balasan Anda</label>
            <textarea id="forum-reply-body" name="isi" required rows="3" placeholder="Tulis balasan Anda..." class="w-full px-4 py-3 border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-xl mb-3 focus:outline-none focus:ring-2 focus:ring-teal-500"></textarea>
            <button type="submit" id="forum-reply-submit-btn" class="px-6 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-lg font-medium transition cursor-pointer"><i class="fas fa-reply mr-1.5" aria-hidden="true"></i>Balas</button>
          </form>
        ` : '<p class="text-sm text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-700 pt-4"><button type="button" data-forum-action="login" class="text-teal-600 dark:text-teal-400 underline font-medium cursor-pointer">Login</button> untuk membalas.</p>'}
      </div>`;

        if (options.scroll !== false) {
            container.scrollIntoView({ behavior: 'smooth' });
        }
    } catch (err) {
        showToast(err?.message || 'Gagal memuat detail topik', 'error');
    }
};

window.replyThread = async function (e, threadId) {
    e.preventDefault();
    if (isReplyingThread) return;

    const id = Number(threadId);
    if (!Number.isFinite(id) || id <= 0) return;

    const form = e.target;
    const submitBtn = form?.querySelector('button[type="submit"]');
    if (submitBtn?.disabled) return;

    const isi = String(form?.isi?.value || '').trim();
    if (!isi) {
        showToast('Isi balasan tidak boleh kosong', 'warning');
        return;
    }

    isReplyingThread = true;
    const originalHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1.5" aria-hidden="true"></i>Mengirim...';
    }

    try {
        await api(`/forum/threads/${id}/reply`, {
            method: 'POST',
            body: { isi }
        });
        showToast('Balasan berhasil dikirim!', 'success');
        await Promise.all([
            window.viewThread(id, { scroll: false }),
            refreshForumThreads(),
        ]);
    } catch (err) {
        showToast(err?.message || 'Gagal mengirim balasan', 'error');
    } finally {
        isReplyingThread = false;
        if (submitBtn && submitBtn.isConnected) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalHtml;
        }
    }
};

window.togglePinThread = async function (threadId, triggerBtn = null) {
    const id = Number(threadId);
    if (!Number.isFinite(id) || id <= 0) return;
    if (!isForumAdmin()) {
        showToast('Hanya admin yang dapat menyematkan topik', 'error');
        return;
    }

    const lockKey = `pin:${id}`;
    if (pendingThreadActions.has(lockKey)) return;
    pendingThreadActions.add(lockKey);
    if (triggerBtn) triggerBtn.disabled = true;

    try {
        const res = await api(`/forum/threads/${id}/pin`, { method: 'PUT' });
        const pinned = Boolean(res?.data?.is_pinned);
        showToast(res?.message || (pinned ? 'Topik berhasil disematkan' : 'Sematan topik dilepas'), 'success');
        await refreshForumThreads();
        if (activeThreadId === id) {
            await window.viewThread(id, { scroll: false });
        }
    } catch (err) {
        showToast(err?.message || 'Gagal mengubah status pin topik', 'error');
    } finally {
        pendingThreadActions.delete(lockKey);
        if (triggerBtn && triggerBtn.isConnected) triggerBtn.disabled = false;
    }
};

window.deleteThread = async function (threadId, triggerBtn = null) {
    const id = Number(threadId);
    if (!Number.isFinite(id) || id <= 0) return;

    const lockKey = `delete:${id}`;
    if (pendingThreadActions.has(lockKey)) return;

    const confirmed = await confirm(
        'Topik diskusi beserta seluruh balasannya akan dihapus permanen. Lanjutkan?',
        'Hapus Topik Diskusi'
    );
    if (!confirmed) return;

    pendingThreadActions.add(lockKey);
    if (triggerBtn) triggerBtn.disabled = true;

    try {
        await api(`/forum/threads/${id}`, { method: 'DELETE' });
        showToast('Topik diskusi berhasil dihapus', 'success');
        if (activeThreadId === id) {
            activeThreadId = null;
            const detailEl = document.getElementById('thread-detail');
            if (detailEl) {
                detailEl.classList.add('hidden');
                detailEl.innerHTML = '';
            }
        }
        await refreshForumThreads();
    } catch (err) {
        showToast(err?.message || 'Gagal menghapus topik diskusi', 'error');
    } finally {
        pendingThreadActions.delete(lockKey);
        if (triggerBtn && triggerBtn.isConnected) triggerBtn.disabled = false;
    }
};
