// =================================================================
// PRODUCTEN (producten.html)
// -----------------------------------------------------------------
// Producten, gegroepeerd in zelf te maken CATEGORIEËN (bv. "Keuken"
// met daarin Airfryer en Koffiemachine). Net als Dealtjes, maar zonder
// weekdagen of datums: de indeling is volledig vrij.
//
// DATAMODEL (alles in één document, zoals de andere pagina's):
//   { categories: [ {
//       id, name, emoji,
//       products: [ {
//         id, name,
//         image,        <- optioneel: link naar een plaatje OF kleine data-URL (upload)
//         description,  <- beschrijving
//         url,          <- link naar het product
//         info,         <- extra informatie (vrije tekst, optioneel)
//         extra: [ { label, value } ],   <- eigen velden, bv. { "Prijs", "€ 49,99" }
//         addedAt
//       } ]
//   } ] }
//
// Nieuwe categorieën en producten maak je op de pagina zelf; er is geen
// code of config nodig om iets toe te voegen.
//
// WAT KAN JE DOEN
//   - Categorieën: maken, hernoemen (✏️), verwijderen, volgorde (↑ ↓).
//   - Producten: toevoegen, aanpassen, verwijderen, verplaatsen naar een
//     andere categorie (↔ of via het formulier), volgorde in de categorie (◀ ▶).
//   - Zoeken over alle producten, filteren op één categorie, categorie
//     in- en uitklappen, en twee weergaven (per categorie / alles samen).
//
// OPSLAG: Worker + KV (cloudflare/producten/) als config.js een echte
// workerUrl heeft, anders localStorage (alleen dit apparaat). Uploads
// worden eerst klein gemaakt (resizeImage) en als data-URL in het
// document bewaard, net als bij Dealtjes. Weergave (per categorie/alles,
// ingeklapte categorieën) wordt alleen in deze browser onthouden.
// =================================================================

import { siteConfig } from '../config.js';
import { qs, qsa, escapeHtml, linkifyText } from '../modules/utils.js';
import { isUserActive, onPollResume } from '../modules/poll-guard.js';
import { setupPhotoField } from '../modules/photo-field.js';
import { newId, safeUrl, safeImage, hostLabel, resizeImage } from '../modules/catalog-utils.js';

const POLL_INTERVAL_MS = 15000;
const LOCAL_KEY = 'producten-data-v1';
const UI_KEY = 'producten-ui-v1';
const MAX_ORIGINAL_UPLOAD_BYTES = 15 * 1024 * 1024;
const RESIZE_MAX_DIMENSION = 640;
const ALL = 'all';
const ALL_KEY = '__all'; // sleutel voor "✏️ Wijzigen" in de weergave Alles samen

