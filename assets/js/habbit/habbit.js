// Habit tracker (habbit-tracker.html). Data per login in cloudflare/habbit/.
import { siteConfig } from '../config.js';
import { getAuth, onAuthChange } from '../modules/auth.js';
import { createJiggle } from './jiggle.js';

const PRESETS = ['#f5aecd', '#c3e8c6', '#9db4f0', '#f3df8b', '#c5a3e0', '#f4a58a'];
const REASONS = ['Anders', 'Ziekte', 'Drukte', 'Vakantie'];
const MONTHS = ['Januari','Februari','Maart','April','Mei','Juni','Juli','Augustus','September','Oktober','November','December'];
const MIN_YEAR = 2027;
const SHORT = ['jan.','feb.','mrt.','apr.','mei','juni','juli','aug.','sep.','okt.','nov.','dec.'];
const svg = (d) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const BACK = svg('M19 12H5m7 7-7-7 7-7');
const UNDO = svg('M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11');
const REDO = svg('m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13');
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const uid = () => Math.random().toString(36).slice(2, 10);
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromKey = (k) => new Date(`${k}T12:00`);
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate(); // handles leap years

let app, dlg, jiggle, renderWaiting = false, data = null, version = 0, saving = false, dirty = false, message = '';
let year = Math.max(MIN_YEAR, new Date().getFullYear()), mode = 'month', selected = key(new Date()), sorting = false;
const history = {}, future = {};

const route = () => location.hash.slice(1).split('/');
const habit = () => data?.habits.find((h) => h.id === route()[0]);

