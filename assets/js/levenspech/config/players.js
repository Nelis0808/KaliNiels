// =================================================================
// LEVENSPECH — SPELERSINSTELLINGEN (standaardwaarden + uiterlijk)
// =================================================================
export const playerDefaults = {
  maxPlayers: 4,
  minPlayers: 2, // Levenspech is een spel voor minstens twee spelers: alleen spelen kan niet
  startPlayers: 2,
  startVehicle: 'mini', // het enige voertuig bij de start (zie vehicles.js)
  names: ['Speler 1', 'Speler 2', 'Speler 3', 'Speler 4'],
  // Spelerskleuren (kleur van token, rand en kleding)
  // De volgorde is ook de volgorde in het keuzemenu én de standaardkleur per speler
  // (speler 1 = eerste kleur, speler 2 = tweede, ...). Lichtblauw staat voorop; het oorspronkelijke blauw is de 5e keuze.
  colors: [
    { id: 'lightblue', label: 'Lichtblauw', value: '#4fcbf2' },
    { id: 'red', label: 'Rood', value: '#e0433a' },
    { id: 'green', label: 'Groen', value: '#2fa84f' },
    { id: 'orange', label: 'Oranje', value: '#ee7d2b' },
    { id: 'blue', label: 'Blauw', value: '#2f7fd8' },
    { id: 'purple', label: 'Paars', value: '#8b55c7' },
    { id: 'yellow', label: 'Geel', value: '#d7ac12' },
    { id: 'teal', label: 'Turquoise', value: '#1fb2a6' },
    { id: 'pink', label: 'Roze', value: '#ec6fa8' },
    { id: 'brown', label: 'Bruin', value: '#8a5230' },   // donker en rossig-bruin: goed te onderscheiden van oranje
    { id: 'white', label: 'Wit', value: '#bdbdbd' },
  ],
};

// Uiterlijk-opties voor de karakters (speler, partner, kinderen)
export const appearanceOptions = {
  skins: ['#fbe0c8', '#f4d3a4', '#f1c27d', '#d9a066', '#b87a4b', '#8d5524', '#5c3a1e'],
  hairColors: ['#14100e', '#2b1b10', '#5a3a1d', '#a0652b', '#d9b45a', '#c8482b', '#8f8f8f', '#3b5bdb', '#e24e9f'],
  hairStyles: [
    { id: 'short', label: 'Kort' }, { id: 'long', label: 'Lang' }, { id: 'curly', label: 'Krullen' },
    { id: 'bun', label: 'Knotje' }, { id: 'mohawk', label: 'Hanenkam' }, { id: 'bald', label: 'Kaal' },
  ],
  accessories: [
    { id: 'none', label: 'Geen' }, { id: 'glasses', label: 'Bril' }, { id: 'sunglasses', label: 'Zonnebril' },
    { id: 'cap', label: 'Pet' }, { id: 'crown', label: 'Kroon' }, { id: 'headband', label: 'Haarband' },
  ],
};

// Kant-en-klare karakters om uit te kiezen bij het aanmaken van een speler (9 stuks).
// De volgorde is ook de standaard: speler 1 = het 1e karakter, speler 2 = het 2e, enzovoort.
// gender ('f' of 'm') bepaalt welke afbeelding bij carrières hoort (female_… of male_…, zie config/images.js).
export const avatarPresets = [
  { id: 'kalina', gender: 'f', label: 'Kalina', skin: '#f4d3a4', hair: '#14100e', hairStyle: 'long',   accessory: 'none' },
  { id: 'niels',  gender: 'm', label: 'Niels',  skin: '#f1c27d', hair: '#5a3a1d', hairStyle: 'short',  accessory: 'none' },
  { id: 'gert',   gender: 'm', label: 'Gert',   skin: '#b87a4b', hair: '#2b1b10', hairStyle: 'curly',  accessory: 'glasses' },
  { id: 'mila',   gender: 'f', label: 'Mila',   skin: '#d9a066', hair: '#c8482b', hairStyle: 'bun',    accessory: 'none' },
  { id: 'marco',  gender: 'm', label: 'Marco',  skin: '#8d5524', hair: '#2b1b10', hairStyle: 'mohawk', accessory: 'sunglasses' },
  { id: 'jip',    gender: 'm', label: 'Jip',    skin: '#f1c27d', hair: '#3b5bdb', hairStyle: 'short',  accessory: 'glasses' },
  { id: 'bram',   gender: 'm', label: 'Bram',   skin: '#f1c27d', hair: '#8f8f8f', hairStyle: 'bald',   accessory: 'cap' },
  { id: 'sara',   gender: 'f', label: 'Sara',   skin: '#5c3a1e', hair: '#2b1b10', hairStyle: 'curly',  accessory: 'crown' },
  { id: 'eva',    gender: 'f', label: 'Eva',    skin: '#d9a066', hair: '#e24e9f', hairStyle: 'long',   accessory: 'sunglasses' },
];

