// =================================================================
// LEVENSPECH — INHOUD (standaard + jouw aanpassingen)
// -----------------------------------------------------------------
// De standaard-inhoud komt uit config/*.js. Aanpassingen uit de dev-pagina (Levenspech-beheer)
// worden als "overrides" bewaard:
//   { version, lists: { careers: { upsert:[...volledige items], removed:[id,...] }, ... }, rules: {...} }
//   - upsert  = nieuw item, of een bestaand item (zelfde id) dat vervangen wordt
//   - removed = id's van standaard-items die je verborgen hebt
// Daardoor blijven standaard-items die je niet aanraakt gewoon meekomen als
// de config later wordt uitgebreid, en kan een lopend/opgeslagen spel nooit
// stuk gaan (spelers bewaren zelf een kopie van hun carrière/huis/voertuig).
// Ongeldige items worden overgeslagen, nooit gebruikt.
//
// De aanpassingen gelden alleen als je bent INGELOGD. Uitgelogd gebruikt
// het spel altijd de standaard-inhoud.
// =================================================================
import { defaultContent, staticContent } from './config/index.js';
import { cleanPerks } from './perks.js';

export const LOCAL_KEY = 'levenspech-content-v1';

export const LISTS = {
  careers:     { key: 'id',    label: 'Carrières',     single: 'carrière' },
  lifeCards:   { key: 'id',    label: 'Kaarten',       single: 'kaart' },
  houses:      { key: 'id',    label: 'Huizen',        single: 'huis' },
  vehicles:    { key: 'id',    label: 'Voertuigen',    single: 'voertuig' },
  money:       { key: 'value', label: 'Geld',          single: 'biljet' },
  investments: { key: 'id',    label: 'Beleggingen',   single: 'belegging' },
};

/** Soorten kaarteffecten + de velden die erbij horen (ook gebruikt door het beheerformulier). */
export const EFFECT_TYPES = {
  none:          { label: 'Geen extra effect', fields: [] },
  promotion:     { label: 'Promotie (salaris omhoog)', fields: [{ k: 'raise', label: 'Erbij per uitbetaling (€)', def: 5000 }] },
  child:         { label: 'Kind(eren) erbij', fields: [{ k: 'count', label: 'Aantal kinderen', def: 1, min: 1, max: 4 }] },
  partnerChoice: { label: 'Partner kiezen', fields: [] },
  wedding:       { label: 'Trouwen', fields: [] },
  careerChoice:  { label: 'Nieuwe carrière kiezen', fields: [{ k: 'filter', label: 'Welke (any/study/work)', def: 'any', text: true }] },
  moveBy:        { label: 'Vakjes verplaatsen', fields: [{ k: 'steps', label: 'Vakjes (negatief = terug)', def: 2 }] },
  skipTurn:      { label: 'Beurt overslaan', fields: [{ k: 'turns', label: 'Aantal beurten', def: 1, min: 1 }] },
  spinForMoney:  { label: 'Aan het rad draaien voor geld', fields: [{ k: 'multiplier', label: 'Uitkomst × (€)', def: 1000 }, { k: 'sign', label: '1 = winst, -1 = verlies', def: 1 }] },
  playersPay:    { label: 'Andere spelers betalen jou', fields: [{ k: 'amount', label: 'Bedrag per speler (€)', def: 1000 }] },
  payPlayers:    { label: 'Jij betaalt andere spelers', fields: [{ k: 'amount', label: 'Bedrag per speler (€)', def: 500 }] },
};

