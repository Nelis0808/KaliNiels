// =================================================================
// VUURWERKDEELTJES: gloeiende vonken met een staartje, die eerst
// witheet zijn, dan kleuren, vallen en knetterend uitdoven.
// =================================================================

export const rand = (min, max) => min + Math.random() * (max - min);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const clamp = (v) => Math.max(0, Math.min(1, v));
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;

// Vuurpijl zoals hij onderaan klaarstaat en daarna opstijgt
export function drawRocket(ctx, { x, base, tall, color }) {
  ctx.fillStyle = '#b98a55';
  ctx.fillRect(x - 1.5, base - tall * 0.4, 3, tall * 0.55);
  ctx.fillStyle = color;
  ctx.fillRect(x - 10, base - tall, 20, tall * 0.65);
  ctx.fillStyle = '#ffd166';
  for (let y = base - tall + 10; y < base - tall * 0.4; y += 14) ctx.fillRect(x - 10, y, 20, 4);
  ctx.beginPath();
  ctx.moveTo(x - 13, base - tall);
  ctx.lineTo(x, base - tall - 20);
  ctx.lineTo(x + 13, base - tall);
  ctx.fill();
}

export const smooth = (t) => { const k = clamp(t); return k * k * k * (k * (k * 6 - 15) + 10); };

// Masker dat van onderaf dekt: `solid` px vol, daarboven `fade` px
// heel geleidelijk naar niets (veel tussenstappen, dus geen randen)
export function veilMask(solid, fade) {
  const stops = Array.from({ length: 17 }, (_, i) => {
    const u = i / 16;
    return `rgba(0,0,0,${(1 - smooth(u)).toFixed(3)}) ${Math.round(solid + fade * u)}px`;
  });
  return `linear-gradient(to top, #000 0px, ${stops.join(', ')})`;
}

export function applyVeil(el, solid, fade) {
  const mask = veilMask(solid, fade);
  el.style.maskImage = mask;
  el.style.webkitMaskImage = mask;
}

const sprites = new Map();

// Zachte lichtstip in een kleur, één keer getekend en daarna hergebruikt
export function sprite(color) {
  if (!sprites.has(color)) {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, color);
    g.addColorStop(0.28, color);
    g.addColorStop(0.45, `${color}55`);
    g.addColorStop(1, `${color}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    sprites.set(color, canvas);
  }
  return sprites.get(color);
}

export function light(ctx, x, y, r, color, alpha) {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite(color), x - r * 2.5, y - r * 2.5, r * 5, r * 5);
}

export function streak(ctx, x1, y1, x2, y2, width, color, alpha) {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function spark(props) {
  return { vx: 0, vy: 0, drag: 2.4, gravity: 45, life: 1, decay: 0.6, r: 1.6, color: '#ffd166', crackle: false, ...props };
}

// Werkt alle vonken bij en tekent ze; geeft de nog levende terug.
// Elke vonk onthoudt zelf zijn staart, zodat het canvas elk beeld
// schoon begint en er nooit een waas achterblijft.
// visible(x, y) -> 0..1 dempt vonken geleidelijk rond tekst e.d.
export function updateSparks(ctx, sparks, dt, visible = () => 1) {
  return sparks.filter((p) => {
    p.life -= p.decay * dt;
    if (p.life <= 0) return false;
    const slow = Math.exp(-p.drag * dt);
    p.trail = p.trail || [];
    p.trail.push(p.x, p.y);
    if (p.trail.length > 14) p.trail.splice(0, 2);
    p.vx *= slow;
    p.vy = p.vy * slow + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const dying = p.life < 0.35;
    const born = 0.35 + 0.65 * clamp((1 - p.life) / 0.12); // niet dichtklonteren bij de start
    const alpha = Math.min(1, p.life * 1.4) * (dying ? rand(0.15, 1) : rand(0.8, 1)) * born * visible(p.x, p.y);
    if (alpha <= 0.01) return true;
    const tail = p.trail;
    const half = Math.floor(tail.length / 4) * 2;
    streak(ctx, tail[0], tail[1], tail[half], tail[half + 1], p.r * 0.5, p.color, alpha * 0.2);
    streak(ctx, tail[half], tail[half + 1], p.x, p.y, p.r * 0.85, p.color, alpha * 0.55);
    light(ctx, p.x, p.y, p.r * (dying ? 0.6 : 0.85), p.life > 0.93 ? '#ffffff' : p.color, alpha * 0.85);
    if (p.crackle && dying && Math.random() < 0.025) light(ctx, p.x + rand(-5, 5), p.y + rand(-5, 5), 1.6, '#ffffff', alpha);
    return true;
  });
}

// Levendige vuurwerkkleur (hex) uit een willekeurige kleur
export function starColor([r, g, b]) {
  const mean = (r + g + b) / 3;
  const rich = [r, g, b].map((v) => Math.max(0, mean + (v - mean) * 1.6));
  const scale = 245 / Math.max(...rich, 1);
  return `#${rich.map((v) => Math.min(255, Math.round((v * scale) / 24) * 24).toString(16).padStart(2, '0')).join('')}`;
}

// Kiest punten die minstens `gap` uit elkaar liggen
export function spread(points, gap, taken = []) {
  points.forEach((p) => {
    if (taken.every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 >= gap * gap)) taken.push(p);
  });
  return taken;
}

