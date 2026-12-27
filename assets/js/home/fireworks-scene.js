// =================================================================
// VUURWERKSCÈNE
// Twee lagen: `back` voor vuurwerk (beelden vervagen, dus sporen),
// `front` voor alles wat scherp moet blijven (aftelcijfers, dier,
// letters van vuurwerk, aankleding). Rond de tekst, het dier en de
// knoppen wordt vuurwerk weggehouden.
// =================================================================

import { rand, pick, clamp, easeOut, light, streak, spark, updateSparks, glyphPoints, emojiStars, spread, drawRocket, smooth } from './fireworks-fx.js';
import { drawDecor, drawDragon } from './chinese-decor.js';
import { boom, whistle } from './fireworks-sound.js';

const PALETTE = {
  newyear: { bursts: ['#ff4d8d', '#ffd166', '#c77dff', '#5ee7ff', '#8dff7a', '#ff7b3d'], digits: ['#ffc14d', '#ff5ca8', '#4fd8ff'] },
  chinese: { bursts: ['#ff2d3d', '#ffc531', '#ff6a2b', '#ff3d7f', '#ffe27a'], digits: ['#ffc531', '#ff3341', '#ffc531'] },
};

const RISE = 1.2;    // eerst gaan de pijlen omhoog (= vlucht in de opname)
const STEP = 1.35;   // seconden per aftelcijfer
const FALL = 0.8;    // uiteenvallen van de 1
const END = RISE + STEP * 3 + FALL;
// Zo lang vóór de grote knal wordt niets meer in het midden afgestoken:
// een pijl (max. 1 s) plus een uitdovend hart (max. 2,2 s) is dan weg
// voordat de grote knal openbarst.
const MIDDLE_QUIET = 2.5;
const MAX_CANVAS_PIXELS = 2500000;
const HEART_MIN_LIGHT = 0.55; // een hartje achter tekst wordt gedimd, nooit gewist

