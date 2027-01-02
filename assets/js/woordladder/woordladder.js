// =================================================================
// WOORDLADDER (games/woordladder.html)
// -----------------------------------------------------------------
// Van het beginwoord naar het eindwoord, steeds 1 letter vervangen,
// elke tussenstap is een bestaand woord. Nederlands of Engels, 4 of 5 letters.
//
// Typen: het hele woord, of met de pijltjes een letter van het laatste woord
// kiezen en dan 1 letter intikken (de rest wordt overgenomen).
//
// Woorden: de bestaande lijst (word-list-nl.json / word-list.json) + woordladder-nl/en.json
// (gewone woorden als aanvulling, en de makkelijke begin-/eindwoorden).
// Elke ladder wordt zo gekozen dat hij met gewone woorden op te
// lossen is; "het kan in X stappen" telt alle geaccepteerde woorden.
// =================================================================

import { prefersReducedMotion, siteRootUrl } from '../modules/utils.js';

const LENGTHS = [4, 5];
const LANGS = {
  nl: { label: 'NL', files: ['word-list-nl.json', 'woordladder-nl.json'] },
  en: { label: 'EN', files: ['word-list.json', 'woordladder-en.json'] },
};
const LANG_KEY = 'woordladder-lang';
const PREF_KEY = 'woordladder-length';
const STEPS = { min: 3, max: 6 };   // lengte van de kortste weg (met gewone woorden)
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

const normalize = (w) => w.toUpperCase().normalize('NFD').replace(/[^A-Z]/g, '');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const differences = (a, b) => [...a].filter((ch, i) => ch !== b[i]).length;

/** Buren van elk woord: alle woorden die precies 1 letter verschillen. */
function buildGraph(words) {
  const buckets = new Map();
  words.forEach((w) => {
    for (let i = 0; i < w.length; i += 1) {
      const key = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(w);
    }
  });
  const graph = new Map([...words].map((w) => [w, new Set()]));
  buckets.forEach((list) => list.forEach((a) => list.forEach((b) => { if (a !== b) graph.get(a).add(b); })));
  return graph;
}

