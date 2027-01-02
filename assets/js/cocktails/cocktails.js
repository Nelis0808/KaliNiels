// =================================================================
// COCKTAILS (cocktails.html)
// -----------------------------------------------------------------
// Bladert door de cocktails die in de Worker staan (siteConfig.cocktails.workerUrl),
// met filters, favorieten, rating en een uitgebreide weergave.
//
// WAT WAAR HERKOMT
//   GET /meta              klein; vertelt of er iets staat en welke versie
//   GET /index?v=<versie>  de lijst van alle cocktails in korte velden (± 2 MB, door de browser
//                          onthouden zolang de versie gelijk blijft) — hiermee werken kaarten en
//                          ALLE filters direct, in de browser, zonder per filter een aanvraag
//   GET /state             favorieten + ratings
//   GET /cocktail?id=      het hele recept, pas als je een cocktail opent
// De pure rekenfuncties (schatting van de tijd, filteren, tellers, schalen) staan in
// cocktail-data.js en zijn los getest; dit bestand is alleen de koppeling met de pagina.
//
// FILTERS (alles combineert; binnen een groep geldt "of", tussen groepen "en")
//   Bovenaan, altijd zichtbaar:  zoeken + aantal glazen · Favorieten / Alles / Overig / Alcoholvrij / Reset ·
//                                basisspirit-knoppen · Onbeoordeeld of Rating N+ · Max. N min · sorteren ·
//                                🎲 Verras me
//   Onder "Meer filters":        klapmenu per groep (standaard allemaal open) (methode, glas, categorie, familie, techniek,
//                                dieet, kleur, ingrediënten, sterkte, tijd, beginletter) met tellers
//   Altijd:                      Reset (alles tegelijk) · bewaar combinatie als "Mijn filters" ·
//                                per groep een eigen ✕ om alleen die groep te wissen
// De filterstand staat in de URL (#...), dus een refresh, de terugknop en een gedeelde link
// houden je selectie vast.
// =================================================================

import { siteConfig } from '../config.js';
import { escapeHtml, debounce, preventNumberInputScroll } from '../modules/utils.js';
import { setupRecipeToList } from '../recepten/recipe-to-list.js';
import { heartHtml } from '../recepten/recipe-heart.js';
import * as D from './cocktail-data.js';

const PAGE_SIZE = 48; // "Meer laden" voegt er telkens zoveel toe
const MAX_GLASSES = 20;
const STORE = { glasses: 'cocktails-glazen', presets: 'cocktails-mijn-filters' };
const LETTER_OPTIONS = ['0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

const store = {
  get(key, fallback = null) { try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* geen opslag: dan onthoudt hij het niet */ } },
};

