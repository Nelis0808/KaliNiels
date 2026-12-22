// =================================================================
// LEVENSPECH — KORTE ANIMATIES (scènes)
// -----------------------------------------------------------------
//   wedding   speler en partner lopen naar de kerk, gaan samen naar binnen, komen
//             samen naar buiten en rijden weg in hun voertuig; achter de auto hangen blikken met bloemen
//   house     het voertuig met het gezin rijdt naar het nieuwe huis; iedereen loopt naar binnen
//   vehicle   het oude voertuig rijdt weg, het nieuwe komt aanrijden (met het gezin erin)
//   baby      een ooievaar brengt het kindje; het gezin in het voertuig groeit
//   retire    het gezin rijdt naar het pensioenhuis, met vuurwerk
//   breakup   je maakt het uit met je partner en een nieuwe liefde stapt binnen
// Lichtgewicht: alleen CSS-transforms via de Web Animations API. Klik of "Overslaan"
// beëindigt een scène meteen. Met "minder beweging" aan duren ze veel korter.
// =================================================================
import { characterSvg, churchSvg, houseSvg, passengersOf, storkSvg, bundleSvg, cansSvg } from './art.js';
import { playerVehicleHtml, visualHtml } from './visuals.js';

const STAGE_W = 640;
const STAGE_H = 300;
const GROUND = 46; // hoogte van het gras onder de weg

