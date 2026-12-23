// =================================================================
// LEVENSPECH — HET SPELBORD
// -----------------------------------------------------------------
// Het bord bestaat uit STUKKEN (segments). Elk stuk is een kronkelende lijn (points) waarop de vakjes
// gelijkmatig worden verdeeld. Het laatste vakje van een stuk is verbonden met het eerste vakje van elk stuk in
// `next`. Staan daar meerdere stukken, dan is dat laatste vakje een splitsing (type 'fork') waarbij de speler kiest.
//
// De vakjes van een stuk worden samengesteld door seg(...) (onderaan de teksten) met een vaste "willekeurige"
// reeks, dus het bord ziet er elke keer hetzelfde uit. Je stuurt het zo:
//   n         aantal vakjes
//   stage     'early' | 'mid' | 'late'  (bepaalt de hoogte van bedragen en welke kaarten er getrokken worden)
//   theme     kansverdeling van de vakjes (zie THEMES)
//   fixed     { index: vakje }   vaste vakjes (negatieve index telt vanaf het einde)
//   must      ['house', 'baby', ...]  types die minstens één keer in dit stuk moeten zitten
//   payday    false = geen salarisvakjes (voor je een carrière hebt)
//   layer     1 = bij een kruising ligt dit stuk als viaduct BOVEN het andere stuk
//   lift      hoogteverschil: de weg ligt een stukje hoger (heuvel); aan beide uiteinden loopt dit vloeiend uit
// Wil je zelf elk vakje bepalen, geef dan `spaces: [...]` mee in plaats van n/theme.
//
// Regels die het bord afdwingt (getest in tools/levenspech-sim.mjs):
//   · liefde-vakjes (love) staan alleen vóór de kerk; kinderen (baby) alleen na de kerk
//   · de kerk komt precies één keer voor
//
// Coördinaten zijn in "bordeenheden". De zichtbare rand van het bord wordt automatisch om de wegen heen gelegd (geen lege randen);
// boven het bord is extra ruimte (minY) voor voertuigen en de zon.
// Wegen die elkaar kruisen worden automatisch herkend: de latere weg in de lijst ligt als viaduct over de eerdere
// (of geef `layer: 1`), en de vakjes houden vanzelf ruimte vrij rond de kruising.
// startSegments: studenten en werkenden beginnen elk op hun eigen weg.
// =================================================================

// stop: true = je moet hier altijd stoppen (ook als je worp verder ging); carryOn: true = de stappen die je dan nog had lopen daarna gewoon door (zoals bij een splitsing); extraSpin: true = na zo'n vakje (waar je iets moet kiezen of regelen) mag je nog één keer draaien en verder.
// Verzekeren gaat niet meer via een vakje: tijdens je beurt (voor het draaien) gebruik je de knop "Verzekering kopen" (zie ui.js).
// Zie gameRules.extraSpin.max voor het aantal extra worpen per beurt (0 = uit).
export const spaceTypes = {
  start:     { label: 'Start',                     emoji: '🏁', color: '#3dae5a', text: 'Start van het spel.' },
  bonus:     { label: 'Geldprijs',                 emoji: '💰', color: '#f0b323', text: 'Je ontvangt geld.' },
  expense:   { label: 'Onverwachte kosten',        emoji: '💸', color: '#e0524a', text: 'Je moet betalen.' },
  education: { label: 'Opleiding',                 emoji: '🎓', color: '#5b6bd6', text: 'Leren kost geld.' },
  career:    { label: 'Carrière',                  emoji: '💼', color: '#1f9d93', text: 'Kies een beroep.', stop: true, extraSpin: true },
  newjob:    { label: 'Verplicht een nieuwe baan', emoji: '🔄', color: '#17a6b8', text: 'Je moet van baan wisselen. Een baan van een andere speler wordt niet aangeboden.', extraSpin: true },
  swapjob:   { label: 'Beroep ruilen',             emoji: '🔁', color: '#26a69a', text: 'Geen verplichte stop: alleen als je er precies op landt kies je een andere speler en ruil je van beroep.' },
  payday:    { label: 'Salaris',                   emoji: '💶', color: '#7cc243', text: 'Je salaris wordt uitbetaald, ook als je er alleen langs komt.' },
  card:      { label: 'Levenswegkaart',            emoji: '🃏', color: '#8b55c7', text: 'Trek een Levenswegkaart.' },
  mystery:   { label: 'Onbekende kaart',           emoji: '🃏', color: '#ffe14d', icon: 'levenspech-card', text: 'Je krijgt een onbekende Levenspech-kaart. Pas aan het einde van het spel zie je wat erop staat.' },
  love:      { label: 'Liefde',                    emoji: '💘', color: '#ee6fa5', text: 'Ontmoet een partner.' },
  church:    { label: 'Kerk',                      emoji: '⛪', color: '#f6f1df', text: 'Hier stop je en moet je trouwen. Heb je nog geen partner, dan kies je er nu een.', stop: true, extraSpin: true },
  baby:      { label: 'Gezinsuitbreiding',         emoji: '👶', color: '#6cc3ee', text: 'Er komt een kindje bij.' },
  twins:     { label: 'Tweeling!',                 emoji: '🎉', color: '#4fb0e8', text: 'Een tweeling: twee kindjes tegelijk.' },
  // Wit = je moet hier stoppen en daarna nog een keer draaien (kerk, het eerste huis). Grijs = geen worp erbij: bij de autohandel en een splitsing
  // stop je wel, maar de stappen die je nog had lopen daarna gewoon door; het tweede huis is niet verplicht en je stopt er niet.
  house:     { label: 'Huizenmarkt',               emoji: '🏠', color: '#c9ced6', text: 'Er zijn twee huizenvakjes. Bij het eerste (witte) stop je en is een huis kopen verplicht. Bij het tweede (grijze) stop je niet: alleen als je er precies op landt mag je je huis ruilen (niet verplicht).', extraSpin: true },
  car:       { label: 'Autohandel',                emoji: '🚗', color: '#6f8196', text: 'Er is maar één autohandel en daar stop je altijd. Koop of ruil je voertuig, of sla over; de stappen die je nog had lopen daarna gewoon door.', stop: true, carryOn: true },
  invest:    { label: 'Beleggen',                  emoji: '📈', color: '#38b88f', text: 'Zet geld in voor later.' },
  duel:      { label: 'Duel',                      emoji: '⚔️', color: '#e8743b', text: 'Daag een medespeler uit: hoogste worp wint, of kies rood of zwart en win geld van je tegenstander.' },
  event:     { label: 'Gebeurtenis',               emoji: '⭐', color: '#f4d03f', text: 'Er gebeurt "iets" bijzonders.' },
  fork:      { label: 'Splitsing',                 emoji: '🔀', color: '#c9ced6', text: 'Kies je route. Je stopt hier even om te kiezen; je resterende stappen lopen daarna gewoon door.', carryOn: true },
  retire:    { label: 'Pensioen',                  emoji: '🌴', color: '#27b7c4', text: 'Het einde van het spel.', stop: true },
};

