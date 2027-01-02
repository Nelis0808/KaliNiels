// =================================================================
// GANZENBORD — SPELREGELS (puur, zonder scherm)
// -----------------------------------------------------------------
// playRoll() werkt de toestand bij en geeft gebeurtenissen terug die
// het scherm één voor één afspeelt. "who" = om welke gans het gaat.
//   move   { who, path, from, to, roll, momentum }
//   tile   { who, pos, tile }           (speciaal vak geraakt)
//   jump   { who, kind, from, to }      (verplaatsing)
//   status { who, skip, feather, well } note { who, text }
//   egg    { pos, on }  fox { pos }     event { title, text, art }
//   finish { who, rank }  again { who }
// =================================================================

export function createState(mode, setups) {
  return {
    modeId: mode.id, lastTile: mode.lastTile, home: [], current: 0, turn: 1, order: [], finished: false,
    eggs: [], fox: null, lastRound: 1,
    players: setups.map((s, i) => ({ ...s, id: i, pos: 0, skip: 0, well: 0, feather: false, doubles: 0, rank: 0,
      stats: { throws: 0, sixes: 0, setbacks: 0, waited: 0, geese: 0 } })),
  };
}

export const currentPlayer = (state) => state.players[state.current];
const rand = (rng, n) => Math.floor(rng() * n);
const active = (state, not) => state.players.filter((p) => !p.rank && p !== not);

/** Loop n vakken. Voorbij het eindvak kaats je terug. */
function walkPath(mode, from, n, dir) {
  const path = [];
  let pos = from;
  let d = dir;
  for (let i = 0; i < n; i += 1) {
    if (pos + d > mode.lastTile) d = -1;
    if (pos + d < 0) break;
    pos += d;
    path.push(pos);
  }
  return { path, pos, dir: d };
}

/** Waar kom je uit met deze waarde? (voor de keuzeknoppen) */
export const preview = (mode, pos, n) => walkPath(mode, pos, n, 1).pos;

/** Staat deze gans duidelijk achteraan? Dan krijgt hij een inhaaldobbelsteen. */
export function catchUp(mode, state, p) {
  if (!mode.catchUp) return false;
  const others = active(state, p);
  return others.length > 0 && others.every((o) => o.pos > p.pos) && Math.max(...others.map((o) => o.pos)) - p.pos >= mode.catchUp;
}

const status = (events, p) => events.push({ type: 'status', who: p.id, skip: p.skip, feather: p.feather, well: p.well, kind: p.waitKind });

/** Een veer vangt één keer pech op. */
function shielded(events, p) {
  if (!p.feather) return false;
  p.feather = false;
  status(events, p);
  events.push({ type: 'note', who: p.id, text: 'De Gouden Veer beschermt me!' });
  return true;
}

/** Verplaats een gans zonder het vak waar hij landt te activeren. */
export function shift(mode, events, p, to, kind, art) {
  const target = Math.max(0, Math.min(mode.lastTile - 1, to));
  if (target === p.pos) return;
  const from = p.pos;
  p.pos = target;
  if (target < from) p.stats.setbacks += 1;
  if (p.well) { p.well = 0; status(events, p); }
  events.push({ type: 'jump', who: p.id, kind, art, from, to: target });
}

function setSkip(events, p, turns, kind) { p.waitKind = kind; p.skip = turns; status(events, p); events.push({ type: 'wait', who: p.id, turns }); }

// ---- mandje met verrassingen ----------------------------------------
const BASKET = [
  ['Raketbrood! 10 vakken vooruit.', (c) => c.move(c.player.pos + 10, 'balloon')],
  ['Lekke zwemband. 10 vakken terug.', (c) => { if (!shielded(c.events, c.player)) c.move(c.player.pos - 10, 'storm'); }],
  ['Een extra worp!', (c) => { c.extra = true; }],
  ['Buikpijn van het brood. Sla 1 beurt over.', (c) => setSkip(c.events, c.player, 1, 'buik')],
  ['Er zit een Gouden Veer in!', (c) => { c.player.feather = true; status(c.events, c.player); }],
];

export const UFO = { min: 24, max: 120 };