async function api(method, body) {
  const res = await fetch(`${siteConfig.habbit.workerUrl}/habbits`, {
    method, body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${getAuth().token}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw Object.assign(new Error(res.status), { status: res.status });
  return res.json();
}

async function load() {
  jiggle.stop();
  data = null; dlg.close();
  for (const k in history) { delete history[k]; delete future[k]; }
  if (!getAuth()) { app.innerHTML = ''; return; }
  message = 'Laden…'; render();
  try {
    const r = await api('GET');
    data = r.data; version = r.version; message = '';
  } catch (e) {
    message = e.status === 401 ? 'Login geweigerd door de habit-Worker. Controleer TOKEN_SECRET.' : 'Laden mislukt. Controleer je verbinding en herlaad de pagina.';
  }
  render();
}

async function save() {
  dirty = true;
  if (saving) return;
  saving = true;
  try {
    while (dirty && data) { dirty = false; version = (await api('PUT', { data, version })).version; }
    message = '';
  } catch (e) {
    if (e.status === 409) { saving = dirty = false; await load(); message = 'Op een ander apparaat gewijzigd. Nieuwste versie geladen, doe je laatste actie opnieuw.'; }
    else { dirty = true; message = 'Opslaan mislukt. Bij je volgende wijziging proberen we het opnieuw.'; }
  }
  saving = false; render();
}

// ---- click & drag to reorder (mouse, pen and touch) -------------------------------------------
// The picked-up item grows 10 %, follows the pointer, and the other items slide smoothly to the
// slot they will get. On touch you hold for a moment first, so normal scrolling keeps working.
// Works for a grid (dashboard) and a list (colour order dialog); the page or the dialog autoscrolls.
const NO_DRAG = 'button, a, input, select, textarea, label';
function enableDragSort(box, { itemSel, scroller = window, onDrop, scale = 1.1 }) {
  const isWin = scroller === window;
  const off = () => (isWin ? { x: scrollX, y: scrollY } : { x: scroller.scrollLeft, y: scroller.scrollTop });
  box.addEventListener('dragstart', (e) => e.preventDefault());
  box.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !e.isPrimary) return;
    const el = e.target.closest(itemSel);
    if (!el || !box.contains(el) || e.target.closest(NO_DRAG)) return;
    const touch = e.pointerType === 'touch';
    const start = { x: e.clientX, y: e.clientY }, cur = { ...start };
    let active = false, timer = 0, items, slots, from, target, raf = 0;

    const pageRect = (n) => { const r = n.getBoundingClientRect(), o = off(); return { x: r.left + o.x, y: r.top + o.y, w: r.width, h: r.height }; };
    const stop = () => {
      clearTimeout(timer); cancelAnimationFrame(raf);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel);
      removeEventListener('touchmove', block); removeEventListener('contextmenu', block);
    };
    const block = (e2) => { if (active && e2.cancelable) e2.preventDefault(); };
    const clean = () => {
      (items || [el]).forEach((n) => { n.style.transition = n.style.transform = n.style.zIndex = n.style.willChange = ''; n.classList.remove('hb-drag'); });
      document.body.classList.remove('hb-grabbing');
    };
    const layout = () => {
      const o = off();
      const dx = cur.x + o.x - (start.x + o0.x), dy = cur.y + o.y - (start.y + o0.y);
      el.style.transform = `translate(${dx}px,${dy}px) scale(${scale})`;
      const cx = slots[from].x + slots[from].w / 2 + dx, cy = slots[from].y + slots[from].h / 2 + dy;
      let best = from, bestD = Infinity;
      slots.forEach((s2, i) => { const d = (s2.x + s2.w / 2 - cx) ** 2 + (s2.y + s2.h / 2 - cy) ** 2; if (d < bestD) { bestD = d; best = i; } });
      target = best;
      const order = items.map((_, i) => i).filter((i) => i !== from);
      order.splice(target, 0, from);
      order.forEach((orig, pos) => {
        if (orig === from) return;
        items[orig].style.transform = `translate(${slots[pos].x - slots[orig].x}px,${slots[pos].y - slots[orig].y}px)`;
      });
    };
    let o0;
    const tick = () => {
      if (!active) return;
      const r = isWin ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
      const edge = 70, zone = (cur.y - r.top < edge) ? -(edge - (cur.y - r.top)) : (r.bottom - cur.y < edge) ? edge - (r.bottom - cur.y) : 0;
      if (zone) { const step = Math.max(-22, Math.min(22, zone / 3)); if (isWin) scrollBy(0, step); else scroller.scrollTop += step; layout(); }
      raf = requestAnimationFrame(tick);
    };
    const begin = () => {
      active = true;
      items = Array.from(box.querySelectorAll(itemSel));
      from = items.indexOf(el); target = from;
      o0 = off(); slots = items.map(pageRect);
      items.forEach((n) => { n.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; n.style.willChange = 'transform'; });
      el.style.transition = 'none'; el.style.zIndex = '60'; el.classList.add('hb-drag');
      document.body.classList.add('hb-grabbing');
      if (navigator.vibrate && touch) navigator.vibrate(12);
      layout(); raf = requestAnimationFrame(tick);
    };
    const move = (e2) => {
      if (e2.pointerId !== e.pointerId) return;
      cur.x = e2.clientX; cur.y = e2.clientY;
      const moved = Math.hypot(cur.x - start.x, cur.y - start.y);
      if (!active) {
        if (touch ? moved > 10 : moved > 4) { if (touch) { stop(); return; } begin(); } // touch: moving before the hold = scrolling
        return;
      }
      e2.preventDefault(); layout();
    };
    const up = (e2) => {
      if (e2.pointerId !== e.pointerId) return;
      stop();
      if (!active) return;
      layout();
      const s2 = slots[target];
      el.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)';
      el.style.transform = `translate(${s2.x - slots[from].x}px,${s2.y - slots[from].y}px) scale(1)`;
      const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener('click', eat, true);
      setTimeout(() => removeEventListener('click', eat, true), 60);
      setTimeout(() => { const f = from, t = target; clean(); active = false; if (f !== t) onDrop(f, t); }, 210);
    };
    const cancel = (e2) => { if (e2.pointerId !== e.pointerId) return; stop(); if (active) { clean(); active = false; } };
    addEventListener('pointermove', move, { passive: false });
    addEventListener('pointerup', up);
    addEventListener('pointercancel', cancel);
    if (touch) {
      addEventListener('touchmove', block, { passive: false });
      addEventListener('contextmenu', block);
      timer = setTimeout(begin, 260);
    }
  });
}

// every change to one habit goes through here, so it can be undone (max 10)
function change(h, fn) {
  const list = (history[h.id] ||= []);
  list.push(structuredClone(h));
  if (list.length > 10) list.shift();
  delete future[h.id];
  fn(h); render(); save();
}

// ---- standaardwaarde ---------------------------------------------------------------------------
// h.defaults = [{ from: 'JJJJ-MM-DD', c: kleurId | null }]. Er wordt niets per dag opgeslagen: een
// voorbije dag zonder eigen invulling krijgt bij het tonen de standaard die toen gold. Vandaag en
// later blijven wit. h.days[dag] = {} betekent: bewust leeg gelaten.
function auto(h, k) {
  if (k >= key(new Date())) return {};
  let rule;
  for (const d of h.defaults || []) if (d.from <= k) rule = d;
  const c = rule && h.colors.find((x) => x.id === rule.c);
  return c ? { [c.id]: c.snip ? { r: REASONS[0] } : {} } : {};
}
const entry = (h, k) => h.days[k] || auto(h, k);
const defaultId = (h) => h.defaults?.at(-1)?.c || '';

// oudere regels blijven staan, zodat het verleden niet achteraf verandert
function setDefault(x, c, from) {
  x.defaults = [...(x.defaults || []).filter((d) => d.from < from), { from, c }];
}