export function initProducten() {
  const root = document.getElementById('productenApp');
  if (!root) return; // not on this page

  const workerUrl = siteConfig.producten?.workerUrl || '';
  const remote = Boolean(workerUrl) && !workerUrl.includes('YOUR-SUBDOMAIN');

  const statusEl = qs('#prStatus', root);
  const listEl = qs('#prCategories', root);
  const emptyEl = qs('#prEmpty', root);
  const chipsEl = qs('#prChips', root);
  const searchEl = qs('#prSearch', root);
  const viewCategoriesBtn = qs('#prViewCategories', root);
  const viewAllBtn = qs('#prViewAll', root);
  const addCategoryBtn = qs('#prAddCategory', root);
  const addProductBtn = qs('#prAddProduct', root);
  const overlay = document.getElementById('prModalOverlay');
  const modalTitle = document.getElementById('prModalTitle');
  const modalBody = document.getElementById('prModalBody');
  const modalClose = document.getElementById('prModalClose');

  let data = { categories: [] };
  let updatedAt = null;
  let saving = false;
  let savePending = false;
  let query = '';
  let selectedCat = ALL; // ALL of een categorie-id
  const editing = new Set(); // categorie-id (of ALL_KEY): ✏️ Wijzigen staat daar aan

  // Weergave-voorkeuren (alleen deze browser)
  const ui = readUi();
  let viewMode = ui.view === 'all' ? 'all' : 'categories';
  const collapsed = new Set(Array.isArray(ui.collapsed) ? ui.collapsed : []);

  if (!remote) qs('#prLocalNotice', root)?.classList.remove('hidden');

  function readUi() {
    try { return JSON.parse(localStorage.getItem(UI_KEY) || '{}') || {}; } catch { return {}; }
  }
  function saveUi() {
    try { localStorage.setItem(UI_KEY, JSON.stringify({ view: viewMode, collapsed: [...collapsed] })); } catch { /* geen opslag: niet erg */ }
  }

  function setStatus(text, isError = false) {
    statusEl.textContent = text;
    statusEl.classList.toggle('dl-status-error', isError);
    statusEl.classList.toggle('hidden', !text);
  }

  // ---- Opslag -----------------------------------------------------

  function normalizeProduct(p) {
    return {
      id: p.id || newId(),
      name: String(p.name || '').slice(0, 200),
      image: safeImage(p.image),
      description: String(p.description || ''),
      url: safeUrl(p.url),
      info: String(p.info || ''),
      extra: (Array.isArray(p.extra) ? p.extra : [])
        .map((e) => ({ label: String(e?.label || ''), value: String(e?.value || '') }))
        .filter((e) => e.label || e.value),
      addedAt: p.addedAt || 0,
    };
  }

  function normalize(raw) {
    const cats = Array.isArray(raw?.categories) ? raw.categories : [];
    return {
      categories: cats.map((c) => ({
        id: c.id || newId(),
        name: c.name || 'Categorie',
        emoji: c.emoji || '',
        products: (Array.isArray(c.products) ? c.products : []).map(normalizeProduct),
      })),
    };
  }

  async function load({ silent = false } = {}) {
    if (!remote) {
      try { data = normalize(JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null')); } catch { data = { categories: [] }; }
      render();
      return;
    }
    if (!silent) setStatus('Laden…');
    try {
      const url = `${workerUrl}/producten${silent && updatedAt ? `?since=${encodeURIComponent(updatedAt)}` : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (!payload.unchanged) {
        data = normalize(payload.data);
        updatedAt = payload.updatedAt || null;
        render();
      }
      setStatus('');
    } catch (error) {
      console.error('Kon producten niet laden:', error);
      if (!silent) setStatus('❌ Kon producten niet laden. Probeer het opnieuw.', true);
    }
  }

  async function persist() {
    if (!remote) {
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
        setStatus('');
      } catch {
        setStatus('⚠️ Opslaan mislukt: de browser-opslag zit vol (te veel/grote afbeeldingen?).', true);
      }
      return;
    }
    if (saving) { savePending = true; return; }
    saving = true;
    try {
      const response = await fetch(`${workerUrl}/producten`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      updatedAt = payload.updatedAt || updatedAt;
      setStatus('');
    } catch (error) {
      console.error('Kon wijziging niet opslaan:', error);
      setStatus('⚠️ Wijziging niet opgeslagen (te grote afbeelding?), laatste versie wordt hersteld…', true);
      updatedAt = null;
      await load({ silent: true });
    } finally {
      saving = false;
      if (savePending) { savePending = false; persist(); }
    }
  }

  function commit() {
    render();
    persist();
  }

  // ---- Helpers ------------------------------------------------------

  const getCat = (id) => data.categories.find((c) => c.id === id);
  const catLabel = (c) => `${c.emoji ? `${escapeHtml(c.emoji)} ` : ''}${escapeHtml(c.name)}`;
  const productTitle = (p) => p.name.trim() || 'product';
  const searching = () => query.trim().length > 0;

  function matches(cat, p) {
    if (!searching()) return true;
    const hay = [p.name, p.description, p.info, p.url, cat.name, ...p.extra.flatMap((e) => [e.label, e.value])].join(' ').toLowerCase();
    return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  }

  /** Categorieën die nu getoond worden (categoriekeuze toegepast). */
  function shownCategories() {
    if (selectedCat !== ALL && getCat(selectedCat)) return data.categories.filter((c) => c.id === selectedCat);
    return data.categories;
  }

  // ---- Rendering ----------------------------------------------------

  function renderCard(cat, p, { editable = false, showCategory = false, canReorder = false, index = 0, count = 1 } = {}) {
    const title = escapeHtml(productTitle(p));
    const img = safeImage(p.image);
    const imageInner = img
      ? `<img src="${escapeHtml(img)}" alt="${title}" loading="lazy" referrerpolicy="no-referrer">`
      : '<span class="pr-card-placeholder" aria-hidden="true">🛍️</span>';
    const imageBlock = p.url
      ? `<a class="pr-card-image${img ? '' : ' pr-card-image-empty'}" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer" aria-label="${title} openen">${imageInner}</a>`
      : `<div class="pr-card-image${img ? '' : ' pr-card-image-empty'}">${imageInner}</div>`;

    const nameHtml = p.url
      ? `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
      : title;

    const extra = p.extra.length
      ? `<dl class="pr-extra">${p.extra.map((e) => `<div>${e.label ? `<dt>${escapeHtml(e.label)}</dt>` : ''}<dd>${linkifyText(e.value)}</dd></div>`).join('')}</dl>`
      : '';

    const host = hostLabel(p.url);
    const actions = editable ? `
      <div class="dl-card-actions pr-card-actions">
        ${canReorder ? `<button type="button" class="dl-icon-btn" data-action="prod-left" aria-label="${title} naar voren" ${index === 0 ? 'disabled' : ''}>◀</button>
        <button type="button" class="dl-icon-btn" data-action="prod-right" aria-label="${title} naar achteren" ${index === count - 1 ? 'disabled' : ''}>▶</button>` : ''}
        <button type="button" class="dl-icon-btn" data-action="move-product" aria-label="${title} verplaatsen naar een andere categorie" title="Verplaatsen">↔</button>
        <button type="button" class="dl-icon-btn" data-action="edit-product" aria-label="${title} bewerken" title="Bewerken">✏️</button>
        <button type="button" class="dl-icon-btn dl-danger" data-action="delete-product" aria-label="${title} verwijderen" title="Verwijderen">✕</button>
      </div>` : '';

    return `
      <article class="pr-card" data-product="${escapeHtml(p.id)}" data-cat="${escapeHtml(cat.id)}">
        ${imageBlock}
        <div class="pr-card-body">
          ${showCategory ? `<p class="dl-card-cat">${catLabel(cat)}</p>` : ''}
          <h3 class="pr-card-title">${nameHtml}</h3>
          ${p.description ? `<p class="pr-card-desc">${escapeHtml(p.description)}</p>` : ''}
          ${p.info ? `<div class="pr-card-info"><span aria-hidden="true">ℹ️</span><span>${linkifyText(p.info)}</span></div>` : ''}
          ${extra}
          ${p.url ? `<a class="btn btn-outline btn-sm pr-card-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">🔗 ${escapeHtml(host || 'Bekijk product')}</a>` : ''}
        </div>
        ${actions}
      </article>`;
  }

  function footButtons(key, addAction, addLabel) {
    const on = editing.has(key);
    return `<div class="dl-category-foot">
        <button type="button" class="btn btn-outline" data-action="${addAction}">${addLabel}</button>
        <button type="button" class="btn btn-outline dl-edit-toggle" data-action="toggle-edit" aria-pressed="${on}">✏️ Wijzigen</button>
      </div>`;
  }

  function renderCategory(cat) {
    const index = data.categories.indexOf(cat);
    const shown = cat.products.filter((p) => matches(cat, p));
    const isCollapsed = collapsed.has(cat.id) && !searching();
    const editable = editing.has(cat.id);
    const name = escapeHtml(cat.name);
    const canReorder = editable && !searching();

    let content = '';
    if (!isCollapsed) {
      if (cat.products.length === 0) content = '<p class="dl-no-items">Nog geen producten in deze categorie.</p>';
      else if (shown.length === 0) content = '<p class="dl-no-items">Geen producten gevonden.</p>';
      else {
        content = `<div class="pr-grid">${shown.map((p) => renderCard(cat, p, {
          editable, canReorder, index: cat.products.indexOf(p), count: cat.products.length,
        })).join('')}</div>`;
      }
    }
    const isEmpty = !isCollapsed && (cat.products.length === 0 || shown.length === 0);
    const countText = searching() ? `${shown.length}/${cat.products.length}` : String(cat.products.length);

    return `
      <section class="dl-category pr-category${isEmpty ? ' dl-category-empty pr-category-empty' : ''}" data-cat="${escapeHtml(cat.id)}" aria-label="${name}">
        <div class="dl-category-head">
          <h2 class="dl-category-title">
            <button type="button" class="pr-collapse" data-action="toggle-collapse" aria-expanded="${!isCollapsed}" aria-label="${name} ${isCollapsed ? 'uitklappen' : 'inklappen'}">${isCollapsed ? '▸' : '▾'}</button>
            ${catLabel(cat)} <span class="pr-count" aria-label="${countText} producten">${countText}</span>
          </h2>
          <div class="dl-category-actions">
            <button type="button" class="dl-icon-btn" data-action="cat-up" aria-label="${name} omhoog" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="dl-icon-btn" data-action="cat-down" aria-label="${name} omlaag" ${index === data.categories.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="dl-icon-btn" data-action="edit-cat" aria-label="Categorie ${name} aanpassen" title="Hernoemen of verwijderen">✏️</button>
          </div>
        </div>
        ${content}
        ${isCollapsed ? '' : footButtons(cat.id, 'add-product', `➕ Product toevoegen aan ${name}`)}
      </section>`;
  }

  // "Alles samen": één groot raster met de producten van alle (gekozen) categorieën.
  function renderCombined() {
    const editable = editing.has(ALL_KEY);
    const items = [];
    shownCategories().forEach((cat) => cat.products.forEach((p) => { if (matches(cat, p)) items.push({ cat, p }); }));
    const content = items.length
      ? `<div class="pr-grid">${items.map(({ cat, p }) => renderCard(cat, p, { editable, showCategory: true })).join('')}</div>`
      : `<p class="dl-no-items">${searching() ? 'Geen producten gevonden.' : 'Nog geen producten.'}</p>`;
    return `
      <section class="dl-category pr-category${items.length === 0 ? ' dl-category-empty pr-category-empty' : ''}" data-combined="1" aria-label="Alle producten">
        <div class="dl-category-head">
          <h2 class="dl-category-title">🗓️ Alle producten <span class="pr-count">${items.length}</span></h2>
        </div>
        ${content}
        ${footButtons(ALL_KEY, 'add-any', '➕ Product toevoegen')}
      </section>`;
  }

  function renderChips() {
    if (data.categories.length < 2) { chipsEl.classList.add('hidden'); chipsEl.innerHTML = ''; return; }
    const total = data.categories.reduce((n, c) => n + c.products.length, 0);
    chipsEl.classList.remove('hidden');
    chipsEl.innerHTML = `<button type="button" class="dl-chip" role="tab" data-action="chip" data-cat="${ALL}" aria-selected="${selectedCat === ALL}">Alle (${total})</button>`
      + data.categories.map((c) => `<button type="button" class="dl-chip" role="tab" data-action="chip" data-cat="${escapeHtml(c.id)}" aria-selected="${selectedCat === c.id}">${catLabel(c)} (${c.products.length})</button>`).join('');
  }

  function render() {
    // Een verwijderde categorie mag niet blijven "geselecteerd"
    if (selectedCat !== ALL && !getCat(selectedCat)) selectedCat = ALL;

    emptyEl.classList.toggle('hidden', data.categories.length > 0);
    renderChips();

    if (data.categories.length === 0) {
      listEl.innerHTML = '';
    } else if (viewMode === 'all') {
      listEl.innerHTML = renderCombined();
    } else {
      let cats = shownCategories();
      // Tijdens het zoeken alleen categorieën waarin iets gevonden is
      if (searching()) cats = cats.filter((c) => c.products.some((p) => matches(c, p)));
      listEl.innerHTML = cats.length
        ? cats.map(renderCategory).join('')
        : '<div class="empty-state">Geen producten gevonden.</div>';
    }
    viewCategoriesBtn.setAttribute('aria-pressed', String(viewMode === 'categories'));
    viewAllBtn.setAttribute('aria-pressed', String(viewMode === 'all'));
  }

  // ---- Popup basis --------------------------------------------------

  function openModal(title, node) {
    modalTitle.textContent = title;
    modalBody.innerHTML = '';
    modalBody.appendChild(node);
    overlay.classList.remove('hidden');
    document.body.classList.add('dl-modal-open');
    overlay.scrollTop = 0;
  }
  function closeModal() {
    overlay.classList.add('hidden');
    document.body.classList.remove('dl-modal-open');
    modalBody.innerHTML = '';
  }
  modalClose.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.classList.contains('hidden')) closeModal(); });

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  // ---- Popup: categorie kiezen (toevoegen / verplaatsen) -------------

  function openCategoryPicker({ title, hint, exclude = null, onPick }) {
    const cats = data.categories.filter((c) => c.id !== exclude);
    const node = el(`
      <div class="dl-form">
        <p class="dl-hint dl-center-text">${escapeHtml(hint)}</p>
        <div class="dl-picker">
          ${cats.map((c) => `<button type="button" class="dl-template dl-picker-btn" data-cat="${escapeHtml(c.id)}"><strong>${catLabel(c)}</strong><span>${c.products.length} product${c.products.length === 1 ? '' : 'en'}</span></button>`).join('')}
        </div>
        <div class="dl-form-buttons"><button type="button" class="btn btn-outline" data-cancel>Annuleren</button></div>
      </div>`);
    qsa('[data-cat]', node).forEach((b) => b.addEventListener('click', () => onPick(b.dataset.cat)));
    qs('[data-cancel]', node).addEventListener('click', closeModal);
    openModal(title, node);
  }

  // ---- Popup: categorie aanmaken / aanpassen ---------------------------

  function openCategoryModal(catId) {
    const existing = catId ? getCat(catId) : null;
    const form = el(`
      <form class="dl-form" novalidate>
        <div class="dl-field">
          <span class="dl-label">Naam en icoontje</span>
          <div class="dl-row">
            <input type="text" class="dl-emoji-input" maxlength="4" placeholder="Icoon" title="Leeg laten = geen icoon" aria-label="Icoon (emoji), leeg laten voor geen icoon" value="${escapeHtml(existing?.emoji || '')}">
            <input type="text" class="dl-name-input" maxlength="80" placeholder="Naam (bv. Keuken)" aria-label="Naam van de categorie" value="${escapeHtml(existing?.name || '')}">
          </div>
        </div>
        <p class="dl-form-error" aria-live="polite"></p>
        <div class="dl-form-buttons">
          <button type="submit" class="btn btn-primary">${existing ? 'Opslaan' : 'Categorie aanmaken'}</button>
          <button type="button" class="btn btn-outline" data-cancel>Annuleren</button>
        </div>
        ${existing ? '<div class="dl-form-buttons"><button type="button" class="btn btn-outline dl-btn-danger" data-delete>🗑️ Categorie verwijderen</button></div>' : ''}
      </form>`);

    const errorEl = qs('.dl-form-error', form);
    const nameInput = qs('.dl-name-input', form);
    const emojiInput = qs('.dl-emoji-input', form);

    qs('[data-cancel]', form).addEventListener('click', closeModal);
    qs('[data-delete]', form)?.addEventListener('click', () => {
      const n = existing.products.length;
      if (!window.confirm(`Categorie “${existing.name}”${n ? ` met alle ${n} producten` : ''} verwijderen?`)) return;
      data.categories = data.categories.filter((c) => c.id !== existing.id);
      editing.delete(existing.id);
      collapsed.delete(existing.id);
      saveUi();
      closeModal();
      commit();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      if (!name) { errorEl.textContent = 'Geef de categorie een naam.'; nameInput.focus(); return; }
      if (existing) {
        existing.name = name;
        existing.emoji = emojiInput.value.trim();
      } else {
        const created = { id: newId(), name, emoji: emojiInput.value.trim(), products: [] };
        data.categories.push(created);
        selectedCat = ALL;
      }
      closeModal();
      commit();
    });

    openModal(existing ? 'Categorie aanpassen' : 'Nieuwe categorie', form);
    nameInput.focus();
  }

  // ---- Popup: product toevoegen / aanpassen -----------------------------

  function dispatchFile(input, file) {
    try {
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change'));
    } catch { /* oudere browsers: dan werkt plakken alleen als een veld focus heeft */ }
  }

  function openProductModal(catId, productId) {
    const cat = getCat(catId);
    if (!cat) return;
    const existing = productId ? cat.products.find((p) => p.id === productId) : null;
    const v = existing || { name: '', image: '', description: '', url: '', info: '', extra: [] };
    const extra = v.extra.map((e) => ({ ...e }));

    const form = el(`
      <form class="dl-form" novalidate>
        ${data.categories.length > 1 ? `
        <div class="dl-field">
          <label class="dl-label" for="prFieldCat">Categorie</label>
          <select id="prFieldCat">
            ${data.categories.map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === cat.id ? 'selected' : ''}>${c.emoji ? `${escapeHtml(c.emoji)} ` : ''}${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>` : ''}
        <div class="dl-field"><label class="dl-label">Naam<input type="text" data-f="name" maxlength="200" value="${escapeHtml(v.name)}"></label></div>

        <div class="dl-field dl-image-field" data-image>
          <span class="dl-label">Afbeelding (optioneel)</span>
          <input type="url" class="dl-image-url" maxlength="2000" placeholder="Link naar een afbeelding (https://…)" aria-label="Afbeelding: link naar afbeelding">
          <label class="gf-add-photo-label">
            📷 …of upload een bestand
            <span class="gf-add-photo-filename" data-default-text="Kies bestand" aria-hidden="true">Kies bestand</span>
            <input type="file" class="gf-add-photo" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Afbeelding: bestand kiezen">
          </label>
          <p class="gf-dropzone-hint">…of sleep een plaatje hierheen (ook van een andere website) of plak het met Ctrl+V. Een upload gaat voor op de link.</p>
          <div class="gf-photo-preview hidden">
            <img class="gf-photo-preview-img" alt="Voorbeeld" referrerpolicy="no-referrer">
            <button type="button" class="gf-photo-clear" aria-label="Afbeelding verwijderen">✕</button>
          </div>
        </div>

        <div class="dl-field"><label class="dl-label">Beschrijving<textarea data-f="description" maxlength="1500" rows="3">${escapeHtml(v.description)}</textarea></label></div>
        <div class="dl-field"><label class="dl-label">Link naar het product<input type="url" data-f="url" maxlength="2000" placeholder="https://…" value="${escapeHtml(v.url)}"></label></div>
        <div class="dl-field"><label class="dl-label">Extra informatie (optioneel)<textarea data-f="info" maxlength="1500" rows="2" placeholder="Bijvoorbeeld: waar gekocht, garantie, tips…">${escapeHtml(v.info)}</textarea></label></div>

        <div class="dl-field">
          <span class="dl-label">Eigen velden (optioneel), bv. Prijs, Merk, Winkel</span>
          <div class="pr-extra-edit"></div>
          <div class="dl-center"><button type="button" class="btn btn-outline btn-sm" data-add-extra>➕ Veld toevoegen</button></div>
        </div>

        <p class="dl-form-error" aria-live="polite"></p>
        <div class="dl-form-buttons">
          <button type="submit" class="btn btn-primary">${existing ? 'Opslaan' : 'Toevoegen'}</button>
          <button type="button" class="btn btn-outline" data-cancel>Annuleren</button>
        </div>
        ${existing ? '<div class="dl-form-buttons"><button type="button" class="btn btn-outline dl-btn-danger" data-delete>🗑️ Verwijderen</button></div>' : ''}
      </form>`);

    const errorEl = qs('.dl-form-error', form);
    const extraEl = qs('.pr-extra-edit', form);

    function renderExtra() {
      extraEl.innerHTML = extra.map((e, i) => `
        <div class="pr-extra-row" data-i="${i}">
          <input type="text" data-prop="label" maxlength="40" placeholder="Naam (bv. Prijs)" aria-label="Naam van het veld" value="${escapeHtml(e.label)}">
          <input type="text" data-prop="value" maxlength="300" placeholder="Waarde (bv. € 49,99)" aria-label="Waarde van het veld" value="${escapeHtml(e.value)}">
          <button type="button" class="dl-icon-btn dl-danger" data-act="remove" aria-label="Veld verwijderen">✕</button>
        </div>`).join('') || '<p class="dl-hint">Nog geen eigen velden.</p>';
    }
    renderExtra();
    extraEl.addEventListener('input', (e) => {
      const row = e.target.closest('.pr-extra-row');
      const prop = e.target.dataset.prop;
      if (row && prop) extra[Number(row.dataset.i)][prop] = e.target.value;
    });
    extraEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act="remove"]');
      if (!btn) return;
      extra.splice(Number(btn.closest('.pr-extra-row').dataset.i), 1);
      renderExtra();
    });
    qs('[data-add-extra]', form).addEventListener('click', () => {
      extra.push({ label: '', value: '' });
      renderExtra();
      extraEl.querySelector('.pr-extra-row:last-child input')?.focus();
    });

    // afbeeldingsveld (zelfde gedrag als Dealtjes)
    const box = qs('[data-image]', form);
    const urlInput = qs('.dl-image-url', box);
    const fileInput = qs('input[type="file"]', box);
    const ctl = setupPhotoField(box, { errorEl, maxBytes: MAX_ORIGINAL_UPLOAD_BYTES });
    const image = { keep: '' };
    const current = v.image ? safeImage(v.image) : '';
    if (current) {
      if (current.startsWith('data:')) image.keep = current;
      else urlInput.value = current;
      ctl.showExisting(current);
    }
    urlInput.addEventListener('input', () => {
      image.keep = '';
      ctl.showExisting(safeImage(urlInput.value) || '');
    });
    fileInput.addEventListener('change', () => { if (fileInput.files?.length) { urlInput.value = ''; image.keep = ''; } });
    qs('.gf-photo-clear', box).addEventListener('click', () => { urlInput.value = ''; image.keep = ''; });

    // Ctrl+V ergens in het formulier -> afbeeldingsveld
    form.addEventListener('paste', (e) => {
      if (e.target.closest('.dl-image-field')) return; // regelt photo-field zelf
      const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      dispatchFile(fileInput, file);
    });

    qs('[data-cancel]', form).addEventListener('click', closeModal);
    qs('[data-delete]', form)?.addEventListener('click', () => {
      if (!window.confirm(`“${productTitle(existing)}” verwijderen?`)) return;
      cat.products = cat.products.filter((p) => p.id !== existing.id);
      closeModal();
      commit();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errorEl.textContent = '';
      const submitBtn = qs('button[type="submit"]', form);
      const name = qs('[data-f="name"]', form).value.trim();
      if (!name) { errorEl.textContent = 'Geef het product een naam.'; qs('[data-f="name"]', form).focus(); return; }

      const urlRaw = qs('[data-f="url"]', form).value.trim();
      if (urlRaw && !safeUrl(urlRaw)) { errorEl.textContent = 'De link naar het product lijkt geen geldige link (begin met https://).'; return; }

      submitBtn.disabled = true;
      await ctl.whenReady(); // plaatje van een andere website kan nog laden
      let imageValue = '';
      const file = ctl.getFile();
      if (file) {
        try { imageValue = await resizeImage(file, RESIZE_MAX_DIMENSION); } catch (err) { submitBtn.disabled = false; errorEl.textContent = err.message; return; }
      } else if (urlInput.value.trim()) {
        imageValue = safeUrl(urlInput.value);
        if (!imageValue) { submitBtn.disabled = false; errorEl.textContent = 'Afbeelding: dat lijkt geen geldige link.'; return; }
      } else {
        imageValue = image.keep || '';
      }

      const out = {
        id: existing?.id || newId(),
        name,
        image: imageValue,
        description: qs('[data-f="description"]', form).value.trim(),
        url: urlRaw ? safeUrl(urlRaw) : '',
        info: qs('[data-f="info"]', form).value.trim(),
        extra: extra.map((x) => ({ label: x.label.trim(), value: x.value.trim() })).filter((x) => x.label || x.value),
        addedAt: existing?.addedAt || Date.now(),
      };

      const targetId = qs('#prFieldCat', form)?.value || cat.id;
      const target = getCat(targetId) || cat;
      if (existing) {
        if (target.id === cat.id) {
          cat.products[cat.products.indexOf(existing)] = out;
        } else { // via het formulier naar een andere categorie verplaatst
          cat.products = cat.products.filter((p) => p.id !== existing.id);
          target.products.push(out);
        }
      } else {
        target.products.push(out);
      }
      closeModal();
      commit();
    });

    openModal(existing ? 'Product aanpassen' : `Product toevoegen aan ${cat.name}`, form);
    qs('[data-f="name"]', form).focus();
  }

  // ---- Product toevoegen vanuit de toolbar / Alles samen -----------------

  function startAddProduct() {
    if (data.categories.length === 0) {
      setStatus('Maak eerst een categorie aan om een product in te zetten.', true);
      openCategoryModal(null);
      return;
    }
    setStatus('');
    const preferred = selectedCat !== ALL ? getCat(selectedCat) : null;
    if (preferred) { openProductModal(preferred.id, null); return; }
    if (data.categories.length === 1) { openProductModal(data.categories[0].id, null); return; }
    openCategoryPicker({
      title: 'Toevoegen aan…',
      hint: 'In welke categorie wil je een product toevoegen?',
      onPick: (id) => openProductModal(id, null),
    });
  }

  function startMoveProduct(cat, product) {
    if (data.categories.length < 2) {
      setStatus('Maak eerst nog een categorie aan om een product naartoe te kunnen verplaatsen.', true);
      return;
    }
    setStatus('');
    openCategoryPicker({
      title: `“${productTitle(product)}” verplaatsen`,
      hint: 'Naar welke categorie wil je dit product verplaatsen?',
      exclude: cat.id,
      onPick: (id) => {
        const target = getCat(id);
        if (!target) return;
        cat.products = cat.products.filter((p) => p.id !== product.id);
        target.products.push(product);
        closeModal();
        commit();
      },
    });
  }

  // ---- Wiring --------------------------------------------------------

  addCategoryBtn.addEventListener('click', () => openCategoryModal(null));
  addProductBtn.addEventListener('click', startAddProduct);

  searchEl.addEventListener('input', () => { query = searchEl.value.trim(); render(); });
  viewCategoriesBtn.addEventListener('click', () => { viewMode = 'categories'; saveUi(); render(); });
  viewAllBtn.addEventListener('click', () => { viewMode = 'all'; saveUi(); render(); });

  chipsEl.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action="chip"]');
    if (!btn) return;
    selectedCat = btn.dataset.cat;
    render();
  });

  listEl.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const sectionEl = btn.closest('.pr-category');
    const combined = Boolean(sectionEl?.dataset.combined);
    const cardEl = btn.closest('.pr-card');
    // Op een kaart (ook in "Alles samen") bepaalt de kaart zelf bij welke categorie hij hoort.
    const cat = getCat((cardEl || sectionEl)?.dataset.cat);
    const product = cat && cardEl ? cat.products.find((p) => p.id === cardEl.dataset.product) : null;

    if (action === 'toggle-edit') {
      const key = combined ? ALL_KEY : cat?.id;
      if (!key) return;
      if (editing.has(key)) editing.delete(key); else editing.add(key);
      render();
    } else if (action === 'add-any') {
      startAddProduct();
    } else if (!cat) {
      // geen categorie bekend: niets te doen
    } else if (action === 'toggle-collapse') {
      if (collapsed.has(cat.id)) collapsed.delete(cat.id); else collapsed.add(cat.id);
      saveUi();
      render();
    } else if (action === 'edit-cat') {
      openCategoryModal(cat.id);
    } else if (action === 'cat-up' || action === 'cat-down') {
      const i = data.categories.indexOf(cat);
      const j = action === 'cat-up' ? i - 1 : i + 1;
      if (j < 0 || j >= data.categories.length) return;
      [data.categories[i], data.categories[j]] = [data.categories[j], data.categories[i]];
      commit();
    } else if (action === 'add-product') {
      openProductModal(cat.id, null);
    } else if (!product) {
      // product niet meer gevonden (bv. net door de ander verwijderd)
    } else if (action === 'edit-product') {
      openProductModal(cat.id, product.id);
    } else if (action === 'move-product') {
      startMoveProduct(cat, product);
    } else if (action === 'prod-left' || action === 'prod-right') {
      const i = cat.products.indexOf(product);
      const j = action === 'prod-left' ? i - 1 : i + 1;
      if (j < 0 || j >= cat.products.length) return;
      [cat.products[i], cat.products[j]] = [cat.products[j], cat.products[i]];
      commit();
    } else if (action === 'delete-product') {
      if (!window.confirm(`“${productTitle(product)}” verwijderen?`)) return;
      cat.products = cat.products.filter((p) => p.id !== product.id);
      commit();
    }
  });

  // ---- Synchroniseren met de andere persoon (alleen met Worker) ---------

  if (remote) {
    setInterval(() => {
      if (isUserActive() && !saving && overlay.classList.contains('hidden')) load({ silent: true });
    }, POLL_INTERVAL_MS);
    onPollResume(() => { if (!saving && overlay.classList.contains('hidden')) load({ silent: true }); });
  }

  load();
}
