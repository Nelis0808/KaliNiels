// =================================================================
// LEVENSPECH — EIGEN AFBEELDINGEN (Cloudflare R2 via de Levenspech-Worker)
// -----------------------------------------------------------------
// Uitgelogd (of Worker niet ingesteld): customUrl() geeft altijd null,
// het spel gebruikt dan de ingebouwde tekeningen/emoji en doet GEEN
// netwerkverzoeken.
// Ingelogd: de lijst met geüploade bestanden wordt opgehaald en elk
// plaatje dat het spel nodig heeft (op naam: <soort>_<id>.<ext>, of via
// een koppeling uit de dev-pagina (Levenspech-beheer)) wordt opgehaald, gecontroleerd of het
// echt een plaatje is, en bewaard in de browsercache. Mislukt het (of
// ontbreekt het) dan blijft het ingebouwde plaatje staan.
// De geheime sleutels staan nooit in de browser: alleen de login-token
// van de site gaat mee, de Worker doet het werk richting R2.
// =================================================================
import { imageConfig, slotName } from './config/images.js';

const CACHE_NAME = 'levenspech-img-v1';
const listeners = new Set();

let cfg = { workerUrl: '', getToken: () => null, isLoggedIn: () => false };
let manifest = { images: [], assignments: {} };
const urls = new Map();      // bestandsnaam -> { url, etag }
const failed = new Set();    // bestandsnamen die niet bruikbaar bleken
let loading = null;

export function configureAssets(options) { cfg = { ...cfg, ...options }; }
export const isRemoteConfigured = () => Boolean(cfg.workerUrl) && !cfg.workerUrl.includes('YOUR-SUBDOMAIN');
export const assetsEnabled = () => isRemoteConfigured() && cfg.isLoggedIn() && Boolean(cfg.getToken());
export function onAssetsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const notify = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.warn(e); } });

async function api(path, init = {}) {
  const res = await fetch(`${cfg.workerUrl}${path}`, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${cfg.getToken()}` } });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { msg = (await res.json()).error || msg; } catch { /* geen json */ }
    throw new Error(msg);
  }
  return res;
}

/** Welk bestand hoort bij deze slot? Eerst een koppeling, anders een bestand met de slotnaam als naam. */
export function keyForSlot(slot) {
  const assigned = manifest.assignments[slot];
  if (assigned && manifest.images.some((i) => i.key === assigned)) return assigned;
  for (const ext of imageConfig.extensions) {
    const key = `${slot}.${ext}`;
    if (manifest.images.some((i) => i.key === key)) return key;
  }
  return null;
}

/** Een bruikbare (gecontroleerde) afbeeldings-URL voor deze slot, of null. Direct, zonder te wachten. */
export function customUrl(slot) {
  if (!assetsEnabled()) return null;
  const key = keyForSlot(slot);
  return key && urls.has(key) ? urls.get(key).url : null;
}

/** Slotnaam + bestandsnaam + of het bestand zichtbaar in gebruik is (voor de beheerlijst). */
export function slotStatus(slot) {
  const key = keyForSlot(slot);
  return { key, assigned: Boolean(manifest.assignments[slot]), loaded: Boolean(key && urls.has(key)), failed: Boolean(key && failed.has(key)) };
}

function validateImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), 8000);
    img.onload = () => { clearTimeout(timer); resolve(img.naturalWidth > 0); };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = url;
  });
}

async function fetchBlob(entry) {
  const cacheKey = `https://levenspech.local/${entry.key}?v=${encodeURIComponent(entry.etag || entry.size)}`;
  try {
    if (window.caches) {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(cacheKey);
      if (hit) return hit.blob();
    }
  } catch { /* geen cache: gewoon ophalen */ }
  const res = await api(`/image?key=${encodeURIComponent(entry.key)}`);
  const blob = await res.blob();
  try {
    if (window.caches) {
      const cache = await caches.open(CACHE_NAME);
      const old = await cache.keys();
      await Promise.all(old.filter((r) => r.url.includes(`/${entry.key}?v=`)).map((r) => cache.delete(r)));
      await cache.put(cacheKey, new Response(blob.slice(0, blob.size, blob.type)));
    }
  } catch { /* niet erg */ }
  return blob;
}

/** Haalt de lijst op en laadt de gevraagde bestanden (of alle, als geen lijst wordt meegegeven). */
export async function refreshAssets(neededSlots = null) {
  if (!assetsEnabled()) { clearAssets(); return; }
  if (loading) return loading;
  loading = (async () => {
    try {
      const res = await api('/manifest');
      const data = await res.json();
      manifest = { images: Array.isArray(data.images) ? data.images : [], assignments: data.assignments || {} };
      const wanted = neededSlots
        ? [...new Set(neededSlots.map(keyForSlot).filter(Boolean))]
        : manifest.images.map((i) => i.key);
      // verouderde blob-URL's opruimen (bestand vervangen of verwijderd)
      for (const [key, v] of [...urls]) {
        const entry = manifest.images.find((i) => i.key === key);
        if (!entry || entry.etag !== v.etag) { URL.revokeObjectURL(v.url); urls.delete(key); failed.delete(key); }
      }
      const todo = wanted.filter((k) => !urls.has(k) && !failed.has(k));
      let next = 0;
      const worker = async () => {
        while (next < todo.length) {
          const key = todo[next]; next += 1;
          const entry = manifest.images.find((i) => i.key === key);
          try {
            const blob = await fetchBlob(entry);
            const url = URL.createObjectURL(blob);
            if (await validateImage(url)) urls.set(key, { url, etag: entry.etag });
            else { URL.revokeObjectURL(url); failed.add(key); }
          } catch (err) { console.warn('Levenspech: plaatje niet geladen', key, err); failed.add(key); }
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
    } catch (err) {
      console.warn('Levenspech: afbeeldingen ophalen mislukt, ingebouwde plaatjes gebruikt', err);
    } finally {
      loading = null;
      notify();
    }
  })();
  return loading;
}

export function clearAssets() {
  urls.forEach((v) => URL.revokeObjectURL(v.url));
  urls.clear(); failed.clear();
  manifest = { images: [], assignments: {} };
  notify();
}

export const libraryImages = () => manifest.images.slice().sort((a, b) => a.key.localeCompare(b.key));
export const libraryUrl = (key) => (urls.has(key) ? urls.get(key).url : null);
export const assignments = () => ({ ...manifest.assignments });

// ---------------------------------------------------------------
// Beheer: uploaden, vervangen, verwijderen, koppelen
// ---------------------------------------------------------------
function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Dit bestand is geen geldig plaatje.')); };
    img.src = url;
  });
}

