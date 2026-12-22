// =================================================================
// LEVENSPECH — ONBEKENDE KAARTEN
// -----------------------------------------------------------------
// Een onbekende (Levensweg-)kaart krijg je op een geel Levenspech-vakje, per partner, bij een bruiloft, per kind, bij het kopen van een huis
// (1 per € 150.000 van de prijs) en bij het kopen van een voertuig.
// Wat erop staat blijft geheim tot HELEMAAL aan het eind: dan worden ze per speler één voor één
// omgedraaid en telt het bedrag mee in het eindvermogen.
//   amount  bedrag (altijd positief: 50.000 t/m 250.000)
//   weight  hoe vaak DEZE kaart voorkomt (relatief)
//   title / text  de reden op de kaart (schrijf het bedrag niet in de tekst: dat staat los op de kaart)
//
// Per bedrag staan hieronder 10 verschillende kaarten. De kans op een bedrag is de som van de gewichten van die 10 kaarten:
//   € 150.000 komt het vaakst voor (10 × 6 = 60), dan € 100.000 en € 200.000 (even vaak, 10 × 5 = 50),
//   en € 50.000 en € 250.000 zijn het zeldzaamst (even vaak, 10 × 2 = 20).
// Binnen één bedrag is elke kaart even waarschijnlijk. Voeg je zelf een kaart toe, geef hem dan hetzelfde gewicht als de andere
// kaarten van dat bedrag, dan blijven de kansen per bedrag kloppen.
// =================================================================
export const mystery = [
  // ---------------- € 50.000 (zeldzaam) ----------------
  { amount: 50000, weight: 2, title: 'Jas met een verrassing', text: 'In de zak van je oude winterjas zit een envelop met geld. Je weet niet meer van wie, dus je houdt het.' },
  { amount: 50000, weight: 2, title: 'Statiegeldkampioen', text: 'Je levert een hele garage vol lege flessen in. De kassière moest even gaan zitten.' },
  { amount: 50000, weight: 2, title: 'WK sushi eten gewonnen', text: 'Je wint het wereldkampioenschap sushi eten.' },
  { amount: 50000, weight: 2, title: "Oma's servies", text: "Oma's oud servies set blijkt een antiek pronkstuk." },
  { amount: 50000, weight: 2, title: 'Je hond wordt een influencer', text: 'Je hond wordt wereldberoemd en haalt sponsoren binnen.' },
  { amount: 50000, weight: 2, title: 'De buurman betaalt terug', text: 'Je buurman geeft eindelijk je uitgeleende boormachine terug, met tien jaar rente.' },
  { amount: 50000, weight: 2, title: 'Munten onder de bank', text: 'Bij het verschuiven van de bank vind je een flinke berg muntjes en één plakkerige kauwgom.' },
  { amount: 50000, weight: 2, title: 'Sok met geld', text: 'Achter de wasmachine vind je een sok vol... biljetten gelukkig. Eindelijk weet je waar je sokken heen gaan.' },
  { amount: 50000, weight: 2, title: 'Kroegquiz gewonnen', text: 'Jij bent teamcaptain en je team wint de kroegquiz dankzij de laatste vraag over kaas.' },
  { amount: 50000, weight: 2, title: 'Levend standbeeld', text: 'Je stond een hele zomer onbeweeglijk in de stad. Toeristen waren verrassend gul.' },

  // ---------------- € 100.000 ----------------
  { amount: 100000, weight: 5, title: 'Erfenis van oom Henk', text: 'Oom Henk liet je zijn schuur na met duur gereedschap.' },
  { amount: 100000, weight: 5, title: 'Zelfroerende en verhittende theelepel', text: 'Een groot bedrijf koopt je uitvinding: de theelepel die zelf roert en je thee warm houdt. De thee zelf was nooit het probleem.' },
  { amount: 100000, weight: 5, title: 'Kraslot als cadeautje', text: 'Je krijgt een kraslot als verjaardagscadeautje. Het blijkt de enige kaart die ooit iets opleverde.' },
  { amount: 100000, weight: 5, title: 'Schilderij van zolder', text: 'Het schilderij op zolder is van een beroemde schilder. Of van zijn neef, die was ook goed.' },
  { amount: 100000, weight: 5, title: 'Bestseller over kaas', text: 'Je boek Het grote kaasgeheim wordt een bestseller. Vooral in Gouda vliegt het over de toonbank.' },
  { amount: 100000, weight: 5, title: 'Je gezicht is een meme', text: 'Een foto van jou met een verbaasde blik gaat de wereld over. Voor elke deling krijg jij een cent.' },
  { amount: 100000, weight: 5, title: 'Postzegel van opa', text: 'De postzegel op een oude brief van opa is zeldzaam.' },
  { amount: 100000, weight: 5, title: 'Spaarvarken met rente', text: 'Het spaarvarken uit je jeugd bleek stiekem een beleggingsfonds met een snuit.' },
  { amount: 100000, weight: 5, title: 'Gelukkige matrasklant', text: 'Je speelt de gelukkige klant in een matrassenreclame. Slapen gaat je immers gemakkelijk af.' },
  { amount: 100000, weight: 5, title: 'Mini levert eindelijk geld op', text: 'Je geliefde mini is eindelijk een old timer en stijgt voor het eerst in waarde.' },

  // ---------------- € 150.000 (komt het vaakst voor) ----------------
  { amount: 150000, weight: 6, title: 'Lot uit de la', text: 'Het lot van tante Wil wint de hoofdprijs. Zij wil alleen een stuk taart en dat je vaker langskomt.' },
  { amount: 150000, weight: 6, title: 'Bakkersaandelen', text: 'De aandelen die je als kind van een bakker kreeg blijken miljoenen waard. Je vindt zijn brood echter nog steeds niet te kanen.' },
  { amount: 150000, weight: 6, title: 'Wereldrecord op één been', text: 'Je breekt het wereldrecord op één been staan.' },
  { amount: 150000, weight: 6, title: 'De tuinkabouter', text: 'Je tuinkabouter blijkt een gezocht kunstwerk. Hij geniet nu van zijn pensioen in een vitrine.' },
  { amount: 150000, weight: 6, title: 'Het beste van de stamppot', text: 'Een bekende kok noemt jouw stamppot de beste van het land. De uitgever wil meteen een kookboek uitbrengen.' },
  { amount: 150000, weight: 6, title: 'Podcast over het weer', text: 'Je podcast over het weer wordt een hit. Adverteerders staan in de rij... buiten in de regen.' },
  { amount: 150000, weight: 6, title: 'De sleutel-app', text: 'Je app \'Key finder\' wordt overgenomen. Nooit hoeft iemand meer te zoeken naar zijn sleutels' },
  { amount: 150000, weight: 6, title: 'Pakket met vertraging', text: 'Een pakket dat dertig jaar onderweg was komt eindelijk aan. Er zit een grote vergoeding en een excuus brief in.' },
  { amount: 150000, weight: 6, title: 'Ambtenaar van het jaar', text: 'Je wordt uitgeroepen tot ambtenaar van het jaar. De bonus is hoger dan de bos bloemen.' },
  { amount: 150000, weight: 6, title: 'Meeuw pakt je friet', text: 'Het filmpje van de meeuw die je friet steelt gaat viraal. De reclamedeals smaken beter dan de friet.' },

  // ---------------- € 200.000 ----------------
  { amount: 200000, weight: 5, title: 'Hoeslakenmachine', text: 'Een bedrijf koopt je machine die hoeslakens opvouwt. Iedereen dacht dat dit onmogelijk was.' },
  { amount: 200000, weight: 5, title: 'Glimmend in de tuin', text: 'Tijdens het planten van een kersenboom stuit je op iets glimmends. Het blijkt een oude kist met zeldzame munten.' },
  { amount: 200000, weight: 5, title: 'Stream van de puzzel', text: 'Je stream waarin je zwijgend een puzzel legt trekt een miljoen kijkers. Niemand weet waarom, jij ook niet.' },
  { amount: 200000, weight: 5, title: 'Schat in de muur', text: 'Bij het slopen van een muur vallen oude munten uit het stucwerk. De aannemer eist ook een deel...' },
  { amount: 200000, weight: 5, title: 'Hond in de film', text: 'Je hond krijgt de hoofdrol in een film en onderhandelt zelf over zijn eigen salaris. Hij wilde alleen worst.' },
  { amount: 200000, weight: 5, title: 'Appeltaart met extra appel', text: 'Het recept voor je appeltaart met extra appel wordt door een groot merk gekocht.' },
  { amount: 200000, weight: 5, title: 'Vergeten USB-stick', text: 'In een oude pennenzak vind je een USB-stick vol cryptomunten uit je studententijd.' },
  { amount: 200000, weight: 5, title: 'Een neef uit Amerika', text: 'Een neef uit Amerika blijkt miljonair en vrijgevig. Je wist niet eens dat je een neef had.' },
  { amount: 200000, weight: 5, title: 'Raad het gewicht van de koe', text: 'Je wint de dorpsloterij \'Raad het gewicht van de koe\'.' },
  { amount: 200000, weight: 5, title: 'Hit onder de douche', text: 'Het liedje dat je onder de douche schreef wordt een zomerhit. Het gezang was echter niet om aan te horen.' },

  // ---------------- € 250.000 (zeldzaam) ----------------
  { amount: 250000, weight: 2, title: 'Kunst boven de wc', text: 'Het schilderij van opa dat boven de wc hing blijkt een Rembrandt te zijn.' },
  { amount: 250000, weight: 2, title: 'Iets kostbaars in de moestuin', text: 'Onder je moestuin ligt iets kostbaarders dan je aardappelen.' },
  { amount: 250000, weight: 2, title: 'Meteoriet in de tuin', text: 'Een meteoriet slaat in je tuin in, gelukkig naast de trampoline. Verzamelaars staan al in de rij.' },
  { amount: 250000, weight: 2, title: 'Verfilmd dagboek', text: 'Je dagboek uit groep 7 wordt verfilmd tot een serie. Je juf speelt zichzelf.' },
  { amount: 250000, weight: 2, title: 'Vaas van tante Annie', text: 'De lelijke vaas van tante Annie is eeuwenoud en uniek. Tante Annie zegt dat ze het altijd al wist, maar niemand haar geloofde.' },
  { amount: 250000, weight: 2, title: 'Je verzint een vergelijkbare \'67\' meme', text: 'Je eist royalties elke keer wanneer iemand het gebruikt.' },
  { amount: 250000, weight: 2, title: 'Koffiekop met oren', text: 'Je patent op de koffiekop met oren wordt gekocht. Vroeger noemde men dat een mok, nu designer.' },
  { amount: 250000, weight: 2, title: 'Radio-jackpot', text: 'Je belt per ongeluk de radio en wint de jackpot. Je dacht dat het een restaurant belde.' },
  { amount: 250000, weight: 2, title: 'Paraplu teruggebracht', text: 'Een weldoener schenkt je een fortuin omdat je ooit zijn knal gele paraplu terugbracht. Hij vindt het zo\'n mooi gebaar.' },
  { amount: 250000, weight: 2, title: 'Vergoeding vrijwilligerswerk', text: 'Je krijgt een royale vergoeding voor elke keer dat je je zusjes rommel opruimt.' },
];