// ---------------------------------------------------------------
// Teksten en bedragen voor geldvakjes, per fase van het leven
// ---------------------------------------------------------------
const RANGE = { early: [5000, 20000], mid: [25000, 50000], late: [60000, 120000] };
const BONUS_TEXTS = {
  early: [['Verjaardag!', "De oma's stoppen gevulde envelopjes toe."],
        ['Appie strijdings!', 'Elke ochtend vroeg op voor de AH, maar je hebt wel zakgeld.'],
        ['Krantenwijk', 'Je ging slapen met een doezoe, werd wakker met het begin van een ton.'],
        ['Je oude schoolboeken zijn verkocht!', 'Je oude schoolboeken vinden een nieuw slachtoffer.'],
        ['Verkoop van planten', 'Je verkoopt de planten die je partner heeft meegenomen vanuit bardienst.'],
        ['Ome DUO', 'Ome DUO is dit jaar wel erg lief voor je.']],
  mid: [['Bonus', 'Je baas is trots op je werk.'],
        ['Beurswinst', 'Je aandelen stegen deze maand flink.'],
        ['Subsidie', 'Je verduurzaamt je huis en krijgt subsidie.'],
        ['Opslag', 'Je onderhandelt succesvol over je welverdiende loon.'],
        ['Schadevergoeding', 'Je bent een Karen en klaagt succesvol een bedrijf aan vanwege matige service.'],
        ['Belastingvoordeel', 'Je aangifte pakt gunstig uit voor het eerst.']],
  late: [['Bedrijfsverkoop', 'KaliNiels wordt overgekocht.'],
        ['Kunstwerk verkocht', "Je 'color on number' levert ineens iets op."],
        ['Boomer voordeel', 'De lonen stegen 8.6 keer, maar je huis met 21.6 keer!'], 
        ['Dierenprijs', 'Je honden winnen het WK spullen slopen.'],
        ["Royalty's", 'Passive income baby!'],
        ['Winnend lot', 'Je wint voor de eerste en laatste keer iets in de loterij!']],
};
const EXPENSE_TEXTS = {
  early: [['Concert', 'Tickets voor Taylor Swift worden steeds duurder...'],
        ['Oortjes kapot', 'Ze gingen in je broekzak de wasmachine in. Gelukkig heb een goede verzekering die nu nergens meer aan te schaffen is...'],
        ['Tandarts', 'Ondanks alle voorzorgmaatregelen bloedt je tandvlees en heb je gaatjes...'],
        ['Vermiste oliebollen', 'Je honden eten oliebollen op, jij zit zonder oliebollen en een dure rekening...'],
        ['Studieboeken', 'Duurder dan een weekendje weg...'], 
        ['Fiets weg', 'Anne is er zonder overleg mee vandoor gegaan en je fiets is foetsie...'],
        ["Opslag kosten Oma's", "De oma's vragen plots opslag kosten voor de uitzet..."],
        ['Je betaald de vakantie voor je zusje', 'Gelukkig heeft ze geen dure smaak hoor...']],
  mid: [['Kosten Frank Visser', 'Een geschil met de buren loopt uit de hand...'],
        ['Vakantie naar Australië!', 'Reizen kost eenmaal geld... Gelukkig is het deels gesponsord!'],
        ['Suikertax met terugwerkende kracht', 'De overheid heeft weer wat nieuws bedacht...'],
        ['Nieuwe keuken', 'De oude gaf het stilletjes op, gelukkig ken je iemand...'],
        ['Auto pech', 'Het één na het ander gaat kappot...'],
        ['Zorgverzekering', 'De premie stijgt weer... en weer... en weer...']],
  late: [['Beurscrash', 'Je beleggingen zakken ineens in door het NVIDIA-schandaal...'],
        ['Bitcoin gekraakt', 'Quantum computers hebben je Bitcoin-account gehackt...'],
        ['Je huis overstroomt', 'Een flinke lekkage zorgt voor grote problemen...'],
        ['Slecht advies', 'Je adviseur belegde in een luchtkasteel.'],
        ['Vleesjes deal', "Je koopt het 'unlimited vleesjes' pakket, duur... maardit haal je er dubbel en dwars uit..."],
        ['Sushi deal', "Je koopt het 'unlimited sushi' pakket, duur... maar dit haal je er dubbel en dwars uit!"]],
};
const DAMAGE_TEXTS = {
  house: { early: [['Lekkende kraan', 'De loodgieter rekent voorrijkosten duurder dan je kraan zelf...']],
        mid: [['Lekkage', 'De muren lekken en de vloer van je slaapkamer is nat...'], ['Inbraak', 'Ze namen de tv en al het lekkers wat je net had gekocht...']],
        late: [['Stormschade', 'Een storm rukt de helft van het dak...'], ['Brand in de schuur', 'De brandweer was snel, maar niet snel genoeg...']]
  },
  vehicle: { early: [['Autopech', 'De auto schakelt niet meer goed...']],
            mid: [['Aanrijding', 'De auto voor je op de rotonde stond ineens in de weg...'], ['Paaltje', 'Opeens stak een paaltje over...']],
            late: [['Nieuwe banden', 'Je hebt nieuwe banden nodidg na een slipcursus...'], ['Total loss', 'Je auto is overleden...']] },
};

