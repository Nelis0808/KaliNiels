// =================================================================
// LEVENSPECH — BORDGEOMETRIE
// -----------------------------------------------------------------
// Zet de stukken uit config/board.js om naar een lijst vakjes met een positie (x, y), een id en de
// verbindingen (next), en verzint decor (bomen, dieren, huizen, ...) dat nooit over een weg heen valt.
// Ook: kruisende wegen worden herkend (de latere weg ligt als viaduct over de eerdere, met extra ruimte voor de vakjes),
// de zichtbare rand van het bord wordt uit de wegen berekend (geen lege groene randen) en alle teksten op het bord
// (regio's en bordjes) krijgen een vrije plek: nooit over een weg, vakje of decor heen.
// Geen DOM, dus ook te gebruiken in tests.
//   id van een vakje:  "<stuk-id>:<nummer>"  (bv. "jeugd:0")
// De weg door de punten van een stuk wordt vloeiend gemaakt (Catmull-Rom). Vakjes staan op halve-stap-afstand:
// het punt waar twee stukken elkaar raken ligt tussen het laatste vakje van het ene en het eerste van het andere
// stuk in, zodat de afstand overal ongeveer gelijk is.
// =================================================================

export const TILE = 60;       // vakjesgrootte in bordeenheden
export const ROAD_HALF = 33;  // halve breedte van de weg

function polylineLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i += 1) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return len;
}

function pointAt(points, d) {
  let left = d;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    if (left <= seg || i === points.length - 1) {
      const t = seg ? Math.min(1, left / seg) : 0;
      return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, dx: x1 - x0, dy: y1 - y0 };
    }
    left -= seg;
  }
  return { x: points[0][0], y: points[0][1], dx: 1, dy: 0 };
}

/** Catmull-Rom: een vloeiende lijn door alle punten (begin- en eindpunt blijven exact staan). */
export function smooth(points, steps = 14) {
  if (points.length < 3) return points.map((p) => [...p]);
  const out = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    for (let s = 0; s < steps; s += 1) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      out.push([f(0), f(1)]);
    }
  }
  out.push([...points[points.length - 1]]);
  return out;
}

// ruwe vrije ruimte (straal) die decor nodig heeft, in bordeenheden bij schaal 1
const RADIUS = {
  tree: 36, pine: 32, birch: 30, appletree: 36, palm: 38, bush: 26, rock: 28, stump: 18, mushrooms: 18, flowers: 46, sunflowers: 34, tulips: 58,
  haystack: 30, cows: 62, sheep: 52, fence: 54, barn: 74, windmill: 78, pond: 66, reeds: 22, tent: 52, bench: 30, sign: 24, city: 92,
  hill: 150, houses: 95, church: 95, 'retire-landgoed': 95, 'retire-casino': 95, lake: 105, mountain: 105,
};
const SCALE_RANGE = { tree: [0.9, 1.4], pine: [0.9, 1.4], birch: [0.9, 1.3], appletree: [0.95, 1.25], palm: [1, 1.3], bush: [0.8, 1.3], rock: [0.8, 1.4], hill: [1.1, 1.9], houses: [0.9, 1.2] };

