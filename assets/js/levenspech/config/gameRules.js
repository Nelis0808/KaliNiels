// =================================================================
// LEVENSPECH — SPELREGELS
// -----------------------------------------------------------------
// Alle bedragen en aantallen die de spelregels gebruiken staan hier,
// niet in de spelcode. Pas een getal aan en het spel volgt.
// (Ook aan te passen via de dev-pagina → Levenspech-beheer → Regels, zonder dit bestand te openen.)
// =================================================================
export const gameRules = {
  // Het rad: aantal vakjes dat je vooruit gaat (1 t/m wheelMax)
  wheelMax: 10,

  // Na een vakje waar je iets moet kiezen of regelen (baan, huis, voertuig, beroep ruilen, splitsing, kerk, ...)
  // mag je nog `max` keer draaien en verder in dezelfde beurt. Welke vakjes dat zijn: extraSpin in config/board.js.
  extraSpin: { max: 1 },

  // Vooraf kiezen: student of werkend.
  //  money              startkapitaal (eigen geld)
  //  loan               startlening van de bank (€). De bank leent dit bedrag meteen uit (het komt bovenop `money`);
  //                     het telt mee als lening: aan het eind betaal je `loan.repay` per `loan.unit` terug.
  //  excludeTopCareers  het aantal best betaalde banen dat deze speler NOOIT aangeboden krijgt
  // Student: geen eigen geld, wel een studielening van € 50.000. Werkend: € 150.000 startkapitaal, geen lening.
  startPaths: {
    student: { money: 0, loan: 50000, excludeTopCareers: 0 },
    work:    { money: 150000, loan: 0, excludeTopCareers: 3 },
  },

  // Inkomen zolang je nog geen carrière hebt en toch een salarisvakje passeert
  unemployedIncome: 0,

  // Lening: kun je een verplichte betaling niet doen, dan leent de bank je automatisch
  // `unit` (per keer). Aan het eind betaal je `repay` per lening terug.
  // Rente: 40% over de looptijd (50.000 lenen = 70.000 terugbetalen).
  loan: { enabled: true, unit: 50000, repay: 70000 },

  // choices: aantal banen om uit te kiezen. studentWeightPower: hoe sterk studenten naar hogere salarissen neigen
  // (0 = geen verschil, 2 = flink grotere kans op topbanen).
  // unique = true: twee spelers hebben nooit tegelijk dezelfde baan (een baan van een ander wordt niet aangeboden).
  career: { choices: 3, switchChoices: 3, studentWeightPower: 2, unique: true },

  // Aantal partnerkeuzes in totaal (de helft vrouw, de helft man)
  partner: { choices: 4 },

  // Trouwen: kosten voor de bruiloft + cadeau van elke andere speler (de bank betaalt als je alleen speelt)
  // Een gemiddelde Nederlandse bruiloft kost ca. € 25.000; gasten geven ca. € 5.000 samen.
  wedding: { cost: 25000, giftPerGuest: 5000, giftFromBank: 10000 },

  // Kinderen
  // gift = kraamgeld/kinderbijslag per kind; perChild (finalWealth) = wat een kind "waard" is aan het eind
  // twinChance = kans (0 tot 1) dat er bij een gezinsuitbreiding een twee-eiige tweeling komt (twee kindjes die niet op
  //   elkaar lijken: andere naam, ander haar). Alleen als er plek is voor twee kinderen (regel én voertuig).
  baby: { maxChildren: 4, gift: 5000, fullFamilyBonus: 10000, twinChance: 0.12 },

  // Verkoop/inruil: waarde = prijs × rate (alleen als een huis/voertuig geen eigen `resale` heeft)
  // Een huis behoudt zijn waarde (80% of meer), een voertuig verliest snel waarde (ca. 40% over blijft).
  market: { defaultResaleRate: 0.8, vehicleResaleRate: 0.4 },

  // Pensioen: bonus per volgorde van binnenkomst (1e, 2e, 3e, 4e)
  retirement: { orderBonus: [300000, 200000, 150000, 50000] },

  // Onbekende kaarten = Levensweg-kaarten (het oranje Levenspech-kaartje). Wat erop staat is altijd positief (zie mystery.js).
  // Hoeveel je er krijgt per gebeurtenis:
  //   partner = per partner die je kiest (ook een nieuwe liefde na een break-up: de eerste kaart behoud je)
  //   wedding = bij de bruiloft, child = per kind (dus ook per baby van een tweeling), tile = op een geel Levenspech-vakje
  //   vehicle = standaard bij een nieuw voertuig (per voertuig aan te passen: `mystery`)
  //   housePer = bij een huis krijg je 1 kaart per `housePer` van de prijs (naar beneden afgerond: € 300.000 = 2, € 1.000.000 = 6).
  //              Staat bij een huis een eigen `mystery`, dan geldt dat. Verhuis je, dan krijg je het verschil erbij of af.
  mystery: { partner: 1, wedding: 1, child: 1, vehicle: 1, tile: 1, housePer: 150000 },

  // Alle bedragen in het spel zijn een veelvoud van `step`. Berekende bedragen (verzekering, kortingen, voordelen) worden
  // hierop afgerond. Een bedrag dat je zelf in een kaart zet blijft zoals je het typt.
  moneyStep: 5000,

  // Popups: hoe snel ze verschijnen/verdwijnen en hoe lang een korte melding (zoals "Je krijgt een onbekende kaart!") blijft staan,
  // in milliseconden. Langere teksten blijven iets langer staan. Aanpassen kan hier of in het beheer (dev-pagina → Regels → Popups).
  ui: { popupFadeInMs: 350, popupFadeOutMs: 350, toastMs: 2200 },

  // Een cijfer van het rad kopen: elke keer dat iemand dat getal draait (behalve in een duel) krijgt de eigenaar `payout`.
  numbers: { cost: 50000, payout: 10000 },

  // Verzekeringen: vergoeden `coverage` van de schade aan huis resp. voertuig. De premie is een eenmalig bedrag.
  // Je kunt beide verzekeringen tegelijk afsluiten (huis € 50.000, voertuig € 15.000). Er is geen verzekeraar-vakje meer op het bord:
  // je sluit ze af met de knop "Verzekering kopen" tijdens je beurt (voordat je draait).
  insurance: { coverage: 0.75, housePremium: 50000, vehiclePremium: 15000 },

  // Casino-pensioen: kies `picks` getallen en zet maximaal `maxStake` in. Draai je een van je getallen: je krijgt je inzet terug,
  // nog een keer je inzet én `winBonus` erbij. Draai je er geen: dan ben je je inzet kwijt (en krijg je `lossBonus`, standaard 0).
  casino: { picks: 4, maxStake: 250000, winBonus: 50000, lossBonus: 0 },

  // Rood/zwart-duel (extra minigame op het duelvakje, naast het gewone duel): de uitdager kiest rood of zwart en draait één keer.
  // De rand van het rad is om en om rood (oneven vakken) en zwart (even vakken). Kleur goed: de winnaar krijgt de inzet van de
  // andere speler; kleur fout: andersom. De inzet hangt af van het deel van de levensweg. `chance` = kans (0-1) dat dit duel
  // wordt gekozen in plaats van het gewone duel.
  colorDuel: { chance: 0.5, stakeEarly: 25000, stakeMid: 50000, stakeLate: 75000 },

  // Eindvermogen: wat telt mee?
  finalWealth: {
    cash: true,
    house: true,          // verkoopwaarde van je huis
    vehicle: true,        // inruilwaarde van je voertuig
    investments: true,    // waarde van je beleggingen
    perChild: 50000,      // vaste waarde per kind (extra "bezit")
    married: 0,           // bonus als je getrouwd bent
    perks: true,          // telt 'finalBonus'-perks van carrière/huis/voertuig mee
  },

  // Veiligheidsgrens: na zoveel rondes eindigt het spel (iedereen gaat met pensioen)
  maxRounds: 150,
};
