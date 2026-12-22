// =================================================================
// LEVENSPECH — LEVENSWEGKAARTEN
// -----------------------------------------------------------------
// Elke kaart:
//   id           unieke naam (basis voor de afbeelding: card_<id>.png; "-" wordt "_")
//   title        titel
//   description  tekst op de kaart (\n = nieuwe regel; zet het bedrag op een eigen regel)
//   money        geld erbij (+) of eraf (−); 0 = geen geld
//   category     sleutel uit `lifeCardCategories` hieronder (bepaalt kleur + icoon = het kaartontwerp)
//   stage        'early' | 'mid' | 'late' | 'any': in welk deel van het bord de kaart voorkomt.
//                De bedragen groeien mee: vroeg 5.000-20.000, midden 20.000-50.000, laat 50.000-100.000.
//   emoji        (optioneel) eigen icoon, anders dat van de categorie
//   color        (optioneel) eigen kaartkleur, anders die van de categorie
//   image        (optioneel) https-link OF projectpad (normaal beheer je plaatjes via Cloudflare)
//   weight       (optioneel) hoe vaak de kaart voorkomt (standaard 1)
//   damage       (optioneel) 'house' | 'vehicle': het is schade waar een verzekering 75% van vergoedt
//   requires     (optioneel) wanneer de kaart mag voorkomen: 'house' (je hebt een huis) | 'career' (je hebt een baan) | 'student' (je volgt de
//                studieroute) | 'married' (je bent getrouwd) | 'children' (je hebt kinderen). Een kaart die niet past, komt nooit voor.
//                Kaarten met een promotie, nieuwe baan of baby gelden automatisch alleen als dat kan.
//   Bedragen in de tekst: schrijf {bedrag} (= het bedrag van de kaart), {raise}, {multiplier} of {amount}; het spel vult de echte waarde in.
//                Schrijf dus nooit een bedrag uit in de tekst: dan klopt het niet meer als je het getal aanpast.
//                {fireMessage} = het grappige ontslagbericht van het beroep van de speler (careers.js: fireMessage), bv. "Je was een piloot, maar ...".
//                Gebruik dit op een kaart met effect 'fired': de reden staat dan op de kaart zelf en er komt geen aparte popup meer achteraan.
//   effect       (optioneel) extra spelgebeurtenis, één van:
//     { type:'promotion', raise: 10000 }       salaris +raise bij elke uitbetaling
//     { type:'child', count: 1 }               er komt (komen) kind(eren) bij (alleen als er plek is)
//     { type:'partnerChoice' }                 kies een partner (komt alleen voor zolang je er nog geen hebt)
//     { type:'wedding' }                       trouwen (komt alleen voor met een partner, nog niet getrouwd)
//     { type:'careerChoice', filter:'any' }    kies een nieuwe carrière
//     { type:'fired' }                         je wordt ontslagen en kiest een nieuwe carrière (zet {fireMessage} in de tekst van de kaart: dat is de reden van je beroep)
//     { type:'moveBy', steps: 3 }              ga vooruit (negatief = terug, maar nooit voorbij een stopvakje)
//     { type:'skipTurn', turns: 1 }            sla een beurt over
//     { type:'spinForMoney', multiplier: 5000, sign: 1 }   draai aan het rad: uitkomst × multiplier (sign −1 = betalen)
//     { type:'playersPay', amount: 10000 }     alle andere spelers betalen jou dit bedrag
//     { type:'payPlayers', amount: 5000 }      jij betaalt elke andere speler dit bedrag
// =================================================================
export const lifeCardCategories = {
  windfall:             { label: 'Meevaller',          emoji: '🍀', color: '#2fa84f' },
  'unexpected-expense': { label: 'Onverwachte kosten', emoji: '💸', color: '#d9483b' },
  career:               { label: 'Carrière',           emoji: '💼', color: '#2b7fd1' },
  family:               { label: 'Gezin',              emoji: '👨‍👩‍👧', color: '#e0679b' },
  fun:                  { label: 'Plezier',            emoji: '🎉', color: '#e8a21d' },
  luck:                 { label: 'Geluk of pech',      emoji: '🎲', color: '#7b4fa3' },
};

