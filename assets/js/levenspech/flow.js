// =================================================================
// LEVENSPECH — SPELVERLOOP (één beurt, van rad tot einde beurt)
// -----------------------------------------------------------------
// flow.js stuurt de regels uit engine.js aan en vraagt het scherm om
// alles wat een mens moet zien of kiezen. Het scherm is een object
// `io` met deze (async) methodes; de browser-UI (ui.js) en de test-bot
// (tools/levenspech-sim.mjs) implementeren allebei dezelfde `io`:
//
//   io.refresh()                          alles opnieuw tekenen (geld, gezin, bord)
//   io.turnStart(player)                  beurt begint (wacht tot de speler klaar is om te draaien)
//   io.spin(player, {purpose,label})      -> getal 1..wheelMax (het rad)
//   io.step(player, space, {payday,stop}) token loopt naar dit vakje (en toont evt. salaris)
//   io.stepBack(player, spaces)           token loopt terug langs deze vakjes
//   io.notice({player,emoji,title,text,minor})   melding (minor = kort, niet-blokkerend)
//   io.showMoney(player, {title,text,amount,note,emoji})   geldmelding bij een vakje
//   io.showCard(player, card, {amount,note})     Levenswegkaart tonen
//   io.moneyFx(player, delta)             geldanimatie (kleine zwevende bedragen)
//   io.choose({player,kind,title,text,options,allowSkip,multi}) -> id of null (met multi: een lijst met id's, bv. beide verzekeringen)
//   io.scene(name, payload)               animatie: 'wedding' | 'baby' | 'house' | 'vehicle' | 'retire' | 'breakup'
//   io.nameBabies({player,babies,familySize,taken}) -> lijst namen (één per baby); komt VOOR de ooievaar-animatie (optioneel: zonder blijven de voorgestelde namen)
//   io.casino({player,picks,maxStake,wheelMax}) -> { picks:[getallen], stake }   casino-pensioen: kies getallen + inzet
//
// Een keuze-optie is { id, item, label?, sub?, disabled?, reason?, ...extra }; `kind`
// ('career' | 'partner' | 'house' | 'vehicle' | 'investment' | 'fork' | 'opponent' | 'swap' | 'insurance') bepaalt hoe de UI hem tekent.
// ('opponent' = tegenstander in een duel; 'swap' = speler om van beroep mee te ruilen, met zijn beroep, salaris en voordelen.)
// =================================================================

import * as E from './engine.js';

const MAX_CHAIN = 3; // een kaart die je verplaatst naar een vakje met weer zo'n kaart, enz.

/** Speelt de beurt van de huidige speler en geeft de beurt door. Geeft { finished } terug. */
export async function playTurn(game, io) {
  const { env, state } = game;
  const p = E.currentPlayer(state);

  if (p.retired) { E.advanceTurn(env, state); return { finished: state.finished }; }

  if (p.skip > 0) {
    p.skip -= 1;
    await io.notice({ player: p, emoji: '😴', title: 'Beurt overgeslagen', text: `${p.name} slaat deze beurt over.` });
    E.advanceTurn(env, state);
    io.refresh();
    return { finished: state.finished };
  }

  await io.turnStart(p);
  let steps = await spinFor(game, io, p, { purpose: 'move', label: 'Hoeveel vakjes ga je vooruit?' });
  let landed = await moveForward(game, io, p, steps, 0);

  // Na een vakje waar je iets moest kiezen of regelen mag je nog een keer draaien en verder (zie spaceTypes.extraSpin)
  const maxExtra = env.content.gameRules.extraSpin?.max ?? 0;
  for (let extra = 0; extra < maxExtra && landed && !p.retired && wantsExtraSpin(env, landed); extra += 1) {
    await io.notice({ player: p, emoji: '🎲', title: 'Nog een keer draaien!', text: 'Je bent klaar met dit vakje en mag nog een keer draaien en verder.', minor: true, fit: true });
    steps = await spinFor(game, io, p, { purpose: 'move', label: 'Nog een keer: hoeveel vakjes ga je vooruit?' });
    landed = await moveForward(game, io, p, steps, 0);
  }

  E.advanceTurn(env, state);
  io.refresh();
  return { finished: state.finished };
}

function wantsExtraSpin(env, space) {
  return Boolean(env.statics.spaceTypes[space.type]?.extraSpin);
}

/** Loopt vooruit en handelt het vakje af. Geeft het vakje terug waar je uiteindelijk op landde (of null).
 *  Een splitsing is geen echt stopvakje: je stopt even om een route te kiezen, maar de stappen die je nog over had lopen daarna
 *  gewoon door. Je krijgt door een splitsing dus ook geen extra worp. */