// vaste reeks, zodat het bord elke keer hetzelfde is
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = makeRng(20260707);
const pickOne = (list) => list[Math.floor(R() * list.length)];
const amountFor = (stage, lo = 0, hi = 1) => {
  const [a, b] = RANGE[stage];
  const span = (b - a) / 5000;
  return a + Math.round(span * (lo + (hi - lo) * R())) * 5000;
};

const S = (type, extra = {}) => ({ type, ...extra });
const bonusSpace = (stage) => { const [t, x] = pickOne(BONUS_TEXTS[stage]); return S('bonus', { amount: amountFor(stage, 0, 0.7), title: t, text: x }); };
const expenseSpace = (stage) => { const [t, x] = pickOne(EXPENSE_TEXTS[stage]); return S('expense', { amount: amountFor(stage, 0, 0.8), title: t, text: x }); };
// Schade is flink duur (zonder verzekering een pijnlijke klap), maar je krijgt het niet vaak: de verzekering is dus belangrijk, maar niet verplicht.
const DAMAGE_RANGE = { house: { mid: [60000, 120000], late: [100000, 160000] }, vehicle: { mid: [40000, 80000], late: [60000, 110000] } };
const damageAmount = (kind, stage) => { const [a, b] = DAMAGE_RANGE[kind][stage === 'late' ? 'late' : 'mid']; return a + Math.round(((b - a) / 5000) * R()) * 5000; };
const damageSpace = (kind, stage) => { const [t, x] = pickOne(DAMAGE_TEXTS[kind][stage] || DAMAGE_TEXTS[kind].mid); return S('expense', { amount: damageAmount(kind, stage), title: t, text: x, damage: kind }); };
const eduSpace = (amount, title, text) => S('education', { amount, title, text });

// kansverdeling van de "gewone" vakjes per thema
const THEMES = {
  plain:  { card: 40, bonus: 24, expense: 22, mystery: 5 },
  safe:   { card: 40, bonus: 28, expense: 14, mystery: 5 },
  risky:  { card: 32, bonus: 20, expense: 30, mystery: 7, duel: 3 },
  family: { card: 38, bonus: 24, expense: 20, mystery: 6 },
  youth:  { card: 42, bonus: 32, expense: 18 },
};

function makeSpace(type, stage) {
  if (type === 'bonus') return bonusSpace(stage);
  if (type === 'expense') return expenseSpace(stage);
  if (type === 'damage-house') return damageSpace('house', stage);
  if (type === 'damage-vehicle') return damageSpace('vehicle', stage);
  return S(type);
}

