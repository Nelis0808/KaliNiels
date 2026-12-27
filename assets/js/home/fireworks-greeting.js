// =================================================================
// OUD EN NIEUW + CHINEES NIEUWJAAR (index.html)
// Onderaan het scherm ligt vuurwerk met een lont. Je muis (of
// vinger) is een vlam: steek de lont aan, hij brandt langzaam op en
// daarna start de scène (fireworks-scene.js).
// Periodes, teksten en brandtijd: assets/js/config.js.
// =================================================================

import { siteConfig } from '../config.js';
import { preview, previewYear, isInSeason, upcomingYear, chineseSeasonYear, chineseAnimal } from './seasons.js';
import { createScene } from './fireworks-scene.js';
import { toggleSound, soundOn, startBurn, stopBurn } from './fireworks-sound.js';
import { drawRocket, applyVeil, smooth } from './fireworks-fx.js';

const rand = (min, max) => min + Math.random() * (max - min);

// Verloop onderaan: tot aan "Steek de lont aan" vol, daarboven naar niets
const SOLID = 96;
const FADE = 330;
const SKY_TIME = 2600; // ms waarin de lucht het scherm vult
const PIECES = { chinese: ['#e5383b', '#c1121f', '#e5383b'], newyear: ['#5b6ee1', '#d6467a', '#7b4fd6'] };

// Welke viering is nu aan de beurt? Geeft null buiten de periodes.
function activeCelebration(now = new Date()) {
  const western = siteConfig.newYearGreeting;
  const chinese = siteConfig.chineseNewYearGreeting;

  if (western && (preview ? preview === 'oudnieuw' : western.enabled && isInSeason(western, now))) {
    const year = previewYear || upcomingYear(now);
    return { theme: 'newyear', config: western, message: western.message.replace('{jaar}', year), animal: null };
  }
  if (!chinese) return null;
  let year = null;
  if (preview === 'chinees_nieuwjaar') year = previewYear || upcomingYear(now);
  else if (!preview && chinese.enabled) year = chineseSeasonYear(chinese, now);
  if (!year) return null;
  const animal = chineseAnimal(year);
  return { theme: 'chinese', config: chinese, message: chinese.message.replace('{dier}', animal.name), animal: animal.emoji, glowWord: animal.name.split(' ')[1] };
}

// Het bericht. Jaartal/dier en <3 krijgen class fw-spark: die zijn
// onzichtbaar als tekst en worden door de scène van vuurwerk gemaakt.
function buildMessage(text, glowWord, theme) {
  const box = document.createElement('p');
  box.className = 'fw-message';
  box.setAttribute('aria-label', text);
  const special = new RegExp(`(\\d{4}|<3${glowWord ? `|${glowWord}` : ''})`);
  text.split(special).filter((part) => part.trim()).forEach((part) => {
    const el = document.createElement('span');
    el.setAttribute('aria-hidden', 'true');
    el.textContent = part.trim();
    if (special.test(part)) {
      el.className = part === '<3' ? 'fw-spark fw-spark-love' : 'fw-spark fw-spark-big';
      el.dataset.color = part === '<3' ? '#ff4f93' : theme === 'chinese' ? '#ffc531' : '#ffc14d';
    }
    box.appendChild(el);
  });
  return box;
}

const button = (label, className, onClick) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `fw-button ${className}`;
  el.textContent = label;
  el.addEventListener('click', onClick);
  return el;
};

const soundLabel = (on) => (on ? '🔊 Geluid aan' : '🔇 Geluid uit');
function soundButton() {
  const el = button(soundLabel(soundOn), 'fw-sound', () => { el.textContent = soundLabel(toggleSound()); });
  return el;
}

