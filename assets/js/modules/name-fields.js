// Naamvelden in de spellen: klik je erin, dan is het veld leeg zodat je meteen kunt typen.
// Ga je eruit zonder iets te typen, dan komt de standaardnaam (data-default, bv. "Speler 2") terug.
export function initNameFields() {
  const field = (e) => (e.target.matches?.('input[data-default]') ? e.target : null);
  const parked = new WeakSet();   // veld dat alleen "uit beeld" was (ander tabblad/venster)

  document.addEventListener('focusin', (e) => {
    const input = field(e);
    if (!input) return;
    if (parked.delete(input)) return;   // terug van een ander venster: niet opnieuw wissen
    input.value = '';
  });

  document.addEventListener('focusout', (e) => {
    const input = field(e);
    if (!input) return;
    if (document.activeElement === input) { parked.add(input); return; }
    if (input.value.trim()) return;
    input.value = input.dataset.default;
    input.dispatchEvent(new Event('input', { bubbles: true }));   // het spel neemt de naam over
  });

  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === 'Escape') && field(e)) e.target.blur();
  });
}