export function createScenes({ vehicleDefOf, houseDefOf }) {
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function open(caption, { sky = 'day' } = {}) {
    const overlay = document.createElement('div');
    overlay.className = 'lp-scene';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', caption);
    overlay.innerHTML = `<div class="lp-scene-box">
      <div class="lp-stage-wrap"><div class="lp-stage lp-sky-${sky}" style="width:${STAGE_W}px;height:${STAGE_H}px">
        <div class="lp-sun" aria-hidden="true">☀️</div><div class="lp-cloud c1" aria-hidden="true">☁️</div><div class="lp-cloud c2" aria-hidden="true">☁️</div>
        <div class="lp-ground" style="height:${GROUND}px"></div><div class="lp-road" style="bottom:${GROUND - 14}px"></div>
      </div></div>
      <p class="lp-scene-caption" aria-live="polite"></p>
      <button type="button" class="btn btn-outline btn-sm lp-scene-skip">Overslaan ⏭</button>
    </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('lp-scene-open');
    const stage = overlay.querySelector('.lp-stage');
    const wrap = overlay.querySelector('.lp-stage-wrap');
    const fit = () => {
      const k = Math.min(1, (Math.min(window.innerWidth, 720) - 28) / STAGE_W);
      stage.style.transform = `scale(${k})`;
      wrap.style.width = `${STAGE_W * k}px`;
      wrap.style.height = `${STAGE_H * k}px`;
    };
    fit();
    window.addEventListener('resize', fit);

    const anims = new Set();
    let skipped = false;
    const speed = reduced() ? 0.15 : 1;

    const ctx = {
      stage,
      setCaption: (t) => { overlay.querySelector('.lp-scene-caption').textContent = t; },
      /** Voegt een element toe op de bühne. style = css (left/bottom/...) */
      add(html, style = '', cls = '') {
        const d = document.createElement('div');
        d.className = `lp-actor ${cls}`;
        d.style.cssText = style;
        d.innerHTML = html;
        stage.appendChild(d);
        return d;
      },
      anim(el, keyframes, ms, opts = {}) {
        if (skipped) { try { const a = el.animate(keyframes, { duration: 1, fill: 'forwards' }); a.finish(); } catch { /* ok */ } return Promise.resolve(); }
        const a = el.animate(keyframes, { duration: Math.max(1, ms * speed), fill: 'forwards', easing: 'ease-in-out', ...opts });
        anims.add(a);
        return a.finished.catch(() => {}).then(() => anims.delete(a));
      },
      wait(ms) { return ctx.anim(stage, [{ opacity: 1 }, { opacity: 1 }], ms, { fill: 'none' }); },
      /** Laat emoji's opstijgen (harten, confetti). */
      burst(emojis, x, y, n = 8) {
        const jobs = [];
        for (let i = 0; i < n; i += 1) {
          const e = ctx.add(emojis[i % emojis.length], `left:${x}px;bottom:${y}px;font-size:${18 + (i % 3) * 6}px;pointer-events:none`);
          const dx = (i - n / 2) * 14 + (i % 2 ? 8 : -8);
          jobs.push(ctx.anim(e, [{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { transform: `translate(${dx * 0.5}px,-40px) scale(1)`, opacity: 1, offset: 0.3 }, { transform: `translate(${dx}px,-130px) scale(1)`, opacity: 0 }], 1300 + i * 60).then(() => e.remove()));
        }
        return Promise.all(jobs);
      },
      get skipped() { return skipped; },
    };

    const skip = () => { skipped = true; anims.forEach((a) => { try { a.finish(); } catch { /* ok */ } }); };
    overlay.addEventListener('click', skip);
    overlay.querySelector('.lp-scene-skip').addEventListener('click', (e) => { e.stopPropagation(); skip(); });
    ctx.close = () => {
      window.removeEventListener('resize', fit);
      overlay.remove();
      document.body.classList.remove('lp-scene-open');
    };
    return ctx;
  }

  const charHtml = (a, shirt, kind = 'adult', size = 58) => characterSvg({ ...a }, { size, shirt, kind });
  const vehicleActor = (ctx, p, { passengers, left = 0, width = 220 }) => {
    const def = vehicleDefOf(p);
    return ctx.add(playerVehicleHtml(p, def, { passengers }), `left:${left}px;bottom:${GROUND - 8}px;width:${width}px`);
  };
  // Blikken die achter een rijdende auto over de grond slepen: elk touwtje zwaait een klein stukje omhoog, valt neer (klap),
  // stuitert nog een keer iets lager en ligt dan even stil. Elk blik heeft een eigen tempo en begint ergens anders in de cyclus.
  const bounceCans = (cansEl) => [...cansEl.querySelectorAll('.lp-can-arm')].flatMap((arm, i) => {
    const lift = [9, 7, 6, 5][i % 4]; // graden: het blik dichtbij de bumper springt minder hoog dan het verste
    const opts = { duration: [560, 640, 500, 720][i % 4], iterations: Infinity, delay: -i * 170 };
    const hop = [
      { transform: 'rotate(0deg)', offset: 0, easing: 'ease-out' },
      { transform: `rotate(${lift}deg)`, offset: 0.22, easing: 'ease-in' },
      { transform: 'rotate(0deg)', offset: 0.44, easing: 'ease-out' },
      { transform: `rotate(${lift * 0.45}deg)`, offset: 0.62, easing: 'ease-in' },
      { transform: 'rotate(0deg)', offset: 0.78 },
      { transform: 'rotate(0deg)', offset: 1 },
    ];
    const tumble = [
      { transform: 'rotate(0deg)', offset: 0, easing: 'ease-out' },
      { transform: 'rotate(-16deg)', offset: 0.22, easing: 'ease-in' },
      { transform: 'rotate(5deg)', offset: 0.44, easing: 'ease-out' },
      { transform: 'rotate(-8deg)', offset: 0.62, easing: 'ease-in' },
      { transform: 'rotate(0deg)', offset: 0.78 },
      { transform: 'rotate(0deg)', offset: 1 },
    ];
    const can = arm.querySelector('.lp-can');
    return [arm.animate(hop, opts), ...(can ? [can.animate(tumble, opts)] : [])];
  });
  const walkTo = (ctx, el, dx, ms, bob = 5) => {
    const steps = Math.max(2, Math.round((ms / 250)));
    const frames = Array.from({ length: steps * 2 + 1 }, (_, i) => ({ transform: `translate(${(dx * i) / (steps * 2)}px, ${i % 2 ? -bob : 0}px)` }));
    return ctx.anim(el, frames, ms, { easing: 'linear' });
  };

  // ------------------------------------------------------------------
  async function wedding({ player: p }) {
    const ctx = open(`${p.name} en ${p.partner.name} gaan trouwen`);
    const family = passengersOf(p);
    const kids = family.filter((x) => x.kind === 'child');
    const doorX = 392;
    ctx.add(churchSvg(), `left:${doorX - 110}px;bottom:${GROUND - 6}px;width:220px;height:200px`);
    const door = ctx.stage.querySelector('.lp-door-open');
    const CAR_LEFT = 112; const CAR_W = 164;
    const car = vehicleActor(ctx, p, { passengers: kids, left: CAR_LEFT, width: CAR_W });
    // blikken met bloemen achter de auto (aan de bumper): ze wiebelen rustig terwijl de auto staat en stuiteren als hij wegrijdt
    const cans = ctx.add(cansSvg(), `left:${Math.round(CAR_LEFT + CAR_W * 0.095 - 117)}px;bottom:30px;width:125px`);
    const canAnims = reduced() ? [] : [...cans.querySelectorAll('.lp-can')].map((g, i) => g.animate(
      [{ transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }], { duration: 700 + i * 170, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
    ctx.setCaption(`💒 ${p.name} en ${p.partner.name} lopen naar de kerk…`);
    const spawnX = 190;
    // beide figuren beginnen onzichtbaar (opacity 0): anders staat de partner meteen volledig in beeld, verdwijnt hij weer en vliegt hij er daarna in
    const a = ctx.add(charHtml(family[0], p.color), `left:${spawnX}px;bottom:${GROUND - 4}px;opacity:0`);
    const b = ctx.add(charHtml(family[1], family[1].shirt), `left:${spawnX + 40}px;bottom:${GROUND - 4}px;opacity:0`);
    await ctx.anim(a, [{ opacity: 0 }, { opacity: 1 }], 250);
    await ctx.anim(b, [{ opacity: 0 }, { opacity: 1 }], 200);
    const walkIn = Math.max(1, doorX - 40 - spawnX);
    await Promise.all([walkTo(ctx, a, walkIn - 14, 1700), walkTo(ctx, b, walkIn - 26, 1700)]);
    ctx.setCaption('🔔 Ze gaan samen naar binnen…');
    await Promise.all([ctx.anim(a, [{ opacity: 1, transform: `translate(${walkIn - 14}px,0) scale(1)` }, { opacity: 0, transform: `translate(${walkIn - 8}px,0) scale(.6)` }], 450), ctx.anim(b, [{ opacity: 1, transform: `translate(${walkIn - 26}px,0) scale(1)` }, { opacity: 0, transform: `translate(${walkIn - 20}px,0) scale(.6)` }], 450)]);
    const bell = ctx.stage.querySelector('.lp-bell');
    if (bell) { bell.style.transformBox = 'fill-box'; bell.style.transformOrigin = '50% 0'; }
    ctx.setCaption('💍 Ja, ik wil!');
    await Promise.all([
      bell ? ctx.anim(bell, [{ transform: 'rotate(-18deg)' }, { transform: 'rotate(18deg)' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(14deg)' }, { transform: 'rotate(0)' }], 1400) : ctx.wait(1400),
      ctx.burst(['❤️', '💖', '🌸', '🎉'], doorX - 20, 120, 10),
    ]);
    ctx.setCaption(`🎉 Gefeliciteerd, ${p.name} en ${p.partner.name}!`);
    if (door) await ctx.anim(door, [{ opacity: 0 }, { opacity: 0.9 }], 250);
    await Promise.all([ctx.anim(a, [{ opacity: 0, transform: `translate(${walkIn - 8}px,0) scale(.6)` }, { opacity: 1, transform: `translate(${walkIn - 14}px,0) scale(1)` }], 350), ctx.anim(b, [{ opacity: 0, transform: `translate(${walkIn - 20}px,0) scale(.6)` }, { opacity: 1, transform: `translate(${walkIn - 26}px,0) scale(1)` }], 350)]);
    if (door) ctx.anim(door, [{ opacity: 0.9 }, { opacity: 0 }], 400);
    ctx.burst(['🎉', '🌸', '✨'], doorX, 110, 9);
    await ctx.wait(700);
    // samen terug naar het voertuig
    const back = -(walkIn - 40);
    await Promise.all([
      ctx.anim(a, [{ transform: `translate(${walkIn - 14}px,0)` }, ...Array.from({ length: 7 }, (_, i) => ({ transform: `translate(${walkIn - 14 + ((back - (walkIn - 14) + 14) * (i + 1)) / 7}px,${i % 2 ? 0 : -5}px)` }))], 1500, { easing: 'linear' }),
      ctx.anim(b, [{ transform: `translate(${walkIn - 26}px,0)` }, ...Array.from({ length: 7 }, (_, i) => ({ transform: `translate(${walkIn - 26 + ((back + 14 - (walkIn - 26)) * (i + 1)) / 7}px,${i % 2 ? -5 : 0}px)` }))], 1500, { easing: 'linear' }),
    ]);
    await Promise.all([ctx.anim(a, [{ opacity: 1 }, { opacity: 0 }], 250), ctx.anim(b, [{ opacity: 1 }, { opacity: 0 }], 250)]);
    car.innerHTML = playerVehicleHtml(p, vehicleDefOf(p), { passengers: family });
    ctx.setCaption('🚗 Op huwelijksreis! De blikken stuiteren over de weg…');
    // het rustige wiebelen stopt: de blikken slepen over de grond en stuiteren licht op en neer (sneller naarmate de auto sneller gaat)
    canAnims.forEach((a) => a.cancel());
    const bounce = reduced() ? [] : bounceCans(cans);
    [[0, 0.8], [450, 1.2], [950, 1.7]].forEach(([t, r]) => setTimeout(() => bounce.forEach((a) => { try { a.updatePlaybackRate(r); } catch { /* al weg */ } }), t));
    const drive = [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: `translateX(${STAGE_W}px)` }];
    ctx.burst(['🎶', '🌸', '🎉'], CAR_LEFT - 10, 150, 8);
    await Promise.all([ctx.anim(car, drive, 1900, { easing: 'ease-in' }), ctx.anim(cans, drive, 1900, { easing: 'ease-in' })]);
    ctx.close();
  }

  // ------------------------------------------------------------------
  async function house({ player: p, house: h }) {
    const ctx = open(`${p.name} koopt ${h.name}`);
    const family = passengersOf(p);
    const hx = 380;
    const houseEl = ctx.add(visualHtml('house', h, { className: 'lp-stage-house' }), `left:${hx}px;bottom:${GROUND - 6}px;width:240px`);
    const sign = ctx.add('<span>VERKOCHT!</span>', `left:${hx - 20}px;bottom:${GROUND + 70}px`, 'lp-sold');
    sign.style.opacity = '0';
    const car = vehicleActor(ctx, p, { passengers: family, left: -240, width: 220 });
    ctx.setCaption(`🏠 ${p.name} rijdt naar ${h.name}…`);
    await ctx.anim(car, [{ transform: 'translateX(0)' }, { transform: 'translateX(300px)' }], 1500, { easing: 'ease-out' });
    ctx.setCaption('🚪 Iedereen stapt uit en loopt naar binnen');
    car.innerHTML = playerVehicleHtml(p, vehicleDefOf(p), { passengers: [] });
    const doorX = hx + 112;
    const walkers = family.map((m, i) => {
      const el = ctx.add(charHtml(m, m.shirt, m.kind, m.kind === 'child' ? 44 : 58), `left:${60 + i * 26}px;bottom:${GROUND - 2}px;opacity:0`);
      return { el, dx: doorX - (60 + i * 26) - 20 };
    });
    await Promise.all(walkers.map(async ({ el, dx }, i) => {
      await ctx.wait(i * 220);
      await ctx.anim(el, [{ opacity: 0 }, { opacity: 1 }], 120);
      await walkTo(ctx, el, dx, 1500, 4);
      await ctx.anim(el, [{ opacity: 1, transform: `translate(${dx}px,0) scale(1)` }, { opacity: 0, transform: `translate(${dx + 6}px,0) scale(.5)` }], 250);
    }));
    houseEl.classList.add('lp-lit');
    ctx.setCaption(`🎉 Welkom thuis in ${h.name}!`);
    ctx.burst(['🎉', '🔑', '✨', '🏡'], hx + 100, 120, 10);
    await ctx.anim(sign, [{ opacity: 0, transform: 'scale(.3) rotate(-18deg)' }, { opacity: 1, transform: 'scale(1.1) rotate(-6deg)' }, { opacity: 1, transform: 'scale(1) rotate(-6deg)' }], 600);
    await ctx.wait(1300);
    ctx.close();
  }

  // ------------------------------------------------------------------
  async function vehicle({ player: p, vehicle: v, previous }) {
    const ctx = open(`${p.name} rijdt nu in ${v.name}`);
    const family = passengersOf(p);
    const oldDef = previous ? { ...(vehicleDefOf({ ...p, vehicle: previous }) || previous) } : vehicleDefOf(p);
    // het oude voertuig staat in het midden en rijdt naar rechts de bühne uit; het nieuwe komt van links binnen (beide kijken naar rechts)
    const old = ctx.add(playerVehicleHtml(p, oldDef, { passengers: family }), `left:190px;bottom:${GROUND - 8}px;width:240px`);
    ctx.setCaption(`🚗 ${p.name} ruilt ${oldDef?.name ? `de ${oldDef.name}` : 'het voertuig'} in…`);
    await ctx.wait(500);
    await ctx.anim(old, [{ transform: 'translateX(0)' }, { transform: `translateX(${STAGE_W}px)` }], 1100, { easing: 'ease-in' });
    old.remove();
    const car = ctx.add(playerVehicleHtml(p, vehicleDefOf(p), { passengers: family }), `left:190px;bottom:${GROUND - 8}px;width:240px`);
    ctx.setCaption(`✨ Nieuw: ${v.name}!`);
    await ctx.anim(car, [{ transform: `translateX(-${STAGE_W}px)` }, { transform: 'translateX(0)' }], 1200, { easing: 'ease-out' });
    ctx.burst(['✨', '🔑', '🎉'], 300, 130, 8);
    await ctx.anim(car, [{ transform: 'translateY(0)' }, { transform: 'translateY(-8px)' }, { transform: 'translateY(0)' }], 400);
    await ctx.wait(900);
    ctx.close();
  }

  // ------------------------------------------------------------------
  async function baby({ player: p, added }) {
    const ctx = open(`${p.name} krijgt een kindje`);
    const full = passengersOf(p);
    const before = full.slice(0, full.length - added.length);
    const car = vehicleActor(ctx, p, { passengers: before, left: 200, width: 240 });
    // de ooievaar kijkt naar rechts en vliegt ook naar rechts; het bundeltje hangt aan zijn snavel
    const stork = ctx.add(storkSvg(), 'left:-190px;top:24px;width:170px');
    const bundleW = added.length > 1 ? 70 : 46;
    // de knoop van de zak zit nu op de punt van de snavel (snavelpunt: x -32 in de scène), zodat hij hem echt vasthoudt
    const bundle = ctx.add(bundleSvg(added.length, added.map((c) => c.gender)), `left:${-39 - bundleW / 2}px;top:44px;width:${bundleW}px`);
    bundle.style.transformOrigin = '50% 0';
    ctx.setCaption(added.length > 1 ? '🕊️ De ooievaar brengt een tweeling…' : '🕊️ De ooievaar brengt iets moois…');
    const toCar = 310;
    await Promise.all([
      ctx.anim(stork, [{ transform: 'translate(0,0)' }, { transform: `translate(${toCar}px,14px)` }], 1800, { easing: 'ease-out' }),
      ctx.anim(bundle, [{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${toCar}px,14px) rotate(-4deg)` }], 1800, { easing: 'ease-out' }),
    ]);
    ctx.setCaption('🍼 Voorzichtig in de auto…');
    // het bundeltje zakt in een doek naar beneden, in de auto
    await ctx.anim(bundle, [
      { transform: `translate(${toCar}px,14px) rotate(-4deg)`, opacity: 1 },
      { transform: `translate(${toCar - 4}px,70px) rotate(5deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${toCar}px,128px) rotate(0) scale(.7)`, opacity: 0 },
    ], 1100);
    car.innerHTML = playerVehicleHtml(p, vehicleDefOf(p), { passengers: full });
    ctx.setCaption(`👶 Welkom ${added.map((c) => c.name).join(' en ')}!`);
    ctx.burst(['💖', '✨', '🍼'], 330, 140, 8);
    await Promise.all([
      ctx.anim(car, [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], 600),
      ctx.anim(stork, [{ transform: `translate(${toCar}px,14px)` }, { transform: `translate(${toCar + 560}px,-30px)` }], 1500, { easing: 'ease-in' }),
    ]);
    await ctx.wait(600);
    ctx.close();
  }

  // ------------------------------------------------------------------
  async function retire({ player: p, space }) {
    const ctx = open(`${p.name} gaat met pensioen`, { sky: 'sunset' });
    const family = passengersOf(p);
    const home = { art: space?.art || 'landgoed', name: space?.title || 'Pensioenhuis' };
    ctx.add('<span style="font-size:56px">🌴</span>', `left:575px;bottom:${GROUND - 4}px`);
    ctx.add('<span style="font-size:46px">🌴</span>', `left:300px;bottom:${GROUND - 4}px`);
    ctx.add(houseSvg(home, { className: 'lp-vis-svg' }), `left:370px;bottom:${GROUND - 6}px;width:230px`);
    const car = vehicleActor(ctx, p, { passengers: family, left: -240, width: 210 });
    ctx.setCaption(`🌅 ${p.name} rijdt naar ${home.name}…`);
    await ctx.anim(car, [{ transform: 'translateX(0)' }, { transform: 'translateX(290px)' }], 2200, { easing: 'ease-out' });
    ctx.setCaption(`🌴 ${space?.title || 'Pensioen'}: lekker niksen!`);
    await Promise.all([ctx.burst(['🎆', '🎇', '✨', '🎉'], 220, 150, 10), ctx.burst(['🎆', '🎇', '🥳'], 440, 160, 10)]);
    await ctx.wait(600);
    ctx.close();
  }

  // ------------------------------------------------------------------
  // Break-up: de oude partner loopt weg (met een gebroken hart), de nieuwe liefde loopt binnen.
  // Het uitmaken zelf toont alleen gebroken harten; daarna loopt de nieuwe liefde van rechts naar binnen.
  async function breakup({ player: p, old, next }) {
    const ctx = open(`${p.name} maakt het uit met ${old.name}`);
    const me = { ...p.avatar, shirt: p.color, kind: 'adult' };
    const meEl = ctx.add(charHtml(me, p.color), `left:300px;bottom:${GROUND - 4}px;opacity:0`);
    const oldEl = ctx.add(charHtml(old, '#e07aa0'), `left:372px;bottom:${GROUND - 4}px;opacity:0`);
    ctx.setCaption(`💔 ${p.name} en ${old.name}…`);
    await Promise.all([ctx.anim(meEl, [{ opacity: 0 }, { opacity: 1 }], 300), ctx.anim(oldEl, [{ opacity: 0 }, { opacity: 1 }], 300)]);
    ctx.burst(['💔'], 330, 130, 4);
    await ctx.wait(700);
    ctx.setCaption(`💔 ${p.name} maakt het uit met ${old.name}`);
    const heart = ctx.add('<span style="font-size:72px">💔</span>', `left:318px;bottom:${GROUND + 70}px;opacity:0`);
    await ctx.anim(heart, [{ opacity: 0, transform: 'scale(.3)' }, { opacity: 1, transform: 'scale(1.25)' }, { opacity: 1, transform: 'scale(1)' }], 800);
    await ctx.wait(400);
    await Promise.all([
      walkTo(ctx, oldEl, -300, 1800),
      ctx.anim(oldEl, [{ opacity: 1 }, { opacity: 1 }, { opacity: 0 }], 1800, { easing: 'linear' }),
      ctx.burst(['💧', '😢'], 340, 100, 6),
    ]);
    await ctx.anim(heart, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-40px) scale(.7)' }], 500);
    ctx.setCaption('👀 Een nieuwe liefde komt eraan…');
    // De nieuwe liefde krijgt een vaste breedte: een absoluut geplaatst element dat buiten de bühne begint (left = 640) heeft anders
    // geen ruimte, krimpt naar breedte 0 en blijft daardoor onzichtbaar.
    const nextEl = ctx.add(charHtml(next, '#6aa7e0'), `left:${STAGE_W}px;bottom:${GROUND - 4}px;width:58px;opacity:0`);
    await ctx.anim(nextEl, [{ opacity: 0 }, { opacity: 1 }], 300);
    await walkTo(ctx, nextEl, -(STAGE_W - 372), 1900);
    ctx.setCaption(`💘 ${next.name} stapt in!`);
    await ctx.burst(['💘', '❤️', '💖', '✨'], 380, 140, 12);
    await ctx.wait(900);
    ctx.close();
  }

  const scenes = { wedding, house, vehicle, baby, retire, breakup };
  return {
    async play(name, payload) {
      try { await scenes[name]?.(payload); } catch (err) { console.warn('Scène mislukt:', err); document.querySelector('.lp-scene')?.remove(); document.body.classList.remove('lp-scene-open'); }
    },
  };
}
