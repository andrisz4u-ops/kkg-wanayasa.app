/**
 * KKG Portal Theme Color Engine
 * Provides dynamic white-label theme presets across the web application
 */

export const THEME_PRESETS = {
  teal: {
    id: 'teal',
    name: 'Teal Emerald Organik',
    tag: 'Default Fresh',
    desc: 'Warna default portal: hijau kebiruan segar, nyaman, dan modern.',
    primary: '#269494',
    dark: '#1a7474',
    light: '#f0fdfa',
    cardLight: '#e0f2f1',
    accent: '#155e5e',
    deepDark: '#0b3529',
    glow: 'rgba(38, 148, 148, 0.25)',
    swatch: 'linear-gradient(135deg, #269494 0%, #1a7474 100%)'
  },
  blue: {
    id: 'blue',
    name: 'Biru Pendidikan (Kemendikbud)',
    tag: 'Resmi & Nasional',
    desc: 'Formal dan berwibawa khas dinas pendidikan nasional.',
    primary: '#2563eb',
    dark: '#1d4ed8',
    light: '#eff6ff',
    cardLight: '#dbeafe',
    accent: '#1e40af',
    deepDark: '#0f172a',
    glow: 'rgba(37, 99, 235, 0.25)',
    swatch: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)'
  },
  indigo: {
    id: 'indigo',
    name: 'Biru Safir Ningrat',
    tag: 'Sejuk & Cerdas',
    desc: 'Nuansa biru safir klasik yang teduh, intelek, dan nyaman di mata.',
    primary: '#2b4c6f',
    dark: '#1f3852',
    light: '#f0f5fa',
    cardLight: '#e2ecf5',
    accent: '#16283b',
    deepDark: '#0c1824',
    glow: 'rgba(43, 76, 111, 0.25)',
    swatch: 'linear-gradient(135deg, #2b4c6f 0%, #1f3852 100%)'
  },
  emerald: {
    id: 'emerald',
    name: 'Salem Muda (Apricot Blush)',
    tag: 'Lembut & Anggun',
    desc: 'Nuansa salem muda yang hangat, sejuk, tenang, dan memancarkan keanggunan.',
    primary: '#c26d5c',
    dark: '#9e493a',
    light: '#fdf6f4',
    cardLight: '#fbe6e1',
    accent: '#853629',
    deepDark: '#451c15',
    glow: 'rgba(194, 109, 92, 0.25)',
    swatch: 'linear-gradient(135deg, #c26d5c 0%, #9e493a 100%)'
  },
  amber: {
    id: 'amber',
    name: 'Cokelat Cendana (Moka)',
    tag: 'Hangat & Klasik',
    desc: 'Nuansa kayu cendana dan moka klasik yang teduh, berwibawa, dan bersahaja.',
    primary: '#6d4c3d',
    dark: '#553a2e',
    light: '#faf6f3',
    cardLight: '#f0e7e1',
    accent: '#3d281f',
    deepDark: '#271913',
    glow: 'rgba(109, 76, 61, 0.25)',
    swatch: 'linear-gradient(135deg, #6d4c3d 0%, #553a2e 100%)'
  },
  rose: {
    id: 'rose',
    name: 'Merah Marun (Burgundy)',
    tag: 'Mewah & Berwibawa',
    desc: 'Merah marun delima tua yang anggun, melambangkan dedikasi pendidik.',
    primary: '#6b1d34',
    dark: '#521325',
    light: '#fcf2f4',
    cardLight: '#f7dde3',
    accent: '#3b0b19',
    deepDark: '#26050f',
    glow: 'rgba(107, 29, 52, 0.25)',
    swatch: 'linear-gradient(135deg, #6b1d34 0%, #521325 100%)'
  }
};

/**
 * Get stored theme color from localStorage
 */
export function getStoredThemeColor() {
  try {
    return localStorage.getItem('kkg_theme_color') || 'teal';
  } catch (e) {
    return 'teal';
  }
}

/**
 * Apply selected theme color dynamically to document
 */
