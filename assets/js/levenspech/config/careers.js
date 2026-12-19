// =================================================================
// LEVENSPECH — CARRIÈRES
// -----------------------------------------------------------------
// Voeg een carrière toe door een object aan de lijst toe te voegen
// (of gebruik de dev-pagina (Levenspech-beheer) op de gamepagina: dan hoef je dit bestand niet aan te raken).
//
//   id           unieke naam zonder spaties (ook de basis voor de afbeeldingsnaam: career_<id>.png)
//   name         naam op de kaart
//   emoji        standaardicoon als er geen afbeelding is
//   description  korte omschrijving
//   salary       salaris bij ELKE salarisvakje (payday) dat je passeert; één payday telt als één jaar (30.000 t/m 100.000, zoals in Nederland: kunstenaar/kok onderaan, specialist bovenaan)
//   bonus        (optioneel) eenmalige startbonus (signing bonus / startkapitaal) zodra je deze carrière krijgt
//   fireReason   (optioneel) waarom je in deze baan ontslagen kunt worden: "Je was een {beroep}, maar je bent ontslagen vanwege {fireReason}."
//   requires     'study' = alleen via de studieroute, 'work' = alleen via de werkroute, 'any' = beide
//   perks        (optioneel) speciale voordelen, zie ../perks.js
//   image        (optioneel) https-link OF projectpad (bv. assets/icons/levenspech/careers/pilot.png).
//                Cloudflare-plaatjes (de dev-pagina (Levenspech-beheer)) gaan hierboven voor; zonder plaatje gebruikt het spel de ingebouwde tekening.
//   color        (optioneel) kleur van de kaart
//   (Eigen extra velden mag je toevoegen; ze blijven bewaard.)
//
// Studenten krijgen vaker de beter betaalde banen aangeboden (zie gameRules.career.studentWeightPower);
// werkenden krijgen de 3 best betaalde banen nooit (gameRules.startPaths.work.excludeTopCareers).
// =================================================================
export const careers = [
  { id: 'doctor', fireReason: 'een medische fout tijdens een drukke nachtdienst', name: 'Dokter', emoji: '🩺', requires: 'study', salary: 100000, bonus: 0,
    description: 'Je kent alle Latijnse woorden. Jammer van de dienst om 3 uur ’s nachts.', color: '#2bb3a3',
    perks: [{ type: 'expenseDiscount', pct: 25 }] },
  { id: 'pilot', fireReason: 'een landing die iets te stevig was (de koffie vloog door de cabine)', name: 'Piloot', emoji: '✈️', requires: 'study', salary: 90000, bonus: 10000,
    description: 'Hoog in de lucht, hoog salaris. Je zegt "dames en heren" tegen iedereen.', color: '#4a90d9',
    perks: [{ type: 'retirementBonus', amount: 50000 }] },
  { id: 'lawyer', fireReason: 'een pleidooi waarin je per ongeluk de verkeerde cliënt verdedigde', name: 'Advocaat', emoji: '⚖️', requires: 'study', salary: 85000, bonus: 5000,
    description: 'Je wint elke discussie. Ook als niemand die startte.', color: '#7b4fa3',
    perks: [{ type: 'expenseDiscount', pct: 20 }] },
  { id: 'engineer', fireReason: 'een brug die een meter te kort bleek', name: 'Ingenieur', emoji: '🛠️', requires: 'study', salary: 65000, bonus: 5000,
    description: 'Je lost alles op met een schema. Behalve het wifi-probleem van je ouders.', color: '#6c7a89',
    perks: [{ type: 'vehicleDiscount', pct: 15 }] },
  { id: 'entrepreneur', fireReason: 'een faillissement na te veel koffie en te weinig klanten', name: 'Ondernemer', emoji: '🚀', requires: 'any', salary: 60000, bonus: 20000,
    description: 'Eigen baas! Je werkt 80 uur per week, maar wel voor jezelf.', color: '#e8603c',
    perks: [{ type: 'cardIncomeBoost', pct: 30 }] },
  { id: 'plumber', fireReason: 'een lekkage die jij zelf veroorzaakt had', name: 'Loodgieter', emoji: '🔧', requires: 'work', salary: 45000, bonus: 0,
    description: 'Je bent altijd welkom. Behalve als je moet komen voor een verstopping.', color: '#1f8ecf',
    perks: [{ type: 'houseDiscount', pct: 15 }] },
  { id: 'police', fireReason: 'een achtervolging van de verkeerde auto (die van je baas)', name: 'Politieagent', emoji: '👮', requires: 'work', salary: 45000, bonus: 0,
    description: 'Je houdt de straat veilig en je kent de beste frituur van de stad.', color: '#3b5b92',
    perks: [{ type: 'paydayExtra', amount: 5000 }] },
  { id: 'teacher', fireReason: 'een toets die je per ongeluk al aan de klas had laten zien', name: 'Leraar', emoji: '🍎', requires: 'study', salary: 50000, bonus: 0,
    description: 'Je vormt de toekomst. En je hebt veel vakantiedagen.', color: '#e0a526',
    perks: [{ type: 'familyBonus', amount: 5000 }] },
  { id: 'influencer', fireReason: 'een gesponsorde video waarin je het product opat', name: 'Influencer', emoji: '📱', requires: 'any', salary: 40000, bonus: 5000,
    description: 'Je leeft van likes en gratis sokken. Het salaris is wisselvallig, de bonussen niet.', color: '#ff6fa8',
    perks: [{ type: 'cardIncomeBoost', pct: 40 }] },
  { id: 'farmer', fireReason: 'koeien die in de nacht ontsnapten en het dorpsfeest bezochten', name: 'Boer', emoji: '🚜', requires: 'work', salary: 35000, bonus: 0,
    description: 'Vroeg op, lekker buiten, en je eigen eieren bij het ontbijt.', color: '#6aa84f',
    perks: [{ type: 'expenseDiscount', pct: 15 }] },
  { id: 'chef', fireReason: 'een stamppot die iets te lang op het vuur bleef staan', name: 'Kok', emoji: '👨‍🍳', requires: 'work', salary: 35000, bonus: 0,
    description: 'Jouw stamppot is wereldberoemd (in je eigen huis).', color: '#d9534f',
    perks: [{ type: 'finalBonus', amount: 25000 }] },
  { id: 'artist', fireReason: 'een schilderij dat de directeur aanzag voor een vuilniszak', name: 'Kunstenaar', emoji: '🎨', requires: 'work', salary: 30000, bonus: 0,
    description: 'Arm maar creatief. Af en toe verkoop je ineens een schilderij voor een fortuin.', color: '#c2559b',
    perks: [{ type: 'cardIncomeBoost', pct: 60 }] },
];
