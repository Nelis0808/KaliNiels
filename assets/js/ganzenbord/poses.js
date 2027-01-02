// =================================================================
// GANZENBORD — WAT EEN GANS VASTHOUDT EN HOE HIJ WACHT
// Tekeningen in ganscoördinaten (110 breed, voeten op y=110).
// =================================================================
import { INK, gooseInner } from './art.js';

const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;
const P = (fill, d) => `<path d="${d}" fill="${fill}" ${S}/>`;
const C = (fill, x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${S}/>`;

/** Opgeheven vleugel die iets vastheeft; alles in de groep zwaait mee. Hand op (100,42). */
export const arm = (feather, item = '') => `<g class="gb-arm">${item}${P(feather, 'M38 74q22-4 38-18t22-22l8 4-3 5 6 3-7 6 3 6q-17 18-35 23t-32-7z')}</g>`;

export const ITEMS = {
  cup: `<g transform="translate(102 30)">${P('#ffd23f', 'M-16-24h32v12q0 18-16 18t-16-18z')}<path d="M-16-19h-8q0 14 12 15M16-19h8q0 14-12 15" fill="none" ${S}/>${P('#ffd23f', 'M-4 6h8v9h-8zM-11 15h22v6h-22z')}</g>`,
  balloon: `<path d="M101 40q14-30 2-58" fill="none" ${S} stroke-width="2"/>${P('#ff6b6b', 'M103-78q24 0 24 24t-24 36q-24-12-24-36t24-24z')}<path d="M92-64q4-8 12-8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
  sign: (text) => {
    const w = Math.max(70, text.length * 11 + 18);
    return `<path d="M101 56V-8" stroke="#8a5230" stroke-width="7" stroke-linecap="round"/><rect x="${101 - w / 2}" y="-40" width="${w}" height="34" rx="6" fill="#ffe8b8" ${S}/><text x="101" y="-17" class="gb-signtext">${text}</text>`;
  },
};

/** Sta rechtop met voorwerp in de vleugel (bijv. de beker op het podium). */
export const holding = (look, color, item, size = 80, cls = '') => `<svg class="gb-goose gb-holds ${cls}" width="${size}" height="${size * 1.1}" viewBox="0 -12 126 126" overflow="visible" aria-hidden="true">${gooseInner(look, color)}${arm(look.feather, ITEMS[item])}</svg>`;

const zzz = `<g class="gb-zzz" font-size="20" font-weight="800" fill="#fff" stroke="${INK}" stroke-width=".8"><text x="96" y="10">z</text><text x="108" y="-4">Z</text></g>`;
const hay = P('#f2cf73', 'M0 112q6-34 30-24 10-18 30-6 22-14 32 6 22-6 24 24z') + `<path d="M24 102l-8-12M48 98l4-15M72 100l-4-13M96 104l9-11" stroke="#c89a3c" stroke-width="3"/>`;
const bed = (y) => P('#8a5230', 'M-8 66h10v52H-8z') + P('#fff', `M2 ${y}q50-14 106 0v${114 - y}H2z`) + P('#3a7bc8', `M10 ${y + 10}q48-10 98 0v${104 - y}H10z`);
const mud = (y) => P('#7a5230', `M-4 ${y + 14}q6-18 30-12 16-14 38-6 30-8 40 8 20 8 4 18-20 14-58 10-48 4-54-18z`) + C('#9a6a42', 24, y + 14, 5) + C('#9a6a42', 84, y + 18, 7);

// De put: de gans zit ín de put (achterrand en gat erachter, voorwand ervoor, onderkant afgesneden).
const RIM = 82; // hoogte van de putrand in ganscoördinaten
const wellBack = () => `<ellipse cx="55" cy="${RIM}" rx="52" ry="15" fill="#a7b4c2" ${S}/><ellipse cx="55" cy="${RIM}" rx="43" ry="10" fill="#23476b" ${S}/>`;
const wellFront = () => P('#a7b4c2', `M3 ${RIM}H12C14 ${RIM + 13} 96 ${RIM + 13} 98 ${RIM}H107V${RIM + 34}Q55 ${RIM + 54} 3 ${RIM + 34}z`)
  + `<path d="M5 ${RIM + 22}q50 16 100 0M34 ${RIM + 13}v15M76 ${RIM + 13}v15M55 ${RIM + 31}v13M18 ${RIM + 29}v10M92 ${RIM + 29}v10" fill="none" ${S} stroke-width="2"/>`;
let wellId = 0;
/** Zet de romp lager en snijd alles onder de waterlijn weg. */
function sinkIn(svg, depth) {
  const torso = svg.querySelector('.gb-torso');
  const id = `gbwell${(wellId += 1)}`;
  const NS = 'http://www.w3.org/2000/svg';
  const holder = document.createElementNS(NS, 'g');
  holder.setAttribute('class', 'gb-sunk');
  holder.setAttribute('clip-path', `url(#${id})`);
  holder.innerHTML = `<clipPath id="${id}"><path d="M-60-80H170V${RIM}H98C96 ${RIM + 13} 14 ${RIM + 13} 12 ${RIM}H-60z"/></clipPath><g transform="translate(0 ${depth})"></g>`;
  torso.replaceWith(holder);
  holder.lastElementChild.append(torso);
}
/** Haal de gans weer uit de put. */
function liftOut(svg) {
  const holder = svg?.querySelector('.gb-sunk');
  if (holder) holder.replaceWith(holder.querySelector('.gb-torso'));
}

