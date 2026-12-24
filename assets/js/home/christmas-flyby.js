// =================================================================
// KERSTMAN met rendieren. Vliegt binnen het sneeuwvlak, boven de
// letters, van links naar rechts: de rand in en de rand weer uit.
// Wordt getekend op het canvas van christmas-greeting.js.
// =================================================================

const rand = (min, max) => min + Math.random() * (max - min);
const LENGTH = 470;   // breedte van het hele span in tekenpunten
const DURATION = 6.5; // seconden om het vlak over te steken

function ellipse(ctx, x, y, rx, ry, color, turn = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
}

function line(ctx, color, width, ...points) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

function reindeer(ctx, x, y, t) {
  const gallop = Math.sin(t * 11);
  const fur = '#b06d37';
  [[-14, -1, '#83502a'], [-9, -1, fur], [12, 1, '#83502a'], [17, 1, fur]].forEach(([hip, way, color], i) => {
    const swing = way * (12 + gallop * 9) + (i % 2) * 4;
    line(ctx, color, 5, [x + hip, y + 6], [x + hip + swing * 0.6, y + 20], [x + hip + swing, y + 27 - gallop * 3]);
  });
  ellipse(ctx, x, y, 25, 13, fur);
  ellipse(ctx, x - 24, y - 6, 5, 4, '#f3e2c8', -0.6);
  line(ctx, fur, 11, [x + 16, y - 3], [x + 28, y - 20]);
  ellipse(ctx, x + 33, y - 23, 11, 8, fur, 0.35);
  ellipse(ctx, x + 43, y - 19, 3.2, 3.2, '#3a1f12');
  ellipse(ctx, x + 35, y - 26, 1.8, 1.8, '#111');
  ellipse(ctx, x + 24, y - 28, 6, 3, '#83502a', -0.5);
  line(ctx, '#f4dfb4', 3, [x + 30, y - 30], [x + 24, y - 44], [x + 15, y - 48]);
  line(ctx, '#f4dfb4', 3, [x + 24, y - 44], [x + 27, y - 53]);
  line(ctx, '#f4dfb4', 3, [x + 33, y - 30], [x + 36, y - 45], [x + 45, y - 51]);
  line(ctx, '#e5383b', 4, [x + 18, y - 12], [x + 27, y - 8]);
  ellipse(ctx, x + 22, y - 9, 3, 3, '#ffd166');
}

function present(ctx, x, y, size, colors, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = colors[0];
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = colors[1];
  ctx.fillRect(-size * 0.1, -size / 2, size * 0.2, size);
  ctx.fillRect(-size / 2, -size * 0.1, size, size * 0.2);
  line(ctx, colors[1], size * 0.14, [0, -size / 2], [-size * 0.28, -size * 0.8], [0, -size / 2], [size * 0.28, -size * 0.8], [0, -size / 2]);
  ctx.restore();
}

const PAPER = [['#e5383b', '#ffd166'], ['#2fbf71', '#fff'], ['#4f86f7', '#ffd166'], ['#f15bb5', '#fff']];

