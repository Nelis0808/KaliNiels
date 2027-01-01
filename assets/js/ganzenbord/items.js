// GANZENBORD — ITEMS. Zelf aanpassen: prijs, "vanaf" (0..1, hoe ver de koper minstens is) of een regel toevoegen.
import { INK } from './art.js';
import { shift } from './engine.js';

export const SLOTS = 4;
export const ROWS = [[17, 28], [40, 52], [64, 75], [85, 96], [106, 117], [125, 135], [143, 153], [159, 168]];
export const owner = (p) => p.team || `p${p.id}`;
const rnd = (n) => Math.floor(Math.random() * n);

const svg = (inner) => `<svg viewBox="0 0 40 40" width="40" height="40" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${inner}</svg>`;
const die = (c, t) => svg(`<rect x="5" y="5" width="30" height="30" rx="7" fill="${c}"/><text x="20" y="25" font-size="12" font-weight="800" text-anchor="middle" fill="${INK}" stroke="none">${t}</text>`);
const sym = (c, t) => svg(`<circle cx="20" cy="20" r="16" fill="${c}"/><text x="20" y="27" font-size="20" text-anchor="middle" stroke="none">${t}</text>`);

// soort: die = extra steen, terug = ander achteruit, log, vos, of run(state, speler, doel, mode, events)
export const ITEMS = [
  { id: 'd13', naam: 'Kuikensteen 1-3', prijs: 10, soort: 'die', min: 1, max: 3, art: die('#ffe066', '1-3') },
  { id: 'd16', naam: 'Ganzensteen 1-6', prijs: 16, soort: 'die', min: 1, max: 6, art: die('#fff', '1-6') },
  { id: 'd46', naam: 'Gouden steen 4-6', prijs: 26, vanaf: 0.2, soort: 'die', min: 4, max: 6, art: die('#ffd23f', '4-6') },
  { id: 't13', naam: 'Zuur brood 1-3', prijs: 12, soort: 'terug', min: 1, max: 3, art: die('#c5e8a0', '-3') },
  { id: 't16', naam: 'Rot ei 1-6', prijs: 18, soort: 'terug', min: 1, max: 6, art: die('#ffab91', '-6') },
  { id: 't46', naam: 'Stinkbom 4-6', prijs: 28, vanaf: 0.25, soort: 'terug', min: 4, max: 6, art: die('#d9a3ff', '-4+') },
  { id: 'log', naam: 'Boomstam', prijs: 30, vanaf: 0.1, soort: 'log', art: sym('#b9844f', '🪵') },
  { id: 'vos', naam: 'Vossenvoer: vos +5', prijs: 22, soort: 'vos', art: sym('#ff9f1c', '🦊') },
  { id: 'veer', naam: 'Gouden Veer', prijs: 14, run: (s, p, d, m, ev) => { p.feather = true; ev.push({ type: 'status', who: p.id, skip: p.skip, feather: true, well: p.well, kind: p.waitKind }); }, art: sym('#fff1a8', '🪶') },
  { id: 'brood', naam: 'Turbobrood +8', prijs: 18, run: (s, p, d, m, ev) => shift(m, ev, p, p.pos + 8, 'vooruit', 'wind'), art: sym('#f4d9a6', '🍞') },
  { id: 'slaap', naam: 'Slaapzaad', prijs: 22, doel: true, run: (s, p, d, m, ev) => { d.skip += 1; d.waitKind = 'slaap'; ev.push({ type: 'status', who: d.id, skip: d.skip, feather: d.feather, well: d.well, kind: 'slaap' }); }, art: sym('#c3b1ff', '💤') },
  { id: 'rover', naam: 'Ekster: steel 8 munten', prijs: 6, doel: true, run: (s, p, d) => { const n = Math.min(8, s.money[owner(d)] || 0); s.money[owner(d)] -= n; s.money[owner(p)] += n; }, art: sym('#aee0ff', '🐦') },
  { id: 'wissel', naam: 'Stoelendans', prijs: 45, vanaf: 0.3, doel: true, run: (s, p, d, m, ev) => { const a = p.pos; shift(m, ev, p, d.pos, 'magneet'); shift(m, ev, d, a, 'magneet'); }, art: sym('#8fd8ff', '🔁') },
];
const UITLEG = { een: 'Jouw gans gooit de rest van het potje met 1 steen. Voor altijd!', d13: 'Gooi er een extra steen van 1-3 bij.', d16: 'Gooi er een extra steen van 1-6 bij.', d46: 'Gooi er een extra steen van 4-6 bij.', t13: 'Een ander team gaat 1-3 vakken terug.', t16: 'Een ander team gaat 1-6 vakken terug.', t46: 'Een ander team gaat 4-6 vakken terug.', log: 'Rolt een rij leeg, ook je eigen ganzen.', vos: 'De vos zet andere teams 5 vakken extra terug.', veer: 'Je team vangt één keer pech op.', brood: 'Je hele team loopt 8 vakken vooruit.', slaap: 'Een ander team slaat een beurt over.', rover: 'Steel 8 munten van een ander team.', wissel: 'Ruil van plek met een gans van een ander team.' };
ITEMS.forEach((i) => {
  i.uitleg = UITLEG[i.id] || '';
  const bad = i.doel || ['terug', 'log', 'vos'].includes(i.soort);
  i.art = `<span class="gb-icon">${i.art}<em class="${bad ? 'is-bad' : ''}" title="${bad ? 'Pest anderen' : 'Helpt jezelf'}">${bad ? '✖' : '✚'}</em></span>`;
});
ITEMS.push({ id: 'een', naam: 'Eén steen', prijs: 20, soort: 'een', art: die('#8fd8ff', '1×') });
export const itemById = (id) => ITEMS.find((i) => i.id === id);

/** Willekeurige voorraad; verder op het bord komen de sterkere spullen erbij. */
export function stock(mode, p) {
  const pool = ITEMS.filter((i) => (i.vanaf || 0) <= p.pos / mode.lastTile);
  return Array.from({ length: Math.min(SLOTS, pool.length) }, () => pool.splice(rnd(pool.length), 1)[0]);
}

/** Zet een item in (geen die). Geeft gebeurtenissen voor het scherm terug. */
export function useItem(mode, state, p, item, { target, row, roll } = {}) {
  const ev = [];
  const bag = state.bag[owner(p)];
  bag.splice(bag.indexOf(item.id), 1);
  const mates = (x) => state.players.filter((o) => !o.rank && owner(o) === owner(x));
  if (item.soort === 'terug') mates(target).forEach((t) => shift(mode, ev, t, t.pos - roll, 'achteruit', 'banaan'));
  else if (item.soort === 'vos') (state.foxBoost ||= []).push(owner(p));
  else if (item.soort === 'log') {
    // iedereen in de rij, ook het eigen team; op het eindpunt gebeurt niets
    const moves = state.players.filter((o) => !o.rank && o.pos >= row[0] && o.pos <= row[1]).map((o) => { const from = o.pos; o.pos = row[0] - 1; o.well = 0; o.stats.setbacks += 1; return { who: o.id, from, to: o.pos }; });
    ev.push({ type: 'log', row, moves });
  } else if (item.soort === 'een') (state.single ||= {})[p.id] = true;
  else if (item.id === 'slaap') mates(target).forEach((t) => item.run(state, p, t, mode, ev));
  else if (item.id === 'brood' || item.id === 'veer') mates(p).forEach((o) => item.run(state, o, target, mode, ev));
  else item.run(state, p, target, mode, ev);
  return ev;
}
