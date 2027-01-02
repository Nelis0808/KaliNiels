// =================================================================
// GANZENBORD — GESCHILDERDE VAKKEN (zoals op het klassieke bord)
// Elk tafereel vult het hele vak; board-view.js knipt het op de vakvorm.
// Tekengebied: -90..90; het onderwerp staat rond (0,-8), het nummer komt onderaan.
// =================================================================
import { INK, gooseInner, PROPS } from './art.js';

const P = (fill, d, w = 2) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const L = (d, col = INK, w = 2) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const R = (fill, x, y, w, h, rx = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${INK}" stroke-width="2"/>`;
const C = (fill, x, y, r, w = 2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="${w}"/>`;
const E = (fill, x, y, rx, ry, w = 2) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${INK}" stroke-width="${w}"/>`;
const bg = (top, bottom, horizon = 6) => `<rect x="-90" y="-90" width="180" height="180" fill="${top}"/><rect x="-90" y="${horizon * 0.75 - 2}" width="180" height="${92 - horizon * 0.75}" fill="${bottom}"/><!--onderwerp-->`;
const stripes = (col) => Array.from({ length: 13 }, (_, i) => `<rect x="${-90 + i * 14}" y="-90" width="6" height="96" fill="${col}" opacity=".35"/>`).join('');
const cloud = (x, y) => `<g fill="#fff" opacity=".85"><ellipse cx="${x}" cy="${y}" rx="14" ry="6"/><ellipse cx="${x + 5}" cy="${y - 4}" rx="8" ry="6"/></g>`;
const tufts = (col, y) => L(`M-40 ${y}l3-7 3 7M-10 ${y + 8}l3-7 3 7M22 ${y - 2}l3-7 3 7M40 ${y + 10}l3-7 3 7`, col);

const DEFAULT_LOOK = { feather: '#ffffff', beak: '#ff9f1c', hat: 'none', glasses: 'none', neck: 'scarf' };

/** Gans in het tafereel, midden op (x,y). */
const goose = (x, y, s, look, color, extra = '', flip = false) => `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s}) ${extra} translate(-55 -62)">${gooseInner(look, color)}</g>`;

const chick = (x, y) => `<g transform="translate(${x} ${y}) scale(-1 1)">` + E('#ffe066', 0, -2, 11, 10) + C('#ffe066', 2, -16, 9) + P('#ff9f1c', 'M10-17l9 3-9 3z', 1.5) + C(INK, 5, -18, 1.6, 0)
  + P('#fff6dc', 'M-15 0l6 6 5-7 5 7 5-7 5 7 4-6q0 20-15 20T-15 0z') + P('#fff6dc', 'M-8-23l5-7 6 3 5-2 3 7-6-3-4 3-4-4z', 1.5) + '</g>';

const SCENES = {
  hok: () => bg('#bfe6ff', '#8fce7a', 8) + '<!--onderwerp-->' + R('#c99a5b', -34, -26, 68, 46) + P('#c8482b', 'M-44-24L0-56l44 32z') + P('#5a3420', 'M-14 20V0q14-18 28 0v20z') + R('#fff6dc', -28, -16, 12, 12) + R('#fff6dc', 16, -16, 12, 12) + E('#f2cf73', 0, 22, 34, 6),
  start: () => `<rect x="-170" y="-90" width="340" height="180" fill="#bfe6ff"/><rect x="-170" y="4" width="340" height="86" fill="#8fce7a"/>` + cloud(80, -34) + cloud(-90, -28) + C('#ffd23f', 34, -33, 9) + cloud(-30, -32) + '<!--onderwerp-->' + [-78, 0, 78].map((x) => E('#c99a5b', x, 14, 24, 8) + chick(x, 0)).join(''),
  // ganzenvak: een gans die de vaart erin houdt
  gans: (g) => bg('#aee0ff', '#e2c27a') + cloud(-28, -38) + cloud(30, -28) + P('#7cc26b', 'M-90 8q40-26 80-4t100-6v12H-90z')
    + g(2, -8, 0.52, 'rotate(10)') + L('M-38-18h-14M-36-6h-18M-34 6h-12', '#fff', 3) + [-30, -44].map((x) => C('#e8d3a8', x, 16, 5, 1.5)).join(''),
  terug: (g) => bg('#f7c6c0', '#c99a6b') + P('#d9847c', 'M-90 8q50-30 100-6t80-4v12H-90z') + g(0, -8, 0.52, 'rotate(-12)', true)
    + L('M30-22h16M28-10h20M30 2h14', '#fff', 3) + L('M-44-34q10 8 0 16M-38-30q5 4 0 9', INK),
  brood: (g) => bg('#f4d9a6', '#b98a5a') + R('#8a5230', -44, -48, 88, 56) + R('#ffe9b8', -37, -41, 74, 42) + [-22, 0, 22].map((x) => E('#e8a44c', x, -8, 10, 7) + L(`M${x - 5}-11l4 5M${x + 1}-12l4 6`)).join('')
    + P('#e0433a', 'M-46-48h92l-6-12h-80z') + L('M-28-59v11M-8-59v11M12-59v11M32-59v11', '#fff', 7) + g(-16, 8, 0.4),
  slaap: (g) => bg('#3f4a8a', '#5d8f5a') + C('#fff1b0', 28, -36, 10) + C('#3f4a8a', 33, -40, 8, 0) + [[-30, -40], [-6, -48], [8, -30]].map(([x, y]) => C('#fff', x, y, 1.8, 0)).join('')
    + g(-4, -2, 0.46) + P('#f2cf73', 'M-46 20q6-26 22-18 8-12 22-4 16-10 24 4 18-4 22 18z') + L('M-30 14l-6-9M-12 12l4-11M10 13l-3-10M28 15l7-9', '#c89a3c')
    + `<g font-weight="800" font-size="13" fill="#fff"><text x="8" y="-26">z</text><text x="17" y="-34">Z</text></g>`,
  spiegel: (g) => bg('#cfeaff', '#8fce7a') + cloud(24, -36) + E('#7fd0f0', 6, 12, 40, 14) + L('M-12 10q8-4 16 0M10 18q8-4 16 0', '#fff') + g(-14, -10, 0.46)
    + R(INK, 14, -34, 15, 24, 3) + R('#bfe9fb', 17, -31, 9, 17, 1) + L('M32-40l6-5M34-30h8M26-44l1-7', '#ffd23f', 3),
  bed: (g) => bg('#dbe9f7', '#4a5578') + stripes('#6f9fd8') + P('#2f6fb8', 'M-48-60h40q-4 30-16 50 8 14 4 24h-28z') + P('#2f6fb8', 'M20-60h30v64H34q-4-20-4-30-10-14-10-34z')
    + R('#8a5230', -42, -16, 8, 36) + R('#fff', -36, -8, 66, 22, 6) + E('#fff', -24, -10, 13, 8) + g(-12, -16, 0.38) + P('#3a7bc8', 'M-22-2q24-10 52 0v16h-52z')
    + R('#b9844f', 24, -20, 4, 38) + R('#b9844f', 42, -6, 4, 24) + R('#d8a94a', 22, 0, 26, 7) + L('M28-14h-4M28-7h-4', '#8a5230', 3),
  modder: (g) => bg('#bfe2f4', '#7a9a52') + cloud(-24, -38) + g(2, -12, 0.48) + P('#7a5230', 'M-46 8q4-12 24-8 10-10 26-4 22-6 30 6 18 6 4 16-12 12-40 9-36 4-44-6z')
    + C('#9a6a42', -20, 9, 4, 1.5) + C('#9a6a42', 16, 13, 6, 1.5) + L('M-34-8l-6-10M32-8l7-10M-26-12v-9', '#7a5230', 4),
  trampoline: (g) => bg('#aee0ff', '#8fce7a', 12) + cloud(-28, -40) + cloud(28, -20) + g(0, -28, 0.44, 'rotate(-14)') + E('#e0433a', 0, 8, 32, 9) + E(INK, 0, 7, 22, 5, 0)
    + L('M-28 10l-6 16M28 10l6 16M-10 17l-2 11M10 17l2 11', INK, 4) + L('M-22-2q-4-8 0-14M22-2q4-8 0-14', '#fff', 3),
  // molenLinks: molen en wind staan/komen van links, de gans rechts (kijkt nog steeds naar rechts)
  wind: (g, molenLinks) => bg('#b9dcff', '#8fce7a', 10)
    + `<g${molenLinks ? ' transform="translate(-66 0)"' : ''}>` + P('#c8684a', 'M20 12l6-38h14l6 38z') + L('M33-26l-18-18M33-26l18-18M33-26l18 16M33-26l-18 16', '#fff6dc', 6) + '</g>'
    + g(molenLinks ? 18 : -12, -8, 0.46, 'rotate(8)') + L(molenLinks ? 'M-18-34h12q8 0 5-7M-20-16h14M-34 10h26q7 0 4 7' : 'M-52-34h26q8 0 5-7M-54-18h16M-48 6h22q7 0 4 7', '#fff', 3) + (molenLinks ? [[-8, -46], [-16, 2], [40, -36]] : [[-36, -42], [-44, 16], [4, -40]]).map(([x, y]) => E('#7fb544', x, y, 6, 3, 1)).join(''),
  skateboard: (g) => bg('#ffd9a0', '#9aa4b5', 10) + R('#c8684a', -50, -34, 24, 44) + R('#8b55c7', 26, -46, 24, 56) + L('M-44-24h10M-44-12h10M32-34h10M32-20h10', '#ffe680', 4)
    + g(0, -12, 0.46) + P('#8b55c7', 'M-30 10q6 9 12 8h34q9 1 14-8l-9 3h-42z') + C('#ffd23f', -14, 22, 5) + C('#ffd23f', 16, 22, 5) + L('M-50 4h-10M-46 14h-12', '#fff', 3),
  banaan: (g) => bg('#ffe9b8', '#c99a6b', 8) + g(-4, -16, 0.48, 'rotate(-38)') + P('#ffd93b', 'M2 8q12 24 38 8-2 12-18 16Q4 34 2 8z') + L('M2 8l-3-7') + L('M-40 6l-10 8M-30 14l-8 10M28-28l9-8M32-16h12', '#fff', 3),
  boer: (g) => bg('#aee0ff', '#7cc26b', 2) + [10, 20, 30].map((y) => L(`M-60 ${y}h120`, '#4f9a44', 3) + [-34, -12, 10, 32].map((x) => C('#9be58b', x, y - 3, 4, 1.5)).join('')).join('')
    + P('#2f7fd8', 'M14 6l4-28h18l4 28h-8l-5-12-5 12z') + C('#f6c7a5', 27, -32, 10) + P('#2b2f3a', 'M17-38q0-12 12-11t10 10l5 2q-2 3-8 1z') + P('#e0433a', 'M19-22h16l-8 8z') + P('#ffd23f', 'M10 5h14v6H12zM30 5h14l-2 6H30z') + L('M21-32h3M31-32h3M22-26q5-4 10 0')
    + L('M6 8l8-52M8-44q0 9 6 9t8-7M14-46v10', '#4a4754', 3) + g(-24, -2, 0.4, '', true),
  nies: (g) => bg('#d8e8ff', '#a9d18e', 10) + g(-14, -8, 0.5) + P('#fff', 'M8-20q10-14 22-6 16-6 16 8 14 6 2 14 2 14-14 10-10 12-18-2-16 2-12-10-10-8 4-14z')
    + `<text x="28" y="-4" font-size="10" font-weight="800" text-anchor="middle" fill="${INK}">HATSJ!</text>` + C('#bfe9fb', 6, 8, 3, 1) + C('#bfe9fb', 18, 14, 2, 1),
  sok: (g) => bg('#bfe2f4', '#8fce7a', 16) + L('M-52-36q52 14 104 0', '#8a5230', 2.5) + R('#b9844f', -52, -40, 5, 60) + R('#b9844f', 47, -40, 5, 60)
    + P('#e0433a', 'M2-30h16v22q0 5 8 8 9 9-3 12t-18-8q-4-5-3-10z') + L('M2-23h16M2-17h16', '#fff', 3) + R('#ffd23f', 6, -35, 6, 9) + g(-24, 2, 0.38)
    + `<text x="-18" y="-18" font-size="18" font-weight="800" fill="${INK}">?</text>`,
  vos: (g) => bg('#ffc9a8', '#6f9a4a', 4) + [-40, -20, 34].map((x) => P('#2f6b45', `M${x - 14} 6l14-42 14 42z`)).join('') + g(-22, -6, 0.38, '', true)
    + `<g transform="translate(46 -24) scale(-.48 .48)">${PROPS.fox()}</g>` + tufts('#4f7a34', 18),
  wervelwind: (g) => bg('#6b7398', '#8a7a5a', 14) + [0, 1, 2, 3, 4].map((i) => E('#dfe6f4', i % 2 ? 5 : -3, -40 + i * 12, 36 - i * 6, 7)).join('') + g(12, -22, 0.34, 'rotate(70)')
    + [[-34, 6], [30, 10], [-30, -18]].map(([x, y]) => E('#c99a5b', x, y, 6, 3, 1)).join('') + P('#c8482b', 'M-44 14h16v-12l-8-7-8 7z'),
  kanon: (g) => bg('#ffd9a0', '#c99a6b', 8) + stripes('#e0433a') + P('#e0433a', 'M-54-42q54-26 108 0l-4 8q-50-18-100 0z') + `<g transform="translate(-40 -40) scale(.5)">${PROPS.cannon()}</g>` + g(30, -26, 0.3, 'rotate(-40)'),
  ladder: (g) => bg('#e8c99a', '#a9764a', 14) + L('M-30-60v80M-8-60v80M14-60v80M36-60v80', '#c99a6b', 3) + L('M-14 22L-2-44M12 22L24-44M-11 8h25M-8-6h25M-5-20h25M-3-34h25', '#8a5230', 5) + g(-28, 4, 0.36),
  vijver: (g) => bg('#aee0ff', '#4fb8dc', -4) + P('#7cc26b', 'M-90-2q40-20 80 0t100-4v8H-90z') + g(0, -10, 0.44) + E('#35a8d0', 0, 12, 36, 10) + E('#2fa84f', -30, 18, 14, 6) + C('#ff8fd0', -33, 14, 5) + L('M-12 10q12-5 24 0M16 22q9-4 18 0', '#fff'),
  ufo: (g) => bg('#2f2a5a', '#3f6a52', 16) + [[-36, -40], [30, -46], [38, -10], [-30, -8]].map(([x, y]) => C('#fff', x, y, 1.8, 0)).join('') + P('#fff1a8', 'M-10-24L-28 16h56L10-24z', 0)
    + P('#bfe9fb', 'M-13-30q0-18 13-18t13 18z') + E('#9be58b', 0, -28, 32, 10) + [-18, 0, 18].map((x) => C('#ffd23f', x, -26, 3, 1)).join('') + g(0, 0, 0.3, 'rotate(-18)'),
  ballon: (g) => bg('#aee0ff', '#7cc26b', 20) + cloud(-30, -24) + cloud(32, -40) + P('#ff6b6b', 'M0-52q27 0 27 26T7 4H-7Q-27 0-27-26T0-52z') + P('#ffd23f', 'M0-52q14 16 4 56h-8q-10-40 4-56z')
    + L('M-7 4l2 10M7 4l-2 10') + g(0, 6, 0.22) + R('#b9844f', -10, 12, 20, 12),
  magneet: (g) => bg('#e8d8ff', '#a9a0c0', 10) + P('#e0433a', 'M-6-30q0-18 24-18t24 18v26H28v-26q0-8-10-8t-10 8v26H-6z') + R('#e8e8ee', -6, -4, 14, 10) + R('#e8e8ee', 28, -4, 14, 10)
    + g(-28, 0, 0.4) + L('M-14-20q8 4 12 12M-16-8q6 2 9 8', '#8b55c7', 2.5),
  ei: (g) => bg('#ffe9b8', '#b98a5a', 10) + P('#c99a5b', 'M-40 6q8 28 40 28t40-28q-40 14-80 0z') + L('M-30 16l24 9M6 27l24-12M-12 10l20 6', '#8a5230') + P('#fff6dc', 'M14-22q13 0 14 22 0 13-14 13T0 0q1-22 14-22z') + g(-18, -14, 0.44),
  veer: (g) => bg('#3f5a8a', '#2f4a72', 12) + L('M0-58v14M-40-46l10 10M40-46l-10 10M-46-6h14M46-6h-14', '#ffe680', 3) + P('#ffd23f', 'M-18 12Q-22-30 6-44t26-6q-3 34-25 42t-25 20z') + L('M-24 20L27-44', INK, 2.5) + g(-26, 12, 0.3),
  mandje: (g) => bg('#ffd9d0', '#c99a6b', 12) + L('M-20-10q0-32 20-32t20 32', '#8a5230', 6) + P('#d99a55', 'M-32-12h64l-9 36h-46z') + L('M-27 0h54M-24 12h48M-10-11v34M10-11v34', '#8a5230')
    + `<text y="-18" font-size="22" font-weight="800" text-anchor="middle" fill="#8b55c7" stroke="#fff" stroke-width="4" paint-order="stroke">?</text>` + g(-34, 8, 0.28),
  // in de put: achterrand en gat, dan de gans (onderkant afgesneden), dan de voorwand
  put: (g) => bg('#aee0ff', '#8fce7a', 12) + L('M-34 8v-52M34 8v-52', '#8a5230', 6) + P('#c8482b', 'M-46-40L0-62l46 22z') + L('M-34-36h68', '#8a5230', 3)
    + E('#a7b4c2', 0, 6, 38, 12) + E('#23476b', 0, 6, 29, 8)
    + `<svg x="-29" y="-60" width="58" height="66" viewBox="-29 -60 58 66" overflow="hidden">${g(0, -6, 0.4)}</svg>`
    + E('#3f8fd0', 0, 9, 22, 4, 0) + P('#a7b4c2', 'M-38 6C-38 11-23 14-29 8 -22 15 22 15 29 8 23 14 38 11 38 6V32Q38 44 0 44T-38 32z')
    + L('M-36 24q36 11 72 0M-14 17v9M16 17v9M-2 32v10M-24 30v8M24 30v8', '#6d7b8c', 2),
};

/** Op welke vakken de gans de andere kant op kijkt (richting waarin de baan daar loopt). */
const MIRRORED = {
  standaard: [5, 27, 36, 39, 63],
  hectisch: [5, 36, 45, 46, 54, 56, 64, 69, 81, 88, 92, 106, 131, 147, 162],
};
MIRRORED.super = MIRRORED.hectisch;
export const sceneOptions = (mode, n) => ({ mirror: Boolean(MIRRORED[mode.id]?.includes(n)), molenLinks: mode.lastTile > 100 && n === 119 });

/** Tafereel voor een vak; met look/color staat jouw eigen gans erin. */
export function tileScene(tile, look = DEFAULT_LOOK, color = '#e0433a', { mirror = false, molenLinks = false } = {}) {
  const key = tile.type === 'gans' ? 'gans' : tile.art || { vooruit: 'wind', achteruit: 'banaan', wacht: 'slaap' }[tile.type] || tile.type;
  const scene = SCENES[key === 'ruil' ? 'gans' : key] || SCENES.mandje;
  const draw = (turnGoose) => scene((x, y, s, extra, flip) => goose(x, y, s, look, color, extra, Boolean(flip) !== turnGoose), molenLinks);
  let art = draw(false);
  // Spiegelen: het hele tafereel, maar staat er tekst in (?, z, HATSJ) dan alleen de gans.
  const wholeScene = mirror && !art.includes('<text');
  if (mirror && !wholeScene) art = draw(true);
  // het onderwerp kleiner dan de achtergrond, zodat het ruim in het vak past; grote taferelen nog kleiner
  const k = ['kanon', 'trampoline', 'put', 'veer', 'ballon'].includes(key) ? 0.6 : 0.76;
  const [back, ...rest] = art.split('<!--onderwerp-->');
  const subject = rest.join('');
  const html = `${back}<g transform="translate(0 -10) scale(${k}) translate(0 10)">${subject}</g>`;
  return wholeScene ? `<g transform="scale(-1 1)">${html}</g>` : html;
}
