// =================================================================
// COCKTAIL-DATA (pure helpers for cocktails.html)
// -----------------------------------------------------------------
// Everything in this file is plain functions on plain data — no DOM, no
// fetch, no localStorage — so it can be tested in Node and so cocktails.js
// stays about wiring, not about maths. Contents:
//
//   1. Bereidingstijd-schatting   (estimateMinutes)
//   2. Glas / sterkte / tijd-indeling (glassGroup, abvBucket, timeBucket)
//   3. Hoeveelheden: schalen + ml<->oz (formatIngredientAmount, scaleStepText)
//   4. Filteren, zoeken, sorteren + "facet-tellers" (applyFilters, facetCounts)
//   5. Filterstatus <-> URL-hash (filtersToHash, hashToFilters)
//
// DE INDEX (wat de Worker op GET /index teruggeeft) bestaat uit korte
// velden per cocktail — zo blijft 7000+ cocktails een bestand van een
// paar honderd kB (gzip):
//   id   slug van 24cocktails.com ("negroni")        n   naam
//   b    basisspirit-slug (gin, rum, na, ...)        a   alcohol % (getal of null)
//   m    methode-slug (stir, shake, build, ...)      g   glas (tekst, zoals op de site)
//   ic   aantal ingrediënten                         mi  hoofdingrediënt (tekst)
//   ing  alle ingrediëntnamen (voor zoeken)
//   c f q d k   categorie / familie / techniek / dieet / kleur (lijsten slugs)
//   img  (optioneel) volledige URL van de afgewerkte drink, alleen als die
//        niet de standaard /photo_web/<id>.jpg is
// =================================================================

// Barmaat: 1 oz = 30 ml (zo rekent 24cocktails zelf ook: 1 oz = 30 ml, 1⅔ oz = 50 ml),
// niet de natuurkundige 29,57 — dan komen omgerekende hoeveelheden overeen met de site.
export const OZ_ML = 30;
export const DEFAULT_IMAGE_BASE = 'https://24cocktails.com/photo_web/';

// ---- 1. Bereidingstijd (schatting) ---------------------------------
// 24cocktails geeft geen bereidingstijd. Dit is een eerlijke SCHATTING op basis van
// wat wél bekend is; de pagina toont hem altijd als "ca. x min". Staat hier (en
// niet in de export) zodat je de getallen kunt bijstellen zonder opnieuw op te halen.
const BASE_MINUTES = { build: 2, stir: 3, shake: 3, layer: 4, muddle: 4, blend: 4 };
const TECHNIQUE_MINUTES = { 'double-strain': 1, 'dry-shake': 1, flame: 2, float: 1, rinse: 1, swizzle: 1, muddle: 1, blend: 0 };

export function estimateMinutes(entry) {
  let minutes = BASE_MINUTES[entry.m] ?? 3;
  (entry.q || []).forEach((t) => { minutes += TECHNIQUE_MINUTES[t] ?? 0; });
  const ic = Number(entry.ic) || 0;
  if (ic > 3) minutes += Math.ceil((ic - 3) / 2);
  const cats = entry.c || [];
  if (cats.includes('hot')) minutes += 3;
  if (cats.includes('frozen')) minutes += 1;
  if (cats.includes('quick') || cats.includes('shots')) minutes = Math.min(minutes, 2);
  return Math.max(1, Math.min(15, Math.round(minutes)));
}

// ---- 2. Indelingen -------------------------------------------------

/** Groepeert de glasnaam van de site in een handvol keuzes voor het filter. */
export function glassGroup(glass) {
  const g = String(glass || '').toLowerCase();
  if (!g) return '';
  if (/\bshot\b|shooter|pony|cordial/.test(g)) return 'shot';
  if (/old.?fashioned|rocks|tumbler|lowball|double old/.test(g)) return 'rocks';
  if (/highball|collins|chimney|slim|tall/.test(g)) return 'highball';
  if (/coupe|cocktail glass|martini|nick|saucer|margarita|cocktail/.test(g)) return 'coupe';
  if (/wine|flute|champagne|goblet|balloon|copa|snifter|brandy glass/.test(g)) return 'wine';
  return 'other';
}

