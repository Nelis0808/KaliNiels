// =================================================================
// LEVENSPECH — POPUPS (meldingen, kaarten, keuzes)
// -----------------------------------------------------------------
// Eén popup tegelijk. Alle functies geven een Promise terug die klaar is
// zodra de speler iets heeft gekozen, zodat flow.js er gewoon op kan wachten.
// Keuzes die geld kosten zijn uitgeschakeld (met reden) als je ze niet kunt
// betalen, en moeten bevestigd worden: een misklik kost dus nooit geld.
// =================================================================
import { escapeHtml } from '../modules/utils.js';
import { visualHtml, playerVehicleHtml, genderOf } from './visuals.js';
import { characterSvg, levenspechCardSvg } from './art.js';
import { describePerk } from './perks.js';
import { cardText, cleanChildName, CHILD_NAME_MAX } from './engine.js';

export const eur = (n) => `€\u00A0${Math.round(n).toLocaleString('nl-NL')}`;
export const eurSigned = (n) => `${n < 0 ? '−' : '+'}${eur(Math.abs(n))}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Tekst voor popups: \n begint een nieuwe regel en elke ZIN staat in zijn geheel op een eigen regel (nooit half onder de
 * vorige zin). Een punt in een bedrag (€ 7.500) of na een getal-zonder-spatie telt niet als zinseinde.
 */
export function formatText(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const sentences = lines.flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-ZÀ-ÝÖËÏ0-9€"“‘'(])/));
  return sentences.map((x) => `<span class="lp-sent">${escapeHtml(x)}</span>`).join('');
}

export function createDialogs({ modalEl, bodyEl, toastEl, categories, getEnv }) {
  let open = null; // { resolve, onKey }
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Timing uit gameRules.ui (popupFadeInMs, popupFadeOutMs, toastMs): makkelijk aan te passen in het beheer
  const uiCfg = () => ({ popupFadeInMs: 350, popupFadeOutMs: 350, toastMs: 2200, ...(getEnv()?.content?.gameRules?.ui || {}) });
  function applyTiming() {
    const u = uiCfg();
    const k = reduced() ? 0 : 1;
    document.documentElement.style.setProperty('--lp-fade-in', `${u.popupFadeInMs * k}ms`);
    document.documentElement.style.setProperty('--lp-fade-out', `${u.popupFadeOutMs * k}ms`);
  }
  // Scrollbalk: zonder `scrollbar-gutter` verspringt de pagina als de scrollbalk verdwijnt; dan compenseren we de breedte zelf
  const gutterOk = typeof CSS !== 'undefined' && CSS.supports?.('scrollbar-gutter', 'stable');
  function lockPage(on) {
    document.body.classList.toggle('lp-modal-open', on);
    if (gutterOk) return;
    document.body.style.paddingRight = on ? `${Math.max(0, window.innerWidth - document.documentElement.clientWidth)}px` : '';
  }

  function close(value) {
    if (!open) return;
    const { resolve, onKey } = open;
    open = null;
    document.removeEventListener('keydown', onKey, true);
    const wait = reduced() ? 0 : uiCfg().popupFadeOutMs;
    modalEl.classList.add('lp-modal-out');
    modalEl.onclick = null;
    setTimeout(() => {
      if (open) return; // er is intussen al een nieuwe popup
      modalEl.classList.add('hidden');
      modalEl.classList.remove('lp-modal-out');
      lockPage(false);
      bodyEl.innerHTML = '';
      resolve(value);
    }, wait);
  }

  /** Toont `html` in de popup. buttons: [{ value, label, primary, disabled }] worden onderaan gezet. */
  function show({ html, buttons = [], dismissable = false, cls = '', labelledBy = 'Melding' }) {
    if (open) { const prev = open; open = null; document.removeEventListener('keydown', prev.onKey, true); prev.resolve(undefined); }
    return new Promise((resolve) => {
      const onKey = (e) => {
        if (e.key === 'Escape' && dismissable) { e.stopPropagation(); close(null); }
      };
      open = { resolve, onKey };
      applyTiming();
      modalEl.classList.remove('lp-modal-out');
      document.addEventListener('keydown', onKey, true);
      bodyEl.className = `lp-modal-dialog ${cls}`;
      bodyEl.setAttribute('aria-label', labelledBy);
      bodyEl.innerHTML = `${html}${buttons.length ? `<div class="lp-modal-buttons">${buttons.map((b, i) => `<button type="button" class="btn ${b.primary ? 'btn-primary' : 'btn-outline'}${b.cls ? ` ${b.cls}` : ''}" data-i="${i}" ${b.disabled ? 'disabled' : ''}>${b.label}</button>`).join('')}</div>` : ''}`;
      bodyEl.querySelectorAll('.lp-modal-buttons button').forEach((btn) => btn.addEventListener('click', () => close(buttons[Number(btn.dataset.i)].value)));
      lockPage(true);
      modalEl.classList.remove('hidden');
      modalEl.scrollTop = 0;
      bodyEl.scrollTop = 0;
      (bodyEl.querySelector('.lp-modal-buttons .btn-primary:not([disabled])') || bodyEl.querySelector('.lp-modal-buttons button:not([disabled])'))?.focus({ preventScroll: true });
      if (dismissable) modalEl.onclick = (e) => { if (e.target === modalEl) close(null); };
      else modalEl.onclick = null;
    });
  }

  // emoji mag ook 'levenspech-card' zijn: dan komt het oranje Levenspech-kaartje (onbekende kaart) als symbool
  const iconHtml = (emoji, cls) => (emoji === 'levenspech-card' ? levenspechCardSvg({ className: cls }) : escapeHtml(emoji));

  // Alle korte meldingen zijn even breed: zo breed als die van "Je krijgt een onbekende kaart!" (de Levenspech-melding, de breedste).
  // Alleen een melding met `fit` (bv. "Nog een keer draaien!") houdt zijn eigen breedte. Die referentiebreedte wordt gemeten in het lettertype
  // dat de speler echt ziet, zodat hij ook klopt als het lettertype op een ander apparaat net iets anders is.
  const REF_TOAST = { title: 'Je krijgt een onbekende kaart!', text: 'Pas aan het einde van het spel zie je wat erop staat.' };
  function toastWidth() {
    const probe = document.createElement('div');
    probe.className = 'lp-toast-item lp-toast-probe';
    probe.setAttribute('aria-hidden', 'true');
    probe.innerHTML = `<span class="lp-toast-icon">${iconHtml('levenspech-card', 'lp-mcard lp-mcard-toast')}</span><span class="lp-toast-body"><b class="lp-toast-title">${escapeHtml(REF_TOAST.title)}</b><span class="lp-toast-text">${formatText(REF_TOAST.text)}</span></span>`;
    toastEl.appendChild(probe);
    const w = Math.ceil(probe.getBoundingClientRect().width);
    probe.remove();
    return w;
  }

  // Korte melding: titel en tekst onder elkaar. Blijft `toastMs` staan (uit gameRules.ui), langere tekst iets langer.
  async function toast(content, { emoji = '', ms = null, fit = false } = {}) {
    const parts = typeof content === 'string' ? { title: content, text: '' } : content;
    const len = (parts.title || '').length + (parts.text || '').length;
    const dur = ms ?? Math.min(7000, uiCfg().toastMs + Math.max(0, len - 40) * 20);
    const out = reduced() ? 0 : uiCfg().popupFadeOutMs;
    const el = document.createElement('div');
    el.className = 'lp-toast-item';
    el.style.setProperty('--lp-toast-out', `${out}ms`);
    el.innerHTML = `${emoji ? `<span class="lp-toast-icon" aria-hidden="true">${iconHtml(emoji, 'lp-mcard lp-mcard-toast')}</span>` : ''}<span class="lp-toast-body"><b class="lp-toast-title">${escapeHtml(parts.title || '')}</b>${parts.text ? `<span class="lp-toast-text">${formatText(parts.text)}</span>` : ''}</span>`;
    applyTiming();
    if (!fit) { const w = toastWidth(); if (w > 0) { el.style.width = `${w}px`; el.style.maxWidth = '100%'; el.style.boxSizing = 'border-box'; el.style.justifyContent = 'center'; } }
    toastEl.appendChild(el);
    while (toastEl.children.length > 3) toastEl.firstChild.remove();
    setTimeout(() => el.classList.add('lp-toast-out'), dur);
    setTimeout(() => el.remove(), dur + out + 50);
    await sleep(Math.min(dur, 1100));
  }

  async function notice({ player, emoji = 'ℹ️', title = '', text = '', minor = false, fit = false }) {
    if (minor) { await toast({ title, text }, { emoji, fit }); return; }
    await show({
      html: `<div class="lp-notice" ${player ? `style="--pc:${player.color}"` : ''}>
        <div class="lp-notice-emoji" aria-hidden="true">${iconHtml(emoji, 'lp-mcard lp-mcard-big')}</div>
        <h2>${escapeHtml(title)}</h2>${text ? `<p>${formatText(text)}</p>` : ''}</div>`,
      buttons: [{ value: true, label: 'OK', primary: true }],
    });
  }

  function cardFace(card, { amount, note, player }) {
    const cat = categories[card.category] || { label: 'Kaart', emoji: '🃏', color: '#8b55c7' };
    const color = card.color || cat.color;
    const perkNote = note ? `<p class="lp-card-note">✨ ${escapeHtml(note)}</p>` : '';
    return `<article class="lp-card" style="--cc:${escapeHtml(color)}">
      <header class="lp-card-head"><span aria-hidden="true">${escapeHtml(card.emoji || cat.emoji)}</span> ${escapeHtml(cat.label)}</header>
      <div class="lp-card-art">${visualHtml('card', { ...card, color, emoji: card.emoji || cat.emoji }, { className: 'lp-card-img', alt: card.title })}</div>
      <h2 class="lp-card-title">${escapeHtml(card.title)}</h2>
      <p class="lp-card-text">${formatText(cardText(card, getEnv?.(), player))}</p>
      ${amount ? `<div class="lp-card-amount ${amount > 0 ? 'lp-plus' : 'lp-minus'}">${eurSigned(amount)}</div>` : ''}${perkNote}
      <footer class="lp-card-foot">LEVENSPECH${player ? ` · ${escapeHtml(player.name)}` : ''}</footer>
    </article>`;
  }

  // `skip`: voegt onder OK een knop "Overslaan" toe; geeft dan 'skip' terug als de speler die kiest (anders true).
  async function showCard(player, card, info, { skip = false } = {}) {
    const buttons = [{ value: true, label: 'OK', primary: true }];
    if (skip) buttons.push({ value: 'skip', label: 'Overslaan', cls: 'lp-skip-btn' });
    return show({
      cls: `lp-modal-card${skip ? ' lp-has-skip' : ''}`,
      html: `<div class="lp-flip ${reduced() ? 'lp-flip-done' : ''}"><div class="lp-flip-back" aria-hidden="true"><span>🃏</span><b>Levenswegkaart</b></div><div class="lp-flip-front">${cardFace(card, { ...info, player })}</div></div>`,
      buttons,
      labelledBy: `Levenswegkaart: ${card.title}`,
    });
  }

  async function showMoney(player, { title, text, amount, note, emoji }) {
    await showCard(player, { id: 'space-money', title, description: text, category: amount >= 0 ? 'windfall' : 'unexpected-expense', emoji }, { amount, note });
  }

  // ---- keuzes --------------------------------------------------------
  const perkList = (perks) => (perks || []).map((p) => describePerk(p)).filter(Boolean).map((t) => `<li>${escapeHtml(t)}</li>`).join('');

  function optionHtml(kind, o, ctx) {
    const it = o.item;
    const dis = o.disabled;
    const reason = dis && o.reason ? `<p class="lp-opt-reason">⛔ ${escapeHtml(o.reason)}</p>` : '';
    let vis = '';
    let body = '';
    if (kind === 'career') {
      vis = visualHtml('career', it, { className: 'lp-opt-img', gender: ctx.gender });
      body = `<h3>${escapeHtml(it.name)}</h3><p>${escapeHtml(it.description || '')}</p>
        <p class="lp-opt-price">💶 ${eur(it.salary)} per uitbetaling${it.bonus ? ` · bonus ${eur(it.bonus)}` : ''}</p>${it.studyCost ? `<p class="lp-opt-sub">🎓 Studiekosten ${eur(it.studyCost)}</p>` : ''}
        ${(it.perks || []).length ? `<ul class="lp-perks">${perkList(it.perks)}</ul>` : ''}`;
    } else if (kind === 'partner') {
      vis = characterSvg(it, { size: 88, shirt: ctx.shirt, title: it.name });
      body = `<h3>${escapeHtml(it.name)}</h3><p>${escapeHtml(it.tagline || '')}</p>`;
    } else if (kind === 'house') {
      vis = `${visualHtml('house', it, { className: 'lp-opt-img' })}<span class="lp-opt-badge" aria-hidden="true">${escapeHtml(it.emoji || '🏠')}</span>`;
      body = `<h3>${escapeHtml(it.name)}</h3><p>${escapeHtml(it.description || '')}</p>
        <p class="lp-opt-price">🏷️ ${eur(o.price)}${o.discount ? ` <small>(${o.discount}% korting)</small>` : ''}</p>
        ${o.mystery != null ? `<div class="lp-opt-cards"><span class="lp-opt-cards-main">${iconHtml('levenspech-card', 'lp-mcard lp-mcard-inline')}<b>${o.mystery === 1 ? '1 Levenspech-kaart' : `${o.mystery} Levenspech-kaarten`}</b></span>${o.mysteryDelta ? `<small class="lp-opt-delta">(${o.mysteryDelta > 0 ? `+${o.mysteryDelta} erbij` : `${-o.mysteryDelta} eraf`} t.o.v. je huidige huis)</small>` : ''}</div>` : ''}
        ${o.tradeIn ? `<p class="lp-opt-sub">Je oude huis levert ${eur(o.tradeIn)} op → je betaalt ${o.net >= 0 ? eur(o.net) : `niets (je ontvangt ${eur(-o.net)})`}</p>` : ''}
        ${(it.perks || []).length ? `<ul class="lp-perks">${perkList(it.perks)}</ul>` : ''}`;
    } else if (kind === 'vehicle') {
      vis = ctx.vehicleVisual(it);
      body = `<h3>${escapeHtml(it.name)}</h3><p>${escapeHtml(it.description || '')}</p>
        <p class="lp-opt-price">🏷️ ${eur(o.price)}${o.discount ? ` <small>(${o.discount}% korting)</small>` : ''} · 👥 ${Math.min(6, it.capacity || 6)} plekken</p>
        ${o.tradeIn ? `<p class="lp-opt-sub">Inruil ${eur(o.tradeIn)} → je betaalt ${o.net >= 0 ? eur(o.net) : `niets (je ontvangt ${eur(-o.net)})`}</p>` : ''}
        ${(it.perks || []).length ? `<ul class="lp-perks">${perkList(it.perks)}</ul>` : ''}`;
    } else if (kind === 'investment') {
      vis = `<span class="lp-vis lp-vis-emoji lp-opt-img" style="--c:#38b88f">${escapeHtml(it.emoji || '📈')}</span>`;
      body = `<h3>${escapeHtml(it.name)}</h3><p>${escapeHtml(it.description || '')}</p><p class="lp-opt-price">💰 Inleg ${eur(it.cost)}${it.wheel ? ' · 🎡 rad bepaalt de uitkomst' : ` · waarde ${eur(it.value)}`}</p>`;
    } else if (kind === 'opponent') {
      vis = characterSvg(it.avatar, { size: 84, shirt: it.color, title: it.name });
      body = `<h3>${escapeHtml(it.name)}</h3><p>Contant: ${eur(it.money)}</p><p>${it.career ? `${escapeHtml(it.career.emoji || '')} ${escapeHtml(it.career.name)}` : 'Nog geen carrière'}</p>`;
    } else if (kind === 'swap') {
      // de speler met wie je kunt ruilen: zijn beroep, salaris en voordelen, en wat dat voor jullie allebei betekent
      const c = o.career || it.career || {};
      const perks = perkList(c.perks);
      vis = characterSvg(it.avatar, { size: 84, shirt: it.color, title: it.name });
      body = `<h3>${escapeHtml(it.name)}</h3>
        <p class="lp-opt-job">${escapeHtml(c.emoji || '')} <b>${escapeHtml(c.name || 'Geen beroep')}</b></p>
        <p class="lp-opt-price">💶 ${eur(c.salary || 0)} per uitbetaling</p>
        ${perks ? `<ul class="lp-perks">${perks}</ul>` : ''}
        <p class="lp-opt-sub">Na de ruil verdien jij ${eur(o.after)} per uitbetaling<br>en ${escapeHtml(it.name)} verdient ${eur(o.theirAfter)} per uitbetaling.</p>`;
    } else if (kind === 'insurance') {
      vis = `<span class="lp-vis lp-vis-emoji lp-opt-img" style="--c:#3b82c4">${escapeHtml(it.emoji)}</span>`;
      body = `<h3>${escapeHtml(it.label)}</h3><p>Vergoedt ${Math.round(it.coverage * 100)}% van de schade.</p><p class="lp-opt-price">🛡️ Eenmalige premie ${eur(it.premium)}</p>`;
    } else if (kind === 'fork') {
      vis = `<span class="lp-vis lp-vis-emoji lp-opt-img" style="--c:#5b6bd6">${escapeHtml(it.emoji || '🔀')}</span>`;
      body = `<h3>${escapeHtml(it.label)}</h3><p>${escapeHtml(it.text || '')}</p>`;
    }
    return `<button type="button" class="lp-opt lp-opt-${kind}" data-id="${escapeHtml(String(o.id))}" ${dis ? 'disabled aria-disabled="true"' : ''}>
      <div class="lp-opt-vis">${vis}</div><div class="lp-opt-body">${body}${reason}</div></button>`;
  }

  /** Bij beroep ruilen: het beroep, salaris en de voordelen van de speler die ruilt (jijzelf), boven de keuzes. */
  function swapSelfHtml(player, self) {
    const c = self.career;
    const perks = perkList(c.perks);
    return `<div class="lp-swap-self"><small>Jouw beroep · ${escapeHtml(player.name)}</small>
      <h3>${escapeHtml(c.emoji || '')} ${escapeHtml(c.name)}</h3>
      <p class="lp-opt-price">💶 ${eur(c.salary || 0)} per uitbetaling</p>
      ${perks ? `<ul class="lp-perks">${perks}</ul>` : ''}
      <p class="lp-opt-sub">Je verdient nu in totaal ${eur(self.salary)} per uitbetaling<br>(met promoties en voordelen).</p></div>`;
  }

  const CONFIRM = { career: 'Dit beroep kiezen', partner: 'Samen verder', house: 'Kopen', vehicle: 'Kopen', investment: 'Beleggen', fork: 'Deze route', opponent: 'Uitdagen!', swap: 'Ruilen!', insurance: 'Afsluiten' };

  /** Laat de speler één optie kiezen (of overslaan). Geeft het id of null.
   *  Met `multi` (verzekeringen) mag je meerdere opties tegelijk aanvinken: dan krijg je een lijst met id's (of null). */
  async function choose({ player, kind, title, text, note = '', options, allowSkip, multi = false, self = null }) {
    const ctx = {
      shirt: player.color,
      gender: genderOf(player.avatar), // man of vrouw: bepaalt welk carrièreplaatje getoond wordt
      vehicleVisual: (v) => playerVehicleHtml({ ...player, children: [], partner: null }, v, { className: 'lp-vis-svg', passengers: [] }),
    };
    // Carrièrekeuze: geen losse uitlegtekst, alleen het kleine gekleurde regeltje "Speler 2: Kies je carrière"
    // (kleiner scherm, grotere vakken). Andere keuzes behouden hun uitleg.
    const compact = kind === 'career';
    const html = `<div class="lp-choose ${compact ? 'lp-choose-compact' : ''}" style="--pc:${player.color}">
      <p class="lp-choose-who">${escapeHtml(player.name)}${compact ? ': Kies je carrière' : ''}</p>
      <h2>${escapeHtml(title)}</h2>${text && !compact ? `<p class="lp-choose-text">${escapeHtml(text)}</p>` : ''}
      ${note ? `<p class="lp-choose-note">${formatText(note)}</p>` : ''}
      ${self?.career ? swapSelfHtml(player, self) : ''}
      <div class="lp-opt-grid lp-opt-grid-${kind}" data-n="${options.length}">${options.map((o) => optionHtml(kind, o, ctx)).join('')}</div></div>`;
    const buttons = [];
    if (allowSkip) buttons.push({ value: null, label: kind === 'partner' ? 'Liever niet' : 'Overslaan' });
    const promise = show({ html, buttons, cls: 'lp-modal-wide', labelledBy: title });
    // selecteren + bevestigen (voor fork direct)
    const grid = bodyEl.querySelector('.lp-opt-grid');
    let selected = null;
    let selectedMany = [];
    const bar = document.createElement('div');
    bar.className = 'lp-confirm-bar';
    bar.innerHTML = `<button type="button" class="btn btn-primary" disabled>${multi ? 'Kies een of beide' : 'Kies een optie'}</button>`;
    const confirmBtn = bar.querySelector('button');
    bodyEl.insertBefore(bar, bodyEl.querySelector('.lp-modal-buttons') || null);
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.lp-opt');
      if (!btn || btn.disabled) return;
      if (kind === 'fork') { close(btn.dataset.id); return; }
      if (multi) {
        btn.classList.toggle('lp-opt-selected');
        btn.setAttribute('aria-pressed', String(btn.classList.contains('lp-opt-selected')));
        const ids = [...grid.querySelectorAll('.lp-opt-selected')].map((b) => b.dataset.id);
        selectedMany = options.filter((o) => ids.includes(String(o.id)));
        const total = selectedMany.reduce((n, o) => n + (o.item?.premium || 0), 0);
        if (!selectedMany.length) { confirmBtn.disabled = true; confirmBtn.textContent = 'Kies een of beide'; }
        else if (total > player.money) { confirmBtn.disabled = true; confirmBtn.textContent = `Samen ${eur(total)}: je mist nog ${eur(total - player.money)}`; }
        else { confirmBtn.disabled = false; confirmBtn.textContent = selectedMany.length > 1 ? `Beide afsluiten voor ${eur(total)}` : `Afsluiten voor ${eur(total)}`; }
        return;
      }
      grid.querySelectorAll('.lp-opt').forEach((b) => b.classList.toggle('lp-opt-selected', b === btn));
      selected = options.find((o) => String(o.id) === btn.dataset.id);
      let label = CONFIRM[kind];
      if (kind === 'house' || kind === 'vehicle') label = `${selected.net >= 0 ? `Kopen voor ${eur(selected.net)}` : `Ruilen (je ontvangt ${eur(-selected.net)})`}`;
      if (kind === 'investment') label = `Beleggen voor ${eur(selected.item.cost)}`;
      if (kind === 'insurance') label = `Afsluiten voor ${eur(selected.item.premium)}`;
      if (kind === 'swap') label = `Ruilen met ${selected.item.name}`;
      confirmBtn.textContent = label;
      confirmBtn.disabled = false;
    });
    confirmBtn.addEventListener('click', () => {
      if (multi) { if (selectedMany.length) close(selectedMany.map((o) => String(o.id))); return; }
      if (selected) close(String(selected.id));
    });
    if (kind === 'fork') {
      // Routekeuze: met "Bord bekijken" vervaagt de popup tijdelijk, zodat je het bord (zoomen, verschuiven, de wegen bekijken) kunt zien
      // voordat je kiest. Een knop onderin het scherm brengt de keuze weer terug (de popup vervaagt dan weer in).
      bar.innerHTML = '<button type="button" class="btn btn-outline lp-peek-btn">👁️ Bord bekijken</button>';
      const dock = document.createElement('div');
      dock.className = 'lp-peek-dock hidden';
      dock.innerHTML = '<button type="button" class="btn btn-primary">↩️ Terug naar de keuze</button>';
      document.body.appendChild(dock);
      const setPeek = (on) => {
        modalEl.classList.toggle('lp-modal-peek', on);
        document.body.classList.toggle('lp-peeking', on);
        dock.classList.toggle('hidden', !on);
        if (!on) bar.querySelector('button')?.focus({ preventScroll: true });
      };
      bar.querySelector('button').addEventListener('click', () => setPeek(true));
      dock.querySelector('button').addEventListener('click', () => setPeek(false));
      promise.finally(() => { dock.remove(); modalEl.classList.remove('lp-modal-peek'); document.body.classList.remove('lp-peeking'); });
    }
    if (options.every((o) => o.disabled) && !allowSkip) {
      // niets mogelijk en niet over te slaan: sluit zonder keuze, zodat het spel nooit blijft hangen
      await sleep(0);
      bar.innerHTML = '<p class="lp-opt-reason">Geen enkele optie is mogelijk.</p>';
      bodyEl.querySelector('.lp-modal-buttons')?.remove();
      const ok = document.createElement('div');
      ok.className = 'lp-modal-buttons';
      ok.innerHTML = '<button type="button" class="btn btn-primary">Doorgaan</button>';
      ok.querySelector('button').addEventListener('click', () => close(null));
      bodyEl.appendChild(ok);
    }
    return promise;
  }

  /** Na een geboorte: geef het kindje (of elk kindje van een tweeling) een naam. Komt VOOR de ooievaar-animatie.
   *  Elke baby heeft al een voorgestelde naam (staat er standaard); klik je in het vak, dan verdwijnt die en begin je schoon met typen.
   *  Maximaal 15 tekens (letters en cijfers). Laat je het vak leeg, dan komt het voorstel terug. Geeft een lijst namen terug (volgorde van de baby's). */
  async function nameBabies({ player, babies, familySize, taken = [] }) {
    const twins = babies.length > 1;
    const suggestions = babies.map((b) => b.name);
    const values = [...suggestions];
    const headline = twins ? 'Hoera, een tweeling!' : `Hoera, een ${babies[0].gender === 'f' ? 'meisje' : 'jongetje'}!`;
    const question = twins ? 'Hoe wil jij de tweeling noemen?' : 'Hoe wil jij het kindje noemen?';
    const input = (i) => `<input type="text" class="lp-name-input" data-i="${i}" value="${escapeHtml(suggestions[i])}" maxlength="${CHILD_NAME_MAX}" autocomplete="off" autocapitalize="words" spellcheck="false" aria-label="${twins ? `Naam van baby ${i + 1}` : 'Naam van de baby'}" style="--cc:${escapeHtml(player.color)}">`;
    const html = `<div class="lp-notice lp-namebaby" style="--pc:${escapeHtml(player.color)}">
      <div class="lp-notice-emoji" aria-hidden="true">${twins ? '👶👶' : babies[0].gender === 'f' ? '👧' : '👦'}</div>
      <h2>${escapeHtml(headline)}</h2>
      <p>${escapeHtml(question)}</p>
      <div class="lp-name-row">${babies.map((_, i) => `${i ? '<span class="lp-name-and">en</span>' : ''}${input(i)}`).join('')}</div>
      <p class="lp-name-hint" aria-live="polite"></p>
      <p>Je gezin bestaat nu uit ${familySize} personen.</p></div>`;
    const promise = show({ html, buttons: [{ value: true, label: 'OK', primary: true }], labelledBy: headline });
    const root = bodyEl;
    const ok = root.querySelector('.lp-modal-buttons .btn');
    const hint = root.querySelector('.lp-name-hint');
    const inputs = [...root.querySelectorAll('.lp-name-input')];
    const effective = () => inputs.map((el, i) => cleanChildName(el.value) || suggestions[i]);
    const validate = () => {
      const names = effective();
      const lower = names.map((n) => n.toLowerCase());
      const dupe = lower.some((n, i) => lower.indexOf(n) !== i || taken.some((t) => String(t).toLowerCase() === n));
      hint.textContent = dupe ? 'Elk kindje in het gezin heeft een eigen naam.' : '';
      ok.disabled = dupe;
      names.forEach((n, i) => { values[i] = n; });
    };
    inputs.forEach((el, i) => {
      // klik je in het vak, dan verdwijnt de voorgestelde naam volledig (alleen zolang je er zelf nog niets van gemaakt hebt)
      el.addEventListener('focus', () => { if (!el.dataset.touched) { el.value = ''; el.dataset.touched = '1'; validate(); } });
      el.addEventListener('input', () => {
        const clean = el.value.replace(/[^\p{L}\p{N} '’-]/gu, '').slice(0, CHILD_NAME_MAX);
        if (clean !== el.value) el.value = clean;
        validate();
      });
      // blijft het vak leeg, dan komt het voorstel terug
      el.addEventListener('blur', () => { if (!cleanChildName(el.value)) { el.value = suggestions[i]; delete el.dataset.touched; validate(); } });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!ok.disabled) ok.click(); } });
    });
    validate();
    await promise;
    return values;
  }

  /** Casino-pensioen: kies `picks` getallen en een inzet. Geeft { picks, stake }. */
  async function casino({ player, picks, maxStake, wheelMax }) {
    const chosen = new Set();
    let stake = Math.min(maxStake, 100000);
    const step = 10000;
    const html = `<div class="lp-casino" style="--pc:${player.color}">
      <div class="lp-notice-emoji" aria-hidden="true">🎰</div><h2>Casino-pensioen</h2>
      <p>Kies precies <b>${picks}</b> getallen. Draai je straks een van die getallen, dan <b>verdubbelt</b> je inzet. Draai je een ander getal, dan is je inzet weg.</p>
      <div class="lp-pick-grid" data-n="${wheelMax}">${Array.from({ length: wheelMax }, (_, i) => `<button type="button" class="lp-pick" data-n="${i + 1}" aria-pressed="false">${i + 1}</button>`).join('')}</div>
      <p class="lp-pick-count" aria-live="polite"></p>
      <div class="lp-stake"><button type="button" class="lp-iconbtn" data-stake="-1" aria-label="Minder inzetten">−</button><output class="lp-stake-val"></output><button type="button" class="lp-iconbtn" data-stake="1" aria-label="Meer inzetten">+</button></div>
      <p class="lp-stake-note">Maximaal ${eur(maxStake)} (je hebt ${eur(player.money)}).</p></div>`;
    const promise = show({ html, buttons: [{ value: 'go', label: '🎰 Zetten en draaien', primary: true, disabled: true }], cls: 'lp-modal-wide', labelledBy: 'Casino-pensioen' });
    const root = bodyEl;
    const go = root.querySelector('.lp-modal-buttons .btn');
    const refreshUi = () => {
      root.querySelector('.lp-pick-count').textContent = `${chosen.size} van ${picks} gekozen`;
      root.querySelector('.lp-stake-val').textContent = eur(stake);
      go.disabled = chosen.size !== picks;
      root.querySelectorAll('.lp-pick').forEach((b) => b.setAttribute('aria-pressed', String(chosen.has(Number(b.dataset.n)))));
    };
    root.querySelector('.lp-pick-grid').addEventListener('click', (e) => {
      const b = e.target.closest('.lp-pick');
      if (!b) return;
      const n = Number(b.dataset.n);
      if (chosen.has(n)) chosen.delete(n); else if (chosen.size < picks) chosen.add(n);
      refreshUi();
    });
    root.querySelector('.lp-stake').addEventListener('click', (e) => {
      const b = e.target.closest('[data-stake]');
      if (!b) return;
      stake = Math.max(0, Math.min(maxStake, stake + Number(b.dataset.stake) * step));
      refreshUi();
    });
    refreshUi();
    await promise;
    return { picks: [...chosen].sort((a, b) => a - b), stake };
  }

  /** Cijfer van het rad kopen (optioneel). Geeft het gekozen cijfer of null. */
  async function numberShop({ player, options, cost, payout }) {
    const html = `<div class="lp-casino" style="--pc:${player.color}">
      <div class="lp-notice-emoji" aria-hidden="true">🔢</div><h2>Een cijfer kopen</h2>
      <p>Voor ${eur(cost)} word je eigenaar van een cijfer van het rad. Elke keer dat iemand dat cijfer draait (behalve in een duel) krijg jij ${eur(payout)}.</p>
      <div class="lp-pick-grid" data-n="${options.length}">${options.map((o) => `<button type="button" class="lp-pick ${o.owner ? 'lp-pick-owned' : ''}" data-n="${o.n}" ${o.ok ? '' : 'disabled'} aria-pressed="false" title="${o.owner ? `Van ${escapeHtml(o.owner.name)}` : o.ok ? 'Beschikbaar' : 'Te duur'}">${o.n}${o.owner ? `<small style="background:${o.owner.color}">${escapeHtml(o.owner.name.slice(0, 6))}</small>` : ''}</button>`).join('')}</div>
      ${player.money < cost ? `<p class="lp-opt-reason">⛔ Je mist nog ${eur(cost - player.money)}.</p>` : ''}</div>`;
    const promise = show({ html, buttons: [{ value: 'buy', label: `Kopen voor ${eur(cost)}`, primary: true, disabled: true }, { value: null, label: 'Niet nu' }], labelledBy: 'Cijfer kopen' });
    let picked = null;
    const buy = bodyEl.querySelector('.lp-modal-buttons .btn');
    bodyEl.querySelector('.lp-pick-grid').addEventListener('click', (e) => {
      const b = e.target.closest('.lp-pick');
      if (!b || b.disabled) return;
      picked = Number(b.dataset.n);
      bodyEl.querySelectorAll('.lp-pick').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      buy.disabled = false;
      buy.textContent = `Cijfer ${picked} kopen voor ${eur(cost)}`;
    });
    const v = await promise;
    return v === 'buy' ? picked : null;
  }

  return { show, close, toast, notice, showCard, showMoney, choose, nameBabies, casino, numberShop, get isOpen() { return Boolean(open); } };
}