export const SCENERY_RADIUS = RADIUS;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cumulative = (path) => { const c = [0]; for (let i = 1; i < path.length; i += 1) c.push(c[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); return c; };

/** Welke stukken hangen direct aan elkaar (opvolger, voorganger of zus/broer-stuk vanuit dezelfde splitsing)? */
function linkedPairs(board) {
  const targetsOf = (seg) => { const last = seg.spaces[seg.spaces.length - 1]; return last.type === 'fork' ? (last.options || []).map((o) => o.segment) : seg.next || []; };
  const set = new Set();
  const add = (a, b) => { set.add(`${a}|${b}`); set.add(`${b}|${a}`); };
  const preds = new Map();
  board.segments.forEach((seg) => targetsOf(seg).forEach((t) => { add(seg.id, t); (preds.get(t) || preds.set(t, []).get(t)).push(seg.id); }));
  // stukken die uit dezelfde splitsing komen, en stukken die op hetzelfde stuk uitkomen
  board.segments.forEach((seg) => { const t = targetsOf(seg); t.forEach((x) => t.forEach((y) => { if (x !== y) add(x, y); })); });
  preds.forEach((list) => list.forEach((x) => list.forEach((y) => { if (x !== y) add(x, y); })));
  return (a, b) => set.has(`${a}|${b}`);
}

function segHit(p1, p2, p3, p4) {
  const d1x = p2[0] - p1[0]; const d1y = p2[1] - p1[1];
  const d2x = p4[0] - p3[0]; const d2y = p4[1] - p3[1];
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((p3[0] - p1[0]) * d2y - (p3[1] - p1[1]) * d2x) / den;
  const u = ((p3[0] - p1[0]) * d1y - (p3[1] - p1[1]) * d1x) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u, x: p1[0] + d1x * t, y: p1[1] + d1y * t, sin: Math.abs(den) / (Math.hypot(d1x, d1y) * Math.hypot(d2x, d2y)) };
}

/** Zoekt alle plekken waar twee niet-verbonden wegen elkaar kruisen. De weg met de hoogste `layer` (anders de latere in de lijst) ligt erover. */
function findCrossings(board) {
  const linked = linkedPairs(board);
  const out = [];
  const segs = board.segments;
  for (let i = 0; i < segs.length; i += 1) {
    for (let j = i + 1; j < segs.length; j += 1) {
      const A = segs[i]; const B = segs[j];
      const shared = [];
      [A.path[0], A.path[A.path.length - 1]].forEach((pa) => [B.path[0], B.path[B.path.length - 1]].forEach((pb) => { if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 2) shared.push(pa); }));
      const found = [];
      for (let ia = 1; ia < A.path.length; ia += 1) {
        for (let ib = 1; ib < B.path.length; ib += 1) {
          const h = segHit(A.path[ia - 1], A.path[ia], B.path[ib - 1], B.path[ib]);
          if (!h) continue;
          if (shared.some((q) => Math.hypot(q[0] - h.x, q[1] - h.y) < 170)) continue;
          if (found.some((f) => Math.hypot(f.x - h.x, f.y - h.y) < 40)) continue;
          const arcA = A.cum[ia - 1] + (A.cum[ia] - A.cum[ia - 1]) * h.t;
          const arcB = B.cum[ib - 1] + (B.cum[ib] - B.cum[ib - 1]) * h.u;
          found.push({ x: h.x, y: h.y, arcA, arcB, sin: h.sin });
        }
      }
      found.forEach((f) => {
        const upperIsB = (B.layer || 0) >= (A.layer || 0);
        const up = upperIsB ? B : A; const low = upperIsB ? A : B;
        const sin = Math.max(0.5, Math.min(1, f.sin));
        const reach = (ROAD_HALF + 44) / sin; // zo ver moet een vakje van de kruising af blijven
        out.push({ upper: up.id, lower: low.id, x: Math.round(f.x), y: Math.round(f.y), sin: f.sin, reach, arc: { [A.id]: f.arcA, [B.id]: f.arcB }, linkedPair: linked(A.id, B.id) });
      });
    }
  }
  return out;
}

/**
 * Verdeelt n vakjes over de weg. Rond elke kruising blijft een stuk vrij (`H` aan beide kanten); alle ruimte daartussen
 * (ook op het viaduct, tussen twee kruisingen in) wordt gebruikt: elk vrij stuk krijgt zoveel vakjes als er netjes in passen,
 * evenredig met zijn lengte. Zonder kruisingen is het gewoon één stuk met gelijke afstanden.
 */
