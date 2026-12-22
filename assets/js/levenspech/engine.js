// =================================================================
// LEVENSPECH — SPELMOTOR (regels, zonder scherm)
// -----------------------------------------------------------------
// Alles wat de regels bepalen staat hier als gewone functies op een
// "state"-object (JSON, dus eenvoudig op te slaan). Geen DOM, geen
// animaties: flow.js verbindt dit met het scherm.
//
// `env` = { content, layout, statics, rng }
//   content  careers, lifeCards, houses, vehicles, money, investments, gameRules (zie config/ + content.js)
//   layout   uitkomst van geometry.js layoutBoard()
//   statics  partnerPresets, childNames, spaceTypes, ...
//   rng      () => getal 0..1 (Math.random, of een vaste reeks in tests)
//
// Geldwijzigingen lopen ALTIJD via credit() / pay() / transfer(), die ook
// het overzicht per speler (stats + tx) bijhouden.
// =================================================================

import { sumPerks, cleanPerks } from './perks.js';

export const MAX_FAMILY = 6;
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

/** Kleine vaste random-reeks (voor tests en simulaties). */
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const newId = (rng) => `${Math.floor(rng() * 1e9).toString(36)}${Date.now().toString(36)}`;
const rules = (env) => env.content.gameRules;
export const spaceOf = (env, id) => env.layout.byId.get(id);
/** Een vakje waar je wel stopt (of kiest), maar waarna de stappen die je nog had gewoon doorlopen: een splitsing en de autohandel (spaceTypes.carryOn). */
export const isCarryOn = (env, space) => Boolean(space && env.statics.spaceTypes[space.type]?.carryOn);
/** Een stopvakje (kerk, carrière, pensioen, ...). Het verplichte huis stopt je alleen zolang je nog geen huis hebt: alleen bij het EERSTE huis moet je stoppen. */
export const isStop = (env, space, p = null) => Boolean(space && ((space.stop && !(p?.house && space.type === 'house')) || env.statics.spaceTypes[space.type]?.stop));

// ---------------------------------------------------------------
// Opzoeken met terugval op de "snapshot" in de speler
// (verwijder je later een carrière/huis/auto uit de config, dan blijft een lopend spel gewoon werken)
// ---------------------------------------------------------------
export const careerDef = (env, p) => (p.career ? env.content.careers.find((c) => c.id === p.career.id) || p.career : null);
export const houseDef = (env, p) => (p.house ? env.content.houses.find((h) => h.id === p.house.id) || p.house : null);
export const vehicleDef = (env, p) => env.content.vehicles.find((v) => v.id === p.vehicle?.id) || p.vehicle;

const snap = (d, keys) => Object.fromEntries(keys.map((k) => [k, d[k]]).filter(([, v]) => v !== undefined));
const careerSnap = (c) => ({ ...snap(c, ['id', 'name', 'emoji', 'description', 'salary', 'color', 'image']), perks: cleanPerks(c.perks) });
const houseSnap = (h) => ({ ...snap(h, ['id', 'name', 'emoji', 'description', 'price', 'resale', 'art', 'image']), perks: cleanPerks(h.perks) });
const vehicleSnap = (v) => ({ ...snap(v, ['id', 'name', 'emoji', 'description', 'price', 'resale', 'art', 'capacity', 'seats', 'image']), perks: cleanPerks(v.perks) });

export const houseValue = (env, h) => (h ? Math.round(h.resale ?? h.price * rules(env).market.defaultResaleRate) : 0);
export const vehicleValue = (env, v) => (v ? Math.round(v.resale ?? v.price * rules(env).market.vehicleResaleRate) : 0);

export function playerPerks(env, p) {
  return [...cleanPerks(careerDef(env, p)?.perks), ...cleanPerks(houseDef(env, p)?.perks), ...cleanPerks(vehicleDef(env, p)?.perks)];
}
/** Rondt een bedrag af op een veelvoud van gameRules.moneyStep (standaard € 5.000). */
export function roundMoney(env, x) {
  const step = Number(rules(env).moneyStep) || 0;
  return step > 0 ? Math.round(x / step) * step : Math.round(x);
}

/** Tekst van een kaart met de echte waarden erin: {bedrag}, {raise}, {multiplier}, {amount}, {step}, {fireMessage}. Losse regels als
 *  "Betaal € 7.500." uit oudere kaarten worden weggehaald: het bedrag staat los op de kaart en kan dus nooit afwijken.
 *  {fireMessage} = het ontslagbericht van het beroep van `player` (alleen nodig op een ontslagkaart). */
export function cardText(card, env = null, player = null) {
  const eurs = (n) => `€\u00A0${Math.abs(Math.round(Number(n) || 0)).toLocaleString('nl-NL')}`;
  const e = card.effect || {};
  const step = env ? rules(env).moneyStep : 5000;
  return String(card.description || '')
    .replace(/\n?\s*(?:Betaal|Ontvang)\s+€\s*[\d.,]+\.?\s*$/i, '')
    .replace(/\{bedrag\}/g, eurs(card.money))
    .replace(/\{raise\}/g, eurs(e.raise))
    .replace(/\{multiplier\}/g, eurs(e.multiplier))
    .replace(/\{amount\}/g, eurs(e.amount))
    .replace(/\{step\}/g, eurs(step))
    .replace(/\{fireMessage\}/g, player?.career ? fireMessageOf(env, player) : 'Je baan is helaas verleden tijd.')
    .trim();
}

export const familySize = (p) => 1 + (p.partner ? 1 : 0) + p.children.length;
export const vehicleCapacity = (env, p) => Math.min(MAX_FAMILY, Number(vehicleDef(env, p)?.capacity) || MAX_FAMILY);

// ---------------------------------------------------------------
// Spel aanmaken
// ---------------------------------------------------------------
const STAT_KEYS = ['income', 'reward', 'expense', 'penalty', 'house', 'other'];

