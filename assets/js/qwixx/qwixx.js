// =================================================================
// QWIXX
// -----------------------------------------------------------------
// Pass-and-play voor 2 tot 4 spelers op één apparaat. Alle regels
// (richting, overslaan, 5-kruisjes-regel, slotjes, mislukte worpen,
// eindvoorwaarden, puntentelling) staan in dit bestand. De scorekaart
// is volledig in HTML/CSS nagebouwd naar de officiële kaart (zie
// assets/css/qwixx/qwixx.css). Elke speler heeft dezelfde kaart; de
// spelerskleur zit alleen in de omlijsting.
//
// SPELVERLOOP (game.phase)
//   'start' -> startworp: iedereen gooit één dobbelsteen (één voor één,
//              van links naar rechts), hoogste begint. Bij gelijkspel
//              gooien alleen de gelijken opnieuw.
//   'roll'  -> de actieve speler moet nog gooien
//   'play'  -> er is gegooid. Iedereen mag de som van de 2 witte
//              dobbelstenen in elke kleur aankruisen waar dat past; de
//              actieve speler mag daarnaast ook wit + gekleurd optellen.
//              Je mag zoveel kruisjes zetten als je kunt/wilt. Kruis je een
//              getal aan, dan worden alle lagere getallen in die rij die
//              ook mogelijk waren automatisch meegenomen (die zouden
//              anders geblokkeerd raken). De actieve speler kiest ofwel
//              minstens één getal, ofwel het volgende −5-vakje (niets
//              aankruisen). De ronde eindigt met "Volgende ronde".
//   'over'  -> spel afgelopen, kaarten alleen nog te bekijken
//
// Alleen vakjes die op dit moment echt aangekruist (of weer weggehaald)
// mogen worden zijn klikbaar; alle andere vakjes zijn disabled.
//
// SLOTJES: het slotje is een bonuskruisje voor wie een rij sluit. Sluiten
// meerdere spelers dezelfde kleur in dezelfde ronde, dan beslist een duel
// (hoogste worp, bij gelijkspel opnieuw) wie het slotje krijgt. Per speler
// houdt player.lock[rij] bij of hij het slotje heeft.
//
// KRUISJES VAN DE LOPENDE RONDE (game.marks) zijn nog niet definitief:
// ze staan los van player.crossed (de vergrendelde kruisjes), zodat ze
// vrij weggehaald kunnen worden. Pas bij "Volgende ronde" worden ze
// samengevoegd (rode kruisjes worden dan zwart). Een stand is geldig als
// alle kruisjes rechts van het meest rechtse vergrendelde kruisje staan en
// het laatste getal pas met minstens 5 kruisjes in die rij wordt gezet
// (kruisjes van dezelfde ronde tellen mee). Alleen vakjes die op dit
// moment echt aangekruist (of weer weggehaald) mogen worden zijn klikbaar.

import { escapeHtml, prefersReducedMotion } from '../modules/utils.js';
import { sfx, setSound } from '../ganzenbord/sound.js';

const PREFS_KEY = 'qwixx-prefs';
const DIGIT_WAIT = 700;   // zo snel moet het tweede cijfer van 10, 11 of 12 komen (ms)

// ---------- Constanten ----------

const ROW_KEYS = ['red', 'yellow', 'green', 'blue'];

// Kleuren komen uit de officiële kaart:
//   main  = kleur van de rij en van de dobbelsteen
//   track = donkere rand om de vakjes en kleur van het slotje
//   light = vakje, dark = cijfer, ink = tekst op main, pip = stippen op de dobbelsteen
const ROW_INFO = {
  red:    { label: 'Rood',  adj: 'rode',   asc: true,  main: '#DD0203', track: '#8E0201', light: '#FCCDCC', dark: '#DB0501', ink: '#FFFFFF' },
  yellow: { label: 'Geel',  adj: 'gele',   asc: true,  main: '#FBCA05', track: '#976702', light: '#FEFCC9', dark: '#E5A800', ink: '#3A2F00' },
  green:  { label: 'Groen', adj: 'groene', asc: false, main: '#349A03', track: '#005504', light: '#EDFBEB', dark: '#2E8A05', ink: '#FFFFFF' },
  blue:   { label: 'Blauw', adj: 'blauwe', asc: false, main: '#346898', track: '#02316F', light: '#DCDFF9', dark: '#37689B', ink: '#FFFFFF' },
};

const CELLS = 11;            // getallen 2 t/m 12
const LAST = CELLS - 1;      // index van het uiterst rechtse getal (naast het slotje)
const MIN_TO_LOCK = 5;       // het laatste getal (12 / 2) mag als 5e kruisje of later; het telt zelf mee
const MIN_BEFORE_LOCK = MIN_TO_LOCK - 1;   // dus er moeten al 4 andere kruisjes in de rij staan
const MAX_FAILS = 4;
const FAIL_PENALTY = 5;
const CLOSE_AFTER = ROW_KEYS.length;   // het spel eindigt pas als alle kleuren gesloten zijn (of iemand 4 mislukte worpen heeft)

const DICE_IDS = ['w1', 'w2', 'red', 'yellow', 'green', 'blue'];

const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

// ---------- Kleine helpers ----------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Bij "minder beweging" wachten we niet op animaties.
const wait = (ms) => sleep(prefersReducedMotion() ? 0 : ms);

const rollDie = () => 1 + Math.floor(Math.random() * 6);
const numberAt = (row, idx) => (ROW_INFO[row].asc ? 2 + idx : 12 - idx);
const points = (n) => (n * (n + 1)) / 2;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const CROSS_SVG = '<svg class="qx-x" viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M4.5 4.5 L19.5 19.5"/><path pathLength="1" d="M19.5 4.5 L4.5 19.5"/></svg>';
const LOCK_SVG = '<svg class="qx-lock-svg" viewBox="0 0 24 24" aria-hidden="true">'
  + '<path class="qx-shackle" d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3"/>'
  + '<rect class="qx-lock-body" x="4.5" y="11" width="15" height="10.5" rx="2.6"/>'
  + '<circle class="qx-keyhole" cx="12" cy="16" r="1.5"/></svg>';


// ---------- Dobbelsteen (WebGL) ----------
// Elke dobbelsteen is een echte AFGERONDE kubus (vlakken + afgeronde randen + bolle hoeken) met
// gladde normalen en belichting, getekend door één gedeelde WebGL-renderer. Het resultaat wordt
// per steen naar een gewone <canvas> gekopieerd. Dat is veel lichter dan de oude opzet met tientallen
// CSS-3D-elementen per steen (die haperde), en de randen krijgen echte, vloeiende schaduw.
// Alleen de worp door de lucht (stuiteren + schaduw op de grond) blijft een goedkope CSS-animatie.
// Zonder WebGL tekent drawFlat() een gewone vlakke steen (zonder tuimelen).

// Draaiing (graden om X en Y) waarmee een waarde naar voren komt. Vlak 1 = voor (+z), 2 = rechts (+x),
// 3 = boven (-y), 4 = onder (+y), 5 = links (-x), 6 = achter (-z): tegenoverliggende vlakken zijn samen 7.
const ORIENT = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };

const GL_SIZE = 512;     // vaste maat (px) van de gedeelde renderer-canvas
const DIE_PAD = 1.8;     // de canvas van een steen is 180% van de steen, zodat een draaiende hoek nooit wordt afgekapt
const DIE_CORNER = 0.2;  // afronding van de randen (t.o.v. de halve zijde)

// 3x3-matrices (rij na rij), zelfde assen als CSS: x naar rechts, y naar beneden, z naar de kijker.
const rad = (d) => (d * Math.PI) / 180;
const mat = {
  rotX: (a) => { const c = Math.cos(a); const s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; },
  rotY: (a) => { const c = Math.cos(a); const s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; },
  rotZ: (a) => { const c = Math.cos(a); const s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; },
  mul: (A, B) => {
    const out = new Array(9);
    for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) out[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
    return out;
  },
  T: (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]],
  vec: (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]],
};
/** Zelfde volgorde als CSS `rotateX() rotateY() rotateZ()`. */
const eulerMatrix = (x, y, z) => mat.mul(mat.mul(mat.rotX(rad(x)), mat.rotY(rad(y))), mat.rotZ(rad(z)));

/** Het net van de afgeronde kubus: per zijde een raster dat in de rand fijn is en in het platte midden grof. */
function buildDieMesh() {
  const R = DIE_CORNER;
  const A = 1 - R;
  const N = 7;                                   // stukjes per afgeronde rand
  const ts = [];
  for (let k = 0; k <= N; k += 1) ts.push(-1 + (R * k) / N);
  for (let k = 0; k <= N; k += 1) ts.push(A + (R * k) / N);
  const M = ts.length;
  const verts = [];
  const idx = [];
  for (let f = 0; f < 6; f += 1) {
    const [ax, ay] = ORIENT[f + 1];
    const inv = mat.T(eulerMatrix(ax, ay, 0));   // van "naar voren gedraaid" terug naar het vlak zelf
    const n = mat.vec(inv, [0, 0, 1]);
    const U = mat.vec(inv, [1, 0, 0]);           // rechts / omlaag op het vlak zoals je het van voren ziet,
    const V = mat.vec(inv, [0, 1, 0]);           // zodat de stippen altijd rechtop staan
    const base = verts.length / 9;
    for (let i = 0; i < M; i += 1) {
      for (let j = 0; j < M; j += 1) {
        const u = ts[i];
        const v = ts[j];
        const q = [n[0] + u * U[0] + v * V[0], n[1] + u * U[1] + v * V[1], n[2] + u * U[2] + v * V[2]];
        const c = q.map((x) => Math.max(-A, Math.min(A, x)));
        const d = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
        const len = Math.hypot(d[0], d[1], d[2]);
        const nn = [d[0] / len, d[1] / len, d[2] / len];
        verts.push(c[0] + nn[0] * R, c[1] + nn[1] * R, c[2] + nn[2] * R, nn[0], nn[1], nn[2], u, v, f);
      }
    }
    for (let i = 0; i < M - 1; i += 1) {
      for (let j = 0; j < M - 1; j += 1) {
        const a = base + i * M + j;
        idx.push(a, a + 1, a + M, a + 1, a + M + 1, a + M);
      }
    }
  }
  return { verts: new Float32Array(verts), idx: new Uint16Array(idx) };
}

/** Atlas met de stippen (één cel per zijde, cel 6 = vraagteken), als alfa-masker. */
function buildPipAtlas() {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext('2d');
  const cell = 128;
  g.fillStyle = '#fff';
  for (let f = 0; f < 6; f += 1) {
    const ox = (f % 4) * cell;
    const oy = Math.floor(f / 4) * cell;
    PIPS[f + 1].forEach((i) => {
      const cx = ox + cell * (0.5 + ((i % 3) - 1) * 0.25);
      const cy = oy + cell * (0.5 + (Math.floor(i / 3) - 1) * 0.25);
      g.beginPath();
      g.arc(cx, cy, cell * 0.085, 0, Math.PI * 2);
      g.fill();
    });
  }
  g.font = '800 92px Arial, Helvetica, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', 2 * cell + cell / 2, cell + cell / 2 + 4);   // cel 6: kolom 2, rij 1
  return cv;
}

