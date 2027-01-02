// =================================================================
// NAV "MEER" DROPDOWN
// -----------------------------------------------------------------
// Renders every page from siteConfig.pages that ISN'T one of the
// permanent nav links (Home / Lijstje / Ticketmaster / Studie Timer) into a
// dropdown, in alfabetische volgorde (ook "coming soon"-items, grijs getoond).
// Add a new page to config.js's `pages` array and it appears here
// automatically; no HTML edits needed for that part.
//
// GROEPEN MET UITKLAPMENU (siteConfig.navGroups, bv. "Recepten")
// Een groep is één hoofdonderdeel in "Meer" met een submenu (flyout) met
// meerdere opties. Pagina's die in een groep zitten worden niet ook nog
// los getoond. Het submenu:
//   - opent bij hover (muis) en blijft open terwijl je van het hoofdonderdeel
//     naar het submenu beweegt (onzichtbare "brug" + korte sluitvertraging);
//   - opent bij klik/tik op apparaten zonder hover (touch) en in het smalle
//     hamburgermenu (daar klapt het inline open, als accordeon);
//   - is met het toetsenbord te bedienen (Enter/Spatie/pijltjes, Escape sluit
//     en zet de focus terug, Tab buiten het submenu sluit het);
//   - kiest zelf aan welke kant het verschijnt, zie positionSubmenu().
// =================================================================

import { siteConfig } from '../config.js';
import { qsa, escapeHtml, siteRootUrl } from './utils.js';

// hrefs that already have their own permanent link in the nav —
// keep this in sync with the <nav> markup in every HTML file.
const PERMANENT_LINKS = new Set(['index.html', 'lijstje.html', 'ticketmaster.html', 'timer.html', 'habbit-tracker.html']);

// Onder deze breedte is het hamburgermenu actief (zie navbar.css/dropdown.css):
// het submenu staat dan inline onder het hoofdonderdeel i.p.v. als flyout.
const STACKED_QUERY = '(max-width: 1100px)';

const SUBMENU_GAP = 4;        // ruimte tussen het hoofdonderdeel en de flyout (px)
const VIEWPORT_MARGIN = 12;   // zo dicht mag de flyout bij de rand van het scherm komen (px)
const CLOSE_DELAY_MS = 160;   // hoe lang het submenu na het verlaten van de muis nog blijft staan

// Renders one dropdown row: a real link if available, else a disabled
// (greyed out) placeholder.
function renderItem(page) {
  const isAvailable = page.status === 'available' && page.href;

  if (isAvailable) {
    return `<a href="${siteRootUrl(page.href)}" role="menuitem"><span class="nav-menu-label">${escapeHtml(page.title)}</span></a>`;
  }

  // Not available yet: shown greyed out and unclickable, without a badge.
  return `<span class="dropdown-item-disabled" role="menuitem" aria-disabled="true">${escapeHtml(page.title)}</span>`;
}

// Renders one group: a trigger button plus its (initially closed) submenu.
function renderGroup(group) {
  const id = escapeHtml(group.id);
  const links = group.items
    .map((item) => `
        <a href="${siteRootUrl(item.href)}" role="menuitem">
          ${item.emoji ? `<span class="nav-submenu-icon" aria-hidden="true">${escapeHtml(item.emoji)}</span>` : ''}
          <span class="nav-menu-label">${escapeHtml(item.label)}</span>
        </a>`)
    .join('');

  return `
    <div class="nav-submenu-item" data-submenu-group="${id}">
      <button type="button" class="nav-submenu-trigger" id="navSubmenuBtn-${id}" role="menuitem"
              aria-haspopup="menu" aria-expanded="false" aria-controls="navSubmenu-${id}">
        <span class="nav-menu-label">${escapeHtml(group.title)}</span>
        <span class="nav-submenu-chevron" aria-hidden="true">›</span>
      </button>
      <div class="nav-submenu" id="navSubmenu-${id}" role="menu" aria-labelledby="navSubmenuBtn-${id}" data-placement="right">
        ${links}
      </div>
    </div>`;
}

