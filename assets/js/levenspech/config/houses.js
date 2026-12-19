// =================================================================
// LEVENSPECH — HUIZEN
// -----------------------------------------------------------------
//   id           unieke naam (afbeelding: house_<id>.png)
//   name         naam op de huiskaart
//   emoji        standaardicoon
//   description  omschrijving
//   price        koopprijs
//   resale       (optioneel) waarde bij verkoop en bij het eindvermogen (anders: price × market.defaultResaleRate)
//   mystery      (optioneel) aantal onbekende (Levensweg-)kaarten dat dit huis oplevert. Leeg = automatisch: 1 per
//                € 150.000 van de prijs (gameRules.mystery.housePer): € 300.000 = 2, € 450.000 = 3, € 750.000 = 5, € 1.000.000 = 6.
//                Verhuis je, dan krijg je het verschil in kaarten erbij (of kwijt): van 2 naar 6 = 4 erbij.
//   art          (optioneel) ingebouwd plaatje: 'starter' | 'family' | 'villa' | 'mansion'
//   perks        (optioneel) de bonussen van het huis, zie ../perks.js (ook aan te passen in het beheer: Huizen → Speciale voordelen)
//   image        (optioneel) https-link OF projectpad (bv. assets/icons/levenspech/houses/villa.png)
//   Alle bedragen zijn een veelvoud van € 5.000.
// =================================================================
export const houses = [
  { id: 'starter', name: 'Starterswoning', emoji: '🏠', art: 'starter', price: 300000, resale: 270000,
    description: 'Klein maar van jou. De buren horen alles, de hypotheek is te doen.', perks: [{ type: 'finalBonus', amount: 10000 }] },
  { id: 'family', name: 'Gezinswoning', emoji: '🏡', art: 'family', price: 450000, resale: 430000,
    description: 'Een tuin, een trampoline en vier slaapkamers. Eindelijk ruimte voor chaos.', perks: [{ type: 'familyBonus', amount: 10000 }, { type: 'finalBonus', amount: 30000 }] },
  { id: 'villa', name: 'Luxe villa', emoji: '🏖️', art: 'villa', price: 750000, resale: 725000,
    description: 'Zwembad, oprijlaan en een bel die klinkt als een kerkklok.', perks: [{ type: 'finalBonus', amount: 100000 }, { type: 'paydayExtra', amount: 10000 }] },
  { id: 'mansion', name: 'Landhuis', emoji: '🏰', art: 'mansion', price: 1000000, resale: 975000,
    description: 'Dertig kamers waarvan je er vijf gebruikt. De butler heet Gerrit.', perks: [{ type: 'finalBonus', amount: 250000 }, { type: 'paydayExtra', amount: 25000 }, { type: 'retirementBonus', amount: 50000 }] },
];
