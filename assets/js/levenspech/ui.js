// =================================================================
// LEVENSPECH — SPELBESTURING IN DE BROWSER
// -----------------------------------------------------------------
// Verbindt alles: startscherm (setup.js), bord (board-view.js), rad
// (wheel.js), popups (dialogs.js), animaties (scenes.js), opslag en
// inloggen/Cloudflare (content.js + assets.js). De spelregels zelf
// staan in engine.js en flow.js; dit bestand implementeert alleen het
// "io"-object waarmee flow.js het scherm bedient (zie flow.js).
//
// OPSLAAN: na elke beurt wordt het spel automatisch bewaard in deze
// browser (localStorage). Op het startscherm kun je daarna doorgaan.
// =================================================================
import { qs, escapeHtml } from '../modules/utils.js';
import { getAuth, isLoggedIn, onAuthChange } from '../modules/auth.js';
import { staticContent } from './config/index.js';
import { imageConfig, slotName, slotChain } from './config/images.js';
import { layoutBoard, validateBoard } from './geometry.js';
import * as E from './engine.js';
import { playTurn, offerInsurance } from './flow.js';
import { createWheel } from './wheel.js';
import { createBoardView } from './board-view.js';
import { createDialogs, eur, eurSigned } from './dialogs.js';
import { createScenes } from './scenes.js';
import { createSetup } from './setup.js';
import { createContentStore } from './content.js';
import { configureAssets, refreshAssets, onAssetsChange, assetsEnabled } from './assets.js';
import { visualHtml, playerVehicleHtml, installImageFallback, setCardCategories, genderOf } from './visuals.js';
import { characterSvg, characterInner, passengersOf, levenspechCardSvg } from './art.js';
import { describePerk } from './perks.js';

