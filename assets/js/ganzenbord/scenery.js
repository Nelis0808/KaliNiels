// =================================================================
// GANZENBORD — LANDSCHAP EN RESORT (alleen tekenwerk)
// Alles buiten de baan wordt op vrije plekken gezet (free()), zodat er
// nooit iets onder het spelbord verdwijnt.
// =================================================================
import { INK } from './art.js';
import { VIEW } from './geometry.js';

const G = (x, y, inner, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`;
const flower = (c) => `<path d="M0 0v20" stroke="#2f7d43" stroke-width="5"/><path d="M-10-12l5 5 5-9 5 9 5-5q3 18-10 18T-10-12z" fill="${c}"/>`;

// naam: [straal, tekening]
const ITEMS = {
  mill: [85, `<path d="M-30 70L-18-20h36L30 70z" fill="#c8684a"/><path d="M-22-20q22-30 44 0z" fill="#6b4a3a"/><rect x="-9" y="40" width="18" height="30" fill="#6b4a3a"/><g transform="translate(0 -26)"><g class="gb-sails" fill="#fff6dc"><path d="M0-6l8-52h18L4-4zM6 0l52 8v18L4 4zM0 6l-8 52h-18L-4 4zM-6 0l-52-8v-18L-4-4z"/></g></g>`],
  house: [62, `<g class="gb-smoke" fill="#fff" stroke="none" opacity=".85"><circle cx="24" cy="-52" r="6"/><circle cx="32" cy="-66" r="9"/></g><path d="M16-24v-22h13v32" fill="#a4553c"/><path d="M-36 40v-46h72v46z" fill="#ffd9a0"/><path d="M-46-4L0-44l46 40z" fill="#c8482b"/><path d="M-9 40V14h18v26z" fill="#6b4a3a"/><path d="M-29 6h14v14h-14zM15 6h14v14H15z" fill="#ffe680"/>`],
  farm: [70, `<path d="M-48 36v-44l20-22h56l20 22v44z" fill="#c8482b"/><path d="M-54-6l24-30h60l24 30" fill="none" stroke-width="8"/><path d="M-18 36V2h36v34zM-18 2l36 34M18 2l-36 34" fill="#fff6dc"/><circle cy="-14" r="8" fill="#ffe680"/>`],
  tree: [42, `<path d="M-6 36V8h12v28z" fill="#8a5a34"/><path d="M-28 6q-14-24 10-28 0-22 24-16 24-4 20 20 20 22-8 28-22 12-46-4z" fill="#3f9e4d"/><g fill="#e0433a" stroke-width="2"><circle cx="-10" cy="-10" r="5"/><circle cx="12" cy="-20" r="5"/><circle cx="13" cy="2" r="5"/></g>`],
  pine: [34, `<path d="M-5 34v-14h10v14z" fill="#8a5a34"/><path d="M-28 22L0-16l28 38zM-23-2L0-36 23-2z" fill="#2f7d43"/>`],
  bush: [24, `<path d="M-22 12q-8-18 10-18 4-14 18-8 18-4 14 12 10 10-6 14z" fill="#59ad4a"/>`],
  tulips: [52, Array.from({ length: 8 }, (_, i) => `<g transform="translate(${(i % 4) * 26 - 39} ${Math.floor(i / 4) * 32 - 14})">${flower(['#ff6b6b', '#ffd23f', '#ff8fd0', '#8b55c7'][Math.floor(i / 2) % 4])}</g>`).join('')],
  daisy: [12, `<g fill="#fff" stroke-width="1.5"><circle cx="-6" r="4"/><circle cx="6" r="4"/><circle cy="-6" r="4"/><circle cy="6" r="4"/><circle r="3.5" fill="#ffd23f"/></g>`],
  rock: [20, `<path d="M-18 10q-4-18 12-20 12-10 18 6 12 4 6 14z" fill="#b9bfca"/>`],
  pond: [92, `<ellipse rx="82" ry="42" fill="#4fc3e8"/><g fill="#2fa84f"><ellipse cx="-34" cy="-8" rx="20" ry="10"/><ellipse cx="26" cy="14" rx="18" ry="9"/></g><g fill="#ff8fd0"><circle cx="-28" cy="-12" r="7"/><circle cx="32" cy="9" r="6"/></g><path d="M58-26v-36M70-20v-28" stroke="#3f7d43" stroke-width="5"/><path d="M58-52v-18M70-42v-16" stroke="#8a5230" stroke-width="10"/>`],
  picnic: [66, `<path d="M-58 16l28-32h88l-28 32z" fill="#fff6dc"/><path d="M-39 16l28-32M-10 16l20-32M19 16l20-32M-44 0h88" stroke="#e0433a" stroke-width="7"/><path d="M-12-4h32l-5 16H-7z" fill="#d99a55"/><path d="M-6-4q10-22 20 0" fill="none"/>`],
  hay: [30, `<circle r="24" fill="#f2cf73"/><path d="M0 0q8-6 10 2t-10 12-20-10 12-22" fill="none" stroke="#c89a3c"/>`],
};

/** Vaste, herhaalbare "toevalsgetallen": het landschap ziet er elk potje hetzelfde uit. */
function seeded(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

export function scenery(layout, mode) {
  const { x: cx, y: cy, half } = layout.center;
  const outer = 445 + Math.min(130, 260 / mode.laps) / 2;
  const placed = [];
  const clearOfTrack = (x, y, r) => Math.hypot(x - Math.max(cx - half, Math.min(cx + half, x)), y - cy) > outer + r + 8;
  const free = (x, y, r) => clearOfTrack(x, y, r) && placed.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + r);
  const out = [];
  const mills = [];
  const shade = seeded(23);
  /** Bloemen blijven per twee dezelfde kleur, maar de volgorde verschilt per perkje. */
  const tulips = () => {
    const colors = ['#ff6b6b', '#ffd23f', '#ff8fd0', '#8b55c7', '#ff9f1c', '#ffffff', '#4fa8ff'];
    for (let i = colors.length - 1; i > 0; i -= 1) { const j = Math.floor(shade() * (i + 1)); [colors[i], colors[j]] = [colors[j], colors[i]]; }
    return Array.from({ length: 8 }, (_, i) => `<g transform="translate(${(i % 4) * 26 - 39} ${Math.floor(i / 4) * 32 - 14})">${flower(colors[Math.floor(i / 2)])}</g>`).join('');
  };
  const add = (name, x, y, k = 1) => {
    const [radius, fixed] = ITEMS[name];
    let art = fixed;
    const r = radius * k;
    if (!free(x, y, r)) return false;
    placed.push({ x, y, r });
    if (name === 'tulips') art = tulips();
    if (name === 'mill') { // de wieken draaien als losse laag, dat hapert niet
      mills.push({ x, y: y - 26 * k, k });
      art = art.slice(0, art.indexOf('<g transform="translate(0 -26)">'));
    }
    // Hectisch: geen hooirollen en niet het huis linksonder (de plek blijft bezet, dus de rest schuift niet)
    const hidden = mode.id === 'hectisch' && (name === 'hay' || (name === 'house' && x < 0 && y > 1100));
    // bomen linksboven iets onder het hek houden
    const low = (name === 'tree' || name === 'pine') && x < W / 2 && y > 0 && y < 170 ? 170 : y;
    if (!hidden) out.push({ y: low, svg: G(x, low, art, k) });
    return true;
  };
  // grote blikvangers in de hoeken
  const W = VIEW.w; const H = VIEW.h;
  add('mill', 130, 130); add('farm', 290, 90); add('tulips', 100, 300);
  add('house', W - 200, 100); add('mill', W - 95, 290); add('tulips', W - 320, 80);
  add('pond', 120, H - 110); add('picnic', 330, H - 70); add('hay', 80, H - 280); add('hay', 130, H - 300);
  add('house', W - 120, H - 190); add('farm', W - 300, H - 90); add('tulips', W - 90, H - 60);

  const rnd = seeded(7);
  const scatter = (names, count, x0, y0, x1, y1) => {
    for (let i = 0, ok = 0; i < count * 12 && ok < count; i += 1) {
      const name = names[Math.floor(rnd() * names.length)];
      const x = x0 + rnd() * (x1 - x0); const y = y0 + rnd() * (y1 - y0);
      const r = ITEMS[name][0];
      if (x0 === 0 && (x < r || x > W - r || y < r || y > H - r)) continue; // binnen het hek
      if (x0 < 0 && x > -r && x < W + r && y > -r && y < H + r) continue;   // buiten het hek
      if (add(name, Math.round(x), Math.round(y), 0.85 + rnd() * 0.3)) ok += 1;
    }
  };
  scatter(['tree', 'pine', 'bush', 'tulips', 'rock'], 45, 0, 0, W, H);
  scatter(['daisy'], 50, 0, 0, W, H);
  // ook buiten het hek is er platteland, voor als je helemaal uitzoomt
  scatter(['tree', 'pine', 'tree', 'bush', 'house', 'pond', 'tulips', 'mill', 'hay'], 60, -400, -300, W + 400, H + 300);
  return { svg: out.sort((a, b) => a.y - b.y).map((o) => o.svg).join(''), mills };
}

/** Houten hek om het speelveld; hier kaatst de dobbelsteen tegenaan. */
export function border() {
  const { w, h } = VIEW;
  const posts = [];
  for (let x = 0; x <= w; x += 100) posts.push([x, 0], [x, h]);
  for (let y = 100; y < h; y += 100) posts.push([0, y], [w, y]);
  return `<rect x="10" y="10" width="${w - 20}" height="${h - 20}" rx="18" fill="none" stroke="#b9844f" stroke-width="14"/>
    <rect x="10" y="10" width="${w - 20}" height="${h - 20}" rx="18" fill="none" stroke="${INK}" stroke-width="3"/>
    ${posts.map(([x, y]) => `<rect x="${Math.min(w - 24, Math.max(0, x - 12))}" y="${Math.min(h - 24, Math.max(0, y - 12))}" width="24" height="24" rx="6" fill="#8a5230" stroke="${INK}" stroke-width="3"/>`).join('')}`;
}

// ---- resort in het midden ---------------------------------------------
// Past altijd tussen y-175 en y+108 (de krapste binnenruimte), dus nooit over de vakken.
const palm = (x, y, k) => G(x, y, `<path d="M-6 0q14-40 0-92h11q16 50 4 92z" fill="#b9844f"/><path d="M-4-20h9M-3-40h10M-4-60h10" stroke="#8a5230" fill="none"/><path d="M2-92q-30-20-52 6 26-6 50 2-20 2-30 30 20-22 36-24 16 2 30 26-2-30-24-34 22-6 44 8-16-30-54-14z" fill="#35a853"/><circle cx="-3" cy="-87" r="6" fill="#8a5230"/><circle cx="9" cy="-86" r="6" fill="#8a5230"/>`, k);
const lounger = (x, y, c) => G(x, y, `<path d="M-30 8h44l18-24 10 5-19 29h-53z" fill="${c}"/><path d="M-26 18v10M14 18v10" stroke-width="5"/><path d="M-22 8l-3 10M-6 8l-3 10M10 8l-3 10" stroke="#fff" stroke-width="3"/>`, 0.85);
const parasol = (x, y, c) => G(x, y, `<path d="M0 0v62" stroke="#8a5230" stroke-width="6"/><path d="M-42 6q4-34 42-34T42 6q-10-8-21 0-10-8-21 0-11-8-21 0-11-8-21 0z" fill="${c}"/><path d="M-21 6q2-28 21-34 19 6 21 34-11-8-21 0-11-8-21 0z" fill="#fff6dc"/>`, 0.85);
// zwembadtrap in perspectief: de achterste leuning is kleiner, de treden onder water vervagen
const poolLadder = (x, y) => `<g transform="translate(${x} ${y})" fill="none" stroke-linecap="round">
  <g stroke="#dfe9f2" opacity=".5" stroke-width="5"><path d="M-24 20h17M-30 33h19M-36 47h21"/></g>
  <path d="M16-6C12-30-8-30-10-8L-20 30" stroke="${INK}" stroke-width="8"/><path d="M16-6C12-30-8-30-10-8L-20 30" stroke="#c5d2dd" stroke-width="4"/>
  <path d="M26 20C22-10-2-10-6 18L-19 56" stroke="${INK}" stroke-width="10"/><path d="M26 20C22-10-2-10-6 18L-19 56" stroke="#f4f8fb" stroke-width="5"/>
  <ellipse cx="16" cy="-6" rx="5" ry="3" fill="#8b97a5"/><ellipse cx="26" cy="20" rx="6" ry="3.5" fill="#8b97a5"/></g>`;

export function resort(layout, last) {
  const { x, y } = layout.center;
  const win = (wx, wy) => `<path d="M${wx} ${wy}v-14q11-12 22 0v14z" fill="#8fd8ff"/><path d="M${wx + 11} ${wy}v-22" fill="none" stroke-width="2"/>`;
  const flags = Array.from({ length: 11 }, (_, i) => {
    const f = (i + 0.5) / 11; const px = x - 215 + 420 * f; const py = y - 150 + 64 * f * (1 - f);
    return `<path d="M${px - 12} ${py}h24l-12 24z" fill="${['#e0433a', '#ffd23f', '#2f7fd8', '#2fa84f', '#ec6fa8'][i % 5]}" stroke="${INK}" stroke-width="2.5"/>`;
  }).join('');
  const pole = (px) => G(px, y, `<path d="M-6-60v-92h12v92z" fill="#b9844f"/><circle cy="-156" r="7" fill="#ffd23f"/>`);
  const pool = `M${x - 165} ${y - 48}h320q34 0 34 34v70q0 40-40 40h-170q-36 0-54-12t-60-10q-60 2-60-38v-46q0-38 30-38z`;
  return `
    <g transform="translate(-30 0)">
    <!-- vlonder met zwembad -->
    <path d="M${x - 228} ${y - 66}h448v172h-448z" fill="#e2b57c" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="${Array.from({ length: 14 }, (_, i) => `M${x - 198 + i * 30} ${y - 66}v172`).join('')}" stroke="#c4935c" stroke-width="2"/>
    <path d="${pool}" fill="#35c3e0" stroke="#fff6dc" stroke-width="12"/>
    <path d="${pool}" fill="none" stroke="${INK}" stroke-width="3"/>
    <g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"><path d="M${x - 150} ${y - 20}q14-10 28 0t28 0M${x + 60} ${y + 70}q14-10 28 0t28 0M${x - 40} ${y + 30}q14-10 28 0M${x + 100} ${y - 20}q14-10 28 0"/></g>
    ${poolLadder(x + 184, y)}
    ${pole(x - 215)}${pole(x + 205)}
    <path d="M${x - 215} ${y - 150}q210 32 420 0" fill="none" stroke="${INK}" stroke-width="3"/>${flags}
    ${palm(x + 206, y + 100, 0.8)}
    </g>

    <!-- finishbord links -->
    ${G(x - 325, y - 16, `<path d="M0 0v78" stroke="#8a5230" stroke-width="10"/><circle cy="-34" r="54" fill="#fff6dc"/><circle cy="-34" r="44" fill="#ffd23f"/>`)}
    <text x="${x - 325}" y="${y - 33}" class="gb-finish">${last}</text>
    ${palm(x - 440, y - 18, 0.8)}${parasol(x - 480, y + 30, '#ff6b6b')}${lounger(x - 405, y + 75, '#2f7fd8')}${lounger(x - 318, y + 96, '#2fa84f')}

    <!-- hotel met naambord rechts -->
    ${G(x + 325, y, `<path d="M-85 62v-112h170v112z" fill="#ffe3b0"/><path d="M-96-50l18-32H78l18 32z" fill="#c8482b"/>
      ${win(-70, -16)}${win(-36, -16)}${win(14, -16)}${win(50, -16)}${win(-70, 32)}${win(50, 32)}
      <path d="M-20 62V22q20-22 40 0v40z" fill="#8a5230"/><circle cx="12" cy="44" r="3" fill="#ffd23f"/>
      <path d="M-30 14h60l8 14h-76z" fill="#2f7fd8"/>
      <path d="M-50-80v-20M50-80v-20" stroke="#8a5230" stroke-width="6"/>
      <rect x="-88" y="-150" width="176" height="54" rx="10" fill="#6b4a3a"/>`)}
    <text x="${x + 325}" y="${y - 127}" class="gb-hotel">Resort</text><text x="${x + 325}" y="${y - 105}" class="gb-hotel">De Gouden Gans</text>`;
}
