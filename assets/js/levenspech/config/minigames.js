// =================================================================
// LEVENSPECH — MINIGAMES (⚔️-vakje: duel om het hoogste getal)
// -----------------------------------------------------------------
// De speler die op het vakje komt kiest een tegenstander. Beiden draaien één keer aan het rad;
// de hoogste worp wint (bij gelijkspel opnieuw). Een variant wordt willekeurig getrokken.
// Worpen in een duel tellen niet mee voor de cijfers die iemand gekocht heeft.
// De omschrijving die de speler ziet wordt automatisch uit deze bedragen opgebouwd (de `title` is alleen een naam voor jezelf),
// zodat het getal in de tekst nooit afwijkt van het echte bedrag.
//   winnerFromBank   de winnaar krijgt dit van de bank
//   loserToWinner    de verliezer betaalt dit aan de winnaar
//   loserToBank      de verliezer betaalt dit aan de bank
// =================================================================
export const duels = [
  { id: 'bank-40',  title: 'Bank (klein)', winnerFromBank: 40000 },
  { id: 'bank-80',  title: 'Bank (groot)', winnerFromBank: 80000 },
  { id: 'pay-30',   title: 'Onderling (klein)', loserToWinner: 30000 },
  { id: 'pay-60',   title: 'Onderling (groot)', loserToWinner: 60000 },
  { id: 'mixed',    title: 'Bank + boete', winnerFromBank: 50000, loserToBank: 20000 },
];
