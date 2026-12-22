/**
 * arcade-fx.js — Lazy Shared Visual Kit for IFP SD Arcade Games
 * Menyediakan maskot SVG ekspresif, 11 ilustrasi adegan mini untuk Hub,
 * partikel burst & skor melayang berbasis GPU, podium juara TV, dan modal bahas guru.
 * 100% offline, XSS-safe, hemat performa IFP, dan konsisten memakai istilah "murid".
 */

import { cleanupConfetti } from './audio.js';

const MAX_ACTIVE_PARTICLES = 40;
const _activeParticles = new Set();
const _pendingTimers = new Set();
const _pendingRafs = new Set();
let _svgUid = 0;

const SAFE_CSS_COLORS = new Set([
  'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'cyan', 'teal',
  'indigo', 'violet', 'gold', 'silver', 'white', 'black', 'coral', 'crimson',
  'dodgerblue', 'forestgreen', 'goldenrod', 'limegreen', 'navy', 'orchid', 'tomato', 'turquoise',
]);

function sanitizeCssColor(value) {
  if (typeof value !== 'string') return '';
  const s = value.trim();
  if (!s || s.length > 48) return '';
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return s;
  if (/^(?:rgb|hsl)a?\(\s*[0-9.%\s,/]+\)$/.test(s)) return s;
  if (/^var\(--[a-zA-Z0-9_-]+\)$/.test(s)) return s;
  if (SAFE_CSS_COLORS.has(s.toLowerCase())) return s.toLowerCase();
  return '';
}

function resolveFxContainer(requestedContainer) {
  if (typeof document === 'undefined') return null;
  const defaultHost =
    document.fullscreenElement ||
    document.getElementById('ifp-game-stage') ||
    document.body;
  if (!requestedContainer) return defaultHost;
  const isFsActive =
    Boolean(document.fullscreenElement) ||
    Boolean(document.body && document.body.classList.contains('is-ifp-fullscreen'));
  if (requestedContainer === document.body && isFsActive) {
    return defaultHost;
  }
  if (
    document.fullscreenElement &&
    typeof document.fullscreenElement.contains === 'function' &&
    !document.fullscreenElement.contains(requestedContainer)
  ) {
    return document.fullscreenElement;
  }
  return requestedContainer;
}

function scheduleDoubleRaf(fn) {
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    const outerId = window.requestAnimationFrame(() => {
      _pendingRafs.delete(outerId);
      const innerId = window.requestAnimationFrame(() => {
        _pendingRafs.delete(innerId);
        try { fn(); } catch (_) {}
      });
      _pendingRafs.add(innerId);
    });
    _pendingRafs.add(outerId);
  } else {
    scheduleCleanupTimer(fn, 16);
  }
}

function nextSvgUid(prefix) {
  _svgUid += 1;
  return `afx-${prefix}-${_svgUid}`;
}

function prefersReducedMotion() {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch (_) {
    return false;
  }
}

function pruneActiveParticles() {
  for (const el of _activeParticles) {
    if (!el || !el.isConnected) {
      _activeParticles.delete(el);
    }
  }
}

function scheduleCleanupTimer(fn, delayMs) {
  const timerId = setTimeout(() => {
    _pendingTimers.delete(timerId);
    try { fn(); } catch (_) {}
  }, delayMs);
  _pendingTimers.add(timerId);
  return timerId;
}

function resolveAnchorXY(anchorOrXY, container) {
  const fallbackX = typeof window !== 'undefined' ? (window.innerWidth || 640) * 0.5 : 320;
  const fallbackY = typeof window !== 'undefined' ? (window.innerHeight || 480) * 0.45 : 220;

  let clientX = fallbackX;
  let clientY = fallbackY;

  if (anchorOrXY) {
    if (Array.isArray(anchorOrXY) && anchorOrXY.length >= 2) {
      const nx = Number(anchorOrXY[0]);
      const ny = Number(anchorOrXY[1]);
      if (Number.isFinite(nx) && Number.isFinite(ny)) {
        clientX = nx;
        clientY = ny;
      }
    } else if (typeof anchorOrXY.getBoundingClientRect === 'function') {
      try {
        const rect = anchorOrXY.getBoundingClientRect();
        if (rect && (rect.width > 0 || rect.height > 0 || rect.left !== 0 || rect.top !== 0)) {
          clientX = rect.left + rect.width * 0.5;
          clientY = rect.top + rect.height * 0.5;
        }
      } catch (_) {}
    } else if (typeof anchorOrXY === 'object') {
      const nx = Number(anchorOrXY.x ?? anchorOrXY.clientX);
      const ny = Number(anchorOrXY.y ?? anchorOrXY.clientY);
      if (Number.isFinite(nx) && Number.isFinite(ny)) {
        clientX = nx;
        clientY = ny;
      }
    }
  }

  const isViewportHost =
    !container ||
    (typeof document !== 'undefined' &&
      (container === document.body ||
        container === document.documentElement ||
        container === document.fullscreenElement ||
        container.id === 'ifp-game-stage'));
  if (isViewportHost) {
    return { x: clientX, y: clientY, positionMode: 'fixed' };
  }

  try {
    const cRect = container.getBoundingClientRect();
    return {
      x: clientX - cRect.left,
      y: clientY - cRect.top,
      positionMode: 'absolute',
    };
  } catch (_) {
    return { x: clientX, y: clientY, positionMode: 'fixed' };
  }
}

/**
 * 1. XSS-safe HTML escaper untuk semua label dinamis di game SD
 */
export function escapeArcadeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 2. Maskot SVG Ekspresif (4 tema x 5 suasana hati + balon ucapan opsional)
 */
