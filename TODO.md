# TODO

### Ganzenbord
- [x] UFO brengt de spelers te ver voort. Zet tot maximaal (inclusief) tot 120 en minimaal (inclusief) 24.
- [x] Hiervoor was een probleem dat switchen van focus naar bord en vice versa en animaties van kanon laggde, dat is nu opgelost. Alleen is het te lang onscherp. Los op dat het heel smooth loopt EN het altijd visueel scherp blijft voor het scherm. Tijdens gooien is het al onscherp als de camera moet bewegen, dit moet nooit meer gebeuren.
- [x] Tile 162 geeft error: main.js:194 Ganzenbord — initialized ✅
ui.js:572 Uncaught (in promise) TypeError: ANIMATIONS[ev.kind] is not a function
    at play (ui.js:572:34)
    at async turn (ui.js:538:5)
play @ ui.js:572
Maak het werkende. Laat de gans lopen naar 168 en plaats daar de animatie die er al is.
- [x] Verwijder: Welke ganzen doen er mee?
- [x] Maak alle settings: Stoppen bij de eerste gans
Geen verhaaltjes
Geluid
Los
Teams
In één grote div die dezelfde breedte moet hebben als section.gb-setup-grid.
- [x] Maak een ander icoontje voor Super Hectisch en voor Standaard ganzenbord.
- [x] Dobbelstenen collision verwijderen, maar zorg dat ze niet aan het einde overlappen.
- [x] Laat bij hectisch/super hectisch de ganzen op tiles: 5, 36, 45, 46, 54, 56, 64, 69, 81, 88, 92, 106, 131, 147, 162.
- [x] 119 moet de windmail en wind van links komen/staan en de gans rechts. Deze richtingen staan wel goed.
- [x] Bij start: de middelste wolk en de zon moeten iets naar onder. Er moet nog iets ruimte zitten tussen de bovenkant van deze wolk en zon en de bovenkant.
- [x] De gans is nog steeds niet mooi in de put, maak het zodat het lijkt alsof de gans in de put zit.
- [x] Ganzenbord gebruikt een ander lettertype dan de andere games.

### Qwixx
- [x] Maak een Settings balk voor Qwixx, vergelijkbaar als gb-tools die heeft bij Ganzenbord. Daar kan je geluid van de dobbelsteen uit/aanezetten, fullscreen (ook vergelijkbaar als Ganzenbord) of niet aanzetten. Ganzenbord heeft nog extra settings onder Instellingen, die heeft Qwixx NIET, Qwixx heeft weinig instellingen en kan op die balk.
- [x] Als een speler gooit en de dobbelstenen scherm: qxDice, is niet zichtbaar, scroll naar boven en stop tussen qxDice en de Settings balk in. Maak de transitie (biginnen, scrollen en stoppen) smooth. Dit is dezelfde hoogte waar het spel moet starten.
- [x] Maak een full screen versie van Qwixx
- [x] Maak het zodat je moet toetsen 1 kan invullen en dat dan alle 1-en wordt ingevuld. Voor 10, 11 en 12, maak het zodat als je de combi snel genoeg invult, het die getallen gebruikt en niet 0, 1, 2. Je kan op dezelfde manier ze ook weer verwijderen als ze geselecteerd zijn. Indien een getal wordt ingedrutk, wordt je naar de qx-rows gescrolled (smoothly). BELANGRIJK: Over het algemeen is bijvoorbeeld 11 goed bij groen en blauw, maar slecht voor rood en geel. Maar soms wil je ook voor rood en/of geel invullen. Maak er een smart systeem van zodat ALS het erg logisch is dat de speler maar een selectie van alle 11-en wil doen en niet de ongunstige ook, dat je allee de gunstige invult. Stel er zijn alleen ongunstige, dan doe je de ongustige --> je krijgt altijd alles aan/af. Als er dus eeen selectie en niet alles is geselecteerd en je vult weer 11 in, dan doe je ook de ongunstige. Als alle 11-en zijn geselecteerd en je drukt 11 in, dan wordt alles gedeselecteerd.

