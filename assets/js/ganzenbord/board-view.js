// =================================================================
// GANZENBORD — BORD EN CAMERA
// Het bord is één "wereld" van 1740 x 1060 px; de camera verschuift en
// schaalt die wereld met een veer (zachte start, zachte stop). Met
// follow(fn) volgt hij iets dat beweegt (gans, dobbelsteen).
// =================================================================
import { VIEW } from './geometry.js';
import { INK } from './art.js';
import { tileScene, sceneOptions } from './tiles.js';
import { scenery, border, resort } from './scenery.js';

export const TILE_STYLE = {
  gans: '#ffd34d', wacht: '#c3b1ff', vooruit: '#9be58b', finish: '#ffd23f', achteruit: '#ffab91',
  tegenwind: '#e89a9a', vos: '#ff7a6b', wervelwind: '#8fd8ff', kanon: '#ff7a6b', ladder: '#e2b07a', vijver: '#7fd6ea',
  ufo: '#b6f26b', ballon: '#ffb3d9', magneet: '#d9a3ff', ei: '#fff1a8', hok: '#c8482b', veer: '#ffe066', mandje: '#f4b183', put: '#a7b4c2',
};
export const ZOOMS = { all: 1, big: 1.75 };

/** Houten ladders tussen twee vakken, met schaduw; de nummers staan aan de uiteinden. */
function ladders(mode, layout) {
  return Object.entries(mode.tiles).filter(([n, t]) => t.type === 'ladder' && Number(n) < t.to).map(([n, t]) => {
    const a = layout.tiles[n];
    const b = layout.tiles[t.to];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len; const uy = (b.y - a.y) / len;
    const L = len + 12;
    const rails = `M0 -13L${L} -10M0 13L${L} 10`;
    const rungs = Array.from({ length: Math.floor((L - 14) / 13) }, (_, i) => { const x = 10 + i * 13; return `M${x} ${-13 + (3 * x) / L}V${13 - (3 * x) / L}`; }).join('');
    const pos = `translate(${a.x - ux * 6} ${a.y - uy * 6}) rotate(${(Math.atan2(uy, ux) * 180) / Math.PI})`;
    const badge = (x, y, num) => `<rect x="${x - 19}" y="${y - 12}" width="38" height="23" rx="8" class="gb-badge" style="stroke:#8a5230"/><text x="${x}" y="${y + 7}" class="gb-num">${num}</text>`;
    return `<g transform="translate(5 7) ${pos}" fill="none" stroke="#0004" stroke-width="7" stroke-linecap="round"><path d="${rails}${rungs}"/></g>
      <g transform="${pos}" fill="none" stroke-linecap="round">
        <path d="${rungs}" stroke="${INK}" stroke-width="8"/><path d="${rungs}" stroke="#d9a466" stroke-width="4"/>
        <path d="${rails}" stroke="${INK}" stroke-width="10"/><path d="${rails}" stroke="#a9713c" stroke-width="6"/><path d="${rails}" stroke="#e8c08a" stroke-width="1.5"/>
      </g>
      ${badge(a.x - ux * 24, a.y - uy * 24, n)}${badge(b.x + ux * 24, b.y + uy * 24, t.to)}`;
  }).join('');
}

