// =================================================================
// LEVENSPECH — INGEBOUWDE TEKENINGEN (SVG)
// -----------------------------------------------------------------
// Alle standaardplaatjes zijn zelf getekend (geen bestanden nodig):
// karakters, voertuigen mét inzittenden, huizen, biljetten, de kerk en
// decor voor het bord. Eigen afbeeldingen (Cloudflare) vervangen deze
// zodra ze er zijn; zie assets.js.
// =================================================================

import { escapeHtml } from '../modules/utils.js';

export function shade(hex, pct) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(pct < 0 ? c * (1 + pct) : c + (255 - c) * pct)));
  return `#${[n >> 16, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('')}`;
}

let uidCounter = 0;
const uid = (p = 'u') => `${p}${(uidCounter += 1)}`;

/** SVG-tekst -> data-URI, voor <img> en als noodplaatje. */
export const svgToDataUri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

// ---------------------------------------------------------------
// Karakters (bustje in een vak van 64 × 64)
// ---------------------------------------------------------------
export function characterInner(a, { shirt = '#3b82f6', kind = 'adult' } = {}) {
  const skin = a.skin || '#f1c27d';
  const hair = a.hair || '#4a2c12';
  const style = a.hairStyle || 'short';
  const acc = a.accessory || 'none';
  const dark = shade(skin, -0.35);
  const top = `<path d="M17 27 Q15 9 32 9 Q49 9 47 27 Q41 17 32 17 Q23 17 17 27Z" fill="${hair}"/>`;
  let back = '';
  let front = '';
  if (style === 'long') { back = `<path d="M15 30 Q12 6 32 7 Q52 6 49 30 L52 56 L12 56Z" fill="${hair}"/>`; front = top; }
  else if (style === 'short') front = top;
  else if (style === 'bun') front = `${top}<circle cx="32" cy="8" r="6.5" fill="${hair}"/>`;
  else if (style === 'curly') front = `<g fill="${hair}"><circle cx="19" cy="22" r="7"/><circle cx="24" cy="13" r="7.5"/><circle cx="32" cy="10" r="7.5"/><circle cx="40" cy="13" r="7.5"/><circle cx="45" cy="22" r="7"/></g>`;
  else if (style === 'mohawk') front = `<path d="M27 19 Q26 4 32 3 Q38 4 37 19 Q32 15 27 19Z" fill="${hair}"/>`;

  let accessory = '';
  if (acc === 'glasses') accessory = '<g fill="none" stroke="#222" stroke-width="1.8"><circle cx="26" cy="26.5" r="4.6"/><circle cx="38" cy="26.5" r="4.6"/><path d="M30.6 26 H33.4"/></g>';
  else if (acc === 'sunglasses') accessory = '<g fill="#161616"><rect x="20.5" y="22.5" width="11.5" height="8" rx="3"/><rect x="32" y="22.5" width="11.5" height="8" rx="3"/><rect x="30" y="24.5" width="4" height="1.8"/></g>';
  else if (acc === 'cap') accessory = `<path d="M17 23 Q17 8 32 8 Q47 8 47 23Z" fill="${shirt}"/><path d="M31 21 H54 Q55 25 50 25 H31Z" fill="${shade(shirt, -0.25)}"/>`;
  else if (acc === 'crown') accessory = '<path d="M19 15 L22 3 L28 11 L32 1 L36 11 L42 3 L45 15Z" fill="#f5c518" stroke="#c8981a" stroke-width="1"/>';
  else if (acc === 'headband') accessory = `<path d="M17 21 Q32 12 47 21" fill="none" stroke="${shirt}" stroke-width="4.5" stroke-linecap="round"/>`;

  // Kinderen: een jongetje is stoerder (dikkere wenkbrauwen, plukje haar, streepjestrui), een meisje vrouwelijker (wimpers, strik, kraagje)
  const boy = kind === 'child' && a.gender === 'm';
  const girl = kind === 'child' && a.gender === 'f';
  let genderFace = '';
  let genderTop = '';
  let genderShirt = '';
  if (boy) {
    genderFace = `<path d="M21.5 21.8 L29.5 20.6 M34.5 20.6 L42.5 21.8" stroke="${shade(hair, -0.2)}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
    if (style === 'short' && acc !== 'cap') genderTop = `<path d="M30 9.5 Q28 3.5 34 4.5 Q32.5 7 35 9.5Z" fill="${hair}"/>`;
    genderShirt = `<path d="M10.5 56 Q32 51 53.5 56 M9.5 61 Q32 56 54.5 61" stroke="#fff" stroke-opacity=".55" stroke-width="2.6" fill="none"/>`;
  } else if (girl) {
    genderFace = acc === 'sunglasses' ? '' : '<path d="M23.6 25 L21.9 23.4 M26 24.2 L26 22.2 M28.4 25 L30.1 23.4 M35.6 25 L33.9 23.4 M38 24.2 L38 22.2 M40.4 25 L42.1 23.4" stroke="#222" stroke-width="1.1" stroke-linecap="round" fill="none"/><path d="M28 33.4 Q32 37.8 36 33.4" fill="none" stroke="#e0607a" stroke-width="1.2" stroke-linecap="round"/>';
    if (acc !== 'headband') genderTop = '<g><path d="M20 12.5 L11.5 7 L12.5 18Z M20 12.5 L28.5 7 L27.5 18Z" fill="#ff5fa2" stroke="#d93a85" stroke-width=".8" stroke-linejoin="round"/><circle cx="20" cy="12.5" r="2.8" fill="#e0407f"/></g>';
    genderShirt = '<path d="M17 47 Q20 53 25 49 Q28.5 54 32 50 Q35.5 54 39 49 Q44 53 47 47 Q44 44 32 43.5 Q20 44 17 47Z" fill="#fff" fill-opacity=".85"/>';
  }
  const cheeks = kind === 'adult' ? '' : '<circle cx="22.5" cy="31" r="3" fill="#ff8aa0" opacity=".55"/><circle cx="41.5" cy="31" r="3" fill="#ff8aa0" opacity=".55"/>';
  const eyes = acc === 'sunglasses' ? '' : `<circle cx="26" cy="26.5" r="${kind === 'adult' ? 1.9 : 2.4}" fill="#222"/><circle cx="38" cy="26.5" r="${kind === 'adult' ? 1.9 : 2.4}" fill="#222"/>`;
  return `${back}
    <path d="M8 64 Q9 45 32 43 Q55 45 56 64Z" fill="${shirt}"/>${genderShirt}
    <path d="M25 43 Q32 50 39 43" fill="${shade(skin, -0.12)}"/>
    <rect x="27" y="36" width="10" height="9" rx="3" fill="${dark}" opacity=".55"/>
    <circle cx="32" cy="27" r="15" fill="${skin}"/>
    ${cheeks}${eyes}${genderFace}
    <path d="M27 33 Q32 37.5 37 33" fill="none" stroke="#7a3b2e" stroke-width="1.8" stroke-linecap="round"/>
    ${front}${genderTop}${accessory}`;
}

export function characterSvg(a, opts = {}) {
  const { size = 64, title = '' } = opts;
  return `<svg class="lp-char" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="${escapeHtml(title)}">${characterInner(a, opts)}</svg>`;
}

const hashHue = (s) => [...String(s)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);

/** Hoofdlijst van wie er in het voertuig zit: speler, partner, kinderen (in die volgorde). */
export function passengersOf(p) {
  const list = [{ ...p.avatar, shirt: p.color, kind: 'adult', name: p.name }];
  if (p.partner) list.push({ ...p.partner, shirt: shade(p.color, 0.4), kind: 'adult' });
  p.children.forEach((c) => list.push({ ...c, shirt: hslToHex(hashHue(c.id || c.name)), kind: 'child' }));
  return list;
}
function hslToHex(h) {
  const s = 0.7; const l = 0.62;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

// ---------------------------------------------------------------
// Voertuigen (vak van 200 × 100)
// ---------------------------------------------------------------
const wheel = (cx) => `<g><circle cx="${cx}" cy="80" r="13" fill="#222"/><circle cx="${cx}" cy="80" r="6.5" fill="#cfd4da"/><circle cx="${cx}" cy="80" r="2.2" fill="#777"/></g>`;

// Mini Cooper 3-deurs, op de verhoudingen van de foto: korte, bijna verticale achterkant, lange lage cabine met één stijl
// (de B-stijl) die precies op de deurlijn zit, grote voorruit, wielen aan de uiterste hoeken. Alle maten in een vak van 200 × 100.
const MINI0 = { rearX: 42.2, frontX: 161.4, wy: 79, tire: 15, rim: 10.8, belt: 47.7, roof: 26, pillarL: 76.5, pillarR: 81.5 };
// Zwarte wielkasten (de "kappen" om de banden): lopen van de bovenkant van de boog helemaal door tot de onderkant van de auto (y = MINI.bottom)
const MINI = { ...MINI0, bottom: 85.5, sillTop: 80.2 };
const miniArch = (cx) => `M${cx - 20} ${MINI.bottom} V${MINI.wy} A20 20 0 0 1 ${cx + 20} ${MINI.wy} V${MINI.bottom}Z`;
const MINI_ARCHES = `${miniArch(MINI.rearX)} ${miniArch(MINI.frontX)}`;
// Zwarte instaprand langs de onderkant, tussen de twee kappen
const MINI_SILL = `<path d="M${MINI.rearX + 20} ${MINI.sillTop} H${MINI.frontX - 20} V${MINI.bottom} H${MINI.rearX + 20}Z" fill="#26262b"/>`;
const miniRim = (cx) => `<g><circle cx="${cx}" cy="${MINI.wy}" r="${MINI.tire}" fill="#202024"/><circle cx="${cx}" cy="${MINI.wy}" r="${MINI.rim}" fill="#dfe3e8"/><g stroke="#8b929b" stroke-width="1.3" stroke-linecap="round">${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return `<path d="M${cx} ${MINI.wy} L${(cx + Math.cos(a) * (MINI.rim - 0.8)).toFixed(1)} ${(MINI.wy + Math.sin(a) * (MINI.rim - 0.8)).toFixed(1)}"/>`; }).join('')}</g><circle cx="${cx}" cy="${MINI.wy}" r="3.2" fill="#6f767f"/><circle cx="${cx}" cy="${MINI.wy}" r="${MINI.rim}" fill="none" stroke="#aeb4bb" stroke-width="1"/></g>`;
const MINI_WHEELS = `${miniRim(MINI.rearX)}${miniRim(MINI.frontX)}`;
// Lage carrosserie (zelfde vorm voor de achter- en de voorlaag)
// (dun randje in een iets donkerder tint, zodat ook een witte of lichtblauwe auto tegen de achtergrond blijft staan)
const miniLower = (c) => `<path d="M20.5 70 Q19 52 25 48.6 Q27 47.7 31 47.7 L142 47.7 L151 48.4 Q171 50.5 182 56.5 Q190 60.5 191 68 L191.3 80 Q191.3 85.5 186 85.5 L24.5 85.5 Q19.5 85.5 19.5 80Z" fill="${c}" stroke="${shade(c, -0.22)}" stroke-width=".7" stroke-linejoin="round"/>`;
const miniFront = (c) => `
    ${miniLower(c)}
    <path d="${MINI_ARCHES}" fill="#26262b"/>${MINI_SILL}${MINI_WHEELS}
    <path d="M${(MINI.pillarL + MINI.pillarR) / 2} ${MINI.belt + 0.5} V${MINI.sillTop}" stroke="${shade(c, -0.3)}" stroke-width="1.5" fill="none"/>
    <path d="M131.5 ${MINI.belt + 1} Q133 62 130.5 78" stroke="${shade(c, -0.3)}" stroke-width="1.5" fill="none"/>
    <rect x="83" y="53" width="10.5" height="3" rx="1.5" fill="#e8ebef" stroke="#9aa2ab" stroke-width=".6"/>
    <path d="M117 41 Q121 39.5 126.5 43 L127 52.5 Q123 55 118.5 53Z" fill="#1d1d21"/>
    <ellipse cx="180.5" cy="59.5" rx="6.2" ry="8" transform="rotate(-18 180.5 59.5)" fill="#e2e6ea" stroke="#8f98a3" stroke-width="1.4"/><ellipse cx="180.5" cy="59.5" rx="4" ry="5.8" transform="rotate(-18 180.5 59.5)" fill="#fff6c4"/>
    <path d="M184 70.5 H191 V77 H185Z" fill="#26262b"/>
    <rect x="20" y="52" width="5.6" height="12" rx="2.5" fill="#d9363a" stroke="#9c2327" stroke-width="1"/>`;

const VEHICLE_ART = {
  // Mini Cooper 3-deurs (zijaanzicht, naar rechts): effen lak, dak in de kleur van de auto met zwarte raamstijlen, één lange deur,
  // ronde koplamp, zwarte wielkasten die tot onderaan doorlopen, een zwarte instaprand en zilveren lichtmetalen velgen.
  // Geen vlag, geen strepen of stickers, geen antenne.
  mini: (c) => `
    ${miniLower(c)}
    <path d="M27 ${MINI.belt} L32.5 29.5 Q34 26 40 26 L117.5 26 Q123 26 126 29.5 L145 ${MINI.belt}Z" fill="#1d1d21"/>
    <path d="M32.6 29 Q34 26 40 26 L117.5 26 Q123 26 125.6 29Z" fill="${c}" stroke="${shade(c, -0.22)}" stroke-width=".5"/>
    <path d="M30 ${MINI.belt - 0.5} L35.5 31.5 L${MINI.pillarL} 31.5 L${MINI.pillarL} ${MINI.belt - 0.5}Z" fill="#b9cdd9"/>
    <path d="M${MINI.pillarR} ${MINI.belt - 0.5} L${MINI.pillarR} 31 L118.5 31 L127.5 ${MINI.belt - 0.5}Z" fill="#b9cdd9"/>
    <path d="M122 28.5 L143 ${MINI.belt - 1} L131 ${MINI.belt - 1}Z" fill="#46565f"/>
    ${miniFront(c).replace(/^\s*/, '')}`,
  compact: (c) => `
    <path d="M8 66 Q8 52 24 51 L170 51 Q192 52 192 66 L192 74 Q192 78 187 78 L13 78 Q8 78 8 74Z" fill="${c}"/>
    <path d="M40 53 L58 21 Q60 18 64 18 L138 18 Q142 18 145 21 L163 53Z" fill="${c}"/>
    <path d="M48 52 L63 25 L139 25 L156 52Z" fill="#cfe9fb"/>
    <path d="M63 25 L70 52 M101 25 V52" stroke="${c}" stroke-width="3.5" fill="none"/>
    <rect x="178" y="58" width="12" height="7" rx="3" fill="#fff3a3"/><rect x="9" y="60" width="8" height="6" rx="2" fill="#ff6b6b"/>
    <rect x="12" y="70" width="176" height="5" fill="${shade(c, -0.25)}"/>${wheel(50)}${wheel(152)}`,
  motor: (c) => `
    <path d="M8 66 Q10 48 38 46 L92 48 L96 66 Q62 82 14 74Z" fill="${c}"/>
    <path d="M14 66 Q50 74 92 62" fill="none" stroke="${shade(c, 0.45)}" stroke-width="3" opacity=".8"/>
    <ellipse cx="58" cy="49" rx="25" ry="5.5" fill="#2a2a2a"/>
    <path d="M96 62 L112 52 M92 70 L108 70" stroke="#444" stroke-width="4" stroke-linecap="round"/>
    <path d="M104 74 L132 54 L168 56 M132 54 L146 76" stroke="#555" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M110 56 Q126 40 150 46 L160 56 L112 62Z" fill="${c}" stroke="${shade(c, -0.3)}" stroke-width="2"/>
    <path d="M100 52 Q112 44 128 46 L124 56 L102 58Z" fill="#2a2a2a"/>
    <path d="M160 52 L168 36 M158 36 L180 36" stroke="#444" stroke-width="4" stroke-linecap="round"/>
    <circle cx="176" cy="52" r="8" fill="#fff6c4" stroke="#888" stroke-width="2"/>
    ${wheel(106).replace('r="13"', 'r="14"')}${wheel(170).replace('r="13"', 'r="14"')}
    <g><circle cx="40" cy="82" r="11" fill="#222"/><circle cx="40" cy="82" r="5.5" fill="#cfd4da"/></g>`,
  // Sportwagen als open roadster: de twee inzittenden zitten in een open cockpit met een laag voorruitje
  sports: (c) => `
    <path d="M6 70 Q8 58 30 56 L70 54 L140 54 L162 54 L186 58 Q196 62 196 70 L196 74 Q196 78 191 78 L11 78 Q6 78 6 74Z" fill="${c}"/>
    <path d="M66 54 Q68 48 78 48 L134 48 Q140 48 142 54Z" fill="#2b2b31"/>
    <path d="M140 54 L152 41 Q154 39 156 41 L166 54Z" fill="#cfe9fb" stroke="#2b2b31" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M10 56 L16 48 H34 L38 56Z" fill="${shade(c, -0.3)}"/>`,
  minivan: (c) => `
    <path d="M6 68 Q6 50 22 49 L176 49 Q194 50 194 66 L194 74 Q194 78 189 78 L11 78 Q6 78 6 74Z" fill="${c}"/>
    <path d="M14 51 L24 16 Q26 12 31 12 L148 12 Q156 12 162 20 L180 51Z" fill="${c}"/>
    <path d="M20 50 L29 19 L148 19 Q153 19 157 25 L172 50Z" fill="#cfe9fb"/>
    <path d="M64 19 V50 M104 19 V50 M138 19 V50" stroke="${c}" stroke-width="3.5" fill="none"/>
    <rect x="183" y="56" width="10" height="7" rx="3" fill="#fff3a3"/><rect x="7" y="58" width="8" height="6" rx="2" fill="#ff6b6b"/>
    <rect x="10" y="68" width="180" height="5" fill="${shade(c, -0.25)}"/>${wheel(46)}${wheel(156)}`,
};

