// =================================================================
// CATALOG UTILS — kleine helpers voor pagina's met categorieën + kaarten
// -----------------------------------------------------------------
// Gebruikt door producten.js. Dezelfde logica staat (bewust nog als
// eigen kopie, zodat die pagina onaangeroerd blijft) ook bovenaan
// dealtjes.js. Geen DOM-afhankelijkheden behalve resizeImage().
// =================================================================

/** Unieke id (crypto.randomUUID waar beschikbaar). */
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);

/** Geeft alleen een http(s)-adres terug (genormaliseerd), anders ''. Voorkomt javascript:-links. */
export function safeUrl(value) {
  try {
    const u = new URL(String(value || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

/** Een toegestane afbeeldingsbron: data-URL van een plaatje, of een http(s)-adres. */
export function safeImage(value) {
  const v = String(value || '').trim();
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(v)) return v;
  return safeUrl(v);
}

/** Korte weergavenaam van een link, bv. "bol.com". */
export function hostLabel(value) {
  try {
    return new URL(value).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * File -> kleine data-URL (max `maxDimension` px). Houdt transparantie vast
 * (WebP) voor png/webp/gif en gebruikt JPEG voor foto's.
 */
export function resizeImage(file, maxDimension = 640) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Kon bestand niet lezen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Kon geen geldige afbeelding lezen'));
      img.onload = () => {
        const w = img.naturalWidth || img.width || 300;
        const h = img.naturalHeight || img.height || 300;
        const scale = Math.min(1, maxDimension / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const keepAlpha = /png|webp|gif|svg/.test(file.type);
        resolve(keepAlpha ? canvas.toDataURL('image/webp', 0.9) : canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
