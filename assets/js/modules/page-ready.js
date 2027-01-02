// Toont de pagina pas als header, inits, data, fonts en zichtbare
// afbeeldingen klaar zijn (zie assets/js/boot.js), met een maximum.
const MAX_WAIT_MS = 5000;   // daarna toch tonen (bv. een trage Worker)
const QUIET_MS = 120;       // zo lang geen lopende verzoeken = klaar

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function networkQuiet() {
  let quietSince = performance.now();
  while (performance.now() - quietSince < QUIET_MS) {
    await sleep(30);
    if (window.__pendingRequests?.()) quietSince = performance.now();
  }
}

function visibleImages() {
  return Promise.all([...document.images]
    .filter((img) => !img.complete && img.getBoundingClientRect().top < window.innerHeight && img.loading !== 'lazy')
    .map((img) => img.decode().catch(() => {})));
}

export async function revealWhenReady(inits) {
  const ready = (async () => {
    await Promise.allSettled(inits);
    await networkQuiet();
    await Promise.all([document.fonts?.ready, visibleImages()]);
  })();
  await Promise.race([ready, sleep(MAX_WAIT_MS)]);
  window.__reveal?.();
}