const prettify = (value) => String(value).replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
const cap = (value) => String(value || '').replace(/^./, (c) => c.toUpperCase());
const safeHttps = (url) => (typeof url === 'string' && /^https:\/\//.test(url) ? url : '');

export function initCocktails() {
  const root = document.getElementById('cocktailsApp');
  if (!root) return; // niet deze pagina

  const cfg = siteConfig.cocktails || {};
  const workerUrl = (cfg.workerUrl || '').replace(/\/$/, '');
  const sourceOrigin = cfg.sourceOrigin || 'https://24cocktails.com';
  const $ = (id) => document.getElementById(id);

  const el = {
    configWarning: $('ctConfigWarning'), emptyNotice: $('ctEmptyNotice'), toolbar: $('ctToolbar'),
    tabs: $('ctTabs'), tabsMain: $('ctTabsMain'), search: $('ctSearch'),
    unrated: $('ctFilterUnrated'), minRating: $('ctMinRating'), maxTime: $('ctMaxTime'),
    sort: $('ctSort'), moreToggle: $('ctMoreToggle'), moreCount: $('ctMoreCount'),
    surprise: $('ctSurprise'), more: $('ctMore'), groups: $('ctGroups'), savePreset: $('ctSavePreset'), resetInPanel: $('ctResetInPanel'),
    presets: $('ctPresets'), active: $('ctActive'), reset: $('ctReset'), glassesDefault: $('ctGlassesDefault'),
    status: $('ctStatus'), results: $('ctResults'), loadMore: $('ctLoadMore'),
    overlay: $('ctOverlay'), modalClose: $('ctModalClose'), loading: $('ctModalLoading'), content: $('ctModalContent'), error: $('ctModalError'),
    gallery: $('ctGallery'), track: $('ctGalleryTrack'), prev: $('ctGalleryPrev'), next: $('ctGalleryNext'), galleryLabel: $('ctGalleryLabel'), dots: $('ctGalleryDots'),
    title: $('ctModalTitle'), stars: $('ctModalStars'), modalFav: $('ctModalFavorite'),
    meta: $('ctModalMeta'), description: $('ctModalDescription'), story: $('ctModalStory'), facts: $('ctFacts'),
    glasses: $('ctModalGlasses'), minus: $('ctGlassesMinus'), plus: $('ctGlassesPlus'), modalSurprise: $('ctModalSurprise'),
    ingredients: $('ctModalIngredients'), steps: $('ctModalSteps'), tipsSection: $('ctTipsSection'), tips: $('ctModalTips'),
    variationsSection: $('ctVariationsSection'), variations: $('ctModalVariations'), addToList: $('ctModalAddToList'), sourceLink: $('ctModalSourceLink'),
    relatedSection: $('ctRelatedSection'), related: $('ctRelated'),
  };

  const workerConfigured = () => Boolean(workerUrl) && !workerUrl.includes('YOUR-SUBDOMAIN');
  if (!workerConfigured()) {
    el.configWarning.classList.remove('hidden');
    el.toolbar.classList.add('hidden');
    el.status.textContent = '';
    return;
  }

  // ---------------------------------------------------------------- state
  let entries = [];
  const byId = new Map();
  let filters = D.defaultFilters();
  let results = [];
  let shown = 0;
  let favorites = []; // [{ id, addedAt }]
  const favSet = new Set();
  const ratings = new Map();
  const ctx = { favorites: favSet, ratings };
  let defaultGlasses = clampGlasses(parseInt(store.get(STORE.glasses, '1'), 10));
  let presets = loadPresets();
  const detailCache = new Map();

  let modal = { id: null, detail: null, glasses: 1, slides: [], startSlide: 0, lastFocus: null, token: 0, viaSurprise: false };
  const groupDefs = [];       // { id, label, emoji, options:[{id,label,swatch}] }
  const optionEls = new Map(); // `${group}:${value}` -> button
  const groupEls = new Map();  // group -> { details, badge, clear }
  let baseTabsDef = []; // { id, label, emoji, row }

  function clampGlasses(n) { return Number.isFinite(n) ? Math.min(MAX_GLASSES, Math.max(1, n)) : 1; }
  function loadPresets() { try { const p = JSON.parse(store.get(STORE.presets, '[]')); return Array.isArray(p) ? p.slice(0, 12) : []; } catch { return []; } }
  const savePresets = () => store.set(STORE.presets, JSON.stringify(presets));

  // ---------------------------------------------------------------- Worker
  async function api(path, options = {}) {
    const response = await fetch(`${workerUrl}${path}`, options);
    let data = null;
    try { data = await response.json(); } catch { /* geen JSON */ }
    if (!response.ok) {
      const error = new Error((data && data.error) || `HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  let favTimer = null;
  function saveFavorites() {
    clearTimeout(favTimer);
    favTimer = setTimeout(() => {
      api('/favorites', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ favorites }) })
        .catch((error) => setStatus(`Favorieten opslaan mislukt: ${error.message}`, true));
    }, 350);
  }

  // ---------------------------------------------------------------- labels
  const groupById = (id) => groupDefs.find((g) => g.id === id);
  function optionLabel(groupId, value) {
    const opt = groupById(groupId)?.options.find((o) => o.id === value);
    return opt ? opt.label : prettify(value);
  }
  const baseLabel = (id) => baseTabsDef.find((t) => t.id === id)?.label || prettify(id);
  const timeText = (e) => `ca. ${e.time} min`;
  const abvText = (e) => (e.b === 'na' || e.a === 0 ? 'alcoholvrij' : (e.a !== null && e.a !== undefined ? `${String(e.a).replace('.', ',')}%` : ''));

  function setStatus(text, isError = false) {
    el.status.textContent = text;
    el.status.style.color = isError ? 'var(--color-danger)' : '';
  }

  // ---------------------------------------------------------------- opbouw van de filters
  function buildGroupDefs() {
    const hasPopular = entries.some((e) => e.p);
    (cfg.groups || []).filter((g) => g.id !== 'popular' || hasPopular).forEach((g) => groupDefs.push({ ...g, options: (g.options || []).map((o) => ({ ...o })) }));
    groupDefs.push({ id: 'letter', label: 'Beginletter', emoji: '🔤', options: LETTER_OPTIONS.map((l) => ({ id: l, label: l })) });
    // waarden die wel in de data zitten maar niet in config.js: achteraan toevoegen
    groupDefs.forEach((g) => {
      const fn = D.FILTER_GROUPS[g.id];
      if (!fn) return;
      const known = new Set(g.options.map((o) => o.id));
      const extra = new Map();
      entries.forEach((e) => fn(e).forEach((v) => { if (v && !known.has(v)) extra.set(v, (extra.get(v) || 0) + 1); }));
      Array.from(extra.entries()).sort((a, b) => b[1] - a[1]).forEach(([v]) => g.options.push({ id: v, label: prettify(v) }));
    });
    // idem voor basisspirits
    baseTabsDef = (cfg.baseTabs || []).map((t) => ({ ...t }));
    const knownBases = new Set(baseTabsDef.map((t) => t.id));
    const extraBases = new Map();
    entries.forEach((e) => { if (e.b && !knownBases.has(e.b)) extraBases.set(e.b, (extraBases.get(e.b) || 0) + 1); });
    Array.from(extraBases.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([id]) => baseTabsDef.push({ id, label: prettify(id), emoji: '🍹', row: 2 }));
  }

  function buildGroupsPanel() {
    el.groups.innerHTML = '';
    groupDefs.forEach((g) => {
      const details = document.createElement('details');
      details.className = 'ct-group';
      details.dataset.group = g.id;
      details.open = true; // standaard alles uitgeklapt
      // Breedte naar het aantal opties (met een minimum, zodat het altijd leesbaar blijft):
      // zo worden alle blokken ongeveer even hoog.
      const n = Math.max(1, g.options.length);
      details.style.flex = `${n} 1 ${Math.max(210, Math.min(520, 80 + n * 34))}px`;
      const swatchOf = (o) => (o.swatch ? `<span class="ct-swatch" style="background:${escapeHtml(o.swatch)}"></span>` : '');
      details.innerHTML = `
        <summary>
          <span class="ct-group-title"><span aria-hidden="true">${escapeHtml(g.emoji || '')}</span> ${escapeHtml(g.label)}</span>
          <span class="ct-group-badge hidden"></span>
          <button type="button" class="ct-group-clear hidden" aria-label="${escapeHtml(g.label)}: filter wissen">✕</button>
          <span class="ct-caret" aria-hidden="true">▾</span>
        </summary>
        <div class="ct-options"></div>`;
      const box = details.querySelector('.ct-options');
      g.options.forEach((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ct-opt';
        b.dataset.group = g.id;
        b.dataset.value = o.id;
        b.setAttribute('aria-pressed', 'false');
        b.innerHTML = `${swatchOf(o)}<span class="ct-opt-label">${escapeHtml(o.label)}</span><span class="ct-opt-count"></span>`;
        box.appendChild(b);
        optionEls.set(`${g.id}:${o.id}`, b);
      });
      groupEls.set(g.id, { details, badge: details.querySelector('.ct-group-badge'), clear: details.querySelector('.ct-group-clear') });
      el.groups.appendChild(details);
    });
  }

  // ---------------------------------------------------------------- filters bijwerken op het scherm
  function updateTabs() {
    // De tellers negeren "alleen favorieten", anders zouden de spirit-knoppen grijs worden zodra je favorieten bekijkt.
    const { total, counts } = D.baseCounts(entries, { ...filters, fav: false }, ctx);
    const favOn = filters.fav;
    const tab = (id, label, emoji, count, pressed, extra = '') => `<button type="button" class="rpt-tab ct-tab" data-base="${escapeHtml(id)}" aria-pressed="${pressed}"${extra}>${emoji ? `${escapeHtml(emoji)} ` : ''}${escapeHtml(label)}${count === null ? '' : ` <span class="ct-tab-count">${count.toLocaleString('nl-NL')}</span>`}</button>`;
    const spirit = (t) => {
      const count = counts.get(t.id) || 0;
      const on = !favOn && filters.base === t.id;
      return tab(t.id, t.label, t.emoji, count, on, !on && count === 0 ? ' disabled' : '');
    };
    const rowOne = baseTabsDef.filter((t) => t.row === 1);
    const rowTwo = baseTabsDef.filter((t) => t.row !== 1);
    el.tabsMain.innerHTML = [
      `<button type="button" class="rpt-tab ct-tab" data-fav-tab="1" aria-pressed="${favOn}">❤️ Favorieten <span class="ct-tab-count">${favSet.size.toLocaleString('nl-NL')}</span></button>`,
      tab('all', 'Alles', '', total, !favOn && filters.base === 'all'),
      ...rowOne.map(spirit),
    ].join('');
    el.tabs.innerHTML = rowTwo.map(spirit).join('');
  }

  function updateQuick() {
    el.unrated.setAttribute('aria-pressed', String(filters.rating === 'none'));
    const numeric = /^[1-5]$/.test(filters.rating) ? filters.rating : '';
    if (document.activeElement !== el.minRating) el.minRating.value = numeric;
    if (document.activeElement !== el.maxTime) el.maxTime.value = filters.maxTime ? String(filters.maxTime) : '';
    el.minRating.closest('.ct-num-chip').classList.toggle('is-on', Boolean(numeric));
    el.maxTime.closest('.ct-num-chip').classList.toggle('is-on', Boolean(filters.maxTime));
    el.sort.value = filters.sort;
    if (document.activeElement !== el.search) el.search.value = filters.q;
  }

  function groupFilterCount() {
    return D.GROUP_IDS.reduce((n, id) => n + filters.groups[id].size, 0);
  }

  function updateGroups() {
    const open = !el.more.classList.contains('hidden');
    const counts = open ? D.facetCounts(entries, filters, ctx) : null;
    groupDefs.forEach((g) => {
      const parts = groupEls.get(g.id);
      const selected = filters.groups[g.id];
      parts.badge.textContent = String(selected.size);
      parts.badge.classList.toggle('hidden', selected.size === 0);
      parts.clear.classList.toggle('hidden', selected.size === 0);
      parts.details.classList.toggle('has-active', selected.size > 0);
      g.options.forEach((o) => {
        const btn = optionEls.get(`${g.id}:${o.id}`);
        const on = selected.has(o.id);
        btn.setAttribute('aria-pressed', String(on));
        if (counts) {
          const c = counts[g.id].get(o.id) || 0;
          btn.querySelector('.ct-opt-count').textContent = c.toLocaleString('nl-NL');
          btn.disabled = c === 0 && !on;
          btn.classList.toggle('is-empty', c === 0);
        }
      });
    });
    const n = groupFilterCount();
    el.moreCount.textContent = n ? String(n) : '';
    el.moreCount.classList.toggle('hidden', !n);
  }

  function activeChips() {
    const chips = [];
    if (filters.base !== 'all') chips.push({ label: `${baseLabel(filters.base)}`, clear: () => { filters.base = 'all'; } });
    if (filters.q.trim()) chips.push({ label: `“${filters.q.trim()}”`, clear: () => { filters.q = ''; } });
    if (filters.fav) chips.push({ label: '❤️ Favorieten', clear: () => { filters.fav = false; } });
    if (filters.maxTime) chips.push({ label: `⏱ Max. ${filters.maxTime} min`, clear: () => { filters.maxTime = 0; } });
    if (filters.rating === 'none') chips.push({ label: '☆ Onbeoordeeld', clear: () => { filters.rating = 'all'; } });
    else if (filters.rating !== 'all') chips.push({ label: `⭐ Rating ${filters.rating}+`, clear: () => { filters.rating = 'all'; } });
    groupDefs.forEach((g) => {
      filters.groups[g.id].forEach((v) => chips.push({ label: `${g.label}: ${optionLabel(g.id, v)}`, clear: () => { filters.groups[g.id].delete(v); } }));
    });
    return chips;
  }
  let chipActions = [];

  function updateActive() {
    const chips = activeChips();
    chipActions = chips.map((c) => c.clear);
    el.active.innerHTML = chips.map((c, i) => `<button type="button" class="ct-active-chip" data-i="${i}" aria-label="Filter verwijderen: ${escapeHtml(c.label)}">${escapeHtml(c.label)} <span aria-hidden="true">✕</span></button>`).join('');
    const any = chips.length > 0 || filters.sort !== 'popular';
    el.reset.disabled = !any;
    el.resetInPanel.disabled = !any;
    el.savePreset.disabled = chips.length === 0;
  }

  function updatePresets() {
    el.presets.classList.toggle('hidden', presets.length === 0);
    el.presets.innerHTML = presets.length
      ? `<span class="ct-presets-label">Mijn filters:</span>${presets.map((p, i) => `<span class="ct-preset"><button type="button" class="rpt-chip ct-chip" data-apply="${i}">💾 ${escapeHtml(p.name)}</button><button type="button" class="ct-preset-del" data-del="${i}" aria-label="Bewaard filter ${escapeHtml(p.name)} verwijderen">✕</button></span>`).join('')}`
      : '';
  }

  // ---------------------------------------------------------------- resultaten
  function cardHtml(e) {
    const fav = favSet.has(e.id);
    const rating = ratings.get(e.id);
    const meta = [`⏱ ${timeText(e)}`, abvText(e), rating ? `⭐ ${rating}/5` : ''].filter(Boolean).join(' · ');
    const img = safeHttps(D.imageUrlFor(e));
    return `
      <article class="rpt-card ct-card" data-id="${escapeHtml(e.id)}">
        <button type="button" class="rpt-card-favorite" data-fav="${escapeHtml(e.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Verwijderen uit' : 'Toevoegen aan'} favorieten: ${escapeHtml(e.name)}">${heartHtml(fav)}</button>
        <div class="rpt-card-image ct-card-image"><img src="${escapeHtml(img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>
        <div class="rpt-card-body">
          <h3 class="rpt-card-title"><button type="button" class="ct-card-open" data-open="${escapeHtml(e.id)}">${escapeHtml(e.name)}</button></h3>
          ${e.mainIngredient ? `<p class="rpt-card-tag">${escapeHtml(e.mainIngredient)}</p>` : ''}
          <p class="rpt-card-meta">${escapeHtml(meta)}</p>
        </div>
      </article>`;
  }

  function appendCards() {
    const next = results.slice(shown, shown + PAGE_SIZE);
    if (!next.length) return;
    el.results.insertAdjacentHTML('beforeend', next.map(cardHtml).join(''));
    shown += next.length;
    const rest = results.length - shown;
    el.loadMore.classList.toggle('hidden', rest <= 0);
    el.loadMore.textContent = `Meer laden (nog ${rest.toLocaleString('nl-NL')})`;
  }

  // "Bedoeld u": dichtstbijzijnde cocktailnaam of woord (alleen cocktails die de overige filters wel halen)
  function editDistance(a, b) {
    const m = a.length; const n = b.length;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i += 1) {
      const cur = [i];
      for (let j = 1; j <= n; j += 1) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  function suggestFor(q) {
    const query = D.normalizeText(q || '').trim();
    if (query.length < 2) return '';
    const pool = entries.filter((e) => D.matchesFilters(e, D.withQueryWords({ ...filters, q: '' }), ctx));
    let best = ''; let bestScore = Infinity;
    const limit = Math.max(1, Math.floor(query.length / 3));
    for (const e of pool) {
      const cands = [[e.nameNorm, e.name]];
      e.nameNorm.split(/\s+/).forEach((w, i) => { if (w.length > 2) cands.push([w, e.name.split(/\s+/)[i] || w]); });
      for (const [norm, label] of cands) {
        const d = Math.min(editDistance(query, norm), norm.startsWith(query.slice(0, 3)) ? editDistance(query, norm.slice(0, query.length)) + 1 : Infinity);
        if (d <= limit && d < bestScore) { bestScore = d; best = label; }
      }
    }
    return best;
  }

  function renderResults({ keepScroll = false } = {}) {
    results = D.applyFilters(entries, filters, ctx);
    shown = 0;
    el.results.innerHTML = '';
    if (!results.length) {
      const hint = suggestFor(filters.q);
      el.results.innerHTML = `<div class="ct-empty"><p>Geen cocktails gevonden met deze filters.</p>${hint ? `<p class="ct-suggest">Bedoeld u: <button type="button" class="ct-suggest-btn" data-suggest="${escapeHtml(hint)}">${escapeHtml(hint)}</button>?</p>` : ''}<button type="button" class="btn btn-outline btn-sm" data-action="reset">↺ Reset filters</button></div>`;
      el.loadMore.classList.add('hidden');
    } else {
      appendCards();
    }
    const total = entries.length;
    const filtered = results.length !== total;
    setStatus(`${results.length.toLocaleString('nl-NL')} cocktail${results.length === 1 ? '' : 's'}${filtered ? ` van ${total.toLocaleString('nl-NL')}` : ''}`);
    if (!keepScroll) { /* de pagina blijft staan waar hij is; alleen de lijst wisselt */ }
  }

  function refresh({ results: redo = true, hash = true } = {}) {
    updateTabs();
    updateQuick();
    updateGroups();
    updateActive();
    if (redo) renderResults();
    if (hash) writeHash(false);
  }

  const refreshSearch = debounce(() => refresh(), 220);

  // ---------------------------------------------------------------- URL
  function hashString() { return D.filtersToHash(filters, modal.id); }
  function writeHash(push) {
    const hash = hashString();
    const url = `${location.pathname}${location.search}${hash}`;
    try { if (push) history.pushState({ ctOpen: true }, '', url); else history.replaceState(history.state, '', url); } catch { /* sandbox */ }
  }

  // ---------------------------------------------------------------- favorieten + rating
  function toggleFavorite(id) {
    const index = favorites.findIndex((f) => f.id === id);
    if (index >= 0) { favorites.splice(index, 1); favSet.delete(id); } else { favorites.push({ id, addedAt: Date.now() }); favSet.add(id); }
    saveFavorites();
    syncHearts(id);
    updateTabs(); // teller op het Favorieten-tabje
    if (filters.fav) refresh(); // in de favorietenweergave verdwijnt een ontliket kaartje meteen
  }

  function syncHearts(id) {
    const fav = favSet.has(id);
    const name = byId.get(id)?.name || '';
    el.results.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((b) => {
      b.innerHTML = heartHtml(fav);
      b.setAttribute('aria-pressed', String(fav));
      b.setAttribute('aria-label', `${fav ? 'Verwijderen uit' : 'Toevoegen aan'} favorieten: ${name}`);
    });
    if (modal.id === id) { el.modalFav.innerHTML = heartHtml(fav); el.modalFav.setAttribute('aria-pressed', String(fav)); el.modalFav.setAttribute('aria-label', fav ? 'Verwijderen uit favorieten' : 'Toevoegen aan favorieten'); }
  }

  async function setRating(id, value) {
    const previous = ratings.get(id) || 0;
    if (value === previous) value = 0; // nogmaals dezelfde ster = wissen
    if (value) ratings.set(id, value); else ratings.delete(id);
    renderStars();
    updateCardMeta(id);
    try {
      await api('/rating', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, value }) });
    } catch (error) {
      if (previous) ratings.set(id, previous); else ratings.delete(id);
      renderStars();
      updateCardMeta(id);
      setStatus(`Rating opslaan mislukt: ${error.message}`, true);
    }
  }

  function updateCardMeta(id) {
    const e = byId.get(id);
    const card = el.results.querySelector(`.ct-card[data-id="${CSS.escape(id)}"]`);
    if (!e || !card) return;
    const rating = ratings.get(id);
    card.querySelector('.rpt-card-meta').textContent = [`⏱ ${timeText(e)}`, abvText(e), rating ? `⭐ ${rating}/5` : ''].filter(Boolean).join(' · ');
  }

  function renderStars() {
    if (!modal.id) return;
    const current = ratings.get(modal.id) || 0;
    el.stars.innerHTML = [1, 2, 3, 4, 5].map((n) => `<button type="button" class="ct-star${n <= current ? ' is-on' : ''}" role="radio" data-star="${n}" aria-checked="${n === current}" aria-label="${n} ${n === 1 ? 'ster' : 'sterren'}">${n <= current ? '★' : '☆'}</button>`).join('');
  }

  // ---------------------------------------------------------------- uitgebreide weergave
  function ingredientLines(detail) {
    return (detail.ingredients || []).map((ing) => ({ ing, amount: D.formatIngredientAmount(ing, modal.glasses) }));
  }

  function renderAmounts() {
    const detail = modal.detail;
    if (!detail) return;
    const lines = ingredientLines(detail);
    el.ingredients.innerHTML = lines.length
      ? lines.map(({ ing, amount }) => `<li><span class="ct-ing-amount">${escapeHtml(amount)}</span><span class="ct-ing-name">${escapeHtml(ing.name)}</span></li>`).join('')
      : '<li class="rpt-empty">Geen ingrediënten gevonden — zie de stappen of de bronpagina.</li>';
    renderSteps();
    el.glasses.value = String(modal.glasses);
  }

  function renderSteps() {
    const detail = modal.detail;
    const steps = detail.steps || [];
    el.steps.innerHTML = steps.length
      ? steps.map((s, i) => `<li data-step="${i}"${stepSlide(i) >= 0 ? ' class="has-photo" tabindex="0" role="button" aria-label="Toon foto bij stap ' + (i + 1) + '"' : ''}>${escapeHtml(D.scaleStepText(s, modal.glasses))}</li>`).join('')
      : '<li class="rpt-empty">Geen bereiding gevonden.</li>';
    highlightStep();
  }

  // Foto bij stap i = images[i]. Volgorde in de galerij: foto 1, 2, 3 en als laatste 4 = "Klaar".
  function stepSlide(i) { return modal.slides.findIndex((s) => s.imgIndex === i); }

  function buildSlides(detail, entry) {
    // Zelfde foto in een andere maat/indeling (-320, .avif) of dubbel opgeslagen telt maar één keer
    const canon = (u) => u.toLowerCase().replace(/-\d{3,4}(?=\.[a-z0-9]+$)/, '').replace(/\.(?:avif|webp|jpeg)$/, '.jpg');
    const seen = new Set();
    let imgs = (detail.images || []).map(safeHttps).filter(Boolean).filter((u) => { const k = canon(u); if (seen.has(k)) return false; seen.add(k); return true; });
    const finishedRaw = safeHttps(detail.finished);
    const finished = (finishedRaw && imgs.find((u) => canon(u) === canon(finishedRaw))) || imgs[imgs.length - 1] || safeHttps(D.imageUrlFor(entry));
    if (!imgs.length) imgs = [finished];
    const finishedIdx = imgs.indexOf(finished) >= 0 ? imgs.indexOf(finished) : imgs.length - 1;
    modal.startSlide = finishedIdx; // opent op de afgewerkte drink
    return imgs.map((url, i) => ({ url, label: i === finishedIdx ? 'Klaar' : `Stap ${i + 1}`, imgIndex: i }));
  }

  function renderGallery() {
    const slides = modal.slides;
    el.track.innerHTML = slides.map((s, i) => `<figure class="ct-slide" data-i="${i}"><img src="${escapeHtml(s.url)}" alt="${escapeHtml(`${modal.detail.name} — ${s.label.toLowerCase()}`)}" decoding="async" referrerpolicy="no-referrer" ${i === modal.startSlide ? 'fetchpriority="high"' : ''}></figure>`).join('');
    // Alle foto's meteen laden (niet pas bij het scrollen)
    slides.forEach((s) => { const pre = new Image(); pre.referrerPolicy = 'no-referrer'; pre.src = s.url; });
    el.dots.innerHTML = slides.map((s, i) => `<button type="button" class="ct-dot" data-i="${i}" aria-label="${escapeHtml(s.label)}"></button>`).join('');
    el.gallery.classList.toggle('is-single', slides.length < 2);
    updateGalleryState();
  }

  // Pas aanroepen als de popup zichtbaar is (anders heeft de strook nog geen breedte).
  function showStartSlide() {
    el.track.style.scrollBehavior = 'auto';
    el.track.scrollLeft = modal.startSlide * el.track.clientWidth;
    el.track.style.scrollBehavior = '';
    updateGalleryState();
  }

  function currentSlide() {
    const w = el.track.clientWidth || 1;
    return Math.max(0, Math.min(modal.slides.length - 1, Math.round(el.track.scrollLeft / w)));
  }

  function updateGalleryState() {
    const i = currentSlide();
    const slide = modal.slides[i];
    el.galleryLabel.textContent = slide ? `${slide.label} · ${i + 1}/${modal.slides.length}` : '';
    el.dots.querySelectorAll('.ct-dot').forEach((d, n) => d.classList.toggle('is-on', n === i));
    el.prev.disabled = i === 0;
    el.next.disabled = i >= modal.slides.length - 1;
    highlightStep();
  }

  function highlightStep() {
    const slide = modal.slides[currentSlide()];
    el.steps.querySelectorAll('li').forEach((li) => li.classList.toggle('is-active', Boolean(slide) && Number(li.dataset.step) === slide.imgIndex));
  }

  function goToSlide(i) {
    const w = el.track.clientWidth;
    el.track.scrollTo({ left: i * w, behavior: 'smooth' });
  }

  function factsHtml(d) {
    const rows = [['Methode', d.method], ['Glas', d.glass], ['IJs', d.ice], ['Garnering', d.garnish]].filter(([, v]) => v);
    return rows.map(([k, v]) => `<div class="ct-fact"><dt>${k}</dt><dd>${escapeHtml(cap(v))}</dd></div>`).join('');
  }

  function renderRelated(detail) {
    const items = (detail.related || []).map((id) => byId.get(id)).filter(Boolean).slice(0, 4);
    el.relatedSection.classList.toggle('hidden', items.length === 0);
    el.related.innerHTML = items.map((e) => `
      <button type="button" class="ct-related-card" data-open="${escapeHtml(e.id)}">
        <span class="ct-related-img"><img src="${escapeHtml(safeHttps(D.imageUrlFor(e)))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>
        <span class="ct-related-name">${escapeHtml(e.name)}</span>
        <span class="ct-related-meta">${escapeHtml([e.mainIngredient, timeText(e)].filter(Boolean).join(' · '))}</span>
      </button>`).join('');
  }

  function renderModal(entry, detail) {
    modal.detail = detail;
    modal.glasses = defaultGlasses;
    modal.slides = buildSlides(detail, entry);
    el.title.textContent = detail.name || entry.name;
    el.meta.innerHTML = [entry.b ? baseLabel(entry.b) : '', abvText(entry), `⏱ ${timeText(entry)}`, entry.ic ? `${entry.ic} ingrediënten` : '']
      .filter(Boolean).map((t) => `<span class="rpt-meta-pill">${escapeHtml(t)}</span>`).join('');
    el.description.textContent = detail.description || '';
    el.description.classList.toggle('hidden', !detail.description);
    el.story.textContent = detail.story || '';
    el.story.classList.toggle('hidden', !detail.story);
    el.facts.innerHTML = factsHtml(detail);
    el.facts.classList.toggle('hidden', !el.facts.innerHTML);
    renderGallery();
    renderAmounts();
    renderStars();
    syncHearts(entry.id);
    el.tips.innerHTML = (detail.tips || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('');
    el.tipsSection.classList.toggle('hidden', !(detail.tips || []).length);
    el.variations.innerHTML = (detail.variations || []).map((v) => {
      const inner = `${v.name ? `<strong>${escapeHtml(v.name)}</strong>` : ''}${v.name && v.text ? ' — ' : ''}${escapeHtml(v.text || '')}`;
      // bestaat de variatie als cocktail, dan is de hele regel een link ernaartoe
      const wanted = D.normalizeText(v.name).trim();
      const target = wanted && entries.find((e) => e.id !== entry.id && e.nameNorm.trim() === wanted);
      return target ? `<li class="has-link"><a href="#open=${encodeURIComponent(target.id)}" data-open="${escapeHtml(target.id)}">${inner}</a></li>` : `<li>${inner}</li>`;
    }).join('');
    el.variationsSection.classList.toggle('hidden', !(detail.variations || []).length);
    el.sourceLink.href = `${sourceOrigin}/cocktail/${encodeURIComponent(entry.id)}`;
    renderRelated(detail);
    el.loading.classList.add('hidden');
    el.error.classList.add('hidden');
    el.overlay.querySelector('.ct-modal-card').classList.remove('is-pending');
    el.content.classList.remove('hidden');
    el.modalSurprise.classList.toggle('hidden', !modal.viaSurprise);
    showStartSlide();
  }

  async function openCocktail(id, { push = true, surprise = false } = {}) {
    const entry = byId.get(id);
    if (!entry) return;
    const token = ++modal.token;
    const wasOpen = Boolean(modal.id);
    if (!wasOpen) modal.lastFocus = document.activeElement;
    modal.id = id;
    modal.viaSurprise = surprise; // de Verras-me-knop in de popup verschijnt alleen als je zo binnenkwam
    modal.detail = null;
    el.overlay.classList.remove('hidden');
    document.body.classList.add('rpt-modal-open');
    el.content.classList.add('hidden');
    el.error.classList.add('hidden');
    el.loading.classList.remove('hidden');
    el.overlay.querySelector('.ct-modal-card').classList.add('is-pending');
    el.overlay.scrollTop = 0;
    if (push) { if (wasOpen) writeHash(false); else writeHash(true); }
    if (!wasOpen) el.modalClose.focus({ preventScroll: true });
    document.title = `${entry.name} · Cocktails`;
    try {
      let detail = detailCache.get(id);
      if (!detail) {
        detail = await api(`/cocktail?id=${encodeURIComponent(id)}`);
        detailCache.set(id, detail);
      }
      if (token !== modal.token) return; // intussen een andere cocktail geopend
      renderModal(entry, { ...detail, steps: D.cleanSteps(detail) });
    } catch (error) {
      if (token !== modal.token) return;
      el.loading.classList.add('hidden');
      el.error.innerHTML = `${error.status === 404 ? 'Het recept van deze cocktail is (nog) niet opgehaald.' : `Laden mislukt: ${escapeHtml(error.message)}`} <a href="${escapeHtml(sourceOrigin)}/cocktail/${encodeURIComponent(id)}" target="_blank" rel="noopener noreferrer">Bekijk op 24cocktails.com</a>`;
      el.error.classList.remove('hidden');
      el.error.insertAdjacentHTML('beforebegin', '');
    }
  }

  function closeModalUi() {
    el.overlay.classList.add('hidden');
    document.body.classList.remove('rpt-modal-open');
    modal.id = null;
    modal.viaSurprise = false;
    modal.token += 1;
    document.title = 'Cocktails';
    const back = modal.lastFocus;
    modal.lastFocus = null;
    if (back && document.contains(back)) back.focus({ preventScroll: true });
  }

  function closeModal() {
    if (!modal.id) return;
    if (history.state && history.state.ctOpen) history.back(); // popstate sluit hem
    else { closeModalUi(); writeHash(false); }
  }

  // ---------------------------------------------------------------- acties
  function resetAll() {
    filters = D.defaultFilters();
    el.search.value = '';
    refresh();
  }

  function presetName() {
    const first = activeChips().slice(0, 3).map((c) => c.label.replace(/^[^:]+: /, '')).join(' + ');
    return first || 'Mijn filter';
  }

  function savePreset() {
    const name = (window.prompt('Naam voor deze filtercombinatie:', presetName()) || '').trim().slice(0, 40);
    if (!name) return;
    presets = presets.filter((p) => p.name.toLowerCase() !== name.toLowerCase());
    presets.unshift({ name, filters: D.filtersToJson(filters) });
    presets = presets.slice(0, 12);
    savePresets();
    updatePresets();
    setStatus(`Filters bewaard als “${name}”.`);
  }

  function surprise() {
    const pool = (results.length ? results : entries).filter((e) => e.id !== modal.id);
    if (!pool.length) return;
    openCocktail(pool[Math.floor(Math.random() * pool.length)].id, { surprise: true });
  }

  function setMoreOpen(open) {
    el.more.classList.toggle('hidden', !open);
    el.moreToggle.setAttribute('aria-expanded', String(open));
    el.moreToggle.classList.toggle('is-open', open);
    if (open) updateGroups();
  }

  function setGlasses(n) {
    modal.glasses = clampGlasses(n);
    renderAmounts();
  }

  // ---------------------------------------------------------------- events
  const onTabClick = (ev) => {
    const favTab = ev.target.closest('[data-fav-tab]');
    if (favTab) { filters.fav = true; filters.base = 'all'; refresh(); return; }
    const b = ev.target.closest('[data-base]');
    if (!b || b.disabled) return;
    filters.fav = false;
    filters.base = b.dataset.base;
    refresh();
  };
  el.tabs.addEventListener('click', onTabClick);
  el.tabsMain.addEventListener('click', onTabClick);
  el.search.addEventListener('input', () => { filters.q = el.search.value.slice(0, 80); updateActive(); refreshSearch(); });
  el.unrated.addEventListener('click', () => { filters.rating = filters.rating === 'none' ? 'all' : 'none'; refresh(); });
  el.minRating.addEventListener('input', () => {
    const n = parseInt(el.minRating.value, 10);
    if (Number.isFinite(n) && n >= 1) filters.rating = String(Math.min(5, n));
    else if (/^[1-5]$/.test(filters.rating)) filters.rating = 'all'; // veld leeggemaakt
    updateActive(); refreshSearch();
  });
  el.minRating.addEventListener('change', () => { el.minRating.value = /^[1-5]$/.test(filters.rating) ? filters.rating : ''; refresh(); });
  el.maxTime.addEventListener('input', () => {
    const n = parseInt(el.maxTime.value, 10);
    filters.maxTime = Number.isFinite(n) && n >= 1 ? Math.min(99, n) : 0;
    updateActive(); refreshSearch();
  });
  el.maxTime.addEventListener('change', () => { el.maxTime.value = filters.maxTime ? String(filters.maxTime) : ''; refresh(); });
  preventNumberInputScroll(el.minRating);
  preventNumberInputScroll(el.maxTime);
  el.sort.addEventListener('change', () => { filters.sort = el.sort.value; refresh(); });
  el.moreToggle.addEventListener('click', () => setMoreOpen(el.more.classList.contains('hidden')));
  el.surprise.addEventListener('click', surprise);
  el.modalSurprise.addEventListener('click', surprise);
  el.reset.addEventListener('click', resetAll);
  el.resetInPanel.addEventListener('click', resetAll);
  el.savePreset.addEventListener('click', savePreset);

  el.groups.addEventListener('click', (ev) => {
    const clear = ev.target.closest('.ct-group-clear');
    if (clear) {
      ev.preventDefault();
      ev.stopPropagation();
      filters.groups[clear.closest('.ct-group').dataset.group].clear();
      refresh();
      return;
    }
    const opt = ev.target.closest('.ct-opt');
    if (!opt || opt.disabled) return;
    const set = filters.groups[opt.dataset.group];
    if (set.has(opt.dataset.value)) set.delete(opt.dataset.value); else set.add(opt.dataset.value);
    refresh();
  });

  el.active.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-i]');
    if (!b) return;
    const action = chipActions[Number(b.dataset.i)];
    if (action) { action(); refresh(); }
  });

  el.presets.addEventListener('click', (ev) => {
    const apply = ev.target.closest('[data-apply]');
    const del = ev.target.closest('[data-del]');
    if (apply) {
      const p = presets[Number(apply.dataset.apply)];
      if (p) { filters = D.filtersFromJson(p.filters); refresh(); }
    } else if (del) {
      presets.splice(Number(del.dataset.del), 1);
      savePresets();
      updatePresets();
    }
  });

  el.results.addEventListener('click', (ev) => {
    const fav = ev.target.closest('[data-fav]');
    if (fav) { ev.stopPropagation(); toggleFavorite(fav.dataset.fav); return; }
    if (ev.target.closest('[data-action="reset"]')) { resetAll(); return; }
    const card = ev.target.closest('.ct-card');
    if (card) openCocktail(card.dataset.id);
  });
  // Een plaatje dat niet laadt (geblokkeerd, verwijderd): vervang door een glas-icoon.
  document.addEventListener('error', (ev) => {
    const img = ev.target;
    if (!(img instanceof HTMLImageElement) || !root.contains(img) && !el.overlay.contains(img)) return;
    const holder = img.closest('.ct-card-image, .ct-related-img, .ct-slide');
    if (holder && !holder.querySelector('.rpt-card-fallback')) {
      img.remove();
      holder.insertAdjacentHTML('beforeend', '<span class="rpt-card-fallback" aria-hidden="true">🍸</span>');
    }
  }, true);

  el.loadMore.addEventListener('click', appendCards);

  // modal
  el.modalClose.addEventListener('click', closeModal);
  el.overlay.addEventListener('click', (ev) => { if (ev.target === el.overlay) closeModal(); });
  document.addEventListener('keydown', (ev) => {
    if (!modal.id) return;
    if (ev.key === 'Escape') { ev.preventDefault(); closeModal(); }
    else if (ev.key === 'Tab') {
      const focusable = Array.from(el.overlay.querySelectorAll('button:not([disabled]), a[href], input, [tabindex="0"]')).filter((n) => n.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  });
  // pijltjestoetsen wisselen de foto zodra de popup open is (behalve tijdens het typen)
  document.addEventListener('keydown', (ev) => {
    if (!modal.id || ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    const t = ev.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (!modal.slides || modal.slides.length < 2 || el.content.classList.contains('hidden')) return;
    ev.preventDefault();
    goToSlide(currentSlide() + (ev.key === 'ArrowRight' ? 1 : -1));
  });
  el.results.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-suggest]');
    if (!b) return;
    filters.q = b.dataset.suggest;
    if (el.search) el.search.value = filters.q;
    refresh();
  });
  el.modalFav.addEventListener('click', () => { if (modal.id) toggleFavorite(modal.id); });
  el.stars.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-star]');
    if (b && modal.id) setRating(modal.id, Number(b.dataset.star));
  });
  el.variations.addEventListener('click', (ev) => {
    const a = ev.target.closest('a[data-open]');
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    openCocktail(a.dataset.open, { push: true });
  });
  el.related.addEventListener('click', (ev) => { const b = ev.target.closest('[data-open]'); if (b) openCocktail(b.dataset.open, { push: true }); });
  el.minus.addEventListener('click', () => setGlasses(modal.glasses - 1));
  el.plus.addEventListener('click', () => setGlasses(modal.glasses + 1));
  el.glasses.addEventListener('change', () => setGlasses(parseInt(el.glasses.value, 10)));
  preventNumberInputScroll(el.glasses);
  preventNumberInputScroll(el.glassesDefault);
  el.glassesDefault.addEventListener('change', () => {
    defaultGlasses = clampGlasses(parseInt(el.glassesDefault.value, 10));
    el.glassesDefault.value = String(defaultGlasses);
    store.set(STORE.glasses, String(defaultGlasses));
  });

  // galerij
  let scrollFrame = 0;
  el.track.addEventListener('scroll', () => { cancelAnimationFrame(scrollFrame); scrollFrame = requestAnimationFrame(updateGalleryState); }, { passive: true });
  el.prev.addEventListener('click', () => goToSlide(currentSlide() - 1));
  el.next.addEventListener('click', () => goToSlide(currentSlide() + 1));
  el.dots.addEventListener('click', (ev) => { const d = ev.target.closest('[data-i]'); if (d) goToSlide(Number(d.dataset.i)); });
  el.track.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowLeft') { ev.preventDefault(); goToSlide(currentSlide() - 1); }
    if (ev.key === 'ArrowRight') { ev.preventDefault(); goToSlide(currentSlide() + 1); }
  });
  // bovenkant van de popup-kaart in beeld, met een paar pixels lucht erboven
  function scrollToCardTop() {
    const card = el.overlay.querySelector('.ct-modal-card');
    const top = el.overlay.scrollTop + card.getBoundingClientRect().top - el.overlay.getBoundingClientRect().top - 12;
    el.overlay.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    card.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const stepGo = (li) => { if (!li) return; const i = stepSlide(Number(li.dataset.step)); if (i >= 0) { goToSlide(i); scrollToCardTop(); } };
  el.steps.addEventListener('click', (ev) => stepGo(ev.target.closest('li.has-photo')));
  el.steps.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { const li = ev.target.closest('li.has-photo'); if (li) { ev.preventDefault(); stepGo(li); } } });
  window.addEventListener('resize', debounce(() => { if (modal.id) el.track.scrollLeft = currentSlide() * el.track.clientWidth; }, 150));

  // terugknop / gedeelde link
  window.addEventListener('popstate', () => {
    const { filters: fromHash, openId } = D.hashToFilters(location.hash);
    if (D.filtersToHash(fromHash) !== D.filtersToHash(filters)) { filters = fromHash; refresh({ hash: false }); }
    if (openId && byId.has(openId)) { if (openId !== modal.id) openCocktail(openId, { push: false }); }
    else if (modal.id) closeModalUi();
  });

  // 🛒 boodschappenlijstje
  setupRecipeToList({
    button: el.addToList,
    getRecipe: () => {
      if (!modal.detail) return null;
      return {
        title: modal.detail.name || 'Cocktail',
        servings: modal.glasses,
        lines: (modal.detail.ingredients || []).map((ing) => `${D.formatIngredientAmount(ing, modal.glasses)} ${ing.name}`.trim()),
      };
    },
  });

  // ---------------------------------------------------------------- start
  async function start() {
    el.glassesDefault.value = String(defaultGlasses);
    try {
      const meta = await api('/meta');
      if (!meta.count) {
        el.toolbar.classList.add('hidden');
        el.emptyNotice.classList.remove('hidden');
        setStatus('');
        return;
      }
      const [index, state] = await Promise.all([
        api(`/index?v=${meta.savedAt}`),
        api('/state').catch(() => ({ favorites: [], ratings: {} })),
      ]);
      entries = D.prepareEntries(index.items || []);
      entries.forEach((e) => byId.set(e.id, e));
      favorites = (state.favorites || []).filter((f) => f && byId.has(f.id));
      favorites.forEach((f) => favSet.add(f.id));
      Object.entries(state.ratings || {}).forEach(([id, v]) => { if (byId.has(id)) ratings.set(id, Number(v)); });
    } catch (error) {
      setStatus(`Cocktails laden mislukt: ${error.message}`, true);
      return;
    }

    buildGroupDefs();
    buildGroupsPanel();
    updatePresets();
    const parsed = D.hashToFilters(location.hash);
    filters = parsed.filters;
    setMoreOpen(false);   // bij binnenkomst altijd dicht; de teller op de knop toont actieve filters
    refresh({ hash: false });
    if (parsed.openId && byId.has(parsed.openId)) openCocktail(parsed.openId, { push: false });
  }

  start();
}
