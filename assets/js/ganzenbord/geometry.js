// =================================================================
// GANZENBORD — VORM VAN HET BORD
// Een atletiekbaan-spiraal: start linksonder, omhoog, met de klok mee,
// elke ronde één baanbreedte naar binnen. Het eindvak is de binnenruimte.
// =================================================================
export const VIEW = { w: 2200, h: 1340 };
const CX = 1100;
const CY = 670;

export function layoutBoard(mode) {
  const laps = mode.laps;
  const half = 330;                         // halve lengte van de rechte stukken
  const R0 = 445;                           // straal van de buitenste baanlijn
  const W = Math.min(130, 260 / laps);      // baanbreedte
  const LEAD = 210;                         // stukje onderaan vóór de eerste bocht (vak 0)

  // Loop de spiraal in kleine stapjes af en onthoud punten met hun afstand.
  const pts = [];
  const push = (x, y, nx, ny, t) => {
    const prev = pts[pts.length - 1];
    pts.push({ x, y, nx, ny, t, s: prev ? prev.s + Math.hypot(x - prev.x, y - prev.y) : 0 });
  };
  for (let i = 0; i < 40; i += 1) push(CX - half + LEAD * (1 - i / 40), CY + R0, 0, 1, 0);
  // De rechte stukken zijn kaarsrecht; naar binnen schuiven gebeurt alleen in de bochten.
  const N = 240;
  const smooth = (f) => f * f * (3 - 2 * f);
  for (let lap = 0; lap < laps; lap += 1) {
    const r0 = R0 - W * lap;
    const mid = r0 - W / 2;
    const bend = (cx, start, from, to, t0) => {
      for (let i = 0; i < N; i += 1) {
        const f = i / N;
        const a = start + Math.PI * f;
        const r = from + (to - from) * smooth(f);
        push(cx + r * Math.cos(a), CY + r * Math.sin(a), Math.cos(a), Math.sin(a), lap + t0 + f / 4);
      }
    };
    const straight = (x0, x1, y, ny, t0) => {
      for (let i = 0; i < N; i += 1) push(x0 + (x1 - x0) * (i / N), y, 0, ny, lap + t0 + i / N / 4);
    };
    bend(CX - half, Math.PI / 2, r0, mid, 0);                  // links: van onder naar boven
    straight(CX - half, CX + half, CY - mid, -1, 0.25);        // boven
    bend(CX + half, -Math.PI / 2, mid, r0 - W, 0.5);           // rechts: van boven naar onder
    straight(CX + half, CX - half, CY + r0 - W, 1, 0.75);      // onder
  }
  push(CX - half, CY + R0 - W * laps, 0, 1, laps);

  const total = pts[pts.length - 1].s;
  const startLen = 190;
  const step = (total - startLen) / (mode.lastTile - 1);
  const at = (s) => pts.find((p) => p.s >= s) || pts[pts.length - 1];
  const edge = (p, k) => `${(p.x + p.nx * k).toFixed(1)},${(p.y + p.ny * k).toFixed(1)}`;

  const tiles = [];
  for (let n = 0; n < mode.lastTile; n += 1) {
    const a = n === 0 ? 0 : startLen + step * (n - 1);
    const b = n === 0 ? startLen : a + step;
    const seg = pts.filter((p) => p.s >= a && p.s <= b);
    const points = [at(a), ...seg, at(b)];
    const mid = at((a + b) / 2);
    tiles.push({
      n, x: mid.x, y: mid.y, w: W,
      outline: [...points.map((p) => edge(p, W / 2)), ...points.reverse().map((p) => edge(p, -W / 2))].join(' '),
    });
  }

  // Middenvak: de binnenrand van de laatste ronde
  const inner = pts.filter((p) => p.t >= laps - 1).filter((_, i) => i % 6 === 0).map((p) => edge(p, -W / 2));
  // Het "punt" van het eindvak is de steiger naast het laatste vak: daar loop je het resort in.
  const before = tiles[tiles.length - 1];
  tiles.push({ n: mode.lastTile, x: before.x + 55, y: before.y - W * 0.5 - 36, w: W, outline: inner.join(' ') });

  // vrije binnenruimte (boven- en onderrand), zodat het resort nooit over vakken valt
  const rLast = R0 - W * (laps - 1);
  return { tiles, center: { x: CX, y: CY, half, top: CY - (rLast - W), bottom: CY + rLast - W * 1.5 } };
}
