// =================================================================
// GANZENBORD — SPELBESTURING IN DE BROWSER
// Verbindt startscherm, bord/camera, dobbelsteen, animaties en regels.
// Na elke worp wordt het spel bewaard (localStorage).
// =================================================================
import { escapeHtml } from '../modules/utils.js';
import * as E from './engine.js';
import { itemById, useItem, owner, ROWS } from './items.js';
import { openShop } from './shop.js';
import { modeById } from './modes/index.js';
import { layoutBoard } from './geometry.js';
import { createBoardView } from './board-view.js';
import { createDie, planThrows, DIE_GAP } from './die.js';
import { createSetup } from './setup.js';
import { gooseSvg } from './art.js';
import { icon } from './icons.js';
import { tileScene, sceneOptions } from './tiles.js';
import { setWait, holdSign, holding } from './poses.js';
import { ANIMATIONS, walk, dive, put, posOf, say, burst, sleep, floater } from './fx.js';
import { sfx, setSound } from './sound.js';

const SAVE = 'ganzenbord-save-v1';
const PREFS = 'ganzenbord-prefs';
const CHEERS = ['Hup gans!', 'Toppie!', 'Lekker bezig!', 'Zet hem op!', 'WAUW!'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const between = (a, b) => a + Math.random() * (b - a);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* geen opslag */ } };