// Nieuw vaktype? Voeg hier een regel toe. Geef ook TILE_STYLE (board-view.js) een kleur.
export const EFFECTS = {
  hok() {},
  // lopen tot het vak vóór het resort; daar volgt dezelfde duik als bij een gewone finish
  finish(c) { c.step(c.tile.to - 1 - c.player.pos, 1, false); c.player.pos = c.tile.to; },
  gans(c) { const e = c.dir < 0 && c.events.filter((x) => x.type === 'tile').pop(); if (e) e.tile = { ...e.tile, bad: true, title: 'Gans in je nek!', text: 'Oei… je loopt achteruit, dus je gaat nog een keer je worp terug.' }; c.player.stats.geese += 1; c.step(c.roll, c.dir, true); },
  wacht(c) { setSkip(c.events, c.player, c.tile.turns, c.tile.art); },
  tegenwind(c) { c.step(c.roll, -1, true); }, // loop je worp terug
  vooruit(c) { c.jump(c.player.pos + c.tile.steps); },
  achteruit(c) { c.jump(c.player.pos + c.tile.steps); },
  vos(c) { if (!shielded(c.events, c.player)) c.jump(c.tile.to); },
  wervelwind(c) { if (!shielded(c.events, c.player)) c.jump(c.tile.to); },
  kanon(c) { if (!shielded(c.events, c.player)) c.jump(c.tile.to); },
  // ladders en vijvers activeren het doelvak niet, anders blijf je eeuwig heen en weer gaan
  ladder(c) { c.move(c.tile.to, 'ladder'); },
  vijver(c) {
    // hooguit twee vijvers verderop of terug
    const ponds = Object.keys(c.mode.tiles).map(Number).filter((n) => c.mode.tiles[n].type === 'vijver').sort((a, b) => a - b);
    const here = ponds.indexOf(c.player.pos);
    const near = ponds.filter((_, k) => k !== here && Math.abs(k - here) <= 2);
    c.move(near[rand(c.rng, near.length)], 'vijver');
  },
  ufo(c) {
    // de ufo zet je neer tussen vak 24 en vak 120 (beide inclusief), nooit op je eigen vak
    const spots = Array.from({ length: UFO.max - UFO.min + 1 }, (_, i) => UFO.min + i).filter((n) => n !== c.player.pos);
    c.move(spots[rand(c.rng, spots.length)], 'ufo');
  },
  ballon(c) { c.move(c.player.pos + c.tile.steps, 'balloon'); },
  magneet(c) {
    const ahead = active(c.state, c.player).filter((o) => o.pos > c.player.pos).sort((a, b) => a.pos - b.pos)[0];
    if (!ahead) c.events.push({ type: 'note', who: c.player.id, text: 'Niemand om aan te trekken...' });
    else if (!shielded(c.events, ahead)) shift(c.mode, c.events, ahead, c.player.pos, 'magneet');
  },
  ei(c) {
    if (c.state.eggs.some((e) => e.pos === c.player.pos)) return;
    c.state.eggs.push({ pos: c.player.pos, owner: c.player.id });
    c.events.push({ type: 'egg', who: c.player.id, pos: c.player.pos, on: true });
  },
  veer(c) { c.player.feather = true; status(c.events, c.player); },
  mandje(c) {
    const [text, run] = BASKET[rand(c.rng, BASKET.length)];
    c.events.push({ type: 'note', who: c.player.id, text, card: true });
    run(c);
  },
  put(c) { c.player.waitKind = 'put'; c.player.well = 3; status(c.events, c.player); },
};

function context(mode, state, player, roll, rng) {
  const events = [];
  let guard = 0;
  const c = {
    mode, state, player, roll, rng, events, dir: 1, tile: null, extra: false,
    step(n, dir, momentum) {
      const from = player.pos;
      const r = walkPath(mode, from, n, dir);
      player.pos = r.pos;
      c.dir = r.dir;
      events.push({ type: 'move', who: player.id, from, to: r.pos, path: r.path, roll: n, momentum });
      rescue(r.path);
      land();
    },
    jump(to) { // sprong waarna het doelvak wél telt
      const tile = c.tile;
      shift(mode, events, player, to, tile.type, tile.art);
      land();
    },
    move(to, kind) { shift(mode, events, player, to, kind); },
  };
  /** Wie langs een gans in de put komt, trekt hem eruit. */
  function rescue(path) {
    active(state, player).filter((o) => o.well && path.includes(o.pos)).forEach((o) => {
      o.well = 0;
      status(events, o);
      events.push({ type: 'note', who: o.id, text: 'Gered! Dank je wel!' });
    });
  }
  function land() {
    const tile = mode.tiles[player.pos];
    if (!tile || (guard += 1) > 30) return;
    c.tile = tile;
    events.push({ type: 'tile', who: player.id, pos: player.pos, tile });
    EFFECTS[tile.type]?.(c);
  }
  c.land = land;
  return c;
}

