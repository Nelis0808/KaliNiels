// =================================================================
// GANZENBORD — HECTISCH
// 169 vakken, twee dobbelstenen (altijd de som), ladders,
// eendenvijvers, ufo's, een rondlopende vos en ronde-gebeurtenissen.
// =================================================================
const t = (type, title, text, extra = {}) => ({ type, title, text, ...extra });
const tiles = {};
const add = (positions, make) => positions.forEach((n) => { tiles[n] = make(n); });

add([5, 12, 23, 36, 45, 54, 68, 81, 92, 104, 116, 131, 144, 152], () => t('gans', 'Gak gak! Ganzenvak', 'Je loopt hetzelfde aantal stappen nog een keer!'));
[[15, 62], [31, 77], [58, 101], [122, 157]].forEach(([a, b]) => {
  tiles[a] = t('ladder', 'Ladder omhoog!', `Klim meteen door naar vak ${b}, een laag dichter bij het resort.`, { to: b });
  tiles[b] = t('ladder', 'Ladder omlaag...', `De ladder werkt twee kanten op. Terug naar vak ${a}.`, { to: a });
});
add([16, 46, 82, 117, 145], () => t('tegenwind', 'Achterstevoren!', 'Je loopt je worp nog een keer, maar dan achteruit!', { art: 'terug' }));
tiles[3] = t('vos', 'Wat een pech!', 'Wat een pech! Je bent net geboren en nu al gepakt door een vos... begin opnieuw op de startlocatie!', { to: 0 });
tiles[49] = t('wervelwind', 'Wervelwind!', 'Een herfststorm draait je rond en zet je weer bij de start.', { to: 0 });
[[60, 30], [137, 90], [166, 120]].forEach(([a, to]) => { tiles[a] = t('kanon', 'Circus Kanon', `In de loop met jou... terug naar vak ${to}!`, { to }); });
add([41, 95, 149], () => t('ufo', 'Ontvoerd!', 'Kleine groene gansjes nemen je mee en zetten je ergens neer. Waar? Geen idee.'));
add([27, 86, 127], () => t('ballon', 'Luchtballon', 'Instappen! Je zweeft 15 vakken vooruit.', { steps: 15 }));
add([20, 48, 73, 96, 118, 141], () => t('vijver', 'Eendenvijver', 'Je duikt onder en komt boven bij een vijver hooguit twee vijvers verder of terug.'));
add([34, 110], () => t('magneet', 'Reuzenmagneet', 'De dichtstbijzijnde gans vóór je wordt naar jouw vak getrokken.'));
add([9, 66, 133], () => t('ei', 'Ei gelegd!', 'Je ei blijft liggen. De volgende andere gans glijdt erover uit.'));
add([18, 71, 125], () => t('veer', 'Gouden Veer', 'Deze veer beschermt je één keer tegen pech.'));
add([7, 25, 47, 64, 84, 108, 135, 161], () => t('mandje', 'Verrassingsmandje', 'Wat zou erin zitten?'));
add([52, 113], () => t('put', 'De put', 'PLONS! Je zit vast tot een gans langs komt, of na 3 beurten.'));
add([29, 98, 159], () => t('wacht', 'Middagdutje', 'Even de oogjes dicht. Sla 1 beurt over.', { turns: 1, art: 'slaap' }));
add([43, 129], () => t('wacht', 'Ganzenherberg', 'Ontbijt op bed. Sla 2 beurten over.', { turns: 2, art: 'bed' }));
[[10, 3], [56, 3], [88, 2], [119, 4]].forEach(([n, steps]) => { tiles[n] = t('vooruit', 'Rugwind', `Fijn! ${steps} vakken vooruit.`, { steps }); });
[[38, -3], [69, -2], [106, -4], [147, -4], [164, -4]].forEach(([n, steps]) => { tiles[n] = t('achteruit', 'Bananenschil', `Oeps, ${-steps} vakken achteruit.`, { steps }); });

tiles[162] = t('finish', 'Rechtstreeks naar de finish!', 'De badmeester tilt je zo het resort in.', { to: 169, art: 'wind', vast: true });

export default {
  id: 'hectisch',
  name: 'Hectisch',
  emoji: '🌪️',
  description: '169 vakken, twee dobbelstenen, ladders, ufo\'s, eieren en een vos op jacht.',
  available: true,
  lastTile: 169,
  dice: 2,
  bonusAt: 11,    // samen 11 of hoger = nog een keer
  bonusRoll: null,
  bump: true,
  catchUp: 30,    // zo ver achter als laatste = extra dobbelsteen
  laps: 4,
  fox: { start: 20, penalty: 10 },
  events: {
    every: 4,
    list: [
      { title: 'Herfststorm!', text: 'Alle ganzen waaien 5 vakken terug.', art: 'wind', shift: -5 },
      { title: 'Broodregen!', text: 'Smullen! Alle ganzen rennen 4 vakken vooruit.', art: 'brood', shift: 4 },
      { title: 'Eierregen', text: 'Overal liggen gladde eieren. Kijk uit!', art: 'ei', eggs: 5 },
    ],
  },
  tiles,
  rules: [
    'Gooi twee dobbelstenen: de <b>som</b> is wat je vooruit moet. Gooi je samen 11 of hoger, dan mag je nog een keer.',
    'Eindig je op een andere gans, dan schuift die <b>10 vakken terug</b>. Staat daar ook een gans, dan schuift die weer 10 terug, enzovoort.',
    '<b>Ladders</b> verbinden twee lagen en werken naar boven én naar beneden.',
    '<b>Zes eendenvijvers</b>: je komt boven bij een vijver hooguit twee vijvers verder of terug.',
    'Ufo\'s, ballonnen, magneten, eieren, mandjes, de put en de Gouden Veer (eenmalige bescherming).',
    'Elke ronde loopt de vos verder. Elke 4 rondes gebeurt er iets geks. Ver achter? Dan krijg je een derde dobbelsteen die meetelt in de som.',
    'Vak 169 moet je precies halen, anders kaats je terug.',
  ],
};