export function initGanzenbord() {
  const root = document.getElementById('gbApp');
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const el = { setup: $('#gbSetup'), game: $('#gbGame'), score: $('#gbScore'), board: $('#gbBoard'), live: $('#gbLive'), throwBtn: $('#gbThrow'), story: $('#gbStory'), results: $('#gbResults'), modal: $('#gbModal') };
  const throwLabel = el.throwBtn.querySelector('span');
  const prefs = { sound: false, noStories: false, firstWins: false, ...read(PREFS) };
  setSound(prefs.sound);

  let mode; let state; let view; let layout; let dice = []; let tokens = []; let shown = [];
  let run = 0;
  let throwNow = null;
  const debug = { forced: [] };

  const setup = createSetup({
    root: el.setup,
    prefs,
    onPref: (k) => { prefs[k] = !prefs[k]; write(PREFS, prefs); if (k === 'sound') { setSound(prefs.sound); sfx.gak(); } },
    hasSave: () => Boolean(read(SAVE)?.state),
    onStart: (modeId, players) => { mode = modeById(modeId); open(E.createState(mode, players)); },
    onResume: () => { const s = read(SAVE); if (s?.state) { mode = modeById(s.state.modeId); open(s.state); } },
  });
  const save = () => write(SAVE, state.finished ? null : { state });
  const announce = (text) => { el.live.textContent = text; }; // alleen voor schermlezers

  // ---- posities ------------------------------------------------------
  /** Waar een gans op een vak staat; meerdere ganzen op één vak schuiven een stukje op. */
  function spot(n, id) {
    const t = view.tileAt(n);
    const here = shown.map((s, i) => (s.pos === n ? i : -1)).filter((i) => i >= 0 && i !== id);
    const k = here.filter((i) => i < id).length;
    const count = here.length + 1;
    const k2 = Math.min(1, t.w / 128);
    if (n === 0) return { x: t.x + (k - (count - 1) / 2) * Math.min(52, 170 / count), y: t.y + 22 * k2 };
    if (count === 1) return { x: t.x, y: t.y + 22 * k2 };
    const cols = Math.ceil(Math.sqrt(count));
    return { x: t.x + ((k % cols) - (cols - 1) / 2) * 36 * k2, y: t.y + (6 + Math.floor(k / cols) * 34) * k2 };
  }
  /** Kijk in de richting waarin je bij de volgende beurt loopt. */
  function lookAhead(tok, pos) {
    const here = view.tileAt(pos);
    for (let k = 3; pos + k < mode.lastTile; k += 3) {
      const dx = view.tileAt(pos + k).x - here.x;
      if (Math.abs(dx) > 20) { tok.classList.toggle('is-left', dx < 0); return; }
    }
  }
  /** Volg een gans, ook als hij door de lucht vliegt. */
  const followGoose = (i) => view.follow(() => { const p = posOf(tokens[i]); return { x: p.x, y: p.y - (Number(tokens[i].dataset.lift) || 0) }; });
  function arrange() {
    tokens.forEach((tok, i) => {
      if (state.players[i].rank && shown[i].pos === mode.lastTile) return;
      const p = spot(shown[i].pos, i);
      tok.classList.toggle('is-crowded', shown.filter((s) => s.pos === shown[i].pos).length > 2);
      put(tok, p.x, p.y);
      lookAhead(tok, shown[i].pos);
    });
  }
  const pose = (i) => setWait(tokens[i], state.players[i], shown[i].kind, shown[i].well || shown[i].skip);

  // ---- scorebord ------------------------------------------------------
  const stopBtn = document.createElement('button');
  stopBtn.type = 'button';
  stopBtn.className = 'gb-chip gb-stop';
  stopBtn.textContent = 'Stoppen';
  stopBtn.hidden = true;
  $('.gb-stage').append(stopBtn);
  stopBtn.onclick = async () => {
    const id = run;
    if (!await ask('Stoppen?', 'Het spel stopt direct en je gaat naar het winnaarsscherm.') || id !== run) return;
    run += 1;
    throwNow = null;
    state.finished = true;
    save();
    el.story.hidden = true;
    finish();
  };

  function renderScore() {
    stopBtn.hidden = state.finished || prefs.firstWins || !(state.players[0].team ? state.home.length : state.order.length);
    el.score.dataset.count = state.players.length;
    const shop = mode.id === 'super';
    const teamed = Boolean(state.players[0].team);
    const rows = state.players.map((p, i) => {
      const s = shown[i];
      const dot = s.skip > 0 ? `<span class="gb-wait ${s.skip > 1 ? 'is-two' : 'is-one'}" role="img" aria-label="Wacht ${s.skip} beurt(en)">${s.skip}</span>` : '';
      const extra = `${s.feather ? icon('veer', 18) : ''}${s.well ? icon('put', 18) : ''}`;
      const where = s.rank ? `${icon('vlag', 18)} ${s.rank}e binnen` : `Vak <b>${s.pos}</b>`;
      if (teamed) return { p, i, html: `<li class="${i === state.current && !state.finished ? 'is-turn' : ''}">${gooseSvg(p.look, p.color, 34)}<b>${escapeHtml(p.name)}</b>${dot}<span class="${p.name.length > 12 ? 'is-below' : ''}">${where}${extra}</span></li>` };
      return `<article class="gb-card${i === state.current && !state.finished ? ' is-turn' : ''}" style="--pc:${p.color}">${dot}${gooseSvg(p.look, p.color, 40)}<div><h3>${escapeHtml(p.name)}</h3>${shop ? `<small>🪙 ${state.money?.[owner(p)] || 0}</small>` : ''}<p>${where}${extra}</p></div></article>`;
    });
    if (!teamed) { el.score.innerHTML = rows.join(''); return; }
    const teams = [...new Set(state.players.map((p) => p.team))];
    el.score.innerHTML = teams.map((t) => { const m = rows.filter((x) => x.p.team === t); const p = m[0].p;
        return `<article class="gb-card gb-teamcard" style="--pc:${p.color}"><h3>${escapeHtml(p.teamName)}</h3>${shop ? `<small>🪙 ${state.money?.[t] || 0}</small>` : ''}<small class="gb-goal">${state.home.includes(t) ? `Doel gehaald: ${state.home.indexOf(t) + 1}e` : `Samen ${E.teamScore(state, t)} / ${E.teamGoal(state, t)}`}<progress max="${E.teamGoal(state, t)}" value="${E.teamScore(state, t)}"></progress></small><ul>${m.map((x) => x.html).join('')}</ul>${m.length > 1 ? `<button type="button" class="gb-chip" data-tactic="${t}">Tactiek bespreken</button>` : ''}</article>`; }).join('');
  }

  el.score.onclick = async (e) => {
    const team = e.target.closest('[data-tactic]')?.dataset.tactic;
    if (!team) return;
    const m = state.players.filter((p) => p.team === team);
    if (m.length < 2) return;
    const n = await choose(`${escapeHtml(m[0].name)}: wie krijgt de extra 1-3 steen?`, [...m.map((p) => escapeHtml(p.name)), 'Om en om']);
    if (n !== null) { (state.tactic ||= {})[team] = n === m.length ? 'rotate' : m[n].id; save(); }
  };

  /** Geldt de tactieksteen nu voor deze gans? Om en om: één keer per teamronde, telkens een ander. */
  function hasTactic(p) {
    const pick1 = p.team && (state.tactic?.[p.team] ?? 'rotate');
    if (!pick1 && pick1 !== 0) return false;
    if (pick1 !== 'rotate') return pick1 === p.id;
    const m = state.players.filter((o) => o.team === p.team);
    if (m.length < 2) return false;
    const t = state.teamTurns?.[p.team] || 0;
    return m.indexOf(p) === Math.floor(t / m.length) % m.length;
  }

  // ---- aanmoedigen en uitlachen -----------------------------------------
  /** Alleen ganzen die al binnen zijn mogen aanmoedigen: ze zwaaien met een bordje. */
  function cheer(text = pick(CHEERS)) {
    const inside = tokens.map((_, i) => i).filter((i) => shown[i].rank);
    if (!inside.length) return;
    const i = pick(inside);
    holdSign(tokens[i], state.players[i], text, 2600);
  }
  function laugh(victim) {
    tokens.filter((_, i) => i !== victim).forEach((n) => {
      if (Math.random() < 0.3) return;
      const mate = state.players[victim].team && state.players[tokens.indexOf(n)].team === state.players[victim].team;
      say(n, pick(mate ? ['Wat doe je nou?', 'Ik heb ook niets aan je!', 'Gast, serieus?'] : ['HA HA!', 'Hihihi!', 'GAK GAK!', 'Sukkel!', 'Kijk hem nou!']), 1900);
      n.classList.add('is-laughing');
      setTimeout(() => n.classList.remove('is-laughing'), 1900);
    });
  }

  // ---- kaarten: passen altijd op het scherm, zonder scrollen --------------
  function fit() {
    [el.story, el.results, el.modal].forEach((box) => {
      const card = box.firstElementChild;
      if (box.hidden || !card) return;
      card.style.zoom = 1;
      card.style.zoom = Math.min(1, (window.innerHeight - 24) / (card.offsetHeight + 12), (window.innerWidth - 16) / card.offsetWidth);
    });
  }
  window.addEventListener('resize', fit);

  async function story(p, tile, pos) {
    announce(`${tile.title}. ${tile.text}`);
    if (prefs.noStories) { await sleep(700); return; }
    el.story.hidden = false;
    el.story.innerHTML = `<div class="gb-story-card" style="--pc:${p.color}" role="dialog" aria-label="${escapeHtml(tile.title)}">
      <svg class="gb-scene" viewBox="-62 -58 124 90" aria-hidden="true">${tileScene(tile, p.look, p.color, pos === null ? {} : sceneOptions(mode, pos))}</svg>
      ${pos === null ? '' : `<p class="gb-story-where">Vak ${pos}</p>`}<h3>${escapeHtml(tile.title)}</h3><p>${escapeHtml(tile.text)}</p>
      <button type="button" class="btn btn-primary">Verder</button></div>`;
    fit();
    const btn = el.story.querySelector('button');
    btn.focus({ preventScroll: true });
    await new Promise((r) => { btn.onclick = r; });
    el.story.hidden = true;
  }

  /** Bevestigingsvenster in de stijl van de popups op de site. */
  function ask(title, text) {
    el.modal.hidden = false;
    el.modal.innerHTML = `<div class="gb-modal-dialog" role="alertdialog" aria-label="${title}"><h2>${title}</h2><p>${text}</p>
      <div><button type="button" class="btn btn-outline" data-ok="0">Annuleren</button><button type="button" class="btn btn-primary" data-ok="1">Bevestigen</button></div></div>`;
    fit();
    el.modal.querySelector('[data-ok="0"]').focus({ preventScroll: true });
    return new Promise((resolve) => {
      const close = (ok) => { el.modal.hidden = true; document.removeEventListener('keydown', key); resolve(ok); };
      const key = (e) => { if (e.key === 'Escape') close(false); };
      document.addEventListener('keydown', key);
      el.modal.onclick = (e) => {
        const b = e.target.closest('[data-ok]');
        if (b) close(b.dataset.ok === '1');
        else if (e.target === el.modal) close(false);
      };
    });
  }

  /** Instellingenmenu, in de stijl van Levenspech. */
  function openSettings() {
    const row = (key, title, text) => `<label class="gb-set"><span><b>${title}</b><small>${text}</small></span><input type="checkbox" role="switch" data-pref="${key}" ${prefs[key] ? 'checked' : ''} ${key === 'firstWins' && (state.order.length || state.home.length) ? 'disabled' : ''}><i aria-hidden="true"></i></label>`;
    el.modal.hidden = false;
    el.modal.innerHTML = `<div class="gb-modal-dialog gb-settings" role="dialog" aria-label="Instellingen"><h2>⚙️ Instellingen</h2>
      <h3>Spelverloop</h3>${row('firstWins', 'Stoppen bij de eerste gans', 'Het potje is afgelopen zodra één gans het resort bereikt.')}
      <h3>Beleving</h3>${row('noStories', 'Geen verhaaltjes', 'Sla de verhaalkaart bij een speciaal vak over.')}${row('sound', 'Geluid', 'Dobbelsteen, gegak en andere geluidjes.')}
      <button type="button" class="btn btn-outline" data-set="new">Nieuw spel</button>
      <div><button type="button" class="btn btn-primary" data-set="close">Sluiten</button></div></div>`;
    fit();
    el.modal.onclick = async (e) => {
      const b = e.target.closest('[data-set]');
      if (e.target === el.modal || b?.dataset.set === 'close') el.modal.hidden = true;
      else if (b?.dataset.set === 'new') {
        if (await ask('Nieuw spel?', 'Je gaat terug naar het startscherm en stopt met dit potje.')) toSetup();
      }
    };
    el.modal.onchange = (e) => {
      const key = e.target.dataset.pref;
      if (!key) return;
      prefs[key] = e.target.checked;
      if (key === 'firstWins' && !state.order.length && !state.home.length) { state.firstWins = prefs.firstWins; save(); renderScore(); }
      write(PREFS, prefs);
      if (key === 'sound') { setSound(prefs.sound); sfx.gak(); }
    };
  }

  // ---- zwembad ---------------------------------------------------------
  /** Plek en grootte van de luchtbedden, op volgorde van binnenkomst. */
  function poolSpot(rank) {
    const { x, y } = layout.center;
    const few = state.players.length <= 4;
    const list = few ? [[-90, -2], [80, -2], [-90, 62], [80, 62]] : [[-128, -6], [-46, -6], [40, -6], [122, -6], [-128, 62], [-46, 62], [40, 62], [122, 62]];
    const [dx, dy] = list[rank - 1];
    return { x: x + dx, y: y + dy, scale: few ? 0.72 : 0.58 };
  }
  function addFloater(i) {
    const p = state.players[i];
    const s = poolSpot(p.rank);
    const f = floater(p, p.rank - 1, s.scale);
    put(f, s.x, s.y);
    view.layers.tokens.append(f);
    tokens[i].remove();
    tokens[i] = f;
  }

  /** Een lopende gans duwt een liggende steen opzij; de ogen blijven gelijk. */
  (function shove() {
    tokens.forEach((t) => dice.forEach((d) => d.nudge(posOf(t))));
    const live = dice.filter((d) => d.shown);
    // Rollende stenen gaan door elkaar heen; alleen stenen die stilliggen schuiven uit elkaar.
    const still = live.filter((d) => !d.rolling);
    still.forEach((a, i) => still.slice(i + 1).forEach((b) => {
      const dx = b.pos.x - a.pos.x || 1; const dy = b.pos.y - a.pos.y; const d = Math.hypot(dx, dy);
      if (d >= DIE_GAP - 6) return;
      const m = (DIE_GAP - 6 - d) / 2 / d;
      a.push(-dx * m, -dy * m);
      b.push(dx * m, dy * m);
    }));
    const fox = view?.layers.marks.querySelector('[data-id="fox"]');
    if (fox) dice.forEach((d) => d.nudge({ x: fox.offsetLeft, y: fox.offsetTop }));
    requestAnimationFrame(shove);
  }());

  // ---- items ------------------------------------------------------------
  const bagBar = document.createElement('div');
  bagBar.className = 'gb-bag';
  $('.gb-stage').append(bagBar);
  let bagOpen = false;
  let extras = [];
  let busy = false;
  let reready = () => {};
  function renderBag() {
    const p = state.players[state.current];
    const list = state.finished ? [] : (state.bag?.[owner(p)] || []).map(itemById);
    const fitN = Math.max(1, Math.floor((bagBar.parentElement.clientWidth - 330) / 126));
    const more = list.length - fitN;
    const btn = (i) => `<button type="button" data-item="${i.id}" data-tip="${i.uitleg}">${i.art}<span>${i.naam}</span></button>`;
    bagBar.innerHTML = list.slice(0, bagOpen ? list.length : fitN).map(btn).join('')
      + (more > 0 ? `<button type="button" data-more>${bagOpen ? 'Minder items ∨' : `Nog ${more} item${more > 1 ? 's' : ''} ›`}</button>` : '');
  }
  /** Keuzevenster; geeft de gekozen index of null. */
  function choose(title, labels) {
    el.modal.hidden = false;
    el.modal.innerHTML = `<div class="gb-modal-dialog" role="dialog"><h2>${title}</h2><div class="gb-choices">${labels.map((l, i) => `<button type="button" class="btn btn-primary" data-c="${i}">${l}</button>`).join('')}<button type="button" class="btn btn-outline" data-c="">Annuleren</button></div></div>`;
    fit();
    return new Promise((res) => { el.modal.onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { el.modal.hidden = true; res(b.dataset.c === '' ? null : Number(b.dataset.c)); } }; });
  }
  bagBar.onclick = async (e) => {
    if (e.target.closest('[data-more]')) { bagOpen = !bagOpen; renderBag(); return; }
    const b = e.target.closest('[data-item]');
    if (!b || busy || !throwNow) return;
    const id = run;
    const p = state.players[state.current];
    const item = itemById(b.dataset.item);
    const opts = {};
    busy = true;
    el.throwBtn.disabled = true;
    try {
      if (item.soort === 'terug' || item.doel) {
        const foes = state.players.filter((o, k, a) => !o.rank && owner(o) !== owner(p) && (item.id === 'wissel' || a.findIndex((x) => !x.rank && owner(x) === owner(o)) === k));
        const n = await choose('Wie pak je?', foes.map((o) => escapeHtml(o.team ? (item.id === 'wissel' ? `${o.teamName}: ${o.name}` : o.teamName) : o.name)));
        if (n === null) return;
        opts.target = foes[n];
      }
      if (item.soort === 'log') {
        const n = await choose('Welke rij?', ROWS.map((r) => r.join(' - ')));
        if (n === null) return;
        opts.row = ROWS[n];
      }
      if (id !== run) return;
      if (item.soort === 'die') {
        const bag = state.bag[owner(p)];
        bag.splice(bag.indexOf(item.id), 1);
        const die = createDie(view.layers.fx, () => throwNow?.());
        const a = posOf(tokens[p.id]);
        die.ready({ x: a.x + 90 * (extras.length + 1), y: a.y - 110 }, p.color);
        dice.push(die);
        extras.push({ die, item });
      } else {
        if (item.soort === 'terug') {
          opts.roll = item.min + Math.floor(Math.random() * (item.max - item.min + 1));
          const die = createDie(view.layers.fx, () => {});
          const a = posOf(tokens[opts.target.id]);
          view.follow(a);
          die.ready({ x: a.x, y: a.y - 60 }, p.color);
          await die.roll(opts.roll, 1200, -1.2, 160);
          await sleep(900);
          die.hide();
        }
        const events = useItem(mode, state, p, item, opts);
        save();
        await play(events, id);
        if (id === run) reready();
        if (item.soort === 'vos') say(tokens[p.id], 'De vos heeft extra honger!', 1800);
        renderScore();
        followGoose(state.current);
      }
      save();
      renderBag();
    } finally {
      busy = false;
      el.throwBtn.disabled = !throwNow;
    }
  };

  /** De boomstam valt op het hoogste vak, rolt naar het laagste en breekt. */
  async function rollLog({ row: [lo, hi], moves }) {
    const log = document.createElement('div');
    log.className = 'gb-log';
    view.layers.fx.append(log);
    const at = (n) => view.tileAt(n);
    view.follow(() => posOf(log));
    put(log, at(hi).x, at(hi).y - 500);
    await view.settled();
    for (let f = 0; f <= 1; f += 0.05) { put(log, at(hi).x, at(hi).y - 500 * (1 - f * f)); await sleep(20); }
    sfx.boom();
    const runners = Promise.all(moves.map((m) => {
      shown[m.who].pos = m.to;
      shown[m.who].well = 0;
      return walk(tokens[m.who], Array.from({ length: m.from - m.to }, (_, k) => at(m.from - 1 - k)));
    }));
    for (let n = hi - 1; n >= lo; n -= 1) {
      const a = posOf(log); const b = at(n);
      for (let f = 0.25; f <= 1; f += 0.25) { put(log, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f); await sleep(40); }
    }
    burst(view.layers.fx, posOf(log), 'dust', 24);
    log.remove();
    await runners;
    arrange();
    moves.forEach((m) => pose(m.who));
  }

  /** Naar binnen lopen, winkelen en weer naar buiten. */
  async function visitShop(i) {
    const tok = tokens[i];
    tok.classList.add('is-inside');
    await sleep(800);
    await openShop({ root, mode, state, p: state.players[i], score: () => { renderScore(); return el.score.innerHTML; }, save });
    tok.classList.remove('is-inside');
    state.players.forEach((p, k) => { shown[k].feather = p.feather; });
    renderScore();
    await sleep(500);
  }

  // ---- spel openen -----------------------------------------------------
  function open(s) {
    run += 1;
    state = s;
    mode = { ...modeById(s.modeId), tiles: s.tiles || { ...modeById(s.modeId).tiles } };
    view?.destroy();
    el.setup.classList.add('hidden');
    el.game.classList.remove('hidden');
    [el.results, el.story, el.modal].forEach((n) => { n.hidden = true; });
    throwLabel.textContent = 'Gooi!';
    layout = layoutBoard(mode);
    view = createBoardView(el.board, mode, layout);
    dice = Array.from({ length: mode.dice + (mode.catchUp ? 1 : 0) }, () => createDie(view.layers.fx, () => throwNow?.()));
    state.eggs ||= [];
    state.home ||= [];
    state.lastTile = mode.lastTile;
    shown = state.players.map((p) => ({ pos: p.pos, skip: p.skip, rank: p.rank, feather: p.feather, well: p.well, kind: p.waitKind }));
    tokens = state.players.map((p) => {
      const d = document.createElement('div');
      d.className = 'gb-token';
      d.dataset.feather = p.look.feather;
      d.style.setProperty('--pc', p.color);
      d.innerHTML = `<div class="gb-say"></div><div class="gb-body">${gooseSvg(p.look, p.color, 74)}</div><span class="gb-tag">${escapeHtml(p.name)}</span>`;
      view.layers.tokens.append(d);
      return d;
    });
    arrange();
    tokens.forEach((_, i) => pose(i));
    state.eggs.forEach((egg) => mark(`egg${egg.pos}`, egg.pos, 'ei'));
    if (state.fox !== null && state.fox !== undefined) mark('fox', state.fox, 'vos');
    state.order.forEach((i) => addFloater(i));
    syncChips();
    window.scrollTo({ top: el.game.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' });
    turn(run);
  }

  // ---- eitjes en de vos ----------------------------------------------------
  function mark(id, pos, art) {
    let m = view.layers.marks.querySelector(`[data-id="${id}"]`);
    if (!m) {
      m = document.createElement('div');
      m.dataset.id = id;
      m.className = `gb-mark gb-mark-${id.replace(/\d+/, '')}`;
      m.innerHTML = icon(art, id === 'fox' ? 62 : 40);
      view.layers.marks.append(m);
    }
    if (id.startsWith('egg')) {
      const layer = state.players[state.eggs.find((e) => e.pos === pos)?.owner];
      if (layer) m.querySelectorAll('[fill]:not([fill="none"])').forEach((n) => n.setAttribute('fill', layer.color));
    }
    const t = view.tileAt(pos);
    if (id === 'fox' && m.style.left) m.classList.toggle('is-left', t.x < parseFloat(m.style.left));
    m.style.left = `${t.x}px`;
    m.style.top = `${t.y}px`;
  }

  // ---- beurt -------------------------------------------------------------
  async function turn(id) {
    if (state.finished) { finish(); return; }
    const i = state.current;
    const p = state.players[i];
    const tok = tokens[i];
    tokens.forEach((t, k) => t.classList.toggle('is-turn', k === i));
    renderScore();
    if (!state.order.length && !state.home?.length) state.firstWins = prefs.firstWins;
    followGoose(i);
    el.throwBtn.disabled = true;
    dice.forEach((d) => d.hide());
    dice.splice(mode.dice + (mode.catchUp ? 1 : 0));
    bagBar.innerHTML = '';

    if (p.skip > 0 || p.well > 0) {
      announce(`${p.name} slaat een beurt over`);
      await sleep(900);
      if (id !== run) return;
      say(tok, pose(i), 1800);
      await sleep(1900);
      if (id !== run) return;
      const skipped = E.skipTurn(mode, state);
      save();
      await play(skipped, id);
      if (id === run) turn(id);
      return;
    }

    announce(`${p.name} is aan de beurt`);
    const c = layout.center;
    const near = (dist, side = 0) => {
      const a = posOf(tok);
      const dx = c.x - a.x; const dy = c.y - a.y; const len = Math.hypot(dx, dy) || 1;
      return { x: a.x + (dx / len) * dist - (dy / len) * side, y: a.y - 30 + (dy / len) * dist + (dx / len) * side };
    };
    const extraDie = E.catchUp(mode, state, p);
    const count = state.single?.[p.id] || state.oneDie === p.id ? 1 : mode.dice + (extraDie ? 1 : 0);
    const used = dice.slice(0, count);
    dice.forEach((d) => d.hide());
    used.forEach((d, k) => d.ready(near(80, (k - (count - 1) / 2) * 80), p.color));
    if (extraDie) say(tok, 'Inhaaldobbelsteen!', 1800);
    if (p.team && state.players.filter((o) => o.team === p.team).length === 1) {
      const bag = ((state.bag ||= {})[owner(p)] ||= []);
      if (!p.feather && !bag.includes('veer')) bag.push('veer');
    }
    reready = () => dice.filter((d) => d.shown).forEach((d, k, all) => d.ready(near(80, (k - (all.length - 1) / 2) * 80), p.color));
    el.throwBtn.disabled = false;
    extras = [];
    bagOpen = false;
    if (hasTactic(p)) {
      const die = createDie(view.layers.fx, () => throwNow?.());
      const a = posOf(tokens[p.id]);
      die.ready({ x: a.x + 90, y: a.y - 110 }, p.color);
      dice.push(die);
      extras.push({ die, item: { min: 1, max: 3 } });
    }
    renderBag();
    el.throwBtn.style.setProperty('--pc', p.color);

    await new Promise((r) => { throwNow = r; });
    throwNow = null;
    if (id !== run) return;
    el.throwBtn.disabled = true;
    bagBar.innerHTML = '';
    const rolls = used.map(() => debug.forced.shift() || 1 + Math.floor(Math.random() * 6));
    extras.forEach(({ die, item }) => { used.push(die); rolls.push(item.min + Math.floor(Math.random() * (item.max - item.min + 1))); });
    view.follow(() => ({ x: used.reduce((s, d) => s + d.pos.x, 0) / used.length, y: used.reduce((s, d) => s + d.pos.y, 0) / used.length }));
    // wegwerpen, meestal richting de rand zodat hij terugkaatst
    const from = used[0].pos;
    const out = Math.atan2(from.y - c.y, from.x - c.x) + between(-1.1, 1.1);
    const far = between(460, 760);
    // vooraf kiezen waar elke steen stil komt te liggen, zodat ze niet op elkaar eindigen
    const throws = planThrows(used.map((d, k) => ({ from: d.pos, angle: out + (k - (count - 1) / 2) * 0.45, distance: far + k * 50 })),
      dice.filter((d) => d.shown && !used.includes(d)).map((d) => d.pos));
    await Promise.all(used.map((d, k) => d.roll(rolls[k], 1600 + k * 150, throws[k].angle, throws[k].distance)));
    announce(`${p.name} gooit ${rolls.join(' en ')}`);
    if (rolls[0] === mode.bonusRoll) cheer('ZES!');
    else if (mode.bonusAt && rolls[0] + rolls[1] >= mode.bonusAt) cheer('WAUW!');
    await sleep(1000);
    if (id !== run) return;

    // Hectisch: je moet de som lopen
    const value = rolls.reduce((sum, r) => sum + r, 0);
    // eerst rustig terug naar de gans, dan pas lopen
    followGoose(i);
    await sleep(750);
    if (id !== run) return;

    state.firstWins = prefs.firstWins;
    const events = E.playRoll(mode, state, value, rolls);
    save();
    await play(events, id);
    if (id === run) turn(id);
  }

  async function play(events, id) {
    for (const ev of events) {
      if (id !== run) return;
      const i = ev.who ?? state.current;
      const p = state.players[i];
      const tok = tokens[i];
      if (ev.who !== undefined) followGoose(i);
      if (ev.type === 'move') {
        const last = ev.path[ev.path.length - 1];
        const points = ev.path.map((n) => {
          const t = view.tileAt(n);
          return { x: t.x, y: t.y + 22 * Math.min(1, t.w / 128), pool: n === mode.lastTile };
        });
        shown[i].pos = last;
        if (points.length && last !== mode.lastTile) points[points.length - 1] = spot(last, i);
        await walk(tok, points);
        if (last !== mode.lastTile) arrange();
        renderScore();
      } else if (ev.type === 'tile') {
        await sleep(250);
        // het mandje vertelt zelf wat erin zat
        if (ev.tile.type === 'hok') await visitShop(i);
        else if (ev.tile.type !== 'mandje') await story(p, ev.tile, ev.pos);
        if (ev.tile.type === 'gans' || ev.tile.type === 'tegenwind') {
          if (ev.tile.type === 'gans' && !ev.tile.bad) cheer(); else laugh(i);
          await ANIMATIONS[ev.tile.type]({ token: tok, fx: view.layers.fx });
        }
      } else if (ev.type === 'jump') {
        shown[i].pos = ev.to;
        if (ev.to < ev.from) laugh(i); else cheer();
        await ANIMATIONS[ev.kind]({ token: tok, fx: view.layers.fx, board: view, to: spot(ev.to, i), art: ev.art });
        arrange();
        renderScore();
        if (ev.kind === 'vijver') await sleep(2200);
      } else if (ev.type === 'status') {
        Object.assign(shown[i], { skip: ev.skip, well: ev.well, feather: ev.feather, kind: ev.kind });
        pose(i);
        renderScore();
        if (ev.well === 3) sfx.splash();
      } else if (ev.type === 'wait') {
        if (ev.turns > 1) laugh(i);
        await sleep(1300);
      } else if (ev.type === 'note') {
        if (ev.card) await story(p, { type: 'mandje', title: 'Verrassing!', text: ev.text }, shown[i].pos);
        else { say(tok, ev.text, 1500); await sleep(900); }
      } else if (ev.type === 'egg') {
        if (ev.on) mark(`egg${ev.pos}`, ev.pos, 'ei');
        else {
          view.layers.marks.querySelector(`[data-id="egg${ev.pos}"]`)?.remove();
          sfx.slide();
          say(tok, 'KRAK! Glibber!', 1300);
          await ANIMATIONS.storm({ token: tok, fx: view.layers.fx, to: posOf(tok) });
        }
      } else if (ev.type === 'fox') {
        const t = view.tileAt(ev.pos);
        view.follow({ x: t.x, y: t.y });
        mark('fox', ev.pos, 'vos');
        await sleep(1300);
      } else if (ev.type === 'event') {
        view.follow(layout.center);
        sfx.gak();
        const rain = document.createElement('div');
        rain.className = 'gb-confetti gb-rain';
        rain.innerHTML = Array.from({ length: 45 }, () => `<i style="left:${Math.random() * 100}%;--d:${Math.random()}s;--t:${2 + Math.random() * 2}s">${icon(ev.art, 34)}</i>`).join('');
        el.game.querySelector('.gb-stage').append(rain);
        setTimeout(() => rain.remove(), 5500);
        await story(state.players[state.current], { type: 'event', ...ev }, null);
      } else if (ev.type === 'finish') {
        shown[i].rank = ev.rank;
        shown[i].pos = mode.lastTile;
        renderScore();
        const s = poolSpot(ev.rank);
        const c = layout.center;
        view.follow(() => posOf(tok));
        await dive(tok, view.layers.fx, { x: c.x - 150, y: c.y + 92 }, s);
        if (id !== run) return;
        addFloater(i);
        view.follow(c);
        sfx.cheer();
        announce(`${p.name} is binnen als ${ev.rank}e`);
        if (ev.rank === 1) confetti();
        cheer(ev.rank === 1 ? 'IK WIN!' : 'Kom erbij!');
        await sleep(900);
      } else if (ev.type === 'log') {
        await rollLog(ev);
        renderScore();
      } else if (ev.type === 'shuffle') {
        const zoom = view.zoomName;
        view.setZoom('all');
        syncChips();
        await sleep(450);
        sfx.cheer();
        await view.reshuffle(ev.changed);
        view.setZoom(zoom);
        syncChips();
      } else if (ev.type === 'again') {
        say(tok, pick(['Joepie!', 'Wat een geluk!', 'Feest!']), 1500);
        await sleep(600);
      }
    }
    await sleep(300);
  }

  // ---- einde ----------------------------------------------------------------
  function confetti() {
    const box = document.createElement('div');
    box.className = 'gb-confetti';
    box.innerHTML = Array.from({ length: 90 }, () => `<i style="left:${Math.random() * 100}%;--d:${Math.random() * 1.5}s;--t:${2.4 + Math.random() * 2}s;background:hsl(${Math.random() * 360} 85% 60%)"></i>`).join('');
    el.game.querySelector('.gb-stage').append(box);
    setTimeout(() => box.remove(), 6500);
  }

  async function finish() {
    bagBar.innerHTML = '';
    const id = run;
    dice.forEach((d) => d.hide());
    el.throwBtn.disabled = true;
    renderScore();
    view.follow(layout.center);
    await sleep(500);
    if (id !== run) return;
    confetti();
    // stopt het spel bij de eerste, dan telt voor de rest wie het verst was
    const ranked = [...state.order.map((i) => state.players[i]), ...state.players.filter((p) => !p.rank).sort((a, b) => b.pos - a.pos)];
    const groups = [...new Set(state.players.map((p) => p.team || p.id))].map((k) => state.players.filter((p) => (p.team || p.id) === k));
    const order = state.players[0].team ? E.standings(state) : ranked.map((p) => p.id);
    groups.sort((a, b) => order.indexOf(a[0].team || a[0].id) - order.indexOf(b[0].team || b[0].id));
    const teamStep = (g, place) => (g ? `<div class="gb-step gb-step-${place}" style="--pc:${g[0].color}"><b>${escapeHtml(g[0].teamName || g[0].name)}</b><span class="gb-onstage">${g.map((p, k) => (place === 1 && !k ? holding(p.look, p.color, 'cup', g.length > 1 ? 64 : 92) : gooseSvg(p.look, p.color, g.length > 1 ? 44 : 68))).join('')}</span><span class="gb-block">${place}</span></div>` : '');
    const step = (p, place) => (p ? `<div class="gb-step gb-step-${place}" style="--pc:${p.color}">
      <b>${escapeHtml(p.name)}</b><span class="gb-onstage">${place === 1 ? holding(p.look, p.color, 'cup', 92) : gooseSvg(p.look, p.color, 68)}</span><span class="gb-block">${place}</span></div>` : '');
    const teamed = Boolean(state.players[0].team);
    const title = teamed ? `${escapeHtml(groups[0][0].teamName)} wint!` : `${escapeHtml(ranked[0].name)} is de gouden gans!`;
    const cells = (p) => `<td>${p.stats.throws}</td><td>${p.stats.sixes}</td><td>${p.stats.geese}</td><td>${p.stats.setbacks}</td><td>${p.stats.waited}</td>`;
    // bij teams krijgt het team de plek, de cijfers blijven per gans
    const body = teamed ? groups.map((g, k) => g.map((p, j) => `<tr style="--pc:${p.color}">${j ? '' : `<td rowspan="${g.length}">${k + 1}</td><td rowspan="${g.length}"><b>${escapeHtml(p.teamName)}</b><br><small>${E.teamScore(state, p.team)} / ${E.teamGoal(state, p.team)}</small></td>`}<th scope="row">${escapeHtml(p.name)}</th>${cells(p)}</tr>`).join('')).join('')
      : ranked.map((p, k) => `<tr style="--pc:${p.color}"><td>${k + 1}</td><th scope="row">${escapeHtml(p.name)}</th>${cells(p)}</tr>`).join('');
    el.results.hidden = false;
    el.results.innerHTML = `<div class="gb-results-card"><h2>${title}</h2>
      <div class="gb-podium">${teamStep(groups[1], 2)}${teamStep(groups[0], 1)}${teamStep(groups[2], 3)}</div>
      <table><thead><tr><th>Plek</th>${teamed ? '<th>Team</th>' : ''}<th>Gans</th><th>Worpen</th><th>Extra worpen</th><th>Ganzenvakken</th><th>Teruggezet</th><th>Gewacht</th></tr></thead><tbody>
      ${body}
      </tbody></table>
      <div class="gb-results-actions"><button type="button" class="btn btn-primary" data-act="again">Nog een potje met dezelfde ganzen</button>
      <button type="button" class="btn btn-outline" data-act="new-geese">Nog een potje, maar met nieuwe ganzen</button>
      <button type="button" class="btn btn-outline" data-act="pool">Bekijk het zwembad</button></div></div>`;
    el.results.querySelectorAll('.gb-onstage svg').forEach((svg) => {
      const vb = svg.viewBox.baseVal;
      const legs = svg.querySelector('.gb-legs').getBBox();
      const scale = svg.width.baseVal.value / vb.width;
      svg.setAttribute('height', vb.height * scale);
      svg.style.marginBottom = `${-(vb.y + vb.height - legs.y - legs.height - 1.5) * scale}px`;
    });
    fit();
  }

  // ---- knoppen ----------------------------------------------------------------
  function toSetup() {
    run += 1;
    view?.destroy();
    [el.results, el.story, el.modal].forEach((n) => { n.hidden = true; });
    el.game.classList.add('hidden');
    el.setup.classList.remove('hidden');
    setup.render();
  }
  function syncChips() {
    root.querySelectorAll('[data-zoom]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.zoom === view?.zoomName)));
    root.querySelector('[data-act="follow"]').setAttribute('aria-pressed', String(view?.following ?? true));
  }
  el.board.addEventListener('gb-zoom', syncChips);
  el.throwBtn.onclick = () => {
    el.throwBtn.classList.add('is-pressed');
    setTimeout(() => el.throwBtn.classList.remove('is-pressed'), 200);
    if (state?.finished) { el.results.hidden = false; fit(); } else throwNow?.();
  };

  el.game.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act], [data-zoom]');
    if (!b) return;
    const { act, zoom } = b.dataset;
    if (zoom) view.setZoom(zoom);
    else if (act === 'follow') view.following = !view.following;
    else if (act === 'settings') { openSettings(); return; }
    else if (act === 'fullscreen') { toggleFullscreen(); return; }
    else if (act === 'new-geese') { toSetup(); return; }
    else if (act === 'again') { open(E.createState(mode, state.players.map(({ name, color, look, team, teamName }) => ({ name, color, look, team, teamName })))); return; }
    else if (act === 'pool') { el.results.hidden = true; view.setZoom('big'); view.follow(layout.center); throwLabel.textContent = 'Eindstand'; el.throwBtn.disabled = false; }
    syncChips();
  });

  // Enter gooit ook
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.repeat || !throwNow || el.throwBtn.disabled) return;
    if (el.game.classList.contains('hidden') || [el.modal, el.story, el.results].some((n) => !n.hidden)) return;
    e.preventDefault();
    el.throwBtn.click();
  });

  // ---- volledig scherm (met terugval voor o.a. iPhone) -------------------------
  let focusMode = false;
  const isFs = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement) || focusMode;
  function syncFs() {
    const on = isFs();
    document.body.classList.toggle('gb-fullscreen', on);
    const b = root.querySelector('[data-act="fullscreen"]');
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? '⛶ Sluit volledig scherm' : '⛶ Volledig scherm';
  }
  async function toggleFullscreen() {
    const h = document.documentElement;
    if (isFs()) {
      focusMode = false;
      try { if (document.fullscreenElement) await document.exitFullscreen(); else document.webkitExitFullscreen?.(); } catch { /* al dicht */ }
    } else {
      try { if (h.requestFullscreen) await h.requestFullscreen(); else if (h.webkitRequestFullscreen) h.webkitRequestFullscreen(); else focusMode = true; } catch { focusMode = true; }
    }
    syncFs();
  }
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && focusMode) { focusMode = false; syncFs(); } });

  // Voor tests: __ganzenbord.forced.push(5) bepaalt de volgende worp
  window.__ganzenbord = { forced: debug.forced, get state() { return state; }, get view() { return view; } };
}