async function moveForward(game, io, p, steps, depth) {
  const { env, state } = game;
  let remaining = steps;
  let landed = null;
  while (remaining > 0 && !p.retired) {
    const path = E.walkForward(env, p, remaining);
    if (!path.length) {
      if (!landed) await io.notice({ player: p, emoji: '🏁', title: 'Einde van de weg', text: 'Verder kun je niet.', minor: true });
      break;
    }
    const lastSpace = E.spaceOf(env, path[path.length - 1]);
    const atFork = lastSpace.type === 'fork';
    const carryOn = E.isCarryOn(env, lastSpace); // splitsing of autohandel: de stappen die je nog had lopen daarna door
    for (let i = 0; i < path.length; i += 1) {
      E.applyPath(p, [path[i]]);
      const space = E.spaceOf(env, path[i]);
      const payday = space.type === 'payday' ? E.collectPayday(env, state, p) : null;
      await io.step(p, space, { payday, stop: i === path.length - 1 && path.length < remaining && !atFork });
    }
    remaining -= path.length;
    landed = E.spaceOf(env, p.pos);
    await resolveLanding(game, io, p, landed, depth);
    if (!carryOn) break; // een echt stopvakje (of het einde van je worp): hier houdt het op
  }
  return landed;
}

async function resolveLanding(game, io, p, space, depth) {
  const actions = E.actionsForSpace(game.env, game.state, p, space);
  await runActions(game, io, p, actions, depth);
}

async function runActions(game, io, p, actions, depth) {
  for (const a of actions) {
    if (p.retired) return;
    // eslint-disable-next-line no-await-in-loop
    await runAction(game, io, p, a, depth);
  }
}

/** Draait aan het rad. Behalve in een duel krijgt de eigenaar van het gedraaide cijfer zijn uitbetaling. */
async function spinFor(game, io, p, opts) {
  const { env, state } = game;
  const v = await io.spin(p, opts);
  if (opts.purpose !== 'duel') {
    const hit = E.numberPayout(env, state, v);
    if (hit) {
      io.refresh();
      await io.notice({ player: hit.owner, emoji: '🔢', title: `Cijfer ${v}!`, text: `${hit.owner.name} krijgt ${eur(hit.amount)}, want dat cijfer is van ${hit.owner.name}.`, minor: true });
    }
  }
  return v;
}

const eur = (n) => `€\u00A0${Math.abs(Math.round(n)).toLocaleString('nl-NL')}`;

/** Past een geldbedrag toe (met leningen bij tekort) en meldt een eventuele lening. */
async function applyMoney(game, io, p, amount, category, label) {
  const { env, state } = game;
  if (amount > 0) E.credit(state, p, amount, category, label);
  else if (amount < 0) {
    const res = E.pay(env, state, p, -amount, category, label, { mandatory: true });
    if (res.loans) {
      io.refresh();
      await io.notice({ player: p, emoji: '🏦', title: 'De bank springt bij', text: `Je kon dit niet betalen. De bank leent je ${eur(res.loans * env.content.gameRules.loan.unit)}. Aan het eind betaal je ${eur(env.content.gameRules.loan.repay)} per lening terug.` });
    }
  }
  if (amount) await io.moneyFx(p, amount);
  io.refresh();
}