const SAVE_KEY = 'levenspech-save-v1';
const SOUND_KEY = 'levenspech-sound';
const SETTINGS_KEY = 'levenspech-settings';
// Voorkeuren van de speler (blijven bewaard in deze browser en gelden direct, ook midden in het spel)
const DEFAULT_SETTINGS = { marks: true, logRounds: 3, scenes: true, tips: true };
function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    const out = { ...DEFAULT_SETTINGS };
    if (typeof raw.marks === 'boolean') out.marks = raw.marks;
    if (typeof raw.scenes === 'boolean') out.scenes = raw.scenes;
    if (typeof raw.tips === 'boolean') out.tips = raw.tips;
    if (raw.logRounds === 'all' || (Number.isInteger(raw.logRounds) && raw.logRounds >= 1)) out.logRounds = raw.logRounds;
    return out;
  } catch { return { ...DEFAULT_SETTINGS }; }
}
const CANCELLED = Symbol('cancelled');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function initLevenspech() {
  const root = document.getElementById('lpApp');
  if (!root) return;

  installImageFallback();
  setCardCategories(staticContent.lifeCardCategories);

  // ---- basis ------------------------------------------------------
  const layout = layoutBoard(staticContent.board);
  const boardProblems = validateBoard(layout);
  if (boardProblems.length) console.warn('Levenspech: bord heeft problemen', boardProblems);

  const store = createContentStore({ workerUrl: imageConfig.workerUrl, getToken: () => getAuth()?.token, isLoggedIn });
  configureAssets({ workerUrl: imageConfig.workerUrl, getToken: () => getAuth()?.token, isLoggedIn });
  const env = { content: store.content, layout, statics: staticContent, rng: Math.random };

  const el = {
    setup: qs('#lpSetup', root), game: qs('#lpGame', root), results: qs('#lpResults', root),
    top: qs('#lpTop', root), board: qs('#lpBoard', root), wheel: qs('#lpWheel', root), hint: qs('#lpWheelHint', root),
    spin: qs('#lpSpinBtn', root), banner: qs('#lpBanner', root), me: qs('#lpMe', root), players: qs('#lpPlayers', root),
    log: qs('#lpLog', root), modal: qs('#lpModal', root), modalBody: qs('#lpModalBody', root), toast: qs('#lpToast', root),
    confetti: qs('#lpConfetti', root), legend: qs('#lpLegendList', root),
  };

  const dialogs = createDialogs({ modalEl: el.modal, bodyEl: el.modalBody, toastEl: el.toast, categories: staticContent.lifeCardCategories, getEnv: () => env });
  const scenes = createScenes({ vehicleDefOf: (p) => E.vehicleDef(env, p), houseDefOf: (p) => E.houseDef(env, p) });
  const boardView = createBoardView(el.board, {
    layout, board: staticContent.board, spaceTypes: staticContent.spaceTypes,
    onSpaceClick: (s) => { const t = staticContent.spaceTypes[s.type]; dialogs.toast(`${t.label}${s.title ? `: ${s.title}` : ''} — ${s.text || t.text}`, { emoji: t.emoji, ms: 2600 }); },
  });

  let wheel = null;
  let wheelCount = 0;
  let game = null;
  let runId = 0;
  let follow = true;
  const settings = loadSettings();
  const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ok */ } };
  let sound = localStorage.getItem(SOUND_KEY) === '1';
  const debug = { forcedSpins: [] };

  const vehicleFor = (p) => E.vehicleDef(env, p);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- inhoud + inloggen ----------------------------------------------
  const allSlots = () => {
    const c = env.content;
    // Carrières en geld: alle varianten (man, vrouw en de oude naam), want we weten pas tijdens het spel wie ze ziet
    return [
      ...c.careers.flatMap((x) => slotChain('career', x.id)), ...c.lifeCards.map((x) => slotName('card', x.id)),
      ...c.houses.map((x) => slotName('house', x.id)), ...c.vehicles.map((x) => slotName('vehicle', x.id)),
      ...c.money.flatMap((x) => slotChain('money', x.value)),
    ];
  };

  store.onChange((content) => { env.content = content; });

  async function syncAccount() {
    await store.load();
    env.content = store.content;
    setup.render();
    if (game) refresh();
    if (assetsEnabled()) refreshAssets(allSlots());
  }
  onAssetsChange(() => { setup.render(); if (game) refresh(); });
  onAuthChange(() => { syncAccount(); });

  // ---- opslag -------------------------------------------------------------
  const hasSave = () => { try { return Boolean(localStorage.getItem(SAVE_KEY)); } catch { return false; } };
  function saveGame() {
    if (!game || game.state.finished) { try { localStorage.removeItem(SAVE_KEY); } catch { /* ok */ } return; }
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, savedAt: Date.now(), state: game.state })); } catch { /* vol */ }
  }
  function loadSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      const s = raw?.state;
      if (!s || !Array.isArray(s.players) || !s.players.length) return null;
      s.players.forEach((p) => {
        p.children = Array.isArray(p.children) ? p.children : [];
        p.investments = Array.isArray(p.investments) ? p.investments : [];
        p.trail = Array.isArray(p.trail) ? p.trail : [];
        p.tx = Array.isArray(p.tx) ? p.tx : [];
        p.stats = { income: 0, reward: 0, expense: 0, penalty: 0, house: 0, other: 0, ...(p.stats || {}) };
        p.loans = p.loans || 0; p.skip = p.skip || 0; p.raise = p.raise || 0;
        if (!layout.byId.has(p.pos)) throw new Error('bewaard spel hoort bij een ouder bord');
        if (p.chosen && !layout.byId.has(p.chosen)) p.chosen = null;
        if (!p.vehicle) p.vehicle = env.content.vehicles[0];
      });
      s.recent = Array.isArray(s.recent) ? s.recent : [];
      s.log = Array.isArray(s.log) ? s.log : [];
      s.current = Math.min(s.current || 0, s.players.length - 1);
      return s;
    } catch { return null; }
  }

  // ---- hulpfuncties voor het scherm -----------------------------------------
  const guarded = (fn) => async (...args) => {
    const id = runId;
    const result = await fn(...args);
    if (id !== runId) throw CANCELLED;
    return result;
  };

  // Elke regel onthoudt in welke ronde hij is gebeurd (parallelle lijst), zodat je kunt kiezen hoeveel rondes je terugziet
  function pushLog(state, text) {
    if (!Array.isArray(state.logRound)) state.logRound = [];
    state.log.push(text);
    state.logRound.push(state.round);
    while (state.log.length > 600) { state.log.shift(); state.logRound.shift(); }
  }
  function log(text) {
    if (!game) return;
    pushLog(game.state, text);
    renderLog();
  }

  function ensureWheel() {
    const count = env.content.gameRules.wheelMax;
    if (wheel && wheelCount === count) return;
    wheel?.cancel();
    wheelCount = count;
    wheel = createWheel(el.wheel, {
      count, reducedMotion: reduced(),
      onState: (s) => {
        el.wheel.dataset.state = s.spinning ? 'spinning' : s.armed ? 'armed' : 'idle';
        el.spin.disabled = !s.armed || s.spinning;
        const nb = qs('#lpNumberBtn', root); // staat in de spelersbalk en wordt bij elke verversing opnieuw gemaakt
        if (nb) nb.disabled = !s.armed || s.spinning;
        const ib = qs('#lpInsuranceBtn', root); // idem; uitgeschakeld als je al alles verzekerd hebt
        if (ib) ib.disabled = !s.armed || s.spinning || ib.dataset.done === '1';
        if (s.tooShort) el.hint.textContent = 'Sleep het rad verder rond en laat dan los, of druk op de knop.';
      },
    });
    wheel.setSound(sound);
  }

  function ensureVisible(node) {
    if (reduced()) return;
    const r = node.getBoundingClientRect();
    if (r.top < 60 || r.bottom > window.innerHeight - 10) node.scrollIntoView({ block: r.height > window.innerHeight ? 'start' : 'center', behavior: 'smooth' });
  }

  // ---- geld tonen -------------------------------------------------------------
  function breakdown(amount) {
    let rest = Math.max(0, amount);
    const out = [];
    [...env.content.money].sort((a, b) => b.value - a.value).forEach((d) => {
      const n = Math.floor(rest / d.value);
      if (n > 0) { out.push({ d, n }); rest -= n * d.value; }
    });
    return { out, rest };
  }
  function notesHtml(p) {
    if (p.money <= 0) return `<p class="lp-nomoney">${p.money < 0 ? `Je staat ${eur(-p.money)} rood.` : 'Geen contant geld.'}</p>`;
    const held = E.notesOf(game.state, p); // de biljetten die je echt hebt (niet automatisch in de grootste omgewisseld)
    const out = held.map((h) => ({ d: env.content.money.find((m) => m.value === h.value), n: h.count })).filter((x) => x.d && x.n > 0);
    const rest = Math.max(0, p.money - held.reduce((n, h) => n + h.value * h.count, 0));
    const gender = genderOf(p.avatar);
    return `<div class="lp-notes" aria-label="Contant geld in biljetten">${out.slice(0, 6).map(({ d, n }) => `<div class="lp-note-stack" title="${n} × ${escapeHtml(d.name)}">${Array.from({ length: Math.min(3, n) }, (_, i) => `<span class="lp-note-layer" style="--i:${i}">${visualHtml('money', d, { className: 'lp-note-img', alt: d.name, gender })}</span>`).join('')}<b class="lp-note-count">×${n}</b></div>`).join('')}${rest ? `<span class="lp-note-rest">+ ${eur(rest)}</span>` : ''}</div>`;
  }
  function countTo(node, from, to) {
    if (!node) return;
    if (reduced() || from === to) { node.textContent = eur(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 700);
      node.textContent = eur(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---- tekenen ------------------------------------------------------------------
  function renderTop() {
    const { state } = game;
    const p = E.currentPlayer(state);
    el.top.innerHTML = `
      <div class="lp-top-turn" style="--pc:${p.color}"><span class="lp-dot"></span> <b>${escapeHtml(p.name)}</b> is aan de beurt <small>· ronde ${state.round}</small></div>
      <div class="lp-top-tools">
        <button type="button" class="lp-iconbtn" data-act="sound" aria-pressed="${sound}" title="Geluid van het rad" aria-label="Geluid van het rad">${sound ? '🔊' : '🔈'}</button>
        <button type="button" class="lp-iconbtn" data-act="legend" title="Betekenis van de vakjes" aria-label="Betekenis van de vakjes">🗺️</button>
        <button type="button" class="lp-iconbtn" data-act="settings" title="Instellingen" aria-label="Instellingen">⚙️</button>
      </div>`;
  }

  const ownedNumbers = (p) => Object.entries(game.state.numbers || {}).filter(([, id]) => id === p.id).map(([n]) => n).join(', ');

  // Wolkjes bovenin de lucht boven de auto (mogen afgesneden zijn)
  const cloud = (style, w) => `<svg class="lp-me-cloud" style="${style}" width="${w}" viewBox="0 0 80 36"><g fill="#fff" opacity=".92"><ellipse cx="40" cy="27" rx="35" ry="8.5"/><circle cx="25" cy="20" r="12"/><circle cx="46" cy="14" r="15"/><circle cx="61" cy="22" r="9"/></g></svg>`;
  const CLOUDS = `${cloud('left:-14px;top:-10px', 82)}${cloud('left:46%;top:2px', 52)}${cloud('right:-18px;top:14px', 74)}`;

  function renderMe() {
    const p = E.currentPlayer(game.state);
    const career = E.careerDef(env, p);
    const house = E.houseDef(env, p);
    const veh = vehicleFor(p);
    const perks = E.playerPerks(env, p).map(describePerk).filter(Boolean);
    el.me.style.setProperty('--pc', p.color);
    const status = [p.retired ? '🌴 Gepensioneerd' : '', p.skip ? `😴 ${p.skip}× overslaan` : ''].filter(Boolean).join(' · ');
    // Drie kolommen, van links naar rechts, elk met zijn knop over de volle breedte bovenaan:
    //  · voertuig (met gezin erin)  ← "Cijfer kopen" boven de lucht (.lp-me-sky)
    //  · geld                       ← "Verzekering kopen" boven het geld
    //  · gegevens (onder elkaar)    ← "Financiën bekijken" boven het overzicht
    const allInsured = p.insurance.vehicle && (p.insurance.house || !p.house);
    el.me.innerHTML = `
      <div class="lp-me-grid">
        <div class="lp-me-col">
          <button type="button" id="lpNumberBtn" class="btn btn-outline btn-sm lp-me-btn" data-act="number" ${wheel?.armed ? '' : 'disabled'} title="Koop een cijfer van het rad: elke keer dat het gedraaid wordt, krijg jij geld">🔢 Cijfer kopen</button>
          <div class="lp-me-vehicle"><div class="lp-me-sky"><div class="lp-me-clouds" aria-hidden="true">${CLOUDS}</div>${playerVehicleHtml(p, veh, { className: 'lp-me-car' })}</div><div class="lp-me-grass"><small>${escapeHtml(veh.name)} · ${E.familySize(p)}/${E.vehicleCapacity(env, p)} personen</small></div></div>
        </div>
        <div class="lp-me-col">
          <button type="button" id="lpInsuranceBtn" class="btn btn-outline btn-sm lp-me-btn" data-act="insurance" data-done="${allInsured ? '1' : '0'}" ${wheel?.armed && !allInsured ? '' : 'disabled'} title="${allInsured ? 'Je hebt al alles verzekerd' : `Verzeker je huis en/of voertuig: de verzekering vergoedt ${Math.round(env.content.gameRules.insurance.coverage * 100)}% van de schade`}">🛡️ Verzekering kopen</button>
          <div class="lp-money-box">
            <div class="lp-money-label">Contant geld · ${escapeHtml(p.name)}</div>
            <div class="lp-money ${p.money < 0 ? 'lp-negative' : ''}" data-money="${p.id}">${eur(p.money)}</div>
            ${notesHtml(p)}
          </div>
        </div>
        <div class="lp-me-col lp-me-info">
          <button type="button" class="btn btn-outline btn-sm lp-me-btn" data-act="finance" data-p="${p.id}">📊 Financiën bekijken</button>
          <dl class="lp-facts">
            ${status ? `<div><dt>Status</dt><dd>${escapeHtml(status)}</dd></div>` : ''}
            <div><dt>Carrière</dt><dd>${career ? `${escapeHtml(career.emoji || '')} ${escapeHtml(career.name)} · ${eur(E.salaryOf(env, p))}` : 'Nog geen'}</dd></div>
            <div><dt>Partner</dt><dd>${p.partner ? `${escapeHtml(p.partner.name)}${p.married ? ' 💍 getrouwd' : ' 💘'}` : 'Alleen'}</dd></div>
            <div><dt>Kinderen</dt><dd>${p.children.length ? p.children.map((c) => `${escapeHtml(c.name)}${c.twin ? ' (tweeling)' : ''}`).join(', ') : 'Geen'}</dd></div>
            <div><dt>Huis</dt><dd>${house ? `${escapeHtml(house.emoji || '🏠')} ${escapeHtml(house.name)}` : 'Huurder'}</dd></div>
            <div><dt>Route</dt><dd>${p.path === 'work' ? '🔨 Werkend' : '🎓 Student'}</dd></div>
            <div><dt>Onbekende kaarten</dt><dd>${p.mystery ? `${levenspechCardSvg({ className: 'lp-mcard lp-mcard-inline' })} ${p.mystery} (nog geheim)` : 'Geen'}</dd></div>
            ${ownedNumbers(p) ? `<div><dt>Cijfers</dt><dd>🔢 ${ownedNumbers(p)}</dd></div>` : ''}
            ${p.insurance.house || p.insurance.vehicle ? `<div><dt>Verzekerd</dt><dd>🛡️ ${[p.insurance.house ? 'huis' : '', p.insurance.vehicle ? 'voertuig' : ''].filter(Boolean).join(' + ')}</dd></div>` : ''}
            ${p.investments.length ? `<div><dt>Beleggingen</dt><dd>${p.investments.map((i) => `${escapeHtml(i.emoji || '')} ${escapeHtml(i.name)}`).join(', ')}</dd></div>` : ''}
            ${p.loans ? `<div><dt>Leningen</dt><dd class="lp-negative">${p.loans}× (${eur(p.loans * env.content.gameRules.loan.repay)} terug te betalen)</dd></div>` : ''}
          </dl>
          ${perks.length ? `<ul class="lp-perks lp-me-perks">${perks.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : ''}

        </div>
      </div>`;
  }

  function renderPlayers() {
    const cur = game.state.current;
    el.players.innerHTML = `<h3 class="lp-side-title">Spelers</h3>${game.state.players.map((p, i) => {
      const career = E.careerDef(env, p);
      const wealth = E.computeWealth(env, p).total;
      return `<button type="button" class="lp-prow ${i === cur ? 'lp-prow-active' : ''} ${p.retired ? 'lp-prow-retired' : ''}" style="--pc:${p.color}" data-act="finance" data-p="${p.id}" aria-label="${escapeHtml(p.name)}: financiën bekijken">
        <span class="lp-prow-char">${characterSvg(p.avatar, { size: 34, shirt: p.color })}</span>
        <span class="lp-prow-main"><b>${escapeHtml(p.name)}</b><small>${career ? `${escapeHtml(career.emoji || '')} ${escapeHtml(career.name)}` : 'Geen carrière'}${p.house ? ' · 🏠' : ''}${p.partner ? (p.married ? ' · 💍' : ' · 💘') : ''}${p.children.length ? ` · 👶${p.children.length}` : ''}${p.retired ? ' · 🌴' : ''}</small></span>
        <span class="lp-prow-money ${p.money < 0 ? 'lp-negative' : ''}">${eur(p.money)}<small>vermogen ${eur(wealth)}</small></span></button>`;
    }).join('')}`;
  }

  function renderLog() {
    if (!game) return;
    const { log: lines, logRound = [], round } = game.state;
    const n = settings.logRounds;
    const offset = lines.length - logRound.length; // oude bewaarde spellen hebben nog geen rondes bij de regels
    const shown = lines.filter((_, i) => {
      if (n === 'all') return true;
      const r = logRound[i - offset];
      return r === undefined ? i >= lines.length - 7 : r > round - n;
    });
    const title = n === 'all' ? 'Wat er gebeurde in alle ronden' : n === 1 ? 'Wat er gebeurde de afgelopen ronde' : `Wat er gebeurde de afgelopen ${n} ronden`;
    el.log.innerHTML = `<h3 class="lp-side-title">${title}</h3><ol>${shown.slice().reverse().map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ol>`;
  }

  function renderLegend() {
    el.legend.innerHTML = Object.values(staticContent.spaceTypes).map((t) => `<li><span class="lp-legend-dot" style="background:${t.color}">${t.icon === 'levenspech-card' ? levenspechCardSvg({ className: 'lp-mcard lp-mcard-legend' }) : t.emoji}</span><span><b>${escapeHtml(t.label)}</b> — ${escapeHtml(t.text)}</span></li>`).join('');
  }

  // Karakters op het rad: wie een cijfer bezit staat erop (met het cijfer klein erbij); in een duel en bij het casino staat
  // het karakter van de speler zelf op de relevante getallen, in plaats van het cijfer.
  let tempMarks = null;
  const markOf = (pl, n, keepDigit) => ({ n, color: pl.color, keepDigit, inner: characterInner(pl.avatar, { shirt: pl.color, kind: 'adult' }) });
  function applyWheelMarks() {
    if (!wheel || !game) return;
    const { state } = game;
    const temp = (tempMarks || []);
    const taken = new Set(temp.map((m) => m.n));
    const owned = (tempMarks?.duel || !settings.marks) ? [] : Object.entries(state.numbers || {}).filter(([n]) => !taken.has(Number(n))).map(([n, id]) => {
      const pl = state.players.find((x) => x.id === id);
      return pl ? markOf(pl, Number(n), true) : null;
    }).filter(Boolean);
    wheel.setMarks([...owned, ...temp]);
  }

  function refresh() {
    if (!game) return;
    const { state } = game;
    renderTop(); renderMe(); renderPlayers(); renderLog();
    applyWheelMarks();
    boardView.setPlayers(state.players, vehicleFor);
    boardView.setActive(E.currentPlayer(state).id);
  }

  // ---- io voor flow.js ------------------------------------------------------------
  const io = {
    refresh() { refresh(); },

    turnStart: guarded(async (p) => {
      tempMarks = null;
      refresh();
      ensureWheel();
      el.banner.innerHTML = `<span class="lp-banner-dot" style="--pc:${p.color}"></span> <b>${escapeHtml(p.name)}</b> is aan de beurt`;
      if (follow) boardView.centerOn(p.pos);
      await sleep(250);
    }),

    spin: guarded(async (p, { purpose, label, marks }) => {
      ensureWheel();
      if (debug.forcedSpins.length) { // alleen voor tests (zie window.__levenspech)
        const v = debug.forcedSpins.shift();
        log(`${p.name} draaide ${v} (test).`);
        return v;
      }
      tempMarks = marks?.length ? marks.map((m) => markOf(m.player, m.n, false)) : null;
      if (purpose === 'duel') (tempMarks = tempMarks || []).duel = true;
      applyWheelMarks();
      const doing = purpose === 'move' ? (String(label || '').startsWith('Nog een keer') ? 'is nog een keer aan de beurt' : 'is aan de beurt') : (label || 'draai het rad');
      el.hint.innerHTML = `Sleep het rad of druk op de knop.${game.state.round === 1 && settings.tips ? '<span class="lp-wheel-tip">Tip: overweeg het om een cijfer te kopen\nen/of een verzekering af te sluiten gedurende het spel.\nDit kan in het overzicht hieronder.</span>' : ''}`; // de tip staat alleen in de eerste ronde
      el.banner.innerHTML = `<span class="lp-banner-dot" style="--pc:${p.color}"></span> <b>${escapeHtml(p.name)}</b>${purpose === 'move' ? ' ' : ': '}${escapeHtml(doing)}`;
      ensureVisible(el.wheel);
      const value = await wheel.request({ purpose });
      el.hint.textContent = `${p.name} draaide een ${value}.`;
      log(`${p.name} draaide ${value}${purpose === 'move' ? '' : ` (${label || purpose})`}.`);
      if (purpose === 'move') ensureVisible(el.board);
      return value;
    }),

    step: guarded(async (p, space, info) => {
      if (follow) boardView.centerOn(space.id);
      await boardView.moveTo(p.id, space.id);
      boardView.finishMove();
      if (info.payday != null) {
        refresh();
        await io.moneyFx(p, info.payday);
        log(`${p.name} ontving salaris: ${eur(info.payday)}.`);
        await dialogs.toast(`Salaris: ${eurSigned(info.payday)}`, { emoji: '💶', ms: 1200 });
      }
      if (info.stop) await dialogs.toast('Stop! Hier moet je stoppen.', { emoji: '✋', ms: 1300 });
    }),

    stepBack: guarded(async (p, spaces) => {
      for (const s of spaces) {
        if (follow) boardView.centerOn(s.id);
        // eslint-disable-next-line no-await-in-loop
        await boardView.moveTo(p.id, s.id);
      }
      boardView.finishMove();
    }),

    notice: guarded(async (opts) => {
      if (opts.log) log(opts.log);
      else if (opts.title) log(`${opts.player ? `${opts.player.name}: ` : ''}${opts.title}${opts.text && opts.text.length < 90 ? ` — ${opts.text}` : ''}`);
      await dialogs.notice(opts);
    }),

    showMoney: guarded(async (p, opts) => { log(`${p.name}: ${opts.title} (${eurSigned(opts.amount)}).`); await dialogs.showMoney(p, opts); }),
    showCard: guarded(async (p, card, info) => { log(`${p.name} trok “${card.title}”${info.amount ? ` (${eurSigned(info.amount)})` : ''}.`); await dialogs.showCard(p, card, info); }),

    moneyFx: guarded(async (p, delta) => {
      if (!delta) return;
      refresh();
      const target = el.me.querySelector(`[data-money="${p.id}"]`);
      if (target && E.currentPlayer(game.state).id === p.id) {
        countTo(target, p.money - delta, p.money);
        const fx = document.createElement('span');
        fx.className = `lp-float ${delta > 0 ? 'lp-plus' : 'lp-minus'}`;
        fx.textContent = eurSigned(delta);
        target.parentElement.appendChild(fx);
        setTimeout(() => fx.remove(), 1400);
        target.classList.remove('lp-pulse'); void target.offsetWidth; target.classList.add('lp-pulse');
      }
      await sleep(reduced() ? 0 : 450);
    }),

    choose: guarded(async (opts) => {
      log(`${opts.player.name}: ${opts.title}`);
      return dialogs.choose(opts);
    }),

    scene: guarded(async (name, payload) => { if (settings.scenes) await scenes.play(name, payload); refresh(); }),

    nameBabies: guarded(async (opts) => {
      const names = await dialogs.nameBabies(opts);
      return names;
    }),

    casino: guarded(async (opts) => dialogs.casino(opts)),
  };

  // ---- spelverloop ---------------------------------------------------------------------
  async function gameLoop() {
    const myRun = runId;
    try {
      while (game && !game.state.finished) {
        // eslint-disable-next-line no-await-in-loop
        const res = await playTurn(game, io);
        if (myRun !== runId) return;
        saveGame();
        if (res.finished) break;
      }
      if (game?.state.finished && myRun === runId) await finishGame(myRun);
    } catch (err) {
      if (err === CANCELLED) return;
      console.error('Levenspech: fout in het spel', err);
      dialogs.show({ html: '<div class="lp-notice"><div class="lp-notice-emoji">😵</div><h2>Er ging iets mis</h2><p>Het spel kon niet verder. Je kunt doorgaan vanaf het begin van de vorige beurt.</p></div>', buttons: [{ value: 'resume', label: 'Doorgaan', primary: true }, { value: 'menu', label: 'Naar het startscherm' }] }).then((v) => { if (v === 'resume') resumeGame(); else toSetup(); });
    }
  }

  function cancelRun() {
    runId += 1;
    dialogs.close(null);
    wheel?.cancel();
    document.querySelector('.lp-scene')?.remove();
    document.body.classList.remove('lp-scene-open');
  }

  function showGameScreen() {
    el.setup.classList.add('hidden'); el.results.classList.add('hidden'); el.game.classList.remove('hidden');
    renderLegend();
    ensureWheel();
    boardView.setZoom(1.6);
    root.querySelectorAll('[data-act="zoom"]').forEach((z) => z.setAttribute('aria-pressed', String(Number(z.dataset.z) === 1.6)));
    boardView.refit();
  }

  function startGame(setups) {
    cancelRun();
    env.content = store.content;
    const state = E.createGame(env, setups);
    game = { env, state };
    pushLog(state, 'Het spel begint! Veel plezier.');
    showGameScreen();
    refresh();
    boardView.settle();
    boardView.centerOn(E.currentPlayer(state).pos, false);
    saveGame();
    gameLoop();
  }

  function resumeGame() {
    const state = loadSave();
    if (!state) { dialogs.toast('Geen opgeslagen spel gevonden.', { emoji: '🤷' }); return; }
    cancelRun();
    env.content = store.content;
    game = { env, state };
    showGameScreen();
    refresh();
    boardView.settle();
    boardView.centerOn(E.currentPlayer(state).pos, false);
    log('Spel hervat.');
    gameLoop();
  }

  function toSetup() {
    cancelRun();
    game = null;
    el.game.classList.add('hidden'); el.results.classList.add('hidden'); el.setup.classList.remove('hidden');
    setup.render();
    window.scrollTo({ top: 0 });
  }

  // ---- onbekende kaarten onthullen, dan het eindscherm ------------------------------------------
  async function finishGame(myRun) {
    const { state } = game;
    for (const p of state.players) {
      if (myRun !== runId) return;
      if (!p.mystery) continue;
      const n = p.mystery;
      // eslint-disable-next-line no-await-in-loop
      await dialogs.show({
        labelledBy: `Onbekende kaarten van ${p.name}`,
        html: `<div class="lp-notice" style="--pc:${p.color}"><div class="lp-notice-emoji" aria-hidden="true">${levenspechCardSvg({ className: 'lp-mcard lp-mcard-big' })}</div><h2>${escapeHtml(p.name)} draait de onbekende kaarten om</h2><p>${n === 1 ? 'Eén onbekende kaart' : `${n} onbekende kaarten`}: winst of verlies?</p></div>`,
        buttons: [{ value: true, label: 'Omdraaien!', primary: true }],
      });
      const outcomes = E.revealMystery(env, state, p);
      for (const [i, o] of outcomes.entries()) {
        // Onder OK staat "Overslaan": dat slaat alle resterende kaarten van deze speler over. Het bedrag wordt pas aan het eind getoond (het totaal hieronder).
        // eslint-disable-next-line no-await-in-loop
        const res = await dialogs.showCard(p, { id: `mystery-${p.id}-${i}`, title: o.title, description: o.text, category: o.amount >= 0 ? 'windfall' : 'unexpected-expense', emoji: o.amount >= 0 ? '🎁' : '😬' }, { amount: o.amount }, { skip: i < outcomes.length - 1 });
        if (res === 'skip') break;
      }
      // eslint-disable-next-line no-await-in-loop
      await dialogs.notice({ player: p, emoji: p.mysteryTotal >= 0 ? '🎉' : '😅', title: `Onbekende kaarten van ${p.name}`, text: `Totaal: ${eurSigned(p.mysteryTotal)}` });
      refresh();
    }
    if (myRun === runId) showResults();
  }

  // ---- eindscherm ----------------------------------------------------------------------
  const LINES = [['cash', '💵 Contant geld'], ['house', '🏠 Huis'], ['vehicle', '🚗 Voertuig'], ['investments', '📈 Beleggingen'], ['children', '👶 Kinderen'], ['married', '💍 Getrouwd'], ['perks', '✨ Voordelen'], ['mystery', '❓ Onbekende kaarten'], ['loans', '🏦 Leningen']];

  // Alle beroepen van een speler in volgorde van de tijd, één per regel (zonder verdere uitleg)
  function careerLines(p) {
    const list = E.careerTimeline(p);
    return list.length ? list.map((c) => `<span class="lp-career-line">${escapeHtml(`${c.emoji || ''} ${c.name}`.trim())}</span>`).join('') : '—';
  }

  function showResults() {
    const { state } = game;
    saveGame();
    const rows = E.standings(env, state);
    const winners = rows.filter((r) => r.place === 1);
    el.game.classList.add('hidden'); el.setup.classList.add('hidden'); el.results.classList.remove('hidden');
    el.results.innerHTML = `
      <div class="lp-results-head">
        <div class="lp-trophy" aria-hidden="true">🏆</div>
        <h2>${winners.length > 1 ? 'Gelijkspel!' : `${escapeHtml(winners[0].player.name)} wint!`}</h2>
        <p>${winners.length > 1 ? `${winners.map((w) => escapeHtml(w.player.name)).join(' en ')} delen de winst met ${eur(winners[0].wealth.total)}.` : `Met een eindvermogen van ${eur(winners[0].wealth.total)}.`}</p>
      </div>
      <ol class="lp-podium">${rows.map((r) => `<li class="lp-podium-item lp-place-${Math.min(r.place, 4)}" style="--pc:${r.player.color}">
        <span class="lp-place">${r.place}</span><span class="lp-podium-char">${characterSvg(r.player.avatar, { size: 56, shirt: r.player.color })}</span>
        <span class="lp-podium-name"><b>${escapeHtml(r.player.name)}</b><small>${r.player.retired && r.player.retireRank ? `${r.player.retireRank}e met pensioen` : ''}</small></span>
        <span class="lp-podium-total">${eur(r.wealth.total)}</span></li>`).join('')}</ol>
      <div class="lp-table-wrap"><table class="lp-table">
        <thead><tr><th scope="col">Onderdeel</th>${rows.map((r) => `<th scope="col" style="--pc:${r.player.color}"><span class="lp-dot"></span> ${escapeHtml(r.player.name)}</th>`).join('')}</tr></thead>
        <tbody>${LINES.map(([k, label]) => `<tr><th scope="row">${label}</th>${rows.map((r) => `<td class="${r.wealth[k] < 0 ? 'lp-negative' : ''}">${r.wealth[k] ? eur(r.wealth[k]) : '—'}</td>`).join('')}</tr>`).join('')}
          <tr class="lp-total"><th scope="row">Totaal eindvermogen</th>${rows.map((r) => `<td>${eur(r.wealth.total)}</td>`).join('')}</tr>
          <tr class="lp-info"><th scope="row">Carrière</th>${rows.map((r) => `<td>${careerLines(r.player)}</td>`).join('')}</tr>
          <tr class="lp-info"><th scope="row">Gezin</th>${rows.map((r) => `<td>${r.player.partner ? (r.player.married ? 'Getrouwd' : 'Partner') : 'Alleen'}${r.player.children.length ? `, ${r.player.children.length} kind${r.player.children.length > 1 ? 'eren' : ''}` : ''}</td>`).join('')}</tr>
          <tr class="lp-info"><th scope="row">Huis · voertuig</th>${rows.map((r) => `<td>${escapeHtml(r.player.house?.name || 'Huurder')} · ${escapeHtml(r.player.vehicle?.name || '')}</td>`).join('')}</tr>
        </tbody></table></div>
      <div class="lp-setup-actions">
        <button type="button" class="btn btn-primary" data-act="again">🔁 Opnieuw spelen</button>
        <button type="button" class="btn btn-outline" data-act="new">Nieuw spel (spelers aanpassen)</button>
      </div>`;
    confetti();
    window.scrollTo({ top: Math.max(0, el.results.getBoundingClientRect().top + window.scrollY - 90), behavior: reduced() ? 'auto' : 'smooth' });
  }

  function confetti() {
    if (reduced()) return;
    const c = el.confetti;
    c.width = window.innerWidth; c.height = window.innerHeight;
    c.classList.remove('hidden');
    const ctx = c.getContext('2d');
    const colors = ['#ef476f', '#ffb703', '#06d6a0', '#118ab2', '#8338ec', '#fb8500'];
    const bits = Array.from({ length: 140 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, s: 5 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: colors[Math.floor(Math.random() * colors.length)] }));
    const t0 = performance.now();
    const frame = (now) => {
      ctx.clearRect(0, 0, c.width, c.height);
      bits.forEach((b) => { b.x += b.vx; b.y += b.vy; b.r += b.vr; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore(); });
      if (now - t0 < 4200) requestAnimationFrame(frame); else { ctx.clearRect(0, 0, c.width, c.height); c.classList.add('hidden'); }
    };
    requestAnimationFrame(frame);
  }

  // ---- financiën-overzicht ---------------------------------------------------------------
  const CAT_LABELS = { income: 'Inkomen (salaris)', reward: 'Beloningen en cadeaus', expense: 'Kosten (o.a. opleiding)', penalty: 'Boetes en tegenvallers', house: 'Huisaankopen', other: 'Overig (voertuig, belegging, lening, bruiloft)' };
  function showFinance(pid) {
    const p = game.state.players.find((x) => x.id === pid);
    if (!p) return;
    const w = E.computeWealth(env, p);
    dialogs.show({
      cls: 'lp-modal-wide',
      labelledBy: `Financiën van ${p.name}`,
      dismissable: true,
      html: `<div class="lp-finance" style="--pc:${p.color}">
        <h2><span class="lp-dot"></span> Financiën van ${escapeHtml(p.name)}</h2>
        <div class="lp-fin-cols">
          <section><h3>Overzicht</h3><table class="lp-table lp-table-small"><tbody>
            <tr><th scope="row">Contant geld nu</th><td class="${p.money < 0 ? 'lp-negative' : ''}">${eur(p.money)}</td></tr>
            <tr><th scope="row">Salaris per uitbetaling</th><td>${eur(E.salaryOf(env, p))}</td></tr>
            ${Object.entries(CAT_LABELS).map(([k, label]) => `<tr><th scope="row">${label}</th><td class="${p.stats[k] < 0 ? 'lp-negative' : p.stats[k] > 0 ? 'lp-positive' : ''}">${p.stats[k] ? eurSigned(p.stats[k]) : '—'}</td></tr>`).join('')}
            <tr><th scope="row">Leningen</th><td class="${p.loans ? 'lp-negative' : ''}">${p.loans ? `${p.loans}× (aflossen: ${eur(p.loans * env.content.gameRules.loan.repay)})` : 'Geen'}</td></tr>
          </tbody></table>
          <h3>Eindvermogen nu</h3><table class="lp-table lp-table-small"><tbody>
            ${LINES.map(([k, label]) => `<tr><th scope="row">${label}</th><td class="${w[k] < 0 ? 'lp-negative' : ''}">${w[k] ? eur(w[k]) : '—'}</td></tr>`).join('')}
            <tr class="lp-total"><th scope="row">Totaal</th><td>${eur(w.total)}</td></tr></tbody></table></section>
          <section><h3>Laatste transacties</h3><ol class="lp-tx">${p.tx.slice(-14).reverse().map((t) => `<li><span>${escapeHtml(t.label)}</span><b class="${t.amount < 0 ? 'lp-negative' : 'lp-positive'}">${eurSigned(t.amount)}</b></li>`).join('') || '<li>Nog geen transacties.</li>'}</ol></section>
        </div></div>`,
      buttons: [{ value: true, label: 'Sluiten', primary: true }],
    });
  }

  // ---- menu en knoppen -------------------------------------------------------------------
  async function openSettings() {
    const sw = (id, on) => `<span class="lp-switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span aria-hidden="true"></span></span>`;
    const row = (id, title, desc, control) => `<li class="lp-set-row"><label class="lp-set-text" for="${id}"><b>${title}</b><small>${desc}</small></label>${control}</li>`;
    const all = settings.logRounds === 'all';
    const html = `<div class="lp-settings">
      <h2>⚙️ Instellingen</h2>
      <ul class="lp-set-list">
        ${row('lpSetMarks', 'Karakters op het rad', 'Toon het karakter van de eigenaar bij een gekocht cijfer. Uit: het rad ziet er gewoon uit (het geld krijg je nog steeds).', sw('lpSetMarks', settings.marks))}
        <li class="lp-set-row"><label class="lp-set-text" for="lpSetRounds"><b>Verloop van het spel</b><small>Hoeveel rondes “Wat er gebeurde” laat zien.</small></label>
          <span class="lp-set-num"><input type="number" id="lpSetRounds" min="1" max="999" step="1" inputmode="numeric" value="${all ? '' : settings.logRounds}" ${all ? 'disabled' : ''} aria-label="Aantal rondes"><label><input type="checkbox" id="lpSetAll" ${all ? 'checked' : ''}> alle</label></span></li>
        ${row('lpSetFollow', 'Camera volgt de speler', 'Het bord schuift mee met de speler die aan de beurt is.', sw('lpSetFollow', follow))}
        ${row('lpSetSound', 'Geluid van het rad', 'Tikgeluid terwijl het rad draait.', sw('lpSetSound', sound))}
        ${row('lpSetScenes', 'Animaties', 'De korte filmpjes bij bruiloft, baby, verhuizen en uit elkaar gaan.', sw('lpSetScenes', settings.scenes))}
        ${row('lpSetTips', 'Tips tonen', 'Een korte tip onder de beurt in de eerste ronde.', sw('lpSetTips', settings.tips))}
      </ul></div>`;
    const done = dialogs.show({
      dismissable: true, labelledBy: 'Instellingen', html,
      buttons: [
        { value: 'end', label: '🏁 Spel nu beëindigen (uitslag)' },
        { value: 'new', label: '🆕 Nieuw spel' },
        { value: null, label: 'Terug naar het spel', primary: true },
      ],
    });
    const q = (id) => el.modalBody.querySelector(`#${id}`);
    const on = (id, fn) => q(id)?.addEventListener('change', fn);
    on('lpSetMarks', (e) => { settings.marks = e.target.checked; saveSettings(); applyWheelMarks(); });
    const rounds = () => {
      if (q('lpSetAll').checked) { settings.logRounds = 'all'; q('lpSetRounds').disabled = true; }
      else {
        q('lpSetRounds').disabled = false;
        const n = Math.floor(Number(q('lpSetRounds').value));
        if (Number.isFinite(n) && n >= 1) settings.logRounds = Math.min(999, n);
        else if (settings.logRounds === 'all') settings.logRounds = 3;
        if (!q('lpSetRounds').value) q('lpSetRounds').value = settings.logRounds;
      }
      saveSettings(); renderLog();
    };
    on('lpSetAll', rounds);
    q('lpSetRounds')?.addEventListener('input', () => { if (q('lpSetRounds').value !== '') rounds(); });
    q('lpSetRounds')?.addEventListener('change', rounds);
    on('lpSetFollow', (e) => { follow = e.target.checked; root.querySelectorAll('[data-act="follow"]').forEach((f) => f.setAttribute('aria-pressed', String(follow))); if (follow && game) boardView.centerOn(E.currentPlayer(game.state).pos); });
    on('lpSetSound', (e) => { sound = e.target.checked; try { localStorage.setItem(SOUND_KEY, sound ? '1' : '0'); } catch { /* ok */ } wheel?.setSound(sound); renderTop(); });
    on('lpSetScenes', (e) => { settings.scenes = e.target.checked; saveSettings(); });
    on('lpSetTips', (e) => { settings.tips = e.target.checked; saveSettings(); });
    const v = await done;
    if (v === 'new') {
      const ok = await dialogs.show({ html: '<div class="lp-notice"><div class="lp-notice-emoji">🆕</div><h2>Nieuw spel starten?</h2><p>Het huidige spel gaat verloren.</p></div>', buttons: [{ value: true, label: 'Ja, nieuw spel', primary: true }, { value: false, label: 'Annuleren' }] });
      if (ok) { try { localStorage.removeItem(SAVE_KEY); } catch { /* ok */ } toSetup(); }
    } else if (v === 'end') {
      const ok = await dialogs.show({ html: '<div class="lp-notice"><div class="lp-notice-emoji">🏁</div><h2>Het spel nu beëindigen?</h2><p>Iedereen die nog niet met pensioen is, gaat nu met pensioen (zonder pensioenbonus). Daarna zie je de uitslag.</p></div>', buttons: [{ value: true, label: 'Ja, beëindigen', primary: true }, { value: false, label: 'Annuleren' }] });
      if (ok) { cancelRun(); E.forceFinish(env, game.state); finishGame(runId); }
    }
  }

  async function showLegend() {
    await dialogs.show({ dismissable: true, labelledBy: 'Betekenis van de vakjes', html: `<div class="lp-legend-box"><h2>🗺️ Vakjes op het bord</h2><ul class="lp-legend">${el.legend.innerHTML}</ul></div>`, buttons: [{ value: true, label: 'Sluiten', primary: true }] });
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || el.setup.contains(b)) return;
    const act = b.dataset.act;
    if (act === 'sound') { sound = !sound; localStorage.setItem(SOUND_KEY, sound ? '1' : '0'); wheel?.setSound(sound); renderTop(); }
    else if (act === 'legend') showLegend();
    else if (act === 'settings') openSettings();
    else if (act === 'finance') showFinance(b.dataset.p);
    else if (act === 'number') buyNumberClick();
    else if (act === 'insurance') buyInsuranceClick();
    else if (act === 'fullscreen') toggleFullscreen();
    else if (act === 'zoom') { boardView.setZoom(Number(b.dataset.z)); root.querySelectorAll('[data-act="zoom"]').forEach((z) => z.setAttribute('aria-pressed', String(z === b))); if (game && follow) boardView.centerOn(E.currentPlayer(game.state).pos, false); }
    else if (act === 'follow') { follow = !follow; b.setAttribute('aria-pressed', String(follow)); if (follow && game) boardView.centerOn(E.currentPlayer(game.state).pos); }
    else if (act === 'again') { const names = game.state.players.map((p) => p.name); toSetup(); setup.prefill(names); }
    else if (act === 'new') toSetup();
  });
  el.spin.addEventListener('click', () => { wheel?.autoSpin(); });
  // Verzekering kopen: kan tijdens je beurt, voordat je draait (net als een cijfer kopen). Er is geen vakje meer voor.
  async function buyInsuranceClick() {
    if (!game || !wheel?.armed) return;
    try { await offerInsurance(game, io, E.currentPlayer(game.state)); } catch (err) { if (err !== CANCELLED) throw err; }
    if (game) refresh();
  }
  async function buyNumberClick() {
    if (!game || !wheel?.armed) return;
    const p = E.currentPlayer(game.state);
    const cfg = env.content.gameRules.numbers;
    const n = await dialogs.numberShop({ player: p, options: E.numberOptions(env, game.state, p), cost: cfg.cost, payout: cfg.payout });
    if (n) {
      const r = E.buyNumber(env, game.state, p, n);
      refresh();
      if (r.ok) { log(`${p.name} kocht cijfer ${n}.`); dialogs.toast(`Cijfer ${n} is nu van ${p.name}`, { emoji: '🔢' }); }
    }
  }

  // ---- volledig scherm ---------------------------------------------------------------------
  // Gebruikt de Fullscreen-API waar die bestaat; anders (bv. iPhone) een "focusstand" die alleen kop en voet verbergt.
  let fsFocus = false;
  const fsApi = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement) || fsFocus;
  function syncFullscreen() {
    const on = isFs();
    document.body.classList.toggle('lp-fullscreen', on);
    root.querySelectorAll('[data-act="fullscreen"]').forEach((b) => { b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '⛶ Sluit volledig scherm' : '⛶ Volledig scherm'; });
    window.dispatchEvent(new Event('resize'));
  }
  async function toggleFullscreen() {
    if (isFs()) {
      fsFocus = false;
      try { if (document.fullscreenElement) await document.exitFullscreen(); else if (document.webkitFullscreenElement) document.webkitExitFullscreen(); } catch { /* al gesloten */ }
    } else {
      try { if (fsApi) await (document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen() : document.documentElement.webkitRequestFullscreen()); else fsFocus = true; } catch { fsFocus = true; }
    }
    syncFullscreen();
  }
  document.addEventListener('fullscreenchange', syncFullscreen);
  document.addEventListener('webkitfullscreenchange', syncFullscreen);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fsFocus) { fsFocus = false; syncFullscreen(); } });

  // ---- startscherm ------------------------------------------------------------------------
  const setup = createSetup({
    root: el.setup, statics: staticContent, getContent: () => env.content,
    hasSave, onStart: startGame, onResume: resumeGame,
  });

  // Debug-handvat voor tests (en voor jou in de browserconsole). forcedSpins: een lijst getallen die het rad
  // overslaat (bv. __levenspech.forcedSpins.push(3)); leeg = gewoon draaien.
  window.__levenspech = { get game() { return game; }, env, store, wheel: () => wheel, boardView, forcedSpins: debug.forcedSpins, refresh,
    forceSpin(v) { if (!(wheel && wheel.forceResult(v))) debug.forcedSpins.push(v); } };

  syncAccount();
}