export function renderMascot(mood = 'idle', opts = {}) {
  const {
    theme = 'garuda',
    label = '',
    size = 64,
    className = '',
  } = opts || {};

  const safeTheme = ['garuda', 'star', 'kancil', 'astro'].includes(theme) ? theme : 'garuda';
  const safeMood = ['idle', 'correct', 'wrong', 'combo', 'victory'].includes(mood) ? mood : 'idle';
  const safeSize = Math.max(28, Math.min(240, Math.round(Number(size) || 64)));
  const safeClass = escapeArcadeHtml(className);
  const id = nextSvgUid(`m-${safeTheme}`);

  const moodAnimClass =
    safeMood === 'correct' || safeMood === 'victory'
      ? 'arcade-pop'
      : safeMood === 'wrong'
        ? 'arcade-wiggle'
        : 'arcade-bob-gentle';

  // Ekspresi mata dan mulut bersama (dikalibrasi ke kanvas 100x100, wajah sekitar y=46..68)
  const renderFace = (eyeY = 50, mouthY = 63, isBeak = false, eyeColor = '#1e293b') => {
    let eyes = '';
    let mouth = '';
    let props = '';

    if (safeMood === 'combo') {
      // Kacamata bintang keren + aura emas
      eyes = `
        <g>
          <polygon points="36,${eyeY - 11} 39,${eyeY - 4} 47,${eyeY - 4} 41,${eyeY + 1} 43,${eyeY + 9} 36,${eyeY + 4} 29,${eyeY + 9} 31,${eyeY + 1} 25,${eyeY - 4} 33,${eyeY - 4}" fill="#fbbf24" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/>
          <polygon points="64,${eyeY - 11} 67,${eyeY - 4} 75,${eyeY - 4} 69,${eyeY + 1} 71,${eyeY + 9} 64,${eyeY + 4} 57,${eyeY + 9} 59,${eyeY + 1} 53,${eyeY - 4} 61,${eyeY - 4}" fill="#fbbf24" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/>
          <line x1="45" y1="${eyeY - 1}" x2="55" y2="${eyeY - 1}" stroke="#b45309" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="35" cy="${eyeY - 2}" r="2.2" fill="#fffbeb"/>
          <circle cx="63" cy="${eyeY - 2}" r="2.2" fill="#fffbeb"/>
        </g>`;
    } else if (safeMood === 'correct' || safeMood === 'victory') {
      // Mata berbinar ceria
      eyes = `
        <g>
          <circle cx="37" cy="${eyeY}" r="6.2" fill="${eyeColor}"/>
          <circle cx="63" cy="${eyeY}" r="6.2" fill="${eyeColor}"/>
          <polygon points="37,${eyeY - 4.2} 38.3,${eyeY - 1.2} 41.4,${eyeY - 0.8} 39,${eyeY + 1.1} 39.7,${eyeY + 4} 37,${eyeY + 2.3} 34.3,${eyeY + 4} 35,${eyeY + 1.1} 32.6,${eyeY - 0.8} 35.7,${eyeY - 1.2}" fill="#fef08a"/>
          <polygon points="63,${eyeY - 4.2} 64.3,${eyeY - 1.2} 67.4,${eyeY - 0.8} 65,${eyeY + 1.1} 65.7,${eyeY + 4} 63,${eyeY + 2.3} 60.3,${eyeY + 4} 61,${eyeY + 1.1} 58.6,${eyeY - 0.8} 61.7,${eyeY - 1.2}" fill="#fef08a"/>
        </g>`;
    } else if (safeMood === 'wrong') {
      // Mata "ups" ramah & menyemangati
      eyes = `
        <g>
          <circle cx="37" cy="${eyeY}" r="6" fill="#ffffff" stroke="${eyeColor}" stroke-width="2"/>
          <circle cx="63" cy="${eyeY}" r="6" fill="#ffffff" stroke="${eyeColor}" stroke-width="2"/>
          <circle cx="38" cy="${eyeY + 0.5}" r="3" fill="${eyeColor}"/>
          <circle cx="62" cy="${eyeY + 0.5}" r="3" fill="${eyeColor}"/>
          <path d="M31 ${eyeY - 9} Q37 ${eyeY - 12} 43 ${eyeY - 8}" fill="none" stroke="${eyeColor}" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M57 ${eyeY - 8} Q63 ${eyeY - 12} 69 ${eyeY - 9}" fill="none" stroke="${eyeColor}" stroke-width="2.2" stroke-linecap="round"/>
        </g>`;
    } else {
      // Idle ceria
      eyes = `
        <g>
          <circle cx="37" cy="${eyeY}" r="5.5" fill="${eyeColor}"/>
          <circle cx="63" cy="${eyeY}" r="5.5" fill="${eyeColor}"/>
          <circle cx="35.2" cy="${eyeY - 2}" r="2.1" fill="#ffffff"/>
          <circle cx="61.2" cy="${eyeY - 2}" r="2.1" fill="#ffffff"/>
          <circle cx="39" cy="${eyeY + 1.8}" r="1.1" fill="#ffffff"/>
          <circle cx="65" cy="${eyeY + 1.8}" r="1.1" fill="#ffffff"/>
        </g>`;
    }

    if (isBeak) {
      if (safeMood === 'correct' || safeMood === 'victory' || safeMood === 'combo') {
        mouth = `
          <path d="M42 ${mouthY - 4} Q50 ${mouthY - 10} 58 ${mouthY - 4} L50 ${mouthY + 9} Z" fill="#f97316" stroke="#c2410c" stroke-width="1.8" stroke-linejoin="round"/>
          <path d="M45 ${mouthY - 1} Q50 ${mouthY + 5} 55 ${mouthY - 1}" fill="#fb7185"/>`;
      } else if (safeMood === 'wrong') {
        mouth = `
          <path d="M43 ${mouthY - 3} Q50 ${mouthY - 8} 57 ${mouthY - 3} L50 ${mouthY + 5} Z" fill="#fb923c" stroke="#c2410c" stroke-width="1.8" stroke-linejoin="round"/>
          <ellipse cx="50" cy="${mouthY + 5.5}" rx="3.2" ry="2.2" fill="#be123c"/>`;
      } else {
        mouth = `
          <path d="M43 ${mouthY - 4} Q50 ${mouthY - 9} 57 ${mouthY - 4} L50 ${mouthY + 6} Z" fill="#f97316" stroke="#c2410c" stroke-width="1.8" stroke-linejoin="round"/>`;
      }
    } else if (safeMood === 'correct' || safeMood === 'victory') {
      mouth = `
        <path d="M39 ${mouthY - 2} Q50 ${mouthY + 12} 61 ${mouthY - 2} Z" fill="#f43f5e" stroke="${eyeColor}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M44 ${mouthY + 3} Q50 ${mouthY + 7} 56 ${mouthY + 3}" fill="#fda4af"/>`;
    } else if (safeMood === 'combo') {
      mouth = `<path d="M40 ${mouthY} Q50 ${mouthY + 9} 60 ${mouthY - 2}" fill="none" stroke="${eyeColor}" stroke-width="3" stroke-linecap="round"/>`;
    } else if (safeMood === 'wrong') {
      mouth = `<ellipse cx="50" cy="${mouthY + 2}" rx="4.5" ry="3.8" fill="#fb7185" stroke="${eyeColor}" stroke-width="2"/>`;
    } else {
      mouth = `<path d="M42 ${mouthY} Q50 ${mouthY + 8} 58 ${mouthY}" fill="none" stroke="${eyeColor}" stroke-width="2.8" stroke-linecap="round"/>`;
    }

    // Properti mood di sekitar kepala
    if (safeMood === 'victory') {
      props = `
        <g>
          <path d="M33 20 L38 6 L50 15 L62 6 L67 20 Z" fill="#facc15" stroke="#b45309" stroke-width="2" stroke-linejoin="round"/>
          <circle cx="38" cy="6" r="2.6" fill="#f43f5e"/>
          <circle cx="50" cy="12" r="2.8" fill="#38bdf8"/>
          <circle cx="62" cy="6" r="2.6" fill="#10b981"/>
          <circle cx="14" cy="24" r="3" fill="#facc15"/>
          <circle cx="88" cy="22" r="3.2" fill="#34d399"/>
          <path d="M84 68 h10 v6 a5 5 0 0 1 -10 0 z" fill="#fbbf24" stroke="#b45309" stroke-width="1.6"/>
          <line x1="89" y1="79" x2="89" y2="85" stroke="#b45309" stroke-width="2"/>
          <line x1="85" y1="85" x2="93" y2="85" stroke="#b45309" stroke-width="2" stroke-linecap="round"/>
        </g>`;
    } else if (safeMood === 'combo') {
      props = `
        <g>
          <circle cx="50" cy="52" r="44" fill="none" stroke="#fbbf24" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.85"/>
          <polygon points="15,18 17,23 22,25 17,27 15,32 13,27 8,25 13,23" fill="#facc15"/>
          <polygon points="86,16 88,21 93,23 88,25 86,30 84,25 79,23 84,21" fill="#fb923c"/>
        </g>`;
    } else if (safeMood === 'correct') {
      props = `
        <g>
          <polygon points="16,22 18,27 23,29 18,31 16,36 14,31 9,29 14,27" fill="#34d399"/>
          <polygon points="85,20 87,24 91,26 87,28 85,32 83,28 79,26 83,24" fill="#fbbf24"/>
        </g>`;
    } else if (safeMood === 'wrong') {
      props = `
        <path d="M84 22 Q90 31 84 35 Q78 31 84 22 Z" fill="#38bdf8" stroke="#0284c7" stroke-width="1.5"/>`;
    }

    return `
      <ellipse cx="27" cy="${eyeY + 8}" rx="5.2" ry="3.2" fill="#fb7185" opacity="0.45"/>
      <ellipse cx="73" cy="${eyeY + 8}" rx="5.2" ry="3.2" fill="#fb7185" opacity="0.45"/>
      ${eyes}
      ${mouth}
      ${props}
    `;
  };

  let bodySvg = '';
  let ariaLabel = 'Maskot Game SD';

  if (safeTheme === 'garuda') {
    ariaLabel = 'Maskot Garuda Ceria';
    bodySvg = `
      <defs>
        <linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="55%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#d97706"/>
        </linearGradient>
      </defs>
      <!-- Sayap mungil -->
      <path d="M18 58 Q6 46 14 35 Q24 41 25 54 Z" fill="#f59e0b" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>
      <path d="M82 58 Q94 46 86 35 Q76 41 75 54 Z" fill="#f59e0b" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>
      <!-- Jambul Garuda -->
      <path d="M40 24 Q42 9 50 14 Q57 6 60 22 Q67 14 66 28 Z" fill="#ef4444" stroke="#991b1b" stroke-width="2" stroke-linejoin="round"/>
      <!-- Kepala & Tubuh -->
      <circle cx="50" cy="54" r="32" fill="url(#${id}-g)" stroke="#92400e" stroke-width="2.5"/>
      <ellipse cx="50" cy="58" rx="24" ry="20" fill="#fffbeb"/>
      <!-- Syal Merah Putih -->
      <path d="M27 77 Q50 86 73 77 L70 86 Q50 93 30 86 Z" fill="#ef4444" stroke="#991b1b" stroke-width="1.8"/>
      <path d="M31 83 Q50 89 69 83 L67 88 Q50 94 33 88 Z" fill="#ffffff"/>
      ${renderFace(50, 62, true)}
    `;
  } else if (safeTheme === 'star') {
    ariaLabel = 'Maskot Bintang Ceria';
    bodySvg = `
      <defs>
        <radialGradient id="${id}-s" cx="45%" cy="35%" r="65%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="55%" stop-color="#facc15"/>
          <stop offset="100%" stop-color="#f59e0b"/>
        </radialGradient>
      </defs>
      <path d="M50 11 L61 34 L87 38 L68 56 L73 83 L50 70 L27 83 L32 56 L13 38 L39 34 Z" fill="url(#${id}-s)" stroke="#b45309" stroke-width="2.6" stroke-linejoin="round"/>
      ${renderFace(48, 60, false)}
    `;
  } else if (safeTheme === 'kancil') {
    ariaLabel = 'Maskot Si Kancil Pintar';
    bodySvg = `
      <defs>
        <linearGradient id="${id}-k" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fdba74"/>
          <stop offset="100%" stop-color="#ea580c"/>
        </linearGradient>
      </defs>
      <!-- Telinga Kancil -->
      <ellipse cx="25" cy="30" rx="9" ry="16" transform="rotate(-24 25 30)" fill="#f97316" stroke="#9a3412" stroke-width="2.2"/>
      <ellipse cx="26" cy="31" rx="4.5" ry="9" transform="rotate(-24 26 31)" fill="#ffedd5"/>
      <ellipse cx="75" cy="30" rx="9" ry="16" transform="rotate(24 75 30)" fill="#f97316" stroke="#9a3412" stroke-width="2.2"/>
      <ellipse cx="74" cy="31" rx="4.5" ry="9" transform="rotate(24 74 31)" fill="#ffedd5"/>
      <!-- Tanduk mungil -->
      <path d="M40 24 L37 14 M60 24 L63 14" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
      <!-- Wajah -->
      <circle cx="50" cy="54" r="30" fill="url(#${id}-k)" stroke="#9a3412" stroke-width="2.4"/>
      <ellipse cx="50" cy="63" rx="18" ry="14" fill="#fff7ed"/>
      <ellipse cx="50" cy="57" rx="4.5" ry="3.2" fill="#451a03"/>
      <!-- Syal hijau toska -->
      <path d="M30 79 Q50 87 70 79 L67 88 Q50 94 33 88 Z" fill="#14b8a6" stroke="#0f766e" stroke-width="1.8"/>
      ${renderFace(47, 65, false)}
    `;
  } else {
    ariaLabel = 'Maskot Astro Penjelajah';
    bodySvg = `
      <defs>
        <linearGradient id="${id}-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#e0f2fe"/>
          <stop offset="100%" stop-color="#93c5fd"/>
        </linearGradient>
        <linearGradient id="${id}-v" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
      </defs>
      <!-- Antena bintang -->
      <line x1="50" y1="22" x2="50" y2="11" stroke="#0284c7" stroke-width="3" stroke-linecap="round"/>
      <circle cx="50" cy="9" r="4.5" fill="#facc15" stroke="#b45309" stroke-width="1.6"/>
      <!-- Penutup telinga helm -->
      <rect x="13" y="42" width="9" height="22" rx="4.5" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>
      <rect x="78" y="42" width="9" height="22" rx="4.5" fill="#38bdf8" stroke="#0369a1" stroke-width="2"/>
      <!-- Helm Astro -->
      <circle cx="50" cy="54" r="32" fill="url(#${id}-a)" stroke="#0369a1" stroke-width="2.6"/>
      <rect x="24" y="34" width="52" height="39" rx="17" fill="url(#${id}-v)" stroke="#38bdf8" stroke-width="2"/>
      <path d="M31 40 Q38 36 45 38" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.55"/>
      <!-- Kerah baju -->
      <path d="M30 82 Q50 88 70 82 L68 90 Q50 95 32 90 Z" fill="#6366f1" stroke="#3730a3" stroke-width="1.8"/>
      ${renderFace(50, 61, false, '#38bdf8')}
    `;
  }

  const speechPill = label
    ? `<div class="relative bg-white text-slate-800 border-2 border-amber-300 rounded-2xl px-3 py-1.5 text-xs sm:text-sm font-extrabold shadow-sm leading-snug max-w-[240px]">
         <span class="block">${escapeArcadeHtml(label)}</span>
       </div>`
    : '';

  return `<div class="arcade-mascot inline-flex items-center gap-2 ${safeClass}" data-mascot-theme="${safeTheme}" data-mascot-mood="${safeMood}">
    <svg viewBox="0 0 100 100" width="${safeSize}" height="${safeSize}" class="shrink-0 drop-shadow-sm ${moodAnimClass}" role="img" aria-label="${ariaLabel}">
      ${bodySvg}
    </svg>
    ${speechPill}
  </div>`;
}

