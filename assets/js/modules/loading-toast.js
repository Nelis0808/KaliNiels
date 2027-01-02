// Tijdelijke laadmeldingen ("Laden…", "Bezig met laden…") staan vast onderaan
// het scherm, zodat er niets verspringt als ze weer verdwijnen.
const STATUS = '[role="status"], [aria-live], [id$="Status"], .hb-center';
const BUSY = /(laden|bezig|wachten)[\s\S]*(…|\.\.\.)/i;

export function initLoadingToast() {
  const main = document.querySelector('main');
  if (!main) return;

  const update = () => main.querySelectorAll(STATUS).forEach((el) => {
    el.classList.toggle('loading-toast', el.textContent.length < 160 && BUSY.test(el.textContent));
  });

  new MutationObserver(update).observe(main, { childList: true, characterData: true, subtree: true });
  update();
}