function tileArcs(total, n, a, b, gaps) {
  const MIN = 76; // kleinste afstand tussen twee vakjes op dezelfde weg
  // vrije stukken = [a, total - b] min de verboden zones
  let windows = [[a, total - b]];
  gaps.forEach((g) => {
    windows = windows.flatMap(([lo, hi]) => {
      const out = [];
      if (g.c - g.H > lo) out.push([lo, Math.min(hi, g.c - g.H)]);
      if (g.c + g.H < hi) out.push([Math.max(lo, g.c + g.H), hi]);
      if (g.c - g.H <= lo && g.c + g.H >= hi) return [];
      return out.length ? out : [[lo, hi]];
    });
  });
  windows = windows.filter(([lo, hi]) => hi - lo >= 40);
  if (!windows.length) windows = [[a, total - b]];
  // aantal vakjes per stuk: gelijke afstand d zoeken zodat het totaal precies n is
  const lenOf = ([lo, hi]) => hi - lo;
  const countAt = (d) => windows.map((w) => Math.max(1, Math.round(lenOf(w) / d)));
  let lo = 30; let hi = 400; let counts = countAt(150);
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    counts = countAt(mid);
    const sum = counts.reduce((x, y) => x + y, 0);
    if (sum > n) lo = mid; else hi = mid;
  }
  counts = countAt(hi);
  let sum = counts.reduce((x, y) => x + y, 0);
  // exact n maken: haal een vakje weg bij het stuk met de kleinste afstand, of voeg er een toe bij het stuk met de grootste
  const spacing = (i) => lenOf(windows[i]) / counts[i];
  while (sum > n) { let k = 0; windows.forEach((_, i) => { if (counts[i] > 1 && (counts[k] <= 1 || spacing(i) < spacing(k))) k = i; }); if (counts[k] <= 1) break; counts[k] -= 1; sum -= 1; }
  while (sum < n) { let k = 0; windows.forEach((_, i) => { if (spacing(i) > spacing(k)) k = i; }); counts[k] += 1; sum += 1; }
  void MIN;
  const arcs = [];
  windows.forEach((w, i) => { for (let j = 0; j < counts[i]; j += 1) arcs.push(w[0] + (lenOf(w) * (j + 0.5)) / counts[i]); });
  return arcs.sort((x, y) => x - y);
}

const rectDist = (r, px, py) => Math.hypot(Math.max(r.x0 - px, 0, px - r.x1), Math.max(r.y0 - py, 0, py - r.y1));