async function defaultDialog(h) {
  const now = defaultId(h);
  const ok = await ask(`<h2 class="hb-dlg-title">Standaardwaarde</h2>
    <p class="hb-hint">Vul je een dag niet in, dan krijgt die na middernacht vanzelf deze waarde.</p>
    <label>Standaard<select id="dc"><option value="">Geen (leeg laten)</option>${h.colors.map((c) => `<option value="${c.id}" ${c.id === now ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
    <label><input type="checkbox" id="past"> Ook eerdere lege dagen vanaf 1 januari ${MIN_YEAR} invullen</label>`);
  if (!ok) return;
  const c = $('#dc', dlg).value || null;
  const past = $('#past', dlg).checked;
  if ((c || '') === now && !past) return;
  const from = past ? `${MIN_YEAR}-01-01` : key(new Date());
  change(h, (x) => setDefault(x, c, from));
}

// stripes always follow the legend order, not the click order
function paint(h, k) {
  const used = h.colors.filter((c) => entry(h, k)[c.id]);
  if (!used.length) return '';
  const step = 100 / used.length;
  return `background:linear-gradient(90deg,${used.map((c, i) => `${c.hex} ${i * step}% ${(i + 1) * step}%`)})`;
}

function yearGrid(h, big) {
  const today = key(new Date());
  let out = (big ? '<span></span>' : '') + MONTHS.map((m) => `<b>${m[0]}</b>`).join('');
  for (let d = 1; d <= 31; d++) {
    if (big) out += `<span>${d}</span>`;
    for (let m = 0; m < 12; m++) {
      if (d > daysIn(year, m)) { out += '<span></span>'; continue; }
      const k = key(new Date(year, m, d));
      const cls = `${k === today ? 'today' : ''} ${big && k === selected ? 'sel' : ''}`;
      out += big ? `<button class="cell ${cls}" style="${paint(h, k)}" data-a="day" data-id="${k}" aria-label="${d} ${MONTHS[m]}"></button>` : `<i class="${cls}" style="${paint(h, k)}"></i>`;
    }
  }
  return `<div class="hb-year ${big ? 'big' : ''}">${out}</div>`;
}

function months(h) {
  const today = key(new Date());
  return MONTHS.map((name, m) => {
    let out = ['M','D','W','D','V','Z','Z'].map((d) => `<b>${d}</b>`).join('') + '<span></span>'.repeat((new Date(year, m, 1).getDay() + 6) % 7);
    for (let d = 1; d <= daysIn(year, m); d++) {
      const k = key(new Date(year, m, d)), style = paint(h, k);
      out += `<button class="${k === today ? 'today' : ''} ${k === selected ? 'sel' : ''} ${style ? 'filled' : ''}" style="${style}" data-a="day" data-id="${k}">${d}</button>`;
    }
    return `<section id="m${m}" class="hb-m"><h2>${name} ${year}</h2><div class="hb-month">${out}</div></section>`;
  }).join('');
}

const btn = (a, label, icon, extra = '') => `<button type="button" data-a="${a}" aria-label="${label}" title="${label}" ${extra}>${icon}</button>`;
const years = () => `<span class="hb-years">${btn('prevY', 'Vorig jaar', '‹', year <= MIN_YEAR ? 'disabled' : '')}<b>${year}</b>${btn('nextY', 'Volgend jaar', '›')}</span>`;

// phone: a re-render (filling in a day, Today, undo...) must never throw you back to the top of the page
const phone = () => matchMedia('(max-width:899px)').matches;
function render() {
  // niet hertekenen terwijl iemand een kleur vasthoudt of versleept (bv. als het opslaan net klaar is)
  if (jiggle.busy()) { renderWaiting = true; return; }
  renderWaiting = false;
  const y = scrollY, keep = phone();
  drawApp();
  if (keep && Math.abs(scrollY - y) > 1) scrollTo({ top: y, behavior: 'instant' });
  jiggle.decorate();
}

function drawApp() {
  if (!getAuth()) return;
  const status = message ? `<p role="status">${message}</p>` : '';
  if (!data) { app.innerHTML = message ? `<div class="hb-center">${status}</div>` : ''; return; } // laden / foutmelding: midden op de pagina
  const h = habit();
  if (!h) {
    app.innerHTML = `<div class="hb-top${sorting ? ' is-sorting' : ''}"><h1 class="hb-home"><a href="#" data-a="home">Habits</a></h1>${years()}${btn('sort', 'Habits beheren', sorting ? 'Opslaan' : '⋯', sorting ? 'class="btn btn-primary hb-pill"' : '')}</div>${status}
      <div class="hb-dash${sorting ? ' is-sorting' : ''}">${data.habits.map((x, i) => `<article class="hb-card hb-tile" data-a="open" data-id="${x.id}" tabindex="0">
        <h2 ${sorting ? `data-a="rename" data-id="${x.id}" title="Naam wijzigen"` : ''}>${esc(x.name)}</h2>
        ${sorting ? `<div class="hb-row">${btn('up', 'Eerder zetten', '↑', `data-id="${x.id}" ${i ? '' : 'disabled'}`)}${btn('down', 'Later zetten', '↓', `data-id="${x.id}" ${i < data.habits.length - 1 ? '' : 'disabled'}`)}${btn('rename', 'Naam wijzigen', '✏️', `data-id="${x.id}"`)}${btn('remove', 'Verwijderen', 'Verwijderen', `class="btn btn-primary btn-sm hb-del" data-id="${x.id}"`)}</div>`
        : `<div class="hb-split">${yearGrid(x)}<div class="hb-legend">${x.colors.map((c) => `<span class="sw" style="background:${c.hex}" title="${esc(c.name)}"></span>`).join('')}</div></div>`}
      </article>`).join('')}<button class="hb-card hb-add" data-a="new" aria-label="Nieuwe habit">+</button></div>`;
    fitAdd();
    if (sorting) enableDragSort($('.hb-dash', app), { itemSel: '.hb-tile', onDrop: (f, t) => { const [m] = data.habits.splice(f, 1); data.habits.splice(t, 0, m); render(); save(); } });
    return;
  }
  const head = `<h1>${route()[1] ? `Statistieken van ${esc(h.name)}` : btn('rename', 'Naam wijzigen', esc(h.name), `data-id="${h.id}"`)}</h1>`;
  const bar = `<div class="hb-titlebar"><h1 class="hb-home"><a href="#" data-a="home">Habits</a></h1>${head}<span></span></div>`;
  const back = btn('back', 'Terug', `${BACK}<span class="lbl">Terug</span>`, 'class="hb-nav"');
  if (route()[1]) { app.innerHTML = `<div class="hb-card">${bar}<div class="hb-statbar">${back}</div><p class="hb-soon">Statistieken komen binnenkort.</p></div>`; return; }
  app.innerHTML = `<div class="hb-card">${bar}<div class="hb-tools"><span></span>${years()}<span class="hb-group end">${btn('month', 'Per maand', '📅', `aria-pressed="${mode === 'month'}"`)}${btn('year', 'Heel jaar', '▦', `aria-pressed="${mode === 'year'}"`)}${btn('stats', 'Statistieken', '📊')}${btn('more', 'Instellingen', '⋯')}</span></div>${status}
    <div class="hb-cols ${mode}">
      <div class="hb-rail"><div class="hb-sticky">${back}
        <span class="hb-group">${btn('undo', 'Ongedaan maken', UNDO, `class="hb-nav" ${history[h.id]?.length ? '' : 'disabled'}`)}${btn('redo', 'Opnieuw uitvoeren', REDO, `class="hb-nav" ${future[h.id]?.length ? '' : 'disabled'}`)}</span>
        ${btn('today', 'Naar vandaag', '📍 <span class="lbl">Vandaag</span>', 'class="hb-nav"')}</div></div>
      <div class="hb-days">${mode === 'month' ? months(h) : yearGrid(h, true)}</div>
      <div class="hb-legcol"><div class="hb-legsticky"><div class="hb-legend big">${h.colors.map((c) => `<button class="item" data-a="color" data-id="${c.id}" title="${esc(c.name)}${c.id === defaultId(h) ? ' (standaard)' : ''}"><span class="wig"><span class="nm"><span class="t">${esc(c.name)}</span></span><span class="sw" style="background:${c.hex}"></span></span></button>`).join('')}</div>${btn('color', 'Habit toevoegen', '<span class="flip">🎨</span> Habit toevoegen<span class="pl-plus" aria-hidden="true">+</span>', 'class="hb-nav hb-addpill"')}</div></div>
    </div></div>`;
  requestAnimationFrame(stick);
}

// desktop: the left buttons and the legend use native sticky (smooth). Only the offset is
// computed: their middle sits at the middle of the screen, but never above their start position
function stick() {
  // phone layout: the CSS needs the real height of the sticky site header and of the sticky button bar
  const nav = $('.navbar'), rail = $('.hb-rail', app);
  app.style.setProperty('--hdr', `${nav ? nav.offsetHeight : 77}px`);
  if (rail) app.style.setProperty('--rail', `${rail.offsetHeight}px`);
  // 3 regels: naar boven laten groeien in plaats van over het kleurvak
  app.querySelectorAll('.hb-legend.big .nm').forEach((n) => {
    const t = $('.t', n);
    n.classList.toggle('tall', t.offsetHeight > parseFloat(getComputedStyle(t).lineHeight) * 2.6);
  });
  const desktop = matchMedia('(min-width:900px)').matches;
  app.querySelectorAll('.hb-sticky, .hb-legsticky').forEach((el) => {
    if (!desktop) {
      // phone: the colour column floats in the middle of the free screen area (below header + button bar), not against the button bar
      if (el.classList.contains('hb-legsticky')) {
        const area = (nav ? nav.offsetHeight : 77) + (rail ? rail.offsetHeight : 60) + 6;
        // Uses the SMALL viewport height (svh = browser bars shown), which never changes while the address/search bar
        // slides away or back. So the column cannot jump. Bottom 80px stays free for the round scroll-to-top button.
        // (older browsers without svh get the plain vh line first and ignore the second one)
        const h = el.offsetHeight, mid = (unit) => `max(${area}px, calc(${area}px + (100${unit} - ${area + 80}px - ${h}px) / 2))`;
        el.style.top = mid('vh');
        el.style.top = mid('svh');
      } else el.style.top = '';
      return;
    }
    const par = el.parentElement;
    const natural = par.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(par).paddingTop);
    el.style.top = `${Math.max(100, Math.min(innerHeight / 2 - el.offsetHeight / 2, natural))}px`;
  });
}

// when the + tile would start a new row it spans the whole row
function fitAdd() {
  const grid = $('.hb-dash', app), add = $('.hb-add', app);
  if (!grid || !add) return;
  add.classList.toggle('wide', data.habits.length % getComputedStyle(grid).gridTemplateColumns.split(' ').length === 0);
}

// centres today's row (year view) or month (month view)
function scrollToday() {
  if (!habit() || route()[1] || year !== new Date().getFullYear()) return;
  requestAnimationFrame(() => (mode === 'month' ? $(`#m${new Date().getMonth()}`) : $('.hb-year .today', app))?.scrollIntoView({ block: 'center' }));
}

let dlgY = null; // phone: scroll position before a dialog opened, restored when it closes
let lightDismiss = true; // klik naast het venster sluit het
const show = (html, { dismiss = true } = {}) => { lightDismiss = dismiss; dlg.innerHTML = html; if (!dlg.open) { dlgY = phone() ? scrollY : null; dlg.showModal(); } };
// "ok" comes first in the DOM so Enter confirms; CSS puts it on the right
const actions = (ok = 'Gereed') => `<div class="hb-row rev"><button value="ok" class="btn btn-primary btn-lg">${ok}</button><button value="cancel" class="btn btn-outline btn-lg" formnovalidate>Annuleren</button></div>`;

// simple dialog; resolves true on confirm
function ask(body, ok) {
  show(`<form method="dialog">${body}${actions(ok)}</form>`);
  dlg.returnValue = '';
  if (!$('input', dlg)) $('[value=cancel]', dlg).focus();
  return new Promise((done) => dlg.addEventListener('close', () => done(dlg.returnValue === 'ok'), { once: true }));
}

async function nameDialog(h) {
  if (!(await ask(`<label>Naam van de habit<input id="n" maxlength="60" required value="${esc(h?.name || '')}"></label>`))) return;
  const name = $('#n', dlg).value.trim();
  if (!name) return;
  if (h) return change(h, (x) => { x.name = name; });
  const fresh = { id: uid(), name, colors: [], days: {} };
  data.habits.push(fresh); save(); sorting = false; location.hash = fresh.id;
}

async function removeHabit(h) {
  if (!(await ask(`<p>Weet je zeker dat je <b>${esc(h.name)}</b> en alle ingevulde dagen wilt verwijderen?</p>`, 'Verwijderen'))) return;
  data.habits = data.habits.filter((x) => x !== h);
  save(); if (route()[0]) location.hash = ''; else render();
}

function colorDialog(h, id, draft) {
  const old = h.colors.find((c) => c.id === id);
  const used = h.colors.filter((x) => x.id !== id).map((x) => x.hex.toLowerCase());
  const free = PRESETS.find((p) => !used.includes(p)) || `#${[0, 0, 0].map(() => (80 + Math.random() * 120 | 0).toString(16)).join('')}`;
  const c = draft?.c || (old ? { ...old } : { id: uid(), name: '', hex: free, snip: false, note: false });
  let at = draft?.at ?? (old ? h.colors.indexOf(old) : h.colors.length);
  const std = draft?.std ?? defaultId(h) === c.id;
  show(`<form class="hb-color"><label>Beschrijving<input name="n" maxlength="60" required value="${esc(c.name)}"></label>
    <label>Hex-kleurcode<input name="hexText" maxlength="7" autocomplete="off" spellcheck="false" inputmode="text" value="${c.hex}" aria-label="Hex-kleurcode, bijvoorbeeld #f5aecd"></label>
    <div class="hb-row">${PRESETS.map((p) => `<button type="button" class="preset" data-hex="${p}" style="background:${p}" aria-label="Kleur ${p}" ${used.includes(p) ? 'disabled title="Al in gebruik"' : ''}></button>`).join('')}<label class="preset wheel" title="Eigen kleur"><span class="flip">🎨</span><input type="color" name="hex" value="${c.hex}" aria-label="Eigen kleur"></label></div><p id="err" role="alert" hidden>Deze kleur is al in gebruik bij deze habit.</p>
    <label><input type="checkbox" name="std" ${std ? 'checked' : ''}> Standaardwaarde</label>
    <label><input type="checkbox" name="snip" ${c.snip ? 'checked' : ''}> Snipperdag (vraagt om een reden)</label>
    <label><input type="checkbox" name="note" ${c.note ? 'checked' : ''}> Notitie mogelijk</label>
    ${old ? `<div class="hb-row hb-pos">Volgorde: <span id="pos">${at + 1}</span><button type="button" data-move="-1">↑</button><button type="button" data-move="1">↓</button><button type="button" id="del">🗑️ Verwijderen</button></div>` : ''}
    <div class="hb-row"><button type="button" id="no" class="btn btn-outline btn-lg">Annuleren</button><button class="btn btn-primary btn-lg">Gereed</button></div></form>`);
  const f = $('form', dlg);
  const mark = () => {
    const hex = f.elements.hex.value;
    f.querySelectorAll('[data-hex]').forEach((p) => p.setAttribute('aria-pressed', p.dataset.hex === hex));
    if (document.activeElement !== f.elements.hexText) f.elements.hexText.value = hex;
    f.elements.hexText.setAttribute('aria-invalid', 'false');
    const wheel = $('.wheel', f), custom = !PRESETS.includes(hex);
    wheel.classList.toggle('chosen', custom); wheel.style.background = custom ? hex : '';
    const dup = used.includes(hex.toLowerCase());
    $('#err', f).hidden = !dup; f.querySelector('.btn-primary').disabled = dup;
  };
  mark(); f.elements.hex.oninput = mark;
  f.elements.hexText.oninput = () => { // typing a code: #abc, abc, #aabbcc or aabbcc
    let v = f.elements.hexText.value.trim().replace(/^#?/, '#').toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(v)) v = `#${[...v.slice(1)].map((ch) => ch + ch).join('')}`;
    const ok = /^#[0-9a-f]{6}$/.test(v);
    f.elements.hexText.setAttribute('aria-invalid', String(!ok));
    if (ok) { f.elements.hex.value = v; mark(); } else f.querySelector('.btn-primary').disabled = true;
  };
  f.elements.hexText.onblur = mark;
  f.onclick = async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.hex) { f.elements.hex.value = b.dataset.hex; mark(); }
    if (b?.dataset.move) { at = Math.max(0, Math.min(h.colors.length - 1, at + Number(b.dataset.move))); $('#pos', f).textContent = at + 1; }
    if (b?.id === 'no') dlg.close();
    if (b?.id === 'del') {
      // wat al was aangepast onthouden, zodat annuleren je precies terugbrengt
      const v = f.elements;
      const keep = { at, std: v.std.checked, c: { ...c, name: v.n.value, hex: v.hex.value, snip: v.snip.checked, note: v.note.checked } };
      // het venster niet eerst sluiten: dat 'close'-signaal zou de bevestiging meteen annuleren
      if (!(await ask(`<p>Weet je zeker dat je <b>${esc(old.name)}</b> wilt verwijderen? De kleur verdwijnt ook van alle dagen.</p>`, 'Verwijderen'))) colorDialog(h, id, keep);
      else {
        change(h, (x) => { x.colors = x.colors.filter((y) => y.id !== id); for (const k in x.days) { delete x.days[k][id]; if (!Object.keys(x.days[k]).length) delete x.days[k]; } });
      }
    }
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const v = f.elements;
    if (f.elements.hexText.getAttribute('aria-invalid') === 'true') return;
    Object.assign(c, { name: v.n.value.trim(), hex: v.hex.value, snip: v.snip.checked, note: v.note.checked });
    if (!c.name || used.includes(c.hex.toLowerCase())) return;
    const wanted = v.std.checked;
    dlg.close();
    change(h, (x) => {
      x.colors = x.colors.filter((y) => y.id !== c.id); x.colors.splice(at, 0, c);
      // er is één standaard per habit; hij geldt vanaf vandaag, het verleden verandert niet
      if (wanted !== (defaultId(x) === c.id)) setDefault(x, wanted ? c.id : null, key(new Date()));
    });
  };
}

// order of the colours of one habit: drag (or ↑ ↓), ✏️ edits a colour. Applied as ONE undo step on "Gereed".
function orderDialog(h) {
  let ids = h.colors.map((c) => c.id);
  const apply = () => {
    if (ids.every((id, i) => id === h.colors[i].id)) return;
    change(h, (x) => { x.colors = ids.map((id) => x.colors.find((c) => c.id === id)); });
  };
  const draw = () => {
    show(`<h2 class="hb-dlg-title">Kleuren ordenen</h2>
      <p class="hb-hint">Houd een kleur vast en sleep hem naar een andere plek, of gebruik de pijltjes.</p>
      <ul class="hb-order">${ids.map((id, i) => {
        const c = h.colors.find((x) => x.id === id);
        return `<li class="hb-ord" data-id="${id}"><span class="grip" aria-hidden="true">⋮⋮</span><span class="sw" style="background:${c.hex}"></span><span class="t">${esc(c.name)}</span>
          <span class="hb-ord-btns">${btn('', 'Eerder zetten', '↑', `data-mv="-1" data-id="${id}" ${i ? '' : 'disabled'}`)}${btn('', 'Later zetten', '↓', `data-mv="1" data-id="${id}" ${i < ids.length - 1 ? '' : 'disabled'}`)}${btn('', 'Kleur aanpassen', '✏️', `data-edit="${id}"`)}</span></li>`;
      }).join('')}</ul>
      <div class="hb-row"><button type="button" id="no" class="btn btn-outline btn-lg">Annuleren</button><button type="button" id="ok" class="btn btn-primary btn-lg">Gereed</button></div>`);
    enableDragSort($('.hb-order', dlg), { itemSel: '.hb-ord', scroller: dlg, onDrop: (f, t) => { const [m] = ids.splice(f, 1); ids.splice(t, 0, m); draw(); } });
    dlg.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.mv) { const i = ids.indexOf(b.dataset.id), j = i + Number(b.dataset.mv); [ids[i], ids[j]] = [ids[j], ids[i]]; draw(); }
      if (b.dataset.edit) { apply(); colorDialog(h, b.dataset.edit); }
      if (b.id === 'no') dlg.close();
      if (b.id === 'ok') { dlg.close(); apply(); }
    };
  };
  draw();
}

