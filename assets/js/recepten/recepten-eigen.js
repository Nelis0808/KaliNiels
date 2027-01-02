// =================================================================
// RECEPTEN-EIGEN (recepten-eigen.html)
// -----------------------------------------------------------------
// Je eigen recepten: je voegt ze zelf toe op de pagina en kunt ze
// bekijken, schalen naar een ander aantal personen, favoriet maken en op
// een boodschappenlijstje zetten. Zelfde opzet en opmaak als de AH- en
// Website-receptenpagina's (ah-recepten.js / recepten.js, recepten.css).
//
// DATAMODEL (alles in één document, zoals Producten/Dealtjes):
//   { recipes: [ {
//       id, title, description,
//       categories: ['Pasta', 'Zondagmiddag'],  <- vrije tekst; snelkeuze uit config
//       course,                                 <- soort gerecht: hoofdgerecht | voorgerecht | ... | anders
//       courses: ['hoofdgerecht', 'lunch'],     <- alle soorten; course = de eerste (oude recepten hebben alleen course)
//       minutes, kcal,                          <- bereidingsduur (min), kcal PER PERSOON (of null)
//       rating,                                 <- 0 (geen) t/m 5
//       favorite,                               <- true/false
//       servings,                               <- voor hoeveel personen de hoeveelheden gelden
//       ingredients: [ { quantity, unit, name } ],  <- quantity = getal of null (= schaalt niet)
//       steps: [ 'Stap 1…', ... ],
//       sourceUrl,                              <- optioneel
//       image,                                  <- kleine data-URL; ALLEEN op de kaart getoond
//       addedAt, updatedAt
//   } ] }
//
// SCHALEN: de popup heeft een stepper "aantal personen". Elke hoeveelheid
// wordt vermenigvuldigd met (gewenst aantal / aantal van het recept).
// Ingrediënten zonder hoeveelheid ("snufje zout") blijven zoals ze zijn. De
// "standaard aantal personen" bovenaan de pagina is (net als bij AH/Website)
// de beginwaarde van die stepper; leeg = het aantal van het recept zelf.
//
// FOTO: op de KAART in het overzicht, niet in de popup met alle info.
// Een gekozen foto wordt eerst klein gemaakt (resizeImage) en als data-URL in
// het recept bewaard.
//
// OPSLAG: Worker + KV (cloudflare/eigen-recepten/) als config.js een echte
// workerUrl heeft, anders localStorage (alleen dit apparaat), precies zoals
// producten.js. Eén "lees alles, schrijf alles terug"-document; de pagina
// ververst zichzelf elke paar seconden zolang je actief bent.
// =================================================================

import { siteConfig } from '../config.js';
import { qs, escapeHtml, debounce, preventNumberInputScroll } from '../modules/utils.js';
import { isUserActive, onPollResume } from '../modules/poll-guard.js';
import { setupPhotoField } from '../modules/photo-field.js';
import { newId, safeUrl, safeImage, resizeImage } from '../modules/catalog-utils.js';
import { setupRecipeToList } from './recipe-to-list.js';
import { heartHtml, setHeart } from './recipe-heart.js';
import { NO_RESULTS_TEXT, SERVINGS_STORAGE_KEY, normalizeText, queryWords, suggestQuery, createSuggestion } from './recipe-search.js';

const POLL_INTERVAL_MS = 15000;
const LOCAL_KEY = 'eigen-recepten-data-v1';
const MAX_ORIGINAL_UPLOAD_BYTES = 15 * 1024 * 1024;
const RESIZE_MAX_DIMENSION = 640;
const MIN_SERVINGS = 1;
const MAX_SERVINGS = 20;
const DEFAULT_SERVINGS = 4; // standaard aantal personen
const MAX_RECIPES = 500;

// Soorten gerecht ("hoofdgerecht of elders"). Eerste = standaard in het formulier.
const COURSES = [
  { id: 'hoofdgerecht', label: 'Hoofdgerecht', emoji: '🍽️' },
  { id: 'voorgerecht', label: 'Voorgerecht', emoji: '🥣' },
  { id: 'bijgerecht', label: 'Bijgerecht', emoji: '🥔' },
  { id: 'nagerecht', label: 'Nagerecht', emoji: '🍰' },
  { id: 'ontbijt', label: 'Ontbijt', emoji: '🥞' },
  { id: 'lunch', label: 'Lunch', emoji: '🥪' },
  { id: 'snack', label: 'Snack', emoji: '🍿' },
  { id: 'anders', label: 'Anders', emoji: '✨' },
];
const COURSE_BY_ID = new Map(COURSES.map((course) => [course.id, course]));
const MULTI_COURSE = 'multi'; // de optie "Meerdere selecteren…" onder "Anders"

const UNITS = ['g', 'kg', 'ml', 'dl', 'cl', 'l', 'el', 'tl', 'kopje', 'stuk', 'stuks', 'teen', 'blik', 'pak', 'zakje', 'bosje', 'plak', 'handje', 'snufje', 'scheut'];

// ---- Hoeveelheden: invoer lezen en netjes tonen ---------------------

const UNICODE_FRACTIONS = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
const FRACTION_GLYPHS = [
  [0.25, '¼'],
  [1 / 3, '⅓'],
  [0.5, '½'],
  [2 / 3, '⅔'],
  [0.75, '¾'],
];

/**
 * "200" "1,5" "1/2" "1 1/2" "½" "1½" -> getal. Leeg -> { value: null }.
 * Iets wat we niet begrijpen -> { error: true }.
 */
export function parseQuantity(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return { value: null };
  const tokens = raw
    .replace(/[¼½¾⅓⅔⅛]/g, (glyph) => ` ${glyph} `)
    .replace(',', '.')
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0 || tokens.length > 2) return { error: true };

  let total = 0;
  for (const token of tokens) {
    if (token in UNICODE_FRACTIONS) total += UNICODE_FRACTIONS[token];
    else if (/^\d+\/\d+$/.test(token)) {
      const [top, bottom] = token.split('/').map(Number);
      if (!bottom) return { error: true };
      total += top / bottom;
    } else if (/^\d+(\.\d+)?$/.test(token)) total += Number(token);
    else return { error: true };
  }
  return Number.isFinite(total) && total > 0 && total < 100000 ? { value: total } : { error: true };
}

// 1.5 -> "1½", 0.333 -> "⅓", 2.25 -> "2¼", 2.7 -> "2,7"
export function formatQuantity(n) {
  if (n == null || !Number.isFinite(n)) return '';
  const rounded = Math.round(n * 100) / 100;
  const whole = Math.floor(rounded + 1e-9);
  const frac = rounded - whole;

  if (Math.abs(frac) < 0.06) return String(whole);
  if (Math.abs(frac - 1) < 0.06) return String(whole + 1);
  for (const [value, glyph] of FRACTION_GLYPHS) {
    if (Math.abs(frac - value) < 0.06) return whole > 0 ? `${whole}${glyph}` : glyph;
  }
  return rounded.toFixed(2).replace(/0$/, '').replace(/\.$/, '').replace('.', ',');
}

function clampServings(value, fallback = 4) {
  const n = Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, n));
}

const numberOrNull = (value, max) => {
  const n = parseFloat(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), max) : null;
};

