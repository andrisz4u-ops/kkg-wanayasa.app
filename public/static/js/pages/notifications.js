import { api } from '../api.js';
import { state } from '../state.js';
import { showToast, escapeHtml, formatDateTime } from '../utils.js';
import { fetchUnreadCount } from '../notifications.js';
import { renderLoadingLines } from '../ui-load-state.js';

function sanitizeNotificationLink(link) {
    if (!link || typeof link !== 'string') return '';
    const trimmed = link.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return '';
}

export async function renderNotifications() {
    return `
    <div class="max-w-4xl mx-auto py-8 px-4 fade-in">
        <div class="flex justify-between items-center mb-6">
            <h1 class="text-2xl font-bold text-gray-800 flex items-center gap-2">
                <i class="fas fa-bell text-yellow-500"></i> Notifikasi
            </h1>
            <button id="btn-mark-all-read" disabled onclick="markAllReadAndRefresh()" class="btn btn-sm btn-secondary">
                <i class="fas fa-check-double mr-2"></i>Tandai Semua Dibaca
            </button>
        </div>

        <div class="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div id="notifications-page-list" class="divide-y divide-gray-100">
                ${renderLoadingLines('Memuat notifikasi')}
            </div>

            <div id="notifications-page-footer" class="notification-footer hidden bg-gray-50 px-6 py-4 border-t border-gray-200 flex justify-center">
                 <button type="button" id="btn-load-more" class="text-sm text-blue-600 font-medium hover:text-blue-800 disabled:opacity-50">
                    Muat Lebih Banyak
                 </button>
            </div>
        </div>
    </div>
  `;
}

// Global functions need to be exposed because render returns HTML string with onclicks
window.loadPageNotifications = async function (offset = 0, append = false) {
    const list = document.getElementById('notifications-page-list');
    const loadMoreBtn = document.getElementById('btn-load-more');

    if (!list) return;

    try {
        const res = await api(`/notifications?limit=20&offset=${offset}`);
        const notifications = res.data.notifications || [];
        const unreadTotal = Number(res.data.unreadCount ?? res.data.unread_count ?? 0);
        const markAll = document.getElementById('btn-mark-all-read');
        if (markAll) markAll.disabled = !(unreadTotal > 0 || notifications.some(n => !n.is_read));
        document.getElementById('notifications-page-footer')?.classList.toggle('hidden', notifications.length < 20);

        if (notifications.length === 0 && !append) {
            list.innerHTML = `
                <div class="flex flex-col items-center justify-center py-16 text-center">
                    <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                        <i class="far fa-bell-slash text-2xl text-gray-400"></i>
                    </div>
                    <h2 class="text-lg font-medium text-gray-900">Tidak ada notifikasi</h2>
                    <p class="text-gray-500 max-w-sm mt-1">Anda belum memiliki notifikasi apapun saat ini.</p>
                </div>
            `;
            loadMoreBtn?.classList.add('hidden');
            return;
        }

        if (loadMoreBtn) {
            if (notifications.length < 20) {
                loadMoreBtn.classList.add('hidden');
            } else {
                loadMoreBtn.classList.remove('hidden');
                loadMoreBtn.onclick = () => window.loadPageNotifications(offset + 20, true);
            }
        }

        const html = notifications.map(n => {
            const iconMap = {
                info: 'text-blue-500 bg-blue-50 fa-info-circle',
                success: 'text-green-500 bg-green-50 fa-check-circle',
                warning: 'text-yellow-500 bg-yellow-50 fa-exclamation-triangle',
                error: 'text-red-500 bg-red-50 fa-exclamation-circle'
            };
            const iconClass = iconMap[n.type] || iconMap.info;
            const safeLink = sanitizeNotificationLink(n.link);

            return `
                <div class="p-4 hover:bg-gray-50 transition-colors ${n.is_read ? '' : 'notification-unread bg-blue-50/40 relative'} group">
                    <div class="flex gap-4">
                        <div class="flex-shrink-0 mt-1">
                            <div class="w-10 h-10 rounded-full flex items-center justify-center ${iconClass.split(' ').slice(1).join(' ')}">
                                <i class="fas ${iconClass.split(' ')[2]} text-lg ${iconClass.split(' ')[0]}"></i>
                            </div>
                        </div>
                        <div class="flex-1 min-w-0">
                            <div class="flex justify-between items-start">
                                <h2 class="text-sm font-bold text-gray-900 ${n.is_read ? '' : 'text-blue-800'}">${escapeHtml(n.title)}</h2>
                                <span class="text-xs text-gray-500 whitespace-nowrap ml-2">${formatTime(n.created_at)}</span>
                            </div>
                            <p class="text-sm text-gray-600 mt-1 whitespace-pre-wrap">${escapeHtml(n.message)}</p>

                            <div class="mt-3 flex gap-3 items-center">
                                ${safeLink ? `
                                    <a href="${escapeHtml(safeLink)}" data-notif-id="${Number(n.id)}" data-notif-link="${escapeHtml(safeLink)}" onclick="handlePageNotificationClick(Number(this.dataset.notifId), this.dataset.notifLink); return false;" class="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1">
                                        Lihat Detail <i class="fas fa-arrow-right"></i>
                                    </a>
                                ` : ''}
                                ${!n.is_read ? `
                                    <button type="button" onclick="markAsRead(${Number(n.id)})" class="text-xs text-gray-500 hover:text-gray-700">Tandai dibaca</button>
                                ` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        if (append) {
            list.insertAdjacentHTML('beforeend', html);
        } else {
            list.innerHTML = html;
        }

    } catch (e) {
        console.error(e);
        if (!append) list.innerHTML = `<div class="p-8 text-center text-red-500">Gagal memuat notifikasi</div>`;
    }
};

window.markAllReadAndRefresh = async function () {
    try {
        await api('/notifications/read-all', { method: 'PUT' });
        showToast('Semua notifikasi ditandai dibaca', 'success');
        fetchUnreadCount();
        window.loadPageNotifications();
    } catch (e) {
        showToast(e.message, 'error');
    }
};

window.markAsRead = async function (id) {
    try {
        await api(`/notifications/${Number(id)}/read`, { method: 'PUT' });
        fetchUnreadCount();
        window.loadPageNotifications();
    } catch (e) {
        console.error(e);
    }
};

window.handlePageNotificationClick = async function (id, link) {
    await window.markAsRead(id);
    const safeLink = sanitizeNotificationLink(link);
    if (!safeLink) return;
    if (safeLink.startsWith('/')) {
        const cleanPage = safeLink.replace(/^\/+/, '').split(/[?#]/)[0] || 'home';
        if (typeof window.navigate === 'function') {
            window.navigate(cleanPage);
        } else {
            window.location.assign(safeLink);
        }
    } else {
        window.open(safeLink, '_blank', 'noopener,noreferrer');
    }
};

function formatTime(dateStr) {
    return formatDateTime(dateStr);
}

export function initNotifications() {
    if (document.getElementById('notifications-page-list')) {
        window.loadPageNotifications();
    }
}
