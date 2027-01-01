// Spelersinstellingen en uiterlijk van de ganzen
export const PLAYERS = { min: 2, max: 8, start: 2 };
export const COLORS = [
  { label: 'Lichtblauw', value: '#4fcbf2' }, { label: 'Rood', value: '#e0433a' }, { label: 'Groen', value: '#2fa84f' },
  { label: 'Oranje', value: '#ee7d2b' }, { label: 'Blauw', value: '#2f7fd8' }, { label: 'Paars', value: '#8b55c7' },
  { label: 'Geel', value: '#d7ac12' }, { label: 'Turquoise', value: '#1fb2a6' }, { label: 'Roze', value: '#ec6fa8' },
  { label: 'Bruin', value: '#8a5230' }, { label: 'Wit', value: '#bdbdbd' },
];
export const OPTIONS = {
  feather: ['#ffffff', '#f3ead7', '#c9ccd4', '#a98a6a', '#7d6450', '#4a4754', '#ffd966', '#ffc2d6'],
  beak: ['#ff9f1c', '#ffcf33', '#ff6b4a', '#f58fb0', '#3b3440'],
  hat: [['none', 'Geen'], ['cap', 'Pet'], ['crown', 'Kroon'], ['party', 'Feesthoed'], ['straw', 'Strohoed'], ['top', 'Hoge hoed'], ['bow', 'Strik']],
  glasses: [['none', 'Geen'], ['glasses', 'Bril'], ['sun', 'Zonnebril'], ['monocle', 'Monocle']],
  neck: [['scarf', 'Sjaal'], ['bowtie', 'Vlinderdas'], ['chain', 'Ketting'], ['none', 'Niets']],
};
export const PRESETS = [
  ['Gijs', '#ffffff', '#ff9f1c', 'none', 'none', 'scarf'],
  ['Gerda', '#f3ead7', '#ff6b4a', 'bow', 'glasses', 'chain'],
  ['Guus', '#c9ccd4', '#ffcf33', 'cap', 'none', 'scarf'],
  ['Truus', '#a98a6a', '#ff9f1c', 'straw', 'sun', 'scarf'],
  ['Koos', '#4a4754', '#ff9f1c', 'top', 'monocle', 'bowtie'],
  ['Bep', '#ffd966', '#ff6b4a', 'party', 'none', 'scarf'],
  ['Greet', '#ffc2d6', '#ffcf33', 'crown', 'none', 'chain'],
  ['Henk', '#7d6450', '#ffcf33', 'none', 'sun', 'bowtie'],
].map(([label, feather, beak, hat, glasses, neck]) => ({ label, look: { feather, beak, hat, glasses, neck } }));
