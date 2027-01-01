// =================================================================
// GANZENBORD — TAFEREEL OP DE INFORMATIEKAART
// Lucht, zon, heuvels, de gans van de speler en wat hem overkomt.
// =================================================================
import { INK, PROPS, gooseInner } from './art.js';
import { ICONS, artOf } from './icons.js';

const MOOD = { vos: 1, kanon: 1, wervelwind: 1, achteruit: 1, put: 1, wacht: 2, ufo: 2 };

export function scene(player, tile) {
  const mood = MOOD[tile.type] || 0;
  const [sky, hill, ground] = [['#bfe9fb', '#8fd07a', '#6fbb5a'], ['#ffc9a8', '#c99a6b', '#a97c52'], ['#4a4a8a', '#3f7a66', '#2f6152']][mood];
  const art = artOf(tile) || (tile.type === 'ladder' ? 'ladder' : '');
  const ladder = `<g stroke="#8a5230" stroke-width="3" fill="none" stroke-linecap="round"><path d="M-12 24L-2-24M6 24l10-48M-9 10h18M-6-3h18M-3-16h18"/></g>`;
  let prop;
  if (tile.type === 'vos') prop = `<g transform="translate(350 78) scale(-1 1)">${PROPS.fox()}</g>`;
  else if (tile.type === 'kanon') prop = `<g transform="translate(180 30)">${PROPS.cannon()}</g>`;
  else prop = `<g class="gb-scene-prop"><g transform="translate(268 96) scale(2.6)">${art === 'ladder' ? ladder : ICONS[art] || ICONS.vlag}</g></g>`;
  return `<svg class="gb-scene" viewBox="0 0 360 180" role="img" aria-label="Plaatje bij ${tile.title.replace(/["<&]/g, '')}">
    <rect width="360" height="180" fill="${sky}"/>
    <g class="gb-scene-sun"><circle cx="316" cy="34" r="18" fill="${mood === 2 ? '#fff6dc' : '#ffd23f'}" stroke="${INK}" stroke-width="3"/></g>
    <g fill="#fff" opacity=".8"><ellipse cx="66" cy="34" rx="34" ry="12"/><ellipse cx="78" cy="26" rx="18" ry="13"/><ellipse cx="200" cy="22" rx="28" ry="9"/></g>
    <path d="M0 130q70-52 150-6 90-50 210 2v54H0z" fill="${hill}" stroke="${INK}" stroke-width="3"/>
    <path d="M0 150q180-18 360 0v30H0z" fill="${ground}" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="98" cy="160" rx="46" ry="9" fill="#0003"/>
    <g transform="translate(42 46)"><g class="gb-scene-goose">${gooseInner(player.look, player.color)}</g></g>${prop}</svg>`;
}