### Maak een game genaamd Woordladder
- [x] Je begint met een woord en je moet naar een ander woord toewerken.
Je mag 1 letter vervangen door een ander bestaand woord van te maken (de lijst van woorden zijn er al).
Belangrijk: kies altijd begin / eind woorden die relatief simpel zijn.
- [x] De woorden kunnen of 4 of 5 letters lang zijn (maak dit een instelling voor de speler)

### Elk spel zonder settings --> maak een settings balk zoals bij ganzenbord
- [ ] Maak bij elk spel, ALS die het nog niet heeft een settings balk heeft, een settings balk zoals Ganzenbord.
- [ ] De resterende spellen hebben weinig settings, maar zet in ieder geval altijd: Groot scherm als optie (vergelijkbaar met Levenspech groot scherm)
- [ ] Maak geschikte settings per spel (en als er als zijn (zoals taal instellen), verwerk die er in zoals bestaande spellen dat doen)

### Meer Menu:
- [x] Meer menu in navbaar heeft een animatie van niet opengeplakt naar wel opengeplakt, laat categorieen met subcategorieen, in dit geval Recepten dit ook doen. Verander bij beide de animatie: de pijl wijst naar rechts en dan transition naar pijl naar onderen indien openklappend en vice versa. Meer heeft nu pijl van boven naar onder, ik wil van rechts naar onder.

### Maak games menu padding onder minder
- [x] Maak padding van games menu: section.container aan de onderkant even groot als de bovenkant. De onderkant heeft nu te veel padding.

### Kleding
- [x] Maak clothingAdd box even breed als de clothingEmpty box.

### Snack rating
- [x] Maak snackaAdd box even breed als de snackEmpty box.

### Date ideeen
- [x] Knoppen moeten uit de header en op de pagina belanden. Daaronder moeten de ideeen.

### Producten
- [x] Nieuw product kan alleen toegevoegd worden binnen een bestaande categorie, kijk hoe dit werkt af bij Dealtjes.html.

### Dealtjes
- [x] Voeg zoeken toe, kijk hoe dit werkt af bij producten.

### AH recepten
- [x] Vertrouw de database, haal niet meer op tijdens zoeken. Niet meer: "Even wachten: de AH-server krijgt te veel aanvragen. Over een minuut gaat het laden verder…"
- [x] Voeg een meer laden knop toe. Voor de implementatie kijk af bij Recepten elders.

### Recepten-eigen
- [x] Voeg een meer laden knop toe. Voor de implementatie kijk af bij Recepten elders.

### Alle recepten pagina's
- [x] De padding onderaan is te veel, waar de backtotop knop eindigd en dan nog iets naar onder. Je hebt nu een te groot vlak eronder.
- [x] Voeg toe op elke recepten pagina in de hero, de knoppen moeten de btn btn-outline worden: 
Op Recepten-Eigen twee knoppen: Albert-Heijn recepten en Website recepten.
Op Recepten-AH: Eigen recepten en Website recepten.
Op recepten-website: Eigen recepten en Albert-Heijn recepten.

### Cocktails
- [x] Voeg populair toe (dezelfde sortering als op de cocktail24 site)
- [x] Als ik bijvoorbeeld Negroni intyp, laat altijd de standaard Negroni als eerste zien, indien populair is geselecteerd.
- [x] Maak populair de default van sorteren.