export function applyThemeColor(themeKey = 'teal', persist = true) {
  const t = THEME_PRESETS[themeKey] || THEME_PRESETS.teal;
  document.documentElement.setAttribute('data-color-theme', t.id);

  if (persist) {
    try {
      localStorage.setItem('kkg_theme_color', t.id);
    } catch (e) {}
  }

  // Update root CSS Variables
  const root = document.documentElement;
  root.style.setProperty('--color-primary', t.primary);
  root.style.setProperty('--color-primary-dark', t.dark);
  root.style.setProperty('--color-primary-light', t.light);
  root.style.setProperty('--color-accent', t.accent);
  root.style.setProperty('--color-brand-primary', t.primary);
  root.style.setProperty('--color-brand-secondary', t.dark);
  root.style.setProperty('--color-brand-accent', t.primary);
  root.style.setProperty('--theme-glow', t.glow);
  root.style.setProperty('--os-forest', t.deepDark);
  root.style.setProperty('--studio-action-soft', t.cardLight);

  // Update browser theme-color meta tag
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', t.primary);

  // Update or inject dynamic stylesheet for Tailwind utility classes override
  let dynamicStyle = document.getElementById('dynamic-theme-style');
  if (!dynamicStyle) {
    dynamicStyle = document.createElement('style');
    dynamicStyle.id = 'dynamic-theme-style';
    document.head.appendChild(dynamicStyle);
  }

  if (t.id === 'teal') {
    dynamicStyle.innerHTML = '';
    return;
  }

  dynamicStyle.innerHTML = `
    :root {
      --color-primary: ${t.primary} !important;
      --color-primary-dark: ${t.dark} !important;
      --color-primary-light: ${t.light} !important;
      --color-accent: ${t.accent} !important;
      --color-brand-primary: ${t.primary} !important;
      --color-brand-secondary: ${t.dark} !important;
      --color-brand-accent: ${t.primary} !important;
      --theme-glow: ${t.glow} !important;
      --mono-link: ${t.primary} !important;
      --studio-action: ${t.primary} !important;
      --studio-action-hover: ${t.dark} !important;
      --studio-action-soft: ${t.cardLight} !important;
      --os-leaf: ${t.primary} !important;
      --os-forest: ${t.deepDark} !important;
      --os-focus: ${t.primary} !important;
    }
    .workspace-shell.wk-paper-studio.wk-paper-home {
      --mono-link: ${t.primary} !important;
      --studio-action: ${t.primary} !important;
      --studio-action-hover: ${t.dark} !important;
      --studio-action-soft: ${t.cardLight} !important;
    }
    .feature-workspace {
      --fw-accent: ${t.primary} !important;
      --fw-dark: ${t.deepDark} !important;
      --fw-soft: ${t.cardLight} !important;
      --os-focus: ${t.primary} !important;
      --page-accent: ${t.primary} !important;
      --page-accent-2: ${t.accent} !important;
      --page-soft: ${t.cardLight} !important;
      --page-ink: ${t.deepDark} !important;
    }
    .rk-landing {
      --brand: ${t.primary} !important;
      --brand-strong: ${t.dark} !important;
      --brand-ink: ${t.deepDark} !important;
      --brand-tint: ${t.cardLight} !important;
      --btn-ink: #ffffff !important;
      --band-bg: ${t.deepDark} !important;
      --band-card: ${t.accent} !important;
    }
    body {
      background-image:
        radial-gradient(ellipse 600px 400px at 85% 10%, ${t.glow}, transparent),
        radial-gradient(ellipse 500px 500px at 10% 80%, ${t.glow}, transparent) !important;
    }

    /* Buttons & Interactive Elements */
    .btn-primary, button.bg-teal-500, a.bg-teal-500, .bg-teal-500, .bg-primary-500 {
      background-color: ${t.primary} !important;
      border-color: ${t.primary} !important;
      color: #ffffff !important;
    }
    .btn-primary:hover, button.bg-teal-500:hover, a.bg-teal-500:hover, .hover\\:bg-teal-600:hover, .bg-teal-600, .bg-primary-600 {
      background-color: ${t.dark} !important;
      border-color: ${t.dark} !important;
    }
    .hover\\:bg-teal-700:hover, .bg-teal-700 {
      background-color: ${t.accent} !important;
      border-color: ${t.accent} !important;
    }

    /* Text colors */
    .text-teal-500, .text-teal-600, .text-teal-700, .text-primary-500, .text-primary-600 {
      color: ${t.primary} !important;
    }
    .text-teal-950, .text-teal-900 {
      color: ${t.accent} !important;
    }
    .hover\\:text-teal-600:hover, .hover\\:text-teal-500:hover, .group:hover .group-hover\\:text-teal-600 {
      color: ${t.dark} !important;
    }

    /* Borders */
    .border-teal-500, .border-teal-600, .border-b-teal-500, .focus\\:ring-teal-500:focus, .focus\\:border-teal-500:focus {
      border-color: ${t.primary} !important;
    }
    .hover\\:border-teal-500:hover {
      border-color: ${t.primary} !important;
    }

    /* Light tints & badges */
    .bg-teal-50, .bg-teal-50\\/50, .bg-teal-500\\/5, .bg-teal-500\\/10 {
      background-color: ${t.light} !important;
    }
    .bg-teal-100, .hover\\:bg-teal-100:hover {
      background-color: ${t.cardLight} !important;
    }
    .border-teal-500\\/10, .border-teal-500\\/20, .border-teal-100, .border-teal-200 {
      border-color: ${t.cardLight} !important;
    }

    /* Gradients */
    .from-teal-500, .from-primary-500, .from-teal-600 {
      --tw-gradient-from: ${t.primary} var(--tw-gradient-from-position) !important;
      --tw-gradient-to: rgb(0 0 0 / 0) var(--tw-gradient-from-position) !important;
      --tw-gradient-stops: var(--tw-gradient-via-stops, var(--tw-gradient-from), var(--tw-gradient-to)) !important;
    }
    .to-teal-600, .to-primary-600, .to-teal-700 {
      --tw-gradient-to: ${t.dark} var(--tw-gradient-to-position) !important;
    }
    .via-teal-500 {
      --tw-gradient-to: rgb(0 0 0 / 0) var(--tw-gradient-to-position) !important;
      --tw-gradient-stops: var(--tw-gradient-from), ${t.primary} var(--tw-gradient-via-position), var(--tw-gradient-to) !important;
    }

    /* Shadows */
    .shadow-teal-500\\/5, .shadow-teal-500\\/10, .shadow-teal-500\\/20, .shadow-teal-500\\/25, .shadow-teal-500\\/30 {
      --tw-shadow-color: ${t.glow} !important;
    }

    /* Control Workspace (Admin Mode) — remap legacy indigo utility classes to active theme */
    .control-workspace .bg-indigo-600,
    .control-workspace .bg-indigo-700,
    .control-workspace .group:hover .group-hover\\:bg-indigo-600 {
      background-color: ${t.primary} !important;
      border-color: ${t.primary} !important;
    }
    .control-workspace .hover\\:bg-indigo-700:hover,
    .control-workspace .hover\\:bg-indigo-600:hover {
      background-color: ${t.dark} !important;
      border-color: ${t.dark} !important;
    }
    .control-workspace .text-indigo-600,
    .control-workspace .text-indigo-700,
    .control-workspace .text-indigo-800 {
      color: ${t.primary} !important;
    }
    .control-workspace .bg-indigo-50,
    .control-workspace .bg-indigo-50\\/60,
    .control-workspace .bg-indigo-50\\/70,
    .control-workspace .hover\\:bg-indigo-50\\/70:hover,
    .control-workspace .from-indigo-50 {
      background-color: ${t.light} !important;
      --tw-gradient-from: ${t.light} var(--tw-gradient-from-position) !important;
    }
    .control-workspace .bg-indigo-100,
    .control-workspace .bg-indigo-100\\/70 {
      background-color: ${t.cardLight} !important;
    }
    .control-workspace .border-indigo-100,
    .control-workspace .border-indigo-200,
    .control-workspace .border-indigo-200\\/80,
    .control-workspace .hover\\:border-indigo-200:hover,
    .control-workspace .hover\\:border-indigo-400:hover {
      border-color: ${t.cardLight} !important;
    }
    .control-workspace .border-indigo-600,
    .control-workspace .focus\\:border-indigo-500:focus {
      border-color: ${t.primary} !important;
    }

    /* Persistent Sidebar & Navigation */
    .workspace-shell.wk-organic-studio {
      --os-forest: ${t.deepDark} !important;
      --os-leaf: ${t.primary} !important;
      --os-mint: ${t.cardLight} !important;
      --os-nav-ink: #ffffff !important;
      --os-nav-muted: rgba(255, 255, 255, 0.74) !important;
    }
    .workspace-shell.wk-organic-studio .wk-persistent-sidebar,
    .workspace-shell.wk-organic-studio .wk-drawer {
      background: linear-gradient(158deg, ${t.accent} 0%, ${t.dark} 52%, ${t.deepDark} 100%) !important;
      border-color: ${t.primary}33 !important;
    }
    .wk-organic-studio .wk-persistent-link > i {
      background: rgba(255, 255, 255, 0.12) !important;
      color: ${t.cardLight} !important;
    }
    .wk-organic-studio [data-feature="home"],
    .wk-organic-studio [data-feature="pengawas"],
    .wk-organic-studio [data-feature="admin"] {
      --nav-accent: ${t.cardLight} !important;
      --nav-soft: rgba(255, 255, 255, 0.14) !important;
      --nav-active: ${t.cardLight} !important;
      --nav-active-ink: ${t.deepDark} !important;
    }
    .feature-workspace[data-studio-kind="generator"] .fs-heading,
    .feature-workspace[data-studio-kind="control"] .fs-heading,
    .wk-organic-studio.wk-paper-home .wk-green-dashboard .wk-welcome {
      background: linear-gradient(118deg, ${t.accent}, ${t.dark}) !important;
      border-color: ${t.primary} !important;
      color: #ffffff !important;
      box-shadow: 0 14px 28px ${t.glow} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-welcome::before {
      border-color: rgba(255, 255, 255, 0.14) !important;
      box-shadow: 0 0 0 46px rgba(255, 255, 255, 0.04), 0 0 0 92px rgba(255, 255, 255, 0.025) !important;
    }
    .wk-paper-studio.wk-paper-home .wk-hero-kicker,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-welcome h1 span,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-studio-agenda h2 > i,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-studio-agenda .wk-text-link {
      color: ${t.cardLight} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-welcome-description,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-welcome-context,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-today,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-today strong,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-studio-agenda .wk-empty > span,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-studio-agenda .wk-agenda-list p {
      color: rgba(255, 255, 255, 0.85) !important;
    }
    .wk-paper-studio.wk-paper-home .wk-hero-primary {
      background: ${t.cardLight} !important;
      color: ${t.deepDark} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-hero-primary:hover {
      background: #ffffff !important;
      color: ${t.deepDark} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-hero-secondary {
      color: #ffffff !important;
      background: rgba(255, 255, 255, 0.1) !important;
      border-color: rgba(255, 255, 255, 0.34) !important;
    }
    .wk-paper-studio.wk-paper-home .wk-hero-secondary:hover {
      background: rgba(255, 255, 255, 0.18) !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-studio-agenda {
      background: rgba(255, 255, 255, 0.1) !important;
      border-color: rgba(255, 255, 255, 0.22) !important;
      color: #ffffff !important;
    }
    .wk-organic-studio .wk-persistent-link.wk-persistent-active,
    .wk-organic-studio .wk-persistent-link[data-feature].wk-persistent-active,
    .wk-organic-studio .wk-drawer .wk-nav-item.wk-nav-active,
    .wk-organic-studio .wk-drawer .wk-nav-item[data-feature].wk-nav-active {
      color: ${t.deepDark} !important;
      background: ${t.cardLight} !important;
      border-color: ${t.cardLight} !important;
    }
    .wk-organic-studio :is(.wk-persistent-active, .wk-nav-active) > i,
    .wk-organic-studio :is(.wk-persistent-active, .wk-nav-active)[data-feature] > i {
      color: ${t.primary} !important;
      background: #ffffff !important;
    }
    .wk-organic-studio .wk-top-active::after,
    .wk-top-active::after {
      background: ${t.primary} !important;
    }
    .wk-organic-studio .wk-top-link.wk-top-active,
    .wk-top-link.wk-top-active {
      color: ${t.primary} !important;
    }

    /* Canvas & Studio Page Backgrounds */
    .workspace-shell.wk-paper-studio,
    .workspace-shell.wk-paper-studio.wk-paper-home {
      --mono-canvas: ${t.light} !important;
      --mono-soft: ${t.light} !important;
      --mono-line: ${t.cardLight} !important;
      --mono-link: ${t.primary} !important;
      --studio-action: ${t.primary} !important;
      --studio-action-hover: ${t.dark} !important;
      --studio-action-soft: ${t.cardLight} !important;
      background: ${t.light} !important;
    }

    /* Admin / Workspace Management Card on Home */
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-management,
    .wk-management {
      background: ${t.light} !important;
      border: 1px solid ${t.cardLight} !important;
    }
    .wk-management .wk-eyebrow {
      background: ${t.cardLight} !important;
      color: ${t.accent} !important;
    }
    .wk-management .wk-management-links a,
    .wk-management a {
      color: ${t.primary} !important;
    }
    .wk-management .wk-management-links a:hover,
    .wk-management a:hover {
      color: ${t.dark} !important;
    }
    .wk-approval-summary i,
    .wk-approval-summary svg {
      color: ${t.primary} !important;
    }

    /* Community Access & Links on Home */
    .wk-paper-studio.wk-paper-home .wk-studio-community-links button:hover {
      background: ${t.cardLight} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-documents-empty {
      background: ${t.light} !important;
      border-color: ${t.cardLight} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-empty-file {
      color: ${t.primary} !important;
    }
    .wk-announcement-list li button:hover strong {
      color: ${t.primary} !important;
    }
    .wk-discussion-icon {
      color: ${t.primary} !important;
    }
    .wk-discussion-list li button:hover strong {
      color: ${t.primary} !important;
    }

    /* Admin Dashboard Metric Grids */
    #panel-dashboard > .grid:has(#metric-new-users) > div {
      background: ${t.light} !important;
      border-color: ${t.cardLight} !important;
    }
    #panel-dashboard > .grid:has(#total-guru) > div:hover {
      border-color: ${t.primary} !important;
    }

    /* AI Monitor & Slide Studio */
    .ai-generation-notice {
      background: ${t.cardLight} !important;
      border-color: ${t.primary}33 !important;
      border-top-color: ${t.primary} !important;
      color: ${t.deepDark} !important;
    }
    .slide-classroom-studio {
      --slide-accent: ${t.primary} !important;
      --slide-soft: ${t.cardLight} !important;
      --slide-line: ${t.cardLight} !important;
    }

    /* Beranda (Home Dashboard) Dynamic Overrides */
    .wk-paper-studio.wk-paper-home .wk-studio-launch-primary {
      background: linear-gradient(130deg, ${t.primary}, ${t.accent}) !important;
      color: #ffffff !important;
    }
    .wk-paper-studio.wk-paper-home .wk-studio-launch-primary:hover {
      background: linear-gradient(130deg, ${t.dark}, ${t.deepDark}) !important;
      box-shadow: 0 10px 22px ${t.glow} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-dashboard .wk-studio-launch-primary .wk-studio-launch-icon {
      background: rgba(255, 255, 255, 0.18) !important;
      color: #ffffff !important;
    }
    .wk-paper-studio.wk-paper-home .wk-studio-launch-cp {
      background: ${t.cardLight} !important;
      border: 1px solid ${t.primary}33 !important;
      color: ${t.deepDark} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-dashboard .wk-studio-launch-cp .wk-studio-launch-icon,
    .wk-paper-studio.wk-paper-home .wk-studio-launch-cp .wk-studio-launch-icon {
      background: #ffffff !important;
      color: ${t.primary} !important;
      border: 1px solid ${t.primary}28 !important;
    }
    .wk-paper-studio.wk-paper-home .wk-studio-launch-cp small {
      color: ${t.accent}dd !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-support-tool-icon,
    .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-support-tool:hover {
      color: ${t.primary} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard button:focus-visible {
      outline-color: ${t.primary} !important;
    }
    .wk-paper-studio .wk-paper-dashboard .wk-open-document,
    .wk-open-document {
      background: ${t.cardLight} !important;
      color: ${t.accent} !important;
      border: 1px solid ${t.primary}22 !important;
    }
    .wk-paper-studio .wk-paper-dashboard .wk-open-document:hover,
    .wk-open-document:hover {
      background: ${t.light} !important;
      color: ${t.primary} !important;
      border-color: ${t.primary} !important;
    }
    .wk-section-kicker {
      color: ${t.primary} !important;
    }

    /* Admin Dashboard Panel Overrides */
    #panel-dashboard > :first-child,
    .ui-admin-actions {
      background: linear-gradient(125deg, ${t.deepDark}, ${t.accent}) !important;
      border-color: ${t.primary}44 !important;
      color: #ffffff !important;
    }
    #panel-dashboard > :first-child h2,
    .ui-admin-actions h2 {
      color: #ffffff !important;
    }
    #panel-dashboard > :first-child p,
    .ui-admin-actions p {
      color: ${t.cardLight} !important;
    }
    #panel-dashboard > :first-child #dashboard-mode-label {
      background: rgba(255, 255, 255, 0.14) !important;
      border-color: rgba(255, 255, 255, 0.28) !important;
      color: #ffffff !important;
    }
    #panel-dashboard > :first-child .flex-wrap > button:first-child {
      background: ${t.cardLight} !important;
      border-color: transparent !important;
      color: ${t.deepDark} !important;
    }
    #panel-dashboard > :first-child .flex-wrap > button:first-child:hover {
      background: #ffffff !important;
      color: ${t.deepDark} !important;
    }
    #panel-dashboard > :first-child .flex-wrap > button:not(:first-child) {
      background: rgba(255, 255, 255, 0.12) !important;
      border-color: rgba(255, 255, 255, 0.25) !important;
      color: #ffffff !important;
    }
    #panel-dashboard > :first-child .flex-wrap > button:not(:first-child) i {
      color: ${t.cardLight} !important;
    }
    #panel-dashboard > :first-child .flex-wrap > button:not(:first-child):hover {
      background: rgba(255, 255, 255, 0.22) !important;
    }
    #panel-dashboard > .grid:has(#total-guru) > div > div:first-child > span:first-child {
      background: ${t.cardLight} !important;
      color: ${t.primary} !important;
      border-color: ${t.primary}33 !important;
    }
    #panel-dashboard > .grid:has(#total-guru) > div:hover {
      border-color: ${t.primary}66 !important;
    }
    #panel-dashboard :is(#dash-period-7, #dash-period-30, #dash-period-90, #density-comfort-btn, #density-compact-btn).bg-primary-600 {
      background-color: ${t.primary} !important;
      border-color: ${t.primary} !important;
      color: #ffffff !important;
    }
    #panel-dashboard :is(#dash-period-7, #dash-period-30, #dash-period-90, #density-comfort-btn, #density-compact-btn).bg-primary-600:hover {
      background-color: ${t.dark} !important;
      border-color: ${t.dark} !important;
    }
    .feature-workspace [data-control-tab][aria-current="page"],
    .control-context-link.is-active {
      background: ${t.primary} !important;
      border-color: ${t.dark} !important;
      color: #ffffff !important;
    }
    .control-mode button[aria-pressed="true"],
    .control-mode .fw-action[aria-pressed="true"] {
      background: ${t.primary} !important;
      border-color: ${t.primary} !important;
      color: #ffffff !important;
    }

    /* Primary Generate / Submit Action Buttons across workspaces */
    .feature-workspace .fw-action:is(.rpp-generate-btn, .asesmen-generate-btn, #btn-submit-generate, #sg-btn-instant-flow, #generate-proker-btn, #btn-generate-program),
    .feature-workspace[data-feature-page="rpp"] #btn-generate-rpp.rpp-generate-btn,
    .feature-workspace[data-feature-page="kisi"] #asesmen-form .asesmen-action-footer > .asesmen-generate-btn.fw-action,
    .feature-workspace[data-composition="analisis-cp"] .fw-cp-generate-action #btn-submit-generate,
    .feature-workspace[data-feature-page="analisis-cp"][data-composition="analisis-cp"] .fw-cp-generate-action #btn-submit-generate,
    .slide-classroom-studio button.ss-primary {
      background: linear-gradient(110deg, ${t.accent}, ${t.primary}) !important;
      border-color: ${t.dark} !important;
      color: #ffffff !important;
      box-shadow: 0 6px 18px ${t.glow} !important;
    }
    .feature-workspace .fw-action:is(.rpp-generate-btn, .asesmen-generate-btn, #btn-submit-generate, #sg-btn-instant-flow, #generate-proker-btn, #btn-generate-program):hover,
    .feature-workspace[data-feature-page="rpp"] #btn-generate-rpp.rpp-generate-btn:hover,
    .feature-workspace[data-feature-page="kisi"] #asesmen-form .asesmen-action-footer > .asesmen-generate-btn.fw-action:hover,
    .feature-workspace[data-composition="analisis-cp"] .fw-cp-generate-action #btn-submit-generate:hover,
    .slide-classroom-studio button.ss-primary:hover {
      background: linear-gradient(110deg, ${t.dark}, ${t.deepDark}) !important;
      border-color: ${t.deepDark} !important;
    }

    /* Chapter Semester Toggle Buttons (SMT 1 & SMT 2 in Analisis CP) */
    .feature-workspace[data-composition="analisis-cp"] #chapters-list-container .fw-chapter-card .btn-toggle-sem.bg-sky-500,
    .feature-workspace #chapters-list-container .btn-toggle-sem.bg-sky-500 {
      background: ${t.primary} !important;
      border-color: ${t.dark} !important;
      color: #ffffff !important;
    }
    .feature-workspace[data-composition="analisis-cp"] #chapters-list-container .fw-chapter-card .btn-toggle-sem.bg-purple-600,
    .feature-workspace #chapters-list-container .btn-toggle-sem.bg-purple-600 {
      background: ${t.accent} !important;
      border-color: ${t.deepDark} !important;
      color: #ffffff !important;
    }

    /* 8 Dimensi Profil Lulusan Chips (RPP) */
    .feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag,
    #profil-tags .rpp-tag {
      background: ${t.cardLight} !important;
      border: 1px solid ${t.primary}44 !important;
      color: ${t.accent} !important;
    }
    .feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag:hover,
    #profil-tags .rpp-tag:hover {
      background: ${t.light} !important;
      border-color: ${t.primary} !important;
      color: ${t.primary} !important;
    }
    .feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag.active,
    #profil-tags .rpp-tag.active {
      background: ${t.primary} !important;
      border-color: ${t.dark} !important;
      color: #ffffff !important;
    }

    /* Step Badges, Section Title Icons & Accents */
    .feature-workspace .fw-heading-icon,
    .fw-section-title > i,
    .fw-section-title i {
      color: ${t.primary} !important;
    }
    .feature-workspace .fw-badge,
    .feature-workspace[data-feature-page] .fw-badge {
      background-color: ${t.cardLight} !important;
      color: ${t.accent} !important;
      border-color: ${t.primary}44 !important;
    }
    .feature-workspace[data-feature-page] .fw-form-progress .fw-progress-steps > li.done .fw-step-count {
      background: ${t.cardLight} !important;
      color: ${t.accent} !important;
      border-color: ${t.primary} !important;
    }
    .feature-workspace[data-feature-page] .fw-form-progress .fw-progress-fill {
      background: linear-gradient(90deg, ${t.accent}, ${t.primary}) !important;
    }

    /* Active pills and toggles (PDF vs Teks, Cakupan 1 Tahun Penuh) */
    .btn-cakupan-toggle.active,
    .btn-source-toggle.active,
    #tab-btn-pdf.active,
    #tab-btn-pdf[class~="bg-white"],
    .feature-workspace .fw-action:is(#tab-btn-pdf, #tab-btn-text)[class~="bg-white"] {
      background: ${t.primary} !important;
      border-color: ${t.dark} !important;
      color: #ffffff !important;
    }
    #game-catalog-filter-chips button.bg-teal-500 {
      background-color: ${t.primary} !important;
      border-color: ${t.primary} !important;
      color: #ffffff !important;
    }
    .ui-loading-card i,
    .ui-page-loading i {
      color: ${t.primary};
    }

    /* Focus Outlines */
    button:focus-visible,
    input:focus-visible,
    select:focus-visible,
    textarea:focus-visible,
    .feature-workspace .fw-field:focus {
      outline-color: ${t.primary} !important;
    }
  `;
}

