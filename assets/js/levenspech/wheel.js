// =================================================================
// LEVENSPECH — HET DRAAIRAD
// -----------------------------------------------------------------
// Pak het rad vast (muis of vinger), sleep in een cirkel en laat los.
// De snelheid waarmee je loslaat bepaalt hoe hard het rad draait; een
// korte of trage sleep geeft een rustige draai, een lange of snelle
// sleep een harde. Daarna remt het rad af door wrijving en stopt het op
// een duidelijk vak. De uitkomst is het aantal vakjes dat je vooruit gaat.
//
// REGELS TEGEN FOEFELEN
//  - Alleen de laatste ~120 ms van de sleep telt voor de snelheid (traag
//    slepen en dan pas versnellen werkt dus niet anders dan snel slepen).
//  - Snelheid heeft een minimum (elke geldige draai telt) en een maximum.
//  - De wrijving en de beginsnelheid krijgen elke keer een klein willekeurig
//    verschil, dus je kunt de uitkomst niet precies sturen.
//  - Aanraken vlak bij het midden (hoekruis) of sprongen in de hoek tellen niet.
//  - Slechts één aanraking tegelijk en nooit twee draaien tegelijk.
// De natuurkunde staat los van het scherm (simulateSpin e.d.) en is dus testbaar.
// =================================================================

export const WHEEL_PHYSICS = {
  vMin: 520,        // minimale beginsnelheid (graden per seconde)
  vMax: 2700,       // maximale beginsnelheid
  friction: 0.9,    // evenredige wrijving (1/s)
  drag: 70,         // constante remming (graden/s²), zorgt dat het rad echt stopt
  stopBelow: 8,     // onder deze snelheid staat het stil
  minDragDeg: 14,   // minder slepen dan dit = aanraking, geen draai
  window: 120,      // ms waarover de loslaatsnelheid wordt gemeten
  jitter: 0.07,     // willekeurige afwijking beginsnelheid (±)
  frictionJitter: 0.1,
};

// Kleuren zoals op het echte rad: 1 geel, 2 oranje, 3 roodoranje, 4 rood, 5 karmozijn, 6 paars, 7 blauw, 8 lichtblauw, 9 turquoisegroen, 10 groen.
export const WHEEL_COLORS = ['#f6c21a', '#f28b1f', '#ec5a1f', '#d9271f', '#c2183a', '#7a2f9e', '#2c5fb8', '#1a9ae0', '#12a27c', '#5fb02e'];

// De rand van het rad wisselt om en om rood en zwart (zoals roulette/dartbord): oneven vakken rood, even vakken zwart.
export const RING_COLORS = { red: '#d4162c', black: '#15141f' };
export const ringColorOf = (n) => (n % 2 === 1 ? 'red' : 'black');

const mod = (n, m) => ((n % m) + m) % m;
export const normDelta = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

/** Welk vak (0-gebaseerd) ligt onder de wijzer (bovenaan) als het rad `theta` graden (met de klok mee) gedraaid is? */
export function segmentAt(theta, count) {
  const seg = 360 / count;
  return Math.floor(mod(-theta, 360) / seg) % count;
}

/** 0..1: hoe hard de worp is, uit loslaatsnelheid (gr/s) en totale sleeplengte (gr). */
export function spinPower(omegaAbs, dragAbs) {
  const byVelocity = Math.min(1, omegaAbs / 2400);
  const byDistance = Math.min(1, dragAbs / 540);
  return Math.max(0, Math.min(1, 0.65 * byVelocity + 0.35 * byDistance));
}

export function initialSpeed(power, rng = Math.random, P = WHEEL_PHYSICS) {
  const base = P.vMin + (P.vMax - P.vMin) * Math.pow(power, 0.85);
  const v = base * (1 + (rng() * 2 - 1) * P.jitter);
  return Math.max(P.vMin, Math.min(P.vMax, v));
}