### Habbit
- [x] Maak het mogelijk om lang de kleur aan te klikken (of vast te houden op de telefoon), van dat moment kan je slepen en volgorde veranderen. Het moet dynamisch en smooth gebeuren. Vergelijkbaar met Apple screen wijzigen: bij 1x kort klikken ga je naar settings menu, indrukken: 1 seconden lang gebeurd niet, na 1 seconden wordt de habbit die je vasthoud 10% groter (zorg dat niets verspringt) en vanaf dat moment schommelen alle habbits een beetje heen en weer (de rotatie pivot is bovenin in het midden van het tekst gedeelte (houd dus rekening één, twee of drie regels aan tekst van de habbit)). Daarna kan je slepen en de volgorde wordt smoothly visueel voor je veranderd, houd rekening met edge cases, wrap around etc. Het moet werken op mobiel en laptop.
- [x] Settings menu van habbit, naast het menu klikken moet het menu sluiten.
- [x] Maak mooier afvink checkbox dan nu, hij moet perfect bij de site passen en geen emoji zijn.
- [x] Notite mogelijk en volgorde wijzigen moeten dichter bij elkaar, plaat volgorde wijzigen rij hoger. Tussen beschrijving en Hex kleur moet ook minder afstand en hex kleur en rij van kleur aanklikken ook. Pas de rest aan op basis van deze wijzigingen.

### Als nep-app op mobiel (sowieso werkende op Iphone) zonder kosten:
Samenvatting van je situatie  
    • Huidig probleem: 
    Je hebt al een werkende pagina op GitHub Pages (nelis0808.github.io/KaliNiels/index.html), maar op iOS zie je tijdens het scrollen nog de browserbalk en draait de pagina als een normaal tabblad in Safari. 
• Wat je wilt bereiken:
    • Full-screen weergave: Geen zichtbare adresbalk of Safari-knoppen tijdens het gebruik
    • Losse app-ervaring: Een eigen venster op je Iphone (los van Safari-tabbladen) dat vanuit de app-switcher kunt wegswipen zoals een echt IOS-app.
    • Geen appstore kosten: Dit project moet gratis blijven en beschikbaar zijn via het beginscherm van de Iphone.

### General
- [x] Meer menu, underline onder de tekst en alleen de breedte van de tekst. Hetzelfde mechanisme als navLinks. Zet dus de line onder de tekst zoals bij navLinks en dynamisch.
- [x] In Meer menu, bij uitklapmenu's (in dit geval alleen Recepten). Maak het hier onderlijnend, hetzelfde implementatie als hierboven benoemd.
- [x] Dingen zoals de header.navbar worden pas later geladen dan de gehele pagina (inclusief Hero). Daardoor verspringt de gehele pagina als de navbar pas geladen wordt. Of cocktail categorieen worden beduidend laten geladen dan clear filters, waardoor alles verspringt. Over het algemeen worden dingen niet tegelijk geladen/laten zien op de website, professionele websites hebben hier allemaal technieken voor, kijk zelf welke het beste is voor mijn website om alles visueel tegelijk te laten zien. Als de pagina laden daardoor ietsjes langer duurt, is dat okay.
- [x] Maak dingen zoals settings menu Origin Aware met kleine transitie qua verschijnen zoals een profesionele site dat doet. Verschijnen moet minimaal maar wel duidelijk zijn.
- [x] Settings menu moet iests naar onder zodat het bovenkant van dit menu gelijk is aan de onderkant van de navbar. Dezelfde hoogte als Meer menu. Hetzelfde geldt voor profiel menu/bericht.
- [x] Laden meldingen, die later zullen wegspringen, laat je onderaan de pagina zien, zodat elementen niet verspringen zodra alles geladen is.
- [x] Veel dingen worden laten zien, visueel bezig met laden en binnen enkele ms geladen, hierdoor verspringt er veel en is overweldigend voor de gebruiker. Zorg dat in dit soort (bijna alle) gevallen de pagina iets later laat, zodat alles geladen wordt.
- [x] Darkmode aan/uit. de navbar veranderd eerder dan de body, alles moet altijd tegelijk veranderen.
- [x] De homescreen laat eerder heel lang ALLEEN: "Samen voor 0 dagen ❤️" zien, dit soort dingen moet gewoon wachten tot alles is geladen.
- [x] Maak een eigen Error 404 scherm als die occured.

