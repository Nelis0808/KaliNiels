// =================================================================
// GANZENBORD — SPELMODI
// -----------------------------------------------------------------
// Elke modus is één object. Het spel (engine, bord, scherm) leest alles
// hieruit, dus een nieuwe modus = een nieuw bestand + een regel hieronder.
//   id, name, emoji, description, available
//   lastTile    nummer van het eindvak (het grote middenvak)
//   dice        aantal dobbelstenen
//   bonusRoll   bij welke worp je nog een keer mag (of null)
//   laps        aantal rondes van de spiraal (voor geometry.js)
//   tiles       { [vak]: { type, ...opties } }  → effecten staan in engine.js
// =================================================================
import standaard from './standaard.js';
import hectisch from './hectisch.js';

const superHectisch = () => ({ ...MODES.find((m) => m.id === 'hectisch'), id: 'super', name: 'Super Hectisch' });
export const MODES = [standaard, hectisch];
export const modeById = (id) => MODES.find((m) => m.id === id && m.available) || standaard;

const sup = superHectisch();
sup.tiles = { ...sup.tiles };
// ganzenhokken (winkels) op vrije vakken
const taken = new Set(Object.entries(sup.tiles).flatMap(([n, t]) => [Number(n) + (t.steps || 0), t.to]));
[9, 31, 44, 57, 79, 101, 123, 146, 157].forEach((want) => {
  let n = want;
  while (sup.tiles[n] || taken.has(n)) n += 1;
  sup.tiles[n] = { type: 'hok', title: 'Ganzenhok', text: 'Tijd om te winkelen!' };
});
sup.description = 'Hectisch met winkels en items.';
MODES.push(sup);