/** Bouwt één stuk van het bord. Zie de uitleg bovenaan dit bestand. */
function seg(def) {
  if (def.spaces) return { ...def, spaces: def.spaces };
  const { n, stage = 'early', theme = 'plain', fixed = {}, must = [], payday = true } = def;
  const weights = THEMES[theme];
  const spaces = new Array(n).fill(null);
  Object.entries(fixed).forEach(([i, v]) => { const idx = Number(i) < 0 ? n + Number(i) : Number(i); spaces[idx] = v; });
  const free = () => spaces.map((s, i) => (s ? -1 : i)).filter((i) => i >= 0);
  // salarisvakjes: ongeveer elke 4e vakje
  if (payday) {
    for (let i = 3; i < n - 1; i += 4) {
      const at = [i, i + 1, i - 1].find((k) => k > 0 && k < n && !spaces[k]);
      if (at !== undefined) spaces[at] = S('payday');
    }
  }
  // verplichte types op een willekeurig vrij plekje (niet naast hetzelfde type)
  must.forEach((type) => {
    const options = free().filter((i) => i > 0 && !(spaces[i - 1]?.type === type || spaces[i + 1]?.type === type));
    const pool = options.length ? options : free();
    if (!pool.length) { console.warn(`Levenspech: geen plek meer voor een vakje van type ${type} in ${def.id}`); return; }
    spaces[pickOne(pool)] = makeSpace(type, stage);
  });
  // de rest volgens de kansverdeling
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  free().forEach((i) => {
    for (let tries = 0; tries < 8; tries += 1) {
      let r = R() * total;
      let type = 'card';
      for (const [t, w] of Object.entries(weights)) { r -= w; if (r <= 0) { type = t; break; } }
      const prev = spaces[i - 1]?.type;
      const prev2 = spaces[i - 2]?.type;
      if (type === prev && (type === prev2 || type === 'mystery' || type === 'duel')) continue; // geen drie op een rij
      spaces[i] = makeSpace(type, stage);
      break;
    }
    if (!spaces[i]) spaces[i] = S('card');
  });
  return { ...def, spaces };
}

const fork = (title, text, options) => S('fork', { title, text, options });