async function runAction(game, io, p, a, depth) {
  const { env, state } = game;
  switch (a.type) {
    case 'note':
      await io.notice({ player: p, emoji: a.emoji, title: a.title, text: a.text, minor: a.minor });
      break;

    case 'money': {
      const pv = E.previewMoney(env, p, a.amount, a.source, a.damage);
      await io.showMoney(p, { title: a.title, text: a.text, amount: pv.amount, note: pv.note, emoji: a.emoji, original: pv.original, damage: a.damage, insured: pv.insured });
      await applyMoney(game, io, p, pv.amount, a.category, a.title);
      break;
    }

    case 'drawCard':
    case 'showCard': {
      const card = a.type === 'drawCard' ? E.drawCard(env, state, p, a.stage) : a.card;
      if (!card) break;
      const pv = E.previewMoney(env, p, card.money || 0, 'card', card.damage);
      await io.showCard(p, card, { amount: pv.amount, note: pv.note, original: pv.original, damage: card.damage, insured: pv.insured });
      if (pv.amount) await applyMoney(game, io, p, pv.amount, pv.amount > 0 ? 'reward' : 'penalty', card.title);
      await runActions(game, io, p, E.actionsForCard({ ...card, money: 0 }), depth + 1);
      break;
    }

    case 'promotion': {
      E.promote(state, p, a.raise);
      io.refresh();
      await io.notice({ player: p, emoji: '📈', title: 'Promotie!', text: `Je salaris stijgt met ${eur(a.raise)} per uitbetaling.\nNu verdien je ${eur(E.salaryOf(env, p))} per uitbetaling.` });
      break;
    }

    case 'careerChoice': {
      const count = p.career ? env.content.gameRules.career.switchChoices : env.content.gameRules.career.choices;
      const list = E.careerOptions(env, p, a.filter, count, state);
      if (!list.length) break;
      // Bij een verplicht nieuwe baan (niet ruilen) staat eerst de reden: het ontslagbericht van je huidige beroep, en eventueel het extra zinnetje van het vakje
      const note = [a.showFire && p.career ? E.fireMessageOf(env, p) : '', a.note || ''].filter(Boolean).join('\n');
      const id = await io.choose({
        player: p, kind: 'career', title: a.title || 'Kies een carrière', text: a.text || '', note, allowSkip: !a.mandatory,
        options: list.map((c) => ({ id: c.id, item: c })),
      });
      if (id) {
        const res = E.chooseCareer(env, state, p, id);
        io.refresh();
        if (res.studyCost) await io.moneyFx(p, -res.studyCost);
        if (res.bonus) await io.moneyFx(p, res.bonus); // geen bevestigingsscherm: de keuze zelf is duidelijk genoeg
      }
      break;
    }

    // Ontslag: het grappige bericht van het beroep (fireMessage) staat al op de kaart zelf ({fireMessage}), dus hier komt geen
    // aparte popup meer achteraan: je kiest meteen een nieuwe baan.
    case 'fired': {
      if (!p.career) break;
      E.fire(env, state, p);
      io.refresh();
      await runAction(game, io, p, { type: 'careerChoice', filter: 'any', mandatory: true, title: 'Een nieuwe baan', text: 'Je hebt ontslag gekregen. Kies een nieuw beroep.' }, depth);
      break;
    }

    // Beroep ruilen: kies een andere speler met een baan en ruil van beroep. Beide kanten worden getoond: jouw beroep, het beroep van
    // elke speler waarmee je kunt ruilen (salaris en voordelen), en na afloop wat er voor allebei verandert.
    case 'swapJob': {
      if (!p.career) { await io.notice({ player: p, emoji: '🔄', title: 'Beroep ruilen', text: 'Je hebt nog geen beroep om te ruilen.', minor: true }); break; }
      const cands = state.players.filter((x) => x.id !== p.id && !x.retired && x.career);
      if (!cands.length) { await io.notice({ player: p, emoji: '🔄', title: 'Beroep ruilen', text: 'Er is niemand met een beroep om mee te ruilen.', minor: true }); break; }
      const mine = E.careerDef(env, p);
      const id = await io.choose({
        player: p, kind: 'swap', title: 'Beroep ruilen', text: 'Kies met wie je van beroep ruilt. Jullie wisselen allebei van beroep; promoties blijven bij de persoon.', note: a.note || '', allowSkip: true,
        self: { career: mine, salary: E.salaryOf(env, p) },
        options: cands.map((o) => {
          const theirs = E.careerDef(env, o);
          return { id: o.id, item: o, career: theirs, after: E.salaryWithCareer(env, p, theirs), theirAfter: E.salaryWithCareer(env, o, mine) };
        }),
      });
      const opp = state.players.find((x) => x.id === id);
      if (!opp) break;
      const res = E.swapCareers(env, state, p, opp);
      io.refresh();
      // per speler twee regels: "Speler 3: Ondernemer → Piloot" en daaronder "(je krijgt nu € 90.000 per uitbetaling)."
      const line = (who, from, to) => `${who.name}: ${from.name} → ${to.name}\n(${who === p ? 'je krijgt' : `${who.name} krijgt`} nu ${eur(E.salaryOf(env, who))} per uitbetaling).`;
      await io.notice({
        player: p, emoji: '🔄', title: 'Beroepen geruild!',
        text: `${line(p, res.before.a, p.career)}\n${line(opp, res.before.b, opp.career)}\nPromoties blijven bij de persoon.`,
        log: `${p.name} (${res.before.a.name} → ${p.career.name}) ruilt van beroep met ${opp.name} (${res.before.b.name} → ${opp.career.name}).`,
      });
      break;
    }

    case 'partnerChoice': {
      if (p.married) {
        await io.notice({ player: p, emoji: '💞', title: 'Je hebt al een partner', text: `${p.partner.name} staat al aan je zijde.`, minor: true });
        break;
      }
      let breakup = false;
      if (p.partner) {
        // al een (nog niet getrouwde) partner: blijven of het uitmaken voor een nieuwe liefde?
        const keep = await io.choose({
          player: p, kind: 'fork', title: 'Een nieuwe liefde?', allowSkip: false,
          text: `Je bent nu samen met ${p.partner.name}. Blijf je bij ${p.partner.name}, of maak je het uit en ontmoet je iemand nieuws? Voor elke nieuwe partner krijg je een extra Levensweg-kaart; de kaarten die je al had houd je.`,
          options: [
            { id: 'stay', item: { label: `Blijf bij ${p.partner.name}`, emoji: '💞', text: 'Alles blijft zoals het is.' }, label: `Blijf bij ${p.partner.name}`, sub: 'Alles blijft zoals het is.' },
            { id: 'leave', item: { label: 'Maak het uit', emoji: '💔', text: 'Op zoek naar een nieuwe liefde.' }, label: 'Maak het uit', sub: 'Op zoek naar een nieuwe liefde.' },
          ],
        });
        if (keep !== 'leave') break;
        breakup = true;
      } else if (E.familySize(p) + 1 > E.vehicleCapacity(env, p)) {
        await io.notice({ player: p, emoji: '🚗', title: 'Geen plek voor een partner', text: 'Je voertuig zit vol. Koop eerst een grotere auto als je iemand mee wilt laten rijden.' });
        await runAction(game, io, p, { type: 'dealer', requireFit: true, extra: 1 }, depth);
        if (E.familySize(p) + 1 > E.vehicleCapacity(env, p)) break;
      }
      const list = E.partnerOptions(env, p);
      const id = await io.choose({
        player: p, kind: 'partner', title: a.title || (breakup ? 'Wie ontmoet je nu?' : 'Wie ontmoet je?'), text: a.text || (breakup ? 'Kies je nieuwe partner.' : 'Kies je partner. Samen gaan jullie verder.'), allowSkip: !breakup && !a.mandatory,
        options: list.map((x) => ({ id: x.id, item: x })),
      });
      if (id) {
        const chosen = list.find((x) => x.id === id);
        if (breakup) {
          const old = E.breakUp(p);
          await io.scene('breakup', { player: p, old, next: chosen });
        }
        const partner = E.setPartner(p, chosen, env);
        io.refresh();
        await io.notice({ player: p, emoji: '💘', title: `${partner.name} stapt in!`, text: `${partner.name} rijdt vanaf nu met je mee. Trouwen kan bij de kerk.`, minor: true });
        await mysteryNote(io, p, E.partnerMystery(env, p));
      }
      break;
    }

    case 'wedding': {
      if (!p.partner) {
        // trouwen is verplicht: staat er nog niemand in je voertuig, dan moet je hier iemand kiezen (geen 'Liever niet')
        await runAction(game, io, p, { type: 'partnerChoice', mandatory: true, title: 'Je staat alleen bij de kerk', text: 'Je moet trouwen: kies een partner om mee te trouwen.' }, depth);
        if (!p.partner) {
          await io.notice({ player: p, emoji: '⛪', title: 'Geen bruiloft', text: 'Er is geen plek in je voertuig voor een partner, dus er kan niet getrouwd worden.', minor: true });
          break;
        }
      }
      if (p.married) {
        await io.notice({ player: p, emoji: '💍', title: 'Je bent al getrouwd', text: `${p.name} en ${p.partner.name} zijn al man en vrouw (of iets anders).`, minor: true });
        break;
      }
      await io.scene('wedding', { player: p });
      const res = E.marry(env, state, p);
      io.refresh();
      const guests = res.gifts.length;
      const giftLine = guests > 1 ? `Je krijgt van alle andere spelers ${eur(res.gifts[0].amount)}.` : `Je krijgt van ${res.gifts[0].from} ${eur(res.gifts[0].amount)}.`;
      await io.notice({ player: p, emoji: '💍', title: 'Gefeliciteerd!', text: `De bruiloft kostte ${eur(res.cost)}.\n${giftLine}` });
      if (res.mystery) await mysteryNote(io, p, res.mystery);
      if (res.loans) await io.notice({ player: p, emoji: '🏦', title: 'De bank springt bij', text: 'De bruiloft kon je niet zelf betalen; de bank leende je geld.' });
      break;
    }

    case 'child': {
      const wanted = E.rollTwins(env, p, a.count); // kans op een twee-eiige tweeling bij een gewone gezinsuitbreiding
      const room = E.childRoom(env, p);
      if (room.byRule <= 0) {
        const r = E.addChildren(env, state, p, wanted);
        io.refresh();
        await io.notice({ player: p, emoji: '👨‍👩‍👧‍👦', title: 'Het gezin is compleet', text: `Meer kinderen kunnen er niet bij. Je krijgt ${eur(r.fullBonus)} als bonus.`, minor: true });
        break;
      }
      if (room.byCar <= 0) {
        // voertuig vol (of een voertuig zonder plek voor kinderen): het kindje is spontaan verdwenen, en de Levenspech-kaart ook
        await io.notice({ player: p, emoji: '💨', title: wanted > 1 ? 'De kindjes zijn verdwenen!' : 'Het kindje is verdwenen!', text: vanishText(env, p, wanted, room.noKids ? 'noKids' : 'car') });
        break;
      }
      const res = E.addChildren(env, state, p, wanted);
      if (res.added.length) {
        // Eerst de naam (of namen) kiezen, daarna pas de ooievaar: in de animatie staan de namen al.
        // De kindjes hebben al een voorstel (de standaardnaam); de speler mag die vervangen.
        if (typeof io.nameBabies === 'function') {
          const names = await io.nameBabies({ player: p, babies: res.added, familySize: E.familySize(p), taken: p.children.filter((c) => !res.added.includes(c)).map((c) => c.name) });
          if (Array.isArray(names)) res.added.forEach((c, i) => { const n = E.cleanChildName(names[i]); if (n) c.name = n; });
        }
        await io.scene('baby', { player: p, added: res.added });
        io.refresh();
        if (res.added.length === 1) await io.notice({ player: p, emoji: res.added[0].gender === 'f' ? '👧' : '👦', title: `Welkom, ${res.added[0].name}!`, text: `Het is een ${E.childWord(res.added[0])}!`, minor: true });
        await mysteryNote(io, p, res.added.length * env.content.gameRules.mystery.child);
      }
      if (res.blocked > 0 && res.added.length) {
        await io.notice({ player: p, emoji: '💨', title: res.blocked > 1 ? 'De andere kindjes zijn verdwenen!' : 'Eén kindje is verdwenen!', text: vanishText(env, p, res.blocked, room.byCar <= room.byRule ? 'car' : 'rule') });
      }
      break;
    }

    case 'houseMarket': {
      // verplicht (en nog geen huis): je moet kopen. Past het niet in je budget, dan leent de bank (hypotheek).
      if (a.mandatory) {
        const loans = E.ensureHouseFunds(env, state, p);
        if (loans) {
          io.refresh();
          await io.notice({ player: p, emoji: '🏦', title: 'De bank helpt met een hypotheek', text: `Je had niet genoeg geld voor een huis. De bank leende je ${loans}× ${eur(env.content.gameRules.loan.unit)}. Aan het eind betaal je dit terug.` });
        }
      }
      const opts = E.houseOptions(env, p);
      const id = await io.choose({
        player: p, kind: 'house', title: a.mandatory ? 'Je moet een huis kopen' : 'Huizenmarkt',
        text: a.mandatory ? 'Een gezin heeft een dak boven het hoofd nodig. Kies het huis dat bij je past.' : (p.house ? `Je woont nu in ${p.house.name}. Je oude huis wordt ingeruild voor de verkoopwaarde.` : 'Koop een huis, of kijk gewoon even rond.'),
        allowSkip: !a.mandatory,
        options: opts.map((o) => ({ id: o.house.id, item: o.house, price: o.price, net: o.net, tradeIn: o.tradeIn, discount: o.discount, mystery: E.houseMystery(env, o.house), mysteryDelta: p.house ? E.houseMystery(env, o.house) - E.houseMystery(env, E.houseDef(env, p)) : null, disabled: !o.affordable || o.owned, reason: o.reason })),
      });
      if (id) {
        const res = E.buyHouse(env, state, p, id);
        if (res.ok) {
          await io.scene('house', { player: p, house: res.house });
          io.refresh();
          await io.moneyFx(p, -res.net);
          await mysteryNote(io, p, res.mystery);
        } else await io.notice({ player: p, emoji: '❌', title: 'Dat lukt niet', text: res.reason });
      }
      break;
    }

    case 'dealer': {
      // De autohandel verschijnt ALTIJD (ook als niets past of betaalbaar is); de speler mag altijd overslaan.
      const extra = a.extra || 0;
      const opts = E.vehicleOptions(env, p, extra);
      if (!opts.length) { await io.notice({ player: p, emoji: '🚗', title: 'Autohandel', text: 'Er zijn nu geen voertuigen te koop.', minor: true }); break; }
      const id = await io.choose({
        player: p, kind: 'vehicle', title: 'Autohandel', text: a.requireFit ? 'Kies een voertuig waar je hele gezin in past, of sla over.' : 'Koop een ander voertuig (je oude wordt ingeruild), of sla over.', allowSkip: true,
        options: opts.map((o) => ({ id: o.vehicle.id, item: o.vehicle, price: o.price, net: o.net, tradeIn: o.tradeIn, discount: o.discount, disabled: !o.ok, reason: o.reason })),
      });
      if (id) {
        const res = E.buyVehicle(env, state, p, id, extra);
        if (res.ok) {
          await io.scene('vehicle', { player: p, vehicle: res.vehicle, previous: res.previous });
          io.refresh();
          await io.moneyFx(p, -res.net);
          await mysteryNote(io, p, res.mystery);
        } else await io.notice({ player: p, emoji: '❌', title: 'Dat lukt niet', text: res.reason });
      }
      break;
    }

    case 'invest': {
      const opts = E.investOptions(env, p);
      const id = await io.choose({
        player: p, kind: 'investment', title: 'Beleggen', text: 'Zet geld in voor later. De waarde telt mee aan het einde.', allowSkip: true,
        options: opts.map((o) => ({ id: o.inv.id, item: o.inv, disabled: !o.affordable, reason: o.reason })),
      });
      if (id) {
        const inv = env.content.investments.find((i) => i.id === id);
        let spin;
        if (inv.wheel) spin = await spinFor(game, io, p, { purpose: 'invest', label: `Draai voor je ${inv.name}` });
        const res = E.buyInvestment(env, state, p, id, spin);
        io.refresh();
        if (res.ok) {
          await io.moneyFx(p, -inv.cost);
          const diff = res.value - inv.cost;
          await io.notice({ player: p, emoji: inv.emoji, title: `${inv.name}: waarde ${eur(res.value)}`, text: spin != null ? `Je draaide ${spin}. ${diff >= 0 ? 'Winst' : 'Verlies'} van ${eur(diff)} (telt mee aan het einde).` : `Je legde ${eur(inv.cost)} in; het telt aan het einde mee voor ${eur(res.value)}.` });
        } else await io.notice({ player: p, emoji: '❌', title: 'Dat lukt niet', text: res.reason });
      }
      break;
    }

    case 'moveBy': {
      if (depth >= MAX_CHAIN) break;
      if (a.steps > 0) {
        await io.notice({ player: p, emoji: '➡️', title: `${a.steps} vakjes vooruit`, text: '', minor: true });
        await moveForward(game, io, p, a.steps, depth + 1);
      } else if (a.steps < 0) {
        const path = E.walkBackward(env, p, -a.steps);
        if (!path.length) { await io.notice({ player: p, emoji: '⬅️', title: 'Terug kan niet', text: 'Je kunt hier niet verder terug.', minor: true }); break; }
        E.applyBackward(p, path);
        await io.stepBack(p, path.map((id) => E.spaceOf(env, id)));
        await resolveLanding(game, io, p, E.spaceOf(env, p.pos), depth + 1);
      }
      break;
    }

    case 'skipTurn':
      p.skip += a.turns || 1;
      await io.notice({ player: p, emoji: '😴', title: 'Een beurt overslaan', text: `Je slaat je volgende ${a.turns > 1 ? `${a.turns} beurten` : 'beurt'} over.`, minor: true });
      break;

    case 'spinForMoney': {
      const v = await spinFor(game, io, p, { purpose: 'money', label: a.label || 'Draai aan het rad' });
      const base = Math.max(E.roundMoney(env, v * a.multiplier), env.content.gameRules.moneyStep || 5000) * (a.sign < 0 ? -1 : 1);
      const pv = E.previewMoney(env, p, base, 'card');
      // de uitkomst is een gewone popup (zoals bij de winnaar van een duel), geen kaart
      await io.notice({
        player: p, emoji: pv.amount >= 0 ? '🎡' : '💸', title: pv.amount >= 0 ? 'Je wint!' : 'Verlies!',
        text: `Je draaide ${v}.\n${pv.amount >= 0 ? `Je krijgt ${eur(pv.amount)}.` : `Je betaalt ${eur(pv.amount)}.`}${pv.note ? `\n${pv.note}.` : ''}`,
      });
      await applyMoney(game, io, p, pv.amount, pv.amount >= 0 ? 'reward' : 'penalty', 'Rad van fortuin');
      break;
    }

    case 'playersPay':
    case 'payPlayers': {
      const others = E.activePlayers(state).filter((x) => x.id !== p.id);
      if (!others.length) { await io.notice({ player: p, emoji: '🙈', title: 'Niemand om mee te delen', text: 'Er zijn geen andere spelers.', minor: true }); break; }
      others.forEach((o) => {
        if (a.type === 'playersPay') E.transfer(env, state, o, p, a.amount, 'Cadeau');
        else E.transfer(env, state, p, o, a.amount, 'Rondje');
      });
      io.refresh();
      await io.moneyFx(p, a.type === 'playersPay' ? a.amount * others.length : -a.amount * others.length);
      const who = others.length > 1 ? 'alle andere spelers' : others[0].name;
      await io.notice({ player: p, emoji: a.type === 'playersPay' ? '🎁' : '🍻', title: a.type === 'playersPay' ? 'Cadeaus!' : 'Rondje!', text: a.type === 'playersPay' ? `Je krijgt van ${who} ${eur(a.amount)}.` : `Je betaalt ${who} ${eur(a.amount)}.`, minor: true });
      break;
    }

    case 'mystery':
      await mysteryNote(io, p, E.addMystery(p, a.count));
      break;

    case 'insurance':
      await offerInsurance(game, io, p);
      break;

    case 'duel': {
      const opps = E.duelOpponents(state, p);
      const colorMode = E.useColorDuel(env);
      const variant = colorMode ? { colorDuel: true } : E.pickDuel(env);
      if (!opps.length || !variant) {
        await io.notice({ player: p, emoji: '⚔️', title: 'Duel', text: 'Er is niemand om mee te duelleren.', minor: true });
        break;
      }
      const stake = colorMode ? E.colorDuelStake(env, a.stage || E.spaceOf(env, p.pos)?.stage) : 0;
      const eurs = (n) => `€\u00A0${Math.round(n).toLocaleString('nl-NL')}`;
      const id = await io.choose({
        player: p, kind: 'opponent', title: colorMode ? 'Rood/zwart-duel!' : 'Duel!',
        text: `${colorMode ? `Kies rood of zwart en draai: raad je de kleur van de rand, dan krijg je ${eurs(stake)} van je tegenstander, anders betaal je dat bedrag` : E.duelTitle(variant)}. Kies je tegenstander.`, allowSkip: false,
        options: opps.map((o) => ({ id: o.id, item: o })),
      });
      const opp = state.players.find((x) => x.id === id) || opps[0];
      if (colorMode) {
        const pick = (await io.choose({
          player: p, kind: 'fork', title: `${p.name}: rood of zwart?`, text: '', allowSkip: false,
          options: [
            { id: 'red', item: { emoji: '🔴', label: 'Rood', text: 'Oneven getallen' }, label: 'Rood', sub: '' },
            { id: 'black', item: { emoji: '⚫', label: 'Zwart', text: 'Even getallen' }, label: 'Zwart', sub: '' },
          ],
        })) || 'red';
        const spin = await io.spin(p, { purpose: 'duel', label: `${p.name}: draai voor ${pick === 'red' ? 'rood' : 'zwart'}` });
        const r = E.resolveColorDuel(env, state, p, opp, pick, spin, stake);
        io.refresh();
        await io.notice({
          player: p, emoji: r.color === 'red' ? '🔴' : '⚫', title: `${r.winner.name} wint het duel!`,
          text: `${p.name} koos ${pick === 'red' ? 'rood' : 'zwart'} en draaide ${spin} (${r.color === 'red' ? 'rood' : 'zwart'}).\n${r.loser.name} betaalt ${eurs(stake)} aan ${r.winner.name}.`,
        });
        break;
      }
      let result = { tie: true };
      for (let tries = 0; tries < 5 && result.tie; tries += 1) {
        const ta = await io.spin(p, { purpose: 'duel', label: `${p.name}: draai voor het duel` });
        const tb = await io.spin(opp, { purpose: 'duel', label: `${opp.name}: draai voor het duel`, marks: [{ n: ta, player: p }] });
        result = E.resolveDuel(env, state, variant, p, opp, ta, tb);
        if (result.tie) await io.notice({ player: p, emoji: '⚔️', title: `Gelijkspel: ${ta} en ${tb}`, text: 'Opnieuw draaien!', minor: true });
        else { io.refresh(); await io.notice({ player: p, emoji: '🏆', title: `${result.winner.name} wint het duel!`, text: `${p.name} draaide ${ta}, ${opp.name} draaide ${tb}.\n${result.lines.join('. ')}.` }); }
      }
      io.refresh();
      break;
    }

    case 'fork': {
      const id = await io.choose({
        player: p, kind: 'fork', title: a.space.title || 'Kies je route', text: a.space.text || '', allowSkip: false,
        options: a.space.options.map((o) => ({ id: o.target, item: o, label: o.label, sub: o.text })),
      });
      p.chosen = id || a.space.options[0].target;
      io.refresh();
      break;
    }

    case 'retire': {
      if (a.space.casino) {
        const cfg = env.content.gameRules;
        const maxStake = E.casinoMaxStake(env, p);
        let bet = await io.casino({ player: p, picks: cfg.casino.picks, maxStake, wheelMax: cfg.wheelMax });
        // nooit een ongeldige inzet: precies `picks` verschillende getallen en een inzet binnen de grenzen
        const picks = [...new Set((bet?.picks || []).map(Number).filter((n) => n >= 1 && n <= cfg.wheelMax))];
        for (let n = 1; picks.length < cfg.casino.picks && n <= cfg.wheelMax; n += 1) if (!picks.includes(n)) picks.push(n);
        bet = { picks: picks.slice(0, cfg.casino.picks), stake: Math.max(0, Math.min(maxStake, Math.round(Number(bet?.stake) || 0))) };
        // jouw karakter staat op de gekozen getallen van het rad (dan hoeven die niet in de tekst te staan)
        const spin = await spinFor(game, io, p, { purpose: 'casino', label: 'Casino: draai een van jouw getallen', marks: bet.picks.map((n) => ({ n, player: p })) });
        const res = E.resolveCasino(env, state, p, bet.picks, bet.stake, spin);
        io.refresh();
        const net = res.won ? res.gain : -bet.stake + res.bonus;
        if (net) await io.moneyFx(p, net);
        await io.notice(res.won
          ? { player: p, emoji: '🎰', title: 'Jackpot!', text: `Je draaide ${spin}.\nJe krijgt je inzet van ${eur(bet.stake)} terug, nog een keer je inzet én ${eur(res.bonus)} winstbonus.` }
          : { player: p, emoji: '💸', title: 'Helaas, je inzet is weg', text: `Je draaide ${spin}.\nJe inzet van ${eur(bet.stake)} is verloren.${res.bonus ? `\nTroostprijs: ${eur(res.bonus)}.` : ''}` });
      }
      const res = E.retire(env, state, p, a.space);
      io.refresh();
      await io.scene('retire', { player: p, space: a.space, result: res });
      const parts = [`${res.rank}e met pensioen: ${eur(res.order)}`];
      if (res.extra) parts.push(`${a.space.title}: ${eur(res.extra)}`);
      if (res.perk) parts.push(`Voordeel: ${eur(res.perk)}`);
      await io.notice({ player: p, emoji: '🌴', title: `${p.name} gaat met pensioen!`, text: parts.join('\n') });
      break;
    }

    default:
      break;
  }
}