// Builds the "Meer" dropdown from config.js and wires up open/close.
export function initNavDropdown() {
  const dropdown = document.getElementById('navMoreDropdown');
  const trigger = document.getElementById('navMoreBtn');
  const menu = document.getElementById('navMoreMenu');
  if (!dropdown || !trigger || !menu) return; // page has no dropdown — nothing to do

  const groups = (siteConfig.navGroups || []).filter((group) => Array.isArray(group.items) && group.items.length > 0);
  const groupedHrefs = new Set(groups.flatMap((group) => group.items.map((item) => item.href)));

  // Alfabetisch op titel (Nederlandse sortering, hoofdletters en leestekens tellen niet mee).
  // Losse pagina's en groepen staan door elkaar op hun alfabetische plek.
  const entries = [
    ...siteConfig.pages
      .filter((page) => !PERMANENT_LINKS.has(page.href) && !groupedHrefs.has(page.href))
      .map((page) => ({ title: page.title, html: renderItem(page) })),
    ...groups.map((group) => ({ title: group.title, html: renderGroup(group) })),
  ].sort((a, b) => a.title.localeCompare(b.title, 'nl', { sensitivity: 'base', ignorePunctuation: false }));

  menu.innerHTML = entries.map((entry) => entry.html).join('');

  // Nothing extra to show yet? Hide the whole "Meer" entry rather
  // than displaying an empty button.
  if (entries.length === 0) {
    dropdown.classList.add('hidden');
    return;
  }

  const submenus = qsa('.nav-submenu-item', menu).map((item) => setupSubmenu(item, menu));

  // Hamburgermenu (smal scherm): klapt een groep onderaan de lijst open, dan scrollt het menu mee naar beneden, zodat de nieuwe opties
  // niet achter de adresbalk blijven. Bij dichtklappen krimpt de lijst vanzelf terug (de browser houdt de scrollpositie binnen de lijst).
  menu.addEventListener('submenu-open', (event) => {
    if (!window.matchMedia(STACKED_QUERY).matches) return;
    const target = event.target;
    requestAnimationFrame(() => requestAnimationFrame(() => target.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })));
  });
  const closeSubmenus = (exceptItem = null) => submenus.forEach((sub) => { if (sub.item !== exceptItem) sub.close(); });

  // Closes the dropdown and updates aria-expanded
  function closeMenu() {
    dropdown.classList.remove('open');
    trigger.setAttribute('aria-expanded', 'false');
    closeSubmenus();
  }

  // Toggles the dropdown open/closed
  function toggleMenu() {
    const isOpen = dropdown.classList.toggle('open');
    trigger.setAttribute('aria-expanded', String(isOpen));
    if (!isOpen) closeSubmenus();
    // Meer is nu zichtbaar en dus meetbaar: bepaal alvast aan welke kant elk submenu komt.
    else {
      setOrigin();
      submenus.forEach((sub) => sub.refresh());
    }
  }

  // Laat het menu vanuit de knop "Meer" groeien. offsetLeft/Width negeren de transform.
  function setOrigin() {
    const bar = menu.offsetParent;
    if (!bar) return;
    const button = trigger.getBoundingClientRect();
    const menuLeft = bar.getBoundingClientRect().left + menu.offsetLeft - menu.offsetWidth / 2;
    menu.style.setProperty('--origin-x', `${button.left + button.width / 2 - menuLeft}px`);
  }

  trigger.addEventListener('click', (event) => {
    event.stopPropagation(); // don't let the document click-listener below close it immediately
    toggleMenu();
  });

  // Click anywhere outside the dropdown closes it.
  document.addEventListener('click', (event) => {
    if (!dropdown.contains(event.target)) closeMenu();
  });

  // Escape closes it and returns focus to the trigger button.
  // (Een open submenu vangt zijn eigen Escape op en stopt de event, dus dan sluit alleen het submenu.)
  dropdown.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeMenu();
      trigger.focus();
    }
  });

  // Clicking a real (available) link inside it closes the dropdown too.
  qsa('a', menu).forEach((link) => link.addEventListener('click', closeMenu));

  // Opent er een submenu, dan sluiten eventuele andere (bij meerdere groepen).
  menu.addEventListener('submenu-open', (event) => closeSubmenus(event.target.closest('.nav-submenu-item')));
}