export const board = {
  minY: -170,
  // Studenten en werkenden beginnen elk op hun eigen weg (geen gezamenlijk beginstuk met een keuze)
  startSegments: { student: 'studie', work: 'werk' },

  segments: [
    // ---- Twee startwegen: studie (langer) en werk (korter); ze komen samen bij "Jong volwassen" ------------------
    seg({ id: 'studie', label: 'Studieroute', stage: 'early', theme: 'youth', payday: false, lift: 16,
      points: [[150, 1540], [390, 1640], [610, 1590], [770, 1470], [920, 1350], [1130, 1275], [1350, 1310], [1500, 1440], [1640, 1560], [1800, 1650], [1920, 1760]],
      n: 23, next: ['volwassen'], must: ['mystery'],
      fixed: { 0: S('start', { title: 'Start: student', text: 'Hier begint je studentenleven.' }), 1: bonusSpace('early'), 4: eduSpace(5000, 'Het OV wordt steeds duurder en gevaarlijker...', 'Je OV-kaart, je Coach,- en Longchamp tas, inclusief je laptop, worden gestolen...'), 8: S('mystery'),
        11: eduSpace(10000, 'Collegegeld en kamerhuur...', 'Het eerste studiejaar: collegegeld, boeken, een studentenkamer en Aperol Spritz.'), 14: S('duel'), 16: eduSpace(15000, 'Studiejaar 2', 'Collegegeld, boeken, levensonderhoud en nog meer Aperol Spritz.'), 19: eduSpace(15000, 'Afstudeerjaar', 'Een stage, een scriptie, cursus omgaan met stress en een dure toga voor de uitreiking.'),
        '-1': S('career', { filter: 'study', mandatory: true, title: 'Afstuderen!', text: 'Je hebt na vele jaren eindelijk je diploma. Kies je eerste carrière.' }) } }),
    seg({ id: 'werk', label: 'Werkroute', stage: 'early', theme: 'plain', payday: false,
      points: [[150, 1790], [400, 1855], [660, 1800], [920, 1850], [1180, 1790], [1440, 1850], [1700, 1790], [1920, 1760]],
      n: 18, next: ['volwassen'], must: ['mystery'],
      fixed: { 0: S('start', { title: 'Start: werkend', text: 'Hier begin je met een baan en eigen startkapitaal.' }), 1: bonusSpace('early'), 4: eduSpace(5000, 'Reiskosten', 'De reisvergoeding is helaas niet in verhouding...'), 9: eduSpace(5000, 'Vakopleiding', 'Je leert het vak in de praktijk! Echter zijn de cursuskosten voor jezelf.'), 12: bonusSpace('early'),
        '-1': S('career', { filter: 'work', mandatory: true, title: 'Eerste echte baan!', text: 'Kies een praktisch beroep.' }) } }),

    // ---- Jong volwassen ------------------------------------------------------------------------
    seg({ id: 'volwassen', stage: 'early', theme: 'plain',
      points: [[1920, 1760], [2150, 1735], [2380, 1800], [2620, 1720], [2790, 1560], [2820, 1340], [2710, 1160], [2570, 1080]],
      n: 13, next: ['stad', 'platteland'], must: ['love', 'mystery'],
      fixed: { '-1': fork('Stad of platteland?', 'In de stad gebeurt meer: grotere bedragen, ook tegenvallers. Op het platteland is het rustiger en goedkoper.', [
        { segment: 'stad', label: 'De stad', emoji: '🏙️', text: 'Veel kansen, veel kosten, een duel en een beetje liefde.' },
        { segment: 'platteland', label: 'Het platteland', emoji: '🌾', text: 'Rustig en voordelig, met meer meevallers.' },
      ]) } }),
    seg({ id: 'stad', label: 'De stad', labelAt: 0.22, stage: 'mid', theme: 'risky',
      points: [[2570, 1080], [2400, 1175], [2230, 1130], [2080, 1010], [1930, 1000], [1810, 1070]],
      n: 8, next: ['liefde'], must: ['duel', 'love'] }),
    seg({ id: 'platteland', label: 'Het platteland', labelAt: 0.22, stage: 'early', theme: 'safe',
      points: [[2570, 1080], [2430, 985], [2260, 1035], [2100, 1175], [1950, 1140], [1810, 1070]],
      n: 8, next: ['liefde'], must: ['love', 'newjob'] }),

    // ---- Liefde en avontuur; splitsing in drie routes -------------------------------------------
    seg({ id: 'liefde', stage: 'mid', theme: 'plain',
      points: [[1810, 1070], [1630, 1140], [1450, 1090], [1270, 1050], [1110, 1120], [960, 1090]],
      n: 11, next: ['reis', 'carriere', 'onderneem'], must: ['love', 'swapjob'],
      fixed: { '-1': fork('Welke kant op?', 'Drie wegen naar hetzelfde doel: de wereldreis (verhalen, liefde, kosten), de carrièrekans (nieuw beroep, promotie) of ondernemen (groot gokken).', [
        { segment: 'reis', label: 'Wereldreis', emoji: '🌍', text: 'Kost geld, maar levert verhalen, onbekende kaarten en soms liefde op.' },
        { segment: 'carriere', label: 'Carrièrekans', emoji: '📈', text: 'Korter, met een nieuw beroep en een promotie.' },
        { segment: 'onderneem', label: 'Ondernemen', emoji: '🚀', text: 'Beleggen en duelleren: grote winst of groot verlies.' },
      ]) } }),
    seg({ id: 'reis', label: 'Wereldreis', stage: 'mid', theme: 'safe', lift: 14,
      points: [[960, 1090], [890, 1210], [740, 1300], [570, 1330], [420, 1320], [330, 1250], [300, 1130]],
      n: 9, insetEnd: 105, next: ['trouwen'], must: ['mystery', 'love'],
      fixed: { 0: S('event', { card: { title: 'Wereldreis!', description: 'Je boekt een reis van een half jaar.\nBetaal € 30.000.', money: -30000, category: 'fun' } }) } }),
    seg({ id: 'carriere', label: 'Carrièrekans', stage: 'mid', theme: 'plain',
      points: [[960, 1090], [830, 1130], [700, 1100], [570, 1130], [430, 1130], [300, 1130]],
      n: 7, insetEnd: 110, next: ['trouwen'],
      fixed: { 0: S('career', { filter: 'any', mandatory: false, title: 'Nieuwe uitdaging', text: 'Kies een nieuw beroep, of houd je huidige.' }),
        3: S('event', { card: { title: 'Promotie!', description: 'Je werkt hard en wordt beloond: {raise} extra bij elke uitbetaling.', money: 0, category: 'career', effect: { type: 'promotion', raise: 10000 } } }) } }),
    seg({ id: 'onderneem', label: 'Ondernemen', stage: 'mid', theme: 'risky',
      points: [[960, 1090], [950, 980], [800, 935], [650, 960], [520, 1010], [400, 1070], [300, 1130]],
      n: 9, insetEnd: 110, next: ['trouwen'], must: ['invest', 'duel', 'mystery'] }),

    // ---- Trouwen: liefde alleen vóór de kerk, kinderen alleen erna ----------------------------------
    seg({ id: 'trouwen', stage: 'mid', theme: 'plain',
      points: [[300, 1130], [190, 1040], [140, 880], [165, 720], [260, 570], [390, 440]],
      n: 9, next: ['gezin'], must: ['love'],
      fixed: { 4: S('church'), 5: S('baby') } }),

    // ---- Gezin en wonen -----------------------------------------------------------------------------
    seg({ id: 'gezin', stage: 'mid', theme: 'family',
      points: [[390, 440], [600, 340], [830, 400], [1040, 320], [1220, 370]],
      n: 10, next: ['veilig', 'risico', 'avontuur'], must: ['car', 'baby', 'baby', 'twins', 'insurance'],
      // het eerste huis (na de volgorde-aanpassing onderaan dit bestand op vakje 3, direct na het salaris): hier moet je stoppen en een huis kopen (bij te weinig geld leent de bank een hypotheek)
      fixed: { 2: S('house', { mandatory: true, stop: true, color: '#f6f1df', title: 'Een huis is verplicht', text: 'Je gezin heeft een dak nodig. Hier stop je en koop je een huis (de bank helpt zo nodig met een hypotheek).' }), '-1': fork('Veilig, risico of avontuur?', 'Veilig: salaris, gezin en een verzekering. Risico: beleggen en schade. Avontuur: duelleren en onbekende kaarten.', [
        { segment: 'veilig', label: 'Veilig', emoji: '🏡', text: 'Meer salaris, kinderen en een autohandel.' },
        { segment: 'risico', label: 'Risico', emoji: '🎰', text: 'Beleggen: veel winst of veel verlies.' },
        { segment: 'avontuur', label: 'Avontuur', emoji: '⚔️', text: 'Duels en onbekende kaarten.' },
      ]) } }),
    seg({ id: 'veilig', label: 'Veilig', stage: 'mid', theme: 'safe', lift: 12,
      points: [[1220, 370], [1420, 300], [1640, 350], [1810, 480], [1930, 640], [1960, 760]],
      n: 9, insetEnd: 100, next: ['gezin2'], must: ['baby', 'twins', 'car', 'damage-vehicle'] }),
    seg({ id: 'risico', label: 'Risico', stage: 'mid', theme: 'risky',
      points: [[1220, 370], [1240, 550], [1380, 690], [1500, 800], [1700, 860], [1880, 830], [1960, 760]],
      n: 9, insetEnd: 100, next: ['gezin2'], must: ['baby', 'twins', 'invest', 'invest', 'damage-house', 'damage-vehicle'] }),
    seg({ id: 'avontuur', label: 'Avontuur', stage: 'mid', theme: 'risky',
      points: [[1220, 370], [1400, 460], [1550, 580], [1710, 670], [1830, 740], [1960, 760]],
      n: 7, insetEnd: 110, next: ['gezin2'], must: ['baby', 'twins', 'duel', 'mystery'] }),
    seg({ id: 'gezin2', stage: 'late', theme: 'family',
      points: [[1960, 760], [2180, 820], [2420, 760], [2650, 800], [2810, 660], [2760, 470]],
      n: 12, next: ['later'], must: ['house', 'baby', 'twins', 'newjob', 'insurance', 'damage-vehicle', 'mystery'] }),

    // ---- De latere jaren: een diagonaal terug door de drie wegen heen --------------------------------
    // De lange brug (het stuk na de eerste kruising) heeft in `Bruggen en wisselen` hieronder 5 vakjes extra gekregen (7 vakjes + de splitsing).
    // bridgeTiles: de vakjes mogen ook ÓP de brug staan, over de andere wegen heen (zie geometry.js).
    seg({ id: 'later', stage: 'late', theme: 'plain', lift: 14, bridgeTiles: true,
      points: [[2760, 470], [2580, 340], [2350, 400], [2150, 330], [1960, 390], [1790, 500], [1620, 590], [1440, 650], [1200, 700]],
      n: 14, next: ['landgoed', 'casino'], must: ['house', 'car', 'invest', 'newjob', 'duel', 'swapjob', 'damage-house', 'damage-vehicle'],
      fixed: { '-1': fork('Hoe ga je met pensioen?', 'Rustig op het landgoed (met een vaste bonus), of een gokje wagen in het casino: kies vier getallen en zet je inzet in.', [
        { segment: 'landgoed', label: 'Landgoed Rust', emoji: '🌳', text: 'Rustig en veilig: je krijgt een vaste bonus.' },
        { segment: 'casino', label: 'Casino-pensioen', emoji: '🎰', text: 'Alles of niets: kies 4 getallen en zet je inzet in.' },
      ]) } }),
    seg({ id: 'landgoed', label: 'Landgoed Rust', stage: 'late', theme: 'safe',
      points: [[1200, 700], [1100, 790], [980, 830], [860, 790], [740, 830], [640, 790]],
      n: 8, next: [], must: ['mystery'],
      fixed: { '-1': S('retire', { title: 'Landgoed Rust', text: 'Je gaat met pensioen op een prachtig landgoed.', bonus: 150000, art: 'landgoed' }) } }),
    seg({ id: 'casino', label: 'Casino-pensioen', stage: 'late', theme: 'risky', lift: 10,
      points: [[1200, 700], [1110, 610], [990, 570], [870, 610], [750, 570], [650, 600]],
      n: 8, next: [], must: ['mystery'],
      fixed: { '-1': S('retire', { title: 'Casino-pensioen', text: 'Alles of niets: kies 4 getallen en zet in. Draai je er een van, dan verdubbelt je inzet.', casino: true, art: 'casino' }) } }),
  ],

  // Vaste bezienswaardigheden. nearType/nearSegment: automatisch naast dat vakje gezet, op een vrije plek.
  landmarks: [
    { type: 'church', nearType: 'church', distance: 120, scale: 1.2 },
    { type: 'retire-landgoed', endOf: 'landgoed', distance: 150, scale: 0.85 },
    { type: 'retire-casino', endOf: 'casino', distance: 150, scale: 0.85 },
    { type: 'lake', x: 1400, y: 1560, scale: 1.0 },
    { type: 'mountain', x: 1350, y: 110, scale: 1.4 },
    { type: 'mountain', x: 1550, y: 125, scale: 1.1 },
    { type: 'mountain', x: 2250, y: 90, scale: 1.2 },
  ],
  // Voorgrond: zon en wolken staan altijd vóór al het andere, in de vrije ruimte boven het bord
  sky: [
    { type: 'sun', x: 2700, y: -60, scale: 1.5 },
    { type: 'cloud', x: 600, y: -80, scale: 1.3 }, { type: 'cloud', x: 1500, y: -50, scale: 1 }, { type: 'cloud', x: 2150, y: -95, scale: 1.2 },
  ],
  // Automatisch verspreid decor op plekken die vrij zijn van wegen (en van teksten). `near` + `range` zet het in de buurt van een weg.
  scatter: [
    // heuvels: niet tussen de bergen in (bovenin het midden) en nooit tegen de lucht aan
    { type: 'hill', count: 4, exclude: [[1000, 2750, 0, 470]] }, { type: 'houses', count: 3 },
    { type: 'tree', count: 22 }, { type: 'pine', count: 22 }, { type: 'birch', count: 10 }, { type: 'appletree', count: 5 },
    { type: 'bush', count: 26 }, { type: 'rock', count: 14 }, { type: 'stump', count: 4 }, { type: 'mushrooms', count: 5 },
    { type: 'flowers', count: 6 }, { type: 'sunflowers', count: 4 },
    { type: 'cows', count: 3, near: ['platteland'], range: [130, 330] }, { type: 'sheep', count: 2, near: ['platteland', 'volwassen'], range: [130, 330] },
    { type: 'barn', count: 1, near: ['platteland'], range: [140, 300] }, { type: 'haystack', count: 3, near: ['platteland'], range: [110, 300] },
    { type: 'fence', count: 2, near: ['platteland'], range: [110, 300] }, { type: 'windmill', count: 2, near: ['platteland', 'volwassen'], range: [150, 360] },
    { type: 'tulips', count: 2, near: ['platteland', 'liefde'], range: [130, 330] },
    { type: 'city', count: 2, near: ['stad'], range: [120, 300] },
    { type: 'pond', count: 2 }, { type: 'reeds', count: 4, near: ['reis'], range: [100, 260] },
    { type: 'tent', count: 2, near: ['reis', 'avontuur'], range: [100, 300] }, { type: 'bench', count: 3 }, { type: 'sign', count: 3 },
    { type: 'palm', count: 6, near: ['reis', 'landgoed', 'casino'], range: [100, 300] },
  ],
  // Tekst op het bord: de tekst zoekt zelf de dichtstbijzijnde vrije plek (nooit over een weg, vakje of decor heen)
  labels: [
    { text: 'JEUGD & OPLEIDING', x: 900, y: 1700, size: 40 },
    { text: 'STAD & PLATTELAND', x: 2250, y: 900, size: 34 },
    { text: 'LIEFDE & AVONTUUR', x: 1450, y: 900, size: 36 },
    { text: 'GEZIN & WONEN', x: 900, y: 260, size: 40 },
    { text: 'DE LATERE JAREN', x: 2200, y: 560, size: 36 },
    { text: 'PENSIOEN', x: 780, y: 440, size: 40 },
  ],
};

