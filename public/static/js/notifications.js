import { api } from './api.js';
import { state } from './state.js';
import { showToast, escapeHtml, formatRelativeTime } from './utils.js';

function sanitizeNotificationLink(link) {
    if (!link || typeof link !== 'string') return '';
    const trimmed = link.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return '';
}

// Fetch unread notification count
export async function fetchUnreadCount() {
    if (!state.user) return;
    try {
        const res = await api('/notifications/unread-count');
        if (res.success) {
            state.unreadNotifications = res.data.count;
            updateNotificationBadge();
        }
    } catch (e) {
        console.error('Failed to fetch unread notifications:', e);
    }
}

// Update the badge in the UI
function updateNotificationBadge() {
    const badge = document.getElementById('notification-badge');
    if (badge) {
        if (state.unreadNotifications > 0) {
            badge.textContent = state.unreadNotifications > 99 ? '99+' : state.unreadNotifications;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    // Notify other components (e.g. sidebar)
    document.dispatchEvent(new CustomEvent('notifications-updated'));
}

// Render the bell button HTML
export function renderNotificationBell() {
    if (!state.user) return '';

    return `
    <div class="relative group">
        <button type="button" aria-label="Buka notifikasi" onclick="toggleNotifications()" class="p-2 rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-primary-600 transition-colors relative">
            <i class="fas fa-bell text-xl" aria-hidden="true"></i>
            <span id="notification-badge" class="absolute top-1 right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] h-[18px] flex items-center justify-center border-2 border-[var(--color-bg-elevated)] ${state.unreadNotifications > 0 ? '' : 'hidden'}">
                ${state.unreadNotifications > 99 ? '99+' : state.unreadNotifications}
            </span>
        </button>

        <!-- Dropdown Menu -->
        <div id="notification-dropdown" class="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-[var(--color-bg-elevated)] border border-[var(--color-border-subtle)] rounded-xl shadow-xl py-2 opacity-0 invisible transition-all transform origin-top-right scale-95 z-50">
            <div class="px-4 py-3 border-b border-[var(--color-border-subtle)] flex justify-between items-center">
                <h3 class="font-bold text-[var(--color-text-primary)]">Notifikasi</h3>
                <button type="button" onclick="markAllNotificationsRead()" class="text-xs text-primary-600 hover:text-primary-700 font-medium">Tandai semua dibaca</button>
            </div>

            <div id="notification-list" class="max-h-96 overflow-y-auto divide-y divide-[var(--color-border-subtle)]">
                <div class="p-8 text-center text-[var(--color-text-tertiary)]">
                    <i class="fas fa-spinner fa-spin mb-2"></i>
                    <p class="text-xs">Memuat...</p>
                </div>
            </div>

            <div class="px-4 py-2 border-t border-[var(--color-border-subtle)] text-center">
                <button type="button" onclick="viewAllNotifications()" class="text-xs text-[var(--color-text-secondary)] hover:text-primary-600 font-medium">Lihat Semua</button>
            </div>
        </div>
    </div>
    `;
}

// Toggle notification dropdown
window.toggleNotifications = async function () {
    const dropdown = document.getElementById('notification-dropdown');
    if (!dropdown) return;

    if (dropdown.classList.contains('invisible')) {
        dropdown.classList.remove('invisible', 'opacity-0', 'scale-95');
        dropdown.classList.add('visible', 'opacity-100', 'scale-100');

        await loadNotifications();

        setTimeout(() => {
            document.addEventListener('click', closeNotificationsOutside);
        }, 0);
    } else {
        closeNotifications();
    }
};

function closeNotifications() {
    const dropdown = document.getElementById('notification-dropdown');
    if (dropdown) {
        dropdown.classList.add('invisible', 'opacity-0', 'scale-95');
        dropdown.classList.remove('visible', 'opacity-100', 'scale-100');
    }
    document.removeEventListener('click', closeNotificationsOutside);
}

function closeNotificationsOutside(e) {
    const dropdown = document.getElementById('notification-dropdown');
    const button = dropdown?.previousElementSibling;

    if (dropdown && !dropdown.contains(e.target) && !button?.contains(e.target)) {
        closeNotifications();
    }
}

// Load notifications list
async function loadNotifications() {
    const list = document.getElementById('notification-list');
    if (!list) return;

    try {
        const res = await api('/notifications?limit=10');
        const notifications = res.data.notifications || [];

        if (notifications.length === 0) {
            list.innerHTML = `
                <div class="p-8 text-center text-[var(--color-text-tertiary)]">
                    <i class="far fa-bell-slash text-2xl mb-2 opacity-50"></i>
                    <p class="text-sm">Tidak ada notifikasi baru</p>
                </div>
            `;
            return;
        }

        list.innerHTML = notifications.map(n => {
            const iconMap = {
                info: 'text-blue-500 fa-info-circle',
                success: 'text-green-500 fa-check-circle',
                warning: 'text-yellow-500 fa-exclamation-triangle',
                error: 'text-red-500 fa-exclamation-circle'
            };
            const safeLink = sanitizeNotificationLink(n.link);

            return `
                <div class="p-4 hover:bg-[var(--color-bg-tertiary)] transition-colors cursor-pointer ${n.is_read ? 'opacity-60' : 'bg-primary-50/30'}" data-notif-id="${Number(n.id)}" data-notif-link="${escapeHtml(safeLink)}" onclick="handleNotificationClick(Number(this.dataset.notifId), this.dataset.notifLink)">
                    <div class="flex gap-3">
                        <div class="mt-1 flex-shrink-0">
                            <i class="fas ${iconMap[n.type] || iconMap.info}"></i>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="text-sm font-medium text-[var(--color-text-primary)] ${n.is_read ? '' : 'font-bold'}">${escapeHtml(n.title)}</p>
                            <p class="text-xs text-[var(--color-text-secondary)] mt-0.5 line-clamp-2">${escapeHtml(n.message)}</p>
                            <p class="text-[10px] text-[var(--color-text-tertiary)] mt-1">${formatTimeAgo(n.created_at)}</p>
                        </div>
                        ${!n.is_read ? `<div class="w-2 h-2 rounded-full bg-primary-500 mt-2"></div>` : ''}
                    </div>
                </div>
            `;
        }).join('');

    } catch (e) {
        list.innerHTML = `<div class="p-4 text-center text-red-500 text-sm">Gagal memuat notifikasi</div>`;
    }
}

// Handle notification click
window.handleNotificationClick = async function (id, link) {
    try {
        api(`/notifications/${Number(id)}/read`, { method: 'PUT' }).then(() => {
            fetchUnreadCount();
        });

        closeNotifications();

        const safeLink = sanitizeNotificationLink(link);
        if (safeLink) {
            if (safeLink.startsWith('/')) {
                const page = safeLink.replace(/^\/+/, '').split(/[?#]/)[0] || 'home';
                window.navigate(page);
            } else {
                window.open(safeLink, '_blank', 'noopener,noreferrer');
            }
        }
    } catch (e) {
        console.error(e);
    }
};

// Mark all as read
window.markAllNotificationsRead = async function () {
    try {
        await api('/notifications/read-all', { method: 'PUT' });
        fetchUnreadCount();
        loadNotifications();
    } catch (e) {
        showToast('Gagal menandai dibaca', 'error');
    }
};

// View all
window.viewAllNotifications = function () {
    window.navigate('notifications');
    closeNotifications();
};

// Helper: Format time ago (WIB-safe via utils.js)
function formatTimeAgo(dateString) {
    return formatRelativeTime(dateString);
}
