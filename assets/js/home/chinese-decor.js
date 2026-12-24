// =================================================================
// CHINESE AANKLEDING: lampionnen, rotjesslingers en de traditionele
// draak die achter de vlammende parel aan vliegt.
// =================================================================

import { light, rand } from './fireworks-fx.js';

function disc(ctx, x, y, rx, ry, color, turn = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
}

function curve(ctx, color, width, x1, y1, cx, cy, x2, y2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
}

function lantern(ctx, x, y, s, t) {
  ctx.save();
  ctx.translate(x, 0);
  ctx.rotate(Math.sin(t * 1.4 + x) * 0.05);
  curve(ctx, '#d9a441', 1.5, 0, 0, 0, y / 2, 0, y - s);
  light(ctx, 0, y, s * 0.9, '#ff7a1a', ctx.globalAlpha * 0.35);
  disc(ctx, 0, y, s, s * 0.82, '#d7141f');
  [0.68, 0.34].forEach((k) => {
    ctx.strokeStyle = '#ffb03a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, y, s * k, s * 0.82, 0, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.fillStyle = '#f2b632';
  ctx.fillRect(-s * 0.5, y - s * 0.98, s, s * 0.22);
  ctx.fillRect(-s * 0.5, y + s * 0.76, s, s * 0.22);
  for (let i = -2; i <= 2; i += 1) curve(ctx, '#f2b632', 1.5, i * 2.2, y + s, i * 3, y + s * 1.4, i * 2.6 + Math.sin(t * 2 + i) * 2, y + s * 1.85);
  ctx.restore();
}

function crackers(ctx, x, top, s, length, t, popping) {
  curve(ctx, '#d9a441', 2, x, top, x, top + length / 2, x, top + length);
  for (let i = 0; i < length / (s * 0.55); i += 1) {
    const side = i % 2 ? 1 : -1;
    ctx.save();
    ctx.translate(x + side * s * 0.3 + Math.sin(t * 3 + i) * 0.8, top + i * s * 0.55);
    ctx.rotate(side * -0.6);
    ctx.fillStyle = '#d7141f';
    ctx.fillRect(-s * 0.17, -s * 0.35, s * 0.34, s * 0.75);
    ctx.fillStyle = '#f2b632';
    ctx.fillRect(-s * 0.17, -s * 0.35, s * 0.34, s * 0.12);
    ctx.restore();
  }
  if (popping && Math.random() < 0.3) light(ctx, x + rand(-s, s), top + length + rand(-12, 6), rand(2, 6), '#ffe08a', 1);
}

// Lampionnen aan de zijkanten; slingers met rotjes tijdens het aftellen
export function drawDecor(ctx, width, height, t, { alpha, crackerAlpha }) {
  const s = Math.max(17, Math.min(40, width * 0.04));
  const x = Math.max(s + 6, width * 0.06);
  ctx.globalAlpha = alpha;
  lantern(ctx, x, s * 2.4, s, t);
  lantern(ctx, width - x, s * 2.4, s, t);
  if (crackerAlpha > 0) {
    ctx.globalAlpha = alpha * crackerAlpha;
    crackers(ctx, x, s * 4.8, s, height * 0.24, t, true);
    crackers(ctx, width - x, s * 4.8, s, height * 0.24, t, true);
  }
  ctx.globalAlpha = 1;
}

// De draak vliegt van links naar rechts; progress loopt van 0 tot 1
export function drawDragon(ctx, width, height, t, progress) {
  if (progress <= 0 || progress >= 1) return;
  const r = Math.max(10, Math.min(24, Math.min(width, height) * 0.03));
  const count = 34;
  const gap = r * 0.55;
  const length = count * gap;
  const headX = -r * 4 + (width + length + r * 8) * progress;
  const baseY = Math.max(r * 4, height * 0.13);
  const yAt = (x) => baseY + Math.sin(x / (r * 3.6) - t * 2) * r * 1.5;
  const points = Array.from({ length: count }, (_, i) => {
    const x = headX - i * gap;
    return { x, y: yAt(x), angle: Math.atan2(yAt(x + 2) - yAt(x - 2), 4), r: r * (1 - (i / count) ** 2 * 0.72) };
  });
  ctx.save();
  ctx.shadowColor = 'rgba(255,170,40,.6)';
  ctx.shadowBlur = 10;

  // staartpluim
  const tail = points[count - 1];
  [-1, 0, 1].forEach((k) => curve(ctx, k ? '#ff9f1c' : '#ffd23f', r * 0.3, tail.x, tail.y, tail.x - r, tail.y + k * r, tail.x - r * 2.2, tail.y + k * r * 1.2 + Math.sin(t * 6 + k) * 4));

  for (let i = count - 1; i >= 0; i -= 1) {
    const p = points[i];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    // rugkam
    ctx.fillStyle = i % 2 ? '#ffb000' : '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(-p.r * 0.6, -p.r * 0.7);
    ctx.lineTo(-p.r * 0.5, -p.r * 1.75);
    ctx.lineTo(p.r * 0.45, -p.r * 0.75);
    ctx.fill();
    // poten met klauwen
    if (i === 7 || i === 23) {
      const swing = Math.sin(t * 7 + i) * p.r * 0.5;
      curve(ctx, '#d7141f', p.r * 0.45, 0, p.r * 0.4, p.r * 0.9, p.r * 1.2, swing + p.r * 0.5, p.r * 2);
      [-0.5, 0, 0.5].forEach((k) => curve(ctx, '#ffd23f', p.r * 0.16, swing + p.r * 0.5, p.r * 2, swing + p.r, p.r * 2.1 + k * p.r * 0.3, swing + p.r * 1.15, p.r * 2.4 + k * p.r * 0.45));
    }
    disc(ctx, 0, 0, p.r, p.r, '#c8101a');
    ctx.shadowBlur = 0;
    disc(ctx, 0, p.r * 0.5, p.r * 0.85, p.r * 0.45, '#f6b93b');
    ctx.strokeStyle = '#ffcf4d';
    ctx.lineWidth = 1.2;
    [[-0.25, -0.35], [0.35, -0.1], [-0.35, 0.1]].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(dx * p.r, dy * p.r, p.r * 0.3, -1.3, 1.3);
      ctx.stroke();
    });
    ctx.restore();
  }

  // kop
  const head = points[0];
  ctx.translate(head.x, head.y);
  ctx.rotate(head.angle * 0.5);
  for (let i = 0; i < 7; i += 1) {
    const a = Math.PI * (0.62 + i * 0.13);
    curve(ctx, i % 2 ? '#1fa66a' : '#ffb000', r * 0.35, Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6, Math.cos(a) * r * 2.3 - r * 0.3, Math.sin(a) * r * 1.9 + Math.sin(t * 8 + i) * 3);
  }
  // geweien
  [0, r * 0.55].forEach((o) => {
    curve(ctx, '#ffe08a', r * 0.22, o, -r, -r * 0.2 + o, -r * 2, -r * 1.2 + o, -r * 2.3);
    curve(ctx, '#ffe08a', r * 0.18, -r * 0.2 + o, -r * 1.7, r * 0.2 + o, -r * 2, r * 0.25 + o, -r * 2.45);
  });
  disc(ctx, r * 0.25, -r * 0.15, r * 1.2, r, '#d7141f');
  disc(ctx, r * 1.45, -r * 0.2, r * 0.85, r * 0.5, '#d7141f'); // snuit
  disc(ctx, r * 2.1, -r * 0.5, r * 0.3, r * 0.28, '#f6b93b'); // neus
  disc(ctx, r * 1.1, r * 0.72, r * 0.95, r * 0.28, '#b80d16', 0.35); // onderkaak
  disc(ctx, r * 1.15, r * 0.42, r * 0.7, r * 0.2, '#4a0508', 0.2);
  [0.9, 1.35, 1.8].forEach((k) => disc(ctx, r * k, r * 0.27, r * 0.1, r * 0.18, '#fff'));
  curve(ctx, '#ff8c8c', r * 0.16, r * 1.3, r * 0.5, r * 2, r * 0.4, r * 2.4, r * 0.8 + Math.sin(t * 9) * 3);
  disc(ctx, r * 0.6, -r * 0.62, r * 0.36, r * 0.36, '#fff');
  disc(ctx, r * 0.72, -r * 0.62, r * 0.17, r * 0.19, '#111');
  curve(ctx, '#ffd23f', r * 0.3, r * 0.15, -r * 0.95, r * 0.7, -r * 1.3, r * 1.15, -r * 0.85);
  // lange snorharen en sik
  [-1, 1].forEach((k) => curve(ctx, '#ffe08a', r * 0.13, r * 2, -r * 0.2, r * 3.4, k * r * 1.4 - r * 0.6, r * 1.6 - r, k * r * 1.8 + Math.sin(t * 5 + k) * r * 0.5));
  [0, 1, 2].forEach((i) => curve(ctx, '#ffb000', r * 0.2, r * (0.5 + i * 0.35), r * 0.9, r * (0.2 + i * 0.3), r * 1.7, r * (i * 0.2 - 0.3), r * 2 + Math.sin(t * 6 + i) * 3));
  ctx.restore();

  // de vlammende parel waar de draak achteraan zit
  const px = headX + r * 5;
  const py = yAt(px);
  light(ctx, px, py, r * 0.9, '#ff8a1f', 0.8);
  light(ctx, px, py, r * 0.45, '#fff3c4', 1);
  ctx.globalAlpha = 1;
}
