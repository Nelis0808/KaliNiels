// =================================================================
// GANZENBORD — DOBBELSTEEN
// Gebruikt de steen en de worp van Qwixx (WebGL-kubus), in de spelerskleur,
// en zet hem naast de gans op het bord.
// =================================================================
import { dieHtml, showDie, animateDie } from '../qwixx/qwixx.js';
import { VIEW } from './geometry.js';
import { sfx } from './sound.js';

const DARK_PIPS = ['#d7ac12', '#bdbdbd', '#4fcbf2'];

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
  const off = { x: 0, y: 0, vx: 0, vy: 0 };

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
    /** Botsing met een andere steen: opzij, en tijdens het rollen ook terugstuiteren. */
    push(dx, dy) {
      if (!resting && el.disabled) {
        Object.assign(off, { x: off.x + dx, y: off.y + dy, vx: off.vx + dx * 0.5, vy: off.vy + dy * 0.5 });
        return;
      }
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
      // spiegelen tegen de wanden = botsen
      const wall = (v, min, max) => {
        const size = max - min;
        const m = (((v - min) % (2 * size)) + 2 * size) % (2 * size);
        return { v: min + (m > size ? 2 * size - m : m), side: Math.floor((v - min) / size) };
      };
      Object.assign(off, { x: 0, y: 0, vx: 0, vy: 0 });
      const start = performance.now();
      let lastSide = '0,0';
      const travel = new Promise((done) => {
        const step = (now) => {
          const f = Math.min(1, (now - start) / duration);
          const s = distance * (1 - (1 - f) ** 2.2);
          off.x += off.vx; off.y += off.vy; off.vx *= 0.88; off.vy *= 0.88;
          const x = wall(from.x + off.x + Math.cos(angle) * s, 56, VIEW.w - 56);
          const y = wall(from.y + off.y + Math.sin(angle) * s, 70, VIEW.h - 56);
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
