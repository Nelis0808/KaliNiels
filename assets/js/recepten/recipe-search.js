// =================================================================
// GEDEELD voor de drie receptenpagina's (AH, Elders, Eigen)
//   - "Bedoeld u: …" bij een zoekterm die niets oplevert
//   - één gedeeld "aantal personen" (standaard 4)
// =================================================================

import { escapeHtml } from '../modules/utils.js';

export const NO_RESULTS_TEXT = 'Geen recepten gevonden met deze filters.';

// Eén sleutel voor alle receptenpagina's: wat je op de ene kiest, geldt ook op de andere.
export const SERVINGS_STORAGE_KEY = 'recepten-aantal-personen';

export const normalizeText = (value) => String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const queryWords = (query) => normalizeText(query).split(/\s+/).filter(Boolean);

// Aantal typefouten tussen twee woorden (verwisselde buurletters tellen als één).
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * Zoekt een verbeterde zoekterm op basis van de woorden in `texts`.
 * `isValid(kandidaat)` controleert of die zoekterm echt resultaten geeft
 * (mag async zijn); alleen dan wordt hij voorgesteld. Anders null.
 */
export async function suggestQuery(query, texts, isValid) {
  const vocabulary = new Map(); // genormaliseerd -> { word, count }
  texts.forEach((text) => {
    (String(text ?? '').toLowerCase().match(/\p{L}{3,}/gu) || []).forEach((word) => {
      const key = normalizeText(word);
      const entry = vocabulary.get(key);
      if (entry) entry.count += 1;
      else vocabulary.set(key, { word, count: 1 });
    });
  });

  const keys = [...vocabulary.keys()];
  const typed = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  let candidates = [''];
  let changed = false;

  for (const word of typed) {
    const key = normalizeText(word);
    let options = [word]; // komt het woord (deels) voor, dan blijft het staan
    if (key.length >= 3 && !keys.some((k) => k.includes(key))) {
      const max = key.length <= 4 ? 1 : 2;
      const close = keys
        // ook vergelijken met het begin van een woord: "lasanj" -> "lasagne"
        .map((k) => ({ k, score: Math.min(distance(key, k), k.length > key.length && key.length > 4 ? distance(key, k.slice(0, key.length)) + 0.5 : Infinity) }))
        .filter((entry) => entry.score <= max)
        .sort((a, b) => a.score - b.score || vocabulary.get(b.k).count - vocabulary.get(a.k).count)
        .slice(0, 4)
        .map((entry) => vocabulary.get(entry.k).word);
      if (close.length) { options = close; changed = true; }
    }
    candidates = candidates.flatMap((start) => options.map((option) => `${start} ${option}`.trim())).slice(0, 6);
  }

  if (!changed) return null;
  for (const candidate of candidates) {
    if (await isValid(candidate)) return candidate;
  }
  return null;
}

/**
 * De regel "Bedoeld u: …" direct onder de statusregel. `onPick(tekst)` wordt
 * aangeroepen als je erop klikt. Geeft { show(tekst), hide() } terug.
 */
export function createSuggestion(statusEl, onPick) {
  const el = document.createElement('p');
  el.className = 'rpt-suggestion hidden';
  statusEl.insertAdjacentElement('afterend', el);
  el.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) onPick(button.dataset.query);
  });
  return {
    show(text) {
      el.innerHTML = `Bedoeld u: <button type="button" data-query="${escapeHtml(text)}">${escapeHtml(text)}</button>`;
      el.classList.remove('hidden');
    },
    hide() {
      el.classList.add('hidden');
      el.innerHTML = '';
    },
  };
}