/**
 * 3. Ilustrasi Mini-Scene SVG (320x120) untuk ke-11 Game di Hub
 */
export function renderGameMiniScene(gameId) {
  const key = String(gameId || '').toLowerCase().trim().replace(/[^a-z0-9_-]/gi, '');
  const id = nextSvgUid(`sc-${key || 'def'}`);

  const wrap = (aria, inner) =>
    `<svg viewBox="0 0 320 120" class="w-full h-full object-cover block" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${escapeArcadeHtml(aria)}">${inner}</svg>`;

  switch (key) {
    case 'math':
      return wrap('Ilustrasi Duel Hitung Cepat', `
        <defs>
          <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#bae6fd"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-sky)"/>
        <circle cx="282" cy="24" r="15" fill="#fde047"/>
        <ellipse cx="64" cy="24" rx="26" ry="10" fill="#ffffff" opacity="0.9"/>
        <ellipse cx="82" cy="21" rx="18" ry="9" fill="#ffffff" opacity="0.9"/>
        <!-- Lintasan balap -->
        <rect y="64" width="320" height="56" fill="#4ade80"/>
        <rect y="74" width="320" height="38" fill="#334155"/>
        <line x1="0" y1="93" x2="320" y2="93" stroke="#fef08a" stroke-width="3" stroke-dasharray="14 10"/>
        <!-- Bendera finis -->
        <rect x="292" y="74" width="12" height="38" fill="#ffffff"/>
        <rect x="292" y="74" width="6" height="6" fill="#0f172a"/><rect x="298" y="80" width="6" height="6" fill="#0f172a"/>
        <rect x="292" y="86" width="6" height="6" fill="#0f172a"/><rect x="298" y="92" width="6" height="6" fill="#0f172a"/>
        <rect x="292" y="98" width="6" height="6" fill="#0f172a"/><rect x="298" y="104" width="6" height="6" fill="#0f172a"/>
        <!-- Mobil Merah (atas) -->
        <g transform="translate(88 68)">
          <line x1="-22" y1="10" x2="-6" y2="10" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/>
          <rect x="0" y="5" width="48" height="14" rx="6" fill="#f43f5e" stroke="#9f1239" stroke-width="2"/>
          <path d="M10 6 L17 -2 L35 -2 L41 6 Z" fill="#fda4af" stroke="#9f1239" stroke-width="1.8"/>
          <circle cx="12" cy="19" r="5" fill="#0f172a"/><circle cx="12" cy="19" r="2" fill="#e2e8f0"/>
          <circle cx="38" cy="19" r="5" fill="#0f172a"/><circle cx="38" cy="19" r="2" fill="#e2e8f0"/>
        </g>
        <!-- Mobil Biru (bawah) -->
        <g transform="translate(152 88)">
          <line x1="-20" y1="10" x2="-5" y2="10" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/>
          <rect x="0" y="5" width="48" height="14" rx="6" fill="#3b82f6" stroke="#1d4ed8" stroke-width="2"/>
          <path d="M10 6 L17 -2 L35 -2 L41 6 Z" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="1.8"/>
          <circle cx="12" cy="19" r="5" fill="#0f172a"/><circle cx="12" cy="19" r="2" fill="#e2e8f0"/>
          <circle cx="38" cy="19" r="5" fill="#0f172a"/><circle cx="38" cy="19" r="2" fill="#e2e8f0"/>
        </g>
        <!-- Gelembung operasi hitung -->
        <g font-family="system-ui,sans-serif" font-weight="900" font-size="16" text-anchor="middle">
          <circle cx="124" cy="36" r="15" fill="#f43f5e" stroke="#ffffff" stroke-width="2.5"/><text x="124" y="42" fill="#ffffff">+</text>
          <circle cx="164" cy="27" r="14" fill="#f59e0b" stroke="#ffffff" stroke-width="2.5"/><text x="164" y="33" fill="#ffffff">−</text>
          <circle cx="204" cy="38" r="15" fill="#10b981" stroke="#ffffff" stroke-width="2.5"/><text x="204" y="44" fill="#ffffff">×</text>
          <circle cx="242" cy="28" r="14" fill="#6366f1" stroke="#ffffff" stroke-width="2.5"/><text x="242" y="34" fill="#ffffff">÷</text>
        </g>
      `);

    case 'snake':
      return wrap('Ilustrasi Ular Tangga Kelas', `
        <rect width="320" height="120" fill="#ecfdf5"/>
        <!-- Papan kotak ceria -->
        <g stroke="#ffffff" stroke-width="2">
          <rect x="0" y="0" width="64" height="40" fill="#bbf7d0"/><rect x="64" y="0" width="64" height="40" fill="#fef08a"/>
          <rect x="128" y="0" width="64" height="40" fill="#bae6fd"/><rect x="192" y="0" width="64" height="40" fill="#fecdd3"/>
          <rect x="256" y="0" width="64" height="40" fill="#fde68a"/>
          <rect x="0" y="40" width="64" height="40" fill="#fde68a"/><rect x="64" y="40" width="64" height="40" fill="#ddd6fe"/>
          <rect x="128" y="40" width="64" height="40" fill="#bbf7d0"/><rect x="192" y="40" width="64" height="40" fill="#bae6fd"/>
          <rect x="256" y="40" width="64" height="40" fill="#fbcfe8"/>
          <rect x="0" y="80" width="64" height="40" fill="#bae6fd"/><rect x="64" y="80" width="64" height="40" fill="#fecdd3"/>
          <rect x="128" y="80" width="64" height="40" fill="#fef08a"/><rect x="192" y="80" width="64" height="40" fill="#bbf7d0"/>
          <rect x="256" y="80" width="64" height="40" fill="#ddd6fe"/>
        </g>
        <g font-family="system-ui,sans-serif" font-weight="800" font-size="11" fill="#0f766e" opacity="0.55">
          <text x="10" y="16">100</text><text x="74" y="16">99</text><text x="138" y="16">98</text><text x="202" y="16">97</text><text x="266" y="16">96</text>
        </g>
        <!-- Tangga kayu -->
        <g transform="rotate(16 105 62)" stroke="#b45309" stroke-width="5" stroke-linecap="round">
          <line x1="90" y1="12" x2="90" y2="112"/>
          <line x1="118" y1="12" x2="118" y2="112"/>
          <line x1="90" y1="28" x2="118" y2="28" stroke="#f59e0b" stroke-width="4"/>
          <line x1="90" y1="48" x2="118" y2="48" stroke="#f59e0b" stroke-width="4"/>
          <line x1="90" y1="68" x2="118" y2="68" stroke="#f59e0b" stroke-width="4"/>
          <line x1="90" y1="88" x2="118" y2="88" stroke="#f59e0b" stroke-width="4"/>
        </g>
        <!-- Ular ramah tersenyum -->
        <path d="M188 22 C230 20, 210 64, 248 68 C275 72, 260 105, 294 102" fill="none" stroke="#10b981" stroke-width="14" stroke-linecap="round"/>
        <path d="M188 22 C230 20, 210 64, 248 68 C275 72, 260 105, 294 102" fill="none" stroke="#a7f3d0" stroke-width="5" stroke-dasharray="6 10" stroke-linecap="round"/>
        <circle cx="182" cy="24" r="12" fill="#059669"/>
        <circle cx="178" cy="20" r="3" fill="#ffffff"/><circle cx="178" cy="20" r="1.5" fill="#0f172a"/>
        <path d="M174 28 Q181 33 187 28" fill="none" stroke="#fef08a" stroke-width="2" stroke-linecap="round"/>
        <!-- Dadu 3D ceria -->
        <g transform="translate(26 52) rotate(-12)">
          <rect width="38" height="38" rx="9" fill="#ffffff" stroke="#0f172a" stroke-width="2.5"/>
          <circle cx="11" cy="11" r="3.2" fill="#f43f5e"/><circle cx="27" cy="11" r="3.2" fill="#f43f5e"/>
          <circle cx="19" cy="19" r="3.2" fill="#f43f5e"/>
          <circle cx="11" cy="27" r="3.2" fill="#f43f5e"/><circle cx="27" cy="27" r="3.2" fill="#f43f5e"/>
        </g>
      `);

    case 'puzzle':
      return wrap('Ilustrasi Peta Buta & Puzzle Anatomi', `
        <defs>
          <linearGradient id="${id}-sea" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#06b6d4"/><stop offset="100%" stop-color="#2563eb"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-sea)"/>
        <path d="M0 95 Q40 86 80 95 T160 95 T240 95 T320 95 L320 120 L0 120 Z" fill="#ffffff" opacity="0.14"/>
        <!-- Gugusan pulau Nusantara berwarna ceria -->
        <path d="M26 30 L56 54 L64 74 L44 74 L18 44 Z" fill="#34d399" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M68 82 L138 86 L142 97 L66 93 Z" fill="#fbbf24" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M108 32 L148 34 L154 64 L126 70 L102 54 Z" fill="#f472b6" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
        <!-- Potongan puzzle Sulawesi melayang siap snap -->
        <g transform="translate(174 28) rotate(-8)">
          <path d="M8 6 h18 a6 6 0 0 1 12 0 h12 v16 a6 6 0 0 1 0 12 v14 h-16 a6 6 0 0 0 -12 0 h-14 v-16 a6 6 0 0 0 0 -12 z" fill="#fde047" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round"/>
          <circle cx="28" cy="27" r="4" fill="#ea580c"/>
        </g>
        <!-- Papua -->
        <path d="M242 48 L294 56 L300 84 L264 80 L238 66 Z" fill="#a78bfa" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
        <!-- Kompas emas -->
        <g transform="translate(282 24)">
          <circle r="15" fill="#fffbeb" stroke="#f59e0b" stroke-width="2.4"/>
          <polygon points="0,-10 3,0 0,10 -3,0" fill="#ef4444"/>
          <polygon points="-10,0 0,-3 10,0 0,3" fill="#0284c7"/>
        </g>
      `);

    case 'tug':
      return wrap('Ilustrasi Tarik Tambang Cerdas Cermat', `
        <defs>
          <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fde68a"/><stop offset="100%" stop-color="#fef3c7"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-sky)"/>
        <!-- Bendera karnaval -->
        <path d="M0 10 Q160 28 320 10" fill="none" stroke="#92400e" stroke-width="2"/>
        <polygon points="28,13 44,15 36,27" fill="#ef4444"/><polygon points="74,17 90,19 82,31" fill="#3b82f6"/>
        <polygon points="122,20 138,21 130,33" fill="#10b981"/><polygon points="182,21 198,20 190,33" fill="#f59e0b"/>
        <polygon points="230,19 246,17 238,31" fill="#8b5cf6"/><polygon points="276,15 292,13 284,27" fill="#ec4899"/>
        <!-- Lapangan hijau -->
        <rect y="74" width="320" height="46" fill="#22c55e"/>
        <line x1="160" y1="74" x2="160" y2="120" stroke="#ffffff" stroke-width="4" stroke-dasharray="6 5"/>
        <!-- Tali tambang & pita tengah -->
        <line x1="28" y1="70" x2="292" y2="70" stroke="#b45309" stroke-width="7" stroke-linecap="round"/>
        <line x1="28" y1="70" x2="292" y2="70" stroke="#fbbf24" stroke-width="3" stroke-dasharray="8 6" stroke-linecap="round"/>
        <path d="M160 70 L152 92 L160 86 L168 92 Z" fill="#ef4444" stroke="#ffffff" stroke-width="1.5"/>
        <!-- Tim Merah (Kiri) -->
        <g transform="translate(52 44)">
          <circle cx="14" cy="10" r="10" fill="#f43f5e" stroke="#ffffff" stroke-width="2"/>
          <path d="M6 22 L22 22 L18 46 L2 46 Z" fill="#e11d48"/>
          <circle cx="46" cy="12" r="10" fill="#fb7185" stroke="#ffffff" stroke-width="2"/>
          <path d="M38 24 L54 24 L50 46 L34 46 Z" fill="#f43f5e"/>
        </g>
        <!-- Tim Biru (Kanan) -->
        <g transform="translate(206 44)">
          <circle cx="14" cy="12" r="10" fill="#60a5fa" stroke="#ffffff" stroke-width="2"/>
          <path d="M6 24 L22 24 L26 46 L10 46 Z" fill="#3b82f6"/>
          <circle cx="46" cy="10" r="10" fill="#2563eb" stroke="#ffffff" stroke-width="2"/>
          <path d="M38 22 L54 22 L58 46 L42 46 Z" fill="#1d4ed8"/>
        </g>
        <!-- Percikan energi di tengah -->
        <polygon points="160,34 164,44 174,46 165,52 167,62 160,55 153,62 155,52 146,46 156,44" fill="#f59e0b" stroke="#ffffff" stroke-width="1.6"/>
      `);

    case 'word':
      return wrap('Ilustrasi Cari Kata Raksasa', `
        <defs>
          <linearGradient id="${id}-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#8b5cf6"/><stop offset="100%" stop-color="#d946ef"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-bg)"/>
        <!-- Kartu grid huruf -->
        <rect x="24" y="14" width="212" height="92" rx="14" fill="#ffffff" stroke="#ede9fe" stroke-width="3"/>
        <!-- Sorotan kata KATA & ILMU -->
        <rect x="34" y="24" width="142" height="22" rx="11" fill="#fde047" opacity="0.85"/>
        <rect x="74" y="64" width="148" height="22" rx="11" fill="#6ee7b7" opacity="0.85"/>
        <g font-family="system-ui,sans-serif" font-weight="900" font-size="16" fill="#312e81" text-anchor="middle">
          <text x="50" y="41">K</text><text x="86" y="41">A</text><text x="122" y="41">T</text><text x="158" y="41">A</text><text x="194" y="41">R</text>
          <text x="50" y="61">B</text><text x="86" y="61">U</text><text x="122" y="61">K</text><text x="158" y="61">U</text><text x="194" y="61">S</text>
          <text x="50" y="81">P</text><text x="86" y="81">I</text><text x="122" y="81">L</text><text x="158" y="81">M</text><text x="194" y="81">U</text>
        </g>
        <!-- Kaca pembesar ceria -->
        <g transform="translate(242 54)">
          <line x1="16" y1="16" x2="40" y2="40" stroke="#fbbf24" stroke-width="11" stroke-linecap="round"/>
          <line x1="16" y1="16" x2="40" y2="40" stroke="#b45309" stroke-width="3" stroke-linecap="round"/>
          <circle r="26" fill="#bae6fd" fill-opacity="0.72" stroke="#ffffff" stroke-width="5"/>
          <circle r="26" fill="none" stroke="#4f46e5" stroke-width="2.5"/>
          <path d="M-14 -10 Q-6 -18 6 -14" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>
        </g>
      `);

    case 'pinisi':
      return wrap('Ilustrasi Duel Pinisi Kata', `
        <defs>
          <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0284c7"/><stop offset="65%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#fde68a"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-sky)"/>
        <circle cx="160" cy="70" r="24" fill="#fef08a" opacity="0.9"/>
        <ellipse cx="52" cy="24" rx="22" ry="8" fill="#ffffff" opacity="0.85"/>
        <ellipse cx="268" cy="22" rx="26" ry="9" fill="#ffffff" opacity="0.85"/>
        <!-- Kapal Pinisi Merah (Kiri) -->
        <g transform="translate(36 22)">
          <line x1="34" y1="8" x2="34" y2="56" stroke="#78350f" stroke-width="3"/>
          <line x1="56" y1="16" x2="56" y2="56" stroke="#78350f" stroke-width="2.6"/>
          <path d="M36 10 L68 48 L36 48 Z" fill="#f43f5e" stroke="#ffffff" stroke-width="1.6"/>
          <path d="M32 16 L10 48 L32 48 Z" fill="#fda4af" stroke="#ffffff" stroke-width="1.5"/>
          <path d="M6 54 L78 54 L66 68 L18 68 Z" fill="#92400e" stroke="#fde68a" stroke-width="1.8"/>
        </g>
        <!-- Kapal Pinisi Biru (Kanan) -->
        <g transform="translate(194 26)">
          <line x1="36" y1="6" x2="36" y2="54" stroke="#78350f" stroke-width="3"/>
          <line x1="58" y1="14" x2="58" y2="54" stroke="#78350f" stroke-width="2.6"/>
          <path d="M38 8 L72 46 L38 46 Z" fill="#2563eb" stroke="#ffffff" stroke-width="1.6"/>
          <path d="M34 14 L12 46 L34 46 Z" fill="#93c5fd" stroke="#ffffff" stroke-width="1.5"/>
          <path d="M8 52 L80 52 L68 66 L20 66 Z" fill="#78350f" stroke="#fde68a" stroke-width="1.8"/>
        </g>
        <!-- Ombak laut berlapis -->
        <path d="M0 84 Q32 74 64 84 T128 84 T192 84 T256 84 T320 84 L320 120 L0 120 Z" fill="#0ea5e9"/>
        <path d="M0 98 Q36 88 72 98 T144 98 T216 98 T288 98 T320 98 L320 120 L0 120 Z" fill="#0369a1"/>
      `);

    case 'meteor':
      return wrap('Ilustrasi Tepuk Meteor & Balon Kategori', `
        <defs>
          <linearGradient id="${id}-cos" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#1e1b4b"/><stop offset="55%" stop-color="#4338ca"/><stop offset="100%" stop-color="#f97316"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-cos)"/>
        <!-- Bintang angkasa -->
        <circle cx="28" cy="22" r="2.2" fill="#fef08a"/><circle cx="144" cy="18" r="2.5" fill="#ffffff"/>
        <circle cx="192" cy="36" r="2" fill="#bae6fd"/><circle cx="300" cy="22" r="2.5" fill="#fef08a"/>
        <!-- Meteor berekor api -->
        <g transform="translate(36 22)">
          <path d="M22 22 L-18 -6 L4 34 Z" fill="#fb923c" opacity="0.85"/>
          <path d="M24 20 L-6 2 L10 30 Z" fill="#fde047"/>
          <circle cx="28" cy="28" r="18" fill="#f97316" stroke="#fff7ed" stroke-width="2.5"/>
          <circle cx="22" cy="23" r="4" fill="#c2410c" opacity="0.5"/>
          <circle cx="34" cy="33" r="3" fill="#c2410c" opacity="0.5"/>
        </g>
        <!-- Kilatan tepukan multi-touch -->
        <g transform="translate(152 64)">
          <circle r="24" fill="none" stroke="#fde047" stroke-width="2.5" stroke-dasharray="6 4"/>
          <polygon points="0,-16 4,-4 16,0 4,4 0,16 -4,4 -16,0 -4,-4" fill="#fef08a"/>
        </g>
        <!-- Balon ceria warna-warni -->
        <g transform="translate(214 26)">
          <path d="M18 46 Q14 64 20 82" fill="none" stroke="#ffffff" stroke-width="2"/>
          <ellipse cx="18" cy="24" rx="18" ry="22" fill="#f43f5e" stroke="#ffffff" stroke-width="2.2"/>
          <ellipse cx="12" cy="16" rx="4" ry="7" fill="#ffffff" opacity="0.45"/>
        </g>
        <g transform="translate(256 38)">
          <path d="M16 40 Q20 56 14 72" fill="none" stroke="#ffffff" stroke-width="2"/>
          <ellipse cx="16" cy="20" rx="16" ry="20" fill="#10b981" stroke="#ffffff" stroke-width="2.2"/>
          <ellipse cx="11" cy="13" rx="3.5" ry="6" fill="#ffffff" opacity="0.45"/>
        </g>
      `);

    case 'conveyor':
      return wrap('Ilustrasi Konveyor Pilah Kilat', `
        <defs>
          <linearGradient id="${id}-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ecfccb"/><stop offset="100%" stop-color="#bbf7d0"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-bg)"/>
        <!-- Ban berjalan -->
        <rect x="-10" y="42" width="340" height="22" rx="11" fill="#334155" stroke="#0f172a" stroke-width="2.5"/>
        <circle cx="24" cy="53" r="6" fill="#facc15"/><circle cx="80" cy="53" r="6" fill="#facc15"/>
        <circle cx="136" cy="53" r="6" fill="#facc15"/><circle cx="192" cy="53" r="6" fill="#facc15"/>
        <circle cx="248" cy="53" r="6" fill="#facc15"/><circle cx="298" cy="53" r="6" fill="#facc15"/>
        <!-- Kartu item di atas konveyor -->
        <rect x="34" y="14" width="52" height="30" rx="8" fill="#ffffff" stroke="#10b981" stroke-width="2.5"/>
        <circle cx="60" cy="29" r="8" fill="#34d399"/>
        <rect x="126" y="12" width="56" height="32" rx="8" fill="#ffffff" stroke="#0ea5e9" stroke-width="2.5"/>
        <polygon points="154,19 162,35 146,35" fill="#38bdf8"/>
        <rect x="224" y="14" width="54" height="30" rx="8" fill="#ffffff" stroke="#f59e0b" stroke-width="2.5"/>
        <rect x="243" y="21" width="16" height="16" rx="4" fill="#fbbf24"/>
        <!-- 3 Keranjang pilah ceria -->
        <g transform="translate(28 74)">
          <rect x="0" y="8" width="76" height="36" rx="9" fill="#10b981" stroke="#065f46" stroke-width="2.2"/>
          <rect x="-4" y="2" width="84" height="10" rx="5" fill="#34d399" stroke="#065f46" stroke-width="2"/>
        </g>
        <g transform="translate(122 74)">
          <rect x="0" y="8" width="76" height="36" rx="9" fill="#0ea5e9" stroke="#075985" stroke-width="2.2"/>
          <rect x="-4" y="0" width="84" height="10" rx="5" transform="rotate(-8 38 6)" fill="#38bdf8" stroke="#075985" stroke-width="2"/>
        </g>
        <g transform="translate(216 74)">
          <rect x="0" y="8" width="76" height="36" rx="9" fill="#f59e0b" stroke="#92400e" stroke-width="2.2"/>
          <rect x="-4" y="2" width="84" height="10" rx="5" fill="#fbbf24" stroke="#92400e" stroke-width="2"/>
        </g>
      `);

    case 'jeopardy':
      return wrap('Ilustrasi Kotak Misteri Cerdas Cermat', `
        <defs>
          <linearGradient id="${id}-st" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1e1b4b"/><stop offset="100%" stop-color="#312e81"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-st)"/>
        <!-- Sorotan lampu panggung TV -->
        <polygon points="40,0 130,120 75,120" fill="#fde047" opacity="0.14"/>
        <polygon points="280,0 245,120 190,120" fill="#38bdf8" opacity="0.14"/>
        <!-- Papan ubin 4x3 -->
        <g font-family="system-ui,sans-serif" font-weight="900" font-size="13" text-anchor="middle">
          <rect x="26" y="16" width="58" height="26" rx="7" fill="#4f46e5" stroke="#818cf8" stroke-width="2"/><text x="55" y="34" fill="#fde047">100</text>
          <rect x="92" y="16" width="58" height="26" rx="7" fill="#4f46e5" stroke="#818cf8" stroke-width="2"/><text x="121" y="34" fill="#fde047">200</text>
          <rect x="158" y="16" width="58" height="26" rx="7" fill="#f59e0b" stroke="#fef08a" stroke-width="2.5"/><text x="187" y="34" fill="#ffffff">★ ?</text>
          <rect x="224" y="16" width="58" height="26" rx="7" fill="#4f46e5" stroke="#818cf8" stroke-width="2"/><text x="253" y="34" fill="#fde047">300</text>

          <rect x="26" y="48" width="58" height="26" rx="7" fill="#4338ca" stroke="#818cf8" stroke-width="2"/><text x="55" y="66" fill="#fde047">200</text>
          <rect x="92" y="48" width="58" height="26" rx="7" fill="#10b981" stroke="#a7f3d0" stroke-width="2.5"/><text x="121" y="66" fill="#ffffff">500</text>
          <rect x="158" y="48" width="58" height="26" rx="7" fill="#4338ca" stroke="#818cf8" stroke-width="2"/><text x="187" y="66" fill="#fde047">300</text>
          <rect x="224" y="48" width="58" height="26" rx="7" fill="#4338ca" stroke="#818cf8" stroke-width="2"/><text x="253" y="66" fill="#fde047">500</text>
        </g>
        <!-- Podium piala bawah -->
        <rect x="74" y="88" width="172" height="32" rx="10" fill="#0f172a" stroke="#fbbf24" stroke-width="2"/>
        <text x="160" y="109" font-family="system-ui,sans-serif" font-weight="900" font-size="13" fill="#fde047" text-anchor="middle">🏆 CERDAS CERMAT</text>
      `);

    case 'robot':
      return wrap('Ilustrasi Robot Labirin Koding SD', `
        <defs>
          <linearGradient id="${id}-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fdf4ff"/><stop offset="100%" stop-color="#e0e7ff"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-bg)"/>
        <!-- Grid labirin -->
        <g stroke="#c7d2fe" stroke-width="2" fill="#ffffff">
          <rect x="20" y="14" width="44" height="44" rx="8"/><rect x="68" y="14" width="44" height="44" rx="8"/>
          <rect x="116" y="14" width="44" height="44" rx="8" fill="#fef3c7"/>
          <rect x="20" y="62" width="44" height="44" rx="8"/><rect x="68" y="62" width="44" height="44" rx="8" fill="#c084fc"/>
          <rect x="116" y="62" width="44" height="44" rx="8" fill="#dcfce7"/>
        </g>
        <!-- Jalur langkah -->
        <path d="M42 84 L42 36 L138 36 L138 84" fill="none" stroke="#38bdf8" stroke-width="4" stroke-dasharray="6 5" stroke-linecap="round"/>
        <!-- Robot imut -->
        <g transform="translate(26 68)">
          <line x1="16" y1="-2" x2="16" y2="-8" stroke="#ec4899" stroke-width="3" stroke-linecap="round"/>
          <circle cx="16" cy="-10" r="3.5" fill="#facc15"/>
          <rect x="2" y="0" width="28" height="26" rx="8" fill="#06b6d4" stroke="#0e7490" stroke-width="2.2"/>
          <rect x="7" y="6" width="18" height="10" rx="4" fill="#0f172a"/>
          <circle cx="12" cy="11" r="2.2" fill="#38bdf8"/><circle cx="20" cy="11" r="2.2" fill="#38bdf8"/>
        </g>
        <!-- Bintang & bendera finis -->
        <polygon points="138,22 141,30 150,31 143,36 145,45 138,40 131,45 133,36 126,31 135,30" fill="#f59e0b"/>
        <text x="138" y="92" font-size="22" text-anchor="middle">🏁</text>
        <!-- Blok koding Scratch-Jr -->
        <g font-family="system-ui,sans-serif" font-weight="900" font-size="11" fill="#ffffff">
          <rect x="184" y="16" width="114" height="24" rx="8" fill="#8b5cf6" stroke="#5b21b6" stroke-width="2"/><text x="196" y="32">🔁 ULANG 2×</text>
          <rect x="196" y="46" width="102" height="24" rx="8" fill="#0ea5e9" stroke="#0369a1" stroke-width="2"/><text x="208" y="62">⬆ MAJU</text>
          <rect x="196" y="76" width="102" height="24" rx="8" fill="#f59e0b" stroke="#b45309" stroke-width="2"/><text x="208" y="92">↪ BELOK KANAN</text>
        </g>
      `);

    case 'tts':
      return wrap('Ilustrasi Teka-Teki Silang', `
        <defs>
          <linearGradient id="${id}-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#4f46e5"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-bg)"/>
        <!-- Silangan kotak TTS -->
        <g stroke="#4c1d95" stroke-width="2.5" font-family="system-ui,sans-serif" font-weight="900" font-size="18" text-anchor="middle">
          <!-- Mendatar: K A T A -->
          <rect x="34" y="38" width="36" height="36" rx="7" fill="#ffffff"/><text x="52" y="62" fill="#312e81">K</text>
          <rect x="70" y="38" width="36" height="36" rx="7" fill="#fef08a"/><text x="88" y="62" fill="#92400e">A</text>
          <rect x="106" y="38" width="36" height="36" rx="7" fill="#ffffff"/><text x="124" y="62" fill="#312e81">T</text>
          <rect x="142" y="38" width="36" height="36" rx="7" fill="#ffffff"/><text x="160" y="62" fill="#312e81">A</text>
          <!-- Menurun lewat A: B A C A -->
          <rect x="70" y="2" width="36" height="36" rx="7" fill="#ffffff"/><text x="88" y="27" fill="#312e81">B</text>
          <rect x="70" y="74" width="36" height="36" rx="7" fill="#ffffff"/><text x="88" y="99" fill="#312e81">C</text>
        </g>
        <!-- Pensil kayu ceria -->
        <g transform="translate(232 58) rotate(-28)">
          <rect x="-42" y="-9" width="68" height="18" rx="4" fill="#facc15" stroke="#92400e" stroke-width="2"/>
          <rect x="-54" y="-9" width="14" height="18" rx="4" fill="#fb7185" stroke="#9f1239" stroke-width="2"/>
          <polygon points="26,-9 44,0 26,9" fill="#fed7aa" stroke="#92400e" stroke-width="2"/>
          <polygon points="38,-3 44,0 38,3" fill="#0f172a"/>
        </g>
        <circle cx="272" cy="24" r="4" fill="#fde047"/>
        <circle cx="294" cy="40" r="3" fill="#34d399"/>
      `);

    default:
      return wrap('Ilustrasi Dunia Bermain SD', `
        <defs>
          <linearGradient id="${id}-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#0ea5e9"/><stop offset="100%" stop-color="#6366f1"/>
          </linearGradient>
        </defs>
        <rect width="320" height="120" fill="url(#${id}-bg)"/>
        <circle cx="64" cy="36" r="22" fill="#fde047" opacity="0.85"/>
        <circle cx="258" cy="84" r="28" fill="#34d399" opacity="0.7"/>
        <polygon points="160,24 170,48 196,50 176,66 182,92 160,78 138,92 144,66 124,50 150,48" fill="#ffffff" opacity="0.9"/>
      `);
  }
}