function drawFlame(ctx, x, y, t, strength) {
  if (strength <= 0.01) return;
  const size = 0.4 + 0.6 * strength;
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.translate(-x, -y);
  const sway = Math.sin(t * 9) * 2 + Math.sin(t * 23) * 1.2;
  const tall = 34 + Math.sin(t * 17) * 4;
  // lucifer
  ctx.strokeStyle = '#d9a066';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y + 3);
  ctx.lineTo(x + 16, y + 30);
  ctx.stroke();
  const layer = (w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + sway, y - h);
    ctx.bezierCurveTo(x + w, y - h * 0.45, x + w, y + 6, x, y + 7);
    ctx.bezierCurveTo(x - w, y + 6, x - w, y - h * 0.45, x + sway, y - h);
    ctx.fill();
  };
  const halo = ctx.createRadialGradient(x, y - 10, 2, x, y - 10, 46);
  halo.addColorStop(0, 'rgba(255,170,50,.45)');
  halo.addColorStop(1, 'rgba(255,120,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - 46, y - 56, 92, 92);
  layer(13, tall, 'rgba(255,106,0,.92)');
  layer(8, tall * 0.68, '#ffc233');
  layer(4, tall * 0.38, '#fff6c8');
  ctx.restore();
}

// Het vuurwerk met lont onderaan het scherm
function createDock(theme, burnSeconds, onIgnite) {
  const dock = document.createElement('div');
  dock.className = `fw-dock fw-${theme}`;
  dock.innerHTML = '<div class="fw-veil"></div><p class="fw-hint">Steek de lont aan</p><canvas tabindex="0" role="button" aria-label="Steek de lont van het vuurwerk aan"></canvas>';
  applyVeil(dock.querySelector('.fw-veil'), SOLID, FADE);
  document.body.appendChild(dock);
  document.body.classList.add('has-fw-dock');
  // Geluid moet vóór het aansteken aan kunnen: browsers eisen een klik
  dock.appendChild(soundButton());

  const canvas = dock.querySelector('canvas');
  const hint = dock.querySelector('.fw-hint');
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let path = [];
  let burn = -1;   // -1 = nog niet aangestoken, 0..1 = brandt
  let launched = false;
  let waitTimer = null;
  let almostTimer = null;
  let sparks = [];
  let alive = true;
  let last = performance.now();

  // Eigen laag die nergens klikken vangt. De sterkte volgt hetzelfde
  // verloop als de kleur: vol onderaan, naar niets waar die verdwijnt.
  const flameCanvas = document.createElement('canvas');
  flameCanvas.className = 'fw-flame';
  flameCanvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(flameCanvas);
  const flameCtx = flameCanvas.getContext('2d');
  let flame = null; // { x, y } op het scherm
  let power = 0;    // huidige sterkte, 0..1
  let held = false; // muis in beeld of vinger op het scherm

  function follow(event) {
    const point = event.touches?.[0] || event.changedTouches?.[0] || event;
    flame = { x: point.clientX, y: point.clientY };
    held = true;
  }
  const lift = (event) => { if (event.pointerType !== 'mouse') held = false; };
  const leave = (event) => { if (!event.relatedTarget) held = false; };
  const stopTouch = () => { held = false; };
  const listeners = [
    ['pointermove', follow], ['pointerdown', follow], ['pointerup', lift], ['pointercancel', lift], ['pointerout', leave],
    ['mousemove', follow], ['mouseout', leave],
    ['touchstart', follow], ['touchmove', follow], ['touchend', stopTouch], ['touchcancel', stopTouch],
  ];
  listeners.forEach(([type, handler]) => window.addEventListener(type, handler, { passive: true }));

  function paintFlame(t, dt) {
    const box = flameCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (flameCanvas.width !== Math.round(box.width * dpr) || flameCanvas.height !== Math.round(box.height * dpr)) {
      flameCanvas.width = Math.round(box.width * dpr);
      flameCanvas.height = Math.round(box.height * dpr);
    }
    flameCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flameCtx.clearRect(0, 0, box.width, box.height);
    if (!flame) return;
    const up = box.bottom - flame.y; // hoogte boven de onderrand
    // Na het aansteken dooft hij uit; anders beweegt hij soepel mee
    if (launched) power = Math.max(0, power - dt / 1.1);
    else {
      const target = held ? 1 - smooth((up - SOLID) / FADE) : 0;
      power += (target - power) * Math.min(1, dt * 9);
    }
    drawFlame(flameCtx, flame.x - box.left, flame.y - box.top, t, power);
  }

  function layout() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = box.width;
    height = box.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const start = Math.max(36, width * 0.5 - 300);
    const end = Math.min(width - 50, width * 0.5 + 200); // midden van het vuurwerk
    // Punt 0 is het vrije uiteinde, het laatste punt zit aan het vuurwerk
    path = Array.from({ length: 160 }, (_, i) => {
      const k = i / 159;
      const climb = Math.max(0, (k - 0.82) / 0.18); // omhoog, de pijl in
      const wave = height - 34 + Math.sin(k * Math.PI * 4) * 14 * (1 - k * 0.6);
      return { x: start + (end - start) * k, y: wave - climb * climb * 30 };
    });
  }

  const stroke = (points, color, lineWidth) => {
    if (points.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  };

  // De drie pijlen; het middelste wordt als laatste (bovenop) getekend
  const rockets = (x, bottom) => [
    { x: x - 19, base: bottom - 16, tall: 66, color: PIECES[theme][0] },
    { x: x + 19, base: bottom - 16, tall: 60, color: PIECES[theme][2] },
    { x, base: bottom - 14, tall: 84, color: PIECES[theme][1] },
  ];

  function ignite() {
    if (burn >= 0) return;
    burn = 0;
    startBurn(((path[0].x / window.innerWidth) * 2 - 1) * 0.5, burnSeconds);
    hint.textContent = 'Daar gaat-ie…';
    waitTimer = setTimeout(() => {
      if (alive) {
        hint.textContent = 'Nog even wachten...';
        almostTimer = setTimeout(() => {
          if (alive) hint.textContent = 'Bijna...';
        }, 1500);
      }
    }, 2000);
  }

  // Aansteken: de vlam raakt het uiteinde van de lont
  function track(event) {
    const point = event.touches?.[0] || event.changedTouches?.[0] || event;
    const box = canvas.getBoundingClientRect();
    const x = point.clientX - box.left;
    const y = point.clientY - box.top;
    if (burn < 0 && Math.hypot(x - path[0].x, y - path[0].y) < 30) ignite();
  }

  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerdown', track);
  canvas.addEventListener('mousemove', track);
  canvas.addEventListener('mousedown', track);
  canvas.addEventListener('touchstart', track, { passive: true });
  canvas.addEventListener('touchmove', track, { passive: true });
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ignite(); }
  });

  function frame(now) {
    if (!alive) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const t = now / 1000;
    ctx.clearRect(0, 0, width, height);

    const at = Math.max(0, Math.round(burn * (path.length - 1)));
    stroke(path.slice(0, at + 1), 'rgba(150,150,160,.35)', 2); // as
    stroke(path.slice(at), '#e8d3a2', 4);
    const tip = path[at];

    if (burn < 0) {
      // Zachte puls bij het uiteinde
      ctx.strokeStyle = `rgba(255,209,102,${0.45 + Math.sin(t * 4) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 11 + Math.sin(t * 4) * 3, 0, 7);
      ctx.stroke();
    } else if (!launched) {
      burn = Math.min(1, burn + dt / burnSeconds);
      for (let i = 0; i < 3; i += 1) {
        sparks.push({ x: tip.x, y: tip.y, vx: rand(-90, 90), vy: rand(-130, 30), life: 1 });
      }
    }

    const end = path[path.length - 1];
    const shake = burn > 0.85 ? rand(-1.2, 1.2) : 0;
    if (!launched) rockets(end.x + shake, height).forEach((r) => drawRocket(ctx, r));

    sparks = sparks.filter((s) => {
      s.vy += 260 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt * 2.6;
      if (s.life <= 0) return false;
      ctx.fillStyle = `rgba(255,${Math.round(150 + s.life * 100)},80,${s.life})`;
      ctx.fillRect(s.x, s.y, 2.5, 2.5);
      return true;
    });

    paintFlame(t, dt);

    if (burn >= 1 && !launched) {
      launched = true;
      burn = 1;
      stopBurn();
      const box = canvas.getBoundingClientRect();
      const [left, right, middle] = rockets(box.left + path[path.length - 1].x, box.bottom);
      // De balk blijft even boven de nieuwe lucht liggen en vervaagt
      dock.classList.add('is-leaving');
      setTimeout(destroy, 1200);
      onIgnite([left, middle, right]);
    }
    requestAnimationFrame(frame);
  }

  const observer = new ResizeObserver(layout);
  function destroy() {
    alive = false;
    stopBurn();
    clearTimeout(waitTimer);
    clearTimeout(almostTimer);
    observer.disconnect();
    listeners.forEach(([type, handler]) => window.removeEventListener(type, handler));
    flameCanvas.remove();
    dock.remove();
    if (!document.querySelector('.fw-dock')) document.body.classList.remove('has-fw-dock');
  }

  layout();
  observer.observe(canvas);
  requestAnimationFrame(frame);
}

export async function initFireworksGreeting() {
  const slot = document.getElementById('fireworksGreeting');
  if (!slot) return;
  const party = activeCelebration();
  if (!party) return;
  await document.fonts?.ready;

  const burnSeconds = party.config.burnSeconds || 6;
  let stage = null;
  let scene = null;

  function reset() {
    scene?.destroy();
    stage?.remove();
    document.removeEventListener('keydown', onEscape);
    document.body.classList.remove('fw-lock');
    slot.hidden = true;
    document.querySelector('.fw-dock')?.remove();
    createDock(party.theme, burnSeconds, show);
  }

  // Van schermvullend naar een vaste plek onder de dagenteller
  function minimise() {
    stage.classList.remove('is-full');
    slot.hidden = false;
    slot.appendChild(stage);
    document.body.classList.remove('fw-lock');
    document.removeEventListener('keydown', onEscape);
    slot.scrollIntoView({ block: 'nearest' });
  }

  function onEscape(event) {
    if (event.key === 'Escape') minimise();
  }

  // Laat de kleur van de balk vloeiend over het hele scherm trekken
  function riseSky(target, sky, glow) {
    const start = performance.now();
    const step = (now) => {
      if (target !== stage || !target.isConnected) return;
      const k = target.classList.contains('is-full') ? smooth((now - start) / SKY_TIME) : 1;
      if (k < 1) {
        applyVeil(sky, SOLID + (window.innerHeight - SOLID) * k, FADE);
        glow.style.opacity = k;
        requestAnimationFrame(step);
        return;
      }
      sky.style.maskImage = 'none';
      sky.style.webkitMaskImage = 'none';
      glow.style.opacity = 1;
      // Pas nu de scrollbalk weg, zodat de pagina niet verspringt
      if (target.classList.contains('is-full')) document.body.classList.add('fw-lock');
    };
    requestAnimationFrame(step);
  }

  function show(launchPoints) {
    stage = document.createElement('div');
    stage.className = `fw-stage fw-${party.theme} is-full`;
    // De nachtlucht die van onderaf over het scherm waait
    const sky = document.createElement('div');
    sky.className = 'fw-sky';
    sky.innerHTML = '<div class="fw-glow"></div>';
    const glow = sky.firstChild;
    const back = document.createElement('canvas');
    const front = document.createElement('canvas');
    [back, front].forEach((c) => c.setAttribute('aria-hidden', 'true'));
    const live = document.createElement('div');
    live.className = 'fw-live';
    live.setAttribute('aria-live', 'polite');
    const message = buildMessage(party.message, party.glowWord, party.theme);
    live.appendChild(message);

    const sound = soundButton();
    const actions = document.createElement('div');
    actions.className = 'fw-actions';
    actions.append(button('Nog een keer', 'fw-replay', reset), button('Naar de site', 'fw-close', minimise), sound);

    stage.append(sky, back, front, live, actions);
    applyVeil(sky, SOLID, FADE); // eerste beeld = precies het verloop van de balk
    document.body.appendChild(stage);
    riseSky(stage, sky, glow);
    document.addEventListener('keydown', onEscape);

    scene = createScene({
      back, front, message, actions, launchPoints,
      theme: party.theme,
      animal: party.animal,
      onReveal: () => stage.classList.add('has-message'),
    });
  }

  reset();
}
