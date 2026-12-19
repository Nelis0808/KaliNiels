// =================================================================
// ONZE REIZEN — COUNTRY VIEW (reizen/land.html)
// -----------------------------------------------------------------
// Reads ?iso=XX from the URL (an ISO 3166-1 alpha-2 code — see
// reizen.js, which links here from its country modal's "Volledige
// pagina" button, or bookmark/share this URL directly), renders
// that country's own high-detail outline from
// assets/data/reizen/countries/<ISO>.json (assets/js/reizen/geo-render.js
// — real Natural Earth geometry, no external site involved), then:
//
//   1. Fits a projection to the country's own bounding box and
//      draws it as an SVG path, pannable/zoomable
//      (assets/js/reizen/map-pan-zoom.js).
//   2. Asks the photo-gallery Cloudflare Worker's PUBLIC "/travel"
//      endpoint for every distinct city that appears in
//      captions.json for that country (see that worker's own
//      comment + ACTION-EXPANSION-PLAN.md), and positions each one
//      either at a manually-measured real {lon,lat} from
//      travel-countries.json's "visitedCityPins" (projected through the
//      exact same projection as the country outline, so it's always
//      pixel-perfect) or a deterministic radial fallback — see
//      reizen-cities.js.
//
// PRIVATE PAGE: unlike its previous "public map, gated photos"
// design, the ENTIRE "Onze Reizen" section (this page included) is
// now hidden behind the shared "👤 Profiel" login — see
// assets/js/modules/page-gate.js (wired up in main.js) and
// assets/js/modules/auth.js. This module doesn't need to check that
// itself: page-gate.js hides the whole #reizenLandApp container
// until you're logged in.
//
// The /travel endpoint this module calls (city names + counts, no
// filenames/bytes) is still technically public at the Worker level
// — see the gallery worker's own comment — but that
// no longer matters in practice since the page around it is gated
// client-side too.
//
// LOGIN REUSES the exact same shared session as every other gated
// feature on the site (photos.html, BlackJack, Spiderette) — log in
// once via the header, everything unlocks together.
// =================================================================

import { siteConfig } from '../config.js';
import { qs, escapeHtml, siteRootUrl } from '../modules/utils.js';
import { initPanZoom } from './map-pan-zoom.js';
import { loadCountryData, makeFitProjection, geometryToPathD } from './geo-render.js';
import { loadCities, positionCities, positionWishlistCities, renderCityPins, loadCityPhotos } from './reizen-cities.js';
import { attachCoordHover } from './map-coord-hover.js';

const COUNTRIES_URL = new URL('../../data/reizen/travel-countries.json', import.meta.url);