/**
 * 4. Partikel Burst GPU (maks <= 40 partikel aktif serentak, aman reduced-motion)
 */
export function spawnBurst(anchorOrXY, opts = {}) {
  if (typeof document === 'undefined') return [];
  if (prefersReducedMotion()) return [];

  const {
    kind = 'stars',
    count = 14,
    colors = ['#facc15', '#34d399', '#38bdf8', '#fb7185', '#a78bfa', '#fb923c'],
    container: requestedContainer,
  } = opts || {};

  const container = resolveFxContainer(requestedContainer);
  if (!container || typeof container.appendChild !== 'function') return [];

  pruneActiveParticles();
  const available = Math.max(0, MAX_ACTIVE_PARTICLES - _activeParticles.size);
  const spawnCount = Math.min(Math.max(1, Math.floor(Number(count) || 14)), available);
  if (spawnCount <= 0) return [];

  const origin = resolveAnchorXY(anchorOrXY, container);
  const palette = Array.isArray(colors) && colors.length > 0 ? colors : ['#facc15', '#34d399', '#38bdf8'];
  const starClip =
    'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)';
  const sparkleClip =
    'polygon(50% 0%, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0% 50%, 38% 38%)';

  const created = [];
  const moveTargets = [];

  for (let i = 0; i < spawnCount; i++) {
    const p = document.createElement('div');
    p.className = 'arcade-fx-node arcade-fx-particle';
    p.setAttribute('aria-hidden', 'true');

    const color = palette[i % palette.length];
    const angle = ((Math.PI * 2) / spawnCount) * i + (Math.random() - 0.5) * 0.45;
    const distance = 42 + Math.random() * 68;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance + (kind === 'confetti' ? 26 : -10);
    const size = kind === 'sparkles' ? 11 + Math.random() * 8 : 10 + Math.random() * 9;
    const endRot = (Math.random() > 0.5 ? 1 : -1) * (120 + Math.random() * 240);
    const duration = 560 + Math.round(Math.random() * 260);

    let shapeCss = `clip-path: ${starClip};`;
    let width = size;
    let height = size;
    if (kind === 'sparkles') {
      shapeCss = `clip-path: ${sparkleClip};`;
    } else if (kind === 'confetti') {
      if (i % 3 === 0) {
        shapeCss = 'border-radius: 9999px;';
      } else if (i % 3 === 1) {
        width = size * 0.65;
        height = size * 1.45;
        shapeCss = 'border-radius: 3px;';
      }
    }

    p.style.cssText = `
      position: ${origin.positionMode};
      left: 0;
      top: 0;
      width: ${width.toFixed(1)}px;
      height: ${height.toFixed(1)}px;
      background-color: ${color};
      ${shapeCss}
      pointer-events: none;
      z-index: 1000005;
      opacity: 1;
      will-change: transform, opacity;
      transform: translate3d(${(origin.x - width * 0.5).toFixed(1)}px, ${(origin.y - height * 0.5).toFixed(1)}px, 0) scale(0.45) rotate(0deg);
      transition: transform ${duration}ms cubic-bezier(.16,.84,.32,1), opacity ${duration}ms ease-out;
    `;

    container.appendChild(p);
    _activeParticles.add(p);
    created.push(p);
    moveTargets.push({
      el: p,
      tx: origin.x - width * 0.5 + dx,
      ty: origin.y - height * 0.5 + dy,
      endRot,
      duration,
    });
  }

  const animate = () => {
    for (let i = 0; i < moveTargets.length; i++) {
      const m = moveTargets[i];
      if (!m.el.isConnected) continue;
      m.el.style.transform = `translate3d(${m.tx.toFixed(1)}px, ${m.ty.toFixed(1)}px, 0) scale(1.05) rotate(${m.endRot.toFixed(0)}deg)`;
      m.el.style.opacity = '0';
    }
  };

  scheduleDoubleRaf(animate);

  scheduleCleanupTimer(() => {
    for (let i = 0; i < created.length; i++) {
      const el = created[i];
      _activeParticles.delete(el);
      if (el.parentNode) el.remove();
    }
  }, 920);

  return created;
}