/** Verkleint (max maxUploadDimension) en bepaalt de bestandsnaam-extensie. SVG gaat ongewijzigd. */
export async function prepareUpload(file) {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    if (file.size > 200 * 1024) throw new Error('Een SVG mag maximaal 200 KB zijn.');
    return { blob: file, ext: 'svg' };
  }
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Kies een PNG, JPG, WebP, GIF of SVG.');
  const img = await loadImageElement(file);
  const scale = Math.min(1, imageConfig.maxUploadDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const keepAlpha = /png|webp|gif/.test(file.type);
  const type = keepAlpha ? 'image/png' : 'image/jpeg';
  let blob = await new Promise((r) => canvas.toBlob(r, type, 0.9));
  let ext = keepAlpha ? 'png' : 'jpg';
  if (blob && blob.size > imageConfig.maxUploadBytes) { blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.82)); ext = 'webp'; }
  if (!blob) throw new Error('Het plaatje kon niet worden verwerkt.');
  if (blob.size > imageConfig.maxUploadBytes) throw new Error('Het plaatje is nog te groot (max. 2 MB).');
  return { blob, ext };
}

/** Uploadt een plaatje voor een slot (vervangt het huidige). Bestandsnaam wordt <slot>.<ext>. */
export async function uploadForSlot(slot, file) {
  if (!assetsEnabled()) throw new Error('Inloggen en een gekoppelde Worker zijn nodig om plaatjes te uploaden.');
  const { blob, ext } = await prepareUpload(file);
  const key = `${slot}.${ext}`;
  await api(`/image?key=${encodeURIComponent(key)}`, { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
  // een eerder bestand met dezelfde slotnaam maar een andere extensie opruimen
  for (const other of imageConfig.extensions) {
    const oldKey = `${slot}.${other}`;
    if (oldKey !== key && manifest.images.some((i) => i.key === oldKey)) { try { await api(`/image?key=${encodeURIComponent(oldKey)}`, { method: 'DELETE' }); } catch { /* ok */ } }
  }
  if (manifest.assignments[slot]) await api('/assignments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assignments: { [slot]: null } }) });
  failed.delete(key);
  await refreshAssets();
  return key;
}

/** Uploadt een plaatje met een eigen naam naar de bibliotheek (daarna te koppelen aan een onderdeel). */
export async function uploadNamed(baseName, file) {
  if (!assetsEnabled()) throw new Error('Inloggen en een gekoppelde Worker zijn nodig om plaatjes te uploaden.');
  const { blob, ext } = await prepareUpload(file);
  const base = String(baseName || file.name.replace(/\.[^.]+$/, '')).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'plaatje';
  const key = `${base}.${ext}`;
  await api(`/image?key=${encodeURIComponent(key)}`, { method: 'PUT', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob });
  failed.delete(key);
  await refreshAssets();
  return key;
}

export async function deleteImage(key) {
  if (!assetsEnabled()) throw new Error('Niet beschikbaar.');
  await api(`/image?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
  await refreshAssets();
}

/** Koppelt een bestaand geüpload bestand aan een slot (key = null: loskoppelen). */
export async function assignImage(slot, key) {
  if (!assetsEnabled()) throw new Error('Niet beschikbaar.');
  await api('/assignments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ assignments: { [slot]: key } }) });
  await refreshAssets();
}

export { slotName };