export function createGame(env, setups) {
  const r = rules(env);
  const startVehicle = env.content.vehicles.find((v) => v.id === env.statics.playerDefaults.startVehicle) || env.content.vehicles[0];
  const players = setups.map((s, i) => {
    const vehicle = env.content.vehicles.find((v) => v.id === s.vehicleId) || startVehicle;
    const path = s.path === 'work' ? 'work' : 'student';
    const sp = r.startPaths[path] || {};
    // Startlening van de bank (student): het geld staat meteen op je rekening en telt als lening (aflossen aan het eind).
    // Dit staat bewust niet in `stats`/`tx`: het is de beginstand, geen gebeurtenis tijdens het spel.
    const startLoan = Math.max(0, Math.round(Number(sp.loan) || 0));
    const loanUnit = Number(r.loan?.unit) > 0 ? Number(r.loan.unit) : startLoan;
    const startLoans = startLoan > 0 ? Math.max(1, Math.round(startLoan / loanUnit)) : 0;
    const ownMoney = Number.isFinite(s.startMoney) ? s.startMoney : (sp.money ?? 0);
    return {
      id: `p${i + 1}`,
      name: String(s.name || `Speler ${i + 1}`).slice(0, 20),
      color: s.color,
      avatar: { ...s.avatar },
      path,
      money: ownMoney + startLoan,
      notes: {},             // de biljetten (zie "Biljetten" hieronder); wordt hieronder gevuld
      startLoan,
      pos: env.layout.startIds?.[path] || env.layout.startId,
      trail: [],
      chosen: null,
      career: null,
      careerHistory: [],     // alle beroepen in volgorde van de tijd: [{ id, name, emoji }]
      raise: 0,
      partner: null,
      married: false,
      children: [],
      vehicle: vehicleSnap(vehicle),
      house: null,
      investments: [],
      loans: startLoans,
      retired: false,
      retireRank: null,
      retireBonus: 0,
      skip: 0,
      mystery: 0,            // aantal onbekende kaarten (pas aan het eind onthuld)
      mysteryResults: [],    // [{ amount, title, text }] na het onthullen
      mysteryTotal: 0,
      insurance: { house: false, vehicle: false },
      stats: Object.fromEntries(STAT_KEYS.map((k) => [k, 0])),
      tx: [],
    };
  });
  const state = { v: 2, current: 0, round: 1, turns: 0, players, recent: [], numbers: {}, retiredCount: 0, finished: false, log: [], denoms: [...env.content.money.map((m) => m.value)].filter((v) => v > 0).sort((a, b) => b - a) };
  // startgeld in biljetten: de grootste biljetten eerst (150.000 = 100.000 + 50.000); daarna blijven de biljetten zoals ze binnenkomen
  state.players.forEach((p) => { p.notes = {}; ensureNotes(state, p); });
  return state;
}

export const activePlayers = (state) => state.players.filter((p) => !p.retired);
export const currentPlayer = (state) => state.players[state.current];

// ---------------------------------------------------------------
// Geld
// ---------------------------------------------------------------
function record(state, p, amount, category, label) {
  const cat = STAT_KEYS.includes(category) ? category : 'other';
  p.stats[cat] += amount;
  p.tx.push({ n: state.turns, amount, category: cat, label });
  if (p.tx.length > 80) p.tx.shift();
}

// ---------------------------------------------------------------
// Biljetten (de "portemonnee")
// Elke speler heeft echte biljetten (p.notes = { '50000': 2, ... }). Krijg je geld, dan komen precies de biljetten van dat
// bedrag erbij (55.000 = 1 × 50.000 + 1 × 5.000): er wordt NIETS samengevoegd of omgewisseld naar grotere biljetten.
// Betaal je, dan geef je biljetten weg (liefst precies het bedrag) en krijg je zo nodig wisselgeld terug.
// p.money blijft het saldo; een bedrag onder het kleinste biljet (bv. € 500) is losse "kleingeld" en staat niet in p.notes.
// ---------------------------------------------------------------
const DEFAULT_DENOMS = [100000, 50000, 20000, 10000, 5000];
const denomsOf = (state) => (Array.isArray(state?.denoms) && state.denoms.length ? state.denoms : DEFAULT_DENOMS);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/** Een bedrag in biljetten van groot naar klein (alleen voor het bedrag dat NIEUW binnenkomt of als wisselgeld). */
function greedyNotes(amount, denoms) {
  let rest = Math.max(0, Math.round(amount));
  const out = {};
  denoms.forEach((d) => { const n = Math.floor(rest / d); if (n > 0) { out[d] = n; rest -= n * d; } });
  return out;
}
export const notesSum = (p) => Object.entries(p.notes || {}).reduce((n, [v, c]) => n + Number(v) * c, 0);

/** Zorgt dat p.notes klopt met p.money (bij een nieuw spel, een oud bewaard spel of een aangepast saldo): anders eenmalig opnieuw opbouwen. */
export function ensureNotes(state, p) {
  const denoms = denomsOf(state);
  const small = Math.min(...denoms);
  const sum = notesSum(p);
  if (!p.notes || typeof p.notes !== 'object' || sum > Math.max(0, p.money) || Math.max(0, p.money) - sum >= small) p.notes = greedyNotes(p.money, denoms);
  return p.notes;
}
function notesAdd(state, p, amount) {
  ensureNotes(state, p);
  Object.entries(greedyNotes(amount, denomsOf(state))).forEach(([v, c]) => { p.notes[v] = (p.notes[v] || 0) + c; });
}
/** Betaalt `amount` uit de biljetten (p.money is op dat moment nog NIET verlaagd). Eerst losse kleingeld, dan de biljetten waarmee het bedrag
 *  precies kan; kan dat niet, dan de biljetten met de kleinste overschrijding, en het verschil komt als wisselgeld (grootste biljetten eerst) terug. */
function notesTake(state, p, amount) {
  ensureNotes(state, p);
  const denoms = denomsOf(state);
  const rest = p.money - notesSum(p);
  const need = amount - Math.min(Math.max(0, rest), amount);
  if (need <= 0) return;
  const unit = denoms.reduce((g, d) => gcd(g, d), 0) || 1;
  const bills = Object.entries(p.notes).flatMap(([v, c]) => Array.from({ length: c }, () => Number(v))).sort((a, b) => b - a);
  const target = Math.ceil(need / unit);
  const cap = target + Math.max(...denoms) / unit;
  // dp[i][s] = minimaal aantal biljetten uit de eerste i biljetten voor precies s × unit
  const INF = 1e9;
  const dp = [Array(cap + 1).fill(INF)];
  dp[0][0] = 0;
  bills.forEach((b, i) => {
    const w = b / unit;
    const next = dp[i].slice();
    for (let s = w; s <= cap; s += 1) if (dp[i][s - w] + 1 < next[s]) next[s] = dp[i][s - w] + 1;
    dp.push(next);
  });
  let best = -1;
  for (let s = target; s <= cap; s += 1) if (dp[bills.length][s] < INF) { best = s; break; }
  if (best < 0) { p.notes = greedyNotes(p.money - amount, denoms); return; } // kan niet: nooit blijven hangen
  let s = best;
  for (let i = bills.length; i > 0; i -= 1) {
    if (dp[i][s] !== dp[i - 1][s]) { const w = bills[i - 1] / unit; p.notes[bills[i - 1]] -= 1; s -= w; }
  }
  Object.keys(p.notes).forEach((k) => { if (p.notes[k] <= 0) delete p.notes[k]; });
  const change = best * unit - need;
  if (change > 0) Object.entries(greedyNotes(change, denoms)).forEach(([v, c]) => { p.notes[v] = (p.notes[v] || 0) + c; });
}
/** De biljetten van een speler, groot naar klein: [{ value, count }] (voor het scherm). */
export function notesOf(state, p) {
  ensureNotes(state, p);
  return Object.entries(p.notes).map(([v, c]) => ({ value: Number(v), count: c })).filter((x) => x.count > 0).sort((a, b) => b.value - a.value);
}

/** Geld erbij. category: income | reward | other | ... De biljetten van dit bedrag komen er gewoon bij (niets wordt omgewisseld). */
export function credit(state, p, amount, category, label) {
  const a = Math.round(amount);
  if (!a) return 0;
  ensureNotes(state, p);
  if (a > 0) notesAdd(state, p, a); else notesTake(state, p, -a);
  p.money += a;
  record(state, p, a, category, label);
  return a;
}

