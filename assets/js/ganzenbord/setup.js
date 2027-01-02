// =================================================================
// GANZENBORD — GANZEN AANMAKEN (startscherm), 2 t/m 8 spelers
// =================================================================
import { escapeHtml } from '../modules/utils.js';
import { PLAYERS, COLORS, OPTIONS, PRESETS } from './config.js';
import { gooseSvg } from './art.js';
import { icon } from './icons.js';
import { MODES } from './modes/index.js';

export function createSetup({ root, hasSave, onStart, onResume, prefs, onPref }) {
  const make = (i, color, preset) => ({ name: `Speler ${i + 1}`, color, preset, look: { ...PRESETS[preset].look } });
  let players = Array.from({ length: PLAYERS.start }, (_, i) => make(i, COLORS[i].value, i));
  let modeId = 'standaard';
  let teamPlay = false;
  const info = Object.fromEntries(['A', 'B', 'C', 'D'].map((t, k) => [t, { name: `Team ${t}`, color: COLORS[k].value }]));
  const teamError = () => {
    if (!teamPlay) return '';
    const sizes = {};
    players.forEach((p, i) => { const t = p.team || `solo${i}`; sizes[t] = (sizes[t] || 0) + 1; });
    const n = Object.values(sizes);
    if (n.some((s) => s > 3)) return 'Een team heeft hooguit 3 ganzen.';
    if (!n.some((s) => s > 1)) return 'Maak minstens 1 team van 2 of 3 ganzen.';
    return n.length < 2 ? 'Er zijn minstens 2 teams nodig.' : '';
  };

  const swatches = (list, current, act, i, taken = new Set()) => list.map(([value, label]) =>
    `<button type="button" class="gb-swatch" data-act="${act}" data-i="${i}" data-v="${value}" style="--s:${value}" aria-label="${label}" title="${label}" aria-pressed="${current === value}" ${taken.has(value) && current !== value ? 'disabled' : ''}></button>`).join('');
  const chips = (list, current, act, i) => list.map(([id, label]) =>
    `<button type="button" class="gb-chip" data-act="${act}" data-i="${i}" data-v="${id}" aria-pressed="${current === id}">${label}</button>`).join('');

  function render() {
    if (teamPlay) players.forEach((p, k) => { p.team ||= 'ABCD'[k % 4]; });
    const used = new Set(players.map((p) => p.color));
    const open = [...root.querySelectorAll('.gb-customize')].map((d) => d.open);
    root.innerHTML = `
      <div class="gb-options" role="group" aria-label="Spelinstellingen">
        <div class="gb-optgroup" role="group" aria-labelledby="gbOptSettings">
          <span class="gb-optlabel" id="gbOptSettings">Settings:</span>
          <div class="gb-toggles">${[['firstWins', 'Stoppen bij de eerste gans'], ['noStories', 'Geen verhaaltjes'], ['sound', 'Geluid']].map(([k, l]) => `<button type="button" class="gb-toggle" data-act="pref" data-v="${k}" aria-pressed="${Boolean(prefs[k])}">${l}</button>`).join('')}</div>
        </div>
        <div class="gb-optgroup" role="group" aria-labelledby="gbOptMode">
          <span class="gb-optlabel" id="gbOptMode">Gamemode:</span>
          <div class="gb-toggles">${[['', 'Los'], ['1', 'Teams']].map(([v, l]) => `<button type="button" class="gb-toggle" data-act="teams" data-v="${v}" aria-pressed="${teamPlay === Boolean(v)}">${l}</button>`).join('')}</div>
        </div>
      </div>
      <div class="gb-modes" role="radiogroup" aria-label="Spelmodus">
        ${MODES.map((m) => `<button type="button" class="gb-mode" role="radio" data-act="mode" data-v="${m.id}" aria-checked="${m.id === modeId}" ${m.available ? '' : 'disabled'}>${icon({ standaard: 'gansje', hectisch: 'wervelwind', super: 'superstorm' }[m.id] || 'poten', 46)}<b>${m.name}</b><small>${m.description}</small></button>`).join('')}
      </div>
      ${teamPlay ? `<div class="gb-teams">${Object.entries(info).filter(([t]) => players.some((p) => p.team === t)).map(([t, x]) => `<div style="--pc:${x.color}"><input type="text" class="gb-teamname" data-t="${t}" data-default="Team ${t}" value="${escapeHtml(x.name)}" maxlength="16" aria-label="Naam van team ${t}"><span>${players.filter((p) => p.team === t).map((p) => escapeHtml(p.name)).join(', ') || 'nog leeg'}</span></div>`).join('')}</div>` : ''}
      <div class="gb-setup-grid">
        ${players.map((p, i) => `
        <section class="gb-pcard" style="--pc:${teamPlay && p.team ? info[p.team].color : p.color}" aria-label="Speler ${i + 1}">
          <header><span class="gb-num-badge">${i + 1}</span>
            <input type="text" class="gb-name" data-i="${i}" data-default="Speler ${i + 1}" value="${escapeHtml(p.name)}" maxlength="16" aria-label="Naam van speler ${i + 1}">
            ${players.length > (teamPlay ? 3 : PLAYERS.min) ? `<button type="button" class="gb-x" data-act="remove" data-i="${i}" aria-label="Speler ${i + 1} verwijderen">✕</button>` : ''}</header>
          <div class="gb-preview">${gooseSvg(p.look, teamPlay && p.team ? info[p.team].color : p.color, 110)}</div>
          ${teamPlay ? `<p>Team</p><div class="gb-row">${chips([['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D']], p.team || '', 'team', i)}</div>${players.findIndex((q) => q.team === p.team) === i ? `<p>Teamkleur</p><div class="gb-row">${swatches(COLORS.map((c) => [c.value, c.label]), info[p.team].color, 'tcolor', p.team, new Set(Object.values(info).map((o) => o.color)))}</div>` : ''}` : ''}
          <p>Kies je gans</p>
          <div class="gb-presets">${PRESETS.map((g, k) => `<button type="button" class="gb-preset" data-act="preset" data-i="${i}" data-v="${k}" aria-pressed="${p.preset === k}" title="${g.label}" aria-label="${g.label}">${gooseSvg(g.look, p.color, 34)}</button>`).join('')}</div>
          <details class="gb-customize"><summary>Uiterlijk aanpassen</summary>
            <p>Veren</p><div class="gb-row">${swatches(OPTIONS.feather.map((c) => [c, 'Verenkleur']), p.look.feather, 'feather', i)}</div>
            <p>Snavel</p><div class="gb-row">${swatches(OPTIONS.beak.map((c) => [c, 'Snavelkleur']), p.look.beak, 'beak', i)}</div>
            <p>Hoofd</p><div class="gb-row">${chips(OPTIONS.hat, p.look.hat, 'hat', i)}</div>
            <p>Bril</p><div class="gb-row">${chips(OPTIONS.glasses, p.look.glasses, 'glasses', i)}</div>
            <p>Nek</p><div class="gb-row">${chips(OPTIONS.neck, p.look.neck, 'neck', i)}</div>
          </details>
          ${teamPlay && p.team ? '' : `<p>Spelerskleur</p><div class="gb-row">${swatches(COLORS.map((c) => [c.value, c.label]), p.color, 'color', i, used)}</div>`}
        </section>`).join('')}
        ${players.length < PLAYERS.max ? `<button type="button" class="gb-add" data-act="add"><span>+</span><b>${players.length + 1}e gans toevoegen</b></button>` : ''}
      </div>
      <div class="gb-setup-actions">
        <button type="button" class="btn btn-primary" data-act="start" ${teamError() ? 'disabled' : ''}>${teamError() || 'Start Ganzenbord'}</button>
        ${hasSave() ? '<button type="button" class="btn btn-outline" data-act="resume">Doorgaan met opgeslagen spel</button>' : ''}
      </div>
      <details class="gb-rules"><summary>Spelregels in het kort</summary><ul>
        ${MODES.find((m) => m.id === modeId).rules.map((r) => `<li>${r}</li>`).join('')}${teamPlay ? '<li><b>Teamwinst</b>: de vakken van al je ganzen tellen samen op. Het eerste team op zijn doel wint. Grotere teams hebben een hoger doel.</li><li>Een team van 1 heeft altijd een gratis Gouden Veer en wacht hooguit 1 beurt.</li>' : ''}
      </ul></details>`;
    root.querySelectorAll('.gb-customize').forEach((d, k) => { d.open = Boolean(open[k]); });
    fitAdd();
  }

  /** Staat "Gans toevoegen" alleen op een nieuwe rij, dan krijgt hij de hele breedte. */
  function fitAdd() {
    const add = root.querySelector('.gb-add');
    if (!add) return;
    add.classList.remove('is-wide');
    const cards = root.querySelectorAll('.gb-pcard');
    const alone = cards.length && add.offsetTop > cards[cards.length - 1].offsetTop + 10;
    if (alone && players.length === 4) add.classList.add('is-wide'); // alleen de 5e gans
  }
  window.addEventListener('resize', fitAdd);

  root.onchange = (e) => { const { t } = e.target.dataset; if (t) { info[t].name = info[t].name.trim() || `Team ${t}`; render(); } };
  root.oninput = (e) => { if (e.target.dataset.t) info[e.target.dataset.t].name = e.target.value; if (e.target.classList.contains('gb-name')) players[e.target.dataset.i].name = e.target.value; };
  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const { act, v } = b.dataset;
    const p = players[b.dataset.i];
    if (act === 'teams') {
      teamPlay = Boolean(v);
      while (teamPlay && players.length < 3) {
        const color = COLORS.find((c) => !players.some((q) => q.color === c.value)).value;
        players.push(make(players.length, color, players.length));
      }
    } else if (act === 'team') p.team = v;
    else if (act === 'tcolor') info[b.dataset.i].color = v;
    else if (act === 'add' && players.length < PLAYERS.max) {
      const color = COLORS.find((c) => !players.some((q) => q.color === c.value)).value;
      const preset = PRESETS.findIndex((_, k) => !players.some((q) => q.preset === k));
      players.push(make(players.length, color, Math.max(0, preset)));
    } else if (act === 'remove') {
      // standaardnamen ("Speler 3") schuiven mee; zelfgekozen namen blijven
      const gone = Number(b.dataset.i);
      players.splice(gone, 1);
      players.slice(gone).forEach((q, k) => { if (q.name === `Speler ${gone + k + 2}`) q.name = `Speler ${gone + k + 1}`; });
    }
    else if (act === 'preset') { p.preset = Number(v); p.look = { ...PRESETS[v].look }; }
    else if (act in OPTIONS) { p.look[act] = v; p.preset = -1; }
    else if (act === 'color') p.color = v;
    else if (act === 'pref') onPref(v);
    else if (act === 'mode') modeId = v;
    else if (act === 'resume') { onResume(); return; }
    else if (act === 'start') {
      if (teamError()) return;
      onStart(modeId, players.map((q, i) => ({ team: teamPlay ? q.team : '', name: q.name.trim() || `Speler ${i + 1}`, teamName: teamPlay ? info[q.team].name.trim() || `Team ${q.team}` : '', color: (teamPlay && info[q.team]?.color) || q.color, look: { ...q.look } })));
      return;
    } else return;
    render();
  };

  render();
  return { render };
}