// Optionele voorgrondlaag per voertuig: wordt NA de inzittenden getekend, zodat zij achter het portier zitten
// (alleen hun hoofd en schouders boven de raamlijn zijn zichtbaar). Voertuigen zonder voorgrond tonen hun inzittenden erbovenop.
const VEHICLE_FRONT = {
  mini: (c) => miniFront(c),
  minivan: (c) => `
    <path d="M6 68 Q6 51 22 50 L176 50 Q194 51 194 66 L194 74 Q194 78 189 78 L11 78 Q6 78 6 74Z" fill="${c}"/>
    <rect x="10" y="68" width="180" height="5" fill="${shade(c, -0.25)}"/>
    <path d="M60 51 V76 M112 51 V76 M150 51 V76" stroke="${shade(c, -0.22)}" stroke-width="1.5" fill="none"/>
    <rect x="183" y="56" width="10" height="7" rx="3" fill="#fff3a3"/><rect x="7" y="58" width="8" height="6" rx="2" fill="#ff6b6b"/>${wheel(46)}${wheel(156)}`,
  sports: (c) => `
    <path d="M6 70 Q8 58 30 56 L70 54.5 L140 54.5 L162 54.5 L186 58 Q196 62 196 70 L196 74 Q196 78 191 78 L11 78 Q6 78 6 74Z" fill="${c}"/>
    <path d="M14 62 H190" stroke="${shade(c, 0.35)}" stroke-width="2.5" opacity=".7"/>
    <path d="M78 55 H132" stroke="${shade(c, -0.25)}" stroke-width="1.4"/>
    <rect x="184" y="60" width="11" height="5" rx="2.5" fill="#fff3a3"/><rect x="7" y="62" width="8" height="5" rx="2" fill="#ff6b6b"/>${wheel(48)}${wheel(152)}`,
  motor: (c) => `
    <path d="M10 63 Q12 51 36 50.5 L93 51.5 L96 66 Q62 82 14 74Q8 70 10 63Z" fill="${c}"/>
    <path d="M14 66 Q50 74 92 62" fill="none" stroke="${shade(c, 0.45)}" stroke-width="3" opacity=".8"/>
    <g><circle cx="40" cy="82" r="11" fill="#222"/><circle cx="40" cy="82" r="5.5" fill="#cfd4da"/></g>`,
};