/** Rekent zonder scherm de hele draai door. Geeft eindhoek, duur en uitkomst. */
export function simulateSpin({ theta = 0, omega, dir = 1, count = 10, rng = Math.random, slow = 1, P = WHEEL_PHYSICS }) {
  const k = P.friction * slow * (1 + (rng() * 2 - 1) * P.frictionJitter);
  const c = P.drag * slow;
  let speed = omega;
  let angle = theta;
  let t = 0;
  const dt = 1 / 240;
  while (speed > P.stopBelow && t < 30) {
    speed -= (k * speed + c) * dt;
    angle += dir * Math.max(0, speed) * dt;
    t += dt;
  }
  const index = segmentAt(angle, count);
  return { angle, duration: t, index, value: index + 1 };
}

// ---------------------------------------------------------------
// Scherm
// ---------------------------------------------------------------
function polar(cx, cy, r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

export function buildWheelSvg(count) {
  const seg = 360 / count;
  const C = 150;
  const wedges = Array.from({ length: count }, (_, i) => {
    const [x1, y1] = polar(C, C, 128, i * seg);
    const [x2, y2] = polar(C, C, 128, (i + 1) * seg);
    const [lx, ly] = polar(C, C, 98, (i + 0.5) * seg);
    const [ox, oy] = polar(C, C, 118, (i + 0.5) * seg);
    const [rx1, ry1] = polar(C, C, 146, i * seg);
    const [rx2, ry2] = polar(C, C, 146, (i + 1) * seg);
    const [ri1x, ri1y] = polar(C, C, 128, (i + 1) * seg);
    const [ri2x, ri2y] = polar(C, C, 128, i * seg);
    const ring = `<path class="lp-ring lp-ring-${ringColorOf(i + 1)}" d="M${ri2x.toFixed(2)} ${ri2y.toFixed(2)} L${rx1.toFixed(2)} ${ry1.toFixed(2)} A146 146 0 0 1 ${rx2.toFixed(2)} ${ry2.toFixed(2)} L${ri1x.toFixed(2)} ${ri1y.toFixed(2)} A128 128 0 0 0 ${ri2x.toFixed(2)} ${ri2y.toFixed(2)}Z" fill="${RING_COLORS[ringColorOf(i + 1)]}" stroke="#fff8d6" stroke-width="0.8"/>`;
    return `<g class="lp-seg" data-i="${i}">${ring}<path d="M${C} ${C} L${x1.toFixed(2)} ${y1.toFixed(2)} A128 128 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}Z" fill="${WHEEL_COLORS[i % WHEEL_COLORS.length]}" stroke="#fff" stroke-width="2.5"/>
      <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" transform="rotate(${((i + 0.5) * seg).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})" text-anchor="middle" dominant-baseline="central" class="lp-seg-num">${i + 1}</text><g class="lp-mark" transform="rotate(${((i + 0.5) * seg).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)})" data-x="${lx.toFixed(1)}" data-y="${ly.toFixed(1)}"></g><circle class="lp-owner" cx="${ox.toFixed(1)}" cy="${oy.toFixed(1)}" r="0" fill="none"/></g>`;
  }).join('');
  const pegs = Array.from({ length: count }, (_, i) => {
    const [px, py] = polar(C, C, 138, i * seg);
    return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.2" fill="#fff8d6" stroke="#b8860b" stroke-width="1.2"/>`;
  }).join('');
  // Vier lagen op elkaar: vast (donkere rand), draaiend (de vakken; alleen deze draait, via een CSS-transform op een eigen laag,
  // zodat de telefoon het rad soepel kan laten draaien zonder elk beeldje opnieuw te tekenen), vast (gouden rand en midden) en het wijzertje.
  const open = '<svg class="lp-wheel-layer lp-wheel-layer-ID" viewBox="0 0 300 300" aria-hidden="true">';
  return `<svg class="lp-wheel-svg" viewBox="0 0 300 300" aria-hidden="true"><circle cx="150" cy="150" r="148" fill="#2c2a4a"/></svg>
    ${open.replace('ID', 'spin')}<g class="lp-wheel-rot">${wedges}<g class="lp-wheel-pegs">${pegs}</g></g></svg>
    ${open.replace('ID', 'top')}<circle cx="150" cy="150" r="147" fill="none" stroke="#f5c518" stroke-width="2.5"/>
    <circle class="lp-hub" cx="150" cy="150" r="30" fill="#fff" stroke="#2c2a4a" stroke-width="5"/>
    <circle cx="150" cy="150" r="22" fill="#f5c518"/>
    <text x="150" y="150" text-anchor="middle" dominant-baseline="central" class="lp-hub-text">DRAAI</text></svg>
    ${open.replace('ID', 'flap')}<g class="lp-flapper"><path d="M150 2 L139 24 Q150 34 161 24Z" fill="#ef476f" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><circle cx="150" cy="10" r="3" fill="#fff"/></g></svg>`;
}

/** Tikgeluidje (WebAudio), alleen als de speler het aanzet. */
function createTicker() {
  let ctx = null;
  return (strong = 1) => {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = 900 + strong * 200;
      g.gain.setValueAtTime(0.04, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
      o.connect(g).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.06);
    } catch { /* geen geluid mogelijk */ }
  };
}