export const canAfford = (p, amount) => p.money >= amount;

/**
 * Betaalt `amount`. Verplicht (standaard): is er te weinig geld en staan leningen aan,
 * dan leent de bank per `loan.unit` tot het kan. Niet-verplicht en te weinig geld = { ok:false }.
 */
export function pay(env, state, p, amount, category, label, { mandatory = true } = {}) {
  const a = Math.round(amount);
  const out = { ok: true, paid: a, loans: 0 };
  if (a <= 0) return { ...out, paid: 0 };
  ensureNotes(state, p);
  if (p.money < a) {
    const loan = rules(env).loan;
    if (!mandatory) return { ok: false, paid: 0, loans: 0, short: a - p.money };
    if (loan.enabled && loan.unit > 0) {
      while (p.money < a) {
        notesAdd(state, p, loan.unit);
        p.money += loan.unit;
        p.loans += 1;
        out.loans += 1;
        record(state, p, loan.unit, 'other', 'Lening van de bank');
      }
    }
  }
  notesTake(state, p, a);
  p.money -= a;
  record(state, p, -a, category, label);
  return out;
}

/** Overboeken van de ene speler naar de andere. Betaler leent zo nodig (verplicht). */
export function transfer(env, state, from, to, amount, label) {
  const res = pay(env, state, from, amount, 'penalty', label, { mandatory: true });
  credit(state, to, amount, 'reward', label);
  return res;
}

/**
 * Past perks toe op een bedrag uit een kaart/gebeurtenis/vakje.
 * source 'card' = winst +boost, kosten −korting; 'space' = alleen kosten −korting.
 */
export function previewMoney(env, p, amount, source = 'card', damage = null) {
  const perks = playerPerks(env, p);
  let a = amount;
  let note = '';
  if (amount < 0 && damage && p.insurance?.[damage]) {
    const cov = rules(env).insurance.coverage;
    return { amount: roundMoney(env, amount * (1 - cov)), original: amount, note: `Je verzekering vergoedt ${Math.round(cov * 100)}% van de schade`, insured: true };
  }
  if (amount > 0 && source === 'card') {
    const pct = sumPerks(perks, 'cardIncomeBoost', 'pct');
    if (pct) { a = amount * (1 + pct / 100); note = `+${pct}% door je voordeel`; }
  } else if (amount < 0 && (source === 'card' || source === 'space')) {
    const pct = Math.min(90, sumPerks(perks, 'expenseDiscount', 'pct'));
    if (pct) { a = amount * (1 - pct / 100); note = `${pct}% korting door je voordeel`; }
  }
  return { amount: a === amount ? amount : roundMoney(env, a), original: amount, note };
}

// ---------------------------------------------------------------
// Salaris, carrière
// ---------------------------------------------------------------
export function salaryOf(env, p) {
  const c = careerDef(env, p);
  const base = c ? Number(c.salary) + p.raise : rules(env).unemployedIncome;
  return Math.max(0, base + sumPerks(playerPerks(env, p), 'paydayExtra', 'amount'));
}

export function collectPayday(env, state, p) {
  const amount = salaryOf(env, p);
  credit(state, p, amount, 'income', p.career ? `Salaris (${p.career.name})` : 'Zakgeld');
  return amount;
}