function sleigh(ctx, x, y) {
  ellipse(ctx, x - 22, y - 22, 25, 24, '#a9713a', -0.3);
  present(ctx, x - 32, y - 45, 15, PAPER[1], -0.3);
  present(ctx, x - 14, y - 46, 17, PAPER[2], 0.25);
  ellipse(ctx, x + 16, y - 20, 17, 20, '#e5383b');
  line(ctx, '#fff', 5, [x + 16, y - 34], [x + 18, y - 4]);
  ellipse(ctx, x + 20, y - 45, 10, 10, '#ffd2b3');
  ellipse(ctx, x + 24, y - 37, 11, 10, '#fff');
  ellipse(ctx, x + 23, y - 47, 1.8, 1.8, '#222');
  ellipse(ctx, x + 30, y - 44, 3, 3, '#ff9d8a');
  ctx.fillStyle = '#e5383b';
  ctx.beginPath();
  ctx.moveTo(x + 9, y - 51);
  ctx.quadraticCurveTo(x + 14, y - 70, x - 8, y - 60);
  ctx.quadraticCurveTo(x + 8, y - 58, x + 30, y - 52);
  ctx.fill();
  line(ctx, '#fff', 5, [x + 10, y - 52], [x + 30, y - 52]);
  ellipse(ctx, x - 9, y - 59, 5, 5, '#fff');
  line(ctx, '#e5383b', 8, [x + 20, y - 26], [x + 42, y - 22]);
  ellipse(ctx, x + 45, y - 22, 4.5, 4.5, '#2fbf71');
  ctx.fillStyle = '#d1202f';
  ctx.beginPath();
  ctx.moveTo(x - 52, y - 26);
  ctx.quadraticCurveTo(x - 48, y + 14, x - 14, y + 14);
  ctx.lineTo(x + 32, y + 14);
  ctx.quadraticCurveTo(x + 54, y + 10, x + 52, y - 20);
  ctx.quadraticCurveTo(x + 36, y - 2, x - 6, y - 6);
  ctx.quadraticCurveTo(x - 38, y - 4, x - 52, y - 26);
  ctx.fill();
  line(ctx, '#ffd166', 3, [x - 46, y - 8], [x - 14, y + 2], [x + 36, y - 1]);
  line(ctx, '#ffc13b', 4, [x - 40, y + 27], [x + 44, y + 27], [x + 58, y + 21], [x + 60, y + 11]);
  line(ctx, '#ffc13b', 3, [x - 26, y + 14], [x - 30, y + 26]);
  line(ctx, '#ffc13b', 3, [x + 26, y + 14], [x + 30, y + 26]);
}

// width/height = maten van het vlak, textTop = bovenkant van de eerste regel.
// De cadeaus vallen over de tekst en verdwijnen onderaan het vlak.
export function createFlyby(width, height, textTop) {
  // Zo klein dat het hele span tussen de bovenrand en de letters past
  const scale = Math.min(0.72, (textTop - 16) / 105, width / 800 + 0.2);
  const speed = (width + LENGTH * scale + 40) / DURATION;
  const baseY = textTop / 2 + 20 * scale; // midden in de ruimte boven de letters
  let t = 0;
  let nextGift = 0.3;
  let front = -20; // neus van het voorste rendier
  let gifts = [];
  let trail = [];

  return {
    rearX: () => front - LENGTH * scale,
    done: () => t > DURATION && !gifts.length && !trail.length,
    step(dt) {
      t += dt;
      front = -20 + speed * t;
      const left = front - LENGTH * scale;
      const y = baseY + Math.sin(t * 2.6) * 3;
      if (t < DURATION) {
        trail.push({ x: left + 12, y: y + 12 * scale + rand(-5, 5), life: 1 });
        if (t > nextGift && left > -30 && left < width) {
          nextGift = t + rand(0.35, 0.6);
          gifts.push({ x: left + 30 * scale, y, vx: rand(5, 45), vy: rand(-30, 0), angle: rand(0, 6), spin: rand(-3, 3), size: rand(22, 30) * scale, colors: PAPER[Math.floor(rand(0, PAPER.length))] });
        }
      }
      trail = trail.filter((s) => { s.life -= dt * 1.1; s.y += 8 * dt; return s.life > 0; });
      gifts = gifts.filter((g) => {
        g.vy += 150 * dt;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.angle += g.spin * dt;
        return g.y < height + g.size;
      });
    },
    draw(ctx) {
      trail.forEach((s) => {
        ctx.globalAlpha = s.life;
        ellipse(ctx, s.x, s.y, 1.5, 1.5, '#ffd76a');
      });
      ctx.globalAlpha = 1;
      gifts.forEach((g) => present(ctx, g.x, g.y, g.size, g.colors, g.angle));
      if (t > DURATION) return;
      ctx.save();
      ctx.translate(front - LENGTH * scale, baseY + Math.sin(t * 2.6) * 3);
      ctx.scale(scale, scale);
      ctx.shadowColor = 'rgba(255,230,170,.55)';
      ctx.shadowBlur = 6;
      sleigh(ctx, 56, 0);
      line(ctx, '#d9b27a', 2, [100, -22], [200, Math.sin(t * 11) * 3], [300, -6], [418, -12]);
      [185, 285, 385].forEach((x, i) => reindeer(ctx, x, Math.sin(t * 5.5 - i * 0.9) * 6 - i * 2, t + i * 0.19));
      ctx.restore();
    },
  };
}
