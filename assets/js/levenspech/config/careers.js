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
//   (De lijst staat gesorteerd op inkomen per uitbetaling (salaris + vaste extra's zoals sponsors), van hoog naar laag: zet een nieuwe carrière op de juiste plek.)
//   salary       salaris bij ELKE salarisvakje (payday) dat je passeert; één payday telt als één jaar (30.000 t/m 100.000, zoals in Nederland: kunstenaar/kok onderaan, specialist bovenaan)
//   bonus        (optioneel) eenmalige startbonus (signing bonus / startkapitaal) zodra je deze carrière krijgt
//   studyCost    (optioneel) kosten van de opleiding: je betaalt dit eenmalig zodra je deze carrière krijgt (bv. dokter en piloot: 75.000)
//   fireMessage  (optioneel) het grappige ontslagbericht van dit beroep, bv. "Je was een dokter, maar je opereerde de verkeerde patiënt."
//   fireReason   (optioneel) alleen als er geen fireMessage is: "Je was een {beroep}, maar je bent ontslagen vanwege {fireReason}."
//   requires     'study' = alleen via de studieroute, 'work' = alleen via de werkroute, 'any' = beide
//   perks        (optioneel) speciale voordelen, zie ../perks.js (bij paydayExtra mag je met `source` zeggen waar het geld vandaan komt, bv. 'sponsoren')
//   image        (optioneel) https-link OF projectpad (bv. assets/icons/levenspech/careers/pilot.png).
//                Cloudflare-plaatjes (de dev-pagina (Levenspech-beheer)) gaan hierboven voor; zonder plaatje gebruikt het spel de ingebouwde tekening.
//   color        (optioneel) kleur van de kaart
//   (Eigen extra velden mag je toevoegen; ze blijven bewaard.)
//
// Studenten krijgen vaker de beter betaalde banen aangeboden (zie gameRules.career.studentWeightPower);
// werkenden krijgen de 3 best betaalde banen nooit (gameRules.startPaths.work.excludeTopCareers).
// =================================================================
export const careers = [
  {
    id: "doctor",
    name: "Dokter",
    emoji: "🩺",
    requires: "study",
    salary: 100000,
    bonus: 0,
    studyCost: 75000,
    fireMessage: "Je was een dokter, maar je opereerde de verkeerde patiënt.",
    fireReason: "een medische fout tijdens een drukke nachtdienst",
    description: "Je kent alle Latijnse woorden. Jammer van de dienst om 3 uur 's nachts.",
    color: "#2bb3a3",
    perks: [{"type":"expenseDiscount","pct":25}],
  },
  {
    id: "pilot",
    name: "Piloot",
    emoji: "✈️",
    requires: "study",
    salary: 90000,
    bonus: 10000,
    studyCost: 75000,
    fireMessage: "Je was een piloot, maar je zette de automatische piloot aan en viel in slaap.",
    fireReason: "je handmatige landingen waren nog erger dan die van Ryan Air",
    description: "Hoog in de lucht, hoog salaris. Je zegt \"dames en heren\" tegen iedereen.",
    color: "#4a90d9",
    perks: [{"type":"retirementBonus","amount":50000}],
  },
  {
    id: "lawyer",
    name: "Advocaat",
    emoji: "⚖️",
    requires: "study",
    salary: 80000,
    bonus: 5000,
    fireMessage: "Je was een advocaat, maar je pleitte vol overtuiging voor de verkeerde cliënt. Je standpunten zorgde voor een gewonnen zaak... voor de tegenpartij.",
    fireReason: "een pleidooi waarin je per ongeluk de verkeerde cliënt verdedigde",
    description: "Je wint elke discussie. Ook als niemand die startte.",
    color: "#7b4fa3",
    perks: [{"type":"expenseDiscount","pct":20}],
  },
  {
    id: "athlete",
    name: "Atleet",
    emoji: "🏅",
    requires: "any",
    salary: 40000,
    bonus: 0,
    fireMessage: "Je was een atleet, maar je scoorde een eigen doelpunt in de finale. De sponsors haakten één voor één af.",
    fireReason: "een eigen doelpunt in de finale",
    description: "Je basissalaris is bescheiden, maar je sponsors betalen er net zoveel bij. Zolang je blijft winnen.",
    color: "#f59f1c",
    perks: [{"type":"paydayExtra","amount":40000,"source":"sponsoren"}],
  },
  {
    id: "engineer",
    name: "Ingenieur",
    emoji: "🛠️",
    requires: "study",
    salary: 75000,
    bonus: 5000,
    fireMessage: "Je was een ingenieur, maar je bouwde een brug die een meter te kort bleek. Het verkeer neemt nu de veerpont.",
    fireReason: "een brug die een meter te kort bleek",
    description: "Je lost alles op met een schema. Behalve het wifi-probleem van je ouders.",
    color: "#6c7a89",
    perks: [{"type":"vehicleDiscount","pct":15}],
  },
  {
    id: "entrepreneur",
    name: "Ondernemer",
    emoji: "🚀",
    requires: "any",
    salary: 75000,
    bonus: 20000,
    fireMessage: "Je was een ondernemer, maar je verkocht je hele voorraad aan jezelf. Het bedrijf is failliet, de Bapao voorraad is gigantisch.",
    fireReason: "een faillissement na te veel koffie en te weinig klanten",
    description: "Eigen baas! Je werkt 80 uur per week, maar wel voor jezelf.",
    color: "#e8603c",
    perks: [{"type":"cardIncomeBoost","pct":30}],
  },
  {
    id: "plumber",
    name: "Loodgieter",
    emoji: "🔧",
    requires: "any",
    salary: 65000,
    bonus: 0,
    fireMessage: "Je was een loodgieter, maar je dichtte één lek in ruil voor tien anderen. Het hele kantoor staat nu onder water.",
    fireReason: "een lekkage die jij zelf veroorzaakt had",
    description: "Je bent altijd welkom. Behalve als je moet komen voor een verstopping.",
    color: "#1f8ecf",
    perks: [{"type":"houseDiscount","pct":15}],
  },
  {
    id: "influencer",
    name: "Influencer",
    emoji: "📱",
    requires: "any",
    salary: 60000,
    bonus: 5000,
    fireMessage: "Je was een influencer, maar je at het gesponsorde product in je livestream zelf op. Het bleek een stuk zeep.",
    fireReason: "een gesponsorde video waarin je het product opat",
    description: "Je leeft van likes en gratis sokken. Het salaris is wisselvallig, de bonussen niet.",
    color: "#ff6fa8",
    perks: [{"type":"cardIncomeBoost","pct":40}],
  },
  {
    id: "farmer",
    name: "Boer",
    emoji: "🚜",
    requires: "any",
    salary: 55000,
    bonus: 0,
    fireMessage: "Je was een boer, maar je hield niet van vroeg opstaan.",
    fireReason: "die koeien zaten urenlang met volle uiers",
    description: "Vroeg op, lekker buiten, en je eigen eieren bij het ontbijt.",
    color: "#6aa84f",
    perks: [{"type":"expenseDiscount","pct":15}],
  },
  {
    id: "teacher",
    name: "Leraar",
    emoji: "🍎",
    requires: "study",
    salary: 55000,
    bonus: 0,
    fireMessage: "Je was een leraar, maar je verbeterde het examen van je 'snoepje'.",
    fireReason: "een examen van een leerling verbeterd",
    description: "Je vormt de toekomst. En je hebt veel vakantiedagen.",
    color: "#e0a526",
    perks: [{"type":"familyBonus","amount":5000}],
  },
  {
    id: "police",
    name: "Politieagent",
    emoji: "👮",
    requires: "any",
    salary: 50000,
    bonus: 0,
    fireMessage: "Je was een politieagent, maar je schreef je eigen baas een bon voor foutparkeren... op zijn eigen parkeerplek.",
    fireReason: "een achtervolging van de auto van je baas",
    description: "Je houdt de straat veilig en je kent de beste frituur van de stad.",
    color: "#3b5b92",
    perks: [{"type":"paydayExtra","amount":5000}],
  },
  {
    id: "chef",
    name: "Kok",
    emoji: "👨‍🍳",
    requires: "any",
    salary: 50000,
    bonus: 0,
    fireMessage: "Je was een kok, maar je liet de stamppot te lang op het vuur staan. De brandweer at gratis mee.",
    fireReason: "een stamppot die iets te lang op het vuur bleef staan",
    description: "Jouw stamppot is wereldberoemd (in je eigen huis).",
    color: "#d9534f",
    perks: [{"type":"finalBonus","amount":25000}],
  },
  {
    id: "artist",
    name: "Kunstenaar",
    emoji: "🎨",
    requires: "any",
    salary: 50000,
    bonus: 0,
    fireMessage: "Je was een kunstenaar, maar de directeur zag je meesterwerk aan voor vuilnis. Het staat nu bij het grofvuil.",
    fireReason: "een schilderij dat de directeur aanzag voor een vuilniszak",
    description: "Arm maar creatief. Af en toe verkoop je ineens een schilderij voor een fortuin.",
    color: "#c2559b",
    perks: [{"type":"cardIncomeBoost","pct":50}],
  },
];