const isNum = (v) => Number.isFinite(Number(v));
const num = (v, d = 0) => (isNum(v) ? Number(v) : d);
const str = (v, d = '') => (typeof v === 'string' ? v.trim() : d);
// Alle bedragen zijn een veelvoud van € 5.000 (een kleiner bedrag dan 5.000 zoals € 500 blijft zoals ingevoerd)
const STEP = 5000;
const step5 = (v) => (Math.abs(v) < STEP ? Math.round(v) : Math.round(v / STEP) * STEP);
const slug = (v) => String(v || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export function cleanEffect(e) {
  if (!e || !EFFECT_TYPES[e.type] || e.type === 'none') return undefined;
  const out = { type: e.type };
  for (const f of EFFECT_TYPES[e.type].fields) {
    if (f.text) out[f.k] = ['any', 'study', 'work'].includes(e[f.k]) ? e[f.k] : f.def;
    else {
      let v = num(e[f.k], f.def);
      if (f.min !== undefined) v = Math.max(f.min, v);
      if (f.max !== undefined) v = Math.min(f.max, v);
      out[f.k] = v;
    }
  }
  if (out.type === 'spinForMoney') out.sign = out.sign < 0 ? -1 : 1;
  if (out.type === 'moveBy' && !out.steps) return undefined;
  return out;
}

/**
 * Controleert en normaliseert één item. Geeft { item } of { error }.
 * Onbekende extra velden blijven bewaard (eigen eigenschappen).
 */
export function sanitizeItem(list, raw) {
  if (!raw || typeof raw !== 'object') return { error: 'Geen geldig item.' };
  const it = { ...raw };
  if (list === 'money') {
    const value = Math.round(num(it.value, 0));
    if (value <= 0) return { error: 'De waarde van een biljet moet groter dan 0 zijn.' };
    return { item: { ...it, value, name: str(it.name) || `€ ${value.toLocaleString('nl-NL')}`, emoji: str(it.emoji) || '💶', color: str(it.color) || '#e8dca8' } };
  }
  it.id = slug(it.id || it.name || it.title);
  if (!it.id) return { error: 'Geef een naam (daar wordt de id van gemaakt).' };
  if (list === 'careers') {
    if (!str(it.name)) return { error: 'Een carrière heeft een naam nodig.' };
    return { item: { ...it, name: str(it.name), emoji: str(it.emoji) || '💼', description: str(it.description), salary: Math.max(0, step5(num(it.salary, 0))), bonus: Math.max(0, step5(num(it.bonus, 0))), fireReason: str(it.fireReason), fireMessage: str(it.fireMessage), requires: ['study', 'work', 'any'].includes(it.requires) ? it.requires : 'any', perks: cleanPerks(it.perks) } };
  }
  if (list === 'lifeCards') {
    if (!str(it.title)) return { error: 'Een kaart heeft een titel nodig.' };
    const category = staticContent.lifeCardCategories[it.category] ? it.category : 'fun';
    const out = { ...it, title: str(it.title), description: str(it.description), money: step5(num(it.money, 0)), category, weight: Math.max(0, num(it.weight, 1)), stage: ['early', 'mid', 'late', 'any'].includes(it.stage) ? it.stage : 'any' };
    if (['house', 'vehicle'].includes(it.damage)) out.damage = it.damage; else delete out.damage;
    if (['house', 'career', 'student', 'married', 'partner', 'children'].includes(it.requires)) out.requires = it.requires; else delete out.requires;
    const effect = cleanEffect(it.effect);
    if (effect) out.effect = effect; else delete out.effect;
    return { item: out };
  }
  if (list === 'houses') {
    if (!str(it.name)) return { error: 'Een huis heeft een naam nodig.' };
    const price = step5(num(it.price, -1));
    if (price <= 0) return { error: 'De prijs moet groter dan 0 zijn (een veelvoud van € 5.000).' };
    const out = { ...it, name: str(it.name), emoji: str(it.emoji) || '🏠', description: str(it.description), price, perks: cleanPerks(it.perks) };
    if (it.resale === '' || it.resale === undefined || it.resale === null || !isNum(it.resale)) delete out.resale; else out.resale = Math.max(0, step5(num(it.resale)));
    if (!['starter', 'family', 'villa', 'mansion'].includes(out.art)) out.art = 'starter';
    if (it.mystery === '' || it.mystery === undefined || it.mystery === null || !isNum(it.mystery)) delete out.mystery; else out.mystery = Math.max(0, Math.min(12, Math.round(num(it.mystery))));
    return { item: out };
  }
  if (list === 'vehicles') {
    if (!str(it.name)) return { error: 'Een voertuig heeft een naam nodig.' };
    const price = step5(num(it.price, -1));
    if (price < 0) return { error: 'Geef een prijs (0 of meer, een veelvoud van € 5.000).' };
    const out = { ...it, name: str(it.name), emoji: str(it.emoji) || '🚗', description: str(it.description), price, capacity: Math.max(1, Math.min(6, Math.round(num(it.capacity, 6)))), perks: cleanPerks(it.perks) };
    if (it.resale === '' || it.resale === undefined || it.resale === null || !isNum(it.resale)) delete out.resale; else out.resale = Math.max(0, step5(num(it.resale)));
    if (!['mini', 'compact', 'sports', 'minivan', 'motor'].includes(out.art)) out.art = 'compact';
    if (it.mystery === '' || it.mystery === undefined || it.mystery === null || !isNum(it.mystery)) delete out.mystery; else out.mystery = Math.max(0, Math.min(12, Math.round(num(it.mystery))));
    out.noChildren = it.noChildren === true;
    const seats = Array.isArray(it.seats) ? it.seats.filter((s) => s && isNum(s.x) && isNum(s.y) && isNum(s.s)).map((s) => ({ x: num(s.x), y: num(s.y), s: num(s.s) })) : [];
    out.seats = seats.length ? seats : (defaultContent.vehicles.find((v) => v.art === out.art)?.seats || defaultContent.vehicles[1].seats);
    return { item: out };
  }
  if (list === 'investments') {
    if (!str(it.name)) return { error: 'Een belegging heeft een naam nodig.' };
    const cost = Math.round(num(it.cost, 0));
    if (cost <= 0) return { error: 'De inleg moet groter dan 0 zijn.' };
    const out = { ...it, name: str(it.name), emoji: str(it.emoji) || '📈', description: str(it.description), cost };
    if (Array.isArray(it.wheel) && it.wheel.length) {
      out.wheel = it.wheel.filter((b) => isNum(b.from) && isNum(b.to) && isNum(b.multiplier)).map((b) => ({ from: num(b.from), to: num(b.to), multiplier: num(b.multiplier) }));
      delete out.value;
      if (!out.wheel.length) return { error: 'Het rad heeft minstens één geldige regel nodig.' };
    } else { out.value = Math.max(0, Math.round(num(it.value, cost))); delete out.wheel; }
    return { item: out };
  }
  return { error: 'Onbekende lijst.' };
}

export const emptyOverrides = () => ({ version: 1, lists: Object.fromEntries(Object.keys(LISTS).map((k) => [k, { upsert: [], removed: [] }])), rules: {} });

export function normalizeOverrides(raw) {
  const out = emptyOverrides();
  if (!raw || typeof raw !== 'object') return out;
  Object.keys(LISTS).forEach((l) => {
    const src = raw.lists?.[l];
    if (!src) return;
    out.lists[l].upsert = (Array.isArray(src.upsert) ? src.upsert : []).filter((x) => x && typeof x === 'object');
    out.lists[l].removed = (Array.isArray(src.removed) ? src.removed : []).filter((x) => typeof x === 'string' || typeof x === 'number');
  });
  out.rules = raw.rules && typeof raw.rules === 'object' ? raw.rules : {};
  return out;
}

/** Past alleen bekende velden toe, met hetzelfde type als de standaardwaarde. */
function mergeKnown(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  if (!over || typeof over !== 'object') return out;
  Object.keys(over).forEach((k) => {
    if (!(k in base)) return;
    const b = base[k];
    const o = over[k];
    if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = mergeKnown(b, o);
    else if (Array.isArray(b)) { if (Array.isArray(o) && o.every((x) => Number.isFinite(Number(x))) && o.length) out[k] = o.map(Number); }
    else if (typeof b === 'number') { if (isNum(o) && o !== '' && o !== null) out[k] = Number(o); }
    else if (typeof b === 'boolean') { if (typeof o === 'boolean') out[k] = o; }
  });
  return out;
}

export function mergeContent(overridesRaw) {
  const ov = normalizeOverrides(overridesRaw);
  const content = {};
  Object.entries(LISTS).forEach(([list, { key }]) => {
    const removed = new Set(ov.lists[list].removed.map(String));
    let items = structuredClone(defaultContent[list]).filter((it) => !removed.has(String(it[key])));
    ov.lists[list].upsert.forEach((raw) => {
      const res = sanitizeItem(list, raw);
      if (!res.item) { console.warn(`Levenspech: ${list}-item overgeslagen:`, res.error); return; }
      const i = items.findIndex((it) => String(it[key]) === String(res.item[key]));
      if (i >= 0) items[i] = res.item; else items.push(res.item);
    });
    content[list] = items;
  });
  content.gameRules = mergeKnown(defaultContent.gameRules, ov.rules);
  content.mystery = structuredClone(defaultContent.mystery);
  content.duels = structuredClone(defaultContent.duels);
  return content;
}

export const defaultsOnly = () => mergeContent(null);

// ---------------------------------------------------------------
// Opslag (Worker als die is ingesteld, anders localStorage) — alleen voor ingelogde gebruikers
// ---------------------------------------------------------------
export function createContentStore({ workerUrl, getToken, isLoggedIn }) {
  const remote = Boolean(workerUrl) && !workerUrl.includes('YOUR-SUBDOMAIN');
  const listeners = new Set();
  let overrides = emptyOverrides();
  let content = defaultsOnly();
  let active = false;

  const apply = () => {
    active = isLoggedIn();
    content = active ? mergeContent(overrides) : defaultsOnly();
    listeners.forEach((fn) => fn(content));
  };

  const readLocal = () => { try { return normalizeOverrides(JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null')); } catch { return emptyOverrides(); } };

  return {
    remote,
    get content() { return content; },
    get overrides() { return overrides; },
    get active() { return active; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** (Her)laadt de aanpassingen; uitgelogd = standaard-inhoud. */
    async load() {
      if (!isLoggedIn()) { overrides = emptyOverrides(); apply(); return; }
      overrides = readLocal(); // meteen iets tonen, daarna eventueel vervangen door de Worker
      if (remote) {
        try {
          const res = await fetch(`${workerUrl}/content`, { headers: { Authorization: `Bearer ${getToken()}` } });
          if (res.ok) {
            const data = await res.json();
            if (data.overrides) { overrides = normalizeOverrides(data.overrides); try { localStorage.setItem(LOCAL_KEY, JSON.stringify(overrides)); } catch { /* vol */ } }
          }
        } catch (err) { console.warn('Levenspech: inhoud ophalen mislukt, lokale kopie gebruikt', err); }
      }
      apply();
    },
    async save(next) {
      const clean = normalizeOverrides(next);
      if (remote) {
        const res = await fetch(`${workerUrl}/content`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify({ overrides: clean }) });
        if (!res.ok) throw new Error(`Opslaan mislukt (HTTP ${res.status})`);
      }
      try { localStorage.setItem(LOCAL_KEY, JSON.stringify(clean)); } catch (err) { if (!remote) throw new Error('Opslaan mislukt: de browser-opslag zit vol.'); }
      overrides = clean;
      apply();
    },
    refreshAuth: apply,
  };
}