/**
 * Per soort wachten: [bij 2 (of 3) beurten, bij 1 beurt]. Elk: front (over de gans),
 * cls (houding) en say (wat hij mompelt als hij overslaat).
 */
const WAIT = {
  brood: [null, { front: () => `<g class="gb-peck">${P('#e8a44c', 'M82 66q-2-18 20-18t20 18v8H82z')}<path d="M92 54l-3 9M103 52l-3 11" ${S}/></g>` + C('#e8a44c', 70, 110, 3) + C('#e8a44c', 90, 108, 2.5), say: 'Nog één korstje...' }],
  slaap: [null, { front: () => hay + zzz, cls: 'is-asleep', say: 'Zzz... hooi...' }],
  spiegel: [null, { front: (f) => arm(f, `<g transform="translate(102 28)"><path d="M0 8v18" stroke="#8a5230" stroke-width="7"/>${C('#bfe9fb', 0, -6, 15)}</g>`), say: 'Deze kant is mooier.' }],
  bed: [{ front: () => bed(78) + P('#3a7bc8', 'M58 14q8-22 28-10l12 18-14-6z') + C('#fff', 99, 23, 4) + zzz, cls: 'is-asleep', say: 'Zzz... vijf sterren...' },
    { front: (f) => bed(92) + arm(f, `<g transform="translate(102 34)">${P('#fff', 'M-10-10h20v18q-10 6-20 0z')}<path d="M10-4q10 2 0 10M-3-16q-4-6 0-10M5-16q-4-6 0-10" fill="none" ${S} stroke-width="2"/></g>`), say: 'Eerst ontbijt op bed.' }],
  modder: [{ front: () => mud(80) + `<g class="gb-drops" fill="#8fd8ff" stroke="${INK}" stroke-width="2"><path d="M46 8q8 12 0 14t0-14zM104 16q8 12 0 14t0-14z"/></g>`, say: 'Muurvast!' },
    { front: () => mud(96) + `<path d="M18 96l-12-16M96 98l14-14M30 92l-4-18" stroke="#7a5230" stroke-width="6" stroke-linecap="round"/>`, cls: 'is-pulling', say: 'Bijna... los!' }],
  put: [{ back: () => wellBack(), front: () => wellFront() + `<path d="M5 84V24M105 84V24" stroke="#8a5230" stroke-width="7" stroke-linecap="round"/>` + P('#c8482b', 'M-2 28L55-10l57 38z'), sink: 30, say: 'Hallooo? Iemand?' },
    { back: () => wellBack(), front: (f) => wellFront() + arm(f, `<path d="M102 46V-40" stroke="#c99a5b" stroke-width="6" stroke-dasharray="9 4"/>`), sink: 26, cls: 'is-pulling', say: 'Een touw!' }],
  buik: [null, { front: () => P('#e0433a', 'M46 70q-6 30 10 34h18q14-6 8-34-8-8-18-4-10-6-18 4z') + P('#e0433a', 'M58 58h12v10H58z'), cls: 'is-queasy', say: 'Au, mijn buikje.' }],
  ei: [null, { front: () => P('#fff6dc', 'M56 18q4-18 18-18t16 18l-7-5-6 7-6-7-6 7z') + P('#ffd23f', 'M66 22q4 10 10 0z'), cls: 'is-dizzyface', say: 'Glibberig spul...' }],
};

/** Zet (of verwijder) de wachthouding van een gans. */
export function setWait(token, player, kind, turns) {
  token.querySelectorAll('.gb-pose').forEach((n) => n.remove());
  liftOut(token.querySelector('.gb-goose'));
  token.classList.remove('is-waiting', 'is-asleep', 'is-pulling', 'is-queasy', 'is-dizzyface');
  if (!turns) return '';
  const pair = WAIT[kind] || WAIT.slaap;
  const v = (turns > 1 ? pair[0] : pair[1]) || pair[1];
  const svg = token.querySelector('.gb-goose');
  if (v.sink) sinkIn(svg, v.sink);
  if (v.back) svg.insertAdjacentHTML('afterbegin', `<g class="gb-pose">${v.back()}</g>`);
  svg.insertAdjacentHTML('beforeend', `<g class="gb-pose">${v.front(player.look.feather)}</g>`);
  token.classList.add('is-waiting', ...(v.cls ? [v.cls] : []));
  return v.say;
}

/** Laat een gans een bordje omhoog houden en ermee zwaaien. */
export function holdSign(token, player, text, ms = 2200) {
  const svg = token.querySelector('.gb-goose, .gb-floater svg');
  const host = token.querySelector('.gb-seated') || svg;
  if (!host || host.querySelector('.gb-signpose')) return;
  const facedLeft = token.classList.contains('is-left');
  token.classList.remove('is-left'); // anders staat de tekst in spiegelbeeld
  token.classList.add('is-signing');
  host.insertAdjacentHTML('beforeend', `<g class="gb-signpose">${arm(player.look.feather, ITEMS.sign(text))}</g>`);
  setTimeout(() => {
    host.querySelector('.gb-signpose')?.remove();
    token.classList.remove('is-signing');
    token.classList.toggle('is-left', facedLeft);
  }, ms);
}