export function layoutBoard(board, { withScenery = true } = {}) {
  const spaces = [];
  const byId = new Map();
  const segIndex = new Map(board.segments.map((s) => [s.id, s]));

  // Hoeveel wegen komen er bij een stuk binnen? (om te weten waar vakjes bij een splitsing/samenkomst uit elkaar moeten)
  const preds = new Map();
  board.segments.forEach((seg) => {
    const lastSpec = seg.spaces[seg.spaces.length - 1];
    const targets = lastSpec.type === 'fork' ? (lastSpec.options || []).map((o) => o.segment) : seg.next || [];
    targets.forEach((t) => preds.set(t, (preds.get(t) || 0) + 1));
  });
  const INSET = 78;

  board.segments.forEach((seg) => {
    seg.path = smooth(seg.points);
    seg.cum = cumulative(seg.path);
    seg.length = seg.cum[seg.cum.length - 1];
  });
  const crossings = findCrossings(board);

  board.segments.forEach((seg) => {
    const total = seg.length;
    const n = seg.spaces.length;
    const startsAtSplit = (preds.get(seg.id) || 0) >= 1 && board.segments.some((o) => {
      const last = o.spaces[o.spaces.length - 1];
      return last.type === 'fork' && (last.options || []).length > 1 && (last.options || []).some((x) => x.segment === seg.id);
    });
    const endsAtJoin = seg.next?.length === 1 && (preds.get(seg.next[0]) || 0) > 1;
    const a = seg.insetStart ?? (startsAtSplit ? INSET : 0);
    const b = seg.insetEnd ?? (endsAtJoin ? INSET : 0);
    // bridgeTiles: de vakjes van een viaduct (de bovenste weg) mogen ook op de brug zelf staan, over de andere weg heen
    const gaps = crossings.filter((c) => c.arc[seg.id] !== undefined && (c.upper === seg.id || c.lower === seg.id) && !(seg.bridgeTiles && c.upper === seg.id)).map((c) => ({ c: c.arc[seg.id], H: c.reach })).sort((x, y) => x.c - y.c);
    const arcs = tileArcs(total, n, a, b, gaps);
    seg.spaces.forEach((spec, i) => {
      const p = pointAt(seg.path, arcs[i]);
      const space = { id: `${seg.id}:${i}`, segment: seg.id, index: i, stage: seg.stage || 'mid', layer: seg.layer || 0, lift: seg.lift || 0, ...spec, x: Math.round(p.x), y: Math.round(p.y), dir: p.dx >= 0 ? 1 : -1, next: [] };
      spaces.push(space);
      byId.set(space.id, space);
    });
  });

  board.segments.forEach((seg) => {
    seg.spaces.forEach((_, i) => {
      const space = byId.get(`${seg.id}:${i}`);
      if (i < seg.spaces.length - 1) space.next = [`${seg.id}:${i + 1}`];
      else space.next = (seg.next || []).map((id) => `${id}:0`).filter((id) => byId.has(id));
    });
  });

  spaces.forEach((s) => {
    if (s.type === 'fork') {
      s.options = (s.options || []).filter((o) => segIndex.has(o.segment)).map((o) => ({ ...o, target: `${o.segment}:0` }));
      s.next = s.options.map((o) => o.target);
    }
  });

  // Naar welke kant kijkt een token die hier stilstaat? Naar het volgende vakje (bij een splitsing: de eerste keuze).
  spaces.forEach((s) => {
    const nx = byId.get(s.next[0]);
    s.facing = nx ? (nx.x < s.x - 1 ? -1 : nx.x > s.x + 1 ? 1 : s.dir) : s.dir;
  });

  // Zichtbare rand van het bord: precies om de wegen heen (geen lege groene randen links en rechts)
  const M = board.margin ?? 105;
  const xs = board.segments.flatMap((sg) => sg.path.map((q) => q[0]));
  const ys = board.segments.flatMap((sg) => sg.path.map((q) => q[1]));
  const view = { x0: Math.floor(Math.min(...xs) - M), x1: Math.ceil(Math.max(...xs) + M), y0: board.minY || 0, y1: Math.ceil(Math.max(...ys) + M) };
  view.w = view.x1 - view.x0; view.h = view.y1 - view.y0;

  // Elk spelerstype begint op zijn eigen weg (student: studieroute, werkend: werkroute)
  const startIds = Object.fromEntries(Object.entries(board.startSegments || { student: board.startSegment, work: board.startSegment }).map(([k, v]) => [k, `${v}:0`]));
  const layout = { spaces, byId, startId: startIds.student || `${board.startSegment}:0`, startIds, segments: board.segments, crossings, view };
  const decor = withScenery ? buildDecor(board, layout) : { scenery: [], labels: [] };
  layout.scenery = decor.scenery;
  layout.labels = decor.labels;
  return layout;
}

// ---------------------------------------------------------------
// Decor + teksten: vaste bezienswaardigheden, labels, automatisch verspreid decor. Nooit op of tegen een weg.
// ---------------------------------------------------------------
function roadSamples(board) {
  const pts = [];
  board.segments.forEach((seg) => seg.path.forEach(([x, y]) => pts.push([x, y])));
  return pts;
}
const clearanceTo = (pts, x, y) => pts.reduce((m, [px, py]) => Math.min(m, Math.hypot(px - x, py - y)), Infinity);

const labelBox = (l) => (l.kind === 'pill'
  ? { x0: l.x - l.w / 2, x1: l.x + l.w / 2, y0: l.y - 16, y1: l.y + 16 }
  : { x0: l.x - l.w / 2, x1: l.x + l.w / 2, y0: l.y - l.size * 0.82, y1: l.y + l.size * 0.2 });