export function careerOptions(env, p, filter = 'any', count, state = null) {
  const r = rules(env);
  const n = count || r.career.choices;
  const sorted = [...env.content.careers].sort((x, y) => y.salary - x.salary);
  // werkenden krijgen de best betaalde banen nooit aangeboden
  const top = new Set(sorted.slice(0, r.startPaths[p.path]?.excludeTopCareers || 0).map((c) => c.id));
  let pool = env.content.careers.filter((c) => !top.has(c.id) && (filter === 'any' || c.requires === 'any' || c.requires === filter));
  if (p.career) pool = pool.filter((c) => c.id !== p.career.id);
  // een baan die een ander speler al heeft wordt niet aangeboden (gameRules.career.unique)
  if ((r.career.unique ?? true) && state) {
    const taken = new Set(state.players.filter((x) => x.id !== p.id && x.career).map((x) => x.career.id));
    pool = pool.filter((c) => !taken.has(c.id));
  }
  // studenten: hogere salarissen hebben een grotere kans (gewicht = (salaris / laagste salaris) ^ macht)
  const power = p.path === 'student' ? r.career.studentWeightPower : 0;
  const minSalary = Math.max(1, Math.min(...env.content.careers.map((c) => c.salary)));
  const out = [];
  while (out.length < n && pool.length) {
    const weights = pool.map((c) => Math.pow(Math.max(c.salary, 1) / minSalary, power));
    let roll = env.rng() * weights.reduce((x, y) => x + y, 0);
    let idx = pool.length - 1;
    for (let i = 0; i < pool.length; i += 1) { roll -= weights[i]; if (roll <= 0) { idx = i; break; } }
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

/** Houdt de loopbaan bij (voor het overzicht aan het eind): elk beroep dat je krijgt komt achteraan de tijdlijn. */
function logCareer(p, c) {
  if (!c) return;
  if (!Array.isArray(p.careerHistory)) p.careerHistory = [];
  p.careerHistory.push({ id: c.id, name: c.name, emoji: c.emoji || '' });
}
/** Alle beroepen van een speler in volgorde van de tijd (ook bij een oud bewaard spel: dan in elk geval het huidige beroep). */
export function careerTimeline(p) {
  const h = Array.isArray(p.careerHistory) ? p.careerHistory : [];
  if (h.length) return h;
  return p.career ? [{ id: p.career.id, name: p.career.name, emoji: p.career.emoji || '' }] : [];
}

export function chooseCareer(env, state, p, careerId) {
  const c = env.content.careers.find((x) => x.id === careerId);
  if (!c) return { ok: false, reason: 'Onbekende carrière.' };
  if (!(p.careerHistory || []).length && p.career) logCareer(p, p.career); // oud bewaard spel: begin de tijdlijn met het beroep dat je al had
  p.career = careerSnap(c);
  logCareer(p, p.career);
  if (c.bonus) credit(state, p, c.bonus, 'reward', `Startbonus ${c.name}`);
  const studyCost = Math.max(0, Math.round(Number(c.studyCost) || 0));
  if (studyCost) pay(env, state, p, studyCost, 'expense', `Opleiding ${c.name}`);
  return { ok: true, career: c, bonus: c.bonus || 0, studyCost };
}

export function promote(state, p, raise) {
  p.raise += raise;
  return p.raise;
}

// ---------------------------------------------------------------
// Partner, bruiloft, kinderen
// ---------------------------------------------------------------
export function partnerOptions(env, p) {
  const perGender = Math.max(1, Math.ceil(rules(env).partner.choices / 2));
  const out = [];
  ['f', 'm'].forEach((g) => {
    const pool = env.statics.partnerPresets.filter((x) => x.gender === g && x.id !== p.partner?.id);
    for (let i = 0; i < perGender && pool.length; i += 1) out.push(pool.splice(Math.floor(env.rng() * pool.length), 1)[0]);
  });
  return out.sort(() => env.rng() - 0.5);
}

export function setPartner(p, preset, env = null) {
  p.partner = { id: preset.id, gender: preset.gender, name: preset.name, skin: preset.skin, hair: preset.hair, hairStyle: preset.hairStyle, accessory: preset.accessory, tagline: preset.tagline };
  p.married = false;
  p.partnersMet = (p.partnersMet || 0) + 1;
  return p.partner;
}

/** Een nieuwe partner (ook na een break-up) levert een onbekende kaart op; de eerdere kaarten behoud je. */
export function partnerMystery(env, p) { return addMystery(p, rules(env).mystery.partner ?? 1); }

/** Partners waaruit je kunt kiezen als je het uitmaakt (niet de huidige). */
export function breakUp(p) { const old = p.partner; p.partner = null; p.married = false; return old; }

/** Het ontslagbericht van het beroep van deze speler. Elk beroep heeft zijn eigen grappige bericht (fireMessage), bv.
 *  "Je was een piloot, maar je zette de automatische piloot aan en viel in slaap." Zonder dat valt het terug op een zin met de reden. */
export function fireMessageOf(env, p) {
  const def = env ? careerDef(env, p) : p.career;
  const name = def?.name || p.career?.name || 'werknemer';
  const reason = def?.fireReason || 'bezuinigingen op kantoor';
  return def?.fireMessage || `Je was een ${name.toLowerCase()}, maar je bent ontslagen vanwege ${reason}.`;
}

/** Ontslag: je verliest je baan en je promoties. Geeft het beroep en de reden terug. (De tekst staat al op de ontslagkaart zelf.) */
export function fire(env, state, p) {
  const def = careerDef(env, p);
  const name = def?.name || p.career?.name || 'werknemer';
  const reason = def?.fireReason || 'bezuinigingen op kantoor';
  const message = fireMessageOf(env, p);
  const out = { career: p.career, name, reason, message };
  p.career = null;
  p.raise = 0;
  return out;
}

/** Twee spelers ruilen van beroep (promoties blijven bij de persoon). Geeft per speler het oude en het nieuwe beroep terug. */
export function swapCareers(env, state, a, b) {
  const oldA = a.career;
  const oldB = b.career;
  [[a, oldA], [b, oldB]].forEach(([x, old]) => { if (!(x.careerHistory || []).length && old) logCareer(x, old); });
  a.career = oldB;
  b.career = oldA;
  logCareer(a, a.career);
  logCareer(b, b.career);
  return { a: a.career, b: b.career, before: { a: oldA, b: oldB } };
}

/** Het salaris per uitbetaling dat speler `p` zou hebben met dit beroep (promoties en voordelen van huis en voertuig tellen mee). */
export function salaryWithCareer(env, p, career) {
  const perks = [...cleanPerks(career?.perks), ...cleanPerks(houseDef(env, p)?.perks), ...cleanPerks(vehicleDef(env, p)?.perks)];
  const base = career ? Number(career.salary) + p.raise : rules(env).unemployedIncome;
  return Math.max(0, base + sumPerks(perks, 'paydayExtra', 'amount'));
}

export const canMarry = (p) => Boolean(p.partner) && !p.married;

export function marry(env, state, p) {
  if (!canMarry(p)) return { ok: false };
  const w = rules(env).wedding;
  const cost = pay(env, state, p, w.cost, 'other', 'Bruiloft');
  const gifts = [];
  const guests = activePlayers(state).filter((g) => g.id !== p.id);
  if (guests.length) {
    guests.forEach((g) => {
      const res = transfer(env, state, g, p, w.giftPerGuest, `Bruiloftscadeau voor ${p.name}`);
      gifts.push({ from: g.name, amount: w.giftPerGuest, loans: res.loans });
    });
  } else if (w.giftFromBank) {
    credit(state, p, w.giftFromBank, 'reward', 'Bruiloftscadeaus');
    gifts.push({ from: 'Familie en vrienden', amount: w.giftFromBank, loans: 0 });
  }
  p.married = true;
  const mys = addMystery(p, rules(env).mystery.wedding);
  return { ok: true, mystery: mys, cost: w.cost, loans: cost.loans, gifts };
}

// Jongetjes krijgen een stoer kapsel (kort, krullen of een hanenkam), meisjes een vrouwelijk kapsel (lang, knotje of krullen).
const CHILD_HAIR_STYLES = { m: ['short', 'curly', 'mohawk'], f: ['long', 'bun', 'curly'] };
const CHILD_ACCESSORIES = { m: ['none', 'none', 'cap'], f: ['none', 'headband', 'headband'] };
export const childWord = (c) => (c?.gender === 'f' ? 'meisje' : 'jongetje');

/**
 * Een nieuw kind: huidskleur van de ene ouder, haarkleur van de andere. Naam is nooit dubbel in het gezin.
 * `sibling` = de tweelingbroer/-zus: bij een twee-eiige tweeling lijken de twee kinderen juist NIET op elkaar
 * (ander haar, ander kapsel, andere naam) en kunnen ze zelfs een andere huidskleur hebben.
 */
function makeChild(env, p, sibling = null) {
  const rng = env.rng;
  const parents = [p.avatar, p.partner].filter(Boolean);
  const from = pick(rng, parents);
  const other = pick(rng, parents);
  const gender = rng() < 0.5 ? 'm' : 'f';
  const taken = new Set([...p.children.map((c) => c.name), sibling?.name].filter(Boolean));
  const pool = env.statics.childNamesByGender?.[gender] || env.statics.childNames;
  const names = pool.filter((n) => !taken.has(n));
  let hair = other.hair;
  let hairStyle = pick(rng, CHILD_HAIR_STYLES[gender]);
  let skin = from.skin;
  if (sibling) {
    const otherHairs = parents.map((x) => x.hair).filter((h) => h && h !== sibling.hair);
    hair = otherHairs.length ? pick(rng, otherHairs) : pick(rng, (env.statics.appearanceOptions?.hairColors || [hair]).filter((h) => h !== sibling.hair));
    const styles = CHILD_HAIR_STYLES[gender].filter((x) => x !== sibling.hairStyle);
    hairStyle = pick(rng, styles.length ? styles : CHILD_HAIR_STYLES[gender]);
    const otherSkins = parents.map((x) => x.skin).filter((x) => x && x !== sibling.skin);
    if (otherSkins.length) skin = pick(rng, otherSkins);
  }
  return {
    id: newId(rng),
    name: pick(rng, names.length ? names : pool),
    gender,
    skin,
    hair,
    hairStyle,
    accessory: pick(rng, CHILD_ACCESSORIES[gender]),
    ...(sibling ? { twin: true } : {}),
  };
}

/** Een naam voor een kindje: maximaal 15 tekens, alleen letters, cijfers, spatie, streepje en apostrof. Leeg = null (dan blijft het voorstel staan). */
export const CHILD_NAME_MAX = 15;
export function cleanChildName(raw) {
  const t = String(raw ?? '').replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, CHILD_NAME_MAX).trim();
  return t || null;
}

/** Hoeveel kinderen mogen er nog bij (maximum van de regels én de plekken in het voertuig)? */
export function childRoom(env, p) {
  const byRule = rules(env).baby.maxChildren - p.children.length;
  const noKids = Boolean(vehicleDef(env, p)?.noChildren);
  const byCar = noKids ? 0 : vehicleCapacity(env, p) - familySize(p);
  return { noKids, byRule, byCar, room: Math.max(0, Math.min(byRule, byCar, MAX_FAMILY - familySize(p))) };
}

/**
 * Bij een gewone gezinsuitbreiding (1 kindje) is er een kleine kans op een twee-eiige tweeling (gameRules.baby.twinChance),
 * maar alleen als er plek is voor twee kinderen. Geeft het aantal kinderen terug dat er nu bij komt.
 */
export function rollTwins(env, p, count = 1) {
  const chance = Number(rules(env).baby.twinChance) || 0;
  if (count !== 1 || chance <= 0) return count;
  if (childRoom(env, p).room < 2) return count;
  return env.rng() < chance ? 2 : 1;
}

export function addChildren(env, state, p, count = 1) {
  const baby = rules(env).baby;
  const room = childRoom(env, p);
  const n = Math.min(count, room.room);
  const added = [];
  for (let i = 0; i < n; i += 1) {
    const c = makeChild(env, p, n === 2 && i === 1 ? added[0] : null);
    if (n === 2 && i === 0) c.twin = true;
    p.children.push(c);
    added.push(c);
    addMystery(p, rules(env).mystery.child);
    if (baby.gift) credit(state, p, baby.gift, 'reward', `Kraamcadeau voor ${c.name}`);
    const fam = sumPerks(playerPerks(env, p), 'familyBonus', 'amount');
    if (fam) credit(state, p, fam, 'reward', 'Gezinsbonus');
  }
  let fullBonus = 0;
  if (n === 0 && room.byRule <= 0 && baby.fullFamilyBonus) {
    fullBonus = baby.fullFamilyBonus;
    credit(state, p, fullBonus, 'reward', 'Gezin is compleet');
  }
  return { added, blocked: count - n, blockedByCar: room.byRule > 0 && room.byCar <= 0, fullBonus };
}

// ---------------------------------------------------------------
// Huizen, voertuigen, beleggingen
// ---------------------------------------------------------------
export function houseOptions(env, p) {
  const disc = Math.min(90, sumPerks(playerPerks(env, p), 'houseDiscount', 'pct'));
  const current = houseValue(env, houseDef(env, p));
  return env.content.houses.map((h) => {
    const price = roundMoney(env, h.price * (1 - disc / 100));
    const net = price - current;
    const owned = p.house?.id === h.id;
    return { house: h, price, discount: disc, tradeIn: current, net, owned, affordable: p.money >= net, reason: owned ? 'Dit huis heb je al.' : p.money < net ? `Je mist nog € ${(net - p.money).toLocaleString('nl-NL')}.` : '' };
  });
}

/** Verplicht een huis kopen: kan de speler het goedkoopste huis niet betalen, dan leent de bank per `loan.unit` tot het kan. */
export function ensureHouseFunds(env, state, p) {
  const opts = houseOptions(env, p).filter((o) => !o.owned);
  if (!opts.length) return 0;
  const need = Math.min(...opts.map((o) => o.net));
  const loan = rules(env).loan;
  let n = 0;
  while (p.money < need && loan.enabled && loan.unit > 0 && n < 30) {
    notesAdd(state, p, loan.unit);
    p.money += loan.unit; p.loans += 1; n += 1;
    record(state, p, loan.unit, 'other', 'Lening van de bank (hypotheek)');
  }
  return n;
}

export function buyHouse(env, state, p, houseId) {
  const opt = houseOptions(env, p).find((o) => o.house.id === houseId);
  if (!opt) return { ok: false, reason: 'Onbekend huis.' };
  if (opt.owned || !opt.affordable) return { ok: false, reason: opt.reason };
  if (opt.net >= 0) pay(env, state, p, opt.net, 'house', `Huis gekocht: ${opt.house.name}`, { mandatory: false });
  else credit(state, p, -opt.net, 'house', `Huis gekocht: ${opt.house.name} (met overwaarde)`);
  // kaarten: het VERSCHIL met je oude huis (naar een groter huis = erbij, naar een kleiner huis = eraf; nooit onder 0)
  const before = houseMystery(env, houseDef(env, p));
  const after = houseMystery(env, opt.house);
  p.house = houseSnap(opt.house);
  const delta = after - before;
  const mystery = delta >= 0 ? addMystery(p, delta) : -Math.min(p.mystery, -delta);
  if (mystery < 0) p.mystery += mystery;
  return { ok: true, house: opt.house, net: opt.net, mystery };
}

/** `extra` = aantal extra plekken dat nodig is (bv. 1 voor een nieuwe partner). */
export function vehicleOptions(env, p, extra = 0) {
  const disc = Math.min(90, sumPerks(playerPerks(env, p), 'vehicleDiscount', 'pct'));
  const current = vehicleValue(env, vehicleDef(env, p));
  return env.content.vehicles.map((v) => {
    const price = roundMoney(env, v.price * (1 - disc / 100));
    const net = price - current;
    const owned = p.vehicle?.id === v.id;
    const fits = Math.min(MAX_FAMILY, Number(v.capacity) || MAX_FAMILY) >= familySize(p) + extra;
    const affordable = p.money >= net;
    let reason = '';
    if (owned) reason = 'Dit voertuig heb je al.';
    else if (!fits) reason = 'Je gezin past er niet in.';
    else if (!affordable) reason = `Je mist nog € ${(net - p.money).toLocaleString('nl-NL')}.`;
    return { vehicle: v, price, discount: disc, tradeIn: current, net, owned, fits, affordable, reason, ok: !reason };
  });
}

export function buyVehicle(env, state, p, vehicleId, extra = 0) {
  const opt = vehicleOptions(env, p, extra).find((o) => o.vehicle.id === vehicleId);
  if (!opt) return { ok: false, reason: 'Onbekend voertuig.' };
  if (!opt.ok) return { ok: false, reason: opt.reason };
  if (opt.net >= 0) pay(env, state, p, opt.net, 'other', `Voertuig: ${opt.vehicle.name}`, { mandatory: false });
  else credit(state, p, -opt.net, 'other', `Voertuig: ${opt.vehicle.name} (inruil)`);
  const previous = p.vehicle;
  p.vehicle = vehicleSnap(opt.vehicle);
  const mystery = addMystery(p, opt.vehicle.mystery ?? rules(env).mystery.vehicle);
  return { ok: true, vehicle: opt.vehicle, previous, net: opt.net, mystery };
}

export function investOptions(env, p) {
  return env.content.investments.map((i) => ({ inv: i, affordable: p.money >= i.cost, reason: p.money >= i.cost ? '' : `Je mist nog € ${(i.cost - p.money).toLocaleString('nl-NL')}.` }));
}

/** `spin` = uitkomst van het rad (alleen nodig voor beleggingen met `wheel`). */
export function buyInvestment(env, state, p, invId, spin) {
  const inv = env.content.investments.find((i) => i.id === invId);
  if (!inv) return { ok: false, reason: 'Onbekende belegging.' };
  if (p.money < inv.cost) return { ok: false, reason: `Je mist nog € ${(inv.cost - p.money).toLocaleString('nl-NL')}.` };
  let value = inv.value ?? inv.cost;
  let multiplier = null;
  if (inv.wheel) {
    const band = inv.wheel.find((b) => spin >= b.from && spin <= b.to);
    multiplier = band ? band.multiplier : 1;
    value = Math.round(inv.cost * multiplier);
  }
  pay(env, state, p, inv.cost, 'other', `Belegging: ${inv.name}`, { mandatory: false });
  p.investments.push({ id: inv.id, name: inv.name, emoji: inv.emoji, cost: inv.cost, value, spin: spin ?? null });
  return { ok: true, inv, value, multiplier };
}

// ---------------------------------------------------------------
// Kaarten
// ---------------------------------------------------------------
/** Mag deze kaart nu getrokken worden? (Voorkomt onzin: geen tweede partner na het trouwen, geen huisschade zonder huis, ...) */
export function cardEligible(env, p, card) {
  const e = card.effect;
  // wat de kaart nodig heeft (expliciet via `requires`, of vanzelf door het effect)
  const needs = new Set([card.requires, card.damage === 'house' ? 'house' : null].filter(Boolean));
  if (e?.type === 'promotion' || e?.type === 'careerChoice' || e?.type === 'fired') needs.add('career');
  if (e?.type === 'child') needs.add('married');
  if (needs.has('house') && !p.house) return false;
  if (needs.has('career') && !p.career) return false;
  if (needs.has('student') && p.path !== 'student') return false;
  if (needs.has('married') && !p.married) return false;
  if (needs.has('partner') && !p.partner) return false;
  if (needs.has('children') && !p.children.length) return false;
  if (e?.type === 'partnerChoice' && (p.partner || p.married)) return false;
  if (e?.type === 'wedding' && !(p.partner && !p.married)) return false;
  if (e?.type === 'child' && childRoom(env, p).room < 1) return false;
  if (e?.type === 'spinForMoney' && e.sign < 0 && p.money <= 0) return false;
  return true;
}

export function drawCard(env, state, p, stage = 'mid') {
  const all = env.content.lifeCards.filter((c) => (c.weight ?? 1) > 0 && cardEligible(env, p, c));
  const staged = all.filter((c) => !c.stage || c.stage === 'any' || c.stage === stage);
  const cards = staged.length ? staged : all;
  if (!cards.length) return null;
  const pool = cards.filter((c) => !state.recent.includes(c.id));
  const list = pool.length ? pool : cards;
  const total = list.reduce((n, c) => n + (c.weight ?? 1), 0);
  let r = env.rng() * total;
  let chosen = list[list.length - 1];
  for (const c of list) { r -= c.weight ?? 1; if (r <= 0) { chosen = c; break; } }
  state.recent.push(chosen.id);
  if (state.recent.length > Math.min(12, Math.floor(cards.length / 2))) state.recent.shift();
  return chosen;
}

// ---------------------------------------------------------------
// Onbekende kaarten: pas aan het eind onthuld
// ---------------------------------------------------------------
export function addMystery(p, n) {
  const k = Math.max(0, Math.round(n || 0));
  p.mystery += k;
  return k;
}

/** Aantal onbekende (Levensweg-)kaarten voor een huis: eigen waarde, anders 1 per `housePer` van de prijs (naar beneden afgerond). */
export function houseMystery(env, h) {
  if (!h) return 0;
  if (Number.isFinite(h.mystery)) return Math.max(0, h.mystery);
  const per = Number(rules(env).mystery.housePer) || 150000;
  return Math.max(0, Math.floor(h.price / per));
}

/** Draait alle onbekende kaarten van een speler om. Geeft de lijst met uitkomsten terug (en slaat ze op). */
export function revealMystery(env, state, p) {
  const outcomes = env.content.mystery || [];
  const out = [];
  for (let i = 0; i < p.mystery && outcomes.length; i += 1) {
    const total = outcomes.reduce((n, o) => n + o.weight, 0);
    let r = env.rng() * total;
    let o = outcomes[outcomes.length - 1];
    for (const x of outcomes) { r -= x.weight; if (r <= 0) { o = x; break; } }
    out.push({ amount: o.amount, title: o.title, text: o.text });
  }
  p.mysteryResults = out;
  p.mysteryTotal = out.reduce((n, o) => n + o.amount, 0);
  p.mystery = 0;
  return out;
}

// ---------------------------------------------------------------
// Cijfers kopen (optioneel)
// ---------------------------------------------------------------
export const numberOwner = (state, n) => state.players.find((p) => p.id === state.numbers[n]) || null;

export function numberOptions(env, state, p) {
  const { cost } = rules(env).numbers;
  return Array.from({ length: rules(env).wheelMax }, (_, i) => {
    const n = i + 1;
    const owner = numberOwner(state, n);
    return { n, owner, mine: owner?.id === p.id, affordable: p.money >= cost, ok: !owner && p.money >= cost };
  });
}

export function buyNumber(env, state, p, n) {
  const cost = rules(env).numbers.cost;
  if (numberOwner(state, n)) return { ok: false, reason: 'Dit cijfer is al van iemand.' };
  if (p.money < cost) return { ok: false, reason: `Je mist nog € ${(cost - p.money).toLocaleString('nl-NL')}.` };
  pay(env, state, p, cost, 'other', `Cijfer ${n} gekocht`, { mandatory: false });
  state.numbers[n] = p.id;
  return { ok: true, cost };
}

/** Na een worp (niet in een duel): de eigenaar van dat cijfer krijgt de uitbetaling. */
export function numberPayout(env, state, value) {
  const owner = numberOwner(state, value);
  if (!owner) return null;
  const amount = rules(env).numbers.payout;
  credit(state, owner, amount, 'reward', `Cijfer ${value} gedraaid`);
  return { owner, amount };
}

// ---------------------------------------------------------------
// Verzekeringen
// ---------------------------------------------------------------
export function insuranceOptions(env, p) {
  const r = rules(env).insurance;
  const mk = (kind, label, emoji, premium, has) => {
    let reason = '';
    if (p.insurance[kind]) reason = 'Al verzekerd.';
    else if (kind === 'house' && !p.house) reason = 'Je hebt geen huis om te verzekeren.';
    else if (p.money < premium) reason = `Je mist nog € ${(premium - p.money).toLocaleString('nl-NL')}.`;
    return { kind, label, emoji, premium, coverage: r.coverage, owned: p.insurance[kind], reason, ok: !reason, has };
  };
  return [mk('house', 'Huisverzekering', '🏠', r.housePremium), mk('vehicle', 'Voertuigverzekering', '🚗', r.vehiclePremium)];
}

/** Meerdere verzekeringen tegelijk afsluiten (huis en voertuig). Alles of niets: het totaal moet te betalen zijn. */
export function buyInsurances(env, state, p, kinds) {
  const wanted = [...new Set(kinds)];
  const opts = insuranceOptions(env, p);
  const chosen = wanted.map((k) => opts.find((o) => o.kind === k));
  if (!chosen.length || chosen.some((o) => !o || o.owned || (o.kind === 'house' && !p.house))) return { ok: false, reason: 'Niet mogelijk.', bought: [], total: 0 };
  const total = chosen.reduce((n, o) => n + o.premium, 0);
  if (p.money < total) return { ok: false, reason: `Je mist nog € ${(total - p.money).toLocaleString('nl-NL')}.`, bought: [], total };
  chosen.forEach((o) => { pay(env, state, p, o.premium, 'other', o.label, { mandatory: false }); p.insurance[o.kind] = true; });
  return { ok: true, bought: chosen, total };
}

export function buyInsurance(env, state, p, kind) {
  const opt = insuranceOptions(env, p).find((o) => o.kind === kind);
  if (!opt || !opt.ok) return { ok: false, reason: opt?.reason || 'Niet mogelijk.' };
  pay(env, state, p, opt.premium, 'other', opt.label, { mandatory: false });
  p.insurance[kind] = true;
  return { ok: true, opt };
}

// ---------------------------------------------------------------
// Minigame: duel
// ---------------------------------------------------------------
export const duelOpponents = (state, p) => state.players.filter((x) => x.id !== p.id && !x.retired);
/** Omschrijving van een duel, altijd opgebouwd uit de echte bedragen (de titel in de config is alleen een naam). */
export function duelTitle(v) {
  const eurs = (n) => `€\u00A0${Math.round(n).toLocaleString('nl-NL')}`;
  const parts = [];
  if (v.winnerFromBank) parts.push(`de winnaar krijgt ${eurs(v.winnerFromBank)} van de bank`);
  if (v.loserToWinner) parts.push(`de verliezer betaalt de winnaar ${eurs(v.loserToWinner)}`);
  if (v.loserToBank) parts.push(`de verliezer betaalt ${eurs(v.loserToBank)} aan de bank`);
  const t = parts.join(', ');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Hoogste worp wint';
}

export function pickDuel(env) {
  const list = env.content.duels || [];
  return list.length ? list[Math.floor(env.rng() * list.length)] : null;
}
/** Rood/zwart-duel: kleur van de rand bij een getal (oneven rood, even zwart), inzet per deel van de levensweg en de uitkomst. */
export const ringColorOf = (n) => (n % 2 === 1 ? 'red' : 'black');
export const useColorDuel = (env) => env.rng() < (rules(env).colorDuel?.chance ?? 0);
export function colorDuelStake(env, stage) {
  const c = rules(env).colorDuel || {};
  return stage === 'early' ? c.stakeEarly : stage === 'late' ? c.stakeLate : c.stakeMid;
}
/** `challenger` koos `pick` ('red'|'black') en draaide `spin`. De winnaar krijgt `stake` van de verliezer. */
export function resolveColorDuel(env, state, challenger, opp, pick, spin, stake) {
  const color = ringColorOf(spin);
  const [winner, loser] = color === pick ? [challenger, opp] : [opp, challenger];
  transfer(env, state, loser, winner, stake, 'Rood/zwart-duel verloren');
  return { color, winner, loser, stake };
}
/** Past de uitkomst toe. a/b zijn de worpen. Geeft { winner, loser, tie, lines }. */
export function resolveDuel(env, state, variant, playerA, playerB, throwA, throwB) {
  if (throwA === throwB) return { tie: true };
  const [winner, loser] = throwA > throwB ? [playerA, playerB] : [playerB, playerA];
  const lines = [];
  if (variant.winnerFromBank) { credit(state, winner, variant.winnerFromBank, 'reward', 'Duel gewonnen'); lines.push(`${winner.name} krijgt € ${variant.winnerFromBank.toLocaleString('nl-NL')} van de bank`); }
  if (variant.loserToWinner) { transfer(env, state, loser, winner, variant.loserToWinner, 'Duel verloren'); lines.push(`${loser.name} betaalt € ${variant.loserToWinner.toLocaleString('nl-NL')} aan ${winner.name}`); }
  if (variant.loserToBank) { pay(env, state, loser, variant.loserToBank, 'penalty', 'Duel verloren', { mandatory: true }); lines.push(`${loser.name} betaalt € ${variant.loserToBank.toLocaleString('nl-NL')} aan de bank`); }
  return { tie: false, winner, loser, lines };
}

// ---------------------------------------------------------------
// Casino-pensioen
// ---------------------------------------------------------------
export const casinoMaxStake = (env, p) => Math.max(0, Math.min(rules(env).casino.maxStake, p.money));
/** picks = gekozen getallen. Wint als de worp een van de picks is: je inzet terug + nog een keer je inzet + de vaste winstbonus.
 *  Anders ben je je inzet kwijt (plus eventueel gameRules.casino.lossBonus). */
export function resolveCasino(env, state, p, picks, stake, spin) {
  const cfg = rules(env).casino;
  const won = picks.includes(spin);
  const out = { won, stake, spin, gain: 0, bonus: 0 };
  if (won) {
    out.bonus = Number(cfg.winBonus) || 0;
    out.gain = stake + out.bonus; // de inzet zelf krijg je gewoon terug; hierbij komt nog een keer de inzet + de bonus
    if (out.gain) credit(state, p, out.gain, 'reward', 'Casino gewonnen');
  } else {
    out.bonus = Number(cfg.lossBonus) || 0;
    if (stake > 0) pay(env, state, p, stake, 'penalty', 'Casino verloren', { mandatory: true });
    if (out.bonus) credit(state, p, out.bonus, 'reward', 'Casino: troostprijs');
  }
  return out;
}

// ---------------------------------------------------------------
// Bord: lopen, vakjes, acties
// ---------------------------------------------------------------

/** Loopt `steps` vakjes vooruit. Stopt bij een stopvakje (kerk, carrière, pensioen) of het einde. Bij een splitsing en bij de autohandel stop je ook
 *  (om een route te kiezen / een voertuig te kopen), maar de resterende stappen lopen daarna gewoon door (zie flow.js moveForward). */
export function walkForward(env, p, steps) {
  const path = [];
  let pos = p.pos;
  let chosen = p.chosen;
  for (let i = 0; i < steps; i += 1) {
    const here = spaceOf(env, pos);
    if (!here.next.length) break;
    let nextId = here.next[0];
    if (here.next.length > 1) nextId = here.next.includes(chosen) ? chosen : here.next[0];
    path.push(nextId);
    pos = nextId;
    chosen = null;
    const there = spaceOf(env, pos);
    if (isStop(env, there, p) || there.type === 'fork' || isCarryOn(env, there)) break;
  }
  return path;
}

/** Zet de speler op het einde van `path` (bijwerken van spoor en gekozen route). */
export function applyPath(p, path) {
  path.forEach((id) => {
    p.trail.push(p.pos);
    if (p.trail.length > 16) p.trail.shift();
    p.pos = id;
  });
  if (path.length) p.chosen = null;
}

/** Loopt terug langs je eigen spoor, maar nooit in of voorbij een stopvakje. */
export function walkBackward(env, p, steps) {
  const path = [];
  const trail = [...p.trail];
  for (let i = 0; i < steps; i += 1) {
    const prev = trail[trail.length - 1];
    if (!prev || isStop(env, spaceOf(env, prev))) break;
    trail.pop();
    path.push(prev);
  }
  return path;
}

export function applyBackward(p, path) {
  path.forEach(() => { p.pos = p.trail.pop(); });
}

/** Beschrijving (acties) van wat er gebeurt als je op dit vakje landt. */
export function actionsForSpace(env, state, p, space) {
  const t = space.type;
  switch (t) {
    case 'bonus': return [{ type: 'money', amount: space.amount, source: 'space', category: 'reward', title: space.title || 'Geldprijs', text: space.text || '', emoji: '💰' }];
    case 'expense':
      if (space.damage === 'house' && !p.house) return [{ type: 'note', emoji: '🏠', title: space.title || 'Schade', text: 'Je huurt nog: de verhuurder betaalt de schade. Gelukkig!', minor: true }];
      return [{ type: 'money', amount: -space.amount, source: 'space', damage: space.damage || null, category: space.damage ? 'penalty' : 'penalty', title: space.title || 'Onverwachte kosten', text: space.text || '', emoji: space.damage === 'vehicle' ? '🚗' : space.damage === 'house' ? '🏠' : '💸' }];
    case 'education': return [{ type: 'money', amount: -space.amount, source: 'space', category: 'expense', title: space.title || 'Opleiding', text: space.text || '', emoji: '🎓' }];
    case 'card': return [{ type: 'drawCard', stage: space.stage }];
    case 'mystery': return [{ type: 'mystery', count: rules(env).mystery.tile }];
    case 'duel': return [{ type: 'duel', stage: space.stage }];
    // Een nieuwe baan kiezen (niet ruilen): het ontslagbericht van je huidige beroep staat erbij als reden (showFire). `note` = extra zinnetje van dit vakje.
    case 'newjob': return [{ type: 'careerChoice', filter: 'any', mandatory: true, showFire: true, note: space.note, title: 'Nieuwe baan!', text: 'Je moet van baan wisselen. Kies een nieuw beroep (een baan van een andere speler wordt niet aangeboden).' }];
    case 'swapjob': return [{ type: 'swapJob', note: space.note }];
    case 'career': return [{ type: 'careerChoice', filter: space.filter || 'any', mandatory: space.mandatory !== false, title: space.title, text: space.text }];
    // zonder partner: kies er een; met een partner (nog niet getrouwd): blijf bij hem/haar of maak het uit en kies een nieuwe liefde
    case 'love': return p.married
      ? [{ type: 'note', emoji: '💞', title: 'Romantisch uitje', text: `Je gaat uit eten met ${p.partner.name}. Het is gezellig!` }]
      : [{ type: 'partnerChoice' }];
    case 'church': return [{ type: 'wedding' }];
    case 'baby': return [{ type: 'child', count: 1 }];
    case 'twins': return [{ type: 'child', count: 2 }]; // een vaste tweeling-tegel
    // een huis-vakje: heb je nog geen huis, dan is kopen verplicht (hier is geen 'Overslaan'); heb je er al een, dan mag je overslaan
    case 'house': return [{ type: 'houseMarket', mandatory: !p.house }]; // zonder huis kun je niet overslaan; met een huis mag je het laten zitten
    case 'car': return [{ type: 'dealer' }];
    case 'invest': return [{ type: 'invest' }];
    case 'event': return [{ type: 'showCard', card: { id: `event-${space.id}`, category: 'luck', ...space.card } }];
    case 'fork': return [{ type: 'fork', space }];
    case 'retire': return [{ type: 'retire', space }];
    case 'start': return [];
    default: return [];
  }
}

/** Acties van een kaart: eerst het geld, dan het effect. */
export function actionsForCard(card) {
  const out = [];
  if (card.money) out.push({ type: 'money', amount: card.money, source: 'card', damage: card.damage || null, category: card.money > 0 ? 'reward' : 'penalty', title: card.title, text: card.description, silent: true });
  const e = card.effect;
  if (e && e.type) out.push({ ...e, type: e.type, fromCard: true });
  return out;
}

// ---------------------------------------------------------------
// Pensioen en eindvermogen
// ---------------------------------------------------------------
export function retire(env, state, p, space) {
  state.retiredCount += 1;
  p.retired = true;
  p.retireRank = state.retiredCount;
  const r = rules(env).retirement;
  const out = { rank: p.retireRank, order: 0, extra: 0, perk: 0 };
  out.order = r.orderBonus[p.retireRank - 1] || 0;
  if (out.order) credit(state, p, out.order, 'reward', `Pensioenbonus (${p.retireRank}e)`);
  if (space?.bonus) { out.extra = space.bonus; credit(state, p, out.extra, 'reward', space.title || 'Pensioen'); }
  out.perk = sumPerks(playerPerks(env, p), 'retirementBonus', 'amount');
  if (out.perk) credit(state, p, out.perk, 'reward', 'Pensioenvoordeel');
  p.retireBonus = out.order + out.extra + out.perk;
  return out;
}

export function computeWealth(env, p) {
  const f = rules(env).finalWealth;
  const loan = rules(env).loan;
  const perks = playerPerks(env, p);
  const lines = {
    cash: f.cash ? p.money : 0,
    house: f.house ? houseValue(env, houseDef(env, p)) : 0,
    vehicle: f.vehicle ? vehicleValue(env, vehicleDef(env, p)) : 0,
    investments: f.investments ? p.investments.reduce((n, i) => n + i.value, 0) : 0,
    children: (f.perChild || 0) * p.children.length,
    married: p.married ? f.married || 0 : 0,
    perks: f.perks ? sumPerks(perks, 'finalBonus', 'amount') : 0,
    mystery: p.mysteryTotal || 0,
    loans: -p.loans * (loan.repay || 0),
  };
  lines.total = Object.values(lines).reduce((a, b) => a + b, 0);
  return lines;
}

/** Eindstand, hoogste eerst. Gelijke totalen delen de plek. */
export function standings(env, state) {
  const rows = state.players.map((p) => ({ player: p, wealth: computeWealth(env, p) }));
  rows.sort((a, b) => b.wealth.total - a.wealth.total);
  let place = 0;
  rows.forEach((r, i) => {
    if (i === 0 || r.wealth.total !== rows[i - 1].wealth.total) place = i + 1;
    r.place = place;
  });
  return rows;
}

// ---------------------------------------------------------------
// Beurten
// ---------------------------------------------------------------

/** Gaat naar de volgende speler die nog niet met pensioen is. Geeft false als het spel voorbij is. */
export function advanceTurn(env, state) {
  state.turns += 1;
  if (activePlayers(state).length === 0) { state.finished = true; return false; }
  const n = state.players.length;
  for (let i = 1; i <= n; i += 1) {
    const raw = state.current + i;
    const idx = raw % n;
    if (!state.players[idx].retired) {
      if (raw >= n) state.round += 1; // we zijn rond het bord van spelers gegaan
      state.current = idx;
      break;
    }
  }
  if (state.round > rules(env).maxRounds) { state.finished = true; return false; }
  return true;
}

/** Zet iedereen die nog speelt met pensioen zonder bonus (voor "spel beëindigen"/veiligheidsgrens). */
export function forceFinish(env, state) {
  activePlayers(state).forEach((p) => {
    state.retiredCount += 1;
    p.retired = true;
    p.retireRank = state.retiredCount;
  });
  state.finished = true;
}
