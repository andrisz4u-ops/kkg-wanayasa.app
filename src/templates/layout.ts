export const THEME_PRESETS: Record<string, {
  id: string;
  name: string;
  primary: string;
  dark: string;
  light: string;
  cardLight: string;
  accent: string;
  deepDark: string;
  glow: string;
}> = {
  teal: {
    id: 'teal',
    name: 'Teal Emerald Organik',
    primary: '#269494',
    dark: '#1a7474',
    light: '#f0fdfa',
    cardLight: '#e0f2f1',
    accent: '#155e5e',
    deepDark: '#0b3529',
    glow: 'rgba(38, 148, 148, 0.25)',
  },
  blue: {
    id: 'blue',
    name: 'Biru Pendidikan (Kemendikbud)',
    primary: '#2563eb',
    dark: '#1d4ed8',
    light: '#eff6ff',
    cardLight: '#dbeafe',
    accent: '#1e40af',
    deepDark: '#0f172a',
    glow: 'rgba(37, 99, 235, 0.25)',
  },
  indigo: {
    id: 'indigo',
    name: 'Biru Safir Ningrat',
    primary: '#2b4c6f',
    dark: '#1f3852',
    deepDark: '#0c1824',
    light: '#f0f5fa',
    cardLight: '#e2ecf5',
    accent: '#16283b',
    glow: 'rgba(43, 76, 111, 0.25)',
  },
  emerald: {
    id: 'emerald',
    name: 'Salem Muda (Apricot Blush)',
    primary: '#c26d5c',
    dark: '#9e493a',
    deepDark: '#451c15',
    light: '#fdf6f4',
    cardLight: '#fbe6e1',
    accent: '#853629',
    glow: 'rgba(194, 109, 92, 0.25)',
  },
  amber: {
    id: 'amber',
    name: 'Cokelat Cendana (Moka)',
    primary: '#6d4c3d',
    dark: '#553a2e',
    deepDark: '#271913',
    light: '#faf6f3',
    cardLight: '#f0e7e1',
    accent: '#3d281f',
    glow: 'rgba(109, 76, 61, 0.25)',
  },
  rose: {
    id: 'rose',
    name: 'Merah Marun (Burgundy)',
    primary: '#6b1d34',
    dark: '#521325',
    deepDark: '#26050f',
    light: '#fcf2f4',
    cardLight: '#f7dde3',
    accent: '#3b0b19',
    glow: 'rgba(107, 29, 52, 0.25)',
  }
};