/**
 * 5. Teks Skor / Reaksi Melayang GPU
 */
export function spawnFloatText(anchorOrXY, text, opts = {}) {
  if (typeof document === 'undefined') return null;
  const label = text == null ? '' : String(text).trim();
  if (!label) return null;

  const {
    tone = 'good',
    container: requestedContainer,
  } = opts || {};

  const container = resolveFxContainer(requestedContainer);
  if (!container || typeof container.appendChild !== 'function') return null;

  const origin = resolveAnchorXY(anchorOrXY, container);
  const reduced = prefersReducedMotion();

  const toneStyles = {
    good: 'background: linear-gradient(135deg, #10b981, #059669); color: #ffffff; border: 2px solid #d1fae5; box-shadow: 0 6px 16px rgba(5,150,105,.35);',
    combo: 'background: linear-gradient(135deg, #f59e0b, #ea580c); color: #ffffff; border: 2px solid #fef08a; box-shadow: 0 6px 18px rgba(234,88,12,.42);',
    oops: 'background: linear-gradient(135deg, #fb7185, #e11d48); color: #ffffff; border: 2px solid #ffe4e6; box-shadow: 0 6px 16px rgba(225,29,72,.32);',
  };

  const el = document.createElement('div');
  el.className = 'arcade-fx-node arcade-fx-float arcade-display';
  el.setAttribute('aria-hidden', 'true');
  el.textContent = label;
  el.style.cssText = `
    position: ${origin.positionMode};
    left: 0;
    top: 0;
    padding: 6px 14px;
    border-radius: 9999px;
    font-weight: 900;
    font-size: ${tone === 'combo' ? '20px' : '17px'};
    line-height: 1.1;
    letter-spacing: 0.01em;
    white-space: nowrap;
    pointer-events: none;
    z-index: 1000005;
    ${toneStyles[tone] || toneStyles.good}
    will-change: transform, opacity;
    opacity: 1;
    transform: translate3d(${origin.x.toFixed(1)}px, ${origin.y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${reduced ? '1' : '0.82'});
    transition: transform 820ms cubic-bezier(.16,.84,.32,1), opacity 820ms ease-out;
  `;

  container.appendChild(el);

  if (!reduced) {
    const rise = () => {
      if (!el.isConnected) return;
      el.style.transform = `translate3d(${origin.x.toFixed(1)}px, ${(origin.y - 64).toFixed(1)}px, 0) translate(-50%, -50%) scale(1.06)`;
      el.style.opacity = '0';
    };
    scheduleDoubleRaf(rise);
  }

  scheduleCleanupTimer(() => {
    if (el.parentNode) el.remove();
  }, reduced ? 550 : 880);

  return el;
}