export const labelWidth = (text, size) => Math.ceil(String(text).length * size * 0.74);
export const pillWidth = (text) => Math.ceil(String(text).length * 10.6 + 34);

function buildDecor(board, layout) {
  const { view } = layout;
  const roads = roadSamples(board);
  const roadsExcept = (id) => board.segments.filter((x) => x.id !== id).flatMap((x) => x.path);
  const rand = mulberry(7771);
  const placed = [];
  const labels = [];
  const radius = (it) => (RADIUS[it.type] || 40) * (it.scale || 1);
  const labelFree = (it) => labels.every((l) => rectDist(labelBox(l), it.x, it.y) >= radius(it) * 0.85 + 8);
  const free = (it, extra = 0) => clearanceTo(it.ignoreSeg ? roadsExcept(it.ignoreSeg) : roads, it.x, it.y) >= radius(it) + ROAD_HALF + 6 + extra
    && placed.every((o) => Math.hypot(o.x - it.x, o.y - it.y) >= (radius(o) + radius(it)) * 0.8) && labelFree(it);
  const inside = (it) => it.x > view.x0 + radius(it) * 0.4 + 20 && it.x < view.x1 - radius(it) * 0.4 - 20 && it.y > 20 && it.y < view.y1 - 20;

  (board.landmarks || []).forEach((lm) => {
    let it = { type: lm.type, scale: lm.scale || 1, x: lm.x, y: lm.y, landmark: true, v: lm.v || 0 };
    if (lm.endOf) {
      // vlak voorbij het einde van de weg, in de looprichting
      const seg = board.segments.find((x) => x.id === lm.endOf);
      const a = seg.path[seg.path.length - 2];
      const b = seg.path[seg.path.length - 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      it = { ...it, x: Math.round(b[0] + ((b[0] - a[0]) / len) * lm.distance), y: Math.round(b[1] + ((b[1] - a[1]) / len) * lm.distance), ignoreSeg: seg.id };
    } else if (lm.nearType || lm.nearSegment) {
      const anchor = layout.spaces.find((s2) => s2.type === lm.nearType);
      let best = null;
      for (let d = lm.distance || 120; d <= (lm.distance || 120) + 260 && !best; d += 30) {
        for (let a = 0; a < 360 && !best; a += 20) {
          const cand = { ...it, x: Math.round(anchor.x + Math.cos((a * Math.PI) / 180) * d), y: Math.round(anchor.y + Math.sin((a * Math.PI) / 180) * d) };
          if (free(cand) && inside(cand)) best = cand;
        }
      }
      it = best || { ...it, x: anchor.x, y: anchor.y - 200, unplaced: true };
    } else if (!free(it)) {
      // vaste plek is niet vrij: zoek de dichtstbijzijnde vrije plek eromheen
      let best = null;
      for (let d = 20; d <= 400 && !best; d += 20) {
        for (let a = 0; a < 360 && !best; a += 15) {
          const cand = { ...it, x: Math.round(lm.x + Math.cos((a * Math.PI) / 180) * d), y: Math.round(lm.y + Math.sin((a * Math.PI) / 180) * d) };
          if (free(cand) && inside(cand)) best = cand;
        }
      }
      if (best) it = best;
    }
    placed.push(it);
  });

  // ---- teksten op het bord: elke tekst krijgt een vrije plek -------------------------------------------------
  const labelFreeAt = (l, roadClear) => {
    const box = labelBox(l);
    if (box.x0 < view.x0 + 12 || box.x1 > view.x1 - 12 || box.y0 < 8 || box.y1 > view.y1 - 12) return false;
    if (roads.some(([px, py]) => rectDist(box, px, py) < roadClear)) return false;
    if (labels.some((o) => { const b2 = labelBox(o); return !(box.x1 + 14 < b2.x0 || box.x0 - 14 > b2.x1 || box.y1 + 10 < b2.y0 || box.y0 - 10 > b2.y1); })) return false;
    if (placed.some((o) => rectDist(box, o.x, o.y) < radius(o) * 0.85 + 6)) return false;
    return true;
  };
  // regio-tekst: zo dicht mogelijk bij de gewenste plek, maar vrij van wegen, vakjes en bezienswaardigheden
  (board.labels || []).forEach((def) => {
    const l = { kind: 'region', text: def.text, size: def.size, x: def.x, y: def.y, w: labelWidth(def.text, def.size) };
    let best = null;
    for (let d = 0; d <= 700 && !best; d += 16) {
      for (let k = 0; k < (d ? 28 : 1) && !best; k += 1) {
        const a = (k / 28) * Math.PI * 2;
        const c = { ...l, x: Math.round(def.x + Math.cos(a) * d * 1.3), y: Math.round(def.y + Math.sin(a) * d * 0.8) };
        if (labelFreeAt(c, 56)) best = c;
      }
    }
    labels.push(best || { ...l, unplaced: true });
  });
  // bordje bij een weg (bv. "Platteland"): vlak naast zijn eigen weg, nooit over een weg of vakje heen
  board.segments.filter((sg) => sg.label).forEach((seg) => {
    const l = { kind: 'pill', text: seg.label, segment: seg.id, size: 17, w: pillWidth(seg.label) };
    const mid = pointAt(seg.path, seg.length * (seg.labelAt ?? 0.5));
    const others = roadsExcept(seg.id);
    let best = null;
    // eerst streng (vrije ruimte 50 en zijn eigen weg is het dichtstbij), anders iets soepeler
    [[50, 12], [48, 0], [46, 0]].forEach(([clear, margin]) => {
      for (let d = 70; d <= 360 && !best; d += 10) {
        for (let k = 0; k < 24 && !best; k += 1) {
          const a2 = (k / 24) * Math.PI * 2;
          const c = { ...l, x: Math.round(mid.x + Math.cos(a2) * d * 1.5), y: Math.round(mid.y + Math.sin(a2) * d) };
          if (!labelFreeAt(c, clear)) continue;
          const box = labelBox(c);
          const dOwn = seg.path.reduce((m, [px, py]) => Math.min(m, rectDist(box, px, py)), Infinity);
          const dOther = others.reduce((m, [px, py]) => Math.min(m, rectDist(box, px, py)), Infinity);
          if (dOwn + margin <= dOther) best = c;
        }
      }
    });
    labels.push(best || { ...l, x: Math.round(mid.x), y: Math.round(mid.y - 120), unplaced: true });
  });

  // ---- verspreid decor ------------------------------------------------------------------------------------------
  const specs = Array.isArray(board.scatter) ? board.scatter : Object.entries(board.scatter || {}).map(([type, count]) => ({ type, count }));
  const nearPts = (ids) => board.segments.filter((sg) => ids.includes(sg.id)).flatMap((sg) => sg.path);
  specs.forEach((spec) => {
    const { type, count } = spec;
    const [lo, hi] = spec.scale || SCALE_RANGE[type] || [0.95, 1.15];
    const anchors = spec.near ? nearPts(spec.near) : null;
    const [dMin, dMax] = spec.range || [90, 380];
    let made = 0;
    for (let tries = 0; tries < count * 120 && made < count; tries += 1) {
      const scale = lo + rand() * (hi - lo);
      let x; let y;
      if (anchors?.length) {
        const q = anchors[Math.floor(rand() * anchors.length)];
        const ang = rand() * Math.PI * 2;
        const d = dMin + rand() * (dMax - dMin);
        x = Math.round(q[0] + Math.cos(ang) * d); y = Math.round(q[1] + Math.sin(ang) * d);
      } else { x = Math.round(view.x0 + 40 + rand() * (view.w - 80)); y = Math.round(40 + rand() * (view.y1 - 80)); }
      const it = { type, scale, x, y, v: Math.floor(rand() * 3) };
      if (spec.exclude?.some(([x0, x1, y0, y1]) => it.x >= x0 && it.x <= x1 && it.y >= y0 && it.y <= y1)) continue;
      if (type === 'hill' && it.y - 60 * scale < 16) continue; // een heuvel raakt nooit de lucht
      if (inside(it) && free(it, ['tree', 'pine', 'birch', 'appletree', 'palm'].includes(type) ? 4 : 0)) { placed.push(it); made += 1; }
    }
    if (made < (spec.min ?? 0)) console.warn(`Levenspech: slechts ${made} van ${count} × ${type} geplaatst`);
  });
  return { scenery: placed, labels };
}

/** Controleert het bord. Geeft een lijst problemen (leeg = in orde). */
export function validateBoard(layout, { minDistance = 64 } = {}) {
  const problems = [];
  const { spaces, byId } = layout;
  spaces.forEach((s) => {
    s.next.forEach((id) => { if (!byId.has(id)) problems.push(`${s.id}: verwijst naar onbekend vakje ${id}`); });
    if (s.next.length === 0 && s.type !== 'retire') problems.push(`${s.id}: doodlopend vakje dat geen pensioen is`);
    if (s.next.length > 1 && s.type !== 'fork') problems.push(`${s.id}: meerdere uitgangen maar geen splitsing`);
    if (s.type === 'neutral') problems.push(`${s.id}: rustvakjes bestaan niet meer`);
  });
  for (let i = 0; i < spaces.length; i += 1) {
    for (let j = i + 1; j < spaces.length; j += 1) {
      const d = Math.hypot(spaces[i].x - spaces[j].x, spaces[i].y - spaces[j].y);
      if (d < minDistance) problems.push(`${spaces[i].id} en ${spaces[j].id} liggen te dicht op elkaar (${Math.round(d)})`);
    }
  }
  // bereikbaarheid (vanaf elke start) + regels rond de kerk
  const reach = (from) => { const seen = new Set(); const stack = [...from]; while (stack.length) { const id = stack.pop(); if (seen.has(id)) continue; seen.add(id); stack.push(...byId.get(id).next); } return seen; };
  const all = reach(Object.values(layout.startIds || { s: layout.startId }));
  spaces.forEach((s) => { if (!all.has(s.id)) problems.push(`${s.id}: niet bereikbaar vanaf een start`); });
  Object.entries(layout.startIds || {}).forEach(([k, id]) => { if (!byId.has(id)) problems.push(`start voor ${k} (${id}) bestaat niet`); else if (byId.get(id).type !== 'start') problems.push(`${id} is geen startvakje`); });
  const churches = spaces.filter((s) => s.type === 'church');
  if (churches.length !== 1) problems.push(`er moet precies 1 kerk zijn (nu ${churches.length})`);
  else {
    const after = reach(churches[0].next);
    spaces.forEach((s) => {
      if (after.has(s.id) && s.type === 'love') problems.push(`${s.id}: liefde-vakje na de kerk`);
      if (!after.has(s.id) && (s.type === 'baby' || s.type === 'twins')) problems.push(`${s.id}: kind-vakje vóór de kerk`);
    });
  }
  // wegen: nooit vlak naast elkaar, vakjes nooit op een andere weg, kruisingen schoon en haaks genoeg
  const segs = layout.segments;
  const linkedSeg = (a, b) => {
    const targets = (sg) => { const last = sg.spaces[sg.spaces.length - 1]; return last.type === 'fork' ? (last.options || []).map((o) => o.segment) : sg.next || []; };
    if (targets(a).includes(b.id) || targets(b).includes(a.id)) return true;
    return segs.some((c) => { const t = targets(c); return t.includes(a.id) && t.includes(b.id); }) || segs.some((c) => targets(a).includes(c.id) && targets(b).includes(c.id));
  };
  const crossingPairs = new Set((layout.crossings || []).map((c) => [c.upper, c.lower].sort().join('|')));
  segs.forEach((a, i) => segs.slice(i + 1).forEach((b) => {
    if (linkedSeg(a, b) || crossingPairs.has([a.id, b.id].sort().join('|'))) return;
    let min = Infinity;
    a.path.forEach((p) => b.path.forEach((q) => { min = Math.min(min, Math.hypot(p[0] - q[0], p[1] - q[1])); }));
    if (min < 2 * ROAD_HALF + 28) problems.push(`wegen ${a.id} en ${b.id} liggen te dicht bij elkaar (${Math.round(min)})`);
  }));
  spaces.forEach((s) => {
    segs.forEach((sg) => {
      if (sg.id === s.segment || linkedSeg(sg, segs.find((x) => x.id === s.segment))) return;
      if (segs.find((x) => x.id === s.segment)?.bridgeTiles && (layout.crossings || []).some((c) => c.upper === s.segment && c.lower === sg.id)) return; // vakje op een brug over deze weg
      const dist = clearanceTo(sg.path, s.x, s.y);
      if (dist < ROAD_HALF + 36) problems.push(`${s.id} staat te dicht bij de weg ${sg.id} (${Math.round(dist)})`);
    });
  });
  (layout.crossings || []).forEach((c) => {
    if (c.sin < 0.6) problems.push(`kruising ${c.upper}/${c.lower} bij (${c.x},${c.y}) is te scheef (${Math.round((Math.asin(c.sin) * 180) / Math.PI)}°)`);
    [c.upper, c.lower].forEach((id) => {
      const sg = segs.find((x) => x.id === id);
      const arc = c.arc[id];
      if (arc < c.reach + 40 || arc > sg.length - c.reach - 40) problems.push(`kruising ${c.upper}/${c.lower} ligt te dicht bij het begin of einde van ${id}`);
    });
  });
  // decor: nooit op een weg (of vlak ernaast)
  (layout.scenery || []).forEach((it) => {
    const roads = [];
    layout.segments.forEach((seg) => { if (seg.id !== it.ignoreSeg) seg.path.forEach((p) => roads.push(p)); });
    const r = (RADIUS[it.type] || 40) * (it.scale || 1);
    const c = clearanceTo(roads, it.x, it.y);
    if (c < r + ROAD_HALF) problems.push(`decor ${it.type} (${it.x},${it.y}) ligt op een weg (afstand ${Math.round(c)} < ${Math.round(r + ROAD_HALF)})`);
    if (it.unplaced) problems.push(`decor ${it.type} kon niet naast zijn vakje geplaatst worden`);
  });
  // teksten op het bord: vrij van wegen, vakjes en elkaar
  const all2 = layout.segments.flatMap((sg) => sg.path);
  (layout.labels || []).forEach((l) => {
    if (l.unplaced) problems.push(`tekst "${l.text}" kon niet vrij van wegen geplaatst worden`);
    const box = labelBox(l);
    const d = all2.reduce((m, [px, py]) => Math.min(m, rectDist(box, px, py)), Infinity);
    if (d < 44) problems.push(`tekst "${l.text}" ligt te dicht op een weg (${Math.round(d)})`);
    spaces.forEach((s) => { if (rectDist(box, s.x, s.y) < 40) problems.push(`tekst "${l.text}" overlapt vakje ${s.id}`); });
    (layout.labels || []).forEach((o) => { if (o !== l && o.text > l.text) { const b2 = labelBox(o); if (!(box.x1 < b2.x0 || box.x0 > b2.x1 || box.y1 < b2.y0 || box.y0 > b2.y1)) problems.push(`teksten "${l.text}" en "${o.text}" overlappen`); } });
    if (box.x0 < layout.view.x0 || box.x1 > layout.view.x1 || box.y0 < 0 || box.y1 > layout.view.y1) problems.push(`tekst "${l.text}" valt buiten het bord`);
  });
  return problems;
}