/**
 * Voertuig met inzittenden.
 *   def         voertuig uit de config (art, seats, capacity, ...)
 *   color       lakkleur (spelerskleur)
 *   passengers  [{skin,hair,hairStyle,accessory,shirt,kind}]  (eerste = bestuurder)
 *   image       (optioneel) eigen afbeelding, vervangt de ingebouwde tekening
 */
export function vehicleInner(def, { color = '#3b82f6', passengers = [], image = null } = {}) {
  const art = VEHICLE_ART[def?.art] || VEHICLE_ART.compact;
  const seats = def?.seats?.length ? def.seats : [];
  const cap = Math.min(6, Number(def?.capacity) || 6);
  const shown = passengers.slice(0, cap);
  const body = image
    ? `<image href="${escapeHtml(image)}" x="0" y="0" width="200" height="100" preserveAspectRatio="xMidYMid meet"/>`
    : `<ellipse cx="100" cy="93" rx="86" ry="5" fill="rgba(0,0,0,.18)"/>${art(color)}`;
  // Achterste inzittenden eerst, zodat de voorste ze deels bedekken
  const people = shown.map((ps, i) => ({ ps, seat: seats[i] })).filter((x) => x.seat).reverse().map(({ ps, seat }) => {
    const size = (seat.s / 100) * 200 * 1.35;
    const x = (seat.x / 100) * 200 - size / 2;
    const y = (seat.y / 100) * 100 - size * 0.45;
    return `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" viewBox="0 0 64 64" overflow="visible">${characterInner(ps, { shirt: ps.shirt, kind: ps.kind })}</svg>`;
  }).join('');
  const frontArt = !image && VEHICLE_FRONT[def?.art] ? VEHICLE_FRONT[def.art](color) : '';
  return `${body}${people}${frontArt}`;
}

/**
 * Voertuig met inzittenden.
 *   def         voertuig uit de config (art, seats, capacity, ...)
 *   color       lakkleur (spelerskleur)
 *   passengers  [{skin,hair,hairStyle,accessory,shirt,kind}]  (eerste = bestuurder)
 *   image       (optioneel) eigen afbeelding, vervangt de ingebouwde tekening
 */
export function vehicleSvg(def, opts = {}) {
  const { className = 'lp-vehicle', title = '' } = opts;
  return `<svg class="${className}" viewBox="0 0 200 100" role="img" aria-label="${escapeHtml(title || def?.name || 'Voertuig')}">${vehicleInner(def, opts)}</svg>`;
}