// ---- Een recept schoonmaken (uit opslag/Worker of formulier) -----------

function normalizeRecipe(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const rating = Math.round(Number(r.rating));
  const categories = [];
  (Array.isArray(r.categories) ? r.categories : []).forEach((c) => {
    const label = String(c ?? '').trim().slice(0, 30);
    if (label && !categories.some((x) => x.toLowerCase() === label.toLowerCase())) categories.push(label);
  });
  const chosen = Array.isArray(r.courses) && r.courses.length ? r.courses : [r.course];
  let courses = COURSES.map((c) => c.id).filter((id) => chosen.includes(id));
  if (!courses.length) courses = ['hoofdgerecht'];
  return {
    id: r.id ? String(r.id) : newId(),
    title: String(r.title || '').trim().slice(0, 120) || 'Recept',
    description: String(r.description || '').slice(0, 1500),
    categories,
    course: courses[0],
    courses,
    minutes: numberOrNull(r.minutes, 2880),
    kcal: numberOrNull(r.kcal, 5000),
    rating: Number.isFinite(rating) ? Math.min(5, Math.max(0, rating)) : 0,
    favorite: Boolean(r.favorite),
    servings: clampServings(Number(r.servings)),
    ingredients: (Array.isArray(r.ingredients) ? r.ingredients : [])
      .map((i) => {
        const q = Number(i?.quantity);
        return {
          quantity: Number.isFinite(q) && q > 0 ? q : null,
          unit: String(i?.unit || '').trim().slice(0, 20),
          name: String(i?.name || '').trim().slice(0, 120),
        };
      })
      .filter((i) => i.name || i.unit || i.quantity !== null)
      .slice(0, 100),
    steps: (Array.isArray(r.steps) ? r.steps : []).map((s) => String(s || '').trim().slice(0, 2000)).filter(Boolean).slice(0, 100),
    sourceUrl: safeUrl(r.sourceUrl),
    image: safeImage(r.image),
    addedAt: Number(r.addedAt) || 0,
    updatedAt: Number(r.updatedAt) || 0,
  };
}

function normalizeDocument(raw) {
  const list = Array.isArray(raw?.recipes) ? raw.recipes : [];
  return { recipes: list.slice(0, MAX_RECIPES).map(normalizeRecipe) };
}

// "200 g penne" / "1½ el olie" / "zout"
function ingredientLine(ingredient, ratio) {
  const quantity = ingredient.quantity === null ? '' : formatQuantity(ingredient.quantity * ratio);
  return [quantity, ingredient.unit, ingredient.name].filter(Boolean).join(' ');
}

