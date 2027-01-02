// =================================================================
// GANZENBORD — DOBBELSTEEN
// Gebruikt de steen en de worp van Qwixx (WebGL-kubus), in de spelerskleur,
// en zet hem naast de gans op het bord.
// =================================================================
import { dieHtml, showDie, animateDie } from '../qwixx/qwixx.js';
import { VIEW } from './geometry.js';
import { sfx } from './sound.js';

const DARK_PIPS = ['#d7ac12', '#bdbdbd', '#4fcbf2'];
export const DIE_GAP = 96; // zoveel ruimte (middelpunt tot middelpunt) tussen twee liggende stenen

// spiegelen tegen de wanden = botsen met het hek
const wall = (v, min, max) => {
  const size = max - min;
  const m = (((v - min) % (2 * size)) + 2 * size) % (2 * size);
  return { v: min + (m > size ? 2 * size - m : m), side: Math.floor((v - min) / size) };
};
const landing = ({ from, angle, distance }) => ({
  x: wall(from.x + Math.cos(angle) * distance, 56, VIEW.w - 56).v,
  y: wall(from.y + Math.sin(angle) * distance, 70, VIEW.h - 56).v,
});

/** Past richting en afstand zo aan dat geen twee stenen op dezelfde plek eindigen. */
export function planThrows(wanted, taken = []) {
  const spots = [...taken];
  return wanted.map((t) => {
    let best = t; let room = -1;
    for (let k = 0; k < 120 && room < DIE_GAP; k += 1) {
      // eerst de gewenste worp, daarna steeds iets verder ernaast
      const step = Math.ceil(k / 2) * (k % 2 ? 1 : -1);
      const candidate = { ...t, angle: t.angle + step * 0.07, distance: t.distance + (k % 5) * 35 };
      const p = landing(candidate);
      const free = Math.min(Infinity, ...spots.map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
      if (free > room) { room = free; best = candidate; }
    }
    spots.push(landing(best));
    return best;
  });
}

export function createDie(layer, onClick) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'gb-die';
  el.setAttribute('aria-label', 'Gooi de dobbelsteen');
  el.innerHTML = `<span class="gb-die-scale">${dieHtml('gb-qx', 'aria-label="Dobbelsteen"')}</span>`;
  el.onclick = onClick;
  el.hidden = true;
  layer.append(el);
  const die = el.querySelector('.qx-die');
  let pos = { x: 0, y: 0 };
  const reset = (value) => { delete die.dataset.v; showDie(die, value); };

  let resting = false;

  return {
    nudge(g) {
      if (!resting) return;
      const dx = pos.x - g.x; const dy = pos.y - (g.y - 20); const d = Math.hypot(dx, dy) || 1;
      if (d >= 66) return;
      pos = { x: Math.max(56, Math.min(VIEW.w - 56, g.x + (dx / d) * 66)), y: Math.max(70, Math.min(VIEW.h - 56, g.y - 20 + (dy / d) * 66)) };
      el.style.left = `${pos.x}px`;
      el.style.top = `${pos.y}px`;
    },
    get pos() { return pos; },
    get shown() { return !el.hidden; },
    get rolling() { return !el.hidden && !resting && el.disabled; },
    /** Een liggende steen een stukje opzij schuiven. */
    push(dx, dy) {
      pos = { x: Math.max(56, Math.min(VIEW.w - 56, pos.x + dx)), y: Math.max(70, Math.min(VIEW.h - 56, pos.y + dy)) };
      el.style.left = `${pos.x}px`;
      el.style.top = `${pos.y}px`;
    },
    /** Zet de steen (met vraagteken) klaar naast de speler die aan de beurt is. */
    ready(p, color) {
      resting = false;
      pos = p;
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
      die.style.setProperty('--die-bg', color);
      die.style.setProperty('--pip', DARK_PIPS.includes(color) ? '#2b2140' : '#ffffff');
      die._cols = null; // kleuren opnieuw uitlezen
      el.hidden = false;
      el.disabled = false;
      el.classList.add('is-ready');
      reset(null);
    },
    /**
     * Gooit de steen vanaf de gans weg in richting `angle`. Hij stuitert en rolt uit;
     * raakt hij het hek, dan kaatst hij terug het veld in.
     */
    async roll(value, duration, angle, distance) {
      resting = false;
      el.disabled = true;
      el.classList.remove('is-ready');
      const from = { ...pos };
      const start = performance.now();
      let lastSide = '0,0';
      const travel = new Promise((done) => {
        const step = (now) => {
          const f = Math.min(1, (now - start) / duration);
          const s = distance * (1 - (1 - f) ** 2.2);
          const x = wall(from.x + Math.cos(angle) * s, 56, VIEW.w - 56);
          const y = wall(from.y + Math.sin(angle) * s, 70, VIEW.h - 56);
          const side = `${x.side},${y.side}`;
          if (side !== lastSide) { lastSide = side; sfx.clack(0.22); }
          pos = { x: x.v, y: y.v };
          el.style.left = `${pos.x}px`;
          el.style.top = `${pos.y}px`;
          if (f < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
      });
      sfx.dice(duration);
      await Promise.all([travel, animateDie(die, value, { duration })]);
      resting = true;
    },
    hide() { resting = false; el.hidden = true; },
  };
}