function boardSvg(mode, layout) {
  const k = Math.min(1, Math.max(0.6, layout.tiles[1].w / 128));
  const clips = [];
  const draw = (t) => {
    const special = mode.tiles[t.n];
    const last = t.n === mode.lastTile;
    const fill = last ? '#f6d99b' : special?.type === 'ladder' ? TILE_STYLE.ladder : t.n % 2 ? '#fff6dc' : '#ffe8b8';
    let art = '';
    if (t.n === 0) {
      clips.push(`<clipPath id="gbclip0"><polygon points="${t.outline}"/></clipPath>`);
      art = `<g clip-path="url(#gbclip0)"><g transform="translate(${t.x} ${t.y}) scale(${k * 1.05})">${tileScene({ type: 'start', art: 'start' })}</g></g>
        <polygon class="gb-edge" points="${t.outline}"/><rect x="${t.x - 38 * k}" y="${t.y + 30 * k}" width="${76 * k}" height="${28 * k}" rx="${9 * k}" class="gb-badge" style="stroke:#ffd23f"/>
        <text x="${t.x}" y="${t.y + 51 * k}" class="gb-num">Start</text>`;
    }
    else if (special?.type === 'ladder') art = ''; // alleen de ladder zelf, met nummers
    else if (special) {
      // tafereel, geknipt op de vorm van het vak, met het nummer op een wit schildje
      clips.push(`<clipPath id="gbclip${t.n}"><polygon points="${t.outline}"/></clipPath>`);
      const y = t.y + 30 * k;
      art = `<g clip-path="url(#gbclip${t.n})"><g transform="translate(${t.x} ${t.y}) scale(${k * 1.05})">${tileScene(special, undefined, undefined, sceneOptions(mode, t.n))}</g></g>
        <polygon class="gb-edge" points="${t.outline}"/>
        <rect x="${t.x - 22 * k - 2}" y="${y - 13 * k - 2}" width="${44 * k + 4}" height="${25 * k + 4}" rx="${9 * k}" class="gb-badge" style="stroke:${TILE_STYLE[special.type]}"/>
        <text x="${t.x}" y="${y + 8 * k}" class="gb-num">${t.n}</text>`;
    } else if (!last) art = `<text x="${t.x}" y="${t.y + 10}" class="gb-num gb-num-lg">${t.n}</text>`;
    return `<polygon points="${t.outline}" fill="${fill}"/>${art}`;
  };
  const tiles = layout.tiles.map((t) => `<g class="gb-tile" data-n="${t.n}">${draw(t)}</g>`).join('');
  const land = scenery(layout, mode);
  // De tekening is begrensd (400 px rondom): een onbegrensde laag maakt het schuiven traag.
  return { draw, mills: land.mills, svg: `<svg class="gb-art" width="${VIEW.w + 800}" height="${VIEW.h + 600}" viewBox="-400 -300 ${VIEW.w + 800} ${VIEW.h + 600}">
    <rect x="-400" y="-300" width="${VIEW.w + 800}" height="${VIEW.h + 600}" fill="#86cc6a"/>
    ${land.svg}
    ${border()}
    <defs>${clips.join('')}<linearGradient id="gbstart" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc04d"/><stop offset="1" stop-color="#f07a1a"/></linearGradient></defs>
    ${tiles}
    ${ladders(mode, layout)}
    ${resort(layout, mode.lastTile)}
  </svg>` };
}

// ---- lettertype voor de tegels ----
// Een SVG die als plaatje wordt getekend kent de lettertypes van de pagina niet; daarom gaat het mee.
let fontFace = null;
function boardFont() {
  fontFace ||= (async () => {
    const href = document.querySelector('link[href*="fonts.googleapis.com/css"]')?.href;
    const css = await (await fetch(href)).text();
    const blocks = css.match(/@font-face\s*{[^}]*}/g).filter((b) => b.includes("'Inter'"));
    const block = blocks.find((b) => b.includes('U+0000-00FF') && /font-weight:\s*800/.test(b)) || blocks.find((b) => b.includes('U+0000-00FF')) || blocks[0];
    const url = block.match(/url\(([^)]+)\)/)[1].replace(/['"]/g, '');
    const blob = await (await fetch(url)).blob();
    const data = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
    return block.replace(/url\([^)]+\)/, `url(${data})`).replace(/unicode-range:[^;}]+;?/, '');
  })().catch(() => { fontFace = null; return ''; });
  return fontFace;
}