/**
 * 6. Podium Juara TV 3-Tangga & Bintang Kolaborasi Kelas
 */
export function renderVictoryPodium(opts = {}) {
  const {
    title = 'Selamat Para Juara!',
    subtitle = 'Semua murid sudah bermain dengan hebat hari ini!',
    podium = [],
    stars = 0,
    statsHtml = '',
    reviewItems = [],
    primaryBtnId = 'btn-arcade-replay',
    primaryLabel = 'Main Lagi',
    secondaryBtnId = '',
    secondaryLabel = '',
    copyBtnId = '',
    copyLabel = '',
  } = opts || {};

  const safeTitle = escapeArcadeHtml(title);
  const safeSubtitle = escapeArcadeHtml(subtitle);
  const safeStars = Math.max(0, Math.min(3, Math.round(Number(stars) || 0)));

  // Bintang raksasa untuk mode kolaborasi (1-3 bintang)
  let starsMarkup = '';
  if (safeStars > 0) {
    const starSvg = (filled, idx) => `
      <svg viewBox="0 0 64 64" class="w-16 h-16 sm:w-20 sm:h-20 ${filled ? 'arcade-pop drop-shadow-md' : 'opacity-35'}" style="animation-delay:${idx * 120}ms" aria-hidden="true">
        <path d="M32 6 L40 22 L58 25 L45 38 L48 56 L32 47 L16 56 L19 38 L6 25 L24 22 Z"
          fill="${filled ? '#facc15' : '#cbd5e1'}"
          stroke="${filled ? '#b45309' : '#94a3b8'}"
          stroke-width="3"
          stroke-linejoin="round"/>
      </svg>`;
    starsMarkup = `
      <div class="flex items-center justify-center gap-3 my-3" aria-label="Perolehan ${safeStars} dari 3 bintang">
        ${[0, 1, 2].map((i) => starSvg(i < safeStars, i)).join('')}
      </div>`;
  }

  // Susun Podium TV: Juara 2 di kiri (Perak), Juara 1 di tengah paling tinggi (Emas + Mahkota), Juara 3 di kanan (Perunggu)
  let podiumMarkup = '';
  if (Array.isArray(podium) && podium.length > 0) {
    const parseNumericScore = (val) => {
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      const m = String(val ?? '').match(/-?\d+(?:[.,]\d+)?/);
      return m ? Number(m[0].replace(',', '.')) : 0;
    };

    const normalized = podium
      .map((entry, i) => ({
        rank: Number.isFinite(Number(entry?.rank)) && Number(entry?.rank) > 0 ? Number(entry.rank) : i + 1,
        numericScore: parseNumericScore(entry?.score),
        origIdx: i,
        name: escapeArcadeHtml(entry?.name || `Tim ${i + 1}`),
        score: escapeArcadeHtml(entry?.score ?? 0),
        color: sanitizeCssColor(entry?.color),
        emoji: escapeArcadeHtml(entry?.emoji || (i === 0 ? '🏆' : i === 1 ? '🥈' : '🥉')),
      }))
      .sort((a, b) => (a.rank - b.rank) || (b.numericScore - a.numericScore) || (a.origIdx - b.origIdx));

    const topThree = normalized.slice(0, 3);
    const orderedSlots =
      topThree.length === 1
        ? [topThree[0]]
        : topThree.length === 2
          ? [topThree[1], topThree[0]]
          : [topThree[1], topThree[0], topThree[2]];

    const slotTheme = (rank) => {
      if (rank === 1) {
        return {
          barBg: 'bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 border-amber-600 text-amber-950',
          height: 'min-h-[132px]',
          medal: '👑',
          badge: 'bg-amber-100 text-amber-900 border-amber-300',
          orderCls: 'z-10',
        };
      }
      if (rank === 2) {
        return {
          barBg: 'bg-gradient-to-b from-slate-200 via-slate-300 to-slate-400 border-slate-500 text-slate-900',
          height: 'min-h-[104px]',
          medal: '🥈',
          badge: 'bg-slate-100 text-slate-800 border-slate-300',
          orderCls: '',
        };
      }
      return {
        barBg: 'bg-gradient-to-b from-orange-200 via-orange-300 to-amber-600 border-orange-700 text-orange-950',
        height: 'min-h-[84px]',
        medal: '🥉',
        badge: 'bg-orange-100 text-orange-900 border-orange-300',
        orderCls: '',
      };
    };

    const slotsHtml = orderedSlots
      .map((item, idx) => {
        const st = slotTheme(item.rank);
        const accentDot = item.color
          ? `<span class="inline-block w-3 h-3 rounded-full border border-white shadow-sm" style="background:${item.color}"></span>`
          : '';
        return `
          <div class="flex flex-col items-center justify-end flex-1 max-w-[200px] ${st.orderCls} arcade-podium-rise" style="animation-delay:${idx * 110}ms">
            <div class="mb-2 text-center">
              <div class="text-2xl sm:text-3xl leading-none mb-1">${item.rank === 1 ? '👑' : item.emoji}</div>
              <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${st.badge} text-xs sm:text-sm font-extrabold shadow-sm">
                ${accentDot}
                <span class="truncate max-w-[130px]">${item.name}</span>
              </div>
            </div>
            <div class="w-full ${st.height} ${st.barBg} border-2 border-b-4 rounded-t-2xl px-3 py-3 flex flex-col items-center justify-center shadow-md">
              <span class="arcade-display text-2xl sm:text-3xl font-black leading-none">#${item.rank}</span>
              <span class="mt-1.5 text-sm sm:text-base font-extrabold px-2.5 py-0.5 rounded-full bg-white/75">${item.score}</span>
            </div>
          </div>`;
      })
      .join('');

    podiumMarkup = `
      <div class="w-full max-w-2xl mx-auto mt-4 mb-2 px-2">
        <div class="flex items-end justify-center gap-3 sm:gap-4">
          ${slotsHtml}
        </div>
        <div class="h-3 w-full rounded-full bg-slate-200 border border-slate-300 shadow-inner"></div>
      </div>`;
  }

  // Ringkasan belajar murid (opsional)
  let reviewMarkup = '';
  if (Array.isArray(reviewItems) && reviewItems.length > 0) {
    const itemsHtml = reviewItems
      .slice(0, 6)
      .map((item) => {
        if (typeof item === 'string') {
          return `<li class="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-slate-800 text-sm font-semibold">${escapeArcadeHtml(item)}</li>`;
        }
        const q = escapeArcadeHtml(item?.question || item?.title || '');
        const a = escapeArcadeHtml(item?.answer || item?.note || '');
        return `
          <li class="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-left">
            ${q ? `<div class="text-sm font-extrabold text-slate-900">${q}</div>` : ''}
            ${a ? `<div class="text-xs sm:text-sm font-semibold text-emerald-800 mt-0.5">→ ${a}</div>` : ''}
          </li>`;
      })
      .join('');

    reviewMarkup = `
      <div class="w-full max-w-2xl mx-auto mt-4 text-left bg-white/90 border-2 border-amber-200 rounded-2xl p-4 shadow-sm">
        <div class="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-800 mb-2">
          💡 Poin Belajar Murid Hari Ini
        </div>
        <ul class="space-y-1.5">${itemsHtml}</ul>
      </div>`;
  }

  const actionsHtml = `
    <div class="flex flex-wrap items-center justify-center gap-3 mt-6">
      ${primaryBtnId && primaryLabel ? `<button type="button" id="${escapeArcadeHtml(primaryBtnId)}" class="arcade-btn arcade-btn-emerald px-6 text-base sm:text-lg">${escapeArcadeHtml(primaryLabel)}</button>` : ''}
      ${secondaryBtnId && secondaryLabel ? `<button type="button" id="${escapeArcadeHtml(secondaryBtnId)}" class="arcade-btn arcade-btn-sky px-5 text-base">${escapeArcadeHtml(secondaryLabel)}</button>` : ''}
      ${copyBtnId && copyLabel ? `<button type="button" id="${escapeArcadeHtml(copyBtnId)}" class="arcade-btn arcade-btn-amber px-5 text-base">${escapeArcadeHtml(copyLabel)}</button>` : ''}
    </div>`;

  // Contract guard: statsHtml must be pre-escaped markup from trusted callers; strip <script> defense-in-depth
  const safeStatsHtml =
    typeof statsHtml === 'string'
      ? statsHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
      : '';

  return `
    <div class="arcade-card bg-gradient-to-b from-[#fffdf7] to-sky-50 text-slate-900 border-amber-300 p-5 sm:p-7 text-center shadow-xl max-w-3xl mx-auto">
      <div class="flex justify-center mb-2">
        ${renderMascot('victory', { theme: 'garuda', size: 78 })}
      </div>
      <h2 class="arcade-display text-2xl sm:text-4xl font-black text-slate-900 tracking-tight">${safeTitle}</h2>
      ${safeSubtitle ? `<p class="mt-1.5 text-sm sm:text-base font-bold text-slate-600">${safeSubtitle}</p>` : ''}
      ${starsMarkup}
      ${podiumMarkup}
      ${safeStatsHtml ? `<div class="mt-4">${safeStatsHtml}</div>` : ''}
      ${reviewMarkup}
      ${actionsHtml}
    </div>`;
}

