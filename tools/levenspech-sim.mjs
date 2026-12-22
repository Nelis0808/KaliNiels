// =================================================================
// LEVENSPECH — SIMULATIE / TEST  (node tools/levenspech-sim.mjs [aantal spellen] [verzekering: none|house|vehicle|both])
// -----------------------------------------------------------------
// Laat bots honderden volledige spellen spelen met EXACT dezelfde regels (engine.js) en beurtverloop (flow.js)
// als de browser. Na elke beurt worden regels gecontroleerd: geen NaN-bedragen, maximaal 4 kinderen, gezin past
// in het voertuig, geen tweede partner na het trouwen, werkenden krijgen nooit de topbanen, het spel eindigt altijd.
// Met een tweede argument kun je meten hoeveel een verzekering gemiddeld oplevert (zie gameRules.insurance).
// =================================================================
import { defaultContent, staticContent } from '../assets/js/levenspech/config/index.js';
import { layoutBoard, validateBoard } from '../assets/js/levenspech/geometry.js';
import * as E from '../assets/js/levenspech/engine.js';
import { playTurn, offerInsurance } from '../assets/js/levenspech/flow.js';

const COUNT = Number(process.argv[2]) || 300;
const INSURE = process.argv[3] || 'none';
const layout = layoutBoard(staticContent.board);
const problems = validateBoard(layout);
if (problems.length) { console.error('BORD ONGELDIG', problems); process.exit(1); }

const stats = { games: 0, finished: 0, turns: 0, weddings: 0, kids: 0, houses: 0, invest: 0, loans: 0, partners: 0, duels: 0, casino: 0, casinoWon: 0, mysteryCards: 0, numberHits: 0, insured: 0, wealth: 0, players: 0, careers: {}, scenes: {} };
const failures = [];

// Audit van de inhoud: alle bedragen zijn een veelvoud van € 5.000 (uitzondering: kleine bedragen onder € 5.000, zoals de honden-kaart)
{
  const keys = /^(money|amount|price|resale|salary|bonus|cost|value|payout|raise|stake|maxStake|gift|premium|repay|unit|winnerFromBank|loserToWinner|loserToBank|fullFamilyBonus|winBonus)$/;
  const walk = (o, path) => {
    if (Array.isArray(o)) o.forEach((x, i) => walk(x, `${path}[${x?.id ?? i}]`));
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (typeof v === 'number' && keys.test(k) && Math.abs(v) >= 5000 && v % 5000 !== 0) failures.push(`bedrag geen veelvoud van 5.000: ${path}.${k} = ${v}`); else walk(v, `${path}.${k}`); }
  };
  walk(defaultContent, 'inhoud');
  staticContent.board.segments.forEach((sg) => walk(sg.spaces, `bord.${sg.id}`));
  defaultContent.houses.forEach((h) => { if (!Number.isInteger(defaultContent.gameRules.mystery.housePer) ) failures.push('mystery.housePer ontbreekt'); });
  const lp = new Set(); defaultContent.lifeCards.forEach((c) => { if (lp.has(c.id)) failures.push(`dubbele kaart ${c.id}`); lp.add(c.id); if (/€\s*\d/.test(c.description || '')) failures.push(`kaart ${c.id} heeft een bedrag in de tekst (gebruik {bedrag}): ${c.description}`); });
  const w = defaultContent.mystery.reduce((a, m) => a + m.weight, 0);
  defaultContent.mystery.forEach((m) => { if (m.amount <= 0) failures.push('onbekende kaart niet positief'); if (/€|\d{3}\.\d{3}/.test(`${m.title} ${m.text}`)) failures.push(`onbekende kaart "${m.title}" heeft een bedrag in de tekst`); });
  const byAmt = {}; const cnt = {};
  defaultContent.mystery.forEach((m) => { byAmt[m.amount] = (byAmt[m.amount] || 0) + m.weight; cnt[m.amount] = (cnt[m.amount] || 0) + 1; });
  [50000, 100000, 150000, 200000, 250000].forEach((a) => { if (cnt[a] !== 10) failures.push(`er moeten 10 onbekende kaarten van ${a} zijn (nu ${cnt[a] || 0})`); });
  if (new Set(defaultContent.mystery.map((m) => m.title)).size !== defaultContent.mystery.length) failures.push('dubbele titel bij de onbekende kaarten');
  if (!(byAmt[150000] > byAmt[100000] && byAmt[100000] === byAmt[200000] && byAmt[200000] > byAmt[50000] && byAmt[50000] === byAmt[250000])) failures.push('kansen van de onbekende kaarten kloppen niet met de afspraak');
  const mh = (h) => Math.floor(h.price / defaultContent.gameRules.mystery.housePer);
  console.log('huizen → onbekende kaarten:', defaultContent.houses.map((h) => `${h.name} € ${h.price.toLocaleString('nl-NL')} = ${h.mystery ?? mh(h)}`).join(' | '), `(gewichtstotaal ${w})`);
}