export function initEigenRecepten() {
  const root = document.getElementById('eigenReceptenApp');
  if (!root) return; // niet op deze pagina

  const workerUrl = siteConfig.ownRecipes?.workerUrl || '';
  const remote = Boolean(workerUrl) && !workerUrl.includes('YOUR-SUBDOMAIN');

  // Snelkeuze-categorieën in het formulier: eigen lijst uit config, anders die van de Website-pagina.
  const presetCategories = (siteConfig.ownRecipes?.categories || siteConfig.recipes?.categories || [])
    .map((c) => ({ label: String(c.label || '').trim(), emoji: c.emoji || '' }))
    .filter((c) => c.label);
  // Zelfde tabbladen + subcategorieën als op AH en Elders.
  const sharedCategories = siteConfig.ownRecipes?.categories || siteConfig.recipes?.categories || [];
  const emojiForCategory = (label) => presetCategories.find((c) => c.label.toLowerCase() === String(label).toLowerCase())?.emoji || '';

  // ---- Elementen ------------------------------------------------------
  const noticeEl = qs('#rpeLocalNotice', root);
  const addBtn = qs('#rpeAddBtn', root);
  const tabsEl = qs('#rpeTabs', root);
  const searchEl = qs('#rpeSearch', root);
  const sortEl = qs('#rpeSort', root);
  const courseFilterEl = qs('#rpeCourseFilter', root);
  const fastChip = qs('#rpeFilterFast', root);
  const lightChip = qs('#rpeFilterLight', root);
  const maxMinutesEl = qs('#rpeMaxMinutes', root);
  const maxKcalEl = qs('#rpeMaxKcal', root);
  const servingsDefaultEl = qs('#rpeServingsDefault', root);
  const statusEl = qs('#rpeStatus', root);
  const resultsEl = qs('#rpeResults', root);
  const loadMoreBtn = qs('#rpeLoadMore', root);
  const PAGE_SIZE = 24;
  let visibleCount = PAGE_SIZE;
  let viewKey = ''; // andere selectie/zoekterm/sortering -> weer vanaf het begin
  const resultPanel = resultsEl.parentElement;
  const searchBtn = qs('#rpeSearchBtn', root);
  const subcatsEl = qs('#rpeSubcats', root);
  const suggestion = createSuggestion(statusEl, (text) => {
    searchEl.value = text;
    view.query = text;
    render();
  });

  const detail = {
    overlay: document.getElementById('rpeDetailOverlay'),
    close: document.getElementById('rpeDetailClose'),
    title: document.getElementById('rpeDetailTitle'),
    description: document.getElementById('rpeDetailDescription'),
    meta: document.getElementById('rpeDetailMeta'),
    favorite: document.getElementById('rpeDetailFavorite'),
    servings: document.getElementById('rpeDetailServings'),
    minus: document.getElementById('rpeDetailMinus'),
    plus: document.getElementById('rpeDetailPlus'),
    hint: document.getElementById('rpeDetailServingsHint'),
    ingredients: document.getElementById('rpeDetailIngredients'),
    steps: document.getElementById('rpeDetailSteps'),
    addToList: document.getElementById('rpeDetailAddToList'),
    source: document.getElementById('rpeDetailSource'),
    edit: document.getElementById('rpeDetailEdit'),
    remove: document.getElementById('rpeDetailDelete'),
  };

  const formEl = {
    overlay: document.getElementById('rpeFormOverlay'),
    close: document.getElementById('rpeFormClose'),
    title: document.getElementById('rpeFormTitle'),
    form: document.getElementById('rpeForm'),
    name: document.getElementById('rpeFName'),
    description: document.getElementById('rpeFDescription'),
    categories: document.getElementById('rpeFCategories'),
    categoryNew: document.getElementById('rpeFCategoryNew'),
    categoryAdd: document.getElementById('rpeFCategoryAdd'),
    course: document.getElementById('rpeFCourse'),
    courseMultiField: document.getElementById('rpeFCourseMultiField'),
    courseMulti: document.getElementById('rpeFCourseMulti'),
    minutes: document.getElementById('rpeFMinutes'),
    kcal: document.getElementById('rpeFKcal'),
    servings: document.getElementById('rpeFServings'),
    rating: document.getElementById('rpeFRating'),
    ingredients: document.getElementById('rpeFIngredients'),
    units: document.getElementById('rpeUnits'),
    steps: document.getElementById('rpeFSteps'),
    stepAdd: document.getElementById('rpeFStepAdd'),
    source: document.getElementById('rpeFSource'),
    photoClear: qs('.gf-photo-clear', document.getElementById('rpeForm')),
    error: document.getElementById('rpeFormError'),
    save: document.getElementById('rpeFSave'),
    cancel: document.getElementById('rpeFCancel'),
  };

  // ---- State ----------------------------------------------------------
  let data = { recipes: [] };
  let updatedAt = null;
  let saving = false;
  let savePending = false;
  let loadedOnce = false;

  const view = { tab: 'all', sub: 'all', query: '', sort: 'newest', course: 'all', maxMinutes: null, maxKcal: null }; // maxMinutes/maxKcal: door jou ingevuld, null = geen filter
  let defaultServings = loadDefaultServings(); // aantal personen waarmee elk recept opent (standaard 4)

  let detailId = null;
  let lastFocus = null;
  let deleteArmedTimer = null;

  // Formulier-state (de rijen met ingrediënten/stappen leven hier, niet in de DOM)
  let form = null; // { id, categories, rating, favorite, ingredients, steps, imageKeep, snapshot, returnToDetail }
  let photoCtl = null;

  if (!remote) noticeEl.classList.remove('hidden');

  function loadDefaultServings() {
    try {
      const stored = parseInt(localStorage.getItem(SERVINGS_STORAGE_KEY), 10);
      return Number.isFinite(stored) ? clampServings(stored) : DEFAULT_SERVINGS;
    } catch {
      return DEFAULT_SERVINGS;
    }
  }
  function saveDefaultServings(value) {
    try {
      localStorage.setItem(SERVINGS_STORAGE_KEY, String(value));
    } catch { /* geen opslag: dan geldt de keuze alleen tot je de pagina verlaat */ }
  }

  const findRecipe = (id) => data.recipes.find((r) => r.id === id);
  const courseLabel = (id) => COURSE_BY_ID.get(id)?.label || 'Hoofdgerecht';
  const courseEmoji = (id) => COURSE_BY_ID.get(id)?.emoji || '🍽️';

  function setStatus(text, isError = false) {
    statusEl.textContent = text;
    statusEl.classList.toggle('rpe-status-error', isError);
  }

  // ---- Opslag ----------------------------------------------------------

  async function load({ silent = false } = {}) {
    if (!remote) {
      try { data = normalizeDocument(JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null')); } catch { data = { recipes: [] }; }
      loadedOnce = true;
      render();
      return;
    }
    if (!silent) setStatus('Laden…');
    try {
      const url = `${workerUrl}/eigen-recepten${silent && updatedAt ? `?since=${encodeURIComponent(updatedAt)}` : ''}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      if (!payload.unchanged) {
        data = normalizeDocument(payload.data);
        updatedAt = payload.updatedAt || null;
        loadedOnce = true;
        render();
      } else if (!loadedOnce) {
        loadedOnce = true;
        render();
      }
    } catch (error) {
      console.error('Kon eigen recepten niet laden:', error);
      if (!silent) setStatus('❌ Kon je recepten niet laden. Probeer het opnieuw.', true);
    }
  }

  // Slaat het hele document op. Geeft true terug als het gelukt is.
  async function persist() {
    if (!remote) {
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
        return true;
      } catch {
        setStatus('⚠️ Opslaan mislukt: de opslag van je browser zit vol (te veel of te grote foto’s?).', true);
        return false;
      }
    }
    if (saving) { savePending = true; return true; }
    saving = true;
    try {
      const response = await fetch(`${workerUrl}/eigen-recepten`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      updatedAt = payload.updatedAt || updatedAt;
      return true;
    } catch (error) {
      console.error('Kon wijziging niet opslaan:', error);
      setStatus('⚠️ Wijziging niet opgeslagen (te grote foto?), de laatste opgeslagen versie wordt hersteld…', true);
      updatedAt = null;
      await load({ silent: true });
      return false;
    } finally {
      saving = false;
      if (savePending) { savePending = false; persist(); }
    }
  }

  // ---- Filteren + sorteren + tonen ---------------------------------------

  // Eigen categorieën die niet in de vaste lijst staan krijgen hun eigen tabblad.
  function customCategories() {
    const known = new Set(sharedCategories.map((c) => c.label.toLowerCase()));
    const extra = new Map(); // label (lowercase) -> label
    data.recipes.forEach((recipe) => recipe.categories.forEach((label) => {
      const key = label.toLowerCase();
      if (!known.has(key)) extra.set(key, label);
    }));
    return [...extra.values()].sort((a, b) => a.localeCompare(b, 'nl'));
  }

  const activeCategory = () => sharedCategories.find((c) => `cat:${c.label.toLowerCase()}` === view.tab) || null;

  function renderTabs() {
    const custom = customCategories();
    const all = [
      ...sharedCategories.map((c) => ({ label: c.label, emoji: c.emoji })),
      ...custom.map((label) => ({ label, emoji: emojiForCategory(label) })),
    ];
    // Een eigen categorie die niet meer bestaat kan niet "actief" blijven.
    if (view.tab.startsWith('cat:') && !all.some((c) => `cat:${c.label.toLowerCase()}` === view.tab)) view.tab = 'all';

    const tab = (id, label) => `<button type="button" class="rpt-tab" role="tab" data-tab="${escapeHtml(id)}" aria-selected="${view.tab === id}">${label}</button>`;
    tabsEl.innerHTML = [
      tab('all', '📚 Alles'),
      tab('favorites', '❤️ Favorieten'),
      ...all.map((c) => tab(`cat:${c.label.toLowerCase()}`, `${c.emoji ? `${escapeHtml(c.emoji)} ` : ''}${escapeHtml(c.label)}`)),
      tab('search', '🔎 Zoeken'),
    ].join('');

    const subs = activeCategory()?.subcategories || [];
    subcatsEl.classList.toggle('hidden', !subs.length);
    const chip = (id, label) => `<button type="button" class="rpt-chip" data-subcategory="${escapeHtml(id)}" aria-selected="${view.sub === id}">${escapeHtml(label)}</button>`;
    subcatsEl.innerHTML = subs.length ? chip('all', 'Alles') + subs.map((s) => chip(s.id, s.label)).join('') : '';
  }

  function haystackOf(recipe) {
    return normalizeText([
      recipe.title, recipe.description, ...recipe.courses.map(courseLabel), ...recipe.categories,
      ...recipe.ingredients.map((i) => i.name),
    ].join(' '));
  }

  function matchesQuery(recipe, query = view.query) {
    const haystack = haystackOf(recipe);
    return queryWords(query).every((word) => haystack.includes(word));
  }

  // Alles behalve de zoekterm: tabblad, subcategorie, soort gerecht en maxima.
  function passesFilters(recipe) {
    if (view.tab === 'favorites' && !recipe.favorite) return false;
    if (view.tab.startsWith('cat:')) {
      if (!recipe.categories.some((c) => `cat:${c.toLowerCase()}` === view.tab)) return false;
      const sub = activeCategory()?.subcategories?.find((s) => s.id === view.sub);
      if (sub && !matchesQuery(recipe, sub.query)) return false;
    }
    if (view.course !== 'all' && !recipe.courses.includes(view.course)) return false;
    if (view.maxMinutes !== null && !(recipe.minutes !== null && recipe.minutes <= view.maxMinutes)) return false;
    if (view.maxKcal !== null && !(recipe.kcal !== null && recipe.kcal <= view.maxKcal)) return false;
    return true;
  }

  function visibleRecipes() {
    let list = data.recipes.filter((recipe) => passesFilters(recipe) && matchesQuery(recipe));

    const byNumber = (get, direction) => (x, y) => {
      const a = get(x);
      const b = get(y);
      if (a === null && b === null) return 0;
      if (a === null) return 1; // zonder gegevens altijd onderaan
      if (b === null) return -1;
      return direction * (a - b);
    };
    const sorters = {
      newest: (x, y) => (y.addedAt - x.addedAt),
      rating: (x, y) => (y.rating - x.rating) || (y.addedAt - x.addedAt),
      kcal: byNumber((r) => r.kcal, 1),
      time: byNumber((r) => r.minutes, 1),
      title: (x, y) => x.title.localeCompare(y.title, 'nl', { sensitivity: 'base' }),
    };
    list = list.slice().sort(sorters[view.sort] || sorters.newest);
    return list;
  }

  function fallbackEmoji(recipe) {
    const fromCategory = recipe.categories.map(emojiForCategory).find(Boolean);
    return fromCategory || courseEmoji(recipe.course);
  }

  function renderCard(recipe) {
    const fav = recipe.favorite;
    const tagBits = [...recipe.categories];
    if (recipe.courses.join() !== 'hoofdgerecht') tagBits.push(...recipe.courses.map(courseLabel));
    const metaBits = [];
    if (recipe.minutes !== null) metaBits.push(`⏱️ ${recipe.minutes} min`);
    if (recipe.kcal !== null) metaBits.push(`🔥 ${recipe.kcal} kcal`);
    if (recipe.rating) metaBits.push(`⭐ ${recipe.rating}/5`);
    const title = escapeHtml(recipe.title);

    return `
      <article class="rpt-card rpe-card fade-up visible" data-id="${escapeHtml(recipe.id)}" tabindex="0" role="group" aria-label="${title}">
        <button type="button" class="rpt-card-favorite" data-action="favorite" aria-pressed="${fav}" aria-label="${fav ? 'Verwijder uit favorieten' : 'Toevoegen aan favorieten'}">${heartHtml(fav)}</button>
        <div class="rpt-card-image" role="img" aria-label="${title}">
          ${recipe.image ? `<img src="${escapeHtml(recipe.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="rpt-card-fallback" aria-hidden="true">${escapeHtml(fallbackEmoji(recipe))}</span>`}
        </div>
        <div class="rpt-card-body">
          <h3 class="rpt-card-title">${title}</h3>
          ${tagBits.length ? `<p class="rpt-card-tag">${escapeHtml(tagBits.join(' · '))}</p>` : ''}
          ${metaBits.length ? `<p class="rpt-card-meta">${escapeHtml(metaBits.join(' · '))}</p>` : ''}
        </div>
      </article>`;
  }

  function render() {
    renderTabs();
    sortEl.value = view.sort;
    courseFilterEl.value = view.course;
    resultPanel.classList.remove('rpe-empty');
    suggestion.hide();
    loadMoreBtn.classList.add('hidden');
    const key = JSON.stringify(view);
    if (key !== viewKey) { viewKey = key; visibleCount = PAGE_SIZE; }

    if (view.tab === 'search' && !view.query) {
      resultsEl.innerHTML = '';
      setStatus('Typ een zoekterm en druk op zoeken.');
      return;
    }

    const total = data.recipes.length;
    if (total === 0) {
      resultsEl.innerHTML = '';
      if (loadedOnce) resultPanel.classList.add('rpe-empty');
      setStatus(loadedOnce ? 'Nog geen eigen recepten — klik op “➕ Nieuw recept” om je eerste toe te voegen.' : '');
      return;
    }

    const list = visibleRecipes();
    if (list.length === 0) {
      resultsEl.innerHTML = '';
      const noFavorites = view.tab === 'favorites' && !data.recipes.some((r) => r.favorite);
      setStatus(noFavorites ? 'Nog geen favorieten — klik op het hartje bij een recept.' : NO_RESULTS_TEXT);
      offerSuggestion();
      return;
    }

    const shown = list.slice(0, visibleCount);
    resultsEl.innerHTML = shown.map(renderCard).join('');
    loadMoreBtn.classList.toggle('hidden', shown.length >= list.length);
    let text = shown.length < list.length
      ? `${shown.length} van ${list.length} recepten geladen.`
      : `${list.length} recept${list.length === 1 ? '' : 'en'} geladen.`;
    if (view.sort === 'kcal' || view.sort === 'time') {
      const missing = list.filter((r) => (view.sort === 'kcal' ? r.kcal : r.minutes) === null).length;
      if (missing) text += ` ${missing} zonder ${view.sort === 'kcal' ? 'kcal-gegevens' : 'tijd'} staan onderaan.`;
    }
    setStatus(text);
  }

  async function offerSuggestion() {
    if (!view.query) return;
    const query = view.query;
    const pool = data.recipes.filter(passesFilters);
    const texts = pool.map((r) => [r.title, r.description, ...r.categories, ...r.ingredients.map((i) => i.name)].join(' '));
    const better = await suggestQuery(query, texts, (candidate) => pool.some((r) => matchesQuery(r, candidate)));
    if (better && query === view.query) suggestion.show(better);
  }

  // ---- Favoriet ------------------------------------------------------------

  async function toggleFavorite(id) {
    const recipe = findRecipe(id);
    if (!recipe) return;
    recipe.favorite = !recipe.favorite;
    recipe.updatedAt = Date.now();
    render();
    if (detailId === id) setHeartButton(detail.favorite, recipe.favorite);
    const ok = await persist();
    if (!ok && !remote) { // alleen lokaal: terugdraaien als opslaan mislukt
      recipe.favorite = !recipe.favorite;
      render();
      if (detailId === id) setHeartButton(detail.favorite, recipe.favorite);
    }
  }

  function setHeartButton(button, isFavorite) {
    setHeart(button, isFavorite);
    button.setAttribute('aria-label', isFavorite ? 'Verwijder uit favorieten' : 'Toevoegen aan favorieten');
  }

  // ---- Popups: openen/sluiten ------------------------------------------------

  function lockScroll() {
    const anyOpen = !detail.overlay.classList.contains('hidden') || !formEl.overlay.classList.contains('hidden');
    document.body.classList.toggle('rpt-modal-open', anyOpen);
  }

  function showOverlay(overlay, focusTarget) {
    // Onthoud waar je vandaan kwam (de kaart/knop), ook als je van detail naar formulier en terug gaat.
    if (!lastFocus && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) lastFocus = document.activeElement;
    overlay.classList.remove('hidden');
    overlay.scrollTop = 0;
    lockScroll();
    focusTarget?.focus({ preventScroll: true });
  }

  function hideOverlay(overlay) {
    overlay.classList.add('hidden');
    lockScroll();
  }

  function restoreFocus() {
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    lastFocus = null;
  }

  // ---- Detail ("meer info") --------------------------------------------------

  function openDetail(id) {
    const recipe = findRecipe(id);
    if (!recipe) return;
    detailId = id;
    disarmDelete();
    const start = defaultServings ?? recipe.servings;
    detail.servings.value = clampServings(start, recipe.servings);
    renderDetail(recipe);
    showOverlay(detail.overlay, detail.close);
  }

  function closeDetail({ keepFocus = false } = {}) {
    detailId = null;
    disarmDelete();
    hideOverlay(detail.overlay);
    if (!keepFocus) restoreFocus();
  }

  function renderDetail(recipe) {
    detail.title.textContent = recipe.title;
    detail.description.textContent = recipe.description;
    detail.description.classList.toggle('hidden', !recipe.description);

    // Meta-pills — bewust GEEN foto in deze popup.
    const bits = [];
    if (recipe.minutes !== null) bits.push(`⏱️ ${recipe.minutes} min`);
    if (recipe.kcal !== null) bits.push(`🔥 ${recipe.kcal} kcal p.p.`);
    bits.push(...recipe.courses.map((id) => `${courseEmoji(id)} ${courseLabel(id)}`));
    if (recipe.categories.length) bits.push(`🏷️ ${recipe.categories.join(', ')}`);
    if (recipe.rating) bits.push(`⭐ ${recipe.rating}/5`);
    detail.meta.innerHTML = bits.map((bit) => `<span class="rpt-meta-pill">${escapeHtml(bit)}</span>`).join('');

    setHeartButton(detail.favorite, recipe.favorite);

    if (recipe.sourceUrl) {
      detail.source.href = recipe.sourceUrl;
      detail.source.classList.remove('hidden');
    } else {
      detail.source.removeAttribute('href');
      detail.source.classList.add('hidden');
    }

    renderScaled(recipe);

    detail.steps.innerHTML = recipe.steps.length
      ? recipe.steps.map((step) => `<li class="rpe-step">${escapeHtml(step)}</li>`).join('')
      : '<li class="rpt-empty">Geen bereidingswijze ingevuld.</li>';
  }

  function currentDetailServings(recipe) {
    return clampServings(parseInt(detail.servings.value, 10), recipe.servings);
  }

  function renderScaled(recipe) {
    const target = currentDetailServings(recipe);
    const ratio = target / recipe.servings;
    detail.hint.textContent = target === recipe.servings
      ? `Dit recept is geschreven voor ${recipe.servings} ${recipe.servings === 1 ? 'persoon' : 'personen'}.`
      : `Geschaald naar ${target} ${target === 1 ? 'persoon' : 'personen'} (het recept is voor ${recipe.servings}).`;

    detail.ingredients.innerHTML = recipe.ingredients.length
      ? recipe.ingredients.map((ingredient) => {
        if (ingredient.quantity === null) return `<li>${escapeHtml([ingredient.unit, ingredient.name].filter(Boolean).join(' '))}</li>`;
        const rest = [ingredient.unit, ingredient.name].filter(Boolean).join(' ');
        return `<li><strong>${escapeHtml(formatQuantity(ingredient.quantity * ratio))}</strong> ${escapeHtml(rest)}</li>`;
      }).join('')
      : '<li class="rpt-empty">Geen ingrediënten ingevuld.</li>';
  }

  function stepServings(delta) {
    const recipe = findRecipe(detailId);
    if (!recipe) return;
    detail.servings.value = clampServings(parseInt(detail.servings.value, 10) + delta, recipe.servings);
    renderScaled(recipe);
  }

  // Verwijderen: eerst "Zeker weten?", pas bij de tweede klik echt weg.
  function disarmDelete() {
    clearTimeout(deleteArmedTimer);
    detail.remove.dataset.armed = '';
    detail.remove.textContent = '🗑️ Verwijderen';
  }

  async function deleteRecipe(id) {
    const index = data.recipes.findIndex((r) => r.id === id);
    if (index === -1) return;
    const [removed] = data.recipes.splice(index, 1);
    closeDetail();
    render();
    const ok = await persist();
    if (!ok && !remote) { // lokaal opslaan lukte niet: terugzetten zodat er niets stilletjes verdwijnt
      data.recipes.splice(index, 0, removed);
      render();
    }
  }

  // ---- Formulier --------------------------------------------------------------

  function formSnapshot() {
    return JSON.stringify([
      formEl.name.value, formEl.description.value, form.categories, formEl.course.value, form.courses, formEl.minutes.value,
      formEl.kcal.value, formEl.servings.value, form.rating, form.favorite, form.ingredients, form.steps,
      formEl.source.value, form.imageKeep, Boolean(photoCtl?.getFile()),
    ]);
  }

  function renderFormCategories() {
    const labels = [...presetCategories.map((c) => c.label)];
    form.categories.forEach((label) => { if (!labels.some((l) => l.toLowerCase() === label.toLowerCase())) labels.push(label); });
    const favChip = `<button type="button" class="rpt-chip rpe-chip rpe-chip-fav" data-favorite="1" aria-pressed="${form.favorite}">❤️ Favoriet</button>`;
    formEl.categories.innerHTML = favChip + labels.map((label) => {
      const on = form.categories.some((c) => c.toLowerCase() === label.toLowerCase());
      const emoji = emojiForCategory(label);
      return `<button type="button" class="rpt-chip rpe-chip" data-category="${escapeHtml(label)}" aria-pressed="${on}">${emoji ? `${escapeHtml(emoji)} ` : ''}${escapeHtml(label)}</button>`;
    }).join('');
  }

  function toggleFormCategory(label) {
    const index = form.categories.findIndex((c) => c.toLowerCase() === label.toLowerCase());
    if (index === -1) form.categories.push(label);
    else form.categories.splice(index, 1);
    renderFormCategories();
  }

  // Soort gerecht: één keuze via de lijst, of meerdere via de knoppen eronder.
  function renderFormCourses() {
    const multi = formEl.course.value === MULTI_COURSE;
    formEl.courseMultiField.classList.toggle('hidden', !multi);
    formEl.courseMulti.innerHTML = COURSES.map((c) => `<button type="button" class="rpt-chip rpe-chip" data-course="${c.id}" aria-pressed="${form.courses.includes(c.id)}">${escapeHtml(c.emoji)} ${escapeHtml(c.label)}</button>`).join('');
  }

  function renderFormRating() {
    const stars = [1, 2, 3, 4, 5].map((n) => `<button type="button" class="rpe-star${n <= form.rating ? ' is-on' : ''}" role="radio" data-rating="${n}" aria-checked="${n === form.rating}" aria-label="${n} ${n === 1 ? 'ster' : 'sterren'}">${n <= form.rating ? '★' : '☆'}</button>`);
    formEl.rating.innerHTML = stars.join('');
  }

  // Rijen met ingrediënten of stappen. Waarden leven in `form.*` en worden bij elke toetsaanslag
  // bijgewerkt zonder opnieuw te tekenen (anders raak je de focus kwijt); alleen toevoegen,
  // verwijderen en verplaatsen tekent opnieuw.
  function rowButtons(kind, i, count) {
    return `
      <div class="rpe-row-buttons">
        <button type="button" class="rpe-icon" data-act="up" ${i === 0 ? 'disabled' : ''} aria-label="${kind} ${i + 1} omhoog">↑</button>
        <button type="button" class="rpe-icon" data-act="down" ${i === count - 1 ? 'disabled' : ''} aria-label="${kind} ${i + 1} omlaag">↓</button>
        <button type="button" class="rpe-icon rpe-danger" data-act="remove" aria-label="${kind} ${i + 1} verwijderen">✕</button>
      </div>`;
  }

  // Per ingrediënt twee regels: bovenaan de naam met omhoog / omlaag / verwijderen; daaronder op één regel (drie even grote
  // vakken) hoeveelheid, eenheid en bij de laatste regel de knop "Toevoegen" voor een volgend ingrediënt.
  function renderFormIngredients(focusIndex = null) {
    const last = form.ingredients.length - 1;
    const addBtn = '<button type="button" class="btn btn-outline rpe-inline-btn" data-act="add">Toevoegen</button>';
    formEl.ingredients.innerHTML = form.ingredients.map((ing, i) => `
      <div class="rpe-row rpe-ing-row" data-i="${i}">
        <div class="rpe-ing-top">
          <input type="text" class="rpe-n" data-prop="name" maxlength="120" placeholder="Ingrediënt" aria-label="Ingrediënt ${i + 1}: naam" value="${escapeHtml(ing.name)}">
          ${rowButtons('Ingrediënt', i, form.ingredients.length)}
        </div>
        <div class="rpe-ing-bottom">
          <input type="text" class="rpe-q" data-prop="quantity" inputmode="decimal" maxlength="10" placeholder="Hoeveelheid" aria-label="Ingrediënt ${i + 1}: hoeveelheid" value="${escapeHtml(ing.quantity)}">
          <input type="text" class="rpe-u" data-prop="unit" list="rpeUnits" maxlength="20" placeholder="Eenheid" aria-label="Ingrediënt ${i + 1}: eenheid" value="${escapeHtml(ing.unit)}">
          ${i === last ? addBtn : '<span aria-hidden="true"></span>'}
        </div>
      </div>`).join('') || `<div class="rpe-row rpe-ing-row"><div class="rpe-ing-bottom">${addBtn}</div></div>`;
    if (focusIndex !== null) formEl.ingredients.querySelector(`.rpe-row[data-i="${focusIndex}"] .rpe-n`)?.focus();
  }

  function renderFormSteps(focusIndex = null) {
    formEl.steps.innerHTML = form.steps.map((text, i) => `
      <div class="rpe-row rpe-step-row" data-i="${i}">
        <span class="rpe-step-nr" aria-hidden="true">${i + 1}.</span>
        <textarea data-prop="step" rows="2" maxlength="2000" placeholder="Beschrijf deze stap…" aria-label="Stap ${i + 1}">${escapeHtml(text)}</textarea>
        ${rowButtons('Stap', i, form.steps.length)}
      </div>`).join('') || '<p class="rpe-hint">Nog geen stappen.</p>';
    if (focusIndex !== null) formEl.steps.querySelector(`.rpe-row[data-i="${focusIndex}"] textarea`)?.focus();
  }

  function moveItem(list, from, to) {
    if (to < 0 || to >= list.length) return;
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
  }

  function openForm(recipe = null, { returnToDetail = false } = {}) {
    const existing = recipe ? normalizeRecipe(recipe) : null;
    form = {
      id: existing?.id || null,
      addedAt: existing?.addedAt || 0,
      categories: existing ? [...existing.categories] : [],
      courses: existing ? [...existing.courses] : [COURSES[0].id],
      rating: existing?.rating || 0,
      favorite: existing?.favorite || false,
      ingredients: (existing?.ingredients || []).map((i) => ({
        quantity: i.quantity === null ? '' : formatQuantity(i.quantity),
        unit: i.unit,
        name: i.name,
      })),
      steps: existing ? [...existing.steps] : [],
      imageKeep: existing?.image || '',
      returnToDetail,
      snapshot: '',
    };
    if (!form.ingredients.length) form.ingredients.push({ quantity: '', unit: '', name: '' });
    if (!form.steps.length) form.steps.push('');

    formEl.title.textContent = existing ? 'Recept bewerken' : 'Nieuw recept';
    formEl.save.textContent = existing ? 'Opslaan' : 'Recept toevoegen';
    formEl.name.value = existing?.title || '';
    formEl.description.value = existing?.description || '';
    formEl.course.value = form.courses.length > 1 ? MULTI_COURSE : form.courses[0];
    formEl.minutes.value = existing?.minutes ?? '';
    formEl.kcal.value = existing?.kcal ?? '';
    formEl.servings.value = existing?.servings ?? 4;
    formEl.source.value = existing?.sourceUrl || '';
    formEl.categoryNew.value = '';
    formEl.error.textContent = '';
    formEl.save.disabled = false;

    renderFormCategories();
    renderFormCourses();
    renderFormRating();
    renderFormIngredients();
    renderFormSteps();
    photoCtl.showExisting(form.imageKeep);

    form.snapshot = formSnapshot();
    showOverlay(formEl.overlay, formEl.name);
  }

  // Sluit het formulier; vraagt eerst bevestiging als er niet-opgeslagen wijzigingen zijn.
  function closeForm({ force = false } = {}) {
    if (!form) return;
    if (!force && formSnapshot() !== form.snapshot && !window.confirm('Je hebt wijzigingen die nog niet zijn opgeslagen. Toch sluiten?')) return;
    const returnTo = form.returnToDetail ? form.id : null;
    form = null;
    photoCtl.clear();
    hideOverlay(formEl.overlay);
    if (returnTo && findRecipe(returnTo)) openDetail(returnTo);
    else restoreFocus();
  }

  function showFormError(message, field = null) {
    formEl.error.textContent = message;
    field?.focus();
  }

  async function submitForm(event) {
    event.preventDefault();
    if (!form || formEl.save.disabled) return;

    const title = formEl.name.value.trim();
    if (!title) return showFormError('Geef het recept een naam.', formEl.name);

    const ingredients = [];
    for (let i = 0; i < form.ingredients.length; i += 1) {
      const row = form.ingredients[i];
      const name = row.name.trim();
      const unit = row.unit.trim();
      const parsed = parseQuantity(row.quantity);
      if (parsed.error) {
        showFormError(`Ingrediënt ${i + 1}: “${row.quantity}” is geen geldige hoeveelheid. Gebruik bijvoorbeeld 200, 1,5 of 1/2.`);
        formEl.ingredients.querySelector(`.rpe-row[data-i="${i}"] .rpe-q`)?.focus();
        return;
      }
      if (!name && !unit && parsed.value === null) continue; // lege rij overslaan
      if (!name) {
        showFormError(`Ingrediënt ${i + 1}: vul ook de naam van het ingrediënt in.`);
        formEl.ingredients.querySelector(`.rpe-row[data-i="${i}"] .rpe-n`)?.focus();
        return;
      }
      ingredients.push({ quantity: parsed.value, unit, name });
    }

    const servings = parseInt(formEl.servings.value, 10);
    if (!Number.isFinite(servings) || servings < MIN_SERVINGS || servings > MAX_SERVINGS) {
      return showFormError(`Het aantal personen moet tussen ${MIN_SERVINGS} en ${MAX_SERVINGS} liggen.`, formEl.servings);
    }

    const rawSource = formEl.source.value.trim();
    if (rawSource && !safeUrl(rawSource)) return showFormError('Die link werkt niet: begin met https://', formEl.source);

    const courses = formEl.course.value === MULTI_COURSE ? form.courses : [formEl.course.value];
    if (!courses.length) return showFormError('Kies minstens één soort gerecht.', formEl.course);

    formEl.save.disabled = true;
    formEl.error.textContent = '';

    // Foto: een nieuw gekozen/gesleepte foto klein maken; anders de bestaande houden (of leeg als gewist).
    let image = form.imageKeep;
    try {
      await photoCtl.whenReady();
      const file = photoCtl.getFile();
      if (file) image = await resizeImage(file, RESIZE_MAX_DIMENSION);
    } catch (error) {
      console.error('Foto verwerken mislukt:', error);
      formEl.save.disabled = false;
      return showFormError('De foto kon niet worden gelezen. Kies een andere foto of laat hem leeg.');
    }

    const now = Date.now();
    const recipe = normalizeRecipe({
      id: form.id || newId(),
      title,
      description: formEl.description.value.trim(),
      categories: form.categories,
      courses,
      minutes: formEl.minutes.value,
      kcal: formEl.kcal.value,
      rating: form.rating,
      favorite: form.favorite,
      servings,
      ingredients,
      steps: form.steps,
      sourceUrl: rawSource,
      image,
      addedAt: form.addedAt || now,
      updatedAt: now,
    });

    const previous = data.recipes.slice();
    const index = data.recipes.findIndex((r) => r.id === recipe.id);
    if (index === -1) {
      if (data.recipes.length >= MAX_RECIPES) {
        formEl.save.disabled = false;
        return showFormError(`Er kunnen maximaal ${MAX_RECIPES} recepten worden bewaard.`);
      }
      data.recipes.unshift(recipe);
    } else data.recipes[index] = recipe;

    const ok = await persist();
    if (!ok && !remote) { // lokaal vol: niets doen alsof het gelukt is
      data.recipes = previous;
      formEl.save.disabled = false;
      return showFormError('Opslaan is niet gelukt: de opslag van je browser zit vol. Probeer een kleinere foto of verwijder een recept.');
    }

    const reopenDetail = form.returnToDetail;
    form = null;
    photoCtl.clear();
    hideOverlay(formEl.overlay);
    render();
    if (reopenDetail) openDetail(recipe.id);
    else restoreFocus();
  }

  // ---- Bedrading: pagina ----------------------------------------------------------

  // Opties van de selects (soort gerecht)
  courseFilterEl.insertAdjacentHTML('beforeend', COURSES.map((c) => `<option value="${c.id}">${escapeHtml(c.emoji)} ${escapeHtml(c.label)}</option>`).join(''));
  formEl.course.innerHTML = COURSES.map((c) => `<option value="${c.id}">${escapeHtml(c.emoji)} ${escapeHtml(c.label)}</option>`).join('')
    + `<option value="${MULTI_COURSE}">☑️ Meerdere selecteren…</option>`;
  formEl.course.addEventListener('change', () => {
    if (formEl.course.value !== MULTI_COURSE) form.courses = [formEl.course.value];
    renderFormCourses();
  });
  formEl.courseMulti.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-course]');
    if (!chip) return;
    const id = chip.dataset.course;
    form.courses = COURSES.map((c) => c.id).filter((c) => (c === id ? !form.courses.includes(c) : form.courses.includes(c)));
    renderFormCourses();
    formEl.courseMulti.querySelector(`[data-course="${id}"]`)?.focus();
  });
  formEl.units.innerHTML = UNITS.map((unit) => `<option value="${escapeHtml(unit)}"></option>`).join('');

  servingsDefaultEl.value = defaultServings;
  preventNumberInputScroll(servingsDefaultEl);
  preventNumberInputScroll(detail.servings);
  preventNumberInputScroll(formEl.servings);
  preventNumberInputScroll(formEl.minutes);
  preventNumberInputScroll(formEl.kcal);

  addBtn.addEventListener('click', () => openForm());

  tabsEl.addEventListener('click', (event) => {
    const tab = event.target.closest('.rpt-tab');
    if (!tab) return;
    view.tab = tab.dataset.tab;
    view.sub = 'all';
    render();
    if (view.tab === 'search') searchEl.focus();
  });
  subcatsEl.addEventListener('click', (event) => {
    const chip = event.target.closest('.rpt-chip');
    if (!chip) return;
    view.sub = chip.dataset.subcategory;
    render();
  });

  const runSearch = () => { view.query = searchEl.value.trim(); render(); };
  searchEl.addEventListener('input', debounce(runSearch, 200));
  searchEl.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); runSearch(); } });
  searchBtn.addEventListener('click', runSearch);
  sortEl.addEventListener('change', () => { view.sort = sortEl.value; render(); });
  courseFilterEl.addEventListener('change', () => { view.course = courseFilterEl.value; render(); });
  // Max. minuten / kcal: je typt zelf het maximum; leeg of 0 = geen filter
  const maxOf = (input) => { const n = parseInt(input.value, 10); return Number.isFinite(n) && n > 0 ? n : null; };
  maxMinutesEl.addEventListener('input', () => { view.maxMinutes = maxOf(maxMinutesEl); fastChip.classList.toggle('is-active', view.maxMinutes !== null); render(); });
  maxKcalEl.addEventListener('input', () => { view.maxKcal = maxOf(maxKcalEl); lightChip.classList.toggle('is-active', view.maxKcal !== null); render(); });
  preventNumberInputScroll(maxMinutesEl);
  preventNumberInputScroll(maxKcalEl);

  servingsDefaultEl.addEventListener('change', () => {
    const typed = parseInt(servingsDefaultEl.value, 10);
    defaultServings = Number.isFinite(typed) ? clampServings(typed) : DEFAULT_SERVINGS;
    servingsDefaultEl.value = defaultServings;
    saveDefaultServings(defaultServings);
  });

  loadMoreBtn.addEventListener('click', () => {
    visibleCount += PAGE_SIZE;
    render();
  });

  resultsEl.addEventListener('click', (event) => {
    const card = event.target.closest('.rpe-card');
    if (!card) return;
    if (event.target.closest('[data-action="favorite"]')) {
      event.stopPropagation();
      toggleFavorite(card.dataset.id);
      return;
    }
    openDetail(card.dataset.id);
  });
  resultsEl.addEventListener('keydown', (event) => {
    // Enter/spatie op de kaart zelf opent hem (op het hartje werkt de knop gewoon zelf).
    if ((event.key !== 'Enter' && event.key !== ' ') || event.target.closest('button')) return;
    const card = event.target.closest('.rpe-card');
    if (!card) return;
    event.preventDefault();
    openDetail(card.dataset.id);
  });

  // ---- Bedrading: detail-popup --------------------------------------------------------

  detail.close.addEventListener('click', () => closeDetail());
  detail.overlay.addEventListener('click', (event) => { if (event.target === detail.overlay) closeDetail(); });
  detail.favorite.addEventListener('click', () => { if (detailId) toggleFavorite(detailId); });
  detail.minus.addEventListener('click', () => stepServings(-1));
  detail.plus.addEventListener('click', () => stepServings(1));
  detail.servings.addEventListener('input', () => {
    const recipe = findRecipe(detailId);
    if (!recipe) return;
    if (detail.servings.value === '') return; // even leeg laten tijdens het typen
    detail.servings.value = clampServings(parseInt(detail.servings.value, 10), recipe.servings);
    renderScaled(recipe);
  });
  detail.servings.addEventListener('change', () => {
    const recipe = findRecipe(detailId);
    if (!recipe) return;
    detail.servings.value = currentDetailServings(recipe);
    renderScaled(recipe);
  });
  detail.edit.addEventListener('click', () => {
    const recipe = findRecipe(detailId);
    if (!recipe) return;
    closeDetail({ keepFocus: true });
    openForm(recipe, { returnToDetail: true });
  });
  detail.remove.addEventListener('click', () => {
    if (!detailId) return;
    if (detail.remove.dataset.armed === '1') { deleteRecipe(detailId); return; }
    detail.remove.dataset.armed = '1';
    detail.remove.textContent = '⚠️ Zeker weten? Klik nogmaals';
    clearTimeout(deleteArmedTimer);
    deleteArmedTimer = setTimeout(disarmDelete, 4000);
  });

  // 🛒 Dit gerecht als nieuw boodschappenlijstje (dialoog + bevestiging + melding): zie
  // recipe-to-list.js. Gebruikt de hoeveelheden zoals ze nu in de popup staan (dus al
  // geschaald naar het gekozen aantal personen).
  setupRecipeToList({
    button: detail.addToList,
    getRecipe: () => {
      const recipe = findRecipe(detailId);
      if (!recipe) return null;
      const target = currentDetailServings(recipe);
      const ratio = target / recipe.servings;
      return {
        title: recipe.title,
        servings: target,
        lines: recipe.ingredients.map((ingredient) => ingredientLine(ingredient, ratio)).filter(Boolean),
      };
    },
  });

  // ---- Bedrading: formulier ---------------------------------------------------------------

  photoCtl = setupPhotoField(formEl.form, { errorEl: formEl.error, maxBytes: MAX_ORIGINAL_UPLOAD_BYTES });
  formEl.photoClear.addEventListener('click', () => { if (form) form.imageKeep = ''; });
  formEl.form.querySelector('input[type="file"]').addEventListener('change', (event) => {
    if (form && event.target.files?.length) form.imageKeep = ''; // een nieuwe foto vervangt de oude
  });

  formEl.form.addEventListener('submit', submitForm);
  formEl.close.addEventListener('click', () => closeForm());
  formEl.cancel.addEventListener('click', () => closeForm());
  formEl.overlay.addEventListener('mousedown', (event) => { if (event.target === formEl.overlay) closeForm(); });

  formEl.categories.addEventListener('click', (event) => {
    if (event.target.closest('[data-favorite]')) { form.favorite = !form.favorite; renderFormCategories(); return; }
    const chip = event.target.closest('[data-category]');
    if (chip) toggleFormCategory(chip.dataset.category);
  });
  function addCustomCategory() {
    const label = formEl.categoryNew.value.trim().slice(0, 30);
    if (!label) return;
    if (!form.categories.some((c) => c.toLowerCase() === label.toLowerCase())) form.categories.push(label);
    formEl.categoryNew.value = '';
    renderFormCategories();
    formEl.categoryNew.focus();
  }
  formEl.categoryAdd.addEventListener('click', addCustomCategory);
  formEl.categoryNew.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); addCustomCategory(); }
  });

  formEl.rating.addEventListener('click', (event) => {
    const star = event.target.closest('[data-rating]');
    if (!star) return;
    const n = Number(star.dataset.rating);
    form.rating = form.rating === n ? 0 : n;
    renderFormRating();
    formEl.rating.querySelector(`[data-rating="${n}"]`)?.focus();
  });

  // Ingrediënten
  formEl.ingredients.addEventListener('input', (event) => {
    const row = event.target.closest('.rpe-row');
    const prop = event.target.dataset.prop;
    if (row && prop) form.ingredients[Number(row.dataset.i)][prop] = event.target.value;
  });
  formEl.ingredients.addEventListener('keydown', (event) => {
    // Enter loopt door de velden (naam → hoeveelheid → eenheid → volgende regel); na de eenheid van de laatste regel komt een nieuwe regel.
    if (event.key !== 'Enter' || !event.target.matches('.rpe-row input')) return;
    event.preventDefault();
    const index = Number(event.target.closest('.rpe-row').dataset.i);
    const prop = event.target.dataset.prop;
    const row = event.target.closest('.rpe-row');
    if (prop === 'name') row.querySelector('.rpe-q')?.focus();
    else if (prop === 'quantity') row.querySelector('.rpe-u')?.focus();
    else if (index === form.ingredients.length - 1) {
      form.ingredients.push({ quantity: '', unit: '', name: '' });
      renderFormIngredients(form.ingredients.length - 1);
    } else formEl.ingredients.querySelector(`.rpe-row[data-i="${index + 1}"] .rpe-n`)?.focus();
  });
  formEl.ingredients.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'add') {
      form.ingredients.push({ quantity: '', unit: '', name: '' });
      renderFormIngredients(form.ingredients.length - 1);
      return;
    }
    const i = Number(btn.closest('.rpe-row').dataset.i);
    if (btn.dataset.act === 'remove') form.ingredients.splice(i, 1);
    else moveItem(form.ingredients, i, i + (btn.dataset.act === 'up' ? -1 : 1));
    renderFormIngredients(btn.dataset.act === 'remove' ? null : Math.max(0, Math.min(form.ingredients.length - 1, i + (btn.dataset.act === 'up' ? -1 : 1))));
  });

  // Stappen
  formEl.stepAdd.addEventListener('click', () => {
    form.steps.push('');
    renderFormSteps(form.steps.length - 1);
  });
  formEl.steps.addEventListener('input', (event) => {
    const row = event.target.closest('.rpe-row');
    if (row && event.target.dataset.prop === 'step') form.steps[Number(row.dataset.i)] = event.target.value;
  });
  formEl.steps.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-act]');
    if (!btn) return;
    const i = Number(btn.closest('.rpe-row').dataset.i);
    if (btn.dataset.act === 'remove') form.steps.splice(i, 1);
    else moveItem(form.steps, i, i + (btn.dataset.act === 'up' ? -1 : 1));
    renderFormSteps(btn.dataset.act === 'remove' ? null : Math.max(0, Math.min(form.steps.length - 1, i + (btn.dataset.act === 'up' ? -1 : 1))));
  });

  // Escape sluit de bovenste popup (de boodschappenlijstje-dialoog vangt zijn eigen Escape op).
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!formEl.overlay.classList.contains('hidden')) closeForm();
    else if (!detail.overlay.classList.contains('hidden')) closeDetail();
  });

  // ---- Start ---------------------------------------------------------------------------------
  load();
  if (remote) {
    const anyPopupOpen = () => !detail.overlay.classList.contains('hidden') || !formEl.overlay.classList.contains('hidden');
    setInterval(() => { if (isUserActive() && !saving && !anyPopupOpen()) load({ silent: true }); }, POLL_INTERVAL_MS);
    onPollResume(() => { if (!saving && !anyPopupOpen()) load({ silent: true }); });
  }
}
