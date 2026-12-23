// =================================================================
// LEVENSPECH — HET BORD OP HET SCHERM
// -----------------------------------------------------------------
// Tekent het bord (SVG, schaalt vanzelf) en de voertuigen van de spelers.
// Tekenvolgorde (achter naar voor): gras → decor → wegen (hoogteverschil) → vakjes → viaducten + hun vakjes →
// regiotekst → voertuigen → zon en wolken (altijd vooraan, in de vrije ruimte boven het bord).
//   view.setPlayers(players, vehicleFor)   tokens neerzetten/verversen (gezin, voertuig, positie, kijkrichting)
//   view.moveTo(playerId, spaceId)         token rijdt naar dat vakje (Promise)
//   view.setActive(playerId)               wie aan de beurt is (gloed)
//   view.centerOn(spaceId)                 verschuift het bord naar dit vakje
//   view.setZoom(1 | 1.6 | 2.4)            1 = het hele bord past; verschuiven doe je door te slepen (geen scrollbalken)
// =================================================================
import { escapeHtml } from '../modules/utils.js';
import { sceneryMarkup, vehicleInner, passengersOf, levenspechCardInner } from './art.js';
import { customOnly } from './visuals.js';
import { TILE, ROAD_HALF } from './geometry.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const MIN_FIT_WIDTH = 820; // op een telefoon is "past" nog steeds zo breed; daar schuif je door te slepen