// Bord-audit: 1 autohandel (stop), 2 huizenvakjes (eerste = verplicht + stop), geen verzekeraar, ruilvakje is geen stop meer (alleen als je erop landt) en de autohandel stopt maar je loopt door
{
  const all = layout.spaces;
  const n = (t) => all.filter((x) => x.type === t);
  if (n('car').length !== 1) failures.push(`er moet precies 1 autohandel zijn (nu ${n('car').length})`);
  if (n('house').length !== 2) failures.push(`er moeten precies 2 huizenvakjes zijn (nu ${n('house').length})`);
  if (n('insurance').length) failures.push('er is nog een verzekeraar-vakje');
  const mand = n('house').filter((h) => h.mandatory && h.stop);
  if (mand.length !== 1) failures.push('precies 1 huizenvakje moet verplicht zijn en een stopvakje');
  if (!E.isStop({ statics: staticContent }, n('car')[0])) failures.push('de autohandel is geen stopvakje');
  const st = staticContent.spaceTypes;
  if (st.swapjob.stop || st.swapjob.extraSpin) failures.push('beroep ruilen mag niet verplicht stoppen of een extra worp geven');
  if (st.car.extraSpin || !st.car.carryOn) failures.push('de autohandel stopt, maar de overige stappen lopen door (geen extra worp)');
  const second = n('house').find((h) => !h.mandatory);
  if (E.isStop({ statics: staticContent }, second, { house: { id: 'x' } })) failures.push('het tweede huizenvakje mag je niet laten stoppen');
  console.log(`bord: ${n('car').length} autohandel, ${n('house').length} huizenvakjes, ${n('insurance').length} verzekeraars, ${n('swapjob').length} ruilvakjes`);
}

function makeEnv(seed, patch) {
  return { content: structuredClone({ ...defaultContent, ...patch }), layout, statics: staticContent, rng: E.makeRng(seed) };
}