/**
 * Render Theme Option Cards for Admin Settings
 */
export function renderThemeCards(currentTheme = 'teal') {
  return Object.values(THEME_PRESETS).map(t => {
    const isSelected = t.id === currentTheme;
    return `
      <button
        type="button"
        onclick="selectThemeColor('${t.id}')"
        id="theme-card-${t.id}"
        aria-pressed="${isSelected ? 'true' : 'false'}"
        class="theme-card w-full text-left cursor-pointer p-4 rounded-2xl border-2 transition-all duration-300 relative overflow-hidden group ${
          isSelected 
            ? 'border-slate-900 bg-white shadow-md ring-2 ring-slate-900/10' 
            : 'border-slate-200/80 bg-white/70 hover:border-slate-400 hover:bg-white'
        }"
      >
        <div class="flex items-start gap-3.5">
          <div 
            class="w-11 h-11 rounded-xl shadow-inner shrink-0 flex items-center justify-center text-white"
            style="background: ${t.swatch}"
          >
            <i class="fas fa-check text-xs transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0'}" aria-hidden="true"></i>
          </div>
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-1">
              <span class="font-bold text-sm text-slate-900 truncate">${t.name}</span>
              <span class="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                isSelected ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'
              }">${t.tag}</span>
            </div>
            <p class="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">${t.desc}</p>
          </div>
        </div>
      </button>
    `;
  }).join('');
}

