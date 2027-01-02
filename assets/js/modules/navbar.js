// =================================================================
// NAVBAR BEHAVIOUR
// -----------------------------------------------------------------
// Every function here checks that its element exists before doing
// anything. That guard is deliberate: this same file is imported
// on every page, but not every page has every element (e.g. only
// template.html currently has #backToTop). Without the guard, a
// missing element on one page would throw and silently stop every
// later line in the file from running.
// =================================================================

import { qsa } from './utils.js';

/** Hamburger button <-> collapsible mobile nav panel. */
export function initMobileMenu() {
  const menuBtn  = document.getElementById('menuBtn');
  const navLinks = document.getElementById('navLinks');
  if (!menuBtn || !navLinks) return;

  menuBtn.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('show');
    menuBtn.setAttribute('aria-expanded', String(isOpen));
  });

  // Close the mobile panel after tapping any link inside it.
  qsa('a', navLinks).forEach((link) => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('show');
      menuBtn.setAttribute('aria-expanded', 'false');
    });
  });
}

/** Adds aria-current + an '.active' class to whichever nav link matches the current page. */
export function initActiveNavLink() {
  const navLinks = document.getElementById('navLinks');
  if (!navLinks) return;

  const currentPage = window.location.pathname.split('/').pop() || 'index.html';

  qsa('a', navLinks).forEach((link) => {
    // href is now an absolute URL (rewritten in layout.js so subfolder
    // pages resolve correctly), so compare just the filename portion
    // instead of the raw attribute string.
    const linkPage = new URL(link.getAttribute('href'), window.location.href).pathname.split('/').pop();
    if (linkPage === currentPage) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });
}

/** Adds a subtle shadow to the sticky navbar once the page has scrolled. */
export function initScrolledShadow() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;

  window.addEventListener(
    'scroll',
    () => navbar.classList.toggle('scrolled', window.scrollY > 20),
    { passive: true }
  );
}

/** Smooth-scrolls for any in-page `#anchor` link. */
export function initSmoothScroll() {
  qsa('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      // Re-read the href at click time rather than trusting the
      // selector this listener was originally bound under: some links
      // (e.g. recepten.js's "Bekijk op AH.nl" modal link) start out as
      // a bare "#" placeholder — matching the a[href^="#"] selector
      // above — and get rewritten to a real external URL once JS fills
      // them in. Without the startsWith('#') check, a rewritten link
      // like "https://www.ah.nl/allerhande/recept/..." would get
      // passed straight into document.querySelector() below, which
      // throws (it's not a valid CSS selector) instead of just letting
      // the browser follow the link normally.
      const targetId = link.getAttribute('href');
      if (!targetId || targetId === '#' || !targetId.startsWith('#')) return;

      const target = document.querySelector(targetId);
      if (!target) return; // not every "#something" link necessarily has a matching element

      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

/** Floating "back to top" button: appears after scrolling, scrolls smoothly to top on click. */
export function initBackToTop() {
  const topBtn = document.getElementById('backToTop');
  if (!topBtn) return;

  window.addEventListener(
    'scroll',
    () => topBtn.classList.toggle('show', window.scrollY > 500),
    { passive: true }
  );

  topBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  alignWithLastBlock(topBtn);
}

// Keeps the button's bottom edge level with the bottom of the lowest visible
// block in <main>, once that block scrolls into view. Empty wrappers and the
// padding of sections don't count.
function alignWithLastBlock(button) {
  const main = document.querySelector('main') || document.body;
  const SOLID = 'img, input, textarea, select, button, canvas, svg, video, iframe, table';
  let blockBottom = null; // in page coordinates
  let pending = false;
  let stale = true;

  // Lowest painted edge inside `element` (viewport coordinates), or -Infinity
  function lowestEdge(element) {
    if (element === button || element.tagName === 'DIALOG') return -Infinity;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.position === 'fixed' || style.position === 'absolute') return -Infinity;
    const rect = element.getBoundingClientRect();
    const painted = style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0 && (
      element.matches(SOLID)
      || style.backgroundColor !== 'rgba(0, 0, 0, 0)'
      || style.backgroundImage !== 'none'
      || style.boxShadow !== 'none'
      || parseFloat(style.borderBottomWidth) > 0
      || [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim())
    );
    // A full-width section background is not a "block"; look inside it
    if (painted && element.tagName !== 'SECTION' && element !== main) return rect.bottom;
    return Math.max(-Infinity, ...[...element.children].map(lowestEdge));
  }

  function update() {
    pending = false;
    if (stale) {
      const edge = lowestEdge(main);
      blockBottom = Number.isFinite(edge) ? edge + window.scrollY : null;
      stale = false;
    }
    const lift = blockBottom === null ? 0 : window.innerHeight - (blockBottom - window.scrollY);
    button.style.setProperty('--btt-align-bottom', `${Math.max(0, lift)}px`);
  }

  function schedule(remeasure) {
    if (remeasure) stale = true;
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  }

  window.addEventListener('scroll', () => schedule(false), { passive: true });
  window.addEventListener('resize', () => schedule(true));
  new ResizeObserver(() => schedule(true)).observe(document.body);
  new MutationObserver(() => schedule(true)).observe(main, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'],
  });
  schedule(true);
}

/** Terugknop in de app-weergave (beginscherm), op elke pagina behalve Home. */
export function initAppBack() {
  const button = document.getElementById('appBackBtn');
  const standalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const home = new URL('../../../index.html', import.meta.url).pathname;
  const isHome = [home, home.replace('index.html', '')].includes(window.location.pathname);
  if (!button || !standalone || isHome) return;

  button.hidden = false;
  button.addEventListener('click', () => {
    if (window.history.length > 1) window.history.back();
    else window.location.href = home;
  });
}
