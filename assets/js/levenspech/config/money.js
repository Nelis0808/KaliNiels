// =================================================================
// LEVENSPECH — GELD (biljetten)
// -----------------------------------------------------------------
//   value   waarde van het biljet
//   name    weergavenaam
//   emoji   standaardicoon als er geen plaatje is
//   color   kleur van het ingebouwde (zelfgetekende) biljet. Een eigen plaatje (money_<waarde>.png)
//           krijgt AUTOMATISCH dezelfde kleurtint, zodat bv. het 10.000-biljet altijd oranje is.
//   tint    (optioneel) false = eigen plaatjes NIET inkleuren
//   image   (optioneel) https-link OF projectpad; normaal upload je money_<waarde>.png via Cloudflare
// Volgorde is niet belangrijk: het spel sorteert zelf van groot naar klein.
// =================================================================
export const money = [
  { value: 5000,   name: '€ 5.000',   emoji: '💵', color: '#e5483f' },   // rood
  { value: 10000,  name: '€ 10.000',  emoji: '💶', color: '#f08a24' },   // oranje
  { value: 20000,  name: '€ 20.000',  emoji: '💷', color: '#3fa653' },   // groen
  { value: 50000,  name: '€ 50.000',  emoji: '💴', color: '#6cc4ee' },   // lichtblauw
  { value: 100000, name: '€ 100.000', emoji: '💎', color: '#2455a8' },   // donkerder blauw
];
