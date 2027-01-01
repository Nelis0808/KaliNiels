// =================================================================
// GANZENBORD — TEKENINGEN (alles SVG, dikke cartoonlijnen)
// =================================================================
export const INK = '#2b2140';
const L = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

const HATS = (c) => ({
  none: '',
  cap: `<path d="M56 18q2-15 17-13t12 14z" fill="${c}" ${L}/><path d="M82 17q14-2 15 4l-13 2z" fill="${c}" ${L}/>`,
  crown: `<path d="M59 17l-2-16 10 8 6-10 6 10 9-7-3 16z" fill="#ffd23f" ${L}/>`,
  party: `<path d="M60 16L72-10l12 27z" fill="${c}" ${L}/><circle cx="72" cy="-9" r="4.5" fill="#fff" ${L}/>`,
  straw: `<ellipse cx="72" cy="17" rx="24" ry="6" fill="#f2cf73" ${L}/><path d="M60 16q2-14 12-14t12 14z" fill="#f2cf73" ${L}/><path d="M61 13h22" stroke="${c}" stroke-width="4"/>`,
  top: `<path d="M61 15V-8h22v23z" fill="#2b2140" ${L}/><path d="M53 16h38" ${L} stroke-width="5"/><path d="M62 9h20" stroke="${c}" stroke-width="5"/>`,
  bow: `<path d="M70 14L56 4v18zM70 14l14-10v18z" fill="${c}" ${L}/><circle cx="70" cy="14" r="4" fill="${c}" ${L}/>`,
});
const GLASSES = {
  none: '',
  glasses: `<g fill="#ffffff55" ${L} stroke-width="2"><circle cx="69" cy="27" r="7"/><circle cx="83" cy="27" r="6"/><path d="M76 26h1M62 27l-7-3" fill="none"/></g>`,
  sun: `<g fill="${INK}" ${L} stroke-width="2"><path d="M61 22h15q0 12-8 12t-7-12zM77 22h13q0 11-7 11t-6-11z"/><path d="M62 24l-8-2"/></g>`,
  monocle: `<g fill="#ffffff55" ${L} stroke-width="2"><circle cx="81" cy="27" r="7"/><path d="M82 34q-2 14-14 20" fill="none"/></g>`,
};
const NECK = (c) => ({
  none: '',
  scarf: `<path d="M58 50q12 8 25 1l2 9q-14 9-29 0z" fill="${c}" ${L}/><path d="M62 58l-9 20 11 3 7-20z" fill="${c}" ${L}/>`,
  bowtie: `<path d="M70 55L57 48v15zM70 55l13-7v15z" fill="${c}" ${L}/><circle cx="70" cy="55" r="4" fill="${c}" ${L}/>`,
  chain: `<path d="M58 51q12 17 26 0" fill="none" stroke="#f4b400" stroke-width="4"/><circle cx="71" cy="62" r="6" fill="${c}" ${L}/>`,
});

