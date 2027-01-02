// =================================================================
// THEME (light/dark mode, and blue/pink color theme)
// -----------------------------------------------------------------
// Two independent toggles, both persisted + applied as attributes
// on <html> (never a class on <body>):
//   data-theme="light" | "dark"        — initTheme()
//   data-color-theme="blue" | "pink"   — initColorTheme()
// All visual rules live in CSS (base/variables.css + dark-mode.css);
// these modules only decide *which* value is active and persist it.
// Because they're separate attributes, either can change without
// touching the other — picking "roze" carries into dark mode too,
// since dark mode never redefines the brand hue tokens itself.
//
// Both toggles live inside the settings dropdown (see
// settings-dropdown.js) as `.switch` elements (role="switch").
// This module only flips `aria-checked` + the label — the visuals
// live in assets/css/components/settings.css.
//
// EXTENDING: listen for the `themechange` / `colorthemechange`
// events this module fires on `document` if some future feature
// (e.g. a chart library) needs to re-render when a theme flips.
// =================================================================

import { prefersReducedMotion } from './utils.js';

// Navbar, body en al het andere wisselen in hetzelfde frame: losse CSS-transities
// staan even uit, en waar mogelijk vloeit de hele pagina als één geheel over.
function switchAtOnce(apply) {
  const root = document.documentElement;
  const done = () => root.classList.remove('theme-switching');
  root.classList.add('theme-switching');
  if (document.startViewTransition && !prefersReducedMotion()) {
    document.startViewTransition(apply).finished.finally(done);
  } else {
    apply();
    requestAnimationFrame(() => requestAnimationFrame(done));
  }
}

const STORAGE_KEY       = 'theme-preference';
const COLOR_STORAGE_KEY = 'color-theme-preference';

// Keeps the mobile browser-chrome color (<meta name="theme-color">,
// the strip above the page on Android Chrome / iOS Safari) in sync
// with the site's actual background instead of a color hardcoded in
// each page's <head>. Reads --color-bg AFTER data-theme is applied,
// so it's always whatever's currently on screen (light or dark) —
// never stale, never the old hardcoded purple.
function syncThemeColorMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim();
  if (bg) meta.setAttribute('content', bg);
}

// Sets data-theme, updates the toggle's aria state, and notifies listeners
function applyTheme(theme, toggleBtn) {
  document.documentElement.setAttribute('data-theme', theme);

  if (toggleBtn) {
    const isDark = theme === 'dark';
    toggleBtn.setAttribute('aria-checked', String(isDark));
    toggleBtn.setAttribute('aria-label', isDark ?
      'To light mode' : 'To dark mode');
  }

  syncThemeColorMeta();
  document.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
}

// Reads the stored/system light-dark preference, applies it, and wires the toggle
export function initTheme() {
  const toggleBtn = document.getElementById('themeToggle');

  const stored = localStorage.getItem(STORAGE_KEY);
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initialTheme = stored ?? (systemPrefersDark ? 'dark' : 'light');

  applyTheme(initialTheme, toggleBtn);

  if (!toggleBtn) return; // page has no theme toggle — nothing left to wire up

  toggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    switchAtOnce(() => applyTheme(next, toggleBtn));
    localStorage.setItem(STORAGE_KEY, next);
  });
}

// Sets data-color-theme, updates the toggle's aria state, and notifies listeners
function applyColorTheme(colorTheme, toggleBtn) {
  document.documentElement.setAttribute('data-color-theme', colorTheme);

  if (toggleBtn) {
    const isPink = colorTheme === 'pink';
    toggleBtn.setAttribute('aria-checked', String(isPink));
    toggleBtn.setAttribute('aria-label', isPink ?
      'To blue theme' : 'To pink theme');
  }

  document.dispatchEvent(new CustomEvent('colorthemechange', { detail: { colorTheme } }));
}

// Reads the stored blue/pink preference, applies it, and wires the toggle
export function initColorTheme() {
  const toggleBtn = document.getElementById('colorThemeToggle');

  const stored = localStorage.getItem(COLOR_STORAGE_KEY);
  const initialColorTheme = stored === 'pink' ? 'pink' : 'blue'; // "blauw" is the default

  applyColorTheme(initialColorTheme, toggleBtn);

  if (!toggleBtn) return; // page has no color-theme toggle — nothing left to wire up

  toggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-color-theme');
    const next = current === 'pink' ? 'blue' : 'pink';
    switchAtOnce(() => applyColorTheme(next, toggleBtn));
    localStorage.setItem(COLOR_STORAGE_KEY, next);
  });
}
