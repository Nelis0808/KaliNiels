// =================================================================
// RECEPT-HARTJE (gedeeld door alle receptenpagina's)
// -----------------------------------------------------------------
// Geliket  -> het gewone rode hartje (❤️), zoals het altijd was.
// Niet geliket -> een hartje met een ROOD RANDJE (alleen de outline),
//                zodat het op een lichte knop duidelijk zichtbaar is.
//                Voorheen was dit een wit hartje (🤍) dat bijna niet
//                te zien was.
//
// Het randje is een inline SVG (geen emoji, want een emoji kun je niet
// van een kleur-outline voorzien). De kleur en dikte staan in
// recepten.css (.rpt-heart-svg).
// =================================================================

export const HEART_ON = '❤️';

export const HEART_OFF = `<svg class="rpt-heart-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;

/** HTML voor de binnenkant van een hartjesknop. */
export function heartHtml(isFavorite) {
  return isFavorite ? HEART_ON : HEART_OFF;
}

/** Zet de binnenkant van een hartjesknop goed (+ aria-pressed). */
export function setHeart(button, isFavorite) {
  if (!button) return;
  button.innerHTML = heartHtml(isFavorite);
  button.setAttribute('aria-pressed', String(Boolean(isFavorite)));
}