/** Verzekeringen kopen (huis en/of voertuig, ook allebei tegelijk). Er is geen vakje meer voor: de knop "Verzekering kopen" in
 *  de UI roept dit aan tijdens de beurt van de speler (voordat die draait). */
export async function offerInsurance(game, io, p) {
  const { env, state } = game;
  const opts = E.insuranceOptions(env, p);
  const pct = Math.round(env.content.gameRules.insurance.coverage * 100);
  const id = await io.choose({
    player: p, kind: 'insurance', multi: true, title: 'Verzekering kopen', text: `Een verzekering vergoedt ${pct}% van de schade aan je huis of voertuig. Je betaalt eenmalig de premie. Je kunt allebei tegelijk afsluiten.`, allowSkip: true,
    options: opts.map((o) => ({ id: o.kind, item: o, disabled: !o.ok, reason: o.reason })),
  });
  // `multi`: de keuze is een lijst met soorten (huis en/of voertuig); een enkel id (oudere io) wordt ook geaccepteerd
  const kinds = [].concat(id || []).filter(Boolean);
  if (!kinds.length) return null;
  const res = E.buyInsurances(env, state, p, kinds);
  io.refresh();
  if (res.ok) {
    await io.moneyFx(p, -res.total);
    await io.notice({ player: p, emoji: '🛡️', title: res.bought.length > 1 ? 'Huis- en voertuigverzekering afgesloten' : `${res.bought[0].label} afgesloten`, text: `Schade wordt voor ${pct}% vergoed.`, minor: true });
  } else await io.notice({ player: p, emoji: '❌', title: 'Dat lukt niet', text: res.reason });
  return res;
}