/**
 * 7. Modal Jeda Bahas Guru — Kontras tinggi terbaca jelas dari jarak 7 meter di IFP
 */
export function renderTeacherDiscussModal(opts = {}) {
  const {
    id = 'arcade-discuss-modal',
    title = 'Bahas Bersama Guru',
    badge = 'Jeda Belajar Kelas',
    question = '',
    answer = '',
    explanation = '',
    tip = '',
    speakText = '',
    resumeId = 'btn-arcade-discuss-resume',
    resumeLabel = 'Lanjut Bermain',
  } = opts || {};

  const safeId = escapeArcadeHtml(id);
  const safeTitle = escapeArcadeHtml(title);
  const safeBadge = escapeArcadeHtml(badge);
  const safeQuestion = escapeArcadeHtml(question);
  const safeAnswer = escapeArcadeHtml(answer);
  const safeExplanation = escapeArcadeHtml(explanation);
  const safeTip = escapeArcadeHtml(tip);
  const safeResumeId = escapeArcadeHtml(resumeId);
  const safeResumeLabel = escapeArcadeHtml(resumeLabel);

  const resolvedSpeak = speakText || [question, answer ? `Jawabannya adalah ${answer}.` : '', explanation].filter(Boolean).join(' ');
  const speakBtnHtml = resolvedSpeak
    ? `<button type="button" class="arcade-speak-btn arcade-btn arcade-btn-sky arcade-btn-sm shrink-0 flex items-center justify-center" data-arcade-speak="${escapeArcadeHtml(resolvedSpeak)}" aria-label="Bacakan pembahasan" title="Bacakan soal dan pembahasan">
         <i class="fa-solid fa-volume-high text-base" aria-hidden="true"></i>
       </button>`
    : '';

  return `
    <div id="${safeId}" class="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="${safeId}-title">
      <div class="arcade-card w-full max-w-2xl bg-[#fffdf7] text-slate-900 border-4 border-amber-300 shadow-2xl p-5 sm:p-7 arcade-pop">
        <div class="flex items-start justify-between gap-3 mb-4">
          <div class="flex items-center gap-3 min-w-0">
            ${renderMascot('idle', { theme: 'kancil', size: 52 })}
            <div class="min-w-0">
              ${safeBadge ? `<span class="arcade-pill inline-block bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-1">${safeBadge}</span>` : ''}
              <h3 id="${safeId}-title" class="arcade-display text-xl sm:text-2xl font-black text-slate-900 leading-tight">${safeTitle}</h3>
            </div>
          </div>
          ${speakBtnHtml}
        </div>

        ${safeQuestion ? `
          <div class="rounded-2xl bg-white border-2 border-slate-200 px-4 py-3.5 mb-3 shadow-sm">
            <div class="text-xs font-black uppercase tracking-wider text-slate-500 mb-1">Pertanyaan</div>
            <p class="text-lg sm:text-2xl font-extrabold text-slate-900 leading-snug">${safeQuestion}</p>
          </div>` : ''}

        ${safeAnswer ? `
          <div class="rounded-2xl bg-emerald-50 border-2 border-emerald-300 px-4 py-3.5 mb-3">
            <div class="text-xs font-black uppercase tracking-wider text-emerald-700 mb-1">Jawaban Tepat</div>
            <p class="text-lg sm:text-2xl font-black text-emerald-900 leading-snug">✅ ${safeAnswer}</p>
          </div>` : ''}

        ${safeExplanation ? `
          <div class="rounded-2xl bg-sky-50 border-2 border-sky-200 px-4 py-3 mb-3">
            <div class="text-xs font-black uppercase tracking-wider text-sky-700 mb-1">Penjelasan Singkat</div>
            <p class="text-base sm:text-lg font-bold text-slate-800 leading-relaxed">${safeExplanation}</p>
          </div>` : ''}

        ${safeTip ? `
          <div class="rounded-2xl bg-amber-50 border-2 border-amber-200 px-4 py-2.5 mb-4">
            <p class="text-sm sm:text-base font-bold text-amber-950">🌟 Tips untuk Murid: ${safeTip}</p>
          </div>` : ''}

        <div class="mt-5 flex justify-end">
          <button type="button" id="${safeResumeId}" class="arcade-btn arcade-btn-emerald arcade-btn-lg w-full sm:w-auto px-8 text-lg">
            ${safeResumeLabel}
          </button>
        </div>
      </div>
    </div>`;
}

/**
 * 8. Bersihkan seluruh partikel, rAF, timer, konfeti & node FX arcade dengan aman
 */
export function cleanupArcadeFx(root = typeof document !== 'undefined' ? document : null) {
  for (const rafId of _pendingRafs) {
    try {
      if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    } catch (_) {}
  }
  _pendingRafs.clear();

  for (const timerId of _pendingTimers) {
    clearTimeout(timerId);
  }
  _pendingTimers.clear();

  for (const el of _activeParticles) {
    try {
      if (el && el.parentNode) el.remove();
    } catch (_) {}
  }
  _activeParticles.clear();

  try {
    cleanupConfetti();
  } catch (_) {}

  const roots = new Set();
  if (root && typeof root.querySelectorAll === 'function') roots.add(root);
  if (typeof document !== 'undefined') {
    if (document.body) roots.add(document.body);
    const stageEl = document.getElementById('ifp-game-stage');
    if (stageEl) roots.add(stageEl);
    if (document.fullscreenElement) roots.add(document.fullscreenElement);
  }

  for (const targetRoot of roots) {
    try {
      const nodes = targetRoot.querySelectorAll('.arcade-fx-node');
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i].parentNode) nodes[i].remove();
      }
    } catch (_) {}
  }
}