export function createScene({ back, front, theme, animal, message, actions, launchPoints, onReveal }) {
  const bg = back.getContext('2d');
  const fg = front.getContext('2d');
  const colors = PALETTE[theme];
  const chinese = theme === 'chinese';
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let rockets = [];
  let sparks = [];       // losse vonken (begrensd door maxSparks)
  let heartSparks = [];  // de hartvorm zelf: nooit begrensd, anders half hart
  let trailSparks = [];  // staart van de pijlen: altijd zichtbaar
  let letterSparks = [];
  let events = [];
  let bursts = [];      // recente explosies, om ze te spreiden
  let time = 0;
  let last = performance.now();
  let frameId = 0;
  let creature = null;
  let revealed = null;  // moment waarop de tekst verschijnt
  let letters = [];
  let layoutKey = '';
  let nextAmbient = Infinity;
  let leftSide = true;  // explosies om en om links en rechts
  let middleClosesAt = Infinity; // vanaf dan blijft het midden vrij tot de tekst er is

  const at = (moment, run) => events.push({ moment, run });
  const maxSparks = () => Math.max(280, Math.min(520, Math.round((width * height) / 4000)));
  const addSpark = (particle) => {
    if (sparks.length < maxSparks()) sparks.push(particle);
  };

  function resize() {
    const box = front.getBoundingClientRect();
    width = box.width;
    height = box.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, width * height)));
    [back, front].forEach((c) => {
      c.width = Math.round(width * dpr);
      c.height = Math.round(height * dpr);
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    });
    layoutKey = '';
  }

  // --- Vrije plekken ---------------------------------------------
  const animalSize = () => Math.min(width * 0.68, height * 0.32);
  const relative = (el) => {
    const box = el.getBoundingClientRect();
    const origin = front.getBoundingClientRect();
    return { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height };
  };
  const grow = (z, m) => ({ x: z.x - m, y: z.y - m, w: z.w + m * 2, h: z.h + m * 2 });
  const textZones = () => [...message.children].map((el) => grow(relative(el), 12));
  const animalZone = () => {
    const s = animalSize();
    return { x: width / 2 - s / 2 - 8, y: height * 0.25 - s / 2 - 8, w: s + 16, h: s + 16 };
  };
  const buttonZones = () => [...actions.children].filter((b) => b.offsetWidth).map((el) => grow(relative(el), 6));
  // Ruimte voor de knoppen, ook zolang ze nog niet allemaal zichtbaar zijn
  const buttonStrip = () => {
    const w = Math.min(width, 440);
    return { x: (width - w) / 2, y: height - 76, w, h: 76 };
  };
  const zones = () => [...textZones(), ...buttonZones(), buttonStrip(), ...(animal ? [animalZone()] : [])];

  // Zorgt dat een hart van deze maat altijd helemaal in beeld valt
  const fitHeart = (x, y, size) => {
    const s = Math.max(12, Math.min(size, (width - 16) / 2.4, (height - 16) / 2.4));
    const within = (v, min, max) => Math.max(min, Math.min(max, v));
    return { x: within(x, s * 1.15 + 6, width - s * 1.15 - 6), y: within(y, s * 0.95 + 6, height - s * 1.2 - 6), size: s };
  };

  // Kies een plek waar het hele hartje in beeld past en niets bedekt.
  // Driekwart van de pogingen zit aan de zijkanten.
  function freeSpot(wanted) {
    const blocked = zones();
    leftSide = !leftSide;
    for (let size = wanted; size > 14; size *= 0.86) {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const margin = size * 1.08 + 4;
        if (margin * 2 >= width) break;
        const edge = rand(0, Math.max(1, width * 0.16));
        const middleOpen = revealed !== null || time < middleClosesAt;
        const x = !middleOpen || Math.random() < 0.75 ? (leftSide ? margin + edge : width - margin - edge) : rand(margin, width - margin);
        const y = rand(size * 0.85 + 8, height - size * 1.25 - 8);
        const box = { x: x - size * 1.08, y: y - size * 0.85, w: size * 2.16, h: size * 2.1 };
        const hits = blocked.some((z) => box.x < z.x + z.w && box.x + box.w > z.x && box.y < z.y + z.h && box.y + box.h > z.y);
        const crowded = bursts.some((b) => time - b.time < 1.4 && Math.hypot(b.x - x, b.y - y) < (b.size + size) * 0.8);
        if (!hits && !(crowded && attempt < 55)) return { x, y, size };
      }
    }
    return null;
  }

  // --- Explosies ---------------------------------------------------
  function heartBurst(atX, atY, wanted, color, big = false, silent = false) {
    const { x, y, size } = fitHeart(atX, atY, wanted);
    if (!silent) boom((x / width) * 2 - 1, big ? 1 : clamp(0.25 + size / 200));
    bursts.push({ x, y, size, time });
    bursts = bursts.filter((b) => time - b.time < 2);
    const tilt = rand(-0.18, 0.18);
    const drag = 2.6;
    const make = (px, py, scale, c, r, extra) => spark({
      x, y, color: c, r, drag, gravity: 34, crackle: true,
      vx: (px * Math.cos(tilt) - py * Math.sin(tilt)) * scale * drag * rand(0.96, 1.04),
      vy: (px * Math.sin(tilt) + py * Math.cos(tilt)) * scale * drag * rand(0.96, 1.04),
      decay: rand(0.45, 0.62), ...extra,
    });
    const count = big ? 130 : Math.round(34 + size * 0.45);
    const r = big ? 2.1 : Math.max(1.1, size / 60);
    for (let i = 0; i < count; i += 1) {
      const t = (i / count) * Math.PI * 2;
      const px = Math.sin(t) ** 3;
      const py = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
      heartSparks.push(make(px, py, size, color, r));
      if (i % 2 === 0) heartSparks.push(make(px, py, size * 0.62, big ? pick(colors.bursts) : '#fff0c2', r * 0.8));
    }
    for (let i = 0; i < count * 0.35; i += 1) { // losse vonken alle kanten op
      const a = rand(0, 7);
      const reach = size * rand(0.15, 1.25);
      addSpark(make(Math.cos(a), Math.sin(a), reach, Math.random() < 0.5 ? color : '#ffe7a3', 0.9, { decay: rand(0.6, 1.3), gravity: 70 }));
    }
  }

  function launch(from, to, onBurst, duration = rand(0.75, 1), body = null, silent = false) {
    const stopWhistle = silent ? () => {} : whistle((from.x / width) * 2 - 1, duration);
    rockets.push({ from, to, t: 0, duration, onBurst, body, stopWhistle, bend: body ? 0 : rand(-20, 20) });
  }

  // Pijl vanaf de onderrand, zo recht mogelijk onder zijn doel
  function sideRocket(wanted) {
    const spot = freeSpot(wanted);
    if (!spot) return;
    const color = pick(colors.bursts);
    launch({ x: spot.x + rand(-25, 25), y: height + 10 }, spot, (x, y) => heartBurst(x, y, spot.size, color));
  }

  // Pijl recht omhoog in het midden, alleen vóór de grote knal
  function middleRocket() {
    const size = Math.min(width, height) * rand(0.12, 0.18);
    const to = fitHeart(width / 2 + rand(-0.18, 0.18) * width, height * rand(0.25, 0.55), size);
    const color = pick(colors.bursts);
    launch({ x: to.x + rand(-20, 20), y: height + 10 }, to, (x, y) => heartBurst(x, y, to.size, color));
  }

  // --- Vuurwerkster ------------------------------------------------
  // Gekleurde gloed, witheet hart, hangende staart en knetterende vonkjes
  function drawStar(s, x, y, r, color, alpha) {
    if (alpha <= 0.02) return;
    const glint = Math.sin(time * s.rate + s.phase);
    const a = alpha * (0.72 + glint * 0.28);
    s.trail = s.trail || [];
    s.trail.push(x, y);
    if (s.trail.length > 12) s.trail.splice(0, 2);
    const t = s.trail;
    streak(fg, t[0], t[1], x, y, r * 0.8, color, a * 0.4);
    // staartje dat door de zwaartekracht naar beneden hangt
    const drop = r * s.tail;
    streak(fg, x, y, x + s.lean, y + drop, r * 0.75, color, a * 0.45);
    streak(fg, x + s.lean, y + drop, x + s.lean * 2.2, y + drop * 2.1, r * 0.4, color, a * 0.18);
    light(fg, x, y, r * (1 + glint * 0.18), color, a);
    light(fg, x, y, r * 0.42, '#ffffff', a * 0.85);
    if (Math.random() < 0.0012) light(fg, x + rand(-4, 4), y + rand(-4, 4), r * 1.9, '#ffffff', alpha);
    if (Math.random() < 0.0022 && alpha > 0.5) {
      addSpark(spark({ x, y, vx: rand(-14, 14), vy: rand(0, 24), color, r: 0.8, decay: rand(0.8, 1.5), gravity: 80, drag: 1.4 }));
    }
  }
  const starSeed = () => ({ phase: rand(0, 7), rate: rand(5, 13), tail: rand(2, 6), lean: rand(-1.5, 1.5), a: rand(0, 7), d: rand(0.3, 1), lag: rand(0, 0.16), jx: rand(-1, 1), jy: rand(-1, 1) });

  // --- Aftellen ----------------------------------------------------
  const COUNT = 150;
  const digitSize = () => Math.min(width * 0.75, height * 0.46);
  const shapes = ['3', '2', '1'].map((digit) => {
    const edge = glyphPoints(digit, { font: '700 220px Fraunces, Georgia, serif', width: 240, height: 240, step: 2, outline: true });
    const even = spread(edge, 7).sort((a, b) => Math.atan2(a.y - 120, a.x - 120) - Math.atan2(b.y - 120, b.x - 120));
    return Array.from({ length: COUNT }, (_, i) => {
      const p = even[Math.floor((i * even.length) / COUNT)];
      return { x: (p.x - 120) / 240, y: (p.y - 120) / 240 };
    });
  });
  const stars = Array.from({ length: COUNT }, starSeed);

  function drawCountdown() {
    const t = time - RISE;
    if (t < 0 || t > STEP * 3 + FALL) return;
    const index = Math.min(3, Math.floor(t / STEP));
    const local = t - index * STEP;
    const size = digitSize();
    const cx = width / 2;
    const cy = height * 0.47;
    const color = colors.digits[Math.min(index, 2)];
    fg.globalCompositeOperation = 'lighter';
    stars.forEach((s, i) => {
      let x;
      let y;
      let alpha = 1;
      if (index < 3) {
        const k = easeOut((local - s.lag) / 0.65);
        const from = index === 0 ? { x: 0, y: 0 } : shapes[index - 1][i];
        const to = shapes[index][i];
        const puff = Math.sin(k * Math.PI) * (index === 0 ? 0.05 : 0.13) * s.d;
        x = cx + (from.x + (to.x - from.x) * k + Math.cos(s.a) * puff) * size + s.jx * 1.8;
        y = cy + (from.y + (to.y - from.y) * k + Math.sin(s.a) * puff) * size + s.jy * 1.8 + local * local * 3; // licht uitzakken
        if (index === 0) alpha = clamp(local * 4);
      } else {
        const out = easeOut(local / FALL) * s.d * 0.45;
        x = cx + (shapes[2][i].x + Math.cos(s.a) * out) * size;
        y = cy + (shapes[2][i].y + Math.sin(s.a) * out) * size + local * local * 110;
        alpha = clamp(1 - local / FALL);
      }
      drawStar(s, x, y, Math.max(1.6, size / 150), color, alpha);
    });
    fg.globalCompositeOperation = 'source-over';
    fg.globalAlpha = 1;
  }

  // --- Het dier ----------------------------------------------------
  function summonAnimal(x, y) {
    boom(0, 0.9);
    creature = { born: time, dots: emojiStars(animal).map((p) => ({ ...p, ...starSeed() })) };
    // de ontploffende schil: losse vonken die voorbij de vorm schieten
    for (let i = 0; i < 70; i += 1) {
      const a = rand(0, 7);
      const speed = animalSize() * rand(0.8, 1.9);
      addSpark(spark({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, color: pick(colors.bursts), drag: 2.6, decay: rand(0.8, 1.4), crackle: true }));
    }
  }

  function drawAnimal() {
    if (!creature) return;
    const age = time - creature.born;
    const size = animalSize();
    const scale = 1 + Math.sin(time * 1.6) * 0.015;
    const cx = width / 2;
    const cy = height * 0.25 + Math.sin(time * 1.3) * 6;
    const r = Math.max(1.1, size / 170);
    fg.globalCompositeOperation = 'lighter';
    creature.dots.forEach((d) => {
      const k = easeOut((age - d.lag) / 1.3);
      const x = cx + d.x * size * scale * k + d.jx * 0.8;
      const y = cy + d.y * size * scale * k + d.jy * 0.8;
      // een trage glinstering trekt steeds over het dier
      const wave = Math.max(0, Math.sin(time * 1.8 - (d.x + d.y) * 7)) ** 8;
      drawStar({ ...d, tail: d.tail * 0.6, trail: (d.history = d.history || []) }, x, y, r * (1 + wave * 0.5), d.color, clamp(age * 3) * (0.82 + wave * 0.18));
    });
    fg.globalCompositeOperation = 'source-over';
    fg.globalAlpha = 1;
  }

  // --- Jaartal, dier en <3 van vuurwerk ----------------------------
  function buildLetters() {
    const key = [...message.querySelectorAll('.fw-spark')].map((el) => Object.values(relative(el)).map(Math.round).join()).join('|');
    if (key === layoutKey) return;
    layoutKey = key;
    letters = [...message.querySelectorAll('.fw-spark')].map((el) => {
      const box = relative(el);
      // Jaartal/dier precies midden tussen de regel erboven en eronder
      if (el.classList.contains('fw-spark-big') && el.previousElementSibling && el.nextElementSibling) {
        const above = relative(el.previousElementSibling);
        const below = relative(el.nextElementSibling);
        box.y = (above.y + above.h / 2 + below.y + below.h / 2) / 2 - box.h / 2;
      }
      const style = getComputedStyle(el);
      const pad = 8;
      const points = glyphPoints(el.textContent, {
        font: `700 ${style.fontSize} ${style.fontFamily}`, width: box.w + pad * 2, height: box.h + pad * 2, step: 3, outline: true,
      });
      return {
        color: el.dataset.color,
        dots: points.map((p) => ({ x: box.x - pad + p.x, y: box.y - pad + p.y, phase: rand(0, 7), a: rand(0, 7), d: rand(20, 110) })),
      };
    });
  }

  function drawLetters(dt) {
    if (revealed === null) return;
    buildLetters();
    const k = easeOut((time - revealed) / 1.1);
    fg.globalCompositeOperation = 'lighter';
    letters.forEach(({ color, dots }) => {
      dots.forEach((d) => {
        // eerst uit de explosie aanvliegen, daarna blijven knetteren
        const x = d.x + Math.cos(d.a) * d.d * (1 - k);
        const y = d.y + Math.sin(d.a) * d.d * (1 - k);
        light(fg, x, y, 1.35, color, (0.72 + Math.sin(time * 9 + d.phase) * 0.22) * k);
        if (Math.random() < 0.012) {
          letterSparks.push(spark({ x, y, vx: rand(-22, 22), vy: rand(-28, 10), color, r: 0.8, decay: rand(1.6, 3), drag: 3, gravity: 50 }));
        }
        if (Math.random() < 0.0016) light(fg, x, y, 3, '#ffffff', k);
      });
    });
    letterSparks = updateSparks(fg, letterSparks, dt);
    fg.globalCompositeOperation = 'source-over';
    fg.globalAlpha = 1;
  }

  // Vonken dimmen zacht rond tekst, dier en knoppen (geen harde randen)
  function clearance() {
    const rects = buttonZones().map((z) => [z, 1]);
    if (revealed !== null) {
      const strength = clamp((time - revealed) / 0.8);
      textZones().forEach((z) => rects.push([z, strength]));
    }
    const animalStrength = creature ? clamp((time - creature.born) / 0.5) : 0;
    const a = animalZone();
    return (x, y) => {
      let v = 1;
      rects.forEach(([z, strength]) => {
        const d = Math.hypot(Math.max(z.x - x, 0, x - z.x - z.w), Math.max(z.y - y, 0, y - z.y - z.h));
        v = Math.min(v, 1 - strength * (1 - clamp(d / 36)));
      });
      if (animalStrength) {
        const d = Math.hypot(x - a.x - a.w / 2, y - a.y - a.h / 2) - a.w / 2;
        v = Math.min(v, 1 - animalStrength * (1 - clamp(d / 40)));
      }
      return v;
    };
  }

  // --- Lus ---------------------------------------------------------
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;

    events.filter((e) => e.moment <= time).forEach((e) => e.run());
    events = events.filter((e) => e.moment > time);
    if (time >= nextAmbient) {
      sideRocket(Math.min(width, height) * rand(0.09, 0.15));
      nextAmbient = time + rand(1.1, 2.2);
    }

    bg.globalCompositeOperation = 'source-over';
    bg.clearRect(0, 0, width, height);
    bg.globalCompositeOperation = 'lighter';
    const visible = clearance();

    // Gloeiende deeltjes die met de nachtlucht omhoog waaien
    if (time > 0.3 && time < 2.2) {
      for (let i = 0; i < 1; i += 1) {
        addSpark(spark({ x: rand(0, width), y: height - rand(0, 120), vx: rand(-25, 25), vy: rand(-height * 0.35, -height * 0.1), color: pick(colors.digits), r: rand(0.6, 1.3), gravity: -20, drag: 1, decay: rand(0.6, 1) }));
      }
    }

    const bodies = [];
    rockets = rockets.filter((r) => {
      r.t += dt / r.duration;
      // De klaarliggende pijlen komen rustig op gang, de rest schiet weg
      const k = r.body ? smooth(r.t) * 0.55 + clamp(r.t) ** 2 * 0.45 : 1 - (1 - clamp(r.t)) ** 2;
      const x = r.from.x + (r.to.x - r.from.x) * k + Math.sin(k * Math.PI) * r.bend;
      const y = r.from.y + (r.to.y - r.from.y) * k;
      if (r.body) {
        bodies.push({ ...r.body, x, base: y, alpha: clamp((1 - r.t) / 0.25), thrust: clamp(r.t * 3) });
      } else {
        // Heldere kop met kort spoor, ook zichtbaar achter de tekst
        r.path = r.path || [];
        r.path.push(x, y);
        if (r.path.length > 16) r.path.splice(0, 2);
        streak(bg, r.path[0], r.path[1], x, y, 2.6, '#ffc46b', 0.85);
        light(bg, x, y, 3, '#fff3d0', 1);
      }
      if (!r.body || r.t > 0.05) {
        trailSparks.push(spark({ x, y: y + (r.body ? 6 : 0), vx: rand(-22, 22), vy: rand(30, 100), color: '#ff9d3c', r: rand(0.7, 1.3), decay: rand(1.3, 2.4), gravity: 90 }));
      }
      if (r.t < 1) return true;
      r.stopWhistle();
      r.onBurst(x, y);
      return false;
    });

    sparks = updateSparks(bg, sparks, dt, visible);
    heartSparks = updateSparks(bg, heartSparks, dt, (x, y) => Math.max(HEART_MIN_LIGHT, visible(x, y)));
    trailSparks = updateSparks(bg, trailSparks, dt);
    bg.globalAlpha = 1;

    fg.clearRect(0, 0, width, height);
    bodies.forEach((b) => {
      fg.globalAlpha = b.alpha;
      drawRocket(fg, b);
      light(fg, b.x, b.base + 10, 7 * b.thrust, '#ff8a1f', b.alpha * b.thrust);
      light(fg, b.x, b.base + 6, 3.5 * b.thrust, '#fff3c4', b.alpha * b.thrust);
      fg.globalAlpha = 1;
    });
    if (chinese) {
      drawDecor(fg, width, height, time, { alpha: clamp((time - 1.6) / 1.2), crackerAlpha: clamp((END + 2 - time) / 1) });
      drawDragon(fg, width, height, time, (time - 1.7) / (END - 0.6));
    }
    drawCountdown();
    drawAnimal();
    drawLetters(dt);
    frameId = requestAnimationFrame(frame);
  }

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(front);

  // --- Regie -------------------------------------------------------
  // 1. de pijlen uit de onderbalk gaan omhoog
  launchPoints.forEach((body, i) => {
    const side = [0.1, 0.5, 0.9][i];
    const to = { x: width * side, y: height * (i === 1 ? 0.47 : 0.34) };
    launch({ x: body.x, y: body.base }, to, (x, y) => {
      if (i === 1) boom(0, 0.8); // uit deze pijl ontstaat de 3
      else heartBurst(x, y, Math.min(width * 0.085, 60), pick(colors.bursts), false, true);
    }, RISE + (i === 1 ? 0 : i * 0.08 - 0.08), body, i !== 1); // samen klinken als één vuurpijl
  });

  // 2. na het aftellen: hartjes rondom, vooral aan de zijkanten
  let when = END - 0.4;
  for (let i = 0; i < 10; i += 1) {
    at(when + i * 0.3, () => sideRocket(Math.min(width, height) * rand(0.11, 0.2)));
  }
  when += 4.2;
  // in het midden: vanaf het einde van het aftellen tot de stille periode
  middleClosesAt = when - MIDDLE_QUIET;
  for (let t = END - 0.35; t <= middleClosesAt; t += 0.55) at(t, middleRocket);

  // 3. eventueel het dier
  if (animal) {
    at(when, () => launch({ x: width / 2, y: height + 10 }, { x: width / 2, y: height * 0.25 }, summonAnimal, 0.9));
    when += 2.4;
  }

  // 4. de grote knal op de plek van de tekst, daarna de tekst
  at(when, () => {
    const boxes = [...message.children].map(relative);
    const top = Math.min(...boxes.map((b) => b.y));
    const bottom = Math.max(...boxes.map((b) => b.y + b.h));
    const target = { x: width / 2, y: (top + bottom) / 2 };
    let size = Math.min(width * 0.46, height * 0.3);
    if (animal) size = Math.min(size, (target.y - animalZone().y - animalZone().h) * 1.4 + 40);
    const fit = fitHeart(target.x, target.y - size * 0.1, Math.max(60, size));
    size = fit.size;
    target.y = fit.y + size * 0.1;
    launch({ x: width / 2, y: height + 10 }, target, (x, y) => {
      heartBurst(x, y - size * 0.1, size, pick(colors.bursts), true);
      at(time + 0.55, () => {
        revealed = time;
        onReveal();
        if (!calm) nextAmbient = time + 1.2;
      });
    }, 0.9);
  });

  frameId = requestAnimationFrame(frame);

  return {
    destroy() {
      cancelAnimationFrame(frameId);
      rockets.forEach((r) => r.stopWhistle());
      observer.disconnect();
    },
  };
}
