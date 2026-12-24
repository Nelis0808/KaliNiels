// =================================================================
// VUURWERKDEELTJES: gloeiende vonken met een staartje, die eerst
// witheet zijn, dan kleuren, vallen en knetterend uitdoven.
// =================================================================

export const rand = (min, max) => min + Math.random() * (max - min);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const clamp = (v) => Math.max(0, Math.min(1, v));
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;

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

// Werkt alle vonken bij en tekent ze; geeft de nog levende terug
export function updateSparks(ctx, sparks, dt) {
  return sparks.filter((p) => {
    p.life -= p.decay * dt;
    if (p.life <= 0) return false;
    const slow = Math.exp(-p.drag * dt);
    const px = p.x;
    const py = p.y;
    p.vx *= slow;
    p.vy = p.vy * slow + p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const hot = p.life > 0.86;
    const dying = p.life < 0.35;
    const flicker = dying ? rand(0.15, 1) : rand(0.8, 1);
    const alpha = Math.min(1, p.life * 1.5) * flicker;
    const color = hot ? '#ffffff' : p.color;
    streak(ctx, px - p.vx * 0.035, py - p.vy * 0.035, p.x, p.y, p.r * 0.9, color, alpha * 0.8);
    light(ctx, p.x, p.y, p.r * (dying ? 0.7 : 1), color, alpha);
    if (p.crackle && dying && Math.random() < 0.025) light(ctx, p.x + rand(-5, 5), p.y + rand(-5, 5), 1.8, '#ffffff', 0.9);
    return true;
  });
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