// ---------------------------------------------------------------
// Huizen (vak van 200 × 140)
// ---------------------------------------------------------------
const HOUSE_ART = {
  starter: () => `
    <rect x="55" y="62" width="90" height="62" fill="#f3d9b1"/><path d="M45 66 L100 22 L155 66Z" fill="#c8553d"/>
    <rect x="89" y="88" width="22" height="36" rx="3" fill="#7a4b2a"/><circle cx="106" cy="107" r="1.8" fill="#f5c518"/>
    <rect x="64" y="76" width="18" height="18" fill="#cfe9fb" stroke="#fff" stroke-width="2"/><rect x="118" y="76" width="18" height="18" fill="#cfe9fb" stroke="#fff" stroke-width="2"/>
    <rect x="124" y="30" width="10" height="20" fill="#9c4a38"/>`,
  family: () => `
    <rect x="35" y="56" width="100" height="70" fill="#f6e3b4"/><rect x="135" y="80" width="40" height="46" fill="#d9c28a"/>
    <path d="M26 60 L85 14 L144 60Z" fill="#b9473a"/><path d="M130 84 L155 62 L180 84Z" fill="#8f3a30"/>
    <rect x="76" y="92" width="22" height="34" rx="3" fill="#7a4b2a"/>
    <rect x="44" y="70" width="20" height="20" fill="#cfe9fb" stroke="#fff" stroke-width="2"/><rect x="106" y="70" width="20" height="20" fill="#cfe9fb" stroke="#fff" stroke-width="2"/>
    <rect x="142" y="96" width="26" height="30" rx="2" fill="#a68a56"/><rect x="108" y="24" width="10" height="22" fill="#8f3a30"/>`,
  villa: () => `
    <rect x="20" y="64" width="160" height="62" fill="#f4f1ea"/><rect x="14" y="54" width="172" height="12" fill="#5d6b7a"/><rect x="60" y="30" width="100" height="26" fill="#e9e5db"/><rect x="54" y="22" width="112" height="10" fill="#5d6b7a"/>
    <rect x="30" y="76" width="38" height="30" fill="#9bd0f2" stroke="#fff" stroke-width="2"/><rect x="132" y="76" width="38" height="30" fill="#9bd0f2" stroke="#fff" stroke-width="2"/>
    <rect x="86" y="82" width="28" height="44" rx="3" fill="#6b4a32"/><rect x="72" y="36" width="76" height="14" fill="#9bd0f2"/>
    <path d="M10 130 H190 V138 H10Z" fill="#4fb3e8"/>`,
  mansion: () => `
    <rect x="30" y="52" width="140" height="74" fill="#efe2c4"/><rect x="18" y="52" width="26" height="74" fill="#e4d3ac"/><rect x="156" y="52" width="26" height="74" fill="#e4d3ac"/>
    <path d="M14 56 L31 18 L48 56Z" fill="#6c4fa3"/><path d="M152 56 L169 18 L186 56Z" fill="#6c4fa3"/><path d="M52 52 L100 16 L148 52Z" fill="#7d5cb5"/>
    <g fill="#fff"><rect x="68" y="60" width="8" height="66"/><rect x="88" y="60" width="8" height="66"/><rect x="108" y="60" width="8" height="66"/><rect x="128" y="60" width="8" height="66"/></g>
    <rect x="92" y="94" width="18" height="32" rx="9" fill="#5a3a22"/>
    <rect x="22" y="70" width="14" height="18" fill="#cfe9fb"/><rect x="164" y="70" width="14" height="18" fill="#cfe9fb"/><circle cx="100" cy="40" r="7" fill="#fff3a3"/>`,
};

HOUSE_ART.landgoed = () => `
    <rect x="20" y="66" width="160" height="58" fill="#f3ead2"/><rect x="74" y="42" width="52" height="82" fill="#f7efd8"/>
    <path d="M12 70 L30 50 L74 50 L74 70Z" fill="#a0432f"/><path d="M126 70 L126 50 L170 50 L188 70Z" fill="#a0432f"/><path d="M68 46 L100 16 L132 46Z" fill="#8f3a2a"/>
    <g fill="#9bd0f2" stroke="#fff" stroke-width="2"><rect x="30" y="78" width="16" height="22"/><rect x="52" y="78" width="16" height="22"/><rect x="132" y="78" width="16" height="22"/><rect x="154" y="78" width="16" height="22"/><rect x="82" y="52" width="14" height="18"/><rect x="104" y="52" width="14" height="18"/><circle cx="100" cy="34" r="6"/></g>
    <path d="M88 124 V92 Q88 84 100 84 Q112 84 112 92 V124Z" fill="#6a4328"/><rect x="82" y="122" width="36" height="6" fill="#d9c8a0"/>
    <circle cx="12" cy="112" r="14" fill="#4aa564"/><circle cx="188" cy="112" r="14" fill="#4aa564"/><rect x="40" y="120" width="120" height="6" rx="3" fill="#5aa862"/>
    <rect x="98" y="6" width="3" height="12" fill="#7a5a2a"/><path d="M101 7 L116 11 L101 15Z" fill="#e0433a"/>`;
HOUSE_ART.casino = () => `
    <rect x="16" y="52" width="168" height="72" fill="#5a2d91"/><rect x="10" y="44" width="180" height="12" fill="#f5c518"/>
    <rect x="54" y="20" width="92" height="30" rx="6" fill="#2c1654" stroke="#f5c518" stroke-width="3"/>
    <text x="100" y="42" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="19" fill="#ffd34d" letter-spacing="2">CASINO</text>
    <g fill="#ff4d8d"><circle cx="60" cy="25" r="2.5"/><circle cx="78" cy="25" r="2.5"/><circle cx="122" cy="25" r="2.5"/><circle cx="140" cy="25" r="2.5"/></g>
    <g fill="#f5c518"><rect x="28" y="64" width="9" height="60"/><rect x="48" y="64" width="9" height="60"/><rect x="143" y="64" width="9" height="60"/><rect x="163" y="64" width="9" height="60"/></g>
    <path d="M82 124 V92 Q82 82 100 82 Q118 82 118 92 V124Z" fill="#2c1654" stroke="#f5c518" stroke-width="3"/>
    <path d="M86 124 L78 138 H122 L114 124Z" fill="#d9232d"/>
    <text x="100" y="108" text-anchor="middle" font-size="18">🎰</text><text x="40" y="92" font-size="14">♠</text><text x="152" y="92" font-size="14">♦</text>`;

export function houseSvg(def, { className = 'lp-house', title = '' } = {}) {
  const art = HOUSE_ART[def?.art] || HOUSE_ART.starter;
  return `<svg class="${className}" viewBox="0 0 200 140" role="img" aria-label="${escapeHtml(title || def?.name || 'Huis')}">
    <ellipse cx="100" cy="130" rx="92" ry="7" fill="rgba(0,0,0,.14)"/>${art()}
  </svg>`;
}

// ---------------------------------------------------------------
// Biljetten (vak van 160 × 76): vereenvoudigd, eigen ontwerp
// ---------------------------------------------------------------
export function moneySvg(d, { className = 'lp-note', image = null } = {}) {
  const c = d.color || '#e8dca8';
  const label = String(d.name || d.value).replace('€ ', '');
  const id = uid('mn');
  return `<svg class="${className}" viewBox="0 0 160 76" role="img" aria-label="${escapeHtml(d.name || String(d.value))}">
    <defs><pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 8 L8 0" stroke="${shade(c, -0.15)}" stroke-width=".8" opacity=".5"/></pattern></defs>
    <rect x="1" y="1" width="158" height="74" rx="8" fill="${c}" stroke="${shade(c, -0.4)}" stroke-width="2"/>
    <rect x="1" y="1" width="158" height="74" rx="8" fill="url(#${id})"/>
    <rect x="7" y="7" width="146" height="62" rx="5" fill="none" stroke="${shade(c, -0.4)}" stroke-width="1.2" stroke-dasharray="4 3"/>
    <circle cx="80" cy="38" r="19" fill="${shade(c, 0.35)}" stroke="${shade(c, -0.4)}" stroke-width="1.5"/>
    ${image ? `<clipPath id="${id}c"><circle cx="80" cy="38" r="18.25"/></clipPath>
    <g clip-path="url(#${id}c)" style="isolation:isolate">
      <circle cx="80" cy="38" r="19" fill="${d.tint === false ? 'none' : c}"/>
      <image class="lp-note-photo" href="${escapeHtml(image)}" x="61" y="19" width="38" height="38" preserveAspectRatio="xMidYMid slice"${d.tint === false ? '' : ' style="mix-blend-mode:multiply"'}/>
    </g>` : ''}
    <g class="lp-note-person"${image ? ' display="none"' : ''}><circle cx="80" cy="33" r="7" fill="${shade(c, -0.3)}"/><path d="M66 52 Q80 38 94 52Z" fill="${shade(c, -0.3)}"/></g>
    <text x="14" y="25" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="15" fill="${shade(c, -0.6)}">${escapeHtml(label)}</text>
    <text x="146" y="63" text-anchor="end" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="15" fill="${shade(c, -0.6)}">${escapeHtml(label)}</text>
    <text x="80" y="71" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="6.5" letter-spacing="1.5" fill="${shade(c, -0.5)}">LEVENSPECH · SPEELGELD</text>
  </svg>`;
}