export function initReizenLand() {
  const root = document.getElementById('reizenLandApp');
  if (!root) return; // not on this page

  const workerUrl = siteConfig.photos?.workerUrl || '';

  const headingEl = qs('#reizenLandHeading'); // lives in #hero, outside #reizenLandApp — query globally, not scoped to root
  const subEl = qs('#reizenLandSub', root);
  const statusEl = qs('#reizenLandStatus', root);
  const viewport = qs('#reizenLandMapViewport', root);
  const mapFrame = qs('#reizenLandMapFrame', root);
  const cityPanel = qs('#reizenCityPanel', root);
  const cityPanelTitle = qs('#reizenCityPanelTitle', root);
  const cityPhotosEl = qs('#reizenCityPhotos', root);
  const lockedNote = qs('#reizenLockedNote', root);

  const params = new URLSearchParams(window.location.search);
  const iso = (params.get('iso') || '').toUpperCase();

  if (!iso) {
    statusEl.textContent = 'Geen land gekozen, ga terug naar de kaart.';
    return;
  }

  let cities = [];
  let currentProjection = null;

  const zoom = initPanZoom(viewport, mapFrame, {
    onTap: (event) => {
      const pin = event.target.closest?.('.rz-pin[data-city]');
      if (!pin) return;
      const city = cities.find((c) => c.name === pin.dataset.city);
      if (city) selectCity(city, pin);
    },
  });
  qs('#reizenLandZoomIn', root)?.addEventListener('click', () => zoom.zoomIn());
  qs('#reizenLandZoomOut', root)?.addEventListener('click', () => zoom.zoomOut());
  qs('#reizenLandZoomReset', root)?.addEventListener('click', () => zoom.reset());
  attachCoordHover(viewport, zoom, () => currentProjection);

  // Highlights the tapped city pin and loads its photos into the side panel
  async function selectCity(city, pinEl) {
    mapFrame.querySelector('.rz-pin-selected')?.classList.remove('rz-pin-selected');
    pinEl.classList.add('rz-pin-selected');

    cityPanel.classList.remove('hidden');
    cityPanelTitle.textContent = `📍 ${city.name}`;

    await loadCityPhotos({
      workerUrl,
      city,
      countryLower: city.__countryLower,
      iso,
      targetEl: cityPhotosEl,
      lockedNoteEl: lockedNote,
    });
  }

  // ---- Render the country's own outline (local data, no network round-trip beyond this one static file) ----
  // Fetches and renders the country's own SVG outline, fitting a projection to it
  async function loadBackground(displayName) {
    let feature;
    try {
      feature = await loadCountryData(iso);
    } catch (error) {
      console.error(`Kon geo-data voor "${iso}" niet laden:`, error);
    }

    if (!feature) {
      mapFrame.insertAdjacentHTML('afterbegin', `<p class="rz-map-bg-loading">❌ Kon de kaart van ${escapeHtml(displayName)} niet laden (assets/data/reizen/countries/${escapeHtml(iso)}.json ontbreekt of is corrupt).</p>`);
      return null;
    }

    const projection = makeFitProjection(feature.geometry, { targetWidth: 900 });
    currentProjection = projection;
    viewport.style.aspectRatio = projection.aspectRatio;
    // Also expose the ratio as a plain number custom property on the
    // wrap, so CSS can size the box to fit within both a max-width
    // AND a max-height at once (aspect-ratio alone only constrains
    // one axis from the other, it can't cap both independently) —
    // see .rz-map-viewport-wrap--country in reizen.css. Every
    // country's shape is different (wide like Australia/the US, tall
    // like Chile/Portugal), so this has to be computed per country,
    // not hard-coded.
    const wrapEl = viewport.closest('.rz-map-viewport-wrap');
    if (wrapEl) wrapEl.style.setProperty('--rz-country-aspect', String(projection.width / projection.height));
    mapFrame.insertAdjacentHTML('afterbegin', `<svg viewBox="${projection.viewBox}" class="rz-country-svg" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Kaart van ${escapeHtml(displayName)}"><path d="${geometryToPathD(feature.geometry, projection.project)}" class="rz-country-shape"></path></svg>`);
    return projection;
  }

  // ---- Load country display name (static, always available) ----
  // IMPORTANT: this also decides what we ask the /travel Worker for.
  // It only ever compares against whatever string is literally typed
  // in captions.json's 3rd field (see the gallery worker's own
  // comment — that's usually a full name like "Portugal", not the two-letter "PT"
  // used in the URL), so we query by the resolved display NAME here,
  // falling back to the raw ?iso= value only if the country isn't in
  // the config file.
  fetch(COUNTRIES_URL)
    .then((response) => response.json())
    .then(async (data) => {
      const country = (data.countries || []).find((c) => c.iso.toUpperCase() === iso);
      const displayName = country?.name || iso;
      headingEl.textContent = `🌍 ${displayName}`;
      document.title = `${displayName} - Onze Reizen`;

      const projection = await loadBackground(displayName);
      loadCitiesForCountry(displayName, country?.visitedCityPins || {}, country?.unvisitedCityPins || {}, projection);
    })
    .catch(async () => {
      headingEl.textContent = `🌍 ${iso}`;
      document.title = `${iso} - Onze Reizen`;
      const projection = await loadBackground(iso);
      loadCitiesForCountry(iso, {}, {}, projection);
    });

  // ---- Load cities for this country from the public travel endpoint ----
  // Fetches this country's cities from the Worker, positions them, and renders their pins
  function loadCitiesForCountry(countryQuery, visitedCityPins, unvisitedCityPins, projection) {
    if (!workerUrl || workerUrl.includes('YOUR-SUBDOMAIN')) {
      statusEl.textContent = '⚠️ Nog geen Worker gekoppeld. Zie ACTION-EXPANSION-PLAN.md.';
      subEl.textContent = '';
      return;
    }

    statusEl.textContent = 'Steden laden…';

    loadCities(workerUrl, countryQuery)
      .then((rawCities) => {
        const countryLower = countryQuery.toLowerCase();
        // positionCities() already folds in any visitedCityPins city the
        // Worker didn't report (no photos catalogued yet) — see that
        // function's comment — so this still renders city pins even
        // when rawCities comes back empty.
        const visitedCities = positionCities(rawCities, visitedCityPins, projection?.project, projection)
          .map((c) => ({ ...c, __countryLower: countryLower }));
        // Same rawCities list as above — as of the Worker's stock-photo
        // support it already carries each place's public stockPhotos,
        // which positionWishlistCities() matches in by name.
        const wishlistCities = positionWishlistCities(unvisitedCityPins, rawCities, projection?.project, projection)
          .map((c) => ({ ...c, __countryLower: countryLower }));

        cities = [...visitedCities, ...wishlistCities];

        if (cities.length === 0) {
          statusEl.textContent = 'Nog geen steden gecatalogiseerd voor dit land. Voeg "Land"/"Plaats" toe aan foto-bijschriften in captions.json.';
          subEl.textContent = '';
          return;
        }

        statusEl.textContent = `${cities.length} plek${cities.length === 1 ? '' : 'ken'} gevonden, klik op een pin voor de foto's.`;
        subEl.textContent = '';

        renderCityPins(mapFrame, cities, (city, pinEl) => selectCity(city, pinEl));
      })
      .catch((error) => {
        console.error('Kon steden niet laden:', error);
        statusEl.textContent = '❌ Kon steden niet laden van de Worker.';
        subEl.textContent = '';
      });
  }
}
