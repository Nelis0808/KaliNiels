// =================================================================
// LEVENSPECH — VOERTUIGEN
// -----------------------------------------------------------------
//   id           unieke naam (afbeelding: vehicle_<id>.png)
//   name         naam
//   emoji        standaardicoon
//   description  omschrijving
//   price        koopprijs
//   resale       (optioneel) inruilwaarde en waarde bij het eindvermogen (anders price × market.vehicleResaleRate)
//   capacity     aantal plekken, maximaal 6 (jij + partner + kinderen)
//   art          ingebouwd plaatje: 'mini' | 'compact' | 'sports' | 'minivan' | 'motor'
//   seats        waar de inzittenden staan, in % van het plaatje: [{ x, y, s }] (x/y = midden, s = grootte).
//                Plek 1 = bestuurder, plek 2 = partner, plek 3 en hoger = kinderen.
//   mystery      (optioneel) aantal onbekende kaarten bij aankoop later in het spel (standaard 1; het
//                startvoertuig geeft er geen)
//   noChildren   (optioneel) true = met dit voertuig kun je geen kinderen meer krijgen (baby-vakjes doen dan niets)
//   perks        (optioneel) zie ../perks.js
//   image        (optioneel) https-link OF projectpad
// Het startvoertuig is altijd het voertuig uit playerDefaults.startVehicle (config/players.js).
// Een nieuw voertuig toevoegen = een object hier (of via de dev-pagina → Levenspech-beheer). De rest past zich vanzelf aan.
// (De Compacte gezinsauto bestaat niet meer: na de Mini Cooper (4 plekken) is de Minivan (6) de gezinsauto.)
// =================================================================
export const vehicles = [
  { id: 'mini', name: 'Mini Cooper', emoji: '🚗', art: 'mini', price: 30000, resale: 10000, capacity: 4,
    description: "Klein, cute, wendbaar en verassend snel. Je merkt wel als je met z'n vieren aan het rijden bent...",
    seats: [{ x: 52.5, y: 40, s: 11 }, { x: 44, y: 40, s: 11 }, { x: 31, y: 42, s: 9.5 }, { x: 23.5, y: 42, s: 9 }], perks: [] },
  { id: 'minivan', name: 'Lucy', emoji: '🚐', art: 'minivan', price: 55000, resale: 25000, capacity: 6,
    description: 'De bus die jarenlang in de tuin staat is eindelijk opgeknapt...',
    seats: [{ x: 74, y: 44, s: 16 }, { x: 63, y: 44, s: 16 }, { x: 52, y: 46, s: 13.5 }, { x: 41, y: 46, s: 13.5 }, { x: 30, y: 47, s: 12.5 }, { x: 20, y: 47, s: 12 }], perks: [] },
  { id: 'sports', name: 'Sportwagen', emoji: '🏎️', art: 'sports', price: 250000, resale: 100000, capacity: 2, mystery: 2,
    description: 'Snel, laag en luid. Er passen maar twee mensen in: ideaal voor een stel zonder kinderen. Levert twee Levensweg-kaarten op.',
    seats: [{ x: 61, y: 42, s: 16 }, { x: 49, y: 42, s: 16 }], perks: [] },
  { id: 'motor', name: 'Motor met zijspan', emoji: '🏍️', art: 'motor', price: 20000, resale: 10000, capacity: 2, mystery: 1, noChildren: true,
    description: 'De wind door je haar (als je die nog hebt). In het zijspan past nog één passagier, maar kinderen kunnen er niet mee.',
    seats: [{ x: 66, y: 34, s: 16 }, { x: 29, y: 42, s: 15 }], perks: [] },
];