// ---------------------------------------------------------------
// Emoji-plaatje en kaartjes
// ---------------------------------------------------------------
export function emojiSvg(emoji, bg = '#e8eefc') {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" rx="18" fill="${bg}"/><text x="50" y="50" font-size="54" text-anchor="middle" dominant-baseline="central">${escapeHtml(emoji)}</text></svg>`;
}

// ---------------------------------------------------------------
// De kerk (voor de bruiloft): 220 × 200, deur midden onderaan
// ---------------------------------------------------------------
export function churchSvg() {
  return `<svg class="lp-church" viewBox="0 0 220 200" role="img" aria-label="Kerk">
    <ellipse cx="110" cy="192" rx="100" ry="7" fill="rgba(0,0,0,.14)"/>
    <rect x="30" y="100" width="160" height="90" fill="#f1e4c3"/>
    <path d="M20 104 L110 52 L200 104Z" fill="#b9473a"/>
    <rect x="86" y="34" width="48" height="76" fill="#f6edd2"/><path d="M80 38 L110 6 L140 38Z" fill="#9c3a2f"/>
    <g class="lp-bell"><path d="M103 60 Q103 50 110 50 Q117 50 117 60 L120 66 H100Z" fill="#f5c518"/><circle cx="110" cy="68" r="2.5" fill="#b8860b"/></g>
    <rect x="108" y="-6" width="4" height="16" fill="#7a5a2a"/><rect x="103" y="-1" width="14" height="4" fill="#7a5a2a"/>
    <path d="M88 190 V150 Q88 130 110 130 Q132 130 132 150 V190Z" fill="#6a4328"/>
    <path class="lp-door-open" d="M92 190 V152 Q92 135 110 135 Q128 135 128 152 V190Z" fill="#ffe9a8" opacity="0"/>
    <circle cx="58" cy="132" r="13" fill="#9bd0f2" stroke="#fff" stroke-width="3"/><circle cx="162" cy="132" r="13" fill="#9bd0f2" stroke="#fff" stroke-width="3"/>
    <rect x="80" y="186" width="60" height="8" fill="#d9c8a0"/>
  </svg>`;
}

// ---------------------------------------------------------------
// Het oranje Levenspech-kaartje (16:9, afgeronde hoekjes): het symbool van de onbekende kaarten.
// Gebruikt op het gele vakje, in de legenda en in meldingen. Vak van 160 × 90.
// ---------------------------------------------------------------
export function levenspechCardInner() {
  return `<rect x="4" y="6" width="156" height="86" rx="13" fill="rgba(0,0,0,.18)"/>
    <rect x="2" y="2" width="156" height="86" rx="13" fill="#f08a24" stroke="#bd5d0b" stroke-width="3.5"/>
    <rect x="9" y="9" width="142" height="72" rx="8" fill="none" stroke="#ffc783" stroke-width="2.5" opacity=".85"/>
    <text x="80" y="46" text-anchor="middle" dominant-baseline="central" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="25" textLength="118" lengthAdjust="spacingAndGlyphs" fill="#fff" stroke="#b5540a" stroke-width="1.6" paint-order="stroke">Levenspech</text>`;
}

export function levenspechCardSvg({ className = 'lp-mcard', title = 'Onbekende Levenspech-kaart' } = {}) {
  return `<svg class="${className}" viewBox="0 0 162 94" role="img" aria-label="${escapeHtml(title)}">${levenspechCardInner()}</svg>`;
}

// ---------------------------------------------------------------
// Decor voor het bord (alleen sfeer)
// Elk type tekent rond (0, 0) (= bij de voet) en wordt geplaatst/geschaald door sceneryMarkup().
// item.v = variant (0, 1, 2) voor wat afwisseling in kleur.
// ---------------------------------------------------------------
const TREE_COLORS = [['#4aa564', '#3d9157', '#56b671'], ['#3f9a6a', '#2f8058', '#4db07c'], ['#d99a3a', '#c4812a', '#e8b254']];
const PINE_COLORS = [['#2f7d4f', '#2b7048', '#36895a'], ['#2a6f5a', '#245f4d', '#318067'], ['#3a8a4a', '#2f7a3e', '#47994f']];

const cowSvg = (x, y, flip = 1) => `<g transform="translate(${x} ${y}) scale(${flip} 1)"><ellipse cx="0" cy="13" rx="19" ry="3.5" fill="rgba(0,0,0,.14)"/><rect x="-14" y="2" width="4" height="12" fill="#f4f1ea"/><rect x="-6" y="3" width="4" height="11" fill="#e4e0d6"/><rect x="6" y="3" width="4" height="11" fill="#f4f1ea"/><rect x="13" y="2" width="4" height="12" fill="#e4e0d6"/><rect x="-19" y="-9" width="38" height="17" rx="8" fill="#fbfaf6"/><path d="M-9 -9 Q-2 -7 -6 0 Q-12 3 -15 -2Z M6 -2 Q12 -9 16 -3 Q14 4 7 4Z" fill="#2b2b30"/><rect x="15" y="-13" width="12" height="11" rx="4.5" fill="#fbfaf6"/><rect x="21" y="-6" width="6.5" height="5" rx="2.2" fill="#f3b3b3"/><circle cx="21" cy="-9" r="1.2" fill="#222"/><path d="M16 -13 L14 -17 M25 -13 L27 -17" stroke="#c9b98c" stroke-width="2" stroke-linecap="round"/><path d="M-19 -4 Q-24 0 -22 7" fill="none" stroke="#2b2b30" stroke-width="1.6"/></g>`;
const sheepSvg = (x, y, flip = 1) => `<g transform="translate(${x} ${y}) scale(${flip} 1)"><ellipse cx="0" cy="10" rx="14" ry="3" fill="rgba(0,0,0,.14)"/><rect x="-7" y="3" width="2.6" height="8" fill="#3a3a40"/><rect x="5" y="3" width="2.6" height="8" fill="#3a3a40"/><g fill="#f6f4ee" stroke="#d9d6cb" stroke-width="1"><circle cx="-8" cy="-2" r="7.5"/><circle cx="0" cy="-5" r="8.5"/><circle cx="8" cy="-2" r="7.5"/><circle cx="0" cy="2" r="8"/></g><ellipse cx="14" cy="-1" rx="5.5" ry="5" fill="#33333a"/><circle cx="15.5" cy="-2.2" r="1" fill="#fff"/></g>`;

