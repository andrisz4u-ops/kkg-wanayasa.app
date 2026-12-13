/**
 * Theme Manager - Light Mode Lock (Educator-Friendly High Readability)
 * Forces crisp Light Mode across all devices regardless of OS dark-mode preference,
 * while preserving the 6 official portal color themes managed by theme-color.js.
 */

const THEME_KEY = 'kkg-theme';
const THEMES = {
    LIGHT: 'light',
    DARK: 'light',
    SYSTEM: 'light'
};

/**
 * Resolve active brand primary color for browser theme-color meta tag
 */
function resolveBrandMetaColor() {
    try {
        const storedColor = localStorage.getItem('kkg_theme_color') || 'teal';
        const presets = typeof window !== 'undefined' ? window.THEME_PRESETS : null;
        if (presets && presets[storedColor]?.primary) {
            return presets[storedColor].primary;
        }
    } catch (e) {}
    return '#269494';
}

/**
 * Always returns light mode
 */
function getSystemTheme() {
    return THEMES.LIGHT;
}

/**
 * Always returns light mode
 */
function getSavedTheme() {
    return THEMES.LIGHT;
}

/**
 * Always returns light mode
 */
function getEffectiveTheme() {
    return THEMES.LIGHT;
}

/**
 * Apply locked Light Mode to document
 */
function applyTheme() {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';

    // Keep mobile browser chrome synced with active portal color preset
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
        metaThemeColor.setAttribute('content', resolveBrandMetaColor());
    }

    window.dispatchEvent(new CustomEvent('themechange', {
        detail: { theme: THEMES.LIGHT }
    }));
}

/**
 * Persist light preference and clear any stale dark setting
 */
function saveTheme() {
    try {
        localStorage.setItem(THEME_KEY, THEMES.LIGHT);
    } catch (e) {}
}

/**
 * Legacy export kept as safe no-op returning light mode
 */
function toggleTheme() {
    saveTheme();
    applyTheme();
    return THEMES.LIGHT;
}

/**
 * Legacy export kept as safe no-op enforcing light mode
 */
function setTheme() {
    saveTheme();
    applyTheme();
}

/**
 * Initialize locked Light Mode on page load
 */
function initTheme() {
    saveTheme();
    applyTheme();
}

/**
 * Legacy component exports (hidden — portal uses Light Mode + 6 color themes)
 */
function renderThemeToggle() {
    return '';
}

function renderThemeSelector() {
    return '';
}

// Initialize theme on script load
initTheme();

export {
    THEMES,
    getEffectiveTheme,
    getSavedTheme,
    toggleTheme,
    setTheme,
    initTheme,
    renderThemeToggle,
    renderThemeSelector
};

if (typeof window !== 'undefined') {
    window.toggleTheme = toggleTheme;
    window.setTheme = setTheme;
}