/**
 * Bouwt het rad in `root` en regelt aanraking, natuurkunde en animatie.
 *   wheel.request({label}) -> Promise<getal>   zet het rad "aan" en wacht op een draai (sleep, klik op de knop of toets)
 *   wheel.autoSpin()                           draai met willekeurige kracht (knop / toetsenbord)
 *   wheel.setSound(bool)
 *   wheel.busy                                 true tijdens een draai
 */
export function createWheel(root, { count = 10, rng = Math.random, reducedMotion = false, onState = () => {} } = {}) {
  root.innerHTML = buildWheelSvg(count);
  const svg = root.querySelector('.lp-wheel-svg');
  const spinLayer = root.querySelector('.lp-wheel-layer-spin');
  const flapper = root.querySelector('.lp-flapper');
  const segs = [...root.querySelectorAll('.lp-seg')];
  const tick = createTicker();
  let sound = false;
  let theta = 0;
  let armed = false;
  let spinning = false;
  let waiter = null; // { promise, resolve } zolang iemand op een draai wacht
  let drag = null;
  let hub = null;
  let lastIndex = 0;
  let raf = 0;

  const seg = 360 / count;

  function render(dir = 1) {
    spinLayer.style.transform = `rotate(${theta.toFixed(2)}deg)`;
    const idx = segmentAt(theta, count);
    if (idx !== lastIndex) { lastIndex = idx; if (sound && spinning) tick(); }
    const m = mod(-theta, seg);
    const d = Math.min(m, seg - m);
    const push = d < 6 ? (6 - d) / 6 : 0;
    flapper.setAttribute('transform', `rotate(${(dir * push * 22).toFixed(1)} 150 14)`);
  }

  function setArmed(on) {
    armed = on;
    root.classList.toggle('lp-wheel-armed', on);
    root.setAttribute('aria-disabled', String(!on));
    root.tabIndex = on ? 0 : -1;
    onState({ armed: on, spinning });
  }

  function center() {
    const r = svg.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, R: r.width / 2 };
  }
  const angleOf = (dx, dy) => (Math.atan2(dy, dx) * 180) / Math.PI;

  function settleAndFinish(dir) {
    const idx = segmentAt(theta, count);
    // zacht naar het midden van het vak schuiven; blijft altijd binnen hetzelfde vak
    const target = theta + normDelta(-(idx * seg + seg / 2) - theta);
    const from = theta;
    const t0 = performance.now();
    const dur = 320;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = 1 - (1 - k) ** 3;
      theta = from + (target - from) * e;
      render(dir);
      if (k < 1) { raf = requestAnimationFrame(step); return; }
      segs.forEach((s, i) => s.classList.toggle('lp-seg-win', i === idx));
      flapper.setAttribute('transform', 'rotate(0 150 14)');
      spinning = false;
      root.classList.remove('lp-wheel-spinning');
      root.classList.add('lp-wheel-done');
      onState({ armed: false, spinning: false, result: idx + 1 });
      setTimeout(() => {
        const w = waiter;
        waiter = null;
        if (w) w.resolve(idx + 1);
      }, reducedMotion ? 250 : 700);
    };
    raf = requestAnimationFrame(step);
  }

  function launch(omega, dir) {
    if (spinning || !armed) return;
    armed = false;                       // meteen uit: tijdens en na de worp mag je niet nog eens draaien
    root.classList.remove('lp-wheel-armed');
    root.setAttribute('aria-disabled', 'true');
    root.tabIndex = -1;
    spinning = true;
    root.classList.add('lp-wheel-spinning');
    root.classList.remove('lp-wheel-done');
    segs.forEach((s) => s.classList.remove('lp-seg-win'));
    onState({ armed: false, spinning: true });
    const slow = reducedMotion ? 2.4 : 1;
    const k = WHEEL_PHYSICS.friction * slow * (1 + (rng() * 2 - 1) * WHEEL_PHYSICS.frictionJitter);
    const c = WHEEL_PHYSICS.drag * slow;
    let speed = omega;
    let last = performance.now();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      speed -= (k * speed + c) * dt;
      theta += dir * Math.max(0, speed) * dt;
      render(dir);
      if (speed > WHEEL_PHYSICS.stopBelow) raf = requestAnimationFrame(frame);
      else settleAndFinish(dir);
    };
    raf = requestAnimationFrame(frame);
  }

  // ---- Aanraken ---------------------------------------------------
  root.addEventListener('pointerdown', (e) => {
    if (!armed || spinning || drag) return;
    if (e.button !== undefined && e.button > 0) return;
    const c = center();
    const dx = e.clientX - c.x;
    const dy = e.clientY - c.y;
    const r = Math.hypot(dx, dy);
    if (r < c.R * 0.2) { // klik op de DRAAI-knop in het midden: draait zoals de knop 'Draai het rad'
      hub = { id: e.pointerId };
      e.preventDefault();
      return;
    }
    if (r > c.R * 1.08) return; // niet naast het rad
    drag = { id: e.pointerId, last: angleOf(dx, dy), total: 0, signed: 0, samples: [{ t: performance.now(), a: theta }] };
    try { root.setPointerCapture(e.pointerId); } catch { /* ok */ }
    root.classList.add('lp-wheel-grab');
    e.preventDefault();
  });

  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const c = center();
    const dx = e.clientX - c.x;
    const dy = e.clientY - c.y;
    if (Math.hypot(dx, dy) < c.R * 0.12) return; // vlak bij het midden is de hoek onbetrouwbaar
    const a = angleOf(dx, dy);
    const d = normDelta(a - drag.last);
    drag.last = a;
    if (Math.abs(d) > 100) return; // sprong: negeren
    theta += d;
    drag.total += Math.abs(d);
    drag.signed += d;
    const now = performance.now();
    drag.samples.push({ t: now, a: theta });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 200) drag.samples.shift();
    render(d >= 0 ? 1 : -1);
    e.preventDefault();
  });

  function release(e) {
    if (hub && e.pointerId === hub.id) {
      const h = hub;
      hub = null;
      if (e.type === 'pointerup' && armed && !spinning) {
        const c = center();
        if (Math.hypot(e.clientX - c.x, e.clientY - c.y) < c.R * 0.2) autoSpin();
      }
      return;
    }
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag;
    drag = null;
    root.classList.remove('lp-wheel-grab');
    try { root.releasePointerCapture(e.pointerId); } catch { /* ok */ }
    if (e.type === 'pointercancel' || d.total < WHEEL_PHYSICS.minDragDeg) { onState({ armed, spinning, tooShort: true }); return; }
    const now = performance.now();
    const recent = d.samples.filter((s) => now - s.t <= WHEEL_PHYSICS.window);
    let omega = 0;
    if (recent.length >= 2) {
      const a = recent[0];
      const b = recent[recent.length - 1];
      omega = b.t > a.t ? ((b.a - a.a) / (b.t - a.t)) * 1000 : 0;
    }
    const dir = Math.abs(omega) > 60 ? Math.sign(omega) : Math.sign(d.signed) || 1;
    const power = spinPower(Math.min(Math.abs(omega), 4000), d.total);
    launch(initialSpeed(power, rng), dir);
  }
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);

  // ---- Toetsenbord / knop ---------------------------------------------
  function autoSpin(power = 0.35 + rng() * 0.65) {
    if (!armed || spinning) return false;
    launch(initialSpeed(power, rng), rng() < 0.5 ? 1 : -1);
    return true;
  }
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); autoSpin(); }
  });

  render();
  return {
    get busy() { return spinning; },
    get armed() { return armed; },
    get angle() { return theta; },
    setSound(v) { sound = Boolean(v); },
    /** Toont wie welk cijfer bezit: { getal: kleur } */
    setOwners(map) { segs.forEach((g, i) => { const c = g.querySelector('.lp-owner'); const color = map[i + 1]; c.setAttribute('r', color ? '8' : '0'); c.setAttribute('fill', color || 'none'); c.setAttribute('stroke', color ? '#fff' : 'none'); c.setAttribute('stroke-width', '2.5'); }); },
    /**
     * Zet een karakter op een getal van het rad (het draait mee, rechtop zoals het cijfer):
     *   marks: [{ n, inner, color, keepDigit }]  inner = binnenkant van characterSvg (viewBox 0 0 64 64)
     * Zonder keepDigit vervangt het karakter het cijfer (duel, casino); met keepDigit staat het cijfer klein erbij (bezit).
     */
    setMarks(marks = []) {
      segs.forEach((g) => { g.querySelector('.lp-mark').innerHTML = ''; g.querySelector('.lp-seg-num').style.opacity = ''; });
      marks.forEach((m) => {
        const g = segs[m.n - 1];
        if (!g) return;
        const mark = g.querySelector('.lp-mark');
        const x = Number(mark.dataset.x); const y = Number(mark.dataset.y);
        const size = m.keepDigit ? 26 : 32;
        mark.innerHTML = `<circle cx="${x}" cy="${y}" r="${size / 2 + 1.5}" fill="#fff" stroke="${m.color || '#2c2a4a'}" stroke-width="2.5"/><g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 64})">${m.inner}</g>${m.keepDigit ? `<text x="${x}" y="${y + size / 2 + 7}" text-anchor="middle" class="lp-mark-digit">${m.n}</text>` : ''}`;
        if (!m.keepDigit) g.querySelector('.lp-seg-num').style.opacity = '0';
      });
    },
    autoSpin,
    spinWithPower: (power, dir = 1) => { if (!armed || spinning) return false; launch(initialSpeed(power, rng), dir); return true; },
    request() {
      if (waiter) return waiter.promise; // nooit twee tegelijk
      root.classList.remove('lp-wheel-done');
      segs.forEach((s) => s.classList.remove('lp-seg-win'));
      waiter = {};
      waiter.promise = new Promise((resolve) => { waiter.resolve = resolve; });
      setArmed(true);
      return waiter.promise;
    },
    /** Alleen voor tests: geeft direct deze uitkomst (zonder te draaien) als iemand op het rad wacht. */
    forceResult(v) { if (!waiter || spinning) return false; const w = waiter; waiter = null; setArmed(false); w.resolve(v); return true; },
    /** Breekt af (nieuw spel): zet het rad uit en laat een wachtende belofte vallen. */
    cancel() { cancelAnimationFrame(raf); waiter = null; spinning = false; drag = null; root.classList.remove('lp-wheel-spinning', 'lp-wheel-grab'); setArmed(false); },
    destroy() { cancelAnimationFrame(raf); },
  };
}