// Partners waaruit gekozen kan worden: er worden steeds evenveel vrouwen als mannen getoond (gender: 'f' of 'm').
export const partnerPresets = [
  { id: 'p-emma',  gender: 'f', name: 'Emma',  skin: '#fbe0c8', hair: '#a0652b', hairStyle: 'long',   accessory: 'none',       tagline: 'Dol op wandelen en slechte films.' },
  { id: 'p-julia', gender: 'f', name: 'Julia', skin: '#b87a4b', hair: '#2b1b10', hairStyle: 'curly',  accessory: 'none',       tagline: 'Maakt elke maandag leuk.' },
  { id: 'p-sanne', gender: 'f', name: 'Sanne', skin: '#fbe0c8', hair: '#d9b45a', hairStyle: 'bun',    accessory: 'none',       tagline: 'Kookt als een chef, danst als een kip.' },
  { id: 'p-iris',  gender: 'f', name: 'Iris',  skin: '#5c3a1e', hair: '#2b1b10', hairStyle: 'long',   accessory: 'headband',   tagline: 'Lacht om je grappen. Soms uit beleefdheid.' },
  { id: 'p-noor',  gender: 'f', name: 'Noor',  skin: '#d9a066', hair: '#c8482b', hairStyle: 'bun',    accessory: 'glasses',    tagline: 'Plant alles, behalve spontane uitjes.' },
  { id: 'p-daan',  gender: 'm', name: 'Daan',  skin: '#f1c27d', hair: '#5a3a1d', hairStyle: 'short',  accessory: 'glasses',    tagline: 'Kan alles repareren, behalve zijn eigen planning.' },
  { id: 'p-luuk',  gender: 'm', name: 'Luuk',  skin: '#d9a066', hair: '#c8482b', hairStyle: 'short',  accessory: 'cap',        tagline: 'Altijd een plan, zelden een kaartje.' },
  { id: 'p-jesse', gender: 'm', name: 'Jesse', skin: '#8d5524', hair: '#2b1b10', hairStyle: 'mohawk', accessory: 'sunglasses', tagline: 'Rust zelfs op een rommelmarkt.' },
  { id: 'p-mees',  gender: 'm', name: 'Mees',  skin: '#f1c27d', hair: '#8f8f8f', hairStyle: 'bald',   accessory: 'none',       tagline: 'Zorgzaam en erg goed in pannenkoeken.' },
  { id: 'p-ruben', gender: 'm', name: 'Ruben', skin: '#fbe0c8', hair: '#3b5bdb', hairStyle: 'curly',  accessory: 'none',       tagline: 'Speelt gitaar. Meestal dezelfde twee liedjes.' },
];

// Een kindje is een jongetje ('m') of een meisje ('f'): de naam, het kapsel en de kleding passen daarbij.
export const childNamesByGender = {
  m: ['Noah', 'Lucas', 'Sem', 'Daan', 'Max', 'Teun', 'Gijs', 'Milan'],
  f: ['Noa', 'Emily', 'Tess', 'Liv', 'Evi', 'Lynn', 'Sasha', 'Roos'],
};
export const childNames = [...childNamesByGender.m, ...childNamesByGender.f];