/** Vossenvoer van anderen: 5 vakken extra per keer. */
const foxPenalty = (mode, state, p) => mode.fox.penalty + 5 * (state.foxBoost || []).filter((k) => k !== (p.team || `p${p.id}`)).length;

/** Eitjes en botsingen op het vak waar je eindigt. */
function aftermath(c, startPos) {
  const { mode, state, player, events } = c;
  if (player.rank || player.pos === mode.lastTile || !player.pos) return;
  if (mode.fox && player.pos === state.fox && player.pos !== startPos) {
    events.push({ type: 'note', who: player.id, text: 'DE VOS! WEGWEZEN!' });
    if (!shielded(events, player)) shift(mode, events, player, player.pos - foxPenalty(mode, state, player), 'vos');
  }
  const egg = (state.eggs ||= []).findIndex((e) => e.pos === player.pos && e.owner !== player.id && !(player.team && state.players[e.owner]?.team === player.team));
  if (egg >= 0) {
    state.eggs.splice(egg, 1);
    events.push({ type: 'egg', who: player.id, pos: player.pos, on: false });
    if (!shielded(events, player)) setSkip(events, player, Math.max(1, player.skip), 'ei');
  }
  if (!mode.bump || player.pos === startPos) return;
  // Botsen: wie er al staat schuift 10 terug. Staat daar weer een gans, dan schuift die ook 10 terug, enzovoort.
  let at = player.pos;
  let arriving = [player];
  while (at > 0) {
    const sitting = active(state).filter((o) => o.pos === at && !arriving.includes(o));
    if (!sitting.length) return;
    const dest = Math.max(0, at - 10);
    events.push({ type: 'note', who: arriving[0].id, text: 'BOTS! Opzij!' });
    arriving = sitting.filter((o) => !shielded(events, o));
    if (!arriving.length) return;
    arriving.forEach((o) => shift(mode, events, o, dest, 'bots'));
    at = dest;
  }
}

