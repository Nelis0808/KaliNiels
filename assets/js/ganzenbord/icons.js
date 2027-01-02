// =================================================================
// GANZENBORD — PICTOGRAMMEN (eigen tekeningen, vak van 48 x 48 rond 0,0)
// =================================================================
const I = '#2b2140';
const s = (fill, d, w = 2.5) => `<path d="${d}" fill="${fill}" stroke="${I}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const c = (fill, x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${I}" stroke-width="2.5"/>`;
const l = (d, col = I, w = 3) => s('none', d, w).replace(`stroke="${I}"`, `stroke="${col}"`);
const foot = (x, y) => `<g transform="translate(${x} ${y}) rotate(35)">${s('#ff9f1c', 'M0 10L-10-6q5 2 5-6 3 5 5-2 2 7 5 2 0 8 5 6z', 2)}</g>`;

export const ICONS = {
  poten: foot(-10, 8) + foot(5, -8) + l('M8 15h12m-6-6l6 6-6 6', '#c8482b', 4),
  // Standaard: een rustige gans
  gansje: l('M-6 17v6m-5 0h10M7 17v6m-5 0h10', '#ff9f1c', 3)
    + s('#fff', 'M-21 1l8 4q3-5 12-5h5q-2-6 0-11 2-9 10-9t9 9q0 4-3 7-4 5-1 9 5 4 4 9-3 14-22 14-19 0-22-27z')
    + s('#ff9f1c', 'M16-14q8 0 10 5-5 3-11 1z', 2) + c(I, 10, -13, 1.8) + s('#e0433a', 'M4-2q6 4 12 1l1 5q-7 4-14 0z', 2) + l('M-12 9q6 8 18 5', I, 2),
  // Super Hectisch: een tornado met bliksem en een muntje
  superstorm: [0, 1, 2, 3].map((i) => `<ellipse cx="${(i % 2 ? -2 : -7)}" cy="${-15 + i * 10}" rx="${17 - i * 3.5}" ry="5" fill="#d9c8ff" stroke="${I}" stroke-width="2.5"/>`).join('')
    + s('#ffd23f', 'M13-24L4-3h8L7 16l18-25h-9l6-15z') + c('#ffd23f', 17, 17, 7) + l('M17 13.5v7', I, 2),
  slaap: s('#ffd23f', 'M-4-18q-16 6-14 22t24 14q14-4 14-14-18 8-26-4t2-18z') + l('M4-18h10l-10 10h10M16-4h6l-6 6h6', I, 2.5),
  brood: s('#e8a44c', 'M-20 4q-2-18 20-18t20 18v10h-40z') + l('M-10-8l-4 10M2-11l-4 11M13-8l-3 10'),
  spiegel: c('#bfe9fb', -2, -5, 15) + l('M9 6l11 13', '#8a5230', 7) + l('M-10-8q3-7 10-7', '#fff'),
  bed: s('#c8684a', 'M-22-14h7v30h-7z') + s('#8fd8ff', 'M-15 0h36v10h-36z') + c('#fff', -8, -3, 6) + l('M-19 16v4M18 10v10'),
  modder: s('#8a5a34', 'M-22 8q-2-10 12-9 4-12 16-5 17-4 16 10 0 12-22 12T-22 8z') + c('#a9764a', -6, 6, 3) + c('#a9764a', 10, 9, 4) + l('M-8-12l-3-8M6-12l4-8M0-13v-9', '#8a5a34'),
  trampoline: s('#e0433a', 'M-22 4h44v8h-44z') + l('M-16 12l-4 10M16 12l4 10M0 12v8') + l('M0-2v-18m-7 7l7-8 7 8', '#2fa84f', 4.5),
  wind: l('M-20-10h22q9 0 7-8t-10-3M-20 2h34q10 0 7 9t-11 4M-18 13h16', '#2f7fd8', 4),
  skateboard: s('#8b55c7', 'M-23-2q4 9 10 8h26q7 1 10-8l-7 3h-32z') + c('#ffd23f', -11, 13, 5) + c('#ffd23f', 12, 13, 5),
  banaan: s('#ffd93b', 'M-19-10q8 28 38 14 0 8-10 14Q-12 30-19-10z') + l('M-19-10l-2-6'),
  boer: s('#f2cf73', 'M-18-4q4-16 18-16t18 16z') + l('M-22-4h44') + l('M0 2v20M-10 2q0 10 10 10t10-10', '#4a4754'),
  nies: s('#e8f4ff', 'M-20 8q-6-12 8-14 2-14 17-9 16-3 14 11 10 9-4 14-8 8-18 1-14 6-17-3z') + l('M-12 0h9M-2 8h13M-16-18l-5-4'),
  sok: s('#e0433a', 'M-8-20h16v24q0 5 8 8 9 8-3 11t-19-7q-3-4-2-9z') + l('M-8-13h16M-8-7h16', '#fff'),
  vos: s('#e8702a', 'M-20-20l11 9h18l11-9 1 20-21 21-21-21z') + s('#fff', 'M-21 0l14 2 7 19zM21 0L7 2 0 21z', 2) + c(I, -8, -2, 1.5) + c(I, 8, -2, 1.5) + c(I, 0, 19, 2.5),
  wervelwind: [0, 1, 2, 3].map((i) => `<ellipse cx="${i % 2 ? 3 : -2}" cy="${-14 + i * 10}" rx="${20 - i * 4}" ry="5" fill="#eef3ff" stroke="${I}" stroke-width="2.5"/>`).join(''),
  kanon: s('#4a4754', 'M-12 8l-6-12L14-20q8-2 10 6t-5 11z') + c('#c8482b', -6, 10, 11) + c('#ffd23f', -6, 10, 3),
  vijver: `<ellipse cy="4" rx="23" ry="15" fill="#35c3e0" stroke="${I}" stroke-width="2.5"/>` + s('#2fa84f', 'M-4 2L-16-2q2-9 13-7t9 8z', 2) + c('#ff8fd0', 9, 7, 5) + l('M-12 12q5-3 10 0', '#fff', 2),
  ufo: s('#bfe9fb', 'M-10-4q0-15 10-15t10 15z') + `<ellipse cy="1" rx="23" ry="9" fill="#9be58b" stroke="${I}" stroke-width="2.5"/>` + c('#ffd23f', -11, 2, 2.5) + c('#ffd23f', 0, 4, 2.5) + c('#ffd23f', 11, 2, 2.5) + l('M-10 12l-5 10M10 12l5 10', '#ffd23f'),
  ballon: s('#ff6b6b', 'M0-23q18 0 18 16T5 10H-5Q-18 7-18-7T0-23z') + s('#ffd23f', 'M0-23q9 10 3 33h-6q-6-23 3-33z', 2) + l('M-5 10l1 6M5 10l-1 6') + s('#b9844f', 'M-6 15h12v8H-6z'),
  magneet: s('#e0433a', 'M-18-6q0-16 18-16t18 16v22H7V-5q0-7-7-7t-7 7v21h-11z') + s('#e8e8ee', 'M-18 8h11v8h-11zM7 8h11v8H7z', 2),
  ei: s('#c99a5b', 'M-22 6q4 16 22 16t22-16q-22 8-44 0z') + l('M-18 11l14 5M4 17l14-7', '#8a5230', 2) + s('#fff6dc', 'M0-20q11 0 12 19 0 11-12 11T-12-1Q-11-20 0-20z'),
  veer: s('#ffd23f', 'M-16 18Q-18-6 2-18t18-4q-2 24-18 30t-18 10z') + l('M-19 22L14-15') + l('M-6 6l-8-2M2-3l-9-3M-1 9l8 1M7-1l8 1', I, 2),
  mandje: l('M-13-2q0-20 13-20t13 20', '#8a5230', 5) + s('#d99a55', 'M-22-4h44l-6 24h-32z') + l('M-17 5h34M-14 13h28M-7-3v22M7-3v22', '#8a5230', 2),
  put: s('#a7b4c2', 'M-18 2h36v18q-18 7-36 0z') + `<ellipse cy="2" rx="18" ry="6" fill="${I}"/>` + l('M-15 1v-17M15 1v-17') + s('#c8482b', 'M-22-13L0-24l22 11z') + l('M-6 11h8M6 17h7', I, 2),
  ruil: l('M-18-6q14-18 33-6m2-9l-2 10-10-1M18 6Q4 24-15 12m-2 9l2-10 10 1', '#8b55c7', 4.5),
  vlag: l('M-14 22v-42') + s('#fff', 'M-14-20h30v22h-30z') + s(I, 'M-14-20h10v11h-10zM6-20h10v11H6zM-4-9H6V2H-4z', 1),
  beker: s('#ffd23f', 'M-13-19h26v11q0 14-13 14T-13-8z') + l('M-13-15h-7q0 12 9 13M13-15h7q0 12-9 13M0 6v9') + s('#ffd23f', 'M-10 15h20v6h-20z'),
};

export const icon = (name, size = 24) => `<svg class="gb-icon" viewBox="-26 -26 52 52" width="${size}" height="${size}" aria-hidden="true">${ICONS[name] || ''}</svg>`;

const BY_TYPE = { gans: 'poten', wacht: 'slaap', vooruit: 'wind', achteruit: 'banaan', ballon: 'ballon', ladder: '' };
export const artOf = (tile) => tile.art ?? BY_TYPE[tile.type] ?? tile.type;