/** Sterkte-emmer uit alcohol-% (of "geen alcohol"). */
export function abvBucket(abv, base) {
  if (base === 'na') return 'zero';
  if (abv === null || abv === undefined || Number.isNaN(Number(abv))) return '';
  const n = Number(abv);
  if (n <= 0) return 'zero';
  if (n < 10) return 'low';
  if (n < 20) return 'mid';
  if (n < 30) return 'high';
  return 'xhigh';
}

/** Tijd-emmer (een partitie, dus geen overlap): t2 = ≤2, t3 = 3, t5 = 4–5, t6 = 6+ min. */
export function timeBucket(minutes) {
  if (minutes <= 2) return 't2';
  if (minutes <= 3) return 't3';
  if (minutes <= 5) return 't5';
  return 't6';
}

export function normalizeText(value) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function letterOf(name) {
  const ch = normalizeText(name).replace(/[^a-z0-9]/g, '').charAt(0);
  if (!ch) return '#';
  return /[0-9]/.test(ch) ? '0-9' : ch.toUpperCase();
}

export function imageUrlFor(entry) {
  return entry.img || `${DEFAULT_IMAGE_BASE}${encodeURIComponent(entry.id)}.jpg`;
}

// ---- 3. Hoeveelheden -------------------------------------------------

