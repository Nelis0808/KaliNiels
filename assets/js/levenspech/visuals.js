// =================================================================
// LEVENSPECH — WELK PLAATJE WORDT GETOOND?
// -----------------------------------------------------------------
// Volgorde per onderdeel (carrière, kaart, huis, voertuig, biljet):
//   1. eigen plaatje uit Cloudflare   (alleen ingelogd, en alleen als het echt geladen en gecontroleerd is).
//      Alleen carrières hebben een man- en een vrouwversie (male_pilot.png / female_pilot.png), passend bij
//      het karakter van de speler; ontbreekt die, dan de oude naam (career_pilot.png).
//   2. `image` (of `images: { male, female }`) in de inhoud zelf: een https-link of een projectpad
//   3. ingebouwde tekening of emoji   (altijd beschikbaar; dit is wat je ziet als je NIET bent ingelogd)
// Faalt een plaatje toch (kapotte link), dan springt <img> automatisch
// terug naar de ingebouwde tekening via data-fb (zie installImageFallback).
// =================================================================
import { escapeHtml } from '../modules/utils.js';
import { safeUrl } from '../modules/catalog-utils.js';
import { customUrl } from './assets.js';
import { slotChain, slotNameFor, GENDER_PREFIX } from './config/images.js';
import { avatarPresets } from './config/players.js';
import { houseSvg, vehicleSvg, moneySvg, emojiSvg, svgToDataUri, passengersOf } from './art.js';

export const slotFor = (kind, item, gender) => slotNameFor(kind, kind === 'money' ? item.value : item.id, gender);
const idOf = (kind, item) => (kind === 'money' ? item.value : item.id);

/** 'm' of 'f' voor een karakter (eigen keuze, anders het kant-en-klare karakter, anders man). */
export function genderOf(avatar) {
  if (avatar?.gender === 'f' || avatar?.gender === 'm') return avatar.gender;
  return avatarPresets.find((a) => a.id === avatar?.presetId)?.gender || 'm';
}

/**
 * `image` in de inhoud mag een https-link zijn, of een pad naar een bestand in dit project,
 * bv. "assets/icons/levenspech/careers/pilot.png" (gerekend vanaf de hoofdmap van de site).
 */
function contentImage(value) {
  const v = String(value || '').trim();
  if (/^assets\/[\w./-]+\.(png|jpe?g|webp|gif|svg)$/i.test(v) && !v.includes('..')) {
    return new URL(`../${v}`, window.location.href).href; // games/levenspech.html staat één map dieper
  }
  return safeUrl(v);
}

/** Het Cloudflare-plaatje (gecontroleerd) voor dit onderdeel en geslacht, of null. */
function cloudUrl(kind, item, gender) {
  for (const slot of slotChain(kind, idOf(kind, item), gender)) {
    const url = customUrl(slot);
    if (url) return url;
  }
  return null;
}

/** Eigen plaatje (Cloudflare), anders een bestand/https-link uit de inhoud, anders null. */
export function imageUrl(kind, item, gender) {
  const own = kind === 'career' && item.images && GENDER_PREFIX[gender] ? item.images[GENDER_PREFIX[gender]] : null;
  return cloudUrl(kind, item, gender) || contentImage(own) || contentImage(item.image) || null;
}

/** Alleen het Cloudflare-plaatje (gecontroleerd), gebruikt in SVG's waar geen onerror bestaat. */
export const customOnly = (kind, item, gender) => cloudUrl(kind, item, gender);

const CAT_COLORS = {};
export function setCardCategories(cats) { Object.assign(CAT_COLORS, cats); }

function builtinSvg(kind, item) {
  switch (kind) {
    case 'house': return houseSvg(item, { className: 'lp-vis-svg' });
    case 'vehicle': return vehicleSvg(item, { className: 'lp-vis-svg', color: item.color || '#3b82f6' });
    case 'money': return moneySvg(item, { className: 'lp-vis-svg' });
    default: return null;
  }
}

/** HTML voor een onderdeel, met alle terugvallen. */
export function visualHtml(kind, item, { className = '', alt = '', gender = null } = {}) {
  const url = imageUrl(kind, item, gender);
  const label = escapeHtml(alt || item.name || item.title || '');
  // Geld: een eigen plaatje komt alleen in het rondje van het biljet; de rest van het biljet blijft getekend.
  if (kind === 'money' && url) {
    return `<span class="lp-vis lp-vis-money ${className}">${moneySvg(item, { className: 'lp-vis-svg', image: url })}</span>`;
  }
  const svg = builtinSvg(kind, item);
  const bg = item.color || CAT_COLORS[item.category]?.color || '#e8eefc';
  const emoji = item.emoji || CAT_COLORS[item.category]?.emoji || '⭐';
  const fb = svgToDataUri(svg || emojiSvg(emoji, `${bg}33`));
  if (url) {
    return `<img class="lp-vis lp-vis-${kind} ${className}" src="${escapeHtml(url)}" alt="${label}" loading="lazy" data-fb="${escapeHtml(fb)}">`;
  }
  if (svg) return `<span class="lp-vis lp-vis-${kind} ${className}">${svg}</span>`;
  return `<span class="lp-vis lp-vis-${kind} lp-vis-emoji ${className}" style="--c:${escapeHtml(bg)}" role="img" aria-label="${label}">${escapeHtml(emoji)}</span>`;
}

/** Voertuig van een speler, mét het gezin erin (eigen plaatje als achtergrond als dat er is). */
export function playerVehicleHtml(p, def, { className = 'lp-vehicle', passengers = passengersOf(p) } = {}) {
  return vehicleSvg(def, { color: p.color, passengers, image: customOnly('vehicle', def), className, title: `${p.name} in ${def?.name || 'voertuig'}` });
}

/** Zet een kapot plaatje terug naar de ingebouwde tekening. Eén keer aanroepen. */
export function installImageFallback() {
  document.addEventListener('error', (e) => {
    const t = e.target;
    // kapotte link in het rondje van een biljet: toon weer het poppetje
    if (t?.classList?.contains('lp-note-photo')) { t.closest('svg')?.classList.add('lp-note-broken'); t.remove(); return; }
    if (t && t.tagName === 'IMG' && t.dataset.fb && !t.dataset.fbDone) {
      t.dataset.fbDone = '1';
      t.src = t.dataset.fb;
    }
  }, true);
}