const SCENERY = {
  tree: (it) => { const [a, b, c] = TREE_COLORS[it.v % 3]; return `<rect x="-4" y="0" width="8" height="22" fill="#8a5a33"/><circle cx="0" cy="-8" r="20" fill="${a}"/><circle cx="-11" cy="2" r="13" fill="${b}"/><circle cx="11" cy="2" r="13" fill="${c}"/>`; },
  pine: (it) => { const [a, b, c] = PINE_COLORS[it.v % 3]; return `<ellipse cx="0" cy="22" rx="16" ry="4" fill="rgba(0,0,0,.14)"/><rect x="-3.5" y="12" width="7" height="12" fill="#7a4f2c"/><path d="M0 -50 L-17 -16 H17Z" fill="${a}"/><path d="M0 -34 L-22 0 H22Z" fill="${b}"/><path d="M0 -16 L-27 17 H27Z" fill="${c}"/>`; },
  birch: () => `<rect x="-3" y="-14" width="6" height="38" fill="#f1efe8"/><path d="M-3 -4 h4 M-3 6 h3.5 M0 14 h3 M-3 -12 h3" stroke="#33333a" stroke-width="1.6" stroke-linecap="round"/><circle cx="0" cy="-22" r="15" fill="#8fd16a"/><circle cx="-9" cy="-14" r="10" fill="#79c157"/><circle cx="9" cy="-14" r="10" fill="#a2dc7c"/>`,
  appletree: () => `<rect x="-4" y="0" width="8" height="22" fill="#8a5a33"/><circle cx="0" cy="-8" r="20" fill="#4aa564"/><circle cx="-11" cy="2" r="13" fill="#3d9157"/><circle cx="11" cy="2" r="13" fill="#56b671"/><g fill="#e0433a"><circle cx="-9" cy="-12" r="3"/><circle cx="7" cy="-16" r="3"/><circle cx="12" cy="0" r="3"/><circle cx="-14" cy="4" r="3"/><circle cx="1" cy="-3" r="3"/></g>`,
  palm: () => `<ellipse cx="0" cy="22" rx="14" ry="4" fill="rgba(0,0,0,.14)"/><path d="M-2 22 Q-8 0 2 -26 L8 -26 Q2 0 5 22Z" fill="#9a6a3a"/><g fill="#3fae5a"><path d="M3 -26 Q-14 -40 -34 -24 Q-14 -30 3 -22Z"/><path d="M5 -26 Q22 -42 40 -26 Q22 -32 5 -22Z"/><path d="M4 -27 Q-4 -50 -18 -52 Q-6 -42 3 -24Z"/><path d="M6 -27 Q14 -50 28 -50 Q16 -42 7 -24Z"/><path d="M4 -25 Q-22 -26 -30 -10 Q-12 -20 4 -20Z" fill="#2f9a4c"/><path d="M6 -25 Q30 -26 38 -10 Q20 -20 6 -20Z" fill="#2f9a4c"/></g><circle cx="3" cy="-22" r="3.4" fill="#7a4f2a"/><circle cx="8" cy="-21" r="3.4" fill="#8a5a33"/>`,
  bush: (it) => `<ellipse cx="0" cy="10" rx="22" ry="4" fill="rgba(0,0,0,.12)"/><circle cx="-12" cy="0" r="11" fill="#3d9157"/><circle cx="11" cy="1" r="11" fill="#4aa564"/><circle cx="0" cy="-6" r="13" fill="#56b671"/>${it.v === 1 ? '<g fill="#e0433a"><circle cx="-8" cy="-3" r="2.2"/><circle cx="6" cy="-8" r="2.2"/><circle cx="12" cy="3" r="2.2"/></g>' : it.v === 2 ? '<g fill="#fff"><circle cx="-8" cy="-3" r="2.2"/><circle cx="6" cy="-8" r="2.2"/><circle cx="12" cy="3" r="2.2"/></g>' : ''}`,
  rock: (it) => `<ellipse cx="0" cy="11" rx="26" ry="5" fill="rgba(0,0,0,.14)"/><path d="M-22 10 L-16 -8 L-2 -14 L14 -8 L24 10Z" fill="#9aa1ab"/><path d="M-2 -14 L14 -8 L24 10 L6 10 L2 -2Z" fill="#8a919b"/><path d="M-16 -8 L-2 -14 L0 -6 L-12 0Z" fill="#b6bcc5"/>${it.v ? '<path d="M-30 12 L-26 4 L-18 2 L-12 12Z" fill="#a6adb7"/>' : ''}`,
  stump: () => `<ellipse cx="0" cy="8" rx="14" ry="4" fill="rgba(0,0,0,.14)"/><rect x="-10" y="-8" width="20" height="16" rx="3" fill="#9a6a3a"/><ellipse cx="0" cy="-8" rx="10" ry="4" fill="#d9b27a"/><ellipse cx="0" cy="-8" rx="5.5" ry="2" fill="none" stroke="#a87a44" stroke-width="1"/>`,
  mushrooms: () => `<rect x="-9" y="-2" width="4" height="9" fill="#f1e6cf"/><path d="M-17 -2 Q-7 -16 3 -2Z" fill="#e0433a"/><circle cx="-11" cy="-6" r="1.4" fill="#fff"/><circle cx="-5" cy="-5" r="1.2" fill="#fff"/><rect x="8" y="2" width="3.5" height="7" fill="#f1e6cf"/><path d="M2 2 Q9.5 -9 17 2Z" fill="#ee7d2b"/><circle cx="8" cy="-1" r="1.2" fill="#fff"/>`,
  flowers: () => [[-30, 0, '#ff6fa8'], [-10, 8, '#ffd34d'], [12, 0, '#fff'], [32, 7, '#ff9a3c'], [0, -6, '#b57bee']].map(([x, y, c]) => `<g><rect x="${x - 1}" y="${y}" width="2" height="12" fill="#4aa564"/><circle cx="${x}" cy="${y}" r="5" fill="${c}"/><circle cx="${x}" cy="${y}" r="1.8" fill="#ffd34d"/></g>`).join(''),
  sunflowers: () => [[-18, 4], [0, -2], [18, 5]].map(([x, y]) => `<g><rect x="${x - 1.5}" y="${y}" width="3" height="24" fill="#3f9a3a"/><path d="M${x} ${y + 14} q-9 -4 -10 -10 q8 0 10 10Z" fill="#4aae44"/><g fill="#ffcf2e">${Array.from({ length: 8 }, (_, i) => `<ellipse cx="${x}" cy="${y - 9}" rx="3" ry="6.5" transform="rotate(${i * 45} ${x} ${y})"/>`).join('')}</g><circle cx="${x}" cy="${y}" r="5" fill="#7a4a1f"/></g>`).join(''),
  tulips: () => `<rect x="-52" y="-28" width="104" height="56" rx="14" fill="#8a5d3a"/><g>${[['#e8344f', -40], ['#ffd34d', -24], ['#ff8fb8', -8], ['#e8344f', 8], ['#b57bee', 24], ['#ffd34d', 40]].map(([c, x]) => [-18, -6, 6, 18].map((y) => `<g transform="translate(${x} ${y})"><path d="M0 4 V-1" stroke="#3f9a3a" stroke-width="1.6"/><path d="M-3.2 -1 Q-3.5 -7 0 -8.5 Q3.5 -7 3.2 -1Z" fill="${c}"/></g>`).join('')).join('')}</g>`,
  haystack: () => `<ellipse cx="0" cy="16" rx="26" ry="5" fill="rgba(0,0,0,.14)"/><rect x="-22" y="-12" width="44" height="28" rx="14" fill="#e6c15a"/><ellipse cx="22" cy="2" rx="7" ry="14" fill="#f2d680" stroke="#d1aa43" stroke-width="1.5"/><path d="M-14 -8 V12 M-4 -11 V14 M6 -11 V14" stroke="#cda33e" stroke-width="1.6"/>`,
  cows: () => `${cowSvg(-26, 6)}${cowSvg(20, 14, -1)}${cowSvg(2, -14)}`,
  sheep: () => `${sheepSvg(-20, 8)}${sheepSvg(16, 12, -1)}${sheepSvg(0, -10)}`,
  fence: () => `<g stroke="#8a5d3a" stroke-linecap="round"><path d="M-48 -2 H48 M-48 9 H48" stroke-width="3.5"/>${[-48, -24, 0, 24, 48].map((x) => `<path d="M${x} -10 V16" stroke-width="5"/>`).join('')}</g>`,
  barn: () => `<ellipse cx="0" cy="30" rx="56" ry="8" fill="rgba(0,0,0,.14)"/><rect x="-42" y="-14" width="84" height="44" fill="#c8483c"/><path d="M-48 -12 L-30 -40 H30 L48 -12Z" fill="#8d3b33"/><path d="M-30 -40 L-22 -14 M30 -40 L22 -14" stroke="#7a2f29" stroke-width="2"/><rect x="-16" y="0" width="32" height="30" fill="#f6efe3" stroke="#a63a31" stroke-width="2.5"/><path d="M-16 0 L16 30 M16 0 L-16 30" stroke="#a63a31" stroke-width="2.5"/><rect x="-8" y="-30" width="16" height="9" fill="#f6efe3" stroke="#7a2f29" stroke-width="1.5"/>`,
  windmill: () => `<ellipse cx="0" cy="38" rx="42" ry="8" fill="rgba(0,0,0,.15)"/><path d="M-26 38 L-16 -26 H16 L26 38Z" fill="#e9dcc3"/><path d="M-26 38 L-24 30 H24 L26 38Z" fill="#9a6a3a"/><path d="M-19 -26 H19 L0 -50Z" fill="#8f5f36"/><path d="M-6 38 V20 Q0 12 6 20 V38Z" fill="#7a4b2a"/><rect x="-5" y="-8" width="10" height="11" rx="2" fill="#7fb7d9"/><g transform="translate(0 -30)" stroke="#7a5a35" stroke-width="3" stroke-linecap="round">${[40, 130, 220, 310].map((r) => `<g transform="rotate(${r})"><path d="M0 0 V-54"/><rect x="2" y="-52" width="11" height="34" fill="#f4efe3" stroke="#7a5a35" stroke-width="1.5"/><path d="M2 -42 H13 M2 -32 H13 M2 -24 H13" stroke="#cfc6b0" stroke-width="1"/></g>`).join('')}<circle r="5" fill="#7a5a35" stroke="none"/></g>`,
  pond: () => `<ellipse cx="0" cy="0" rx="62" ry="32" fill="#7ec5e8"/><ellipse cx="0" cy="0" rx="50" ry="24" fill="#9ad6f2"/><path d="M-26 -4 Q-18 -9 -10 -4 M12 8 Q20 3 28 8" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/><g><ellipse cx="22" cy="-6" rx="7" ry="4.5" fill="#fff"/><circle cx="28" cy="-10" r="3.2" fill="#fff"/><path d="M31 -10 L35 -9 L31 -8Z" fill="#f08a24"/></g><g fill="#3f9a3a"><ellipse cx="-34" cy="10" rx="7" ry="3.5"/><ellipse cx="-24" cy="16" rx="6" ry="3"/></g><circle cx="-34" cy="9" r="2" fill="#ff9ec4"/>`,
  reeds: () => `<g stroke="#5a8f3a" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M-8 14 Q-10 -6 -6 -20"/><path d="M0 14 Q2 -10 0 -26"/><path d="M8 14 Q10 -4 6 -18"/></g><g fill="#7a4a2a"><rect x="-8" y="-28" width="4" height="12" rx="2"/><rect x="-2" y="-34" width="4" height="12" rx="2"/><rect x="4" y="-26" width="4" height="12" rx="2"/></g>`,
  tent: () => `<ellipse cx="0" cy="20" rx="36" ry="6" fill="rgba(0,0,0,.14)"/><path d="M-34 20 L0 -28 L34 20Z" fill="#ee7d2b"/><path d="M0 -28 L34 20 H10 Z" fill="#d96a1c"/><path d="M-8 20 L0 -4 L8 20Z" fill="#3a2a1c"/><path d="M0 -28 V-38" stroke="#8a5d3a" stroke-width="2.5"/><path d="M0 -38 L10 -35 L0 -32Z" fill="#e0433a"/><g transform="translate(46 14)"><path d="M-8 8 L0 -2 L8 8Z" fill="#8a5d3a"/><path d="M-4 0 Q0 -14 4 0Z" fill="#ffb02e"/><path d="M-2 0 Q0 -8 2 0Z" fill="#ffe27a"/></g>`,
  bench: () => `<ellipse cx="0" cy="14" rx="26" ry="4" fill="rgba(0,0,0,.14)"/><rect x="-24" y="-8" width="48" height="6" rx="2" fill="#b07a44"/><rect x="-28" y="0" width="56" height="5" rx="2" fill="#b07a44"/><path d="M-18 -2 L-24 14 M18 -2 L24 14" stroke="#7a5230" stroke-width="3.5" stroke-linecap="round"/><rect x="-20" y="-20" width="40" height="5" rx="2" fill="#c08a52"/>`,
  sign: () => `<rect x="-2" y="-6" width="4" height="30" fill="#8a5d3a"/><path d="M-22 -20 H14 L22 -13 L14 -6 H-22Z" fill="#f4e3b3" stroke="#8a5d3a" stroke-width="2.2"/><path d="M-12 12 H18 L24 18 L18 24 H-12Z" fill="#f4e3b3" stroke="#8a5d3a" stroke-width="2.2" transform="translate(0 -8)"/>`,
  city: () => `<ellipse cx="0" cy="34" rx="82" ry="10" fill="rgba(0,0,0,.16)"/>${[[-70, -8, 34, 42, '#b8c4d4'], [-34, -50, 40, 84, '#8fa3bb'], [6, -28, 34, 62, '#c9d3e0'], [40, -4, 38, 38, '#a7b6c9']].map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/><rect x="${x}" y="${y}" width="${w}" height="5" fill="rgba(0,0,0,.14)"/>${Array.from({ length: Math.floor((h - 12) / 14) }, (_, r) => Array.from({ length: Math.floor((w - 8) / 12) }, (_, k) => `<rect x="${x + 6 + k * 12}" y="${y + 10 + r * 14}" width="7" height="8" fill="${(r + k) % 3 === 0 ? '#ffe9a0' : '#e6f3ff'}"/>`).join('')).join('')}`).join('')}<rect x="-18" y="-66" width="3" height="18" fill="#7d8896"/>`,
  hill: () => `<ellipse cx="0" cy="0" rx="190" ry="60" fill="#69b86f"/><ellipse cx="-60" cy="12" rx="120" ry="40" fill="#5aa862"/>`,
  lake: () => `<ellipse cx="0" cy="0" rx="95" ry="48" fill="#8fd0f0"/><ellipse cx="0" cy="0" rx="78" ry="36" fill="#a6dcf6"/><path d="M-40 -6 Q-30 -12 -20 -6 M10 8 Q20 2 30 8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7"/>`,
  church: () => `<rect x="-30" y="-10" width="60" height="40" fill="#f1e4c3"/><path d="M-36 -8 L0 -34 L36 -8Z" fill="#b9473a"/><rect x="-8" y="-52" width="16" height="30" fill="#f6edd2"/><path d="M-11 -50 L0 -68 L11 -50Z" fill="#9c3a2f"/><rect x="-1.5" y="-84" width="3" height="18" fill="#7a5a2a"/><rect x="-6" y="-79" width="12" height="3" fill="#7a5a2a"/><path d="M-8 30 V14 Q-8 6 0 6 Q8 6 8 14 V30Z" fill="#6a4328"/>`,
  houses: () => `<rect x="-70" y="-14" width="40" height="34" fill="#f3d9b1"/><path d="M-76 -12 L-50 -36 L-24 -12Z" fill="#c8553d"/><rect x="-20" y="-24" width="46" height="44" fill="#f6e3b4"/><path d="M-26 -22 L3 -48 L32 -22Z" fill="#b9473a"/><rect x="34" y="-8" width="38" height="28" fill="#e9e5db"/><rect x="30" y="-14" width="46" height="8" fill="#5d6b7a"/><rect x="-54" y="0" width="8" height="20" fill="#7a4b2a"/><rect x="-6" y="-2" width="10" height="22" fill="#7a4b2a"/>`,
  sun: () => `<circle cx="0" cy="0" r="34" fill="#ffd34d"/><g stroke="#ffd34d" stroke-width="6" stroke-linecap="round">${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return `<path d="M${Math.cos(a) * 44} ${Math.sin(a) * 44} L${Math.cos(a) * 56} ${Math.sin(a) * 56}"/>`; }).join('')}</g>`,
  cloud: () => `<g fill="#fff" opacity=".9"><ellipse cx="0" cy="0" rx="46" ry="18"/><circle cx="-16" cy="-12" r="16"/><circle cx="12" cy="-18" r="20"/></g>`,
  mountain: () => `<path d="M-80 40 L-20 -50 L10 -10 L35 -40 L90 40Z" fill="#9aa7b8"/><path d="M-20 -50 L-3.5 -28 L-12 -33 L-22 -26 L-34.7 -28Z" fill="#fff"/><path d="M35 -40 L48.7 -20 L42 -24 L34 -18 L26 -23 L18.3 -20Z" fill="#fff"/>`,
};

export function sceneryMarkup(item) {
  const s = item.scale || 1;
  const t = `transform="translate(${item.x} ${item.y}) scale(${s})"`;
  if (item.type === 'retire-landgoed' || item.type === 'retire-casino') {
    return `<g ${t}><ellipse cx="0" cy="62" rx="105" ry="10" fill="rgba(0,0,0,.16)"/><g transform="translate(-100 -70)">${(item.type === 'retire-casino' ? HOUSE_ART.casino : HOUSE_ART.landgoed)()}</g></g>`;
  }
  const draw = SCENERY[item.type];
  if (!draw) return '';
  return `<g ${t}>${draw({ v: item.v || 0 })}</g>`;
}

/** Alle decortypes die sceneryMarkup kan tekenen (voor tests en het voorbeeldplaatje). */
export const SCENERY_TYPES = Object.keys(SCENERY);

// ---------------------------------------------------------------
// Trouwauto-blikken: lege conservenblikken met bloemen erin, aan touwtjes achter de bumper (zie scènes: trouwen).
// Elk touwtje + blik zit in een groep (lp-can-arm) die om de bumper kan draaien: zo kan het blik opspringen terwijl het touwtje vast blijft zitten.
// De touwtjes hangen aan de rechterkant (de bumper van een auto die naar rechts kijkt); de blikken liggen op de grond erachter.
// ---------------------------------------------------------------
export function cansSvg() {
  const cans = [[74, 11], [57, 10], [40, 12], [22, 10]];
  const flowers = [['#ff6fa8', '#ffd34d', '#fff'], ['#fff', '#ff9a3c', '#ff6fa8'], ['#ffd34d', '#ff6fa8', '#b57bee'], ['#ff9a3c', '#fff', '#ff6fa8']];
  return `<svg viewBox="0 0 96 22" width="125" height="28.6" aria-hidden="true" overflow="visible">${cans.map(([x, y], i) => `
    <g class="lp-can-arm" style="transform-origin:90px 3px;transform-box:view-box">
    <path d="M90 3 Q${(90 + x) / 2} ${y + 8} ${x} ${y + 1}" fill="none" stroke="#e9e2cf" stroke-width="0.9"/>
    <g class="lp-can" style="transform-origin:${x}px ${y + 9}px;transform-box:view-box">
      <rect x="${x - 5}" y="${y}" width="10" height="9" rx="1.6" fill="#d6dbe1" stroke="#98a1ac" stroke-width=".7"/>
      <rect x="${x - 5}" y="${y + 3}" width="10" height="3" fill="#f3efe2"/>
      <ellipse cx="${x}" cy="${y}" rx="5" ry="1.4" fill="#eef1f4" stroke="#98a1ac" stroke-width=".6"/>
      ${flowers[i].map((c, k) => `<g><path d="M${x - 3 + k * 3} ${y} v-3" stroke="#4aa564" stroke-width=".7"/><circle cx="${x - 3 + k * 3}" cy="${y - 4}" r="1.9" fill="${c}"/><circle cx="${x - 3 + k * 3}" cy="${y - 4}" r=".7" fill="#ffd34d"/></g>`).join('')}
    </g></g>`).join('')}</svg>`;
}

// ---------------------------------------------------------------
// Ooievaar met een doek waar het kindje in ligt (kijkt naar rechts, de richting waarin hij vliegt)
// ---------------------------------------------------------------
export function storkSvg() {
  return `<svg class="lp-stork" viewBox="0 0 170 80" role="img" aria-label="Ooievaar">
    <g class="lp-legs" stroke="#f08a24" stroke-width="3" stroke-linecap="round"><path d="M50 50 L12 58"/><path d="M54 52 L16 66"/></g>
    <g class="lp-wing"><path d="M62 38 Q44 10 18 14 Q34 28 40 44Z" fill="#fff" stroke="#c9ced6" stroke-width="1.5"/><path d="M18 14 Q30 14 38 20 Q26 22 18 14Z" fill="#222"/></g>
    <ellipse cx="68" cy="44" rx="30" ry="13" fill="#fff" stroke="#c9ced6" stroke-width="1.5"/>
    <path d="M92 40 Q104 34 106 24" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><path d="M92 40 Q104 34 106 24" fill="none" stroke="#c9ced6" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>
    <circle cx="108" cy="21" r="8" fill="#fff" stroke="#c9ced6" stroke-width="1.5"/><circle cx="111" cy="19" r="1.8" fill="#222"/>
    <path d="M114 19 L158 24 L114 26Z" fill="#f08a24"/>
  </svg>`;
}

/** Het bundeltje (doek met baby) dat aan de snavel hangt. Origine linksboven; de knoop zit bovenaan in het midden. */
export function bundleSvg(count = 1, genders = []) {
  // blauwe doek voor een jongetje, roze voor een meisje (bij een gemengde tweeling een neutrale tint); een meisje draagt een strikje
  const kinds = [...new Set(genders.slice(0, count))];
  const cloth = kinds.length === 1 ? (kinds[0] === 'f' ? { a: '#f7b6d2', b: '#fbd3e4', line: '#e07fae' } : { a: '#9fd3f5', b: '#c4e6fb', line: '#6fb0de' }) : kinds.length > 1 ? { a: '#c9b6ea', b: '#e0d4f5', line: '#9d84d1' } : { a: '#9fd3f5', b: '#c4e6fb', line: '#6fb0de' };
  const baby = (x, g) => `<circle cx="${x}" cy="20" r="9" fill="#fbe0c8" stroke="#e4b79a" stroke-width="1"/><circle cx="${x - 3}" cy="19" r="1.2" fill="#222"/><circle cx="${x + 3}" cy="19" r="1.2" fill="#222"/><path d="M${x - 3} 24 Q${x} 27 ${x + 3} 24" fill="none" stroke="#c0605a" stroke-width="1.2"/><path d="M${x - 8} 15 Q${x} 6 ${x + 8} 15" fill="#d9b45a"/>${g === 'f' ? `<path d="M${x + 2} 11 L${x + 8} 7 L${x + 8} 14Z M${x + 2} 11 L${x - 4} 7 L${x - 4} 14Z" fill="#ff5fa2"/><circle cx="${x + 2}" cy="11" r="1.8" fill="#e0407f"/>` : ''}`;
  const w = count > 1 ? 70 : 46;
  const cx = w / 2;
  return `<svg class="lp-bundle" viewBox="0 0 ${w} 62" role="img" aria-label="Baby in een doek">
    <path d="M${cx} 0 L${cx - 4} 14 M${cx} 0 L${cx + 4} 14" stroke="#8a6b3f" stroke-width="2" stroke-linecap="round"/>
    <path d="M2 24 Q${cx} 6 ${w - 2} 24 Q${w - 2} 56 ${cx} 60 Q2 56 2 24Z" fill="${cloth.a}" stroke="${cloth.line}" stroke-width="2"/>
    ${count > 1 ? `${baby(cx - 13, genders[0])}${baby(cx + 13, genders[1])}` : baby(cx, genders[0])}
    <path d="M4 30 Q${cx} 42 ${w - 4} 30 Q${w - 6} 52 ${cx} 56 Q6 52 4 30Z" fill="${cloth.b}" stroke="${cloth.line}" stroke-width="1.5"/>
    <circle cx="${cx}" cy="4" r="4" fill="${cloth.line}"/>
  </svg>`;
}
