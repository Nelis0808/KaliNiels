// =================================================================
// KERSTGROET (index.html)
// Een tekst onder een laagje sneeuw dat je naar de zijkanten kunt
// vegen. De geveegde sneeuw wordt een sneeuwbal; schuif je die
// voorbij de tekst, dan valt hij uit beeld. Is (bijna) alles
// geveegd, dan vliegt de kerstman voorbij en waait de rest weg.
// Periode en tekst stel je in via siteConfig.christmasGreeting
// (assets/js/config.js). Buiten die periode wordt er niets getoond.
// =================================================================

import { siteConfig } from '../config.js';
import { preview, isInSeason } from './seasons.js';
import { createFlyby } from './christmas-flyby.js';

const BRUSH = 22;        // straal van je "hand" (px)
const CELL = 6;          // raster om te meten hoeveel sneeuw er geveegd is
const MAX_BALL = 27;     // maximale straal van een sneeuwbal
const GRAVITY = 1700;    // px/s²

const rand = (min, max) => min + Math.random() * (max - min);

function makeCanvas(width, height, dpr) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * dpr);
  canvas.height = Math.ceil(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { canvas, ctx };
}

function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// Korrelige, licht bultige textuur, zodat je de bal echt ziet rollen.
function makeBallTexture() {
  const { canvas, ctx } = makeCanvas(96, 96, 1);
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * Math.PI * 2;
    dot(ctx, 48 + Math.cos(a) * 34, 48 + Math.sin(a) * 34, rand(6, 10), '#e6f0fd');
  }
  dot(ctx, 48, 48, 37, '#eef5ff');
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 26; i += 1) {
    const x = rand(14, 82);
    const y = rand(14, 82);
    const r = rand(6, 15);
    const tint = Math.random() < 0.5 ? '255,255,255' : '150,180,226';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${tint},.7)`);
    g.addColorStop(1, `rgba(${tint},0)`);
    dot(ctx, x, y, r, g);
  }
  for (let i = 0; i < 220; i += 1) {
    dot(ctx, rand(4, 92), rand(4, 92), rand(0.6, 1.6), Math.random() < 0.6 ? '#fff' : 'rgba(130,165,218,.6)');
  }
  return canvas;
}

function drawBall(ctx, ball, x, y) {
  const { r, angle, texture } = ball;
  ctx.save();
  ctx.translate(x, y);

  ctx.save();
  ctx.shadowColor = 'rgba(20,40,80,.45)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  dot(ctx, 0, 0, r * 0.88, '#eaf2fd');
  ctx.restore();

  ctx.save();
  ctx.rotate(angle);
  ctx.drawImage(texture, -r * 1.14, -r * 1.14, r * 2.28, r * 2.28);
  ctx.restore();

  // Vaste belichting (draait niet mee met de bal)
  const light = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r);
  light.addColorStop(0, 'rgba(255,255,255,.75)');
  light.addColorStop(0.55, 'rgba(255,255,255,0)');
  light.addColorStop(1, 'rgba(105,140,195,.42)');
  dot(ctx, 0, 0, r * 0.97, light);
  ctx.restore();
}

// Vallende ballen leven op een eigen laag over het hele scherm.
function createFallingLayer() {
  let layer = null;
  let balls = [];
  let crumbs = [];
  let last = 0;

  function frame(time) {
    const dt = Math.min((time - last) / 1000, 0.033);
    last = time;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { canvas } = layer;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    balls.forEach((b) => {
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += (b.vx / b.r) * dt;
      // Tijdens het vallen laat de bal wat sneeuw los
      if (Math.random() < 0.45) {
        crumbs.push({ x: b.x + rand(-b.r, b.r) * 0.6, y: b.y - b.r * 0.5, vx: rand(-25, 25), vy: b.vy * 0.35, r: rand(1, 2.8), life: 1 });
      }
      drawBall(ctx, b, b.x, b.y);
    });
    crumbs.forEach((c) => {
      c.vy += GRAVITY * 0.35 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt * 1.4;
      ctx.globalAlpha = Math.max(c.life, 0);
      dot(ctx, c.x, c.y, c.r, '#dbe9ff');
    });
    ctx.globalAlpha = 1;

    balls = balls.filter((b) => b.y - b.r * 1.5 < h);
    crumbs = crumbs.filter((c) => c.life > 0 && c.y < h);

    if (balls.length || crumbs.length) {
      requestAnimationFrame(frame);
    } else {
      layer.canvas.remove();
      layer = null;
    }
  }

  return function drop(ball) {
    balls.push(ball);
    if (layer) return;
    layer = { canvas: document.createElement('canvas') };
    layer.canvas.className = 'xmas-falling';
    layer.canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer.canvas);
    last = performance.now();
    requestAnimationFrame(frame);
  };
}

export async function initChristmasGreeting() {
  const root = document.getElementById('christmasGreeting');
  const config = siteConfig.christmasGreeting;
  if (!root || !config) return;
  if (preview ? preview !== 'kerst' : !(config.enabled && isInSeason(config))) return;

  const text = document.createElement('p');
  text.className = 'xmas-text';
  text.textContent = config.message;
  const canvas = document.createElement('canvas');
  canvas.className = 'xmas-snow';
  canvas.setAttribute('aria-hidden', 'true');
  root.append(text, canvas);
  root.hidden = false;

  // Pas meten als het lettertype geladen is
  await document.fonts?.ready;

  const ctx = canvas.getContext('2d');
  const drop = createFallingLayer();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let blanket = null;   // de sneeuwlaag op de tekst
  let lines = [];       // grenzen per tekstregel
  let cells = [];       // nog niet geveegde sneeuw
  let balls = [];
  let crumbs = [];
  let flakes = [];
  let pending = 0;      // geveegde sneeuw die nog geen bal is
  let pointer = null;
  let total = 0;        // hoeveelheid sneeuw bij de start
  let flyby = null;     // de kerstman, zodra die gestart is
  let cleared = false;  // alles is weggewaaid

  function build() {
    const box = root.getBoundingClientRect();
    width = box.width;
    height = box.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);

    const range = document.createRange();
    range.selectNodeContents(text);
    lines = [...range.getClientRects()].map((r) => ({
      left: r.left - box.left - 8,
      right: r.right - box.left + 8,
      top: r.top - box.top - 3,
      bottom: r.bottom - box.top + 2,
    }));

    blanket = makeCanvas(width, height, dpr);
    cells = [];
    balls = [];
    pending = 0;
    const b = blanket.ctx;
    if (cleared) lines = [];
    lines.forEach((line) => {
      // De vorm van het sneeuwdek: een verzameling overlappende rondjes
      const shape = [];
      const phase = rand(0, 6);
      for (let y = line.top + 7; y <= line.bottom - 6; y += 6) {
        for (let x = line.left + 6; x <= line.right - 6; x += 6) shape.push([x + rand(-2, 2), y + rand(-1.5, 1.5), rand(6, 8)]);
      }
      // Glooiende bovenkant en een rafelige onderrand
      for (let x = line.left + 8; x <= line.right - 8; x += 6) {
        const hill = Math.sin(x / 37 + phase) * 3.5 + Math.sin(x / 13 + phase * 2) * 2;
        shape.push([x, line.top + 6 - hill, rand(8, 10)]);
        if (Math.random() < 0.3) shape.push([x, line.bottom - 6 + rand(0, 3), rand(5, 7)]);
      }

      // Eerst de schaduwkant, daar net boven het witte dek
      const snow = makeCanvas(width, height, dpr);
      const s = snow.ctx;
      shape.forEach(([x, y, r]) => dot(s, x, y + 3, r, '#a9c2e6'));
      shape.forEach(([x, y, r]) => dot(s, x, y, r, '#f1f7ff'));

      // Zachte oneffenheden en korrel, alleen binnen de sneeuw
      s.globalCompositeOperation = 'source-atop';
      const span = line.right - line.left;
      for (let i = 0; i < span / 5; i += 1) {
        const x = rand(line.left, line.right);
        const y = rand(line.top, line.bottom);
        const r = rand(6, 15);
        const shade = s.createRadialGradient(x, y, 0, x, y, r);
        const tint = Math.random() < 0.55 ? '255,255,255' : '165,192,232';
        shade.addColorStop(0, `rgba(${tint},.55)`);
        shade.addColorStop(1, `rgba(${tint},0)`);
        dot(s, x, y, r, shade);
      }
      for (let i = 0; i < span * 1.6; i += 1) {
        dot(s, rand(line.left, line.right), rand(line.top - 8, line.bottom + 6), rand(0.3, 0.9), Math.random() < 0.6 ? '#fff' : 'rgba(140,172,222,.6)');
      }

      b.save();
      b.shadowColor = 'rgba(4,12,32,.45)';
      b.shadowBlur = 8 * dpr;
      b.shadowOffsetY = 4 * dpr;
      b.drawImage(snow.canvas, 0, 0, width, height);
      b.restore();

      for (let y = line.top; y < line.bottom; y += CELL) {
        for (let x = line.left; x < line.right; x += CELL) cells.push({ x: x + CELL / 2, y: y + CELL / 2 });
      }
    });

    total = cells.length;
    flakes = reducedMotion ? [] : Array.from({ length: Math.round(width / 16) }, () => ({
      x: rand(0, width), y: rand(0, height), r: rand(0.7, 2), speed: rand(9, 24), phase: rand(0, 6),
    }));
  }

  const nearestLine = (y) => lines.reduce((best, line) => {
    const d = Math.abs((line.top + line.bottom) / 2 - y);
    return d < best.d ? { d, line } : best;
  }, { d: Infinity, line: null }).line;

  function grow(ball, amount) {
    ball.r = Math.min(MAX_BALL, Math.sqrt(ball.r * ball.r + amount * 3.2));
  }

  // Windvlaag achter de slee aan: alles links van `front` waait naar rechts weg
  function gust(front) {
    const gone = cells.filter((c) => c.x < front);
    cells = cells.filter((c) => c.x >= front);
    gone.forEach((c, i) => {
      if (i % 2 || reducedMotion) return;
      crumbs.push({ x: c.x, y: c.y, vx: rand(180, 460), vy: rand(-150, 30), r: rand(1.2, 3.2), life: rand(0.8, 1.4) });
    });
    if (front > 0) blanket.ctx.clearRect(0, 0, front, height);
    balls.forEach((ball) => { if (ball.x < front) { ball.dir = 1; ball.gone = true; } });
    balls.filter((ball) => ball.gone).forEach((ball) => {
      const box = canvas.getBoundingClientRect();
      drop({ ...ball, x: box.left + ball.x, y: box.top + ball.y, vx: rand(200, 320), vy: -160 });
    });
    balls = balls.filter((ball) => !ball.gone);
    pending = 0;
    if (front > width) cleared = true;
  }

  // Bijna alles geveegd (90%)? Dan komt de kerstman.
  function checkFinished() {
    if (flyby || !total || cells.length > total * 0.1) return;
    flyby = createFlyby(width, height, Math.min(...lines.map((line) => line.top)));
    start();
  }

  // Veeg op één punt, met richting `dir` (-1 links, 1 rechts, 0 stil)
  function sweep(x, y, dir) {
    let removed = 0;
    cells = cells.filter((c) => {
      if ((c.x - x) ** 2 + (c.y - y) ** 2 > BRUSH * BRUSH) return true;
      removed += 1;
      return false;
    });

    // Zachte rand: sneeuw echt van de laag halen
    const b = blanket.ctx;
    const hole = b.createRadialGradient(x, y, BRUSH * 0.85, x, y, BRUSH * 1.2);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    b.globalCompositeOperation = 'destination-out';
    dot(b, x, y, BRUSH * 1.2, hole);
    b.globalCompositeOperation = 'source-over';

    if (removed) {
      pending += removed;
      if (!reducedMotion && Math.random() < 0.6) {
        crumbs.push({ x: x + rand(-8, 8), y: y + rand(-4, 8), vx: dir * rand(10, 60), vy: rand(-50, 10), r: rand(1, 2.6), life: 1 });
      }
    }
    if (!dir) return;

    // Bestaande ballen voor de hand uit rollen
    balls.forEach((ball) => {
      if (Math.abs(ball.y - y) > ball.r + BRUSH * 0.7) return;
      const ahead = (ball.x - x) * dir;
      if (ahead < -ball.r * 0.6 || ahead > ball.r + BRUSH * 0.5) return;
      const target = x + dir * (ball.r + BRUSH * 0.5);
      if ((target - ball.x) * dir <= 0) return;
      ball.angle += (target - ball.x) / ball.r;
      ball.x = target;
      ball.dir = dir;
    });

    const near = balls.find((ball) => Math.abs(ball.y - y) < ball.r + BRUSH && Math.abs(ball.x - x) < ball.r + BRUSH * 2.5);
    if (near) {
      grow(near, pending);
      pending = 0;
    } else if (pending >= 5) {
      const line = nearestLine(y);
      const ball = { x: x + dir * BRUSH, y: (line.top + line.bottom) / 2, r: 7, angle: 0, dir, line, texture: makeBallTexture() };
      grow(ball, pending);
      balls.push(ball);
      pending = 0;
    }
  }

  // Ballen die elkaar raken smelten samen; voorbij de tekst vallen ze
  function settleBalls(speed) {
    for (let i = 0; i < balls.length; i += 1) {
      for (let j = balls.length - 1; j > i; j -= 1) {
        const a = balls[i];
        const c = balls[j];
        if (a.line === c.line && Math.abs(a.x - c.x) < (a.r + c.r) * 0.7) {
          a.r = Math.min(MAX_BALL, Math.hypot(a.r, c.r));
          balls.splice(j, 1);
        }
      }
    }
    balls = balls.filter((ball) => {
      const past = ball.dir < 0
        ? ball.x < ball.line.left - ball.r * 0.3 || ball.x < ball.r
        : ball.x > ball.line.right + ball.r * 0.3 || ball.x > width - ball.r;
      if (!past) return true;
      const box = canvas.getBoundingClientRect();
      drop({ ...ball, x: box.left + ball.x, y: box.top + ball.y, vx: ball.dir * Math.min(60 + speed * 5, 220), vy: -60 });
      return false;
    });
  }

  function move(event) {
    const box = canvas.getBoundingClientRect();
    const next = { x: event.clientX - box.left, y: event.clientY - box.top };
    const from = pointer || next;
    const dx = next.x - from.x;
    const distance = Math.hypot(dx, next.y - from.y);
    const steps = Math.max(1, Math.ceil(distance / 5));
    const dir = Math.abs(dx) < 0.5 ? 0 : Math.sign(dx);
    for (let i = 1; i <= steps; i += 1) {
      sweep(from.x + (dx * i) / steps, from.y + ((next.y - from.y) * i) / steps, dir);
      settleBalls(Math.abs(dx));
    }
    pointer = next;
    checkFinished();
  }

  const release = () => { pointer = null; root.classList.remove('is-sweeping'); };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerdown', (event) => {
    root.classList.add('is-sweeping');
    pointer = null;
    move(event);
  });
  canvas.addEventListener('pointerup', (event) => {
    root.classList.remove('is-sweeping');
    if (event.pointerType !== 'mouse') pointer = null;
  });
  canvas.addEventListener('pointerleave', release);
  canvas.addEventListener('pointercancel', release);

  let last = performance.now();
  let visible = true;
  let running = false;

  function render(time) {
    if (!visible) { running = false; return; }
    const dt = Math.min((time - last) / 1000, 0.05);
    last = time;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width + 2, height + 2); // ook de laatste halve pixelrij

    flakes.forEach((f) => {
      f.y = (f.y + f.speed * dt) % height;
      if (f.y < height - 3) dot(ctx, f.x + Math.sin(time / 900 + f.phase) * 6, f.y, f.r, 'rgba(255,255,255,.65)');
    });
    if (flyby && !flyby.done()) {
      flyby.step(dt);
      if (!cleared) gust(flyby.rearX());
    }
    ctx.drawImage(blanket.canvas, 0, 0, width, height);
    balls.forEach((ball) => drawBall(ctx, ball, ball.x, ball.y));
    if (flyby && !flyby.done()) flyby.draw(ctx);
    crumbs.forEach((c) => {
      c.vy += 420 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.life -= dt * 1.6;
      ctx.globalAlpha = Math.max(c.life, 0);
      dot(ctx, c.x, c.y, c.r, '#fff');
    });
    ctx.globalAlpha = 1;
    crumbs = crumbs.filter((c) => c.life > 0);
    requestAnimationFrame(render);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(render);
  }

  build();
  start();

  // Alleen opnieuw insneeuwen als de breedte echt verandert
  new ResizeObserver(() => {
    if (Math.abs(root.getBoundingClientRect().width - width) > 1) build();
  }).observe(root);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
  }).observe(root);
}