const damage = { house: { n: 0, total: 0, insuredN: 0, saved: 0, hits: 0 }, vehicle: { n: 0, total: 0, insuredN: 0, saved: 0, hits: 0 } };
function dmg(p, o) {
  if (!o || !o.damage || !(o.original < 0)) return;
  const d = damage[o.damage];
  d.hits += 1; d.total += -o.original; p.__hits = (p.__hits || 0) + 1; p.__loss = (p.__loss || 0) + -o.original;
  if (o.insured) { d.insuredN += 1; d.saved += -(o.original - o.amount); }
}
function botIO(game, rng, counters) {
  const rnd = (n) => Math.floor(rng() * n);
  const { env } = game;
  const topIds = new Set([...env.content.careers].sort((a, b) => b.salary - a.salary).slice(0, env.content.gameRules.startPaths.work.excludeTopCareers).map((c) => c.id));
  return {
    refresh() {},
    // verzekeren kan niet meer via een vakje: de bot probeert het aan het begin van zijn beurt (net als de knop in het spel)
    async turnStart(p) { if (INSURE !== 'none') await offerInsurance(game, this, p); },
    async step() {}, async stepBack() {}, async moneyFx() {},
    async showMoney(p, o) { dmg(p, o); },
    async showCard(p, c, o) {
      dmg(p, o);
      const t = c.effect?.type;
      if ((t === 'promotion' || t === 'careerChoice' || t === 'fired') && !p.career) failures.push(`kaart “${c.title}” getrokken door ${p.name} zonder baan`);
      if (t === 'fired') {
        // de reden van het beroep staat nu op de kaart zelf (geen aparte popup meer)
        counters.fired = (counters.fired || 0) + 1;
        const txt = E.cardText(c, env, p);
        if (!/Je was een .{3,}\./.test(txt) || /precieze reden|\{fireMessage\}/.test(txt)) failures.push(`ontslagkaart toont de reden niet: ${txt}`);
      }
      if (c.requires === 'student' && p.path !== 'student') failures.push(`kaart “${c.title}” alleen voor studenten, getrokken door een werkende`);
      if (t === 'child' && !p.married) failures.push(`kaart “${c.title}” (kind) getrokken door ${p.name} zonder getrouwd te zijn`);
    },
    async notice(o) { if (o.title === 'Ontslagen!') failures.push('er mag geen aparte ontslag-popup meer komen'); if (/verdwenen/.test(o.title || '')) { counters.vanished = (counters.vanished || 0) + 1; if (!/Levenspech-kaart/.test(o.text)) failures.push(`verdwijn-popup noemt de kaart niet: ${o.text}`); }
      if (o.title === 'Beroepen geruild!') { counters.swapped = (counters.swapped || 0) + 1; if (!o.text.includes('→') || (o.text.match(/→/g) || []).length !== 2) failures.push(`ruiltekst toont niet beide spelers: ${o.text}`); }
      if (o.title && /Duel|wint het duel/.test(o.title)) counters.duels = (counters.duels || 0) + (/wint/.test(o.title) ? 1 : 0); },
    async scene(name) { counters[name] = (counters[name] || 0) + 1; },
    async spin(p, { purpose }) { return 1 + rnd(env.content.gameRules.wheelMax); },
    async casino({ player, picks, maxStake, wheelMax }) { counters.casino = (counters.casino || 0) + 1; return { picks: Array.from({ length: picks }, (_, i) => i + 1), stake: maxStake }; },
    async choose({ player, kind, options, allowSkip }) {
      const ok = options.filter((o) => !o.disabled);
      if (kind === 'fork') return options[rnd(options.length)].id;
      if (kind === 'opponent') return options[0].id;
      if (kind === 'swap') {
        options.forEach((o) => { if (!o.career?.name || !(o.career.salary > 0) || !Number.isFinite(o.after) || !Number.isFinite(o.theirAfter)) failures.push('ruilkeuze mist beroep/salaris'); });
        return options[0].id;
      }
      if (kind === 'career') {
        if (player.path === 'work' && options.some((o) => topIds.has(o.id))) failures.push(`werkende ${player.name} kreeg een topbaan aangeboden`);
        return [...ok].sort((a, b) => b.item.salary - a.item.salary)[0].id;
      }
      if (kind === 'partner') {
        if (!allowSkip && !player.partner && counters) counters.mandatoryPartner = (counters.mandatoryPartner || 0) + 1;
        if (player.married) failures.push(`${player.name} mocht een partner kiezen terwijl hij/zij al getrouwd is`);
        const g = options.map((o) => o.item.gender);
        if (g.filter((x) => x === 'f').length !== g.filter((x) => x === 'm').length) failures.push('partnerkeuze niet evenveel vrouwen als mannen');
        return ok[0].id;
      }
      if (kind === 'insurance') {
        // beide verzekeringen mogen tegelijk (multi): de bot geeft een lijst terug, zoals de browser
        const want = ok.filter((o) => (INSURE === 'both' || INSURE === o.item.kind));
        const total = want.reduce((n, o) => n + o.item.premium, 0);
        return want.length && total <= player.money ? want.map((o) => o.id) : null;
      }
      if (!ok.length) return null;
      if (allowSkip && rng() < 0.4) return null;
      return ok[rnd(ok.length)].id;
    },
  };
}

