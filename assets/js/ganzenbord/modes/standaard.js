// =================================================================
// GANZENBORD — STANDAARD
// Vak 0 = start, 1 t/m 68 = de baan, 69 = het luxe resort in het midden.
// Regel: een spring-vak (voor/achteruit) komt NOOIT uit op een speciaal vak
// (validateMode in engine.js controleert dat).
// =================================================================
const goose = () => ({
  type: 'gans', title: 'Gak gak! Ganzenvak',
  text: 'Een vriendelijke gans geeft je een zetje. Je loopt hetzelfde aantal ogen nog een keer!',
});
const wait = (turns, title, text, art) => ({ type: 'wacht', turns, title, text, art });
const hop = (steps, title, text, art) => ({ type: steps > 0 ? 'vooruit' : 'achteruit', steps, title, text, art });

const back = () => ({
  type: 'tegenwind', art: 'terug', title: 'Achterstevoren!',
  text: 'Een dwarse gans duwt je terug. Je loopt je worp nog een keer, maar dan achteruit!',
});

export default {
  id: 'standaard',
  name: 'Standaard',
  emoji: '🪿',
  description: 'Het klassieke ganzenbord: één dobbelsteen, 69 vakken en een hoop pech.',
  available: true,
  lastTile: 69,
  dice: 1,
  bonusRoll: 6,
  laps: 2,
  rules: [
    'Iedereen begint op vak 0. Om de beurt gooi je één dobbelsteen; gooi je een 6, dan mag je nog een keer.',
    'Vak 69 moet je precies halen. Gooi je te veel, dan kaats je terug.',
    '<b>Ganzenvakken</b> (geel): loop je worp nog een keer. Kom je weer op een speciaal vak, dan telt dat ook.',
    '<b>Roze</b> (vak 22, 40 en 59): loop je worp nog een keer, maar achteruit.',
    '<b>Paars</b>: 1 of 2 beurten overslaan. <b>Groen en oranje</b>: 2 tot 4 vakken vooruit of achteruit.',
    '<b>Rood en blauw</b>: pech. Een vos (vak 3), een wervelwind (vak 49) en een kanon (vak 60).',
    'De eerste in het resort wint. Daarna speelt de rest door tot iedereen binnen is.',
  ],
  tiles: {
    3: { type: 'vos', to: 0, title: 'Wat een pech!', text: 'Wat een pech! Je bent net geboren en nu al gepakt door een vos... begin opnieuw op de startlocatie!' },
    5: goose(), 18: goose(), 27: goose(), 36: goose(), 45: goose(), 54: goose(), 63: goose(),

    22: back(), 40: back(), 59: back(),

    12: wait(1, 'Vers brood!', 'Je ruikt de bakker en blijft bedelen om korstjes. Sla 1 beurt over.', 'brood'),
    34: wait(1, 'Middagdutje', 'Dat hooi ligt wel héél lekker. Even de oogjes dicht... Sla 1 beurt over.', 'slaap'),
    52: wait(1, 'Selfiemoment', 'Je ziet jezelf in een plas en kunt niet stoppen met poseren. Sla 1 beurt over.', 'spiegel'),
    19: wait(2, 'Ganzenherberg', 'Zes kussens van eigen dons en ontbijt op bed. Je checkt niet meer uit. Sla 2 beurten over.', 'bed'),
    42: wait(2, 'Vast in de modder', 'SHLOMP. Beide zwemvliezen muurvast. Sla 2 beurten over.', 'modder'),

    8: hop(3, 'Trampoline!', 'Boing! Je stuitert 3 vakken vooruit.', 'trampoline'),
    9: hop(4, 'Rugwind', 'Een frisse bries blaast je 4 vakken vooruit.', 'wind'),
    25: hop(4, 'Rugwind', 'Vleugels wijd en de wind doet de rest: 4 vakken vooruit.', 'wind'),
    47: hop(4, 'Skateboard', 'Iemand liet zijn skateboard liggen. Wieee! 4 vakken vooruit.', 'skateboard'),
    16: hop(-3, 'Bananenschil', 'Wie gooit dat nou op het bord? Je glijdt 3 vakken achteruit.', 'banaan'),
    38: hop(-3, 'Boze boer', '"Van mijn sla af!" Je vlucht 3 vakken achteruit.', 'boer'),
    57: hop(-2, 'Niesbui', 'HA-TSJOE! Je blaast jezelf 2 vakken achteruit.', 'nies'),
    66: hop(-4, 'Sok vergeten', 'Je hebt je linkersok laten liggen. 4 vakken terug om hem te halen.', 'sok'),

    49: { type: 'wervelwind', to: 0, title: 'Wervelwind!', text: 'Een Hollandse herfststorm pakt je op, draait je dertig keer rond en zet je doodleuk weer bij de start.' },
    60: { type: 'kanon', to: 30, title: 'Circus Kanon', text: 'De circusdirecteur zoekt een vrijwilliger. Jij stak per ongeluk je vleugel op... terug naar vak 30!' },
  },
};