/** Een gans in een vak van 110 x 120 (kijkt naar rechts, voeten op y=110). Delen hebben klassen voor animaties. */
export function gooseInner(look, color) {
  const f = look.feather;
  const b = look.beak;
  return `
  <g class="gb-legs"><g class="gb-leg gb-leg-l"><path d="M44 88v18l-8 5h17l-5-5V88" fill="${b}" ${L}/></g><g class="gb-leg gb-leg-r"><path d="M62 88v18l-8 5h17l-5-5V88" fill="${b}" ${L}/></g></g>
  <g class="gb-torso">
    <path d="M22 66L4 54q4 22 14 28z" fill="${f}" ${L}/>
    <path d="M18 70q0-20 30-20h10q-2-12 1-24 3-13 16-13t15 15q1 8-5 14-7 8-4 16 9 6 7 16-5 29-36 29-33 0-34-33z" fill="${f}" ${L}/>
    <g class="gb-wing"><path d="M28 66q22-12 38 4-4 20-26 18l-4-5-6 1-1-7-6-2z" fill="${f}" ${L}/><path d="M38 72q10 0 16 6" fill="none" ${L} stroke-width="2" opacity=".45"/></g>
    <g class="gb-beak"><path d="M86 28q14-1 21 9-9 5-23 3z" fill="${b}" ${L}/><path d="M86 35l15 2" fill="none" ${L} stroke-width="2"/></g>
    <g class="gb-eyes"><circle cx="71" cy="27" r="5" fill="#fff" ${L} stroke-width="2"/><circle cx="72.5" cy="27.5" r="2.4" fill="${INK}"/><circle cx="82" cy="27" r="4" fill="#fff" ${L} stroke-width="2"/><circle cx="83" cy="27.5" r="2" fill="${INK}"/></g>
    ${NECK(color)[look.neck] || ''}${GLASSES[look.glasses] || ''}${HATS(color)[look.hat] || ''}
  </g>`;
}
export const gooseSvg = (look, color, size = 80, cls = '') =>
  `<svg class="gb-goose ${cls}" width="${size}" height="${size * 1.1}" viewBox="0 -12 110 126" overflow="visible" aria-hidden="true">${gooseInner(look, color)}</svg>`;

const wrap = (vb, inner, w) => { const [, , vw, vh] = vb.split(' ').map(Number); return `<svg viewBox="${vb}" width="${w}" height="${(w * vh) / vw}" overflow="visible" aria-hidden="true">${inner}</svg>`; };
export const PROPS = {
  fox: () => wrap('0 0 140 100', `<path d="M40 62Q6 70 4 34q18 2 40 16z" fill="#e8702a" ${L}/><path d="M6 36q2 14 14 16l2-10z" fill="#fff" ${L}/>
    <ellipse cx="66" cy="66" rx="36" ry="20" fill="#e8702a" ${L}/><path d="M42 80v16h10V84M76 84v12h10V78" fill="#5a3420" ${L}/>
    <path d="M84 40l4-30 18 18 18-16 2 30q12 8 12 16-20 16-44 4z" fill="#e8702a" ${L}/><path d="M96 56q18 4 38 2-18 18-38-2z" fill="#fff" ${L}/>
    <circle cx="136" cy="57" r="4" fill="${INK}"/><path d="M98 40l10 4M122 44l-9 3" ${L}/><circle cx="104" cy="48" r="3" fill="${INK}"/><circle cx="118" cy="49" r="3" fill="${INK}"/>`, 150),
  cannon: () => wrap('0 0 170 130', `<g class="gb-barrel"><path d="M42 92L24 56 128 10q14-4 20 10t-6 22z" fill="#4a4754" ${L}/><path d="M122 6l24 48" ${L} stroke-width="10" stroke="#f4b400"/><path d="M60 46l16 36" stroke="#f4b400" stroke-width="8"/></g>
    <circle cx="56" cy="94" r="30" fill="#c8482b" ${L}/><circle cx="56" cy="94" r="9" fill="#f4b400" ${L}/><path d="M56 64v60M26 94h60M35 73l42 42M77 73l-42 42" ${L}/>`, 190),
  tornado: () => wrap('0 0 120 130', [0, 1, 2, 3, 4, 5].map((i) => `<ellipse class="gb-twist" style="--i:${i}" cx="60" cy="${18 + i * 20}" rx="${54 - i * 8}" ry="12" fill="#cfd8ea" opacity=".92" ${L}/>`).join(''), 140),
  star: () => wrap('0 0 30 30', `<path d="M15 2l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#ffd23f" ${L} stroke-width="2"/>`, 26),
  banana: () => wrap('0 0 60 40', `<path d="M4 8q20 34 52 12 0 8-10 14Q18 44 4 8z" fill="#ffd93b" ${L}/>`, 60),
  spring: () => wrap('0 0 70 60', `<path d="M14 54l42-8-42-8 42-8-42-8 42-8" fill="none" ${L} stroke-width="5"/><path d="M6 10h58M8 56h54" ${L} stroke-width="7"/>`, 70),
};