// Emoji exact in het midden van het vakje: we meten waar de "inkt" van het symbool echt staat (canvas) en schuiven
// de tekst zo dat het midden van het symbool op het midden van het vakje valt, ongeacht lettertype of formaat.
const emojiOffsetCache = new Map();
let measureCtx = null;
function emojiOffset(emoji, size) {
  const key = `${emoji}|${size}`;
  if (emojiOffsetCache.has(key)) return emojiOffsetCache.get(key);
  let off = null;
  try {
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    measureCtx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    measureCtx.textAlign = 'center';
    measureCtx.textBaseline = 'alphabetic';
    const m = measureCtx.measureText(emoji);
    if (Number.isFinite(m.actualBoundingBoxAscent) && (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) > 0) {
      off = { x: -((m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2), y: -((m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2) };
    }
  } catch { /* geen canvas: terugval op dominant-baseline */ }
  emojiOffsetCache.set(key, off);
  return off;
}
const OFFSETS = {
  1: [[0, 0]],
  2: [[-44, 0], [44, 12]],
  3: [[-56, -2], [0, 16], [56, -2]],
  4: [[-56, -12], [56, -12], [-56, 18], [56, 18]],
};
const BACK_TYPES = new Set(['hill', 'lake', 'pond', 'tulips']);

// ---------------------------------------------------------------
// Hulpjes voor het tekenen van wegen
// ---------------------------------------------------------------
const smoothstep = (t) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
const pts = (list) => list.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

/** Het stuk van een weg tussen twee afstanden (arc), als lijst punten, met exacte eindpunten. */
function subPath(seg, from, to) {
  const out = [];
  const at = (d) => { for (let i = 1; i < seg.path.length; i += 1) { if (d <= seg.cum[i] || i === seg.path.length - 1) { const t = (d - seg.cum[i - 1]) / ((seg.cum[i] - seg.cum[i - 1]) || 1); return [seg.path[i - 1][0] + (seg.path[i][0] - seg.path[i - 1][0]) * t, seg.path[i - 1][1] + (seg.path[i][1] - seg.path[i - 1][1]) * t]; } } return seg.path[0]; };
  const lo = Math.max(0, from); const hi = Math.min(seg.length, to);
  out.push(at(lo));
  seg.path.forEach((q, i) => { if (seg.cum[i] > lo && seg.cum[i] < hi) out.push(q); });
  out.push(at(hi));
  return out;
}

/**
 * Een strook langs een lijn (halve breedte `half`), per punt een stukje naar beneden/opzij verschoven (`shift(i, arc)`).
 * Geeft de omtrek als polygon-pad. Zo loopt een heuvel of viaduct vloeiend uit tot 0: geen sprong aan de uiteinden.
 */
function strip(path, cum, half, shift) {
  const left = []; const right = [];
  path.forEach((q, i) => {
    const a = path[Math.max(0, i - 1)]; const b = path[Math.min(path.length - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len; const ny = (b[0] - a[0]) / len;
    const [dx, dy] = shift(i, cum[i]);
    left.push([q[0] + nx * half + dx, q[1] + ny * half + dy]);
    right.push([q[0] - nx * half + dx, q[1] - ny * half + dy]);
  });
  return `${pts([...left, ...right.reverse()])}Z`;
}
const cumOf = (path) => { const c = [0]; for (let i = 1; i < path.length; i += 1) c.push(c[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); return c; };
const offsetLine = (path, d) => path.map((q, i) => { const a = path[Math.max(0, i - 1)]; const b = path[Math.min(path.length - 1, i + 1)]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - ((b[1] - a[1]) / len) * d, q[1] + ((b[0] - a[0]) / len) * d]; });

/**
 * Het hele bord als SVG-tekst (zonder DOM nodig; ook voor tests en voorbeeldplaatjes).
 */
export function boardSvgMarkup({ layout, board, spaceTypes }) {
  const { spaces } = layout;
  const view = layout.view;
  const minY = view.y0;

  const roadPath = (seg) => pts(seg.path);
  const segs = board.segments;
  const allRoads = segs.map((sg) => `<path d="${roadPath(sg)}"/>`).join('');

  // heuvel: de zijkant van de weg groeit vloeiend vanaf 0 aan het begin tot `lift` in het midden en weer terug naar 0 aan het eind
  const RAMP = 260;
  const cliffs = segs.filter((sg) => sg.lift).map((sg) => `<path d="${strip(sg.path, sg.cum, ROAD_HALF, (i, arc) => [0, sg.lift * smoothstep(Math.min(arc, sg.length - arc) / RAMP)])}" stroke-width="1"/>`).join('');

  // Kruising: de bovenste weg loopt als één rechte, ononderbroken weg over de onderste (geen bogen, gaatjes of leuningen).
  // Alle kruisingen van dezelfde weg worden samengevoegd tot één doorlopend stuk dat opnieuw bovenop getekend wordt, met
  // dezelfde rand en kleur als de gewone weg (stompe uiteinden, dus zonder naad). Zo loopt de rand over de hele kruising door.
  const spans = new Map();
  (layout.crossings || []).forEach((c) => {
    const R = ROAD_HALF / Math.max(0.5, c.sin) + 16;
    (spans.get(c.upper) || spans.set(c.upper, []).get(c.upper)).push([c.arc[c.upper] - R, c.arc[c.upper] + R]);
  });
  const bridges = [...spans.entries()].map(([id, list]) => {
    const up = segs.find((sg) => sg.id === id);
    list.sort((a, b) => a[0] - b[0]);
    const merged = [];
    list.forEach((iv) => { const last = merged[merged.length - 1]; if (last && iv[0] <= last[1] + 150) last[1] = Math.max(last[1], iv[1]); else merged.push([...iv]); });
    return merged.map(([lo, hi]) => {
      const sub = subPath(up, lo, hi);
      const sc = cumOf(sub);
      const wall = up.lift ? `<path d="${strip(sub, sc, ROAD_HALF, (i, arc) => [0, up.lift * smoothstep(Math.min(lo + arc, up.length - (lo + arc)) / RAMP)])}" fill="#9c7a45" stroke="#9c7a45" stroke-width="1"/>` : '';
      return `<g class="lp-crossing">${wall}
        <path d="${pts(sub)}" fill="none" stroke="#c9a86a" stroke-width="66" stroke-linecap="butt" stroke-linejoin="round"/>
        <path d="${pts(sub)}" fill="none" stroke="#f6e8bf" stroke-width="56" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="${pts(sub)}" fill="none" stroke="#e5cf98" stroke-width="2" stroke-dasharray="3 14" stroke-linecap="butt"/>
      </g>`;
    }).join('');
  }).join('');

  const roads = `<g fill="#9c7a45" stroke="#9c7a45" stroke-linejoin="round">${cliffs}</g>
      <g fill="none" stroke="#c9a86a" stroke-width="66" stroke-linejoin="round" stroke-linecap="round">${allRoads}</g>
      <g fill="none" stroke="#f6e8bf" stroke-width="56" stroke-linejoin="round" stroke-linecap="round">${allRoads}</g>
      <g fill="none" stroke="#e5cf98" stroke-width="2" stroke-dasharray="3 14" stroke-linecap="round">${allRoads}</g>
      ${bridges}`;

  // teksten: de plek is al uitgerekend (layout.labels), vrij van wegen, vakjes en decor
  const regionLabels = (layout.labels || []).filter((l) => l.kind === 'region').map((l) => `<text x="${l.x}" y="${l.y}" font-size="${l.size}" text-anchor="middle" class="lp-region">${escapeHtml(l.text)}</text>`).join('');
  const labelPills = (layout.labels || []).filter((l) => l.kind === 'pill').map((l) => `<g transform="translate(${l.x} ${l.y})" class="lp-pill"><rect x="${-l.w / 2}" y="-16" width="${l.w}" height="32" rx="16" fill="#fff" opacity=".96" stroke="#c9a86a" stroke-width="2"/><text text-anchor="middle" dominant-baseline="central" class="lp-seglabel">${escapeHtml(l.text)}</text></g>`).join('');

  const emojiText = (emoji, size) => {
    const o = emojiOffset(emoji, size);
    return o
      ? `<text class="lp-tile-emoji" x="${o.x.toFixed(1)}" y="${o.y.toFixed(1)}" font-size="${size}" text-anchor="middle">${emoji}</text>`
      : `<text class="lp-tile-emoji" y="1" font-size="${size}" text-anchor="middle" dominant-baseline="central">${emoji}</text>`;
  };
  const tileMarkup = (s) => {
    const t = spaceTypes[s.type] || spaceTypes.bonus;
    // Pensioen heeft de normale grootte: het laatste vakje staat dicht tegen het vorige aan en zou anders overlappen
    const big = s.type === 'start' ? 1.25 : s.type === 'church' || s.type === 'fork' || s.type === 'house' ? 1.15 : 1;
    const size = TILE * big;
    const half = size / 2;
    // Geldprijs en onverwachte kosten laten bij het aanwijzen alleen de naam van het vakje zien (niet wat er precies gebeurt)
    const title = (s.type === 'bonus' || s.type === 'expense') ? t.label : `${t.label}${s.title ? `: ${s.title}` : ''}${s.text ? ` — ${s.text}` : s.type !== 'event' ? ` — ${t.text}` : ''}`;
    const dark = s.type === 'church' || s.type === 'house' || s.type === 'retire' || s.type === 'career';
    const shape = s.type === 'fork'
      ? `<rect x="${-half * 0.78}" y="${-half * 0.78}" width="${half * 1.56}" height="${half * 1.56}" rx="10" transform="rotate(45)" fill="${s.color || t.color}" stroke="#2c2a4a" stroke-width="4"/>`
      : `<rect x="${-half}" y="${-half}" width="${size}" height="${size}" rx="${size * 0.28}" fill="${s.color || t.color}" stroke="${dark ? '#2c2a4a' : '#fff'}" stroke-width="${dark ? 4 : 3.5}"/>`;
    // de onbekende kaart: gele tegel met een oranje 16:9-kaartje met "Levenspech"
    const symbol = t.icon === 'levenspech-card'
      ? `<g transform="translate(${-27} ${-15.3}) scale(${54 / 160})">${levenspechCardInner()}</g>`
      : emojiText(t.emoji, 32 * big);
    return `<g class="lp-tile lp-tile-${s.type}" data-id="${s.id}" transform="translate(${s.x} ${s.y})" role="img" aria-label="${escapeHtml(title)}"><title>${escapeHtml(title)}</title>
      ${shape}
      ${symbol}
    </g>`;
  };
  const tilesHtml = spaces.map(tileMarkup).join('');

  // decor: eerst heuvels en meren, dan de rest van achter (boven) naar voren (onder), zodat dichterbij altijd voor staat
  const scenery = [...(layout.scenery || [])].sort((a, b) => (BACK_TYPES.has(b.type) - BACK_TYPES.has(a.type)) || (a.y - b.y));
  const sceneryHtml = scenery.map(sceneryMarkup).join('');

  return `<svg class="lp-board-svg" viewBox="${view.x0} ${minY} ${view.w} ${view.h}" role="group" aria-label="Spelbord" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="lpGrass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdeeb0"/><stop offset=".55" stop-color="#a9dc92"/><stop offset="1" stop-color="#93cf84"/></linearGradient>
      <pattern id="lpDots" width="34" height="34" patternUnits="userSpaceOnUse"><circle cx="6" cy="8" r="2" fill="#fff" opacity=".28"/><circle cx="23" cy="25" r="1.8" fill="#fff" opacity=".22"/></pattern>
      <linearGradient id="lpSkyTop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe6ff"/><stop offset="1" stop-color="#e6f6ff"/></linearGradient>
    </defs>
    <rect x="${view.x0}" y="${minY}" width="${view.w}" height="${-minY + 1}" fill="url(#lpSkyTop)"/>
    <rect x="${view.x0}" y="0" width="${view.w}" height="${view.y1}" fill="url(#lpGrass)"/><rect x="${view.x0}" y="0" width="${view.w}" height="${view.y1}" fill="url(#lpDots)"/>
    <g class="lp-scenery">${sceneryHtml}</g>
    <g class="lp-region-labels">${regionLabels}</g>
    <g class="lp-roads">${roads}</g>
    <g class="lp-tiles">${tilesHtml}</g>
    ${labelPills}
    <g class="lp-tokens"></g>
    <g class="lp-sky">${(board.sky || []).map(sceneryMarkup).join('')}</g>
  </svg>`;
}

export function createBoardView(container, { layout, board, spaceTypes, onSpaceClick = () => {} }) {
  const { spaces, byId } = layout;
  const view = layout.view;
  const minY = view.y0;
  const aspect = view.w / view.h;

  container.innerHTML = boardSvgMarkup({ layout, board, spaceTypes });

  const svg = container.querySelector('.lp-board-svg');
  const tokenLayer = svg.querySelector('.lp-tokens');
  let justDragged = false;
  svg.querySelectorAll('.lp-tiles').forEach((g) => g.addEventListener('click', (e) => {
    if (justDragged) return;
    const t = e.target.closest('.lp-tile');
    if (t) onSpaceClick(byId.get(t.dataset.id), e);
  }));

  // ---- zoom en verschuiven door te slepen -------------------------------------
  let zoom = 1;
  const mobile = () => window.innerWidth < 700;
  const borderV = () => container.offsetHeight - container.clientHeight;
  // Telefoon: vaste hoogte uit de CSS, het bord is minstens MIN_FIT_WIDTH breed (en sleep je). Computer/tablet: het hele
  // bord past precies in de breedte van het vak en het vak is zo hoog als het bord (geen groene randen, geen lege ruimte).
  const naturalHeight = () => (matchMedia('(max-width: 560px)').matches ? Math.min(620, Math.max(360, window.innerHeight * 0.62)) : Math.min(940, Math.max(420, window.innerHeight * 0.8)));
  const fitWidth = () => {
    const cw = container.clientWidth || 900;
    return mobile() ? Math.max(MIN_FIT_WIDTH, Math.min(cw, (naturalHeight() - borderV()) * aspect)) : cw;
  };
  function applySize(keepCenter = true) {
    const before = keepCenter && svg.clientWidth ? { x: (container.scrollLeft + container.clientWidth / 2) / svg.clientWidth, y: (container.scrollTop + container.clientHeight / 2) / svg.clientHeight } : null;
    // eerst de hoogte van het vak vastzetten (zodat clientHeight klopt), daarna het bord erin
    if (!mobile()) container.style.height = `${Math.round((container.clientWidth || 900) / aspect) + borderV()}px`;
    else container.style.height = '';
    const w = Math.round(fitWidth() * zoom);
    svg.style.width = `${w}px`;
    svg.style.height = `${Math.round(w / aspect)}px`;
    const pannable = w > container.clientWidth + 2 || w / aspect > container.clientHeight + 2;
    container.classList.toggle('lp-pannable', pannable);
    if (before) {
      container.scrollLeft = before.x * w - container.clientWidth / 2;
      container.scrollTop = before.y * (w / aspect) - container.clientHeight / 2;
    }
    svg.style.margin = !pannable ? 'auto' : '0';
  }
  // De waarnemer kijkt naar de ouder (niet naar het bordvak, want dat veranderen we zelf) en rekent pas in het volgende
  // beeld opnieuw uit. Zo ontstaat geen "ResizeObserver loop completed with undelivered notifications".
  let lastW = 0; let raf = 0;
  const parent = container.parentElement || container;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const w = Math.round(parent.clientWidth);
      if (w === lastW) return;
      lastW = w;
      applySize(true);
    });
  }).observe(parent);

  let drag = null;
  const cam = { raf: 0, x: 0, y: 0, tx: 0, ty: 0, t: 0, vx: 0, vy: 0 };
  container.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !container.classList.contains('lp-pannable')) return;
    cancelAnimationFrame(cam.raf); cam.raf = 0; // zelf slepen wint van de camera
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: container.scrollLeft, st: container.scrollTop, moved: false };
  });
  container.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 6) { drag.moved = true; container.classList.add('lp-dragging'); try { container.setPointerCapture(e.pointerId); } catch { /* ok */ } }
    if (drag.moved) { container.scrollLeft = drag.sl - dx; container.scrollTop = drag.st - dy; e.preventDefault(); }
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    if (drag.moved) { justDragged = true; setTimeout(() => { justDragged = false; }, 60); }
    drag = null;
    container.classList.remove('lp-dragging');
  };
  container.addEventListener('pointerup', endDrag);
  container.addEventListener('pointercancel', endDrag);
  // Ctrl/⌘ + scrollwiel zoomt; een gewone scroll beweegt gewoon de pagina
  container.addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const steps = [1, 1.6, 2.4];
    const i = steps.indexOf(zoom);
    api.setZoom(steps[Math.max(0, Math.min(2, i + (e.deltaY < 0 ? 1 : -1)))]);
    container.dispatchEvent(new CustomEvent('lp-zoom', { detail: zoom }));
  }, { passive: false });

  // ---- tokens ---------------------------------------------------------------------
  const tokens = new Map(); // playerId -> { el, art, flip, tag, key, spaceId, dir, moving }
  let players = [];
  let activeId = null;

  const tokenKey = (p, def) => JSON.stringify([def?.id, def?.art, p.color, p.avatar, p.partner?.id, p.children.map((c) => c.id), customOnly('vehicle', def || {})]);

  function buildToken() {
    const el = document.createElementNS(SVGNS, 'g');
    el.setAttribute('class', 'lp-token');
    el.innerHTML = '<g class="lp-token-art"><g class="lp-token-flip"></g></g><g class="lp-token-tag"></g>';
    tokenLayer.appendChild(el);
    return { el, art: el.querySelector('.lp-token-art'), flip: el.querySelector('.lp-token-flip'), tag: el.querySelector('.lp-token-tag'), key: '', spaceId: null, dir: 1, moving: false };
  }
  function paint(tok, p, def) {
    const key = tokenKey(p, def);
    if (tok.key === key) return;
    tok.key = key;
    const inner = vehicleInner(def, { color: p.color, passengers: passengersOf(p), image: customOnly('vehicle', def || {}) });
    // het voertuig staat direct op het vakje (onderkant net over de bovenrand van het vakje)
    tok.flip.innerHTML = `<svg x="-78" y="-84" width="156" height="78" viewBox="0 0 200 100" overflow="visible">${inner}</svg>`;
    tok.tag.innerHTML = `<circle cx="0" cy="-100" r="17" fill="${p.color}" stroke="#fff" stroke-width="4"/><text x="0" y="-100" text-anchor="middle" dominant-baseline="central" class="lp-token-num">${p.id.slice(1)}</text>`;
  }
  const place = (tok, space, ox = 0, oy = 0) => { tok.el.style.transform = `translate(${space.x + ox}px, ${space.y + oy}px)`; };
  const setDir = (tok, dir) => { tok.dir = dir; tok.flip.style.transform = `scaleX(${dir})`; };

  function layoutTokens() {
    const groups = new Map();
    players.forEach((p) => {
      const tok = tokens.get(p.id);
      if (tok) (groups.get(tok.spaceId) || groups.set(tok.spaceId, []).get(tok.spaceId)).push(p);
    });
    groups.forEach((list, spaceId) => {
      const space = byId.get(spaceId);
      const offs = OFFSETS[Math.min(4, list.length)];
      list.forEach((p, i) => place(tokens.get(p.id), space, offs[i][0], offs[i][1]));
    });
    if (activeId && tokens.has(activeId)) tokenLayer.appendChild(tokens.get(activeId).el);
  }
  /** Stilstaande voertuigen kijken naar het vakje waar ze straks naartoe rijden. */
  function faceNext() {
    players.forEach((p) => {
      const tok = tokens.get(p.id);
      if (!tok || tok.moving) return;
      const sp = byId.get(tok.spaceId);
      let dir = sp?.facing || tok.dir;
      if (sp?.type === 'fork' && p.chosen) { const nx = byId.get(p.chosen); if (nx) dir = nx.x < sp.x - 1 ? -1 : nx.x > sp.x + 1 ? 1 : dir; }
      setDir(tok, dir);
    });
  }

  const api = {
    svg,
    setPlayers(list, vehicleFor) {
      players = list;
      const ids = new Set(list.map((p) => p.id));
      tokens.forEach((tok, id) => { if (!ids.has(id)) { tok.el.remove(); tokens.delete(id); } });
      list.forEach((p) => {
        let tok = tokens.get(p.id);
        if (!tok) { tok = buildToken(); tokens.set(p.id, tok); }
        paint(tok, p, vehicleFor(p));
        if (!tok.moving) tok.spaceId = p.pos;
        tok.el.classList.toggle('lp-token-retired', p.retired);
      });
      layoutTokens();
      faceNext();
    },
    setActive(id) {
      activeId = id;
      tokens.forEach((tok, pid) => tok.el.classList.toggle('lp-token-active', pid === id));
      layoutTokens();
    },
    /** Rijdt het token naar een vakje. Resolve na de animatie. */
    moveTo(playerId, spaceId, { ms = 270, hop = true } = {}) {
      const tok = tokens.get(playerId);
      const space = byId.get(spaceId);
      if (!tok || !space) return Promise.resolve();
      const from = byId.get(tok.spaceId) || space;
      const dir = space.x < from.x - 1 ? -1 : space.x > from.x + 1 ? 1 : tok.dir;
      tok.spaceId = spaceId;
      tok.moving = true;
      setDir(tok, dir);
      tok.el.style.transition = `transform ${ms}ms ease-in-out`;
      place(tok, space);
      if (hop && tok.art.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        tok.art.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-14px)' }, { transform: 'translateY(0)' }], { duration: ms, easing: 'ease-in-out' });
      }
      return new Promise((resolve) => { setTimeout(() => { tok.moving = false; tok.el.style.transition = ''; resolve(); }, ms + 15); });
    },
    settle() {
      tokens.forEach((tok) => { tok.el.style.transition = 'none'; });
      layoutTokens();
      faceNext();
      requestAnimationFrame(() => tokens.forEach((tok) => { tok.el.style.transition = ''; }));
    },
    finishMove() { layoutTokens(); faceNext(); },
    // Camera: één doorlopende, zachte beweging naar het doel (geen losse scrollTo's die elkaar afbreken en haperen).
    centerOn(spaceId, smooth = true) {
      const s = byId.get(spaceId);
      if (!s) return;
      const w = svg.clientWidth;
      const h = svg.clientHeight;
      if (w <= container.clientWidth + 2 && h <= container.clientHeight + 2) return;
      const k = w / view.w;
      const maxL = Math.max(0, container.scrollWidth - container.clientWidth);
      const maxT = Math.max(0, container.scrollHeight - container.clientHeight);
      cam.tx = Math.min(maxL, Math.max(0, (s.x - view.x0) * k - container.clientWidth / 2));
      cam.ty = Math.min(maxT, Math.max(0, (s.y - minY) * k - container.clientHeight / 2));
      if (!smooth || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        cancelAnimationFrame(cam.raf); cam.raf = 0;
        container.scrollLeft = cam.tx; container.scrollTop = cam.ty;
        return;
      }
      if (cam.raf) return; // loopt al: het doel is bijgewerkt en de camera glijdt er vanzelf heen
      cam.x = container.scrollLeft; cam.y = container.scrollTop; cam.t = performance.now(); cam.vx = 0; cam.vy = 0;
      // Zachte start en zachte stop, met een maximumsnelheid: een grote sprong (bv. naar de volgende speler) duurt dus
      // iets langer en voelt net zo rustig als een vakje vooruit.
      const VMAX = 1500; // pixels per seconde
      const frame = (now) => {
        const dt = Math.min(0.05, (now - cam.t) / 1000);
        cam.t = now;
        const dx = cam.tx - cam.x;
        const dy = cam.ty - cam.y;
        const dist = Math.hypot(dx, dy);
        const want = Math.min(VMAX, dist * 2.4);
        const wx = dist ? (dx / dist) * want : 0;
        const wy = dist ? (dy / dist) * want : 0;
        const a = 1 - Math.exp(-dt * 7); // de snelheid groeit geleidelijk naar de gewenste snelheid
        cam.vx += (wx - cam.vx) * a;
        cam.vy += (wy - cam.vy) * a;
        cam.x += cam.vx * dt;
        cam.y += cam.vy * dt;
        container.scrollLeft = cam.x; container.scrollTop = cam.y;
        if (dist < 0.8 && Math.hypot(cam.vx, cam.vy) < 20) { container.scrollLeft = cam.tx; container.scrollTop = cam.ty; cam.raf = 0; return; }
        cam.raf = requestAnimationFrame(frame);
      };
      cam.raf = requestAnimationFrame(frame);
    },
    setZoom(z) { zoom = z; applySize(true); },
    get zoom() { return zoom; },
    refit() { applySize(false); },
    highlight(spaceId) {
      svg.querySelectorAll('.lp-tile-hl').forEach((g) => g.classList.remove('lp-tile-hl'));
      if (spaceId) svg.querySelector(`.lp-tile[data-id="${spaceId}"]`)?.classList.add('lp-tile-hl');
    },
  };
  applySize(false);
  return api;
}
