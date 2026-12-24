// =================================================================
// VUURWERKSCÈNE
// Twee lagen: `back` voor vuurwerk (beelden vervagen, dus sporen),
// `front` voor alles wat scherp moet blijven (aftelcijfers, dier,
// letters van vuurwerk, aankleding). Rond de tekst, het dier en de
// knoppen wordt vuurwerk weggehouden.
// =================================================================

import { rand, pick, clamp, easeOut, light, streak, spark, updateSparks, glyphPoints } from './fireworks-fx.js';
import { drawDecor, drawDragon } from './chinese-decor.js';
import { boom, whistle } from './fireworks-sound.js';

const PALETTE = {
  newyear: { bursts: ['#ff4d8d', '#ffd166', '#c77dff', '#5ee7ff', '#8dff7a', '#ff7b3d'], digits: ['#ffc14d', '#ff5ca8', '#4fd8ff'] },
  chinese: { bursts: ['#ff2d3d', '#ffc531', '#ff6a2b', '#ff3d7f', '#ffe27a'], digits: ['#ffc531', '#ff3341', '#ffc531'] },
};

const RISE = 1.0;    // eerst gaan de pijlen omhoog
const STEP = 1.35;   // seconden per aftelcijfer
const FALL = 0.8;    // uiteenvallen van de 1
const END = RISE + STEP * 3 + FALL;