// Volgorde-aanpassingen na het genereren (de willekeurige reeks en de rest van het bord blijven daardoor ongewijzigd):
//  · Gezin & wonen: eerst het salaris, dan het (verplichte) eerste huis
//  · Gezin & wonen: eerst het salaris, dan de autohandel, direct gevolgd door de verzekeraar
{
  const swapSpaces = (segId, i, j, typeI, typeJ) => {
    const sg = board.segments.find((x) => x.id === segId);
    if (sg?.spaces[i]?.type === typeI && sg.spaces[j]?.type === typeJ) [sg.spaces[i], sg.spaces[j]] = [sg.spaces[j], sg.spaces[i]];
    else console.warn(`Levenspech: vakjes ${i} en ${j} in ${segId} konden niet worden omgedraaid`);
  };
  swapSpaces('gezin', 2, 3, 'house', 'payday');
  swapSpaces('gezin', 4, 7, 'car', 'payday');
}

// Bordcorrecties (ook ná het genereren, zodat de willekeurige reeks en de rest van het bord ongewijzigd blijven):
//  · Er is maar ÉÉN autohandel (in Gezin & wonen, een verplichte stop; in de keuze zelf mag je wel overslaan): de andere worden gewone kaarten.
//  · Er zijn maar TWEE huizenvakjes: het eerste (Gezin & wonen) is verplicht en je stopt er; het tweede (Gezin, latere jaren) is niet verplicht en je stopt er niet.
//  · Er is geen verzekeraar-vakje meer: verzekeringen koop je via de knop tijdens je beurt.
{
  const toCard = (segId, type) => {
    const sg = board.segments.find((x) => x.id === segId);
    let n = 0;
    sg?.spaces.forEach((sp, i) => { if (sp.type === type) { sg.spaces[i] = { type: 'card' }; n += 1; } });
    if (!n) console.warn(`Levenspech: geen ${type}-vakje gevonden in ${segId} om te vervangen`);
  };
  toCard('veilig', 'car');
  toCard('later', 'car');
  toCard('later', 'house');
  toCard('gezin', 'insurance');
  toCard('gezin2', 'insurance');
}