/** Na een finish wisselen de speciale vakken van plek; vijvers en ladders blijven. */
export function reshuffle(mode, state, events, rng) {
  const spots = Object.keys(mode.tiles).map(Number).filter((n) => !['vijver', 'ladder'].includes(mode.tiles[n].type) && !mode.tiles[n].vast);
  // paren één voor één ruilen; een ruil die een spelregel breekt gaat niet door
  const tiles = { ...mode.tiles };
  for (let k = 0; k < 400; k += 1) {
    const a = spots[rand(rng, spots.length)]; const b = spots[rand(rng, spots.length)];
    [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
    if (validateMode({ ...mode, tiles }).length) [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
  }
  const changed = spots.filter((n) => tiles[n] !== mode.tiles[n]);
  Object.assign(mode.tiles, tiles);
  state.tiles = mode.tiles;
  events.push({ type: 'shuffle', changed });
}

/**
 * value = aantal stappen; dice = alle gegooide ogen (voor dubbel / zes).
 */
export function playRoll(mode, state, value, dice = [value], rng = Math.random) {
  const player = currentPlayer(state);
  const c = context(mode, state, player, value, rng);
  const { events } = c;
  const startPos = player.pos;
  // nog een keer: een 6 (Standaard) of samen 11 of hoger met de twee gewone stenen (Hectisch)
  const high = Boolean(mode.bonusAt) && dice[0] + dice[1] >= mode.bonusAt;
  const again = high || value === mode.bonusRoll;
  player.stats.throws += 1;
  if (again) player.stats.sixes += 1;

  const wallet = player.team || `p${player.id}`;
  (state.money ||= {})[wallet] = (state.money[wallet] || 0) + coins(dice);
  if (player.team) (state.teamTurns ||= {})[player.team] = (state.teamTurns[player.team] || 0) + 1;
  state.bag ||= {};
  c.step(value, 1, false);
  aftermath(c, startPos);

  if (player.pos === mode.lastTile) {
    state.order.push(player.id);
    player.rank = state.order.length;
    events.push({ type: 'finish', who: player.id, rank: player.rank });
    if (!state.firstWins && !teamDone(state) && state.order.length < state.players.length) reshuffle(mode, state, events, rng);
  }
  if (player.team && settle(state) && !teamDone(state) && !events.some((e) => e.type === 'shuffle')) reshuffle(mode, state, events, rng);
  const bonus = (c.extra || again) && !state.home.includes(player.team);
  // in een team met meer ganzen is de extra worp met 1 steen
  state.oneDie = bonus && player.team && members(state, player.team).length > 1 ? player.id : null;
  if (state.order.length === state.players.length || teamDone(state) || (state.firstWins && !player.team && state.order.length)) state.finished = true;
  else if (bonus && !player.rank && !player.skip && !player.well) events.push({ type: 'again', who: player.id });
  else advance(mode, state, events, rng);
  return events;
}

export function coins(dice) {
  const same = Math.max(...dice.map((v) => dice.filter((o) => o === v).length));
  return same >= 3 ? 15 : same === 2 ? 10 : dice.reduce((s, v) => s + (v >= 4 ? 3 : 1), 0);
}
// TEAMKLASSEMENT: de vakken van alle ganzen van een team tellen samen. Elk team heeft een doel
// (in bordlengtes, per teamgrootte, geijkt met simulaties) en het eerste team op zijn doel wint.
export const GOALS = { lang: { 1: 1, 2: 1.65, 3: 1.85 }, kort: { 1: 1, 2: 1.4, 3: 1.6 } };
const members = (state, team) => state.players.filter((p) => p.team === team);
export const teamScore = (state, team) => members(state, team).reduce((s, p) => s + p.pos, 0);
export const teamGoal = (state, team) => Math.round(state.lastTile * (state.goals || GOALS[state.lastTile > 100 ? 'lang' : 'kort'])[members(state, team).length]);
const teamsOf = (state) => [...new Set(state.players.map((p) => p.team).filter(Boolean))];
export const teamDone = (state) => Boolean(state.home?.length) && (state.firstWins || state.home.length >= teamsOf(state).length - 1);
/** Zet teams die hun doel halen op de lijst; geeft true als er een bij kwam. */
export function settle(state) {
  const fresh = teamsOf(state).filter((t) => !state.home.includes(t) && teamScore(state, t) >= teamGoal(state, t));
  fresh.sort((x, y) => teamScore(state, y) / teamGoal(state, y) - teamScore(state, x) / teamGoal(state, x));
  state.home.push(...fresh);
  return fresh.length > 0;
}
/** Eindstand: eerst wie zijn doel haalde (op volgorde), daarna het grootste deel van het doel. */
export const standings = (state) => teamsOf(state).sort((x, y) => {
  const i = (t) => (state.home.includes(t) ? state.home.indexOf(t) : 99);
  return i(x) - i(y) || teamScore(state, y) / teamGoal(state, y) - teamScore(state, x) / teamGoal(state, x);
});

export function nextPlayer(state, events = []) {
  const now = state.players[state.current];
  if (now.team) {
    const teams = [...new Set(state.players.map((p) => p.team))];
    (state.last ||= {})[now.team] = now.id;
    const at = teams.indexOf(now.team);
    for (let i = 1; i <= teams.length; i += 1) {
      const team = teams[(at + i) % teams.length];
      const members = state.players.filter((p) => p.team === team);
      const from = members.findIndex((p) => p.id === state.last[team]);
      const queue = members.map((_, k) => members[(from + 1 + k) % members.length]).filter((p) => !p.rank && !state.home.includes(team));
      // wie niet kan, wordt overgeslagen voor de volgende ploeggenoot
      let next = queue.find((p) => !p.skip && !p.well);
      if (next) {
        queue.slice(0, queue.indexOf(next)).filter((p) => p.skip).forEach((p) => {
          p.skip -= 1;
          p.stats.waited += 1;
          events.push({ type: 'status', who: p.id, skip: p.skip, feather: p.feather, well: p.well, kind: p.waitKind });
        });
      } else next = queue[0];
      if (next) {
        if ((at + i) >= teams.length) state.turn += 1;
        state.current = next.id;
        return;
      }
    }
    return;
  }
  const n = state.players.length;
  for (let i = 1; i <= n; i += 1) {
    const idx = (state.current + i) % n;
    if (!state.players[idx].rank) {
      if (idx <= state.current) state.turn += 1;
      state.current = idx;
      return;
    }
  }
}

/** Volgende speler; aan het begin van een ronde loopt de vos en komen er gebeurtenissen. */
function advance(mode, state, events, rng) {
  // een gans die in zijn eentje een team vormt wacht hooguit 1 beurt
  state.players.filter((p) => p.team && members(state, p.team).length === 1 && (p.well || p.skip > 1)).forEach((p) => {
    p.well = 0; p.skip = 1;
    status(events, p);
  });
  if (state.players[0].team) { settle(state); if (teamDone(state)) { state.finished = true; return; } }
  nextPlayer(state, events);
  if (state.turn === state.lastRound) return;
  state.lastRound = state.turn;
  if (mode.fox && state.turn > 3 && state.fox === null) {
    state.fox = mode.fox.start;
    events.push({ type: 'fox', pos: state.fox });
  } else if (mode.fox && state.fox !== null) {
    const from = state.fox;
    let to = from + 4 + rand(rng, 7);
    if (to > mode.lastTile - 8) to = mode.fox.start;
    state.fox = to;
    events.push({ type: 'fox', pos: to });
    active(state).filter((p) => p.pos > Math.min(from, to - 10) && p.pos >= from && p.pos <= to).forEach((p) => {
      events.push({ type: 'note', who: p.id, text: 'DE VOS! WEGWEZEN!' });
      if (!shielded(events, p)) shift(mode, events, p, p.pos - foxPenalty(mode, state, p), 'vos');
    });
  }
  if (mode.events && (state.turn - 1) % mode.events.every === 0) {
    const ev = mode.events.list[rand(rng, mode.events.list.length)];
    events.push({ type: 'event', title: ev.title, text: ev.text, art: ev.art });
    const all = active(state);
    if (ev.shift) all.forEach((p) => { if (ev.shift > 0 || !shielded(events, p)) shift(mode, events, p, p.pos ? p.pos + ev.shift : 0, ev.shift > 0 ? 'balloon' : 'storm'); });
    if (ev.eggs) {
      for (let k = 0; k < ev.eggs; k += 1) {
        const pos = 10 + rand(rng, mode.lastTile - 20);
        if (mode.tiles[pos] || state.eggs.some((e) => e.pos === pos)) continue;
        state.eggs.push({ pos, owner: -1 });
        events.push({ type: 'egg', pos, on: true });
      }
    }
  }
}

/** Speler moet wachten (of zit in de put): tel één beurt af en ga door. */
export function skipTurn(mode, state, rng = Math.random) {
  const p = currentPlayer(state);
  const events = [];
  if (p.well) p.well -= 1; else p.skip -= 1;
  p.stats.waited += 1;
  status(events, p);
  advance(mode, state, events, rng);
  return events;
}

/** Controle op de ontwerpregels van een modus; geeft een lijst problemen terug. */
export function validateMode(mode) {
  const problems = [];
  Object.entries(mode.tiles).forEach(([k, t]) => {
    const pos = Number(k);
    if (!EFFECTS[t.type]) problems.push(`vak ${pos}: onbekend type ${t.type}`);
    if (t.type === 'vooruit' || t.type === 'achteruit') {
      const to = pos + t.steps;
      if (Math.abs(t.steps) < 2 || Math.abs(t.steps) > 4) problems.push(`vak ${pos}: sprong moet 2 t/m 4 zijn`);
      if (mode.tiles[to] || to <= 0 || to >= mode.lastTile) problems.push(`vak ${pos}: sprong komt uit op verboden vak ${to}`);
    }
    if (t.type === 'ladder' && mode.tiles[t.to]?.to !== pos) problems.push(`vak ${pos}: ladder is niet tweezijdig`);
    if (t.type === 'kanon' && mode.tiles[t.to]) problems.push(`vak ${pos}: kanon schiet op een speciaal vak`);
  });
  return problems;
}