// ---- vlinders: fladderen willekeurig rond, vliegen weg en komen terug ----
function butterflies(layer) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const spawn = (inside) => {
    const edge = Math.random() < 0.5;
    return inside ? { x: rnd(100, VIEW.w - 100), y: rnd(100, VIEW.h - 100) }
      : { x: edge ? -450 : VIEW.w + 450, y: rnd(0, VIEW.h) };
  };
  const list = Array.from({ length: 6 }, (_, i) => {
    const el = document.createElement('div');
    el.className = 'gb-fly';
    el.style.setProperty('--c', ['#ff8fd0', '#ffd23f', '#8fd8ff', '#c3b1ff', '#ff9f1c', '#fff'][i % 6]);
    el.style.setProperty('--flap', `${rnd(0.14, 0.26)}s`);
    el.innerHTML = '<i></i><i></i><b></b>';
    layer.append(el);
    return { el, ...spawn(false), vx: 0, vy: 0, wait: i * 1.5, goal: null, t: 0, scale: rnd(0.7, 1.15) };
  });
  return (dt) => list.forEach((b) => {
    if (b.wait > 0) { b.wait -= dt; b.el.style.opacity = 0; return; }
    b.el.style.opacity = 1;
    b.t -= dt;
    if (!b.goal || b.t <= 0 || Math.hypot(b.goal.x - b.x, b.goal.y - b.y) < 30) {
      // meestal een nieuw plekje op het bord, soms helemaal weg
      b.goal = Math.random() < 0.14 ? spawn(false) : { x: b.x + rnd(-320, 320), y: b.y + rnd(-240, 240) };
      if (b.x < 0 || b.x > VIEW.w) b.goal = spawn(true);
      b.t = rnd(1.2, 4);
    }
    const d = Math.hypot(b.goal.x - b.x, b.goal.y - b.y) || 1;
    b.vx += (((b.goal.x - b.x) / d) * 130 - b.vx) * dt * 1.6 + rnd(-420, 420) * dt;
    b.vy += (((b.goal.y - b.y) / d) * 130 - b.vy) * dt * 1.6 + rnd(-420, 420) * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if ((b.x < -400 && b.vx < 0) || (b.x > VIEW.w + 400 && b.vx > 0)) { b.wait = rnd(2, 12); b.goal = null; }
    b.el.style.transform = `translate(${b.x}px, ${b.y}px) rotate(${b.vx * 0.12}deg) scale(${b.scale})`;
  });
}

