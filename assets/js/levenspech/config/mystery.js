// =================================================================
// LEVENSPECH — ONBEKENDE KAARTEN
// -----------------------------------------------------------------
// Een onbekende (Levensweg-)kaart krijg je op een geel Levenspech-vakje, per partner, bij een bruiloft, per kind, bij het kopen van een huis
// (1 per € 150.000 van de prijs) en bij het kopen van een voertuig.
// Wat erop staat blijft geheim tot HELEMAAL aan het eind: dan worden ze per speler één voor één
// omgedraaid en telt het bedrag mee in het eindvermogen.
//   amount  bedrag (altijd positief: 50.000 t/m 250.000)
//   weight  hoe vaak dit voorkomt (relatief)
//   title / text  de reden op de kaart
// Kansen (gewicht): € 150.000 komt het vaakst voor, dan € 100.000 en € 200.000 (even vaak), en € 50.000 en € 250.000 zijn het zeldzaamst (even vaak).
// =================================================================
export const mystery = [
  { amount: 50000,  weight: 10, title: 'Vergeten spaarrekening', text: 'Op een oude spaarrekening van je grootmoeder staat nog geld.' },
  { amount: 100000, weight: 25, title: 'Erfenis van een oom', text: 'Een verre oom uit Canada blijkt een testament te hebben geschreven.' },
  { amount: 150000, weight: 30, title: 'Winnend lot', text: 'Je vindt een winnend lot dat al jaren in een la lag.' },
  { amount: 200000, weight: 25, title: 'Uitvinding verkocht', text: 'Een bedrijf koopt je slimme uitvinding voor een mooi bedrag.' },
  { amount: 250000, weight: 10, title: 'Schilderij is een meesterwerk', text: 'Het schilderij van je opa blijkt een kunstschat te zijn.' },
];