// edits stay in a draft (also across ‹ ›) until "Gereed"
function dayDialog(h, start) {
  const draft = {};
  let k = start;
  const draw = () => {
    const d = fromKey(k), v = (draft[k] ||= structuredClone(entry(h, k)));
    show(`<div class="hb-date">${btn('', 'Vorige dag', '‹', `data-step="-1" ${k <= `${MIN_YEAR}-01-01` ? 'disabled' : ''}`)}<b>${d.toLocaleDateString('nl-NL', { weekday: 'long' })} ${d.getDate()} ${SHORT[d.getMonth()]}</b>${btn('', 'Volgende dag', '›', 'data-step="1"')}</div>
      <div class="hb-opts">${h.colors.length ? '' : '<p>Voeg eerst rechts in het overzicht een kleur toe met +.</p>'}
      ${h.colors.map((c) => `<button type="button" class="pick" data-c="${c.id}" aria-pressed="${!!v[c.id]}"><span class="sw" style="background:${c.hex}"></span>${esc(c.name)}</button>
        ${v[c.id] && c.snip ? `<label>Reden<select data-r="${c.id}">${REASONS.map((r) => `<option ${v[c.id].r === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>` : ''}
        ${v[c.id] && c.note ? `<label>Notitie<textarea data-n="${c.id}" maxlength="500">${esc(v[c.id].n || '')}</textarea></label>` : ''}`).join('')}
      <div class="hb-row mid">${btn('', 'Alle habits wissen', 'Alle habits wissen', 'id="clear"')}</div></div>
      <div class="hb-row"><button type="button" id="no" class="btn btn-outline btn-lg">Annuleren</button><button type="button" id="ok" class="btn btn-primary btn-lg">Gereed</button></div>`, { dismiss: false }); // dagvenster: geen notitie kwijtraken door een misklik
    dlg.oninput = (e) => { const { r, n } = e.target.dataset; if (r) v[r].r = e.target.value; if (n) v[n].n = e.target.value; };
    dlg.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.step) { const next = fromKey(k); next.setDate(next.getDate() + Number(b.dataset.step)); k = key(next); draw(); }
      if (b.dataset.c) { const id = b.dataset.c; if (v[id]) delete v[id]; else v[id] = h.colors.find((c) => c.id === id).snip ? { r: REASONS[0] } : {}; draw(); }
      if (b.id === 'clear') { draft[k] = {}; draw(); }
      if (b.id === 'no') dlg.close();
      if (b.id === 'ok') {
        dlg.close(); selected = k; year = fromKey(k).getFullYear();
        const edits = Object.entries(draft).filter(([day, val]) => JSON.stringify(val) !== JSON.stringify(entry(h, day)));
        if (!edits.length) return render();
        change(h, (x) => edits.forEach(([day, val]) => {
          const std = auto(x, day);
          // gelijk aan de standaard: niets opslaan. Leeg terwijl er een standaard is: {} bewaren
          if (JSON.stringify(val) === JSON.stringify(std)) delete x.days[day];
          else if (Object.keys(val).length || Object.keys(std).length) x.days[day] = val;
          else delete x.days[day];
        }));
      }
    };
  };
  draw();
}

function click(e) {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const { a, id } = el.dataset;
  const h = data.habits.find((x) => x.id === id) || habit();
  if (a === 'open' && !sorting) location.hash = id;
  if (a === 'back') location.hash = route()[1] ? route()[0] : '';
  if (a === 'stats') location.hash = `${h.id}/stats`;
  if (a === 'prevY' || a === 'nextY') { year = Math.max(MIN_YEAR, year + (a === 'prevY' ? -1 : 1)); render(); scrollToday(); }
  if (a === 'sort') { sorting = !sorting; render(); }
  if (a === 'month' || a === 'year') { mode = a; render(); scrollToday(); }
  if (a === 'home') { e.preventDefault(); sorting = false; if (location.hash) location.hash = ''; else render(); return; }
  if (a === 'today') {
    const now = new Date(), t = $('.today', app), r = t?.getBoundingClientRect();
    selected = key(now);
    if (r && year === now.getFullYear() && r.top >= 100 && r.bottom <= innerHeight) { render(); dayDialog(habit(), selected); return; }
    year = now.getFullYear(); render(); scrollToday(); return;
  }
  if (a === 'new') nameDialog();
  if (a === 'rename') nameDialog(h);
  if (a === 'remove') removeHabit(h);
  if (a === 'up' || a === 'down') {
    const i = data.habits.indexOf(h), j = i + (a === 'up' ? -1 : 1);
    [data.habits[i], data.habits[j]] = [data.habits[j], data.habits[i]]; render(); save();
  }
  if (a === 'undo' || a === 'redo') {
    const [from, to] = a === 'undo' ? [history, future] : [future, history];
    const next = from[h.id]?.pop();
    if (next) { (to[h.id] ||= []).push(structuredClone(h)); data.habits[data.habits.indexOf(h)] = next; render(); save(); }
  }
  if (a === 'color') colorDialog(h, id);
  if (a === 'day') { selected = id; render(); dayDialog(habit(), id); }
  if (a === 'more') {
    show(`<form method="dialog" class="menu"><button value="name" class="btn btn-primary btn-lg">✏️ Naam wijzigen</button>${h.colors.length > 1 ? '<button value="order" class="btn btn-primary btn-lg">↕️ Kleuren ordenen</button>' : ''}${h.colors.length ? '<button value="std" class="btn btn-primary btn-lg">Standaardwaarde</button>' : ''}<button value="del" class="btn btn-primary btn-lg">Habit verwijderen</button><button value="" class="btn btn-outline btn-lg">Annuleren</button></form>`);
    dlg.returnValue = '';
    dlg.addEventListener('close', () => { if (dlg.returnValue === 'name') nameDialog(h); if (dlg.returnValue === 'order') orderDialog(h); if (dlg.returnValue === 'std') defaultDialog(h); if (dlg.returnValue === 'del') removeHabit(h); }, { once: true });
  }
}

export function initHabbit() {
  app = $('#hbApp');
  if (!app) return;
  dlg = $('#hbDlg');
  // alleen sluiten als indrukken én loslaten naast het venster waren (niet bij tekst selecteren)
  let downOutside = false;
  const outside = (e) => {
    const r = dlg.getBoundingClientRect();
    return e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  dlg.addEventListener('pointerdown', (e) => { downOutside = outside(e); });
  dlg.addEventListener('click', (e) => { if (lightDismiss && downOutside && outside(e)) dlg.close(); });
  jiggle = createJiggle(app, {
    onReorder: (ids) => { const h = habit(); if (h) change(h, (x) => { x.colors = ids.map((id) => x.colors.find((c) => c.id === id)); }); },
    onIdle: () => { if (renderWaiting) render(); },
  });
  dlg.addEventListener('close', () => {
    if (!dlg.open) dlg.onclick = dlg.oninput = null;
    if (dlgY !== null) { const y = dlgY; dlgY = null; scrollTo({ top: y, behavior: 'instant' }); requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' })); }
  });
  window.addEventListener('resize', () => { fitAdd(); stick(); });
  dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dlg.close(); } });
  app.addEventListener('click', click);
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('article')) click(e); });
  window.addEventListener('hashchange', () => {
    jiggle.stop(); dlg.close(); sorting = false; render();
    window.scrollTo(0, 0); scrollToday();
  });
  // staat de pagina open over middernacht, dan wordt gisteren meteen ingevuld
  let shownDay = key(new Date());
  const newDay = () => { if (shownDay !== key(new Date())) { shownDay = key(new Date()); if (data) render(); } };
  setInterval(newDay, 60000);
  document.addEventListener('visibilitychange', newDay);
  const start = () => load().then(scrollToday);
  onAuthChange(start);
  start();
}