// Regel: na de kerk komen geen liefde-vakjes meer (je hebt dan al een partner gekozen of niet meer te kiezen).
// Een liefde-vakje dat per ongeluk na de kerk valt, wordt een gewone kaart.
{
  const AFTER_CHURCH = ['gezin', 'veilig', 'risico', 'avontuur', 'gezin2', 'later', 'landgoed', 'casino'];
  const trouwen = board.segments.find((x) => x.id === 'trouwen');
  const churchAt = trouwen.spaces.findIndex((x) => x.type === 'church');
  trouwen.spaces.forEach((x, i) => { if (i > churchAt && x.type === 'love') trouwen.spaces[i] = { type: 'card' }; });
  board.segments.filter((x) => AFTER_CHURCH.includes(x.id)).forEach((x) => x.spaces.forEach((sp, i) => { if (sp.type === 'love') x.spaces[i] = { type: 'card' }; }));
}

// Bruggen en wisselen:
//  · De lange brug (stuk 'later', op weg naar de keuze voor pensioen): het gedeelte over de andere wegen krijgt 7 vakjes (was 2) en daarvan
//    zijn er 2 salarisvakjes (was 1). Ze worden na het genereren ingevoegd met een eigen vaste reeks, zodat de rest van het bord ongewijzigd blijft.
//  · De laatste "beroep ruilen" en de laatste "verplicht een nieuwe baan" krijgen een extra zinnetje (note) in hun popup.
{
  const later = board.segments.find((x) => x.id === 'later');
  const forkAt = later.spaces.findIndex((x) => x.type === 'fork');
  let a = 20261221;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const [lo, hi] = RANGE.late;
  const amount = (from, to) => lo + Math.round(((hi - lo) / 5000) * (from + (to - from) * rnd())) * 5000;
  const bonus = () => { const [t, x] = BONUS_TEXTS.late[Math.floor(rnd() * BONUS_TEXTS.late.length)]; return S('bonus', { amount: amount(0, 0.7), title: t, text: x }); };
  const expense = () => { const [t, x] = EXPENSE_TEXTS.late[Math.floor(rnd() * EXPENSE_TEXTS.late.length)]; return S('expense', { amount: amount(0, 0.8), title: t, text: x }); };
  // op de brug (na het bestaande salaris en de kaart): bonus, kosten, SALARIS, kaart, bonus
  later.spaces.splice(forkAt, 0, bonus(), expense(), S('payday'), S('card'), bonus());

  const lastOf = (type) => board.segments.flatMap((sg) => sg.spaces).filter((sp) => sp.type === type).pop();
  const NOTE = 'Het is nooit te laat om te switchen van carrière.';
  [lastOf('swapjob'), lastOf('newjob')].forEach((sp) => { if (sp) sp.note = NOTE; });
}

// Het platteland heeft een vaste volgorde: geldprijs, onverwachte kosten, onbekende kaart, geldprijs, levenswegkaart, geldprijs, levenswegkaart, liefde.
// Een vakje dat al het juiste type heeft blijft zoals het was; de rest wordt na het genereren aangepast met een eigen vaste reeks,
// zodat de rest van het bord ongewijzigd blijft.
{
  const pl = board.segments.find((x) => x.id === 'platteland');
  const ORDER = ['bonus', 'expense', 'mystery', 'bonus', 'card', 'bonus', 'card', 'love'];
  let a = 20261222;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const [lo, hi] = RANGE.early;
  const amount = (to) => lo + Math.round(((hi - lo) / 5000) * to * rnd()) * 5000;
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  ORDER.forEach((type, i) => {
    if (pl.spaces[i]?.type === type) return;
    if (type === 'bonus') { const [t, x] = pick(BONUS_TEXTS.early); pl.spaces[i] = S('bonus', { amount: amount(0.7), title: t, text: x }); }
    else if (type === 'expense') { const [t, x] = pick(EXPENSE_TEXTS.early); pl.spaces[i] = S('expense', { amount: amount(0.8), title: t, text: x }); }
    else pl.spaces[i] = S(type);
  });
}