function check(game, label) {
  const { env, state } = game;
  state.players.forEach((p) => {
    const bad = (m) => failures.push(`${label} ${p.name}: ${m}`);
    if (!Number.isFinite(p.money) || !Number.isInteger(p.money)) bad(`geld ongeldig ${p.money}`);
    if (p.children.length > env.content.gameRules.baby.maxChildren) bad('te veel kinderen');
    if (E.familySize(p) > E.MAX_FAMILY) bad('gezin groter dan 6');
    if (E.familySize(p) > E.vehicleCapacity(env, p)) bad(`gezin ${E.familySize(p)} past niet in voertuig ${E.vehicleCapacity(env, p)}`);
    if (!E.spaceOf(env, p.pos)) bad(`onbekende positie ${p.pos}`);
    if (p.married && !p.partner) bad('getrouwd zonder partner');
    const sum = Object.values(p.stats).reduce((a, b) => a + b, 0);
    if (sum + p.startMoney !== p.money) bad(`stats kloppen niet met saldo (${sum + p.startMoney} vs ${p.money})`);
    if (p.mystery < 0) bad('negatief aantal onbekende kaarten');
    const names = env.statics.childNamesByGender;
    p.children.forEach((c) => { if (c.gender !== 'm' && c.gender !== 'f') bad(`kind ${c.name} heeft geen geslacht`); else if (!names[c.gender].includes(c.name)) bad(`kind ${c.name} heeft een naam die niet bij een ${c.gender === 'm' ? 'jongetje' : 'meisje'} past`); });
    if (p.career && state.players.some((x) => x !== p && x.career?.id === p.career.id) && env.content.careers.length >= state.players.length) bad(`dezelfde baan als een andere speler (${p.career.id})`);
  });
}

async function playGame(seed, nPlayers, patch = {}) {
  const env = makeEnv(seed, patch);
  const pd = staticContent.playerDefaults;
  const setups = Array.from({ length: nPlayers }, (_, i) => ({ name: `Bot ${i + 1}`, color: pd.colors[i].value, avatar: staticContent.avatarPresets[i], path: i % 2 ? 'work' : 'student', vehicleId: pd.startVehicle }));
  const state = E.createGame(env, setups);
  state.players.forEach((p) => { p.startMoney = p.money; });
  const game = { env, state };
  const counters = {};
  const io = botIO(game, env.rng, counters);
  let guard = 0;
  while (!state.finished && guard < 20000) {
    guard += 1;
    // eslint-disable-next-line no-await-in-loop
    await playTurn(game, io);
    check(game, `seed ${seed}`);
    if (failures.length > 20) break;
  }
  if (!state.finished) failures.push(`seed ${seed}: spel eindigde niet`);
  // onbekende kaarten onthullen, net als de browser aan het eind
  state.players.forEach((p) => { stats.mysteryCards += p.mystery; E.revealMystery(env, state, p); });
  const st = E.standings(env, state);
  state.players.forEach((p) => {
    stats.weddings += p.married ? 1 : 0; stats.kids += p.children.length; stats.houses += p.house ? 1 : 0;
    stats.loans += p.loans; stats.invest += p.investments.length; stats.partners += p.partner ? 1 : 0;
    stats.insured += (p.insurance.house ? 1 : 0) + (p.insurance.vehicle ? 1 : 0);
    if (p.insurance.house) damage.house.buyers = (damage.house.buyers || 0) + 1;
    if (p.insurance.vehicle) damage.vehicle.buyers = (damage.vehicle.buyers || 0) + 1;
    if (p.career) stats.careers[p.career.id] = (stats.careers[p.career.id] || 0) + 1;
    if (!p.married) failures.push(`${p.name} kwam langs de kerk maar is niet getrouwd (trouwen is verplicht)`);
    if (!p.house && defaultContent.houses.length && env.content.houses.length) failures.push(`${p.name} eindigde zonder huis ondanks het verplichte huisvakje`);
    if (p.__hits) { stats.damagedPlayers = (stats.damagedPlayers || 0) + 1; stats.damageLoss = (stats.damageLoss || 0) + p.__loss; } else stats.undamagedPlayers = (stats.undamagedPlayers || 0) + 1;
  });
  st.forEach((r) => { stats.wealth += r.wealth.total; stats.players += 1; });
  stats.games += 1; stats.finished += state.finished ? 1 : 0; stats.turns += state.turns;
  Object.entries(counters).forEach(([k, v]) => { stats.scenes[k] = (stats.scenes[k] || 0) + v; });
  return { state, counters };
}

