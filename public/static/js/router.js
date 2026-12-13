
import { state } from './state.js';
import { closeUiDialog } from './ui-dialog.js';

let _render;
let _routerBound = false;
const adminPanels = new Set(['dashboard', 'users', 'sekolah', 'cp', 'ai-providers', 'logs', 'templates', 'profil']);
export const publicPages = new Set([
    'home',
    'login',
    'reset-password',
    'verifikasi',
    'pengesahan-sertifikat',
    'privacy-policy',
    'privacy',
    'terms',
    'terms-of-service',
]);

export function readAdminPanelLocation() {
    const panel = new URLSearchParams(window.location.search).get('panel');
    return adminPanels.has(panel) ? panel : 'dashboard';
}

export function updateAdminPanelLocation(panel, { replace = false } = {}) {
    if (state.currentPage !== 'admin' || !adminPanels.has(panel)) return;
    const url = `/admin?panel=${encodeURIComponent(panel)}`;
    const current = `${window.location.pathname}${window.location.search}`;
    if (current !== url) {
        const params = { ...state.pageParams, panel };
        state.pageParams = params;
        const shouldReplace = replace || (window.location.pathname === '/admin' && !window.location.search);
        if (shouldReplace) {
            window.history.replaceState({ page: 'admin', params }, '', url);
        } else {
            window.history.pushState({ page: 'admin', params }, '', url);
        }
    }
}

export function initRouter(renderFunc) {
    _render = renderFunc;
    if (_routerBound) return;
    _routerBound = true;

    window.addEventListener('popstate', (e) => {
        const wasAdmin = state.currentPage === 'admin';
        if (e.state) {
            state.currentPage = e.state.page || 'home';
            state.pageParams = e.state.params || {};
        } else {
            const path = window.location.pathname.replace(/^\/+|\/+$/g, '') || 'home';
            state.currentPage = path;
            state.pageParams = {};
        }
        if (state.currentPage === 'admin') {
            const nextTab = readAdminPanelLocation();
            state.currentAdminTab = nextTab;
            if (wasAdmin && document.getElementById('panel-dashboard') && typeof window.switchAdminTab === 'function') {
                closeUiDialog();
                window.switchAdminTab(nextTab, { pushHistory: false });
                return;
            }
        }
        if (_render) _render();
    });
}

export function navigate(page, params = {}) {
    if (page === 'admin') {
        params = { ...params, panel: adminPanels.has(params.panel || state.currentAdminTab) ? (params.panel || state.currentAdminTab) : 'dashboard' };
        state.currentAdminTab = params.panel;
    }
    state.currentPage = page;
    state.pageParams = params;
    let query = '';
    if (page === 'admin') {
        query = `?panel=${encodeURIComponent(params.panel)}`;
    } else if ((page === 'pengesahan-sertifikat' || page === 'verifikasi') && params?.token) {
        query = `?token=${encodeURIComponent(params.token)}`;
    }
    const url = `/${page === 'home' ? '' : page}${query}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== url) {
        window.history.pushState({ page, params }, '', url);
    } else {
        window.history.replaceState({ page, params }, '', url);
    }
    const rendered = _render?.();
    window.scrollTo(0, 0);
    return rendered;
}