const DIE_VERT = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec3 aUV;
uniform mat3 uRot; uniform float uS;
varying vec3 vN; varying vec2 vUV; varying float vF;
void main() {
  vec3 p = uRot * aPos;
  vN = uRot * aNrm; vUV = aUV.xy; vF = aUV.z;
  float w = 1.0 - p.z / 8.0;                       // lichte perspectief
  gl_Position = vec4(p.x * uS, -p.y * uS, -p.z * 0.3, w);
}`;
const DIE_FRAG = `
precision mediump float;
varying vec3 vN; varying vec2 vUV; varying float vF;
uniform sampler2D uAtlas; uniform vec3 uBase; uniform vec3 uPip; uniform float uQ; uniform float uShadow;
void main() {
  vec3 n = normalize(vN);
  vec3 L = normalize(vec3(-0.25, -0.35, 1.0));     // licht schuin van linksboven, vast t.o.v. de kijker
  float ndl = clamp(dot(n, L) / L.z, 0.0, 1.15);
  float f = 0.6 + 0.4 * ndl;                       // vlak recht van voren = 1.0, de afgeronde randen worden vloeiend donkerder
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, H), 0.0), 60.0) * 0.16;
  float fi = floor(vF + 0.5);
  if (uQ > 0.5 && fi < 0.5) fi = 6.0;
  vec2 t = clamp(vUV * 0.5 + 0.5, 0.01, 0.99);
  vec2 auv = vec2((mod(fi, 4.0) + t.x) / 4.0, (floor(fi / 4.0) + t.y) / 2.0);
  float m = texture2D(uAtlas, auv).a;
  if (fi > 5.5) m *= 0.6;
  vec3 body = uBase * f;
  if (uShadow > 0.0) {
    // zachte donkere rand onder/rechts van de stip, zodat lichte stippen op een lichte steen leesbaar blijven
    vec2 o = vec2(0.007, 0.007);
    float sh = 0.5 * (texture2D(uAtlas, auv - o).a + texture2D(uAtlas, auv - o * 2.0).a);
    body *= 1.0 - uShadow * 0.6 * sh;
  }
  vec3 pip = uPip * (0.8 + 0.2 * f);
  vec3 col = mix(body, pip, m) + spec * (1.0 - m);
  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0);
}`;

let glState = null;
let glFailed = false;

function ensureGL() {
  if (glState) return glState;
  if (glFailed) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = GL_SIZE;
    canvas.height = GL_SIZE;
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true });
    if (!gl) throw new Error('geen WebGL');
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, DIE_VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, DIE_FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);

    const mesh = buildDieMesh();
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.verts, gl.STATIC_DRAW);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    [['aPos', 0], ['aNrm', 12], ['aUV', 24]].forEach(([name, off]) => {
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 36, off);
    });

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildPipAtlas());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.enable(gl.SCISSOR_TEST);
    const u = (n) => gl.getUniformLocation(prog, n);
    const loc = { rot: u('uRot'), s: u('uS'), base: u('uBase'), pip: u('uPip'), q: u('uQ'), shadow: u('uShadow'), atlas: u('uAtlas') };
    gl.uniform1i(loc.atlas, 0);
    gl.uniform1f(loc.s, (1 - 1 / 8) / DIE_PAD);   // de voorkant van de steen vult precies 1/1.8 van de canvas

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); glState = null; glFailed = true; });
    glState = { gl, canvas, loc, count: mesh.idx.length };
    return glState;
  } catch (err) {
    glFailed = true;
    return null;
  }
}

let colorCtx = null;
/** Leest #rgb, #rrggbb, rgb()/rgba() en kleurnamen (bv. "white") -> [r, g, b] in 0..1. Onleesbaar = wit. */
function parseColor(str) {
  const raw = String(str).trim();
  let m = /^#?([0-9a-f]{6})$/i.exec(raw);
  if (!m) {
    const short = /^#([0-9a-f]{3})$/i.exec(raw);
    if (short) m = [null, short[1].split('').map((c) => c + c).join('')];
  }
  if (!m && raw) {
    // Laat de browser zelf de kleur omrekenen (rgb(), hsl(), kleurnamen, ...). fillStyle geeft dan #rrggbb terug.
    try {
      colorCtx = colorCtx || document.createElement('canvas').getContext('2d');
      colorCtx.fillStyle = '#000000';
      colorCtx.fillStyle = raw;
      const norm = colorCtx.fillStyle;
      m = /^#([0-9a-f]{6})$/i.exec(norm);
      if (!m) {
        const rgb = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(norm);
        if (rgb) return [rgb[1] / 255, rgb[2] / 255, rgb[3] / 255];
      }
    } catch { /* val terug op wit */ }
  }
  if (!m) return [1, 1, 1];
  const n = parseInt(m[1], 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function dieColors(el) {
  if (!el._cols) {
    const cs = getComputedStyle(el);
    const shadow = parseFloat(cs.getPropertyValue('--pip-shadow'));
    el._cols = {
      base: parseColor(cs.getPropertyValue('--die-bg')),
      pip: parseColor(cs.getPropertyValue('--pip')),
      // 0 = geen schaduw onder de stippen (standaard), alleen de gele dobbelsteen zet dit via qwixx.css aan
      shadow: Number.isFinite(shadow) ? Math.max(0, Math.min(1, shadow)) : 0,
    };
  }
  return el._cols;
}

const dieCanvasPx = (el) => {
  const w = el.offsetWidth;
  if (!w) return 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  return Math.max(24, Math.min(GL_SIZE, Math.round(w * DIE_PAD * dpr)));
};

/** Vlakke noodversie zonder WebGL: een afgeronde vierkante steen met stippen (of een vraagteken). */
function drawFlat(ctx, px, el) {
  const { base, pip, shadow } = dieColors(el);
  const css = (c) => `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;
  const side = px / DIE_PAD;
  const x0 = (px - side) / 2;
  ctx.fillStyle = css(base);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x0, x0, side, side, side * 0.2); else ctx.rect(x0, x0, side, side);
  ctx.fill();
  ctx.fillStyle = css(pip);
  if (el._value == null) {
    ctx.font = `800 ${side * 0.55}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', px / 2, px / 2 + side * 0.03);
    return;
  }
  const spots = PIPS[el._value].map((i) => [x0 + side * (0.5 + ((i % 3) - 1) * 0.25), x0 + side * (0.5 + (Math.floor(i / 3) - 1) * 0.25)]);
  if (shadow > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.35 * shadow).toFixed(3)})`;
    spots.forEach(([cx, cy]) => { ctx.beginPath(); ctx.arc(cx + side * 0.015, cy + side * 0.02, side * 0.095, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = css(pip);
  }
  spots.forEach(([cx, cy]) => { ctx.beginPath(); ctx.arc(cx, cy, side * 0.085, 0, Math.PI * 2); ctx.fill(); });
}

/** Tekent één dobbelsteen (in rust, of in de stand `rot` tijdens het rollen). */
function drawDie(el, rot) {
  const cv = el.querySelector('.qx-dcv');
  const px = dieCanvasPx(el);
  if (!cv || !px) return;            // verborgen: wordt opnieuw getekend zodra hij zichtbaar is (ensureDrawn)
  if (cv.width !== px) { cv.width = px; cv.height = px; }
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, px, px);
  el._px = px;
  const st = ensureGL();
  if (!st) { drawFlat(ctx, px, el); return; }
  const { gl, loc, canvas, count } = st;
  const { base, pip, shadow } = dieColors(el);
  gl.viewport(0, 0, px, px);
  gl.scissor(0, 0, px, px);                       // alleen het stuk wissen/tekenen dat we echt gebruiken
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const m = rot || el._restRot;
  gl.uniformMatrix3fv(loc.rot, false, [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);   // rij- naar kolomvolgorde
  gl.uniform3fv(loc.base, base);
  gl.uniform3fv(loc.pip, pip);
  gl.uniform1f(loc.q, el._value == null ? 1 : 0);
  gl.uniform1f(loc.shadow, shadow);
  gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  ctx.drawImage(canvas, 0, GL_SIZE - px, px, px, 0, 0, px, px);
}

/** Opnieuw tekenen als de steen net zichtbaar is geworden of van maat veranderd is. */
function ensureDrawn(el) {
  if (el && el._restRot && dieCanvasPx(el) !== (el._px || 0)) drawDie(el);
}
function redrawAllDice() {
  document.querySelectorAll('.qx-die').forEach(ensureDrawn);
}

/** Stijl voor de dobbelsteen in de kleur van een speler (startworp en duel). De gele steen gebruikt dezelfde stippenkleur als de gele dobbelsteen van het spel (zie qwixx.css). */
function playerDieStyle(color, info) {
  if (color === 'yellow') {
    return `--die-bg:${info.main}; --pip:var(--yellow-dice-dot-color, #ffffff); --pip-shadow:var(--yellow-dice-dot-shadow, 0.45)`;
  }
  return `--die-bg:${info.main}; --pip:${info.ink}`;
}

export function dieHtml(cls, attrs = '', style = '') {
  return `<div class="qx-die ${cls}" role="img" ${attrs} style="${style}">
      <span class="qx-shadow"></span>
      <div class="qx-air"><canvas class="qx-dcv" aria-hidden="true"></canvas></div>
    </div>`;
}

/** Zet een dobbelsteen zonder animatie op een waarde (null = nog niet gegooid, toont "?"). */
export function showDie(el, value) {
  if (!el) return;
  const key = String(value);
  if (el.dataset.v === key && el._restRot) { ensureDrawn(el); return; }
  el.dataset.v = key;
  el._value = value;
  el._rot = ORIENT[value ?? 1];
  el._restRot = eulerMatrix(el._rot[0], el._rot[1], 0);
  const base = (el.getAttribute('aria-label') || '').replace(/:.*$/, '');
  el.setAttribute('aria-label', value == null ? base : `${base}: ${value}`);
  drawDie(el);
}

// Eén gezamenlijke animatielus voor alle rollende stenen
const dieAnims = new Set();
let dieRaf = 0;
function dieLoop(now) {
  dieRaf = 0;
  dieAnims.forEach((a) => {
    const t = Math.min(1, (now - a.t0) / a.duration);
    const e = 1 - (1 - t) ** 3.4;               // snel beginnen, rustig uitrollen
    const ang = a.from.map((v, i) => v + (a.to[i] - v) * e);
    drawDie(a.el, eulerMatrix(ang[0], ang[1], ang[2]));
    if (t >= 1) {
      dieAnims.delete(a);
      a.resolve();
    }
  });
  if (dieAnims.size) dieRaf = requestAnimationFrame(dieLoop);
}

/** Gooit een dobbelsteen met animatie en laat hem op `value` landen. */
export async function animateDie(el, value, { delay = 0, duration = 1500 } = {}) {
  if (!el) return;
  if (prefersReducedMotion() || !el.animate || !ensureGL()) {
    delete el.dataset.v;
    showDie(el, value);
    return;
  }
  if (delay) await sleep(delay);

  const air = el.querySelector('.qx-air');
  const shadow = el.querySelector('.qx-shadow');
  const [fx, fy] = el._rot || [0, 0];
  const [tx, ty] = ORIENT[value];

  // Extra hele rondes erbij: zo tuimelt de steen en landt hij toch exact op het doelvlak.
  const spinX = 360 * (1 + Math.floor(Math.random() * 2));
  const spinY = 360 * (2 + Math.floor(Math.random() * 2));
  const spinZ = 360 * Math.floor(Math.random() * 2) * (Math.random() < 0.5 ? -1 : 1);

  el._value = value;   // geen "?" meer tijdens het rollen

  // Worp door de lucht: van linksboven naar beneden, daarna een paar stuiters.
  const sx = -(40 + Math.random() * 30);
  const sy = -(34 + Math.random() * 10);
  const down = 'cubic-bezier(0.45, 0, 0.9, 0.55)';
  const up = 'cubic-bezier(0.1, 0.5, 0.4, 1)';
  const flight = air.animate([
    { transform: `translate(${sx}px, ${sy}px) scale(1.2)`, offset: 0, easing: down },
    { transform: 'translate(-12px, 0) scale(1)', offset: 0.28, easing: up },
    { transform: 'translate(-6px, -26px) scale(1.05)', offset: 0.43, easing: down },
    { transform: 'translate(0, 0) scale(1)', offset: 0.58, easing: up },
    { transform: 'translate(2px, -9px) scale(1.02)', offset: 0.7, easing: down },
    { transform: 'translate(0, 0) scale(1)', offset: 0.82, easing: up },
    { transform: 'translate(0, -3px)', offset: 0.92, easing: down },
    { transform: 'translate(0, 0)', offset: 1 },
  ], { duration });

  const ground = shadow.animate([
    { transform: 'scale(0.5)', opacity: 0.08, offset: 0 },
    { transform: 'scale(1)', opacity: 0.38, offset: 0.28 },
    { transform: 'scale(0.75)', opacity: 0.22, offset: 0.43 },
    { transform: 'scale(1)', opacity: 0.38, offset: 0.58 },
    { transform: 'scale(0.9)', opacity: 0.3, offset: 0.7 },
    { transform: 'scale(1)', opacity: 0.38, offset: 0.82 },
    { transform: 'scale(0.97)', opacity: 0.36, offset: 0.92 },
    { transform: 'scale(1)', opacity: 0.38, offset: 1 },
  ], { duration });

  const tumble = new Promise((resolve) => {
    dieAnims.add({ el, from: [fx, fy, 0], to: [tx + spinX, ty + spinY, spinZ], t0: performance.now(), duration, resolve });
    if (!dieRaf) dieRaf = requestAnimationFrame(dieLoop);
  });
  await Promise.allSettled([tumble, flight.finished, ground.finished]);

  // Eindstand vastleggen (zonder sprong) en de animaties opruimen.
  delete el.dataset.v;
  showDie(el, value);
  flight.cancel();
  ground.cancel();
}

// =================================================================
// INIT
// =================================================================

export function initQwixx() {
  const app = document.getElementById('qxApp');
  if (!app) return; // niet op de Qwixx-pagina

  // Stenen opnieuw tekenen als het scherm van maat verandert (de canvas hangt aan de pixelgrootte)
  let resizeRaf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(redrawAllDice);
  });

  const els = {
    setup: document.getElementById('qxSetup'),
    count: document.getElementById('qxCount'),
    form: document.getElementById('qxPlayerForm'),
    game: document.getElementById('qxGame'),
    rolloff: document.getElementById('qxRolloff'),
    dice: document.getElementById('qxDice'),
    diceRow: document.getElementById('qxDiceRow'),
    closedCol: document.getElementById('qxClosedCol'),
    modal: document.getElementById('qxModal'),
    modalBody: document.getElementById('qxModalBody'),
    end: document.getElementById('qxEnd'),
    tabs: document.getElementById('qxTabs'),
    stage: document.getElementById('qxStage'),
    after: document.getElementById('qxAfter'),
    toast: document.getElementById('qxToast'),
    confetti: document.getElementById('qxConfetti'),
    tools: document.getElementById('qxTools'),
  };

  const prefs = { sound: true };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY))); } catch { /* geen opslag */ }
  const playDice = (ms) => { setSound(prefs.sound); sfx.dice(ms); };

  // Startscherm-instellingen. `colors` is altijd een permutatie van
  // alle 4 kleuren; speler i krijgt colors[i] als omlijstingskleur van
  // zijn kaart. Kiest iemand een kleur die al van een ander is, dan
  // wisselen die twee.
  const setup = {
    count: 2,
    names: ['Speler 1', 'Speler 2', 'Speler 3', 'Speler 4'],
    colors: [...ROW_KEYS],
  };

  let game = null;
  let renderedSel = null;   // welke kaart er de vorige render getoond werd (voor de wissel-animatie)
  let toastTimer = null;
  let confettiRaf = null;

  // =================================================================
  // STARTSCHERM
  // =================================================================

  function renderSetup() {
    els.count.querySelectorAll('[data-count]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.count) === setup.count));
    });

    els.form.innerHTML = Array.from({ length: setup.count }, (_, i) => {
      const swatches = ROW_KEYS.map((color) => {
        const info = ROW_INFO[color];
        const selected = setup.colors[i] === color;
        return `<button type="button" class="qx-swatch${selected ? ' is-selected' : ''}"
                  style="--sw:${info.main}"
                  data-swatch="${color}" data-p="${i}"
                  aria-pressed="${selected}" aria-label="Randkleur ${info.label.toLowerCase()} voor speler ${i + 1}">
                  ${selected ? '✓' : ''}</button>`;
      }).join('');
      return `
        <div class="qx-player-row" style="--pc:${ROW_INFO[setup.colors[i]].main}">
          <label class="qx-player-label" for="qxName${i}">Speler ${i + 1}</label>
          <input id="qxName${i}" class="qx-name-input" type="text" maxlength="16"
                 value="${escapeHtml(setup.names[i])}" data-name="${i}" data-default="Speler ${i + 1}" autocomplete="off">
          <div class="qx-swatches" role="group" aria-label="Randkleur van de kaart van speler ${i + 1}">${swatches}</div>
        </div>`;
    }).join('');
  }

  function chooseColor(i, color) {
    const j = setup.colors.findIndex((c, k) => k !== i && c === color);
    if (j >= 0) setup.colors[j] = setup.colors[i];
    setup.colors[i] = color;
    renderSetup();
  }

  function startGame() {
    const players = Array.from({ length: setup.count }, (_, i) => ({
      name: (setup.names[i] || '').trim() || `Speler ${i + 1}`,
      color: setup.colors[i],   // alleen de omlijsting van de kaart
      crossed: { red: new Set(), yellow: new Set(), green: new Set(), blue: new Set() },
      lock: { red: false, yellow: false, green: false, blue: false },   // slotje gekregen?
      fails: 0,
    }));

    game = {
      players,
      closed: new Set(),        // definitief gesloten rijen
      closingRows: new Set(),   // rijen die dit moment dichtgaan (alleen voor de animatie)
      active: 0,
      phase: 'start',
      rolloff: {                // startworp: wie begint?
        candidates: players.map((_, i) => i),   // wie er (nog) meedoet, van links naar rechts
        pos: 0,                                  // wie van de kandidaten nu aan de beurt is om te gooien
        roundValues: {},                         // worpen van de huidige gooironde
        out: new Set(),                          // afgevallen spelers
        tied: new Set(),                         // spelers die gelijk eindigden (alleen tijdens de uitslag)
        winner: null,
        msg: '',
        stage: 'rolling',                        // 'rolling' | 'reveal' | 'decided'
        showStart: false,                        // pas na de trage uitslag tonen we de startknop
      },
      dice: { w1: null, w2: null, red: null, yellow: null, green: null, blue: null },
      marks: [],                // kruisjes van de lopende ronde: { p, row, idx }
      pendingFail: false,       // de gooiende speler heeft voor −5 gekozen (niets aankruisen)
      selected: 0,
      viewed: new Set(),        // wiens kaart er in de lopende ronde bekeken is (voor de bevestiging bij "Volgende ronde")
      busy: false,
      fresh: new Set(),         // net gezette kruisjes (voor de teken-animatie)
      failFlash: null,          // speler wiens mislukte-worp-vakje net is aangekruist
      finishing: false,         // true tijdens de afrond-animatie van "Volgende ronde"
      endReason: '',
    };

    renderedSel = null;
    stopConfetti();
    els.setup.classList.add('hidden');
    els.game.classList.remove('hidden');
    els.end.classList.add('hidden');
    buildDice();
    render();
    beginStart();
    scrollToPlay();
  }

  function backToSetup() {
    stopConfetti();
    if (isFullscreen()) toggleFullscreen();   // het startscherm heeft geen balk om weer terug te gaan
    game = null;
    els.game.classList.add('hidden');
    els.setup.classList.remove('hidden');
    renderSetup();
  }

  // =================================================================
  // DOBBELDUEL (startworp én duel om een slotje)
  // =================================================================
  // runRollOff() bouwt in `root` een scherm waarin de gegeven spelers één
  // voor één (van links naar rechts) een dobbelsteen in hun eigen kleur
  // gooien; elke speler klikt zelf. De uitslag wordt bewust langzaam getoond:
  // eerst komen alle worpen binnen, dan vallen de verliezers één voor één af,
  // en pas daarna verschijnt de winnaar. Bij gelijkspel gooien alleen de
  // gelijken opnieuw. De Promise geeft de index van de winnende speler terug
  // nadat op de afrondknop is geklikt.
  // De opbouw staat vast; update() verandert alleen tekst en klassen, zodat de
  // dobbelstenen en de lay-out nooit verspringen.

  function runRollOff(root, { title, text, doneLabel, winnerNote = '🏆 Begint!', players, alive }) {
    return new Promise((resolve) => {
      const st = {
        candidates: [...players],  // wie er (nog) meedoet, van links naar rechts
        pos: 0,                    // wie nu aan de beurt is om te gooien
        roundValues: {},
        out: new Set(),
        tied: new Set(),
        winner: null,
        msg: '',
        stage: 'rolling',          // 'rolling' | 'reveal' | 'decided'
        showDone: false,
        busy: false,
      };
      const dieOf = (p) => root.querySelector(`[data-rodie="${p}"]`);
      const running = () => alive() && root.isConnected;

      root.innerHTML = `
        <div class="qx-rolloff-card">
          <h2 class="qx-rolloff-title">${title}</h2>
          <p class="qx-rolloff-text">${text}</p>
          <div class="qx-ro-grid" style="--n:${players.length}">
            ${players.map((i) => {
              const pl = game.players[i];
              const info = ROW_INFO[pl.color];
              return `
              <div class="qx-ro-player" data-rop="${i}" style="--pc:${info.main}">
                <span class="qx-ro-name">${escapeHtml(pl.name)}</span>
                ${dieHtml('qx-die--player qx-die--big', `data-rodie="${i}" aria-label="Dobbelsteen van ${escapeHtml(pl.name)}"`, playerDieStyle(pl.color, info))}
                <span class="qx-ro-note"></span>
              </div>`;
            }).join('')}
          </div>
          <p class="qx-ro-msg" aria-live="polite">&nbsp;</p>
          <div class="qx-actions qx-ro-actions">
            <button type="button" class="btn btn-primary qx-ro-btn"></button>
          </div>
        </div>`;
      players.forEach((p) => showDie(dieOf(p), null));
      const btn = root.querySelector('.qx-ro-btn');

      function update() {
        const thrower = st.stage === 'rolling' ? st.candidates[st.pos] : null;
        root.querySelectorAll('[data-rop]').forEach((box) => {
          const i = Number(box.dataset.rop);
          const isCand = st.candidates.includes(i);
          let note = '';
          if (st.winner === i) note = winnerNote;
          else if (st.out.has(i)) note = 'Valt af';
          else if (st.tied.has(i)) note = 'Gelijk!';
          else if (isCand && st.roundValues[i] == null) {
            note = thrower === i ? (st.busy ? 'Gooit…' : 'Aan de beurt') : 'Wacht op beurt';
          }
          box.classList.toggle('is-winner', st.winner === i);
          box.classList.toggle('is-out', st.out.has(i));
          box.classList.toggle('is-tied', st.tied.has(i));
          box.classList.toggle('is-turn', thrower === i);
          box.querySelector('.qx-ro-note').textContent = note;
        });
        root.querySelector('.qx-ro-msg').textContent = st.msg || '\u00a0';

        if (st.stage === 'decided') {
          btn.textContent = doneLabel(game.players[st.winner].name);
          btn.disabled = !st.showDone;
          btn.style.visibility = st.showDone ? 'visible' : 'hidden';
        } else if (st.stage === 'reveal') {
          btn.disabled = true;
          btn.style.visibility = 'hidden';
        } else {
          btn.textContent = `${game.players[thrower].name}: Gooi de dobbelsteen`;
          btn.disabled = st.busy;
          btn.style.visibility = 'visible';
        }
      }

      async function rollOne() {
        st.busy = true;
        st.msg = '';
        update();
        const p = st.candidates[st.pos];
        const value = rollDie();
        if (!prefersReducedMotion()) playDice(1100);
        await animateDie(dieOf(p), value, { duration: 1100 });
        if (!running()) return;
        st.roundValues[p] = value;
        st.pos += 1;
        st.busy = false;
        if (st.pos >= st.candidates.length) await reveal();
        else update();
      }

      async function reveal() {
        st.busy = true;
        st.stage = 'reveal';

        const max = Math.max(...st.candidates.map((p) => st.roundValues[p]));
        const top = st.candidates.filter((p) => st.roundValues[p] === max);
        const losers = st.candidates.filter((p) => !top.includes(p));

        st.msg = 'En de hoogste worp is van…';
        update();
        await wait(800);
        if (!running()) return;

        for (const p of losers) {
          st.out.add(p);
          update();
          await wait(550);
          if (!running()) return;
        }

        if (top.length === 1) {
          await wait(400);
          if (!running()) return;
          st.winner = top[0];
          st.stage = 'decided';
          st.msg = `${game.players[top[0]].name} gooide het hoogst!`;
          update();
          await wait(1100);
          if (!running()) return;
          st.showDone = true;
          st.busy = false;
          update();
          return;
        }

        // Gelijkspel: alleen de gelijken gooien opnieuw
        st.tied = new Set(top);
        st.msg = `Gelijk! ${top.map((p) => game.players[p].name).join(' & ')} gooiden even hoog.`;
        update();
        await wait(1500);
        if (!running()) return;

        st.candidates = top;
        st.pos = 0;
        st.roundValues = {};
        st.tied = new Set();
        st.stage = 'rolling';
        st.msg = 'Zij gooien opnieuw, weer van links naar rechts.';
        top.forEach((p) => showDie(dieOf(p), null));
        st.busy = false;
        update();
      }

      btn.addEventListener('click', () => {
        if (st.busy || !running()) return;
        if (st.stage === 'rolling') rollOne();
        else if (st.stage === 'decided' && st.showDone) resolve(st.winner);
      });

      update();
    });
  }

  /** Startworp: wie begint? */
  function beginStart() {
    const ref = game;
    runRollOff(els.rolloff, {
      title: '🎲 Wie begint?',
      text: 'Iedereen gooit één dobbelsteen, om de beurt van links naar rechts. Wie het hoogst gooit, begint. Bij gelijkspel gooien alleen de spelers met de hoogste worp opnieuw.',
      doneLabel: (name) => `▶ Start het spel: ${name} begint`,
      players: game.players.map((_, i) => i),
      alive: () => game === ref && game.phase === 'start',
    }).then((winner) => {
      if (game !== ref) return;
      game.active = winner;
      game.selected = winner;
      game.phase = 'roll';
      renderedSel = null;
      render();
    });
  }

  // =================================================================
  // DIALOGEN (bevestiging en duel)
  // =================================================================

  /** Bevestigingsdialoog; geeft true (doorgaan) of false (terug). */
  function confirmDialog({ title, lines, okLabel, cancelLabel }) {
    return new Promise((resolve) => {
      els.modalBody.innerHTML = `
        <div class="qx-confirm" role="alertdialog" aria-modal="true" aria-label="${escapeHtml(title)}">
          <h2 class="qx-confirm-title">${title}</h2>
          ${lines.map((l) => `<p class="qx-confirm-line">${l}</p>`).join('')}
          <div class="qx-actions">
            <button type="button" class="btn btn-outline" data-confirm="no">${cancelLabel}</button>
            <button type="button" class="btn btn-primary" data-confirm="yes">${okLabel}</button>
          </div>
        </div>`;
      els.modal.classList.remove('hidden');
      const finish = (answer) => {
        els.modal.classList.add('hidden');
        els.modalBody.innerHTML = '';
        resolve(answer);
      };
      els.modalBody.querySelector('[data-confirm="no"]').addEventListener('click', () => finish(false));
      els.modalBody.querySelector('[data-confirm="yes"]').addEventListener('click', () => finish(true));
      els.modalBody.querySelector('[data-confirm="no"]').focus();
    });
  }

  /** Duel om het slotje: meerdere spelers sluiten dezelfde kleur in dezelfde ronde. */
  async function lockDuel(row, closersIn) {
    const info = ROW_INFO[row];
    const closers = [...closersIn].sort((a, b) => a - b);   // altijd in volgorde van de spelers (kaarten)
    const names = closers.map((i) => escapeHtml(game.players[i].name)).join(' & ');
    els.modal.classList.remove('hidden');
    const winner = await runRollOff(els.modalBody, {
      title: `🔒 Duel om het slotje van ${info.label.toLowerCase()}`,
      text: `${names} sluiten allemaal ${info.label.toLowerCase()} in dezelfde ronde. Alleen de winnaar van dit duel krijgt het slotje. Hoogste worp wint.`,
      doneLabel: (name) => `Doorgaan: ${name} krijgt het slotje`,
      winnerNote: '🏆 Wint het slotje!',
      players: closers,
      alive: () => !!game,
    });
    els.modal.classList.add('hidden');
    els.modalBody.innerHTML = '';
    return winner;
  }

  // =================================================================
  // SPELSTAND-BEREKENINGEN
  // =================================================================

  const activePlayer = () => game.players[game.active];

  /** Vergrendelde kruisjes + kruisjes van de lopende ronde van één speler in één rij. */
  function effSet(p, row) {
    const set = new Set(game.players[p].crossed[row]);
    game.marks.forEach((m) => { if (m.p === p && m.row === row) set.add(m.idx); });
    return set;
  }

  /** Aantal "kruisjes" voor de punten: aangekruiste getallen + het slotje (als de speler dat gekregen heeft). */
  const crossCount = (set, lock) => set.size + (lock ? 1 : 0);

  /** Heeft speler p het slotje van deze rij (vergrendeld, of dit moment gezet in de lopende ronde)? */
  const hasLock = (p, row) => game.players[p].lock[row]
    || game.marks.some((m) => m.p === p && m.row === row && m.idx === LAST);

  function scoreOf(p) {
    const rows = {};
    let sum = 0;
    ROW_KEYS.forEach((row) => {
      const n = crossCount(effSet(p, row), hasLock(p, row));
      rows[row] = { n, pts: points(n) };
      sum += points(n);
    });
    const fails = game.players[p].fails + (game.pendingFail && p === game.active ? 1 : 0);
    const failPts = fails * FAIL_PENALTY;
    return { rows, fails, failPts, total: sum - failPts };
  }

  const whiteSum = () => game.dice.w1 + game.dice.w2;

  /** De sommen die de actieve speler voor een rij kan maken met één witte + de gekleurde dobbelsteen. */
  function colorSums(row) {
    const sums = new Set();
    if (game.closed.has(row) || game.dice[row] == null) return sums;
    sums.add(game.dice.w1 + game.dice[row]);
    sums.add(game.dice.w2 + game.dice[row]);
    return sums;
  }

  /** Meest rechtse vergrendelde kruisje in een rij (−1 als er nog geen is). */
  const committedRight = (p, row) => {
    const set = game.players[p].crossed[row];
    return set.size ? Math.max(...set) : -1;
  };

  /** Komt dit vakje in aanmerking met de huidige worp? (witte som voor iedereen, wit + gekleurd voor de gooier) */
  function qualifies(p, row, idx) {
    if (game.closed.has(row)) return false;
    const num = numberAt(row, idx);
    if (num === whiteSum()) return true;
    return p === game.active && colorSums(row).has(num);
  }

  /**
   * Kloppen de kruisjes van deze ronde van speler p met de regels?
   *  - rij niet gesloten
   *  - alleen rechts van het meest rechtse vergrendelde kruisje
   *  - laatste getal (12 / 2) mag het 5e kruisje zijn: er moeten al minstens 4 andere
   *    kruisjes in die rij staan (kruisjes van dezelfde ronde tellen mee)
   */
  function validMarks(p, marks) {
    for (const row of ROW_KEYS) {
      const inRow = marks.filter((m) => m.row === row);
      if (!inRow.length) continue;
      if (game.closed.has(row)) return { ok: false, code: 'closed' };
      const right = committedRight(p, row);
      const base = game.players[p].crossed[row].size;
      for (const m of inRow) {
        if (m.idx <= right) return { ok: false, code: 'blocked' };
        if (m.idx === LAST && base + inRow.length - 1 < MIN_BEFORE_LOCK) return { ok: false, code: 'need5' };
      }
    }
    return { ok: true };
  }

  /**
   * Wat gebeurt er als speler p dit vakje aanklikt? Alle lagere getallen in de rij die
   * met deze worp ook mogelijk waren worden meteen mee aangekruist (anders raken ze
   * geblokkeerd). Geeft { ok, cells } of { ok:false, code }.
   */
  function tryAdd(p, row, idx) {
    if (game.phase !== 'play' || game.finishing) return { ok: false };
    if (!qualifies(p, row, idx)) return { ok: false };
    const set = effSet(p, row);
    if (set.has(idx)) return { ok: false };
    const right = committedRight(p, row);
    if (idx <= right) return { ok: false, code: 'blocked' };

    const cells = [];
    for (let j = right + 1; j < idx; j += 1) {
      if (!set.has(j) && qualifies(p, row, j)) cells.push(j);
    }
    cells.push(idx);
    const next = [...game.marks.filter((m) => m.p === p), ...cells.map((j) => ({ p, row, idx: j }))];
    const res = validMarks(p, next);
    return res.ok ? { ok: true, cells } : { ok: false, code: res.code };
  }

  /** Mag dit kruisje van deze ronde weer weg zonder dat een ander kruisje ongeldig wordt? */
  function canRemove(p, row, idx) {
    const rest = game.marks.filter((m) => m.p === p && !(m.row === row && m.idx === idx));
    return validMarks(p, rest).ok;
  }

  /** Kan speler p deze ronde nog iets aankruisen? */
  function hasAnyOption(p) {
    for (const row of ROW_KEYS) {
      for (let idx = 0; idx < CELLS; idx += 1) {
        if (tryAdd(p, row, idx).ok) return true;
      }
    }
    return false;
  }

  // =================================================================
  // DOBBELSTENEN
  // =================================================================

  const dieEl = (id) => els.diceRow.querySelector(`[data-die="${id}"]`);

  // Kleur van de lege plekjes voor gesloten dobbelstenen (iets lichter dan de steen zelf,
  // zodat ze ook op het groene vilt goed zichtbaar zijn; groen is bewust fel limoen).
  const SLOT_COLOR = { red: '#FF6B6B', yellow: '#FFD93D', green: '#9BFF6B', blue: '#6DB6FF' };

  function buildDice() {
    els.diceRow.innerHTML = DICE_IDS.map((id) => {
      const isWhite = id === 'w1' || id === 'w2';
      const color = isWhite ? 'white' : id;
      const label = isWhite ? 'Witte dobbelsteen' : `${cap(ROW_INFO[id].adj)} dobbelsteen`;
      return dieHtml(`qx-die--${color}`, `data-die="${id}" aria-label="${label}"`);
    }).join('');
    DICE_IDS.forEach((id) => showDie(dieEl(id), null));

    // Kolom rechts in het dobbelvlak: "Gesloten" (letter voor letter) + 4 plekjes voor gesloten dobbelstenen
    els.closedCol.innerHTML = `
      <span class="qx-closed-label" aria-hidden="true">${'Gesloten'.split('').map((ch) => `<span>${ch}</span>`).join('')}</span>
      <div class="qx-slots">
        ${ROW_KEYS.map((r) => `<div class="qx-slot" data-slot="${r}" style="--sc:${SLOT_COLOR[r]}" title="${ROW_INFO[r].label}"></div>`).join('')}
      </div>`;
  }

  /** Zet gezichten en "weggehaald"-status van de dobbelstenen gelijk aan de spelstand. */
  function syncDice() {
    DICE_IDS.forEach((id) => {
      const el = dieEl(id);
      if (!el) return;
      showDie(el, game.dice[id]);   // tekent ook opnieuw als de steen net zichtbaar is geworden
      const isColor = id !== 'w1' && id !== 'w2';
      if (!isColor) return;
      const closed = game.closed.has(id);
      el.classList.toggle('qx-die-fly', closed && game.closingRows.has(id));
      el.classList.toggle('is-gone', closed && !game.closingRows.has(id));
      el.classList.toggle('is-pending', !closed && game.marks.some((m) => m.row === id && m.idx === LAST));

      // Een gesloten kleur: de dobbelsteen komt (met de 6 naar boven) in zijn plekje rechts te staan.
      const slot = els.closedCol.querySelector(`[data-slot="${id}"]`);
      const inSlot = closed && !game.closingRows.has(id);
      if (inSlot && !slot.firstElementChild) {
        slot.innerHTML = dieHtml(`qx-die--${id} qx-die--mini is-landing`, `aria-label="${cap(ROW_INFO[id].adj)} dobbelsteen (gesloten)"`);
        showDie(slot.firstElementChild, 6);
      } else if (!inSlot && slot.firstElementChild) {
        slot.innerHTML = '';
      }
    });
  }

  async function rollDice() {
    if (!game || game.busy || game.phase !== 'roll') return;
    game.busy = true;
    render();

    const open = DICE_IDS.filter((id) => id === 'w1' || id === 'w2' || !game.closed.has(id));
    const finalValues = {};
    open.forEach((id) => { finalValues[id] = rollDie(); });

    // eerst de dobbelstenen in beeld, dan pas gooien
    if (!fullyVisible(els.dice)) await scrollToPlay();
    if (!prefersReducedMotion()) playDice(1300);
    await Promise.all(open.map((id, i) => animateDie(dieEl(id), finalValues[id], {
      delay: i * 60,
      duration: 1150 + (i % 3) * 100,
    })));

    game.dice = { w1: null, w2: null, red: null, yellow: null, green: null, blue: null, ...finalValues };
    game.phase = 'play';
    game.selected = game.active; // de gooiende speler staat eerst geselecteerd; anderen kunnen direct een andere kaart kiezen
    game.viewed = new Set([game.active]);
    game.busy = false;
    render();
  }

  // =================================================================
  // KRUISJES ZETTEN / WEGHALEN
  // =================================================================

  async function onCellClick(cellEl) {
    if (!game || game.busy) return;
    const p = Number(cellEl.dataset.p);
    const row = cellEl.dataset.row;
    const idx = Number(cellEl.dataset.idx);

    const existing = game.marks.find((m) => m.p === p && m.row === row && m.idx === idx);

    // --- Kruisje van deze ronde weer weghalen ---
    // Haal je een kruisje weg, dan verdwijnen ook de kruisjes in die rij die er rechts van staan
    // (die kwamen er juist door): rood/geel 7 weg -> 10 weg; groen/blauw andersom (zelfde regel:
    // alles met een hogere positie in de rij).
    if (existing) {
      const gone = game.marks.filter((m) => m.p === p && m.row === row && m.idx >= idx);
      game.busy = true;
      gone.forEach((m) => {
        const el = els.stage.querySelector(`.qx-cell[data-p="${p}"][data-row="${row}"][data-idx="${m.idx}"]`);
        if (el) el.classList.add('is-unmarking');
      });
      await wait(200);
      game.marks = game.marks.filter((m) => !gone.includes(m));
      game.fresh = new Set();
      game.busy = false;
      render();
      return;
    }

    // --- Nieuw kruisje (plus de lagere getallen die ook mogelijk waren) ---
    const res = tryAdd(p, row, idx);
    if (!res.ok) {
      // Het laatste getal is klikbaar zodra de worp klopt, maar met minder dan 5 kruisjes mag het nog niet.
      if (res.code === 'need5') toast(`Minstens ${MIN_TO_LOCK} kruisjes nodig om deze rij te sluiten.`, 'warn', 2800, true);
      return;
    }
    // Een cijfer aankruisen na het kiezen van −5 betekent: toch niet −5 (de speler mag twijfelen)
    if (p === game.active) game.pendingFail = false;
    res.cells.forEach((j) => game.marks.push({ p, row, idx: j }));
    game.fresh = new Set(res.cells.map((j) => `${p}:${row}:${j}`));
    render();

    // Alleen bij de allerlaatste open rij een melding: met dit kruisje is het spel afgelopen.
    if (idx === LAST) {
      const closingRows = new Set(game.marks.filter((m) => m.idx === LAST && !game.closed.has(m.row)).map((m) => m.row));
      if (game.closed.size + closingRows.size >= CLOSE_AFTER) {
        toast('⚠️ Dit is de laatste open rij: met dit kruisje is het spel afgelopen.', 'warn', 4200);
      }
    }
  }

  /** De gooiende speler kiest het volgende −5-vakje (niets aankruisen), of maakt die keuze ongedaan. */
  function onFailClick() {
    if (!game || game.busy || game.phase !== 'play' || game.finishing) return;
    if (game.marks.some((m) => m.p === game.active)) return;
    game.pendingFail = !game.pendingFail;
    render();
  }

  function selectPlayer(p) {
    if (!game || p === game.selected) return;
    game.selected = p;
    game.viewed.add(p);
    render();
  }

  // =================================================================
  // RONDEVERLOOP
  // =================================================================

  /** Klik op "Volgende ronde": zo nodig eerst om bevestiging vragen. */
  async function requestNextRound() {
    if (!game || game.busy || game.phase !== 'play') return;
    const a = activePlayer();
    const failed = game.pendingFail;
    const lines = [];
    if (failed) {
      const lastFail = a.fails + 1 >= MAX_FAILS;
      lines.push(`<strong>Mislukte worp:</strong> ${escapeHtml(a.name)} kruist niets aan en krijgt −${FAIL_PENALTY} punten.${lastFail ? ` Dit is de ${MAX_FAILS}e mislukte worp, dus het spel eindigt hiermee!` : ''}`);
    }
    // Is alleen de kaart van de gooiende speler bekeken? Dan hebben de anderen mogelijk nog niet gekruist.
    if (game.viewed.size <= 1) {
      lines.push(`Alleen de kaart van ${escapeHtml(a.name)} is bekeken.`);
      lines.push('Hebben de andere spelers hun kaart al afgevinkt?');
    }
    if (lines.length) {
      game.busy = true;
      renderAfter();
      const ok = await confirmDialog({
        title: failed ? 'Mislukte worp bevestigen' : 'Volgende ronde?',
        lines,
        okLabel: 'Ja, volgende ronde',
        cancelLabel: 'Nee, terug',
      });
      game.busy = false;
      if (!ok) {
        render();
        return;
      }
    }
    await nextRound();
  }

  async function nextRound() {
    if (!game || game.phase !== 'play') return;
    game.busy = true;
    game.finishing = true;

    const a = game.active;
    const failed = game.pendingFail;

    // Wie sluit er welke rij(en) in deze ronde? (iemand kruiste het laatste getal aan)
    const closersByRow = {};
    game.marks.filter((m) => m.idx === LAST && !game.closed.has(m.row)).forEach((m) => {
      closersByRow[m.row] = closersByRow[m.row] || [];
      if (!closersByRow[m.row].includes(m.p)) closersByRow[m.row].push(m.p);
    });
    const closing = ROW_KEYS.filter((row) => closersByRow[row]);

    // Kruisjes definitief maken (rode kruisjes worden zwart)
    game.marks.forEach((m) => game.players[m.p].crossed[m.row].add(m.idx));
    game.marks = [];
    game.pendingFail = false;
    game.fresh = new Set();
    game.viewed = new Set();
    render();

    // Slotjes uitdelen; bij meerdere spelers in dezelfde rij beslist een duel.
    const lockers = [];
    for (const row of closing) {
      const closers = closersByRow[row];
      let winner = closers[0];
      if (closers.length > 1) winner = await lockDuel(row, closers);
      game.players[winner].lock[row] = true;
      lockers.push(`${ROW_INFO[row].label.toLowerCase()} (${game.players[winner].name})`);
      render();
    }

    if (failed) {
      game.players[a].fails += 1;
      game.failFlash = a;
      game.selected = a;
      // Geen melding bij de 1e en 2e mislukte worp; bij de 3e waarschuwen dat de volgende het spel beëindigt.
      if (game.players[a].fails === MAX_FAILS - 1) {
        toast(`⚠️ ${game.players[a].name} heeft nu ${MAX_FAILS - 1} van de ${MAX_FAILS} mislukte worpen. Nog één keer −${FAIL_PENALTY} en het spel is afgelopen!`, 'warn', 5000);
      }
    }
    if (closing.length) {
      closing.forEach((row) => game.closed.add(row));
      game.closingRows = new Set(closing);
      toast(`🔒 Gesloten: ${lockers.join(' en ')}. De dobbelsteen${closing.length > 1 ? 'en verdwijnen' : ' verdwijnt'} uit het spel.`, 'info', 3800);
    }
    render();

    await wait(closing.length ? 1250 : failed ? 1100 : 0);
    game.closingRows = new Set();
    game.failFlash = null;
    game.finishing = false;

    // Einde van het spel? Alle kleuren gesloten, of iemand heeft alle mislukte-worpvakjes vol.
    const failer = game.players.find((pl) => pl.fails >= MAX_FAILS);
    if (game.closed.size >= CLOSE_AFTER || failer) {
      const reasons = [];
      if (game.closed.size >= CLOSE_AFTER) reasons.push('alle kleuren zijn gesloten');
      if (failer) reasons.push(`${failer.name} heeft alle ${MAX_FAILS} mislukte worpen`);
      game.endReason = reasons.join(' en ');
      game.phase = 'over';
      game.busy = false;
      game.selected = bestPlayers()[0];
      render();
      els.end.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
      launchConfetti();
      return;
    }

    // Volgende speler gooit
    game.active = (game.active + 1) % game.players.length;
    game.phase = 'roll';
    game.dice = { w1: null, w2: null, red: null, yellow: null, green: null, blue: null };
    game.selected = game.active;
    game.busy = false;
    render();
  }

  /** Spelers gesorteerd op eindscore (hoogste eerst). */
  function bestPlayers() {
    return game.players.map((_, i) => i).sort((x, y) => scoreOf(y).total - scoreOf(x).total);
  }

  // =================================================================
  // RENDER
  // =================================================================

  function render() {
    if (!game) return;
    const start = game.phase === 'start';
    const over = game.phase === 'over';

    els.rolloff.classList.toggle('hidden', !start);
    els.dice.classList.toggle('hidden', start || over);
    els.tabs.classList.toggle('hidden', start);
    els.stage.classList.toggle('hidden', start);
    els.after.classList.toggle('hidden', start || over);

    if (start) { fitCard(); return; }
    renderEnd();
    renderTabs();
    renderStage();
    renderAfter();
    syncDice();
    fitCard();
  }

  /**
   * De ene grote knop boven de kaart (onder de kleine kaarten) doorloopt de ronde:
   *   1. "🎲 Speler 2: Gooi de dobbelstenen"  (klikbaar vóór de worp)
   *   2. grijs: "Speler 2 moet minstens één getal aankruisen." (of: kies −5)
   *   3. "Volgende ronde →" zodra de gooiende speler gekozen heeft
   * De tekst wisselt, maar de knop houdt altijd dezelfde afmetingen.
   */
  function renderAfter() {
    if (game.phase === 'start' || game.phase === 'over') {
      els.after.innerHTML = '';
      return;
    }
    const a = activePlayer();
    const rolling = game.phase === 'roll';
    const play = game.phase === 'play' && !game.finishing;
    const chosen = game.marks.some((m) => m.p === game.active) || game.pendingFail;

    let label = `🎲 ${a.name}: Gooi de dobbelstenen`;
    let action = 'roll';
    let enabled = rolling && !game.busy;
    let grey = false;   // grijs, maar wel klikbaar: brengt je naar de kaart van de gooiende speler
    if (!rolling) {
      action = 'next';
      label = 'Volgende ronde →';
      enabled = play && !game.busy && chosen;
      if (play && !chosen) {
        label = hasAnyOption(game.active)
          ? `${a.name} moet minstens één getal aankruisen.`
          : `${a.name} kan niets aankruisen: kies −${FAIL_PENALTY}.`;
        action = 'goto-roller';
        grey = !game.busy;
      }
    }
    els.after.innerHTML = `
      <button type="button" class="btn ${enabled ? 'btn-primary' : 'btn-outline'}${grey ? ' qx-btn-grey' : ''} qx-next-btn" data-action="${action}"${enabled || grey ? '' : ' disabled'}
              ${grey ? `title="Ga naar de kaart van ${escapeHtml(a.name)}"` : ''}>${escapeHtml(label)}</button>`;
  }

  function renderEnd() {
    if (game.phase !== 'over') {
      els.end.classList.add('hidden');
      els.end.innerHTML = '';
      return;
    }
    const order = bestPlayers();
    const top = scoreOf(order[0]).total;
    const winners = order.filter((i) => scoreOf(i).total === top);
    const winnerText = winners.length === 1
      ? `${escapeHtml(game.players[winners[0]].name)} wint!`
      : `Gelijkspel: ${winners.map((i) => escapeHtml(game.players[i].name)).join(' & ')}`;

    const rows = order.map((i, rank) => {
      const pl = game.players[i];
      const s = scoreOf(i);
      const isWinner = winners.includes(i);
      const cells = ROW_KEYS.map((row) => `
        <td><span class="qx-end-pts">${s.rows[row].pts}</span><small>${s.rows[row].n}×</small></td>`).join('');
      return `
        <tr class="${isWinner ? 'is-winner' : ''}">
          <th scope="row"><span class="qx-dot" style="--pc:${ROW_INFO[pl.color].main}"></span>
            ${isWinner ? '🏆 ' : `${rank + 1}. `}${escapeHtml(pl.name)}</th>
          ${cells}
          <td class="qx-end-minus"><span class="qx-end-pts">${s.failPts ? `−${s.failPts}` : '0'}</span><small>${s.fails}×</small></td>
          <td class="qx-end-total">${s.total}</td>
        </tr>`;
    }).join('');

    const head = ROW_KEYS.map((row) => `<th scope="col" style="--cc:${ROW_INFO[row].main}"><span class="qx-th-dot"></span>${ROW_INFO[row].label}</th>`).join('');

    els.end.innerHTML = `
      <div class="qx-end-card">
        <div class="qx-trophy" aria-hidden="true">🏆</div>
        <h2 class="qx-end-title">${winnerText}</h2>
        <p class="qx-end-reason">Einde van het spel: ${escapeHtml(game.endReason)}.</p>
        <div class="qx-end-scroll">
          <table class="qx-end-table">
            <thead><tr><th scope="col">Speler</th>${head}<th scope="col">Mislukt</th><th scope="col">Totaal</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
        <div class="qx-actions">
          <button type="button" class="btn btn-primary" data-action="again">🔄 Nog een keer (zelfde spelers)</button>
          <button type="button" class="btn btn-outline" data-action="new">Nieuwe spelers</button>
        </div>
      </div>`;
    els.end.classList.remove('hidden');
  }

  /** Tabs = kleine versies van elke kaart. De geselecteerde is groter met schaduw (zoals .card:hover elders op de site). */
  function renderTabs() {
    els.tabs.style.setProperty('--n', game.players.length);
    els.tabs.innerHTML = game.players.map((pl, i) => {
      const info = ROW_INFO[pl.color];
      const selected = game.selected === i;
      const isActive = game.phase !== 'over' && game.active === i;
      // Bij kaarten die niet geselecteerd zijn: grijs = dit vakje kan nog worden aangekruist
      const showCan = !selected && game.phase === 'play' && !game.finishing;
      const mini = ROW_KEYS.map((row) => {
        const set = effSet(i, row);
        const ri = ROW_INFO[row];
        const squares = Array.from({ length: CELLS }, (_, idx) => {
          const can = showCan && !set.has(idx) && tryAdd(i, row, idx).ok;
          return `<i class="${set.has(idx) ? 'on' : can ? 'can' : ''}"></i>`;
        }).join('');
        return `<span class="qx-mini-row" style="--rc:${ri.main}; --rl:${ri.light}; --rt:${ri.track}">${squares}</span>`;
      }).join('');
      return `
        <button type="button" class="qx-tab${selected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}"
                style="--pc:${info.main}"
                data-action="select" data-p="${i}" aria-pressed="${selected}">
          <span class="qx-tab-top">
            <span class="qx-tab-name">${escapeHtml(pl.name)}</span>
            <span class="qx-tab-score" title="Score nu">${scoreOf(i).total}</span>
          </span>
          <span class="qx-mini" aria-hidden="true">${mini}</span>
          <span class="qx-tab-badge">${isActive ? '🎲 gooit' : '&nbsp;'}</span>
        </button>`;
    }).join('');
  }

  function renderStage() {
    const p = game.selected;
    els.stage.innerHTML = cardHtml(p);

    if (renderedSel !== null && renderedSel !== p) {
      const wrap = els.stage.firstElementChild;
      wrap.style.setProperty('--from', p > renderedSel ? '56px' : '-56px');
      wrap.classList.add('qx-swap-in');
    }
    renderedSel = p;
  }

  // ---------- De scorekaart ----------

  function cardHtml(p) {
    const pl = game.players[p];
    const pInfo = ROW_INFO[pl.color];
    const interactive = game.phase === 'play' && !game.finishing;
    const s = scoreOf(p);
    const rollerHasMarks = game.marks.some((m) => m.p === game.active);

    const rowsHtml = ROW_KEYS.map((row) => {
      const info = ROW_INFO[row];
      const set = effSet(p, row);
      const effRight = set.size ? Math.max(...set) : -1;
      const closedRow = game.closed.has(row);
      const closingNow = game.closingRows.has(row);
      const pendingClose = !closedRow && game.marks.some((m) => m.row === row && m.idx === LAST);
      const ownsLock = hasLock(p, row);
      const lockPendingMine = game.marks.some((m) => m.p === p && m.row === row && m.idx === LAST);
      // Zolang er minder dan 4 kruisjes in de rij staan (het laatste getal wordt het 5e) is het laatste getal + slotje "off-limit"
      const offLimit = !closedRow && set.size < MIN_BEFORE_LOCK;

      const cells = Array.from({ length: CELLS }, (_, idx) => {
        const num = numberAt(row, idx);
        const crossed = set.has(idx);
        const mine = game.marks.some((m) => m.p === p && m.row === row && m.idx === idx);

        // Alleen vakjes die nu echt aangekruist (of weer weggehaald) mogen worden zijn klikbaar.
        let addable = false;
        let need5Hit = false;
        let removable = false;
        if (interactive && !closedRow) {
          if (mine) removable = canRemove(p, row, idx);
          else if (!crossed) {
            const res = tryAdd(p, row, idx);
            addable = res.ok;
            need5Hit = !res.ok && res.code === 'need5'; // klikbaar, maar toont een melding
          }
        }
        const clickable = addable || removable;
        const blocked = !crossed && !addable && !need5Hit && idx <= effRight;
        const fresh = game.fresh.has(`${p}:${row}:${idx}`);

        const cls = ['qx-cell'];
        if (crossed) cls.push('is-crossed');
        if (mine) cls.push('is-turn');
        if (fresh) cls.push('is-new');
        if (blocked) cls.push('is-blocked');
        if (need5Hit) cls.push('is-need5-hit');
        if (addable) cls.push('is-valid');
        const state = crossed ? ', aangekruist' : blocked ? ', geblokkeerd' : addable ? ', mogelijk' : '';
        return `<button type="button" class="${cls.join(' ')}" data-action="cell"${clickable || need5Hit ? '' : ' disabled'}
                  data-p="${p}" data-row="${row}" data-idx="${idx}"
                  aria-label="${info.label} ${num}${state}">
                  <span class="qx-num">${num}</span>${crossed ? CROSS_SVG : ''}</button>`;
      }).join('');

      const lockCls = ['qx-lock'];
      if (closedRow) lockCls.push('is-closed');
      if (ownsLock) lockCls.push('is-owner', 'is-closed');
      if (closingNow) lockCls.push('is-slam');
      if (pendingClose) lockCls.push('is-pending');
      if (lockPendingMine) lockCls.push('is-turn-lock');
      const lockLabel = ownsLock ? 'Slotje aangekruist' : closedRow ? 'Rij gesloten' : 'Slotje';

      const rowCls = ['qx-row'];
      if (closedRow) rowCls.push(ownsLock ? 'is-owner-row' : 'is-closed-row');
      if (closingNow) rowCls.push('is-closing');
      return `
        <div class="${rowCls.join(' ')}"
             style="--band:${info.main}; --track:${info.track}; --cell:${info.light}; --num:${info.dark}">
          <i class="qx-arrow" aria-hidden="true"></i>
          <div class="qx-band">
            <div class="qx-track">${cells}</div>
            <span class="qx-link" aria-hidden="true"></span>
            <div class="${lockCls.join(' ')}" role="img" aria-label="${info.label}: ${lockLabel}">
              ${LOCK_SVG}${ownsLock ? CROSS_SVG : ''}
            </div>
            ${offLimit ? '<span class="qx-lockzone" aria-hidden="true"></span>' : ''}
          </div>
        </div>`;
    }).join('');

    // Puntentabel ("Kruisjes / Punten") zoals onderaan de echte kaart
    const markers = Array.from({ length: 12 }, (_, i) => `
      <span class="qx-marker"><span>${i + 1}×</span><span>${points(i + 1)}</span></span>`).join('');

    // −5-vakjes: het volgende vakje is voor de gooiende speler klikbaar ("niets aankruisen")
    const pendingFailMine = game.pendingFail && p === game.active;
    const pickable = interactive && p === game.active && !rollerHasMarks && pl.fails < MAX_FAILS;
    const failBoxes = Array.from({ length: MAX_FAILS }, (_, i) => {
      const hit = i < pl.fails;
      const pendingHere = pendingFailMine && i === pl.fails;
      const pick = pickable && i === pl.fails;
      const flash = hit && game.failFlash === p && i === pl.fails - 1;
      const isEnd = i === MAX_FAILS - 1;
      const cls = ['qx-fail'];
      if (hit) cls.push('is-hit');
      if (flash) cls.push('is-new');
      if (isEnd) cls.push('is-end');
      if (pendingHere) cls.push('is-turn');
      if (pick && !pendingHere) cls.push('is-pick');
      const label = pendingHere ? 'Mislukte worp gekozen (tik om ongedaan te maken)' : pick ? 'Kies −5: niets aankruisen' : `Mislukte worp ${i + 1}${hit ? ' (gebruikt)' : ''}`;
      return `<button type="button" class="${cls.join(' ')}"${pick ? ' data-action="fail"' : ' disabled'}
                aria-label="${label}"><span class="qx-fail-pen">−${FAIL_PENALTY}</span>${hit || pendingHere ? CROSS_SVG : ''}</button>`;
    }).join('');

    const total = (row) => `<span class="qx-tbox qx-tbox--${row}">${s.rows[row].pts}</span>`;

    return `
      <div class="qx-card-wrap" style="--pc:${pInfo.main}; --pc-ink:${pInfo.ink}">
        <div class="qx-card-tag">
          <span>${escapeHtml(pl.name)}</span>${game.phase !== 'over' && game.active === p ? '<small>🎲 gooit</small>' : ''}
        </div>
        <article class="qx-card${interactive ? '' : ' is-static'}" aria-label="Scorekaart van ${escapeHtml(pl.name)}">
          <div class="qx-sheet">
            <div class="qx-rows">
              ${rowsHtml}
              <span class="qx-minlabel" aria-hidden="true">Minstens ${MIN_TO_LOCK}</span>
            </div>
            <div class="qx-bottom">
              <div class="qx-upper">
                <div class="qx-markers">
                  <div class="qx-markers-label"><span>Kruisjes</span><span>Punten</span></div>
                  <div class="qx-markers-grid">${markers}</div>
                </div>
                <div class="qx-fails" aria-label="Mislukte worpen">
                  <span class="qx-fails-label">−${FAIL_PENALTY} per eigen mislukte worp</span>
                  <span class="qx-fail-boxes">${failBoxes}</span>
                </div>
              </div>
              <div class="qx-lower">
                <div class="qx-total">
                  <span class="qx-total-label">Totaal</span>
                  <div class="qx-total-line">
                    ${total('red')}<b>+</b>${total('yellow')}<b>+</b>${total('green')}<b>+</b>${total('blue')}<b>−</b>
                    <span class="qx-tbox qx-tbox--minus">${s.failPts}</span><b>=</b>
                    <span class="qx-tbox qx-tbox--sum">${s.total}</span>
                  </div>
                </div>
                <p class="qx-endnote">Einde van het spel bij een 4e mislukte worp (<span class="qx-endbox" aria-hidden="true"></span>) of als alle rijen gesloten zijn (4× 🔒).</p>
              </div>
            </div>
          </div>
        </article>
      </div>`;
  }

  // =================================================================
  // MELDINGEN
  // =================================================================

  function toast(message, kind = 'info', ms = 3000, wide = false) {
    clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.className = `qx-toast is-${kind}${wide ? ' is-wide' : ''}`;
    void els.toast.offsetWidth;
    els.toast.classList.add('show');
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
  }

  // =================================================================
  // CONFETTI
  // =================================================================

  function stopConfetti() {
    if (confettiRaf) cancelAnimationFrame(confettiRaf);
    confettiRaf = null;
    const c = els.confetti;
    if (c && c.getContext) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    c?.classList.remove('is-on');
  }

  function launchConfetti() {
    if (prefersReducedMotion()) return;
    const canvas = els.confetti;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    canvas.classList.add('is-on');

    const palette = [...ROW_KEYS.map((r) => ROW_INFO[r].main), '#FFFFFF', '#FFC107'];
    const pieces = Array.from({ length: 170 }, () => ({
      x: Math.random() * w,
      y: -20 - Math.random() * h * 0.6,
      vx: -1.5 + Math.random() * 3,
      vy: 2 + Math.random() * 3.5,
      size: 6 + Math.random() * 7,
      rot: Math.random() * Math.PI * 2,
      vr: -0.2 + Math.random() * 0.4,
      color: palette[Math.floor(Math.random() * palette.length)],
      sway: Math.random() * Math.PI * 2,
    }));

    const start = performance.now();
    const DURATION = 6500;
    const frame = (now) => {
      const t = now - start;
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      pieces.forEach((pc) => {
        pc.sway += 0.05;
        pc.x += pc.vx + Math.sin(pc.sway) * 0.8;
        pc.y += pc.vy;
        pc.rot += pc.vr;
        if (pc.y < h + 30) alive = true;
        ctx.save();
        ctx.translate(pc.x, pc.y);
        ctx.rotate(pc.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, (DURATION - t) / 1200));
        ctx.fillStyle = pc.color;
        ctx.fillRect(-pc.size / 2, -pc.size / 3, pc.size, pc.size * 0.6);
        ctx.restore();
      });
      if (alive && t < DURATION) {
        confettiRaf = requestAnimationFrame(frame);
      } else {
        stopConfetti();
      }
    };
    confettiRaf = requestAnimationFrame(frame);
  }

  // =================================================================
  // SCROLLEN
  // =================================================================

  /** Wat scrolt er: de pagina, of in volledig scherm het spelvlak zelf. */
  const scroller = () => (document.body.classList.contains('qx-fullscreen') ? app : document.scrollingElement);
  const headerHeight = () => {
    const nav = document.querySelector('.navbar');
    return nav && getComputedStyle(nav).display !== 'none' ? nav.offsetHeight : 0;
  };
  function fullyVisible(node) {
    const r = node.getBoundingClientRect();
    return r.top >= headerHeight() - 1 && r.bottom <= window.innerHeight + 1;
  }

  let scrollRun = 0;
  /** Vloeiend scrollen: rustig beginnen, rustig stoppen. Zelf scrollen breekt het af. */
  function glide(delta) {
    const box = scroller();
    const from = box.scrollTop;
    const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, from + delta));
    const id = (scrollRun += 1);
    if (Math.abs(to - from) < 2) return Promise.resolve();
    if (prefersReducedMotion()) { box.scrollTo({ top: to, behavior: 'instant' }); return Promise.resolve(); }
    const duration = Math.min(900, 380 + Math.abs(to - from) * 0.35);
    const stop = () => { scrollRun += 1; };
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    return new Promise((done) => {
      const t0 = performance.now();
      const step = (now) => {
        const f = Math.max(0, Math.min(1, (now - t0) / duration));
        const e = f < 0.5 ? 4 * f * f * f : 1 - ((-2 * f + 2) ** 3) / 2;
        if (id !== scrollRun) { done(); return; }
        box.scrollTo({ top: from + (to - from) * e, behavior: 'instant' });
        if (f < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
  }

  /** De speelhoogte: precies tussen de instellingenbalk en de dobbelstenen. */
  function scrollToPlay() {
    const anchor = els.dice.classList.contains('hidden') ? els.rolloff : els.dice;
    const bar = els.tools.getBoundingClientRect();
    const top = anchor.getBoundingClientRect().top;
    return glide((bar.bottom + top) / 2 - headerHeight());
  }

  /** Naar de vier rijen van de scorekaart, als die niet helemaal in beeld zijn. */
  function scrollToRows() {
    const rows = els.stage.querySelector('.qx-rows');
    if (!rows || fullyVisible(rows)) return;
    const r = rows.getBoundingClientRect();
    const top = headerHeight();
    glide(r.top - top - Math.max(8, (window.innerHeight - top - r.height) / 2));
  }

  // =================================================================
  // INSTELLINGENBALK EN VOLLEDIG SCHERM
  // =================================================================

  let focusMode = false;   // terugval voor o.a. iPhone, dat geen echt volledig scherm kent
  const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement) || focusMode;

  function syncTools() {
    const full = isFullscreen();
    document.body.classList.toggle('qx-fullscreen', full);
    const [sound, screen] = ['sound', 'fullscreen'].map((k) => els.tools.querySelector(`[data-tool="${k}"]`));
    sound.setAttribute('aria-pressed', String(prefs.sound));
    sound.textContent = prefs.sound ? '🔊 Geluid dobbelstenen' : '🔇 Geluid dobbelstenen';
    screen.setAttribute('aria-pressed', String(full));
    screen.textContent = full ? '⛶ Sluit volledig scherm' : '⛶ Volledig scherm';
  }

  async function toggleFullscreen() {
    const h = document.documentElement;
    if (isFullscreen()) {
      focusMode = false;
      try { if (document.fullscreenElement) await document.exitFullscreen(); else document.webkitExitFullscreen?.(); } catch { /* al dicht */ }
    } else {
      try { if (h.requestFullscreen) await h.requestFullscreen(); else if (h.webkitRequestFullscreen) h.webkitRequestFullscreen(); else focusMode = true; } catch { focusMode = true; }
    }
    onScreenChange();
  }

  function onScreenChange() {
    syncTools();
    app.scrollTop = 0;
    fitCard();
    requestAnimationFrame(redrawAllDice);
  }

  /**
   * Volledig scherm op een breed scherm: de scorekaart past altijd in zijn geheel in beeld, en
   * de linkerkolom (dobbelstenen, spelers, volgende ronde) staat met zijn midden precies op het
   * midden van de scorekaart.
   */
  function fitCard() {
    els.stage.style.maxWidth = '';
    els.dice.style.marginTop = '';
    if (!game || !document.body.classList.contains('qx-fullscreen') || !window.matchMedia('(min-width: 900px) and (orientation: landscape)').matches) return;
    const wrap = els.stage.firstElementChild;
    if (!wrap || els.stage.classList.contains('hidden') || game.phase === 'over') return;
    wrap.classList.remove('qx-swap-in');
    const room = window.innerHeight - (els.stage.getBoundingClientRect().top + app.scrollTop) - 12;
    for (let i = 0; i < 4 && wrap.offsetHeight > room; i += 1) {
      els.stage.style.maxWidth = `${Math.floor(wrap.offsetWidth * Math.max(0.8, room / wrap.offsetHeight))}px`;
    }
    if (els.dice.classList.contains('hidden')) return;
    const card = (wrap.querySelector('.qx-card') || wrap).getBoundingClientRect();
    const first = els.dice.getBoundingClientRect();
    const last = (els.after.classList.contains('hidden') ? els.tabs : els.after).getBoundingClientRect();
    const shift = (card.top + card.bottom) / 2 - (first.top + last.bottom) / 2;
    if (shift > 0) els.dice.style.marginTop = `${Math.round(shift)}px`;
  }

  els.tools.addEventListener('click', (e) => {
    const tool = e.target.closest('[data-tool]')?.dataset.tool;
    if (tool === 'fullscreen') toggleFullscreen();
    if (tool !== 'sound') return;
    prefs.sound = !prefs.sound;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* geen opslag */ }
    syncTools();
    if (prefs.sound) playDice(400);
  });
  document.addEventListener('fullscreenchange', onScreenChange);
  document.addEventListener('webkitfullscreenchange', onScreenChange);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && focusMode) { focusMode = false; onScreenChange(); } });
  window.addEventListener('resize', () => requestAnimationFrame(fitCard));
  syncTools();

  // =================================================================
  // GETALLEN INTIKKEN (2 t/m 12)
  // =================================================================
  // Een getal zet of wist dat getal in alle rijen van de getoonde kaart, slim:
  //   1e keer: alleen de gunstige rijen (weinig overgeslagen vakjes); is alles even (on)gunstig, dan alles
  //   nog eens: ook de rest
  //   staat alles al: dan gaat alles weer weg

  const GOOD_SKIP = 2;   // zoveel vakjes overslaan is altijd nog prima
  const indexOf = (row, num) => (ROW_INFO[row].asc ? num - 2 : 12 - num);

  async function typeNumber(num) {
    const p = game.selected;
    const marked = ROW_KEYS.filter((row) => game.marks.some((m) => m.p === p && m.row === row && m.idx === indexOf(row, num)));
    const options = ROW_KEYS.map((row) => {
      const idx = indexOf(row, num);
      const res = tryAdd(p, row, idx);
      if (!res.ok) return { row, idx, ok: false, code: res.code };
      const set = effSet(p, row);
      const right = set.size ? Math.max(...set) : -1;
      const skipped = idx - right - 1 - (res.cells.length - 1);   // vakjes die hierdoor verloren gaan
      return { row, idx, ok: true, cost: Math.max(0, skipped - (idx === LAST ? 3 : 0)) };
    });
    let add = options.filter((o) => o.ok);

    if (add.length) {
      if (!marked.length) {
        const best = Math.min(...add.map((o) => o.cost));
        add = add.filter((o) => o.cost <= Math.max(GOOD_SKIP, best + 2));
      }
      const fresh = [];
      add.forEach(({ row, idx }) => {
        const res = tryAdd(p, row, idx);
        if (!res.ok) return;
        res.cells.forEach((j) => {
          game.marks.push({ p, row, idx: j, ...(j === idx ? {} : { auto: num }) });
          fresh.push(`${p}:${row}:${j}`);
        });
      });
      if (p === game.active) game.pendingFail = false;
      game.fresh = new Set(fresh);
      render();
      return;
    }

    if (marked.length) {
      const gone = new Set(game.marks.filter((m) => m.p === p && marked.includes(m.row) && (m.idx === indexOf(m.row, num) || m.auto === num)));
      // een slot-kruisje dat zonder deze niet meer mag, gaat mee
      const rest = () => game.marks.filter((m) => m.p === p && !gone.has(m));
      while (!validMarks(p, rest()).ok) {
        const lock = rest().find((m) => m.idx === LAST);
        if (!lock) break;
        gone.add(lock);
      }
      game.busy = true;
      gone.forEach((m) => els.stage.querySelector(`.qx-cell[data-p="${p}"][data-row="${m.row}"][data-idx="${m.idx}"]`)?.classList.add('is-unmarking'));
      await wait(200);
      game.marks = game.marks.filter((m) => !gone.has(m));
      game.fresh = new Set();
      game.busy = false;
      render();
      return;
    }

    toast(options.some((o) => o.code === 'need5') ? `Minstens ${MIN_TO_LOCK} kruisjes nodig om deze rij te sluiten.` : `${num} kun je nu niet aankruisen.`, 'warn', 2200);
  }

  let firstDigit = null;   // de "1" van 10, 11 of 12
  let digitTimer = null;
  document.addEventListener('keydown', (event) => {
    if (!/^[0-9]$/.test(event.key) || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!game || game.phase !== 'play' || game.busy || game.finishing || !els.modal.classList.contains('hidden')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName || '')) return;
    event.preventDefault();
    clearTimeout(digitTimer);
    const key = Number(event.key);
    const teen = firstDigit === 1 && key <= 2;
    firstDigit = null;
    if (!teen && key === 1) {
      firstDigit = 1;
      digitTimer = setTimeout(() => { firstDigit = null; }, DIGIT_WAIT);
      scrollToRows();
      return;
    }
    const num = teen ? 10 + key : key;
    if (num < 2) return;
    scrollToRows();
    typeNumber(num);
  });

  // =================================================================
  // EVENTS
  // =================================================================

  app.addEventListener('click', (event) => {
    const t = event.target;

    const countBtn = t.closest('[data-count]');
    if (countBtn) {
      setup.count = Number(countBtn.dataset.count);
      renderSetup();
      return;
    }

    const swatch = t.closest('[data-swatch]');
    if (swatch) {
      chooseColor(Number(swatch.dataset.p), swatch.dataset.swatch);
      return;
    }

    if (t.closest('#qxStart')) {
      startGame();
      return;
    }

    const actionEl = t.closest('[data-action]');
    if (!actionEl || !game) return;
    switch (actionEl.dataset.action) {
      case 'roll': rollDice(); break;
      case 'next': requestNextRound(); break;
      case 'select': selectPlayer(Number(actionEl.dataset.p)); break;
      case 'cell': onCellClick(actionEl); break;
      case 'fail': onFailClick(); break;
      case 'goto-roller': selectPlayer(game.active); break;
      case 'again': startGame(); break;
      case 'new': backToSetup(); break;
      default: break;
    }
  });

  // Pijltjestoetsen links/rechts: naar de kaart van de speler links/rechts (aan het eind springt hij om)
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!game || game.phase === 'start' || game.busy) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!els.modal.classList.contains('hidden')) return;            // niet tijdens een popup
    const tag = (event.target && event.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const n = game.players.length;
    const step = event.key === 'ArrowRight' ? 1 : -1;
    event.preventDefault();
    selectPlayer((game.selected + step + n) % n);
  });

  app.addEventListener('input', (event) => {
    const input = event.target.closest('[data-name]');
    if (input) setup.names[Number(input.dataset.name)] = input.value;
  });

  renderSetup();
}
