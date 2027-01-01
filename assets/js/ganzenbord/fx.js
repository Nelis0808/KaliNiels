// =================================================================
// GANZENBORD — ANIMATIES
// ANIMATIONS[vaktype] speelt de verplaatsing of reactie van dat vak af.
// =================================================================
import { PROPS, gooseInner, INK } from './art.js';
import { icon } from './icons.js';
import { arm, ITEMS } from './poses.js';
import { VIEW } from './geometry.js';
import { sfx } from './sound.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms) => new Promise((r) => setTimeout(r, reduced() ? ms * 0.35 : ms));
const any = (a) => a[Math.floor(Math.random() * a.length)];
const ease = (f) => (f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2);

export function tween(ms, fn) {
  const dur = reduced() ? Math.min(ms, 120) : ms;
  return new Promise((done) => {
    const t0 = performance.now();
    const step = (now) => {
      const f = Math.min(1, (now - t0) / dur);
      fn(f);
      if (f < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
}

export function put(node, x, y) {
  node.dataset.x = x; node.dataset.y = y;
  node.style.left = `${x}px`; node.style.top = `${y}px`;
  node.style.zIndex = Math.round(y);
}
export const posOf = (node) => ({ x: Number(node.dataset.x), y: Number(node.dataset.y) });

/** Kijk naar links of rechts. */
const face = (node, dx) => node.classList.toggle('is-left', dx < 0);
/** Een punt net buiten beeld, aan de dichtstbijzijnde zijkant. */
function offscreen(board, x) {
  const v = board.visible();
  return x - v.left < v.right - x ? v.left - 220 : v.right + 220;
}

function prop(layer, html, x, y, cls = '') {
  const d = document.createElement('div');
  d.className = `gb-prop ${cls}`;
  d.innerHTML = html;
  put(d, x, y);
  d.style.zIndex = 2000;
  layer.append(d);
  return d;
}

export function say(node, text, ms = 1500) {
  const b = node.querySelector('.gb-say');
  if (!b) return;
  b.textContent = text;
  b.classList.add('is-on');
  clearTimeout(b._t);
  b._t = setTimeout(() => b.classList.remove('is-on'), ms);
}

/** Wolkjes, veren, spetters: deeltjes die uit een punt wegschieten. */
export function burst(layer, { x, y }, kind = 'dust', n = 12) {
  for (let i = 0; i < n; i += 1) {
    const d = prop(layer, '', x, y, `gb-bit gb-bit-${kind}`);
    const a = kind === 'dust' ? Math.PI + (i / (n - 1)) * Math.PI : (i / n) * Math.PI * 2;
    const r = 45 + Math.random() * 55;
    d.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r * (kind === 'dust' ? 0.5 : 1)}px)) scale(1.5) rotate(${Math.random() * 300}deg)`, opacity: 0 },
    ], { duration: 800 + Math.random() * 300, easing: 'ease-out', fill: 'forwards' }).onfinish = () => d.remove();
  }
}

/** Beweeg een gans met een boog van a naar b. */
export function fly(node, a, b, ms, { arc = 60, spin = 0, grow = 0 } = {}) {
  const art = node.querySelector('.gb-body');
  return tween(ms, (f) => {
    const e = ease(f);
    const up = Math.sin(f * Math.PI);
    node.dataset.lift = f < 1 ? arc * up : 0; // zodat de camera de gans in de lucht volgt
    put(node, a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e);
    node.style.zIndex = arc > 100 ? 3000 : Math.round(a.y + (b.y - a.y) * e);
    art.style.transform = f < 1 ? `translateY(${-arc * up}px) rotate(${spin * f}deg) scale(${1 + grow * up})` : '';
  });
}

export async function walk(node, points) {
  node.classList.add('is-walking');
  for (const [k, p] of points.entries()) {
    const a = posOf(node);
    if (Math.abs(p.x - a.x) > 3) node.classList.toggle('is-left', p.x < a.x);
    await fly(node, a, p, p.pool ? 650 : 300, { arc: 28 });
    sfx.step();
    if (p.pool && k < points.length - 1) { // te ver gegooid: even kijken en weer terug
      node.classList.remove('is-walking');
      say(node, any(['Oei, te ver!', 'Oeps, doorgeschoten!', 'Ho, te hard!', 'Rem! Rem!', 'Voorbij gewaggeld!']), 1100);
      await sleep(1000);
      node.classList.add('is-walking');
    }
  }
  node.classList.remove('is-walking');
}

/** Rustig naar de rand lopen, even door de knieën en het zwembad in duiken. */
export async function dive(token, fx, edge, spot) {
  token.classList.toggle('is-left', edge.x < posOf(token).x);
  token.classList.add('is-walking');
  await fly(token, posOf(token), edge, 1100, { arc: 6 });
  token.classList.remove('is-walking');
  token.classList.toggle('is-left', spot.x < edge.x);
  const body = token.querySelector('.gb-body');
  await sleep(300);
  await tween(450, (f) => { body.style.transform = `scale(${1 + 0.18 * Math.sin(f * Math.PI)}, ${1 - 0.25 * Math.sin(f * Math.PI)})`; });
  token.classList.add('is-flapping');
  sfx.boing();
  await fly(token, edge, spot, 800, { arc: 130, spin: spot.x < edge.x ? -30 : 30 });
  sfx.splash();
  burst(fx, { x: spot.x, y: spot.y - 6 }, 'water', 26);
  token.classList.remove('is-flapping');
}

/** Cartoonsterren die rond een duizelige kop draaien, met witte streepjes. */
async function dizzy(node, ms = 2200) {
  node.classList.add('is-dizzy');
  const halo = document.createElement('div');
  halo.className = 'gb-halo';
  halo.innerHTML = `${[0, 1, 2, 3, 4].map((i) => `<span style="--i:${i}">${PROPS.star()}</span>`).join('')}
    <svg viewBox="-50 -30 100 60" width="120"><g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M-46-4q10-20 34-20"/><path d="M46 4q-10 20-34 20"/><path d="M12-24q22 0 32 12"/><path d="M-12 24q-22 0-32-12"/></g></svg>`;
  node.append(halo);
  await sleep(ms);
  halo.remove();
  node.classList.remove('is-dizzy');
}

const FARMER = `<svg viewBox="0 0 90 130" width="96" height="139" overflow="visible" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
  <path d="M28 92l-5 28h13l6-22 6 22h13l-5-28z" fill="#33425e"/><path d="M14 118q8-6 24 0v9H20zM46 118q16-6 24 3l-4 6H46z" fill="#ffd23f"/>
  <path d="M22 50h40l6 46H18z" fill="#2f5fb0"/><path d="M28 50l14 16 14-16q-14 6-28 0z" fill="#e0433a"/>
  <circle cx="42" cy="34" r="17" fill="#f6c7a5"/><path d="M24 26q0-20 20-19t17 16l12 3q-2 6-14 3z" fill="#2b2f3a"/><circle cx="49" cy="32" r="2.5" fill="${INK}"/><circle cx="54" cy="40" r="4" fill="#f29a8e" stroke="none"/><path d="M45 45q7 5 12-1" fill="none"/>
  <path d="M84 118V14M72 6v10q0 8 12 8t12-8V6M84 6v18" fill="none" stroke="#4a4754" stroke-width="5"/><path d="M56 58q14 10 30 6" fill="none" stroke="#2f5fb0" stroke-width="12"/><circle cx="85" cy="63" r="7" fill="#f6c7a5"/></svg>`;
const JAWS = `<svg viewBox="0 0 34 26" width="36" height="28" overflow="visible" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"><path d="M0 2q18-4 32 8l-8 2-4-3-4 4-4-4-4 3-8-2z" fill="#e8702a"/><path d="M0 22q16 6 30-4l-8-1-4 3-4-4-4 4-4-3-6 0z" fill="#fff"/><circle cx="32" cy="10" r="4" fill="${INK}"/></svg>`;
const move = (a, b, f) => ({ x: a.x + (b.x - a.x) * ease(f), y: a.y + (b.y - a.y) * ease(f) });

const BACK = {
  async banaan({ token, fx, to }) {
    const a = posOf(token);
    const s = prop(fx, PROPS.banana(), a.x + 18, a.y + 6);
    sfx.slide();
    say(token, 'Oei oei oei!', 900);
    s.animate([{ transform: 'translate(-50%,-50%)' }, { transform: 'translate(90px,-120px) rotate(500deg)' }], { duration: 700, fill: 'forwards' });
    await fly(token, a, to, 1100, { arc: 90, spin: -720 });
    burst(fx, to);
    s.remove();
    token.classList.add('is-sit');
    await dizzy(token, 900);
    token.classList.remove('is-sit');
  },
  // de boer jaagt je met zijn hooivork achteruit
  async boer({ token, fx, to, board }) {
    await board.settled();
    const a = posOf(token);
    const dir = Math.sign(to.x - a.x) || -1; // vluchtrichting
    const farmer = prop(fx, FARMER, a.x - 260 * dir, a.y - 30);
    const turnFarmer = (d) => { farmer.firstElementChild.style.transform = `scaleX(${d})`; };
    turnFarmer(dir);
    await tween(900, (f) => put(farmer, a.x - (260 - 170 * ease(f)) * dir, a.y - 30 - Math.abs(Math.sin(f * 16)) * 8));
    say(token, 'Niet prikken!', 1400);
    sfx.gak();
    face(token, dir);
    token.classList.add('is-walking', 'is-flapping');
    await tween(1700, (f) => {
      const p = move(a, to, f);
      put(token, p.x, p.y - Math.abs(Math.sin(f * 24)) * 14);
      put(farmer, p.x - 90 * dir, p.y - 30 - Math.abs(Math.sin(f * 20)) * 10);
    });
    put(token, to.x, to.y);
    token.classList.remove('is-walking', 'is-flapping');
    turnFarmer(-dir);
    await tween(800, (f) => put(farmer, to.x - (90 + 700 * f) * dir, to.y - 30 - Math.abs(Math.sin(f * 14)) * 8));
    farmer.remove();
  },
  // eerst opladen, dan blaast de nies je naar achteren
  async nies({ token, fx, to }) {
    const a = posOf(token);
    const body = token.querySelector('.gb-body');
    say(token, 'Ha... haa...', 900);
    await tween(900, (f) => { body.style.transform = `rotate(${-22 * f}deg) scale(${1 + 0.15 * f})`; });
    say(token, 'TSJOE!', 900);
    sfx.boom();
    burst(fx, { x: a.x + (to.x < a.x ? 40 : -40), y: a.y - 40 }, 'smoke', 14);
    await fly(token, a, to, 1000, { arc: 110, spin: -360 });
    burst(fx, to);
  },
  // rustig teruglopen en onderweg zoeken
  async sok({ token, fx, to }) {
    const a = posOf(token);
    const sock = prop(fx, icon('sok', 46), to.x, to.y - 22);
    say(token, 'Waar is mijn sok?', 1400);
    token.classList.add('is-walking');
    for (let k = 1; k <= 4; k += 1) {
      face(token, k % 2 ? to.x - a.x : a.x - to.x); // links en rechts kijken
      await fly(token, posOf(token), { x: a.x + ((to.x - a.x) * k) / 4, y: a.y + ((to.y - a.y) * k) / 4 }, 480, { arc: 14 });
      sfx.step();
    }
    token.classList.remove('is-walking');
    say(token, 'Daar ben je!', 1200);
    await sleep(800);
    sock.remove();
  },
};

const FORWARD = {
  async trampoline({ token, fx, to }) {
    const a = posOf(token);
    const t = prop(fx, icon('trampoline', 110), a.x, a.y + 6);
    for (const height of [60, 110]) { sfx.boing(); await fly(token, a, a, 520, { arc: height }); }
    sfx.boing();
    say(token, 'Wieee!', 900);
    await fly(token, a, to, 1200, { arc: 240, spin: 360, grow: 0.25 });
    burst(fx, to);
    t.remove();
  },
  async wind({ token, fx, to }) {
    const a = posOf(token);
    say(token, 'Rugwind!', 900);
    face(token, to.x - a.x);
    token.classList.add('is-flapping');
    sfx.slide();
    const gusts = setInterval(() => burst(fx, { x: Number(token.dataset.x) - Math.sign(to.x - a.x) * 40, y: Number(token.dataset.y) - 50 }, 'feather', 3), 180);
    await fly(token, a, to, 1500, { arc: 110 });
    clearInterval(gusts);
    token.classList.remove('is-flapping');
    burst(fx, to);
  },
  // op het skateboard: het plankje rijdt onder de voeten mee
  async skateboard({ token, fx, to }) {
    const a = posOf(token);
    const board = prop(fx, icon('skateboard', 76), a.x, a.y + 4);
    face(token, to.x - a.x);
    say(token, 'Cowabunga!', 1200);
    sfx.slide();
    await tween(1500, (f) => {
      const p = move(a, to, f);
      const y = p.y - Math.sin(f * Math.PI) * 24;
      put(token, p.x, y - 6);
      put(board, p.x, y + 2);
    });
    put(token, to.x, to.y);
    board.remove();
    burst(fx, to);
  },
};

export const ANIMATIONS = {
  async gans({ token, fx }) {
    sfx.gak();
    say(token, any(['Joepie!', 'Wat een feest!', 'Jippie!', 'Ik vlieg!']), 1300);
    token.classList.add('is-flapping');
    burst(fx, posOf(token), 'feather', 10);
    await sleep(900);
    token.classList.remove('is-flapping');
  },
  async tegenwind({ token, fx }) {
    sfx.gak();
    say(token, any(['O jee!', 'Neeee!', 'Ach gossie!', 'Dat meen je niet!']), 1300);
    burst(fx, posOf(token), 'smoke', 8);
    await sleep(900);
  },
  vooruit: (ctx) => (FORWARD[ctx.art] || FORWARD.wind)(ctx),
  achteruit: (ctx) => (BACK[ctx.art] || BACK.banaan)(ctx),
  // de vos springt over het hek, pakt je in zijn bek, brengt je weg en springt weer terug
  async vos({ token, fx, to, board }) {
    await board.settled();
    const a = posOf(token);
    const dir = a.x < VIEW.w / 2 ? 1 : -1;                 // van het dichtstbijzijnde zijhek
    const fence = dir > 0 ? 10 : VIEW.w - 10;
    const outside = { x: fence - 210 * dir, y: a.y };
    const before = { x: fence - 90 * dir, y: a.y };
    const after = { x: fence + 120 * dir, y: a.y };
    const fox = prop(fx, PROPS.fox(), outside.x, outside.y, 'gb-run');
    const art = fox.querySelector('svg');
    const jaws = prop(fx, JAWS, outside.x, outside.y);
    jaws.style.visibility = 'hidden';
    const run = (from, dest, ms, each) => tween(ms, (f) => {
      const p = move(from, dest, f);
      const y = p.y - Math.abs(Math.sin(f * ms * 0.016)) * 14;
      put(fox, p.x, y);
      fox.style.zIndex = 2000;
      each?.(p.x, y, f);
    });
    const leap = (from, dest, d, each) => {
      sfx.boing();
      return tween(650, (f) => {
        const x = from.x + (dest.x - from.x) * f;
        const y = from.y + (dest.y - from.y) * f - Math.sin(f * Math.PI) * 140;
        put(fox, x, y);
        art.style.rotate = f < 1 ? `${(-24 + 48 * f) * d}deg` : '0deg'; // neus omhoog, dan omlaag
        each?.(x, y, f);
      }).then(() => burst(fx, dest));
    };
    const time = (p, q) => Math.max(400, Math.min(2000, Math.hypot(q.x - p.x, q.y - p.y) * 1.7));
    face(fox, dir);
    board.follow(() => posOf(fox));
    await run(outside, before, 450);
    await leap(before, after, dir);
    const near = { x: a.x - 62 * dir, y: a.y };
    await run(after, near, time(after, near));
    say(token, 'HELP! EEN VOS!', 1500);
    sfx.gak();
    burst(fx, a, 'feather', 22);
    const d = Math.sign(to.x - a.x) || -dir;
    face(fox, d);
    face(jaws, d);
    face(token, d);
    jaws.style.visibility = '';
    const body = token.querySelector('.gb-body');
    body.style.transformOrigin = d > 0 ? '46px 40px' : '28px 40px';
    token.classList.add('is-carried', 'is-flapping');
    board.follow(() => posOf(token));
    // de nek hangt precies tussen de kaken
    await run(a, to, 2000, (x, y, f) => {
      const mouth = { x: x + 71 * d, y: y - 3 };
      put(jaws, mouth.x - 6 * d, mouth.y);
      jaws.style.zIndex = 2003;
      put(token, mouth.x - 9 * d, mouth.y + 34);
      token.style.zIndex = 2002;
      body.style.transform = `rotate(${(-32 + Math.sin(f * 30) * 12) * d}deg)`;
    });
    jaws.remove();
    token.classList.remove('is-carried', 'is-flapping');
    body.style.transform = '';
    body.style.transformOrigin = '';
    put(token, to.x, to.y);
    burst(fx, to);
    // terug over hetzelfde hek
    const inside = { x: after.x, y: to.y };
    const over = { x: before.x, y: to.y };
    face(fox, -dir);
    board.follow(() => posOf(fox));
    await run(to, inside, time(to, inside));
    await leap(inside, over, -dir);
    await run(over, { x: outside.x, y: to.y }, 450);
    fox.remove();
    board.follow(() => posOf(token));
  },
  async wervelwind({ token, fx, to, board }) {
    await board.settled();
    const a = posOf(token);
    const from = offscreen(board, a.x);
    const t = prop(fx, PROPS.tornado(), from, a.y - 20, 'gb-tornado');
    sfx.slide();
    await tween(1200, (f) => put(t, from + (a.x - from) * ease(f), a.y - 20));
    say(token, 'Ik word dui-ze-lig!', 1500);
    await Promise.all([
      fly(token, a, to, 2100, { arc: 170, spin: 1800 }),
      tween(2100, (f) => put(t, a.x + (to.x - a.x) * ease(f) + Math.sin(f * 25) * 18, a.y - 20 + (to.y - a.y) * ease(f) - Math.sin(f * Math.PI) * 170)),
    ]);
    t.remove();
    burst(fx, to);
    await dizzy(token, 1500);
  },
  async ladder({ token, to }) {
    const a = posOf(token);
    say(token, to.y === a.y ? 'Klimmen!' : 'Hup, de ladder!', 900);
    token.classList.add('is-walking');
    for (let k = 1; k <= 6; k += 1) {
      await fly(token, posOf(token), { x: a.x + ((to.x - a.x) * k) / 6, y: a.y + ((to.y - a.y) * k) / 6 }, 190, { arc: 10 });
      sfx.step();
    }
    token.classList.remove('is-walking');
  },
  async vijver({ token, fx, to, board }) {
    sfx.splash();
    burst(fx, posOf(token), 'water', 18);
    token.style.visibility = 'hidden';
    await sleep(600);
    put(token, to.x, to.y);
    await board.settled();
    token.style.visibility = '';
    sfx.splash();
    burst(fx, to, 'water', 18);
    say(token, 'Blub! Waar ben ik?', 1300);
    await fly(token, to, to, 600, { arc: 90 });
  },
  async ufo({ token, fx, to, board }) {
    await board.settled();
    const a = posOf(token);
    const above = board.visible().top - 120;
    const u = prop(fx, icon('ufo', 150), a.x, above);
    sfx.slide();
    await tween(900, (f) => put(u, a.x, above + (a.y - 160 - above) * ease(f)));
    say(token, 'Ruimtewezens!', 900);
    const high = { x: a.x, y: a.y - 150 };
    await fly(token, a, high, 800, { arc: 0, spin: 360 });
    await Promise.all([
      fly(token, high, { x: to.x, y: to.y - 150 }, 1400, { arc: 120 }),
      tween(1400, (f) => put(u, a.x + (to.x - a.x) * ease(f), a.y - 160 + (to.y - a.y) * ease(f) - Math.sin(f * Math.PI) * 120)),
    ]);
    sfx.boing();
    await fly(token, { x: to.x, y: to.y - 150 }, to, 600, { arc: 0 });
    burst(fx, to);
    await board.settled();
    const gone = board.visible().top - 160;
    await tween(700, (f) => put(u, to.x, to.y - 160 + (gone - to.y + 160) * ease(f)));
    u.remove();
    await dizzy(token, 1000);
  },
  // de gans houdt zelf het touwtje van de ballon vast
  async balloon({ token, fx, to }) {
    const svg = token.querySelector('.gb-goose');
    svg.insertAdjacentHTML('beforeend', `<g class="gb-ride">${arm(token.dataset.feather, ITEMS.balloon)}</g>`);
    token.classList.add('is-signing');
    say(token, 'Wheee!', 900);
    sfx.boing();
    await fly(token, posOf(token), to, 2100, { arc: 190 });
    svg.querySelector('.gb-ride')?.remove();
    token.classList.remove('is-signing');
    burst(fx, to, 'feather', 10);
  },
  async magneet({ token, fx, to }) {
    const m = prop(fx, icon('magneet', 80), to.x, to.y - 110);
    say(token, 'Ik word getrokken!', 1200);
    token.classList.add('is-flapping');
    sfx.slide();
    await fly(token, posOf(token), to, 1200, { arc: 20, spin: -20 });
    token.classList.remove('is-flapping');
    m.remove();
  },
  async bots({ token, fx, to }) {
    const a = posOf(token);
    burst(fx, a, 'feather', 18);
    prop(fx, '<b>BOTS!</b>', a.x, a.y - 80, 'gb-boom').addEventListener('animationend', (e) => e.target.remove());
    sfx.gak();
    await fly(token, a, to, 1100, { arc: 170, spin: -720 });
    burst(fx, to);
    await dizzy(token, 800);
  },
  async storm({ token, fx, to }) {
    say(token, 'Oei!', 700);
    sfx.slide();
    await fly(token, posOf(token), to, 900, { arc: 70, spin: -360 });
    burst(fx, to);
  },
  async kanon({ token, fx, to, board }) {
    const a = posOf(token);
    const c = prop(fx, PROPS.cannon(), a.x - 40, a.y - 10, 'gb-cannon');
    const dir = to.x < a.x ? -1 : 1;
    c.style.setProperty('--dir', dir);
    await sleep(600);
    const mouth = { x: c.offsetLeft + 52 * dir, y: c.offsetTop - 30 };
    say(token, 'Hup... erin!', 800);
    await fly(token, a, mouth, 700, { arc: 130 });
    token.style.visibility = 'hidden';
    c.classList.add('is-charging');
    say(c, '', 0);
    await sleep(1100);
    c.classList.remove('is-charging');
    sfx.boom();
    prop(fx, '<b>BOEM!</b>', mouth.x, mouth.y - 60, 'gb-boom').addEventListener('animationend', (e) => e.target.remove());
    burst(fx, mouth, 'smoke', 24);
    c.classList.add('is-recoil');
    board.boost(0.75);
    put(token, mouth.x, mouth.y);
    token.style.visibility = '';
    token.classList.add('is-flapping');
    await fly(token, mouth, to, 1800, { arc: 330, spin: 720 * dir, grow: 0.6 });
    token.classList.remove('is-flapping');
    board.boost(1);
    sfx.boom();
    burst(fx, to, 'dust', 26);
    c.remove();
    token.classList.add('is-sit');
    await sleep(500);
    say(token, 'Waar... ben ik?', 1800);
    await dizzy(token, 2400);
    token.classList.remove('is-sit');
  },
};

// ---- zwembad ------------------------------------------------------
const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const zzz = `<g class="gb-zzz" font-size="20" font-weight="800" fill="#fff" stroke="${INK}" stroke-width=".8"><text x="96" y="18">z</text><text x="108" y="4">Z</text><text x="122" y="-12">Z</text></g>`;
// Volgorde = volgorde van binnenkomst
const ACTIVITIES = [
  { name: 'nipt van een cocktail', svg: `<path d="M94 58h30l-15 18z" fill="#ff6f91" ${S}/><path d="M109 76v14M100 90h18" ${S}/><path class="gb-sip" d="M106 66L98 36l-8 1" fill="none" stroke="#2fa84f" stroke-width="4"/><path d="M118 58a9 9 0 019-9z" fill="#ffd23f" ${S}/>` },
  { name: 'leest een boek', svg: `<g class="gb-page"><path d="M76 66l24 8 24-8v26l-24 8-24-8z" fill="#c8482b" ${S}/><path d="M80 66l20 7 20-7v22l-20 6-20-6z" fill="#fff" ${S}/><path d="M100 73v21M85 74l10 3M105 77l10-3M85 82l10 3M105 85l10-3" ${S} stroke-width="2"/></g>` },
  { name: 'ligt te bruinen', look: { glasses: 'sun' }, svg: `<g class="gb-sun"><circle cx="8" cy="4" r="13" fill="#ffd23f" ${S}/><path d="M8-17v-8M8 25v8M-13 4h-8M29 4h8M-7-11l-6-6M23 19l6 6M23-11l6-6M-7 19l-6 6" ${S}/></g>` },
  { name: 'doet een dutje', svg: zzz, asleep: true },
  { name: 'speelt met een strandbal', svg: `<g class="gb-bobby"><circle cx="114" cy="72" r="18" fill="#fff" ${S}/><path d="M114 54q-20 18 0 36 20-18 0-36z" fill="#e0433a" ${S}/></g>` },
  { name: 'likt een ijsje', svg: `<path d="M104 64l10 30 10-30z" fill="#e8b25c" ${S}/><circle cx="114" cy="56" r="13" fill="#ff8fd0" ${S}/><circle cx="114" cy="42" r="9" fill="#fff6dc" ${S}/>` },
  { name: 'luistert naar muziek', svg: `<path d="M58 28q0-24 20-24t18 22" fill="none" ${S} stroke-width="5"/><rect x="52" y="24" width="12" height="18" rx="5" fill="#e0433a" ${S}/><g class="gb-zzz" font-size="24" fill="${INK}"><text x="102" y="20">♪</text><text x="116" y="2">♫</text></g>` },
  { name: 'zit te vissen', svg: `<path d="M70 72L138 20" ${S}/><path class="gb-sip" d="M138 20v70" stroke="#fff" stroke-width="2"/><circle cx="138" cy="92" r="6" fill="#e0433a" ${S}/>` },
];

export function floater(player, index, scale) {
  const act = ACTIVITIES[index % ACTIVITIES.length];
  const look = { ...player.look, ...act.look };
  const d = document.createElement('div');
  d.className = `gb-floater${act.asleep ? ' is-asleep' : ''}`;
  d.title = `${player.name} ${index === 0 ? 'houdt de beker vast' : act.name}`;
  d.style.setProperty('--scale', scale);
  d.style.setProperty('--delay', `${-index * 0.7}s`);
  d.innerHTML = `<div class="gb-say"></div><svg width="120" viewBox="-20 -28 170 170" overflow="visible">
    <rect x="-8" y="90" width="128" height="32" rx="16" fill="${player.color}" ${S}/>
    <path d="M18 92v28M46 92v28M74 92v28" stroke="#fff" stroke-width="5" opacity=".55"/>
    <rect x="-16" y="80" width="30" height="28" rx="13" fill="#fff6dc" ${S}/>
    <g class="gb-seated" transform="translate(0 10)">${gooseInner(look, player.color)}${index === 0 ? arm(look.feather, ITEMS.cup) : ''}</g>${index === 0 ? '' : act.svg}
    <text x="56" y="140" text-anchor="middle" class="gb-floatname">${index + 1}. ${player.name.replace(/[<&>]/g, '')}</text></svg>`;
  return d;
}
