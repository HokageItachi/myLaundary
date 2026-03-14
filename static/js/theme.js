/**
 * My Laundry — Theme Switcher
 * 6 themes persisted in localStorage key 'rw-theme'
 */

const THEME_KEY = 'rw-theme';
const THEMES = ['obsidian', 'pearl', 'ocean', 'forest', 'sunset', 'galaxy'];

function getTheme() {
    return localStorage.getItem(THEME_KEY) || 'obsidian';
}

function setTheme(theme) {
    if (!THEMES.includes(theme)) return;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    updateThemeDots(theme);
}

function updateThemeDots(activeTheme) {
    document.querySelectorAll('.theme-dot, .theme-dot-sm, .theme-swatch').forEach(dot => {
        const val = dot.getAttribute('data-theme-value');
        dot.classList.toggle('active', val === activeTheme);
    });
}

function initTheme() {
    const theme = getTheme();
    document.documentElement.setAttribute('data-theme', theme);

    // Bind all theme dots (desktop + mobile)
    document.querySelectorAll('[data-theme-value]').forEach(dot => {
        dot.addEventListener('click', () => {
            setTheme(dot.getAttribute('data-theme-value'));
        });
    });

    updateThemeDots(theme);
}

// Auto-init when DOM ready
document.addEventListener('DOMContentLoaded', initTheme);