export function createScene({ back, front, theme, animal, message, actions, launchPoints, onReveal }) {
  const bg = back.getContext('2d');
  const fg = front.getContext('2d');
  const colors = PALETTE[theme];
  const chinese = theme === 'chinese';
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width = 0;
  let height = 0;
  let rockets = [];
  let sparks = [];
  let letterSparks = [];
  let flashes = [];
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

  const at = (moment, run) => events.push({ moment, run });

  function resize() {
    const box = front.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = box.width;
    height = box.height;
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
  const zones = () => [...textZones(), ...buttonZones(), ...(animal ? [animalZone()] : [])];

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
        const x = Math.random() < 0.75 ? (leftSide ? margin + edge : width - margin - edge) : rand(margin, width - margin);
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
  function heartBurst(x, y, size, color, big = false) {
    boom();
    flashes.push({ x, y, r: size * 1.5, color, life: 1 });
    bursts.push({ x, y, size, time });
    bursts = bursts.filter((b) => time - b.time < 2);
    const tilt = rand(-0.18, 0.18);
    const drag = 2.6;
    const add = (px, py, scale, c, r, extra) => sparks.push(spark({
      x, y, color: c, r, drag, gravity: 34, crackle: true,
      vx: (px * Math.cos(tilt) - py * Math.sin(tilt)) * scale * drag * rand(0.96, 1.04),
      vy: (px * Math.sin(tilt) + py * Math.cos(tilt)) * scale * drag * rand(0.96, 1.04),
      decay: rand(0.45, 0.62), ...extra,
    }));
    const count = big ? 170 : Math.round(50 + size * 0.5);
    const r = big ? 2.3 : Math.max(1.1, size / 55);
    for (let i = 0; i < count; i += 1) {
      const t = (i / count) * Math.PI * 2;
      const px = Math.sin(t) ** 3;
      const py = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
      add(px, py, size, color, r);
      if (i % 2 === 0) add(px, py, size * 0.62, big ? pick(colors.bursts) : '#fff0c2', r * 0.8);
    }
    for (let i = 0; i < count * 0.6; i += 1) { // losse vonken alle kanten op
      const a = rand(0, 7);
      const reach = size * rand(0.15, 1.25);
      add(Math.cos(a), Math.sin(a), reach, Math.random() < 0.5 ? color : '#ffe7a3', 0.9, { decay: rand(0.6, 1.3), gravity: 70 });
    }
  }

  function launch(from, to, onBurst, duration = rand(0.75, 1)) {
    whistle();
    rockets.push({ from, to, t: 0, duration, onBurst, bend: rand(-20, 20), px: from.x, py: from.y });
  }

  // Pijl vanaf de onderrand, zo recht mogelijk onder zijn doel
  function sideRocket(wanted) {
    const spot = freeSpot(wanted);
    if (!spot) return;
    const color = pick(colors.bursts);
    launch({ x: spot.x + rand(-25, 25), y: height + 10 }, spot, (x, y) => heartBurst(x, y, spot.size, color));
  }

  // --- Aftellen ----------------------------------------------------
  const COUNT = 460;
  const digitSize = () => Math.min(width * 0.75, height * 0.46);
  const shapes = ['3', '2', '1'].map((digit) => {
    const options = { font: '700 220px Fraunces, Georgia, serif', width: 240, height: 240 };
    const edge = glyphPoints(digit, { ...options, step: 3, outline: true });
    const fill = glyphPoints(digit, { ...options, step: 8 });
    const all = [...edge, ...fill].sort((a, b) => Math.atan2(a.y - 120, a.x - 120) - Math.atan2(b.y - 120, b.x - 120));
    return Array.from({ length: COUNT }, (_, i) => {
      const p = all[Math.floor((i * all.length) / COUNT)];
      return { x: (p.x - 120) / 240 + rand(-0.006, 0.006), y: (p.y - 120) / 240 + rand(-0.006, 0.006) };
    });
  });
  const seeds = Array.from({ length: COUNT }, () => ({ a: rand(0, 7), d: rand(0.3, 1), lag: rand(0, 0.18), phase: rand(0, 7), x: null, y: null }));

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
    seeds.forEach((s) => {
      const i = seeds.indexOf(s);
      let x;
      let y;
      let alpha = 1;
      if (index < 3) {
        const k = easeOut((local - s.lag) / 0.65);
        const from = index === 0 ? { x: 0, y: 0 } : shapes[index - 1][i];
        const to = shapes[index][i];
        // halverwege even naar buiten: als een nieuwe kleine explosie
        const puff = Math.sin(k * Math.PI) * (index === 0 ? 0.05 : 0.13) * s.d;
        x = cx + (from.x + (to.x - from.x) * k + Math.cos(s.a) * puff) * size;
        y = cy + (from.y + (to.y - from.y) * k + Math.sin(s.a) * puff) * size + Math.sin(time * 7 + s.phase) * 0.7;
        if (index === 0) alpha = clamp(local * 4);
      } else {
        const out = easeOut(local / FALL) * s.d * 0.45;
        x = cx + (shapes[2][i].x + Math.cos(s.a) * out) * size;
        y = cy + (shapes[2][i].y + Math.sin(s.a) * out) * size + local * local * 90;
        alpha = clamp(1 - local / FALL);
      }
      const flicker = rand(0.55, 1);
      if (s.x !== null) streak(fg, s.x, s.y, x, y, 1.4, color, alpha * 0.55);
      light(fg, x, y, i % 9 === 0 ? 2.4 : 1.25, i % 9 === 0 ? '#ffffff' : color, alpha * flicker * 0.85);
      if (Math.random() < 0.006 && alpha > 0.5) sparks.push(spark({ x, y, vx: rand(-30, 30), vy: rand(-10, 30), color, r: 1, decay: rand(0.9, 1.6), gravity: 110 }));
      s.x = x;
      s.y = y;
    });
    fg.globalCompositeOperation = 'source-over';
    fg.globalAlpha = 1;
  }

  // --- Het dier ----------------------------------------------------
  function summonAnimal(x, y) {
    boom();
    flashes.push({ x, y, r: animalSize(), color: '#ffc531', life: 1 });
    const points = glyphPoints(animal, {
      font: '190px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif', width: 240, height: 240, step: 5,
    });
    creature = {
      born: time,
      dots: points.map((p) => {
        // Donker iets optillen en heel licht iets temperen: zo blijft het dier leesbaar
        const top = Math.max(...p.rgb, 1);
        const lift = Math.max(0, 95 - top);
        const scale = top > 225 ? 225 / top : 1;
        return { x: p.x / 240 - 0.5, y: p.y / 240 - 0.5, color: `rgb(${p.rgb.map((v) => Math.round(v * scale + lift)).join(',')})`, phase: rand(0, 7) };
      }),
    };
  }

  function drawAnimal() {
    if (!creature) return;
    const k = easeOut((time - creature.born) / 1.4);
    const size = animalSize();
    const scale = 1 + Math.sin(time * 1.6) * 0.015;
    const cx = width / 2;
    const cy = height * 0.25 + Math.sin(time * 1.3) * 6;
    const radius = (size * 5) / 240 * 0.43; // net kleiner dan de tussenruimte
    creature.dots.forEach((d) => {
      // Geen optellend licht: dan blijven de eigen kleuren zichtbaar
      fg.globalAlpha = 0.9 + Math.sin(time * 3 + d.phase) * 0.1;
      fg.fillStyle = d.color;
      fg.beginPath();
      fg.arc(cx + d.x * size * scale * k, cy + d.y * size * scale * k, radius, 0, 7);
      fg.fill();
    });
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

  // Haal vuurwerk weg achter tekst, dier en knoppen
  function keepClear() {
    const lists = [[buttonZones(), 1]];
    if (revealed !== null) lists.push([textZones(), clamp((time - revealed - 0.2) / 0.8)]);
    bg.save();
    bg.globalCompositeOperation = 'destination-out';
    bg.shadowColor = '#000';
    bg.shadowBlur = 40;
    bg.fillStyle = '#000';
    lists.forEach(([list, strength]) => {
      bg.globalAlpha = strength;
      list.forEach((z) => {
        bg.beginPath();
        bg.roundRect(z.x, z.y, z.w, z.h, 16);
        bg.fill();
      });
    });
    // Rond het dier een ronde, zachte uitsparing (geen zichtbaar vierkant)
    if (creature) {
      const z = animalZone();
      const x = z.x + z.w / 2;
      const y = z.y + z.h / 2;
      const hole = bg.createRadialGradient(x, y, z.w * 0.45, x, y, z.w * 0.8);
      hole.addColorStop(0, '#000');
      hole.addColorStop(1, 'rgba(0,0,0,0)');
      bg.shadowBlur = 0;
      bg.globalAlpha = clamp((time - creature.born) / 0.5);
      bg.fillStyle = hole;
      bg.fillRect(x - z.w * 0.8, y - z.w * 0.8, z.w * 1.6, z.w * 1.6);
    }
    bg.restore();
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

    bg.globalCompositeOperation = 'destination-out';
    bg.globalAlpha = 1;
    bg.fillStyle = 'rgba(0,0,0,.24)';
    bg.fillRect(0, 0, width, height);
    bg.globalCompositeOperation = 'lighter';

    // Gloeiende deeltjes die met de nachtlucht omhoog waaien
    if (time < 1.8) {
      for (let i = 0; i < 2; i += 1) {
        sparks.push(spark({ x: rand(0, width), y: height - rand(0, 120), vx: rand(-25, 25), vy: rand(-height * 0.35, -height * 0.1), color: pick(colors.digits), r: rand(0.6, 1.3), gravity: -20, drag: 1, decay: rand(0.6, 1) }));
      }
    }

    flashes = flashes.filter((f) => {
      light(bg, f.x, f.y, f.r * (1.2 - f.life * 0.6), f.color, f.life * f.life * 0.22);
      f.life -= dt * 3.2;
      return f.life > 0;
    });

    rockets = rockets.filter((r) => {
      r.t += dt / r.duration;
      const k = 1 - (1 - clamp(r.t)) ** 2;
      const x = r.from.x + (r.to.x - r.from.x) * k + Math.sin(k * Math.PI) * r.bend;
      const y = r.from.y + (r.to.y - r.from.y) * k;
      streak(bg, r.px, r.py, x, y, 2.6, '#ffd9a0', 0.9);
      light(bg, x, y, 2.6, '#fff3d0', 1);
      sparks.push(spark({ x, y, vx: rand(-22, 22), vy: rand(10, 70), color: '#ff9d3c', r: rand(0.5, 1), decay: rand(1.4, 2.6), gravity: 90 }));
      r.px = x;
      r.py = y;
      if (r.t < 1) return true;
      r.onBurst(x, y);
      return false;
    });

    sparks = updateSparks(bg, sparks, dt);
    keepClear();
    bg.globalAlpha = 1;

    fg.clearRect(0, 0, width, height);
    if (chinese) {
      drawDecor(fg, width, height, time, { alpha: clamp((time - 0.6) / 1.2), crackerAlpha: clamp((END + 2 - time) / 1) });
      drawDragon(fg, width, height, time, (time - 0.7) / (END + 0.4));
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
  launchPoints.forEach((from, i) => {
    const side = i === 1 ? 0.5 : i === 0 ? 0.1 : 0.9;
    const to = { x: width * side, y: height * (i === 1 ? 0.47 : 0.34) };
    launch(from, to, (x, y) => {
      if (i === 1) flashes.push({ x, y, r: digitSize() * 0.7, color: colors.digits[0], life: 1 });
      else heartBurst(x, y, Math.min(width * 0.085, 60), pick(colors.bursts));
    }, RISE);
  });

  // 2. na het aftellen: hartjes rondom, vooral aan de zijkanten
  let when = END - 0.4;
  for (let i = 0; i < 10; i += 1) {
    at(when + i * 0.3, () => sideRocket(Math.min(width, height) * rand(0.11, 0.2)));
  }
  when += 3.2;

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
      observer.disconnect();
    },
  };
}