export const lifeCards = [
  {id: 'e-gift', title: "Cadeau van oma's", description: "Je oma's stoppen je stiekem enveloppen toe.", money: 5000, category: 'windfall', stage: 'early'},
  {id: 'e-bike', title: 'Fiets verkocht', description: 'Je verkoopt je oude fiets aan een student.', money: 5000, category: 'windfall', stage: 'early'},
  {id: 'e-parttime', title: 'Bijbaantje', description: 'Je draait extra diensten bij de AH.', money: 10000, category: 'windfall', stage: 'early'},
  {id: 'e-tax', title: 'Belastingteruggave', description: 'Voor één keer geeft de Belastingdienst geld terug.', money: 10000, category: 'windfall', stage: 'early'},
  {id: 'e-contest', title: 'Beauty contenst wedstrijd gewonnen', description: 'Je idee wint de prijs van de jury.', money: 15000, category: 'windfall', stage: 'early'},
  {id: 'e-viral', title: 'Viral!', description: 'Je filmpje van je kat gaat viral.', money: 20000, category: 'windfall', stage: 'early'},
  {id: 'e-phone', title: 'Telefoon kapot', description: 'Je laat je telefoon in de WC vallen.', money: -5000, category: 'unexpected-expense', stage: 'early'},
  {id: 'e-fine', title: 'Flitsboete', description: 'Je dacht dat het 100 was... Het was 50.', money: -5000, category: 'unexpected-expense', stage: 'early'},
  {id: 'e-dentist', title: 'Tandarts', description: 'Ondanks al het poetsen allemaal bloed, drie gaatjes en een nieuwe kroon.', money: -10000, category: 'unexpected-expense', stage: 'early'},
  {id: 'e-dogs', title: 'Hongerige honden', description: 'Je twee honden hebben de oliebollen én de verpakking opgegeten.', money: -5000, category: 'unexpected-expense', stage: 'any'},
  {id: 'e-books', title: 'Zelfstudie boeken', description: 'Duurder dan een weekendje weg.', money: -10000, category: 'unexpected-expense', stage: 'early', requires: 'student'},
  {id: 'e-avatar', title: 'Aislinn\' avatarverslaving', description: 'Je koop een studie met eigen werkplek voor haar gegantischce draak.', money: -10000, category: 'unexpected-expense', stage: 'early' },
  {id: 'e-mama', title: 'Mama... mag ik geld?', description: 'Je belt je moeder op voor de 10.000x en vraagt om geld.', money: 5000, category: 'windfall', stage: 'early' },
  {id: 'e-move', title: 'Verhuiskosten', description: "Dozen, stress, verhuisbus en pizza's voor de vrienden.", money: -15000, category: 'unexpected-expense', stage: 'early'},
  {id: 'e-laptop', title: 'Laptop weg', description: 'Je liet hem even in de trein liggen.', money: -20000, category: 'unexpected-expense', stage: 'early'},
  {id: 'e-car-early', title: 'Autopech', description: 'De versnellingsbak is kapot.', money: -10000, category: 'unexpected-expense', stage: 'early', damage: 'vehicle', weight: 2 },
  {id: 'e-training', title: 'Cursus', description: 'Een cursus \'Beter plannen\' kost geld, maar levert wat op: je salaris stijgt met {raise}.', money: -10000, category: 'career', stage: 'early', effect: {type: 'promotion', raise: 5000}, requires: 'career'},
  {id: 'e-love', title: 'Liefde in de lucht', description: 'Je ontmoet Robert ten Brink op een verjaardagsfeestje.', money: 0, category: 'family', stage: 'early', effect: {type: 'partnerChoice'}},
  {id: 'e-detour', title: 'Mooie omweg', description: 'Je neemt een mooie route: ga 2 vakjes vooruit.', money: 0, category: 'luck', stage: 'early', effect: {type: 'moveBy', steps: 2}},
  {id: 'e-traffic', title: 'Lange omweg!', description: 'Je durft niet in te voegen en je vermijd de snelwegen.', money: 0, category: 'luck', stage: 'early', effect: {type: 'moveBy', steps: -2}},
  {id: 'e-spin', title: 'Rad van fortuin', description: 'Draai aan het rad: je wint de uitkomst x {multiplier} (afgerond op {step}).', money: 0, category: 'luck', stage: 'early', effect: {type: 'spinForMoney', multiplier: 2000, sign: 1}},
  {id: 'e-concert', title: 'Concertkaartjes', description: 'Een concert van je favoriete band.', money: -5000, category: 'fun', stage: 'early'},
  {id: 'm-bonus', title: 'Bonus!', description: 'Je baas is blij met je werk dit jaar.', money: 25000, category: 'windfall', stage: 'mid', requires: 'career'},
  {id: 'm-raise', title: 'Loonsverhoging', description: 'Je onderhandelt flink en krijgt {raise} meer per uitbetaling.', money: 0, category: 'career', stage: 'mid', effect: {type: 'promotion', raise: 10000}, requires: 'career'},
  {id: 'm-sale', title: 'Auto met winst verkocht', description: 'Een tweedehands klassieker bleek veel waard.', money: 30000, category: 'windfall', stage: 'mid'},
  {id: 'm-stocks', title: 'Beurswinst', description: 'Je aandelen doen het ineens geweldig.', money: 35000, category: 'windfall', stage: 'mid'},
  {id: 'm-inherit', title: 'Erfenis', description: 'Een verre oom laat je iets na.', money: 40000, category: 'windfall', stage: 'mid'},
  {id: 'm-startup', title: 'Startup-geld', description: 'Een investeerder gelooft in je idee.', money: 50000, category: 'windfall', stage: 'mid'},
  {id: 'm-fired', title: 'Ontslagen!', description: 'Je baas heeft slecht nieuws: je wordt ontslagen.\n{fireMessage}', money: 0, category: 'career', stage: 'mid', requires: 'career', effect: {type: 'fired'}, weight: 0.5},
  {id: 'l-fired', title: 'Ontslagen!', description: 'Reorganisatie op kantoor: je wordt ontslagen.\n{fireMessage}', money: 0, category: 'career', stage: 'late', requires: 'career', effect: {type: 'fired'}, weight: 0.5},
  {id: 'm-newjob', title: 'Nieuwe baan', description: 'Een headhunter belt: wil je van carrière wisselen?', money: 0, category: 'career', stage: 'mid', effect: {type: 'careerChoice', filter: 'any'}, weight: 0.6, requires: 'career'},
  {id: 'm-holiday', title: 'Vakantie', description: 'Zon, zee en te veel ijsjes.', money: -20000, category: 'fun', stage: 'mid'},
  {id: 'm-lawyer', title: 'Advocaatkosten', description: 'Een geschil met de buren loopt uit de hand.', money: -25000, category: 'unexpected-expense', stage: 'mid'},
  {id: 'm-tax', title: 'Belastingnaheffing', description: 'Je aangifte had beter gekund.', money: -30000, category: 'unexpected-expense', stage: 'mid'},
  {id: 'm-roof', title: 'Lekkage!', description: 'Het dak lekt en de dakdekker rekent flink.', money: -80000, category: 'unexpected-expense', stage: 'mid', damage: 'house', requires: 'house', weight: 2 },
  {id: 'm-burglary', title: 'Inbraak', description: 'Ze namen de tv, de laptop, sieraden, schilderijen en je koekjestrommel.', money: -60000, category: 'unexpected-expense', stage: 'mid', damage: 'house', requires: 'house', weight: 2 },
  {id: 'm-crash', title: 'Aanrijding', description: 'Een lantaarnpaal stond ineens in de weg.', money: -50000, category: 'unexpected-expense', stage: 'mid', damage: 'vehicle', weight: 2 },
  {id: 'm-baby', title: 'Ooievaar op bezoek', description: 'Er komt een kindje bij! Verassing!', money: 0, category: 'family', stage: 'mid', effect: {type: 'child', count: 1}, weight: 1.3, requires: 'married'},
  {id: 'm-twins', title: 'Een tweeling!', description: 'Een twee-eiige tweeling: twee baby\'s tegelijk. Je slaapt de komende jaren niet meer.', money: 0, category: 'family', stage: 'mid', effect: {type: 'child', count: 2}, weight: 0.5, requires: 'married'},
  {id: 'm-wedding', title: 'Spontaan trouwen', description: 'Op een impuls besluit je te trouwen!', money: 0, category: 'family', stage: 'mid', effect: {type: 'wedding'}, weight: 0.5},
  {id: 'm-party', title: 'Verjaardagsfeestje', description: 'Alle andere spelers krijgen taart… en jij krijgt cadeaus.', money: 0, category: 'fun', stage: 'mid', effect: {type: 'playersPay', amount: 10000}},
  {id: 'm-round', title: 'Rondje geven', description: 'Je trakteert alle andere spelers.', money: 0, category: 'fun', stage: 'mid', effect: {type: 'payPlayers', amount: 5000}, weight: 0.7},
  {id: 'm-spin', title: 'Rad van fortuin', description: 'Draai aan het rad: je wint de uitkomst x {multiplier} (afgerond op {step}).', money: 0, category: 'luck', stage: 'mid', effect: {type: 'spinForMoney', multiplier: 5000, sign: 1}},
  {id: 'm-gamble', title: 'Gokje gewaagd', description: 'Je zet alles op rood. Draai: je verliest de uitkomst x {multiplier} (afgerond op {step}).', money: 0, category: 'luck', stage: 'mid', effect: {type: 'spinForMoney', multiplier: 3000, sign: -1}, weight: 0.7},
  {id: 'm-back', title: 'Rugpijn', description: 'Te lang achter het scherm gezeten: sla een beurt over.', money: -20000, category: 'unexpected-expense', stage: 'mid', effect: {type: 'skipTurn', turns: 1}, weight: 0.6},
  {id: 'm-hail', title: 'Hagelschade', description: 'De hagel ten grootte van golfballen maakte van je auto een golfbal.', money: -45000, category: 'unexpected-expense', stage: 'late', damage: 'vehicle', weight: 2 },
  {id: 'l-lotto', title: 'Lotto!', description: 'Je wint de loterij met een lot dat je kreeg van je tante.', money: 100000, category: 'windfall', stage: 'late'},
  {id: 'l-company', title: 'Bedrijfsaandelen verkocht', description: 'Het bedrijf waar je ooit begon wordt overgenomen.', money: 80000, category: 'windfall', stage: 'late'},
  {id: 'l-royalty', title: 'Royalty\'s', description: 'Je boek uit je jonge jaren blijkt een klassieker.', money: 60000, category: 'windfall', stage: 'late'},
  {id: 'l-inherit', title: 'Erfenis van tante', description: 'Tante Wil liet je een mooi bedrag na.', money: 75000, category: 'windfall', stage: 'late'},
  {id: 'l-grand', title: 'Kleinkinderen sparen', description: 'De kleinkinderen leggen samen een cadeau voor je bijeen.', money: 50000, category: 'windfall', stage: 'late', requires: 'children'},
  {id: 'l-crash', title: 'Beurscrash', description: 'Je AI beleggingen halveren in een week.', money: -90000, category: 'unexpected-expense', stage: 'late'},
  {id: 'l-care', title: 'Zorgkosten', description: 'Een operatie en een lange revalidatie.', money: -70000, category: 'unexpected-expense', stage: 'late'},
  {id: 'l-tax', title: 'Belastingaanslag', description: 'Een flinke aanslag over oude inkomsten.', money: -80000, category: 'unexpected-expense', stage: 'late'},
  {id: 'l-advice', title: 'Slecht financieel advies', description: 'Je adviseur belegde in een meme-coin.', money: -100000, category: 'unexpected-expense', stage: 'late'},
  {id: 'l-storm', title: 'Stormschade', description: 'Een storm rukt de helft van het dak.', money: -120000, category: 'unexpected-expense', stage: 'late', damage: 'house', requires: 'house', weight: 2 },
  {id: 'l-fire', title: 'Brand in de schuur', description: 'De brandweer was snel, de schade niet te overzien.', money: -150000, category: 'unexpected-expense', stage: 'late', damage: 'house', requires: 'house', weight: 2 },
  {id: 'l-total', title: 'Total loss', description: 'Je voertuig is total loss na een botsing op de rotonde.', money: -100000, category: 'unexpected-expense', stage: 'late', damage: 'vehicle', weight: 2 },
  {id: 'l-engine', title: 'Motorschade', description: 'De motor geeft het fysiek definitief op. Jij geeft het mentaal op...', money: -80000, category: 'unexpected-expense', stage: 'late', damage: 'vehicle', weight: 2 },
  {id: 'l-spin', title: 'Rad van fortuin', description: 'Draai aan het rad: je wint de uitkomst x {multiplier} (afgerond op {step}).', money: 0, category: 'luck', stage: 'late', effect: {type: 'spinForMoney', multiplier: 10000, sign: 1}},
  {id: 'l-gamble', title: 'Gokje gewaagd', description: 'Je zet alles op rood. Draai: je verliest de uitkomst x {multiplier} (afgerond op {step}).', money: 0, category: 'luck', stage: 'late', effect: {type: 'spinForMoney', multiplier: 7500, sign: -1}, weight: 0.7},
  {id: 'l-party', title: 'Familiedag', description: 'Iedereen komt op bezoek en legt wat bij.', money: 0, category: 'fun', stage: 'late', effect: {type: 'playersPay', amount: 20000}},
];