/** Breadth-first: afstand vanaf `from` tot elk bereikbaar woord. */
function distances(graph, from) {
  const dist = new Map([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i += 1) {
    const w = queue[i];
    graph.get(w).forEach((n) => { if (!dist.has(n)) { dist.set(n, dist.get(w) + 1); queue.push(n); } });
  }
  return dist;
}

export function initWoordladder() {
  const app = document.getElementById('woordladderApp');
  if (!app) return;

  const els = {
    picker: document.getElementById('wlLengthPicker'),
    langPicker: document.getElementById('wlLangPicker'),
    status: document.getElementById('wlStatus'),
    goal: document.getElementById('wlGoal'),
    ladder: document.getElementById('wlLadder'),
    keyboard: document.getElementById('wlKeyboard'),
    undo: document.getElementById('wlUndo'),
    restart: document.getElementById('wlRestart'),
    fresh: document.getElementById('wlNew'),
  };

  let length = 4;
  try { const saved = Number(localStorage.getItem(PREF_KEY)); if (LENGTHS.includes(saved)) length = saved; } catch { /* geen opslag */ }

  let lang = 'nl';
  try { const saved = localStorage.getItem(LANG_KEY); if (LANGS[saved]) lang = saved; } catch { /* geen opslag */ }

  const cache = {};       // per taal
  let data = null;        // per lengte: { all, starts, simpleGraph, graph }
  let puzzle = null;      // { start, target, best }
  let chain = [];         // gespeelde woorden, chain[0] = begin
  let draft = '';         // wat er getypt is
  let selected = null;    // gekozen plek in het laatste woord (pijltjes of aantikken)
  let rejected = false;   // het getypte woord is afgekeurd: de volgende letter begint opnieuw
  let last = '';          // vorige ladder, om niet twee keer dezelfde te krijgen

  const current = () => chain[chain.length - 1];
  const solved = () => current() === puzzle.target;

  async function load(code) {
    if (cache[code]) return cache[code];
    const read = async (file) => {
      const res = await fetch(siteRootUrl(`assets/data/words/${file}`));
      if (!res.ok) throw new Error(`${file}: ${res.status}`);
      return res.json();
    };
    const [base, extra] = await Promise.all(LANGS[code].files.map(read));
    const sets = {};
    LENGTHS.forEach((len) => {
      const simple = extra[len].split(' ');
      const all = new Set([...simple, ...Object.values(base[len]).flat().map(normalize).filter((w) => w.length === len)]);
      sets[len] = { all, starts: extra.start[len].split(' '), simpleGraph: buildGraph(new Set(simple)), graph: buildGraph(all) };
    });
    cache[code] = sets;
    return sets;
  }

  /** Woordenlijst van de gekozen taal ophalen en een nieuwe ladder beginnen. */
  function switchLanguage() {
    const wanted = lang;
    data = null;
    puzzle = null;
    say('Woordenlijst laden…');
    return load(wanted).then((sets) => {
      if (wanted !== lang) return;   // intussen alweer gewisseld
      data = sets;
      newGame();
    }).catch((err) => {
      console.error('Woordladder:', err);
      say('De woordenlijst kon niet geladen worden. Ververs de pagina.', 'error');
    });
  }

  /** Makkelijk begin en eind, een paar stappen uit elkaar. */
  function makePuzzle() {
    const { starts, simpleGraph, graph } = data[length];
    const easy = new Set(starts);
    for (let attempt = 0; attempt < 400; attempt += 1) {
      const start = pick(starts);
      if (start === last) continue;
      const near = distances(simpleGraph, start);
      const full = distances(graph, start);
      const targets = [...near.keys()].filter((w) => easy.has(w)
        && near.get(w) <= STEPS.max && full.get(w) >= STEPS.min
        && differences(start, w) >= 3);
      if (targets.length) {
        const target = pick(targets);
        last = start;
        // de Engelse lijst zit vol namen en rare woorden: tel daar de weg met gewone woorden
        return { start, target, best: (lang === 'en' ? near : full).get(target) };
      }
    }
    throw new Error('Geen ladder gevonden');
  }

  function newGame(keep = false) {
    if (!keep) puzzle = makePuzzle();
    chain = [puzzle.start];
    draft = '';
    selected = null;
    rejected = false;
    say(`Verander steeds 1 letter. Het kan in ${puzzle.best} stappen.`);
    render();
  }

  function say(text, kind = '') {
    els.status.textContent = text;
    els.status.className = `ttt-status${kind ? ` wl-status-${kind}` : ''}`;
  }

  // ---------------------------------------------------------------
  // Tekenen
  // ---------------------------------------------------------------

  const cells = (word, extra = () => '') => [...word.padEnd(length, ' ')]
    .map((ch, i) => `<span class="wordle-cell ${extra(ch, i)}">${ch.trim()}</span>`).join('');
  const matching = (ch, i) => (ch === puzzle.target[i] ? 'wordle-cell-correct' : '');

  function render() {
    els.ladder.style.setProperty('--wordle-cols', length);
    els.goal.style.setProperty('--wordle-cols', length);
    els.goal.innerHTML = cells(puzzle.target, () => 'wl-cell-goal');

    const done = solved();
    const rows = chain.map((word, n) => {
      const isCurrent = n === chain.length - 1 && !done;
      const label = n === 0 ? 'start' : n;
      const body = isCurrent
        ? [...word].map((ch, i) => `<button type="button" class="wordle-cell wl-pick ${matching(ch, i)}" data-pos="${i}" aria-pressed="${selected === i}" aria-label="Letter ${i + 1}: ${ch}, vervangen">${ch}</button>`).join('')
        : cells(word, matching);
      return `<div class="wl-row"><span class="wl-step">${label}</span><div class="wl-word">${body}</div></div>`;
    });
    if (!done) {
      rows.push(`<div class="wl-row wl-input"><span class="wl-step">?</span><div class="wl-word">${cells(draft, (ch, i) => [ch.trim() ? 'wordle-cell-filled' : '', selected === i ? 'wl-cell-target' : '', rejected ? 'wordle-cell-invalid' : ''].join(' '))}</div></div>`);
    }
    els.ladder.innerHTML = rows.join('');
    els.undo.disabled = chain.length < 2;
    els.restart.disabled = chain.length < 2;
    els.keyboard.classList.toggle('hidden', done);
  }

  function reveal() {
    const node = els.ladder.lastElementChild;
    const r = node.getBoundingClientRect();
    const room = els.keyboard.classList.contains('hidden') ? window.innerHeight : window.innerHeight - 16;
    if (r.bottom > room || r.top < 80) node.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
  }

  function reject(message) {
    say(message, 'error');
    rejected = true;
    selected = null;
    render();
    els.ladder.querySelector('.wl-input .wl-word')?.classList.add('wordle-cell-shake');
  }

  // ---------------------------------------------------------------
  // Spelen
  // ---------------------------------------------------------------

  function submit(word) {
    if (word.length < length) { reject(`Typ een woord van ${length} letters.`); return; }
    const diff = differences(word, current());
    if (diff === 0) { reject('Dat is hetzelfde woord.'); return; }
    if (diff > 1) { reject('Je mag maar 1 letter vervangen.'); return; }
    if (!data[length].all.has(word)) { reject(`${word} staat niet in de woordenlijst.`); return; }
    if (chain.includes(word)) { reject(`${word} heb je al gebruikt.`); return; }
    chain.push(word);
    draft = '';
    selected = null;
    rejected = false;
    if (solved()) {
      const steps = chain.length - 1;
      const verdict = steps > puzzle.best ? `! Het kan in ${puzzle.best}.` : steps < puzzle.best ? ', nog korter dan verwacht!' : lang === 'en' ? ', heel netjes!' : ', korter kan niet!';
      say(`🎉 Gelukt in ${steps} stappen${verdict}`, 'win');
    } else {
      say(`${chain.length - 1} ${chain.length === 2 ? 'stap' : 'stappen'} gezet. Het kan in ${puzzle.best}.`);
    }
    render();
    reveal();
  }

  /** Pijltjes: eerste druk kiest de 1e letter, daarna schuift de keuze (rond). */
  function move(step) {
    selected = selected === null ? 0 : (selected + step + length) % length;
    say(`Typ de nieuwe letter voor plek ${selected + 1}.`);
    render();
  }

  function type(key) {
    if (!puzzle || solved()) return;
    if (key === 'ENTER') { submit(draft); return; }
    if (key === 'LEFT') { move(-1); return; }
    if (key === 'RIGHT') { move(1); return; }
    if (key === 'BACK') { draft = selected === null ? draft.slice(0, -1) : ''; selected = null; rejected = false; render(); return; }
    if (selected !== null) {
      // het laatste woord overnemen, met de nieuwe letter op de gekozen plek
      draft = current().slice(0, selected) + key + current().slice(selected + 1);
      rejected = false;
      say('Druk op Enter om dit woord in te voeren.');
      render();
      return;
    }
    if (rejected) { draft = ''; rejected = false; }
    if (draft.length < length) { draft += key; render(); }
  }

  function buildKeyboard() {
    const key = (k, label = k, cls = '') => `<button type="button" class="wordle-key ${cls}" data-key="${k}">${label}</button>`;
    els.keyboard.innerHTML = KEY_ROWS.map((row) => `<div class="wordle-key-row">${[...row].map((k) => key(k)).join('')}</div>`).join('')
      + `<div class="wordle-key-row wordle-key-row-actions">${key('LEFT', '◀', 'wl-key-arrow')}${key('ENTER', 'Enter', 'wordle-key-action wordle-key-enter')}${key('RIGHT', '▶', 'wl-key-arrow')}${key('BACK', '⌫', 'wordle-key-action wordle-key-back')}</div>`;
  }

  function buildPicker() {
    const pill = (on, attr, label) => `<button type="button" class="wordle-length-pill${on ? ' wordle-length-pill-active' : ''}" ${attr} aria-pressed="${on}">${label}</button>`;
    els.picker.innerHTML = LENGTHS.map((len) => pill(len === length, `data-length="${len}"`, len)).join('');
    els.langPicker.innerHTML = Object.entries(LANGS).map(([code, l]) => pill(code === lang, `data-lang="${code}"`, l.label)).join('');
  }

  els.langPicker.addEventListener('click', (e) => {
    const code = e.target.closest('[data-lang]')?.dataset.lang;
    if (!code || code === lang) return;
    lang = code;
    last = '';
    try { localStorage.setItem(LANG_KEY, code); } catch { /* geen opslag */ }
    buildPicker();
    switchLanguage();
  });

  els.picker.addEventListener('click', (e) => {
    const len = Number(e.target.closest('[data-length]')?.dataset.length);
    if (!len || len === length || !data) return;
    length = len;
    try { localStorage.setItem(PREF_KEY, String(len)); } catch { /* geen opslag */ }
    buildPicker();
    newGame();
  });
  els.keyboard.addEventListener('click', (e) => {
    const key = e.target.closest('[data-key]')?.dataset.key;
    if (key) type(key);
  });
  els.ladder.addEventListener('click', (e) => {
    const pos = e.target.closest('[data-pos]')?.dataset.pos;
    if (pos === undefined) return;
    selected = selected === Number(pos) ? null : Number(pos);
    if (selected !== null) say(`Typ de nieuwe letter voor plek ${selected + 1}.`);
    render();
  });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    // Enter op een knop of link is gewoon die knop indrukken, behalve als er een woord klaarstaat
    // (anders zou Enter na een klik op "Nieuwe ladder" weer een nieuwe ladder maken)
    if (e.key === 'Enter' && !draft && e.target.closest?.('button:not([data-key]):not([data-pos]), a')) return;
    const key = e.key === 'Enter' ? 'ENTER' : e.key === 'Backspace' ? 'BACK' : e.key === 'ArrowLeft' ? 'LEFT' : e.key === 'ArrowRight' ? 'RIGHT' : /^[a-z]$/i.test(e.key) ? e.key.toUpperCase() : null;
    if (!key) return;
    e.preventDefault();
    type(key);
  });
  els.undo.addEventListener('click', () => {
    if (chain.length < 2) return;
    chain.pop();
    draft = '';
    selected = null;
    rejected = false;
    say(`Stap terug. Het kan in ${puzzle.best} stappen.`);
    render();
  });
  els.restart.addEventListener('click', () => newGame(true));
  els.fresh.addEventListener('click', () => { if (data) newGame(); });

  buildPicker();
  buildKeyboard();
  // teruggeven: main.js toont de pagina pas als de eerste ladder er staat
  return switchLanguage();
}