export function getThemeCss(themeKey: string = 'teal'): string {
  const t = THEME_PRESETS[themeKey] || THEME_PRESETS.teal;
  if (t.id === 'teal') return '';
  return `
    :root {
      --color-primary: ${t.primary} !important;
      --color-primary-dark: ${t.dark} !important;
      --color-primary-light: ${t.light} !important;
      --color-accent: ${t.accent} !important;
      --color-brand-primary: ${t.primary} !important;
      --color-brand-secondary: ${t.dark} !important;
      --color-brand-accent: ${t.primary} !important;
      --kkg-primary: ${t.primary} !important;
      --theme-glow: ${t.glow} !important;
      --mono-link: ${t.primary} !important;
      --studio-action: ${t.primary} !important;
      --studio-action-hover: ${t.dark} !important;
      --studio-action-soft: ${t.cardLight} !important;
      --os-leaf: ${t.primary} !important;
      --os-forest: ${t.deepDark} !important;
      --os-focus: ${t.primary} !important;
    }
    html:not(.dark) .workspace-shell.wk-paper-studio.wk-paper-home {
      --mono-link: ${t.primary} !important;
      --studio-action: ${t.primary} !important;
      --studio-action-hover: ${t.dark} !important;
      --studio-action-soft: ${t.cardLight} !important;
    }
    html:not(.dark) .feature-workspace {
      --fw-accent: ${t.primary} !important;
      --fw-dark: ${t.deepDark} !important;
      --fw-soft: ${t.cardLight} !important;
      --os-focus: ${t.primary} !important;
      --page-accent: ${t.primary} !important;
      --page-accent-2: ${t.accent} !important;
      --page-soft: ${t.cardLight} !important;
      --page-ink: ${t.deepDark} !important;
    }
    .dark .feature-workspace {
      --fw-accent: ${t.primary} !important;
      --os-focus: ${t.cardLight} !important;
      --page-accent: ${t.primary} !important;
      --page-accent-2: ${t.dark} !important;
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
    html:not(.dark) body {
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
    html:not(.dark) .text-teal-500, html:not(.dark) .text-teal-600, html:not(.dark) .text-teal-700, .text-primary-500, .text-primary-600 {
      color: ${t.primary} !important;
    }
    html:not(.dark) .text-teal-950, html:not(.dark) .text-teal-900 {
      color: ${t.accent} !important;
    }
    html:not(.dark) .hover\\:text-teal-600:hover, html:not(.dark) .hover\\:text-teal-500:hover, html:not(.dark) .group:hover .group-hover\\:text-teal-600 {
      color: ${t.dark} !important;
    }

    /* Borders */
    .border-teal-500, .border-teal-600, .border-b-teal-500, .focus\\:ring-teal-500:focus, .focus\\:border-teal-500:focus {
      border-color: ${t.primary} !important;
    }
    .hover\\:border-teal-500:hover {
      border-color: ${t.primary} !important;
    }

    /* Light tints & badges (guarded for light mode so dark mode never leaks) */
    html:not(.dark) .bg-teal-50, html:not(.dark) .bg-teal-50\\/50, html:not(.dark) .bg-teal-500\\/5, html:not(.dark) .bg-teal-500\\/10 {
      background-color: ${t.light} !important;
    }
    html:not(.dark) .bg-teal-100, html:not(.dark) .hover\\:bg-teal-100:hover {
      background-color: ${t.cardLight} !important;
    }
    html:not(.dark) .border-teal-500\\/10, html:not(.dark) .border-teal-500\\/20, html:not(.dark) .border-teal-100, html:not(.dark) .border-teal-200 {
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
    html:not(.dark) .control-workspace .text-indigo-600,
    html:not(.dark) .control-workspace .text-indigo-700,
    html:not(.dark) .control-workspace .text-indigo-800 {
      color: ${t.primary} !important;
    }
    html:not(.dark) .control-workspace .bg-indigo-50,
    html:not(.dark) .control-workspace .bg-indigo-50\\/60,
    html:not(.dark) .control-workspace .bg-indigo-50\\/70,
    html:not(.dark) .control-workspace .hover\\:bg-indigo-50\\/70:hover,
    html:not(.dark) .control-workspace .from-indigo-50 {
      background-color: ${t.light} !important;
      --tw-gradient-from: ${t.light} var(--tw-gradient-from-position) !important;
    }
    html:not(.dark) .control-workspace .bg-indigo-100,
    html:not(.dark) .control-workspace .bg-indigo-100\\/70 {
      background-color: ${t.cardLight} !important;
    }
    html:not(.dark) .control-workspace .border-indigo-100,
    html:not(.dark) .control-workspace .border-indigo-200,
    html:not(.dark) .control-workspace .border-indigo-200\\/80,
    html:not(.dark) .control-workspace .hover\\:border-indigo-200:hover,
    html:not(.dark) .control-workspace .hover\\:border-indigo-400:hover {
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
    html:not(.dark) .wk-organic-studio .wk-top-link.wk-top-active,
    html:not(.dark) .wk-top-link.wk-top-active {
      color: ${t.primary} !important;
    }

    /* Canvas & Studio Page Backgrounds */
    html:not(.dark) .workspace-shell.wk-paper-studio,
    html:not(.dark) .workspace-shell.wk-paper-studio.wk-paper-home {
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
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-management,
    html:not(.dark) .wk-management {
      background: ${t.light} !important;
      border: 1px solid ${t.cardLight} !important;
    }
    html:not(.dark) .wk-management .wk-eyebrow {
      background: ${t.cardLight} !important;
      color: ${t.accent} !important;
    }
    html:not(.dark) .wk-management .wk-management-links a,
    html:not(.dark) .wk-management a {
      color: ${t.primary} !important;
    }
    html:not(.dark) .wk-management .wk-management-links a:hover,
    html:not(.dark) .wk-management a:hover {
      color: ${t.dark} !important;
    }
    .wk-approval-summary i,
    .wk-approval-summary svg {
      color: ${t.primary} !important;
    }

    /* Community Access & Links on Home */
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-studio-community-links button:hover {
      background: ${t.cardLight} !important;
    }
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-documents-empty {
      background: ${t.light} !important;
      border-color: ${t.cardLight} !important;
    }
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-empty-file {
      color: ${t.primary} !important;
    }
    html:not(.dark) .wk-announcement-list li button:hover strong {
      color: ${t.primary} !important;
    }
    html:not(.dark) .wk-discussion-icon {
      color: ${t.primary} !important;
    }
    html:not(.dark) .wk-discussion-list li button:hover strong {
      color: ${t.primary} !important;
    }

    /* Admin Dashboard Metric Grids */
    html:not(.dark) #panel-dashboard > .grid:has(#metric-new-users) > div {
      background: ${t.light} !important;
      border-color: ${t.cardLight} !important;
    }
    #panel-dashboard > .grid:has(#total-guru) > div:hover {
      border-color: ${t.primary} !important;
    }

    /* AI Monitor & Slide Studio */
    html:not(.dark) .ai-generation-notice {
      background: ${t.cardLight} !important;
      border-color: ${t.primary}33 !important;
      border-top-color: ${t.primary} !important;
      color: ${t.deepDark} !important;
    }
    html:not(.dark) .slide-classroom-studio {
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
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-studio-launch-cp {
      background: ${t.cardLight} !important;
      border: 1px solid ${t.primary}33 !important;
      color: ${t.deepDark} !important;
    }
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-dashboard .wk-studio-launch-cp .wk-studio-launch-icon,
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-studio-launch-cp .wk-studio-launch-icon {
      background: #ffffff !important;
      color: ${t.primary} !important;
      border: 1px solid ${t.primary}28 !important;
    }
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-studio-launch-cp small {
      color: ${t.accent}dd !important;
    }
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-support-tool-icon,
    html:not(.dark) .wk-paper-studio.wk-paper-home .wk-green-dashboard .wk-support-tool:hover {
      color: ${t.primary} !important;
    }
    .wk-paper-studio.wk-paper-home .wk-green-dashboard button:focus-visible {
      outline-color: ${t.primary} !important;
    }
    html:not(.dark) .wk-paper-studio .wk-paper-dashboard .wk-open-document,
    html:not(.dark) .wk-open-document {
      background: ${t.cardLight} !important;
      color: ${t.accent} !important;
      border: 1px solid ${t.primary}22 !important;
    }
    html:not(.dark) .wk-paper-studio .wk-paper-dashboard .wk-open-document:hover,
    html:not(.dark) .wk-open-document:hover {
      background: ${t.light} !important;
      color: ${t.primary} !important;
      border-color: ${t.primary} !important;
    }
    html:not(.dark) .wk-section-kicker {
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
    html:not(.dark) #panel-dashboard > .grid:has(#total-guru) > div > div:first-child > span:first-child {
      background: ${t.cardLight} !important;
      color: ${t.primary} !important;
      border-color: ${t.primary}33 !important;
    }
    #panel-dashboard > .grid:has(#total-guru) > div:hover {
      border-color: ${t.primary}66 !important;
    }
    #panel-dashboard :is(#dash-period-7, #dash-period-30, #dash-period-90, #density-comfort-btn, #density-compact-btn):is(.bg-primary-600, .bg-indigo-600) {
      background-color: ${t.primary} !important;
      border-color: ${t.primary} !important;
      color: #ffffff !important;
    }
    #panel-dashboard :is(#dash-period-7, #dash-period-30, #dash-period-90, #density-comfort-btn, #density-compact-btn):is(.bg-primary-600, .bg-indigo-600):hover {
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
    html:not(.dark) .feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag:not(.active),
    html:not(.dark) #profil-tags .rpp-tag:not(.active) {
      background: ${t.cardLight} !important;
      border: 1px solid ${t.primary}44 !important;
      color: ${t.accent} !important;
    }
    html:not(.dark) .feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag:not(.active):hover,
    html:not(.dark) #profil-tags .rpp-tag:not(.active):hover {
      background: ${t.light} !important;
      border-color: ${t.primary} !important;
      color: ${t.primary} !important;
    }
    html .feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag.active,
    html #profil-tags .rpp-tag.active,
    html .feature-workspace[data-feature-page="rpp"] #profil-tags .rpp-tag.active:hover,
    html #profil-tags .rpp-tag.active:hover {
      background: ${t.primary} !important;
      border-color: ${t.dark} !important;
      color: #ffffff !important;
      box-shadow: 0 0 0 3px ${t.glow} !important;
    }

    /* Step Badges, Section Title Icons & Accents */
    html:not(.dark) .feature-workspace .fw-heading-icon,
    html:not(.dark) .fw-section-title > i,
    html:not(.dark) .fw-section-title i {
      color: ${t.primary} !important;
    }
    html:not(.dark) .feature-workspace .fw-badge,
    html:not(.dark) .feature-workspace[data-feature-page] .fw-badge {
      background-color: ${t.cardLight} !important;
      color: ${t.accent} !important;
      border-color: ${t.primary}44 !important;
    }
    html:not(.dark) .feature-workspace[data-feature-page] .fw-form-progress .fw-progress-steps > li.done .fw-step-count {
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
    html:not(.dark) .ui-loading-card i,
    html:not(.dark) .ui-page-loading i {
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

function htmlText(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));
}

declare const __BUILD_VERSION__: string | undefined;
const STATIC_APP_VERSION: string = (typeof __BUILD_VERSION__ === 'string' && __BUILD_VERSION__)
  ? __BUILD_VERSION__
  : '20261213';

export function renderHTML(initialTheme: string = 'teal', profile: Record<string, string> = {}): string {
  const APP_VERSION = STATIC_APP_VERSION;
  const theme = THEME_PRESETS[initialTheme] || THEME_PRESETS.teal;
  const themeCss = getThemeCss(initialTheme);
  const appName = htmlText(profile.app_name || 'RuangKKG');
  const orgName = htmlText(profile.nama_kkg || 'Untuk guru SD Indonesia');
  const appUrl = htmlText(profile.app_url || profile.website_kkg || '');
  const contact = htmlText(profile.email_kkg || '');
  const contactLink = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email_kkg || '')
    ? `<a href="mailto:${contact}">${contact}</a>`
    : '<span>Kontak pengurus belum dikonfigurasi</span>';
  const cleanAppUrl = (profile.app_url || profile.website_kkg || '').replace(/\/+$/, '');
  const logoUrl = cleanAppUrl ? `${cleanAppUrl}/logo.png` : (profile.logo_url || '/logo.png');
  const ogImageUrl = cleanAppUrl ? `${cleanAppUrl}/logo.png?v=${APP_VERSION}` : '/logo.png';
  const bootProfile = JSON.stringify(profile).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="id" class="scroll-smooth light" data-theme="light" data-color-theme="${theme.id}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${appName} | ${orgName}</title>
    <meta name="description" content="RuangKKG membantu guru SD di KKG menganalisis CP, menyusun draf RPP dan asesmen, serta menyiapkan slide dan game edukasi dalam satu ruang kerja.">
  <meta name="author" content="${orgName}">
    <meta property="og:title" content="${appName} | ${orgName}">
    <meta property="og:description" content="Analisis CP, draf RPP dan asesmen, slide, serta game edukasi untuk guru SD di KKG.">
  <meta property="og:url" content="${appUrl}">
  <meta property="og:site_name" content="${appName}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${htmlText(ogImageUrl)}">
  <meta property="og:image:secure_url" content="${htmlText(ogImageUrl)}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="400">
  <meta property="og:image:height" content="400">
  <meta property="og:image:alt" content="Logo ${orgName}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${appName} | ${orgName}">
  <meta name="twitter:description" content="Analisis CP, draf RPP dan asesmen, slide, serta game edukasi untuk guru SD di KKG.">
  <meta name="twitter:image" content="${htmlText(ogImageUrl)}">
  <meta name="theme-color" content="${theme.primary}">
  <meta name="color-scheme" content="light">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="${appName}">

  <link rel="icon" href="${htmlText(logoUrl)}">
  <link rel="apple-touch-icon" href="${htmlText(logoUrl)}">
   <link rel="manifest" href="/api/settings/manifest">
   <script>window.__KKG_ORGANIZATION__ = ${bootProfile};</script>
  
  <link rel="stylesheet" href="/static/style.css?v=${APP_VERSION}">

  <style id="dynamic-theme-style">${themeCss}</style>
  <style id="boot-shell-style">
    #boot-skeleton { display: none; }
    html.kkg-boot-auth #landing-root { display: none !important; }
    html.kkg-boot-auth #boot-skeleton {
      display: flex; min-height: 60vh; align-items: center; justify-content: center;
      color: var(--color-text-secondary); font-size: 0.95rem;
    }
  </style>

  <script>
    (function() {
      try {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
        document.documentElement.setAttribute('data-theme', 'light');
        if (localStorage.getItem('kkg-theme') === 'dark') {
          localStorage.setItem('kkg-theme', 'light');
        }
        var localTheme = localStorage.getItem('kkg_theme_color');
        if (localTheme && localTheme !== '${theme.id}') {
          document.documentElement.setAttribute('data-color-theme', localTheme);
        } else if (!localTheme) {
          localStorage.setItem('kkg_theme_color', '${theme.id}');
        }
        var fontScale = localStorage.getItem('kkg_font_scale');
        if (fontScale === 'large' || fontScale === 'xlarge') {
          document.documentElement.setAttribute('data-font-scale', fontScale);
        }
      } catch (e) {}
    })();
  </script>

  <link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.5.0/css/all.min.css" rel="stylesheet">
  
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Cinzel:wght@600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,500&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/static/landing-redesign.css?v=${APP_VERSION}">
</head>
<body class="bg-[var(--color-bg-secondary)] text-[var(--color-text-primary)] antialiased selection:bg-primary-500 selection:text-white">
  <script>
    // Hide the pre-rendered public landing shell before first paint when the
    // UI-only login marker is present (logged-in browser, hard reload). Auth
    // decisions still happen in JS after /auth/me resolves; this only avoids
    // the landing flash. Crawlers/visitors without the marker are unaffected.
    (function() {
      try {
        if (/(?:^|;\\s*)kkg_logged_in=1(?:;|$)/.test(document.cookie)) {
          document.documentElement.classList.add('kkg-boot-auth');
        }
      } catch (e) {}
    })();
  </script>
  <div id="a11y-live-region" role="status" aria-live="polite" aria-atomic="true" class="sr-only"></div>
  <div id="boot-skeleton" aria-hidden="true"><span>Memuat RuangKKG…</span></div>
  <script>
    if (typeof window.announce !== 'function') {
      window.announce = function(message, priority) {
        var el = document.getElementById('a11y-live-region');
        if (!el) return;
        el.setAttribute('aria-live', priority === 'assertive' ? 'assertive' : 'polite');
        el.textContent = '';
        requestAnimationFrame(function() {
          el.textContent = String(message || '');
        });
      };
    }
  </script>
  <div id="app">
    <!-- Pre-rendered Semantic Landing Page (Paket 1 Redesign) -->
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
      <a href="/login" onclick="window.navigate && window.navigate('login'); return false;" class="btn btn-primary btn-sm">Masuk Portal</a>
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
  <a href="/login" onclick="window.navigate && window.navigate('login'); return false;" class="btn btn-primary">Masuk atau Daftar</a>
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
          <a class="btn btn-primary" href="/login" onclick="window.navigate && window.navigate('login'); return false;">Masuk Portal
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </a>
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
          <a href="/login" onclick="window.navigate && window.navigate('login'); return false;" class="btn btn-sm btn-accent mod-next-btn">
              Masuk &amp; Gunakan 5 Modul
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </a>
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
        <p>Baca <a href="/privacy-policy" onclick="window.navigate && window.navigate('privacy-policy'); return false;">Kebijakan Privasi</a> untuk informasi pengelolaan data. Untuk pertanyaan layanan pengurus ${orgName}, hubungi ${contactLink}.</p>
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
            <p>Informasi tentang data akun dan dokumen yang Anda simpan tersedia dalam <a href="/privacy-policy" onclick="window.navigate && window.navigate('privacy-policy'); return false;">Kebijakan Privasi</a>. Jika ada pertanyaan tentang data Anda, hubungi ${contactLink}.</p>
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
            <p>Panduan penggunaan dan bantuan layanan tersedia melalui pengurus ${orgName}: ${contactLink}.</p>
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
        <a href="/login" onclick="window.navigate && window.navigate('login'); return false;" class="btn btn-accent">Masuk Portal
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </a>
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
          <li>${contactLink}</li>
        </ul>
      </div>
    </div>
    <div class="foot-bottom">
      <span>© ${new Date().getFullYear()} ${appName} · ${orgName}</span>
      <div class="links"><a href="/terms" onclick="window.navigate && window.navigate('terms'); return false;">Syarat &amp; Ketentuan</a><a href="/privacy-policy" onclick="window.navigate && window.navigate('privacy-policy'); return false;">Kebijakan Privasi</a>${contactLink}</div>
    </div>
  </div>
</footer>

    </div>
  </div>

  <script>window.__APP_VERSION__ = '${APP_VERSION}';</script>
  <script src="/static/js/profil-lulusan-data.js?v=${APP_VERSION}"></script>
  <script type="module" src="/static/js/main.js?v=${APP_VERSION}"></script>

  <!-- SVG Clip Path for Organic Shapes -->
  <svg width="0" height="0" class="absolute">
    <defs>
      <clipPath id="organic-clip" clipPathUnits="objectBoundingBox">
        <path d="M0.1,0.2 C0.3,0.1 0.5,0.05 0.7,0.1 C0.9,0.15 1,0.3 1,0.5 C1,0.7 0.9,0.9 0.7,0.95 C0.5,1 0.3,0.9 0.1,0.8 C-0.1,0.7 0,0.3 0.1,0.2 Z" />
      </clipPath>
    </defs>
  </svg>
</body>
</html>`;
}