// Omtrek en hoofdlijnen (ogen, neus, mond) van een emoji, als sterren
export function emojiStars(emoji) {
  const size = 240;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = '190px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, size / 2, size / 2 + 8);
  const { data } = ctx.getImageData(0, 0, size, size);
  const at = (x, y) => (y * size + x) * 4;
  const outline = [];
  const details = [];
  for (let y = 4; y < size - 4; y += 1) {
    for (let x = 4; x < size - 4; x += 1) {
      const i = at(x, y);
      if (data[i + 3] < 128) continue;
      const near = [at(x + 2, y), at(x - 2, y), at(x, y + 2), at(x, y - 2)];
      const rgb = [data[i], data[i + 1], data[i + 2]];
      if (near.some((j) => data[j + 3] < 128)) outline.push({ x, y, rgb });
      else if (near.some((j) => Math.abs(data[j] - rgb[0]) + Math.abs(data[j + 1] - rgb[1]) + Math.abs(data[j + 2] - rgb[2]) > 90
        && Math.max(...rgb) >= Math.max(data[j], data[j + 1], data[j + 2]))) details.push({ x, y, rgb });
    }
  }
  return spread(details, 6, spread(outline, 7.5)).map((p) => ({ x: p.x / size - 0.5, y: p.y / size - 0.5, color: starColor(p.rgb) }));
}

// Punten van een tekst of emoji. outline = alleen de omtrek
export function glyphPoints(text, { font, width, height, step, outline = false }) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.font = font;
  ctx.textAlign = 'center';
  const m = ctx.measureText(text);
  // precies in het midden op basis van de echte hoogte van de tekens
  const baseline = height / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  if (outline) {
    ctx.lineWidth = 1.5;
    ctx.strokeText(text, width / 2, baseline);
  } else {
    ctx.fillText(text, width / 2, baseline);
  }
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const points = [];
  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      // zoek binnen het vakje naar een gevulde pixel
      let found = null;
      for (let dy = 0; dy < step && !found; dy += 1) {
        for (let dx = 0; dx < step && !found; dx += 1) {
          const i = ((y + dy) * canvas.width + x + dx) * 4;
          if (x + dx < canvas.width && data[i + 3] > 110) found = { x: x + dx, y: y + dy, rgb: [data[i], data[i + 1], data[i + 2]] };
        }
      }
      if (found) points.push(found);
    }
  }
  return points;
}