/** Tekst van de popup als een kindje (of kindjes) niet past en spontaan verdwijnt, samen met de Levenspech-kaart die erbij hoorde.
 *  reason: 'noKids' (voertuig waar geen kinderen in kunnen) | 'car' (voertuig zit vol) | 'rule' (maximum aantal kinderen bereikt) */
function vanishText(env, p, count, reason) {
  const veh = E.vehicleDef(env, p)?.name || 'voertuig';
  const cards = count * (env.content.gameRules.mystery.child || 0);
  const many = count > 1;
  const why = reason === 'noKids' ? `Met je ${veh} kunnen er geen kinderen mee.`
    : reason === 'rule' ? `Je gezin kan niet groter worden dan ${env.content.gameRules.baby.maxChildren} kinderen.`
      : `Je ${veh} zit vol: er is niet genoeg plek voor ${many ? `nog ${count} kindjes` : 'nog een kindje'}.`;
  const gone = `${many ? 'De kindjes zijn' : 'Het kindje is'} spontaan verdwenen${cards ? `, samen met ${cards === 1 ? 'je Levenspech-kaart' : `je ${cards} Levenspech-kaarten`}` : ''}.`;
  return `${why}\n${gone}`;
}

async function mysteryNote(io, p, k) {
  if (!k) return;
  io.refresh();
  if (k < 0) {
    const n = -k;
    await io.notice({ player: p, emoji: 'levenspech-card', title: n === 1 ? 'Je levert een onbekende kaart in' : `Je levert ${n} onbekende kaarten in`, text: 'Je nieuwe huis is kleiner dan je vorige: je houdt het verschil in kaarten niet.', minor: true });
    return;
  }
  await io.notice({ player: p, emoji: 'levenspech-card', title: k === 1 ? 'Je krijgt een onbekende kaart!' : `Je krijgt ${k} onbekende kaarten!`, text: 'Pas aan het einde van het spel zie je wat erop staat.', minor: true });
}
