// =================================================================
// LEVENSPECH — SPELERS AANMAKEN (startscherm)
// -----------------------------------------------------------------
// Per speler: naam, karakter (kant-en-klaar of zelf samenstellen), kleur,
// startgeld en startvoertuig. 1 t/m 4 spelers; spelers toevoegen en
// verwijderen kan tot het spel begint. De laatste keuze wordt onthouden.
// =================================================================
import { escapeHtml } from '../modules/utils.js';
import { characterSvg, passengersOf } from './art.js';
import { playerVehicleHtml, genderOf } from './visuals.js';
import { eur } from './dialogs.js';

const SETUP_KEY = 'levenspech-setup-v1';
const GENDERS = [{ id: 'f', label: 'Vrouw' }, { id: 'm', label: 'Man' }];

export function createSetup({ root, statics, getContent, hasSave, onStart, onResume }) {
  const { playerDefaults: D, appearanceOptions: A, avatarPresets: P } = statics;

  const avatarOf = (a) => ({ presetId: a.id, gender: a.gender, skin: a.skin, hair: a.hair, hairStyle: a.hairStyle, accessory: a.accessory });

  // Standaard: speler 1 = 1e karakter en 1e kleur uit het keuzemenu, speler 2 = 2e karakter en 2e kleur, enzovoort.
  function defaultPlayer(i) {
    const preset = P[i % P.length];
    return {
      name: D.names[i] || `Speler ${i + 1}`,
      color: D.colors[i % D.colors.length].value,
      avatar: avatarOf(preset),
      path: 'student', // 'student' of 'work': bepaalt startgeld en welke banen je krijgt
    };
  }

  // Niets onthouden tussen bezoeken: elke keer start je met het standaardaantal spelers (2), op volgorde
  // met "Speler 1", "Speler 2", ..., het 1e/2e/... karakter en de 1e/2e/... kleur. (Een opgeslagen spel
  // blijft via "Doorgaan" zijn eigen namen, karakters en kleuren houden.)
  try { localStorage.removeItem(SETUP_KEY); } catch { /* geen toegang */ } // keuzes uit oudere versies opruimen
  let players = Array.from({ length: D.startPlayers }, (_, i) => defaultPlayer(i));

  const persist = () => {}; // bewust leeg: de keuzes op dit scherm worden niet bewaard

  function preview(p) {
    const content = getContent();
    const def = content.vehicles.find((v) => v.id === D.startVehicle) || content.vehicles[0];
    const tmp = { ...p, children: [], partner: null };
    return playerVehicleHtml(tmp, def, { className: 'lp-setup-vehicle', passengers: passengersOf(tmp) });
  }

  function chips(list, current, attr, i) {
    return list.map((o) => `<button type="button" class="lp-chip" data-act="${attr}" data-i="${i}" data-v="${escapeHtml(o.id)}" aria-pressed="${current === o.id}">${escapeHtml(o.label)}</button>`).join('');
  }
  function swatches(list, current, attr, i) {
    return list.map((c) => `<button type="button" class="lp-swatch" data-act="${attr}" data-i="${i}" data-v="${escapeHtml(c)}" style="--s:${c}" aria-label="${escapeHtml(c)}" aria-pressed="${current === c}"></button>`).join('');
  }

  function render() {
    const content = getContent();
    const rules = content.gameRules;
    const sp = rules.startPaths;
    const used = new Set(players.map((p) => p.color));
    // Wat krijg je bij de start? Eigen geld en/of een lening van de bank (student).
    const loanRepay = (amount) => rules.loan.repay * Math.max(1, Math.round(amount / (rules.loan.unit || amount)));
    const startText = (x) => {
      const parts = [];
      if (x.money > 0) parts.push(`${eur(x.money)} eigen geld`);
      if (x.loan > 0) parts.push(`een lening van ${eur(x.loan)} van de bank (aan het eind betaal je ${eur(loanRepay(x.loan))} terug)`);
      return parts.length ? parts.join(' en ') : 'zonder startgeld';
    };
    root.innerHTML = `
      <div class="lp-setup-head">
        <h2>Wie doen er mee?</h2>
        <p>Maak tot ${D.maxPlayers} spelers aan. Kies een karakter, een kleur en je startgeld.</p>
      </div>
      <div class="lp-setup-grid" data-cells="${players.length + (players.length < D.maxPlayers ? 1 : 0)}">
        ${players.map((p, i) => `
        <section class="lp-pcard" style="--pc:${p.color}" aria-label="Speler ${i + 1}">
          <header class="lp-pcard-head">
            <span class="lp-pcard-num">${i + 1}</span>
            <input type="text" class="lp-name" data-i="${i}" data-default="${escapeHtml(defaultPlayer(i).name)}" value="${escapeHtml(p.name)}" maxlength="20" aria-label="Naam van speler ${i + 1}" placeholder="Naam">
            ${players.length > D.minPlayers ? `<button type="button" class="lp-iconbtn" data-act="remove" data-i="${i}" aria-label="Speler ${i + 1} verwijderen" title="Verwijderen">✕</button>` : ''}
          </header>
          <div class="lp-pcard-preview">
            <div class="lp-pcard-char">${characterSvg(p.avatar, { size: 96, shirt: p.color, title: p.name })}</div>
            <div class="lp-pcard-car">${preview(p)}</div>
          </div>

          <p class="lp-field-label">Karakter</p>
          <div class="lp-avatars" role="group" aria-label="Karakter kiezen">
            ${P.map((a) => `<button type="button" class="lp-avatar-btn" data-act="preset" data-i="${i}" data-v="${a.id}" aria-pressed="${p.avatar.presetId === a.id}" title="${escapeHtml(a.label)}">${characterSvg(a, { size: 44, shirt: p.color, title: a.label })}</button>`).join('')}
          </div>
          <details class="lp-customize">
            <summary>🎨 Uiterlijk aanpassen</summary>
            <p class="lp-field-label">Man of vrouw</p><div class="lp-chips">${chips(GENDERS, p.avatar.gender, 'gender', i)}</div>
            <p class="lp-field-label">Huidskleur</p><div class="lp-swatches">${swatches(A.skins, p.avatar.skin, 'skin', i)}</div>
            <p class="lp-field-label">Haarkleur</p><div class="lp-swatches">${swatches(A.hairColors, p.avatar.hair, 'hair', i)}</div>
            <p class="lp-field-label">Kapsel</p><div class="lp-chips">${chips(A.hairStyles, p.avatar.hairStyle, 'hairStyle', i)}</div>
            <p class="lp-field-label">Extra</p><div class="lp-chips">${chips(A.accessories, p.avatar.accessory, 'accessory', i)}</div>
          </details>

          <p class="lp-field-label">Kleur</p>
          <div class="lp-swatches" role="group" aria-label="Spelerskleur">
            ${D.colors.map((c) => {
    const taken = used.has(c.value) && p.color !== c.value;
    return `<button type="button" class="lp-swatch" data-act="color" data-i="${i}" data-v="${c.value}" style="--s:${c.value}" aria-label="${c.label}${taken ? ' (al in gebruik)' : ''}" aria-pressed="${p.color === c.value}" ${taken ? 'disabled' : ''} title="${c.label}"></button>`;
  }).join('')}
          </div>

          <p class="lp-field-label">Jouw start</p>
          <div class="lp-paths" role="radiogroup" aria-label="Student of werkend">
            <button type="button" class="lp-path" role="radio" aria-checked="${p.path !== 'work'}" data-act="path" data-i="${i}" data-v="student"><b>🎓 Student</b><span>Start met ${startText(sp.student)}. Langere studieroute, grotere kans op topbanen.</span></button>
            <button type="button" class="lp-path" role="radio" aria-checked="${p.path === 'work'}" data-act="path" data-i="${i}" data-v="work"><b>🔨 Werkend</b><span>Start met ${startText(sp.work)}. Kortere route, maar nooit de ${sp.work.excludeTopCareers} best betaalde banen.</span></button>
          </div>
        </section>`).join('')}
        ${players.length < D.maxPlayers ? `<button type="button" class="lp-add" data-act="add"><span aria-hidden="true">➕</span><b>Speler toevoegen</b><small>${players.length} van ${D.maxPlayers}</small></button>` : ''}
      </div>
      <div class="lp-setup-actions" data-cells="${players.length + (players.length < D.maxPlayers ? 1 : 0)}" data-resume="${hasSave()}">
        <button type="button" class="btn btn-primary lp-start" data-act="start">🎡 Start Levenspech</button>
        ${hasSave() ? '<button type="button" class="btn btn-outline" data-act="resume">▶️ Doorgaan met opgeslagen spel</button>' : ''}
      </div>
      <details class="lp-rules">
        <summary>Spelregels in het kort</summary>
        <ul>
          <li><strong>Doel:</strong> kom zo rijk mogelijk aan bij je pensioen. Contant geld, je huis, je voertuig, beleggingen en je kinderen tellen mee; leningen gaan eraf.</li>
          <li><strong>Draaien:</strong> sleep het rad in een cirkel en laat los. De uitkomst is het aantal vakjes dat je vooruit gaat.</li>
          <li><strong>Stopvakjes:</strong> bij een splitsing, de kerk, een carrièrekeuze, beroep ruilen, de autohandel, het eerste huis en het pensioen moet je altijd stoppen. Daarna mag je vaak nog een keer draaien. Salarisvakjes betalen ook als je er alleen langs komt.</li>
          <li><strong>Gezin:</strong> vind een partner (vóór de kerk), trouw (bij de kerk is trouwen verplicht: heb je dan nog geen partner, dan kies je er een) en krijg maximaal ${rules.baby.maxChildren} kinderen (met een kleine kans op een twee-eiige tweeling). Het hele gezin rijdt mee; elk voertuig heeft een eigen aantal plekken. Zit je voertuig vol, dan verdwijnt een kindje spontaan, samen met zijn Levenspech-kaart.</li>
          <li><strong>Onbekende kaarten:</strong> die krijg je op de gele vakjes met het oranje Levenspech-kaartje, bij een bruiloft, bij elke baby en bij het kopen van een huis of voertuig. Wat erop staat zie je pas aan het einde: winst of verlies.</li>
          <li><strong>Cijfers:</strong> koop voor ${eur(rules.numbers.cost)} een cijfer van het rad. Elke keer dat iemand dat cijfer draait, krijg jij ${eur(rules.numbers.payout)}.</li>
          <li><strong>Verzekeren:</strong> een verzekering vergoedt ${Math.round(rules.insurance.coverage * 100)}% van de schade aan je huis of voertuig. Je koopt hem met de knop "Verzekering kopen" tijdens je beurt, voordat je draait.</li>
          <li><strong>Geld:</strong> studenten starten met een lening van de bank, werkenden met eigen startkapitaal. Kun je een verplichte betaling niet doen, dan leent de bank je ${eur(rules.loan.unit)}. Aan het eind betaal je ${eur(rules.loan.repay)} per lening terug.</li>
          <li><strong>Pensioen:</strong> wie als eerste binnenkomt krijgt de hoogste bonus (${eur(rules.retirement.orderBonus[0])}, daarna ${rules.retirement.orderBonus.slice(1).map(eur).join(', ')}).</li>
        </ul>
      </details>`;
  }

  function nextFreeColor() {
    const used = new Set(players.map((p) => p.color));
    return D.colors.find((c) => !used.has(c.value))?.value || D.colors[0].value;
  }

  function nextFreePreset() {
    const used = new Set(players.map((p) => p.avatar.presetId));
    return P.find((a) => !used.has(a.id)) || P[players.length % P.length];
  }

  root.addEventListener('input', (e) => {
    if (e.target.classList.contains('lp-name')) { players[Number(e.target.dataset.i)].name = e.target.value; persist(); }
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT') return;
    const act = b.dataset.act;
    const i = Number(b.dataset.i);
    const v = b.dataset.v;
    const open = [...root.querySelectorAll('.lp-customize')].map((d) => d.open);
    if (act === 'add' && players.length < D.maxPlayers) players.push({ ...defaultPlayer(players.length), color: nextFreeColor(), avatar: avatarOf(nextFreePreset()) });
    else if (act === 'remove' && players.length > D.minPlayers) {
      players.splice(i, 1);
      // Standaardnamen ("Speler 3") schuiven mee met de nieuwe plek; zelfgekozen namen blijven staan.
      players.slice(i).forEach((q, k) => { if (q.name === defaultPlayer(i + k + 1).name) q.name = defaultPlayer(i + k).name; });
    }
    else if (act === 'preset') { players[i].avatar = avatarOf(P.find((x) => x.id === v)); }
    else if (act === 'skin' || act === 'hair' || act === 'hairStyle' || act === 'accessory' || act === 'gender') { players[i].avatar = { ...players[i].avatar, presetId: 'custom', [act]: v }; }
    else if (act === 'color') players[i].color = v;
    else if (act === 'path') players[i].path = v === 'work' ? 'work' : 'student';
    else if (act === 'start') { start(); return; }
    else if (act === 'resume') { onResume(); return; }
    else return;
    persist();
    render();
    root.querySelectorAll('.lp-customize').forEach((d, k) => { d.open = Boolean(open[k]); });
    if (act === 'add') root.querySelector('.lp-pcard:last-of-type .lp-name')?.focus();
  });

  function start() {
    if (players.length < D.minPlayers) return; // Levenspech speel je met minstens twee spelers
    const content = getContent();
    const seen = new Map();
    const setups = players.map((p, i) => {
      let name = (p.name || '').trim() || `Speler ${i + 1}`;
      const n = (seen.get(name.toLowerCase()) || 0) + 1;
      seen.set(name.toLowerCase(), n);
      if (n > 1) name = `${name} ${n}`;
      const path = p.path === 'work' ? 'work' : 'student';
      return { name, color: p.color, avatar: { ...p.avatar }, path, startMoney: content.gameRules.startPaths[path].money, vehicleId: D.startVehicle };
    });
    persist();
    onStart(setups);
  }

  /** Na afloop: alleen het aantal spelers en hun namen blijven staan; kleur, karakter en route (student/werkend) kies je opnieuw. */
  function prefill(names) {
    players = names.slice(0, D.maxPlayers).map((name, i) => ({ ...defaultPlayer(i), name }));
    persist();
    render();
  }

  render();
  return { render, prefill, get players() { return players; } };
}