// Expose to window for global access
if (typeof window !== 'undefined') {
  window.THEME_PRESETS = THEME_PRESETS;
  window.getStoredThemeColor = getStoredThemeColor;
  window.applyThemeColor = applyThemeColor;
  window.renderThemeCards = renderThemeCards;
  
  window.selectThemeColor = async function(themeId) {
    const hiddenInput = document.getElementById('profil-theme_color');
    if (hiddenInput) hiddenInput.value = themeId;

    const labelEl = document.getElementById('current-theme-label');
    if (labelEl && THEME_PRESETS[themeId]) {
      labelEl.textContent = THEME_PRESETS[themeId].name;
    }

    // Update active visual state on cards
    document.querySelectorAll('.theme-card').forEach(card => {
      card.setAttribute('aria-pressed', 'false');
      card.classList.remove('border-slate-900', 'ring-2', 'ring-slate-900/10');
      card.classList.add('border-slate-200/80');
      const checkIcon = card.querySelector('.fa-check');
      if (checkIcon) checkIcon.classList.replace('opacity-100', 'opacity-0');
      const tag = card.querySelector('span:last-child');
      if (tag) {
        tag.classList.replace('bg-slate-900', 'bg-slate-100');
        tag.classList.replace('text-white', 'text-slate-500');
      }
    });

    const activeCard = document.getElementById(`theme-card-${themeId}`);
    if (activeCard) {
      activeCard.setAttribute('aria-pressed', 'true');
      activeCard.classList.remove('border-slate-200/80');
      activeCard.classList.add('border-slate-900', 'ring-2', 'ring-slate-900/10');
      const checkIcon = activeCard.querySelector('.fa-check');
      if (checkIcon) checkIcon.classList.replace('opacity-0', 'opacity-100');
      const tag = activeCard.querySelector('span:last-child');
      if (tag) {
        tag.classList.replace('bg-slate-100', 'bg-slate-900');
        tag.classList.replace('text-slate-500', 'text-white');
      }
    }

    // Live instant preview + localStorage persistence across the current browser!
    applyThemeColor(themeId, true);

    // Auto-save to backend database if admin is authenticated
    const isAdmin = window.state?.user && ['super_admin', 'admin', 'operator'].includes(window.state.user.role);
    if (isAdmin && window.api) {
      try {
        await window.api('/admin/settings', {
          method: 'PUT',
          body: { theme_color: themeId }
        });
        if (window.state?.settings) {
          window.state.settings.theme_color = themeId;
        }
        window.showToast?.(`✓ Tema "${THEME_PRESETS[themeId]?.name}" berhasil disimpan permanen!`, 'success');
        document.dispatchEvent(new CustomEvent('settings-updated', { detail: { theme_color: themeId } }));
      } catch (err) {
        console.warn('Auto-save theme error:', err);
        window.showToast?.(`Tema aktif di browser. Klik "Simpan Konfigurasi" di bawah untuk simpan permanen ke database.`, 'info');
      }
    } else {
      window.showToast?.(`Tema warna: ${THEME_PRESETS[themeId]?.name}`, 'info');
    }
  };

  window.quickSaveCurrentTheme = async function() {
    const currentTheme = document.getElementById('profil-theme_color')?.value || getStoredThemeColor();
    try {
      if (window.api) {
        await window.api('/admin/settings', {
          method: 'PUT',
          body: { theme_color: currentTheme }
        });
      }
      if (window.state?.settings) {
        window.state.settings.theme_color = currentTheme;
      }
      localStorage.setItem('kkg_theme_color', currentTheme);
      window.showToast?.(`Tema warna "${THEME_PRESETS[currentTheme]?.name || currentTheme}" berhasil disimpan ke database!`, 'success');
      document.dispatchEvent(new CustomEvent('settings-updated', { detail: { theme_color: currentTheme } }));
    } catch (e) {
      window.showToast?.(e.message || 'Gagal menyimpan tema warna', 'error');
    }
  };
}