// -----------------------------------------------------------------
// ÉÉN SUBMENU (flyout) — gedrag + positionering
// -----------------------------------------------------------------
function setupSubmenu(item, menu) {
  const button = item.querySelector('.nav-submenu-trigger');
  const panel = item.querySelector('.nav-submenu');
  const links = qsa('a', panel);
  const stackedMq = window.matchMedia(STACKED_QUERY);

  let isOpen = false;
  let openedBy = 'click'; // 'hover' | 'click' | 'key' — alleen een hover-geopend submenu sluit vanzelf als de muis weggaat
  let closeTimer = null;
  let closePending = false;
  let lastPointerType = '';
  let rafId = 0;

  // Markeer het hoofdonderdeel als de huidige pagina in het submenu zit.
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  const hasCurrent = links.some((link) => new URL(link.getAttribute('href'), window.location.href).pathname.split('/').pop() === currentPage);
  if (hasCurrent) item.classList.add('has-current');

  // ---- Positionering ------------------------------------------------
  // De flyout staat absoluut BINNEN het Meer-menu (.nav-dropdown-menu is
  // zelf `position:absolute`), dus alle coördinaten hieronder worden eerst
  // in schermcoördinaten uitgerekend en daarna naar het Meer-menu omgerekend.
  //
  // Waar komt hij? Dat hangt af van in welke KOLOM van het Meer-menu
  // "Recepten" staat:
  //   - linker kolom   -> direct rechts naast "Recepten" (op dezelfde hoogte)
  //   - rechter kolom  -> direct links naast "Recepten"
  //   - middelste kolom (of maar één kolom) -> direct onder de knop zelf,
  //     mag over de andere opties heen vallen
  // Past de gewenste plek niet in het scherm, dan wordt de andere kant
  // geprobeerd, en als laatste "onder de knop" (dat wordt altijd binnen
  // het scherm geklemd). Zo valt hij nooit buiten het scherm.
  function preferredPlacement() {
    const menuRect = menu.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const columns = Math.max(1, getComputedStyle(menu).gridTemplateColumns.split(' ').filter(Boolean).length);
    if (columns < 2 || menuRect.width === 0) return 'below';

    const fraction = (buttonRect.left + buttonRect.width / 2 - menuRect.left) / menuRect.width;
    const column = Math.min(columns - 1, Math.max(0, Math.floor(fraction * columns)));
    if (column === 0) return 'right';
    if (column === columns - 1) return 'left';
    return 'below';
  }

  function positionSubmenu() {
    if (stackedMq.matches) {
      // Hamburgermenu: inline accordeon, geen absolute positionering.
      panel.dataset.placement = 'inline';
      item.dataset.placement = 'inline';
      panel.style.left = '';
      panel.style.top = '';
      panel.style.removeProperty('--sub-item-w');
      panel.style.removeProperty('--sub-item-h');
      return;
    }

    const menuRect = menu.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    // Elke optie in het submenu krijgt precies de breedte én hoogte van het hoofdonderdeel
    // (zie .nav-submenu a in dropdown.css); pas daarna meten we het paneel zelf.
    panel.style.setProperty('--sub-item-w', `${buttonRect.width}px`);
    panel.style.setProperty('--sub-item-h', `${buttonRect.height}px`);
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));

    const spots = {
      // Zijkant: de bovenkant van de flyout valt precies samen met de bovenkant van het
      // hoofdonderdeel (het grijze vlak bij hover). Direct grenzend aan het hoofdonderdeel zelf
      // (mag over de andere kolommen heen vallen).
      right: () => ({ left: buttonRect.right + SUBMENU_GAP, top: buttonRect.top }),
      left: () => ({ left: buttonRect.left - SUBMENU_GAP - width, top: buttonRect.top }),
      below: () => ({ left: buttonRect.left + buttonRect.width / 2 - width / 2, top: buttonRect.bottom + 4 }),
    };
    const fitsHorizontally = (spot) => spot.left >= VIEWPORT_MARGIN && spot.left + width <= viewportWidth - VIEWPORT_MARGIN;

    const preferred = preferredPlacement();
    const order = preferred === 'right' ? ['right', 'left', 'below']
      : preferred === 'left' ? ['left', 'right', 'below']
      : ['below'];

    let placement = 'below';
    let spot = spots.below();
    for (const candidate of order) {
      const candidateSpot = spots[candidate]();
      if (candidate === 'below' || fitsHorizontally(candidateSpot)) {
        placement = candidate;
        spot = candidateSpot;
        break;
      }
    }

    let { left, top } = spot;
    if (placement === 'below') {
      // Onder de knop: horizontaal in het scherm houden; past hij er onderaan niet meer, dan erboven.
      left = clamp(left, VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN);
      if (top + height > viewportHeight - VIEWPORT_MARGIN && buttonRect.top - 4 - height >= VIEWPORT_MARGIN) {
        top = buttonRect.top - 4 - height;
        placement = 'above';
      }
    }
    top = clamp(top, VIEWPORT_MARGIN, viewportHeight - height - VIEWPORT_MARGIN);

    panel.dataset.placement = placement;
    item.dataset.placement = placement;
    panel.style.left = `${left - menuRect.left}px`;
    panel.style.top = `${top - menuRect.top}px`;
  }

  function schedulePosition() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => { if (isOpen) positionSubmenu(); });
  }

  // ---- Open / sluiten -----------------------------------------------
  function open(by = 'click') {
    cancelClose();
    openedBy = by;
    if (isOpen) return;
    // Eerst positioneren (het paneel is al gemeten-baar: het is verborgen via
    // visibility/opacity, niet via display:none), dan pas zichtbaar maken,
    // zodat het niet eerst op een verkeerde plek flitst.
    positionSubmenu();
    isOpen = true;
    item.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
    item.dispatchEvent(new CustomEvent('submenu-open', { bubbles: true }));
  }

  function close({ returnFocus = false } = {}) {
    cancelClose();
    stopAiming();
    if (!isOpen) return;
    isOpen = false;
    item.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  }

  function cancelClose() {
    clearTimeout(closeTimer);
    closePending = false;
  }

  function closeSoon() {
    cancelClose();
    closePending = true;
    closeTimer = setTimeout(() => { closePending = false; close(); }, CLOSE_DELAY_MS);
  }

  // ---- Muis: hover -----------------------------------------------------
  // Het submenu is een kind van `item`, dus van het hoofdonderdeel naar het
  // submenu bewegen verlaat `item` niet (en een onzichtbare brug in de CSS
  // vult de tussenruimte). Staat de flyout ná het hele Meer-menu (bv. "Recepten"
  // links, flyout rechts), dan moet de muis eerst over andere opties heen. Daarom
  // blijft het submenu open zolang de muis binnen een "veilige driehoek" blijft:
  // van de plek waar hij het hoofdonderdeel verliet naar de dichtstbijzijnde
  // rand van het submenu. Gaat hij ergens anders heen, dan sluit het na een
  // korte vertraging (die ook een schuine muisbeweging opvangt).
  let aimFrom = null;

  function stopAiming() {
    aimFrom = null;
    document.removeEventListener('pointermove', onAimMove);
  }

  function aimTriangle() {
    const r = panel.getBoundingClientRect();
    const placement = panel.dataset.placement;
    if (placement === 'right') return [{ x: r.left, y: r.top }, { x: r.left, y: r.bottom }];
    if (placement === 'left') return [{ x: r.right, y: r.top }, { x: r.right, y: r.bottom }];
    if (placement === 'above') return [{ x: r.left, y: r.bottom }, { x: r.right, y: r.bottom }];
    return [{ x: r.left, y: r.top }, { x: r.right, y: r.top }]; // below
  }

  function insideTriangle(p, a, b, c) {
    const sign = (p1, p2, p3) => (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
    const d1 = sign(p, a, b);
    const d2 = sign(p, b, c);
    const d3 = sign(p, c, a);
    const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
    const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNegative && hasPositive);
  }

  function onAimMove(event) {
    if (!isOpen || openedBy !== 'hover' || !aimFrom) { stopAiming(); return; }
    if (item.contains(event.target)) return; // terug op het hoofdonderdeel/submenu: pointerenter regelt de rest
    const [b, c] = aimTriangle();
    // Een paar pixels ruimte rond de driehoek, zodat iets afwijken niet meteen sluit.
    const point = { x: event.clientX, y: event.clientY };
    const inside = insideTriangle(point, aimFrom, b, c);
    if (inside) cancelClose();
    else if (!closePending) closeSoon();
  }

  item.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse' || stackedMq.matches) return;
    stopAiming();
    open('hover');
  });
  item.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse' || stackedMq.matches) return;
    if (!isOpen || openedBy !== 'hover') return;
    aimFrom = { x: event.clientX, y: event.clientY };
    document.addEventListener('pointermove', onAimMove, { passive: true });
    closeSoon(); // sluit tenzij de muis in de veilige driehoek (of terug op het submenu) blijft
  });

  // ---- Klik / tik / toetsenbord op de knop ---------------------------
  button.addEventListener('pointerdown', (event) => { lastPointerType = event.pointerType; });
  button.addEventListener('click', (event) => {
    const byMouse = lastPointerType === 'mouse' && event.detail > 0;
    lastPointerType = '';
    if (byMouse && !stackedMq.matches) {
      // Met de muis opent hover het al; een klik moet het dan niet weer dichtklappen.
      open('hover');
      return;
    }
    if (isOpen) close();
    else open(event.detail === 0 ? 'key' : 'click');
  });

  // ---- Toetsenbord -------------------------------------------------------
  const focusLink = (index) => {
    if (!links.length) return;
    links[(index + links.length) % links.length].focus();
  };

  button.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowRight', 'ArrowLeft'].includes(event.key)) {
      event.preventDefault();
      open('key');
      focusLink(0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      open('key');
      focusLink(-1);
    }
  });

  panel.addEventListener('keydown', (event) => {
    const index = links.indexOf(document.activeElement);
    const back = panel.dataset.placement === 'left' ? 'ArrowRight' : 'ArrowLeft';
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); focusLink(index + 1); break;
      case 'ArrowUp': event.preventDefault(); focusLink(index - 1); break;
      case 'Home': event.preventDefault(); focusLink(0); break;
      case 'End': event.preventDefault(); focusLink(-1); break;
      case back:
        if (panel.dataset.placement === 'inline') break;
        event.preventDefault();
        close({ returnFocus: true });
        break;
      default: break;
    }
  });

  // Escape: sluit alleen dit submenu (niet ook nog het hele Meer-menu) en zet de focus terug.
  item.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.stopPropagation();
    close({ returnFocus: true });
  });

  // Focus verlaat het hoofdonderdeel + submenu (Tab / Shift+Tab) -> sluiten.
  item.addEventListener('focusout', (event) => {
    if (!isOpen || item.contains(event.relatedTarget)) return;
    if (openedBy === 'hover' && item.matches(':hover')) return; // muis staat er nog op
    close();
  });

  // Klik/tik buiten dit onderdeel (maar binnen of buiten Meer) sluit het submenu.
  document.addEventListener('pointerdown', (event) => {
    if (isOpen && !item.contains(event.target)) close();
  });

  // ---- Houd de positie kloppend ------------------------------------------
  window.addEventListener('resize', schedulePosition, { passive: true });
  window.addEventListener('scroll', schedulePosition, { passive: true });
  stackedMq.addEventListener?.('change', () => { close(); positionSubmenu(); });

  // Klik op een optie: het Meer-menu sluit zichzelf (zie initNavDropdown); hier alleen netjes opruimen.
  links.forEach((link) => link.addEventListener('click', () => close()));

  return { item, close, open, refresh: positionSubmenu };
}