for (let i = 0; i < COUNT; i += 1) {
  // eslint-disable-next-line no-await-in-loop
  await playGame(1000 + i, 1 + (i % 4));
}

// Extra: motor met 2 plekken als startvoertuig -> kinderen en partner vragen om een grotere auto
{
  const vs = structuredClone(defaultContent.vehicles).map((v) => ({ ...v, capacity: v.id === 'mini' ? 2 : v.capacity }));
  let dealers = 0;
  for (let i = 0; i < 60; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { counters } = await playGame(5000 + i, 2, { vehicles: vs });
    dealers += counters.vehicle || 0;
  }
  console.log(`capaciteit-test: 60 spellen met een startvoertuig van 2 plekken, voertuigaankopen: ${dealers}`);
}
// Extra: ontslagkaarten (altijd) -> ontslag met reden, nieuwe baan; geen crash
{
  const fired = defaultContent.lifeCards.filter((c) => c.effect?.type === 'fired').map((c) => ({ ...c, stage: 'any', weight: 50 }));
  let n = 0; let sw = 0;
  for (let i = 0; i < 30; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { counters, state } = await playGame(7000 + i, 3, { lifeCards: [...defaultContent.lifeCards, ...fired] });
    n += counters.fired || 0; sw += counters.swapped || 0;
    if (!state.finished) failures.push('ontslag-test: spel eindigde niet');
  }
  console.log(`ontslag-test: ${n} keer ontslagen, ${sw} keer beroepen geruild (30 spellen)`);
  if (!n) failures.push('ontslag kwam nooit voor');
  if (!sw) failures.push('beroep ruilen kwam nooit voor');
}
// Extra: lege inhoud mag het spel nooit breken
{
  let ok = 0;
  for (let i = 0; i < 20; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    const { state } = await playGame(9000 + i, 2, { lifeCards: [], houses: [], investments: [], mystery: [], duels: [] });
    ok += state.finished ? 1 : 0;
  }
  console.log(`lege-inhoud-test: ${ok}/20 spellen uitgespeeld zonder kaarten/huizen/beleggingen/onbekende kaarten/duels`);
}

for (const k of ['house', 'vehicle']) { const d = damage[k]; d.perHit = Math.round(d.total / Math.max(1, d.hits)); d.savedPerBuyer = Math.round(d.saved / Math.max(1, d.buyers || 0)); }
console.log(`schade: ${Math.round(100 * (stats.undamagedPlayers || 0) / Math.max(1, stats.players))}% van de spelers heeft nooit schade; gemiddelde schade per getroffen speler € ${Math.round((stats.damageLoss || 0) / Math.max(1, stats.damagedPlayers || 0)).toLocaleString('nl-NL')} (ongeacht verzekering: oorspronkelijk bedrag)`);
console.log(JSON.stringify({ insurance: INSURE, damage, ...stats, avgWealth: Math.round(stats.wealth / stats.players), avgTurns: Math.round(stats.turns / stats.games) }, null, 1));
if (failures.length) { console.error(`\n${failures.length} FOUTEN:\n${failures.slice(0, 15).join('\n')}`); process.exit(1); }
console.log(`\nOK: ${stats.games} spellen, geen regelschendingen.`);