export function createBoardView(el, mode, layout) {
  el.classList.toggle('gb-dense', mode.laps > 2);
  const art = boardSvg(mode, layout);
  const mills = art.mills.map((m) => `<svg class="gb-mill" style="left:${m.x}px;top:${m.y}px;scale:${m.k}" width="130" height="130" viewBox="-65 -65 130 130"><path d="M0-6l8-52h18L4-4zM6 0l52 8v18L4 4zM0 6l-8 52h-18L-4 4zM-6 0l-52-8v-18L-4-4z" fill="#fff6dc" stroke="#2b2140" stroke-width="3" stroke-linejoin="round"/></svg>`).join('');
  el.innerHTML = `<div class="gb-world" style="width:${VIEW.w}px;height:${VIEW.h}px">${art.svg}${mills}
    <div class="gb-layer gb-marks"></div><div class="gb-layer gb-tokens"></div><div class="gb-layer gb-fx"></div><div class="gb-layer gb-air"></div></div>`;
  const world = el.querySelector('.gb-world');
  const layers = { marks: el.querySelector('.gb-marks'), tokens: el.querySelector('.gb-tokens'), fx: el.querySelector('.gb-fx') };
  const fly = butterflies(el.querySelector('.gb-air'));
  const tileAt = (n) => layout.tiles[n];
  let zoomName = 'big';
  let followOn = true;
  let target = () => ({ x: VIEW.w / 2, y: VIEW.h / 2 });
  let zoomBoost = 1;
  const cam = { x: VIEW.w / 2, y: VIEW.h / 2, z: 0.4, vx: 0, vy: 0, vz: 0 };
  let manual = null;
  let drawn = '';
  let lastZ = 0;
  let prev = { x: VIEW.w / 2, y: VIEW.h / 2 };
  const lead = { x: 0, y: 0 };
  let last = performance.now();
  let raf = 0;
  // ---- altijd scherp ----------------------------------------------------
  // De bordtekening wordt vooraf op precies de schermresolutie in tegels getekend. Die tegels
  // blijven altijd staan (bewegen kost dan niets en er wordt nooit een kleiner plaatje opgerekt).
  //   ver   = het hele landschap, op de resolutie van "Hele bord"
  //   dichtbij = het speelveld binnen het hek, op de resolutie van "Focus"
  // Is er nog niets (of te klein) getekend, dan is de echte SVG zichtbaar, die is ook scherp.
  let shots = null;    // { far, near, farScale, nearScale }
  let version = 0;
  let live = false;    // true: altijd de echte tekening (vakken wisselen)
  const dense = mode.laps <= 2 ? 1 : 1.35;
  const fit = () => Math.min(el.clientWidth / VIEW.w, el.clientHeight / VIEW.h) || 0.3;
  const MAX_PIXELS = 64e6;
  const needed = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const near = fit() * ZOOMS.big * dense * dpr;
    return { near: Math.min(near, Math.sqrt(MAX_PIXELS / (VIEW.w * VIEW.h))), far: fit() * dpr };
  };
  const sharpEnough = () => {
    if (!shots) return false;
    const n = needed();
    return shots.nearScale >= n.near * 0.98 && shots.farScale >= n.far * 0.98;
  };
  function show(near) {
    const svg = el.querySelector('.gb-art');
    if (!svg) return;
    const use = !live && sharpEnough();
    svg.style.visibility = use ? 'hidden' : '';
    if (!shots) return;
    // vult het speelveld het hele beeld, dan hoeft de laag eronder niet mee te bewegen
    const w = el.clientWidth / cam.z / 2; const h = el.clientHeight / cam.z / 2;
    const covered = near && cam.x - w >= -1 && cam.x + w <= VIEW.w + 1 && cam.y - h >= -1 && cam.y + h <= VIEW.h + 1;
    shots.far.style.visibility = use && !(covered && performance.now() >= gliding) ? '' : 'hidden';
    shots.near.style.visibility = use && near ? '' : 'hidden';
  }

  const PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-linejoin', 'stroke-linecap', 'stroke-dasharray', 'stroke-opacity', 'fill-opacity', 'opacity', 'font-family', 'font-size', 'font-weight', 'text-anchor', 'dominant-baseline', 'paint-order', 'display'];
  /** De tekening als losse SVG-tekst, met alle opmaak en het lettertype erin. */
  async function serialize(svg) {
    const copy = svg.cloneNode(true);
    const from = svg.querySelectorAll('*'); const to = copy.querySelectorAll('*');
    from.forEach((node, i) => {
      const css = getComputedStyle(node);
      to[i].setAttribute('style', PROPS.map((n) => `${n}:${css.getPropertyValue(n)}`).join(';'));
    });
    copy.removeAttribute('style'); copy.removeAttribute('class');
    const face = await boardFont();
    if (face) {
      const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      style.textContent = face;
      copy.prepend(style);
    }
    return new XMLSerializer().serializeToString(copy);
  }

  /** Teken een rechthoek van het bord (in bordcoördinaten) als raster van canvassen. */
  async function raster(text, area, scale, id) {
    const TILE = 2048;
    const box = document.createElement('div');
    box.className = 'gb-shot';
    Object.assign(box.style, { left: `${area.x}px`, top: `${area.y}px`, visibility: 'hidden' });
    const W = Math.ceil(area.w * scale); const H = Math.ceil(area.h * scale);
    const end = text.indexOf('>');
    const head = text.slice(0, end).replace(/ (width|height|viewBox)="[^"]*"/g, '');
    const body = text.slice(end);
    for (let py = 0; py < H; py += TILE) {
      for (let px = 0; px < W; px += TILE) {
        // 1 pixel overlap, zodat er nooit een naadje tussen de tegels zit
        const w = Math.min(TILE + 1, W - px); const h = Math.min(TILE + 1, H - py);
        const view = `${area.x + px / scale} ${area.y + py / scale} ${w / scale} ${h / scale}`;
        const url = URL.createObjectURL(new Blob([`${head} width="${w}" height="${h}" viewBox="${view}"${body}`], { type: 'image/svg+xml' }));
        const img = new Image();
        img.src = url;
        try { await img.decode(); } finally { URL.revokeObjectURL(url); }
        if (id !== version) return null;
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        Object.assign(canvas.style, { left: `${px / scale}px`, top: `${py / scale}px`, width: `${w / scale}px`, height: `${h / scale}px` });
        box.append(canvas);
      }
    }
    return box;
  }

  const drop = (set) => set && [set.far, set.near].forEach((box) => {
    box.querySelectorAll('canvas').forEach((c) => { c.width = 0; }); // geheugen direct vrijgeven
    box.remove();
  });
  async function bake() {
    const id = ++version;
    await document.fonts.ready;
    const svg = el.querySelector('.gb-art');
    if (!svg || id !== version || !el.clientWidth) return;
    const { near: nearScale, far: farScale } = needed();
    try {
      const text = await serialize(svg);
      const far = await raster(text, { x: -400, y: -300, w: VIEW.w + 800, h: VIEW.h + 600 }, farScale, id);
      const near = far && await raster(text, { x: 0, y: 0, w: VIEW.w, h: VIEW.h }, nearScale, id);
      if (!near || id !== version || !svg.isConnected) return;
      const old = shots;
      shots = { far, near, farScale, nearScale };
      svg.after(far, near);
      show(zoomName !== 'all');
      drop(old);
    } catch { /* dan blijft de gewone tekening staan */ }
  }
  let rebake = 0;
  const resized = new ResizeObserver(() => {
    show(zoomName !== 'all');
    clearTimeout(rebake);
    rebake = setTimeout(() => {
      const n = needed();
      if (!shots || !sharpEnough() || shots.nearScale > n.near * 1.8) bake();
    }, 150);
  });
  resized.observe(el);
  let first = true;
  let jump = false;
  let gliding = 0;

  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    const z = fit() * Math.max(1, ZOOMS[zoomName] * (zoomName === 'all' ? 1 : dense) * zoomBoost);
    let want = manual || (zoomName === 'all' ? { x: VIEW.w / 2, y: VIEW.h / 2 } : target());
    // nooit voorbij het hek kijken (tenzij het hele bord kleiner is dan het scherm)
    const clamp = (v, size, window) => (window >= size ? size / 2 : Math.min(size - window / 2, Math.max(window / 2, v)));
    want = { x: clamp(want.x, VIEW.w, el.clientWidth / cam.z), y: clamp(want.y, VIEW.h, el.clientHeight / cam.z) };
    fly(dt);
    const K = 3.6;
    // vooruitkijken: zonder dit loopt de camera achter op iets dat snel beweegt
    const stepX = want.x - prev.x; const stepY = want.y - prev.y;
    const same = Math.hypot(stepX, stepY) < 90 && dt > 0; // een grote sprong = ander doel
    lead.x += ((same ? stepX / dt : 0) - lead.x) * Math.min(1, dt * 8);
    lead.y += ((same ? stepY / dt : 0) - lead.y) * Math.min(1, dt * 8);
    prev = { ...want };
    const ahead = (v) => Math.max(-380, Math.min(380, (v * 2) / K));
    want = { x: clamp(want.x + ahead(lead.x), VIEW.w, el.clientWidth / cam.z), y: clamp(want.y + ahead(lead.y), VIEW.h, el.clientHeight / cam.z) };
    if (first && el.clientWidth) { first = false; Object.assign(cam, { x: want.x, y: want.y, z }); }
    if (now < gliding) { raf = requestAnimationFrame(frame); return; }
    world.style.transition = '';
    if (jump) {
      jump = false; gliding = now + 380; drawn = ''; lastZ = 0;
      Object.assign(cam, { x: clamp(want.x, VIEW.w, el.clientWidth / z), y: clamp(want.y, VIEW.h, el.clientHeight / z), z, vx: 0, vy: 0, vz: 0 });
      world.style.willChange = 'auto';
      if (zoomName !== 'all') show(true);
      world.style.transition = 'transform .36s cubic-bezier(.25,.7,.25,1)';
      world.style.transform = `translate(${el.clientWidth / 2 - cam.x * z}px, ${el.clientHeight / 2 - cam.y * z}px) scale(${z})`;
      raf = requestAnimationFrame(frame); return;
    }
    [['x', 'vx', want.x], ['y', 'vy', want.y], ['z', 'vz', z]].forEach(([p, v, goal]) => {
      cam[v] += (K * K * (goal - cam[p]) - 2 * K * cam[v]) * dt;
      cam[p] += cam[v] * dt;
      if (Math.abs(goal - cam[p]) < (p === 'z' ? 0.001 : 0.3) && Math.abs(cam[v]) < (p === 'z' ? 0.005 : 2)) { cam[p] = goal; cam[v] = 0; }
    });
    const transform = `translate(${(el.clientWidth / 2 - cam.x * cam.z).toFixed(1)}px, ${(el.clientHeight / 2 - cam.y * cam.z).toFixed(1)}px) scale(${cam.z.toFixed(4)})`;
    if (transform !== drawn) {
      drawn = transform;
      world.style.transform = transform;
    }
    // Alleen bij gelijke zoom als vaste laag verschuiven. Verandert de zoom, dan tekent de browser
    // ganzen en decor opnieuw op de juiste grootte in plaats van een oud plaatje op te rekken.
    const layer = Math.abs(cam.z - lastZ) < 0.00005 ? 'transform' : 'auto';
    if (world.style.willChange !== layer) world.style.willChange = layer;
    lastZ = cam.z;
    show(zoomName !== 'all');
    keepInside();
    raf = requestAnimationFrame(frame);
  }
  /** Ballonnetjes blijven bij hun gans; alleen als die in beeld is schuiven ze een klein stukje. */
  function keepInside() {
    const box = el.getBoundingClientRect();
    world.querySelectorAll('.gb-say.is-on').forEach((b) => {
      const anchor = b.parentElement.getBoundingClientRect();
      const seen = anchor.left > box.left && anchor.left < box.right && anchor.top > box.top && anchor.top < box.bottom;
      const half = (b.offsetWidth * cam.z) / 2;
      const dx = seen ? Math.max(box.left + 6 + half - anchor.left, Math.min(0, box.right - 6 - half - anchor.left)) : 0;
      b.style.setProperty('--dx', `${Math.max(-half, Math.min(half, dx)) / cam.z}px`);
    });
  }
  raf = requestAnimationFrame(frame);

  let drag = null;
  el.onpointerdown = (e) => {
    if (e.target.closest('button')) return;
    drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (!drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    manual = { x: drag.cx - (e.clientX - drag.x) / cam.z, y: drag.cy - (e.clientY - drag.y) / cam.z };
  };
  el.onpointerup = () => { drag = null; };
  el.onpointercancel = el.onpointerup;
  el.onwheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const names = Object.keys(ZOOMS);
    zoomName = names[Math.max(0, Math.min(names.length - 1, names.indexOf(zoomName) + (e.deltaY < 0 ? 1 : -1)))];
    el.dispatchEvent(new CustomEvent('gb-zoom', { detail: zoomName }));
  };

  return {
    layers, tileAt, el,
    async reshuffle(list) {
      live = true; show(false);
      const nodes = list.map((n) => [n, el.querySelector(`.gb-tile[data-n="${n}"]`)]);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      // een witte gloed precies in het vak; onder de gloed wisselt de tekening
      const glows = nodes.map(([n, g]) => {
        const glow = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        glow.setAttribute('points', layout.tiles[n].outline);
        glow.setAttribute('class', 'gb-glow');
        g.parentNode.append(glow);
        return glow;
      });
      await wait(900);
      nodes.forEach(([n, g]) => { g.innerHTML = art.draw(layout.tiles[n]); });
      await wait(1100);
      glows.forEach((g) => g.remove());
      version += 1;
      await bake();
      live = false;
      show(zoomName !== 'all');
    },
    /** Zichtbaar stuk van het bord, in bordcoördinaten. */
    visible() {
      const w = el.clientWidth / cam.z / 2; const h = el.clientHeight / cam.z / 2;
      return { left: cam.x - w, right: cam.x + w, top: cam.y - h, bottom: cam.y + h };
    },
    /** Wacht tot de camera stilstaat (zodat "buiten beeld" echt buiten beeld is). */
    async settled() {
      for (let i = 0; i < 40 && (i < 3 || Math.hypot(cam.vx, cam.vy) > 60); i += 1) await new Promise((r) => setTimeout(r, 50));
    },
    /** Richt de camera op een punt of op een functie die een punt geeft. */
    follow(t) {
      if (!followOn) return;
      manual = null;
      target = typeof t === 'function' ? t : () => t;
    },
    set following(v) { followOn = v; if (v) manual = null; else manual = { x: cam.x, y: cam.y }; },
    get following() { return followOn; },
    setZoom(name) { jump = jump || name !== zoomName; zoomName = name; if (followOn) manual = null; },
    get zoomName() { return zoomName; },
    boost(k) { zoomBoost = k; },
    destroy() { cancelAnimationFrame(raf); clearTimeout(rebake); resized.disconnect(); version += 1; drop(shots); el.innerHTML = ''; },
  };
}