const FRACTIONS = [
  [0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'],
  [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'], [1, ''],
];

/** 1.6667 -> "1⅔", 0.5 -> "½", 3 -> "3". */
export function formatFraction(n) {
  if (!Number.isFinite(n) || n <= 0) return '0';
  const whole = Math.floor(n + 1e-9);
  const frac = n - whole;
  let best = FRACTIONS[0];
  let bestDiff = Infinity;
  for (const f of FRACTIONS) {
    const d = Math.abs(frac - f[0]);
    if (d < bestDiff) { best = f; bestDiff = d; }
  }
  let w = whole;
  let glyph = best[1];
  if (best[0] === 1) { w += 1; glyph = ''; }
  if (!glyph) return String(w);
  return w > 0 ? `${w}${glyph}` : glyph;
}

/** Milliliters netjes afgerond: 7,5 / 22 / 45 / 120. */
export function formatMl(ml) {
  if (!Number.isFinite(ml) || ml <= 0) return '0';
  if (ml < 10) return String(Math.round(ml * 2) / 2).replace('.', ',');
  if (ml < 100) return String(Math.round(ml));
  return String(Math.round(ml / 5) * 5);
}

const UNIT_LABELS = {
  piece: ['stuk', 'stuks'], dash: ['scheut', 'scheuten'], drop: ['druppel', 'druppels'], tsp: ['tl', 'tl'], tbsp: ['el', 'el'],
  barspoon: ['barlepel', 'barlepels'], slice: ['schijf', 'schijven'], wedge: ['partje', 'partjes'], leaf: ['blaadje', 'blaadjes'],
  sprig: ['takje', 'takjes'], cube: ['blokje', 'blokjes'], splash: ['scheut', 'scheuten'], pinch: ['snufje', 'snufjes'],
  twist: ['twist', 'twists'], cup: ['kopje', 'kopjes'], scoop: ['schep', 'scheppen'], part: ['deel', 'delen'], dl: ['dl', 'dl'], cl: ['cl', 'cl'],
};

function unitLabel(unit, amount) {
  const pair = UNIT_LABELS[unit];
  if (!pair) return unit || '';
  return Math.abs(amount - 1) < 0.01 ? pair[0] : pair[1];
}

/**
 * Hoeveelheid van één ingrediënt, geschaald naar `factor` glazen, altijd in ml (geen oz op de site).
 * Ingrediënt = { name, qty, unit, ml, raw } (zie tools/cocktails-browser-export.js):
 *   - ml aanwezig            -> "30 ml"
 *   - alleen qty + unit 'oz' -> omgerekend naar ml
 *   - qty + stuk/scheut/...  -> "2 scheuten"
 *   - niets bruikbaars       -> de ruwe tekst van de site, ongeschaald
 */
export function formatIngredientAmount(ing, factor = 1) {
  let ml = Number.isFinite(ing.ml) ? ing.ml : null;
  if (ml === null && ing.unit === 'oz' && Number.isFinite(ing.qty)) ml = ing.qty * OZ_ML;
  if (ml !== null) {
    return `${formatMl(ml * factor)} ml`;
  }
  if (Number.isFinite(ing.qty) && ing.unit) {
    const scaled = ing.qty * factor;
    return `${formatFraction(scaled)} ${unitLabel(ing.unit, scaled)}`.trim();
  }
  if (Number.isFinite(ing.qty)) return formatFraction(ing.qty * factor);
  return ing.note || '';
}

const COUNT_UNITS = '(?:dashes|dash|drops?|tsp|tbsp|barspoons?|bar spoons?|slices?|wedges?|leaves|leaf|sprigs?|cubes?|splash(?:es)?|pinch(?:es)?)';
const STEP_ML_RE = /(\d+(?:[.,]\d+)?)\s*ml\b/gi;
const STEP_OZ_RE = /(\d+\s*[⅛¼⅓⅜½⅝⅔¾⅞]|\d+(?:[.,]\d+)?|[⅛¼⅓⅜½⅝⅔¾⅞])\s*oz\b/gi;
const STEP_COUNT_RE = new RegExp(`\\b(\\d+(?:[.,]\\d+)?)(\\s+${COUNT_UNITS})\\b`, 'gi');
const FRACTION_VALUES = { '⅛': 1 / 8, '¼': 1 / 4, '⅓': 1 / 3, '⅜': 3 / 8, '½': 1 / 2, '⅝': 5 / 8, '⅔': 2 / 3, '¾': 3 / 4, '⅞': 7 / 8 };

function parseMixed(text) {
  const t = String(text).replace(/\s+/g, '');
  const m = t.match(/^(\d+)?([⅛¼⅓⅜½⅝⅔¾⅞])?$/);
  if (m && (m[1] || m[2])) return (m[1] ? parseInt(m[1], 10) : 0) + (m[2] ? FRACTION_VALUES[m[2]] : 0);
  const n = parseFloat(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * Past de hoeveelheden IN een bereidingsstap aan ("Pour in gin (30 ml)") op het aantal glazen.
 * Alles komt in ml uit; een "oz" in de brontekst wordt omgerekend, ook bij 1 glas.
 */
export function scaleStepText(text, factor = 1) {
  const source = String(text ?? '');
  if (factor === 1 && !/oz\b/i.test(source)) return source; // 1 glas: de tekst van de site blijft letterlijk staan
  let out = source.replace(STEP_ML_RE, (whole, num) => `${formatMl(parseFloat(num.replace(',', '.')) * factor)} ml`);
  out = out.replace(STEP_OZ_RE, (whole, num) => {
    const oz = parseMixed(num);
    return oz === null ? whole : `${formatMl(oz * factor * OZ_ML)} ml`;
  });
  if (factor !== 1) {
    out = out.replace(STEP_COUNT_RE, (whole, num, unit) => `${formatFraction(parseFloat(num.replace(',', '.')) * factor)}${unit}`);
  }
  return out;
}

// ---- Alleen echte bereidingsstappen tonen ------------------------------
// Bij het ophalen kwamen soms regels onder het stappenplan mee: de slogan/omschrijving van de
// cocktail, "Updated November 4, 2026", een Instagram-link. Een stap is een opdracht.
const STEP_VERBS = 'add|pour|shake|stir|strain|garnish|fill|combine|mix|muddle|squeeze|drop|place|put|top|float|layer|build|serve|blend|rim|chill|pre-?chill|frost|light|ignite|flame|set|express|twist|zest|grate|sprinkle|dust|spray|rinse|coat|swirl|churn|roll|throw|pull|press|crush|smash|slice|cut|peel|wipe|rub|dip|moisten|salt|sugar|heat|warm|boil|simmer|cool|freeze|refrigerate|leave|let|allow|rest|infuse|steep|prepare|select|choose|take|use|using|measure|dissolve|whisk|whip|beat|open|close|seal|insert|spoon|ladle|drizzle|splash|dash|decorate|finish|transfer|remove|discard|repeat|enjoy|drink|sip|shoot|down';
const STEP_RE = new RegExp(`(?:^|[.;:!,(]\\s*|\\b(?:and|then)\\s+)(?:(?:fine|dry|double|hard|wet|gently|carefully|lightly|slowly|briefly|vigorously|quickly|then|finally|now|simply|just)[\\s-]+)*(?:${STEP_VERBS})\\b`, 'i');
const NOT_A_STEP_RE = /^(?:last\s+)?(?:updated|published)\b|instagram|@24cocktails|follow us/i;
const bare = (v) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function cleanSteps(detail) {
  const echo = new Set([bare(detail.description), bare(detail.story)]);
  return (detail.steps || []).filter((step, i) => {
    const text = String(step).trim().replace(/^step\s*\d+\s*[:.)-]?\s*/i, '');
    return text && !NOT_A_STEP_RE.test(text) && !(i > 0 && echo.has(bare(step))) && STEP_RE.test(text);
  });
}

// ---- 4. Filteren ------------------------------------------------------

/** De groepen uit het "Meer filters"-paneel. `values(entry)` geeft de waarden van die cocktail in deze groep. */
export const FILTER_GROUPS = {
  popular:     (e) => (e.p ? ['popular'] : []),
  method:      (e) => (e.m ? [e.m] : []),
  glass:       (e) => (e.glassGroup ? [e.glassGroup] : []),
  category:    (e) => e.c || [],
  family:      (e) => e.f || [],
  technique:   (e) => e.q || [],
  diet:        (e) => e.d || [],
  color:       (e) => e.k || [],
  ingredients: (e) => (e.ic ? [String(Math.min(5, e.ic))] : []),
  strength:    (e) => (e.strength ? [e.strength] : []),
  time:        (e) => [e.timeBucket],
  letter:      (e) => [e.letter],
};
export const GROUP_IDS = Object.keys(FILTER_GROUPS);

export function defaultFilters() {
  const groups = {};
  GROUP_IDS.forEach((id) => { groups[id] = new Set(); });
  return { base: 'all', q: '', fav: false, maxTime: 0, rating: 'all', sort: 'popular', groups };
}

export function cloneFilters(filters) {
  const groups = {};
  GROUP_IDS.forEach((id) => { groups[id] = new Set(filters.groups[id]); });
  return { ...filters, groups };
}

/** Telt hoeveel filters aan staan (zoekterm en sortering tellen niet mee). */
export function activeFilterCount(filters) {
  let n = 0;
  if (filters.base !== 'all') n += 1;
  if (filters.fav) n += 1;
  if (filters.maxTime) n += 1;
  if (filters.rating !== 'all') n += 1;
  GROUP_IDS.forEach((id) => { n += filters.groups[id].size; });
  return n;
}

export function hasAnyFilter(filters) {
  return activeFilterCount(filters) > 0 || Boolean(filters.q.trim());
}

// De lijst "Popular cocktails" van de homepage van 24cocktails.com, in dezelfde volgorde.
// Daarna volgt de rest op alfabet, net als daar.
export const POPULAR_IDS = [
  'negroni', 'margarita', 'old_fashioned', 'daiquiri', 'mojito', 'manhattan',
  'whiskey_sour', 'espresso_martini', 'aperol_spritz_aperitivo_spritz', 'cosmopolitan', 'mai_tai', 'pina_colada',
  'moscow_mule', 'gin_tonic', 'martini', 'dry_martini', 'bloody_mary', 'long_island_iced_tea',
  'caipirinha', 'sidecar', 'french_75', 'paloma', 'dark_n_stormy', 'tom_collins',
  'sazerac', 'boulevardier', 'penicillin', 'bellini', 'mimosa', 'white_russian',
  'black_russian', 'amaretto_sour', 'tequila_sunrise', 'sex_on_the_beach', 'cuba_libre', 'gimlet',
  'clover_club', 'vesper', 'americano', 'spritz',
];
const POPULAR_RANK = new Map(POPULAR_IDS.map((id, i) => [id, i + 1]));

/** Maakt van de ruwe index-items rijen met alles voorberekend wat filteren/sorteren nodig heeft. */
export function prepareEntries(items) {
  return items.map((item, position) => {
    const entry = { ...item };
    entry.name = item.n || item.id;
    entry.p = POPULAR_RANK.get(item.id) || 0; // vervangt de oude rang uit de import
    entry.nameNorm = normalizeText(entry.name);
    entry.mainIngredient = item.mi || '';
    entry.time = estimateMinutes(item);
    entry.timeBucket = timeBucket(entry.time);
    entry.glassGroup = glassGroup(item.g);
    entry.strength = abvBucket(item.a, item.b);
    entry.letter = letterOf(entry.name);
    entry.hay = normalizeText([entry.name, item.mi, item.b === 'na' ? 'alcoholvrij non alcoholic' : item.b, ...(item.ing || [])].join(' '));
    entry.shuffleKey = pseudoRandom(position + 1);
    return entry;
  });
}

function pseudoRandom(seed) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Past één cocktail bij de filters? `ctx` = { favorites:Set<id>, ratings:Map<id,number> }.
 * `skipGroup` slaat één filtergroep over — daarmee tellen de facet-tellers.
 */
export function matchesFilters(entry, filters, ctx, skipGroup = null) {
  if (filters.base !== 'all' && entry.b !== filters.base) return false;
  if (filters.fav && !ctx.favorites.has(entry.id)) return false;
  if (filters.maxTime && entry.time > filters.maxTime) return false;

  if (filters.rating !== 'all') {
    const rating = ctx.ratings.get(entry.id) || 0;
    if (filters.rating === 'none') { if (rating) return false; }
    else if (rating < Number(filters.rating)) return false;
  }

  for (const id of GROUP_IDS) {
    if (id === skipGroup) continue;
    const wanted = filters.groups[id];
    if (!wanted.size) continue;
    const values = FILTER_GROUPS[id](entry);
    if (!values.some((v) => wanted.has(v))) return false;
  }

  const words = filters.qWords;
  if (words && words.length) {
    for (const w of words) if (!entry.hay.includes(w)) return false;
  }
  return true;
}

export function withQueryWords(filters) {
  return { ...filters, qWords: normalizeText(filters.q).split(/\s+/).filter(Boolean) };
}

export const SORTS = {
  popular: (a, b) => (a.p || 9999) - (b.p || 9999) || SORTS.name(a, b),
  name:    (a, b) => a.nameNorm.localeCompare(b.nameNorm, 'en') || a.id.localeCompare(b.id),
  nameDesc: (a, b) => b.nameNorm.localeCompare(a.nameNorm, 'en') || a.id.localeCompare(b.id),
  time:    (a, b) => a.time - b.time || SORTS.name(a, b),
  strong:  (a, b) => (b.a ?? -1) - (a.a ?? -1) || SORTS.name(a, b),
  light:   (a, b) => (a.a ?? 999) - (b.a ?? 999) || SORTS.name(a, b),
  fewest:  (a, b) => (a.ic || 99) - (b.ic || 99) || SORTS.name(a, b),
  random:  (a, b) => a.shuffleKey - b.shuffleKey,
};

export function applyFilters(entries, filters, ctx) {
  const f = withQueryWords(filters);
  const out = entries.filter((e) => matchesFilters(e, f, ctx));
  if (filters.sort === 'rating') {
    out.sort((a, b) => (ctx.ratings.get(b.id) || 0) - (ctx.ratings.get(a.id) || 0) || SORTS.name(a, b));
  } else {
    out.sort(SORTS[filters.sort] || SORTS.popular);
    // Populair + zoeken: de cocktail die precies zo heet (bv. "Negroni", "Martini") staat altijd bovenaan.
    const q = normalizeText(filters.q).trim();
    if (filters.sort === 'popular' && q) out.sort((a, b) => (b.nameNorm === q) - (a.nameNorm === q));
  }
  return out;
}

/**
 * Facet-tellers: per groep, hoeveel cocktails elke optie zou opleveren als je hem erbij
 * aanzet — gerekend op alle ANDERE actieve filters (de groep zelf telt niet mee, zodat je
 * binnen een groep kunt blijven bijkiezen). Zo toont het paneel "Shaken (214)" en worden
 * opties met 0 resultaten grijs.
 */
export function facetCounts(entries, filters, ctx, groupIds = GROUP_IDS) {
  const f = withQueryWords(filters);
  const result = {};
  groupIds.forEach((id) => { result[id] = new Map(); });
  for (const id of groupIds) {
    const counts = result[id];
    const valuesOf = FILTER_GROUPS[id];
    for (const entry of entries) {
      if (!matchesFilters(entry, f, ctx, id)) continue;
      for (const v of valuesOf(entry)) counts.set(v, (counts.get(v) || 0) + 1);
    }
  }
  return result;
}

/** Tellers voor de basis-tabs (de basis-filter telt niet mee in zichzelf). */
export function baseCounts(entries, filters, ctx) {
  const f = withQueryWords({ ...filters, base: 'all' });
  const counts = new Map();
  let total = 0;
  for (const entry of entries) {
    if (!matchesFilters(entry, f, ctx)) continue;
    total += 1;
    counts.set(entry.b, (counts.get(entry.b) || 0) + 1);
  }
  return { total, counts };
}

// ---- 5. Filterstatus <-> URL-hash --------------------------------------

const isRating = (v) => v === 'all' || v === 'none' || /^[1-5]$/.test(String(v));
const cleanMinutes = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 1 && n <= 99 ? n : 0; };
const SORT_VALUES = new Set([...Object.keys(SORTS), 'rating']);

export function filtersToHash(filters, openId = null) {
  const p = new URLSearchParams();
  if (filters.base !== 'all') p.set('base', filters.base);
  if (filters.q.trim()) p.set('q', filters.q.trim());
  if (filters.fav) p.set('fav', '1');
  if (filters.maxTime) p.set('max', String(filters.maxTime));
  if (filters.rating !== 'all') p.set('rating', filters.rating);
  if (filters.sort !== 'popular') p.set('sort', filters.sort);
  GROUP_IDS.forEach((id) => { if (filters.groups[id].size) p.set(id, Array.from(filters.groups[id]).join(',')); });
  if (openId) p.set('open', openId);
  const s = p.toString();
  return s ? `#${s}` : '';
}

export function hashToFilters(hash) {
  const filters = defaultFilters();
  const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (p.get('base')) filters.base = p.get('base').slice(0, 30);
  filters.q = (p.get('q') || '').slice(0, 80);
  filters.fav = p.get('fav') === '1';
  filters.maxTime = cleanMinutes(p.get('max'));
  if (isRating(p.get('rating'))) filters.rating = p.get('rating');
  if (SORT_VALUES.has(p.get('sort'))) filters.sort = p.get('sort');
  GROUP_IDS.forEach((id) => {
    (p.get(id) || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40).forEach((v) => filters.groups[id].add(v));
  });
  return { filters, openId: p.get('open') || null };
}

/** Voor opgeslagen filters ("Mijn filters"): serialiseerbaar object. */
export function filtersToJson(filters) {
  const groups = {};
  GROUP_IDS.forEach((id) => { if (filters.groups[id].size) groups[id] = Array.from(filters.groups[id]); });
  return { base: filters.base, q: filters.q, fav: filters.fav, maxTime: filters.maxTime, rating: filters.rating, sort: filters.sort, groups };
}

export function filtersFromJson(json) {
  const filters = defaultFilters();
  if (!json || typeof json !== 'object') return filters;
  if (typeof json.base === 'string') filters.base = json.base;
  if (typeof json.q === 'string') filters.q = json.q.slice(0, 80);
  filters.fav = Boolean(json.fav);
  filters.maxTime = cleanMinutes(json.maxTime) || (json.fast ? 3 : 0);
  if (isRating(json.rating)) filters.rating = json.rating;
  if (SORT_VALUES.has(json.sort)) filters.sort = json.sort;
  GROUP_IDS.forEach((id) => {
    (Array.isArray(json.groups?.[id]) ? json.groups[id] : []).forEach((v) => { if (typeof v === 'string') filters.groups[id].add(v); });
  });
  return filters;
}
